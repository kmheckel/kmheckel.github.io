#!/usr/bin/env python3
"""Fly numbers and figure data for _drafts/pond.md.

Input: the male CNS connectome v1.0 (Berg et al., Cell 2026; CC BY 4.0), from
https://male-cns.janelia.org/download/, packed by _tools/pond-pack.py as malecns.npz (CSR arrays
ids, indptr, post, syn, sign, plus super_class, sub_class, side, cell_type), with the
body-annotations feather beside it in raw/.  Run:  OMP_NUM_THREADS=1 python3 _tools/pond-fly.py /path/to/malecns
Writes assets/pond/fly.json and prints every fly number in the post.  Under a minute.

Definitions: connections of >=5 synapses; premotor = nerve-cord intrinsic neurons; leg motor
neurons = vnc_motor with subclass fl/ml/hl; a "muscle" is a motor-neuron type name.
"""
import sys, os, json
import numpy as np, pandas as pd

D = sys.argv[1]
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'pond', 'fly.json')
m = np.load(D + '/malecns.npz', allow_pickle=True)
n = len(m['ids'])
a = pd.read_feather(D + '/raw/body-annotations-male-cns-v1.0-minconf-0.5.feather',
                    columns=['bodyId', 'trumanHl', 'somaNeuromere']).set_index('bodyId').reindex(m['ids'])
hl = a.trumanHl.fillna('').astype(str).values
nm = a.somaNeuromere.fillna('').astype(str).values
sup, ct, side, sub, sign = (m[k].astype(str) if k != 'sign' else m[k]
                            for k in ('super_class', 'cell_type', 'side', 'sub_class', 'sign'))
pre = np.repeat(np.arange(n), np.diff(m['indptr']))
post, syn = m['post'], m['syn']
mn = (sup == 'vnc_motor') & np.isin(sub, ['fl', 'ml', 'hl'])
SEG = {'fl': 'T1', 'ml': 'T2', 'hl': 'T3'}
LEGS = [(l, s) for l in ('fl', 'ml', 'hl') for s in ('L', 'R')]
LEGNAME = ['front L', 'front R', 'middle L', 'middle R', 'hind L', 'hind R']

def edges(th):
    k = (syn >= th) & mn[post] & (sup[pre] == 'vnc_intrinsic')
    return pre[k], post[k], syn[k]

# ---------------- 1. wire stays local ----------------
P, Q, W = edges(5)
tseg = np.array([SEG[x] for x in sub[Q]])
def local(PP):
    return W[(nm[PP] == tseg) & (side[PP] == side[Q])].sum() / W.sum()
rng = np.random.default_rng(0)
sh = [local(P[rng.permutation(len(P))]) for _ in range(100)]
LOCAL = {'real': float(local(P)), 'shuffled': float(np.mean(sh)), 'sd': float(np.std(sh))}
print('same segment and side %.3f; sources shuffled %.3f +- %.3f' % (LOCAL['real'], LOCAL['shuffled'], LOCAL['sd']))

# ---------------- 2. recipes ----------------
mus = sorted(x for x in set.intersection(*[set(ct[mn & (sub == l) & (side == s)]) for l, s in LEGS]) if x)
mi = {x: i for i, x in enumerate(mus)}
valid = hl != ''
rows = np.array([mi.get(x, -1) for x in ct[Q]])
legi = np.array([LEGS.index((s, d)) if (s, d) in LEGS else -1 for s, d in zip(sub[Q], side[Q])])

def recipes(group, use=None):
    keep = valid[P] & (rows >= 0) & (legi >= 0)
    if use is not None:
        keep &= use[P]
    g, gi = np.unique(group[P[keep]], return_inverse=True)
    col = 2 * gi + (side[P[keep]] == side[Q[keep]])
    out = np.zeros((6, len(mus), 2 * len(g)))
    np.add.at(out, (legi[keep], rows[keep], col), W[keep])
    out /= np.maximum(out.sum(2, keepdims=True), 1)
    out /= np.maximum(np.linalg.norm(out, axis=2, keepdims=True), 1e-9)
    return out

def spec(S):
    d = np.trace(S)
    return d / len(S) - (S.sum() - d) / (S.size - len(S))

def transfer(R):
    mats = {(i, j): R[i] @ R[j].T for i in range(6) for j in range(6)}
    lr = np.mean([spec(mats[(2 * k, 2 * k + 1)]) for k in range(3)])
    res = [float(np.mean([spec(mats[(2 * x + s, 2 * y + s)]) for s in (0, 1)]) / lr)
           for x, y in ((0, 1), (0, 2), (1, 2))]
    return res, float(lr), mats

types = np.where(ct == '', '?', ct)
cells = np.where(valid & (sup == 'vnc_intrinsic'))[0]
ngroups = len(set(hl[valid & (sup == 'vnc_intrinsic')]))
ngroups_all = len(set(hl[valid]))
def bags(seed):
    r = np.random.default_rng(seed)
    perm = r.permutation(np.unique(types[cells]))
    lab = {t: str(i % ngroups_all) for i, t in enumerate(perm)}
    g = np.full(n, '', dtype=object)
    g[cells] = [lab[t] for t in types[cells]]
    return g.astype(str)

# cell types that give input to all six legs
present = pd.DataFrame({'t': types[P], 'l': legi})[valid[P] & (rows >= 0) & (legi >= 0)].groupby('t').l.nunique()
allsix = np.isin(types, present[present == 6].index)
kv = valid[P] & (rows >= 0)
print('muscle types in all six legs: %d; groups: %d hemilineage labels; %d cell types, %d in all six legs carrying %.2f of synapses'
      % (len(mus), ngroups_all, len(present), (present == 6).sum(), W[kv & allsix[P]].sum() / W[kv].sum()))

GROUPINGS, TOP = {}, {}
def add(key, R, scores=None):
    sc, lr, mats = transfer(R)
    GROUPINGS[key] = {'score': scores or sc, 'lr': round(lr, 4),
                      'm': [[np.rint(mats[(i, j)] * 99).astype(int).ravel().tolist() for j in range(6)] for i in range(6)]}
    # share of muscles whose closest recipe on the other leg is the same muscle (both directions)
    top = [np.mean([((mats[(2 * x + s_, 2 * y + s_)].argmax(a_) == np.arange(len(mus))).mean())
                    for s_ in (0, 1) for a_ in (0, 1)]) for x, y in ((0, 1), (0, 2), (1, 2))]
    print('%-22s matching muscle is the best match: %s' % (key, np.round(top, 2)))
    TOP[key] = [float(v) for v in top]
    print('%-22s front-mid %.2f front-hind %.2f mid-hind %.2f' % (key, *(scores or sc)))

add('hemilineage', recipes(hl))
add('cell type', recipes(types))
add('type, in all six legs', recipes(types, allsix))
br = np.array([transfer(recipes(bags(1000 + d)))[0] for d in range(20)])
# same draw as used for the reported mean
rng0 = np.random.default_rng(0)
br0 = []
for d in range(20):
    perm = rng0.permutation(np.unique(types[cells]))
    lab = {t: str(i % ngroups_all) for i, t in enumerate(perm)}
    g = np.full(n, '', dtype=object); g[cells] = [lab[t] for t in types[cells]]
    br0.append(transfer(recipes(g.astype(str)))[0])
br0 = np.array(br0)
print('random bags, 20 draws: mean', br0.mean(0).round(3), 'sd', br0.std(0).round(3), 'max', br0.max(0).round(3))
print('random bags, 20 other draws: mean', br.mean(0).round(3), 'max', br.max(0).round(3))
add('random bags of types', recipes(bags(1000)), br0.mean(0).tolist())
tops = []
for d in range(20):
    mm = transfer(recipes(bags(1000 + d)))[2]
    tops.append([np.mean([(mm[(2 * x + s_, 2 * y + s_)].argmax(a_) == np.arange(len(mus))).mean()
                          for s_ in (0, 1) for a_ in (0, 1)]) for x, y in ((0, 1), (0, 2), (1, 2))])
print('random bags, matching muscle is the best match, mean of 20 draws', np.round(np.mean(tops, 0), 2))
BAGS = {'mean': br0.mean(0).tolist(), 'sd': br0.std(0).tolist(), 'max': br0.max(0).tolist()}

# thresholds
for th in (1, 10):
    p2, q2, w2 = edges(th)
    P, Q, W = p2, q2, w2
    rows = np.array([mi.get(x, -1) for x in ct[Q]])
    legi = np.array([LEGS.index((s, d)) if (s, d) in LEGS else -1 for s, d in zip(sub[Q], side[Q])])
    print('threshold %d: hemilineage' % th, np.round(transfer(recipes(hl))[0], 2),
          'bags (one draw)', np.round(transfer(recipes(bags(1000)))[0], 2))

# ---------------- 3. push and pull ----------------
PAIRS = [('tibia', 'Ti flexor MN', 'Ti extensor MN'), ('trochanter', 'Tr flexor MN', 'Tr extensor MN'),
         ('rotator', 'Sternal anterior rotator MN', 'Sternal posterior rotator MN')]
FAM = {'Acc. ti flexor MN': 'Ti flexor MN', 'Acc. tr flexor MN': 'Tr flexor MN'}

def pairs_table(th):
    P, Q, W = edges(th)
    k = (nm[P] == np.array([SEG[x] for x in sub[Q]]))
    d = pd.DataFrame({'pre': P[k], 'post': Q[k], 'w': W[k], 'mus': ct[Q[k]], 'leg': sub[Q[k]] + side[Q[k]]})
    d['m2'] = d.mus.map(lambda x: FAM.get(x, x))
    return d

def one_sided(A, B, cut=0.9):
    t = A + B; k = t > 0
    return t[k][np.maximum(A, B)[k] / t[k] >= cut].sum() / t[k].sum()

def excl(d):
    T = d.groupby(['pre', 'm2']).w.sum().unstack(fill_value=0)
    sg = sign[T.index.values]
    out = {}
    for name, p, q in PAIRS:
        for s, lab in ((1, 'exc'), (-1, 'inh')):
            out[(name, lab)] = one_sided(T.loc[sg == s, p].values, T.loc[sg == s, q].values)
    return out

rng = np.random.default_rng(1)
def degshuf(d):
    d = d.copy(); i = rng.permutation(len(d))
    d['post'] = d.post.values[i]; d['m2'] = d.m2.values[i]
    return d
def labshuf(d):
    u = d[['post', 'm2']].drop_duplicates()
    mp = dict(zip(u.post, rng.permutation(u.m2.to_numpy(dtype=object))))
    return d.assign(m2=d.post.map(mp))

d5 = pairs_table(5)
legnames = [l + s for l, s in LEGS]
R = pd.DataFrame([excl(d5[d5.leg == l]) for l in legnames]).mean()
S = pd.DataFrame([excl(degshuf(d5[d5.leg == l])) for l in legnames for _ in range(20)]).mean()
L = pd.DataFrame([excl(labshuf(d5[d5.leg == l])) for l in legnames for _ in range(20)]).mean()
print('one-sided share, mean over six legs: real / degree shuffle / muscle-label shuffle')
for k in R.index:
    print('  %-12s %s  %.3f / %.3f / %.3f' % (k[0], k[1], R[k], S[k], L[k]))
PUSH = {'real': [float(R.min()), float(R.max())], 'degree': [float(S.min()), float(S.max())],
        'label': [float(L.min()), float(L.max())]}

def dots(th, minsyn):
    d = pairs_table(th)
    out = []
    for pi, (name, p, q) in enumerate(PAIRS):
        T = d[d.m2.isin([p, q])].groupby(['leg', 'pre', 'm2']).w.sum().unstack(fill_value=0)
        T = T[T[p] + T[q] >= minsyn]
        out += [(pi, int(x), int(y)) for x, y in zip(T[p].values, T[q].values)]
    return out

def share(D_, cut=0.9):
    A = np.array([x for _, x, _ in D_]); B = np.array([y for _, _, y in D_])
    t = A + B
    return t[np.maximum(A, B) / t >= cut].sum() / t.sum(), (np.maximum(A, B) / t >= cut).mean(), len(t)

DOTS = dots(5, 5)
for th, mins in ((5, 5), (1, 5), (1, 20), (10, 10)):
    s, c, k = share(dots(th, mins))
    print('pooled pairs, edges>=%d, cell total>=%d: share of synapses %.3f, share of cells %.3f, n=%d' % (th, mins, s, c, k))
s, c, k = share(DOTS)
FLYDOT = {'syn': float(s), 'cells': float(c), 'n': k}

# Equal terms: thin every fly cell to the contact counts of the worm's premotor cells.
wormf = os.path.join(os.path.dirname(OUT), 'worm.json')
if os.path.exists(wormf):
    nworm = np.array([a_ + b_ for a_, b_ in json.load(open(wormf))['dv']['herm']['cells']])
    r = np.random.default_rng(5)
    for th in (5, 1):
        D_ = dots(th, 5)
        tot = np.array([x + y for _, x, y in D_]); frac = np.array([x for _, x, _ in D_]) / tot
        res = []
        for _ in range(500):
            i = r.choice(len(D_), len(nworm))          # as many cells as the worm
            k_ = r.binomial(nworm, frac[i])            # with the worm's contact counts
            res.append(nworm[np.maximum(k_, nworm - k_) / nworm >= .9].sum() / nworm.sum())
        print('fly cells thinned to worm counts (edges>=%d): %.2f, 95%% range %.2f-%.2f'
              % (th, np.mean(res), *np.percentile(res, [2.5, 97.5])))
        if th == 5:
            FLYDOT['thinned'] = [float(np.mean(res)), *map(float, np.percentile(res, [2.5, 97.5]))]

json.dump({'muscles': [x.replace(' MN', '') for x in mus], 'legs': LEGNAME, 'local': LOCAL,
           'groupings': GROUPINGS, 'bags': BAGS, 'push': PUSH, 'dots': DOTS, 'dot': FLYDOT},
          open(OUT, 'w'), separators=(',', ':'))
print('wrote', OUT, os.path.getsize(OUT), 'bytes')
