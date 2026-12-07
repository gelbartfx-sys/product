// Обучающий ролик iki, версия 2. Каждый кадр — функция времени seek(t).
// Правила чистоты кадра: в каждый момент один читаемый текст (субтитр ИЛИ большой текст),
// плашки не залезают на телефон и друг на друга, старый текст уходит раньше, чем входит новый.
'use strict';
const LANG = new URLSearchParams(location.search).get('lang') === 'en' ? 'en' : 'ru';
const T = (ru, en) => (LANG === 'en' ? en : ru);
const SHOT = (n) => (LANG === 'en' ? 'shots2-en/' : 'shots2/') + n + '.jpg';
const TL = window.TL;
const L = (n) => TL.lines[n].t;
const LE = (n) => TL.lines[n].t + TL.lines[n].d;
const CS = (n, i) => TL.lines[n].chunks[Math.min(i, TL.lines[n].chunks.length - 1)].s;
const CE = (n, i) => TL.lines[n].chunks[Math.min(i, TL.lines[n].chunks.length - 1)].e;
const SC = (k) => TL.scenes[k - 1];
const $ = (s) => document.querySelector(s);

// ── кривые ──
function bez(x1, y1, x2, y2) {
  return (x) => {
    if (x <= 0) return 0; if (x >= 1) return 1;
    let t = x;
    for (let i = 0; i < 10; i++) {
      const cx = 3 * x1 * t * (1 - t) ** 2 + 3 * x2 * t * t * (1 - t) + t ** 3 - x;
      const d = 3 * x1 * (1 - t) ** 2 + 6 * (x2 - x1) * t * (1 - t) + 3 * (1 - x2) * t * t;
      if (Math.abs(d) < 1e-6) break;
      t = Math.min(1, Math.max(0, t - cx / d));
    }
    return 3 * y1 * t * (1 - t) ** 2 + 3 * y2 * t * t * (1 - t) + t ** 3;
  };
}
const E = bez(0.32, 0.72, 0, 1);
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const seg = (t, a, b) => clamp((t - a) / (b - a));
const lerp = (a, b, p) => a + (b - a) * p;
const sp = (x, w = 16) => (x <= 0 ? 0 : 1 - (1 + w * x) * Math.exp(-w * x));
const press = (t, c) => (t >= c && t < c + 0.14 ? 1 - 0.07 * Math.sin(Math.PI * (t - c) / 0.14) : 1);
function hash(n) { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
// окно видимости: вход [a, a+i], выход [b-o, b]
const win = (t, a, b, i = 0.2, o = 0.15) => (t < a || t >= b ? 0 : E(seg(t, a, a + i)) * (1 - seg(t, b - o, b)));

// ── видимость ──
const ALL = [];
function reg(e) { ALL.push(e); return e; }
function show(e, o = 1) { e._v = true; e.style.opacity = o; return e; }
function el(tag, cls, parent, html, register = true) {
  const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html;
  (parent || $('#extras')).appendChild(e); return register ? reg(e) : e;
}
function tf(e, x, y, extra = '') { e.style.transform = `translate3d(${x}px,${y}px,0) ${extra}`; }

// ── таблицы событий ──
const SFX = [];
const sfx = (t, type, gain = 1, pan = 0) => SFX.push({ t: +t.toFixed(3), type, gain, pan });
const PH = [];
const P0 = { x: 540, y: 890, rx: 3, ry: 0, rz: 0, s: 0.92, o: 0, r: 84 };
function pk(t, o, k = 'e') { const prev = PH.length ? PH[PH.length - 1][1] : P0; PH.push([t, { ...prev, ...o }, k]); }
const CENTER = { x: 540, y: 890, s: 0.92, rx: 3, rz: 0, o: 1, r: 84 };
const LEFT = { x: 320, y: 890, s: 0.8, rx: 3, rz: 0, o: 1, r: 84 };
const SCR = []; const scr = (t, img, tr = 'cut') => SCR.push([t, img, tr]);
const CUR = []; const CLICKS = []; const CURVIS = [];
const cur = (t, x, y) => CUR.push([t, x, y]);
function click(t) { CLICKS.push(t); sfx(t, 'click'); }
const HL = []; const hl = (t0, t1, x, y, w, h, snd = true) => { HL.push({ t0, t1, x, y, w, h }); if (snd) sfx(t0, 'tick', 0.6); };
const PILL = []; const pill = (t0, t1, text) => PILL.push({ t0, t1, text });
const TYPE = new Set([1, 2, 9, 15]);   // сцены с большим текстом: субтитров в них нет

// координаты касаний на снимках 390×664, измерены линейкой на самих снимках
const CO = T({
  home: 562, steps: [[271, 86], [366, 86], [461, 85]], stepsBtn: 585, intro: 426, occ: [299, 42], time: [324, 42], q: [474, 528],
  goal: [524, 131], how: [91, 386], tog: [314, 354], card: [73, 128], mood: [242, 393], load: [194, 491], week: [194, 551],
  send: [345, 574], pay: [[123, 99], [232, 119]], insight: 434,
}, {
  home: 586, steps: [[260, 65], [335, 84], [429, 83]], stepsBtn: 552, intro: 406, occ: [316, 42], time: [341, 42], q: [452, 508],
  goal: [460, 172], how: [90, 366], tog: [314, 333], card: [73, 108], mood: [243, 349], load: [195, 448], week: [195, 508],
  send: [345, 576], pay: [[131, 97], [240, 111]], insight: 435,
});

// ── сценарий ──
const S = TL.scenes;
for (const k of [2, 4, 5, 6, 7, 8, 9, 11, 12, 13, 14, 15]) sfx(S[k - 1].start - 0.05, 'whoosh', 0.9, k % 2 ? 0.6 : -0.6);

// 1. Боль: циферблат тикает, большой текст
const S1 = SC(1);
for (let t = 0.2; t < SC(2).start; t += 0.5) sfx(t, 'clock', 0.5);
pk(0, { ...CENTER, o: 0, s: 0.05 }, 'c');

// 2. «Вот так выглядит ответ»: текст сжимается в точку
const DROP = SC(3).start;
sfx(DROP - 1.6, 'riser', 1); sfx(DROP - 0.6, 'revcym', 0.9); sfx(DROP, 'drop', 1);

// 3. Карта и почему ей верить: точка раскрывается в телефон, справа три сильные стороны
pk(DROP, { ...CENTER, s: 0.05, o: 1, r: 400 }, 'c');
pk(DROP + 0.55, { ...CENTER, r: 84 }, 'e');
const P3 = CS('03', 1) - 0.1;
pk(P3, { ...CENTER }, 'l');
pk(P3 + 0.6, { ...LEFT, ry: 16 }, 'e');
pk(SC(3).end, { ry: 10 }, 'l');
scr(DROP, 'map');
pill(DROP + 0.3, SC(3).end, T('КАРТА СИЛЬНЫХ СТОРОН', 'MAP OF STRENGTHS'));
[0, 1, 2].forEach((i) => sfx(P3 + 0.5 + i * 0.22, 'pop', 0.8, 0.5));

// 4. Петля: путь из шести точек
pk(SC(4).start, { o: 0, y: 1600 }, 'c');
const D1 = CS('04', 0) + 0.1, D2 = CS('04', 1), D3 = CS('04', 2);
pill(SC(4).start + 0.1, SC(4).end, T('ЗА ОДНУ МИНУТУ', 'IN ONE MINUTE'));
const NODES = [600, 730, 860, 1010, 1130, 1250];
NODES.forEach((y, i) => sfx(i < 3 ? lerp(D1, D2, i / 2) + 0.15 : lerp(D2, D3, (i - 3) / 2) + 0.15, i === 2 ? 'pop' : 'tick', 0.7));

// 5. Открыть iki: главный экран → «Три шага»
pk(SC(5).start, { ...CENTER, y: 1500, rx: 40, ry: 0, o: 0 }, 'c');
pk(SC(5).start + 0.7, { ...CENTER, ry: -6 }, 'e');
pk(SC(5).end, { ry: 6 }, 'l');
const T5 = CS('05', 0) + 0.95;
scr(SC(5).start, 'home'); scr(T5 + 0.12, 'steps', 'push'); sfx(T5 + 0.12, 'swish', 0.5);
CURVIS.push([SC(5).start + 0.75, T5 + 0.45]);
cur(SC(5).start + 0.75, 300, 470); cur(T5, 195, CO.home); click(T5);
CO.steps.forEach(([y, h], i) => hl(CS('05', 2) + i * 0.32, SC(5).end - 0.05, 14, y, 362, h));
pill(SC(5).start + 0.1, SC(5).end, T('iki · В ТЕЛЕГРАМЕ', 'iki · IN TELEGRAM'));

// 6. Профиль
const T6a = SC(6).start + 0.35, T6b = CS('06', 1) + 0.15, T6c = CS('06', 2) + 0.55;
pk(SC(6).start, { ...CENTER, ry: 6 }, 'c'); pk(SC(6).end, { ry: -6 }, 'l');
scr(SC(6).start, 'steps'); scr(T6a + 0.12, 'occ', 'push'); scr(T6b + 0.45, 'time', 'push');
sfx(T6a + 0.12, 'swish', 0.5); sfx(T6b + 0.45, 'swish', 0.5);
CURVIS.push([SC(6).start + 0.05, SC(6).end]);
cur(SC(6).start + 0.05, 260, 640); cur(T6a, 195, CO.stepsBtn); click(T6a);
cur(T6b, 195, CO.occ[0] + 21); click(T6b); hl(T6b, T6b + 0.45, 14, CO.occ[0], 362, CO.occ[1], false);
cur(T6c, 195, CO.time[0] + 21); click(T6c); hl(T6c, SC(6).end, 14, CO.time[0], 362, CO.time[1], false);
pill(SC(6).start + 0.1, SC(6).end, T('ШАГ 1 ИЗ 3 · ПРОФИЛЬ', 'STEP 1 OF 3 · PROFILE'));

// 7. Тесты и инсайт после блока (камера наезжает на вывод)
const T7a = CS('07', 0) + 0.45, T7b = CS('07', 1) - 0.05, T7c = T7b + 0.5, T7f = T7c + 0.6, INS = Math.max(CS('07', 2) - 0.15, T7f + 0.5);
pk(SC(7).start, { ...CENTER, ry: -6 }, 'c'); pk(INS + 0.2, { ry: 2 }, 'l');
const zs = 1.12, zy = 850 - (CO.insight * 600 / 390 - 511) * zs;
pk(INS + 1.0, { ...CENTER, s: zs, y: zy, ry: 0, rx: 0 }, 'e');
pk(SC(7).end, { s: zs + 0.02 }, 'l');
scr(SC(7).start, 'intro'); scr(T7a + 0.12, 'q1', 'push');
scr(T7f, 'q2', 'up'); scr(T7f + 0.22, 'q3', 'up'); scr(INS, 'insight', 'up');
sfx(T7a + 0.12, 'swish', 0.5); sfx(T7f, 'tick', 0.4); sfx(T7f + 0.22, 'tick', 0.4); sfx(INS + 0.1, 'ding', 1);
CURVIS.push([SC(7).start + 0.1, T7f - 0.05]);
cur(SC(7).start + 0.1, 260, 620); cur(T7a, 195, CO.intro); click(T7a);
cur(T7b, 195, CO.q[0]); click(T7b); hl(T7b, T7f, 14, CO.q[0] - 22, 362, 44, false);
cur(T7c, 195, CO.q[1]); click(T7c); hl(T7c, T7f, 14, CO.q[1] - 22, 362, 44, false);
pill(SC(7).start + 0.1, INS + 0.4, T('ШАГ 2 ИЗ 3 · ТЕСТЫ', 'STEP 2 OF 3 · TESTS'));

// 8. Карта — бесплатно
const B8 = SC(8).start, M8 = L('08') + 0.25, D8 = CE('08', 1) - 0.5, F8 = CS('08', 2);
pk(B8, { ...CENTER, ry: 6 }, 'c'); pk(SC(8).end, { ry: -4 }, 'l');
scr(B8, 'build'); scr(M8, 'map', 'up'); scr(D8, 'direction', 'up');
sfx(M8, 'shimmer', 0.9); sfx(D8, 'swish', 0.5); sfx(F8, 'stamp', 1);
pill(B8 + 0.1, F8, T('ШАГ 3 ИЗ 3 · КАРТА', 'STEP 3 OF 3 · MAP'));
pill(F8, SC(8).end, T('КАРТА · БЕСПЛАТНО', 'MAP · FREE'));

// 9. Брейк: «главное — путь»
pk(SC(9).start, { o: 0 }, 'c');
sfx(SC(9).start, 'break', 1);
const DROP2 = SC(10).start;
sfx(DROP2 - 1.3, 'riser', 0.9); sfx(DROP2 - 0.5, 'revcym', 0.8); sfx(DROP2, 'drop', 0.9);

// 10. Цель на 4 недели
const T10 = CS('10', 1) + 0.15;
pk(DROP2, { ...CENTER, x: 1300, ry: -30, o: 1 }, 'c'); pk(DROP2 + 0.6, { ...CENTER, ry: -4 }, 'e'); pk(SC(10).end, { ry: 6 }, 'l');
scr(DROP2, 'goals'); scr(T10 + 0.45, 'plan', 'push'); sfx(T10 + 0.45, 'swish', 0.5);
CURVIS.push([DROP2 + 0.6, T10 + 0.6]);
cur(DROP2 + 0.6, 260, 420); cur(T10, 195, CO.goal[0] + CO.goal[1] / 2); click(T10); hl(T10, T10 + 0.45, 14, CO.goal[0], 362, CO.goal[1], false);
pill(DROP2 + 0.2, SC(10).end, T('ЦЕЛЬ · 4 НЕДЕЛИ', 'GOAL · 4 WEEKS'));

// 11. Каждый день: подсказка, отметка, видно пройденный путь
const H11 = CS('11', 1) + 0.15, B11 = CS('11', 2) - 0.3, G11 = CS('11', 2) + 0.3, M11 = G11 + 1.15;
pk(SC(11).start, { ...CENTER, ry: 6 }, 'c'); pk(SC(11).end, { ry: -6 }, 'l');
scr(SC(11).start, 'track'); scr(H11 + 0.12, 'task', 'push'); scr(B11, 'track', 'back'); scr(G11 + 0.12, 'checked'); scr(M11, 'mid', 'up');
sfx(H11 + 0.12, 'swish', 0.5); sfx(B11, 'swish', 0.5); sfx(G11 + 0.15, 'pop', 1); sfx(M11, 'count', 0.9);
CURVIS.push([SC(11).start + 0.2, G11 + 0.5]);
cur(SC(11).start + 0.2, 260, 600); cur(H11, CO.how[0], CO.how[1]); click(H11);
cur(B11 + 0.1, 260, 520); cur(G11, CO.tog[0], CO.tog[1]); click(G11);
hl(M11 + 0.25, SC(11).end, 8, CO.card[0], 374, CO.card[1]);
pill(SC(11).start + 0.1, SC(11).end, T('КАЖДЫЙ ДЕНЬ', 'EVERY DAY'));

// 12. Недельная сверка и итог «было → стало»
const W1 = CS('12', 0) + 0.55, W2 = W1 + 0.5, W3 = CS('12', 1) + 0.35, R12 = CS('12', 2) - 0.1, ST = CS('12', 3) - 0.05;
pk(SC(12).start, { ...CENTER, ry: -6 }, 'c'); pk(R12, { ry: 0 }, 'l'); pk(R12 + 0.6, { ...LEFT, ry: 16 }, 'e'); pk(SC(12).end, { ry: 10 }, 'l');
scr(SC(12).start, 'checkin'); scr(R12, 'review', 'push'); sfx(R12, 'swish', 0.6);
CURVIS.push([SC(12).start + 0.2, W3 + 0.4]);
cur(SC(12).start + 0.2, 260, 640); cur(W1, CO.mood[0], CO.mood[1]); click(W1);
cur(W2, CO.load[0], CO.load[1]); click(W2); cur(W3, CO.week[0], CO.week[1]); click(W3);
[0, 1, 2].forEach((i) => sfx(ST + i * 0.25, 'count', 0.7, 0.5));
pill(SC(12).start + 0.1, R12, T('КАЖДУЮ НЕДЕЛЮ', 'EVERY WEEK'));
pill(R12, SC(12).end, T('ИТОГ · 4 НЕДЕЛИ', 'SUMMARY · 4 WEEKS'));

// 13. Ики
const T13 = CS('13', 0) + 0.45, R13 = CS('13', 1);
pk(SC(13).start, { ...CENTER, ry: 6 }, 'c'); pk(SC(13).end, { ry: -6 }, 'l');
scr(SC(13).start, 'coach'); scr(T13 + 0.15, 'coach2'); scr(R13, 'coach3', 'up'); sfx(R13, 'swish', 0.5);
CURVIS.push([SC(13).start + 0.1, T13 + 0.4]);
cur(SC(13).start + 0.1, 250, 480); cur(T13, CO.send[0], CO.send[1]); click(T13);
pill(SC(13).start + 0.1, SC(13).end, T('ИКИ · ИИ-ПРОВОДНИК', 'IKI · AI GUIDE'));

// 14. Доступ: реальный экран оплаты
pk(SC(14).start, { ...CENTER, ry: -6 }, 'c'); pk(SC(14).end, { ry: 4 }, 'l');
scr(SC(14).start, 'paywall');
hl(CS('14', 2) - 0.1, SC(14).end, 14, CO.pay[0][0], 362, CO.pay[0][1]);
hl(CS('14', 2) + 0.45, SC(14).end, 14, CO.pay[1][0], 362, CO.pay[1][1]);
pill(SC(14).start + 0.1, SC(14).end, T('ДОСТУП · ЗВЁЗДЫ TELEGRAM', 'ACCESS · TELEGRAM STARS'));

// 15. Финал: большой текст → логотип и кнопка
pk(SC(15).start, { o: 0 }, 'c');
const LG = CS('15', 2) - 0.1, CB = LG + 0.55, CK = CB + 0.75;
sfx(LG, 'impact', 1); sfx(LG + 0.35, 'pop', 0.9, -0.4); sfx(LG + 0.47, 'pop', 0.9, 0.4); sfx(CB, 'swish', 0.6); sfx(CK, 'click'); sfx(CK + 0.4, 'shimmer', 0.8);

PH.sort((a, b) => a[0] - b[0]); SCR.sort((a, b) => a[0] - b[0]); CUR.sort((a, b) => a[0] - b[0]); SFX.sort((a, b) => a.t - b.t);
window.SFX = SFX;
window.MARKS = { drop1: DROP, brk: SC(9).start, drop2: DROP2, outro: SC(15).start, logo: LG, end: TL.end, intro: 0 };

// ── элементы ──
const shA = $('#shA'), shB = $('#shB'), bot = $('#bot');
const ex = $('#extras');
const cursorEl = $('#cursor');
[shA, shB, bot, cursorEl, $('#phone'), $('#pill'), $('#head'), $('#cap'), $('#big'), $('#gl')].forEach(reg);
// 1: циферблат
const dial = el('div', '', ex); dial.style.cssText = 'position:absolute;left:140px;top:500px;width:800px;height:800px';
dial.innerHTML = `<svg width="800" height="800" viewBox="-400 -400 800 800"><circle r="380" fill="none" stroke="rgba(242,241,238,.18)" stroke-width="3"/>${Array.from({ length: 60 }, (_, i) => `<line x1="0" y1="-380" x2="0" y2="${i % 5 ? -362 : -340}" stroke="rgba(242,241,238,${i % 5 ? 0.18 : 0.35})" stroke-width="${i % 5 ? 3 : 5}" transform="rotate(${i * 6})"/>`).join('')}<line id="hand" x1="0" y1="40" x2="0" y2="-330" stroke="#3EF0A0" stroke-width="5" stroke-linecap="round" opacity=".6"/><circle r="10" fill="#3EF0A0" opacity=".6"/></svg>`;
const hand = dial.querySelector('#hand');
// 2 → 3: искра
const spark = el('div', '', ex); spark.style.cssText = 'position:absolute;left:0;top:0;width:44px;height:44px;margin:-22px 0 0 -22px;border-radius:50%;background:#3EF0A0;box-shadow:0 0 0 12px rgba(62,240,160,.2)';
// 3: сильные стороны
const STR = T(['Реформатор', 'Балансир', 'Хранитель связей'], ['Inspirer', 'Scale', 'Expert']);
const plates = STR.map((t, i) => el('div', 'plate', ex, `<small>${T('СИЛЬНАЯ СТОРОНА', 'STRENGTH')} ${i + 1}</small><b>${t}</b><span class="from">${T('из твоих ответов', 'from your answers')}</span>`));
// 4: путь
const svg = $('#path'); reg(svg);
svg.innerHTML = `<line id="pl1" x1="300" y1="${NODES[0]}" x2="300" y2="${NODES[2]}" stroke="#3EF0A0" stroke-width="8" stroke-linecap="round"/>
<line id="pl2" x1="300" y1="${NODES[2] + 40}" x2="300" y2="${NODES[5]}" stroke="#3EF0A0" stroke-width="8" stroke-dasharray="4 22" stroke-linecap="round" opacity=".8"/>
<line id="pl3" x1="90" y1="1120" x2="990" y2="1120" stroke="#3EF0A0" stroke-width="8" stroke-linecap="round"/>
${NODES.map((y, i) => `<circle class="nd" cx="300" cy="${y}" r="${i === 2 ? 30 : 18}" fill="${i === 2 ? '#141216' : i < 2 ? '#3EF0A0' : '#141216'}" stroke="#3EF0A0" stroke-width="6"/>`).join('')}`;
const pl1 = svg.querySelector('#pl1'), pl2 = svg.querySelector('#pl2'), pl3 = svg.querySelector('#pl3'), nds = [...svg.querySelectorAll('.nd')];
const NL = T(['Профиль', 'Тесты', 'Карта', 'Цель на 4 недели', 'Каждый день', 'Итог: было → стало'], ['Profile', 'Tests', 'Map', '4-week goal', 'Every day', 'Before → after']);
const nlabels = NL.map((t, i) => { const e = el('div', 'nl' + (i > 2 ? ' dash' : ''), ex, t); e.style.top = NODES[i] - 30 + 'px'; if (i === 2) { e.style.color = '#3EF0A0'; e.style.fontSize = '56px'; e.style.top = NODES[i] - 36 + 'px'; } return e; });
// 12: цифры итога (те же, что на экране)
const STATS = T([['96%', 'путь к цели'], ['16/16', 'занятий'], ['6 → 8', 'состояние']], [['96%', 'path to goal'], ['16/16', 'sessions'], ['6 → 8', 'how you feel']]);
const stats = STATS.map(([v, l]) => el('div', 'stat', ex, `<b>${v}</b><small>${l}</small>`));
// 15: логотип и кнопка
const logo = el('div', '', ex, '<span>ı</span><span>k</span><span>ı</span><div id="logoSweep"></div>'); logo.id = 'logo'; logo.style.top = '560px';
const logoL = [...logo.querySelectorAll('span')], logoSweep = logo.querySelector('#logoSweep');
const cta = el('div', '', ex, `<span>${T('ОТКРЫТЬ iki', 'OPEN iki')}</span>`); cta.id = 'cta'; cta.style.top = '1060px';
const handle = el('div', '', ex, '@iki_path_bot'); handle.id = 'handle'; handle.style.top = '1220px';
const cur2 = el('div', '', ex); cur2.style.cssText = 'position:absolute;width:46px;height:46px;margin:-23px 0 0 -23px;border-radius:50%;background:#fff;box-shadow:0 0 0 8px rgba(255,255,255,.25)';
const rip2 = el('div', 'ripple', ex); rip2.style.borderColor = '#fff';
const hlEls = []; const ripEls = [];

// ── слои ──
function kf(keys, t) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 0; i < keys.length - 1; i++) {
    const [ta, a] = keys[i], [tb, b, k] = keys[i + 1];
    if (t >= ta && t < tb) {
      if (k === 'c') return a;
      const p = k === 'l' ? (t - ta) / (tb - ta) : E((t - ta) / (tb - ta));
      const o = {}; for (const key in a) o[key] = lerp(a[key], b[key], p); return o;
    }
  }
  return keys[keys.length - 1][1];
}
function phone(G) {
  const p = kf(PH, G); const e = $('#phone');
  if (p.o < 0.01) return;
  show(e, p.o);
  const br = Math.sin(G * 0.9) * 0.5;
  e.style.transform = `translate3d(${p.x - 540}px,${p.y - 1000}px,0) rotateX(${p.rx + br * 0.5}deg) rotateY(${p.ry}deg) rotateZ(${p.rz}deg) scale(${p.s})`;
  e.style.borderRadius = Math.max(84, p.r) + 'px';
  $('#screen').style.borderRadius = Math.max(64, p.r - 20) + 'px';
  $('#sheen').style.transform = `translateX(${p.ry * 14}px)`;
}
function screen(G) {
  let i = -1; for (let j = 0; j < SCR.length; j++) if (SCR[j][0] <= G) i = j;
  if (i < 0) return;
  const [t, img, tr] = SCR[i], prev = i > 0 ? SCR[i - 1][1] : null;
  const p = E(seg(G, t, t + 0.34));
  const set = (node, name) => { node.src = SHOT(name); show(node); node.style.opacity = 1; return node; };
  const inn = set(shA, img); inn.style.zIndex = 2; inn.style.transform = 'none';
  if (tr !== 'cut' && prev && p < 1) {
    const out = set(shB, prev); out.style.zIndex = 1;
    if (tr === 'push') { inn.style.transform = `translateX(${(1 - p) * 100}%)`; out.style.transform = `translateX(${-p * 30}%)`; out.style.opacity = 1 - p * 0.6; }
    if (tr === 'back') { inn.style.transform = `translateX(${-(1 - p) * 100}%)`; out.style.transform = `translateX(${p * 30}%)`; out.style.opacity = 1 - p * 0.6; }
    if (tr === 'up') { inn.style.transform = `translateY(${(1 - p) * 100}%)`; out.style.transform = `translateY(${-p * 25}%)`; out.style.opacity = 1 - p * 0.6; }
  }
}
const K = 600 / 390;
function cursor(G) {
  const vis = CURVIS.find(([a, b]) => G >= a && G < b);
  if (vis) {
    const pts = CUR.filter((c) => c[0] >= vis[0] - 0.01 && c[0] <= vis[1] + 0.01);
    let x = pts[0][1], y = pts[0][2];
    for (let i = 1; i < pts.length; i++) {
      const [tb, xb, yb] = pts[i], ta = Math.max(pts[i - 1][0], tb - 0.8);
      if (G >= ta) { const p = E(seg(G, ta, tb)); x = lerp(pts[i - 1][1], xb, p); y = lerp(pts[i - 1][2], yb, p); }
    }
    let s = 1; CLICKS.forEach((c) => { s *= press(G, c); });
    const a = E(seg(G, vis[0], vis[0] + 0.25)) * (1 - seg(G, vis[1] - 0.2, vis[1]));
    show(cursorEl, a); cursorEl.style.transform = `translate(${x * K}px,${y * K}px) scale(${s})`;
    CLICKS.forEach((c, i) => {
      if (G >= c && G < c + 0.45 && c >= vis[0] && c < vis[1]) {
        const r = ripEls[i] || (ripEls[i] = el('div', 'ripple', $('#ripples')));
        const q = E(seg(G, c, c + 0.42)); show(r, 1 - q);
        r.style.transform = `translate(${x * K}px,${y * K}px) scale(${1 + 1.4 * q})`;
      }
    });
  }
  HL.forEach((h, i) => {
    if (G >= h.t0 && G < h.t1) {
      const e = hlEls[i] || (hlEls[i] = el('div', 'hl', $('#hls')));
      show(e, win(G, h.t0, h.t1, 0.18, 0.12));
      Object.assign(e.style, { left: h.x * K + 'px', top: h.y * K + 'px', width: h.w * K + 'px', height: h.h * K + 'px' });
    }
  });
}
function pillLayer(G) {
  const h = PILL.find((x) => G >= x.t0 && G < x.t1); if (!h) return;
  const e = $('#pill');
  show(e, win(G, h.t0, h.t1, 0.25, 0.12)); e.querySelector('span').textContent = h.text;
  const pop = G - h.t0 < 0.3 ? lerp(1.12, 1, E(seg(G, h.t0, h.t0 + 0.3))) : 1;
  e.style.transform = `translateY(${(1 - E(seg(G, h.t0, h.t0 + 0.25))) * 14}px) scale(${pop})`;
  e.style.transformOrigin = 'left center';
}
function markup(text, keys) { let s = text; keys.forEach((k) => { if (s.includes(k)) s = s.replace(k, `\u0000${k}\u0001`); }); return s; }
// текущая фраза: видна от старта до (старт следующей − 0.1); последняя держится 0.35 c после реплики
function chunkAt(G) {
  for (const n in TL.lines) {
    const ln = TL.lines[n], cs = ln.chunks;
    for (let i = 0; i < cs.length; i++) {
      const sc = TL.scenes.find((x) => ln.t >= x.start && ln.t < x.end);
      const a = cs[i].s - 0.06, b = i + 1 < cs.length ? cs[i + 1].s - 0.12 : Math.min(ln.t + ln.d + 0.35, sc.end - 0.08);
      if (G >= a && G < b) return { n, i, a, b, ch: cs[i], keys: ln.keys };
    }
  }
  return null;
}
function captions(G, k) {
  const c = chunkAt(G); if (!c) return;
  if (TYPE.has(k)) return bigText(G, c, k);
  const cap = $('#cap'); const key = c.n + ':' + c.i;
  if (cap._key !== key) {
    cap._key = key;
    cap.innerHTML = `<span class="in">${markup(c.ch.text, c.keys).replace('\u0000', '<mark><b></b>').replace('\u0001', '</mark>')}</span>`;
  }
  show(cap);
  const v = win(G, c.a, c.b, 0.16, 0.1);
  cap.firstChild.style.transform = `translateY(${(1 - E(seg(G, c.a, c.a + 0.16))) * 18}px)`; cap.firstChild.style.opacity = v;
  const mp = E(seg(G, c.ch.s + 0.02, c.ch.s + 0.2));
  cap.querySelectorAll('mark').forEach((mk) => { mk.querySelector('b').style.transform = `scaleX(${mp})`; mk.style.color = mp > 0.45 ? '#0b1a14' : '#F2F1EE'; });
}
function bigText(G, c, k) {
  if (k === 15 && c.i >= 2) return;           // последняя фраза финала — это кнопка
  if (k === 2 && c.i === 2 && G > c.ch.e - 0.15) return;  // «ответ» уходит в искру
  const big = $('#big'); const key = c.n + ':' + c.i;
  if (big._key !== key) {
    big._key = key;
    const m = markup(c.ch.text, c.keys);
    let acc = false;
    big.innerHTML = '<div>' + m.split(/(\s+)/).map((w) => {
      if (/^\s+$/.test(w)) return ' ';
      if (w.includes('\u0000')) acc = true;
      const html = `<span class="w${acc ? ' acc' : ''}">${w.replace(/[\u0000\u0001]/g, '')}</span>`;
      if (w.includes('\u0001')) acc = false;
      return html;
    }).join('') + '</div>';
  }
  show(big);
  const ws = [...big.querySelectorAll('.w')];
  const dur = Math.max(0.3, c.ch.e - c.ch.s);
  ws.forEach((w, i) => {
    const t0 = c.ch.s - 0.05 + (i / ws.length) * dur * 0.7;
    const p = E(seg(G, t0, t0 + 0.22));
    w.style.opacity = p * (1 - seg(G, c.b - 0.12, c.b));
    w.style.transform = `translateY(${(1 - p) * 40}px)`;
  });
}
function hud(G, k) {
  $('#hTL').textContent = 'iki';
  $('#hTR').textContent = `${String(k).padStart(2, '0')} / 15`;
  $('#prog i').style.transform = `scaleX(${G / TL.end})`;
  $('#bg').style.transform = `translate(${Math.sin(G * 0.13) * 40}px,${Math.cos(G * 0.11) * 30}px)`;
}
function grain(G) { const f = Math.floor(G * 30); $('#grain').style.transform = `translate(${Math.floor(hash(f) * 256)}px,${Math.floor(hash(f + 7) * 256)}px)`; }

function scene(G, k) {
  const s0 = SC(k).start, s1 = SC(k).end;
  if (k === 1) {
    show(dial, 0.45 * E(seg(G, 0, 0.6)));
    const steps = Math.floor((G - 0.2) / 0.5);
    const sub = clamp(((G - 0.2) % 0.5) / 0.08);
    hand.setAttribute('transform', `rotate(${(steps + E(sub)) * 6})`);
  }
  if (k === 2) {
    show(dial, 0.45 * (1 - seg(G, s0, s0 + 0.4)));
    const c = TL.lines['02'].chunks[2];
    if (G > c.e - 0.2) { const q = E(seg(G, c.e - 0.2, c.e + 0.1)); show(spark, q); tf(spark, 540, 960, `scale(${lerp(3, 1, q)})`); }
  }
  if (k === 3) {
    plates.forEach((pl, i) => {
      const t = P3 + 0.5 + i * 0.22; if (G < t) return;
      const p = sp(G - t, 14);
      pl.style.width = '430px'; show(pl, clamp(p * 1.4)); tf(pl, lerp(700, 596, p), 520 + i * 250, `rotateY(${lerp(-40, -8, p)}deg)`);
    });
  }
  if (k === 4) {
    show(svg);
    const p1 = E(seg(G, D1, D2 - 0.1)), p2 = E(seg(G, D2, D3));
    pl1.setAttribute('y2', lerp(NODES[0], NODES[2], p1)); pl1.style.opacity = 1;
    pl2.setAttribute('y2', lerp(NODES[2] + 40, NODES[5], p2)); pl2.style.opacity = p2 > 0 ? 0.8 : 0;
    pl3.style.opacity = 0;
    nds.forEach((n, i) => {
      const t = i < 3 ? lerp(D1, D2, i / 2) + 0.15 : lerp(D2, D3, (i - 3) / 2) + 0.15;
      const q = sp(G - t, 18); n.style.opacity = q; n.setAttribute('transform', `translate(300 ${NODES[i]}) scale(${q}) translate(-300 ${-NODES[i]})`);
      const e = nlabels[i]; const qq = E(seg(G, t, t + 0.3)); show(e, qq); e.style.transform = `translateX(${(1 - qq) * -30}px)`;
    });
  }
  if (k === 9) {
    show(svg); pl1.style.opacity = 0; pl2.style.opacity = 0; nds.forEach((n) => { n.style.opacity = 0; });
    const c = TL.lines['09'].chunks[1];
    const p = E(seg(G, c.s, c.e + 0.2)); pl3.style.opacity = p > 0 ? 1 : 0; pl3.setAttribute('x2', lerp(90, 990, p)); pl3.setAttribute('y1', 1180); pl3.setAttribute('y2', 1180);
  }
  if (k === 12 && G >= ST) {
    stats.forEach((e, i) => {
      const t = ST + i * 0.25; if (G < t) return;
      const p = sp(G - t, 14); show(e, clamp(p * 1.4)); tf(e, lerp(700, 610, p), 540 + i * 250, `rotateY(${lerp(-40, -8, p)}deg)`);
    });
  }
  if (k === 15) {
    if (G >= LG) {
      show(logo);
      logoL.forEach((s, i) => { const p = E(seg(G, LG + i * 0.06, LG + 0.4 + i * 0.06)); s.style.transform = `translateY(${(1 - p) * 60}px)`; s.style.opacity = p; });
      logoSweep.style.transform = `translateX(${lerp(-120, 120, seg(G, CK + 0.3, CK + 1.0))}%)`;
    }
    if (G >= CB) {
      const m = sp(G - CB, 12); show(cta, clamp(m * 1.3)); cta.style.transform = `scale(${lerp(0.7, 1, m) * press(G, CK)})`;
      show(handle, E(seg(G, CB + 0.3, CB + 0.6)));
    }
    if (G >= CB + 0.2 && G < CK + 0.5) {
      const cp = E(seg(G, CB + 0.2, CK)); show(cur2, 1 - seg(G, CK + 0.3, CK + 0.5));
      tf(cur2, lerp(820, 620, cp), lerp(1400, 1120, cp), `scale(${press(G, CK)})`);
      if (G >= CK) { const q = E(seg(G, CK, CK + 0.42)); show(rip2, 1 - q); tf(rip2, 620, 1120, `scale(${1 + 1.4 * q})`); }
    }
  }
}

// ── кристаллы ──
let R3 = null;
window.initGL = function () {
  const THREE = window.THREE;
  const renderer = new THREE.WebGLRenderer({ canvas: $('#gl'), alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1); renderer.setSize(1080, 1920, false); renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene3 = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(30, 1080 / 1920, 10, 20000);
  cam.position.set(0, 0, (1920 / 2) / Math.tan(15 * Math.PI / 180));
  scene3.add(new THREE.HemisphereLight(0xdfffee, 0x0b2a1e, 1.1));
  const key = new THREE.DirectionalLight(0xffffff, 2.4); key.position.set(-1, 1.4, 1.2); scene3.add(key);
  const rim = new THREE.DirectionalLight(0x3ef0a0, 2.2); rim.position.set(1.2, -0.3, -1); scene3.add(rim);
  const geo = new THREE.LatheGeometry([[0, 1.7], [1, 0.25], [1, -0.05], [0, -1.9]].map(([x, y]) => new THREE.Vector2(x, y)), 6);
  const mat = new THREE.MeshPhysicalMaterial({ color: 0x35e8a2, emissive: 0x0a5a3a, emissiveIntensity: 0.55, roughness: 0.16, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.1, flatShading: true });
  const gems = [0, 1, 2].map(() => { const m = new THREE.Mesh(geo, mat); scene3.add(m); return m; });
  R3 = { renderer, scene3, cam, gems };
};
function gemsAt(G, k) {
  const out = [];
  if (k === 4) { const t = lerp(D1, D2, 1) + 0.15; const q = sp(G - t, 12); if (q > 0) out.push({ x: 300, y: NODES[2], size: 96 * q, rot: G * 1.4 }); }
  if (k === 15 && G >= LG) {
    logoL.forEach((s, i) => {
      if (i === 1) return; const r = s.getBoundingClientRect();
      const t = LG + 0.1 + (i ? 0.12 : 0); const p = sp(G - t, 12);
      out.push({ x: lerp(540 + (i ? 160 : -160), r.left + r.width / 2, p), y: lerp(180, r.top + 34, p), size: lerp(40, 96, p), rot: G * 1.1 + i });
    });
  }
  return out;
}
function gems(G, k) {
  if (!R3) return;
  const list = gemsAt(G, k); if (!list.length) return;
  $('#gl').style.display = '';
  R3.gems.forEach((m, i) => {
    const g = list[i]; m.visible = !!g; if (!g) return;
    const s = g.size / 3.6; m.scale.set(s, s, s); m.position.set(g.x - 540, 960 - g.y, 0); m.rotation.set(0.18, g.rot, 0.05);
  });
  R3.renderer.render(R3.scene3, R3.cam);
}

if (LANG === 'en') document.documentElement.lang = 'en';
window.seek = function (G) {
  ALL.forEach((e) => { e._v = false; });
  const k = Math.max(1, TL.scenes.findIndex((s) => G >= s.start && G < s.end) + 1 || TL.scenes.length);
  hud(G, k); phone(G); screen(G); cursor(G); pillLayer(G); captions(G, k); scene(G, k); grain(G);
  ALL.forEach((e) => { e.style.display = e._v ? '' : 'none'; });
  $('#gl').style.display = 'none'; gems(G, k);
};
(function () {
  const c = $('#grain'), x = c.getContext('2d'), d = x.createImageData(c.width, c.height);
  let s = 1; for (let i = 0; i < d.data.length; i += 4) { s = (s * 16807) % 2147483647; const v = s & 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
  x.putImageData(d, 0, 0);
})();
const SHOTS = ['home', 'steps', 'occ', 'time', 'intro', 'q1', 'q2', 'q3', 'insight', 'build', 'map', 'direction', 'paywall', 'goals', 'plan', 'track', 'task', 'checked', 'checkin', 'mid', 'review', 'coach', 'coach2', 'coach3'];
window.ready = Promise.all([
  document.fonts.ready,
  ...SHOTS.map((n) => new Promise((r) => { const i = new Image(); i.onload = i.onerror = r; i.src = SHOT(n); })),
  new Promise((r) => { const w = () => (R3 ? r() : setTimeout(w, 50)); w(); }),
]).then(() => { window.seek(0); return document.fonts.ready; });
