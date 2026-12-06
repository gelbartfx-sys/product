import fs from 'node:fs';
import { Hono } from 'hono';
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import path from 'node:path';
import { config } from './config.js';
import { api } from './api.js';
import { setupBot } from './bot.js';
import { startReminders } from './reminders.js';

const app = new Hono();
app.get('/health', (c) => c.json({ ok: true }));
app.route('/api', api);

// Один деплой: сервер отдаёт и собранное мини-приложение
if (fs.existsSync(config.webDist)) {
  const rel = path.relative(process.cwd(), config.webDist);
  app.use('/*', serveStatic({ root: rel }));
  app.get('*', serveStatic({ path: path.join(rel, 'index.html') }));
}

serve({ fetch: app.fetch, port: config.port }, (info) => console.log(`api on http://localhost:${info.port}`));
await setupBot();
startReminders();
