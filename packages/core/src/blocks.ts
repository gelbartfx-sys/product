import type { Matrix, PointKey } from './matrix.js';
import { energy } from './energies.js';

/**
 * Блоки разбора и ступени доступа.
 *
 * free    — сразу после ввода даты (лид-магнит): визитка + денежный канал
 * form    — после короткой анкеты из 3 вопросов: ещё три блока
 * ikigai  — разовая покупка: остальные блоки + 9 вопросов + карта из 10 разделов
 * map     — подписка «Карта на 90 дней»: карта действий 9×9 и ежедневный трекер
 *
 * Порядок блоков повторяет порядок живого разбора партнёра.
 */
export type Tier = 'free' | 'form' | 'ikigai' | 'map';

export interface BlockDef {
  id: string;
  tier: Tier;
  points: PointKey[];
  title: { ru: string; en: string };
  teaser: { ru: string; en: string }; // что человек получит, показывается на замке
}

export const BLOCKS: BlockDef[] = [
  {
    id: 'card', tier: 'free', points: ['A'],
    title: { ru: 'Как тебя видят', en: 'How people see you' },
    teaser: { ru: 'Первое впечатление, которое ты производишь, и как сделать его своей силой', en: 'The first impression you make and how to turn it into a strength' },
  },
  {
    id: 'money', tier: 'free', points: ['C2', 'money', 'C', 'balance'],
    title: { ru: 'Где твои деньги', en: 'Where your money is' },
    teaser: { ru: 'Через какое дело к тебе легче всего приходят деньги и что их тормозит', en: 'Which work brings you money most easily and what slows it down' },
  },
  {
    id: 'talents', tier: 'form', points: ['B', 'B2', 'B1'],
    title: { ru: 'Твои таланты', en: 'Your talents' },
    teaser: { ru: 'Что у тебя получается от природы и как это развить', en: 'What comes naturally to you and how to grow it' },
  },
  {
    id: 'comfort', tier: 'form', points: ['E'],
    title: { ru: 'Где ты набираешься сил', en: 'Where you recharge' },
    teaser: { ru: 'Что тебя наполняет и как жить в своём ритме', en: 'What fills you up and how to live at your own pace' },
  },
  {
    id: 'lesson', tier: 'form', points: ['D', 'D1', 'D2'],
    title: { ru: 'Что тебя тормозит', en: 'What holds you back' },
    teaser: { ru: 'Повторяющиеся сценарии и потребности, которые важно закрыть', en: 'Repeating patterns and needs worth meeting first' },
  },
  {
    id: 'interplay', tier: 'ikigai', points: ['A', 'B', 'C', 'D', 'E'],
    title: { ru: 'Как сочетаются твои качества', en: 'How your strengths combine' },
    teaser: { ru: 'Где ты сильнее всего и где сам себе мешаешь', en: 'Where you are strongest and where you get in your own way' },
  },
  {
    id: 'forecast', tier: 'ikigai', points: [],
    title: { ru: 'Твой год', en: 'Your year' },
    teaser: { ru: 'На что опереться в ближайшие месяцы', en: 'What to lean on in the coming months' },
  },
  {
    id: 'purpose', tier: 'ikigai', points: ['personal', 'social', 'spiritual'],
    title: { ru: 'Ради чего', en: 'What it is all for' },
    teaser: { ru: 'Твой смысл: для себя, для людей и для мира', en: 'Your meaning: for yourself, for people and for the world' },
  },
];

const ORDER: Tier[] = ['free', 'form', 'ikigai', 'map'];

export interface Access {
  formDone: boolean;
  ikigaiPaid: boolean;
  mapActive: boolean;
}

export function hasTier(tier: Tier, a: Access): boolean {
  switch (tier) {
    case 'free': return true;
    case 'form': return a.formDone || a.ikigaiPaid || a.mapActive;
    case 'ikigai': return a.ikigaiPaid || a.mapActive;
    case 'map': return a.mapActive;
  }
}

export function tierRank(t: Tier) {
  return ORDER.indexOf(t);
}

/** Короткая анкета, которая открывает блоки ступени form. Ответы же уточняют разбор. */
export const UNLOCK_FORM = [
  {
    id: 'situation',
    title: { ru: 'Что сейчас ближе всего к твоей ситуации?', en: 'What is closest to your situation right now?' },
    options: {
      ru: ['Не понимаю, чем хочу заниматься', 'Занимаюсь не своим делом', 'Дело есть, но упёрся в потолок', 'Ищу новое направление'],
      en: ['I don\'t know what I want to do', 'I\'m doing work that isn\'t mine', 'I have my work but hit a ceiling', 'Looking for a new direction'],
    },
  },
  {
    id: 'goal',
    title: { ru: 'Что хочешь получить в первую очередь?', en: 'What do you want first?' },
    options: {
      ru: ['Понять свои сильные стороны', 'Найти дело, которое приносит деньги', 'Вернуть энергию и интерес', 'План действий на ближайшие месяцы'],
      en: ['Understand my strengths', 'Find work that pays', 'Get my energy and interest back', 'An action plan for the coming months'],
    },
  },
  {
    id: 'sphere',
    title: { ru: 'Чем ты занимаешься сейчас?', en: 'What do you do now?' },
    options: {
      ru: ['Работаю по найму', 'Своё дело или фриланс', 'Учусь', 'В декрете или на паузе'],
      en: ['Employed', 'My own business or freelance', 'Studying', 'On leave or taking a break'],
    },
  },
] as const;

/** Что означает точка матрицы в этой позиции (для текстов разбора). */
export const POINT_LABEL: Partial<Record<PointKey, { ru: string; en: string }>> = {
  A: { ru: 'визитная карточка, первое впечатление', en: 'calling card, first impression' },
  B: { ru: 'духовный талант, данный от рождения', en: 'innate spiritual talent' },
  B1: { ru: 'талант, раскрывающийся через опыт', en: 'talent revealed through experience' },
  B2: { ru: 'главный талант', en: 'main talent' },
  C: { ru: 'материальная (финансовая) карма', en: 'material karma, the source of money and health' },
  C2: { ru: 'вход в денежный канал', en: 'entry to the money channel' },
  money: { ru: 'дело души, через которое приходят деньги', en: 'soul work that brings money' },
  balance: { ru: 'точка баланса, урок на стыке денег и отношений', en: 'balance point between money and relationships' },
  D: { ru: 'урок души, главный кармический урок', en: 'soul lesson, the main life lesson' },
  D1: { ru: 'кармический хвост, середина', en: 'karmic tail, middle' },
  D2: { ru: 'кармический хвост, ближе к центру', en: 'karmic tail, closer to the center' },
  E: { ru: 'зона комфорта, центр личности', en: 'comfort zone, the center of the personality' },
  personal: { ru: 'личное предназначение (до 40 лет)', en: 'personal purpose (before 40)' },
  social: { ru: 'социальное предназначение (40–60 лет)', en: 'social purpose (40–60)' },
  spiritual: { ru: 'духовное предназначение (после 60)', en: 'spiritual purpose (after 60)' },
};

/**
 * Человеческий профиль для интерфейса: только качества, без чисел и названий.
 * Человек не должен видеть, на чём построен расчёт — только понятные слова о себе.
 */
export function blockQualities(m: Matrix, blockId: string, lang: 'ru' | 'en'): string[] {
  const def = BLOCKS.find((b) => b.id === blockId);
  const words = (def?.points ?? []).map((k) => energy(m[k]).plus[lang][0]);
  return [...new Set(words)].slice(0, 3);
}

export function humanProfile(m: Matrix, lang: 'ru' | 'en') {
  const plus = (k: PointKey, i = 0) => energy(m[k]).plus[lang][i];
  const strengths = [...new Set([plus('B2'), plus('B'), plus('E'), plus('A', 1), plus('C2', 1)])].slice(0, 3);
  return {
    seen: [plus('A'), plus('A', 1)],      // как тебя видят
    money: [plus('money'), plus('C2')],   // через что приходят деньги
    strengths,                            // три сильные стороны
  };
}
