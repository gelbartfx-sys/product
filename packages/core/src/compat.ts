/**
 * Совместимость двух карт: как сильные стороны двух людей дополняют друг друга.
 * Язык качеств и ролей в общем деле (правило 2): ни чисел расчёта, ни схемы — только названия сильных сторон.
 * Каждое качество относится к одному из четырёх стилей; текст пары зависит от ведущих стилей обоих.
 */
import type { Lang } from './ikigai.js';
import { strengthText } from './journeyText.js';

export type Style = 'act' | 'people' | 'mind' | 'base';

// номер качества (как в S, с 1) → стиль: действие, люди, мысль, опора
const STYLE: Record<number, Style> = {
  1: 'act', 2: 'mind', 3: 'base', 4: 'base', 5: 'people', 6: 'people', 7: 'act', 8: 'mind', 9: 'mind', 10: 'base', 11: 'act',
  12: 'mind', 13: 'act', 14: 'base', 15: 'people', 16: 'act', 17: 'people', 18: 'mind', 19: 'people', 20: 'people', 21: 'act', 22: 'base',
};
const ORDER: Style[] = ['act', 'people', 'mind', 'base'];

const PAIR: Record<Lang, Record<string, string>> = {
  ru: {
    'act+act': 'Вы оба про действие: вместе быстро запускаете. Договоритесь, кто останавливается и проверяет.',
    'act+people': 'Один запускает, другой собирает людей вокруг — сильная пара для общего проекта.',
    'act+mind': 'Один двигает, другой продумывает: решения будут и быстрыми, и точными, если слушать друг друга.',
    'act+base': 'Один разгоняет, другой держит порядок и меру — вместе вы доводите дела до конца.',
    'people+people': 'Вы оба про людей: легко вдохновляете и объединяете. Кому-то из вас придётся взять на себя сроки.',
    'mind+people': 'Один понимает людей, другой — суть дела: вместе вы объясните сложное так, что за вами пойдут.',
    'base+people': 'Один заряжает людей, другой даёт им опору — рядом с вами спокойно и тепло.',
    'mind+mind': 'Вы оба думаете глубоко: вместе найдёте нестандартное решение. Поставьте срок, чтобы перейти к делу.',
    'base+mind': 'Один видит суть, другой выстраивает систему — идеи превращаются в рабочий порядок.',
    'base+base': 'Вы оба держите опору: надёжная пара. Чтобы расти, договоритесь пробовать новое по очереди.',
  },
  en: {
    'act+act': 'You are both about action: together you launch fast. Agree on who pauses to check.',
    'act+people': 'One launches, the other gathers people around — a strong pair for a shared project.',
    'act+mind': 'One drives, the other thinks it through: your decisions will be fast and precise if you listen to each other.',
    'act+base': 'One speeds things up, the other keeps order and balance — together you finish what you start.',
    'people+people': 'You are both about people: you inspire and unite easily. One of you will need to own the deadlines.',
    'mind+people': 'One understands people, the other the substance: together you explain hard things in a way people follow.',
    'base+people': 'One energizes people, the other gives them support — it feels calm and warm around you.',
    'mind+mind': 'You both think deeply: together you will find an unusual solution. Set a deadline to move to action.',
    'base+mind': 'One sees the essence, the other builds the system — ideas turn into a working routine.',
    'base+base': 'You both hold things steady: a reliable pair. To grow, agree to take turns trying new things.',
  },
};

/** Ведущий стиль трёх сильных сторон: самый частый, при равенстве — у первой (главной) сильной стороны. */
function lead(ids: number[]): Style {
  const n = new Map<Style, number>();
  for (const id of ids) n.set(STYLE[id] ?? 'base', (n.get(STYLE[id] ?? 'base') ?? 0) + 1);
  return [...n.entries()].sort((a, b) => b[1] - a[1] || ids.findIndex((x) => STYLE[x] === a[0]) - ids.findIndex((x) => STYLE[x] === b[0]))[0][0];
}

export interface Compat { shared: string | null; pair: string; together: string }

/** Совместимость: общая сильная сторона (если есть), текст пары по стилям и лучшая связка для общего дела. */
export function compat(me: number[], them: number[], lang: Lang): Compat {
  const title = (id: number) => strengthText(id, lang).title;
  const common = me.find((x) => them.includes(x));
  const [a, b] = [lead(me), lead(them)].sort((x, y) => ORDER.indexOf(x) - ORDER.indexOf(y));
  const key = `${a}+${b}`;
  const pair = PAIR[lang][key] ?? PAIR[lang][`${b}+${a}`];
  // лучшая связка: главная сильная сторона одного и самая непохожая по стилю у другого
  const mine = me[0];
  const theirs = them.find((x) => STYLE[x] !== STYLE[mine]) ?? them[0];
  const shared = common === undefined ? null
    : lang === 'ru' ? `Общая сильная сторона — «${title(common)}»: вы понимаете друг друга с полуслова.`
    : `A shared strength: "${title(common)}" — you understand each other with half a word.`;
  const together = lang === 'ru' ? `Для общего дела: «${title(mine)}» + «${title(theirs)}».` : `For a shared project: "${title(mine)}" + "${title(theirs)}".`;
  return { shared, pair, together };
}
