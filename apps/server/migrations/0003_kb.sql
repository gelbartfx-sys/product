-- База знаний Ики: материалы методики кусками по ~900 знаков, полнотекстовый поиск.
-- Пополняется только владельцем — документом в бота (bot.ts); в git материалы не попадают.
CREATE VIRTUAL TABLE IF NOT EXISTS kb USING fts5(topic, text, tokenize = 'unicode61 remove_diacritics 2');
