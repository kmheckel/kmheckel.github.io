/* Figures for "A sleeping brain is cheap to run". The brain itself runs in sleeping-brain-worker.js. */
(function () {
  'use strict';
  var root = document.getElementById('sb-brain');
  if (!root) return;
  var INK = '#eaeaea', DIM = '#a3a3a3', GREEN = '#b5e853', ORANGE = '#ffa94d', BLUE = '#8fc2ff';
  var FONT = 'px Monaco, "Bitstream Vera Sans Mono", "Lucida Console", Terminal, monospace';
  var BASE = root.dataset.base, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  function $(id) { return document.getElementById(id); }
  function fmt(x) { return Math.round(x).toLocaleString('en-US'); }
  function group(box, items, get, set) {
    var bs = items.map(function (it) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'sb-btn' + (it.live ? ' sb-live' : ''); b.textContent = it.label;
      b.addEventListener('click', function () { set(it.value); show(); }); box.appendChild(b); return b;
    });
    function show() { bs.forEach(function (b, i) { b.setAttribute('aria-pressed', String(items[i].value === get())); }); }
    show(); return show;
  }
  function onResize(node, fn) { var w = 0; new ResizeObserver(function () { if (node.clientWidth !== w) { w = node.clientWidth; fn(); } }).observe(node); }
  function fit(cv) {
    var d = Math.min(3, window.devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight, c = cv.getContext('2d');
    cv.width = Math.round(w * d); cv.height = Math.round(h * d); c.setTransform(d, 0, 0, d, 0, 0); return { c: c, w: w, h: h, d: d };
  }

  /* ------------------------------------------------------------------ the brain */
  var TITLE = { sensory: 'sensory', optic: 'optic lobes', visual_projection: 'visual projection', visual_centrifugal: 'visual centrifugal',
    central: 'central brain', ascending: 'ascending', endocrine: 'endocrine', descending: 'descending', motor: 'motor' };
  var worker = null, head = null, full = false, ready = false, want = { stim: 'sugar', bg: 0, shuffled: false, lazy: true, seed: 1 };
  var playing = !calm, seen = false, busy = false, stopped = false, racing = false, look = null, count = null, speed = 20, series = [], cost = [], names = null, box = null;
  var cv = $('sb-cv'), base = null;
  var N = 139255;

  function start(url, isFull) {
    if (!worker) {
      try { worker = new Worker(BASE + 'sleeping-brain-worker.js'); } catch (e) { return say('This browser cannot start a background worker, so the figure cannot run.'); }
      worker.onmessage = hear; worker.onerror = function () { say('The simulation could not start in this browser.'); };
    }
    worker.postMessage({ cmd: 'load', url: url, full: isFull });
  }
  function say(t) { $('sb-loadsay').textContent = t; }

  function hear(e) {
    var m = e.data;
    if (m.type === 'progress') {
      if (!loading) return;
      var size = 5081464; $('sb-prog').value = Math.min(100, 100 * m.got / size);
      if (m.unpack) { $('sb-prog').value = 100; say('Unpacking 2.7 million connections…'); } else say('Downloading: ' + (m.got / 1e6).toFixed(1) + ' of 5.1 MB');
    } else if (m.type === 'ready') {
      head = m.head; full = m.full; ready = true; busy = false; names = null;
      if (full) {
        loading = false; $('sb-prog').hidden = true; $('sb-loadbtn').hidden = true;
        say('The whole brain is running on your machine: 139,255 neurons and 2,700,513 connections. All controls are live.');
        playing = playing || !calm; if (waiting) { waiting = false; go(); }
      }
      enable(); layout(); reset(true);
    } else if (m.type === 'frame') {
      busy = false; look = m.look; count = m.c;
      if (m.steps) { cost.push([m.ms, m.steps]); if (cost.length > 40) cost.shift(); }
      if (!series.length || count.t > series[series.length - 1][0]) series.push([count.t, count.awake]); if (series.length > 4000) series = series.filter(function (_, i) { return i % 2; });
      if (!full && count.t >= 10000) stopped = true;
      draw(); panel();
    } else if (m.type === 'lap') lap(m);
    else if (m.type === 'raced' || m.type === 'stopped') raceOver(m.type);
    else if (m.type === 'error') {
      busy = false; if (racing) raceOver('error', m.text);
      else { say(m.text + (loading ? ' Press the button to try again.' : '')); $('sb-loadbtn').disabled = false; $('sb-prog').hidden = true; loading = false; }
    }
  }

  function reset(first) {
    series = []; cost = []; stopped = false; busy = true;
    worker.postMessage({ cmd: 'reset', stim: want.stim, bg: want.bg, shuffled: want.shuffled, lazy: want.lazy, seed: want.seed, lead: first ? 1500 : 0 });
  }
  function tune(o) { if (!ready || !full) return; o.cmd = 'tune'; o.stim = want.stim; o.bg = want.bg; o.lazy = want.lazy; worker.postMessage(o); cost = []; }

  function tick() {
    requestAnimationFrame(tick);
    if (!ready || !playing || !seen || busy || stopped || racing || document.hidden) return;
    var steps;
    if (speed === 0) { var ms = 0, s = 0; cost.slice(-5).forEach(function (c) { ms += c[0]; s += c[1]; }); steps = s ? Math.max(5, Math.min(400, Math.round(25 * s / Math.max(ms, 0.1)))) : 20; }
    else steps = Math.max(1, Math.round(10000 / 60 / speed));
    if (!full) steps = Math.min(steps, 10000 - count.t);
    busy = true; worker.postMessage({ cmd: 'run', steps: steps });
  }

  /* blocks: big classes stacked, small ones side by side at a larger scale */
  function layout() {
    var d = Math.min(3, window.devicePixelRatio || 1), W = cv.clientWidth, cell = Math.max(1, Math.round(1.2 * d)) / d, cols = Math.floor(W / cell), y = 0, L = 20;
    var ends = head.starts.slice(1).concat(N), rows = [];
    box = head.classes.map(function (name, i) { return { name: name, a: head.starts[i], n: ends[i] - head.starts[i] }; });
    box.filter(function (b) { return b.n > 5000; }).forEach(function (b) { b.x = 0; b.y = y + L; b.cell = cell; b.cols = cols; b.rows = Math.ceil(b.n / cols); y = b.y + b.rows * cell + 4; rows.push(b); });
    var small = box.filter(function (b) { return b.n <= 5000; }).sort(function (a, b) { return b.n - a.n; }), big = Math.round(2.6 * d) / d, narrow = W < 460;
    /* small classes: descending and ascending wide, the others as narrow columns; two shelves on a phone */
    var shelves = narrow ? [['ascending', 'descending'], ['visual_centrifugal', 'motor', 'endocrine']] : [['ascending', 'descending', 'visual_centrifugal', 'motor', 'endocrine']];
    shelves.forEach(function (names) {
      var S = names.map(function (k) { return small.find(function (b) { return b.name === k; }); }), gap = 14;
      var room = W - gap * (S.length - 1), tot = S.reduce(function (a, b) { return a + b.n; }, 0), left = room, flex = 0;
      S.forEach(function (b) { var min = b.name === 'visual_centrifugal' && !narrow ? 152 : 84; b.min = min; b.w = Math.max(min, room * b.n / tot); if (b.w === min) left -= min; else flex += b.n; });
      if (narrow && S.length === 3) S.forEach(function (b, i) { b.w = [room - 160, 72, 88][i]; }); else S.forEach(function (b) { if (b.w > b.min) b.w = left * b.n / flex; });
      var x = 0, tall = 0;
      S.forEach(function (b) { b.x = x; b.y = y + L; b.cell = big; b.cols = Math.max(1, Math.floor(b.w / big)); b.rows = Math.ceil(b.n / b.cols); x += b.w + gap; tall = Math.max(tall, b.rows * big); });
      y += L + tall + 4;
    });
    cv.style.height = Math.ceil(y) + 'px'; base = fit(cv); if (look) draw();
  }
  function draw() {
    if (!base || !look) return;
    var c = base.c; c.clearRect(0, 0, base.w, base.h); c.font = '13' + FONT; c.textBaseline = 'alphabetic';
    var hot = [], awake = [];
    box.forEach(function (b) {
      c.fillStyle = DIM; c.fillText(TITLE[b.name] + (b.n > 5000 ? '  ' + fmt(b.n) : ''), b.x, b.y - 6, b.n > 5000 ? base.w : b.w);
      var fullRows = Math.floor(b.n / b.cols); c.fillStyle = '#1b1b1b';
      c.fillRect(b.x, b.y, b.cols * b.cell, fullRows * b.cell); c.fillRect(b.x, b.y + fullRows * b.cell, (b.n % b.cols) * b.cell, b.cell);
      var i, v, heard = [], done = [];
      for (i = 0; i < b.n; i++) { v = look[b.a + i]; if (!v) continue; if (v & 8) awake.push(b, i); v &= 7; if (v === 1) heard.push(i); else { if (v === 4) hot.push(b, i); done.push(i); } }
      put(b, heard, '#4f6d24', 1); put(b, done, GREEN, 1.6);
    });
    function put(b, list, col, k) { c.fillStyle = col; var s = Math.max(b.cell, k * base.d > 1 ? k : 1), o = (s - b.cell) / 2; for (var j = 0; j < list.length; j++) { var i = list[j]; c.fillRect(b.x + (i % b.cols) * b.cell - o, b.y + Math.floor(i / b.cols) * b.cell - o, s, s); } }
    var j, b, i, r = awake.length > 4000 ? 2 : 3;
    c.fillStyle = ORANGE; for (j = 0; j < awake.length; j += 2) { b = awake[j]; i = awake[j + 1]; c.fillRect(b.x + (i % b.cols + 0.5) * b.cell - r / 2, b.y + (Math.floor(i / b.cols) + 0.5) * b.cell - r / 2, r, r); }
    c.fillStyle = '#fff'; r = hot.length > 4000 ? 2 : 4; c.beginPath();
    for (j = 0; j < hot.length; j += 2) { b = hot[j]; i = hot[j + 1]; var X = b.x + (i % b.cols + 0.5) * b.cell, Y = b.y + (Math.floor(i / b.cols) + 0.5) * b.cell; c.moveTo(X + r / 2, Y); c.arc(X, Y, r / 2, 0, 7); }
    c.fill();
  }

  function panel() {
    $('sb-awake').textContent = fmt(count.awake); $('sb-pct').textContent = (100 * count.awake / N).toFixed(2) + '% of 139,255';
    $('sb-fired').textContent = fmt(count.fired); $('sb-heard').textContent = fmt(count.heard);
    $('sb-clock').textContent = 'fly time ' + (count.t / 10000).toFixed(3) + ' s' + (stopped ? ' (end of the extract)' : '');
    var ms = 0, s = 0; cost.forEach(function (c) { ms += c[0]; s += c[1]; });
    var t = want.lazy ? 'Neuron updates so far: ' + fmt(count.skipU) + '. Stepping everyone: ' + fmt(count.skipT * N / 1e6) + ' million.' : 'Now every neuron is updated on every step, asleep or not.';
    if (s >= 50 && full) { var per = ms * 10000 / s; t += ' Computing one fly second takes this machine about ' + (per < 1000 ? fmt(Math.max(1, per)) + ' ms.' : (per / 1000).toFixed(1) + ' s.'); }
    $('sb-work').textContent = t;
    $('sb-play').textContent = playing && !stopped ? 'Pause' : 'Play'; $('sb-play').disabled = stopped;
    if (stopped) say('The extract ends here. Load the whole brain to go on, or to change the input.');
    var g = fit($('sb-spark')), c = g.c, T = Math.max(1000, count.t), from = T > 20000 ? T - 20000 : 0, top = 10, i;
    var S = series.filter(function (p) { return p[0] >= from; }); S.forEach(function (p) { top = Math.max(top, p[1]); });
    c.font = '12' + FONT; c.strokeStyle = '#333'; c.beginPath(); c.moveTo(0, g.h - 0.5); c.lineTo(g.w, g.h - 0.5); c.stroke();
    c.strokeStyle = ORANGE; c.lineWidth = 1.5; c.beginPath();
    S.forEach(function (p, i) { var x = (p[0] - from) / (T - from) * g.w, y = g.h - 1 - p[1] / top * (g.h - 18); if (i) c.lineTo(x, y); else c.moveTo(x, y); }); c.stroke();
    c.fillStyle = DIM; c.fillText('awake, peak ' + fmt(top), 0, 11);
  }

  function enable() {
    root.querySelectorAll('.sb-live').forEach(function (b) { b.disabled = !full; });
  }
  var loading = false, waiting = false;
  function load() {
    if (full || loading) return; loading = true; $('sb-loadbtn').disabled = true; $('sb-prog').hidden = false; $('sb-prog').value = 0; say('Downloading…');
    ready = false; start('fly.bin', true);
  }
  $('sb-loadbtn').addEventListener('click', load);
  $('sb-play').addEventListener('click', function () { playing = !playing; if (count) panel(); });
  $('sb-again').addEventListener('click', function () { if (!ready) return; playing = true; reset(false); if (!full) say('Now playing: the first second after sugar, from a 0.2 MB extract.'); });
  $('sb-seed').addEventListener('click', function () { want.seed++; reset(false); });
  group($('sb-speed'), [{ label: '1/50', value: 50 }, { label: '1/20', value: 20 }, { label: '1/5', value: 5 }, { label: 'flat out', value: 0 }], function () { return speed; }, function (v) { speed = v; });
  group($('sb-stim'), [{ label: 'sugar', value: 'sugar', live: 1 }, { label: 'bitter', value: 'bitter', live: 1 }, { label: 'something looming', value: 'looming', live: 1 }, { label: 'nothing', value: '', live: 1 }],
    function () { return want.stim; }, function (v) { want.stim = v; tune({ input: true }); });
  group($('sb-noise'), [{ label: 'none', value: 0, live: 1 }, { label: '0.1 Hz', value: 0.1, live: 1 }, { label: '1 Hz', value: 1, live: 1 }, { label: '5 Hz', value: 5, live: 1 }],
    function () { return want.bg; }, function (v) { want.bg = v; tune({ noise: true }); });
  group($('sb-wire'), [{ label: 'real fly', value: false, live: 1 }, { label: 'shuffled', value: true, live: 1 }],
    function () { return want.shuffled; }, function (v) { want.shuffled = v; if (full) reset(false); });
  group($('sb-engine'), [{ label: 'only the awake', value: true, live: 1 }, { label: 'everyone', value: false, live: 1 }],
    function () { return want.lazy; }, function (v) { want.lazy = v; tune({}); });
  enable();

  cv.addEventListener('pointerdown', function (e) {
    if (!head || !look) return;
    var r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, best = null, D = 200;
    box.forEach(function (b) {
      var cx = Math.floor((x - b.x) / b.cell), cy = Math.floor((y - b.y) / b.cell), R = Math.ceil(6 / b.cell);
      for (var i = cx - R; i <= cx + R; i++) for (var j = cy - R; j <= cy + R; j++) {
        var k = j * b.cols + i; if (i < 0 || j < 0 || i >= b.cols || k >= b.n) continue;
        var v = look[b.a + k], d = Math.hypot(i - cx, j - cy) * b.cell - ((v & 8) || (v & 7) === 4 ? 6 : v ? 2 : 0); if (d < D) { D = d; best = b.a + k; }
      }
    });
    if (best === null) return;
    if (!names) { names = new Int32Array(N); var p = 0; head.runLen.forEach(function (n, i) { names.fill(head.runName[i], p, p + n); p += n; }); }
    var t = head.names[names[best]].split('|'), v = look[best], b = box.find(function (b) { return best >= b.a && best < b.a + b.n; });
    $('sb-who').textContent = 'Cell type ' + t[0] + ', ' + TITLE[b.name] + (t[1] ? ', ' + t[1] + ' side' : '') + ': ' + (v & 8 ? 'awake' : 'asleep') + ', ' + ((v & 7) >= 2 ? 'has fired' : v & 7 ? 'has heard something, never fired' : 'has heard nothing') + '.';
  });
  onResize(cv, function () { if (head) { layout(); } });
  new IntersectionObserver(function (es) { seen = es[es.length - 1].isIntersecting; if (seen && !worker) start('taste.bin', false); }, { rootMargin: '200px' }).observe(root);
  requestAnimationFrame(tick);

  /* ------------------------------------------------------------------ one neuron */
  (function () {
    var pl = $('sb-pl'), tr = $('sb-tr'), s0 = 30, u0 = 1.5, X0 = -15, X1 = 60, Y0 = -5, Y1 = 9, gap = $('sb-gap'), g, P = { l: 36, r: 8, t: 12, b: 40 };
    var em = Math.exp(-0.1 / 20), es = Math.exp(-0.1 / 5), C = (em - es) / 3;
    function at(t) { var A = Math.exp(-t / 20), B = Math.exp(-t / 5); return [A * u0 + (A - B) / 3 * s0, B * s0]; }
    /* highest voltage still to come, in closed form: with x = exp(-t/20), u(x) = (u + s/3) x - (s/3) x^4 */
    function peak(u, s) { var q = 3 * u + s; if (s <= u || q <= 0) return u; var x = Math.cbrt(q / (4 * s)); return x >= 1 ? u : q / 4 * x; }
    function edge(u) { var a = 7, b = 400; for (var k = 0; k < 50; k++) { var m = (a + b) / 2; if (peak(u, m) > 7) b = m; else a = m; } return b; }
    function x(s) { return P.l + (s - X0) / (X1 - X0) * (g.w - P.l - P.r); }
    function y(u) { return g.h - P.b - (u - Y0) / (Y1 - Y0) * (g.h - P.t - P.b); }
    function plane() {
      g = fit(pl); var c = g.c, u, i, line = []; c.save(); c.beginPath(); c.rect(x(X0), 0, x(X1) - x(X0), y(Y0)); c.clip();
      c.fillStyle = '#182307'; c.fillRect(x(X0), y(7), x(7) - x(X0), y(Y0) - y(7));
      for (u = Y0; u <= 7.001; u += 0.25) line.push([edge(Math.min(u, 6.9999)), u]);
      c.fillStyle = '#2b1f10'; c.beginPath(); c.moveTo(x(7), y(Y0)); line.forEach(function (p) { c.lineTo(x(p[0]), y(p[1])); }); c.lineTo(x(7), y(7)); c.closePath(); c.fill();
      c.fillStyle = '#3d1c1c'; c.beginPath(); c.moveTo(x(X1), y(Y0)); line.forEach(function (p) { c.lineTo(x(p[0]), y(p[1])); }); c.lineTo(x(X1), y(7)); c.closePath(); c.fill();
      c.strokeStyle = '#ff8f7a'; c.lineWidth = 2; c.beginPath(); line.forEach(function (p, i) { if (i) c.lineTo(x(p[0]), y(p[1])); else c.moveTo(x(p[0]), y(p[1])); }); c.stroke();
      c.strokeStyle = GREEN; c.setLineDash([5, 4]); c.lineWidth = 1.5; c.beginPath(); c.moveTo(x(7), y(Y0)); c.lineTo(x(7), y(7)); c.stroke(); c.setLineDash([]);
      c.strokeStyle = INK; c.lineWidth = 1; c.beginPath(); c.moveTo(x(X0), y(7)); c.lineTo(x(X1), y(7)); c.stroke();
      c.strokeStyle = '#444'; c.beginPath(); c.moveTo(x(X0), y(0)); c.lineTo(x(X1), y(0)); c.moveTo(x(0), y(Y0)); c.lineTo(x(0), y(7)); c.stroke(); c.restore();
      c.font = '12' + FONT; c.fillStyle = INK; c.fillText('threshold: fires above this', x(X0) + 4, y(7) - 6);
      c.fillStyle = GREEN; c.fillText('ASLEEP', x(X0) + 4, y(-4.4)); c.fillStyle = ORANGE; c.fillText('AWAKE', x(9), y(-4.4)); c.fillStyle = '#ff8f7a'; var wf = 'WILL FIRE'; c.fillText(wf, x(X1) - c.measureText(wf).width - 4, y(5.9));
      c.fillStyle = DIM; [0, 20, 40, 60].forEach(function (v) { c.fillText(v, x(v) - (v === 60 ? 14 : 4), g.h - P.b + 15); }); [-5, 0, 5].forEach(function (v) { c.textAlign = 'right'; c.fillText(v, P.l - 6, y(v) + 4); c.textAlign = 'left'; });
      c.fillText('synaptic drive (mV)', x(X0), g.h - 6); c.save(); c.translate(11, y(-3.6)); c.rotate(-Math.PI / 2); c.fillText('voltage (mV)', 0, 0); c.restore();
      c.strokeStyle = '#fff'; c.lineWidth = 2; c.beginPath(); var q = [u0, s0], fired = false;
      for (i = 0; i < 1500; i++) { q = at(i * 0.1); if (i) c.lineTo(x(q[1]), y(q[0])); else c.moveTo(x(q[1]), y(q[0])); if (q[0] > 7) { fired = true; break; } } c.stroke();
      c.fillStyle = '#fff'; c.beginPath(); c.arc(x(s0), y(u0), 6, 0, 7); c.fill(); if (fired) { c.beginPath(); c.arc(x(q[1]), y(7), 4, 0, 7); c.fill(); }
    }
    function trace() {
      var h = fit(tr), c = h.c, i, q, top = Math.max(12, s0 + 2), bot = Math.min(-2, s0 - 2, u0 - 1), L = 30, wake = 0, fire = 0, T = +gap.value;
      function X(t) { return L + t / 60 * (h.w - L - 6); } function Y(v) { return h.h - 22 - (v - bot) / (top - bot) * (h.h - 32); }
      c.font = '12' + FONT; c.strokeStyle = '#333'; c.lineWidth = 1; c.beginPath(); c.moveTo(L, Y(0)); c.lineTo(h.w, Y(0)); c.stroke();
      c.strokeStyle = INK; c.setLineDash([3, 4]); c.beginPath(); c.moveTo(L, Y(7)); c.lineTo(h.w, Y(7)); c.stroke(); c.setLineDash([]);
      if (s0 > 7) { for (i = 1; i < 2000; i++) { q = at(i * 0.1); if (q[0] > 7) { fire = i; wake = i; break; } if (q[1] <= 7) { wake = i; break; } } c.fillStyle = 'rgba(255,169,77,.22)'; c.fillRect(X(0), 6, X(Math.min(60, wake / 10)) - X(0), h.h - 28); }
      var stop = fire ? fire : 600;
      [[1, BLUE, [6, 3]], [0, '#fff', []]].forEach(function (k) { c.strokeStyle = k[1]; c.setLineDash(k[2]); c.lineWidth = 2; c.beginPath(); for (i = 0; i <= stop; i += 2) { q = at(i * 0.1); if (i) c.lineTo(X(i / 10), Y(q[k[0]])); else c.moveTo(X(0), Y(q[k[0]])); } c.stroke(); }); c.setLineDash([]);
      c.fillStyle = DIM; c.textAlign = 'right'; c.fillText('7', L - 5, Y(7) + 4); c.fillText('0', L - 5, Y(0) + 4); c.fillText('60 ms', h.w - 2, h.h - 5); c.textAlign = 'left'; c.fillText('now', L, h.h - 5);
      c.fillStyle = BLUE; c.fillText('drive (dashed)', L + (h.w - L) * 0.48, 18); c.fillStyle = '#fff'; c.fillText('voltage', L + (h.w - L) * 0.48, 34);
      if (!fire) { c.strokeStyle = DIM; c.lineWidth = 1; c.beginPath(); c.moveTo(X(T), 40); c.lineTo(X(T), h.h - 22); c.stroke(); }
      var pk = peak(u0, s0), say;
      if (s0 <= 7) say = 'Asleep. The drive is ' + s0.toFixed(1) + ' mV and the voltage ' + u0.toFixed(1) + ' mV, both at or below 7. The voltage can climb no higher than ' + pk.toFixed(2) + ' mV, so it needs no steps at all.';
      else if (fire) say = 'Awake, and it will fire after ' + (fire / 10).toFixed(1) + ' ms. The drive of ' + s0.toFixed(1) + ' mV is enough to lift the voltage past 7.';
      else say = 'Awake, but only for ' + wake + ' steps (' + (wake / 10).toFixed(1) + ' ms). Then the drive falls to 7 mV and it can be skipped. The voltage peaks at ' + pk.toFixed(2) + ' mV: no spike.';
      $('sb-plsay').textContent = say; $('sb-gap-o').textContent = T + ' ms';
      if (fire) { $('sb-jump').textContent = 'It fires, so it resets to zero and there is nothing to catch up. Move the point left to see a catch-up.'; return; }
      var u = u0, s = s0, n = T * 10; for (i = 0; i < n; i++) { u = em * u + C * s; s *= es; } q = at(T);
      var skip = Math.max(0, n - (s0 > 7 ? wake : 0));
      $('sb-jump').textContent = skip ? 'Catching up at ' + T + ' ms. ' + n + ' small steps give ' + u.toFixed(9) + ' mV. One jump gives ' + q[0].toFixed(9) + ' mV. The skipping program saves ' + skip + ' of those ' + n + ' steps.' : 'It is still awake at ' + T + ' ms, so there is nothing to catch up yet.';
    }
    function both() { if (pl.clientWidth) { plane(); trace(); } }
    function set(s, u) { s0 = Math.max(X0, Math.min(X1, s)); u0 = Math.max(Y0, Math.min(7, u)); both(); }
    function point(e) { var r = pl.getBoundingClientRect(); set(X0 + (e.clientX - r.left - P.l) / (g.w - P.l - P.r) * (X1 - X0), Y0 + (g.h - P.b - (e.clientY - r.top)) / (g.h - P.t - P.b) * (Y1 - Y0)); }
    pl.addEventListener('pointerdown', function (e) { pl.setPointerCapture(e.pointerId); point(e); }); pl.addEventListener('pointermove', function (e) { if (e.buttons) point(e); });
    pl.addEventListener('keydown', function (e) { var d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 0.25], ArrowDown: [0, -0.25] }[e.key]; if (d) { e.preventDefault(); set(s0 + d[0], u0 + d[1]); } });
    document.querySelectorAll('#sb-plane [data-add]').forEach(function (b) { b.addEventListener('click', function () { var k = +b.dataset.add; if (k) set(s0 + 0.275 * k, u0); else set(0, 0); }); });
    gap.addEventListener('input', trace); onResize(pl, both);
  })();

  /* ------------------------------------------------------------------ the race */
  var RATES = [0, 0.1, 0.5, 1, 2, 5, 10, 20], shuf = false, svg = $('sb-chart'), mine = { false: {}, true: {} }, running = false;
  var REF = { false: { lazy: [31, 341, 408, 432, 514, 702, 1021, 1493], dense: [679, 803, 799, 827, 870, 994, 1133, 1344] },
    true: { lazy: [4, 13, 35, 60, 123, 321, 719, 1456], dense: [641, 654, 662, 671, 710, 806, 973, 1219] } };   // Chromium 159, 4-core Xeon 2.1 GHz VM, best of 3, ms
  var showWire = group($('sb-rwire'), [{ label: 'real fly', value: false }, { label: 'shuffled', value: true }], function () { return shuf; }, function (v) { if (!running) { shuf = v; chart(); } });
  function mineOf(k) { return RATES.map(function (r) { return (mine[shuf][r] || {})[k]; }); }
  function chart() {
    var w = svg.clientWidth; if (!w) return; var h = 300, L = 62, R = 12, B = 44, T = 14, ref = REF[shuf], all = ref.lazy.concat(ref.dense, mineOf('lazy'), mineOf('dense')).filter(Boolean);
    var lo = Math.log10(Math.min.apply(null, all.concat(10))) - 0.1, hi = Math.log10(Math.max.apply(null, all.concat(1000))) + 0.1, out = '';
    svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h); svg.style.height = h + 'px';
    function X(i) { return L + 14 + i / 7 * (w - L - R - 28); } function Y(v) { return T + (hi - Math.log10(v)) / (hi - lo) * (h - T - B); }
    [1, 10, 100, 1000, 10000, 100000].forEach(function (v) { if (Math.log10(v) < lo || Math.log10(v) > hi) return; out += '<line x1="' + L + '" x2="' + (w - R) + '" y1="' + Y(v) + '" y2="' + Y(v) + '" stroke="#262626"/><text x="' + (L - 8) + '" y="' + (Y(v) + 4) + '" text-anchor="end" fill="' + DIM + '">' + (v < 1000 ? v + ' ms' : v / 1000 + ' s') + '</text>'; });
    if (1000 > Math.pow(10, lo) && 1000 < Math.pow(10, hi)) out += '<text x="' + X(4) + '" y="' + (Y(1000) - 6) + '" text-anchor="middle" fill="' + DIM + '">real time</text><line x1="' + L + '" x2="' + (w - R) + '" y1="' + Y(1000) + '" y2="' + Y(1000) + '" stroke="#777" stroke-dasharray="2 4"/>';
    RATES.forEach(function (r, i) { out += '<text x="' + X(i) + '" y="' + (h - 24) + '" text-anchor="middle" fill="' + DIM + '">' + r + '</text>'; });
    out += '<text x="' + ((L + w) / 2) + '" y="' + (h - 5) + '" text-anchor="middle" fill="' + DIM + '">' + (w < 420 ? 'background spikes per second (Hz)' : 'background spikes per neuron per second') + '</text>';
    function line(v, col, dash, op) { var d = '', s = ''; v.forEach(function (y, i) { if (!y) return; d += (d ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(y).toFixed(1); s += dash ? '<rect x="' + (X(i) - 4) + '" y="' + (Y(y) - 4) + '" width="8" height="8" fill="' + col + '"/>' : '<circle cx="' + X(i) + '" cy="' + Y(y) + '" r="4.5" fill="' + col + '"/>'; }); return '<g opacity="' + op + '"><path d="' + d + '" fill="none" stroke="' + col + '" stroke-width="2"' + (dash ? ' stroke-dasharray="6 4"' : '') + '/>' + s + '</g>'; }
    var any = mineOf('lazy').some(Boolean);
    out += line(ref.dense, BLUE, 1, any ? 0.35 : 1) + line(ref.lazy, ORANGE, 0, any ? 0.35 : 1) + line(mineOf('dense'), BLUE, 1, 1) + line(mineOf('lazy'), ORANGE, 0, 1);
    var ly = any ? mineOf('lazy')[0] : ref.lazy[0], dy = any && mineOf('dense')[0] ? mineOf('dense')[0] : ref.dense[0];
    if (dy) out += '<text x="' + (X(0) - 6) + '" y="' + (Y(dy) - 12) + '" fill="' + BLUE + '">step everyone</text>';
    if (ly) out += '<text x="' + (X(0) + 12) + '" y="' + (Y(ly) + 4) + '" fill="' + ORANGE + '">step only the awake</text>';
    svg.innerHTML = out; verdict(any);
  }
  function verdict(any) {
    var l = any ? mineOf('lazy') : REF[shuf].lazy, d = any ? mineOf('dense') : REF[shuf].dense, first = -1;
    if (!l[0] || !d[0]) return; for (var i = 0; i < 8; i++) if (l[i] && d[i] && l[i] > d[i] && first < 0) first = i;
    $('sb-rsay').textContent = (any ? 'On your machine: ' : 'In my Chromium run: ') + 'with no background, ' + fmt(l[0]) + ' ms against ' + fmt(d[0]) + ' ms, a factor of ' + (d[0] / l[0]).toFixed(d[0] / l[0] < 10 ? 1 : 0) + '. ' + (first < 0 ? (d.every(Boolean) ? 'Skipping stays ahead at every rate tested.' : '') : 'Stepping everyone is first ahead at ' + RATES[first] + ' Hz.');
  }
  function go() {
    if (!full) { waiting = true; $('sb-gosay').textContent = 'Downloading the brain first (5.1 MB)…'; load(); return; }
    running = racing = true; mine[shuf] = {}; $('sb-go').textContent = 'Stop'; $('sb-gosay').textContent = 'Racing: 0 of 16'; worker.postMessage({ cmd: 'race', rates: RATES, shuffled: shuf, reps: window.SB_REPS || 1 });
  }
  function lap(m) { var o = mine[m.shuffled]; (o[m.rate] = o[m.rate] || {})[m.lazy ? 'lazy' : 'dense'] = m.ms; var k = 0; RATES.forEach(function (r) { if (o[r]) k += Object.keys(o[r]).length; }); $('sb-gosay').textContent = 'Racing: ' + k + ' of 16'; chart(); }
  function raceOver(how, text) { running = racing = false; $('sb-go').textContent = 'Race again'; $('sb-gosay').textContent = how === 'error' ? 'The race needs WebAssembly SIMD, which this browser refused: ' + text : how === 'stopped' ? 'Stopped.' : 'Done. The brain above is running again.'; }
  $('sb-go').addEventListener('click', function () { if (running) worker.postMessage({ cmd: 'stop' }); else if (!waiting) go(); });
  onResize(svg, chart); window.SBRace = function () { return mine; };
})();
