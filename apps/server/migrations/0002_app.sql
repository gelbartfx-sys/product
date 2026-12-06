-- Приложение со значком: фото из Telegram, выбор канала напоминаний, пуш-подписки устройств и вход через бота.
-- В Node (sqlite.ts) и в D1 каждый файл миграции применяется один раз.

ALTER TABLE users ADD COLUMN tg_photo TEXT;                           -- photo_url из Telegram (подписанные initData или вход на сайте)
ALTER TABLE users ADD COLUMN remind_tg INTEGER NOT NULL DEFAULT 1;    -- 1 — напоминать и сообщением бота

-- Web Push: по одной подписке на браузер или установленное приложение
CREATE TABLE IF NOT EXISTS push_subs (
  endpoint   TEXT PRIMARY KEY,
  user_id    INTEGER NOT NULL,
  p256dh     TEXT NOT NULL,
  auth       TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS push_subs_user ON push_subs (user_id);

-- Вход в установленном приложении: код создаёт само приложение, запись появляется, когда человек подтвердил вход в боте
CREATE TABLE IF NOT EXISTS login_codes (
  code       TEXT PRIMARY KEY,
  user_id    INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
