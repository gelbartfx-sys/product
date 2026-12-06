/** Тонкая обёртка над Telegram WebApp SDK (скрипт подключён в index.html). */
interface TgWebApp {
  initData: string;
  initDataUnsafe: { user?: { language_code?: string }; start_param?: string };
  colorScheme: 'light' | 'dark';
  ready(): void;
  expand(): void;
  openInvoice(url: string, cb: (status: 'paid' | 'cancelled' | 'failed' | 'pending') => void): void;
  openTelegramLink(url: string): void;
  HapticFeedback?: { impactOccurred(s: 'light' | 'medium'): void; notificationOccurred(t: 'success' | 'error'): void };
  BackButton?: { show(): void; hide(): void; onClick(cb: () => void): void; offClick(cb: () => void): void };
  disableVerticalSwipes?: () => void;
}

declare global {
  interface Window {
    Telegram?: { WebApp?: TgWebApp };
  }
}

export const tg: TgWebApp | undefined = window.Telegram?.WebApp?.initData ? window.Telegram.WebApp : undefined;

export function initTelegram() {
  if (!tg) return;
  tg.ready();
  tg.expand();
  tg.disableVerticalSwipes?.();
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

export function share(text: string) {
  const bot = import.meta.env.VITE_BOT_LINK as string | undefined;
  if (!bot) return;
  const url = `https://t.me/share/url?url=${encodeURIComponent(bot + '?start=src_share')}&text=${encodeURIComponent(text)}`;
  if (tg) tg.openTelegramLink(url);
  else window.open(url, '_blank');
}
