import { useCallback, useEffect, useState } from 'react';

/**
 * Прогрев: всё, куда ведёт одно касание, заранее лежит в памяти.
 * Экран при открытии берёт готовые данные синхронно — без спиннера и без запроса.
 */
const pending = new Map<string, Promise<unknown>>();
const ready = new Map<string, unknown>();

export function warm<T>(key: string, fn: () => Promise<T>): Promise<T> {
  if (ready.has(key)) return Promise.resolve(ready.get(key) as T);
  let p = pending.get(key) as Promise<T> | undefined;
  if (!p) {
    p = fn().then(
      (v) => { ready.set(key, v); pending.delete(key); return v; },
      (e) => { pending.delete(key); throw e; },
    );
    pending.set(key, p);
  }
  return p;
}

export function peek<T>(key: string): T | undefined {
  return ready.get(key) as T | undefined;
}

export function put<T>(key: string, v: T) {
  ready.set(key, v);
}

export function drop(prefix = '') {
  for (const k of [...ready.keys()]) if (k.startsWith(prefix)) ready.delete(k);
  for (const k of [...pending.keys()]) if (k.startsWith(prefix)) pending.delete(k);
}

/** Данные экрана: сразу из памяти, если прогреты; иначе грузим. */
export function useWarm<T>(key: string | null, fn: () => Promise<T>) {
  const [data, setData] = useState<T | undefined>(() => (key ? peek<T>(key) : undefined));
  const [failed, setFailed] = useState(false);
  const load = useCallback(() => {
    if (!key) return;
    setFailed(false);
    warm(key, fn).then(setData, () => setFailed(true));
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(load, [load]);
  const set = useCallback((v: T) => { if (key) put(key, v); setData(v); }, [key]);
  return { data, failed, reload: () => { if (key) drop(key); load(); }, set };
}

/** Выполнить в простое, не мешая анимации входа. */
export function idle(fn: () => void) {
  const w = window as unknown as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => void };
  if (w.requestIdleCallback) w.requestIdleCallback(fn, { timeout: 1500 });
  else setTimeout(fn, 400);
}
