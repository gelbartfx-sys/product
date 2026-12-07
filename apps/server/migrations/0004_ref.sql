-- «Пригласи друга»: кто пригласил и выдана ли награда (7 дней с Ики обоим, когда друг прошёл тесты).
ALTER TABLE users ADD COLUMN ref_by INTEGER;
ALTER TABLE users ADD COLUMN ref_rewarded INTEGER NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS users_ref_by ON users (ref_by);
