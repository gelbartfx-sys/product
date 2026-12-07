/**
 * Тонкая обёртка над Telegram WebApp SDK.
 * Мост собран в бандл из @twa-dev/sdk (копия официального скрипта), а не грузится с telegram.org:
 * так первый экран не ждёт чужой адрес (в Небулах это было 95 % загрузки).
 */
import WebApp from '@twa-dev/sdk';

/** Демо-сборка для ссылки: без сервера и без Telegram. */
export const DEMO = import.meta.env.MODE === 'demo';
export type HomeScreenStatus = 'unsupported' | 'unknown' | 'added' | 'missed';
interface TgWebApp {
  initData: string;
  initDataUnsafe: { user?: { language_code?: string; first_name?: string; photo_url?: string; is_premium?: boolean }; start_param?: string };
  // сторис из мини-приложения (Bot API 7.8): ссылка-виджет — только у Premium, подпись до 200 знаков
  shareToStory?: (mediaUrl: string, params?: { text?: string; widget_link?: { url: string; name?: string } }) => void;
  platform?: string;
  isVersionAtLeast?: (v: string) => boolean;
  openLink?: (url: string, opts?: { try_instant_view?: boolean }) => void;
  // значок на экране «Домой» (Bot API 8.0): Telegram сам показывает окно добавления
  addToHomeScreen?: () => void;
  checkHomeScreenStatus?: (cb: (status: HomeScreenStatus) => void) => void;
  onEvent?: (e: string, cb: (...a: unknown[]) => void) => void;
  offEvent?: (e: string, cb: (...a: unknown[]) => void) => void;
  setHeaderColor?: (c: string) => void;
  setBackgroundColor?: (c: string) => void;
  setBottomBarColor?: (c: string) => void;
  colorScheme: 'light' | 'dark';
  ready(): void;
  expand(): void;
  openInvoice(url: string, cb: (status: 'paid' | 'cancelled' | 'failed' | 'pending') => void): void;
  openTelegramLink(url: string): void;
  requestContact?: (cb: (shared: boolean) => void) => void;
  HapticFeedback?: { impactOccurred(s: 'light' | 'medium'): void; notificationOccurred(t: 'success' | 'error'): void };
  BackButton?: { show(): void; hide(): void; onClick(cb: () => void): void; offClick(cb: () => void): void };
  disableVerticalSwipes?: () => void;
}

declare global {
  interface Window {
    Telegram?: { WebApp?: TgWebApp };
  }
}

// важно взять сам объект из пакета: у @twa-dev/sdk пометка sideEffects, и пустой `import '@twa-dev/sdk'`
// сборщик выбрасывает — тогда в Telegram нет моста, initData пустой и приложение просит войти
const bridge = (WebApp as unknown as TgWebApp | undefined) ?? window.Telegram?.WebApp;
export const tg: TgWebApp | undefined = bridge?.initData ? bridge : undefined;

export function initTelegram() {
  if (!tg) return;
  tg.ready();
  tg.expand();
  tg.disableVerticalSwipes?.();
  // приложение всегда в тёмном стекле — красим рамку Telegram в тон
  tg.setHeaderColor?.('#141216');
  tg.setBackgroundColor?.('#141216');
  tg.setBottomBarColor?.('#141216');
}

export function haptic(kind: 'light' | 'success' | 'error' = 'light') {
  const h = tg?.HapticFeedback;
  if (!h) return;
  if (kind === 'light') h.impactOccurred('light');
  else h.notificationOccurred(kind);
}

export function openInvoice(link: string): Promise<'paid' | 'cancelled' | 'failed' | 'pending'> {
  return new Promise((resolve) => {
    if (!tg) return resolve('failed');
    tg.openInvoice(link, resolve);
  });
}

/** Поделиться номером из Telegram: человек подтверждает в окне Telegram, номер приходит боту. */
export function requestContact(): Promise<boolean> {
  return new Promise((resolve) => {
    if (!tg?.requestContact) return resolve(false);
    tg.requestContact(resolve);
  });
}

/** Поделиться ссылкой: в Telegram — выбор чата, в браузере — системное «Поделиться», иначе окно Telegram. */
export async function shareLink(link: string, text: string) {
  const url = `https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(text)}`;
  if (tg) return tg.openTelegramLink(url);
  if (navigator.share) { try { await navigator.share({ text, url: link }); return; } catch { /* закрыли окно — ничего */ return; } }
  window.open(url, '_blank', 'noopener');
}
