import { calcMatrix, type PointKey } from './matrix.js';
import { questions, validateAnswer, QUESTION_RULES, type Answer, type Lang } from './ikigai.js';
import { rankByAnswers } from './rank.js';
import { streak } from './actionMap.js';
import {
  DAYS, DIRECTION, GOALS, INSIGHT, MINUTES, TASK_KINDS, TEST_BLOCKS, WEEKS, growthText, guideFor, strengthText,
  type Guide, type TaskKind, type TestBlockId,
} from './journeyText.js';

/**
 * Путь человека в приложении — одна последовательность шагов, без вкладок:
 *
 *   profile → tests → result → direction | оплата | goal → plan → track (4 недели) → review → снова goal
 *
 * Всё, что видит человек, считается здесь из одного объекта JourneyData — и на сервере, и в демо.
 * Бесплатно человек узнаёт, КТО он: сильные стороны, название зоны роста, направление.
 * Платно — ЧТО ДЕЛАТЬ и КАК ДОЙТИ: рекомендации, разбор зоны роста, измеримая цель, план, трекер.
 * Платное содержимое в вид не попадает, пока нет подписки.
 */

export type Level = 'light' | 'medium' | 'ambitious';
export const LEVELS: Level[] = ['light', 'medium', 'ambitious'];
export type Load = 'easy' | 'ok' | 'hard';

export interface Profile {
  situation: number; // 0..3
  sphere: number;    // 0..3
  minutes: number;   // 10 | 20 | 40 | 60
  days: number;      // 3 | 5 | 7
  mood: number;      // 1..10, состояние на старте
}

export interface Plan {
  level: Level;
  goal: string;
  criterion: string;
  startDate: string; // YYYY-MM-DD
  loads: number[];   // поправка нагрузки по неделям (-2..2), меняется по недельным отметкам
  situation?: number; // ситуация и ступень на старте — план не меняется, если профиль поправили посреди цикла
  tier?: number;
  pass?: boolean;     // цель оплачена разово: доступ к этому циклу до итога, без подписки
}

export interface Cycle {
  goal: string;
  criterion: string;
  level: Level;
  startDate: string;
  endDate: string;
  progress: number;
  achieved: 'yes' | 'partly' | 'no';
  moodFrom: number;
  moodTo: number;
}

export interface JourneyData {
  profile?: Profile;
  answers: Record<number, Answer>;
  resultSeen?: boolean;
  goal?: { level: Level; text: string; criterion: string };
  plan?: Plan;
  checks: { date: string; id: string }[];
  weeks: { week: number; mood: number; load: Load; date: string }[];
  history: Cycle[];
}

export const emptyJourney = (): JourneyData => ({ answers: {}, checks: [], weeks: [], history: [] });

export type Stage = 'profile' | 'tests' | 'result' | 'direction' | 'goal' | 'plan' | 'track' | 'review' | 'renew';

export interface Ctx {
  birthDate: string | null;
  lang: Lang;
  paid: boolean;      // подписка активна
  byAnswers?: boolean; // карта по ответам: ответы выбирают три качества из набора по дате (rank.ts), выключено до сверки с партнёром
  passes?: number;    // купленные разовые цели, ещё не начатые
  today: string; // YYYY-MM-DD по времени человека
}

const CYCLE_DAYS = 28;

/* ---------- даты ---------- */

function dayIndex(from: string, to: string) {
  return Math.floor((Date.parse(to + 'T00:00:00Z') - Date.parse(from + 'T00:00:00Z')) / 86400000);
}

/* ---------- этап ---------- */

export function testsDone(d: JourneyData) {
  return TEST_BLOCKS.every((b) => b.questions.every((q) => d.answers[q]));
}

/**
 * Доступ к сопровождению: подписка, или купленная разовая цель, которую ещё не начали,
 * или идущий цикл, оплаченный разово (до итога).
 */
export function hasAccess(d: JourneyData, c: Ctx) {
  return c.paid || (c.passes ?? 0) > 0 || !!d.plan?.pass;
}

export function stage(d: JourneyData, c: Ctx): Stage {
  if (!c.birthDate || !d.profile) return 'profile';
  if (!testsDone(d)) return 'tests';
  if (!d.resultSeen) return 'result';
  // доступ кончился посреди пути — не выкидываем на оплату: показываем прогресс и предлагаем продлить
  if (!hasAccess(d, c)) return d.plan ? 'renew' : 'direction';
  if (!d.plan) return d.goal ? 'plan' : 'goal';
  if (dayIndex(d.plan.startDate, c.today) >= CYCLE_DAYS) return 'review';
  return 'track';
}

/** Шаг в настройке: до оплаты «профиль → тесты → результат», после — «цель → план». */
function stepOf(s: Stage): { i: number; n: number } | null {
  switch (s) {
    case 'profile': return { i: 1, n: 3 };
    case 'tests': return { i: 2, n: 3 };
    case 'result': return { i: 3, n: 3 };
    case 'goal': return { i: 1, n: 2 };
    case 'plan': return { i: 2, n: 2 };
    default: return null;
  }
}

/* ---------- результат ---------- */

const STRENGTH_POINTS: PointKey[] = ['B2', 'A', 'money', 'B', 'C2', 'E', 'C'];

function energies(birthDate: string) {
  const m = calcMatrix(birthDate);
  const pool: number[] = [];
  for (const k of STRENGTH_POINTS) if (!pool.includes(m[k])) pool.push(m[k]);
  return { strengths: pool.slice(0, 3), pool, growth: m.D };
}

const lower = (s?: string) => (s ? s.charAt(0).toLowerCase() + s.slice(1) : '');

/** Три сильные стороны человека (номера качеств) — та же логика, что на карте: набор по дате, порядок по ответам при флаге. */
export function strengthIds(d: JourneyData, c: Ctx): number[] | null {
  if (!c.birthDate || !testsDone(d)) return null;
  const e = energies(c.birthDate);
  return c.byAnswers ? rankByAnswers(e.pool, d.answers).picked : e.strengths;
}

/** Ответ человека на вопрос: сначала главные, потом остальные, потом свой вариант. */
function picks(d: JourneyData, q: number, lang: Lang, n = 2): string[] {
  const a = d.answers[q];
  if (!a) return [];
  const opts = questions(lang)[q].options;
  const order = [...(a.top ?? []), ...a.selected.filter((i) => !a.top?.includes(i))];
  return [...order.map((i) => opts[i]), ...(a.own?.trim() ? [a.own.trim()] : [])].filter(Boolean).slice(0, n);
}

function insight(d: JourneyData, id: TestBlockId, lang: Lang): string | undefined {
  const b = TEST_BLOCKS.find((x) => x.id === id)!;
  if (!b.questions.every((q) => d.answers[q])) return undefined;
  const pair: Record<TestBlockId, [number, number]> = { abilities: [0, 5], energy: [2, 7], values: [3, 8] };
  const [q1, q2] = pair[id];
  return INSIGHT[lang][id](picks(d, q1, lang, 1)[0] ?? '', picks(d, q2, lang, 1)[0] ?? '');
}

/** Строка под сильной стороной — связывает её с ответами человека. Не повторяет то, что уже было в инсайтах. */
function echo(d: JourneyData, i: number, lang: Lang) {
  const [q, k] = ([[0, 1], [4, 0], [2, 1]] as const)[i];
  const all = picks(d, q, lang, 2);
  const p = all[k] ?? all[0];
  if (!p) return undefined;
  return echoOf(p, lang);
}

const echoOf = (p: string, lang: Lang) => (lang === 'ru' ? `Это видно и по твоим ответам: «${p}»` : `Your answers show it too: "${p}"`);

/* ---------- цели и план ---------- */

/** Ступень следующей цели: после достигнутой (или частично) цели — следующая ступень, после недостигнутой — та же. */
export function tierOf(d: JourneyData) {
  return Math.min(GOALS.ru.length - 1, d.history.filter((h) => h.achieved !== 'no').length);
}

export function goalOptions(d: JourneyData, lang: Lang) {
  const s = d.profile?.situation ?? 0;
  const set = GOALS[lang][tierOf(d)];
  return LEVELS.map((level, i) => {
    const [text, criterion] = (set[s] ?? set[0])[i];
    return { level, text, criterion };
  });
}

const BASE: Record<number, number> = { 3: 3, 5: 4, 7: 5 };
const LEVEL_ADJ: Record<Level, number> = { light: -1, medium: 0, ambitious: 1 };

export function sessionsFor(p: Profile, plan: Pick<Plan, 'level' | 'loads'>, week: number) {
  const n = (BASE[p.days] ?? 4) + LEVEL_ADJ[plan.level] + (plan.loads[week - 1] ?? 0);
  return Math.min(p.days, Math.max(1, n));
}

/** Дни недели (0..6 от начала недели плана), в которые стоит регулярное занятие. */
function sessionDays(n: number) {
  return Array.from({ length: n }, (_, i) => Math.floor((i * 7) / n));
}

export interface PlanTask { id: string; text: string; done: boolean; kind: TaskKind; guide: Guide }

export interface PlanWeek {
  n: number;
  focus: string;
  session: string;
  sessionGuide: Guide;
  sessions: number;
  sessionsDone: number;
  tasks: PlanTask[];
}

function planWeeks(d: JourneyData, plan: Plan, lang: Lang, strength: string): PlanWeek[] {
  const p = d.profile!;
  const tier = plan.tier ?? 0;
  const sit = plan.situation ?? p.situation;
  const set = WEEKS[lang][tier] ?? WEEKS[lang][0];
  const tpl = set[sit] ?? set[0];
  const kinds = (TASK_KINDS[tier] ?? TASK_KINDS[0])[sit] ?? TASK_KINDS[0][0];
  const vars = { strength, criterion: lower(plan.criterion), minutes: p.minutes };
  const done = new Set(d.checks.map((c) => c.id));
  // последняя задача цикла — проверить критерий именно этой цели: план завершает цель, а не просто четыре недели
  const finish = lang === 'ru' ? `Проверить критерий: ${lower(plan.criterion)}` : `Check the criterion: ${lower(plan.criterion)}`;
  return tpl.map(([focus, session, t1, t2], i) => {
    const n = i + 1;
    if (n === 4) t2 = finish;
    const sessions = sessionsFor(p, plan, n);
    const sessionsDone = Math.min(sessions, d.checks.filter((c) => c.id === `w${n}s`).length);
    return {
      n, focus, sessions, sessionsDone,
      session, // время занятия — в руководстве (sessionGuide.minutes), экран и бот добавляют его сами
      sessionGuide: guideFor('session', lang, { ...vars, session: lower(session) }),
      tasks: [t1, t2].map((text, j) => {
        const kind: TaskKind = n === 4 && j === 1 ? 'check' : kinds[i]?.[j] ?? 'plan';
        return { id: `w${n}t${j + 1}`, text, done: done.has(`w${n}t${j + 1}`), kind, guide: guideFor(kind, lang, { ...vars, session: '' }) };
      }),
    };
  });
}

function progressOf(weeks: PlanWeek[]) {
  const total = weeks.reduce((s, w) => s + w.sessions + w.tasks.length, 0);
  const done = weeks.reduce((s, w) => s + w.sessionsDone + w.tasks.filter((t) => t.done).length, 0);
  return { total, done, pct: total ? Math.round((done / total) * 100) : 0 };
}

export interface TodayItem { id: string; text: string; kind: 'session' | 'task'; done: boolean; guide: Guide; week: number }

function todayItems(d: JourneyData, plan: Plan, weeks: PlanWeek[], today: string): TodayItem[] {
  const day = dayIndex(plan.startDate, today);
  const wn = Math.min(4, Math.floor(day / 7) + 1);
  const w = weeks[wn - 1];
  const out: TodayItem[] = [];
  const doneToday = new Set(d.checks.filter((c) => c.date === today).map((c) => c.id));
  // регулярное занятие — в свои дни недели, пока недельная норма не набрана (или уже отмечено сегодня)
  if (doneToday.has(`w${wn}s`) || (sessionDays(w.sessions).includes(day % 7) && w.sessionsDone < w.sessions)) {
    out.push({ id: `w${wn}s`, text: w.session, kind: 'session', done: doneToday.has(`w${wn}s`), guide: w.sessionGuide, week: wn });
  }
  // разовые задачи: незакрытые этой и прошлых недель, не больше двух и в пределах минут дня из профиля.
  // В день без занятия одна задача ставится всегда, даже если она длиннее; в день с занятием — только если влезает.
  const budget = d.profile?.minutes ?? 20;
  let used = out.length ? w.sessionGuide.minutes : 0;
  const pending = weeks.slice(0, wn).flatMap((x) => x.tasks.map((t) => ({ ...t, week: x.n }))).filter((t) => !t.done || doneToday.has(t.id));
  let tasks = 0;
  for (const t of pending) {
    if (tasks === 2) break;
    const fits = doneToday.has(t.id) || used + t.guide.minutes <= budget || (!out.length && tasks === 0);
    if (!fits) continue;
    out.push({ id: t.id, text: t.text, kind: 'task', done: doneToday.has(t.id), guide: t.guide, week: t.week });
    used += t.guide.minutes;
    tasks++;
  }
  // страховка: открытых задач больше, чем дней до конца недели, — лишние ставим сегодня, чтобы неделя закрылась.
  // Перебор минут уходит в конец недели и бывает только при плотном ритме (7 дней «амбициозно»: свободный день всего один).
  const daysLeft = 6 - (day % 7);
  const open = pending.filter((t) => !t.done && !out.some((o) => o.id === t.id));
  for (const t of open.slice(0, Math.max(0, Math.min(2 - tasks, open.length - daysLeft)))) {
    out.push({ id: t.id, text: t.text, kind: 'task', done: false, guide: t.guide, week: t.week });
  }
  return out;
}

/* ---------- вид для экрана ---------- */

export function view(d: JourneyData, c: Ctx) {
  const s = stage(d, c);
  const lang = c.lang;
  const paid = hasAccess(d, c);
  const base = {
    stage: s,
    step: stepOf(s),
    paid: hasAccess(d, c),
    profile: d.profile ?? null,
    answers: d.answers,
    tests: TEST_BLOCKS.map((b) => ({
      id: b.id as TestBlockId,
      title: b.title[lang],
      why: b.why[lang],
      questions: [...b.questions],
      done: b.questions.every((q) => d.answers[q]),
      insight: insight(d, b.id, lang),
    })),
    history: d.history,
  };
  if (!c.birthDate || !d.profile || !testsDone(d)) return base;

  const e = energies(c.birthDate);
  const ranked = c.byAnswers ? rankByAnswers(e.pool, d.answers) : null;
  if (ranked) e.strengths = ranked.picked;
  const strengths = e.strengths.map((n, i) => {
    const t = strengthText(n, lang);
    const why = ranked?.because[n];
    const echoText = why ? echoOf(questions(lang)[why.q].options[why.option], lang) : echo(d, i, lang);
    return { title: t.title, text: t.text, echo: echoText, apply: paid ? t.apply : undefined };
  });
  const g = growthText(e.growth, lang);
  const result = {
    strengths,
    growth: { title: g.title, text: paid ? g.text : undefined, tip: paid ? g.tip : undefined },
  };
  const direction = DIRECTION[lang][d.profile.situation](strengths[0].title);
  const withResult = { ...base, result, direction, hasPlan: !!d.plan };
  if (!paid) {
    // доступ кончился посреди цикла: отдаём только итог по цели, без плана — для экрана продления
    if (!d.plan) return withResult;
    const weeks = planWeeks(d, d.plan, lang, strengths[0].title);
    return {
      ...withResult,
      frozen: { goal: d.plan.goal, criterion: d.plan.criterion, progress: progressOf(weeks).pct, day: Math.min(CYCLE_DAYS, dayIndex(d.plan.startDate, c.today) + 1) },
    };
  }

  const goals = goalOptions(d, lang);
  if (!d.plan) {
    // план показываем заранее: человек видит, во что превратится выбранная цель
    const preview = d.goal
      ? planWeeks(d, { level: d.goal.level, goal: d.goal.text, criterion: d.goal.criterion, startDate: c.today, loads: [0, 0, 0, 0], situation: d.profile.situation, tier: tierOf(d) }, lang, strengths[0].title)
      : undefined;
    return { ...withResult, goals, goal: d.goal ?? null, preview };
  }

  const plan = d.plan;
  const weeks = planWeeks(d, plan, lang, strengths[0].title);
  const prog = progressOf(weeks);
  const day = Math.min(CYCLE_DAYS, dayIndex(plan.startDate, c.today) + 1);
  const week = Math.min(4, Math.floor((day - 1) / 7) + 1);
  const moods = [d.profile.mood, ...d.weeks.map((w) => w.mood)];
  const sessionsDone = weeks.reduce((n, w) => n + w.sessionsDone, 0);
  // для подробных экранов: отметки по дням цикла и самочувствие по неделям
  const daysDone = Array.from({ length: day }, (_, i) => d.checks.filter((x) => dayIndex(plan.startDate, x.date) === i).length);
  const moodLog = [
    { week: 0, mood: d.profile.mood, load: null as Load | null },
    ...[...d.weeks].sort((a, b) => a.week - b.week).map((w) => ({ week: w.week, mood: w.mood, load: w.load as Load | null })),
  ];
  const tasksDone = weeks.reduce((n, w) => n + w.tasks.filter((t) => t.done).length, 0);
  return {
    ...withResult,
    goals,
    goal: d.goal ?? null,
    plan: {
      goal: plan.goal,
      criterion: plan.criterion,
      level: plan.level,
      startDate: plan.startDate,
      day,
      week,
      weeks,
      progress: prog.pct,
      unitsDone: prog.done,
      unitsTotal: prog.total,
      streak: streak(d.checks.map((x) => ({ date: x.date, actionId: x.id })), c.today),
      today: todayItems(d, plan, weeks, c.today),
      weekDue: week >= 2 && !d.weeks.some((w) => w.week === week - 1) ? week - 1 : null,
      moodFrom: d.profile.mood,
      moodNow: moods[moods.length - 1],
      sessionsDone,
      tasksDone,
      daysDone,
      moodLog,
      minutes: d.profile.minutes,
    },
  };
}

export type JourneyView = ReturnType<typeof view>;

/* ---------- действия ---------- */

export type JourneyAction =
  | { type: 'profile'; profile: Profile }
  | { type: 'answer'; q: number; answer: Answer }
  | { type: 'resultSeen' }
  | { type: 'goal'; level: Level; text?: string }
  | { type: 'start' }
  | { type: 'check'; id: string; done: boolean }
  | { type: 'week'; mood: number; load: Load }
  | { type: 'review'; achieved: 'yes' | 'partly' | 'no'; mood: number };

const PAID: JourneyAction['type'][] = ['goal', 'start', 'check', 'week', 'review'];
const int = (x: unknown, lo: number, hi: number) => Number.isInteger(x) && (x as number) >= lo && (x as number) <= hi;

/** Применяет действие. Возвращает новые данные или код ошибки. Данные не мутирует. */
export function apply(prev: JourneyData, a: JourneyAction, c: Ctx): { data: JourneyData } | { error: string } {
  const d: JourneyData = structuredClone(prev);
  if (PAID.includes(a.type) && !hasAccess(d, c)) return { error: 'locked' };
  const s = stage(d, c);
  switch (a.type) {
    case 'profile': {
      const p = a.profile;
      if (!p || !int(p.situation, 0, 3) || !int(p.sphere, 0, 3) || !MINUTES.includes(p.minutes) || !DAYS.includes(p.days) || !int(p.mood, 1, 10)) {
        return { error: 'bad_profile' };
      }
      d.profile = { situation: p.situation, sphere: p.sphere, minutes: p.minutes, days: p.days, mood: p.mood };
      return { data: d };
    }
    case 'answer': {
      const rule = QUESTION_RULES[a.q];
      if (!rule || !a.answer) return { error: 'bad_question' };
      const err = validateAnswer(rule, a.answer, questions(c.lang)[a.q].options.length);
      if (err) return { error: `bad_answer:${err}` };
      d.answers[a.q] = { selected: a.answer.selected, top: a.answer.top, own: a.answer.own?.trim() || undefined };
      return { data: d };
    }
    case 'resultSeen':
      if (!testsDone(d)) return { error: 'tests_not_done' };
      d.resultSeen = true;
      return { data: d };
    case 'goal': {
      if (s !== 'goal' && s !== 'plan') return { error: 'wrong_stage' };
      const opt = goalOptions(d, c.lang).find((g) => g.level === a.level);
      if (!opt) return { error: 'bad_level' };
      const text = a.text?.trim();
      if (text && text.length > 200) return { error: 'too_long' };
      d.goal = { level: opt.level, text: text || opt.text, criterion: opt.criterion };
      return { data: d };
    }
    case 'start':
      if (s !== 'plan' || !d.goal) return { error: 'wrong_stage' };
      d.plan = {
        level: d.goal.level, goal: d.goal.text, criterion: d.goal.criterion, startDate: c.today, loads: [0, 0, 0, 0],
        situation: d.profile!.situation, tier: tierOf(d),
        pass: !c.paid, // без подписки цикл идёт по разовой покупке — сервер списывает её
      };
      d.checks = [];
      d.weeks = [];
      return { data: d };
    case 'check': {
      if (s !== 'track' || !d.plan) return { error: 'wrong_stage' };
      if (!/^w[1-4](s|t[12])$/.test(a.id)) return { error: 'bad_id' };
      d.checks = d.checks.filter((x) => !(x.date === c.today && x.id === a.id));
      if (a.done) {
        // разовую задачу закрывают один раз; регулярное занятие — раз в день
        if (a.id.includes('t') && d.checks.some((x) => x.id === a.id)) return { data: d };
        d.checks.push({ date: c.today, id: a.id });
      }
      return { data: d };
    }
    case 'week': {
      if (s !== 'track' || !d.plan) return { error: 'wrong_stage' };
      if (!int(a.mood, 1, 10) || !['easy', 'ok', 'hard'].includes(a.load)) return { error: 'bad_week' };
      const v = view(d, c);
      const due = 'plan' in v && v.plan ? v.plan.weekDue : null;
      if (!due) return { error: 'not_due' };
      d.weeks.push({ week: due, mood: a.mood, load: a.load, date: c.today });
      // подстраиваем нагрузку на оставшиеся недели: тяжело — меньше занятий, легко — больше
      const delta = a.load === 'hard' ? -1 : a.load === 'easy' ? 1 : 0;
      d.plan.loads = d.plan.loads.map((l, i) => (i >= due ? Math.max(-2, Math.min(2, l + delta)) : l));
      return { data: d };
    }
    case 'review': {
      if (s !== 'review' || !d.plan || !d.profile) return { error: 'wrong_stage' };
      if (!int(a.mood, 1, 10) || !['yes', 'partly', 'no'].includes(a.achieved)) return { error: 'bad_review' };
      const weeks = planWeeks(d, d.plan, c.lang, ''); // нужен только процент — тексты руководств не важны
      d.history.push({
        goal: d.plan.goal, criterion: d.plan.criterion, level: d.plan.level,
        startDate: d.plan.startDate, endDate: c.today, progress: progressOf(weeks).pct,
        achieved: a.achieved, moodFrom: d.profile.mood, moodTo: a.mood,
      });
      // новый цикл начинается с нового состояния
      d.profile = { ...d.profile, mood: a.mood };
      d.plan = undefined;
      d.goal = undefined;
      d.checks = [];
      d.weeks = [];
      return { data: d };
    }
  }
}

/** Для напоминаний бота: сколько шагов на сегодня и какая цель. */
/**
 * Что сказать в напоминании: первая незакрытая задача на сегодня (её и откроет кнопка),
 * недельная отметка, итог цикла, и был ли вчера пропуск — чтобы мягко позвать вернуться.
 */
export function reminderInfo(d: JourneyData, c: Ctx) {
  const v = view(d, c);
  if (!('plan' in v) || !v.plan) return null;
  const open = v.plan.today.filter((t) => !t.done);
  const yesterday = new Date(Date.parse(c.today + 'T00:00:00Z') - 86400000).toISOString().slice(0, 10);
  return {
    goal: v.plan.goal,
    steps: open.length,
    first: open[0] ? { id: open[0].id, text: open[0].text, minutes: open[0].guide.minutes } : null,
    weekDue: v.plan.weekDue,
    stage: v.stage,
    day: v.plan.day,
    streak: v.plan.streak,
    progress: v.plan.progress,
    missed: v.plan.day >= 2 && !d.checks.some((x) => x.date === yesterday),
  };
}
