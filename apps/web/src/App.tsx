import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import type { JourneyAction, Stage } from '@karta/core';
import { api, type State } from './api';
import { Ctx, scrollTop, type AppCtx } from './ctx';
import { DICT } from './i18n';
import { DEMO, firstName, haptic, openInvoice } from './tg';
import { demoCreator, demoReset, demoSetCreator, demoShiftDays } from './demo';
import { Spinner } from './components';
import { DirectionStep, GoalStep, Offer, PlanStep, ProfileStep, ResultStep, ReviewStep, TestsStep, TrackStep } from './screens/Path';

/** Порядок шагов пути: по нему выбирается направление перехода. */
const ORDER: Stage[] = ['profile', 'tests', 'result', 'direction', 'goal', 'plan', 'track', 'review'];

const SCREENS: Record<Stage, () => ReactNode> = {
  profile: () => <ProfileStep />,
  tests: () => <TestsStep />,
  result: () => <ResultStep />,
  direction: () => <DirectionStep />,
  goal: () => <GoalStep />,
  plan: () => <PlanStep />,
  track: () => <TrackStep />,
  review: () => <ReviewStep />,
};

type VT = { startViewTransition?: (cb: () => void) => unknown };

/**
 * Смена шага как в V25: старый экран уходит со сдвигом и размытием, новый въезжает
 * по направлению (--dir), плитки нового экрана заново входят друг за другом.
 */
function transition(dir: number, update: () => void) {
  document.documentElement.style.setProperty('--dir', String(dir));
  const d = document as unknown as VT;
  if (d.startViewTransition) d.startViewTransition(() => flushSync(update));
  else update();
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function App() {
  const [state, setRaw] = useState<State | null>(null);
  const [failed, setFailed] = useState(false);
  const [offer, setOffer] = useState(true);
  const [held, setHeld] = useState<Stage | null>(null);
  const [toast, setToast] = useState('');
  const shown = useRef<Stage | null>(null);

  /** Новое состояние с сервера. Если шаг сменился — переход по направлению пути. */
  const setState = useCallback((s: State) => {
    const prev = shown.current;
    const next = s.journey.stage;
    if (prev && prev !== next && !heldRef.current) {
      transition(ORDER.indexOf(next) >= ORDER.indexOf(prev) ? 1 : -1, () => { setRaw(s); scrollTop(); });
    } else setRaw(s);
  }, []);
  const heldRef = useRef<Stage | null>(null);
  const hold = useCallback((s: Stage | null) => {
    const was = heldRef.current;
    heldRef.current = s;
    if (s === null && was) transition(1, () => { setHeld(null); scrollTop(); });
    else setHeld(s);
  }, []);

  const refresh = useCallback(async () => {
    const s = await api.state();
    setState(s);
    return s;
  }, [setState]);

  useEffect(() => {
    refresh().catch(() => setFailed(true));
    void api.event('open', { src: new URLSearchParams(location.search).get('src') });
  }, [refresh]);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(''), 2600);
    return () => clearTimeout(id);
  }, [toast]);

  const t = DICT[state?.user.lang ?? 'ru'];

  const act = useCallback(async (a: JourneyAction) => {
    try {
      setState(await api.act(a));
      return true;
    } catch (e) {
      haptic('error');
      // 402 — подписка закончилась: обновляем вид, путь сам вернёт к оплате
      if ((e as { status?: number }).status === 402) await refresh().catch(() => undefined);
      else setToast(t.error);
      return false;
    }
  }, [setState, refresh, t]);

  const buy = useCallback(async () => {
    try {
      const { link } = await api.invoice();
      if (link === 'demo') { await refresh(); haptic('success'); return true; }
      const status = await openInvoice(link);
      if (status !== 'paid') return false;
      haptic('success');
      // доступ открывает бот после successful_payment — ждём, пока сервер его увидит
      for (let i = 0; i < 10; i++) {
        const s = await refresh();
        if (s.user.paid) return true;
        await wait(1500);
      }
      return true;
    } catch {
      return false;
    }
  }, [refresh]);

  const ctx = useMemo<AppCtx | null>(() => state && ({ state, t, setState, act, buy, hold }), [state, t, setState, act, buy, hold]);

  const showOffer = !!state && state.journey.stage === 'profile' && !state.user.birthDate && offer;
  useEffect(() => { if (showOffer) void api.event('offer_view'); }, [showOffer]);

  const shell = (body: ReactNode, header?: ReactNode) => (
    <>
      <div className="room" aria-hidden />
      <div className="window">
        {header}
        <div className="scroller" id="scroller">{body}</div>
        {toast && <div className="toast" role="status">{toast}</div>}
      </div>
    </>
  );

  if (failed) return shell(<div className="screen"><p className="note center">Error. Reopen the app.</p></div>);
  if (!ctx) return shell(<div className="screen"><Spinner label="" /></div>);

  const stage: Stage = held ?? ctx.state.journey.stage;
  shown.current = stage;
  const ru = ctx.state.user.lang === 'ru';
  const name = firstName();

  const switchLang = async () => {
    haptic();
    const s = await api.profile({ lang: ru ? 'en' : 'ru' });
    transition(1, () => setRaw(s));
  };
  const demo = async (fn: () => void, dir = 1) => {
    haptic();
    fn();
    heldRef.current = null;
    setHeld(null);
    const s = await api.state();
    transition(dir, () => { setRaw(s); scrollTop(); });
  };

  return (
    <Ctx.Provider value={ctx}>
      {shell(
        <main key={showOffer ? 'offer' : stage} className="view">
          {showOffer
            ? <Offer onStart={() => { void api.event('offer_cta'); transition(1, () => setOffer(false)); }} />
            : SCREENS[stage]()}
        </main>,
        <header className="topbar-wrap">
          <div className="topbar">
            <div className="brand">
              <span className="orb" />
              <span>{t.appName}</span>
            </div>
            <div className="row gap">
              <button className="pill lang" onClick={switchLang}>{ru ? 'EN' : 'RU'}</button>
              {name && <span className="avatar" title={name}>{name[0]}</span>}
            </div>
          </div>
          {DEMO && (
            <div className="demo-bar">
              <button className={demoCreator() ? 'pill demo on' : 'pill demo'} onClick={() => demo(() => demoSetCreator(!demoCreator()))}>
                {demoCreator() ? (ru ? '✦ Создатель' : '✦ Creator') : (ru ? 'Клиент' : 'Client')}
              </button>
              <button className="pill" onClick={() => { setOffer(true); void demo(demoReset, -1); }}>{ru ? 'Сброс' : 'Reset'}</button>
              {(stage === 'track' || stage === 'review') && (
                <button className="pill" onClick={() => demo(() => demoShiftDays(7))}>{t.demoShift}</button>
              )}
            </div>
          )}
        </header>,
      )}
    </Ctx.Provider>
  );
}
