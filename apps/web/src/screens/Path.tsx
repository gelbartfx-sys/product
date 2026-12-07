import { useEffect, useState, type ReactNode } from 'react';
import {
  DAYS, MINUTES, PROFILE_TEXT, questions, sessionsFor,
  type Answer, type Guide, type JourneyView, type Level, type Load, type PlanWeek, type Profile,
} from '@karta/core';
import { api, type Product } from '../api';
import { useApp, scrollTop } from '../ctx';
import { Choice, Count, Icon, ListenButton, Ring, Scale, Sheet, Spinner, StepBar, Toggle, st } from '../components';
import { Bars, Facts, Heat, Level3, Meter, Metric, Week7, WeekStrip } from '../viz';
import { DEMO, haptic, shareLink, tg } from '../tg';
import { drawCard } from '../card';
import { demoCreator } from '../demo';
import { Buddy } from '../buddy';
import { takeLink } from '../deeplink';

/*
 * «Мой путь» — один экран, который показывает текущий шаг:
 * оффер → мост → профиль → тесты → карта → направление | оплата | цель → план → трекер → итог.
 * На каждом шаге — показатели из реальных данных, у каждого блока есть подробный экран по касанию,
 * и одно главное действие.
 */

type WithResult = Extract<JourneyView, { result: unknown }>;
type WithGoals = Extract<JourneyView, { goals: unknown }>;
type WithPlan = Extract<WithGoals, { plan: unknown }>;
type WithPreview = Extract<WithGoals, { preview: unknown }>;
type Strength = WithResult['result']['strengths'][number];

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** «Собираем карту» показываем один раз — сразу после последнего теста, а не при каждом входе. */
let justTested = false;
/** «Было → стало» уже показали на экране оплаты следующей цели — на экране цели не повторяем. */
let shownOnPaywall = false;

/** Что будет в плане при выбранном уровне: занятий за 4 недели и минут в первую неделю. */
function planTotals(p: Profile, level: Level) {
  const loads = [0, 0, 0, 0];
  const per = [1, 2, 3, 4].map((w) => sessionsFor(p, { level, loads }, w));
  return { sessions: per.reduce((a, b) => a + b, 0), tasks: 8, minWeek: p.minutes * per[0] };
}

/** Самая длинная серия дней подряд с отметками. */
function bestRun(days: number[]) {
  let best = 0, cur = 0;
  for (const v of days) { cur = v > 0 ? cur + 1 : 0; best = Math.max(best, cur); }
  return best;
}

/** «Назад» на шаге: возвращает к предыдущему экрану пути. */
function StepNav({ onBack }: { onBack: () => void }) {
  const { t } = useApp();
  return <button className="pill back stepnav" onClick={() => { haptic(); onBack(); scrollTop(); }}>← {t.back}</button>;
}

/* ---------- 0. Оффер и мост: согласованное обещание из ролика ---------- */

/** Ситуация, выбранная карточкой на оффере: «Есть своё дело» → потолок, «Ищешь себя» → не понимаю, чем заниматься. */
let presetSituation: number | undefined;
const WHO_SITUATION = [2, 0];

export function Offer({ onStart }: { onStart: () => void }) {
  const { t } = useApp();
  const [phase, setPhase] = useState<'offer' | 'bridge'>('offer');
  const o = t.offer;
  const b = t.bridge;
  if (phase === 'bridge') {
    return (
      <div key="bridge" className="screen offer">
        <StepNav onBack={() => setPhase('offer')} />
        <h1 className="tile-in" style={st(0)}>{b.title}</h1>
        <p className="lead tile-in" style={st(1)}>{b.lead}</p>
        <ol className="road">
          {b.steps.map(([title, text, time], i) => (
            <li key={title} className="tile-in" style={st(i + 2)}>
              <span className="road-n">{i + 1}</span>
              <span className="road-body"><b>{title}</b><span>{text}</span></span>
              <span className="chip-time">{time}</span>
            </li>
          ))}
        </ol>
        <button className="btn primary emerald wide tile-in" style={st(5)} onClick={() => { haptic(); onStart(); }}>{b.cta}</button>
      </div>
    );
  }
  return (
    <div key="offer" className="screen offer">
      <div className="hero-buddy tile-in" style={st(0)}><Buddy size={150} track tappable /></div>
      <h1 className="tile-in" style={st(1)}>{o.title}</h1>
      <p className="lead tile-in" style={st(2)}>{o.sub}</p>
      <div className="who">
        {o.who.map(([icon, text], i) => (
          <button key={text} className="who-row tile-in" style={st(i + 3)} onClick={() => { haptic(); presetSituation = WHO_SITUATION[i]; void api.event('offer_cta', { who: i }); setPhase('bridge'); scrollTop(); }}>
            <span className="mt-ico mint"><Icon name={icon} size={16} /></span>
            <b>{text}</b>
            <span className="who-go" aria-hidden>›</span>
          </button>
        ))}
      </div>
      <button className="btn primary emerald wide tile-in" style={st(5)} onClick={() => { haptic(); void api.event('offer_cta'); setPhase('bridge'); scrollTop(); }}>{o.cta}</button>
      <p className="note center tile-in" style={st(6)}>{o.note}</p>
    </div>
  );
}

/* ---------- 1. Профиль и ритм: по вопросу на экран ---------- */

export function ProfileStep() {
  const { t, state, setState, act } = useApp();
  const P = PROFILE_TEXT[state.user.lang];
  // порядок: ситуация, чем занят, минуты, дни, дата рождения, самочувствие. Ситуацию могла задать карточка оффера.
  const [p, setP] = useState<{ situation?: number; sphere?: number; minutes?: number; days?: number }>(() => ({ situation: presetSituation }));
  const [i, setI] = useState(presetSituation === undefined ? 0 : 1);
  const DATE = 4;
  const hasDate = !!state.user.birthDate;
  const [date, setDate] = useState('');
  const [consent, setConsent] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const advance = () => { setTimeout(() => { setI((x) => (x + 1 === DATE && hasDate ? DATE + 1 : x + 1)); scrollTop(); }, 240); };
  const back = () => setI(i - 1 === DATE && hasDate ? DATE - 1 : i - 1);
  const w = t.profile.why;
  const why = [w.situation, w.sphere, w.minutes, w.days, t.profile.dateWhy, w.mood][i];

  const saveDate = async () => {
    setBusy(true);
    setErr('');
    try {
      setState(await api.profile({ birthDate: date, consent: true }));
      haptic('success');
      setI(DATE + 1);
      scrollTop();
    } catch (e) {
      setErr((e as { body?: { message?: string } }).body?.message ?? t.error);
      haptic('error');
    } finally {
      setBusy(false);
    }
  };

  const qs: [string, string[], (n: number) => void][] = [
    [P.situation.q, P.situation.o, (n) => setP({ ...p, situation: n })],
    [P.sphere.q, P.sphere.o, (n) => setP({ ...p, sphere: n })],
    [P.minutes.q, P.minutes.o, (n) => setP({ ...p, minutes: MINUTES[n] })],
    [P.days.q, P.days.o, (n) => setP({ ...p, days: DAYS[n] })],
  ];
  const current = [p.situation, p.sphere, p.minutes === undefined ? undefined : MINUTES.indexOf(p.minutes), p.days === undefined ? undefined : DAYS.indexOf(p.days)];

  return (
    <div className="screen">
      {i > 0 && <StepNav onBack={back} />}
      <StepBar i={1} labels={t.steps.pre} why={why} />
      <div className="dots">{Array.from({ length: 6 }, (_, n) => <span key={n} className={n <= i ? 'on' : ''} />)}</div>
      <div key={i}>
        {i === DATE && (
          <>
            <h2 className="rise" style={st(0)}>{t.profile.dateTitle}</h2>
            <div className="tile tile-in" style={st(1)}>
              <label className="field">
                <span>{t.profile.date}</span>
                <span className="date-wrap">
                  <input type="date" value={date} data-empty={date ? undefined : '1'} max={new Date().toISOString().slice(0, 10)} min="1900-01-01" onChange={(e) => setDate(e.target.value)} />
                  {!date && <span className="date-ph">{t.profile.datePh}</span>}
                </span>
              </label>
              <div className="consent">
                <span>{t.profile.consent}</span>
                <Toggle on={consent} label={t.profile.consent} onChange={() => { haptic(); setConsent(!consent); }} />
              </div>
            </div>
            {err && <p className="note err">{err}</p>}
            <button className="btn primary wide tile-in" style={st(2)} disabled={!date || !consent || busy} onClick={saveDate}>{t.profile.next}</button>
          </>
        )}
        {i < DATE && (
          <>
            <h2 className="rise" style={st(0)}>{qs[i][0]}</h2>
            <Choice options={qs[i][1]} value={current[i]} onPick={(n) => { qs[i][2](n); advance(); }} />
          </>
        )}
        {i === 5 && (
          <>
            <section className="tile rhythm tile-in" style={st(0)}>
              <span className="kicker"><Icon name="calendar" size={14} />{t.profile.rhythm}</span>
              <Facts items={[
                [<Count key="m" value={p.minutes ?? 0} />, t.profile.perDay],
                [<Count key="d" value={p.days ?? 0} />, t.profile.perWeekDays],
                [<Count key="w" value={(p.minutes ?? 0) * (p.days ?? 0)} />, t.profile.perWeek],
              ]} i0={1} />
            </section>
            <h2 className="rise" style={st(4)}>{P.mood.q}</h2>
            <Scale lo={P.mood.lo} hi={P.mood.hi} onPick={async (mood) => {
              setBusy(true);
              await delay(200);
              await act({ type: 'profile', profile: { situation: p.situation!, sphere: p.sphere!, minutes: p.minutes!, days: p.days!, mood } });
              setBusy(false);
            }} />
            {busy && <Spinner label="" />}
          </>
        )}
      </div>
    </div>
  );
}

/* ---------- 2. Тесты: три блока по три вопроса, после блока — инсайт ---------- */

function TestsHead({ answered, total, blocks, shown }: { answered: number; total: number; blocks: JourneyView['tests']; shown: number }) {
  const { t } = useApp();
  return (
    <section className="tests-head tile-in" style={st(0)}>
      <Ring pct={Math.round((answered / total) * 100)} size={46} />
      <div className="th-body">
        <span className="th-main">{t.tests.answered(answered, total)}</span>
        <span className="muted">{t.tests.left(Math.ceil((total - answered) * 0.6))}</span>
      </div>
      <div className="th-blocks">
        {blocks.map((b, n) => (
          <span key={b.id} className={b.done ? 'th-b done' : n === shown ? 'th-b now' : 'th-b'} title={b.title}>
            {b.done ? <Icon name="check" size={13} /> : n + 1}
          </span>
        ))}
      </div>
    </section>
  );
}

export function TestsStep() {
  const { t, state, act, hold } = useApp();
  const v = state.journey;
  const lang = state.user.lang;
  const qs = questions(lang);
  const blockIdx = Math.max(0, v.tests.findIndex((b) => !b.done));
  const [phase, setPhase] = useState<'intro' | 'q' | 'insight'>(() => {
    const b = v.tests[blockIdx];
    return b.questions.some((q) => v.answers[q]) ? 'q' : 'intro';
  });
  const [shownBlock, setShownBlock] = useState(blockIdx);
  const [draft, setDraft] = useState<Answer>({ selected: [] });
  const [edit, setEdit] = useState<number | null>(null); // вернулись к уже отвеченному вопросу
  const [busy, setBusy] = useState(false);
  const k = t.tests;
  const total = v.tests.reduce((n, b) => n + b.questions.length, 0);
  const answered = Object.keys(v.answers).length;

  const block = v.tests[shownBlock];
  const qIdx = edit ?? block.questions.find((q) => !v.answers[q]);
  const q = qIdx === undefined ? null : qs[qIdx];
  // вернулись к вопросу — показываем сохранённый ответ, его можно поправить
  useEffect(() => {
    const saved = qIdx === undefined ? undefined : v.answers[qIdx];
    setDraft(saved ? structuredClone(saved) : { selected: [] });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qIdx, shownBlock]);
  const posInBlock = qIdx === undefined ? block.questions.length : block.questions.indexOf(qIdx as never);
  const count = draft.selected.length + (draft.own?.trim() ? 1 : 0);

  const toggle = (i: number) => {
    haptic();
    if (!q) return;
    if (draft.selected.includes(i)) setDraft({ ...draft, selected: draft.selected.filter((x) => x !== i), top: draft.top?.filter((x) => x !== i) });
    else if (!q.max || count < q.max) setDraft({ ...draft, selected: [...draft.selected, i] });
    else haptic('error');
  };
  const toggleTop = (i: number) => {
    haptic();
    const top = draft.top ?? [];
    if (top.includes(i)) setDraft({ ...draft, top: top.filter((x) => x !== i) });
    else if (top.length < (q?.top ?? 0)) setDraft({ ...draft, top: [...top, i] });
  };
  const submit = async () => {
    if (qIdx === undefined) return;
    haptic();
    setBusy(true);
    const last = posInBlock === block.questions.length - 1;
    // последний ответ переводит путь к результату — держим экран, пока человек читает инсайт
    if (last && shownBlock === v.tests.length - 1) hold('tests');
    const ok = await act({ type: 'answer', q: qIdx, answer: draft });
    setBusy(false);
    if (!ok) { hold(null); return; }
    scrollTop();
    if (last) { setEdit(null); setPhase('insight'); return; }
    // при правке идём к следующему уже отвеченному вопросу, иначе — к первому неотвеченному
    const nextQ = block.questions[posInBlock + 1];
    setEdit(edit !== null && nextQ !== undefined && v.answers[nextQ] ? nextQ : null);
  };
  const back = () => {
    if (phase === 'q' && posInBlock > 0) setEdit(block.questions[posInBlock - 1]);
    else if (phase === 'q') { setEdit(null); setPhase('intro'); }
    else if (phase === 'insight') { setEdit(block.questions[block.questions.length - 1]); setPhase('q'); }
    else if (shownBlock > 0) { setShownBlock(shownBlock - 1); setPhase('insight'); }
  };
  const autofill = async () => {
    setBusy(true);
    for (const b of v.tests) for (const qi of b.questions) {
      if (v.answers[qi]) continue;
      const rule = qs[qi];
      const n = Math.min(rule.max ?? 3, 3);
      await act({ type: 'answer', q: qi, answer: { selected: Array.from({ length: n }, (_, j) => j), top: rule.top ? [0] : undefined } });
    }
    justTested = true;
    setBusy(false);
  };
  const doneBlocks = v.tests.filter((b) => b.done).length;

  return (
    <div className="screen quiz">
      {!(phase === 'intro' && shownBlock === 0) && <StepNav onBack={back} />}
      <StepBar i={2} labels={t.steps.pre} why={block.why} />
      <TestsHead answered={answered} total={total} blocks={v.tests} shown={shownBlock} />
      <div key={`${shownBlock}-${phase}-${qIdx}`}>
        {phase === 'intro' && (
          <>
            <span className="kicker rise" style={st(1)}>{k.block(shownBlock + 1, v.tests.length)} · {k.meta}</span>
            <h1 className="rise" style={st(2)}>{block.title}</h1>
            <p className="lead rise" style={st(3)}>{block.why}</p>
            <button className="btn primary wide tile-in" style={st(4)} onClick={() => { haptic(); setPhase('q'); }}>{k.start}</button>
          </>
        )}
        {phase === 'q' && q && (
          <>
            <p className="muted rise" style={st(1)}>{k.progress(posInBlock + 1, block.questions.length)} · {block.title}</p>
            <h2 className="rise" style={st(2)}>{q.title}</h2>
            <p className="lead rise" style={st(3)}>{q.prompt}</p>
            <p className="note rise" style={st(4)}>{q.hint}{q.max ? ` ${k.max(q.max)}.` : ''}{q.top && !q.hint.includes('⭐') ? ` ${k.top(q.top)}.` : ''}</p>
            <div className="options col">
              {q.options.map((o, i) => {
                const on = draft.selected.includes(i);
                return (
                  <div key={i} className={on ? 'opt on row tile-in' : 'opt row tile-in'} style={st(i + 5)}>
                    <button className="opt-text" onClick={() => toggle(i)}><span>{o}</span></button>
                    {q.top && on && <button className={draft.top?.includes(i) ? 'star on' : 'star'} onClick={() => toggleTop(i)} aria-label="top">★</button>}
                  </div>
                );
              })}
              <input className="own" placeholder={k.own} value={draft.own ?? ''} maxLength={300} onChange={(e) => setDraft({ ...draft, own: e.target.value })} />
            </div>
            <div className="nav">
              <button className="btn primary grow" disabled={count === 0 || busy} onClick={submit}>{edit !== null ? k.save : k.next}</button>
            </div>
            {DEMO && demoCreator() && <button className="btn ghost wide" disabled={busy} onClick={autofill}>{k.autofill}</button>}
          </>
        )}
        {phase === 'insight' && (
          <section className="insight tile-in" style={st(1)}>
            <span className="kicker"><Icon name="spark" size={14} />{k.insight}</span>
            <p className="insight-text">{v.tests[shownBlock].insight}</p>
            <div className="insight-meter">
              <span className="muted">{k.blockDone(doneBlocks, v.tests.length)}</span>
              <Meter value={doneBlocks} max={v.tests.length} />
            </div>
            <button className={shownBlock < v.tests.length - 1 ? 'btn primary wide' : 'btn primary emerald wide'} onClick={() => {
              haptic();
              if (shownBlock < v.tests.length - 1) { setShownBlock(shownBlock + 1); setPhase('intro'); scrollTop(); }
              else { justTested = true; hold(null); }
            }}>{shownBlock < v.tests.length - 1 ? k.nextBlock(v.tests[shownBlock + 1].title) : k.toResult}</button>
          </section>
        )}
      </div>
    </div>
  );
}

/* ---------- 3. Карта: «собираем» → показатели, сильные стороны и зона роста ---------- */

function resultSpeech(v: WithResult) {
  return [
    ...v.result.strengths.flatMap((s) => [s.title, s.text, s.apply ?? '']),
    v.result.growth.title, v.result.growth.text ?? '', v.result.growth.tip ?? '',
  ].filter(Boolean).join('\n');
}

type Opened = { kind: 'strength'; n: number } | { kind: 'growth' };

function StrengthDetail({ s, n }: { s: Strength; n: number }) {
  const { t } = useApp();
  return (
    <>
      <span className="kicker rise" style={st(1)}><span className="num-badge">{n + 1}</span>{t.result.strength(n + 1)}</span>
      <p className="detail-lead rise" style={st(2)}>{s.text}</p>
      {s.echo && (
        <section className="tile tile-in" style={st(3)}>
          <span className="kicker"><Icon name="eye" size={14} />{t.result.fromAnswers}</span>
          <p className="echo">{s.echo}</p>
        </section>
      )}
      <section className="tile tile-in" style={st(4)}>
        <span className="kicker"><Icon name="bolt" size={14} />{t.result.apply}</span>
        {s.apply ? <p>{s.apply}</p> : <p className="locked-line"><Icon name="lock" size={14} />{t.result.applyLocked}</p>}
      </section>
    </>
  );
}

function GrowthDetail({ v }: { v: WithResult }) {
  const { t } = useApp();
  const g = v.result.growth;
  return (
    <>
      <span className="kicker rise" style={st(1)}><Icon name="anchor" size={14} />{t.result.growth}</span>
      {g.text ? <p className="detail-lead rise" style={st(2)}>{g.text}</p> : <p className="locked-line rise" style={st(2)}><Icon name="lock" size={14} />{t.result.growthLocked}</p>}
      {g.tip && (
        <section className="tile tile-in" style={st(3)}>
          <span className="kicker"><Icon name="bolt" size={14} />{t.result.tip}</span>
          <p>{g.tip}</p>
        </section>
      )}
    </>
  );
}

/** Карта: показатели и карточки; каждая карточка открывает подробный экран. */
export function MapView({ v, i0 = 2 }: { v: WithResult; i0?: number }) {
  const { t, state } = useApp();
  const [pick, setPick] = useState<Opened | null>(null);
  const prof = v.profile;
  if (pick) {
    const title = pick.kind === 'strength' ? v.result.strengths[pick.n].title : v.result.growth.title;
    return (
      <Sheet title={title} onClose={() => setPick(null)}>
        {pick.kind === 'strength' ? <StrengthDetail s={v.result.strengths[pick.n]} n={pick.n} /> : <GrowthDetail v={v} />}
      </Sheet>
    );
  }
  const answered = Object.keys(v.answers).length;
  return (
    <>
      <Facts i0={i0} items={[
        [`${answered}/9`, t.result.m.answers],
        [<Count key="s" value={v.result.strengths.length} />, t.result.m.strengths],
        [<Count key="w" value={prof ? prof.minutes * prof.days : 0} />, t.result.m.week],
        [`${prof?.mood ?? 0}/10`, t.result.m.mood],
      ]} />
      {v.result.strengths.map((s, n) => (
        <button key={s.title} className="card strength tile-in" style={st(i0 + 4 + n)} onClick={() => { haptic(); setPick({ kind: 'strength', n }); }}>
          <span className="kicker"><span className="num-badge">{n + 1}</span>{t.result.strength(n + 1)}<span className="go">›</span></span>
          <h3>{s.title}</h3>
          <p className="clamp">{s.text}</p>
          <span className="card-foot">
            {s.echo && <span className="chip"><Icon name="eye" size={12} />{t.result.fromAnswers}</span>}
            <span className={s.apply ? 'chip mint' : 'chip'}><Icon name={s.apply ? 'bolt' : 'lock'} size={12} />{t.result.apply}</span>
          </span>
        </button>
      ))}
      <button className="card growth tile-in" style={st(i0 + 7)} onClick={() => { haptic(); setPick({ kind: 'growth' }); }}>
        <span className="kicker"><Icon name="anchor" size={14} />{t.result.growth}<span className="go">›</span></span>
        <h3>{v.result.growth.title}</h3>
        {v.result.growth.text ? <p className="clamp">{v.result.growth.text}</p> : <p className="locked-line"><Icon name="lock" size={14} />{t.result.growthLocked}</p>}
      </button>
      {answered === 9 && <Reading i0={i0 + 8} />}
      {answered === 9 && !DEMO && state.user.invite.link && <ShareStrength title={v.result.strengths[0].title} text={v.result.strengths[0].text} i0={i0 + 9} />}
    </>
  );
}

/**
 * Карточка сильной стороны: рисуется в приложении, хранится на сервере по случайному ключу.
 * В Telegram — сторис (ссылка-виджет только у Premium) или отправка другу; в браузере — системное «Поделиться».
 */
function ShareStrength({ title, text, i0 }: { title: string; text: string; i0: number }) {
  const { t, state } = useApp();
  const k = t.share;
  const link = state.user.invite.link;
  const bot = link.match(/t\.me\/([^?]+)/)?.[1] ?? 'iki_path_bot';
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const canStory = !!tg?.shareToStory && (tg.isVersionAtLeast?.('7.8') ?? false);
  const make = () => drawCard({ kicker: k.kicker, title, text, cta: k.cta, foot: k.foot(bot) });
  const story = async () => {
    haptic();
    setErr('');
    setBusy(true);
    try {
      const { url } = await api.card(await make());
      const premium = !!tg?.initDataUnsafe.user?.is_premium;
      tg!.shareToStory!(url, { text: k.caption(title, link).slice(0, premium ? 2048 : 200), ...(premium ? { widget_link: { url: link, name: 'iki' } } : {}) });
      void api.event('card_story');
    } catch {
      setErr(k.failed);
    } finally {
      setBusy(false);
    }
  };
  const chat = async () => {
    haptic();
    setErr('');
    // вне Telegram — картинкой через системное «Поделиться», если браузер умеет файлы
    if (!tg && navigator.canShare) {
      try {
        const file = new File([await make()], 'iki.jpg', { type: 'image/jpeg' });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file], text: `${k.message(title)} ${link}` });
          void api.event('card_share');
          return;
        }
      } catch { /* закрыли окно — ниже обычная ссылка */ }
    }
    void shareLink(link, k.message(title));
    void api.event('card_chat');
  };
  return (
    <section className="tile share-card tile-in" style={st(i0)}>
      <span className="kicker"><Icon name="send" size={14} />{k.title}</span>
      <p className="muted">{k.lead}</p>
      <div className="share-actions">
        {canStory && <button className="btn primary emerald" disabled={busy} onClick={story}>{busy ? k.busy : k.story}</button>}
        <button className={canStory ? 'btn ghost' : 'btn primary emerald'} onClick={chat}>{k.chat}</button>
      </div>
      {err && <p className="note err">{err}</p>}
    </section>
  );
}

/** Подробный разбор: модель пишет его один раз под текущие ответы, дальше он открывается сразу. */
function Reading({ i0 }: { i0: number }) {
  const { t, state } = useApp();
  const k = t.reading;
  const [text, setText] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => { api.readingGet().then((r) => setText(r.text)).catch(() => undefined); }, []);
  if (!state.caps.chat) return null;
  const make = async () => {
    haptic();
    setErr('');
    setBusy(true);
    setOpen(true);
    let all = '';
    try {
      await api.readingMake((d) => { all += d; setText(all); });
      haptic('success');
    } catch {
      setErr(DEMO ? k.demo : k.failed);
      if (!all) { setText(null); setOpen(false); }
    } finally {
      setBusy(false);
    }
  };
  if (open && text) {
    return (
      <Sheet title={k.title} onClose={() => setOpen(false)}>
        <div className="reading">{renderReading(text)}</div>
        {busy && <p className="note center">{k.writing}</p>}
      </Sheet>
    );
  }
  return (
    <section className="card reading-card tile-in" style={st(i0)}>
      <span className="kicker"><Icon name="book" size={14} />{k.title}</span>
      <p>{text ? text.replace(/^##.*$/gm, '').trim().split(/\n\s*\n/)[0] : k.lead}</p>
      {busy ? <Spinner label={k.writing} /> : <button className="btn primary wide" onClick={() => (text ? (haptic(), setOpen(true)) : void make())}>{text ? k.open : k.make}</button>}
      {err && <p className="note err">{err}</p>}
    </section>
  );
}

/** Текст разбора: строки «## » — заголовки, пустая строка — новый абзац, «- » — пункты. */
function renderReading(text: string) {
  return text.split(/\n\s*\n/).map((block, i) => {
    const b = block.trim();
    if (b.startsWith('## ')) {
      const [h, ...rest] = b.split('\n');
      return <div key={i}><h3>{h.slice(3)}</h3>{rest.length ? <p>{rest.join(' ')}</p> : null}</div>;
    }
    if (/^[-•] /m.test(b)) return <ul key={i}>{b.split('\n').map((l) => l.replace(/^[-•]\s*/, '')).filter(Boolean).map((l) => <li key={l}>{l}</li>)}</ul>;
    return <p key={i}>{b}</p>;
  });
}

function Building() {
  const { t } = useApp();
  return (
    <div className="building">
      <Spinner label={t.building.title} />
      <ul className="build-lines">
        {t.building.lines.map((l, i) => (
          <li key={l} className="rise" style={{ animationDelay: `${i * 380}ms` }}><Icon name="check" size={14} />{l}</li>
        ))}
      </ul>
    </div>
  );
}

export function ResultStep() {
  const { t, state, act } = useApp();
  const v = state.journey as WithResult;
  const [building, setBuilding] = useState(justTested);
  useEffect(() => {
    justTested = false;
    if (!building) return;
    const id = setTimeout(() => setBuilding(false), 1900);
    return () => clearTimeout(id);
  }, [building]);
  if (building) {
    return (
      <div className="screen">
        <StepBar i={3} labels={t.steps.pre} why={t.building.sub} />
        <Building />
      </div>
    );
  }
  return (
    <div className="screen">
      <StepBar i={3} labels={t.steps.pre} why={t.result.lead} />
      <h1 className="rise" style={st(0)}>{t.result.title}</h1>
      <ListenButton text={resultSpeech(v)} />
      <MapView v={v} />
      <button className="btn primary emerald wide tile-in" style={st(10)} onClick={() => { haptic(); void act({ type: 'resultSeen' }); }}>{t.result.next} →</button>
    </div>
  );
}

/* ---------- 4. Направление и оплата: бесплатно — кто ты, платно — цель и путь к ней ---------- */

/** Выбор оплаты: одна цель разово или подписка на все следующие цели. */
export function PlanChoice({ i0 = 0, only }: { i0?: number; only?: 'map' | 'upgrade' }) {
  const { t, state, buy } = useApp();
  const pw = t.paywall;
  const [pick, setPick] = useState<Product>(only === 'upgrade' && state.user.paid ? 'coach' : 'map');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const onBuy = async () => {
    if (!tg && !DEMO) return setMsg(pw.disabled);
    setBusy(true);
    haptic();
    const ok = await buy(pick);
    setBusy(false);
    if (!ok) setMsg(pw.failed);
  };
  // only='map' — цикл уже оплачен разово: предлагаем продолжение без перерыва; 'upgrade' — уже есть подписка
  const opts = [
    { id: 'goal' as const, c: pw.goal, price: state.priceGoal },
    { id: 'map' as const, c: pw.sub, price: state.price },
    { id: 'coach' as const, c: pw.coach, price: state.priceCoach },
  ].filter((o) => !only || (only === 'map' ? o.id !== 'goal' : o.id === 'coach' || (o.id === 'map' && !state.user.paid)));
  return (
    <div className="plans">
      {opts.map((o, n) => (
        <button key={o.id} className={pick === o.id ? 'plan-card on tile-in' : 'plan-card tile-in'} style={st(i0 + n)} onClick={() => { haptic(); setPick(o.id); setMsg(''); }}>
          <span className="pc-head">
            <span className="pc-radio" aria-hidden />
            <b>{o.c.title}</b>
            {o.id === 'map' && <span className="pc-badge">{pw.sub.badge}</span>}
            {o.id === 'coach' && <span className="pc-badge voice">{pw.coach.badge}</span>}
            <span className="pc-price"><Count value={o.price} /> ⭐ <small>{o.c.price}</small></span>
          </span>
          <span className="pc-text">{o.c.text}</span>
          {o.id !== 'goal' && state.user.switchBonus > 0 && <span className="pc-bonus">{pw.bonus(state.user.switchBonus)}</span>}
        </button>
      ))}
      <button className="btn primary emerald wide tile-in" style={st(i0 + opts.length)} disabled={busy} onClick={onBuy}>{pw.buy[pick]}</button>
      {DEMO && !msg && <p className="note center">{pw.demo}</p>}
      {msg && <p className="note center err">{msg}</p>}
    </div>
  );
}

export function DirectionStep() {
  const { t, state } = useApp();
  const v = state.journey as WithResult;
  const d = t.direction;
  const pw = t.paywall;
  const [showMap, setShowMap] = useState(false);
  useEffect(() => { void api.event('paywall_view', { product: 'path' }); shownOnPaywall = true; }, []);
  if (showMap) {
    return (
      <Sheet title={t.result.title} onClose={() => setShowMap(false)}>
        <MapView v={v} i0={1} />
      </Sheet>
    );
  }
  const tot = v.profile ? planTotals(v.profile, 'medium') : null;
  const again = v.history.length > 0;
  return (
    <div className="screen">
      {again ? (
        <>
          <BeforeAfter v={v} />
          <h1 className="rise" style={st(1)}>{d.next}</h1>
          <p className="lead rise" style={st(1)}>{d.nextHook}</p>
        </>
      ) : (
        <>
          <section className="direction tile-in" style={st(0)}>
            <span className="kicker"><Icon name="compass" size={14} />{d.kicker}</span>
            <p className="direction-text">{v.direction}</p>
          </section>
          <p className="lead rise" style={st(1)}>{d.hook}</p>
        </>
      )}
      {tot && (
        <>
          <p className="q-small rise" style={st(2)}>{d.preview}</p>
          <Facts i0={2} items={[
            [<Count key="w" value={4} />, t.m.weeks],
            [<Count key="s" value={tot.sessions} />, t.m.sessions],
            [<Count key="t" value={tot.tasks} />, t.m.tasks],
            [<Count key="m" value={tot.minWeek} />, t.m.minWeek],
          ]} />
        </>
      )}
      <div className="receipt tile-in" style={st(6)}>
        <h2>{pw.title}</h2>
        <p className="r-lead">{pw.lead}</p>
        <ul className="r-items">{pw.items.map((x, n) => <li key={x} className="rise" style={st(n + 7)}>{x}</li>)}</ul>
      </div>
      <PlanChoice i0={8} />
      <button className="btn ghost wide tile-in" style={st(11)} onClick={() => { haptic(); setShowMap(true); }}>{d.back}</button>
    </div>
  );
}

/* ---------- 4б. Продление: доступ кончился посреди пути — прогресс на месте ---------- */

type WithFrozen = Extract<JourneyView, { frozen: unknown }>;

export function RenewStep() {
  const { t, state, openMenu } = useApp();
  const f = (state.journey as WithFrozen).frozen;
  return (
    <div className="screen">
      <section className="goal-head tile-in" style={st(0)}>
        <Ring pct={f.progress} size={68} />
        <span className="gh-body">
          <span className="m-label">{t.renew.title}</span>
          <span className="gh-goal">{f.goal}</span>
          <span className="muted">{t.renew.lead(f.progress, f.day)}</span>
        </span>
      </section>
      <p className="lead rise" style={st(1)}>{t.renew.hook}</p>
      <PlanChoice i0={2} />
      <button className="btn ghost wide tile-in" style={st(5)} onClick={() => { haptic(); openMenu('map'); }}>{t.direction.back}</button>
    </div>
  );
}

/* ---------- 5. Цель: три варианта под уровень и ритм ---------- */

function BeforeAfter({ v }: { v: JourneyView }) {
  const { t } = useApp();
  const last = v.history[v.history.length - 1];
  if (!last) return null;
  return (
    <section className="tile before-after tile-in" style={st(0)}>
      <span className="kicker"><Icon name="check" size={14} />{t.review.beforeAfter}</span>
      <p className="ba-goal">{last.goal}</p>
      <Facts items={[
        [`${last.progress}%`, t.track.progress],
        [`${last.moodFrom} → ${last.moodTo}`, t.track.mood],
        [t.review.ach[last.achieved], t.review.achieved.replace('?', '')],
      ]} />
    </section>
  );
}

const LEVEL_N: Record<Level, number> = { light: 1, medium: 2, ambitious: 3 };

export function GoalStep({ onDone }: { onDone?: () => void }) {
  const { t, state, act } = useApp();
  const v = state.journey as WithGoals;
  const [open, setOpen] = useState<Level | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const g = t.goal;
  const prof = v.profile!;
  const choose = async (level: Level) => {
    haptic();
    setBusy(true);
    const ok = await act({ type: 'goal', level, text: text.trim() || undefined });
    setBusy(false);
    if (ok) onDone?.();
  };
  return (
    <div className="screen">
      <StepBar i={1} labels={t.steps.post} why={g.why} />
      {!shownOnPaywall && <BeforeAfter v={v} />}
      <h1 className="rise" style={st(1)}>{g.title}</h1>
      <p className="lead rise" style={st(2)}>{g.lead(prof.minutes, prof.days)}</p>
      <p className="note rise" style={st(3)}>{v.direction}</p>
      {v.goals.map((o, n) => {
        const tot = planTotals(prof, o.level);
        return (
          <section key={o.level} className={open === o.level ? 'goal-card on tile-in' : 'goal-card tile-in'} style={st(n + 4)}
            onClick={() => { if (open !== o.level) { haptic(); setOpen(o.level); setText(''); } }}>
            <span className="goal-top"><span className={`lvl lvl-${o.level}`}>{g.levels[o.level]}</span><Level3 n={LEVEL_N[o.level]} /></span>
            <h3>{o.text}</h3>
            <p className="crit"><Icon name="target" size={14} />{g.criterion}: {o.criterion}</p>
            <span className="goal-stats">
              <span><b>{tot.sessions}</b> {t.m.sessions}</span>
              <span><b>{tot.tasks}</b> {t.m.tasks}</span>
              <span><b>{tot.minWeek}</b> {t.m.minWeek}</span>
            </span>
            {open === o.level && (
              <div className="goal-open rise">
                <input className="own" placeholder={g.own} value={text} maxLength={200} onChange={(e) => setText(e.target.value)} onClick={(e) => e.stopPropagation()} />
                <button className="btn primary wide" disabled={busy} onClick={(e) => { e.stopPropagation(); void choose(o.level); }}>{g.cta}</button>
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}

/* ---------- 6. План: компактно, неделя раскрывается по касанию ---------- */

export function Weeks({ weeks, current, onOpen }: { weeks: PlanWeek[]; current?: number; onOpen?: (id: string) => void }) {
  const { t } = useApp();
  const item = (id: string) => (onOpen ? { role: 'button', tabIndex: 0, onClick: () => { haptic(); onOpen(id); } } : {});
  const [open, setOpen] = useState<number | null>(current ?? null);
  return (
    <div className="weeks">
      {weeks.map((w, n) => {
        const done = w.sessionsDone + w.tasks.filter((x) => x.done).length;
        const total = w.sessions + w.tasks.length;
        return (
          <div key={w.n} className={open === w.n ? 'week on rise' : 'week rise'} style={st(n)}>
            <button className="week-head" onClick={() => { haptic(); setOpen(open === w.n ? null : w.n); }}>
              <span className={current === w.n ? 'week-n now' : 'week-n'}>{w.n}</span>
              <span className="week-body">
                <span className="week-focus">{w.focus}</span>
                <span className="week-sub">{t.plan.sessions(w.sessions)} · {w.tasks.length} {t.m.tasksN(w.tasks.length)}{current ? ` · ${done}/${total}` : ''}</span>
                {current !== undefined && <Meter value={done} max={total} tone={current === w.n ? 'accent' : 'mint'} />}
              </span>
              <span className="go" aria-hidden>{open === w.n ? '–' : '+'}</span>
            </button>
            {open === w.n && (
              <ul className="week-items">
                <li className={w.sessionsDone >= w.sessions ? 'done' : ''} {...item(`w${w.n}s`)}><Icon name="flame" size={14} /><span className="wi-text">{w.session} · {t.task.min(w.sessionGuide.minutes)} · {t.plan.sessions(w.sessions)}{current ? ` · ${w.sessionsDone}/${w.sessions}` : ''}</span>{onOpen && <span className="go">›</span>}</li>
                {w.tasks.map((x) => <li key={x.id} className={x.done ? 'done' : ''} {...item(x.id)}><Icon name={x.done ? 'check' : 'spark'} size={14} /><span className="wi-text">{x.text}</span>{onOpen && <span className="go">›</span>}</li>)}
              </ul>
            )}
          </div>
        );
      })}
    </div>
  );
}

function weekTotals(weeks: PlanWeek[], minutes: number) {
  return {
    sessions: weeks.reduce((a, w) => a + w.sessions, 0),
    tasks: weeks.reduce((a, w) => a + w.tasks.length, 0),
    minWeek: minutes * (weeks[0]?.sessions ?? 0),
  };
}

export function PlanStep() {
  const { t, state, act } = useApp();
  const v = state.journey as WithPreview;
  const [busy, setBusy] = useState(false);
  const [other, setOther] = useState(false);
  const [peek, setPeek] = useState<string | null>(null);
  if (other) return <GoalStep onDone={() => { setOther(false); scrollTop(); }} />;
  // до старта можно заглянуть в любую задачу: как её делать — видно заранее
  const peeked = peek && v.preview ? findTask(v.preview, peek) : null;
  if (peeked) return <Sheet title="" onClose={() => setPeek(null)}><TaskView item={peeked} goal={v.goal!.text} /></Sheet>;
  const tot = v.preview ? weekTotals(v.preview, v.profile!.minutes) : null;
  return (
    <div className="screen">
      <StepBar i={2} labels={t.steps.post} why={t.plan.why} />
      <section className="goal-summary tile-in" style={st(0)}>
        <span className="goal-top"><span className={`lvl lvl-${v.goal!.level}`}>{t.goal.levels[v.goal!.level]}</span><Level3 n={LEVEL_N[v.goal!.level]} /></span>
        <h2>{v.goal!.text}</h2>
        <p className="crit"><Icon name="target" size={14} />{t.goal.criterion}: {v.goal!.criterion}</p>
        <button className="pill" onClick={() => { haptic(); setOther(true); }}>{t.goal.change}</button>
      </section>
      {tot && (
        <Facts i0={1} items={[
          [<Count key="w" value={4} />, t.m.weeks],
          [<Count key="s" value={tot.sessions} />, t.m.sessions],
          [<Count key="t" value={tot.tasks} />, t.m.tasks],
          [<Count key="m" value={tot.minWeek} />, t.m.minWeek],
        ]} />
      )}
      <h3 className="rise" style={st(5)}>{t.plan.title}</h3>
      <p className="note rise" style={st(5)}>{t.plan.lead}</p>
      {v.preview && <Weeks weeks={v.preview} onOpen={setPeek} />}
      <button className="btn primary wide tile-in" style={st(7)} disabled={busy} onClick={async () => { haptic('success'); setBusy(true); await act({ type: 'start' }); setBusy(false); }}>{t.plan.start}</button>
    </div>
  );
}

/* ---------- задача по касанию: зачем, как сделать по шагам, совет, Ики ---------- */

interface Openable { id: string; text: string; done: boolean; guide: Guide; session: boolean; week: number }

/** Найти задачу плана по id: занятие недели (w2s) или разовую задачу (w2t1). */
export function findTask(weeks: PlanWeek[], id: string): Openable | null {
  for (const w of weeks) {
    if (id === `w${w.n}s`) return { id, text: w.session, done: w.sessionsDone >= w.sessions, guide: w.sessionGuide, session: true, week: w.n };
    const x = w.tasks.find((k) => k.id === id);
    if (x) return { id, text: x.text, done: x.done, guide: x.guide, session: false, week: w.n };
  }
  return null;
}

export function TaskView({ item, goal, onCheck }: { item: Openable; goal: string; onCheck?: () => void }) {
  const { t, state, openCoach } = useApp();
  const k = t.task;
  const g = item.guide;
  return (
    <div className="task">
      <span className="kicker rise" style={st(0)}>
        <Icon name={item.session ? 'flame' : 'spark'} size={14} />{item.session ? k.session : k.task} · {k.week(item.week)} · {k.min(g.minutes)}
      </span>
      <h2 className="rise" style={st(0)}>{item.text}</h2>
      <section className="tile task-why tile-in" style={st(1)}>
        <span className="m-label">{k.why}</span>
        <p>{g.why} {k.toGoal(goal)}</p>
      </section>
      <h3 className="rise" style={st(2)}>{k.how}</h3>
      <ol className="steps-list">
        {g.steps.map((x, n) => <li key={n} className="rise" style={st(3 + n)}><span className="sn">{n + 1}</span><span>{x}</span></li>)}
      </ol>
      <section className="tile task-tip tile-in" style={st(7)}>
        <span className="mt-ico amber"><Icon name="sun" size={15} /></span>
        <span><b>{k.tip}.</b> {g.tip}</span>
      </section>
      {onCheck && (
        <button className={item.done ? 'btn ghost wide tile-in' : 'btn primary emerald wide tile-in'} style={st(8)} onClick={onCheck}>
          {item.done ? k.undo : k.done}
        </button>
      )}
      <button className="coach-entry tile-in" style={st(9)} onClick={() => { haptic(); openCoach(k.askText(item.text)); }}>
        <Buddy size={34} />
        <span className="ce-body"><b>{state.user.coach ? k.ask : t.coach.entry}</b><span>{state.user.coach ? t.coach.entrySub : k.askTeaser}</span></span>
        <span className="go">›</span>
      </button>
    </div>
  );
}

/* ---------- 7. Трекер: цель, показатели, шаги на сегодня; каждый блок открывается подробно ---------- */

function WeekCheck({ week }: { week: number }) {
  const { t, act } = useApp();
  const [mood, setMood] = useState<number>();
  const [load, setLoad] = useState<Load>();
  const loads: Load[] = ['easy', 'ok', 'hard'];
  const w = t.weekly;
  return (
    <section className="tile weekcheck tile-in" style={st(2)}>
      <span className="kicker"><Icon name="calendar" size={14} />{w.title(week)}</span>
      <p className="muted-strong">{w.lead}</p>
      <p className="q-small">{w.mood}</p>
      <Scale value={mood} onPick={setMood} lo={t.scale.lo} hi={t.scale.hi} />
      <p className="q-small">{w.load}</p>
      <div className="seg">
        {loads.map((l) => <button key={l} className={load === l ? 'seg-b on' : 'seg-b'} onClick={() => { haptic(); setLoad(l); }}>{w.loads[l]}</button>)}
      </div>
      <button className="btn primary wide" disabled={!mood || !load} onClick={() => { haptic('success'); void act({ type: 'week', mood: mood!, load: load! }); }}>{w.cta}</button>
    </section>
  );
}

type Detail = 'progress' | 'streak' | 'sessions' | 'tasks' | 'mood' | 'plan' | 'map';

function TrackDetail({ kind, v, onOpen }: { kind: Detail; v: WithPlan; onOpen: (id: string) => void }) {
  const { t } = useApp();
  const p = v.plan;
  const d = t.track.d;
  const wl = p.weeks.map((w) => t.track.weekShort(w.n));
  if (kind === 'plan') return <Weeks weeks={p.weeks} current={p.week} onOpen={onOpen} />;
  if (kind === 'map') return <MapView v={v} i0={1} />;
  if (kind === 'progress') {
    return (
      <>
        <section className="tile detail-hero tile-in" style={st(1)}>
          <Ring pct={p.progress} size={84} />
          <div className="gh-body">
            <span className="mt-value big"><Count value={`${p.progress}%`} /></span>
            <span className="muted">{t.track.units(p.unitsDone, p.unitsTotal)} · {t.track.day(p.day)}</span>
          </div>
        </section>
        <p className="crit rise" style={st(2)}><Icon name="target" size={14} />{t.track.criterion}: {p.criterion}</p>
        <section className="tile tile-in" style={st(3)}>
          <p className="note">{d.progressLead}</p>
          <Bars tall now={p.week - 1} labels={wl}
            done={p.weeks.map((w) => w.sessionsDone + w.tasks.filter((x) => x.done).length)}
            planned={p.weeks.map((w) => w.sessions + w.tasks.length)} />
          <Legend />
        </section>
      </>
    );
  }
  if (kind === 'streak') {
    const active = p.daysDone.filter((x) => x > 0).length;
    return (
      <>
        <Facts i0={1} items={[
          [<Count key="s" value={p.streak} />, t.track.streakSub(p.streak)],
          [<Count key="b" value={bestRun(p.daysDone)} />, d.best],
          [<Count key="a" value={active} />, d.activeDays],
        ]} />
        <section className="tile tile-in" style={st(4)}>
          <span className="kicker"><Icon name="calendar" size={14} />{d.calendar}</span>
          <Heat days={p.daysDone} />
          <p className="note">{d.calLead}</p>
        </section>
      </>
    );
  }
  if (kind === 'sessions') {
    return (
      <>
        <Facts i0={1} items={[
          [`${p.sessionsDone}/${p.weeks.reduce((a, w) => a + w.sessions, 0)}`, t.m.sessions],
          [<Count key="m" value={p.minutes} />, t.profile.perDay],
        ]} />
        <section className="tile tile-in" style={st(3)}>
          <p className="note">{d.sessionsLead}</p>
          <Bars tall now={p.week - 1} labels={wl} done={p.weeks.map((w) => w.sessionsDone)} planned={p.weeks.map((w) => w.sessions)} />
          <Legend />
        </section>
        <ul className="plain-list">
          {p.weeks.map((w, n) => <li key={w.n} className="rise" style={st(n + 4)}><span className="week-n small">{w.n}</span>{w.session}<span className="muted">{w.sessionsDone}/{w.sessions}</span></li>)}
        </ul>
      </>
    );
  }
  if (kind === 'tasks') {
    const all = p.weeks.flatMap((w) => w.tasks.map((x) => ({ ...x, week: w.n })));
    return (
      <>
        <section className="tile tile-in" style={st(1)}>
          <span className="mt-value">{p.tasksDone}<small>/{all.length}</small></span>
          <Meter value={p.tasksDone} max={all.length} tone="amber" />
          <p className="note">{d.tasksLead}</p>
        </section>
        <ul className="plain-list">
          {all.map((x, n) => (
            <li key={x.id} className={x.done ? 'done rise' : 'rise'} style={st(n + 2)}>
              <Icon name={x.done ? 'check' : 'spark'} size={14} />{x.text}<span className="muted">{t.track.weekShort(x.week)}</span>
            </li>
          ))}
        </ul>
      </>
    );
  }
  // самочувствие по неделям
  const labels = p.moodLog.map((m) => (m.week === 0 ? d.start : t.track.weekShort(m.week)));
  return (
    <>
      <Facts i0={1} items={[
        [p.moodFrom, d.start],
        [p.moodNow, t.track.now],
        [`${p.moodNow - p.moodFrom >= 0 ? '+' : ''}${p.moodNow - p.moodFrom}`, t.review.beforeAfter],
      ]} />
      <section className="tile tile-in" style={st(4)}>
        <p className="note">{d.moodLead}</p>
        <Bars tall labels={labels} done={p.moodLog.map((m) => m.mood)} />
      </section>
      <ul className="plain-list">
        {p.moodLog.filter((m) => m.load).map((m, n) => (
          <li key={m.week} className="rise" style={st(n + 5)}><span className="week-n small">{m.week}</span>{t.weekly.loads[m.load!]}<span className="muted">{m.mood}/10</span></li>
        ))}
      </ul>
    </>
  );
}

function Legend() {
  const { t } = useApp();
  return (
    <div className="legend">
      <span><i className="lg done" />{t.track.d.done}</span>
      <span><i className="lg plan" />{t.track.d.planned}</span>
    </div>
  );
}

export function TrackStep() {
  const { t, state, act, notify, openCoach } = useApp();
  const v = state.journey as WithPlan;
  const p = v.plan;
  const [detail, setDetail] = useState<Detail | null>(null);
  // кнопка «Открыть задачу» в напоминании бота ведёт сразу сюда
  const [taskId, setTaskId] = useState<string | null>(() => takeLink('task:'));
  const tr = t.track;
  const titles: Record<Detail, string> = {
    progress: tr.progress, streak: tr.streak, sessions: tr.sessions, tasks: tr.tasks, mood: tr.mood, plan: tr.myPlan, map: t.result.title,
  };
  const sessionsTotal = p.weeks.reduce((a, w) => a + w.sessions, 0);
  const tasksTotal = p.weeks.reduce((a, w) => a + w.tasks.length, 0);
  const check = async (x: { id: string; done: boolean; kind: 'session' | 'task' }) => {
    haptic(x.done ? 'light' : 'success');
    const ok = await act({ type: 'check', id: x.id, done: !x.done });
    // показываем, куда засчитан шаг: занятия и задачи считаются отдельно
    if (ok && !x.done) notify(x.kind === 'session' ? tr.counted('session', p.sessionsDone + 1, sessionsTotal) : tr.counted('task', p.tasksDone + 1, tasksTotal));
    return ok;
  };

  const task = taskId ? findTask(p.weeks, taskId) : null;
  if (task) {
    // отметить можно то, что стоит на сегодня; остальное — посмотреть, как делать
    const today = p.today.find((x) => x.id === task.id);
    const item = today ? { ...task, done: today.done } : task;
    return (
      <Sheet title="" onClose={() => setTaskId(null)}>
        <TaskView item={item} goal={p.goal} onCheck={today ? async () => { if (await check(today)) setTaskId(null); } : undefined} />
      </Sheet>
    );
  }
  if (detail) return <Sheet title={titles[detail]} onClose={() => setDetail(null)}><TrackDetail kind={detail} v={v} onOpen={(id) => { setDetail(null); setTaskId(id); }} /></Sheet>;

  const allDone = p.today.length > 0 && p.today.every((x) => x.done);
  const fills = p.weeks.map((w) => (w.sessionsDone + w.tasks.filter((x) => x.done).length) / Math.max(1, w.sessions + w.tasks.length));
  const open = (k: Detail) => () => setDetail(k);
  return (
    <div className="screen">
      <button className="goal-head tile-in" style={st(0)} onClick={() => { haptic(); setDetail('progress'); }}>
        <Ring pct={p.progress} size={68} />
        <span className="gh-body">
          <span className="m-label">{tr.progress} · <Count value={`${p.progress}%`} /></span>
          <span className="gh-goal">{p.goal}</span>
          <span className="muted">{tr.day(p.day)} · {tr.units(p.unitsDone, p.unitsTotal)}</span>
        </span>
        <span className="go">›</span>
      </button>
      <WeekStrip fills={fills} now={p.week} labels={p.weeks.map((w) => tr.weekShort(w.n))} onClick={open('plan')} />
      {p.weekDue && <WeekCheck week={p.weekDue} />}
      <section className="tile tile-in" style={st(3)}>
        <div className="list-head"><span>{tr.today}</span><span className="muted">{tr.todayDone(p.today.filter((x) => x.done).length, p.today.length)}</span></div>
        {p.today.length === 0 && <p className="note">{tr.rest}</p>}
        {p.today.map((x, n) => (
          <div key={x.id} className={x.done ? 'todo-row done rise' : 'todo-row rise'} style={st(n + 3)}>
            <button className="todo-body" onClick={() => { haptic(); setTaskId(x.id); }}>
              <span className="todo-kind">{x.kind === 'session' ? tr.session : tr.task} · {t.task.min(x.guide.minutes)}</span>
              <span className="todo-text">{x.text}</span>
              <span className="todo-how">{t.task.open} ›</span>
            </button>
            <Toggle on={x.done} label={x.text} onChange={() => void check(x)} />
          </div>
        ))}
        {allDone && <p className="note center">{tr.allDone}</p>}
      </section>
      <button className="coach-entry tile-in" style={st(4)} onClick={() => { haptic(); openCoach(); }}>
        <Buddy size={38} />
        <span className="ce-body"><b>{t.coach.entry}</b><span>{state.user.coach ? t.coach.entrySub : t.coach.pay.title}</span></span>
        <span className="go">›</span>
      </button>
      <div className="metrics">
        <Metric i={4} icon="flame" tone="amber" label={tr.streak} value={<Count value={p.streak} />} sub={tr.streakSub(p.streak)} onOpen={open('streak')}>
          <Week7 days={p.daysDone} />
        </Metric>
        <Metric i={5} icon="bolt" tone="accent" label={tr.sessions} value={<>{p.sessionsDone}<small>/{sessionsTotal}</small></>} sub={tr.sessionsSub} onOpen={open('sessions')}>
          <Bars now={p.week - 1} labels={p.weeks.map((w) => String(w.n))} done={p.weeks.map((w) => w.sessionsDone)} planned={p.weeks.map((w) => w.sessions)} />
        </Metric>
        <Metric i={6} icon="check" tone="mint" label={tr.tasks} value={<>{p.tasksDone}<small>/{tasksTotal}</small></>} sub={tr.tasksSub} onOpen={open('tasks')}>
          <Meter value={p.tasksDone} max={tasksTotal} tone="amber" />
        </Metric>
        <Metric i={7} icon="sun" tone="amber" label={tr.mood} value={<>{p.moodNow}<small>/10</small></>} sub={tr.moodSub(p.moodFrom, p.moodNow)} onOpen={open('mood')}>
          <Meter value={p.moodNow} max={10} />
        </Metric>
      </div>
      <div className="links tile-in" style={st(8)}>
        <button className="link-row" onClick={() => { haptic(); setDetail('plan'); }}><Icon name="calendar" size={16} />{tr.myPlan}<span className="go">›</span></button>
        <button className="link-row" onClick={() => { haptic(); setDetail('map'); }}><Icon name="spark" size={16} />{tr.myMap}<span className="go">›</span></button>
      </div>
    </div>
  );
}

/* ---------- 8. Итог цикла: было → стало, дальше новая цель ---------- */

export function ReviewStep() {
  const { t, state, act } = useApp();
  const v = state.journey as WithPlan;
  const p = v.plan;
  const [achieved, setAchieved] = useState<'yes' | 'partly' | 'no'>();
  const [mood, setMood] = useState<number>();
  const r = t.review;
  const opts: ('yes' | 'partly' | 'no')[] = ['yes', 'partly', 'no'];
  const facts: [ReactNode, string][] = [
    [<Count key="p" value={`${p.progress}%`} />, t.track.progress],
    [`${p.sessionsDone}/${p.weeks.reduce((a, w) => a + w.sessions, 0)}`, t.m.sessions],
    [`${p.tasksDone}/${p.weeks.reduce((a, w) => a + w.tasks.length, 0)}`, t.m.tasks],
    [`${p.moodFrom} → ${mood ?? p.moodNow}`, t.track.mood],
  ];
  return (
    <div className="screen">
      <section className="goal-head tile-in" style={st(0)}>
        <Ring pct={p.progress} size={68} />
        <span className="gh-body">
          <span className="m-label">{r.beforeAfter}</span>
          <span className="gh-goal">{r.title}</span>
          <span className="muted">{p.goal}</span>
        </span>
      </section>
      <Facts i0={1} items={facts} />
      <p className="lead rise" style={st(5)}>{r.lead}</p>
      <p className="q-small rise" style={st(5)}>{r.achieved}</p>
      <div className="seg tile-in" style={st(6)}>
        {opts.map((o) => <button key={o} className={achieved === o ? 'seg-b on' : 'seg-b'} onClick={() => { haptic(); setAchieved(o); }}>{r.ach[o]}</button>)}
      </div>
      <p className="q-small rise" style={st(7)}>{r.mood}</p>
      <Scale value={mood} onPick={setMood} lo={t.scale.lo} hi={t.scale.hi} />
      <button className="btn primary wide tile-in" style={st(8)} disabled={!achieved || !mood}
        onClick={() => { haptic('success'); void act({ type: 'review', achieved: achieved!, mood: mood! }); }}>{r.cta}</button>
    </div>
  );
}
