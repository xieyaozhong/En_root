'use strict';
// Eight roots, each a patron with a real word family; their blessings must say exactly what they do.
const assert = require('node:assert/strict');
const B = require('../dungeon-boons.js');
const Engine = require('../dungeon-engine.js');
const { seeded } = require('./helpers/player.cjs');

const patrons = Object.values(B.PATRONS), boons = Object.values(B.BOONS);
assert.equal(patrons.length, 8); assert.equal(new Set(patrons.map(p => p.root)).size, 8, 'every patron is a different root');
for (const p of patrons) { assert.ok(p.meaning && p.lines.length >= 2 && /^#[0-9a-f]{6}$/i.test(p.color)); const roots = p.root.split(' / '); assert.ok(p.kin.length >= 3 && p.kin.filter(k => roots.some(r => k.includes(r))).length >= 2, p.id + ' shows real relatives: ' + p.kin); }
for (const p of patrons) for (const slot of ['cast', 'dash', 'rune', 'ult']) assert.ok(boons.some(b => b.patron === p.id && b.slot === slot), `${p.id} can bless ${slot}`);
assert.equal(new Set(boons.map(b => b.word)).size, boons.length, 'each blessing teaches its own word');
for (const b of boons) { assert.ok(B.SLOTS[b.slot], b.id); assert.match(b.text, /[\u4e00-\u9fff]/); for (let r = 1; r < 4; r++) if (b.v && b.slot !== 'duo') assert.notEqual(B.valueOf(b.id, r, 1), B.valueOf(b.id, 0, 1), b.id + ' is worth more when rarer'); if (b.text.includes('{v}')) assert.ok(!B.describe(b.id, 0, 1).includes('{v}')); if (b.slot === 'duo') assert.ok(b.pair && b.pair.length === 2 && b.pair.every(id => B.PATRONS[id])); }

// Offers: three different choices, nothing already owned except as an upgrade, joint blessings only when both roots are present.
const random = seeded('offers'); let levels = 0, duos = 0, swaps = 0;
for (let n = 0; n < 60; n++) {
  const run = Engine.startExpedition({ word: 'magic', zh: '魔法' }, true, 'boon' + n);
  for (let step = 0; step < 14; step++) {
    const patron = patrons[Math.floor(random() * 8)].id, offer = B.offer(run, patron, random, random());
    assert.ok(offer.length >= 1 && offer.length <= 3, 'one to three choices'); assert.equal(new Set(offer.map(c => c.id)).size, offer.length, 'no duplicates');
    for (const c of offer) {
      const d = B.BOONS[c.id], own = B.get(run, c.id); assert.ok(d.patron === patron || (d.pair && d.pair.includes(patron)), 'patrons only give their own'); if (own) { assert.equal(c.kind, 'level'); levels++; assert.ok(c.lv > own.lv || c.r > own.r, 'an upgrade improves something'); }
      if (d.slot === 'duo') { duos++; const have = B.patronsOf(run); for (const id of d.pair) assert.ok([...have].includes(id) || id === patron, 'a joint blessing needs both roots'); }
      if (c.replaces) { swaps++; assert.equal(B.BOONS[c.replaces].slot, d.slot, 'only one blessing per slot'); }
    }
    const pick = offer[Math.floor(random() * offer.length)], before = run.boons.length; B.take(run, pick); assert.ok(run.boons.length <= before + 1); assert.ok(B.has(run, pick.id));
    for (const slot of ['cast', 'dash', 'rune', 'ult']) assert.ok(run.boons.filter(b => B.BOONS[b.id].slot === slot).length <= 1, slot + ' holds one blessing');
  }
  const again = B.normalize(JSON.parse(JSON.stringify(run))); assert.deepEqual(again.boons, run.boons, 'blessings survive a save');
}
assert.ok(duos > 5 && swaps > 20, `the survey met joint blessings (${duos}) and swaps (${swaps}); ${levels} upgrades came from patrons`);
// Upgrades come from word crystals: one level more, and never a blessing the run does not have.
const keen = Engine.startExpedition({ word: 'magic' }, true, 'crystal'); for (const p of patrons.slice(0, 4)) B.take(keen, B.offer(keen, p.id, random, 0.5)[0]); for (let i = 0; i < 12; i++) { const list = B.crystals(keen, random); assert.ok(list.length && list.every(c => c.lv === B.get(keen, c.id).lv + 1)); const c = list[0], was = Number(B.valueOf(c.id, c.r, c.lv - 1)); B.take(keen, c); assert.ok(B.get(keen, c.id).lv === c.lv); assert.ok(Number.isFinite(was)); }
assert.deepEqual(B.normalize({ boons: [{ id: '__proto__' }, { id: 'ignite', r: 99, lv: -4 }, { id: 'ignite', r: 0, lv: 1 }, null, 'x'], mods: ['duplex', 'duplex', 'nope'] }), { boons: [{ id: 'ignite', r: 3, lv: 1 }], mods: ['duplex'] }, 'a damaged save cannot invent blessings');

// The forge never offers what the staff already has.
const smithy = Engine.startExpedition({ word: 'magic' }, true, 'forge'); for (let i = 0; i < Object.keys(B.MODS).length; i++) { const list = B.forge(smithy, random); if (!list.length) break; assert.ok(list.every(c => !B.hasMod(smithy, c.id))); B.take(smithy, list[0]); } assert.equal(new Set(smithy.mods).size, smithy.mods.length);
console.log(`PASS boons: ${boons.length} blessings from 8 roots, ${Object.keys(B.MODS).length} staff works, fair offers and safe saves.`);
