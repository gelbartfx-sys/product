import fs from 'node:fs';
import path from 'node:path';
import { Hono } from 'hono';
import { compress } from 'hono/compress';
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { config } from './config.js';
import { api, publicApi } from './api.js';
import { startPolling } from './bot.js';
import { useSql } from './db.js';
import { runReminders, runWinback } from './reminders.js';
import { nodeSqlite } from './sqlite.js';
import { dbPath, migrationsDir, webDist } from './paths.js';

/** Запуск в Node — локально или на своём сервере. В Cloudflare — worker.ts. */
useSql(nodeSqlite(dbPath, migrationsDir));

const app = new Hono();
app.use('*', compress()); // gzip для JS/CSS и ответов API (поток Ики не сжимается — он не в списке типов)
app.get('/health', (c) => c.json({ ok: true }));
app.route('/api', publicApi);
app.route('/api', api);

// Один деплой: сервер отдаёт и собранное мини-приложение
if (fs.existsSync(webDist)) {
  const rel = path.relative(process.cwd(), webDist);
  // файлы сборки с хэшем в имени — кэш на год, повторный заход мгновенный
  app.use('/assets/*', async (c, next) => {
    await next();
    c.header('Cache-Control', 'public, max-age=31536000, immutable');
  });
  app.use('/*', serveStatic({ root: rel }));
  app.get('*', serveStatic({ path: path.join(rel, 'index.html') }));
}

serve({ fetch: app.fetch, port: config.port }, (info) => console.log(`api on http://localhost:${info.port}`));
await startPolling();
setInterval(() => void runReminders().then(() => runWinback()), 10 * 60 * 1000);
void runReminders().then(() => runWinback());
