import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { fileURLToPath } from 'node:url';

// npm run build:demo — один HTML-файл без сервера: всё считается в браузере (src/demo.ts)
export default defineConfig(({ mode }) => ({
  plugins: [react(), ...(mode === 'demo' ? [viteSingleFile()] : [])],
  envDir: '../..',
  resolve: mode === 'demo'
    ? { alias: { '@twa-dev/sdk': fileURLToPath(new URL('./src/twa-stub.ts', import.meta.url)) } }
    : undefined,
  build: mode === 'demo' ? { outDir: 'dist-demo' } : undefined,
  server: {
    port: 5173,
    // в разработке запросы /api уходят на локальный сервер
    proxy: { '/api': 'http://localhost:8787' },
  },
}));
