import { useEffect, useState } from 'react';
import { DAYS, MINUTES, PROFILE_TEXT, type JourneyView } from '@karta/core';
import { api, type Friend } from '../api';
import { useApp, type MenuSection } from '../ctx';
import { Choice, Count, Icon, Ring, Sheet, Toggle, st } from '../components';
import { Facts } from '../viz';
import { DEMO, haptic, requestContact, shareLink, tg } from '../tg';
import { installWay, standalone } from '../pwa';
import { Avatar, InstallGuide, NotifySettings } from './Device';
import { MapView, PlanChoice, TaskView, Weeks, findTask } from './Path';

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
    root: t.menu.title, account: t.account.title, map: t.result.title, goal: t.menu.goal, history: t.history.title, rhythm: t.rhythmEdit.title, access: t.access.title,
    notify: t.notify.title, install: t.install.title, invite: t.invite.title,
  };
  return (
    <Sheet title={titles[section]} onClose={back}>
      {section === 'root' && <Root onNav={onNav} onClose={onClose} />}
      {section === 'account' && <AccountForm />}
      {section === 'map' && 'result' in v && <MapView v={v as WithResult} i0={1} />}
      {section === 'goal' && 'plan' in v && <GoalPlan v={v as WithPlan} />}
      {section === 'history' && <History />}
      {section === 'rhythm' && <Rhythm onNav={onNav} />}
      {section === 'access' && <Access />}
      {section === 'invite' && <Invite />}
      {section === 'notify' && <NotifySettings onInstall={() => onNav('install')} />}
      {section === 'install' && <>
        <p className="lead rise" style={st(1)}>{t.install.lead}</p>
        <InstallGuide t={t} i0={2} />
        {standalone() && <button className="btn ghost wide tile-in" style={st(6)} onClick={() => { haptic(); onNav('notify'); }}><Icon name="bell" size={16} />{t.install.then}</button>}
      </>}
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
  const { t, state, openCoach } = useApp();
  const v = state.journey;
  const m = t.menu;
  const p = v.profile;
  const hasMap = 'result' in v;
  const hasPlan = 'plan' in v && !!(v as WithPlan).plan;
  const n = v.history.length;
  const a = state.user.account;
  const who = a.name || a.tgName;
  const accountLine = who ? t.account.signedAs(who) : t.account.viaTelegram;
  const [installed, setInstalled] = useState(false);
  useEffect(() => { void installWay().then((w) => setInstalled(w === 'installed')); }, []);
  const ways = [state.user.remindTg ? m.notifyWays.tg : '', state.user.pushDevices ? (state.user.pushDevices > 1 ? m.notifyWays.devices(state.user.pushDevices) : m.notifyWays.device) : ''].filter(Boolean);
  // Ики без даты — доступ для владельца и тестировщиков (FREE_ACCESS_IDS)
  const accessLine = state.user.coach && !state.user.coachUntil ? t.access.free
    : state.user.coach && state.user.coachUntil
    ? t.access.coach(new Date(state.user.coachUntil).toLocaleDateString(state.user.lang))
    : state.user.paid && state.user.subUntil
    ? t.access.sub(new Date(state.user.subUntil).toLocaleDateString(state.user.lang))
    : state.user.passes > 0 ? t.access.passes(state.user.passes)
      : v.paid ? t.access.cycle : t.access.none;
  return (
    <div className="menu">
      <Row i={0} icon="users" title={t.account.title} sub={accountLine} onClick={() => onNav('account')} />
      <Row i={1} icon="route" title={m.path} sub={m.now(m.stages[v.stage])} onClick={onClose} />
      <Row i={2} icon="gem" title={m.map} sub={hasMap ? m.mapSub : m.locked.map} locked={!hasMap} onClick={() => onNav('map')} />
      <Row i={3} icon="target" title={m.goal} sub={hasPlan ? (v as WithPlan).plan.goal : m.locked.goal} locked={!hasPlan} onClick={() => onNav('goal')} />
      <Row i={4} icon="clock" title={m.history} sub={n ? m.historySub(n) : hasPlan ? m.historyNow : m.locked.history} locked={!n && !hasPlan} onClick={() => onNav('history')} />
      <Row i={5} icon="sliders" title={m.rhythm} sub={p ? m.rhythmSub(p.minutes, p.days) : m.locked.rhythm} locked={!p} onClick={() => onNav('rhythm')} />
      <Row i={6} icon="bell" title={m.notify} sub={m.notifySub(state.user.remindHour, ways)} onClick={() => onNav('notify')} />
      {!DEMO && <Row i={7} icon="install" title={m.install} sub={m.installSub(installed)} onClick={() => onNav('install')} />}
      {!!state.user.invite.link && <Row i={8} icon="gift" title={m.invite} sub={m.inviteSub(state.user.invite.days, state.user.invite.invited)} onClick={() => onNav('invite')} />}
      <Row i={9} icon="chat" title={m.coach} sub={m.coachSub(state.user.coach)} onClick={() => { onClose(); openCoach(); }} />
      <Row i={10} icon="wallet" title={m.access} sub={accessLine} onClick={() => onNav('access')} />
    </div>
  );
}

function GoalPlan({ v }: { v: WithPlan }) {
  const { t } = useApp();
  const p = v.plan;
  const [peek, setPeek] = useState<string | null>(null);
  const task = peek ? findTask(p.weeks, peek) : null;
  if (task) return <><button className="pill back" onClick={() => { haptic(); setPeek(null); }}>← {t.plan.title}</button><TaskView item={task} goal={p.goal} /></>;
  return (
    <>
      <section className="goal-summary tile-in" style={st(1)}>
        <span className={`lvl lvl-${p.level}`}>{t.goal.levels[p.level]}</span>
        <h2>{p.goal}</h2>
        <p className="crit"><Icon name="target" size={14} />{t.goal.criterion}: {p.criterion}</p>
      </section>
      <Facts i0={2} items={[[`${p.progress}%`, t.track.progress], [`${p.unitsDone}/${p.unitsTotal}`, t.m.steps], [`${p.day}/28`, t.m.day]]} />
      <h3 className="rise" style={st(5)}>{t.plan.title}</h3>
      <Weeks weeks={p.weeks} current={p.week} onOpen={setPeek} />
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

function Rhythm({ onNav }: { onNav: (s: MenuSection) => void }) {
  const { t, state, act } = useApp();
  const p = state.journey.profile!;
  const P = PROFILE_TEXT[state.user.lang];
  const [f, setF] = useState({ situation: p.situation, minutes: p.minutes, days: p.days });
  const [saved, setSaved] = useState(false);
  const changed = f.situation !== p.situation || f.minutes !== p.minutes || f.days !== p.days;
  const save = async () => {
    haptic('success');
    if (await act({ type: 'profile', profile: { ...p, ...f } })) setSaved(true);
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
      <button className="link-row rise" style={st(16)} onClick={() => { haptic(); onNav('notify'); }}><Icon name="bell" size={15} />{t.rhythmEdit.notifyLink} ›</button>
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
  if (u.coach && !u.coachUntil) lines.push(t.access.free);
  else if (u.coach && u.coachUntil) lines.push(t.access.coach(new Date(u.coachUntil).toLocaleDateString(u.lang)));
  else if (u.paid && u.subUntil) lines.push(t.access.sub(new Date(u.subUntil).toLocaleDateString(u.lang)));
  if (u.passes > 0) lines.push(t.access.passes(u.passes));
  if (!u.paid && v.paid && !u.passes) lines.push(t.access.cycle);
  if (!lines.length) lines.push(t.access.none);
  return (
    <>
      <section className="tile tile-in" style={st(1)}>
        {lines.map((l) => <p key={l} className="access-line"><Icon name={v.paid || u.coach ? 'check' : 'lock'} size={15} />{l}</p>)}
        {u.paid && (u.coachUntil || u.subUntil) && <p className="note">{t.access.cancel}</p>}
      </section>
      {!u.paid && v.paid && <p className="note rise" style={st(2)}>{t.access.upgrade}</p>}
      {u.paid && !u.coach && <p className="note rise" style={st(2)}>{t.access.coachUp}</p>}
      {!u.coach && <PlanChoice i0={3} only={u.paid ? 'upgrade' : v.paid ? 'map' : undefined} />}
    </>
  );
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Аккаунт: вход через Telegram, прогресс на сервере; имя, обращение, город, контакты — по желанию. */
function AccountForm() {
  const { t, state, setState, restart } = useApp();
  const a = state.user.account;
  const k = t.account;
  const [f, setF] = useState({
    name: a.name ?? a.tgName ?? '', gender: a.gender ?? '', city: a.city ?? '', email: a.email ?? '', phone: a.phone ?? '',
    contactsConsent: a.contactsConsent, news: a.news,
  });
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const set = (patch: Partial<typeof f>) => { setMsg(''); setF({ ...f, ...patch }); };
  const needConsent = !!(f.email.trim() || f.phone.trim()) && !f.contactsConsent;
  const badEmail = !!f.email.trim() && !EMAIL_RE.test(f.email.trim());
  const save = async () => {
    setBusy(true);
    try {
      setState(await api.saveAccount(f));
      haptic('success');
      setMsg(k.saved);
    } catch {
      haptic('error');
      setMsg(t.error);
    } finally {
      setBusy(false);
    }
  };
  const shareNumber = async () => {
    haptic();
    if (await requestContact()) {
      // номер приходит боту — подтягиваем его из аккаунта
      setTimeout(async () => { const s = await api.state(); setState(s); setF((x) => ({ ...x, phone: s.user.account.phone ?? x.phone, contactsConsent: true })); }, 1500);
    }
  };
  const remove = async () => {
    if (!confirm) { haptic('error'); setConfirm(true); return; }
    setBusy(true);
    await api.deleteAccount().catch(() => undefined);
    await restart();
  };
  const genders: [string, string][] = [['f', k.genders.f], ['m', k.genders.m], ['', k.genders.none]];
  return (
    <>
      <section className="tile account-head tile-in" style={st(1)}>
        {a.tgPhoto || a.tgName ? <Avatar /> : <span className="mt-ico mint"><Icon name="check" size={16} /></span>}
        <span className="road-body">
          <b>{a.tgName ? k.signedAs(a.tgName + (a.tgUsername ? ` (@${a.tgUsername})` : '')) : k.viaTelegram}</b>
          <span>{k.saved_auto}</span>
        </span>
      </section>
      <label className="field rise" style={st(2)}><span>{k.name}</span>
        <input value={f.name} maxLength={60} onChange={(e) => set({ name: e.target.value })} placeholder={k.namePh} /></label>
      <p className="q-small rise" style={st(3)}>{k.gender}</p>
      <div className="seg tile-in" style={st(3)}>
        {genders.map(([g, l]) => <button key={g || 'none'} className={f.gender === g ? 'seg-b on' : 'seg-b'} onClick={() => { haptic(); set({ gender: g }); }}>{l}</button>)}
      </div>
      <label className="field rise" style={st(4)}><span>{k.city}</span>
        <input value={f.city} maxLength={80} onChange={(e) => set({ city: e.target.value })} placeholder={k.cityPh} /></label>
      <label className="field rise" style={st(5)}><span>{k.email}</span>
        <input type="email" inputMode="email" value={f.email} maxLength={160} onChange={(e) => set({ email: e.target.value })} placeholder="name@mail.com" /></label>
      {badEmail && <p className="note err">{k.badEmail}</p>}
      <label className="field rise" style={st(6)}><span>{k.phone}</span>
        <input type="tel" inputMode="tel" value={f.phone} maxLength={20} onChange={(e) => set({ phone: e.target.value })} placeholder="+7 900 000-00-00" /></label>
      {tg?.requestContact && <button className="btn ghost wide" onClick={shareNumber}>{k.share}</button>}
      <div className="consent rise" style={st(7)}>
        <span>{k.consent}</span>
        <Toggle on={f.contactsConsent} label={k.consent} onChange={() => { haptic(); set({ contactsConsent: !f.contactsConsent, news: f.contactsConsent ? false : f.news }); }} />
      </div>
      <div className="consent rise" style={st(8)}>
        <span>{k.news}</span>
        <Toggle on={f.news} label={k.news} onChange={() => { haptic(); set({ news: !f.news, contactsConsent: f.news ? f.contactsConsent : true }); }} />
      </div>
      {needConsent && <p className="note err">{k.needConsent}</p>}
      <button className="btn primary wide tile-in" style={st(9)} disabled={busy || needConsent || badEmail} onClick={save}>{k.save}</button>
      {msg && <p className="note center">{msg}</p>}
      <p className="note rise" style={st(10)}>{k.privacy}</p>
      <button className={confirm ? 'btn danger wide' : 'btn ghost wide'} disabled={busy} onClick={remove}>{confirm ? k.deleteConfirm : k.delete}</button>
      {confirm && <button className="btn ghost wide" onClick={() => setConfirm(false)}>{k.keep}</button>}
    </>
  );
}

/** «Пригласи друга»: личная ссылка, «Поделиться» и сколько друзей уже пришло. */
function Invite() {
  const { t, state } = useApp();
  const k = t.invite;
  const v = state.user.invite;
  const [copied, setCopied] = useState(false);
  return (
    <>
      <p className="lead rise" style={st(1)}>{k.lead(v.days)}</p>
      <section className="tile dev-card tile-in" style={st(2)}>
        <code className="invite-link">{v.link}</code>
        <button className="btn primary wide" onClick={() => { haptic(); void shareLink(v.link, k.text); }}><Icon name="send" size={16} />{k.share}</button>
        <button className="btn ghost wide" onClick={async () => {
          try { await navigator.clipboard.writeText(v.link); setCopied(true); haptic('success'); } catch { setCopied(false); }
        }}>{copied ? k.copied : k.copy}</button>
      </section>
      <div className="stats tile-in" style={st(3)}>
        <div className="tile stat"><b><Count value={v.invited} /></b><span className="muted">{k.invited}</span></div>
        <div className="tile stat"><b><Count value={v.rewarded} /></b><span className="muted">{k.rewarded}</span></div>
      </div>
      <Friends />
    </>
  );
}

/** Совместимость с друзьями по ссылке: как сильные стороны дополняют друг друга; можно выключить. */
function Friends() {
  const { t, state, setState } = useApp();
  const k = t.invite;
  const [list, setList] = useState<Friend[] | null>(null);
  useEffect(() => { api.friends().then((r) => setList(r.friends)).catch(() => setList([])); }, [state.user.compat]);
  const toggle = async () => {
    haptic();
    setState(await api.profile({ compat: !state.user.compat }));
  };
  return (
    <section className="tile compat tile-in" style={st(4)}>
      <span className="kicker"><Icon name="spark" size={14} />{k.compatTitle}</span>
      <p className="muted">{k.compatLead}</p>
      {state.user.compat && list?.length === 0 && <p className="note">{k.compatEmpty}</p>}
      {state.user.compat && list?.map((f) => (
        <div key={f.name + f.them.join()} className="compat-item">
          <b>{k.compatYou} + {f.name}</b>
          <span className="compat-names">{k.compatYou}: {f.me.join(', ')}</span>
          <span className="compat-names">{f.name}: {f.them.join(', ')}</span>
          {f.shared && <p>{f.shared}</p>}
          <p>{f.pair}</p>
          <p className="compat-together">{f.together}</p>
        </div>
      ))}
      <div className="consent">
        <span>{k.compatToggle}<small className="muted"> {k.compatNote}</small></span>
        <Toggle on={state.user.compat} label={k.compatToggle} onChange={toggle} />
      </div>
    </section>
  );
}
