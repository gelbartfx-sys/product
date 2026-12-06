import type { Sql } from './db.js';

/** Минимум из типов Cloudflare D1, который нам нужен — без отдельной зависимости. */
export interface D1Like {
  prepare(q: string): {
    bind(...v: unknown[]): {
      first<T>(): Promise<T | null>;
      all<T>(): Promise<{ results: T[] }>;
      run(): Promise<unknown>;
    };
  };
}

const val = (p: unknown[]) => p.map((v) => (v === undefined ? null : typeof v === 'boolean' ? Number(v) : v));

/** База в Cloudflare Workers. Схему накатывает `wrangler d1 migrations apply`. */
export function d1(db: D1Like): Sql {
  return {
    async first<T>(q: string, ...p: unknown[]) {
      return (await db.prepare(q).bind(...val(p)).first<T>()) ?? undefined;
    },
    async all<T>(q: string, ...p: unknown[]) {
      return (await db.prepare(q).bind(...val(p)).all<T>()).results;
    },
    async run(q: string, ...p: unknown[]) {
      await db.prepare(q).bind(...val(p)).run();
    },
  };
}
