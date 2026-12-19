/* =========================================================
   REVERSE TD · 反向塔防
   你是进攻方！选择兵种一波一波出击，AI 在终点前布置塔防
   ========================================================= */
(function () {
  'use strict';

  const W = 18, H = 10;
  const START = { x: 0, y: 4 };
  const GOAL  = { x: W - 1, y: 4 };
  const MAX_LIVES = 3;
  const TOTAL_ROUNDS = 8;
  const AI_MAX_HP = 900;      // AI 基地血量，打空即胜利
  const BREACH_MUL = 1.5;     // 每只兵抵达终点造成「造价 × 1.5」的破坏
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

  const HEROES = {
    spear:   { name: '长矛兵', glyph: '🗡️', cost: 20,  hp: 100, spd: 2.2, dmg: 20, range: 1,  atkRate: 1.0, color: '#ffae5e', note: '近战基础兵' },
    shield:  { name: '盾兵',   glyph: '🛡️', cost: 35,  hp: 260, spd: 1.3, dmg: 10, range: 1,  atkRate: 1.2, color: '#8ab4ff', note: '超厚血盾墙' },
    archer:  { name: '弓手',   glyph: '🏹', cost: 30,  hp: 70,  spd: 1.8, dmg: 25, range: 4,  atkRate: 0.7, color: '#9ef0a0', note: '4格远程' },
    berserk: { name: '狂战士', glyph: '🪓', cost: 55,  hp: 180, spd: 2.8, dmg: 45, range: 1,  atkRate: 0.5, color: '#ff6b8a', note: '狂暴冲锋' },
    mage:    { name: '法师',   glyph: '🔮', cost: 60,  hp: 60,  spd: 1.6, dmg: 40, range: 3,  atkRate: 1.0, color: '#c9a7ff', splash: 1.2, note: '溅射魔法' },
    tank:    { name: '工程车', glyph: '🚜', cost: 80,  hp: 400, spd: 1.0, dmg: 35, range: 2,  atkRate: 1.2, color: '#c8e06a', note: '拆塔优先' }
  };

  const AI_TOWERS = {
    arrow: { glyph: '🏹', dmg: 14,  range: 3, rate: 0.7, hp: 100, color: '#9ef0a0' },
    bomb:  { glyph: '💣', dmg: 22,  range: 2, rate: 1.2, hp: 120, color: '#ffae5e', splash: 1 },
    ice:   { glyph: '❄️', dmg: 6,   range: 2.5, rate: 0.6, hp: 80,  color: '#8ab4ff', slow: 0.5 }
  };

  const S = {
    grid: [],            // 0 空 / 'wall' 障碍
    aiTowers: [],        // AI 塔（防守方）
    allies: [],          // 你的兵
    projectiles: [],
    gold: 120,
    lives: MAX_LIVES,
    aiHp: AI_MAX_HP,
    round: 0,
    phase: 'deploy',     // deploy → fight → reward → ...
    spawnQueue: [],
    spawnDone: false,
    choices: null,
    path: [],
    over: null,
    hover: null,
    pendingHero: null,
    lastFrame: 0,
    nextId: 1,
    paused: false,
    speedMul: 1,
    selected: null,
    bonusDmg: 0, bonusHp: 0,
    freeSpear: false, allyRange: 0,
    builtRound: -1,
    breached: false
  };

  function reset() {
    // 反复生成地图，直到起点到终点确实有路
    for (let attempt = 0; attempt < 20; attempt++) {
      S.grid = Array.from({ length: H }, () => new Array(W).fill(0));
      for (let i = 0; i < 8; i++) {
        const x = 1 + Math.floor(Math.random() * (W - 2));
        const y = Math.floor(Math.random() * H);
        if (!(x === START.x && y === START.y) && !(x === GOAL.x && y === GOAL.y)) {
          S.grid[y][x] = 'wall';
        }
      }
      S.aiTowers = placeInitialTowers();
      if (computePath()) break;
    }
    S.allies = [];
    S.projectiles = [];
    S.gold = 120;
    S.lives = MAX_LIVES;
    S.aiHp = AI_MAX_HP;
    S.round = 0;
    S.phase = 'deploy';
    S.spawnQueue = [];
    S.spawnDone = false;
    S.choices = null;
    S.over = null;
    S.selected = null;
    S.pendingHero = null;
    S.paused = false;
    S.bonusDmg = 0; S.bonusHp = 0;
    S.freeSpear = false; S.allyRange = 0;
    S.builtRound = -1;
    S.breached = false;
    S.path = computePath();
  }

  function computePath(start) {
    if (!start) start = START;
    const queue = [[start.x, start.y]];
    const prev = {};
    prev[start.x + ',' + start.y] = null;
    while (queue.length) {
      const [x, y] = queue.shift();
      if (x === GOAL.x && y === GOAL.y) break;
      for (const [dx, dy] of DIRS) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || nx >= W || ny < 0 || ny >= H) continue;
        if (S.grid[ny][nx] !== 0) continue;
        if (S.aiTowers.some(t => t.x === nx && t.y === ny)) continue;
        if (prev[nx + ',' + ny] !== undefined) continue;
        prev[nx + ',' + ny] = [x, y];
        queue.push([nx, ny]);
      }
    }
    if (prev[GOAL.x + ',' + GOAL.y] === undefined) return null;
    const path = [];
    let cur = [GOAL.x, GOAL.y];
    while (cur) { path.push(cur); cur = prev[cur[0] + ',' + cur[1]]; }
    path.reverse();
    return path;
  }

  function placeInitialTowers() {
    // 在终点前 2-3 格布置 AI 塔
    const towers = [];
    const near = [
      { x: GOAL.x - 2, y: GOAL.y - 1 },
      { x: GOAL.x - 2, y: GOAL.y + 1 },
      { x: GOAL.x - 3, y: GOAL.y }
    ];
    for (const p of near) {
      if (p.x < 0 || S.grid[p.y][p.x] !== 0) continue;
      const def = AI_TOWERS.arrow;
      towers.push({ x: p.x, y: p.y, kind: 'arrow', hp: def.hp, maxHp: def.hp, cd: 0, total: 0 });
    }
    return towers;
  }

  // ---------- 你的出兵 ----------
  function canDeploy(x, y) {
    // 在起点附近的"进攻区"放兵
    if (x < 0 || x >= W || y < 0 || y >= H) return false;
    if (S.grid[y][x] !== 0) return false;
    if (S.aiTowers.some(t => t.x === x && t.y === y)) return false;
    if (S.allies.some(a => Math.abs(a.x - x) < 0.3 && Math.abs(a.y - y) < 0.3)) return false;
    if (S.spawnQueue.some(s => s.x === x && s.y === y)) return false;
    // 起点前 3 列是部署区
    if (x > 2) return false;
    return true;
  }

  function deploy(kind, x, y) {
    if (S.phase !== 'deploy') { flash('部署阶段才能放兵'); return false; }
    if (!HEROES[kind]) return false;
    const def = HEROES[kind];
    const free = kind === 'spear' && S.freeSpear;
    const cost = free ? 0 : def.cost;
    if (S.gold < cost) { flash('金币不够'); return false; }
    if (!canDeploy(x, y)) { flash('只能在起点附近部署'); return false; }
    S.gold -= cost;
    if (free) S.freeSpear = false;
    S.spawnQueue.push({ kind, x, y, delay: 0 });
    flash(`部署 ${def.glyph} ${def.name} ${free ? '免费' : '-' + cost + '金'}`);
    return true;
  }

  function startRound() {
    if (S.phase !== 'deploy') return;
    if (S.spawnQueue.length === 0) { flash('先出点兵再开战'); return; }
    S.phase = 'fight';
    S.spawnDone = false;
    S.round++;
    S.breached = false;
    flash(`第 ${S.round} 轮 · 开战！`);
    SFX('wave', 0.4);
  }

  function spawnAllies() {
    for (const s of S.spawnQueue) {
      const def = HEROES[s.kind];
      const p = computePath({ x: s.x, y: s.y });
      S.allies.push({
        id: S.nextId++,
        kind: s.kind,
        x: s.x, y: s.y,
        hp: def.hp * (1 + S.bonusHp),
        maxHp: def.hp * (1 + S.bonusHp),
        speed: def.spd,
        slowT: 0,
        path: p || [{ x: s.x, y: s.y }],
        pi: 0,
        atkCd: 0,
        total: 0
      });
    }
    S.spawnQueue = [];
  }

  // ---------- 主循环 ----------
  function frame(now) {
    const raw = now - S.lastFrame;
    S.lastFrame = now;
    const dt = Math.min(0.05, raw / 1000) * (S.paused ? 0 : S.speedMul);

    if (S.over) { draw(); updateUI(); requestAnimationFrame(frame); return; }

    if (S.phase === 'fight' && !S.spawnDone) {
      spawnAllies();
      S.spawnDone = true;
    }

    // AI 塔开火
    for (const t of S.aiTowers) {
      t.cd -= dt;
      if (t.cd > 0) continue;
      const def = AI_TOWERS[t.kind];
      let target = null, bestD = Infinity;
      for (const a of S.allies) {
        const d = Math.hypot(a.x - t.x, a.y - t.y);
        if (d <= def.range && d < bestD) { target = a; bestD = d; }
      }
      if (!target) continue;
      t.cd = def.rate;
      t.total = (t.total || 0) + 1;
      S.projectiles.push({
        x: t.x, y: t.y, tx: target.x, ty: target.y, t: 0.2,
        kind: t.kind, src: 'tower', dmg: def.dmg
      });
      SFX('shoot', 0.15);
    }

    // 盟友移动/攻击
    for (const a of S.allies) {
      const def = HEROES[a.kind];
      const atkRange = def.range + (S.allyRange || 0);
      if (a.slowT > 0) a.slowT -= dt;
      if (a.atkCd > 0) a.atkCd -= dt;

      // 找最近 AI 塔在射程内
      let target = null, bestD = Infinity;
      for (const t of S.aiTowers) {
        const d = Math.hypot(t.x - a.x, t.y - a.y);
        if (d <= atkRange && d < bestD) { target = t; bestD = d; }
      }
      if (target) {
        // 攻击
        if (a.atkCd <= 0) {
          a.atkCd = def.atkRate;
          a.total = (a.total || 0) + 1;
          let dmg = def.dmg * (1 + S.bonusDmg);
          if (def.splash) {
            for (const t2 of S.aiTowers) {
              const dd = Math.hypot(t2.x - target.x, t2.y - target.y);
              if (dd <= def.splash) damageTower(t2, dmg * (dd < 0.5 ? 1 : 0.6));
            }
            S.projectiles.push({ x: a.x, y: a.y, tx: target.x, ty: target.y, t: 0.3, kind: 'explode', splash: def.splash });
          } else {
            damageTower(target, dmg);
            S.projectiles.push({ x: a.x, y: a.y, tx: target.x, ty: target.y, t: 0.2, kind: atkRange > 1 ? 'allyarrow' : 'slash' });
          }
          SFX('shoot', 0.15);
        }
        continue; // 站桩攻击，不走
      }

      // 向终点移动
      if (!a.path || a.pi >= a.path.length - 1) {
        a.path = computePath({ x: Math.round(a.x), y: Math.round(a.y) }) || [{ x: a.x, y: a.y }];
        a.pi = 0;
      }
      const curSpd = (a.slowT > 0 ? a.speed * 0.5 : a.speed) * dt;
      const nxt = a.path[a.pi + 1];
      if (!nxt) { a.hp = 0; continue; }   // 卡死时直接算阵亡，避免回合永远结束不了
      const dx = nxt[0] - a.x, dy = nxt[1] - a.y;
      const d = Math.hypot(dx, dy);
      if (d < curSpd) {
        a.x = nxt[0]; a.y = nxt[1];
        a.pi++;
        if (a.pi >= a.path.length - 1 && Math.abs(a.x - GOAL.x) < 0.3 && Math.abs(a.y - GOAL.y) < 0.3) {
          // 突破！对 AI 基地造成破坏
          const dmgBase = Math.round(HEROES[a.kind].cost * BREACH_MUL);
          S.aiHp = Math.max(0, S.aiHp - dmgBase);
          S.breached = true;
          a.hp = 0;
          SFX('win', 0.25);
          flash(`突破防线！AI -${dmgBase}（剩 ${S.aiHp}）`);
          if (S.aiHp <= 0) { S.over = 'win'; S.phase = 'over'; }
        }
      } else {
        a.x += dx / d * curSpd;
        a.y += dy / d * curSpd;
      }
    }

    // AI 塔受伤
    S.aiTowers = S.aiTowers.filter(t => t.hp > 0);

    // AI 塔新增（第 2 轮起每轮最多一座，封顶 10 座）
    if (S.round >= 2 && S.aiTowers.length < 10 && S.builtRound !== S.round) {
      S.builtRound = S.round;
      tryAITowerBuild();
    }

    // 处理投射物
    for (const p of S.projectiles) {
      if (p.done) continue;
      p.t -= dt;
      if (p.t > 0) continue;
      p.done = true;
      if (p.src !== 'tower') continue;
      // AI 塔打盟友
      if (p.kind === 'bomb') {
        for (const a of S.allies) {
          const d = Math.hypot(a.x - p.tx, a.y - p.ty);
          if (d <= 1.2) damageAlly(a, p.dmg * (d < 0.5 ? 1 : 0.7));
        }
      } else if (p.kind === 'ice') {
        const target = findAllyNear(p.tx, p.ty, 0.5);
        if (target) { damageAlly(target, p.dmg); target.slowT = 0.8; }
      } else {
        const target = findAllyNear(p.tx, p.ty, 0.5);
        if (target) damageAlly(target, p.dmg);
      }
    }
    S.projectiles = S.projectiles.filter(p => !p.done);
    S.allies = S.allies.filter(a => a.hp > 0);

    // 轮结束：所有兵清完
    if (S.phase === 'fight' && S.allies.length === 0 && !S.over) {
      S.phase = 'reward';
      finishRound();
    }

    draw();
    updateUI();
    requestAnimationFrame(frame);
  }

  function findAllyNear(x, y, r) {
    let best = null, bd = Infinity;
    for (const a of S.allies) {
      const d = Math.hypot(a.x - x, a.y - y);
      if (d <= r && d < bd) { best = a; bd = d; }
    }
    return best;
  }

  function damageAlly(a, dmg) { if (!a) return; a.hp -= dmg; }
  function damageTower(t, dmg) {
    if (!t) return;
    t.hp = (t.hp || AI_TOWERS[t.kind].hp) - dmg;
  }

  function tryAITowerBuild() {
    // AI 选一个终点附近、路径上的空格
    const spots = [];
    for (let x = GOAL.x - 1; x >= 1; x--) {
      for (let y = 0; y < H; y++) {
        if (S.grid[y][x] !== 0) continue;
        if (S.aiTowers.some(t => t.x === x && t.y === y)) continue;
        // 放进去后路径不能全堵
        S.grid[y][x] = 'test';
        const ok = !!computePath();
        S.grid[y][x] = 0;
        if (ok) spots.push({ x, y });
      }
    }
    if (!spots.length) return;
    const p = spots[Math.floor(Math.random() * spots.length)];
    const kinds = Object.keys(AI_TOWERS);
    const kind = kinds[Math.floor(Math.random() * kinds.length)];
    const hp = Math.round(AI_TOWERS[kind].hp * (1 + S.round * 0.2));
    S.aiTowers.push({ x: p.x, y: p.y, kind, hp, maxHp: hp, cd: 0, total: 0 });
  }

  function finishRound() {
    if (S.over) return;
    // 这一轮一只兵都没突进去，扣一条命
    if (!S.breached) {
      S.lives--;
      flash('本轮没能突破防线 · -1 命');
      if (S.lives <= 0) { S.over = 'lose'; S.phase = 'over'; return; }
    }
    if (S.round >= TOTAL_ROUNDS) { S.over = 'lose'; S.phase = 'over'; return; }
    S.choices = rollChoices();
    S.gold += 60 + S.round * 15;
    SFX('levelup', 0.3);
  }

  const ALL_BUFFS = [
    { id: 'dmg',  text: '全员伤害 +20%', fx: { bonusDmg: 0.2 } },
    { id: 'hp',   text: '全员生命 +20%', fx: { bonusHp: 0.2 } },
    { id: 'gold', text: '+100 黄金',     fx: { gold: 100 } },
    { id: 'life', text: '生命值上限 +3', fx: { life: 3 } },
    { id: 'free', text: '下次长矛兵免费', fx: { freeSpear: true } },
    { id: 'range',text: '远程射程 +1',   fx: { allyRange: 1 } }
  ];

  function rollChoices() {
    const copy = ALL_BUFFS.slice();
    const out = [];
    for (let i = 0; i < 3 && copy.length; i++) {
      const idx = Math.floor(Math.random() * copy.length);
      out.push(copy[idx]);
      copy.splice(idx, 1);
    }
    return out;
  }

  function applyChoice(id) {
    const c = (S.choices || []).find(x => x.id === id) ||
              ALL_BUFFS.find(x => x.id === id);
    if (!c) return;
    const fx = Object.assign({}, c.fx || {});
    // 金币 / 生命走累加，不能被 Object.assign 直接覆盖
    if (fx.gold) { S.gold += fx.gold; delete fx.gold; }
    if (fx.life) { S.lives += fx.life; delete fx.life; }
    Object.assign(S, fx);
    S.choices = null;
    S.phase = 'deploy';
    SFX('levelup', 0.3);
  }

  // ---------- 渲染 ----------
  let canvas, ctx, cell;

  function init() {
    canvas = document.getElementById('reverseCanvas');
    ctx = canvas.getContext('2d');
    canvas.width = 900; canvas.height = 500;
    cell = Math.min(canvas.width / W, canvas.height / H);
    bindEvents();
    requestAnimationFrame(frame);
  }

  function draw() {
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    // 网格
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const ox = x * cell, oy = y * cell;
        let col = ((x + y) & 1) ? '#162028' : '#141a20';
        if (S.grid[y][x] === 'wall') col = '#3a4650';
        ctx.fillStyle = col; ctx.fillRect(ox, oy, cell, cell);
        ctx.strokeStyle = 'rgba(80,110,140,.15)'; ctx.strokeRect(ox + 0.5, oy + 0.5, cell - 1, cell - 1);
      }
    }
    // 起点终点
    drawTile(START.x, START.y, '#7ec850', '起');
    drawTile(GOAL.x, GOAL.y, '#ff5f7e', '终');

    // 部署区高亮
    if (S.phase === 'deploy') {
      ctx.save();
      for (let y = 0; y < H; y++) {
        for (let x = 0; x <= 2; x++) {
          ctx.fillStyle = 'rgba(255,209,102,.12)';
          ctx.fillRect(x * cell, y * cell, cell, cell);
        }
      }
      ctx.restore();
    }

    // 路径
    if (S.path) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255,209,102,.25)';
      ctx.setLineDash([4, 3]);
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < S.path.length; i++) {
        const ox = S.path[i][0] * cell + cell / 2, oy = S.path[i][1] * cell + cell / 2;
        if (i === 0) ctx.moveTo(ox, oy); else ctx.lineTo(ox, oy);
      }
      ctx.stroke();
      ctx.restore();
    }

    // AI 塔
    for (const t of S.aiTowers) {
      const def = AI_TOWERS[t.kind];
      const ox = t.x * cell, oy = t.y * cell;
      ctx.fillStyle = def.color;
      ctx.fillRect(ox + 3, oy + 3, cell - 6, cell - 6);
      ctx.font = Math.floor(cell * 0.55) + 'px sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = '#0b1510';
      ctx.fillText(def.glyph, ox + cell / 2, oy + cell / 2 + 1);
      // 血条
      const hpMax = t.maxHp || def.hp;
      const pct = Math.max(0, (t.hp == null ? def.hp : t.hp) / hpMax);
      ctx.fillStyle = 'rgba(0,0,0,.6)';
      ctx.fillRect(ox + 4, oy + cell - 5, cell - 8, 3);
      ctx.fillStyle = '#ff5f7e';
      ctx.fillRect(ox + 4, oy + cell - 5, (cell - 8) * pct, 3);
    }

    // 盟友
    for (const a of S.allies) {
      const def = HEROES[a.kind];
      const ox = a.x * cell + cell / 2, oy = a.y * cell + cell / 2;
      ctx.beginPath();
      ctx.arc(ox, oy, cell * 0.28, 0, 7);
      ctx.fillStyle = def.color;
      ctx.fill();
      ctx.font = Math.floor(cell * 0.4) + 'px sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fff';
      ctx.fillText(def.glyph, ox, oy);
      const pct = Math.max(0, a.hp / a.maxHp);
      ctx.fillStyle = 'rgba(0,0,0,.6)';
      ctx.fillRect(ox - cell * 0.32, oy - cell * 0.4, cell * 0.64, 4);
      ctx.fillStyle = pct > 0.5 ? '#7ec850' : pct > 0.25 ? '#ffd166' : '#ff5f7e';
      ctx.fillRect(ox - cell * 0.32, oy - cell * 0.4, cell * 0.64 * pct, 4);
      if (a.slowT > 0) {
        ctx.strokeStyle = '#8ab4ff'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(ox, oy, cell * 0.36, 0, 7); ctx.stroke();
      }
    }

    // 待部署（在队列里但还没 spawn）
    for (let i = 0; i < S.spawnQueue.length; i++) {
      const s = S.spawnQueue[i];
      const def = HEROES[s.kind];
      const ox = s.x * cell + cell / 2, oy = s.y * cell + cell / 2;
      ctx.save(); ctx.globalAlpha = 0.6;
      ctx.beginPath();
      ctx.arc(ox, oy, cell * 0.28, 0, 7);
      ctx.fillStyle = def.color; ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#fff';
      ctx.font = Math.floor(cell * 0.35) + 'px sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.globalAlpha = 0.8;
      ctx.fillText(def.glyph, ox, oy);
      ctx.globalAlpha = 1;
    }

    // 投射物
    for (const p of S.projectiles) {
      const ox = p.tx * cell + cell / 2, oy = p.ty * cell + cell / 2;
      ctx.beginPath(); ctx.arc(ox, oy, 3, 0, 7);
      ctx.fillStyle = p.kind === 'bomb' ? '#ffae5e' : p.kind === 'ice' ? '#8ab4ff' : '#ffd166';
      ctx.fill();
    }

    // 悬停预览
    if (S.hover && S.pendingHero && S.phase === 'deploy') {
      const ok = canDeploy(S.hover.x, S.hover.y) && S.gold >= HEROES[S.pendingHero].cost;
      const def = HEROES[S.pendingHero];
      const ox = S.hover.x * cell, oy = S.hover.y * cell;
      ctx.fillStyle = ok ? 'rgba(126,200,80,.28)' : 'rgba(255,95,126,.28)';
      ctx.fillRect(ox + 1, oy + 1, cell - 2, cell - 2);
      ctx.font = Math.floor(cell * 0.55) + 'px sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.globalAlpha = 0.6;
      ctx.fillText(def.glyph, ox + cell / 2, oy + cell / 2);
      ctx.globalAlpha = 1;
      // 射程预览
      ctx.beginPath();
      ctx.arc(ox + cell / 2, oy + cell / 2, def.range * cell, 0, 7);
      ctx.strokeStyle = ok ? def.color : '#ff5f7e';
      ctx.setLineDash([5, 4]); ctx.lineWidth = 1.2;
      ctx.stroke(); ctx.setLineDash([]);
    }

    // 提示
    if (S.phase === 'deploy') {
      ctx.fillStyle = '#ffd166';
      ctx.font = 'bold 13px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      ctx.fillText('部署阶段：在起点附近放兵 → 开战', canvas.width / 2, 8);
    } else if (S.phase === 'fight') {
      ctx.fillStyle = '#ff5f7e';
      ctx.font = 'bold 13px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      ctx.fillText(`战斗中 · 第 ${S.round}/${TOTAL_ROUNDS} 轮`, canvas.width / 2, 8);
    }

    // 暂停提示
    if (S.paused && !S.over) {
      ctx.fillStyle = 'rgba(0,0,0,.55)';
      ctx.fillRect(canvas.width / 2 - 60, canvas.height / 2 - 18, 120, 36);
      ctx.fillStyle = '#ffd166';
      ctx.font = 'bold 16px sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('已暂停', canvas.width / 2, canvas.height / 2);
    }
  }

  function drawTile(x, y, color, label) {
    const ox = x * cell, oy = y * cell;
    ctx.fillStyle = color;
    ctx.fillRect(ox + 2, oy + 2, cell - 4, cell - 4);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(label, ox + cell / 2, oy + cell / 2);
  }

  function flash(msg) {
    const el = document.getElementById('rflash');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(flash._t);
    flash._t = setTimeout(() => el.classList.remove('show'), 1200);
  }
  function SFX(n, v) { try { if (window.SFX && window.SFX.play) window.SFX.play(n, v); } catch (e) {} }

  function bindEvents() {
    canvas.addEventListener('mousemove', e => {
      const rect = canvas.getBoundingClientRect();
      const sc = canvas.width / rect.width;
      S.hover = {
        x: Math.floor(((e.clientX - rect.left) * sc) / cell),
        y: Math.floor(((e.clientY - rect.top) * sc) / cell)
      };
    });
    canvas.addEventListener('mouseleave', () => { S.hover = null; });
    canvas.addEventListener('click', e => {
      if (S.choices || S.over) return;
      if (S.phase !== 'deploy') return;
      const rect = canvas.getBoundingClientRect();
      const sc = canvas.width / rect.width;
      const x = Math.floor(((e.clientX - rect.left) * sc) / cell);
      const y = Math.floor(((e.clientY - rect.top) * sc) / cell);
      if (S.pendingHero) deploy(S.pendingHero, x, y);
    });
    window.addEventListener('keydown', e => {
      const map = { '1': 'spear', '2': 'shield', '3': 'archer', '4': 'berserk', '5': 'mage', '6': 'tank' };
      if (map[e.key]) S.pendingHero = S.pendingHero === map[e.key] ? null : map[e.key];
      else if (e.key === ' ') { e.preventDefault(); S.paused = !S.paused; }
      else if (e.key.toLowerCase() === 'r' && S.phase === 'deploy') startRound();
      else if (e.key === 'Escape') S.pendingHero = null;
    });
  }

  function selectHero(kind) {
    if (S.over) return;
    if (!HEROES[kind]) return;
    S.pendingHero = S.pendingHero === kind ? null : kind;
  }

  function updateUI() {
    document.getElementById('rgold').textContent = S.gold;
    document.getElementById('rlives').textContent = S.lives;
    document.getElementById('rai').textContent = S.aiHp;
    document.getElementById('rround').textContent = `${S.round}/${TOTAL_ROUNDS}`;
    document.getElementById('rphase').textContent = { deploy: '部署', fight: '战斗', reward: '三选一', over: '结束' }[S.phase];
    // 英雄按钮
    for (const [k, def] of Object.entries(HEROES)) {
      const btn = document.getElementById('rh_' + k);
      if (!btn) continue;
      btn.dataset.cost = def.cost;
      btn.classList.toggle('on', S.pendingHero === k);
      btn.disabled = S.phase !== 'deploy' || S.gold < def.cost || !!S.choices || !!S.over;
    }
    const sr = document.getElementById('startRoundBtn');
    if (sr) {
      sr.disabled = S.phase !== 'deploy' || S.spawnQueue.length === 0 || !!S.choices || !!S.over;
    }
    // 三选一（只在选项变化时重建，避免每帧替换节点导致点击失效）
    const ch = document.getElementById('rchoices');
    if (S.choices) {
      ch.classList.remove('hidden');
      const sig = S.choices.map(c => c.id).join(',');
      if (ch.dataset.sig !== sig) {
        ch.dataset.sig = sig;
        ch.innerHTML = '<h3>🎁 选择一项强化</h3>' + S.choices.map(c =>
          `<button class="choice" data-id="${c.id}"><b>${c.text}</b></button>`
        ).join('');
        ch.querySelectorAll('.choice').forEach(b => b.onclick = () => applyChoice(b.dataset.id));
      }
    } else {
      if (ch.dataset.sig) { ch.dataset.sig = ''; ch.innerHTML = ''; }
      ch.classList.add('hidden');
    }
    // 结束
    const ov = document.getElementById('rover');
    if (S.over) {
      ov.classList.remove('hidden');
      const sig = `${S.over}|${S.round}|${S.lives}|${S.aiHp}`;
      if (ov.dataset.sig !== sig) {
        ov.dataset.sig = sig;
        ov.innerHTML = `<h2>${S.over === 'win' ? '🏆 破塔成功！' : '💀 被 AI 挡住了'}</h2>` +
          `<p>第 ${S.round}/${TOTAL_ROUNDS} 轮 · AI 基地剩 ${S.aiHp}/${AI_MAX_HP}</p>` +
          `<button class="btn primary" id="rRestart">再来一局</button>`;
        document.getElementById('rRestart').onclick = () => { reset(); };
      }
    } else {
      if (ov.dataset.sig) ov.dataset.sig = '';
      ov.classList.add('hidden');
    }
  }

  window.addEventListener('DOMContentLoaded', () => { reset(); init(); });

  window.REVERSE = { reset, startRound, HEROES, AI_TOWERS, deploy, selectHero };
})();
