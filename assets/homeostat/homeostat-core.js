/* The Homeostat caricature, shared by the figures and by _tools/homeostat.js.
 *
 * Each machine has n needles x and an n-by-n wiring W, drawn uniformly from [-1, 1].
 *   x <- x + dt * W x + sigma * sqrt(dt) * (Gaussian noise)
 * A needle past 1 is a crisis: the wiring is redrawn blindly (all of it, or only
 * the rows of the needles that went too far) and the needles restart at 0.
 *
 * Every machine owns its random stream, so results do not depend on how the work
 * is chunked. Works in a browser (window.Homeostat) and in Node (module.exports).
 */
(function (root) {
  'use strict';
  var N = 4, NN = N * N, DT = 0.1, SQ = Math.sqrt(DT);

  // ------------------------------------------------ random streams (xoshiro128+)
  function Rng(seed) { this.s = new Int32Array(4); this.spare = 0; this.has = false; this.seed(seed); }
  Rng.prototype.seed = function (a) {
    a = Math.imul(a | 0, 0x9e3779b1) ^ 0x5bf03635;
    for (var i = 0; i < 4; i++) {
      a = (a + 0x9e3779b9) | 0;
      var t = a ^ (a >>> 16); t = Math.imul(t, 0x21f0aaad);
      t ^= t >>> 15; t = Math.imul(t, 0x735a2d97);
      this.s[i] = t ^ (t >>> 15);
    }
    this.has = false;
  };
  Rng.prototype.uniform = function () {
    var s = this.s, r = (s[0] + s[3]) | 0, t = s[1] << 9;
    s[2] ^= s[0]; s[3] ^= s[1]; s[1] ^= s[2]; s[0] ^= s[3]; s[2] ^= t;
    s[3] = (s[3] << 11) | (s[3] >>> 21);
    return (r >>> 0) / 4294967296;
  };
  Rng.prototype.gauss = function () { // Marsaglia's polar method
    if (this.has) { this.has = false; return this.spare; }
    var u, v, q;
    do { u = 2 * this.uniform() - 1; v = 2 * this.uniform() - 1; q = u * u + v * v; } while (q >= 1 || q === 0);
    q = Math.sqrt(-2 * Math.log(q) / q);
    this.spare = v * q; this.has = true;
    return u * q;
  };

  // ------------------------------------------------------------- one machine
  function Machine(seed) {
    this.rng = new Rng(seed);
    this.x = new Float64Array(N);
    this.y = new Float64Array(N);
    this.W = new Float64Array(NN);
    this.crises = 0;
    this.bad = 0;
    this.redrawAll();
  }
  Machine.prototype.redrawRow = function (i) { for (var j = 0; j < N; j++) this.W[i * N + j] = 2 * this.rng.uniform() - 1; };
  Machine.prototype.redrawAll = function () { for (var i = 0; i < N; i++) this.redrawRow(i); };
  // One step. Returns a bit mask of the needles that went too far (0: no crisis).
  Machine.prototype.move = function (noise) {
    var x = this.x, y = this.y, W = this.W, bad = 0, i, j, a, k = 0, amp = noise * SQ;
    for (i = 0; i < N; i++) {
      a = 0;
      for (j = 0; j < N; j++) a += W[k++] * x[j];
      y[i] = x[i] + DT * a + amp * this.rng.gauss();
    }
    for (i = 0; i < N; i++) { x[i] = y[i]; if (y[i] > 1 || y[i] < -1) bad |= 1 << i; }
    return bad;
  };
  Machine.prototype.rewire = function (bad, blame) {
    this.crises++;
    for (var i = 0; i < N; i++) if (blame === 'all' || (bad >> i & 1)) this.redrawRow(i);
    this.x.fill(0);
  };
  Machine.prototype.step = function (noise, blame) {
    var bad = this.move(noise);
    if (bad) this.rewire(bad, blame);
    return bad;
  };
  // Run until the next crisis or for at most `max` steps, whichever is first. Exactly
  // the same arithmetic as move(), unrolled for speed. this.bad is the crisis mask or 0.
  Machine.prototype.coast = function (max, noise) {
    var W = this.W, g = this.rng, x = this.x, amp = noise * SQ, t = 0, bad = 0,
      a = x[0], b = x[1], c = x[2], d = x[3], p, q, r, s,
      w0 = DT * W[0], w1 = DT * W[1], w2 = DT * W[2], w3 = DT * W[3],
      w4 = DT * W[4], w5 = DT * W[5], w6 = DT * W[6], w7 = DT * W[7],
      w8 = DT * W[8], w9 = DT * W[9], wa = DT * W[10], wb = DT * W[11],
      wc = DT * W[12], wd = DT * W[13], we = DT * W[14], wf = DT * W[15];
    while (t < max) {
      t++;
      p = a + (w0 * a + w1 * b + w2 * c + w3 * d) + amp * g.gauss();
      q = b + (w4 * a + w5 * b + w6 * c + w7 * d) + amp * g.gauss();
      r = c + (w8 * a + w9 * b + wa * c + wb * d) + amp * g.gauss();
      s = d + (wc * a + wd * b + we * c + wf * d) + amp * g.gauss();
      a = p; b = q; c = r; d = s;
      if (a > 1 || a < -1 || b > 1 || b < -1 || c > 1 || c < -1 || d > 1 || d < -1) {
        bad = (a > 1 || a < -1 ? 1 : 0) | (b > 1 || b < -1 ? 2 : 0) | (c > 1 || c < -1 ? 4 : 0) | (d > 1 || d < -1 ? 8 : 0);
        break;
      }
    }
    x[0] = a; x[1] = b; x[2] = c; x[3] = d;
    this.bad = bad;
    return t;
  };
  // Turn one unit's connections round: every input to it changes sign, its own feedback included.
  Machine.prototype.reverse = function (i) { for (var j = 0; j < N; j++) this.W[i * N + j] *= -1; };

  // Steps until a wiring's first crisis, starting with every needle at 0.
  var probe = null;
  function lifetime(W, noise, seed, cap) {
    if (!probe) probe = new Machine(1);
    probe.rng.seed(seed); probe.W.set(W); probe.x.fill(0);
    var t = probe.coast(cap, noise);
    return probe.bad ? t : cap + 1; // still running when we stopped looking
  }

  // ------------------------------------ growth rate: largest Re(eigenvalue) of W
  // Faddeev-LeVerrier for the characteristic polynomial, Durand-Kerner for its roots.
  function growth(W, size) {
    var n = size || N, c = [1], M = new Float64Array(n * n), i, j, k, m, s;
    for (k = 1; k <= n; k++) {
      var B = new Float64Array(n * n);
      for (i = 0; i < n; i++) for (j = 0; j < n; j++) {
        s = 0;
        for (m = 0; m < n; m++) s += W[i * n + m] * (M[m * n + j] + (m === j ? c[k - 1] : 0));
        B[i * n + j] = s;
      }
      s = 0; for (i = 0; i < n; i++) s += B[i * n + i];
      c.push(-s / k); M = B;
    }
    var re = [], im = [];
    for (i = 0; i < n; i++) { re.push(Math.cos(0.4 + 6.2831852 / n * i) * 1.1); im.push(Math.sin(0.4 + 6.2831852 / n * i) * 1.1); }
    for (var it = 0; it < 200; it++) {
      var move = 0;
      for (i = 0; i < n; i++) {
        var pr = 1, pi = 0, t, qr = 1, qi = 0, dr, di;
        for (k = 1; k <= n; k++) { t = pr * re[i] - pi * im[i] + c[k]; pi = pr * im[i] + pi * re[i]; pr = t; }
        for (j = 0; j < n; j++) if (j !== i) {
          dr = re[i] - re[j]; di = im[i] - im[j];
          t = qr * dr - qi * di; qi = qr * di + qi * dr; qr = t;
        }
        var d = qr * qr + qi * qi || 1e-30;
        dr = (pr * qr + pi * qi) / d; di = (pi * qr - pr * qi) / d;
        re[i] -= dr; im[i] -= di; move += Math.abs(dr) + Math.abs(di);
      }
      if (move < 1e-11) break;
    }
    return Math.max.apply(null, re);
  }

  // Two worlds take turns: A is the plain machine, B has unit 1 reversed. Returns the
  // number of crises in each visit. rule: 'all', 'pain', or 'book' ('all' plus a notebook).
  var GOOD = 500, LINES = 4;
  function visits(rule, seed, count, len) {
    var q = new Machine(seed), out = [], book = [], cursor = 0, served = 0;
    for (var v = 0; v < count; v++) {
      var worldB = v % 2 === 1, c = 0, t = 0, k;
      if (v) q.reverse(0);          // q.W always holds the wiring as the needles feel it
      while (t < len) {
        k = q.coast(len - t, 0.1); t += k; served += k;
        if (!q.bad) continue;
        c++;
        if (rule !== 'book') { q.rewire(q.bad, rule); continue; }
        if (served >= GOOD) {       // a good spell has ended: write it down, look from the top again
          if (worldB) q.reverse(0); // the notebook holds switch settings, not what the world made of them
          note(book, q.W.slice(), served);
          cursor = 0;
        }
        q.rewire(q.bad, 'all');
        if (cursor < book.length) { q.W.set(book[cursor++].W); if (worldB) q.reverse(0); }
        served = 0;
      }
      out.push(c);
    }
    return out;
  }
  function note(book, W, served) {
    for (var i = 0; i < book.length; i++) if (book[i].W.every(function (w, k) { return w === W[k]; })) { book[i].s += served; break; }
    if (i === book.length) book.push({ W: W, s: served });
    book.sort(function (a, b) { return b.s - a.s; });
    book.length = Math.min(book.length, LINES);
  }

  function median(a) { var b = Array.prototype.slice.call(a).sort(function (p, q) { return p - q; }); return b.length ? b[b.length >> 1] : NaN; }

  root.Homeostat = { N: N, DT: DT, Rng: Rng, Machine: Machine, lifetime: lifetime, growth: growth, visits: visits, median: median };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.Homeostat;
})(typeof window !== 'undefined' ? window : globalThis);
