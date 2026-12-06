import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { fileURLToPath } from 'node:url';

// демо — один файл внутри чужой страницы: значок и уведомления там не нужны
const noPwa = { name: 'no-pwa', transformIndexHtml: (html: string) => html.replace(/\s*<!-- pwa:[\s\S]*?<!-- \/pwa -->/, '') };

// npm run build:demo — один HTML-файл без сервера: всё считается в браузере (src/demo.ts)
export default defineConfig(({ mode }) => ({
  plugins: [react(), ...(mode === 'demo' ? [viteSingleFile(), noPwa] : [])],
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
