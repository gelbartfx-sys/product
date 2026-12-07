import { useEffect, useMemo, useRef, useState } from 'react';
import { COACH_SUGGESTIONS, coachGreeting, voiceGreeting } from '@karta/core';
import { api, ApiError, type CoachMessage } from '../api';
import { useApp } from '../ctx';
import { Count, Icon, Sheet, st } from '../components';
import { Buddy } from '../buddy';
import { DEMO, haptic, tg } from '../tg';
import { canSpeakOnDevice, listener, Phrases, Speaker, type Listener } from '../voice';
import { createCall, type Call } from '../call';
import { CallView } from './Call';

/*
 * Ики — ИИ-сопровождение по треку. Знает цель, план, задачи на сегодня, отметки и самочувствие,
 * помнит важное из разговоров. Ответ печатается по мере появления и сразу звучит — с первой фразы.
 * Без версии с Ики — экран, который продаёт её (AIDA): не один на один с задачей.
 */

const VOICE_KEY = 'iki-voice';
const readVoice = () => { try { return localStorage.getItem(VOICE_KEY) !== 'off'; } catch { return true; } };
const saveVoice = (on: boolean) => { try { localStorage.setItem(VOICE_KEY, on ? 'on' : 'off'); } catch { /* только на сессию */ } };

export function Coach({ prefill, onClose }: { prefill?: string; onClose: () => void }) {
  const { state } = useApp();
  return (
    <Sheet title="" onClose={onClose}>
      {state.user.coach ? <Chat prefill={prefill} /> : <CoachPay />}
    </Sheet>
  );
}

function CoachPay() {
  const { t, state, buy } = useApp();
  const c = t.coach.pay;
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const onBuy = async () => {
    if (!tg && !DEMO) return setMsg(t.paywall.disabled);
    setBusy(true);
    haptic();
    const ok = await buy('coach');
    setBusy(false);
    if (!ok) setMsg(t.paywall.failed);
  };
  return (
    <div className="coach-pay">
      <div className="hero-buddy rise" style={st(0)}><Buddy size={84} track tappable /></div>
      <span className="kicker center rise" style={st(1)}>{c.kicker}</span>
      <h2 className="center rise" style={st(1)}>{c.title}</h2>
      <p className="lead center rise" style={st(2)}>{c.lead}</p>
      <div className="chat sample tile-in" style={st(3)} aria-hidden>
        <div className="bubble me">{c.sample[0]}</div>
        <div className="bubble ai"><span className="ai-name"><Buddy size={14} />{t.coach.name}</span>{c.sample[1]}</div>
      </div>
      <ul className="pay-items">
        {c.items.map(([icon, text], n) => (
          <li key={text} className="rise" style={st(4 + n)}><span className="mt-ico mint"><Icon name={icon} size={15} /></span>{text}</li>
        ))}
      </ul>
      <p className="note rise" style={st(8)}>{c.includes}</p>
      <div className="pay-price tile-in" style={st(9)}><b><Count value={state.priceCoach} /> ⭐</b><span>{c.price}</span></div>
      <button className="btn primary emerald wide tile-in" style={st(10)} disabled={busy} onClick={onBuy}>{c.buy}</button>
      {DEMO && !msg && <p className="note center">{t.paywall.demo}</p>}
      {msg && <p className="note center err">{msg}</p>}
    </div>
  );
}

function Chat({ prefill }: { prefill?: string }) {
  const { t, state, notify, setState } = useApp();
  const c = t.coach;
  const lang = state.user.lang;
  const [msgs, setMsgs] = useState<CoachMessage[]>([]);
  const [info, setInfo] = useState<{ memo: string | null; used: number; limit: number } | null>(null);
  const [text, setText] = useState(prefill ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [speaking, setSpeaking] = useState(false);
  const [voice, setVoice] = useState(readVoice);
  const [mic, setMic] = useState<Listener | null>(null);
  const [listening, setListening] = useState(false);
  const [memory, setMemory] = useState(false);
  const [call, setCall] = useState<Call | null>(null);
  const end = useRef<HTMLDivElement>(null);
  // озвучку могут выключить посреди ответа — фразы проверяют актуальное значение
  const voiceRef = useRef(voice);
  voiceRef.current = voice;
  const speaker = useMemo(() => new Speaker(lang, state.caps.voice, (s) => setSpeaking(s === 'speaking')), [lang, state.caps.voice]);
  const canVoice = (state.caps.voice && !DEMO) || DEMO || canSpeakOnDevice();

  useEffect(() => () => speaker.stop(), [speaker]);
  useEffect(() => () => call?.end(), [call]);
  useEffect(() => {
    api.coach().then((r) => { setMsgs(r.messages); setInfo(r); }).catch(() => setInfo({ memo: null, used: 0, limit: 30 }));
    void listener(lang, state.caps.listen).then(setMic);
  }, [lang, state.caps.listen]);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end', behavior: 'smooth' }); }, [msgs, busy]);

  const name = state.user.account.name || state.user.account.tgName;
  const greeting = coachGreeting(state.journey, lang, name);
  // голосовой разговор: в демо — диктовка Claude, в приложении — микрофон и распознавание на сервере
  const canCall = DEMO || (state.caps.listen && !!navigator.mediaDevices?.getUserMedia);
  const startCall = () => {
    // звук и микрофон включаются только из касания — поэтому разговор стартует прямо здесь
    haptic();
    speaker.stop();
    const c2 = createCall(lang, state.caps);
    void c2.start(voiceGreeting(state.journey, lang, name));
    setCall(c2);
  };
  const endCall = () => {
    call?.end();
    setCall(null);
    api.coach().then((r) => { setMsgs(r.messages); setInfo(r); }).catch(() => undefined);
  };
  const left = info ? Math.max(0, info.limit - info.used) : null;

  const send = async (raw: string) => {
    const q = raw.trim();
    if (!q || busy) return;
    if (left === 0) return setError(c.limit);
    haptic();
    speaker.stop();
    if (voice) speaker.unlock();
    setError('');
    setText('');
    setBusy(true);
    setMsgs((m) => [...m, { role: 'user', text: q }, { role: 'assistant', text: '' }]);
    const phrases = new Phrases((s) => { if (voiceRef.current) speaker.say(s); });
    try {
      const r = await api.coachSend(q, (d) => {
        phrases.push(d);
        setMsgs((m) => {
          const copy = m.slice();
          const last = copy[copy.length - 1];
          copy[copy.length - 1] = { ...last, text: last.text + d };
          return copy;
        });
      });
      phrases.end();
      haptic('success');
      if (r.memo) notify(c.remembered);
      // Ики отметил задачи — обновим путь, чтобы галочки появились и на экране «Мой путь»
      if (r.checked.length) notify(c.checked(r.checked.length));
      if (r.changed.length) notify(c.changed);
      if (r.checked.length || r.changed.length) void api.state().then(setState).catch(() => undefined);
      setInfo((x) => (x ? { ...x, used: x.used + 1 } : x));
      if (r.memo) void api.coach().then((x) => setInfo(x)).catch(() => undefined);
    } catch (e) {
      haptic('error');
      const status = (e as { status?: number }).status;
      // причина мелким шрифтом — чтобы по снимку экрана было видно, что сломалось
      const why = e instanceof ApiError && e.body.message ? ` (${e.body.message})` : '';
      const quota = e instanceof ApiError && e.body.error === 'quota';
      setError(quota ? c.tired : status === 429 ? c.limit : status === 503 ? c.disabled : c.failed + why);
      setMsgs((m) => (m[m.length - 1]?.role === 'assistant' && !m[m.length - 1].text ? m.slice(0, -1) : m));
    } finally {
      setBusy(false);
    }
  };

  const toggleVoice = () => {
    haptic();
    const on = !voice;
    setVoice(on);
    saveVoice(on);
    if (!on) speaker.stop();
  };

  const onMic = async () => {
    if (!mic) return;
    haptic();
    if (voice) speaker.unlock();
    if (listening) {
      setListening(false);
      try {
        const said = await mic.stop();
        if (said) await send(said);
      } catch {
        setError(c.failed);
      }
      return;
    }
    speaker.stop();
    try {
      setListening(true);
      await mic.start((p) => setText(p));
    } catch {
      setListening(false);
      setError(c.micDenied);
    }
  };

  const mood = busy && !msgs[msgs.length - 1]?.text ? 'think' : speaking ? 'talk' : 'idle';
  const last = msgs[msgs.length - 1];

  if (call) return <CallView call={call} onEnd={endCall} onText={endCall} />;
  if (memory) {
    return <Memory memo={info?.memo ?? null} onBack={() => setMemory(false)} onForget={async () => {
      await api.coachClear().catch(() => undefined);
      setMsgs([]);
      setInfo((x) => (x ? { ...x, memo: null } : x));
      setMemory(false);
    }} />;
  }

  return (
    <div className="coach">
      <header className="coach-head tile-in" style={st(0)}>
        <Buddy size={48} mood={mood} tappable />
        <span className="ch-body">
          <b>{c.name}</b>
          <span className="muted">{busy ? c.thinking : listening ? c.listen : c.status}</span>
        </span>
        {canVoice && (
          <button className={voice ? 'icon-btn on' : 'icon-btn'} aria-label={voice ? c.voiceOn : c.voiceOff} onClick={toggleVoice}>
            <Icon name={voice ? 'volume' : 'mute'} size={18} />
          </button>
        )}
        <button className="icon-btn" aria-label={c.memory} onClick={() => { haptic(); setMemory(true); }}><Icon name="book" size={18} /></button>
      </header>

      <div className="chat" aria-live="polite">
        <div className="bubble ai rise" style={st(1)}><span className="ai-name"><Buddy size={14} />{c.name}</span>{greeting}</div>
        {msgs.map((m, n) => (
          <div key={n} className={m.role === 'user' ? 'bubble me' : 'bubble ai'}>
            {m.role === 'assistant' && <span className="ai-name"><Buddy size={14} mood={n === msgs.length - 1 ? mood : 'idle'} />{c.name}</span>}
            {m.text || <span className="dots" aria-label={c.thinking}><i /><i /><i /></span>}
          </div>
        ))}
      </div>

      {!busy && (msgs.length === 0 || last?.role === 'assistant') && (
        <div className="chips">
          {COACH_SUGGESTIONS[lang].map((s, n) => (
            <button key={s} className="suggest tile-in" style={st(n + 2)} onClick={() => send(s)}>{s}</button>
          ))}
        </div>
      )}
      {error && <p className="note center err">{error}</p>}
      {left !== null && left <= 5 && left > 0 && <p className="note center">{c.left(left)}</p>}
      {/* до этой метки прокручиваем: последние сообщения и подсказки видны над полем ввода */}
      <div ref={end} className="chat-end" />

      <div className="composer">
        {speaking && <button className="pill stop" onClick={() => { haptic(); speaker.stop(); }}><Icon name="stop" size={12} />{c.stop}</button>}
        <div className="composer-row">
          <textarea value={text} rows={1} maxLength={1000} placeholder={listening ? c.listen : c.placeholder}
            onChange={(e) => setText(e.target.value)}
            // клавиатура телефона поднимается не сразу — после неё возвращаем в кадр последние сообщения
            onFocus={() => setTimeout(() => end.current?.scrollIntoView({ block: 'end' }), 350)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void send(text); } }} />
          {/* как в Claude: пусто — диктовка в поле и голосовой режим; есть текст — отправить */}
          {listening ? (
            <button className="round-btn rec" aria-label={c.micStop} onClick={onMic}><Icon name="send" size={20} /></button>
          ) : text.trim() ? (
            <button className="round-btn send" aria-label={c.send} disabled={busy} onClick={() => send(text)}><Icon name="send" size={19} /></button>
          ) : (
            <>
              {mic && <button className="icon-round" aria-label={c.mic} onClick={onMic}><Icon name="mic" size={20} /></button>}
              {canCall
                ? <button className="round-btn" aria-label={t.call.voiceMode} onClick={startCall}><Icon name="wave" size={20} /></button>
                : <button className="round-btn send" aria-label={c.send} disabled><Icon name="send" size={19} /></button>}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function Memory({ memo, onBack, onForget }: { memo: string | null; onBack: () => void; onForget: () => Promise<void> }) {
  const { t } = useApp();
  const c = t.coach;
  const [confirm, setConfirm] = useState(false);
  const lines = (memo ?? '').split('\n').filter(Boolean);
  return (
    <div className="coach-memory">
      <button className="pill back" onClick={() => { haptic(); onBack(); }}>← {c.name}</button>
      <h2 className="rise">{c.memory}</h2>
      <p className="note rise" style={st(1)}>{c.memoryLead}</p>
      <section className="tile tile-in" style={st(2)}>
        {lines.length
          ? lines.map((l, n) => {
            const m = l.match(/^(\d{4}-\d{2}-\d{2}): (.*)$/);
            return <p key={n} className="memo-line"><Icon name="spark" size={13} /><span>{m ? m[2] : l}</span>{m && <small>{m[1].slice(5).split('-').reverse().join('.')}</small>}</p>;
          })
          : <p className="note">{c.memoryEmpty}</p>}
      </section>
      <button className={confirm ? 'btn danger wide' : 'btn ghost wide'} onClick={async () => {
        if (!confirm) { haptic('error'); setConfirm(true); return; }
        await onForget();
      }}>{confirm ? c.forgetConfirm : c.forget}</button>
    </div>
  );
}
