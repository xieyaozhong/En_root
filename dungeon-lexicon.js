/* Word Relic — the words that become spells.
 *
 * Level 1 words are three or four letters, level 2 five or six, level 3 seven to nine, level 4 ten and up.
 * The words themselves live in dungeon-words.js, in three grades; a run plays one grade, commonest words first.
 * Cards the player owns join the pool of their own length, so a card you own turns up on the battlefield.
 * `deal()` hands out words so that no two targets in sight start with the same letter: one key press is
 * always enough to choose who to aim at. With `weigh`, words the player should meet now come up more often.
 */
(function (root, factory) {
  'use strict';
  const node = typeof module === 'object' && module.exports, api = factory(root, node ? require('./dungeon-words.js') : root.DungeonWords);
  if (node) module.exports = api;
  if (root) root.DungeonLexicon = api;
})(typeof window !== 'undefined' ? window : globalThis, function (root, Words) {
  'use strict';
  const levelOf = word => (word.length <= 4 ? 0 : word.length <= 6 ? 1 : word.length <= 9 ? 2 : 3);
  const sorted = words => { const out = [[], [], [], []]; for (const w of words) out[levelOf(w.word)].push(w); return out; };
  const LEVELS = sorted(Words.GRADES.flatMap(g => g.words));

  /** Pools for one expedition: the words of one grade (all of them without `grade`), and the cards the player owns.
   *  `most` keeps only the commonest words of the grade: the free part of the app. */
  function pools(cards, grade, most) {
    const g = Words.GRADES[grade], out = sorted(g ? g.words.slice(0, most || g.words.length) : Words.GRADES.flatMap(x => x.words)), at = new Map(out.flatMap((list, l) => list.map((w, i) => [w.word, [l, i]])));
    for (const c of cards || []) {
      const word = c && String(c.word || '').toLowerCase(); if (!/^[a-z]{3,14}$/.test(word)) continue;
      const known = Words.get(word), entry = { word, zh: c.zh || known && known.zh || '', kk: known ? known.kk : '', card: true, root: c.root || '' }, spot = at.get(word);
      if (spot) out[spot[0]][spot[1]] = entry; else { at.set(word, [levelOf(word), out[levelOf(word)].length]); out[levelOf(word)].push(entry); }
    }
    return out;
  }

  /**
   * Picks a word for a new target.
   * options: level (0-3), taken (Set of first letters in use), avoid (Set of letters bound to movement keys),
   *          recent (array of words used lately, newest last), random (() => 0..1), weigh (entry => 0 or more)
   */
  function deal(pool, options) {
    const o = options || {}, random = o.random || Math.random, taken = o.taken || new Set(), avoid = o.avoid || new Set(), recent = new Set(o.recent || []);
    let level = Math.max(0, Math.min(3, Math.round(o.level || 0)));
    if (o.weigh) {
      // What the player should meet now: this length first, then its neighbours, before anything else is tried.
      for (const l of [level, level + 1, level - 1, level + 2, level - 2]) {
        if (!pool[l]) continue; let sum = 0; const open = [];
        for (const w of pool[l]) { const k = w.word[0]; if (taken.has(k) || avoid.has(k) || recent.has(w.word)) continue; const v = o.weigh(w); if (v > 0) { sum += v; open.push([w, sum]); } }
        if (open.length < 3 && l === level) continue; if (!open.length) continue;
        const at = random() * sum; return (open.find(e => at < e[1]) || open[open.length - 1])[0];
      }
    }
    for (let pass = 0; pass < 5; pass++) {
      const list = pool[level]; if (!list.length) { level = (level + 1) % 4; continue; } const start = Math.floor(random() * list.length), stride = list.length % 37 ? 37 : 41;
      for (let i = 0; i < list.length; i++) {
        // A co-prime stride visits the whole list once in a scattered order.
        const w = list[(start + i * stride) % list.length], k = w.word[0];
        if (pass < 4 && (taken.has(k) || recent.has(w.word))) continue;
        if (pass < 3 && avoid.has(k)) continue;
        return w;
      }
      if (pass === 0) level = Math.min(3, level + 1); else if (pass === 1) level = Math.max(0, level - 2);
    }
    return pool.find(l => l.length)[0];
  }

  /** True when every key that fits next still leaves a way to finish: "ey|e" would strand a player who starts "eye" with "e". */
  function solvable(word, parts) {
    const list = [...new Set(parts)], seen = new Set(), queue = [word];
    while (queue.length) { const rest = queue.pop(); if (!rest || seen.has(rest)) continue; seen.add(rest); const next = list.filter(p => rest.startsWith(p)); if (!next.length) return false; for (const p of next) queue.push(rest.slice(p.length)); }
    return true;
  }
  /** No key on a phone may read like this. */
  const RUDE = /^(ass|arse|anal|anus|bitch|boob|butt|cock|coon|crap|cum|cunt|dick|dyke|fag|fuc|fuk|gook|homo|jap|jew|kike|nazi|nig|nigg|penis|piss|poo|poop|porn|puss|rap|rape|sex|shit|slut|spic|suck|tit|tits|turd|wank|whor)$/;
  const splits = new Map();
  /** Splits a word into at most four touch keys, as even as it can while never leading to a dead end. */
  function chunks(word) {
    const s = String(word || '').toLowerCase(), n = s.length; if (!n) return []; if (splits.has(s)) return splits.get(s).slice();
    const parts = n <= 3 ? Math.min(n, 2) : n <= 6 ? 3 : 4, cut = sizes => { let at = 0; return sizes.map(z => s.slice(at, at += z)); }, even = []; let left = n;
    for (let i = 0; i < parts; i++) { const size = Math.ceil(left / (parts - i)); even.push(size); left -= size; }
    let out = cut(even);
    if (!solvable(s, out) || out.some(p => RUDE.test(p))) {
      const top = even[0] + 1, all = []; (function grow(list, rest) { if (list.length === parts - 1) { if (rest >= 1 && rest <= top) all.push([...list, rest]); return; } for (let z = 1; z <= Math.min(top, rest - 1); z++) grow([...list, z], rest - z); })([], n);
      const cost = z => z.reduce((t, v, i) => t + (v - n / parts) ** 2 * 4 + Math.abs(v - even[i]), 0); all.sort((x, y) => cost(x) - cost(y)); const good = all.find(z => solvable(s, cut(z)) && !cut(z).some(p => RUDE.test(p))); if (good) out = cut(good);
    }
    splits.set(s, out); return out.slice();
  }
  /** Same keys in a scrambled but stable order; repeated pieces share one key. */
  function keys(word) {
    const list = [...new Set(chunks(word))]; if (list.length < 2) return list;
    let h = 7; for (const ch of word) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    const turn = 1 + h % (list.length - 1), mixed = list.slice(turn).concat(list.slice(0, turn));
    if (h & 8 && mixed.length > 2) mixed.reverse();
    return mixed[0] === list[0] ? mixed.slice(1).concat(mixed[0]) : mixed;
  }
  /** Keys that look right and are not, for a word spelled from memory: the slips learners really make. None of them occurs
   *  anywhere in the word, so a wrong key can never be taken for a right one. */
  const SWAPS = [['ie', 'ei'], ['ei', 'ie'], ['ea', 'ee'], ['ee', 'ea'], ['ai', 'ay'], ['ou', 'ow'], ['ow', 'ou'], ['oo', 'ou'], ['ph', 'f'], ['ck', 'k'], ['sh', 'ch'], ['ch', 'sh'], ['th', 't'], ['wh', 'w'], ['gh', 'g'], ['qu', 'kw'], ['ti', 'si'], ['si', 'ti'], ['ci', 'si'], ['au', 'aw'], ['oa', 'oe'], ['le', 'el'], ['er', 'or'], ['or', 'er'], ['ar', 'er'], ['re', 'er'], ['an', 'en'], ['en', 'an'], ['in', 'en'], ['on', 'en'], ['ll', 'l'], ['ss', 's'], ['tt', 't'], ['c', 'k'], ['k', 'c'], ['s', 'c'], ['z', 's'], ['a', 'e'], ['e', 'a'], ['i', 'e'], ['o', 'u'], ['u', 'o'], ['y', 'i'], ['v', 'f'], ['f', 'v'], ['b', 'd'], ['d', 'b'], ['g', 'j'], ['j', 'g'], ['m', 'n'], ['n', 'm'], ['r', 'l'], ['l', 'r'], ['p', 'b'], ['t', 'd'], ['w', 'v'], ['x', 'ks'], ['h', 'n']];
  function decoys(word, n) {
    const parts = [...new Set(chunks(word))], out = [];
    for (const [a, b] of SWAPS) for (const p of parts) {
      if (out.length >= n) return out; if (!p.includes(a)) continue;
      const q = p.replace(a, b); if (!word.includes(q) && !out.includes(q) && q.length <= 5 && !RUDE.test(q)) out.push(q);
    }
    return out;
  }
  /** The keys under a word that has to be remembered: never more than four, so the pad keeps its shape. */
  function puzzle(word) {
    const real = keys(word), all = real.concat(decoys(word, Math.max(0, 4 - real.length))); let h = 5; for (const ch of word) h = (h * 29 + ch.charCodeAt(0)) >>> 0;
    for (let i = all.length - 1; i > 0; i--) { h = (h * 1103515245 + 12345) >>> 0; const j = (h >>> 8) % (i + 1); [all[i], all[j]] = [all[j], all[i]]; } return all;
  }
  return { LEVELS, levelOf, pools, deal, chunks, keys, decoys, puzzle, solvable, rude: s => RUDE.test(s) };
});
