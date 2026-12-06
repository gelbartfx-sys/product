import crypto from 'node:crypto';
import { config, sessionSecret } from './config.js';

export interface TgUser {
  id: number;
  first_name?: string;
  username?: string;
  language_code?: string;
  photo_url?: string;
}

export interface InitData {
  user: TgUser;
  startParam?: string;
  /** true — данные пришли от Telegram только что (имя, @, фото актуальны); false — вход по сохранённой сессии */
  fresh: boolean;
}

/**
 * Проверка подписи initData из Telegram Mini App.
 * secret = HMAC_SHA256(key="WebAppData", msg=bot_token)
 * hash   = HMAC_SHA256(key=secret, msg=data_check_string), hex
 */
export function validateInitData(raw: string, botToken: string, maxAgeSec = 24 * 3600): InitData | null {
  const params = new URLSearchParams(raw);
  const hash = params.get('hash');
  if (!hash) return null;
  params.delete('hash');
  const dataCheck = [...params.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([k, v]) => `${k}=${v}`)
    .join('\n');
  const secret = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
  const expected = crypto.createHmac('sha256', secret).update(dataCheck).digest('hex');
  const a = Buffer.from(expected, 'hex');
  const b = Buffer.from(hash, 'hex');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  const authDate = Number(params.get('auth_date'));
  if (!authDate || Date.now() / 1000 - authDate > maxAgeSec) return null;

  const userJson = params.get('user');
  if (!userJson) return null;
  const user = JSON.parse(userJson) as TgUser;
  return { user, startParam: params.get('start_param') ?? undefined, fresh: true };
}

/**
 * Вход на сайте через Telegram Login Widget — тот же аккаунт, что и в мини-приложении.
 * secret = SHA256(bot_token), hash = HMAC_SHA256(key=secret, msg=data_check_string), hex.
 * https://core.telegram.org/widgets/login#checking-authorization
 */
export function validateLogin(raw: string, botToken: string, maxAgeSec = 7 * 24 * 3600): InitData | null {
  const params = new URLSearchParams(raw);
  const hash = params.get('hash');
  if (!hash || !/^[0-9a-f]{64}$/.test(hash)) return null;
  params.delete('hash');
  const dataCheck = [...params.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([k, v]) => `${k}=${v}`)
    .join('\n');
  const secret = crypto.createHash('sha256').update(botToken).digest();
  const expected = crypto.createHmac('sha256', secret).update(dataCheck).digest();
  const got = Buffer.from(hash, 'hex');
  if (got.length !== expected.length || !crypto.timingSafeEqual(got, expected)) return null;

  const authDate = Number(params.get('auth_date'));
  if (!authDate || Date.now() / 1000 - authDate > maxAgeSec) return null;
  const id = Number(params.get('id'));
  if (!Number.isInteger(id) || id <= 0) return null;
  return {
    user: { id, first_name: params.get('first_name') ?? undefined, username: params.get('username') ?? undefined, photo_url: params.get('photo_url') ?? undefined },
    fresh: true,
  };
}

const b64u = (b: Buffer) => b.toString('base64url');

/** Код входа через бота: придумывает приложение (16+ случайных байт), он же уходит в /start login_<код>. */
export const LOGIN_CODE_RE = /^[A-Za-z0-9_-]{20,40}$/;

/**
 * Вход в установленном приложении (значок на экране): там нет Telegram, а на iPhone нет и входа из Safari —
 * человек подтверждает вход в боте, приложение получает подписанный токен «id.срок.подпись» и хранит его у себя.
 */
export function signSession(id: number, days = 365): string | null {
  const key = sessionSecret();
  if (!key) return null;
  const body = `${id}.${Math.floor(Date.now() / 1000) + days * 86400}`;
  return `${body}.${b64u(crypto.createHmac('sha256', key).update(body).digest())}`;
}

export function verifySession(token: string): InitData | null {
  const key = sessionSecret();
  const m = /^(\d{1,15})\.(\d{1,12})\.([A-Za-z0-9_-]{43})$/.exec(token);
  if (!key || !m) return null;
  const expected = crypto.createHmac('sha256', key).update(`${m[1]}.${m[2]}`).digest();
  const got = Buffer.from(m[3], 'base64url');
  if (got.length !== expected.length || !crypto.timingSafeEqual(got, expected)) return null;
  if (Number(m[2]) < Date.now() / 1000) return null;
  const id = Number(m[1]);
  return id > 0 ? { user: { id }, fresh: false } : null;
}

/**
 * Заголовок Authorization:
 *   "tma <initData>" — мини-приложение в Telegram;
 *   "tgl <поля входа>" — сайт, вход через Telegram;
 *   "tgs <токен>" — установленное приложение, вход подтверждён в боте;
 *   "tma dev:<id>" — только при DEV_AUTH=1, локально без Telegram.
 */
export function authFromHeader(header: string | undefined): InitData | null {
  if (header?.startsWith('tgl ')) return config.botToken ? validateLogin(header.slice(4), config.botToken) : null;
  if (header?.startsWith('tgs ')) return verifySession(header.slice(4));
  if (!header?.startsWith('tma ')) return null;
  const raw = header.slice(4);
  if (config.devAuth && raw.startsWith('dev:')) {
    const id = Number(raw.slice(4));
    return Number.isInteger(id) && id > 0 ? { user: { id, language_code: 'ru' }, fresh: false } : null;
  }
  if (!config.botToken) return null;
  return validateInitData(raw, config.botToken);
}
