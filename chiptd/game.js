/* =========================================================
   核心逻辑：主页 / 500 关 / 建造 / 战斗 / 技能 / 商店 / 工坊 / 图鉴
   ========================================================= */

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = COLS * CELL;
canvas.height = ROWS * CELL;

const $ = sel => document.querySelector(sel);
const dist2 = (a, b) => {
  const dx = a.x - b.x, dy = a.y - b.y;
  return dx * dx + dy * dy;
};

const SAVE_KEY = 'chiptd_save_v3';

/* 存档机制版本：改动玩法 / 经济 / 数据结构时改成当前版本号，老存档一律清空并提示玩家。
   仅新增模式或世界（不改动既有存档字段）时，保持此值不变，玩家记录会保留。 */
const SAVE_SCHEMA = 'v36';
let saveWiped = false;

/* 排行榜：接口留空表示与页面同源（由 server.js 提供 /api/leaderboard）。
   前端放在静态托管、服务端在别处时，可填完整地址，例如 'https://xx.com/api/leaderboard'。
   用 file:// 直接双击打开时没有后端，会自动退化为本机排行榜。 */
/* 线上后端：Trae 部署的排行榜接口（跨域已放开）。
   Netlify 自带的函数在 CLI 部署下缺少 Blobs 上下文会 502，所以改为主用远端。 */
const RANK_API = 'https://37kpszao5i6bqza97ih.traesite.cn/api/leaderboard';
/* 备用：与页面同源的 /api/leaderboard（本地 server.js，或以后修好的平台函数） */
const RANK_BACKUP = '/api/leaderboard';
const PROFILE_KEY = 'chiptd_profile_v1';
const LOCAL_RANK_KEY = 'chiptd_rank_local_v1';

/* 玩家身份只存本机，不随版本清档 */
const profile = { id: '', name: '', asked: false };

const S = {
  screen: 'home',
  worldSel: 0,
  modal: null,
  /* ---- 存档（商店金币） ---- */
  gold: 0,
  rank: 1000,
  /* ---- 联机对战 ---- */
  pvp: null,
  pvpOpp: null,
  pvpExpanded: false,
  pendingPvp: false,
  /* ---- 局内金币 ---- */
  battleGold: 0,
  maxLives: 10,
  unlocked: 1,
  cleared: {},
  blueprints: { arrow_1: true },
  chips: {},
  templates: [],
  names: {},
  bought: {},
  /* ---- 商店 ---- */
  shop: [],
  shopRefreshCost: 60,
  /* ---- 精英模式 ---- */
  eliteToggle: false,
  eliteMode: false,
  eliteUnlocked: {},
  eliteSpawn: 0,
  speed: 1,
  /* ---- 战斗 ---- */
  levelIndex: 0,
  cfg: null,
  lives: 10,
  wave: 0,
  waves: [],
  wavePlan: [],
  nextWaveT: 5,
  waveActive: false,
  waveQueue: [],
  spawnTimer: 0,
  towers: [],
  obstacles: [],
  enemies: [],
  shots: [],
  beams: [],
  particles: [],
  fx: [],
  waves: [],
  allies: [],
  uid: 1,
  pathCells: [],
  pathSet: new Set(),
  points: [],
  cum: [0],
  totalLen: 0,
  terrain: null,
  time: 0,
  state: 'playing',
  paused: false,
  tookDamage: false,
  usedKinds: new Set(),
  buildSel: null,
  selected: null,
  hover: null,
  codexTab: 'towers',
  chipLv: 1,
  loadout: null,
  loadoutDevices: [],
  loadoutTemplates: [],
  loadoutDraft: null,
  pendingLevel: null,
  pendingElite: false,
  forgeBase: '',
  forgeChips: [],
  forgeName: '',
  topTimer: 0,
  infoTimer: 0,
  eliteShown: 0,
  previews: [],
  /* ---- 排行榜 ---- */
  rankUsers: [],
  rankOnline: false,
  rankLoading: false
};

/* ---------------------- 存档 ---------------------- */
function saveGame() {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      schema: SAVE_SCHEMA,
      gold: S.gold,
      rank: S.rank,
      unlocked: S.unlocked,
      cleared: S.cleared,
      blueprints: S.blueprints,
      chips: S.chips,
      templates: S.templates,
      names: S.names,
      bought: S.bought,
      eliteUnlocked: S.eliteUnlocked
    }));
  } catch (e) { /* 隐私模式下忽略 */ }
}

function loadGame() {
  let d = null;
  try {
    d = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
  } catch (e) {
    return; // 存档损坏：按新玩家处理，不弹更新提示
  }
  if (!d) return;
  /* 机制版本不一致：清空全部记录，由启动流程提示玩家 */
  if (d.schema !== SAVE_SCHEMA) {
    saveWiped = true;
    try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* 隐私模式下忽略 */ }
    return;
  }
  if (typeof d.gold === 'number') S.gold = d.gold;
  if (typeof d.rank === 'number') S.rank = Math.max(0, d.rank);
  if (typeof d.unlocked === 'number') S.unlocked = Math.max(1, Math.min(LEVELS.length, d.unlocked));
  S.cleared = d.cleared || {};
  S.blueprints = d.blueprints || { arrow_1: true };
  S.chips = d.chips || {};
  S.templates = Array.isArray(d.templates) ? d.templates : [];
  S.names = d.names || {};
  S.bought = d.bought || {};
  S.eliteUnlocked = d.eliteUnlocked || {};
}

/* ---------------------- 玩家档案 & 全球排行榜 ---------------------- */
function loadProfile() {
  try {
    const d = JSON.parse(localStorage.getItem(PROFILE_KEY) || 'null');
    if (d && d.id) {
      profile.id = String(d.id);
      profile.name = String(d.name || '').slice(0, 12);
      profile.asked = !!d.asked;
    }
  } catch (e) { /* 忽略损坏数据 */ }
  if (!profile.id) {
    profile.id = 'u' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }
  saveProfile();
}

function saveProfile() {
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify({
      id: profile.id, name: profile.name, asked: profile.asked
    }));
  } catch (e) { /* 隐私模式下忽略 */ }
}

/* 上传的成绩：进度 / 通关数 / 排位分 / 精英通关数 */
function myEntry() {
  return {
    id: profile.id,
    name: profile.name || '无名玩家',
    progress: S.unlocked,
    cleared: clearedCount(),
    rank: S.rank,
    elite: Object.keys(S.eliteUnlocked).filter(k => S.eliteUnlocked[k]).length,
    updated: Date.now()
  };
}

function rankSort(a, b) {
  return (b.progress || 0) - (a.progress || 0) ||
    (b.cleared || 0) - (a.cleared || 0) ||
    (b.rank || 0) - (a.rank || 0) ||
    (a.updated || 0) - (b.updated || 0);
}

function localRank() {
  try {
    const d = JSON.parse(localStorage.getItem(LOCAL_RANK_KEY) || '[]');
    return Array.isArray(d) ? d : [];
  } catch (e) {
    return [];
  }
}

/* 本机榜单：按 id 合并，保留最新一条 */
function mergeLocalRank(users) {
  const map = new Map();
  localRank().forEach(u => { if (u && u.id) map.set(u.id, u); });
  (users || []).forEach(u => { if (u && u.id) map.set(u.id, u); });
  const list = [...map.values()].sort(rankSort).slice(0, 50);
  try { localStorage.setItem(LOCAL_RANK_KEY, JSON.stringify(list)); } catch (e) { /* 忽略 */ }
  return list;
}

let rankApiActive = '';

function rankUrls() {
  if (location.protocol === 'file:') return [];
  const list = [];
  if (RANK_API) list.push(RANK_API);
  if (RANK_BACKUP && list.indexOf(RANK_BACKUP) < 0) list.push(RANK_BACKUP);
  if (!list.length) list.push('/api/leaderboard');
  if (rankApiActive && list.indexOf(rankApiActive) >= 0) {
    return [rankApiActive].concat(list.filter(u => u !== rankApiActive));
  }
  return list;
}

async function fetchRank() {
  const urls = rankUrls();
  const mine = myEntry();
  if (!urls.length) {
    S.rankOnline = false;
    S.rankUsers = mergeLocalRank([mine]);
    return;
  }
  for (const url of urls) {
    try {
      const r = await fetch(url, { cache: 'no-store' });
      if (!r.ok) throw new Error(String(r.status));
      const d = await r.json();
      const users = Array.isArray(d) ? d : (d.users || []);
      rankApiActive = url;
      S.rankOnline = true;
      S.rankUsers = users.slice().sort(rankSort).slice(0, 100);
      mergeLocalRank(users);
      return;
    } catch (e) { /* 尝试下一个后端 */ }
  }
  S.rankOnline = false;
  S.rankUsers = mergeLocalRank([mine]);
}

async function submitRank() {
  const entry = myEntry();
  mergeLocalRank([entry]);
  const urls = rankUrls();
  for (const url of urls) {
    try {
      const r = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(entry)
      });
      if (r.ok) { rankApiActive = url; return true; }
    } catch (e) { /* 尝试下一个后端 */ }
  }
  return false;
}


/* ---------------------- 联机排位 ---------------------- */
const RANK_TIERS = [
  { min: 0, name: '青铜' }, { min: 1000, name: '白银' },
  { min: 1300, name: '黄金' }, { min: 1600, name: '铂金' },
  { min: 1900, name: '钻石' }, { min: 2200, name: '大师' }
];
const PVP_NAMES = ['夜航员', '折光', '铁皮罐头', '北境旅人', '零号机', '慢半拍', '盐水鸭', '风滚草', '黑曜石', '小满', '赤潮', '无声铃', '旧地图', '半糖', '灰烬', '第七码头'];

function rankTier(rank) {
  let t = RANK_TIERS[0];
  for (const x of RANK_TIERS) if (rank >= x.min) t = x;
  return t;
}

function makeOpponent(expanded) {
  let rank;
  if (expanded) {
    rank = Math.floor(Math.random() * 2600);
  } else {
    rank = Math.max(0, S.rank + Math.floor(Math.random() * 301) - 150);
  }
  return {
    name: PVP_NAMES[Math.floor(Math.random() * PVP_NAMES.length)],
    rank,
    tier: rankTier(rank).name
  };
}

function clearedCount() {
  return Object.keys(S.cleared).filter(k => S.cleared[k]).length;
}

/* ---------------------- 工具 ---------------------- */
function toast(msg, ms) {
  const box = $('#toast');
  box.textContent = msg;
  box.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => box.classList.remove('show'), ms || 1800);
}

function addBurst(x, y, color, n) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 30 + Math.random() * 90;
    S.particles.push({
      x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
      life: 0.35 + Math.random() * 0.3, max: 0.65, color, size: 1.5 + Math.random() * 2
    });
  }
}

function addText(x, y, text, color) {
  S.particles.push({ x, y, vx: 0, vy: -26, life: 0.9, max: 0.9, color, text, size: 11 });
}

/* ---------------------- 技能特效 ---------------------- */
function addFx(kind, x, y, opt) {
  const o = Object.assign({
    kind, x, y, life: 0.5, max: 0.5, r: 48, color: '#9fe6ff', w: 3,
    rot: Math.random() * 6.283
  }, opt || {});
  o.max = o.life;
  S.fx.push(o);
  if (S.fx.length > 110) S.fx.splice(0, S.fx.length - 110);
}

function updateFx(dt) {
  if (!S.fx.length) return;
  for (const f of S.fx) f.life -= dt;
  S.fx = S.fx.filter(f => f.life > 0);
}

/* 音波：从炮塔向外扩散，扫过范围内所有敌人各扣一次血 */
function updateWaves(dt) {
  if (!S.waves.length) return;
  for (const w of S.waves) {
    w.r += w.speed * dt;
    for (const e of S.enemies) {
      if (e.dead || w.hit.has(e.uid)) continue;
      const d2 = dist2(e, w);
      if (d2 > w.r * w.r) continue;
      w.hit.add(e.uid);
      /* 距离越远伤害越低：中心 100% → 边缘 40% */
      const fall = 1 - 0.6 * Math.min(1, Math.sqrt(d2) / w.maxR);
      let dmg = w.dmg * fall * (e.def.elite ? 1 + w.eliteMul : 1);
      if (w.execute && e.hp < e.maxHp * 0.3) dmg *= 2;
      else if (w.crit && Math.random() < w.crit) dmg *= 2;
      damageEnemy(e, dmg, w.src);
      if (w.slow) {
        e.slowT = Math.max(e.slowT, 1.0);
        e.slowMul = Math.max(e.slowMul, w.slow);
      }
      /* 灼烧 / 毒伤芯片同样附着在声波上 */
      if (w.dot > 0) {
        const same = e.dot.filter(d => d.src === w.src).length;
        if (same < (w.dotStacks || 1)) e.dot.push({ dps: w.dot, t: 3, src: w.src });
      }
      if (w.burn > 0) e.dot.push({ dps: w.burn, t: 2, src: w.src });
      applyElementHit(e, w, dmg);
      addBurst(e.x, e.y, w.color, 3);
    }
  }
  S.waves = S.waves.filter(w => w.r < w.maxR);
}

function drawWaves() {
  if (!S.waves.length) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const w of S.waves) {
    const k = Math.min(1, w.r / w.maxR);
    const a = Math.max(0, 1 - k);
    if (a <= 0) continue;
    for (let s = 0; s < 3; s++) {
      const rr = w.r - s * 9;
      if (rr <= 2) continue;
      ctx.strokeStyle = hexA(w.color, a * (0.75 - s * 0.18));
      ctx.lineWidth = 2.4 * (1 - k * 0.4);
      ctx.beginPath();
      for (let ang = 0; ang <= 6.283; ang += 0.2) {
        const wob = Math.sin(ang * 6 + w.r * 0.045 + s * 1.3) * 3.4 * a;
        const px = w.x + Math.cos(ang) * (rr + wob);
        const py = w.y + Math.sin(ang) * (rr + wob);
        if (ang === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawFx() {
  if (!S.fx.length) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const f of S.fx) {
    const k = 1 - f.life / f.max;
    const a = Math.max(0, 1 - k);
    const col = f.color;
    if (f.kind === 'ring') {
      ctx.strokeStyle = hexA(col, a * 0.85);
      ctx.lineWidth = Math.max(0.5, f.w * (1 - k * 0.7));
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r * (0.3 + k * 0.95), 0, 6.283);
      ctx.stroke();
    } else if (f.kind === 'nova') {
      const r = f.r * (0.2 + k * 0.95);
      const g = ctx.createRadialGradient(f.x, f.y, r * 0.05, f.x, f.y, r);
      g.addColorStop(0, hexA(col, a * 0.42));
      g.addColorStop(0.55, hexA(col, a * 0.16));
      g.addColorStop(1, hexA(col, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(f.x, f.y, r, 0, 6.283);
      ctx.fill();
    } else if (f.kind === 'bolt') {
      ctx.strokeStyle = hexA(col, a);
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      let bx = f.x, by = Math.max(0, f.y - 230);
      ctx.moveTo(bx, by);
      for (let i = 0; i < 9 && by < f.y; i++) {
        by = Math.min(f.y, by + 26 + Math.random() * 14);
        bx = f.x + (Math.random() - 0.5) * 16;
        ctx.lineTo(bx, by);
      }
      ctx.stroke();
      ctx.strokeStyle = `rgba(255,255,255,${a * 0.9})`;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.strokeStyle = hexA(col, a * 0.5);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(f.x, f.y, 8 + k * 28, 0, 6.283);
      ctx.stroke();
    } else if (f.kind === 'pillar' || f.kind === 'lava') {
      const h = f.r * (0.9 + k * 2.4);
      const w2 = f.r * 0.55 * (1 - k * 0.35);
      const g = ctx.createLinearGradient(f.x, f.y - h, f.x, f.y + 6);
      g.addColorStop(0, hexA(col, 0));
      g.addColorStop(0.45, hexA(col, a * 0.75));
      g.addColorStop(1, hexA(col, a * 0.95));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(f.x - w2, f.y + 4);
      ctx.lineTo(f.x - w2 * 0.4, f.y - h);
      ctx.lineTo(f.x + w2 * 0.4, f.y - h);
      ctx.lineTo(f.x + w2, f.y + 4);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = hexA('#ffd27a', a * 0.85);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let i = 0; i < 5; i++) {
        const ang = i * 1.7 + f.rot;
        ctx.moveTo(f.x, f.y);
        ctx.lineTo(f.x + Math.cos(ang) * f.r * 0.85, f.y + Math.sin(ang) * f.r * 0.55);
      }
      ctx.stroke();
      if (f.kind === 'lava') {
        ctx.strokeStyle = hexA('#ff7a3d', a * 0.7);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r * (0.5 + k * 0.7), 0, 6.283);
        ctx.stroke();
      }
    } else if (f.kind === 'vortex') {
      ctx.strokeStyle = hexA(col, a * 0.9);
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r * (0.35 + k * 0.8) * (1 - i * 0.18),
          f.rot + k * 3.4 + i * 2.1, f.rot + k * 3.4 + i * 2.1 + 2.2);
        ctx.stroke();
      }
      circle(ctx, f.x, f.y, Math.max(0.5, f.r * 0.18 * a), hexA(col, a * 0.9));
    } else if (f.kind === 'hex') {
      const rr = f.r * (1 + k * 0.35);
      ctx.strokeStyle = hexA(col, a * 0.9);
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * 6.283 + f.rot;
        const px = f.x + Math.cos(ang) * rr, py = f.y + Math.sin(ang) * rr;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    } else if (f.kind === 'shards') {
      ctx.strokeStyle = hexA(col, a);
      ctx.lineWidth = 1.6;
      for (let i = 0; i < 6; i++) {
        const ang = f.rot + i * 1.047;
        const r0 = f.r * (0.2 + k * 0.95);
        ctx.beginPath();
        ctx.moveTo(f.x + Math.cos(ang) * r0, f.y + Math.sin(ang) * r0);
        ctx.lineTo(f.x + Math.cos(ang) * (r0 + 8), f.y + Math.sin(ang) * (r0 + 8));
        ctx.stroke();
      }
    } else if (f.kind === 'wave') {
      /* 音波：向外扩散的波浪环 */
      ctx.strokeStyle = hexA(col, a * 0.85);
      ctx.lineWidth = 2;
      for (let s = 0; s < 3; s++) {
        const rr = f.r * (0.22 + k * 0.95) + s * 7;
        const amp = 3.6 * (1 - k) * (1 - s * 0.2);
        ctx.beginPath();
        for (let ang = 0; ang <= 6.283; ang += 0.22) {
          const wob = Math.sin(ang * 5 + k * 7 + s * 1.4) * amp;
          const px = f.x + Math.cos(ang) * (rr + wob);
          const py = f.y + Math.sin(ang) * (rr + wob);
          if (ang === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.stroke();
      }
    } else if (f.kind === 'slash') {
      ctx.strokeStyle = hexA(col, a);
      ctx.lineWidth = f.w;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, f.rot + k * 1.2, f.rot + k * 1.2 + 2.1);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r * 0.8, f.rot + 3.1 + k * 1.2, f.rot + 3.1 + k * 1.2 + 1.8);
      ctx.stroke();
    } else if (f.kind === 'boom') {
      const r = f.r * (0.4 + k * 0.9);
      const g = ctx.createRadialGradient(f.x, f.y, 2, f.x, f.y, r);
      g.addColorStop(0, hexA('#fff2c4', a * 0.9));
      g.addColorStop(0.45, hexA(col, a * 0.7));
      g.addColorStop(1, hexA(col, 0));
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(f.x, f.y, r, 0, 6.283); ctx.fill();
      for (let i = 0; i < 6; i++) {
        const ang = i * 1.047 + f.rot;
        ctx.strokeStyle = hexA(col, a * 0.8);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(f.x + Math.cos(ang) * r * 0.4, f.y + Math.sin(ang) * r * 0.4);
        ctx.lineTo(f.x + Math.cos(ang) * r * 1.2, f.y + Math.sin(ang) * r * 1.2);
        ctx.stroke();
      }
    } else if (f.kind === 'ice') {
      const s2 = f.r * (0.55 + k * 0.35);
      ctx.fillStyle = hexA('#bfeaff', a * 0.45);
      ctx.strokeStyle = hexA('#e7f8ff', a * 0.95);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(f.x, f.y - s2); ctx.lineTo(f.x + s2 * 0.7, f.y);
      ctx.lineTo(f.x + s2 * 0.25, f.y + s2); ctx.lineTo(f.x - s2 * 0.45, f.y + s2 * 0.75);
      ctx.lineTo(f.x - s2 * 0.7, f.y - s2 * 0.2); ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.strokeStyle = hexA('#ffffff', a * 0.6);
      ctx.beginPath();
      ctx.moveTo(f.x - s2 * 0.3, f.y - s2 * 0.6); ctx.lineTo(f.x + s2 * 0.15, f.y + s2 * 0.4);
      ctx.stroke();
    } else if (f.kind === 'holy') {
      const r = f.r * (0.4 + k * 0.7);
      ctx.strokeStyle = hexA(col, a * 0.9);
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(f.x, f.y, r, Math.PI, 6.283); ctx.stroke();
      ctx.beginPath(); ctx.arc(f.x, f.y, r * 0.75, 0, 6.283); ctx.stroke();
      ctx.fillStyle = hexA(col, a * 0.18);
      ctx.beginPath(); ctx.arc(f.x, f.y, r, 0, 6.283); ctx.fill();
    } else if (f.kind === 'magic') {
      const r = f.r * (0.5 + k * 0.8);
      ctx.strokeStyle = hexA(col, a * 0.85);
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < 5; i++) {
        const ang = -1.57 + i * 2.513 + f.rot;
        const px = f.x + Math.cos(ang) * r, py = f.y + Math.sin(ang) * r;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath(); ctx.stroke();
      ctx.beginPath(); ctx.arc(f.x, f.y, r * 0.9, 0, 6.283); ctx.stroke();
    } else if (f.kind === 'glitch') {
      const r = f.r * (0.6 + k * 0.6);
      for (let i = 0; i < 7; i++) {
        const rx = f.x - r + Math.random() * r * 2;
        const ry = f.y - r * 0.7 + Math.random() * r * 1.4;
        ctx.fillStyle = hexA(i % 2 ? '#9fd8ff' : '#ff7ad9', a * 0.55);
        ctx.fillRect(rx, ry, r * (0.2 + Math.random() * 0.5), 2);
      }
    } else if (f.kind === 'palm') {
      const r = f.r * (0.5 + k * 0.8);
      ctx.strokeStyle = hexA(col, a * 0.9);
      ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.arc(f.x, f.y, r * 0.45, 0, 6.283); ctx.stroke();
      for (let i = 0; i < 5; i++) {
        const ang = -2.2 + i * 0.55;
        ctx.beginPath();
        ctx.moveTo(f.x + Math.cos(ang) * r * 0.35, f.y + Math.sin(ang) * r * 0.35);
        ctx.lineTo(f.x + Math.cos(ang) * r, f.y + Math.sin(ang) * r);
        ctx.stroke();
      }
    } else if (f.kind === 'poison') {
      for (let i = 0; i < 5; i++) {
        const ang = f.rot + i * 1.26;
        const rr = f.r * (0.3 + k * 0.8);
        ctx.fillStyle = hexA(col, a * 0.22);
        ctx.beginPath();
        ctx.arc(f.x + Math.cos(ang) * rr * 0.6, f.y + Math.sin(ang) * rr * 0.6, rr * 0.55, 0, 6.283);
        ctx.fill();
      }
    } else if (f.kind === 'blood') {
      for (let i = 0; i < 5; i++) {
        const ang = f.rot + i * 1.3;
        const rr = f.r * (0.25 + k * 0.9);
        circle(ctx, f.x + Math.cos(ang) * rr, f.y + Math.sin(ang) * rr, 2.2 + (i % 2), hexA(col, a * 0.9));
      }
    } else if (f.kind === 'debris') {
      for (let i = 0; i < 7; i++) {
        const ang = f.rot + i * 0.9;
        const rr = f.r * (0.3 + k * 1.1);
        const px = f.x + Math.cos(ang) * rr, py = f.y + Math.sin(ang) * rr + k * 12;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(ang + k * 3);
        ctx.fillStyle = hexA(i % 2 ? '#c8d2df' : '#7d8fa0', a);
        ctx.fillRect(-2.5, -1.5, 5, 3);
        ctx.restore();
      }
    }
  }
  ctx.restore();
}

function nameOf(def) {
  const id = typeof def === 'string' ? def : def.id;
  return S.names['bp:' + id] || (typeof def === 'string' ? (ITEM_MAP[def] || {}).name : def.name) || id;
}

/* ---------------------- 页面切换 ---------------------- */
function showScreen(name) {
  S.screen = name;
  $('#screen-home').classList.toggle('active', name === 'home');
  $('#screen-battle').classList.toggle('active', name === 'battle');
  if (name === 'home') {
    closeModal();
    renderHome();
  } else {
    fitCanvas();
  }
}

/* ---------------------- 主页面 ---------------------- */
function renderHome() {
  $('#homeGold').textContent = S.gold;
  $('#homeProg').textContent = clearedCount();
  const pvpBtn = $('#btnPvp');
  if (pvpBtn) {
    pvpBtn.textContent = S.cleared[124] ? '联机对战' : '联机对战（125关解锁）';
    pvpBtn.title = S.cleared[124] ? `当前排位分 ${S.rank} · ${rankTier(S.rank).name}` : '通关第 125 关后解锁';
  }

  const row = $('#worldRow');
  row.innerHTML = '';
  WORLDS.forEach((w, i) => {
    const first = i * 100;
    const unlockedWorld = S.unlocked > first;
    let done = 0;
    for (let g = first; g < first + 100; g++) if (S.cleared[g]) done++;
    const card = document.createElement('div');
    card.className = 'world-card' + (i === S.worldSel ? ' active' : '') + (unlockedWorld ? '' : ' locked');
    card.innerHTML = `
      <div class="wc-idx">WORLD ${i + 1}</div>
      <div class="wc-name">${w.name}</div>
      <div class="wc-bar"><i style="width:${(done / 100) * 100}%"></i></div>
      <div class="wc-meta"><span>${done} / 100 关</span><span>${unlockedWorld ? '已开放' : '未解锁'}</span></div>`;
    card.onclick = () => {
      if (!unlockedWorld) { toast(`通关第 ${first} 关后解锁 ${w.name}`); return; }
      S.worldSel = i;
      renderHome();
    };
    row.appendChild(card);
  });

  const w = WORLDS[S.worldSel];
  $('#worldTitle').textContent = w.name;
  $('#worldSub').textContent = w.sub;

  /* 精英模式：第二世界开放，按关卡逐个解锁 */
  const eliteOpen = S.worldSel >= 1;
  if (!eliteOpen) S.eliteToggle = false;
  const toggle = $('#eliteToggle');
  toggle.disabled = !eliteOpen;
  toggle.textContent = eliteOpen ? `精英模式：${S.eliteToggle ? '开' : '关'}` : '精英模式：第二世界开放';
  toggle.classList.toggle('on', eliteOpen && S.eliteToggle);
  toggle.onclick = () => {
    if (!eliteOpen) return;
    S.eliteToggle = !S.eliteToggle;
    renderHome();
  };

  const grid = $('#levelGrid');
  grid.innerHTML = '';
  for (let i = 0; i < 100; i++) {
    const g = S.worldSel * 100 + i;
    const cfg = LEVELS[g];
    const unlocked = g < S.unlocked;
    const done = !!S.cleared[g];
    const ready = S.worldSel >= 1 && !!S.eliteUnlocked[g];
    const b = document.createElement('button');
    b.className = 'level-btn' + (done ? ' cleared' : '') + (unlocked ? '' : ' locked') +
      (cfg.boss ? ' boss' : '') + (cfg.elite ? ' elite' : '') + (ready ? ' mode-ready' : '');
    const label = document.createElement('span');
    label.textContent = g + 1;
    b.appendChild(label);
    const sm = document.createElement('small');
    sm.textContent = cfg.boss ? 'BOSS' : `${cfg.waveCount} 波`;
    b.appendChild(sm);
    b.title = `${w.name} ${g + 1} 关 · ${cfg.waveCount} 波 · 携带 ${cfg.carry} 种` +
      (ready ? ' · 精英模式已解锁' : '');
    b.disabled = !unlocked;
    b.onclick = () => {
      if (!unlocked) return;
      if (S.eliteToggle) {
        if (!ready) { toast('满血通关本关后解锁精英模式'); return; }
        openLoadout(g, true);
        return;
      }
      openLoadout(g, false);
    };
    grid.appendChild(b);
  }
}

/* ---------------------- 弹层 ---------------------- */
function openModal(kind) {
  S.modal = kind;
  $('#modal').classList.remove('hidden');
  renderModal();
}

function closeModal() {
  S.modal = null;
  $('#modal').classList.add('hidden');
  S.previews = [];
}

function renderModal() {
  if (!S.modal) return;
  const title = { shop: '商 店', forge: '工 坊', codex: '图 鉴', reset: '清空记录', loadout: '选 择 炮 塔', pvp: '联 机 对 战', pvpLoadout: '联机 · 选择 5 座炮塔', rank: '全 球 排 行 榜', profile: '玩 家 名 字' }[S.modal] || '';
  $('#modalTitle').textContent = title;
  $('#modalGold').textContent = S.modal === 'reset' ? '' : `商店金币 ${S.gold}`;
  if (S.modal === 'shop') renderShop();
  else if (S.modal === 'forge') renderForge();
  else if (S.modal === 'codex') renderCodex();
  else if (S.modal === 'reset') renderReset();
  else if (S.modal === 'loadout') renderLoadout();
  else if (S.modal === 'pvp') renderPvpModal();
  else if (S.modal === 'pvpLoadout') renderLoadout();
  else if (S.modal === 'rank') renderRank();
  else if (S.modal === 'profile') renderProfile();
}

/* ---------------------- 清空记录 ---------------------- */
function openResetConfirm() {
  S.modal = 'reset';
  $('#modal').classList.remove('hidden');
  renderModal();
}

function renderReset() {
  const host = $('#modalBody');
  host.innerHTML = '';
  S.previews = [];
  const hint = document.createElement('div');
  hint.className = 'hint danger-hint';
  hint.innerHTML = '将删除商店金币、关卡进度、已购蓝图、芯片库存、自研炮塔、自定义名称与精英模式解锁。<br><b>此操作无法撤销。</b>';
  host.appendChild(hint);

  const btns = document.createElement('div');
  btns.className = 'ti-btns';
  const ok = document.createElement('button');
  ok.className = 'danger';
  ok.textContent = '确认清空';
  ok.onclick = clearAllRecords;
  const cancel = document.createElement('button');
  cancel.className = 'ghost';
  cancel.textContent = '取消';
  cancel.onclick = () => {
    closeModal();
    renderHome();
  };
  btns.appendChild(ok);
  btns.appendChild(cancel);
  host.appendChild(btns);
}

function clearAllRecords() {
  S.gold = 0;
  S.battleGold = 0;
  S.unlocked = 1;
  S.cleared = {};
  S.blueprints = { arrow_1: true };
  S.chips = {};
  S.templates = [];
  S.names = {};
  S.bought = {};
  S.eliteUnlocked = {};
  S.eliteToggle = false;
  S.eliteMode = false;
  S.worldSel = 0;
  S.shopRefreshCost = 60;
  S.speed = 1;
  $('#btnSpeed').textContent = '×1';
  try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* 忽略 */ }
  rollShop();
  saveGame();
  closeModal();
  showScreen('home');
  toast('记录已清空');
}

/* ---------------------- 全球排行榜 ---------------------- */
function openRank() {
  S.modal = 'rank';
  $('#modal').classList.remove('hidden');
  renderModal();
  refreshRank();
}

async function refreshRank() {
  if (S.rankLoading) return;
  S.rankLoading = true;
  if (S.modal === 'rank') renderRank();
  try { await fetchRank(); } finally { S.rankLoading = false; }
  if (S.modal === 'rank') renderRank();
}

function renderRank() {
  const host = $('#modalBody');
  host.innerHTML = '';
  S.previews = [];

  const top = document.createElement('div');
  top.className = 'rank-top';
  const input = document.createElement('input');
  input.className = 'rank-name';
  input.maxLength = 12;
  input.placeholder = '输入名字，最多 12 字';
  input.value = profile.name;
  const save = document.createElement('button');
  save.className = 'primary-btn';
  save.textContent = '保存名字';
  save.onclick = () => {
    const n = input.value.trim().slice(0, 12);
    if (!n) { toast('名字不能为空'); return; }
    profile.name = n;
    profile.asked = true;
    saveProfile();
    submitRank();
    renderRank();
    toast(`已保存：${n}`);
  };
  const refresh = document.createElement('button');
  refresh.className = 'ghost';
  refresh.textContent = '刷新';
  refresh.disabled = S.rankLoading;
  refresh.onclick = () => refreshRank();
  top.appendChild(input);
  top.appendChild(save);
  top.appendChild(refresh);
  host.appendChild(top);

  const status = document.createElement('div');
  status.className = 'rank-status';
  status.textContent = S.rankLoading ? '正在连接排行榜…'
    : S.rankOnline ? '已连接服务器，榜单实时同步'
      : '未连接服务器，显示本机记录（运行 node server.js 后可全球共享）';
  host.appendChild(status);

  const users = S.rankUsers.length ? S.rankUsers : mergeLocalRank([myEntry()]);
  const list = document.createElement('div');
  list.className = 'rank-list';
  users.forEach((u, i) => {
    const row = document.createElement('div');
    row.className = 'rank-row' + (u.id === profile.id ? ' me' : '') + (i === 0 ? ' top1' : '');
    const no = document.createElement('div');
    no.className = 'rank-no';
    no.textContent = i + 1;
    const main = document.createElement('div');
    main.className = 'rank-main';
    const nm = document.createElement('b');
    nm.textContent = u.name || '无名玩家';
    /* 通关第 125 关才解锁排位；未解锁的玩家不显示段位 */
    const ranked = u.id === profile.id ? !!S.cleared[124] : (u.progress || 1) > 125;
    const meta = document.createElement('span');
    meta.textContent = `进度 ${u.progress || 1}/500 · 通关 ${u.cleared || 0} · 排位 ${ranked ? (u.rank || 1000) : '未解锁'} · 精英 ${u.elite || 0}`;
    main.appendChild(nm);
    main.appendChild(meta);
    const tier = document.createElement('div');
    tier.className = 'rank-tier';
    tier.textContent = ranked ? rankTier(u.rank || 1000).name : '无排位等级';
    row.appendChild(no);
    row.appendChild(main);
    row.appendChild(tier);
    list.appendChild(row);
  });
  host.appendChild(list);
}

/* 首次进入时询问名字（不强制，可稍后改） */
function renderProfile() {
  const host = $('#modalBody');
  host.innerHTML = '';
  S.previews = [];

  const hint = document.createElement('div');
  hint.className = 'hint';
  hint.innerHTML = '给战绩取个名字，会显示在全球排行榜上。<br>名字只保存在这台设备，随时可以在排行榜里修改。';
  host.appendChild(hint);

  const top = document.createElement('div');
  top.className = 'rank-top';
  const input = document.createElement('input');
  input.className = 'rank-name';
  input.maxLength = 12;
  input.placeholder = '输入名字，最多 12 字';
  input.value = profile.name;
  top.appendChild(input);
  host.appendChild(top);

  const btns = document.createElement('div');
  btns.className = 'ti-btns';
  const ok = document.createElement('button');
  ok.className = 'primary-btn';
  ok.textContent = '开始游戏';
  ok.onclick = () => {
    const n = input.value.trim().slice(0, 12);
    profile.name = n;
    profile.asked = true;
    saveProfile();
    submitRank();
    closeModal();
    renderHome();
    toast(n ? `欢迎，${n}` : '以「无名玩家」上榜');
  };
  const skip = document.createElement('button');
  skip.className = 'ghost';
  skip.textContent = '稍后再说';
  skip.onclick = () => {
    profile.asked = true;
    saveProfile();
    closeModal();
    renderHome();
  };
  btns.appendChild(ok);
  btns.appendChild(skip);
  host.appendChild(btns);
}

/* ---------------------- 预览画布 ---------------------- */
function previewCanvas(type, def, size) {
  const dpr = 2;
  const c = document.createElement('canvas');
  c.width = size * dpr;
  c.height = size * dpr;
  c.style.width = size + 'px';
  c.style.height = size + 'px';
  const x = c.getContext('2d');

  const paint = t => {
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.clearRect(0, 0, c.width, c.height);
    x.setTransform(dpr, 0, 0, dpr, 0, 0);
    x.translate(size / 2, size / 2);
    const s = size * 0.95;
    if (type === 'tower') drawTowerArt(x, def, s, t, {});
    else if (type === 'device') drawDeviceArt(x, def, s, t, {});
    else if (type === 'enemy') drawEnemyArt(x, def, s * (def.elite ? 0.8 : 0.9), t, {});
    else if (type === 'robot') drawRobotArt(x, def, s, t, {});
    else if (type === 'element') drawElementArt(x, def, s, t);
    else drawChipArt(x, def, s, t);
  };
  paint(0.9);
  S.previews.push({ paint, offset: Math.random() * 10, el: c });
  return c;
}

function paintPreviews() {
  const vh = window.innerHeight || 900;
  for (const p of S.previews) {
    if (p.el) {
      const r = p.el.getBoundingClientRect();
      if (r.width === 0 || r.bottom < -60 || r.top > vh + 60) continue;
    }
    p.paint(S.time + p.offset);
  }
}

function cardHead(name, rarity, extra, diff, elem) {
  const head = document.createElement('div');
  head.className = 'card-head';
  const n = document.createElement('span');
  n.className = 'card-name';
  n.textContent = name;
  head.appendChild(n);
  const tag = document.createElement('span');
  tag.className = 'rarity';
  tag.textContent = diff ? diff.name : RARITY[rarity].name;
  tag.style.color = diff ? diff.color : RARITY[rarity].color;
  tag.style.borderColor = diff ? diff.color : RARITY[rarity].color;
  head.appendChild(tag);
  /* 元素标签排在稀有度之后，可同时显示多个 */
  const elemList = Array.isArray(elem) ? elem : (elem ? [elem] : []);
  for (const key of elemList) {
    if (!key || key === 'none' || !ELEMENTS[key]) continue;
    const el = document.createElement('span');
    el.className = 'elem-tag';
    el.textContent = ELEMENTS[key].name;
    el.style.color = ELEMENTS[key].color;
    el.style.borderColor = ELEMENTS[key].color;
    head.appendChild(el);
  }
  if (extra) {
    const e = document.createElement('span');
    e.className = 'extra';
    e.textContent = extra;
    head.appendChild(e);
  }
  return head;
}

function statLines(lines) {
  const box = document.createElement('div');
  box.className = 'stats';
  lines.forEach(l => {
    const s = document.createElement('span');
    s.textContent = l;
    box.appendChild(s);
  });
  return box;
}

/* ---------------------- 商店 ---------------------- */
function pickRarity() {
  let total = 0;
  RARITY_ORDER.forEach(k => total += RARITY[k].weight);
  let r = Math.random() * total;
  for (const k of RARITY_ORDER) {
    r -= RARITY[k].weight;
    if (r <= 0) return k;
  }
  return 'common';
}

function rollShop() {
  const shop = [];
  const used = new Set();
  const all = TOWERS.concat(DEVICES, CHIPS);
  for (let i = 0; i < 12; i++) {
    let rarity = pickRarity();
    let candidates = all.filter(it =>
      it.rarity === rarity &&
      (it.kind === 'chip' || (!S.bought[it.id] && !used.has(it.id)))
    );
    if (!candidates.length) {
      candidates = all.filter(it => it.kind === 'chip' || (!S.bought[it.id] && !used.has(it.id)));
    }
    if (!candidates.length) { shop.push(null); continue; }
    const item = candidates[Math.floor(Math.random() * candidates.length)];
    if (item.kind !== 'chip') used.add(item.id);
    shop.push(item);
  }
  S.shop = shop;
}

function itemPrice(item) {
  return item.kind === 'chip' ? item.price : RARITY[item.rarity].price;
}

function buyShop(idx) {
  const item = S.shop[idx];
  if (!item) return;
  const price = itemPrice(item);
  if (S.gold < price) { toast('商店金币不足'); return; }
  S.gold -= price;
  if (item.kind === 'chip') {
    S.chips[item.id] = (S.chips[item.id] || 0) + 1;
    toast(`获得 ${item.name} ×1`);
  } else {
    S.blueprints[item.id] = true;
    S.bought[item.id] = true;
    toast(`解锁蓝图：${item.name}`);
  }
  S.shop[idx] = null;
  if (window.SFX) SFX.play('buy', .4);
  saveGame();
  renderShop();
  if (S.screen === 'home') renderHome();
  renderTop();
}

function refreshShop() {
  if (S.gold < S.shopRefreshCost) { toast('商店金币不足，无法刷新'); return; }
  S.gold -= S.shopRefreshCost;
  S.shopRefreshCost += 20;
  rollShop();
  saveGame();
  renderShop();
  if (S.screen === 'home') renderHome();
  renderTop();
  toast('商店已刷新');
}

function renderShop() {
  const host = $('#modalBody');
  host.innerHTML = '';
  S.previews = [];
  $('#modalGold').textContent = `商店金币 ${S.gold}`;

  const hint = document.createElement('div');
  hint.className = 'hint';
  hint.innerHTML = '固定 12 件 · 加权刷新 · 概率：' +
    RARITY_ORDER.map(k => `<b style="color:${RARITY[k].color}">${RARITY[k].name} ${RARITY[k].weight}%</b>`).join(' · ');
  host.appendChild(hint);

  const grid = document.createElement('div');
  grid.className = 'shop-grid';
  S.shop.forEach((item, i) => {
    const card = document.createElement('div');
    card.className = 'shop-card';
    if (!item) {
      card.classList.add('sold');
      card.innerHTML = '<div class="sold-text">已购入</div>';
      grid.appendChild(card);
      return;
    }
    const prev = document.createElement('div');
    prev.className = 'prev';
    prev.appendChild(previewCanvas(
      item.kind === 'chip' ? 'chip' : item.kind === 'device' ? 'device' : 'tower', item, 44));
    card.appendChild(prev);

    const body = document.createElement('div');
    body.className = 'card-body';
    body.appendChild(cardHead(item.name, item.rarity,
      item.kind === 'chip' ? '芯片' : item.kind === 'device' ? '装置' : '炮塔',
      null, item.kind === 'tower' ? (item.elements || item.element) : null));

    const sub = document.createElement('div');
    sub.className = 'shop-sub';
    const price = itemPrice(item);
    sub.innerHTML = item.kind === 'chip'
      ? `芯片 · <b>${price}</b> 金`
      : `蓝图 · <b>${price}</b> 金 · 造价 ${item.cost}`;
    body.appendChild(sub);

    const desc = document.createElement('div');
    desc.className = 'shop-desc';
    desc.textContent = item.desc || (item.effect ? Object.keys(item.effect).join(' / ') : '');
    body.appendChild(desc);

    const btn = document.createElement('button');
    btn.className = 'buy-btn';
    btn.textContent = S.gold >= price ? '购买' : '金币不足';
    btn.disabled = S.gold < price;
    btn.onclick = () => buyShop(i);
    body.appendChild(btn);

    card.appendChild(body);
    grid.appendChild(card);
  });
  host.appendChild(grid);

  const foot = document.createElement('div');
  foot.className = 'panel-foot';
  const btn = document.createElement('button');
  btn.className = 'refresh-btn';
  btn.textContent = `刷新商店（${S.shopRefreshCost} 金）`;
  btn.disabled = S.gold < S.shopRefreshCost;
  btn.onclick = refreshShop;
  foot.appendChild(btn);
  host.appendChild(foot);
}

/* ---------------------- 工坊 ---------------------- */
function resolveForgeBase() {
  if (!S.forgeBase) return null;
  if (S.forgeBase.startsWith('t:')) {
    const def = TOWER_MAP[S.forgeBase.slice(2)];
    return def ? { kind: 'tower', def } : null;
  }
  const tpl = S.templates.find(t => t.name === S.forgeBase.slice(2));
  return tpl ? { kind: 'template', tpl, def: TOWER_MAP[tpl.baseId] } : null;
}

function forgeContext() {
  const base = resolveForgeBase();
  if (!base) return null;
  const inherited = base.kind === 'template' ? base.tpl.chips.slice() : [];
  const all = inherited.concat(S.forgeChips);
  const cheapCount = all.filter(c => c.indexOf('cheap') === 0).length;
  let cut = 0;
  all.forEach(c => {
    const ch = CHIP_MAP[c];
    if (ch && ch.effect && ch.effect.cheap) cut += ch.effect.cheap;
  });
  const discount = Math.max(0.5, 1 - cut);
  const fee = Math.max(5, Math.round((40 + all.length * 30 + base.def.cost * 0.22) * discount / 5) * 5);
  return { base, inherited, all, fee, discount, cheapCount };
}

function forgeBaseOptions() {
  const opts = [];
  Object.keys(S.blueprints).forEach(id => {
    const def = TOWER_MAP[id];
    if (def && def.kind === 'tower') opts.push({ value: 't:' + id, label: `${nameOf(def)}（${RARITY[def.rarity].name}）` });
  });
  S.templates.forEach(t => {
    if (t.chips.indexOf('blueprint') >= 0) opts.push({ value: 'p:' + t.name, label: `${t.name}（自研模板）` });
  });
  return opts;
}

/* 芯片与基底的适配检查：不适配返回原因，适配返回 null */
function chipFitReason(chipId, def) {
  const chip = CHIP_MAP[chipId];
  if (!chip || !def) return null;
  const e = chip.effect || {};
  if (e.element) {
    const list = def.elements || (def.element && def.element !== 'none' ? [def.element] : []);
    if (list.includes(e.element)) return `该炮塔已经拥有${ELEMENTS[e.element].name}属性，无需重复附加`;
  }
  if (def.shape === 'sonic' && e.chainBonus) {
    return '音波塔的声波已覆盖范围内全部敌人，连锁无效';
  }
  return null;
}

function addForgeChip(id) {
  const f = forgeContext();
  if (!f) { toast('先选择基底炮塔'); return; }
  const bad = chipFitReason(id, f.base.def);
  if (bad) { toast('不适配：' + bad); return; }
  if (f.all.length >= 5) { toast('最多只能嵌套 5 枚芯片'); return; }
  if (S.forgeChips.filter(c => c === id).length >= (S.chips[id] || 0)) { toast('库存芯片不足'); return; }
  S.forgeChips.push(id);
  renderForge();
}

function removeForgeChip(index) {
  S.forgeChips.splice(index, 1);
  renderForge();
}

function doForge() {
  const f = forgeContext();
  if (!f) { toast('先选择基底炮塔'); return; }
  const name = S.forgeName.trim();
  if (!name) { toast('请给自研炮塔起个名字'); return; }
  if (S.templates.some(t => t.name === name)) { toast('这个名字已经被占用了'); return; }
  if (f.all.length > 5) { toast('芯片超过 5 枚'); return; }
  for (const id of f.all) {
    const bad = chipFitReason(id, f.base.def);
    if (bad) { toast('存在不适配芯片：' + bad); return; }
  }
  if (S.gold < f.fee) { toast('商店金币不足，无法支付锻造费'); return; }
  const need = {};
  S.forgeChips.forEach(c => need[c] = (need[c] || 0) + 1);
  for (const id in need) {
    if ((S.chips[id] || 0) < need[id]) { toast('库存芯片不足'); return; }
  }
  S.gold -= f.fee;
  for (const id in need) S.chips[id] -= need[id];
  S.templates.push({ name, baseId: f.base.def.id, chips: f.all.slice() });
  S.forgeChips = [];
  S.forgeName = '';
  if (window.SFX) SFX.play('merge', .5);
  saveGame();
  toast(`锻造成功：${name}`);
  renderHome();
  renderForge();
  renderTop();
}

function renderForge() {
  const host = $('#modalBody');
  host.innerHTML = '';
  S.previews = [];
  $('#modalGold').textContent = `商店金币 ${S.gold}`;

  const hint = document.createElement('div');
  hint.className = 'hint';
  hint.textContent = '选择基底炮塔 → 嵌入最多 5 枚芯片 → 命名锻造。模板化芯片可把成品当作新基底，形成无限锻造链。';
  host.appendChild(hint);

  const opts = forgeBaseOptions();
  const baseRow = document.createElement('div');
  baseRow.className = 'forge-row';
  const label = document.createElement('label');
  label.textContent = '基底炮塔';
  baseRow.appendChild(label);

  const sel = document.createElement('select');
  const ph = document.createElement('option');
  ph.value = '';
  ph.textContent = '— 选择基底 —';
  sel.appendChild(ph);
  opts.forEach(o => {
    const op = document.createElement('option');
    op.value = o.value;
    op.textContent = o.label;
    if (o.value === S.forgeBase) op.selected = true;
    sel.appendChild(op);
  });
  sel.onchange = () => {
    S.forgeBase = sel.value;
    S.forgeChips = [];
    renderForge();
  };
  baseRow.appendChild(sel);
  host.appendChild(baseRow);

  const f = forgeContext();
  const inherited = f ? f.inherited : [];
  const all = f ? f.all : [];

  const slots = document.createElement('div');
  slots.className = 'slots';
  for (let i = 0; i < 5; i++) {
    const slot = document.createElement('div');
    slot.className = 'slot';
    const chipId = all[i];
    if (chipId) {
      const chip = CHIP_MAP[chipId];
      slot.classList.add('filled');
      slot.style.borderColor = RARITY[chip.rarity].color;
      slot.title = chip.name + '：' + chip.desc;
      slot.appendChild(previewCanvas('chip', chip, 34));
      if (i >= inherited.length) {
        slot.classList.add('removable');
        slot.onclick = () => removeForgeChip(i - inherited.length);
      } else {
        const tag = document.createElement('span');
        tag.className = 'inherit-tag';
        tag.textContent = '继承';
        slot.appendChild(tag);
      }
    } else {
      slot.textContent = '+';
    }
    slots.appendChild(slot);
  }
  host.appendChild(slots);

  if (!opts.length) {
    const e = document.createElement('div');
    e.className = 'empty';
    e.textContent = '先去商店购买炮塔蓝图，才能开始锻造。';
    host.appendChild(e);
  }

  const invHead = document.createElement('div');
  invHead.className = 'sub-head';
  invHead.textContent = '芯片库存（点击嵌入）';
  host.appendChild(invHead);

  const chipWrap = document.createElement('div');
  chipWrap.className = 'chip-list';
  const owned = Object.keys(S.chips).filter(id => S.chips[id] > 0 && CHIP_MAP[id]);
  if (!owned.length) {
    const e = document.createElement('div');
    e.className = 'empty';
    e.textContent = '芯片库存为空，可在商店购买。';
    chipWrap.appendChild(e);
  }
  owned.forEach(id => {
    const chip = CHIP_MAP[id];
    const bad = f ? chipFitReason(id, f.base.def) : null;
    const btn = document.createElement('button');
    btn.className = 'chip-btn' + (chip.system ? ' system' : '') + (bad ? ' incompat' : '');
    btn.style.borderColor = hexA(RARITY[chip.rarity].color, bad ? 0.25 : 0.6);
    btn.appendChild(previewCanvas('chip', chip, 30));
    const txt = document.createElement('span');
    txt.textContent = `${chip.name} ×${S.chips[id]}`;
    btn.appendChild(txt);
    const cnt = document.createElement('i');
    const picked = all.filter(c => c === id).length;
    cnt.textContent = picked ? `已选 ${picked}` : '';
    btn.appendChild(cnt);
    if (bad) {
      const tag = document.createElement('b');
      tag.className = 'incompat-tag';
      tag.textContent = '不适配';
      btn.appendChild(tag);
    }
    btn.title = bad ? `不适配：${bad}` : chip.desc;
    btn.disabled = all.length >= 5 || !!bad;
    btn.onclick = () => addForgeChip(id);
    chipWrap.appendChild(btn);
  });
  host.appendChild(chipWrap);

  const nameRow = document.createElement('div');
  nameRow.className = 'forge-row';
  const nameLabel = document.createElement('label');
  nameLabel.textContent = '炮塔命名';
  const input = document.createElement('input');
  input.type = 'text';
  input.maxLength = 12;
  input.placeholder = '给自研炮塔起个名字';
  input.value = S.forgeName;
  input.oninput = () => { S.forgeName = input.value; updateForgeCost(); };
  nameRow.appendChild(nameLabel);
  nameRow.appendChild(input);
  host.appendChild(nameRow);

  const costRow = document.createElement('div');
  costRow.className = 'forge-cost';
  costRow.id = 'forgeCost';
  host.appendChild(costRow);
  updateForgeCost();

  const forgeBtn = document.createElement('button');
  forgeBtn.className = 'forge-btn';
  forgeBtn.textContent = '锻造';
  forgeBtn.onclick = doForge;
  host.appendChild(forgeBtn);

  if (S.templates.length) {
    const tHead = document.createElement('div');
    tHead.className = 'sub-head';
    tHead.textContent = `自研炮塔（${S.templates.length}）`;
    host.appendChild(tHead);
    S.templates.forEach(tpl => {
      const row = document.createElement('div');
      row.className = 'tpl-row';
      const def = TOWER_MAP[tpl.baseId];
      row.appendChild(previewCanvas('tower', def, 34));
      const body = document.createElement('div');
      body.className = 'tpl-body';
      const nm = document.createElement('b');
      nm.textContent = tpl.name;
      body.appendChild(nm);
      const info = document.createElement('span');
      const chain = tpl.chips.map(c => (CHIP_MAP[c] || {}).name || c).map(n => n.replace('芯片', '')).join(' / ');
      info.textContent = `造价 ${templateCost(tpl)} · ${chain || '无芯片'}`;
      body.appendChild(info);
      row.appendChild(body);
      host.appendChild(row);
    });
  }
}

function updateForgeCost() {
  const el = $('#forgeCost');
  if (!el) return;
  const f = forgeContext();
  if (!f) { el.textContent = '锻造费用：选择基底后显示'; return; }
  const total = f.all.length;
  const disc = Math.round((1 - f.discount) * 100);
  el.innerHTML = `锻造费用：<b>${f.fee}</b> 金 · 芯片 ${total}/5` +
    (disc ? ` · 便宜芯片 -${disc}%` : '') +
    ` · 成品造价 ${Math.max(5, Math.round((40 + total * 30 + f.base.def.cost * 0.22) / 5) * 5)}`;
}

/* ---------------------- 图鉴 ---------------------- */
function renderCodex() {
  const host = $('#modalBody');
  host.innerHTML = '';
  S.previews = [];

  const tabs = document.createElement('div');
  tabs.className = 'sub-tabs';
  const defs = [
    ['towers', '炮塔', TOWERS],
    ['devices', '装置', DEVICES],
    ['enemies', '普通怪', ENEMIES],
    ['elites', '精英', ELITES],
    ['bosses', 'BOSS', BOSSES],
    ['specials', '联机特种', ENDLESS_SPECIALS],
    ['chips', '芯片', CHIPS],
    ['elements', '元素', ELEMENT_LIST],
    ['allies', '机械', MECH_ROBOTS]
  ];
  defs.forEach(d => {
    const b = document.createElement('button');
    b.textContent = `${d[1]} ${d[2].length}`;
    if (S.codexTab === d[0]) b.classList.add('active');
    b.onclick = () => { S.codexTab = d[0]; renderCodex(); };
    tabs.appendChild(b);
  });
  host.appendChild(tabs);

  if (S.codexTab === 'towers') {
    const tip = document.createElement('div');
    tip.className = 'desc';
    tip.style.margin = '0 0 6px';
    tip.textContent = '元素相克：火焰→冰霜→电磁→毒液→火焰；音波→虚空→神圣→音波；水→火焰；重甲→风→爆闪→机械母巢→重甲；金→重甲。克制 ×1.3，被克 ×0.8。';
    host.appendChild(tip);
  }

  if (S.codexTab === 'elements') {
    const tip = document.createElement('div');
    tip.className = 'desc';
    tip.style.margin = '0 0 6px';
    tip.textContent = '炮塔与怪物都会携带元素。攻击克制目标时伤害 ×1.3，被目标克制时 ×0.8；每种元素还附带独立特效。';
    host.appendChild(tip);
  }

  if (S.codexTab === 'chips') {
    const lvRow = document.createElement('div');
    lvRow.className = 'sub-tabs';
    lvRow.style.position = 'sticky';
    lvRow.style.top = '0';
    lvRow.style.zIndex = '5';
    lvRow.style.background = '#0d131c';
    lvRow.style.padding = '4px 0';
    const sysCount = CHIPS.filter(c => c.system).length;
    const skillCount = CHIPS.filter(c => c.skillChip).length;
    const sideCount = CHIPS.filter(c => c.side).length;
    for (let lv = 1; lv <= 6; lv++) {
      const b = document.createElement('button');
      const cnt = CHIPS.filter(c => !c.system && !c.skillChip && !c.side && c.tier === lv).length;
      b.textContent = `${ROMAN[lv - 1]} ${cnt}`;
      if ((S.chipLv || 1) === lv) b.classList.add('active');
      b.onclick = () => {
        S.chipLv = lv;
        renderCodex();
        const mb = document.getElementById('modalBody');
        if (mb) mb.scrollTop = 0;
      };
      lvRow.appendChild(b);
    }
    [['技能', 'skill', skillCount], ['副作用', 'side', sideCount], ['系统', 'sys', sysCount]].forEach(it => {
      const sb = document.createElement('button');
      sb.textContent = `${it[0]} ${it[2]}`;
      if (S.chipLv === it[1]) sb.classList.add('active');
      sb.onclick = () => {
        S.chipLv = it[1];
        renderCodex();
        const mb = document.getElementById('modalBody');
        if (mb) mb.scrollTop = 0;
      };
      lvRow.appendChild(sb);
    });
    host.appendChild(lvRow);
    const tip = document.createElement('div');
    tip.className = 'desc';
    tip.style.margin = '0 0 6px';
    tip.textContent = '技能芯片镶嵌后让炮塔自动释放技能；副作用芯片有明显代价；便宜 / 模板 / 增幅在「系统」页。';
    host.appendChild(tip);
  }

  const cur = defs.find(d => d[0] === S.codexTab) || defs[0];
  let list = cur[2].slice();
  if (S.codexTab === 'chips') {
    if (S.chipLv === 'sys') list = list.filter(c => c.system);
    else if (S.chipLv === 'skill') list = list.filter(c => c.skillChip);
    else if (S.chipLv === 'side') list = list.filter(c => c.side);
    else list = list.filter(c => !c.system && !c.skillChip && !c.side && c.tier === (S.chipLv || 1));
  }
  if (S.codexTab !== 'chips' && S.codexTab !== 'devices' && S.codexTab !== 'elements' && S.codexTab !== 'allies') {
    list.sort((a, b) => (a.tier || 0) - (b.tier || 0));
  }
  const grid = document.createElement('div');
  grid.className = 'codex-grid';

  list.forEach(def => {
    /* 元素页：独立卡片 */
    if (S.codexTab === 'elements') {
      const card = document.createElement('div');
      card.className = 'codex-card';
      const prev = document.createElement('div');
      prev.className = 'prev';
      prev.appendChild(previewCanvas('element', def, 62));
      card.appendChild(prev);
      const body = document.createElement('div');
      body.className = 'card-body';
      const head = document.createElement('div');
      head.className = 'card-head';
      const nm = document.createElement('span');
      nm.className = 'card-name';
      nm.textContent = def.name;
      nm.style.color = def.color;
      head.appendChild(nm);
      const tc = document.createElement('span');
      tc.className = 'elem-tag';
      tc.textContent = '元素';
      tc.style.color = def.color;
      tc.style.borderColor = def.color;
      head.appendChild(tc);
      body.appendChild(head);
      const strong = def.strong ? ELEMENTS[def.strong] : null;
      const weak = ELEMENT_LIST.find(e => e.strong === def.key);
      body.appendChild(statLines([
        `克制 ${strong ? strong.name : '无'}`,
        `被克 ${weak ? weak.name : '无'}`
      ]));
      const desc = document.createElement('p');
      desc.className = 'desc';
      desc.textContent = def.effect;
      body.appendChild(desc);
      card.appendChild(body);
      grid.appendChild(card);
      return;
    }

    const card = document.createElement('div');
    card.className = 'codex-card';
    const prev = document.createElement('div');
    prev.className = 'prev';
    const type = S.codexTab === 'chips' ? 'chip' : S.codexTab === 'devices' ? 'device' :
      S.codexTab === 'allies' ? 'robot' :
      (S.codexTab === 'enemies' || S.codexTab === 'elites' || S.codexTab === 'bosses' || S.codexTab === 'specials') ? 'enemy' : 'tower';
    prev.appendChild(previewCanvas(type, def, 52));
    card.appendChild(prev);

    const body = document.createElement('div');
    body.className = 'card-body';
    const rarity = def.rarity || (def.boss ? 'mythic' : def.elite ? 'legendary' : 'common');
    const isEnemyTab = S.codexTab === 'enemies' || S.codexTab === 'elites' || S.codexTab === 'bosses' || S.codexTab === 'specials';
    body.appendChild(cardHead(def.name, rarity,
      S.codexTab === 'chips' ? (def.system ? '系统' : def.skillChip ? '技能' : def.side ? '副作用' : '属性')
        : S.codexTab === 'allies' ? '机械' : '',
      isEnemyTab ? def.difficulty : null,
      S.codexTab === 'towers' ? (def.elements || def.element) : isEnemyTab ? def.element : null));

    const lines = [];
    if (S.codexTab === 'towers') {
      lines.push(`造价 ${def.cost}`, `伤害 ${def.dmg}`, `攻速 ${def.rate}/s`);
      lines.push(`射程 ${def.range}`, `生命 ${def.hp}`);
      if (def.skill) lines.push(`技能 ${def.skill.name}`);
      if (def.income) lines.push(`产金 +${def.income}/s`);
      const rb = def.mechRobot && MECH_ROBOT_MAP[def.mechRobot];
      if (rb) lines.push(`专属僚机 ${rb.name}`);
    } else if (S.codexTab === 'devices') {
      lines.push(`阶 ${def.tier}/4`, `造价 ${def.cost}`, `生命 ${def.hp}`);
      if (def.reflect) lines.push(`反伤 ${def.reflect}/s`);
      if (def.regen) lines.push(`自愈 ${def.regen}/s`);
      if (def.auraSlow) lines.push(`减速 ${Math.round(def.auraSlow * 100)}%`);
      if (def.auraDps) lines.push(`光环 ${def.auraDps}/s`);
    } else if (S.codexTab === 'allies') {
      lines.push('友方机械单位', '召唤者 机械母巢');
      lines.push(`${ROBOT_TYPES[def.type].name} · ${ROBOT_TYPES[def.type].desc}`);
      if (def.attr && ROBOT_ATTRS[def.attr]) lines.push(`${ROBOT_ATTRS[def.attr].name}：${ROBOT_ATTRS[def.attr].desc}`);
      lines.push(`伤害倍率 ×${def.dmgMul}`, `持续时间 ×${def.lifeMul}`);
      lines.push('母巢稀有度越高，机器人生命与伤害越高');
    } else if (S.codexTab === 'chips') {
      lines.push(def.system ? '系统芯片' : '属性芯片');
      if (def.price) lines.push(`售价 ${def.price}`);
    } else {
      lines.push(`生命 ${def.hp}`, `速度 ${def.speed}`, `赏金 ${def.reward}`);
      if (def.armor) lines.push(`护甲 ${Math.round(def.armor * 100)}%`);
      if (def.dmg) lines.push(`拆装置 ${def.dmg}/s`);
      if (def.sabotage) lines.push(`毁塔 ${def.sabotage}/s`);
      if (def.leak) lines.push(`漏怪扣 ${def.leak}`);
      if (def.air) lines.push('空中单位 · 无视路线');
      if (def.scope && ENEMY_SCOPES[def.scope]) lines.push(`类别 ${ENEMY_SCOPES[def.scope]}`);
      if (def.special && ELITE_SPECIALS[def.special]) lines.push(ELITE_SPECIALS[def.special].name);
      if (def.skills && def.skills.length) lines.push(`技能 ${def.skills.length}`);
    }
    body.appendChild(statLines(lines));

    const desc = document.createElement('p');
    desc.className = 'desc';
    if (def.special) {
      desc.textContent = def.desc;
    } else if (def.skills && def.skills.length) {
      desc.textContent = def.skills.map(k => (BOSS_SKILLS[k] || ELITE_SKILLS[k] || {}).name || k).join(' / ');
    } else {
      desc.textContent = def.desc;
    }
    body.appendChild(desc);

    card.appendChild(body);
    grid.appendChild(card);
  });

  host.appendChild(grid);
}

/* ---------------------- 属性计算 ---------------------- */
function computeStats(def, chips) {
  const st = {
    dmg: def.dmg || 0,
    rate: def.rate || 1,
    range: def.range || 0,
    hp: def.hp || 100,
    crit: 0, eliteMul: 0, burn: 0, chipSlow: 0, cheap: 0,
    gold: 0, pierce: 0,
    slow: def.slow || 0, splash: def.splash || 0, chain: def.chain || 0,
    dot: def.dot || 0, ignoreArmor: !!def.ignoreArmor, heal: def.heal || 0,
    reflect: def.reflect || 0, regen: def.regen || 0,
    auraDps: def.auraDps || 0, auraSlow: def.auraSlow || 0,
    armorBonus: 0, dotStacks: 1, execute: false, healMul: 1,
    element: def.element || 'none',
    elements: (def.elements && def.elements.length ? def.elements.slice()
      : (def.element && def.element !== 'none' ? [def.element] : [])),
    chipSkill: null, selfDps: 0, noGold: false
  };
  (chips || []).forEach(id => {
    const c = CHIP_MAP[id];
    if (!c) return;
    const e = c.effect || {};
    if (e.allMul) {
      st.dmg *= 1 + e.allMul;
      st.rate *= 1 + e.allMul;
      st.range *= 1 + e.allMul;
      st.hp *= 1 + e.allMul;
    }
    if (e.dmgMul) st.dmg *= 1 + e.dmgMul;
    if (e.rateMul) st.rate *= 1 + e.rateMul;
    if (e.rangeMul) st.range *= 1 + e.rangeMul;
    if (e.hpMul) st.hp *= 1 + e.hpMul;
    if (e.crit) st.crit += e.crit;
    if (e.eliteMul) st.eliteMul += e.eliteMul;
    if (e.burn) st.burn += e.burn;
    if (e.slow) st.chipSlow += e.slow;
    if (e.cheap) st.cheap += e.cheap;
    if (e.splash) st.splash += e.splash;
    if (e.chainBonus) st.chain += e.chainBonus;
    if (e.dot) st.dot += e.dot;
    if (e.heal) st.heal += e.heal;
    if (e.reflect) st.reflect += e.reflect;
    if (e.regen) st.regen += e.regen;
    if (e.gold) st.gold += e.gold;
    if (e.armorPierce) st.pierce += e.armorPierce;
    if (e.element && !st.elements.includes(e.element)) st.elements.push(e.element);
    if (e.selfDps) st.selfDps += e.selfDps;
    if (e.noGold) st.noGold = true;
    if (e.skillId) st.chipSkill = e.skillId;
  });

  /* 技能被动 */
  const sk = def.skill;
  if (sk && sk.type === 'passive') {
    st.skillName = sk.name;
    if (sk.name === '破城') st.armorBonus = 0.35;
    if (sk.name === '瘟疫') st.dotStacks = 3;
    if (sk.name === '共振') st.slow = Math.max(st.slow, 0.55);
    if (sk.name === '斩首') st.execute = true;
    if (sk.name === '神圣壁垒') st.healMul = 1.6;
  }
  /* 金元素：锋利，自带破甲 */
  if (st.elements.includes('metal')) st.pierce += 0.2;
  st.hp = Math.round(st.hp);
  return st;
}

function templateCost(tpl) {
  const base = TOWER_MAP[tpl.baseId];
  return Math.max(5, Math.round((40 + tpl.chips.length * 30 + base.cost * 0.22) / 5) * 5);
}

/* ---------------------- 选择携带炮塔 ---------------------- */
/* ---------------------- 联机匹配 ---------------------- */
function openPvpMatch() {
  if (!S.cleared[124]) { toast('通关第 125 关后解锁联机对战'); return; }
  S.modal = 'pvp';
  S.pvpOpp = null;
  $('#modal').classList.remove('hidden');
  renderModal();
}

function renderPvpModal() {
  const host = $('#modalBody');
  host.innerHTML = '';
  S.previews = [];
  const tier = rankTier(S.rank);

  const info = document.createElement('div');
  info.className = 'hint';
  info.innerHTML = `排位分 <b>${S.rank}</b> · ${tier.name}段位<br>` +
    '高强度无尽模式：每局随机地图，拥有联机专属怪物。两名玩家比谁坚持得更久。<br>' +
    '对手倒下时结算：<b>(基地血量 × 剩余金币 + 排位差 × 5) ÷ 100</b> 商店金币；同段位不计排位差。';
  host.appendChild(info);

  const opt = document.createElement('label');
  opt.className = 'hint';
  opt.style.display = 'flex';
  opt.style.alignItems = 'center';
  opt.style.gap = '8px';
  const cb = document.createElement('input');
  cb.type = 'checkbox';
  cb.checked = S.pvpExpanded;
  cb.onchange = () => { S.pvpExpanded = cb.checked; };
  const cbText = document.createElement('span');
  cbText.textContent = '扩大范围：搜索所有排位分玩家（可能匹配到更强或更弱的对手）';
  opt.appendChild(cb);
  opt.appendChild(cbText);
  host.appendChild(opt);

  const btns = document.createElement('div');
  btns.className = 'ti-btns';
  const search = document.createElement('button');
  search.className = 'primary-btn';
  search.textContent = S.pvpOpp ? '重新搜索' : '搜索对手';
  search.onclick = () => {
    S.pvpOpp = makeOpponent(S.pvpExpanded);
    renderPvpModal();
  };
  btns.appendChild(search);
  host.appendChild(btns);

  if (S.pvpOpp) {
    const o = S.pvpOpp;
    const oTier = rankTier(o.rank);
    const same = oTier.name === tier.name;
    const card = document.createElement('div');
    card.className = 'hint';
    card.style.marginTop = '10px';
    card.innerHTML = `匹配到 <b style="color:#9fe6ff">${o.name}</b> · 排位分 <b>${o.rank}</b>（${oTier.name}）<br>` +
      (same ? '同段位：结算不计排位差。' :
        o.rank > S.rank ? '对手排位更高：你获胜时排位差会转为额外金币加成。' :
          '对手排位更低：你获胜时排位差会削减金币加成。');
    host.appendChild(card);

    const goBox = document.createElement('div');
    goBox.className = 'ti-btns';
    const go = document.createElement('button');
    go.className = 'primary-btn';
    go.textContent = '选择 5 座炮塔';
    go.onclick = openPvpLoadout;
    goBox.appendChild(go);
    host.appendChild(goBox);
  }
}

function openPvpLoadout() {
  if (!S.pvpOpp) { toast('先搜索对手'); return; }
  const owned = Object.keys(S.blueprints).filter(id => TOWER_MAP[id])
    .sort((a, b) => RARITY_ORDER.indexOf(TOWER_MAP[b].rarity) - RARITY_ORDER.indexOf(TOWER_MAP[a].rarity) ||
      (TOWER_MAP[b].tier || 0) - (TOWER_MAP[a].tier || 0));
  const keep = (S.loadout || []).filter(id => TOWER_MAP[id] && S.blueprints[id]).slice(0, 5);
  const draft = keep.slice();
  for (const id of owned) {
    if (draft.length >= 5) break;
    if (draft.indexOf(id) < 0) draft.push(id);
  }
  while (draft.length < 5) draft.push('');
  S.loadoutDraft = draft;
  S.pendingPvp = true;
  S.pendingLevel = 0;
  S.modal = 'pvpLoadout';
  renderModal();
}

function makePvpWaves(cfg) {
  const waves = [];
  const specials = ENDLESS_SPECIALS.map(s => s.id);
  for (let w = 1; w <= 200; w++) {
    const list = [];
    const budget = 9 + w * 2.5;
    let spent = 0, i = 0;
    while (spent < budget) {
      const id = cfg.pool[i % cfg.pool.length];
      const def = ENEMY_MAP[id];
      list.push({ id, hpScale: 1 + (w - 1) * 0.09 });
      spent += 1 + def.hp / 900;
      i++;
      if (list.length > 50) break;
    }
    if (w >= 3 && w % 3 === 0) {
      const sp = specials[Math.floor(w / 3 - 1) % specials.length];
      list.push({ id: sp, hpScale: 1 + (w - 1) * 0.06 });
    }
    waves.push(list);
  }
  return waves;
}

function startPvpBattle(ids) {
  const opp = S.pvpOpp;
  if (!opp) return;
  const w = Math.floor(Math.random() * WORLDS.length);
  const pool = WORLD_POOLS[w].map((id, k) => id + '_' + Math.max(1, 8 - (k === 0 ? 0 : 1)));
  const cfg = {
    global: -1, world: w, index: 0, name: '联机对战',
    carry: 5, waveCount: 200,
    path: PATH_TEMPLATES[Math.floor(Math.random() * PATH_TEMPLATES.length)],
    pool, tier: 8, elite: null, elites: [], boss: null,
    pvp: true, seed: Date.now()
  };
  closeModal();
  S.loadout = ids.slice();
  S.loadoutDevices = [];
  S.loadoutTemplates = [];
  S.pendingPvp = false;
  loadLevel(0, false, cfg);
  S.pvp = {
    opp,
    t: 0,
    target: Math.round(85 + opp.rank / 25 + Math.random() * 45),
    over: false
  };
  showScreen('battle');
  renderTop();
  toast(`联机对战：对手 ${opp.name}（${opp.tier} ${opp.rank} 分）`);
}

/* ---------------------- 选塔 ---------------------- */
function openLoadout(idx, elite) {
  S.pendingPvp = false;
  S.pendingLevel = idx;
  S.pendingElite = !!elite;
  const cfg = LEVELS[idx];
  const owned = Object.keys(S.blueprints).filter(id => TOWER_MAP[id])
    .sort((a, b) => RARITY_ORDER.indexOf(TOWER_MAP[b].rarity) - RARITY_ORDER.indexOf(TOWER_MAP[a].rarity) ||
      (TOWER_MAP[b].tier || 0) - (TOWER_MAP[a].tier || 0));
  const keep = (S.loadout || []).filter(id => TOWER_MAP[id] && S.blueprints[id]);
  const draft = keep.slice(0, cfg.carry);
  while (draft.length < cfg.carry) draft.push('');
  const avail = owned.filter(id => draft.indexOf(id) < 0);
  for (let i = 0; i < draft.length; i++) {
    if (!draft[i] && avail.length) draft[i] = avail.shift();
  }
  S.loadoutDraft = draft;
  S.loadoutDevices = (S.loadoutDevices || []).filter(id => DEVICE_MAP[id] && S.blueprints[id]).slice(0, 2);
  while (S.loadoutDevices.length < 2) S.loadoutDevices.push('');
  S.loadoutTemplates = (S.loadoutTemplates || []).filter(nm => S.templates.some(t => t.name === nm)).slice(0, 2);
  while (S.loadoutTemplates.length < 2) S.loadoutTemplates.push('');
  S.modal = 'loadout';
  $('#modal').classList.remove('hidden');
  renderModal();
}

function renderLoadout() {
  const host = $('#modalBody');
  host.innerHTML = '';
  S.previews = [];
  const g = S.pendingLevel;
  const cfg = S.pendingPvp ? { carry: 5, pvp: true, boss: false, waveCount: '无尽' } : LEVELS[g];
  const draft = S.loadoutDraft;

  const hint = document.createElement('div');
  hint.className = 'hint';
  hint.textContent = S.pendingPvp
    ? `联机对战 · 对手 ${S.pvpOpp ? S.pvpOpp.name + '（' + S.pvpOpp.tier + ' ' + S.pvpOpp.rank + ' 分）' : ''} · 只能携带 5 种炮塔 · 随机高难地图 · 无尽波次`
    : `第 ${g + 1} 关 · ${cfg.boss ? 'BOSS 关' : cfg.waveCount + ' 波'} · 可携带 ${cfg.carry} 种炮塔、2 种装置、2 座自研炮塔` +
      (S.pendingElite ? ' · 精英模式' : '') + '。未携带的装置与自研炮塔无法在关内建造。';
  host.appendChild(hint);

  /* 本关怪物与特殊能力预览 */
  const mp = document.createElement('div');
  mp.className = 'monster-preview';
  if (S.pendingPvp) {
    mp.innerHTML = '<b>本局随机世界池</b><br>' + ENDLESS_SPECIALS.map(d => `<b>${d.name}</b>：${d.desc}`).join('<br>');
  } else {
    const plan = makeWaves(cfg);
    const seen = new Set();
    const lines = [];
    plan.forEach(w => w.forEach(it => {
      if (seen.has(it.id)) return;
      seen.add(it.id);
      const d = ENEMY_MAP[it.id];
      if (!d) return;
      const tag = d.boss ? 'BOSS' : d.kind === 'elite' ? '精英' :
        (ENEMY_SCOPES[d.scope] || '普通');
      const sp = d.special && ELITE_SPECIALS[d.special] ? ` · ${ELITE_SPECIALS[d.special].name}` : '';
      const sk = d.boss && d.skills ? ` · ${d.skills.map(k => (BOSS_SKILLS[k] || {}).name || k).join(' / ')}` : '';
      lines.push(`<b>${d.name}</b>（${tag}）${sp}${sk}：${d.desc}`);
    }));
    mp.innerHTML = `<b>本关怪物 ${lines.length} 种</b><br>` + lines.join('<br>');
  }
  host.appendChild(mp);

  const search = document.createElement('input');
  search.className = 'search-input';
  search.placeholder = '搜索炮塔名称…';
  host.appendChild(search);

  const rowHost = document.createElement('div');
  host.appendChild(rowHost);

  const owned = Object.keys(S.blueprints).filter(id => TOWER_MAP[id])
    .sort((a, b) => RARITY_ORDER.indexOf(TOWER_MAP[b].rarity) - RARITY_ORDER.indexOf(TOWER_MAP[a].rarity) ||
      (TOWER_MAP[b].tier || 0) - (TOWER_MAP[a].tier || 0));

  function fill() {
    const q = search.value.trim();
    rowHost.innerHTML = '';
    for (let i = 0; i < cfg.carry; i++) {
      const row = document.createElement('div');
      row.className = 'load-row';
      const tag = document.createElement('em');
      tag.textContent = i + 1;
      row.appendChild(tag);
      const sl = document.createElement('select');
      const empty = document.createElement('option');
      empty.value = '';
      empty.textContent = '— 空 —';
      sl.appendChild(empty);
      let kept = false;
      owned.forEach(id => {
        const def = TOWER_MAP[id];
        if (id === draft[i]) kept = true;
        if (q && nameOf(def).indexOf(q) < 0) return;
        const o = document.createElement('option');
        o.value = id;
        o.textContent = `${nameOf(def)}（${RARITY[def.rarity].name}）`;
        sl.appendChild(o);
      });
      /* 已选但被搜索过滤掉的炮塔也要保留在列表里 */
      if (draft[i] && !kept) {
        const def = TOWER_MAP[draft[i]];
        if (def) {
          const o = document.createElement('option');
          o.value = draft[i];
          o.textContent = `${nameOf(def)}（${RARITY[def.rarity].name}）`;
          sl.appendChild(o);
        }
      }
      sl.value = draft[i] || '';
      sl.onchange = () => {
        draft[i] = sl.value;
        for (let j = 0; j < draft.length; j++) {
          if (j !== i && draft[j] === sl.value) draft[j] = '';
        }
        fill();
      };
      row.appendChild(sl);
      rowHost.appendChild(row);
    }

    /* 装置与自研炮塔：同样必须携带后才能使用 */
    if (!S.pendingPvp) {
      const addPick = (tagText, val, opts, onChange) => {
        const row = document.createElement('div');
        row.className = 'load-row';
        const tag = document.createElement('em');
        tag.textContent = tagText;
        row.appendChild(tag);
        const sl = document.createElement('select');
        const empty = document.createElement('option');
        empty.value = '';
        empty.textContent = '— 不携带 —';
        sl.appendChild(empty);
        opts.forEach(o => {
          const op = document.createElement('option');
          op.value = o.v;
          op.textContent = o.label;
          sl.appendChild(op);
        });
        sl.value = val || '';
        sl.onchange = () => onChange(sl.value);
        row.appendChild(sl);
        rowHost.appendChild(row);
      };
      const devs = Object.keys(S.blueprints).filter(id => DEVICE_MAP[id])
        .filter(id => !q || DEVICE_MAP[id].name.indexOf(q) >= 0)
        .map(id => ({ v: id, label: `${DEVICE_MAP[id].name}（装置）` }));
      const tpls = S.templates
        .filter(t => !q || t.name.indexOf(q) >= 0)
        .map(t => ({ v: t.name, label: `${t.name}（自研）` }));
      for (let i = 0; i < 2; i++) {
        addPick('装' + (i + 1), S.loadoutDevices[i], devs, v => {
          S.loadoutDevices[i] = v;
          for (let j = 0; j < 2; j++) if (j !== i && S.loadoutDevices[j] === v) S.loadoutDevices[j] = '';
          fill();
        });
      }
      for (let i = 0; i < 2; i++) {
        addPick('研' + (i + 1), S.loadoutTemplates[i], tpls, v => {
          S.loadoutTemplates[i] = v;
          for (let j = 0; j < 2; j++) if (j !== i && S.loadoutTemplates[j] === v) S.loadoutTemplates[j] = '';
          fill();
        });
      }
    }
  }
  fill();
  search.oninput = fill;

  const btns = document.createElement('div');
  btns.className = 'ti-btns';
  const go = document.createElement('button');
  go.className = 'primary-btn';
  go.textContent = '开始战斗';
  go.onclick = () => {
    const ids = draft.filter(Boolean);
    if (!ids.length && owned.length) { toast('至少选择一种炮塔'); return; }
    if (S.pendingPvp) {
      const need = Math.min(5, owned.length);
      if (ids.length < need) { toast(`联机对战需要选满 ${need} 座炮塔`); return; }
      closeModal();
      startPvpBattle(ids);
      return;
    }
    closeModal();
    startLevel(g, S.pendingElite, ids);
  };
  btns.appendChild(go);
  const clear = document.createElement('button');
  clear.textContent = '清空';
  clear.onclick = () => {
    for (let i = 0; i < draft.length; i++) draft[i] = '';
    fill();
  };
  btns.appendChild(clear);
  host.appendChild(btns);
}

/* ---------------------- 进入 / 加载关卡 ---------------------- */
function startLevel(idx, elite, loadout) {
  if (idx >= S.unlocked) { toast('先通关前面的关卡'); return; }
  closeModal();
  S.levelIndex = idx;
  S.loadout = loadout && loadout.length ? loadout.slice() : null;
  loadLevel(idx, elite);
  showScreen('battle');
  toast(`第 ${idx + 1} 关　${S.eliteMode ? '精英模式　' : ''}携带上限 ${S.cfg.carry} 种`);
}

function loadLevel(idx, elite, customCfg) {
  const cfg = customCfg || LEVELS[idx];
  S.levelIndex = idx;
  S.cfg = cfg;
  S.pvp = null;
  S.tookDamage = false;
  S.eliteMode = !!elite && idx >= 100;
  S.eliteSpawn = 0;
  $('#screen-battle').classList.toggle('elite-run', S.eliteMode);
  S.lives = S.maxLives;
  const bs = $('#buildSearch');
  if (bs) bs.value = '';
  /* 局内起始金币：与商店金币完全分开；联机模式给更高启动资金 */
  S.battleGold = customCfg && cfg.pvp ? 260 : 120 + cfg.world * 80;
  S.wave = 0;
  S.wavePlan = customCfg && cfg.pvp ? makePvpWaves(cfg) : makeWaves(cfg);
  S.nextWaveT = 5;
  S.waveActive = false;
  S.waveQueue = [];
  S.spawnTimer = 0;
  S.towers = [];
  S.enemies = [];
  S.shots = [];
  S.beams = [];
  S.particles = [];
  S.fx = [];
  S.waves = [];
  S.allies = [];
  S.usedKinds = new Set();
  S.buildSel = null;
  S.selected = null;
  S.state = 'playing';
  S.paused = false;
  const pauseBtn = $('#btnPause');
  if (pauseBtn) pauseBtn.textContent = '暂停';
  const pauseTag = $('#pauseTag');
  if (pauseTag) pauseTag.classList.add('hidden');
  S.forgeBase = '';
  S.forgeChips = [];
  S.forgeName = '';
  $('#overlay').classList.add('hidden');
  hideTowerInfo();

  buildPath(cfg.path);
  S.terrain = buildTerrain(S.pathCells, S.pathSet, WORLDS[cfg.world].theme);
  if (!S.shop.length) rollShop();
  placeStarterTowers();
  genObstacles(cfg);
  renderBuild();
  renderTop();
  fitCanvas();
}

function buildPath(wp) {
  const cells = [];
  for (let i = 0; i < wp.length - 1; i++) {
    let x = wp[i][0], y = wp[i][1];
    const x2 = wp[i + 1][0], y2 = wp[i + 1][1];
    const dx = Math.sign(x2 - x), dy = Math.sign(y2 - y);
    while (x !== x2 || y !== y2) {
      cells.push({ x, y });
      x += dx;
      y += dy;
    }
  }
  cells.push({ x: wp[wp.length - 1][0], y: wp[wp.length - 1][1] });

  S.pathCells = cells;
  S.pathSet = new Set(cells.map(c => c.x + ',' + c.y));
  S.points = cells.map(c => ({ x: c.x * CELL + CELL / 2, y: c.y * CELL + CELL / 2 }));
  S.cum = [0];
  for (let i = 1; i < S.points.length; i++) {
    S.cum.push(S.cum[i - 1] + Math.hypot(
      S.points[i].x - S.points[i - 1].x,
      S.points[i].y - S.points[i - 1].y
    ));
  }
  S.totalLen = S.cum[S.cum.length - 1];
}

/* 障碍物：占据格子、阻挡建造，被炮塔打掉后给金币（保卫萝卜式） */
const OBSTACLE_NAMES = { rock: '岩石', crystal: '晶簇', ruin: '遗迹' };

function genObstacles(cfg) {
  S.obstacles = [];
  const n = 4 + (cfg.global % 5) + cfg.world;
  let seed = 9973 + cfg.global * 137;
  const rnd = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
  const types = ['rock', 'crystal', 'ruin'];
  let guard = 0;
  while (S.obstacles.length < n && guard++ < 600) {
    const x = 1 + Math.floor(rnd() * (COLS - 2));
    const y = 1 + Math.floor(rnd() * (ROWS - 2));
    if (S.pathSet.has(x + ',' + y)) continue;
    if (!pathAdjacent({ x, y })) continue;
    if (towerAtCell({ x, y })) continue;
    if (S.obstacles.some(o => o.cell.x === x && o.cell.y === y)) continue;
    const start = S.pathCells[0], end = S.pathCells[S.pathCells.length - 1];
    if (Math.abs(x - start.x) + Math.abs(y - start.y) < 3) continue;
    if (Math.abs(x - end.x) + Math.abs(y - end.y) < 3) continue;
    const hp = Math.round((120 + cfg.global * 7) * (1 + cfg.world * 0.12));
    S.obstacles.push({
      id: 'ob' + S.obstacles.length, isObstacle: true,
      type: types[(cfg.global + guard) % 3],
      cell: { x, y }, x: x * CELL + CELL / 2, y: y * CELL + CELL / 2,
      hp, maxHp: hp, gold: 30 + cfg.global * 2,
      dead: false, flash: 0
    });
  }
}

function drawObstacles() {
  S.obstacles.forEach(o => {
    ctx.save();
    ctx.translate(o.x, o.y + CELL * 0.18);
    drawObstacleArt(ctx, o.type, CELL * 1.5, S.time, o.hp / o.maxHp, o.flash);
    ctx.restore();
    if (o.hp < o.maxHp) {
      const w = CELL * 0.72, h = 4;
      const bx = o.x - w / 2, by = o.y + CELL * 0.34;
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(bx, by, w, h);
      ctx.fillStyle = '#ffb347';
      ctx.fillRect(bx, by, w * Math.max(0, o.hp / o.maxHp), h);
    }
  });
}

/* 开局赠送见习箭塔（免费），保证 0 金币也能开打 */
function placeStarterTowers() {
  const def = TOWER_MAP.arrow_1;
  const fractions = [0.18, 0.55];
  fractions.forEach(f => {
    const center = Math.floor(S.pathCells.length * f);
    let best = null, bestScore = -1;
    for (let i = Math.max(3, center - 5); i <= Math.min(S.pathCells.length - 4, center + 5); i++) {
      const p = S.pathCells[i];
      const around = [
        { x: p.x + 1, y: p.y }, { x: p.x - 1, y: p.y },
        { x: p.x, y: p.y + 1 }, { x: p.x, y: p.y - 1 }
      ];
      around.forEach(c => {
        if (c.x < 0 || c.y < 0 || c.x >= COLS || c.y >= ROWS) return;
        if (S.pathSet.has(c.x + ',' + c.y)) return;
        if (towerAtCell(c)) return;
        let score = 0;
        for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
          if (S.pathSet.has((c.x + dx) + ',' + (c.y + dy))) score++;
        }
        if (score > bestScore) { bestScore = score; best = c; }
      });
    }
    if (!best) return;
    const stats = computeStats(def, []);
    S.towers.push({
      def, kind: 'tower', cell: { x: best.x, y: best.y },
      x: best.x * CELL + CELL / 2, y: best.y * CELL + CELL / 2,
      hp: stats.hp, maxHp: stats.hp, stats, chips: [],
      name: nameOf(def), cd: 0, cost: 0, free: true, skillCd: 3, stunT: 0
    });
    S.usedKinds.add('arrow_1');
  });
}

/* ---------------------- 建造 ---------------------- */
function cellFromEvent(e) {
  const rect = canvas.getBoundingClientRect();
  const x = (e.clientX - rect.left) * (canvas.width / rect.width);
  const y = (e.clientY - rect.top) * (canvas.height / rect.height);
  const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL);
  if (cx < 0 || cy < 0 || cx >= COLS || cy >= ROWS) return null;
  return { x: cx, y: cy };
}

function towerAtCell(cell) {
  return S.towers.find(t => t.cell.x === cell.x && t.cell.y === cell.y);
}

function selectBuild(sel) {
  if (S.buildSel &&
    S.buildSel.kind === sel.kind && S.buildSel.id === sel.id && S.buildSel.name === sel.name) {
    S.buildSel = null;
  } else {
    S.buildSel = sel;
    S.selected = null;
    hideTowerInfo();
  }
  renderBuild();
}

function buildSelectionDef(sel) {
  if (!sel) return null;
  if (sel.kind === 'template') {
    const tpl = S.templates.find(t => t.name === sel.name);
    return tpl ? { def: TOWER_MAP[tpl.baseId], chips: tpl.chips, cost: templateCost(tpl) } : null;
  }
  if (sel.kind === 'device') {
    const def = DEVICE_MAP[sel.id];
    return def ? { def, chips: [], cost: def.cost } : null;
  }
  const def = TOWER_MAP[sel.id];
  return def ? { def, chips: [], cost: def.cost } : null;
}

/* 判断格子是否紧邻路线 */
function pathAdjacent(cell) {
  for (let dx = -1; dx <= 1; dx++) {
    for (let dy = -1; dy <= 1; dy++) {
      if (!dx && !dy) continue;
      if (S.pathSet.has((cell.x + dx) + ',' + (cell.y + dy))) return true;
    }
  }
  return false;
}

function tryBuild(cell) {
  const sel = S.buildSel;
  if (!sel) return;
  const info = buildSelectionDef(sel);
  if (!info) return;
  const onPath = S.pathSet.has(cell.x + ',' + cell.y);
  if (towerAtCell(cell)) { toast('这个格子已经有建筑了'); return; }
  const ob = S.obstacles.find(o => o.cell.x === cell.x && o.cell.y === cell.y);
  if (ob) { toast(`${OBSTACLE_NAMES[ob.type]}挡住了这里，让附近炮塔打掉它（剩余 ${Math.round(ob.hp)}）`); return; }
  if (sel.kind === 'device' && !onPath) { toast('装置只能放在路径格上'); return; }
  if (sel.kind !== 'device' && onPath) { toast('炮塔不能放在路径上'); return; }
  /* 机械母巢只能贴着路线建造 */
  if (sel.kind !== 'device' && info.def.elements && info.def.elements.includes('mech') && !pathAdjacent(cell)) {
    toast('机械母巢只能建在路线旁的格子'); return;
  }

  if (sel.kind === 'device') {
    const idx = S.pathCells.findIndex(c => c.x === cell.x && c.y === cell.y);
    if (idx < 2 || idx > S.pathCells.length - 3) { toast('离入口或终点太近，换一格'); return; }
  }

  const kindKey = sel.kind === 'template' ? 'tpl:' + sel.name : sel.id;
  if (sel.kind !== 'device' && !S.usedKinds.has(kindKey) && S.usedKinds.size >= S.cfg.carry) {
    toast(`本关携带上限 ${S.cfg.carry} 种炮塔，已满`); return;
  }
  if (S.battleGold < info.cost) { toast('局内金币不足'); return; }

  S.battleGold -= info.cost;
  if (sel.kind !== 'device') S.usedKinds.add(kindKey);

  const stats = computeStats(info.def, info.chips);
  const t = {
    def: info.def,
    kind: sel.kind === 'device' ? 'device' : 'tower',
    cell: { x: cell.x, y: cell.y },
    x: cell.x * CELL + CELL / 2,
    y: cell.y * CELL + CELL / 2,
    hp: stats.hp, maxHp: stats.hp, stats, chips: info.chips.slice(),
    name: sel.kind === 'template' ? sel.name : nameOf(info.def),
    element: stats.element, chipSkill: stats.chipSkill, chipCd: 2,
    cd: 0, cost: info.cost, skillCd: 3, stunT: 0, blindT: 0
  };
  S.towers.push(t);
  addBurst(t.x, t.y, RARITY[info.def.rarity].color, 10);
  if (window.SFX) SFX.play('plant', .38);
  saveGame();
  renderBuild();
  renderTop();
  if (S.selected) { S.selected = t; }
}

/* ---------------------- 改名 ---------------------- */
function askName(title, value, cb) {
  S.modal = 'rename';
  $('#modal').classList.remove('hidden');
  $('#modalTitle').textContent = title;
  $('#modalGold').textContent = '';
  const host = $('#modalBody');
  host.innerHTML = '';
  const hint = document.createElement('div');
  hint.className = 'hint';
  hint.textContent = '输入新名字（最多 12 个字符），留空则恢复默认。';
  host.appendChild(hint);

  const row = document.createElement('div');
  row.className = 'forge-row';
  const label = document.createElement('label');
  label.textContent = '名称';
  const input = document.createElement('input');
  input.type = 'text';
  input.maxLength = 12;
  input.value = value || '';
  row.appendChild(label);
  row.appendChild(input);
  host.appendChild(row);

  const btns = document.createElement('div');
  btns.className = 'ti-btns';
  const ok = document.createElement('button');
  ok.className = 'primary';
  ok.textContent = '确定';
  const cancel = document.createElement('button');
  cancel.className = 'ghost';
  cancel.textContent = '取消';
  btns.appendChild(ok);
  btns.appendChild(cancel);
  host.appendChild(btns);

  const commit = () => {
    cb(input.value.trim());
    closeModal();
  };
  ok.onclick = commit;
  cancel.onclick = closeModal;
  input.onkeydown = e => {
    if (e.key === 'Enter') commit();
    if (e.key === 'Escape') closeModal();
  };
  input.focus();
  input.select();
}

/* ---------------------- 建造栏 ---------------------- */
function renderBuild() {
  const host = $('#buildList');
  if (!host) return;
  host.innerHTML = '';
  S.previews = [];
  const carry = S.cfg ? S.cfg.carry : 0;
  $('#buildHint').textContent = `携带 ${S.usedKinds.size}/${carry}`;

  const entries = [];
  Object.keys(S.blueprints).forEach(id => {
    if (TOWER_MAP[id]) {
      if (S.loadout && S.loadout.length && S.loadout.indexOf(id) < 0) return;
      entries.push({ kind: 'tower', def: TOWER_MAP[id], key: 'bp:' + id });
    } else if (DEVICE_MAP[id]) {
      if (S.loadoutDevices && S.loadoutDevices.indexOf(id) < 0) return;
      entries.push({ kind: 'device', def: DEVICE_MAP[id], key: 'bp:' + id });
    }
  });
  entries.sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === 'tower' ? -1 : 1;
    const ta = a.def.tier || 0, tb = b.def.tier || 0;
    if (ta !== tb) return ta - tb;
    return RARITY_ORDER.indexOf(a.def.rarity) - RARITY_ORDER.indexOf(b.def.rarity);
  });
  S.templates.forEach(tpl => {
    if (S.loadoutTemplates && S.loadoutTemplates.indexOf(tpl.name) < 0) return;
    entries.push({ kind: 'template', name: tpl.name, tpl, def: TOWER_MAP[tpl.baseId] });
  });

  const searchEl = $('#buildSearch');
  const q = (searchEl && searchEl.value ? searchEl.value : '').trim();
  let show = entries;
  if (q) {
    show = entries.filter(en => {
      const nm = en.kind === 'template' ? en.name : nameOf(en.def);
      const tag = en.kind === 'device' ? '装置' : en.kind === 'template' ? '自研' : '炮塔';
      return nm.indexOf(q) >= 0 || tag.indexOf(q) >= 0 || RARITY[en.def.rarity].name.indexOf(q) >= 0;
    });
  }

  if (!show.length) {
    const empty = document.createElement('div');
    empty.className = 'empty';
    empty.textContent = q ? '没有匹配的建造项。' : '还没有蓝图，去商店购买。';
    host.appendChild(empty);
    return;
  }

  show.forEach(en => {
    const card = document.createElement('div');
    card.className = 'card';
    const selected = S.buildSel && S.buildSel.kind === en.kind &&
      (en.kind === 'template' ? S.buildSel.name === en.name : S.buildSel.id === en.def.id);
    if (selected) card.classList.add('active');

    const prev = document.createElement('div');
    prev.className = 'prev';
    prev.appendChild(previewCanvas(en.kind === 'device' ? 'device' : 'tower', en.def, 44));
    card.appendChild(prev);

    const info = document.createElement('div');
    info.className = 'card-body';
    const displayName = en.kind === 'template' ? en.name : nameOf(en.def);
    info.appendChild(cardHead(displayName, en.def.rarity,
      en.kind === 'device' ? '装置' : en.kind === 'template' ? '自研' : '炮塔',
      null, en.kind === 'device' ? null : (en.def.elements || en.def.element)));

    let cost, lines;
    if (en.kind === 'template') {
      cost = templateCost(en.tpl);
      lines = [`造价 ${cost}`, `芯片 ${en.tpl.chips.length}/5`];
    } else if (en.kind === 'device') {
      cost = en.def.cost;
      lines = [`造价 ${cost}`, `生命 ${en.def.hp}`];
    } else {
      cost = en.def.cost;
      lines = [`造价 ${cost}`, `伤 ${Math.round(en.def.dmg)} · 速 ${en.def.rate} · 程 ${en.def.range}`];
    }
    if (en.def.skill) lines.push(`技能 ${en.def.skill.name}`);
    info.appendChild(statLines(lines));

    if (en.kind !== 'device') {
      const key = en.kind === 'template' ? 'tpl:' + en.name : en.def.id;
      if (!S.usedKinds.has(key) && S.usedKinds.size >= carry) card.classList.add('dim');
    }

    const btn = document.createElement('button');
    btn.className = 'build-btn';
    btn.textContent = selected ? '取消选择' : '选择建造';
    btn.onclick = () => selectBuild(en.kind === 'template'
      ? { kind: 'template', name: en.name }
      : { kind: en.kind, id: en.def.id });
    info.appendChild(btn);

    if (en.kind !== 'template') {
      const rb = document.createElement('button');
      rb.className = 'rename-btn';
      rb.textContent = '✎';
      rb.title = '给这个炮塔 / 装置取名字';
      rb.onclick = ev => {
        ev.stopPropagation();
        askName('命名：' + (en.def.name), S.names['bp:' + en.def.id] || '', v => {
          if (v) S.names['bp:' + en.def.id] = v;
          else delete S.names['bp:' + en.def.id];
          saveGame();
          renderBuild();
          renderHome();
        });
      };
      info.appendChild(rb);
    }

    card.appendChild(info);
    host.appendChild(card);
  });
}

/* ---------------------- 波次 ---------------------- */
function startWave() {
  if (S.screen !== 'battle' || S.state !== 'playing') return;
  if (S.waveActive) { toast('本波还在进行中'); return; }
  if (S.wave >= S.wavePlan.length) return;
  S.wave++;
  S.waveQueue = S.wavePlan[S.wave - 1].slice();
  S.waveActive = true;
  S.nextWaveT = 0;
  S.spawnTimer = 0;
  if (window.SFX) SFX.play('wave', .4);
  toast(`第 ${S.wave} 波来袭`);
  renderTop();
}

function bossHp() { return Math.round(2800 + S.levelIndex * 300); }
function eliteHp() { return Math.round(650 + S.levelIndex * 115); }

function spawnEnemy(defId, hpScale, startDist, raw) {
  let def = ENEMY_MAP[defId];
  if (!def) return;
  /* 精英模式：除 BOSS 与召唤物外全部替换成精英 */
  if (S.eliteMode && !raw && !def.elite && !def.boss) {
    const w = S.cfg.world;
    const unlock = Math.min(12, 3 + Math.floor(S.cfg.index / 10));
    def = ELITES[w * 12 + ((S.eliteSpawn++ * 5 + S.levelIndex * 3) % unlock)];
  }
  if (def.boss && S.cfg && S.cfg.world === 4) {
    def = Object.assign({}, def, {
      skills: def.skills.concat(['starfall', 'startow', 'starshield']),
      star: true
    });
  }
  let hp = Math.round(def.hp * (hpScale || 1));
  let reward = Math.round(def.reward * (1 + S.levelIndex * 0.02));
  if (def.boss) {
    hp = bossHp();
    reward = 320 + S.levelIndex * 42;
    if (window.SFX) {
      const now = performance.now();
      if (now - (spawnEnemy._bossT || 0) > 2500) { spawnEnemy._bossT = now; SFX.play('boss', .45); }
    }
  } else if (def.elite) {
    hp = eliteHp();
    reward = Math.round(110 + S.levelIndex * 26);
  }
  const e = {
    uid: S.uid++,
    def, hp, maxHp: hp, dist: startDist || 0,
    x: S.points[0].x, y: S.points[0].y - (def.air ? 18 : 0),
    air: !!def.air,
    speed: def.speed, slowT: 0, slowMul: 0, totemT: 0,
    dot: [], sabCd: 1.4, skillCd: 2.2 + Math.random() * 3.5, skillIdx: 0,
    shieldT: 0, auraT: 0, enraged: false,
    stunT: 0, burnT: 0, burnDps: 0, bleedT: 0, bleedDps: 0,
    shockT: 0, shockDps: 0, shockTick: 0, blindT: 0, dazeT: 0,
    regenPerSec: 0, phase2: false,
    special: def.special || null, immuneT: 0,
    specialCd: 1.2 + Math.random() * 2,
    dead: false, seed: Math.random() * 10, reward, dir: 1
  };
  if (!e.air) setPos(e);
  S.enemies.push(e);
}

function spawnNext() {
  const sp = S.waveQueue.shift();
  if (!sp) return;
  spawnEnemy(sp.id, sp.hpScale, 0);
}

function setPos(e) {
  const d = Math.max(0, Math.min(S.totalLen, e.dist));
  let i = 1;
  while (i < S.cum.length - 1 && S.cum[i] < d) i++;
  const a = S.points[i - 1], b = S.points[i];
  const segLen = S.cum[i] - S.cum[i - 1];
  const f = segLen > 0 ? (d - S.cum[i - 1]) / segLen : 0;
  e.x = a.x + (b.x - a.x) * f;
  e.y = a.y + (b.y - a.y) * f;
  e.dir = b.x >= a.x ? 1 : -1;
}

function nextCellIndex(dist) {
  for (let i = 0; i < S.cum.length; i++) {
    if (S.cum[i] > dist + 6) return i;
  }
  return -1;
}

function killEnemy(e, src) {
  if (e.dead) return;
  e.dead = true;
  const bonus = src && src.stats && src.stats.gold ? src.stats.gold : 0;
  const gain = src && src.stats && src.stats.noGold ? 0 : Math.round(e.reward * (1 + bonus));
  S.battleGold += gain;
  addBurst(e.x, e.y, e.def.color || '#fff', e.def.elite ? 18 : 6);
  if (window.SFX) {
    if (e.def.elite || e.def.boss) SFX.play('boom', .42);
    else {
      const now = performance.now();
      if (now - (killEnemy._t || 0) > 90) { killEnemy._t = now; SFX.play('pop', .1, .9 + Math.random() * .3); }
    }
  }
  addText(e.x, e.y - 16, '+' + gain, '#ffd166');
}

function leakEnemy(e) {
  if (e.dead) return;
  e.dead = true;
  S.tookDamage = true;
  const loss = Math.max(1, Math.round((e.def.leak || 1) * 0.4));
  S.lives -= loss;
  if (window.SFX) SFX.play('alarm', .35);
  addBurst(e.x, e.y, '#ff4d6d', 14);
  addText(e.x, e.y - 16, '-' + loss + ' 生命', '#ff4d6d');
  if (S.lives <= 0) {
    S.lives = 0;
    gameOver();
  }
}

function damageEnemy(e, amount, src) {
  if (!e || e.dead) return;
  /* 精英“开挂”能力：相位免疫 / 残影闪避 */
  if (e.immuneT > 0) {
    if (Math.random() < 0.12) addText(e.x, e.y - 16, '免疫', '#ffe08a');
    return;
  }
  if (e.special === 'dodge' && Math.random() < 0.25) {
    addText(e.x, e.y - 16, '闪避', '#9fe6ff');
    addFx('ring', e.x, e.y, { color: '#9fe6ff', r: 16, w: 1.5, life: 0.2 });
    return;
  }
  const st = src && src.stats ? src.stats : null;
  const ignore = st ? st.ignoreArmor : false;
  const pierce = st ? (st.pierce || 0) : 0;
  const armor = ignore ? 0 : Math.max(0, (e.def.armor || 0) * (1 - pierce));
  let mul = 1;
  if (st && st.armorBonus && (e.def.armor || 0) > 0) mul += st.armorBonus;
  if (st && st.elements && st.elements.length && e.def.element) {
    let adv = 0, weak = 0;
    const def2 = ELEMENTS[e.def.element];
    for (const key of st.elements) {
      const atk = ELEMENTS[key];
      if (!atk || !atk.strong) continue;
      if (atk.strong === e.def.element) adv++;
      if (def2 && def2.strong === key) weak++;
    }
    if (adv) mul *= Math.pow(1.3, adv);
    if (weak) mul *= Math.pow(0.8, weak);
  }
  if (e.shieldT > 0) mul *= e.def.boss ? 0.4 : 0.5;
  e.hp -= amount * (1 - armor) * mul;
  if (e.hp <= 0) killEnemy(e, src);
}

/* ---------------------- 状态效果 ---------------------- */
function applyStatus(e, type, power) {
  if (!type) return;
  if (type === 'burn') {
    e.burnT = Math.max(e.burnT, 3.5);
    e.burnDps = Math.max(e.burnDps, power);
    addFx('lava', e.x, e.y, { color: '#ff7a3d', r: 9, life: 0.3 });
  } else if (type === 'shock') {
    e.shockT = Math.max(e.shockT, 3);
    e.shockDps = Math.max(e.shockDps, power);
    e.stunT = Math.max(e.stunT, 0.35);
    addFx('bolt', e.x, e.y, { color: '#9fd8ff', life: 0.26 });
  } else if (type === 'blind') {
    e.blindT = Math.max(e.blindT, power);
    e.dazeT = Math.max(e.dazeT, 0.8);
    addFx('ring', e.x, e.y, { color: '#ffe066', r: 22, w: 3, life: 0.32 });
  } else if (type === 'bleed') {
    e.bleedT = Math.max(e.bleedT, 4);
    e.bleedDps = Math.max(e.bleedDps, power);
    addFx('slash', e.x, e.y, { color: '#ff4d6d', r: 16, life: 0.24 });
  } else if (type === 'slow') {
    e.slowT = Math.max(e.slowT, 3);
    e.slowMul = Math.max(e.slowMul, 0.45);
  }
}

function trapBurst(t) {
  const ef = t.def.effect;
  if (ef === 'burn') {
    addFx('nova', t.x, t.y, { color: '#ff7a3d', r: 1.7 * CELL, life: 0.5 });
    addFx('ring', t.x, t.y, { color: '#ffb45e', r: 1.7 * CELL, w: 4, life: 0.45 });
  } else if (ef === 'shock') {
    addFx('bolt', t.x, t.y, { color: '#9fd8ff', life: 0.3 });
    addFx('ring', t.x, t.y, { color: '#8fd6ff', r: 1.7 * CELL, w: 3, life: 0.45 });
  } else if (ef === 'blind') {
    addFx('nova', t.x, t.y, { color: '#ffe066', r: 2 * CELL, life: 0.45 });
  } else if (ef === 'bleed') {
    addFx('ring', t.x, t.y, { color: '#ff4d6d', r: 1.6 * CELL, w: 3, life: 0.45 });
  }
}

function enemySabotage(e, dt) {
  if (!e.def.sabotage) return;
  if (e.dazeT > 0) return;
  e.sabCd -= dt;
  if (e.sabCd > 0) return;
  e.sabCd = 1.8;
  const targets = S.towers.filter(t => t.kind === 'tower' && dist2(t, e) < Math.pow(2.4 * CELL, 2));
  if (!targets.length) return;
  const t = targets[Math.floor(Math.random() * targets.length)];
  t.hp -= e.def.sabotage * 1.8 * (e.blindT > 0 ? 0.3 : 1);
  S.beams.push({ x1: e.x, y1: e.y, x2: t.x, y2: t.y, life: 0.18, max: 0.18, color: '#ff5da2', w: 2.5 });
  /* 反伤芯片：侵蚀炮塔的敌人会被炮塔外骨骼弹伤 */
  const reflect = (t.stats && t.stats.reflect) || 0;
  if (reflect > 0 && !e.dead) {
    damageEnemy(e, reflect * 1.8, t);
    addFx('ring', e.x, e.y, { color: '#d8a15a', r: 16, w: 2, life: 0.3 });
  }
  if (t.hp <= 0) destroyTower(t);
}

/* ---------------------- 敌人技能 ---------------------- */
function nearestTowers(e, maxCells, count) {
  const r2 = Math.pow(maxCells * CELL, 2);
  return S.towers
    .filter(t => t.kind === 'tower' && dist2(t, e) < r2)
    .sort((a, b) => dist2(a, e) - dist2(b, e))
    .slice(0, count);
}

function updateEnemySkills(e, dt) {
  const skills = e.def.skills;
  if (!skills || !skills.length) { enemySabotage(e, dt); return; }

  if (skills.indexOf('heal') >= 0) {
    e.hp = Math.min(e.maxHp, e.hp + e.maxHp * (e.def.boss ? 0.012 : 0.015) * dt);
  }
  if (skills.indexOf('enrage') >= 0 && e.hp < e.maxHp * 0.4) e.enraged = true;

  /* 星陨神域 BOSS：半血进入星神形态 */
  if (e.def.star && !e.starPhase && e.hp < e.maxHp * 0.5) {
    e.starPhase = true;
    e.enraged = true;
    addText(e.x, e.y - 52, '星神降临', '#ffe08a');
    addFx('nova', e.x, e.y, { color: '#ffe08a', r: 7 * CELL, life: 0.8 });
    addFx('ring', e.x, e.y, { color: '#ffd75e', r: 7 * CELL, w: 6, life: 0.7 });
    for (let i = 0; i < 4; i++) {
      const t = S.towers[(i * 7 + S.levelIndex) % Math.max(1, S.towers.length)];
      if (!t) break;
      addFx('lava', t.x, t.y, { color: '#ffd75e', r: 24, life: 0.5 });
      t.hp -= 90 + S.levelIndex * 10;
      t.stunT = Math.max(t.stunT, 1.1);
      if (t.hp <= 0) destroyTower(t);
    }
  }
  if (skills.indexOf('aura') >= 0) {
    const r2 = Math.pow(3 * CELL, 2);
    for (const o of S.enemies) {
      if (!o.dead && o !== e && dist2(o, e) < r2) o.auraT = 0.25;
    }
  }

  const periodic = skills.filter(k => ['sabotage', 'summon', 'shield', 'disable', 'aoe', 'phase', 'starfall', 'startow', 'starshield'].indexOf(k) >= 0);
  if (!periodic.length) return;
  e.skillCd -= dt;
  if (e.skillCd > 0) return;
  e.skillCd = (e.def.boss ? 5.5 : 7) * (e.def.star ? 1.15 : 1) * (S.eliteMode ? 2 : 1);
  const sk = periodic[e.skillIdx % periodic.length];
  e.skillIdx++;

  if (sk === 'sabotage') {
    const ts = nearestTowers(e, 2.6, 1);
    if (ts.length) {
      const t = ts[0];
      t.hp -= 50 + S.levelIndex * 9;
      S.beams.push({ x1: e.x, y1: e.y, x2: t.x, y2: t.y, life: 0.22, max: 0.22, color: '#ff5da2', w: 3 });
      if (t.hp <= 0) destroyTower(t);
    }
  } else if (sk === 'summon') {
    const pool = S.cfg.pool;
    for (let i = 0; i < 2; i++) {
      spawnEnemy(pool[(S.wave + i) % pool.length], 0.8, Math.max(0, e.dist - CELL * (1 + i * 0.6)), true);
    }
    addText(e.x, e.y - 40, '召唤爪牙', '#c07bff');
    addFx('vortex', e.x, e.y, { color: '#c07bff', r: 30, life: 0.6 });
  } else if (sk === 'shield') {
    e.shieldT = 3.5;
    addFx('hex', e.x, e.y, { color: '#7fe0ff', r: e.def.boss ? 34 : 26, life: 0.55 });
    addText(e.x, e.y - 40, '硬化', '#7fe0ff');
  } else if (sk === 'disable') {
    const ts = nearestTowers(e, 3.2, e.def.boss ? 2 : 1);
    ts.forEach(t => {
      t.stunT = Math.max(t.stunT, S.eliteMode ? 1.6 : 2.4);
      t.blindT = Math.max(t.blindT, 2.2);
      addFx('bolt', t.x, t.y, { color: '#8fd6ff', life: 0.25 });
      S.beams.push({ x1: e.x, y1: e.y, x2: t.x, y2: t.y, life: 0.3, max: 0.3, color: '#8fd6ff', w: 2 });
    });
    if (ts.length) addText(e.x, e.y - 40, '电磁瘫痪', '#8fd6ff');
  } else if (sk === 'aoe') {
    const r2 = Math.pow(3.6 * CELL, 2);
    addBurst(e.x, e.y, '#ff7a3d', 22);
    addFx('nova', e.x, e.y, { color: '#ff7a3d', r: 3.6 * CELL, life: 0.6 });
    addFx('ring', e.x, e.y, { color: '#ffb45e', r: 3.6 * CELL, w: 5, life: 0.5 });
    S.towers.forEach(t => {
      if (dist2(t, e) < r2) {
        t.hp -= 45 + S.levelIndex * 7;
        if (t.hp <= 0) destroyTower(t);
      }
    });
  } else if (sk === 'phase') {
    e.dist += CELL * 2.5;
    addBurst(e.x, e.y, '#c07bff', 12);
    addFx('vortex', e.x, e.y, { color: '#c07bff', r: 26, life: 0.5 });
    addText(e.x, e.y - 40, '相位跃迁', '#c07bff');
  } else if (sk === 'starfall') {
    const targets = S.towers.slice().sort(() => Math.random() - 0.5).slice(0, 3);
    targets.forEach(t => {
      S.beams.push({ x1: e.x, y1: e.y - 30, x2: t.x, y2: t.y, life: 0.35, max: 0.35, color: '#ffe08a', w: 4 });
      addFx('lava', t.x, t.y, { color: '#ffe08a', r: 22, life: 0.4 });
      addFx('nova', t.x, t.y, { color: '#ffd75e', r: 1.3 * CELL, life: 0.5 });
      addFx('ring', t.x, t.y, { color: '#fff2b8', r: 1.3 * CELL, w: 4, life: 0.45 });
      t.hp -= 70 + S.levelIndex * 9;
      t.stunT = Math.max(t.stunT, 0.9);
      if (t.hp <= 0) destroyTower(t);
    });
    if (targets.length) addText(e.x, e.y - 40, '陨星坠击', '#ffe08a');
  } else if (sk === 'startow') {
    const ts = nearestTowers(e, 4.6, 3);
    ts.forEach(t => {
      t.stunT = Math.max(t.stunT, 1.4);
      t.blindT = Math.max(t.blindT, 2.4);
      S.beams.push({ x1: e.x, y1: e.y, x2: t.x, y2: t.y, life: 0.45, max: 0.45, color: '#ffe08a', w: 3 });
      addFx('ring', t.x, t.y, { color: '#ffd75e', r: 20, w: 2, life: 0.45 });
    });
    if (ts.length) addText(e.x, e.y - 40, '星链禁锢', '#ffe08a');
  } else if (sk === 'starshield') {
    e.shieldT = 4.5;
    e.hp = Math.min(e.maxHp, e.hp + e.maxHp * 0.04);
    addFx('hex', e.x, e.y, { color: '#ffe08a', r: 38, life: 0.6 });
    addFx('nova', e.x, e.y, { color: '#ffe08a', r: 40, life: 0.5 });
    addText(e.x, e.y - 40, '星辰护佑', '#ffe08a');
    for (let i = 0; i < 3; i++) {
      spawnEnemy(S.cfg.pool[i % S.cfg.pool.length], 0.85, Math.max(0, e.dist - CELL * (1 + i * 0.5)), true);
    }
  }
}

function destroyTower(t) {
  const i = S.towers.indexOf(t);
  if (i < 0) return;
  S.towers.splice(i, 1);
  const back = Math.round((t.cost || 0) * 0.5);
  if (back) S.battleGold += back;
  addBurst(t.x, t.y, '#ff8a3d', 14);
  addText(t.x, t.y - 18, back ? `损毁 +${back}` : '损毁', '#ffa53d');
  if (S.selected === t) { S.selected = null; hideTowerInfo(); }
}

/* ---------------------- 炮塔技能 ---------------------- */
function enemiesInRange(t, cells) {
  const r2 = Math.pow(cells * CELL, 2);
  return S.enemies.filter(e => !e.dead && e.hp > 0 && dist2(e, t) < r2);
}

/* 技能芯片：冷却与执行 */
const CHIP_SKILL_CD = { nova: 7, chain: 6, frost: 8, venom: 7, quake: 8, voidrift: 9, judgement: 9, snipe: 8, goldrain: 10, repair: 9 };
const CHIP_SKILL_NAME = { nova: '烈焰新星', chain: '连锁闪电', frost: '霜环', venom: '毒雾', quake: '震波', voidrift: '虚空裂隙', judgement: '圣裁', snipe: '致命狙击', goldrain: '金币雨', repair: '修复脉冲' };
const CHIP_SKILL_COL = { nova: '#ff7043', chain: '#c07bff', frost: '#7fd8ff', venom: '#74e36a', quake: '#57cfff', voidrift: '#9a6bff', judgement: '#ffe08a', snipe: '#ffd166', goldrain: '#ffd700', repair: '#8fe36b' };

function castChipSkill(t) {
  const id = t.chipSkill;
  const st = t.stats;
  const col = CHIP_SKILL_COL[id] || '#fff';
  const hit = (e, m) => damageEnemy(e, st.dmg * m, t);
  const beam = e => S.beams.push({ x1: t.x, y1: t.y, x2: e.x, y2: e.y, life: 0.2, max: 0.2, color: col, w: 3 });

  if (id === 'nova') {
    const list = enemiesInRange(t, st.range * 0.8);
    if (!list.length) return false;
    list.forEach(e => { hit(e, 1.1); addFx('lava', e.x, e.y, { color: col, r: 12, life: 0.35 }); });
    addFx('nova', t.x, t.y, { r: st.range * 0.8 * CELL, color: col, life: 0.5 });
    addBurst(t.x, t.y, col, 14);
    return true;
  }
  if (id === 'chain') {
    const list = enemiesInRange(t, st.range).slice(0, 5);
    if (!list.length) return false;
    list.forEach(e => { beam(e); hit(e, 0.85); addFx('bolt', e.x, e.y, { color: col, life: 0.24 }); });
    return true;
  }
  if (id === 'frost') {
    const list = enemiesInRange(t, st.range * 0.9);
    if (!list.length) return false;
    list.forEach(e => {
      e.slowMul = Math.min(e.slowMul || 1, 0.5);
      e.slowT = Math.max(e.slowT, 2.2);
      hit(e, 0.35);
      addFx('shards', e.x, e.y, { color: col, r: 20, life: 0.35 });
    });
    addFx('nova', t.x, t.y, { r: st.range * 0.9 * CELL, color: '#d8f4ff', life: 0.6 });
    return true;
  }
  if (id === 'venom') {
    const list = enemiesInRange(t, st.range * 0.8);
    if (!list.length) return false;
    list.forEach(e => {
      e.dot.push({ dps: st.dmg * 0.35, t: 3.5 });
      addFx('poison', e.x, e.y, { color: col, r: 14, life: 0.4 });
    });
    addFx('nova', t.x, t.y, { r: st.range * 0.8 * CELL, color: '#74e36a', life: 0.55 });
    return true;
  }
  if (id === 'quake') {
    const list = enemiesInRange(t, st.range * 0.7);
    if (!list.length) return false;
    list.forEach(e => { hit(e, 0.9); e.stunT = Math.max(e.stunT, 0.6); });
    addFx('ring', t.x, t.y, { r: st.range * 0.7 * CELL, color: col, w: 6, life: 0.5 });
    addBurst(t.x, t.y, col, 16);
    return true;
  }
  if (id === 'voidrift') {
    const list = enemiesInRange(t, st.range * 0.65);
    if (!list.length) return false;
    list.forEach(e => { hit(e, 1.6); addFx('void', e.x, e.y, { color: col, r: 16, life: 0.4 }); });
    addFx('nova', t.x, t.y, { r: st.range * 0.65 * CELL, color: '#9a6bff', life: 0.6 });
    return true;
  }
  if (id === 'judgement') {
    const list = enemiesInRange(t, st.range);
    if (!list.length) return false;
    const e = list.sort((a, b) => b.hp - a.hp)[0];
    beam(e);
    hit(e, 3);
    addFx('holy', e.x, e.y, { color: col, r: 26, life: 0.45 });
    return true;
  }
  if (id === 'snipe') {
    const list = enemiesInRange(t, st.range * 1.4);
    if (!list.length) return false;
    const e = list.sort((a, b) => b.dist - a.dist)[0];
    beam(e);
    hit(e, 2.6);
    addFx('slash', e.x, e.y, { color: col, r: 18, life: 0.3 });
    return true;
  }
  if (id === 'goldrain') {
    const g = 8 + Math.floor(S.levelIndex / 10);
    S.battleGold += g;
    addText(t.x, t.y - 20, '+' + g, '#ffd700');
    addFx('ring', t.x, t.y, { r: 1.2 * CELL, color: '#ffd700', w: 3, life: 0.5 });
    renderTop();
    return true;
  }
  if (id === 'repair') {
    let n = 0;
    S.towers.forEach(o => {
      if (o.kind !== 'device' || o === t) return;
      if (Math.hypot(o.x - t.x, o.y - t.y) > 3.8 * CELL) return;
      o.hp = Math.min(o.maxHp, o.hp + 70);
      addFx('ring', o.x, o.y, { color: '#8fe36b', r: 18, w: 2, life: 0.4 });
      n++;
    });
    return n > 0;
  }
  return false;
}

function castTowerSkill(t) {
  const st = t.stats;
  const col = RARITY[t.def.rarity].color;
  const name = t.def.skill.name;
  const hit = (e, mul) => damageEnemy(e, st.dmg * mul, t);
  const beam = (e, w) => S.beams.push({
    x1: t.x, y1: t.y, x2: e.x, y2: e.y, life: 0.2, max: 0.2, color: col, w: w || 3
  });

  if (name === '穿云箭') {
    const list = enemiesInRange(t, st.range).sort((a, b) => b.dist - a.dist).slice(0, 4);
    if (!list.length) return false;
    list.forEach(e => {
      beam(e, 2.5);
      hit(e, 1);
      addFx('slash', e.x, e.y, { color: col, r: 20, life: 0.3 });
    });
    return true;
  }
  if (name === '旋风斩') {
    const list = enemiesInRange(t, 1.8);
    if (!list.length) return false;
    list.forEach(e => hit(e, 1.3));
    addFx('ring', t.x, t.y, { r: 1.9 * CELL, color: '#ffd166', w: 5, life: 0.45 });
    addFx('nova', t.x, t.y, { r: 1.5 * CELL, color: col, life: 0.32 });
    addBurst(t.x, t.y, col, 16);
    return true;
  }
  if (name === '绝对零度') {
    const list = enemiesInRange(t, st.range);
    if (!list.length) return false;
    list.forEach(e => {
      e.slowMul = 1;
      e.slowT = 1.2;
      hit(e, 0.4);
      addFx('shards', e.x, e.y, { color: '#d8f4ff', r: 22, life: 0.4 });
    });
    addFx('nova', t.x, t.y, { r: st.range * CELL, color: '#9fe6ff', life: 0.65 });
    addFx('ring', t.x, t.y, { r: st.range * CELL, color: '#d8f4ff', w: 3, life: 0.55 });
    return true;
  }
  if (name === '燃烧弹') {
    const list = enemiesInRange(t, st.range * 0.75);
    if (!list.length) return false;
    list.forEach(e => {
      hit(e, 1.1);
      e.dot.push({ dps: 20 + S.levelIndex, t: 4 });
      addFx('lava', e.x, e.y, { color: '#ffb45e', r: 12, life: 0.4 });
    });
    addFx('nova', t.x, t.y, { r: st.range * CELL * 0.75, color: '#ff7a3d', life: 0.5 });
    addBurst(t.x, t.y, '#ff7a3d', 14);
    return true;
  }
  if (name === '过载') {
    const list = enemiesInRange(t, st.range);
    if (!list.length) return false;
    const e = list.sort((a, b) => b.dist - a.dist)[0];
    beam(e, 6);
    addFx('bolt', e.x, e.y, { color: '#7fe0ff', life: 0.32 });
    addFx('ring', e.x, e.y, { color: '#7fe0ff', r: 34, w: 4, life: 0.4 });
    hit(e, 3);
    return true;
  }
  if (name === '雷暴') {
    const list = enemiesInRange(t, st.range);
    if (!list.length) return false;
    list.slice(0, 3).forEach(e => {
      beam(e, 2.5);
      hit(e, 1.4);
      addFx('bolt', e.x, e.y, { color: '#9fd8ff', life: 0.32 });
    });
    return true;
  }
  if (name === '弹幕') {
    const list = enemiesInRange(t, st.range);
    if (!list.length) return false;
    list.slice(0, 5).forEach(e => {
      S.shots.push({ x: t.x, y: t.y, tx: e.x, ty: e.y, life: 0.15, max: 0.15, color: col, r: 3 });
      hit(e, 0.8);
      addFx('nova', e.x, e.y, { color: '#ffb45e', r: 16, life: 0.22 });
    });
    return true;
  }
  if (name === '地火') {
    let best = null, bd = Infinity;
    S.pathCells.forEach((c, i) => {
      const p = { x: c.x * CELL + CELL / 2, y: c.y * CELL + CELL / 2 };
      const d = dist2(p, t);
      if (d < Math.pow(st.range * CELL, 2) && d < bd) { bd = d; best = p; }
    });
    if (!best) return false;
    addBurst(best.x, best.y, '#ff7a3d', 18);
    addFx('lava', best.x, best.y, { color: '#ff7a3d', r: 30, life: 0.8 });
    addFx('ring', best.x, best.y, { color: '#ffb45e', r: 1.4 * CELL, w: 4, life: 0.55 });
    const list = S.enemies.filter(e => !e.dead && dist2(e, best) < Math.pow(1.2 * CELL, 2));
    if (!list.length) return false;
    list.forEach(e => { hit(e, 1.6); e.dot.push({ dps: 26, t: 3 }); });
    return true;
  }
  if (name === '吞噬') {
    const list = enemiesInRange(t, st.range);
    if (!list.length) return false;
    const e = list.sort((a, b) => b.hp - a.hp)[0];
    beam(e, 5);
    addFx('vortex', e.x, e.y, { color: '#c07bff', r: 30, life: 0.55 });
    addFx('ring', e.x, e.y, { color: '#8f4dff', r: 26, w: 3, life: 0.45 });
    damageEnemy(e, e.hp * 0.15, t);
    return true;
  }
  if (name === '潮涌') {
    const list = enemiesInRange(t, st.range);
    if (!list.length) return false;
    list.forEach(e => {
      hit(e, 1.1);
      e.slowT = Math.max(e.slowT, 1.4);
      e.slowMul = Math.max(e.slowMul, 0.45);
      if (typeof e.dist === 'number') e.dist = Math.max(0, e.dist - CELL * 0.3);
      setPos(e);
      applyElementHit(e, st, st.dmg);
    });
    addFx('wave', t.x, t.y, { color: '#4aa8ff', r: st.range * CELL, life: 0.6 });
    addFx('ring', t.x, t.y, { color: '#8fd4ff', r: st.range * CELL, w: 4, life: 0.5 });
    addBurst(t.x, t.y, '#4aa8ff', 16);
    return true;
  }
  return false;
}

/* ---------------------- 射击 ---------------------- */
function pickTarget(t) {
  let best = null;
  const r2 = Math.pow(t.stats.range * CELL, 2);
  const antiAir = SHAPE_ANTI_AIR[t.def.shape] !== false;
  for (const e of S.enemies) {
    if (e.dead || e.hp <= 0) continue;
    if (e.air && !antiAir) continue;
    if (dist2(e, t) > r2) continue;
    if (!best || e.dist > best.dist) best = e;
  }
  if (best) return best;
  /* 机械母巢不会主动清理障碍物 */
  if (t.def.mechRobot) return null;
  /* 没有敌人时，打射程内的障碍物（保卫萝卜式清障） */
  let ob = null;
  for (const o of S.obstacles) {
    if (o.dead) continue;
    const d2 = dist2(o, t);
    if (d2 > r2) continue;
    if (!ob || d2 < dist2(ob, t)) ob = o;
  }
  return ob;
}

function damageObstacle(o, dmg) {
  if (!o || o.dead) return;
  o.hp -= dmg;
  o.flash = 0.18;
  addBurst(o.x, o.y - 6, '#d8e0ee', 4);
  if (o.hp <= 0) {
    o.dead = true;
    S.obstacles = S.obstacles.filter(x => x !== o);
    S.battleGold += o.gold;
    addText(o.x, o.y - 18, `+${o.gold}`, '#ffd166');
    addBurst(o.x, o.y, '#ffd166', 16);
    toast(`${OBSTACLE_NAMES[o.type]}已清除，+${o.gold} 金币`);
    renderTop();
  }
}

/* 元素命中时的附加状态：重甲击晕 / 爆闪致盲 / 风击退 / 水减速 / 金流血 */
function applyElementHit(e, st, dmg) {
  if (!e || e.dead || !st) return;
  const list = st.elements || (st.element && st.element !== 'none' ? [st.element] : []);
  let metalBleed = 0;
  for (const key of list) {
    if (key === 'armor') {
      if (Math.random() < 0.22) {
        e.stunT = Math.max(e.stunT, 0.45);
        addText(e.x, e.y - 16, '击晕', '#dbe6f2');
      }
    } else if (key === 'flash') {
      e.blindT = Math.max(e.blindT, 1.5);
      e.dazeT = Math.max(e.dazeT || 0, 0.6);
      addFx('ring', e.x, e.y, { color: '#fff36b', r: 22, w: 2.5, life: 0.32 });
    } else if (key === 'wind') {
      if (!e.air && typeof e.dist === 'number') {
        e.dist = Math.max(0, e.dist - CELL * 0.22);
        setPos(e);
      }
      addFx('wave', e.x, e.y, { color: '#8ff0c8', r: 16, life: 0.3 });
    } else if (key === 'metal') {
      metalBleed += dmg * 0.2 + 4;
    } else if (key === 'water') {
      e.slowT = Math.max(e.slowT, 1.2);
      e.slowMul = Math.max(e.slowMul, 0.2);
      addFx('ring', e.x, e.y, { color: '#4aa8ff', r: 18, w: 2, life: 0.3 });
    }
  }
  if (metalBleed) applyStatus(e, 'bleed', metalBleed);
}

/* 根据炮塔元素生成命中特效 */
function elementHitFx(e, st) {
  if (!e || !st) return;
  const els = st.elements || [];
  if (Math.random() > 0.75) return;
  if (els.includes('fire')) addFx('boom', e.x, e.y, { color: '#ff8a3d', r: 26, life: 0.35 });
  if (els.includes('ice')) addFx('ice', e.x, e.y, { color: '#cdefff', r: 22, life: 0.5 });
  if (els.includes('shock')) addFx('glitch', e.x, e.y, { color: '#9fd8ff', r: 24, life: 0.3 });
  if (els.includes('holy')) addFx('holy', e.x, e.y, { color: '#ffe9a8', r: 26, life: 0.45 });
  if (els.includes('void')) addFx('magic', e.x, e.y, { color: '#c07bff', r: 24, life: 0.45 });
  if (els.includes('poison')) addFx('poison', e.x, e.y, { color: '#7ce86a', r: 24, life: 0.55 });
  if (els.includes('armor')) addFx('palm', e.x, e.y, { color: '#ffd166', r: 30, life: 0.4 });
  if (els.includes('metal') || st.pierce > 0) addFx('blood', e.x, e.y, { color: '#ff4d6d', r: 16, life: 0.4 });
  if (els.includes('flash')) addFx('glitch', e.x, e.y, { color: '#fff36b', r: 20, life: 0.28 });
}

function towerFire(t, target) {
  const st = t.stats, def = t.def;
  const col = RARITY[def.rarity].color;

  /* 音波塔：以自身为圆心向外扩散声波，扫过范围内所有敌人 */
  if (def.shape === 'sonic') {
    /* 溅射芯片视为扩大声波扩散距离，射程芯片同样生效 */
    const rangePx = (st.range + st.splash) * CELL;
    S.waves.push({
      x: t.x, y: t.y, r: 10, maxR: rangePx, speed: rangePx / 0.55,
      dmg: st.dmg, eliteMul: st.eliteMul,
      slow: Math.max(st.slow || 0, st.chipSlow || 0),
      crit: st.crit, execute: st.execute,
      burn: st.burn, dot: st.dot, dotStacks: st.dotStacks,
      element: st.element,
      elements: (st.elements || []).slice(),
      src: t, hit: new Set(), color: '#9fe6ff'
    });
    /* 声波同样会震碎范围内的障碍 */
    S.obstacles.slice().forEach(o => {
      if (!o.dead && Math.hypot(o.x - t.x, o.y - t.y) <= rangePx) damageObstacle(o, st.dmg);
    });
    addBurst(t.x, t.y, '#9fe6ff', 5);
    return;
  }

  if (target.isObstacle) {
    let od = st.dmg;
    if (Math.random() < st.crit) od *= 2;
    const isBeam = ['lightning', 'sniper', 'void', 'holy', 'laser'].indexOf(def.shape) >= 0;
    if (isBeam) S.beams.push({ x1: t.x, y1: t.y, x2: target.x, y2: target.y, life: 0.16, max: 0.16, color: col, w: 3 });
    else S.shots.push({ x: t.x, y: t.y, tx: target.x, ty: target.y, life: 0.15, max: 0.15, color: col, r: def.shape === 'cannon' ? 4 : 2.5 });
    damageObstacle(target, od);
    return;
  }

  let dmg = st.dmg * (target.def.elite ? 1 + st.eliteMul : 1);
  if (st.execute && target.hp < target.maxHp * 0.3) dmg *= 2;
  else if (Math.random() < st.crit) dmg *= 2;

  const beamShape = ['lightning', 'sniper', 'void', 'holy', 'laser'].indexOf(def.shape) >= 0;
  if (beamShape) {
    S.beams.push({
      x1: t.x, y1: t.y, x2: target.x, y2: target.y,
      life: 0.16, max: 0.16, color: col, w: def.shape === 'sniper' ? 2 : 3
    });
  } else {
    S.shots.push({
      x: t.x, y: t.y, tx: target.x, ty: target.y,
      life: 0.15, max: 0.15, color: col,
      r: def.shape === 'cannon' ? 4 : 2.5
    });
  }

  damageEnemy(target, dmg, t);

  /* 元素命中特效 */
  const shapeFx = {
    magma: ['lava', '#ff7a3d', 14, 0.28],
    cannon: ['nova', '#ffb45e', 26, 0.26],
    frost: ['shards', '#cdefff', 18, 0.3],
    lightning: ['bolt', '#9fd8ff', 10, 0.22],
    poison: ['nova', '#7ce86a', 18, 0.3],
    void: ['vortex', '#c07bff', 14, 0.3],
    laser: ['ring', '#7ff0ff', 12, 0.18],
    holy: ['nova', '#ffe9a8', 20, 0.28]
  };
  const fxo = shapeFx[def.shape];
  if (fxo) addFx(fxo[0], target.x, target.y, { color: fxo[1], r: fxo[2], life: fxo[3] });

  /* 元素附加状态：触电 / 燃烧 / 流血 */
  if (def.shape === 'lightning') applyStatus(target, 'shock', st.dmg * 0.3 + 10);
  else if (def.shape === 'magma') applyStatus(target, 'burn', st.dmg * 0.25 + 10);
  else if (def.shape === 'cannon' && def.tier >= 4) applyStatus(target, 'burn', st.dmg * 0.18 + 6);
  /* 元素专属效果 */
  applyElementHit(target, st, dmg);
  elementHitFx(target, st);

  if (st.splash) {
    const r2 = Math.pow(st.splash * CELL, 2);
    for (const e of S.enemies) {
      if (e === target || e.dead) continue;
      if (dist2(e, target) < r2) damageEnemy(e, dmg * 0.55, t);
    }
  }

  if (st.chain) {
    let last = target, mult = 0.8;
    const hit = new Set([target]);
    for (let i = 0; i < st.chain - 1; i++) {
      let best = null, bd = Infinity;
      for (const e of S.enemies) {
        if (e.dead || hit.has(e)) continue;
        const d = dist2(e, last);
        if (d < Math.pow(1.8 * CELL, 2) && d < bd) { bd = d; best = e; }
      }
      if (!best) break;
      hit.add(best);
      S.beams.push({ x1: last.x, y1: last.y, x2: best.x, y2: best.y, life: 0.14, max: 0.14, color: col, w: 2 });
      damageEnemy(best, dmg * mult, t);
      mult *= 0.8;
      last = best;
    }
  }

  const slowAmt = Math.max(st.slow, st.chipSlow);
  if (slowAmt > 0) {
    target.slowMul = Math.max(target.slowMul, slowAmt);
    target.slowT = Math.max(target.slowT, 1.4);
  }
  if (st.dot > 0) {
    const same = target.dot.filter(d => d.src === t).length;
    if (same < st.dotStacks) target.dot.push({ dps: st.dot, t: 3, src: t });
  }
  if (st.burn > 0) target.dot.push({ dps: st.burn, t: 2, src: t });

  addBurst(target.x, target.y, col, 3);
}

/* ---------------------- 更新 ---------------------- */
function updateEnemies(dt) {
  for (const e of S.enemies) {
    if (e.dead) continue;

    if (e.dot.length) {
      let dmg = 0;
      for (const d of e.dot) { dmg += d.dps * dt; d.t -= dt; }
      e.dot = e.dot.filter(d => d.t > 0);
      e.hp -= dmg;
      if (e.hp <= 0) { killEnemy(e); continue; }
    }
    if (e.slowT > 0) e.slowT -= dt;
    if (e.totemT > 0) e.totemT -= dt;
    if (e.shieldT > 0) e.shieldT -= dt;
    if (e.auraT > 0) e.auraT -= dt;
    if (e.blindT > 0) e.blindT -= dt;
    if (e.dazeT > 0) e.dazeT -= dt;
    if (e.immuneT > 0) e.immuneT -= dt;

    /* 精英特殊能力 */
    if (e.special === 'regen') e.hp = Math.min(e.maxHp, e.hp + e.maxHp * 0.02 * dt);
    if (e.special === 'frenzy' && !e.enraged && e.hp < e.maxHp * 0.5) {
      e.enraged = true;
      addText(e.x, e.y - 18, '狂化', '#ff6b6b');
      addFx('ring', e.x, e.y, { color: '#ff4d6d', r: 26, w: 3, life: 0.5 });
    }
    if (e.special === 'blink' || e.special === 'immunity') {
      e.specialCd -= dt;
      if (e.specialCd <= 0) {
        if (e.special === 'blink') {
          e.specialCd = 5;
          e.dist = Math.min(S.totalLen, e.dist + CELL * 1.5);
          setPos(e);
          addFx('magic', e.x, e.y, { color: '#c07bff', r: 22, life: 0.4 });
          addBurst(e.x, e.y, '#c07bff', 8);
        } else {
          e.specialCd = 6;
          e.immuneT = 2;
          addFx('holy', e.x, e.y, { color: '#ffe08a', r: 24, life: 0.5 });
        }
      }
    }

    /* 燃烧 / 流血 / 触电 持续伤害 */
    if (e.burnT > 0) {
      e.burnT -= dt;
      e.hp -= e.burnDps * dt;
      if (e.hp <= 0) { killEnemy(e); continue; }
    }
    if (e.bleedT > 0) {
      e.bleedT -= dt;
      e.hp -= e.bleedDps * dt;
      if (e.hp <= 0) { killEnemy(e); continue; }
    }
    if (e.shockT > 0) {
      e.shockT -= dt;
      e.shockTick -= dt;
      if (e.shockTick <= 0) {
        e.shockTick = 0.6;
        e.hp -= e.shockDps * 0.6;
        e.stunT = Math.max(e.stunT, 0.15);
        addFx('bolt', e.x, e.y, { color: '#9fd8ff', life: 0.18 });
        if (e.hp <= 0) { killEnemy(e); continue; }
      }
    }
    /* 回血 */
    if (e.regenPerSec > 0) e.hp = Math.min(e.maxHp, e.hp + e.regenPerSec * dt);
    /* BOSS 二阶段：半血狂暴 */
    if (e.def.boss && !e.phase2 && e.hp < e.maxHp * 0.5) {
      e.phase2 = true;
      e.enraged = true;
      e.skillCd = 1;
      addFx('nova', e.x, e.y, { color: '#ff3b6b', r: 3 * CELL, life: 0.8 });
      addFx('ring', e.x, e.y, { color: '#ff3b6b', r: 3 * CELL, w: 5, life: 0.6 });
      addText(e.x, e.y - 46, '第二阶段', '#ff3b6b');
    }

    /* 硬控：无法移动与施法 */
    if (e.stunT > 0) {
      e.stunT -= dt;
      if (!e.air) setPos(e);
      continue;
    }

    const spd = e.speed * (1 - (e.slowT > 0 ? e.slowMul : 0)) *
      (e.totemT > 0 ? 0.6 : 1) * (e.auraT > 0 ? 1.25 : 1) * (e.enraged ? 1.5 : 1);

    /* 空中单位无视路线，直线飞向终点 */
    if (e.air) {
      const end = S.points[S.points.length - 1];
      const adx = end.x - e.x, ady = end.y - e.y;
      const ad = Math.hypot(adx, ady) || 1;
      if (ad < CELL * 0.45) { leakEnemy(e); continue; }
      e.x += adx / ad * spd * CELL * dt;
      e.y += ady / ad * spd * CELL * dt;
      e.dir = adx >= 0 ? 1 : -1;
      updateEnemySkills(e, dt);
      continue;
    }

    const idx = nextCellIndex(e.dist);
    if (idx > 0) {
      const cell = S.pathCells[idx];
      const dev = towerAtCell(cell);
      if (dev && dev.kind === 'device' && !dev.def.trap) {
        const stopAt = S.cum[idx] - CELL * 0.55;
        if (e.dist < stopAt) {
          e.dist = Math.min(stopAt, e.dist + spd * CELL * dt);
        } else {
          const blindMul = e.blindT > 0 ? 0.3 : 1;
          if (e.dazeT <= 0) {
            dev.hp -= (e.def.dmg || 0) * 3 * blindMul * (e.enraged ? 1.5 : 1) * dt;
            if (e.def.burnDev) {
              dev.burnT = Math.max(dev.burnT || 0, 2.5);
              dev.burnDps = Math.max(dev.burnDps || 0, (e.def.dmg || 0) * 1.5);
            }
          }
          if (dev.stats.reflect) e.hp -= dev.stats.reflect * dt;
          if (dev.hp <= 0) destroyTower(dev);
          if (e.hp <= 0) { killEnemy(e); }
        }
        setPos(e);
        updateEnemySkills(e, dt);
        continue;
      }
    }

    e.dist += spd * CELL * dt;
    if (e.dist >= S.totalLen) { leakEnemy(e); continue; }
    setPos(e);
    updateEnemySkills(e, dt);
  }
  S.enemies = S.enemies.filter(e => !e.dead && e.hp > 0);
}

function updateTowers(dt) {
  for (const t of S.towers) {
    if (t.hp <= 0) continue;
    if (t.stunT > 0) t.stunT -= dt;

    if (t.kind === 'device') {
      if (t.burnT > 0) {
        t.burnT -= dt;
        t.hp -= t.burnDps * dt;
        if (Math.random() < dt * 8) addFx('lava', t.x, t.y, { color: '#ff7a3d', r: 8, life: 0.28 });
        if (t.hp <= 0) { destroyTower(t); continue; }
      }
      if (t.stats.regen) t.hp = Math.min(t.maxHp, t.hp + t.stats.regen * dt);
      if (t.def.trap) {
        t.cd = (t.cd || 0) - dt;
        if (t.cd <= 0) {
          const r2 = Math.pow(1.25 * CELL, 2);
          let hitAny = false;
          for (const e of S.enemies) {
            if (e.dead || e.air || dist2(e, t) > r2) continue;
            applyStatus(e, t.def.effect, t.def.power);
            hitAny = true;
          }
          if (hitAny) { t.cd = 2.6; trapBurst(t); }
        }
      }
      if (t.stats.auraDps) {
        const r2 = Math.pow(1.6 * CELL, 2);
        for (const e of S.enemies) {
          if (e.dead || e.air) continue;
          if (dist2(e, t) < r2) {
            e.totemT = 0.25;
            e.hp -= t.stats.auraDps * dt;
            if (e.hp <= 0) killEnemy(e);
          }
        }
      }
      continue;
    }

    if (t.blindT > 0) { t.blindT -= dt; continue; }
    if (t.stunT > 0) continue;

    if (t.stats.heal) {
      const r2 = Math.pow(t.stats.range * CELL, 2);
      for (const o of S.towers) {
        if (o.kind === 'device' && o.hp < o.maxHp && dist2(o, t) < r2) {
          o.hp = Math.min(o.maxHp, o.hp + t.stats.heal * t.stats.healMul * dt);
        }
      }
    }

    /* 产金塔（如戴森球） */
    if (t.def.income) {
      t.incAcc = (t.incAcc || 0) + t.def.income * dt;
      if (t.incAcc >= 1) {
        const g = Math.floor(t.incAcc);
        t.incAcc -= g;
        S.battleGold += g;
        renderTop();
      }
    }

    /* 先天母巢：不参与任何攻击与技能，只投放僚机 */
    const innateMech = !!(t.def && t.def.elements && t.def.elements.includes('mech'));

    /* 技能芯片的自动技能 */
    if (!innateMech && t.chipSkill) {
      t.chipCd -= dt;
      if (t.chipCd <= 0 && castChipSkill(t)) t.chipCd = CHIP_SKILL_CD[t.chipSkill] || 8;
    }
    /* 再生芯片：炮塔同样可以自我修复 */
    if (t.stats.regen) t.hp = Math.min(t.maxHp, t.hp + t.stats.regen * dt);
    /* 机械母巢：自身不攻击、不放技能，只周期放出友方无人机 / TNT 自爆机器人 */
    if (t.stats.elements && t.stats.elements.includes('mech')) {
      t.mechCd = (t.mechCd === undefined ? 0.8 : t.mechCd) - dt;
      if (t.mechCd <= 0) {
        t.mechCd = 3.4;
        spawnAlly(t);
      }
    }
    if (innateMech) continue;
    /* 副作用芯片：持续失血 */
    if (t.stats.selfDps) {
      t.hp -= t.maxHp * t.stats.selfDps * dt;
      if (t.hp <= 0) { destroyTower(t); continue; }
    }

    /* 自动技能 */
    if (t.def.skill && t.def.skill.type === 'auto') {
      t.skillCd -= dt;
      if (t.skillCd <= 0 && castTowerSkill(t)) t.skillCd = t.def.skill.cd;
    }

    t.cd -= dt;
    if (t.cd > 0) continue;
    const target = pickTarget(t);
    if (!target) continue;
    t.cd = 1 / t.stats.rate;
    towerFire(t, target);
  }
}

/* ---------------------- 友方机械单位 ---------------------- */
function nearestEnemyTo(x, y, maxPx) {
  let best = null, bd = maxPx * maxPx;
  for (const e of S.enemies) {
    if (e.dead) continue;
    const d = (e.x - x) * (e.x - x) + (e.y - y) * (e.y - y);
    if (d < bd) { bd = d; best = e; }
  }
  return best;
}

/* 地面机器人只能锁定地面敌人 */
function nearestGroundEnemyTo(x, y, maxPx) {
  let best = null, bd = maxPx * maxPx;
  for (const e of S.enemies) {
    if (e.dead || e.air) continue;
    const d = (e.x - x) * (e.x - x) + (e.y - y) * (e.y - y);
    if (d < bd) { bd = d; best = e; }
  }
  return best;
}

/* 计算坐标在路线上的最近进度 */
function nearestPathDist(x, y) {
  let best = 0, bd = Infinity;
  for (let i = 1; i < S.points.length; i++) {
    const a = S.points[i - 1], b = S.points[i];
    const vx = b.x - a.x, vy = b.y - a.y;
    const len2 = vx * vx + vy * vy || 1;
    let f = ((x - a.x) * vx + (y - a.y) * vy) / len2;
    f = Math.max(0, Math.min(1, f));
    const px = a.x + vx * f, py = a.y + vy * f;
    const d = (x - px) * (x - px) + (y - py) * (y - py);
    if (d < bd) {
      bd = d;
      best = S.cum[i - 1] + Math.sqrt(len2) * f;
    }
  }
  return best;
}

function spawnAlly(t) {
  if (S.allies.length >= 24) return;
  if (S.allies.filter(a => a.owner === t).length >= 2) return;
  const robot = MECH_ROBOT_MAP[t.def.mechRobot] || MECH_ROBOTS[0];
  const type = robot.type;
  const tierIdx = Math.max(0, RARITY_ORDER.indexOf(t.def.rarity));
  const tierMul = 1 + tierIdx * 0.35;
  const life = (type === 'drone' ? 6 : type === 'tnt' ? 7 : 8) * robot.lifeMul;
  const dmg = t.stats.dmg * (type === 'tnt' ? 1.7 * robot.dmgMul
    : type === 'melee' ? 0.62 * robot.dmgMul : 0.45 * robot.dmgMul) * (1 + tierIdx * 0.15);
  /* 机器人更耐打，且随母巢稀有度分级 */
  const maxHp = Math.round((80 + t.stats.hp * 0.3) * tierMul * robot.lifeMul);
  const a = {
    uid: S.uid++, kind: 'ally', type, robot,
    attr: robot.attr, tier: tierIdx + 1,
    x: t.x + (Math.random() - 0.5) * 20,
    y: t.y + (Math.random() - 0.5) * 20,
    owner: t, life, maxLife: life, dmg,
    hp: maxHp, maxHp,
    splash: (robot.splash || 0) * 0.8,
    cd: type === 'drone' ? 0.5 : 0,
    speed: (type === 'drone' ? 105 : type === 'tnt' ? 100 : 120) * robot.speedMul,
    angle: 0, seed: Math.random() * 6.28, dead: false
  };
  /* 地面机器人出生在最近的路点上，之后只能沿路线移动 */
  if (type !== 'drone') {
    a.dist = nearestPathDist(t.x, t.y);
    setPos(a);
  }
  S.allies.push(a);
  addFx('ring', t.x, t.y, { color: robot.color, r: 20, w: 2, life: 0.4 });
  addText(t.x, t.y - 20, robot.name, robot.color);
}

/* 机器人命中附加属性 */
function robotAttrHit(e, a) {
  if (!e || e.dead || !a.attr) return;
  if (a.attr === 'bleed') applyStatus(e, 'bleed', a.dmg * 0.25);
  else if (a.attr === 'knockback') {
    if (!e.air && typeof e.dist === 'number') {
      e.dist = Math.max(0, e.dist - CELL * 0.3);
      setPos(e);
    }
  } else if (a.attr === 'stun') e.stunT = Math.max(e.stunT, 0.35);
  else if (a.attr === 'burn') applyStatus(e, 'burn', a.dmg * 0.18);
  else if (a.attr === 'shock') applyStatus(e, 'shock', a.dmg * 0.2);
  else if (a.attr === 'slow') {
    e.slowT = Math.max(e.slowT, 1.2);
    e.slowMul = Math.max(e.slowMul, 0.25);
  }
}

function updateAllies(dt) {
  if (!S.allies.length) return;
  for (const a of S.allies) {
    a.life -= dt;
    if (a.life <= 0) { a.dead = true; continue; }
    const target = a.type === 'drone'
      ? nearestEnemyTo(a.x, a.y, 6.5 * CELL)
      : nearestGroundEnemyTo(a.x, a.y, 6.5 * CELL);
    if (!target) continue;
    const dx = target.x - a.x, dy = target.y - a.y;
    const d = Math.hypot(dx, dy) || 1;
    a.angle = Math.atan2(dy, dx);
    if (a.type === 'drone') {
      /* 无人机保持距离点射 */
      if (d > 78) {
        a.x += dx / d * a.speed * dt;
        a.y += dy / d * a.speed * dt;
      }
      a.cd -= dt;
      if (a.cd <= 0) {
        a.cd = 1.0;
        S.beams.push({ x1: a.x, y1: a.y, x2: target.x, y2: target.y, life: 0.1, max: 0.1, color: a.robot.color, w: 1.4 });
        damageEnemy(target, a.dmg, a.owner);
        robotAttrHit(target, a);
        addBurst(target.x, target.y, a.robot.color, 2);
      }
    } else {
      /* 地面机器人沿路线接近目标 */
      const gap = (target.dist || 0) - a.dist;
      const needMove = Math.abs(gap) > (a.type === 'tnt' ? 20 : 24);
      if (needMove) {
        a.dist = Math.max(0, Math.min(S.totalLen, a.dist + (gap > 0 ? 1 : -1) * a.speed * dt));
        setPos(a);
        a.angle = Math.atan2(target.y - a.y, target.x - a.x);
      } else if (a.type === 'tnt') {
        if (d < 28) {
          a.dead = true;
          S.fx.push({ kind: 'nova', x: a.x, y: a.y, r: 1.4 * CELL, life: 0.4, max: 0.4, color: a.robot.color, w: 3, rot: 0 });
          S.fx.push({ kind: 'shards', x: a.x, y: a.y, r: 18, life: 0.35, max: 0.35, color: '#ffd27a', w: 2, rot: 0 });
          addBurst(a.x, a.y, a.robot.color, 14);
          const r2 = Math.pow(a.splash * CELL, 2);
          for (const e of S.enemies) {
            if (!e.dead && !e.air && dist2(e, a) < r2) { damageEnemy(e, a.dmg, a.owner); robotAttrHit(e, a); }
          }
        }
      } else if (d < 34) {
        a.cd -= dt;
        if (a.cd <= 0) {
          a.cd = 0.75;
          damageEnemy(target, a.dmg, a.owner);
          robotAttrHit(target, a);
          addFx('shards', target.x, target.y, { color: a.robot.color, r: 16, life: 0.22 });
          addBurst(target.x, target.y, a.robot.color, 3);
        }
      }
    }
    if (a.dead) continue;
    /* 敌人反击：靠近的敌人会持续攻击机器人 */
    const reach = a.type === 'drone' ? 82 : 40;
    let hurt = false;
    for (const e of S.enemies) {
      if (e.dead) continue;
      if (dist2(e, a) > reach * reach) continue;
      const dps = (e.def.dmg || 6) * 0.8 * (e.def.boss ? 1.5 : e.def.elite ? 1.25 : 1);
      a.hp -= dps * dt;
      hurt = true;
    }
    if (hurt && Math.random() < dt * 4) addBurst(a.x, a.y, '#ff6b6b', 1);
    if (a.hp <= 0) {
      a.dead = true;
      addFx('nova', a.x, a.y, { color: '#ff8a5e', r: 22, life: 0.35 });
      addFx('debris', a.x, a.y, { color: '#c8d2df', r: 18, life: 0.6 });
      addBurst(a.x, a.y, '#ff9f43', 8);
      addText(a.x, a.y - 12, '僚机损毁', '#ff8a8a');
    }
  }
  S.allies = S.allies.filter(a => !a.dead);
}

function updateShots(dt) {
  updateFx(dt);
  updateWaves(dt);
  for (const p of S.shots) p.life -= dt;
  S.shots = S.shots.filter(p => p.life > 0);

  for (const b of S.beams) b.life -= dt;
  S.beams = S.beams.filter(b => b.life > 0);

  for (const p of S.particles) {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.text) p.vy *= 0.97;
    else { p.vx *= 0.94; p.vy *= 0.94; }
  }
  S.particles = S.particles.filter(p => p.life > 0);
}

function endWave() {
  S.waveActive = false;
  const bonus = 40 + S.wave * 15 + S.cfg.world * 10;
  S.battleGold += bonus;
  saveGame();
  toast(`第 ${S.wave} 波清除  +${bonus} 局内金币`);
  if (S.wave >= S.wavePlan.length) levelClear();
  else S.nextWaveT = 3.5;
  renderTop();
}

function update(dt) {
  S.time += dt;
  if (S.screen === 'battle' && S.state === 'playing') {
    /* 联机：对手存活倒计时，先倒下的一方失败 */
    if (S.pvp && !S.pvp.over) {
      S.pvp.t += dt;
      if (S.pvp.t >= S.pvp.target) pvpWin();
    }
    if (S.state !== 'playing') {
      updateShots(dt);
      return;
    }
    if (S.waveActive) {
      S.spawnTimer -= dt;
      if (S.waveQueue.length && S.spawnTimer <= 0) {
        spawnNext();
        S.spawnTimer = 0.55;
      }
    } else if (S.wave < S.wavePlan.length) {
      /* 自动开启下一波 */
      S.nextWaveT -= dt;
      if (S.nextWaveT <= 0) startWave();
    }
    updateEnemies(dt);
    updateTowers(dt);
    updateAllies(dt);
    S.obstacles.forEach(o => { if (o.flash > 0) o.flash -= dt; });
    if (S.waveActive && !S.waveQueue.length && !S.enemies.length) endWave();
  }
  updateShots(dt);

  S.topTimer -= dt;
  if (S.topTimer <= 0) { S.topTimer = 0.2; if (S.screen === 'battle') renderTop(); }
  S.infoTimer -= dt;
  if (S.infoTimer <= 0 && S.selected) { S.infoTimer = 0.3; showTowerInfo(S.selected); }
}

/* ---------------------- 结算 ---------------------- */
function levelClear() {
  if (S.pvp) { pvpWin(); return; }
  if (S.state === 'clear') return;
  S.state = 'clear';
  if (window.SFX) SFX.play('win', .5);
  const first = !S.cleared[S.levelIndex];
  S.cleared[S.levelIndex] = true;
  /* 满血通关 → 解锁本关精英模式（第二世界起） */
  let unlockMsg = '';
  if (S.lives === S.maxLives && S.cfg.world >= 1) {
    if (!S.eliteUnlocked[S.levelIndex]) unlockMsg = '<br><b style="color:#c79bff">满血通关：本关精英模式已解锁</b>';
    S.eliteUnlocked[S.levelIndex] = true;
  }
  /* 结算：局内剩余金币 × 基地血量 / 100 = 商店金币 */
  const remain = S.battleGold;
  let gain = Math.round(remain * S.lives / 100);
  /* 无伤 + 清空全部障碍：额外加成 */
  const perfect = !S.tookDamage && S.obstacles.length === 0;
  if (perfect) gain = Math.round(gain * 1.5) + 100;
  /* 重复通关收益减半 */
  if (!first) gain = Math.round(gain * 0.5);
  S.gold += gain;
  if (S.levelIndex + 1 < LEVELS.length) {
    S.unlocked = Math.max(S.unlocked, Math.min(LEVELS.length, S.levelIndex + 2));
  }
  saveGame();
  submitRank();
  renderTop();

  const last = S.levelIndex >= LEVELS.length - 1;
  const next = LEVELS[S.levelIndex + 1];
  const btns = [];
  if (!last) {
    btns.push({ label: '进入下一关', primary: true, onClick: () => {
      loadLevel(S.levelIndex + 1, S.eliteMode && !!S.eliteUnlocked[S.levelIndex + 1]);
    } });
  }
  btns.push({ label: '返回主页', onClick: () => showScreen('home') });
  btns.push({ label: '重打本关', onClick: () => loadLevel(S.levelIndex, S.eliteMode) });

  showOverlay(
    last ? '全部通关！' : `第 ${S.levelIndex + 1} 关完成`,
    `局内剩余 <b>${remain}</b> × 基地血量 <b>${S.lives}</b> ÷ 100 = <b>${gain}</b> 商店金币${first ? '（首次通关）' : '（重复通关收益减半）'}<br>` +
    (perfect ? '<b style="color:#6bff8a">无伤 + 清空全部障碍：结算 ×1.5 并额外 +100 金币</b><br>' : '') +
    (last ? '你守住了终焉之核。<br>' : `下一关：${next.name}　携带上限 ${next.carry} 种炮塔<br>`) +
    `商店金币：<b>${S.gold}</b>` + unlockMsg,
    btns
  );
}

function pvpWin() {
  if (!S.pvp || S.pvp.over) return;
  S.pvp.over = true;
  S.state = 'pvpwin';
  const opp = S.pvp.opp;
  const sameTier = rankTier(S.rank).name === rankTier(opp.rank).name;
  const diff = sameTier ? 0 : (opp.rank - S.rank) * 5;
  const gain = Math.max(0, Math.round((S.lives * S.battleGold + diff) / 100));
  S.gold += gain;
  S.rank = Math.max(0, S.rank + 30);
  saveGame();
  submitRank();
  renderTop();
  const diffText = diff ? ` ${diff > 0 ? '+' : '−'} 排位差 ${Math.abs(diff)}` : '（同段位不计排位差）';
  showOverlay('联机胜利', `对手 ${opp.name} 已倒下，你坚持了 ${Math.round(S.pvp.t)} 秒。<br>` +
    `结算：(基地血量 <b>${S.lives}</b> × 剩余金币 <b>${S.battleGold}</b>${diffText}) ÷ 100 = <b>${gain}</b> 商店金币<br>` +
    `商店金币：<b>${S.gold}</b>　排位分 +30 → <b>${S.rank}</b>（${rankTier(S.rank).name}）`, [
    { label: '再来一局', primary: true, onClick: openPvpMatch },
    { label: '返回主页', onClick: () => showScreen('home') }
  ]);
}

function pvpLose() {
  if (!S.pvp || S.pvp.over) return;
  S.pvp.over = true;
  S.state = 'pvpdead';
  const opp = S.pvp.opp;
  S.rank = Math.max(0, S.rank - 20);
  saveGame();
  submitRank();
  renderTop();
  showOverlay('联机失败', `你坚持了 <b>${Math.round(S.pvp.t)}</b> 秒，${opp.name} 仍在场上。<br>` +
    `排位分 −20 → <b>${S.rank}</b>（${rankTier(S.rank).name}）<br>局内金币不会结算。`, [
    { label: '再试一次', primary: true, onClick: openPvpMatch },
    { label: '返回主页', onClick: () => showScreen('home') }
  ]);
}

function gameOver() {
  if (S.pvp) { pvpLose(); return; }
  if (S.state === 'dead') return;
  S.state = 'dead';
  if (window.SFX) SFX.play('lose', .5);
  saveGame();
  renderTop();
  showOverlay('防线失守', `第 ${S.levelIndex + 1} 关第 ${S.wave} 波被攻破，局内金币不会结算。<br>商店金币、蓝图与芯片均会保留。`, [
    { label: '重开本关', primary: true, onClick: () => { loadLevel(S.levelIndex, S.eliteMode); } },
    { label: '返回主页', onClick: () => showScreen('home') }
  ]);
}

function showOverlay(title, text, buttons) {
  $('#ovTitle').textContent = title;
  $('#ovText').innerHTML = text;
  const host = $('#ovBtns');
  host.innerHTML = '';
  buttons.forEach(b => {
    const btn = document.createElement('button');
    btn.textContent = b.label;
    btn.className = b.primary ? 'primary' : 'ghost';
    btn.onclick = () => {
      $('#overlay').classList.add('hidden');
      if (b.onClick) b.onClick();
    };
    host.appendChild(btn);
  });
  $('#overlay').classList.remove('hidden');
  hideTowerInfo();
}

/* ---------------------- 顶栏 ---------------------- */
function renderTop() {
  if (!S.cfg) return;
  const cfg = S.cfg;
  $('#stLevel').textContent = cfg.pvp ? '联机对战' : `${S.levelIndex + 1} · ${cfg.world + 1}-${cfg.index + 1}`;
  $('#stWave').textContent = cfg.pvp ? `第 ${S.wave} 波 / 无尽` : `${S.wave}/${S.wavePlan.length}`;
  $('#stGold').textContent = S.battleGold;
  $('#stLives').textContent = S.lives;
  $('#stCarry').textContent = `${S.usedKinds.size}/${cfg.carry}`;
  const pvpStat = $('#pvpStat');
  if (pvpStat) {
    if (S.pvp) {
      pvpStat.style.display = '';
      const left = Math.max(0, Math.ceil(S.pvp.target - S.pvp.t));
      $('#stPvp').textContent = S.pvp.over ? `${S.pvp.opp.name} 已结束` : `${S.pvp.opp.name} ${left}s`;
    } else {
      pvpStat.style.display = 'none';
    }
  }
  if (S.modal) $('#modalGold').textContent = `商店金币 ${S.gold}`;
  const btn = $('#btnWave');
  if (S.waveActive) {
    btn.textContent = '波次进行中…';
    btn.disabled = true;
  } else if (S.wave >= S.wavePlan.length) {
    btn.textContent = '全部波次完成';
    btn.disabled = true;
  } else {
    const t = Math.max(0, Math.ceil(S.nextWaveT));
    btn.textContent = `${S.wave === 0 ? '开始波次' : `下一波 ${S.wave + 1}`} · ${t}s`;
    btn.disabled = false;
  }
}

/* ---------------------- 战斗渲染 ---------------------- */
function hpBar(x, y, w, h, pct, color) {
  pct = Math.max(0, Math.min(1, pct));
  ctx.fillStyle = 'rgba(0,0,0,0.75)';
  ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w * pct, h);
}

function drawMarkers() {
  const a = S.points[0], b = S.points[S.points.length - 1];
  ctx.save();
  ctx.translate(a.x, a.y);
  ctx.strokeStyle = 'rgba(120,220,255,0.7)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 16 + Math.sin(S.time * 3) * 2, 0, Math.PI * 2);
  ctx.stroke();
  circle(ctx, 0, 0, 5, 'rgba(150,235,255,0.8)');
  ctx.restore();

  ctx.save();
  ctx.translate(b.x, b.y);
  const p = 0.5 + 0.5 * Math.sin(S.time * 2.5);
  circle(ctx, 0, 0, 14, `rgba(255,77,109,${0.15 + p * 0.2})`);
  ctx.strokeStyle = 'rgba(255,120,150,0.85)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 13, 0, Math.PI * 2);
  ctx.stroke();
  poly(ctx, [[0, -8], [7, 7], [-7, 7]], 'rgba(255,140,165,0.9)');
  ctx.restore();
}

function drawTower(t) {
  ctx.save();
  ctx.translate(t.x, t.y);
  if (t.kind === 'device') drawDeviceArt(ctx, t.def, 46, S.time, {});
  else drawTowerArt(ctx, t.def, 46, S.time, {});
  ctx.restore();

  if (t.chips && t.chips.length) {
    const n = t.chips.length;
    for (let i = 0; i < n; i++) {
      const chip = CHIP_MAP[t.chips[i]];
      if (!chip) continue;
      const x = t.x - (n - 1) * 4 + i * 8;
      const y = t.y + 20;
      ctx.fillStyle = RARITY[chip.rarity].color;
      ctx.fillRect(x - 2, y - 2, 4, 4);
    }
  }

  if (t.hp < t.maxHp) {
    hpBar(t.x - 18, t.y - 30, 36, 4, t.hp / t.maxHp,
      t.kind === 'device' ? '#ff9f43' : '#6bff8a');
  }

  const tdots = [];
  if (t.stunT > 0) tdots.push('#c9d6ff');
  if (t.blindT > 0) tdots.push('#ffe066');
  if (t.burnT > 0) tdots.push('#ff7a3d');
  if (tdots.length) {
    const y = t.y - 36;
    const x0 = t.x - (tdots.length - 1) * 3;
    tdots.forEach((c, i) => circle(ctx, x0 + i * 6, y, 2, c));
  }

  if (t.kind === 'tower' && t.def.skill && t.def.skill.type === 'auto') {
    const ready = t.skillCd <= 0;
    circle(ctx, t.x + 15, t.y - 20, 3.2, ready ? '#ffd166' : 'rgba(120,140,160,0.5)');
  }
  if (t.stunT > 0) {
    circle(ctx, t.x, t.y - 34, 5, 'rgba(143,214,255,0.95)');
    ctx.strokeStyle = '#0b0f14';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(t.x + 1, t.y - 37);
    ctx.lineTo(t.x - 2, t.y - 33);
    ctx.lineTo(t.x + 2, t.y - 33);
    ctx.lineTo(t.x - 1, t.y - 30);
    ctx.stroke();
  }

  if (S.selected === t) {
    ctx.strokeStyle = 'rgba(120,220,255,0.9)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    const r = (t.stats.range || 0) * CELL;
    if (r > 0) {
      ctx.beginPath();
      ctx.arc(t.x, t.y, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.strokeRect(t.cell.x * CELL + 2, t.cell.y * CELL + 2, CELL - 4, CELL - 4);
  }
}

function drawEnemy(e) {
  const s = e.def.boss ? 64 : e.def.elite ? 54 : 38;
  ctx.save();
  ctx.translate(e.x, e.y);
  if (e.shieldT > 0) {
    ctx.strokeStyle = 'rgba(127,224,255,0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, s * 0.46 + Math.sin(S.time * 6) * 1.5, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (e.slowT > 0 || e.totemT > 0) {
    circle(ctx, 0, 4, s * 0.44, 'rgba(120,220,255,0.13)');
  }
  if (e.enraged) {
    circle(ctx, 0, 0, s * 0.5, 'rgba(255,77,109,0.18)');
  }
  if (e.def.skills && e.def.skills.indexOf('aura') >= 0) {
    ctx.strokeStyle = 'rgba(255,209,102,0.5)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 5]);
    ctx.beginPath();
    ctx.arc(0, 0, 3 * CELL, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  /* 状态表现 */
  if (e.phase2) {
    ctx.strokeStyle = 'rgba(255,59,107,0.75)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, s * 0.55 + Math.sin(S.time * 5) * 2, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (e.burnT > 0) {
    for (let i = 0; i < 3; i++) {
      const p = (S.time * 1.6 + i * 0.33) % 1;
      circle(ctx, Math.sin(i * 2 + S.time * 3) * s * 0.24, s * 0.28 - p * s * 0.55, 2, hexA('#ff7a3d', 1 - p));
    }
  }
  if (e.shockT > 0) {
    ctx.strokeStyle = hexA('#9fd8ff', 0.55 + 0.4 * Math.sin(S.time * 20));
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-s * 0.34, -2);
    ctx.lineTo(-s * 0.14, -8);
    ctx.lineTo(0, 2);
    ctx.lineTo(s * 0.16, -7);
    ctx.lineTo(s * 0.34, 1);
    ctx.stroke();
  }
  if (e.bleedT > 0) {
    for (let i = 0; i < 2; i++) {
      const p = (S.time * 1.1 + i * 0.5) % 1;
      circle(ctx, (i ? 1 : -1) * s * 0.18, s * 0.3 + p * s * 0.2, 1.8, hexA('#ff4d6d', 1 - p));
    }
  }
  if (e.blindT > 0) {
    ctx.strokeStyle = hexA('#ffe066', 0.55);
    ctx.lineWidth = 1.5;
    ctx.setLineDash([3, 4]);
    ctx.beginPath();
    ctx.arc(0, 0, s * 0.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  if (e.stunT > 0) {
    for (let i = 0; i < 3; i++) {
      const ang = S.time * 4 + i * 2.1;
      circle(ctx, Math.cos(ang) * s * 0.3, -s * 0.55 + Math.sin(ang) * 3, 1.8, '#ffe066');
    }
  }
  if (e.dir < 0) ctx.scale(-1, 1);
  drawEnemyArt(ctx, e.def, s, S.time + e.seed, {});
  ctx.restore();

  const w = e.def.boss ? 64 : e.def.elite ? 52 : 28;
  hpBar(e.x - w / 2, e.y - (e.def.elite ? 44 : 30), w, 4, e.hp / e.maxHp,
    e.def.boss ? '#ff3b6b' : e.def.elite ? '#ff9f43' : '#6bff8a');

  /* 状态色点 */
  const dots = [];
  if (e.burnT > 0) dots.push('#ff7a3d');
  if (e.bleedT > 0) dots.push('#ff4d6d');
  if (e.shockT > 0) dots.push('#9fd8ff');
  if (e.blindT > 0) dots.push('#ffe066');
  if (e.stunT > 0) dots.push('#c9d6ff');
  if (e.slowT > 0 || e.totemT > 0) dots.push('#7fe0ff');
  if (e.phase2) dots.push('#ff3b6b');
  if (dots.length) {
    const y = e.y - (e.def.elite ? 50 : 36);
    const x0 = e.x - (dots.length - 1) * 3;
    dots.forEach((c, i) => circle(ctx, x0 + i * 6, y, 2, c));
  }
  if (e.def.elite && (S.eliteShown <= 6 || e.def.boss)) {
    const label = (e.def.boss ? '★ ' : '◆ ') + e.def.name;
    ctx.font = 'bold 9px "Courier New", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(8,12,18,0.75)';
    const tw = ctx.measureText(label).width + 8;
    const ty = e.y - (e.def.boss ? 52 : 48);
    ctx.fillRect(e.x - tw / 2, ty - 9, tw, 12);
    ctx.fillStyle = e.def.boss ? '#ff8fa8' : '#ffd166';
    ctx.fillText(label, e.x, ty);
    ctx.textAlign = 'left';
  }
}

function drawAlly(a) {
  const s = a.type === 'drone' ? 34 : 32;
  ctx.save();
  ctx.translate(a.x, a.y);
  ctx.strokeStyle = 'rgba(111,227,196,0.45)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.ellipse(0, s * 0.3, s * 0.34, s * 0.12, 0, 0, 6.283);
  ctx.stroke();
  if (a.life < 1.5) ctx.globalAlpha = Math.max(0, a.life / 1.5);
  drawRobotArt(ctx, a.robot, s, S.time + a.seed, { angle: a.angle });
  ctx.restore();
  /* 机器人血条 */
  if (a.hp < a.maxHp) {
    const pct = Math.max(0, a.hp / a.maxHp);
    ctx.fillStyle = 'rgba(0,0,0,0.75)';
    ctx.fillRect(a.x - 11, a.y - 25, 22, 4);
    ctx.fillStyle = pct > 0.45 ? '#6bff8a' : '#ff6b6b';
    ctx.fillRect(a.x - 10, a.y - 24, 20 * pct, 2);
  }
}

function drawHover() {
  if (!S.buildSel || !S.hover) return;
  const cell = S.hover;
  const onPath = S.pathSet.has(cell.x + ',' + cell.y);
  const occupied = !!towerAtCell(cell);
  let valid = !occupied && (S.buildSel.kind === 'device' ? onPath : !onPath);
  if (S.buildSel.kind === 'device' && onPath) {
    const idx = S.pathCells.findIndex(c => c.x === cell.x && c.y === cell.y);
    if (idx < 2 || idx > S.pathCells.length - 3) valid = false;
  }
  const col = valid ? 'rgba(110,255,150,0.85)' : 'rgba(255,90,110,0.85)';

  ctx.save();
  ctx.strokeStyle = col;
  ctx.lineWidth = 2;
  ctx.fillStyle = valid ? 'rgba(110,255,150,0.12)' : 'rgba(255,90,110,0.12)';
  ctx.fillRect(cell.x * CELL + 1, cell.y * CELL + 1, CELL - 2, CELL - 2);
  ctx.strokeRect(cell.x * CELL + 1, cell.y * CELL + 1, CELL - 2, CELL - 2);
  ctx.restore();

  const info = buildSelectionDef(S.buildSel);
  if (!info) return;
  const cx = cell.x * CELL + CELL / 2, cy = cell.y * CELL + CELL / 2;
  ctx.save();
  ctx.globalAlpha = 0.55;
  ctx.translate(cx, cy);
  if (S.buildSel.kind === 'device') drawDeviceArt(ctx, info.def, 46, S.time, { aura: false });
  else drawTowerArt(ctx, info.def, 46, S.time, { aura: false });
  ctx.restore();

  const stats = computeStats(info.def, info.chips);
  if (stats.range > 0) {
    ctx.strokeStyle = 'rgba(150,220,255,0.35)';
    ctx.setLineDash([5, 6]);
    ctx.beginPath();
    ctx.arc(cx, cy, stats.range * CELL, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

function drawProjectiles() {
  for (const p of S.shots) {
    const k = 1 - p.life / p.max;
    const x = p.x + (p.tx - p.x) * k;
    const y = p.y + (p.ty - p.y) * k;
    circle(ctx, x, y, p.r, p.color);
    ctx.strokeStyle = hexA(p.color, 0.35);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(p.x + (p.tx - p.x) * Math.max(0, k - 0.35), p.y + (p.ty - p.y) * Math.max(0, k - 0.35));
    ctx.lineTo(x, y);
    ctx.stroke();
  }
  for (const b of S.beams) {
    const a = b.life / b.max;
    ctx.strokeStyle = hexA(b.color, a);
    ctx.lineWidth = b.w * a + 0.5;
    ctx.beginPath();
    ctx.moveTo(b.x1, b.y1);
    ctx.lineTo(b.x2, b.y2);
    ctx.stroke();
    ctx.strokeStyle = `rgba(255,255,255,${a * 0.8})`;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

function drawParticles() {
  for (const p of S.particles) {
    const a = p.life / p.max;
    if (p.text) {
      ctx.fillStyle = hexA(p.color, Math.min(1, a * 1.6));
      ctx.font = 'bold 11px "Courier New", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(p.text, p.x, p.y);
      ctx.textAlign = 'left';
    } else {
      ctx.fillStyle = hexA(p.color, a);
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
  }
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingEnabled = false;
  if (S.terrain) ctx.drawImage(S.terrain, 0, 0);
  drawMarkers();
  drawHover();
  drawObstacles();

  const all = S.towers.slice().sort((a, b) => a.y - b.y);
  for (const t of all) drawTower(t);
  S.eliteShown = 0;
  for (const e of S.enemies) if (e.def.elite) S.eliteShown++;
  for (const e of S.enemies.slice().sort((a, b) => a.y - b.y)) drawEnemy(e);
  for (const a of S.allies.slice().sort((p, q) => p.y - q.y)) drawAlly(a);
  drawProjectiles();
  drawWaves();
  drawFx();
  drawParticles();

  if (S.waveActive) {
    ctx.fillStyle = 'rgba(8,12,18,0.72)';
    rrect(ctx, 10, 10, 150, 26, 4);
    ctx.fill();
    ctx.fillStyle = '#9fe6ff';
    ctx.font = 'bold 12px "Courier New", monospace';
    const left = S.enemies.length + S.waveQueue.length;
    ctx.fillText(`WAVE ${S.wave}  剩余 ${left}`, 20, 28);
  }
}

/* ---------------------- 建筑详情 ---------------------- */
function showTowerInfo(t) {
  const box = $('#towerInfo');
  if (!t || S.towers.indexOf(t) < 0) { box.classList.add('hidden'); return; }
  box.classList.remove('hidden');
  const st = t.stats;
  const chips = (t.chips || []).map(id => CHIP_MAP[id]).filter(Boolean);
  const def = t.def;
  let html = `<div class="ti-head"><b style="color:${RARITY[def.rarity].color}">${t.name}</b>
    <span>${t.kind === 'device' ? '装置' : '炮塔'}${t.free ? ' · 初始' : ''}</span></div>`;
  html += `<div class="ti-line">生命 <b>${Math.max(0, Math.round(t.hp))}</b> / ${t.maxHp}</div>`;
  if (t.kind === 'tower' && st.elements && st.elements.length) {
    const parts = st.elements.filter(k => k !== 'none' && ELEMENTS[k]).map(k => {
      const el = ELEMENTS[k];
      const beats = ELEMENTS[el.strong];
      return `<b style="color:${el.color}">${el.name}</b>${beats ? `（克${beats.name}）` : ''}`;
    });
    if (parts.length) html += `<div class="ti-line">元素 ${parts.join(' · ')}</div>`;
    const rb = def.mechRobot && MECH_ROBOT_MAP[def.mechRobot];
    if (rb) {
      html += `<div class="ti-line">专属僚机 <b style="color:${rb.color}">${rb.name}</b> · ${ROBOT_TYPES[rb.type].name}</div>`;
    }
  }
  if (t.chipSkill) {
    html += `<div class="ti-skill">芯片技能 ${CHIP_SKILL_NAME[t.chipSkill] || t.chipSkill}（自动）<br>冷却 ${CHIP_SKILL_CD[t.chipSkill] || 8}s</div>`;
  }
  if (t.kind === 'tower') {
    html += `<div class="ti-line">伤害 <b>${Math.round(st.dmg)}</b> · 攻速 <b>${st.rate.toFixed(2)}</b>/s · 射程 <b>${st.range.toFixed(1)}</b></div>`;
    if (st.crit) html += `<div class="ti-line">暴击 <b>${Math.round(st.crit * 100)}%</b> · 对精英 <b>+${Math.round(st.eliteMul * 100)}%</b></div>`;
    if (st.splash) html += `<div class="ti-line">溅射半径 <b>${st.splash}</b> 格</div>`;
    if (st.chain) html += `<div class="ti-line">连锁 <b>${st.chain}</b> 个目标</div>`;
    if (st.dot || st.burn) html += `<div class="ti-line">持续伤害 <b>${st.dot + st.burn}</b>/s</div>`;
    if (st.heal) html += `<div class="ti-line">修复装置 <b>${Math.round(st.heal * st.healMul)}</b>/s</div>`;
  } else {
    if (st.reflect) html += `<div class="ti-line">反伤 <b>${st.reflect}</b>/s</div>`;
    if (st.regen) html += `<div class="ti-line">自愈 <b>${st.regen}</b>/s</div>`;
    if (st.auraDps) html += `<div class="ti-line">光环伤害 <b>${st.auraDps}</b>/s · 减速 ${Math.round(st.auraSlow * 100)}%</div>`;
  }
  if (def.skill) {
    const remain = def.skill.type === 'auto' ? `　冷却 ${Math.max(0, t.skillCd).toFixed(1)}s` : '　被动';
    html += `<div class="ti-skill">技能 ${def.skill.name}（${def.skill.type === 'auto' ? '自动' : '被动'}）${remain}<br>${def.skill.desc}</div>`;
  }
  html += `<div class="ti-chips">${chips.length
    ? chips.map(c => `<span style="color:${RARITY[c.rarity].color};border-color:${hexA(RARITY[c.rarity].color, 0.5)}">${c.name.replace('芯片', '')}</span>`).join('')
    : '<i>未镶嵌芯片</i>'}</div>`;
  html += `<div class="ti-btns"><button id="renameBtn">改名</button>
    <button id="sellBtn">拆除 +${Math.round((t.cost || 0) * 0.5)}</button></div>`;
  box.innerHTML = html;

  const rb = $('#renameBtn');
  rb.onclick = () => {
    askName('命名：' + def.name, t.name, v => {
      const nm = v || nameOf(def);
      t.name = nm;
      if (v) S.names['bp:' + def.id] = v;
      else delete S.names['bp:' + def.id];
      saveGame();
      renderBuild();
      if (S.towers.indexOf(t) >= 0) showTowerInfo(t);
    });
  };
  const sb = $('#sellBtn');
  sb.onclick = () => {
    const back = Math.round((t.cost || 0) * 0.5);
    const i = S.towers.indexOf(t);
    if (i >= 0) S.towers.splice(i, 1);
    S.battleGold += back;
    S.selected = null;
    hideTowerInfo();
    if (window.SFX) SFX.play('sell', .35);
    saveGame();
    renderTop();
    toast(back ? `已拆除，返还 ${back} 局内金币` : '已拆除');
  };
}

function hideTowerInfo() {
  $('#towerInfo').classList.add('hidden');
}

/* ---------------------- 输入 ---------------------- */
canvas.addEventListener('mousemove', e => {
  S.hover = cellFromEvent(e);
});
canvas.addEventListener('mouseleave', () => { S.hover = null; });
canvas.addEventListener('contextmenu', e => {
  e.preventDefault();
  S.buildSel = null;
  S.selected = null;
  hideTowerInfo();
  renderBuild();
});
canvas.addEventListener('click', e => {
  const cell = cellFromEvent(e);
  if (!cell) return;
  const existing = towerAtCell(cell);
  if (existing) {
    S.selected = existing;
    S.buildSel = null;
    showTowerInfo(existing);
    renderBuild();
    return;
  }
  if (S.buildSel) { tryBuild(cell); return; }
  const ob = S.obstacles.find(o => o.cell.x === cell.x && o.cell.y === cell.y);
  if (ob) { toast(`${OBSTACLE_NAMES[ob.type]}　生命 ${Math.round(ob.hp)} / ${ob.maxHp}　清除可得 ${ob.gold} 金币`); return; }
  S.selected = null;
  hideTowerInfo();
});

$('#btnWave').onclick = startWave;
$('#btnSpeed').onclick = () => {
  S.speed = S.speed === 1 ? 2 : S.speed === 2 ? 3 : 1;
  $('#btnSpeed').textContent = '×' + S.speed;
};
function setPaused(v) {
  if (S.screen !== 'battle' || S.state !== 'playing') return;
  S.paused = !!v;
  const b = $('#btnPause');
  if (b) b.textContent = S.paused ? '继续' : '暂停';
  const tag = $('#pauseTag');
  if (tag) tag.classList.toggle('hidden', !S.paused);
  toast(S.paused ? '已暂停：战斗全部冻结，仍可继续建造' : '继续战斗');
}
$('#btnPause').onclick = () => setPaused(!S.paused);
$('#btnHome').onclick = () => showScreen('home');
$('#btnShop').onclick = () => openModal('shop');
$('#btnForge').onclick = () => openModal('forge');
$('#btnCodex').onclick = () => openModal('codex');
$('#btnRank').onclick = openRank;
$('#btnPvp').onclick = openPvpMatch;
const buildSearchEl = $('#buildSearch');
if (buildSearchEl) buildSearchEl.addEventListener('input', () => renderBuild());
$('#btnReset').onclick = openResetConfirm;
$('#modalClose').onclick = () => {
  closeModal();
  if (S.screen === 'battle') renderBuild();
  else renderHome();
};
$('#modal').addEventListener('click', e => {
  if (e.target === $('#modal')) {
    closeModal();
    if (S.screen === 'battle') renderBuild();
    else renderHome();
  }
});

document.addEventListener('keydown', e => {
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
  if (e.code === 'KeyP' && S.screen === 'battle' && !S.modal) {
    e.preventDefault();
    setPaused(!S.paused);
    return;
  }
  if (e.key === 'Escape') {
    if (S.modal) {
      closeModal();
      if (S.screen === 'battle') renderBuild(); else renderHome();
      return;
    }
    S.buildSel = null;
    S.selected = null;
    hideTowerInfo();
    renderBuild();
  } else if (e.code === 'Space') {
    e.preventDefault();
    startWave();
  }
});

/* ---------------------- 主循环 ---------------------- */
let lastT = performance.now();
let lastPreview = 0;
function frame(now) {
  let dt = (now - lastT) / 1000;
  lastT = now;
  if (dt > 0.05) dt = 0.05;
  if (!S.paused) update(dt * S.speed);
  if (S.screen === 'battle') draw();
  if (now - lastPreview > 50) {
    lastPreview = now;
    paintPreviews();
  }
  requestAnimationFrame(frame);
}

function fitCanvas() {
  const stage = $('#stage');
  if (!stage) return;
  const r = stage.getBoundingClientRect();
  if (r.width < 40 || r.height < 40) return;
  const pad = 10;
  const scale = Math.min(
    (r.width - pad * 2) / canvas.width,
    (r.height - pad * 2) / canvas.height
  );
  const s = Math.max(0.2, scale);
  canvas.style.width = Math.floor(canvas.width * s) + 'px';
  canvas.style.height = Math.floor(canvas.height * s) + 'px';
}

window.addEventListener('resize', fitCanvas);
if (window.ResizeObserver) new ResizeObserver(fitCanvas).observe($('#stage'));

/* ---------------------- 启动 ---------------------- */
loadProfile();
loadGame();
rollShop();
renderHome();
if (saveWiped) toast('抱歉，我们更新了机制，所以你丢失了记录', 6000);
if (!profile.name && !profile.asked) openModal('profile');
$('#btnSpeed').textContent = '×' + S.speed;
fitCanvas();
requestAnimationFrame(frame);
