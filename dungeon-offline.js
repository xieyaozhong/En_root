/* Word Relic on the web: once opened, it can be opened again without a connection, and it can live on the home screen like an app.
 * The app editions carry their own files and leave this one out. */
(function (global) {
  'use strict';
  const me = document.currentScript, v = me && (me.src.match(/[?&]v=([\w-]+)/) || [])[1] || 'dev', installed = () => matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches && !document.fullscreenElement || navigator.standalone === true;
  let ask = null; addEventListener('beforeinstallprompt', e => { e.preventDefault(); ask = e; });
  const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  function pictures() {
    const D = global.DungeonModelData, B = global.DungeonBoons, N = global.DungeonEngine && global.DungeonEngine.NPCS, M = global.DungeonModels, V = global.DungeonLiveData; if (!D) return [];
    // Characters drawn live need their triangles, not their pictures.
    const live = M ? Object.keys(D.actors).filter(k => M.alive(k)) : [];
    return [...live.map(k => `assets/dungeon/live/${k}.bin?v=${V.v}`), ...['portraits', ...Object.keys(D.props), ...Object.keys(D.actors).filter(k => !live.includes(k)), ...Object.keys(D.rooms), ...Object.keys(B.PATRONS).map(k => 'patron-' + k), ...Object.keys(N || {}).map(k => 'bust-' + k)].map(k => `assets/dungeon/models/${k}.webp?v=${D.v}`)];
  }
  if ('serviceWorker' in navigator && global.isSecureContext && !/[?&]debug=1/.test(location.search)) addEventListener('load', () => {
    navigator.serviceWorker.register('sw-dungeon.js?v=' + v, { scope: './dungeon' }).then(() => navigator.serviceWorker.ready).then(r => { if (installed() && !(navigator.connection && navigator.connection.saveData) && r.active) setTimeout(() => r.active.postMessage({ type: 'fill', urls: pictures() }), 6000); }).catch(() => {});
  });
  /** Can this browser put the game on the home screen, and how: 'ask' (the browser asks), 'share' (Safari's share menu) or ''. */
  global.DungeonOffline = Object.freeze({ way: () => (installed() ? '' : ask ? 'ask' : apple ? 'share' : ''), install: async () => { if (!ask) return false; const a = ask; ask = null; a.prompt(); const r = await a.userChoice.catch(() => ({})); return r.outcome === 'accepted'; } });
})(window);
