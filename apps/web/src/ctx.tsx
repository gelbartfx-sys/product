import { createContext, useContext } from 'react';
import type { JourneyAction, Stage } from '@karta/core';
import type { Product, State } from './api';
import type { Dict } from './i18n';

export type MenuSection = 'root' | 'account' | 'map' | 'goal' | 'history' | 'rhythm' | 'access' | 'notify' | 'install' | 'invite';

export interface AppCtx {
  state: State;
  t: Dict;
  setState: (s: State) => void;
  /** Действие на пути: сразу перерисовывает экран следующего шага. */
  act: (a: JourneyAction) => Promise<boolean>;
  buy: (product: Product) => Promise<boolean>;
  /** Открыть Ики; prefill — готовый вопрос в поле ввода (например, о задаче). */
  openCoach: (prefill?: string) => void;
  /** Открыть меню или его раздел. */
  openMenu: (section?: MenuSection) => void;
  /** Начать заново после удаления аккаунта. */
  restart: () => Promise<void>;
  /** Короткое сообщение внизу экрана. */
  notify: (text: string) => void;
  /** Задержать текущий экран, пока человек дочитывает (инсайт последнего теста). null — отпустить. */
  hold: (s: Stage | null) => void;
}

export const Ctx = createContext<AppCtx | null>(null);

export function useApp() {
  const c = useContext(Ctx);
  if (!c) throw new Error('no ctx');
  return c;
}

/** Прокрутка окна наверх: прокручивается не страница, а содержимое стеклянного окна. */
export function scrollTop() {
  document.getElementById('scroller')?.scrollTo({ top: 0 });
}
