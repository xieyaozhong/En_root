'use strict';
/* A pair of hands for the tests: reads the word over an enemy, types it at a human pace, walks out of most warnings
 * and misses some of them. Everything is driven by one seeded generator, so a failure always repeats. */
function seeded(text) { let h = 2166136261; for (const c of String(text)) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return () => { h = (h + 0x6d2b79f5) >>> 0; let t = h; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
/** Runs `f` with Math.random replaced by a seeded generator, then puts the real one back. */
function withSeed(seed, f) { const real = Math.random; Math.random = seeded(seed); try { return f(); } finally { Math.random = real; } }

function play(b, o) {
  o = Object.assign({ cps: 3.2, dodge: 0.25, miss: 0.3, slips: 0.02, max: 260 }, o);
  let wait = 0.3, t = 0; const dt = 1 / 60, seen = {}, moves = new Set();
  while (!b.over && t < o.max) {
    t += dt; const h = b.hero, input = { mx: 0, my: 0, dash: false }; let ax = 0, ay = 0, danger = 0;
    for (const q of b.teles) {
      if (q.skip === undefined) q.skip = Math.random() < o.miss; if (q.dead || q.skip || (q.fired && !q.beam && !q.roll) || !b.inside(q, h.x, h.y, 22)) continue;
      danger = Math.max(danger, (q.fired ? 0 : q.delay - q.t) < 0.35 ? 2 : 1); let dx = h.x - q.x, dy = h.y - q.y; if (q.shape === 'line') { const side = -dx * Math.sin(q.a) + dy * Math.cos(q.a) >= 0 ? 1 : -1; dx = -Math.sin(q.a) * side; dy = Math.cos(q.a) * side; } const l = Math.hypot(dx, dy) || 1; ax += dx / l; ay += dy / l;
    }
    for (const s of b.shots) { if (s.skip === undefined) s.skip = Math.random() < o.miss * 0.6; const dx = h.x - s.x, dy = h.y - 14 - s.y, d = Math.hypot(dx, dy); if (s.skip || d > 90 || s.vx * dx + s.vy * dy <= 0) continue; const l = Math.hypot(s.vx, s.vy) || 1, side = s.vx * dy - s.vy * dx > 0 ? 1 : -1; ax -= s.vy / l * side * 1.2; ay += s.vx / l * side * 1.2; if (d < 44) danger = 2; }
    if (b.safe && Math.hypot(b.safe.x - h.x, b.safe.y - h.y) > b.safe.r * 0.7) { ax += (b.safe.x - h.x) / 200; ay += (b.safe.y - h.y) / 200; }
    if (!ax && !ay) { const n = b.nearest(h.x, h.y); if (n) { const d = Math.hypot(n.x - h.x, n.y - h.y) || 1, way = d < 170 ? -1 : d > 430 ? 1 : 0; ax = (n.x - h.x) / d * way; ay = (n.y - h.y) / d * way; } ax += (b.room.cx - h.x) / 900; ay += (b.room.cy - h.y) / 700; }
    const l = Math.hypot(ax, ay); if (l > 0.05) { input.mx = ax / Math.max(1, l); input.my = ay / Math.max(1, l); } if (danger > 1 && Math.random() < o.dodge) input.dash = true;
    wait -= dt; if (wait <= 0 && b.stage === 'fight') { const near = b.foes.some(f => !f.dead && Math.hypot(f.x - h.x, f.y - h.y) < 150), f = b.word || (b.ready('ult') ? b.support.ult : null) || (near && b.ready('rune') ? b.support.rune : null) || (b.ready('ward') && b.run.player.shield < 5 ? b.support.ward : null) || b.focus(); if (f && f.word) { if (o.keys) { const rest = f.word.slice(f.typed), fit = o.keys(f.word).filter(k => rest.startsWith(k)), piece = fit[Math.floor(Math.random() * fit.length)]; if (!piece) throw new Error(`no key continues "${f.word}" after ${f.typed} letters`); for (const ch of piece) { if (!b.word) b.word = f; if (b.type(ch) === 'cast') break; } wait = 0.32 + Math.random() * 0.3; } else { const r = b.type(Math.random() < o.slips ? '~' : f.word[f.typed]); wait = 1 / o.cps * (0.7 + Math.random() * 0.6) + (r === 'cast' ? 0.35 : 0); } } else wait = 0.15; }
    b.update(dt, input); for (const e of b.events) { seen[e.k] = (seen[e.k] || 0) + 1; if (e.k === 'move') moves.add(e.name); } b.events.length = 0; if (o.watch) o.watch(b, t);
  }
  return { t, over: b.over, hp: b.run.player.hp, stats: b.stats, seen, moves };
}
module.exports = { play, seeded, withSeed };
