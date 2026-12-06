import { createContext, useContext } from 'react';
import type { State } from './api';
import type { Dict } from './i18n';

export type Tab = 'matrix' | 'ikigai' | 'map' | 'today';

export interface AppCtx {
  state: State;
  t: Dict;
  refresh: () => Promise<State>;
  setState: (s: State) => void;
  buy: (product: 'ikigai' | 'map') => Promise<boolean>;
  go: (tab: Tab) => void;
}

export const Ctx = createContext<AppCtx | null>(null);

export function useApp() {
  const c = useContext(Ctx);
  if (!c) throw new Error('no ctx');
  return c;
}
