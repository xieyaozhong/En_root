/* Sets up the moments shown in the stores. Runs inside the real game page (?debug=1); shots.py loads it.
 * The clock is stopped and moved by hand, so every size of picture shows the same moment. */
(() => {
  const W = WordRelic, G = W.G, S = W.scene, B = DungeonBoons, E = DungeonEngine, wait = s => new Promise(r => setTimeout(r, s * 1000)), until = async f => { for (let i = 0; i < 1600 && !f(); i++) await wait(0.05); };
  const T = {
    /** Moves the fight on by `s` seconds, sixty small steps a second, exactly as the game does. */
    step(s, input) { const b = G.b; for (let t = 0; t < s - 1e-6; t += 1 / 60) { b.update(1 / 60, input || { mx: 0, my: 0, dash: false }); const l = b.events; b.events = []; for (const e of l) W.react(e); S.dt = 1 / 60; S.update(1 / 60, b, G.view); for (const o of G.view.objects) o.t += 1 / 60; } },
    /** An empty room of land `region`, with the hero in it and the clock stopped. */
    async room(region, seed, boons, o) {
      o = o || {}; const card = ENROOT_CARDS.find(c => c.word === 'phoenix') || ENROOT_CARDS[0], run = E.startExpedition(card, true, seed); run.region = region; run.regionName = E.REGIONS[region].name; run.encounter = o.at || 2; run.player.power = region * 5 + 6; run.player.maxHp += 40 + region * 10; run.player.hp = Math.round(run.player.maxHp * 0.86); run.player.gold = 286 + region * 90;
      for (const [id, r, lv] of boons || []) if (B.BOONS[id]) run.boons.push({ id, r, lv }); run.combatSchool = o.school || 'ember'; run.status = 'combat'; run.routes = []; run.enemy = { id: 'shot', name: '', kind: 'battle', hp: 1, maxHp: 1, phase: 1, omen: 'none' };
      G.run = run; G.inTrial = null; G.review = null; G.gains = []; G.receipt = null; G.words = new Map(); G.paused = false; const real = DungeonWords.trial; void real; W.enter({}); await until(() => G.mode === 'run' && !G.busy && G.b && G.b.run === run); await wait(1.2); G.paused = true;
      const b = G.b; b.waves = [[]]; b.foes.length = 0; b.teles.length = 0; b.shots.length = 0; b.props = b.props.filter(p => p.mute); b.trialState = null; b.stage = 'fight'; document.getElementById('cine').innerHTML = ''; document.getElementById('toast').classList.remove('on'); b.hero.x = b.room.cx + (o.dx || 0); b.hero.y = b.room.cy + (o.dy || 40); S.cam.snap = true; T.keep(); T.step(0.5); return b;
    },
    /** Somebody must be there or the fight would end. */
    keep() { const b = G.b; b.finish = () => {}; },
    /** The visible part of the floor, in the game's own units: fx, fy run from 0 to 1. */
    at(fx, fy) { const V = S.V || {}, k = S.css.k, r = T.field(); const p = S.toWorld(r.x + r.w * fx, r.y + r.h * fy); void V; void k; return p; },
    field() { const t = document.getElementById('touch'), deck = [...document.querySelectorAll('#support .slot,#support button,#support>*')].map(e => e.getBoundingClientRect()).filter(r => r.width), low = innerHeight > innerWidth ? Math.min(innerHeight, ...deck.map(r => r.top)) : innerHeight; void t; return { x: 0, y: 0, w: innerWidth, h: low }; },
    foe(type, fx, fy, word, zh, o) { const b = G.b, p = T.at(fx, fy); o = o || {}; const f = b.spawn(type, p.x, p.y, { spawn: 0, idle: 99, elite: !!o.elite, affix: o.affix, wordless: true }); f.x = p.x; f.y = p.y; f.word = word; f.zh = zh; f.typed = o.typed || 0; f.secret = !!o.secret; f.shown = o.shown || 0; if (o.hp) f.hp = Math.round(f.maxHp * o.hp); f.think = 0; f.speed = 0; f.wait = 99; if (o.lock) { b.lock = f; if (f.typed) { b.word = f; f.t0 = b.clock - 0.6; } b.faceTo(f); } return f; },
    toHall: async () => { G.paused = false; W.toTitle(); await until(() => !G.busy && (G.mode === 'hall' || G.mode === 'title')); if (G.mode === 'title') document.querySelector('#title .main').click(); await wait(0.9); },
    /** Three weeks of practice, so the word book has something to show. */
    learned(grade) { const m = W.memory, t = m.today(), w = {}; m.grade = grade; DungeonWords.GRADES[grade].words.slice(0, 420).forEach((x, i) => { const b = i < 60 ? 6 : i < 190 ? 5 : i < 280 ? 4 : i < 340 ? 3 : i < 385 ? 2 : 1; w[x.word] = [b, i % 9 === 0 ? t : t + 1 + (i % 6), 0, 2 + b, i % 11 === 0 ? 2 : 0, t - 4]; }); m.data.words = w; m.data.days = {}; for (let i = 0; i < 21; i++) m.data.days[t - i] = 40 + (i * 37) % 60; m.dirty = true; m.save(); },
    wait, until, W, G, S
  };
  const spell = (s, gap) => { for (const c of s) { G.b.type(c); T.step(gap === undefined ? 0.05 : gap); } };
  /** The eight moments. Each leaves the page standing still, ready for its picture. */
  T.scenes = {
    async battle(o) {
      const b = await T.room(0, 'shot1', [['ignite', 2, 3], ['inflame', 2, 2], ['pyre', 1, 1], ['conflagrate', 2, 1]], { at: 2, dy: o.dy === undefined ? 0 : o.dy }), P = o.at || {};
      T.foe('mushroom', ...(P.a || [0.17, 0.35]), 'winter', '冬天'); T.foe('slime', ...(P.b || [0.2, 0.74]), 'river', '河'); T.foe('moth', ...(P.c || [0.87, 0.70]), 'flower', '花'); T.foe('slime', ...(P.e || [0.60, 0.92]), 'under', '在…下面'); const d = T.foe('mushroom', ...(P.d || [0.74, 0.37]), 'dragon', '龍', { elite: true, affix: 'swift', hp: 0.72 });
      T.step(0.25); b.combo = 12; b.comboT = 9; b.support.ult.charge = 78; d.spawn = 5; b.castRune(true); d.spawn = 0; T.step(0.1); b.lock = d; b.faceTo(d); spell('dr', 0.012); b.comboT = 9;
    },
    async boss(o) {
      G.paused = false; W.startTrial('king'); await T.until(() => G.mode === 'run' && !G.busy && G.b && G.b.lord && G.b.stage === 'fight' && G.b.clock > 1); G.paused = true; await wait(0.4); const b = G.b, L = b.lord, h = b.hero, P = o.at || {}; T.keep(); G.run.combatSchool = 'astral'; G.run.player.maxHp += 40; L.think = 0; L.task = null; L.act = null; L.wait = 99; L.idle = 99; b.teles.length = 0; b.shots.length = 0; b.foes = b.foes.filter(f => f === L);
      const off = o.off || [-84, 40], king = o.king || [158, 62]; h.x = b.room.cx + off[0]; h.y = b.room.cy + off[1]; L.x = h.x + king[0]; L.y = h.y + king[1]; S.cam.snap = true; T.step(0.7); L.x = h.x + king[0]; L.y = h.y + king[1]; L.hp = Math.round(L.maxHp * 0.68); L.poise = L.poiseMax * 0.86; L.poiseT = 9; b.combo = 23; b.comboT = 9; b.support.ult.charge = 100; G.run.player.shield = 24; L.face.x = -1; L.wait = 99;
      const a = Math.atan2(h.y - L.y, h.x - L.x); b.cone(L.x, L.y, a, 1.2, 270, 1.2, 1, { owner: L.id }); b.circle(h.x - 96, h.y + 176, 62, 1.4, 1); b.act(L, 'windup', 1.4, {}); T.step(0.55); L.act = L.act || { stage: 'windup', t: 0.6, dur: 1.4 }; L.word = 'legend'; L.zh = '傳說'; L.typed = 0; L.secret = false; b.lock = L; b.faceTo(L); b.bolts.push({ id: b.id++, kind: 'spell', main: true, first: true, x: h.x + 14, y: h.y - 52, side: 0, t: L, dmg: 88, v: 620, life: 2, wait: 0, word: 'crown', len: 5, perfect: true, crit: true, school: 'astral' }); G.run.player.hp = Math.round(G.run.player.maxHp * 0.71); L.face.x = -1; L.face.y = 0.7; spell('le', 0.012); L.face.x = -1; L.face.y = 0.7; b.comboT = 9; b.support.ult.charge = 100;
    },
    async recall(o) {
      const b = await T.room(3, 'shot3', [['stellar', 2, 3], ['lucid', 2, 2], ['asterism', 1, 1], ['luster', 2, 1]], { at: 2, dy: o.dy === undefined ? 20 : o.dy, school: 'astral' }), P = o.at || {};
      T.foe('stardust', ...(P.a || [0.18, 0.72]), 'promise', '承諾'); T.foe('starling', ...(P.b || [0.84, 0.74]), 'silver', '銀色的'); const d = T.foe('astrolabe', ...(P.c || [0.5, 0.40]), 'memory', '記憶', { lock: true, secret: true, hp: 0.8 }); T.step(0.2); b.combo = 6; b.comboT = 7; const first = DungeonLexicon.chunks('memory')[0]; spell(first, 0.05); T.step(0.05); void d;
    },
    async book(o) { T.learned(o.grade || 0); await T.toHall(); G.view.objects.find(x => x.id === 'book').act(); await wait(0.5); const el = document.querySelector('#sheet [data-arg=done]'); if (el) el.click(); await wait(0.4); },
    async boon(o) {
      const b = await T.room(1, 'shot5', [['ignite', 1, 1]], { at: 3 }); b.foes.length = 0; const run = G.run; run.status = 'reward'; run.rewardDoor = { kind: 'boon', patron: o.patron || 'astra' }; run.rewards = B.offer(run, o.patron || 'astra', (() => { let n = o.n || 3; return () => { n = (n * 16807) % 2147483647; return n / 2147483647; }; })(), 0.6).slice(0, 3).map((c, i) => ({ id: 'b' + i, kind: 'boon', choice: c })); W.rewardSheet(); await wait(0.9);
    },
    async hall() { T.learned(1); await T.toHall(); await wait(4.6); },
    async guest(o) { await T.toHall(); G.view.objects.find(x => x.id === 'guest-' + (o.who || 'lumina')).act(); await wait(0.6); },
    async stars() { await T.toHall(); document.querySelector('#hall [data-go=stars]').click(); await wait(0.6); }
  };
  window.STAGE = T;
})();
