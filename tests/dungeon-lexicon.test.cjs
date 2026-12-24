'use strict';
// Words are the weapons: each must be spelled in plain letters, carry a meaning, and stay finishable on a phone.
const assert = require('node:assert/strict');
const L = require('../dungeon-lexicon.js');
global.window = global; require('../cards-data.js'); require('../cards-extra.js');
const cards = global.ENROOT_CARDS;

const all = new Map();
L.LEVELS.forEach((list, level) => { assert.ok(list.length >= 80, `level ${level} has a deep pool: ${list.length}`); for (const w of list) { assert.match(w.word, /^[a-z]{3,14}$/, w.word); assert.match(w.zh, /[\u4e00-\u9fff]/, w.word + ' has a Chinese meaning'); assert.ok(!all.has(w.word), w.word + ' is listed once'); all.set(w.word, level); } });
const mean = L.LEVELS.map(list => list.reduce((s, w) => s + w.word.length, 0) / list.length);
assert.ok(mean[0] < mean[1] && mean[1] < mean[2] && mean[2] <= mean[3] + 0.6, 'words grow with the journey: ' + mean.map(v => v.toFixed(1)).join(' '));

// The player's own cards join the pools.
const pools = L.pools(cards), names = new Set(pools.flat().map(w => w.word));
assert.ok(cards.filter(c => /^[a-z]{3,10}$/.test(c.word)).some(c => names.has(c.word) && !all.has(c.word)), 'card words turn up in the dungeon');
assert.ok(pools.every(p => p.every(w => w.word && w.zh)));

// Touch keys: at most four, they spell the word, and no order of taps that fits can run into a wall.
const every = new Set([...all.keys(), ...names]); for (const card of cards) if (/^[a-z]+$/i.test(card.word)) every.add(card.word.toLowerCase());
for (const word of every) {
  const parts = L.chunks(word), keys = L.keys(word);
  assert.equal(parts.join(''), word); assert.ok(parts.length <= 4 && parts.every(p => p.length), word); assert.deepEqual([...new Set(parts)].sort(), [...keys].sort(), word + ' keys are its pieces');
  assert.ok(L.solvable(word, keys), `${word} can always be finished: ${keys}`); if (keys.length > 1) assert.notEqual(keys[0], parts[0], word + ' does not give its first piece away');
  assert.deepEqual(L.keys(word), keys, 'the layout never jumps around');
}
assert.equal(L.solvable('eye', ['ey', 'e']), false, 'the trap this guards against: e first, then nothing fits'); assert.deepEqual(L.keys(''), []);

// Dealing: first letters stay unique while they can, movement letters are kept free, and recent words do not repeat.
const taken = new Set(), recent = []; for (let i = 0; i < 12; i++) { const w = L.deal(pools, { random: Math.random, level: 0, taken, avoid: new Set(['w', 'a', 's', 'd']), recent }); assert.ok(w && w.word); assert.ok(!taken.has(w.word[0]), 'each target starts with its own letter'); assert.ok(!'wasd'.includes(w.word[0]), 'movement keys stay free'); taken.add(w.word[0]); }
console.log(`PASS lexicon: ${all.size} built-in words, ${every.size} spelled out on touch keys without a dead end.`);
