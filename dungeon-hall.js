/* Word Relic — the hall of star lamps: where the game opens and where every journey ends.
 *
 * Everything one can do between journeys stands somewhere in it. Walk up to a thing, or tap it from anywhere and the hero
 * goes there alone. Travellers met on the road wait in their own corner, each with a word for the day.
 */
(function (global) {
  'use strict';
  global.DungeonHall = function (kit) {
    const { $, G, esc, icon, sheet, closeSheet, sfx, toast, hint, pref, memory, Words, Edition, Study, Engine, Story, Chart, Rooms, M, scene, bust, does } = kit;
    const el = $('hall'), SPOT = Rooms.HALL_SPOTS, SEAT = Rooms.HALL_GUESTS, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), key = t => (G.touch ? '' : 'E　') + t;
    const LINES = {
      merchant: ['字也能換錢，只是要換對人。', '今天不賣東西，喝茶。', '你欠我一個故事。'], healer: ['手指痛的話，這個搽一搽。', '慢慢拼，藥也是慢慢熬的。', '月露今晚特別甜。'],
      smith: ['咒語和鐵一樣，敲久了才會亮。', '爐子借你烤手。', '別看槌子大，我很細心。'], cartographer: ['這張圖昨天還不是這樣。', '走錯路也算一條路。', '大廳我畫了七次，每次都多一扇窗。'],
      ferryman: ['水靜的時候，字會浮上來。', '不急，船等你。', '這盞燈比河還老。'], lantern: ['我替你把燈擦亮了！', '你回來的時候，燈會跳一下。', '噓，書在睡覺。'],
      echo: ['……在睡覺。', '你剛剛說了什麼？說了什麼？', '好聽的字，我會多念幾遍。'], sentinel: ['（它點了點頭。）', '（紙頁輕輕翻動。）', '（它往旁邊讓了一步。）']
    };
    const LUMINA = [['這裡的星星不會動，正好練習數數。', '你也喜歡待在書多的地方嗎？'], ['我替你留了一杯茶。', '今天拼到什麼好聽的字？'], ['有你在，這盞燈好像比較亮。', '下次出門，記得叫我。'], ['歡迎回來。我一直看著門口。', '今晚的星座，我用你的名字記。']];
    const way = () => (global.DungeonOffline ? global.DungeonOffline.way() : '');
    /** The journey still waiting to be finished, if there is one. */
    const waiting = () => { const a = G.saved && G.saved.ok && G.saved.active; return a && !a.finished && !['won', 'lost'].includes(a.run.status) ? a : null; };
    const guests = () => { const m = new Set(Object.keys(pref.met || {})), r = G.saved && G.saved.relationship; if (r && (r.scenes || []).length) m.add('lumina'); return [...m].filter(id => SEAT[id]); };
    const where = r => (Engine.REGIONS[clamp(r.region, 0, 3)] || {}).name + '　第 ' + (r.encounter + 1) + ' 間';

    /** Sets out everything that stands in the hall, as it is right now. */
    function furnish() {
      const run = waiting(), R = Study.reviewState(), chart = Chart.load(), due = R.due, spot = (id, o) => ({ id, kind: 'prop', set: 'props-hall', name: id, x: SPOT[id][0], y: SPOT[id][1], t: 0, reach: 88, use: true, gy: 44, ...o });
      const list = [
        { id: 'gate', kind: 'gate', x: SPOT.gate[0], y: 150, t: 0, gy: 26, reach: 62, sign: -66, color: '#ffe3a4', label: run ? '繼續冒險' : '出發', sub: run ? where(run.run) : '', prompt: key(run ? '繼續' : '出發'), act: () => does.gate() },
        spot('book', { w: 44, h: 60, sign: 96, gr: 120, glow: '#ffd9a0', color: '#ffe3b4', label: '單字本', sub: due ? due + ' 字待複習' : '', prompt: key('翻開'), act: () => Study.bookSheet() }),
        spot('sphere', { w: 34, h: 100, sign: 128, gr: 130, glow: '#fff0c0', color: '#dfe6ff', label: '星盤', sub: Chart.affordable(chart) ? '可以點亮新的星' : '', prompt: key('觀星'), act: () => does.stars() }),
        spot('drill', { set: 'props-common', name: 'training', scale: 1.2, w: 40, h: 60, sign: 88, gr: 110, glow: R.done ? undefined : '#ffcf8a', color: '#ffe0a8', label: '今日複習', sub: R.ready ? R.text : '', prompt: key('開始'), act: () => does.review() }),
        spot('trials', { w: 50, h: 110, sign: 146, gr: 150, glow: '#ff7058', color: '#ffb3a0', label: '首領試煉', prompt: key('挑戰'), act: () => does.lords() }),
        spot('stele', { w: 36, h: 90, sign: 122, gr: 110, glow: '#ffe6b0', color: '#f2e6c4', label: '圖鑑', prompt: key('閱讀'), act: () => does.codex() }),
        spot('lamp', { w: 42, h: 150, gr: 190 + Math.min(10, R.streak) * 16, glow: '#ffc887', sign: 178, color: '#ffe3a4', label: R.streak ? '連續 ' + R.streak + ' 天' : '', reach: 74, prompt: '', act: null, use: false }),
        ...guests().map(id => { const n = Engine.NPCS[id]; return { kind: 'npc', id: 'guest-' + id, guest: id, actor: id === 'lumina' ? 'lumina' : 'npc-' + id, x: SEAT[id][0], y: SEAT[id][1], t: 0, gy: 36, color: n.color, label: n.name.split('・').pop(), sign: 122, reach: 78, prompt: key('交談'), act: () => guestSheet(id) }; })
      ];
      const old = G.view.objects || []; for (const n of list) { const p = old.find(q => q.id === n.id); if (p) n.t = p.t; } G.view.objects = list; bar();
    }

    /* ---------------------------------------------------------------- walking there */
    /** The way round the furniture: distance floods out from the goal, and the hero rolls downhill. */
    function route(b, tx, ty) {
      const C = 40, W = b.gridW, H = b.gridH, D = new Int16Array(W * H).fill(-1), cell = (x, y) => clamp(Math.floor(y / C), 0, H - 1) * W + clamp(Math.floor(x / C), 0, W - 1); let q = [cell(tx, ty)]; D[q[0]] = 0;
      while (q.length) { const n = []; for (const c of q) { const x = c % W, y = (c - x) / W; for (const [a, e] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + a, Y = y + e, i = Y * W + X; if (X < 0 || Y < 0 || X >= W || Y >= H || D[i] >= 0 || b.block[i]) continue; D[i] = D[c] + 1; n.push(i); } } q = n; }
      return h => {
        const c = cell(h.x, h.y), x = c % W, y = (c - x) / W, far = Math.hypot(tx - h.x, ty - h.y); let clear = true; for (let s = 16; s < far; s += 16) if (b.solidAt(h.x + (tx - h.x) * s / far, h.y + (ty - h.y) * s / far, h.r + 2, true)) { clear = false; break; } if (clear) return [tx - h.x, ty - h.y];
        let best = D[c] < 0 ? 1e6 : D[c], to = null; for (let e = -1; e <= 1; e++) for (let a = -1; a <= 1; a++) { const X = x + a, Y = y + e; if (X < 0 || Y < 0 || X >= W || Y >= H || (!a && !e)) continue; const d = D[Y * W + X]; if (d < 0 || (a && e && (D[y * W + X] < 0 || D[Y * W + x] < 0))) continue; const v = d + (a && e ? 0.4 : 0); if (v < best) { best = v; to = [(X + 0.5) * C - h.x, (Y + 0.5) * C - h.y]; } } return to || [tx - h.x, ty - h.y];
      };
    }
    function goTo(o) { const b = G.b; if (!o || !o.act || !b || G.busy || G.sheet) return; if (G.view.near === o) { G.goal = null; does.interact(); return; } const x = o.x, y = o.kind === 'npc' ? o.y + o.gy : o.kind === 'gate' ? o.y + o.gy : o.y + o.gy; G.goal = { o, x, y, way: route(b, x, y), t: 0 }; sfx('lock'); }
    /** A tap on bare floor: just walk. */
    function stroll(x, y) { const b = G.b, R = b.room.bounds; if (G.busy || G.sheet) return; const X = clamp(x, R.l + 16, R.r - 16), Y = clamp(y, R.t + 10, R.b - 10); if (b.solidAt(X, Y, b.hero.r, true)) return; G.goal = { o: null, x: X, y: Y, way: route(b, X, Y), t: 0 }; }
    /** Where the hero wants to step this frame when nobody steers. Arriving, or being kept from it for too long, opens the thing. */
    function heading(dt) {
      const g = G.goal, h = G.b.hero; if (!g) return null; g.t += dt; const done = () => { G.goal = null; if (g.o && g.o.act) g.o.act(); return null; }; if (g.o && G.view.near === g.o && Math.hypot(g.x - h.x, g.y - h.y) < 30 || g.t > 5) return done();
      const [x, y] = g.way(h), l = Math.hypot(x, y); if (l < 5) return done(); return [x / l, y / l];
    }
    function pick(px, py) { const p = scene.toWorld(px, py); let best = null, bd = 1e9; for (const o of G.view.objects) { if (!o.act) continue; const top = (o.sign || 100) + 24, dx = Math.abs(p.x - o.x), dy = p.y - o.y; if (dx > 62 || dy > 40 || dy < -top) continue; const d = dx + Math.abs(dy + top * 0.4) * 0.4; if (d < bd) { bd = d; best = o; } } return best; }

    /* ---------------------------------------------------------------- what lies over the picture */
    function bar() {
      if (G.mode !== 'hall') return; const run = waiting(), chart = Chart.load(), s = memory.streak();
      el.innerHTML = `<div class="hallTop">${Study.chip()}<button class="tag" data-go="stars" aria-label="星塵 ${chart.stardust}">${icon('star')}${chart.stardust}</button>${s ? `<span class="tag fire" title="連續練習 ${s} 天">${icon('fire')}${s} 天</span>` : ''}</div><div class="hallCorner"><button class="round" data-go="menu" aria-label="選單">${icon('menu')}</button></div><button class="btn main goBtn" data-go="gate">${run ? `繼續冒險<small>${esc(where(run.run))}</small>` : '出發'}</button>`;
      const act = { grade: () => Study.gradeSheet(() => { closeSheet(); furnish(); }), stars: () => does.stars(), menu: menuSheet, gate: () => does.gate() }; el.querySelectorAll('[data-go]').forEach(b => { b.onclick = () => { if (G.busy || G.sheet) return; does.wake(); sfx('pick', { step: 3 }); G.goal = null; act[b.dataset.go](); }; });
    }
    /** Everything in one list, for whoever would rather not walk. */
    function menuSheet() {
      const R = Study.reviewState(), run = waiting(), go = f => () => { closeSheet(true); f(); }, row = (k, ic, t, sub) => `<button class="btn" data-go="${k}">${icon(ic)}<span>${t}${sub ? `<small>${esc(sub)}</small>` : ''}</span></button>`;
      sheet('menu', `<div class="menu list2"><h2>大廳</h2><button class="btn main" data-go="gate">${run ? '繼續冒險' : '出發'}</button><div class="two">${row('review', 'attack', '今日複習', R.ready ? R.text : '')}${row('book', 'spell', '單字本', R.due ? R.due + ' 字待複習' : '')}${row('stars', 'star', '星盤')}${row('lords', 'skull', '首領試煉')}${row('codex', 'relic', '圖鑑')}${row('set', 'settings', '設定')}${row('how', 'help', '怎麼玩')}${row('about', 'heart', '關於')}</div>${way() ? `<button class="btn home" data-go="install">${icon('home')}<span>裝到手機<small>全螢幕，沒有網路也能玩</small></span></button>` : ''}${Edition.standalone ? (Edition.open() ? '' : `<button class="btn gold" data-go="full">解鎖完整版${Edition.price ? `<small>${esc(Edition.price)}</small>` : ''}</button>`) : '<p class="links"><a href="index.html">單字練習</a><a href="cards.html">卡片圖鑑</a></p>'}<button class="btn quiet" data-go="x">關閉</button></div>`,
        { gate: go(does.gate), review: go(does.review), book: go(() => Study.bookSheet()), stars: go(does.stars), lords: go(does.lords), codex: go(does.codex), set: go(does.settings), how: go(does.help), about: go(() => Study.aboutSheet(closeSheet)), full: go(() => Study.fullSheet('')), install: async () => { if (way() === 'ask') { if (await global.DungeonOffline.install()) closeSheet(); return; } sheet('install', `<div class="menu"><h2>裝到手機</h2><ol class="steps"><li>點瀏覽器的分享按鈕<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3m0 0L8 7m4-4 4 4M6 11H5v10h14V11h-1"/></svg></li><li>選「加入主畫面」</li><li>從主畫面打開符文地牢</li></ol><button class="btn main" data-go="x">知道了</button></div>`, { x: () => closeSheet() }, { esc: closeSheet }); }, x: () => closeSheet() }, { esc: closeSheet, nofocus: G.touch });
    }
    /** The same word all day for one traveller, from the player's own grade and a step above it. */
    function wordOf(id) { const d = memory.today(), g = Math.min(2, Study.grade() + (id.length % 2)), list = Edition.words() ? Words.GRADES[Study.grade()].words.slice(0, Edition.words()) : Words.GRADES[g].words, w = list[Rooms.hash(id + ':' + d) % list.length]; return w; }
    function guestSheet(id) {
      const n = Engine.NPCS[id], d = memory.today(), p = Story.createProfile(G.saved && G.saved.relationship), L = id === 'lumina' ? LUMINA[p.dating ? 3 : p.affection >= 45 ? 2 : p.affection >= 20 ? 1 : 0] : LINES[id] || ['……'], w = wordOf(id), kk = w.kk ? `<i class="kk">[${esc(w.kk)}]</i>` : '';
      sheet('talk', `<div class="talk" style="--c:${n.color}">${bust(id)}<div class="say"><h2>${esc(n.name)}</h2><p>${esc(L[(d + id.length) % L.length])}</p><button class="wordGift" data-go="say" data-arg="${esc(w.word)}">${icon('voice')}<span><b lang="en">${esc(w.word)}</b>${kk}<small>${esc(w.zh)}</small></span></button><div class="row">${id === 'lumina' ? '<button class="btn" data-go="notes">翻開手札</button>' : ''}<button class="btn quiet" data-go="x">道別</button></div></div></div>`, { x: () => closeSheet(), notes: () => does.notes(), ...Study.saying }, { esc: closeSheet, nofocus: true });
    }

    /* ---------------------------------------------------------------- the title, once, over the sleeping hall */
    function intro() {
      const t = $('title'), run = waiting(), n = pref.casts || 0;
      t.innerHTML = `<div class="logo"><small lang="en">Word Relic</small><h1>符文地牢</h1><p>拼出來的字，都是武器。</p></div><nav>${run ? `<button class="btn main" data-t="resume">繼續冒險<small>${esc(where(run.run))}</small></button><button class="btn" data-t="enter">進入大廳</button>` : `<button class="btn main start" data-t="enter">${n ? '進入大廳' : '開始'}</button>`}</nav><footer><button data-t="about">關於</button>${Edition.standalone ? '' : '<a href="index.html">單字練習</a>'}</footer>`;
      const act = { enter, resume: () => does.resume(), about: () => Study.aboutSheet(closeSheet) }; t.querySelectorAll('[data-t]').forEach(b => { b.onclick = () => { does.wake(); sfx('blessing'); act[b.dataset.t](); }; }); const first = t.querySelector('.main'); if (!G.touch && first) first.focus({ preventScroll: true });
    }
    /** The title lifts and the hero is yours. */
    function enter() { if (G.mode !== 'title') return; G.view.quiet = false; does.show('hall'); furnish(); setTimeout(() => { if (G.mode === 'hall' && !G.sheet) hint('hall', G.touch ? '點哪裡，就走去哪裡' : '點物件就會走過去，或用 WASD', 3600); }, 700); }
    return { furnish, bar, goTo, stroll, heading, pick, intro, enter, menuSheet, guests, waiting, where };
  };
})(window);
