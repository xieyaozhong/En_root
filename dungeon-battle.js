/* Word Relic — the fight itself.
 *
 * A room is a world larger than the screen. Every target carries its own word; the first letter chooses who
 * you aim at, each letter throws a spark, the last one releases the spell. Nothing here draws or plays sound:
 * the battle keeps positions, timers and rules, and reports what happened through `events`.
 *
 *   const b = DungeonBattle.create(run, { room, boss, waves, trial });
 *   b.update(seconds, { mx, my, dash });   b.type('a');   b.events  // drained by the caller
 *
 * Foes and guardians act through generators (dungeon-foes.js, dungeon-lords.js): `yield 0.4` waits.
 */
(function (root, factory) {
  'use strict';
  const node = typeof module === 'object' && module.exports;
  const api = factory(
    node ? require('./dungeon-engine.js') : root.DungeonEngine, node ? require('./dungeon-boons.js') : root.DungeonBoons,
    node ? require('./dungeon-lexicon.js') : root.DungeonLexicon, node ? require('./dungeon-rooms.js') : root.DungeonRooms, root);
  if (node) module.exports = api;
  if (root) root.DungeonBattle = api;
})(typeof window !== 'undefined' ? window : globalThis, function (Engine, Boons, Lexicon, Rooms, root) {
  'use strict';
  const TAU = Math.PI * 2, STEP = 1 / 60, CELL = 40;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), hypot = Math.hypot, lerp = (a, b, q) => a + (b - a) * q;
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  /** The first rooms teach, so they hurt less, warn longer and send fewer attackers at once. Phones, where one thumb steers and
   *  the other spells, keep a small part of that help all the way. The hardest setting has none of it. */
  function easeIn(mode, run, touch) {
    const e = run.encounter || 0, r = Math.floor(e / 6); mode.rest = 1; mode.crowd = 2 + Math.floor(Math.min(3, r) / 2); if (run.difficulty === 'veteran') return mode;
    mode.hit *= (r === 0 ? [0.5, 0.6, 0.7, 0.78, 0.84, 0.86][e] : r === 1 ? 0.93 : 1) * (touch ? 0.86 : 1); mode.tele *= (r === 0 ? 1.28 - e * 0.03 : r === 1 ? 1.08 : 1) * (touch ? 1.14 : 1); mode.rest = (r === 0 ? 1.55 - e * 0.07 : r === 1 ? 1.12 : 1) * (touch ? 1.22 : 1);
    if (e < 2) mode.crowd = 1; else if (touch && r < 2) mode.crowd = 2; return mode;
  }
  const DIFFICULTY = { story: { hit: 0.6, shot: 0.86, tele: 1.18, hp: 0.82 }, standard: { hit: 1, shot: 1, tele: 1, hp: 1 }, veteran: { hit: 1.3, shot: 1.12, tele: 0.88, hp: 1.12 } };
  const RUNES = ['nova', 'burst', 'pulse', 'blast', 'orbit', 'quake', 'cycle', 'helix', 'flare', 'ripple'];
  const WARDS = ['guard', 'ward', 'shell', 'bulwark', 'fort', 'haven', 'ironclad', 'keep', 'mantle', 'veil'];
  const RUNE_ZH = { nova: '新星', burst: '爆發', pulse: '脈衝', blast: '爆破', orbit: '環繞', quake: '震盪', cycle: '循環', helix: '螺旋', flare: '閃焰', ripple: '漣漪' };
  const WARD_ZH = { guard: '守衛', ward: '結界', shell: '護殼', bulwark: '壁壘', fort: '堡壘', haven: '避風港', ironclad: '鐵甲', keep: '要塞', mantle: '披幕', veil: '帷幕' };
  const BLOOMS = [['bloom', '綻放'], ['nectar', '花蜜'], ['honey', '蜂蜜'], ['remedy', '補救'], ['tonic', '補藥'], ['mend', '修補'], ['renew', '更新'], ['heal', '治癒'], ['vital', '生機'], ['juice', '果汁']];
  let foes = {}, lords = {};                                     // filled by the two behaviour files

  function rngOf(seed) { let s = Rooms.hash(seed) || 1; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; }
  const relic = (run, id) => (run.relics || []).some(r => r.id === id), star = (run, id) => (run.metaApplied && Number(run.metaApplied[id])) || 0;

  class Battle {
    constructor(run, o) {
      this.run = run; this.o = o; this.room = o.room; this.seed = String(run.seed) + ':fight:' + (run.encounter || 0) + ':' + (o.salt || ''); this.random = o.random || rngOf(this.seed);
      this.mode = { ...(DIFFICULTY[run.difficulty] || DIFFICULTY.standard) }; easeIn(this.mode, run, !!o.touch); if (relic(run, 'clock')) this.mode.tele *= 1.15; this.region = clamp(run.region || 0, 0, 3);
      this.t = 0; this.clock = 0; this.rest = 0; this.stop = 0; this.slow = { k: 1, t: 0 }; this.freeze = 0; this.events = []; this.id = 1;
      this.foes = []; this.shots = []; this.bolts = []; this.teles = []; this.zones = []; this.props = []; this.waves = []; this.allies = []; this.later = []; this.picks = [];
      this.over = null; this.stage = 'arrive'; this.stageT = 0; this.combo = 0; this.comboT = 0; this.bestCombo = 0; this.word = null; this.lock = null; this.resonant = 0; this.recent = []; this.avoid = o.avoid || new Set(); this.touch = !!o.touch;
      this.pools = o.pools || Lexicon.pools(); this.weigh = o.weigh || null; this.memo = o.memory || null; this.recall = !!o.recall; this.stats = { casts: 0, perfect: 0, hurt: 0, kills: 0, dodge: 0, exec: 0, time: 0, letters: 0 };
      const st = this.room.start, p = run.player;
      this.hero = { x: st.x, y: st.y, r: 13, fx: 0, fy: -1, vx: 0, vy: 0, speed: 0, travel: 0, dashT: 0, dashCd: 0, dashDx: 0, dashDy: -1, charges: 1, inv: 1.1, hurtT: 0, castT: 0, castStyle: '', stagger: 0, dead: false, still: 0, slowT: 0, slowK: 1, bubble: 0, evade: 0, lusterT: 0, ringT: 0, choirT: 0, barrierT: 0 };
      this.hero.charges = this.dashMax = 1 + (relic(run, 'gale') ? 1 : 0) + (Boons.hasMod(run, 'sprint') ? 1 : 0) + star(run, 'stride');
      this.power = () => (p.power || 0) + (relic(run, 'ember') ? 4 : 0) + (relic(run, 'forgecore') ? 7 : 0) + (relic(run, 'paperedge') ? 3 : 0) + (relic(run, 'bloodsigil') ? 10 : 0);
      this.count5 = 0; this.hitSerial = 0; this.flow = null; this.flowT = 0; this.trial = o.trial || 'clear';
      this.support = { rune: { id: 'rune', kind: 'support', cd: 0, max: 8, typed: 0 }, ward: { id: 'ward', kind: 'support', cd: 3, max: 12, typed: 0 }, ult: { id: 'ult', kind: 'support', cd: 0, max: 0, typed: 0, charge: clamp(Math.max(run.arcana || 0, star(run, 'ember') * 12), 0, 100) } };
      this.supportWord('rune'); this.supportWord('ward'); this.support.ult.word = String(run.card && run.card.word || 'magic').toLowerCase().replace(/[^a-z]/g, '') || 'magic'; this.support.ult.zh = run.card && run.card.zh || '魔法';
      this.setAllies();
    }
    /* ---------------------------------------------------------------- plumbing */
    emit(k, data) { const e = data || {}; e.k = k; this.events.push(e); if (this.events.length > 400) this.events.splice(0, 200); return e; }
    own(id) { return Boons.has(this.run, id); }
    val(id) { return Boons.value(this.run, id); }
    mod(id) { return Boons.hasMod(this.run, id); }
    after(t, f) { this.later.push({ t, f }); }
    pick(list) { return list[Math.floor(this.random() * list.length)]; }
    range(a, b) { return a + (b - a) * this.random(); }
    /** Runs `f` with the world slowed to `k`; the hero slows only half as much. */
    slowmo(k, t) { if (this.slow.t <= 0 || k < this.slow.k || t > this.slow.t) this.slow = { k, t }; }
    hit(t) { this.stop = Math.max(this.stop, t); }

    /* ---------------------------------------------------------------- space */
    solidAt(x, y, r, ground) {
      const b = this.room.bounds; if (x < b.l + r || x > b.r - r || y < b.t + r * 0.4 || y > b.b - r * 0.4) return true;
      for (const s of this.room.solids) if (!s.down && Math.abs(x - s.x) < s.a + r * 0.9 && Math.abs(y - s.y) < s.b + r * 0.62) return true;
      return !!(ground && Rooms.inHole(this.room, x, y, r * 0.35));
    }
    /** Moves with sliding; returns true when something was in the way. */
    shift(o, dx, dy, ground, r) {
      const n = Math.max(1, Math.ceil(hypot(dx, dy) / 7)), R = r || o.r; let bumped = false; dx /= n; dy /= n;
      for (let i = 0; i < n; i++) {
        if (!this.solidAt(o.x + dx, o.y, R, ground)) o.x += dx; else bumped = true;
        if (!this.solidAt(o.x, o.y + dy, R, ground)) o.y += dy; else bumped = true;
      }
      return bumped;
    }
    free(x, y, r, ground) { return !this.solidAt(x, y, r, ground); }
    /** Nearest open floor to a point. */
    near(x, y, r, ground) {
      if (this.free(x, y, r, ground)) return { x, y };
      for (let d = 18; d < 520; d += 18) for (let i = 0; i < 16; i++) { const a = i / 16 * TAU + d, X = x + Math.cos(a) * d, Y = y + Math.sin(a) * d; if (this.free(X, Y, r, ground)) return { x: X, y: Y }; }
      return { x: this.room.start.x, y: this.room.start.y };
    }
    spot(min, max, r, from) {
      const c = from || this.hero;
      for (let i = 0; i < 40; i++) { const a = this.random() * TAU, d = this.range(min, max), x = c.x + Math.cos(a) * d, y = c.y + Math.sin(a) * d * 0.85; if (this.free(x, y, r || 18, true)) return { x, y }; }
      return this.near(clamp(c.x + this.range(-max, max), 90, this.room.w - 90), clamp(c.y + this.range(-max, max), 130, this.room.h - 90), r || 18, true);
    }
    /** Steps towards the hero around walls and pits, from a small flood fill refreshed four times a second. */
    path() {
      const W = Math.ceil(this.room.w / CELL), H = Math.ceil(this.room.h / CELL);
      if (!this.block) { this.block = new Uint8Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) this.block[y * W + x] = this.solidAt((x + 0.5) * CELL, (y + 0.5) * CELL, 16, true) ? 1 : 0; }
      const D = this.flow || (this.flow = new Int16Array(W * H)); D.fill(-1); const goal = this.lure || this.hero, q = [], sx = clamp(Math.floor(goal.x / CELL), 0, W - 1), sy = clamp(Math.floor(goal.y / CELL), 0, H - 1);
      q.push(sy * W + sx); D[q[0]] = 0;
      for (let i = 0; i < q.length; i++) { const c = q[i], cx = c % W, cy = (c / W) | 0, d = D[c] + 1; for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = cx + ox, Y = cy + oy; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const k = Y * W + X; if (D[k] < 0 && !this.block[k]) { D[k] = d; q.push(k); } } }
      this.gridW = W; this.gridH = H;
    }
    steer(f, tx, ty) {
      // Straight ahead when the way is clear, along the flood fill when it is not.
      const dx = tx - f.x, dy = ty - f.y, d = hypot(dx, dy) || 1; if (f.fly) return [dx / d, dy / d];
      let clear = true; for (let s = 24; s < Math.min(d, 190); s += 24) if (this.solidAt(f.x + dx / d * s, f.y + dy / d * s, f.r * 0.9, true)) { clear = false; break; }
      if (clear || !this.flow) return [dx / d, dy / d];
      const W = this.gridW, H = this.gridH, cx = clamp(Math.floor(f.x / CELL), 0, W - 1), cy = clamp(Math.floor(f.y / CELL), 0, H - 1); let best = 1e9, bx = 0, by = 0;
      for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) { const X = cx + ox, Y = cy + oy; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const v = this.flow[Y * W + X]; if (v < 0) continue; if (ox && oy && (this.flow[cy * W + X] < 0 || this.flow[Y * W + cx] < 0)) continue; const c = v + (ox && oy ? 0.4 : 0); if (c < best) { best = c; bx = (X + 0.5) * CELL - f.x; by = (Y + 0.5) * CELL - f.y; } }
      const l = hypot(bx, by) || 1; return best < 1e9 ? [bx / l, by / l] : [dx / d, dy / d];
    }

    /* ---------------------------------------------------------------- words */
    letters(except) { const s = new Set(); for (const o of this.targets(true)) if (o !== except && o.word) s.add(o.word[0]); return s; }
    targets(all) {
      const out = this.foes.filter(f => !f.dead && f.word && (all || (f.spawn <= 0 && !f.hidden))); for (const p of this.props) if (!p.dead && p.word && (all || !p.hidden)) out.push(p);
      for (const k of ['rune', 'ward', 'ult']) { const s = this.support[k]; if (all || this.ready(k)) out.push(s); } return out;
    }
    ready(k) { const s = this.support[k]; return this.stage === 'fight' && (k === 'ult' ? s.charge >= 100 : s.cd <= 0); }
    supportWord(k) { const s = this.support[k], list = k === 'rune' ? RUNES : WARDS, zh = k === 'rune' ? RUNE_ZH : WARD_ZH, used = this.letters(s), open = list.filter(w => w !== s.word && !used.has(w[0]) && !this.avoid.has(w[0])); s.word = (open.length ? this.pick(open) : this.pick(list)); s.zh = zh[s.word]; s.typed = 0; s.flawed = false; }
    deal(o, level) {
      const T = this.trialState, due = T && T.todo, w = Lexicon.deal(this.pools, { level, taken: due ? new Set(this.foes.filter(f => f !== o && !f.dead && f.word).map(f => f.word[0])) : this.letters(o), avoid: this.avoid, recent: this.recent, random: this.random, weigh: this.weigh });
      o.word = w.word; o.zh = w.zh; o.kk = w.kk || ''; o.card = !!w.card; o.root = w.root || ''; o.typed = 0; o.flawed = false; o.t0 = 0; o.secret = this.hides(o); o.shown = 1; o.stuck = 0; o.hinted = false; this.recent.push(w.word); while (this.recent.length > this.memory_()) this.recent.shift();
      if (due) for (const k of ['rune', 'ward']) if (this.support[k].word[0] === w.word[0] && this.word !== this.support[k]) this.supportWord(k);   // a review word always gets its turn
    }
    /** How many words must pass before one may come back. A short deck comes round sooner. */
    memory_() { const T = this.trialState; return T && T.todo ? Math.min(26, Math.max(3, T.todo.size - 3)) : 26; }
    /** A word the player has met before keeps its letters to itself: one at a time, and never when a guardian is counting down. */
    hides(o) {
      if (!this.memo || !this.recall || o.kind === 'support' || o.kind === 'prop' || o.exec || o.veil || this.rite) return false; const T = this.trialState, e = this.memo.of(o.word); if (!e) return false;
      if (T && T.todo) return e.box > 0; return !this.foes.some(f => f !== o && !f.dead && f.word && f.secret) && this.memo.hides(o.word, this.random());
    }
    /** Nobody gets stuck on a hidden word: whoever hesitates is shown the next letter, then the one after. */
    prompt(dt) {
      const t = this.word || (this.touch ? this.focus() : null); if (!t || !t.secret || !t.word || t.dead) return; t.stuck += dt; const wait = (this.run.difficulty === 'story' ? 2.8 : 4) * (t.hinted ? 0.5 : 1);
      if (t.stuck > wait && t.shown < t.word.length) { t.stuck = 0; this.reveal(t); }
    }
    reveal(t) { t.shown = Math.min(t.word.length, Math.max(t.shown, t.typed) + 1); t.hinted = true; this.emit('hintLetter', { t }); }
    levelFor(f) {
      const e = this.run.difficulty === 'story' ? -0.6 : this.run.difficulty === 'veteran' ? 0.35 : 0, base = f.def.words === undefined ? 0 : f.def.words, r = this.random();
      return clamp(Math.floor(base + this.region * 0.32 + e + r * 0.95), 0, f.kind === 'boss' ? 2 : 3);
    }
    /** One key. Returns 'miss', 'wrong', 'hit' or 'cast'. */
    type(ch) {
      if (this.over || this.hero.dead || this.stage === 'arrive') return 'miss'; ch = String(ch).toLowerCase();
      let t = this.word; if (t && (t.dead || !t.word || (t.kind === 'support' && !this.ready(t.id)))) t = this.word = null;
      if (!t) {
        const h = this.hero, list = this.targets().filter(o => o.word[o.typed] === ch && (o.kind === 'support' || this.seen(o)));
        if (!list.length) { this.emit('miss', { ch }); return 'miss'; }
        list.sort((a, b) => this.rank(a) - this.rank(b)); t = this.word = list[0]; void h;
      }
      if (t.word[t.typed] !== ch) { this.slip(t); return 'wrong'; }
      if (!t.typed || !t.t0) t.t0 = this.clock; t.typed += 1; t.stuck = 0; this.stats.letters += 1; this.lock = t.kind === 'support' ? this.lock : t; this.emit('letter', { t, i: t.typed - 1, n: t.word.length });
      if (t.kind !== 'support') this.spark(t);
      if (this.mod('eraser')) { let best = null, bd = 210; for (const s of this.shots) { const d = hypot(s.x - this.hero.x, s.y - this.hero.y); if (d < bd) { bd = d; best = s; } } if (best) { best.dead = true; this.emit('erase', { x: best.x, y: best.y }); } }
      if (t.dead) { this.word = null; return 'hit'; }
      if (t.typed >= t.word.length) { this.release(t); return 'cast'; }
      return 'hit';
    }
    rank(o) { if (o.kind === 'support') return 9000; if (this.rite && !this.rite.list.includes(o)) return 2000; if (o === this.lock) return -1; return hypot(o.x - this.hero.x, o.y - this.hero.y) - (o.typed ? 260 : 0); }
    /** Close enough to the picture to be fought. A phone shows less of the room, so it reaches a little further past the edge. */
    seen(o) { const v = this.view, x = this.touch ? 96 : 40, u = this.touch ? 110 : 30, d = this.touch ? 84 : 60; return !v || (o.x > v.x - x && o.x < v.x + v.w + x && o.y > v.y - u && o.y < v.y + v.h + d); }
    slip(t) {
      this.run.stats.mistakes = (this.run.stats.mistakes || 0) + 1;
      if (this.own('revoke') && !(this.revokeT > 0)) { this.revokeT = this.val('revoke'); this.emit('wrong', { t, saved: true }); return; }
      t.flawed = true; if (t.secret) { t.stuck = 0; this.reveal(t); } if (this.combo > 0) this.emit('comboLost', { n: this.combo }); this.combo = 0; this.emit('wrong', { t });
    }
    /** Something eats letters off a half-spelled word, keeping at least `least`. Touch players spell in pieces, so they lose whole
     *  pieces: half a piece left standing would be a word that no key can continue. */
    unspell(t, n, least) {
      if (!t || !t.word) return; let k = Math.max(least || 0, t.typed - n); if (this.touch) { let at = 0, cut = 0; for (const p of Lexicon.chunks(t.word)) { at += p.length; if (at > k) break; cut = at; } k = cut; }
      t.typed = Math.min(t.typed, k); if (!t.typed) t.t0 = 0;
    }
    /** Touch only: whether one of the keys on screen continues the word as it stands. */
    fits(t) { const rest = t.word.slice(t.typed); return !rest || Lexicon.keys(t.word).some(p => rest.startsWith(p)); }
    cancel() { const t = this.word; if (t) { t.typed = 0; t.t0 = 0; } this.word = null; return !!t; }
    /** Aim at the next target (Tab, or a tap on a foe). */
    aim(o) {
      const list = this.targets().filter(x => x.kind !== 'support' && this.seen(x)).sort((a, b) => hypot(a.x - this.hero.x, a.y - this.hero.y) - hypot(b.x - this.hero.x, b.y - this.hero.y));
      if (o) { if (this.word !== o) this.word = null; this.lock = o; return o; }
      if (!list.length) return null; const i = list.indexOf(this.lock), next = list[(i + 1) % list.length]; if (this.word !== next) this.word = null; this.lock = next; return next;
    }
    /** Who a tap player is aiming at: the word in progress, the locked foe, or the nearest one. */
    focus() {
      if (this.word && !this.word.dead) return this.word; const l = this.lock; if (l && !(this.rite && !this.rite.list.includes(l)) && !l.dead && l.word && !(l.spawn > 0) && !l.hidden && this.seen(l)) return l;
      let best = null, bd = 1e9; for (const o of this.targets()) { if (o.kind === 'support' || !this.seen(o)) continue; const d = this.rank(o); if (d < bd) { bd = d; best = o; } } return best;
    }

    /* ---------------------------------------------------------------- casting */
    staff() { const h = this.hero; return { x: h.x + h.fx * 16, y: h.y + h.fy * 9 - 40 }; }
    spark(t) {
      const s = this.staff(), dmg = (1 + this.region * 0.5) * (this.mod('fragment') ? 3 : 1); this.faceTo(t);
      this.bolts.push({ id: this.id++, kind: 'spark', x: s.x, y: s.y, t, dmg, v: 1500, life: 1.2 });
    }
    faceTo(t) { const h = this.hero, d = hypot(t.x - h.x, t.y - h.y) || 1; if (h.dashT <= 0) { h.fx = (t.x - h.x) / d; h.fy = (t.y - h.y) / d; } h.aimT = 0.7; }
    release(t) {
      const run = this.run, len = t.word.length, took = Math.max(0.05, this.clock - t.t0), limit = ((this.touch ? 1.35 : 1.0) + len * (this.touch ? 0.46 : 0.38)) * (1 + star(run, 'intuition') * 0.12) * (t.secret ? 1.7 : 1), perfect = !t.flawed && took <= limit, h = this.hero, recalled = !!t.secret && !t.flawed && !t.hinted;
      this.word = null; this.comboT = 7; run.stats.casts += 1; run.stats.correct += 1; run.stats.castTime = (run.stats.castTime || 0) + Math.min(12, took); this.stats.casts += 1; if (perfect) { this.stats.perfect += 1; run.stats.fastCasts += 1; }
      this.combo += 1; this.bestCombo = Math.max(this.bestCombo, this.combo); run.stats.maxCombo = Math.max(run.stats.maxCombo || 0, this.combo); h.castT = 0.34; h.castStyle = t.kind === 'support' ? t.id : 'bolt';
      this.onCast(perfect);
      if (t.kind === 'support') { this.emit('cast', { t, word: t.word, zh: t.zh, perfect, support: t.id }); this[t.id === 'rune' ? 'castRune' : t.id === 'ward' ? 'castWard' : 'castUlt'](perfect); return; }
      const word = t.word, zh = t.zh, exec = t.exec, step = this.memo ? this.memo.note(word, { clean: !t.flawed, hidden: !!t.secret, hinted: !!t.hinted }) : ''; this.emit('cast', { t, word, zh, kk: t.kk || '', perfect, exec, combo: this.combo, recalled, flawed: !!t.flawed, step }); if (this.trialState && this.trialState.said) this.trialState.said(this, { word, clean: !t.flawed && !t.hinted });
      if (exec) { this.execute(t); return; }
      let dmg = 10 + 2.6 * len + this.power(); if ((run.player.focus || 0) > 0) { run.player.focus -= 1; dmg += 12; } if (relic(run, 'fang') && this.combo >= 3) dmg += 6;
      if (this.mod('polysyllable') && len >= 7) dmg *= 1.55; if (this.mod('staccato') && len <= 4) { dmg *= 1.3; h.dashCd = Math.max(0, h.dashCd - 0.5); }
      dmg *= 1 + Math.min(12, this.combo) * 0.02 + (this.own('advocate') ? Math.min(20, this.combo) * this.val('advocate') / 100 : 0); if (recalled) dmg *= 1.35; if (perfect) dmg *= 1.18 + star(run, 'cadence') * 0.1; const res = this.resonant > 0; if (res) { dmg *= 1.5; this.resonant = 0; }
      const chance = 0.05 + (perfect ? 0.13 + this.val('lucid') / 100 : 0), sure = h.lusterT > 0, crit = sure || this.random() < chance; if (crit) dmg *= 1.6 + (sure ? this.val('luster') / 100 : 0); if (sure) h.lusterT = 0;
      const shot = { word, len, perfect, crit, res }; this.fire(t, dmg, shot);
      this.count5 += 1; if (this.own('extempore') && this.count5 % 5 === 0) this.after(0.42, () => { if (!t.dead) { this.emit('rewind', { x: h.x, y: h.y }); this.fire(t, dmg * this.val('extempore') / 100, { ...shot, echo: true }); } });
      if (h.choirT > 0) this.after(0.24, () => { if (!t.dead) this.fire(t, dmg * this.val('convoke') / 100, { ...shot, echo: true, choir: true }); });
      for (const a of this.allies) if (a.id === 'echo' && a.hp > 0) this.after(0.6, () => { if (!t.dead) { this.bolts.push({ id: this.id++, kind: 'echo', x: a.x, y: a.y - 34, t, dmg: Math.min(14 + this.region * 5, dmg * 0.3), v: 760, life: 2 }); this.emit('ally', { a, act: 'echo' }); a.castT = 0.4; } });
      this.refill(t, dmg);
    }
    /** Ends a guardian's rite and clears what fed it. */
    endRite(won) { const R = this.rite; if (!R) return; this.rite = null; for (const p of R.list) if (!p.dead) { p.dead = true; p.gone = true; p.word = ''; if (this.word === p) this.word = null; } if (R.f) R.f.guarded = 0; if (this.safe && R.mist) this.safe = null; if (R.beams) for (const q of R.beams) q.dead = true; this.emit('riteEnd', { won: !!won }); }
    glossary(word) { for (const list of this.pools) { const e = list.find(w => w.word === word); if (e) return e.zh; } return ''; }
    /** The target needs a new word unless the spell on its way is certain to finish it. */
    refill(t, dmg) { t.typed = 0; t.flawed = false; t.t0 = 0; t.secret = false; if (t.kind === 'prop') { t.due = (t.due || 0) + 1; if (t.words && t.hp - t.due <= 0) { t.word = ''; t.doomed = 1.6; return; } this.deal(t, t.level || 0); return; } if (!t.boss && dmg >= t.hp + (t.shield || 0) + 6 && !t.broken) { t.word = ''; t.doomed = 1.4; return; } this.deal(t, this.levelFor(t)); }
    fire(t, dmg, s) {
      const n = this.mod('duplex') && !s.echo ? 2 : 1, st = this.staff();
      for (let i = 0; i < n; i++) this.bolts.push({ id: this.id++, kind: 'spell', main: true, first: i === 0, x: st.x, y: st.y, side: n > 1 ? (i ? -1 : 1) : s.choir ? -1 : 0, t, dmg: n > 1 ? dmg * 0.62 : dmg, v: s.echo ? 860 : 1040, life: 2.4, ...s, wait: i * 0.07, school: this.run.combatSchool || 'ember' });
    }
    onCast(perfect) {
      const run = this.run; let hp = (relic(run, 'moss') ? 2 : 0) + (relic(run, 'dewheart') ? 3 : 0) + (perfect && relic(run, 'moonbrooch') ? 1 : 0); if (hp) this.heal(hp * 0.5, true);
      if (perfect && relic(run, 'wayfinder')) this.guard(3, 60); if (perfect && this.own('lantern')) this.guard(this.val('lantern'), 60);
      if (relic(run, 'frostglass')) { this.chillT = 2; }
      run.schoolCharges = (run.schoolCharges || 0) + 1;
    }
    land(b, t) {                                                  // a bolt arrives
      if (b.kind !== 'spell') { this.harm(t, b.dmg, { kind: b.kind, soft: true, x: b.x, y: b.y }); return; }
      const run = this.run, a = Math.atan2(t.y - this.hero.y, t.x - this.hero.x), base = b.dmg, full = !b.echo;
      const got = this.harm(t, base, { kind: 'spell', crit: b.crit, perfect: b.perfect, len: b.len, a, poise: 16 + b.len * 2.4 + (b.perfect ? 9 : 0), stagger: true, res: b.res, school: b.school });
      this.hit(b.crit || b.res ? 0.085 : 0.045); if (full && b.first !== false) this.charge(got);
      const near = (r, not) => this.foes.filter(f => !f.dead && f !== not && f.spawn <= 0 && hypot(f.x - t.x, f.y - t.y) < r);
      if (this.mod('splash')) { for (const f of near(105, t)) this.harm(f, base * 0.45, { kind: 'splash', a: Math.atan2(f.y - t.y, f.x - t.x) }); this.emit('burst', { x: t.x, y: t.y - 20, r: 105, col: '#ffe9c0' }); }
      if (this.mod('perforate')) { const cs = Math.cos(a), sn = Math.sin(a); for (const f of this.foes) { if (f === t || f.dead || f.spawn > 0) continue; const dx = f.x - t.x, dy = f.y - t.y, u = dx * cs + dy * sn; if (u > 0 && u < 420 && Math.abs(-dx * sn + dy * cs) < f.r + 20) this.harm(f, base * 0.7, { kind: 'pierce', a }); } this.emit('beam', { x: t.x, y: t.y - 22, a, len: 420, col: '#fff0c8' }); }
      if (relic(run, 'starlace') && full) { const o = near(190, t)[0]; if (o) { this.harm(o, 8 + this.region * 3, { kind: 'chain' }); this.emit('chain', { x: t.x, y: t.y - 24, x2: o.x, y2: o.y - 24, col: '#ffd9f2' }); } }
      this.school(t, base, a, b);
      // --- the blessing in the spell slot
      if (this.own('ignite')) this.burn(t, this.val('ignite'));
      if (this.own('inundate')) { this.harm(t, this.val('inundate'), { kind: 'water', quiet: true }); this.push(t, a, 330, this.val('inundate')); this.emit('splash', { x: t.x, y: t.y - 16 }); }
      if (this.own('illuminate')) { t.marks = (t.marks || 0) + 1; this.emit('mark', { t, n: t.marks }); if (t.marks >= 3) this.judge(t); }
      if (this.own('somber')) this.harm(t, this.val('somber') * (t.hp < t.maxHp / 2 ? 2 : 1), { kind: 'shadow' });
      if (this.own('stellar') && full) this.star(t, this.val('stellar'), 1 + (this.own('chorus') ? this.val('chorus') : 0));
      if (this.own('temporize')) this.chill(t, 1 - this.val('temporize') / 100, 2.5);
      if (this.own('terrace') && full) this.guard(this.val('terrace'), 45);
      if (this.own('evoke') && full) this.ring(t, this.val('evoke'), 2 + (this.own('chorus') ? this.val('chorus') : 0));
      if (this.own('lantern') && b.perfect) t.litT = 5;
    }
    school(t, base, a, b) {                                        // the four staff schools keep their character
      const n = this.run.schoolCharges || 0, id = b.school, third = n % 3 === 0; if (b.echo) return;
      if (id === 'ember') { if (third) { this.harm(t, 7 + this.region * 4, { kind: 'fire' }); this.emit('burst', { x: t.x, y: t.y - 18, r: 54, col: '#ff9a4d' }); } }
      else if (id === 'frost') { this.chill(t, third ? 0.45 : 0.75, third ? 2.2 : 1); if (third) this.harm(t, 3 + this.region * 2, { kind: 'frost' }); }
      else if (id === 'gale') { this.hero.inv = Math.max(this.hero.inv, 0.12); if (n % 4 === 0) { const o = this.foes.find(f => f !== t && !f.dead && f.spawn <= 0 && hypot(f.x - t.x, f.y - t.y) < 240); if (o) { this.harm(o, 8 + this.region * 4, { kind: 'wind' }); this.emit('chain', { x: t.x, y: t.y - 22, x2: o.x, y2: o.y - 22, col: '#a9f5cc' }); } } }
      else if (id === 'astral') { this.guard(third ? 3 : 1, 40); if (n % 4 === 0) this.heal(1.5, true); }
    }
    judge(t) {
      const v = this.val('illuminate'); t.marks = 0; this.emit('judge', { x: t.x, y: t.y - 26 }); const duo = this.own('chiaroscuro');
      if (duo && !t.boss && t.hp < t.maxHp * this.val('chiaroscuro') / 100) { this.harm(t, t.hp + (t.shield || 0) + 1, { kind: 'light', crit: true }); return; } this.harm(t, v * (duo && t.boss ? 2 : 1), { kind: 'light', crit: true, poise: 14 });
    }
    star(from, dmg, hops) {
      const o = this.foes.filter(f => f !== from && !f.dead && f.spawn <= 0).sort((a, b) => hypot(a.x - from.x, a.y - from.y) - hypot(b.x - from.x, b.y - from.y))[0] || (from.dead ? null : from); if (!o) return;
      this.bolts.push({ id: this.id++, kind: 'star', x: from.x, y: from.y - 26, t: o, dmg, v: 620, life: 2.4, hops: hops - 1, a: this.random() * TAU });
    }
    ring(from, dmg, n) { const list = this.foes.filter(f => f !== from && !f.dead && f.spawn <= 0 && hypot(f.x - from.x, f.y - from.y) < 270).slice(0, n); let at = from; for (const o of list) { this.harm(o, dmg, { kind: 'sound' }); this.emit('chain', { x: at.x, y: at.y - 22, x2: o.x, y2: o.y - 22, col: '#b8f7a0', wave: true }); at = o; } }
    meteor(x, y, dmg, r) { this.emit('meteor', { x, y, r: r || 62 }); this.after(0.32, () => { this.emit('burst', { x, y, r: r || 62, col: '#ffb0dc', star: true }); for (const f of this.foes) if (!f.dead && f.spawn <= 0 && hypot(f.x - x, f.y - y) < (r || 62) + f.r) { this.harm(f, dmg + this.val('calendar'), { kind: 'star', poise: 8 }); if (this.own('calendar')) { this.hero.dashCd = Math.max(0, this.hero.dashCd - 0.4); this.support.rune.cd = Math.max(0, this.support.rune.cd - 0.4); } } }); }
    charge(n) { const s = this.support.ult; if (s.charge >= 100) return; s.charge = Math.min(100, s.charge + n * (this.mod('signature') ? 1.4 : 1) * 0.16 / (1 + this.region * 0.55) + 1.4); if (s.charge >= 100) this.emit('ultReady', {}); }

    castRune(perfect) {
      const h = this.hero, s = this.support.rune, big = this.mod('resonate'), R = 178 * (big ? 1.35 : 1), k = (big ? 1.4 : 1) * (perfect ? 1.15 : 1) * (1 + (this.val('inflame') + this.val('adumbrate')) / 100), dmg = (20 + this.region * 7 + this.power() * 1.1) * k;
      s.cd = s.max = 8 * (1 - this.val('anachronism') / 100); this.supportWord('rune'); this.emit('rune', { x: h.x, y: h.y, r: R }); this.hit(0.05); h.inv = Math.max(h.inv, 0.3);
      const blast = (mult, extra) => { for (const f of this.foes) { if (f.dead || f.spawn > 0) continue; const d = hypot(f.x - h.x, f.y - h.y); if (d > R + f.r) continue; const a = Math.atan2(f.y - h.y, f.x - h.x); this.harm(f, dmg * mult + (extra || 0), { kind: 'rune', a, poise: 24, stagger: true }); if (this.own('adumbrate')) this.push(f, a + Math.PI, Math.min(420, d * 2.6), 0); else this.push(f, a, 300, 0); if (this.own('inflame')) this.burn(f, 5 + this.region * 2); if (this.own('luminary')) this.stun(f, this.val('luminary')); if (this.own('anachronism')) this.interrupt(f); } };
      blast(1);
      if (this.own('vociferous')) for (const i of [1, 2]) this.after(i * 0.26, () => { this.emit('rune', { x: h.x, y: h.y, r: R, echo: true }); blast(0, this.val('vociferous') + this.combo); });
      if (this.own('disaster')) for (let i = 0; i < 5; i++) this.after(0.1 + i * 0.12, () => { const live = this.foes.filter(f => !f.dead && f.spawn <= 0 && this.seen(f)), f = live.length && this.pick(live), p = f ? { x: f.x + this.range(-26, 26), y: f.y + this.range(-20, 20) } : this.spot(60, 260); this.meteor(p.x, p.y, this.val('disaster')); });
      if (this.own('redound')) for (const q of this.shots) if (hypot(q.x - h.x, q.y - h.y) < R + 40 && !q.dead) { q.dead = true; const o = this.nearest(q.x, q.y); if (o) this.bolts.push({ id: this.id++, kind: 'wave', x: q.x, y: q.y, t: o, dmg: this.val('redound'), v: 700, life: 2 }); }
      if (this.own('terrain')) { this.guard(this.val('terrain'), 70); h.barrierT = 1.5; }
      if (this.own('magma')) this.zones.push({ id: this.id++, side: 'hero', kind: 'magma', x: h.x, y: h.y, r: R * 0.6, t: 0, life: 4, dps: this.val('magma'), tick: 0 });
    }
    castWard(perfect) {
      const s = this.support.ward, n = (13 + this.region * 3 + (this.run.player.power || 0) * 0.5 + (relic(this.run, 'paperedge') ? 6 : 0)) * (perfect ? 1.25 : 1); s.cd = s.max = 12; this.supportWord('ward'); this.guard(n, 90); this.emit('ward', { x: this.hero.x, y: this.hero.y });
    }
    castUlt() {
      const run = this.run, h = this.hero, s = this.support.ult, len = s.word.length, w = this;
      const bonus = (relic(run, 'prism') ? 14 : 0) + (relic(run, 'echoquill') ? 8 : 0) + (relic(run, 'starpromise') ? 10 : 0) + (relic(run, 'fracture') ? 26 : 0), dmg = (62 + len * 5 + this.region * 26 + this.power() * 2.4 + bonus * 1.6) * (1 + (run.cardBonus || 0) * 0.06);
      s.charge = 0; s.typed = 0; s.flawed = false; this.emit('ult', { x: h.x, y: h.y, word: s.word, zh: s.zh }); this.freeze = Math.max(this.freeze, 0.75); h.inv = Math.max(h.inv, 1.6);
      if (this.own('contemporary')) this.after(0.8, () => { this.freeze = Math.max(this.freeze, this.val('contemporary')); this.emit('timestop', { t: this.val('contemporary') }); });
      this.after(0.72, () => {
        this.hit(0.12); this.shots.length = 0; this.emit('ultHit', { x: h.x, y: h.y });
        for (const f of w.foes) {
          if (f.dead || f.spawn > 0 || !(this.seen(f) || hypot(f.x - h.x, f.y - h.y) < 640)) continue; const a = Math.atan2(f.y - h.y, f.x - h.x);
          if (this.own('nocturne') && !f.boss && f.hp < f.maxHp * this.val('nocturne') / 100) { this.harm(f, f.hp + (f.shield || 0) + 1, { kind: 'shadow', crit: true }); continue; }
          this.harm(f, dmg + (this.own('elucidate') ? this.val('elucidate') : 0) + (this.own('nocturne') && f.boss ? (f.maxHp - f.hp) * this.val('nocturne') / 400 : 0), { kind: 'ult', crit: true, a, poise: 60, stagger: true }); if (this.own('elucidate')) f.marks = 0;
          if (this.own('deluge')) this.push(f, a, 620, 10); if (this.own('inter') && !f.fly) { this.harm(f, this.val('inter'), { kind: 'earth', poise: 40 }); this.stun(f, 1.2); this.emit('spikes', { x: f.x, y: f.y }); }
        }
        if (this.own('deluge')) this.heal(this.val('deluge')); if (this.own('convoke')) h.choirT = 7;
        if (this.own('conflagrate')) for (let i = 0; i < 5; i++) this.after(i * 0.13, () => { const o = this.pick(this.foes.filter(f => !f.dead && f.spawn <= 0)) || null, p = o || this.spot(60, 240); this.emit('pillar', { x: p.x, y: p.y }); for (const f of this.foes) if (!f.dead && hypot(f.x - p.x, f.y - p.y) < 70 + f.r) { this.harm(f, this.val('conflagrate'), { kind: 'fire' }); this.burn(f, 6); } });
        if (this.own('astronomy')) for (let i = 0; i < 12; i++) this.after(i * 0.06, () => { const live = this.foes.filter(f => !f.dead && f.spawn <= 0); if (live.length) this.bolts.push({ id: this.id++, kind: 'star', x: h.x + this.range(-40, 40), y: h.y - 60, t: this.pick(live), dmg: this.val('astronomy'), v: 560, life: 3, hops: 0, a: i }); });
      });
    }
    execute(t) {
      const h = this.hero, share = (t.kind === 'boss' ? 0.115 : 0.42) * (this.mod('breaker') ? 1.3 : 1), dmg = t.maxHp * share + 40 + this.power() * 3; t.exec = false; t.broken = Math.min(t.broken, 0.9); t.word = ''; t.typed = 0;
      this.stats.exec += 1; this.freeze = Math.max(this.freeze, 0.5); h.inv = Math.max(h.inv, 1.4); this.emit('execute', { t, x: t.x, y: t.y });
      this.after(0.5, () => { if (t.dead) return; this.hit(0.16); this.harm(t, dmg, { kind: 'exec', crit: true, a: Math.atan2(t.y - h.y, t.x - h.x), noPoise: true }); this.emit('executed', { x: t.x, y: t.y }); this.charge(80); if (!t.dead) { t.poise = 0; this.deal(t, this.levelFor(t)); } });
    }

    /** Satchel items. The caller has already taken one from the bag. */
    item(id) {
      const h = this.hero; if (id === 'bomb') { this.hit(0.12); this.emit('bomb', { x: h.x, y: h.y, r: 260 }); for (const f of this.foes) if (!f.dead && f.spawn <= 0 && hypot(f.x - h.x, f.y - h.y) < 260 + f.r) { const a = Math.atan2(f.y - h.y, f.x - h.x); this.harm(f, 46 + this.region * 24, { kind: 'fire', crit: true, a, poise: 40, stagger: true }); this.push(f, a, 420, 0); } }
      else if (id === 'hourglass') { this.freeze = Math.max(this.freeze, 3.5); this.emit('timestop', { t: 3.5 }); } else if (id === 'barrier') this.guard(30, 90);
      else if (id === 'spellbreaker') { this.shots.length = 0; for (const q of this.teles) if (!q.fired || q.beam) q.dead = true; this.emit('shatter', { x: h.x, y: h.y }); for (const f of this.foes) if (!f.dead && f.spawn <= 0) { if (f.boss) { const R = this.rite; if (R && R.f === f) { const p = R.list.find(o => !o.dead); if (p) this.harmProp(p, 1, { kind: 'spell' }); } else { this.interrupt(f, true); f.guarded = 0; f.stance = false; f.idle = 1.6; } if (!(f.unbreakable > 0)) this.pose(f, f.poiseMax * 0.5); } else { this.interrupt(f, true); this.stun(f, 1.6); } } }
    }

    /* ---------------------------------------------------------------- damage to foes */
    nearest(x, y, not) { let best = null, bd = 1e9; for (const f of this.foes) { if (f.dead || f === not || f.spawn > 0 || f.hidden) continue; const d = hypot(f.x - x, f.y - y); if (d < bd) { bd = d; best = f; } } return best; }
    harm(f, n, o) {
      if (f.dead || this.over === 'won' || f.invuln > 0) return 0; o = o || {}; if (f.kind === 'prop') return this.harmProp(f, n, o);
      if (f.guarded && !o.crit && o.kind !== 'exec') n *= f.guarded; const run = this.run;
      let k = 1; if (o.kind === 'spell' || o.kind === 'rune') { if (f.burnT > 0 && this.own('fervor')) k += this.val('fervor') / 100; if (run.player.shield > 0 && this.own('mediterranean')) k += this.val('mediterranean') / 100; if (this.own('chronicle')) { if (this.last === f) f.chain = Math.min(5, (f.chain || 0) + 1); else f.chain = 0; this.last = f; k += f.chain * this.val('chronicle') / 100; } }
      const live = this.foes.reduce((s, x) => s + (x.dead ? 0 : 1), 0); if (live >= 3 && this.own('stellify')) k += this.val('stellify') / 100; if (live === 1 && this.own('soliloquy')) k += this.val('soliloquy') / 100;
      if (f.litT > 0) k += 0.12; if (f.broken > 0 && o.kind !== 'exec') k += 0.35; if (f.weak > 0) k += 0.25; n = Math.max(1, n * k);
      if (f.shield > 0) { const s = Math.min(f.shield, n); f.shield -= s; n -= s; if (f.shield <= 0) { this.emit('shieldBreak', { t: f }); this.stun(f, 0.6); } if (n <= 0) { this.emit('number', { x: f.x, y: f.y - f.h, n: Math.round(s), kind: 'shield' }); f.flash = 0.1; return 0; } }
      const got = Math.min(f.hp, n); f.hp -= n; f.flash = o.soft ? 0.06 : 0.14; f.hurtT = o.soft ? f.hurtT : 0.22; f.hitA = o.a === undefined ? f.hitA || 0 : o.a; run.stats.damageDealt += Math.round(got);
      if (!o.quiet) this.emit('number', { x: f.x + (o.soft ? 0 : f.r * 0.9), y: f.y - f.h * (o.soft ? 0.5 : 0.62), n: Math.max(1, Math.round(n)), kind: o.kind, crit: o.crit, soft: o.soft, perfect: o.perfect }); if (o.kind === 'spell' || o.kind === 'rune' || o.crit) this.emit('impact', { x: f.x, y: f.y - f.h * 0.42, a: f.hitA, kind: o.kind, crit: o.crit, perfect: o.perfect, big: o.res, school: o.school, t: f, mat: f.def.mat });
      if (f.hp <= 0) { this.kill(f, o); return got; }
      if (o.stagger && !f.armored && f.broken <= 0) { this.interrupt(f); f.stun = Math.max(f.stun, 0.3); if (o.a !== undefined) this.push(f, o.a, 120, 0); }
      if (o.poise && !o.noPoise && f.poiseMax) this.pose(f, o.poise * (this.mod('breaker') ? 1.5 : 1) * (o.crit ? 1.25 : 1));
      if (f.kind === 'boss' && f.def.phases !== 1 && f.phase === 1 && f.hp < f.maxHp / 2) this.turn(f);
      return got;
    }
    pose(f, n) { if (f.broken > 0 || f.unbreakable > 0) return; f.poise += n; f.poiseT = 3; if (f.poise >= f.poiseMax) { f.poise = f.poiseMax; this.crack(f, f.kind === 'boss' ? 4.6 : 3.4); } }
    /** Guard broken: the foe kneels and shows a finishing word. */
    crack(f, t) { if (this.rite && this.rite.f === f) this.endRite(false); this.interrupt(f, true); f.hidden = false; f.stance = false; f.broken = t; f.brokenMax = t; f.stun = 0; f.guarded = 0; f.exec = true; this.deal(f, f.kind === 'boss' ? 2 : 1); this.hit(0.12); this.slowmo(0.35, 0.5); this.emit('broken', { t: f, x: f.x, y: f.y }); }
    interrupt(f, force) { if (f.armored && !force) return; if (f.task || f.act) { let cut = false; for (const q of this.teles) if (q.owner === f && !q.fired) { q.dead = true; cut = true; } if (cut) this.emit('cut', { x: f.x, y: f.y - f.h * 0.5 }); f.task = null; f.act = null; f.wait = 0; f.dashing = null; f.lift = 0; f.idle = Math.max(f.idle || 0, 0.5); } }
    stun(f, t) { if (f.kind === 'boss') t *= 0.35; f.stun = Math.max(f.stun, t); if (t > 0.3) this.interrupt(f); }
    chill(f, k, t) { if (f.kind === 'boss') k = lerp(1, k, 0.5); if (!f.coldT || k <= f.cold) f.cold = k; f.coldT = Math.max(f.coldT || 0, t); }
    burn(f, dps) { f.burnN = Math.min(3, (f.burnT > 0 ? f.burnN : 0) + 1); f.burnD = Math.max(f.burnT > 0 ? f.burnD : 0, dps); f.burnT = 3; }
    push(f, a, v, dmg) {
      if (f.kind === 'boss' || f.heavy) v *= f.kind === 'boss' ? 0.08 : 0.3; const tide = this.own('tide') && f.coldT > 0; if (tide) { v *= 1.4; dmg *= 1 + this.val('tide') / 100; } f.pvx = (f.pvx || 0) + Math.cos(a) * v; f.pvy = (f.pvy || 0) + Math.sin(a) * v; if (dmg > 0) { f.slam = dmg; f.slamT = 0.5; if (tide) f.slamStun = 1; }
      if (this.own('vapor') && f.burnT > 0 && v > 150 && !(f.vaporT > 0)) { f.vaporT = 0.8; const q = this.val('vapor'); this.emit('steam', { x: f.x, y: f.y }); for (const o of this.foes) if (!o.dead && hypot(o.x - f.x, o.y - f.y) < 120) { this.harm(o, q, { kind: 'water' }); this.stun(o, 0.7); } }
    }
    turn(f) {                                                      // second phase
      f.phase = 2; if (this.run.enemy) this.run.enemy.phase = 2; if (this.rite && this.rite.f === f) this.endRite(false); this.interrupt(f, true); this.riddle = null; f.untarget = f.wordless = f.stance = false; f.guarded = 0; for (const p of this.props) if (p.kindId === 'double' && !p.dead) { p.dead = p.gone = true; p.word = ''; } f.broken = 0; f.exec = false; f.poise = 0; f.word = ''; f.unbreakable = 3; this.shots.length = 0; for (const q of this.teles) q.dead = true; this.hit(0.14); this.slowmo(0.3, 0.8); f.stun = 0; f.idle = 2.2; f.hidden = false; f.roarT = 2; f.invuln = 1.9; this.emit('phase', { t: f }); this.after(1.9, () => { if (!f.dead) this.deal(f, this.levelFor(f)); }); f.ultNext = Math.min(f.ultNext === undefined ? 9 : f.ultNext, 7);
    }
    harmProp(p, n, o) {
      if (p.kindId === 'lamp') return 0; if (o.kind === 'spell') p.due = Math.max(0, (p.due || 0) - 1); p.hp -= p.words ? (o.kind === 'spell' ? 1 : 0) : n; p.flash = 0.14; if (o.kind === 'spell') this.emit('number', { x: p.x, y: p.y - p.h, n: Math.max(0, p.hp), kind: 'count' }); if (o.kind === 'spell') this.emit('impact', { x: p.x, y: p.y - 26, a: 0, kind: 'spell', mat: 'stone' });
      if (p.hp <= 0) { p.dead = true; p.word = ''; if (this.word === p) this.word = null; if (this.lock === p) this.lock = null; this.emit('propDown', { p }); if (p.onDown) p.onDown(this, p); } return n;
    }
    kill(f, o) {
      f.hp = 0; f.dead = true; f.deadT = 0; f.word = ''; f.exec = false; if (this.word === f) this.word = null; if (this.lock === f) this.lock = null; this.interrupt(f, true); const run = this.run, boss = f.kind === 'boss';
      this.stats.kills += 1; if (!f.minion) run.stats.enemiesDefeated += 1; f.how = o.kind || ''; this.emit('kill', { t: f, x: f.x, y: f.y, a: o.a === undefined ? f.hitA || 0 : o.a, kind: o.kind, boss, last: !this.foes.some(x => !x.dead && !x.minion) && !this.waves.length });
      if (f.def.onDeath) f.def.onDeath(this, f); if (f.affix === 'volatile') this.circle(f.x, f.y, 110, 0.85, 14, { color: '#ff7a5a' });
      if (this.own('incendiary')) { this.emit('burst', { x: f.x, y: f.y - 14, r: 100, col: '#ff8b4d' }); for (const x of this.foes) if (!x.dead && x.spawn <= 0 && hypot(x.x - f.x, x.y - f.y) < 100 + x.r) this.harm(x, this.val('incendiary'), { kind: 'fire' }); }
      if (this.own('sanguine') && !f.minion) this.heal(this.val('sanguine')); if (boss) { this.endRite(false); this.riddle = null; this.darkness = 0; this.lights = null; this.current = null; this.hit(0.22); this.slowmo(0.18, 1.2); this.shots.length = 0; for (const q of this.teles) q.dead = true; for (const x of this.foes) if (!x.dead) this.kill(x, { kind: 'fade' }); } else this.hit(0.06);
      if (!f.minion && !boss && this.random() < 0.1 && this.props.filter(p => p.kindId === 'flower' && !p.dead).length < 2) this.flower(f.x, f.y);
    }
    /** A healing flower: spell it before it wilts. */
    flower(x, y) { const q = this.near(x, y, 16, true), used = this.letters(), open = BLOOMS.filter(b => !used.has(b[0][0]) && !this.avoid.has(b[0][0])), [word, zh] = this.pick(open.length ? open : BLOOMS); this.props.push({ id: this.id++, kind: 'prop', kindId: 'flower', x: q.x, y: q.y, r: 16, h: 34, hp: 1, maxHp: 1, words: 1, word, zh, typed: 0, life: 14, t: 0, level: 0, onDown: b => { b.heal(8 + b.region * 2); } }); this.emit('bloom', { x: q.x, y: q.y }); }

    /* ---------------------------------------------------------------- the hero's body */
    heal(n, quiet) { const p = this.run.player; n = relic(this.run, 'bloodsigil') ? n * 0.5 : n; this.healRest = (this.healRest || 0) + n; const whole = Math.floor(this.healRest); if (whole < 1) return 0; this.healRest -= whole; const got = Math.min(whole, p.maxHp - p.hp); if (got > 0) { p.hp += got; this.run.stats.healing += got; if (!quiet || got > 2) this.emit('heal', { n: got }); } return got; }
    guard(n, cap) { const p = this.run.player, got = Math.max(0, Math.min(cap - p.shield, n)); if (got > 0) { p.shield = Math.round((p.shield + got) * 10) / 10; this.emit('guard', { n: Math.round(got) }); } return got; }
    untouchable() { const h = this.hero; return h.inv > 0 || h.dashT > 0 || h.dead || this.freeze > 0 || this.stage !== 'fight'; }
    /** Something reached the hero. Returns true when it hurt. */
    strike(dmg, src) {
      const h = this.hero, run = this.run, s = src || {}; if (this.over || h.dead) return false;
      if (h.dashT > 0 || h.evade > 0) { if (!(this.dodgeCd > 0) && !s.zone) { this.dodgeCd = 0.7; this.stats.dodge += 1; this.resonant = 2.4; const extra = this.val('synchronize'), lens = relic(run, 'chronolens') ? 0.35 : 0; this.slowmo(0.22, 0.42 + extra + lens); if (extra) h.charges = Math.min(this.dashMax, h.charges + 1); this.emit('dodge', { x: h.x, y: h.y }); } return false; }
      if (this.untouchable()) return false;
      if (h.barrierT > 0 && s.shot) { this.emit('erase', { x: s.x, y: s.y }); return false; }
      if (this.own('translucent') && this.random() * 100 < this.val('translucent')) { h.inv = 0.5; this.emit('phaseThrough', { x: h.x, y: h.y }); return false; }
      if (this.own('surround') && h.bubble <= 0) { h.bubble = 9; h.inv = 0.6; this.emit('bubble', { x: h.x, y: h.y }); for (const f of this.foes) if (!f.dead && hypot(f.x - h.x, f.y - h.y) < 130) { this.harm(f, this.val('surround'), { kind: 'water' }); this.push(f, Math.atan2(f.y - h.y, f.x - h.x), 380, 0); } return false; }
      let n = dmg * this.mode.hit; if (this.own('territory')) n *= 1 - Math.min(0.6, this.val('territory') * (run.player.shield > 0 ? 2 : 1) / 100); n = Math.max(1, Math.round(n)); run.player.shield = Math.floor(run.player.shield);
      const wear = run.player.shield, out = Engine.damagePlayer(run, n, { name: s.name || '敵人的攻擊' }); run.player.shield = Math.max(0, Math.round(run.player.shield)); void wear;
      h.inv = 0.85; h.hurtT = 0.3; h.stagger = out.damage > 0 ? 0.13 : 0; const a = s.a === undefined ? Math.atan2(h.y - (s.y === undefined ? h.y + 1 : s.y), h.x - (s.x === undefined ? h.x : s.x)) : s.a; h.kx = Math.cos(a) * 230; h.ky = Math.sin(a) * 230;
      if (this.combo > 0 && out.damage > 0) { this.emit('comboLost', { n: this.combo }); this.combo = 0; } this.stats.hurt += out.damage; this.hit(out.damage > 0 ? 0.075 : 0.03); this.emit('hurt', { x: h.x, y: h.y, n: out.damage, blocked: out.blocked, a, kind: s.kind });
      if (s.slow) { h.slowT = s.slow[1]; h.slowK = s.slow[0]; } if (this.own('umbrage') && out.damage > 0) { this.emit('burst', { x: h.x, y: h.y - 18, r: 150, col: '#a98bff' }); for (const f of this.foes) if (!f.dead && f.spawn <= 0 && hypot(f.x - h.x, f.y - h.y) < 150 + f.r) this.harm(f, this.val('umbrage'), { kind: 'shadow' }); }
      if (run.status === 'lost') { h.dead = true; this.over = 'lost'; this.word = null; this.slowmo(0.15, 1.4); this.emit('lost', { x: h.x, y: h.y }); } else if (run.lastEvent && run.lastEvent.type === 'revive' && run.lastEvent.id !== this.reviveId) { this.reviveId = run.lastEvent.id; h.inv = 2.6; this.shots.length = 0; this.emit('revive', { x: h.x, y: h.y }); }
      return true;
    }
    dash(dx, dy) {
      const h = this.hero; if (h.dead || h.dashT > 0 || h.charges < 1 || h.stagger > 0 || this.stage === 'arrive') return false; let l = hypot(dx, dy); if (l < 0.15) { const r = this.stage === 'fight' ? this.refuge() : null; dx = r ? r[0] : h.fx; dy = r ? r[1] : h.fy; l = hypot(dx, dy) || 1; }
      h.dashDx = dx / l; h.dashDy = dy / l; h.dashT = 0.17; h.inv = Math.max(h.inv, 0.05); h.evade = 0.27; h.charges -= 1; h.dashCd = Math.max(h.dashCd, 0.01); if (h.dashCd < 0.02) h.dashCd = this.dashRest(); h.fx = h.dashDx; h.fy = h.dashDy; h.dashFrom = { x: h.x, y: h.y }; this.emit('dash', { x: h.x, y: h.y, dx: h.dashDx, dy: h.dashDy });
      if (this.own('luster')) h.lusterT = 2.5; if (this.own('provoke')) this.boom(h.x, h.y); if (this.own('asterism')) for (let i = 0; i < 3; i++) this.after(0.08 + i * 0.09, () => this.meteor(h.x + this.range(-90, 90), h.y + this.range(-64, 64), this.val('asterism')));
      if (this.own('penumbra')) { const s = { x: h.x, y: h.y, t: 1.4 }; this.lure = s; this.emit('decoy', { x: h.x, y: h.y, t: 1.4 }); this.after(1.4, () => { if (this.lure === s) this.lure = null; this.emit('burst', { x: s.x, y: s.y - 16, r: 120, col: '#a98bff' }); for (const f of this.foes) if (!f.dead && f.spawn <= 0 && hypot(f.x - s.x, f.y - s.y) < 120 + f.r) this.harm(f, this.val('penumbra'), { kind: 'shadow', poise: 12 }); }); }
      return true;
    }
    /** Where a dash would be safest when no direction is held: out of warnings, away from shots, not into a wall. */
    refuge() {
      const h = this.hero, reach = 150; let best = null, score = -1e9;
      for (let i = 0; i < 16; i++) {
        const a = i / 16 * TAU, dx = Math.cos(a), dy = Math.sin(a); let x = h.x, y = h.y, gone = 0; for (let d = 25; d <= reach; d += 25) { if (this.solidAt(h.x + dx * d, h.y + dy * d, h.r, false)) break; x = h.x + dx * d; y = h.y + dy * d; gone = d; }
        let s = gone * 0.5 - (Rooms.inHole(this.room, x, y, 6) ? 60 : 0); for (const q of this.teles) if (!q.dead && q.dmg !== 0 && !q.fired && this.inside(q, x, y, 14)) s -= 130; else if (!q.dead && q.beam && this.inside(q, x, y, 20)) s -= 130;
        for (const f of this.foes) if (!f.dead && !f.hidden) { const d = hypot(f.x - x, f.y - y); if (d < 150) s -= (150 - d) * 0.6; if (f.dashing && f.dashing.dmg && d < 170) s -= 60; } for (const q of this.shots) { const d = hypot(q.x + q.vx * 0.2 - x, q.y + q.vy * 0.2 - y); if (d < 60) s -= 45; } for (const z of this.zones) if (z.side === 'foe' && z.dmg > 0 && hypot(z.x - x, z.y - y) < z.r + 12) s -= 50; if (this.safe && hypot(this.safe.x - x, this.safe.y - y) > this.safe.r - 14) s -= 90;
        s += (dx * h.fx + dy * h.fy) * -6; if (s > score) { score = s; best = [dx, dy]; }
      } return best;
    }
    dashRest() { return (relic(this.run, 'gale') ? 0.62 : 0.86); }
    boom(x, y) { this.emit('sound', { x, y, r: 125 }); for (const f of this.foes) if (!f.dead && f.spawn <= 0 && hypot(f.x - x, f.y - y) < 125 + f.r) { const a = Math.atan2(f.y - y, f.x - x); this.harm(f, this.val('provoke'), { kind: 'sound', a, poise: 10 }); this.push(f, a, 320, 0); } }
    dashEnd() {
      const h = this.hero; if (Rooms.inHole(this.room, h.x, h.y, 4)) { const p = this.near(h.x + h.dashDx * 20, h.y + h.dashDy * 20, h.r, true); h.x = p.x; h.y = p.y; this.emit('land', { x: h.x, y: h.y }); }
      if (relic(this.run, 'thunderstep')) { this.emit('burst', { x: h.x, y: h.y - 10, r: 105, col: '#ffe98a' }); for (const f of this.foes) if (!f.dead && f.spawn <= 0 && hypot(f.x - h.x, f.y - h.y) < 105 + f.r) this.harm(f, 10 + this.region * 4, { kind: 'spark' }); }
      if (this.own('provoke')) this.boom(h.x, h.y); if (this.own('subterranean')) { this.emit('spikes', { x: h.x, y: h.y }); for (const f of this.foes) if (!f.dead && f.spawn <= 0 && hypot(f.x - h.x, f.y - h.y) < 105 + f.r) this.harm(f, this.val('subterranean'), { kind: 'earth', poise: 45, stagger: true }); if (this.own('magma')) this.zones.push({ id: this.id++, side: 'hero', kind: 'magma', x: h.x, y: h.y, r: 70, t: 0, life: 4, dps: this.val('magma'), tick: 0 }); }
    }

    /* ---------------------------------------------------------------- warnings, shots, ground */
    tele(q) { q = Object.assign({ id: this.id++, t: 0, delay: 0.9, dmg: 10, color: '#ff6a5e', linger: 0.22, fired: false }, q); q.delay *= this.mode.tele; this.teles.push(q); return q; }
    circle(x, y, r, delay, dmg, o) { return this.tele({ shape: 'circle', x, y, r, delay, dmg, ...o }); }
    donut(x, y, r0, r, delay, dmg, o) { return this.tele({ shape: 'ring', x, y, r0, r, delay, dmg, ...o }); }
    line(x, y, a, len, w, delay, dmg, o) { return this.tele({ shape: 'line', x, y, a, len, w, delay, dmg, ...o }); }
    cone(x, y, a, spread, r, delay, dmg, o) { return this.tele({ shape: 'cone', x, y, a, spread, r, delay, dmg, ...o }); }
    box(x, y, w, h, delay, dmg, o) { return this.tele({ shape: 'box', x, y, w, h, delay, dmg, ...o }); }
    /** A shockwave that rolls outwards; dash through the crest. */
    wave(x, y, o) { const q = Object.assign({ id: this.id++, shape: 'wave', x, y, r: 10, v: 300, max: 620, w: 26, dmg: 10, t: 0, delay: 0, color: '#ffd08a', fired: true, roll: true }, o); this.teles.push(q); return q; }
    inside(q, x, y, pad) {
      const dx = x - q.x, dy = (y - q.y), p = pad === undefined ? 7 : pad;
      switch (q.shape) {
        case 'circle': return hypot(dx, dy * 1.12) < q.r + p;
        case 'ring': { const d = hypot(dx, dy * 1.12); return d < q.r + p && d > q.r0 - p; }
        case 'line': { const u = dx * Math.cos(q.a) + dy * Math.sin(q.a), v = -dx * Math.sin(q.a) + dy * Math.cos(q.a); return u > -p && u < q.len + p && Math.abs(v) < q.w / 2 + p; }
        case 'cone': { const d = hypot(dx, dy * 1.06); return d < q.r + p && (d < 20 || Math.abs(wrap(Math.atan2(dy, dx) - q.a)) < q.spread / 2 + p / Math.max(30, d)); }
        case 'box': return Math.abs(dx) < q.w / 2 + p && Math.abs(dy) < q.h / 2 + p;
        case 'wave': { const d = hypot(dx, dy * 1.12); return Math.abs(d - q.r) < q.w / 2 + p; }
      } return false;
    }
    shot(x, y, a, v, dmg, o) { if (this.shots.length > 240) return null; const s = Object.assign({ id: this.id++, x, y, vx: Math.cos(a) * v * this.mode.shot, vy: Math.sin(a) * v * this.mode.shot, r: 9, dmg, t: 0, life: 6, kind: 'orb', color: '#ff9a7a' }, o); this.shots.push(s); return s; }
    fan(x, y, a, n, spread, v, dmg, o) { for (let i = 0; i < n; i++) this.shot(x, y, a + (n > 1 ? (i / (n - 1) - 0.5) * spread : 0), v, dmg, o); }
    burst(x, y, n, v, dmg, o) { const a0 = o && o.a0 || 0; for (let i = 0; i < n; i++) this.shot(x, y, a0 + i / n * TAU, v, dmg, o); }
    zone(x, y, r, life, o) { const z = Object.assign({ id: this.id++, side: 'foe', kind: 'fire', x, y, r, t: 0, life, dmg: 5, tick: 0, every: 0.55, arm: 0.35 }, o); this.zones.push(z); if (this.zones.length > 70) this.zones.shift(); return z; }

    /* ---------------------------------------------------------------- arrivals */
    spawn(type, x, y, o) {
      const lord = o && o.boss, def = lord ? lords[type] : foes[type]; if (!def) return null; o = o || {}; const hero = this.hero, p = this.near(x, y, def.r + 4, !def.fly), elite = !!o.elite, scale = [1, 1.62, 2.35, 3.15][this.region];
      const f = { id: this.id++, type, def, kind: lord ? 'boss' : elite ? 'elite' : 'foe', boss: !!lord, elite, minion: !!o.minion, name: o.name || def.name, x: p.x, y: p.y, r: def.r * (elite ? 1.22 : 1), h: def.h * (elite ? 1.24 : 1), scale: (o.scale || 1) * (elite ? 1.26 : 1), fly: !!def.fly, heavy: !!def.heavy || elite, speed: def.speed * (1 + this.region * 0.04) * (this.run.enemy && this.run.enemy.omen === 'haste' ? 1.15 : 1), phase: 1, t: this.random() * 9, spawn: o.spawn === undefined ? 0.85 : o.spawn, face: { x: hero.x < p.x ? -1 : 1, y: 0.3 }, travel: 0, stun: 0, wait: 0, idle: o.idle === undefined ? this.range(0.5, 1.5) : o.idle, broken: 0, poise: 0, poiseMax: 0, flash: 0, hurtT: 0, task: null, act: null, used: {}, armored: !!def.armored || elite || !!lord, shield: 0, lift: 0, word: '' };
      let hp = def.hp * (lord ? 1 : scale) * (elite ? 3.1 : 1) * this.mode.hp * (o.hp || 1) * (lord ? 1 : (o.omenHp || 1)); if (o.maxHp) hp = o.maxHp; f.hp = f.maxHp = Math.round(hp); if (elite) f.poiseMax = 110 + this.region * 18; if (lord) f.poiseMax = 230 + this.region * 35;
      if (elite) { f.affix = o.affix || this.pick(['swift', 'shell', 'volatile', 'leech', 'thorns']); if (f.affix === 'swift') f.speed *= 1.25; if (f.affix === 'shell') f.shield = Math.round(f.maxHp * 0.3); }
      if (lord) { f.identity = type; f.deck = []; } if (o.set) Object.assign(f, o.set); this.foes.push(f); if (!o.wordless) this.deal(f, this.levelFor(f)); this.emit('spawn', { t: f }); if (def.onSpawn) def.onSpawn(this, f); return f;
    }
    /** A named object that is broken, lit or saved by spelling. */
    prop(kindId, x, y, o) { const p = Object.assign({ id: this.id++, kind: 'prop', kindId, x, y, r: 22, h: 52, hp: 1, maxHp: 1, words: 1, word: '', zh: '', typed: 0, t: 0, level: 1 }, o); p.maxHp = p.hp; this.props.push(p); if (!p.mute) { if (p.fixed) { p.word = p.fixed[0]; p.zh = p.fixed[1]; } else this.deal(p, p.level); } return p; }
    setAllies() {
      const run = this.run, spots = [[-44, 18], [44, 22], [-24, 46], [26, 48]];
      (run.companions || []).forEach((c, i) => { const limit = Number(c.maxHp) || { lantern: 72, echo: 60, sentinel: 112, lumina: 78 }[c.id] || 70; c.maxHp = limit; if (!Number.isFinite(c.hp)) c.hp = limit; const [ox, oy] = spots[i % 4]; this.allies.push({ ref: c, id: c.id, name: c.name, color: c.color, x: this.hero.x + ox, y: this.hero.y + oy, ox, oy, r: 13, hp: c.hp, maxHp: limit, face: { x: 0, y: -1 }, travel: 0, cd: 2 + i, castT: 0, hurtT: 0, inv: 0, t: i }); });
    }

    /* ---------------------------------------------------------------- one step */
    update(dt, input) {
      dt = clamp(Number(dt) || 0, 0, 0.1); this.rest += dt; let n = 0; while (this.rest >= STEP && n < 7) { this.rest -= STEP; n++; this.step(STEP, input || {}); if (input) input.dash = false; } if (n >= 7) this.rest = 0; return this;
    }
    step(real, input) {
      this.clock += real; this.prompt(real); if (this.word && (this.word.dead || !this.word.word || this.word.hidden)) { this.word.typed = 0; this.word = null; } if (this.stop > 0) { this.stop -= real; if (input.dash) this.wantDash = 0.14; return; }
      let k = 1; if (this.slow.t > 0) { this.slow.t -= real; k = this.slow.k; } const frozen = this.freeze > 0; if (frozen) this.freeze -= real;
      const dt = frozen ? 0 : real * k, hdt = real * (this.slow.t > 0 ? lerp(1, k, 0.55) : 1); this.t += dt; this.stageT += real;
      for (const s of ['rune', 'ward']) if (this.stage === 'fight' && this.support[s].cd > 0) { this.support[s].cd -= hdt; if (this.support[s].cd <= 0) this.emit('supportReady', { id: s }); }
      for (const q of ['dodgeCd', 'revokeT', 'chillT', 'resonant']) if (this[q] > 0) this[q] -= real; if (this.comboT > 0) { this.comboT -= dt; if (this.comboT <= 0 && this.combo > 0) { this.emit('comboLost', { n: this.combo, calm: true }); this.combo = 0; } }
      if (this.stage === 'fight') this.stats.time += real;
      const L = this.later; if (L.length) { this.later = []; for (const e of L) { e.t -= real; if (e.t <= 0) e.f(); else this.later.push(e); } }
      this.stepHero(hdt, input); if (this.over === 'lost') { this.stepMotes(real * 0.4); return; }
      this.flowT -= real; if (this.flowT <= 0) { this.flowT = 0.25; this.path(); }
      if (dt > 0) { this.stepFoes(dt); this.stepShots(dt); this.stepTeles(dt); this.stepZones(dt); this.stepProps(dt); } this.stepBolts(real * (this.slow.t > 0 ? Math.max(k, 0.5) : 1)); this.stepAllies(hdt); this.stepDead(real); this.flowGame(real);
    }
    stepMotes() { /* the client keeps drawing; nothing moves any more */ }
    stepHero(dt, input) {
      const h = this.hero; for (const k of ['inv', 'hurtT', 'castT', 'stagger', 'slowT', 'evade', 'lusterT', 'ringT', 'choirT', 'aimT', 'barrierT', 'bubble']) if (h[k] > 0) h[k] -= dt;
      if (h.charges < this.dashMax) { h.dashCd -= dt; if (h.dashCd <= 0) { h.charges += 1; h.dashCd = h.charges < this.dashMax ? this.dashRest() : 0; } }
      if (h.dead) return; let mx = input.mx || 0, my = input.my || 0; const l = hypot(mx, my); if (l > 1) { mx /= l; my /= l; }
      if (input.dash) this.wantDash = 0.16; if (this.wantDash > 0) { this.wantDash -= dt; if (this.dash(mx, my)) this.wantDash = 0; }
      if (this.stage === 'arrive') { h.vx = h.vy = 0; h.speed = 0; return; }
      const run = this.run, chant = !!this.word, slow = (h.slowT > 0 ? h.slowK : 1); let speed = 196 * (relic(run, 'gale') ? 1.12 : 1) * (this.mod('tempo') ? 1.12 : 1) * (chant && !this.mod('tempo') ? 0.84 : 1) * slow;
      const ox = h.x, oy = h.y;
      if (h.dashT > 0) {
        h.dashT -= dt; const v = 880 * Math.min(1, slow + 0.25); this.shift(h, h.dashDx * v * dt, h.dashDy * v * dt, false); if (this.own('pyre')) { this.fireT = (this.fireT || 0) - dt; if (this.fireT <= 0) { this.fireT = 0.035; this.zones.push({ id: this.id++, side: 'hero', kind: 'fire', x: h.x, y: h.y, r: 26, t: 0, life: 2.2, dps: this.val('pyre'), tick: 0 }); } }
        if (this.own('undulate')) { for (const f of this.foes) if (!f.dead && f.spawn <= 0 && f.dashHit !== h.dashFrom && hypot(f.x - h.x, f.y - h.y) < 62 + f.r) { f.dashHit = h.dashFrom; const a = Math.atan2(f.y - h.y, f.x - h.x); this.harm(f, this.val('undulate'), { kind: 'water', a }); this.push(f, a, 380, 6); } for (const s of this.shots) if (hypot(s.x - h.x, s.y - h.y) < 70) { s.dead = true; this.emit('erase', { x: s.x, y: s.y }); } }
        if (h.dashT <= 0) { h.dashT = 0; this.dashEnd(); }
      } else {
        if (h.stagger > 0) { this.shift(h, (h.kx || 0) * dt, (h.ky || 0) * dt, true); mx = my = 0; } const T = 1 - Math.exp(-dt * 17); h.vx += (mx * speed - h.vx) * T; h.vy += (my * speed - h.vy) * T;
        this.shift(h, h.vx * dt, h.vy * dt, true); if (Rooms.inHole(this.room, h.x, h.y, 2)) { const p = this.near(h.x, h.y, h.r, true); h.x = p.x; h.y = p.y; } if (l > 0.12 && !(h.aimT > 0 && chant)) { const q = 1 - Math.exp(-dt * 14); h.fx += (mx / Math.max(0.01, hypot(mx, my)) - h.fx) * q; h.fy += (my / Math.max(0.01, hypot(mx, my)) - h.fy) * q; }
      }
      if (this.current) { const c = this.current; c.t -= dt; if (h.dashT <= 0) this.shift(h, c.x * dt, c.y * dt, true); if (c.t <= 0) this.current = null; }
      if (this.lights && this.darkness > 0.3) { const lit = this.lights.some(q => hypot(q.x - h.x, q.y - h.y) < q.r); this.darkT = (this.darkT || 0) + dt; if (this.darkT > (lit ? 0.8 : this.touch ? 2.6 : 1.3)) { this.darkT = 0; if (lit) this.guard(2, 24); else if (this.word && this.word.typed > 1) { this.unspell(this.word, 1, 1); this.emit('nibble', { t: this.word, dark: true }); } } }
      const d = hypot(h.x - ox, h.y - oy); h.travel += d; h.speed = d / dt; h.still = d < 0.4 ? h.still + dt : 0;
      if (this.own('consider') && this.stage === 'fight') { this.starT = (this.starT === undefined ? 3 : this.starT) - dt; if (this.starT <= 0) { this.starT = 6; const f = this.nearest(h.x, h.y); if (f && hypot(f.x - h.x, f.y - h.y) < 620) this.meteor(f.x, f.y, this.val('consider')); } }
    }
    stepFoes(dt) {
      if (this.lesson > 0) this.lesson -= dt;   // a newcomer's first word is spelled in peace
      const h = this.hero, chillAll = this.chillT > 0 ? 0.65 : 1;
      for (const f of this.foes) {
        if (f.dead) continue; f.t += dt; for (const k of ['flash', 'hurtT', 'stun', 'coldT', 'litT', 'weak', 'vaporT', 'unbreakable', 'roarT', 'invuln', 'doomed', 'slamT']) if (f[k] > 0) f[k] -= dt; if (f.doomed <= 0 && !f.word && !f.wordless && !f.broken && !(f.invuln > 0)) { f.doomed = 0; this.deal(f, this.levelFor(f)); }
        if (f.spawn > 0) { f.spawn -= dt; if (f.spawn <= 0) this.emit('landed', { t: f }); continue; }
        if (f.burnT > 0) { f.burnT -= dt; f.burnTick = (f.burnTick || 0) + dt; if (f.burnTick >= 0.5) { f.burnTick -= 0.5; this.harm(f, f.burnD * f.burnN * 0.5, { kind: 'burn', soft: true }); if (f.dead) continue; } }
        if (f.poise > 0 && f.broken <= 0) { f.poiseT -= dt; if (f.poiseT <= 0) f.poise = Math.max(0, f.poise - dt * f.poiseMax * 0.09); }
        if (f.broken > 0) { f.broken -= dt; if (f.broken <= 0) { f.broken = 0; f.poise = 0; f.unbreakable = 6; if (f.exec) { f.exec = false; if (this.word === f) this.word = null; this.deal(f, this.levelFor(f)); } this.emit('recover', { t: f }); f.idle = 0.5; } }
        // knock-back, with a second hit against walls and other foes
        if (f.pvx || f.pvy) { const bump = this.shift(f, f.pvx * dt, f.pvy * dt, !f.fly); if (bump && f.slamT > 0 && f.slam) { this.harm(f, f.slam, { kind: 'slam' }); this.emit('thud', { x: f.x, y: f.y }); if (f.slamStun) this.stun(f, 1); f.slam = 0; if (f.dead) continue; } else if (f.slamT > 0 && f.slam) { const o = this.foes.find(q => q !== f && !q.dead && q.spawn <= 0 && hypot(q.x - f.x, q.y - f.y) < q.r + f.r); if (o) { const s = f.slam; f.slam = 0; this.harm(f, s, { kind: 'slam' }); this.harm(o, s, { kind: 'slam' }); if (f.dead) continue; } } const q = Math.exp(-dt * 7); f.pvx *= q; f.pvy *= q; if (Math.abs(f.pvx) + Math.abs(f.pvy) < 6) f.pvx = f.pvy = 0; }
        f.pace = (f.coldT > 0 ? f.cold : 1) * chillAll; if (f.stun > 0 || f.broken > 0) { f.speedNow = 0; continue; } const fdt = dt * f.pace;
        const ox = f.x, oy = f.y; if (f.idle > 0) f.idle -= fdt; if (f.act) f.act.t += fdt;
        if (f.boss && f.ultNext !== undefined && f.ultNext > 0) f.ultNext -= fdt;
        if (f.task) this.think(f, fdt); else if (f.idle <= 0 && !(f.roarT > 0) && this.stage === 'fight' && !(this.lesson > 0)) this.choose(f); if (f.dead) continue;
        if (f.dashing) { const q = f.dashing; q.t -= fdt; const bump = this.shift(f, q.vx * fdt, q.vy * fdt, !f.fly && !q.air, f.r * 0.8); if (q.dmg && !q.done && hypot(h.x - f.x, h.y - f.y) < f.r + h.r + (q.reach || 6)) { if (this.strike(q.dmg, { x: f.x, y: f.y, kind: q.kind || 'body', name: f.name })) q.done = true; } if (q.t <= 0 || (bump && q.wall)) { if (bump && q.wall) { this.emit('thud', { x: f.x, y: f.y, big: true }); if (q.wall !== true) this.stun(f, q.wall); } f.dashing = null; } }
        else if (!f.task || f.act && f.act.walk) this.walk(f, fdt);
        for (const o of this.foes) { if (o === f || o.dead || o.spawn > 0 || o.id < f.id) continue; const dx = f.x - o.x, dy = f.y - o.y, d = hypot(dx, dy) || 1, m = (f.r + o.r) * 0.92; if (d < m) { const s = (m - d) * 0.5, w = f.boss ? 0 : o.boss ? 1 : 0.5; this.shift(f, dx / d * s * w * 2, dy / d * s * w * 2, !f.fly); this.shift(o, -dx / d * s * (1 - w) * 2, -dy / d * s * (1 - w) * 2, !o.fly); } }
        const d = hypot(f.x - ox, f.y - oy); f.travel += d; f.speedNow = d / dt; if (f.def.tick) f.def.tick(this, f, fdt);
        if (!f.act && !f.dashing) { const q = this.lure && !f.boss ? this.lure : h, dx = q.x - f.x, dy = q.y - f.y, l = hypot(dx, dy) || 1, s = 1 - Math.exp(-dt * 8); f.face.x += (dx / l - f.face.x) * s; f.face.y += (dy / l - f.face.y) * s; }
      }
    }
    think(f, dt) {
      f.wait -= dt; let guard = 0;
      while (f.task && f.wait <= 0 && guard++ < 40) { const r = f.task.next(); if (r.done) { f.task = null; f.act = null; f.idle = Math.max(f.idle || 0, (f.rest === undefined ? 0.8 : f.rest) * (f.boss ? 1 + (this.mode.rest - 1) * 0.5 : this.mode.rest)); f.rest = undefined; f.lift = 0; break; } f.wait += Math.max(0, Number(r.value) || 0); if (!r.value) break; }
    }
    /** Deals moves like cards: each comes up once before any repeats, weighted by whether it fits the distance. */
    choose(f) {
      const h = this.hero, d = hypot(h.x - f.x, h.y - f.y), moves = f.def.moves; let best = null, score = -1e9;
      if (f.boss && f.ultNext !== undefined && f.ultNext <= 0 && f.def.ult && f.phase >= (f.def.ultPhase || 1)) { f.ultNext = f.phase === 2 ? 34 : 46; this.begin(f, f.def.ult); return; }
      const live = this.foes.filter(o => !o.dead && o !== f && o.act && !o.boss).length; if (!f.boss && !f.elite && live >= this.mode.crowd && (this.mode.crowd < 2 || this.random() < 0.7)) { f.idle = this.range(0.25, 0.7); return; }   // only so many attack at once
      for (const m of moves) { if (m.phase && f.phase < m.phase) continue; if (m.max && d > m.max) continue; if (m.min && d < m.min) continue; if (m.if && !m.if(this, f)) continue; const s = -(f.used[m.id] || 0) * 3 + this.random() * 2 + (m.w || 0); if (s > score) { score = s; best = m; } }
      if (best) this.begin(f, best); else f.idle = 0.2;
    }
    begin(f, m) { f.used[m.id] = (f.used[m.id] || 0) + 1; f.move = m; f.act = null; f.wait = 0; f.task = m.run(this, f); if (f.boss && m.name) this.emit('move', { t: f, name: m.name, ult: !!m.ult }); this.think(f, 0); }
    /** The pose a foe holds while its generator waits. stage: windup, active, recover */
    act(f, stage, dur, o) { if (stage === 'windup' && !f.boss) dur *= this.mode.tele; f.act = Object.assign({ stage, t: 0, dur: Math.max(0.05, dur) }, o); if (stage === 'windup') this.emit('windup', { t: f }); if (stage === 'active') this.emit('swing', { t: f }); return dur; }
    aimAt(f, x, y) { const h = this.lure && !f.boss ? this.lure : this.hero, dx = (x === undefined ? h.x : x) - f.x, dy = (y === undefined ? h.y : y) - f.y, l = hypot(dx, dy) || 1; f.face.x = dx / l; f.face.y = dy / l; return Math.atan2(dy, dx); }
    lunge(f, a, dist, t, o) { f.dashing = Object.assign({ vx: Math.cos(a) * dist / t, vy: Math.sin(a) * dist / t, t }, o); f.face.x = Math.cos(a); f.face.y = Math.sin(a); return t; }
    walk(f, dt) {
      const h = this.lure && !f.boss ? this.lure : this.guardian && !f.boss && f.def.ai !== 'ranged' && this.random() > 0 && f.id % 3 ? this.guardian : this.hero, d = hypot(h.x - f.x, h.y - f.y), want = f.def.keep || 0; let tx = h.x, ty = h.y, go = 1;
      if (want) { if (d < want - 60) { tx = f.x * 2 - h.x; ty = f.y * 2 - h.y; go = 0.8; } else if (d < want + 40) { const s = f.id % 2 ? 1 : -1, a = Math.atan2(f.y - h.y, f.x - h.x) + s * 0.5; tx = h.x + Math.cos(a) * want; ty = h.y + Math.sin(a) * want; go = 0.55; } }
      else if (d < f.r + (f.def.reach || 34)) { go = 0; } else if (f.def.circle && d < 260) { const s = f.id % 2 ? 1 : -1, a = Math.atan2(f.y - h.y, f.x - h.x) + s * 0.8; tx = h.x + Math.cos(a) * 130; ty = h.y + Math.sin(a) * 130; }
      if (!go) return; const [ux, uy] = this.steer(f, tx, ty), v = f.speed * go * (f.act && f.act.walk ? f.act.walk : 1); this.shift(f, ux * v * dt, uy * v * dt, !f.fly);
    }
    stepBolts(dt) {
      for (const b of this.bolts) {
        if (b.wait > 0) { b.wait -= dt; const s = this.staff(); b.x = s.x; b.y = s.y; continue; } b.life -= dt; const t = b.t;
        if (!t || t.dead) { if (b.kind === 'star' || b.kind === 'wave') { const o = this.nearest(b.x, b.y); if (o) { b.t = o; continue; } } b.dead = true; this.emit('fizzle', { x: b.x, y: b.y }); continue; }
        const tx = t.x, ty = t.y - (t.h || 40) * 0.45 - (t.lift || 0), dx = tx - b.x, dy = ty - b.y, d = hypot(dx, dy) || 1, s = b.v * dt; b.px = b.x; b.py = b.y;
        if (d <= s + 8) { b.x = tx; b.y = ty; b.dead = true; this.land(b, t); if (b.kind === 'star') { this.emit('burst', { x: tx, y: ty, r: 26, col: '#ffb0dc', star: true, small: true }); if (b.hops > 0) this.star(t, b.dmg, b.hops); } }
        else { let nx = dx / d, ny = dy / d; if (b.kind === 'star') { b.a += dt * 9; nx += Math.cos(b.a) * 0.7; ny += Math.sin(b.a) * 0.7; } else if (b.side) { const c = Math.min(1, d / 260) * 0.55 * b.side; const X = nx - ny * c, Y = ny + nx * c; nx = X; ny = Y; } const l = hypot(nx, ny); b.x += nx / l * s; b.y += ny / l * s; }
        if (b.life <= 0) b.dead = true;
      }
      this.bolts = this.bolts.filter(b => !b.dead);
    }
    stepShots(dt) {
      const h = this.hero, B = this.room.bounds;
      for (const s of this.shots) {
        s.t += dt; if (s.wait > 0) { s.wait -= dt; continue; } if (s.home && s.t < (s.homeT || 2.4)) { const a = Math.atan2(h.y - 14 - s.y, h.x - s.x), c = Math.atan2(s.vy, s.vx), v = hypot(s.vx, s.vy), n = c + clamp(wrap(a - c), -s.home * dt, s.home * dt); s.vx = Math.cos(n) * v; s.vy = Math.sin(n) * v; }
        if (s.acc) { const q = 1 + s.acc * dt; s.vx *= q; s.vy *= q; } if (s.spin) { const c = Math.cos(s.spin * dt), n = Math.sin(s.spin * dt), x = s.vx * c - s.vy * n; s.vy = s.vx * n + s.vy * c; s.vx = x; } s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt; if (s.tick) s.tick(this, s, dt);
        const out = s.x < B.l - 6 || s.x > B.r + 6 || s.y < B.t - 30 || s.y > B.b + 8; if (out && s.bounce > 0) { s.bounce -= 1; if (s.x < B.l || s.x > B.r) s.vx *= -1; else s.vy *= -1; s.x = clamp(s.x, B.l, B.r); s.y = clamp(s.y, B.t - 20, B.b); } else if (out || s.life <= 0) { s.dead = true; if (s.onEnd) s.onEnd(this, s); continue; }
        if (!s.ghost) for (const o of this.room.solids) if (!o.down && Math.abs(s.x - o.x) < o.a + s.r * 0.5 && s.y + 14 > o.y - o.b && s.y + 14 < o.y + o.b + 8) { s.dead = true; this.emit('chip', { x: s.x, y: s.y }); if (s.onEnd) s.onEnd(this, s); break; } if (s.dead) continue;
        if (hypot(s.x - h.x, s.y - (h.y - 14)) < s.r + 9) { if (this.strike(s.dmg, { x: s.x - s.vx, y: s.y - s.vy, shot: true, kind: s.kind, slow: s.slow, name: s.name })) { s.dead = true; if (s.onHit) s.onHit(this, s); } else if (h.dashT <= 0 && h.barrierT > 0) s.dead = true; }
        if (!s.dead) for (const a of this.allies) if (a.hp > 0 && a.inv <= 0 && hypot(s.x - a.x, s.y - (a.y - 14)) < s.r + 10) { s.dead = true; this.bruise(a, s.dmg * 0.5); break; }
      }
      this.shots = this.shots.filter(s => !s.dead);
    }
    stepTeles(dt) {
      const h = this.hero;
      for (const q of this.teles) {
        if (q.dead) continue; q.t += dt; if (q.follow && q.t < q.delay * 0.7) { const g = q.follow === true ? h : q.follow; q.x = g.x; q.y = g.y; } if (q.owner && q.owner.dead && !q.fired) { q.dead = true; continue; }
        if (q.roll) { q.r += q.v * dt; if (q.r > q.max) { q.dead = true; continue; } if (!q.hitHero && this.inside(q, h.x, h.y, 4)) { if (q.gap !== undefined && Math.abs(wrap(Math.atan2(h.y - q.y, h.x - q.x) - q.gap)) < q.gapW) continue; if (this.strike(q.dmg, { x: q.x, y: q.y, kind: q.kind || 'wave', name: q.name, slow: q.slow }) || h.dashT > 0) q.hitHero = true; } continue; }
        if (!q.fired && q.t >= q.delay) {
          q.fired = true; q.t = 0; this.emit('blast', { q }); if (q.dmg > 0 && this.inside(q, h.x, h.y)) this.strike(q.dmg, { x: q.x, y: q.y, kind: q.kind || 'blast', name: q.name, slow: q.slow, a: q.shape === 'line' ? q.a : undefined }); for (const a of this.allies) if (a.hp > 0 && a.inv <= 0 && this.inside(q, a.x, a.y)) this.bruise(a, q.dmg * 0.5); if (q.foes) for (const f of this.foes) if (!f.dead && this.inside(q, f.x, f.y)) this.harm(f, q.foes, { kind: 'slam' }); if (q.then) q.then(this, q);
        } else if (q.fired) { if (q.stick) { q.x = q.stick.x; q.y = q.stick.y; if (q.stick.dead || q.stick.broken > 0) { q.dead = true; continue; } } if (q.beam && q.owner && q.owner.broken > 0) { q.dead = true; continue; } if (q.beam && q.t < q.beam && q.dmg > 0 && this.inside(q, h.x, h.y, 3)) this.strike(q.dmg, { x: q.x, y: q.y, kind: 'beam', name: q.name }); if (q.sweep) q.a += q.sweep * dt; if (q.t > Math.max(q.linger, q.beam || 0)) q.dead = true; }
      }
      this.teles = this.teles.filter(q => !q.dead);
    }
    stepZones(dt) {
      const h = this.hero;
      for (const z of this.zones) {
        z.t += dt; if (z.t > z.life) { z.dead = true; continue; } if (z.side === 'hero') { z.tick += dt; if (z.tick >= 0.4) { z.tick -= 0.4; for (const f of this.foes) if (!f.dead && f.spawn <= 0 && !f.fly && hypot(f.x - z.x, f.y - z.y) < z.r + f.r * 0.7 && !(f.zoneT > this.clock)) { f.zoneT = this.clock + 0.38; this.harm(f, z.dps, { kind: 'burn', soft: true }); } } continue; }
        if (z.t < z.arm) continue; if (z.grow) z.r = Math.min(z.max || 200, z.r + z.grow * dt); const far = hypot(h.x - z.x, (h.y - z.y) * 1.12), touch = z.box ? Math.abs(h.x - z.x) < z.box[0] / 2 && Math.abs(h.y - z.y) < z.box[1] / 2 : z.band ? Math.abs(far - z.r) < z.band : far < z.r; if (touch) { if (z.slow) { h.slowT = Math.max(h.slowT, 0.2); h.slowK = z.slow; } if (z.dmg > 0) { z.tick += dt; if (z.tick >= z.every) { z.tick = 0; if (h.dashT <= 0) this.strike(z.dmg, { x: z.x, y: z.y, zone: true, kind: z.kind, name: z.name }); } } }
      }
      this.zones = this.zones.filter(z => !z.dead);
    }
    stepProps(dt) { for (const p of this.props) { if (p.dead) { p.deadT = (p.deadT || 0) + dt; continue; } p.t += dt; if (p.flash > 0) p.flash -= dt; if (p.doomed > 0) { p.doomed -= dt; if (p.doomed <= 0 && !p.word && !p.mute) { p.due = 0; this.deal(p, p.level || 0); } } if (p.tick) p.tick(this, p, dt); if (p.life && p.t > p.life) { p.dead = true; p.word = ''; p.gone = true; if (this.word === p) this.word = null; if (p.onGone) p.onGone(this, p); } } this.props = this.props.filter(p => !p.dead || p.deadT < 1.2 || p.keep); }
    stepAllies(dt) {
      const h = this.hero;
      for (const a of this.allies) {
        a.t += dt; for (const k of ['castT', 'hurtT', 'inv']) if (a[k] > 0) a[k] -= dt; if (a.hp <= 0) continue; const ox = a.x, oy = a.y, f = this.stage === 'fight' ? this.nearest(a.x, a.y) : null; let tx = h.x + a.ox, ty = h.y + a.oy; a.cd -= this.stage === 'fight' ? dt : 0;
        if (a.id === 'sentinel' && f && hypot(f.x - h.x, f.y - h.y) < 420) { const d = hypot(f.x - a.x, f.y - a.y) || 1; tx = f.x - (f.x - a.x) / d * (f.r + 26); ty = f.y - (f.y - a.y) / d * (f.r + 26); }
        const dx = tx - a.x, dy = ty - a.y, d = hypot(dx, dy); if (d > 620) { a.x = h.x + a.ox; a.y = h.y + a.oy; } else if (d > 14) { const v = Math.min(300, d * 3.4) * dt; const [ux, uy] = this.steer({ x: a.x, y: a.y, r: a.r, fly: true }, tx, ty); this.shift(a, ux * v, uy * v, true); if (Rooms.inHole(this.room, a.x, a.y, 0)) { a.x = h.x; a.y = h.y + 20; } }
        const m = hypot(a.x - ox, a.y - oy); a.travel += m; a.speed = m / dt; const g = f && a.castT > 0 ? f : m > 0.3 ? { x: a.x + (a.x - ox) * 9, y: a.y + (a.y - oy) * 9 } : f || { x: a.x, y: a.y - 9 }, l = hypot(g.x - a.x, g.y - a.y) || 1; a.face.x += ((g.x - a.x) / l - a.face.x) * 0.2; a.face.y += ((g.y - a.y) / l - a.face.y) * 0.2;
        if (a.cd > 0) continue; const k = 1 + this.region * 0.6;
        if (a.id === 'lantern') { a.cd = 8; if (this.run.player.shield < 24) { this.guard(6, 24); a.castT = 0.5; this.emit('ally', { a, act: 'light' }); } }
        else if (a.id === 'sentinel' && f && hypot(f.x - a.x, f.y - a.y) < f.r + 60) { a.cd = 3.4; a.castT = 0.45; this.emit('ally', { a, act: 'slash', t: f }); this.after(0.16, () => { if (!f.dead) this.harm(f, 13 * k, { kind: 'slash', a: Math.atan2(f.y - a.y, f.x - a.x), poise: 12, stagger: true }); }); }
        else if (a.id === 'lumina') { a.cd = 5.4; a.castT = 0.5; if (this.run.player.hp < this.run.player.maxHp * 0.7) { this.heal(2); this.emit('ally', { a, act: 'heal' }); } if (f) { this.emit('ally', { a, act: 'star' }); this.bolts.push({ id: this.id++, kind: 'star', x: a.x, y: a.y - 40, t: f, dmg: 12 * k, v: 600, life: 2.6, hops: 1, a: a.t }); } }
        else if (a.id === 'echo') a.cd = 1;
      }
    }
    bruise(a, n) { a.hp = Math.max(0, a.hp - Math.round(n)); a.ref.hp = a.hp; a.hurtT = 0.3; a.inv = 0.9; if (a.hp <= 0) { this.emit('allyDown', { a }); const run = this.run; run.companions = run.companions.filter(c => c !== a.ref); if (!run.fallenCompanions.some(c => c.id === a.id)) run.fallenCompanions.push(a.ref); } else this.emit('allyHurt', { a }); }
    stepDead(dt) { for (const f of this.foes) if (f.dead) f.deadT += dt; this.foes = this.foes.filter(f => !f.dead || f.deadT < (f.boss ? 4 : 1.1)); }

    /* ---------------------------------------------------------------- how a room unfolds */
    flowGame(dt) {
      if (this.over) return;
      if (this.stage === 'arrive') { const need = this.o.boss ? 2.6 : 0.85; if (this.stageT >= need) { this.stage = 'fight'; this.stageT = 0; this.hero.inv = Math.max(this.hero.inv, 0.8); this.emit('go', {}); for (const f of this.foes) f.idle = Math.min(f.idle, f.boss ? 0.5 : 1.2); } return; }
      if (this.stage !== 'fight') return; const T = this.trialState; if (T && T.step) T.step(this, T, dt); if (this.over) return;
      const live = this.foes.filter(f => !f.dead && !f.minion).length; if (this.waves.length && live <= (this.waves.length ? 1 : 0) && !(this.waveCd > 0) && !(T && T.holdWaves)) { this.waveCd = 0.7; const w = this.waves.shift(); this.emit('wave', { left: this.waves.length }); this.release_(w); } if (this.waveCd > 0) this.waveCd -= dt;
      if (!this.waves.length && !this.foes.some(f => !f.dead) && !(this.waveCd > 0.1) && (!T || !T.busy || !T.busy(this, T))) this.finish();
    }
    release_(list) { for (const w of list) { const p = w.x === undefined ? this.spot(300, 560, 22) : w; this.after(this.range(0, 0.45), () => { if (!this.over) this.spawn(w.type, p.x, p.y, w); }); } this.waveCd = 0.9; }
    finish() {
      if (this.over) return; this.over = 'won'; this.stage = 'clear'; this.stageT = 0; this.word = null; this.teles.length = 0; this.shots.length = 0; for (const z of this.zones) z.life = Math.min(z.life, z.t + 0.6); for (const p of this.props) if (!p.keep) { p.dead = true; p.deadT = 0; p.word = ''; }
      if (this.own('abundant')) this.heal(this.val('abundant')); this.run.arcana = this.support.ult.charge; this.freeze = 0; this.hero.inv = 9; this.emit('clear', { boss: !!this.o.boss });
    }
  }

  /* ---------------------------------------------------------------- *
   * Room composition
   * ---------------------------------------------------------------- */
  const CAST = [['slime', 'moth', 'mushroom'], ['wisp', 'knight', 'eye'], ['shade', 'golem', 'raven'], ['stardust', 'starling', 'astrolabe']];
  /** Extra species join their region once their models are in. */
  const GUESTS = [[], [], [], []];
  function species(region) { return CAST[region].concat(GUESTS[region]).filter(id => foes[id]); }
  function compose(b, kind) {
    const run = b.run, r = b.region, local = (run.encounter || 0) % 6, list = species(r), out = [], total = Math.round((kind === 'elite' ? 4 : 6) + local * 0.7 + r * 0.9 + (run.encounter === 0 ? -3 : 0)), waves = run.encounter === 0 ? 1 : total > 7 ? 3 : 2;
    const omenHp = run.enemy && run.enemy.omen === 'fortune' ? 1.12 : 1;
    if (run.encounter === 0 && r === 0 && kind !== 'elite') return [[{ type: 'slime' }, { type: 'slime' }], [{ type: 'slime' }, { type: 'moth' }]];   // the first room only teaches spelling, walking and dashing
    // A room leans on one or two species so it has a character of its own.
    const lead = b.pick(list), second = b.pick(list.filter(x => x !== lead)), third = b.pick(list); let left = total;
    for (let w = 0; w < waves; w++) { const n = w === waves - 1 ? left : Math.max(1, Math.round(total / waves)); left -= n; const wave = []; for (let i = 0; i < n; i++) wave.push({ type: i % 3 === 0 ? lead : i % 3 === 1 ? second : third, omenHp }); out.push(wave); }
    if (kind === 'elite') out[0].unshift({ type: lead, elite: true, omenHp }); else if (local >= 3 && b.random() < 0.3 + r * 0.08) out[out.length - 1].push({ type: second, elite: true, omenHp, hp: 0.72 });
    return out;
  }
  const TRIALS = {
    nests(b) {
      const spots = [[-360, -120], [360, -60], [0, 220]].map(([x, y]) => b.near(b.room.cx + x, b.room.cy + y, 30, true)); const list = species(b.region);
      for (const p of spots) b.prop('nest', p.x, p.y, { hp: 2, words: 1, level: 1, r: 26, h: 56, tick(B, n, dt) { n.cd = (n.cd === undefined ? 2.2 : n.cd) - dt; if (n.cd <= 0) { n.cd = 7 * B.mode.rest; if (B.foes.filter(f => !f.dead).length < (B.region === 0 ? 3 : B.touch ? 4 : 6) && B.stage === 'fight') { const q = B.near(n.x + B.range(-50, 50), n.y + 46, 18, true); B.spawn(B.pick(list), q.x, q.y, { hp: 0.62, minion: false }); B.emit('nestSpawn', { x: n.x, y: n.y }); } } } });
      b.waves = [[{ type: b.pick(list) }, { type: b.pick(list) }]]; b.trialState = { id: 'nests', left: () => b.props.filter(p => p.kindId === 'nest' && !p.dead).length, busy: (B, T) => T.left() > 0, label: (B, T) => '打碎詞巢 ' + T.left() };
    },
    guard(b) {
      const q = b.near(b.room.cx, b.room.cy + 30, 30, true), lamp = b.prop('lamp', q.x, q.y, { hp: 100, mute: true, r: 24, h: 74, keep: true }), list = species(b.region); b.guardian = lamp; let cd = 0.4; const total = 30; let t = total;
      b.trialState = { id: 'guard', lamp, holdWaves: true, busy: () => t > 0, label: () => '守住星燈 ' + Math.ceil(t) + ' 秒', bar: () => lamp.hp / 100, step(B, T, dt) {
        if (t <= 0) return; t -= dt; cd -= dt; if (cd <= 0) { cd = Math.max(1.9, 3.4 - B.region * 0.3); if (B.foes.filter(f => !f.dead).length < 7) B.release_([{ type: B.pick(list), hp: 0.7 }]); } for (const f of B.foes) if (!f.dead && f.spawn <= 0 && hypot(f.x - lamp.x, f.y - lamp.y) < f.r + 40) { lamp.hp -= dt * (3.2 + B.region * 0.8); lamp.flash = 0.05; }
        if (lamp.hp <= 0) { lamp.hp = 0; if (!lamp.out) { lamp.out = true; B.guardian = null; B.emit('lampOut', { x: lamp.x, y: lamp.y }); t = 0; } } if (t <= 0) { B.guardian = null; if (!lamp.out) { B.emit('lampSaved', { x: lamp.x, y: lamp.y }); B.bonus = (B.bonus || 0) + 18; for (const f of B.foes) if (!f.dead) B.harm(f, f.hp + 999, { kind: 'light', crit: true }); } } } };
    },
    dark(b) {
      const spots = [[-440, -210], [440, -210], [-440, 250], [440, 250]].map(([x, y]) => b.near(b.room.cx + x, b.room.cy + y, 28, true)); b.darkness = 1;
      for (const p of spots) b.prop('brazier', p.x, p.y, { hp: 1, words: 1, level: 1, r: 20, h: 60, keep: true, onDown(B, n) { n.lit = true; n.deadT = -9999; B.darkness = Math.max(0, B.darkness - 0.25); B.emit('lit', { x: n.x, y: n.y }); for (const f of B.foes) if (!f.dead && hypot(f.x - n.x, f.y - n.y) < 260) { B.harm(f, 14 + B.region * 8, { kind: 'light' }); B.stun(f, 1); } } });
      b.trialState = { id: 'dark', label: B => '點亮火盆 ' + B.props.filter(p => p.kindId === 'brazier' && p.lit).length + ' / 4' };
    },
    tide(b) {
      const c = { x: b.room.cx, y: b.room.cy + 60, r: 250, tx: 0, ty: 0, t: 0 }; b.safe = c; const next = () => { const p = b.spot(200, 420, 60, c); c.tx = p.x; c.ty = p.y; c.t = 0; }; next();
      b.trialState = { id: 'tide', label: () => '待在光圈裡', step(B, T, dt) { c.t += dt; if (c.t > 5.5) { const d = hypot(c.tx - c.x, c.ty - c.y); if (d < 6) next(); else { const v = Math.min(d, 74 * dt); c.x += (c.tx - c.x) / d * v; c.y += (c.ty - c.y) / d * v; } } const h = B.hero; if (hypot(h.x - c.x, h.y - c.y) > c.r) { T.k = (T.k || 0) + dt; if (T.k > 0.9) { T.k = 0; B.strike(5 + B.region * 2, { x: h.x, y: h.y + 1, zone: true, kind: 'mist', name: '毒霧' }); } } else T.k = 0; } };
    },
    captain(b) {
      const list = species(b.region), p = b.near(b.room.cx, b.room.cy - 160, 26, true); b.waves = [[{ type: b.pick(list) }, { type: b.pick(list) }, { type: b.pick(list) }, { type: b.pick(list) }]]; const cap = b.spawn(b.pick(list), p.x, p.y, { elite: true, set: { captain: true }, hp: 0.9 });
      b.trialState = { id: 'captain', label: () => (cap.dead ? '' : '先打隊長'), step(B, T, dt) { if (cap.dead) { if (!T.done) { T.done = true; B.waves.length = 0; for (const f of B.foes) if (!f.dead) { f.weak = 99; B.stun(f, 1.6); } B.emit('rout', {}); } return; } T.k = (T.k || 0) + dt; if (T.k > 5) { T.k = 0; let any = false; for (const f of B.foes) if (!f.dead && f !== cap && f.spawn <= 0) { f.shield = Math.max(f.shield, Math.round(f.maxHp * 0.25)); any = true; } if (any) B.emit('rally', { t: cap }); } } };
    }
  };
  const BOSS_HP = [1160, 1700, 2520, 3360];

  /**
   * Starts the fight for the run's current encounter.
   * options: { boss: id, kind: 'battle'|'elite', trial, avoid, touch, pools, room }
   */
  /** Today's review: a fight that ends when every word of the deck has been spelled without help. A word that went wrong comes back. */
  function review(b, deck) {
    b.pools = [[], [], [], []]; for (const w of deck) b.pools[Lexicon.levelOf(w.word)].push(w);
    b.trialState = { id: 'review', todo: new Map(deck.map(w => [w.word, w])), total: deck.length, first: new Map(), busy: (B, T) => T.todo.size > 0, label: (B, T) => (T.todo.size ? '剩 ' + T.todo.size + ' 字' : ''),
      said(B, e) { if (!deck.some(w => w.word === e.word)) return; if (!this.first.has(e.word)) this.first.set(e.word, e.clean); if (e.clean) this.todo.delete(e.word); if (!this.todo.size) { B.waves.length = 0; for (const f of B.foes) if (!f.dead) { f.weak = 99; B.stun(f, 9); f.word = ''; f.doomed = 0; } B.after(0.5, () => { for (const f of B.foes) if (!f.dead) B.harm(f, 9999, { kind: 'star' }); }); } },
      step(B) { if (this.todo.size && !B.waves.length && B.foes.filter(f => !f.dead).length < 3) B.waves.push([{ type: B.pick(species(B.region)) }, { type: B.pick(species(B.region)) }]); } };
    b.weigh = w => (b.trialState.todo.has(w.word) ? 1 : 0);
  }
  function create(run, options) {
    const o = options || {}, boss = o.boss || null, room = o.room || (boss ? Rooms.forBoss(boss, run.region) : Rooms.forNode(run)), b = new Battle(run, { ...o, room, boss });
    const p = run.player; if (o.calm) { b.stage = 'calm'; b.over = 'calm'; b.hero.inv = 0; b.path(); return b; } p.shield = Math.max(p.shield || 0, (relic(run, 'shell') ? 18 : 0) + (relic(run, 'lanternwake') ? 12 : 0) + (relic(run, 'moonbrooch') ? 10 : 0) + (run.enemy && run.enemy.omen === 'ward' ? 12 : 0) + star(run, 'ward') * 5);
    if (boss) {
      const casts = run.stats.casts, pace = casts >= 6 && run.stats.castTime ? run.stats.castTime / casts : 1.55, def = lords[boss] || {}, hp = BOSS_HP[b.region] * (def.hpk || 1) * clamp(1.55 / pace, 0.68, 1.35) * b.mode.hp * (run.enemy && run.enemy.isNpcBoss ? 0.92 : 1);
      const f = b.spawn(boss, room.cx, room.cy - 130, { boss: true, spawn: 0, idle: 3, maxHp: Math.round(hp), name: run.enemy && run.enemy.name || def.name }); f.ultNext = 20; b.lord = f;
    } else {
      if (o.review) review(b, o.review); b.trial = o.review ? 'review' : o.trial || 'clear'; if (TRIALS[b.trial]) TRIALS[b.trial](b); if (!b.waves.length && b.trial !== 'guard') b.waves = compose(b, o.kind || 'battle'); if (o.kind === 'elite' && b.trial !== 'captain' && b.trial !== 'clear') { if (!b.waves.length) b.waves.push([]); if (!b.waves[0].some(w => w.elite)) b.waves[0].unshift({ type: b.pick(species(b.region)), elite: true }); }
      if (b.waves.length) b.release_(b.waves.shift());
    }
    b.path(); return b;
  }
  /** Which twist a battle room has; the first room of a run never has one. */
  function trialFor(run) { if (!run.encounter || run.bondQuest && run.bondQuest.active) return 'clear'; const h = Rooms.hash(String(run.seed) + ':trial:' + run.encounter), list = ['nests', 'guard', 'dark', 'tide', 'captain']; return h % 100 < 52 ? list[(h >> 8) % list.length] : 'clear'; }

  return {
    create, trialFor, compose, Battle, CAST, GUESTS, BOSS_HP, DIFFICULTY, clamp, lerp, wrap, TAU,
    defineFoes(table) { foes = table; return table; }, defineLords(table) { lords = table; return table; }, get foes() { return foes; }, get lords() { return lords; }
  };
});
