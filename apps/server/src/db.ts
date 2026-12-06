import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';
import { emptyJourney, type Access, type Answer, type ActionMap, type JourneyData, type Lang } from '@karta/core';

fs.mkdirSync(path.dirname(config.dbPath), { recursive: true });
export const db = new DatabaseSync(config.dbPath);

db.exec(`
PRAGMA journal_mode = WAL;
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,           -- telegram user id
  lang TEXT NOT NULL DEFAULT 'en',
  birth_date TEXT,                  -- YYYY-MM-DD
  source TEXT,                      -- откуда пришёл: start-параметр (src_<ролик>_<язык>)
  consent_at TEXT,                  -- согласие на обработку даты рождения и ответов
  form_json TEXT,
  form_done INTEGER NOT NULL DEFAULT 0,
  ikigai_paid INTEGER NOT NULL DEFAULT 0,
  sub_until TEXT,                   -- ISO, до какого момента активна подписка
  tz_offset INTEGER NOT NULL DEFAULT 0, -- минуты к UTC
  remind_hour INTEGER NOT NULL DEFAULT 9,
  last_remind TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS answers (
  user_id INTEGER NOT NULL, q INTEGER NOT NULL, json TEXT NOT NULL,
  PRIMARY KEY (user_id, q)
);
CREATE TABLE IF NOT EXISTS readings (
  user_id INTEGER NOT NULL, key TEXT NOT NULL, lang TEXT NOT NULL, text TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, key, lang)
);
CREATE TABLE IF NOT EXISTS maps (
  user_id INTEGER PRIMARY KEY, json TEXT NOT NULL, updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS checkins (
  user_id INTEGER NOT NULL, date TEXT NOT NULL, action_id TEXT NOT NULL,
  PRIMARY KEY (user_id, date, action_id)
);
CREATE TABLE IF NOT EXISTS payments (
  charge_id TEXT PRIMARY KEY, user_id INTEGER NOT NULL, product TEXT NOT NULL,
  stars INTEGER NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS events (
  user_id INTEGER, name TEXT NOT NULL, meta TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
`);

// миграции для уже созданных баз
const cols = new Set((db.prepare('PRAGMA table_info(users)').all() as { name: string }[]).map((c) => c.name));
if (!cols.has('journey_json')) db.exec('ALTER TABLE users ADD COLUMN journey_json TEXT'); // весь путь человека: профиль, ответы, цель, план, отметки
if (!cols.has('goal_passes')) db.exec('ALTER TABLE users ADD COLUMN goal_passes INTEGER NOT NULL DEFAULT 0'); // купленные разовые цели, ещё не начатые
// аккаунт: вход — через Telegram (initData), остальное человек заполняет сам и может удалить
for (const [col, type] of [
  ['tg_name', 'TEXT'], ['tg_username', 'TEXT'], ['name', 'TEXT'], ['gender', 'TEXT'], ['city', 'TEXT'],
  ['email', 'TEXT'], ['phone', 'TEXT'], ['contacts_consent_at', 'TEXT'], ['news', 'INTEGER NOT NULL DEFAULT 0'],
] as const) if (!cols.has(col)) db.exec(`ALTER TABLE users ADD COLUMN ${col} ${type}`);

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
  tg_name: string | null;
  tg_username: string | null;
  name: string | null;
  gender: string | null;   // 'm' | 'f' — только чтобы правильно обращаться
  city: string | null;
  email: string | null;
  phone: string | null;
  contacts_consent_at: string | null;
  news: number;
}

export function getUser(id: number): UserRow | undefined {
  return db.prepare('SELECT * FROM users WHERE id = ?').get(id) as UserRow | undefined;
}

export function ensureUser(id: number, lang: Lang, source?: string | null): UserRow {
  db.prepare('INSERT INTO users (id, lang, source) VALUES (?, ?, ?) ON CONFLICT(id) DO NOTHING').run(id, lang, source ?? null);
  if (source) db.prepare('UPDATE users SET source = ? WHERE id = ? AND source IS NULL').run(source, id);
  return getUser(id)!;
}

const UPDATABLE = ['lang', 'birth_date', 'consent_at', 'form_json', 'form_done', 'ikigai_paid', 'sub_until', 'tz_offset', 'remind_hour', 'last_remind', 'journey_json', 'goal_passes',
  'tg_name', 'tg_username', 'name', 'gender', 'city', 'email', 'phone', 'contacts_consent_at', 'news'] as const;
type Updatable = (typeof UPDATABLE)[number];

export function updateUser(id: number, patch: Partial<Pick<UserRow, Updatable>>) {
  const keys = Object.keys(patch).filter((k) => (UPDATABLE as readonly string[]).includes(k)) as Updatable[];
  if (!keys.length) return;
  db.prepare(`UPDATE users SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`)
    .run(...keys.map((k) => patch[k] ?? null), id);
}

export function access(u: UserRow): Access {
  return {
    formDone: !!u.form_done,
    ikigaiPaid: !!u.ikigai_paid,
    mapActive: !!u.sub_until && new Date(u.sub_until).getTime() > Date.now(),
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
  updateUser(id, { journey_json: JSON.stringify(d) });
}

export function getAnswers(userId: number): Record<number, Answer> {
  const rows = db.prepare('SELECT q, json FROM answers WHERE user_id = ?').all(userId) as { q: number; json: string }[];
  return Object.fromEntries(rows.map((r) => [r.q, JSON.parse(r.json)]));
}

export function saveAnswer(userId: number, q: number, a: Answer) {
  db.prepare('INSERT INTO answers (user_id, q, json) VALUES (?, ?, ?) ON CONFLICT(user_id, q) DO UPDATE SET json = excluded.json')
    .run(userId, q, JSON.stringify(a));
}

export function getReading(userId: number, key: string, lang: Lang): string | undefined {
  const r = db.prepare('SELECT text FROM readings WHERE user_id = ? AND key = ? AND lang = ?').get(userId, key, lang) as { text: string } | undefined;
  return r?.text;
}

export function saveReading(userId: number, key: string, lang: Lang, text: string) {
  db.prepare('INSERT INTO readings (user_id, key, lang, text) VALUES (?, ?, ?, ?) ON CONFLICT(user_id, key, lang) DO UPDATE SET text = excluded.text, created_at = datetime(\'now\')')
    .run(userId, key, lang, text);
}

export function getMap(userId: number): ActionMap | undefined {
  const r = db.prepare('SELECT json FROM maps WHERE user_id = ?').get(userId) as { json: string } | undefined;
  return r ? JSON.parse(r.json) : undefined;
}

export function saveMap(userId: number, map: ActionMap) {
  db.prepare('INSERT INTO maps (user_id, json) VALUES (?, ?) ON CONFLICT(user_id) DO UPDATE SET json = excluded.json, updated_at = datetime(\'now\')')
    .run(userId, JSON.stringify(map));
}

export function getCheckins(userId: number, since: string) {
  return db.prepare('SELECT date, action_id AS actionId FROM checkins WHERE user_id = ? AND date >= ? ORDER BY date')
    .all(userId, since) as { date: string; actionId: string }[];
}

export function setCheckin(userId: number, date: string, actionId: string, done: boolean) {
  if (done) db.prepare('INSERT OR IGNORE INTO checkins (user_id, date, action_id) VALUES (?, ?, ?)').run(userId, date, actionId);
  else db.prepare('DELETE FROM checkins WHERE user_id = ? AND date = ? AND action_id = ?').run(userId, date, actionId);
}

export function recordPayment(chargeId: string, userId: number, product: string, stars: number) {
  db.prepare('INSERT OR IGNORE INTO payments (charge_id, user_id, product, stars) VALUES (?, ?, ?, ?)').run(chargeId, userId, product, stars);
}

/** События воронки: по ним считаем конверсию каждой гипотезы (источник × язык). */
export function track(userId: number | null, name: string, meta?: Record<string, unknown>) {
  db.prepare('INSERT INTO events (user_id, name, meta) VALUES (?, ?, ?)').run(userId, name, meta ? JSON.stringify(meta) : null);
}

export function activeSubscribers() {
  return db.prepare("SELECT * FROM users WHERE sub_until > datetime('now')").all() as unknown as UserRow[];
}

/**
 * Удалить аккаунт по просьбе человека: профиль, путь, ответы, разборы, события.
 * Записи об оплатах остаются — это финансовый учёт, в них только id и сумма.
 */
export function deleteUser(id: number) {
  for (const t of ['answers', 'readings', 'maps', 'checkins', 'events']) db.prepare(`DELETE FROM ${t} WHERE user_id = ?`).run(id);
  db.prepare('DELETE FROM users WHERE id = ?').run(id);
}
