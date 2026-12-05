"""Musique originale générée par synthèse (aucun sample, libre de droits) : boucle électro 124 BPM."""
import numpy as np, wave

SR = 44100


def env(n, a=0.005, d=0.2):
    t = np.arange(n) / SR
    return np.minimum(1, t / a) * np.exp(-t / d)


def note(f, dur, kind='saw', d=0.25, vol=0.3):
    n = int(dur * SR); t = np.arange(n) / SR
    if kind == 'saw':
        w = sum(np.sin(2 * np.pi * f * k * t) / k for k in range(1, 8))
    elif kind == 'square':
        w = sum(np.sin(2 * np.pi * f * k * t) / k for k in range(1, 9, 2))
    else:
        w = np.sin(2 * np.pi * f * t)
    return vol * w * env(n, 0.005, d)


def kick(dur=0.3):
    n = int(dur * SR); t = np.arange(n) / SR
    f = 50 + 120 * np.exp(-t * 30)
    return 0.9 * np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 9)


def hat(dur=0.05, vol=0.12):
    n = int(dur * SR); r = np.random.default_rng(1).standard_normal(n)
    r = np.diff(r, prepend=0)
    return vol * r * np.exp(-np.arange(n) / SR * 80)


def clap(dur=0.18):
    n = int(dur * SR); r = np.random.default_rng(2).standard_normal(n)
    return 0.3 * r * np.exp(-np.arange(n) / SR * 22)


def hz(m): return 440 * 2 ** ((m - 69) / 12)


def track(seconds, path, bpm=124):
    beat = 60 / bpm; n = int(seconds * SR) + SR
    out = np.zeros(n)
    def add(sig, at):
        i = int(at * SR); j = min(n, i + len(sig)); out[i:j] += sig[:j - i]
    prog = [(57, [57, 60, 64]), (53, [53, 57, 60]), (48, [55, 60, 64]), (55, [55, 59, 62])]  # Am F C G
    bars = int(seconds / (4 * beat)) + 1
    for b in range(bars):
        root, chord = prog[b % 4]; t0 = b * 4 * beat
        for k in range(4):
            add(kick(), t0 + k * beat)
            add(hat(), t0 + k * beat + beat / 2)
            add(hat(vol=0.06), t0 + k * beat + beat * 0.75)
            if k in (1, 3): add(clap(), t0 + k * beat)
        for k in range(8):  # basse en croches
            add(note(hz(root - 12), beat / 2, 'square', 0.12, 0.22), t0 + k * beat / 2)
        for k in (0, 1.5, 2.5, 3.5):  # accords syncopés
            for m in chord: add(note(hz(m + 12), beat * 0.6, 'saw', 0.18, 0.07), t0 + k * beat)
        mel = [chord[2] + 12, chord[1] + 12, chord[0] + 24, chord[2] + 12]
        if b % 2: 
            for k, m in enumerate(mel): add(note(hz(m), beat * 0.45, 'sine', 0.2, 0.12), t0 + k * beat + beat * 0.5)
    out = out[:int(seconds * SR)]
    fade = int(0.8 * SR); out[-fade:] *= np.linspace(1, 0, fade); out[:int(0.02 * SR)] *= np.linspace(0, 1, int(0.02 * SR))
    out = np.tanh(out * 1.2); out /= np.max(np.abs(out)) * 1.12
    pcm = (out * 32767).astype(np.int16)
    with wave.open(path, 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())


if __name__ == '__main__':
    import sys
    track(float(sys.argv[1]), sys.argv[2])
