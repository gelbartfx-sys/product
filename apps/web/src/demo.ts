/**
 * Демо без сервера: тот же интерфейс, что у api, но всё считается в браузере.
 * Нужно, чтобы потрогать приложение по ссылке без бота: оплата проходит сразу,
 * тексты разборов — примерные, собраны из ключевых слов энергий.
 */
import {
  BLOCKS, UNLOCK_FORM, QUESTION_RULES, POINT_LABEL, calcMatrix, parseBirthDate, hasTier, questions, energy, karmicTail,
  todayActions, streak, cycleDay, ageOn, periodForAge, validateAnswer,
  type Answer, type ActionMap, type Lang, type PointKey,
} from '@karta/core';
import type { State, TodayDto, QuestionDto } from './api';
import styleRu from '../../../content/style-guide.ru.md?raw';
import styleEn from '../../../content/style-guide.en.md?raw';
import readingTpl from '../../../content/prompts/reading.md?raw';
import ikigaiTpl from '../../../content/prompts/ikigai-map.md?raw';
import actionTpl from '../../../content/prompts/action-map.md?raw';

interface Db {
  lang: Lang;
  birthDate: string | null;
  form: Record<string, number> | null;
  ikigaiPaid: boolean;
  mapActive: boolean;
  answers: Record<number, Answer>;
  map: ActionMap | null;
  checkins: { date: string; actionId: string }[];
  creator: boolean; // режим создателя: всё открыто без оплаты
  texts: Record<string, string>; // тексты, написанные Claude: ключ — язык, дата, блок
}

const KEY = 'karta-demo-v1';
const fresh = (): Db => ({ lang: 'ru', birthDate: null, form: null, ikigaiPaid: false, mapActive: false, answers: {}, map: null, checkins: [], creator: true, texts: {} });

function load(): Db {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...fresh(), ...JSON.parse(raw) } as Db;
  } catch { /* хранилище недоступно — работаем в памяти */ }
  return fresh();
}
// ленивое чтение: в рабочей сборке модуль не трогает хранилище и вырезается
let _db: Db | null = null;
const D = () => (_db ??= load());

function save() {
  try { localStorage.setItem(KEY, JSON.stringify(D())); } catch { /* только в памяти */ }
}

export function demoReset() {
  _db = fresh();
  save();
}

const wait = <T>(v: T, ms = 60) => new Promise<T>((r) => setTimeout(() => r(v), ms));
const access = () => (D().creator
  ? { formDone: true, ikigaiPaid: true, mapActive: true }
  : { formDone: !!D().form, ikigaiPaid: D().ikigaiPaid, mapActive: D().mapActive });

export const demoCreator = () => D().creator;
export function demoSetCreator(on: boolean) {
  D().creator = on;
  save();
}
const today = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};

function state(): State {
  const a = access();
  const base: State = {
    user: { lang: D().lang, birthDate: D().birthDate, consent: !!D().birthDate, ...a, subUntil: null, remindHour: 9 },
    prices: { ikigai: 690, mapMonth: 290 },
  };
  const bd = D().birthDate;
  if (!bd) return base;
  const m = calcMatrix(bd);
  return {
    ...base,
    matrix: m,
    tail: karmicTail(m),
    blocks: BLOCKS.map((b) => ({
      id: b.id,
      tier: b.tier,
      unlocked: hasTier(b.tier, a),
      title: b.title[D().lang],
      teaser: b.teaser[D().lang],
      energies: b.points.map((k) => ({ key: k, id: m[k], name: energy(m[k]).name[D().lang] })),
    })),
  };
}

/* ---------- примерные тексты ---------- */

const REC: Record<string, { ru: string[]; en: string[] }> = {
  card: {
    ru: ['Запиши три ситуации, где первое впечатление сработало на тебя', 'Начинай знакомства с того, что у тебя получается легко', 'Попроси двух знакомых описать тебя тремя словами и сравни с разбором'],
    en: ['Write down three times your first impression worked for you', 'Open new conversations with what comes easily to you', 'Ask two friends to describe you in three words and compare'],
  },
  money: {
    ru: ['Выпиши, за что тебе уже платили или благодарили', 'Выбери одно направление из денежного канала и сделай в нём маленький платный шаг', 'Замечай, где ты обесцениваешь свою работу, и поднимай цену хотя бы на 10%'],
    en: ['List what people have already paid or thanked you for', 'Pick one direction from your money channel and take a small paid step', 'Notice where you undervalue your work and raise the price by at least 10%'],
  },
  talents: {
    ru: ['Удели таланту 20 минут в день на этой неделе', 'Найди одного человека, которому этот талант уже помог', 'Покажи результат хотя бы одному человеку вне семьи'],
    en: ['Give this talent 20 minutes a day this week', 'Find one person this talent has already helped', 'Show the result to at least one person outside your family'],
  },
  comfort: {
    ru: ['Отметь, после чего ты восстанавливаешься быстрее всего', 'Освободи в расписании одно окно под это', 'Убери одну привычку, которая забирает силы без пользы'],
    en: ['Notice what recharges you fastest', 'Block one slot in your schedule for it', 'Drop one habit that drains you for nothing'],
  },
  lesson: {
    ru: ['Найди ситуацию, которая повторяется уже не первый раз', 'Спроси себя, какой выбор ты каждый раз делаешь в ней', 'В следующий раз попробуй сделать другой выбор и посмотри, что изменится'],
    en: ['Find a situation that keeps repeating', 'Ask yourself which choice you make in it every time', 'Next time make a different choice and see what changes'],
  },
};
const REC_DEFAULT = {
  ru: ['Выбери один вывод из блока и проверь его на этой неделе', 'Запиши, что откликнулось сильнее всего', 'Вернись к блоку через 7 дней и сравни с тем, что произошло'],
  en: ['Pick one insight from this block and test it this week', 'Write down what resonated most', 'Come back in 7 days and compare with what happened'],
};

function blockText(id: string): string {
  const lang = D().lang;
  const ru = lang === 'ru';
  const def = BLOCKS.find((b) => b.id === id)!;
  const birth = parseBirthDate(D().birthDate!);
  const m = calcMatrix(birth);
  const out: string[] = [ru ? `Давай посмотрим на этот блок. ${def.teaser.ru}.` : `Let's look at this block. ${def.teaser.en}.`];
  const points: { label: string; e: number }[] = def.points.map((k: PointKey) => ({ label: POINT_LABEL[k]?.[lang] ?? k, e: m[k] }));
  if (id === 'forecast') {
    const p = periodForAge(m, ageOn(birth));
    points.push(
      { label: ru ? `десятилетие с ${p.decade.age} лет` : `decade from age ${p.decade.age}`, e: p.decade.energy },
      { label: ru ? `текущий период с ${p.current.age} лет` : `current period from age ${p.current.age}`, e: p.current.energy },
    );
  }
  for (const p of points) {
    const info = energy(p.e);
    out.push(`## ${p.e} · ${info.name[lang]}`);
    out.push(ru
      ? `Здесь энергия стоит в позиции «${p.label}». То есть, когда ты в ресурсе, она проявляется как ${info.plus.ru.join(', ')}. Обрати внимание, где это уже есть в твоей жизни.`
      : `Here the energy sits in the position of "${p.label}". In other words, when you are resourced it shows up as ${info.plus.en.join(', ')}. Notice where this already exists in your life.`);
    out.push(ru
      ? `В минусе это ${info.minus.ru.join(', ')}. Это не приговор, а подсказка, где ты теряешь силу.`
      : `At its worst it is ${info.minus.en.join(', ')}. Not a sentence, just a hint of where you lose strength.`);
  }
  out.push(ru ? '## Что сделать на этой неделе' : '## What to do this week');
  for (const r of (REC[id] ?? REC_DEFAULT)[lang]) out.push(`- ${r}`);
  out.push(ru
    ? 'Это демо-текст. В рабочей версии разбор пишется под тебя, в стиле живого специалиста, с учётом твоих ответов.'
    : 'This is a demo text. In the live version the reading is written for you, in the style of a live consultation, using your answers.');
  return out.join('\n');
}

function picked(q: number, n = 3): string[] {
  const a = D().answers[q];
  if (!a) return [];
  const opts = questions(D().lang)[q].options;
  const top = (a.top ?? []).map((i) => opts[i]);
  const rest = a.selected.filter((i) => !a.top?.includes(i)).map((i) => opts[i]);
  return [...top, ...rest, ...(a.own ? [a.own] : [])].filter(Boolean).slice(0, n);
}

function ikigaiText(): string {
  const ru = D().lang === 'ru';
  const m = calcMatrix(D().birthDate!);
  const lower = (s?: string) => (s ? s.charAt(0).toLowerCase() + s.slice(1) : '—');
  const list = (xs: string[]) => (xs.length ? xs.map((x) => `- ${x}`).join('\n') : '- —');
  const [ab, interest, contrib, paid, env, leaks, motiv] = [0, 1, 4, 5, 6, 7, 8].map((q) => picked(q));
  const T = ru
    ? ['Ядро', 'Твои таланты', 'Что ты любишь', 'Что миру нужно через тебя', 'За что тебе уже платят', 'Твоё дело', 'Твоя среда', 'Утечки энергии', 'Настоящая мотивация', 'Три эксперимента на 30 дней']
    : ['Core', 'Your talents', 'What you love', 'What the world needs through you', 'What you are already paid for', 'Your path', 'Your environment', 'Energy leaks', 'True motivation', 'Three 30-day experiments'];
  const b = energy(m.B).name[D().lang];
  const b2 = energy(m.B2).name[D().lang];
  const s: string[] = [];
  s.push(`## ${T[0]}`, ru
    ? `Ты человек, который умеет ${lower(ab[0])} и тянется к тому, чтобы ${lower(interest[0])}. Матрица это подтверждает: таланты ${m.B} (${b}) и ${m.B2} (${b2}).`
    : `You are someone who is good at ${lower(ab[0])} and drawn to ${lower(interest[0])}. The matrix agrees: talents ${m.B} (${b}) and ${m.B2} (${b2}).`);
  s.push(`## ${T[1]}`, list(ab));
  s.push(`## ${T[2]}`, list(interest));
  s.push(`## ${T[3]}`, list(contrib));
  s.push(`## ${T[4]}`, list(paid));
  s.push(`## ${T[5]}`, ru
    ? `На пересечении: ${lower(paid[0])}, в формате, где ты можешь ${lower(interest[0])}, и чтобы ${lower(contrib[0])}.`
    : `At the intersection: ${lower(paid[0])}, in a format where you can ${lower(interest[0])}, so that ${lower(contrib[0])}.`,
  ru ? '- Формат 1: личные консультации или проект под ключ' : '- Format 1: one-to-one sessions or a done-for-you project',
  ru ? '- Формат 2: небольшой продукт или группа на 4 недели' : '- Format 2: a small product or a 4-week group');
  s.push(`## ${T[6]}`, list(env));
  s.push(`## ${T[7]}`, list(leaks.map((l) => (ru ? `${l} → договорись заранее о правилах и границах` : `${l} → agree on rules and boundaries upfront`))));
  s.push(`## ${T[8]}`, list(motiv));
  s.push(`## ${T[9]}`,
    ru ? `- Неделя за неделей: предложи «${paid[0] ?? 'свою помощь'}» трём людям и возьми оплату хотя бы с одного` : `- Offer "${paid[0] ?? 'your help'}" to three people and get paid by at least one`,
    ru ? `- Делай то, что любишь, 4 раза в неделю и показывай результат публично` : '- Do what you love 4 times a week and show the result publicly',
    ru ? '- Каждую пятницу записывай, что дало энергию, а что забрало' : '- Every Friday write down what gave you energy and what took it');
  s.push(ru ? 'Это демо-карта. В рабочей версии её пишет ИИ по твоей матрице и ответам.' : 'This is a demo map. In the live version AI writes it from your matrix and answers.');
  return s.join('\n');
}

function demoMap(): ActionMap {
  const ru = D().lang === 'ru';
  const paid = picked(5, 1)[0] ?? (ru ? 'своё дело' : 'my own thing');
  const dirs: [string, [string, 'habit' | 'task', number?][]][] = ru
    ? [
      ['Дело', [['Работать над делом 45 минут', 'habit', 5], ['Описать предложение одной страницей', 'task'], ['Назначить три разговора с клиентами', 'task']]],
      ['Деньги', [['Записывать доходы и расходы', 'habit', 7], ['Поставить цену и озвучить её', 'task']]],
      ['Навыки', [['Учиться 20 минут', 'habit', 5], ['Выбрать курс или наставника', 'task']]],
      ['Энергия и тело', [['Прогулка или спорт', 'habit', 4], ['Лечь до 23:30', 'habit', 5]]],
      ['Окружение', [['Написать одному человеку из нужной среды', 'habit', 2]]],
      ['Видимость', [['Пост о том, что делаю', 'habit', 2], ['Обновить описание профиля', 'task']]],
      ['Порядок', [['Вечером план на завтра', 'habit', 7]]],
      ['Отдых и радость', [['Время без телефона', 'habit', 3]]],
    ]
    : [
      ['Work', [['Work on my path for 45 minutes', 'habit', 5], ['Write a one-page offer', 'task'], ['Book three client calls', 'task']]],
      ['Money', [['Track income and spending', 'habit', 7], ['Set a price and say it out loud', 'task']]],
      ['Skills', [['Learn for 20 minutes', 'habit', 5], ['Pick a course or a mentor', 'task']]],
      ['Energy and body', [['Walk or exercise', 'habit', 4], ['In bed by 11:30 pm', 'habit', 5]]],
      ['People', [['Message one person from the right circle', 'habit', 2]]],
      ['Visibility', [['Post about what I do', 'habit', 2], ['Update my profile', 'task']]],
      ['Order', [['Plan tomorrow in the evening', 'habit', 7]]],
      ['Rest and joy', [['Phone-free time', 'habit', 3]]],
    ];
  return {
    goal: ru ? `Первые 3 оплаты за «${paid}»` : `First 3 payments for "${paid}"`,
    startDate: today(),
    directions: dirs.map(([title, acts], i) => ({
      id: `d${i + 1}`,
      title,
      actions: acts.map(([text, kind, perWeek], j) => ({ id: `d${i + 1}a${j + 1}`, text, kind, ...(kind === 'habit' ? { perWeek } : {}) })),
    })),
  };
}

function todayDto(): TodayDto {
  const date = today();
  const map = D().map ?? (D().map = demoMap());
  const back = (n: number) => {
    const d = new Date(date + 'T00:00:00Z');
    d.setUTCDate(d.getUTCDate() - n);
    return d.toISOString().slice(0, 10);
  };
  return {
    date,
    goal: map.goal,
    actions: todayActions(map, date, D().checkins.filter((c) => c.date < date)),
    done: D().checkins.filter((c) => c.date === date).map((c) => c.actionId),
    streak: streak(D().checkins, date),
    cycleDay: cycleDay(map, date),
    week: Array.from({ length: 7 }, (_, i) => {
      const d = back(6 - i);
      return { date: d, count: D().checkins.filter((c) => c.date === d).length };
    }),
  };
}

class Locked extends Error {
  status = 402;
  body = { error: 'locked' };
}

export const demoApi = {
  state: () => wait(state()),
  profile: async (p: { birthDate?: string; consent?: boolean; lang?: Lang }) => {
    if (p.lang) D().lang = p.lang;
    if (p.birthDate) {
      const d = parseBirthDate(p.birthDate); // бросит ошибку с понятным текстом
      D().birthDate = `${d.year}-${String(d.month).padStart(2, '0')}-${String(d.day).padStart(2, '0')}`;
    }
    save();
    return wait(state(), 150);
  },
  block: (id: string) => {
    const def = BLOCKS.find((b) => b.id === id)!;
    if (!hasTier(def.tier, access())) return Promise.reject(new Locked());
    return wait({ id, title: def.title[D().lang], text: blockText(id) }, 350);
  },
  form: () => wait(UNLOCK_FORM.map((q) => ({ id: q.id, title: q.title[D().lang], options: [...q.options[D().lang]] }))),
  submitForm: (f: Record<string, number>) => {
    D().form = f;
    save();
    return wait(state(), 150);
  },
  questions: () => wait({
    questions: questions(D().lang) as QuestionDto[],
    answers: D().answers,
    unlocked: hasTier('ikigai', access()),
  }),
  answer: (q: number, a: Answer) => {
    const err = validateAnswer(QUESTION_RULES[q], a, questions(D().lang)[q].options.length);
    if (!err) { D().answers[q] = a; save(); }
    return wait({ ok: true as const });
  },
  ikigaiMap: () => wait({ text: ikigaiText() }, 1100),
  // в демо оплата проходит сразу: ссылка-маркер вместо счёта Telegram
  invoice: (product: 'ikigai' | 'map') => {
    if (product === 'ikigai') D().ikigaiPaid = true;
    else D().mapActive = true;
    save();
    return wait({ link: 'demo' }, 250);
  },
  actionMap: async () => {
    if (!D().map) { D().map = (await aiActionMap()) ?? demoMap(); save(); }
    return wait(D().map!, 60);
  },
  saveActionMap: (m: ActionMap) => {
    D().map = m;
    save();
    return wait({ ok: true as const });
  },
  today: () => wait(todayDto()),
  checkin: (actionId: string, done: boolean) => {
    const date = today();
    D().checkins = D().checkins.filter((c) => !(c.date === date && c.actionId === actionId));
    if (done) D().checkins.push({ date, actionId });
    save();
    return wait({ ok: true as const }, 30);
  },
  event: (_name: string, _meta?: Record<string, unknown>) => Promise.resolve(undefined),
};

/* ---------- живые тексты: Claude пишет разбор прямо на странице (capability «sample») ---------- */

type SampleFn = ((input: string, opts?: { onText?: (u: { text: string }) => void; modelTier?: string; cache?: unknown }) =>
  Promise<{ text: string; truncated: boolean }>) & { json: <T>(input: string, opts?: object) => Promise<T> };

let samplePromise: Promise<SampleFn | null> | null = null;
let aiOff = false; // зритель не разрешил или Claude недоступен — дальше без него

function getSample(): Promise<SampleFn | null> {
  if (aiOff) return Promise.resolve(null);
  const c = (window as unknown as { claude?: { use?: (n: string) => Promise<unknown> } }).claude;
  if (!c?.use) return Promise.resolve(null);
  return (samplePromise ??= c.use('sample').then((f) => (f as SampleFn) ?? null, () => null));
}

const PERMANENT = new Set(['not_granted', 'sampling_disabled', 'not_declared', 'capability_disabled', 'capability_removed']);

function fillTpl(tpl: string) {
  const ru = D().lang === 'ru';
  return tpl
    .replace(/Ниже могут быть образцы[\s\S]*?<\/samples>\n?/, '') // образцов партнёра в демо нет
    .replace('{{style}}', ru ? styleRu : styleEn)
    .replace('{{language}}', ru ? 'русском' : 'английском');
}

function pointLine(label: string, e: number) {
  const ru = D().lang === 'ru';
  const info = energy(e);
  const l = D().lang;
  return ru
    ? `• ${label}: энергия ${e} (${info.name.ru}); в плюсе: ${info.plus.ru.join(', ')}; в минусе: ${info.minus.ru.join(', ')}`
    : `• ${label}: energy ${e} (${info.name[l]}); at its best: ${info.plus.en.join(', ')}; at its worst: ${info.minus.en.join(', ')}`;
}

function aboutPerson(): string {
  const l = D().lang;
  const f = D().form;
  const form = f ? UNLOCK_FORM.map((q) => (f[q.id] === undefined ? '' : `${q.title[l]} — ${q.options[l][f[q.id]]}`)).filter(Boolean).join('\n') : '';
  const qs = questions(l);
  const ans = Object.keys(D().answers).sort((a, b) => +a - +b).map((k) => {
    const i = +k;
    const a = D().answers[i];
    const picked = a.selected.map((j) => qs[i].options[j]).filter(Boolean);
    const top = (a.top ?? []).map((j) => qs[i].options[j]).filter(Boolean);
    return `${i + 1}. ${qs[i].title}: ${picked.join('; ')}${a.own ? `; свой вариант: ${a.own}` : ''}${top.length ? ` (главное: ${top.join('; ')})` : ''}`;
  }).join('\n');
  return [form && `Что человек рассказал о себе:\n${form}`, ans && `Ответы на 9 вопросов:\n${ans}`].filter(Boolean).join('\n\n');
}

function blockPrompt(id: string): string {
  const l = D().lang;
  const def = BLOCKS.find((b) => b.id === id)!;
  const birth = parseBirthDate(D().birthDate!);
  const m = calcMatrix(birth);
  let points = def.points.map((k) => pointLine(POINT_LABEL[k]?.[l] ?? k, m[k])).join('\n');
  if (id === 'forecast') {
    const age = ageOn(birth);
    const p = periodForAge(m, age);
    points = [`Возраст: ${age}`,
      pointLine(`десятилетие с ${p.decade.age} лет`, p.decade.energy),
      pointLine(`текущий период с ${p.current.age} лет`, p.current.energy),
      pointLine(`следующий период с ${p.next.age} лет`, p.next.energy)].join('\n');
  }
  return [fillTpl(readingTpl), '---',
    `Блок: ${def.title[l]}`, `Что человек должен получить: ${def.teaser[l]}`,
    `Точки матрицы этого блока:\n${points}`, aboutPerson(),
    'Начни сразу с текста разбора, без вступлений вроде «Вот разбор».'].filter(Boolean).join('\n\n');
}

function hash(s: string) {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

async function stream(key: string, prompt: string, onText: (t: string) => void, fallback: () => string): Promise<string> {
  const saved = D().texts[key];
  if (saved) { onText(saved); return saved; }
  const sample = await getSample();
  if (!sample) { const t = fallback(); onText(t); return t; }
  try {
    const { text } = await sample(prompt, { onText: ({ text }) => onText(text) });
    D().texts[key] = text;
    save();
    return text;
  } catch (e) {
    const code = (e as { code?: string }).code ?? '';
    if (PERMANENT.has(code)) aiOff = true;
    const ru = D().lang === 'ru';
    const t = fallback() + '\n' + (ru ? 'Не получилось получить ответ Claude, поэтому показан примерный текст.' : 'Could not get an answer from Claude, so a sample text is shown.');
    onText(t);
    return t;
  }
}

/** Блок разбора: текст пишется на глазах. */
export function streamBlock(id: string, onText: (t: string) => void, fresh = false): Promise<string> {
  const key = `${D().lang}:${D().birthDate}:${id}:${hash(aboutPerson())}`;
  if (fresh) delete D().texts[key];
  return stream(key, blockPrompt(id), onText, () => blockText(id));
}

/** Карта после 9 вопросов. */
export function streamIkigai(onText: (t: string) => void): Promise<string> {
  const l = D().lang;
  const m = calcMatrix(D().birthDate!);
  const keys: PointKey[] = ['A', 'B', 'B2', 'C', 'C2', 'money', 'D', 'E', 'personal'];
  const prompt = [fillTpl(ikigaiTpl), '---',
    `Ключевые точки матрицы:\n${keys.map((k) => pointLine(POINT_LABEL[k]?.[l] ?? k, m[k])).join('\n')}`,
    aboutPerson(), 'Начни сразу с первого раздела.'].join('\n\n');
  const key = `${l}:${D().birthDate}:ikigai:${hash(aboutPerson())}`;
  return stream(key, prompt, onText, ikigaiText);
}

async function aiActionMap(): Promise<ActionMap | null> {
  const sample = await getSample();
  if (!sample || !D().birthDate) return null;
  const l = D().lang;
  const ikigai = Object.entries(D().texts).find(([k]) => k.startsWith(`${l}:${D().birthDate}:ikigai:`))?.[1] ?? '';
  const prompt = [fillTpl(actionTpl), '---', ikigai ? `Карта человека:\n${ikigai}` : '', aboutPerson()].filter(Boolean).join('\n\n');
  try {
    const raw = await sample.json<ActionMap>(prompt);
    const dirs = (raw?.directions ?? []).slice(0, 8);
    if (!raw?.goal || dirs.length !== 8) return null;
    return {
      goal: String(raw.goal).slice(0, 300),
      startDate: today(),
      directions: dirs.map((d, i) => ({
        id: `d${i + 1}`,
        title: String(d.title ?? '').slice(0, 120) || `${i + 1}`,
        actions: (d.actions ?? []).slice(0, 8).map((a, j) => ({
          id: `d${i + 1}a${j + 1}`,
          text: String(a.text ?? '').slice(0, 200),
          kind: a.kind === 'task' ? 'task' as const : 'habit' as const,
          ...(a.kind === 'task' ? {} : { perWeek: Math.min(7, Math.max(1, Number(a.perWeek) || 3)) }),
        })).filter((a) => a.text),
      })),
    };
  } catch (e) {
    if (PERMANENT.has((e as { code?: string }).code ?? '')) aiOff = true;
    return null;
  }
}
