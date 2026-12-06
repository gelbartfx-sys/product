import type { ActionMap, Action, Answer, Lang, SphereId, SphereProgress } from '@karta/core';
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
  constructor(public status: number, public body: { error?: string; tier?: string; [k: string]: unknown }) {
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

export interface BlockInfo {
  id: string;
  tier: 'free' | 'form' | 'ikigai' | 'map';
  unlocked: boolean;
  title: string;
  teaser: string;
  qualities: string[]; // качества человека в этом разделе — без чисел и названий
}

export interface State {
  user: {
    lang: Lang;
    birthDate: string | null;
    consent: boolean;
    formDone: boolean;
    ikigaiPaid: boolean;
    mapActive: boolean;
    subUntil: string | null;
    remindHour: number;
  };
  prices: { ikigai: number; mapMonth: number };
  profile?: { seen: string[]; money: string[]; strengths: string[] };
  spheres?: Record<SphereId, number>; // природная склонность по сферам, 40–95
  blocks?: BlockInfo[];
}

export interface QuestionDto {
  id: string;
  title: string;
  prompt: string;
  hint: string;
  options: string[];
  max?: number;
  top?: number;
  extra?: boolean;
}

export interface TodayDto {
  date: string;
  goal: string;
  actions: Action[];
  done: string[];
  streak: number;
  cycleDay: number;
  week: { date: string; count: number }[];
  spheres: Record<SphereId, SphereProgress>;
}

/** Ключи прогрева: по ним экраны берут данные из памяти. */
export const K = {
  block: (lang: Lang, id: string) => `block:${lang}:${id}`,
  form: (lang: Lang) => `form:${lang}`,
  questions: (lang: Lang) => `questions:${lang}`,
  ikigaiMap: (lang: Lang) => `ikigai-map:${lang}`,
  actionMap: 'action-map',
  today: () => `today:${localDate()}`,
};

export function localDate(d = new Date()) {
  const off = d.getTimezoneOffset();
  return new Date(d.getTime() - off * 60000).toISOString().slice(0, 10);
}

const realApi = {
  state: () => req<State>('GET', '/state'),
  profile: (p: { birthDate?: string; consent?: boolean; lang?: Lang }) =>
    req<State>('POST', '/profile', { ...p, tzOffset: -new Date().getTimezoneOffset() }),
  block: (id: string) => req<{ id: string; title: string; text: string }>('GET', `/block/${id}`),
  form: () => req<{ id: string; title: string; options: string[] }[]>('GET', '/form'),
  submitForm: (f: Record<string, number>) => req<State>('POST', '/form', f),
  questions: () => req<{ questions: QuestionDto[]; answers: Record<number, Answer>; unlocked: boolean }>('GET', '/questions'),
  answer: (q: number, a: Answer) => req<{ ok: true }>('PUT', `/answers/${q}`, a),
  ikigaiMap: () => req<{ text: string }>('GET', '/ikigai-map'),
  invoice: (product: 'ikigai' | 'map') => req<{ link: string }>('POST', '/invoice', { product }),
  actionMap: () => req<ActionMap>('GET', '/action-map'),
  saveActionMap: (m: ActionMap) => req<{ ok: true }>('PUT', '/action-map', m),
  today: () => req<TodayDto>('GET', `/today?date=${localDate()}`),
  checkin: (actionId: string, done: boolean) => req<{ ok: true }>('POST', '/checkin', { date: localDate(), actionId, done }),
  event: (name: string, meta?: Record<string, unknown>) => req('POST', '/event', { name, meta }).catch(() => undefined),
};

/** В демо-сборке (vite --mode demo) всё считается в браузере, без сервера и Telegram. */
export const api: typeof realApi = DEMO ? (demoApi as unknown as typeof realApi) : realApi;
