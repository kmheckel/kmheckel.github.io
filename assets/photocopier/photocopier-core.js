/* The exact ("closed-form") diffusion denoiser on a toy set of pixel hands.
 * No network and no training: the training images themselves are the model.
 * Runs in the page, in a Web Worker and in Node (_tools/photocopier.js).
 */
(function (root) {
  'use strict';
  var W = 28, H = 16, P = W * H, PALM = 4, KNUCKLE = H - PALM - 1;
  var STEPS = 30, FULL = 57; // a 57-pixel patch covers the whole image from every pixel

  function rng(seed) { // mulberry32
    var s = seed | 0;
    return function () {
      s = s + 0x6D2B79F5 | 0;
      var t = Math.imul(s ^ s >>> 15, 1 | s);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  // One hand: five fingers, each 2 wide and 5-10 tall, gaps of 1-3, palm 4 tall.
  // Pixels are +1 (ink) and -1 (blank).
  function hand(U) {
    var im = new Float32Array(P).fill(-1), gaps = [0, 0, 0, 0].map(function () { return 1 + Math.floor(U() * 3); });
    var w = 10 + gaps[0] + gaps[1] + gaps[2] + gaps[3], x = Math.floor(U() * (W - w + 1)), y, c, f;
    for (y = H - PALM; y < H; y++) for (c = x; c < x + w; c++) im[y * W + c] = 1;
    for (f = 0; f < 5; f++) {
      var h = 5 + Math.floor(U() * 6);
      for (y = H - PALM - h; y < H - PALM; y++) im[y * W + x] = im[y * W + x + 1] = 1;
      x += 2 + (gaps[f] || 0);
    }
    return im;
  }
  function dataset(n, seed) {
    var U = rng(seed), D = [];
    for (var k = 0; k < n; k++) D.push(hand(U));
    return D;
  }
  function noise(seed) {
    var U = rng(Math.imul(seed + 1, 2654435761)), x = new Float64Array(P);
    for (var i = 0; i < P; i++) x[i] = Math.sqrt(-2 * Math.log(1 - U())) * Math.cos(2 * Math.PI * U());
    return x;
  }

  // How much of the clean image is left at step k of T (k = T is pure noise).
  function alphaBar(k, T) { var c = Math.cos(k / T * Math.PI / 2 * 0.995); return c * c; }

  // Every training pixel is +1 or -1, so |x - a p|^2 over a patch is a constant minus 2a<x, p>.
  // The log-weight of training image n at pixel i is therefore (a / v) times the
  // correlation of the noisy patch with the training patch at the same place.
  function votes(D, x, r, a, v, out) {
    var N = D.length, g = a / v, tmp = new Float64Array(P), n, y, c, i, s;
    for (n = 0; n < N; n++) {
      var p = D[n], L = out[n];
      if (r >= W) {
        for (s = 0, i = 0; i < P; i++) s += x[i] * p[i];
        L.fill(s * g);
        continue;
      }
      for (y = 0; y < H; y++) {
        var o = y * W;
        for (s = 0, c = 0; c < r; c++) s += x[o + c] * p[o + c];
        for (c = 0; c < W; c++) {
          if (c + r < W) s += x[o + c + r] * p[o + c + r];
          if (c > r) s -= x[o + c - r - 1] * p[o + c - r - 1];
          tmp[o + c] = s;
        }
      }
      for (c = 0; c < W; c++) {
        for (s = 0, y = 0; y < r && y < H; y++) s += tmp[y * W + c];
        for (y = 0; y < H; y++) {
          if (y + r < H) s += tmp[(y + r) * W + c];
          if (y > r) s -= tmp[(y - r - 1) * W + c];
          L[y * W + c] = s * g;
        }
      }
    }
    return out;
  }
  function buffers(D) { return D.map(function () { return new Float64Array(P); }); }

  // The best possible guess at each clean pixel: average the training pixels by their votes.
  function denoise(D, x, r, a, v, L) {
    votes(D, x, r, a, v, L);
    var N = D.length, best = new Float64Array(P).fill(-Infinity), z = new Float64Array(P), q = new Float64Array(P), n, i, l, p, d, w;
    for (n = 0; n < N; n++) { l = L[n]; for (i = 0; i < P; i++) if (l[i] > best[i]) best[i] = l[i]; }
    for (n = 0; n < N; n++) {
      l = L[n]; p = D[n];
      for (i = 0; i < P; i++) { d = l[i] - best[i]; if (d > -40) { w = Math.exp(d); z[i] += w; q[i] += w * p[i]; } }
    }
    for (i = 0; i < P; i++) q[i] /= z[i];
    return q;
  }

  // Normalised votes of every training image at one pixel.
  function votesAt(D, x, width, k, i, T) {
    T = T || STEPS;
    var r = (width - 1) / 2, ab = alphaBar(k, T), g = Math.sqrt(ab) / (1 - ab), y0 = i / W | 0, x0 = i % W;
    var l = D.map(function (p) {
      var s = 0;
      for (var y = Math.max(0, y0 - r); y <= Math.min(H - 1, y0 + r); y++)
        for (var c = Math.max(0, x0 - r); c <= Math.min(W - 1, x0 + r); c++) s += x[y * W + c] * p[y * W + c];
      return s * g;
    });
    var m = Math.max.apply(null, l), z = 0;
    l = l.map(function (v) { var w = Math.exp(v - m); z += w; return w; });
    return l.map(function (w) { return w / z; });
  }

  // Deterministic sampler (DDIM). Width is a number, or a function of the step.
  // Returns the final image; if trace is given, it collects {k, x, x0} for every step.
  function dream(D, seed, width, opts) {
    opts = opts || {};
    var T = opts.steps || STEPS, x = noise(seed), L = opts.buffers || buffers(D), x0, i;
    for (var k = T; k >= 1; k--) {
      var ab = alphaBar(k, T), a = Math.sqrt(ab), s = Math.sqrt(1 - ab);
      var w = typeof width === 'function' ? width(k, T) : width;
      x0 = denoise(D, x, (w - 1) / 2, a, 1 - ab, L);
      if (opts.trace) opts.trace.push({ k: k, x: Float32Array.from(x), x0: Float32Array.from(x0) });
      var ab2 = alphaBar(k - 1, T), a2 = Math.sqrt(ab2), s2 = Math.sqrt(1 - ab2);
      for (i = 0; i < P; i++) x[i] = a2 * x0[i] + s2 * (x[i] - a * x0[i]) / s;
    }
    if (opts.trace) opts.trace.push({ k: 0, x: Float32Array.from(x), x0: Float32Array.from(x) });
    return x;
  }

  // Fingers: runs of ink on the row just above the palm.
  function fingers(im) {
    var out = [], start = -1;
    for (var c = 0; c <= W; c++) {
      var on = c < W && im[KNUCKLE * W + c] > 0;
      if (on && start < 0) start = c;
      if (!on && start >= 0) { out.push({ x: start, w: c - start }); start = -1; }
    }
    return out;
  }
  function nearest(D, im) {
    var best = P + 1, bi = 0;
    D.forEach(function (p, n) {
      var e = 0;
      for (var i = 0; i < P; i++) if ((p[i] > 0) !== (im[i] > 0)) e++;
      if (e < best) { best = e; bi = n; }
    });
    return { index: bi, diff: best };
  }
  function measure(D, im) {
    var f = fingers(im), n = nearest(D, im);
    return { fingers: f.length, clean: f.every(function (g) { return g.w === 2; }), nearest: n.index, diff: n.diff };
  }

  // One request from the page: a dream, its measurements and, if asked, every step.
  // The first `look` steps see the whole image; the rest see patches of the given width.
  function schedule(width, look) { return function (k, T) { return k > T - look ? FULL : width; }; }
  function job(D, L, m) {
    var trace = m.trace ? [] : null;
    var im = dream(D, m.seed, schedule(m.width, m.look || 0), { buffers: L, trace: trace });
    return { seed: m.seed, im: Float32Array.from(im), info: measure(D, im), trace: trace };
  }

  // ---- Exact count, no sampling -------------------------------------------
  // Training set: EVERY knuckle row the hand recipe can make. Count the rows of 28
  // pixels in which each window of the given width also occurs, at the same place,
  // in some training row. Dynamic programme over the last (width - 1) pixels.
  function allRows() {
    var rows = [];
    for (var g = 0; g < 81; g++) {
      var gaps = [g % 3 + 1, (g / 3 | 0) % 3 + 1, (g / 9 | 0) % 3 + 1, (g / 27 | 0) + 1];
      var w = 10 + gaps[0] + gaps[1] + gaps[2] + gaps[3];
      for (var x0 = 0; x0 + w <= W; x0++) {
        var bits = 0, x = x0;
        for (var f = 0; f < 5; f++) { bits |= 3 << x; x += 2 + (gaps[f] || 0); }
        rows.push(bits);
      }
    }
    return rows;
  }
  function legalRows(rows, width) {
    width = Math.min(width, W);
    var mask = (1 << width) - 1, tail = (1 << (width - 1)) - 1, state = new Map(), pos, first = new Set();
    // windows centred near the border are clipped: they are implied by checking the shorter
    // prefix or suffix, which any full window that contains them already covers.
    rows.forEach(function (b) { first.add(b & mask); });
    function runs(b) { var c = 0, p = 0; for (; b; b >>>= 1) { if (b & 1 && !p) c++; p = b & 1; } return c; }
    first.forEach(function (win) {
      // key: the last width-1 pixels; value: finger count -> number of rows
      add(state, win >>> 1, runs(win), 1);
    });
    function add(m, key, f, n) { var v = m.get(key); if (!v) m.set(key, v = {}); v[f] = (v[f] || 0) + n; }
    for (pos = 1; pos + width <= W; pos++) {
      var ok = new Set(), next = new Map();
      rows.forEach(function (b) { ok.add(b >>> pos & mask); });
      state.forEach(function (v, key) {
        for (var bit = 0; bit < 2; bit++) {
          var win = key | bit << (width - 1);
          if (!ok.has(win)) continue;
          var up = bit && !(key >>> (width - 2) & 1) ? 1 : 0;
          for (var f in v) add(next, win >>> 1 & tail, +f + up, v[f]);
        }
      });
      state = next;
    }
    var out = {};
    state.forEach(function (v) { for (var f in v) out[f] = (out[f] || 0) + v[f]; });
    return out;
  }

  root.PCCore = {
    W: W, H: H, P: P, PALM: PALM, KNUCKLE: KNUCKLE, STEPS: STEPS, FULL: FULL,
    rng: rng, dataset: dataset, noise: noise, alphaBar: alphaBar, buffers: buffers, denoise: denoise, votesAt: votesAt,
    dream: dream, schedule: schedule, job: job, fingers: fingers, nearest: nearest, measure: measure, allRows: allRows, legalRows: legalRows
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.PCCore;
})(typeof self !== 'undefined' ? self : globalThis);
