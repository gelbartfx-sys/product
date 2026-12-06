import { useEffect, useRef, useState } from 'react';
import { api } from '../api';
import { useApp } from '../ctx';
import type { Dict } from '../i18n';
import { Icon, Toggle, st } from '../components';
import { haptic, tg } from '../tg';
import { install, installWay, onInstallChange, pushState, subscribe, swReady, unsubscribe, type InstallWay, type PushState } from '../pwa';

/*
 * iki на устройстве: значок на экране и уведомления.
 * Значок: в Telegram — его окно «Добавить на экран» или переход в браузер за отдельным приложением;
 * в Chrome/Edge/Android — окно установки; в Safari — короткая инструкция.
 * Уведомления: час, сообщение бота, пуш на этом устройстве (iPhone — только в приложении со значка).
 */

const APP_URL = location.origin;

/** Фото из Telegram или первая буква имени. По касанию — аккаунт. */
export function Avatar({ onClick }: { onClick?: () => void }) {
  const { state } = useApp();
  const a = state.user.account;
  const name = a.name || a.tgName || tg?.initDataUnsafe.user?.first_name || '';
  const photo = a.tgPhoto || tg?.initDataUnsafe.user?.photo_url || '';
  const [broken, setBroken] = useState(false);
  if (!name && (!photo || broken)) return null;
  const face = photo && !broken
    ? <img className="avatar" src={photo} alt="" referrerPolicy="no-referrer" decoding="async" onError={() => setBroken(true)} />
    : <span className="avatar">{name[0]?.toUpperCase()}</span>;
  return onClick ? <button className="avatar-btn" aria-label={name} onClick={() => { haptic(); onClick(); }}>{face}</button> : face;
}

/** Как поставить значок на этом устройстве. Работает и до входа (экран входа), поэтому словарь — параметром. */
export function InstallGuide({ t, i0 = 1, onInstalled }: { t: Dict; i0?: number; onInstalled?: () => void }) {
  const k = t.install;
  const [way, setWay] = useState<InstallWay | null>(null);
  const [msg, setMsg] = useState('');
  useEffect(() => {
    const check = () => void installWay().then(setWay);
    check();
    return onInstallChange(check);
  }, []);
  if (!way) return null;

  const steps = (list: string[], icons: string[]) => (
    <ol className="steps tile-in" style={st(i0 + 1)}>
      {list.map((s, n) => <li key={s}><span className="mt-ico mint"><Icon name={icons[n] ?? 'check'} size={15} /></span><span>{s}</span></li>)}
    </ol>
  );
  const add = async () => {
    haptic();
    if (await install()) {
      haptic('success');
      setMsg(way === 'telegram' ? k.tgDone : k.promptDone);
      onInstalled?.();
    }
  };

  if (way === 'installed') return <p className="note ok tile-in" style={st(i0)}><Icon name="check" size={15} /> {tg ? k.doneTg : k.done}</p>;
  if (way === 'none' && !tg) return <p className="note tile-in" style={st(i0)}>{k.none}</p>;
  return (
    <>
      {way === 'telegram' && (
        <section className="tile dev-card tile-in" style={st(i0)}>
          <b>{k.tgTitle}</b>
          <span className="muted">{k.tgSub}</span>
          <button className="btn primary wide" onClick={add}><Icon name="plussq" size={16} />{k.tgBtn}</button>
        </section>
      )}
      {tg && (
        <section className="tile dev-card tile-in" style={st(i0 + 1)}>
          <b>{k.webTitle}</b>
          <span className="muted">{k.webSub}</span>
          <button className="btn ghost wide" onClick={() => { haptic(); tg?.openLink?.(`${APP_URL}/?install=1`); }}><Icon name="install" size={16} />{k.webBtn}</button>
        </section>
      )}
      {way === 'prompt' && <button className="btn primary wide tile-in" style={st(i0)} onClick={add}><Icon name="install" size={16} />{k.prompt}</button>}
      {way === 'ios' && <>{steps(k.ios, ['share', 'plussq', 'bell'])}<p className="note rise" style={st(i0 + 2)}>{k.iosNote}</p></>}
      {way === 'mac' && steps(k.mac, ['dots', 'plussq'])}
      {way === 'android' && steps(k.android, ['dots', 'plussq'])}
      {way === 'desktop' && steps(k.desktop, ['install', 'dots'])}
      {msg && <p className="note ok center">{msg}</p>}
    </>
  );
}

const HOURS = [8, 9, 13, 19, 21, -1]; // -1 — напоминания выключены

/** Раздел «Уведомления»: час, бот, пуш на этом устройстве, пробное уведомление. */
export function NotifySettings({ onInstall }: { onInstall: () => void }) {
  const { t, state, setState, notify } = useApp();
  const k = t.notify;
  const u = state.user;
  const [push, setPush] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  // регистрация готова заранее: на iPhone окно разрешения открывается только прямо из касания
  const reg = useRef<ServiceWorkerRegistration | null>(null);
  useEffect(() => {
    void pushState().then(setPush);
    void swReady()?.then((r) => { reg.current = r; });
  }, []);

  const saveHour = async (h: number) => { haptic(); setState(await api.profile({ remindHour: h })); };
  const saveTg = async () => { haptic(); setState(await api.profile({ remindTg: !u.remindTg })); };

  const toggle = async () => {
    setErr('');
    if (push === 'on') {
      haptic();
      setBusy(true);
      const endpoint = await unsubscribe();
      if (endpoint) await api.pushOff(endpoint).catch(() => undefined);
      setPush('off');
      setState(await api.state());
      setBusy(false);
      return;
    }
    if (!reg.current) return;
    // первым делом — подписка (она и показывает системное окно разрешения), без ожиданий перед ней
    const sub = await subscribe(reg.current, state.caps.push);
    setBusy(true);
    try {
      if (!sub) {
        const s = await pushState();
        setPush(s);
        setErr(s === 'denied' ? k.denied : k.blocked);
        return;
      }
      await api.pushOn(sub);
      haptic('success');
      setPush('on');
      setState(await api.state());
    } catch {
      setErr(t.error);
    } finally {
      setBusy(false);
    }
  };
  const test = async () => {
    haptic();
    setBusy(true);
    try {
      const r = await api.pushTest();
      notify(r.sent ? k.testSent : k.testFailed);
    } catch {
      notify(k.testFailed);
    } finally {
      setBusy(false);
    }
  };

  const deviceNote = push === 'unsupported' ? (tg ? k.inTelegram : k.unsupported)
    : push === 'ios-install' ? k.iosInstall
    : push === 'denied' ? k.denied
    : !state.caps.push && push ? k.noServer : '';
  const canToggle = (push === 'on' || push === 'off') && !!state.caps.push;
  return (
    <>
      <p className="lead rise" style={st(1)}>{k.lead}</p>
      <p className="q-small rise" style={st(2)}>{k.hour}</p>
      <div className="seg hours tile-in" style={st(3)}>
        {HOURS.map((h) => <button key={h} className={u.remindHour === h ? 'seg-b on' : 'seg-b'} onClick={() => void saveHour(h)}>{h < 0 ? k.off : `${h}:00`}</button>)}
      </div>
      <p className="q-small rise" style={st(4)}>{k.ways}</p>
      <div className="consent rise" style={st(5)}>
        <span className="road-body"><b>{k.tg}</b><span>{k.tgSub}</span></span>
        <Toggle on={u.remindTg} label={k.tg} onChange={() => void saveTg()} />
      </div>
      <div className="consent rise" style={st(6)}>
        <span className="road-body"><b>{k.device}</b><span>{k.deviceSub(u.pushDevices)}</span></span>
        {canToggle
          ? <Toggle on={push === 'on'} label={k.device} onChange={() => { if (!busy) void toggle(); }} />
          : <span className="mt-ico"><Icon name="lock" size={15} /></span>}
      </div>
      {deviceNote && <p className="note rise" style={st(7)}>{deviceNote}</p>}
      {err && <p className="note err">{err}</p>}
      {(push === 'unsupported' && tg) || push === 'ios-install'
        ? <button className="btn ghost wide tile-in" style={st(8)} onClick={() => { haptic(); onInstall(); }}><Icon name="install" size={16} />{k.toInstall}</button>
        : null}
      {push === 'on' && <button className="btn ghost wide tile-in" style={st(8)} disabled={busy} onClick={test}><Icon name="bell" size={16} />{k.test}</button>}
      <p className="note rise" style={st(9)}>{k.system}</p>
    </>
  );
}
