"""Synthesize a ~51 s seamless bossa-lounge loop (elevator/bathroom music). Original composition."""
import sys, wave
import numpy as np

SR = 44100
BPM = 75
BEAT = 60 / BPM
BARS = 16
L = int(round(BARS * 4 * BEAT * SR))           # loop length in samples (51.2 s)
TAIL = int(6 * SR)
rng = np.random.default_rng(7)
L_buf = L + TAIL
left = np.zeros(L_buf); right = np.zeros(L_buf)

def mtof(m): return 440.0 * 2 ** ((m - 69) / 12)

def add(sig, start_s, pan=0.0):
    i = int(start_s * SR)
    if i < 0: i += L
    n = min(len(sig), L_buf - i)
    if n <= 0: return
    gl = np.cos((pan + 1) * np.pi / 4); gr = np.sin((pan + 1) * np.pi / 4)
    left[i:i+n] += sig[:n] * gl * 1.414
    right[i:i+n] += sig[:n] * gr * 1.414

def env(n_on, n_tot, att, dec, rel):
    t = np.arange(n_tot) / SR
    e = np.exp(-t / dec) * np.minimum(1, t / att)
    if n_on < n_tot:
        r = np.exp(-(np.arange(n_tot - n_on)) / (rel * SR))
        e[n_on:] *= r
    return e

def epiano(m, dur, vel):
    f = mtof(m); tot = dur + 1.2
    n = int(tot * SR); t = np.arange(n) / SR
    idx = 1.6 * np.exp(-t / 0.35) + 0.25
    s = np.sin(2*np.pi*f*t + idx*np.sin(2*np.pi*f*t))
    s += 0.25 * np.sin(2*np.pi*2*f*t) * np.exp(-t/0.6)
    s *= 1 + 0.12 * np.sin(2*np.pi*4.5*t)              # tremolo
    return vel * s * env(int(dur*SR), n, 0.006, 1.8, 0.25)

def vibes(m, dur, vel):
    f = mtof(m); tot = dur + 2.0
    n = int(tot * SR); t = np.arange(n) / SR
    s = np.sin(2*np.pi*f*t) + 0.18*np.sin(2*np.pi*4*f*t)*np.exp(-t/0.25) + 0.06*np.sin(2*np.pi*10*f*t)*np.exp(-t/0.08)
    s *= 1 + 0.3 * np.sin(2*np.pi*5.2*t)               # motor vibrato
    return vel * s * env(int(dur*SR), n, 0.003, 2.2, 0.4)

def bass(m, dur, vel):
    f = mtof(m); tot = dur + 0.3
    n = int(tot * SR); t = np.arange(n) / SR
    s = np.sin(2*np.pi*f*t) + 0.3*np.sin(2*np.pi*2*f*t)*np.exp(-t/0.3) + 0.1*np.sin(2*np.pi*3*f*t)*np.exp(-t/0.15)
    return vel * s * env(int(dur*0.9*SR), n, 0.012, 1.2, 0.06)

def shaker(vel):
    n = int(0.09 * SR)
    w = rng.standard_normal(n); w = np.diff(w, prepend=0); w = np.diff(w, prepend=0)
    e = np.minimum(1, np.arange(n)/(0.012*SR)) * np.exp(-np.arange(n)/(0.025*SR))
    return vel * w * e / 4

def rim(vel):
    n = int(0.06 * SR); t = np.arange(n)/SR
    s = np.sin(2*np.pi*1700*t) * np.exp(-t/0.012) + 0.4*rng.standard_normal(n)*np.exp(-t/0.004)
    return vel * s

# chord: (root midi for bass, voicing)
C = {
 'Cmaj9': (36, [59,62,64,67]), 'Am9': (33, [60,64,67,71]), 'Dm9': (38, [60,64,65,69]),
 'G13': (31, [59,64,65,69]), 'Em7': (40, [62,64,67,71]), 'A7b9': (33, [61,64,67,70]),
 'Fmaj9': (41, [64,67,69,72]), 'Bb9': (34, [62,65,68,72]), 'A7': (33, [61,64,67,71]),
 'Dm7': (38, [60,65,69,72]), 'G7': (31, [59,65,67,71]),
}
prog = [['Cmaj9'],['Am9'],['Dm9'],['G13'],['Em7'],['A7b9'],['Dm9'],['G13'],
        ['Fmaj9'],['Bb9'],['Em7'],['A7'],['Dm9'],['G13'],['Cmaj9'],['Dm7','G7']]
mel = [
 [(0,2,76),(2,2,74)], [(0,1.5,72),(1.5,2.5,71)], [(0,1,69),(1,1,72),(2,2,76)], [(0,2,77),(2,2,76)],
 [(0,2,74),(2,2,71)], [(0,1,73),(1,1,70),(2,2,69)], [(0,1.5,69),(1.5,.5,72),(2,2,76)], [(0,4,74)],
 [(0,2,79),(2,2,76)], [(0,2,74),(2,2,72)], [(0,1,71),(1,1,74),(2,2,79)], [(0,2,76),(2,2,73)],
 [(0,2,77),(2,2,76)], [(0,2,74),(2,2,71)], [(0,3,71),(3,1,74)], [(0,2,77),(2,2,74)],
]

def hum(): return rng.normal(0, 0.008)

for b in range(BARS):
    t0 = b * 4 * BEAT
    chords = prog[b]
    span = 4 / len(chords)
    for ci, name in enumerate(chords):
        root, voic = C[name]
        cs = t0 + ci * span * BEAT
        # bass: bossa pattern (root / fifth)
        pat = [(0,1.5,root),(1.5,.5,root+7),(2,1.5,root+7),(3.5,.5,root)] if span == 4 else [(0,1.5,root),(1.5,.5,root+7)]
        for pb, pd, pm in pat:
            add(bass(pm, pd*BEAT, 0.34), cs + pb*BEAT + hum(), 0.0)
        # piano comping
        hits = ([(0,1.2),(1.5,.8),(2.5,1.2)] if b % 2 == 0 else [(.5,.9),(1.5,1.2),(3,.9)]) if span == 4 else [(0,1.2),(1,.8)]
        for hb, hd in hits:
            for k, m in enumerate(voic):
                add(epiano(m, hd*BEAT, 0.075 * (0.9 + 0.2*rng.random())), cs + hb*BEAT + hum() + k*0.004, -0.35)
    # melody
    for mb, md, mm in mel[b]:
        add(vibes(mm, md*BEAT*0.95, 0.16), t0 + mb*BEAT + hum(), 0.35)
    # shaker 8ths, rim bossa clave
    for e in range(8):
        add(shaker(0.05 if e % 2 else 0.028), t0 + e*BEAT/2 + hum()*0.5, 0.5)
    clave = [0, 1.5, 3] if b % 2 == 0 else [1, 2.5]
    for cb in clave:
        add(rim(0.05), t0 + cb*BEAT, -0.2)

# fold tail onto the start for a seamless loop
for ch in (left, right):
    ch[:TAIL] += ch[L:L+TAIL]
left, right = left[:L], right[:L]

# circular reverb (wraps naturally because the loop is circular)
def reverb(x, seed):
    r = np.random.default_rng(seed)
    n = int(2.2 * SR); t = np.arange(n)/SR
    ir = r.standard_normal(n) * np.exp(-t/0.55)
    ir = np.convolve(ir, np.ones(8)/8, mode='same')     # darken
    ir /= np.sqrt(np.sum(ir**2))
    H = np.fft.rfft(np.pad(ir, (0, L - n)))
    return np.fft.irfft(np.fft.rfft(x) * H, n=L)
wetL, wetR = reverb(left, 1), reverb(right, 2)
outL = left + 0.28 * wetL; outR = right + 0.28 * wetR

peak = max(np.abs(outL).max(), np.abs(outR).max())
outL = np.tanh(outL / peak * 1.1) * 0.7; outR = np.tanh(outR / peak * 1.1) * 0.7
st = np.stack([outL, outR], axis=1)
pcm = (st * 32767).astype('<i2')
with wave.open(sys.argv[1], 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
print(f"wrote {sys.argv[1]}: {L/SR:.1f}s")
