import { useCallback, useEffect, useRef, useState } from 'react';
import { api, saveLogin, saveSession } from '../api';
import { DICT } from '../i18n';
import { Buddy } from '../buddy';
import { Icon, Spinner, st } from '../components';
import { haptic } from '../tg';
import { standalone } from '../pwa';
import { InstallGuide } from './Device';

/*
 * Вход вне Telegram — тот же аккаунт, что в боте. Пароля нет, подпись проверяет сервер (auth.ts).
 *   Главный способ — через бота, без номера телефона: открываем t.me/<бот>?start=login_<код>, человек жмёт «Да, войти»,
 *   приложение раз в пару секунд спрашивает сервер и получает токен. В приложении со значка на iPhone это единственный путь:
 *   у него своё хранилище, а окна входа там не работают.
 *   Запасной способ в браузере — Telegram Login Widget (просит номер телефона; скрипт Telegram грузится только здесь).
 * После любого входа сервер выдаёт токен на год — входить заново не придётся.
 */
declare global {
  interface Window { onTelegramAuth?: (user: Record<string, string | number>) => void }
}

const POLL_MS = 2000;
const CODE_TTL_MS = 10 * 60 * 1000;

function newCode() {
  const b = crypto.getRandomValues(new Uint8Array(18));
  return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function Login({ onDone }: { onDone: () => void }) {
  const t = DICT[navigator.language?.toLowerCase().startsWith('ru') ? 'ru' : 'en'];
  const box = useRef<HTMLDivElement>(null);
  const [bot, setBot] = useState<string | null | undefined>(undefined);
  const [code, setCode] = useState<{ v: string; at: number } | null>(null);
  const [expired, setExpired] = useState(false);
  const [guide, setGuide] = useState(() => new URLSearchParams(location.search).has('install'));
  const app = standalone();

  useEffect(() => {
    api.config().then((c) => setBot(c.botUsername)).catch(() => setBot(null));
  }, []);

  // вход виджетом: поля Telegram → токен на год
  useEffect(() => {
    if (!bot || !box.current || app) return;
    window.onTelegramAuth = async (user) => {
      saveLogin(user);
      try { saveSession((await api.session()).token); } catch { /* останется вход по полям Telegram */ }
      onDone();
    };
    const s = document.createElement('script');
    s.async = true;
    s.src = 'https://telegram.org/js/telegram-widget.js?22';
    s.dataset.telegramLogin = bot;
    s.dataset.size = 'large';
    s.dataset.radius = '14';
    s.dataset.onauth = 'onTelegramAuth(user)';
    s.dataset.requestAccess = 'write'; // чтобы бот мог присылать напоминания
    box.current.replaceChildren(s);
    return () => { delete window.onTelegramAuth; };
  }, [bot, onDone, app]);

  const link = code && bot ? `https://t.me/${bot}?start=login_${code.v}` : '';
  const viaBot = () => {
    haptic();
    const c = { v: newCode(), at: Date.now() };
    setCode(c);
    setExpired(false);
    window.open(`https://t.me/${bot}?start=login_${c.v}`, '_blank', 'noopener');
  };

  // ждём подтверждения: опрос раз в 2 секунды и сразу при возврате в приложение
  const poll = useCallback(async () => {
    if (!code) return;
    if (Date.now() - code.at > CODE_TTL_MS) { setCode(null); setExpired(true); return; }
    try {
      const r = await api.loginPoll(code.v);
      if (r.token) {
        saveSession(r.token);
        haptic('success');
        onDone();
      }
    } catch { /* нет сети — спросим ещё раз */ }
  }, [code, onDone]);
  useEffect(() => {
    if (!code) return;
    const id = setInterval(() => { if (!document.hidden) void poll(); }, POLL_MS);
    const back = () => { if (!document.hidden) void poll(); };
    document.addEventListener('visibilitychange', back);
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', back); };
  }, [code, poll]);

  return (
    <div className="screen login">
      <div className="hero-buddy rise" style={st(0)}><Buddy size={88} track tappable /></div>
      <h1 className="center rise" style={st(1)}>{t.login.title}</h1>
      <p className="lead center rise" style={st(2)}>{t.login.lead}</p>
      {bot === null && <p className="note center rise" style={st(3)}>{t.login.noBot}</p>}
      {bot && code && (
        <section className="tile dev-card center tile-in" style={st(3)}>
          <Spinner label="" />
          <span>{t.login.waiting}</span>
          <a className="btn ghost wide" href={link} target="_blank" rel="noopener" onClick={() => haptic()}>{t.login.reopen}</a>
        </section>
      )}
      {bot && !code && (
        <button className="btn primary wide tile-in" style={st(3)} onClick={viaBot}><Icon name="send" size={16} />{t.login.viaBot}</button>
      )}
      {bot && !code && <p className="note center rise" style={st(4)}>{t.login.viaBotNote}</p>}
      {bot && !app && !code && <p className="q-small center rise" style={st(5)}>{t.login.orPhone}</p>}
      {bot && !app && <div className="tg-login tile-in" style={st(5)} ref={box} />}
      {expired && <p className="note err center">{t.login.expired}</p>}
      <p className="note center rise" style={st(5)}>{t.login.note}</p>
      {!app && (guide
        ? <div className="login-guide"><h3 className="rise" style={st(6)}>{t.install.title}</h3><InstallGuide t={t} i0={7} /></div>
        : <button className="link-row center rise" style={st(6)} onClick={() => { haptic(); setGuide(true); }}><Icon name="install" size={15} />{t.login.installFirst}</button>)}
    </div>
  );
}
