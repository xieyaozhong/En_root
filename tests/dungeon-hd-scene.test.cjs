'use strict';
// Runs the shipping HD scene against the real engine with a recording canvas: every room, guardian and
// screen shape must draw without a broken coordinate or an unbalanced state, and the window that follows
// the hero on upright phones must never lose them. How it looks is checked by eye in a browser.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const Engine = require('../dungeon-engine.js');
const Arena = require('../dungeon-arena.js');
const Explore = require('../dungeon-explore.js');

class Context {
  constructor(canvas) { this.canvas = canvas; this.reset(); this.globalAlpha = 1; this.imageSmoothingEnabled = true; }
  reset() { this.depth = 0; this.calls = 0; this.texts = []; this.images = 0; this.stack = []; this.matrix = [1, 0, 0, 1, 0, 0]; }
  check(name, args) { this.calls++; for (const a of args) if (typeof a === 'number') assert.ok(Number.isFinite(a), `${name} receives finite coordinates`); assert.ok(this.globalAlpha >= 0 && this.globalAlpha <= 1.0001, 'opacity stays valid'); }
  save() { this.depth++; this.stack.push([this.globalAlpha, [...this.matrix]]); }
  restore() { assert.ok(this.depth > 0, 'every restore has a save'); this.depth--; [this.globalAlpha, this.matrix] = this.stack.pop(); }
  translate(x, y) { this.check('translate', [x, y]); const m = this.matrix; m[4] += m[0] * x + m[2] * y; m[5] += m[1] * x + m[3] * y; }
  scale(x, y) { this.check('scale', [x, y]); const m = this.matrix; m[0] *= x; m[1] *= x; m[2] *= y; m[3] *= y; }
  rotate(a) { this.check('rotate', [a]); }
  setTransform(...m) { if (m.length === 6) { this.check('setTransform', m); this.matrix = m; } }
  getTransform() { const [a, b, c, d, e, f] = this.matrix; return { a, b, c, d, e, f }; }
  measureText(t) { return { width: String(t).length * 11 }; }
  createLinearGradient(...a) { this.check('gradient', a); return { addColorStop(o, c) { assert.ok(o >= 0 && o <= 1 && !/NaN|undefined/.test(c), 'gradient stop ' + o + ' ' + c); } }; }
  createRadialGradient(...a) { assert.ok(a[2] >= 0 && a[5] >= 0, 'radii are positive'); return this.createLinearGradient(...a); }
  createPattern() { return {}; }
  drawImage(img, ...a) { assert.ok(img, 'an image is supplied'); this.check('drawImage', a); this.images++; }
  fillText(t, x, y) { this.check('fillText', [x, y]); this.texts.push([String(t), this.matrix[0] * x + this.matrix[4], this.matrix[3] * y + this.matrix[5]]); }
}
for (const name of ['fillRect', 'clearRect', 'strokeRect', 'beginPath', 'closePath', 'moveTo', 'lineTo', 'arcTo', 'fill', 'stroke', 'clip', 'ellipse', 'arc', 'rect', 'roundRect', 'setLineDash', 'quadraticCurveTo', 'bezierCurveTo', 'strokeText'])
  Context.prototype[name] = function (...a) { if (name === 'arc') assert.ok(a[2] >= 0, 'arc radius is positive'); if (name === 'ellipse') assert.ok(a[2] >= 0 && a[3] >= 0, 'ellipse radii are positive'); this.check(name, a.filter(v => typeof v === 'number')); };

function page({ models = true, stage = [960, 540] } = {}) {
  const canvas = () => { const cv = { width: 0, height: 0, style: {}, offsetLeft: 0, offsetTop: 0, clientWidth: stage[0], clientHeight: stage[1], addEventListener() {} }; const c = new Context(cv); cv.getContext = () => c; return cv; };
  const style = { setProperty(k, v) { assert.ok(!/NaN|undefined/.test(v), k + ' is a real length'); } };
  const classes = () => { const set = new Set(); return { add: x => set.add(x), remove: x => set.delete(x), contains: x => set.has(x), toggle: (x, on) => (on ? set.add(x) : set.delete(x)) }; };
  const panel = () => ({ hidden: false, style, textContent: '✦', offsetWidth: 120, offsetHeight: 40, classList: classes() });
  const chant = panel(), note = panel(), host = { clientWidth: stage[0], clientHeight: stage[1], style, dataset: {}, classList: classes(), querySelector: q => (q === '#chantQte' ? chant : q === '#castFeedback' ? note : null) };
  const surface = canvas(); surface.parentElement = surface.parentNode = host;
  class Image { constructor() { this.complete = false; this.naturalWidth = 0; } set src(v) { this.url = v; this.complete = true; this.naturalWidth = 64; this.width = 64; if (this.onload) this.onload(); } get src() { return this.url; } }
  const document = { createElement: () => canvas(), body: { dataset: { quality: 'high' }, classList: classes() }, querySelector: () => null, getElementById: () => null };
  const window = { devicePixelRatio: 3, localStorage: { getItem: k => (k === 'dungeon_hd_models' && !models ? 'off' : null), setItem() {}, removeItem() {} }, document, requestIdleCallback: f => f(), addEventListener() {} };
  const box = { window, document, Image, performance: { now: () => clock.now }, console, setTimeout: f => f(), matchMedia: () => ({ matches: false }), localStorage: window.localStorage };
  const clock = { now: 0 };
  for (const file of ['dungeon-boss-identity.js', 'dungeon-hd-renderer.js', 'dungeon-renderer.js', 'dungeon-character.js', 'dungeon-enemy-character.js', 'dungeon-arena-renderer.js', 'dungeon-models-data.js', 'dungeon-models.js', 'dungeon-hd-scene.js'])
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), box, { filename: file });
  const renderer = new window.DungeonArenaRenderer(surface), ctx = surface.getContext('2d');
  return { window, document, renderer, ctx, host, surface, clock,
    draw(run, extra = {}) { clock.now += 40; ctx.reset(); renderer.draw({ run, focus: false, paused: false, reducedMotion: false, ...extra }, clock.now); assert.equal(ctx.depth, 0, 'the frame leaves the canvas as it found it'); return ctx; } };
}
const start = (seed = 31) => Engine.createRun({ word: 'robot', zh: '機器人', rarity: 'N' }, true, seed);
function battle(region, room) { const run = start(); run.region = region; run.encounter = region * 6 + 1; if (room) run.floorPlan[run.encounter] = { roomId: room, layout: 0, formation: 'balanced', omen: 'none' }; run.routes = [{ id: 'battle', type: 'battle', name: 'b' }]; Engine.chooseRoute(run, 'battle'); Arena.ensure(run); return run; }
function duel(id) {
  const run = start(); const region = Engine.BOSS_POOLS.findIndex(pool => pool.includes(id));
  if (region >= 0) { run.region = region; run.encounter = region * 6 + 5; run.bossRoster[region] = id; run.routes = [{ id: 'boss', type: 'boss', name: 'g' }]; Engine.chooseRoute(run, 'boss'); }
  else { run.routes = [{ id: 'npc', type: id === 'merchant' ? 'shop' : 'npc', npcId: id, name: 'n' }]; Engine.chooseRoute(run, 'npc'); assert.ok(Engine.challengeNpc(run, Engine.NPCS[id].challengeWord).ok); }
  Arena.ensure(run); return run;
}
const step = (run, n, input = {}) => { for (let i = 0; i < n; i++) Arena.update(run, 0.05, input); };

for (const stage of [[960, 540], [376, 335], [376, 212]]) {
  const tall = stage[0] / stage[1] < 1.7, p = page({ stage }), { renderer, surface } = p, label = stage.join('×');
  p.draw(null); assert.ok(p.ctx.images > 0, label + ' lobby is painted');
  assert.equal(renderer.viewW < 960, tall, label + (tall ? ' shows a window' : ' shows the whole room'));
  assert.equal(surface.width / surface.height, renderer.viewW / 540, 'the canvas has the proportions of its window');

  // Exploration: doors, conversation, shop, camp and rewards.
  const travel = start(); Explore.ensure(travel); p.draw(travel);
  if (tall) for (const o of travel.exploration.objects) assert.ok(p.ctx.texts.some(([t]) => t.replace(/[◂▸ …]/g, '').startsWith(o.name.slice(0, 3))), o.name + ' is named even when it lies outside the window');
  // Every room and region, with movement, hazards and shots on screen.
  for (const [i, room] of Arena.ROOMS.entries()) {
    const run = battle(i % 4, room.id); run.arena.player.invulnerable = 1e6; step(run, 60, { x: i % 2 ? 1 : -1 }); p.draw(run); step(run, 20, { y: 1 }); p.draw(run, { focus: true }); p.draw(run, { paused: true }); p.draw(run, { reducedMotion: true });
    const x = run.arena.player.x, left = renderer.viewX, right = left + renderer.viewW; assert.ok((left === 0 || x - left >= 60) && (right === 960 || right - x >= 60), `${label} keeps the hero in sight in ${room.id}`);
    assert.ok(renderer.viewX >= 0 && renderer.viewX + renderer.viewW <= 960, 'the window never leaves the room');
  }
  // All eighteen guardians: entrance, fight, second phase, defeat.
  for (const id of [...Engine.BOSS_POOLS.flat(), ...Object.keys(Engine.NPCS)]) {
    const run = duel(id), foe = run.arena.enemies[0]; run.arena.player.invulnerable = 1e6;
    p.draw(run); step(run, 12); p.draw(run); assert.equal(p.host.dataset.cinematic, '1', id + ' gets an entrance'); step(run, 40); p.draw(run); assert.equal(p.host.dataset.cinematic, undefined, 'and then the curtain lifts');
    for (let i = 0; i < 5; i++) { step(run, 25, { x: i % 2 ? 1 : -1 }); p.draw(run); }
    Engine.damageEnemy(run, Math.ceil(run.enemy.maxHp * 0.55), 1); step(run, 30); p.draw(run); assert.equal(run.enemy.phase, 2);
    run.arena.effects.push({ id: 'end-' + id, kind: 'death', x: foe.x, y: foe.y, r: 60, boss: true, actor: { ...foe }, life: 1.2, maxLife: 1.2 });
    Engine.damageEnemy(run, 1e6, 1); const last = run.status === 'won'; if (!last) Explore.ensure(run); p.draw(run); // the last guardian ends the expedition where they fell
    assert.equal(p.host.dataset.holding, last ? undefined : '1', id + ' falls on the battlefield, not in the treasure room');
    for (let i = 0; i < 70; i++) p.draw(run); assert.equal(p.host.dataset.holding, undefined, 'and the scene moves on by itself');
  }
}

// On a tall stage, arrows point at foes outside the window.
{
  const p = page({ stage: [376, 335] }), run = battle(0, 'spring'); run.arena.player.x = 850; run.arena.player.y = 300; run.arena.enemies.forEach((e, i) => { e.x = i ? 110 + i * 20 : 760; e.y = 200 + i * 60; e.active = true; });
  for (let i = 0; i < 60; i++) p.draw(run); const lost = run.arena.enemies.filter(e => e.x < p.renderer.viewX - 4); assert.ok(lost.length >= 1, 'the fixture has foes out of sight'); let arrows = 0; const method = p.renderer.edgeMarkers;
  p.renderer.edgeMarkers = function (c, active, ...rest) { const before = c.calls; method.call(this, c, active, ...rest); arrows = c.calls - before; }; p.draw(run); assert.ok(arrows > 0);
}
// Switched off, or on a machine without the models, the older renderer takes over at full width.
{
  const p = page({ models: false, stage: [376, 335] }), run = battle(1, 'pillars'); p.draw(null); p.draw(run);
  assert.equal(p.renderer.viewW, 960); assert.equal(p.surface.width / p.surface.height, 960 / 540); assert.equal(p.document.body.classList.contains('hd-scene'), false, 'the stylesheet keeps the wide stage');
}
// The picture's resolution follows the resolution flag; the quality flag alone only trims decoration.
{
  const p = page(), run = battle(0); p.document.body.dataset.quality = 'low'; p.draw(run); assert.equal(p.surface.width, 1920); p.document.body.dataset.resolution = 'low'; p.draw(run); assert.equal(p.surface.width, 960);
}
console.log('PASS HD scene: 13 rooms, 18 guardians with entrance, second phase and defeat, wide and upright stages, hero always in view, door labels and foe arrows at the rim, classic fallback and resolution steps');
