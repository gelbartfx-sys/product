import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import type { Sql } from './db.js';

const val = (p: unknown[]) => p.map((v) => (v === undefined ? null : typeof v === 'boolean' ? Number(v) : v)) as SQLInputValue[];

/** База для запуска в Node: файл SQLite, схема из apps/server/migrations. */
export function nodeSqlite(file: string, migrationsDir: string): Sql {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL;');

  // базы, созданные до файла миграций: сначала добавить новые колонки, иначе индекс по ним не создастся
  const has = (t: string) => !!db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(t);
  if (has('users')) {
    const cols = new Set((db.prepare('PRAGMA table_info(users)').all() as { name: string }[]).map((c) => c.name));
    for (const [col, type] of [
      ['journey_json', 'TEXT'], ['goal_passes', 'INTEGER NOT NULL DEFAULT 0'], ['plan_active', 'INTEGER NOT NULL DEFAULT 0'],
      ['tg_name', 'TEXT'], ['tg_username', 'TEXT'], ['name', 'TEXT'], ['gender', 'TEXT'], ['city', 'TEXT'],
      ['email', 'TEXT'], ['phone', 'TEXT'], ['contacts_consent_at', 'TEXT'], ['news', 'INTEGER NOT NULL DEFAULT 0'],
      ['coach_until', 'TEXT'], ['coach_memo', 'TEXT'],
    ] as const) if (!cols.has(col)) db.exec(`ALTER TABLE users ADD COLUMN ${col} ${type}`);
  }
  // каждый файл миграции — один раз, как в D1 (первый файл идемпотентен: в старых базах он просто отметится)
  db.exec('CREATE TABLE IF NOT EXISTS _migrations (name TEXT PRIMARY KEY)');
  const applied = new Set((db.prepare('SELECT name FROM _migrations').all() as { name: string }[]).map((r) => r.name));
  for (const f of fs.readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).sort()) {
    if (applied.has(f)) continue;
    db.exec(fs.readFileSync(path.join(migrationsDir, f), 'utf8'));
    db.prepare('INSERT INTO _migrations (name) VALUES (?)').run(f);
  }

  return {
    async first<T>(q: string, ...p: unknown[]) {
      return db.prepare(q).get(...val(p)) as T | undefined;
    },
    async all<T>(q: string, ...p: unknown[]) {
      return db.prepare(q).all(...val(p)) as T[];
    },
    async run(q: string, ...p: unknown[]) {
      db.prepare(q).run(...val(p));
    },
  };
}
