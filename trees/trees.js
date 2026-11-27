/* =========================================================
   大树大战精英尸 · 冒险闯关版
   21 关 · 26 种基础大树 · 40+ 种融合 · 纯 Canvas
   ========================================================= */
(function () {
'use strict';

const cv = document.getElementById('cv');
const ctx = cv.getContext('2d');
const W = 960, H = 640;

/* 草坪网格 */
const B = { x: 110, y: 140, cw: 88, ch: 92, cols: 9, rows: 5 };
const laneY = r => B.y + r * B.ch + B.ch / 2;
const colX = c => B.x + c * B.cw + B.cw / 2;

/* 树冠配色：[树干, 亮色, 暗色] */
const PAL = {
  plain: ['#6b4a2b', '#3f9e57', '#2b7140'],
  green: ['#6b4a2b', '#4fae62', '#2f7a42'],
  sun:   ['#7a5a2a', '#ffd166', '#c99a2e'],
  gold:  ['#7a5a2a', '#ffd75e', '#b8892a'],
  ice:   ['#6b5a4a', '#9fe3ff', '#4f9ec4'],
  fire:  ['#6b3a26', '#ff8b4d', '#c44a1e'],
  bolt:  ['#4a3a2a', '#c9a6ff', '#7b4fd0'],
  sonic: ['#4a3a2a', '#8fe0ff', '#3f8fa8'],
  poison:['#3a4a2a', '#9be36a', '#4f8a2e'],
  wall:  ['#5b3f26', '#2f6e45', '#1f4d30'],
  shroom:['#5a4a6a', '#b58cff', '#6b4fa0'],
  pink:  ['#7a4a3a', '#ff9ab8', '#c85a7a'],
  amber: ['#6b4a2b', '#e8c46a', '#a8862e']
};

/* 像素贴图：tools/gen_pixel_trees.py 生成，加载失败时自动退回程序化绘制 */
const TEX = {};
/* 僵尸贴图：tools/gen_pixel_zombies.py 生成 */
const ZTEX = {};
let texPending = 0;
function texDone() {
  if (--texPending > 0) return;
  if (G.mode === 'playing') renderCards(true);
  else if (G.mode === 'map' && !overlayEl.querySelector('.hand-panel')) showMap();
}
function loadTextures() {
  const keys = Object.keys(PLANT_DEFS);
  const zkeys = Object.keys(ZOMBIE_DEFS);
  texPending = keys.length + zkeys.length + 1;
  const jobs = [];
  keys.forEach(k => jobs.push({ src: '../assets/trees/' + k + '.png', done: img => { TEX[k] = img; } }));
  zkeys.forEach(k => jobs.push({ src: '../assets/zombies/' + k + '.png', done: img => { ZTEX[k] = img; } }));
  jobs.push({ src: '../assets/coin.png', done: img => { TEX.__coin = img; } });

  /* 分批限速加载；遇到平台 429 自动退避重试 */
  let idx = 0, active = 0;
  const start = (job, attempt) => {
    const img = new Image();
    let done = false;
    active++;
    img.onload = () => {
      if (done) return;
      done = true;
      active--;
      job.done(img);
      texDone();
      setTimeout(pump, 40);
    };
    img.onerror = () => {
      if (done) return;
      done = true;
      active--;
      if (attempt < 3) setTimeout(() => start(job, attempt + 1), 420 * (attempt + 1));
      else texDone();
      setTimeout(pump, 40);
    };
    img.src = job.src + (attempt ? '?retry=' + attempt : '');
  };
  const pump = () => {
    while (active < 3 && idx < jobs.length) {
      start(jobs[idx++], 0);
      setTimeout(pump, 40);
    }
  };
  pump();
}

/* 找一棵树（含融合链）实际可用的像素贴图，自由融合用它拼外观 */
function materialTex(type, depth) {
  if (TEX[type]) return TEX[type];
  const d = PLANT_DEFS[type];
  if (!d || !d.from || (depth || 0) > 4) return null;
  return materialTex(d.from[0], (depth || 0) + 1) || materialTex(d.from[1], (depth || 0) + 1);
}

const BASE = {
  sun: {
    name: '招财树', cost: 50, cd: 5, hp: 240, produce: { every: 7, val: 25 },
    form: 'round', orn: ['coin'], pal: PAL.sun,
    desc: '每隔 7 秒结出 25 钱'
  },
  acorn: {
    name: '橡树', cost: 100, cd: 4, hp: 300, kind: 'shoot', rate: 1.3, dmg: 22,
    form: 'round', orn: ['acorn'], pal: PAL.plain,
    desc: '向前发射橡果，不会穿透'
  },
  pine: {
    name: '松树', cost: 100, cd: 4, hp: 300, kind: 'shoot', rate: 1.3, dmg: 22, pierce: true,
    form: 'fir', orn: ['acorn'], pal: PAL.green,
    desc: '射出松果，可穿透整行僵尸'
  },
  wall: {
    name: '铁桦树', cost: 75, cd: 7, hp: 3000, kind: 'wall',
    form: 'pillar', orn: [], pal: PAL.wall,
    desc: '世界上最硬的木材，比橡树硬三倍，专门挡路'
  },
  frost: {
    name: '圣诞树', cost: 175, cd: 9, hp: 300, kind: 'shoot', rate: 1.6, dmg: 16, slow: true,
    form: 'fir', orn: ['ice', 'star'], pal: PAL.ice,
    desc: '冰弹减速命中的僵尸'
  },
  flame: {
    name: '火焰枫树', cost: 175, cd: 9, hp: 300, kind: 'shoot', rate: 1.8, dmg: 22, splash: 52, burn: true,
    form: 'round', orn: ['fire'], pal: PAL.fire,
    desc: '火弹溅射并点燃'
  },
  thorn: {
    name: '荆棘树', cost: 75, cd: 6, hp: 500, kind: 'melee', rate: .9, dmg: 14, radius: 78,
    form: 'vine', orn: ['spike'], pal: PAL.poison,
    desc: '持续割伤身边的僵尸'
  },
  willow: {
    name: '柳树', cost: 90, cd: 6, hp: 460, kind: 'melee', rate: .8, dmg: 32, radius: 132,
    form: 'round', orn: ['willow'], pal: PAL.green,
    desc: '只抽打本格与前方一格，隔着植物也能打到后面的僵尸'
  },
  torch: {
    name: '火炬', cost: 75, cd: 8, hp: 360, kind: 'heat', heatRadius: 130, heatMul: 1.6,
    form: 'stump', orn: ['fire'], pal: PAL.fire,
    desc: '路过的松果被烤热：伤害 +60% 并点燃目标'
  },
  peach: {
    name: '桃树', cost: 75, cd: 8, hp: 700, kind: 'garlic',
    poisonTouch: { dps: 10, time: 3 }, poisonAura: { radius: 96, dps: 6 },
    form: 'round', orn: ['peach'], pal: PAL.pink,
    desc: '桃木辟邪：身边僵尸持续中毒，被啃时把僵尸赶到相邻车道'
  },
  flytrap: {
    name: '捕蝇草', cost: 100, cd: 14, hp: 340, kind: 'chomp',
    form: 'pod', orn: ['mouth'], pal: PAL.poison,
    desc: '一口吞掉靠近的僵尸，然后消失（一次性）'
  },
  cherry: {
    name: '爆裂樱桃树', cost: 125, cd: 18, hp: 999, kind: 'bomb', fuse: 1.1, dmg: 900, radius: 140,
    form: 'bomb', orn: [], pal: PAL.fire,
    desc: '短暂蓄力后炸飞一片'
  },
  bolt: {
    name: '闪电槐', cost: 200, cd: 12, hp: 280, kind: 'shoot', rate: 1.5, dmg: 18, chain: 3, stun: .35,
    form: 'round', orn: ['bolt'], pal: PAL.bolt,
    desc: '电流在僵尸之间跳跃，短暂麻痹'
  },
  sonic: {
    name: '音波桦', cost: 200, cd: 14, hp: 300, kind: 'shoot', rate: 2.4, dmg: 16, wave: true,
    form: 'round', orn: ['note'], pal: PAL.sonic,
    desc: '声波扫过整条草坪'
  },
  magnet: {
    name: '磁力松', cost: 150, cd: 12, hp: 300, kind: 'magnet', rate: 4.5, range: 340,
    form: 'round', orn: ['magnet'], pal: PAL.bolt,
    desc: '吸走同一行僵尸的护甲'
  },
  poison: {
    name: '毒雾藤', cost: 175, cd: 10, hp: 300, kind: 'shoot', rate: 1.7, dmg: 8, poison: 9, splash: 46,
    form: 'vine', orn: ['bubble'], pal: PAL.poison,
    desc: '毒雾持续腐蚀，范围溅射'
  },
  spud: {
    name: '松果地雷', cost: 25, cd: 18, hp: 999, kind: 'mine', arm: 8, dmg: 800, radius: 92,
    form: 'bomb', orn: ['spike'], pal: PAL.plain, solid: false,
    desc: '埋进土里，踩中即爆'
  },
  spike: {
    name: '尖刺树桩', cost: 100, cd: 8, hp: 420, kind: 'spike', rate: .6, dmg: 12, radius: 60,
    form: 'stump', orn: ['spike'], pal: PAL.wall, solid: false,
    desc: '踩过它的僵尸会一直掉血'
  },
  tall: {
    name: '高坚果', cost: 125, cd: 14, hp: 3400, kind: 'wall',
    form: 'tallwall', orn: [], pal: PAL.wall,
    desc: '又高又硬的城墙树'
  },
  bamboo: {
    name: '竹筒炮', cost: 225, cd: 14, hp: 320, kind: 'shoot', rate: 2.4, dmg: 60, lob: true, splash: 60,
    form: 'bamboo', orn: [], pal: PAL.green,
    desc: '抛射竹筒，越过护甲直击后排'
  },
  star: {
    name: '星芒树', cost: 175, cd: 12, hp: 300, kind: 'shoot', rate: 1.6, dmg: 14, lanes: [-1, 0, 1],
    form: 'star', orn: ['star'], pal: PAL.gold,
    desc: '同时向三条草坪发射星屑'
  },
  sap: {
    name: '树脂松', cost: 150, cd: 10, hp: 400, kind: 'sap', radius: 110, slowMul: .45,
    form: 'round', orn: ['sap'], pal: PAL.amber,
    desc: '身边的僵尸被树脂粘住'
  },
  lantern: {
    name: '灯笼树', cost: 75, cd: 12, hp: 300, kind: 'aura', radius: 130, mul: 1.3,
    form: 'round', orn: ['lantern'], pal: PAL.gold,
    desc: '照亮周围，附近大树伤害 +30%'
  },
  clover: {
    name: '三叶风车', cost: 125, cd: 15, hp: 300, kind: 'push', rate: 8, dist: 70,
    form: 'round', orn: ['wind'], pal: PAL.sonic,
    desc: '周期性吹风，把整行僵尸推回去'
  },
  coin: {
    name: '金钱松', cost: 75, cd: 8, hp: 260, produce: { every: 5, val: 15 },
    form: 'round', orn: ['coin'], pal: PAL.gold,
    desc: '结出铜钱，转化成钱'
  },
  shroom: {
    name: '夜光菇树', cost: 25, cd: 5, hp: 200, kind: 'shoot', rate: 1.2, dmg: 12,
    form: 'shroom', orn: ['glow'], pal: PAL.shroom,
    desc: '便宜的夜光菇，持续吐光弹'
  }
};

/* 卡牌顺序 */
const ORDER = ['sun', 'acorn', 'pine', 'wall', 'willow', 'peach', 'flytrap', 'thorn', 'torch', 'frost', 'flame', 'cherry',
  'bolt', 'sonic', 'magnet', 'poison', 'spud', 'spike', 'tall', 'bamboo',
  'star', 'sap', 'lantern', 'clover', 'coin', 'shroom'];

/* ================= 融合产物（45 种，见融合手册） =================
   from 标记两个材料；未列出的组合会走自由融合。 */
const FUSED = {
  double:         { name: '双发橡树',   from: ['acorn', 'acorn'], cost: 200, cd: 8,  hp: 320, kind: 'shoot', rate: 1.5, dmg: 18, shots: 2, form: 'round', orn: ['acorn'], pal: PAL.green, desc: '前后连发两颗橡果，不穿透' },
  pinelinked:     { name: '连发松',     from: ['pine', 'pine'],  cost: 200, cd: 8,  hp: 340, kind: 'shoot', rate: 1.5, dmg: 20, shots: 2, pierce: true, form: 'fir', orn: ['acorn'], pal: PAL.green, desc: '前后连发两颗穿透松果' },
  triplepine:     { name: '三行松',     from: ['pinelinked', 'pine'], cost: 300, cd: 12, hp: 380, kind: 'shoot', rate: 2.0, dmg: 14, shots: 2, lanes: [-1, 0, 1], pierce: true, form: 'fir', orn: ['acorn', 'star'], pal: PAL.green, desc: '上中下三行各连发两颗穿透松果' },
  frostshot:      { name: '霜弹松',     from: ['pine', 'frost'],  cost: 175, cd: 8,  hp: 320, kind: 'shoot', rate: 1.5, dmg: 24, slow: true, pierce: true, form: 'round', orn: ['acorn', 'ice'], pal: PAL.ice, desc: '松果裹着冰，穿透并减速' },
  flameshot:      { name: '火弹松',     from: ['pine', 'flame'],  cost: 175, cd: 8,  hp: 320, kind: 'shoot', rate: 1.7, dmg: 26, splash: 58, burn: true, pierce: true, form: 'round', orn: ['acorn', 'fire'], pal: PAL.fire, desc: '松果拖火，穿透后留下火线' },
  stormshot:      { name: '雷弹松',     from: ['pine', 'bolt'],   cost: 200, cd: 9,  hp: 300, kind: 'shoot', rate: 1.6, dmg: 24, chain: 3, stun: .3, pierce: true, form: 'round', orn: ['acorn', 'bolt'], pal: PAL.bolt, desc: '带电松果穿透整行，电流会跳' },
  echoshot:       { name: '音爆松',     from: ['pine', 'sonic'],  cost: 200, cd: 10, hp: 300, kind: 'shoot', rate: 2.2, dmg: 24, wave: true, pierce: true, form: 'round', orn: ['acorn', 'note'], pal: PAL.sonic, desc: '一炮扫过整行' },
  venoshot:       { name: '毒弹松',     from: ['pine', 'poison'], cost: 200, cd: 9,  hp: 300, kind: 'shoot', rate: 1.6, dmg: 14, poison: 10, splash: 40, pierce: true, form: 'round', orn: ['acorn', 'bubble'], pal: PAL.poison, desc: '毒液穿透并慢慢侵蚀' },
  railshot:       { name: '穿甲松',     from: ['pine', 'magnet'], cost: 200, cd: 10, hp: 300, kind: 'shoot', rate: 1.9, dmg: 40, pierce: true, form: 'round', orn: ['acorn', 'magnet'], pal: PAL.bolt, desc: '铁芯松果穿透整行' },
  heavyshot:      { name: '重炮松',     from: ['pine', 'wall'],   cost: 150, cd: 8,  hp: 1000, kind: 'shoot', rate: 2.1, dmg: 52, pierce: true, form: 'pod', orn: ['acorn'], pal: PAL.green, desc: '又厚又疼的穿透重炮' },
  solar:          { name: '招财松',     from: ['pine', 'sun'],    cost: 150, cd: 8,  hp: 300, kind: 'shoot', rate: 1.5, dmg: 18, pierce: true, produce: { every: 10, val: 25 }, form: 'round', orn: ['acorn', 'coin'], pal: PAL.sun, desc: '边穿透射击边结钱' },
  doublefrost:    { name: '双冰橡',     from: ['double', 'frost'], cost: 250, cd: 10, hp: 320, kind: 'shoot', rate: 1.6, dmg: 16, shots: 2, slow: true, form: 'round', orn: ['acorn', 'ice'], pal: PAL.ice, desc: '前后连发两颗冰弹' },
  doubleflame:    { name: '双火橡',     from: ['double', 'flame'], cost: 250, cd: 10, hp: 320, kind: 'shoot', rate: 1.7, dmg: 20, shots: 2, splash: 46, burn: true, form: 'round', orn: ['acorn', 'fire'], pal: PAL.fire, desc: '前后连发两颗火弹' },
  doublestorm:    { name: '双雷橡',     from: ['double', 'bolt'],  cost: 275, cd: 12, hp: 320, kind: 'shoot', rate: 1.7, dmg: 18, shots: 2, chain: 3, form: 'round', orn: ['acorn', 'bolt'], pal: PAL.bolt, desc: '前后连发两道电弧' },
  doubleecho:     { name: '回声橡',     from: ['double', 'sonic'], cost: 250, cd: 12, hp: 320, kind: 'shoot', rate: 2.1, dmg: 28, wave: true, form: 'round', orn: ['note', 'acorn'], pal: PAL.sonic, desc: '双层声波叠加' },
  doublevenom:    { name: '毒雾橡',     from: ['double', 'poison'],cost: 250, cd: 10, hp: 320, kind: 'shoot', rate: 1.7, dmg: 12, shots: 2, poison: 10, splash: 40, form: 'round', orn: ['acorn', 'bubble'], pal: PAL.poison, desc: '前后连发两团毒雾' },
  spikewall:      { name: '铁刺坚果',   from: ['wall', 'thorn'],   cost: 125, cd: 10, hp: 2200, kind: 'melee', rate: .8, dmg: 30, radius: 88, form: 'vine', orn: ['spike'], pal: PAL.poison, death: { boom: { dmg: 420, radius: 130 } }, desc: '又硬又扎，贴着就掉血；倒下时炸出一圈荆棘' },
  sunshell:       { name: '光合坚果',   from: ['wall', 'sun'],     cost: 100, cd: 10, hp: 1800, kind: 'wall', produce: { every: 10, val: 15 }, death: { coins: 12, val: 25 }, form: 'pillar', orn: ['coin'], pal: PAL.sun, desc: '当墙的同时慢慢结钱；倒下时喷出 12 枚金币' },
  fortress:       { name: '堡垒树',     from: ['tall', 'wall'],    cost: 200, cd: 18, hp: 5600, kind: 'wall', death: { heal: { pct: .35, radius: 160 }, boom: { dmg: 220, radius: 110 } }, form: 'tallwall', orn: [], pal: PAL.wall, desc: '几乎推不动的墙；倒下时护佑周围大树并震退一片' },
  bramblewall:    { name: '荆棘壁垒',   from: ['wall', 'spike'],   cost: 175, cd: 14, hp: 2200, kind: 'spike', rate: .5, dmg: 22, radius: 70, form: 'pillar', orn: ['spike'], pal: PAL.poison, desc: '啃它的僵尸自己流血' },
  steam:          { name: '蒸汽枫',     from: ['flame', 'frost'],  cost: 225, cd: 12, hp: 320, kind: 'shoot', rate: 1.7, dmg: 20, slow: true, burn: true, splash: 40, death: { boom: { dmg: 260, radius: 120, slow: true, burn: true } }, form: 'round', orn: ['ice', 'fire'], pal: PAL.amber, desc: '冰火蒸腾；倒下时喷出减速蒸汽' },
  superconductor: { name: '超导槐',     from: ['frost', 'bolt'],   cost: 250, cd: 14, hp: 300, kind: 'shoot', rate: 1.6, dmg: 20, chain: 4, slow: true, stun: .35, form: 'round', orn: ['ice', 'bolt'], pal: PAL.ice, desc: '低温电弧冻住一片' },
  plasma:         { name: '等离子枫',   from: ['flame', 'bolt'],   cost: 275, cd: 14, hp: 300, kind: 'shoot', rate: 1.6, dmg: 24, chain: 3, burn: true, form: 'round', orn: ['fire', 'bolt'], pal: PAL.fire, desc: '高温电弧连烧带跳' },
  tesla:          { name: '特斯拉松',   from: ['bolt', 'magnet'],  cost: 275, cd: 14, hp: 300, kind: 'shoot', rate: 2, dmg: 22, chain: 4, strip: true, form: 'round', orn: ['magnet', 'bolt'], pal: PAL.bolt, desc: '电弧顺带剥掉护甲' },
  flarehorn:      { name: '烈焰号角',   from: ['flame', 'sonic'],  cost: 275, cd: 15, hp: 300, kind: 'shoot', rate: 2.4, dmg: 24, wave: true, burn: true, form: 'round', orn: ['note', 'fire'], pal: PAL.fire, desc: '一整行的燃烧音爆' },
  frostwind:      { name: '冰风桦',     from: ['frost', 'sonic'],  cost: 250, cd: 14, hp: 300, kind: 'shoot', rate: 2.4, dmg: 20, wave: true, slow: true, form: 'round', orn: ['note', 'ice'], pal: PAL.ice, desc: '寒潮扫过整行' },
  toxicvine:      { name: '剧毒藤',     from: ['poison', 'thorn'], cost: 175, cd: 10, hp: 600, kind: 'melee', rate: .9, dmg: 18, radius: 84, poison: 8, death: { boom: { dmg: 220, radius: 120, poison: 14 } }, form: 'vine', orn: ['spike', 'bubble'], pal: PAL.poison, desc: '被割到就中毒；倒下时炸开毒雾' },
  bramblethorn:   { name: '棘刺丛',     from: ['thorn', 'spike'],  cost: 150, cd: 10, hp: 700, kind: 'melee', rate: .7, dmg: 22, radius: 96, form: 'vine', orn: ['spike'], pal: PAL.poison, desc: '更大范围的持续割伤' },
  magstorm:       { name: '磁暴树',     from: ['magnet', 'bolt'],  cost: 275, cd: 15, hp: 300, kind: 'shoot', rate: 2.2, dmg: 26, chain: 5, strip: true, form: 'round', orn: ['magnet', 'bolt'], pal: PAL.bolt, desc: '剥甲磁暴，链式扩散' },
  starfall:       { name: '星陨松',     from: ['pine', 'star'],   cost: 225, cd: 14, hp: 300, kind: 'shoot', rate: 1.5, dmg: 26, lanes: [-1, 0, 1], pierce: true, form: 'star', orn: ['star', 'acorn'], pal: PAL.gold, desc: '三行穿透星屑，单发更重' },
  polestar:       { name: '极星树',     from: ['frost', 'star'],   cost: 225, cd: 14, hp: 300, kind: 'shoot', rate: 1.6, dmg: 16, lanes: [-1, 0, 1], slow: true, form: 'star', orn: ['star', 'ice'], pal: PAL.ice, desc: '三行冰星' },
  icesap:         { name: '冰脂松',     from: ['frost', 'sap'],    cost: 200, cd: 12, hp: 420, kind: 'sap', radius: 140, slowMul: .35, form: 'round', orn: ['sap', 'ice'], pal: PAL.ice, desc: '更大更黏的冰树脂' },
  toxicsap:       { name: '毒脂松',     from: ['poison', 'sap'],   cost: 200, cd: 12, hp: 420, kind: 'sap', radius: 130, slowMul: .5, poison: 8, form: 'round', orn: ['sap', 'bubble'], pal: PAL.poison, desc: '树脂里泡着毒' },
  lighthouse:     { name: '灯塔树',     from: ['lantern', 'sun'],  cost: 175, cd: 12, hp: 320, kind: 'aura', radius: 150, mul: 1.35, produce: { every: 9, val: 25 }, form: 'round', orn: ['lantern', 'coin'], pal: PAL.sun, desc: '照亮全场并结钱' },
  blazetorch:     { name: '烈焰火炬',   from: ['lantern', 'flame'],cost: 225, cd: 12, hp: 320, kind: 'shoot', rate: 1.8, dmg: 24, splash: 52, burn: true, aura: { radius: 120, mul: 1.2 }, form: 'round', orn: ['fire', 'lantern'], pal: PAL.fire, desc: '火弹 + 附近增伤' },
  windcall:       { name: '风吟树',     from: ['clover', 'sonic'], cost: 225, cd: 14, hp: 320, kind: 'push', rate: 6, dist: 90, form: 'round', orn: ['wind', 'note'], pal: PAL.sonic, desc: '每 6 秒把整行吹退' },
  money:          { name: '摇钱树',     from: ['sun', 'coin'],     cost: 150, cd: 10, hp: 300, produce: { every: 5, val: 40 }, death: { coins: 8, val: 40 }, form: 'round', orn: ['coin'], pal: PAL.gold, desc: '每 5 秒掉 40 钱；倒下时爆出 8 枚大金币' },
  acornbomb:      { name: '橡果炸弹',   from: ['acorn', 'cherry'], cost: 200, cd: 20, hp: 999, kind: 'bomb', fuse: .9, dmg: 1300, radius: 170, death: { boom: { dmg: 900, radius: 150 } }, form: 'bomb', orn: ['acorn'], pal: PAL.fire, desc: '更大的爆炸范围；被咬掉也会炸' },
  flamebomb:      { name: '烈焰爆枫',   from: ['cherry', 'flame'], cost: 225, cd: 22, hp: 999, kind: 'bomb', fuse: 1.1, dmg: 1100, radius: 160, burn: true, death: { boom: { dmg: 800, radius: 150, burn: true } }, form: 'bomb', orn: ['fire'], pal: PAL.fire, desc: '爆炸后留下火海；被咬掉也会炸' },
  thornwall:      { name: '荆棘高墙',   from: ['tall', 'thorn'],   cost: 200, cd: 16, hp: 3000, kind: 'wall', melee: { rate: .9, dmg: 22, radius: 80 }, death: { boom: { dmg: 320, radius: 130 } }, form: 'tallwall', orn: ['spike'], pal: PAL.poison, desc: '墙也会反击；倒下时荆棘四散' },
  frostbamboo:    { name: '冰笋炮',     from: ['bamboo', 'frost'], cost: 275, cd: 16, hp: 320, kind: 'shoot', rate: 2.2, dmg: 70, lob: true, splash: 64, slow: true, form: 'bamboo', orn: ['ice'], pal: PAL.ice, desc: '抛射冰笋，砸中一片' },
  stormbamboo:    { name: '雷笋炮',     from: ['bamboo', 'bolt'],  cost: 300, cd: 18, hp: 320, kind: 'shoot', rate: 2.2, dmg: 66, lob: true, splash: 60, chain: 3, form: 'bamboo', orn: ['bolt'], pal: PAL.bolt, desc: '抛射雷笋，落地放电' },
  ironstump:      { name: '铁桩高墙',   from: ['spike', 'tall'],   cost: 200, cd: 16, hp: 1800, kind: 'spike', rate: .5, dmg: 26, radius: 80, form: 'stump', orn: ['spike'], pal: PAL.wall, desc: '铁桩带刺，越踩越疼' },
  glowshroom:     { name: '光菇树',     from: ['shroom', 'sun'],   cost: 125, cd: 8,  hp: 260, kind: 'shoot', rate: 1.3, dmg: 14, produce: { every: 9, val: 20 }, form: 'shroom', orn: ['glow', 'sun'], pal: PAL.shroom, desc: '边吐光弹边发光合' },
  nightbloom:     { name: '夜霜菇树',   from: ['shroom', 'frost'], cost: 150, cd: 9,  hp: 260, kind: 'shoot', rate: 1.4, dmg: 14, slow: true, form: 'shroom', orn: ['glow', 'ice'], pal: PAL.shroom, desc: '便宜的减速光弹' }
};

const PLANT_DEFS = Object.assign({}, BASE, FUSED);

/* 融合配方表：key 为两个材料按字母序拼接 */
const RECIPES = {};
Object.keys(FUSED).forEach(k => {
  const f = FUSED[k];
  if (f.from && f.from.length === 2) RECIPES[f.from.slice().sort().join('+')] = k;
});

function recipeOf(a, b) {
  if (!a || !b) return null;
  return RECIPES[[a, b].sort().join('+')] || null;
}

/* 松系是唯一能穿透的谱系 */
function isPineType(type, seen) {
  if (type === 'pine') return true;
  const d = PLANT_DEFS[type];
  if (!d) return false;
  if (d.pine) return true;
  seen = seen || new Set();
  if (seen.has(type)) return false;
  seen.add(type);
  return !!(d.from && d.from.some(t => isPineType(t, seen)));
}

/* 桃系：含桃树的融合会获得剧毒加成 */
function isPeachType(type, seen) {
  if (type === 'peach') return true;
  const d = PLANT_DEFS[type];
  if (!d) return false;
  if (d.peach) return true;
  seen = seen || new Set();
  if (seen.has(type)) return false;
  seen.add(type);
  return !!(d.from && d.from.some(t => isPeachType(t, seen)));
}
Object.keys(PLANT_DEFS).forEach(k => {
  if (!isPineType(k)) delete PLANT_DEFS[k].pierce;
});

/* 自由融合：没有固定配方的组合也能合；先放后放结果一样，产物还能继续合 */
function freeFusion(a, b) {
  if (!PLANT_DEFS[a] || !PLANT_DEFS[b]) return null;
  /* 规范化顺序：同样的两棵树，不论先放哪棵，产物完全一致 */
  const pair = [a, b].sort();
  const A = PLANT_DEFS[pair[0]], B = PLANT_DEFS[pair[1]];
  const key = 'free_' + pair[0] + '_' + pair[1];
  if (PLANT_DEFS[key]) return key;
  const attack = ['shoot', 'melee', 'spike', 'bomb'];
  let kind = A.kind;
  if (attack.indexOf(kind) < 0 && attack.indexOf(B.kind) >= 0) kind = B.kind;
  const pine = isPineType(pair[0]) || isPineType(pair[1]);
  const peach = isPeachType(pair[0]) || isPeachType(pair[1]);
  const d = {
    name: (A.name + '·' + B.name).slice(0, 12),
    from: pair.slice(), free: true, pine, peach,
    cost: 0, cd: 0,
    kind,
    form: A.form || 'round',
    orn: Array.from(new Set([...(A.orn || []), ...((B.orn || []).slice(0, 1))])).slice(0, 3),
    pal: A.pal,
    /* 自由融合：生命 ×1.4，伤害 ×1.25 + 8，攻速取更快的一方再快 15% */
    hp: Math.round(Math.max(A.hp || 300, B.hp || 300) * 1.4),
    rate: Math.round(Math.min(A.rate || 1.2, B.rate || 1.2) * .85 * 100) / 100,
    dmg: Math.round(Math.max(A.dmg || 0, B.dmg || 0) * 1.25 + 8),
    desc: '自由融合：' + A.name + ' + ' + B.name + '（顺序不影响）'
  };
  if (pine) d.pierce = true;
  if (A.slow || B.slow) d.slow = true;
  if (A.burn || B.burn) d.burn = true;
  if (A.stun || B.stun) d.stun = Math.max(A.stun || 0, B.stun || 0);
  if (A.poison || B.poison) d.poison = Math.max(A.poison || 0, B.poison || 0);
  if (A.chain || B.chain) d.chain = Math.max(A.chain || 0, B.chain || 0);
  if (A.splash || B.splash) d.splash = Math.max(A.splash || 0, B.splash || 0);
  if (A.lanes || B.lanes) {
    d.lanes = [...new Set([...(A.lanes || [0]), ...(B.lanes || [0])])].sort((x, y) => x - y);
  }
  if (A.wave || B.wave) d.wave = true;
  if (A.lob || B.lob) d.lob = true;
  const shots = Math.max(A.shots || 1, B.shots || 1);
  if (shots > 1) d.shots = shots;
  if (A.produce || B.produce) {
    const pa = A.produce || { every: 99, val: 0 }, pb = B.produce || { every: 99, val: 0 };
    d.produce = (pa.val / pa.every >= pb.val / pb.every) ? pa : pb;
  }
  /* 亡语技能：任意一方有，就继承；两方都有时取更强的那个 */
  if (A.death || B.death) d.death = A.death || B.death;
  /* 桃系加成：攻击带剧毒、范围更大，身边还会持续散毒 */
  if (peach) {
    d.peach = true;
    d.poison = Math.max(d.poison || 0, 18);
    d.splash = Math.max(d.splash || 0, 48);
    d.poisonTouch = { dps: 20, time: 4 };
    d.poisonAura = { radius: 120, dps: 12 };
    d.desc = '剧毒融合：' + A.name + ' + ' + B.name + '，攻击和亡语都带毒（顺序不影响）';
  }
  if (kind === 'melee') d.radius = Math.max(A.radius || 0, B.radius || 0, 132);
  if (kind === 'bomb') d.fuse = A.fuse || B.fuse || .8;
  PLANT_DEFS[key] = d;
  return key;
}

/* ================= 僵尸 ================= */
const ZOMBIE_DEFS = {
  basic:    { name: '蓝袍尸', hp: 180, speed: 15.5, dmg: 35, scale: 1 },
  cone:     { name: '黄袍护法', hp: 360, speed: 15, dmg: 35, scale: 1, armor: true },
  runner:   { name: '红袍尸', hp: 170, speed: 32, dmg: 28, scale: .96 },
  jumper:   { name: '青袍跳尸', hp: 230, speed: 18, dmg: 35, scale: 1, jump: true },
  tank:     { name: '黑袍尸', hp: 1050, speed: 10.5, dmg: 60, scale: 1.08, armor: true },
  healer:   { name: '白袍道士尸', hp: 290, speed: 15, dmg: 30, scale: 1, heal: 12 },
  splitter: { name: '紫袍双面尸', hp: 330, speed: 17, dmg: 35, scale: 1, split: true },
  spawn:    { name: '纸人', hp: 90, speed: 28, dmg: 20, scale: .72 },
  boss:     { name: '金袍尸王', hp: 4200, speed: 9, dmg: 120, scale: 1.5, boss: true },

  gray:     { name: '灰袍尸', hp: 230, speed: 15.5, dmg: 35, scale: 1 },
  orange:   { name: '橙袍尸', hp: 200, speed: 19, dmg: 32, scale: 1 },
  brown:    { name: '褐袍僧尸', hp: 300, speed: 14, dmg: 40, scale: 1 },
  pink:     { name: '粉袍新娘尸', hp: 260, speed: 18, dmg: 32, scale: 1 },
  jade:     { name: '玉袍尸', hp: 320, speed: 15, dmg: 38, scale: 1 },
  copper:   { name: '铜袍尸', hp: 480, speed: 13, dmg: 42, scale: 1.02, armor: true },
  silver:   { name: '银甲尸', hp: 560, speed: 14, dmg: 46, scale: 1.04, armor: true },
  ink:      { name: '墨袍书生尸', hp: 300, speed: 17, dmg: 36, scale: 1 },
  poison:   { name: '毒袍尸', hp: 270, speed: 16, dmg: 36, scale: 1 },
  fire:     { name: '火袍尸', hp: 330, speed: 16, dmg: 40, scale: 1 },
  ice:      { name: '冰袍尸', hp: 360, speed: 13, dmg: 42, scale: 1 },
  thunder:  { name: '雷袍尸', hp: 290, speed: 21, dmg: 38, scale: 1 },
  scholar:  { name: '书生尸', hp: 240, speed: 15, dmg: 32, scale: 1 },
  swordsman:{ name: '剑客尸', hp: 340, speed: 22, dmg: 44, scale: 1 },
  monk:     { name: '僧尸', hp: 520, speed: 12, dmg: 48, scale: 1.04 },
  taoist:   { name: '道士尸', hp: 300, speed: 15, dmg: 30, scale: 1, heal: 10 },
  judge:    { name: '判官尸', hp: 620, speed: 11, dmg: 54, scale: 1.06, armor: true },
  yaksha:   { name: '夜叉尸', hp: 380, speed: 24, dmg: 44, scale: 1 },
  rokshasa: { name: '罗刹尸', hp: 700, speed: 14, dmg: 58, scale: 1.08, armor: true },
  impermanence: { name: '无常尸', hp: 450, speed: 26, dmg: 46, scale: 1 },
  palanquin:{ name: '轿夫尸', hp: 780, speed: 10, dmg: 62, scale: 1.08, armor: true },
  general:  { name: '将军尸', hp: 1100, speed: 12, dmg: 70, scale: 1.12, armor: true }
};

/* ================= 冒险关卡 =================
   intro：通关本关后解锁的树 */
const LEVELS = [
  { name: '后院初见',   waves: 4,  pool: ['basic'], sun: 150, intro: ['wall'] },
  { name: '黄袍压境',   waves: 5,  pool: ['basic', 'cone', 'gray'], sun: 150, intro: ['willow', 'peach'] },
  { name: '疾行小径',   waves: 5,  pool: ['basic', 'runner', 'orange'], sun: 150, intro: ['frost', 'flytrap'] },
  { name: '霜叶林',     waves: 6,  pool: ['cone', 'runner', 'brown'], sun: 175, intro: ['flame'] },
  { name: '火星四溅',   waves: 6,  pool: ['basic', 'jumper', 'pink'], sun: 175, intro: ['thorn', 'torch'] },
  { name: '荆棘丛',     waves: 7,  pool: ['runner', 'cone', 'jade'], sun: 175, intro: ['cherry'] },
  { name: '一触即发',   waves: 7,  pool: ['tank', 'cone', 'copper'], sun: 175, intro: ['bolt', 'pine'] },
  { name: '雷雨林场',   waves: 8,  pool: ['runner', 'jumper', 'thunder'], sun: 200, intro: ['sonic'] },
  { name: '回声谷',     waves: 8,  pool: ['cone', 'tank', 'silver'], sun: 200, intro: ['magnet'] },
  { name: '黑袍军团',   waves: 9,  pool: ['tank', 'healer', 'taoist'], sun: 200, intro: ['poison'] },
  { name: '毒雾深处',   waves: 9,  pool: ['splitter', 'basic', 'poison'], sun: 200, intro: ['spud'] },
  { name: '地下埋伏',   waves: 10, pool: ['runner', 'tank', 'ink'], sun: 225, intro: ['spike'] },
  { name: '尖刺防线',   waves: 10, pool: ['jumper', 'tank', 'fire'], sun: 225, intro: ['tall'] },
  { name: '高墙之后',   waves: 10, pool: ['tank', 'splitter', 'ice'], sun: 225, intro: ['bamboo'] },
  { name: '竹影婆娑',   waves: 11, pool: ['jumper', 'healer', 'scholar'], sun: 250, intro: ['star'] },
  { name: '星夜',       waves: 11, pool: ['splitter', 'jumper', 'swordsman'], sun: 250, intro: ['sap'] },
  { name: '树脂陷阱',   waves: 12, pool: ['tank', 'healer', 'monk'], sun: 250, intro: ['lantern'] },
  { name: '灯火通明',   waves: 12, pool: ['healer', 'splitter', 'yaksha'], sun: 275, intro: ['clover'] },
  { name: '风声',       waves: 13, pool: ['jumper', 'tank', 'judge'], sun: 275, intro: ['coin'] },
  { name: '摇钱树',     waves: 14, pool: ['tank', 'splitter', 'rokshasa', 'impermanence'], sun: 300, intro: ['shroom'], boss: true },
  { name: '最终防线',   waves: 15, pool: ['tank', 'splitter', 'palanquin', 'general', 'healer'], sun: 325, boss: true }
];

/* ================= 进度存档 ================= */
const PKEY = 'trees_progress_v2';
let progress = { cleared: {} };

function loadProgress() {
  try {
    const d = JSON.parse(localStorage.getItem(PKEY) || 'null');
    if (d && d.cleared && typeof d.cleared === 'object') progress.cleared = d.cleared;
  } catch (e) { /* 忽略损坏存档 */ }
}

function saveProgress() {
  try { localStorage.setItem(PKEY, JSON.stringify(progress)); } catch (e) { /* 隐私模式 */ }
}

const levelOpen = i => i === 0 || !!progress.cleared[i - 1];
const levelCleared = i => !!progress.cleared[i];

/* 已解锁的树：开局两种 + 已通关关卡奖励 */
function unlockedPlants() {
  const set = { sun: true, acorn: true };
  Object.keys(progress.cleared).forEach(k => {
    if (!progress.cleared[k]) return;
    const lv = LEVELS[Number(k)];
    if (lv && lv.intro) lv.intro.forEach(x => { set[x] = true; });
  });
  return ORDER.filter(k => set[k]);
}

/* ================= 状态 ================= */
const G = {
  mode: 'map',          // map | playing | paused | win | lose
  levelIdx: 0,
  level: LEVELS[0],
  sun: 150,
  wave: 0,
  waves: [],
  nextWaveT: 8,
  queue: [],
  spawnT: 0,
  plants: [],
  zombies: [],
  shots: [],
  suns: [],
  fx: [],
  texts: [],
  lines: [],
  mowers: [],
  cd: {},
  sel: null,
  shovel: false,
  hover: null,
  mouse: null,
  speed: 1,
  time: 0,
  sunT: 5,
  endT: 0,
  banner: null,
  shake: 0,
  flash: 0,
  handFrom: 'map',
  stars: [],
  tufts: [],
  flies: []
};

ORDER.forEach(k => { G.cd[k] = 0; });

/* ================= 工具 ================= */
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function rrect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

function cellAt(x, y) {
  const c = Math.floor((x - B.x) / B.cw);
  const r = Math.floor((y - B.y) / B.ch);
  if (c < 0 || c >= B.cols || r < 0 || r >= B.rows) return null;
  return { r, c };
}

function plantAt(r, c) {
  return G.plants.find(p => p.r === r && p.c === c) || null;
}

function addFx(x, y, color, n, power) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = rand(30, 130) * (power || 1);
    G.fx.push({
      x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 20,
      life: rand(.25, .6), max: .6, color, size: rand(1.5, 3.5), grav: 120
    });
  }
}

function addText(x, y, text, color, size) {
  G.texts.push({ x, y, vy: -30, life: 1, max: 1, text, color: color || '#fff', size: size || 12 });
}

function toast(text) {
  G.banner = { text, t: 2.2 };
}

/* ================= 初始化装饰 ================= */
function initDecor() {
  G.stars = Array.from({ length: 46 }, () => ({
    x: rand(0, W), y: rand(8, 118), r: rand(.6, 1.7), p: rand(0, 6.28)
  }));
  G.tufts = [];
  for (let r = 0; r < B.rows; r++) {
    for (let c = 0; c < B.cols; c++) {
      for (let i = 0; i < 3; i++) {
        G.tufts.push({
          x: colX(c) + rand(-30, 30),
          y: laneY(r) + rand(10, 34),
          h: rand(4, 9),
          lean: rand(-2, 2)
        });
      }
    }
  }
  G.flowers = Array.from({ length: 12 }, () => ({
    x: rand(B.x + 24, B.x + B.cw * B.cols - 24),
    y: rand(B.y + 24, B.y + B.ch * B.rows - 20),
    c: ['#e8e26a', '#ff9ec4', '#9fd8ff'][Math.floor(rand(0, 3))],
    p: rand(0, 6.28)
  }));
  G.flies = Array.from({ length: 14 }, () => ({
    x: rand(120, 940), y: rand(150, 580), p: rand(0, 6.28), sp: rand(.3, .8)
  }));
}

/* ================= 开始关卡 ================= */
function startLevel(idx) {
  const lv = LEVELS[idx];
  if (!lv) return;
  G.levelIdx = idx;
  G.level = lv;
  G.waves = buildWaves(idx);
  G.sun = lv.sun;
  G.wave = 0;
  G.nextWaveT = 9;
  G.queue = [];
  G.spawnT = 0;
  G.plants = [];
  G.zombies = [];
  G.shots = [];
  G.suns = [];
  G.fx = [];
  G.texts = [];
  G.lines = [];
  G.mowers = Array.from({ length: B.rows }, (_, r) => ({ lane: r, x: 68, used: false, run: false }));
  ORDER.forEach(k => { G.cd[k] = 0; });
  G.sel = null;
  G.shovel = false;
  G.hover = null;
  G.speed = 1;
  G.sunT = 4;
  G.endT = 0;
  G.time = 0;
  G.banner = { text: '第 ' + (idx + 1) + ' 关 · ' + lv.name, t: 2.6 };
  G.mode = 'playing';
  hideOverlay();
  syncTools();
  updateTip();
  renderCards(true);
  updateHud(true);
}

/* ================= 阳光 ================= */
function spawnSkySun() {
  G.suns.push({
    x: rand(B.x + 40, B.x + B.cw * B.cols - 40),
    y: -30,
    ty: rand(B.y + 40, B.y + B.ch * B.rows - 30),
    life: 12,
    val: 25,
    bob: rand(0, 6.28)
  });
}

function plantSun(p, val) {
  G.suns.push({
    x: colX(p.c) + rand(-8, 8),
    y: laneY(p.r) - 26,
    ty: laneY(p.r) + rand(4, 18),
    life: 11,
    val: val || 25,
    bob: rand(0, 6.28)
  });
}

/* ================= 亡语技能 ================= */
/* 植物被僵尸摧毁时触发；铲掉不会触发，避免刷资源 */
function plantDeath(p) {
  if (!p || p.deadDone) return;
  p.deadDone = true;
  const d = PLANT_DEFS[p.type];
  if (!d || !d.death) return;
  const k = d.death;
  const x = colX(p.c), y = laneY(p.r);

  if (k.coins) {
    const val = k.val || 25;
    for (let i = 0; i < k.coins; i++) {
      G.suns.push({
        x: x + rand(-52, 52),
        y: y - rand(2, 34),
        ty: y + rand(-8, 20),
        life: 14,
        val,
        bob: rand(0, 6.28)
      });
    }
    addText(x, y - 46, '金币雨！+' + (k.coins * val), '#ffd166', 13);
    if (window.SFX) SFX.play('coin', .5);
  }

  if (k.boom) {
    const b = k.boom;
    addFx(x, y, b.poison ? '#9be36a' : b.slow ? '#9fe3ff' : b.burn ? '#ff9a5e' : '#ffd166', 30, 1.3);
    G.shake = Math.max(G.shake, .32);
    for (const z of G.zombies) {
      if (z.dead) continue;
      if (Math.abs(z.x - x) > b.radius) continue;
      if (Math.abs(laneY(z.lane) - y) > 110) continue;
      damageZombie(z, b.dmg || 200, {
        slow: !!b.slow, burn: !!b.burn, poison: b.poison || 0, pierce: true
      });
    }
    if (window.SFX) SFX.play('boom', .4);
  }

  if (k.heal) {
    let n = 0;
    for (const o of G.plants) {
      if (o === p || o.hp <= 0) continue;
      if (Math.abs(colX(o.c) - x) > k.heal.radius) continue;
      if (Math.abs(laneY(o.r) - y) > 110) continue;
      o.hp = Math.min(o.maxHp, o.hp + o.maxHp * k.heal.pct);
      n++;
    }
    if (n) addText(x, y - 46, '护佑！', '#9be36a', 12);
  }
}

/* ================= 种植 / 融合 ================= */
function placePlant(r, c, type) {
  const d = PLANT_DEFS[type];
  if (!d) return;
  if (G.cd[type] > 0) { toast('这张卡片还在冷却'); return; }
  if (G.sun < d.cost) { toast('钱不足'); return; }

  G.sun -= d.cost;
  G.cd[type] = d.cd;
  G.plants.push({
    type, r, c,
    hp: d.hp, maxHp: d.hp,
    fireT: .4, prodT: 2.5, atkT: .4, fuseT: .7, armT: d.arm || 0,
    fused: [], fuseLv: 0
  });
  addFx(colX(c), laneY(r) + 12, '#7ec850', 10, .6);
  if (window.SFX) SFX.play('plant', .4);
  G.sel = null;
  updateTip();
  renderCards();
}

function tryFuse(p, type) {
  const res = recipeOf(p.type, type) || freeFusion(p.type, type);
  const d = PLANT_DEFS[type];
  if (!res) {
    toast('这两种树无法融合');
    if (window.SFX) SFX.play('error', .35);
    return;
  }
  if (G.cd[type] > 0) { toast('这张卡片还在冷却'); return; }
  if (G.sun < d.cost) { toast('钱不足'); return; }

  G.sun -= d.cost;
  G.cd[type] = d.cd;

  const oldType = p.type;
  const nd = PLANT_DEFS[res];
  p.type = res;
  p.maxHp = nd.hp;
  p.hp = nd.hp;
  p.fused = [oldType, type];
  p.fireT = .3;
  p.prodT = 1.5;
  p.atkT = .3;
  p.fuseT = nd.fuse || .7;
  p.armT = nd.arm || 0;
  p.fuseLv = (p.fuseLv || 0) + 1;

  const x = colX(p.c), y = laneY(p.r);
  addFx(x, y, '#ffd166', 22, 1.2);
  addText(x, y - 40, '融合！' + nd.name, '#ffd166', 13);
  if (window.SFX) SFX.play('fuse', .5);
  G.sel = null;
  updateTip();
  renderCards();
}

/* ================= 僵尸 ================= */
function pickLane() {
  const load = [0, 0, 0, 0, 0];
  G.zombies.forEach(z => { load[z.lane]++; });
  let best = 0;
  for (let i = 1; i < load.length; i++) if (load[i] < load[best]) best = i;
  if (Math.random() < .55) return best;
  return Math.floor(Math.random() * B.rows);
}

function spawnZombie(type) {
  const d = ZOMBIE_DEFS[type];
  if (!d) return;
  /* 精英出现率：反比例曲线，前期快速上升、后期趋近平缓 */
  const eliteChance = Math.min(.28, Math.max(.05, .28 - 1.6 / (G.wave + 3)));
  const elite = (type !== 'boss' && type !== 'spawn') && G.wave >= 4 &&
    Math.random() < eliteChance;

  const hpMul = 1 + G.levelIdx * .06 + Math.max(0, G.wave - 1) * .03;
  const hp = d.hp * hpMul * (elite ? 1.6 : 1);
  const z = {
    type,
    lane: pickLane(),
    x: W + rand(10, 70),
    hp, maxHp: hp,
    speed: d.speed * (1 + G.levelIdx * .004),
    dmg: d.dmg,
    armor: !!d.armor,
    elite,
    skill: elite ? ['shield', 'rage', 'regen', 'slam', 'drain'][Math.floor(Math.random() * 5)] : null,
    bossSkill: type === 'boss' ? ['quake', 'summon', 'roar'][Math.floor(Math.random() * 3)] : null,
    spawnT: type === 'boss' ? 1.8 : 0,
    skillT: 3.2,
    shield: 0,
    slowT: 0,
    burnT: 0,
    burnDps: 0,
    poisonT: 0,
    poisonDps: 0,
    stunT: 0,
    atkT: 0,
    jumpT: 0,
    hurtT: 0,
    dead: false,
    seed: rand(0, 9),
    phase: rand(0, 6.28)
  };
  if (z.skill === 'shield') z.shield = 120 + G.wave * 16;
  if (type === 'boss') z.x = W - 140;
  G.zombies.push(z);

  /* BOSS 登场：震屏、闪光、专属横幅与音效 */
  if (type === 'boss') {
    G.shake = 1.4;
    G.flash = .9;
    G.banner = { text: '金袍尸王 · 降临', t: 3.6, boss: true };
    addFx(z.x, laneY(z.lane) - 10, '#ffd166', 40, 1.2);
    addText(z.x, laneY(z.lane) - 64, '尸 王 降 临', '#ffd166', 18);
    if (window.SFX) {
      SFX.play('alarm', .6);
      setTimeout(() => { try { SFX.play('boss', .65); } catch (e) { /* 忽略 */ } }, 260);
    }
  }
}

function damageZombie(z, dmg, opt) {
  if (z.dead) return;
  opt = opt || {};
  if (z.armor && !opt.pierce) dmg *= .78;
  if (z.shield > 0) {
    const ab = Math.min(z.shield, dmg);
    z.shield -= ab;
    dmg -= ab;
    addFx(z.x, laneY(z.lane) - 20, '#7fd8ff', 3, .5);
    if (dmg <= 0) return;
  }
  z.hp -= dmg;
  z.hurtT = .12;
  if (opt.slow) {
    z.slowT = Math.max(z.slowT, 2.4);
    z.slowMul = Math.min(z.slowMul === undefined ? 1 : z.slowMul, .52);
  }
  if (opt.burn) { z.burnT = 3; z.burnDps = Math.max(z.burnDps, 7); }
  if (opt.poison) { z.poisonT = Math.max(z.poisonT, 3.2); z.poisonDps = Math.max(z.poisonDps, opt.poison); }
  if (opt.stun) z.stunT = Math.max(z.stunT, opt.stun);
  if (opt.strip) z.armor = false;
  if (z.hp <= 0) killZombie(z);
}

function killZombie(z) {
  if (z.dead) return;
  z.dead = true;
  const y = laneY(z.lane) - 10;
  if (z.type === 'boss') {
    addFx(z.x, y, '#ffd166', 40, 1.8);
    addFx(z.x, y, '#ff3b5c', 26, 1.4);
    toast('金袍尸王倒下了！');
  } else {
    addFx(z.x, y, '#7ec850', 10, .8);
  }

  const d = ZOMBIE_DEFS[z.type];
  if (window.SFX) {
    if (z.type === 'boss') SFX.play('boom', .5);
    else {
      const now = performance.now();
      if (now - (killZombie._t || 0) > 110) { killZombie._t = now; SFX.play('pop', .09, .9 + Math.random() * .3); }
    }
  }
  if (d.split) {
    for (let i = 0; i < 2; i++) {
      spawnZombie('spawn');
      const sp = G.zombies[G.zombies.length - 1];
      if (sp) { sp.lane = z.lane; sp.x = z.x + (i ? 14 : -14); }
    }
  }
}

/* ================= 波次 ================= */
function buildWaves(li) {
  const lv = LEVELS[li];
  const out = [];
  for (let w = 0; w < lv.waves; w++) {
    const n = Math.max(2, Math.round(2 + w * 1.35 + li * .22));
    const arr = [];
    for (let i = 0; i < n; i++) arr.push(lv.pool[Math.floor(Math.random() * lv.pool.length)]);
    if (w === lv.waves - 1) {
      for (let i = 0; i < Math.ceil(n * .5); i++) arr.push(lv.pool[lv.pool.length - 1]);
      if (lv.boss) arr.push('boss');
    }
    out.push(arr);
  }
  return out;
}

function startWave() {
  G.wave++;
  G.queue = (G.waves[G.wave - 1] || []).slice();
  G.spawnT = .35;
  G.nextWaveT = 22;
  const last = G.wave === G.waves.length;
  const boss = last && G.level && G.level.boss;
  if (window.SFX) SFX.play('wave', .4);
  G.banner = {
    text: boss ? '最终波 · 金袍尸王来袭' : last ? '最后一波！' : '第 ' + G.wave + ' 波来袭',
    t: 2.4
  };
}

/* ================= 主循环 ================= */
function step(dt) {
  G.time += dt;

  unlockedPlants().forEach(k => {
    if (G.cd[k] > 0) G.cd[k] = Math.max(0, G.cd[k] - dt);
  });

  G.sunT -= dt;
  if (G.sunT <= 0) { spawnSkySun(); G.sunT = rand(6.5, 9.5); }

  if (G.wave < G.waves.length) {
    G.nextWaveT -= dt;
    if (G.nextWaveT <= 0) startWave();
  }
  if (G.queue.length) {
    G.spawnT -= dt;
    if (G.spawnT <= 0) {
      spawnZombie(G.queue.shift());
      G.spawnT = Math.max(.5, 1.3 - G.wave * .06);
    }
  } else if (G.wave > 0 && G.wave < G.waves.length && G.zombies.length === 0) {
    G.nextWaveT = Math.min(G.nextWaveT, 3.5);
  }

  updatePlants(dt);
  updateShots(dt);
  updateZombies(dt);
  updateMowers(dt);
  updateSuns(dt);
  updateFx(dt);

  if (G.wave >= G.waves.length && G.queue.length === 0 && G.zombies.length === 0) {
    G.endT += dt;
    if (G.endT > 1.2) endGame(true);
  }
}

/* ================= 植物行为 ================= */
function auraMul(p) {
  let m = 1;
  for (const o of G.plants) {
    if (o === p) continue;
    const od = PLANT_DEFS[o.type];
    if (!od) continue;
    const a = od.aura || (od.kind === 'aura' ? { radius: od.radius, mul: od.mul } : null);
    if (!a) continue;
    const dx = colX(o.c) - colX(p.c);
    const dy = laneY(o.r) - laneY(p.r);
    if (dx * dx + dy * dy <= a.radius * a.radius) m *= a.mul;
  }
  return m;
}

function fireShot(p, d, lane, px, py, mul) {
  const now = (window.performance && performance.now) ? performance.now() : Date.now();
  if (window.SFX && now - (fireShot._t || 0) > 170) {
    fireShot._t = now;
    SFX.play('shoot', .09, .9 + Math.random() * .25);
  }
  if (d.wave) {
    G.shots.push({
      wave: true, x: px + 20, y: py - 12, lane,
      speed: 240, dmg: d.dmg * mul, life: 4, hit: new Set(),
      slow: !!d.slow, burn: !!d.burn, poison: d.poison || 0, stun: d.stun || 0,
      color: d.pal ? d.pal[1] : '#8fe0ff'
    });
    return;
  }
  if (d.lob) {
    const target = Math.min(W + 20, px + 560);
    G.shots.push({
      lob: true, x: px, y: py - 18, x0: px, y0: py - 18, tx: target,
      t: 0, dur: .9, lane, dmg: d.dmg * mul, splash: d.splash || 0,
      slow: !!d.slow, burn: !!d.burn, chain: d.chain || 0,
      kind: d.slow ? 'ice' : d.burn ? 'fire' : 'bamboo', life: 3
    });
    return;
  }
  const n = d.shots || 1;
  for (let i = 0; i < n; i++) {
    G.shots.push({
      x: px + 16 - i * 34, y: py - 12, lane,
      vx: 430, dmg: d.dmg * mul, life: 3,
      kind: d.slow ? 'ice' : d.burn ? 'fire' : d.poison ? 'poison' : d.stun ? 'bolt' : d.lanes ? 'star' : 'acorn',
      slow: !!d.slow, burn: !!d.burn, poison: d.poison || 0, stun: d.stun || 0,
      splash: d.splash || 0, chain: d.chain || 0, pierce: !!d.pierce, strip: !!d.strip,
      hit: new Set()
    });
  }
}

function chainLightning(from, dmg, count, opt) {
  let src = from, d = dmg;
  const hits = [from];
  for (let i = 0; i < count; i++) {
    let best = null, bd = 160 * 160;
    for (const z of G.zombies) {
      if (z.dead || hits.indexOf(z) >= 0) continue;
      const dx = z.x - src.x, dy = laneY(z.lane) - laneY(src.lane);
      const dd = dx * dx + dy * dy;
      if (dd < bd) { bd = dd; best = z; }
    }
    if (!best) break;
    d *= .75;
    G.lines.push({
      ax: src.x, ay: laneY(src.lane) - 26, bx: best.x, by: laneY(best.lane) - 26,
      life: .16, max: .16
    });
    damageZombie(best, d, opt);
    hits.push(best);
    src = best;
  }
}

function explode(p, d) {
  const px = colX(p.c), py = laneY(p.r);
  if (window.SFX) SFX.play('boom', .5);
  addFx(px, py, '#ff7a45', 30, 1.6);
  addFx(px, py, '#ffd166', 20, 1.2);
  for (const z of G.zombies) {
    if (z.dead) continue;
    const dy = laneY(z.lane) - py;
    if (Math.abs(z.x - px) < d.radius && Math.abs(dy) < 120) {
      damageZombie(z, d.dmg, { burn: !!d.burn });
    }
  }
}

function updatePlants(dt) {
  for (const p of G.plants) {
    const d = PLANT_DEFS[p.type];
    if (!d) continue;
    const px = colX(p.c), py = laneY(p.r);

    if (d.produce) {
      p.prodT -= dt;
      if (p.prodT <= 0) {
        p.prodT = d.produce.every;
        plantSun(p, d.produce.val);
      }
    }

    /* 桃系毒雾：范围内的僵尸持续中毒 */
    if (d.poisonAura) {
      p.auraT = (p.auraT === undefined ? .5 : p.auraT) - dt;
      if (p.auraT <= 0) {
        p.auraT = .8;
        let poisoned = false;
        for (const z of G.zombies) {
          if (z.dead) continue;
          if (Math.abs(z.x - px) > d.poisonAura.radius) continue;
          if (Math.abs(laneY(z.lane) - py) > 100) continue;
          z.poisonT = Math.max(z.poisonT, 2);
          z.poisonDps = Math.max(z.poisonDps, d.poisonAura.dps);
          poisoned = true;
        }
        if (poisoned) addFx(px, py + 6, '#9be36a', 2, .45);
      }
    }

    if (d.kind === 'bomb') {
      p.fuseT -= dt;
      if (p.fuseT <= 0) {
        explode(p, d);
        p.hp = 0;
      }
      continue;
    }

    if (d.kind === 'mine') {
      p.armT -= dt;
      if (p.armT <= 0) {
        const z = G.zombies.find(o => !o.dead && o.lane === p.r && Math.abs(o.x - px) < 34);
        if (z) {
          addFx(px, py, '#ffb04d', 26, 1.5);
          for (const o of G.zombies) {
            if (o.dead) continue;
            if (Math.abs(o.x - px) < d.radius && Math.abs(laneY(o.lane) - py) < 110) damageZombie(o, d.dmg);
          }
          p.hp = 0;
        }
      }
      continue;
    }

    if (d.kind === 'spike') {
      p.atkT -= dt;
      if (p.atkT <= 0) {
        let hit = false;
        for (const z of G.zombies) {
          if (z.dead || z.lane !== p.r) continue;
          if (Math.abs(z.x - px) <= d.radius) {
            damageZombie(z, d.dmg, {});
            hit = true;
          }
        }
        if (hit) addFx(px, py + 16, '#c8d2df', 3, .4);
        p.atkT = d.rate;
      }
    }

    if (d.kind === 'melee' || d.melee) {
      const m = d.kind === 'melee' ? d : d.melee;
      const key = d.kind === 'melee' ? 'atkT' : 'meleeT';
      p[key] = (p[key] === undefined ? m.rate : p[key]) - dt;
      if (p[key] <= 0) {
        let hit = false;
        for (const z of G.zombies) {
          if (z.dead || z.lane !== p.r) continue;
          const dx = z.x - px;
          if (dx < -B.cw * 0.5 || dx > B.cw * 1.5) continue;
          if (Math.abs(dx) <= m.radius) {
            damageZombie(z, m.dmg, { poison: d.poison || 0 });
            hit = true;
          }
        }
        if (hit) addFx(px, py, '#9ce35d', 4, .5);
        p[key] = hit ? m.rate : .2;
      }
    }

    if (d.kind === 'sap') {
      p.atkT -= dt;
      if (p.atkT <= 0) {
        p.atkT = .5;
        for (const z of G.zombies) {
          if (z.dead || z.lane !== p.r) continue;
          if (Math.abs(z.x - px) <= d.radius) {
            z.slowT = Math.max(z.slowT, 1.2);
            z.slowMul = Math.min(z.slowMul || 1, d.slowMul || .5);
            if (d.poison) { z.poisonT = Math.max(z.poisonT, 2); z.poisonDps = Math.max(z.poisonDps, d.poison); }
            if (Math.random() < .25) addFx(z.x, laneY(z.lane) - 10, '#e8c46a', 1, .3);
          }
        }
      }
    }

    if (d.kind === 'push') {
      p.atkT -= dt;
      if (p.atkT <= 0) {
        p.atkT = d.rate;
        let pushed = false;
        for (const z of G.zombies) {
          if (z.dead || z.lane !== p.r) continue;
          if (z.x > px && z.x < W + 40) { z.x = Math.min(W + 50, z.x + d.dist); pushed = true; }
        }
        if (pushed) {
          addText(px, py - 34, '呼——', '#8ff0c8', 11);
          for (let i = 0; i < 4; i++) addFx(px + 30 + i * 30, py - 16, '#8ff0c8', 2, .6);
        }
      }
    }

    if (d.kind === 'magnet') {
      p.atkT -= dt;
      if (p.atkT <= 0) {
        let target = null, bd = d.range;
        for (const z of G.zombies) {
          if (z.dead || !z.armor || z.lane !== p.r) continue;
          const dd = z.x - px;
          if (dd > 0 && dd < bd) { bd = dd; target = z; }
        }
        if (target) {
          target.armor = false;
          damageZombie(target, 20);
          G.lines.push({ ax: px, ay: py - 20, bx: target.x, by: laneY(target.lane) - 26, life: .22, max: .22, magnet: true });
          addText(target.x, laneY(target.lane) - 40, '护甲被吸走', '#c9a6ff', 10);
          p.atkT = d.rate;
        } else {
          p.atkT = .6;
        }
      }
    }

    if (d.kind === 'shoot') {
      p.fireT -= dt;
      const lanes = d.lanes || [0];
      let ready = false;
      for (const off of lanes) {
        const r = p.r + off;
        if (r < 0 || r >= B.rows) continue;
        if (G.zombies.some(z => !z.dead && z.lane === r && z.x > px - 10 && z.x < W + 40)) { ready = true; break; }
      }
      if (ready && p.fireT <= 0) {
        p.fireT = d.rate;
        const mul = auraMul(p);
        for (const off of lanes) {
          const r = p.r + off;
          if (r < 0 || r >= B.rows) continue;
          fireShot(p, d, r, px, py, mul);
        }
      }
    }
  }
  /* 被震击 / BOSS 波及打死的树，也要触发亡语 */
  for (const p of G.plants) {
    if (p.hp > 0) continue;
    const d = PLANT_DEFS[p.type];
    if (!d || d.kind === 'bomb' || d.kind === 'mine') continue;
    plantDeath(p);
  }
  G.plants = G.plants.filter(p => p.hp > 0);
}

/* ================= 子弹 ================= */
function updateShots(dt) {
  for (const s of G.shots) {
    s.life -= dt;

    /* 火炬：路过的炮弹被烤热，伤害与点燃只加成一次 */
    if (!s.wave && !s.lob && !s.hot) {
      for (const p of G.plants) {
        const pd = PLANT_DEFS[p.type];
        if (!pd || pd.kind !== 'heat') continue;
        const dx = s.x - colX(p.c), dy = s.y - laneY(p.r);
        const r = pd.heatRadius || 120;
        if (dx * dx + dy * dy > r * r) continue;
        s.hot = true;
        s.dmg = Math.round(s.dmg * (pd.heatMul || 1.6));
        s.burn = true;
        s.kind = 'fire';
        addFx(s.x, s.y, '#ff9a5e', 4, .45);
        break;
      }
    }

    if (s.wave) {
      s.x += s.speed * dt;
      for (const z of G.zombies) {
        if (z.dead || z.lane !== s.lane || s.hit.has(z.uid || z)) continue;
        if (z.x > s.x - 10 && z.x < s.x + 30) {
          s.hit.add(z.uid || z);
          damageZombie(z, s.dmg, s);
          if (s.chain) chainLightning(z, s.dmg * .7, s.chain, s);
        }
      }
      if (s.x > W + 30) s.life = 0;
      continue;
    }

    if (s.lob) {
      s.t += dt / s.dur;
      s.x = s.x0 + (s.tx - s.x0) * Math.min(1, s.t);
      s.y = s.y0 - Math.sin(Math.PI * Math.min(1, s.t)) * 74;
      if (s.t >= 1) {
        addFx(s.x, laneY(s.lane) - 6, s.kind === 'ice' ? '#9fe3ff' : s.kind === 'fire' ? '#ff9a5e' : '#cde3a0', 12, .9);
        for (const z of G.zombies) {
          if (z.dead) continue;
          if (Math.abs(z.x - s.x) < (s.splash || 40) && Math.abs(laneY(z.lane) - laneY(s.lane)) < 100) {
            damageZombie(z, s.dmg, { slow: s.slow, burn: s.burn, pierce: true });
            if (s.chain) chainLightning(z, s.dmg * .6, s.chain, { pierce: true });
          }
        }
        s.life = 0;
      }
      continue;
    }

    s.x += s.vx * dt;
    for (const z of G.zombies) {
      if (z.dead || z.lane !== s.lane) continue;
      if (Math.abs(z.x - s.x) > 24) continue;
      const key = z.uid || z;
      if (s.hit.has(key)) continue;
      s.hit.add(key);
      damageZombie(z, s.dmg, { slow: s.slow, burn: s.burn, poison: s.poison, stun: s.stun, pierce: s.pierce, strip: s.strip });
      addFx(s.x, s.y, s.kind === 'ice' ? '#8fd8ff' : s.kind === 'fire' ? '#ff9a5e' : s.kind === 'poison' ? '#9be36a' : s.kind === 'bolt' ? '#c9a6ff' : '#d8b07a', 4, .5);
      if (s.splash) {
        for (const o of G.zombies) {
          if (o !== z && !o.dead && o.lane === s.lane && Math.abs(o.x - z.x) < s.splash) {
            damageZombie(o, Math.round(s.dmg * .55), { burn: s.burn, poison: s.poison });
          }
        }
      }
      if (s.chain) chainLightning(z, s.dmg * .7, s.chain, { slow: s.slow, burn: s.burn, stun: s.stun, strip: s.strip });
      if (!s.pierce) { s.life = 0; break; }
    }
    if (s.x > W + 30) s.life = 0;
  }
  G.shots = G.shots.filter(s => s.life > 0);
}

/* ================= 僵尸行为 ================= */
let biteSfxT = 0;

/* 桃树（大蒜）：被咬一口就换到相邻车道 */
function garlicSwitch(z) {
  const opts = [z.lane - 1, z.lane + 1].filter(l => l >= 0 && l < B.rows);
  if (!opts.length) return;
  z.lane = opts[Math.floor(Math.random() * opts.length)];
  z.x = Math.max(B.x + 6, z.x - 10);
  z.atkT = 1.3;
  addFx(z.x, laneY(z.lane) - 20, '#ff9ab8', 16, .9);
  addText(z.x, laneY(z.lane) - 38, '换道！', '#ffb3c8', 12);
  if (window.SFX) SFX.play('whoosh', .35);
}

/* BOSS 技能：地裂 / 召唤纸人 / 怒吼 */
function bossSpecial(z) {
  if (z.bossSkill === 'quake') {
    G.shake = 1.1;
    G.flash = .3;
    if (window.SFX) SFX.play('boom2', .55);
    for (const p of G.plants) {
      if (Math.abs(p.r - z.lane) > 1) continue;
      if (colX(p.c) < z.x - 160 || colX(p.c) > z.x + 90) continue;
      p.hp -= 180;
      addFx(colX(p.c), laneY(p.r) - 16, '#ffb35c', 7, .7);
    }
    addFx(z.x, laneY(z.lane), '#ff9f43', 26, 1.1);
    addText(z.x, laneY(z.lane) - 54, '地裂！', '#ffb35c', 14);
  } else if (z.bossSkill === 'summon') {
    for (let i = 0; i < 2; i++) {
      spawnZombie('spawn');
      const m = G.zombies[G.zombies.length - 1];
      m.lane = (z.lane + i) % B.rows;
      m.x = z.x + rand(24, 70);
      m.hp *= 2.4;
      m.maxHp = m.hp;
      addFx(m.x, laneY(m.lane) - 14, '#d8c8a0', 10, .8);
    }
    addText(z.x, laneY(z.lane) - 54, '召唤纸人！', '#ffe08a', 13);
    if (window.SFX) SFX.play('zombie', .45);
  } else {
    for (const o of G.zombies) o.bossBuffT = 4;
    G.shake = .6;
    addFx(z.x, laneY(z.lane) - 20, '#ff5c6e', 18, 1);
    addText(z.x, laneY(z.lane) - 54, '尸王怒吼！', '#ff8b9a', 13);
    if (window.SFX) SFX.play('boss', .5);
  }
}

function updateZombies(dt) {
  for (const z of G.zombies) {
    if (z.dead) continue;
    const d = ZOMBIE_DEFS[z.type];

    /* BOSS 登场硬直；登场结束后周期性释放技能 */
    if (z.spawnT > 0) {
      z.spawnT = Math.max(0, z.spawnT - dt);
      z.eating = false;
      continue;
    }
    if (z.type === 'boss') {
      z.skillT -= dt;
      if (z.skillT <= 0) { z.skillT = 6.5; bossSpecial(z); }
    }
    if (z.bossBuffT > 0) z.bossBuffT -= dt;

    if (z.burnT > 0) {
      z.burnT -= dt;
      z.hp -= z.burnDps * dt;
      if (Math.random() < .25) addFx(z.x, laneY(z.lane) - 25, '#ff8b4d', 1, .3);
      if (z.hp <= 0) { killZombie(z); continue; }
    }
    if (z.poisonT > 0) {
      z.poisonT -= dt;
      z.hp -= z.poisonDps * dt;
      if (Math.random() < .18) addFx(z.x, laneY(z.lane) - 30, '#9be36a', 1, .25);
      if (z.hp <= 0) { killZombie(z); continue; }
    }

    if (z.elite && z.skill === 'regen' && z.hp < z.maxHp) {
      z.hp = Math.min(z.maxHp, z.hp + 7 * dt);
    }

    if (z.hurtT > 0) z.hurtT -= dt;
    if (z.slowT > 0) {
      z.slowT -= dt;
      if (z.slowT <= 0) z.slowMul = 1;
    }
    if (z.jumpT > 0) z.jumpT -= dt;
    if (z.stunT > 0) { z.stunT -= dt; z.eating = false; continue; }

    if (z.x < 10) { endGame(false); return; }

    if (d.heal) {
      z.healT = (z.healT || 0) - dt;
      if (z.healT <= 0) {
        z.healT = 1.6;
        for (const o of G.zombies) {
          if (o === z || o.dead || o.hp >= o.maxHp) continue;
          if (Math.abs(o.x - z.x) < 130 && Math.abs(laneY(o.lane) - laneY(z.lane)) < 130) {
            o.hp = Math.min(o.maxHp, o.hp + d.heal);
            addFx(o.x, laneY(o.lane) - 20, '#9ce35d', 2, .4);
          }
        }
      }
    }

    let speed = z.speed;
    if (z.slowT > 0) speed *= (z.slowMul || .52);
    if (z.elite && z.skill === 'rage' && z.hp < z.maxHp * .5) speed *= 1.45;
    if (z.bossBuffT > 0) speed *= 1.3;

    const px = z.x;

    /* 捕蝇草：靠近就吞掉一只，然后自己消失（一次性） */
    const trap = G.plants.find(p => {
      const pd = PLANT_DEFS[p.type];
      return pd && pd.kind === 'chomp' && p.r === z.lane &&
        px <= colX(p.c) + 36 && px >= colX(p.c) - 6;
    });
    if (trap) {
      G.plants = G.plants.filter(p => p !== trap);
      addFx(colX(trap.c), laneY(trap.r) - 6, '#9be36a', 20, 1);
      addText(colX(trap.c), laneY(trap.r) - 40, '一口吞！', '#b8ff8a', 12);
      if (window.SFX) SFX.play('bite', .5);
      damageZombie(z, z.type === 'boss' ? 1500 : 99999);
      continue;
    }

    let block = G.plants.find(p => {
      const pd = PLANT_DEFS[p.type];
      if (!pd || pd.solid === false) return false;
      return p.r === z.lane && px <= colX(p.c) + 38 && px >= colX(p.c) - 8;
    });

    if (block) {
      if (d.jump && z.jumpT <= 0) {
        z.jumpT = 6;
        z.x -= 76;
        addFx(z.x, laneY(z.lane) - 10, '#7fd8ff', 6, .8);
        addText(z.x, laneY(z.lane) - 34, '跳！', '#8fd8ff', 10);
      } else {
        z.atkT -= dt;
        if (z.atkT <= 0) {
          z.atkT = .7;
          const hitC = block.c, hitR = block.r;
          const hitX = colX(hitC);
          const bd = PLANT_DEFS[block.type];
          block.hp -= z.dmg;
          /* 桃木：咬它的僵尸立刻中毒 */
          if (bd && bd.poisonTouch) {
            z.poisonT = Math.max(z.poisonT, bd.poisonTouch.time || 3);
            z.poisonDps = Math.max(z.poisonDps, bd.poisonTouch.dps || 8);
            addFx(z.x - 8, laneY(z.lane) - 20, '#9be36a', 3, .5);
          }
          if (window.SFX) {
            const now = performance.now();
            if (now - biteSfxT > 220) { biteSfxT = now; SFX.play('bite', .1); }
          }
          addFx(hitX + 12, laneY(hitR) - 10, '#ff7a45', 3, .5);

          /* 桃树：咬一口就换道，桃树本身不掉 */
          if (bd && bd.kind === 'garlic') {
            if (block.hp <= 0) {
              plantDeath(block);
              addFx(hitX, laneY(hitR), '#7ec850', 12, .8);
              G.plants = G.plants.filter(p => p !== block);
            }
            garlicSwitch(z);
            block = null;
          } else if (block.hp <= 0) {
            plantDeath(block);
            addFx(hitX, laneY(hitR), '#7ec850', 12, .8);
            G.plants = G.plants.filter(p => p !== block);
            block = null;
          }

          /* 精英特性：震击横扫相邻植物 / 吸血回复自身 */
          if (z.elite && z.skill === 'slam') {
            for (const p of G.plants) {
              if (p === block) continue;
              if (Math.abs(p.r - hitR) > 1 || Math.abs(colX(p.c) - hitX) > 110) continue;
              p.hp -= z.dmg * .55;
              addFx(colX(p.c), laneY(p.r) - 18, '#ff8b4d', 4, .5);
            }
            G.shake = Math.max(G.shake, .35);
          } else if (z.elite && z.skill === 'drain') {
            z.hp = Math.min(z.maxHp, z.hp + z.dmg * .4);
            addFx(z.x, laneY(z.lane) - 24, '#9be36a', 4, .5);
          }

          /* BOSS 啃咬会波及身边植物 */
          if (z.type === 'boss') {
            for (const p of G.plants) {
              if (p === block || Math.abs(p.r - hitR) > 1) continue;
              if (Math.abs(colX(p.c) - hitX) > 150) continue;
              p.hp -= z.dmg * .5;
              addFx(colX(p.c), laneY(p.r) - 18, '#ffb35c', 5, .5);
            }
            G.shake = Math.max(G.shake, .4);
          }
        }
      }
    } else {
      z.x -= speed * dt;
    }

    z.eating = !!block;
    z.phase += dt * (z.eating ? 2 : 1) * (z.slowT > 0 ? .55 : 1);

    const mower = G.mowers[z.lane];
    if (z.x < B.x - 4 && mower && !mower.used) {
      mower.used = true;
      mower.run = true;
      addText(mower.x, laneY(z.lane) - 30, '碾压！', '#ffd166', 12);
    }
  }
  G.zombies = G.zombies.filter(z => z.hp > 0 && !z.dead);
}

function updateMowers(dt) {
  for (const m of G.mowers) {
    if (!m.run) continue;
    m.x += 620 * dt;
    for (const z of G.zombies) {
      if (z.dead || z.lane !== m.lane) continue;
      if (Math.abs(z.x - m.x) < 46) damageZombie(z, 9999);
    }
    if (m.x > W + 60) m.run = false;
  }
  for (const z of G.zombies) {
    if (z.dead) continue;
    if (z.x < 6) { endGame(false); return; }
  }
}

function updateSuns(dt) {
  for (const s of G.suns) {
    if (s.y < s.ty) s.y = Math.min(s.ty, s.y + 78 * dt);
    else s.life -= dt;
    s.bob += dt * 3;
  }
  G.suns = G.suns.filter(s => s.life > 0);
}

function updateFx(dt) {
  for (const f of G.fx) {
    f.x += f.vx * dt;
    f.y += f.vy * dt;
    f.vy += f.grav * dt;
    f.life -= dt;
  }
  G.fx = G.fx.filter(f => f.life > 0);
  for (const t of G.texts) {
    t.y += t.vy * dt;
    t.vy *= .96;
    t.life -= dt;
  }
  G.texts = G.texts.filter(t => t.life > 0);
  for (const l of G.lines) l.life -= dt;
  G.lines = G.lines.filter(l => l.life > 0);
  if (G.fx.length > 420) G.fx.splice(0, G.fx.length - 420);
  if (G.texts.length > 80) G.texts.splice(0, G.texts.length - 80);
  if (G.lines.length > 90) G.lines.splice(0, G.lines.length - 90);
  if (G.banner) {
    G.banner.t -= dt;
    if (G.banner.t <= 0) G.banner = null;
  }
  if (G.shake > 0) G.shake = Math.max(0, G.shake - dt * 2.2);
  if (G.flash > 0) G.flash = Math.max(0, G.flash - dt * 1.4);
}

function endGame(win) {
  if (G.mode !== 'playing') return;
  G.mode = win ? 'win' : 'lose';
  if (window.SFX) SFX.play(win ? 'win' : 'lose', .55);
  if (win) {
    const first = !progress.cleared[G.levelIdx];
    progress.cleared[G.levelIdx] = true;
    saveProgress();
    G.justUnlocked = first ? (G.level.intro || []) : [];
  }
  showEnd(win);
}

/* ================= 绘制：树的部件 ================= */
function starPath(g, R, r, n) {
  g.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const a = (i / (n * 2)) * 6.283 - Math.PI / 2;
    const rr = i % 2 ? r : R;
    if (i === 0) g.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
    else g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  g.closePath();
}

function drawOrn(g, k, t, can, dark) {
  if (k === 'acorn') {
    g.fillStyle = '#8a5a32';
    g.beginPath(); g.ellipse(0, -23, 4.6, 6.2, 0, 0, 6.283); g.fill();
    g.fillStyle = '#5c3b20';
    g.beginPath(); g.ellipse(0, -27, 5.2, 2.6, 0, 0, 6.283); g.fill();
  } else if (k === 'ice') {
    g.fillStyle = 'rgba(235,250,255,.9)';
    g.beginPath(); g.arc(-8, -12, 5, Math.PI, 0); g.fill();
    g.beginPath(); g.arc(8, -11, 4, Math.PI, 0); g.fill();
    g.strokeStyle = 'rgba(190,240,255,.9)';
    g.lineWidth = 1.2;
    const a = t * .7;
    for (let i = 0; i < 3; i++) {
      const ang = a + i * 2.1;
      g.beginPath();
      g.moveTo(Math.cos(ang) * 11, -16 + Math.sin(ang) * 4);
      g.lineTo(Math.cos(ang) * 16, -16 + Math.sin(ang) * 6);
      g.stroke();
    }
  } else if (k === 'fire') {
    for (let i = 0; i < 4; i++) {
      const fa = t * 2 + i * 1.7;
      const fx = Math.cos(fa) * 12, fy = -18 + Math.sin(fa * .8) * 7;
      const gg = g.createRadialGradient(fx, fy, 0, fx, fy, 4);
      gg.addColorStop(0, 'rgba(255,240,180,.95)');
      gg.addColorStop(1, 'rgba(255,110,50,0)');
      g.fillStyle = gg;
      g.beginPath(); g.arc(fx, fy, 4, 0, 6.283); g.fill();
    }
  } else if (k === 'bolt') {
    g.strokeStyle = 'rgba(220,200,255,.95)';
    g.lineWidth = 1.5;
    for (let i = 0; i < 2; i++) {
      const a = t * 3 + i * 3.14;
      g.beginPath();
      g.moveTo(Math.cos(a) * 12, -14 + Math.sin(a) * 8);
      g.lineTo(Math.cos(a + .4) * 16, -14 + Math.sin(a + .4) * 11);
      g.lineTo(Math.cos(a + .2) * 19, -14 + Math.sin(a + .2) * 13);
      g.stroke();
    }
  } else if (k === 'note') {
    g.strokeStyle = 'rgba(143,224,255,.85)';
    g.lineWidth = 1.4;
    for (let i = 0; i < 3; i++) {
      const rr = 8 + i * 4 + Math.sin(t * 3 + i) * 1.2;
      g.beginPath(); g.arc(0, -6, rr, -1.05, 1.05); g.stroke();
    }
  } else if (k === 'magnet') {
    g.strokeStyle = '#d0d8e4';
    g.lineWidth = 3.2;
    g.beginPath(); g.arc(0, -8, 6, Math.PI, 0); g.stroke();
    g.fillStyle = '#ff5f7e';
    g.fillRect(-7.6, -8, 3.2, 5);
    g.fillStyle = '#7fd8ff';
    g.fillRect(4.4, -8, 3.2, 5);
  } else if (k === 'bubble') {
    for (let i = 0; i < 3; i++) {
      const ph = (t * .5 + i * .33) % 1;
      g.fillStyle = 'rgba(155,227,106,' + (0.6 * (1 - ph)).toFixed(2) + ')';
      g.beginPath();
      g.arc(Math.sin(i * 2 + t * 2) * 8, -8 - ph * 18, 2 + ph * 1.6, 0, 6.283);
      g.fill();
    }
  } else if (k === 'spike') {
    g.fillStyle = dark;
    for (let i = -2; i <= 2; i++) {
      g.beginPath();
      g.moveTo(i * 7 - 2.4, -2);
      g.lineTo(i * 7, -13);
      g.lineTo(i * 7 + 2.4, -2);
      g.closePath(); g.fill();
    }
  } else if (k === 'sun') {
    g.save();
    g.rotate(t * .6);
    g.strokeStyle = 'rgba(255,220,120,.6)';
    g.lineWidth = 2;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * 6.283;
      g.beginPath();
      g.moveTo(Math.cos(a) * 20, Math.sin(a) * 20 - 6);
      g.lineTo(Math.cos(a) * 26, Math.sin(a) * 26 - 6);
      g.stroke();
    }
    g.restore();
  } else if (k === 'peach') {
    for (const [x, y] of [[-7, -6], [6, -7], [-2, 2], [7, 4]]) {
      g.fillStyle = '#ff9ab8';
      g.beginPath(); g.arc(x, y, 3, 0, 6.283); g.fill();
      g.fillStyle = 'rgba(255,255,255,.4)';
      g.fillRect(x - 1, y - 1, 1.5, 1.5);
    }
  } else if (k === 'mouth') {
    g.fillStyle = '#c8302c';
    g.beginPath(); g.ellipse(0, 2, 9, 4.5, 0, 0, 6.283); g.fill();
    g.fillStyle = '#8a1e24';
    g.beginPath(); g.ellipse(0, 2.6, 6.5, 2.8, 0, 0, 6.283); g.fill();
    g.fillStyle = '#f2ead8';
    for (let x = -8; x <= 8; x += 5) g.fillRect(x, -1.4, 2, 2.2);
  } else if (k === 'coin') {
    for (let i = 0; i < 3; i++) {
      const a = t * 1.2 + i * 2.1;
      const cx = Math.cos(a) * 13, cy = -10 + Math.sin(a) * 5;
      g.fillStyle = '#ffd75e';
      g.beginPath(); g.arc(cx, cy, 3.4, 0, 6.283); g.fill();
      g.fillStyle = '#b8892a';
      g.beginPath(); g.arc(cx, cy, 1.4, 0, 6.283); g.fill();
    }
  } else if (k === 'willow') {
    g.strokeStyle = 'rgba(120,200,120,.85)';
    g.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      const ox = -12 + i * 8;
      const sw = Math.sin(t * 1.6 + i) * 3;
      g.beginPath();
      g.moveTo(ox, -22);
      g.quadraticCurveTo(ox + sw, -10, ox + sw * .6, 0);
      g.stroke();
    }
  } else if (k === 'star') {
    g.fillStyle = 'rgba(255,240,170,.95)';
    for (let i = 0; i < 3; i++) {
      const a = t * 1.4 + i * 2.1;
      const sx = Math.cos(a) * 14, sy = -14 + Math.sin(a) * 7;
      starPath(g, 3.2, 1.3, 4);
      g.save(); g.translate(sx, sy); g.fill(); g.restore();
    }
  } else if (k === 'lantern') {
    const glow = .7 + .3 * Math.sin(t * 3);
    const gg = g.createRadialGradient(-12, -4, 1, -12, -4, 16);
    gg.addColorStop(0, 'rgba(255,220,130,' + .55 * glow + ')');
    gg.addColorStop(1, 'rgba(255,220,130,0)');
    g.fillStyle = gg;
    g.beginPath(); g.arc(-12, -4, 16, 0, 6.283); g.fill();
    g.fillStyle = '#ffd166';
    rrect(g, -17, -10, 10, 12, 3); g.fill();
    g.fillStyle = '#7a5a2a';
    g.fillRect(-17, -11, 10, 2.4);
    g.fillRect(-17, 1, 10, 2.4);
  } else if (k === 'sap') {
    g.fillStyle = 'rgba(232,196,106,.85)';
    for (let i = 0; i < 3; i++) {
      const ph = (t * .35 + i * .33) % 1;
      g.beginPath();
      g.ellipse(6 + i * 4, 2 + ph * 14, 2.4, 3.6, 0, 0, 6.283);
      g.fill();
    }
  } else if (k === 'wind') {
    g.strokeStyle = 'rgba(143,240,200,.75)';
    g.lineWidth = 1.4;
    for (let i = 0; i < 3; i++) {
      const a = t * 2 + i * 1.2;
      g.beginPath();
      g.arc(Math.cos(a) * 4, -8 + Math.sin(a) * 3, 12 + i * 3, -0.6, 1.2);
      g.stroke();
    }
  } else if (k === 'glow') {
    for (let i = 0; i < 5; i++) {
      const a = t * 1.1 + i * 1.26;
      g.fillStyle = 'rgba(200,170,255,' + (0.35 + .35 * Math.sin(t * 2 + i)).toFixed(2) + ')';
      g.beginPath();
      g.arc(Math.cos(a) * 12, -10 + Math.sin(a) * 6, 1.8, 0, 6.283);
      g.fill();
    }
  }
}

/* ================= 绘制：植物 ================= */
function drawPlant(g, type, x, y, s, t, p) {
  const d = PLANT_DEFS[type] || BASE.acorn;
  const pal = d.pal || PAL.plain;
  const trunk = pal[0], can = pal[1], dark = pal[2];
  const form = d.form || 'round';
  const orn = d.orn || [];
  const fused = p && p.fused && p.fused.length;
  const sway = Math.sin(t * 1.7 + x * .03) * .045;

  g.save();
  g.translate(x, y);
  g.scale(s, s);

  g.fillStyle = 'rgba(0,0,0,.28)';
  g.beginPath(); g.ellipse(0, 25, 21, 6.5, 0, 0, 6.283); g.fill();

  const ringColor = d.pierce ? 'rgba(126,240,160,.7)' : 'rgba(255,209,102,.55)';
  const drawFuseRing = () => {
    if (!fused) return;
    const lv = Math.min(4, (p && p.fuseLv) || 0);
    g.save();
    g.rotate(t * .6);
    g.strokeStyle = ringColor;
    g.lineWidth = 1.5 + lv * .4;
    g.setLineDash([4, 6]);
    g.beginPath(); g.arc(0, 2, 27 + lv * 2.2, 0, 6.283); g.stroke();
    g.restore();
    g.setLineDash([]);
  };

  const tex = TEX[type];
  if (tex) {
    drawFuseRing();
    g.imageSmoothingEnabled = false;
    g.drawImage(tex, -27, -32, 54, 54);
    g.restore();
    return;
  }

  /* 自由融合没有专属贴图：用两个材料的像素图拼在一起，保留原样又看得出是合成 */
  if (d.free && d.from) {
    const base = materialTex(d.from[0]);
    if (base) {
      drawFuseRing();
      g.imageSmoothingEnabled = false;
      g.drawImage(base, -27, -32, 54, 54);
      const badge = materialTex(d.from[1]);
      if (badge) {
        g.fillStyle = 'rgba(7,18,13,.9)';
        g.beginPath(); g.arc(17, -14, 13, 0, 6.283); g.fill();
        g.strokeStyle = ringColor;
        g.lineWidth = 1.5;
        g.stroke();
        g.drawImage(badge, 5, -26, 24, 24);
      }
      g.restore();
      return;
    }
  }

  drawFuseRing();

  if (form !== 'vine' && form !== 'stump' && form !== 'bomb' && form !== 'shroom') {
    g.fillStyle = trunk;
    rrect(g, -6, 3, 12, 22, 4); g.fill();
    g.fillStyle = 'rgba(255,255,255,.12)';
    rrect(g, -5, 5, 4, 17, 2); g.fill();
  }

  g.save();
  g.translate(0, -6);
  g.rotate(sway);

  if (form === 'bomb') {
    g.strokeStyle = '#4f8f4a';
    g.lineWidth = 2;
    g.beginPath(); g.moveTo(-7, -14); g.lineTo(-7, -4); g.moveTo(7, -14); g.lineTo(7, -4); g.stroke();
    for (const sx of [-7, 7]) {
      g.fillStyle = can;
      g.beginPath(); g.arc(sx, 1, 10, 0, 6.283); g.fill();
      g.fillStyle = 'rgba(255,255,255,.35)';
      g.beginPath(); g.arc(sx - 3, -3, 3, 0, 6.283); g.fill();
    }
    g.fillStyle = '#4f8f4a';
    g.beginPath(); g.ellipse(0, -16, 9, 4, -.3, 0, 6.283); g.fill();
  } else if (form === 'vine') {
    g.fillStyle = can;
    for (const [bx, br] of [[-12, 10], [0, 13], [12, 10]]) {
      g.beginPath(); g.arc(bx, 4, br, 0, 6.283); g.fill();
    }
    g.fillStyle = dark;
    for (let i = -2; i <= 2; i++) {
      g.beginPath();
      g.moveTo(i * 8 - 3, 6);
      g.lineTo(i * 8, -12);
      g.lineTo(i * 8 + 3, 6);
      g.closePath(); g.fill();
    }
  } else if (form === 'stump') {
    g.fillStyle = '#4a3a2a';
    rrect(g, -17, -8, 34, 34, 7); g.fill();
    g.fillStyle = '#6b5338';
    g.beginPath(); g.ellipse(0, -8, 17, 7, 0, 0, 6.283); g.fill();
    g.strokeStyle = 'rgba(40,26,14,.55)';
    g.lineWidth = 1;
    for (let i = 1; i <= 2; i++) {
      g.beginPath(); g.ellipse(0, -8, 6 * i, 2.6 * i, 0, 0, 6.283); g.stroke();
    }
    g.fillStyle = '#b9c4d2';
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * 6.283;
      g.beginPath();
      g.moveTo(Math.cos(a) * 16, -8 + Math.sin(a) * 6);
      g.lineTo(Math.cos(a) * 21, -8 + Math.sin(a) * 8);
      g.lineTo(Math.cos(a + .5) * 16, -8 + Math.sin(a + .5) * 6);
      g.closePath(); g.fill();
    }
  } else if (form === 'pillar') {
    g.fillStyle = dark;
    rrect(g, -17, -34, 34, 46, 15); g.fill();
    g.fillStyle = can;
    rrect(g, -14, -32, 28, 42, 13); g.fill();
    g.fillStyle = 'rgba(255,255,255,.16)';
    rrect(g, -8, -27, 8, 24, 4); g.fill();
  } else if (form === 'tallwall') {
    g.fillStyle = dark;
    g.beginPath(); g.ellipse(0, -20, 17, 26, 0, 0, 6.283); g.fill();
    g.beginPath(); g.ellipse(0, 4, 19, 16, 0, 0, 6.283); g.fill();
    g.fillStyle = can;
    g.beginPath(); g.ellipse(0, -21, 13, 22, 0, 0, 6.283); g.fill();
    g.beginPath(); g.ellipse(0, 3, 15, 13, 0, 0, 6.283); g.fill();
    g.fillStyle = 'rgba(255,255,255,.15)';
    g.beginPath(); g.ellipse(-4, -28, 5, 10, 0, 0, 6.283); g.fill();
  } else if (form === 'fir') {
    for (let i = 0; i < 3; i++) {
      const top = -30 + i * 8, half = 12 + i * 4;
      g.fillStyle = dark;
      g.beginPath(); g.moveTo(0, top); g.lineTo(-half, top + 15); g.lineTo(half, top + 15); g.closePath(); g.fill();
      g.fillStyle = can;
      g.beginPath(); g.moveTo(0, top + 2); g.lineTo(-half + 2, top + 13); g.lineTo(half - 2, top + 13); g.closePath(); g.fill();
    }
  } else if (form === 'bamboo') {
    g.strokeStyle = can;
    g.lineWidth = 5;
    g.lineCap = 'round';
    for (const bx of [-9, 0, 9]) {
      g.beginPath();
      g.moveTo(bx, 20);
      g.quadraticCurveTo(bx + 2, 0, bx + (bx > 0 ? 4 : -2), -22);
      g.stroke();
    }
    g.strokeStyle = dark;
    g.lineWidth = 1.4;
    for (const by of [-12, 0, 10]) {
      g.beginPath(); g.moveTo(-14, by); g.lineTo(15, by); g.stroke();
    }
    g.fillStyle = can;
    g.beginPath(); g.ellipse(-13, -20, 9, 3.6, -.6, 0, 6.283); g.fill();
    g.beginPath(); g.ellipse(12, -16, 9, 3.6, .6, 0, 6.283); g.fill();
  } else if (form === 'star') {
    g.fillStyle = dark;
    g.save(); g.translate(0, -8); starPath(g, 25, 12, 5); g.fill(); g.restore();
    g.fillStyle = can;
    g.save(); g.translate(0, -8); g.rotate(t * .4); starPath(g, 20, 9.5, 5); g.fill(); g.restore();
    g.fillStyle = 'rgba(255,255,255,.22)';
    g.beginPath(); g.arc(-4, -13, 4, 0, 6.283); g.fill();
  } else if (form === 'shroom') {
    g.fillStyle = '#d8cbb0';
    rrect(g, -5, -8, 10, 22, 4); g.fill();
    g.fillStyle = dark;
    g.beginPath(); g.ellipse(0, -10, 20, 13, 0, Math.PI, 0); g.fill();
    g.fillStyle = can;
    g.beginPath(); g.ellipse(0, -11, 17, 10.5, 0, Math.PI, 0); g.fill();
    g.fillStyle = 'rgba(255,255,255,.5)';
    g.beginPath(); g.arc(-7, -14, 2.4, 0, 6.283); g.fill();
    g.beginPath(); g.arc(6, -13, 1.8, 0, 6.283); g.fill();
  } else if (form === 'pod') {
    g.fillStyle = dark;
    g.beginPath(); g.arc(0, -8, 25, 0, 6.283); g.fill();
    g.fillStyle = can;
    g.beginPath(); g.arc(0, -10, 21, 0, 6.283); g.fill();
    g.fillStyle = 'rgba(255,255,255,.15)';
    g.beginPath(); g.arc(-6, -17, 8, 0, 6.283); g.fill();
    g.strokeStyle = dark;
    g.lineWidth = 1.6;
    g.beginPath(); g.moveTo(-10, -4); g.quadraticCurveTo(0, 2, 11, -5); g.stroke();
  } else {
    const big = form === 'round' && (type === 'wall' || type === 'sun');
    const R = big ? 20 : 13;
    g.fillStyle = dark;
    g.beginPath(); g.arc(-10, 2, R, 0, 6.283); g.fill();
    g.beginPath(); g.arc(10, 2, R, 0, 6.283); g.fill();
    g.beginPath(); g.arc(0, -8, R + 2, 0, 6.283); g.fill();
    g.fillStyle = can;
    g.beginPath(); g.arc(-9, 0, R - 3, 0, 6.283); g.fill();
    g.beginPath(); g.arc(9, 0, R - 3, 0, 6.283); g.fill();
    g.beginPath(); g.arc(0, -9, R - 1, 0, 6.283); g.fill();
    g.fillStyle = 'rgba(255,255,255,.18)';
    g.beginPath(); g.arc(-5, -13, 6, 0, 6.283); g.fill();
  }

  orn.forEach(k => drawOrn(g, k, t, can, dark));

  if (form !== 'vine' && form !== 'stump' && form !== 'bomb') {
    const ex = form === 'pillar' || form === 'tallwall' ? 5.5 : 6.5;
    const ey = form === 'tallwall' ? -12 : form === 'shroom' ? -3 : -6;
    for (const sx of [-ex, ex]) {
      g.fillStyle = '#f4fff0';
      g.beginPath(); g.ellipse(sx, ey, 3.2, 3.8, 0, 0, 6.283); g.fill();
      g.fillStyle = '#16210f';
      g.beginPath(); g.arc(sx + 1, ey + .6, 1.6, 0, 6.283); g.fill();
    }
  }

  g.restore();
  g.restore();
}

function drawPlants(t) {
  for (const p of G.plants) {
    const x = colX(p.c), y = laneY(p.r) + 8;
    const d = PLANT_DEFS[p.type];
    const fs = 1.15 + Math.min(.22, (p.fuseLv || 0) * .055);
    if (p.fuseLv) {
      const aura = ctx.createRadialGradient(x, y - 8, 4, x, y - 8, 44 + p.fuseLv * 4);
      const c = d && d.pierce ? '126,240,160' : '255,209,102';
      aura.addColorStop(0, 'rgba(' + c + ',' + (.22 + .05 * Math.sin(t * 2.4)) + ')');
      aura.addColorStop(1, 'rgba(' + c + ',0)');
      ctx.fillStyle = aura;
      ctx.beginPath(); ctx.arc(x, y - 8, 44 + p.fuseLv * 4, 0, 6.283); ctx.fill();
    }
    if (d && d.kind === 'heat') {
      const cx = colX(p.c), cy = laneY(p.r), rr = d.heatRadius || 120;
      const gg = ctx.createRadialGradient(cx, cy, 8, cx, cy, rr);
      gg.addColorStop(0, 'rgba(255,150,70,' + (.16 + .05 * Math.sin(t * 2.2)) + ')');
      gg.addColorStop(.7, 'rgba(255,150,70,.07)');
      gg.addColorStop(1, 'rgba(255,150,70,0)');
      ctx.fillStyle = gg;
      ctx.beginPath(); ctx.arc(cx, cy, rr, 0, 6.283); ctx.fill();
    }
    if (d && d.kind === 'mine' && p.armT > 0) {
      ctx.save();
      ctx.globalAlpha = .45;
      drawPlant(ctx, p.type, x, y, fs, t, p);
      ctx.restore();
    } else {
      drawPlant(ctx, p.type, x, y, fs, t, p);
    }
    if (p.hp < p.maxHp) {
      const w = 46, h = 4;
      const bx = x - w / 2, by = laneY(p.r) - 42;
      ctx.fillStyle = 'rgba(0,0,0,.55)';
      ctx.fillRect(bx, by, w, h);
      ctx.fillStyle = '#7ec850';
      ctx.fillRect(bx, by, w * (p.hp / p.maxHp), h);
    }
  }
}

/* ================= 绘制：背景 ================= */
function drawSky(t) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#08131d');
  g.addColorStop(.45, '#0b1a18');
  g.addColorStop(1, '#09140f');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  for (const s of G.stars) {
    const a = .35 + .45 * (0.5 + 0.5 * Math.sin(t * 1.4 + s.p));
    ctx.fillStyle = 'rgba(200,230,255,' + a.toFixed(2) + ')';
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, 6.283);
    ctx.fill();
  }

  const mx = 828, my = 66;
  const mg = ctx.createRadialGradient(mx, my, 4, mx, my, 70);
  mg.addColorStop(0, 'rgba(220,240,255,.22)');
  mg.addColorStop(1, 'rgba(220,240,255,0)');
  ctx.fillStyle = mg;
  ctx.beginPath(); ctx.arc(mx, my, 70, 0, 6.283); ctx.fill();
  ctx.fillStyle = '#dfeaf2';
  ctx.beginPath(); ctx.arc(mx, my, 30, 0, 6.283); ctx.fill();
  ctx.fillStyle = 'rgba(150,175,190,.45)';
  ctx.beginPath(); ctx.arc(mx - 9, my - 6, 6, 0, 6.283); ctx.fill();
  ctx.beginPath(); ctx.arc(mx + 8, my + 7, 4, 0, 6.283); ctx.fill();

  ctx.fillStyle = '#0a1a15';
  ctx.beginPath();
  ctx.moveTo(0, 140);
  for (let x = 0; x <= W; x += 40) {
    const h = 20 + 18 * Math.sin(x * .017) + 10 * Math.sin(x * .043 + 1.7);
    ctx.lineTo(x, 140 - h);
  }
  ctx.lineTo(W, 140);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#081410';
  const pines = [[30, 96], [70, 78], [140, 88], [210, 70], [300, 84], [380, 72], [470, 86], [560, 74], [650, 88], [740, 76], [850, 90], [930, 74]];
  for (const [x, h] of pines) {
    ctx.beginPath();
    ctx.moveTo(x, 140);
    ctx.lineTo(x - 20, 140);
    ctx.lineTo(x, 140 - h);
    ctx.lineTo(x + 20, 140);
    ctx.closePath();
    ctx.fill();
  }

  for (const f of G.flies) {
    const fx = f.x + Math.sin(t * f.sp + f.p) * 18;
    const fy = f.y + Math.cos(t * f.sp * .8 + f.p) * 10;
    const a = .3 + .3 * Math.sin(t * 2 + f.p);
    ctx.fillStyle = 'rgba(190,255,150,' + a.toFixed(2) + ')';
    ctx.beginPath(); ctx.arc(fx, fy, 1.6, 0, 6.283); ctx.fill();
  }
}

function drawGround(t) {
  ctx.fillStyle = '#241c12';
  ctx.fillRect(0, B.y - 10, B.x - 8, B.ch * B.rows + 20);
  ctx.fillStyle = '#2f2417';
  for (let r = 0; r < B.rows; r++) {
    ctx.fillRect(0, laneY(r) - 24, B.x - 8, 48);
  }
  ctx.fillStyle = '#3a2c1b';
  ctx.fillRect(B.x - 12, B.y - 10, 6, B.ch * B.rows + 20);

  for (let r = 0; r < B.rows; r++) {
    for (let c = 0; c < B.cols; c++) {
      const x = B.x + c * B.cw;
      const y = B.y + r * B.ch;
      ctx.fillStyle = (r + c) % 2 === 0 ? '#1c3b2a' : '#1f4230';
      ctx.fillRect(x, y, B.cw, B.ch);
      ctx.strokeStyle = 'rgba(10,25,16,.35)';
      ctx.lineWidth = 1;
      ctx.strokeRect(x + .5, y + .5, B.cw - 1, B.ch - 1);
    }
  }

  ctx.strokeStyle = 'rgba(120,190,120,.25)';
  ctx.lineWidth = 1.4;
  for (const tf of G.tufts) {
    ctx.beginPath();
    ctx.moveTo(tf.x, tf.y);
    ctx.lineTo(tf.x + tf.lean, tf.y - tf.h);
    ctx.stroke();
  }

  for (const f of G.flowers) {
    const a = .35 + .2 * Math.sin(t * 1.5 + f.p);
    ctx.fillStyle = f.c;
    ctx.globalAlpha = a;
    for (let i = 0; i < 3; i++) {
      const ang = (i / 3) * 6.283;
      ctx.beginPath();
      ctx.arc(f.x + Math.cos(ang) * 2.2, f.y + Math.sin(ang) * 2.2, 1.8, 0, 6.283);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  ctx.fillStyle = '#1a2a1f';
  ctx.fillRect(8, B.y - 10, 10, B.ch * B.rows + 20);
  ctx.fillStyle = '#25402e';
  for (let i = 0; i < 12; i++) {
    ctx.fillRect(6, B.y - 4 + i * 40, 14, 6);
  }
}

function drawMowers(t) {
  for (const m of G.mowers) {
    if (m.used && !m.run) continue;
    const y = laneY(m.lane) + 14;
    ctx.save();
    ctx.translate(m.x, y);
    ctx.fillStyle = 'rgba(0,0,0,.3)';
    ctx.beginPath(); ctx.ellipse(0, 9, 19, 5.5, 0, 0, 6.283); ctx.fill();

    ctx.fillStyle = '#2f3d33';
    rrect(ctx, -16, 2, 32, 11, 4); ctx.fill();
    ctx.fillStyle = '#435a49';
    rrect(ctx, -16, 2, 32, 3.4, 1.6); ctx.fill();

    ctx.save();
    ctx.translate(0, -5);
    ctx.rotate(t * 9);
    ctx.fillStyle = '#8d99a6';
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * 6.283;
      const b = ((i + .5) / 8) * 6.283;
      ctx.lineTo(Math.cos(a) * 8, Math.sin(a) * 8);
      ctx.lineTo(Math.cos(b) * 15, Math.sin(b) * 15);
    }
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#c7d2de';
    ctx.beginPath(); ctx.arc(0, 0, 8.4, 0, 6.283); ctx.fill();
    ctx.fillStyle = '#5a6674';
    ctx.beginPath(); ctx.arc(0, 0, 6.4, 0, 6.283); ctx.fill();
    ctx.fillStyle = '#c9a227';
    ctx.beginPath(); ctx.arc(0, 0, 3.2, 0, 6.283); ctx.fill();
    ctx.fillStyle = '#3a2f0d';
    ctx.beginPath(); ctx.arc(0, 0, 1.3, 0, 6.283); ctx.fill();
    ctx.restore();
    ctx.restore();
  }
}

/* ================= 绘制：僵尸 ================= */
function drawZombie(z, t) {
  const d = ZOMBIE_DEFS[z.type];
  const s = (d.scale || 1) * 1.12;
  const x = z.x;
  const y = laneY(z.lane) + 12;
  const walk = z.eating ? Math.sin(t * 10 + z.seed) * .3 : Math.sin(t * 6 + z.seed);
  const hopH = z.type === 'boss' ? 4 : (d.jump ? 15 : 11);
  const bob = z.eating ? 0 : Math.abs(Math.sin(t * 6 + z.seed)) * hopH;

  ctx.save();
  ctx.translate(x, y - bob);

  /* BOSS 登场：从地面放大浮现 */
  if (z.spawnT > 0) {
    const k = clamp(1 - z.spawnT / 1.8, 0, 1);
    ctx.globalAlpha = .3 + .7 * k;
    ctx.translate(0, (1 - k) * 22);
    const gs = .45 + .55 * k;
    ctx.scale(gs, gs);
  }

  ctx.fillStyle = 'rgba(0,0,0,.3)';
  ctx.beginPath(); ctx.ellipse(0, 12 + bob, 16 * s, 5 * s, 0, 0, 6.283); ctx.fill();

  if (z.elite) {
    const aura = ctx.createRadialGradient(0, 0, 4, 0, 0, 34);
    aura.addColorStop(0, 'rgba(255,80,120,.22)');
    aura.addColorStop(1, 'rgba(255,80,120,0)');
    ctx.fillStyle = aura;
    ctx.beginPath(); ctx.arc(0, 0, 34, 0, 6.283); ctx.fill();
    ctx.strokeStyle = 'rgba(255,120,150,.55)';
    ctx.lineWidth = 1.4;
    ctx.setLineDash([3, 5]);
    ctx.beginPath(); ctx.arc(0, 0, 26 * s, 0, 6.283); ctx.stroke();
    ctx.setLineDash([]);
  }

  if (z.slowT > 0) {
    ctx.fillStyle = 'rgba(130,215,255,.10)';
    ctx.beginPath(); ctx.arc(0, -8, 20 * s, 0, 6.283); ctx.fill();
  }

  ctx.scale(s, s);

  /* 中国僵尸跳着走：起跳拉长、落地压扁 */
  const stretch = 1 + (bob / hopH) * .1;
  ctx.scale(1 / stretch, stretch);

  const ztex = ZTEX[z.type];
  if (ztex) {
    /* 精灵表：4 帧走路循环，啃树时加快 */
    const frame = Math.floor(t * (z.eating ? 9 : 5.5) + z.seed * 7) % 4;
    const fw = ztex.width / 4;
    ctx.save();
    if (z.hurtT > 0) ctx.filter = 'brightness(1.9) saturate(.75)';
    ctx.imageSmoothingEnabled = false;
    ctx.rotate(walk * .09);
    ctx.drawImage(ztex, frame * fw, 0, fw, ztex.height, -28, -44, 56, 56);
    ctx.restore();
    if (z.type === 'boss') {
      ctx.fillStyle = 'rgba(255,60,90,.22)';
      ctx.beginPath(); ctx.arc(0, -6, 30, 0, 6.283); ctx.fill();
    }
  } else {

  ctx.strokeStyle = '#2c3238';
  ctx.lineWidth = 4.5;
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 4, 2);
    ctx.lineTo(side * 5 + walk * side * 3, 12);
    ctx.stroke();
  }

  ctx.fillStyle = z.hurtT > 0 ? '#7d8f7a' : '#3b434a';
  rrect(ctx, -9, -16, 18, 20, 4);
  ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,.22)';
  ctx.fillRect(-9, 0, 18, 3);

  ctx.strokeStyle = '#9ecb8a';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-6, -10);
  ctx.lineTo(-15, -8 + walk * 2);
  ctx.moveTo(6, -10);
  ctx.lineTo(15, -8 - walk * 2);
  ctx.stroke();

  ctx.fillStyle = '#9ecb8a';
  ctx.beginPath(); ctx.arc(0, -24, 11, 0, 6.283); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.12)';
  ctx.beginPath(); ctx.arc(-3, -27, 4, 0, 6.283); ctx.fill();

  ctx.fillStyle = z.elite ? '#ff4d6d' : '#2a1f1a';
  for (const ex of [-4, 4]) {
    ctx.beginPath(); ctx.arc(ex, -25, 1.8, 0, 6.283); ctx.fill();
  }
  ctx.strokeStyle = '#3d2f28';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-3, -19);
  ctx.lineTo(3, -19 + (z.eating ? 1.6 : 0));
  ctx.stroke();

  if (z.type === 'cone' && z.armor) {
    ctx.fillStyle = '#d97a2b';
    ctx.beginPath();
    ctx.moveTo(-10, -33);
    ctx.lineTo(10, -33);
    ctx.lineTo(0, -50);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.22)';
    ctx.fillRect(-6, -37, 12, 2);
  } else if (z.type === 'tank' && z.armor) {
    ctx.fillStyle = '#9aa7b8';
    rrect(ctx, -11, -40, 22, 11, 2); ctx.fill();
    ctx.fillStyle = '#6f7d8c';
    ctx.fillRect(-11, -34, 22, 2.5);
    ctx.strokeStyle = '#5c6875';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(-11, -40, 22, 11);
  } else if (z.type === 'runner') {
    ctx.fillStyle = '#c0392b';
    ctx.fillRect(-11, -31, 22, 3.6);
    ctx.strokeStyle = 'rgba(255,255,255,.28)';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(14 + i * 4, -20 + i * 4);
      ctx.lineTo(24 + i * 4, -20 + i * 4);
      ctx.stroke();
    }
  } else if (z.type === 'jumper') {
    ctx.strokeStyle = '#d8b24a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      ctx.lineTo(i % 2 === 0 ? -6 : 6, 14 + i * 2.4);
    }
    ctx.stroke();
  } else if (z.type === 'healer') {
    ctx.fillStyle = '#e8eef2';
    ctx.beginPath();
    ctx.arc(0, -30, 13, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#ff5f7e';
    ctx.fillRect(-1.6, -30, 3.2, 9);
    ctx.fillRect(-4.6, -26.6, 9.2, 3.2);
  } else if (z.type === 'splitter') {
    ctx.fillStyle = '#7a5a8f';
    ctx.beginPath(); ctx.arc(-5, -33, 7, 0, 6.283); ctx.fill();
    ctx.beginPath(); ctx.arc(6, -32, 6, 0, 6.283); ctx.fill();
  } else if (z.type === 'boss') {
    ctx.strokeStyle = '#ffb81c';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-11, -33);
    ctx.lineTo(-7, -41);
    ctx.lineTo(0, -34);
    ctx.lineTo(7, -41);
    ctx.lineTo(11, -33);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,60,90,.22)';
    ctx.beginPath(); ctx.arc(0, -6, 30, 0, 6.283); ctx.fill();
  }
  }

  if (z.elite) {
    const mark = z.skill === 'shield' ? '盾' : z.skill === 'rage' ? '怒' : '生';
    ctx.fillStyle = z.skill === 'shield' ? '#7fd8ff' : z.skill === 'rage' ? '#ff7a45' : '#9ce35d';
    ctx.font = 'bold 9px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(mark, 0, -46);
  }

  if (z.slowT > 0) {
    ctx.strokeStyle = 'rgba(170,235,255,.9)';
    ctx.lineWidth = 1.3;
    for (let i = 0; i < 3; i++) {
      const a = i * Math.PI / 3;
      ctx.beginPath();
      ctx.moveTo(-Math.cos(a) * 5, -40 - Math.sin(a) * 5);
      ctx.lineTo(Math.cos(a) * 5, -40 + Math.sin(a) * 5);
      ctx.stroke();
    }
  }

  if (z.stunT > 0) {
    ctx.fillStyle = 'rgba(255,243,107,.9)';
    for (let i = 0; i < 3; i++) {
      const a = t * 6 + i * 2.1;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * 9, -44 + Math.sin(a) * 3, 1.6, 0, 6.283);
      ctx.fill();
    }
  }

  ctx.restore();

  if (z.hp < z.maxHp) {
    const w = z.type === 'boss' ? 56 : 34;
    const bx = x - w / 2;
    const by = y - (z.type === 'boss' ? 88 : 66);
    ctx.fillStyle = 'rgba(0,0,0,.55)';
    ctx.fillRect(bx, by, w, 4);
    const ratio = clamp(z.hp / z.maxHp, 0, 1);
    ctx.fillStyle = ratio > .5 ? '#7ec850' : ratio > .25 ? '#ffd166' : '#ff5f7e';
    ctx.fillRect(bx, by, w * ratio, 4);
  }

  if (z.shield > 0) {
    ctx.strokeStyle = 'rgba(127,216,255,.75)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y - 26 * s, 18 * s, 0, 6.283);
    ctx.stroke();
  }

  if (z.burnT > 0) {
    for (let i = 0; i < 2; i++) {
      ctx.fillStyle = 'rgba(255,150,70,' + (0.35 + Math.random() * 0.3) + ')';
      ctx.beginPath();
      ctx.arc(x + rand(-8, 8), y - 30 + rand(-8, 6), rand(1.5, 3), 0, 6.283);
      ctx.fill();
    }
  }
  if (z.poisonT > 0) {
    ctx.fillStyle = 'rgba(155,227,106,.7)';
    for (let i = 0; i < 2; i++) {
      ctx.beginPath();
      ctx.arc(x + rand(-9, 9), y - 34 + rand(-6, 6), rand(1.4, 2.6), 0, 6.283);
      ctx.fill();
    }
  }
  if (z.armor === false && (z.type === 'cone' || z.type === 'tank')) {
    ctx.fillStyle = 'rgba(180,200,220,.5)';
    ctx.beginPath();
    ctx.arc(x, y - 44 * s, 2, 0, 6.283);
    ctx.fill();
  }
}

function drawZombies(t) {
  const sorted = G.zombies.slice().sort((a, b) => a.lane - b.lane);
  for (const z of sorted) drawZombie(z, t);
}

/* ================= 绘制：子弹 / 阳光 / 特效 ================= */
function drawShots(t) {
  for (const s of G.shots) {
    if (s.wave) {
      ctx.strokeStyle = s.color || '#8fe0ff';
      for (let i = 0; i < 3; i++) {
        ctx.globalAlpha = .45 - i * .12;
        ctx.lineWidth = 2.4 - i * .6;
        ctx.beginPath();
        ctx.arc(s.x - 14 * i, laneY(s.lane) - 12, 16 + i * 12, -1.15, 1.15);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      continue;
    }
    if (s.lob) {
      ctx.fillStyle = 'rgba(0,0,0,.22)';
      ctx.beginPath();
      ctx.ellipse(s.x, laneY(s.lane) + 8, 7, 2.6, 0, 0, 6.283);
      ctx.fill();
      ctx.fillStyle = s.kind === 'ice' ? '#bfeeff' : s.kind === 'fire' ? '#ffb070' : '#cde3a0';
      ctx.beginPath();
      ctx.ellipse(s.x, s.y, 8, 6, s.t * 6, 0, 6.283);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.4)';
      ctx.beginPath(); ctx.arc(s.x - 2, s.y - 2, 2.2, 0, 6.283); ctx.fill();
      continue;
    }
    if (s.kind === 'ice') {
      ctx.fillStyle = '#bfeeff';
      ctx.beginPath();
      ctx.moveTo(s.x, s.y - 7);
      ctx.lineTo(s.x + 6, s.y);
      ctx.lineTo(s.x, s.y + 7);
      ctx.lineTo(s.x - 6, s.y);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(127,216,255,.35)';
      ctx.fillRect(s.x - 14, s.y - 2, 12, 4);
    } else if (s.kind === 'fire') {
      const g = ctx.createRadialGradient(s.x, s.y, 1, s.x, s.y, 11);
      g.addColorStop(0, '#fff0b8');
      g.addColorStop(.5, '#ff9a4d');
      g.addColorStop(1, 'rgba(255,90,40,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(s.x, s.y, 11, 0, 6.283); ctx.fill();
      ctx.fillStyle = 'rgba(255,140,60,.35)';
      ctx.fillRect(s.x - 16, s.y - 2, 13, 4);
    } else if (s.kind === 'bolt') {
      ctx.fillStyle = '#e8dcff';
      ctx.beginPath(); ctx.arc(s.x, s.y, 4.6, 0, 6.283); ctx.fill();
      ctx.strokeStyle = 'rgba(200,170,255,.8)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(s.x - 14, s.y - 4);
      ctx.lineTo(s.x - 8, s.y + 2);
      ctx.lineTo(s.x - 3, s.y - 3);
      ctx.stroke();
    } else if (s.kind === 'poison') {
      const g = ctx.createRadialGradient(s.x, s.y, 1, s.x, s.y, 10);
      g.addColorStop(0, '#d8ffc0');
      g.addColorStop(.6, '#9be36a');
      g.addColorStop(1, 'rgba(110,190,70,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(s.x, s.y, 9, 0, 6.283); ctx.fill();
    } else if (s.kind === 'star') {
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(t * 6);
      ctx.fillStyle = '#ffe08a';
      starPath(ctx, 7, 3, 4);
      ctx.fill();
      ctx.restore();
    } else {
      ctx.fillStyle = '#b98550';
      ctx.beginPath(); ctx.ellipse(s.x, s.y, 7, 5, 0, 0, 6.283); ctx.fill();
      ctx.fillStyle = '#6d4a28';
      ctx.beginPath(); ctx.ellipse(s.x - 1, s.y - 4, 5, 2.4, 0, 0, 6.283); ctx.fill();
    }
  }
}

function drawLines() {
  for (const l of G.lines) {
    const a = clamp(l.life / l.max, 0, 1);
    ctx.globalAlpha = a;
    ctx.strokeStyle = l.magnet ? '#c9a6ff' : '#e8dcff';
    ctx.lineWidth = l.magnet ? 2 : 2.2;
    ctx.beginPath();
    ctx.moveTo(l.ax, l.ay);
    if (l.magnet) {
      ctx.lineTo(l.bx, l.by);
    } else {
      const seg = 4;
      for (let i = 1; i <= seg; i++) {
        const k = i / seg;
        const nx = l.ax + (l.bx - l.ax) * k + (i < seg ? rand(-7, 7) : 0);
        const ny = l.ay + (l.by - l.ay) * k + (i < seg ? rand(-7, 7) : 0);
        ctx.lineTo(nx, ny);
      }
    }
    ctx.stroke();
    ctx.fillStyle = l.magnet ? '#e0d0ff' : '#fff6c8';
    ctx.beginPath(); ctx.arc(l.bx, l.by, 3, 0, 6.283); ctx.fill();
    ctx.globalAlpha = 1;
  }
}

function drawSuns(t) {
  for (const s of G.suns) {
    const y = s.y + Math.sin(s.bob) * 2;
    const g = ctx.createRadialGradient(s.x, y, 2, s.x, y, 26);
    g.addColorStop(0, 'rgba(255,246,190,.9)');
    g.addColorStop(.45, 'rgba(255,215,94,.7)');
    g.addColorStop(1, 'rgba(255,215,94,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(s.x, y, 26, 0, 6.283); ctx.fill();

    if (TEX.__coin) {
      ctx.save();
      ctx.translate(s.x, y);
      ctx.rotate(Math.sin(t * 1.4 + s.bob) * .12);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(TEX.__coin, -17, -17, 34, 34);
      ctx.restore();
      continue;
    }

    /* 回退：程序化像素铜钱 */
    ctx.fillStyle = '#b8892a';
    ctx.beginPath(); ctx.arc(s.x, y, 12, 0, 6.283); ctx.fill();
    ctx.fillStyle = '#ffd75e';
    ctx.beginPath(); ctx.arc(s.x, y, 10, 0, 6.283); ctx.fill();
    ctx.fillStyle = '#8a6a2a';
    ctx.fillRect(s.x - 3, y - 3, 6, 6);
    ctx.fillStyle = '#fff6c8';
    ctx.fillRect(s.x - 8, y - 6, 3, 2);
  }
}

function drawFx() {
  for (const f of G.fx) {
    ctx.globalAlpha = clamp(f.life / f.max, 0, 1);
    ctx.fillStyle = f.color;
    ctx.beginPath();
    ctx.arc(f.x, f.y, f.size, 0, 6.283);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  for (const t of G.texts) {
    ctx.globalAlpha = clamp(t.life / t.max, 0, 1);
    ctx.fillStyle = t.color;
    ctx.font = 'bold ' + t.size + 'px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(t.text, t.x, t.y);
  }
  ctx.globalAlpha = 1;
}

function drawGhost(t) {
  if (G.mode !== 'playing' || (!G.sel && !G.shovel) || !G.hover) return;
  const { r, c } = G.hover;
  const x = colX(c), y = laneY(r);
  const existing = plantAt(r, c);

  if (G.shovel) {
    ctx.strokeStyle = existing ? 'rgba(255,95,126,.9)' : 'rgba(160,180,170,.5)';
    ctx.lineWidth = 2.2;
    ctx.setLineDash([6, 5]);
    ctx.strokeRect(B.x + c * B.cw + 3, B.y + r * B.ch + 3, B.cw - 6, B.ch - 6);
    ctx.setLineDash([]);
    return;
  }

  if (existing) {
    const res = recipeOf(existing.type, G.sel);
    ctx.strokeStyle = res ? 'rgba(255,209,102,.9)' : 'rgba(255,95,126,.9)';
    ctx.lineWidth = 2.4;
    ctx.setLineDash([6, 5]);
    ctx.strokeRect(B.x + c * B.cw + 3, B.y + r * B.ch + 3, B.cw - 6, B.ch - 6);
    ctx.setLineDash([]);
    if (res) {
      ctx.save();
      ctx.globalAlpha = .55;
      drawPlant(ctx, res, x, laneY(r) + 8, 1.15, t, null);
      ctx.restore();
    }
  } else {
    ctx.strokeStyle = 'rgba(126,200,80,.8)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 5]);
    ctx.strokeRect(B.x + c * B.cw + 3, B.y + r * B.ch + 3, B.cw - 6, B.ch - 6);
    ctx.setLineDash([]);
    ctx.save();
    ctx.globalAlpha = .45;
    drawPlant(ctx, G.sel, x, laneY(r) + 8, 1.15, t, null);
    ctx.restore();
  }
}

function drawBanner() {
  if (!G.banner) return;
  const a = clamp(G.banner.t / .5, 0, 1);
  const boss = !!G.banner.boss;
  const w = boss ? 440 : 320;
  const h = boss ? 68 : 46;
  const y = boss ? 136 : 158;
  ctx.save();
  ctx.globalAlpha = a;
  if (boss) {
    ctx.shadowColor = 'rgba(255,80,90,.8)';
    ctx.shadowBlur = 18 + Math.sin(G.time * 6) * 7;
  }
  ctx.fillStyle = boss ? 'rgba(48,8,14,.9)' : 'rgba(6,14,10,.72)';
  rrect(ctx, W / 2 - w / 2, y, w, h, 10);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = boss ? 'rgba(255,209,102,.9)' : 'rgba(255,209,102,.5)';
  ctx.lineWidth = boss ? 2.4 : 1.4;
  rrect(ctx, W / 2 - w / 2, y, w, h, 10);
  ctx.stroke();
  if (boss) {
    ctx.fillStyle = 'rgba(255,120,130,.9)';
    ctx.font = 'bold 10px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('FINAL BOSS', W / 2, y + 17);
  }
  ctx.fillStyle = boss ? '#ffd166' : '#ffe08a';
  ctx.font = 'bold ' + (boss ? 25 : 17) + 'px "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(G.banner.text, W / 2, y + (boss ? 46 : 31));
  ctx.restore();
}

function draw(t) {
  ctx.save();
  if (G.shake > 0) {
    const k = G.shake * 6;
    ctx.translate(rand(-k, k), rand(-k, k));
  }
  drawSky(t);
  drawGround(t);
  drawMowers(t);
  drawPlants(t);
  drawZombies(t);
  drawShots(t);
  drawLines();
  drawSuns(t);
  drawFx();
  drawGhost(t);
  drawBanner();
  ctx.restore();
  if (G.flash > 0) {
    ctx.fillStyle = 'rgba(255,230,180,' + (G.flash * .42) + ')';
    ctx.fillRect(0, 0, W, H);
  }
}

/* ================= 界面元素 ================= */
const bankEl = document.getElementById('bank');
const tipEl = document.getElementById('tip');
const overlayEl = document.getElementById('overlay');
const sunNumEl = document.getElementById('sunNum');
const waveNumEl = document.getElementById('waveNum');
const waveFillEl = document.getElementById('waveFill');
const lvlNameEl = document.getElementById('lvlName');
const btnShovel = document.getElementById('btnShovel');
const btnSpeed = document.getElementById('btnSpeed');
const btnPause = document.getElementById('btnPause');
const btnRestart = document.getElementById('btnRestart');

function iconCanvas(type, size, scale) {
  const c = document.createElement('canvas');
  c.width = size * 2;
  c.height = size * 2;
  c.style.width = size + 'px';
  c.style.height = size + 'px';
  const g = c.getContext('2d');
  g.scale(2, 2);
  drawPlant(g, type, size / 2, size * .72, scale || .56, 0, null);
  return c;
}

let cardSig = '';

function renderCards(force) {
  if (G.mode !== 'playing') { bankEl.style.display = 'none'; return; }
  bankEl.style.display = 'flex';
  const list = unlockedPlants();
  const sig = list.join(',');
  if (!force && sig === cardSig && bankEl.children.length) { refreshCardState(); return; }
  cardSig = sig;

  bankEl.innerHTML = list.map(k => {
    const d = PLANT_DEFS[k];
    return '<button class="seed" data-type="' + k + '" title="' + d.desc + '">' +
      '<span class="seed-ico" data-icon="' + k + '"></span>' +
      '<span class="seed-name">' + d.name + '</span>' +
      '<span class="seed-cost">' + d.cost + '</span>' +
      '<i class="cdmask"></i>' +
      '</button>';
  }).join('');

  bankEl.querySelectorAll('.seed-ico').forEach(el => {
    el.appendChild(iconCanvas(el.dataset.icon, 40, .52));
  });
  refreshCardState();
}

function refreshCardState() {
  bankEl.querySelectorAll('.seed').forEach(el => {
    const k = el.dataset.type;
    const d = PLANT_DEFS[k];
    if (!d) return;
    const cd = G.cd[k] || 0;
    const disabled = G.mode === 'playing' && (G.sun < d.cost || cd > 0);
    el.classList.toggle('dis', disabled);
    el.classList.toggle('sel', G.sel === k);
    const mask = el.querySelector('.cdmask');
    if (mask) mask.style.height = (cd / d.cd * 100).toFixed(1) + '%';
  });
}

function syncTools() {
  btnShovel.classList.toggle('on', G.shovel);
  btnSpeed.textContent = '×' + G.speed;
  btnPause.textContent = G.mode === 'paused' ? '继续' : '暂停';
}

function updateTip() {
  if (G.mode === 'map') {
    tipEl.innerHTML = '选择关卡开始守卫 · 通关解锁新树 · 融合手册里能看到全部配方';
    return;
  }
  if (G.mode !== 'playing') return;
  if (G.shovel) {
    tipEl.innerHTML = '铲子：点击树木可以移除';
    return;
  }
  if (!G.sel) {
    tipEl.innerHTML = '选择植物卡片，再点击草坪种下 · 种在<b>已有的树上</b>可以融合';
    return;
  }
  const d = PLANT_DEFS[G.sel];
  const cell = G.hover;
  const p = cell ? plantAt(cell.r, cell.c) : null;
  if (p) {
    const res = recipeOf(p.type, G.sel);
    if (res) {
      tipEl.innerHTML = '固定配方 → <b>' + PLANT_DEFS[res].name + '</b>（花费 ' + d.cost + ' 钱）';
    } else {
      const pair = [p.type, G.sel].sort();
      const A = PLANT_DEFS[pair[0]], B = PLANT_DEFS[pair[1]];
      const pine = isPineType(pair[0]) || isPineType(pair[1]);
      const peach = isPeachType(pair[0]) || isPeachType(pair[1]);
      tipEl.innerHTML = '自由融合 → <b>' + (A.name + '·' + B.name).slice(0, 12) + '</b>' +
        '（花费 ' + d.cost + ' 钱 · 顺序不影响' + (pine ? ' · 保留穿透' : '') +
        (peach ? ' · 剧毒加成' : '') + '）';
    }
  } else {
    tipEl.innerHTML = '点击空地种下 <b>' + d.name + '</b>（' + d.cost + ' 钱）';
  }
}

function showOverlay(html) {
  overlayEl.innerHTML = html;
  overlayEl.classList.add('show');
}

function hideOverlay() {
  overlayEl.classList.remove('show');
  overlayEl.innerHTML = '';
}

/* ================= 关卡地图 ================= */
function showMap() {
  G.mode = 'map';
  G.level = null;
  G.waves = [];
  G.wave = 0;
  G.queue = [];
  G.plants = [];
  G.zombies = [];
  G.shots = [];
  G.suns = [];
  G.fx = [];
  G.texts = [];
  G.lines = [];
  G.mowers = [];
  G.sel = null;
  G.shovel = false;
  bankEl.innerHTML = '';
  cardSig = '';
  bankEl.style.display = 'none';
  syncTools();
  updateTip();

  const done = Object.keys(progress.cleared).filter(k => progress.cleared[k]).length;
  const cells = LEVELS.map((lv, i) => {
    const open = levelOpen(i);
    const cleared = levelCleared(i);
    const intro = lv.intro && lv.intro[0];
    return '<button class="lvl' + (open ? '' : ' locked') + (cleared ? ' cleared' : '') + '"' +
      (open ? '' : ' disabled') + ' data-act="level" data-li="' + i + '">' +
      '<span class="lvl-no">' + String(i + 1).padStart(2, '0') + '</span>' +
      '<span class="lvl-ico" data-icon="' + (intro || 'acorn') + '"></span>' +
      '<span class="lvl-name">' + lv.name + '</span>' +
      '<span class="lvl-meta">' + lv.waves + ' 波' + (lv.boss ? ' · BOSS' : '') + '</span>' +
      (cleared ? '<span class="lvl-flag">✓</span>' : open ? '' : '<span class="lvl-flag">锁</span>') +
      '</button>';
  }).join('');

  showOverlay(
    '<div class="panel map-panel">' +
      '<div class="tag">ADVENTURE MODE</div>' +
      '<h1>大树大战精英尸</h1>' +
      '<p class="lead">21 关冒险 · 26 种基础大树 · 45 种融合。通关一关解锁一棵新树；把两棵树种在同一格就会融合，融合产物还能继续合成。</p>' +
      '<div class="map-actions">' +
        '<button class="mini" data-act="help">玩法说明</button>' +
        '<button class="mini" data-act="handbook" data-from="map">融合手册 · 45 种</button>' +
        '<span class="map-prog">已通关 <b>' + done + '</b> / ' + LEVELS.length + '</span>' +
      '</div>' +
      '<div class="lvl-grid">' + cells + '</div>' +
      '<div class="map-foot">固定配方 + 自由融合 · 顺序不影响 · 融合产物可继续合成</div>' +
    '</div>'
  );

  overlayEl.querySelectorAll('.lvl-ico').forEach(el => {
    el.appendChild(iconCanvas(el.dataset.icon, 40, .52));
  });
}

/* ================= 融合手册 ================= */
function showHandbook(from) {
  G.handFrom = from || (G.mode === 'paused' ? 'pause' : 'map');
  const ids = Object.keys(FUSED);
  const cards = ids.map(k => {
    const f = FUSED[k];
    const names = f.from.map(x => PLANT_DEFS[x] ? PLANT_DEFS[x].name : x).join(' + ');
    return '<div class="hand-card" data-fused="' + k + '">' +
      '<span class="hand-ico" data-icon="' + k + '"></span>' +
      '<div class="hand-body"><b>' + f.name + '</b>' +
      '<em>' + names + '</em>' +
      '<p>' + (f.desc || '') + '</p></div>' +
      '</div>';
  }).join('');

  showOverlay(
    '<div class="panel hand-panel">' +
      '<div class="tag">FUSION BOOK</div>' +
      '<h1>融合手册</h1>' +
      '<p class="lead">固定配方 ' + ids.length + ' 种会得到专属树；<b>其它任意两种树也能自由融合</b>，先放后放结果一样，融合产物还能继续融合。</p>' +
      '<div class="hand-note">自由融合会继承双方的元素、攻击与亡语技能，生命和伤害明显更高；只有松系参与才会穿透。含<b>桃树</b>的融合会获得剧毒加成：子弹带毒、范围更大、身边持续散毒。例：<b>铁桦树 + 招财树</b> 倒下时喷出大量金币。</div>' +
      '<div class="hand-grid">' + cards + '</div>' +
      '<button class="big" data-act="close-hand">返 回</button>' +
    '</div>'
  );

  overlayEl.querySelectorAll('.hand-ico').forEach(el => {
    el.appendChild(iconCanvas(el.dataset.icon, 44, .55));
  });
}

/* ================= 玩法说明 ================= */
function showHelp() {
  showOverlay(
    '<div class="panel help-panel">' +
      '<div class="tag">HOW TO PLAY</div>' +
      '<h1>玩法说明</h1>' +
      '<ul class="rules">' +
        '<li>点植物卡，再点草坪种下。钱每 25 一点，需要点击收集。</li>' +
        '<li>选另一张卡，点<b>已有的树</b>就会融合；固定配方在「融合手册」里，任意其它组合也能自由融合。</li>' +
        '<li>自由融合顺序不影响结果，产物还能继续融合；只有松系参与才会穿透。</li>' +
        '<li>桃树会让身边僵尸中毒；含桃树的融合会获得剧毒加成。</li>' +
        '<li>部分融合有亡语：倒下时爆金币、毒雾、荆棘或护佑周围大树。</li>' +
        '<li>21 关依次解锁：每过一关，下一关开放，并奖励一棵新树。</li>' +
        '<li>第 4 波起会出现精英尸（盾 / 怒 / 生），最后几关有金袍尸王。</li>' +
        '<li>撑过全部波次就过关，僵尸走到最左边会触发树桩锯轮，锯轮用完就失守。</li>' +
      '</ul>' +
      '<button class="big" data-act="back-map">知道了</button>' +
    '</div>'
  );
}

/* ================= 结算 ================= */
function showEnd(win) {
  const next = G.levelIdx + 1;
  const hasNext = next < LEVELS.length;
  const unlocked = (G.justUnlocked || []).map(k => PLANT_DEFS[k] ? PLANT_DEFS[k].name : k);
  G.justUnlocked = [];

  showOverlay(
    '<div class="panel ' + (win ? 'win' : 'lose') + '">' +
      '<div class="tag">' + (win ? 'LAWN SECURED' : 'THE LAWN HAS FALLEN') + '</div>' +
      '<h1>' + (win ? '守住了这片林子' : '防线失守') + '</h1>' +
      '<p class="lead">' + (win
        ? '第 ' + (G.levelIdx + 1) + ' 关「' + G.level.name + '」通过。'
        : '僵尸冲进了林子深处，再来一次吧。') + '</p>' +
      (unlocked.length
        ? '<div class="unlock">解锁新树：<b>' + unlocked.join('、') + '</b></div>'
        : '') +
      '<div class="statline">' +
        '<div><b>' + G.wave + ' / ' + G.waves.length + '</b>波次</div>' +
        '<div><b>' + Math.floor(G.time / 60) + ':' + String(Math.floor(G.time % 60)).padStart(2, '0') + '</b>用时</div>' +
        '<div><b>' + Object.keys(progress.cleared).filter(k => progress.cleared[k]).length + '</b>通关数</div>' +
      '</div>' +
      (win && hasNext
        ? '<button class="big" data-act="next">进入第 ' + (next + 1) + ' 关</button>'
        : '<button class="big" data-act="retry">再来一次</button>') +
      '<div class="end-links">' +
        '<button class="mini" data-act="retry">重打本关</button>' +
        '<button class="mini" data-act="back-map">返回关卡地图</button>' +
      '</div>' +
    '</div>'
  );
}

function showPause() {
  showOverlay(
    '<div class="panel">' +
      '<div class="tag">PAUSED</div>' +
      '<h1>暂停</h1>' +
      '<p class="lead">第 ' + (G.levelIdx + 1) + ' 关 · ' + G.level.name + '，第 ' + G.wave + ' / ' + G.waves.length + ' 波。</p>' +
      '<button class="big" data-act="resume">继续守卫</button>' +
      '<div class="end-links">' +
        '<button class="mini" data-act="handbook" data-from="pause">融合手册</button>' +
        '<button class="mini" data-act="retry">重来本关</button>' +
        '<button class="mini" data-act="back-map">返回地图</button>' +
      '</div>' +
    '</div>'
  );
}

/* ================= 弹层操作 ================= */
overlayEl.addEventListener('click', e => {
  const btn = e.target.closest('[data-act]');
  if (!btn) return;
  const act = btn.dataset.act;
  if (act === 'level') {
    const li = Number(btn.dataset.li);
    if (levelOpen(li)) startLevel(li);
  } else if (act === 'handbook') {
    showHandbook(btn.dataset.from);
  } else if (act === 'close-hand') {
    if (G.handFrom === 'pause') showPause();
    else showMap();
  } else if (act === 'help') {
    showHelp();
  } else if (act === 'back-map') {
    showMap();
  } else if (act === 'retry') {
    startLevel(G.levelIdx);
  } else if (act === 'next') {
    const n = G.levelIdx + 1;
    if (n < LEVELS.length) startLevel(n);
  } else if (act === 'resume') {
    G.mode = 'playing';
    hideOverlay();
    syncTools();
    updateTip();
  }
});

/* ================= 输入 ================= */
function toCanvas(e) {
  const rect = cv.getBoundingClientRect();
  return {
    x: (e.clientX - rect.left) * (W / rect.width),
    y: (e.clientY - rect.top) * (H / rect.height)
  };
}

cv.addEventListener('pointermove', e => {
  const p = toCanvas(e);
  G.mouse = p;
  G.hover = cellAt(p.x, p.y);
  updateTip();
});

cv.addEventListener('pointerleave', () => {
  G.hover = null;
  updateTip();
});

cv.addEventListener('pointerdown', e => {
  if (G.mode !== 'playing') return;
  const p = toCanvas(e);

  for (let i = G.suns.length - 1; i >= 0; i--) {
    const s = G.suns[i];
    if (Math.hypot(p.x - s.x, p.y - s.y) < 30) {
      G.sun += s.val;
      addText(s.x, s.y - 12, '+' + s.val, '#ffd166', 13);
      addFx(s.x, s.y, '#ffd166', 8, .7);
      if (window.SFX) SFX.play('sun', .4);
      G.suns.splice(i, 1);
      refreshCardState();
      return;
    }
  }

  const cell = cellAt(p.x, p.y);
  if (!cell) return;

  if (G.shovel) {
    const pl = plantAt(cell.r, cell.c);
    if (pl) {
      addFx(colX(pl.c), laneY(pl.r), '#7ec850', 10, .6);
      G.plants = G.plants.filter(x => x !== pl);
    }
    return;
  }

  if (!G.sel) return;
  const existing = plantAt(cell.r, cell.c);
  if (existing) tryFuse(existing, G.sel);
  else placePlant(cell.r, cell.c, G.sel);
});

cv.addEventListener('contextmenu', e => {
  e.preventDefault();
  G.sel = null;
  G.shovel = false;
  syncTools();
  refreshCardState();
  updateTip();
});

bankEl.addEventListener('click', e => {
  const el = e.target.closest('.seed');
  if (!el) return;
  if (G.mode !== 'playing') return;
  const k = el.dataset.type;
  const d = PLANT_DEFS[k];
  if (!d) return;
  if (G.cd[k] > 0 || G.sun < d.cost) {
    toast(G.cd[k] > 0 ? '这张卡片还在冷却' : '钱不足');
    return;
  }
  G.sel = G.sel === k ? null : k;
  G.shovel = false;
  syncTools();
  refreshCardState();
  updateTip();
});

btnShovel.addEventListener('click', () => {
  if (G.mode !== 'playing') return;
  G.shovel = !G.shovel;
  G.sel = null;
  syncTools();
  refreshCardState();
  updateTip();
});

btnSpeed.addEventListener('click', () => {
  if (G.mode !== 'playing') return;
  G.speed = G.speed === 1 ? 2 : 1;
  syncTools();
});

btnPause.addEventListener('click', () => {
  if (G.mode === 'playing') {
    G.mode = 'paused';
    showPause();
  } else if (G.mode === 'paused') {
    G.mode = 'playing';
    hideOverlay();
    updateTip();
  }
  syncTools();
});

btnRestart.addEventListener('click', () => {
  if (G.mode === 'map') return;
  startLevel(G.levelIdx);
});

document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    if (G.mode === 'playing' || G.mode === 'paused') btnPause.click();
    return;
  }
  if (G.mode !== 'playing') return;
  const n = Number(e.key);
  if (n >= 1 && n <= 9) {
    const list = unlockedPlants();
    const k = list[n - 1];
    if (k && G.cd[k] <= 0 && G.sun >= PLANT_DEFS[k].cost) {
      G.sel = G.sel === k ? null : k;
      G.shovel = false;
      syncTools();
      refreshCardState();
      updateTip();
    }
  }
});

/* ================= HUD ================= */
let hudAcc = 0;
function updateHud(force) {
  if (!force) {
    hudAcc += .016;
    if (hudAcc < .1) return;
    hudAcc = 0;
  }
  sunNumEl.textContent = Math.floor(G.sun);
  waveNumEl.textContent = G.wave;
  const total = G.waves.length || 0;
  const wt = document.getElementById('waveTotal');
  if (wt) wt.textContent = total;
  waveFillEl.style.width = (total ? G.wave / total * 100 : 0).toFixed(1) + '%';
  if (lvlNameEl) {
    lvlNameEl.textContent = G.level
      ? '第 ' + (G.levelIdx + 1) + ' 关 · ' + G.level.name
      : '冒险模式 · 21 关';
  }
  refreshCardState();
}

/* ================= 启动 ================= */
function boot() {
  loadProgress();
  initDecor();
  loadTextures();
  renderCards();
  showMap();
  syncTools();
  updateHud(true);

  const c = document.getElementById('sunIco');
  const g = c.getContext('2d');
  /* 像素铜钱图标：外圆 + 方孔 */
  g.fillStyle = '#b8892a';
  g.beginPath(); g.arc(14, 14, 11, 0, 6.283); g.fill();
  g.fillStyle = '#ffd75e';
  g.beginPath(); g.arc(14, 14, 9, 0, 6.283); g.fill();
  g.fillStyle = '#8a6a2a';
  g.fillRect(11, 11, 6, 6);
  g.fillStyle = '#fff6c8';
  g.fillRect(6, 8, 3, 2);
}

let last = performance.now();
let loopBroken = false;

function loop(now) {
  const raw = Math.min(.05, (now - last) / 1000);
  last = now;
  try {
    if (G.mode === 'playing') step(raw * G.speed);
    draw(G.time + raw);
    updateHud(false);
  } catch (err) {
    if (!loopBroken) {
      loopBroken = true;
      console.error('[trees]', err);
    }
  }
  requestAnimationFrame(loop);
}

try {
  boot();
} catch (err) {
  console.error('[trees boot]', err);
  const box = document.getElementById('overlay');
  if (box) {
    box.classList.add('show');
    box.innerHTML = '<div class="panel"><h1>加载出了点问题</h1><p class="lead">刷新页面再试一次；如果还不行，把控制台里的错误发给我。</p></div>';
  }
}
requestAnimationFrame(loop);

/* 调试入口（无副作用） */
window.__trees = { G, PLANT_DEFS, FUSED, LEVELS, RECIPES, ZOMBIE_DEFS, startLevel, spawnZombie, recipeOf, freeFusion, plantDeath, progress };
})();
