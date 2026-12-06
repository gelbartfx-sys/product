import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');

function num(name: string, def: number) {
  const v = process.env[name];
  return v ? Number(v) : def;
}

export const config = {
  root,
  port: num('PORT', 8787),
  botToken: process.env.BOT_TOKEN ?? '',
  webAppUrl: process.env.WEBAPP_URL ?? '',
  dbPath: process.env.DB_PATH ?? path.join(root, 'data', 'karta.db'),
  contentDir: process.env.CONTENT_DIR ?? path.join(root, 'content'),
  webDist: path.join(root, 'apps', 'web', 'dist'),

  anthropicKey: process.env.ANTHROPIC_API_KEY ?? '',
  model: process.env.ANTHROPIC_MODEL ?? 'claude-sonnet-5-5',

  // Цены в звёздах Telegram — гипотезы для теста, меняются без релиза
  priceGoal: num('PRICE_GOAL_STARS', 390),          // разово: одна цель и путь к ней (цикл 4 недели)
  priceMapMonth: num('PRICE_MAP_MONTH_STARS', 290),  // подписка: все следующие цели, продлевается каждые 30 дней

  // Локальная разработка в обычном браузере без Telegram: заголовок "tma dev:<id>"
  devAuth: process.env.DEV_AUTH === '1',
};

export function requireBot() {
  if (!config.botToken) throw new Error('BOT_TOKEN не задан (см. .env.example)');
}
