/* Only for the cloud's rehearsal: plays the first minutes by itself inside the real app, so there is something to photograph.
 * `python3 look/look.py drive` adds it to the built copy in www/; nothing in the repository or in a store build ever loads it. */
(() => {
  const say = (k, v) => console.log('LOOK ' + k + ' ' + JSON.stringify(v)), t0 = performance.now(), at = (s, f) => setTimeout(() => { try { f(); } catch (e) { say('error', String(e)); } }, s * 1000);
  addEventListener('error', e => say('error', e.message + ' ' + e.filename + ':' + e.lineno)); addEventListener('unhandledrejection', e => say('error', String(e.reason)));
  const click = s => { const e = document.querySelector(s); say('click', [s, !!e]); if (e) e.click(); }, W = () => window.WordRelic, G = () => W().G, until = (ok, f, s) => { const n = setInterval(() => { if (ok()) { clearInterval(n); setTimeout(() => { try { f(); } catch (e) { say('error', String(e)); } }, (s || 0) * 1000); } }, 200); };
  const frames = (name, s) => { let n = 0, worst = 0, last = performance.now(), go = true; const f = t => { n++; worst = Math.max(worst, t - last); last = t; if (go) requestAnimationFrame(f); }; requestAnimationFrame(f); at(s, () => { go = false; say('frames', [name, +(n / s).toFixed(1), Math.round(worst)]); }); };
  until(() => window.WordRelic && document.body.dataset.mode === 'title', () => {
    const p = document.createElement('div'); p.style.cssText = 'position:fixed;top:env(safe-area-inset-top);bottom:env(safe-area-inset-bottom);left:env(safe-area-inset-left);right:env(safe-area-inset-right);visibility:hidden'; document.body.append(p); const r = p.getBoundingClientRect();
    say('phone', { ua: navigator.userAgent, at: location.origin, size: [innerWidth, innerHeight, devicePixelRatio], safe: [r.top, innerWidth - r.right, innerHeight - r.bottom, r.left].map(Math.round), secure: isSecureContext, locks: !!navigator.locks, native: DungeonEdition.native(), edition: DungeonEdition.id, open: DungeonEdition.open(), title: +((performance.now() - t0) / 1000).toFixed(1), fonts: [...document.fonts].filter(f => f.status === 'loaded').map(f => f.family), plugins: Object.keys(Capacitor.Plugins), speech: !!DungeonEdition.voice() });
    say('mark', 'title');
    at(6, () => { click('#title .main'); say('mark', 'hall'); frames('hall', 4); });
    at(14, () => { click('#hall .goBtn'); say('mark', 'grade'); });
    at(20, () => { click('.grades button'); until(() => G().sheet && G().sheet.kind === 'story', () => { say('mark', 'story'); at(6, () => { click('#sheet .btn.main'); until(() => G().mode === 'run' && G().b.stage === 'fight', fight, 1); }); }, 1); });
  }, 1);
  /** What one frame of living models costs here, with everything the graphics chip owes paid up. */
  async function bench() {
    const L = window.DungeonLive, M = window.DungeonModels; if (!L) return; say('live', [L.on, L.why, L.stats.off]); L.on || L.start({ soft: true }); const gl = L.gl, info = gl && gl.getExtension('WEBGL_debug_renderer_info');
    say('live', { on: L.on, why: L.why, chip: info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl && gl.getParameter(gl.RENDERER), sheet: L.canvas && [L.canvas.width, L.canvas.height], world: [document.getElementById('world').width, document.getElementById('world').height], fine: L.quality.fine, ms: +L.stats.ms.toFixed(2) }); if (!L.on) return;
    const cv = document.createElement('canvas'); cv.width = 1200; cv.height = 1200; const c = cv.getContext('2d'), who = ['player', 'moth', 'mushroom', 'slime', 'moth'].map((id, i) => ({ id, pose: { mode: 'idle', facingX: 1, facingY: i - 2, time: 0, moving: 1, travel: 0, anim: {} } }));
    const run = (name, step, n) => { step(0); c.getImageData(0, 0, 1, 1); const t = performance.now(); for (let i = 0; i < n; i++) { step(i); c.getImageData(0, 0, 1, 1); } say('cost', [name, +((performance.now() - t) / n).toFixed(2)]); };
    const all = i => { M.frame(); who.forEach((w, j) => { w.pose.time = i / 60; w.pose.travel = i * 2; c.setTransform(2.6, 0, 0, 2.6, 200 + j * 190, 700); M.draw(c, w.pose, w.id, {}); }); };
    await L.whenReady(who.map(w => w.id)); for (const fine of [2, 1]) { L.quality.fine = fine; all(0); run('five living models, detail ' + fine, all, 40); } L.quality.fine = 2;
    run('copy the sheet only', () => { c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(L.canvas, 0, 0); }, 40);
    const at = document.createElement('canvas'); at.width = 1024; at.height = 1024; at.getContext('2d').fillRect(0, 0, 9, 9); run('copy a plain canvas', () => { c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(at, 0, 0); }, 40);
  }
  /** Which of the two sheets a model is painted on holds what: a chip that mixes them up shows depth instead of colour. */
  async function paints() {
    const L = window.DungeonLive; if (!L) return; say('live', [L.on, L.why]); L.on || L.start({ soft: true }); const gl = L.gl; if (!gl) return; await L.whenReady(['player']); const err = [];
    const want = DungeonLiveData.probe.grid, was = L.quality.dark; for (const dark of [true, false]) { L.quality.dark = dark; const grid = L.likeness('player'); say('likeness', { dark, off: grid && +(grid.reduce((n, v, i) => n + Math.abs(v - want[i]), 0) / grid.length).toFixed(2), got: grid && grid.slice(60, 100), want: want.slice(60, 100) }); } L.quality.dark = was;
    say('sheets', L.inspect('player')); let e; while ((e = gl.getError())) err.push(e); say('glerror', err);
  }
  function fight() {
    say('mark', 'fight'); frames('fight', 6); DungeonEdition.haptic(20); let casts = 0;
    const hand = setInterval(() => { const g = G(), b = g.b; if (!b || g.sheet || b.stage !== 'fight') return; g.run.player.hp = g.run.player.maxHp; const f = b.word || b.focus(); if (!f || !f.word) return; let i = 0; for (const p of DungeonLexicon.chunks(f.word)) { if (i >= f.typed) { const k = [...document.querySelectorAll('#keys button')].find(x => x.dataset.k === p); if (k) { k.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 7 })); k.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 7 })); } break; } i += p.length; } casts = b.stats.casts; }, 420);
    at(12, async () => { await bench(); await paints(); });
    // the same fight at each picture level: sharpness of the room, detail of the living models (0 = baked pictures)
    [[3, 2], [2, 2], [2, 1], [2, 0], [1.5, 0]].forEach(([s, fine], i) => at(14 + i * 6, () => { W().picture(s, fine); at(1.5, () => frames(`fight, room ${s}, models ${fine}`, 4)); }));
    at(46, () => { clearInterval(hand); say('casts', casts); W().toTitle(); until(() => G().mode === 'hall', () => { say('mark', 'back'); W().G.view.objects.find(o => o.id === 'trials').act(); at(1, () => { click('.lords .shut'); at(2, () => { say('mark', 'full'); DungeonEdition.buy().then(r => say('buy', r)); at(6, async () => { say('saved', { vault: !!(await Capacitor.Plugins.Preferences.get({ key: 'wordrelic-vault' })).value, keys: Object.keys(localStorage) }); say('mark', 'end'); }); }); }); }, 1); });
  }
})();
