#!/usr/bin/env python3
"""Worm numbers and figure data for _drafts/pond.md.

Inputs (not shipped with the site):
  CT  = github.com/openworm/ConnectomeToolbox at ffe5702 (code MIT).  Uses cect/data/
        41586_2019_1352_MOESM9_ESM.xlsx (Cook et al. 2019), witvliet_2020_*.xlsx
        (Witvliet et al. 2021) and all_cell_info.csv (lineage names).
  NML = github.com/openworm/CElegansNeuroML at b36380a.  Soma positions, taken from the
        Virtual Worm (the README states that it is public domain).
Run:  OMP_NUM_THREADS=1 python3 _tools/pond-worm.py CT NML      (needs numpy, openpyxl; under a minute)
Writes assets/pond/worm.json, which holds only derived summaries (per-cell counts, shuffle
costs, a list of position swaps, totals per animal), never a connection matrix.
Prints every worm number in the post.
"""
import sys, os, re, csv, json, glob
import xml.etree.ElementTree as ET
from collections import defaultdict
import numpy as np, openpyxl

CT, NML = sys.argv[1] + '/cect/data/', sys.argv[2]
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'pond', 'worm.json')

def fix(n):
    m = re.match(r'^(VA|VB|VC|VD|DA|DB|DD|AS)0?(\d+)$', n)
    return m.group(1) + str(int(m.group(2))) if m else n

info = {r[0]: r for r in list(csv.reader(open(CT + 'all_cell_info.csv')))[1:]}
WB = openpyxl.load_workbook(CT + '41586_2019_1352_MOESM9_ESM.xlsx', read_only=True)

def sheet(name):
    R = list(WB[name].iter_rows(values_only=True))
    cols = [(i, fix(c)) for i, c in enumerate(R[2]) if i >= 3 and c]
    E = {}
    for r in R[3:]:
        if not r[2]:
            continue
        a = fix(r[2])
        for i, b in cols:
            if i < len(r) and r[i]:
                E[(a, b)] = float(r[i])
    return E

P = {}
for f in glob.glob(NML + '/CElegans/generatedNeuroML2/*.cell.nml'):
    for e in ET.parse(f).iter():
        if e.tag.endswith('proximal'):
            P[fix(os.path.basename(f).split('.')[0])] = np.array([float(e.get(k)) for k in 'xyz'])
            break

def pharyn(n):
    return n in info and ('Pharyn' in info[n][1] or re.match(r'^(I[1-6]|M[1-5I]|MC|NSM)[LR]?[DV]?$', n) is not None)

SHEETS = {'herm': ('hermaphrodite chemical', 'herm gap jn symmetric'),
          'male': ('male chemical', 'male gap jn symmetric')}
C_ = {s: sheet(SHEETS[s][0]) for s in SHEETS}
G_ = {s: sheet(SHEETS[s][1]) for s in SHEETS}

def cls(n):
    m = re.match(r'^(DA|DB|VA|VB|DD|VD|AS|VC)\d+$', n)
    return m.group(1) if m else None

def side(n):   # 0 dorsal muscle, 1 ventral
    return 0 if cls(n) in ('DA', 'DB', 'AS', 'DD') else 1

EXC = ('DA', 'DB', 'AS', 'VA', 'VB')
OUTJ = {'dv': {}, 'ab': {}, 'cross': {}}
rng = np.random.default_rng(1)

# ---------------- motor layer and premotor cells ----------------
for sex in SHEETS:
    C, G = C_[sex], G_[sex]
    print('=====', sex)
    out = defaultdict(lambda: [0, 0])
    for (a, b), w in C.items():
        m = re.match(r'^([dv])BWM', b)
        if cls(a) and m:
            out[a][m.group(1) == 'v'] += w
    tot = np.array([out[a] for a in out if cls(a) != 'VC'])
    print('motor neurons %d, share of muscle output on one side %.4f' % (len(tot), tot.max(1).sum() / tot.sum()))

    ED = [(a, b, w) for (a, b), w in C.items() if cls(a) in EXC and cls(b) in ('DD', 'VD')]
    opp = sum(w for a, b, w in ED if side(a) != side(b)) / sum(w for *_, w in ED)
    Ds = sorted({b for _, b, _ in ED})
    lab = np.array([side(b) for b in Ds])
    null = []
    for _ in range(2000):
        m = dict(zip(Ds, rng.permutation(lab)))
        null.append(sum(w for a, b, w in ED if side(a) != m[b]) / sum(w for *_, w in ED))
    print('excitatory -> D cells: to the D cell of the opposite side %.3f; D labels shuffled %.3f +- %.3f'
          % (opp, np.mean(null), np.std(null)))
    cr = defaultdict(lambda: [0, 0])
    for a, b, w in ED:
        cr[a][0 if side(a) != side(b) else 1] += w
    for k in EXC:
        v = np.sum([v for a, v in cr.items() if cls(a) == k], axis=0)
        print('   %s: to the D cell of the opposite side %.3f' % (k, v[0] / v.sum()))
    cells = [[int(v[0]), int(v[1])] for v in cr.values() if sum(v) >= 5]
    A = np.array(cells)
    OUTJ['cross'][sex] = {'cells': cells, 'share': float(opp), 'null': float(np.mean(null)),
                          'one': float(A[(A.max(1) / A.sum(1)) >= .9].sum() / A.sum())}
    print('   share of those synapses from motor neurons >=90%% one way: %.2f (n=%d)' % (OUTJ['cross'][sex]['one'], len(A)))

    exc = sorted(n for n in {b for _, b in C} if cls(n) in EXC)
    def premotor(E, key, targets):
        """Per premotor cell: weight onto the two groups of excitatory motor neurons named by key."""
        t = defaultdict(lambda: [0, 0])
        for (a, b), w in E.items():
            if b in targets and not cls(a) and a in info:
                t[a][key[b]] += w
        return t
    def stat(t, least=5):                       # least = fewest contacts for a premotor cell to count
        v = np.array([x for x in t.values() if sum(x) >= least])
        return v[(v.max(1) / v.sum(1)) >= .9].sum() / v.sum()
    for tag, key in (('dv', {n: side(n) for n in exc}),
                     ('ab', {n: int(n[1] == 'B') for n in exc if n[:2] != 'AS'})):   # 0 = A (backward), 1 = B (forward)
        for kind, E in (('chemical', C), ('gap', G), ('chemical+gap', {k: C.get(k, 0) + G.get(k, 0) for k in set(C) | set(G)})):
            tg = set(key)
            t = premotor(E, key, tg)
            names = sorted(tg)
            nl = [stat(premotor(E, dict(zip(names, rng.permutation([key[s] for s in names]))), tg)) for _ in range(500)]
            v = [x for x in t.values() if sum(x) >= 5]
            print('premotor %s %-13s share from cells >=90%% one way %.3f; labels shuffled %.3f +- %.3f; cells %d, weight %d'
                  % (tag, kind, stat(t), np.mean(nl), np.std(nl), len(v), np.sum(v)))
            if tag == 'dv' and kind == 'chemical':
                print('    counting cells with even a single contact: %.3f' % stat(t, 1))
            if kind == 'chemical':
                OUTJ[tag][sex] = {'cells': [[int(x), int(y)] for x, y in v],
                                  'names': [a for a, x in t.items() if sum(x) >= 5],
                                  'share': float(stat(t)), 'null': float(np.mean(nl))}
            else:
                OUTJ[tag][sex][kind] = [float(stat(t)), float(np.mean(nl))]
        for drop in (('AVA',), ('AVA', 'AVD', 'AVB', 'PVC')):
            v = np.array([c for a_, c in zip(OUTJ[tag][sex]['names'], OUTJ[tag][sex]['cells']) if not a_.startswith(drop)])
            print('    %s without %s: %.3f (%d cells)' % (tag, '/'.join(drop), v[(v.max(1) / v.sum(1)) >= .9].sum() / v.sum(), len(v)))
        if sex == 'herm':
            tc = premotor(C, key, set(key)); tg_ = premotor(G, key, set(key))
            for c in ('AVAL', 'AVAR', 'AVDL', 'AVDR', 'AVBL', 'AVBR', 'PVCL', 'PVCR'):
                print('    %s %s chemical %s gap %s' % (tag, c, tc.get(c), tg_.get(c)))

# ---------------- wiring economy (hermaphrodite) ----------------
rng = np.random.default_rng(0)
C, G = C_['herm'], G_['herm']
N = sorted(n for n in {a for a, b in C} | {a for a, b in G} if n in P and not pharyn(n) and n not in ('CANL', 'CANR'))
ix = {n: i for i, n in enumerate(N)}
n = len(N)
y = np.array([P[a][1] for a in N])
nose, tail = y.min() - 20, y.max() + 20
x = (y - nose) / (tail - nose)
A = np.zeros((n, n))
for (a, b), w in C.items():
    if a in ix and b in ix and a != b:
        A[ix[a], ix[b]] += w; A[ix[b], ix[a]] += w
for (a, b), w in G.items():
    if a in ix and b in ix and a != b:
        A[ix[a], ix[b]] += w
M = [[] for _ in N]
for (a, b), w in C.items():
    m = re.match(r'^[dv]BWM[LR](\d+)$', b)
    if a in ix and m:
        M[ix[a]].append(((int(m.group(1)) - .5) / 24, w))

def run(A, M, p, shuffles):
    anch = np.array([[sum(w * abs(z - s) ** p for s, w in M[i]) for z in x] for i in range(n)])   # neuron i at slot k
    asym = np.abs(A - A.T).sum() / A.sum()
    if asym:
        print('  note: matrix asymmetry %.4f of total weight, symmetrised' % asym)
    A = (A + A.T) / 2
    iu = np.triu_indices(n, 1)
    wu = A[iu]; nz = wu > 0; I, J, wu = iu[0][nz], iu[1][nz], wu[nz]
    def cost(slot):
        return (wu * np.abs(x[slot[I]] - x[slot[J]]) ** p).sum() + anch[np.arange(n), slot].sum()
    real = cost(np.arange(n))
    r = np.array([cost(rng.permutation(n)) for _ in range(shuffles)])
    slot = np.arange(n); cur = real; swaps = []
    for sweep in range(60):
        done = 0
        for i in range(n):
            z = x[slot]
            D = np.abs(z[:, None] - z[None, :]) ** p
            own = (A * D).sum(1)                      # wire cost of each neuron now
            delta = (D @ A[i] - own[i]) + (A @ D[:, i] - own) + 2 * A[i] * D[i]
            delta += anch[i, slot] - anch[i, slot[i]] + anch[:, slot[i]] - anch[np.arange(n), slot]
            delta[i] = 0
            j = int(delta.argmin())
            if delta[j] < -1e-7:
                new = cur + delta[j]
                slot[i], slot[j] = slot[j], slot[i]
                swaps.append([i, j, new]); cur = new; done += 1
        if not done:
            break
    assert abs(cost(slot) - cur) < 1e-6 * cur
    return real, r, swaps, cur

real, r, swaps, best = run(A, M, 2, 20000)
m2 = r.mean()
print('wiring: %d neurons, %d with muscle output; real/shuffled %.3f (squared), best of %d shuffles %.3f'
      % (n, sum(1 for v in M if v), real / m2, len(r), r.min() / m2))
print('greedy swaps from the real layout: %d swaps, best/shuffled %.3f, real/best %.2f' % (len(swaps), best / m2, real / best))
r1 = run(A, M, 1, 1000)
print('linear wire: real/shuffled %.3f, real/best %.2f' % (r1[0] / r1[1].mean(), r1[0] / r1[3]))
U = run((A > 0).astype(float), [[(s, 1.0) for s, w in v] for v in M], 2, 1000)
print('unweighted: real/shuffled %.3f, real/best %.2f' % (U[0] / U[1].mean(), U[0] / U[3]))
# free optimum (each soma may go anywhere)
b = np.array([sum(w for _, w in v) for v in M]); bs = np.array([sum(w * s for s, w in v) for v in M])
opt = np.linalg.lstsq(np.diag(A.sum(1) + b) - A, bs, rcond=None)[0]
err = np.abs(x - opt)
e2 = np.mean([np.abs(x[rng.permutation(n)] - opt).mean() for _ in range(1000)])
o = np.argsort(-err)[:8]
print('free optimum: mean miss %.3f of body length (shuffled %.3f); worst' % (err.mean(), e2), [(N[i], round(float(err[i]), 2)) for i in o])
step = max(1, len(swaps) // 120)
keep = []
for k in range(0, len(swaps), step):
    part = swaps[k:k + step]
    keep.append({'s': [v for i, j, _ in part for v in (i, j)], 'c': round(float(part[-1][2] / m2), 4), 'k': k + len(part)})
WIRE = {'x': [round(float(v), 4) for v in x], 'names': N, 'real': float(real / m2), 'min': float(r.min() / m2),
        'sample': [round(float(v), 4) for v in (r[:2000] / m2)],
        'hist': np.histogram(r / m2, bins=np.arange(0, 1.501, 0.025))[0].tolist(), 'bin': 0.025,
        'steps': keep, 'best': float(best / m2), 'swaps': len(swaps), 'shuffles': len(r)}

# ---------------- lineage relatives (embryonic AB neurons) ----------------
rng = np.random.default_rng(2)
def lin(a):
    s = info[a][3].strip().replace('.', ' ').split() if a in info else []
    return s[1] if len(s) == 2 and s[0] == 'AB' else None

for sex in SHEETS:
    C, G = C_[sex], G_[sex]
    N = sorted(a for a in {a for a, b in list(C) + list(G)} | {b for a, b in list(C) + list(G)}
               if a in P and lin(a) and not pharyn(a) and not a.startswith('CAN'))
    n = len(N); ix = {a: i for i, a in enumerate(N)}
    Aw = np.zeros((n, n)); Gw = np.zeros((n, n))
    for (a, b), w in C.items():
        if a in ix and b in ix and a != b:
            Aw[ix[a], ix[b]] = w
    for (a, b), w in G.items():
        if a in ix and b in ix and a != b:
            Gw[ix[a], ix[b]] = Gw[ix[b], ix[a]] = w
    S = (Aw > 0) | (Aw.T > 0); Gb = Gw > 0
    X = np.array([P[a] for a in N])
    D = np.linalg.norm(X[:, None] - X[None], axis=2)
    L = [lin(a) for a in N]
    def ld(a, b):
        k = 0
        while k < min(len(a), len(b)) and a[k] == b[k]:
            k += 1
        return len(a) + len(b) - 2 * k
    T = np.array([[ld(a, b) for b in L] for a in L])
    base = lambda s: re.sub(r'(?<=..)[LR]$', '', s)
    homo = np.array([[base(a) == base(b) or re.sub(r'[DV]?[LR]?$', '', a) == re.sub(r'[DV]?[LR]?$', '', b) for b in N] for a in N])
    iu = np.triu_indices(n, 1); keep = ~homo[iu]
    d = D[iu][keep]; t = T[iu][keep]; I = iu[0][keep]; J = iu[1][keep]
    edg = np.quantile(d, np.linspace(0, 1, 41)); bin_ = np.clip(np.searchsorted(edg, d, 'right') - 1, 0, 39)
    V = np.concatenate([Aw > 0, (Aw > 0).T, Gb], 1).astype(float)
    nr = V / np.maximum(np.linalg.norm(V, axis=1, keepdims=True), 1e-9); cs = (nr @ nr.T)[I, J]
    print('== lineage %s: %d neurons, %d pairs' % (sex, n, keep.sum()))
    m = t <= 4
    cnt = np.bincount(bin_[m], minlength=40)
    for name, Y in (('chemical', S[I, J]), ('partner similarity', cs), ('gap', Gb[I, J])):
        Y = Y.astype(float)
        pools = [Y[bin_ == k] for k in range(40)]
        null = [sum(rng.choice(pools[k], cnt[k]).sum() for k in range(40) if cnt[k]) / m.sum() for _ in range(2000)]
        print('  %-20s relatives (<=4 divisions, %d pairs) %.3f; same distance %.3f +- %.3f'
              % (name, m.sum(), Y[m].mean(), np.mean(null), np.std(null)))
    blocks = np.array_split(np.argsort(X[:, 1]), 12)
    for name, Y in (('chemical', S), ('gap', Gb)):
        y_ = Y[I, J].astype(float)
        res = y_ - np.array([y_[bin_ == k].mean() for k in range(40)])[bin_]
        obs = res[t <= 4].mean(); nl = []
        for _ in range(1000):
            p = np.arange(n)
            for bl in blocks:
                p[bl] = rng.permutation(bl)
            nl.append(res[T[p[I], p[J]] <= 4].mean())
        print('  shuffle within head-to-tail blocks, %s: p=%.3f' % (name, (np.sum(np.array(nl) >= obs) + 1) / 1001))

# ---------------- development (Witvliet) ----------------
STAGE = ['L1', 'L1', 'L1', 'L1', 'L2', 'L3', 'adult', 'adult']
D_ = []
for i, s in enumerate(STAGE, 1):
    wb = openpyxl.load_workbook(CT + 'witvliet_2020_%d %s.xlsx' % (i, s), read_only=True)
    E = {}
    for r in list(wb.worksheets[0].iter_rows(values_only=True))[1:]:
        if r[2] == 'chemical' and r[0] in info and r[1] in info and r[0] != r[1]:
            E[(r[0], r[1])] = E.get((r[0], r[1]), 0) + r[3]
    D_.append(E)
cells = set.intersection(*[{c for e in E for c in e} for E in D_])
D_ = [{e: w for e, w in E.items() if set(e) <= cells} for E in D_]
U = sorted(set().union(*D_)); W = np.array([[E.get(e, 0) for e in U] for E in D_], float)
ad = (W[6] + W[7]) / 2
fold = ad.sum() / W[:4].mean(0).sum()
new = ad[W[:4].sum(0) == 0].sum() / ad.sum()
core = (W[:4] > 0).sum(0)
keep1, keep4 = (((W[6] > 0) & (W[7] > 0))[core == k].mean() for k in (1, 4))
a = (W[0] + W[1]) / 2; l = (W[2] + W[3]) / 2; pr = (W[0] > 0) & (W[1] > 0) & (l > 0)
q = np.digitize(a[pr], [1.01, 2.01, 4.01, 8.01])
folds = [ad[pr][q == k].sum() / l[pr][q == k].sum() for k in range(5) if (q == k).sum()]
print('development: %d cells in all 8; synapses %s' % (len(cells), [int(v) for v in W.sum(1)]))
print('  adult/L1 %.2f; adult synapses on connections in no L1 %.3f; in all 4 L1s -> both adults %.2f, in 1 L1 -> %.2f; fold by starting strength %s'
      % (fold, new, keep4, keep1, np.round(folds, 2)))
OUTJ['wire'] = WIRE
OUTJ['dev'] = {'stage': STAGE, 'syn': [int(v) for v in W.sum(1)], 'conn': [int(v) for v in (W > 0).sum(1)], 'cells': len(cells)}
json.dump(OUTJ, open(OUT, 'w'), separators=(',', ':'))
print('wrote', OUT, os.path.getsize(OUT), 'bytes')
