import { emptyJourney, type Access, type Answer, type JourneyData, type Lang } from '@karta/core';
import { freeAccess } from './config.js';

/**
 * Хранилище. Запросы одни и те же, а база подставляется при запуске:
 * локально и на своём сервере — node:sqlite (sqlite.ts), в Cloudflare Workers — D1 (d1.ts).
 * Схема — apps/server/migrations/*.sql.
 */
export interface Sql {
  first<T>(q: string, ...p: unknown[]): Promise<T | undefined>;
  all<T>(q: string, ...p: unknown[]): Promise<T[]>;
  run(q: string, ...p: unknown[]): Promise<void>;
}

let sql: Sql | null = null;
export function useSql(s: Sql) {
  sql = s;
}
function db(): Sql {
  if (!sql) throw new Error('База не подключена: вызовите useSql()');
  return sql;
}

export interface UserRow {
  id: number;
  lang: Lang;
  birth_date: string | null;
  source: string | null;
  consent_at: string | null;
  form_json: string | null;
  form_done: number;
  ikigai_paid: number;
  sub_until: string | null;
  tz_offset: number;
  remind_hour: number;
  last_remind: string | null;
  journey_json: string | null;
  goal_passes: number;
  plan_active: number;
  tg_name: string | null;
  tg_username: string | null;
  name: string | null;
  gender: string | null;   // 'm' | 'f' — только чтобы правильно обращаться
  city: string | null;
  email: string | null;
  phone: string | null;
  contacts_consent_at: string | null;
  news: number;
  coach_until: string | null;
  coach_memo: string | null;
  tg_photo: string | null;
  remind_tg: number;
  ref_by: number | null;
  ref_rewarded: number;
  compat: number; // 1 — друзья по ссылке видят совместимость
}

export function getUser(id: number) {
  return db().first<UserRow>('SELECT * FROM users WHERE id = ?', id);
}

export async function ensureUser(id: number, lang: Lang, source?: string | null): Promise<UserRow> {
  await db().run('INSERT INTO users (id, lang, source) VALUES (?, ?, ?) ON CONFLICT(id) DO NOTHING', id, lang, source ?? null);
  if (source) await db().run('UPDATE users SET source = ? WHERE id = ? AND source IS NULL', source, id);
  return (await getUser(id))!;
}

const UPDATABLE = ['lang', 'birth_date', 'consent_at', 'form_json', 'form_done', 'ikigai_paid', 'sub_until', 'tz_offset', 'remind_hour', 'last_remind', 'journey_json', 'goal_passes', 'plan_active',
  'tg_name', 'tg_username', 'name', 'gender', 'city', 'email', 'phone', 'contacts_consent_at', 'news', 'coach_until', 'coach_memo', 'tg_photo', 'remind_tg', 'ref_by', 'ref_rewarded', 'compat'] as const;
type Updatable = (typeof UPDATABLE)[number];

export async function updateUser(id: number, patch: Partial<Pick<UserRow, Updatable>>) {
  const keys = Object.keys(patch).filter((k) => (UPDATABLE as readonly string[]).includes(k)) as Updatable[];
  if (!keys.length) return;
  await db().run(`UPDATE users SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`, ...keys.map((k) => patch[k] ?? null), id);
}

const active = (until: string | null) => !!until && new Date(until).getTime() > Date.now();

export function access(u: UserRow): Access & { coach: boolean } {
  // владелец и тестировщики (FREE_ACCESS_IDS) видят всё без оплаты
  const coach = freeAccess(u) || active(u.coach_until);
  return {
    formDone: !!u.form_done,
    ikigaiPaid: !!u.ikigai_paid,
    // Ики включает и сам путь: тариф с ИИ — это подписка на путь плюс сопровождение
    mapActive: active(u.sub_until) || coach,
    coach,
  };
}

export function getJourney(u: UserRow): JourneyData {
  if (!u.journey_json) return emptyJourney();
  try {
    return { ...emptyJourney(), ...(JSON.parse(u.journey_json) as JourneyData) };
  } catch {
    return emptyJourney();
  }
}

export function saveJourney(id: number, d: JourneyData) {
  return updateUser(id, { journey_json: JSON.stringify(d), plan_active: d.plan ? 1 : 0 });
}

/* ---------- разборы (generate.ts, пока не подключён к пути) ---------- */

export async function getAnswers(userId: number): Promise<Record<number, Answer>> {
  const rows = await db().all<{ q: number; json: string }>('SELECT q, json FROM answers WHERE user_id = ?', userId);
  return Object.fromEntries(rows.map((r) => [r.q, JSON.parse(r.json)]));
}

export async function getReading(userId: number, key: string, lang: Lang) {
  return (await db().first<{ text: string }>('SELECT text FROM readings WHERE user_id = ? AND key = ? AND lang = ?', userId, key, lang))?.text;
}

export function saveReading(userId: number, key: string, lang: Lang, text: string) {
  return db().run("INSERT INTO readings (user_id, key, lang, text) VALUES (?, ?, ?, ?) ON CONFLICT(user_id, key, lang) DO UPDATE SET text = excluded.text, created_at = datetime('now')",
    userId, key, lang, text);
}

/* ---------- оплаты и события ---------- */

export function recordPayment(chargeId: string, userId: number, product: string, stars: number) {
  return db().run('INSERT OR IGNORE INTO payments (charge_id, user_id, product, stars) VALUES (?, ?, ?, ?)', chargeId, userId, product, stars);
}

/**
 * Подарок за переход с разовой цели на подписку: есть оплаченная (не возвращённая) разовая цель.
 * given — подарок уже выдан (он остаётся с человеком: каждый срок подписки длиннее на эти дни).
 */
export async function switchBonus(userId: number) {
  const goal = await db().first<{ x: number }>(`SELECT 1 AS x FROM payments WHERE user_id = ? AND product = 'goal' AND refunded_at IS NULL LIMIT 1`, userId);
  const given = await db().first<{ x: number }>(`SELECT 1 AS x FROM events WHERE user_id = ? AND name = 'switch_bonus' LIMIT 1`, userId);
  return { eligible: !!goal && !given, given: !!given };
}

/** Последняя оплата подписки — чтобы при переходе на Ики не списывать старую подписку дважды. */
export async function lastCharge(userId: number, product: string) {
  return (await db().first<{ charge_id: string }>('SELECT charge_id FROM payments WHERE user_id = ? AND product = ? ORDER BY created_at DESC LIMIT 1', userId, product))?.charge_id;
}

/** События воронки: по ним считаем конверсию каждой гипотезы (источник × язык). */
export function track(userId: number | null, name: string, meta?: Record<string, unknown>) {
  return db().run('INSERT INTO events (user_id, name, meta) VALUES (?, ?, ?)', userId, name, meta ? JSON.stringify(meta) : null);
}

/** Кому слать напоминания: идёт цикл и напоминания не выключены. Доступ проверяет ядро. */
export function remindable() {
  return db().all<UserRow>('SELECT * FROM users WHERE plan_active = 1 AND remind_hour >= 0');
}

/* ---------- Ики ---------- */

export interface CoachMessage { role: 'user' | 'assistant'; text: string; created_at: string }

export async function coachHistory(userId: number, limit = 40): Promise<CoachMessage[]> {
  const rows = await db().all<CoachMessage>('SELECT role, text, created_at FROM coach_messages WHERE user_id = ? ORDER BY id DESC LIMIT ?', userId, limit);
  return rows.reverse();
}

export function addCoachMessage(userId: number, role: CoachMessage['role'], text: string) {
  return db().run('INSERT INTO coach_messages (user_id, role, text) VALUES (?, ?, ?)', userId, role, text);
}

/** Сколько человек написал Ики с начала суток (UTC) — для дневного лимита. */
export async function coachCountToday(userId: number) {
  const r = await db().first<{ n: number }>("SELECT COUNT(*) AS n FROM coach_messages WHERE user_id = ? AND role = 'user' AND created_at >= date('now')", userId);
  return r?.n ?? 0;
}

/** Забыть переписку и всё, что Ики запомнил. */
export async function clearCoach(userId: number) {
  await db().run('DELETE FROM coach_messages WHERE user_id = ?', userId);
  await updateUser(userId, { coach_memo: null });
}

/* ---------- пуш-уведомления ---------- */

export interface PushSub { endpoint: string; user_id: number; p256dh: string; auth: string }

/** Подписка устройства. Один браузер — одна подписка; у человека храним не больше 10 последних устройств. */
export async function addPushSub(userId: number, s: { endpoint: string; p256dh: string; auth: string }) {
  await db().run(`INSERT INTO push_subs (endpoint, user_id, p256dh, auth) VALUES (?, ?, ?, ?)
    ON CONFLICT(endpoint) DO UPDATE SET user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth`, s.endpoint, userId, s.p256dh, s.auth);
  await db().run(`DELETE FROM push_subs WHERE user_id = ? AND endpoint NOT IN
    (SELECT endpoint FROM push_subs WHERE user_id = ? ORDER BY created_at DESC LIMIT 10)`, userId, userId);
}

export function pushSubs(userId: number) {
  return db().all<PushSub>('SELECT endpoint, user_id, p256dh, auth FROM push_subs WHERE user_id = ?', userId);
}

export async function pushCount(userId: number) {
  return (await db().first<{ n: number }>('SELECT COUNT(*) AS n FROM push_subs WHERE user_id = ?', userId))?.n ?? 0;
}

/** userId — удалить только свою подписку (запрос из приложения); без него — подписка истекла (ответ службы пушей). */
export function deletePushSub(endpoint: string, userId?: number) {
  return userId === undefined
    ? db().run('DELETE FROM push_subs WHERE endpoint = ?', endpoint)
    : db().run('DELETE FROM push_subs WHERE endpoint = ? AND user_id = ?', endpoint, userId);
}

/* ---------- вход через бота (установленное приложение) ---------- */

/** Человек подтвердил вход кнопкой в боте. Старые коды заодно чистим. */
export async function confirmLoginCode(code: string, userId: number) {
  await db().run("DELETE FROM login_codes WHERE created_at < datetime('now', '-1 day')");
  await db().run('INSERT OR IGNORE INTO login_codes (code, user_id) VALUES (?, ?)', code, userId);
}

/** Код подтверждён не позже 10 минут назад — отдаём id один раз и удаляем код. */
export async function takeLoginCode(code: string) {
  const r = await db().first<{ user_id: number }>("SELECT user_id FROM login_codes WHERE code = ? AND created_at >= datetime('now', '-10 minutes')", code);
  if (r) await db().run('DELETE FROM login_codes WHERE code = ?', code);
  return r?.user_id ?? null;
}

/* ---------- база знаний Ики (kb.ts) ---------- */

export async function kbAdd(topic: string, parts: string[]) {
  await db().run('DELETE FROM kb WHERE topic = ?', topic); // тот же документ ещё раз — заменить
  for (const t of parts) await db().run('INSERT INTO kb (topic, text) VALUES (?, ?)', topic, t);
}

export function kbSearch(match: string, limit: number) {
  return db().all<{ topic: string; text: string }>('SELECT topic, text FROM kb WHERE kb MATCH ? ORDER BY bm25(kb) LIMIT ?', match, limit);
}

export async function kbStats() {
  return (await db().first<{ docs: number; parts: number }>('SELECT COUNT(DISTINCT topic) AS docs, COUNT(*) AS parts FROM kb')) ?? { docs: 0, parts: 0 };
}

export function kbClear() {
  return db().run('DELETE FROM kb');
}

/** Сколько друзей пришло по ссылке и сколько из них прошли тесты (награда выдана). */
export async function refCounts(userId: number) {
  const r = await db().first<{ invited: number; rewarded: number }>(
    'SELECT COUNT(*) AS invited, COALESCE(SUM(ref_rewarded), 0) AS rewarded FROM users WHERE ref_by = ?', userId);
  return { invited: r?.invited ?? 0, rewarded: r?.rewarded ?? 0 };
}

/** Шаги воронки для /stats владельца — по порядку пути человека. */
export const FUNNEL_STEPS = ['bot_start', 'offer_cta', 'profile_done', 'tests_done', 'result_seen', 'goal_set', 'plan_started', 'checkin', 'week_checkin', 'coach_message', 'invoice', 'paid'] as const;

/** Сводка за последние `days` дней: новые люди, уникальные люди на каждом шаге, звёзды (без возвратов). */
export async function funnelStats(days: number) {
  const since = `-${Math.max(1, Math.min(365, Math.floor(days)))} days`;
  const rows = await db().all<{ name: string; n: number }>(
    `SELECT name, COUNT(DISTINCT user_id) AS n FROM events WHERE created_at >= datetime('now', ?) GROUP BY name`, since);
  const by = Object.fromEntries(rows.map((r) => [r.name, r.n]));
  const users = await db().first<{ total: number; fresh: number }>(
    `SELECT COUNT(*) AS total, COALESCE(SUM(created_at >= datetime('now', ?)), 0) AS fresh FROM users`, since);
  const pay = await db().first<{ stars: number; n: number }>(
    `SELECT COALESCE(SUM(stars), 0) AS stars, COUNT(*) AS n FROM payments WHERE refunded_at IS NULL AND created_at >= datetime('now', ?)`, since);
  // первый шаг в день оплаты (по UTC-дате): заплатил и сразу начал
  const first = await db().first<{ paid: number; started: number }>(
    `SELECT COUNT(DISTINCT p.user_id) AS paid,
       COUNT(DISTINCT CASE WHEN EXISTS (SELECT 1 FROM events c WHERE c.user_id = p.user_id AND c.name = 'checkin' AND date(c.created_at) = date(p.created_at)) THEN p.user_id END) AS started
     FROM events p WHERE p.name = 'paid' AND p.created_at >= datetime('now', ?)`, since);
  // D7: пришли 7…(days+7) дней назад — сколько из них что-то сделали через неделю и позже
  const d7 = await db().first<{ cohort: number; back: number }>(
    `SELECT COUNT(*) AS cohort,
       COALESCE(SUM(EXISTS (SELECT 1 FROM events e WHERE e.user_id = u.id AND e.created_at >= datetime(u.created_at, '+7 days'))), 0) AS back
     FROM users u WHERE u.created_at < datetime('now', '-7 days') AND u.created_at >= datetime('now', ?)`, `-${Math.max(1, Math.min(365, Math.floor(days))) + 7} days`);
  // первое продление подписки: из тех, чья первая оплата подписки была больше 32 дней назад, сколько заплатили второй раз
  const renew = await db().first<{ due: number; renewed: number }>(
    `SELECT COUNT(*) AS due, COALESCE(SUM(n >= 2), 0) AS renewed FROM (
       SELECT user_id, COUNT(*) AS n, MIN(created_at) AS first FROM payments
       WHERE product IN ('map', 'coach') AND refunded_at IS NULL GROUP BY user_id
     ) WHERE first < datetime('now', '-32 days')`);
  const invited = await db().first<{ n: number }>(
    `SELECT COUNT(*) AS n FROM users WHERE ref_by IS NOT NULL AND created_at >= datetime('now', ?)`, since);
  return {
    total: users?.total ?? 0, fresh: users?.fresh ?? 0,
    steps: FUNNEL_STEPS.map((name) => ({ name, n: by[name] ?? 0 })),
    stars: pay?.stars ?? 0, payments: pay?.n ?? 0,
    firstStep: { paid: first?.paid ?? 0, started: first?.started ?? 0 },
    d7: { cohort: d7?.cohort ?? 0, back: d7?.back ?? 0 },
    renew: { due: renew?.due ?? 0, renewed: renew?.renewed ?? 0 },
    invited: invited?.n ?? 0,
  };
}

/** Карточка для сторис: одна на человека, ключ сохраняется между перерисовками (ссылки в уже выложенных сторис не ломаются). */
export async function saveCard(userId: number, png: string) { // png — base64 картинки (JPEG; имя колонки историческое)
  const old = await db().first<{ key: string }>('SELECT key FROM cards WHERE user_id = ?', userId);
  const key = old?.key ?? Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');
  if (old) await db().run(`UPDATE cards SET png = ?, created_at = datetime('now') WHERE user_id = ?`, png, userId);
  else await db().run('INSERT INTO cards (key, user_id, png) VALUES (?, ?, ?)', key, userId, png);
  return key;
}

export async function getCard(key: string) {
  return (await db().first<{ png: string }>('SELECT png FROM cards WHERE key = ?', key))?.png;
}

/** Кто мог уйти: была подписка (путь или Ики), напоминания не выключены. Остальное (доступ уже кончился, сколько дней) решает reminders.ts. */
export function lapsedCandidates() {
  return db().all<UserRow>(`SELECT * FROM users WHERE remind_hour >= 0 AND remind_tg = 1 AND (sub_until IS NOT NULL OR coach_until IS NOT NULL)`);
}

/** Письмо возврата с этим ключом уже уходило? (ключ — день паузы и дата конца доступа, чтобы после новой подписки всё началось заново) */
export async function winbackSent(userId: number, key: string) {
  return !!(await db().first<{ x: number }>(`SELECT 1 AS x FROM events WHERE user_id = ? AND name = 'winback' AND meta = ? LIMIT 1`, userId, JSON.stringify({ key })));
}

/** Друзья по ссылке-приглашению в обе стороны (кого пригласил и кто пригласил), у кого совместимость не выключена. */
export function friendsOf(userId: number) {
  return db().all<UserRow>(
    `SELECT * FROM users WHERE compat = 1 AND id != ? AND (ref_by = ? OR id = (SELECT ref_by FROM users WHERE id = ?)) ORDER BY created_at DESC LIMIT 20`,
    userId, userId, userId);
}

/** Telegram ID владельцев из ADMIN_IDS: числа как есть, @имена — по тем, кто уже заходил в бота. */
export async function ownerIds(list: string) {
  const items = list.split(/[\s,]+/).filter(Boolean);
  const ids = items.filter((x) => /^\d+$/.test(x)).map(Number);
  for (const name of items.filter((x) => !/^\d+$/.test(x))) {
    const row = await db().first<{ id: number }>('SELECT id FROM users WHERE lower(tg_username) = ?', name.replace(/^@/, '').toLowerCase());
    if (row) ids.push(row.id);
  }
  return [...new Set(ids)];
}

/** Оповещение о сбое этого вида не чаще раза в час: true — можно слать (и отметка поставлена). */
export async function alertDue(kind: string) {
  const meta = JSON.stringify({ kind });
  const hit = await db().first<{ x: number }>(
    `SELECT 1 AS x FROM events WHERE name = 'alert' AND meta = ? AND created_at >= datetime('now', '-1 hour') LIMIT 1`, meta);
  if (hit) return false;
  await db().run('INSERT INTO events (user_id, name, meta) VALUES (NULL, ?, ?)', 'alert', meta);
  return true;
}

/** Последний не возвращённый платёж человека — для /refund владельца. */
export function lastPayment(userId: number) {
  return db().first<{ charge_id: string; product: string; stars: number; created_at: string }>(
    'SELECT charge_id, product, stars, created_at FROM payments WHERE user_id = ? AND refunded_at IS NULL ORDER BY created_at DESC LIMIT 1', userId);
}

export function markRefunded(chargeId: string) {
  return db().run("UPDATE payments SET refunded_at = datetime('now') WHERE charge_id = ?", chargeId);
}

/**
 * Удалить аккаунт по просьбе человека: профиль, путь, ответы, разборы, переписку, события, подписки на уведомления.
 * Записи об оплатах остаются — это финансовый учёт, в них только id и сумма.
 */
export async function deleteUser(id: number) {
  for (const t of ['answers', 'readings', 'coach_messages', 'events', 'push_subs', 'login_codes', 'cards']) await db().run(`DELETE FROM ${t} WHERE user_id = ?`, id);
  await db().run('DELETE FROM users WHERE id = ?', id);
}
