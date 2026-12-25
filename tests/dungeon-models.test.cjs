'use strict';
// The HD models are baked by tools/forge. These checks cover what a person looking at one screen
// can miss: a frame outside its atlas, a creature without a model, a file that was never uploaded,
// an animation that stops short, or a first screen that grows too heavy for a phone.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Models = require('../dungeon-models.js');
const Engine = require('../dungeon-engine.js');
const Battle = require('../dungeon-battle.js'), Rooms = require('../dungeon-rooms.js'), Boons = require('../dungeon-boons.js');

const ROOT = path.join(__dirname, '..'), DIR = path.join(ROOT, 'assets/dungeon/models'), D = Models.data;
const read = file => fs.readFileSync(path.join(ROOT, file), 'utf8');

function webpSize(file) {
  const b = fs.readFileSync(path.join(DIR, file + '.webp'));
  assert.equal(b.toString('latin1', 0, 4) + b.toString('latin1', 8, 12), 'RIFFWEBP', file + ' is a WebP file');
  const kind = b.toString('latin1', 12, 16);
  if (kind === 'VP8X') return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
  if (kind === 'VP8L') { const n = b.readUInt32LE(21); return [1 + (n & 0x3fff), 1 + ((n >> 14) & 0x3fff)]; }
  return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
}
const bytes = file => fs.statSync(path.join(DIR, file + '.webp')).size;

// 1. Every frame lies inside an atlas that exists at exactly the recorded size.
let frames = 0;
const inside = (f, w, h, label) => {
  frames++;
  assert.ok(f.every(Number.isFinite), label + ' has finite coordinates');
  assert.ok(f[0] >= 0 && f[1] >= 0 && f[2] > 0 && f[3] > 0 && f[0] + f[2] <= w && f[1] + f[3] <= h, label + ' stays inside its atlas');
};
for (const [id, a] of Object.entries(D.actors)) {
  assert.deepEqual(webpSize(id), [a.w, a.h], id + ' atlas matches its coordinates');
  assert.ok(a.w <= 4096 && a.h <= 4096, id + ' atlas stays within the texture size every phone supports');
  assert.ok(a.top > 20 && a.top < 260, id + ' knows where its head is');
  for (const [clip, yaws] of Object.entries(a.clips)) for (const [yaw, list] of Object.entries(yaws)) {
    assert.ok(a.yaw[yaw] !== undefined && list.length, `${id}/${clip} faces a known direction`);
    list.forEach((f, i) => { inside(f, a.w, a.h, `${id}/${clip}/${yaw}/${i}`); assert.equal(f.length, 8, 'carries feet and weapon-tip anchors'); });
  }
  for (const clip of ['idle', 'walk']) assert.deepEqual(Object.keys(a.clips[clip]).length, a.yaw.length, `${id} can ${clip} in every direction`);
  // The feet anchor is inside the frame, so nothing floats beside its own shadow.
  for (const f of Object.values(a.clips.idle).flat()) assert.ok(f[4] <= 0 && f[4] + f[2] >= 0 && f[5] < 0, id + ' stands on its anchor');
}
for (const [set, p] of Object.entries(D.props)) {
  if (p.f) { assert.deepEqual(webpSize(set), [p.w, p.h], set); for (const [name, f] of Object.entries(p.f)) inside(f, p.w, p.h, set + '/' + name); }
  else assert.ok(bytes(set) > 0, set + ' exists');
}
for (const [room, preview] of Object.entries(D.rooms)) {
  const size = room.startsWith('stage-') ? Rooms.ARENA : room === 'hall' ? Rooms.HALL : Rooms.ROOM; assert.deepEqual(webpSize(room), [size.w * 2, size.h * 2], room + ' is painted at twice the size it is walked');
  assert.ok(preview.startsWith('data:image/') && preview.length < 1200, room + ' has a tiny inline preview');
}
assert.ok(frames > 1500, 'the whole cast is animated: ' + frames);

// 2. Nobody in the game is left without a model, portrait or battlefield.
const guardians = Engine.BOSS_POOLS.flat().map(boss => boss.id || boss), travellers = Object.keys(Engine.NPCS);
for (const id of guardians) {
  assert.ok(Models.supports(id, true), id + ' has a guardian model'); assert.ok(D.rooms['stage-' + id], id + ' has a battlefield'); assert.ok(Models.hasPortrait(id));
  const clips = D.actors[Models.resolve(id, true)].clips; for (const clip of ['atk', 'hurt', 'fall']) assert.ok(clips[clip], `${id} can ${clip}`);
}
for (const id of travellers) {
  assert.ok(Models.supports(id, false) && Models.supports(id, true), id + ' can be met and duelled');
  assert.ok(D.rooms['stage-' + id], id + ' has a duelling ground'); assert.ok(Models.hasPortrait(id)); assert.ok(bytes('bust-' + id) > 4000, id + ' has a conversation bust');
}
const wild = new Set([...Battle.CAST.flat(), ...Object.values(Battle.GUESTS).flat()].filter(id => typeof id === 'string'));
assert.ok(wild.size >= 12, 'every kind of creature is covered');
for (const id of wild) assert.ok(Models.supports(id, false) && Models.hasPortrait(id), id + ' has a model and a portrait');
for (const p of Object.values(Boons.PATRONS)) assert.ok(bytes('patron-' + p.id) > 6000, p.name + ' has a portrait');
for (const id of ['player', 'slime', 'lumina', 'npc-echo', 'companion-lantern']) assert.ok(Models.resolve(id), id + ' resolves');
assert.equal(Models.resolve('no-such-creature'), null); assert.equal(Models.draw({}, { mode: 'idle' }, 'no-such-creature'), false, 'unknown actors fall back to the older art');

// 3. Every prop named by the scene was baked.
const props = new Set(Object.values(D.props).flatMap(p => Object.keys(p.f || {})));
for (const file of ['dungeon-scene.js', 'dungeon-play.js']) for (const [, name] of read(file).matchAll(/(?:M\.prop\(c, |name: )'([A-Za-z0-9-]+)'/g)) assert.ok(props.has(name) || [...props].some(p => p.startsWith(name) && /^\d+$/.test(p.slice(name.length))), 'prop ' + name + ' exists');
for (let k = 0; k < 2; k++) for (let f = 0; f < 8; f++) assert.ok(props.has('flame' + k + f), 'torches burn through eight frames');
for (const name of ['relic', 'cursed', 'potion', 'satchel', 'card', 'plinth', 'door', 'exit', 'pillar', 'wall', 'column', 'cleanse', 'training', 'campfire', 'altar', 'well', 'cache', 'inscription', 'wish', 'letter', 'blossomOpen', 'blossomShut']) assert.ok(props.has(name), name + ' is baked');

// 4. Animation choice follows the pose, and only the animation memory is ever written.
const pose = extra => ({ time: 0, phase: 0, facingX: 0.2, facingY: 1, moving: 0, speed: 0, mode: 'idle', castProgress: 0, hurtProgress: 0, action: null, still: false, travel: 0, ...extra });
const clipOf = (id, extra, memory = {}) => Models.select(id, pose(extra), memory, 1);
assert.equal(clipOf('player', {}).clip, 'idle'); assert.equal(clipOf('player', { moving: 1, speed: 90 }).clip, 'walk');
assert.equal(clipOf('player', { moving: 1, speed: 180 }).clip, 'run'); assert.equal(clipOf('player', { mode: 'dash' }).clip, 'dash');
assert.equal(clipOf('player', { mode: 'chant' }).clip, 'chant'); assert.equal(clipOf('player', { mode: 'chant', moving: 1 }).clip, 'walk', 'legs keep walking during a chant');
assert.equal(clipOf('player', { mode: 'hurt' }).clip, 'hurt'); assert.equal(clipOf('player', { mode: 'fallen' }).clip, 'fall');
assert.equal(clipOf('player', { mode: 'fallen', hurtProgress: 1 }).index, D.actors.player.clips.fall[1].length - 1, 'a defeat ends lying down');
const frozen = Object.freeze(pose({ moving: 1, speed: 90, travel: 12 })); assert.doesNotThrow(() => Models.select('player', frozen, {}, 1), 'the pose itself is read-only');

// Damage lands when the word is finished, so the strike must be on screen within a few frames of it.
const strike = p => clipOf('player', { mode: 'cast', castProgress: p }).index;
assert.ok(strike(0) <= 1 && strike(0.13) >= 2, 'the staff is already coming down an eighth of the way in');
let last = -1; for (let p = 0; p <= 1.0001; p += 0.02) { const i = strike(Math.min(1, p)); assert.ok(i >= last, 'a cast never rewinds'); last = i; } assert.equal(last, D.actors.player.clips.cast[0].length - 1);
// A telegraphed attack shows wind-up, strike and recovery at the right times.
const act = (stage, progress) => clipOf('boss-king', { action: { stage, progress } }).index;
assert.ok(act('windup', 1) < act('active', 0) && act('active', 1) < act('recovery', 0.1), 'wind-up, strike and recovery never overlap');

// Turning is steady: no flicker while walking straight down, and a clear side change when it is meant.
const memory = {}, sides = new Set();
for (let i = 0; i < 40; i++) sides.add(Models.select('player', pose({ facingX: Math.sin(i) * 0.1, facingY: 1, moving: 1, speed: 90 }), memory, 1).mirror);
assert.equal(sides.size, 1, 'a small wobble never flips the hero'); assert.equal(Models.select('player', pose({ facingX: -1, facingY: 0 }), memory, 1).mirror, true); assert.equal(Models.select('player', pose({ facingX: 1, facingY: 0 }), memory, 1).mirror, false);
assert.notEqual(clipOf('player', { facingX: 0, facingY: -1 }).yaw, clipOf('player', { facingX: 0, facingY: 1 }).yaw, 'walking away shows the back');
// Feet follow the ground covered, not the clock.
const walk = distance => { const m = {}, seen = new Set(); for (let i = 0; i < 30; i++) seen.add(Models.select('player', pose({ time: i / 60, moving: 1, speed: 90, travel: i * distance }), m, 1).index); return seen.size; };
assert.equal(walk(0), 1, 'an actor held against a wall does not moonwalk'); assert.ok(walk(2) >= 5, 'steady walking runs through the stride');
// Reduced motion holds one frame per pose.
const still = new Set(); for (let i = 0; i < 20; i++) still.add(clipOf('player', { time: i, still: true }).index); assert.equal(still.size, 1);

// 5. Files: nothing missing, nothing orphaned, and a first screen a phone can load.
const expected = new Set([...Object.keys(D.actors), ...Object.keys(D.props), ...Object.keys(D.rooms), 'portraits', ...travellers.map(id => 'bust-' + id), ...Object.keys(Boons.PATRONS).map(id => 'patron-' + id)]);
const actual = fs.readdirSync(DIR).filter(f => f.endsWith('.webp')).map(f => f.slice(0, -5));
for (const file of expected) assert.ok(actual.includes(file), file + '.webp is present');
assert.deepEqual(actual.filter(f => !expected.has(f)), [], 'no unused atlas is shipped');
const first = ['player', 'props-common', 'props-0', 'props-covers', 'room-0a', ...Battle.CAST[0]].reduce((sum, f) => sum + bytes(f), 0), total = actual.reduce((sum, f) => sum + bytes(f), 0);
assert.ok(first < 2.6e6, `the first room needs ${(first / 1e6).toFixed(2)} MB`); assert.ok(total < 28e6, `everything together is ${(total / 1e6).toFixed(1)} MB`);

// 6. Guardians scale to the typist: quicker hands meet a sturdier guardian, slow ones never do.
require('../dungeon-foes.js'); require('../dungeon-lords.js');
const guardian = (castTime, casts, difficulty = 'standard') => { const run = Engine.startExpedition(null, true, 5); run.difficulty = difficulty; run.encounter = 5; run.region = 0; run.status = 'combat'; run.enemy = { kind: 'boss', id: 'thorn', omen: 'none' }; run.stats.casts = casts; run.stats.castTime = castTime * casts; return Battle.create(run, { boss: 'thorn' }).lord.maxHp; };
const quick = guardian(1, 30), steady = guardian(1.8, 30), slow = guardian(7, 30);
assert.ok(quick > steady && steady > slow, 'stamina follows typing pace'); assert.ok(quick <= slow * 2.1, 'and stays bounded'); assert.ok(guardian(1.2, 30, 'story') <= guardian(1.2, 30), 'story mode is never harder'); assert.equal(guardian(1.2, 1), guardian(3, 1), 'a single word is not enough to judge anyone');

console.log(`PASS HD models: ${Object.keys(D.actors).length} actors, ${frames} frames, ${Object.keys(D.rooms).length} rooms, ${props.size} props; first room ${(first / 1e6).toFixed(2)} MB of ${(total / 1e6).toFixed(1)} MB; pose timing, turning, stride, fallbacks, load order and guardian stamina`);
