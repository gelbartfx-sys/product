-- Схема базы. Одна и та же для локального сервера (node:sqlite) и для Cloudflare D1.
-- Новые изменения — следующим файлом 0002_*.sql, этот не править после выкладки.

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,               -- telegram user id
  lang TEXT NOT NULL DEFAULT 'en',
  birth_date TEXT,                      -- YYYY-MM-DD
  source TEXT,                          -- откуда пришёл: start-параметр (src_<ролик>_<язык>)
  consent_at TEXT,                      -- согласие на обработку даты рождения и ответов
  form_json TEXT,
  form_done INTEGER NOT NULL DEFAULT 0,
  ikigai_paid INTEGER NOT NULL DEFAULT 0,
  sub_until TEXT,                       -- ISO, до какого момента активна подписка на путь
  tz_offset INTEGER NOT NULL DEFAULT 0, -- минуты к UTC
  remind_hour INTEGER NOT NULL DEFAULT 9, -- -1 — напоминания выключены
  last_remind TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  journey_json TEXT,                    -- весь путь человека: профиль, ответы, цель, план, отметки
  goal_passes INTEGER NOT NULL DEFAULT 0, -- купленные разовые цели, ещё не начатые
  plan_active INTEGER NOT NULL DEFAULT 0, -- идёт цикл — кому слать напоминания
  -- аккаунт: вход через Telegram, остальное человек заполняет сам и может удалить
  tg_name TEXT,
  tg_username TEXT,
  name TEXT,
  gender TEXT,
  city TEXT,
  email TEXT,
  phone TEXT,
  contacts_consent_at TEXT,
  news INTEGER NOT NULL DEFAULT 0,
  -- Проводник с ИИ: до какого момента оплачен и что он помнит о человеке
  coach_until TEXT,
  coach_memo TEXT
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

CREATE TABLE IF NOT EXISTS payments (
  charge_id TEXT PRIMARY KEY, user_id INTEGER NOT NULL, product TEXT NOT NULL,
  stars INTEGER NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS events (
  user_id INTEGER, name TEXT NOT NULL, meta TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- переписка с Проводником
CREATE TABLE IF NOT EXISTS coach_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  role TEXT NOT NULL,                   -- 'user' | 'assistant'
  text TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS coach_messages_user ON coach_messages (user_id, id);
CREATE INDEX IF NOT EXISTS users_plan_active ON users (plan_active);
