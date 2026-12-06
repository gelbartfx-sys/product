import { useEffect, useState } from 'react';
import {
  DAYS, MINUTES, PROFILE_TEXT, questions,
  type Answer, type JourneyView, type Level, type Load, type PlanWeek,
} from '@karta/core';
import { api } from '../api';
import { useApp, scrollTop } from '../ctx';
import { Choice, Count, Icon, ListenButton, Ring, Scale, Sheet, Spinner, StepBar, Toggle, st } from '../components';
import { DEMO, haptic, tg } from '../tg';
import { demoCreator } from '../demo';

/*
 * «Мой путь» — один экран, который всегда показывает только текущий шаг:
 * профиль → тесты → результат → направление | оплата | цель → план → трекер → итог.
 * Каждый экран — одно действие и одна строка «зачем».
 */

type WithResult = Extract<JourneyView, { result: unknown }>;
type WithGoals = Extract<JourneyView, { goals: unknown }>;
type WithPlan = Extract<WithGoals, { plan: unknown }>;
type WithPreview = Extract<WithGoals, { preview: unknown }>;

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** «Собираем карту» показываем один раз — сразу после последнего теста, а не при каждом входе. */
let justTested = false;

/* ---------- 0. Оффер: повторяет обещание из ролика ---------- */

export function Offer({ onStart }: { onStart: () => void }) {
  const { t } = useApp();
  const o = t.offer;
  return (
    <div className="screen offer">
      <div className="hero-orb tile-in" style={st(0)}><span className="orb huge" /></div>
      <span className="kicker center-k tile-in" style={st(1)}><span className="dot green" />{o.kicker}</span>
      <h1 className="tile-in" style={st(2)}>{o.title}</h1>
      <p className="lead tile-in" style={st(3)}>{o.lead}</p>
      <ol className="road">
        {o.steps.map((s, i) => (
          <li key={s} className="tile-in" style={st(i + 4)}><span className="road-n">{i + 1}</span>{s}</li>
        ))}
      </ol>
      <button className="btn primary wide tile-in" style={st(7)} onClick={() => { haptic(); onStart(); }}>{o.cta}</button>
      <p className="note center tile-in" style={st(8)}>{o.note}</p>
    </div>
  );
}

/* ---------- 1. Профиль и ритм: по вопросу на экран ---------- */

export function ProfileStep() {
  const { t, state, setState, act } = useApp();
  const P = PROFILE_TEXT[state.user.lang];
  const [i, setI] = useState(state.user.birthDate ? 1 : 0);
  const [date, setDate] = useState('');
  const [consent, setConsent] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [p, setP] = useState<{ situation?: number; sphere?: number; minutes?: number; days?: number }>({});
  const total = 6;
  const advance = () => { setTimeout(() => { setI((x) => x + 1); scrollTop(); }, 240); };

  const saveDate = async () => {
    setBusy(true);
    setErr('');
    try {
      setState(await api.profile({ birthDate: date, consent: true }));
      haptic('success');
      setI(1);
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
      <StepBar i={1} labels={t.steps.setup} why={t.profile.why} />
      <div className="dots">{Array.from({ length: total }, (_, n) => <span key={n} className={n <= i ? 'on' : ''} />)}</div>
      <div key={i}>
        {i === 0 && (
          <>
            <h2 className="rise" style={st(0)}>{t.profile.dateQ}</h2>
            <div className="tile tile-in" style={st(1)}>
              <label className="field">
                <span>{t.profile.date}</span>
                <input type="date" value={date} max={new Date().toISOString().slice(0, 10)} min="1900-01-01" onChange={(e) => setDate(e.target.value)} />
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
        {i >= 1 && i <= 4 && (
          <>
            <h2 className="rise" style={st(0)}>{qs[i - 1][0]}</h2>
            <Choice options={qs[i - 1][1]} value={current[i - 1]} onPick={(n) => { qs[i - 1][2](n); advance(); }} />
          </>
        )}
        {i === 5 && (
          <>
            <h2 className="rise" style={st(0)}>{P.mood.q}</h2>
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
  const [busy, setBusy] = useState(false);
  const k = t.tests;

  const block = v.tests[shownBlock];
  const qIdx = block.questions.find((q) => !v.answers[q]);
  const q = qIdx === undefined ? null : qs[qIdx];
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
    setDraft({ selected: [] });
    scrollTop();
    if (last) setPhase('insight');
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

  return (
    <div className="screen quiz">
      <StepBar i={2} labels={t.steps.setup} why={block.why} />
      <div className="dots">{v.tests.map((b, n) => <span key={b.id} className={b.done || n < shownBlock ? 'on' : n === shownBlock ? 'half' : ''} />)}</div>
      <div key={`${shownBlock}-${phase}-${qIdx}`}>
        {phase === 'intro' && (
          <>
            <span className="kicker rise" style={st(0)}>{k.block(shownBlock + 1, v.tests.length)} · {k.meta}</span>
            <h1 className="rise" style={st(1)}>{block.title}</h1>
            <p className="lead rise" style={st(2)}>{block.why}</p>
            <button className="btn primary wide tile-in" style={st(3)} onClick={() => { haptic(); setPhase('q'); }}>{k.start}</button>
          </>
        )}
        {phase === 'q' && q && (
          <>
            <p className="muted rise" style={st(0)}>{k.q(posInBlock + 1, block.questions.length)}</p>
            <h2 className="rise" style={st(1)}>{q.title}</h2>
            <p className="lead rise" style={st(2)}>{q.prompt}</p>
            <p className="note rise" style={st(3)}>{q.hint}{q.max ? ` ${k.max(q.max)}.` : ''}{q.top ? ` ${k.top(q.top)}.` : ''}</p>
            <div className="options col">
              {q.options.map((o, i) => {
                const on = draft.selected.includes(i);
                return (
                  <div key={i} className={on ? 'opt on row tile-in' : 'opt row tile-in'} style={st(i + 4)}>
                    <button className="opt-text" onClick={() => toggle(i)}><span>{o}</span></button>
                    {q.top && on && <button className={draft.top?.includes(i) ? 'star on' : 'star'} onClick={() => toggleTop(i)} aria-label="top">★</button>}
                  </div>
                );
              })}
              <input className="own" placeholder={k.own} value={draft.own ?? ''} maxLength={300} onChange={(e) => setDraft({ ...draft, own: e.target.value })} />
            </div>
            <div className="nav">
              <button className="btn primary grow" disabled={count === 0 || busy} onClick={submit}>{k.next}</button>
            </div>
            {DEMO && demoCreator() && <button className="btn ghost wide" disabled={busy} onClick={autofill}>{k.autofill}</button>}
          </>
        )}
        {phase === 'insight' && (
          <section className="insight tile-in" style={st(0)}>
            <span className="kicker"><Icon name="spark" size={14} />{k.insight}</span>
            <p className="insight-text">{v.tests[shownBlock].insight}</p>
            <button className="btn primary wide" onClick={() => {
              haptic();
              if (shownBlock < v.tests.length - 1) { setShownBlock(shownBlock + 1); setPhase('intro'); scrollTop(); }
              else { justTested = true; hold(null); }
            }}>{shownBlock < v.tests.length - 1 ? k.cont : k.finish}</button>
          </section>
        )}
      </div>
    </div>
  );
}

/* ---------- 3. Результат: «собираем карту» → три сильные стороны и зона роста ---------- */

function resultSpeech(v: WithResult) {
  return [
    ...v.result.strengths.flatMap((s) => [s.title, s.text, s.apply ?? '']),
    v.result.growth.title, v.result.growth.text ?? '', v.result.growth.tip ?? '',
  ].filter(Boolean).join('\n');
}

export function ResultCards({ v, i0 = 2 }: { v: WithResult; i0?: number }) {
  const { t } = useApp();
  return (
    <>
      {v.result.strengths.map((s, n) => (
        <section key={s.title} className="tile strength tile-in" style={st(i0 + n)}>
          <span className="kicker"><span className="num-badge">{n + 1}</span>{t.result.strength(n + 1)}</span>
          <h3>{s.title}</h3>
          <p>{s.text}</p>
          {s.echo && <p className="echo">{s.echo}</p>}
          {s.apply && <p className="apply"><b>{t.result.apply}: </b>{s.apply}</p>}
        </section>
      ))}
      <section className="tile growth tile-in" style={st(i0 + 3)}>
        <span className="kicker"><Icon name="anchor" size={14} />{t.result.growth}</span>
        <h3>{v.result.growth.title}</h3>
        {v.result.growth.text ? <p>{v.result.growth.text}</p> : <p className="locked-line"><Icon name="lock" size={14} />{t.result.growthLocked}</p>}
        {v.result.growth.tip && <p className="apply"><b>{t.result.tip}: </b>{v.result.growth.tip}</p>}
      </section>
    </>
  );
}

export function ResultStep() {
  const { t, state, act } = useApp();
  const v = state.journey as WithResult;
  const [building, setBuilding] = useState(justTested);
  useEffect(() => {
    justTested = false;
    if (!building) return;
    const id = setTimeout(() => setBuilding(false), 1800);
    return () => clearTimeout(id);
  }, [building]);
  if (building) {
    return (
      <div className="screen">
        <StepBar i={3} labels={t.steps.setup} why={t.building.sub} />
        <div className="building"><Spinner label={t.building.title} /></div>
      </div>
    );
  }
  return (
    <div className="screen">
      <StepBar i={3} labels={t.steps.setup} why={t.result.lead} />
      <h1 className="rise" style={st(0)}>{t.result.title}</h1>
      <ListenButton text={resultSpeech(v)} />
      <ResultCards v={v} />
      <button className="btn primary wide tile-in" style={st(6)} onClick={() => { haptic(); void act({ type: 'resultSeen' }); }}>{t.result.next}</button>
    </div>
  );
}

/* ---------- 4. Направление и оплата: бесплатно — кто ты, платно — что делать и как дойти ---------- */

export function DirectionStep() {
  const { t, state, buy } = useApp();
  const v = state.journey as WithResult;
  const d = t.direction;
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [showResult, setShowResult] = useState(false);
  useEffect(() => { void api.event('paywall_view', { product: 'map' }); }, []);
  if (showResult) {
    return (
      <Sheet title={t.result.title} onClose={() => setShowResult(false)}>
        <ResultCards v={v} i0={1} />
      </Sheet>
    );
  }
  const onBuy = async () => {
    if (!tg && !DEMO) return setMsg(d.disabled);
    setBusy(true);
    haptic();
    const ok = await buy();
    setBusy(false);
    if (!ok) setMsg(d.failed);
  };
  return (
    <div className="screen">
      <section className="direction tile-in" style={st(0)}>
        <span className="kicker"><Icon name="compass" size={14} />{d.kicker}</span>
        <h2>{d.title}</h2>
        <p className="direction-text">{v.direction}</p>
      </section>
      <div className="receipt tile-in" style={st(1)}>
        <p className="r-lead">{d.lead}</p>
        <ul className="r-items">{d.items.map((x, n) => <li key={x} className="rise" style={st(n + 2)}>{x}</li>)}</ul>
        <div className="r-total"><span>{d.month}</span><strong><Count value={state.price} /> ⭐</strong></div>
        <button className="btn primary wide" disabled={busy} onClick={onBuy}>{d.buy}</button>
        {DEMO && !msg && <p className="r-note">{d.demo}</p>}
        {msg && <p className="r-note">{msg}</p>}
      </div>
      <button className="btn ghost wide tile-in" style={st(3)} onClick={() => { haptic(); setShowResult(true); }}>{t.track.resultLink}</button>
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
      <div className="ba-row">
        <div><span className="m-label">{t.track.progress}</span><span className="m-value"><Count value={`${last.progress}%`} /></span></div>
        <div><span className="m-label">{t.review.moodQ.replace('?', '')}</span><span className="m-value">{last.moodFrom} → {last.moodTo}</span></div>
      </div>
    </section>
  );
}

export function GoalStep({ onDone }: { onDone?: () => void }) {
  const { t, state, act } = useApp();
  const v = state.journey as WithGoals;
  const [open, setOpen] = useState<Level | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const g = t.goal;
  const choose = async (level: Level) => {
    haptic();
    setBusy(true);
    const ok = await act({ type: 'goal', level, text: text.trim() || undefined });
    setBusy(false);
    if (ok) onDone?.();
  };
  return (
    <div className="screen">
      <StepBar i={1} labels={t.steps.after} why={g.why} />
      <BeforeAfter v={v} />
      <h1 className="rise" style={st(1)}>{g.title}</h1>
      <p className="lead rise" style={st(2)}>{g.lead}</p>
      <p className="note rise" style={st(3)}>{v.direction}</p>
      {v.goals.map((o, n) => (
        <section key={o.level} className={open === o.level ? 'goal-card on tile-in' : 'goal-card tile-in'} style={st(n + 4)}
          onClick={() => { if (open !== o.level) { haptic(); setOpen(o.level); setText(''); } }}>
          <span className={`lvl lvl-${o.level}`}>{g.levels[o.level]}</span>
          <h3>{o.text}</h3>
          <p className="crit"><Icon name="target" size={14} />{g.criterion}: {o.criterion}</p>
          {open === o.level && (
            <div className="goal-open rise">
              <input className="own" placeholder={g.edit} value={text} maxLength={200} onChange={(e) => setText(e.target.value)} onClick={(e) => e.stopPropagation()} />
              <button className="btn primary wide" disabled={busy} onClick={(e) => { e.stopPropagation(); void choose(o.level); }}>{g.choose}</button>
            </div>
          )}
        </section>
      ))}
    </div>
  );
}

/* ---------- 6. План: компактно, неделя раскрывается по касанию ---------- */

function Weeks({ weeks, current }: { weeks: PlanWeek[]; current?: number }) {
  const { t } = useApp();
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
                <span className="week-sub">{t.plan.perWeek(w.sessions)}{current ? ` · ${done}/${total}` : ''}</span>
              </span>
              <span className="go" aria-hidden>{open === w.n ? '–' : '+'}</span>
            </button>
            {open === w.n && (
              <ul className="week-items">
                <li><Icon name="flame" size={14} />{w.session} · {t.plan.perWeek(w.sessions)}</li>
                {w.tasks.map((x) => <li key={x.id} className={x.done ? 'done' : ''}><Icon name={x.done ? 'check' : 'spark'} size={14} />{x.text}</li>)}
              </ul>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function PlanStep() {
  const { t, state, act } = useApp();
  const v = state.journey as WithPreview;
  const [busy, setBusy] = useState(false);
  const [other, setOther] = useState(false);
  if (other) return <GoalStep onDone={() => { setOther(false); scrollTop(); }} />;
  return (
    <div className="screen">
      <StepBar i={2} labels={t.steps.after} why={t.plan.why} />
      <section className="goal-summary tile-in" style={st(0)}>
        <span className="kicker"><Icon name="target" size={14} />{t.goal.levels[v.goal!.level]}</span>
        <h2>{v.goal!.text}</h2>
        <p className="crit">{t.goal.criterion}: {v.goal!.criterion}</p>
        <button className="pill" onClick={() => { haptic(); setOther(true); }}>{t.goal.other}</button>
      </section>
      <h3 className="rise" style={st(1)}>{t.plan.title}</h3>
      {v.preview && <Weeks weeks={v.preview} />}
      <button className="btn primary wide tile-in" style={st(6)} disabled={busy} onClick={async () => { haptic('success'); setBusy(true); await act({ type: 'start' }); setBusy(false); }}>{t.plan.start}</button>
    </div>
  );
}

/* ---------- 7. Трекер: цель, путь к ней, шаги на сегодня ---------- */

function WeekCheck({ week }: { week: number }) {
  const { t, act } = useApp();
  const [mood, setMood] = useState<number>();
  const [load, setLoad] = useState<Load>();
  const loads: Load[] = ['easy', 'ok', 'hard'];
  return (
    <section className="tile weekcheck tile-in" style={st(1)}>
      <span className="kicker"><Icon name="calendar" size={14} />{t.track.weekTitle(week)}</span>
      <p className="muted-strong">{t.track.weekLead}</p>
      <p className="q-small">{t.track.moodQ}</p>
      <Scale value={mood} onPick={setMood} lo={t.moodLo} hi={t.moodHi} />
      <p className="q-small">{t.track.loadQ}</p>
      <div className="seg">
        {loads.map((l) => <button key={l} className={load === l ? 'seg-b on' : 'seg-b'} onClick={() => { haptic(); setLoad(l); }}>{t.track.loads[l]}</button>)}
      </div>
      <button className="btn primary wide" disabled={!mood || !load} onClick={() => { haptic('success'); void act({ type: 'week', mood: mood!, load: load! }); }}>{t.track.weekSave}</button>
    </section>
  );
}

export function TrackStep() {
  const { t, state, act } = useApp();
  const v = state.journey as WithPlan;
  const p = v.plan;
  const [sheet, setSheet] = useState<'plan' | 'result' | null>(null);
  if (sheet === 'plan') return <Sheet title={t.plan.title} onClose={() => setSheet(null)}><Weeks weeks={p.weeks} current={p.week} /></Sheet>;
  if (sheet === 'result') return <Sheet title={t.result.title} onClose={() => setSheet(null)}><ResultCards v={v} i0={1} /></Sheet>;
  const allDone = p.today.length > 0 && p.today.every((x) => x.done);
  return (
    <div className="screen">
      <section className="goal-head tile-in" style={st(0)}>
        <Ring pct={p.progress} size={64} />
        <div className="gh-body">
          <span className="m-label">{t.track.progress} · <Count value={`${p.progress}%`} /></span>
          <h2>{p.goal}</h2>
          <span className="muted">{t.track.day(p.day)}{p.streak ? ` · 🔥 ${t.track.streak(p.streak)}` : ''}</span>
        </div>
      </section>
      {p.weekDue && <WeekCheck week={p.weekDue} />}
      <section className="tile tile-in" style={st(2)}>
        <div className="list-head"><span>{t.track.today}</span></div>
        {p.today.length === 0 && <p className="note">{t.track.rest}</p>}
        {p.today.map((x, n) => (
          <div key={x.id} className={x.done ? 'todo-row done rise' : 'todo-row rise'} style={st(n + 2)}
            onClick={() => { haptic(x.done ? 'light' : 'success'); void act({ type: 'check', id: x.id, done: !x.done }); }}>
            <span className="todo-body">
              <span className="todo-kind">{x.kind === 'session' ? t.track.session : t.track.task}</span>
              <span className="todo-text">{x.text}</span>
            </span>
            <Toggle on={x.done} label={x.text} onChange={() => undefined} />
          </div>
        ))}
        {allDone && <p className="note center">{t.track.allDone}</p>}
      </section>
      <p className="note center tile-in" style={st(3)}>{t.track.mood(p.moodFrom, p.moodNow)}</p>
      <div className="links tile-in" style={st(4)}>
        <button className="link-row" onClick={() => { haptic(); setSheet('plan'); }}><Icon name="calendar" size={16} />{t.track.planLink}<span className="go">›</span></button>
        <button className="link-row" onClick={() => { haptic(); setSheet('result'); }}><Icon name="spark" size={16} />{t.track.resultLink}<span className="go">›</span></button>
      </div>
    </div>
  );
}

/* ---------- 8. Итог цикла: было → стало, дальше новая цель ---------- */

export function ReviewStep() {
  const { t, state, act } = useApp();
  const v = state.journey as WithPlan;
  const [achieved, setAchieved] = useState<'yes' | 'partly' | 'no'>();
  const [mood, setMood] = useState<number>();
  const r = t.review;
  const opts: ('yes' | 'partly' | 'no')[] = ['yes', 'partly', 'no'];
  return (
    <div className="screen">
      <section className="goal-head tile-in" style={st(0)}>
        <Ring pct={v.plan.progress} size={64} />
        <div className="gh-body">
          <span className="m-label">{t.track.progress} · {v.plan.progress}%</span>
          <h2>{r.title}</h2>
          <span className="muted">{v.plan.goal}</span>
        </div>
      </section>
      <p className="lead rise" style={st(1)}>{r.lead}</p>
      <p className="q-small rise" style={st(2)}>{r.achievedQ}</p>
      <div className="seg tile-in" style={st(3)}>
        {opts.map((o) => <button key={o} className={achieved === o ? 'seg-b on' : 'seg-b'} onClick={() => { haptic(); setAchieved(o); }}>{r.achieved[o]}</button>)}
      </div>
      <p className="q-small rise" style={st(4)}>{r.moodQ}</p>
      <Scale value={mood} onPick={setMood} lo={t.moodLo} hi={t.moodHi} />
      <button className="btn primary wide tile-in" style={st(6)} disabled={!achieved || !mood}
        onClick={() => { haptic('success'); void act({ type: 'review', achieved: achieved!, mood: mood! }); }}>{r.submit}</button>
    </div>
  );
}
