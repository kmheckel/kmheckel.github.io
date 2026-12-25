/* Homeostat figures. Needs homeostat-core.js first. No libraries.
 * Everything is simulated in the page; work is cut into slices of about 10 ms.
 */
(function () {
  'use strict';
  var H = window.Homeostat;
  if (!H) return;
  var N = H.N, INK = '#eaeaea', GREEN = '#b5e853', BLUE = '#5ea6f5', SLICE = 10;
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function commas(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, ','); }
  function fmtRate(r) { return r >= 10 ? r.toFixed(0) : r >= 1 ? r.toFixed(1) : r.toFixed(2); }
  function pct(f) { return (100 * f).toFixed(f < 0.1 || (f > 0.99 && f < 1) ? 1 : 0) + '%'; }
  function press(btns, on) { btns.forEach(function (b) { b.setAttribute('aria-pressed', b === on ? 'true' : 'false'); }); }
  function list(root, sel) { return Array.prototype.slice.call(root.querySelectorAll(sel)); }
  function svg(w, h, body, label) {
    return '<svg width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '" role="img" aria-label="' + label + '">' + body + '</svg>';
  }
  function onVisible(node, cb) {
    if (!('IntersectionObserver' in window)) { cb(true); return; }
    new IntersectionObserver(function (es) { cb(es[es.length - 1].isIntersecting); }, { rootMargin: '80px' }).observe(node);
  }
  function onWidth(node, cb) {
    var w = 0;
    window.addEventListener('resize', function () { if (node.clientWidth !== w) { w = node.clientWidth; cb(); } });
  }
  // Run work() again and again until it returns true, a slice per frame, unless a newer job replaces it.
  function chunk(owner, work, done) {
    var id = owner.job = (owner.job || 0) + 1;
    (function tick() {
      if (owner.job !== id) return;
      var t0 = performance.now(), fin = false;
      while (!fin && performance.now() - t0 < SLICE) fin = work();
      if (fin) done(); else setTimeout(tick, 4);
    })();
  }

  // ======================================================== figure 1: lead
  (function () {
    var fig = document.getElementById('hs-lead');
    if (!fig) return;
    var $ = function (s) { return fig.querySelector(s); };
    var M = 400, BPD = 5, MAX = 100000, FIRST = 10000, BINS = BPD * 5;
    var edge = []; for (var k = 0; k <= BINS; k++) edge.push(Math.round(Math.pow(10, k / BPD)));
    var binOf = new Uint8Array(MAX + 1);
    for (var t = 1, b0 = 0; t <= MAX; t++) { while (b0 < BINS - 1 && t >= edge[b0 + 1]) b0++; binOf[t] = b0; }

    var seed = 1, noise = 0.1, blame = 'all', ms, clock, age, target, counts, first, ghost, phase, playing = false, visible = false, raf = 0, hurt = 0, pending = null;

    // dials
    var dials = [];
    for (var i = 0; i < N; i++) {
      var d = el('div', 'hs-dial');
      d.innerHTML = '<svg viewBox="0 0 70 62" aria-hidden="true"><path class="hs-arc" d="M4.9 26.9 A42 42 0 0 1 65.1 26.9"/><line class="hs-lim" x1="35" y1="56" x2="3.2" y2="24.2"/><line class="hs-lim" x1="35" y1="56" x2="66.8" y2="24.2"/>' +
        '<line class="hs-needle" x1="35" y1="56" x2="35" y2="14"/><circle cx="35" cy="56" r="3" fill="#777"/></svg>';
      d.appendChild(el('span', '', 'unit ' + (i + 1)));
      $('.hs-dials').appendChild(d);
      dials.push({ box: d, n: d.querySelector('.hs-needle') });
    }
    var cells = [], wires = $('.hs-wires');
    wires.appendChild(el('span', 'hs-colh'));
    for (i = 0; i < N; i++) wires.appendChild(el('span', 'hs-colh', String(i + 1)));
    for (i = 0; i < N; i++) {
      wires.appendChild(el('span', '', String(i + 1)));
      for (var j = 0; j < N; j++) { var c = el('span'); wires.appendChild(c); cells.push(c); }
    }

    function fresh() {
      ms = [];
      for (var m = 0; m < M; m++) { var q = new H.Machine(seed * 100000 + m); q.since = 0; ms.push(q); }
      age = 0; ghost = null; phase = 'newborn'; hurt = 0;
      newCount();
    }
    function newCount() { clock = 0; target = FIRST; counts = new Float64Array(BINS); first = new Float64Array(M); pending = null; }

    // move every machine on to `to` steps since the last change, starting at machine `from`;
    // returns false if the time slice ran out first
    function advance(to, t0) {
      if (!pending) pending = { to: to, m: 0 };
      to = pending.to;
      for (; pending.m < M; pending.m++) {
        var q = ms[pending.m], t = clock;
        while (t < to) {
          t += q.coast(to - t, noise);
          if (q.bad) {
            counts[binOf[t]]++;
            if (!first[pending.m]) first[pending.m] = t;
            if (pending.m === 0) { hurt = q.bad; q.since = age + (t - clock); }
            q.rewire(q.bad, blame);
          }
        }
        if ((pending.m & 7) === 7 && performance.now() - t0 > SLICE) { pending.m++; return false; }
      }
      age += to - clock; clock = to; pending = null;
      return true;
    }

    function rates(cs, upto) {
      var out = [];
      for (var b = 0; b < BINS; b++) {
        var hi = Math.min(edge[b + 1], upto + 1);
        if (hi <= edge[b] || (hi < edge[b + 1] && hi - edge[b] < 0.3 * (edge[b + 1] - edge[b]))) break;
        out.push({ lo: edge[b], hi: hi, r: 1000 * cs[b] / M / (hi - edge[b]) });
      }
      return out;
    }
    function latest() { // the most recent stretch: the last half factor of ten that is complete
      var r = rates(counts, clock), n = r.length, a = Math.max(0, n - 2), c = 0, w = 0;
      if (clock < 20) return null;
      for (var b = a; b < n; b++) { c += counts[b]; w += r[b].hi - r[b].lo; }
      return { r: 1000 * c / M / w, lo: r[a].lo, hi: r[n - 1].hi };
    }
    function half() {
      var f = Array.prototype.filter.call(first, function (v) { return v > 0; }).sort(function (a, b) { return a - b; });
      return f.length >= M / 2 ? f[M / 2 - 1] : 0;
    }

    // The dashed line: this seed's newborns, under the noise and the rule now in force.
    var youth = {};
    function newborns() {
      var key = [seed, noise, blame].join(), nz = noise, bl = blame, sd = seed;
      function show() {
        if (phase === 'newborn' || key !== [seed, noise, blame].join()) return;
        ghost = youth[key].r; draw();
        if (clock >= target) verdict();
      }
      if (youth[key]) { show(); return; }
      var m = 0, cs = new Float64Array(BINS), f = [];
      chunk(newborns, function () {
        var q = new H.Machine(sd * 100000 + m), t = 0, seen = 0;
        while (t < FIRST) { t += q.coast(FIRST - t, nz); if (q.bad) { cs[binOf[t]]++; if (!seen) f.push(seen = t); q.rewire(q.bad, bl); } }
        return ++m === M;
      }, function () {
        f.sort(function (a, b) { return a - b; });
        youth[key] = { r: rates(cs, FIRST), half: f[M / 2 - 1] };
        show();
      });
    }

    function draw() {
      var box = $('.hs-chart'), w = box.clientWidth, h = 262, L = 46, R = 10, T = 8, B = 40;
      if (!w) return;
      var lo = -2.3, hi = 2, X = function (t) { return L + (w - L - R) * Math.log10(Math.max(1, t)) / 5; },
        Y = function (r) { return T + (h - T - B) * (hi - Math.log10(r)) / (hi - lo); }, s = '', i;
      ['100', '10', '1', '0.1', '0.01'].forEach(function (v) {
        s += '<line x1="' + L + '" x2="' + (w - R) + '" y1="' + Y(+v) + '" y2="' + Y(+v) + '" stroke="#262626"/><text x="' + (L - 6) + '" y="' + (Y(+v) + 4) + '" text-anchor="end">' + v + '</text>';
      });
      for (i = 0; i <= 5; i++) s += '<line y1="' + T + '" y2="' + (h - B) + '" x1="' + X(Math.pow(10, i)) + '" x2="' + X(Math.pow(10, i)) + '" stroke="#1c1c1c"/><text y="' + (h - B + 16) + '" x="' + X(Math.pow(10, i)) + '" text-anchor="' + (i === 5 ? 'end' : 'middle') + '">' + ['1', '10', '100', '1k', '10k', '100k'][i] + '</text>';
      s += '<text x="' + (L + (w - L - R) / 2) + '" y="' + (h - 6) + '" text-anchor="middle">' + (phase === 'newborn' ? 'age, in steps' : 'steps since you ' + phase) + '</text>';
      s += '<text x="' + (L + 6) + '" y="' + (T + 14) + '">crises per 1,000 steps, per machine</text>';
      function path(rs, attr) {
        var p = '', dots = '';
        rs.forEach(function (q) {
          if (!q.r) return;
          var x = X(Math.sqrt(q.lo * Math.max(q.lo, q.hi - 1))), y = Y(Math.max(q.r, 0.005));
          p += (p ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1); dots += '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="3" fill="' + GREEN + '"/>';
        });
        return p ? '<path d="' + p + '" fill="none" ' + attr + '/>' + (attr.indexOf('dash') < 0 ? dots : '') : '';
      }
      if (ghost) s += path(ghost, 'stroke="#9a9a9a" stroke-width="2" stroke-dasharray="5 4"');
      s += path(rates(counts, clock), 'stroke="' + GREEN + '" stroke-width="2.5"');
      var l = latest();
      box.innerHTML = svg(w, h, s, 'Line chart of crises per 1,000 steps against steps since the last change' + (l ? '. Latest rate ' + fmtRate(l.r) : ''));

      var q = ms[0];
      for (i = 0; i < N; i++) {
        var hit = hurt >> i & 1, x = hit ? 1.12 * (q.x[i] < 0 ? -1 : 1) : q.x[i];
        dials[i].n.setAttribute('transform', 'rotate(' + (45 * x).toFixed(1) + ' 35 56)');
        dials[i].box.classList.toggle('hs-hurt', !!hit);
        dials[i].box.lastChild.textContent = hit ? 'crisis!' : 'unit ' + (i + 1);
      }
      for (i = 0; i < N * N; i++) {
        var v = q.W[i], a = 0.12 + 0.88 * Math.abs(v);
        cells[i].textContent = v < 0 ? '−' : '+';
        cells[i].style.background = 'rgba(' + (v < 0 ? '94,166,245,' : '181,232,83,') + a.toFixed(2) + ')';
        cells[i].style.color = a > 0.6 ? '#0b0b0b' : INK;
      }
      $('.hs-one-note').innerHTML = '<b>' + commas(q.crises) + '</b> cris' + (q.crises === 1 ? 'is' : 'es') + ' so far. This wiring has lasted <b>' + commas(age - q.since) + '</b> steps.';

      $('.hs-s-clock').textContent = commas(clock);
      $('.hs-s-clock-l').textContent = phase === 'newborn' ? 'steps of age' : 'steps since you ' + phase;
      $('.hs-s-rate').textContent = l ? fmtRate(l.r) : '–';
      var hf = half();
      $('.hs-s-half').textContent = hf ? commas(hf) : clock >= 100 ? 'over ' + commas(clock) : '–';
      $('.hs-s-half-l').textContent = 'steps until half ' + (phase === 'newborn' ? 'had their first crisis' : 'had a crisis');
      $('.hs-k-now').textContent = phase === 'newborn' ? 'from birth' : 'since you ' + phase;
      $('.hs-k-ghost').hidden = !ghost;
      hurt = 0;
    }

    function buttons() {
      var end = clock >= target;
      $('.hs-play').textContent = playing ? 'Pause' : !end ? 'Play' : 'Run on to 100,000';
      $('.hs-play').disabled = clock >= MAX;
      $('.hs-skip').disabled = end;
      $('.hs-noise').textContent = noise > 0.15 ? 'Halve the noise again' : 'Double the noise';
    }
    function say(s) { $('.hs-status').textContent = s; }
    function verdict() {
      var l = latest(), hf = half(), y = youth[[seed, noise, blame].join()];
      if (phase === 'newborn') {
        var early = 0; for (var b = 0; b < BINS; b++) if (edge[b] >= 30 && edge[b] < 100) early += counts[b];
        early = 1000 * early / M / (100 - edge[8]);
        say('From ' + fmtRate(early) + ' crises per 1,000 steps in youth (steps ' + edge[8] + ' to 99) to ' + fmtRate(l.r) + ' now (steps ' + commas(l.lo) + ' to ' + commas(l.hi - 1) + ').');
      } else say('After you ' + phase + ', half the machines ' + (hf ? 'had a crisis within ' + commas(hf) : 'were still going without a crisis after ' + commas(clock)) + ' steps.' + (y ? ' As newborns in this noise, they took ' + commas(y.half) + '.' : ''));
    }

    function frame() {
      raf = 0;
      if (!playing || !visible) return;
      var t0 = performance.now();
      var to = Math.min(target, clock + Math.max(1, Math.floor(clock * 0.014)));
      if (advance(to, t0)) draw();
      if (clock >= target) { playing = false; buttons(); verdict(); return; }
      raf = requestAnimationFrame(frame);
    }
    function go() { if (!raf && playing && visible) raf = requestAnimationFrame(frame); }
    function finish() { // no animation: straight to the end of this run
      playing = false; if (raf) cancelAnimationFrame(raf); raf = 0;
      say('Working…'); buttons();
      var o = finish;
      chunk(o, function () { return advance(target, performance.now()); }, function () {
        if (clock < target) { finish(); return; }
        draw(); buttons(); verdict();
      });
    }
    function start() { finish.job = (finish.job || 0) + 1; if (reduce) { draw(); finish(); } else { playing = true; buttons(); go(); } }

    function settle(then) { // finish a half-done move before changing anything
      finish.job = (finish.job || 0) + 1;
      while (pending) advance(pending.to, performance.now() + 1e6);
      then();
    }
    function intervene(name, act) {
      settle(function () {
        act(); phase = name; ghost = null; newCount(); draw(); newborns();
        say('You ' + name + ' on all 400 machines at age ' + commas(age) + '.');
        start();
      });
    }
    function reset(msg) { settle(function () { fresh(); draw(); say(msg); start(); }); }

    $('.hs-play').addEventListener('click', function () {
      settle(function () {
        if (playing) { playing = false; buttons(); return; }
        if (clock >= target) { target = MAX; say('Running on to 100,000 steps.'); }
        if (reduce) finish(); else { playing = true; buttons(); go(); }
      });
    });
    $('.hs-skip').addEventListener('click', finish);
    $('.hs-restart').addEventListener('click', function () { reset('The same 400 machines, newborn again.'); });
    $('.hs-new').addEventListener('click', function () { seed++; reset('400 new machines (seed ' + seed + ').'); });
    $('.hs-reverse').addEventListener('click', function () { intervene('reversed unit 1', function () { ms.forEach(function (q) { q.reverse(0); }); }); });
    $('.hs-noise').addEventListener('click', function () {
      var up = noise < 0.15;
      intervene(up ? 'doubled the noise' : 'halved the noise', function () { noise = up ? 0.2 : 0.1; });
    });
    var segs = list(fig, '[data-blame]');
    segs.forEach(function (b) {
      b.addEventListener('click', function () { press(segs, b); blame = b.dataset.blame; reset('400 newborns. In a crisis, ' + (blame === 'all' ? 'every unit is rewired.' : 'only a unit whose needle went too far is rewired.')); });
    });

    fresh(); draw(); say('Four hundred newborn machines with random wirings.'); buttons();
    var begun = false;
    onVisible(fig, function (v) { visible = v; if (v && !begun) { begun = true; start(); } else go(); });
    onWidth(fig, draw);
  })();

  // ====================================================== figure 2: filter
  (function () {
    var fig = document.getElementById('hs-filter');
    if (!fig) return;
    var $ = function (s) { return fig.querySelector(s); };
    var M = 1000, AGES = [0, 100, 316, 1000, 3162, 10000], LO = -1.2, HI = 2.4, NB = 36;
    var cache = {}, blame = 'all', at = 5, range = $('.hs-range'), begun = false;

    function compute(mode) {
      var ms = [], a = 0, m = 0, drawn = [], snap = [], work = null;
      for (var i = 0; i < M; i++) { var q = new H.Machine(200000 + i); ms.push(q); drawn.push(q.W.slice()); }
      function take(k) { return { now: ms.map(function (q) { return q.W.slice(); }), drawn: drawn.slice(-M) }; }
      snap.push(take(0));
      // Machines run one at a time inside each stretch, so the "last drawn" list is ordered by step at the end.
      var log = [];
      chunk(compute, function () {
        if (a === AGES.length - 1) {
          // growth rates, a few at a time
          if (!work) work = { k: 0, j: 0 };
          var s = snap[work.k], W = work.j < M ? s.now[work.j] : s.drawn[work.j - M];
          (work.j < M ? s.now : s.drawn)[work.j % M] = H.growth(W);
          if (++work.j >= M + s.drawn.length) { work.j = 0; work.k++; }
          return work.k >= snap.length;
        }
        var from = AGES[a], to = AGES[a + 1], q = ms[m], t = from;
        while (t < to) { t += q.coast(to - t, 0.1); if (q.bad) { q.rewire(q.bad, mode); log.push({ t: t, W: q.W.slice() }); } }
        if (++m === M) { log.sort(function (p, r) { return p.t - r.t; }); log = log.slice(-M); drawn = log.map(function (e) { return e.W; }); m = 0; a++; snap.push(take(a)); }
        return false;
      }, function () { cache[mode] = snap; draw(); });
    }

    function draw() {
      $('.hs-age-out').textContent = commas(AGES[at]) + ' steps';
      range.setAttribute('aria-valuetext', commas(AGES[at]) + ' steps');
      if (!cache[blame]) { $('.hs-status').textContent = 'Running 1,000 machines for 10,000 steps…'; if (begun) compute(blame); return; }
      var s = cache[blame][at], box = $('.hs-hists'), w = box.clientWidth, ph = 128, gap = 26, L = 8, R = 8, h = 2 * (ph + gap) + 26;
      var X = function (g) { return L + (w - L - R) * (g - LO) / (HI - LO); }, out = '', share = [];
      [['In service at this age', s.now, GREEN], [at ? 'Just drawn as replacements' : 'First wirings, just drawn', s.drawn, BLUE]].forEach(function (p, k) {
        var y0 = k * (ph + gap) + 20, bins = new Array(NB).fill(0), good = 0;
        p[1].forEach(function (g) { bins[Math.max(0, Math.min(NB - 1, Math.floor((g - LO) / (HI - LO) * NB)))]++; if (g < 0) good++; });
        share.push(good / p[1].length);
        out += '<rect x="' + L + '" y="' + y0 + '" width="' + (X(0) - L) + '" height="' + (ph - 14) + '" fill="#141a0c"/>';
        bins.forEach(function (c, b) {
          var bh = (ph - 16) * Math.min(1, c / p[1].length / 0.32), x = X(LO + b * (HI - LO) / NB);
          if (c) out += '<rect x="' + (x + 0.5).toFixed(1) + '" width="' + Math.max(1, (w - L - R) / NB - 1.5).toFixed(1) + '" y="' + (y0 + ph - 14 - bh).toFixed(1) + '" height="' + bh.toFixed(1) + '" fill="' + p[2] + '"/>';
        });
        out += '<line x1="' + L + '" x2="' + (w - R) + '" y1="' + (y0 + ph - 14) + '" y2="' + (y0 + ph - 14) + '" stroke="#4a4a4a"/><line x1="' + X(0) + '" x2="' + X(0) + '" y1="' + y0 + '" y2="' + (y0 + ph - 14) + '" stroke="#eaeaea" stroke-dasharray="4 4"/>' +
          '<text class="hs-t-ink" x="' + L + '" y="' + (y0 - 7) + '">' + p[0] + ': ' + pct(good / p[1].length) + ' stable</text>';
      });
      var y = 2 * (ph + gap) - 2;
      out += '<text x="' + (X(0) - 6) + '" y="' + (y + 6) + '" text-anchor="end">dies away</text><text x="' + (X(0) + 6) + '" y="' + (y + 6) + '">runs away</text>';
      [-1, 0, 1, 2].forEach(function (g) { out += '<text x="' + X(g) + '" y="' + (y + 24) + '" text-anchor="middle">' + String(g).replace('-', '−') + '</text>'; });
      box.innerHTML = svg(w, h, out, 'Two histograms of growth rate. In service: ' + pct(share[0]) + ' stable. Just drawn: ' + pct(share[1]) + ' stable.');
      $('.hs-status').textContent = 'At age ' + commas(AGES[at]) + ', ' + pct(share[0]) + ' of the wirings in service are stable, and ' + pct(share[1]) + ' of the ' + (at ? 'replacements just drawn' : 'first draws') + '.';
    }
    var segs = list(fig, '[data-blame]');
    segs.forEach(function (b) { b.addEventListener('click', function () { press(segs, b); blame = b.dataset.blame; draw(); }); });
    range.addEventListener('input', function () { at = +range.value; draw(); });
    onVisible(fig, function (v) { if (v && !begun) { begun = true; draw(); } });
    onWidth(fig, function () { if (cache[blame]) draw(); });
    draw();
  })();

  // ===================================================== figure 3: savings
  (function () {
    var fig = document.getElementById('hs-savings');
    if (!fig) return;
    var $ = function (s) { return fig.querySelector(s); };
    var V = 8, M = 200, seed = 3, len = 5000, res = null, begun = false;
    var RULES = [['all', 'Rewire everyone'], ['pain', 'Only the unit in pain'], ['book', 'Everyone, plus a notebook']];
    function run() {
      res = RULES.map(function () { return { sum: new Float64Array(V), n: 0 }; });
      var m = 0, k = 0;
      chunk(run, function () {
        var v = H.visits(RULES[k][0], seed * 100000 + m, V, len);
        for (var i = 0; i < V; i++) res[k].sum[i] += v[i];
        res[k].n++;
        if (++k === 3) { k = 0; m++; if (m % 20 === 0) draw(false); }
        return m >= M;
      }, function () { draw(true); });
    }
    function draw(done) {
      var box = $('.hs-panels');
      if (!box.children.length) RULES.forEach(function () { box.appendChild(el('div')); });
      var top = 50;
      RULES.forEach(function (r, k) {
        var d = box.children[k], w = d.clientWidth, h = 190, T = 30, B = 34, bw = w / V, s = '<text class="hs-t-ink" x="0" y="14">' + r[1] + '</text>';
        for (var i = 0; i < V; i++) {
          var a = res && res[k].n ? res[k].sum[i] / res[k].n : 0, bh = (h - T - B - 14) * Math.min(1, a / top), y = h - B - bh;
          s += '<rect x="' + (i * bw + 2) + '" y="' + y + '" width="' + (bw - 4) + '" height="' + bh + '" fill="' + (i & 1 ? BLUE : GREEN) + '"/>';
          if (a) s += '<text x="' + ((i + 0.5) * bw) + '" y="' + (y - 5) + '" text-anchor="middle">' + a.toFixed(0) + '</text>';
          s += '<text x="' + ((i + 0.5) * bw) + '" y="' + (h - B + 16) + '" text-anchor="middle">' + (i & 1 ? 'B' : 'A') + '</text>';
        }
        s += '<line x1="0" x2="' + w + '" y1="' + (h - B) + '" y2="' + (h - B) + '" stroke="#4a4a4a"/><text x="0" y="' + (h - 3) + '">visits, in order</text>';
        d.innerHTML = svg(w, h, s, r[1] + ': crises per visit ' + (res ? Array.prototype.map.call(res[k].sum, function (x) { return (x / Math.max(1, res[k].n)).toFixed(1); }).join(', ') : 'not yet computed'));
      });
      if (done) $('.hs-status').textContent = 'Average crises, first visit to A then fourth visit to A. Everyone: ' + pair(0) + '. Only the unit in pain: ' + pair(1) + '. Notebook: ' + pair(2) + '.';
      else $('.hs-status').textContent = 'Running ' + M + ' machines under each rule' + (res ? ': ' + res[0].n + ' done' : '') + '…';
    }
    function pair(k) { return (res[k].sum[0] / res[k].n).toFixed(1) + ' then ' + (res[k].sum[6] / res[k].n).toFixed(1); }
    var segs = list(fig, '[data-len]');
    segs.forEach(function (b) { b.addEventListener('click', function () { press(segs, b); len = +b.dataset.len; run(); draw(false); }); });
    $('.hs-new').addEventListener('click', function () { seed++; run(); draw(false); });
    draw(false);
    onVisible(fig, function (v) { if (v && !begun) { begun = true; run(); } });
    onWidth(fig, function () { draw(res && res[2].n === M); });
  })();
})();
