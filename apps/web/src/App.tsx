import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import type { JourneyAction, Stage } from '@karta/core';
import { api, ApiError, upgradeLogin, type Product, type State } from './api';
import { Ctx, scrollTop, type AppCtx, type MenuSection } from './ctx';
import { DICT } from './i18n';
import { DEMO, haptic, openInvoice, tg } from './tg';
import { currentSubscription } from './pwa';
import { Avatar } from './screens/Device';
import { demoCreator, demoFill, demoReset, demoSetCreator, demoShiftDays } from './demo';
import { Icon, Spinner } from './components';
import { Buddy } from './buddy';
import { DirectionStep, GoalStep, Offer, PlanStep, ProfileStep, RenewStep, ResultStep, ReviewStep, TestsStep, TrackStep } from './screens/Path';
import { Menu } from './screens/Menu';
import { Coach } from './screens/Coach';
import { Login } from './screens/Login';
import { takeImport, takeLink } from './deeplink';
import { TransferIn, TransferOut } from './screens/Transfer';

/** Порядок шагов пути: по нему выбирается направление перехода. */
const ORDER: Stage[] = ['profile', 'tests', 'result', 'direction', 'goal', 'plan', 'track', 'review', 'renew'];

const SCREENS: Record<Stage, () => ReactNode> = {
  profile: () => <ProfileStep />,
  tests: () => <TestsStep />,
  result: () => <ResultStep />,
  direction: () => <DirectionStep />,
  goal: () => <GoalStep />,
  plan: () => <PlanStep />,
  track: () => <TrackStep />,
  review: () => <ReviewStep />,
  renew: () => <RenewStep />,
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
  const [needLogin, setNeedLogin] = useState(false);
  // Ики открыт поверх пути; prefill — готовый вопрос (например, о задаче)
  const [coach, setCoach] = useState<{ prefill?: string } | null>(() => (takeLink('coach') !== null ? {} : null));
  // перенос из демо: ссылка #import=… (в приложении) и экран «Перенести в приложение» (в демо)
  const [importCode, setImportCode] = useState<string | null>(() => (DEMO ? null : takeImport()));
  const [transferOut, setTransferOut] = useState(false);
  const [offer, setOffer] = useState(true);
  const [held, setHeld] = useState<Stage | null>(null);
  const [toast, setToast] = useState('');
  // ?install=1 — пришли из Telegram за значком: сразу раздел «Значок на экран»
  const [menu, setMenu] = useState<MenuSection | null>(() => (new URLSearchParams(location.search).has('install') ? 'install' : null));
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

  const start = useCallback(() => {
    setNeedLogin(false);
    refresh()
      .then((s) => {
        void api.event('open', { src: new URLSearchParams(location.search).get('src') });
        void upgradeLogin();
        // уведомления на этом устройстве уже включены — напомним серверу подписку (браузер мог её обновить)
        if (s.caps.push) void currentSubscription().then((sub) => sub && api.pushOn(sub).catch(() => undefined));
      })
      // в обычном браузере без входа — экран «Войти через Telegram»
      .catch((e) => (e instanceof ApiError && e.status === 401 && !tg && !DEMO ? setNeedLogin(true) : setFailed(true)));
  }, [refresh]);
  useEffect(start, [start]);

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

  const buy = useCallback(async (product: Product) => {
    try {
      const { link } = await api.invoice(product);
      if (link === 'demo') { await refresh(); haptic('success'); return true; }
      const status = await openInvoice(link);
      if (status !== 'paid') return false;
      haptic('success');
      // доступ открывает бот после successful_payment — ждём, пока сервер его увидит
      for (let i = 0; i < 10; i++) {
        const s = await refresh();
        if (product === 'coach' ? s.user.coach : s.journey.paid) return true;
        await wait(1500);
      }
      return true;
    } catch {
      return false;
    }
  }, [refresh]);

  const openMenu = useCallback((section: MenuSection = 'root') => {
    transition(1, () => { setMenu(section); scrollTop(); });
  }, []);
  const closeMenu = useCallback(() => transition(-1, () => { setMenu(null); scrollTop(); }), []);
  const openCoach = useCallback((prefill?: string) => transition(1, () => { setMenu(null); setCoach({ prefill }); scrollTop(); }), []);
  const closeCoach = useCallback(() => transition(-1, () => { setCoach(null); scrollTop(); }), []);

  const restart = useCallback(async () => {
    const s = await api.state();
    transition(-1, () => { setMenu(null); setOffer(true); heldRef.current = null; setHeld(null); setRaw(s); scrollTop(); });
  }, []);

  const ctx = useMemo<AppCtx | null>(() => state && ({ state, t, setState, act, buy, hold, openMenu, openCoach, restart, notify: setToast }),
    [state, t, setState, act, buy, hold, openMenu, openCoach, restart]);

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

  if (failed) {
    const ru = navigator.language?.toLowerCase().startsWith('ru');
    const text = navigator.onLine ? (ru ? 'Не получилось загрузить. Открой приложение ещё раз.' : 'Could not load. Reopen the app.')
      : (ru ? 'Нет интернета. Как появится — открой iki снова.' : 'No internet. Open iki again once you are online.');
    return shell(<div className="screen"><p className="note center">{text}</p><button className="btn ghost wide" onClick={() => { setFailed(false); start(); }}>{ru ? 'Повторить' : 'Retry'}</button></div>);
  }
  if (needLogin) return shell(<Login onDone={start} />);
  if (!ctx) return shell(<div className="screen"><Spinner label="" /></div>);

  const stage: Stage = held ?? ctx.state.journey.stage;
  shown.current = stage;
  const ru = ctx.state.user.lang === 'ru';
  const canMenu = !showOffer && !!ctx.state.user.birthDate;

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
        <main key={importCode ? 'import' : transferOut ? 'transfer' : coach ? 'coach' : menu ? `menu-${menu}` : showOffer ? 'offer' : stage} className="view">
          {importCode
            ? <TransferIn code={importCode} onDone={() => transition(1, () => { setImportCode(null); setOffer(false); scrollTop(); })} />
            : transferOut
            ? <TransferOut onClose={() => transition(-1, () => { setTransferOut(false); scrollTop(); })} />
            : coach && !showOffer
            ? <Coach prefill={coach.prefill} onClose={closeCoach} />
            : menu
            ? <Menu section={menu} onNav={(m) => transition(m === 'root' ? -1 : 1, () => { setMenu(m); scrollTop(); })} onClose={closeMenu} />
            : showOffer
              ? <Offer onStart={() => transition(1, () => setOffer(false))} />
              : SCREENS[stage]()}
        </main>,
        <header className="topbar-wrap">
          <div className="topbar">
            <div className="brand">
              <Buddy size={26} />
              <span>{t.appName}</span>
            </div>
            <div className="row gap">
              <button className="pill lang" onClick={switchLang}>{ru ? 'EN' : 'RU'}</button>
              <Avatar onClick={canMenu ? () => transition(1, () => { setCoach(null); setMenu('account'); scrollTop(); }) : undefined} />
              {canMenu && (
                <button className={menu || coach ? 'icon-btn on' : 'icon-btn'} aria-label={t.menu.open}
                  onClick={() => { haptic(); if (coach) closeCoach(); else if (menu) closeMenu(); else openMenu('root'); }}>
                  <Icon name={menu || coach ? 'close' : 'menu'} size={18} />
                </button>
              )}
            </div>
          </div>
          {DEMO && (
            <div className="demo-bar">
              <button className={demoCreator() ? 'pill demo on' : 'pill demo'} onClick={() => demo(() => demoSetCreator(!demoCreator()))}>
                {demoCreator() ? (ru ? '✦ Создатель' : '✦ Creator') : (ru ? 'Клиент' : 'Client')}
              </button>
              <button className="pill" onClick={() => { setOffer(true); setMenu(null); void demo(demoReset, -1); }}>{ru ? 'Сброс' : 'Reset'}</button>
              {ctx.state.user.birthDate && (
                <button className="pill" onClick={() => { haptic(); transition(1, () => { setTransferOut(true); scrollTop(); }); }}>{t.transfer.pill}</button>
              )}
              {(showOffer || stage === 'profile' || stage === 'tests') && (
                <button className="pill" onClick={() => { setOffer(false); void demo(demoFill); }}>{t.demoFill}</button>
              )}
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
