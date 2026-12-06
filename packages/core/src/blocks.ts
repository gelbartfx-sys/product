import type { PointKey } from './matrix.js';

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
    title: { ru: 'Твоя визитная карточка', en: 'Your calling card' },
    teaser: { ru: 'Каким тебя видят люди с первой встречи и как этим пользоваться', en: 'How people see you from the first meeting and how to use it' },
  },
  {
    id: 'money', tier: 'free', points: ['C2', 'money', 'C', 'balance'],
    title: { ru: 'Денежный канал', en: 'Your money channel' },
    teaser: { ru: 'Через какое дело к тебе легче всего приходят деньги и что их блокирует', en: 'Which work brings you money most easily and what blocks it' },
  },
  {
    id: 'talents', tier: 'form', points: ['B', 'B2', 'B1'],
    title: { ru: 'Канал талантов', en: 'Your talent channel' },
    teaser: { ru: 'Твои врождённые таланты и как их развивать', en: 'Your innate talents and how to develop them' },
  },
  {
    id: 'comfort', tier: 'form', points: ['E'],
    title: { ru: 'Зона комфорта', en: 'Your comfort zone' },
    teaser: { ru: 'Где ты восстанавливаешь силы и что делать, чтобы жить в своей энергии', en: 'Where you recharge and how to live in your own energy' },
  },
  {
    id: 'lesson', tier: 'form', points: ['D', 'D1', 'D2'],
    title: { ru: 'Урок души', en: 'Your life lesson' },
    teaser: { ru: 'Что мешает на пути к деньгам и какие потребности важно закрыть', en: 'What gets in the way of money and which needs to meet first' },
  },
  {
    id: 'interplay', tier: 'ikigai', points: ['A', 'B', 'C', 'D', 'E'],
    title: { ru: 'Как работают вместе твои энергии', en: 'How your energies work together' },
    teaser: { ru: 'Связи между точками: где ты сильнее всего и где себе мешаешь', en: 'Links between points: where you are strongest and where you hold yourself back' },
  },
  {
    id: 'forecast', tier: 'ikigai', points: [],
    title: { ru: 'Прогноз на год', en: 'Your year ahead' },
    teaser: { ru: 'Энергии твоего текущего периода и на что опереться в этом году', en: 'The energies of your current period and what to lean on this year' },
  },
  {
    id: 'purpose', tier: 'ikigai', points: ['personal', 'social', 'spiritual'],
    title: { ru: 'Предназначение', en: 'Your purpose' },
    teaser: { ru: 'Личное, социальное и духовное предназначение', en: 'Personal, social and spiritual purpose' },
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
