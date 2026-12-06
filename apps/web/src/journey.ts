import type { BlockInfo, State } from './api';

/**
 * Путь человека: каждый экран заканчивается одним следующим шагом.
 * Здесь решается, какой шаг предложить: следующий непрочитанный блок,
 * анкета, покупка, вопросы, подписка или «Сегодня».
 */
export type Step =
  | { kind: 'block'; block: BlockInfo; first: boolean }
  | { kind: 'form' }
  | { kind: 'buy'; product: 'ikigai' | 'map' }
  | { kind: 'quiz' }
  | { kind: 'today' };

const KEY = 'karta-read';

export function readSet(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(KEY) ?? '[]') as string[]);
  } catch {
    return new Set();
  }
}

export function markRead(id: string) {
  const s = readSet();
  if (s.has(id)) return;
  s.add(id);
  try { localStorage.setItem(KEY, JSON.stringify([...s])); } catch { /* только в памяти этого экрана */ }
}

export function clearRead() {
  try { localStorage.removeItem(KEY); } catch { /* нечего чистить */ }
}

/** Следующий шаг. `after` — блок, который человек только что прочитал. */
export function nextStep(state: State, after?: string): Step {
  const read = readSet();
  if (after) read.add(after);
  const blocks = state.blocks ?? [];
  const u = state.user;
  for (const b of blocks) {
    if (b.unlocked && !read.has(b.id)) return { kind: 'block', block: b, first: read.size === 0 };
    if (!b.unlocked && b.tier === 'form') return { kind: 'form' };
    if (!b.unlocked && b.tier === 'ikigai') return { kind: 'buy', product: 'ikigai' };
  }
  if (!read.has('ikigai-map')) return { kind: 'quiz' };
  if (!u.mapActive) return { kind: 'buy', product: 'map' };
  return { kind: 'today' };
}
