-- совместимость с друзьями по ссылке-приглашению: 1 — показывать (названия сильных сторон), 0 — выключено
ALTER TABLE users ADD COLUMN compat INTEGER NOT NULL DEFAULT 1;
