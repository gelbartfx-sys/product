import type { JourneyAction, JourneyView, Lang } from '@karta/core';
import { tg, DEMO } from './tg';
import { demoApi } from './demo';

const BASE = (import.meta.env.VITE_API_URL as string | undefined) ?? '';

function authHeader() {
  if (tg) return `tma ${tg.initData}`;
  // локальная разработка в обычном браузере: сервер должен быть запущен с DEV_AUTH=1
  const id = new URLSearchParams(location.search).get('dev') ?? '1';
  return `tma dev:${id}`;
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
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data);
  return data as T;
}

/** Всё, что нужно экрану: кто человек и на каком он шаге пути. Вид шага считает ядро (journey.ts). */
export interface State {
  /** paid — подписка активна; passes — оплаченные разовые цели, ещё не начатые. Доступ к пути — journey.paid. */
  user: { lang: Lang; birthDate: string | null; consent: boolean; paid: boolean; subUntil: string | null; passes: number; remindHour: number; account: Account };
  price: number;      // подписка, звёзд в месяц
  priceGoal: number;  // одна цель, звёзд разово
  journey: JourneyView;
}

/** Аккаунт: вход через Telegram, остальное человек заполняет сам. */
export interface Account {
  tgName: string | null; tgUsername: string | null;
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
  profile: (p: { birthDate?: string; consent?: boolean; lang?: Lang; remindHour?: number }) =>
    req<State>('POST', '/profile', { ...p, tzOffset: -new Date().getTimezoneOffset(), date: localDate() }),
  act: (action: JourneyAction) => req<State>('POST', '/journey', { action, date: localDate() }),
  invoice: (product: 'goal' | 'map') => req<{ link: string }>('POST', '/invoice', { product }),
  saveAccount: (a: AccountInput) => req<State>('POST', '/account', a),
  deleteAccount: () => req<{ ok: boolean }>('DELETE', '/account'),
  event: (name: string, meta?: Record<string, unknown>) => req('POST', '/event', { name, meta }).catch(() => undefined),
};

/** В демо-сборке (vite --mode demo) тот же путь считается в браузере — без сервера и Telegram. */
export const api: typeof realApi = DEMO ? (demoApi as unknown as typeof realApi) : realApi;
