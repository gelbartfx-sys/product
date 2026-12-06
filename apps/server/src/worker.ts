import { Hono } from 'hono';
import { api, publicApi } from './api.js';
import { applyEnv, config } from './config.js';
import { useSql } from './db.js';
import { d1, type D1Like } from './d1.js';
import { useAi, type AiLike } from './ai.js';
import { webhook } from './bot.js';
import { runReminders } from './reminders.js';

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

function init(env: Env) {
  applyEnv(env);
  useSql(d1(env.DB));
  useAi(env.AI);
}

const app = new Hono<{ Bindings: Env }>();
app.get('/health', (c) => c.json({ ok: true }));
app.route('/api', publicApi);
app.route('/api', api);
// без секрета вебхука любой мог бы прислать поддельную «оплату» — такие запросы не принимаем
app.post('/bot', (c) => (config.webhookSecret ? webhook(c.req.raw) : c.json({ error: 'webhook_secret_missing' }, 503)));
app.all('*', (c) => c.env.ASSETS.fetch(c.req.raw));

export default {
  fetch(req: Request, env: Env, ctx: Ctx) {
    init(env);
    return app.fetch(req, env, ctx as never);
  },
  scheduled(_event: unknown, env: Env, ctx: Ctx) {
    init(env);
    ctx.waitUntil(runReminders());
  },
};
