/* =========================================================
   塔防游戏中心 · 主页逻辑
   游戏目录 + 本地游玩记录 + 分区推荐 + 搜索
   ========================================================= */

const DAY = 86400000;
const HISTORY_KEY = 'tdhub_history_v1';

/* 游戏目录：以后新增游戏，往这里加一项即可自动进入搜索与推荐 */
const GAMES = [
  {
    id: 'chiptd',
    name: 'CHIP TD · 芯片塔防',
    short: 'CHIP TD',
    heroTitle: 'CHIP <span>TD</span> · 芯片塔防',
    sub: '225 座炮塔 · 500 关 · 芯片构筑',
    desc: '把芯片嵌进炮塔，叠出成倍的伤害。元素克制、精英技能、机械母巢，在五个世界里守住最后一道防线。',
    tags: ['塔防', '策略', '像素', '芯片构筑', '肉鸽'],
    url: 'chiptd/chiptd.html',
    addedAt: Date.parse('2026-11-18T00:00:00+08:00'),
    hot: 92,
    stats: [['500', '关卡'], ['225', '炮塔'], ['240', '怪物'], ['12', 'BOSS']],
    featured: true
  },
  {
    id: 'trees',
    name: '大树大战精英尸',
    short: '大树大战精英尸',
    heroTitle: '大树 <span>大战</span> 精英尸',
    sub: '21 关冒险 · 26 种基础树 · 45 种融合',
    desc: '在月夜林场摆下会射松果的树。通关一关解锁一棵新树，把两棵树种在同一格就会融合；除了固定配方，任何组合也能自由融合并继续叠合。',
    tags: ['塔防', '策略', '融合', '闯关', '像素'],
    url: 'trees/trees.html',
    addedAt: Date.parse('2026-11-21T00:00:00+08:00'),
    hot: 88,
    stats: [['21', '关卡'], ['26', '基础树'], ['45', '融合'], ['31', '僵尸']]
  },
  {
    id: 'hexwar',
    name: 'HEXWAR · 六角争霸',
    short: 'HEXWAR 六角争霸',
    heroTitle: 'HEX<span>WAR</span> · 六角争霸',
    sub: '2-4 人联机 · 12 种族 · 六角战场',
    desc: '在六角大陆上挖金、造塔、养兵。每回合先画好行军路线，让步兵踩住金矿，再靠塔群和主塔碾过对手。支持自由混战与 2v2。',
    tags: ['塔防', '联机', '策略', '六角', 'PVP'],
    url: 'hexwar/index.html',
    addedAt: Date.parse('2026-11-22T00:00:00+08:00'),
    hot: 86,
    stats: [['4', '联机人数'], ['12', '种族'], ['1141', '地块'], ['2', '模式']]
  },
  {
    id: 'maze',
    name: 'MAZE TD · 迷宫塔防',
    short: 'MAZE TD',
    heroTitle: 'MAZE <span>TD</span> · 迷宫塔防',
    sub: '自由建造迷宫 · 10 波 Roguelike · 四塔协同',
    desc: '在 16×16 网格上放塔造迷宫，逼敌人绕远，同时塔要够狠。每波结束三选一强化，箭/冰/爆/特斯拉四塔链出不同战术。',
    tags: ['塔防', '迷宫', '肉鸽', '策略'],
    url: 'maze/maze.html',
    addedAt: Date.parse('2026-12-15T00:00:00+08:00'),
    hot: 78,
    stats: [['16', '网格'], ['4', '塔种'], ['5', '敌种'], ['10', '波次']],
    featured: true
  },
  {
    id: 'reverse',
    name: 'REVERSE TD · 反向塔防',
    short: 'REVERSE TD',
    heroTitle: 'REVERSE <span>TD</span> · 反向塔防',
    sub: '你是进攻方 · 6 种兵种 · 8 轮破 AI 防线',
    desc: '这回你当进攻方！在起点前部署兵牌，派它们沿路径冲向 AI 防线。盾兵扛伤害、弓手远程清塔、狂战士暴力冲锋。每轮结束三选一强化。',
    tags: ['塔防', '反向', '策略', '单机'],
    url: 'reverse/reverse.html',
    addedAt: Date.parse('2026-12-15T00:00:00+08:00'),
    hot: 72,
    stats: [['6', '兵种'], ['3', 'AI塔'], ['8', '轮次'], ['∞', '乐趣']],
    featured: true
  },
  {
    id: 'rhythm',
    name: 'RHYTHM TD · 节奏塔防',
    short: 'RHYTHM TD',
    heroTitle: 'RHYTHM <span>TD</span> · 节奏塔防',
    sub: 'BPM 100 · 固定路径 · 每拍放塔',
    desc: '节拍器一直走！敌人沿蛇形路径从入到出，每 600ms 一拍这一拍里你可以放塔。音符塔单体、和弦塔连发、休止塔减速、波塔溅射。',
    tags: ['塔防', '节奏', '音游', '休闲'],
    url: 'rhythm/rhythm.html',
    addedAt: Date.parse('2026-12-15T00:00:00+08:00'),
    hot: 68,
    stats: [['4', '塔种'], ['5', '敌种'], ['♪', '节拍'], ['∞', '音浪']]
  }
];

/* ---------------- 数据工具 ---------------- */
function byId(id) {
  return GAMES.find(g => g.id === id) || null;
}

function readHistory() {
  try {
    const d = JSON.parse(localStorage.getItem(HISTORY_KEY) || '{}');
    return d && typeof d === 'object' ? d : {};
  } catch (e) {
    return {};
  }
}

let playHistory = readHistory();
let playedIds = Object.keys(playHistory).filter(id => byId(id));

/* 从游戏页返回时（含后退缓存），重新读取游玩记录 */
function syncHistory() {
  playHistory = readHistory();
  playedIds = Object.keys(playHistory).filter(id => byId(id));
}

const isNew = g => Date.now() - g.addedAt < 30 * DAY;
const isHot = g => (g.hot || 0) >= 80;

function lastText(ts) {
  if (!ts) return '';
  const d = Date.now() - ts;
  if (d < 60e3) return '刚刚玩过';
  if (d < 3600e3) return Math.round(d / 60e3) + ' 分钟前';
  if (d < DAY) return Math.round(d / 3600e3) + ' 小时前';
  if (d < 30 * DAY) return Math.round(d / DAY) + ' 天前';
  return Math.round(d / (30 * DAY)) + ' 个月前';
}

/* 玩过的游戏里出现最多的标签 */
function tasteTags() {
  const score = {};
  playedIds.forEach(id => {
    const g = byId(id);
    if (!g) return;
    const w = Math.max(1, playHistory[id].plays || 1);
    g.tags.forEach(t => { score[t] = (score[t] || 0) + w; });
  });
  return Object.keys(score).sort((a, b) => score[b] - score[a]);
}

/* ---------------- 封面绘制 ---------------- */
let artSeq = 0;

function chipArt() {
  const u = 'td' + (++artSeq);
  return `<svg viewBox="0 0 320 170" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <linearGradient id="${u}s" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#0e1721"/><stop offset="1" stop-color="#080d13"/>
      </linearGradient>
      <radialGradient id="${u}g" cx=".5" cy=".62" r=".55">
        <stop offset="0" stop-color="#4cc9f0" stop-opacity=".42"/>
        <stop offset="1" stop-color="#4cc9f0" stop-opacity="0"/>
      </radialGradient>
      <pattern id="${u}p" width="20" height="20" patternUnits="userSpaceOnUse">
        <path d="M20 0H0V20" fill="none" stroke="#1d2c3a" stroke-width="1"/>
      </pattern>
    </defs>
    <rect width="320" height="170" fill="url(#${u}s)"/>
    <rect width="320" height="170" fill="url(#${u}p)" opacity=".5"/>
    <ellipse cx="160" cy="120" rx="100" ry="46" fill="url(#${u}g)"/>
    <path d="M-10 138h340" stroke="#22303d" stroke-width="18" opacity=".5"/>
    <path d="M-10 138h340" stroke="#2f4354" stroke-width="2" stroke-dasharray="10 12" opacity=".75"/>
    <circle cx="160" cy="72" r="36" fill="#4cc9f0" opacity=".07"/>
    <path d="M126 132h68l-11-19h-46z" fill="#2f8fb8"/>
    <path d="M139 113h42l-6-37h-30z" fill="#ffb020"/>
    <path d="M137 76h46l-7-15h-32z" fill="#ffd166"/>
    <rect x="152" y="33" width="16" height="28" rx="3" fill="#ffd166"/>
    <rect x="155.5" y="36" width="4" height="20" rx="2" fill="#fff1bf" opacity=".7"/>
    <circle cx="160" cy="29" r="9" fill="#ff3b6b" opacity=".22"/>
    <circle cx="160" cy="29" r="4.6" fill="#ff3b6b"/>
    <g fill="#ff5f7e"><circle cx="52" cy="138" r="3"/><circle cx="88" cy="138" r="2.3"/></g>
    <g fill="#9a6bff"><circle cx="236" cy="138" r="2.6"/><circle cx="272" cy="138" r="3.2"/></g>
    <g fill="#7fd8ff" opacity=".75"><circle cx="120" cy="58" r="1.6"/><circle cx="206" cy="46" r="1.3"/><circle cx="234" cy="86" r="1.2"/></g>
  </svg>`;
}

/* 大树大战精英尸的封面：月夜、草坪、树与僵尸 */
function treeArt() {
  const u = 'tr' + (++artSeq);
  return `<svg viewBox="0 0 320 170" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <linearGradient id="${u}s" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#0a1622"/><stop offset=".55" stop-color="#0a1813"/><stop offset="1" stop-color="#0c1d15"/>
      </linearGradient>
      <radialGradient id="${u}m" cx=".5" cy=".5" r=".5">
        <stop offset="0" stop-color="#dfeaf2" stop-opacity=".35"/>
        <stop offset="1" stop-color="#dfeaf2" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="${u}c" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#59c179"/><stop offset="1" stop-color="#2f7a46"/>
      </linearGradient>
    </defs>
    <rect width="320" height="170" fill="url(#${u}s)"/>
    <g fill="#dff0ff" opacity=".55">
      <circle cx="34" cy="26" r="1.1"/><circle cx="70" cy="14" r=".9"/><circle cx="118" cy="30" r="1"/>
      <circle cx="190" cy="18" r="1"/><circle cx="256" cy="28" r="1.2"/><circle cx="300" cy="12" r=".9"/>
    </g>
    <circle cx="264" cy="38" r="34" fill="url(#${u}m)"/>
    <circle cx="264" cy="38" r="17" fill="#e2edf4"/>
    <circle cx="258" cy="34" r="4" fill="#b9ccd8" opacity=".7"/>
    <path d="M0 118h320v52H0z" fill="#183526"/>
    <g stroke="#234a35" stroke-width="1">
      <path d="M0 131h320"/><path d="M0 146h320"/><path d="M0 161h320"/>
    </g>
    <g fill="#0b1a13">
      <path d="M18 118l10-30 10 30z"/><path d="M44 118l13-38 13 38z"/><path d="M286 118l12-34 12 34z"/><path d="M252 118l9-24 9 24z"/>
    </g>
    <!-- 大树 -->
    <ellipse cx="96" cy="156" rx="34" ry="7" fill="rgba(0,0,0,.35)"/>
    <rect x="90" y="112" width="12" height="42" rx="4" fill="#6b4a2b"/>
    <rect x="90" y="112" width="4" height="42" rx="2" fill="rgba(255,255,255,.12)"/>
    <g fill="#1f4d30">
      <circle cx="78" cy="104" r="18"/><circle cx="114" cy="104" r="18"/><circle cx="96" cy="88" r="20"/>
    </g>
    <g fill="url(#${u}c)">
      <circle cx="79" cy="102" r="15"/><circle cx="113" cy="102" r="15"/><circle cx="96" cy="87" r="17"/>
    </g>
    <g fill="#f4fff0">
      <ellipse cx="89" cy="96" rx="3.6" ry="4.2"/><ellipse cx="103" cy="96" rx="3.6" ry="4.2"/>
    </g>
    <g fill="#16210f">
      <circle cx="90.4" cy="96.8" r="1.8"/><circle cx="104.4" cy="96.8" r="1.8"/>
    </g>
    <circle cx="96" cy="70" r="4" fill="#8a5a32"/>
    <circle cx="96" cy="66.5" r="4.6" fill="#5c3b20"/>
    <!-- 僵尸 -->
    <g>
      <ellipse cx="238" cy="157" rx="18" ry="5" fill="rgba(0,0,0,.35)"/>
      <image x="209" y="97" width="58" height="58" href="assets/zombies/basic.png" style="image-rendering:pixelated"/>
    </g>
    <!-- 铜钱 -->
    <circle cx="196" cy="40" r="12" fill="rgba(255,209,102,.18)"/>
    <image x="181" y="25" width="30" height="30" href="assets/coin.png" style="image-rendering:pixelated"/>
  </svg>`;
}

/* 六角争霸的封面：六角战场、金矿与两座主塔 */
function hexArt() {
  const u = 'hx' + (++artSeq);
  return `<svg viewBox="0 0 320 170" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <linearGradient id="${u}s" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#0a1710"/><stop offset="1" stop-color="#060e09"/>
      </linearGradient>
      <pattern id="${u}h" width="34" height="30" patternUnits="userSpaceOnUse" patternTransform="scale(1.05)">
        <path d="M17 2l13 7.5v15L17 32 4 24.5v-15z" fill="none" stroke="#1c3727" stroke-width="1"/>
      </pattern>
      <radialGradient id="${u}g" cx=".5" cy=".5" r=".5">
        <stop offset="0" stop-color="#ffd166" stop-opacity=".3"/><stop offset="1" stop-color="#ffd166" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="${u}c" cx=".5" cy=".5" r=".5">
        <stop offset="0" stop-color="#4cc9f0" stop-opacity=".22"/><stop offset="1" stop-color="#4cc9f0" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <rect width="320" height="170" fill="url(#${u}s)"/>
    <rect width="320" height="170" fill="url(#${u}h)" opacity=".85"/>
    <ellipse cx="160" cy="98" rx="92" ry="54" fill="url(#${u}g)"/>
    <ellipse cx="66" cy="90" rx="52" ry="42" fill="url(#${u}c)"/>
    <path d="M76 96 L116 74 L160 94 L206 68 L246 88" fill="none" stroke="#ffd166" stroke-width="2" stroke-dasharray="6 6" opacity=".5"/>
    <g>
      <path d="M160 78l11 6.4v12.8L160 104l-11-6.4V84.4z" fill="#3a2c0c" stroke="#a87c1c" stroke-width="1.4"/>
      <circle cx="160" cy="91" r="5" fill="#ffd166"/>
      <path d="M200 42l9 5.2v10.4L200 63l-9-5.2V47.2z" fill="#3a2c0c" stroke="#a87c1c" stroke-width="1.2"/>
      <circle cx="200" cy="53" r="4" fill="#ffd166"/>
      <path d="M120 116l8 4.6v9.2L120 134l-8-4.6v-9.2z" fill="#3a2c0c" stroke="#a87c1c" stroke-width="1.1"/>
      <circle cx="120" cy="126" r="3.4" fill="#ffd166" opacity=".85"/>
    </g>
    <g>
      <path d="M66 70l17 9.8v19.6L66 109l-17-9.8V79.8z" fill="#0b1a13" stroke="#4cc9f0" stroke-width="2.4"/>
      <path d="M66 79l9 5.2v10.4L66 100l-9-5.2V84.2z" fill="#4cc9f0"/>
      <path d="M60 63h12l-6-9z" fill="#4cc9f0" opacity=".8"/>
    </g>
    <g>
      <path d="M254 64l17 9.8v19.6L254 103l-17-9.8V73.8z" fill="#0b1a13" stroke="#ffd166" stroke-width="2.4"/>
      <path d="M254 73l9 5.2v10.4L254 94l-9-5.2V78.2z" fill="#ffd166"/>
      <path d="M248 57h12l-6-9z" fill="#ffd166" opacity=".8"/>
    </g>
    <g>
      <circle cx="102" cy="118" r="7" fill="#0b1510" stroke="#4cc9f0" stroke-width="2"/>
      <circle cx="119" cy="124" r="6" fill="#0b1510" stroke="#4cc9f0" stroke-width="2"/>
      <circle cx="222" cy="112" r="7" fill="#0b1510" stroke="#ffd166" stroke-width="2"/>
      <circle cx="238" cy="104" r="6" fill="#0b1510" stroke="#ffd166" stroke-width="2"/>
    </g>
    <g fill="#dff0ff" opacity=".45">
      <circle cx="42" cy="32" r="1.1"/><circle cx="92" cy="20" r=".9"/><circle cx="284" cy="138" r="1"/>
      <circle cx="272" cy="30" r="1.2"/><circle cx="150" cy="18" r=".8"/>
    </g>
  </svg>`;
}

/* 反向塔防封面：起点部署区、AI 防线、我方兵种向终点冲 */
function reverseArt() {
  const u = 'rv' + (++artSeq);
  return `<svg viewBox="0 0 320 170" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <linearGradient id="${u}s" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="#1a0f18"/><stop offset="1" stop-color="#0f0a14"/>
      </linearGradient>
      <pattern id="${u}g" width="24" height="24" patternUnits="userSpaceOnUse">
        <path d="M24 0H0V24" fill="none" stroke="#2a1a28" stroke-width="1"/>
      </pattern>
      <radialGradient id="${u}a" cx=".15" cy=".5" r=".6">
        <stop offset="0" stop-color="#ff6b8a" stop-opacity=".35"/><stop offset="1" stop-color="#ff6b8a" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="${u}b" cx=".85" cy=".5" r=".6">
        <stop offset="0" stop-color="#ffd166" stop-opacity=".3"/><stop offset="1" stop-color="#ffd166" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <rect width="320" height="170" fill="url(#${u}s)"/>
    <rect width="320" height="170" fill="url(#${u}g)" opacity=".6"/>
    <rect width="320" height="170" fill="url(#${u}a)"/>
    <rect width="320" height="170" fill="url(#${u}b)"/>
    <!-- 路径：从左到右一条通道 -->
    <rect x="0" y="70" width="320" height="30" fill="#1f1122" rx="2"/>
    <path d="M0 85h320" stroke="#ffd166" stroke-width="2" stroke-dasharray="10 6" opacity=".45"/>
    <!-- 起点（入） -->
    <rect x="0" y="70" width="22" height="30" fill="#7ec850" opacity=".3"/>
    <path d="M11 76 L16 85 L11 94" fill="#7ec850"/>
    <!-- 终点（出） -->
    <rect x="298" y="70" width="22" height="30" fill="#ff5f7e" opacity=".3"/>
    <path d="M309 76 L304 85 L309 94" fill="#ff5f7e"/>
    <!-- AI 塔群（右侧） -->
    <g>
      <rect x="232" y="58" width="14" height="14" rx="2" fill="#9ef0a0" opacity=".22"/>
      <path d="M232 58h14v14h-14z" fill="none" stroke="#9ef0a0" stroke-width="1.4"/>
      <text x="239" y="70" font-family="sans-serif" font-size="11" text-anchor="middle" fill="#fff">🏹</text>
      <rect x="210" y="98" width="14" height="14" rx="2" fill="#ffae5e" opacity=".22"/>
      <path d="M210 98h14v14h-14z" fill="none" stroke="#ffae5e" stroke-width="1.4"/>
      <text x="217" y="110" font-family="sans-serif" font-size="11" text-anchor="middle" fill="#fff">💣</text>
      <rect x="252" y="98" width="14" height="14" rx="2" fill="#8ab4ff" opacity=".22"/>
      <path d="M252 98h14v14h-14z" fill="none" stroke="#8ab4ff" stroke-width="1.4"/>
      <text x="259" y="110" font-family="sans-serif" font-size="11" text-anchor="middle" fill="#fff">❄️</text>
    </g>
    <!-- 我方进攻（左侧） -->
    <g>
      <circle cx="60" cy="85" r="9" fill="#1a0b17" stroke="#ff6b8a" stroke-width="2"/>
      <text x="60" y="90" font-family="sans-serif" font-size="10" text-anchor="middle" fill="#fff">🗡️</text>
      <circle cx="85" cy="85" r="9" fill="#1a0b17" stroke="#8ab4ff" stroke-width="2"/>
      <text x="85" y="90" font-family="sans-serif" font-size="10" text-anchor="middle" fill="#fff">🛡️</text>
      <circle cx="110" cy="85" r="9" fill="#1a0b17" stroke="#9ef0a0" stroke-width="2"/>
      <text x="110" y="90" font-family="sans-serif" font-size="10" text-anchor="middle" fill="#fff">🏹</text>
      <!-- 射出的箭矢 -->
      <g stroke="#ffd166" stroke-width="1.6" opacity=".6">
        <line x1="125" y1="82" x2="205" y2="82"/>
        <line x1="125" y1="88" x2="195" y2="88"/>
        <line x1="125" y1="94" x2="215" y2="94"/>
      </g>
    </g>
    <!-- 起点部署区高亮 -->
    <rect x="2" y="58" width="24" height="44" fill="rgba(255,107,138,.12)" stroke="#ff6b8a" stroke-dasharray="3 3" stroke-width="1"/>
    <text x="14" y="111" font-family="sans-serif" font-size="7" fill="#ff6b8a" text-anchor="middle">部署区</text>
    <!-- 装饰 -->
    <g fill="#dff0ff" opacity=".35">
      <circle cx="20" cy="24" r="1"/><circle cx="66" cy="20" r=".9"/><circle cx="260" cy="22" r="1"/>
      <circle cx="304" cy="148" r=".9"/><circle cx="190" cy="148" r="1"/>
    </g>
  </svg>`;
}

/* 节奏塔防封面：蛇形路径 + 节拍器 + 音符敌人 */
function rhythmArt() {
  const u = 'rh' + (++artSeq);
  return `<svg viewBox="0 0 320 170" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <linearGradient id="${u}s" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#081620"/><stop offset="1" stop-color="#03090f"/>
      </linearGradient>
      <radialGradient id="${u}b" cx=".5" cy=".5" r=".55">
        <stop offset="0" stop-color="#ffd166" stop-opacity=".25"/><stop offset="1" stop-color="#ffd166" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="${u}bpm" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="#ffd166"/><stop offset="1" stop-color="#ff9f4d"/>
      </linearGradient>
    </defs>
    <rect width="320" height="170" fill="url(#${u}s)"/>
    <ellipse cx="160" cy="85" rx="140" ry="60" fill="url(#${u}b)"/>
    <!-- 蛇形路径（用 4 段折线） -->
    <path d="M10 34 H310 M310 34 V84 H10 M10 84 V134 H310 M310 134 V150"
          fill="none" stroke="#ffd166" stroke-width="3" stroke-dasharray="8 6" opacity=".5"/>
    <!-- 起点（入） -->
    <circle cx="14" cy="34" r="8" fill="#7ec850"/>
    <text x="14" y="37" font-family="sans-serif" font-size="9" text-anchor="middle" fill="#fff" font-weight="bold">入</text>
    <!-- 终点（出） -->
    <circle cx="306" cy="150" r="8" fill="#ff5f7e"/>
    <text x="306" y="153" font-family="sans-serif" font-size="9" text-anchor="middle" fill="#fff" font-weight="bold">出</text>
    <!-- 音符敌人沿路径走（3 个位置） -->
    <g>
      <circle cx="140" cy="34" r="8" fill="#d14d5b"/>
      <text x="140" y="39" font-family="sans-serif" font-size="12" text-anchor="middle">♩</text>
      <circle cx="200" cy="84" r="8" fill="#ffae5e"/>
      <text x="200" y="89" font-family="sans-serif" font-size="12" text-anchor="middle">♫</text>
      <circle cx="80" cy="134" r="10" fill="#ffd166"/>
      <text x="80" y="140" font-family="sans-serif" font-size="14" text-anchor="middle">𝅝</text>
    </g>
    <!-- 非路径格上的塔 -->
    <g>
      <rect x="28" y="42" width="16" height="16" rx="3" fill="#0a1a20" stroke="#ffd166" stroke-width="1.4"/>
      <text x="36" y="53" font-family="sans-serif" font-size="11" text-anchor="middle">♪</text>
      <rect x="278" y="44" width="16" height="16" rx="3" fill="#0a1a20" stroke="#9ef0a0" stroke-width="1.4"/>
      <text x="286" y="55" font-family="sans-serif" font-size="11" text-anchor="middle">♫</text>
      <rect x="34" y="92" width="16" height="16" rx="3" fill="#0a1a20" stroke="#8ab4ff" stroke-width="1.4"/>
      <text x="42" y="103" font-family="sans-serif" font-size="11" text-anchor="middle">⏸</text>
      <rect x="260" y="102" width="16" height="16" rx="3" fill="#0a1a20" stroke="#c9a7ff" stroke-width="1.4"/>
      <text x="268" y="113" font-family="sans-serif" font-size="11" text-anchor="middle">〰</text>
    </g>
    <!-- BPM 节拍器底部条 -->
    <rect x="20" y="152" width="280" height="10" rx="3" fill="#0a1f28"/>
    <rect x="20" y="152" width="140" height="10" rx="3" fill="url(#${u}bpm)" opacity=".85"/>
    <!-- 节拍 flash -->
    <rect x="20" y="152" width="280" height="10" rx="3" fill="#ffd166" opacity=".12"/>
    <text x="22" y="149" font-family="sans-serif" font-size="8" fill="#5fa8ae">BPM 100</text>
    <!-- 装饰音符 -->
    <g font-family="sans-serif" font-size="16" fill="#ffd166" opacity=".35">
      <text x="286" y="30">♪</text><text x="16" y="78">♫</text><text x="296" y="122">♪</text>
    </g>
  </svg>`;
}

/* 迷宫塔防封面：网格 + 路径高亮 + 四塔 */
function mazeArt() {
  const u = 'mz' + (++artSeq);
  return `<svg viewBox="0 0 320 170" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <linearGradient id="${u}s" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#0a1218"/><stop offset="1" stop-color="#050a0e"/>
      </linearGradient>
      <linearGradient id="${u}path" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="#ffd166" stop-opacity=".7"/><stop offset="1" stop-color="#ffd166" stop-opacity=".1"/>
      </linearGradient>
    </defs>
    <rect width="320" height="170" fill="url(#${u}s)"/>
    <!-- 网格 16×8 cell 20px -->
    ${Array.from({length:8},(_,y)=>Array.from({length:16},(_,x)=>`
      <rect x="${x*20+2}" y="${y*20+5}" width="18" height="18" rx="1.5"
            fill="${((x+y)&1)?'#151e25':'#121a21'}" stroke="#1f2e38" stroke-width=".5"/>
    `).join('')).join('')}
    <!-- 路径高亮（一条弯曲路径） -->
    <path d="M12 14 L72 14 L72 54 L212 54 L212 114 L132 114 L132 154 L308 154"
          fill="none" stroke="url(#${u}path)" stroke-width="14" stroke-linecap="round" stroke-linejoin="round" opacity=".55"/>
    <!-- 起点 -->
    <circle cx="12" cy="14" r="7" fill="#7ec850"/>
    <text x="12" y="18" font-family="sans-serif" font-size="9" text-anchor="middle" fill="#fff" font-weight="bold">起</text>
    <!-- 终点 -->
    <circle cx="308" cy="154" r="7" fill="#ff5f7e"/>
    <text x="308" y="158" font-family="sans-serif" font-size="9" text-anchor="middle" fill="#fff" font-weight="bold">终</text>
    <!-- 4 座塔在非路径格上 -->
    <g>
      <rect x="92" y="66" width="18" height="18" rx="3" fill="#0b1510" stroke="#9ef0a0" stroke-width="1.6"/>
      <text x="101" y="78" font-family="sans-serif" font-size="11" text-anchor="middle">🏹</text>
      <circle cx="101" cy="75" r="22" fill="none" stroke="#9ef0a0" stroke-dasharray="3 3" stroke-width="1" opacity=".3"/>
    </g>
    <g>
      <rect x="152" y="34" width="18" height="18" rx="3" fill="#0b1510" stroke="#8ab4ff" stroke-width="1.6"/>
      <text x="161" y="46" font-family="sans-serif" font-size="11" text-anchor="middle">❄️</text>
    </g>
    <g>
      <rect x="232" y="86" width="18" height="18" rx="3" fill="#0b1510" stroke="#ffae5e" stroke-width="1.6"/>
      <text x="241" y="98" font-family="sans-serif" font-size="11" text-anchor="middle">💣</text>
    </g>
    <g>
      <rect x="52" y="126" width="18" height="18" rx="3" fill="#0b1510" stroke="#c9a7ff" stroke-width="1.6"/>
      <text x="61" y="138" font-family="sans-serif" font-size="11" text-anchor="middle">⚡</text>
    </g>
    <!-- 路径上的敌人 -->
    <g>
      <circle cx="132" cy="54" r="6" fill="#d14d5b"/>
      <circle cx="172" cy="54" r="6" fill="#ffae5e"/>
      <circle cx="212" cy="84" r="7" fill="#8ab4ff"/>
    </g>
  </svg>`;
}

function art(g) {
  if (!g) return '';
  if (g.id === 'hexwar') return hexArt();
  if (g.id === 'trees') return treeArt();
  if (g.id === 'reverse') return reverseArt();
  if (g.id === 'rhythm') return rhythmArt();
  if (g.id === 'maze') return mazeArt();
  return chipArt();
}

/* ---------------- 卡片 ---------------- */
function card(g) {
  const h = playHistory[g.id];
  const pills = [];
  if (isNew(g)) pills.push('<span class="pill new">NEW</span>');
  if (isHot(g)) pills.push('<span class="pill hot">热门</span>');
  if (h && h.plays) pills.push(`<span class="pill played">玩过 ${h.plays} 局</span>`);

  return `<a class="card" href="${g.url}" data-game="${g.id}">
    <div class="cover">${art(g)}<div class="cover-tags">${pills.slice(0, 2).join('')}</div></div>
    <div class="card-body">
      <div class="card-title">${g.short}<em>${h && h.last ? lastText(h.last) : (isNew(g) ? '新上架' : '')}</em></div>
      <p class="card-sub">${g.sub}</p>
      <div class="card-tags">${g.tags.slice(0, 4).map(t => `<span>${t}</span>`).join('')}</div>
    </div>
  </a>`;
}

function section(title, sub, list, emptyText) {
  return `<section class="row">
    <div class="row-head"><h2>${title}</h2><span class="row-sub">${sub}</span></div>
    ${list.length
      ? `<div class="card-grid">${list.map(card).join('')}</div>`
      : `<div class="empty">${emptyText}</div>`}
  </section>`;
}

/* ---------------- 主视觉 ---------------- */
function renderHero() {
  const g = GAMES.find(x => x.featured) || GAMES[0];
  const box = document.getElementById('hero');
  if (!g) { box.innerHTML = ''; return; }

  box.innerHTML = `
    <div class="hero-copy">
      <span class="kicker"><i></i>编辑推荐</span>
      <h1>${g.heroTitle}</h1>
      <p>${g.desc}</p>
      <div class="hero-tags">${g.tags.map(t => `<span class="tag">${t}</span>`).join('')}</div>
      <div class="hero-meta">${(g.stats || []).map(s => `<span><b>${s[0]}</b> ${s[1]}</span>`).join('')}</div>
      <a class="btn-play" href="${g.url}" data-game="${g.id}">
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2.5v11l9-5.5z"/></svg>
        开始游戏
      </a>
    </div>
    <div class="hero-art">${art(g)}</div>`;
}

/* ---------------- 分区 ---------------- */
function renderRows() {
  const box = document.getElementById('rows');

  /* 1. 玩过：按最近打开排序 */
  const recent = playedIds
    .map(id => byId(id))
    .sort((a, b) => (playHistory[b.id].last || 0) - (playHistory[a.id].last || 0))
    .slice(0, 8);

  /* 2. 喜欢的类型：按玩过的标签找同类（不含已玩过的） */
  const tags = tasteTags();
  const topTags = tags.slice(0, 3);
  const taste = GAMES
    .filter(g => !playedIds.includes(g.id))
    .map(g => ({ g, hit: g.tags.filter(t => topTags.includes(t)).length }))
    .filter(x => x.hit > 0)
    .sort((a, b) => b.hit - a.hit || (b.g.hot || 0) - (a.g.hot || 0))
    .map(x => x.g);

  const tasteEmpty = topTags.length
    ? `你偏爱 <b>${topTags.join(' / ')}</b>。更多同类游戏还在路上，敬请期待。`
    : '玩过几款之后，这里会按你的口味推荐。';

  /* 3. 曾经很爱玩：玩过 2 局以上、超过 14 天没打开 */
  const old = playedIds
    .map(id => byId(id))
    .filter(g => (playHistory[g.id].plays || 0) >= 2 && Date.now() - (playHistory[g.id].last || 0) > 14 * DAY)
    .sort((a, b) => (playHistory[b.id].plays || 0) - (playHistory[a.id].plays || 0));

  /* 4. 新的 */
  const fresh = GAMES.filter(isNew).sort((a, b) => b.addedAt - a.addedAt);

  /* 5. 火的 */
  const hot = GAMES.filter(isHot).sort((a, b) => (b.hot || 0) - (a.hot || 0));

  box.innerHTML = [
    section('最近在玩', '按最近打开时间', recent,
      '还没有玩过的游戏。挑一款开始吧，这里会记住你的最近游玩。'),
    section('猜你喜欢', topTags.length ? `偏好 ${topTags.join(' · ')}` : '根据喜欢的类型', taste, tasteEmpty),
    section('曾经很爱玩', '很久没打开，但玩过很多局', old,
      '暂时没有。玩过很多局、又隔了很久没打开的游戏会出现在这里。'),
    section('新游戏', '最近上架', fresh, '近期没有新上架的游戏。'),
    section('热门', '大家都在玩', hot, '暂无热门数据。')
  ].join('');
}

/* ---------------- 搜索 ---------------- */
function renderSearch(keyword) {
  const k = keyword.toLowerCase();
  const hits = GAMES.filter(g =>
    (g.name + ' ' + g.sub + ' ' + g.desc + ' ' + g.tags.join(' ')).toLowerCase().includes(k));

  document.getElementById('rows').innerHTML = `<section class="row">
    <div class="row-head"><h2>搜索结果</h2><span class="row-sub">“${keyword}” · ${hits.length} 个</span></div>
    ${hits.length
      ? `<div class="card-grid">${hits.map(card).join('')}</div>`
      : `<div class="empty">没有找到相关游戏，试试 <b>塔防</b>、<b>像素</b> 或 <b>芯片</b>。</div>`}
  </section>`;
}

/* ---------------- 启动 ---------------- */
/* 标签页图标：每隔 2 秒在几种小图标之间切换 */
const FAVICONS = [
  "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'><rect width='32' height='32' rx='7' fill='%230b0f14'/><rect x='9' y='9' width='14' height='14' rx='3' fill='%23132430' stroke='%234cc9f0' stroke-width='2'/><g fill='%234cc9f0'><rect x='4' y='12' width='4' height='2' rx='1'/><rect x='4' y='17' width='4' height='2' rx='1'/><rect x='24' y='12' width='4' height='2' rx='1'/><rect x='24' y='17' width='4' height='2' rx='1'/><rect x='12' y='4' width='2' height='4' rx='1'/><rect x='18' y='4' width='2' height='4' rx='1'/><rect x='12' y='24' width='2' height='4' rx='1'/><rect x='18' y='24' width='2' height='4' rx='1'/></g><path d='M17.6 10.5l-4.6 6.4h3l-1.4 4.6 4.8-6.6h-3.1z' fill='%23ffd166'/></svg>",
  "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'><rect width='32' height='32' rx='7' fill='%230a1410'/><rect x='14' y='17' width='4' height='10' rx='1.5' fill='%237a5230'/><circle cx='16' cy='13' r='8' fill='%2349a35c'/><circle cx='11' cy='16' r='5' fill='%233d8a4d'/><circle cx='21' cy='16' r='5' fill='%233d8a4d'/><circle cx='13' cy='12' r='1.4' fill='%23e8ffd9'/><circle cx='19' cy='12' r='1.4' fill='%23e8ffd9'/></svg>",
  "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'><rect width='32' height='32' rx='7' fill='%230b0f14'/><ellipse cx='16' cy='19' rx='7' ry='8.5' fill='%23c98a4b'/><path d='M9 14h14a3 3 0 0 1 0 5H9a3 3 0 0 1 0-5z' fill='%235c3b20'/><rect x='15' y='6' width='2' height='6' rx='1' fill='%235c3b20'/><ellipse cx='13.5' cy='18' rx='1.8' ry='2.6' fill='%23e8b57a' opacity='.7'/></svg>",
  "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'><rect width='32' height='32' rx='7' fill='%230b0f14'/><path d='M8 8h16l-8-6z' fill='%23d97a2b'/><circle cx='16' cy='16' r='9' fill='%239ecb8a'/><circle cx='12.5' cy='14' r='1.8' fill='%23ff4d6d'/><circle cx='19.5' cy='14' r='1.8' fill='%23ff4d6d'/><path d='M12 21h8' stroke='%233d2f28' stroke-width='2'/></svg>",
  "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'><rect width='32' height='32' rx='7' fill='%230b0f14'/><path d='M8 26h16l-2-6H10z' fill='%233aa8d0'/><rect x='12' y='13' width='8' height='8' fill='%23ffb020'/><rect x='14' y='5' width='4' height='9' rx='1' fill='%23ffd166'/><circle cx='16' cy='4' r='2' fill='%23ff3b6b'/></svg>"
];

function startFaviconLoop() {
  const link = document.querySelector('link[rel="icon"]');
  if (!link) return;
  let i = 0;
  link.href = FAVICONS[0];
  setInterval(() => {
    i = (i + 1) % FAVICONS.length;
    link.href = FAVICONS[i];
  }, 2000);
}

function boot() {
  document.getElementById('gameCount').textContent = GAMES.length;
  renderHero();
  renderRows();
  startFaviconLoop();

  const q = document.getElementById('q');
  q.addEventListener('input', () => {
    const v = q.value.trim();
    if (v) renderSearch(v);
    else renderRows();
  });
  q.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      q.value = '';
      renderRows();
      q.blur();
    }
  });

  window.addEventListener('pageshow', e => {
    if (!e.persisted) return;
    syncHistory();
    if (q.value.trim()) renderSearch(q.value.trim());
    else renderRows();
  });
}

boot();
