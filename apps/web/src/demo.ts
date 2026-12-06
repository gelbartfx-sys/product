/**
 * Демо без сервера: тот же путь (ядро journey.ts), но данные лежат в браузере.
 * Нужно, чтобы потрогать приложение по ссылке без бота. Оплата проходит сразу.
 * Режим «Создатель» открывает сопровождение без оплаты.
 */
import { apply, emptyJourney, parseBirthDate, view, type JourneyAction, type JourneyData, type Lang } from '@karta/core';
import type { Account, AccountInput, State } from './api';

interface Db {
  lang: Lang;
  birthDate: string | null;
  paid: boolean;     // подписка
  passes: number;    // оплаченные разовые цели
  remindHour: number;
  account: Account;
  creator: boolean;
  journey: JourneyData;
}

const KEY = 'karta-demo-v2';
const fresh = (): Db => ({ lang: 'ru', birthDate: null, paid: false, passes: 0, remindHour: 9, creator: true,
  account: { tgName: null, tgUsername: null, name: null, gender: null, city: null, email: null, phone: null, contactsConsent: false, news: false }, journey: emptyJourney() });

function load(): Db {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const d = JSON.parse(raw) as Db;
      return { ...fresh(), ...d, journey: { ...emptyJourney(), ...d.journey } };
    }
  } catch { /* хранилище недоступно — работаем в памяти */ }
  return fresh();
}
// ленивое чтение: в рабочей сборке модуль не трогает хранилище и вырезается
let _db: Db | null = null;
const D = () => (_db ??= load());

function save() {
  try { localStorage.setItem(KEY, JSON.stringify(D())); } catch { /* только в памяти */ }
}

const today = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
const paid = () => D().paid || D().creator;
const ctx = () => ({ birthDate: D().birthDate, lang: D().lang, paid: paid(), passes: D().passes, today: today() });
const wait = <T>(v: T, ms = 60) => new Promise<T>((r) => setTimeout(() => r(v), ms));

function state(): State {
  return {
    user: { lang: D().lang, birthDate: D().birthDate, consent: !!D().birthDate, paid: paid(), subUntil: paid() ? subUntil() : null, passes: D().passes, remindHour: D().remindHour, account: D().account },
    price: 290,
    priceGoal: 390,
    journey: view(D().journey, ctx()),
  };
}

const subUntil = () => new Date(Date.now() + 30 * 86400000).toISOString();

export const demoCreator = () => D().creator;
export function demoSetCreator(on: boolean) { D().creator = on; save(); }
export function demoReset() { _db = fresh(); save(); }

/** Только для демо: перемотать план на неделю вперёд, чтобы посмотреть недельную отметку и итог. */
export function demoShiftDays(days: number) {
  const p = D().journey.plan;
  if (!p) return;
  const d = new Date(p.startDate + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() - days);
  p.startDate = d.toISOString().slice(0, 10);
  save();
}

class DemoError extends Error {
  constructor(public status: number, public body: { error: string; message?: string }) { super(body.error); }
}

export const demoApi = {
  state: () => wait(state()),
  profile: async (p: { birthDate?: string; consent?: boolean; lang?: Lang; remindHour?: number }) => {
    if (p.lang) D().lang = p.lang;
    if (p.remindHour !== undefined) D().remindHour = p.remindHour;
    if (p.birthDate) {
      try {
        const d = parseBirthDate(p.birthDate);
        D().birthDate = `${d.year}-${String(d.month).padStart(2, '0')}-${String(d.day).padStart(2, '0')}`;
      } catch (e) {
        throw new DemoError(400, { error: 'bad_date', message: (e as Error).message });
      }
    }
    save();
    return wait(state(), 120);
  },
  act: async (action: JourneyAction) => {
    const r = apply(D().journey, action, ctx());
    if ('error' in r) throw new DemoError(r.error === 'locked' ? 402 : 400, { error: r.error });
    D().journey = r.data;
    // как на сервере: старт цикла без подписки списывает разовую цель
    if (action.type === 'start' && r.data.plan?.pass) D().passes = Math.max(0, D().passes - 1);
    save();
    return wait(state(), 40);
  },
  // в демо оплата проходит сразу: ссылка-маркер вместо счёта Telegram
  invoice: (product: 'goal' | 'map') => {
    const plan = D().journey.plan;
    if (product === 'map') D().paid = true;
    // как на сервере: на паузе посреди цикла разовая оплата продолжает его
    else if (plan && !plan.pass && !paid()) plan.pass = true;
    else D().passes += 1;
    save();
    return wait({ link: 'demo' }, 250);
  },
  saveAccount: async (a: AccountInput) => {
    if ((a.email || a.phone) && !a.contactsConsent) throw new DemoError(400, { error: 'consent_required' });
    if (a.email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(a.email)) throw new DemoError(400, { error: 'bad_email' });
    D().account = {
      ...D().account,
      name: a.name?.trim() || null, gender: a.gender === 'm' || a.gender === 'f' ? a.gender : null, city: a.city?.trim() || null,
      email: a.email?.trim() || null, phone: a.phone?.trim() || null, contactsConsent: !!a.contactsConsent, news: !!a.news && !!a.contactsConsent,
    };
    save();
    return wait(state(), 120);
  },
  deleteAccount: async () => { demoReset(); return wait({ ok: true }, 120); },
  event: () => Promise.resolve(undefined),
};
