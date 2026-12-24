/* Word Relic — how the small creatures fight.
 *
 * Each species has two or three moves, dealt like cards by DungeonBattle. A move is a generator: show the
 * intention, commit, leave an opening. `b` is the battle, `f` the creature.
 *   act(f, 'windup' | 'active' | 'recover', seconds)  sets the pose and returns the seconds to wait
 */
(function (root, factory) {
  'use strict';
  const node = typeof module === 'object' && module.exports, Battle = node ? require('./dungeon-battle.js') : root.DungeonBattle, api = factory(Battle);
  if (node) module.exports = api;
  if (root) root.DungeonFoes = api;
})(typeof window !== 'undefined' ? window : globalThis, function (Battle) {
  'use strict';
  const { TAU, clamp } = Battle, D = b => 1 + b.region * 0.32, hypot = Math.hypot;
  const dist = (b, f) => hypot(b.hero.x - f.x, b.hero.y - f.y);
  /** Leaps to a spot and lands with a blast. */
  function* leap(b, f, x, y, r, t, dmg, o) {
    const p = b.near(x, y, f.r, !f.fly); b.circle(p.x, p.y, r, t + 0.02, dmg, { owner: f, ...o }); t *= b.mode.tele; const d = hypot(p.x - f.x, p.y - f.y), a = Math.atan2(p.y - f.y, p.x - f.x); b.act(f, 'active', t); b.lunge(f, a, d, t, { air: true }); f.leapT = t; f.leapD = t; f.leapH = Math.min(110, 46 + d * 0.16);
    yield t; f.x = p.x; f.y = p.y; f.leapT = 0;
  }
  const minis = (b, f, n) => { for (let i = 0; i < n; i++) { const a = i / n * TAU + 0.6, p = b.near(f.x + Math.cos(a) * 44, f.y + Math.sin(a) * 34, 12, true); b.spawn(f.type, p.x, p.y, { hp: 0.32, scale: 0.68, minion: true, spawn: 0.35, set: { mini: true } }); } };

  const FOES = {
    // ------------------------------------------------------------------ 苔光秘林
    slime: {
      name: '墨滴史萊姆', hp: 30, r: 19, h: 44, speed: 74, words: 0, reach: 60, mat: 'slime', color: '#5fd0b8',
      onDeath(b, f) { if (f.elite || (!f.mini && b.region > 0 && b.random() < 0.3)) minis(b, f, f.elite ? 3 : 2); },
      moves: [
        { id: 'hop', max: 330, *run(b, f) { b.aimAt(f); yield b.act(f, 'windup', 0.5); const h = b.hero; yield* leap(b, f, h.x + h.vx * 0.22, h.y + h.vy * 0.22, f.elite ? 66 : 48, 0.52, 9 * D(b)); if (f.elite) b.wave(f.x, f.y, { max: 230, v: 220, dmg: 8 * D(b), color: '#6fe0c4' }); yield b.act(f, 'recover', 0.55); } },
        { id: 'ink', min: 150, *run(b, f) { const a = b.aimAt(f); yield b.act(f, 'windup', 0.55); b.act(f, 'active', 0.3); const n = f.elite ? 3 : 1; b.fan(f.x, f.y - 16, a, n, 0.7, 215, 7 * D(b), { kind: 'ink', r: 10, color: '#3fae9c', life: 1.6, onEnd: (B, s) => B.zone(s.x, s.y + 12, 46, 3.4, { kind: 'ink', dmg: 0, slow: 0.55 }), onHit: (B, s) => B.zone(s.x, s.y + 12, 46, 3.4, { kind: 'ink', dmg: 0, slow: 0.55 }) }); yield 0.3; yield b.act(f, 'recover', 0.4); } }
      ]
    },
    moth: {
      name: '噬字飛蛾', hp: 25, r: 15, h: 58, speed: 98, fly: true, words: 0, keep: 215, mat: 'wing', color: '#b48cf0',
      moves: [
        { id: 'dust', max: 460, *run(b, f) { b.aimAt(f); yield b.act(f, 'windup', 0.58); const a = b.aimAt(f); b.act(f, 'active', 0.35); b.fan(f.x, f.y - 30, a, f.elite ? 7 : 3, f.elite ? 1.5 : 0.62, 168, 7 * D(b), { kind: 'dust', r: 8, color: '#c79bff' }); yield 0.35; yield b.act(f, 'recover', 0.35); } },
        { id: 'swoop', max: 380, *run(b, f) { const a = b.aimAt(f), d = clamp(dist(b, f) + 90, 190, 380); b.line(f.x, f.y, a, d, 40, 0.62, 0, { owner: f }); yield b.act(f, 'windup', 0.64); b.act(f, 'active', 0.36); yield b.lunge(f, a, d, 0.36, { dmg: 9 * D(b), kind: 'bite', reach: 8, air: true }); yield b.act(f, 'recover', 0.6); } },
        { id: 'nibble', min: 90, max: 420, w: -0.8, if: b => (b.run.encounter || 0) > 1 && !!b.word && b.word.kind !== 'support' && b.word.typed > 1, *run(b, f) { b.aimAt(f); yield b.act(f, 'windup', 0.7); const t = b.word; b.act(f, 'active', 0.3); if (t && t.word && t.typed > 1 && dist(b, f) < 440) { b.unspell(t, 2, 1); b.emit('nibble', { t, f }); } yield 0.3; yield b.act(f, 'recover', 0.9); } }
      ]
    },
    mushroom: {
      name: '孢子書靈', hp: 36, r: 18, h: 50, speed: 56, words: 0.35, keep: 170, mat: 'plant', color: '#f0a878',
      moves: [
        { id: 'spores', *run(b, f) { b.aimAt(f); yield b.act(f, 'windup', 0.5); b.act(f, 'active', 0.7); for (let i = 0; i < (f.elite ? 5 : 3); i++) { const h = b.hero; b.circle(h.x + (i ? b.range(-74, 74) : 0), h.y + (i ? b.range(-56, 56) : 0), 50, 0.95, 8 * D(b), { owner: f, color: '#ffb27a', kind: 'spore', then: (B, q) => B.zone(q.x, q.y, 42, B.region ? 2.6 : 1.9, { kind: 'spore', dmg: (B.region ? 3 : 2) * D(B), slow: 0.8 }) }); yield 0.24; } yield b.act(f, 'recover', 0.7); } },
        { id: 'puff', max: 130, w: 1.4, *run(b, f) { b.circle(f.x, f.y, 104, 0.72, 10 * D(b), { owner: f, color: '#ffb27a', kind: 'spore' }); yield b.act(f, 'windup', 0.72); b.act(f, 'active', 0.3); b.burst(f.x, f.y - 12, f.elite ? 12 : 6, 120, 6 * D(b), { kind: 'dust', r: 7, color: '#ffc79a', life: 2.4 }); yield 0.3; yield b.act(f, 'recover', 0.7); } },
        { id: 'chapter', if: (b, f) => (b.run.encounter || 0) > 1 && b.foes.some(o => o !== f && !o.dead && o.shield <= 0 && !(b.t < (o.blessT || 0)) && hypot(o.x - f.x, o.y - f.y) < 280), *run(b, f) { yield b.act(f, 'windup', 0.8); b.act(f, 'active', 0.4); for (const o of b.foes) if (!o.dead && o !== f && o.spawn <= 0 && hypot(o.x - f.x, o.y - f.y) < 290) { if (b.t < (o.blessT || 0)) continue; o.blessT = b.t + 10; o.shield = Math.max(o.shield, Math.round(o.maxHp * (o.boss ? 0.03 : 0.22))); b.emit('blessed', { t: o, from: f }); } yield 0.4; yield b.act(f, 'recover', 0.8); } }
      ]
    },
    // ------------------------------------------------------------------ 碎月書庫
    wisp: {
      name: '失語月靈', hp: 25, r: 15, h: 52, speed: 92, fly: true, words: 0.3, keep: 230, mat: 'spirit', color: '#a9c8ff',
      moves: [
        { id: 'orb', *run(b, f) { b.aimAt(f); yield b.act(f, 'windup', 0.6); const a = b.aimAt(f); b.act(f, 'active', 0.3); for (let i = 0; i < (f.elite ? 3 : 1); i++) b.shot(f.x, f.y - 26, a + (i - (f.elite ? 1 : 0)) * 0.8, 138, 8 * D(b), { kind: 'moon', r: 12, home: 1.35, homeT: 2.8, life: 4.6, color: '#bcd4ff', slow: [0.6, 1.3] }); yield 0.3; yield b.act(f, 'recover', 0.4); } },
        { id: 'blink', *run(b, f) { yield b.act(f, 'windup', 0.35); f.hidden = true; if (b.word === f) b.word = null; b.emit('vanish', { x: f.x, y: f.y - 20 }); yield 0.45; const p = b.spot(120, 190, f.r); f.x = p.x; f.y = p.y; f.hidden = false; b.emit('vanish', { x: f.x, y: f.y - 20, back: true }); b.circle(f.x, f.y, 74, 0.55, 7 * D(b), { owner: f, color: '#a9c8ff', kind: 'frost', slow: [0.6, 1.2] }); yield b.act(f, 'windup', 0.55); b.act(f, 'active', 0.3); b.burst(f.x, f.y - 20, f.elite ? 14 : 8, 128, 6 * D(b), { kind: 'moon', r: 7, color: '#bcd4ff', life: 2.6, a0: b.random() }); yield 0.3; yield b.act(f, 'recover', 0.7); } },
        { id: 'hush', w: -0.6, if: b => !(b.hushT > b.clock), *run(b, f) { yield b.act(f, 'windup', 0.8); b.act(f, 'active', 0.3); b.hushT = b.clock + 9; b.hush = b.clock + 4.2; b.emit('hush', { x: f.x, y: f.y, t: 4.2 }); yield 0.3; yield b.act(f, 'recover', 0.8); } }
      ]
    },
    knight: {
      name: '空頁守衛', hp: 46, r: 20, h: 72, speed: 66, heavy: true, words: 0.7, reach: 58, mat: 'metal', color: '#c9c2e8',
      tick(b, f) { f.guarded = f.act || f.stun > 0 || f.broken > 0 || f.hurtT > 0.1 ? 0 : 0.55; },
      moves: [
        { id: 'slash', max: 150, w: 0.6, *run(b, f) { for (let i = 0; i < (f.elite ? 3 : 2); i++) { const a = b.aimAt(f), t = i ? 0.42 : 0.62; b.cone(f.x, f.y, a, 1.9, 116, t, 11 * D(b), { owner: f, kind: 'slash' }); yield b.act(f, 'windup', t); b.act(f, 'active', 0.2); b.lunge(f, a, 46, 0.16); yield 0.24; } yield b.act(f, 'recover', 0.8); } },
        { id: 'charge', min: 150, *run(b, f) { const a = b.aimAt(f), len = clamp(dist(b, f) + 130, 300, 470); b.line(f.x, f.y, a, len, 58, 0.82, 0, { owner: f }); yield b.act(f, 'windup', 0.82); b.act(f, 'active', 0.5); yield b.lunge(f, a, len, 0.5, { dmg: 13 * D(b), wall: 1.5, kind: 'bash', reach: 12 }); yield b.act(f, 'recover', 0.8); } }
      ]
    },
    eye: {
      name: '凝視魔眼', hp: 30, r: 17, h: 60, speed: 60, fly: true, words: 0.5, keep: 285, mat: 'flesh', color: '#d59bff',
      moves: [
        { id: 'laser', *run(b, f) { let a = b.aimAt(f); const q = b.line(f.x, f.y, a, 760, 26, 1.0, 12 * D(b), { owner: f, color: '#d59bff', beam: 0.4, kind: 'beam', high: 30 }); b.act(f, 'windup', 1); for (let i = 0; i < 12; i++) { yield 0.055; a = b.aimAt(f); q.a = a; q.x = f.x; q.y = f.y; } yield 0.36; yield b.act(f, 'active', 0.45); yield b.act(f, 'recover', 0.7); } },
        { id: 'stare', *run(b, f) { yield b.act(f, 'windup', 0.55); b.act(f, 'active', 0.8); for (let i = 0; i < (f.elite ? 9 : 5); i++) { const a = b.aimAt(f); b.shot(f.x, f.y - 28, a + b.range(-0.09, 0.09), 235, 7 * D(b), { kind: 'eye', r: 7, color: '#e6b8ff' }); yield 0.14; } yield b.act(f, 'recover', 0.6); } }
      ]
    },
    // ------------------------------------------------------------------ 失名王座
    shade: {
      name: '失名幽影', hp: 28, r: 16, h: 74, speed: 112, fly: true, words: 0.6, reach: 46, circle: true, mat: 'spirit', color: '#ff8f8f',
      moves: [
        { id: 'backstab', w: 0.5, *run(b, f) { yield b.act(f, 'windup', 0.3); f.hidden = true; if (b.word === f) b.word = null; b.emit('vanish', { x: f.x, y: f.y - 30 }); yield 0.5; const h = b.hero, p = b.near(h.x - h.fx * 62, h.y - h.fy * 50, f.r, false); f.x = p.x; f.y = p.y; f.hidden = false; b.emit('vanish', { x: f.x, y: f.y - 30, back: true }); const a = b.aimAt(f); b.cone(f.x, f.y, a, 1.7, 112, 0.5, 13 * D(b), { owner: f, kind: 'slash' }); yield b.act(f, 'windup', 0.5); b.act(f, 'active', 0.22); b.lunge(f, a, 60, 0.18); yield 0.26; yield b.act(f, 'recover', 0.85); } },
        { id: 'crescents', min: 120, *run(b, f) { b.aimAt(f); yield b.act(f, 'windup', 0.55); const a = b.aimAt(f); b.act(f, 'active', 0.3); for (const s of f.elite ? [-1, 1, -0.4, 0.4] : [-1, 1]) b.shot(f.x, f.y - 24, a + s * 0.75, 260, 9 * D(b), { kind: 'blade', r: 11, spin: -s * 1.25, life: 2.6, color: '#ff9d9d' }); yield 0.3; yield b.act(f, 'recover', 0.55); } }
      ]
    },
    golem: {
      name: '黑曜碑衛', hp: 62, r: 25, h: 66, speed: 48, heavy: true, armored: true, words: 1, reach: 66, mat: 'stone', color: '#b8a6c8',
      onSpawn(b, f) { if (!f.poiseMax) f.poiseMax = 72; },
      moves: [
        { id: 'slam', max: 190, w: 0.7, *run(b, f) { const a = b.aimAt(f), x = f.x + Math.cos(a) * 62, y = f.y + Math.sin(a) * 50; b.circle(x, y, 96, 0.98, 17 * D(b), { owner: f, kind: 'slam', then: (B, q) => B.wave(q.x, q.y, { max: f.elite ? 420 : 270, v: 250, dmg: 9 * D(B), color: '#ffb08a' }) }); yield b.act(f, 'windup', 0.98); yield b.act(f, 'active', 0.35); yield b.act(f, 'recover', 1.0); } },
        { id: 'boulder', min: 170, *run(b, f) { b.aimAt(f); yield b.act(f, 'windup', 0.7); b.act(f, 'active', 0.35); for (let i = 0; i < (f.elite ? 3 : 1); i++) { const h = b.hero, x = h.x + h.vx * 0.35 + (i ? b.range(-130, 130) : 0), y = h.y + h.vy * 0.35 + (i ? b.range(-90, 90) : 0); b.circle(x, y, 62, 1.0, 14 * D(b), { owner: null, kind: 'rock', lob: { x: f.x, y: f.y - 50 } }); yield 0.16; } yield 0.2; yield b.act(f, 'recover', 0.7); } }
      ]
    },
    raven: {
      name: '終章渡鴉', hp: 24, r: 15, h: 60, speed: 138, fly: true, words: 0.4, keep: 240, mat: 'wing', color: '#9fa8d8',
      moves: [
        { id: 'dive', *run(b, f) { const a = b.aimAt(f), len = clamp(dist(b, f) + 200, 320, 560); b.line(f.x, f.y, a, len, 46, 0.6, 0, { owner: f }); yield b.act(f, 'windup', 0.62); b.act(f, 'active', 0.42); yield b.lunge(f, a, len, 0.42, { dmg: 11 * D(b), kind: 'claw', reach: 10, air: true }); if (f.elite) { const c = b.aimAt(f); b.line(f.x, f.y, c, 440, 46, 0.42, 0, { owner: f }); yield b.act(f, 'windup', 0.44); b.act(f, 'active', 0.36); yield b.lunge(f, c, 440, 0.36, { dmg: 11 * D(b), kind: 'claw', reach: 10, air: true }); } yield b.act(f, 'recover', 0.7); } },
        { id: 'quills', *run(b, f) { b.aimAt(f); yield b.act(f, 'windup', 0.5); b.act(f, 'active', 0.3); b.fan(f.x, f.y - 30, b.aimAt(f), f.elite ? 7 : 5, 0.95, 245, 8 * D(b), { kind: 'feather', r: 7, color: '#c4cbf5' }); yield 0.3; yield b.act(f, 'recover', 0.45); } }
      ]
    },
    // ------------------------------------------------------------------ 星誓花庭
    stardust: {
      name: '碎誓星塵', hp: 20, r: 15, h: 52, speed: 120, fly: true, words: 0.5, circle: true, reach: 40, mat: 'star', color: '#ffc2e6',
      moves: [
        { id: 'flare', max: 170, w: 0.8, *run(b, f) { b.circle(f.x, f.y, 88, 0.78, 13 * D(b), { owner: f, follow: f, color: '#ff9fd0', kind: 'star' }); yield b.act(f, 'windup', 0.78, { walk: 0.9 }); b.act(f, 'active', 0.3); b.burst(f.x, f.y - 20, f.elite ? 12 : 6, 165, 7 * D(b), { kind: 'star', r: 8, color: '#ffd0ea', life: 2.2, a0: b.random() }); yield 0.3; yield b.act(f, 'recover', 0.7); } },
        { id: 'comet', min: 130, *run(b, f) { const a = b.aimAt(f); b.line(f.x, f.y, a, 300, 40, 0.5, 0, { owner: f, color: '#ff9fd0' }); yield b.act(f, 'windup', 0.52); b.act(f, 'active', 0.3); for (let i = 0; i < 3; i++) b.after(i * 0.09, () => b.zone(f.x, f.y, 30, 1.7, { kind: 'stardust', dmg: 4 * D(b) })); yield b.lunge(f, a, 300, 0.3, { dmg: 10 * D(b), kind: 'star', reach: 9, air: true }); yield b.act(f, 'recover', 0.6); } }
      ]
    },
    starling: {
      name: '月羽星雀', hp: 28, r: 15, h: 60, speed: 122, fly: true, words: 0.5, keep: 270, mat: 'wing', color: '#bfe2ff',
      moves: [
        { id: 'volley', *run(b, f) { yield b.act(f, 'windup', 0.5); b.act(f, 'active', 0.7); for (let i = 0; i < (f.elite ? 5 : 3); i++) { const h = b.hero, d = dist(b, f), a = Math.atan2(h.y + h.vy * d / 420 - f.y, h.x + h.vx * d / 420 - f.x); b.aimAt(f); b.shot(f.x, f.y - 30, a, 345, 9 * D(b), { kind: 'arrow', r: 7, color: '#cfeaff' }); yield 0.2; } yield b.act(f, 'recover', 0.6); } },
        { id: 'plunge', *run(b, f) { yield b.act(f, 'windup', 0.4); f.hidden = true; if (b.word === f) b.word = null; b.emit('vanish', { x: f.x, y: f.y - 60 }); const h = b.hero; yield 0.35; const p = b.near(h.x + h.vx * 0.3, h.y + h.vy * 0.3, f.r, false); b.circle(p.x, p.y, 66, 0.72, 13 * D(b), { owner: f, color: '#bfe2ff', kind: 'star' }); yield 0.55; f.x = p.x; f.y = p.y; f.hidden = false; f.leapT = 0.18; f.leapD = 0.36; f.leapH = 150; b.act(f, 'active', 0.25); yield 0.18; b.burst(f.x, f.y - 10, f.elite ? 10 : 5, 190, 7 * D(b), { kind: 'feather', r: 7, color: '#cfeaff', a0: b.random() }); yield b.act(f, 'recover', 0.8); } }
      ]
    },
    astrolabe: {
      name: '失序星儀', hp: 42, r: 20, h: 58, speed: 62, fly: true, words: 0.9, keep: 200, mat: 'metal', color: '#ffe0a0',
      moves: [
        { id: 'dial', *run(b, f) { const n = f.elite ? 4 : 2, a0 = b.aimAt(f) + 0.7, dir = b.random() < 0.5 ? -1 : 1; for (let i = 0; i < n; i++) b.line(f.x, f.y, a0 + i * TAU / n, 330, 24, 1.0, 11 * D(b), { owner: f, color: '#ffd890', beam: 1.5, sweep: dir * 1.15, kind: 'beam', high: 26 }); yield b.act(f, 'windup', 1.0); yield b.act(f, 'active', 1.5); yield b.act(f, 'recover', 0.9); } },
        { id: 'gears', min: 110, *run(b, f) { b.aimAt(f); yield b.act(f, 'windup', 0.6); b.act(f, 'active', 0.3); const a = b.aimAt(f); for (const s of f.elite ? [-0.4, 0, 0.4] : [0]) b.shot(f.x, f.y - 8, a + s, 210, 10 * D(b), { kind: 'gear', r: 15, bounce: 3, life: 5.5, color: '#ffe0a0' }); yield 0.3; yield b.act(f, 'recover', 0.6); } },
        { id: 'stutter', w: -0.4, *run(b, f) { const h = b.hero; b.circle(h.x, h.y, 118, 0.85, 0, { owner: f, color: '#ffd890', kind: 'time', then: (B, q) => B.zone(q.x, q.y, 118, 3.4, { kind: 'time', dmg: 0, slow: 0.5 }) }); yield b.act(f, 'windup', 0.85); yield b.act(f, 'active', 0.3); yield b.act(f, 'recover', 0.6); } }
      ]
    }
  };
  for (const id in FOES) FOES[id].id = id;
  Battle.defineFoes(FOES);
  return { FOES, leap };
});
