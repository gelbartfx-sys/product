-- Возврат звёзд владельцем (/refund в боте): отмечаем платёж, чтобы не вернуть дважды.
ALTER TABLE payments ADD COLUMN refunded_at TEXT;
