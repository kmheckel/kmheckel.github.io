#!/usr/bin/env python3
"""A second route to the main claim of "grow-fly", sharing no code with the figures.

    pip install numpy brian2
    python3 _tools/grow-fly-check.py            (about 15 minutes, 2 GB of memory)
    python3 _tools/grow-fly-check.py --genes    (the gene genome instead: sugar, then sugar + bitter)

Reads assets/grow-fly/female.bin with its own decoder, grows three brains with numpy's own
binomial draws, and runs each for one second in Brian2 with the Shiu et al. equations.
The individuals differ from the page's (other random numbers); the MN9 counts should land in
the same range, and silencing Roundup should take most of them away.
"""
import gzip, json, os, struct, sys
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

def read_genes(path, gain=1.3, N=100000):
    """genes.bin -> the same tuple as read(), predicted here with numpy."""
    raw = gzip.decompress(open(path, 'rb').read())
    n = struct.unpack('<I', raw[:4])[0]
    head = json.loads(raw[4:4 + n]); b = raw[4 + n:]; T, d, M = head['T'], head['d'], head['M']
    p = 0
    def take(dtype, count):
        nonlocal p
        a = np.frombuffer(b, dtype, count, p); p += a.nbytes
        return a
    cnt = take('<u2', 2 * T).reshape(T, 2).astype(int); sign = take(np.uint8, T).astype(int) - 1; take(np.uint8, T)
    U = take(np.int8, T * d).reshape(T, d) * head['scale']['U']; V = take(np.int8, T * d).reshape(T, d) * head['scale']['V']
    sb = take(np.int8, T) * head['scale']['s']; rb = take(np.int8, T) * head['scale']['r']
    h = take('<f4', d); g = take('<f4', 2)
    def profile():
        nk = take(np.uint8, T); m = int(nk.sum(dtype=int)); where = take(np.uint8, m); code = take(np.uint8, m).astype(float)
        P = np.zeros((T, M), np.float32); P[np.repeat(np.arange(T), nk), where] = 2.0 ** ((code - 16) / 8)
        return P
    O, I = profile(), profile(); mir = np.array(head['mir'])
    cells = cnt.sum(1)
    O = O / np.maximum((cells[:, None] * (I + I[:, mir])).sum(0) / 2, 1).astype(np.float32)
    c0, c1 = cnt[:, 0].astype(np.float32), cnt[:, 1].astype(np.float32)
    keys, strength, total = np.zeros(0, int), np.zeros(0), np.zeros(0)
    for lo in range(0, T, 500):
        rows = np.arange(lo, min(lo + 500, T))
        for x in (0, 1):
            size = np.outer(c0[rows], c0 if x == 0 else c1) + np.outer(c1[rows], c1 if x == 0 else c0)
            z = (U[rows] * (h if x else 1)).astype(np.float32) @ V.T.astype(np.float32)
            z += (sb[rows][:, None] + rb[None, :] + g[x]).astype(np.float32)
            lam = np.exp(np.clip(z, -30, 12)) * (O[rows] @ (I[:, mir] if x else I).T) * size
            lam[sign[rows] == 0] = 0
            st = lam / np.maximum(cells, 1)[None, :]
            floor = strength.min() if len(strength) >= N else 0
            i, j = np.nonzero(st > floor)
            keys = np.concatenate([keys, (rows[i] * T + j) * 2 + x])
            strength = np.concatenate([strength, st[i, j]]); total = np.concatenate([total, lam[i, j]])
            if len(strength) > N:
                top = np.argpartition(-strength, N)[:N]
                keys, strength, total = keys[top], strength[top], total[top]
    a, bb, x = keys // 2 // T, keys // 2 % T, keys % 2
    size = np.where(x == 0, cnt[a, 0] * cnt[bb, 0] + cnt[a, 1] * cnt[bb, 1], cnt[a, 0] * cnt[bb, 1] + cnt[a, 1] * cnt[bb, 0])
    mean = total * gain / size
    cx, cw = np.array(head['curve']).T
    per = np.maximum(np.interp(np.log2(mean), cx, cw), mean)
    pc = np.clip(np.round(-2 * np.log2(np.minimum(mean / per, 1))), 0, 255)
    wc = np.clip(np.round(2 * np.log2(per / 5)), 0, 255)
    return head, cnt, sign, keys, pc, wc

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

genes = '--genes' in sys.argv
assets = os.path.join(HERE, '..', 'assets', 'grow-fly')
head, cnt, sign, keys, pc, wc = read_genes(os.path.join(assets, 'genes.bin')) if genes else read(os.path.join(assets, 'female.bin'))
start = np.concatenate([[0], np.cumsum(cnt.ravel())])
cells = lambda name, sides=(0, 1): [int(i) for t in head['groups'][name] for q in sides
                                    for i in range(start[2 * t + q], start[2 * t + q + 1])]
sugar, mn9, ru, bitter = cells('sugar', (1,)), cells('mn9'), cells('roundup'), cells('bitter')
print('neurons', head['n'], 'sugar cells', len(sugar))
for s in (1, 2, 3):
    pre, post, w = grow(cnt, sign, keys, pc, wc, s)
    a = brian(head['n'], pre, post, w, sugar, [], s)
    if genes:
        b = brian(head['n'], pre, post, w, sugar + bitter, [], s)
        print(f'brain {s}: {len(pre)} connections; MN9 {a[mn9].sum()}; with bitter {b[mn9].sum()}', flush=True)
    else:
        b = brian(head['n'], pre, post, w, sugar, ru, s)
        print(f'brain {s}: {len(pre)} connections; MN9 {a[mn9].sum()}; Roundup silenced {b[mn9].sum()}', flush=True)
