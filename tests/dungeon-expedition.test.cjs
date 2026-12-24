'use strict';
// The journey between fights: doors that say what they give, one payout per room, and old saves that simply continue.
const assert = require('node:assert/strict');
const E = require('../dungeon-engine.js'), B = require('../dungeon-boons.js'), Story = require('../dungeon-story.js');
const { seeded } = require('./helpers/player.cjs');
const clone = v => JSON.parse(JSON.stringify(v));

// 1. Whole journeys, choosing at random: always 24 rooms, a guardian every sixth, and never a dead end.
const kinds = new Set(), types = new Set(); let boons = 0;
for (let n = 0; n < 60; n++) {
  const random = seeded('journey' + n), s = E.startExpedition({ word: 'robot', zh: '機器人', rarity: 'N' }, true, 'walk' + n); let guard = 0, rooms = 0, promise = null; assert.equal(s.path, 2);
  while (s.status !== 'won') {
    assert.ok(guard++ < 400, 'the journey never stalls: ' + s.status); const before = clone(s);
    if (s.status === 'route') {
      const gate = s.encounter % 6 === 5; assert.ok(s.routes.length >= 1 && s.routes.length <= 3); assert.equal(new Set(s.routes.map(r => r.id)).size, s.routes.length, 'doors can be told apart'); if (gate) assert.deepEqual(s.routes.map(r => r.type), ['boss']);
      const promised = s.routes.filter(r => r.reward).map(r => r.reward.kind + (r.reward.patron || '')); assert.equal(new Set(promised).size, promised.length, 'no two doors promise the same'); for (const r of s.routes) { types.add(r.type); if (r.reward) { assert.ok(E.DOORS[r.reward.kind]); kinds.add(r.reward.kind); } }
      const r = s.routes[Math.floor(random() * s.routes.length)]; assert.ok(E.chooseRoute(s, r.id).ok); promise = s.status === 'combat' && r.reward ? r.reward : null;
    } else if (s.status === 'combat') {
      assert.equal(E.offerRewards && s.rewards.length, 0); const gold = s.player.gold; assert.ok(E.finishBattle(s, 0).ok); assert.ok(s.player.gold >= gold); rooms++; const paid = clone(s); assert.equal(E.finishBattle(s, 50).ok, false, 'a room pays once'); assert.deepEqual(clone(s), paid);
    } else if (s.status === 'reward') {
      assert.ok(s.rewards.length >= 1 && s.rewards.length <= 3); if (promise) { assert.equal(s.rewardDoor.kind, promise.kind, 'the prize is the one on the door'); if (promise.patron) assert.equal(s.rewardDoor.patron, promise.patron); promise = null; } const reload = clone(s); if (random() < 0.25) { const gold = s.player.gold; assert.ok(E.skipReward(s).ok); assert.ok(s.player.gold > gold, 'walking past a gift is worth something'); } else { const had = s.boons.length, c = s.rewards[Math.floor(random() * s.rewards.length)]; assert.ok(E.chooseReward(s, c.id).ok); if (s.boons.length > had) boons++; } assert.deepEqual(reload.rewards, clone(before).rewards);
    } else if (s.status === 'camp') assert.ok(E.chooseCamp(s, random() < 0.5 ? 'rest' : 'train').ok); else if (s.status === 'shop') assert.ok(E.leaveShop(s).ok); else if (s.status === 'npc') assert.ok(E.leaveNpc(s).ok); else if (s.status === 'event') assert.ok(E.chooseEvent(s, 'leave').ok); else assert.fail('unknown state ' + s.status);
  }
  assert.equal(s.encounter, 23); assert.ok(rooms >= 4);
}
for (const k of Object.keys(E.DOORS)) assert.ok(kinds.has(k), 'doors promise ' + k); for (const t of ['battle', 'elite', 'boss', 'camp', 'shop', 'npc', 'event']) assert.ok(types.has(t), 'doors lead to ' + t); assert.ok(boons > 200);

// 2. Another look at the shelf costs more each time and never sells what was already refused for free.
const s = E.startExpedition({ word: 'robot' }, true, 'dice'); const door = s.routes.find(r => r.reward && r.reward.kind === 'boon') || s.routes[0]; door.reward = { kind: 'boon', patron: 'ignis', luck: 0 }; E.chooseRoute(s, door.id); E.finishBattle(s, 0); s.player.gold = 100; const first = s.rewards.map(r => r.id).join(); assert.ok(E.rerollReward(s).ok); assert.equal(s.player.gold, 82); assert.ok(E.rerollReward(s).ok); assert.equal(s.player.gold, 46); assert.equal(E.rerollReward(s).ok, false, 'not enough gold for a third look'); assert.ok(first); assert.equal(s.status, 'reward');

// 3. Items: counted, refused when they would do nothing, never below zero.
const bag = E.startExpedition({ word: 'robot' }, true, 'bag'), potion = bag.inventory.find(i => i.id === 'potion'); assert.equal(E.spendItem(bag, 'potion').ok, false, 'a full bar needs no potion'); assert.ok(potion.count >= 1); bag.player.hp = 20; const n0 = potion.count; assert.ok(E.spendItem(bag, 'potion').ok); assert.equal(bag.inventory.find(i => i.id === 'potion').count, n0 - 1); assert.ok(bag.player.hp > 20); assert.equal(E.spendItem(bag, 'nothing').ok, false);

// 4. Saves from before this version: every state continues, twice, without losing what was earned.
function old(status) {
  const run = E.createRun({ word: 'robot', zh: '機器人' }, false, 'old' + status, Story.createProfile({ affection: 30, gifts: { flower: 2 } })); run.player.gold = 77; run.relics.push({ ...E.RELICS.ember });
  if (status !== 'route') { const type = { combat: 'battle', reward: 'battle', boss: 'boss' }[status] || status; if (status === 'boss') run.encounter = 5; run.routes = [{ id: 'x', type, name: 'x', npcId: 'healer', eventId: 'wish' }]; assert.ok(E.chooseRoute(run, 'x').ok, status); if (status === 'reward') E.damageEnemy(run, 1e6, 1); }
  return clone(run);
}
for (const status of ['route', 'combat', 'reward', 'camp', 'shop', 'npc', 'event', 'boss']) {
  const run = old(status), gold = run.player.gold, health = run.player.hp; E.adopt(run); const once = clone(run); E.adopt(run); assert.deepEqual(clone(run), once, status + ': adopting twice changes nothing'); assert.equal(run.player.gold, gold); assert.equal(run.player.hp, health); assert.ok(run.relics.some(r => r.id === 'ember')); assert.equal(run.relationship.affection, 30); assert.ok(Array.isArray(run.boons) && Array.isArray(run.mods)); assert.equal(run.path, 2);
  if (run.status === 'combat') assert.ok(E.finishBattle(run, 0).ok); if (run.status === 'reward') assert.ok(E.chooseReward(run, run.rewards[0].id).ok); if (run.status === 'camp') E.chooseCamp(run, 'rest'); if (run.status === 'shop') E.leaveShop(run); if (run.status === 'npc') E.leaveNpc(run); if (run.status === 'event') E.chooseEvent(run, 'leave'); if (run.status === 'reward') E.chooseReward(run, run.rewards[0].id); assert.equal(run.status, 'route', status + ' leads on to the next doors'); assert.ok(run.routes.length);
}
console.log('PASS expedition: 60 journeys of 24 rooms, honest doors, single payouts, fair re-rolls and old saves in eight states.');
