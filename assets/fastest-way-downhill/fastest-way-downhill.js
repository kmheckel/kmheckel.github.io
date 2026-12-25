/* Figures for "The fastest way downhill keeps overshooting". Needs the -core.js file first. */
(function () {
  'use strict';
  var C = window.DownhillCore;
  if (!C) return;
  var GREEN = '#b5e853', LONG = '#f08a4b', BLUE = '#6fb1f5', DIM = '#a3a3a3', GREY = '#8a8a8a', INK = '#eaeaea';
  var FONT = '12px Monaco, "Bitstream Vera Sans Mono", "Lucida Console", monospace';
  var still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ------------------------------------------------------------ utilities
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function sup(n) { return String(n).replace(/[-0-9]/g, function (c) { return c === '-' ? '⁻' : '⁰¹²³⁴⁵⁶⁷⁸⁹'[c]; }); }
  function num(v) {
    if (!isFinite(v)) return 'overflow';
    if (v === 0) return '0';
    var a = Math.abs(v);
    if (a >= 0.001 && a < 1e5) return a >= 100 ? Math.round(v).toLocaleString('en') : String(+v.toPrecision(3));
    var p = v.toExponential(1).split('e');
    return p[0] + ' × 10' + sup(+p[1]);
  }
  // text with powers of ten as real superscripts
  function write(e, text) {
    e.textContent = '';
    text.split(/([⁻⁰¹²³⁴⁵⁶⁷⁸⁹]+)/).forEach(function (t, i) {
      if (i % 2) e.appendChild(el('sup', null, t.replace(/./g, function (c) { return c === '⁻' ? '−' : '⁰¹²³⁴⁵⁶⁷⁸⁹'.indexOf(c); })));
      else if (t) e.appendChild(document.createTextNode(t));
    });
  }
  function button(row, text, fn, pressed) {
    var b = el('button', null, text);
    b.type = 'button';
    if (pressed != null) b.setAttribute('aria-pressed', String(pressed));
    b.addEventListener('click', fn);
    row.appendChild(b);
    return b;
  }
  function press(list, on) { list.forEach(function (b) { b.setAttribute('aria-pressed', String(b === on)); }); }
  var uid = 0;
  function slider(parent, text, min, max, step, value, fn) {
    var w = el('div', 'dh-slide'), lab = el('label'), out = el('output'), inp = el('input'), id = 'dh-in-' + (++uid);
    lab.htmlFor = id; lab.appendChild(el('span', null, text)); lab.appendChild(out);
    out.htmlFor = id;
    inp.type = 'range'; inp.id = id; inp.min = min; inp.max = max; inp.step = step; inp.value = value;
    inp.addEventListener('input', function () { fn(+inp.value); });
    w.appendChild(lab); w.appendChild(inp); parent.appendChild(w);
    return { input: inp, out: out };
  }
  function plot(parent, height, label, cls) {
    var w = el('div', 'dh-plot'), cv = el('canvas', cls);
    cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', label);
    cv.style.height = height + 'px';
    w.appendChild(cv); parent.appendChild(w);
    return cv;
  }
  function begin(cv) {
    var w = cv.clientWidth, h = cv.clientHeight, d = window.devicePixelRatio || 1;
    var W = Math.round(w * d), H = Math.round(h * d);
    if (cv.width !== W) cv.width = W;
    if (cv.height !== H) cv.height = H;
    var g = cv.getContext('2d');
    g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h);
    g.font = FONT; g.textBaseline = 'middle';
    return { g: g, w: w, h: h };
  }
  function line(g, xs, ys, color, width, dash) {
    g.save(); g.beginPath(); g.strokeStyle = color; g.lineWidth = width; g.setLineDash(dash || []); g.lineJoin = 'round';
    for (var i = 0; i < xs.length; i++) { if (i) g.lineTo(xs[i], ys[i]); else g.moveTo(xs[i], ys[i]); }
    g.stroke(); g.restore();
  }
  function log10(v) { return Math.log(Math.abs(v)) / Math.LN10; }
  // log axis: returns y(value) and draws powers of ten
  function logAxis(c, lo, hi, x0, x1, top, bottom) {
    var g = c.g, span = hi - lo, step = [1, 2, 4, 5, 10, 20, 40, 50].filter(function (s) { return span / s <= 6; })[0] || 50;
    function y(v) {
      var l = v === 0 ? lo : Math.max(lo, Math.min(hi, log10(v)));
      return bottom - (l - lo) / span * (bottom - top);
    }
    g.textAlign = 'right';
    for (var e = Math.ceil(lo / step) * step; e <= hi + 1e-9; e += step) {
      var yy = bottom - (e - lo) / span * (bottom - top);
      g.strokeStyle = '#262626'; g.lineWidth = 1; g.beginPath(); g.moveTo(x0, yy); g.lineTo(x1, yy); g.stroke();
      g.fillStyle = DIM; g.fillText(e === 0 ? '1' : '10' + sup(e), x0 - 7, yy);
    }
    return y;
  }
  function key(parent, items) {
    var k = el('div', 'dh-key');
    items.forEach(function (it) { var s = el('span'), i = el('i', it[0]); i.setAttribute('aria-hidden', 'true'); s.appendChild(i); s.appendChild(document.createTextNode(it[1])); k.appendChild(s); });
    parent.appendChild(k);
    return k;
  }
  function metric(parent, name) {
    var m = el('div', 'dh-num'), b = el('b'), s = el('span');
    m.appendChild(el('span', null, name)); m.appendChild(b); m.appendChild(s); parent.appendChild(m);
    return function (v, note) { write(b, v); write(s, note || ''); };
  }
  var redraws = [];
  var queued = false;
  function redrawAll() { if (!queued) { queued = true; requestAnimationFrame(function () { queued = false; redraws.forEach(function (f) { f(); }); }); } }
  window.addEventListener('resize', redrawAll);
  function mount(id, build) {
    var fig = document.getElementById(id);
    if (!fig) return;
    var box = el('div'); fig.insertBefore(box, fig.firstChild);
    build(box, fig);
  }

  // ------------------------------------------------- the deck, shared state
  var LAMS = C.curvatures(C.BEADS), LOW = LAMS[0], HIGH = LAMS[LAMS.length - 1], LIMIT = 2 / HIGH, X0 = C.pluck(C.BEADS);
  var S = { N: 64, guess: 1, order: 'Interleaved', seed: 1, steps: [], sel: 2 };
  var R = null, listeners = [];
  var ORDERS = ['Interleaved', 'Shortest first', 'Longest first', 'Shuffle', 'Reverse', 'All equal'];

  function sorted() { return C.chebyshev(S.N, LOW, HIGH * S.guess); }
  function deal(order) {
    var h = sorted();
    if (order === 'Interleaved') S.steps = C.interleave(S.N).map(function (i) { return h[i]; });
    else if (order === 'Shortest first') S.steps = h;
    else if (order === 'Longest first') S.steps = h.reverse();
    else if (order === 'Shuffle') S.steps = C.shuffle(h, S.seed);
    else if (order === 'Reverse') S.steps = S.steps.slice().reverse();
    else if (order === 'All equal') S.steps = h.map(function () { return 2 / (HIGH * S.guess + LOW); });
    S.order = order;
  }
  var refKey = null, ref = null;
  function solve() {
    var top = HIGH * S.guess, N = S.N;
    R = {
      f: C.descend(X0, S.steps), e: C.descendExact(X0, S.steps),
      flat: C.descend(X0, S.steps.map(function () { return 2 / (top + LOW); })).loss,
      mom: C.heavyBall(X0, N, LOW, top), amp: C.amplification(S.steps, LAMS)
    };
    var k = N + '/' + S.guess;
    if (k !== refKey) { ref = C.descendExact(X0, sorted()); refKey = k; }
    // the exact end points are whole numbers over the same power of two, so this comparison is exact
    R.same = ref.e === R.e.e && ref.x.every(function (v, i) { return v === R.e.x[i]; });
    listeners.forEach(function (f) { f(); });
  }
  var pending = false;
  function soon() { if (!pending) { pending = true; requestAnimationFrame(function () { pending = false; solve(); }); } }
  function choose(order) {
    if (order === 'Reverse' && S.order === 'All equal') return;
    if (order === 'Shuffle') S.seed = S.order === 'Shuffle' ? S.seed + 1 : 1;
    deal(order); solve();
  }
  function orderRow(box) {
    var row = el('div', 'dh-row'); row.appendChild(el('span', 'dh-lab', 'Order'));
    var bs = ORDERS.map(function (o) { return button(row, o, function () { choose(o); }, false); });
    box.appendChild(row);
    listeners.push(function () {
      bs.forEach(function (b, i) { b.setAttribute('aria-pressed', String(ORDERS[i] === S.order)); });
      bs[3].textContent = S.order === 'Shuffle' ? 'Shuffle again (seed ' + S.seed + ')' : 'Shuffle';
    });
  }

  // ================================================================ deck
  mount('dh-deck', function (box, fig) {
    orderRow(box);
    var row = el('div', 'dh-row'); row.appendChild(el('span', 'dh-lab', 'Steps'));
    var ns = [16, 32, 64, 128].map(function (n) {
      return button(row, String(n), function (ev) {
        stop(); S.N = n; press(ns, ev.currentTarget);
        deal(S.order === 'Reverse' || S.order === 'Your order' ? 'Interleaved' : S.order);
        S.sel = Math.min(S.sel, n); solve();
      }, n === S.N);
    });
    var guess = slider(row, 'Guess for the stiffest curvature L', 90, 130, 1, 100, function (v) {
      S.guess = v / 100;
      deal(S.order === 'Reverse' || S.order === 'Your order' ? 'Interleaved' : S.order); soon();
    });
    box.appendChild(row);

    box.appendChild(el('div', 'dh-ptitle', 'The deck: step sizes in playing order. The dashed line is the limit 2/L.'));
    var bars = plot(box, 130, 'Bar chart of the step sizes in order', 'dh-drag');
    box.appendChild(el('div', 'dh-ptitle', 'The loss after each step'));
    var chart = plot(box, 250, 'Loss after each step');
    key(box, [['', 'float64'], ['dh-k-exact', 'no rounding'], ['dh-k-const', 'equal steps 2/(L+m)'], ['dh-k-mom', 'momentum (heavy ball)']]);

    var two = el('div', 'dh-two'); box.appendChild(two);
    var left = el('div'), right = el('div'); two.appendChild(left); two.appendChild(right);
    var ctl = el('div', 'dh-row'); left.appendChild(ctl);
    var pos = slider(ctl, 'Selected step', 1, S.N, 1, 1, function (v) { stop(); S.sel = v; draw(); });
    var ctl2 = el('div', 'dh-row'); left.appendChild(ctl2);
    button(ctl2, '← Move earlier', function () { move(S.sel, S.sel - 1); });
    button(ctl2, 'Move later →', function () { move(S.sel, S.sel + 1); });
    var play = button(ctl2, '▶ Play', function () { if (timer) stop(); else start(); });
    var info = el('p', 'dh-say'); info.style.margin = '4px 0 0'; left.appendChild(info);
    var beadsTitle = el('div', 'dh-ptitle'); right.appendChild(beadsTitle);
    var beads = plot(right, 110, 'The string of beads after the selected step');

    var nums = el('div', 'dh-nums'); box.appendChild(nums);
    var mF = metric(nums, 'Final loss, float64'), mE = metric(nums, 'Final loss, no rounding'), mP = metric(nums, 'Highest loss on the way');
    var say = el('p', 'dh-say'); say.setAttribute('aria-live', 'polite'); box.appendChild(say);

    var X = null, timer = null, seen = true;
    function start() {
      if (S.sel >= S.N) S.sel = 1;
      play.textContent = '■ Stop';
      timer = setInterval(function () {
        if (!seen) return stop();
        if (S.sel >= S.N) return stop();
        S.sel++; draw();
      }, still ? 400 : Math.max(50, 6400 / S.N));
    }
    function stop() { if (timer) clearInterval(timer); timer = null; play.textContent = '▶ Play'; }
    if (window.IntersectionObserver) new IntersectionObserver(function (es) { seen = es[es.length - 1].isIntersecting; if (!seen) stop(); }).observe(fig);

    function move(from, to) {
      stop();
      if (to < 1 || to > S.N || to === from) return;
      var h = S.steps.splice(from - 1, 1)[0];
      S.steps = S.steps.slice(); S.steps.splice(to - 1, 0, h);
      S.sel = to; S.order = 'Your order'; soon();
    }
    function draw() {
      if (!R) return;
      var N = S.N, c = begin(bars), g = c.g, x0 = 48, x1 = c.w - 8, bw = (x1 - x0) / N;
      X = { x0: x0, bw: bw };
      var top = 8, bottom = c.h - 6, lo = Math.log(0.15), hi = Math.log(Math.max(60, S.steps.reduce(function (a, b) { return Math.max(a, b); }, 0) / LIMIT * 1.1));
      function yb(r) { return bottom - (Math.log(r) - lo) / (hi - lo) * (bottom - top); }
      for (var i = 0; i < N; i++) {
        var r = S.steps[i] / LIMIT, y = yb(r);
        g.fillStyle = r > 1 ? LONG : '#5f7d2a';
        g.fillRect(x0 + i * bw + 0.5, y, Math.max(1, bw - 1), bottom - y);
        if (i === S.sel - 1) { g.strokeStyle = '#fff'; g.lineWidth = 2; g.strokeRect(x0 + i * bw - 0.5, y - 1, Math.max(3, bw + 1), bottom - y + 1); }
      }
      g.textAlign = 'right'; g.fillStyle = DIM;
      [50, 10, 1].forEach(function (r) { g.fillText(r + '×', x0 - 7, yb(r)); });
      g.strokeStyle = '#fff'; g.lineWidth = 1; g.setLineDash([4, 3]); g.beginPath(); g.moveTo(x0, yb(1)); g.lineTo(x1, yb(1)); g.stroke(); g.setLineDash([]);

      // loss
      c = begin(chart); g = c.g;
      var all = R.f.loss.concat(R.e.loss, R.flat, R.mom).filter(function (v) { return v > 0 && isFinite(v); }).map(log10);
      var L0 = Math.floor(Math.min.apply(null, all)) - 0.3, L1 = Math.ceil(Math.max.apply(null, all)) + 0.3;
      var y2 = logAxis(c, L0, L1, x0, x1, 8, c.h - 24);
      var xs = R.f.loss.map(function (_, k) { return x0 + (k ? (k - 0.5) * bw : 0); });
      function ys(a) { return a.map(y2); }
      var sx = xs[S.sel];
      g.fillStyle = 'rgba(255,255,255,0.10)'; g.fillRect(sx - Math.max(1, bw / 2), 8, Math.max(2, bw), c.h - 32);
      line(g, xs, ys(R.flat), GREY, 1.5);
      line(g, xs, ys(R.mom), BLUE, 2.5, [2, 4]);
      line(g, xs, ys(R.f.loss), GREEN, 2.5);
      line(g, xs, ys(R.e.loss), '#fff', 1.5, [5, 4]);
      g.fillStyle = GREEN; g.beginPath(); g.arc(sx, y2(R.f.loss[S.sel]), 4.5, 0, 7); g.fill();
      g.fillStyle = DIM; g.textAlign = 'left'; g.fillText('start', x0, c.h - 9);
      g.textAlign = 'right'; g.fillText('step ' + N, x1, c.h - 9);

      // beads
      var b = R.f.path[S.sel], big = b.reduce(function (a, v) { return Math.max(a, Math.abs(v)); }, 0) || 1;
      beadsTitle.textContent = 'The beads after step ' + S.sel;
      c = begin(beads); g = c.g;
      var mid = (c.h - 18) / 2 + 2, px = b.map(function (_, k) { return 8 + (k + 1) * (c.w - 16) / (b.length + 1); }), py = b.map(function (v) { return mid - v / big * (mid - 8); });
      line(g, [8, c.w - 8], [mid, mid], '#3a3a3a', 1, [3, 3]);
      line(g, [8].concat(px, c.w - 8), [mid].concat(py, mid), GREEN, 1.5);
      g.fillStyle = GREEN; px.forEach(function (p, k) { g.beginPath(); g.arc(p, py[k], 3.5, 0, 7); g.fill(); });
      g.fillStyle = DIM; g.textAlign = 'left'; g.fillText('furthest from rest: ' + num(big), 4, c.h - 8);

      pos.input.max = N; pos.input.value = S.sel; pos.out.textContent = S.sel + ' of ' + N;
      write(info, 'This step is ' + num(S.steps[S.sel - 1] / LIMIT) + '× the limit. It takes the loss from ' + num(R.f.loss[S.sel - 1]) + ' to ' + num(R.f.loss[S.sel]) + '.');
    }
    function numbers() {
      var N = S.N, f = R.f.loss[N], e = R.e.loss[N], pk = R.f.loss.reduce(function (a, b) { return Math.max(a, b); }, 0);
      mF(num(f), 'after ' + N + ' steps'); mE(num(e), R.same ? 'same fraction as the sorted deck' : 'same steps, exact arithmetic'); mP(num(pk), 'float64; it started at 1');
      guess.out.textContent = Math.round(S.guess * 100) + '% of the true L';
      var over = S.steps.filter(function (h) { return h > LIMIT; }).length, msg;
      if (S.order === 'All equal') msg = 'Every step is the same size. The loss never jumps, and it is still at ' + num(f) + ' after ' + N + ' steps.';
      else if (S.guess < 1) msg = 'The guess for L is too low. The stiffest direction now lies outside the range this deck was built for, and the steps enlarge it instead of cancelling it. The loss ends at ' + num(f) + ' and rounding is not to blame.';
      else {
        msg = over + ' of the ' + N + ' steps are past the limit. ';
        if (Math.abs(f / e - 1) < 0.01) msg += 'In this order rounding does no visible harm: both arithmetics end at ' + num(e) + '.';
        else if (f > 1) msg += 'In this order rounding ruins everything: float64 ends at ' + num(f) + ', and the same steps without rounding end at ' + num(e) + '.';
        else msg += 'In this order rounding shows: float64 ends at ' + num(f) + ' instead of ' + num(e) + '.';
      }
      write(say, msg);
      bars.setAttribute('aria-label', 'Bar chart of ' + N + ' step sizes, order: ' + S.order + '. The largest is ' + num(Math.max.apply(null, S.steps) / LIMIT) + ' times the limit.');
      chart.setAttribute('aria-label', 'Loss after each step. ' + msg);
    }
    listeners.push(function () { draw(); numbers(); });
    redraws.push(draw);

    // drag a bar sideways
    var grab = null;
    function at(ev) { var r = bars.getBoundingClientRect(); return Math.max(1, Math.min(S.N, 1 + Math.floor((ev.clientX - r.left - X.x0) / X.bw))); }
    bars.addEventListener('pointerdown', function (ev) { stop(); grab = at(ev); S.sel = grab; try { bars.setPointerCapture(ev.pointerId); } catch (e) { /* synthetic events */ } draw(); });
    bars.addEventListener('pointermove', function (ev) { if (grab == null) return; var t = at(ev); if (t !== grab) { move(grab, t); grab = t; } });
    ['pointerup', 'pointercancel'].forEach(function (n) { bars.addEventListener(n, function () { grab = null; }); });
    chart.addEventListener('pointerdown', function (ev) { stop(); S.sel = at(ev); draw(); });
  });

  // ============================================================== ripple
  mount('dh-ripple', function (box) {
    var LO = 1, HI = 50, N = 6, sel = 0, roots = [];
    function even() { var a = []; for (var k = 0; k < N; k++) a.push(LO + (HI - LO) * (k + 0.5) / N); return a; }
    function cheb() { return C.chebyshev(N, LO, HI).map(function (h) { return 1 / h; }).reverse(); }
    function flat() { var a = []; for (var k = 0; k < N; k++) a.push((LO + HI) / 2); return a; }
    function p(l) { return roots.reduce(function (a, c) { return a * (1 - l / c); }, 1); }
    function best(n) { return 1 / Math.cosh(n * Math.acosh((HI + LO) / (HI - LO))); }
    var row = el('div', 'dh-row'); row.appendChild(el('span', 'dh-lab', 'Steps')); box.appendChild(row);
    var ns = [2, 4, 6, 8].map(function (n) { return button(row, String(n), function (ev) { N = n; press(ns, ev.currentTarget); roots = even(); sel = 0; press(ps, ps[0]); draw(); }, n === N); });
    var row2 = el('div', 'dh-row'); row2.appendChild(el('span', 'dh-lab', 'Cancel')); box.appendChild(row2);
    var ps = [['Evenly spaced', even], ['All the same', flat], ['Chebyshev', cheb]].map(function (q, i) {
      return button(row2, q[0], function (ev) { roots = q[1](); press(ps, ev.currentTarget); draw(); }, i === 0);
    });
    ps.push(button(row2, 'Opening bowl: 1 and 50', function (ev) { N = 2; press(ns, ns[0]); roots = [1, 50]; sel = 0; press(ps, ev.currentTarget); draw(); }, false));
    var cv = plot(box, 270, 'Multiplier for each curvature', 'dh-drag');
    var row3 = el('div', 'dh-row'); box.appendChild(row3);
    var which = slider(row3, 'Step', 1, N, 1, 1, function (v) { sel = v - 1; draw(); });
    var where = slider(row3, 'cancels curvature', LO, HI, 0.1, 1, function (v) { roots[sel] = v; press(ps, null); draw(); });
    var nums = el('div', 'dh-nums'); box.appendChild(nums);
    var mW = metric(nums, 'Worst multiplier'), mB = metric(nums, 'Best possible'), mC = metric(nums, 'Equal steps');
    var geo = null;
    function draw() {
      var worst = 0, xs = [], v = [], i, l;
      for (i = 0; i <= 980; i++) { l = LO + (HI - LO) * i / 980; worst = Math.max(worst, Math.abs(p(l))); }
      var c = begin(cv), g = c.g, x0 = 44, x1 = c.w - 14, top = 10, bot = c.h - 44, lim = Math.max(1.1, worst * 1.12);
      function X(q) { return x0 + q / HI * (x1 - x0); }
      function Y(q) { return (top + bot) / 2 - q / lim * (bot - top) / 2; }
      geo = { x0: x0, x1: x1 };
      g.fillStyle = 'rgba(181,232,83,0.10)'; g.fillRect(X(LO), Y(worst), X(HI) - X(LO), Y(-worst) - Y(worst));
      g.textAlign = 'right';
      (lim > 2 ? [Math.floor(lim), 0, -Math.floor(lim)] : [1, 0.5, 0, -0.5, -1]).forEach(function (q) {
        g.strokeStyle = q ? '#262626' : '#666'; g.lineWidth = 1; g.beginPath(); g.moveTo(x0, Y(q)); g.lineTo(x1, Y(q)); g.stroke();
        g.fillStyle = DIM; g.fillText(String(q).replace('-', '−'), x0 - 7, Y(q));
      });
      for (i = 0; i <= 500; i++) { l = HI * i / 500; xs.push(X(l)); v.push(Y(p(l))); }
      line(g, xs, v, GREEN, 2.5);
      g.textAlign = 'center'; g.fillStyle = DIM;
      [1, 10, 20, 30, 40, 50].forEach(function (q) { g.fillText(String(q), X(q), c.h - 8); });
      roots.forEach(function (r, k) {
        g.beginPath(); g.arc(X(r), bot + 14, 9, 0, 7); g.fillStyle = k === sel ? '#fff' : LONG; g.fill();
        g.fillStyle = '#0b0b0b'; g.fillText(String(k + 1), X(r), bot + 14.5);
      });
      which.input.max = N; which.input.value = sel + 1; which.out.textContent = (sel + 1) + ' of ' + N;
      where.input.value = roots[sel]; where.out.textContent = num(roots[sel]) + ' (' + num(25 / roots[sel]) + '× the limit)';
      mW(num(worst), 'over curvatures 1 to 50, after ' + N + ' steps'); mB(num(best(N)), 'Chebyshev spacing, ' + N + ' steps'); mC(num(Math.pow(49 / 51, N)), 'step 2/(L+m), repeated ' + N + ' times');
      cv.setAttribute('aria-label', 'Multiplier for each curvature from 1 to 50 after ' + N + ' steps. The worst is ' + num(worst) + '; the best possible is ' + num(best(N)) + '.');
    }
    var on = false;
    function val(ev) { var r = cv.getBoundingClientRect(); return (ev.clientX - r.left - geo.x0) / (geo.x1 - geo.x0) * HI; }
    cv.addEventListener('pointerdown', function (ev) {
      var q = val(ev), d = Infinity;
      roots.forEach(function (r, k) { var e = Math.abs(r - q); if (e < d || (e === d && k === sel)) { d = e; sel = k; } });
      on = true; try { cv.setPointerCapture(ev.pointerId); } catch (e) { /* synthetic events */ } draw();
    });
    cv.addEventListener('pointermove', function (ev) { if (!on) return; roots[sel] = Math.max(LO, Math.min(HI, val(ev))); press(ps, null); draw(); });
    ['pointerup', 'pointercancel'].forEach(function (n) { cv.addEventListener(n, function () { on = false; }); });
    roots = even(); redraws.push(draw); draw();
  });

  // =============================================================== noise
  mount('dh-noise', function (box) {
    orderRow(box);
    var cv = plot(box, 250, 'Bead size and later amplification at each step');
    key(box, [['', 'size of the beads after this step'], ['dh-k-amp', 'most the remaining steps can multiply an error']]);
    var nums = el('div', 'dh-nums'); box.appendChild(nums);
    var mW = metric(nums, 'Worst product'), mP = metric(nums, 'Predicted final error'), mA = metric(nums, 'Actual final error');
    function big(x) { return x.reduce(function (a, v) { return Math.max(a, Math.abs(v)); }, 0); }
    function draw() {
      if (!R) return;
      var N = S.N, size = R.f.path.slice(1).map(big), worst = 0, at = 0;
      size.forEach(function (s, k) { var q = s * R.amp[k]; if (q > worst) { worst = q; at = k; } });
      var c = begin(cv), g = c.g, x0 = 48, x1 = c.w - 8, bw = (x1 - x0) / N;
      var all = size.concat(R.amp).filter(function (v) { return v > 0; }).map(log10);
      var y = logAxis(c, Math.floor(Math.min.apply(null, all)) - 0.3, Math.ceil(Math.max.apply(null, all)) + 0.3, x0, x1, 8, c.h - 24);
      var xs = size.map(function (_, k) { return x0 + (k + 0.5) * bw; });
      g.fillStyle = 'rgba(255,255,255,0.14)'; g.fillRect(xs[at] - Math.max(1, bw / 2), 8, Math.max(2, bw), c.h - 32);
      line(g, xs, size.map(y), GREEN, 2.5); line(g, xs, R.amp.map(y), LONG, 2, [6, 3]);
      g.fillStyle = DIM; g.textAlign = 'left'; g.fillText('step 1', x0, c.h - 9); g.textAlign = 'right'; g.fillText('step ' + N, x1, c.h - 9);
      var err = R.f.path[N].reduce(function (a, v, i) { return Math.max(a, Math.abs(v - R.e.path[N][i])); }, 0);
      mW(num(worst), 'at step ' + (at + 1) + ', shaded'); mP(num(worst * Math.pow(2, -53)), 'worst product × 2⁻⁵³'); mA(num(err), 'furthest any bead is from its exact place');
      cv.setAttribute('aria-label', 'Order: ' + S.order + '. The worst product of bead size and later amplification is ' + num(worst) + ', at step ' + (at + 1) + '.');
    }
    listeners.push(draw); redraws.push(draw);
  });
  deal('Interleaved'); solve();

  // ============================================================== silver
  mount('dh-silver', function (box) {
    var k = 6, size = 1, d = 0.008;
    var row = el('div', 'dh-row'); row.appendChild(el('span', 'dh-lab', 'Steps')); box.appendChild(row);
    var ns = [3, 4, 5, 6, 7, 8, 9, 10].map(function (q) { return button(row, String(Math.pow(2, q) - 1), function (ev) { k = q; press(ns, ev.currentTarget); run(); }, q === k); });
    var row2 = el('div', 'dh-row'); box.appendChild(row2);
    var eq = slider(row2, 'Equal steps of', 0.5, 2.1, 0.01, 1, function (v) { size = v; run(); });
    var pick = slider(row2, 'Function: slope turns straight at d', -5, 0, 0.01, Math.log(d) / Math.LN10, function (v) { d = Math.pow(10, v); draw(); });
    box.appendChild(el('div', 'dh-ptitle', 'The silver schedule, in units of 1/L (log scale)'));
    var bars = plot(box, 90, 'The silver step sizes');
    var two = el('div', 'dh-two'); box.appendChild(two);
    var l = el('div'), r = el('div'); two.appendChild(l); two.appendChild(r);
    l.appendChild(el('div', 'dh-ptitle', 'Final loss on each function (d on a log scale)'));
    var cv = plot(l, 250, 'Final loss against d');
    key(l, [['', 'silver'], ['dh-k-const', 'equal steps'], ['dh-k-mom', 'proven ceiling for silver']]);
    r.appendChild(el('div', 'dh-ptitle', 'The function at the marker'));
    var sk = plot(r, 150, 'The chosen function');
    var info = el('p', 'dh-say'); info.style.margin = '6px 0 0'; r.appendChild(info);
    var nums = el('div', 'dh-nums'); box.appendChild(nums);
    var mS = metric(nums, 'Silver, worst loss'), mE = metric(nums, 'Equal steps, worst loss'), mT = metric(nums, 'Total length of steps');
    var hs, he, ds, vs, ve;
    function run() {
      var n = Math.pow(2, k) - 1; hs = C.silver(n); he = hs.map(function () { return size; }); ds = []; vs = []; ve = [];
      for (var i = 0; i <= 600; i++) { var q = Math.pow(10, -5 + 5 * i / 600); ds.push(q); vs.push(C.huberLoss(hs, q)); ve.push(C.huberLoss(he, q)); }
      draw();
    }
    function top(a) { var m = 0; a.forEach(function (v, i) { if (v > a[m]) m = i; }); return m; }
    function draw() {
      var n = hs.length, c = begin(bars), g = c.g, bw = (c.w - 8) / n, hi = Math.log(hs[(n - 1) / 2]), i;
      g.fillStyle = LONG;
      for (i = 0; i < n; i++) {
        var hh = Math.log(hs[i]) / hi * (c.h - 8);
        g.fillStyle = hs[i] > 2.001 ? LONG : '#5f7d2a';
        g.fillRect(4 + i * bw, c.h - hh, Math.max(1, bw - (bw > 3 ? 1 : 0)), hh);
      }
      bars.setAttribute('aria-label', n + ' silver steps. The longest is ' + num(Math.max.apply(null, hs)) + ' over L.');
      c = begin(cv); g = c.g;
      var x0 = 50, x1 = c.w - 8, ceil = C.silverCeiling(k), a = top(vs), b = top(ve);
      var hiY = Math.ceil(log10(Math.max(vs[a], ve[b], ceil)) * 2) / 2 + 0.15;
      var y = logAxis(c, hiY - 3, hiY, x0, x1, 8, c.h - 26);
      function x(q) { return x0 + (log10(q) + 5) / 5 * (x1 - x0); }
      g.fillStyle = 'rgba(255,255,255,0.16)'; g.fillRect(x(d) - 1.5, 8, 3, c.h - 34);
      line(g, [x0, x1], [y(ceil), y(ceil)], BLUE, 2.5, [2, 4]);
      g.save(); g.beginPath(); g.rect(x0, 0, x1 - x0, c.h - 27.5); g.clip();
      line(g, ds.map(x), ve.map(y), GREY, 1.8); line(g, ds.map(x), vs.map(y), GREEN, 2.2);
      g.restore();
      g.fillStyle = GREEN; g.beginPath(); g.arc(x(ds[a]), y(vs[a]), 5, 0, 7); g.fill();
      g.fillStyle = '#ccc'; g.beginPath(); g.arc(x(ds[b]), y(ve[b]), 5, 0, 7); g.fill();
      g.fillStyle = DIM; g.textAlign = 'center';
      [-5, -4, -3, -2, -1, 0].forEach(function (e) { g.textAlign = e === 0 ? 'right' : e === -5 ? 'left' : 'center'; g.fillText(e ? '10' + sup(e) : '1', x(Math.pow(10, e)), c.h - 9); });
      // sketch
      c = begin(sk); g = c.g;
      function f(q) { q = Math.abs(q); return q <= d ? q * q / 2 : d * q - d * d / 2; }
      function end(h) { var q = 1; h.forEach(function (s) { q -= s * Math.max(-d, Math.min(d, q)); }); return q; }
      var es = end(hs), ee = end(he), span = Math.min(3, Math.max(1.12, Math.abs(es) * 1.1, Math.abs(ee) * 1.1)), fx = [], fy = [];
      function sx(q) { return 8 + (q + span) / (2 * span) * (c.w - 16); }
      function sy(q) { return c.h - 26 - q / f(span) * (c.h - 40); }
      for (i = 0; i <= 200; i++) { var q = -span + 2 * span * i / 200; fx.push(sx(q)); fy.push(sy(f(q))); }
      line(g, fx, fy, '#777', 1.5);
      [[1, '#fff', 'start'], [ee, '#ccc', ''], [es, GREEN, '']].forEach(function (z) {
        if (Math.abs(z[0]) > span) return;
        g.beginPath(); g.arc(sx(z[0]), sy(f(z[0])), 5, 0, 7);
        if (z[2]) { g.strokeStyle = z[1]; g.lineWidth = 1.5; g.stroke(); g.fillStyle = INK; g.textAlign = 'right'; g.fillText(z[2], sx(z[0]) - 9, sy(f(z[0])) - 6); } else { g.fillStyle = z[1]; g.fill(); }
      });
      g.fillStyle = DIM; g.textAlign = 'center'; g.fillText('minimum', sx(0), c.h - 8);
      write(info, 'd = ' + num(d) + '. Silver ends at loss ' + num(C.huberLoss(hs, d)) + ', equal steps at ' + num(C.huberLoss(he, d)) + '.');
      eq.out.textContent = size.toFixed(2) + ' / L'; pick.out.textContent = num(d);
      mS(num(vs[a]), 'proven ceiling ' + num(ceil)); mE(num(ve[b]), 'over this family of functions'); mT(num(hs.reduce(function (s, v) { return s + v; }, 0)) + ' vs ' + num(n * size), 'silver vs equal, in units of 1/L');
      cv.setAttribute('aria-label', 'Worst final loss after ' + n + ' steps: silver ' + num(vs[a]) + ', equal steps ' + num(ve[b]) + ', proven ceiling for silver ' + num(ceil) + '.');
    }
    redraws.push(draw); run();
  });
})();
