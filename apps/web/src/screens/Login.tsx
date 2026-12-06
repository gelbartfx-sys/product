import { useEffect, useRef, useState } from 'react';
import { api, saveLogin } from '../api';
import { DICT } from '../i18n';
import { Buddy } from '../buddy';
import { st } from '../components';

/*
 * Вход на сайте — тот же аккаунт, что в Telegram (Telegram Login Widget).
 * Скрипт Telegram грузится только здесь, в обычном браузере: внутри мини-приложения вход не нужен.
 * Подпись проверяет сервер (auth.ts → validateLogin), пароля нет.
 */
declare global {
  interface Window { onTelegramAuth?: (user: Record<string, string | number>) => void }
}

export function Login({ onDone }: { onDone: () => void }) {
  const t = DICT[navigator.language?.toLowerCase().startsWith('ru') ? 'ru' : 'en'];
  const box = useRef<HTMLDivElement>(null);
  const [bot, setBot] = useState<string | null | undefined>(undefined);

  useEffect(() => {
    api.config().then((c) => setBot(c.botUsername)).catch(() => setBot(null));
  }, []);

  useEffect(() => {
    if (!bot || !box.current) return;
    window.onTelegramAuth = (user) => { saveLogin(user); onDone(); };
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
  }, [bot, onDone]);

  return (
    <div className="screen login">
      <div className="hero-buddy rise" style={st(0)}><Buddy size={88} track tappable /></div>
      <h1 className="center rise" style={st(1)}>{t.login.title}</h1>
      <p className="lead center rise" style={st(2)}>{t.login.lead}</p>
      {bot === null
        ? <p className="note center rise" style={st(3)}>{t.login.noBot}</p>
        : <div className="tg-login tile-in" style={st(3)} ref={box} />}
      <p className="note center rise" style={st(4)}>{t.login.note}</p>
    </div>
  );
}
