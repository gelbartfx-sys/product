-- карточка сильной стороны для сторис и чатов: JPEG в base64 (колонка png), открывается по случайному ключу (id человека в адресе не светится)
CREATE TABLE IF NOT EXISTS cards (
  key TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL UNIQUE,
  png TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
