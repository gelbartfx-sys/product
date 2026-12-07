// node render.cjs <scene ids через запятую> — по файлу на сцену, 30 к/с, JPEG q92 → x264
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs'), path = require('path');
const { serve, ROOT } = require('./stills.cjs');
const LG = process.env.VLANG === 'en' ? 'en' : 'ru';
const V2 = process.env.VVER === '2';
const TL = require(`../timeline${V2 ? '2' : ''}${LG === 'en' ? '-en' : ''}.json`);
const OUT = (V2 ? 'out2' : 'out') + (LG === 'en' ? '-en' : '');
const FPS = 30;
(async () => {
  const ids = process.argv[2].split(',').map(Number);
  const srv = await serve(); const port = srv.address().port;
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  p.on('pageerror', (e) => console.error('pageerror', e.message));
  await p.goto(`http://localhost:${port}/web/${process.env.VVER === '2' ? 'index2.html' : 'index.html'}?lang=${LG}`); await p.evaluate(() => window.ready);
  fs.mkdirSync(path.join(ROOT, OUT + '/scenes'), { recursive: true });
  for (const id of ids) {
    const s = TL.scenes[id - 1];
    const f0 = Math.round(s.start * FPS), f1 = Math.round(s.end * FPS);
    const tmp = path.join(ROOT, `${OUT}/scenes/s${String(id).padStart(2, '0')}.part.mp4`), fin = tmp.replace('.part', '');
    const ff = spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p', '-r', String(FPS), tmp]);
    const done = new Promise((r) => ff.on('close', r));
    const t0 = Date.now();
    for (let f = f0; f < f1; f++) {
      await p.evaluate((t) => window.seek(t), f / FPS);
      const buf = await p.screenshot({ type: 'jpeg', quality: 92 });
      if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r));
    }
    ff.stdin.end(); const code = await done;
    if (code === 0) fs.renameSync(tmp, fin);
    console.log(`scene ${id}: ${f1 - f0} frames, ${((Date.now() - t0) / 1000).toFixed(0)}s, exit ${code}`);
  }
  const sfx = await p.evaluate(() => window.SFX);
  fs.writeFileSync(path.join(ROOT, OUT + '/sfx.json'), JSON.stringify(sfx));
  const marks = await p.evaluate(() => window.MARKS || null);
  fs.writeFileSync(path.join(ROOT, OUT + '/events.json'), JSON.stringify({ sfx, marks }));
  await b.close(); srv.close();
})();
