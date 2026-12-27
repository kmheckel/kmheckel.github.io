/* A growing neural cellular automaton in plain JavaScript.
 * The model is Mordvintsev, Randazzo, Niklasson and Levin (Distill, 2020), made small:
 * 12 numbers per cell, a 36 -> 128 -> 12 network, 6,272 weights.
 * Works in a page (window.NCACore) and in Node (module.exports).
 */
(function (root) {
  'use strict';
  var CH = 12, HID = 128, IN = 3 * CH;
  var LIVE = 0.1;                       // alpha above this keeps a cell and its neighbours alive

  function b64bytes(s) {
    if (typeof atob === 'function') {
      var b = atob(s), u = new Uint8Array(b.length);
      for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
      return u;
    }
    return new Uint8Array(Buffer.from(s, 'base64'));
  }
  // 16-bit little-endian integers times one scale per tensor
  function unpack(t) {
    var u = b64bytes(t.q), v = new DataView(u.buffer, u.byteOffset, u.length), out = new Float64Array(u.length / 2);
    for (var i = 0; i < out.length; i++) out[i] = v.getInt16(2 * i, true) * t.s;
    return out;
  }
  function unpackModel(m) {
    var a = unpack(m.a), A = new Float64Array(a.length), i, h;
    for (h = 0; h < HID; h++) for (i = 0; i < IN; i++) A[h * IN + i] = a[i * HID + h];   // one row per hidden unit
    return { a: A, b: unpack(m.b), c: unpack(m.c) };
  }

  // Random number k of a stream: mulberry32 written as a function of its counter,
  // so the Python checker can draw the same numbers.
  function draw(seed, k) {
    var t = (seed + Math.imul(k + 1, 0x6D2B79F5)) | 0;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  function Dish(w, h, seed) {
    this.w = w; this.h = h; this.n = w * h;
    this.s = new Float64Array(this.n * CH);
    this.next = new Float64Array(this.n * CH);
    this.pre = new Uint8Array(this.n);
    this.x = new Float64Array(IN);
    this.o = new Float64Array(CH);
    this.seed = seed | 0; this.t = 0;
  }
  Dish.prototype.clear = function () { this.s.fill(0); this.t = 0; };
  Dish.prototype.plant = function (x, y) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    var p = (y * this.w + x) * CH;
    for (var c = 0; c < CH; c++) this.s[p + c] = c < 3 ? 0 : 1;
  };
  // keep(x, y) false -> the cell is wiped, all 12 numbers
  Dish.prototype.wipe = function (keep) {
    for (var y = 0; y < this.h; y++) for (var x = 0; x < this.w; x++) {
      if (!keep(x, y)) { var p = (y * this.w + x) * CH; this.s.fill(0, p, p + CH); }
    }
  };
  Dish.prototype.living = function () {
    var k = 0;
    for (var i = 0; i < this.n; i++) if (this.s[i * CH + 3] > LIVE) k++;
    return k;
  };
  // Give every living cell the hidden numbers of another living cell. RGBA is untouched.
  Dish.prototype.scramble = function (seed) {
    var ids = [], i, j, t, c;
    for (i = 0; i < this.n; i++) if (this.s[i * CH + 3] > LIVE) ids.push(i);
    var perm = ids.slice();
    for (i = perm.length - 1, t = 0; i > 0; i--, t++) {
      j = Math.floor(draw(seed, t) * (i + 1));
      var tmp = perm[i]; perm[i] = perm[j]; perm[j] = tmp;
    }
    var old = this.s.slice();
    for (i = 0; i < ids.length; i++) for (c = 4; c < CH; c++) this.s[ids[i] * CH + c] = old[perm[i] * CH + c];
  };
  function aliveMap(s, w, h, out) {
    out.fill(0);
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
      if (!(s[(y * w + x) * CH + 3] > LIVE)) continue;
      for (var dy = -1; dy <= 1; dy++) {
        var yy = y + dy; if (yy < 0 || yy >= h) continue;
        for (var dx = -1; dx <= 1; dx++) { var xx = x + dx; if (xx >= 0 && xx < w) out[yy * w + xx] = 1; }
      }
    }
  }
  Dish.prototype.step = function (m) {
    var w = this.w, h = this.h, s = this.s, nx = this.next, pre = this.pre, X = this.x, O = this.o;
    var A = m.a, B = m.b, C = m.c, base = this.t * this.n;
    aliveMap(s, w, h, pre);
    nx.set(s);
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
      var i = y * w + x;
      if (!pre[i] || draw(this.seed, base + i) >= 0.5) continue;
      var p = i * CH, L = x > 0, R = x < w - 1, U = y > 0, D = y < h - 1, W = w * CH, c;
      for (c = 0; c < CH; c++) {
        var q = p + c;
        var ul = U && L ? s[q - W - CH] : 0, u = U ? s[q - W] : 0, ur = U && R ? s[q - W + CH] : 0;
        var l = L ? s[q - CH] : 0, r = R ? s[q + CH] : 0;
        var dl = D && L ? s[q + W - CH] : 0, d = D ? s[q + W] : 0, dr = D && R ? s[q + W + CH] : 0;
        X[c] = s[q];
        X[CH + c] = (ur + 2 * r + dr - ul - 2 * l - dl) / 8;
        X[2 * CH + c] = (dl + 2 * d + dr - ul - 2 * u - ur) / 8;
      }
      O.fill(0);
      for (var k = 0; k < HID; k++) {
        var a = B[k], z = k * IN;
        for (c = 0; c < IN; c++) a += X[c] * A[z + c];
        if (a > 0) for (c = 0, z = k * CH; c < CH; c++) O[c] += a * C[z + c];
      }
      for (c = 0; c < CH; c++) nx[p + c] += O[c];
    }
    // a cell must have had, and still have, a living neighbour
    var post = this.post || (this.post = new Uint8Array(this.n));
    aliveMap(nx, w, h, post);
    for (var j = 0; j < this.n; j++) if (!(pre[j] && post[j])) nx.fill(0, j * CH, j * CH + CH);
    this.s = nx; this.next = s; this.t++;
  };
  // Squared error of the visible picture (RGBA held to 0..1) against a goal the size of
  // the dish, divided by that of an empty dish. 0 is perfect, 1 is as wrong as nothing at all.
  Dish.prototype.error = function (goal) {
    var e = 0, z = 0;
    for (var i = 0; i < this.n; i++) for (var c = 0; c < 4; c++) {
      var v = this.s[i * CH + c], g = goal[i * 4 + c];
      v = v > 0 ? (v < 1 ? v : 1) : 0;
      e += (v - g) * (v - g); z += g * g;
    }
    return e / z;
  };
  // The goal picture: the n x n target with its middle at each planted spot.
  function goal(target, n, w, h, spots) {
    var out = new Float64Array(w * h * 4);
    spots.forEach(function (q) {
      for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) {
        var X = q[0] - n / 2 + x, Y = q[1] - n / 2 + y;
        if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
        for (var c = 0; c < 4; c++) if (target[(y * n + x) * 4 + c]) out[(Y * w + X) * 4 + c] = target[(y * n + x) * 4 + c];
      }
    });
    return out;
  }
  Dish.prototype.save = function () { return { s: this.s.slice(), t: this.t }; };
  Dish.prototype.load = function (o) { this.s.set(o.s); this.t = o.t; };

  var api = { CH: CH, HID: HID, LIVE: LIVE, Dish: Dish, draw: draw, goal: goal, unpackModel: unpackModel, b64bytes: b64bytes };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.NCACore = api;
})(typeof window !== 'undefined' ? window : (typeof self !== 'undefined' ? self : this));
