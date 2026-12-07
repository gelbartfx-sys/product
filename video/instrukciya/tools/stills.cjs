// node stills.cjs out_dir t1 t2 ... — стоп-кадры для проверки
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.jpg': 'image/jpeg', '.png': 'image/png', '.woff2': 'font/woff2', '.woff': 'font/woff' };
function serve() { return new Promise((r) => { const s = http.createServer((q, a) => { const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0])); fs.readFile(f, (e, d) => { if (e) { a.writeHead(404); a.end(); return; } a.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); a.end(d); }); }); s.listen(0, () => r(s)); }); }
module.exports = { serve, ROOT };
if (require.main === module) (async () => {
  const [out, ...ts] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
  const srv = await serve(); const port = srv.address().port;
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto(`http://localhost:${port}/web/${process.env.VVER === '2' ? 'index2.html' : 'index.html'}${process.env.VLANG === 'en' ? '?lang=en' : ''}`); await p.evaluate(() => window.ready);
  for (const t of ts) { await p.evaluate((t) => window.seek(t), +t); await p.screenshot({ path: `${out}/t${(+t).toFixed(2).padStart(6, '0')}.jpg`, type: 'jpeg', quality: 85 }); }
  console.log('errors', JSON.stringify(errs));
  await b.close(); srv.close();
})();
