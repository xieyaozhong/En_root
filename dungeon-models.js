/* Word Relic — HD pixel models.
 *
 * Plays the sprite atlases baked by tools/forge (a signed-distance-field modeller that renders
 * every hero, creature, guardian, traveller, prop and room as 2x pixel art). Visual only: it reads
 * the pose that dungeon-scene.js hands it and never touches combat, collision or saves.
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
  const Live = root && root.DungeonLive;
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
  const weight = e => (e.image ? (e.image.naturalWidth || e.image.width || 0) * (e.image.naturalHeight || e.image.height || 0) * 4 / 1e6 : 0);
  const small = () => !!(root && root.matchMedia && root.matchMedia('(pointer: coarse)').matches);
  /** Decoded pictures are large (a room is 29 MB). Keep the last few rooms and let the rest go, sooner on phones. */
  function trim() {
    const ready = [...store.values()].filter(e => e.state === 'ready'), budget = small() ? 230 : 460; let sum = ready.reduce((n, e) => n + weight(e), 0); if (sum <= budget) return;
    for (const e of ready.filter(q => !KEEP.has(q.key) && tick - q.used >= 600).sort((x, y) => x.used - y.used)) { if (sum <= budget) break; sum -= weight(e); e.image = null; e.state = 'idle'; e.tries = 0; }
  }
  const image = key => { const e = entry(key); if (e.state === 'idle') load(key); return e.state === 'ready' ? e.image : null; };
  function status(key) { const e = store.get(key); return e ? e.state : 'idle'; }
  /** Whether this character is drawn live; its baked picture is then never fetched. */
  const alive = id => !!(enabled && Live && Live.on && Live.has(id) && !Live.failed(id));
  function whenReady(keys) {
    return Promise.all(keys.filter(Boolean).map(key => new Promise(done => {
      if (alive(key)) { Live.whenReady([key]).then(ok => { if (!ok[0]) load(key, true); done(ok[0]); }); return; }
      const e = load(key, true);
      if (e.state === 'ready' || e.state === 'error' || !canLoad()) done(e.state === 'ready'); else e.waiting.push(done);
    })));
  }
  function preload(keys) { for (const key of keys) if (key && alive(key)) Live.load(key); else if (key && (DATA.actors[key] || DATA.props[key] || DATA.rooms[key] !== undefined)) load(key); }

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

  /* ---------------------------------------------------------------- *
   * Living models: the same poses, but at any moment and from any side
   * ---------------------------------------------------------------- */
  // Seconds for one breath, wingbeat or turn while standing.
  const BREATH = { slime: 1.5, mushroom: 1.7, golem: 2.9, stardust: 4.6, astrolabe: 6, moth: 0.95, raven: 0.95, starling: 0.9, 'boss-thorn': 3.2, 'boss-prism': 3.4, 'boss-astral': 3.2 };
  const EASE = { idle: 0.2, walk: 0.16, run: 0.14, chant: 0.16, cast: 0.05, atk: 0.09, dash: 0.05, hurt: 0.05, fall: 0.1 };
  // A blow lands the instant a word is finished, so the wind-up flashes past and the strike holds.
  const PACE = { cast: [[0, 0.05, 0.12, 0.25, 0.43, 0.63, 0.82, 1], [0.28, 0.34, 0.41, 0.5, 0.62, 0.74, 0.86, 0.97]], ally: [[0, 0.05, 0.12, 0.25, 0.43, 0.63, 0.82, 1], [0.2, 0.29, 0.41, 0.5, 0.59, 0.71, 0.85, 0.97]] };
  function through(q, [xs, ys]) { let i = 0; while (i < xs.length - 2 && q > xs[i + 1]) i++; return ys[i] + (ys[i + 1] - ys[i]) * clamp((q - xs[i]) / (xs[i + 1] - xs[i]), 0, 1); }
  function moment(id, name, pose, m, anim) {
    const time = num(pose.time), act = pose.action, stage = act && act.stage, q = clamp(num(act && act.progress), 0, 1);
    if (pose.still) return name === 'atk' && stage ? (stage === 'windup' ? 0.38 : stage === 'active' ? 0.52 : 0.8) : name === 'cast' ? 0.46 : name === 'fall' ? 1 : 0;
    switch (name) {
      case 'walk': case 'run': return FLYERS.has(id) ? time * 1.35 + m.seed : num(anim.cycle);
      case 'atk': if (!stage) return through(clamp(num(pose.castProgress), 0, 1), PACE.ally); return stage === 'windup' ? 0.01 + 0.4 * (1 - Math.pow(1 - q, 1.8)) : stage === 'active' ? 0.44 + 0.18 * Math.min(1, q * 1.25) : 0.63 + 0.36 * q;
      case 'cast': if (stage) return stage === 'windup' ? 0.02 + 0.24 * (1 - Math.pow(1 - q, 1.8)) : stage === 'active' ? 0.3 + 0.22 * Math.min(1, q * 1.25) : 0.54 + 0.42 * q; return through(clamp(num(pose.castProgress), 0, 1), PACE.cast);
      case 'hurt': return stage === 'stagger' ? 0.42 + 0.12 * Math.sin(time * 9 + m.seed * 6) : clamp(num(pose.hurtProgress), 0, 1);
      case 'fall': return Math.min(1, clamp(num(pose.hurtProgress), 0, 1) * 2.3);
      case 'dash': return Math.min(1, (time - num(anim.since)) / 0.18);
      case 'chant': return time / 0.95;
      default: return time / (BREATH[id] || 2.4) + m.seed;
    }
  }
  // Wings and stars have no thickness to show: these keep their face or their back towards you, whichever way they fly.
  const FLAT = { moth: 0.55, stardust: 0.5 };
  function movement(id, pose, anim, scale) {
    const A = Live.model(id); let m = anim.live; if (!m || m.id !== id) m = anim.live = { id, mem: {}, clip: '', mix: 0, seed: num(anim.seed, (num(pose.facingX) * 7.3 + num(pose.phase) + num(pose.x) * 0.013 + id.length * 0.37) % 1), sx: 0, sz: 0, vx: 0, vz: 0, spin: 0 };
    const time = num(pose.time), dt = clamp(time - num(m.time, time), 0, 0.05), name = pose.mode === 'cast' || !pose.action || !pose.action.stage || A.clips.atk || !A.clips.cast ? clipName({ clips: A.clips }, pose) : 'cast'; m.time = time; advance(pose, anim, name, scale);
    const fresh = m.clip !== name; if (fresh) { m.mix = m.clip ? 1 : 0; m.clip = name; } else m.mix = Math.max(0, m.mix - dt / (EASE[name] || 0.12));
    // Turning takes a moment, and a body seen exactly from the side shows a little more of its face.
    let fx = num(pose.facingX, 0), fy = num(pose.facingY, 1); if (Math.hypot(fx, fy) > 0.01) { const a = Math.atan2(fx, fy), q = FLAT[id]; if (q) { m.back = Math.abs(a) > (m.back ? 1.4 : 1.8); const e = m.back ? Math.sign(a) * Math.PI : 0; m.want = e + (a - e) * q; } else m.want = a - 0.24 * Math.sin(a); } if (m.want === undefined) m.want = 0.4; if (m.yaw === undefined) m.yaw = m.want;
    let d = m.want - m.yaw; d -= Math.PI * 2 * Math.round(d / (Math.PI * 2)); const step = d * (1 - Math.exp(-dt * (id === 'player' ? 17 : id.startsWith('boss-') ? 7 : 11))); m.yaw += step; if (dt > 0) m.spin += (clamp(step / dt, -9, 9) - m.spin) * Math.min(1, dt * 14);
    // Cloth and hair hang on springs: they lag behind a start, swing past a stop.
    if (dt > 0 && pose.x !== undefined) {
      let vx = (pose.x - num(m.px, pose.x)) / dt, vz = (num(pose.y) - num(m.py, num(pose.y))) / dt; if (Math.hypot(vx, vz) > 900) vx = vz = 0; m.px = pose.x; m.py = num(pose.y);
      const tx = clamp(-vx * 0.026, -9, 9), tz = clamp(-vz * 0.026, -9, 9); for (let n = 2; n--;) { const h = dt / 2; m.vx += ((tx - m.sx) * 150 - m.vx * 10) * h; m.vz += ((tz - m.sz) * 150 - m.vz * 10) * h; m.sx += m.vx * h; m.sz += m.vz * h; }
    }
    const cy = Math.cos(m.yaw), sy = Math.sin(m.yaw), gust = Math.sin(time * 1.3 + m.seed * 6) * 0.5 + Math.sin(time * 2.9 + m.seed * 9) * 0.3, eye = (time + m.seed * 11) % (3.1 + m.seed * 1.7), w = m.mix;
    return { m, name, look: { clip: name, t: moment(id, name, pose, m, anim), yaw: m.yaw, mix: w * w * (3 - 2 * w), fresh, sway: [cy * m.sx - sy * m.sz + gust, 0, sy * m.sx + cy * m.sz], spin: clamp(-m.spin * 0.055, -0.4, 0.4), blink: !pose.still && eye < 0.11 } };
  }
  function drawLive(c, id, pose, anim, scale, o) {
    if (!Live.ready(id)) { Live.load(id); return false; }
    const T = c.getTransform(), k = Math.hypot(T.a, T.b), A = Live.model(id), v = movement(id, pose, anim, scale); anim.scale = scale; anim.last = null;
    const cell = Live.paint(v.m.mem, id, v.look, k * scale, o); if (!cell) return true;
    c.save();
    if (T.b === 0 && T.c === 0 && T.a > 0 && T.d > 0) { const z = k * scale * A.scale / cell.k, near = Math.abs(z - 1) < 0.03, f = near ? 1 : z; c.setTransform(1, 0, 0, 1, 0, 0); c.imageSmoothingEnabled = !near; c.drawImage(Live.canvas, cell.x, cell.y, cell.w, cell.h, Math.round(T.e - cell.ox * f), Math.round(T.f - cell.oy * f), cell.w * f, cell.h * f); }
    else { const z = scale * A.scale / cell.k; c.imageSmoothingEnabled = true; c.drawImage(Live.canvas, cell.x, cell.y, cell.w, cell.h, -cell.ox * z, -cell.oy * z, cell.w * z, cell.h * z); }
    c.restore(); return true;
  }
  /* ---------------------------------------------------------------- *
   * Living figures on the page: a traveller who talks to you, a spirit with a gift, a creature in the book
   * ---------------------------------------------------------------- */
  // [points to a unit, turn, what stands in the middle, frame] as in tools/forge/stills.py, which paints the still pictures
  const TALL = [320, 400], WIDE = [440, 440];
  const FIGURES = { lumina: [6.3, 20, 2.5, 67.5, TALL], merchant: [5.8, 22, 6.1, 47, TALL], healer: [6.2, 18, 2.7, 57.2, TALL], smith: [5.8, 36, 6.8, 38, TALL], cartographer: [5.8, 20, 4.8, 73.4, TALL], ferryman: [6.3, 20, 3.2, 62.6, TALL], lantern: [5.1, 20, 0.9, 50, TALL], echo: [6.2, 20, 2.3, 55.2, TALL], sentinel: [6.1, 20, 1, 62.4, TALL],
    'patron-ignis': [6.7, 16, 0, 68.5, WIDE], 'patron-unda': [7.26, -14, 0, 58, WIDE], 'patron-lumen': [6.4, 14, 0, 68.6, WIDE], 'patron-umbra': [7.26, -16, 0, 60, WIDE], 'patron-astra': [7.15, 16, 0, 59, WIDE], 'patron-tempus': [6.6, -10, 0, 66.6, WIDE], 'patron-terra': [6.6, 12, 0, 64, WIDE], 'patron-vox': [7.26, 18, 0, 59, WIDE] };
  const ACTS = { idle: 1, walk: 1, run: 1, chant: 1, atk: 1.15, cast: 0.9, hurt: 0.5, fall: 0.9 };
  /** Fills `box` with a character that breathes, blinks and can be turned by hand. Returns its handle, or null where only pictures are possible. */
  function figure(box, name, options) {
    const o = options || {}, id = DATA.actors[name] || String(name).startsWith('patron-') ? name : resolve(name, o.boss); if (!box || !id) return null; if (!alive(id)) return o.whole ? flat(box, id, o) : null;
    const view = FIGURES[o.view || name], frame = o.frame || (view ? view[4] : TALL), cv = document.createElement('canvas'), c = cv.getContext('2d'), mem = {}, me = { yaw: (o.yaw === undefined ? (view ? view[1] : 26) : o.yaw) * Math.PI / 180, spin: 0, clip: 'idle', since: 0, held: false, play };
    let gone = false, was = 0, seed = (id.length * 0.37) % 1, mix = 0, fresh = false, fit = 0, mid = 0;
    function play(clip) { me.clip = clip; me.since = -1; fresh = true; mix = 1; if (o.show) o.show(clip); }
    const step = ms => {
      if (gone || !box.isConnected) return; requestAnimationFrame(step); const now = ms / 1000, dt = Math.min(0.05, now - was); was = now; const A = Live.model(id); if (!Live.on) { gone = true; cv.remove(); box.classList.remove('live'); if (o.whole) flat(box, id, o, me); return; } if (!A || document.hidden) return;
      const w = cv.clientWidth, h = cv.clientHeight; if (!w || !h) return; const dpr = Math.min(o.fine || 2, root.devicePixelRatio || 1), W = Math.round(w * dpr), H = Math.round(h * dpr); if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
      if (me.since < 0) me.since = now; mix = Math.max(0, mix - dt / 0.22); if (!me.held) { me.yaw += me.spin * dt; me.spin *= Math.exp(-dt * 2.4); if (o.turn && Math.abs(me.spin) < o.turn) me.spin = o.turn * Math.sign(me.spin || 1); }
      let name_ = A.clips[me.clip] ? me.clip : me.clip === 'atk' && A.clips.cast ? 'cast' : 'idle'; const loop = A.clips[name_].loop, len = ACTS[name_] || 1; let t = loop ? (now - me.since) / (name_ === 'idle' ? BREATH[id] || 2.6 : FLYERS.has(id) ? 0.8 : name_ === 'walk' ? 0.95 : 0.7) + (name_ === 'idle' ? seed : 0) : (now - me.since) / len;
      if (!loop && t > 1.02) { if (name_ === 'fall') { if (t > 2.4) { play('idle'); name_ = 'idle'; } } else { play('idle'); name_ = 'idle'; t = seed; } }
      const eye = (now + seed * 11) % 3.7, gust = Math.sin(now * 1.1 + seed * 5) * 0.9 + Math.sin(now * 2.3) * 0.4, look = { clip: name_, t, yaw: me.yaw + (o.still ? 0 : Math.sin(now * 0.55) * 0.05), pitch: (o.pitch === undefined ? 8 : o.pitch) * Math.PI / 180, mix: mix * mix * (3 - 2 * mix), fresh, sway: [gust, 0, Math.sin(now * 0.9) * 0.5], spin: clamp(-me.spin * 0.05, -0.4, 0.4), blink: name_ === 'idle' && eye < 0.12, talk: o.talk && now - (me.first || now) < o.talk ? 0.35 + 0.45 * Math.abs(Math.sin(now * 11)) : 0 }; fresh = false; if (!me.first) me.first = now;
      let k, x, y; if (view && !o.whole) { k = view[0] * W / frame[0]; x = W / 2 - view[2] * k; y = H / 2 + view[3] * k; }
      else { if (!fit) { const d = new Float32Array(A.N); let up = 40, wide = 20, low = 4; for (const n of ['idle', 'walk', 'atk']) if (A.clips[n]) for (const q of [0, 0.25, 0.5, 0.75]) { Live.sample(A, n, q, d, 0); for (const a of [0, 0.8, 1.6, 2.4]) { const b = Live.bounds(A, d, 0, Math.cos(a), Math.sin(a), 1, 0); up = Math.max(up, b[2]); low = Math.max(low, b[3]); wide = Math.max(wide, b[1], -b[0]); } } fit = [up + 3, wide * 2 + 4, Math.min(low, up * 0.3)]; } const room = H - 32 * dpr; k = Math.min(room * 0.96 / (fit[0] + fit[2]), W * 1.16 / fit[1]); x = W / 2; y = Math.min(room - fit[2] * k, H * 0.5 + fit[0] * k * 0.5); }
      look.frame = [Math.ceil(x) + 2, Math.ceil(y) + 2, Math.ceil(W - x) + 2, Math.ceil(H - y) + 2]; const cell = Live.solo(mem, id, look, k, 2); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, W, H); if (!cell) return; if (o.whole) { const r = k * clamp(fit[1] * 0.3, 18, 40), g = c.createRadialGradient(0, 0, 0, 0, 0, r); g.addColorStop(0, 'rgba(4,5,14,.62)'); g.addColorStop(1, 'rgba(4,5,14,0)'); c.save(); c.translate(x, y); c.scale(1, 0.34); c.fillStyle = g; c.beginPath(); c.arc(0, 0, r, 0, Math.PI * 2); c.fill(); c.restore(); } c.drawImage(Live.canvas, cell.x, cell.y, cell.w, cell.h, Math.round(x - cell.ox), Math.round(y - cell.oy), cell.w, cell.h); box.classList.add('live');
    };
    if (o.hand) { let px = 0; cv.style.touchAction = 'none'; cv.addEventListener('pointerdown', e => { me.held = true; box.classList.add('turned'); px = e.clientX; me.spin = 0; try { cv.setPointerCapture(e.pointerId); } catch (x) {} }); cv.addEventListener('pointermove', e => { if (!me.held) return; const d = e.clientX - px; px = e.clientX; me.yaw += d * 0.011; me.spin = clamp(d * 0.011 / 0.016, -9, 9); }); for (const n of ['pointerup', 'pointercancel']) cv.addEventListener(n, () => { me.held = false; }); }
    box.append(cv); Live.whenReady([id]).then(ok => { if (ok[0]) requestAnimationFrame(step); else cv.remove(); }); return me;
  }
  /** The close-up on a device that cannot draw it live: the baked pictures, which know a front, a back and both sides. */
  function flat(box, id, o, handle) {
    const def = DATA.actors[id]; if (!enabled || !def) return null; const cv = document.createElement('canvas'), c = cv.getContext('2d'), anim = {}, me = handle || { yaw: 0.45, clip: 'idle', since: -1, held: false, play: k => { me.clip = k; me.since = -1; if (o.show) o.show(k); } };
    let up = 30, wide = 20; for (const n of ['idle', 'walk', 'atk', 'cast']) for (const set of Object.values(def.clips[n] || {})) for (const f of set) { up = Math.max(up, -f[5] * ART); wide = Math.max(wide, -f[4] * ART, (f[4] + f[2]) * ART); }
    const step = ms => {
      if (!box.isConnected) return; requestAnimationFrame(step); const now = ms / 1000, w = cv.clientWidth, h = cv.clientHeight, dpr = Math.min(2, root.devicePixelRatio || 1); if (!w || !h || document.hidden) return; const W = Math.round(w * dpr), H = Math.round(h * dpr); if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
      if (me.since < 0) me.since = now; const t = now - me.since, k = me.clip, hit = k === 'atk' && !def.clips.atk, foot = H - 40 * dpr, z = Math.min(foot * 0.94 / up, W * 0.98 / (wide * 2)); if (k === 'fall' && t > 2.4 || k === 'atk' && t > 1.15) me.play('idle');
      const pose = { mode: k === 'fall' ? 'fallen' : hit ? 'cast' : 'idle', castProgress: clamp(t / 0.9, 0, 1), hurtProgress: clamp(t / 1.6, 0, 1), action: k === 'atk' && !hit ? t < 0.5 ? { stage: 'windup', progress: t / 0.5 } : t < 0.75 ? { stage: 'active', progress: (t - 0.5) / 0.25 } : { stage: 'recover', progress: (t - 0.75) / 0.4 } : null, facingX: Math.sin(me.yaw), facingY: Math.cos(me.yaw), time: now, moving: k === 'walk' ? 1 : 0, speed: 60, travel: k === 'walk' ? t * 44 : 0, anim };
      c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, W, H); c.setTransform(z, 0, 0, z, Math.round(W / 2), Math.round(Math.min(foot, H * 0.5 + up * z * 0.5))); if (draw(c, pose, id, {}) === true) box.classList.add('live');
    };
    let px = 0; cv.style.touchAction = 'none'; cv.addEventListener('pointerdown', e => { me.held = true; px = e.clientX; box.classList.add('turned'); try { cv.setPointerCapture(e.pointerId); } catch (x) {} }); cv.addEventListener('pointermove', e => { if (me.held) { me.yaw += (e.clientX - px) * 0.011; px = e.clientX; } }); for (const n of ['pointerup', 'pointercancel']) cv.addEventListener(n, () => { me.held = false; });
    box.append(cv); requestAnimationFrame(step); return me;
  }
  /** Wakes every figure on a page that was just opened: elements with data-live="who". */
  function enliven(page) { for (const e of page.querySelectorAll('[data-live]')) figure(e, e.dataset.live, { talk: e.dataset.talk ? +e.dataset.talk : 0 }); }

  /** How finely living models are drawn: 2, 1, or 0 for the baked pictures (fetched first, so nobody disappears). */
  let detailT = 0;
  function detail(fine) {
    const turn = ++detailT; if (!Live) return false;
    if (fine > 0) { Live.quality.fine = fine; return enabled && Live.start({ soft: /[?&]debug=1/.test(root.location.search) && /[?&]live=soft/.test(root.location.search) }); }
    if (Live.on) { const ids = Live.used().filter(id => DATA.actors[id]); Promise.all(ids.map(id => new Promise(done => { const e = load(id, true); if (e.state === 'loading') e.waiting.push(done); else done(); }))).then(() => { if (turn === detailT) Live.stop(); }); }
    return false;
  }
  /** Call once at the start of a frame: paints all characters asked for during the last one. */
  function frame() { if (Live && Live.on) Live.flush(); }

  /** Draws one actor with its feet at the current origin. Returns true, 'pending' or false (no such model). */
  function draw(c, pose, name, options) {
    const o = options || {}, id = resolve(name, o.boss);
    if (!enabled || !id || !pose || !DATA.actors[id]) return false;
    const scale = num(o.scale, 1) || 1, anim = pose.anim || (pose.anim = {});
    if (alive(id)) return drawLive(c, id, pose, anim, scale, o) || 'pending';
    const img = image(id);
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
  function snapshot(pose) {
    const a = pose && pose.anim, m = a && a.live, cell = m && m.mem.cell;
    if (cell && alive(m.id) && cell.stamp === Live.stamp) { const cv = document.createElement('canvas'); cv.width = cell.w; cv.height = cell.h; cv.getContext('2d').drawImage(Live.canvas, cell.x, cell.y, cell.w, cell.h, 0, 0, cell.w, cell.h); return { canvas: cv, ox: cell.ox, oy: cell.oy, k: cell.k / Live.model(m.id).scale / (a.scale || 1), scale: a.scale || 1 }; }
    return a && a.last ? { ...a.last, scale: a.scale || 1 } : null;
  }
  function drawSnapshot(c, shot, options) {
    if (shot && shot.canvas) {
      const o = options || {}, cv = shot.canvas; if (o.tint && shot.tint !== o.tint) { const g = cv.getContext('2d'); g.globalCompositeOperation = 'source-atop'; g.globalAlpha = num(o.tintAlpha, 0.5); g.fillStyle = o.tint; g.fillRect(0, 0, cv.width, cv.height); shot.tint = o.tint; }
      const z = 1 / shot.k; c.drawImage(cv, -shot.ox * z, -shot.oy * z, cv.width * z, cv.height * z); return true;
    }
    const img = shot && image(shot.id); if (!img) return false;
    paint(c, img, shot, shot.scale, options || {}); return true;
  }
  /** Weapon tip relative to the feet; `cast` asks for the release frame so a bolt keeps one origin. */
  function tip(pose, cast) {
    const a = pose && pose.anim, m = a && a.live, last = a && a.last;
    if (m && !last && alive(m.id) && Live.ready(m.id)) {
      const A = Live.model(m.id), p = cast ? Live.tip(A, A.clips.cast ? 'cast' : A.clips.atk ? 'atk' : 'idle', 0.48) : Live.tip(A, m.clip, moment(m.id, m.clip, pose, m, a)), cy = Math.cos(m.yaw), sy = Math.sin(m.yaw), z = -sy * p[0] + cy * p[2], s = (a.scale || 1) * A.scale;
      return { x: (cy * p[0] + sy * p[2]) * s, y: -Math.abs(p[1] * Math.cos(Live.PITCH) - z * Math.sin(Live.PITCH)) * s };
    }
    if (!last) return null;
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

  const PREF = 'dungeon_hd_models';
  try { if (root && root.localStorage && root.localStorage.getItem(PREF) === 'off') enabled = false; } catch (e) {}
  function setEnabled(on) { enabled = !!on; try { if (on) root.localStorage.removeItem(PREF); else root.localStorage.setItem(PREF, 'off'); } catch (e) {} return enabled; }

  return Object.freeze({
    data: DATA, resolve, select, draw, frame, detail, alive, figure, enliven, figures: FIGURES, version: DATA.v + '-' + (Live ? Live.data.v : '0'), live: Live || null, snapshot, drawSnapshot, tip, top, prop, backdrop, preload, whenReady, status,
    portraitStyle, drawPortrait, hasPortrait, setEnabled,
    supports: (name, boss) => { const id = resolve(name, boss); return enabled && !!(id && DATA.actors[id]); },
    flying: name => FLYERS.has(String(name)) || FLYERS.has('boss-' + name),
    get enabled() { return enabled; }
  });
});
