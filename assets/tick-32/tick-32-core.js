/* The parity replicator on an N x N wrap-around grid.
 * Runs in the browser (window.T32) and in Node (require), so the figures and
 * _tools/tick-32.js share one implementation. No dependencies.
 */
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make();
  else root.T32 = make();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // One application of "XOR of the eight cells at distance s" (plus the cell
  // itself if `self`). With s = 1 this is one tick. With s = 2^k it is 2^k ticks.
  function apply(g, N, self, s) {
    s = s % N;
    var h = new Uint8Array(N * N), out = new Uint8Array(N * N), x, y;
    for (y = 0; y < N; y++) {
      var r = y * N;
      for (x = 0; x < N; x++) h[r + x] = g[r + x] ^ g[r + (x + s) % N] ^ g[r + (x + N - s) % N];
    }
    for (y = 0; y < N; y++) {
      var a = y * N, u = ((y + s) % N) * N, d = ((y + N - s) % N) * N;
      for (x = 0; x < N; x++) out[a + x] = h[a + x] ^ h[u + x] ^ h[d + x] ^ (self ? 0 : g[a + x]);
    }
    return out;
  }

  // The world after t ticks, one application per binary 1 in t. Exact for any
  // whole t up to 2^53 - 1.
  function jump(g, N, self, t) {
    var s = 1 % N, n = 0;
    g = g.slice();
    while (t > 0) {
      if (t % 2 === 1) { g = apply(g, N, self, s); n++; }
      t = Math.floor(t / 2);
      s = (s * 2) % N;
    }
    jump.applications = n;
    return g;
  }

  function population(g) { for (var i = 0, n = 0; i < g.length; i++) n += g[i]; return n; }
  function same(a, b) { for (var i = 0; i < a.length; i++) if (a[i] !== b[i]) return false; return true; }

  function primes(n) {
    var f = [];
    for (var p = 2; p * p <= n; p++) if (n % p === 0) { f.push(p); while (n % p === 0) n /= p; }
    if (n > 1) f.push(n);
    return f;
  }
  function twoPart(N) { var v = 1; while (N % 2 === 0) { v *= 2; N /= 2; } return v; }

  // The fate of a single live cell: ticks before it enters its cycle, and the
  // exact length of that cycle. Every other drawing's cycle divides this one.
  // Safe for sides whose multiple of the period stays under 2^53 (3 to 100 all do).
  function fate(N, self) {
    var v = twoPart(N), M = N / v, dot = new Uint8Array(N * N), o = 1, r = 2 % M;
    dot[(N >> 1) * N + (N >> 1)] = 1;
    var settled = jump(dot, N, self, v);
    if (population(settled) === 0) {
      var d = 1; while (population(jump(dot, N, self, d))) d++;
      return { dies: d, lead: d, period: 1 };
    }
    if (M > 1) while (r !== 1) { r = r * 2 % M; o++; }
    var half = 1, i;
    for (i = 0; i < o / 2; i++) half = half * 2 % M;
    // when -1 is a power of 2 mod M the update lives in the half-size field
    var q = Math.pow(2, (o % 2 === 0 && half === M - 1) ? o / 2 : o) - 1;
    var P = v * q;
    primes(P).forEach(function (p) {
      while (P % p === 0 && same(jump(settled, N, self, P / p), settled)) P /= p;
    });
    if (!same(jump(settled, N, self, P), settled)) throw new Error('period check failed at side ' + N);
    var lead = 0, g = dot;
    while (!same(jump(g, N, self, P), g)) { g = apply(g, N, self, 1); lead++; }
    return { dies: 0, lead: lead, period: P };
  }

  // How many bits of the first frame can still be recovered at tick t.
  // Powers of two: N^2 - 2N per tick without self, all of them with self.
  // The three odd sides were measured by Gaussian elimination in _tools.
  var AFTER_FIRST = { 47: 2208, 59: 3480, 65: 4096 };
  function memory(N, self, t) {
    if (self) return N % 3 ? N * N : null;
    if (twoPart(N) === N) return Math.max(0, N * N - 2 * N * t);
    return t === 0 ? N * N : (AFTER_FIRST[N] || null);
  }

  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function noise(N, seed) {
    var r = rng(seed), g = new Uint8Array(N * N);
    for (var i = 0; i < g.length; i++) g[i] = r() < 0.5 ? 0 : 1;
    return g;
  }
  function place(rows, N, cx, cy) {
    var g = new Uint8Array(N * N), h = rows.length, w = rows[0].length;
    if (cx == null) { cx = N >> 1; cy = N >> 1; }
    rows.forEach(function (row, j) {
      for (var i = 0; i < w; i++) if (row[i] === '#') g[((cy - (h >> 1) + j + N) % N) * N + (cx - (w >> 1) + i + N) % N] = 1;
    });
    return g;
  }

  // Wright-Fisher: `homes` places refilled each generation, B's copies `s` times
  // as likely as A's to get one. Returns B's share per generation, per run.
  function compete(s, runs, gens, homes, start, seed) {
    var r = rng(seed), out = [];
    for (var k = 0; k < runs; k++) {
      var b = start, line = [b / homes];
      for (var t = 0; t < gens; t++) {
        var p = s * b / (s * b + homes - b), n = 0;
        if (b === 0 || b === homes) n = b;
        else for (var i = 0; i < homes; i++) if (r() < p) n++;
        b = n; line.push(b / homes);
      }
      out.push(line);
    }
    return out;
  }

  var FACE = [
    '..########..',
    '.#........#.',
    '#..........#',
    '#..##...##.#',
    '#..##......#',
    '#..........#',
    '#.#......#.#',
    '#..#....##.#',
    '#...####...#',
    '#..........#',
    '.#........#.',
    '..########..'
  ];
  var MARK_A = ['.###...', '#...#..', '#...#..', '#####..', '#...#..', '#...#.#', '#...#..'];
  var MARK_B = ['.###...', '#...#..', '#...#..', '#####..', '#...#..', '#...#..', '#...#..'];

  return { apply: apply, jump: jump, population: population, same: same, fate: fate, memory: memory,
    twoPart: twoPart, rng: rng, noise: noise, place: place, compete: compete, FACE: FACE, MARK_A: MARK_A, MARK_B: MARK_B };
});
