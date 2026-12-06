import { Hono } from 'hono';
import { apply, parseBirthDate, normalizeLang, view, LANGS, type Ctx, type JourneyAction, type Lang } from '@karta/core';
import { authFromHeader } from './auth.js';
import { config } from './config.js';
import { access, deleteUser, ensureUser, getJourney, getUser, saveJourney, track, updateUser, type UserRow } from './db.js';
import { createInvoice, type Product } from './bot.js';

/**
 * API пути. Экран всегда один — тот шаг, на котором человек сейчас.
 * GET /journey отдаёт вид шага, POST /journey применяет действие и отдаёт новый вид.
 * Вся логика шагов — в @karta/core (journey.ts), та же, что в демо-сборке.
 */
type Env = { Variables: { user: UserRow } };
export const api = new Hono<Env>();

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

api.use('*', async (c, next) => {
  const init = authFromHeader(c.req.header('authorization'));
  if (!init) return c.json({ error: 'unauthorized' }, 401);
  let user = ensureUser(init.user.id, normalizeLang(init.user.language_code), init.startParam);
  // имя и @ из Telegram — вход без пароля: аккаунт это Telegram, прогресс сохраняется на сервере
  const tgName = init.user.first_name?.slice(0, 64) ?? null;
  const tgUsername = init.user.username?.slice(0, 64) ?? null;
  if (tgName !== user.tg_name || tgUsername !== user.tg_username) {
    updateUser(user.id, { tg_name: tgName, tg_username: tgUsername });
    user = getUser(user.id)!;
  }
  c.set('user', user);
  await next();
});

function localToday(u: UserRow, date?: string | null) {
  if (date && DATE_RE.test(date)) {
    // дата с телефона, но не дальше суток от серверной — чтобы нельзя было «перемотать» план
    const diff = Math.abs(Date.parse(date + 'T00:00:00Z') - Date.now());
    if (diff < 2 * 86400000) return date;
  }
  return new Date(Date.now() + u.tz_offset * 60000).toISOString().slice(0, 10);
}

function ctxOf(u: UserRow, date?: string | null): Ctx {
  return { birthDate: u.birth_date, lang: u.lang, paid: access(u).mapActive, passes: u.goal_passes ?? 0, today: localToday(u, date) };
}

function state(u: UserRow, date?: string | null) {
  return {
    user: {
      lang: u.lang,
      birthDate: u.birth_date,
      consent: !!u.consent_at,
      paid: access(u).mapActive,
      subUntil: u.sub_until,
      passes: u.goal_passes ?? 0,
      account: {
        tgName: u.tg_name, tgUsername: u.tg_username,
        name: u.name, gender: u.gender, city: u.city, email: u.email, phone: u.phone,
        contactsConsent: !!u.contacts_consent_at, news: !!u.news,
      },
      remindHour: u.remind_hour,
    },
    price: config.priceMapMonth,
    priceGoal: config.priceGoal,
    langs: LANGS,
    journey: view(getJourney(u), ctxOf(u, date)),
  };
}

api.get('/state', (c) => c.json(state(c.get('user'), c.req.query('date'))));

/** Дата рождения, согласие, язык, часовой пояс — то, что хранится в профиле пользователя. */
api.post('/profile', async (c) => {
  const u = c.get('user');
  const body = await c.req.json<{ birthDate?: string; consent?: boolean; lang?: string; tzOffset?: number; remindHour?: number; date?: string }>();
  const patch: Parameters<typeof updateUser>[1] = {};
  if (body.lang) patch.lang = normalizeLang(body.lang);
  if (Number.isInteger(body.tzOffset) && Math.abs(body.tzOffset!) <= 14 * 60) patch.tz_offset = body.tzOffset;
  if (Number.isInteger(body.remindHour) && body.remindHour! >= 0 && body.remindHour! <= 23) patch.remind_hour = body.remindHour;
  if (body.birthDate) {
    if (!body.consent && !u.consent_at) return c.json({ error: 'consent_required' }, 400);
    try {
      const d = parseBirthDate(body.birthDate);
      patch.birth_date = `${d.year}-${String(d.month).padStart(2, '0')}-${String(d.day).padStart(2, '0')}`;
    } catch (e) {
      return c.json({ error: 'bad_date', message: (e as Error).message }, 400);
    }
    if (!u.consent_at) patch.consent_at = new Date().toISOString();
    track(u.id, 'birth_date', { source: u.source, lang: patch.lang ?? u.lang });
  }
  updateUser(u.id, patch);
  return c.json(state(getUser(u.id)!, body.date));
});

/** Шаги воронки для аналитики: какое действие на каком этапе. */
const FUNNEL: Partial<Record<JourneyAction['type'], string>> = {
  profile: 'profile_done', resultSeen: 'result_seen', goal: 'goal_set', start: 'plan_started', week: 'week_checkin', review: 'cycle_review',
};

api.post('/journey', async (c) => {
  const u = c.get('user');
  const { action, date } = await c.req.json<{ action: JourneyAction; date?: string }>();
  if (!action || typeof action !== 'object') return c.json({ error: 'bad_action' }, 400);
  const ctx = ctxOf(u, date);
  const before = getJourney(u);
  const r = apply(before, action, ctx);
  if ('error' in r) return c.json({ error: r.error }, r.error === 'locked' ? 402 : 400);
  saveJourney(u.id, r.data);
  // старт цикла без подписки списывает одну разовую цель
  if (action.type === 'start' && r.data.plan?.pass) updateUser(u.id, { goal_passes: Math.max(0, (u.goal_passes ?? 0) - 1) });
  const ev = FUNNEL[action.type];
  if (ev) track(u.id, ev, action.type === 'goal' ? { level: action.level } : undefined);
  if (action.type === 'answer' && Object.keys(r.data.answers).length === 9 && Object.keys(before.answers).length < 9) track(u.id, 'tests_done');
  if (action.type === 'check' && action.done) track(u.id, 'checkin');
  return c.json(state(getUser(u.id)!, date));
});

api.post('/invoice', async (c) => {
  const u = c.get('user');
  if (!config.botToken) return c.json({ error: 'payments_disabled' }, 503);
  const { product } = await c.req.json<{ product?: string }>().catch(() => ({ product: undefined }));
  const p: Product = product === 'goal' ? 'goal' : 'map';
  track(u.id, 'invoice', { product: p });
  return c.json({ link: await createInvoice(u.id, u.lang, p) });
});

const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,100}\.[^\s@]{2,20}$/;
const clean = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : undefined);

/** Аккаунт: имя, обращение, город, контакты. Контакты — только с отдельным согласием. */
api.post('/account', async (c) => {
  const u = c.get('user');
  const b = await c.req.json<{ name?: string; gender?: string; city?: string; email?: string; phone?: string; contactsConsent?: boolean; news?: boolean }>();
  const email = clean(b.email, 160);
  const phone = clean(b.phone, 20)?.replace(/[^\d+]/g, '');
  if (email && !EMAIL_RE.test(email)) return c.json({ error: 'bad_email' }, 400);
  if (phone && !/^\+?\d{7,15}$/.test(phone)) return c.json({ error: 'bad_phone' }, 400);
  if ((email || phone) && !b.contactsConsent) return c.json({ error: 'consent_required' }, 400);
  updateUser(u.id, {
    name: clean(b.name, 60) || null,
    gender: b.gender === 'm' || b.gender === 'f' ? b.gender : null,
    city: clean(b.city, 80) || null,
    email: email || null,
    phone: phone || null,
    contacts_consent_at: b.contactsConsent ? (u.contacts_consent_at ?? new Date().toISOString()) : null,
    news: b.news && b.contactsConsent ? 1 : 0,
  });
  track(u.id, 'account_saved');
  return c.json(state(getUser(u.id)!));
});

/** Удалить аккаунт и все данные по просьбе человека. Необратимо — клиент спрашивает подтверждение. */
api.delete('/account', (c) => {
  deleteUser(c.get('user').id);
  return c.json({ ok: true });
});

/** События с клиента для воронки: экран оплаты показан, оффер открыт и т.п. */
const CLIENT_EVENTS = new Set(['open', 'offer_view', 'offer_cta', 'paywall_view', 'share', 'insight_view']);
api.post('/event', async (c) => {
  const u = c.get('user');
  const { name, meta } = await c.req.json<{ name: string; meta?: Record<string, unknown> }>();
  if (!CLIENT_EVENTS.has(name)) return c.json({ error: 'bad_event' }, 400);
  track(u.id, name, { ...meta, source: u.source, lang: u.lang as Lang });
  return c.json({ ok: true });
});
