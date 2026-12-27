#!/usr/bin/env python3
"""Reproduce the numbers in "The fastest way downhill keeps overshooting".

Standard library only, about 5 seconds:  python3 _tools/fastest-way-downhill.py

This is a separate implementation from the figures' JavaScript. The exact runs use
Python integers, and a third route checks them against the closed form
loss = 1/2 sum_i lam_i c_i^2 p(lam_i)^2, where p(lam) = prod_k (1 - h_k lam).
"""
import math
from fractions import Fraction

BEADS, GRID = 15, 2 ** 30
LAM = [2 - 2 * math.cos(i * math.pi / (BEADS + 1)) for i in range(1, BEADS + 1)]
M, L = LAM[0], LAM[-1]
X0 = [1.0 if i == BEADS // 2 else 0.0 for i in range(BEADS)]


def js_round(v):
    return math.floor(v + 0.5)


def chebyshev(n, m=M, big=L):
    return [js_round(GRID / ((big + m) / 2 + (big - m) / 2 * math.cos((2 * k + 1) * math.pi / (2 * n)))) / GRID
            for k in range(n)]


def interleave(n):
    o = [1]
    while len(o) < n:
        o = [v for a in o for v in (a, 2 * len(o) + 1 - a)]
    return [v - 1 for v in o]


def mulberry(a):
    """The figures' seeded generator, so 'seed 8' here is 'seed 8' there."""
    a &= 0xFFFFFFFF
    while True:
        a = (a + 0x6D2B79F5) & 0xFFFFFFFF
        t = ((a ^ (a >> 15)) * (1 | a)) & 0xFFFFFFFF
        t = ((t + (((t ^ (t >> 7)) * (61 | t)) & 0xFFFFFFFF)) & 0xFFFFFFFF) ^ t
        yield ((t ^ (t >> 14)) & 0xFFFFFFFF) / 4294967296


def shuffle(a, seed):
    r, b = mulberry(seed), a[:]
    for i in range(len(b) - 1, 0, -1):
        j = int(next(r) * (i + 1))
        b[i], b[j] = b[j], b[i]
    return b


def loss(x):
    return (x[0] * x[0] + x[-1] * x[-1] + sum((q - p) * (q - p) for p, q in zip(x, x[1:]))) / 2


def grad(x):
    n = len(x)
    return [2 * x[i] - (x[i - 1] if i else 0) - (x[i + 1] if i < n - 1 else 0) for i in range(n)]


def descend(steps, x=X0):
    x, f = x[:], [loss(x)]
    for h in steps:
        x = [a - h * g for a, g in zip(x, grad(x))]
        f.append(loss(x))
    return f


def exact(steps):
    """Integers over a shared power of two. Returns (end point, exponent, losses)."""
    x, e, f = [int(v) for v in X0], 0, [1.0]
    for h in steps:
        num, den = h.as_integer_ratio()
        x = [den * a - num * g for a, g in zip(x, grad(x))]
        e += den.bit_length() - 1
        s = x[0] ** 2 + x[-1] ** 2 + sum((q - p) ** 2 for p, q in zip(x, x[1:]))
        f.append(float(Fraction(s, 1 << (2 * e + 1))))
    return x, e, f


def beads(steps, x=X0):
    """Float64 bead positions after each step."""
    out = []
    for h in steps:
        x = [a - h * g for a, g in zip(x, grad(x))]
        out.append(x)
    return out


def later_amplification(steps):
    """Most the steps after step k can multiply an error, for each k."""
    p, out = [1.0] * BEADS, []
    for h in reversed(steps):
        out.append(max(map(abs, p)))
        p = [v * (1 - h * lam) for v, lam in zip(p, LAM)]
    return out[::-1]


def prediction_ratio(steps, end):
    """The noise figure's predicted final error divided by its actual one."""
    path = beads(steps)
    worst = max(max(map(abs, x)) * a for x, a in zip(path, later_amplification(steps)))
    return worst * 2 ** -53 / max(abs(a - b) for a, b in zip(path[-1], end))


def closed_form(steps):
    total, n = 0.0, BEADS + 1
    for i, lam in enumerate(LAM, 1):
        c = sum(X0[j] * math.sin(i * (j + 1) * math.pi / n) for j in range(BEADS)) * math.sqrt(2 / n)
        total += lam * (c * math.prod(1 - h * lam for h in steps)) ** 2 / 2
    return total


def heavy_ball(count, m=M, big=L):
    a = 4 / (math.sqrt(big) + math.sqrt(m)) ** 2
    b = ((math.sqrt(big) - math.sqrt(m)) / (math.sqrt(big) + math.sqrt(m))) ** 2
    x, prev, f = X0[:], X0[:], [1.0]
    for _ in range(count):
        new = [v - a * g + b * (v - w) for v, g, w in zip(x, grad(x), prev)]
        prev, x = x, new
        f.append(loss(x))
    return f


def stays_below(f, target):
    j = len(f)
    while j and f[j - 1] <= target:
        j -= 1
    return j if j < len(f) else None


def huber(steps, d):
    x = 1.0
    for h in steps:
        x -= h * max(-d, min(d, x))
    x = abs(x)
    return x * x / 2 if x <= d else d * x - d * d / 2


def main():
    print('== The opening bowl, curvatures 1 and 50, from (1, 1)')
    f = lambda x, y: (x * x + 50 * y * y) / 2
    for order in ((1.0, 0.02), (0.02, 1.0)):
        x = y = 1.0
        out = [f(x, y)]
        for h in order:
            x, y = x - h * x, y - h * 50 * y
            out.append(f(x, y))
        print('  steps', order, 'loss', out)
    x = y = 1.0
    n = 0
    while f(x, y) > 25.5e-6:
        x, y, n = x - 2 / 51 * x, y - 2 / 51 * 50 * y, n + 1
    print('  best constant step, steps for a millionfold cut:', n)

    print(f'\n== The string: m = {M:.4f}, L = {L:.4f}, condition number {L / M:.1f}')
    for n in (16, 32, 64, 128):
        up = chebyshev(n)
        orders = {'interleaved': [up[i] for i in interleave(n)], 'shortest first': up,
                  'longest first': up[::-1], 'shuffle, seed 1': shuffle(up, 1), 'shuffle, seed 8': shuffle(up, 8)}
        ref = exact(up)
        print(f'  {n} steps: {sum(h > 2 / L for h in up)} past the limit, largest {up[-1] * L / 2:.1f}x; '
              f'exact end {ref[2][-1]:.4g}, closed form {closed_form(up):.4g}; '
              f'shortest first without rounding never rises: {all(b <= a for a, b in zip(ref[2], ref[2][1:]))}')
        for name, h in orders.items():
            g, e = descend(h), exact(h)
            print(f'    {name:16s} float64 {g[-1]:.3g}  peak {max(g):.3g}  exact end is the same fraction: {e[:2] == ref[:2]}')
    up = chebyshev(64)
    ref = exact(up)
    print('  300 more shuffles of 64, same exact fraction every time:',
          all(exact(shuffle(up, s))[:2] == ref[:2] for s in range(1, 301)))
    for n in (64, 128):
        h = chebyshev(n)
        t = exact(h)[2][-1]
        r = [descend(shuffle(h, s))[-1] / t for s in range(1, 1001)]
        print(f'  seeds 1-1000, {n} steps: more than 1% off {sum(abs(v - 1) > .01 for v in r)}, '
              f'more than 1000x too high {sum(v > 1000 for v in r)}, worst loss {max(r) * t:.2g}')

    print('\n== Other figures quoted for 64 steps')
    mixed = [up[i] for i in interleave(64)]
    print(f'  all equal, loss after 64 steps: {descend([2 / (L + M)] * 64)[-1]:.3g}')
    print(f'  interleaved, loss after step 2: {descend(mixed)[2]:.3g}')
    print(f'  interleaved, first step moved to the end, peak: {max(descend(mixed[1:] + mixed[:1])):,.0f}')
    print(f'  interleaved starting with the longest step, peak: {max(descend([up[63 - i] for i in interleave(64)])):,.0f}')
    amp = later_amplification(up)
    print(f'  shortest first, largest later amplification: {max(amp):.3g} (from step {amp.index(max(amp)) + 1})')
    size = [max(map(abs, x)) for x in beads(up[::-1])]
    print(f'  longest first, largest bead: {max(size):.3g}, final bead: {size[-1]:.3g}')
    for n in (64, 128):
        h = chebyshev(n)
        x, e, _ = exact(h)
        end = [float(Fraction(v, 1 << e)) for v in x]
        r = sorted(prediction_ratio(shuffle(h, s), end) for s in range(1, 1001))
        print(f'  noise estimate over actual error, seeds 1-1000, {n} steps: median {(r[499] + r[500]) / 2:.2g}, '
              f'99th percentile {r[989]:.2g}, largest {r[-1]:.2g}, smallest {r[0]:.2g}')

    print('\n== Steps needed to match 64 Chebyshev steps on the string')
    t = ref[2][-1] * 1.0001
    print('  textbook constant 2/(L+m):', stays_below(descend([2 / (L + M)] * 1200), t))
    tuned = [(stays_below(descend([c / 2000] * 700), t) or 9999, c / 2000) for c in range(960, 1010)]
    print('  best repeated step on a fine grid (steps, size):', min(tuned))
    print('  heavy ball:', stays_below(heavy_ball(300), t),
          '| with L guessed 2% high:', stays_below(heavy_ball(300, big=1.02 * L), t))
    for q in (.95, 1.0, 1.05, 1.1, 1.2):
        h = chebyshev(64, big=L * q)
        print(f'  L guessed at {q:.0%}: Chebyshev {descend([h[i] for i in interleave(64)])[-1]:.2g}, '
              f'heavy ball {heavy_ball(64, big=L * q)[-1]:.2g}')

    print('\n== Worst multiplier on curvatures 1 to 50 after 6 steps')
    p = lambda roots, l: math.prod(1 - l / r for r in roots)
    grid = [1 + 49 * i / 20000 for i in range(20001)]
    for name, roots in (('evenly spaced', [1 + 49 * (k + .5) / 6 for k in range(6)]), ('all equal', [25.5] * 6),
                        ('Chebyshev', [25.5 + 24.5 * math.cos((2 * k + 1) * math.pi / 12) for k in range(6)])):
        print(f'  {name:14s} {max(abs(p(roots, l)) for l in grid):.3f}')
    print('  opening bowl steps, two steps:', round(max(abs(p([1, 50], l)) for l in grid), 2))

    print('\n== Silver schedule on bowls that turn into slopes (L = 1, start at 1)')
    rho = 1 + math.sqrt(2)
    ds = [10 ** (-5 * i / 3000) for i in range(3001)]
    for k in (6, 10):
        n = 2 ** k - 1
        s = [1 + rho ** ((t & -t).bit_length() - 2) for t in range(1, n + 1)]
        total = sum(s)
        print(f'  n = {n}: longest {max(s):.0f}, total {total:.0f}, worst loss {max(huber(s, d) for d in ds):.3g} '
              f'(formula 1/(4 total + 2) = {1 / (4 * total + 2):.3g}), proven ceiling {1 / (1 + math.sqrt(4 * rho ** (2 * k) - 3)):.3g}')
        for c in (1.0, 1.9, 2.0):
            print(f'    equal steps of {c}: worst loss {max(huber([c] * n, d) for d in ds):.3g}')

    print('\n== Agarwal, Goel and Zhang\'s warning: Chebyshev steps on log cosh(x) + 0.01 x^2')
    h = chebyshev(64, .02, 1.02)
    x = 1.0
    for i in interleave(64):
        x -= h[i] * (math.tanh(x) + .02 * x)
    y = 1.0
    for _ in range(64):
        y -= (math.tanh(y) + .02 * y) / 1.02
    print(f'  after 64 steps from x = 1: Chebyshev x = {x:.3g}, constant 1/L x = {y:.3g} (minimum at 0)')


if __name__ == '__main__':
    main()
