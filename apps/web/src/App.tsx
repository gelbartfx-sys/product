import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, type State } from './api';
import { Ctx, type Tab } from './ctx';
import { DICT } from './i18n';
import { haptic, openInvoice } from './tg';
import { Spinner } from './components';
import { Onboarding } from './screens/Onboarding';
import { MatrixScreen } from './screens/MatrixScreen';
import { IkigaiScreen } from './screens/IkigaiScreen';
import { MapScreen } from './screens/MapScreen';
import { TodayScreen } from './screens/TodayScreen';

const TABS: Tab[] = ['matrix', 'ikigai', 'map', 'today'];
const ICONS: Record<Tab, string> = { matrix: '✦', ikigai: '◎', map: '▦', today: '✓' };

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

  const buy = useCallback(async (product: 'ikigai' | 'map') => {
    try {
      const { link } = await api.invoice(product);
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

  const go = useCallback((t: Tab) => { setTab(t); window.scrollTo(0, 0); }, []);

  const ctx = useMemo(() => state && ({ state, t: DICT[state.user.lang], refresh, setState, buy, go }), [state, refresh, buy, go]);

  if (failed) return <div className="screen"><p className="note center">Error. Reopen the app.</p></div>;
  if (!ctx) return <div className="screen"><Spinner label="" /></div>;

  const switchLang = async () => {
    const lang = ctx.state.user.lang === 'ru' ? 'en' : 'ru';
    setState(await api.profile({ lang }));
  };

  return (
    <Ctx.Provider value={ctx}>
      <div className="topbar">
        <span className="brand">{ctx.t.appName}</span>
        <button className="link lang" onClick={switchLang}>{ctx.state.user.lang === 'ru' ? 'EN' : 'RU'}</button>
      </div>
      {!ctx.state.user.birthDate ? (
        <Onboarding />
      ) : (
        <>
          <main>
            {tab === 'matrix' && <MatrixScreen />}
            {tab === 'ikigai' && <IkigaiScreen />}
            {tab === 'map' && <MapScreen />}
            {tab === 'today' && <TodayScreen />}
          </main>
          <nav className="tabbar">
            {TABS.map((x) => (
              <button key={x} className={tab === x ? 'tab on' : 'tab'} onClick={() => { haptic(); go(x); void api.event('tab', { tab: x }); }}>
                <span className="icon">{ICONS[x]}</span>
                <span>{ctx.t.tabs[x]}</span>
              </button>
            ))}
          </nav>
        </>
      )}
    </Ctx.Provider>
  );
}
