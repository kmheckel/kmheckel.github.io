#!/usr/bin/env python3
"""Fit the gene model of "grow-fly" to the female wiring and write assets/grow-fly/genes.bin.

    python3 _tools/grow-fly-genes.py --flywire DIR --cache CACHE            (LONG: about a quarter hour)
    python3 _tools/grow-fly-genes.py --flywire DIR --cache CACHE --lineage  (the lineage control, longer)

--flywire is the folder grow-fly.py reads. The connections file also says in which neuropil (brain
region) each connection sits, and the classification file gives developmental hemilineages.

The model. Every type t has 16 "sender" numbers U[t], 16 "receiver" numbers V[t], one bias of each
kind, and a neuropil profile: its output and input synapses per cell in each neuropil ("R" means
its own side). Total synapses from type a to type b on side x (0 same, 1 crossed):

    overlap(a, b, x)  x  exp(U[a].V[b] (times h when crossed) + s[a] + r[b] + g[x])

The overlap term is Peters' rule. The numbers are fitted to all type pairs at once, by maximising a
Poisson likelihood with plain numpy (Adam-like steps, fixed seed). Turning the genes back into a
rule table is done in JavaScript, assets/grow-fly/grow-fly-genes.js.

The fit is deterministic on one machine; another BLAS may move the last digits.
"""
import argparse, gzip, importlib.util, json, os, struct, time
import numpy as np, pandas as pd

HERE = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location('gf', os.path.join(HERE, 'grow-fly.py'))
gf = importlib.util.module_from_spec(spec); spec.loader.exec_module(gf)

CH = 1100          # sender types per step
D = 16             # genes per type and direction
FIT_SHARE = 0.03   # a type's profile keeps neuropils with at least this share of its synapses (in the fit)
SHIP_SHARE = 0.08  # and this share in the shipped genome

def load(d):
    X = gf.female(d); G = gf.table(X); T = G['T']; t = G['t']; side = X['side']
    cl = pd.read_csv(os.path.join(d, 'fafb_classification.csv.gz'), dtype=str).fillna('')
    assert (cl.root_id.values == X['ids']).all()
    con = pd.read_csv(os.path.join(d, 'fafb_connections.csv.gz'), usecols=['pre_root_id', 'post_root_id', 'neuropil', 'syn_count'],
                      dtype={'pre_root_id': str, 'post_root_id': str, 'neuropil': str, 'syn_count': np.int32})
    ids = pd.Index(X['ids']); pre = ids.get_indexer(con.pre_root_id); post = ids.get_indexer(con.post_root_id)
    where = con.neuropil.fillna('NONE')
    names = sorted(where.unique()); index = {s: i for i, s in enumerate(names)}; M = len(names)
    mir = np.array([index.get(s[:-2] + ('_L' if s.endswith('_R') else '_R'), i) if s.endswith(('_L', '_R')) else i
                    for i, s in enumerate(names)])
    m = where.map(index).values; c = con.syn_count.values
    def profile(neu):
        frame = np.where(side[neu] == 1, m, mir[m])
        P = np.zeros((T, M)); np.add.at(P, (t[neu], frame), c)
        return P / G['cnt'].sum(1)[:, None]
    key = G['key']; a = key // 2 // T; b = key // 2 % T; x = key % 2
    cr = (side[X['pre']] != side[X['post']]).astype(np.int64)
    k2, inv = np.unique((t[X['pre']] * T + t[X['post']]) * 2 + cr, return_inverse=True)
    assert (k2 == key).all()
    tot = np.bincount(inv, X['syn'].astype(float)); num = np.bincount(inv)
    hl = cl.hemilineage.values
    lin = pd.DataFrame(dict(t=t, h=hl)).query('h!=""').groupby('t').h.agg(lambda s: s.value_counts().index[0])
    lnames = sorted(set(lin)); L = np.full(T, -1)
    for k, v in lin.items():
        L[k] = lnames.index(v)
    return dict(T=T, M=M, mir=mir, O=profile(pre), I=profile(post), a=a, b=b, x=x, tot=tot, num=num, key=key,
                cnt=G['cnt'], tsign=G['tsign'], other=G['other'], names=G['names'], L=L, nlin=len(lnames))

def gz(b):
    return len(gzip.compress(bytes(b), 9, mtime=0))

def profiles(Z, minshare):
    """Quantise the profiles to 8 bits (steps of 2^(1/8)); returns what survives and its bytes."""
    out = []; parts = []
    for P in (Z['O'], Z['I']):
        s = P.sum(1, keepdims=True); keep = (P >= np.maximum(minshare * s, 1e-9)) & (P > 0)
        code = np.where(keep, np.clip(np.round(8 * np.log2(np.maximum(P, .25))), -15, 239) + 16, 0).astype(np.uint8)
        out.append(np.where(keep, 2.0 ** ((code.astype(float) - 16) / 8), 0))
        parts.append(keep.sum(1).astype(np.uint8).tobytes() + np.nonzero(keep)[1].astype(np.uint8).tobytes() + code[keep].tobytes())
    return out[0], out[1], parts

def exposure(Z, minshare):
    O, I, parts = profiles(Z, minshare)
    mir = Z['mir']; cnt = Z['cnt']; n = cnt.sum(1).astype(float)
    den = (n[:, None] * (I + I[:, mir])).sum(0) / 2
    Od = (O / np.maximum(den, 1)).astype(np.float32)
    c0 = cnt[:, 0].astype(np.float32); c1 = cnt[:, 1].astype(np.float32)
    E = []
    for xx in (0, 1):
        K = Od @ (I if xx == 0 else I[:, mir]).astype(np.float32).T
        K *= np.outer(c0, c0 if xx == 0 else c1) + np.outer(c1, c1 if xx == 0 else c0)
        E.append(K)
    return E, gz(b''.join(parts))

def quant(M):
    s = np.percentile(np.abs(M), 99.5) / 127 + 1e-12
    q = np.clip(np.round(M / s), -127, 127)
    return (q * s).astype(np.float32), q.astype(np.int8), float(s)

def fit(Z, E, d=D, iters=200, lr=0.1, L=None, own=None, verbose=False):
    """Poisson fit of tot ~ E * exp(s_a + r_b + g_x + U_a . (h_x * V_b)).
    L, own: lineage variant, U_a = LU[lineage of a] + own private numbers (types with no lineage keep all d)."""
    T = Z['T']; a, b, x, tot = Z['a'], Z['b'], Z['x'], Z['tot']
    Ys = [(a[x == xx], b[x == xx], tot[x == xx].astype(np.float32)) for xx in (0, 1)]
    rng = np.random.default_rng(0)
    P = dict(U=rng.normal(0, .1, (T, d)).astype(np.float32), V=rng.normal(0, .1, (T, d)).astype(np.float32),
             s=np.zeros(T, np.float32), r=np.zeros(T, np.float32), h=np.ones(d, np.float32), g=np.zeros(2, np.float32))
    if L is not None:
        nlin = Z['nlin']; has = L >= 0
        P['LU'] = rng.normal(0, .1, (nlin, d)).astype(np.float32); P['LV'] = rng.normal(0, .1, (nlin, d)).astype(np.float32)
        mask = np.ones((T, d), np.float32); mask[has, own:] = 0; P['U'] *= mask; P['V'] *= mask
    P['g'] += np.log(tot.sum() / (E[0].sum() + E[1].sum()))
    mo = {k: np.zeros_like(v) for k, v in P.items()}; vo = {k: np.zeros_like(v) for k, v in P.items()}
    def full():
        if L is None:
            return P['U'], P['V']
        U = P['U'].copy(); V = P['V'].copy(); has = L >= 0
        U[has] += P['LU'][L[has]]; V[has] += P['LV'][L[has]]
        return U, V
    for it in range(iters):
        t0 = time.time(); loss = 0
        order = rng.permutation(T)
        for c0 in range(0, T, CH):
            rows = order[c0:c0 + CH]; U, V = full(); Ur = U[rows]
            gU = np.zeros_like(Ur); gV = np.zeros_like(V); gs = np.zeros(len(rows), np.float32); gr = np.zeros(T, np.float32)
            gh = np.zeros(d, np.float32); gg = np.zeros(2, np.float32)
            inv = np.full(T, -1); inv[rows] = np.arange(len(rows))
            for xx in (0, 1):
                hv = V if xx == 0 else V * P['h']
                z = Ur @ hv.T
                z += P['s'][rows][:, None]; z += P['r'][None, :]; z += P['g'][xx]
                np.clip(z, -30, 12, out=z); lam = np.exp(z, out=z); lam *= E[xx][rows]
                ya, yb, yv = Ys[xx]; m = inv[ya] >= 0; ra = inv[ya[m]]; cb = yb[m]; y = yv[m]
                loss += float(lam.sum() - (y * np.log(np.maximum(lam[ra, cb], 1e-9))).sum())
                np.subtract.at(lam, (ra, cb), y)      # lam is now d loss / d z
                gU += lam @ hv; G2 = lam.T @ Ur; gV += G2 if xx == 0 else G2 * P['h']
                if xx == 1:
                    gh += (G2 * V).sum(0)
                gs += lam.sum(1); gr += lam.sum(0); gg[xx] = lam.sum()
            # divide each gradient by the synapses that touch the parameter, so rare types move too
            outn = np.bincount(a, tot, T)[rows].astype(np.float32) + 20
            inn = (np.bincount(b, tot, T).astype(np.float32) * len(rows) / T) + 20
            grads = dict(U=(rows, gU / outn[:, None]), V=(None, gV / inn[:, None]),
                         h=(None, gh / (tot.sum() * len(rows) / T)), g=(None, gg / (tot.sum() * len(rows) / T)),
                         s=(rows, gs / outn), r=(None, gr / inn))
            if L is not None:
                gUf = np.zeros((T, d), np.float32); gUf[rows] = gU
                LU = np.zeros((Z['nlin'], d), np.float32); LV = np.zeros_like(LU); has = L >= 0
                np.add.at(LU, L[has], gUf[has]); np.add.at(LV, L[has], gV[has])
                no = np.bincount(L[has], np.where(np.isin(np.arange(T), rows), np.bincount(a, tot, T), 0)[has], Z['nlin']) + 20
                ni = np.bincount(L[has], np.bincount(b, tot, T)[has], Z['nlin']) * len(rows) / T + 20
                grads['LU'] = (None, (LU / no[:, None]).astype(np.float32)); grads['LV'] = (None, (LV / ni[:, None]).astype(np.float32))
                grads['U'] = (rows, grads['U'][1] * mask[rows]); grads['V'] = (None, grads['V'][1] * mask)
            for k, (ix, gk) in grads.items():
                sl = slice(None) if ix is None else ix
                mo[k][sl] = .8 * mo[k][sl] + .2 * gk; vo[k][sl] = .98 * vo[k][sl] + .02 * gk * gk
                lrk = lr * (1 if it < iters * .6 else .35)
                P[k][sl] -= lrk * (mo[k][sl] / .2 * .2) / (np.sqrt(vo[k][sl]) + 1e-4)
        if verbose and it % 10 == 0:
            print('  step', it, 'loss %.4g' % loss, '%.1f s' % (time.time() - t0), flush=True)
    # round to 8 bits
    Q = dict(h=P['h'], g=P['g']); blob = b''
    for k, v in P.items():
        if k in ('h', 'g'):
            blob += v.tobytes(); continue
        q, iq, _ = quant(v)
        if L is not None and k in ('U', 'V'):
            q *= mask; iq = iq[mask > 0]
        Q[k] = q; blob += iq.tobytes()
    if L is not None:
        has = L >= 0; U = Q['U'].copy(); V = Q['V'].copy(); U[has] += Q['LU'][L[has]]; V[has] += Q['LV'][L[has]]
        blob += L.astype(np.int16).tobytes(); Q['U'], Q['V'] = U, V
    return Q, gz(blob)

def recall(Z, E, Q, N=100000):
    """Share of the top N real rules (by synapses per receiving cell) among the model's top N."""
    T = Z['T']; n = Z['cnt'].sum(1).astype(float)
    ninv = (1 / np.maximum(n, 1)).astype(np.float32)
    ks = []; vs = []; thr = 0.0
    for c0 in range(0, T, CH):
        rows = np.arange(c0, min(c0 + CH, T))
        for xx in (0, 1):
            hv = Q['V'] if xx == 0 else Q['V'] * Q['h']
            z = Q['U'][rows] @ hv.T + Q['s'][rows][:, None] + Q['r'][None, :] + Q['g'][xx]
            lam = np.exp(np.clip(z, -30, 12)) * E[xx][rows]
            lam *= Z['tsign'][rows][:, None] != 0
            st = lam * ninv[None, :]
            i, j = np.nonzero(st > thr)
            ks.append((rows[i].astype(np.int64) * T + j) * 2 + xx); vs.append(st[i, j])
        if sum(map(len, vs)) > 3 * N:
            K = np.concatenate(ks); v = np.concatenate(vs); o = np.argpartition(-v, N)[:N]
            thr = v[o].min(); ks, vs = [K[o]], [v[o]]
    K = np.concatenate(ks); v = np.concatenate(vs); K = K[np.argpartition(-v, N)[:N]]
    top = np.argsort(-Z['tot'] / n[Z['b']], kind='stable')[:N]
    return float(np.isin((Z['a'][top] * T + Z['b'][top]) * 2 + Z['x'][top], K).mean())

def pack(Z, Q):
    """genes.bin: a JSON head, the neuron list and signs, the genes, the neuropil profiles."""
    cnt = Z['cnt']
    a, b, x, tot, num = Z['a'], Z['b'], Z['x'], Z['tot'], Z['num']
    size = np.where(x == 0, cnt[a, 0] * cnt[b, 0] + cnt[a, 1] * cnt[b, 1], cnt[a, 0] * cnt[b, 1] + cnt[a, 1] * cnt[b, 0])
    # one global curve: synapses per possible pair -> synapses per connected pair
    lm = np.log2(tot / size); w = tot / num
    curve = [(e + .5, float(np.exp(np.mean(np.log(w[(lm >= e) & (lm < e + 1)])))))
             for e in np.arange(np.floor(lm.min()), np.ceil(lm.max())) if ((lm >= e) & (lm < e + 1)).sum() > 30]
    body = bytearray()
    body += cnt.astype('<u2').tobytes() + (Z['tsign'] + 1).astype(np.uint8).tobytes() + Z['other'].astype(np.uint8).tobytes()
    scale = {}
    for k in ('U', 'V', 's', 'r'):
        _, iq, scale[k] = quant(Q[k])
        body += iq.tobytes()
    body += Q['h'].astype('<f4').tobytes() + Q['g'].astype('<f4').tobytes()
    O, I, parts = profiles(Z, SHIP_SHARE)
    body += parts[0] + parts[1]
    groups = {}
    for name, types in dict(sugar=['LB3'], mn9=['CB0701'], roundup=['CB0553'], bitter=['LB1a', 'LB1b'],
                            rounddown=['DNge080'], cb0219=['CB0219'], cb0480=['CB0480']).items():
        groups[name] = [int(i) for i in np.flatnonzero(np.isin(Z['names'], types))]
    Os, Is = exposure(Z, SHIP_SHARE)[0]
    head = dict(T=Z['T'], n=int(cnt.sum()), d=D, M=Z['M'], mir=Z['mir'].tolist(), scale=scale, curve=curve, groups=groups,
                # for the overlap-only control: one constant that gets the total synapse count right
                flat=float(np.log(tot.sum() / (float(Os.sum()) + float(Is.sum())))))
    h = json.dumps(head, separators=(',', ':')).encode()
    return gzip.compress(struct.pack('<I', len(h)) + h + bytes(body), 9, mtime=0)

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--flywire', required=True); ap.add_argument('--cache', required=True)
    ap.add_argument('--lineage', action='store_true')
    args = ap.parse_args()
    os.makedirs(args.cache, exist_ok=True)
    Z = load(args.flywire)
    E, pbytes = exposure(Z, FIT_SHARE)
    if args.lineage:
        L = Z['L']; has = np.flatnonzero(L >= 0)
        shuffled = L.copy(); shuffled[has] = np.random.default_rng(1).permutation(L[has])
        E8, pb = exposure(Z, SHIP_SHARE)
        for label, kw in (('hemilineage genes + 4 own', dict(d=16, L=L, own=4)), ('same, lineage labels shuffled', dict(d=16, L=shuffled, own=4)),
                          ('8 genes per type, no lineage', dict(d=8))):
            Q, gb = fit(Z, E8, iters=150, **kw)
            print('%-32s %d bytes; share of the top 100,000 real rules recovered: %.3f' % (label, gb + pb, recall(Z, E8, Q)), flush=True)
        return
    cache = os.path.join(args.cache, 'genes.npz')
    if os.path.exists(cache):
        print('using the fit already in', cache)
        Q = dict(np.load(cache))
    else:
        Q, _ = fit(Z, E, verbose=True)
        np.savez(cache, **Q)
    blob = pack(Z, Q)
    open(os.path.join(HERE, '..', 'assets', 'grow-fly', 'genes.bin'), 'wb').write(blob)
    E8, _ = exposure(Z, SHIP_SHARE)
    print('genes.bin', len(blob), 'bytes; top 100,000 real rules recovered: %.3f' % recall(Z, E8, Q))

if __name__ == '__main__':
    main()
