/* Word Relic — what the player knows.
 *
 * Every word climbs a ladder. A new word is shown in full; after two clean spellings its letters go into hiding, and from
 * then on only spelling it from memory moves it up: next due in 1, 3, 7, 14, then 30 days. A slip brings it back down.
 * One step a day at most, because remembering a word twice in ten minutes proves little.
 *
 *   box   0 new   1 ready to be spelled from memory   2-4 on its way   5-6 learned
 */
(function (root, factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.DungeonMemory = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const KEY = 'enroot_words_v1', STEP = [0, 0, 1, 3, 7, 14, 30], TOP = STEP.length - 1, LEARNED = 5, FRONT = 24, YOUNG = 12, DAY = 86400000, ACTIVE = 20;
  const whole = n => Number.isInteger(n) && n >= 0, plain = v => v && typeof v === 'object' && !Array.isArray(v);
  /** A stored word is [box, due day, clean spellings in full view, right, wrong, day of the last step up]. */
  function sane(raw) {
    const d = { v: 1, grade: null, words: {}, days: {}, reviewed: 0 }; if (!plain(raw)) return d;
    if ([0, 1, 2].includes(raw.grade)) d.grade = raw.grade; if (whole(raw.reviewed)) d.reviewed = raw.reviewed;
    if (plain(raw.words)) for (const [w, e] of Object.entries(raw.words)) if (/^[a-z]{2,20}$/.test(w) && Array.isArray(e) && e.length === 6 && e.every(whole) && e[0] <= TOP) d.words[w] = e.slice();
    if (plain(raw.days)) for (const [k, n] of Object.entries(raw.days)) if (/^\d+$/.test(k) && whole(n)) d.days[k] = n;
    return d;
  }

  class Memory {
    /** store: { get(key) → string or null, set(key, string) }; now: () → milliseconds, for tests. */
    constructor(store, now) { this.store = store; this.now = now || Date.now; this.dirty = false; this.load(); }
    load() { let raw = null; try { raw = JSON.parse(this.store.get(KEY) || 'null'); } catch (e) {} this.data = sane(raw); return this; }
    save() { if (!this.dirty) return true; try { this.store.set(KEY, JSON.stringify(this.data)); this.dirty = false; return true; } catch (e) { return false; } }
    /** The player's own calendar day, as a number. */
    today() { const t = this.now(); return Math.floor((t - new Date(t).getTimezoneOffset() * 60000) / DAY); }
    get grade() { return this.data.grade; }
    set grade(g) { this.data.grade = g; this.dirty = true; }
    of(word) { const e = this.data.words[word]; return e ? { box: e[0], due: e[1], right: e[3], wrong: e[4] } : null; }

    /**
     * One finished word. how: clean (no wrong letter), hidden (spelled from memory), hinted (a letter had to be shown).
     * Returns 'up' (a step up the ladder), 'learned' (it just became a known word), 'ready' (hidden from now on), 'down' or ''.
     */
    note(word, how) {
      const t = this.today(), W = this.data.words, e = W[word] || (W[word] = [0, t, 0, 0, 0, 0]); let out = ''; this.dirty = true;
      this.data.days[t] = (this.data.days[t] || 0) + 1;
      if (how.clean) {
        e[3] += 1;
        if (how.hidden) { if (!how.hinted && e[5] !== t) { e[0] = Math.min(TOP, Math.max(1, e[0]) + 1); e[5] = t; e[1] = t + STEP[e[0]]; out = e[0] === LEARNED ? 'learned' : 'up'; } else if (!how.hinted) e[1] = Math.max(e[1], t + 1); }
        else if (e[0] === 0 && ++e[2] >= 2) { e[0] = 1; e[1] = t; out = 'ready'; }
      } else {
        e[4] += 1;
        if (how.hidden) { if (e[0] > 1) out = 'down'; e[0] = Math.max(1, e[0] - 2); e[1] = t; } else if (e[0] === 0) e[2] = 0;
      }
      return out;
    }
    /** Should this word hide its letters now? `luck` (0-1) lets words that are not due yet do it now and then. */
    hides(word, luck) { const e = this.data.words[word]; return !!e && e[0] >= 1 && (e[1] <= this.today() ? true : e[0] >= 2 && luck < 0.3); }

    /** How much each word of these pools wants to be met now. New words arrive commonest first, and only a trickle of them
     *  while a dozen of the same length are still new to the player: meeting a word again teaches more than meeting another. */
    weigh(pools) {
      const t = this.today(), W = this.data.words, fresh = new Map();
      for (const list of pools) {
        let n = 0, young = 0; for (const w of list) { const e = W[w.word]; if (e && e[0] === 0) young += 1; } const eager = young < YOUNG ? 1 : 0.12;
        for (const w of list) { if (W[w.word]) continue; if (w.card) { fresh.set(w.word, 1); continue; } if (n < FRONT) { n += 1; fresh.set(w.word, eager); } }
      }
      return w => { const e = W[w.word]; if (!e) return fresh.get(w.word) || 0; const weak = e[4] >= 2 && e[0] < 3 ? 1.5 : 0; if (e[0] === 0) return 3 + weak; if (e[1] <= t) return 3 + weak; return e[0] >= LEARNED ? 0.08 : 0.2; };
    }

    /* ---------------------------------------------------------------- lists for the word book */
    all(words) { const out = []; for (const w of words) { const e = this.data.words[w.word]; if (e) out.push({ ...w, box: e[0], due: e[1], right: e[3], wrong: e[4] }); } return out; }
    due(words) { const t = this.today(); return this.all(words).filter(w => w.box >= 1 && w.due <= t).sort((a, b) => a.due - b.due || b.wrong - a.wrong || a.order - b.order); }
    weak(words) { return this.all(words).filter(w => w.wrong >= 1 && w.box < LEARNED).sort((a, b) => b.wrong - a.wrong || a.right - b.right); }
    learned(words) { return this.all(words).filter(w => w.box >= LEARNED); }
    /** The words for one sitting of today's review: what is due, then what goes wrong, then what was met last, then new ones. */
    deck(words, n) {
      const out = [], have = new Set(), add = list => { for (const w of list) { if (out.length >= n) return; if (!have.has(w.word)) { have.add(w.word); out.push(w); } } };
      add(this.due(words)); add(this.weak(words)); add(this.all(words).sort((a, b) => a.box - b.box || a.due - b.due)); add(words.filter(w => !this.data.words[w.word]));
      return out;
    }
    /* ---------------------------------------------------------------- days */
    count(day) { return this.data.days[day === undefined ? this.today() : day] || 0; }
    /** Days in a row with real practice. Today counts once it is done and never breaks the row before it is over. */
    streak() { const t = this.today(), ok = d => (this.data.days[d] || 0) >= ACTIVE; let n = 0, d = ok(t) ? t : t - 1; while (ok(d)) { n += 1; d -= 1; } return n; }
    get reviewed() { return this.data.reviewed === this.today(); }
    /** Marks today's review as done; true the first time that day. */
    finishReview() { const first = !this.reviewed; this.data.reviewed = this.today(); const t = this.today(); this.data.days[t] = Math.max(this.data.days[t] || 0, ACTIVE); this.dirty = true; return first; }
  }
  return { Memory, KEY, STEP, LEARNED, ACTIVE, sane };
});
