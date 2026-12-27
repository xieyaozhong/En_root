'use strict';
// The three copies of the game: what is open in each, what a purchase changes, and that nobody loses what they paid for.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const ROOT = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(ROOT, f), 'utf8'), source = read('dungeon-edition.js'), E = require('../dungeon-engine.js'), { seeded } = require('./helpers/player.cjs');
const deck = { ENROOT_CARDS: null }; { const w = {}; vm.runInNewContext(read('cards-data.js') + '\n' + read('cards-extra.js'), Object.assign(w, { window: w, globalThis: w, module: undefined })); deck.ENROOT_CARDS = w.ENROOT_CARDS; } assert.ok(deck.ENROOT_CARDS.length > 30);

/** One copy of the game with its own storage and, on a phone, a store that answers as told. */
async function copy(edition, store, disk = {}, search = '') {
  const root = { dataset: { edition } }, localStorage = { getItem: k => (k in disk ? disk[k] : null), setItem: (k, v) => { disk[k] = String(v); }, get length() { return Object.keys(disk).length; }, key: i => Object.keys(disk)[i] }, vault = {};
  const w = { ENROOT_CARDS: deck.ENROOT_CARDS, localStorage, document: { documentElement: root }, location: { search, reload() {} }, setTimeout, clearTimeout, performance, console };
  if (store) w.Capacitor = { isNativePlatform: () => store.native !== false, Plugins: { Preferences: { get: async ({ key }) => ({ value: vault[key] }), set: async ({ key, value }) => { vault[key] = value; } }, SplashScreen: { hide: async () => {} }, NativePurchases: store } };
  w.window = w; vm.runInNewContext(source, w); await w.DungeonEdition.ready; return { E: w.DungeonEdition, disk, root };
}
const PAID = { productIdentifier: 'wordrelic.full', purchaseState: '1' }, shop = over => Object.assign({ asked: 0, async getPurchases() { return { purchases: [] }; }, async getProduct() { return { product: { priceString: 'NT$150' } }; }, async purchaseProduct() { return PAID; }, async restorePurchases() {} }, over);

(async () => {
  const web = await copy('web'); assert.equal(web.E.standalone, false); assert.ok(web.E.open()); assert.equal(web.E.words(), 0); for (const r of [0, 1, 2, 3]) assert.ok(web.E.land(r), 'the site is whole and free');
  const full = await copy('full'); assert.ok(full.E.standalone && full.E.open()); assert.equal(full.E.words(), 0);
  const judge = await copy('judge', shop()); assert.equal(judge.E.id, 'judge'); assert.ok(judge.E.standalone && judge.E.open()); assert.equal(judge.E.words(), 0); for (const r of [0, 1, 2, 3]) assert.ok(judge.E.land(r), 'the contest APK is whole'); assert.equal(judge.E.owned, false, 'judges never need a purchase');
  assert.equal((await copy('web', null, {}, '?edition=app')).E.id, 'web', 'the address bar changes nothing without debug');
  assert.equal((await copy('web', null, {}, '?debug=1&edition=judge')).E.id, 'judge');

  // The app before buying: the first land and nothing else. The lock is met at the door out of it, never earlier.
  const app = await copy('app', shop()); assert.equal(app.E.open(), false); assert.equal(app.E.words(), 200); assert.equal(app.E.price, 'NT$150'); assert.deepEqual([0, 1, 2, 3].map(app.E.land), [true, false, false, false]);
  for (let n = 0; n < 12; n++) {
    const random = seeded('lock' + n), s = E.startExpedition({ word: 'robot', zh: '機器人', rarity: 'N' }, false, 'lock' + n); let doors = 0, guard = 0;
    while (s.status !== 'route' || app.E.land(s.region)) { assert.ok(guard++ < 200); if (s.status === 'route') { doors++; assert.ok(E.chooseRoute(s, s.routes[Math.floor(random() * s.routes.length)].id).ok); } else if (s.status === 'combat') E.finishBattle(s, 0); else if (s.status === 'reward') E.chooseReward(s, s.rewards[0].id); else if (s.status === 'camp') E.chooseCamp(s, 'rest'); else if (s.status === 'shop') E.leaveShop(s); else if (s.status === 'npc') E.leaveNpc(s); else if (s.status === 'event') E.chooseEvent(s, 'leave'); }
    assert.equal(doors, 6, 'six rooms are free, the guardian among them'); assert.equal(s.encounter, 6);
  }
  assert.match(read('dungeon-play.js'), /if \(!Edition\.land\(G\.run\.region\)\) \{[^}]*Study\.fullSheet\('land'/, 'every door asks'); assert.match(read('dungeon-play.js'), /Edition\.land\(REGION_OF\[id\]\) \? startTrial/, 'so do the trials');

  // Buying.
  let told = 0; app.E.onChange(v => { told += v ? 1 : 0; }); const got = await app.E.buy(); assert.ok(got.ok && app.E.open() && app.E.land(3)); assert.equal(app.E.words(), 0); assert.equal(told, 1);
  const offline = shop({ async getPurchases() { throw new Error('offline'); }, async getProduct() { throw new Error('offline'); } }); assert.ok((await copy('app', offline, { ...app.disk })).E.open(), 'on a plane the game stays unlocked');
  const cancelled = await copy('app', shop({ async purchaseProduct() { throw new Error('User cancelled'); } })); assert.deepEqual({ ...(await cancelled.E.buy()) }, { ok: false, message: '' }); assert.equal(cancelled.E.open(), false);
  const pending = await copy('app', shop({ async purchaseProduct() { return { ...PAID, purchaseState: '2' }; } })), p = await pending.E.buy(); assert.equal(p.ok, false); assert.match(p.message, /處理/); assert.equal(pending.E.open(), false);
  const broken = await copy('app', shop({ async purchaseProduct() { throw new Error('BILLING_UNAVAILABLE'); } })), b = await broken.E.buy(); assert.equal(b.ok, false); assert.match(b.message, /沒有扣款/);
  const paidAnyway = await copy('app', shop({ async purchaseProduct() { this.paid = true; throw new Error('connection lost'); }, async getPurchases() { return { purchases: this.paid ? [PAID] : [] }; } })); assert.ok((await paidAnyway.E.buy()).ok, 'money taken means the game opens');
  const later = await copy('app', shop({ async getPurchases() { return { purchases: [PAID] }; } })); assert.ok(later.E.open(), 'a new phone with the same account'); assert.ok((await later.E.restore()).ok);
  const refunded = await copy('app', shop({ async getPurchases() { return { purchases: [{ ...PAID, revocationDate: '2027-01-01' }] }; } })); assert.equal(refunded.E.open(), false); assert.match((await refunded.E.restore()).message, /沒有購買紀錄/);
  const other = await copy('app', shop({ async getPurchases() { return { purchases: [{ ...PAID, productIdentifier: 'something.else' }] }; } })); assert.equal(other.E.open(), false);
  const browser = await copy('app', shop({ native: false })); assert.match((await browser.E.buy()).message, /手機的 App/); assert.equal(browser.E.haptic(20), false); assert.equal(browser.E.voice(), null);

  // The card album: three to start with, one new card for every guardian, never the same twice, and an end.
  const a = await copy('app', shop()), random = seeded('album'); assert.deepEqual([...a.E.cards()].map(c => c.word), ['predict', 'portable', 'erupt']); const all = deck.ENROOT_CARDS.length, seen = new Set([...a.E.cards()].map(c => c.word));
  for (let i = 3; i < all; i++) { const c = a.E.award(random); assert.ok(c && !seen.has(c.word)); seen.add(c.word); } assert.equal(a.E.award(random), null, 'a full album gives nothing'); assert.equal(a.E.cards().length, all); assert.ok(a.E.album().fresh.length); a.E.seenCards(); assert.equal(a.E.album().fresh.length, 0);
  const torn = await copy('app', shop(), { enroot_app_v1: '{"cards":["nonsense"],"fresh":7}', enroot_unlock_v1: 'x' }); assert.equal(torn.E.cards().length, 3, 'a damaged save starts over with three cards'); assert.equal(torn.E.open(), false);

  // What the stores ask for: a way to restore, no other way to pay, and no link out of the app that sells something.
  const study = read('dungeon-study.js'); assert.ok(study.includes('恢復購買') && study.includes('隱私權政策')); assert.ok(!/stripe|paypal|gumroad|ko-fi/i.test(study + read('dungeon-play.js') + read('dungeon-hall.js')));
  assert.ok(study.includes('CC BY-SA 4.0') && study.includes("Edition.id === 'judge'") && study.includes('完整開放，無需購買'), 'About names the contest APK and the CC BY-SA dataset');
  const legal = read('assets/dungeon/licenses.txt'); assert.ok(legal.includes('CC BY-SA 4.0') && legal.includes('kknono668') && legal.includes('CMU Pronouncing Dictionary'));
  assert.match(read('tools/build.mjs'), /edition === 'judge'/); assert.match(read('app/package.json'), /"build:judge"/);
  console.log(`PASS edition: site, app, download and judge; six free rooms, one lock; bought, pending, cancelled, refunded, restored, offline; ${all} cards.`);
})().catch(e => { console.error(e); process.exit(1); });
