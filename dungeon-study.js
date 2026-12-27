/* Word Relic — the learning side: grades, the word book, today's review, the list after a run, and what the app is made of.
 *
 * It draws with the sheets of dungeon-play.js, which hands over what it needs in `kit`.
 */
(function (global) {
  'use strict';
  global.DungeonStudy = function (kit) {
    const { G, esc, icon, sheet, closeSheet, sheetEl, sfx, toast, notice, pref, savePref, memory, Words, Edition, Engine, M } = kit;
    const SAMPLE = [['friend', 'weather', 'believe'], ['environment', 'significant', 'encourage'], ['ubiquitous', 'meticulous', 'resilient']];
    const X = `<button class="round" data-go="x" aria-label="關閉">${icon('close')}</button>`, day = 15;
    const grade = () => (memory.grade === null ? 0 : memory.grade), name = g => Words.GRADES[g].name, words = () => { const all = Words.GRADES[grade()].words, n = Edition.words(); return n ? all.slice(0, n) : all; };
    const chip = () => `<button class="gradeChip" data-go="grade"><b>${name(grade())}</b>換級</button>`;

    /* ---------------------------------------------------------------- saying a word */
    const canSay = () => !!(Edition.voice() || global.speechSynthesis && global.SpeechSynthesisUtterance);
    let voices = null; function say(word) {
      try {
        const p = Edition.voice(); if (p) { p.speak({ text: word, lang: 'en-US', rate: 0.9, category: 'ambient' }).catch(() => {}); return true; }
        const S = global.speechSynthesis; if (!S || !global.SpeechSynthesisUtterance) return false; if (!voices || !voices.length) voices = S.getVoices().filter(v => /^en[-_]/i.test(v.lang)).sort((a, b) => rank(b) - rank(a));
        S.cancel(); const u = new global.SpeechSynthesisUtterance(word); u.lang = 'en-US'; u.rate = 0.9; if (voices[0]) u.voice = voices[0]; S.speak(u); return true;
      } catch (e) { return false; }
    }
    const rank = v => (/en[-_]US/i.test(v.lang) ? 4 : 0) + (/Samantha|Ava|Allison|Aria|Jenny|Google US/i.test(v.name) ? 2 : 0) + (v.localService ? 1 : 0);

    /* ---------------------------------------------------------------- grades */
    function gradeSheet(after, first) {
      const n = g => (Edition.words() ? Math.min(Edition.words(), Words.GRADES[g].words.length) : Words.GRADES[g].words.length).toLocaleString();
      sheet('grade', `<div class="panel"><header><h2>想練哪一級？</h2>${first ? '' : X}</header><div class="grades">${Words.GRADES.map((g, i) => `<button data-go="g" data-pick data-arg="${i}" class="${memory.grade === i ? 'on' : ''}"><b>${g.name}</b><em>${n(i)} 字</em><small lang="en">${SAMPLE[i].join('　')}</small></button>`).join('')}</div><p class="dim">隨時能換，每一級的進度都會留著。</p></div>`, { x: () => closeSheet(), g: i => { memory.grade = +i; memory.save(); Edition.backup(); sfx('blessing'); kit.regrade(); after(); } }, { esc: first ? null : () => closeSheet(), nofocus: true });
    }

    /* ---------------------------------------------------------------- the word book */
    const pips = b => `<i class="pips" aria-label="熟練度 ${b} / 6">${Array.from({ length: 6 }, (_, i) => `<u class="${i < b ? 'on' : ''}"></u>`).join('')}</i>`;
    const line = (w, extra) => `<li><button class="sayIt" data-go="say" data-arg="${esc(w.word)}" aria-label="唸 ${esc(w.word)}">${icon('voice')}</button><span><b lang="en">${esc(w.word)}</b>${w.kk ? `<i class="kk">${esc('[' + w.kk + ']')}</i>` : ''}<small>${esc(w.zh)}</small></span>${extra || ''}</li>`;
    let hideZh = false; function bookSheet(tab, more) {
      const list = words(), all = memory.all(list), T = { due: ['待複習', memory.due(list)], weak: ['常拼錯', memory.weak(list)], way: ['練習中', all.filter(w => w.box < 5).sort((a, b) => b.box - a.box || a.due - b.due)], done: ['已熟記', memory.learned(list)], rest: ['還沒遇到', null] };
      tab = tab || (T.due[1].length ? 'due' : all.length ? 'way' : 'rest'); if (tab === 'rest') { const met = new Set(all.map(w => w.word)); T.rest[1] = list.filter(w => !met.has(w.word)); } more = more || 60; const L = T[tab][1], shown = L.slice(0, more), empty = { due: '今天沒有要複習的字。', weak: '還沒有拼錯過，很厲害。', way: '去打一場，遇到的字會記在這裡。', done: '同一個字隔天再默寫對，慢慢就會到這裡。', rest: '這一級的字全都見過了！' }[tab];
      const note = w => (tab === 'weak' ? `<em>錯 ${w.wrong} 次</em>` : w.box === undefined ? '' : pips(w.box));
      sheet('book', `<div class="panel"><header><h2>單字本</h2>${chip()}<button class="round ${hideZh ? 'on' : ''}" data-go="veil" aria-label="遮住中文">${icon('shadow')}</button>${X}</header><div class="tally"><span><b>${memory.count()}</b>今天</span><span><b>${T.due[1].length}</b>待複習</span><span><b>${T.done[1].length}</b>已熟記</span><span><b>${memory.streak()}</b>連續天</span></div><div class="tabs">${Object.entries(T).map(([k, [n]]) => `<button data-go="tab" data-arg="${k}" class="${k === tab ? 'on' : ''}">${n}</button>`).join('')}</div><div class="scroll"><ul class="wordRows${hideZh ? ' veiled' : ''}">${shown.map(w => line(w, note(w))).join('')}</ul>${L.length ? '' : `<p class="dim empty">${empty}</p>`}${L.length > more ? `<button class="btn" data-go="more">再看 ${Math.min(120, L.length - more)} 字</button>` : ''}</div></div>`,
        { x: back, grade: () => gradeSheet(() => bookSheet()), tab: k => bookSheet(k), say: (w, el) => speak(w, el), veil: () => { hideZh = !hideZh; const at = sheetEl.querySelector('.scroll').scrollTop; bookSheet(tab, more); sheetEl.querySelector('.scroll').scrollTop = at; }, more: () => { const at = sheetEl.querySelector('.scroll').scrollTop; bookSheet(tab, more + 120); sheetEl.querySelector('.scroll').scrollTop = at; } }, { esc: back, nofocus: true, wide: true });
      if (hideZh) sheetEl.querySelectorAll('.wordRows li').forEach(li => { li.addEventListener('click', () => li.classList.toggle('open')); });
    }
    const back = () => { closeSheet(); if (G.mode === 'title') kit.titleMenu(); };
    function speak(w, el) { if (!say(w)) { toast('這台裝置沒有英文語音', 1600); return; } if (el) { el.classList.add('saying'); setTimeout(() => el.classList.remove('saying'), 700); } }

    /* ---------------------------------------------------------------- after a run or a review */
    /** entry: { word, zh, kk, wrong, recalled, step }. What went wrong comes first, then what was climbed, then the rest. */
    function runList(met, title) {
      const L = [...met.values()]; if (!L.length) return ''; L.sort((a, b) => b.wrong - a.wrong || (b.step === 'learned') - (a.step === 'learned') || b.recalled - a.recalled); const bad = L.filter(w => w.wrong).length, up = L.filter(w => w.recalled).length;
      return `<h3>${title || '這趟的單字'}　<small>${L.length} 字${up ? `・默寫 ${up}` : ''}${bad ? `・拼錯 ${bad}` : ''}</small></h3><ul class="wordRows run">${L.slice(0, 24).map(w => line(w, w.wrong ? '<em class="bad">拼錯</em>' : w.step === 'learned' ? '<em class="good">熟記</em>' : w.recalled ? '<em class="good">默寫</em>' : '')).join('')}</ul>`;
    }
    /** Lets the speakers in a sheet of dungeon-play.js work. */
    const saying = { say: (w, el) => speak(w, el) };

    /* ---------------------------------------------------------------- today's review */
    const deck = () => memory.deck(words(), day);
    function reviewState() { const met = memory.all(words()).length, n = memory.due(words()).length, s = memory.streak(); return { ready: met >= 8, due: n, done: memory.reviewed, streak: s, text: memory.reviewed ? '今天完成了' : n ? n + ' 字到期' : Math.min(day, met) + ' 字' }; }

    /* ---------------------------------------------------------------- the whole game, for sale */
    function fullSheet(why, then) {
      const n = Words.size.toLocaleString(), say_ = { land: ['第一區通關！', '前面還有三片大地。解鎖後，這趟冒險從這裡接著走。'], lords: ['這位首領在後面等你', '解鎖後，十八位首領都能直接挑戰。'], '': ['完整版', '一次買斷，永久擁有。'] }[why || ''];
      const go = async f => { const el = sheetEl.querySelector('[data-go=buy]'); if (el) el.disabled = true; const r = await f(); if (r.message) toast(r.message, 3200); if (r.ok) { sfx('win'); kit.regrade(); closeSheet(); if (then) then(); else kit.titleMenu(); } else if (el) el.disabled = false; };
      sheet('full', `<div class="panel full"><ul class="lands">${Engine.REGIONS.map((r, i) => `<li style="background-image:url(assets/dungeon/models/room-${i}a.webp?v=${M.data.v})"><i class="mate" style="${M.portraitStyle(r.boss)}"></i><b>${esc(r.name)}</b></li>`).join('')}</ul><div class="pitch"><small>符文地牢　完整版</small><h2>${say_[0]}</h2><p>${say_[1]}</p><ul class="perks"><li>${icon('route')}<span><b>四片大地</b>全部房間與劇情</span></li><li>${icon('skull')}<span><b>十八位首領</b>與首領試煉</span></li><li>${icon('spell')}<span><b>${n} 字</b>國中、高中、進階</span></li><li>${icon('heart')}<span><b>一次買斷</b>沒有廣告，沒有訂閱</span></li></ul><button class="btn main" data-go="buy">解鎖完整版${Edition.price ? `<em>${esc(Edition.price)}</em>` : ''}</button><div class="row"><button class="btn quiet" data-go="restore">恢復購買</button><button class="btn quiet" data-go="no">先不要</button></div></div></div>`, { buy: () => go(Edition.buy), restore: () => go(Edition.restore), no: () => { closeSheet(); kit.titleMenu(); } }, { esc: () => closeSheet(), solid: false });
    }

    /* ---------------------------------------------------------------- about */
    function aboutSheet(backTo) {
      const app = Edition.standalone, link = (u, t) => `<a class="btn quiet" href="${u}" target="_blank" rel="noopener">${t}</a>`, S = Edition.SITE;
      sheet('about', `<div class="panel"><header><h2>關於</h2>${X}</header><div class="scroll about"><p><b>符文地牢　<span lang="en">Word Relic</span></b>　${esc(kit.version)}</p><p>製作　謝曜仲</p>${Edition.id === 'judge' ? '<p>完整開放，無需購買。</p>' : ''}<h3>分級</h3><p>輔導十二歲級：戀愛交友、不含血腥的打鬥。<br>請注意遊戲時間，避免沉迷。</p><h3>隱私</h3><p>不收集個人資料，沒有廣告和追蹤。${Edition.id === 'app' ? '購買由 Apple 或 Google 處理。' : ''}進度只存在這台裝置裡，刪除${app ? ' App ' : '瀏覽器資料'}就會一起消失。</p>${app && !Edition.open() ? '<div class="row"><button class="btn" data-go="full">完整版</button><button class="btn quiet" data-go="restore">恢復購買</button></div>' : ''}<div class="row">${link(S + 'privacy.html', '隱私權政策')}${link(S + 'support.html', '問題回報')}</div><h3>素材與授權</h3><p>角色、場景、音樂與中文解釋為本作自製。<br>字型　Cinzel、JetBrains Mono、思源宋體、Noto Sans（SIL OFL 1.1）<br>音標　由 The CMU Pronouncing Dictionary 轉換，Copyright © 1993–2015 Carnegie Mellon University<br>單字出現順序參考 ECDICT 詞頻（MIT License）<br>網站的 TOEIC 詞庫來自 kknono668／toeic-vocab-tw，授權創用 CC 姓名標示－相同方式分享 4.0（CC BY-SA 4.0）：<span lang="en">https://creativecommons.org/licenses/by-sa/4.0/</span>。遊戲內分級單字與中文解釋為本作撰寫，未收錄該資料集原文。<br>進階考試詞庫來自 grhliu／wordtyper-vocabularies（MIT）；字根資料來自 WithEnglishWeCan／generated-english-roots-list（MIT）；OpenCC 繁簡轉換資料為 Apache-2.0。</p><details><summary>授權全文</summary><pre id="legal">讀取中…</pre></details></div></div>`, { x: backTo, full: () => fullSheet('', () => aboutSheet(backTo)), restore: async () => { const r = await Edition.restore(); if (r.message) toast(r.message, 3000); if (r.ok) { kit.regrade(); aboutSheet(backTo); } } }, { esc: backTo, nofocus: true });
      const d = sheetEl.querySelector('details'); d.addEventListener('toggle', () => { if (d.open && !d.dataset.got) { d.dataset.got = 1; fetch('assets/dungeon/licenses.txt').then(r => (r.ok ? r.text() : Promise.reject())).then(t => { sheetEl.querySelector('#legal').textContent = t; }, () => { sheetEl.querySelector('#legal').innerHTML = '<a href="assets/dungeon/licenses.txt" target="_blank" rel="noopener">打開授權文件</a>'; }); } });
    }
    return { gradeSheet, bookSheet, runList, saying, deck, reviewState, fullSheet, aboutSheet, say, speak, canSay, words, grade, chip, name, line, notice, pref, savePref };
  };
})(window);
