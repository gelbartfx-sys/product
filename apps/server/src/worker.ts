import { Hono } from 'hono';
import { api, publicApi } from './api.js';
import { applyEnv, config, webhookSecret } from './config.js';
import { useSql } from './db.js';
import { d1, type D1Like } from './d1.js';
import { useAi, type AiLike } from './ai.js';
import { connectBot, webhook } from './bot.js';
import { runReminders, runWinback } from './reminders.js';

/**
 * Cloudflare Workers + D1 — бесплатный хостинг: 100 000 запросов в день, база 5 ГБ.
 * Статику мини-приложения отдаёт сам Cloudflare (assets в wrangler.toml), сюда приходят только
 * /api/*, /bot (вебхук Telegram) и /health. Напоминания — по расписанию (scheduled).
 */
interface Env {
  DB: D1Like;
  ASSETS: { fetch(req: Request): Promise<Response> };
  AI?: AiLike;
  [key: string]: unknown;
}

interface Ctx { waitUntil(p: Promise<unknown>): void }

function init(env: Env, origin?: string) {
  applyEnv(env);
  // адрес приложения ещё не вписан в настройки — берём адрес самого сервера (для расписания он нужен в WEBAPP_URL)
  if (!config.webAppUrl && origin) config.webAppUrl = origin;
  useSql(d1(env.DB));
  useAi(env.AI);
}

const app = new Hono<{ Bindings: Env }>();
app.get('/health', (c) => c.json({ ok: true }));
app.route('/api', publicApi);
app.route('/api', api);
// без секрета вебхука любой мог бы прислать поддельную «оплату» — такие запросы не принимаем
app.post('/bot', (c) => {
  const secret = webhookSecret();
  if (!secret) return c.json({ error: 'bot_token_missing' }, 503);
  // чужие запросы отсекаем сразу, не поднимая бота
  if (c.req.header('x-telegram-bot-api-secret-token') !== secret) return c.json({ error: 'unauthorized' }, 401);
  return webhook(c.req.raw);
});
// после выкладки: привязать бота к этому адресу (scripts/deploy.sh зовёт сам)
app.get('/bot/setup', async (c) => {
  if (!config.botToken) return c.json({ error: 'bot_token_missing' }, 503);
  try {
    return c.json({ ok: true, ...(await connectBot(new URL(c.req.url).origin)) });
  } catch (e) {
    return c.json({ ok: false, error: (e as Error).message }, 502);
  }
});
app.all('*', (c) => c.env.ASSETS.fetch(c.req.raw));

export default {
  fetch(req: Request, env: Env, ctx: Ctx) {
    init(env, new URL(req.url).origin);
    return app.fetch(req, env, ctx as never);
  },
  scheduled(_event: unknown, env: Env, ctx: Ctx) {
    init(env);
    ctx.waitUntil(runReminders().then(() => runWinback()));
  },
};
