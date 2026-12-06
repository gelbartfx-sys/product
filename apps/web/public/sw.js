/*
 * iki — service worker приложения со значка.
 *   Уведомления: показывает пуш (заголовок, текст, метка на значке), по касанию открывает нужную задачу.
 *   Запуск без сети: страница — сначала из сети, без сети — сохранённая; файлы сборки (/assets/, с хешем в имени) — из кэша.
 *   API и чужие адреса не трогает.
 */
const CACHE = 'iki-v1';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));

self.addEventListener('fetch', (e) => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (u.origin !== location.origin) return;
  if (r.mode === 'navigate') e.respondWith(page(r));
  else if (u.pathname.startsWith('/assets/')) e.respondWith(asset(r));
});

async function page(r) {
  const c = await caches.open(CACHE);
  try {
    const res = await fetch(r);
    if (res.ok) await keepPage(c, res.clone());
    return res;
  } catch {
    return (await c.match('/')) || Response.error();
  }
}

// новая выкладка — в кэше остаются только файлы, на которые ссылается новая страница
async function keepPage(c, res) {
  const html = await res.clone().text();
  const old = await c.match('/');
  await c.put('/', res);
  if (old && (await old.text()) === html) return;
  const keep = new Set([...html.matchAll(/\/assets\/[^"'\s)]+/g)].map((m) => m[0]));
  for (const k of await c.keys()) {
    const p = new URL(k.url).pathname;
    if (p.startsWith('/assets/') && !keep.has(p)) await c.delete(k);
  }
}

async function asset(r) {
  const c = await caches.open(CACHE);
  const hit = await c.match(r);
  if (hit) return hit;
  const res = await fetch(r);
  if (res.ok) await c.put(r, res.clone());
  return res;
}

self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { body: e.data ? e.data.text() : '' }; }
  e.waitUntil((async () => {
    if (d.badge && self.navigator.setAppBadge) await self.navigator.setAppBadge(d.badge).catch(() => {});
    await self.registration.showNotification(d.title || 'iki', {
      body: d.body || '',
      icon: '/icons/icon-192.png',
      badge: '/icons/badge-96.png',
      tag: d.tag || 'iki',
      renotify: !!d.tag,
      lang: d.lang || 'ru',
      data: { url: d.url || '/' },
    });
  })());
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || '/', location.origin).href;
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const w = wins.find((c) => new URL(c.url).origin === location.origin);
    if (w) {
      await w.focus();
      try { await w.navigate(url); return; } catch { /* окно не под этим service worker — откроем новое */ }
    }
    await self.clients.openWindow(url);
  })());
});
