/* The arithmetic behind the post "The fastest way downhill keeps overshooting".
 * No drawing here, so Node can load it for testing. Works on a string of beads:
 *   loss f(x) = 1/2 x'Ax with A = tridiagonal(-1, 2, -1), minimum at x = 0.
 */
(function (root) {
  'use strict';
  var BEADS = 15;

  // Curvatures of the string are known in closed form: 2 - 2 cos(i pi / (n + 1)).
  function curvatures(n) {
    var out = [];
    for (var i = 1; i <= n; i++) out.push(2 - 2 * Math.cos(i * Math.PI / (n + 1)));
    return out;
  }
  function pluck(n) { // the middle bead lifted by 1
    var x = []; for (var i = 0; i < n; i++) x.push(i === (n - 1) / 2 ? 1 : 0);
    return x;
  }

  // ------------------------------------------------------------- schedules
  // Young's steps: one over the roots of the Chebyshev polynomial on [m, L].
  // Steps are rounded to a multiple of 2^-30. Browsers may disagree about the last
  // bit of a cosine, and an unstable deck turns that bit into a different answer.
  var GRID = Math.pow(2, 30);
  function chebyshev(N, m, L) { // shortest first
    var h = [];
    for (var k = 0; k < N; k++) h.push(Math.round(GRID / ((L + m) / 2 + (L - m) / 2 * Math.cos((2 * k + 1) * Math.PI / (2 * N)))) / GRID);
    return h;
  }
  // Lebedev and Finogenov's interleaving for N a power of two: 1 8 4 5 2 7 3 6 ...
  function interleave(N) { // position -> index, counting from 0
    var o = [1];
    while (o.length < N) {
      var M = 2 * o.length, p = [];
      for (var i = 0; i < o.length; i++) p.push(o[i], M + 1 - o[i]);
      o = p;
    }
    return o.map(function (v) { return v - 1; });
  }
  function silver(n) { // t-th step is 1 + rho^(v(t) - 1), in units of 1/L
    var rho = 1 + Math.SQRT2, h = [];
    for (var t = 1; t <= n; t++) h.push(1 + Math.pow(rho, 31 - Math.clz32(t & -t) - 1));
    return h;
  }
  function mulberry(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function shuffle(a, seed) {
    var r = mulberry(seed), b = a.slice();
    for (var i = b.length - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)), t = b[i]; b[i] = b[j]; b[j] = t; }
    return b;
  }

  // ------------------------------------------------- descent, two arithmetics
  function grad(x) {
    var n = x.length, g = new Array(n);
    for (var i = 0; i < n; i++) g[i] = 2 * x[i] - (i ? x[i - 1] : 0) - (i < n - 1 ? x[i + 1] : 0);
    return g;
  }
  function loss(x) { // sum of squared stretches / 2: the same number as x'Ax / 2
    var s = x[0] * x[0] + x[x.length - 1] * x[x.length - 1];
    for (var i = 1; i < x.length; i++) s += (x[i] - x[i - 1]) * (x[i] - x[i - 1]);
    return s / 2;
  }
  function descend(x0, steps) { // ordinary float64
    var x = x0.slice(), path = [x.slice()], f = [loss(x)];
    for (var k = 0; k < steps.length; k++) {
      var g = grad(x);
      for (var i = 0; i < x.length; i++) x[i] = x[i] - steps[k] * g[i];
      path.push(x.slice()); f.push(loss(x));
    }
    return { path: path, loss: f };
  }
  function heavyBall(x0, count, m, L) { // Polyak's tuned momentum
    var a = 4 / Math.pow(Math.sqrt(L) + Math.sqrt(m), 2);
    var b = Math.pow((Math.sqrt(L) - Math.sqrt(m)) / (Math.sqrt(L) + Math.sqrt(m)), 2);
    var x = x0.slice(), prev = x0.slice(), f = [loss(x)];
    for (var k = 0; k < count; k++) {
      var g = grad(x), nx = x.map(function (v, i) { return v - a * g[i] + b * (v - prev[i]); });
      prev = x; x = nx; f.push(loss(x));
    }
    return f;
  }

  // Every float64 is a whole number times a power of two, so whole-number
  // arithmetic (BigInt) can run the same descent with no rounding at all.
  function dyadic(v) { // v = m * 2^-e
    var e = 0;
    while (v !== Math.floor(v)) { v *= 2; e++; }
    return { m: BigInt(v), e: e };
  }
  function bigToNumber(n, e) { // n * 2^-e, rounded once for display
    var neg = n < 0n; if (neg) n = -n;
    if (n === 0n) return 0;
    var bits = n.toString(16).length * 4, cut = Math.max(0, bits - 64);
    var v = Number(n >> BigInt(cut)), s = cut - e;
    while (s < -1000) { v *= Math.pow(2, -1000); s += 1000; }
    v *= Math.pow(2, s);
    return neg ? -v : v;
  }
  function descendExact(x0, steps) {
    var n = x0.length, x = x0.map(function (v) { return BigInt(v); }), E = 0;
    var f = [], path = [];
    function record() {
      var s = x[0] * x[0] + x[n - 1] * x[n - 1];
      for (var i = 1; i < n; i++) s += (x[i] - x[i - 1]) * (x[i] - x[i - 1]);
      f.push(bigToNumber(s, 2 * E + 1));
      path.push(x.map(function (v) { return bigToNumber(v, E); }));
    }
    record();
    for (var k = 0; k < steps.length; k++) {
      var h = dyadic(steps[k]), up = BigInt(h.e), nx = new Array(n);
      for (var i = 0; i < n; i++) {
        var g = 2n * x[i] - (i ? x[i - 1] : 0n) - (i < n - 1 ? x[i + 1] : 0n);
        nx[i] = (x[i] << up) - h.m * g;
      }
      x = nx; E += h.e; record();
    }
    return { loss: f, path: path, x: x, e: E };
  }

  // Worst multiplier the steps after step k apply to any curvature direction.
  function amplification(steps, lams) {
    var p = lams.map(function () { return 1; }), out = new Array(steps.length);
    for (var k = steps.length - 1; k >= 0; k--) {
      out[k] = Math.max.apply(null, p.map(Math.abs));
      for (var i = 0; i < p.length; i++) p[i] *= 1 - steps[k] * lams[i];
    }
    return out;
  }

  // ------------------------------------------------------- convex functions
  // Bowl that turns into a straight slope beyond distance d (Huber), L = 1, start at 1.
  function huberLoss(steps, d) {
    var x = 1;
    for (var k = 0; k < steps.length; k++) x -= steps[k] * Math.max(-d, Math.min(d, x));
    x = Math.abs(x);
    return x <= d ? x * x / 2 : d * x - d * d / 2;
  }
  function silverCeiling(k) { // Altschuler and Parrilo, Theorem 1.1, for n = 2^k - 1
    return 1 / (1 + Math.sqrt(4 * Math.pow(1 + Math.SQRT2, 2 * k) - 3));
  }

  var api = {
    BEADS: BEADS, curvatures: curvatures, pluck: pluck, chebyshev: chebyshev, interleave: interleave,
    silver: silver, shuffle: shuffle, descend: descend, descendExact: descendExact, heavyBall: heavyBall,
    amplification: amplification, huberLoss: huberLoss, silverCeiling: silverCeiling, loss: loss
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.DownhillCore = api;
})(this);
