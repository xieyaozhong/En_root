/* Word Relic — which copy of the game this is, and how much of it is open.
 *
 *   web    the site: whole and free, entered with cards won on the practice page
 *   app    the phone app: the first land is free, one purchase opens the rest for good
 *   full   a paid download: everything open, nothing to buy
 *   judge  a contest APK: the phone shell, everything open, nothing to buy
 *
 * `data-edition` on <html> says which; tools/build.mjs sets it. The standalone editions bring their own card
 * collection: a signature card is chosen, never spent, and every guardian that falls gives a new one.
 * On a phone this file also reaches the parts a web page cannot: the store, haptics, the back button and a second copy
 * of the save that the system will not clear away.
 */
(function (global) {
  'use strict';
  const PRODUCT = 'wordrelic.full', FREE_WORDS = 200, KEY = 'enroot_app_v1', OWNED = 'enroot_unlock_v1', VAULT = 'wordrelic-vault', SITE = 'https://xieyaozhong.github.io/En_root/';
  const STARTERS = ['predict', 'portable', 'erupt'], CHANCE = { N: 5, R: 5, SR: 4, SSR: 2, UR: 1 };
  const root = document.documentElement, asked = /[?&]debug=1/.test(location.search) && (location.search.match(/[?&]edition=(web|app|full|judge)/) || [])[1], id = asked || (['app', 'full', 'judge'].includes(root.dataset.edition) ? root.dataset.edition : 'web');
  root.dataset.edition = id;
  const read = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v && typeof v === 'object' ? v : d; } catch (e) { return d; } }, write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
  const native = () => !!(global.Capacitor && global.Capacitor.isNativePlatform && global.Capacitor.isNativePlatform());
  /** A part of the phone, or null in a browser: there Capacitor hands out stand-ins that only throw. */
  const plugin = name => (native() && global.Capacitor.Plugins && global.Capacitor.Plugins[name]) || null;

  /* ---------------------------------------------------------------- what is open */
  let owned = !!read(OWNED, {}).owned, price = '', busy = false; const watchers = [];
  const open = () => id !== 'app' || owned;
  function setOwned(v) { if (owned === v) return; owned = v; write(OWNED, { owned: v }); backup(); for (const f of watchers) f(v); }
  /** A purchase counts when it is this product, paid for (Android: state 1), and not refunded. */
  const counts = t => !!t && t.productIdentifier === PRODUCT && !t.revocationDate && (t.purchaseState === undefined || String(t.purchaseState) === '1');
  /** Asks the store what this account owns. An unreachable store changes nothing; an answer without the purchase closes it again. */
  async function check(sure) {
    const p = plugin('NativePurchases'); if (id !== 'app' || !p) return owned;
    try { const r = await p.getPurchases({ productType: 'inapp', onlyCurrentEntitlements: true }), has = (r && r.purchases || []).some(counts); if (has) setOwned(true); else if (sure) setOwned(false); } catch (e) {}
    try { const r = await p.getProduct({ productIdentifier: PRODUCT, productType: 'inapp' }); price = r && r.product && r.product.priceString || price; } catch (e) {}
    return owned;
  }
  async function buy() {
    const p = plugin('NativePurchases'); if (!p) return { ok: false, message: '這裡無法購買，請從手機的 App 開啟。' }; if (busy) return { ok: false, message: '' }; busy = true;
    try { const t = await p.purchaseProduct({ productIdentifier: PRODUCT, productType: 'inapp', quantity: 1 }); if (counts(t)) setOwned(true); else await check(); return owned ? { ok: true, message: '全部開放了，謝謝你！' } : { ok: false, message: '款項還在處理，完成後會自動解鎖。' }; }
    catch (e) { await check(); return owned ? { ok: true, message: '全部開放了，謝謝你！' } : { ok: false, message: /cancel/i.test(String(e && (e.message || e.code) || e)) ? '' : '沒有買成，沒有扣款。請稍後再試。' }; } finally { busy = false; }
  }
  async function restore() {
    const p = plugin('NativePurchases'); if (!p) return { ok: false, message: '這裡無法恢復購買，請從手機的 App 開啟。' }; if (busy) return { ok: false, message: '' }; busy = true;
    try { await p.restorePurchases(); await check(); return owned ? { ok: true, message: '已恢復購買' } : { ok: false, message: '這個帳號沒有購買紀錄。' }; } catch (e) { return { ok: false, message: '連不上商店，請稍後再試。' }; } finally { busy = false; }
  }

  /* ---------------------------------------------------------------- cards of the standalone editions */
  const album = () => { const a = read(KEY, {}), all = (global.ENROOT_CARDS || []), known = new Set(all.map(c => c.word)), have = (Array.isArray(a.cards) ? a.cards : []).filter(w => known.has(w)); return { cards: have.length ? have : STARTERS.filter(w => known.has(w)), signature: a.signature, fresh: Array.isArray(a.fresh) ? a.fresh.filter(w => known.has(w)) : [] }; };
  const keep = a => { write(KEY, { cards: a.cards, signature: a.signature, fresh: a.fresh }); };
  const cards = () => { const a = album(), at = new Map((global.ENROOT_CARDS || []).map(c => [c.word, c])); return a.cards.map(w => at.get(w)); };
  /** A guardian fell: one card the player does not have yet, or null when the album is full. */
  function award(random) { const a = album(), have = new Set(a.cards), left = (global.ENROOT_CARDS || []).filter(c => !have.has(c.word)); if (!left.length) return null; let sum = 0; const steps = left.map(c => (sum += CHANCE[c.rarity] || 3)), at = (random || Math.random)() * sum, got = left[steps.findIndex(s => at < s)] || left[left.length - 1]; a.cards.push(got.word); a.fresh.push(got.word); keep(a); return got; }
  const seenCards = () => { const a = album(); if (a.fresh.length) { a.fresh = []; keep(a); } };

  /* ---------------------------------------------------------------- the phone */
  /** iOS may clear a web view's storage when space runs low, so every save is copied into the app's own settings. */
  let backupT = 0; function backup() {
    const p = plugin('Preferences'); if (!native() || !p) return; clearTimeout(backupT);
    backupT = setTimeout(() => { try { const all = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith('enroot_')) all[k] = localStorage.getItem(k); } p.set({ key: VAULT, value: JSON.stringify(all) }).catch(() => {}); } catch (e) {} }, 400);
  }
  async function recover() {
    const p = plugin('Preferences'); if (!native() || !p || localStorage.getItem('enroot_vault')) return false;
    try { const r = await p.get({ key: VAULT }), all = r && r.value ? JSON.parse(r.value) : null; localStorage.setItem('enroot_vault', '1'); if (!all || !Object.keys(all).length) return false; for (const [k, v] of Object.entries(all)) if (k.startsWith('enroot_') && typeof v === 'string') localStorage.setItem(k, v); localStorage.setItem('enroot_vault', '1'); location.reload(); return true; } catch (e) { return false; }
  }
  let tapAt = 0; function haptic(pattern) {
    const p = plugin('Haptics'); if (!p) return false; const now = performance.now(), n = Array.isArray(pattern) ? 999 : pattern; if (now - tapAt < 40) return true; tapAt = now;
    try { if (n === 999) p.notification({ type: pattern[0] <= 12 ? 'WARNING' : 'SUCCESS' }).catch(() => {}); else p.impact({ style: n <= 12 ? 'LIGHT' : n <= 30 ? 'MEDIUM' : 'HEAVY' }).catch(() => {}); } catch (e) {} return true;
  }
  const voice = () => plugin('TextToSpeech');
  /** Android's back button does what Escape does on a keyboard; on the title it leaves the app. */
  function onBack(f) { const p = plugin('App'); if (p && p.addListener) try { p.addListener('backButton', () => { if (!f() && p.minimizeApp) p.minimizeApp(); }); } catch (e) {} }

  const ready = (async () => { if (id === 'web') return; if (await recover()) return; await check(); const p = plugin('SplashScreen'); if (p) try { p.hide(); } catch (e) {} })();
  global.DungeonEdition = Object.freeze({ id, SITE, PRODUCT, standalone: id !== 'web', open, get owned() { return owned; }, get price() { return price; }, words: () => (open() ? 0 : FREE_WORDS), land: r => open() || r === 0, buy, restore, check, onChange: f => watchers.push(f), cards, award, album, seenCards, backup, haptic, voice, onBack, native, ready, sure: v => { if (/[?&]debug=1/.test(location.search)) setOwned(!!v); } });
})(window);
