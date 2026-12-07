/**
 * Демо без сервера: тот же путь (ядро journey.ts), но данные лежат в браузере.
 * Нужно, чтобы потрогать приложение по ссылке без бота. Оплата проходит сразу.
 * Режим «Создатель» открывает сопровождение без оплаты.
 * Ики в демо отвечает через Claude (возможность артефакта «sample») с тем же досье и правилами, что на сервере.
 */
import {
  COACH_RULES, COACH_VOICE_RULE, addMemo, apply, doneOf, dossier, settingsOf, emptyJourney, memoOf, parseBirthDate, toMessages, view, visible,
  type JourneyAction, type JourneyData, type Lang,
} from '@karta/core';
import type { Account, AccountInput, CoachMessage, CoachOpts, Product, State } from './api';

interface Db {
  lang: Lang;
  birthDate: string | null;
  paid: boolean;     // подписка
  passes: number;    // оплаченные разовые цели
  remindHour: number;
  remindTg?: boolean;
  account: Account;
  creator: boolean;
  journey: JourneyData;
  coach: boolean;          // версия с Ики
  coachLog: CoachMessage[];
  coachMemo: string | null;
}

const KEY = 'karta-demo-v2';
const fresh = (): Db => ({ lang: 'ru', birthDate: null, paid: false, passes: 0, remindHour: 9, creator: true,
  account: { tgName: null, tgUsername: null, tgPhoto: null, name: null, gender: null, city: null, email: null, phone: null, contactsConsent: false, news: false }, journey: emptyJourney(),
  coach: false, coachLog: [], coachMemo: null });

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
const coachOn = () => D().coach || D().creator;
const paid = () => D().paid || coachOn();
const ctx = () => ({ birthDate: D().birthDate, lang: D().lang, paid: paid(), passes: D().passes, today: today() });
const wait = <T>(v: T, ms = 60) => new Promise<T>((r) => setTimeout(() => r(v), ms));

function state(): State {
  return {
    user: {
      lang: D().lang, birthDate: D().birthDate, consent: !!D().birthDate, paid: paid(), subUntil: paid() ? subUntil() : null, passes: D().passes, remindHour: D().remindHour, account: D().account,
      coach: coachOn(), coachUntil: coachOn() ? subUntil() : null,
      remindTg: D().remindTg ?? true, pushDevices: 0,
      invite: { link: 'https://t.me/iki_path_bot?start=ref_demo', days: 7, invited: 0, rewarded: 0 },
      switchBonus: 0,
      compat: true,
    },
    price: 300,
    priceGoal: 150,
    priceCoach: 450,
    caps: { chat: true, voice: false, listen: false, push: '' },
    journey: view(D().journey, ctx()),
  };
}

const subUntil = () => new Date(Date.now() + 30 * 86400000).toISOString();

export const demoCreator = () => D().creator;
export function demoSetCreator(on: boolean) { D().creator = on; save(); }
export function demoReset() { _db = fresh(); save(); }

/**
 * Только для демо: заполнить профиль и все 9 ответов тестовыми значениями — чтобы при проверке
 * не проходить тесты заново. Дата рождения синтетическая. Уже данные ответы не трогает.
 */
export function demoFill() {
  const d = D();
  if (!d.birthDate) d.birthDate = '1990-05-17';
  const c = ctx();
  let j = d.journey;
  const step = (a: JourneyAction) => { const r = apply(j, a, c); if (!('error' in r)) j = r.data; };
  if (!j.profile) step({ type: 'profile', profile: { situation: 0, sphere: 0, minutes: 20, days: 5, mood: 6 } });
  for (let q = 0; q < 9; q++) if (!j.answers[q]) step({ type: 'answer', q, answer: { selected: [0, 2], top: [0] } });
  d.journey = j;
  save();
}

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
  profile: async (p: { birthDate?: string; consent?: boolean; lang?: Lang; remindHour?: number; remindTg?: boolean; compat?: boolean }) => {
    if (p.lang) D().lang = p.lang;
    if (p.remindHour !== undefined) D().remindHour = p.remindHour;
    if (p.remindTg !== undefined) D().remindTg = p.remindTg;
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
  invoice: (product: Product) => {
    const plan = D().journey.plan;
    if (product === 'coach') D().coach = true;
    else if (product === 'map') D().paid = true;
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
  coach: () => wait({ messages: D().coachLog, memo: D().coachMemo, used: 0, limit: 30 }),
  coachSend,
  readingGet: async () => ({ text: null }),
  // разбор собирает модель на сервере — в демо его нет
  readingMake: async () => { throw new Error('coach_disabled'); },
  card: async (): Promise<{ url: string }> => { throw new Error('demo'); },
  friends: async () => ({ friends: [] }),
  voiceSend: async () => null, // в демо голос распознаёт сам Claude (call.ts → DemoCall)
  coachClear: async () => { D().coachLog = []; D().coachMemo = null; save(); return { ok: true }; },
  tts: async () => null,
  stt: async () => '',
  config: async () => ({ botUsername: null }),
  importDemo: async () => state(),
  // в демо нет входа и уведомлений устройства: экран показывает это сам (pwa.ts → pushState = unsupported)
  session: async () => ({ token: '' }),
  loginPoll: async () => ({ pending: true }),
  pushOn: async () => ({ ok: false, devices: 0 }),
  pushOff: async () => ({ ok: true, devices: 0 }),
  pushTest: async () => ({ sent: 0, failed: 0, devices: 0 }),
};

/** Что перенести из демо в аккаунт приложения: дата, профиль, ответы, цель и план, имя. */
export function demoTransfer() {
  const d = D();
  return { birthDate: d.birthDate, lang: d.lang, journey: d.journey, name: d.account.name, gender: d.account.gender, city: d.account.city };
}

interface Sample {
  (input: { role: 'user' | 'assistant'; content: string }[], o?: { onText?: (u: { text: string }) => void; signal?: AbortSignal; cache?: boolean; modelTier?: 'quick' | 'default' }): Promise<{ text: string }>;
}
let samplePromise: Promise<Sample | null> | null = null;
function getSample(): Promise<Sample | null> {
  const c = (window as unknown as { claude?: { use?: (n: string) => Promise<unknown> } }).claude;
  if (!c?.use) return Promise.resolve(null);
  return (samplePromise ??= c.use('sample').then((x) => (x as Sample) ?? null, () => null));
}

/** Ответ Ики в демо: та же инструкция и досье, что на сервере; текст приходит по мере появления. */
async function coachSend(text: string, onText: (delta: string) => void, opts: CoachOpts = {}): Promise<{ memo: boolean; checked: string[]; changed: string[] }> {
  const d = D();
  const c = ctx();
  const person = { name: d.account.name || d.account.tgName, gender: d.account.gender, memo: d.coachMemo, remindHour: d.remindHour };
  const intro = d.lang === 'ru' ? 'Хорошо, я на связи.' : 'Got it, I\'m here.';
  const msgs = [
    { role: 'user' as const, content: `${COACH_RULES[d.lang]}${opts.voice ? `\n${COACH_VOICE_RULE[d.lang]}` : ''}\n\n${dossier(person, d.journey, c)}` },
    { role: 'assistant' as const, content: intro },
    ...toMessages(d.coachLog.slice(-16), text),
  ];
  let sent = 0;
  let all = '';
  const emit = (whole: string) => {
    all = whole;
    const vis = visible(whole);
    if (vis.length > sent) { onText(vis.slice(sent)); sent = vis.length; }
  };
  const sample = await getSample();
  if (sample) {
    // голосом важна скорость ответа — быстрая модель; в переписке — обычная
    const r = await sample(msgs, { onText: ({ text: whole }) => emit(whole), signal: opts.signal, cache: false, modelTier: opts.voice ? 'quick' : 'default' });
    emit(r.text);
  } else {
    // без Claude (локальная демо-сборка) — короткий ответ по досье, печатается по словам
    const task = (view(d.journey, c) as { plan?: { today: { text: string; done: boolean }[] } }).plan?.today.find((x) => !x.done)?.text;
    const reply = d.lang === 'ru'
      ? `Давай начнём с малого${task ? `: «${task}»` : ''}. Поставь таймер на десять минут и сделай самый первый шаг, не оценивая результат. Что тебе мешает начать прямо сейчас?`
      : `Let's start small${task ? `: "${task}"` : ''}. Set a ten-minute timer and take the very first step without judging the result. What stops you from starting right now?`;
    for (const w of reply.split(/(?<= )/)) { await wait(null, 35); emit(all + w); }
  }
  const reply = visible(all).trim();
  if (!reply) throw new DemoError(502, { error: 'coach_failed' });
  const memo = memoOf(all);
  d.coachLog = [...d.coachLog, { role: 'user' as const, text }, { role: 'assistant' as const, text: reply }].slice(-60);
  if (memo) d.coachMemo = addMemo(d.coachMemo, memo, c.today);
  // как на сервере: Ики отмечает задачи, которые человек назвал сделанными
  const checked: string[] = [];
  const pv = view(d.journey, c) as { plan?: { today: { id: string; done: boolean }[] } };
  const open = new Set(pv.plan?.today.filter((x) => !x.done).map((x) => x.id) ?? []);
  for (const id of doneOf(all).filter((x) => open.has(x))) {
    const r = apply(d.journey, { type: 'check', id, done: true }, c);
    if (!('error' in r)) { d.journey = r.data; checked.push(id); }
  }
  const changed: string[] = [];
  const set = settingsOf(all);
  if (set.rhythm && d.journey.profile) {
    const r = apply(d.journey, { type: 'profile', profile: { ...d.journey.profile, ...set.rhythm } }, c);
    if (!('error' in r)) { d.journey = r.data; changed.push('rhythm'); }
  }
  if (set.remind !== undefined && set.remind !== d.remindHour) { d.remindHour = set.remind; changed.push('remind'); }
  save();
  return { memo: !!memo, checked, changed };
}
