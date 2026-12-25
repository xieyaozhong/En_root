'use strict';
// The battlefield is for words to spell, not for reading. Orders stay short, explanations wait on the pause page, and choices fit one glance.
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const B = require('../dungeon-boons.js'), Engine = require('../dungeon-engine.js'), Rooms = require('../dungeon-rooms.js'), { LORDS } = require('../dungeon-lords.js');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), play = read('dungeon-play.js'), scene = read('dungeon-scene.js'), html = read('dungeon.html');
const part = (from, to) => { const a = play.indexOf(from), z = play.indexOf(to, a); assert.ok(a > 0 && z > a, from); return play.slice(a, z); };

// While fighting: nothing longer than a glance.
const fight = part('function react(e)', 'function learn(') + part('function tutorial()', 'endings */'), said = [...fight.matchAll(/'([^']*[\u4e00-\u9fff][^']*)'/g)].map(m => m[1]);
assert.ok(said.length > 10); for (const s of said) assert.ok(s.length <= 12, `too long for a fight: ${s}`);
for (const [, label] of read('dungeon-battle.js').matchAll(/label: (?:\(?[A-Z, ]*\)?|\(\)) => \(?([^,}]*)/g)) for (const [, s] of label.matchAll(/'([^']*)'/g)) assert.ok(s.length <= 8, `goal: ${s}`);

// A guardian's advice exists, but only the pause page and the page after a defeat may show it.
for (const [id, d] of Object.entries(LORDS)) { assert.ok(d.tip && d.ult.name.length <= 7, id); assert.ok(d.name.length + d.ult.name.length <= 14, id + ' shares one line with its rite'); }
assert.ok(!/toast\([^)]*\.(tip|hint)|banner\([^)]*\.(tip|hint|subtitle)/.test(play)); assert.ok(play.includes('advice()') && !(fight + part('function hud()', 'function touchHud(')).includes('advice('), 'never on the battlefield'); assert.match(html, /class="bossName"><b><\/b><span id="rite"/);
for (const t of Object.values(Rooms.TRIALS)) assert.ok(t.name && t.hint);
// The meaning of a word belongs to the word being spelled, or stands in for letters that are hidden.
assert.match(scene, /!\(focus \|\| veil \|\| hush \|\| o\.secret\)/);

// Choices: one idea, its number, and any price.
const glance = (s, n, id) => { assert.ok(s && s.length <= n, `${id}: ${s}`); assert.ok(!/[。；]$/.test(s), id + ' is a note, not a sentence'); };
for (const b of Object.values(B.BOONS)) glance(B.describe(b.id, 0, 1), 34, b.id); for (const m of Object.values(B.MODS)) glance(m.text, 32, m.id); for (const r of Object.values(Engine.RELICS)) glance(r.description, 34, r.id); for (const i of Object.values(Engine.ITEMS)) glance(i.description, 20, i.id);
for (const [id, cost] of [['bloodsigil', '減半'], ['hollowcoin', '＋25%'], ['fracture', '−24']]) assert.ok(Engine.RELICS[id].description.includes(cost), id + ' still names its price'); assert.match(Engine.NPCS.lantern.helpDescription, /1 瓶藥水/);
console.log(`PASS text: ${said.length} battle lines of at most ${Math.max(...said.map(s => s.length))} characters, ${Object.keys(B.BOONS).length + Object.keys(B.MODS).length + Object.keys(Engine.RELICS).length} choices that fit a glance.`);
