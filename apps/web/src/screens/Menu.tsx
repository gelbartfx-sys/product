import { useState } from 'react';
import { DAYS, MINUTES, PROFILE_TEXT, type JourneyView } from '@karta/core';
import { api } from '../api';
import { useApp, type MenuSection } from '../ctx';
import { Choice, Icon, Ring, Sheet, st } from '../components';
import { Facts } from '../viz';
import { haptic } from '../tg';
import { MapView, PlanChoice, Weeks } from './Path';

/*
 * Меню: из любого места пути — к карте, цели и плану, истории целей, своему ритму и оплате.
 * Разделы открываются по мере движения: закрытый раздел говорит, когда он появится.
 */

type WithResult = Extract<JourneyView, { result: unknown }>;
type WithPlan = Extract<JourneyView, { plan: unknown }>;

export function Menu({ section, onNav, onClose }: { section: MenuSection; onNav: (s: MenuSection) => void; onClose: () => void }) {
  const { t, state } = useApp();
  const v = state.journey;
  const back = () => (section === 'root' ? onClose() : onNav('root'));
  const titles: Record<MenuSection, string> = {
    root: t.menu.title, map: t.result.title, goal: t.menu.goal, history: t.history.title, rhythm: t.rhythmEdit.title, access: t.access.title,
  };
  return (
    <Sheet title={titles[section]} onClose={back}>
      {section === 'root' && <Root onNav={onNav} onClose={onClose} />}
      {section === 'map' && 'result' in v && <MapView v={v as WithResult} i0={1} />}
      {section === 'goal' && 'plan' in v && <GoalPlan v={v as WithPlan} />}
      {section === 'history' && <History />}
      {section === 'rhythm' && <Rhythm />}
      {section === 'access' && <Access />}
    </Sheet>
  );
}

function Row({ icon, title, sub, i, locked, onClick }: { icon: string; title: string; sub: string; i: number; locked?: boolean; onClick?: () => void }) {
  return (
    <button className={locked ? 'menu-row locked tile-in' : 'menu-row tile-in'} style={st(i)} disabled={locked}
      onClick={() => { haptic(); onClick?.(); }}>
      <span className="mt-ico mint"><Icon name={locked ? 'lock' : icon} size={16} /></span>
      <span className="road-body"><b>{title}</b><span>{sub}</span></span>
      {!locked && <span className="go">›</span>}
    </button>
  );
}

function Root({ onNav, onClose }: { onNav: (s: MenuSection) => void; onClose: () => void }) {
  const { t, state } = useApp();
  const v = state.journey;
  const m = t.menu;
  const p = v.profile;
  const hasMap = 'result' in v;
  const hasPlan = 'plan' in v && !!(v as WithPlan).plan;
  const n = v.history.length;
  const accessLine = state.user.paid && state.user.subUntil
    ? t.access.sub(new Date(state.user.subUntil).toLocaleDateString(state.user.lang))
    : state.user.passes > 0 ? t.access.passes(state.user.passes)
      : v.paid ? t.access.cycle : t.access.none;
  return (
    <div className="menu">
      <Row i={1} icon="route" title={m.path} sub={m.now(m.stages[v.stage])} onClick={onClose} />
      <Row i={2} icon="gem" title={m.map} sub={hasMap ? m.mapSub : m.locked.map} locked={!hasMap} onClick={() => onNav('map')} />
      <Row i={3} icon="target" title={m.goal} sub={hasPlan ? (v as WithPlan).plan.goal : m.locked.goal} locked={!hasPlan} onClick={() => onNav('goal')} />
      <Row i={4} icon="clock" title={m.history} sub={n ? m.historySub(n) : hasPlan ? m.historyNow : m.locked.history} locked={!n && !hasPlan} onClick={() => onNav('history')} />
      <Row i={5} icon="sliders" title={m.rhythm} sub={p ? m.rhythmSub(p.minutes, p.days) : m.locked.rhythm} locked={!p} onClick={() => onNav('rhythm')} />
      <Row i={6} icon="wallet" title={m.access} sub={accessLine} onClick={() => onNav('access')} />
    </div>
  );
}

function GoalPlan({ v }: { v: WithPlan }) {
  const { t } = useApp();
  const p = v.plan;
  return (
    <>
      <section className="goal-summary tile-in" style={st(1)}>
        <span className={`lvl lvl-${p.level}`}>{t.goal.levels[p.level]}</span>
        <h2>{p.goal}</h2>
        <p className="crit"><Icon name="target" size={14} />{t.goal.criterion}: {p.criterion}</p>
      </section>
      <Facts i0={2} items={[[`${p.progress}%`, t.track.progress], [`${p.unitsDone}/${p.unitsTotal}`, t.m.steps], [`${p.day}/28`, t.m.day]]} />
      <h3 className="rise" style={st(5)}>{t.plan.title}</h3>
      <Weeks weeks={p.weeks} current={p.week} />
    </>
  );
}

function History() {
  const { t, state } = useApp();
  const v = state.journey;
  const cur = 'plan' in v ? (v as WithPlan).plan : null;
  const h = [...v.history].reverse();
  const fmt = (d: string) => new Date(d + 'T00:00:00').toLocaleDateString(state.user.lang, { day: 'numeric', month: 'short' });
  return (
    <>
      {cur && (
        <section className="tile hist-row now tile-in" style={st(1)}>
          <Ring pct={cur.progress} size={48} />
          <span className="road-body"><span className="kicker">{t.history.current}</span><b>{cur.goal}</b><span>{t.track.day(cur.day)} · {cur.progress}% {t.history.progress}</span></span>
        </section>
      )}
      {!h.length && !cur && <p className="note">{t.history.empty}</p>}
      {h.map((c, n) => (
        <section key={c.startDate + c.goal} className="tile hist-row tile-in" style={st(n + 2)}>
          <Ring pct={c.progress} size={48} />
          <span className="road-body">
            <span className="kicker">{fmt(c.startDate)} — {fmt(c.endDate)} · {t.goal.levels[c.level]}</span>
            <b>{c.goal}</b>
            <span>{c.progress}% {t.history.progress} · {t.review.ach[c.achieved]} · {t.history.mood} {c.moodFrom} → {c.moodTo}</span>
          </span>
        </section>
      ))}
    </>
  );
}

const HOURS = [8, 9, 13, 19, 21];

function Rhythm() {
  const { t, state, act, setState } = useApp();
  const p = state.journey.profile!;
  const P = PROFILE_TEXT[state.user.lang];
  const [f, setF] = useState({ situation: p.situation, minutes: p.minutes, days: p.days, hour: state.user.remindHour });
  const [saved, setSaved] = useState(false);
  const changed = f.situation !== p.situation || f.minutes !== p.minutes || f.days !== p.days || f.hour !== state.user.remindHour;
  const save = async () => {
    haptic('success');
    if (f.hour !== state.user.remindHour) setState(await api.profile({ remindHour: f.hour }));
    const { hour: _h, ...rhythm } = f;
    if (await act({ type: 'profile', profile: { ...p, ...rhythm } })) setSaved(true);
  };
  return (
    <>
      <p className="lead rise" style={st(1)}>{t.rhythmEdit.lead}</p>
      <p className="q-small rise" style={st(2)}>{P.minutes.q}</p>
      <Choice options={P.minutes.o} value={MINUTES.indexOf(f.minutes)} onPick={(n) => { setSaved(false); setF({ ...f, minutes: MINUTES[n] }); }} start={3} />
      <p className="q-small rise" style={st(7)}>{P.days.q}</p>
      <Choice options={P.days.o} value={DAYS.indexOf(f.days)} onPick={(n) => { setSaved(false); setF({ ...f, days: DAYS[n] }); }} start={8} />
      <p className="q-small rise" style={st(11)}>{P.situation.q}</p>
      <Choice options={P.situation.o} value={f.situation} onPick={(n) => { setSaved(false); setF({ ...f, situation: n }); }} start={12} />
      <p className="q-small rise" style={st(16)}>{t.rhythmEdit.remind}</p>
      <div className="seg hours tile-in" style={st(17)}>
        {HOURS.map((h) => <button key={h} className={f.hour === h ? 'seg-b on' : 'seg-b'} onClick={() => { haptic(); setSaved(false); setF({ ...f, hour: h }); }}>{h}:00</button>)}
      </div>
      <div className="nav">
        <button className="btn primary grow" disabled={!changed} onClick={save}>{saved && !changed ? t.rhythmEdit.saved : t.rhythmEdit.save}</button>
      </div>
    </>
  );
}

function Access() {
  const { t, state } = useApp();
  const u = state.user;
  const v = state.journey;
  const lines: string[] = [];
  if (u.paid && u.subUntil) lines.push(t.access.sub(new Date(u.subUntil).toLocaleDateString(u.lang)));
  if (u.passes > 0) lines.push(t.access.passes(u.passes));
  if (!u.paid && v.paid && !u.passes) lines.push(t.access.cycle);
  if (!lines.length) lines.push(t.access.none);
  return (
    <>
      <section className="tile tile-in" style={st(1)}>
        {lines.map((l) => <p key={l} className="access-line"><Icon name={v.paid ? 'check' : 'lock'} size={15} />{l}</p>)}
        {u.paid && <p className="note">{t.access.cancel}</p>}
      </section>
      {!u.paid && v.paid && <p className="note rise" style={st(2)}>{t.access.upgrade}</p>}
      {!u.paid && <PlanChoice i0={3} only={v.paid ? 'map' : undefined} />}
    </>
  );
}
