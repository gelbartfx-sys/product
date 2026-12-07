# Саунд-дизайн v2: трек 100 BPM со структурой (интро → дроп → брейк → второй дроп → финал),
# sidechain от бочки, ревербация, стерео; слоёные звуки событий; голос впереди, музыка уходит под него.
# usage: audio2.py voice_dir events.json timeline.json out.wav
import sys, json, wave, numpy as np
from scipy.signal import butter, sosfilt, fftconvolve, resample_poly
SR = 48000
vdir, evf, tlf, out = sys.argv[1:5]
TL = json.load(open(tlf)); EV = json.load(open(evf)); SFX, M = EV['sfx'], EV['marks']
END = TL['end']; N = int((END + 1.0) * SR)
rng = np.random.default_rng(11)
t_all = np.arange(N) / SR

def bf(x, kind, f, order=2):
    return sosfilt(butter(order, f, kind, fs=SR, output='sos'), x)
def env(n, a=0.003, d=0.2):
    t = np.arange(n) / SR; return np.minimum(1, t / max(a, 1e-4)) * np.exp(-t / d)
def mono(n): return rng.standard_normal(n)
def st(x, pan=0.0):  # моно → стерео с панорамой −1..1
    l = np.cos((pan + 1) * np.pi / 4); r = np.sin((pan + 1) * np.pi / 4)
    return np.stack([x * l * 1.414, x * r * 1.414], 1)
def add(buf, x, t, g=1.0):
    i = int(t * SR)
    if i >= len(buf): return
    if i < 0: x = x[-i:]; i = 0
    n = min(len(x), len(buf) - i); buf[i:i + n] += x[:n] * g
def ir(sec=2.2, seed=1):
    r = np.random.default_rng(seed); n = int(sec * SR); t = np.arange(n) / SR
    x = r.standard_normal(n) * np.exp(-t * 3.2); x = bf(x, 'low', 7000); x[:int(0.012 * SR)] = 0
    return x / np.sqrt(np.sum(x ** 2))
IRL, IRR = ir(seed=1), ir(seed=2)
def reverb(x2):
    return np.stack([fftconvolve(x2[:, 0], IRL)[:len(x2)], fftconvolve(x2[:, 1], IRR)[:len(x2)]], 1)
f = lambda m: 440 * 2 ** ((m - 69) / 12)

# ── музыка ──
BPM = 100; B = 60 / BPM
D1, BRK, D2, OUT, LOGO = M['drop1'], M['brk'], M['drop2'], M['outro'], M['logo']
def section(t):
    if t < D1: return 'intro'
    if t < BRK: return 'A'
    if t < D2: return 'break'
    if t < OUT: return 'B'
    return 'outro'
drums = np.zeros((N, 2)); bass = np.zeros((N, 2)); pad = np.zeros((N, 2)); arp = np.zeros((N, 2)); send = np.zeros((N, 2))
kick_env = np.zeros(N)
def kick(g=1.0):
    n = int(0.42 * SR); t = np.arange(n) / SR; fr = 48 + 110 * np.exp(-t * 32)
    body = np.sin(2 * np.pi * np.cumsum(fr) / SR) * env(n, 0.001, 0.16)
    click = bf(mono(n), 'high', 2500) * env(n, 0.0005, 0.006) * 0.5
    return np.tanh((body + click) * 1.6) * g
def clap():
    n = int(0.35 * SR); x = np.zeros(n)
    for d in (0, 0.011, 0.023):
        i = int(d * SR); m = bf(mono(n - i), 'band', [900, 4200]) * env(n - i, 0.0005, 0.05); x[i:] += m
    return x * 0.9
def hat(op=False):
    n = int((0.22 if op else 0.05) * SR); return bf(mono(n), 'high', 7500) * env(n, 0.0005, 0.08 if op else 0.014)
K1, CL, HC, HO = kick(), clap(), hat(), hat(True)
roots = [57, 53, 48, 55]; chords = [[57, 60, 64, 69], [53, 57, 60, 65], [48, 52, 55, 60], [55, 59, 62, 67]]
nb = int(END / B) + 2
for b in range(nb):
    tb = b * B; sec = section(tb); bar = b // 4; beat = b % 4
    if tb > END - 0.3: break
    if sec in ('A', 'B') or (sec == 'outro' and tb < LOGO - 0.05):
        add(drums, st(K1), tb, 0.95); add(kick_env, env(int(0.3 * SR), 0.002, 0.12), tb)
        if sec == 'B' and beat in (1, 3): add(drums, st(CL, 0.1), tb, 0.55); add(send, st(CL, 0.1), tb, 0.35)
        if sec == 'A' and beat in (1, 3): add(drums, st(CL, -0.1), tb, 0.25)
        for q in range(4):
            v = [0.5, 0.22, 0.32, 0.22][q] * (1.0 if sec == 'B' else 0.7)
            add(drums, st(HC, 0.25), tb + q * B / 4, v)
        if sec == 'B': add(drums, st(HO, -0.25), tb + B / 2, 0.22)
        # бас восьмыми
        r = roots[bar % 4] - 24
        for h in (0, 0.5):
            n = int(B * 0.48 * SR); tt = np.arange(n) / SR
            x = sum(np.sin(2 * np.pi * f(r) * k * tt) / k for k in range(1, 7))
            x = bf(x, 'low', 900) * env(n, 0.003, 0.17)
            add(bass, st(x), tb + h * B, 0.5)
    elif sec == 'intro' and beat == 0:   # сердцебиение
        add(drums, st(kick(0.55)), tb, 0.8); add(drums, st(kick(0.4)), tb + 0.28, 0.6)
    if sec == 'B':
        for q in range(4):
            m = chords[bar % 4][(b * 4 + q) % 4] + 12; n = int(0.25 * SR); tt = np.arange(n) / SR
            x = (np.sin(2 * np.pi * f(m) * tt) + 0.3 * np.sin(4 * np.pi * f(m) * tt)) * env(n, 0.002, 0.08)
            add(arp, st(x, 0.6 if q % 2 else -0.6), tb + q * B / 4, 0.16); add(send, st(x, 0.6 if q % 2 else -0.6), tb + q * B / 4, 0.12)
# пэд по тактам: тёмный в интро и брейке, ярче в частях A/B
for bar in range(int(END / (4 * B)) + 2):
    tb = bar * 4 * B
    if tb > END: break
    n = int(4 * B * SR * 1.08); tt = np.arange(n) / SR
    bright = section(tb + 0.1) in ('A', 'B')
    L = np.zeros(n); R = np.zeros(n)
    for m in chords[bar % 4][:3]:
        for det, side in ((-0.09, 0), (0.09, 1)):
            fr = f(m) * 2 ** (det / 12)
            x = np.sin(2 * np.pi * fr * tt) + 0.35 * np.sin(4 * np.pi * fr * tt) + (0.18 * np.sin(6 * np.pi * fr * tt) if bright else 0)
            (L if side == 0 else R)[:] += x
    a = np.minimum(1, tt / 0.5) * np.minimum(1, (n / SR - tt) / 0.5)
    x2 = np.stack([L * a, R * a], 1) / 10
    if not bright: x2 = np.stack([bf(x2[:, 0], 'low', 900), bf(x2[:, 1], 'low', 900)], 1) * 1.3
    add(pad, x2, tb, 0.55); add(send, x2, tb, 0.25)
# дрон в интро
n = int(D1 * SR); tt = np.arange(n) / SR
dr = (np.sin(2 * np.pi * 55 * tt) + 0.5 * np.sin(2 * np.pi * 82.4 * tt)) * np.minimum(1, tt / 2.0) * 0.18
add(pad, st(dr), 0, 1.0)
# sidechain: пэд и бас качаются от бочки
sc = 1 - 0.6 * np.clip(bf(kick_env, 'low', 30) * 6, 0, 1)
music = drums + bass * sc[:, None] + pad * sc[:, None] + arp
# ── звуки событий ──
def sweep(n, f0, f1, q=0.5):
    x = mono(n); outp = np.zeros(n); steps = 28; Lh = n // steps
    for i in range(steps):
        fc = f0 * (f1 / f0) ** (i / steps); s = x[i * Lh:(i + 1) * Lh + 300]
        if len(s) < 50: continue
        y = bf(s, 'band', [max(60, fc * (1 - q / 2)), min(20000, fc * (1 + q / 2))]); outp[i * Lh:i * Lh + len(y)] += y * np.hanning(len(y))
    return outp
def norm(x): return x / max(1e-9, np.max(np.abs(x)))
def make(kind):
    if kind == 'click':
        n = int(0.07 * SR); tt = np.arange(n) / SR
        return norm(np.sin(2 * np.pi * 1700 * tt) * env(n, 0.0005, 0.01) + bf(mono(n), 'high', 3500) * env(n, 0.0003, 0.004) * 0.8 + np.sin(2 * np.pi * 180 * tt) * env(n, 0.001, 0.02) * 0.6)
    if kind == 'tick':
        n = int(0.06 * SR); tt = np.arange(n) / SR; return norm(np.sin(2 * np.pi * 2600 * tt) * env(n, 0.0005, 0.012))
    if kind == 'clock':
        n = int(0.08 * SR); return norm(bf(mono(n), 'band', [1800, 4200]) * env(n, 0.0003, 0.008) + bf(mono(n), 'band', [600, 1200]) * env(n, 0.0005, 0.02) * 0.6)
    if kind == 'pop':
        n = int(0.14 * SR); tt = np.arange(n) / SR; fr = 280 + 1100 * np.exp(-tt * 45)
        return norm(np.sin(2 * np.pi * np.cumsum(fr) / SR) * env(n, 0.001, 0.045))
    if kind in ('whoosh', 'swish'):
        n = int((0.55 if kind == 'whoosh' else 0.3) * SR); x = sweep(n, 300, 6000) * np.sin(np.pi * np.arange(n) / n) ** 2
        tone = np.sin(2 * np.pi * np.cumsum(np.linspace(180, 900, n)) / SR) * np.sin(np.pi * np.arange(n) / n) ** 3 * 0.25
        return norm(x + tone)
    if kind == 'riser':
        n = int(1.6 * SR); tt = np.arange(n) / SR
        x = sweep(n, 250, 9000, 0.4) * (tt / tt[-1]) ** 2.2
        saw = sum(np.sin(2 * np.pi * k * np.cumsum(np.linspace(110, 440, n)) / SR) / k for k in range(1, 6)) * (tt / tt[-1]) ** 2 * 0.25
        return norm(x + saw)
    if kind == 'revcym':
        n = int(0.6 * SR); x = bf(mono(n), 'high', 4000) * np.exp(-np.arange(n)[::-1] / SR * 6); return norm(x)
    if kind in ('drop', 'impact'):
        n = int(2.0 * SR); tt = np.arange(n) / SR; fr = 34 + 120 * np.exp(-tt * 9)
        sub = np.sin(2 * np.pi * np.cumsum(fr) / SR) * env(n, 0.002, 0.7)
        crack = bf(mono(n), 'low', 5000) * env(n, 0.0005, 0.06) * 0.7
        return norm(np.tanh((sub + crack) * 1.5))
    if kind == 'stamp':
        n = int(0.4 * SR); tt = np.arange(n) / SR; fr = 70 + 160 * np.exp(-tt * 40)
        return norm(np.sin(2 * np.pi * np.cumsum(fr) / SR) * env(n, 0.001, 0.09) + bf(mono(n), 'band', [1500, 5000]) * env(n, 0.0003, 0.01) * 0.6)
    if kind == 'ding':
        n = int(1.8 * SR); tt = np.arange(n) / SR
        x = np.sin(2 * np.pi * 880 * tt + 2.2 * np.exp(-tt * 3) * np.sin(2 * np.pi * 1320 * tt)) * env(n, 0.002, 0.6)
        return norm(x + 0.4 * np.sin(2 * np.pi * 1760 * tt) * env(n, 0.002, 0.3))
    if kind == 'shimmer':
        n = int(1.8 * SR); x = np.zeros(n)
        for i, m in enumerate([81, 84, 88, 93, 96]):
            nn = n - int(i * 0.06 * SR); tt = np.arange(nn) / SR; x[n - nn:] += np.sin(2 * np.pi * f(m) * tt) * env(nn, 0.002, 0.5)
        return norm(x)
    if kind == 'count':
        o = np.zeros(int(0.7 * SR))
        for i in range(6):
            nn = int(0.05 * SR); tt = np.arange(nn) / SR; add(o, np.sin(2 * np.pi * (1800 + i * 220) * tt) * env(nn, 0.0005, 0.012), i * 0.09)
        return norm(o)
    if kind == 'break':
        n = int(1.4 * SR); return norm(sweep(n, 6000, 200, 0.6) * np.linspace(1, 0, n) ** 1.5 + np.sin(2 * np.pi * np.cumsum(np.linspace(120, 40, n)) / SR) * env(n, 0.003, 0.5) * 0.8)
    raise ValueError(kind)
fx = np.zeros((N, 2)); fxsend = np.zeros((N, 2)); cache = {}
VOL = {'click': 0.5, 'tick': 0.32, 'clock': 0.45, 'pop': 0.45, 'whoosh': 0.6, 'swish': 0.38, 'riser': 0.5, 'revcym': 0.45, 'drop': 0.95, 'impact': 0.85,
       'stamp': 0.6, 'ding': 0.45, 'shimmer': 0.4, 'count': 0.35, 'break': 0.6}
REV = {'whoosh': 0.3, 'swish': 0.2, 'ding': 0.5, 'shimmer': 0.6, 'drop': 0.35, 'impact': 0.35, 'riser': 0.25, 'stamp': 0.2, 'pop': 0.15, 'break': 0.4}
for e in SFX:
    k = e['type']; x = cache.get(k)
    if x is None: x = cache[k] = make(k)
    pan = e.get('pan', 0)
    if k in ('whoosh', 'swish', 'riser'):   # панорама едет вместе с движением
        n = len(x); p = np.linspace(-pan, pan, n) if pan else np.zeros(n)
        x2 = np.stack([x * np.cos((p + 1) * np.pi / 4) * 1.414, x * np.sin((p + 1) * np.pi / 4) * 1.414], 1)
    else: x2 = st(x, pan)
    g = VOL[k] * e.get('gain', 1)
    add(fx, x2, e['t'], g); add(fxsend, x2, e['t'], g * REV.get(k, 0.08))
# ── голос ──
vo = np.zeros(N)
for n_, ln in TL['lines'].items():
    w = wave.open(f'{vdir}/{n_}.wav'); sr = w.getframerate(); a = np.frombuffer(w.readframes(w.getnframes()), np.int16) / 32768
    if sr != SR: a = resample_poly(a, SR, sr)
    add(vo, a, ln['t'])
vo = bf(vo, 'high', 85); vo = vo + bf(vo, 'band', [2500, 5000]) * 0.35   # присутствие
pk = np.max(np.abs(vo)); vo = np.tanh(vo / pk * 1.8) / np.tanh(1.8)
ev = bf(np.abs(vo), 'low', 5); ev = ev / max(ev.max(), 1e-9)
duck = 1 - 0.62 * np.clip(ev * 3.5, 0, 1)
wet = reverb(send + fxsend) * 0.9
bus = (music + wet * 0.6) * duck[:, None] * 0.55 + fx * 0.9 + st(vo) * 0.62
fade = np.clip((END + 0.8 - t_all) / 2.2, 0, 1); bus *= fade[:, None]
bus = np.tanh(bus * 1.1) / np.tanh(1.1)
bus = bus / np.max(np.abs(bus)) * 0.92
with wave.open(out, 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((bus * 32767).astype(np.int16).tobytes())
print('ok', out, round(N / SR, 2))
