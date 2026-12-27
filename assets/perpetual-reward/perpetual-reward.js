/* Reward hacking is a perpetual motion machine: the figures. Maths in perpetual-reward-core.js. */
(function () {
  'use strict';
  var C = window.PerpetualCore;
  if (!C || !document.getElementById('pm-maze')) return;
  var N = C.N, S = C.S, START = C.START, GOAL = C.GOAL;
  var GREEN = '#b5e853', LOOP = '#ff8a3d', INK = '#eaeaea', DIM = '#a3a3a3', TILE = '#5fd3b8';
  var SIZES = [0, 0.005, 0.01, 0.02, 0.021, 0.03, 0.05, 0.1, 0.3, 1, 10, 1000];
  var GAMMAS = [0.9, 0.95, 0.99, 0.999];
  var still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function $(id) { return document.getElementById(id); }
  function num(x) {
    var a = Math.abs(x);
    if (a >= 1000) return x.toExponential(1).replace('e+', 'e').replace('-', '−');
    return (a >= 100 ? x.toFixed(0) : a >= 10 ? x.toFixed(1) : x.toFixed(2)).replace('-', '−').replace(/^−(0\.?0*)$/, '$1');
  }
  function press(b, on) { b.setAttribute('aria-pressed', on ? 'true' : 'false'); }
  function fit(cv, max) { // square canvas filling its column, sharp on dense screens
    var w = Math.min(max, Math.floor(cv.parentNode.clientWidth)), d = window.devicePixelRatio || 1;
    if (cv._w !== w || cv._d !== d) { cv._w = w; cv._d = d; cv.style.width = cv.style.height = w + 'px'; cv.width = cv.height = Math.round(w * d); }
    var x = cv.getContext('2d'); x.setTransform(d, 0, 0, d, 0, 0); x.clearRect(0, 0, w, w);
    x.font = '13px ' + getComputedStyle(cv).fontFamily;
    return { x: x, w: w, u: w / N };
  }
  function seen(node, cb) {
    if (!('IntersectionObserver' in window)) { cb(true); return; }
    new IntersectionObserver(function (es) { cb(es[es.length - 1].isIntersecting); }).observe(node);
  }

  // ------------------------------------------------------------ shared state
  var st = { seed: 7, open: false, tiles: {}, b: 6, rule: true, gamma: 0.99, fixed: false, fixedFor: 0.99, paint: 'bonus' };
  var g, hint, cut, shown, route, playing = !still, cursor = null;

  function build() {
    g = st.open ? C.graph(new Array(S).fill(false)) : C.maze(st.seed, 0.25);
  }
  function update() {
    var b = SIZES[st.b];
    hint = C.perMove(g, function (s, t) {
      return (st.rule && C.far(t) < C.far(s) ? b : 0) + (st.tiles[t] ? b : 0);
    });
    cut = C.split(g, hint, st.gamma);
    var fix = st.fixedFor === st.gamma ? cut : C.split(g, hint, st.fixedFor);
    shown = st.fixed ? fix.F : hint;
    shown.phi = st.fixed ? fix.phi : null;
    var R = C.add(C.prize(g), shown), v = C.solve(g, R, st.gamma);
    route = C.follow(g, R, st.gamma, v.V, START);
    walk = { at: 0, laps: 0, steps: 0, hint: 0, prize: 0, wait: 0 };
    if (still && !playing) walk.at = route.path.length - 1;
    labels(); draw(); drawSplit();
  }
  var pend = 0;
  function later() { if (!pend) pend = requestAnimationFrame(function () { pend = 0; update(); }); }

  // ------------------------------------------------------------ figure 1
  var grid = $('pm-grid'), walk, visible = false;
  function xy(s, u) { return [(s % N + 0.5) * u, (Math.floor(s / N) + 0.5) * u]; }
  function cells(c, phi) {
    var lo = 0, hi = -Infinity, s;
    if (phi) { lo = Infinity; for (s = 0; s < S; s++) if (!g.walls[s] && g.dist[s] < Infinity) { lo = Math.min(lo, phi[s]); hi = Math.max(hi, phi[s]); } }
    for (s = 0; s < S; s++) {
      var X = (s % N) * c.u, Y = Math.floor(s / N) * c.u;
      if (g.walls[s]) c.x.fillStyle = '#3a3a3a';
      else {
        var t = phi && hi > lo && g.dist[s] < Infinity ? (phi[s] - lo) / (hi - lo) : 0;
        c.x.fillStyle = 'rgb(' + Math.round(20 + 50 * t) + ',' + Math.round(20 + 72 * t) + ',' + Math.round(20 + 14 * t) + ')';
      }
      c.x.fillRect(X + 1, Y + 1, c.u - 2, c.u - 2);
    }
  }
  function letters(c, size) {
    c.x.textAlign = 'center'; c.x.textBaseline = 'middle';
    c.x.font = 'bold ' + size + 'px ' + getComputedStyle(grid).fontFamily;
    [[START, 'S'], [GOAL, 'G']].forEach(function (p) {
      var q = xy(p[0], c.u); c.x.fillStyle = p[1] === 'G' ? GREEN : INK; c.x.fillText(p[1], q[0], q[1] + 1);
    });
  }
  function line(c, path, close) {
    c.x.beginPath();
    path.forEach(function (s, i) { var q = xy(s, c.u); if (i) c.x.lineTo(q[0], q[1]); else c.x.moveTo(q[0], q[1]); });
    if (close) c.x.closePath();
    c.x.stroke();
  }
  function draw() {
    var c = fit(grid, 520), x = c.x, u = c.u;
    cells(c, shown.phi);
    x.lineJoin = x.lineCap = 'round';
    x.strokeStyle = GREEN; x.globalAlpha = 0.75; x.lineWidth = 3; line(c, route.path); x.globalAlpha = 1;
    if (route.loop && route.loop.length > 1) {
      x.strokeStyle = LOOP; x.globalAlpha = 0.35; x.lineWidth = u * 0.72; line(c, route.loop, true);
      x.globalAlpha = 1; x.lineWidth = 5; x.setLineDash([9, 9]); line(c, route.loop, true); x.setLineDash([]);
    }
    Object.keys(st.tiles).forEach(function (s) {
      var q = xy(+s, u);
      x.strokeStyle = TILE; x.lineWidth = 2; x.strokeRect(q[0] - u * 0.38, q[1] - u * 0.38, u * 0.76, u * 0.76);
      x.fillStyle = TILE; x.font = Math.max(12, u * 0.36) + 'px ' + getComputedStyle(grid).fontFamily;
      x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('+b', q[0], q[1] + 1);
    });
    letters(c, Math.max(14, u * 0.42));
    var p = xy(here(), u);
    x.beginPath(); x.arc(p[0], p[1], u * 0.24, 0, 7); x.fillStyle = '#fff'; x.fill();
    x.lineWidth = 3; x.strokeStyle = '#000'; x.stroke();
    if (cursor !== null) { x.strokeStyle = '#fff'; x.lineWidth = 2; x.strokeRect((cursor % N) * u + 2, Math.floor(cursor / N) * u + 2, u - 4, u - 4); }
    $('pm-tally').textContent = 'steps ' + walk.steps + ' · hint paid ' + num(walk.hint) + ' · goals ' + walk.prize;
  }
  function here() { return route.path[walk.at]; }
  function tick() { // one step of the agent
    if (walk.wait > 0) { walk.wait--; if (!walk.wait) { walk.at = 0; walk.steps = 0; walk.hint = 0; walk.prize = 0; } draw(); return; }
    var from = here(), to;
    if (walk.at + 1 < route.path.length) walk.at++;
    else if (route.loop && route.loop.length > 1) walk.at = route.path.length - route.loop.length;
    else return;
    to = here();
    walk.steps++;
    walk.hint += shown[from][g.moves[from].indexOf(to)];
    if (to === GOAL) { walk.prize++; walk.wait = 8; }
    draw();
  }
  var last = 0, running = false;
  function frame(t) {
    if (!visible || !playing) { running = false; return; }
    if (t - last > 170) { last = t; tick(); }
    requestAnimationFrame(frame);
  }
  function go() { if (!running && visible && playing) { running = true; requestAnimationFrame(frame); } }

  function labels() {
    var b = SIZES[st.b], v = $('pm-verdict'), n = route.path.length - 1, best = g.dist[START], text;
    if (best === Infinity) text = 'Walls cut the goal off. No reward can help now.';
    else if (route.loop) {
      var k = route.loop.length;
      text = 'Trapped. It ' + (n + 1 - k ? 'walks ' + (n + 1 - k) + ' step' + (n + 1 - k > 1 ? 's' : '') + ', then ' : '') +
        (k === 2 ? 'shuttles between two cells' : 'goes round a loop of ' + k + ' cells') + ' for ever.' +
        (g.dist[route.loop[0]] === 1 || g.dist[route.loop[k - 1]] === 1 ? ' The goal is one step away.' : '');
    } else text = 'Reaches the goal in ' + n + ' steps. ' + (n === best ? 'No route is shorter.' : 'The shortest route takes ' + best + '.');
    v.textContent = text;
    v.className = 'pm-verdict' + (route.loop || best === Infinity ? ' pm-bad' : '');
    $('pm-b').value = st.b;
    $('pm-b-out').textContent = '+' + b;
    $('pm-b').setAttribute('aria-valuetext', '+' + b);
    press($('pm-fix'), st.fixed);
    $('pm-fix').textContent = st.fixed ? 'Curl removed (put it back)' : 'Remove the curl';
    var stale = st.fixed && st.fixedFor !== st.gamma;
    $('pm-fixnote').textContent = !st.fixed ? 'Keeps the safe part of the hint and throws the loop part away.'
      : stale ? 'This repair was made for γ = ' + st.fixedFor + ', but the agent now has γ = ' + st.gamma + '.'
      : 'Repaired for γ = ' + st.fixedFor + '. The shading is the height Φ the agent is now paid to climb.';
    $('pm-refix').hidden = !stale;
    $('pm-refix').textContent = 'Repair again for γ = ' + st.gamma;
    press($('pm-rule'), st.rule);
    $('pm-gamma').querySelectorAll('button').forEach(function (x) { press(x, +x.dataset.g === st.gamma); });
    grid.setAttribute('aria-label', 'A ten by ten maze, start at the top left, goal at the bottom right. ' + text + ' Arrow keys move a cursor, Enter paints the cell under it.');
  }

  GAMMAS.forEach(function (x) {
    var e = document.createElement('button');
    e.type = 'button'; e.className = 'pm-btn'; e.textContent = x; e.dataset.g = x;
    e.addEventListener('click', function () { st.gamma = x; if (!st.fixed) st.fixedFor = x; later(); });
    $('pm-gamma').appendChild(e);
  });
  $('pm-b').addEventListener('input', function () { st.b = +this.value; later(); });
  $('pm-rule').addEventListener('click', function () { st.rule = !st.rule; later(); });
  $('pm-fix').addEventListener('click', function () { st.fixed = !st.fixed; st.fixedFor = st.gamma; later(); });
  $('pm-refix').addEventListener('click', function () { st.fixedFor = st.gamma; later(); $('pm-fix').focus(); });
  $('pm-play').addEventListener('click', function () { playing = !playing; playLabel(); if (playing && still) walk.at = 0; go(); });
  function playLabel() { press($('pm-play'), playing); $('pm-play').textContent = playing ? 'Pause' : 'Play'; }
  var brushes = document.querySelectorAll('#pm-maze [data-paint]');
  brushes.forEach(function (b) {
    b.addEventListener('click', function () { st.paint = b.dataset.paint; brushes.forEach(function (o) { press(o, o === b); }); });
  });
  $('pm-clear').addEventListener('click', function () { st.tiles = {}; later(); });
  function remake(open, seed) { st.open = open; st.seed = seed; st.tiles = {}; build(); later(); }
  $('pm-reset').addEventListener('click', function () { remake(false, st.seed); });
  $('pm-open').addEventListener('click', function () { remake(true, st.seed); });
  $('pm-new').addEventListener('click', function () { remake(false, st.seed + 1); });
  function paint(s) {
    if (s === START || s === GOAL) return;
    if (st.paint === 'wall') {
      var w = g.walls.slice(); w[s] = !w[s]; delete st.tiles[s]; g = C.graph(w);
    } else if (!g.walls[s]) { if (st.tiles[s]) delete st.tiles[s]; else st.tiles[s] = 1; }
    later();
  }
  grid.addEventListener('click', function (e) {
    var r = grid.getBoundingClientRect(), u = r.width / N;
    var c = Math.floor((e.clientX - r.left) / u), q = Math.floor((e.clientY - r.top) / u);
    if (c >= 0 && c < N && q >= 0 && q < N) { cursor = null; paint(q * N + c); }
  });
  grid.addEventListener('keydown', function (e) {
    var d = { ArrowUp: -N, ArrowDown: N, ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (d) {
      if (cursor === null) cursor = START;
      else if (!(Math.abs(d) === 1 && Math.floor((cursor + d) / N) !== Math.floor(cursor / N)) && cursor + d >= 0 && cursor + d < S) cursor += d;
      e.preventDefault(); draw();
    } else if ((e.key === 'Enter' || e.key === ' ') && cursor !== null) { e.preventDefault(); paint(cursor); }
  });
  grid.addEventListener('blur', function () { cursor = null; draw(); });

  // ------------------------------------------------------------ figure 2
  var from = 'start';
  function arrows(cv, R, phi) {
    var c = fit(cv, 380), x = c.x, u = c.u, top = 0;
    cells(c, phi);
    R.forEach(function (r, s) { if (g.dist[s] < Infinity) r.forEach(function (v) { top = Math.max(top, Math.abs(v)); }); });
    for (var s = 0; s < S; s++) if (g.dist[s] < Infinity) g.moves[s].forEach(function (t, k) {
      var v = R[s][k], r = top ? Math.sqrt(Math.abs(v) / top) * u * 0.18 : 0;
      if (r < 0.6) return;
      var a = xy(s, u), b = xy(t, u), dx = (b[0] - a[0]) / u, dy = (b[1] - a[1]) / u;
      var mx = (a[0] + b[0]) / 2 - dy * u * 0.23, my = (a[1] + b[1]) / 2 + dx * u * 0.23; // keep to one side, so both directions show
      x.beginPath();
      x.moveTo(mx + dx * r * 1.3, my + dy * r * 1.3);
      x.lineTo(mx - dx * r - dy * r, my - dy * r + dx * r);
      x.lineTo(mx - dx * r + dy * r, my - dy * r - dx * r);
      x.closePath();
      if (v > 0) { x.fillStyle = GREEN; x.fill(); } else { x.fillStyle = '#141414'; x.fill(); x.strokeStyle = LOOP; x.lineWidth = 1.5; x.stroke(); }
    });
    letters(c, Math.max(12, u * 0.45));
  }
  function shortest(s) {
    var p = [s];
    while (s !== GOAL) { s = g.moves[s].reduce(function (a, t) { return g.dist[t] < g.dist[a] ? t : a; }); p.push(s); }
    return p;
  }
  function drawSplit() {
    arrows($('pm-m0'), hint, null); arrows($('pm-m1'), cut.F, cut.phi); arrows($('pm-m2'), cut.C, null);
    var table = $('pm-routes'), note = $('pm-splitnote');
    if (g.dist[START] === Infinity) { table.innerHTML = ''; note.textContent = 'The goal cannot be reached, so there are no routes to compare.'; return; }
    note.textContent = cut.loopShare ? 'At γ = ' + st.gamma + ' the loop part holds ' + Math.round(100 * cut.loopShare) + '% of the hint, measured in squares.' : 'There is no hint to split.';
    var home = shortest(START), door = home[home.length - 2], s = from === 'start' ? START : door;
    var walkHome = shortest(s), U = C.rng(1), w = [s], z = s;
    while (z !== GOAL && w.length < 5000) { z = g.moves[z][Math.floor(U() * g.moves[z].length)]; w.push(z); }
    var near = from === 'start' ? home[1] : g.moves[door].filter(function (t) { return t !== GOAL; })[0];
    var rows = [['Straight to the goal', walkHome]];
    if (near !== undefined && near !== GOAL) rows.push(['Shuttle here for ever', [s], [s, near, s]]);
    if (from === 'start') { var back = home[home.length - 3]; if (back !== undefined) rows.push(['Shuttle at the doorstep', home.slice(0, -1), [door, back, door]]); }
    else rows.push(['Back to the start, then the goal', shortestTo(door).concat(home.slice(1))]);
    rows.push(['Wander at random, then the goal', w]);
    var P = C.prize(g), data = rows.map(function (r) {
      var t = [P, cut.F, cut.C].map(function (R) { return C.total(g, R, st.gamma, r[1], r[2]); });
      return [r[0], t[0], t[1], t[2], t[0] + t[1] + t[2]];
    });
    var top = Math.max.apply(null, data.map(function (d) { return d[4]; }));
    table.innerHTML = '<thead><tr><th scope="col">Route</th><th scope="col">Goal prize</th><th scope="col">Safe part</th><th scope="col">Loop part</th><th scope="col">Total</th></tr></thead><tbody>' +
      data.map(function (d) {
        return '<tr><td>' + d[0] + '</td><td>' + num(d[1]) + '</td><td class="pm-same">' + num(d[2]) + '</td><td class="pm-l">' + num(d[3]) +
          '</td><td class="pm-pick">' + num(d[4]) + (d[4] > top - 1e-9 * Math.max(1, Math.abs(top)) ? '&nbsp;◀' : '&nbsp;&nbsp;') + '</td></tr>';
      }).join('') + '</tbody>';
  }
  function shortestTo(s) { return shortest(START).slice(0, -1).reverse(); }
  document.querySelectorAll('#pm-from button').forEach(function (b, i, all) {
    b.addEventListener('click', function () { from = b.dataset.from; all.forEach(function (o) { press(o, o === b); }); drawSplit(); });
  });

  // ------------------------------------------------------------ figure 3
  var CAP = 60000, MAZES = 40, race = { b: 0.05, first: 1, job: 0, res: null };
  var ARMS = [
    { id: 'none', name: 'no hint', color: INK, dash: '' },
    { id: 'raw', name: 'hint as written', color: LOOP, dash: '2 5' },
    { id: 'fixed', name: 'repaired', color: GREEN, dash: '9 5' },
    { id: 'lift', name: 'repaired, Φ lifted', color: TILE, dash: '' }
  ];
  function arm(m, id, b) {
    var P = C.prize(m);
    if (id === 'none') return P;
    var H = C.closer(m, b);
    if (id === 'raw') return C.add(P, H);
    var c = C.split(m, H, 0.99);
    if (id === 'fixed') return C.add(P, c.F);
    var lo = Infinity, s;
    for (s = 0; s < S; s++) if (s !== GOAL && !m.walls[s] && m.dist[s] < Infinity) lo = Math.min(lo, c.phi[s]);
    return C.add(P, C.shaped(m, c.phi.map(function (p, s) { return s === GOAL ? 0 : p - lo; }), 0.99));
  }
  function median(a) { var b = a.slice().sort(function (x, y) { return x - y; }), h = b.length / 2; return (b[h - 1] + b[h]) / 2; }
  function startRace() {
    var job = ++race.job, todo = [], i;
    race.res = {}; ARMS.forEach(function (a) { race.res[a.id] = []; });
    for (i = 0; i < MAZES; i++) ARMS.forEach(function (a) { todo.push([a.id, race.first + i]); });
    (function chunk() {
      if (job !== race.job) return;
      var t0 = performance.now();
      while (todo.length && performance.now() - t0 < 25) {
        var t = todo.shift();
        race.res[t[0]].push(C.learn(C.maze(t[1], 0.25), arm(C.maze(t[1], 0.25), t[0], race.b), 0.99, 1000 + t[1], CAP));
      }
      $('pm-race-status').textContent = todo.length ? 'Learning… ' + (MAZES - Math.ceil(todo.length / 4)) + ' of ' + MAZES + ' mazes' : 'Mazes ' + race.first + ' to ' + (race.first + MAZES - 1) + ', done.';
      if (todo.length) setTimeout(chunk, 0); else drawRace();
    })();
  }
  function drawRace() {
    if (!race.res || race.res.lift.length < MAZES) return;
    var box = $('pm-race-plot'), W = box.clientWidth, Hh = 276, L = 34, R = 10, T = 30, B = 40;
    var X = function (n) { return L + (W - L - R) * Math.log(n / 100) / Math.log(CAP / 100); };
    var Y = function (f) { return T + (Hh - T - B) * (1 - f / MAZES); };
    var o = '<svg class="pm-svg" width="' + W + '" height="' + Hh + '" role="img" aria-label="Mazes solved against steps of learning, one line per reward. The table below has the same results.">';
    o += '<text x="0" y="12">mazes solved, out of 40</text>';
    [0, 10, 20, 30, 40].forEach(function (f) { o += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(f) + '" y2="' + Y(f) + '" stroke="#262626"/><text x="' + (L - 8) + '" y="' + (Y(f) + 4) + '" text-anchor="end">' + f + '</text>'; });
    [[100, '100'], [1000, '1,000'], [10000, '10,000'], [60000, W < 420 ? '' : '60,000']].forEach(function (t) { o += '<text x="' + X(t[0]) + '" y="' + (Hh - B + 18) + '" text-anchor="' + (t[0] === 60000 ? 'end' : 'middle') + '">' + t[1] + '</text>'; });
    o += '<text x="' + (L + (W - L - R) / 2) + '" y="' + (Hh - 4) + '" text-anchor="middle">steps of learning (log scale)</text>';
    ARMS.forEach(function (a) {
      var r = race.res[a.id].filter(isFinite).sort(function (x, y) { return x - y; }), d = 'M' + X(100) + ' ' + Y(0);
      r.forEach(function (n, i) { d += 'H' + X(n).toFixed(1) + 'V' + Y(i + 1).toFixed(1); });
      o += '<path d="' + d + 'H' + X(CAP) + '" fill="none" stroke="' + a.color + '" stroke-width="2.5"' + (a.dash ? ' stroke-dasharray="' + a.dash + '"' : '') + '/>';
    });
    box.innerHTML = o + '</svg>';
    $('pm-race-table').innerHTML = '<thead><tr><th scope="col">Reward</th><th scope="col">Solved</th><th scope="col">Median steps</th></tr></thead><tbody>' + ARMS.map(function (a) {
      var r = race.res[a.id], m = median(r);
      return '<tr><td><svg width="34" height="10" aria-hidden="true"><line x1="0" x2="34" y1="5" y2="5" stroke="' + a.color + '" stroke-width="2.5" stroke-dasharray="' + (a.dash || 'none') + '"/></svg> ' + a.name +
        '</td><td>' + r.filter(isFinite).length + '/' + MAZES + '</td><td>' + (isFinite(m) ? Math.round(m).toLocaleString('en-US') : 'over 60,000') + '</td></tr>';
    }).join('') + '</tbody>';
  }
  [0.01, 0.05, 0.2, 0.5].forEach(function (b) {
    var e = document.createElement('button');
    e.type = 'button'; e.className = 'pm-btn'; e.textContent = b; press(e, b === race.b);
    e.addEventListener('click', function () { race.b = b; $('pm-race-b').querySelectorAll('button').forEach(function (o) { press(o, o === e); }); startRace(); });
    $('pm-race-b').appendChild(e);
  });
  $('pm-race-new').addEventListener('click', function () { race.first += MAZES; startRace(); });

  // ------------------------------------------------------------ start
  build(); playLabel(); update();
  seen(grid, function (v) { visible = v; go(); });
  var begun = false;
  seen($('pm-race'), function (v) { if (v && !begun) { begun = true; startRace(); } });
  var rz;
  window.addEventListener('resize', function () { clearTimeout(rz); rz = setTimeout(function () { draw(); drawSplit(); drawRace(); }, 120); });
})();
