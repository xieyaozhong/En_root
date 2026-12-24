/* Word Relic — HD scene.
 *
 * Replaces the look of DungeonArenaRenderer with the baked models from DungeonModels: lit rooms and
 * guardian arenas, animated actors, real depth sorting, spells that leave the staff tip, dithered
 * spawns and deaths, and a boss entrance camera. It overrides drawing methods only. World positions,
 * hazard shapes, timing, saves and input are the renderer's own, and every override falls back to the
 * original method when the models are switched off or an atlas cannot be loaded.
 */
(() => {
  'use strict';
  const R = window.DungeonArenaRenderer, M = window.DungeonModels;
  if (!R || !M || !R.kit) return;
  const { PAL, BOSS_SCENES, SPECIES_NAMES, NPC_IDS, EXPLORATION_STATES, schoolColorOf, regionOf, box, stroke, gem, poly, val, clamp } = R.kit;
  const P = R.prototype, W = 960, H = 540, TAU = Math.PI * 2;
  const FONT = '"Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif';
  const classic = {};
  for (const name of ['syncScale', 'draw', 'drawArena', 'drawExploration', 'ambience', 'centerDais', 'chantCircle', 'bossPresence', 'bossBattlefield', 'companion', 'interactable',
    'interactionLabel', 'obstacle', 'mage', 'foe', 'targetRing', 'healthBar', 'combatIntent', 'playerStatus', 'spring', 'bloomBlossom', 'drawDeaths', 'spellEffect', 'effect',
    'projectile', 'lobby', 'dashTrail']) classic[name] = P[name];
  const easeOut = q => 1 - Math.pow(1 - clamp(q, 0, 1), 3);
  const easeInOut = q => { q = clamp(q, 0, 1); return q < 0.5 ? 4 * q * q * q : 1 - Math.pow(-2 * q + 2, 3) / 2; };
  const hash = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

  /* ---------------------------------------------------------------- *
   * Cached light and shadow tiles. Creating a gradient per projectile per
   * frame was the most expensive part of busy rooms on phones.
   * ---------------------------------------------------------------- */
  function canvas(w, h) { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; return cv; }
  function channels(color) {
    const s = String(color || '').trim(); let m = /^#([0-9a-f]{6})/i.exec(s);
    if (m) { const n = parseInt(m[1], 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
    m = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(s); if (m) return m.slice(1).map(x => parseInt(x + x, 16));
    m = /rgba?\(([^)]+)\)/i.exec(s); if (m) return m[1].split(',').slice(0, 3).map(Number);
    return [255, 255, 255];
  }
  const tiles = new Map();
  function tile(key, make) { let t = tiles.get(key); if (!t) { if (tiles.size > 160) tiles.clear(); t = make(); tiles.set(key, t); } return t; }
  const glowTile = color => tile('g' + color, () => {
    const cv = canvas(96, 96), g = cv.getContext('2d'), k = channels(color).join(','), d = g.createRadialGradient(48, 48, 0, 48, 48, 48);
    d.addColorStop(0, `rgba(${k},1)`); d.addColorStop(0.16, `rgba(${k},.7)`); d.addColorStop(0.42, `rgba(${k},.24)`); d.addColorStop(0.72, `rgba(${k},.06)`); d.addColorStop(1, `rgba(${k},0)`);
    g.fillStyle = d; g.fillRect(0, 0, 96, 96); return cv;
  });
  const shadowTile = () => tile('shadow', () => {
    const cv = canvas(128, 64), g = cv.getContext('2d'); g.scale(1, 0.5); const d = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    d.addColorStop(0, 'rgba(4,8,18,.78)'); d.addColorStop(0.5, 'rgba(4,8,18,.5)'); d.addColorStop(1, 'rgba(4,8,18,0)'); g.fillStyle = d; g.fillRect(0, 0, 128, 128); return cv;
  });
  /** Additive light. */
  function glow(c, x, y, r, color, alpha = 0.5, ry = r) {
    if (r <= 0 || alpha <= 0.004) return; const a = c.globalAlpha, o = c.globalCompositeOperation;
    c.globalAlpha = a * Math.min(1, alpha); c.globalCompositeOperation = 'lighter'; c.drawImage(glowTile(color), x - r, y - ry, r * 2, ry * 2); c.globalCompositeOperation = o; c.globalAlpha = a;
  }
  function shadow(c, x, y, w, alpha = 1) { const a = c.globalAlpha; c.globalAlpha = a * alpha; c.drawImage(shadowTile(), x - w + 3, y - w * 0.42 + 3, w * 2.1, w * 0.92); c.globalAlpha = a; }
  function ring(c, x, y, r, color, width, alpha) { if (r <= 0 || width <= 0 || alpha <= 0) return; const a = c.globalAlpha; c.globalAlpha = a * Math.min(1, alpha); c.strokeStyle = color; c.lineWidth = width; c.beginPath(); c.arc(x, y, r, 0, TAU); c.stroke(); c.globalAlpha = a; }
  function pill(c, x, y, w, h, fill, edge) {
    const r = Math.min(h / 2, 9); c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
    c.fillStyle = fill; c.fill(); if (edge) { c.strokeStyle = edge; c.lineWidth = 1; c.stroke(); }
  }
  function label(c, text, x, y, size, color, weight = 700, edge = 'rgba(6,10,20,.9)') {
    c.font = `${weight} ${size}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.lineJoin = 'round'; c.lineWidth = Math.max(2.5, size * 0.24); c.strokeStyle = edge; c.strokeText(text, x, y); c.fillStyle = color; c.fillText(text, x, y);
  }
  const short = (s, n) => { s = String(s || ''); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
  const actorId = e => String(e.npcId || e.sprite || e.enemyId || e.id || '').replace(/^npc-/, '');
  const isBoss = e => e.kind === 'boss' || !!e.boss;
  const reducedMotion = self => !!self.actorContext?.reducedMotion;

  /* ---------------------------------------------------------------- *
   * Room layout: lamps sit where the modeller placed their bowls
   * ---------------------------------------------------------------- */
  const LAMPS = [[404, 42, 0.62], [556, 42, 0.62], [282, 47, 1.1], [679, 47, 1.1], [22, 147, 0.92], [938, 147, 0.92], [22, 363, 0.92], [938, 363, 0.92]];
  const FLAME = { thorn: 0, spore: 2, witch: 1, prism: 3, king: 0, hollow: 2, astral: 2, cometqueen: 2, constellation: 1, merchant: 0, healer: 2, smith: 0, cartographer: 2, ferryman: 3, lantern: 3, echo: 1, sentinel: 2, lumina: 2 };
  const REGION_FLAME = [0, 1, 0, 2], FLAME_LIGHT = ['#ff9a48', '#a27cff', '#ffc890', '#5fe0d0'];
  const DRESSING = {
    tempest: ['totem', 1, [[60, 186], [900, 186], [60, 424], [900, 424]]], meteor: ['crater', 0.8, [[66, 116], [894, 128], [62, 474], [896, 470]]],
    mirrors: ['mirror', 1, [[58, 186], [902, 186], [58, 430], [902, 430]]], eclipse: ['eclipse', 1, [[60, 130], [900, 130], [60, 474], [900, 474]]],
    starlanes: ['starpost', 1, [[58, 126], [902, 126], [58, 300], [902, 300], [58, 474], [902, 474]]], bloom: ['rosebush', 0.9, [[78, 112], [882, 112], [78, 482], [882, 482]]],
    comet: ['comet', 0.9, [[56, 128], [904, 128], [56, 476], [904, 476]]], constellation: ['starpost', 1, [[58, 126], [902, 126], [58, 474], [902, 474]]],
    waves: ['candles', 1.2, [[62, 122], [898, 122], [62, 478], [898, 478]]], spring: ['blossomOpen', 1.1, [[70, 122], [890, 122], [70, 474], [890, 474]]]
  };

  // Lets the stylesheet offer the tall stage only while the scene that can fill it is active.
  if (typeof document !== 'undefined') document.body?.classList?.toggle('hd-scene', M.enabled);

  P.targetDpr = function () {
    if (typeof document !== 'undefined' && document.body?.dataset?.resolution === 'low') return 1;
    const device = clamp(Number(window.devicePixelRatio) || 1, 1, 2);
    // The art is drawn at two pixels per world unit, so a 2x buffer shows it 1:1 on every screen.
    return M.enabled ? 2 : device;
  };
  /** Text drawn on the canvas shrinks with it: in a 390 px wide portrait view 14 px would read as 6 px. */
  P.uiScale = function () {
    const now = this.clock || 0; if (this._ui && Math.abs(now - this._uiAt) < 0.7) return this._ui;
    const w = this.canvas.clientWidth || W, view = this.viewW || W; this._uiAt = now;
    return (this._ui = clamp((view < W ? 0.8 : 2 / 3) * view / Math.max(240, w), 1, 1.75));
  };

  /* ---------------------------------------------------------------- *
   * The window onto the room. A wide stage shows all of it. A tall one (a phone held upright) keeps the
   * full height and pans sideways with the fight, so the hero is half as large again as a shrunken overview.
   * The page decides how tall the stage is; the scene only follows its proportions.
   * ---------------------------------------------------------------- */
  P.viewW = W; P.viewX = 0;
  P.syncScale = function () {
    if (!M.enabled) { this.viewW = W; this.viewX = 0; return classic.syncScale.call(this); }
    const now = this.clock || 0, host = this.canvas.parentElement;
    if (host && !this._watch && typeof ResizeObserver !== 'undefined') { this._watch = new ResizeObserver(() => { this._fit = null; }); this._watch.observe(host); }
    if (host && (!this._fit || Math.abs(now - this._fit.at) > 1)) { const w = host.clientWidth, h = host.clientHeight; this._fit = { at: now, view: w > 0 && h > 0 && w / h < 1.7 ? clamp(Math.round(H * w / h / 2) * 2, 540, W) : W }; }
    const view = this._fit ? this._fit.view : W, dpr = this.dpr = this.targetDpr(), tw = Math.round(view * dpr), th = Math.round(H * dpr);
    if (view !== this.viewW) { this.viewW = view; this._ui = 0; this._camera = null; }
    if (this.canvas.width !== tw || this.canvas.height !== th) { this.canvas.width = tw; this.canvas.height = th; this.ctx.imageSmoothingEnabled = true; }
  };
  /** Keep the hero in sight and share the window with whoever is being fought. */
  P.pan = function (space, arena, dt, snap) {
    const view = this.viewW, half = view / 2; if (view >= W) { this.viewX = 0; return; }
    const p = space && space.player; let aim = W / 2;
    if (p) {
      const x = val(p.x), y = val(p.y), foes = arena ? (arena.enemies || []).filter(e => e.alive !== false && e.active !== false && val(e.hp, 1) > 0) : [];
      const foe = foes.find(isBoss) || foes.find(e => e.id === arena.targetId) || foes.sort((a, b) => Math.hypot(val(a.x) - x, val(a.y) - y) - Math.hypot(val(b.x) - x, val(b.y) - y))[0];
      if (foe) aim = x + clamp((val(foe.x) - x) * 0.5, 110 - half, half - 110);
      else {
        // Between fights, show every door and altar at once when they fit; otherwise stay with the hero.
        const marks = (space.objects || []).map(o => val(o.x)), lo = Math.min(...marks) - 52, hi = Math.max(...marks) + 52; aim = marks.length && hi - lo <= view ? (lo + hi) / 2 : x + clamp((W / 2 - x) * 0.35, 110 - half, half - 110);
      }
      this._camera = snap || this._camera === null || this._camera === undefined ? aim : this._camera + (aim - this._camera) * (1 - Math.exp(-dt * 3.4));
      this._camera = clamp(this._camera, x - half + 90, x + half - 90);
    } else this._camera = aim;
    this.viewX = Math.round((clamp(this._camera, half, W - half) - half) * 2) / 2;
  };
  P.inView = function (x, margin) { return clamp(x, this.viewX + margin, this.viewX + this.viewW - margin); };
  P.classicBackdrop = function (region) { return (this.backdrops[region] ||= this.background(PAL[region], region)); };

  /* ---------------------------------------------------------------- *
   * Frame
   * ---------------------------------------------------------------- */
  P.draw = function (input = null, time = 0) {
    if (!M.enabled) return classic.draw.call(this, input, time);
    const scene = input && Object.prototype.hasOwnProperty.call(input, 'run') ? input : { run: input };
    const run = scene.run || null, paused = !!scene.paused, calm = !!scene.reducedMotion, still = paused || calm;
    let exploration = EXPLORATION_STATES.has(run?.status) ? run?.exploration : null, arena = exploration ? null : run?.arena || null, region = regionOf(run);
    const stamp = val(time), raw = this.lastTime === null ? 0 : clamp((stamp - this.lastTime) / 1000, 0, 0.05), dt = raw; this.lastTime = stamp; this.lastDt = paused ? 0 : dt;
    if (!paused) this.clock += dt; const t = still ? 0 : this.clock;
    this.captureDeaths(run); this.lastScene = scene; M.plan(run);
    const held = this.holdVictory(run, exploration, arena, region, paused ? 0 : dt, calm); if (held) { arena = held.view; exploration = null; region = held.region; }
    const p = PAL[region], roomKey = exploration?.key ?? (arena ? String(arena.key ?? '') + (arena.room?.id ?? '') : 'lobby');
    const entered = roomKey !== this.lastRoom; if (entered) { this.beginWipe(exploration || arena, calm); this.trail = []; this.particles = []; this.hpGhosts.clear(); this.lastPlayer = null; this.lastRoom = roomKey; if (!arena) this.deathScenes = []; }
    if (held) { this.actorFrame++; this.actorSpace = held.arena; this.actorContext = { run, space: arena, paused, reducedMotion: calm, dt: paused ? 0 : dt, focus: false }; } else this.beginActors(run, exploration || arena, scene, dt);
    this.syncScale(); this.heroAt = null; this.pan(exploration || arena, arena, dt, entered);
    const c = this.ctx, dpr = this.dpr || 1, bossId = arena ? this.bossIdentity(arena) : null;
    c.save(); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; c.textBaseline = 'alphabetic'; box(c, 0, 0, this.viewW, H, p.void);
    c.save();
    if (!still && this.shake > 0) c.translate(Math.round(Math.sin(t * 73) * this.shake * 3), Math.round(Math.cos(t * 91) * this.shake * 2));
    const camera = this.entranceCamera(arena, still) || this.victoryCamera(held, still); if (camera) { c.translate(camera.x, camera.y); c.scale(camera.zoom, camera.zoom); } else c.translate(-this.viewX, 0);
    if (M.backdrop(c, bossId ? 'arena-' + bossId : 'region-' + region, W, H) === false) { c.drawImage(this.classicBackdrop(region), 0, 0, W, H); if (bossId) this.bossEnvironment(c, bossId, arena, p, t, still); }
    this.lights(c, bossId, region, p, t, still);
    if (exploration) this.drawExploration(c, exploration, run, scene, p, region, t, dt, still);
    else if (arena) this.drawArena(c, arena, run, scene, p, region, t, dt, still);
    else this.lobby(c, p, region, t);
    this.drawDeaths(c, p, region, run, dt, paused, still);
    if (!bossId) M.foreground(c, region);
    this.localEffects(c, p, dt, paused, still);
    for (const [key, actor] of this.actorTracks) if (actor.frame !== this.actorFrame) this.actorTracks.delete(key);
    c.restore();
    if (arena) this.entranceCard(c, arena, still);
    this.drawWipe(c, raw, p);
    c.restore(); this.dressStage(bossId ? 'arena-' + bossId : 'region-' + region, !!entrance(arena) && !still);
    if (!paused) { this.shake = Math.max(0, this.shake - dt * 3.6); this.flash = Math.max(0, this.flash - dt * 2.5); }
  };

  /* The engine moves on to the reward room the instant the last foe drops. Keep showing the
     battlefield until the fall has played; walking away skips it. Purely visual. */
  P.holdVictory = function (run, exploration, arena, region, dt, calm) {
    if (run?.status === 'combat' && arena) { this.lastFight = { run, arena, region }; this.held = null; return null; }
    const last = this.lastFight; this.lastFight = null;
    if (last && last.run === run && exploration && !calm) {
      const boss = !!this.bossIdentity(last.arena); this.held = { ...last, boss, t: 0, total: boss ? 2.3 : 0.85, x: val(exploration.player?.x), y: val(exploration.player?.y), effects: (last.arena.effects || []).filter(e => e.kind !== 'death').map(e => ({ ...e })) };
    }
    const h = this.held; if (!h) return null;
    h.t += dt; if (exploration && Math.hypot(val(exploration.player?.x) - h.x, val(exploration.player?.y) - h.y) > 34) h.total = Math.min(h.total, h.t);
    if (h.run !== run || !exploration || h.t >= h.total) { this.held = null; return null; }
    for (const e of h.effects) e.life = val(e.life) - dt;
    h.view = { ...h.arena, effects: h.effects.filter(e => e.life > 0), hazards: [], projectiles: [], targetId: null, focusActive: false, introRemaining: 0 }; return h;
  };
  P.victoryCamera = function (held, still) {
    if (!held?.boss || still) return null; const fallen = this.deathScenes.find(e => e.boss); if (!fallen) return null;
    const zoom = 1 + 0.28 * easeOut(held.t / 0.5) * (1 - easeInOut((held.t - held.total + 0.55) / 0.55)); if (zoom < 1.002) return null;
    return this.lookAt(val(fallen.x), val(fallen.y) - 50, zoom, (zoom - 1) / 0.28);
  };
  /** A zoomed view centred on a point, easing from wherever the window currently is. */
  P.lookAt = function (x, y, zoom, amount) {
    const half = this.viewW / 2, k = clamp(amount * 1.4, 0, 1), cx = clamp(this.viewX + half + (x - this.viewX - half) * k, half / zoom, W - half / zoom), cy = clamp(H / 2 + (y - H / 2) * k, H / 2 / zoom, H - H / 2 / zoom);
    return { zoom, x: half - cx * zoom, y: H / 2 - cy * zoom };
  };
  /* Changing rooms opens the next one like a gate around the hero, over the last frame of the old room. */
  P.beginWipe = function (space, calm) {
    if (this.lastRoom === null || !this.canvas.width) return; const old = this._old ||= canvas(W, H), g = old.getContext('2d'); g.globalCompositeOperation = 'copy'; g.drawImage(this.canvas, 0, 0, W, H); this._oldView = this.viewW; this._fit = null;
    this.wipe = { t: 0, total: calm ? 0.16 : 0.52, calm, x: val(space?.player?.x, 480), y: val(space?.player?.y, 300) - 30 };
  };
  P.drawWipe = function (c, dt, p) {
    const w = this.wipe, view = this.viewW, x = w ? w.x - this.viewX : 0; if (!w) return;
    // The old room keeps its own proportions even when the stage has just changed shape.
    const wide = this._oldView || W, old = () => { if (wide < view) box(c, 0, 0, view, H, p.void); c.drawImage(this._old, (view - wide) / 2, 0, wide, H); }; w.t += dt; const q = clamp(w.t / w.total, 0, 1); if (q >= 1) { this.wipe = null; return; }
    c.save(); if (w.calm) { c.globalAlpha = 1 - q; old(); c.restore(); return; }
    const r = easeInOut(q) * 1120; c.beginPath(); c.rect(0, 0, view, H); c.arc(x, w.y, Math.max(0.1, r), 0, TAU, true); c.clip('evenodd'); old(); c.globalAlpha = 0.55 * Math.min(1, q * 3); box(c, 0, 0, view, H, '#060a14'); c.restore();
    ring(c, x, w.y, r + 3, '#ffffff', 5 * (1 - q) + 1, 0.9 * (1 - q * 0.6)); ring(c, x, w.y, r + 12, p.glow, 14 * (1 - q) + 2, 0.5 * (1 - q * 0.6));
  };

  /** Page elements that belong to the scene: letterbox light, entrance curtain, the word above the hero. */
  P.dressStage = function (key, cinematic) {
    const host = this.canvas.parentElement; if (!host) return;
    if (this._mood !== key) { this._mood = key; const preview = M.data.rooms[key]; if (preview) host.style.setProperty('--room-ambient', `url("${preview}")`); }
    if (this._cinematic !== cinematic) { this._cinematic = cinematic; if (cinematic) host.dataset.cinematic = '1'; else delete host.dataset.cinematic; }
    // The fallen guardian keeps the full stage until the scene really moves on.
    const holding = !!this.held; if (this._holding !== holding) { this._holding = holding; if (holding) host.dataset.holding = '1'; else delete host.dataset.holding; }
    if (!this.heroAt) return;
    const word = this._word ||= host.querySelector('#chantQte'), note = this._note ||= host.querySelector('#castFeedback'), open = !!word && !word.hidden;
    if (open) this.anchor(word, 0, ''); if (note && !note.hidden) this.anchor(note, open ? word._follow.tall + 6 : 0, note.textContent);
  };
  /** Pins a small panel just above the hero. Its size is read a few times a second at most, so following never forces layout every frame. */
  P.anchor = function (el, lift, key) {
    const now = performance.now(), m = el._follow ||= { at: -1e9, key: null };
    if (now - m.at > 600 || m.key !== key) { el.classList.add('follows-hero'); Object.assign(m, { at: now, key, x: this.canvas.offsetLeft, y: this.canvas.offsetTop, w: this.canvas.clientWidth, h: this.canvas.clientHeight, half: el.offsetWidth / 2, tall: el.offsetHeight }); }
    const view = this.viewW, s = Math.min(m.w / view, m.h / H), ox = m.x + (m.w - view * s) / 2, oy = m.y + (m.h - H * s) / 2, x = clamp(ox + (this.heroAt.x - this.viewX) * s, ox + m.half + 4, ox + view * s - m.half - 4), y = Math.max(oy + m.tall + 10, oy + (this.heroAt.y - 104) * s - lift);
    el.style.setProperty('--qte-x', x.toFixed(1) + 'px'); el.style.setProperty('--qte-y', y.toFixed(1) + 'px');
  };

  P.lights = function (c, bossId, region, p, t, still) {
    const kind = bossId ? FLAME[bossId] : REGION_FLAME[region], color = FLAME_LIGHT[kind], low = document.body?.dataset?.quality === 'low';
    LAMPS.forEach(([x, y, s], i) => {
      const flick = still ? 1 : 0.9 + 0.1 * Math.sin(t * 9.1 + i * 2.3) + 0.05 * Math.sin(t * 23.7 + i), frame = still ? 0 : Math.floor(t * 11 + i * 2.7) % 8;
      glow(c, x, y - 9 * s, (i < 2 ? 34 : 50) * flick, color, 0.42); if (!low && i > 1) glow(c, x + (x < 100 ? 34 : x > 860 ? -34 : 0), y + (y < 60 ? 40 : 24), 100 * flick, color, 0.17, 74 * flick);
      M.prop(c, 'flame' + kind + frame, x, y, { scale: s });
      if (!still) for (let k = 0; k < 2; k++) { const e = (t * (0.7 + k * 0.23) + i * 0.37 + k * 0.5) % 1; c.globalAlpha = (1 - e) * 0.75; box(c, x + Math.sin(t * 5 + i + k * 3) * (3 + k * 3), y - 22 * s - e * 30, 1.5, 1.5, k ? '#ffe3a8' : color); c.globalAlpha = 1; }
    });
    // The sealed gate breathes light into the room and lifts a few motes.
    const beat = still ? 1 : 0.86 + 0.14 * Math.sin(t * 2.2), gate = bossId ? BOSS_SCENES[bossId].color : p.glow;
    glow(c, 480, 40, 74 * beat, gate, 0.24); if (!low) glow(c, 480, 104, 150, gate, 0.1 * beat, 86);
    if (!still) for (let i = 0; i < 6; i++) { const q = (t * 0.42 + i / 6) % 1; c.globalAlpha = Math.sin(q * Math.PI) * 0.8; gem(c, 480 + (i - 2.5) * 10 + Math.sin(t * 2.1 + i * 1.7) * 5, 62 - q * 40, i % 2 ? 1.8 : 2.6, i % 2 ? gate : '#ffffff'); c.globalAlpha = 1; }
  };
  P.ambience = function (c, p, region, t, still) { return M.enabled ? this.lights(c, null, region, p, t, still) : classic.ambience.apply(this, arguments); };

  P.centerDais = function (c, run, p, t, still, chanting = false) {
    if (!M.enabled) return classic.centerDais.apply(this, arguments);
    const color = schoolColorOf(run, p.glow), spin = still ? 0 : t * (chanting ? 0.5 : 0.1), pulse = still ? 1 : 0.85 + 0.15 * Math.sin(t * 2.1), k = chanting ? 1 : 0.42;
    if (chanting) glow(c, 480, 289, 140, color, 0.16 * pulse); c.save(); c.strokeStyle = color; c.lineWidth = 1.5; c.setLineDash([16, 12]); c.lineDashOffset = -spin * 112; c.globalAlpha = 0.5 * k * pulse; c.beginPath(); c.arc(480, 289, 108.5, 0, TAU); c.stroke(); c.setLineDash([]);
    for (let i = 0; i < 8; i++) { const a = i * TAU / 8 - spin * 0.6; c.globalAlpha = 0.75 * k * pulse; gem(c, 480 + Math.cos(a) * 108.5, 289 + Math.sin(a) * 108.5, i % 2 ? 2.4 : 3.8, color); }
    c.restore();
  };
  P.chantCircle = function (c, player, run, p, t, still) {
    if (!M.enabled) return classic.chantCircle.apply(this, arguments);
    const x = val(player.x), y = val(player.y), color = schoolColorOf(run, p.light), spin = still ? 0 : t * 1.3, pulse = still ? 1 : 0.94 + 0.06 * Math.sin(t * 7), r = 39 * pulse;
    c.save(); glow(c, x, y, 64 * pulse, color, 0.4);
    c.strokeStyle = color; c.lineWidth = 2; c.globalAlpha = 0.95; c.setLineDash([13, 5]); c.lineDashOffset = -spin * r; c.beginPath(); c.arc(x, y, r, 0, TAU); c.stroke(); c.setLineDash([]);
    c.lineWidth = 1; c.globalAlpha = 0.6; c.beginPath(); c.arc(x, y, r - 7, 0, TAU); c.stroke(); c.strokeStyle = '#fff6df';
    for (let k = 0; k < 2; k++) { c.beginPath(); for (let i = 0; i < 3; i++) { const a = -spin + k * Math.PI / 3 + i * TAU / 3; c[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * (r - 7), y + Math.sin(a) * (r - 7)); } c.closePath(); c.stroke(); }
    for (let i = 0; i < 6; i++) { const a = spin + i * TAU / 6; c.globalAlpha = 1; gem(c, x + Math.cos(a) * r, y + Math.sin(a) * r, i % 2 ? 2.4 : 3.6, i % 2 ? color : '#fff8e2'); }
    if (!still) for (let i = 0; i < 7; i++) { const u = (t * 1.2 + i / 7) % 1, a = i * 2.4 + spin; c.globalAlpha = Math.sin(u * Math.PI) * 0.9; box(c, x + Math.cos(a) * 30, y + Math.sin(a) * 14 - u * 56, 1.5, 3, i % 2 ? '#ffffff' : color); }
    c.restore();
  };

  /* ---------------------------------------------------------------- *
   * Boss entrance: hold on the guardian, then pull back to the room
   * ---------------------------------------------------------------- */
  function entrance(arena) {
    const left = val(arena?.introRemaining); if (left <= 0) return null;
    const boss = (arena.enemies || []).find(isBoss); if (!boss) return null;
    const total = Math.max(0.1, val(arena.introDuration, 2.2)); return { boss, q: clamp(1 - left / total, 0, 1), left, total };
  }
  P.entranceCamera = function (arena, still) {
    const e = entrance(arena); if (!e || still) return null;
    const hold = easeOut(e.q / 0.12) * (1 - easeInOut((e.q - 0.56) / 0.4)), zoom = 1 + 0.5 * hold; if (zoom < 1.002) return null;
    return this.lookAt(val(e.boss.x), val(e.boss.y) - 48, zoom, hold);
  };
  P.entranceCard = function (c, arena, still) {
    const e = entrance(arena); if (!e) return;
    const id = this.bossIdentity(arena, e.boss), profile = BOSS_SCENES[id] || BOSS_SCENES.astral, ui = this.uiScale();
    const show = still ? 1 : easeOut((e.q - 0.1) / 0.16) * (1 - easeInOut((e.q - 0.84) / 0.16)), bars = still ? 0 : easeOut(e.q / 0.1) * (1 - easeInOut((e.q - 0.62) / 0.3));
    if (bars > 0) { box(c, 0, 0, this.viewW, 46 * bars, '#070a14'); box(c, 0, H - 46 * bars, this.viewW, 47, '#070a14'); }
    if (show <= 0.01) return;
    const mid = this.viewW / 2, y = H - 96, name = short(e.boss.name || arena.room?.name || '封印之主', 22);
    c.save(); c.globalAlpha = show; const w = Math.min(520, this.viewW - 16) * (0.7 + 0.3 * show), g = c.createLinearGradient(mid - w / 2, 0, mid + w / 2, 0);
    g.addColorStop(0, 'rgba(8,12,24,0)'); g.addColorStop(0.2, 'rgba(8,12,24,.86)'); g.addColorStop(0.8, 'rgba(8,12,24,.86)'); g.addColorStop(1, 'rgba(8,12,24,0)'); c.fillStyle = g; c.fillRect(mid - w / 2, y - 40 * ui, w, 66 * ui);
    box(c, mid - w * 0.34, y - 40 * ui, w * 0.68, 1.5, profile.color); box(c, mid - w * 0.34, y + 24.5 * ui, w * 0.68, 1.5, profile.color); gem(c, mid, y - 39 * ui, 5, profile.color);
    label(c, (NPC_IDS.has(id) ? '旅人試煉 · ' : '封印守護者 · ') + (arena.room?.name || profile.title), mid, y - 21 * ui, 12.5 * ui, profile.color, 600);
    label(c, name, mid, y + 9 * ui, 25 * ui, '#fff1d6', 800); c.restore();
  };

  /* ---------------------------------------------------------------- *
   * Depth: everything sorts by its feet. Whoever hides the hero gets a
   * see-through silhouette drawn on top, so the player is never lost.
   * ---------------------------------------------------------------- */
  function covers(self, layer, player, region, bossId) {
    const x = val(player.x), y = val(player.y), o = layer.object; let x0, x1, y0, y1;
    if (layer.kind === 'obstacle') { const s = propFor(o, bossId); x0 = val(o.x); x1 = x0 + val(o.w); y1 = val(o.y) + val(o.h); y0 = y1 - (s.tall || 40) - val(o.h) * 0.6; }
    else if (layer.kind === 'dressing') return false;
    else { const top = M.top(actorId(o), isBoss(o)) || 60, half = Math.max(16, val(o.r, 16) * 1.05); x0 = val(o.x) - half; x1 = val(o.x) + half; y1 = val(o.y); y0 = y1 - top * 0.92; }
    const w = Math.min(x + 13, x1) - Math.max(x - 13, x0), h = Math.min(y, y1) - Math.max(y - 74, y0); return w > 0 && h > 0 && w * h > 26 * 74 * 0.16;
  }
  P.actorsInDepth = function (c, layers, player, run, p, t, still, region, bossId, near) {
    layers.sort((a, b) => a.y - b.y); let hidden = false, seen = false;
    for (const layer of layers) {
      const o = layer.object;
      if (layer.kind === 'player') { seen = true; this.mage(c, o, p, t, still, run); continue; }
      if (layer.kind === 'obstacle') this.obstacle(c, o, p, region, bossId);
      else if (layer.kind === 'dressing') M.prop(c, o.name, o.x, o.y, { region, scale: o.scale, mirror: o.x > 480 });
      else if (layer.kind === 'companion') this.companion(c, o, p, t, still);
      else if (layer.kind === 'interactable') this.interactable(c, o, p, t, still, near === String(o.id));
      else this.foe(c, o, p, t, still, region);
      if (seen && !hidden && player) hidden = covers(this, layer, player, region, bossId);
    }
    if (hidden) { const pose = this.playerPose(player, run, still); c.save(); c.globalAlpha *= 0.62; c.translate(Math.round(val(player.x) * 2) / 2, Math.round(val(player.y) * 2) / 2); M.drawSnapshot(c, M.snapshot(pose), { outline: '#a6f0d8', outlineAlpha: 1 }); c.restore(); }
  };
  function dressing(roomId, layers) { const d = DRESSING[roomId]; if (d) for (const [x, y] of d[2]) layers.push({ kind: 'dressing', object: { name: d[0], scale: d[1], x, y }, y }); }

  P.drawArena = function (c, a, run, scene, p, region, t, dt, still) {
    if (!M.enabled) return classic.drawArena.apply(this, arguments);
    const player = a.player || { x: 260, y: 320, r: 12 }, enemies = Array.isArray(a.enemies) ? a.enemies : [], living = enemies.filter(e => e.alive !== false && val(e.hp, 1) > 0), active = living.filter(e => e.active !== false);
    const obstacles = Array.isArray(a.obstacles) ? a.obstacles : [], alive = val(run?.player?.hp, 1) > 0, bossId = this.bossIdentity(a), boss = active.find(isBoss);
    const chanting = alive && run?.status === 'combat' && (!!scene.focus || !!a.focusActive);
    this.centerDais(c, run, p, t, still, chanting); this.bossBattlefield(c, a, t, still);
    if (boss) { this.bossPresence(c, boss, a, p, t, still); this.entranceSeal(c, a, still); }
    if (a.room?.spring) this.spring(c, a.room.spring, player, t, still);
    for (const blossom of a.room?.blossoms || []) this.bloomBlossom(c, blossom, still ? 0 : t);
    (a.hazards || []).forEach(h => this.hazard(c, h, p, t, still));
    (a.effects || []).filter(e => /dash|spawn/.test(e.kind)).forEach(e => this.effect(c, e, p, t, still));
    this.dashTrail(c, player, run, scene, p, t, dt);
    if (chanting) this.chantCircle(c, player, run, p, t, still);
    const targetId = String(a.targetId), target = active.find(e => String(e.id) === targetId); if (target) this.targetRing(c, target, p, t, still);
    const layers = obstacles.map(o => ({ kind: 'obstacle', object: o, y: val(o.y) + val(o.h, 38) })); dressing(a.room?.id, layers);
    living.forEach(e => layers.push({ kind: 'enemy', object: e, y: val(e.y) })); (a.companions || []).forEach(e => layers.push({ kind: 'companion', object: e, y: val(e.y) }));
    if (alive) layers.push({ kind: 'player', object: player, y: val(player.y) + 0.5 });
    this.targetKey = target ? targetId : null; this.actorsInDepth(c, layers, alive ? player : null, run, p, t, still, region, bossId); this.targetKey = null;
    (a.projectiles || []).forEach(b => this.projectile(c, b, p, t, still));
    (a.effects || []).filter(e => !/dash|spawn|death/.test(e.kind) && !(e.kind === 'boss-intro' && Number.isFinite(a.introRemaining))).forEach(e => this.effect(c, e, p, t, still));
    if (!(val(a.introRemaining) > 0)) active.forEach(e => { this.healthBar(c, e, p, String(e.id) === targetId, run); this.combatIntent(c, e, a, p, still, String(e.id) === targetId); });
    this.edgeMarkers(c, active, t, still); if (alive) this.playerStatus(c, player, run, p, t, still);
    const aim = scene.aim;
    if (aim && Number.isFinite(aim.x) && Number.isFinite(aim.y) && aim.x > 24 && aim.x < 936 && aim.y > 55 && aim.y < 504) { c.save(); c.globalAlpha = 0.7; for (const [x, y] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) stroke(c, aim.x + x * 4, aim.y + y * 4, aim.x + x * 9, aim.y + y * 9, '#fff3d0', 1.5); c.restore(); }
    window.DungeonHighDefinition?.highlight?.(c, run, a, t, still);
  };

  P.drawExploration = function (c, a, run, scene, p, region, t, dt, still) {
    if (!M.enabled) return classic.drawExploration.apply(this, arguments);
    const player = a.player || { x: 480, y: 420, r: 12 }, objects = Array.isArray(a.objects) ? a.objects : [], obstacles = Array.isArray(a.obstacles) ? a.obstacles : [], near = String(a.dialogId || a.nearbyId || '');
    this.centerDais(c, run, p, t, still, false);
    if (run.status === 'event') { const color = objects.find(o => o.kind === 'event')?.color || '#c7b9e9'; glow(c, 480, 250, 330, color, 0.16, 190); if (!still) for (let i = 0; i < 16; i++) { const q = (t * 0.12 + hash(i)) % 1; c.globalAlpha = Math.sin(q * Math.PI) * 0.7; box(c, 90 + hash(i * 3) * 780 + Math.sin(t + i) * 8, 460 - q * 330, 2, 2, color); c.globalAlpha = 1; } }
    for (const o of objects) {
      const x = val(o.x), y = val(o.y), r = Math.max(1, val(o.interactionRadius, 85)), color = o.color || p.glow, on = near === String(o.id); glow(c, x, y - 6, on ? 96 : 62, color, on ? 0.32 : 0.14, on ? 66 : 42);
      // The dashed circle is the exact interaction radius, shown once you step inside it.
      if (on) { c.save(); c.globalAlpha = 0.55; c.strokeStyle = color; c.lineWidth = 1.5; c.setLineDash([7, 7]); c.lineDashOffset = still ? 0 : -t * 14; c.beginPath(); c.arc(x, y, r, 0, TAU); c.stroke(); c.restore(); }
    }
    this.dashTrail(c, player, run, scene, p, t, dt);
    const layers = obstacles.map(o => ({ kind: 'obstacle', object: o, y: val(o.y) + val(o.h, 38) }));
    (a.companions || []).forEach(o => layers.push({ kind: 'companion', object: o, y: val(o.y) })); objects.forEach(o => layers.push({ kind: 'interactable', object: o, y: val(o.y) + (o.kind === 'npc' || o.kind === 'merchant' ? 0 : 8) })); layers.push({ kind: 'player', object: player, y: val(player.y) + 0.5 });
    this.actorsInDepth(c, layers, player, run, p, t, still, region, null, near);
    objects.forEach(o => this.interactionLabel(c, o, p, near === String(o.id), String(o.id) === String(a.dialogId))); this.playerStatus(c, player, run, p, t, still);
  };

  P.lobby = function (c, p, region, t) {
    if (!M.enabled) return classic.lobby.apply(this, arguments);
    this.centerDais(c, null, p, t, false, false); const run = { player: { hp: 100, maxHp: 100 } }, bob = Math.sin(t * 1.7) * 3;
    M.prop(c, 'column', 262, 200, { region }); M.prop(c, 'column', 698, 360, { region }); glow(c, 566, 322, 62, '#ffd27a', 0.3 + 0.06 * Math.sin(t * 2.6)); M.prop(c, 'chest', 566, 322, { region, scale: 1.1 });
    if (!this.lobbyHero) this.lobbyHero = { x: 412, y: 338, r: 12, facingX: 0.75, facingY: 0.66, dashTime: 0 }; this.mage(c, this.lobbyHero, p, t, false, run);
    for (let i = 0; i < 5; i++) { const q = (t * 0.5 + i / 5) % 1; c.globalAlpha = Math.sin(q * Math.PI) * 0.9; gem(c, 548 + i * 9, 300 - q * 34, 2.2, '#fff0b8'); c.globalAlpha = 1; }
    // A small will-o'-wisp drifts from the hero to the gate and shows the way in.
    const q = (t * 0.16) % 1, u = easeInOut(q), wx = (1 - u) * (1 - u) * 372 + 2 * u * (1 - u) * 430 + u * u * 480, wy = (1 - u) * (1 - u) * 284 + 2 * u * (1 - u) * 190 + u * u * 74, fade = Math.sin(q * Math.PI);
    glow(c, wx, wy + bob, 30, p.light, 0.75 * fade); c.globalAlpha = fade; gem(c, wx, wy + bob, 4.5, '#ffffff'); c.globalAlpha = 1;
  };

  /* ---------------------------------------------------------------- *
   * Scenery
   * ---------------------------------------------------------------- */
  const COVER_WIDTH = { thorn: 38, spore: 44, witch: 44, prism: 34, king: 48, hollow: 40, astral: 32, constellation: 36, merchant: 52, healer: 44, smith: 50, ferryman: 80, lantern: 30, sentinel: 32 };
  function propFor(o, bossId) {
    const w = val(o.w, 40);
    if (o.type === 'wall') return { name: 'wall', scale: w / 355, tall: 34 };
    if (bossId && COVER_WIDTH[bossId] && (/^boss-cover|^mirror/.test(String(o.id)))) return { name: bossId, set: 'props-covers', scale: w / COVER_WIDTH[bossId], tall: 58 };
    if (o.type === 'prism') return { name: 'prism', scale: w / 32, tall: 46 };
    return w >= 52 ? { name: 'pillar', scale: w / 62, tall: 78 } : { name: 'column', scale: w / 42, tall: 60 };
  }
  P.obstacle = function (c, o, p, region, bossId = null) {
    if (!M.enabled) return classic.obstacle.apply(this, arguments);
    const s = propFor(o, bossId), x = val(o.x) + val(o.w, 40) / 2, y = val(o.y) + val(o.h, 40) / 2;
    const a = c.globalAlpha; c.globalAlpha = a * 0.5; c.fillStyle = '#050915'; const bx = val(o.x), by = val(o.y), bw = val(o.w), bh = val(o.h); poly(c, [[bx + 4, by + bh * 0.4], [bx + bw, by + bh * 0.2], [bx + bw + 24, by + bh * 0.7], [bx + bw + 24, by + bh + 12], [bx + 20, by + bh + 12], [bx, by + bh]], '#050915'); c.globalAlpha = a;
    const drawn = M.prop(c, s.name, x, y, { region, set: s.set, scale: Math.abs(s.scale - 1) < 0.06 ? 1 : s.scale }); if (drawn === false) classic.obstacle.apply(this, arguments);
  };
  P.spring = function (c, s, player, t, still) {
    if (!M.enabled) return classic.spring.apply(this, arguments);
    const x = val(s.x), y = val(s.y), r = Math.max(1, val(s.r, 48)), inside = Math.hypot(val(player.x) - x, val(player.y) - y) <= r;
    if (!M.prop(c, 'spring', x, y, { scale: r / 50 })) return classic.spring.apply(this, arguments);
    glow(c, x, y, r * 1.5, '#7ff0cf', inside ? 0.5 : 0.24); if (!still) for (let i = 0; i < 3; i++) { const q = (t * 0.45 + i / 3) % 1; ring(c, x, y, 8 + q * (r - 12), '#d6fff2', 1.5, (1 - q) * 0.6); }
    for (let i = 0; i < 7 && !still; i++) { const q = (t * 0.6 + i / 7) % 1; c.globalAlpha = Math.sin(q * Math.PI) * 0.9; box(c, x + Math.cos(i * 2.4) * r * 0.6, y + Math.sin(i * 2.4) * r * 0.5 - q * 34, 2, 2, '#e4fff6'); c.globalAlpha = 1; }
    label(c, '回復靈泉', x, y + r + 17, 12 * this.uiScale(), '#c8ffe9');
  };
  P.bloomBlossom = function (c, b, t) {
    if (!M.enabled) return classic.bloomBlossom.apply(this, arguments);
    const x = val(b.x), y = val(b.y), r = Math.max(1, val(b.r, 28)), ready = b.ready === true; ring(c, x, y, r, ready ? '#c8f7dc' : '#a6b4bd', 1.5, ready ? 0.8 : 0.25);
    if (ready) glow(c, x, y - 8, 46, '#ffd9ee', 0.42 + 0.1 * Math.sin(t * 3)); if (!M.prop(c, ready ? 'blossomOpen' : 'blossomShut', x, y + 3, {})) return classic.bloomBlossom.apply(this, arguments); if (ready) label(c, '+ 回復', x, y + r + 15, 11 * this.uiScale(), '#d3f7df');
  };
  P.bossBattlefield = function (c, a, t, still) {
    if (!M.enabled) return classic.bossBattlefield.apply(this, arguments);
    const s = a.bossIdentity; if (!s) return; const time = still ? 0 : t;
    if (s.id === 'hollow' || s.id === 'echo') for (let i = 0; i < 3; i++) { const q = (time * 0.32 + i / 3) % 1; ring(c, 480, 289, 100 + q * 190, s.id === 'echo' ? '#d9b8ff' : '#d8d2f2', 2, (1 - q) * 0.16); }
    const route = s.trace || []; if ((s.id === 'constellation' || s.id === 'echo') && route.length > 1) { c.save(); c.globalAlpha = 0.28; c.strokeStyle = s.id === 'echo' ? '#d9b0ff' : '#ffc0de'; c.lineWidth = 1.5; c.setLineDash([3, 7]); c.beginPath(); route.forEach((q, i) => c[i ? 'lineTo' : 'moveTo'](q.x, q.y)); c.stroke(); c.restore(); }
    for (const v of s.vines || []) { const grow = clamp(1 - val(v.grow) / 1.5, 0, 1), k = val(v.r, 31) / 31 * (0.3 + 0.7 * easeOut(grow)); glow(c, val(v.x), val(v.y), 46 * k, '#8fdc6a', 0.2); ring(c, val(v.x), val(v.y), val(v.r, 31), '#9be07c', 1.5, 0.35 + 0.25 * grow); c.save(); c.globalAlpha = 0.45 + 0.55 * grow; M.prop(c, 'bramble', val(v.x), val(v.y), { scale: k }); c.restore(); }
    if (s.id === 'prism') for (const m of s.mirrors || []) {
      const exit = s.warp && Math.abs(s.warp.target.x - m.x) < 4 && Math.abs(s.warp.target.y - m.y) < 4; glow(c, m.x, m.y - 26, exit ? 78 : 46, exit ? '#fff0a8' : '#a5e6ff', exit ? 0.6 + 0.2 * Math.sin(time * 12) : 0.3); shadow(c, m.x, m.y + 10, 24, 0.7); M.prop(c, 'prismgate', m.x, m.y + 12, { outline: exit ? '#fff1ac' : null }); if (exit) { ring(c, m.x, m.y, 43, '#fff1ac', 3, 0.7 + 0.25 * Math.sin(time * 15)); }
    }
    if (s.warp) { c.save(); c.globalAlpha = 0.5; stroke(c, s.warp.from.x, s.warp.from.y, s.warp.target.x, s.warp.target.y, '#e4f7ff', 2); c.restore(); glow(c, s.warp.from.x, s.warp.from.y - 20, 40, '#b9e9ff', 0.5); }
    const boss = (a.enemies || []).find(isBoss), shape = boss && this.actorTracks.get('enemy:' + String(boss.id || actorId(boss)))?.pose, tone = { prism: '#a9e8ff', mirror: '#c9a4ff', echo: '#dba6ff', memory: '#ffb6dc' };
    for (const d of s.decoys || []) {
      // Decoys borrow the guardian's own silhouette, tinted, so the trick reads as a trick.
      const fade = clamp(val(d.life) / 2.4, 0, 1), color = tone[d.kind] || '#d2afe5'; c.save(); c.translate(Math.round(val(d.x)), Math.round(val(d.y))); glow(c, 0, -20, 46, color, 0.3 * fade); c.globalAlpha = 0.6 * fade;
      if (!M.drawSnapshot(c, M.snapshot(shape), { tint: color, tintAlpha: 0.62, dissolve: 0.25 + 0.35 * (1 - fade) })) gem(c, 0, -20, 18, color); c.restore();
    }
    for (const o of s.coins || []) if (!o.used) { const x = val(o.x), y = val(o.y), lift = still ? 0 : Math.sin(time * 3 + x) * 3; ring(c, x, y, 23, '#ffe9a0', 1.5, 0.75); glow(c, x, y - 10, 42, '#ffd96a', 0.45); shadow(c, x, y + 3, 12, 0.7); M.prop(c, 'coin', x, y + lift, { scale: 1 }); }
    for (const f of s.flowers || []) if (!f.used) { const lantern = String(f.id).startsWith('lantern'), x = val(f.x), y = val(f.y); ring(c, x, y, 30, lantern ? '#b7ffee' : '#d4f4c1', 1.5, 0.75); glow(c, x, y - 8, 54, lantern ? '#a8fff0' : '#d8ffb8', 0.4 + 0.1 * Math.sin(time * 3)); M.prop(c, lantern ? 'soulLantern' : 'healflower', x, y + (lantern ? (still ? 0 : Math.sin(time * 2.4) * 3) : 0), {}); }
  };
  P.bossPresence = function (c, boss, a, p, t, still) {
    if (!M.enabled) return classic.bossPresence.apply(this, arguments);
    const id = this.bossIdentity(a, boss), color = BOSS_SCENES[id]?.color || p.hot, x = val(boss.x), y = val(boss.y), angry = val(boss.phase, 1) > 1, beat = still ? 1 : 0.88 + 0.12 * Math.sin(t * (angry ? 5 : 2.2));
    glow(c, x, y - 34, (angry ? 128 : 96) * beat, angry ? '#ff8f78' : color, angry ? 0.34 : 0.22); glow(c, x, y, 78, color, 0.18, 34);
    if (!still) for (let i = 0; i < (angry ? 9 : 5); i++) { const q = (t * (angry ? 0.7 : 0.4) + i * 0.21) % 1; c.globalAlpha = Math.sin(q * Math.PI) * 0.8; gem(c, x + Math.cos(i * 2.4 + t * 0.4) * 46, y + 4 - q * 104, angry ? 2.8 : 2.2, i % 2 ? color : '#fff4de'); c.globalAlpha = 1; }
    const cue = (a.effects || []).find(e => (e.kind === 'boss-intro' || e.kind === 'phase') && e.life > 0);
    if (cue) { const key = String(a.key) + ':' + String(cue.id); if (this.lastPhaseKey !== key) { this.lastPhaseKey = key; if (!still) this.shake = cue.kind === 'phase' ? 1.5 : 0.7; } }
  };
  P.entranceSeal = function (c, a, still) {
    const e = entrance(a); if (!e) return; const id = this.bossIdentity(a, e.boss), color = BOSS_SCENES[id]?.color || '#ffd9a8', x = val(e.boss.x), y = val(e.boss.y), q = still ? 0.6 : e.q, fade = Math.min(1, e.left * 3);
    c.save(); c.globalAlpha = fade; glow(c, x, y, 130, color, 0.4, 80); for (let k = 0; k < 3; k++) { const w = clamp(q * 1.8 - k * 0.22, 0, 1); ring(c, x, y, 24 + w * (54 + k * 22), color, 2.5 - k * 0.6, (1 - w * 0.4) * 0.85); }
    for (let i = 0; i < 10; i++) { const s = i * TAU / 10 + q * 2.4, r = 128 - 70 * easeOut(q * 1.4); c.globalAlpha = fade * 0.9; gem(c, x + Math.cos(s) * r, y + Math.sin(s) * r, 4, i % 2 ? '#ffffff' : color); }
    if (q < 0.5) { const k = 1 - q / 0.5, g = c.createLinearGradient(0, y - 220, 0, y); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, color); c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.5 * k * fade; c.fillStyle = g; c.fillRect(x - 34 * k, y - 220, 68 * k, 220); }
    c.restore();
  };

  /* ---------------------------------------------------------------- *
   * Actors
   * ---------------------------------------------------------------- */
  function loading(c, x, y, color, t) { const q = 0.6 + 0.4 * Math.sin((t || 0) * 6); glow(c, x, y - 26, 34 * q + 8, color, 0.7); gem(c, x, y - 28, 5 + q * 2, '#ffffff'); }
  P.dashTrail = function (c, player, run, scene, p, t, dt) {
    if (!M.enabled) return classic.dashTrail.apply(this, arguments);
    const calm = !!scene.reducedMotion, pose = this.playerPose(player, run);
    if (!scene.paused) {
      if (player.dashTime > 0 && !calm) {
        const shot = M.snapshot(pose); if (shot && (!this.lastPlayer || Math.hypot(player.x - this.lastPlayer.x, player.y - this.lastPlayer.y) > 13)) { this.trail.push({ x: player.x, y: player.y, life: 0.3, shot }); if (this.trail.length > 8) this.trail.shift(); this.lastPlayer = { x: player.x, y: player.y }; }
      } else this.lastPlayer = null;
    }
    for (let i = this.trail.length - 1; i >= 0; i--) {
      const g = this.trail[i]; if (!scene.paused) g.life -= dt; if (g.life <= 0) { this.trail.splice(i, 1); continue; }
      const k = g.life / 0.3; c.save(); c.globalAlpha *= 0.6 * k; c.translate(Math.round(g.x), Math.round(g.y)); M.drawSnapshot(c, g.shot, { tint: '#8fd8ff', tintAlpha: 0.72, dissolve: 0.5 * (1 - k) }); c.restore();
    }
  };
  P.mage = function (c, a, p, t, still, run, showMarker = true, poseOverride = null) {
    if (!M.enabled || !M.supports('player')) return classic.mage.apply(this, arguments);
    const x = val(a.x), y = val(a.y); let pose = poseOverride || this.playerPose(a, run, still); if (!poseOverride) this.heroAt = { x, y };
    if (this.held && this.held.boss && this.held.t > 0.7 && !poseOverride) pose = { ...pose, mode: 'chant', moving: 0, speed: 0 };
    const dashing = val(a.dashTime) > 0, safe = val(a.invulnerable) > 0 && !dashing && pose.mode !== 'fallen', color = schoolColorOf(run, '#9ff3e2'); let handled = true;
    if (pose.mode !== 'fallen') shadow(c, x, y, dashing ? 25 : 19, 0.95); if (showMarker && pose.mode !== 'fallen') this.actorMarker(c, { ...a, facingX: pose.facingX, facingY: pose.facingY });
    if (dashing) glow(c, x, y - 30, 58, '#9fdcff', 0.4);
    c.save(); c.translate(Math.round(x * 2) / 2, Math.round(y * 2) / 2);
    if (safe) c.globalAlpha *= pose.still ? 0.8 : 0.74 + 0.26 * Math.sin(val(pose.time) * 30) ** 2;
    if (window.DungeonPixelLab?.render?.(c, pose, 'player')) { /* The player's own imported sheet wins. */ }
    else {
      const land = this.landing(pose); if (land) c.scale(1 + land * 0.08, 1 - land * 0.08);
      const drawn = M.draw(c, pose, 'player', { flash: pose.mode === 'hurt' ? val(pose.hitRecoil) * 0.8 : 0, flashColor: '#ffd9d2', outline: safe ? '#bfeaff' : null, outlineAlpha: 0.55 });
      if (drawn === 'pending') loading(c, 0, 0, color, t); else if (!drawn) handled = false;
    }
    c.restore(); if (!handled) return classic.mage.apply(this, arguments);
    // The staff head lights up while words are being spoken.
    const tip = pose.mode === 'fallen' ? null : M.tip(pose);
    if (tip) {
      const chant = pose.mode === 'chant', cast = pose.mode === 'cast', q = cast ? 1 - val(pose.castProgress) : 0, beat = still ? 1 : 0.85 + 0.15 * Math.sin(this.clock * 9);
      glow(c, x + tip.x, y + tip.y, chant ? 30 * beat : cast ? 26 + 34 * q : 13, color, chant ? 0.85 : cast ? 0.4 + 0.6 * q : 0.35);
      if (chant && !still) for (let i = 0; i < 4; i++) { const s = this.clock * 5 + i * TAU / 4; box(c, x + tip.x + Math.cos(s) * 13 - 1, y + tip.y + Math.sin(s) * 7 - 1, 2, 2, i % 2 ? '#ffffff' : color); }
    }
    if (dashing && !reducedMotion(this)) for (let i = 0; i < 4; i++) { const d = 24 + i * 9, off = (i - 1.5) * 9; c.save(); c.globalAlpha = 0.6 - i * 0.1; stroke(c, x - pose.facingX * d, y - 30 + off - pose.facingY * d, x - pose.facingX * (d + 20), y - 30 + off - pose.facingY * (d + 20), '#d6f0ff', 1.5); c.restore(); }
  };
  /** 0..1 squash just after a dash or a sprint stops. */
  P.landing = function (pose) {
    if (pose.still || reducedMotion(this)) return 0; const s = this.landState ||= { mode: '', at: -9, moving: 0 }, now = this.clock;
    if (s.mode === 'dash' && pose.mode !== 'dash') s.at = now; s.mode = pose.mode; s.moving = val(pose.moving); const k = (now - s.at) / 0.17; return k >= 0 && k < 1 ? Math.sin(k * Math.PI) : 0;
  };
  const ROLE = { skirmisher: '#ffd391', hexer: '#c7a3f3', warden: '#8edbca', charger: '#ff9d86', ranged: '#9fd0ff' };
  P.foe = function (c, e, p, t, still, region, poseOverride = null) {
    const id = actorId(e), boss = isBoss(e);
    if (!M.enabled || !M.supports(id, boss)) return classic.foe.apply(this, arguments);
    const x = val(e.x), y = val(e.y), space = this.actorContext?.space, waiting = e.active === false, color = BOSS_SCENES[id]?.color || p.glow;
    let pose = poseOverride || this.actorPose('enemy:' + String(e.id || id), e, { hp: e.hp, lookAt: space?.player, action: e.action });
    const intro = boss && !poseOverride ? entrance(space) : null, calm = reducedMotion(this); let dissolve = 0;
    if (intro) { pose = { ...pose, mode: 'idle', moving: 0, speed: 0, action: null }; dissolve = calm ? 0 : clamp(1 - (intro.q - 0.08) / 0.34, 0, 1); }
    else if (poseOverride) dissolve = val(poseOverride.dissolve);
    else if (waiting) dissolve = 0.62;
    else if (!boss && !calm) { const a = pose.anim; if (a.born === undefined) a.born = this.clock; dissolve = clamp(1 - (this.clock - a.born) / 0.45, 0, 1); }
    const flying = M.flying(id), size = boss ? Math.max(34, val(e.r, 30) * 1.35) : Math.max(18, val(e.r, 16) * 1.18), variant = ROLE[e.variant];
    if (pose.mode !== 'fallen') shadow(c, x, y, size * (flying ? 0.82 : 1), (1 - dissolve * 0.8) * (flying ? 0.7 : 1));
    if (variant && !boss && !waiting && pose.mode !== 'fallen') { c.save(); c.globalAlpha *= 0.75; c.strokeStyle = variant; c.lineWidth = 2; for (let i = 0; i < 3; i++) { const s = i * TAU / 3 + 0.5; c.beginPath(); c.ellipse(x, y + 1, size * 0.98, size * 0.52, 0, s, s + 1.1); c.stroke(); } c.restore(); }
    c.save(); c.translate(Math.round(x * 2) / 2, Math.round(y * 2) / 2); let drawn = true;
    if (window.DungeonPixelLab?.render?.(c, pose, id)) { /* Imported 8-way sprite. */ }
    else {
      const windup = pose.action?.stage === 'windup' ? clamp(val(pose.action.progress), 0, 1) : 0, angry = boss && val(e.phase, 1) > 1, targeted = this.targetKey !== null && this.targetKey === String(e.id), open = val(e.counterWindow) > 0;
      const edge = open ? '#a5f4d3' : windup > 0.55 ? '#ffb07a' : targeted ? '#ffe2a3' : angry ? '#ff8f78' : null, throb = still ? 0.8 : 0.65 + 0.35 * Math.sin(this.clock * (windup > 0.55 ? 22 : 7));
      drawn = M.draw(c, pose, id, { boss, dissolve, outline: dissolve > 0.4 || pose.mode === 'fallen' ? null : edge, outlineAlpha: open || windup > 0.55 ? throb : targeted ? 0.85 : 0.5 * throb, flash: Math.max(val(pose.hitRecoil) * 0.85, dissolve > 0 && dissolve < 0.5 ? 0.35 * dissolve : 0), flashColor: '#fffaf0', tint: dissolve > 0.05 ? color : null, tintAlpha: dissolve * 0.7 });
      if (drawn === 'pending') loading(c, 0, 0, color, this.clock);
    }
    c.restore(); if (drawn === false) return classic.foe.apply(this, arguments);
    if (val(e.chargeTime) > 0) { c.save(); for (let i = 0; i < 5; i++) { c.globalAlpha = 0.65 - i * 0.1; const d = 24 + i * 12, o = (i % 3 - 1) * 12; stroke(c, x - val(e.chargeX) * d, y - 24 + o - val(e.chargeY) * d, x - val(e.chargeX) * (d + 26), y - 24 + o - val(e.chargeY) * (d + 26), '#ffd8b8', 2); } c.restore(); }
  };
  P.companion = function (c, actor, p, t, still) {
    const id = String(actor.npcId || actor.sprite || 'lantern'); if (!M.enabled || !M.supports(id)) return classic.companion.apply(this, arguments);
    const x = val(actor.x), y = val(actor.y), color = actor.color || '#a9eadb', space = this.actorContext?.space, ui = this.uiScale(), pose = this.actorPose('companion:' + String(actor.id || id), actor, { effects: (space?.effects || []).filter(e => e.kind === 'companion-cast' && e.npcId === id) });
    shadow(c, x, y, 17); this.actorMarker(c, actor, 'ally'); c.save(); c.translate(Math.round(x * 2) / 2, Math.round(y * 2) / 2); const drawn = M.draw(c, pose, id, {}); if (drawn === 'pending') loading(c, 0, 0, color, this.clock); c.restore(); if (drawn === false) return classic.companion.apply(this, arguments);
    const tip = M.tip(pose); if (tip && pose.mode === 'cast') glow(c, x + tip.x, y + tip.y, 30 * (1 - val(pose.castProgress)) + 8, color, 0.7);
    const name = String(actor.name || { lantern: '路米', echo: '伊可', sentinel: '折鋒', lumina: '露米娜' }[id] || '同行者').split('・').pop(), ratio = clamp(val(actor.hp, val(actor.maxHp, 1)) / Math.max(1, val(actor.maxHp, 1)), 0, 1);
    label(c, name, x, y + 21 * ui, 10.5 * ui, color); const by = y + 21 * ui + 5; pill(c, x - 20, by, 40, 4.5, '#0d1524'); if (ratio > 0) pill(c, x - 19, by + 1, Math.max(3, 38 * ratio), 2.5, ratio < 0.32 ? '#ff7d92' : ratio < 0.65 ? '#ffd18e' : '#9ee4ca');
    const states = { lost: '走失', explore: '探索', wander: '閒晃', panic: '驚慌', retreat: '撤退', return: '歸隊', flank: '側襲' }, state = states[String(actor.behavior)]; if (state) label(c, state, x, by + 6 + 11 * ui, 9.5 * ui, actor.behavior === 'lost' || actor.behavior === 'panic' ? '#ffb2a0' : '#d9d5ff', 600);
    if (val(actor.alertFlash) > 0) glow(c, x, y - 34, 52, '#ff8b98', Math.min(0.8, val(actor.alertFlash)));
  };
  P.npcFigure = function (c, o, id, near, t) {
    const x = val(o.x), y = val(o.y), pose = this.actorPose('npc:' + String(o.id || id), o, { lookAt: near ? this.actorContext?.space?.player : null }); shadow(c, x, y, 19); c.save(); c.translate(Math.round(x * 2) / 2, Math.round(y * 2) / 2); const drawn = M.draw(c, pose, id, {}); if (drawn === 'pending') loading(c, 0, 0, o.color || '#ffe0a8', t); c.restore(); return drawn;
  };
  P.interactable = function (c, o, p, t, still, near) {
    if (!M.enabled) return classic.interactable.apply(this, arguments);
    const x = val(o.x), y = val(o.y), color = o.color || p.glow, region = regionOf(this.actorContext?.run), lift = still ? 0 : Math.sin(t * 2 + x) * 3, edge = near ? '#fff0c0' : null, original = () => classic.interactable.call(this, c, o, p, t, still, near);
    if (o.kind === 'npc' || o.kind === 'merchant') { const id = String(o.npcId || o.sprite || (o.kind === 'merchant' ? 'merchant' : 'healer')).replace(/^npc-/, ''); if (!M.supports(id) || this.npcFigure(c, o, id, near, t) === false) original(); return; }
    if (o.kind === 'door' || o.kind === 'exit') {
      const exit = o.kind === 'exit', w = exit ? 18 : 23, h = exit ? 68 : 82, flat = h - w * 0.95; if (M.status('props-' + region) === 'error') return original();
      shadow(c, x, y + 2, w + 26, 0.8); c.save(); c.beginPath(); c.moveTo(x - w, y); c.lineTo(x - w, y - flat); c.ellipse(x, y - flat, w, h - flat, 0, Math.PI, TAU); c.lineTo(x + w, y); c.closePath(); c.fillStyle = '#0a0f1e'; c.fill(); c.clip();
      // Swirling light seen through the arch, in the colour of what waits behind it.
      glow(c, x, y - h * 0.5, w * 2.7, color, near ? 1 : 0.8, h * 0.95); if (!still) for (let i = 0; i < 9; i++) { const q = (t * 0.5 + i / 9) % 1, s = i * 2.2 + t; c.globalAlpha = Math.sin(q * Math.PI); box(c, x + Math.sin(s) * (w - 5), y - q * h, 2, 4, i % 3 ? color : '#ffffff'); } c.globalAlpha = 1; c.restore();
      if (!M.prop(c, exit ? 'exit' : 'door', x, y, { region, outline: edge, outlineAlpha: 0.9 })) original();
      if (!exit) { const ui = Math.min(1.25, this.uiScale()); c.save(); c.font = `700 ${23 * ui}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.shadowColor = color; c.shadowBlur = 10; c.fillStyle = '#ffffff'; c.fillText(o.icon || '◇', x, y - h * 0.46 + lift * 0.4); c.restore(); } return;
    }
    shadow(c, x, y + 2, 34, 0.85);
    if (o.kind === 'event') { const name = ['altar', 'well', 'cache', 'inscription', 'wish'].includes(o.eventId) ? o.eventId : 'letter'; if (!M.prop(c, name, x, y, { outline: edge })) return original(); if (name === 'altar') M.prop(c, 'flame0' + (still ? 0 : Math.floor(t * 11) % 8), x, y - 32, { scale: 1.35 }); glow(c, x, y - 42, near ? 72 : 52, color, 0.36); return; }
    if (o.kind === 'camp') {
      const key = String(o.id) + ' ' + String(o.action) + ' ' + String(o.args), name = /cleanse/.test(key) ? 'cleanse' : /train|power|strength|forge/.test(key) ? 'training' : 'campfire'; if (!M.prop(c, name, x, y, { outline: edge })) return original();
      if (name === 'campfire') { const f = still ? 0 : Math.floor(t * 11) % 8; glow(c, x, y - 18, 96 * (still ? 1 : 0.93 + 0.07 * Math.sin(t * 9)), '#ff9a48', 0.55); M.prop(c, 'flame0' + f, x - 1, y - 6, { scale: 1.5 }); } else glow(c, x, y - 36, 54, color, 0.32); return;
    }
    const kind = String(o.rewardKind || ''), id = String(o.id || ''), item = kind === 'relic' ? (o.cursed ? 'cursed' : 'relic') : kind === 'item' || kind === 'supply' ? (/potion|tonic|heal/.test(id) ? 'potion' : 'satchel') : 'card';
    if (!M.prop(c, 'plinth', x, y, { region, outline: edge })) return original(); glow(c, x, y - 40 + lift, near ? 58 : 44, color, near ? 0.75 : 0.5);
    { const k = still ? 1 : 0.85 + 0.15 * Math.sin(t * 2.4 + x), wide = near ? 17 : 12, tall = near ? 150 : 118, g = c.createLinearGradient(0, y - 20 - tall, 0, y - 20), rgb = channels(color).join(','); g.addColorStop(0, `rgba(${rgb},0)`); g.addColorStop(1, `rgba(${rgb},.62)`); c.save(); c.globalCompositeOperation = 'lighter'; c.fillStyle = g; c.globalAlpha = 0.5 * k; c.fillRect(x - wide, y - 20 - tall, wide * 2, tall); c.globalAlpha = 0.6 * k; c.fillRect(x - wide * 0.45, y - 20 - tall, wide * 0.9, tall); c.restore(); }
    M.prop(c, item, x, y - 5 + lift, { outline: near ? '#ffffff' : null });
    if (!still) for (let i = 0; i < 4; i++) { const q = (t * 0.6 + i / 4 + hash(x)) % 1; c.globalAlpha = Math.sin(q * Math.PI); gem(c, x + Math.cos(i * 1.9 + t) * 19, y - 26 - q * 36, 2, '#ffffff'); c.globalAlpha = 1; }
  };
  P.interactionLabel = function (c, o, p, near, open) {
    if (!M.enabled) return classic.interactionLabel.apply(this, arguments);
    const ui = this.uiScale(), size = 13 * ui, x = val(o.x), y = val(o.y), lo = this.viewX + 8, hi = this.viewX + this.viewW - 8, away = x < lo - 20 ? -1 : x > hi + 20 ? 1 : 0, title = short(o.name || '互動', 12), name = away < 0 ? '◂ ' + title : away > 0 ? title + ' ▸' : title, color = o.color || p.light; c.save(); c.font = `700 ${size}px ${FONT}`; const w = c.measureText(name).width + 20 * ui, h = 22 * ui, left = clamp(x - w / 2, lo, hi - w), ty = clamp(y + ({ door: 17, exit: 17, npc: 13, merchant: 13, event: 21, camp: 26 }[o.kind] || 24), 70, H - h - 8);
    pill(c, left, ty, w, h, near ? 'rgba(30,38,58,.95)' : 'rgba(10,16,30,.82)', near ? color : 'rgba(255,255,255,.14)'); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = near ? '#fff3d6' : '#dfe8ea'; c.fillText(name, left + w / 2, ty + h / 2 + 0.5);
    if (near) { const text = open ? '交談中' : '互動', touch = document.body?.classList?.contains('touch-active') || matchMedia?.('(pointer:coarse)')?.matches, full = touch || open ? text : 'E  ' + text, tw = c.measureText(full).width + 22 * ui, tall = o.kind === 'door' ? 118 : o.kind === 'exit' ? 102 : o.kind === 'npc' || o.kind === 'merchant' ? 112 : 104, top = clamp(y - tall - h, 6, H - 60), tx = clamp(x - tw / 2, lo, hi - tw); pill(c, tx, top, tw, h, '#f3dfb0', '#fff6da'); c.fillStyle = '#2a2233'; c.fillText(full, tx + tw / 2, top + h / 2 + 0.5); }
    c.restore();
  };

  /* ---------------------------------------------------------------- *
   * Combat read-outs
   * ---------------------------------------------------------------- */
  P.headroom = function (e) { return M.top(actorId(e), isBoss(e)) || (isBoss(e) ? 118 : 60); };
  P.targetRing = function (c, e, p, t, still = false) {
    if (!M.enabled) return classic.targetRing.apply(this, arguments);
    const x = val(e.x), y = val(e.y), r = val(e.r, 15) + 11, spin = still ? 0 : t * 1.1; glow(c, x, y, r * 1.9, '#ffd98e', 0.24, r * 1.2);
    c.save(); for (const [w, col, al] of [[4.5, '#0d1424', 0.55], [2.2, '#ffdf9c', 0.95]]) { c.strokeStyle = col; c.lineWidth = w; c.globalAlpha = al; for (let i = 0; i < 4; i++) { const a = spin + i * TAU / 4; c.beginPath(); c.ellipse(x, y + 1, r, r * 0.6, 0, a, a + 0.8); c.stroke(); } } c.restore();
  };
  /** On a tall stage, arrows at the rim point to foes outside the window; red means one is about to strike. */
  P.edgeMarkers = function (c, active, t, still) {
    if (this.viewW >= W) return; const lo = this.viewX, hi = lo + this.viewW;
    for (const e of active) {
      const x = val(e.x), side = x < lo - 4 ? -1 : x > hi + 4 ? 1 : 0; if (!side) continue;
      const hot = !!(e.volley || e.chargeTime > 0 || e.telegraph > 0 || e.action && e.action.stage !== 'recovery'), beat = still ? 0 : Math.sin(t * (hot ? 11 : 4)) * 1.6, y = clamp(val(e.y) - 28, 96, H - 44), px = (side < 0 ? lo + 18 : hi - 18) + side * beat;
      pill(c, px - 13, y - 13, 26, 26, 'rgba(8,12,24,.86)', hot ? '#ff7d6b' : '#e2bf7c'); c.fillStyle = hot ? '#ff9a84' : '#ffdf9c'; c.beginPath(); c.moveTo(px + side * 6.5, y); c.lineTo(px - side * 4, y - 6.5); c.lineTo(px - side * 4, y + 6.5); c.closePath(); c.fill();
    }
  };
  P.healthBar = function (c, e, p, targeted = false, run = null) {
    if (!M.enabled) return classic.healthBar.apply(this, arguments); if (e.active === false) return;
    const boss = isBoss(e), ui = this.uiScale(), w = (boss ? 84 : 42) * Math.min(1.3, ui), h = boss ? 5 : 4, x = clamp(val(e.x) - w / 2, 6, W - w - 6), y = clamp(val(e.y) - this.headroom(e) - 13, 62, H), ratio = clamp(val(e.hp) / Math.max(1, val(e.maxHp, 1)), 0, 1), key = String(e.id || e.sprite || 'foe');
    let ghost = this.hpGhosts.has(key) ? this.hpGhosts.get(key) : ratio; ghost = ratio > ghost ? ratio : Math.max(ratio, ghost - (this.lastDt || 0) * 0.62); if (this.hpGhosts.size > 48) this.hpGhosts.delete(this.hpGhosts.keys().next().value); this.hpGhosts.set(key, ghost);
    pill(c, x - 2, y - 2, w + 4, h + 4, 'rgba(6,9,18,.86)', targeted ? '#e2bf7c' : null); if (ghost > ratio + 0.005) pill(c, x, y, Math.max(h, w * ghost), h, '#fff0cc'); if (ratio > 0) { pill(c, x, y, Math.max(h, w * ratio), h, boss ? '#ee7f63' : '#e0668f'); c.globalAlpha *= 0.55; box(c, x + 2, y + 0.75, Math.max(1, w * ratio - 4), 1.2, '#ffffff'); c.globalAlpha = 1; }
    const role = ROLE[e.variant]; if (role && !boss) { gem(c, x - 7, y + h / 2, 5.4, '#0b101e'); gem(c, x - 7, y + h / 2, 3.8, role); }
    if (targeted) {
      if (!boss) { const id = actorId(e), name = (id && run?.enemy?.id === id && run?.enemy?.name) || SPECIES_NAMES[id] || e.name || ''; if (name) label(c, short(name, 8), clamp(val(e.x), 40, W - 40), y - 6 * ui, 10.5 * ui, '#fff1cf'); }
      const bob = reducedMotion(this) ? 0 : Math.sin(this.clock * 5) * 2, ty = y - (boss ? 9 : 20 * ui) + bob; if (ty > 14) { poly(c, [[val(e.x) - 7, ty - 8], [val(e.x) + 7, ty - 8], [val(e.x), ty]], '#0d1424'); poly(c, [[val(e.x) - 4.6, ty - 6.6], [val(e.x) + 4.6, ty - 6.6], [val(e.x), ty - 1.6]], '#ffe2a3'); }
    }
  };
  P.combatIntent = function (c, e, a, p, still, targeted = false) {
    if (!M.enabled) return classic.combatIntent.apply(this, arguments);
    const act = e.action, boss = isBoss(e); if (!act && !val(e.counterWindow) && !e.counterReady) return;
    const ui = this.uiScale(), x = val(e.x), y = val(e.y), total = val(act?.comboTotal, act?.attacks?.length || 1), between = act?.stage === 'recovery' && val(act.combo, 1) < total, committed = act?.stage === 'windup' || act?.stage === 'active', open = val(e.counterWindow) > 0 && !between && !committed, banked = !!e.counterReady && !open, ritual = a.ritual && a.ritual.status === 'charging' && String(a.ritual.bossId) === String(e.id);
    const color = open ? '#a5f4d3' : banked || between ? '#ffcf83' : ritual ? '#f5bdff' : act?.stage === 'windup' ? '#ffce96' : act?.stage === 'active' ? '#ffa79b' : '#c8b6dc', q = clamp(val(act?.progress, val(act?.elapsed) / Math.max(0.001, val(act?.duration, 1))), 0, 1);
    if (boss) {
      const text = open ? '破綻！反擊' : banked ? '閃避成功・等連段結束' : between ? '連段未完' : ritual ? '禁咒詠唱' : act?.stage === 'windup' ? '蓄勢' : act?.stage === 'active' ? '出招' : act?.stage === 'stagger' ? '失衡' : ''; if (text) { const size = 11 * ui; c.save(); c.font = `700 ${size}px ${FONT}`; const w = c.measureText(text).width + 16 * ui, h = 18 * ui, lx = clamp(x, w / 2 + 6, W - w / 2 - 6), ly = Math.min(H - h - 10, y + 15); pill(c, lx - w / 2, ly, w, h, open ? 'rgba(20,64,56,.94)' : 'rgba(14,20,36,.88)', color); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = color; c.fillText(text, lx, ly + h / 2 + 0.5); if (act?.stage === 'windup') pill(c, lx - w / 2 + 4, ly + h + 2, Math.max(3, (w - 8) * q), 3, color); c.restore(); }
    } else if (act?.stage === 'windup') {
      const beat = still ? 1 : 0.82 + 0.18 * Math.sin(this.clock * 14), gy = clamp(y - this.headroom(e) - (targeted ? 40 : 26), 16, H), hot = q > 0.7 ? '#fff0b8' : color; glow(c, x, gy, 20, color, 0.55); gem(c, x, gy, 9.5 * beat, '#1c0f18'); gem(c, x, gy, 7.4 * beat, hot); box(c, x - 1, gy - 4, 2, 5, '#1c0f18'); box(c, x - 1, gy + 2, 2, 2, '#1c0f18'); pill(c, x - 15, y + 8, 30, 3.5, 'rgba(8,11,22,.85)'); pill(c, x - 15, y + 8, Math.max(3, 30 * q), 3.5, hot);
    }
    if (open) { const r = val(e.r, 24) + 15; for (let i = 0; i < 4; i++) { const s = i * TAU / 4 + (still ? 0 : this.clock); c.strokeStyle = color; c.lineWidth = 2.5; c.beginPath(); c.ellipse(x, y + 1, r, r * 0.6, 0, s, s + 0.7); c.stroke(); } }
    if (ritual) { const phase = still ? 0 : this.clock * 0.6, cy = y - this.headroom(e) * 0.55; ring(c, x, cy, 54, color, 1.5, 0.6); for (let i = 0; i < 3; i++) { const s = i * TAU / 3 + phase, done = i < val(a.ritual.index), gx = x + Math.cos(s) * 54, gy = cy + Math.sin(s) * 54; glow(c, gx, gy, 22, done ? '#a5f4d3' : color, 0.7); gem(c, gx, gy, 7, done ? '#a5f4d3' : color); } }
  };
  P.playerStatus = function (c, a, run, p, t, still) {
    if (!M.enabled) return classic.playerStatus.apply(this, arguments);
    const x = val(a.x), y = val(a.y), shield = val(run?.player?.shield), hp = val(run?.player?.hp, 100), max = val(run?.player?.maxHp, 100);
    if (shield > 0) { const spin = still ? 0 : t * 0.5; c.save(); glow(c, x, y - 36, 54, '#8fc8ff', 0.2); c.strokeStyle = '#bfe0ff'; c.lineWidth = 1.5; c.globalAlpha = 0.6; for (let i = 0; i < 6; i++) { const s = i * TAU / 6 + spin; c.beginPath(); c.ellipse(x, y - 38, 29, 47, 0, s, s + 0.7); c.stroke(); } c.restore(); }
    if (hp / max < 0.3) glow(c, x, y, 46, '#ff6d6d', still ? 0.3 : 0.2 + Math.sin(t * 5) ** 2 * 0.25, 24);
    const cd = Math.max(0, val(a.dashCooldown)), ready = cd <= 0, n = ready ? 3 : Math.ceil((1 - clamp(cd / 1.4, 0, 1)) * 3); for (let i = 0; i < 3; i++) box(c, x - 8 + i * 6, y + 17, 4, 2, ready || i < n ? '#b6ecd2' : '#465666');
  };

  /* ---------------------------------------------------------------- *
   * Deaths: fall, then crumble into dithered dust and light
   * ---------------------------------------------------------------- */
  P.drawDeaths = function (c, p, region, run, dt, paused, still) {
    if (!M.enabled) return classic.drawDeaths.apply(this, arguments);
    for (let i = this.deathScenes.length - 1; i >= 0; i--) {
      const e = this.deathScenes[i], alpha = clamp(e.life / e.maxLife, 0, 1), q = 1 - alpha, x = val(e.x, e.actor?.x), y = val(e.y, e.actor?.y), color = e.color || p.light, boss = e.boss, hero = e.actor?.kind === 'player', calm = reducedMotion(this);
      if (e.actor) {
        const crumble = hero ? clamp((q - 0.72) / 0.28, 0, 0.7) : clamp((q - (boss ? 0.36 : 0.34)) / (boss ? 0.5 : 0.5), 0, 1), actor = { ...e.actor, x, y, alive: true, active: true, hp: 1, invulnerable: 0, dashTime: 0, chargeTime: 0, variant: null };
        if (crumble < 1) { const pose = { time: this.clock, phase: 0, facingX: val(e.actor.facingX, 1), facingY: val(e.actor.facingY), ...e.pose, anim: (e.anim ||= {}), mode: 'fallen', moving: 0, speed: 0, action: null, castProgress: 0, hitRecoil: q < 0.1 ? 1 - q * 10 : 0, hurtProgress: calm ? 1 : boss ? Math.min(1, q * 1.15) : q, still: calm, dissolve: crumble }; if (hero) this.mage(c, actor, p, 0, true, run, false, pose); else this.foe(c, actor, p, 0, true, region, pose); }
      }
      const spark = still ? 6 : boss ? 26 : 13, rise = boss ? 120 : 58, start = hero ? 0.55 : 0.26;
      if (q > start) { const k = (q - start) / (1 - start); for (let j = 0; j < spark; j++) { const h = hash(j * 3.1 + x), u = clamp(k * 1.5 - h * 0.5, 0, 1); if (u <= 0 || u >= 1) continue; const px = x + (hash(j * 7.7) - 0.5) * (boss ? 96 : 42) + Math.sin(u * 5 + j) * 6, py = y - hash(j * 5.3) * (boss ? 84 : 34) - u * rise; c.globalAlpha = Math.sin(u * Math.PI); if (j % 4 === 0) glow(c, px, py, 11, color, 0.8); box(c, px, py, j % 3 ? 2 : 3, j % 3 ? 2 : 3, j % 3 ? color : '#ffffff'); } c.globalAlpha = 1; }
      if (!hero && q < 0.4) { const k = q / 0.4; ring(c, x, y - 12, (boss ? 40 : 14) + easeOut(k) * (boss ? 190 : 54), color, (boss ? 7 : 4) * (1 - k), 1 - k); glow(c, x, y - (boss ? 48 : 22), (boss ? 170 : 62) * (0.6 + k * 0.5), color, 0.8 * (1 - k)); }
      if (boss) {
        // Pillars of light break out of the seal before it goes quiet.
        const k = clamp((q - 0.2) / 0.5, 0, 1); if (k > 0 && k < 1 && !calm) { c.save(); c.globalCompositeOperation = 'lighter'; for (let j = 0; j < 5; j++) { const px = x + (j - 2) * 26, s = Math.sin(clamp(k * 1.5 - j * 0.1, 0, 1) * Math.PI); if (s <= 0) continue; const g = c.createLinearGradient(0, y - 260, 0, y + 6); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, color); c.globalAlpha = 0.34 * s; c.fillStyle = g; c.fillRect(px - 9 * s, y - 260, 18 * s, 266); } c.restore(); }
        const show = Math.min(1, q * 5) * Math.min(1, alpha * 4), ui = this.uiScale(); c.save(); c.globalAlpha = show; label(c, BOSS_SCENES[e.bossId]?.defeat || '封印破碎', this.inView(x, 170), clamp(y - 146 - q * 14, 150, 420), 20 * ui, '#ffe9c2', 800); c.restore(); if (!paused && !calm && q > 0.32 && q < 0.4) this.shake = Math.max(this.shake, 1.1);
      }
      if (hero && q > 0.3) { const k = (q - 0.3) / 0.7; glow(c, x, y - 30 - k * 60, 34, '#cfe2ff', 0.8 * (1 - k)); c.globalAlpha = 1 - k; gem(c, x, y - 30 - k * 60, 6, '#ffffff'); c.globalAlpha = 1; }
      if (!paused) e.life -= dt; if (e.life <= 0) this.deathScenes.splice(i, 1);
    }
  };

  /* ---------------------------------------------------------------- *
   * Projectiles and spells
   * ---------------------------------------------------------------- */
  P.projectile = function (c, b, p, t, still) {
    if (!M.enabled) return classic.projectile.apply(this, arguments);
    const x = val(b.x), y = val(b.y), r = clamp(val(b.r, 5), 2, 16), color = b.color || (b.source === 'enemy' ? '#ffad9d' : '#dfc5ff'), a = Math.atan2(val(b.vy), val(b.vx)), ux = Math.cos(a), uy = Math.sin(a);
    if (!still) for (let i = 1; i < 5; i++) { c.globalAlpha = 0.34 - i * 0.065; c.fillStyle = color; const d = i * r * 0.95, s = r * (1 - i * 0.16); c.beginPath(); c.arc(x - ux * d, y - uy * d, s, 0, TAU); c.fill(); } c.globalAlpha = 1;
    glow(c, x, y, r * 3.1, color, 0.62); const spin = still ? 0 : t * 7 + x * 0.05;
    c.save(); c.translate(x, y);
    // A dark rim keeps shots readable over bright floors.
    if (b.shape === 'coin') { const k = Math.abs(Math.cos(spin * 0.6)) * 0.7 + 0.3; c.fillStyle = '#3a2412'; c.beginPath(); c.ellipse(0, 0, (r + 2.5) * k, r + 2.5, 0, 0, TAU); c.fill(); c.fillStyle = '#ffd25a'; c.beginPath(); c.ellipse(0, 0, (r + 1) * k, r + 1, 0, 0, TAU); c.fill(); c.fillStyle = '#fff3bf'; c.fillRect(-1 * k, -r * 0.5, 2 * k, r); }
    else if (b.shape === 'paper' || b.shape === 'page') { c.rotate(a + Math.sin(spin) * 0.3); poly(c, [[r * 1.9, 0], [-r * 1.3, -r * 1.15], [-r * 0.6, 0], [-r * 1.3, r * 1.15]], '#2a1c2c'); poly(c, [[r * 1.5, 0], [-r, -r * 0.85], [-r * 0.45, 0], [-r, r * 0.85]], '#fff5dc'); stroke(c, r, 0, -r * 0.4, 0, color, 1.2); }
    else if (b.shape === 'lantern') { box(c, -r * 0.9, -r * 1.25, r * 1.8, r * 2.5, '#13282c'); box(c, -r * 0.6, -r * 0.9, r * 1.2, r * 1.8, color); box(c, -r * 0.3, -r * 0.5, r * 0.6, r, '#ffffff'); box(c, -r * 0.5, -r * 1.7, r, r * 0.4, '#d8b06a'); }
    else if (b.shape === 'crystal') { c.rotate(a + Math.PI / 2); gem(c, 0, 0, r * 1.9, '#152236'); gem(c, 0, 0, r * 1.5, color); gem(c, -r * 0.15, -r * 0.2, r * 0.7, '#ffffff'); }
    else if (b.shape === 'star') { c.rotate(spin * 0.5); const pts = k => Array.from({ length: 10 }, (_, i) => { const s = i * Math.PI / 5, d = i % 2 ? k * 0.45 : k; return [Math.cos(s) * d, Math.sin(s) * d]; }); poly(c, pts(r * 2), '#231a35'); poly(c, pts(r * 1.55), color); poly(c, pts(r * 0.75), '#ffffff'); }
    else { c.fillStyle = '#1d1226'; c.beginPath(); c.arc(0, 0, r + 1.6, 0, TAU); c.fill(); c.fillStyle = color; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill(); c.fillStyle = '#ffffff'; c.beginPath(); c.arc(-r * 0.2, -r * 0.25, r * 0.48, 0, TAU); c.fill(); }
    c.restore();
  };

  const ELEMENT = { fire: '#ffb15e', ice: '#9fe6ff', thunder: '#cdbdff', wind: '#a8f3cc', heal: '#8df0b4', shield: '#9bd4ff', signature: '#ffd98a', rune: '#caa8ff' };
  function elementOf(e) {
    const type = e.spellType || 'attack', word = String(e.spellWord || '').toLowerCase(); if (['heal', 'shield', 'signature'].includes(type)) return type; if (e.kind === 'chain') return 'thunder'; if (['fire', 'ice', 'thunder', 'wind'].includes(e.element)) return e.element;
    return /^(fire|spark|flame|blaze)$/.test(word) ? 'fire' : /^(frost|ice|freeze|snow)$/.test(word) ? 'ice' : /^(storm|thunder|lightning|bolt)$/.test(word) ? 'thunder' : /^(wind|gust|gale|air)$/.test(word) ? 'wind' : 'rune';
  }
  function bolt(c, x, y, xx, yy, seed, spread, passes) {
    const n = Math.max(5, Math.min(12, Math.round(Math.hypot(xx - x, yy - y) / 34))), nx = -(yy - y), ny = xx - x, d = Math.hypot(nx, ny) || 1, pts = []; for (let i = 0; i <= n; i++) { const f = i / n, k = i && i < n ? (hash(seed + i * 1.7) - 0.5) * 2 * spread : 0; pts.push([x + (xx - x) * f + nx / d * k, y + (yy - y) * f + ny / d * k]); }
    const base = c.globalAlpha; for (const [w, color, al] of passes) { c.globalAlpha = base * al; c.strokeStyle = color; c.lineWidth = w; c.lineJoin = 'round'; c.beginPath(); pts.forEach((q, i) => c[i ? 'lineTo' : 'moveTo'](q[0], q[1])); c.stroke(); } c.globalAlpha = base; return pts;
  }
  P.spellOrigin = function (e) {
    if (e.kind === 'chain') return null; const mate = e.kind === 'companion-cast' ? this.actorContext?.space?.companions?.find(a => a.npcId === e.npcId) : null, key = e.kind === 'cast' ? 'player' : mate ? 'companion:' + String(mate.id || e.npcId) : null, pose = key && this.actorTracks.get(key)?.pose; if (!pose) return null;
    // Remember the staff tip on the first frame: the bolt must not slide when the arm comes down.
    e._tip ||= M.tip(pose, true); return e._tip;
  };
  P.spellEffect = function (c, e, p, still) {
    if (!M.enabled) return classic.spellEffect.apply(this, arguments);
    const alpha = clamp(val(e.life, 1) / Math.max(0.001, val(e.maxLife, 1)), 0, 1); if (alpha <= 0) return;
    const q = still ? 0.42 : 1 - alpha, kind = elementOf(e), color = ELEMENT[kind], echo = e.kind === 'companion-cast', sx = val(e.fromX, e.x), sy = val(e.fromY, e.y), tip = this.spellOrigin(e), xx = val(e.targetX, val(e.x2, sx)), ty = val(e.targetY, val(e.y2, sy)), yy = ty - 24;
    const x = tip ? sx + tip.x : sx, y = tip ? sy + tip.y : sy - 24, clock = still ? 0 : this.clock, F = 0.2, fly = clamp((q - 0.05) / (F - 0.05), 0, 1), hit = clamp((q - F) / (1 - F), 0, 1), fade = 1 - hit; c.save();
    if (kind === 'heal' || kind === 'shield') {
      const px = echo ? xx : sx, py = echo ? ty : sy, grow = easeOut(q * 2.4); ring(c, px, py, 12 + grow * 34, color, 3 * (1 - q) + 0.5, alpha); glow(c, px, py - 36, 84, color, 0.62 * alpha, 96);
      if (kind === 'heal') {
        c.save(); c.globalCompositeOperation = 'lighter'; const g = c.createLinearGradient(0, py - 116, 0, py + 4); g.addColorStop(0, 'rgba(140,255,190,0)'); g.addColorStop(1, 'rgba(140,255,190,.55)'); c.globalAlpha = alpha; c.fillStyle = g; c.fillRect(px - 24, py - 116, 48, 120); c.restore();
        for (let i = 0; i < 10; i++) { const u = clamp(q * 1.35 - i * 0.035, 0, 1), s = i * 2.4 + q * 5; c.globalAlpha = Math.sin(u * Math.PI); const hx = px + Math.cos(s) * (30 - u * 12), hy = py + 4 - u * 96; if (i % 3 === 0) { box(c, hx - 1.5, hy - 6, 3, 12, '#eafff2'); box(c, hx - 6, hy - 1.5, 12, 3, '#eafff2'); } else { c.save(); c.translate(hx, hy); c.rotate(s); poly(c, [[-5, 0], [0, -3], [5, 0], [0, 3]], i % 2 ? '#c8ffd8' : color); c.restore(); } }
      } else {
        const rx = 32 + 5 * grow, ry = 50 + 6 * grow, cy = py - 38, v = Array.from({ length: 6 }, (_, i) => { const s = -Math.PI / 2 + i * TAU / 6; return [px + Math.cos(s) * rx, cy + Math.sin(s) * ry]; }); c.globalAlpha = 0.16 * alpha; poly(c, v, color); c.globalAlpha = alpha; c.strokeStyle = '#e6f5ff'; c.lineWidth = 2.5; c.beginPath(); v.forEach((k, i) => c[i ? 'lineTo' : 'moveTo'](k[0], k[1])); c.closePath(); c.stroke();
        c.lineWidth = 1; c.globalAlpha = 0.6 * alpha; for (let i = 0; i < 3; i++) stroke(c, v[i][0], v[i][1], v[i + 3][0], v[i + 3][1], color, 1); for (const k of v) { glow(c, k[0], k[1], 14, color, 0.8); gem(c, k[0], k[1], 3.4, '#ffffff'); } const sweep = clamp(q * 2.2, 0, 1); if (sweep < 1) { c.globalAlpha = 0.7 * (1 - sweep); stroke(c, px - rx + sweep * rx * 2, cy - ry * 0.6, px - rx + sweep * rx * 2 - 9, cy + ry * 0.6, '#ffffff', 3); }
      }
      c.restore(); return;
    }
    const dx = xx - x, dy = yy - y, len = Math.max(1, Math.hypot(dx, dy)), ux = dx / len, uy = dy / len, nx = -uy, ny = ux, at = (f, off = 0) => [x + dx * f + nx * off, y + dy * f + ny * off];
    if (q < 0.3) glow(c, x, y, 40 * (1 - q / 0.3) + 8, color, 0.95);                                             // muzzle flash on the staff
    if (hit > 0 && kind !== 'thunder') glow(c, xx, yy, (kind === 'signature' ? 150 : 92) * (0.7 + 0.4 * hit), color, 0.95 * fade * fade);
    if (kind === 'fire') {
      const h = at(easeInOut(fly)); for (let i = 7; i >= 0; i--) { const b = at(clamp(easeInOut(fly) - i * 0.045, 0, 1), Math.sin(i * 2 + clock * 30) * i * 0.7); if (hit <= 0) glow(c, b[0], b[1], 25 - i * 2.4, i < 2 ? '#fff0c4' : '#ff8a3c', 0.95 - i * 0.1); }
      if (hit <= 0) { glow(c, h[0], h[1], 14, '#ffffff', 1); } else {
        c.globalAlpha = fade * 0.5; stroke(c, x, y, xx, yy, '#ff9a4c', 3 * fade); c.globalAlpha = 1; ring(c, xx, yy + 8, 12 + easeOut(hit) * 46, '#ffd9a0', 6 * fade, fade); const f = Math.floor(hit * 14) % 8, k = 1.5 * Math.sin(clamp(hit * 1.25, 0, 1) * Math.PI) + 0.25; c.globalAlpha = Math.min(1, fade * 1.6);
        for (const [ox, s] of [[-15, 0.78], [16, 0.86], [0, 1.25]]) M.prop(c, 'flame0' + ((f + (ox + 15)) % 8 | 0), xx + ox, ty + 4 + Math.abs(ox) * 0.12, { scale: k * s });
        for (let i = 0; i < 12; i++) { const s = i * 2.4, d = easeOut(hit) * (26 + hash(i) * 40); c.globalAlpha = fade; box(c, xx + Math.cos(s) * d, yy + Math.sin(s) * d * 0.7 - hit * 22, 3 - hit * 1.6, 3 - hit * 1.6, i % 3 ? '#ffb35c' : '#fff3c4'); }
      }
    } else if (kind === 'ice') {
      if (hit <= 0) for (let i = -1; i <= 1; i++) { const h = at(clamp(easeInOut(fly) - Math.abs(i) * 0.09, 0, 1), i * 11); glow(c, h[0], h[1], 20, color, 0.8); poly(c, [[h[0] + ux * 19, h[1] + uy * 19], [h[0] + nx * 4.6, h[1] + ny * 4.6], [h[0] - ux * 15, h[1] - uy * 15], [h[0] - nx * 4.6, h[1] - ny * 4.6]], '#d9f7ff'); stroke(c, h[0] - ux * 10, h[1] - uy * 10, h[0] + ux * 15, h[1] + uy * 15, '#ffffff', 1.4); }
      else {
        ring(c, xx, ty, 10 + easeOut(hit) * 48, '#dffaff', 3 * fade, fade); const g = easeOut(hit * 5), away = clamp((hit - 0.55) / 0.45, 0, 1); c.globalAlpha = 1 - away; for (let i = 0; i < 7; i++) { const s = (i - 3) * 0.32, bx = xx + (i - 3) * 9, by = ty + 8 - Math.abs(i - 3) * 2.2, hgt = (54 - Math.abs(i - 3) * 9) * g, w = 7 - Math.abs(i - 3) * 0.7, px = bx + Math.sin(s) * hgt, py = by - Math.cos(s) * hgt; poly(c, [[bx - w, by], [px, py], [bx + w, by]], '#173a5c'); poly(c, [[bx - w + 1.5, by - 1], [px, py + 3], [bx + 0.5, by - 1]], '#f0fcff'); poly(c, [[bx + 0.5, by - 1], [px, py + 3], [bx + w - 1.5, by - 1]], '#79cdf0'); }
        c.globalAlpha = fade; for (let i = 0; i < 12; i++) { const s = i * TAU / 12, d = 18 + easeOut(hit) * 42; gem(c, xx + Math.cos(s) * d, yy + Math.sin(s) * d * 0.8 + hit * hit * 16, 3.2 * fade + 0.6, i % 2 ? '#ffffff' : color); }
      }
    } else if (kind === 'thunder') {
      const chain = e.kind === 'chain', seed = Math.floor(clock * 22) + x, live = clamp(1 - q * 1.55, 0, 1), tone = chain ? e.color || color : color;
      if (live > 0) { c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = live; const pts = bolt(c, x, y, xx, yy, seed, chain ? 11 : 17, [[11, '#6a4bd0', 0.42], [4.5, tone, 0.9], [1.8, '#ffffff', 1]]); if (!chain) { for (const i of [2, 4, 6]) if (pts[i]) { const s = hash(seed + i) * TAU; bolt(c, pts[i][0], pts[i][1], pts[i][0] + Math.cos(s) * 38, pts[i][1] + Math.sin(s) * 38, seed + i * 9, 6, [[3.5, '#8a6cf0', 0.5], [1.3, '#ffffff', 0.9]]); } bolt(c, xx + 24, -10, xx, yy, seed + 40, 20, [[15, '#6a4bd0', 0.4], [6, tone, 0.85], [2.4, '#ffffff', 1]]); } c.restore(); }
      glow(c, xx, yy, chain ? 54 : 118, tone, live); ring(c, xx, ty, 8 + easeOut(q) * (chain ? 26 : 50), tone, 3 * alpha, alpha); for (let i = 0; i < 8; i++) { const s = i * TAU / 8 + seed * 0.1, d = 10 + q * 40; c.globalAlpha = alpha * 0.9; stroke(c, xx + Math.cos(s) * d, yy + Math.sin(s) * d * 0.8, xx + Math.cos(s) * (d + 9), yy + Math.sin(s) * (d + 9) * 0.8, i % 2 ? '#ffffff' : tone, 1.6); }
    } else if (kind === 'wind') {
      const f = easeInOut(clamp(q / 0.3, 0, 1)); c.lineCap = 'round'; for (let i = -1; i <= 1; i++) { c.globalAlpha = alpha * (i ? 0.45 : 0.85); c.strokeStyle = i ? color : '#ecfff4'; c.lineWidth = i ? 2.5 : 2; const b = at(clamp(f, 0, 1), i * 9), m = at(f * 0.55, i * 9 + 26), s = at(clamp(f - 0.55, 0, 1), i * 9); c.beginPath(); c.moveTo(s[0], s[1]); c.quadraticCurveTo(m[0], m[1], b[0], b[1]); c.stroke(); }
      if (hit > 0) for (let i = 0; i < 4; i++) { const s = i * TAU / 4 + q * 9, r = 16 + i * 7 + hit * 15; c.globalAlpha = fade; c.strokeStyle = i % 2 ? color : '#f2fff8'; c.lineWidth = 4 * fade + 0.6; c.beginPath(); c.ellipse(xx, yy + 6, r, r * 0.7, 0, s, s + 1.5); c.stroke(); } for (let i = 0; i < 8; i++) { const s = i * 0.9 + q * 8, r = 14 + hit * 48; if (hit <= 0) break; c.save(); c.globalAlpha = fade; c.translate(xx + Math.cos(s) * r, yy + Math.sin(s) * r * 0.7 - hit * 16); c.rotate(s * 2); poly(c, [[-6, 0], [0, -2.8], [6, 0], [0, 2.8]], i % 2 ? '#6fc79a' : '#d9ffe6'); c.restore(); }
    } else if (kind === 'signature') {
      const f = easeOut(fly), b = at(f), w = 16 * alpha; c.save(); c.globalCompositeOperation = 'lighter'; c.lineCap = 'round'; for (const [k, col, al] of [[2.1, '#ff9d3c', 0.3], [1.1, color, 0.7], [0.42, '#ffffff', 1]]) { c.globalAlpha = al * alpha; stroke(c, x, y, b[0], b[1], col, Math.max(0.5, w * k)); } c.restore(); for (let i = 0; i < 7; i++) { const r = at(((clock * 1.4 + i / 7) % 1) * f, Math.sin(i * 2 + clock * 12) * 11); c.globalAlpha = alpha; gem(c, r[0], r[1], 4.4, i % 2 ? '#ffffff' : color); }
      if (hit > 0) { c.save(); c.globalCompositeOperation = 'lighter'; c.translate(xx, yy); c.rotate(hit * 0.5); for (let i = 0; i < 8; i++) { c.rotate(TAU / 8); const l = (i % 2 ? 54 : 96) * easeOut(hit * 1.6); c.globalAlpha = 0.8 * fade; poly(c, [[-5 * fade, 0], [0, -l], [5 * fade, 0]], i % 2 ? color : '#fff6dc'); } c.restore(); for (let k = 0; k < 3; k++) ring(c, xx, yy, 18 + easeOut(clamp(hit * 1.2 - k * 0.12, 0, 1)) * (52 + k * 26), k ? color : '#ffffff', (5 - k) * fade, fade); for (let i = 0; i < 6; i++) { const s = i * TAU / 6 - hit * 2.4; c.globalAlpha = fade; gem(c, xx + Math.cos(s) * 58, yy + Math.sin(s) * 58, 5.5, '#fff0c0'); } }
    } else {
      for (let i = 0; i < 3; i++) { const f = easeInOut(clamp(fly * 1.15 - i * 0.07, 0, 1)), h = at(f, Math.sin(f * Math.PI) * (i - 1) * 30); if (hit <= 0) { glow(c, h[0], h[1], 22, color, 0.9); gem(c, h[0], h[1], 7.5, '#33205a'); gem(c, h[0], h[1], 5.8, '#f0e4ff'); } }
      if (hit > 0) { const r = 20 + easeOut(hit * 1.4) * 24, s = hit * 1.5; ring(c, xx, yy, r, color, 3 * fade + 0.4, fade); ring(c, xx, yy, r * 0.72, '#ffffff', 1.4, fade * 0.8); c.globalAlpha = fade; c.strokeStyle = '#efe2ff'; c.lineWidth = 1.6; for (let k = 0; k < 2; k++) { c.beginPath(); for (let i = 0; i < 3; i++) { const a = s + k * Math.PI / 3 + i * TAU / 3; c[i ? 'lineTo' : 'moveTo'](xx + Math.cos(a) * r, yy + Math.sin(a) * r); } c.closePath(); c.stroke(); } for (let i = 0; i < 9; i++) { const a = i * TAU / 9 + 0.4, d = r + easeOut(hit) * 24; gem(c, xx + Math.cos(a) * d, yy + Math.sin(a) * d, 3.6 * fade + 0.5, i % 2 ? '#ffffff' : color); } }
    }
    if (echo) { c.globalAlpha = Math.min(1, alpha * 2); label(c, { lumina: '星誓', lantern: '護持', sentinel: '援擊' }[e.npcId] || '回聲', sx, sy - 98 - q * 12, 11.5 * this.uiScale(), color); }
    c.restore();
  };
  P.effect = function (c, e, p, t, still) {
    if (!M.enabled) return classic.effect.apply(this, arguments);
    const x = val(e.x), y = val(e.y), alpha = clamp(val(e.life, 1) / Math.max(0.001, val(e.maxLife, 1)), 0, 1), q = 1 - alpha, color = e.color || p.light, r = val(e.r, 22), ui = this.uiScale(), kind = String(e.kind); if (val(e.life, 1) <= 0) return;
    if (kind === 'phase') {
      for (let k = 0; k < 3; k++) { const w = clamp(q * 1.7 - k * 0.2, 0, 1); ring(c, x, y - 20, 20 + easeOut(w) * 330, k % 2 ? '#ffffff' : color, 9 * (1 - w), 1 - w); } glow(c, x, y - 40, 230, color, 0.8 * alpha);
      const show = Math.min(1, q * 7) * Math.min(1, alpha * 4), text = short(e.name || e.text || '第二階段', 22); c.save(); c.globalAlpha = show; const g = c.createLinearGradient(180, 0, 780, 0); g.addColorStop(0, 'rgba(30,8,16,0)'); g.addColorStop(0.25, 'rgba(30,8,16,.85)'); g.addColorStop(0.75, 'rgba(30,8,16,.85)'); g.addColorStop(1, 'rgba(30,8,16,0)'); c.fillStyle = g; c.fillRect(180, H - 132, 600, 46 * ui); label(c, text, 480, H - 132 + 31 * ui, 22 * ui, '#ffe0c4', 800); c.restore(); return;
    }
    if (kind === 'impact' || kind === 'bomb') {
      const big = kind === 'bomb'; ring(c, x, y, r * (0.45 + 0.6 * easeOut(q)), '#fff2d8', (big ? 7 : 4) * alpha, alpha); glow(c, x, y, r * 1.5, color, 0.75 * alpha); const n = big ? 18 : 10; for (let i = 0; i < n; i++) { const s = i * TAU / n + hash(i), d = r * (0.4 + easeOut(q) * (0.5 + hash(i * 3) * 0.4)); c.globalAlpha = alpha; box(c, x + Math.cos(s) * d, y + Math.sin(s) * d - Math.sin(q * Math.PI) * 20, 3, 3, i % 3 ? color : '#ffffff'); } c.globalAlpha = 1;
      if (big) for (let i = 0; i < 5; i++) { c.globalAlpha = Math.min(1, alpha * 1.6); M.prop(c, 'flame0' + ((Math.floor(q * 12) + i) % 8), x + (i - 2) * r * 0.36, y + 8 - Math.abs(i - 2) * 5, { scale: 1.6 * Math.sin(clamp(q * 1.2, 0, 1) * Math.PI) + 0.2 }); c.globalAlpha = 1; } if (e.text) label(c, e.text, x, y - 40 - q * 16, 12.5 * ui, color); return;
    }
    if (kind === 'hit') { glow(c, x, y - 34, 56, color, 0.8 * alpha); for (let i = 0; i < 9; i++) { const s = i * TAU / 9 + 0.3, d = 10 + easeOut(q) * 34; c.globalAlpha = alpha; stroke(c, x + Math.cos(s) * d, y - 34 + Math.sin(s) * d, x + Math.cos(s) * (d + 9 * alpha), y - 34 + Math.sin(s) * (d + 9 * alpha), i % 2 ? '#ffffff' : color, 2.4); } c.globalAlpha = 1; return; }
    if (kind === 'counter' || kind === 'ritual') { ring(c, x, y - 20, r * (0.35 + 0.75 * easeOut(q * 1.6)), color, 4 * alpha, alpha); glow(c, x, y - 30, r * 1.1, color, 0.6 * alpha); if (e.text) { const k = 1 + 0.35 * Math.max(0, 1 - q * 8); c.save(); c.globalAlpha = Math.min(1, alpha * 2.4); c.translate(clamp(x, 110, W - 110), clamp(y - 92 - q * 16, 118, H)); c.scale(k, k); label(c, e.text, 0, 0, 15 * ui, color, 800); c.restore(); } return; }
    if (kind === 'spawn') { const k = easeOut(q); ring(c, x, y, r * (1.1 - 0.7 * k), color, 2.5, alpha); glow(c, x, y - 24, 70, color, 0.8 * alpha, 90); for (let i = 0; i < 8; i++) { const s = i * TAU / 8 + q * 4; c.globalAlpha = alpha; gem(c, x + Math.cos(s) * r * (1.1 - k * 0.8), y + Math.sin(s) * r * 0.6 * (1.1 - k * 0.8) - k * 30, 3, i % 2 ? '#ffffff' : color); } c.globalAlpha = 1; return; }
    if (kind === 'dash') { if (Number.isFinite(e.x2) && Number.isFinite(e.y2)) { c.save(); c.globalCompositeOperation = 'lighter'; for (let i = -1; i <= 1; i++) { c.globalAlpha = alpha * 0.5; stroke(c, x, y - 28 + i * 13, e.x2, e.y2 - 28 + i * 13, color, 3 * alpha); } c.restore(); } else { ring(c, x, y, r * easeOut(q), color, 4 * alpha, alpha); glow(c, x, y, r, color, 0.5 * alpha); } return; }
    if (kind.startsWith('school-')) {
      const strong = !!e.charged, size = val(e.r, 30); if (Number.isFinite(e.fromX) && Number.isFinite(e.fromY) && q < 0.45) { c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = (1 - q / 0.45) * 0.7; stroke(c, e.fromX, e.fromY - 30, x, y - 20, color, strong ? 6 : 3); c.restore(); } glow(c, x, y - 14, size * 1.9, color, 0.55 * alpha); for (let i = 0; i < (strong ? 3 : 2); i++) ring(c, x, y - 6, size * (0.4 + easeOut(clamp(q * 1.3 - i * 0.12, 0, 1)) * 0.9) + i * 8, i ? '#fff4e2' : color, (strong ? 4.5 : 2.6) * alpha, alpha);
      const n = strong ? 14 : 8; for (let i = 0; i < n; i++) { const s = i * TAU / n + q * 1.4, d = size * (0.5 + easeOut(q) * 0.75); c.globalAlpha = alpha; gem(c, x + Math.cos(s) * d, y - 6 + Math.sin(s) * d, strong ? 4 : 2.6, i % 3 ? color : '#ffffff'); } c.globalAlpha = 1; if (e.text) { c.globalAlpha = Math.min(1, alpha * 2.4); label(c, e.text, x, clamp(y - 84 - q * 15, 100, H), 13.5 * ui, color, 800); c.globalAlpha = 1; } return;
    }
    classic.effect.apply(this, arguments);
  };
})();
