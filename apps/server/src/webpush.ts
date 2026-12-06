import { config } from './config.js';

/**
 * Web Push без сторонних библиотек — на WebCrypto, одинаково в Node и в Cloudflare Workers.
 *   VAPID (RFC 8292): подпись ES256 — служба пушей (Apple, Google, Mozilla, Microsoft) знает, что пишем мы;
 *   шифрование (RFC 8291 + RFC 8188, aes128gcm): текст уведомления читает только устройство человека.
 * Ключ VAPID — секрет VAPID_KEY (JWK P-256), его создаёт scripts/deploy.sh. Сменить ключ = отписать все устройства.
 */

const subtle = globalThis.crypto.subtle;
const enc = new TextEncoder();

export const b64u = {
  encode(b: Uint8Array) {
    let s = '';
    for (const x of b) s += String.fromCharCode(x);
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  },
  decode(s: string) {
    const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4));
    return Uint8Array.from(bin, (c) => c.charCodeAt(0));
  },
};

const concat = (...parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
};

async function hkdf(salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, bytes: number) {
  const key = await subtle.importKey('raw', ikm as BufferSource, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: salt as BufferSource, info: info as BufferSource }, key, bytes * 8));
}

interface Vapid { key: CryptoKey; pub: string }
let cached: { src: string; v: Promise<Vapid> } | null = null;

function vapid(): Promise<Vapid> | null {
  if (!config.vapidKey) return null;
  if (cached?.src !== config.vapidKey) {
    const jwk = JSON.parse(config.vapidKey) as JsonWebKey & { x: string; y: string };
    cached = {
      src: config.vapidKey,
      v: subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x: jwk.x, y: jwk.y, d: jwk.d }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign'])
        .then((key) => ({ key, pub: b64u.encode(concat(new Uint8Array([4]), b64u.decode(jwk.x), b64u.decode(jwk.y))) })),
    };
  }
  return cached.v;
}

/** Открытый ключ VAPID для подписки в браузере (applicationServerKey). Пусто — пуши на сервере не настроены. */
export function vapidPublicKey(): string {
  if (!config.vapidKey) return '';
  try {
    const { x, y } = JSON.parse(config.vapidKey) as { x: string; y: string };
    return b64u.encode(concat(new Uint8Array([4]), b64u.decode(x), b64u.decode(y)));
  } catch {
    return '';
  }
}

/** Заголовок Authorization для службы пушей: JWT на 12 часов для её адреса. */
export async function vapidAuth(endpoint: string, now = Date.now()) {
  const v = await vapid();
  if (!v) throw new Error('vapid_missing');
  const head = b64u.encode(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const body = b64u.encode(enc.encode(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: config.webAppUrl || 'mailto:support@iki.app' })));
  // WebCrypto отдаёт подпись ECDSA как r‖s (64 байта) — ровно то, что нужно JWT ES256
  const sig = new Uint8Array(await subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, v.key, enc.encode(`${head}.${body}`)));
  return `vapid t=${head}.${body}.${b64u.encode(sig)}, k=${v.pub}`;
}

/**
 * Шифрование тела пуша (aes128gcm, одна запись). p256dh и auth — из подписки браузера.
 * test — фиксированные соль и ключ отправителя, только для проверки по примеру RFC 8291.
 */
export async function encryptPush(plain: Uint8Array, p256dh: string, auth: string, test?: { salt: Uint8Array; keys: CryptoKeyPair }) {
  const uaPub = b64u.decode(p256dh);
  const secret = b64u.decode(auth);
  const as = test?.keys ?? (await subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']) as CryptoKeyPair);
  const asPub = new Uint8Array(await subtle.exportKey('raw', as.publicKey));
  const uaKey = await subtle.importKey('raw', uaPub as BufferSource, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const shared = new Uint8Array(await subtle.deriveBits({ name: 'ECDH', public: uaKey } as EcdhKeyDeriveParams, as.privateKey, 256));

  const ikm = await hkdf(secret, shared, concat(enc.encode('WebPush: info\0'), uaPub, asPub), 32);
  const salt = test?.salt ?? globalThis.crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);

  // одна запись: текст + разделитель 0x02 (последняя запись)
  const key = await subtle.importKey('raw', cek as BufferSource, 'AES-GCM', false, ['encrypt']);
  const cipher = new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv: nonce as BufferSource }, key, concat(plain, new Uint8Array([2])) as BufferSource));

  const rs = new Uint8Array(4);
  new DataView(rs.buffer).setUint32(0, 4096);
  return concat(salt, rs, new Uint8Array([asPub.length]), asPub, cipher);
}

/** Куда можно слать пуши: только службы браузеров — чтобы сервер не стучался по чужим адресам. */
const PUSH_HOSTS = /(^|\.)(googleapis\.com|mozilla\.com|mozaws\.net|push\.apple\.com|notify\.windows\.com)$/;

export function validSubscription(s: unknown): { endpoint: string; p256dh: string; auth: string } | null {
  const x = s as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } } | null;
  if (!x || typeof x.endpoint !== 'string' || x.endpoint.length > 1000) return null;
  let url: URL;
  try { url = new URL(x.endpoint); } catch { return null; }
  if (url.protocol !== 'https:' || !PUSH_HOSTS.test(url.hostname)) return null;
  const { p256dh, auth } = x.keys ?? {};
  if (typeof p256dh !== 'string' || typeof auth !== 'string' || !/^[A-Za-z0-9_-]+$/.test(p256dh + auth)) return null;
  try {
    const k = b64u.decode(p256dh);
    if (k.length !== 65 || k[0] !== 4 || b64u.decode(auth).length !== 16) return null;
  } catch {
    return null;
  }
  return { endpoint: x.endpoint, p256dh, auth };
}

/** Что показать: заголовок, текст, куда открыть по касанию, метка (новое заменяет старое с той же меткой). */
export interface PushMessage { title: string; body: string; url?: string; tag?: string; badge?: number; lang?: string }

/**
 * Отправить пуш на одно устройство. gone — подписка больше не действует (человек отписался
 * или удалил приложение): её нужно стереть.
 */
export async function sendPush(sub: { endpoint: string; p256dh: string; auth: string }, msg: PushMessage, ttl = 12 * 3600) {
  const body = await encryptPush(enc.encode(JSON.stringify(msg)), sub.p256dh, sub.auth);
  const res = await fetch(sub.endpoint, {
    method: 'POST',
    headers: {
      authorization: await vapidAuth(sub.endpoint),
      'content-encoding': 'aes128gcm',
      'content-type': 'application/octet-stream',
      ttl: String(ttl),
      urgency: 'normal',
      ...(msg.tag ? { topic: msg.tag.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 32) } : {}),
    },
    body: body as BufferSource,
  });
  return { ok: res.ok, status: res.status, gone: res.status === 404 || res.status === 410 };
}
