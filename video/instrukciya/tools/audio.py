# Звук ролика: синтез музыки (104 BPM) и звуков по событиям, голос, ducking. usage: audio.py voice_dir sfx.json timeline.json out.wav
import sys, json, wave, numpy as np
SR = 48000
vdir, sfxf, tlf, out = sys.argv[1:5]
TL = json.load(open(tlf)); SFX = json.load(open(sfxf))
N = int((TL['end'] + 0.5) * SR); t_all = np.arange(N) / SR
rng = np.random.default_rng(7)
def env(n, a=0.005, d=0.2):
    t = np.arange(n) / SR; e = np.minimum(1, t / max(a, 1e-4)) * np.exp(-t / d); return e
def lp(x, fc):  # одноp. ФНЧ
    a = np.exp(-2 * np.pi * fc / SR); y = np.empty_like(x); acc = 0.0
    from scipy.signal import lfilter
    return lfilter([1 - a], [1, -a], x)
from scipy.signal import lfilter, butter, sosfilt
def bp(x, lo, hi): return sosfilt(butter(2, [lo, hi], 'band', fs=SR, output='sos'), x)
def hp(x, f): return sosfilt(butter(2, f, 'high', fs=SR, output='sos'), x)
def lpf(x, f): return sosfilt(butter(2, f, 'low', fs=SR, output='sos'), x)
def add(buf, x, t, g=1.0):
    i = int(t * SR); 
    if i >= len(buf): return
    if i < 0: x = x[-i:]; i = 0
    n = min(len(x), len(buf) - i); buf[i:i + n] += x[:n] * g
# ── музыка ─────────────────────────────────────────────
BPM = 104; B = 60 / BPM
mus = np.zeros(N)
S = {s['id']: s for s in TL['scenes']}
groove_on = S[3]['start']; hook_end = S[2]['start']; pay = S[7]['start']; end = TL['end']
roots = [57, 53, 48, 55]  # A F C G (midi)
chords = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]]
f = lambda m: 440 * 2 ** ((m - 69) / 12)
nb = int(end / B) + 2
def kick():
    n = int(0.32 * SR); t = np.arange(n) / SR; fr = 45 + 75 * np.exp(-t * 28)
    return np.sin(2 * np.pi * np.cumsum(fr) / SR) * env(n, 0.002, 0.12)
def hat():
    n = int(0.05 * SR); return hp(rng.standard_normal(n), 7000) * env(n, 0.001, 0.012)
K, H = kick(), hat()
for b in range(nb):
    tb = b * B; bar = b // 4
    if tb > end - 1.0: break
    groove = tb >= groove_on and not (pay - 1.2 <= tb < pay)
    if groove: add(mus, K, tb, 0.9)
    if tb >= groove_on - 0.01 or tb < hook_end: add(mus, H, tb + B / 2, 0.22 if groove else 0.12)
    # бас восьмыми
    if groove:
        r = roots[bar % 4] - 24
        for h in (0, 0.5):
            n = int(B * 0.45 * SR); tt = np.arange(n) / SR
            x = np.sin(2 * np.pi * f(r) * tt) + 0.3 * np.sin(2 * np.pi * 2 * f(r) * tt)
            add(mus, x * env(n, 0.004, 0.14), tb + h * B, 0.35)
# пэд: аккорд на такт
for bar in range(int(end / (4 * B)) + 1):
    tb = bar * 4 * B; n = int(4 * B * SR * 1.05); tt = np.arange(n) / SR
    x = np.zeros(n)
    for m in chords[bar % 4]:
        for det in (-0.08, 0.08):
            fr = f(m) * 2 ** (det / 12)
            x += np.sin(2 * np.pi * fr * tt) + 0.25 * np.sin(2 * np.pi * 2 * fr * tt) + 0.1 * np.sin(2 * np.pi * 3 * fr * tt)
    a = np.minimum(1, tt / 0.4) * np.minimum(1, (n / SR - tt) / 0.4)
    add(mus, x * a / 12, tb, 0.55 if tb < groove_on else 0.42)
# арпеджио после оплаты петли
for b in range(nb):
    tb = b * B
    if tb < pay or tb > end - 2.5: continue
    for q in range(4):
        m = chords[(b // 4) % 4][q % 3] + 12; n = int(0.22 * SR); tt = np.arange(n) / SR
        add(mus, np.sin(2 * np.pi * f(m) * tt) * env(n, 0.002, 0.07), tb + q * B / 4, 0.09)
mus = lpf(mus, 9000)
# ── звуки ──────────────────────────────────────────────
def noise(n): return rng.standard_normal(n)
def sweep(n, f0, f1, q=0.6):
    x = noise(n); out = np.zeros(n); steps = 24; L = n // steps
    for i in range(steps):
        fc = f0 * (f1 / f0) ** (i / steps); seg = x[i * L:(i + 1) * L + 200]
        y = bp(seg, max(60, fc * (1 - q / 2)), min(20000, fc * (1 + q / 2)))
        out[i * L:i * L + len(y)] += y * np.hanning(len(y))
    return out
def make(kind):
    if kind == 'click':
        n = int(0.06 * SR); tt = np.arange(n) / SR
        return (np.sin(2 * np.pi * 1800 * tt) * 0.6 + hp(noise(n), 3000) * 0.4) * env(n, 0.0005, 0.012)
    if kind == 'tick':
        n = int(0.05 * SR); tt = np.arange(n) / SR; return np.sin(2 * np.pi * 2600 * tt) * env(n, 0.0005, 0.01) * 0.7
    if kind == 'pop':
        n = int(0.12 * SR); tt = np.arange(n) / SR; fr = 300 + 900 * np.exp(-tt * 40)
        return np.sin(2 * np.pi * np.cumsum(fr) / SR) * env(n, 0.001, 0.04)
    if kind in ('whoosh', 'swish'):
        n = int((0.42 if kind == 'whoosh' else 0.26) * SR); x = sweep(n, 400, 5000)
        return x * np.sin(np.pi * np.arange(n) / n) ** 2 * (1.6 if kind == 'whoosh' else 0.9)
    if kind == 'suck':
        n = int(0.4 * SR); x = sweep(n, 5000, 300); return x * np.linspace(0, 1, n) ** 2 * 1.4
    if kind == 'thump':
        n = int(0.3 * SR); tt = np.arange(n) / SR; fr = 50 + 90 * np.exp(-tt * 30)
        return np.sin(2 * np.pi * np.cumsum(fr) / SR) * env(n, 0.002, 0.1) + lpf(noise(n), 900) * env(n, 0.001, 0.03) * 0.5
    if kind == 'hit':
        n = int(0.9 * SR); tt = np.arange(n) / SR; fr = 40 + 120 * np.exp(-tt * 18)
        return np.sin(2 * np.pi * np.cumsum(fr) / SR) * env(n, 0.002, 0.35) + lpf(noise(n), 2500) * env(n, 0.001, 0.08) * 0.6
    if kind == 'impact':
        n = int(1.6 * SR); tt = np.arange(n) / SR; fr = 35 + 100 * np.exp(-tt * 10)
        return np.sin(2 * np.pi * np.cumsum(fr) / SR) * env(n, 0.003, 0.6) + lpf(noise(n), 4000) * env(n, 0.001, 0.25) * 0.5
    if kind == 'riser':
        n = int(1.1 * SR); x = sweep(n, 300, 8000, 0.4); return x * np.linspace(0, 1, n) ** 2.5 * 1.2
    if kind == 'rewind':
        n = int(1.2 * SR); tt = np.arange(n) / SR
        fr = 900 - 600 * tt / 1.2 + 140 * np.sin(2 * np.pi * 9 * tt)
        x = np.sin(2 * np.pi * np.cumsum(fr) / SR) * 0.35 + sweep(n, 6000, 500) * 0.8
        return x * np.sin(np.pi * tt / 1.2) ** 0.7
    if kind == 'count':
        out = np.zeros(int(0.6 * SR))
        for i in range(5): add(out, make('tick'), i * 0.11, 0.8)
        return out
    if kind == 'shimmer':
        n = int(1.4 * SR); tt = np.arange(n) / SR; x = np.zeros(n)
        for m in (76, 81, 84, 88): x += np.sin(2 * np.pi * f(m) * tt) * env(n, 0.05, 0.5)
        return x / 4
    raise ValueError(kind)
fx = np.zeros(N)
cache = {}
for e in SFX:
    k = e['type']; x = cache.get(k)
    if x is None: x = cache[k] = make(k) / max(1e-6, np.max(np.abs(make(k))))
    add(fx, x, e['t'], 0.5 * e.get('gain', 1))
# ── голос ─────────────────────────────────────────────
vo = np.zeros(N)
from scipy.signal import resample_poly
for n_, ln in TL['lines'].items():
    w = wave.open(f'{vdir}/{n_}.wav'); sr = w.getframerate(); a = np.frombuffer(w.readframes(w.getnframes()), np.int16) / 32768
    if sr != SR: a = resample_poly(a, SR, sr)
    add(vo, a, ln['t'])
vo = hp(vo, 80)
# лёгкая компрессия голоса
pk = np.max(np.abs(vo)); vo = np.tanh(vo / pk * 1.6) / np.tanh(1.6)
# ducking: огибающая голоса
ev = lpf(np.abs(vo), 6); ev = ev / max(ev.max(), 1e-6)
duck = 1 - 0.55 * np.clip(ev * 3, 0, 1)
mix = vo * 1.0 + mus * duck * 0.30 + fx * 0.45
# хвост: затухание музыки в конце
fade = np.clip((TL['end'] + 0.4 - t_all) / 1.8, 0, 1); mix *= np.minimum(1, fade + 0.0)
mix = mix / np.max(np.abs(mix)) * 0.9
st = np.stack([mix, mix], 1)
with wave.open(out, 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((st * 32767).astype(np.int16).tobytes())
print('ok', out, round(N / SR, 2))
