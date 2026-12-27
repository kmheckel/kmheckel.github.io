/* grow-fly: the background thread. Holds the tables and the brains grown from them. */
'use strict';
importScripts('grow-fly-core.js', 'grow-fly-genes.js');
var F = self.GrowFly, GE = self.GrowFlyGenes, tables = {}, genome = null, last = null;

function load(url, decode) {
  return fetch(url).then(function (r) {
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r.arrayBuffer();
  }).then(function (raw) {
    var u = new Uint8Array(raw, 0, 2);
    if (u[0] !== 0x1f || u[1] !== 0x8b) return raw; // the server already unpacked it
    return new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  }).then(decode);
}

// share of a's connections that b has too
function shared(a, b) {
  var mark = new Int32Array(a.n).fill(-1), n = 0, i, e;
  for (i = 0; i < a.n; i++) {
    for (e = b.ptr[i]; e < b.ptr[i + 1]; e++) mark[b.post[e]] = i;
    for (e = a.ptr[i]; e < a.ptr[i + 1]; e++) if (mark[a.post[e]] === i) n++;
  }
  return n / a.post.length;
}

var ROWS = [['sugar', 6], ['bitter', 2], ['cb0219', 2], ['roundup', 2], ['cb0480', 2], ['rounddown', 2], ['mn9', 2]];

self.onmessage = function (ev) {
  var m = ev.data;
  function reply(r) { r.id = m.id; self.postMessage(r); }
  function fail(err) { reply({ error: String(err && err.message || err) }); }
  try {
    if (m.cmd === 'load') {
      load(m.url, m.name === 'genes' ? GE.decode : F.decode).then(function (t) {
        if (m.name === 'genes') genome = t; else tables[m.name] = t;
        reply({ n: t.n });
      }).catch(fail);
      return;
    }
    var donor = tables[m.rules || 'female'], body = tables[m.body || 'female'], tExpand = 0;
    if (m.gain) { // a table predicted from the genes, worked out once per gain
      var name = 'genes' + m.gain;
      if (!tables[name]) {
        var t1 = Date.now();
        tables[name] = GE.expand(genome, { gain: m.gain, rules: 100000 });
        tExpand = Date.now() - t1;
      }
      donor = body = tables[name];
    }
    var t0 = Date.now();
    var g = F.grow(donor, { body: body, rules: m.size, seed: m.seed, scramble: m.scramble, sigma: m.sigma });
    var tGrow = Date.now() - t0;
    var side = m.side === 0 ? 0 : 1, sugar = F.mappedCells(donor, body, 'sugar', side), mn9 = F.mappedCells(donor, body, 'mn9');
    var other = F.otherSense(body, m.seed, 64);
    var stim = sugar;
    if (m.taste === 'bitter') stim = sugar.concat(F.mappedCells(donor, body, 'bitter'));
    if (m.taste === 'other') stim = other;
    var abl = null;
    if (m.silence) { abl = new Uint8Array(g.n); F.mappedCells(donor, body, 'roundup').forEach(function (i) { abl[i] = 1; }); }

    var opt = { stim: stim, seed: m.seed, abl: abl }, out = {};
    if (m.raster) {
      var want = new Map(), labels = [], times = [], rate = new Array(200).fill(0);
      ROWS.forEach(function (r) {
        F.mappedCells(donor, body, r[0], r[0] === 'sugar' ? side : undefined).slice(0, r[1]).forEach(function (i) { want.set(i, times.length); times.push([]); labels.push(r[0]); });
      });
      opt.onSpike = function (t, i) {
        rate[Math.floor((t - 1) / 50)]++;
        var k = want.get(i);
        if (k !== undefined) times[k].push(Math.round(t / 10));
      };
      out.times = times; out.labels = labels; out.rate = rate;
    }
    var c = F.sim(g, opt), active = 0, i;
    for (i = 0; i < c.length; i++) if (c[i]) active++;
    out.mn9 = 0; mn9.forEach(function (x) { out.mn9 += c[x]; });
    out.active = active; out.edges = g.post.length; out.used = g.rules;
    if (m.both) {
      var d = F.sim(g, { stim: other, seed: m.seed });
      out.other = 0; mn9.forEach(function (x) { out.other += d[x]; });
    }
    if (m.compare) {
      var sig = [m.seed, m.size, m.scramble, m.gain, m.sigma].join(); // the wiring does not depend on the stimulus
      if (last && last.sig !== sig) out.shared = { share: shared(g, last.g), seed: last.seed, size: last.size, scramble: last.scramble, gain: last.gain };
      else if (last && last.shared) out.shared = last.shared;
      last = { sig: sig, g: g, seed: m.seed, size: m.size, scramble: m.scramble, gain: m.gain, shared: out.shared };
    }
    out.tExpand = tExpand; out.tGrow = tGrow; out.ms = Date.now() - t0;
    reply(out);
  } catch (err) { fail(err); }
};
