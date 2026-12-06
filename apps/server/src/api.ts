import { Hono } from 'hono';
import { stream } from 'hono/streaming';
import { apply, parseBirthDate, normalizeLang, sanitizeJourney, view, LANGS, type Ctx, type JourneyAction, type Lang } from '@karta/core';
import { authFromHeader } from './auth.js';
import { config } from './config.js';
import {
  access, addCoachMessage, clearCoach, coachCountToday, coachHistory, deleteUser, ensureUser, getJourney, getUser,
  saveJourney, track, updateUser, type UserRow,
} from './db.js';
import { createInvoice, PRODUCTS, type Product } from './bot.js';
import { chat, chatReady, sttReady, transcribe } from './ai.js';
import { addMemo, memoOf, systemPrompt, toMessages, visible } from './coach.js';
import { speak, ttsReady } from './tts.js';

/**
 * API пути. Экран всегда один — тот шаг, на котором человек сейчас.
 * GET /journey отдаёт вид шага, POST /journey применяет действие и отдаёт новый вид.
 * Вся логика шагов — в @karta/core (journey.ts), та же, что в демо-сборке.
 */
type Env = { Variables: { user: UserRow } };
export const api = new Hono<Env>();

/** Без входа: имя бота для кнопки «Войти через Telegram» на сайте. */
export const publicApi = new Hono();
publicApi.get('/config', (c) => c.json({ botUsername: config.botUsername || null }));

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

api.use('*', async (c, next) => {
  const init = authFromHeader(c.req.header('authorization'));
  if (!init) return c.json({ error: 'unauthorized' }, 401);
  // вход с сайта не сообщает язык Telegram — берём язык браузера
  let user = await ensureUser(init.user.id, normalizeLang(init.user.language_code ?? c.req.header('accept-language')), init.startParam);
  // имя и @ из Telegram — вход без пароля: аккаунт это Telegram, прогресс сохраняется на сервере
  const tgName = init.user.first_name?.slice(0, 64) ?? null;
  const tgUsername = init.user.username?.slice(0, 64) ?? null;
  if (tgName !== user.tg_name || tgUsername !== user.tg_username) {
    await updateUser(user.id, { tg_name: tgName, tg_username: tgUsername });
    user = (await getUser(user.id))!;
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
  const acc = access(u);
  return {
    user: {
      lang: u.lang,
      birthDate: u.birth_date,
      consent: !!u.consent_at,
      paid: acc.mapActive,
      subUntil: u.sub_until,
      coach: acc.coach,
      coachUntil: u.coach_until,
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
    priceCoach: config.priceCoachMonth,
    // что умеет Ики на этом сервере: писать ответы, говорить голосом, слушать голос
    caps: { chat: chatReady(), voice: ttsReady(), listen: sttReady() },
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
  if (Number.isInteger(body.remindHour) && body.remindHour! >= -1 && body.remindHour! <= 23) patch.remind_hour = body.remindHour; // -1 — выключены
  if (body.birthDate) {
    if (!body.consent && !u.consent_at) return c.json({ error: 'consent_required' }, 400);
    try {
      const d = parseBirthDate(body.birthDate);
      patch.birth_date = `${d.year}-${String(d.month).padStart(2, '0')}-${String(d.day).padStart(2, '0')}`;
    } catch (e) {
      return c.json({ error: 'bad_date', message: (e as Error).message }, 400);
    }
    if (!u.consent_at) patch.consent_at = new Date().toISOString();
    await track(u.id, 'birth_date', { source: u.source, lang: patch.lang ?? u.lang });
  }
  await updateUser(u.id, patch);
  return c.json(state((await getUser(u.id))!, body.date));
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
  await saveJourney(u.id, r.data);
  // старт цикла без подписки списывает одну разовую цель
  if (action.type === 'start' && r.data.plan?.pass) await updateUser(u.id, { goal_passes: Math.max(0, (u.goal_passes ?? 0) - 1) });
  const ev = FUNNEL[action.type];
  if (ev) await track(u.id, ev, action.type === 'goal' ? { level: action.level } : undefined);
  if (action.type === 'answer' && Object.keys(r.data.answers).length === 9 && Object.keys(before.answers).length < 9) await track(u.id, 'tests_done');
  if (action.type === 'check' && action.done) await track(u.id, 'checkin');
  return c.json(state((await getUser(u.id))!, date));
});

api.post('/invoice', async (c) => {
  const u = c.get('user');
  if (!config.botToken) return c.json({ error: 'payments_disabled' }, 503);
  const { product } = await c.req.json<{ product?: string }>().catch(() => ({ product: undefined }));
  const p: Product = PRODUCTS.includes(product as Product) ? (product as Product) : 'map';
  await track(u.id, 'invoice', { product: p });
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
  await updateUser(u.id, {
    name: clean(b.name, 60) || null,
    gender: b.gender === 'm' || b.gender === 'f' ? b.gender : null,
    city: clean(b.city, 80) || null,
    email: email || null,
    phone: phone || null,
    contacts_consent_at: b.contactsConsent ? (u.contacts_consent_at ?? new Date().toISOString()) : null,
    news: b.news && b.contactsConsent ? 1 : 0,
  });
  await track(u.id, 'account_saved');
  return c.json(state((await getUser(u.id))!));
});

/** Удалить аккаунт и все данные по просьбе человека. Необратимо — клиент спрашивает подтверждение. */
api.delete('/account', async (c) => {
  await deleteUser(c.get('user').id);
  return c.json({ ok: true });
});

/** События с клиента для воронки: экран оплаты показан, оффер открыт и т.п. */
const CLIENT_EVENTS = new Set(['open', 'offer_view', 'offer_cta', 'paywall_view', 'share', 'insight_view']);
api.post('/event', async (c) => {
  const u = c.get('user');
  const { name, meta } = await c.req.json<{ name: string; meta?: Record<string, unknown> }>();
  if (!CLIENT_EVENTS.has(name)) return c.json({ error: 'bad_event' }, 400);
  await track(u.id, name, { ...meta, source: u.source, lang: u.lang as Lang });
  return c.json({ ok: true });
});

/**
 * Перенос из демо: дата рождения, профиль, ответы, цель и план, которые человек уже заполнил в демо-ссылке.
 * Всё проверяется ядром (sanitizeJourney); доступ и оплата не переносятся. Человек подтверждает перенос на экране.
 */
api.post('/import', async (c) => {
  const u = c.get('user');
  const b = await c.req.json<{ birthDate?: string; lang?: string; journey?: unknown; name?: string; gender?: string; city?: string }>().catch(() => null);
  if (!b || typeof b !== 'object') return c.json({ error: 'bad_import' }, 400);
  const lang = b.lang ? normalizeLang(b.lang) : u.lang;
  const patch: Parameters<typeof updateUser>[1] = { lang };
  if (b.birthDate) {
    try {
      const d = parseBirthDate(b.birthDate);
      patch.birth_date = `${d.year}-${String(d.month).padStart(2, '0')}-${String(d.day).padStart(2, '0')}`;
      patch.consent_at = u.consent_at ?? new Date().toISOString(); // согласие — кнопкой «Перенести» на экране переноса
    } catch {
      return c.json({ error: 'bad_date' }, 400);
    }
  }
  const name = clean(b.name, 60);
  if (name) patch.name = name;
  if (b.gender === 'm' || b.gender === 'f') patch.gender = b.gender;
  const city = clean(b.city, 80);
  if (city) patch.city = city;
  await updateUser(u.id, patch);
  await saveJourney(u.id, sanitizeJourney(b.journey, lang));
  await track(u.id, 'demo_import');
  return c.json(state((await getUser(u.id))!));
});

/* ---------- Ики ---------- */

/** Переписка и то, что Ики запомнил. Видно и удаляется самим человеком. */
api.get('/coach', async (c) => {
  const u = c.get('user');
  return c.json({
    messages: access(u).coach ? await coachHistory(u.id) : [],
    memo: u.coach_memo,
    used: await coachCountToday(u.id),
    limit: config.coachDailyLimit,
  });
});

/**
 * Сообщение Ики. Ответ идёт потоком строк JSON: {"t":"кусок текста"} … {"done":true}.
 * Экран печатает текст сразу и начинает озвучку с первой готовой фразы.
 */
api.post('/coach', async (c) => {
  const u = c.get('user');
  if (!access(u).coach) return c.json({ error: 'locked' }, 402);
  if (!chatReady()) return c.json({ error: 'coach_disabled' }, 503);
  // voice — голосовой разговор: ответ короче и разговорнее
  const { text, date, voice } = await c.req.json<{ text?: string; date?: string; voice?: boolean }>().catch(() => ({ text: undefined, date: undefined, voice: false }));
  const msg = typeof text === 'string' ? text.trim().slice(0, 1000) : '';
  if (!msg) return c.json({ error: 'empty' }, 400);
  if ((await coachCountToday(u.id)) >= config.coachDailyLimit) return c.json({ error: 'limit' }, 429);

  const ctx = ctxOf(u, date);
  const d = getJourney(u);
  const history = await coachHistory(u.id, 16);
  await addCoachMessage(u.id, 'user', msg);
  await track(u.id, 'coach_message');
  c.header('Content-Type', 'application/x-ndjson; charset=utf-8');
  c.header('Cache-Control', 'no-cache, no-transform');
  return stream(c, async (s) => {
    let all = '';
    let sent = 0;
    try {
      for await (const piece of chat(systemPrompt(u, d, ctx, !!voice), toMessages(history, msg), voice ? 260 : 450)) {
        all += piece;
        const vis = visible(all);
        if (vis.length > sent) {
          await s.write(JSON.stringify({ t: vis.slice(sent) }) + '\n');
          sent = vis.length;
        }
      }
      const reply = visible(all).trim();
      if (!reply) throw new Error('empty_reply');
      await addCoachMessage(u.id, 'assistant', reply);
      const memo = memoOf(all);
      if (memo) await updateUser(u.id, { coach_memo: addMemo(u.coach_memo, memo, ctx.today) });
      await s.write(JSON.stringify({ done: true, memo: !!memo }) + '\n');
    } catch (e) {
      console.error('coach failed', (e as Error).message);
      await s.write(JSON.stringify({ error: 'coach_failed' }) + '\n');
    }
  });
});

/** Забыть переписку и память Ики. */
api.delete('/coach', async (c) => {
  await clearCoach(c.get('user').id);
  return c.json({ ok: true });
});

/** Озвучка одной-двух фраз ответа. Нет ключа или кончился бесплатный лимит — 503, экран говорит голосом телефона. */
api.post('/tts', async (c) => {
  const u = c.get('user');
  if (!access(u).coach) return c.json({ error: 'locked' }, 402);
  if (!ttsReady()) return c.json({ error: 'tts_disabled' }, 503);
  const { text } = await c.req.json<{ text?: string }>().catch(() => ({ text: undefined }));
  const t = typeof text === 'string' ? text.trim().slice(0, 400) : '';
  if (!t) return c.json({ error: 'empty' }, 400);
  const r = await speak(t, u.lang);
  if (!r.ok || !r.body) return c.json({ error: 'tts_failed', status: r.status }, 503);
  return new Response(r.body, { headers: { 'Content-Type': 'audio/mpeg', 'Cache-Control': 'private, max-age=3600' } });
});

/** Голосовое сообщение → текст. До 2 МБ (около 30 секунд речи). */
api.post('/stt', async (c) => {
  const u = c.get('user');
  if (!access(u).coach) return c.json({ error: 'locked' }, 402);
  if (!sttReady()) return c.json({ error: 'stt_disabled' }, 503);
  const buf = await c.req.arrayBuffer();
  if (!buf.byteLength || buf.byteLength > 2 * 1024 * 1024) return c.json({ error: 'bad_audio' }, 400);
  try {
    return c.json({ text: await transcribe(buf, u.lang) });
  } catch (e) {
    console.error('stt failed', (e as Error).message);
    return c.json({ error: 'stt_failed' }, 503);
  }
});
