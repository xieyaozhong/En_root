/* Word Relic — HD pixel models.
 *
 * Plays the sprite atlases baked by tools/forge (a signed-distance-field modeller that renders
 * every hero, creature, guardian, traveller, prop and room as 2x pixel art). Visual only: it reads
 * the pose produced by DungeonArenaRenderer.actorPose and never touches combat, collision or saves.
 *
 * Atlas data lives in dungeon-models-data.js:
 *   actors[id]  {w,h,yaw:[deg…],clips:{name:{yawIndex:[[x,y,w,h,ox,oy,tipX,tipY]…]}},top}
 *   props[set]  {w,h,f:{name:[x,y,w,h,ox,oy]}}
 *   rooms[key]  tiny base64 preview shown (blurred) until the full backdrop has arrived
 * x,y,w,h,ox,oy are art pixels (2 per world unit, ox/oy relative to the feet); tip/top are world units.
 */
(function (root, factory) {
  'use strict';
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.DungeonModels = api;
})(typeof window !== 'undefined' ? window : null, function (root) {
  'use strict';
  const DATA = (root && root.DungeonModelData) || (typeof require === 'function' ? (() => { try { return require('./dungeon-models-data.js'); } catch (e) { return null; } })() : null) || { v: '0', actors: {}, props: {}, rooms: {} };
  const BASE = 'assets/dungeon/models/', ART = 0.5, DEG = 180 / Math.PI;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const num = (v, d) => (Number.isFinite(+v) ? +v : (d || 0));

  /* ---------------------------------------------------------------- *
   * Who is who
   * ---------------------------------------------------------------- */
  const TRAVELLERS = new Set(['merchant', 'healer', 'smith', 'cartographer', 'ferryman', 'lantern', 'echo', 'sentinel']);
  const GUARDIANS = new Set(['thorn', 'spore', 'witch', 'prism', 'king', 'hollow', 'astral', 'cometqueen', 'constellation']);
  const FLYERS = new Set(['moth', 'raven', 'starling', 'wisp', 'eye', 'stardust', 'astrolabe', 'boss-astral', 'boss-prism', 'shade']);
  function resolve(name, boss) {
    const id = String(name || '').replace(/^npc-/, '').replace(/^companion-/, '');
    if (id === 'player') return id;
    if (id === 'lumina') return boss && DATA.actors['boss-lumina'] ? 'boss-lumina' : id;
    if (TRAVELLERS.has(id)) return (boss ? 'boss-' : 'npc-') + id;
    if (GUARDIANS.has(id)) return 'boss-' + id;
    return DATA.actors[id] ? id : null;
  }

  /* ---------------------------------------------------------------- *
   * Image store: lazy, de-duplicated, bounded
   * ---------------------------------------------------------------- */
  const store = new Map();
  let enabled = true, tick = 0;
  const KEEP = new Set(['player', 'props-common']);
  const canLoad = () => typeof Image !== 'undefined';
  function entry(key) {
    let e = store.get(key);
    if (!e) { e = { key, state: 'idle', image: null, used: 0, tries: 0, waiting: [] }; store.set(key, e); }
    e.used = ++tick;
    return e;
  }
  function settle(e, state) { e.state = state; const list = e.waiting; e.waiting = []; for (const f of list) f(state === 'ready'); }
  function load(key, urgent) {
    const e = entry(key);
    if (e.state !== 'idle' || !canLoad()) return e;
    e.state = 'loading'; e.tries += 1;
    const img = new Image();
    img.decoding = 'async';
    if (urgent && 'fetchPriority' in img) img.fetchPriority = 'high';
    img.onload = () => {
      const done = () => { e.image = img; settle(e, 'ready'); trim(); };
      if (typeof img.decode === 'function') img.decode().then(done, done); else done();
    };
    img.onerror = () => {
      if (e.tries < 3) { e.state = 'idle'; setTimeout(() => load(key, urgent), 600 * e.tries); }
      else settle(e, 'error');
    };
    img.src = BASE + key + '.webp?v=' + DATA.v;
    return e;
  }
  function trim() {
    // Decoded atlases are large; keep what the last few rooms used and drop the rest.
    const low = typeof document !== 'undefined' && document.body && document.body.dataset && document.body.dataset.quality === 'low';
    const limit = low ? 9 : 16, ready = [...store.values()].filter(e => e.state === 'ready' && !KEEP.has(e.key));
    if (ready.length <= limit) return;
    ready.sort((a, b) => a.used - b.used);
    for (const e of ready.slice(0, ready.length - limit)) { if (tick - e.used < 600) continue; e.image = null; e.state = 'idle'; e.tries = 0; }
  }
  const image = key => { const e = entry(key); if (e.state === 'idle') load(key); return e.state === 'ready' ? e.image : null; };
  function status(key) { const e = store.get(key); return e ? e.state : 'idle'; }
  function whenReady(keys) {
    return Promise.all(keys.filter(Boolean).map(key => new Promise(done => {
      const e = load(key, true);
      if (e.state === 'ready' || e.state === 'error' || !canLoad()) done(e.state === 'ready'); else e.waiting.push(done);
    })));
  }
  function preload(keys) { for (const key of keys) if (key && (DATA.actors[key] || DATA.props[key] || DATA.rooms[key] !== undefined || /^front-/.test(key))) load(key); }

  /* ---------------------------------------------------------------- *
   * Pose -> frame. Pure apart from the small `anim` memory it is given.
   * ---------------------------------------------------------------- */
  const IDLE_MS = { 6: 170, 8: 130 };
  function facing(def, id, pose, anim) {
    let fx = num(pose.facingX, 0), fy = num(pose.facingY, 1);
    if (Math.hypot(fx, fy) < 0.01) { fx = anim.mirror ? -1 : 1; fy = 0.4; }
    // Hysteresis keeps a straight-down walk or a circling foe from flickering between sides.
    if (anim.mirror === undefined) anim.mirror = fx < 0;
    else if (fx < -0.14) anim.mirror = true; else if (fx > 0.14) anim.mirror = false;
    const yaw = Math.atan2(Math.abs(fx), fy) * DEG, yaws = def.yaw;
    if (yaws.length <= 2) {
      const back = yaws.length > 1 && yaw > (anim.yaw === 1 ? 104 : 118);
      anim.yaw = back ? 1 : 0;
    } else {
      let best = 0, score = Infinity;
      for (let i = 0; i < yaws.length; i++) { const d = Math.abs(yaws[i] - yaw) - (i === anim.yaw ? 7 : 0); if (d < score) { score = d; best = i; } }
      anim.yaw = best;
    }
    return anim.yaw;
  }
  function clipName(def, pose) {
    const has = n => !!def.clips[n], mode = pose.mode || 'idle', stage = pose.action && pose.action.stage;
    if (mode === 'fallen' && has('fall')) return 'fall';
    if ((mode === 'hurt' || stage === 'stagger') && has('hurt')) return 'hurt';
    if (stage && has('atk')) return 'atk';
    if (mode === 'dash') return has('dash') ? 'dash' : has('run') ? 'run' : has('walk') ? 'walk' : 'idle';
    if (mode === 'cast') return has('cast') ? 'cast' : has('atk') ? 'atk' : 'idle';
    if (mode === 'chant') { if (num(pose.moving) > 0.16 && has('walk')) return 'walk'; return has('chant') ? 'chant' : 'idle'; }
    if (num(pose.moving) > 0.08 && has('walk')) return has('run') && num(pose.speed) > 122 ? 'run' : 'walk';
    return 'idle';
  }
  // Damage lands the instant a word is finished, so the wind-up frames flash past and the strike holds.
  const RELEASE = { 7: [0.05, 0.12, 0.25, 0.43, 0.63, 0.82], 9: [0.03, 0.07, 0.12, 0.24, 0.4, 0.56, 0.7, 0.85] };
  function release(q, count) { const marks = RELEASE[count]; if (!marks) return Math.min(count - 1, Math.floor(clamp(q, 0, 0.999) * count)); let i = 0; while (i < marks.length && q >= marks[i]) i++; return i; }
  function frameIndex(name, count, pose, anim, id) {
    const time = num(pose.time), stage = pose.action && pose.action.stage, q = clamp(num(pose.action && pose.action.progress), 0, 1);
    if (pose.still) {
      if (name === 'atk' && stage) return clamp(stage === 'windup' ? 2 : stage === 'active' ? 4 : 7, 0, count - 1);
      return name === 'cast' ? Math.min(2, count - 1) : name === 'fall' ? count - 1 : 0;
    }
    switch (name) {
      case 'walk': case 'run': {
        const flying = FLYERS.has(id);
        const cycles = flying ? time * 1.9 : num(anim.cycle);
        return Math.floor((((cycles % 1) + 1) % 1) * count) % count;
      }
      case 'atk':
        if (!stage) return release(num(pose.castProgress), count);
        if (count >= 9) {
          if (stage === 'windup') return q < 0.24 ? 0 : q < 0.58 ? 1 : 2;
          if (stage === 'active') return q < 0.3 ? 3 : q < 0.66 ? 4 : 5;
          return q < 0.3 ? 6 : q < 0.66 ? 7 : 8;
        }
        return stage === 'windup' ? (q < 0.45 ? 0 : 1) : stage === 'active' ? 2 + Math.min(2, Math.floor(q * 3)) : 5 + (q > 0.5 ? 1 : 0);
      case 'cast': return release(num(pose.castProgress), count);
      case 'hurt': return num(pose.hurtProgress) < 0.5 ? 0 : count - 1;
      case 'fall': return Math.min(count - 1, Math.floor(clamp(num(pose.hurtProgress), 0, 1) * 2.3 * count));
      case 'dash': return time - num(anim.since) < 0.09 ? 0 : count - 1;
      case 'chant': return Math.floor(time * 1000 / 112) % count;
      default: return Math.floor(time * 1000 / (IDLE_MS[count] || 150) + num(anim.seed) * count) % count;
    }
  }
  const STRIDE = { walk: 40, run: 66 };
  function advance(pose, anim, name, scale) {
    const time = num(pose.time), dt = clamp(time - num(anim.time, time), 0, 0.1), travel = num(pose.travel);
    const moved = anim.travel === undefined ? 0 : clamp(travel - anim.travel, 0, 90);
    anim.time = time; anim.travel = travel;
    // Feet follow distance covered, but never spin faster than an athletic sprint.
    anim.cycle = num(anim.cycle) + Math.min(moved / ((STRIDE[name] || STRIDE.walk) * scale), dt * 3.3);
    if (anim.clip !== name) { anim.clip = name; anim.since = time; }
  }
  function select(id, pose, anim, scale) {
    const def = DATA.actors[id]; if (!def) return null;
    const memory = anim || {};
    if (memory.seed === undefined) memory.seed = (num(pose.facingX) * 7.3 + num(pose.phase) + id.length * 0.37) % 1;
    const yaw = facing(def, id, pose, memory), name = clipName(def, pose);
    advance(pose, memory, name, scale || 1);
    const byYaw = def.clips[name] || def.clips.idle;
    let list = byYaw[yaw];
    if (!list) {
      // Clips baked for fewer directions (falls) use the nearest one.
      let best = null, score = Infinity;
      for (const key of Object.keys(byYaw)) { const d = Math.abs(def.yaw[key] - def.yaw[yaw]); if (d < score) { score = d; best = key; } }
      list = byYaw[best];
    }
    const index = clamp(frameIndex(name, list.length, pose, memory, id), 0, list.length - 1);
    return { id, clip: name, index, yaw, mirror: !!memory.mirror, frame: list[index] };
  }

  /* ---------------------------------------------------------------- *
   * Drawing helpers
   * ---------------------------------------------------------------- */
  let scratch = null, scratchCtx = null, dither = null;
  function board(w, h) {
    if (!scratch) { scratch = document.createElement('canvas'); scratch.width = 640; scratch.height = 520; scratchCtx = scratch.getContext('2d'); }
    if (scratch.width < w || scratch.height < h) { scratch.width = Math.max(scratch.width, w); scratch.height = Math.max(scratch.height, h); }
    scratchCtx.setTransform(1, 0, 0, 1, 0, 0); scratchCtx.globalCompositeOperation = 'source-over'; scratchCtx.globalAlpha = 1;
    scratchCtx.clearRect(0, 0, w + 2, h + 2); scratchCtx.imageSmoothingEnabled = false;
    return scratchCtx;
  }
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  function ditherMask(level) {
    if (!dither) dither = [];
    const n = clamp(Math.round(level * 16), 0, 16);
    if (!dither[n]) {
      const cv = document.createElement('canvas'); cv.width = cv.height = 8; const g = cv.getContext('2d'); g.fillStyle = '#000';
      for (let i = 0; i < 16; i++) if (BAYER[i] < n) g.fillRect((i % 4) * 2, (i >> 2) * 2, 2, 2);
      dither[n] = cv;
    }
    return dither[n];
  }
  // Outlines and hit flashes repeat for as long as a pose is held, so each is painted once and kept.
  const stamps = new Map(), STAMPS = 56;
  function stamp(img, pick, color, width) {
    const f = pick.frame, key = `${pick.id}|${f[0]},${f[1]}|${color}|${width}`; let hit = stamps.get(key);
    if (hit) { stamps.delete(key); stamps.set(key, hit); return hit.canvas; }
    let cv = null;
    if (stamps.size >= STAMPS) { const oldest = stamps.keys().next().value; cv = stamps.get(oldest).canvas; stamps.delete(oldest); }
    cv = cv || document.createElement('canvas'); cv.width = f[2] + width * 2; cv.height = f[3] + width * 2;
    const g = cv.getContext('2d'); g.imageSmoothingEnabled = false;
    const at = width ? [[0, 1], [2, 1], [1, 0], [1, 2]] : [[0, 0]];
    for (const [dx, dy] of at) g.drawImage(img, f[0], f[1], f[2], f[3], dx * width, dy * width, f[2], f[3]);
    g.globalCompositeOperation = 'source-in'; g.fillStyle = color; g.fillRect(0, 0, cv.width, cv.height);
    stamps.set(key, { canvas: cv }); return cv;
  }
  function crisp(c, scale) {
    // Exact 1:1 art pixels stay hard-edged; any other ratio is filtered.
    c.imageSmoothingEnabled = !(scale === 1 || scale === 2);
    if (c.imageSmoothingEnabled && 'imageSmoothingQuality' in c) c.imageSmoothingQuality = 'medium';
  }
  function outputScale(c) { if (typeof c.getTransform !== 'function') return 1; const m = c.getTransform(); return Math.abs(m.a || m.b || 1) * ART; }

  // The hero's first frame per direction travels inside the data file, so the floor is never empty while the atlas downloads.
  const early = new Map();
  function still(id) {
    const s = DATA.stills && DATA.stills[id]; if (!s || !canLoad()) return null;
    let img = early.get(id); if (!img) { img = new Image(); img.src = s.src; early.set(id, img); }
    return img.complete && img.naturalWidth ? img : null;
  }
  function drawStill(c, img, id, pose, anim, scale, o) {
    const def = DATA.actors[id], yaw = facing(def, id, pose, anim), f = def.clips.idle[yaw][0];
    anim.last = { id, clip: 'idle', index: 0, yaw, mirror: !!anim.mirror, frame: f }; anim.scale = scale;
    paint(c, img, { id: id + '-still', frame: [DATA.stills[id].x[yaw], 0, ...f.slice(2)], mirror: !!anim.mirror }, scale, o);
    return true;
  }

  /** Draws one actor with its feet at the current origin. Returns true, 'pending' or false (no such model). */
  function draw(c, pose, name, options) {
    const o = options || {}, id = resolve(name, o.boss);
    if (!enabled || !id || !pose || !DATA.actors[id]) return false;
    const img = image(id), scale = num(o.scale, 1) || 1, anim = pose.anim || (pose.anim = {});
    if (!img) { if (status(id) === 'error') return false; const first = still(id); return first ? drawStill(c, first, id, pose, anim, scale, o) : 'pending'; }
    const pick = o.pick || select(id, pose, anim, scale);
    if (!pick) return false;
    anim.last = pick; anim.scale = scale;
    paint(c, img, pick, scale, o);
    return true;
  }
  function paint(c, img, pick, scale, o) {
    const f = pick.frame, k = ART * scale, x = f[4] * k, y = f[5] * k, w = f[2] * k, h = f[3] * k;
    c.save();
    if (pick.mirror) c.scale(-1, 1);
    const smooth = c.imageSmoothingEnabled; crisp(c, outputScale(c) * scale);
    const base = c.globalAlpha;
    if (o.outline) {
      const d = 2, s = stamp(img, pick, o.outline, d); c.globalAlpha = base * num(o.outlineAlpha, 1);
      c.drawImage(s, x - d * k, y - d * k, s.width * k, s.height * k); c.globalAlpha = base;
    }
    if (o.dissolve > 0 || o.tint) {
      const g = board(f[2], f[3]);
      g.drawImage(img, f[0], f[1], f[2], f[3], 0, 0, f[2], f[3]);
      if (o.tint) { g.globalCompositeOperation = 'source-atop'; g.globalAlpha = num(o.tintAlpha, 0.5); g.fillStyle = o.tint; g.fillRect(0, 0, f[2], f[3]); g.globalAlpha = 1; }
      if (o.dissolve > 0) { g.globalCompositeOperation = 'destination-out'; g.fillStyle = g.createPattern(ditherMask(o.dissolve), 'repeat'); g.fillRect(0, 0, f[2], f[3]); }
      g.globalCompositeOperation = 'source-over';
      c.drawImage(scratch, 0, 0, f[2], f[3], x, y, w, h);
    } else c.drawImage(img, f[0], f[1], f[2], f[3], x, y, w, h);
    if (o.flash > 0.02) { c.globalAlpha = base * clamp(o.flash, 0, 1); c.drawImage(stamp(img, pick, o.flashColor || '#fffaf0', 0), x, y, w, h); }
    c.imageSmoothingEnabled = smooth;
    c.restore();
  }
  /** Freeze the frame an actor is showing now (dash afterimages). */
  function snapshot(pose) { const a = pose && pose.anim; return a && a.last ? { ...a.last, scale: a.scale || 1 } : null; }
  function drawSnapshot(c, shot, options) {
    const img = shot && image(shot.id); if (!img) return false;
    paint(c, img, shot, shot.scale, options || {}); return true;
  }
  /** Weapon tip relative to the feet; `cast` asks for the release frame so a bolt keeps one origin. */
  function tip(pose, cast) {
    const a = pose && pose.anim, last = a && a.last; if (!last) return null;
    let f = last.frame;
    if (cast) {
      const clips = DATA.actors[last.id].clips, list = (clips.cast || clips.atk || {})[last.yaw];
      if (list) f = list[Math.min(list.length >= 9 ? 4 : 3, list.length - 1)];
    }
    if (!f || f.length < 8) return null;
    const s = a.scale || 1;
    return { x: (last.mirror ? -1 : 1) * f[6] * s, y: -Math.abs(f[7]) * s };
  }
  function top(name, boss, scale) { const id = resolve(name, boss), def = id && DATA.actors[id]; return enabled && def ? def.top * (scale || 1) : 0; }

  /* ---------------------------------------------------------------- *
   * Props and rooms
   * ---------------------------------------------------------------- */
  function findProp(name, region) {
    for (const set of ['props-common', 'props-' + region, 'props-covers']) { const p = DATA.props[set]; if (p && p.f[name]) return [set, p.f[name]]; }
    return null;
  }
  /** Draws a prop with its footprint centre at x,y. Returns true, 'pending' or false. */
  function prop(c, name, x, y, options) {
    if (!enabled) return false;
    const o = options || {}, found = o.set ? [o.set, DATA.props[o.set] && DATA.props[o.set].f[name]] : findProp(name, num(o.region));
    if (!found || !found[1]) return false;
    const img = image(found[0]);
    if (!img) return status(found[0]) === 'error' ? false : 'pending';
    const f = found[1], s = num(o.scale, 1) || 1;
    c.save(); c.translate(Math.round(x * 2) / 2, Math.round(y * 2) / 2);
    paint(c, img, { id: found[0], frame: f, mirror: !!o.mirror }, s, o);
    c.restore();
    return true;
  }
  const previews = new Map();
  function backdrop(c, key, w, h) {
    if (!enabled || DATA.rooms[key] === undefined) return false;
    const img = image(key);
    if (img) { const s = c.imageSmoothingEnabled; crisp(c, outputScale(c)); c.drawImage(img, 0, 0, w, h); c.imageSmoothingEnabled = s; return true; }
    if (status(key) === 'error') return false;
    let p = previews.get(key);
    if (!p && canLoad()) { p = new Image(); p.src = DATA.rooms[key]; previews.set(key, p); }
    if (p && p.complete && p.naturalWidth) { c.imageSmoothingEnabled = true; if ('imageSmoothingQuality' in c) c.imageSmoothingQuality = 'high'; c.drawImage(p, 0, 0, w, h); }
    return 'pending';
  }
  function foreground(c, region) {
    if (!enabled) return false;
    const def = DATA.props['front-' + region]; if (!def) return false;
    const img = image('front-' + region); if (!img) return false;
    const s = c.imageSmoothingEnabled; crisp(c, outputScale(c));
    c.drawImage(img, def.x / 2, def.y / 2, def.w / 2, def.h / 2); c.imageSmoothingEnabled = s; return true;
  }

  /* ---------------------------------------------------------------- *
   * Portraits for the DOM (party strip, codex, dialogue, banners)
   * ---------------------------------------------------------------- */
  function portraitStyle(name) {
    const id = String(name || '').replace(/^npc-/, ''), p = DATA.portraits, i = p ? p.ids.indexOf(id) : -1;
    if (i < 0) return '';
    const cols = p.cols, rows = Math.ceil(p.ids.length / cols), x = i % cols, y = Math.floor(i / cols);
    return `background-image:url(${BASE}portraits.webp?v=${DATA.v});background-size:${cols * 100}% ${rows * 100}%;background-position:${cols > 1 ? x / (cols - 1) * 100 : 0}% ${rows > 1 ? y / (rows - 1) * 100 : 0}%`;
  }
  function drawPortrait(c, name, x, y, size) {
    const id = String(name || '').replace(/^npc-/, ''), p = DATA.portraits, i = p ? p.ids.indexOf(id) : -1; if (i < 0) return false;
    const img = image('portraits'); if (!img) return status('portraits') === 'error' ? false : 'pending';
    c.drawImage(img, i % p.cols * p.size, Math.floor(i / p.cols) * p.size, p.size, p.size, x, y, size, size); return true;
  }
  const hasPortrait = name => !!DATA.portraits && DATA.portraits.ids.includes(String(name || '').replace(/^npc-/, ''));

  /* ---------------------------------------------------------------- *
   * What to fetch for a run: this room now, the rest of the region quietly
   * ---------------------------------------------------------------- */
  const REGION_FOES = [['slime', 'moth', 'mushroom'], ['wisp', 'knight', 'eye'], ['shade', 'golem', 'raven'], ['stardust', 'starling', 'astrolabe']];
  let planned = '';
  function plan(run) {
    if (!enabled || !run || !canLoad()) return;
    const region = clamp(Math.floor(num(run.region)), 0, 3), enemy = run.enemy || {}, boss = enemy.kind === 'boss';
    const key = [region, run.status, enemy.id, (run.companions || []).map(c => c && c.id).join()].join('|');
    if (key === planned) return; planned = key;
    const now = ['player', 'props-common', 'props-' + region, 'region-' + region, 'front-' + region], later = [];
    for (const c of run.companions || []) if (c) now.push(resolve(c.id, false));
    const foe = resolve(enemy.npcId || enemy.sprite || enemy.id, boss);
    if (foe && run.status === 'combat') now.push(foe);
    if (boss && run.status === 'combat') now.push('arena-' + String(enemy.npcId || enemy.id), 'props-covers');
    later.push(...REGION_FOES[region]);
    if (foe) later.push(foe);
    preload(now);
    const rest = () => preload(later.filter(k => !now.includes(k)));
    if (root && typeof root.requestIdleCallback === 'function') root.requestIdleCallback(rest, { timeout: 1800 }); else setTimeout(rest, 500);
  }

  const PREF = 'dungeon_hd_models';
  try { if (root && root.localStorage && root.localStorage.getItem(PREF) === 'off') enabled = false; } catch (e) {}
  function setEnabled(on) { enabled = !!on; try { if (on) root.localStorage.removeItem(PREF); else root.localStorage.setItem(PREF, 'off'); } catch (e) {} return enabled; }

  return Object.freeze({
    data: DATA, resolve, select, draw, snapshot, drawSnapshot, tip, top, prop, backdrop, foreground, plan, preload, whenReady, status,
    portraitStyle, drawPortrait, hasPortrait, setEnabled,
    supports: (name, boss) => { const id = resolve(name, boss); return enabled && !!(id && DATA.actors[id]); },
    flying: name => FLYERS.has(String(name)) || FLYERS.has('boss-' + name),
    get enabled() { return enabled; }
  });
});
