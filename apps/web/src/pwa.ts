import { tg, DEMO, type HomeScreenStatus } from './tg';

/*
 * iki как приложение на экране: значок (manifest + service worker /sw.js), пуш-уведомления и метка на значке.
 * Работает в обычном браузере и в приложении со значка; внутри Telegram — свой значок (addToHomeScreen),
 * а напоминания приходят сообщениями бота.
 */

interface InstallPrompt extends Event { prompt(): Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }

let deferred: InstallPrompt | null = null;
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((f) => f());

/** Подписаться на изменения возможности установки (появилось окно установки, приложение установлено). */
export function onInstallChange(f: () => void) {
  listeners.add(f);
  return () => void listeners.delete(f);
}

const ua = navigator.userAgent;
export const isIOS = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isAndroid = /Android/.test(ua);
const isMacSafari = !isIOS && /Macintosh/.test(ua) && /Safari\//.test(ua) && !/Chrome|Chromium|Edg|Firefox/.test(ua);

/** Открыто со значка: отдельное окно без строки адреса. */
export function standalone() {
  return matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
}

/** Запуск: ловим окно установки Chrome/Edge и подключаем service worker. Не в Telegram и не в демо. */
export function initPwa() {
  if (tg || DEMO) return;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); // покажем свою кнопку «Установить» в нужный момент
    deferred = e as InstallPrompt;
    changed();
  });
  window.addEventListener('appinstalled', () => { deferred = null; changed(); });
  if ('serviceWorker' in navigator) {
    // после первого экрана: регистрация не должна отнимать время у загрузки
    addEventListener('load', () => void navigator.serviceWorker.register('/sw.js').catch(() => undefined));
  }
  clearBadge();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) clearBadge(); });
}

/** Открыли приложение — снимаем метку со значка и уже прочитанные напоминания. */
function clearBadge() {
  (navigator as { clearAppBadge?: () => Promise<void> }).clearAppBadge?.().catch(() => undefined);
  navigator.serviceWorker?.getRegistration().then((r) => r?.getNotifications({ tag: 'iki-remind' })).then((ns) => ns?.forEach((n) => n.close())).catch(() => undefined);
}

/**
 * Как поставить значок на этом устройстве:
 *   telegram — окно Telegram «Добавить на экран»; prompt — окно установки браузера (Chrome, Edge, Android);
 *   ios — Safari: «Поделиться» → «На экран „Домой“»; mac — Safari: «Файл» → «Добавить в Dock»;
 *   android / desktop — через меню браузера; installed — уже стоит; none — здесь нельзя (демо).
 */
export type InstallWay = 'telegram' | 'prompt' | 'ios' | 'mac' | 'android' | 'desktop' | 'installed' | 'none';

export async function installWay(): Promise<InstallWay> {
  if (DEMO) return 'none';
  if (tg) {
    const s = await homeScreenStatus();
    return s === 'added' ? 'installed' : s === 'unsupported' ? 'none' : 'telegram';
  }
  if (standalone()) return 'installed';
  if (deferred) return 'prompt';
  if (isIOS) return 'ios';
  if (isMacSafari) return 'mac';
  return isAndroid ? 'android' : 'desktop';
}

function homeScreenStatus(): Promise<HomeScreenStatus> {
  return new Promise((resolve) => {
    if (!tg?.checkHomeScreenStatus || !tg.isVersionAtLeast?.('8.0')) return resolve('unsupported');
    const t = setTimeout(() => resolve('unsupported'), 1500); // старый клиент Telegram может не ответить
    try {
      tg.checkHomeScreenStatus((s) => { clearTimeout(t); resolve(s); });
    } catch {
      clearTimeout(t);
      resolve('unsupported');
    }
  });
}

/** Значок через Telegram или окно установки браузера. true — человек согласился. */
export async function install(): Promise<boolean> {
  if (tg?.addToHomeScreen) {
    return new Promise((resolve) => {
      const done = () => { tg?.offEvent?.('homeScreenAdded', done); resolve(true); };
      tg!.onEvent?.('homeScreenAdded', done);
      tg!.addToHomeScreen!();
      setTimeout(() => { tg?.offEvent?.('homeScreenAdded', done); resolve(false); }, 60000);
    });
  }
  if (!deferred) return false;
  const p = deferred;
  deferred = null;
  await p.prompt();
  const { outcome } = await p.userChoice;
  changed();
  return outcome === 'accepted';
}

/* ---------- пуш-уведомления ---------- */

/**
 * unsupported — здесь нельзя (Telegram, старый браузер); ios-install — на iPhone уведомления только в приложении со значка;
 * denied — запрещены в настройках; off / on — выключены / включены на этом устройстве.
 */
export type PushState = 'unsupported' | 'ios-install' | 'denied' | 'off' | 'on';

const pushApi = () => !tg && !DEMO && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

export async function pushState(): Promise<PushState> {
  if (tg || DEMO) return 'unsupported';
  if (!pushApi()) return isIOS && !standalone() ? 'ios-install' : 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  const reg = await navigator.serviceWorker.getRegistration();
  return (await reg?.pushManager.getSubscription()) ? 'on' : 'off';
}

/** Регистрация service worker, готовая к подписке. Берём заранее: на iPhone подписка должна идти прямо из касания. */
export function swReady(): Promise<ServiceWorkerRegistration> | null {
  if (!pushApi()) return null;
  return navigator.serviceWorker.register('/sw.js').then(() => navigator.serviceWorker.ready);
}

function keyBytes(b64: string) {
  const bin = atob(b64.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (b64.length % 4)) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

/**
 * Включить уведомления: системное окно разрешения и подписка. Вызывать прямо в обработчике касания,
 * с уже готовой регистрацией (swReady) — иначе Safari на iPhone не покажет окно.
 */
export async function subscribe(reg: ServiceWorkerRegistration, key: string): Promise<PushSubscriptionJSON | null> {
  try {
    const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) });
    return sub.toJSON();
  } catch {
    return null; // отказ в окне разрешения или нет службы пушей
  }
}

export async function unsubscribe(): Promise<string | null> {
  const sub = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();
  if (!sub) return null;
  await sub.unsubscribe().catch(() => undefined);
  return sub.endpoint;
}

/** Подписка этого устройства, если уведомления уже разрешены и включены, — сервер обновит её у себя. */
export async function currentSubscription(): Promise<PushSubscriptionJSON | null> {
  if (!pushApi() || Notification.permission !== 'granted') return null;
  const sub = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();
  return sub ? sub.toJSON() : null;
}
