'use strict';
// The fight itself, without a screen: every creature, every guardian and every kind of room is played to the end.
const assert = require('node:assert/strict');
const Engine = require('../dungeon-engine.js'), Boons = require('../dungeon-boons.js'), Battle = require('../dungeon-battle.js'), Rooms = require('../dungeon-rooms.js');
const Lexicon = require('../dungeon-lexicon.js'), FOES = require('../dungeon-foes.js').FOES, LORDS = require('../dungeon-lords.js').LORDS;
const { play, seeded, withSeed } = require('./helpers/player.cjs');
const REGION = { thorn: 0, spore: 0, merchant: 0, healer: 0, witch: 1, prism: 1, smith: 1, cartographer: 1, lantern: 1, king: 2, hollow: 2, ferryman: 2, echo: 2, sentinel: 2, constellation: 3, astral: 3, cometqueen: 3, lumina: 3 };

function runAt(encounter, seed, kind) {
  const run = Engine.startExpedition({ word: 'robot', zh: '機器人', rarity: 'N' }, true, seed), random = seeded(seed), roots = Object.keys(Boons.PATRONS); run.encounter = encounter; run.region = Math.floor(encounter / 6); run.status = 'combat'; run.enemy = Object.assign({ omen: 'none', kind: 'battle' }, kind); run.player.power = run.region * 6; run.stats.casts = 20; run.stats.castTime = 40;
  for (let i = 0; i < run.region * 3 + 2; i++) Boons.take(run, Boons.offer(run, roots[Math.floor(random() * 8)], random, 0.2)[0]); return run;
}
/** Things that must hold in every single step. */
function sane(b) {
  const h = b.hero, B = b.room.bounds; assert.ok([h.x, h.y].every(Number.isFinite), 'the hero is somewhere'); assert.ok(h.x > B.l - 30 && h.x < B.r + 30 && h.y > B.t - 40 && h.y < B.b + 30, 'the hero stays in the room');
  assert.ok(b.run.player.hp >= 0 && b.run.player.hp <= b.run.player.maxHp && Number.isInteger(b.run.player.hp), 'whole hit points'); const first = new Map();
  for (const f of b.foes) { assert.ok([f.x, f.y, f.hp].every(Number.isFinite), f.type + ' has a place and a number'); if (f.dead) assert.ok(!f.word || f.gone, f.type + ' leaves no word behind'); else if (f.word) { assert.match(f.word, /^[a-z]+$/); first.set(f.word[0], (first.get(f.word[0]) || 0) + 1); } }
  for (const s of b.shots) assert.ok(Number.isFinite(s.x + s.y)); b.stale = b.word && (b.word.dead || b.word.typed > b.word.word.length) ? (b.stale || 0) + 1 : 0; assert.ok(b.stale < 3, 'nobody types at a corpse');
  assert.ok(b.foes.length < 40 && b.shots.length < 400 && b.zones.length < 200 && b.teles.length < 200, 'nothing piles up');
}

// 1. Every creature can do everything in its book.
let tricks = 0; for (const [type, def] of Object.entries(FOES)) for (const move of def.moves) withSeed(type + move.id, () => {
  const region = Math.max(0, Battle.CAST.findIndex(list => list.includes(type))), run = runAt(region * 6 + 1, 'trick'), b = Battle.create(run, { kind: 'battle', trial: 'clear' }); b.waves.length = 0; b.foes.length = 0; b.stage = 'fight'; const f = b.spawn(type, b.hero.x + 150, b.hero.y - 40, {}); f.spawn = 0; b.begin(f, move); tricks++;
  for (let i = 0; i < 60 * 9; i++) { b.update(1 / 60, { mx: Math.sin(i / 40), my: Math.cos(i / 50), dash: i % 90 === 0 }); sane(b); if (b.over) break; }
});
assert.ok(tricks >= 24, 'twelve creatures with two or more tricks each: ' + tricks);

// 2. Every guardian falls to a patient typist, shows a wide repertoire and performs its rite.
const report = []; for (const id of Object.keys(LORDS)) {
  let wins = 0, time = 0, rites = 0, broken = 0; const shown = new Set(), games = 3;
  for (let k = 0; k < games; k++) withSeed(id + k, () => {
    const run = runAt(REGION[id] * 6 + 5, id + k, { kind: 'boss', id, name: LORDS[id].name }), b = Battle.create(run, { boss: id }), top = b.lord.maxHp; const r = play(b, { cps: 3.4, max: 300, watch(q) { sane(q); assert.ok(!(q.lord.shield > top * 0.16), id + ' cannot hide behind an endless shield'); } });
    assert.ok(r.over, `${id} ends one way or the other (${r.t.toFixed(0)} s)`); wins += r.over === 'won'; time += r.t; rites += (r.seen.riteBroken || 0) + (r.seen.riteDone || 0); broken += r.seen.broken || 0; r.moves.forEach(m => shown.add(m));
  });
  assert.ok(wins >= 2, `${id} can be beaten: ${wins} of ${games}`); assert.ok(shown.size >= 4, `${id} shows ${[...shown]}`); assert.ok(rites >= games - 1, id + ' performs its rite'); assert.ok(broken >= 1, id + ' can be brought to its knees'); report.push(`${id} ${(time / games).toFixed(0)}s`);
}
// 3. Every kind of room can be cleared in every region, by tap players too.
for (let region = 0; region < 4; region++) for (const trial of ['clear', 'nests', 'guard', 'dark', 'tide', 'captain']) for (const touch of [false, true]) withSeed(region + trial + touch, () => {
  const run = runAt(region * 6 + 2, 'trial' + region, { kind: trial === 'clear' && region % 2 ? 'elite' : 'battle' }), b = Battle.create(run, { kind: run.enemy.kind, trial, touch }); const r = play(b, { cps: 4, dodge: 0.4, miss: 0.15, max: 240, watch: sane }); assert.ok(r.over === 'won' || r.over === 'lost', `${trial} in region ${region} ends`); if (region < 2) assert.equal(r.over, 'won', `${trial} can be won (region ${region})`); assert.equal(b.foes.filter(f => !f.dead && f.hp > 0 && r.over === 'won').length, 0);
});
// 4. The rules the help page promises.
withSeed('rules', () => {
  const run = runAt(1, 'rules'); run.boons = []; const b = Battle.create(run, { kind: 'battle', trial: 'clear' }); b.waves.length = 0; b.foes.length = 0; b.stage = 'fight'; const f = b.spawn('knight', b.hero.x + 180, b.hero.y, { hp: 40 }); f.spawn = 0; f.moves = []; f.word = 'stone'; f.zh = '石頭'; f.typed = 0;
  assert.equal(b.type('s'), 'hit'); assert.equal(b.type('x') === 'hit', false, 'a wrong letter does not count'); for (const c of 'tone') b.type(c); let landed = false; for (let i = 0; i < 90; i++) { b.update(1 / 60, { mx: 0, my: 0 }); landed = landed || f.hp < f.maxHp; } assert.ok(landed, 'a finished word strikes');
  assert.ok(f.word && f.word !== 'stone' && f.typed === 0, 'and the enemy gets a new one');
  const hp = run.player.hp; b.hero.inv = 0; b.hero.dashT = 0; run.player.shield = 0; assert.ok(b.strike(9, { x: b.hero.x + 10, y: b.hero.y, name: '測試' })); assert.ok(run.player.hp < hp, 'being hit hurts'); for (let i = 0; i < 40; i++) b.update(1 / 60, { mx: 0, my: 0 }); const now = run.player.hp; b.hero.inv = 0; assert.ok(b.dash(1, 0), 'a dash is ready again'); b.strike(9, { x: b.hero.x + 10, y: b.hero.y, name: '測試' }); assert.equal(run.player.hp, now, 'dashing goes through attacks');
});
// 5. On a phone words are spelled in pieces. Whatever eats letters, a key must always continue the word (a moth once left "m|inute" with no key for "i").
withSeed('bite', () => {
  const run = runAt(3, 'bite'), b = Battle.create(run, { kind: 'battle', trial: 'clear', touch: true }); b.waves.length = 0; b.foes.length = 0; b.stage = 'fight'; const f = b.spawn('mushroom', b.hero.x + 90, b.hero.y + 40, { idle: 99 }), moth = b.spawn('moth', b.hero.x - 120, b.hero.y, { idle: 99 }); f.spawn = moth.spawn = 0; f.word = 'minute'; f.zh = '分鐘'; f.typed = 0; b.word = f; b.type('m'); b.type('i'); assert.equal(f.typed, 2);
  b.begin(moth, FOES.moth.moves.find(m => m.id === 'nibble')); for (let i = 0; i < 90; i++) b.update(1 / 60, { mx: 0, my: 0 }); assert.equal(f.typed, 0, 'a whole piece is lost, never half of one'); assert.ok(b.fits(f));
  for (const list of Lexicon.LEVELS) for (const w of list) { const t = { word: w.word, typed: 0 }; let at = 0; for (const p of Lexicon.chunks(w.word)) { at += p.length; for (const n of [0, 1, 2, 3]) { t.typed = at; b.unspell(t, n, 1); assert.ok(t.typed <= at && b.fits(t), `${w.word}: ${at} letters, ${n} eaten`); } } for (let k = 1; k < w.word.length; k++) { t.typed = k; b.unspell(t, 0); assert.ok(b.fits(t), w.word + ' recovers from any stray letter'); } }
  const pc = Battle.create(runAt(3, 'bite'), { kind: 'battle', trial: 'clear' }), t = { word: 'minute', typed: 4 }; pc.unspell(t, 2, 1); assert.equal(t.typed, 2, 'on a keyboard single letters come back');
});
for (let k = 0; k < 36; k++) withSeed('thumbs' + k, () => { const run = runAt([1, 2, 3, 4, 8, 9, 14, 15, 20][k % 9], 'thumbs' + k), b = Battle.create(run, { kind: 'battle', trial: ['clear', 'dark', 'nests', 'tide'][k % 4], touch: true }); const r = play(b, { keys: Lexicon.keys, dodge: 0.3, miss: 0.2, max: 220, watch: sane }); assert.ok(r.over, 'the room ends'); });
// 6. The way in: the first room is slow and mild, later ones are not, and the hardest setting never helps.
withSeed('start', () => {
  const at = (e, difficulty, touch) => { const run = runAt(e, 'start'); run.difficulty = difficulty; return Battle.create(run, { kind: 'battle', trial: 'clear', touch }).mode; }; let last = 0; for (const e of [0, 1, 2, 3, 4, 7, 14]) { const m = at(e, 'standard', true); assert.ok(m.hit >= last, 'danger only grows'); last = m.hit; } assert.ok(at(0, 'standard', true).hit < 0.5 && at(0, 'standard', true).tele > 1.4 && at(0, 'standard', true).crowd === 1); assert.equal(at(14, 'standard', false).hit, 1); assert.deepEqual([at(0, 'veteran', true).hit, at(0, 'veteran', true).rest], [1.3, 1]);
  const b = Battle.create(Object.assign(runAt(0, 'start'), { boons: [] }), { kind: 'battle', trial: 'clear' }), kinds = new Set([...b.foes.map(f => f.type), ...b.waves.flat().map(w => w.type)]); assert.deepEqual([...kinds].sort(), ['moth', 'slime'], 'nothing that shields or eats letters in the first room'); b.stage = 'fight'; b.lesson = 5; for (const f of b.foes) { f.spawn = 0; f.idle = 0; } for (let i = 0; i < 240; i++) b.update(1 / 60, { mx: 0, my: 0 }); assert.ok(b.foes.every(f => !f.act), 'a newcomer spells the first word in peace');
});
console.log(`PASS battle: ${tricks} creature tricks, 18 guardians (${report.join(', ')}), 48 trial rooms.`);
