import fs from 'node:fs';
import { Hono } from 'hono';
import { compress } from 'hono/compress';
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import path from 'node:path';
import { config } from './config.js';
import { api } from './api.js';
import { setupBot } from './bot.js';
import { startReminders } from './reminders.js';

const app = new Hono();
app.use('*', compress()); // gzip для JS/CSS и ответов API
app.get('/health', (c) => c.json({ ok: true }));
app.route('/api', api);

// Один деплой: сервер отдаёт и собранное мини-приложение
if (fs.existsSync(config.webDist)) {
  const rel = path.relative(process.cwd(), config.webDist);
  // файлы сборки с хэшем в имени — кэш на год, повторный заход мгновенный
  app.use('/assets/*', async (c, next) => {
    await next();
    c.header('Cache-Control', 'public, max-age=31536000, immutable');
  });
  app.use('/*', serveStatic({ root: rel }));
  app.get('*', serveStatic({ path: path.join(rel, 'index.html') }));
}

serve({ fetch: app.fetch, port: config.port }, (info) => console.log(`api on http://localhost:${info.port}`));
await setupBot();
startReminders();
