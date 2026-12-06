/*
 * Рисунок значка iki (SVG 1024×1024). Варианты:
 *   a — светящийся огранённый изумруд на тёмном стекле: тот же знак, что у Ики в приложении;
 *   b — светлый камень на изумрудном фоне с орбитой — путь к цели;
 *   c — надпись ıkı, над буквами вместо точек — камни.
 * Камень повторяет грани знака из apps/web/src/buddy.tsx.
 */
const defs = `
<defs>
  <radialGradient id="bg" cx="50%" cy="38%" r="75%">
    <stop offset="0" stop-color="#1c2a26"/><stop offset=".55" stop-color="#141216"/><stop offset="1" stop-color="#0c0b0e"/>
  </radialGradient>
  <linearGradient id="rim" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".14"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
  <radialGradient id="glow" cx="50%" cy="50%" r="50%">
    <stop offset="0" stop-color="#3ef0a0" stop-opacity=".55"/><stop offset=".45" stop-color="#3ef0a0" stop-opacity=".16"/><stop offset="1" stop-color="#3ef0a0" stop-opacity="0"/>
  </radialGradient>
  <linearGradient id="tl" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f4fffa"/><stop offset="1" stop-color="#7af6c4"/></linearGradient>
  <linearGradient id="tr" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a6f9d6"/><stop offset="1" stop-color="#22cf88"/></linearGradient>
  <linearGradient id="bl" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3fe9a0"/><stop offset="1" stop-color="#0fa874"/></linearGradient>
  <linearGradient id="br" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#16b77f"/><stop offset="1" stop-color="#056b4b"/></linearGradient>
  <radialGradient id="hi"><stop offset="0" stop-color="#fff" stop-opacity=".9"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
  <linearGradient id="em" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#43f2a8"/><stop offset=".5" stop-color="#12a876"/><stop offset="1" stop-color="#05573f"/></linearGradient>
  <radialGradient id="emhi" cx="30%" cy="22%" r="60%"><stop offset="0" stop-color="#fff" stop-opacity=".35"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
  <filter id="blur" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="28"/></filter>
</defs>`;

const poly = (...pts) => 'M' + pts.map((q) => q.join(' ')).join(' L') + ' Z';
const corners = (cx, cy, h, w) => ({ T: [cx, cy - h], R: [cx + w, cy], B: [cx, cy + h], L: [cx - w, cy], C: [cx, cy - h * 0.05] });

/** Изумруд с сиянием: центр (cx, cy), полувысота h, полуширина w. */
function gem(cx, cy, h, w) {
  const { T, R, B, L, C } = corners(cx, cy, h, w);
  return `
  <ellipse cx="${cx}" cy="${cy}" rx="${w * 2.3}" ry="${h * 1.5}" fill="url(#glow)"/>
  <path d="${poly(T, R, B, L)}" fill="#2fd892" stroke="#2fd892" stroke-width="${w * 0.08}" stroke-linejoin="round"/>
  <path d="${poly(T, L, C)}" fill="url(#tl)"/>
  <path d="${poly(T, R, C)}" fill="url(#tr)"/>
  <path d="${poly(L, B, C)}" fill="url(#bl)"/>
  <path d="${poly(R, B, C)}" fill="url(#br)"/>
  <path d="M${T.join(' ')} L${C.join(' ')} L${B.join(' ')} M${L.join(' ')} L${C.join(' ')} L${R.join(' ')}" stroke="#fff" stroke-width="${w * 0.018}" opacity=".45" fill="none"/>
  <path d="${poly(T, R, B, L)}" fill="none" stroke="#effff8" stroke-width="${w * 0.03}" stroke-linejoin="round" opacity=".6"/>
  <ellipse cx="${cx - w * 0.33}" cy="${cy - h * 0.42}" rx="${w * 0.2}" ry="${h * 0.2}" fill="url(#hi)" transform="rotate(32 ${cx - w * 0.33} ${cy - h * 0.42})" opacity=".85"/>`;
}

/** Светлый стеклянный камень — для цветного фона. */
function glassGem(cx, cy, h, w) {
  const { T, R, B, L, C } = corners(cx, cy, h, w);
  return `
  <path d="${poly(T, R, B, L)}" fill="#04382a" opacity=".35" transform="translate(0 ${h * 0.12})" filter="url(#blur)"/>
  <path d="${poly(T, L, C)}" fill="#ffffff"/>
  <path d="${poly(T, R, C)}" fill="#dcfff0"/>
  <path d="${poly(L, B, C)}" fill="#b4f7da"/>
  <path d="${poly(R, B, C)}" fill="#7fe9bd"/>
  <path d="${poly(T, R, B, L)}" fill="none" stroke="#fff" stroke-width="${w * 0.03}" stroke-linejoin="round" opacity=".9"/>`;
}

const spark = (x, y, r) => `<path d="M${x} ${y - r} Q${x} ${y} ${x + r} ${y} Q${x} ${y} ${x} ${y + r} Q${x} ${y} ${x - r} ${y} Q${x} ${y} ${x} ${y - r} Z" fill="#eafff5"/>`;
const dark = (rx) => `<rect width="1024" height="1024" rx="${rx}" fill="url(#bg)"/><rect width="1024" height="1024" rx="${rx}" fill="url(#rim)"/>`;
// орбита: задняя половина за камнем, передняя — поверх
const orbit = (part) => `<path d="${part === 'back' ? 'M152 530 A360 128 0 0 1 872 530' : 'M872 530 A360 128 0 0 1 152 530'}" fill="none" stroke="#eafff5"
  stroke-width="16" stroke-linecap="round" opacity="${part === 'back' ? 0.35 : 0.8}" transform="rotate(-24 512 530)"/>`;

// все варианты держат рисунок в центральном круге 80 % — безопасная зона маски Android
const variants = {
  a: (rx) => `${dark(rx)}${gem(512, 520, 350, 232)}${spark(770, 290, 38)}${spark(270, 740, 22)}`,
  b: (rx) => `<rect width="1024" height="1024" rx="${rx}" fill="url(#em)"/><rect width="1024" height="1024" rx="${rx}" fill="url(#emhi)"/>
    ${orbit('back')}${glassGem(512, 512, 300, 200)}${orbit('front')}<circle cx="300" cy="700" r="28" fill="#fff"/>`,
  c: (rx) => `${dark(rx)}<text x="512" y="760" text-anchor="middle" font-family="Inter,'DejaVu Sans',sans-serif" font-weight="800" font-size="430"
    letter-spacing="-8" fill="#f2fff9">ıkı</text>${gem(350, 400, 78, 52)}${gem(683, 400, 78, 52)}`,
};

module.exports = { defs, variants };
