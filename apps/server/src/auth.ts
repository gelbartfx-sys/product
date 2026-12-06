import crypto from 'node:crypto';
import { config } from './config.js';

export interface TgUser {
  id: number;
  first_name?: string;
  username?: string;
  language_code?: string;
}

export interface InitData {
  user: TgUser;
  startParam?: string;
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
  return { user, startParam: params.get('start_param') ?? undefined };
}

/** Заголовок Authorization: "tma <initData>" или, только при DEV_AUTH=1, "tma dev:<id>". */
export function authFromHeader(header: string | undefined): InitData | null {
  if (!header?.startsWith('tma ')) return null;
  const raw = header.slice(4);
  if (config.devAuth && raw.startsWith('dev:')) {
    const id = Number(raw.slice(4));
    return Number.isInteger(id) && id > 0 ? { user: { id, language_code: 'ru' } } : null;
  }
  if (!config.botToken) return null;
  return validateInitData(raw, config.botToken);
}
