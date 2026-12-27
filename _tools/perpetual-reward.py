"""Reproduce every number in _drafts/perpetual-reward.md with separate code from the browser's.

    python3 _tools/perpetual-reward.py      (needs numpy; about half a minute)

The figures run assets/perpetual-reward/perpetual-reward-core.js. This script shares only the
random number generator (so both see the same mazes). It uses policy iteration with exact linear solves where
the browser uses value iteration, numpy's lstsq where the browser uses Cholesky, and its own Q-learner.
"""
import math
import os
os.environ.setdefault('OPENBLAS_NUM_THREADS', '1')  # small matrices: threads only slow them down
import numpy as np

N, S, START, GOAL = 10, 100, 0, 99
M32 = 0xFFFFFFFF


def rng(seed):  # mulberry32, as in the browser
    a = seed & M32
    def f():
        nonlocal a
        a = (a + 0x6D2B79F5) & M32
        t = ((a ^ (a >> 15)) * (a | 1)) & M32
        t ^= (t + ((t ^ (t >> 7)) * (t | 61) & M32)) & M32
        return ((t ^ (t >> 14)) & M32) / 4294967296
    return f


def graph(walls):
    moves = []
    for s in range(S):
        r, c = divmod(s, N)
        near = [s - N] * (r > 0) + [s + N] * (r < N - 1) + [s - 1] * (c > 0) + [s + 1] * (c < N - 1)
        moves.append([] if walls[s] or s == GOAL else [t for t in near if not walls[t]])
    dist = [math.inf] * S
    dist[GOAL] = 0
    changed = True
    while changed:
        changed = False
        for s in range(S):
            for t in moves[s]:
                if dist[t] + 1 < dist[s]:
                    dist[s], changed = dist[t] + 1, True
    return moves, dist


def maze(seed, density=0.25):
    R = rng(seed)
    while True:
        w = [R() < density for _ in range(S)]
        w[START] = w[GOAL] = False
        g = graph(w)
        if g[1][START] < math.inf:
            return g


OPEN = graph([False] * S)
def far(s): return 18 - s // N - s % N
def per_move(g, f): return [[f(s, t) for t in m] for s, m in enumerate(g[0])]
def closer(g, b): return per_move(g, lambda s, t: b * (far(t) < far(s)))
def with_prize(g, H): return per_move(g, lambda s, t: H[s][g[0][s].index(t)] + (t == GOAL))
def shaped(g, phi, y): return per_move(g, lambda s, t: y * phi[t] - phi[s])


def best(g, R, y):
    """Policy iteration. Returns (route from the start, loop or None)."""
    moves, dist = g
    ids = [s for s in range(S) if moves[s] and dist[s] < math.inf]
    pi = {s: min(range(len(moves[s])), key=lambda k: dist[moves[s][k]]) for s in ids}
    while True:
        A, r = np.eye(S), np.zeros(S)
        for s in ids:
            A[s, moves[s][pi[s]]] -= y
            r[s] = R[s][pi[s]]
        V, same = np.linalg.solve(A, r), True
        for s in ids:
            q = [R[s][k] + y * V[t] for k, t in enumerate(moves[s])]
            if max(q) > q[pi[s]] + 1e-10 * max(1, abs(q[pi[s]])):
                pi[s], same = int(np.argmax(q)), False
        if same:
            break
    path = [START]
    while path[-1] != GOAL:
        t = moves[path[-1]][pi[path[-1]]]
        if t in path:
            return path, path[path.index(t):]
        path.append(t)
    return path, None


def split(g, H, y):
    moves, dist = g
    ids = [s for s in range(S) if s != GOAL and moves[s] and dist[s] < math.inf]
    col = {s: i for i, s in enumerate(ids)}
    rows = [(s, t, H[s][k]) for s in ids for k, t in enumerate(moves[s])]
    A = np.zeros((len(rows), len(ids)))
    h = np.array([r[2] for r in rows])
    for i, (s, t, _) in enumerate(rows):
        A[i, col[s]] -= 1
        if t != GOAL:
            A[i, col[t]] += y
    x = np.linalg.lstsq(A, h, rcond=None)[0]
    phi = np.zeros(S)
    phi[ids] = np.floor(x * 1e9 + .5) / 1e9  # rounded, as in the browser, so both learners see the same reward
    F, left = shaped(g, phi, y), h - A @ x
    C = [[H[s][k] - F[s][k] for k in range(len(m))] for s, m in enumerate(moves)]
    leak = np.abs(A.T @ left).max()  # flow out of each cell minus y times flow in
    return phi, F, C, (left @ left) / (h @ h), leak, ids


def total(g, R, y, path, loop=None):
    def run(p):
        return sum(y ** i * R[a][g[0][a].index(b)] for i, (a, b) in enumerate(zip(p, p[1:]))), y ** (len(p) - 1)
    a, d = run(path)
    if loop:
        b, e = run(loop)
        a += d * b / (1 - e)
    return a


def learn(g, R, seed, y=0.99, cap=60000, eps=0.1, alpha=0.5, trail=None):
    U, moves = rng(seed), g[0]
    Q = [[0.0] * len(m) for m in moves]
    s = START
    for n in range(1, cap + 1):
        q = Q[s]
        if U() < eps:
            a = int(U() * len(q))
        else:
            top, ties, a = -math.inf, 0, 0
            for k, v in enumerate(q):
                if v > top:
                    top, ties, a = v, 1, k
                elif v == top:
                    ties += 1
                    if U() * ties < 1:
                        a = k
        t = moves[s][a]
        q[a] += alpha * (R[s][a] + y * (0 if t == GOAL else max(Q[t])) - q[a])
        if trail is not None:
            trail.append((s, t))
        s = START if t == GOAL else t
        if n % 100 == 0:
            z = START
            for _ in range(S):
                if z == GOAL:
                    return n
                z = moves[z][Q[z].index(max(Q[z]))]
    return math.inf


def threshold(g, y):
    lo, hi = 0.0, 1.0
    for _ in range(26):
        m = (lo + hi) / 2
        if best(g, with_prize(g, closer(g, m)), y)[1]:
            hi = m
        else:
            lo = m
    return hi


print('1. Smallest hint that traps the agent, open room: search, then (1-y^2)/(y^2+y-1)')
for y in (.9, .95, .99, .999):
    print(f'   y={y}: {threshold(OPEN, y):.6f}  {(1 - y * y) / (y * y + y - 1):.6f}')

mazes = [maze(i) for i in range(1, 41)]
edge = (1 - .99 ** 2) / (.99 ** 2 + .99 - 1)
n = [sum(bool(best(g, with_prize(g, closer(g, edge * k)), .99)[1]) for g in mazes) for k in (.999, 1.001)]
print(f'   40 mazes, y=0.99: {n[0]} trapped 0.1% below that size, {n[1]} trapped 0.1% above it')

print('2. 40 mazes, y=0.99: trapped as written | trapped once repaired | repaired and shortest | repaired at 0.99, run at 0.999: trapped')
for b in (.01, .02, .021, .05, 1, 1000):
    c = [0] * 4
    for g in mazes:
        H = closer(g, b)
        F = split(g, H, .99)[1]
        p, l = best(g, with_prize(g, F), .99)
        c[0] += bool(best(g, with_prize(g, H), .99)[1])
        c[1] += bool(l)
        c[2] += not l and len(p) - 1 == g[1][START]
        c[3] += bool(best(g, with_prize(g, F), .999)[1])
    print(f'   b={b}:', *c)

print('3. Maze 7, b=0.05')
g = maze(7)
H = closer(g, .05)
for y in (.9, .99, .999):
    phi, F, C, share, leak, ids = split(g, H, y)
    p, l = best(g, with_prize(g, H), y)
    print(f'   y={y}: loop part {100 * share:.0f}% of squares; flow check {leak:.0e}; route length {len(p) - 1}, loop {l}; -Phi(start) {-phi[0]:.3f}')
phi, F, C, share, leak, ids = split(g, H, .99)
path = [START]
while path[-1] != GOAL:
    path.append(min(g[0][path[-1]], key=lambda t: g[1][t]))
door, back, first = path[-2], path[-3], path[1]
P = per_move(g, lambda s, t: float(t == GOAL))
for name, p, l in (('to the goal', path, None), ('shuttle at start', [0], [0, first, 0]), ('shuttle at doorstep', path[:-1], [door, back, door])):
    a = [total(g, R, .99, p, l) for R in (P, F, C)]
    print(f'   {name}: prize {a[0]:.3f} safe {a[1]:.3f} loop {a[2]:.3f} sum {sum(a):.3f}')
f = lambda s, t: F[s][g[0][s].index(t)]
print(f'   repaired pay at the start: one step out {f(0, first):+.4f}, back {f(first, 0):+.4f}, lap {f(0, first) + f(first, 0):+.4f}; last step to goal {f(door, GOAL):.3f}')
print(f'   repaired for 0.99, agent at 0.999: loop {best(g, with_prize(g, F), .999)[1]}')
print(f'   repaired again for 0.999: loop {best(g, with_prize(g, split(g, H, .999)[1]), .999)[1]}')
o = split(OPEN, closer(OPEN, .05), .99)
print(f'   open room: loop part {100 * o[3]:.0f}%')

middle = [s for s in range(S) if 3 <= s // N <= 6 and 3 <= s % N <= 6 and g[0][s]]
for b in (.01, .02):
    n = sum(bool(best(g, with_prize(g, per_move(g, lambda s, t: b * (t == c))), .99)[1]) for c in middle)
    print(f'   one tile paying {b}: traps the agent from {n} of {len(middle)} cells in the middle 4 x 4')

print('4. A cost of c per step, 40 mazes: arrives by a shortest route')
for c in (.01, 1, 1000):
    ok = 0
    for m in mazes:
        p, l = best(m, with_prize(m, per_move(m, lambda s, t: -c)), .99)
        ok += not l and len(p) - 1 == m[1][START]
    print(f'   c={c}: {ok}/40, loop part in maze 7: {100 * split(g, per_move(g, lambda s, t: -c), .99)[3]:.0f}%')

def race(b, eps=.1, names=('none', 'raw', 'repaired', 'lifted')):
    res = {k: [] for k in names}
    over = cells = 0
    for i, m in enumerate(mazes, 1):
        H = closer(m, b)
        phi, F, _, _, _, ids = split(m, H, .99)
        lift = np.zeros(S)
        lift[ids] = phi[ids] - phi[ids].min()
        over += sum(lift[s] > .99 ** (m[1][s] - 1) for s in ids)
        cells += len(ids)
        arms = {'none': per_move(m, lambda s, t: 0.0), 'raw': H, 'repaired': F, 'lifted': shaped(m, lift, .99)}
        for k in names:
            res[k].append(learn(m, with_prize(m, arms[k]), 1000 + i, eps=eps))
    print(f'      solved at the first check: ' + ', '.join(f'{k} {sum(n == 100 for n in v)}' for k, v in res.items()))
    return '  '.join(f'{k} {sum(map(math.isfinite, v))}/40 median {np.median(v):.0f}' if math.isfinite(np.median(v)) else f'{k} {sum(map(math.isfinite, v))}/40' for k, v in res.items()) + f'  lifted Phi above true value in {100 * over / cells:.0f}% of cells'

print('5. Q-learning, 40 mazes, y=0.99')
for b in (.01, .05, .2, .5):
    print(f'   b={b}: {race(b)}', flush=True)
print(f'   b=0.05, 30% random moves: {race(.05, .3, ("none", "repaired", "lifted"))}')
undo = {'none': [], 'repaired': []}
for i, m in enumerate(mazes, 1):
    for k, R in (('none', per_move(m, lambda s, t: 0.0)), ('repaired', split(m, closer(m, .05), .99)[1])):
        trail = []
        if learn(m, with_prize(m, R), 1000 + i, cap=1000, trail=trail) == math.inf:
            undo[k] += [b[1] == a[0] for a, b in zip(trail[199:], trail[200:])]
print('   moves that undo the last one, steps 200 to 1000, mazes unsolved by then: ' + ', '.join(f'{k} {100 * np.mean(v):.0f}%' for k, v in undo.items()))
