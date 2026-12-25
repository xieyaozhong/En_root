'use strict';
// The hall: everything in it can be reached on foot, nobody stands inside the furniture, and each thing opens something.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), Rooms = require('../dungeon-rooms.js'), Battle = require('../dungeon-battle.js'), Engine = require('../dungeon-engine.js'), D = require('../dungeon-models-data.js');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), src = read('dungeon-hall.js'), play = read('dungeon-play.js');
const room = Rooms.forHall(), run = { seed: 'hall', region: 1, encounter: 0, player: { hp: 1, maxHp: 1, shield: 0, gold: 0, power: 0 }, relics: [], companions: [], boons: [], mods: [], stats: {}, card: { word: 'magic', zh: '魔法' }, combatSchool: 'ember', difficulty: 'standard' }, b = Battle.create(run, { room, calm: true });
assert.ok(b.free(room.start.x, room.start.y, 13, true), 'the hero does not start in a wall'); assert.ok(D.rooms.hall && D.props['props-hall']);
const C = 40, W = b.gridW, H = b.gridH, D0 = new Int16Array(W * H).fill(-1), at = (x, y) => Math.floor(y / C) * W + Math.floor(x / C); let q = [at(room.start.x, room.start.y)]; D0[q[0]] = 0; while (q.length) { const n = []; for (const c of q) for (const d of [1, -1, W, -W]) { const i = c + d; if (i < 0 || i >= W * H || D0[i] >= 0 || b.block[i]) continue; D0[i] = D0[c] + 1; n.push(i); } q = n; }
const near = (x, y) => [[0, 0], [0, C], [0, -C], [C, 0], [-C, 0]].some(([a, e]) => D0[at(x + a, y + e)] >= 0);
for (const [id, [x, y]] of Object.entries(Rooms.HALL_SPOTS)) { assert.ok(near(x, y + 44), id + ' can be walked up to'); if (id !== 'gate') assert.ok(!b.free(x, y, 13, true), id + ' is solid'); }
for (const [id, [x, y]] of Object.entries(Rooms.HALL_GUESTS)) { assert.ok(Engine.NPCS[id], id); assert.ok(b.free(x, y, 13, true), id + ' stands clear of the furniture'); assert.ok(near(x, y + 36), id + ' can be reached'); }
for (const id of ['gate', 'book', 'sphere', 'drill', 'trials', 'stele', 'lamp']) assert.ok(src.includes(`'${id}'`), id + ' stands in the hall'); for (const k of ['gate', 'stars', 'review', 'lords', 'codex', 'notes', 'settings', 'help', 'resume', 'interact']) assert.match(play, new RegExp('\\b' + k + ': \\(\\) =>'), 'the hall can ' + k);
for (const name of ['lamp', 'book', 'sphere', 'trials', 'stele']) assert.ok(D.props['props-hall'].f[name], name + ' is modelled');
assert.ok(!play.includes('回到標題'), 'a run ends in the hall'); for (const id of Object.keys(Rooms.HALL_GUESTS)) if (id !== 'lumina') assert.match(src, new RegExp(id + ": \\['"), id + ' has something to say');
console.log(`PASS hall: ${Object.keys(Rooms.HALL_SPOTS).length} stations and ${Object.keys(Rooms.HALL_GUESTS).length} seats, all within reach.`);
