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
  function fight() {
    say('mark', 'fight'); frames('fight', 6); DungeonEdition.haptic(20); let casts = 0;
    const hand = setInterval(() => { const g = G(), b = g.b; if (!b || g.sheet || b.stage !== 'fight') return; g.run.player.hp = g.run.player.maxHp; const f = b.word || b.focus(); if (!f || !f.word) return; let i = 0; for (const p of DungeonLexicon.chunks(f.word)) { if (i >= f.typed) { const k = [...document.querySelectorAll('#keys button')].find(x => x.dataset.k === p); if (k) { k.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 7 })); k.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 7 })); } break; } i += p.length; } casts = b.stats.casts; }, 420);
    at(16, () => { clearInterval(hand); say('casts', casts); W().toTitle(); until(() => G().mode === 'hall', () => { say('mark', 'back'); W().G.view.objects.find(o => o.id === 'trials').act(); at(1, () => { click('.lords .shut'); at(2, () => { say('mark', 'full'); DungeonEdition.buy().then(r => say('buy', r)); at(6, async () => { say('saved', { vault: !!(await Capacitor.Plugins.Preferences.get({ key: 'wordrelic-vault' })).value, keys: Object.keys(localStorage) }); say('mark', 'end'); }); }); }); }, 1); });
  }
})();
