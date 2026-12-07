// Обучающий ролик iki. Каждый кадр — функция времени seek(t): ни таймеров, ни состояния между кадрами.
'use strict';
const LANG = new URLSearchParams(location.search).get('lang') === 'en' ? 'en' : 'ru';
const T = (ru, en) => (LANG === 'en' ? en : ru);
const SHOT = (n) => (LANG === 'en' && !['icon'].includes(n) ? 'shots-en/' : 'shots/') + n + '.jpg';
const TL = window.TL;
const L = (n) => TL.lines[n].t;                 // старт реплики
const LE = (n) => TL.lines[n].t + TL.lines[n].d; // конец реплики
const CS = (n, i) => TL.lines[n].chunks[Math.min(i, TL.lines[n].chunks.length - 1)].s; // старт фразы
const SC = (k) => TL.scenes[k - 1];
const $ = (s) => document.querySelector(s);

// ── кривые ──────────────────────────────────────────────────────────────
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
const E = bez(0.32, 0.72, 0, 1);              // единственная кривая ролика
const EIN = bez(0.55, 0, 0.9, 0.4);            // для уходов
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const seg = (t, a, b) => clamp((t - a) / (b - a));
const lerp = (a, b, p) => a + (b - a) * p;
const sp = (x, w = 16) => (x <= 0 ? 0 : 1 - (1 + w * x) * Math.exp(-w * x)); // пружина без перелёта
const press = (t, c) => (t >= c && t < c + 0.14 ? 1 - 0.07 * Math.sin(Math.PI * (t - c) / 0.14) : 1);
function hash(n) { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }

// ── видимость: всё скрыто, пока сцена не покажет ─────────────────────────
const ALL = [];
function reg(e) { ALL.push(e); return e; }
function show(e, o = 1) { e._v = true; e.style.opacity = o; return e; }
function el(tag, cls, parent, html) {
  const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html;
  (parent || $('#extras')).appendChild(e); return reg(e);
}
function tf(e, x, y, extra = '') { e.style.transform = `translate3d(${x}px,${y}px,0) ${extra}`; }

// ── таблицы событий (по ним же строится звук) ───────────────────────────
const SFX = [];
const sfx = (t, type, gain = 1) => SFX.push({ t: +t.toFixed(3), type, gain });

// телефон: [время, поза, кривая сегмента: e — плавно, l — линейно, c — склейка]
const P0 = { x: 540, y: 1030, rx: 6, ry: 0, rz: 0, s: 0.86, o: 1 };
const PH = [];
function pk(t, o, k = 'e') { const prev = PH.length ? PH[PH.length - 1][1] : P0; PH.push([t, { ...prev, ...o }, k]); }

// экран: [время, снимок, переход]
const SCR = [];
const scr = (t, img, tr = 'cut') => SCR.push([t, img, tr]);
// курсор в координатах снимка 390×664
const CUR = []; const CLICKS = []; const CURVIS = [];
const cur = (t, x, y) => CUR.push([t, x, y]);
function click(t) { CLICKS.push(t); sfx(t, 'click'); }
// подсветки в координатах снимка
const HL = [];
const hl = (t0, t1, x, y, w, h) => { HL.push({ t0, t1, x, y, w, h }); sfx(t0, 'tick', 0.6); };
// заголовки
const HEAD = [];
const head = (t0, t1, pill, lines, acc) => HEAD.push({ t0, t1, pill, lines, acc });

// ── сценарий ────────────────────────────────────────────────────────────
const S = TL.scenes;
for (let k = 2; k <= S.length; k++) sfx(S[k - 1].start - 0.06, 'whoosh', 0.8);

// 1. Крючок: конец показан сразу, потом перемотка на 10 минут назад
pk(0, { x: 540, y: 1030, rx: 8, ry: -16, rz: -2, s: 0.84, o: 1 }, 'c');
pk(SC(1).end, { ry: 12, rz: 1, s: 0.9 }, 'l');
scr(0, 'map');
const RW = L('02') + 0.2;
const RWS = ['qdone', 'q6', 'q5', 'q4', 'q3', 'q2', 'q1', 'days', 'time', 'occ', 'home'];
RWS.forEach((im, i) => scr(RW + i * 0.1, im));
sfx(RW, 'rewind');
head(-0.5, L('02') - 0.05, T('КАРТА СИЛЬНЫХ СТОРОН', 'MAP OF STRENGTHS'), T(['Это — твоя', 'карта'], ['This is your', 'map']), T(['карта'], ['map']));
head(L('02'), SC(1).end, T('ПЕРЕМОТКА', 'REWIND'), T(['10 минут', 'назад'], ['10 minutes', 'ago']), T(['10 минут'], ['10 minutes']));

// 2. Беда: что из этого — моё?
pk(SC(2).start, { o: 0, y: 1600 }, 'c');
const WORDS = LANG === 'en' ? ['writing', 'sales', 'design', 'people', 'order', 'ideas', 'numbers', 'teaching', 'listening', 'launching', 'negotiating', 'drawing', 'planning', 'inspiring'] : ['тексты', 'продажи', 'дизайн', 'люди', 'порядок', 'идеи', 'цифры', 'учить', 'слушать', 'запускать', 'договариваться', 'рисовать', 'планировать', 'вдохновлять'];
const K1 = CS('03', 1), K2 = CS('03', 2) + 0.45;
[0, 0.3, 0.6].forEach((d) => sfx(K1 + d, 'thump', 0.8));
sfx(K2, 'hit');
head(SC(2).start, SC(2).end, T('ВОПРОС', 'QUESTION'), [], []);

// 3. Петля: как получить и что дальше
const P1a = SC(3).start + 0.55, P1b = CS('04', 2) - 0.2, P2a = CS('04', 2), P2b = CS('04', 2) + 0.9;
const NODES = [760, 900, 1040, 1200];
NODES.forEach((y, i) => sfx(lerp(P1a, P1b, (y - 640) / (1230 - 640)), i === 3 ? 'pop' : 'tick', 0.7));
sfx(SC(3).start + 0.1, 'suck', 0.7);
head(SC(3).start + 0.2, SC(3).end, T('ЧТО БУДЕТ', 'WHAT’S AHEAD'), T(['Как получить', 'и что дальше'], ['How to get it', 'and what next']), T(['дальше'], ['what next']));

// 4. Шаг 1: открыть iki
const T5 = CS('05', 2) + 0.3;
pk(SC(4).start, { x: 540, y: 1560, rx: 42, ry: 0, rz: 0, s: 0.8, o: 0 }, 'c');
pk(SC(4).start + 0.7, { y: 1030, rx: 4, ry: -6, s: 0.86, o: 1 }, 'e');
pk(T5 - 0.55, { ry: -2 }, 'l');
pk(T5, { s: 0.98, y: 880, ry: 0 }, 'e');
pk(T5 + 0.7, { s: 0.86, y: 1030, ry: 6 }, 'e');
pk(SC(4).end, { ry: 8 }, 'l');
scr(SC(4).start, 'bot');
scr(T5 + 0.12, 'home', 'push'); sfx(T5 + 0.12, 'swish', 0.5);
CURVIS.push([SC(4).start + 0.8, SC(4).end]);
cur(SC(4).start + 0.8, 330, 760); cur(T5, 195, 594); click(T5);
const T5b = Math.min(T5 + 1.25, SC(4).end - 0.35);
cur(T5b, 195, T(550, 585)); click(T5b);
head(SC(4).start + 0.1, SC(4).end, T('ШАГ 1 / 3', 'STEP 1 / 3'), T(['Открой', 'iki'], ['Open', 'iki']), ['iki']);

// 5. Шаг 2: пара слов о себе
const TO = CS('06', 2) + 0.35, TT = CS('06', 3) + 0.25;
pk(SC(5).start, { x: 540, y: 1030, rx: 4, ry: 7, s: 0.86, o: 1 }, 'c');
pk(SC(5).end, { ry: -8 }, 'l');
scr(SC(5).start, 'occ');
scr(TO + 0.4, 'time', 'push'); sfx(TO + 0.4, 'swish', 0.5);
CURVIS.push([SC(5).start + 0.2, SC(5).end]);
cur(SC(5).start + 0.3, 250, 560); cur(TO, 195, T(320, 337)); click(TO); hl(TO, TO + 0.42, 14, T(299, 316), 362, 42);
cur(TO + 0.7, 260, 470); cur(TT, 195, T(345, 362)); click(TT); hl(TT, SC(5).end, 14, T(324, 341), 362, 42);
const LENS = TT + 0.15; sfx(LENS, 'swish', 0.6);
head(SC(5).start + 0.1, SC(5).end, T('ШАГ 2 / 3', 'STEP 2 / 3'), T(['Пара слов', 'о себе'], ['A few words', 'about you']), T(['о себе'], ['about you']));

// 6. Шаг 3: девять вопросов
const TA = CS('07', 1) + 0.15, TB = CS('07', 2) + 0.15, TSTAR = CS('07', 3) + 0.75;
const FLIP = Math.min(TSTAR + 0.55, SC(6).end - 1.2);
pk(SC(6).start, { x: 540, y: 1030, rx: 4, ry: -8, s: 0.86, o: 1 }, 'c');
pk(SC(6).end, { ry: 8 }, 'l');
scr(SC(6).start, 'q1');
['q2', 'q3', 'q4', 'q5', 'q6', 'qdone'].forEach((im, i) => { scr(FLIP + i * 0.16, im, 'up'); sfx(FLIP + i * 0.16, 'tick', 0.5); });
CURVIS.push([SC(6).start + 0.3, FLIP - 0.05]);
cur(SC(6).start + 0.4, 260, 560); cur(TA, 195, T(474, 452)); click(TA); hl(TA, FLIP, 14, T(452, 430), 362, 44);
cur(TB, 195, T(528, 508)); click(TB); hl(TB, FLIP, 14, T(506, 486), 362, 44);
cur(TSTAR, 352, T(528, 508)); sfx(TSTAR, 'pop');
head(SC(6).start + 0.1, SC(6).end, T('ШАГ 3 / 3', 'STEP 3 / 3'), T(['9 вопросов'], ['9 questions']), ['9']);

// 7. Оплата петли: карта
const G7 = SC(7).start, G7b = G7 + 1.25, PLT = CS('08', 1), TAGS = CS('08', 2);
sfx(G7 - 1.1, 'riser'); sfx(G7, 'impact');
pk(G7, { o: 0, x: -300 }, 'c');
pk(G7b, { x: -320, y: 1060, rx: 4, ry: 30, s: 0.76, o: 0 }, 'c');
pk(G7b + 0.6, { x: 330, ry: 22, o: 1 }, 'e');
pk(SC(7).end, { ry: 14 }, 'l');
scr(G7, 'map');
[0, 1, 2].forEach((i) => sfx(PLT + i * 0.18, 'tick'));
sfx(TAGS, 'tick', 0.7); sfx(TAGS + 0.55, 'tick', 0.7);
head(G7b, SC(7).end, T('РЕЗУЛЬТАТ', 'RESULT'), T(['Твоя', 'карта'], ['Your', 'map']), T(['карта'], ['map']));

// 8. План на 4 недели
const TG = CS('09', 2) + 0.35, T4 = CS('09', 4);
pk(SC(8).start, { x: 380, y: 1060, rx: 4, ry: 18, s: 0.8, o: 1 }, 'e');
pk(SC(8).end, { ry: 10 }, 'l');
scr(SC(8).start, 'goals');
scr(TG + 0.4, 'plan', 'push'); sfx(TG + 0.4, 'swish', 0.5);
CURVIS.push([SC(8).start + 0.3, TG + 0.5]);
cur(SC(8).start + 0.4, 250, 640); cur(TG, 195, T(580, 550)); click(TG); hl(TG, TG + 0.42, 14, T(512, 462), 362, T(146, 176));
sfx(T4, 'count'); [0, 1, 2, 3].forEach((i) => sfx(T4 + 0.15 + i * 0.09, 'tick', 0.5));
head(SC(8).start + 0.1, SC(8).end, T('ДАЛЬШЕ', 'NEXT'), T(['План под', 'твоё время'], ['A plan for', 'your time']), T(['твоё время'], ['your time']));

// 9. Каждый день
const TH = CS('10', 2) + 0.55, TBK = CS('10', 4) - 0.15, TTG = CS('10', 4) + 0.25;
pk(SC(9).start, { x: 540, y: 1030, rx: 4, ry: -10, s: 0.86, o: 1 }, 'c');
pk(SC(9).end, { ry: 5 }, 'l');
scr(SC(9).start, 'track');
scr(TH + 0.3, 'task', 'push'); sfx(TH + 0.3, 'swish', 0.5);
scr(TBK, 'track', 'back'); sfx(TBK, 'swish', 0.5);
T([[306, 106], [435, 106], [564, 92]], [[281, 105]]).forEach(([y, h], i) => hl(CS('10', 1) + 0.25 + i * 0.22, CS('10', 1) + 0.6 + i * 0.22, 8, y, 374, h));
CURVIS.push([SC(9).start + 0.3, SC(9).end]);
cur(SC(9).start + 0.4, 250, 600); cur(TH, T(92, 88), T(402, 366)); click(TH);
cur(TTG - 0.1, 280, 470); cur(TTG, 316, T(364, 334)); click(TTG); sfx(TTG + 0.32, 'pop');
head(SC(9).start + 0.1, SC(9).end, T('КАЖДЫЙ ДЕНЬ', 'EVERY DAY'), T(['2–3 задачи', 'на сегодня'], ['Tasks', 'for today']), T(['2–3'], ['Tasks']));

// 10. Ики
const TS = CS('11', 1) + 0.2, TR = CS('11', 2) + 0.1, TV = CS('11', 4);
pk(SC(10).start, { x: 540, y: 1030, rx: 4, ry: 8, s: 0.86, o: 1 }, 'c');
pk(SC(10).end, { ry: -6 }, 'l');
scr(SC(10).start, T('coach', 'coach3'));
if (LANG === 'ru') { scr(TS + 0.15, 'coach2'); scr(TR, 'coach3', 'up'); sfx(TR, 'swish', 0.5); }
CURVIS.push([SC(10).start + 0.3, TS + 0.5]);
cur(SC(10).start + 0.4, 250, 560); cur(TS, T(345, 110), T(576, 420)); click(TS);
sfx(TV, 'tick', 0.7);
head(SC(10).start + 0.1, SC(10).end, T('ИКИ · ИИ-ПРОВОДНИК', 'IKI · AI GUIDE'), T(['Спроси', 'Ики'], ['Ask', 'Iki']), T(['Ики'], ['Iki']));

// 11. Друзья
pk(SC(11).start, { o: 0, y: 1700 }, 'c');
const F1 = SC(11).start + 0.1, F2 = CS('12', 1);
sfx(F1, 'swish', 0.7); sfx(F2, 'swish', 0.7); sfx(F2 + 0.3, 'tick');
head(SC(11).start + 0.1, SC(11).end, T('ДРУЗЬЯ', 'FRIENDS'), T(['Позови', 'друга'], ['Invite', 'a friend']), T(['друга'], ['a friend']));

// 12. Доступ
const PR1 = SC(12).start + 0.15, PR2 = CS('13', 2);
sfx(PR1, 'tick'); sfx(PR2, 'tick');
head(SC(12).start + 0.1, SC(12).end, T('ДОСТУП', 'ACCESS'), T(['Сколько', 'стоит'], ['What does', 'it cost']), T(['стоит'], ['it cost']));

// 13. Действие
const C0 = SC(13).start, CB = CS('14', 0) + 0.05, CK = CB + 0.55, C9 = CS('14', 1), C10 = CS('14', 2), CL = CS('14', 3) - 0.1;
sfx(C0 + 0.05, 'suck', 0.7); sfx(CK, 'click'); sfx(C9, 'tick'); sfx(C10, 'tick');
sfx(CL, 'impact', 0.6); sfx(CL + 0.3, 'pop'); sfx(CL + 0.42, 'pop'); sfx(CL + 1.0, 'shimmer');

PH.sort((a, b) => a[0] - b[0]); SCR.sort((a, b) => a[0] - b[0]); CUR.sort((a, b) => a[0] - b[0]);
SFX.sort((a, b) => a.t - b.t);
window.SFX = SFX;

// ── построение сцены ───────────────────────────────────────────────────
const IMGS = {};
const SHOTS = ['home', 'occ', 'time', 'days', 'q1', 'q2', 'q3', 'q4', 'q5', 'q6', 'qdone', 'map', 'pay', 'goals', 'plan', 'track', 'task', 'coach', 'coach2', 'coach3', 'compat', 'card'];
const shA = $('#shA'), shB = $('#shB'), bot = $('#bot');
const ex = $('#extras');

// 1: часы перемотки
const clock = el('div', '', ex); clock.id = 'clock';
// 2: облако умений и кинетический вопрос
const chips = WORDS.map((w, i) => el('div', 'chip', $('#chips'), w));
const kin = el('div', '', ex); kin.style.cssText = 'position:absolute;left:0;right:0;top:760px;text-align:center;font-weight:800;text-transform:uppercase;letter-spacing:-.02em';
kin.innerHTML = '<div style="font-size:120px;line-height:1"><span>' + T('Что', 'Which') + '</span> <span>' + T('из', 'of') + '</span> <span>' + T('этого —', 'these —') + '</span></div><div style="margin-top:30px;font-size:250px;line-height:1"><mark id="moe" style="position:relative;display:inline-block;color:#0b1a14;background:none;padding:0 .12em;isolation:isolate"><b style="position:absolute;inset:.04em 0 .02em;background:#3EF0A0;border-radius:28px;z-index:-1;transform-origin:left"></b>' + T('моё?', 'mine?') + '</mark></div>';
const kinW = [...kin.querySelectorAll('span')], moe = kin.querySelector('#moe'), moeB = moe.querySelector('b');
// 3: путь
const svg = $('#path'); reg(svg);
svg.innerHTML = `<line id="pl1" x1="330" y1="640" x2="330" y2="1230" stroke="#3EF0A0" stroke-width="8" stroke-linecap="round"/>
<line id="pl2" x1="330" y1="1250" x2="330" y2="1390" stroke="#3EF0A0" stroke-width="8" stroke-dasharray="4 22" stroke-linecap="round" opacity=".8"/>
${NODES.map((y, i) => `<circle class="nd" cx="330" cy="${y}" r="${i === 3 ? 34 : 20}" fill="${i === 3 ? '#141216' : '#3EF0A0'}" stroke="#3EF0A0" stroke-width="6"/>`).join('')}`;
const pl1 = svg.querySelector('#pl1'), pl2 = svg.querySelector('#pl2'), nds = [...svg.querySelectorAll('.nd')];
const NL = T(['01 · Открыть iki', '02 · Пара слов о себе', '03 · 9 вопросов', 'Карта'], ['01 · Open iki', '02 · A few words', '03 · 9 questions', 'Map']);
const nlabels = NL.map((t, i) => { const e = el('div', '', ex, t); e.style.cssText = `position:absolute;left:392px;top:${NODES[i] - (i === 3 ? 44 : 26)}px;font-weight:800;font-size:${i === 3 ? 80 : 44}px;${i === 3 ? 'color:#3EF0A0;text-transform:uppercase' : ''}`; return e; });
const nmore = el('div', '', ex, T('план · каждый день · Ики', 'plan · every day · Iki')); nmore.style.cssText = 'position:absolute;left:392px;top:1360px;font:700 32px JetBrains Mono;letter-spacing:.08em;color:rgba(242,241,238,.75);text-transform:uppercase';
const dot = el('div', '', ex); dot.style.cssText = 'position:absolute;left:0;top:0;width:44px;height:44px;margin:-22px 0 0 -22px;border-radius:50%;background:#3EF0A0;box-shadow:0 0 0 10px rgba(62,240,160,.2)';
// 6: счётчик вопросов, звёздочка
const qcount = el('div', 'tag', ex); qcount.style.left = '700px'; qcount.style.top = '1360px';
const star = el('div', '', $('#hls'), '★'); star.style.cssText = 'position:absolute;width:56px;height:56px;margin:-28px 0 0 -28px;border-radius:50%;background:#FFB340;color:#141216;font-size:36px;display:flex;align-items:center;justify-content:center;font-weight:800';
// 5: лупа
const lens = el('div', '', ex); lens.id = 'lens';
// 7: пластины
const STR = T(['Реформатор', 'Балансир', 'Хранитель связей'], ['Inspirer', 'Scale', 'Expert']);
const plates = STR.map((t, i) => el('div', 'plate', ex, `<small>${T('СИЛЬНАЯ СТОРОНА', 'STRENGTH')} ${i + 1}</small><b>${t}</b>`));
const tags7 = T(['ЗОНА РОСТА', 'НАПРАВЛЕНИЕ'], ['GROWTH AREA', 'DIRECTION']).map((t) => el('div', 'tag', ex, t));
const ring = el('div', '', ex); ring.style.cssText = 'position:absolute;left:540px;top:960px;width:300px;height:300px;margin:-150px 0 0 -150px;border-radius:50%;border:6px solid #3EF0A0';
// 8: 4 недели
const bigNum = el('div', '', ex); bigNum.id = 'bigNum';
const tagW = el('div', 'tag', ex, T('НЕДЕЛИ', 'WEEKS'));
const bars = [0, 1, 2, 3].map((i) => el('div', 'bar4', ex, `${T('НЕД', 'WK')} ${i + 1}`));
// 9: серия
const streak = el('div', 'tag', ex); streak.style.cssText += ';font-size:34px;background:#141216';
const tgl = el('div', '', $('#hls')); tgl.style.cssText = 'position:absolute;border-radius:40px;background:#3EF0A0';
const knob = el('div', '', tgl); ALL.pop(); knob.style.cssText = 'position:absolute;top:3px;width:32px;height:32px;border-radius:50%;background:#fff';
// 10: голос
const waveBox = el('div', '', ex); waveBox.style.cssText = 'position:absolute;left:560px;top:1300px;width:440px;height:130px;border-radius:65px;background:rgba(20,18,22,.88);border:2px solid rgba(62,240,160,.5)';
const waves = Array.from({ length: 18 }, (_, i) => { const w = el('div', 'wave', waveBox); ALL.pop(); w.style.left = 40 + i * 20 + 'px'; return w; });
const tagV = el('div', 'tag', ex, T('ТЕКСТОМ ИЛИ ГОЛОСОМ', 'BY TEXT OR VOICE')); tagV.style.left = '560px'; tagV.style.top = '1220px';
// 11: карточки
const cA = el('div', 'card3d', ex, `<img src="${SHOT('compat')}">`); cA.style.width = '560px'; cA.style.height = T(827, 801) + 'px';
const cB = el('div', 'card3d', ex, `<img src="${SHOT('card')}">`); cB.style.width = '380px'; cB.style.height = '675px';
// 12: цены
const pr1 = el('div', 'price', ex, T('<small>ДЛЯ ВСЕХ</small><b class="acc">Бесплатно</b><ul><li>тест</li><li>карта</li></ul>', '<small>FOR EVERYONE</small><b class="acc">Free</b><ul><li>test</li><li>map</li></ul>'));
const pr2 = el('div', 'price', ex, T('<small>ЗВЁЗДЫ TELEGRAM</small><b>★ Звёзды</b><ul><li>план</li><li>Ики</li></ul>', '<small>TELEGRAM STARS</small><b>★ Stars</b><ul><li>plan</li><li>Iki</li></ul>'));
// 13: кнопка, логотип
const cta = el('div', '', ex, T('<span>ОТКРЫТЬ iki</span>', '<span>OPEN iki</span>')); cta.id = 'cta';
const ctaT = cta.querySelector('span');
const chip9 = el('div', 'tag', ex, T('9 ВОПРОСОВ', '9 QUESTIONS')), chip10 = el('div', 'tag', ex, T('10 МИНУТ', '10 MINUTES'));
const logo = el('div', '', ex, '<span>ı</span><span>k</span><span>ı</span><div id="logoSweep"></div>'); logo.id = 'logo';
const logoL = [...logo.querySelectorAll('span')], logoSweep = logo.querySelector('#logoSweep');
const cur2 = el('div', '', ex); cur2.style.cssText = 'position:absolute;width:46px;height:46px;margin:-23px 0 0 -23px;border-radius:50%;background:#fff;box-shadow:0 0 0 8px rgba(255,255,255,.25)';
const rip2 = el('div', 'ripple', ex); rip2.style.borderColor = '#fff';

const hlEls = []; const ripEls = [];
const cursorEl = $('#cursor');
[shA, shB, bot, cursorEl, $('#phone'), $('#pill'), $('#head'), $('#cap'), $('#gl')].forEach(reg);

// ── слои кадра ─────────────────────────────────────────────────────────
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
  show(e, 1);
  // живая камера: лёгкое дыхание даже в паузах
  const br = Math.sin(G * 0.9) * 0.6;
  e.style.transform = `translate3d(${p.x - 540}px,${p.y - 1000}px,0) rotateX(${p.rx + br * 0.5}deg) rotateY(${p.ry}deg) rotateZ(${p.rz}deg) scale(${p.s})`;
  e.style.opacity = p.o;
  $('#sheen').style.transform = `translateX(${(p.ry * 14)}px)`;
}
function screen(G) {
  let i = -1; for (let j = 0; j < SCR.length; j++) if (SCR[j][0] <= G) i = j;
  if (i < 0) return;
  const [t, img, tr] = SCR[i], prev = i > 0 ? SCR[i - 1][1] : null;
  const p = E(seg(G, t, t + 0.34));
  const set = (node, name) => {
    if (name === 'bot') { show(bot); return bot; }
    node.src = SHOT(name); show(node); return node;
  };
  const inn = set(shA, img); inn.style.zIndex = 2; inn.style.transform = 'none';
  if (tr !== 'cut' && prev && p < 1) {
    const out = set(img === 'bot' ? shA : shB, prev); out.style.zIndex = 1;
    if (tr === 'push') { inn.style.transform = `translateX(${(1 - p) * 100}%)`; out.style.transform = `translateX(${-p * 30}%)`; out.style.opacity = 1 - p * 0.6; }
    if (tr === 'back') { inn.style.transform = `translateX(${-(1 - p) * 100}%)`; out.style.transform = `translateX(${p * 30}%)`; out.style.opacity = 1 - p * 0.6; }
    if (tr === 'up') { inn.style.transform = `translateY(${(1 - p) * 100}%)`; out.style.transform = `translateY(${-p * 25}%)`; out.style.opacity = 1 - p * 0.6; }
  }
}
const K = 600 / 390; // снимок 390 → экран 600
function cursor(G) {
  const vis = CURVIS.find(([a, b]) => G >= a && G < b);
  if (vis) {
    let x = CUR[0][1], y = CUR[0][2];
    const pts = CUR.filter((c) => c[0] >= vis[0] - 0.01 && c[0] <= vis[1] + 0.01);
    if (pts.length) {
      x = pts[0][1]; y = pts[0][2];
      for (let i = 1; i < pts.length; i++) {
        const [tb, xb, yb] = pts[i], ta = Math.max(pts[i - 1][0], tb - 0.85);
        if (G >= ta) { const p = E(seg(G, ta, tb)); x = lerp(pts[i - 1][1], xb, p); y = lerp(pts[i - 1][2], yb, p); }
      }
    }
    let s = 1; CLICKS.forEach((c) => { s *= press(G, c); });
    const a = E(seg(G, vis[0], vis[0] + 0.25)) * (1 - seg(G, vis[1] - 0.2, vis[1]));
    show(cursorEl, a); cursorEl.style.transform = `translate(${x * K}px,${y * K}px) scale(${s})`;
    CLICKS.forEach((c, i) => {
      if (G >= c && G < c + 0.45) {
        const r = ripEls[i] || (ripEls[i] = el('div', 'ripple', $('#ripples')));
        const q = E(seg(G, c, c + 0.42)); show(r, 1 - q);
        r.style.transform = `translate(${x * K}px,${y * K}px) scale(${1 + 1.4 * q})`;
      }
    });
  }
  HL.forEach((h, i) => {
    if (G >= h.t0 && G < h.t1) {
      const e = hlEls[i] || (hlEls[i] = el('div', 'hl', $('#hls')));
      const a = E(seg(G, h.t0, h.t0 + 0.18)) * (1 - seg(G, h.t1 - 0.12, h.t1));
      show(e, a); Object.assign(e.style, { left: h.x * K + 'px', top: h.y * K + 'px', width: h.w * K + 'px', height: h.h * K + 'px' });
    }
  });
}
function headline(G) {
  const h = HEAD.find((x) => G >= x.t0 && G < x.t1); if (!h) return;
  const pill = $('#pill'), hd = $('#head');
  const pa = E(seg(G, h.t0, h.t0 + 0.3));
  show(pill, pa); pill.style.transform = `translateY(${(1 - pa) * 16}px)`; pill.querySelector('span').textContent = h.pill;
  const key = h.pill + h.lines.join('|');
  if (hd._key !== key) {
    hd._key = key;
    hd.innerHTML = h.lines.map((ln) => {
      let s = ln; h.acc.forEach((a) => { s = s.replace(a, `<span class="acc"${a === 'iki' ? ' style="text-transform:none"' : ''}>${a}</span>`); });
      return `<span class="ln"><span>${s}</span></span>`;
    }).join('');
  }
  show(hd);
  [...hd.querySelectorAll('.ln>span')].forEach((s, i) => {
    const p = E(seg(G, h.t0 + 0.05 + i * 0.08, h.t0 + 0.4 + i * 0.08));
    s.style.transform = `translateY(${(1 - p) * 105}%)`;
  });
}
function captions(G) {
  let c = null;
  for (const n in TL.lines) {
    const ln = TL.lines[n];
    if (G < ln.t - 0.05 || G > ln.t + ln.d + 0.3) continue;
    ln.chunks.forEach((ch, i) => { if (G >= ch.s - 0.08) c = { ch, keys: ln.keys, n, i }; });
  }
  if (!c) return;
  const cap = $('#cap'); const key = c.n + ':' + c.i;
  if (cap._key !== key) {
    cap._key = key;
    let s = c.ch.text;
    c.keys.forEach((k) => { if (s.includes(k)) s = s.replace(k, `<mark><b></b>${k}</mark>`); });
    cap.innerHTML = `<span class="in">${s}</span>`;
  }
  show(cap);
  const p = E(seg(G, c.ch.s - 0.08, c.ch.s + 0.1));
  cap.firstChild.style.transform = `translateY(${(1 - p) * 18}px)`; cap.firstChild.style.opacity = p;
  const mp = E(seg(G, c.ch.s + 0.02, c.ch.s + 0.2)); cap.querySelectorAll('mark').forEach((mk) => { mk.querySelector('b').style.transform = `scaleX(${mp})`; mk.style.color = mp > 0.45 ? '#0b1a14' : '#F2F1EE'; });
}
const SEC = T(['ВСТУПЛЕНИЕ', 'ВСТУПЛЕНИЕ', 'ВСТУПЛЕНИЕ', 'ШАГ 1 / 3', 'ШАГ 2 / 3', 'ШАГ 3 / 3', 'КАРТА', 'ПЛАН', 'КАЖДЫЙ ДЕНЬ', 'ИКИ', 'ДРУЗЬЯ', 'ДОСТУП', 'СТАРТ'], ['INTRO', 'INTRO', 'INTRO', 'STEP 1 / 3', 'STEP 2 / 3', 'STEP 3 / 3', 'MAP', 'PLAN', 'EVERY DAY', 'IKI', 'FRIENDS', 'ACCESS', 'START']);
function hud(G, k) {
  $('#hTR').textContent = `${String(k).padStart(2, '0')} / 13 · ${SEC[k - 1]}`;
  const f = Math.floor(G * 30);
  $('#hBL').textContent = `● ${String(Math.floor(G / 60)).padStart(2, '0')}:${String(Math.floor(G % 60)).padStart(2, '0')}:${String(f % 30).padStart(2, '0')}`;
  $('#prog i').style.transform = `scaleX(${G / TL.end})`;
  $('#bg').style.transform = `translate(${Math.sin(G * 0.13) * 40}px,${Math.cos(G * 0.11) * 30}px)`;
}
function grain(G) {
  const f = Math.floor(G * 30);
  $('#grain').style.transform = `translate(${Math.floor(hash(f) * 256)}px,${Math.floor(hash(f + 7) * 256)}px)`;
}

// ── сцены с дополнительными элементами ──────────────────────────────────
function scene(G, k) {
  const s0 = SC(k).start, s1 = SC(k).end;
  if (k === 1 && G >= RW - 0.1) {
    const p = seg(G, RW, RW + RWS.length * 0.1);
    show(clock, E(seg(G, RW - 0.1, RW + 0.1)));
    const m = Math.round(p * 10);
    clock.textContent = `−${String(m).padStart(2, '0')}:00`;
    tf(clock, 760, 520);
  }
  if (k === 2 || (k === 3 && G < s0 + 0.7)) {
    const gather = k === 3 ? G - s0 : -1;
    chips.forEach((c, i) => {
      const bx = 70 + hash(i) * 720, by = (i % 2 ? 1190 + hash(i + 50) * 190 : 470 + hash(i + 50) * 220); let z = -500 + hash(i + 9) * 600;
      let x = bx + Math.sin(G * 0.5 + i) * 30, y = by + Math.cos(G * 0.4 + i * 1.3) * 26;
      let sc = 1, a = 0.35 + 0.65 * (z + 500) / 600;
      const enter = E(seg(G, SC(2).start + i * 0.04, SC(2).start + 0.5 + i * 0.04)); a *= enter;
      if (gather >= 0) { const p = sp(gather - i * 0.02, 9); x = lerp(x, 310, p); y = lerp(y, 618, p); sc = 1 - p; z = lerp(z, 0, p); }
      show(c, a); c.style.transform = `translate3d(${x}px,${y}px,${z}px) scale(${sc}) rotateY(${Math.sin(G * 0.3 + i) * 12}deg)`;
    });
  }
  if (k === 2) {
    show(kin);
    kinW.forEach((w, i) => {
      const t0 = K1 + i * 0.3, p = seg(G, t0, t0 + 0.2);
      w.style.display = 'inline-block'; w.style.opacity = G >= t0 ? 1 : 0;
      w.style.transform = `scale(${lerp(1.4, 1, E(p))})`;
    });
    const pm = seg(G, K2, K2 + 0.22);
    moe.style.opacity = G >= K2 ? 1 : 0; moe.style.transform = `scale(${lerp(1.3, 1, E(pm))})`;
    const mb = E(seg(G, K2 + 0.04, K2 + 0.24)); moeB.style.transform = `scaleX(${mb})`; moe.style.color = mb > 0.45 ? '#0b1a14' : '#F2F1EE';
  }
  if (k === 3) {
    show(svg);
    const p1 = E(seg(G, P1a, P1b)), p2 = seg(G, P2a, P2b);
    pl1.setAttribute('y2', lerp(640, 1230, p1));
    pl2.setAttribute('y2', lerp(1250, 1390, p2)); pl2.style.opacity = p2 > 0 ? 0.8 : 0;
    const tipY = p2 > 0 ? lerp(1250, 1390, p2) : lerp(640, 1230, p1);
    show(dot); dot.style.transform = `translate(330px,${tipY}px) scale(${E(seg(G, s0 + 0.35, s0 + 0.6))})`;
    nds.forEach((n, i) => { const t = lerp(P1a, P1b, (NODES[i] - 640) / 590); const q = sp(G - t, 18); n.style.opacity = q; n.setAttribute('transform', `translate(330 ${NODES[i]}) scale(${q}) translate(-330 ${-NODES[i]})`); });
    nlabels.forEach((e, i) => { const t = lerp(P1a, P1b, (NODES[i] - 640) / 590); const q = E(seg(G, t, t + 0.3)); show(e, q); e.style.transform = `translateX(${(1 - q) * -30}px)`; });
    const q = E(seg(G, P2b - 0.2, P2b + 0.2)); show(nmore, q);
  }
  if (k === 5 && G >= LENS) {
    const q = sp(G - LENS, 13);
    show(lens, q); lens.style.backgroundImage = `url(${SHOT('time')})`;
    lens.style.backgroundSize = `${1170 * 0.5}px auto`; lens.style.backgroundPosition = `-15px ${-(T(324, 341) * 3 * 0.5) + 44}px`;
    tf(lens, lerp(300, 440, q), lerp(1050, 1290, q), `rotateX(${(1 - q) * 30}deg) scale(${lerp(0.6, 1, q)})`);
  }
  if (k === 6) {
    if (G >= TSTAR && G < FLIP) { const q = sp(G - TSTAR, 14); show(star, q); star.style.transform = `translate(${352 * K}px,${T(528, 508) * K}px) scale(${q})`; }
    const n = G < TA ? 0 : G < TB ? 1 : G < FLIP ? 2 : Math.min(9, 2 + Math.floor((G - FLIP) / 0.16) + 1);
    const done = n >= 9;
    show(qcount, E(seg(G, s0 + 0.3, s0 + 0.6))); qcount.textContent = `${T('ОТВЕТЫ', 'ANSWERS')} ${n} / 9${done ? ' ✓' : ''}`;
    qcount.style.borderColor = done ? '#3EF0A0' : 'rgba(62,240,160,.5)';
  }
  if (k === 7) {
    // кристалл крупно, потом в угол
    const q = sp(G - G7, 7);
    show(ring, (1 - seg(G, G7, G7 + 0.9)) * (G >= G7 ? 1 : 0)); ring.style.transform = `scale(${lerp(0.4, 2.6, E(seg(G, G7, G7 + 0.9)))})`;
    plates.forEach((pl, i) => {
      const t = PLT + i * 0.18; if (G < t) return;
      const p = sp(G - t, 15);
      show(pl, clamp(p * 1.4)); tf(pl, lerp(700, 594, p), 700 + i * 168, `rotateY(${lerp(-48, -10, p)}deg) rotateX(${lerp(18, 0, p)}deg)`);
    });
    tags7.forEach((tg, i) => { const t = TAGS + i * 0.55; if (G < t) return; const p = sp(G - t, 16); show(tg, p); tf(tg, 600, 1220 + i * 96, `scale(${lerp(0.8, 1, p)})`); });
  }
  if (k === 8) {
    const n = G < T4 ? 0 : Math.round(4 * E(seg(G, T4, T4 + 0.5)));
    if (G >= T4 - 0.05) { show(bigNum, E(seg(G, T4 - 0.05, T4 + 0.15))); bigNum.textContent = n; } tf(bigNum, 700, 600);
    show(tagW, E(seg(G, s0 + 0.3, s0 + 0.6))); tf(tagW, 712, 948);
    bars.forEach((b, i) => { const t = T4 + 0.15 + i * 0.09; const p = E(seg(G, t, t + 0.45)); show(b, G >= t ? 1 : 0); b.style.width = 140 + i * 60 + 'px'; tf(b, 706, 1050 + i * 64, `scaleX(${p})`); });
  }
  if (k === 9 && G >= TTG) {
    const p = E(seg(G, TTG, TTG + 0.2));
    show(tgl); Object.assign(tgl.style, { left: T(296, 293) * K + 'px', top: T(351, 321) * K + 'px', width: 42 * K + 'px', height: 26 * K + 'px' });
    knob.style.left = lerp(4, 42 * K - 36, p) + 'px';
    const q = sp(G - TTG - 0.05, 14), n = G >= TTG + 0.32 ? 3 : 2;
    show(streak, q); streak.textContent = T(`СЕРИЯ · ${n} ДН.`, `STREAK · ${n} DAYS`); tf(streak, 650, 1300, `scale(${lerp(0.7, 1, q) * (G >= TTG + 0.32 ? lerp(1.12, 1, E(seg(G, TTG + 0.32, TTG + 0.55))) : 1)})`);
  }
  if (k === 10 && G >= TV) {
    const q = sp(G - TV, 14);
    show(waveBox, q); tf(waveBox, 0, (1 - q) * 40);
    show(tagV, q);
    waves.forEach((w, i) => { const h = 18 + 70 * Math.abs(Math.sin(G * 7 + i * 0.7) * Math.sin(G * 3.1 + i * 1.9)); w.style.height = h + 'px'; w.style.top = 65 - h / 2 + 'px'; });
  }
  if (k === 11) {
    const a = sp(G - F1, 11), b = sp(G - F2, 11);
    show(cA, clamp(a * 1.5)); tf(cA, lerp(-560, 110, a), 600, `rotateY(${lerp(40, 16, a)}deg)`);
    if (G >= F2) { show(cB, clamp(b * 1.5)); tf(cB, lerp(1100, 610, b), 740, `rotateY(${lerp(-50, -14, b)}deg) rotateZ(3deg)`); }
  }
  if (k === 12 || (k === 13 && G < C0 + 0.4)) {
    const col = k === 13 ? E(seg(G, C0, C0 + 0.35)) : 0;
    [[pr1, PR1, 80, 1], [pr2, PR2, 560, -1]].forEach(([e, t, x, d]) => {
      if (G < t) return; const p = sp(G - t, 13);
      show(e, clamp(p * 1.4) * (1 - col));
      tf(e, lerp(x, 320, col), lerp(820, 740, col) + (1 - p) * 90, `rotateY(${lerp(d * 50, d * 10, p)}deg) scale(${1 - col})`);
    });
  }
  if (k === 13) {
    // точка → кнопка (морф), касание, логотип
    const m = E(seg(G, CB - 0.05, CB + 0.4));
    show(cta); const w = lerp(44, 700, m), h = lerp(44, 120, m);
    Object.assign(cta.style, { width: w + 'px', height: h + 'px', left: 540 - w / 2 + 'px', top: lerp(1000, 1150, m) - h / 2 + 60 + 'px' });
    cta.style.transform = `scale(${press(G, CK)})`; ctaT.style.opacity = seg(G, CB + 0.25, CB + 0.4);
    if (G < CK + 0.5) {
      const cp = E(seg(G, CB + 0.05, CK)); show(cur2, (1 - seg(G, CK + 0.3, CK + 0.5)));
      tf(cur2, lerp(820, 600, cp), lerp(1460, 1218, cp), `scale(${press(G, CK)})`);
      if (G >= CK) { const q = E(seg(G, CK, CK + 0.42)); show(rip2, 1 - q); tf(rip2, 600, 1218, `scale(${1 + 1.4 * q})`); }
    }
    [[chip9, C9, 250], [chip10, C10, 590]].forEach(([e, t, x]) => { if (G < t) return; const p = sp(G - t, 16); show(e, p); tf(e, x, 1330, `scale(${lerp(0.8, 1, p)})`); });
    if (G >= CL) {
      show(logo);
      logoL.forEach((s, i) => { const p = E(seg(G, CL + i * 0.06, CL + 0.4 + i * 0.06)); s.style.transform = `translateY(${(1 - p) * 60}px)`; s.style.opacity = p; });
      logoSweep.style.transform = `translateX(${lerp(-120, 120, seg(G, CL + 1.0, CL + 1.7))}%)`;
    }
  }
}

// ── кристаллы (three.js) ────────────────────────────────────────────────
let R3 = null;
window.initGL = function () {
  const THREE = window.THREE;
  const renderer = new THREE.WebGLRenderer({ canvas: $('#gl'), alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1); renderer.setSize(1080, 1920, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene3 = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(30, 1080 / 1920, 10, 20000);
  cam.position.set(0, 0, (1920 / 2) / Math.tan(15 * Math.PI / 180));
  scene3.add(new THREE.HemisphereLight(0xdfffee, 0x0b2a1e, 1.1));
  const key = new THREE.DirectionalLight(0xffffff, 2.4); key.position.set(-1, 1.4, 1.2); scene3.add(key);
  const rim = new THREE.DirectionalLight(0x3ef0a0, 2.2); rim.position.set(1.2, -0.3, -1); scene3.add(rim);
  const fill = new THREE.DirectionalLight(0xffb340, 0.5); fill.position.set(1, 0.2, 1); scene3.add(fill);
  const pts = [[0, 1.7], [1, 0.25], [1, -0.05], [0, -1.9]].map(([x, y]) => new THREE.Vector2(x, y));
  const geo = new THREE.LatheGeometry(pts, 6);
  const mat = new THREE.MeshPhysicalMaterial({ color: 0x35e8a2, emissive: 0x0a5a3a, emissiveIntensity: 0.55, roughness: 0.16, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.1, flatShading: true });
  const gems = [0, 1, 2].map(() => { const m = new THREE.Mesh(geo, mat); scene3.add(m); return m; });
  R3 = { renderer, scene3, cam, gems };
};
function gemsAt(G, k) {
  const out = [];
  if (k === 3) {
    const t = lerp(P1a, P1b, 1); const q = sp(G - t, 12);
    if (q > 0) out.push({ x: 330, y: 1200, size: 70 * q, rot: G * 1.4 });
  }
  if (k === 7) {
    const q = sp(G - G7, 8), m = E(seg(G, G7b - 0.3, G7b + 0.5));
    const spin = G7 + (1 - Math.exp(-(G - G7) * 2.2)) * 7 + (G - G7) * 0.6;
    out.push({ x: lerp(540, 880, m), y: lerp(960, 470, m), size: lerp(380 * q, 130, m), rot: spin });
  }
  if (k === 13 && G >= CL) {
    logoL.forEach((s, i) => {
      if (i === 1) return; const r = s.getBoundingClientRect();
      const t = CL + 0.3 + (i ? 0.12 : 0); const p = sp(G - t + 0.25, 12);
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
    const s = g.size / 3.6; m.scale.set(s, s, s);
    m.position.set(g.x - 540, 960 - g.y, 0); m.rotation.set(0.18, g.rot, 0.05);
  });
  R3.renderer.render(R3.scene3, R3.cam);
}

// ── главный вход ─────────────────────────────────────────────────────────
if (LANG === 'en') { $('#hTL').textContent = 'iki · how-to'; $('#bot .msg').textContent = 'Hi! Nine questions — and you will see your strengths and your direction.'; $('#bot .start').textContent = 'START'; document.documentElement.lang = 'en'; }
window.seek = function (G) {
  ALL.forEach((e) => { e._v = false; });
  const k = Math.max(1, TL.scenes.findIndex((s) => G >= s.start && G < s.end) + 1 || TL.scenes.length);
  hud(G, k); phone(G); screen(G); cursor(G); headline(G); captions(G); scene(G, k); grain(G);
  ALL.forEach((e) => { e.style.display = e._v ? '' : 'none'; });
  const gl = $('#gl'); gl.style.display = 'none'; gems(G, k);
};
// зерно: один раз шум, каждый кадр — новый сдвиг
(function () {
  const c = $('#grain'), x = c.getContext('2d'), d = x.createImageData(c.width, c.height);
  let s = 1; for (let i = 0; i < d.data.length; i += 4) { s = (s * 16807) % 2147483647; const v = s & 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
  x.putImageData(d, 0, 0);
})();
window.ready = Promise.all([
  document.fonts.ready,
  ...SHOTS.map((n) => new Promise((r) => { const i = new Image(); i.onload = i.onerror = r; i.src = SHOT(n); IMGS[n] = i; })),
  new Promise((r) => { const w = () => (R3 ? r() : setTimeout(w, 50)); w(); }),
]).then(() => { window.seek(0); return document.fonts.ready; });
