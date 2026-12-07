import type { JourneyAction, JourneyView, Lang } from '@karta/core';
import { tg, DEMO } from './tg';
import { demoApi } from './demo';

const BASE = (import.meta.env.VITE_API_URL as string | undefined) ?? '';
const LOGIN_KEY = 'iki-login';
const SESSION_KEY = 'iki-session';

/** Вход на сайте через Telegram: поля, подписанные Telegram, хранятся в браузере и проверяются сервером. */
export function saveLogin(fields: Record<string, string | number>) {
  const qs = new URLSearchParams(Object.entries(fields).map(([k, v]) => [k, String(v)])).toString();
  try { localStorage.setItem(LOGIN_KEY, qs); } catch { /* приватный режим: вход до перезагрузки */ }
  memLogin = qs;
}
let memLogin = '';
function login() {
  try { return localStorage.getItem(LOGIN_KEY) ?? memLogin; } catch { return memLogin; }
}

/**
 * Токен входа на год (сервер подписывает его после входа через Telegram или подтверждения в боте).
 * С ним сайт и приложение со значка не просят войти снова, пока человек сам не выйдет.
 */
let memSession = '';
export function saveSession(token: string) {
  memSession = token;
  try {
    localStorage.setItem(SESSION_KEY, token);
    localStorage.removeItem(LOGIN_KEY); // поля входа больше не нужны: дальше хватает токена
  } catch { /* приватный режим: вход до перезагрузки */ }
}
function session() {
  try { return localStorage.getItem(SESSION_KEY) ?? memSession; } catch { return memSession; }
}
/** Вошёл на сайте раньше, когда токена ещё не было, — обменять поля входа Telegram на токен на год. */
export async function upgradeLogin() {
  if (tg || DEMO || session() || !login()) return;
  try { saveSession((await req<{ token: string }>('POST', '/session')).token); } catch { /* попробуем при следующем запуске */ }
}

export function logout() {
  try { localStorage.removeItem(LOGIN_KEY); localStorage.removeItem(SESSION_KEY); } catch { /* нечего удалять */ }
  memLogin = '';
  memSession = '';
}

function authHeader() {
  if (tg) return `tma ${tg.initData}`;
  // локальная разработка в обычном браузере: сервер запущен с DEV_AUTH=1, пользователь из ?dev=<id>
  const dev = new URLSearchParams(location.search).get('dev');
  if (dev) return `tma dev:${dev}`;
  const t = session();
  if (t) return `tgs ${t}`;
  const l = login();
  return l ? `tgl ${l}` : '';
}

export class ApiError extends Error {
  constructor(public status: number, public body: { error?: string; message?: string; [k: string]: unknown }) {
    super(body.error ?? String(status));
  }
}

async function req<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${BASE}/api${path}`, {
    method,
    headers: { authorization: authHeader(), ...(body ? { 'content-type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return parse<T>(res);
}

async function parse<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data);
  return data as T;
}

/** Всё, что нужно экрану: кто человек и на каком он шаге пути. Вид шага считает ядро (journey.ts). */
export interface State {
  /** paid — подписка активна; passes — оплаченные разовые цели, ещё не начатые. Доступ к пути — journey.paid. */
  user: {
    lang: Lang; birthDate: string | null; consent: boolean; paid: boolean; subUntil: string | null; passes: number; remindHour: number; account: Account;
    coach: boolean; coachUntil: string | null;
    /** напоминать и сообщением бота; на скольких устройствах включены пуш-уведомления */
    remindTg: boolean; pushDevices: number;
    /** «Пригласи друга»: личная ссылка, дней с Ики в награду, сколько пришло и сколько прошли тесты */
    invite: { link: string; days: number; invited: number; rewarded: number };
    switchBonus: number;
    compat: boolean;
  };
  price: number;      // подписка, звёзд в месяц
  priceGoal: number;  // одна цель, звёзд разово
  priceCoach: number; // подписка с Ики, звёзд в месяц
  /** Что умеет Ики на этом сервере: писать ответы, говорить голосом, слушать голос. */
  caps: { chat: boolean; voice: boolean; listen: boolean; push: string };
  journey: JourneyView;
}

export type Product = 'goal' | 'map' | 'coach';

export interface CoachMessage { role: 'user' | 'assistant'; text: string; created_at?: string }
export interface CoachState { messages: CoachMessage[]; memo: string | null; used: number; limit: number }

/** Ответ Ики потоком строк JSON: кусочки текста приходят сразу, озвучка начинается с первой фразы. */
export interface CoachOpts { voice?: boolean; signal?: AbortSignal }

async function coachSend(text: string, onText: (delta: string) => void, opts: CoachOpts = {}): Promise<Reply> {
  const res = await fetch(`${BASE}/api/coach`, {
    method: 'POST',
    headers: { authorization: authHeader(), 'content-type': 'application/json' },
    body: JSON.stringify({ text, date: localDate(), voice: !!opts.voice }),
    signal: opts.signal,
  });
  const r = await readReply(res, onText);
  if (!r) throw new ApiError(502, { error: 'coach_failed' });
  return r;
}

/**
 * Голосовая реплика одним запросом: запись → распознавание → ответ Ики потоком.
 * onYou — что услышал сервер (пусто — ничего не разобрал, ответа не будет).
 */
async function voiceSend(wav: Blob, before: string, onYou: (text: string) => void, onText: (delta: string) => void, signal?: AbortSignal) {
  const res = await fetch(`${BASE}/api/voice?date=${localDate()}`, {
    method: 'POST',
    headers: { authorization: authHeader(), 'content-type': 'audio/wav', ...(before ? { 'x-before': encodeURIComponent(before) } : {}) },
    body: wav,
    signal,
  });
  return readReply(res, onText, onYou);
}

/** Итог ответа Ики: запомнил ли он что-то и какие задачи отметил сделанными. */
/** Совместимость с другом по ссылке-приглашению: только имена и названия сильных сторон. */
export interface Friend { name: string; me: string[]; them: string[]; shared: string | null; pair: string; together: string }

export interface Reply { memo: boolean; checked: string[]; changed: string[] }

/** Поток ответа Ики (NDJSON): { you }, { t }, { done, memo, checked } или { error }. null — поток кончился без ответа (ничего не услышали). */
async function readReply(res: Response, onText: (delta: string) => void, onYou?: (text: string) => void): Promise<Reply | null> {
  if (!res.ok || !res.body) await parse(res);
  if (!(res.headers.get('content-type') ?? '').includes('ndjson')) {
    const j = (await res.json()) as { you?: string };
    onYou?.(j.you ?? '');
    return null;
  }
  const reader = res.body!.getReader();
  const dec = new TextDecoder();
  let buf = '';
  let result: Reply | null = null;
  for (;;) {
    const { done, value } = await reader.read();
    if (value) buf += dec.decode(value, { stream: true });
    let i: number;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (!line) continue;
      const m = JSON.parse(line) as { you?: string; t?: string; done?: boolean; memo?: boolean; checked?: string[]; changed?: string[]; error?: string; detail?: string };
      if (m.you !== undefined) onYou?.(m.you);
      if (m.t) onText(m.t);
      if (m.error) throw new ApiError(502, { error: m.error, message: m.detail });
      if (m.done) result = { memo: !!m.memo, checked: m.checked ?? [], changed: m.changed ?? [] };
    }
    if (done) break;
  }
  if (!result) throw new ApiError(502, { error: 'coach_failed' });
  return result;
}

/** Личный разбор потоком; готовый — приходит сразу целиком. */
async function readingMake(onText: (delta: string) => void) {
  const res = await fetch(`${BASE}/api/reading?date=${localDate()}`, { method: 'POST', headers: { authorization: authHeader() } });
  await readReply(res, onText);
}

/** Озвучка фразы голосом сервера. null — нет голоса на сервере или кончился бесплатный лимит. */
async function tts(text: string): Promise<ArrayBuffer | null> {
  const res = await fetch(`${BASE}/api/tts`, {
    method: 'POST',
    headers: { authorization: authHeader(), 'content-type': 'application/json' },
    body: JSON.stringify({ text }),
  }).catch(() => null);
  return res?.ok ? res.arrayBuffer() : null;
}

async function stt(audio: Blob): Promise<string> {
  const res = await fetch(`${BASE}/api/stt`, {
    method: 'POST',
    headers: { authorization: authHeader(), 'content-type': audio.type || 'audio/webm' },
    body: audio,
  });
  return (await parse<{ text: string }>(res)).text;
}

/** Аккаунт: вход через Telegram, остальное человек заполняет сам. */
export interface Account {
  tgName: string | null; tgUsername: string | null; tgPhoto: string | null;
  name: string | null; gender: string | null; city: string | null; email: string | null; phone: string | null;
  contactsConsent: boolean; news: boolean;
}
export type AccountInput = { name?: string; gender?: string; city?: string; email?: string; phone?: string; contactsConsent?: boolean; news?: boolean };

/** Сегодняшняя дата по времени человека — по ней считаются дни плана и отметки. */
export function localDate(d = new Date()) {
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

const realApi = {
  state: () => req<State>('GET', `/state?date=${localDate()}`),
  profile: (p: { birthDate?: string; consent?: boolean; lang?: Lang; remindHour?: number; remindTg?: boolean; compat?: boolean }) =>
    req<State>('POST', '/profile', { ...p, tzOffset: -new Date().getTimezoneOffset(), date: localDate() }),
  act: (action: JourneyAction) => req<State>('POST', '/journey', { action, date: localDate() }),
  invoice: (product: Product) => req<{ link: string }>('POST', '/invoice', { product }),
  saveAccount: (a: AccountInput) => req<State>('POST', '/account', a),
  deleteAccount: () => req<{ ok: boolean }>('DELETE', '/account'),
  event: (name: string, meta?: Record<string, unknown>) => req('POST', '/event', { name, meta }).catch(() => undefined),
  /** Перенос пути из демо в аккаунт (после подтверждения на экране переноса). */
  importDemo: (data: unknown) => req<State>('POST', '/import', data),
  coach: () => req<CoachState>('GET', '/coach'),
  coachSend,
  voiceSend,
  friends: () => req<{ friends: Friend[] }>('GET', '/friends'),
  /** Сохранить карточку для сторис — в ответ прямая ссылка на картинку. */
  card: async (png: Blob) => { // JPEG карточки
    const res = await fetch(`${BASE}/api/card`, { method: 'POST', headers: { authorization: authHeader(), 'content-type': 'image/jpeg' }, body: png });
    if (!res.ok) throw new Error(`card ${res.status}`);
    return (await res.json()) as { url: string };
  },
  readingGet: () => req<{ text: string | null }>('GET', '/reading'),
  readingMake,
  coachClear: () => req<{ ok: boolean }>('DELETE', '/coach'),
  tts,
  stt,
  config: () => fetch(`${BASE}/api/config`).then((r) => r.json() as Promise<{ botUsername: string | null }>),
  /** Токен входа на год — после входа через Telegram на сайте. */
  session: () => req<{ token: string }>('POST', '/session'),
  /** Подтвердил ли человек вход в боте (вход в приложении со значка). */
  loginPoll: (code: string) => fetch(`${BASE}/api/login/poll`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code }),
  }).then((r) => parse<{ token?: string; pending?: boolean }>(r)),
  pushOn: (subscription: PushSubscriptionJSON) => req<{ ok: boolean; devices: number }>('POST', '/push', { subscription }),
  pushOff: (endpoint: string) => req<{ ok: boolean; devices: number }>('DELETE', '/push', { endpoint }),
  pushTest: () => req<{ sent: number; failed: number; devices: number }>('POST', '/push/test'),
};

/** В демо-сборке (vite --mode demo) тот же путь считается в браузере — без сервера и Telegram. */
export const api: typeof realApi = DEMO ? (demoApi as unknown as typeof realApi) : realApi;
