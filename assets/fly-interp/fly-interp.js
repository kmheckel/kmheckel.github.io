/* Fly-circuit figures. One file, three roles: the page, its Web Workers, and the
 * engine that _tools/fly-interp.js loads in Node. No libraries. */
(function (root) {
  'use strict';

  // ================================================================ engine
  // Shiu et al.'s leaky integrate-and-fire model: exact update of dv/dt = (g - v)/20 ms and
  // dg/dt = -g/5 ms, 0.1 ms step, 1.8 ms delay, 2.2 ms refractory (input dropped), threshold
  // 7 mV above rest. Stimulated neurons are ordinary cells, with no refractory period, that
  // get a 68.75 mV kick from a Poisson source. net = {n, ptr, post, w}, w in synapse counts.
  function sim(net, o) {
    var n = net.n, ptr = net.ptr, post = net.post, w = net.w, stim = o.stim, abl = o.abl || null;
    var wsyn = o.wsyn || 0.275, dt = o.dt || 0.1, steps = Math.round((o.ms || 1000) / dt);
    var D = Math.round(1.8 / dt), R = Math.round(2.2 / dt) - 1, thr = o.thr || null, tau = o.tau || null;
    var v = new Float64Array(n), g = new Float64Array(n), ref = new Int32Array(n);
    var es = Math.exp(-dt / 5), em = Math.exp(-dt / 20), C = 5 / 15 * (em - es);
    var act = new Int32Array(n), na = 0, on = new Uint8Array(n), isS = new Uint8Array(n);
    var q = [], qn = new Int32Array(D + 1), cnt = new Int32Array(n), i, k, t, e;
    for (i = 0; i <= D; i++) q.push(new Int32Array(n));
    var s = (Math.imul(o.seed || 1, 2654435761) + 1) >>> 0;
    function next() { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s; }
    for (k = 0; k < 8; k++) next();
    var th = Math.floor((o.rate || 150) * dt * 1e-3 * 4294967296);
    for (k = 0; k < stim.length; k++) { isS[stim[k]] = 1; on[stim[k]] = 1; act[na++] = stim[k]; }
    for (t = 1; t <= steps; t++) {
      var slot = t % (D + 1), sp = q[slot], m = 0;
      for (var a = 0; a < na; a++) {
        i = act[a];
        if (t <= ref[i]) continue;
        var e_m = em, c = C, T = 7;
        if (tau) { e_m = Math.exp(-dt / tau[i]); c = 5 / (tau[i] - 5) * (e_m - es); }
        if (thr) T = thr[i];
        var x = e_m * v[i] + c * g[i];
        v[i] = x; g[i] *= es;
        if (x > T) {
          v[i] = 0; g[i] = 0; ref[i] = t + (isS[i] ? 0 : R); sp[m++] = i; cnt[i]++;
          if (o.onSpike) o.onSpike(t, i);
        }
      }
      qn[slot] = m;
      for (k = 0; k < stim.length; k++) {
        if (next() < th) { i = stim[k]; if (o.onInput) o.onInput(t, i); if (t > ref[i]) v[i] += 68.75; }
      }
      var ds = (t + 1) % (D + 1), qd = q[ds];
      for (var j = 0; j < qn[ds]; j++) {
        var src = qd[j];
        if (abl && abl[src]) continue;
        for (e = ptr[src]; e < ptr[src + 1]; e++) {
          i = post[e];
          if (t <= ref[i] || !w[e]) continue;
          g[i] += wsyn * w[e];
          if (!on[i]) { on[i] = 1; act[na++] = i; }
        }
      }
    }
    return cnt;
  }

  // The network left when only the neurons with keep[i] = 1 can speak. A silenced neuron
  // changes nothing downstream, so dropping it gives exactly the same spikes as muting it.
  function induce(net, keep) {
    var map = new Int32Array(net.n).fill(-1), nodes = [], i, e, m = 0;
    for (i = 0; i < net.n; i++) if (keep[i]) { map[i] = nodes.length; nodes.push(i); }
    var ptr = new Int32Array(nodes.length + 1), post = [], w = [];
    for (i = 0; i < nodes.length; i++) {
      var g = nodes[i];
      for (e = net.ptr[g]; e < net.ptr[g + 1]; e++) {
        var j = map[net.post[e]];
        if (j >= 0) { post[m] = j; w[m] = net.w[e]; m++; }
      }
      ptr[i + 1] = m;
    }
    return { n: nodes.length, ptr: ptr, post: Int32Array.from(post), w: Int16Array.from(w), map: map, nodes: nodes };
  }

  function mulberry(a) {
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), a | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return (t ^ (t >>> 14)) >>> 0;
    };
  }

  // Sub-network data (sub.json) wrapped with the few operations the figures need.
  function Sub(d) {
    this.d = d;
    this.net = { n: d.n, ptr: Int32Array.from(d.ptr), post: Int32Array.from(d.post), w: Int16Array.from(d.w) };
  }
  // MN9 spikes in 1 s when only the pool neurons in `keep` (plus taste cells and MN9) can speak.
  Sub.prototype.score = function (keep, opt) {
    var d = this.d, mask = new Uint8Array(d.n), i;
    opt = opt || {};
    for (i = 0; i < keep.length; i++) mask[keep[i]] = 1;
    d.sugar.forEach(function (x) { mask[x] = 1; });
    d.bitter.forEach(function (x) { mask[x] = 1; });
    d.mn9.forEach(function (x) { mask[x] = 1; });
    var net = induce(this.net, mask);
    var stim = d.sugar.concat(opt.bitter ? d.bitter : []).map(function (x) { return net.map[x]; });
    var seeds = opt.seeds || [1, 2, 3], tot = 0;
    for (i = 0; i < seeds.length; i++) {
      var c = sim(net, { stim: stim, seed: seeds[i], wsyn: opt.wsyn, dt: opt.dt });
      tot += c[net.map[d.mn9[0]]] + c[net.map[d.mn9[1]]];
    }
    return tot / seeds.length;
  };
  // Greedy shrinking in blocks, then one at a time. Keep a removal if MN9 stays at or
  // above 80% of the whole brain's count. The shuffle seed decides which answer you get.
  Sub.prototype.search = function (k, onStep) {
    var d = this.d, rnd = mulberry(k), keep = d.pool.slice().sort(function (a, b) { return a - b; });
    var chunk = Math.max(1, Math.floor(keep.length / 8)), tests = 0, goal = 0.8 * d.base;
    for (;;) {
      var changed = false, order = keep.slice(), i, j;
      for (i = order.length - 1; i > 0; i--) { j = rnd() % (i + 1); var tmp = order[i]; order[i] = order[j]; order[j] = tmp; }
      for (j = 0; j < order.length; j += chunk) {
        var drop = new Set(order.slice(j, j + chunk));
        var t = keep.filter(function (x) { return !drop.has(x); });
        if (t.length === keep.length) continue;
        tests++;
        if (this.score(t) >= goal) { keep = t; changed = true; }
        if (onStep) onStep(keep, tests, chunk);
      }
      if (chunk === 1) { if (!changed) break; } else chunk = Math.floor(chunk / 2);
    }
    return { keep: keep, tests: tests };
  };

  // ------------------------------------------------------ whole-brain file
  // header: n, edges, three stream lengths (uint32). Streams: out-degree, target deltas,
  // zig-zag synapse count, all as varints.
  function decode(buf) {
    var h = new Uint32Array(buf, 0, 5), n = h[0], E = h[1], b = new Uint8Array(buf, 20);
    var p = 0;
    function read() {
      var x = 0, s = 0, c;
      do { c = b[p++]; x |= (c & 127) << s; s += 7; } while (c & 128);
      return x;
    }
    var ptr = new Int32Array(n + 1), post = new Int32Array(E), w = new Int16Array(E), i, e;
    for (i = 0; i < n; i++) ptr[i + 1] = ptr[i] + read();
    for (i = 0; i < n; i++) { var last = 0; for (e = ptr[i]; e < ptr[i + 1]; e++) { last += read(); post[e] = last; } }
    for (e = 0; e < E; e++) { var z = read(); w[e] = (z & 1) ? -((z + 1) >> 1) : z >> 1; }
    return { n: n, ptr: ptr, post: post, w: w };
  }
  // Wiring control: permute every connection's target. Keeps in- and out-degrees and the
  // weights each neuron sends.
  function shuffled(net, seed) {
    var post = Int32Array.from(net.post), rnd = mulberry(seed);
    for (var i = post.length - 1; i > 0; i--) { var j = rnd() % (i + 1), t = post[i]; post[i] = post[j]; post[j] = t; }
    return { n: net.n, ptr: net.ptr, post: post, w: net.w };
  }

  var ENGINE = { sim: sim, induce: induce, mulberry: mulberry, Sub: Sub, decode: decode, shuffled: shuffled };
  if (typeof module !== 'undefined' && module.exports) { module.exports = ENGINE; return; }

  // ================================================================ workers
  if (typeof document === 'undefined') {
    var sub = null, brain = null, shuf = null;
    root.onmessage = function (ev) {
      var m = ev.data, reply = function (r) { r.id = m.id; r.cmd = m.cmd; root.postMessage(r); };
      if (m.cmd === 'init') { sub = new Sub(m.data); return; }
      if (m.cmd === 'score') {
        var full = sub.score(m.keep, m.opt);
        reply({ spikes: full });
      } else if (m.cmd === 'search') {
        var last = 0;
        var r = sub.search(m.k, function (keep, tests) {
          var now = Date.now();
          if (now - last > 120) { last = now; root.postMessage({ id: m.id, cmd: 'progress', keep: keep, tests: tests }); }
        });
        reply(r);
      } else if (m.cmd === 'curve') {
        m.weights.forEach(function (f) {
          root.postMessage({ id: m.id, cmd: 'point', f: f, spikes: sub.score(m.keep, { wsyn: 0.275 * f, seeds: [4, 5, 6] }) });
        });
        reply({});
      } else if (m.cmd === 'load') {
        fetch(m.url).then(function (res) {
          if (!res.ok) throw new Error('HTTP ' + res.status);
          return res.arrayBuffer();
        }).then(function (raw) {
          var u = new Uint8Array(raw, 0, 2);
          if (u[0] !== 0x1f || u[1] !== 0x8b) return raw; // already decompressed by the server
          return new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
        }).then(function (buf) {
          brain = decode(buf);
          reply({ n: brain.n, edges: brain.post.length });
        }).catch(function (err) { reply({ error: String(err.message || err) }); });
      } else if (m.cmd === 'brain') {
        var t0 = Date.now(), o = m.opt, net = brain;
        if (o.shuffle) net = shuf || (shuf = shuffled(brain, 1));
        var abl = new Uint8Array(brain.n);
        if (o.only) { abl.fill(1); o.only.forEach(function (x) { abl[x] = 0; }); }
        o.off.forEach(function (x) { abl[x] = 1; });
        var cnt = sim(net, { stim: o.stim, seed: o.seed, wsyn: o.wsyn, abl: abl }), active = 0, i;
        for (i = 0; i < cnt.length; i++) if (cnt[i]) active++;
        reply({ mn9: [cnt[o.mn9[0]], cnt[o.mn9[1]]], active: active, ms: Date.now() - t0 });
      }
    };
    return;
  }

  // ================================================================ page
  var box = document.querySelector('.fi[data-src]');
  if (!box) return;
  var SRC = box.getAttribute('data-src'), BIN = box.getAttribute('data-brain');
  var SELF = document.currentScript.src;
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var D = null, $ = function (id) { return document.getElementById(id); };

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function svg(tag, attrs, parent) {
    var e = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  function worker(data) {
    var w = new Worker(SELF), waiting = {}, nid = 1;
    w.onmessage = function (ev) {
      var m = ev.data, h = waiting[m.id];
      if (!h) return;
      if (m.cmd === 'progress' || m.cmd === 'point') { if (h.each) h.each(m); return; }
      delete waiting[m.id];
      h.done(m);
    };
    w.onerror = function (e) { box.hidden = false; console.error(e.message); };
    if (data) w.postMessage({ cmd: 'init', data: data });
    return {
      call: function (msg, done, each) { msg.id = nid++; waiting[msg.id] = { done: done, each: each }; w.postMessage(msg); },
      kill: function () { w.terminate(); waiting = {}; }
    };
  }
  function fmt(x) { return Math.round(x).toString(); }
  function pct(x) { return Math.round(100 * x / D.base) + '%'; }
  function median(a) {
    if (!a.length) return NaN;
    var s = a.slice().sort(function (x, y) { return x - y; }), h = s.length >> 1;
    return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2;
  }
  function label(i) {
    var t = D.type[i] || 'unnamed neuron';
    var alias = D.alias[D.type[i]];
    return t + (alias ? ' (' + alias + ')' : '') + ', ' + D.side[i] + ', ' +
      (D.sign[i] > 0 ? 'excitatory' : D.sign[i] < 0 ? 'inhibitory' : 'sign unknown, sends nothing');
  }

  var state = { keep: null, name: '', found: [], next: 1, listeners: [] };
  function setKeep(keep, name) {
    state.keep = keep.slice(); state.name = name;
    state.listeners.forEach(function (f) { f(); });
  }

  // ------------------------------------------------- figure 1: find a circuit
  function figFind() {
    var cv = $('fi-grid'), info = $('fi-info'), status = $('fi-status'), out = $('fi-score');
    var order = D.pool, cols = 20, cell = 16, cur = 0, w = worker(D), searching = false, scoreSeq = 0;
    var pos = {}; order.forEach(function (id, k) { pos[id] = k; });
    var mask = new Uint8Array(D.n);
    var seedSet = [1, 2, 3], bitter = false;

    function draw() {
      var width = cv.parentNode.clientWidth;
      cols = Math.max(12, Math.floor(width / (width < 500 ? 17 : 19)));
      cell = Math.floor(width / cols);
      var rows = Math.ceil(order.length / cols), dpr = window.devicePixelRatio || 1;
      cv.width = cols * cell * dpr; cv.height = rows * cell * dpr;
      cv.style.width = cols * cell + 'px'; cv.style.height = rows * cell + 'px';
      var g = cv.getContext('2d');
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, cols * cell, rows * cell);
      order.forEach(function (id, k) {
        var x = (k % cols) * cell + 1, y = Math.floor(k / cols) * cell + 1, s = cell - 2;
        var on = mask[id], sign = D.sign[id];
        var col = sign > 0 ? '#b5e853' : sign < 0 ? '#6fb4ff' : '#9a9a9a';
        if (on) { g.fillStyle = col; g.fillRect(x, y, s, s); }
        else { g.fillStyle = '#161616'; g.fillRect(x, y, s, s); }
        g.fillStyle = on ? '#000' : col;
        if (sign < 0) g.fillRect(x + 3, y + s / 2 - 1, s - 6, 2);
        else if (sign === 0) g.fillRect(x + s / 2 - 1.5, y + s / 2 - 1.5, 3, 3);
        else if (!on) g.fillRect(x + s / 2 - 1, y + s / 2 - 1, 2, 2);
        if (D.roundup.indexOf(id) >= 0) {
          g.fillStyle = on ? '#000' : '#fff'; g.font = 'bold 12px monospace';
          g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('R', x + s / 2, y + s / 2 + 1);
        }
        if (k === cur && document.activeElement === cv) { g.strokeStyle = '#fff'; g.lineWidth = 2; g.strokeRect(x, y, s, s); }
      });
    }
    function count() { var n = 0; order.forEach(function (id) { n += mask[id]; }); return n; }
    function kept() { return order.filter(function (id) { return mask[id]; }); }
    function show(keep) { mask.fill(0); keep.forEach(function (i) { mask[i] = 1; }); $('fi-kept').textContent = keep.length; draw(); }

    function score() {
      var seq = ++scoreSeq;
      $('fi-kept').textContent = count();
      out.textContent = '…'; $('fi-pct').textContent = 'running';
      w.call({ cmd: 'score', keep: kept(), opt: { seeds: seedSet, bitter: bitter } }, function (m) {
        if (seq !== scoreSeq) return;
        out.textContent = fmt(m.spikes);
        $('fi-pct').textContent = pct(m.spikes) + ' of the whole brain on sugar (' + fmt(D.base) + ')';
      });
    }
    function manual() { show(kept()); state.name = 'your own set'; setKeep(kept(), 'your own set'); score(); }

    function cellAt(ev) {
      var r = cv.getBoundingClientRect();
      var k = Math.floor((ev.clientY - r.top) / cell) * cols + Math.floor((ev.clientX - r.left) / cell);
      return k >= 0 && k < order.length ? k : -1;
    }
    function describe(k) { info.textContent = label(order[k]) + (mask[order[k]] ? ': in' : ': silenced'); }
    cv.addEventListener('click', function (ev) {
      var k = cellAt(ev);
      if (k < 0 || searching) return;
      cur = k; mask[order[k]] ^= 1; describe(k); manual();
    });
    cv.addEventListener('mousemove', function (ev) { var k = cellAt(ev); if (k >= 0) describe(k); });
    cv.addEventListener('keydown', function (ev) {
      var step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -cols, ArrowDown: cols }[ev.key];
      if (step) { cur = Math.max(0, Math.min(order.length - 1, cur + step)); ev.preventDefault(); draw(); describe(cur); }
      else if ((ev.key === ' ' || ev.key === 'Enter') && !searching) { ev.preventDefault(); mask[order[cur]] ^= 1; describe(cur); manual(); }
    });
    cv.addEventListener('focus', function () { draw(); describe(cur); });
    cv.addEventListener('blur', draw);

    // the collection of answers
    function table() {
      var f = state.found, host = $('fi-found');
      host.textContent = '';
      var freq = {};
      f.forEach(function (c) { c.keep.forEach(function (i) { freq[i] = (freq[i] || 0) + 1; }); });
      var union = Object.keys(freq).map(Number).sort(function (a, b) { return freq[b] - freq[a] || pos[a] - pos[b]; });
      var J = [];
      for (var a = 0; a < f.length; a++) for (var b = a + 1; b < f.length; b++) {
        var A = new Set(f[a].keep), both = f[b].keep.filter(function (i) { return A.has(i); }).length;
        J.push(both / (f[a].keep.length + f[b].keep.length - both));
      }
      var all = union.filter(function (i) { return freq[i] === f.length; }).length;
      $('fi-stats').textContent = f.length + ' circuits · ' + union.length + ' neurons used · ' +
        all + ' used by all · median overlap ' + (J.length ? median(J).toFixed(2) : '–');
      var cw = Math.max(3, Math.min(12, Math.floor((host.clientWidth - (host.clientWidth < 420 ? 84 : 112)) / Math.max(1, union.length))));
      f.forEach(function (c) {
        var row = el('div', 'fi-frow');
        var b = el('button', 'fi-chip', c.name + ' (' + c.keep.length + ')');
        b.type = 'button';
        b.addEventListener('click', function () { show(c.keep); setKeep(c.keep, c.name); score(); });
        row.appendChild(b);
        var s = svg('svg', { width: cw * union.length, height: 14, viewBox: '0 0 ' + cw * union.length + ' 14', role: 'img', 'aria-label': c.name + ' uses ' + c.keep.length + ' of the ' + union.length + ' neurons' });
        var has = new Set(c.keep);
        union.forEach(function (i, k) {
          svg('rect', { x: k * cw, y: has.has(i) ? 0 : 6, width: Math.max(2, cw - 1), height: has.has(i) ? 14 : 2, fill: has.has(i) ? (D.sign[i] < 0 ? '#6fb4ff' : '#b5e853') : '#333' }, s);
        });
        row.appendChild(s);
        host.appendChild(row);
      });
    }
    function add(name, keep) {
      if (!state.found.some(function (c) { return c.name === name; })) state.found.push({ name: name, keep: keep });
      table();
    }

    var findB = $('fi-find'), stopB = $('fi-stop');
    function idle() { searching = false; findB.disabled = false; stopB.disabled = true; findB.textContent = 'Find circuit #' + state.next; }
    findB.addEventListener('click', function () {
      var k = state.next, t0 = Date.now();
      searching = true; findB.disabled = true; stopB.disabled = false;
      show(D.pool);
      w.call({ cmd: 'search', k: k }, function (m) {
        state.next++;
        show(m.keep); add('#' + k, m.keep); setKeep(m.keep, 'circuit #' + k); idle();
        status.textContent = 'Circuit #' + k + ': ' + m.keep.length + ' neurons after ' + m.tests + ' tests, ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s.';
        score();
      }, function (m) {
        status.textContent = 'Search #' + k + ': ' + m.keep.length + ' neurons left after ' + m.tests + ' tests.';
        if (!reduce) show(m.keep);
      });
    });
    stopB.addEventListener('click', function () {
      w.kill(); w = worker(D); idle(); status.textContent = 'Stopped.';
      show(state.keep); score();
    });
    $('fi-all').addEventListener('click', function () { if (searching) return; show(D.pool); setKeep(D.pool, 'the whole pool'); score(); });
    $('fi-none').addEventListener('click', function () { if (searching) return; show([]); setKeep([], 'no neurons'); score(); });
    $('fi-random').addEventListener('click', function () {
      if (searching) return;
      var rnd = mulberry(state.rand = (state.rand || 0) + 1), p = D.pool.slice(), pick = [];
      for (var i = 0; i < 14; i++) pick.push(p.splice(rnd() % p.length, 1)[0]);
      show(pick); setKeep(pick, 'a random 14'); score();
    });
    $('fi-noR').addEventListener('click', function () {
      if (searching) return;
      D.roundup.forEach(function (i) { mask[i] = 0; });
      manual();
    });
    $('fi-load').addEventListener('click', function () {
      D.circuits.forEach(function (c, i) { add('#' + (i + 1), c); });
      state.found.sort(function (a, b) { return +a.name.slice(1) - +b.name.slice(1); });
      table();
      state.next = 21; if (!searching) findB.textContent = 'Find circuit #' + state.next;
    });
    $('fi-bitter').addEventListener('click', function () {
      bitter = !bitter; this.setAttribute('aria-pressed', bitter); if (!searching) score();
    });
    $('fi-fresh').addEventListener('click', function () {
      var f = seedSet[0] === 1;
      seedSet = f ? [4, 5, 6] : [1, 2, 3]; this.setAttribute('aria-pressed', f); if (!searching) score();
    });

    for (var i = 0; i < 3; i++) add('#' + (i + 1), D.circuits[i]);
    state.next = 4; idle();
    show(D.circuits[0]); setKeep(D.circuits[0], 'circuit #1'); score();
    status.textContent = 'Showing circuit #1. It came from the same search code; the button finds new ones.';
    var lastW = 0;
    window.addEventListener('resize', function () { if (cv.parentNode.clientWidth !== lastW) { lastW = cv.parentNode.clientWidth; draw(); table(); } });
  }

  // ------------------------------------------------- figure 2: the weight knob
  function figWeights() {
    var host = $('fi-curve'), slider = $('fi-w'), w = worker(D);
    var F = D.weights, mine = {}, union = D.curves.union, seq = 0, visible = !('IntersectionObserver' in window), dirty = true;
    function run() {
      if (!visible || !state.keep) return;
      dirty = false;
      var s = ++seq, keep = state.keep.slice();
      mine = {};
      $('fi-wname').textContent = state.name + ' (' + keep.length + ' neurons)';
      // one weight per message, so a newer set can overtake an older one
      var i = 0;
      (function step() {
        if (s !== seq || i >= F.length) return;
        var f = F[i++];
        w.call({ cmd: 'score', keep: keep, opt: { wsyn: 0.275 * f, seeds: [4, 5, 6] } }, function (m) {
          if (s !== seq) return;
          mine[f] = m.spikes; draw(); step();
        });
      })();
      draw();
    }
    function draw() {
      var W = Math.max(280, host.clientWidth), H = 260, L = 40, R = 18, T = 10, B = 36;
      var ymax = 450, x0 = F[0], x1 = F[F.length - 1];
      var X = function (f) { return L + (f - x0) / (x1 - x0) * (W - L - R); };
      var Y = function (v) { return T + (1 - v / ymax) * (H - T - B); };
      host.textContent = '';
      var s = svg('svg', { width: W, height: H, role: 'img', 'aria-label': 'MN9 spikes against synaptic weight for the whole brain, the union of twenty circuits, and your set' }, host);
      [0, 100, 200, 300, 400].forEach(function (v) {
        svg('line', { x1: L, x2: W - R, y1: Y(v), y2: Y(v), stroke: '#262626' }, s);
        svg('text', { x: L - 6, y: Y(v) + 4, 'text-anchor': 'end', class: 'fi-tick' }, s).textContent = v;
      });
      F.forEach(function (f) {
        if (W < 500 && [0.95, 1.05].indexOf(f) >= 0) return;
        if (f === 0.975) return;
        svg('text', { x: X(f), y: H - B + 17, 'text-anchor': 'middle', class: 'fi-tick' }, s).textContent = f.toFixed(2);
      });
      svg('text', { x: (L + W - R) / 2, y: H - 4, 'text-anchor': 'middle', class: 'fi-tick' }, s).textContent = 'synaptic weight, × 0.275 mV';
      var now = F[+slider.value];
      svg('line', { x1: X(now), x2: X(now), y1: T, y2: H - B, stroke: '#888', 'stroke-dasharray': '2 3' }, s);
      function series(get, color, dash, marker) {
        var d = '', pen = 'M';
        F.forEach(function (f) {
          var v = get(f);
          if (v == null) { pen = 'M'; return; }
          d += pen + X(f).toFixed(1) + ' ' + Y(Math.min(v, ymax)).toFixed(1); pen = 'L';
          if (marker === 'sq') svg('rect', { x: X(f) - 3.5, y: Y(Math.min(v, ymax)) - 3.5, width: 7, height: 7, fill: color }, s);
          else if (marker === 'tri') svg('path', { d: 'M' + X(f) + ' ' + (Y(v) - 5) + 'l5 9h-10z', fill: color }, s);
          else svg('circle', { cx: X(f), cy: Y(Math.min(v, ymax)), r: 4, fill: color }, s);
        });
        if (d) svg('path', { d: d, fill: 'none', stroke: color, 'stroke-width': 2, 'stroke-dasharray': dash }, s);
      }
      series(function (f) { return D.curves.full[F.indexOf(f)]; }, '#eaeaea', '6 4', 'sq');
      series(function (f) { return union[F.indexOf(f)]; }, '#6fb4ff', '2 3', 'tri');
      series(function (f) { return mine[f] == null ? null : mine[f]; }, '#b5e853', '', 'dot');
      var i = +slider.value;
      $('fi-wout').textContent = '× ' + now.toFixed(3);
      $('fi-wmine').textContent = mine[now] == null ? '…' : fmt(mine[now]);
      $('fi-wfull').textContent = fmt(D.curves.full[i]);
      $('fi-wunion').textContent = fmt(union[i]);
    }
    slider.max = F.length - 1; slider.value = F.indexOf(1);
    slider.addEventListener('input', draw);
    state.listeners.push(function () { dirty = true; run(); });
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (es) {
        visible = es[0].isIntersecting;
        if (visible && dirty) run();
      }, { rootMargin: '200px' }).observe(host);
    }
    window.addEventListener('resize', draw);
    draw(); run();
  }

  // ------------------------------------------------- figure 3: the whole brain
  function figBrain() {
    var w = null, ready = false, busy = false, seed = 1, runs = 0;
    var load = $('fi-bload'), runB = $('fi-brun'), status = $('fi-bstatus');
    var toggles = Array.prototype.slice.call(document.querySelectorAll('#fi-brain [data-toggle]'));
    toggles.forEach(function (b) {
      b.addEventListener('click', function () {
        var on = b.getAttribute('aria-pressed') !== 'true';
        b.setAttribute('aria-pressed', on);
        var k = b.getAttribute('data-toggle');
        if (on && (k === 'only' || k === 'mine')) {
          var other = document.querySelector('#fi-brain [data-toggle="' + (k === 'only' ? 'mine' : 'only') + '"]');
          other.setAttribute('aria-pressed', false);
        }
      });
    });
    var slider = $('fi-bw');
    slider.addEventListener('input', function () { $('fi-bwout').textContent = '× ' + (+slider.value).toFixed(3); });
    function on(k) { return document.querySelector('#fi-brain [data-toggle="' + k + '"]').getAttribute('aria-pressed') === 'true'; }
    load.addEventListener('click', function () {
      load.disabled = true; status.textContent = 'Downloading and unpacking the connectome…';
      w = worker();
      w.call({ cmd: 'load', url: new URL(BIN, location.href).href }, function (m) {
        if (m.error) { status.textContent = 'Could not load it (' + m.error + ').'; load.disabled = false; w.kill(); return; }
        ready = true; load.hidden = true; runB.disabled = false;
        status.textContent = m.n.toLocaleString('en-GB') + ' neurons and ' + m.edges.toLocaleString('en-GB') + ' connections loaded. Set things up and press Run.';
      });
    });
    runB.addEventListener('click', function () {
      if (!ready || busy) return;
      busy = true; runB.disabled = true;
      var glob = function (list) { return list.map(function (i) { return D.glob[i]; }); };
      var stim = glob(D.sugar).concat(on('bitter') ? glob(D.bitter) : []), off = [], what = [on('bitter') ? 'sugar + bitter' : 'sugar'];
      Object.keys(D.groups).forEach(function (k) { if (on(k)) { off = off.concat(D.groups[k].ids); what.push(D.groups[k].short + ' off'); } });
      var o = { stim: stim, mn9: glob(D.mn9), seed: seed, wsyn: 0.275 * +slider.value, off: off, shuffle: on('shuffle') };
      var set = (state.keep || []), name = state.name;
      if (on('mine')) { o.off = off.concat(glob(set)); what.push('delete ' + name); }
      if (on('only')) { o.only = glob(set.concat(D.sugar, D.bitter, D.mn9)); what.push('only ' + name); }
      if (o.shuffle) what.push('shuffled wiring');
      if (+slider.value !== 1) what.push('weight × ' + (+slider.value).toFixed(3));
      what.push('seed ' + seed);
      status.textContent = o.shuffle ? 'Shuffling and simulating 1 s…' : 'Simulating 1 s of the whole brain…';
      w.call({ cmd: 'brain', opt: o }, function (m) {
        busy = false; runB.disabled = false;
        var total = m.mn9[0] + m.mn9[1];
        status.textContent = 'MN9: ' + total + ' spikes. ' + m.active.toLocaleString('en-GB') + ' neurons spiked. Took ' + (m.ms / 1000).toFixed(1) + ' s.';
        var tr = el('tr');
        tr.appendChild(el('td', null, what.join(' · ')));
        tr.appendChild(el('td', 'fi-num', total));
        var td = el('td'), bar = el('span', 'fi-bar'); bar.style.width = Math.min(100, total / 2) + '%'; td.appendChild(bar); tr.appendChild(td);
        var tb = $('fi-runs');
        tb.insertBefore(tr, tb.firstChild);
        if (!runs++) $('fi-runcap').textContent = 'Runs, newest first (one noise seed each):';
        while (tb.children.length > 12) tb.removeChild(tb.lastChild);
      });
    });
    $('fi-bseed').addEventListener('click', function () { seed++; this.textContent = 'New noise seed (now ' + seed + ')'; });
    D.table.forEach(function (r) {
      var tr = el('tr');
      tr.appendChild(el('td', null, r[0] + ' · precomputed'));
      tr.appendChild(el('td', 'fi-num', r[1]));
      var td = el('td'), bar = el('span', 'fi-bar'); bar.style.width = Math.min(100, r[1] / 2) + '%'; td.appendChild(bar); tr.appendChild(td);
      $('fi-runs').appendChild(tr);
    });
  }

  fetch(SRC).then(function (r) {
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r.json();
  }).then(function (d) {
    D = d;
    figFind(); figWeights(); figBrain();
  }).catch(function (e) {
    box.hidden = false;
    box.textContent = 'The figures could not load their data (' + e.message + ').';
  });
})(typeof self !== 'undefined' ? self : this);
