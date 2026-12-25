// The living models are cut into triangles by tools/forge/live.py. These checks open every file the way the game does and
// look for what a player would notice: somebody missing, a limb that jumps, a loop that snaps back, a model far too big.
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path'), zlib = require('zlib');
const Live = require('../dungeon-live.js'), Models = require('../dungeon-models.js');
const DIR = path.join(__dirname, '../assets/dungeon/live'), D = Live.data, cast = Object.keys(Models.data.actors);

// Nobody is missing, and nothing lies about unused.
for (const id of cast) assert(D.ids.includes(id), id + ' has pictures but no living model');
const files = fs.readdirSync(DIR).filter(f => f.endsWith('.bin')).map(f => f.slice(0, -4)).sort();
assert.deepStrictEqual(files, [...D.ids].sort(), 'the list and the folder differ: run tools/forge/live.py');
assert(D.probe && D.probe.id === 'player' && D.probe.grid.length === 160 && D.probe.grid.filter(v => v > 0).length > 60, 'no likeness to compare with: run tools/forge/likeness.py');
for (const id of Object.keys(Models.figures)) assert(id.startsWith('patron-') ? D.ids.includes(id) : cast.includes(Models.resolve(id, false)), 'figure without a model: ' + id);

const BENT = new Set([3, 6, 8]); let bytes = 0, corners = 0, most = 0;
for (const id of D.ids) {
  const file = fs.readFileSync(path.join(DIR, id + '.bin')), raw = zlib.inflateSync(file); bytes += file.length; assert(file.length < 420e3, id + ' is heavy: ' + file.length);
  const A = Live.unpack(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length)); corners += A.nv; most = Math.max(most, A.ni / 3);
  assert(A.nu <= 256, id + ' has more shapes than a row holds'); assert(A.nv < 65536 && A.ni % 3 === 0 && A.ni / 3 < 45000, id + ' triangles'); for (const i of A.ix) assert(i < A.nv, id + ' index');
  const V = new DataView(A.vb); for (let i = 0; i < A.nv; i += 7) assert(V.getUint16(i * 20 + 14, true) < A.nu, id + ' corner without a shape');
  assert(A.K.every(Number.isFinite), id + ' has a number that is none');
  for (let i = 0; i < A.nu; i++) assert(A.S[(A.nu + 0) * 0 + i * 4 + 1] < A.mats.length, id + ' colour');
  for (const f of A.faces) for (const m of f.m) assert(m < A.mats.length, id + ' face colour');
  const need = id.startsWith('patron-') ? ['idle'] : id === 'player' ? ['idle', 'walk', 'run', 'chant', 'cast', 'dash', 'hurt', 'fall'] : /^npc-(merchant|healer|smith|cartographer|ferryman)$/.test(id) ? ['idle', 'walk'] : id.endsWith('lumina') ? ['idle', 'walk', 'cast', 'hurt'] : ['idle', 'walk', 'atk', 'hurt'];
  for (const n of need) assert(A.clips[n], `${id} cannot ${n}`);
  // Height as the pictures have it, at the size the game shows.
  const p = new Float32Array(A.N), q = new Float32Array(A.N), C = Math.cos(Live.PITCH), S = Math.sin(Live.PITCH);
  Live.sample(A, 'idle', 0, p, 0); const b = Live.bounds(A, p, 0, Math.cos(0.5), Math.sin(0.5), C, S), def = Models.data.actors[id];
  assert(b.every(Number.isFinite) && b[2] > 20 && b[1] - b[0] < 420, id + ' bounds ' + b); if (def) assert(Math.abs(b[2] * A.scale / def.top - 1) < 0.3, `${id} stands ${(b[2] * A.scale).toFixed(0)} high, its picture ${def.top}`);
  for (const [name, c] of Object.entries(A.clips)) {
    // Loops: no shape hurries back at the seam.
    if (c.loop) { const n = c.n * 4, P = []; for (let s = 0; s <= n; s++) { const a = new Float32Array(A.N); Live.sample(A, name, (s / n) % 1, a, 0); P.push(a); }
      for (let i = 0; i < A.nu; i++) { const o = i * 16 + (BENT.has(A.type[i]) ? 8 : 0), step = s => Math.hypot(P[s + 1][o] - P[s][o], P[s + 1][o + 1] - P[s][o + 1], P[s + 1][o + 2] - P[s][o + 2]); let seam = 0, rest = 0; for (let s = 0; s < n; s++) if (s >= n - 4) seam = Math.max(seam, step(s)); else rest = Math.max(rest, step(s)); assert(seam <= 0.4 || seam <= rest * 2.6, `${id} ${name}: shape ${i} jumps ${seam.toFixed(1)} where the loop closes`); } }
    // Turning: neighbouring moments never lie on opposite ways round.
    for (let s = 0; s < c.n * 2; s++) { Live.sample(A, name, s / (c.n * 2), p, 0); Live.sample(A, name, (s + 0.5) / (c.n * 2), q, 0); for (let i = 0; i < A.nu; i++) if (!BENT.has(A.type[i])) { const o = i * 16 + 4, l = Math.hypot(p[o], p[o + 1], p[o + 2], p[o + 3]); assert(l > 0.35, `${id} ${name}: shape ${i} loses its way at ${(s / (c.n * 2)).toFixed(2)}`); assert(p[o] * q[o] + p[o + 1] * q[o + 1] + p[o + 2] * q[o + 2] + p[o + 3] * q[o + 3] > 0, `${id} ${name}: shape ${i} flips`); } }
    assert(Live.tip(A, name, 0.4).every(Number.isFinite), id + ' weapon tip');
  }
  // One movement grows out of another: a blend starts at the old pose and ends at the new one.
  if (A.clips.walk) { Live.sample(A, 'idle', 0.3, p, 0); Live.sample(A, 'walk', 0.6, q, 0); const w = q.slice(); Live.blend(A, w, 0, p, 0); for (let j = 0; j < A.N; j += 5) assert(Math.abs(w[j] - q[j]) < 1e-5); Live.blend(A, w, 0, p, 1); for (let i = 0; i < A.nu; i++) for (let e = 0; e < 3; e++) assert(Math.abs(w[i * 16 + e] - p[i * 16 + e]) < 1e-3, id + ' blend'); }
}
assert(bytes < 8e6, 'the living cast weighs ' + bytes);
// Without a graphics chip nothing changes: the pictures stay.
assert.strictEqual(Live.start(), false); assert.strictEqual(Live.on, false); assert.strictEqual(Models.alive('player'), false); assert.strictEqual(Models.detail(2), false);
console.log(`PASS living models: ${D.ids.length} characters, ${(corners / D.ids.length / 1000).toFixed(1)}k corners on average, at most ${(most / 1000).toFixed(0)}k triangles, ${(bytes / 1e6).toFixed(1)} MB; heights, loops, turns, blends, tips and likeness`);
