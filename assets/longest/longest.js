/* The longest thought: a spiking busy beaver you can run.
 * Figure 1: step or play a small integrate-and-fire network (raster + potentials).
 * Figure 3: follow the restarts of one open five-neuron network's rule.
 * No libraries. Exact integers: BigInt for the verdicts, plain numbers while stepping.
 */
(function () {
  'use strict';

  // ------------------------------------------------------------------ core
  // The model: weights in {-1,0,+1}, threshold 1, reset to 0, no leak, neuron 0 kicked once.
  function parseNet(s) {
    return s.trim().split('/').map(function (r) {
      return Array.prototype.map.call(r, function (c) { return c === '+' ? 1 : c === '-' ? -1 : 0; });
    });
  }
  function showNet(W) {
    return W.map(function (r) { return r.map(function (x) { return x > 0 ? '+' : x < 0 ? '-' : '0'; }).join(''); }).join('/');
  }
  function checkNet(s) {
    s = s.replace(/\s+/g, '').replace(/[−–]/g, '-');
    if (!/^[+\-0.]+(\/[+\-0.]+)*$/.test(s)) return null;
    var rows = s.split('/');
    if (rows.length > 6) return null;
    for (var i = 0; i < rows.length; i++) if (rows[i].length !== rows.length) return null;
    return parseNet(s);
  }

  // Exact simulator with time skipping (a port of the project's own sim.js).
  // When the spike pattern repeats with period p and the potentials drift linearly,
  // it jumps ahead to the first tick at which a quiet neuron could start firing.
  function simulate(W, maxEvents) {
    var n = W.length, cols = [], i, j;
    for (j = 0; j < n; j++) { cols.push(W.map(function (r) { return BigInt(r[j]); })); }
    var v = new Array(n).fill(0n), t = 0n, h = [];
    v[0] = 1n;
    for (var e = 0; e < maxEvents; e++) {
      var m = 0;
      for (i = 0; i < n; i++) if (v[i] >= 1n) m |= 1 << i;
      if (!m) return { end: 'silent', t: t };
      h.push([m, v]);
      var nv = v.map(function (x, i) { return (m >> i & 1) ? 0n : x; });
      for (j = 0; j < n; j++) if (m >> j & 1) for (i = 0; i < n; i++) nv[i] += cols[j][i];
      v = nv; t++;
      outer: for (var p = 1; p <= 12 && h.length >= 2 * p; p++) {
        var H = h.length, w = 0, o;
        for (o = 0; o < p; o++) {
          if (h[H - 1 - o][0] !== h[H - 1 - o - p][0]) continue outer;
          w |= h[H - 1 - o][0];
        }
        var d = new Array(n).fill(0n), k = null;
        for (i = 0; i < n; i++) {
          var di = v[i] - h[H - p][1][i];
          if (w >> i & 1) { if (di !== 0n) continue outer; continue; }
          d[i] = di;
          if (di > 0n) for (o = 0; o < p; o++) { var q = -h[H - p + o][1][i] / di; if (k === null || q < k) k = q; }
        }
        if (k === null) return { end: 'forever', t: t, period: p };
        if (k === 0n) continue;
        v = v.map(function (x, i) { return x + k * d[i]; });
        t += k * BigInt(p); h = [];
        break;
      }
      if (h.length > 48) h = h.slice(-24);
    }
    return { end: 'unknown', t: t };
  }

  function commas(s) { return s.replace(/\B(?=(\d{3})+$)/g, ','); }
  function fmtBig(b) {
    var s = String(b);
    if (s.length <= 18) return commas(s);
    return 'about ' + s[0] + '.' + s.slice(1, 3) + ' × 10^' + (s.length - 1);
  }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ------------------------------------------------------------ figure 1
  var PRESETS = [
    { id: 'n1', label: '1 neuron', net: '0',
      note: 'One neuron can do nothing but fire once. L(1) = 1.' },
    { id: 'n2', label: '2 neurons', net: '0+/+-',
      note: 'Neuron 1 fires back once and leaves itself in debt. L(2) = 3.' },
    { id: 'n3', label: '3 neurons', net: '--+/++-/-++',
      note: 'Neuron 0 builds a debt of 3. Neuron 2, which excites itself, pays it back one unit per tick. When the debt is gone, neuron 0 fires once more and everything stops. L(3) = 9.' },
    { id: 'n4', label: '4 neurons', net: '+--+/+-+-/0++-/--++',
      note: 'One of the 12 four-neuron networks that last exactly 39 ticks. Coq proves that no four-neuron network that stops lasts longer.' },
    { id: 'c5', label: '5: the champion', net: '+0--+/++00-/+--00/0+-+-/-0-++',
      note: 'Coq proves that this network falls silent, after at least 2^(2^(2^51,729,773)) ticks. Play it fast and watch the debts grow: each lap takes about twice as long as the one before. No computer will ever see the end.' },
    { id: 'm5', label: '5: 2,977 ticks', net: '-+-0+/++-+-/0++--/--++0/--0++',
      note: 'A five-neuron network that stops after 2,977 ticks. Try the fastest speed.' },
    { id: 'o5', label: '5: open', net: '+-+-+/++--+/-++-+/-+++-/--0++',
      note: 'One of the 35 open five-neuron networks. Coq turns its fate into a question about perfect squares (see below). Nobody knows whether it ever falls silent.' },
    { id: 'ring', label: 'a relay', net: '00+/+00/0+0',
      note: 'Three neurons pass one spike around a ring. The pattern repeats exactly every 3 ticks, so it never stops.' }
  ];
  var SPEEDS = [
    { label: '1×', perSec: 6 },
    { label: '10×', perSec: 60 },
    { label: '100×', perSec: 600 },
    { label: 'max', perSec: 60000 }
  ];
  var MAX_STEPS = 2000000;

  function initSim(fig) {
    var $ = function (s) { return fig.querySelector(s); };
    var presetBox = $('.lt-presets'), matBox = $('.lt-matrix'), textIn = $('.lt-text'),
      raster = $('.lt-raster'), bars = $('.lt-bars'), tickOut = $('.lt-tick'),
      status = $('.lt-status'), exact = $('.lt-exact'), note = $('.lt-note'),
      btnStep = $('.lt-step'), btnPlay = $('.lt-play'), btnReset = $('.lt-reset'),
      btnAdd = $('.lt-add'), btnDel = $('.lt-del'), speedBox = $('.lt-speeds');
    var W, run, playing = false, raf = 0, last = 0, acc = 0, speed = 1, presetIx = 3;

    PRESETS.forEach(function (p, ix) {
      var b = el('button', 'lt-chip', p.label);
      b.type = 'button';
      b.addEventListener('click', function () { load(parseNet(p.net), ix); });
      presetBox.appendChild(b);
    });
    SPEEDS.forEach(function (s, ix) {
      var b = el('button', 'lt-seg', s.label);
      b.type = 'button';
      b.setAttribute('aria-pressed', ix === speed ? 'true' : 'false');
      b.addEventListener('click', function () {
        speed = ix;
        Array.prototype.forEach.call(speedBox.children, function (c, k) { c.setAttribute('aria-pressed', k === ix ? 'true' : 'false'); });
      });
      speedBox.appendChild(b);
    });

    function newRun() {
      var n = W.length, v = new Array(n).fill(0);
      v[0] = 1;
      return { v: v, t: 0, masks: [], off: 0, silent: false, maxDebt: 4, capped: false };
    }
    function fires(v) {
      var m = 0;
      for (var i = 0; i < v.length; i++) if (v[i] >= 1) m |= 1 << i;
      return m;
    }
    function stepOnce() {
      if (run.silent || run.capped) return false;
      var n = W.length, v = run.v, m = fires(v), i, j;
      if (!m) { run.silent = true; return false; }
      var nv = new Array(n);
      for (i = 0; i < n; i++) {
        var x = (m >> i & 1) ? 0 : v[i];
        for (j = 0; j < n; j++) if (m >> j & 1) x += W[i][j];
        nv[i] = x;
        if (-x > run.maxDebt) run.maxDebt = -x;
      }
      run.v = nv; run.t++;
      run.masks.push(m);
      if (run.masks.length > 6000) { run.off += 3000; run.masks = run.masks.slice(3000); }
      if (!fires(nv)) run.silent = true;
      else if (run.t >= MAX_STEPS) run.capped = true;
      return !run.silent;
    }

    function load(w, ix) {
      stop();
      W = w;
      presetIx = ix == null ? PRESETS.findIndex(function (p) { return p.net === showNet(W); }) : ix;
      Array.prototype.forEach.call(presetBox.children, function (c, k) { c.setAttribute('aria-pressed', k === presetIx ? 'true' : 'false'); });
      textIn.value = showNet(W);
      textIn.removeAttribute('aria-invalid');
      note.textContent = presetIx >= 0 ? PRESETS[presetIx].note : 'Your own network. Every weight is −1, 0 or +1; row i lists what neuron i receives.';
      btnAdd.disabled = W.length >= 6;
      btnDel.disabled = W.length <= 1;
      run = newRun();
      buildMatrix(); buildBars(); render();
      exact.textContent = 'Exact verdict: working…';
      var snapshot = W;
      setTimeout(function () {
        if (snapshot !== W) return;
        var r = simulate(W, 4000), s;
        if (r.end === 'silent') s = 'falls silent after ' + fmtBig(r.t) + ' tick' + (r.t === 1n ? '' : 's') + '.';
        else if (r.end === 'forever') s = 'never stops. From tick ' + fmtBig(r.t) + ' the spikes repeat every ' + r.period + ' tick' + (r.period === 1 ? '' : 's') + ' and no quiet neuron can ever catch up.';
        else s = 'still firing at tick ' + fmtBig(r.t) + ', when the fast simulator gave up. That proves nothing either way.';
        exact.textContent = 'Exact verdict, by a simulator that skips ahead through repeating patterns: ' + s;
      }, 30);
    }

    function buildMatrix() {
      var n = W.length;
      matBox.innerHTML = '';
      matBox.style.gridTemplateColumns = '2.6em repeat(' + n + ', var(--lt-cell))';
      matBox.appendChild(el('span', 'lt-mh', ''));
      for (var j = 0; j < n; j++) matBox.appendChild(el('span', 'lt-mh', String(j)));
      for (var i = 0; i < n; i++) {
        matBox.appendChild(el('span', 'lt-mh', String(i)));
        for (j = 0; j < n; j++) {
          var x = W[i][j], b = el('button', 'lt-w ' + (x > 0 ? 'lt-plus' : x < 0 ? 'lt-minus' : 'lt-zero'), x > 0 ? '+' : x < 0 ? '−' : '0');
          b.type = 'button';
          b.dataset.i = i; b.dataset.j = j;
          b.setAttribute('aria-label', 'weight from neuron ' + j + ' to neuron ' + i + ': ' + (x > 0 ? 'plus one' : x < 0 ? 'minus one' : 'zero') + '. Click to change.');
          matBox.appendChild(b);
        }
      }
    }
    matBox.addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b) return;
      var i = +b.dataset.i, j = +b.dataset.j, w = W.map(function (r) { return r.slice(); });
      w[i][j] = w[i][j] === 0 ? 1 : w[i][j] === 1 ? -1 : 0;
      load(w);
      var nb = matBox.querySelector('[data-i="' + i + '"][data-j="' + j + '"]');
      if (nb) nb.focus();
    });
    btnAdd.addEventListener('click', function () {
      var w = W.map(function (r) { return r.concat([0]); });
      w.push(new Array(W.length + 1).fill(0));
      load(w);
    });
    btnDel.addEventListener('click', function () {
      var n = W.length - 1;
      load(W.slice(0, n).map(function (r) { return r.slice(0, n); }));
    });
    textIn.addEventListener('change', function () {
      var w = checkNet(textIn.value);
      if (!w) { textIn.setAttribute('aria-invalid', 'true'); status.textContent = 'That is not a network: use rows of +, - and 0 separated by /, with as many rows as columns (at most 6).'; return; }
      load(w);
    });

    var barEls = [];
    function buildBars() {
      bars.innerHTML = '';
      barEls = [];
      for (var i = 0; i < W.length; i++) {
        var col = el('div', 'lt-bar'),
          up = el('div', 'lt-up'), upf = el('i'), dn = el('div', 'lt-dn'), dnf = el('i'),
          val = el('span', 'lt-val'), lab = el('span', 'lt-lab', 'n' + i);
        up.appendChild(upf); dn.appendChild(dnf);
        col.appendChild(up); col.appendChild(dn); col.appendChild(val); col.appendChild(lab);
        bars.appendChild(col);
        barEls.push({ upf: upf, dnf: dnf, val: val, col: col });
      }
    }

    function render() {
      var n = W.length, v = run.v, m = fires(v);
      tickOut.textContent = 'tick ' + commas(String(run.t));
      for (var i = 0; i < n; i++) {
        var b = barEls[i], x = v[i];
        b.upf.style.height = (x > 0 ? Math.min(1, x / n) * 100 : 0) + '%';
        b.dnf.style.height = (x < 0 ? Math.min(1, -x / run.maxDebt) * 100 : 0) + '%';
        b.val.textContent = x < 0 ? '−' + commas(String(-x)) : String(x);
        b.col.classList.toggle('lt-firing', !!(m >> i & 1));
      }
      if (run.silent) {
        status.textContent = 'Silent after ' + commas(String(run.t)) + ' tick' + (run.t === 1 ? '' : 's') + '. No neuron can ever fire again.';
        status.className = 'lt-status lt-done';
      } else if (run.capped) {
        status.textContent = 'Stopped stepping at ' + commas(String(run.t)) + ' ticks. Still firing.';
        status.className = 'lt-status';
      } else {
        var who = [];
        for (i = 0; i < n; i++) if (m >> i & 1) who.push(i);
        status.textContent = run.t === 0 ? 'Neuron 0 has been kicked. Press step or play.' :
          (who.length === 1 ? 'Neuron ' + who[0] + ' fires next.' : 'Neurons ' + who.join(', ') + ' fire next.');
        status.className = 'lt-status';
      }
      btnStep.disabled = run.silent || run.capped;
      btnPlay.disabled = run.silent || run.capped;
      drawRaster();
    }

    function drawRaster() {
      var dpr = Math.min(2, window.devicePixelRatio || 1), w = raster.clientWidth, n = W.length;
      if (!w) return;
      var rowH = n > 4 ? 15 : 18, top = 4, axis = 18, lab = 26, h = top + rowH * n + axis;
      raster.style.height = h + 'px';
      raster.width = Math.round(w * dpr); raster.height = Math.round(h * dpr);
      var cx = raster.getContext('2d');
      cx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cx.fillStyle = '#0b0b0b'; cx.fillRect(0, 0, w, h);
      var avail = w - lab - 4, shown = run.t + (run.silent ? 1 : 0);
      var cell = Math.max(3, Math.min(14, Math.floor(avail / Math.max(40, shown))));
      var cols = Math.floor(avail / cell), first = Math.max(0, shown - cols);
      cx.font = '11px Monaco, "Lucida Console", monospace';
      cx.textBaseline = 'middle';
      for (var i = 0; i < n; i++) {
        var y = top + i * rowH;
        cx.fillStyle = '#141414';
        cx.fillRect(lab, y + 1, cols * cell, rowH - 2);
        cx.fillStyle = '#a3a3a3'; cx.textAlign = 'right';
        cx.fillText('n' + i, lab - 6, y + rowH / 2);
      }
      cx.fillStyle = '#b5e853';
      for (var t = first; t < run.t; t++) {
        var k = t - run.off;
        if (k < 0) continue;
        var m = run.masks[k], x = lab + (t - first) * cell;
        for (i = 0; i < n; i++) if (m >> i & 1) cx.fillRect(x + (cell > 4 ? 0.5 : 0), top + i * rowH + 2, Math.max(1, cell - (cell > 4 ? 1 : 0)), rowH - 4);
      }
      if (run.silent) {
        var xs = lab + (run.t - first) * cell;
        cx.strokeStyle = '#eaeaea'; cx.lineWidth = 1;
        cx.strokeRect(xs + 0.5, top + 0.5, Math.max(2, cell - 1), rowH * n - 1);
      }
      cx.fillStyle = '#a3a3a3';
      var endLabel = run.silent ? 'silent at ' + run.t : 'tick ' + run.t,
        xEnd = lab + Math.min(cols, shown) * cell;
      if (xEnd - lab < cx.measureText(endLabel).width + 40) {
        cx.textAlign = 'left';
        cx.fillText(run.t === 0 ? 'tick 0' : first + ' … ' + endLabel, lab, h - axis / 2);
      } else {
        cx.textAlign = 'left';
        cx.fillText(String(first), lab, h - axis / 2);
        cx.textAlign = 'right';
        cx.fillText(endLabel, xEnd, h - axis / 2);
      }
      raster.setAttribute('aria-label', 'Spike raster: one row per neuron, one column per tick, ticks ' + first + ' to ' + Math.max(first, run.t - 1) + '. ' + (run.silent ? 'The network fell silent at tick ' + run.t + '.' : ''));
    }

    function frame(ts) {
      if (!playing) return;
      var dt = Math.min(250, ts - last); last = ts;
      acc += dt * SPEEDS[speed].perSec / 1000;
      var k = Math.floor(acc);
      acc -= k;
      if (k > 20000) k = 20000;
      for (var q = 0; q < k; q++) if (!stepOnce()) break;
      render();
      if (run.silent || run.capped) { stop(); return; }
      raf = requestAnimationFrame(frame);
    }
    function play() {
      if (run.silent || run.capped) return;
      playing = true; acc = 1; last = performance.now();
      btnPlay.textContent = 'Pause'; btnPlay.setAttribute('aria-pressed', 'true');
      raf = requestAnimationFrame(frame);
    }
    function stop() {
      playing = false; cancelAnimationFrame(raf);
      btnPlay.textContent = 'Play'; btnPlay.setAttribute('aria-pressed', 'false');
    }
    btnPlay.addEventListener('click', function () { playing ? stop() : play(); });
    btnStep.addEventListener('click', function () { stop(); stepOnce(); render(); });
    btnReset.addEventListener('click', function () { stop(); run = newRun(); render(); });
    if (window.ResizeObserver) new ResizeObserver(function () { drawRaster(); }).observe(raster);
    else window.addEventListener('resize', drawRaster);

    load(parseNet(PRESETS[3].net), 3);
    fig.ltRun = function (netText) { // used by the links in the prose
      var w = checkNet(netText);
      if (w) load(w);
    };
  }

  // ------------------------------------------------------------ figure 3
  // The rule of Cryptid5.v. State (X, D, Y); r = D - X.
  //   D >= 2X+5: (X+3, D-X-2, Y+2X+8)   a lap: the debt D pays X+2, X+5, X+8, ...
  //   D  = 2X+4: silence
  //   otherwise a restart, by r (see the table in the post).
  // A run of laps from (X, D) hits D = 2X+4 exactly when
  //   Delta = (2X+1)^2 + 24D + 72 is a square s^2 with s = 2X+1 (mod 6) and s >= 2X+13.
  function isqrt(n) {
    if (n < 2n) return n;
    var x = 1n << BigInt((n.toString(2).length + 1) >> 1);
    for (;;) { var y = (x + n / x) >> 1n; if (y >= x) return x; x = y; }
  }
  function shortNum(b) {
    var s = String(b);
    return s.length <= 9 ? commas(s) : s[0] + '.' + s.slice(1, 3) + 'e' + (s.length - 1);
  }
  function log10Big(b) {
    var s = String(b);
    return s.length < 16 ? Math.log10(Number(b)) : s.length - 15 + Math.log10(Number(s.slice(0, 15)));
  }
  function digits(b) { return b === 0n ? 0 : String(b).length; }

  function initCryptid(fig) {
    var $ = function (s) { return fig.querySelector(s); };
    var tbody = $('tbody'), out = $('.lt-cv'), canvas = $('.lt-cchart'),
      b1 = $('.lt-c1'), b100 = $('.lt-c100'), b1000 = $('.lt-c1000'), b0 = $('.lt-c0');
    var LIMIT = 5000, S, k, rows, dead;

    function restart() {
      var X = S[0], D = S[1], Y = S[2];
      var delta = (2n * X + 1n) * (2n * X + 1n) + 24n * D + 72n, s = isqrt(delta);
      var lo = delta - s * s, hi = (s + 1n) * (s + 1n) - delta, gap = lo < hi ? lo : hi;
      rows.push({ k: k, X: X, D: D, delta: delta, gap: gap, s: s });
      if (D >= 2n * X + 4n && lo === 0n && (s - 2n * X - 1n) % 6n === 0n && s >= 2n * X + 13n) { dead = true; return; }
      if (D >= 2n * X + 4n && lo === 0n) rows[rows.length - 1].wrong = true;
      // jump over the whole run of laps at once: i = number of laps, found exactly
      var i = (isqrt((2n * X + 7n) * (2n * X + 7n) + 24n * (D - X)) - 2n * X - 7n) / 6n;
      if (i < 0n) i = 0n;
      var f = function (i) { return D - i * X - i * (3n * i + 1n) / 2n - X - 3n * i; };
      while (f(i + 1n) >= 0n) i++;
      while (i > 0n && f(i) < 0n) i--;
      Y += i * (2n * X + 5n) + 3n * i * i;
      D -= i * X + i * (3n * i + 1n) / 2n;
      X += 3n * i;
      var r = D - X;
      S = r >= 4n ? [r - 1n, Y + D + 5n, r] : r === 3n ? [2n, Y + X + 8n, 3n] : r >= 1n ? [1n, Y + X + 7n, 2n] : [2n, Y + X + 7n, 3n];
      k++;
    }

    // closeness: distance to the nearest square, divided by sqrt(Delta), its typical size
    function close(r) { return r.gap === 0n ? -Infinity : log10Big(r.gap) - log10Big(r.s); }
    function laps(r) { return r.D >= 2n * r.X + 4n; }

    function show() {
      tbody.innerHTML = '';
      rows.slice(-6).forEach(function (r) {
        var tr = el('tr');
        [String(r.k), shortNum(r.X), shortNum(r.D), commas(String(digits(r.delta))),
          shortNum(r.gap) + (r.wrong ? ' (a square, wrong remainder)' : '')].forEach(function (c) { tr.appendChild(el('td', null, c)); });
        tbody.appendChild(tr);
      });
      if (dead) out.textContent = 'A perfect square with the right remainder: this run of laps ends on the fatal case, and the network falls silent.';
      else {
        var best = null;
        rows.forEach(function (r) { if (laps(r) && (best === null || close(r) < close(best))) best = r; });
        out.textContent = 'Still alive after ' + commas(String(k)) + ' restarts. Δ now has ' + commas(String(digits(rows[rows.length - 1].delta))) + ' digits.' +
          (best ? ' Closest call so far: restart ' + best.k + ', where Δ missed a square by 1/' + commas(String(Math.round(Math.pow(10, -close(best))))) + ' of the typical distance.' : '') +
          (k >= LIMIT ? ' This page stops at ' + commas(String(LIMIT)) + '; the project followed the orbit past 20,000.' : '');
      }
      b1.disabled = b100.disabled = b1000.disabled = dead || k >= LIMIT;
      draw();
    }

    function draw() {
      var dpr = Math.min(2, window.devicePixelRatio || 1), w = canvas.clientWidth, h = canvas.clientHeight;
      if (!w) return;
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      var cx = canvas.getContext('2d');
      cx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cx.fillStyle = '#0b0b0b'; cx.fillRect(0, 0, w, h);
      var L = 44, R = 10, T = 12, B = 40, pw = w - L - R, ph = h - T - B;
      var N = Math.max(20, rows.length), ymin = -4;
      rows.forEach(function (r) { if (laps(r) && isFinite(close(r))) ymin = Math.min(ymin, Math.floor(close(r)) - 1); });
      var X = function (i) { return L + pw * i / (N - 1); }, Yp = function (d) { return T + ph * (Math.min(0.3, d) / ymin); };
      cx.font = '11px Monaco, "Lucida Console", monospace';
      cx.textBaseline = 'middle';
      for (var g = 0; g >= ymin; g--) {
        var y = Yp(g);
        cx.fillStyle = '#1c1c1c'; cx.fillRect(L, Math.round(y), pw, 1);
        cx.fillStyle = '#a3a3a3'; cx.textAlign = 'right';
        cx.fillText(g === 0 ? '1' : '10' + String(g).replace(/./g, function (c) { return '⁻⁰¹²³⁴⁵⁶⁷⁸⁹'['-0123456789'.indexOf(c)]; }), L - 6, y);
      }
      var yz = T + ph + 14;
      cx.strokeStyle = '#e76624'; cx.setLineDash([4, 4]); cx.beginPath(); cx.moveTo(L, yz); cx.lineTo(L + pw, yz); cx.stroke(); cx.setLineDash([]);
      cx.fillStyle = '#e76624'; cx.textAlign = 'right'; cx.fillText('0', L - 6, yz);
      cx.textAlign = 'left'; cx.fillText('a perfect square: fatal', L + 4, yz + 12 > h - 2 ? yz - 10 : yz + 12);
      cx.fillStyle = '#a3a3a3'; cx.textBaseline = 'alphabetic';
      cx.textAlign = 'right'; cx.fillText('restart ' + commas(String(N - 1)), L + pw, T + ph - 4);
      cx.fillStyle = '#b5e853';
      var rad = rows.length > 400 ? 1.2 : rows.length > 60 ? 1.8 : 2.8;
      rows.forEach(function (r, i) {
        if (!laps(r)) return;
        var c = close(r), y = isFinite(c) ? Yp(c) : yz;
        cx.beginPath(); cx.arc(X(i), y, rad, 0, 7); cx.fill();
      });
      canvas.setAttribute('aria-label', 'Chart of ' + rows.length + ' restarts. Each dot is the distance from Delta to the nearest perfect square, as a fraction of the square root of Delta, on a log scale. No dot reaches zero.');
    }

    function reset() { S = [1n, 1n, 1n]; k = 0; rows = []; dead = false; for (var i = 0; i < 8; i++) restart(); show(); }
    function many(c) { for (var i = 0; i < c && !dead && k < LIMIT; i++) restart(); show(); }
    b1.addEventListener('click', function () { many(1); });
    b100.addEventListener('click', function () { many(100); });
    b1000.addEventListener('click', function () { b1000.disabled = true; out.textContent = 'Working…'; setTimeout(function () { many(1000); }, 20); });
    b0.addEventListener('click', reset);
    if (window.ResizeObserver) new ResizeObserver(draw).observe(canvas);
    reset();
  }

  // ------------------------------------------------------------ wiring
  var simFig = document.getElementById('lt-sim');
  if (simFig) initSim(simFig);
  var cryFig = document.getElementById('lt-cryptid');
  if (cryFig) initCryptid(cryFig);
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('[data-lt-net]');
    if (!a || !simFig || !simFig.ltRun) return;
    e.preventDefault();
    simFig.ltRun(a.getAttribute('data-lt-net'));
    simFig.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
  });
})();
