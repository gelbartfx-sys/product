import ru from './i18n/questions.ru.json' with { type: 'json' };
import en from './i18n/questions.en.json' with { type: 'json' };

/**
 * 9 вопросов платной части: 7 основных и 2 дополнительных.
 * Тексты — в i18n/questions.<lang>.json, здесь правила выбора.
 * Последний вариант в каждом вопросе — «Свой вариант» (свободный текст), в JSON его нет.
 */
export interface QuestionRule {
  id: string;
  max?: number;    // максимум вариантов
  top?: number;    // сколько отметить как главные
  extra?: boolean; // дополнительный вопрос
}

export const QUESTION_RULES: QuestionRule[] = [
  { id: 'abilities' },
  { id: 'interest', max: 5 },
  { id: 'energy', top: 3 },
  { id: 'meaning', top: 3 },
  { id: 'contribution', max: 5 },
  { id: 'proven' },
  { id: 'environment' },
  { id: 'leaks', extra: true },
  { id: 'motivation', max: 3, extra: true },
];

export type Lang = 'ru' | 'en';
export const LANGS: Lang[] = ['ru', 'en'];

export interface QuestionText {
  title: string;
  prompt: string;
  hint: string;
  options: string[];
}

const TEXTS: Record<Lang, QuestionText[]> = { ru, en };

export function questions(lang: Lang) {
  const t = TEXTS[lang] ?? TEXTS.en;
  return QUESTION_RULES.map((r, i) => ({ ...r, ...t[i] }));
}

export interface Answer {
  selected: number[]; // индексы вариантов
  top?: number[];     // индексы главных (подмножество selected)
  own?: string;       // свой вариант
}

export function validateAnswer(rule: QuestionRule, a: Answer, optionCount: number): string | null {
  if (!Array.isArray(a.selected)) return 'selected';
  if (a.selected.length === 0 && !a.own?.trim()) return 'empty';
  if (a.selected.some((i) => !Number.isInteger(i) || i < 0 || i >= optionCount)) return 'range';
  if (rule.max && a.selected.length + (a.own?.trim() ? 1 : 0) > rule.max) return 'max';
  if (rule.top && a.top && (a.top.length > rule.top || a.top.some((i) => !a.selected.includes(i)))) return 'top';
  if (a.own && a.own.length > 500) return 'own';
  return null;
}

export function normalizeLang(code?: string | null): Lang {
  const c = (code ?? '').toLowerCase().slice(0, 2);
  return (LANGS as string[]).includes(c) ? (c as Lang) : c === 'uk' || c === 'be' || c === 'kk' ? 'ru' : 'en';
}

/** 10 разделов карты, которую человек получает после 9 вопросов. */
export const IKIGAI_MAP_SECTIONS = [
  'core',          // ядро: кто ты в одной фразе
  'talents',       // подтверждённые таланты (матрица × ответы)
  'love',          // что любишь
  'world',         // что нужно миру через тебя
  'paid',          // за что уже платят
  'intersection',  // точка пересечения — твоё дело
  'environment',   // твоя среда
  'leaks',         // утечки энергии и как их закрыть
  'motivation',    // настоящая мотивация
  'experiments',   // 3 эксперимента по 30 дней
] as const;
