/* Word Relic — the star chart (星盤): what stays with the player after a run ends.
 *
 * Every finished run pays stardust; stardust lights stars, and each lit star helps every run started afterwards.
 * The save key and the first six stars are the same as in earlier versions, so stars that were already bought stay lit.
 * A run remembers the chart it started with (`metaApplied`), so reloading never changes a run in progress.
 */
(function (root, factory) {
  'use strict';
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.DungeonChart = api;
})(typeof window !== 'undefined' ? window : null, function (root) {
  'use strict';
  const KEY = 'enroot_dungeon_meta_v1', clamp = (v, a, b) => Math.max(a, Math.min(b, v)), whole = v => Math.max(0, Math.floor(Number(v) || 0));
  /** `at` is the star's place on the drawn chart, in percent. */
  const STARS = [
    { id: 'vigor', name: '星辰體魄', icon: 'heart', max: 5, cost: [40, 80, 140, 220, 320], at: [10, 62], say: '生命上限 {v}', val: l => '＋' + l * 6 },
    { id: 'ward', name: '晨星護盾', icon: 'shield', max: 3, cost: [50, 110, 200], at: [19, 34], say: '開場護盾 {v}', val: l => '＋' + l * 5 },
    { id: 'moss', name: '苔衣', icon: 'heal', max: 3, cost: [60, 130, 230], at: [26, 72], say: '每清空一間房，恢復 {v} 生命', val: l => l * 2 },
    { id: 'breath', name: '第二盞燈', icon: 'camp', max: 2, cost: [180, 360], at: [33, 48], say: '每趟復活一次，{v} 生命', val: l => [0, 35, 60][l] + '%' },
    { id: 'stride', name: '第二步', icon: 'dash', max: 1, cost: [280], at: [42, 22], say: '衝刺 ＋1 次', val: () => '' },
    { id: 'intuition', name: '詠唱直覺', icon: 'spell', max: 3, cost: [60, 130, 240], at: [48, 60], say: '完美時限 {v}', val: l => '＋' + l * 12 + '%' },
    { id: 'cadence', name: '致命韻律', icon: 'attack', max: 3, cost: [70, 150, 270], at: [57, 38], say: '完美傷害 {v}', val: l => '＋' + l * 10 + '%' },
    { id: 'ember', name: '奧義餘溫', icon: 'signature', max: 3, cost: [80, 160, 280], at: [63, 74], say: '開場奧義 {v}', val: l => l * 12 + '%' },
    { id: 'favor', name: '字根親和', icon: 'star', max: 3, cost: [90, 190, 320], at: [71, 52], say: '稀有祝福機率 {v}', val: l => '＋' + l * 5 + '%' },
    { id: 'dice', name: '命運之骰', icon: 'dice', max: 3, cost: [70, 140, 240], at: [79, 26], say: '每趟免費重抽 {v} 次', val: l => l },
    { id: 'purse', name: '旅費錦囊', icon: 'gold', max: 3, cost: [35, 80, 150], at: [84, 66], say: '起始金幣 {v}', val: l => '＋' + l * 20 },
    { id: 'tonic', name: '藥師的饋贈', icon: 'potion', max: 2, cost: [90, 220], at: [92, 42], say: '起始藥水 {v}', val: l => '＋' + l }
  ];
  const LINES = [['vigor', 'ward'], ['vigor', 'moss'], ['moss', 'breath'], ['ward', 'breath'], ['ward', 'stride'], ['breath', 'intuition'], ['stride', 'cadence'], ['intuition', 'cadence'], ['intuition', 'ember'], ['cadence', 'favor'], ['ember', 'favor'], ['cadence', 'dice'], ['favor', 'purse'], ['dice', 'tonic'], ['purse', 'tonic']];
  const star = id => STARS.find(s => s.id === id);
  /** What a star does at level `l`; with `next`, what one more step would change. */
  const describe = (id, l, next) => { const s = star(id); return s.say.replace('{v}', next && l < s.max ? `${s.val(l)} → ${s.val(l + 1)}` : s.val(l)); };

  function clean(m) {
    if (!m || typeof m !== 'object' || Array.isArray(m)) m = {}; const levels = {}, had = m.levels && typeof m.levels === 'object' ? m.levels : {}, best = m.best && typeof m.best === 'object' ? m.best : {};
    for (const s of STARS) { const l = clamp(whole(had[s.id]), 0, s.max); if (l) levels[s.id] = l; }
    return { v: 1, stardust: whole(m.stardust), total: whole(m.total), runs: whole(m.runs), levels, best: { nodes: whole(best.nodes), perfect: whole(best.perfect), combo: whole(best.combo) }, awarded: Array.isArray(m.awarded) ? m.awarded.map(String).slice(-30) : [] };
  }
  function load() { try { return clean(JSON.parse(root.localStorage.getItem(KEY))); } catch (e) { return clean(null); } }
  function save(m) { try { root.localStorage.setItem(KEY, JSON.stringify(m)); return true; } catch (e) { return false; } }
  const level = (m, id) => (m && m.levels && m.levels[id]) || 0, cost = (m, id) => { const s = star(id), l = level(m, id); return !s || l >= s.max ? null : s.cost[l]; };
  /** Reads again before spending, so a second tab can never spend the same stardust twice. */
  function buy(id) { const m = load(), c = cost(m, id); if (c === null) return { ok: false, message: '已經全亮', chart: m }; if (m.stardust < c) return { ok: false, message: `還差 ${c - m.stardust} 星塵`, chart: m }; m.stardust -= c; m.levels[id] = level(m, id) + 1; return save(m) ? { ok: true, message: star(id).name + ' 亮了一格', chart: m } : { ok: false, message: '這個瀏覽器不允許儲存，星盤沒有改變。', chart: load() }; }
  const affordable = m => STARS.some(s => { const c = cost(m, s.id); return c !== null && c <= m.stardust; });

  /** Gives a run that is about to start everything the chart holds. Runs in progress are never touched. */
  function applyTo(run, m) {
    m = m || load(); if (!run || !run.player || run.metaApplied) return run; const on = {}; for (const s of STARS) on[s.id] = level(m, s.id);
    run.player.maxHp += on.vigor * 6; run.player.hp += on.vigor * 6; run.player.gold += on.purse * 20; if (on.tonic) { const potion = run.inventory.find(i => i.id === 'potion'); if (potion) potion.count += on.tonic; } run.metaApplied = on; return run;
  }
  const of = (run, id) => (run && run.metaApplied && Number(run.metaApplied[id])) || 0;

  const keyOf = run => String(run.seed) + (run.practice ? ':p' : '');
  /** What a finished run is worth: how far it went, whom it beat and how well the words were typed. */
  function worth(run) { const s = run.stats || {}, won = run.status === 'won', nodes = whole(run.completedNodes); let n = nodes * 6 + whole(s.bossesDefeated) * 30 + whole(s.npcBossesDefeated) * 15 + whole(s.correct) + whole(s.fastCasts) + (won ? 60 : 0); if (run.practice) n /= 2; return Math.max(won ? 30 : 5, Math.round(n)); }
  /** Pays a finished run once, however often its last screen is opened. */
  function award(run) {
    const m = load(), key = keyOf(run), dust = worth(run), s = run.stats || {}, records = []; if (m.awarded.includes(key)) return { dust: 0, records, chart: m, again: true };
    m.stardust += dust; m.total += dust; m.runs += 1; m.awarded.push(key); m.awarded = m.awarded.slice(-30); const nodes = whole(run.completedNodes), perfect = whole(s.fastCasts), combo = whole(s.maxCombo);
    if (nodes > m.best.nodes) { m.best.nodes = nodes; records.push('最遠房間'); } if (perfect > m.best.perfect) { m.best.perfect = perfect; records.push('完美詠唱'); } if (combo > m.best.combo) { m.best.combo = combo; records.push('最高連擊'); }
    return { dust: save(m) ? dust : 0, records, chart: m, again: false };
  }
  /** Stardust that was not won in a run: today's review pays a little. */
  function gift(n) { const m = load(); m.stardust += whole(n); m.total += whole(n); return save(m) ? whole(n) : 0; }
  return { KEY, STARS, LINES, gift, describe, load, clean, level, cost, buy, affordable, applyTo, of, worth, award };
});
