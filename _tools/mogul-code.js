#!/usr/bin/env node
/* Checks every number in the post "The losing positions are an error-correcting code".
 *   node _tools/mogul-code.js          about ten seconds
 * The brute-force parts know only the rules of the game, not the XOR rule. */
'use strict';
const C = require('../assets/mogul-code/mogul-code.js');
const { pop, top } = C;
const ok = (name, v) => { console.log((v ? 'ok    ' : 'FAIL  ') + name); if (!v) process.exitCode = 1; };
const say = (...a) => console.log('      ', ...a);

// Route 1: play the game literally. Generate each legal move by picking coins.
function literal(n, t) {
  const win = new Uint8Array(2 ** n);
  for (let p = 1; p < 2 ** n; p++) {
    for (let i = 0; i < n && !win[p]; i++) if (p >> i & 1) {           // i: rightmost coin flipped
      (function rec(j, e, left) {
        if (!win[p ^ e]) { win[p] = 1; return; }
        if (left) for (let k = j; k < i && !win[p]; k++) rec(k + 1, e | 1 << k, left - 1);
      })(0, 1 << i, t - 1);
    }
  }
  const L = []; win.forEach((w, p) => { if (!w) L.push(p); }); return L;
}
// Route 2: a position loses if no smaller losing position is within t flips. Same rules, faster.
function scan(n, t) {
  const L = [];
  for (let p = 0; p < 2 ** n; p++) {
    let win = false;
    for (let i = 0; i < L.length; i++) if (pop(p ^ L[i]) <= t) { win = true; break; }
    if (!win) L.push(p);
  }
  return L;
}
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
const sorted = g => C.losing(g).sort((a, b) => a - b);

for (const [n, t] of [[7, 2], [8, 3], [15, 2], [16, 5], [16, 7]])
  ok(`${n} coins, ${t} flips: literal play = scan = XOR rule`, same(literal(n, t), scan(n, t)) && same(scan(n, t), sorted(C.numbers(n, t))));

const t0 = Date.now(), L = scan(24, 7), g = C.numbers(24, 7), S = new Set(L);
ok(`Mogul: brute force over 2^24 = ${2 ** 24} positions agrees with the XOR rule (${((Date.now() - t0) / 1000).toFixed(0)} s)`, same(L, sorted(g)));
say('numbers on the coins:', g.join(' '));
const W = {}; L.forEach(c => W[pop(c)] = (W[pop(c)] || 0) + 1);
say('losing positions', L.length, 'by heads', JSON.stringify(W));
ok('closed under XOR', L.every(a => L.every(b => S.has(a ^ b))));
// Steiner system: every set of 5 coins lies in exactly one losing position with 8 heads.
const seen = new Map();
L.filter(c => pop(c) === 8).forEach(c => { const b = []; for (let i = 0; i < 24; i++) if (c >> i & 1) b.push(i);
  for (let m = 0; m < 256; m++) if (pop(m) === 5) { let q = 0; b.forEach((x, j) => { if (m >> j & 1) q |= 1 << x; }); seen.set(q, (seen.get(q) || 0) + 1); } });
ok('S(5,8,24): 42504 five-coin sets, each covered once', seen.size === 42504 && [...seen.values()].every(v => v === 1));

for (const [n, t] of [[7, 2], [8, 3], [15, 2], [18, 5], [23, 6], [24, 7], [24, 5]]) {
  const c = C.census(n, t); say(`${n},${t}: losing 2^${c.k} = ${2 ** c.k}, distance ${c.d}, repairs ${c.r}, ball ${c.ball}, reach ${(100 * c.cover).toFixed(1)}%, heads ${c.hist.map((v, w) => v ? w + ':' + v : '').filter(Boolean).join(' ')}`);
}
// The opening game: heads at 1, 2, 4, 7.
const g7 = C.numbers(7, 2), L7 = C.losing(g7);
say('open: XOR of 1,2,4,7 =', C.xor(g7, 0b1001011), '| after flipping coin 7, winning replies:', C.winning(0b0001011, g7, L7, 2).map(e => e.toString(2)).join(' '));

// Mogul moves, exactly.
let sets = 0; for (let k = 1; k <= 7; k++) sets += C.choose(24, k);
say('legal moves per position, average', sets / 2, '| winning moves per winnable position, average', (2048 * sets / (2 ** 24 - 4096)).toFixed(2), '| share', 1 / 4096);
{ const rnd = C.rng(5); let a = 0, b = 0, N = 3000; for (let i = 0; i < N; i++) { const p = Math.floor(rnd() * 2 ** 24); if (S.has(p)) { i--; continue; } a += C.legalCount(p, 7); b += C.winning(p, g, L, 7).length; } say('sampled:', Math.round(a / N), (b / N).toFixed(1)); }
const m0 = 0b011010010001101110100110; say('figure 3 opening: legal', C.legalCount(m0, 7), 'winning', C.winning(m0, g, L, 7).length, 'XOR', C.xor(g, m0));

// Repair: every loss position, every pattern of up to three flips.
const T = C.repairTable(g, 3); let fixed = 0, legal = 0, tot = 0, pat = 0;
for (let e = 1, m = 0; m < 2324; e++) if (pop(e) <= 3) { m++; pat++; if (T[C.xor(g, e)] === e) fixed++; for (const c of L) { tot++; if ((c ^ e) >> top(e) & 1) legal++; } }
ok(`all ${pat} patterns of 1 to 3 flips are recovered from the XOR alone`, fixed === pat);
say('XOR values explained by 0-3 flips', T.filter(x => x >= 0).length, 'unexplained', T.filter(x => x < 0).length);
say('the repair is a legal move in', legal, 'of', tot, '=', legal / tot);
const four = new Map(); for (let a = 0; a < 24; a++) for (let b = 0; b < a; b++) for (let c = 0; c < b; c++) for (let d = 0; d < c; d++) { const s = g[a] ^ g[b] ^ g[c] ^ g[d]; four.set(s, (four.get(s) || 0) + 1); }
let five = true; for (let e = 0; e < 2 ** 24; e++) if (pop(e) === 5) { const f = T[C.xor(g, e)]; if (f < 0 || pop(f) % 2 === 0) { five = false; break; } }
ok('every five-flip pattern is mistaken for one or three flips', five);
ok('each unexplained XOR has exactly 6 four-flip explanations', four.size === 1771 && [...four.values()].every(v => v === 6));

// The picture, with the seeds the page uses.
const px = C.picture(), cd = C.coder(g);
ok('coder sends losing positions only', [...Array(4096).keys()].every(m => S.has(cd.encode(m)) && cd.read(cd.encode(m)) === m));
for (const q of [0.005, 0.02, 0.05, 0.1, 0.15, 0.2]) {
  let more = 1; for (let k = 0; k <= 3; k++) more -= C.choose(24, k) * q ** k * (1 - q) ** (24 - k);
  const s = C.transmit(px, g, cd, T, q, 1).stats;
  say(`noise ${(100 * q).toFixed(1)}%: wrong before ${s.rawWrong} (${(100 * s.rawWrong / px.length).toFixed(1)}%) after ${s.outWrong} (${(100 * s.outWrong / px.length).toFixed(1)}%), flagged ${s.flagged}, silent ${s.silent}, blocks over 3 ${s.over3}; theory: over 3 ${(100 * more).toFixed(3)}%`);
}
