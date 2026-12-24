/* Word Relic — blessings of the word roots.
 *
 * Eight patrons, each the spirit of one Latin or Greek root. Every blessing is named after an English word
 * grown from that root, so picking a build also teaches the family. A blessing sits in one of four slots
 * (spell, rune, dash, arcana) or is passive; duos need blessings from both patrons.
 * State on the run:  run.boons = [{id, r, lv}]   run.mods = [id]
 */
(function (root, factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.DungeonBoons = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const RARITY = [
    { id: 0, name: '普通', color: '#cfd8e6' }, { id: 1, name: '稀有', color: '#7cc4ff' },
    { id: 2, name: '史詩', color: '#c79bff' }, { id: 3, name: '傳說', color: '#ffb45e' }
  ];
  const SLOTS = {
    cast: { name: '咒語', hint: '改變每一次拼字命中的效果' }, rune: { name: '符文技', hint: '改變符文技' },
    dash: { name: '衝刺', hint: '改變衝刺' }, ult: { name: '奧義', hint: '改變入場卡奧義' }, pass: { name: '被動', hint: '持續生效' }, duo: { name: '合體', hint: '兩位字根共同的祝福' }
  };
  const PATRONS = {
    ignis: { id: 'ignis', name: '伊格妮絲', latin: 'IGNIS', title: '火之根', root: 'ign', meaning: '火', kin: ['ignite 點燃', 'ignition 點火', 'igneous 火成的'], color: '#ff8b4d', dark: '#5a1d14', icon: 'fire', bust: 'ignis',
      lines: ['火不會問字怎麼拼，它只問你敢不敢念出來。', '把這個字燒進牠們的記憶裡。', '你的咒語還不夠燙。我來。'] },
    unda: { id: 'unda', name: '昂妲', latin: 'UNDA', title: '浪之根', root: 'und', meaning: '波浪', kin: ['undulate 起伏', 'abundant 豐沛的', 'surround 環繞'], color: '#58b9ff', dark: '#123a63', icon: 'wave', bust: 'unda',
      lines: ['潮水來的時候，誰都得往後退。', '深呼吸。讓字像水一樣流出來。', '跌倒了？浪會把你扶起來的。'] },
    lumen: { id: 'lumen', name: '露門', latin: 'LUMEN', title: '光之根', root: 'lum / luc', meaning: '光', kin: ['illuminate 照亮', 'lucid 清晰的', 'translucent 半透明的'], color: '#ffe08a', dark: '#5a4616', icon: 'light', bust: 'lumen',
      lines: ['看清楚每一個字母，黑暗就沒有地方躲。', '完美，不是不犯錯，是每次都看得更清楚。', '我替你標好了。出手吧。'] },
    umbra: { id: 'umbra', name: '翁布拉', latin: 'UMBRA', title: '影之根', root: 'umbr', meaning: '陰影', kin: ['umbrella 雨傘', 'penumbra 半影', 'somber 陰鬱的'], color: '#a98bff', dark: '#2a1c52', icon: 'shadow', bust: 'umbra',
      lines: ['有光的地方我就在。不用謝。', '牠們忘記的名字，都在我這裡。', '借一點血……會還的。大概。'] },
    astra: { id: 'astra', name: '阿絲特菈', latin: 'ASTRA', title: '星之根', root: 'astr / stell', meaning: '星辰', kin: ['astronomy 天文學', 'constellation 星座', 'disaster 災難'], color: '#ff9fd0', dark: '#4c1f47', icon: 'star', bust: 'astra',
      lines: ['許願吧。我負責讓它掉下來。', '「災難」這個字，原本是說星星站錯了位置喔。', '一顆不夠？那就下一場雨。'] },
    tempus: { id: 'tempus', name: '騰普斯', latin: 'TEMPUS', title: '時之根', root: 'temp / chron', meaning: '時間', kin: ['temporary 暫時的', 'contemporary 同時代的', 'chronicle 編年史'], color: '#7fe3cf', dark: '#14463f', icon: 'time', bust: 'tempus',
      lines: ['別急。急的是他們。', '你剛剛打錯的那個字，我幫你倒回去了。', '每一秒都有價錢，今天算你便宜。'] },
    terra: { id: 'terra', name: '泰菈', latin: 'TERRA', title: '地之根', root: 'terr', meaning: '土地', kin: ['territory 領土', 'terrain 地形', 'terrace 階地'], color: '#d8b071', dark: '#4a3214', icon: 'earth', bust: 'terra',
      lines: ['站穩。剩下的交給我。', '山不說話，可是沒有人推得動山。', '你站的這塊地，現在是你的了。'] },
    vox: { id: 'vox', name: '沃克絲', latin: 'VOX', title: '聲之根', root: 'voc / vok', meaning: '聲音', kin: ['vocabulary 字彙', 'evoke 喚起', 'advocate 擁護'], color: '#a6f28f', dark: '#1f4a22', icon: 'voice', bust: 'vox',
      lines: ['大聲一點！我要最後一排也聽得到！', '一個字說一次是咒語，說三次就是歌。', '你有沒有發現，你的字開始有節奏了？'] }
  };
  /* v: value by rarity, up: added per extra level. {v} in the text is replaced by the current value. */
  const L = [
    // --- Ignis -------------------------------------------------------------------------------------
    ['ignite', 'ignis', 'cast', 'Ignite', '引燃', [4, 6, 8, 11], 2, '咒語命中附加燃燒，3 秒內每秒造成 {v} 點傷害，可疊加 3 層。'],
    ['pyre', 'ignis', 'dash', 'Pyre', '火徑', [6, 8, 11, 15], 3, '衝刺留下燃燒的路徑，每 0.4 秒灼傷 {v} 點。'],
    ['inflame', 'ignis', 'rune', 'Inflame', '炎環', [45, 65, 90, 120], 20, '符文技傷害提高 {v}%，並點燃所有命中的敵人。'],
    ['conflagrate', 'ignis', 'ult', 'Conflagrate', '焚天', [28, 38, 50, 66], 12, '奧義落下時追加五道火柱，每道造成 {v} 點傷害。'],
    ['fervor', 'ignis', 'pass', 'Fervor', '熱望', [15, 20, 26, 34], 6, '對燃燒中的敵人，咒語傷害提高 {v}%。'],
    ['incendiary', 'ignis', 'pass', 'Incendiary', '爆燃', [18, 26, 36, 50], 9, '敵人倒下時爆炸，對周圍造成 {v} 點傷害。'],
    // --- Unda --------------------------------------------------------------------------------------
    ['inundate', 'unda', 'cast', 'Inundate', '湧浪', [6, 9, 13, 18], 4, '咒語命中推開敵人並追加 {v} 點傷害；撞上牆壁或同伴時再受一次。'],
    ['undulate', 'unda', 'dash', 'Undulate', '踏浪', [12, 17, 23, 31], 6, '衝刺捲起浪花，造成 {v} 點傷害、推開敵人並沖散飛彈。'],
    ['redound', 'unda', 'rune', 'Redound', '回潮', [8, 11, 15, 20], 4, '符文技把範圍內的飛彈反射回去，每顆造成 {v} 點傷害。'],
    ['deluge', 'unda', 'ult', 'Deluge', '洪流', [16, 22, 30, 40], 8, '施放奧義後恢復 {v} 點生命，並把全場敵人沖向牆邊。'],
    ['abundant', 'unda', 'pass', 'Abundant', '豐沛', [5, 7, 10, 14], 3, '每清空一間房恢復 {v} 點生命。'],
    ['surround', 'unda', 'pass', 'Surround', '環流', [20, 30, 42, 56], 10, '水環繞身，每 9 秒擋下一次攻擊；破裂時造成 {v} 點傷害。'],
    // --- Lumen -------------------------------------------------------------------------------------
    ['illuminate', 'lumen', 'cast', 'Illuminate', '照明', [24, 34, 46, 62], 12, '咒語命中刻下光印，第 3 枚引爆，造成 {v} 點傷害。'],
    ['luster', 'lumen', 'dash', 'Luster', '流光', [35, 50, 70, 95], 18, '衝刺後 2.5 秒內，下一發咒語必定爆擊，且爆擊傷害再加 {v}%。'],
    ['luminary', 'lumen', 'rune', 'Luminary', '曜斑', [1.2, 1.6, 2.1, 2.8], 0.4, '符文技的強光使敵人暈眩 {v} 秒。'],
    ['elucidate', 'lumen', 'ult', 'Elucidate', '洞明', [30, 40, 54, 72], 14, '奧義命中的敵人立刻引爆光印，追加 {v} 點傷害。'],
    ['lucid', 'lumen', 'pass', 'Lucid', '澄明', [12, 17, 23, 30], 5, '完美詠唱的爆擊率提高 {v}%。'],
    ['translucent', 'lumen', 'pass', 'Translucent', '透光', [8, 11, 15, 20], 3, '有 {v}% 機率讓攻擊穿過你的身體。'],
    // --- Umbra -------------------------------------------------------------------------------------
    ['somber', 'umbra', 'cast', 'Somber', '暗蝕', [7, 10, 14, 19], 4, '咒語命中追加 {v} 點暗影傷害；目標生命低於一半時加倍。'],
    ['penumbra', 'umbra', 'dash', 'Penumbra', '半影', [22, 31, 42, 56], 10, '衝刺留下影分身引開敵人，1.4 秒後爆開，造成 {v} 點傷害。'],
    ['adumbrate', 'umbra', 'rune', 'Adumbrate', '聚影', [30, 45, 62, 84], 15, '符文技把敵人拉到身邊，傷害提高 {v}%。'],
    ['nocturne', 'umbra', 'ult', 'Nocturne', '夜曲', [14, 18, 23, 30], 5, '奧義直接處決生命低於 {v}% 的一般敵人；對首領改為追加等量的已損生命傷害。'],
    ['umbrage', 'umbra', 'pass', 'Umbrage', '慍影', [20, 28, 38, 52], 10, '受到傷害時，影刃向四周反擊 {v} 點。'],
    ['sanguine', 'umbra', 'pass', 'Sanguine', '汲血', [2, 3, 4, 6], 1, '每擊倒一名敵人恢復 {v} 點生命。'],
    // --- Astra -------------------------------------------------------------------------------------
    ['stellar', 'astra', 'cast', 'Stellar', '星芒', [9, 13, 18, 24], 5, '咒語命中後迸出星彈，追擊另一名敵人，造成 {v} 點傷害。'],
    ['asterism', 'astra', 'dash', 'Asterism', '星群', [13, 18, 25, 34], 7, '衝刺時在身邊落下三顆流星，每顆 {v} 點傷害。'],
    ['disaster', 'astra', 'rune', 'Disaster', '星禍', [16, 22, 30, 40], 8, '符文技再召來五顆隕星，每顆造成 {v} 點傷害。'],
    ['astronomy', 'astra', 'ult', 'Astronomy', '天文', [14, 19, 26, 35], 7, '奧義化為十二顆星，各自尋找敵人，每顆 {v} 點傷害。'],
    ['consider', 'astra', 'pass', 'Consider', '觀星', [16, 23, 31, 42], 8, '每 6 秒有一顆星落在最近的敵人頭上，造成 {v} 點傷害。'],
    ['stellify', 'astra', 'pass', 'Stellify', '列宿', [14, 19, 25, 33], 6, '場上有三名以上敵人時，所有傷害提高 {v}%。'],
    // --- Tempus ------------------------------------------------------------------------------------
    ['temporize', 'tempus', 'cast', 'Temporize', '遲滯', [24, 30, 37, 46], 6, '咒語命中使敵人緩慢 {v}%，持續 2.5 秒；出招也會變慢。'],
    ['synchronize', 'tempus', 'dash', 'Synchronize', '同步', [0.5, 0.7, 0.95, 1.3], 0.2, '用衝刺閃過攻擊時，時間多停滯 {v} 秒，並返還一次衝刺。'],
    ['anachronism', 'tempus', 'rune', 'Anachronism', '錯時', [22, 30, 38, 48], 6, '符文技冷卻縮短 {v}%，命中的敵人出招中斷。'],
    ['contemporary', 'tempus', 'ult', 'Contemporary', '同刻', [1.6, 2.1, 2.7, 3.4], 0.4, '奧義使全場時間停止 {v} 秒，只有你能動。'],
    ['chronicle', 'tempus', 'pass', 'Chronicle', '編年', [7, 9, 12, 16], 3, '連續命中同一個敵人，每次傷害多 {v}%，最多疊 5 次。'],
    ['extempore', 'tempus', 'pass', 'Extempore', '即興', [40, 55, 72, 95], 15, '每第 5 次施法，時間倒回，以 {v}% 威力再放一次。'],
    // --- Terra -------------------------------------------------------------------------------------
    ['terrace', 'terra', 'cast', 'Terrace', '疊壘', [3, 4, 6, 8], 1, '咒語命中獲得 {v} 點護盾（此效果最多累積 45）。'],
    ['subterranean', 'terra', 'dash', 'Subterranean', '地脈', [20, 28, 38, 52], 10, '衝刺終點竄出岩刺，造成 {v} 點傷害並大幅累積架勢。'],
    ['terrain', 'terra', 'rune', 'Terrain', '地形', [10, 14, 19, 26], 5, '符文技掀起岩環，獲得 {v} 點護盾，並擋下飛彈 1.5 秒。'],
    ['inter', 'terra', 'ult', 'Inter', '埋葬', [36, 48, 64, 86], 16, '奧義使大地裂開，對地面敵人追加 {v} 點傷害並使其跪倒。'],
    ['territory', 'terra', 'pass', 'Territory', '領地', [12, 16, 21, 28], 4, '受到的傷害降低 {v}%；護盾存在時加倍。'],
    ['mediterranean', 'terra', 'pass', 'Mediterranean', '環地', [14, 19, 26, 35], 6, '有護盾時，咒語傷害提高 {v}%。'],
    // --- Vox ---------------------------------------------------------------------------------------
    ['evoke', 'vox', 'cast', 'Evoke', '迴響', [7, 10, 14, 19], 4, '咒語命中後，聲波彈向附近兩名敵人，各造成 {v} 點傷害。'],
    ['provoke', 'vox', 'dash', 'Provoke', '激音', [16, 22, 30, 41], 8, '衝刺起點與終點各爆出一圈音波，造成 {v} 點傷害並擊退。'],
    ['vociferous', 'vox', 'rune', 'Vociferous', '喧嘩', [6, 8, 11, 15], 3, '符文技連放三圈，後兩圈各造成 {v} 點傷害加上目前連擊數。'],
    ['convoke', 'vox', 'ult', 'Convoke', '召喚合唱', [30, 40, 52, 68], 12, '奧義後 7 秒內，每次施法都有回聲以 {v}% 威力重複。'],
    ['advocate', 'vox', 'pass', 'Advocate', '擁護', [2, 2.6, 3.4, 4.5], 0.8, '每一層連擊使傷害多 {v}%，最多 20 層。'],
    ['revoke', 'vox', 'pass', 'Revoke', '撤回', [7, 5.5, 4, 2.6], -0.8, '打錯字不會中斷連擊與完美，每 {v} 秒生效一次。'],
    // --- Duos --------------------------------------------------------------------------------------
    ['vapor', ['ignis', 'unda'], 'duo', 'Vapor', '蒸騰', [30], 12, '推開燃燒中的敵人時爆出蒸氣，造成 {v} 點傷害並使周圍敵人失明。'],
    ['chiaroscuro', ['lumen', 'umbra'], 'duo', 'Chiaroscuro', '明暗', [12], 3, '光印引爆時，處決生命低於 {v}% 的一般敵人；對首領傷害加倍。'],
    ['calendar', ['astra', 'tempus'], 'duo', 'Calendar', '星曆', [18], 8, '每顆落星命中時，衝刺與符文技冷卻縮短 0.4 秒，並追加 {v} 點傷害。'],
    ['magma', ['ignis', 'terra'], 'duo', 'Magma', '岩漿', [12], 5, '岩刺與符文技在地上留下岩漿 4 秒，每 0.4 秒灼傷 {v} 點。'],
    ['chorus', ['vox', 'astra'], 'duo', 'Chorus', '和聲', [2], 1, '星彈與聲波會再多彈跳 {v} 次。'],
    ['tide', ['unda', 'tempus'], 'duo', 'Tide', '潮時', [40], 15, '被緩慢的敵人推得更遠，撞擊傷害提高 {v}%，並倒地 1 秒。'],
    ['soliloquy', ['umbra', 'vox'], 'duo', 'Soliloquy', '獨白', [35], 12, '場上只剩一名敵人時，你的傷害提高 {v}%。'],
    ['lantern', ['lumen', 'terra'], 'duo', 'Lantern', '燈塔', [6], 2, '完美詠唱時獲得 {v} 點護盾，並照亮目標，使其受到的傷害提高 12%。']
  ];
  const BOONS = {};
  for (const [id, p, slot, word, zh, v, up, text] of L) BOONS[id] = { id, patron: Array.isArray(p) ? p[0] : p, pair: Array.isArray(p) ? p : null, slot, word, zh, v, up, text };

  /* The staff itself, reforged. One of each. */
  const MODS = {
    duplex: { id: 'duplex', name: '雙重詠唱', word: 'Duplex', text: '每次施法射出兩發，各為 62% 威力。' },
    polysyllable: { id: 'polysyllable', name: '長詞共鳴', word: 'Polysyllable', text: '七個字母以上的單字，傷害提高 55%。' },
    staccato: { id: 'staccato', name: '短音連擊', word: 'Staccato', text: '四個字母以下的單字，傷害提高 30%，並立刻縮短衝刺冷卻 0.5 秒。' },
    perforate: { id: 'perforate', name: '貫穿', word: 'Perforate', text: '咒語貫穿目標，對後方一直線的敵人造成 70% 傷害。' },
    splash: { id: 'splash', name: '濺射', word: 'Splash', text: '咒語在目標處炸開，對周圍敵人造成 45% 傷害。' },
    fragment: { id: 'fragment', name: '碎字', word: 'Fragment', text: '拼字時每個字母射出的火花，傷害變成三倍。' },
    tempo: { id: 'tempo', name: '輕杖', word: 'Tempo', text: '詠唱時不再減速，移動速度提高 12%。' },
    sprint: { id: 'sprint', name: '雙翼靴', word: 'Sprint', text: '衝刺多一次。' },
    resonate: { id: 'resonate', name: '共鳴晶核', word: 'Resonate', text: '符文技範圍擴大 35%，傷害提高 40%。' },
    signature: { id: 'signature', name: '落款', word: 'Signature', text: '奧義充能快 40%。' },
    breaker: { id: 'breaker', name: '破城杖首', word: 'Breaker', text: '累積架勢的速度提高 50%；處決傷害提高 30%。' },
    eraser: { id: 'eraser', name: '橡皮擦', word: 'Eraser', text: '拼字途中，每個字母擦掉一顆靠近你的飛彈。' }
  };

  const list = run => (run && Array.isArray(run.boons) ? run.boons : []);
  const get = (run, id) => list(run).find(b => b.id === id) || null;
  const has = (run, id) => !!get(run, id);
  const hasMod = (run, id) => !!(run && Array.isArray(run.mods) && run.mods.includes(id));
  const round = n => Math.round(n * 100) / 100;
  function valueOf(id, r, lv) { const d = BOONS[id]; if (!d) return 0; const v = d.v[Math.min(r || 0, d.v.length - 1)] + d.up * ((lv || 1) - 1); return round(id === 'revoke' ? Math.max(1.2, v) : v); }
  const value = (run, id) => { const b = get(run, id); return b ? valueOf(id, b.r, b.lv) : 0; };
  const describe = (id, r, lv) => (BOONS[id] ? BOONS[id].text.replace('{v}', String(valueOf(id, r, lv))) : '');
  const bySlot = (run, slot) => list(run).find(b => BOONS[b.id] && BOONS[b.id].slot === slot) || null;
  const patronsOf = run => new Set(list(run).flatMap(b => (BOONS[b.id] ? BOONS[b.id].pair || [BOONS[b.id].patron] : [])));

  function rollRarity(run, random, luck) {
    const x = random() - (luck || 0) * 0.16 - Math.min(0.1, (run.region || 0) * 0.03);
    return x < 0.03 ? 3 : x < 0.14 ? 2 : x < 0.42 ? 1 : 0;
  }
  /** Three choices from one patron. Slots you have not filled come first; an occupied slot is offered as an exchange. */
  function offer(run, patron, random, luck) {
    const mine = Object.values(BOONS).filter(b => b.slot !== 'duo' && b.patron === patron), out = [], owned = id => get(run, id);
    const fresh = mine.filter(b => !owned(b.id)), open = fresh.filter(b => b.slot === 'pass' || !bySlot(run, b.slot)), swap = fresh.filter(b => b.slot !== 'pass' && bySlot(run, b.slot));
    const take = pool => { if (!pool.length) return null; const i = Math.floor(random() * pool.length); return pool.splice(i, 1)[0]; };
    // The spell slot decides a build, so an empty one is always on the table.
    const first = open.findIndex(b => b.slot === 'cast'); if (first >= 0) out.push(open.splice(first, 1)[0]);
    const duo = Object.values(BOONS).filter(b => b.slot === 'duo' && b.pair.includes(patron) && !owned(b.id)).filter(b => { const have = patronsOf(run); return b.pair.every(p => p === patron ? have.has(p) || list(run).length > 2 : have.has(p)); });
    if (duo.length && random() < 0.42 + (luck || 0) * 0.2) out.push(take(duo));
    while (out.length < 3) { const next = (random() < 0.22 && swap.length ? take(swap) : null) || take(open) || take(swap); if (!next) break; out.push(next); }
    const choices = out.map(b => {
      const old = b.slot === 'pass' || b.slot === 'duo' ? null : bySlot(run, b.slot);
      const r = b.slot === 'duo' ? 0 : Math.min(3, Math.max(rollRarity(run, random, luck), old ? Math.min(3, old.r + 1) : 0));
      return { kind: 'boon', id: b.id, r, lv: 1, replaces: old ? old.id : null };
    });
    // Everything taken already: grow what is there.
    for (const b of list(run)) { if (choices.length >= 3) break; if (BOONS[b.id] && (BOONS[b.id].patron === patron)) choices.push({ kind: 'level', id: b.id, r: b.r, lv: b.lv + 1 }); }
    return shuffle(choices, random).slice(0, 3);
  }
  function shuffle(a, random) { const l = a.slice(); for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; }
  /** Crystals raise something you own by one level. */
  function crystals(run, random) { return shuffle(list(run).filter(b => BOONS[b.id]), random).slice(0, 3).map(b => ({ kind: 'level', id: b.id, r: b.r, lv: b.lv + 1 })); }
  function forge(run, random) { const have = new Set(run.mods || []); return shuffle(Object.keys(MODS).filter(id => !have.has(id)), random).slice(0, 3).map(id => ({ kind: 'mod', id })); }
  function take(run, choice) {
    if (!run || !choice) return false;
    if (choice.kind === 'mod') { run.mods = (run.mods || []).filter(id => id !== choice.id).concat(choice.id); return true; }
    run.boons = list(run).slice();
    if (choice.kind === 'level') { const b = run.boons.find(x => x.id === choice.id); if (!b) return false; run.boons[run.boons.indexOf(b)] = { ...b, lv: b.lv + 1 }; return true; }
    if (!BOONS[choice.id] || has(run, choice.id)) return false;
    const slot = BOONS[choice.id].slot;
    if (slot !== 'pass' && slot !== 'duo') run.boons = run.boons.filter(b => !BOONS[b.id] || BOONS[b.id].slot !== slot);
    run.boons.push({ id: choice.id, r: choice.r || 0, lv: choice.lv || 1 }); return true;
  }
  /** Drop anything a hand-edited or future save might contain that this version does not know. */
  function normalize(run) {
    if (!run) return run;
    const seen = new Set();
    const known = (table, id) => typeof id === 'string' && Object.prototype.hasOwnProperty.call(table, id);
    run.boons = list(run).filter(b => b && known(BOONS, b.id) && !seen.has(b.id) && seen.add(b.id)).map(b => ({ id: b.id, r: Math.max(0, Math.min(3, Math.floor(b.r) || 0)), lv: Math.max(1, Math.min(9, Math.floor(b.lv) || 1)) }));
    run.mods = Array.isArray(run.mods) ? [...new Set(run.mods)].filter(id => known(MODS, id)) : [];
    return run;
  }
  return { RARITY, SLOTS, PATRONS, BOONS, MODS, get, has, hasMod, value, valueOf, describe, bySlot, patronsOf, offer, crystals, forge, take, normalize };
});
