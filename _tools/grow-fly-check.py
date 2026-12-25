#!/usr/bin/env python3
"""A second route to the main claim of "grow-fly", sharing no code with the figures.

    pip install numpy brian2
    python3 _tools/grow-fly-check.py            (about 15 minutes, 2 GB of memory)

Reads assets/grow-fly/female.bin with its own decoder, grows three brains with numpy's own
binomial draws, and runs each for one second in Brian2 with the Shiu et al. equations.
The individuals differ from the page's (other random numbers); the MN9 counts should land in
the same range, and silencing Roundup should take most of them away.
"""
import gzip, json, os, struct
import numpy as np
from brian2 import (Network, NeuronGroup, PoissonInput, SpikeMonitor, Synapses, defaultclock,
                    mV, ms, Hz, prefs, seed)

prefs.codegen.target = 'cython'
HERE = os.path.dirname(os.path.abspath(__file__))

def read(path):
    raw = gzip.decompress(open(path, 'rb').read())
    n = struct.unpack('<I', raw[:4])[0]
    head = json.loads(raw[4:4 + n]); b = raw[4 + n:]; T = head['T']
    cnt = np.frombuffer(b, '<u2', 2 * T).reshape(T, 2).astype(int); p = 4 * T
    sign = np.frombuffer(b, np.uint8, T, p).astype(int) - 1; p += 2 * T
    keys, pc, wc, lo = [], [], [], 0
    for hi in head['cuts']:
        k = 0
        for _ in range(hi - lo):
            x = shift = 0
            while True:
                c = b[p]; p += 1; x |= (c & 127) << shift; shift += 7
                if c < 128: break
            k += x; keys.append(k)
        m = hi - lo
        pc += list(b[p:p + m]); wc += list(b[p + m:p + 2 * m]); p += 2 * m; lo = hi
    return head, cnt, sign, np.array(keys), np.array(pc), np.array(wc)

def grow(cnt, sign, keys, pc, wc, s):
    rng = np.random.default_rng(s); T = len(cnt)
    start = np.concatenate([[0], np.cumsum(cnt.ravel())])
    x = keys % 2; a = keys // 2 // T; b = keys // 2 % T
    prob = np.minimum(1, 2.0 ** (-pc / 2)); wm = 5 * 2.0 ** (wc / 2)
    pre, post, w = [], [], []
    for q in (0, 1):
        size = cnt[a, q] * cnt[b, q ^ x]
        m = rng.binomial(size, prob)
        for r in np.flatnonzero((m > 0) & (sign[a] != 0)):
            at = rng.choice(size[r], m[r], replace=False)
            nb = cnt[b[r], q ^ x[r]]
            pre.append(start[2 * a[r] + q] + at // nb); post.append(start[2 * b[r] + (q ^ x[r])] + at % nb)
            syn = np.maximum(1, np.round(wm[r] * rng.lognormal(-0.08, 0.4, m[r])))
            w.append(sign[a[r]] * syn)
    return np.concatenate(pre), np.concatenate(post), np.concatenate(w)

def brian(n, pre, post, w, stim, silent, s):
    seed(s); defaultclock.dt = 0.1 * ms
    eqs = '''dv/dt = (g - v) / (20*ms) : volt (unless refractory)
             dg/dt = -g / (5*ms) : volt (unless refractory)
             rfc : second'''
    G = NeuronGroup(n, eqs, threshold='v > 7*mV', reset='v = 0*mV; g = 0*mV', refractory='rfc', method='exact')
    G.v = 0 * mV; G.g = 0 * mV; G.rfc = 2.2 * ms
    keep = ~np.isin(pre, silent)
    S = Synapses(G, G, 'w : volt', on_pre='g_post += w', delay=1.8 * ms)
    S.connect(i=pre[keep], j=post[keep]); S.w = w[keep] * 0.275 * mV
    inputs = []
    for i in stim:
        G.rfc[i] = 0 * ms
        inputs.append(PoissonInput(G[i:i + 1], 'v', 1, 150 * Hz, weight=68.75 * mV))
    mon = SpikeMonitor(G, record=False)
    Network(G, S, mon, *inputs).run(1000 * ms)
    return np.array(mon.count)

head, cnt, sign, keys, pc, wc = read(os.path.join(HERE, '..', 'assets', 'grow-fly', 'female.bin'))
start = np.concatenate([[0], np.cumsum(cnt.ravel())])
cells = lambda name, sides=(0, 1): [int(i) for t in head['groups'][name] for q in sides
                                    for i in range(start[2 * t + q], start[2 * t + q + 1])]
sugar, mn9, ru = cells('sugar', (1,)), cells('mn9'), cells('roundup')
print('neurons', head['n'], 'sugar cells', len(sugar))
for s in (1, 2, 3):
    pre, post, w = grow(cnt, sign, keys, pc, wc, s)
    a = brian(head['n'], pre, post, w, sugar, [], s)
    b = brian(head['n'], pre, post, w, sugar, ru, s)
    print(f'brain {s}: {len(pre)} connections; MN9 {a[mn9].sum()}; Roundup silenced {b[mn9].sum()}', flush=True)
