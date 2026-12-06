/*
 * Значки iki для экрана «Домой», рабочего стола, вкладки и строки уведомлений.
 * Рисунок — design.cjs (вариант задаётся VARIANT, по умолчанию c — монограмма ıkı с камнями вместо точек (выбор Кая 06.12)).
 * Запуск: node scripts/icons/build.cjs  (нужен playwright с Chromium — есть в облачной среде Claude).
 * Результат кладётся в apps/web/public/icons и коммитится: при сборке и выкладке ничего не рисуется.
 */
const path = require('node:path');
const { chromium } = require('playwright');
const { defs, variants } = require('./design.cjs');

const V = process.env.VARIANT || 'c';
const OUT = path.join(__dirname, '../../apps/web/public/icons');
const draw = variants[V];
if (!draw) throw new Error(`нет варианта ${V}`);

// rx — скругление: для «any» скруглённый квадрат с прозрачными углами; apple и maskable — во весь квадрат (маску кладёт система)
const ICONS = [
  { file: 'icon-512.png', size: 512, rx: 230 },
  { file: 'icon-192.png', size: 192, rx: 230 },
  { file: 'favicon-48.png', size: 48, rx: 230 },
  { file: 'maskable-512.png', size: 512, rx: 0 },
  { file: 'apple-touch-icon.png', size: 180, rx: 0 },
];
// значок в строке уведомлений Android: только белый силуэт камня на прозрачном
const BADGE = `<path d="M48 6 L76 48 L48 90 L20 48 Z" fill="#fff"/>`;

(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  const shot = async (file, size, svg, transparent) => {
    await p.setViewportSize({ width: size, height: size });
    await p.setContent(`<html><body style="margin:0;background:transparent">${svg}</body></html>`);
    await p.screenshot({ path: path.join(OUT, file), omitBackground: transparent, clip: { x: 0, y: 0, width: size, height: size } });
  };
  for (const i of ICONS) {
    await shot(i.file, i.size, `<svg viewBox="0 0 1024 1024" width="${i.size}" height="${i.size}" style="display:block">${defs}${draw(i.rx)}</svg>`, i.rx > 0);
  }
  await shot('badge-96.png', 96, `<svg viewBox="0 0 96 96" width="96" height="96" style="display:block">${BADGE}</svg>`, true);
  await b.close();
  console.log(`значки (${V}) → ${OUT}`);
})();
