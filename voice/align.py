# Match each recording to its script with a local speech recognizer -> voice/cuts.json (seconds per line)
# uv run --with transformers --with torch --with soundfile --with numpy --with scipy voice/align.py
import json, re, sys, difflib, numpy as np, soundfile as sf
from scipy.signal import resample_poly
from transformers import pipeline
L = json.load(open('voice/lines.json', encoding='utf8')); K = list(L); B = [K[:3]] + [K[i:i + 8] for i in range(3, len(K), 8)]
asr = pipeline('automatic-speech-recognition', model='openai/whisper-base.en' if '--en' in sys.argv else 'openai/whisper-base')
norm = lambda s: re.sub(r'[^a-z ]', '', re.sub(r'\[[^\]]*\]', '', s).lower()).split()
join = lambda s: ''.join(norm(s))
out = {} if '--all' in sys.argv else json.load(open('voice/cuts.json'))  # only new recordings unless --all
for g in 'mf':
    for b, ks in enumerate(B):
        name = f'{g}{b}'
        if name in out: continue
        x, sr = sf.read(f'voice/raw/{name}.mp3'); x = x.mean(1) if x.ndim > 1 else x
        hop = sr // 100; n = len(x) // hop; e = np.sqrt((x[:n * hop].reshape(n, hop) ** 2).mean(1)); th = max(.004, e.max() * .022); on = e > th
        segs, i = [], 0
        while i < n:
            if not on[i]: i += 1; continue
            j = i; quiet = 0
            while j < n and quiet < 24: quiet = 0 if on[j] else quiet + 1; j += 1
            end = j - quiet
            if end - i >= 4: segs.append([i, end])
            i = j
        tx = []
        for a, z in segs:
            c = x[max(0, a - 8) * hop:min(n, z + 12) * hop]; c = resample_poly(c, 160, sr // 100).astype(np.float32); c = np.concatenate([np.zeros(3200, np.float32), c / (abs(c).max() + 1e-6) * .9, np.zeros(4800, np.float32)])
            t = asr({'raw': c, 'sampling_rate': 16000}, generate_kwargs={'language': 'english', 'task': 'transcribe', 'max_new_tokens': 48})['text']; tx.append(join(t))
        lines = [(k, i, s) for k in ks for i, s in enumerate(L[k])]; want = [join(s) for *_, s in lines]; S, N = len(segs), len(lines)
        gap = [segs[s + 1][0] - segs[s][1] for s in range(S - 1)]
        def cost(l, a, z):
            got = ''.join(tx[a:z]); r = difflib.SequenceMatcher(None, got, want[l], autojunk=False).ratio() if got or want[l] else 1
            dur = (segs[z - 1][1] - segs[a][0]) / 100; cps = len(want[l]) / max(.05, dur); inner = max(gap[a:z - 1], default=0) / 100
            return (1 - r) * len(want[l]) + max(0, cps - 24) * .8 + max(0, 4.2 - cps) * 1.2 + max(0, inner - .7) * 4
        INF = 1e9; D = np.full((N + 1, S + 1), INF); P = np.zeros((N + 1, S + 1), int); D[0, 0] = 0
        for l in range(N):
            for a in range(S):
                if D[l, a] >= INF: continue
                for z in range(a + 1, min(S, a + 9) + 1):
                    c = D[l, a] + cost(l, a, z) - (min(gap[z - 1] / 100, 1.2) * 5 if z < S else 0)
                    if c < D[l + 1, z]: D[l + 1, z] = c; P[l + 1, z] = a
        z = S; cut = []
        for l in range(N, 0, -1): a = P[l, z]; cut.append((a, z)); z = a
        cut.reverse(); out[name] = [[round(segs[a][0] / 100, 2), round(segs[z - 1][1] / 100, 2)] for a, z in cut]
        print(f'== {name}  fragments {S}')
        for (k, i, s), (a, z) in zip(lines, cut):
            got = ' '.join(tx[a:z]); w = join(s); r = difflib.SequenceMatcher(None, got.replace(' ', ''), w, autojunk=False).ratio(); d = (segs[z - 1][1] - segs[a][0]) / 100
            if r < .72 or not 4 < len(w) / d < 26: print(f'  ? {k}{i} match {r:.2f} {d:.1f}s  want: {w}  heard: {got}')
# boundaries checked by hand: screams the recognizer cannot read
if len(out['m1']) == 16: out['m1'][8:11] = [[32.3, 35.43], [36.13, 40.81], [41.6, 45.39]]
# the model acted out [screaming] and then read the written scream too: start at the second one
for n, k, a in [('m1', 2, 9.76), ('m1', 6, 25.9), ('m1', 9, 37.25), ('m1', 10, 42.7), ('m1', 14, 56.5), ('f1', 9, 35.65), ('f1', 10, 40.52), ('f1', 14, 54.68), ('f3', 13, 54.08), ('f3', 2, 7.86)]: out[n][k][0] = a
json.dump(out, open('voice/cuts.json', 'w'))
