// Приложение со значком без сети: вход через бота, фото из Telegram, пуш-подписки, шифрование и напоминание пушем.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { applyEnv } from './config.js';
import { useSql, ensureUser, updateUser, saveJourney, getUser, confirmLoginCode, pushSubs, track, recordPayment, markRefunded, funnelStats, ownerIds, alertDue, switchBonus, winbackSent } from './db.js';
import { nodeSqlite } from './sqlite.js';
import { api, publicApi } from './api.js';
import { signSession, verifySession } from './auth.js';
import { b64u, encryptPush, validSubscription } from './webpush.js';
import { runReminders } from './reminders.js';
import { addDocument, chunks, knowledgeFor } from './kb.js';
import { inviteInfo, rememberInviter, rewardInvite } from './referral.js';
import { apply, emptyJourney, TEST_BLOCKS, type JourneyAction, type JourneyData } from '@karta/core';

const TOKEN = '123456:test-token';
const vapid = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign']);
const jwk = await crypto.subtle.exportKey('jwk', vapid.privateKey);
applyEnv({ BOT_TOKEN: TOKEN, WEBAPP_URL: 'https://iki.test', DEV_AUTH: '1', VAPID_KEY: JSON.stringify({ kty: 'EC', crv: 'P-256', x: jwk.x, y: jwk.y, d: jwk.d }) });
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'iki-app-'));
const migrations = new URL('../migrations', import.meta.url).pathname;
useSql(nodeSqlite(path.join(dir, 't.db'), migrations));

const json = (body: unknown) => ({ method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
const auth = (h: string, init: RequestInit = {}) => ({ ...init, headers: { ...(init.headers as Record<string, string>), authorization: h } });

test('миграции применяются один раз: повторный запуск базы не падает', () => {
  assert.doesNotThrow(() => nodeSqlite(path.join(dir, 't.db'), migrations));
});

test('токен входа: подпись, подделка и срок', () => {
  const t = signSession(42)!;
  assert.equal(verifySession(t)?.user.id, 42);
  assert.equal(verifySession(t.replace(/^42\./, '43.')), null);
  assert.equal(verifySession(t.slice(0, -2) + (t.endsWith('AA') ? 'BB' : 'AA')), null);
  assert.equal(verifySession(signSession(42, -1)!), null);
});

test('вход через бота: код подтверждается один раз, потом токен работает в API', async () => {
  const code = b64u.encode(crypto.randomBytes(16));
  let r = await (await publicApi.request('/login/poll', json({ code }))).json();
  assert.deepEqual(r, { pending: true });
  await ensureUser(7, 'ru');
  await confirmLoginCode(code, 7);
  r = await (await publicApi.request('/login/poll', json({ code }))).json();
  assert.ok(r.token);
  // второй раз тот же код не сработает
  assert.deepEqual(await (await publicApi.request('/login/poll', json({ code }))).json(), { pending: true });
  assert.equal((await publicApi.request('/login/poll', json({ code: 'short' }))).status, 400);
  const st = await api.request('/state', auth(`tgs ${r.token}`));
  assert.equal(st.status, 200);
});

test('фото из Telegram: сохраняется со входа на сайте, вход по токену его не стирает', async () => {
  const fields: Record<string, string> = { id: '8', first_name: 'Илья', username: 'tester', photo_url: 'https://t.me/i/userpic/320/abc.jpg', auth_date: String(Math.floor(Date.now() / 1000)) };
  const check = Object.keys(fields).sort().map((k) => `${k}=${fields[k]}`).join('\n');
  const hash = crypto.createHmac('sha256', crypto.createHash('sha256').update(TOKEN).digest()).update(check).digest('hex');
  const s1 = await (await api.request('/state', auth(`tgl ${new URLSearchParams({ ...fields, hash })}`))).json();
  assert.equal(s1.user.account.tgPhoto, 'https://t.me/i/userpic/320/abc.jpg');
  assert.equal(s1.user.account.tgName, 'Илья');
  const s2 = await (await api.request('/state', auth(`tgs ${signSession(8)}`))).json();
  assert.equal(s2.user.account.tgPhoto, 'https://t.me/i/userpic/320/abc.jpg');
  assert.equal(s2.user.account.tgName, 'Илья');
  assert.equal(s2.caps.push.length, 87); // открытый ключ VAPID: 65 байт в base64url
});

/** Устройство: ключ и секрет, как у браузера, и расшифровка тела пуша по RFC 8291 — отдельно от кода сервера. */
async function device() {
  const keys = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const pub = new Uint8Array(await crypto.subtle.exportKey('raw', keys.publicKey));
  const secret = crypto.randomBytes(16);
  const hk = async (salt: Uint8Array, ikm: Uint8Array, info: string | Uint8Array, n: number) =>
    new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info: typeof info === 'string' ? Buffer.from(info + '\0') : info },
      await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']), n * 8));
  return {
    sub: { endpoint: `https://fcm.googleapis.com/fcm/send/${crypto.randomUUID()}`, keys: { p256dh: b64u.encode(pub), auth: b64u.encode(secret) } },
    async open(body: Uint8Array) {
      const salt = body.slice(0, 16);
      const rs = new DataView(body.buffer, body.byteOffset).getUint32(16);
      const idlen = body[20];
      const asPub = body.slice(21, 21 + idlen);
      const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: await crypto.subtle.importKey('raw', asPub, { name: 'ECDH', namedCurve: 'P-256' }, false, []) }, keys.privateKey, 256));
      const ikm = await hk(secret, shared, Buffer.concat([Buffer.from('WebPush: info\0'), pub, asPub]), 32);
      const key = await crypto.subtle.importKey('raw', await hk(salt, ikm, 'Content-Encoding: aes128gcm', 16), 'AES-GCM', false, ['decrypt']);
      const plain = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: await hk(salt, ikm, 'Content-Encoding: nonce', 12) }, key, body.slice(21 + idlen)));
      assert.equal(rs, 4096);
      assert.equal(plain.at(-1), 2); // разделитель последней записи
      return JSON.parse(Buffer.from(plain.slice(0, -1)).toString());
    },
  };
}

test('шифрование пуша читается устройством', async () => {
  const d = await device();
  const body = await encryptPush(Buffer.from(JSON.stringify({ title: 'iki', body: 'Привет' })), d.sub.keys.p256dh, d.sub.keys.auth);
  assert.deepEqual(await d.open(body), { title: 'iki', body: 'Привет' });
});

test('подписка: только службы пушей браузеров и правильные ключи', async () => {
  const d = await device();
  assert.ok(validSubscription(d.sub));
  assert.equal(validSubscription({ ...d.sub, endpoint: 'https://evil.example/push' }), null);
  assert.equal(validSubscription({ ...d.sub, endpoint: 'http://fcm.googleapis.com/x' }), null);
  assert.equal(validSubscription({ ...d.sub, keys: { ...d.sub.keys, auth: 'AAAA' } }), null);
  assert.ok(validSubscription({ ...d.sub, endpoint: 'https://web.push.apple.com/QOk3' }));
});

test('напоминание пушем: открывает задачу, истёкшая подписка стирается, бот выключен — не пишет', async () => {
  const today = new Date().toISOString().slice(0, 10);
  const c = { birthDate: '1990-05-17', lang: 'ru' as const, paid: true, today };
  const run = (d: JourneyData, a: JourneyAction) => { const r = apply(d, a, c); if ('error' in r) throw new Error(r.error); return r.data; };
  let d = run(emptyJourney(), { type: 'profile', profile: { situation: 2, sphere: 1, minutes: 20, days: 5, mood: 6 } });
  for (const b of TEST_BLOCKS) for (const q of b.questions) d = run(d, { type: 'answer', q, answer: { selected: [0, 1] } });
  d = run(run(run(d, { type: 'resultSeen' }), { type: 'goal', level: 'medium' }), { type: 'start' });
  await ensureUser(9, 'ru');
  const hour = new Date().getUTCHours();
  await updateUser(9, { birth_date: '1990-05-17', sub_until: new Date(Date.now() + 86400000).toISOString(), tz_offset: 0, remind_hour: hour, remind_tg: 0 });
  await saveJourney(9, d);

  const live = await device();
  const gone = await device();
  for (const x of [live, gone]) assert.equal((await api.request('/push', auth('tma dev:9', json({ subscription: x.sub })))).status, 200);
  assert.equal((await pushSubs(9)).length, 2);

  const sent: { url: string; headers: Record<string, string>; body: Uint8Array }[] = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    sent.push({ url, headers: init.headers as Record<string, string>, body: new Uint8Array(init.body as ArrayBuffer) });
    return new Response(null, { status: url === gone.sub.endpoint ? 410 : 201 });
  }) as typeof fetch;
  try {
    await runReminders();
  } finally {
    globalThis.fetch = realFetch;
  }
  assert.equal(sent.length, 2); // бот выключен (remind_tg = 0) — к Telegram запросов нет, только два устройства
  const toLive = sent.find((s) => s.url === live.sub.endpoint)!;
  assert.equal(toLive.headers['content-encoding'], 'aes128gcm');
  assert.match(toLive.headers.authorization, /^vapid t=[\w-]+\.[\w-]+\.[\w-]+, k=[\w-]{87}$/);
  const msg = await live.open(toLive.body);
  assert.equal(msg.title, 'Шаг на сегодня');
  assert.match(msg.body, /на сегодня: «.+», около \d+ мин/);
  assert.match(msg.url, /^\/\?open=task:w1/);
  assert.equal(msg.tag, 'iki-remind');
  assert.deepEqual((await pushSubs(9)).map((s) => s.endpoint), [live.sub.endpoint]);
  assert.equal((await getUser(9))!.last_remind, today);
});

test('база знаний: документ режется на куски, к вопросу находятся подходящие', async () => {
  const doc = ['Про деньги. Деньги приходят через дело, которое человек делает с удовольствием и регулярно.',
    'Про отношения. Близость растёт, когда человек говорит о своих чувствах прямо.',
    'Про здоровье сна. Ложиться в одно время.'].join('\n\n');
  assert.equal(chunks('a\n\nb').length, 1);
  assert.ok(chunks('x'.repeat(800) + '\n\n' + 'y'.repeat(800)).length === 2);
  assert.equal(await addDocument('методика', doc), 1);
  await addDocument('методика', doc); // тот же документ ещё раз — заменить, а не задвоить
  const k = await knowledgeFor('Как мне получать больше денежных возможностей? Где мои деньги?', 'ru');
  assert.match(k, /Деньги приходят через дело/);
  assert.match(k, /не произноси/);
  assert.equal(await knowledgeFor('xyz qqq', 'ru'), '');
});

test('пригласи друга: запоминаем пригласившего, награда обоим один раз', async () => {
  await ensureUser(20, 'ru');
  await ensureUser(21, 'ru');
  await rememberInviter(21, 'ref_20', true);
  await rememberInviter(20, 'ref_20', true); // сам себя — нельзя
  assert.equal((await getUser(21))!.ref_by, 20);
  assert.equal((await getUser(20))!.ref_by, null);
  const told: number[] = [];
  assert.equal(await rewardInvite((await getUser(21))!, async (id) => told.push(id)), true);
  assert.equal(await rewardInvite((await getUser(21))!), false); // второй раз — нет
  for (const id of [20, 21]) {
    const days = (new Date((await getUser(id))!.coach_until!).getTime() - Date.now()) / 86400000;
    assert.ok(days > 6.9 && days <= 7, `${id}: ${days}`);
  }
  assert.deepEqual(told, [20]);
  const info = await inviteInfo((await getUser(20))!);
  assert.equal(info.invited, 1);
  assert.equal(info.rewarded, 1);
});

test('сводка /stats: уникальные люди по шагам, звёзды без возвратов', async () => {
  const before = await funnelStats(7);
  await ensureUser(701, 'ru'); await ensureUser(702, 'ru');
  await track(701, 'bot_start'); await track(701, 'bot_start'); await track(702, 'bot_start'); await track(701, 'tests_done');
  await recordPayment('stats-c1', 701, 'goal', 150); await recordPayment('stats-c2', 702, 'map', 300);
  await markRefunded('stats-c2');
  await track(701, 'paid'); await track(701, 'checkin'); await track(702, 'paid');
  const s = await funnelStats(7);
  const n = (x: typeof s, k: string) => x.steps.find((t) => t.name === k)!.n;
  assert.equal(n(s, 'bot_start') - n(before, 'bot_start'), 2);
  assert.equal(n(s, 'tests_done') - n(before, 'tests_done'), 1);
  assert.equal(s.stars - before.stars, 150);
  assert.equal(s.fresh - before.fresh, 2);
  assert.equal(s.firstStep.paid - before.firstStep.paid, 2);
  assert.equal(s.firstStep.started - before.firstStep.started, 1);
});

test('оповещения владельцу: @имя находится по базе, один вид сбоя — не чаще раза в час', async () => {
  await ensureUser(9001, 'ru');
  await updateUser(9001, { tg_username: 'Owner_X' });
  assert.deepEqual((await ownerIds('123, @owner_x, @nobody')).sort(), [123, 9001]);
  assert.equal(await alertDue('test-kind'), true);
  assert.equal(await alertDue('test-kind'), false);
  assert.equal(await alertDue('other-kind'), true);
});

test('подарок за переход: после разовой цели первая подписка и продления длиннее на 14 дней, без разовой — нет', async () => {
  await ensureUser(801, 'ru'); await ensureUser(802, 'ru');
  assert.deepEqual(await switchBonus(801), { eligible: false, given: false });
  await recordPayment('sb-goal', 801, 'goal', 150);
  assert.deepEqual(await switchBonus(801), { eligible: true, given: false });
  const st = await (await api.request('/state', auth('tma dev:801'))).json();
  assert.equal(st.user.switchBonus, 14);
  await track(801, 'switch_bonus', { product: 'map', days: 14 });
  assert.deepEqual(await switchBonus(801), { eligible: false, given: true });
  // разовая цель возвращена — подарок не положен
  await recordPayment('sb-goal2', 802, 'goal', 150); await markRefunded('sb-goal2');
  assert.deepEqual(await switchBonus(802), { eligible: false, given: false });
});

test('карточка для сторис: только JPEG, ссылка по случайному ключу без входа, одна на человека', async () => {
  await ensureUser(901, 'ru');
  const png = new Uint8Array(200); png.set([0xff, 0xd8, 0xff, 0xe0]); png[199] = 7;
  const up = await (await api.request('/card', auth('tma dev:901', { method: 'POST', body: png, headers: { 'content-type': 'image/png' } }))).json();
  const key = /\/api\/card\/([0-9a-f]{24})\.jpg$/.exec(up.url)?.[1];
  assert.ok(key, up.url);
  assert.ok(!up.url.includes('901'));
  const res = await publicApi.request(`/card/${key}.jpg`);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('content-type'), 'image/jpeg');
  assert.deepEqual(new Uint8Array(await res.arrayBuffer()), png);
  // перерисовка — тот же ключ, ссылки в выложенных сторис не ломаются
  png[199] = 9;
  const again = await (await api.request('/card', auth('tma dev:901', { method: 'POST', body: png }))).json();
  assert.equal(again.url, up.url);
  assert.equal((await api.request('/card', auth('tma dev:901', { method: 'POST', body: new TextEncoder().encode('<svg>'.repeat(40)) }))).status, 400);
  assert.equal((await publicApi.request('/card/zzz.jpg')).status, 404);
});

test('письма возврата: 3, 7 и 14 день после конца подписки, только самая поздняя отметка, активным и через 16 дней — нет', async () => {
  const { winbackFor } = await import('./reminders.js');
  const now = Date.parse('2026-12-20T09:00:00Z');
  const ago = (d: number) => new Date(now - d * 864e5).toISOString();
  await ensureUser(1001, 'ru');
  const u = async (over: Record<string, unknown>) => { await updateUser(1001, over as never); return (await getUser(1001))!; };
  assert.equal(winbackFor(await u({ sub_until: ago(1) }), now), null);
  const w3 = winbackFor(await u({ sub_until: ago(4) }), now)!;
  assert.equal(w3.day, 3);
  assert.match(w3.text, /на паузе 4 дня/);
  assert.equal(winbackFor(await u({ sub_until: ago(9) }), now)!.day, 7);
  assert.equal(winbackFor(await u({ sub_until: ago(15) }), now)!.day, 14);
  assert.equal(winbackFor(await u({ sub_until: ago(20) }), now), null);
  // доступ ещё есть (Ики оплачен) — не пишем
  assert.equal(winbackFor(await u({ sub_until: ago(9), coach_until: new Date(now + 864e5).toISOString() }), now), null);
  // ключ включает дату конца: после новой подписки и нового конца письма начнутся заново
  const k1 = winbackFor(await u({ sub_until: ago(9), coach_until: null }), now)!.key;
  assert.equal(await winbackSent(1001, k1), false);
  await track(1001, 'winback', { key: k1 });
  assert.equal(await winbackSent(1001, k1), true);
});

test('совместимость: друзья по ссылке в обе стороны видят друг друга, только при готовых картах и если не выключено', async () => {
  const today = new Date().toISOString().slice(0, 10);
  const c = { birthDate: '1990-05-17', lang: 'ru' as const, paid: false, today };
  const runJ = (d: JourneyData, a: JourneyAction) => { const r = apply(d, a, c); if ('error' in r) throw new Error(r.error); return r.data; };
  let d = runJ(emptyJourney(), { type: 'profile', profile: { situation: 0, sphere: 1, minutes: 20, days: 5, mood: 6 } });
  for (const b of TEST_BLOCKS) for (const q of b.questions) d = runJ(d, { type: 'answer', q, answer: { selected: [0, 1] } });
  await ensureUser(1101, 'ru'); await ensureUser(1102, 'ru'); await ensureUser(1103, 'ru');
  await updateUser(1101, { birth_date: '1990-05-17', name: 'Аня' });
  await updateUser(1102, { birth_date: '1988-11-02', name: 'Боря', ref_by: 1101 });
  await updateUser(1103, { birth_date: '1995-07-21', ref_by: 1101 }); // карта ещё не готова
  await saveJourney(1101, d); await saveJourney(1102, d);
  const get = async (id: number) => (await (await api.request('/friends', auth(`tma dev:${id}`))).json()).friends;
  const a = await get(1101);
  assert.equal(a.length, 1);
  assert.equal(a[0].name, 'Боря');
  assert.equal(a[0].me.length, 3);
  assert.ok(a[0].pair.length > 20 && a[0].together.includes('«'));
  const b = await get(1102);
  assert.equal(b[0].name, 'Аня');
  // Боря выключил — пропадает у обоих
  await updateUser(1102, { compat: 0 });
  assert.equal((await get(1101)).length, 0);
  assert.equal((await get(1102)).length, 0);
  // в ответе нет даты рождения и чисел расчёта
  await updateUser(1102, { compat: 1 });
  assert.ok(!JSON.stringify(await get(1101)).match(/1988|\b\d{1,2}\b/));
});
