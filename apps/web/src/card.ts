/**
 * Карточка сильной стороны для сторис и чатов: рисуется на холсте в размере сторис (1080×1920),
 * без внешних шрифтов и картинок — только системный гротеск и фирменный кристалл.
 */
export interface CardText { kicker: string; title: string; text: string; cta: string; foot: string }

const W = 1080, H = 1920;
const FONT = '-apple-system, "SF Pro Display", "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';

/** Перенос по словам в ширину, не больше maxLines строк; лишнее — с многоточием. */
function wrap(ctx: CanvasRenderingContext2D, text: string, width: number, maxLines: number) {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(next).width <= width || !cur) cur = next;
    else { lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    let last = kept[maxLines - 1];
    while (last && ctx.measureText(`${last}…`).width > width) last = last.replace(/\s*\S+$/, '');
    kept[maxLines - 1] = `${last}…`;
    return kept;
  }
  return lines;
}

function gem(ctx: CanvasRenderingContext2D, cx: number, cy: number, h: number) {
  const w = h * 0.62;
  const glow = ctx.createRadialGradient(cx, cy, 10, cx, cy, h);
  glow.addColorStop(0, 'rgba(62, 240, 160, .35)');
  glow.addColorStop(1, 'rgba(62, 240, 160, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(cx - h, cy - h, h * 2, h * 2);
  const g = ctx.createLinearGradient(cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2);
  g.addColorStop(0, '#8ff7c8');
  g.addColorStop(0.5, '#2fd88f');
  g.addColorStop(1, '#0f9e66');
  ctx.beginPath();
  ctx.moveTo(cx, cy - h / 2);
  ctx.lineTo(cx + w / 2, cy);
  ctx.lineTo(cx, cy + h / 2);
  ctx.lineTo(cx - w / 2, cy);
  ctx.closePath();
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = 'rgba(200, 255, 230, .9)';
  ctx.stroke();
  // грани
  ctx.beginPath();
  ctx.moveTo(cx - w / 2, cy); ctx.lineTo(cx + w / 2, cy);
  ctx.moveTo(cx, cy - h / 2); ctx.lineTo(cx, cy + h / 2);
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(255, 255, 255, .45)';
  ctx.stroke();
}

export async function drawCard(t: CardText): Promise<Blob> {
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d')!;
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#1f3329');
  bg.addColorStop(0.55, '#171a19');
  bg.addColorStop(1, '#141216');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  gem(ctx, W / 2, 470, 300);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#3ef0a0';
  ctx.font = `700 40px ${FONT}`;
  ctx.fillText(t.kicker.toUpperCase().split('').join(' '), W / 2, 780);

  ctx.fillStyle = '#ffffff';
  ctx.font = `800 120px ${FONT}`;
  let y = 920;
  for (const line of wrap(ctx, t.title, 940, 3)) { ctx.fillText(line, W / 2, y); y += 132; }

  ctx.fillStyle = 'rgba(255, 255, 255, .78)';
  ctx.font = `400 50px ${FONT}`;
  y += 24;
  for (const line of wrap(ctx, t.text, 900, 4)) { ctx.fillText(line, W / 2, y); y += 68; }

  // приглашение внизу — выше панели ответа, которую Telegram кладёт поверх низа сторис
  const bx = 90, bw = W - 180, bh = 150, by = 1440;
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(bx, by, bw, bh, 75);
  else ctx.rect(bx, by, bw, bh);
  ctx.fillStyle = '#3ef0a0';
  ctx.fill();
  ctx.fillStyle = '#03251a';
  let size = 52;
  do { ctx.font = `700 ${size}px ${FONT}`; size -= 2; } while (ctx.measureText(t.cta).width > bw - 80 && size > 30);
  ctx.fillText(t.cta, W / 2, by + bh / 2 + size / 3);

  ctx.fillStyle = 'rgba(255, 255, 255, .6)';
  ctx.font = `500 40px ${FONT}`;
  ctx.fillText(t.foot, W / 2, 1670);

  // JPEG: градиент в PNG весит ~700 КБ, в JPEG — в разы меньше; сторис Telegram принимает оба
  return new Promise((resolve, reject) => cv.toBlob((b) => (b ? resolve(b) : reject(new Error('card_failed'))), 'image/jpeg', 0.9));
}
