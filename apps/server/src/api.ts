import { Hono, type Context } from 'hono';
import { stream } from 'hono/streaming';
import { apply, compat, parseBirthDate, normalizeLang, sanitizeJourney, strengthIds, strengthText, view, LANGS, type Ctx, type JourneyAction, type Lang } from '@karta/core';
import { authFromHeader, LOGIN_CODE_RE, signSession } from './auth.js';
import { config } from './config.js';
import {
  access, addCoachMessage, addPushSub, getReading, saveReading, clearCoach, coachCountToday, coachHistory, deletePushSub, deleteUser, ensureUser, getJourney, getUser,
  friendsOf, getCard, pushCount, pushSubs, saveCard, saveJourney, switchBonus, takeLoginCode, track, updateUser, type UserRow,
} from './db.js';
import { createInvoice, notifyRefReward, PRODUCTS, type Product } from './bot.js';
import { inviteInfo, rewardInvite } from './referral.js';
import { chat, chatReady, sttReady, transcribe } from './ai.js';
import { addMemo, doneOf, memoOf, scrub, scrubStream, settingsOf, systemPrompt, toMessages, visible } from './coach.js';
import { knowledgeFor } from './kb.js';
import { alertOwner } from './alerts.js';
import { readingKey, readingPrompt } from './reading.js';
import { speak, ttsReady } from './tts.js';
import { sendPush, validSubscription, vapidPublicKey } from './webpush.js';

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

/**
 * Вход в установленном приложении: приложение придумало код и открыло бота (t.me/<бот>?start=login_<код>),
 * человек нажал в боте «Да, войти» (bot.ts) — здесь приложение раз в пару секунд спрашивает, подтверждён ли код.
 * Код одноразовый и живёт 10 минут; в ответ — подписанный токен входа.
 */
// карточка для сторис: Telegram берёт картинку по прямой HTTPS-ссылке, поэтому она открыта без входа, но по случайному ключу
publicApi.get('/card/:file', async (c) => {
  const m = /^([0-9a-f]{24})\.jpg$/.exec(c.req.param('file'));
  const png = m ? await getCard(m[1]) : undefined;
  if (!png) return c.text('not found', 404);
  const bytes = Uint8Array.from(atob(png), (ch) => ch.charCodeAt(0));
  return c.body(bytes, 200, {
    'Content-Type': 'image/jpeg',
    'Cache-Control': 'public, max-age=300',
    'Access-Control-Allow-Origin': '*',
    'Content-Disposition': 'inline; filename="iki.jpg"',
  });
});

publicApi.post('/login/poll', async (c) => {
  const { code } = await c.req.json<{ code?: string }>().catch(() => ({ code: undefined }));
  if (typeof code !== 'string' || !LOGIN_CODE_RE.test(code)) return c.json({ error: 'bad_code' }, 400);
  const id = await takeLoginCode(code);
  if (!id) return c.json({ pending: true });
  const token = signSession(id);
  return token ? c.json({ token }) : c.json({ error: 'bot_token_missing' }, 503);
});

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
// фото профиля — только с адресов Telegram (сами данные подписаны Telegram, но храним лишь знакомые адреса)
const PHOTO_RE = /^https:\/\/([a-z0-9-]+\.)*(t\.me|telegram\.org|telegram-cdn\.org|telesco\.pe)\/[^\s"'<>]{1,400}$/;

api.use('*', async (c, next) => {
  const init = authFromHeader(c.req.header('authorization'));
  if (!init) return c.json({ error: 'unauthorized' }, 401);
  // вход с сайта не сообщает язык Telegram — берём язык браузера
  let user = await ensureUser(init.user.id, normalizeLang(init.user.language_code ?? c.req.header('accept-language')), init.startParam);
  // имя, @ и фото из Telegram — вход без пароля: аккаунт это Telegram, прогресс сохраняется на сервере.
  // Вход по сохранённому токену их не несёт — тогда остаётся то, что Telegram прислал в прошлый раз
  if (init.fresh) {
    const tgName = init.user.first_name?.slice(0, 64) ?? null;
    const tgUsername = init.user.username?.slice(0, 64) ?? null;
    const tgPhoto = init.user.photo_url && PHOTO_RE.test(init.user.photo_url) ? init.user.photo_url : null;
    if (tgName !== user.tg_name || tgUsername !== user.tg_username || tgPhoto !== user.tg_photo) {
      await updateUser(user.id, { tg_name: tgName, tg_username: tgUsername, tg_photo: tgPhoto });
      user = (await getUser(user.id))!;
    }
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
  return { birthDate: u.birth_date, lang: u.lang, paid: access(u).mapActive, passes: u.goal_passes ?? 0, today: localToday(u, date), byAnswers: config.mapByAnswers };
}

async function state(u: UserRow, date?: string | null) {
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
        tgName: u.tg_name, tgUsername: u.tg_username, tgPhoto: u.tg_photo,
        name: u.name, gender: u.gender, city: u.city, email: u.email, phone: u.phone,
        contactsConsent: !!u.contacts_consent_at, news: !!u.news,
      },
      remindHour: u.remind_hour,
      remindTg: !!u.remind_tg,
      pushDevices: await pushCount(u.id),
      invite: await inviteInfo(u),
      // подарок к подписке за уже пройденную разовую цель (дней; 0 — не положен)
      switchBonus: (await switchBonus(u.id)).eligible ? config.switchBonusDays : 0,
      compat: !!u.compat,
    },
    price: config.priceMapMonth,
    priceGoal: config.priceGoal,
    priceCoach: config.priceCoachMonth,
    // что умеет Ики на этом сервере: писать ответы, говорить голосом, слушать голос
    // push — открытый ключ для подписки на уведомления (пусто — на сервере не настроены)
    caps: { chat: chatReady(), voice: ttsReady(), listen: sttReady(), push: vapidPublicKey() },
    langs: LANGS,
    journey: view(getJourney(u), ctxOf(u, date)),
  };
}

api.get('/state', async (c) => c.json(await state(c.get('user'), c.req.query('date'))));

/** Дата рождения, согласие, язык, часовой пояс — то, что хранится в профиле пользователя. */
api.post('/profile', async (c) => {
  const u = c.get('user');
  const body = await c.req.json<{ birthDate?: string; consent?: boolean; lang?: string; tzOffset?: number; remindHour?: number; remindTg?: boolean; compat?: boolean; date?: string }>();
  const patch: Parameters<typeof updateUser>[1] = {};
  if (body.lang) patch.lang = normalizeLang(body.lang);
  if (Number.isInteger(body.tzOffset) && Math.abs(body.tzOffset!) <= 14 * 60) patch.tz_offset = body.tzOffset;
  if (Number.isInteger(body.remindHour) && body.remindHour! >= -1 && body.remindHour! <= 23) patch.remind_hour = body.remindHour; // -1 — выключены
  if (typeof body.remindTg === 'boolean') patch.remind_tg = body.remindTg ? 1 : 0;
  if (typeof body.compat === 'boolean') patch.compat = body.compat ? 1 : 0;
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
  return c.json(await state((await getUser(u.id))!, body.date));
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
  if (action.type === 'answer' && Object.keys(r.data.answers).length === 9 && Object.keys(before.answers).length < 9) {
    await track(u.id, 'tests_done');
    await rewardInvite(u, config.botToken ? notifyRefReward : undefined);
  }
  if (action.type === 'check' && action.done) await track(u.id, 'checkin');
  return c.json(await state((await getUser(u.id))!, date));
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
  return c.json(await state((await getUser(u.id))!));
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
  const fresh = (await getUser(u.id))!;
  if (Object.keys(getJourney(fresh).answers).length === 9) await rewardInvite(fresh, config.botToken ? notifyRefReward : undefined);
  return c.json(await state((await getUser(u.id))!));
});

/** Токен входа на год: сайт после входа через Telegram и установленное приложение больше не просят войти заново. */
api.post('/session', (c) => {
  const token = signSession(c.get('user').id);
  return token ? c.json({ token }) : c.json({ error: 'bot_token_missing' }, 503);
});

/* ---------- пуш-уведомления ---------- */

/** Подписка этого устройства (браузер или приложение со значка). */
/**
 * Совместимость с друзьями по ссылке-приглашению: только когда у обоих готова карта и никто не выключил.
 * Другу видны лишь имя и названия сильных сторон — без даты рождения и без расчёта.
 */
api.get('/friends', async (c) => {
  const u = c.get('user');
  const mine = strengthIds(getJourney(u), ctxOf(u));
  if (!u.compat || !mine) return c.json({ friends: [] });
  const out = [];
  for (const f of await friendsOf(u.id)) {
    const theirs = strengthIds(getJourney(f), ctxOf(f));
    if (!theirs) continue;
    const title = (id: number) => strengthText(id, u.lang).title;
    out.push({ name: f.name || f.tg_name || (u.lang === 'ru' ? 'Друг' : 'Friend'), me: mine.map(title), them: theirs.map(title), ...compat(mine, theirs, u.lang) });
  }
  return c.json({ friends: out });
});

const JPEG_SIG = [0xff, 0xd8, 0xff];
/** Сохранить карточку, нарисованную в приложении: только JPEG до 600 КБ, одна на человека. */
api.post('/card', async (c) => {
  const u = c.get('user');
  const buf = new Uint8Array(await c.req.arrayBuffer());
  if (buf.length < 100 || buf.length > 600_000 || JPEG_SIG.some((b, i) => buf[i] !== b)) return c.json({ error: 'bad_image' }, 400);
  let bin = '';
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  const key = await saveCard(u.id, btoa(bin));
  await track(u.id, 'card_saved');
  return c.json({ url: `${new URL(c.req.url).origin}/api/card/${key}.jpg` });
});

api.post('/push', async (c) => {
  const u = c.get('user');
  if (!vapidPublicKey()) return c.json({ error: 'push_disabled' }, 503);
  const b = await c.req.json<{ subscription?: unknown }>().catch(() => ({ subscription: undefined }));
  const sub = validSubscription(b.subscription);
  if (!sub) return c.json({ error: 'bad_subscription' }, 400);
  const fresh = !(await pushSubs(u.id)).some((s) => s.endpoint === sub.endpoint);
  await addPushSub(u.id, sub);
  if (fresh) await track(u.id, 'push_on');
  return c.json({ ok: true, devices: await pushCount(u.id) });
});

api.delete('/push', async (c) => {
  const u = c.get('user');
  const { endpoint } = await c.req.json<{ endpoint?: string }>().catch(() => ({ endpoint: undefined }));
  if (typeof endpoint === 'string') await deletePushSub(endpoint, u.id);
  return c.json({ ok: true, devices: await pushCount(u.id) });
});

/** Пробное уведомление на все устройства человека — проверить, что всё дошло. */
api.post('/push/test', async (c) => {
  const u = c.get('user');
  if (!vapidPublicKey()) return c.json({ error: 'push_disabled' }, 503);
  const ru = u.lang === 'ru';
  const hour = u.remind_hour;
  const msg = {
    title: 'iki',
    body: hour < 0
      ? (ru ? 'Уведомления работают. Напоминания сейчас выключены — выбери час в настройках.' : 'Notifications work. Reminders are off right now — pick an hour in settings.')
      : (ru ? `Уведомления работают. В ${hour}:00 пришлю шаг на сегодня.` : `Notifications work. At ${hour}:00 I'll send today's step.`),
    url: '/', tag: 'iki-test', lang: u.lang,
  };
  let sent = 0;
  let failed = 0;
  for (const s of await pushSubs(u.id)) {
    const r = await sendPush(s, msg).catch(() => ({ ok: false, gone: false, status: 0 }));
    if (r.gone) await deletePushSub(s.endpoint);
    if (r.ok) sent++;
    else failed++;
  }
  return c.json({ sent, failed, devices: await pushCount(u.id) });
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
  // voice — голосовой разговор: ответ короче и разговорнее
  const { text, date, voice } = await c.req.json<{ text?: string; date?: string; voice?: boolean }>().catch(() => ({ text: undefined, date: undefined, voice: false }));
  return coachReply(c, typeof text === 'string' ? text : '', date, !!voice);
});

/**
 * Реплика голосом одним запросом: запись (WAV) → распознавание → ответ Ики потоком.
 * Первой строкой — { you: «что услышали» }; на один круг к серверу меньше, чем /stt + /coach.
 */
api.post('/voice', async (c) => {
  const u = c.get('user');
  if (!access(u).coach) return c.json({ error: 'locked' }, 402);
  if (!sttReady()) return c.json({ error: 'stt_disabled' }, 503);
  const buf = await c.req.arrayBuffer();
  if (!buf.byteLength || buf.byteLength > 2 * 1024 * 1024) return c.json({ error: 'bad_audio' }, 400);
  let heard = '';
  try {
    heard = (await transcribe(buf, u.lang)).trim();
  } catch (e) {
    console.error('stt failed', (e as Error).message);
    return c.json({ error: 'stt_failed' }, 503);
  }
  // продолжение фразы, сказанное до этой записи (человек перебил сам себя)
  const before = (c.req.header('x-before') ? decodeURIComponent(c.req.header('x-before')!) : '').slice(0, 600);
  const text = [before, heard].filter(Boolean).join(' ').trim();
  if (!text) return c.json({ you: '' });
  return coachReply(c, text, c.req.query('date'), true, text);
});

/** Закончился бесплатный дневной лимит Workers AI (10 000 нейронов) — до полуночи по UTC. */
const quotaOver = (detail: string) => /4006|neuron|daily free allocation/i.test(detail);

async function coachReply(c: Context<Env>, raw: string, date: string | undefined, voice: boolean, you?: string) {
  const u = c.get('user');
  if (!access(u).coach) return c.json({ error: 'locked' }, 402);
  if (!chatReady()) return c.json({ error: 'coach_disabled' }, 503);
  const msg = raw.trim().slice(0, 1000);
  if (!msg) return c.json({ error: 'empty' }, 400);
  if ((await coachCountToday(u.id)) >= config.coachDailyLimit) return c.json({ error: 'limit' }, 429);

  const ctx = ctxOf(u, date);
  const d = getJourney(u);
  const history = await coachHistory(u.id, 16);
  await addCoachMessage(u.id, 'user', msg);
  await track(u.id, 'coach_message');
  const knowledge = await knowledgeFor(msg, ctx.lang);
  c.header('Content-Type', 'application/x-ndjson; charset=utf-8');
  c.header('Cache-Control', 'no-cache, no-transform');
  return stream(c, async (s) => {
    if (you !== undefined) await s.write(JSON.stringify({ you }) + '\n');
    let all = '';
    const out = scrubStream(ctx.lang);
    try {
      for await (const piece of chat(systemPrompt(u, d, ctx, voice), toMessages(history, msg), voice ? 260 : 450, knowledge)) {
        all += piece;
        const t = out.next(visible(all));
        if (t) await s.write(JSON.stringify({ t }) + '\n');
      }
      const last = out.end(visible(all));
      if (last) await s.write(JSON.stringify({ t: last }) + '\n');
      const reply = scrub(visible(all), ctx.lang).trim();
      if (!reply) throw new Error('empty_reply');
      await addCoachMessage(u.id, 'assistant', reply);
      const memo = memoOf(all);
      if (memo) await updateUser(u.id, { coach_memo: addMemo(u.coach_memo, memo, ctx.today) });
      // Ики отметил задачи, которые человек назвал сделанными, — только открытые задачи на сегодня
      const checked: string[] = [];
      let jd = d;
      const v = view(d, ctx);
      const open = new Set('plan' in v && v.plan ? v.plan.today.filter((x) => !x.done).map((x) => x.id) : []);
      for (const id of doneOf(all).filter((x) => open.has(x))) {
        const r = apply(jd, { type: 'check', id, done: true }, ctx);
        if ('data' in r) { jd = r.data; checked.push(id); }
      }
      // настройки по просьбе человека: час напоминаний и ритм (ядро проверяет допустимые значения)
      const changed: string[] = [];
      const set = settingsOf(all);
      if (set.rhythm && jd.profile) {
        const r = apply(jd, { type: 'profile', profile: { ...jd.profile, ...set.rhythm } }, ctx);
        if ('data' in r) { jd = r.data; changed.push('rhythm'); }
      }
      if (checked.length || changed.includes('rhythm')) await saveJourney(u.id, jd);
      if (checked.length) await track(u.id, 'checkin', { via: 'iki', n: checked.length });
      if (set.remind !== undefined && set.remind !== u.remind_hour) {
        await updateUser(u.id, { remind_hour: set.remind });
        changed.push('remind');
      }
      if (changed.length) await track(u.id, 'iki_settings', { changed });
      await s.write(JSON.stringify({ done: true, memo: !!memo, checked, changed }) + '\n');
    } catch (e) {
      const detail = String((e as Error)?.message ?? e).slice(0, 160);
      console.error('coach failed', detail);
      await alertOwner(quotaOver(detail) ? 'quota' : 'coach', detail);
      // detail — короткая причина для экрана: по ней видно, что сломалось, без доступа к логам
      await s.write(JSON.stringify({ error: quotaOver(detail) ? 'quota' : 'coach_failed', detail }) + '\n');
    }
  });
}

/* ---------- личный разбор ---------- */

/** Готовый разбор под текущие ответы или null. */
api.get('/reading', async (c) => {
  const u = c.get('user');
  const d = getJourney(u);
  return c.json({ text: (await getReading(u.id, readingKey(d), u.lang)) ?? null });
});

/** Собрать разбор: поток текста, как у Ики; готовый текст сохраняется. Бесплатно — это часть «узнать, кто ты». */
api.post('/reading', async (c) => {
  const u = c.get('user');
  if (!chatReady()) return c.json({ error: 'coach_disabled' }, 503);
  const d = getJourney(u);
  if (Object.keys(d.answers).length < 9) return c.json({ error: 'tests_first' }, 400);
  const ctx = ctxOf(u, c.req.query('date'));
  const key = readingKey(d);
  const ready = await getReading(u.id, key, u.lang);
  c.header('Content-Type', 'application/x-ndjson; charset=utf-8');
  c.header('Cache-Control', 'no-cache, no-transform');
  const v = view(d, ctx);
  const knowledge = 'result' in v && v.result ? await knowledgeFor(v.result.strengths.map((s) => s.title).join(' '), ctx.lang) : '';
  return stream(c, async (s) => {
    if (ready) {
      await s.write(JSON.stringify({ t: ready }) + '\n');
      await s.write(JSON.stringify({ done: true }) + '\n');
      return;
    }
    let all = '';
    const out = scrubStream(ctx.lang);
    try {
      const ask = ctx.lang === 'ru' ? 'Напиши мой личный разбор.' : 'Write my personal reading.';
      for await (const piece of chat(readingPrompt(u, d, ctx), [{ role: 'user', content: ask }], 2000, knowledge)) {
        all += piece;
        const t = out.next(visible(all));
        if (t) await s.write(JSON.stringify({ t }) + '\n');
      }
      const last = out.end(visible(all));
      if (last) await s.write(JSON.stringify({ t: last }) + '\n');
      const text = scrub(visible(all), ctx.lang).trim();
      if (text.length < 200) throw new Error('short_reading');
      await saveReading(u.id, key, u.lang, text);
      await track(u.id, 'reading_ready');
      await s.write(JSON.stringify({ done: true }) + '\n');
    } catch (e) {
      const detail = String((e as Error)?.message ?? e).slice(0, 160);
      console.error('reading failed', detail);
      await alertOwner(quotaOver(detail) ? 'quota' : 'reading', detail);
      await s.write(JSON.stringify({ error: quotaOver(detail) ? 'quota' : 'reading_failed', detail }) + '\n');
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
