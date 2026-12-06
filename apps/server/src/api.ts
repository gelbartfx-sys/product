import { Hono } from 'hono';
import {
  BLOCKS, UNLOCK_FORM, QUESTION_RULES, calcMatrix, parseBirthDate, hasTier, questions, validateAnswer, normalizeLang,
  todayActions, streak, cycleDay, validateMap, LANGS, humanProfile, blockQualities, spherePotential, sphereProgress,
  type Answer, type ActionMap, type Lang,
} from '@karta/core';
import { authFromHeader } from './auth.js';
import { config } from './config.js';
import {
  access, ensureUser, getAnswers, getMap, getUser, saveAnswer, saveMap, getCheckins, setCheckin, track, updateUser,
  type UserRow,
} from './db.js';
import { blockText, ikigaiMapText, buildActionMap } from './generate.js';
import { createInvoice, type Product } from './bot.js';

type Env = { Variables: { user: UserRow } };
export const api = new Hono<Env>();

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

api.use('*', async (c, next) => {
  const init = authFromHeader(c.req.header('authorization'));
  if (!init) return c.json({ error: 'unauthorized' }, 401);
  const user = ensureUser(init.user.id, normalizeLang(init.user.language_code), init.startParam);
  c.set('user', user);
  await next();
});

function state(u: UserRow) {
  const a = access(u);
  const base = {
    user: {
      lang: u.lang,
      birthDate: u.birth_date,
      consent: !!u.consent_at,
      ...a,
      subUntil: u.sub_until,
      remindHour: u.remind_hour,
    },
    prices: { ikigai: config.priceIkigai, mapMonth: config.priceMapMonth },
    langs: LANGS,
  };
  if (!u.birth_date) return base;
  // расчёт остаётся на сервере: клиенту — только качества, сферы и разделы
  const m = calcMatrix(u.birth_date);
  return {
    ...base,
    profile: humanProfile(m, u.lang),
    spheres: spherePotential(m),
    blocks: BLOCKS.map((b) => ({
      id: b.id,
      tier: b.tier,
      unlocked: hasTier(b.tier, a),
      title: b.title[u.lang],
      teaser: b.teaser[u.lang],
      qualities: blockQualities(m, b.id, u.lang),
    })),
  };
}

api.get('/state', (c) => c.json(state(c.get('user'))));

api.post('/profile', async (c) => {
  const u = c.get('user');
  const body = await c.req.json<{ birthDate?: string; consent?: boolean; lang?: string; tzOffset?: number; remindHour?: number }>();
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
  return c.json(state(getUser(u.id)!));
});

api.get('/block/:id', async (c) => {
  const u = c.get('user');
  const def = BLOCKS.find((b) => b.id === c.req.param('id'));
  if (!def) return c.json({ error: 'not_found' }, 404);
  if (!u.birth_date) return c.json({ error: 'no_birth_date' }, 400);
  if (!hasTier(def.tier, access(u))) return c.json({ error: 'locked', tier: def.tier }, 402);
  track(u.id, 'block_open', { block: def.id });
  return c.json({ id: def.id, title: def.title[u.lang], text: await blockText(u, def.id) });
});

api.get('/form', (c) => {
  const lang = c.get('user').lang;
  return c.json(UNLOCK_FORM.map((q) => ({ id: q.id, title: q.title[lang], options: q.options[lang] })));
});

api.post('/form', async (c) => {
  const u = c.get('user');
  const body = await c.req.json<Record<string, number>>();
  const clean: Record<string, number> = {};
  for (const q of UNLOCK_FORM) {
    const i = body[q.id];
    if (!Number.isInteger(i) || i < 0 || i >= q.options.ru.length) return c.json({ error: 'bad_form', field: q.id }, 400);
    clean[q.id] = i;
  }
  updateUser(u.id, { form_json: JSON.stringify(clean), form_done: 1 });
  track(u.id, 'form_done', clean);
  return c.json(state(getUser(u.id)!));
});

api.get('/questions', (c) => {
  const u = c.get('user');
  return c.json({ questions: questions(u.lang), answers: getAnswers(u.id), unlocked: hasTier('ikigai', access(u)) });
});

api.put('/answers/:q', async (c) => {
  const u = c.get('user');
  if (!hasTier('ikigai', access(u))) return c.json({ error: 'locked', tier: 'ikigai' }, 402);
  const q = Number(c.req.param('q'));
  const rule = QUESTION_RULES[q];
  if (!rule) return c.json({ error: 'not_found' }, 404);
  const a = await c.req.json<Answer>();
  const err = validateAnswer(rule, a, questions(u.lang)[q].options.length);
  if (err) return c.json({ error: 'bad_answer', reason: err }, 400);
  saveAnswer(u.id, q, { selected: a.selected, top: a.top, own: a.own?.trim() || undefined });
  return c.json({ ok: true });
});

api.get('/ikigai-map', async (c) => {
  const u = c.get('user');
  if (!hasTier('ikigai', access(u))) return c.json({ error: 'locked', tier: 'ikigai' }, 402);
  const answered = Object.keys(getAnswers(u.id)).length;
  const required = QUESTION_RULES.filter((r) => !r.extra).length;
  if (answered < required) return c.json({ error: 'not_enough_answers', answered, required }, 400);
  track(u.id, 'ikigai_map');
  return c.json({ text: await ikigaiMapText(u) });
});

api.post('/invoice', async (c) => {
  const u = c.get('user');
  const { product } = await c.req.json<{ product: Product }>();
  if (product !== 'ikigai' && product !== 'map') return c.json({ error: 'bad_product' }, 400);
  if (!config.botToken) return c.json({ error: 'payments_disabled' }, 503);
  track(u.id, 'invoice', { product });
  return c.json({ link: await createInvoice(u.id, u.lang, product) });
});

api.get('/action-map', async (c) => {
  const u = c.get('user');
  if (!hasTier('map', access(u))) return c.json({ error: 'locked', tier: 'map' }, 402);
  let map = getMap(u.id);
  if (!map) {
    map = await buildActionMap(u);
    saveMap(u.id, map);
  }
  return c.json(map);
});

api.put('/action-map', async (c) => {
  const u = c.get('user');
  if (!hasTier('map', access(u))) return c.json({ error: 'locked', tier: 'map' }, 402);
  const map = await c.req.json<ActionMap>();
  const err = validateMap(map);
  if (err) return c.json({ error: 'bad_map', reason: err }, 400);
  saveMap(u.id, map);
  return c.json({ ok: true });
});

function addDays(date: string, n: number) {
  const d = new Date(date + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

api.get('/today', (c) => {
  const u = c.get('user');
  if (!hasTier('map', access(u))) return c.json({ error: 'locked', tier: 'map' }, 402);
  const date = c.req.query('date') ?? new Date().toISOString().slice(0, 10);
  if (!DATE_RE.test(date)) return c.json({ error: 'bad_date' }, 400);
  const map = getMap(u.id);
  if (!map) return c.json({ error: 'no_map' }, 404);
  const all = getCheckins(u.id, addDays(date, -90));
  const actions = todayActions(map, date, all.filter((x) => x.date < date));
  const week = Array.from({ length: 7 }, (_, i) => {
    const d = addDays(date, i - 6);
    return { date: d, count: all.filter((x) => x.date === d).length };
  });
  return c.json({
    date,
    goal: map.goal,
    actions,
    done: all.filter((x) => x.date === date).map((x) => x.actionId),
    streak: streak(all, date),
    cycleDay: cycleDay(map, date),
    week,
    spheres: sphereProgress(map, all, date),
  });
});

api.post('/checkin', async (c) => {
  const u = c.get('user');
  if (!hasTier('map', access(u))) return c.json({ error: 'locked', tier: 'map' }, 402);
  const { date, actionId, done } = await c.req.json<{ date: string; actionId: string; done: boolean }>();
  if (!DATE_RE.test(date) || typeof actionId !== 'string' || actionId.length > 20) return c.json({ error: 'bad_checkin' }, 400);
  setCheckin(u.id, date, actionId, !!done);
  if (done) track(u.id, 'checkin');
  return c.json({ ok: true });
});

/** События с клиента для воронки: экран оплаты показан, вкладка открыта и т.п. */
const CLIENT_EVENTS = new Set(['open', 'paywall_view', 'share', 'tab']);
api.post('/event', async (c) => {
  const u = c.get('user');
  const { name, meta } = await c.req.json<{ name: string; meta?: Record<string, unknown> }>();
  if (!CLIENT_EVENTS.has(name)) return c.json({ error: 'bad_event' }, 400);
  track(u.id, name, { ...meta, source: u.source, lang: u.lang as Lang });
  return c.json({ ok: true });
});
