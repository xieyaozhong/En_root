'use strict';
// Every room, in every furniture arrangement and mirrored, must let the hero walk from the door to each exit and to the middle.
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const Rooms = require('../dungeon-rooms.js');
const Engine = require('../dungeon-engine.js');
const Battle = require('../dungeon-battle.js'); require('../dungeon-foes.js'); require('../dungeon-lords.js');
const Models = require('../dungeon-models.js');

const file = key => path.join(__dirname, '../assets/dungeon/models', key + '.webp');
function reachable(b, sx, sy) {
  const step = 20, seen = new Set([Math.round(sx / step) + ',' + Math.round(sy / step)]), queue = [[Math.round(sx / step), Math.round(sy / step)]];
  while (queue.length) { const [x, y] = queue.pop(); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = (x + dx) + ',' + (y + dy); if (seen.has(k) || !b.free((x + dx) * step, (y + dy) * step, 14, true)) continue; seen.add(k); queue.push([x + dx, y + dy]); } }
  return (x, y, slack) => { for (const k of seen) { const [a, c] = k.split(',').map(Number); if (Math.hypot(a * step - x, c * step - y) <= (slack || 26)) return true; } return false; };
}
const checked = new Set(); let layouts = 0;
function check(room, label) {
  const sign = JSON.stringify([room.key, room.mirror, room.solids.map(s => [s.x, s.y])]); if (checked.has(sign)) return; checked.add(sign); layouts++;
  assert.ok(fs.existsSync(file(room.key)), room.key + ' is painted'); assert.ok(Models.data.rooms[room.key], room.key + ' has a preview');
  const run = Engine.startExpedition({ word: 'magic' }, true, 'room'), b = Battle.create(run, { room, calm: true }); assert.ok(b.free(room.start.x, room.start.y, 14, true), label + ': the hero arrives on solid ground');
  const can = reachable(b, room.start.x, room.start.y); assert.ok(can(room.heart.x, room.heart.y, 60), label + ': the middle can be reached'); for (const d of room.doors) assert.ok(can(d.x, d.y, 70), label + ': each door can be reached');
  for (const s of room.solids) assert.ok(!Rooms.inHole(room, s.x, s.y, 0), label + ': no furniture floats over a pit');
}
const plans = new Set();
for (let seed = 0; seed < 70; seed++) for (let encounter = 0; encounter < 24; encounter++) { const run = Engine.startExpedition({ word: 'magic' }, true, 'plan' + seed); run.encounter = encounter; run.region = Math.floor(encounter / 6); const room = Rooms.forNode(run); plans.add(room.key); check(room, `${room.key} #${seed}`); assert.equal(room.region, run.region); assert.deepEqual(Rooms.forNode(run), room, 'the same place looks the same after a reload'); }
assert.equal(plans.size, 12, 'three floor plans in each of four regions');
for (const id of Object.keys(require('../dungeon-lords.js').LORDS)) { const room = Rooms.forBoss(id, 0); assert.equal(room.kind, 'arena'); assert.equal(room.key, 'stage-' + id); check(room, id); }
console.log(`PASS rooms: ${layouts} different layouts of ${plans.size} rooms and 18 arenas can all be walked.`);
