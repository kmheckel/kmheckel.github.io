/* Coin-turning games and the codes they make.
 * Core: pure functions, also loaded by _tools/mogul-code.js in Node.
 * A position is an integer; bit i is coin i+1 counted from the left, 1 = heads.
 */
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make();
  else root.MogulCore = make();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  function pop(x) {
    x -= (x >>> 1) & 0x55555555;
    x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
    return Math.imul((x + (x >>> 4)) & 0x0f0f0f0f, 0x01010101) >>> 24;
  }
  function top(x) { return 31 - Math.clz32(x); }
  function rng(seed) {
    var s = seed | 0;
    return function () {
      s = (s + 0x6D2B79F5) | 0;
      var t = Math.imul(s ^ s >>> 15, 1 | s);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  // Each coin gets the smallest number that is not the XOR of t-1 or fewer earlier numbers.
  function numbers(n, t) {
    var N = 1 << 13, least = new Uint8Array(N).fill(99), g = [];
    least[0] = 0;                       // least[v]: fewest earlier coins whose XOR is v
    for (var i = 0; i < n; i++) {
      var v = 0;
      while (least[v] <= t - 1) v++;
      g.push(v);
      var next = new Uint8Array(N);
      for (var x = 0; x < N; x++) next[x] = Math.min(least[x], least[x ^ v] + 1);
      least = next;
    }
    return g;
  }
  function xor(g, p) { var s = 0; for (var i = 0; i < g.length; i++) if (p >>> i & 1) s ^= g[i]; return s; }
  // The coins numbered 1, 2, 4, 8, ... : together they can produce any XOR.
  function pivots(g) { var P = []; g.forEach(function (v, i) { if ((v & (v - 1)) === 0) P[top(v)] = i; }); return P; }
  function withXor(P, s) { var e = 0; for (var b = 0; b < P.length; b++) if (s >>> b & 1) e |= 1 << P[b]; return e; }
  // Call f on every losing position (XOR zero), walking them in Gray-code order.
  function eachLosing(g, f) {
    var P = pivots(g), free = [];
    g.forEach(function (v, i) { if (P.indexOf(i) < 0) free.push((1 << i) ^ withXor(P, v)); });
    var k = free.length, c = 0;
    f(0);
    for (var j = 1; j < 2 ** k; j++) { c ^= free[top(j & -j)]; f(c); }
    return k;
  }
  function losing(g) { var L = []; eachLosing(g, function (c) { L.push(c); }); return L; }
  function choose(n, k) { var r = 1; for (var i = 0; i < k; i++) r = r * (n - i) / (i + 1); return Math.round(r); }
  function legalCount(p, t) {
    var s = 0;
    for (var i = 0; i < 24; i++) if (p >>> i & 1) for (var k = 0; k < t; k++) s += choose(i, k);
    return s;
  }
  function isLegal(p, e, t) { return e !== 0 && pop(e) <= t && (p >>> top(e) & 1) === 1; }
  function winning(p, g, L, t) {
    var e0 = withXor(pivots(g), xor(g, p)), out = [];
    for (var i = 0; i < L.length; i++) if (isLegal(p, e0 ^ L[i], t)) out.push(e0 ^ L[i]);
    return out;
  }
  function randomMove(p, t, rnd) {     // uniform over legal moves
    var u = Math.floor(rnd() * legalCount(p, t));
    for (var i = 0; i < 24; i++) if (p >>> i & 1) for (var k = 0; k < t; k++) {
      var c = choose(i, k);
      if (u >= c) { u -= c; continue; }
      var e = 1 << i, m = 0;
      while (m < k) { var b = 1 << Math.floor(rnd() * i); if (!(e & b)) { e |= b; m++; } }
      return e;
    }
  }
  // For every XOR value, the unique set of r or fewer coins that makes it, or -1.
  function repairTable(g, r) {
    var T = new Int32Array(2 << top(Math.max.apply(null, g))).fill(-1), n = g.length;
    (function rec(start, e, s, left) {
      T[s] = e;
      if (left) for (var i = start; i < n; i++) rec(i + 1, e | 1 << i, s ^ g[i], left - 1);
    })(0, 0, 0, r);
    return T;
  }
  // Twelve data bits go on the coins that are not powers of two; the rest are set so the XOR is zero.
  function coder(g) {
    var P = pivots(g), D = [];
    g.forEach(function (v, i) { if (P.indexOf(i) < 0) D.push(i); });
    return {
      data: D, checks: P,
      encode: function (m) { var c = 0; D.forEach(function (i, b) { if (m >>> b & 1) c |= 1 << i; }); return c | withXor(P, xor(g, c)); },
      read: function (c) { var m = 0; D.forEach(function (i, b) { if (c >>> i & 1) m |= 1 << b; }); return m; }
    };
  }
  // A made-up ringed planet, 128 x 96, sixteen greys.
  var W = 128, H = 96;
  function picture() {
    var px = new Uint8Array(W * H), rnd = rng(4), i;
    for (i = 0; i < 60; i++) px[Math.floor(rnd() * W * H)] = 4 + Math.floor(rnd() * 9);
    var cx = 62, cy = 48, R = 27, a = -0.32, ca = Math.cos(a), sa = Math.sin(a);
    for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) {
      var dx = x - cx, dy = y - cy, u = dx * ca + dy * sa, v = -dx * sa + dy * ca;
      var d = Math.sqrt(u * u + v * v * 1.12), v0 = -1;
      if (d < R) {
        var z = Math.sqrt(1 - d * d / (R * R)), lat = v / R + 0.12 * z;
        var light = Math.max(0, -0.55 * dx / R - 0.35 * dy / R + 0.76 * z);
        v0 = (10.5 + 2.4 * Math.sin(lat * 17) + 1.3 * Math.sin(lat * 41 + 1)) * (0.12 + light);
      }
      var rr = Math.sqrt(u * u + v * v * 11.5);
      if (rr > 36 && rr < 60 && (v > 0 || d >= R)) {
        var gap = rr > 50 && rr < 52.5, shade = u > 0 && v < 0 && Math.abs(v * 3) < 22 && u < 44 ? 0.45 : 1;
        v0 = gap ? 1 : (rr < 41 ? 5 : 11 + 2 * Math.sin(rr * 1.7)) * shade;
      }
      if (v0 >= 0) px[y * W + x] = Math.max(0, Math.min(15, Math.round(v0)));
    }
    return px;
  }
  // Send the picture through a channel that flips each coin with probability q.
  function transmit(px, g, cd, T, q, seed) {
    var rnd = rng(seed), n = px.length / 3, sent = new Int32Array(n), err = new Int32Array(n), fix = new Int32Array(n);
    var raw = new Uint8Array(px.length), out = new Uint8Array(px.length);
    var st = { blocks: n, over3: 0, flagged: 0, silent: 0, rawWrong: 0, outWrong: 0, flips: 0 };
    for (var b = 0; b < n; b++) {
      var m = px[3 * b] | px[3 * b + 1] << 4 | px[3 * b + 2] << 8, e = 0;
      for (var i = 0; i < 24; i++) if (rnd() < q) e |= 1 << i;
      var c = cd.encode(m), f = T[xor(g, c ^ e)];
      sent[b] = c; err[b] = e; fix[b] = f;
      st.flips += pop(e);
      if (pop(e) > 3) st.over3++;
      if (f < 0) st.flagged++; else if (f !== e) st.silent++;
      var mr = cd.read(c ^ e), mo = cd.read(c ^ e ^ (f < 0 ? 0 : f));
      for (var k = 0; k < 3; k++) {
        raw[3 * b + k] = mr >>> 4 * k & 15; out[3 * b + k] = mo >>> 4 * k & 15;
        if (raw[3 * b + k] !== px[3 * b + k]) st.rawWrong++;
        if (out[3 * b + k] !== px[3 * b + k]) st.outWrong++;
      }
    }
    return { sent: sent, err: err, fix: fix, raw: raw, out: out, stats: st };
  }
  function census(n, t) {
    var g = numbers(n, t), h = new Array(n + 1).fill(0);
    var k = eachLosing(g, function (c) { h[pop(c)]++; }), d = 0;
    for (var w = 1; w <= n; w++) if (h[w]) { d = w; break; }
    var r = d ? (d - 1) >> 1 : 0, ball = 0;
    for (w = 0; w <= r; w++) ball += choose(n, w);
    return { g: g, k: k, hist: h, d: d, r: r, ball: ball, cover: ball * 2 ** k / 2 ** n };
  }
  return { pop: pop, top: top, rng: rng, numbers: numbers, xor: xor, pivots: pivots, losing: losing, winning: winning, isLegal: isLegal,
    legalCount: legalCount, randomMove: randomMove, repairTable: repairTable, coder: coder, picture: picture, transmit: transmit,
    census: census, choose: choose, W: W, H: H };
});

/* ------------------------------------------------------------------ figures */
if (typeof document !== 'undefined') (function () {
  'use strict';
  var C = window.MogulCore;
  function $(id) { return document.getElementById(id); }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function num(x) { return x.toLocaleString('en-US'); }
  function places(e) { var a = []; for (var i = 0; i < 24; i++) if (e >>> i & 1) a.push(i + 1); return a; }
  function list(a) { return a.length < 2 ? String(a[0]) : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]; }
  function coins(a) { return (a.length > 1 ? 'coins ' : 'coin ') + list(a); }
  function bin(x, w) { return x.toString(2).padStart(w, '0'); }

  // ------------------------------------------------------------ the game
  function game(box, o) {
    var g = C.numbers(o.n, o.t), L = C.losing(g), bits = C.top(Math.max.apply(null, g)) + 1;
    var rnd = C.rng(o.seed), p = o.start, pick = 0, last = 0, shown = !!o.shown, busy = false, over = false, timer = 0;
    var row = box.querySelector('.mgc-coins'), say = box.querySelector('.mgc-say'), info = box.querySelector('.mgc-xor');
    var B = {}; box.querySelectorAll('button[data-do]').forEach(function (b) { B[b.dataset.do] = b; b.addEventListener('click', function () { act(b.dataset.do); }); });
    var cs = g.map(function (v, i) {
      var b = el('button', 'mgc-coin'); b.type = 'button';
      b.appendChild(el('span', 'mgc-face')); b.appendChild(el('span', 'mgc-num', String(v)));
      b.addEventListener('click', function () { if (busy || over) return; pick ^= 1 << i; draw(); });
      row.appendChild(b); return b;
    });
    var message = o.hello;

    function problem() {
      if (!pick) return 'Pick up to ' + o.t + ' coins to flip.';
      if (C.pop(pick) > o.t) return 'That is ' + C.pop(pick) + ' coins. The limit is ' + o.t + '.';
      if (!(p >>> C.top(pick) & 1)) return 'Not legal yet: your rightmost pick, coin ' + (C.top(pick) + 1) + ', shows tails. It has to be heads.';
      return '';
    }
    function draw() {
      cs.forEach(function (b, i) {
        var h = p >>> i & 1, s = pick >>> i & 1;
        b.className = 'mgc-coin' + (h ? ' mgc-h' : '') + (s ? ' mgc-pick' : '') + (last >>> i & 1 ? ' mgc-last' : '');
        b.firstChild.textContent = h ? 'H' : 'T';
        b.setAttribute('aria-pressed', s ? 'true' : 'false');
        b.setAttribute('aria-label', 'Coin ' + (i + 1) + ', ' + (h ? 'heads' : 'tails') + (shown ? ', number ' + g[i] : ''));
      });
      box.classList.toggle('mgc-shown', shown);
      var bad = problem();
      say.textContent = message + (pick && !over ? ' ' + (bad || 'Flip ' + coins(places(pick)) + '?') : '');
      B.move.disabled = busy || over || !!bad;
      B.clear.disabled = busy || !pick;
      if (B.pass) B.pass.disabled = busy || over;
      B.hint.hidden = !shown; B.hint.disabled = busy || over;
      B.reveal.textContent = shown ? 'Hide the numbers' : 'Reveal the numbers';
      B.reveal.setAttribute('aria-pressed', shown ? 'true' : 'false');
      info.hidden = !shown;
      if (shown) {
        var s = C.xor(g, p), after = C.xor(g, p ^ pick);
        info.textContent = '';
        if (o.sum) {
          var t = el('div', 'mgc-sum');
          places(p).forEach(function (c) { t.appendChild(el('div', '', String(g[c - 1]).padStart(3) + '  ' + bin(g[c - 1], bits))); });
          if (!p) t.appendChild(el('div', '', 'no heads'));
          t.appendChild(el('div', 'mgc-total', 'XOR  ' + bin(s, bits) + '  = ' + s));
          info.appendChild(t);
        }
        var r = el('div', 'mgc-verdict');
        r.appendChild(el('b', '', 'XOR of the heads: ' + s + (o.sum ? '' : ' (' + bin(s, bits) + ')')));
        r.appendChild(el('span', '', s === 0 ? 'Zero. Whoever moves next loses to a careful opponent.' : 'Not zero. Whoever moves next can win.'));
        r.appendChild(el('span', '', num(C.legalCount(p, o.t)) + ' legal moves, ' + num(C.winning(p, g, L, o.t).length) + ' of them winning.'));
        if (pick && !bad) r.appendChild(el('span', 'mgc-after', 'After your flip: ' + after + (after === 0 ? ', a winning move.' : ', which hands the win to the page.')));
        info.appendChild(r);
      }
    }
    function pageMove(then) {
      busy = true; draw();
      timer = setTimeout(function () {
        busy = false;
        var w = C.winning(p, g, L, o.t), e = w.length ? w[Math.floor(rnd() * w.length)] : C.randomMove(p, o.t, rnd);
        p ^= e; last = e;
        if (!p) { over = true; message = 'The page flipped ' + coins(places(e)) + '. No heads are left, so you cannot move. The page wins.'; }
        else message = then + 'The page flipped ' + coins(places(e)) + '. Your turn.';
        draw();
      }, 550);
    }
    function act(a) {
      if (a === 'clear') pick = 0;
      if (a === 'reveal') shown = !shown;
      if (a === 'hint') {
        var w = C.winning(p, g, L, o.t).sort(function (x, y) { return C.pop(x) - C.pop(y); });
        if (w.length) pick = w[0]; else { pick = 0; message = 'There is no winning move here: the XOR is already zero.'; }
      }
      if (a === 'move') {
        var e = pick; pick = 0; p ^= e; last = e;
        if (!p) { over = true; message = 'You flipped ' + coins(places(e)) + '. No heads are left and the page cannot move. You win.'; }
        else { message = 'You flipped ' + coins(places(e)) + '. The page is thinking.'; pageMove('You flipped ' + coins(places(e)) + '. '); return; }
      }
      if (a === 'pass') { pick = 0; message = 'The page goes first.'; pageMove(''); return; }
      if (a === 'deal' || a === 'again') {
        clearTimeout(timer); busy = over = false; pick = last = 0;
        if (a === 'again') { p = o.start; message = o.hello; }
        else {
          do p = Math.floor(rnd() * 2 ** o.n); while (C.pop(p) < Math.min(3, o.n) || (C.xor(g, p) === 0) === shown);
          message = shown ? 'A new deal, and this one you can win. Your turn.' : 'A new deal. Your turn.';
        }
      }
      draw();
    }
    draw();
  }

  // ----------------------------------------------- the climb from 7 to 24
  var NAMES = {
    '7,2': 'Hamming’s [7,4,3] code. Perfect: every position is within one flip of exactly one losing position.',
    '8,3': 'The extended Hamming code, [8,4,4].',
    '15,2': 'The next Hamming code, [15,11,3]. Also perfect.',
    '16,3': 'The next extended Hamming code, [16,11,4].',
    '18,5': 'The extended quadratic residue code of length 18. Winning Ways calls this game Moebius.',
    '23,6': 'Golay’s [23,12,7] code. Perfect: every position is within three flips of exactly one losing position.',
    '24,7': 'The extended Golay code, [24,12,8]. This game is Mogul.'
  };
  function climb(box) {
    var ni = $('mgc-n'), ti = $('mgc-t'), bars = box.querySelector('.mgc-bars'), row = box.querySelector('.mgc-list'), name = box.querySelector('.mgc-name');
    var chips = box.querySelectorAll('[data-set]');
    function draw() {
      var n = +ni.value, t = +ti.value, c = C.census(n, t);
      $('mgc-n-out').textContent = n; $('mgc-t-out').textContent = t;
      chips.forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.set === n + ',' + t ? 'true' : 'false'); });
      $('mgc-m1').textContent = num(2 ** c.k);
      $('mgc-m1s').textContent = 'of ' + num(2 ** n) + ' positions';
      $('mgc-m2').textContent = c.d ? c.d + ' flips' : '–';
      $('mgc-m2s').textContent = c.d ? 'so it can repair ' + c.r + (c.r === 1 ? ' flip' : ' flips') : 'only one losing position';
      var cv = c.cover * 100;
      $('mgc-m3').textContent = c.d ? (cv === 100 ? '100%' : cv.toFixed(1) + '%') : '–';
      $('mgc-m3s').textContent = c.d ? 'of positions are within ' + c.r + (c.r === 1 ? ' flip' : ' flips') + ' of a losing one' : 'needs two losing positions';
      row.textContent = '';
      c.g.forEach(function (v) { row.appendChild(el('span', (v & (v - 1)) === 0 ? 'mgc-pow' : '', String(v))); });
      name.textContent = NAMES[n + ',' + t] || 'No famous name for this one that I know of.';
      bars.textContent = '';
      var max = Math.max.apply(null, c.hist);
      c.hist.forEach(function (v, w) {
        if (!v) return;
        var r = el('div', 'mgc-bar'); r.appendChild(el('span', '', w + (w === 1 ? ' head' : ' heads')));
        var tr = el('span', 'mgc-track'), f = el('span', 'mgc-fill'); f.style.width = Math.max(0.6, 100 * v / max) + '%'; tr.appendChild(f);
        r.appendChild(tr); r.appendChild(el('span', 'mgc-v', num(v))); bars.appendChild(r);
      });
    }
    ni.addEventListener('input', draw); ti.addEventListener('input', draw);
    chips.forEach(function (b) { b.addEventListener('click', function () { var s = b.dataset.set.split(','); ni.value = s[0]; ti.value = s[1]; draw(); }); });
    draw();
  }

  // -------------------------------------------------------- the picture
  function pictureFig(box) {
    var g = C.numbers(24, 7), cd = C.coder(g), T = C.repairTable(g, 3), px = C.picture(), W = C.W, H = C.H;
    var qi = $('mgc-q'), seed = 1, R, sel = 0, cvR = $('mgc-raw'), cvO = $('mgc-out');
    var row = box.querySelector('.mgc-block'), txt = $('mgc-btxt');
    var pickers = box.querySelectorAll('[data-flips]');
    function paint(cv, a, mark) {
      var S = 4; cv.width = W * S; cv.height = H * S;
      var x = cv.getContext('2d'), im = x.createImageData(W * S, H * S), d = im.data;
      for (var y = 0; y < H * S; y++) for (var i = 0; i < W * S; i++) {
        var v = a[(y >> 2) * W + (i >> 2)] * 17, o = 4 * (y * W * S + i); d[o] = d[o + 1] = d[o + 2] = v; d[o + 3] = 255;
      }
      x.putImageData(im, 0, 0);
      if (!mark) return;
      var runs = [];                    // a block can wrap from one row to the next
      for (var k = 0; k < 3; k++) {
        var q = 3 * sel + k, X = q % W, Y = Math.floor(q / W), l = runs[runs.length - 1];
        if (l && l.y === Y) l.n++; else runs.push({ x: X, y: Y, n: 1 });
      }
      for (var pass = 0; pass < 2; pass++) runs.forEach(function (u) {
        x.strokeStyle = pass ? '#b5e853' : '#000'; x.lineWidth = pass ? 3 : 9;
        x.strokeRect(u.x * S - 5, u.y * S - 5, u.n * S + 10, S + 10);
      });
    }
    // Next block with k flips. Prefer one with something in it that does not wrap around the edge.
    function find(k, from) {
      var any = -1;
      for (var i = 1; i <= R.err.length; i++) {
        var b = (from + i) % R.err.length;
        if (C.pop(R.err[b]) !== k) continue;
        if (C.pop(R.sent[b]) >= 8 && 3 * b % W < W - 2) return b;
        if (any < 0) any = b;
      }
      return any;
    }
    function block() {
      var e = R.err[sel], c = R.sent[sel] ^ e, s = C.xor(g, c), f = R.fix[sel], k = C.pop(e);
      row.textContent = '';
      for (var i = 0; i < 24; i++) {
        var h = c >>> i & 1, sp = el('span', 'mgc-coin' + (h ? ' mgc-h' : '') + (e >>> i & 1 ? ' mgc-err' : ''));
        sp.appendChild(el('span', 'mgc-face', h ? 'H' : 'T')); sp.appendChild(el('span', 'mgc-num', String(g[i]))); row.appendChild(sp);
      }
      row.setAttribute('aria-label', 'Received block. Heads at coins ' + (places(c).join(', ') || 'none') + '. Flipped by noise: ' + (places(e).join(', ') || 'none') + '.');
      var a = 'Block ' + num(sel + 1) + ' of ' + num(R.err.length) + '. The noise flipped ' + (k ? coins(places(e)) : 'nothing') + '. ';
      if (s === 0) a += 'The heads XOR to 0' + (k ? ', so the damage is invisible: the noise turned one losing position into another.' : ', so the block is accepted as it is.');
      else {
        a += 'The heads XOR to ' + s;
        if (f < 0) a += ', and no set of three or fewer coins has that XOR. The page knows this block is broken but not how to mend it.';
        else {
          var P = places(f); a += (P.length === 1 ? ', the number on ' : ' = ' + P.map(function (i) { return g[i - 1]; }).join(' ⊕ ') + ', the numbers on ') + coins(P) + '. No other set of three or fewer coins gives that. Flip ' + (P.length === 1 ? 'it' : 'them') + ' back';
          a += f === e ? ' and the block is repaired.' : ', says the rule, and here the rule is wrong: there were too many flips.';
          var tp = C.top(f);
          a += ' As a move in the game this would be ' + (c >>> tp & 1 ? 'legal: coin ' + (tp + 1) + ' shows heads.' : 'illegal: coin ' + (tp + 1) + ' shows tails.');
        }
      }
      txt.textContent = a;
      pickers.forEach(function (b) { b.setAttribute('aria-pressed', +b.dataset.flips === k ? 'true' : 'false'); });
      paint(cvR, R.raw, true); paint(cvO, R.out, true);
    }
    function run() {
      var q = +qi.value / 1000;
      $('mgc-q-out').textContent = (q * 100).toFixed(1) + '%';
      R = C.transmit(px, g, cd, T, q, seed);
      var s = R.stats, N = px.length;
      $('mgc-p1').textContent = (100 * s.rawWrong / N).toFixed(1) + '%'; $('mgc-p1s').textContent = num(s.rawWrong) + ' of ' + num(N) + ' pixels wrong';
      $('mgc-p2').textContent = (100 * s.outWrong / N).toFixed(1) + '%'; $('mgc-p2s').textContent = num(s.outWrong) + ' of ' + num(N) + ' pixels wrong';
      $('mgc-p3').textContent = num(s.flagged); $('mgc-p3s').textContent = 'of ' + num(s.blocks) + ' blocks flagged as beyond repair, and ' + num(s.silent) + ' repaired wrongly without a warning';
      pickers.forEach(function (b) { b.disabled = find(+b.dataset.flips, 0) < 0; });
      var b = find(3, 2060); if (b < 0) b = find(2, 2060); if (b < 0) b = find(1, 2060); sel = b < 0 ? 0 : b;
      block();
    }
    [cvR, cvO].forEach(function (cv) {
      cv.addEventListener('click', function (ev) {
        var r = cv.getBoundingClientRect(), x = Math.min(W - 1, Math.floor((ev.clientX - r.left) / r.width * W)), y = Math.min(H - 1, Math.floor((ev.clientY - r.top) / r.height * H));
        sel = Math.floor((y * W + x) / 3); block();
      });
    });
    pickers.forEach(function (b) { b.addEventListener('click', function () { var i = find(+b.dataset.flips, sel); if (i >= 0) { sel = i; block(); } }); });
    $('mgc-noise').addEventListener('click', function () { seed++; run(); });
    qi.addEventListener('input', run);
    paint($('mgc-sent'), px, false);
    run();
  }

  if ($('mgc-seven')) game($('mgc-seven'), { n: 7, t: 2, start: 0b1001011, seed: 7, sum: true, hello: 'You go first.' });
  if ($('mgc-climb')) climb($('mgc-climb'));
  if ($('mgc-mogul')) game($('mgc-mogul'), { n: 24, t: 7, start: 0b011010010001101110100110, seed: 24, shown: true, hello: 'You go first, and this one you can win.' });
  if ($('mgc-pic')) pictureFig($('mgc-pic'));
})();
