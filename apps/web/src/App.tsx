import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { api, K, type State } from './api';
import { drop, idle, warm } from './cache';
import { Ctx, scrollTop, type Tab } from './ctx';
import { DICT } from './i18n';
import { DEMO, firstName, haptic, openInvoice } from './tg';
import { demoCreator, demoReset, demoSetCreator } from './demo';
import { clearRead } from './journey';
import { Spinner } from './components';
import { Onboarding } from './screens/Onboarding';
import { MatrixScreen } from './screens/MatrixScreen';
import { IkigaiScreen } from './screens/IkigaiScreen';
import { MapScreen } from './screens/MapScreen';
import { TodayScreen } from './screens/TodayScreen';

const TABS: Tab[] = ['matrix', 'ikigai', 'map', 'today'];
const ICONS: Record<Tab, string> = { matrix: '✦', ikigai: '◎', map: '▦', today: '✓' };

type VT = { startViewTransition?: (cb: () => void) => unknown };

/**
 * Смена раздела как в V25: старый уходит со сдвигом и размытием, новый въезжает
 * по направлению (--dir), плитки нового раздела заново входят друг за другом.
 */
function transition(dir: number, update: () => void) {
  document.documentElement.style.setProperty('--dir', String(dir));
  const d = document as unknown as VT;
  if (d.startViewTransition) d.startViewTransition(() => flushSync(update));
  else update();
}

export function App() {
  const [state, setState] = useState<State | null>(null);
  const [failed, setFailed] = useState(false);
  const [tab, setTab] = useState<Tab>(() => (location.hash === '#today' ? 'today' : 'matrix'));

  const refresh = useCallback(async () => {
    const s = await api.state();
    setState(s);
    return s;
  }, []);

  useEffect(() => {
    refresh().catch(() => setFailed(true));
    void api.event('open', { src: new URLSearchParams(location.search).get('src') });
  }, [refresh]);

  // Прогрев в простое: всё, куда ведёт одно касание, заранее в памяти
  useEffect(() => {
    if (!state?.user.birthDate) return;
    const { lang, formDone, ikigaiPaid, mapActive } = state.user;
    let stop = false;
    idle(async () => {
      try {
        if (!formDone && !ikigaiPaid && !mapActive) await warm(K.form(lang), api.form);
        if (ikigaiPaid || mapActive) await warm(K.questions(lang), api.questions);
        if (DEMO) return; // в демо тексты и карту пишет Claude — только когда человек их открыл
        if (mapActive) {
          await warm(K.actionMap, api.actionMap);
          await warm(K.today(), api.today);
        }
        for (const b of state.blocks ?? []) {
          if (stop) return;
          if (b.unlocked) await warm(K.block(lang, b.id), () => api.block(b.id));
        }
      } catch { /* прогрев не обязателен */ }
    });
    return () => { stop = true; };
  }, [state]);

  const buy = useCallback(async (product: 'ikigai' | 'map') => {
    try {
      const { link } = await api.invoice(product);
      if (link === 'demo') { await refresh(); haptic('success'); return true; }
      const status = await openInvoice(link);
      if (status !== 'paid') return false;
      haptic('success');
      // доступ открывает бот после successful_payment — ждём, пока сервер его увидит
      for (let i = 0; i < 10; i++) {
        const s = await refresh();
        if (product === 'ikigai' ? s.user.ikigaiPaid : s.user.mapActive) return true;
        await new Promise((r) => setTimeout(r, 1500));
      }
      return true;
    } catch {
      return false;
    }
  }, [refresh]);

  const tabRef = useRef(tab);
  tabRef.current = tab;
  const go = useCallback((next: Tab) => {
    const cur = tabRef.current;
    if (cur === next) return;
    transition(TABS.indexOf(next) > TABS.indexOf(cur) ? 1 : -1, () => { setTab(next); scrollTop(); });
  }, []);

  const ctx = useMemo(() => state && ({ state, t: DICT[state.user.lang], refresh, setState, buy, go }), [state, refresh, buy, go]);

  const shell = (body: ReactNode, header?: ReactNode, footer?: ReactNode) => (
    <>
      <div className="room" aria-hidden />
      <div className="window">
        {header}
        <div className="scroller" id="scroller">{body}</div>
        {footer}
      </div>
    </>
  );

  if (failed) return shell(<div className="screen"><p className="note center">Error. Reopen the app.</p></div>);
  if (!ctx) return shell(<div className="screen"><Spinner label="" /></div>);

  const switchLang = async () => {
    const lang = ctx.state.user.lang === 'ru' ? 'en' : 'ru';
    haptic();
    drop();
    transition(1, () => undefined);
    setState(await api.profile({ lang }));
  };
  const name = firstName();
  const idx = TABS.indexOf(tab);

  return (
    <Ctx.Provider value={ctx}>
      {shell(
        !ctx.state.user.birthDate ? (
          <Onboarding />
        ) : (
          <main key={tab} className="view">
            {tab === 'matrix' && <MatrixScreen />}
            {tab === 'ikigai' && <IkigaiScreen />}
            {tab === 'map' && <MapScreen />}
            {tab === 'today' && <TodayScreen />}
          </main>
        ),
        <header className="topbar">
          <div className="brand">
            <span className="orb" />
            <span>{ctx.t.appName}</span>
          </div>
          <div className="row gap">
            {DEMO && (
              <>
                <button className={demoCreator() ? 'pill demo on' : 'pill demo'} onClick={async () => { haptic(); demoSetCreator(!demoCreator()); drop(); transition(1, () => undefined); await refresh(); }}>
                  {demoCreator() ? (ctx.state.user.lang === 'ru' ? '✦ Создатель' : '✦ Creator') : (ctx.state.user.lang === 'ru' ? 'Клиент' : 'Client')}
                </button>
                <button className="pill" onClick={async () => { haptic(); demoReset(); clearRead(); drop(); transition(-1, () => undefined); setTab('matrix'); await refresh(); }}>
                  {ctx.state.user.lang === 'ru' ? 'Сброс' : 'Reset'}
                </button>
              </>
            )}
            <button className="pill lang" onClick={switchLang}>{ctx.state.user.lang === 'ru' ? 'EN' : 'RU'}</button>
            {name && (
              <span className="hi">
                <span className="avatar">{name[0]}</span>
                {name}
              </span>
            )}
          </div>
        </header>,
        ctx.state.user.birthDate ? (
          <nav className="tabbar" style={{ '--idx': idx, '--n': TABS.length } as CSSProperties}>
            <span className="tab-pill" aria-hidden />
            {TABS.map((x) => (
              <button key={x} className={tab === x ? 'tab on' : 'tab'} onClick={() => { haptic(); go(x); void api.event('tab', { tab: x }); }}>
                <span className="icon">{ICONS[x]}</span>
                <span>{ctx.t.tabs[x]}</span>
              </button>
            ))}
          </nav>
        ) : undefined,
      )}
    </Ctx.Provider>
  );
}
