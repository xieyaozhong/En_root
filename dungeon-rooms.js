/* Word Relic — the shape of every room.
 *
 * Holes match the pits, pools, lava and star wells baked into the backdrops by tools/forge/big.h; change one
 * and the other must follow. Solid props (columns, walls, plinths) are placed here, in several arrangements
 * per plan, and rooms may be mirrored left to right, so the same backdrop rarely plays twice.
 */
(function (root, factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.DungeonRooms = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const rect = (x, y, a, b) => ({ k: 0, x, y, a, b }), oval = (x, y, a, b) => ({ k: 1, x, y, a, b });
  const ROOM = { w: 1600, h: 1120 }, ARENA = { w: 1440, h: 1040 }, HALL = { w: 1200, h: 900 };
  const PLANS = [
    [ // 苔光秘林
      { key: 'room-0a', name: '雙池古庭', fill: 'water', holes: [oval(322, 372, 150, 84), oval(1282, 816, 150, 84)] },
      { key: 'room-0b', name: '斷根深谷', fill: 'abyss', holes: [rect(228, 584, 200, 62), rect(800, 584, 206, 62), rect(1372, 584, 200, 62)] },
      { key: 'room-0c', name: '古樹環池', fill: 'water', holes: [oval(800, 590, 262, 138)] }
    ],
    [ // 碎月書庫
      { key: 'room-1a', name: '月紋大閱覽室', fill: 'stars', holes: [] },
      { key: 'room-1b', name: '四隅月井', fill: 'stars', holes: [rect(486, 420, 118, 62), rect(1114, 420, 118, 62), rect(486, 772, 118, 62), rect(1114, 772, 118, 62)] },
      { key: 'room-1c', name: '斷層書廊', fill: 'abyss', holes: [rect(330, 470, 300, 56), rect(1270, 716, 300, 56)] }
    ],
    [ // 失名王座
      { key: 'room-2a', name: '加冕長廳', fill: 'lava', holes: [oval(292, 800, 146, 74), oval(1308, 392, 146, 74)] },
      { key: 'room-2b', name: '熔淵十字橋', fill: 'lava', holes: [rect(396, 372, 176, 84), rect(1204, 372, 176, 84), rect(396, 812, 176, 84), rect(1204, 812, 176, 84)] },
      { key: 'room-2c', name: '無聲迴廊', fill: 'abyss', holes: [rect(516, 384, 52, 118), rect(516, 800, 52, 118), rect(1084, 384, 52, 118), rect(1084, 800, 52, 118)] }
    ],
    [ // 星誓花庭
      { key: 'room-3a', name: '四星花庭', fill: 'stars', holes: [oval(286, 372, 118, 66), oval(1314, 372, 118, 66), oval(286, 830, 118, 66), oval(1314, 830, 118, 66)] },
      { key: 'room-3b', name: '願池', fill: 'stars', holes: [oval(800, 590, 236, 128)] },
      { key: 'room-3c', name: '天穹斷橋', fill: 'stars', holes: [rect(330, 716, 300, 54), rect(1270, 470, 300, 54)] }
    ]
  ];
  const ARENAS = {
    smith: { fill: 'lava', holes: [oval(196, 872, 112, 54), oval(1244, 872, 112, 54), oval(196, 300, 112, 54), oval(1244, 300, 112, 54)] },
    ferryman: { fill: 'water', holes: [rect(300, 268, 210, 46), rect(1140, 268, 210, 46), rect(300, 850, 210, 46), rect(1140, 850, 210, 46)] },
    astral: { fill: 'stars', holes: [oval(208, 300, 118, 60), oval(1232, 300, 118, 60), oval(208, 866, 118, 60), oval(1232, 866, 118, 60)] },
    cometqueen: { fill: 'stars', holes: [oval(208, 300, 118, 60), oval(1232, 300, 118, 60), oval(208, 866, 118, 60), oval(1232, 866, 118, 60)] },
    spore: { fill: 'water', holes: [oval(220, 850, 130, 64), oval(1220, 290, 130, 64)] }
  };
  /* Solid furniture: [prop, x, y, half width, half depth]. Several sets per plan; one is chosen by the room's seed. */
  const P = (x, y) => ['pillar', x, y, 21, 15], C = (x, y) => ['column', x, y, 19, 14], W = (x, y) => ['wall', x, y, 62, 17], N = (x, y) => ['plinth', x, y, 24, 16];
  const FURNITURE = {
    'room-0a': [[P(560, 420), P(1040, 420), P(560, 780), P(1040, 780)], [W(620, 330), W(980, 850), C(1120, 420), C(480, 760)], [N(800, 340), P(520, 600), P(1080, 600), N(800, 850)], []],
    'room-0b': [[P(420, 330), P(1180, 330), P(420, 840), P(1180, 840)], [W(800, 380), W(800, 800), C(340, 400), C(1260, 790)], [N(620, 330), N(980, 330), C(620, 860), C(980, 860)], []],
    'room-0c': [[P(400, 360), P(1200, 360), P(400, 830), P(1200, 830)], [W(800, 330), W(800, 880), C(380, 590), C(1220, 590)], []],
    'room-1a': [[W(460, 400), W(1140, 400), W(460, 790), W(1140, 790)], [P(480, 590), P(1120, 590), W(800, 340), W(800, 850)], [C(420, 360), C(620, 470), C(1180, 360), C(980, 470), C(420, 830), C(620, 720), C(1180, 830), C(980, 720)], [W(380, 590), W(1220, 590), N(620, 360), N(980, 840)]],
    'room-1b': [[N(250, 600), N(1350, 600)], [W(800, 330), W(800, 880)], [C(300, 340), C(1300, 340), C(300, 860), C(1300, 860)], []],
    'room-1c': [[W(1100, 330), W(500, 860), C(860, 480), C(740, 720)], [P(860, 360), P(740, 830), N(1240, 520), N(360, 670)], [C(980, 600), C(620, 600)], []],
    'room-2a': [[P(560, 360), P(1040, 360), P(560, 830), P(1040, 830)], [W(480, 480), W(1120, 700), N(800, 360), N(800, 850)], [C(420, 420), C(1180, 780), C(620, 860), C(980, 330)], []],
    'room-2b': [[N(200, 590), N(1400, 590)], [C(800, 330), C(800, 860)], []],
    'room-2c': [[W(300, 420), W(1300, 420), W(300, 780), W(1300, 780)], [P(800, 360), P(800, 840)], [N(280, 600), N(1320, 600), C(800, 340)], []],
    'room-3a': [[P(560, 420), P(1040, 420), P(560, 780), P(1040, 780)], [W(800, 330), W(800, 870), N(480, 600), N(1120, 600)], [C(640, 340), C(960, 340), C(640, 860), C(960, 860)], []],
    'room-3b': [[N(390, 360), N(1210, 360), N(390, 840), N(1210, 840)], [W(800, 320), W(800, 890)], []],
    'room-3c': [[W(500, 420), W(1100, 760), C(860, 560), C(740, 640)], [P(560, 330), P(1040, 860), N(980, 360), N(620, 850)], []]
  };
  const ARENA_FURNITURE = {
    thorn: [[P(420, 380), P(1020, 380), P(420, 760), P(1020, 760)]], king: [[P(390, 360), P(1050, 360), P(390, 800), P(1050, 800)]], hollow: [[C(470, 360), C(970, 360), C(470, 790), C(970, 790)]],
    witch: [[C(420, 400), C(1020, 400), C(420, 780), C(1020, 780)]], cartographer: [[]], sentinel: [[N(360, 560), N(1080, 560)]]
  };
  /* What a fight asks of you beyond standing up last. */
  const TRIALS = {
    clear: { id: 'clear', name: '殲滅', hint: '擊倒所有敵人' },
    nests: { id: 'nests', name: '拆除詞巢', hint: '拼出詞巢上的單字，把會生出敵人的巢打碎' },
    guard: { id: 'guard', name: '守護星燈', hint: '守住場中央的星燈，直到倒數結束' },
    dark: { id: 'dark', name: '長夜', hint: '拼出火盆上的單字點亮它，把黑暗趕走' },
    tide: { id: 'tide', name: '漲潮', hint: '毒霧湧上來了，待在移動的光圈裡' },
    captain: { id: 'captain', name: '斬將', hint: '先打倒舉旗的隊長，其他敵人就會潰散' }
  };

  /* The hall of star lamps. Places match tools/forge/hall.h: [x, y, half width, half depth] of everything one cannot walk through. */
  const HALL_SOLIDS = [[600, 478, 38, 30], [392, 292, 38, 17], [808, 292, 28, 22], [370, 520, 30, 12], [830, 520, 44, 13], [396, 742, 33, 14],
    [254, 158, 13, 22], [946, 158, 13, 22], [488, 170, 12, 10], [712, 170, 12, 10], [92, 214, 13, 11], [1108, 214, 13, 11],
    ...[46, 1154].flatMap(x => [[x, 229, 22, 40], [x, 425, 22, 40], [x, 621, 22, 40], [x, 338, 14, 11], [x, 534, 14, 11]]),
    [528, 836, 8, 7], [672, 836, 8, 7], [304, 410, 8, 7], [896, 410, 8, 7], [300, 636, 8, 7], [900, 636, 8, 7],
    [822, 700, 50, 13], [740, 748, 18, 13], [822, 752, 20, 17], [924, 716, 18, 8], [716, 804, 15, 8], [946, 790, 11, 9],
    [1020, 374, 46, 17], [1080, 590, 26, 16], [1012, 628, 14, 9], [170, 401, 33, 13], [116, 440, 11, 9], [232, 382, 10, 8], [150, 612, 19, 10], [200, 592, 9, 8], [212, 804, 32, 11], [1066, 786, 15, 13]];
  /** Where each thing one can do in the hall stands, and where the travellers one has met wait. */
  const HALL_SPOTS = { gate: [600, 176], book: [392, 292], sphere: [808, 292], drill: [370, 520], trials: [830, 520], stele: [396, 742], lamp: [600, 478] };
  const HALL_GUESTS = { lumina: [872, 758], merchant: [958, 398], smith: [972, 610], healer: [196, 446], cartographer: [236, 644], ferryman: [262, 786], lantern: [486, 664], echo: [1010, 794], sentinel: [716, 236] };

  function inHole(room, x, y, pad) {
    const m = pad || 0;
    for (const h of room.holes) {
      const dx = x - h.x, dy = y - h.y;
      if (h.k) { if ((dx * dx) / ((h.a + m) * (h.a + m)) + (dy * dy) / ((h.b + m) * (h.b + m)) < 1) return h; }
      else if (Math.abs(dx) < h.a + m && Math.abs(dy) < h.b + m) return h;
    }
    return null;
  }
  const hash = text => { let h = 2166136261; for (const ch of String(text)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; };
  function finish(room, mirror) {
    const flip = o => ({ ...o, x: room.w - o.x });
    if (mirror) { room.holes = room.holes.map(flip); room.solids = room.solids.map(flip); }
    room.mirror = !!mirror;
    room.bounds = { l: 44, r: room.w - 44, t: 92, b: room.h - 46 };
    room.cx = room.w / 2; room.cy = room.h / 2 + 19;
    room.start = { x: room.cx, y: room.h - 150 };
    room.doors = [{ x: room.cx - 196, y: 104 }, { x: room.cx, y: 104 }, { x: room.cx + 196, y: 104 }];
    // Prizes and people stand where a pond never is.
    const spots = [[room.cx, room.cy + 40], [room.cx, room.cy + 190], [room.cx, room.cy - 180], [room.cx - 330, room.cy], [room.cx + 330, room.cy], [room.cx, room.h - 230]];
    const at = spots.find(([x, y]) => !inHole(room, x, y, 70) && !room.solids.some(s => Math.abs(s.x - x) < s.a + 70 && Math.abs(s.y - y) < s.b + 50)) || spots[5];
    room.heart = { x: at[0], y: at[1] };
    return room;
  }
  const solids = set => (set || []).map(([prop, x, y, a, b], i) => ({ id: 'solid-' + i, prop, x, y, a, b }));
  /** The room of one step of the journey; the same run and step always give the same room. */
  function forNode(run, options) {
    const o = options || {}, region = Math.max(0, Math.min(3, run.region || 0)), h = hash(String(run.seed) + ':room:' + (run.encounter || 0) + ':' + (o.salt || ''));
    const plans = PLANS[region], previous = run.encounter > 0 ? hash(String(run.seed) + ':room:' + (run.encounter - 1) + ':') % plans.length : -1;
    let i = h % plans.length; if (i === previous && !o.salt) i = (i + 1 + (h >> 5) % (plans.length - 1)) % plans.length;
    const plan = plans[i], sets = FURNITURE[plan.key] || [[]];
    return finish({ key: plan.key, name: plan.name, region, kind: 'room', fill: plan.fill, w: ROOM.w, h: ROOM.h, holes: plan.holes.map(x => ({ ...x })), solids: solids(o.bare ? [] : sets[(h >> 9) % sets.length]) }, (h >> 17) & 1);
  }
  function forBoss(id, region) {
    const a = ARENAS[id] || { fill: 'stars', holes: [] }, sets = ARENA_FURNITURE[id] || [[]];
    return finish({ key: 'stage-' + id, name: '', region: region || 0, kind: 'arena', boss: id, fill: a.fill, w: ARENA.w, h: ARENA.h, holes: a.holes.map(x => ({ ...x })), solids: solids(sets[0]) }, false);
  }
  function forHall() {
    const room = finish({ key: 'hall', name: '星燈大廳', region: 1, kind: 'hall', fill: 'stars', w: HALL.w, h: HALL.h, holes: [], solids: HALL_SOLIDS.map(([x, y, a, b], i) => ({ id: 'hall-' + i, x, y, a, b })) }, false);
    room.bounds = { l: 40, r: HALL.w - 40, t: 164, b: HALL.h - 48 }; room.start = { x: 600, y: 640 }; room.doors = []; return room;
  }
  return { PLANS, ARENAS, TRIALS, ROOM, ARENA, HALL, HALL_SPOTS, HALL_GUESTS, forNode, forBoss, forHall, inHole, hash };
});
