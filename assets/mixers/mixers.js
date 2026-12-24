/* Matrix-mixer figures: gallery, bench, frontier and the ternary adder.
 * Needs mixers-core.js first. Reads data from the .mx element's data-src.
 */
(function () {
  'use strict';
  var C = window.MXCore;
  var root = document.querySelector('.mx[data-src]');
  if (!root || !C) return;

  var SEQ = '#338ced', STR = '#e76624', NUM = '#00a888';
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ------------------------------------------------------------ utilities
  function $(sel, el) { return (el || document).querySelector(sel); }
  function $$(sel, el) { return Array.prototype.slice.call((el || document).querySelectorAll(sel)); }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function pct(x, digits) {
    if (!isFinite(x)) return '–';
    var v = x * 100;
    if (digits == null) digits = v < 10 ? 1 : 0;
    return v.toFixed(digits) + '%';
  }
  function kilo(n) {
    if (n >= 1e6) return (n / 1e6).toFixed(1) + 'M';
    if (n >= 1e3) return (n / 1e3).toFixed(n >= 1e4 ? 0 : 1) + 'k';
    return String(Math.round(n));
  }
  function bytes(bits) {
    var b = bits / 8;
    return b >= 1024 ? (b / 1024).toFixed(1) + ' KB' : Math.round(b) + ' B';
  }
  function showTok(t) {
    return t.replace(/\n/g, '⏎').replace(/^ /, '·');
  }
  function quote(t) { return '“' + t.replace(/^ /, '') + '”'; }

  // Heat colours: green for positive weight, blue for negative, brightness ∝ √|v|.
  var POS = [[24, 28, 16], [66, 96, 28], [181, 232, 83], [238, 255, 196]];
  var NEG = [[24, 24, 32], [28, 72, 146], [51, 140, 237], [204, 228, 255]];
  var STOPS = [0, 0.45, 0.8, 1];
  function ramp(stops, t) {
    for (var k = 1; k < STOPS.length; k++) {
      if (t <= STOPS[k]) {
        var u = (t - STOPS[k - 1]) / (STOPS[k] - STOPS[k - 1]), a = stops[k - 1], b = stops[k];
        return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
      }
    }
    return stops[stops.length - 1];
  }
  function heat(v, max) {
    var t = Math.sqrt(Math.min(1, Math.abs(v) / (max || 1)));
    var c = ramp(v < 0 ? NEG : POS, t);
    return 'rgb(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ')';
  }

  function sizeCanvas(cv, w, h) {
    var dpr = window.devicePixelRatio || 1;
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    cv.style.width = w + 'px'; cv.style.height = h + 'px';
    var g = cv.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    return g;
  }

  var stripes = null;
  function stripePattern(g) {
    if (stripes) return g.createPattern(stripes, 'repeat');
    stripes = document.createElement('canvas');
    stripes.width = stripes.height = 6;
    var s = stripes.getContext('2d');
    s.fillStyle = '#000'; s.fillRect(0, 0, 6, 6);
    s.strokeStyle = '#2b2b2b'; s.lineWidth = 1;
    s.beginPath(); s.moveTo(0, 6); s.lineTo(6, 0); s.stroke();
    return g.createPattern(stripes, 'repeat');
  }

  // Draw a square matrix. rows[i] may be null (row removed).
  // opts: max, removed (bool[]), causal (upper triangle is structural zero),
  // base (colour of an allowed cell with zero weight), sel {i, j}
  function drawMatrix(cv, rows, size, opts) {
    var n = rows.length, g = sizeCanvas(cv, size, size), c = size / n;
    g.fillStyle = '#000'; g.fillRect(0, 0, size, size);
    var pat = stripePattern(g);
    for (var i = 0; i < n; i++) {
      var r = rows[i];
      for (var j = 0; j < n; j++) {
        var x = j * c, y = i * c;
        if (!r || (opts.removed && opts.removed[j])) {
          if (opts.removed && (opts.removed[i] || opts.removed[j]) && (!opts.causal || j <= i)) {
            g.fillStyle = pat; g.fillRect(x, y, c + 0.5, c + 0.5);
          }
          continue;
        }
        if (opts.causal && j > i) continue;
        var v = r[j];
        if (v === 0 && opts.causal) { g.fillStyle = opts.hole || '#000'; }
        else g.fillStyle = heat(v, opts.max);
        g.fillRect(x, y, c + 0.5, c + 0.5);
      }
    }
    if (opts.sel && opts.sel.i != null) {
      g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 1;
      g.strokeRect(0.5, opts.sel.i * c + 0.5, size - 1, c - 1);
      if (opts.sel.j != null) {
        g.strokeStyle = '#fff'; g.lineWidth = 1.5;
        g.strokeRect(opts.sel.j * c + 0.75, opts.sel.i * c + 0.75, c - 1.5, c - 1.5);
      }
    }
  }

  function maxAbs(rows) {
    var m = 0;
    rows.forEach(function (r) { if (r) for (var j = 0; j < r.length; j++) m = Math.max(m, Math.abs(r[j])); });
    return m || 1;
  }

  // One floating tooltip for every figure.
  var tip = el('div', 'mx-tip');
  tip.setAttribute('role', 'status');
  document.body.appendChild(tip);
  function showTip(evt, lines) {
    tip.textContent = '';
    lines.forEach(function (l, k) { tip.appendChild(el('div', k === 0 ? 'mx-tip-v' : 'mx-tip-l', l)); });
    tip.style.display = 'block';
    var x = evt.clientX + 14, y = evt.clientY + 14, w = tip.offsetWidth, h = tip.offsetHeight;
    if (x + w > window.innerWidth - 8) x = evt.clientX - w - 14;
    if (y + h > window.innerHeight - 8) y = evt.clientY - h - 14;
    tip.style.left = Math.max(8, x) + 'px'; tip.style.top = Math.max(8, y) + 'px';
  }
  function hideTip() { tip.style.display = 'none'; }

  function cellAt(evt, cv, n) {
    var b = cv.getBoundingClientRect();
    var j = Math.floor((evt.clientX - b.left) / b.width * n), i = Math.floor((evt.clientY - b.top) / b.height * n);
    if (i < 0 || j < 0 || i >= n || j >= n) return null;
    return { i: i, j: j };
  }

  // ---------------------------------------------------------------- start
  var src = root.getAttribute('data-src');
  fetch(src).then(function (r) {
    if (!r.ok) throw new Error(r.status);
    return r.json();
  }).then(init).catch(function (e) {
    $$('.mx-loading').forEach(function (n) { n.textContent = 'The figure data did not load (' + e.message + '). Try reloading the page.'; });
  });

  function init(D) {
    var G = D.gpt2;
    var heads = G.heads.map(function (h) { return C.prepare(h, G.surprisal_bits); });
    $$('.mx-loading').forEach(function (n) { n.remove(); });
    gallery(D, heads);
    var bench = benchFigure(D, heads);
    frontier(D, heads, bench);
    weights(D);
    shiftAdd(D);
    experts(D);
    channels(D);
    lowRank(D);
  }

  // =============================================================== gallery
  function gallery(D, heads) {
    var box = $('#mx-gallery');
    if (!box) return;
    var G = D.gpt2, H = heads[1], L = G.tokens.length;
    var dense = C.run(H, { seq: { mode: 'none' }, struct: { mode: 'dense' }, bits: 16 }, null).M;
    var windowed = C.run(H, { seq: { mode: 'none' }, struct: { mode: 'window', w: 8 }, bits: 16 }, null).M;
    var elu1 = function (x) { return x > 0 ? x + 1 : Math.exp(x); };
    var phiQ = H.Q.map(function (r) { return Array.prototype.map.call(r, elu1); });
    var phiK = H.K.map(function (r) { return Array.prototype.map.call(r, elu1); });
    var linear = phiQ.map(function (q, i) {
      var row = new Float64Array(L), s = 0, j, c;
      for (j = 0; j <= i; j++) { var v = 0; for (c = 0; c < q.length; c++) v += q[c] * phiK[j][c]; row[j] = v; s += v; }
      for (j = 0; j <= i; j++) row[j] /= s;
      return row;
    });
    var retention = H.Q.map(function (q, i) {
      var row = new Float64Array(L), j, c;
      for (j = 0; j <= i; j++) { var v = 0; for (c = 0; c < q.length; c++) v += q[c] * H.K[j][c]; row[j] = v * H.scale * Math.pow(0.9, i - j); }
      return row;
    });
    var Mm = D.mamba2, mh = Mm.heads[0];
    var ssd = C.unpack(mh.M), back = C.unpack(mh.Mback), Lm = ssd.length;
    var hydra = ssd.map(function (r, i) {
      var row = new Float64Array(Lm);
      for (var j = 0; j < Lm; j++) row[j] = j <= i ? r[j] : back[i][j];
      return row;
    });
    var conv = [], fnet = [], i, j;
    for (i = 0; i < L; i++) {
      var r1 = new Float64Array(L), r2 = new Float64Array(L);
      for (j = 0; j < L; j++) {
        if (j <= i) { var t = i - j; r1[j] = Math.exp(-t / 14) * Math.cos(t / 2.6); }
        r2[j] = Math.cos(2 * Math.PI * i * j / L);
      }
      conv.push(r1); fnet.push(r2);
    }
    var cards = [
      { name: 'Softmax attention', src: 'GPT-2 layer 5, head 1, as computed', rule: 'M = softmax(QKᵀ/√d), causal', state: 'Cache grows with L', M: dense, tok: G.tokens, causal: true },
      { name: 'Sliding-window attention', src: 'Same head, last 8 keys only', rule: 'M is banded', state: 'w keys and values', M: windowed, tok: G.tokens, causal: true },
      { name: 'Linear attention', src: 'Same q, k through elu+1 (untrained)', rule: 'M = φ(Q)φ(K)ᵀ, masked: low rank', state: 'One d×d state', M: linear, tok: G.tokens, causal: true },
      { name: 'Retention (RetNet)', src: 'Same q, k with decay 0.9 (untrained)', rule: 'M = QKᵀ ⊙ γ^(i−j)', state: 'One d×d state', M: retention, tok: G.tokens, causal: true },
      { name: 'Selective SSM (Mamba-2)', src: 'Mamba-2 layer ' + mh.layer + ', head ' + mh.head + ', as computed', rule: 'Mᵢⱼ = Cᵢ·Bⱼ · aᵢ⋯aⱼ₊₁: semiseparable', state: 'One N×P state', M: ssd, tok: Mm.tokens, causal: true },
      { name: 'Long convolution', src: 'A damped oscillating kernel (illustrative)', rule: 'Mᵢⱼ = k(i−j): Toeplitz', state: 'Past inputs, or an SSM form', M: conv, tok: G.tokens, causal: true },
      { name: 'Quasiseparable (Hydra)', src: 'Two Mamba-2 passes, forward and backward', rule: 'Semiseparable above and below', state: 'Bidirectional: no decoding', M: hydra, tok: Mm.tokens, causal: false },
      { name: 'Fourier mixing (FNet)', src: 'Real part of the DFT, exact', rule: 'Mᵢⱼ = cos(2πij/L): fixed, dense', state: 'Bidirectional: no decoding', M: fnet, tok: G.tokens, causal: false }
    ];
    var grid = el('div', 'mx-cards');
    cards.forEach(function (cd) {
      var fig = el('figure', 'mx-card');
      var cv = el('canvas', 'mx-cmat');
      cv.setAttribute('role', 'img');
      cv.setAttribute('aria-label', cd.name + ' mixing matrix. ' + cd.rule + '.');
      fig.appendChild(cv);
      var cap = el('figcaption');
      cap.appendChild(el('strong', null, cd.name));
      cap.appendChild(el('span', 'mx-rule', cd.rule));
      cap.appendChild(el('span', 'mx-src', cd.src));
      cap.appendChild(el('span', 'mx-state', cd.state));
      fig.appendChild(cap);
      grid.appendChild(fig);
      cd.cv = cv; cd.max = maxAbs(cd.M);
      cv.addEventListener('pointermove', function (e) {
        var p = cellAt(e, cv, cd.M.length);
        if (!p) return hideTip();
        var v = cd.M[p.i][p.j];
        if (cd.causal && p.j > p.i) return showTip(e, ['0 (future token)', 'Causal: row ' + p.i + ' cannot see column ' + p.j]);
        showTip(e, [v.toFixed(3), 'Output ' + quote(cd.tok[p.i]) + ' (row ' + p.i + ') takes from ' + quote(cd.tok[p.j]) + ' (column ' + p.j + ')']);
      });
      cv.addEventListener('pointerleave', hideTip);
    });
    box.insertBefore(grid, box.firstChild);
    function draw() {
      cards.forEach(function (cd) {
        var w = cd.cv.parentNode.clientWidth;
        drawMatrix(cd.cv, cd.M, w, { max: cd.max, causal: cd.causal, hole: '#000' });
      });
    }
    var ro = new ResizeObserver(draw);
    ro.observe(grid);
  }

  // ================================================================= bench
  var PRESETS = [
    { id: 'full', label: 'Exact attention', cfg: {} },
    { id: 'window', label: 'Sliding window 8', cfg: { struct: { mode: 'window', w: 8 } } },
    { id: 'stream', label: 'StreamingLLM 4 + 8', cfg: { seq: { mode: 'stream', sink: 4, window: 8 } } },
    { id: 'h2o', label: 'H2O 20%', cfg: { seq: { mode: 'h2o', budget: 0.2 } } },
    { id: 'lingua', label: 'Prompt compression 50%', cfg: { seq: { mode: 'compress', keep: 0.5 } } },
    { id: 'linear', label: 'Linear attention, rank 8', cfg: { struct: { mode: 'lowrank', r: 8 } } },
    { id: 'ssd', label: 'Decay + rank 8 (SSD-like)', cfg: { struct: { mode: 'decay', r: 8 } } },
    { id: 'kivi', label: '2-bit KV cache', cfg: { bits: 2, keepSink: true } },
    { id: 'ternary', label: 'Ternary KV', cfg: { bits: 1.58 } }
  ];
  var SEQ_MODES = [
    { id: 'none', label: 'Untouched' },
    { id: 'compress', label: 'Compress prompt' },
    { id: 'merge', label: 'Merge tokens' },
    { id: 'stream', label: 'Sinks + window' },
    { id: 'h2o', label: 'Heavy hitters' }
  ];
  var STR_MODES = [
    { id: 'dense', label: 'Dense' },
    { id: 'window', label: 'Banded' },
    { id: 'lowrank', label: 'Low rank' },
    { id: 'decay', label: 'Decay + low rank' },
    { id: 'toeplitz', label: 'Toeplitz' }
  ];
  var BITS = [16, 8, 4, 3, 2, 1.58];
  var RANKS = [1, 2, 4, 8, 16];

  function defaults() {
    return {
      seq: { mode: 'none', keep: 0.5, merge: 0.2, sink: 4, window: 8, budget: 0.2 },
      struct: { mode: 'dense', w: 8, r: 8 },
      bits: 16, keepSink: false
    };
  }
  function applyPreset(state, cfg) {
    var d = defaults();
    state.seq = Object.assign(d.seq, cfg.seq || {});
    state.struct = Object.assign(d.struct, cfg.struct || {});
    state.bits = cfg.bits || 16;
    state.keepSink = !!cfg.keepSink;
  }

  function benchFigure(D, heads) {
    var box = $('#mx-bench');
    if (!box) return null;
    var G = D.gpt2, L = G.tokens.length;
    var lastMatrix = G.tokens.lastIndexOf(' matrix');
    var state = defaults();
    state.head = 1; state.row = lastMatrix; state.col = null;

    var saved = window.claude && window.claude.hot && window.claude.hot.data;
    if (saved && saved.seq) Object.assign(state, saved);

    // ---- build controls
    var headBar = $('.mx-heads', box), presetBar = $('.mx-presets', box);
    G.heads.forEach(function (h, k) {
      var b = el('button', 'mx-chip', h.name);
      b.type = 'button'; b.dataset.k = k;
      b.title = 'GPT-2 layer ' + h.layer + ', head ' + h.head;
      b.addEventListener('click', function () { state.head = k; update(); });
      headBar.appendChild(b);
    });
    PRESETS.forEach(function (p) {
      var b = el('button', 'mx-chip', p.label);
      b.type = 'button';
      b.addEventListener('click', function () { applyPreset(state, p.cfg); update(); });
      presetBar.appendChild(b);
    });

    function segmented(container, items, get, set) {
      items.forEach(function (it) {
        var b = el('button', 'mx-seg', it.label);
        b.type = 'button'; b.dataset.v = it.id;
        b.addEventListener('click', function () { set(it.id); update(); });
        container.appendChild(b);
      });
      return function () {
        $$('button', container).forEach(function (b) {
          var on = String(get()) === b.dataset.v;
          b.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
      };
    }
    var syncSeq = segmented($('#mx-seq-mode'), SEQ_MODES, function () { return state.seq.mode; }, function (v) { state.seq.mode = v; });
    var syncStr = segmented($('#mx-str-mode'), STR_MODES, function () { return state.struct.mode; }, function (v) { state.struct.mode = v; });
    var syncBits = segmented($('#mx-bits'), BITS.map(function (b) { return { id: String(b), label: b === 1.58 ? '1.58 (ternary)' : String(b) }; }),
      function () { return state.bits; }, function (v) { state.bits = parseFloat(v); });

    var seqP = $('#mx-seq-param'), seqP2 = $('#mx-seq-param2'), strP = $('#mx-str-param');
    var seqOut = $('#mx-seq-out'), seqOut2 = $('#mx-seq-out2'), strOut = $('#mx-str-out');
    var sinkBox = $('#mx-keep-sink');
    seqP.addEventListener('input', function () {
      var v = +seqP.value, m = state.seq.mode;
      if (m === 'compress') state.seq.keep = v / 100;
      else if (m === 'merge') state.seq.merge = v / 100;
      else if (m === 'stream') state.seq.window = v;
      else if (m === 'h2o') state.seq.budget = v / 100;
      schedule();
    });
    seqP2.addEventListener('input', function () { state.seq.sink = +seqP2.value; schedule(); });
    strP.addEventListener('input', function () {
      var v = +strP.value;
      if (state.struct.mode === 'window') state.struct.w = v; else state.struct.r = RANKS[v];
      schedule();
    });
    sinkBox.addEventListener('change', function () { state.keepSink = sinkBox.checked; update(); });

    function syncParams() {
      var m = state.seq.mode, row = $('#mx-seq-row'), row2 = $('#mx-seq-row2'), lab = $('#mx-seq-label');
      row.hidden = m === 'none'; row2.hidden = m !== 'stream';
      if (m === 'compress') { setRange(seqP, 10, 100, 5, Math.round(state.seq.keep * 100)); lab.textContent = 'Tokens kept'; seqOut.textContent = Math.round(state.seq.keep * 100) + '%'; }
      if (m === 'merge') { setRange(seqP, 0, 45, 5, Math.round(state.seq.merge * 100)); lab.textContent = 'Tokens merged away'; seqOut.textContent = Math.round(state.seq.merge * 100) + '%'; }
      if (m === 'stream') { setRange(seqP, 1, 60, 1, state.seq.window); lab.textContent = 'Recent window'; seqOut.textContent = state.seq.window + ' tokens'; }
      if (m === 'h2o') { setRange(seqP, 5, 100, 5, Math.round(state.seq.budget * 100)); lab.textContent = 'Cache budget'; seqOut.textContent = Math.round(state.seq.budget * 100) + '% of tokens'; }
      setRange(seqP2, 0, 8, 1, state.seq.sink); seqOut2.textContent = state.seq.sink === 1 ? '1 token' : state.seq.sink + ' tokens';
      var s = state.struct.mode, srow = $('#mx-str-row'), slab = $('#mx-str-label');
      srow.hidden = !(s === 'window' || s === 'lowrank' || s === 'decay');
      if (s === 'window') { setRange(strP, 1, 60, 1, state.struct.w); slab.textContent = 'Band width'; strOut.textContent = state.struct.w + ' tokens'; }
      else { setRange(strP, 0, RANKS.length - 1, 1, Math.max(0, RANKS.indexOf(state.struct.r))); slab.textContent = 'Rank'; strOut.textContent = 'r = ' + state.struct.r; }
      sinkBox.checked = state.keepSink;
      sinkBox.disabled = state.bits >= 16;
    }
    function setRange(inp, lo, hi, step, v) {
      inp.min = lo; inp.max = hi; inp.step = step;
      if (document.activeElement !== inp) inp.value = v;
    }

    // ---- figure canvases
    var cvM = $('#mx-M'), cvV = $('#mx-V'), cvY = $('#mx-Y'), cvE = $('#mx-E');
    var strip = $('#mx-tokens'), figWrap = $('.mx-eq', box);
    var res = null, H = null, refMax = 1, vMax = 1;

    function config() {
      return { seq: state.seq, struct: state.struct, bits: state.bits, keepSink: state.keepSink };
    }

    var pending = false;
    function schedule() {
      syncParams();
      if (pending) return;
      pending = true;
      requestAnimationFrame(function () { pending = false; compute(); });
    }
    function update() { syncAll(); compute(); }
    function syncAll() {
      syncSeq(); syncStr(); syncBits(); syncParams();
      $$('button', headBar).forEach(function (b) { b.setAttribute('aria-pressed', +b.dataset.k === state.head ? 'true' : 'false'); });
    }

    function compute() {
      H = heads[state.head];
      refMax = maxAbs(H.ref.M);
      vMax = maxAbs(H.V.map(function (r) { return r.subarray(0, 16); }));
      box.classList.add('mx-busy');
      setTimeout(function () {
        res = C.run(H, config(), H.ref);
        box.classList.remove('mx-busy');
        draw(); metrics(); tokens();
        if (window.claude && window.claude.hot && window.claude.hot.snapshot) {
          window.claude.hot.snapshot(function () {
            return { head: state.head, seq: state.seq, struct: state.struct, bits: state.bits, keepSink: state.keepSink, row: state.row };
          });
        }
        if (api.onChange) api.onChange();
      }, 0);
    }

    function removedMask() {
      return res.keep.map(function (k) { return !k; });
    }

    function draw() {
      if (!res) return;
      // M, two 16-channel strips, the error column, two operators and five gaps
      var avail = figWrap.clientWidth, narrow = avail < 560;
      var ratio = narrow ? 0.1 : 0.16;
      var side = Math.max(120, Math.floor(Math.min((avail - (narrow ? 56 : 84)) / (1 + 2.8 * ratio), 520)));
      var stripW = Math.max(narrow ? 20 : 28, Math.round(side * ratio));
      drawMatrix(cvM, res.M, side, { max: refMax, removed: removedMask(), causal: true, hole: '#000', sel: { i: state.row, j: state.col } });
      drawStrip(cvV, res.V.map(function (r, i) { return res.keep[i] ? r : null; }), stripW, side, vMax);
      drawStrip(cvY, res.Y, stripW, side, maxAbs(H.ref.Y.map(function (r) { return r.subarray(0, 16); })));
      drawErr(cvE, res.rowErr, Math.round(stripW * 0.8), side);
    }
    function drawStrip(cv, rows, w, h, max) {
      var g = sizeCanvas(cv, w, h), n = rows.length, cw = w / 16, ch = h / n;
      g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
      var pat = stripePattern(g);
      for (var i = 0; i < n; i++) {
        if (!rows[i]) { g.fillStyle = pat; g.fillRect(0, i * ch, w, ch + 0.5); continue; }
        for (var c = 0; c < 16; c++) { g.fillStyle = heat(rows[i][c], max); g.fillRect(c * cw, i * ch, cw + 0.5, ch + 0.5); }
      }
      if (state.row != null) { g.strokeStyle = 'rgba(255,255,255,0.55)'; g.strokeRect(0.5, state.row * ch + 0.5, w - 1, ch - 1); }
    }
    function drawErr(cv, errs, w, h) {
      var g = sizeCanvas(cv, w, h), n = errs.length, ch = h / n;
      g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#1e1e1e'; g.fillRect(0, 0, 1, h);
      for (var i = 0; i < n; i++) {
        if (errs[i] == null) continue;
        var e = Math.min(1, errs[i]);
        g.fillStyle = errs[i] > 1 ? '#ffffff' : '#bdbdbd';
        g.fillRect(1, i * ch + ch * 0.18, Math.max(e * (w - 2), errs[i] > 0.002 ? 1.5 : 0), ch * 0.64);
      }
    }

    function metrics() {
      var m = $('.mx-metrics', box);
      $('[data-m=err]', m).textContent = pct(res.err);
      $('[data-m=err-note]', m).textContent = res.err < 0.01 ? 'Practically exact' : res.err < 0.1 ? 'Close to the exact output' : res.err < 0.5 ? 'Noticeably different output' : 'A different output altogether';
      $('[data-m=mem]', m).textContent = pct(res.memRatio);
      $('[data-m=mem-note]', m).textContent = bytes(res.memBits) + ' of ' + bytes(2 * L * 64 * 16) + ' for this head';
      $('[data-m=mult]', m).textContent = kilo(res.mult);
      $('[data-m=mult-note]', m).textContent = kilo(res.add) + ' additions; full attention needs ' + kilo(2 * L * 64) + ' of each';
      $('.mx-summary', box).textContent = summary();
    }
    function summary() {
      var s = state.seq, st = state.struct, parts = [];
      var kept = res.keep.filter(Boolean).length;
      if (s.mode === 'compress') parts.push('The prompt keeps its ' + (kept - 1) + ' most surprising tokens and the first token: ' + (L - kept) + ' rows and columns are gone.');
      if (s.mode === 'merge') parts.push(res.merged.length + ' pairs of neighbouring keys are averaged into one cache entry each.');
      if (s.mode === 'stream') parts.push('Each query sees the first ' + s.sink + ' tokens and the last ' + s.window + '.');
      if (s.mode === 'h2o') parts.push('The cache holds ' + Math.max(2, Math.round(s.budget * L)) + ' entries: half recent, half the keys with the most attention so far.');
      if (st.mode === 'window') parts.push('Weights outside a band of ' + st.w + ' are cut, and each row is renormalised.');
      if (st.mode === 'lowrank') parts.push('M is replaced by its best causal rank-' + st.r + ' fit, the class linear attention lives in.');
      if (st.mode === 'decay') parts.push('M is replaced by its best fit of the form γ^(i−j) times rank ' + st.r + ' (best γ = ' + res.info.gamma + '), as in RetNet and Mamba-2 with a fixed decay.');
      if (st.mode === 'toeplitz') parts.push('Each diagonal of M is replaced by its average, so weights depend only on distance, as in a convolution.');
      if (state.bits < 16) parts.push('Keys and values are stored at ' + (state.bits < 2 ? '1.58 bits (ternary)' : state.bits + ' bits') + (state.keepSink ? ', except the first token' : '') + '.');
      if (!parts.length) parts.push('The exact GPT-2 head: this is the reference every other setting is measured against.');
      return parts.join(' ');
    }

    function tokens() {
      strip.textContent = '';
      var i = state.row, row = res.M[i], refRow = H.ref.M[i];
      var max = 0;
      if (row) for (var j = 0; j <= i; j++) max = Math.max(max, Math.abs(row[j]));
      var mergedWith = {};
      res.merged.forEach(function (a) { mergedWith[a] = 'start'; mergedWith[a + 1] = 'end'; });
      G.tokens.forEach(function (t, j) {
        var s = el('span', 'mx-tok', showTok(t));
        if (!res.keep[j]) s.classList.add('mx-gone');
        if (mergedWith[j]) s.classList.add('mx-merge-' + mergedWith[j]);
        if (j === i) s.classList.add('mx-q');
        if (row && j <= i && res.keep[j]) {
          var w = row[j];
          if (w) s.style.background = heat(w, max);
          if (Math.sqrt(Math.abs(w) / (max || 1)) > 0.62 && w > 0) s.classList.add('mx-dark');
          s.title = 'weight ' + w.toFixed(3) + ' (exact ' + refRow[j].toFixed(3) + ')';
        } else if (j > i) s.classList.add('mx-future');
        s.addEventListener('click', function () { state.row = j; state.col = null; draw(); tokens(); });
        strip.appendChild(s);
      });
      var cap = $('#mx-row-cap');
      cap.textContent = row
        ? 'Row ' + i + ': where the output at ' + quote(G.tokens[i]) + ' takes its value from. Brighter means more weight; click any token or row to move.'
        : 'Row ' + i + ' (' + quote(G.tokens[i]) + ') was removed by the compressor, so it has no output. Pick another token.';
    }

    // ---- canvas interaction
    function pointer(cv) {
      cv.addEventListener('pointermove', function (e) {
        if (!res) return;
        var p = cellAt(e, cv, L);
        if (!p) return hideTip();
        if (cv === cvM) {
          var r = res.M[p.i];
          if (!r || !res.keep[p.j]) return showTip(e, ['Removed', quote(G.tokens[!res.keep[p.i] ? p.i : p.j]) + ' was dropped from the prompt']);
          if (p.j > p.i) return showTip(e, ['0 (future token)', 'A causal model cannot look ahead']);
          showTip(e, [r[p.j].toFixed(3) + '  (exact ' + H.ref.M[p.i][p.j].toFixed(3) + ')',
            'Output ' + quote(G.tokens[p.i]) + ' (row ' + p.i + ') takes from ' + quote(G.tokens[p.j]) + ' (column ' + p.j + ')']);
        } else {
          var er = res.rowErr[p.i];
          showTip(e, [er == null ? 'Row removed' : pct(er) + ' error', 'Row ' + p.i + ': ' + quote(G.tokens[p.i])]);
        }
      });
      cv.addEventListener('pointerleave', hideTip);
      cv.addEventListener('click', function (e) {
        var p = cellAt(e, cv, L);
        if (!p) return;
        state.row = p.i; state.col = cv === cvM ? p.j : null;
        draw(); tokens();
      });
    }
    [cvM, cvV, cvY, cvE].forEach(pointer);
    cvM.addEventListener('keydown', function (e) {
      var d = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key];
      if (!d) return;
      e.preventDefault();
      state.row = Math.max(0, Math.min(L - 1, state.row + d[0]));
      state.col = Math.max(0, Math.min(state.row, (state.col == null ? state.row : state.col) + d[1]));
      draw(); tokens();
      var r = res.M[state.row];
      $('#mx-live').textContent = r ? 'Row ' + state.row + ' ' + G.tokens[state.row] + ', column ' + state.col + ' ' + G.tokens[state.col] + ': ' + r[state.col].toFixed(3) : 'Row removed';
    });

    var ro = new ResizeObserver(function () { draw(); });
    ro.observe(figWrap);

    var api = {
      state: state, heads: heads,
      load: function (cfg) { applyPreset(state, cfg); update(); box.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' }); },
      current: function () { return res; },
      onChange: null, update: update
    };
    update();
    return api;
  }

  // ============================================================== frontier
  function frontier(D, heads, bench) {
    var box = $('#mx-frontier');
    if (!box || !bench) return;
    var L = D.gpt2.tokens.length;
    var METHODS = [
      { lever: 0, name: 'Prompt compression', sweep: [0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9], cfg: function (v) { return { seq: { mode: 'compress', keep: v } }; }, fmt: function (v) { return 'keep ' + Math.round(v * 100) + '%'; } },
      { lever: 0, name: 'KV merging', sweep: [0.05, 0.1, 0.2, 0.3, 0.4], cfg: function (v) { return { seq: { mode: 'merge', merge: v } }; }, fmt: function (v) { return 'merge ' + Math.round(v * 100) + '%'; } },
      { lever: 0, name: 'Sinks + window', sweep: [2, 4, 8, 16, 24, 32, 48], cfg: function (v) { return { seq: { mode: 'stream', sink: 4, window: v } }; }, fmt: function (v) { return '4 sinks + ' + v; } },
      { lever: 0, name: 'Heavy hitters', sweep: [0.1, 0.2, 0.3, 0.5, 0.7, 0.9], cfg: function (v) { return { seq: { mode: 'h2o', budget: v } }; }, fmt: function (v) { return 'budget ' + Math.round(v * 100) + '%'; } },
      { lever: 1, name: 'Banded', sweep: [2, 4, 8, 16, 32, 48], cfg: function (v) { return { struct: { mode: 'window', w: v } }; }, fmt: function (v) { return 'band ' + v; } },
      { lever: 1, name: 'Low rank', sweep: [1, 2, 4, 8, 16], cfg: function (v) { return { struct: { mode: 'lowrank', r: v } }; }, fmt: function (v) { return 'rank ' + v; } },
      { lever: 1, name: 'Decay + low rank', sweep: [1, 2, 4, 8, 16], cfg: function (v) { return { struct: { mode: 'decay', r: v } }; }, fmt: function (v) { return 'rank ' + v; } },
      { lever: 1, name: 'Toeplitz', sweep: [0], cfg: function () { return { struct: { mode: 'toeplitz' } }; }, fmt: function () { return 'diagonal average'; } },
      { lever: 2, name: 'KV bits', sweep: [8, 4, 3, 2, 1.58], cfg: function (v) { return { bits: v }; }, fmt: function (v) { return v === 1.58 ? 'ternary' : v + '-bit'; } },
      { lever: 2, name: 'KV bits, sink kept', sweep: [8, 4, 3, 2, 1.58], cfg: function (v) { return { bits: v, keepSink: true }; }, fmt: function (v) { return (v === 1.58 ? 'ternary' : v + '-bit') + ', first token 16-bit'; } }
    ];
    var LEVERS = [
      { name: 'Change the sequence', color: SEQ },
      { name: 'Structure the matrix', color: STR },
      { name: 'Cut the bits', color: NUM }
    ];
    var DASH = ['', '6 4', '2 4', '10 4 2 4'];
    var cache = {}, panels = [], table = $('#mx-frontier-table');

    var wrap = el('div', 'mx-panels');
    LEVERS.forEach(function (lv, k) {
      var p = el('div', 'mx-panel');
      var h = el('h4', 'mx-ptitle');
      var dot = el('span', 'mx-dot'); dot.style.background = lv.color;
      h.appendChild(dot); h.appendChild(document.createTextNode(lv.name));
      p.appendChild(h);
      var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('class', 'mx-svg');
      svg.setAttribute('role', 'img');
      svg.setAttribute('aria-label', lv.name + ': output error against cache size for each method, on the selected head.');
      p.appendChild(svg);
      wrap.appendChild(p);
      panels.push(svg);
    });
    var note = el('p', 'mx-fnote', 'Measuring…');
    box.insertBefore(note, box.firstChild);
    box.insertBefore(wrap, note);

    function measure(k, done) {
      if (cache[k]) return done(cache[k]);
      var H = heads[k], out = [], m = 0;
      function step() {
        var M = METHODS[m];
        var pts = M.sweep.map(function (v) {
          var c = M.cfg(v), d = defaults();
          var cfg = { seq: Object.assign(d.seq, c.seq || {}), struct: Object.assign(d.struct, c.struct || {}), bits: c.bits || 16, keepSink: !!c.keepSink };
          var r = C.run(H, cfg, H.ref);
          return { x: r.memRatio, y: r.err, label: M.fmt(v), cfg: c };
        });
        out.push({ method: M, pts: pts });
        m++;
        if (m < METHODS.length) setTimeout(step, 0);
        else { cache[k] = out; done(out); }
      }
      setTimeout(step, 0);
    }

    var XMIN = 0.005, XMAX = 1, YMAX = 1.2;
    function render() {
      var k = bench.state.head;
      measure(k, function (series) {
        if (k !== bench.state.head) return;
        var cur = bench.current();
        panels.forEach(function (svg, lv) { drawPanel(svg, series.filter(function (s) { return s.method.lever === lv; }), LEVERS[lv].color, cur); });
        var h = D.gpt2.heads[k];
        note.textContent = 'Measured on GPT-2 layer ' + h.layer + ', head ' + h.head + ' (the ' + h.name + '). Error is the distance from the exact head output, as a share of its size; points above 120% sit on the top edge. The ring is the setting now in the bench. Click any point to load it.';
        fillTable(series);
      });
    }

    function drawPanel(svg, series, color, cur) {
      var W = svg.parentNode.clientWidth, Hh = Math.max(220, Math.min(300, W * 0.82));
      var ml = 58, mr = 14, mt = 12, mb = 38, w = W - ml - mr, h = Hh - mt - mb;
      svg.setAttribute('width', W); svg.setAttribute('height', Hh);
      svg.setAttribute('viewBox', '0 0 ' + W + ' ' + Hh);
      while (svg.firstChild) svg.removeChild(svg.firstChild);
      var X = function (v) { return ml + (Math.log(Math.max(XMIN, Math.min(XMAX, v))) - Math.log(XMIN)) / (Math.log(XMAX) - Math.log(XMIN)) * w; };
      var Y = function (v) { return mt + h - Math.min(YMAX, v) / YMAX * h; };
      var NS = 'http://www.w3.org/2000/svg';
      function add(tag, attrs, parent) {
        var e = document.createElementNS(NS, tag);
        for (var a in attrs) e.setAttribute(a, attrs[a]);
        (parent || svg).appendChild(e);
        return e;
      }
      [0, 0.25, 0.5, 0.75, 1].forEach(function (t) {
        add('line', { x1: ml, x2: ml + w, y1: Y(t), y2: Y(t), class: t === 0 ? 'mx-base' : 'mx-grid' });
        var tx = add('text', { x: ml - 6, y: Y(t) + 4, class: 'mx-tick', 'text-anchor': 'end' }); tx.textContent = Math.round(t * 100) + '%';
      });
      [0.01, 0.03, 0.1, 0.3, 1].forEach(function (t) {
        add('line', { x1: X(t), x2: X(t), y1: mt, y2: mt + h, class: 'mx-grid' });
        var tx = add('text', { x: X(t), y: mt + h + 16, class: 'mx-tick', 'text-anchor': 'middle' }); tx.textContent = (t * 100) + '%';
      });
      var xl = add('text', { x: ml + w / 2, y: Hh - 4, class: 'mx-axis', 'text-anchor': 'middle' }); xl.textContent = 'Cache or state, share of full';
      var yl = add('text', { x: 12, y: mt + h / 2, class: 'mx-axis', 'text-anchor': 'middle', transform: 'rotate(-90 12 ' + (mt + h / 2) + ')' }); yl.textContent = 'Output error';

      var labels = [];
      series.forEach(function (s, si) {
        var pts = s.pts.slice().sort(function (a, b) { return a.x - b.x; });
        if (pts.length > 1) {
          add('polyline', {
            points: pts.map(function (p) { return X(p.x) + ',' + Y(p.y); }).join(' '),
            fill: 'none', stroke: color, 'stroke-width': 2, 'stroke-dasharray': DASH[si % DASH.length], 'stroke-linejoin': 'round', opacity: 0.9
          });
        }
        pts.forEach(function (p) {
          var g = add('g', { class: 'mx-pt', tabindex: 0, role: 'button', 'aria-label': s.method.name + ', ' + p.label + ': error ' + pct(p.y) + ', cache ' + pct(p.x) });
          add('circle', { cx: X(p.x), cy: Y(p.y), r: 12, fill: 'transparent' }, g);
          add('circle', { cx: X(p.x), cy: Y(p.y), r: 4, fill: color, stroke: '#000', 'stroke-width': 2 }, g);
          if (p.y > YMAX) add('path', { d: 'M' + (X(p.x) - 4) + ',' + (Y(p.y) - 6) + 'l4,-5l4,5', fill: color }, g);
          var tipLines = [pct(p.y) + ' error · ' + pct(p.x) + ' cache', s.method.name + ', ' + p.label];
          g.addEventListener('pointermove', function (e) { showTip(e, tipLines); });
          g.addEventListener('pointerleave', hideTip);
          g.addEventListener('focus', function () { var b = g.getBoundingClientRect(); showTip({ clientX: b.right, clientY: b.top }, tipLines); });
          g.addEventListener('blur', hideTip);
          var go = function () { hideTip(); bench.load(p.cfg); };
          g.addEventListener('click', go);
          g.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
        });
        var anchor = pts[0];
        labels.push({ x: X(anchor.x), y: Y(anchor.y), text: s.method.name });
      });
      // labels: next to each line's leftmost point, nudged apart vertically
      labels.sort(function (a, b) { return a.y - b.y; });
      for (var i = 1; i < labels.length; i++) if (labels[i].y - labels[i - 1].y < 15) labels[i].y = labels[i - 1].y + 15;
      labels.forEach(function (lb) {
        var right = lb.x < ml + w * 0.55;
        var t = add('text', { x: lb.x + (right ? 9 : -9), y: Math.max(mt + 10, Math.min(mt + h - 4, lb.y - 7)), class: 'mx-dlabel', 'text-anchor': right ? 'start' : 'end' });
        t.textContent = lb.text;
      });
      if (cur && isFinite(cur.err)) {
        add('circle', { cx: X(cur.memRatio), cy: Y(cur.err), r: 8, fill: 'none', stroke: '#fff', 'stroke-width': 2, class: 'mx-ring' });
      }
    }

    function fillTable(series) {
      if (!table) return;
      var tb = $('tbody', table);
      tb.textContent = '';
      series.forEach(function (s) {
        s.pts.forEach(function (p) {
          var tr = el('tr');
          [LEVERS[s.method.lever].name, s.method.name, p.label, pct(p.x), pct(p.y)].forEach(function (v) { tr.appendChild(el('td', null, v)); });
          tb.appendChild(tr);
        });
      });
    }

    bench.onChange = render;
    var ro = new ResizeObserver(function () { render(); });
    ro.observe(wrap);
    render();
  }

  // ===================================================== weights & adder
  function weights(D) {
    var W = D.weights;
    var bars = $('#mx-wbits');
    if (bars) {
      var max = 0.8;
      var bar = function (label, err, cls) {
        var row = el('div', 'mx-bar' + (cls ? ' ' + cls : ''));
        row.appendChild(el('span', 'mx-bar-l', label));
        var track = el('span', 'mx-bar-t'), fill = el('span', 'mx-bar-f');
        fill.style.width = Math.min(100, err / max * 100) + '%';
        track.appendChild(fill);
        row.appendChild(track);
        row.appendChild(el('span', 'mx-bar-v', pct(err)));
        bars.appendChild(row);
      };
      bars.appendChild(el('div', 'mx-bar-h', 'Rounded to a grid (multiplies)'));
      W.bits.forEach(function (b) { bar(b.bits === 1.58 ? 'Ternary, 1.58 bits' : b.label, b.err); });
      if (W.shiftadd) {
        bars.appendChild(el('div', 'mx-bar-h', 'Binary codes × powers of two (shifts and adds)'));
        W.shiftadd.slice().reverse().forEach(function (b) { bar(b.bits + '-bit shift-add', b.err_shift, 'mx-bar-alt'); });
      }
    }
    var add = $('#mx-adder');
    if (!add) return;
    var x = W.demo.x, T = W.demo.T, g = W.demo.gamma, nOut = T[0].length;
    var sel = 0;
    var tbl = el('table', 'mx-adder-t');
    var thead = el('thead'), hr = el('tr');
    hr.appendChild(el('th', null, 'Input x'));
    for (var o = 0; o < nOut; o++) {
      var th = el('th');
      var b = el('button', 'mx-seg', 'y' + (o + 1));
      b.type = 'button'; b.dataset.o = o;
      b.addEventListener('click', function () { sel = +this.dataset.o; paint(); });
      th.appendChild(b); hr.appendChild(th);
    }
    thead.appendChild(hr); tbl.appendChild(thead);
    var tbody = el('tbody');
    x.forEach(function (v, i) {
      var tr = el('tr');
      tr.appendChild(el('td', 'mx-num', (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(2)));
      T[i].forEach(function (t, o) {
        var td = el('td', 'mx-w', t > 0 ? '+1' : t < 0 ? '−1' : '0');
        td.dataset.o = o; td.dataset.t = t;
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    });
    tbl.appendChild(tbody);
    var scroller = el('div', 'mx-scroll');
    scroller.appendChild(tbl);
    add.appendChild(scroller);
    var out = el('p', 'mx-expr');
    add.appendChild(out);
    var cnt = el('p', 'mx-count');
    add.appendChild(cnt);

    function paint() {
      $$('th .mx-seg', tbl).forEach(function (b) { b.setAttribute('aria-pressed', +b.dataset.o === sel ? 'true' : 'false'); });
      $$('td.mx-w', tbl).forEach(function (td) {
        td.classList.toggle('mx-on', +td.dataset.o === sel);
        td.classList.toggle('mx-plus', +td.dataset.o === sel && td.dataset.t === '1');
        td.classList.toggle('mx-minus', +td.dataset.o === sel && td.dataset.t === '-1');
      });
      var terms = [], sum = 0, adds = -1;
      x.forEach(function (v, i) {
        var t = T[i][sel];
        if (!t) return;
        var mag = Math.abs(v).toFixed(2);
        terms.push((t > 0 ? '+ ' : '− ') + (v < 0 ? '(−' + mag + ')' : mag));
        sum += t * v; adds++;
      });
      var expr = terms.join(' ').replace(/^\+ /, '');
      out.textContent = 'y' + (sel + 1) + ' = γ × ( ' + (expr || '0') + ' ) = ' + g.toFixed(3) + ' × ' + sum.toFixed(2) + ' = ' + (g * sum).toFixed(3);
      cnt.textContent = 'This output costs ' + Math.max(0, adds) + ' additions and 1 multiplication (the shared scale γ). With 16-bit weights it would cost ' + x.length + ' multiplications and ' + (x.length - 1) + ' additions.';
    }
    paint();
  }
  // =========================================================== shift-add
  function shiftAdd(D) {
    var box = $('#mx-shiftadd'), S = D.weights.shift_demo;
    if (!box || !S) return;
    var n = S.x.length, q = S.b.length;
    var alpha = S.scales.map(function (ts) { return ts.reduce(function (a, t) { return a + t[0] * Math.pow(2, t[1]); }, 0); });
    var what = function (ts) {
      return ts.map(function (t, k) { return (k ? (t[0] > 0 ? ' + ' : ' − ') : (t[0] > 0 ? '' : '−')) + '2^' + t[1]; }).join('');
    };
    var shiftTxt = function (ts) {
      return ts.map(function (t) { return (t[0] > 0 ? '+' : '−') + '(s >> ' + (-t[1]) + ')'; }).join(' ');
    };
    var tbl = el('table', 'mx-adder-t mx-sa-t');
    var hr = el('tr');
    ['Input x', 'Weight w', 'b₁', 'b₂', 'b₃', 'Code ŵ'].slice(0, 2 + q + 1).forEach(function (h) { hr.appendChild(el('th', null, h)); });
    var thead = el('thead'); thead.appendChild(hr); tbl.appendChild(thead);
    var tb = el('tbody');
    var exact = 0, coded = 0;
    for (var j = 0; j < n; j++) {
      var tr = el('tr'), what2 = 0;
      tr.appendChild(el('td', 'mx-num', S.x[j].toFixed(2)));
      tr.appendChild(el('td', 'mx-num', S.w[j].toFixed(3)));
      for (var i = 0; i < q; i++) {
        var bij = S.b[i][j];
        tr.appendChild(el('td', 'mx-w ' + (bij > 0 ? 'mx-plus' : 'mx-minus'), bij > 0 ? '+1' : '−1'));
        what2 += alpha[i] * bij;
      }
      tr.appendChild(el('td', 'mx-num', what2.toFixed(3)));
      exact += S.x[j] * S.w[j]; coded += S.x[j] * what2;
      tb.appendChild(tr);
    }
    tbl.appendChild(tb);
    var sc = el('div', 'mx-scroll'); sc.appendChild(tbl); box.appendChild(sc);

    var steps = el('ol', 'mx-steps');
    var total = 0;
    for (var i2 = 0; i2 < q; i2++) {
      var key = S.b[i2].map(function (b) { return b > 0 ? '1' : '0'; }).join('');
      var part = 0;
      for (var j2 = 0; j2 < n; j2++) part += S.b[i2][j2] * S.x[j2];
      total += alpha[i2] * part;
      steps.appendChild(el('li', null,
        'Plane ' + (i2 + 1) + ': key ' + key + ' (' + parseInt(key, 2) + ') looks up s = ' + part.toFixed(3) +
        '; scale ' + what(S.scales[i2]) + ' is ' + shiftTxt(S.scales[i2]) + ' = ' + (alpha[i2] * part).toFixed(4)));
    }
    box.appendChild(steps);
    var shifts = S.scales.reduce(function (a, t) { return a + t.length; }, 0);
    var adds = shifts - 1;
    box.appendChild(el('p', 'mx-expr', 'Sum = ' + total.toFixed(4) + ', exactly x · ŵ (' + coded.toFixed(4) + ').'));
    box.appendChild(el('p', 'mx-count', 'With the original weights, x · w = ' + exact.toFixed(4) + '. These eight terms nearly cancel, so small errors in each weight look large here; over the whole matrix the 3-bit error is the ' + pct(D.weights.shiftadd.filter(function (r) { return r.bits === q; })[0].err_shift) + ' shown in the bars above.'));
    box.appendChild(el('p', 'mx-count', q + ' lookups, ' + shifts + ' shifts and ' + adds + ' additions, with no multiplications. The table of all 256 signed sums of these 8 inputs is built once and shared by every output column and bit plane.'));
  }

  // ============================================================= experts
  function experts(D) {
    var box = $('#mx-experts'), E = D.moe;
    if (!box || !E) return;
    var P = E.probs.map(function (p) { return C.unpack(p); });   // each L x E
    var L = E.tokens.length, nE = E.experts;
    var wrap = el('div', 'mx-moe');
    var canv = [];
    P.forEach(function (R, k) {
      var f = el('div', 'mx-moe-row');
      f.appendChild(el('span', 'mx-moe-l', 'Layer ' + E.layers[k]));
      var cv = el('canvas', 'mx-moe-c');
      cv.setAttribute('role', 'img');
      cv.setAttribute('aria-label', 'Router choices in layer ' + E.layers[k] + ': one of ' + nE + ' experts per token.');
      f.appendChild(cv);
      var load = new Array(nE).fill(0);
      R.forEach(function (r) { var b = 0; for (var e = 1; e < nE; e++) if (r[e] > r[b]) b = e; load[b]++; });
      var lc = el('span', 'mx-moe-load', 'busiest expert: ' + Math.max.apply(null, load) + ' of ' + L + ' tokens; idle experts: ' + load.filter(function (x) { return !x; }).length);
      f.appendChild(lc);
      wrap.appendChild(f);
      canv.push({ cv: cv, R: R });
      cv.addEventListener('pointermove', function (e) {
        var b = cv.getBoundingClientRect();
        var t = Math.floor((e.clientX - b.left) / b.width * L), ex = Math.floor((e.clientY - b.top) / b.height * nE);
        if (t < 0 || t >= L || ex < 0 || ex >= nE) return hideTip();
        var r = R[t], best = 0;
        for (var z = 1; z < nE; z++) if (r[z] > r[best]) best = z;
        showTip(e, [pct(r[ex], 0) + ' router weight' + (ex === best ? ', chosen' : ''),
          quote(E.tokens[t]) + ' → expert ' + (ex + 1) + ' in layer ' + E.layers[k] + (ex === best ? '' : '; it went to expert ' + (best + 1))]);
        hover = t; draw();
      });
      cv.addEventListener('pointerleave', function () { hideTip(); hover = null; draw(); });
    });
    box.insertBefore(wrap, box.firstChild);
    var hover = null;
    function draw() {
      var w = wrap.clientWidth - 80;
      canv.forEach(function (c) {
        var cw = Math.max(240, w), cell = cw / L, h = Math.max(48, Math.min(96, cell * nE * 1.4));
        var g = sizeCanvas(c.cv, cw, h), ch = h / nE;
        g.fillStyle = '#000'; g.fillRect(0, 0, cw, h);
        c.R.forEach(function (r, t) {
          var best = 0;
          for (var e = 1; e < nE; e++) if (r[e] > r[best]) best = e;
          for (var e2 = 0; e2 < nE; e2++) {
            g.fillStyle = e2 === best ? heat(r[e2], 1) : heat(r[e2] * 0.25, 1);
            if (e2 !== best && r[e2] < 0.02) g.fillStyle = '#0d0f09';
            g.fillRect(t * cell + 0.5, e2 * ch + 0.5, Math.max(1, cell - 1), ch - 1);
          }
        });
        if (hover != null) { g.strokeStyle = '#fff'; g.lineWidth = 1; g.strokeRect(hover * cell + 0.5, 0.5, cell - 1, h - 1); }
      });
    }
    var ro = new ResizeObserver(draw);
    ro.observe(wrap);
  }
  // ============================================================ channels
  function u8(p) {
    var bin = atob(p.b64), a = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
    var rows = [], n = p.shape[1];
    for (var r = 0; r < p.shape[0]; r++) {
      var row = new Array(n);
      for (var c = 0; c < n; c++) row[c] = a[r * n + c] / 255;
      rows.push(row);
    }
    return rows;
  }

  function channels(D) {
    var box = $('#mx-channels'), M = D.mlp;
    if (!box || !M) return;
    var toks = D.gpt2.tokens, L = toks.length, nU = M.hidden;
    var shown = M.layers.filter(function (l) { return l.units; }).map(function (l) {
      return { l: l, gate: u8(l.gate), ctx: u8(l.ctx_pct) };
    });
    var st = { li: 2, ki: M.keep.indexOf(0.3), mode: 'ctx', hover: null };
    var CTX = '#b5e853', STA = '#9a9a9a';

    var ctl = el('div', 'mx-ch-ctl');
    var r1 = el('div', 'mx-row'); r1.appendChild(el('span', 'mx-ch-lab', 'Layer'));
    var layerBtns = shown.map(function (s, i) {
      var b = el('button', 'mx-chip', String(s.l.layer)); b.type = 'button';
      b.addEventListener('click', function () { st.li = i; update(); });
      r1.appendChild(b); return b;
    });
    var r2 = el('div', 'mx-row'); r2.appendChild(el('span', 'mx-ch-lab', 'Drop'));
    var modeBtns = [['ctx', 'Per token (contextual)'], ['static', 'Same units for all (static)']].map(function (m) {
      var b = el('button', 'mx-seg', m[1]); b.type = 'button';
      b.addEventListener('click', function () { st.mode = m[0]; update(); });
      r2.appendChild(b); b.dataset.v = m[0]; return b;
    });
    var prm = el('div', 'mx-param');
    var lab = el('label'); lab.appendChild(el('span', null, 'Hidden units kept'));
    var out = el('output'); lab.appendChild(out); prm.appendChild(lab);
    var rng = el('input'); rng.type = 'range'; rng.min = 0; rng.max = M.keep.length - 1; rng.step = 1; rng.value = st.ki;
    rng.setAttribute('aria-label', 'Share of hidden units kept');
    rng.addEventListener('input', function () { st.ki = +rng.value; update(); });
    prm.appendChild(rng);
    ctl.appendChild(r1); ctl.appendChild(r2); ctl.appendChild(prm);

    var grid = el('div', 'mx-ch-grid');
    var left = el('div', 'mx-ch-left'), right = el('div', 'mx-ch-right');
    var cv = el('canvas', 'mx-ch-c'); cv.setAttribute('role', 'img');
    left.appendChild(cv);
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'mx-svg'); svg.setAttribute('role', 'img');
    right.appendChild(svg);
    grid.appendChild(left); grid.appendChild(right);
    var mets = el('div', 'mx-metrics');
    var mk = function (name) {
      var m = el('div', 'mx-metric'); m.appendChild(el('span', 'mx-mname', name));
      var b = el('b'); m.appendChild(b); var sub = el('span'); m.appendChild(sub); mets.appendChild(m);
      return { b: b, sub: sub };
    };
    var mC = mk('Error, per-token choice'), mS = mk('Error, fixed choice'), mG = mk('Gates nearly shut');
    box.insertBefore(mets, box.firstChild);
    box.insertBefore(grid, mets);
    box.insertBefore(ctl, grid);

    function kept(s, t, j) {
      var k = M.keep[st.ki];
      if (k >= 1) return true;
      return (st.mode === 'ctx' ? s.ctx[t][j] : s.l.static_pct[j]) >= 1 - k;
    }

    function drawHeat() {
      var s = shown[st.li], U = s.l.units.length, rows = L - 1;
      var w = Math.max(240, left.clientWidth), cell = w / U, h = Math.round(Math.min(rows * cell, 420));
      var ch = h / rows;
      var g = sizeCanvas(cv, w, h);
      g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
      for (var t = 1; t < L; t++) for (var j = 0; j < U; j++) {
        var v = s.gate[t][j], on = kept(s, t, j);
        g.fillStyle = on ? heat(Math.max(v, 0.06), 1) : (v > 0.1 ? '#1a1d16' : '#08090a');
        g.fillRect(j * cell, (t - 1) * ch, Math.max(1, cell - (cell > 4 ? 1 : 0)), Math.max(1, ch - (ch > 4 ? 1 : 0)));
      }
      if (st.hover) { g.strokeStyle = '#fff'; g.lineWidth = 1; g.strokeRect(0.5, (st.hover.t - 1) * ch + 0.5, w - 1, ch - 1); }
      cv.setAttribute('aria-label', 'GELU gates of ' + U + ' hidden units in GPT-2 layer ' + s.l.layer + ' for each token; bright cells are kept.');
      cv._dims = { cell: cell, ch: ch, U: U };
    }

    function read(e) {
      var d = cv._dims, b = cv.getBoundingClientRect(); if (!d) return;
      var j = Math.floor((e.clientX - b.left) / d.cell), t = Math.floor((e.clientY - b.top) / d.ch) + 1;
      if (j < 0 || j >= d.U || t < 1 || t >= L) return hideTip();
      var s = shown[st.li];
      st.hover = { t: t, j: j };
      showTip(e, ['gate ' + s.gate[t][j].toFixed(2) + (kept(s, t, j) ? ', kept' : ', dropped'),
        quote(toks[t]) + ', hidden unit ' + s.l.units[j] + ' of ' + nU]);
      drawHeat();
    }
    function clear() { st.hover = null; hideTip(); drawHeat(); }
    cv.addEventListener('pointermove', read);
    // A touch leaves as soon as the finger lifts, so keep a tapped cell's tip until the next tap or scroll.
    cv.addEventListener('click', read);
    cv.addEventListener('pointerleave', function (e) { if (e.pointerType !== 'touch') clear(); });
    document.addEventListener('pointerdown', function (e) { if (st.hover && e.target !== cv) clear(); });
    window.addEventListener('scroll', function () { if (st.hover) clear(); }, { passive: true });

    function drawChart() {
      var s = shown[st.li].l, NS = 'http://www.w3.org/2000/svg';
      var W = right.clientWidth, Hh = Math.max(220, Math.min(300, W * 0.8));
      var ml = 52, mr = 14, mt = 12, mb = 38, w = W - ml - mr, h = Hh - mt - mb;
      svg.setAttribute('width', W); svg.setAttribute('height', Hh); svg.setAttribute('viewBox', '0 0 ' + W + ' ' + Hh);
      svg.setAttribute('aria-label', 'Output error of layer ' + s.layer + ' against the share of hidden units kept, for per-token and fixed choices.');
      while (svg.firstChild) svg.removeChild(svg.firstChild);
      var X = function (v) { return ml + v * w; }, Y = function (v) { return mt + h - Math.min(1, v) * h; };
      function add(tag, a) { var e = document.createElementNS(NS, tag); for (var k in a) e.setAttribute(k, a[k]); svg.appendChild(e); return e; }
      [0, 0.25, 0.5, 0.75, 1].forEach(function (t) {
        add('line', { x1: ml, x2: ml + w, y1: Y(t), y2: Y(t), class: t === 0 ? 'mx-base' : 'mx-grid' });
        add('text', { x: ml - 6, y: Y(t) + 4, class: 'mx-tick', 'text-anchor': 'end' }).textContent = Math.round(t * 100) + '%';
        add('text', { x: X(t), y: mt + h + 16, class: 'mx-tick', 'text-anchor': 'middle' }).textContent = Math.round(t * 100) + '%';
      });
      add('text', { x: ml + w / 2, y: Hh - 4, class: 'mx-axis', 'text-anchor': 'middle' }).textContent = 'Hidden units kept';
      add('text', { x: 12, y: mt + h / 2, class: 'mx-axis', 'text-anchor': 'middle', transform: 'rotate(-90 12 ' + (mt + h / 2) + ')' }).textContent = 'Output error';
      [[s.err_static, STA, '6 4', 'fixed'], [s.err_ctx, CTX, '', 'per token']].forEach(function (c) {
        add('polyline', { points: M.keep.map(function (k, i) { return X(k) + ',' + Y(c[0][i]); }).join(' '), fill: 'none', stroke: c[1], 'stroke-width': 2, 'stroke-dasharray': c[2], 'stroke-linejoin': 'round' });
        var i = M.keep.indexOf(0.5);
        add('text', { x: X(0.5) + (c[3] === 'fixed' ? 8 : -4), y: Y(c[0][i]) + (c[3] === 'fixed' ? -10 : 16), 'text-anchor': c[3] === 'fixed' ? 'start' : 'end', class: 'mx-dlabel', style: 'fill:' + c[1] }).textContent = c[3];
      });
      var k = M.keep[st.ki];
      add('line', { x1: X(k), x2: X(k), y1: mt, y2: mt + h, stroke: '#fff', 'stroke-opacity': 0.35, 'stroke-dasharray': '2 3' });
      add('circle', { cx: X(k), cy: Y(s.err_ctx[st.ki]), r: 5, fill: CTX, stroke: '#000', 'stroke-width': 2 });
      add('circle', { cx: X(k), cy: Y(s.err_static[st.ki]), r: 5, fill: STA, stroke: '#000', 'stroke-width': 2 });
      var cur = st.mode === 'ctx' ? s.err_ctx[st.ki] : s.err_static[st.ki];
      add('circle', { cx: X(k), cy: Y(cur), r: 9, fill: 'none', stroke: '#fff', 'stroke-width': 2 });
    }

    function update() {
      var s = shown[st.li].l, k = M.keep[st.ki];
      layerBtns.forEach(function (b, i) { b.setAttribute('aria-pressed', i === st.li ? 'true' : 'false'); });
      modeBtns.forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.v === st.mode ? 'true' : 'false'); });
      out.textContent = pct(k, 0) + ' (' + Math.round(k * nU) + ' of ' + nU + ')';
      mC.b.textContent = pct(s.err_ctx[st.ki]); mC.sub.textContent = 'each token keeps its own top units';
      mS.b.textContent = pct(s.err_static[st.ki]); mS.sub.textContent = 'one set of units for every token';
      mG.b.textContent = pct(s.closed, 0); mG.sub.textContent = 'gate under 0.1, layer ' + s.layer;
      drawHeat(); drawChart();
    }
    new ResizeObserver(function () { drawHeat(); drawChart(); }).observe(grid);
    update();
  }
  // ============================================================ low rank
  function lowRank(D) {
    var box = $('#mx-lowrank'), M = D.mlp;
    if (!box || !M) return;
    var shown = M.layers.filter(function (l) { return l.ranks; });
    var dense = M.width * M.hidden, perRank = M.width + M.hidden;
    var cost = function (r) { return r * perRank / dense; };
    var st = { li: 2, ri: 4 };
    var CTX = '#b5e853', STA = '#9a9a9a';
    var NS = 'http://www.w3.org/2000/svg';

    var ctl = el('div', 'mx-ch-ctl');
    var r1 = el('div', 'mx-row'); r1.appendChild(el('span', 'mx-ch-lab', 'Layer'));
    var layerBtns = shown.map(function (s, i) {
      var b = el('button', 'mx-chip', String(s.layer)); b.type = 'button';
      b.addEventListener('click', function () { st.li = i; update(); });
      r1.appendChild(b); return b;
    });
    var prm = el('div', 'mx-param');
    var lab = el('label'); lab.appendChild(el('span', null, 'Rank of W₁ and W₂'));
    var out = el('output'); lab.appendChild(out); prm.appendChild(lab);
    var rng = el('input'); rng.type = 'range'; rng.min = 0; rng.max = shown[0].ranks.length - 1; rng.step = 1; rng.value = st.ri;
    rng.setAttribute('aria-label', 'Rank kept in both MLP weight matrices');
    rng.addEventListener('input', function () { st.ri = +rng.value; update(); });
    prm.appendChild(rng);
    ctl.appendChild(r1); ctl.appendChild(prm);

    var grid = el('div', 'mx-ch-grid mx-lr-grid');
    var mkPanel = function (title) {
      var p = el('div', 'mx-panel'); p.appendChild(el('h4', 'mx-ptitle', title));
      var svg = document.createElementNS(NS, 'svg'); svg.setAttribute('class', 'mx-svg'); svg.setAttribute('role', 'img');
      p.appendChild(svg); grid.appendChild(p); return svg;
    };
    var sv1 = mkPanel('How much of each weight matrix a rank captures');
    var sv2 = mkPanel('Error against compute');
    var mets = el('div', 'mx-metrics');
    var mk = function (name) {
      var m = el('div', 'mx-metric'); m.appendChild(el('span', 'mx-mname', name));
      var b = el('b'); m.appendChild(b); var sub = el('span'); m.appendChild(sub); mets.appendChild(m);
      return { b: b, sub: sub };
    };
    var mP = mk('Error, plain SVD'), mW = mk('Error, activation-aware SVD'), mC = mk('Error, per-token units');
    box.insertBefore(mets, box.firstChild);
    box.insertBefore(grid, mets);
    box.insertBefore(ctl, grid);

    function axes(svg, xmax, ymax, xlab, ylab, xfmt) {
      var W = svg.parentNode.clientWidth, Hh = Math.max(220, Math.min(300, W * 0.8));
      var ml = 52, mr = 14, mt = 12, mb = 38, w = W - ml - mr, h = Hh - mt - mb;
      svg.setAttribute('width', W); svg.setAttribute('height', Hh); svg.setAttribute('viewBox', '0 0 ' + W + ' ' + Hh);
      while (svg.firstChild) svg.removeChild(svg.firstChild);
      var X = function (v) { return ml + Math.min(xmax, v) / xmax * w; }, Y = function (v) { return mt + h - Math.min(ymax, v) / ymax * h; };
      var add = function (tag, a) { var e = document.createElementNS(NS, tag); for (var k in a) e.setAttribute(k, a[k]); svg.appendChild(e); return e; };
      [0, 0.25, 0.5, 0.75, 1].forEach(function (t) {
        add('line', { x1: ml, x2: ml + w, y1: Y(t * ymax), y2: Y(t * ymax), class: t === 0 ? 'mx-base' : 'mx-grid' });
        add('text', { x: ml - 6, y: Y(t * ymax) + 4, class: 'mx-tick', 'text-anchor': 'end' }).textContent = Math.round(t * ymax * 100) + '%';
        add('text', { x: X(t * xmax), y: mt + h + 16, class: 'mx-tick', 'text-anchor': 'middle' }).textContent = xfmt(t * xmax);
      });
      add('text', { x: ml + w / 2, y: Hh - 4, class: 'mx-axis', 'text-anchor': 'middle' }).textContent = xlab;
      add('text', { x: 12, y: mt + h / 2, class: 'mx-axis', 'text-anchor': 'middle', transform: 'rotate(-90 12 ' + (mt + h / 2) + ')' }).textContent = ylab;
      return { X: X, Y: Y, add: add, mt: mt, h: h, xmax: xmax };
    }
    function line(A, pts, color, dash, label, li, dy) {
      A.add('polyline', { points: pts.map(function (p) { return A.X(p[0]) + ',' + A.Y(p[1]); }).join(' '), fill: 'none', stroke: color, 'stroke-width': 2, 'stroke-dasharray': dash || '', 'stroke-linejoin': 'round' });
      if (label) {
        var p = pts[li], x = A.X(p[0]), endA = p[0] > 0.55 * (A.xmax || 1);
        A.add('text', { x: x + (endA ? -6 : 6), y: A.Y(p[1]) + (dy || 0), class: 'mx-dlabel', 'text-anchor': endA ? 'end' : 'start', style: 'fill:' + color }).textContent = label;
      }
    }
    function interp(xs, ys, x) {
      for (var i = 1; i < xs.length; i++) if (x <= xs[i]) { var u = (x - xs[i - 1]) / (xs[i] - xs[i - 1]); return ys[i - 1] + u * (ys[i] - ys[i - 1]); }
      return ys[ys.length - 1];
    }

    function draw() {
      var s = shown[st.li], r = s.ranks[st.ri], c = cost(r), full = M.width;
      // spectrum panel
      var A = axes(sv1, 1, 1, 'Rank kept, share of full (' + full + ')', 'Weight energy kept', function (v) { return Math.round(v * 100) + '%'; });
      sv1.setAttribute('aria-label', 'Share of squared singular values kept against rank, for W1 and W2 of GPT-2 layer ' + s.layer + '.');
      line(A, [[0, 0], [0.45, 0.45], [1, 1]], '#666', '2 4', 'flat spectrum', 1, 24);
      var s1 = [[0, 0]].concat(s.spec_w1.map(function (p) { return [p[0] / full, p[1]]; }));
      line(A, s1, STR, '');
      line(A, [[0, 0]].concat(s.spec_w2.map(function (p) { return [p[0] / full, p[1]]; })), '#f2a06b', '6 4');
      var lp = s1.filter(function (p) { return p[0] >= 0.3; })[0];
      A.add('text', { x: A.X(lp[0]) + 4, y: A.Y(lp[1]) + 20, class: 'mx-dlabel', style: 'fill:' + STR }).textContent = 'W₁ solid, W₂ dashed';
      A.add('line', { x1: A.X(r / full), x2: A.X(r / full), y1: A.mt, y2: A.mt + A.h, stroke: '#fff', 'stroke-opacity': 0.35, 'stroke-dasharray': '2 3' });
      // error panel
      var B = axes(sv2, 1, 1.2, 'MLP multiply-adds, share of full', 'Output error', function (v) { return Math.round(v * 100) + '%'; });
      sv2.setAttribute('aria-label', 'Output error of GPT-2 layer ' + s.layer + ' MLP against compute, for low rank and for dropping hidden units.');
      line(B, M.keep.map(function (k, i) { return [k, s.err_static[i]]; }), STA, '6 4', 'fixed units', 9, -8);
      line(B, M.keep.map(function (k, i) { return [k, s.err_ctx[i]]; }), CTX, '', 'per-token units', 7, 18);
      line(B, s.ranks.map(function (q, i) { return [cost(q), s.err_svd[i]]; }), STR, '2 3', 'plain SVD', 5, -8);
      line(B, s.ranks.map(function (q, i) { return [cost(q), s.err_white[i]]; }), STR, '', 'activation-aware', 8, -10);
      B.add('line', { x1: B.X(c), x2: B.X(c), y1: B.mt, y2: B.mt + B.h, stroke: '#fff', 'stroke-opacity': 0.35, 'stroke-dasharray': '2 3' });
      B.add('circle', { cx: B.X(c), cy: B.Y(s.err_white[st.ri]), r: 8, fill: 'none', stroke: '#fff', 'stroke-width': 2 });
      var ec = interp(M.keep, s.err_ctx, c);
      out.textContent = r + ' of ' + full + ' (' + pct(c, 0) + ' of the MLP\'s multiply-adds)';
      mP.b.textContent = pct(s.err_svd[st.ri]); mP.sub.textContent = 'keep the largest singular values';
      mW.b.textContent = pct(s.err_white[st.ri]); mW.sub.textContent = 'weighted by real inputs, as in SVD-LLM';
      mC.b.textContent = pct(ec); mC.sub.textContent = 'same compute, from the figure above';
      layerBtns.forEach(function (b, i) { b.setAttribute('aria-pressed', i === st.li ? 'true' : 'false'); });
    }
    function update() { draw(); }
    new ResizeObserver(draw).observe(grid);
    update();
  }
})();
