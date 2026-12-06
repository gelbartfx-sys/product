import { fileURLToPath } from 'node:url';
import path from 'node:path';

/** Пути к файлам — только для запуска в Node (локально или на своём сервере). */
export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
export const dbPath = process.env.DB_PATH ?? path.join(root, 'data', 'karta.db');
export const contentDir = process.env.CONTENT_DIR ?? path.join(root, 'content');
export const webDist = path.join(root, 'apps', 'web', 'dist');
export const migrationsDir = path.join(root, 'apps', 'server', 'migrations');
