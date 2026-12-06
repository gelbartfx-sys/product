import { useEffect, useState, type ReactNode } from 'react';
import { SPHERES } from '@karta/core';
import { api, K, type TodayDto } from '../api';
import { peek, put, warm } from '../cache';
import { useApp } from '../ctx';
import { dailyFocus } from '../i18n';
import { nextStep, readSet } from '../journey';
import { Count, Icon, NextCard, Radar, Ring, SPHERE_ICON, Toggle, st } from '../components';
import { firstName, haptic } from '../tg';

/**
 * «Сегодня» — экран, ради которого возвращаются каждый день:
 * фокус дня (новый каждый день), профиль прокачки по сферам, шаги на сегодня и показатели.
 * Без плана показатели прокачки закрыты — и продают план на 90 дней.
 */
export function HomeScreen() {
  const { state, t, go } = useApp();
  const h = t.home;
  const u = state.user;
  const [today, setToday] = useState<TodayDto | null>(() => peek<TodayDto>(K.today()) ?? null);
  const [noPlan, setNoPlan] = useState(false);

  useEffect(() => {
    if (!u.mapActive) return;
    warm(K.today(), api.today).then(setToday, () => setNoPlan(true));
  }, [u.mapActive]);

  const blocks = state.blocks ?? [];
  const read = readSet();
  const clarity = blocks.length ? Math.round((blocks.filter((b) => read.has(b.id)).length / blocks.length) * 100) : 0;
  const strengths = state.profile?.strengths ?? [];
  const potential = state.spheres!;
  const realized = today ? Object.fromEntries(SPHERES.map((s) => [s.id, today.spheres[s.id].pct])) : undefined;
  const top = [...SPHERES].sort((a, b) => potential[b.id] - potential[a.id]).slice(0, 3);
  const name = firstName();
  const step = nextStep(state);

  const toggle = (id: string) => {
    if (!today) return;
    const done = !today.done.includes(id);
    haptic(done ? 'success' : 'light');
    const optimistic = { ...today, done: done ? [...today.done, id] : today.done.filter((x) => x !== id) };
    setToday(optimistic);
    put(K.today(), optimistic);
    api.checkin(id, done).then(() => api.today()).then((x) => { setToday(x); put(K.today(), x); }).catch(() => undefined);
  };
  const weekSteps = today ? today.week.reduce((a, w) => a + w.count, 0) : 0;
  const allDone = !!today && today.actions.length > 0 && today.actions.every((a) => today.done.includes(a.id));

  const metric = (label: string, value: ReactNode, i: number, locked = false) => (
    <button className={locked ? 'metric locked tile-in' : 'metric tile-in'} style={st(i)} onClick={() => { if (locked) { haptic(); go('plan'); } }}>
      <span className="m-label">{label}</span>
      <span className="m-value">{locked ? <Icon name="lock" size={18} /> : value}</span>
      {locked && <span className="m-cap">{h.locked}</span>}
    </button>
  );

  return (
    <div className="screen">
      <header className="home-head tile-in" style={st(0)}>
        <span className="muted">{new Date().toLocaleDateString(u.lang, { weekday: 'long', day: 'numeric', month: 'long' })}</span>
        <h1>{name ? h.hello(name) : h.helloNoName}</h1>
      </header>

      <section className="focus tile-in" style={st(1)}>
        <span className="kicker"><Icon name="sun" size={14} />{h.focusKicker}</span>
        <p className="focus-text">{dailyFocus(t, strengths)}</p>
        <span className="muted">{h.focusTomorrow}</span>
      </section>

      {u.mapActive && today && (
        <section className="tile tile-in" style={st(2)}>
          <div className="list-head">
            <span>{h.todayTitle}</span>
            <span className="streak"><Icon name="flame" size={15} /> <Count value={today.streak} /></span>
          </div>
          {today.actions.length === 0 && <p className="note">{h.todayEmpty}</p>}
          {today.actions.map((a, i) => {
            const done = today.done.includes(a.id);
            return (
              <div key={a.id} className={done ? 'todo-row done rise' : 'todo-row rise'} style={st(i + 2)} onClick={() => toggle(a.id)}>
                <span className="todo-text">{a.text}</span>
                <Toggle on={done} label={a.text} onChange={() => undefined} />
              </div>
            );
          })}
          {allDone && <p className="note center">{h.todayDone}</p>}
        </section>
      )}
      {u.mapActive && noPlan && (
        <button className="btn primary wide tile-in" style={st(2)} onClick={() => go('plan')}>{h.noPlanCta}</button>
      )}
      {!u.mapActive && <NextCard step={step} onGo={() => go(step.kind === 'buy' && step.product === 'map' ? 'plan' : step.kind === 'quiz' ? 'path' : step.kind === 'today' ? 'today' : 'reading')} i={2} />}

      <section className="tile profile tile-in" style={st(3)}>
        <div className="list-head">
          <span>{h.profileTitle}</span>
        </div>
        <p className="muted p-lead">{h.profileLead}</p>
        <Radar potential={potential} realized={realized} short={t.spheres} />
        <div className="legend">
          <span><i className="lg pot" />{h.legendPot}</span>
          <span><i className="lg real" />{h.legendReal}</span>
        </div>
        <div className="strong">
          <span className="muted">{h.strengths}</span>
          <div className="chips">
            {top.map((s) => (
              <span key={s.id} className="chip strong-chip">
                <Icon name={SPHERE_ICON[s.id]} size={14} />{t.spheres[s.id]}
                {today && <b>{t.map.level(today.spheres[s.id].level)}</b>}
              </span>
            ))}
          </div>
        </div>
      </section>

      <div className="metrics">
        {metric(h.metrics.clarity, <span className="m-ring"><Ring pct={clarity} size={34} /><Count value={`${clarity}%`} /></span>, 4)}
        {metric(h.metrics.streak, today ? <><Count value={today.streak} /> <small>{h.days(today.streak)}</small></> : null, 5, !u.mapActive)}
        {metric(h.metrics.week, today ? <Count value={weekSteps} /> : null, 6, !u.mapActive)}
        {metric(h.metrics.day, today ? <><Count value={today.cycleDay} /><small>/90</small></> : null, 7, !u.mapActive)}
      </div>
    </div>
  );
}
