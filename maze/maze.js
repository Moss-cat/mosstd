/* =========================================================
   MAZE TD · 迷宫塔防
   放塔造迷宫，逼敌人绕远，同时塔要能把敌人打死
   ========================================================= */
(function () {
  'use strict';

  const W = 16, H = 16;
  const START = { x: 0, y: 0 };
  const GOAL  = { x: W - 1, y: H - 1 };
  const START_GOLD = 200;
  const MAX_LEAKED = 20;
  const TOTAL_WAVES = 10;
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

  const TOWERS = {
    arrow:   { name: '箭塔', glyph: '🏹', cost: 50, range: 3, dmg: 12,  rate: 0.5, color: '#9ef0a0', note: '单体远程' },
    ice:     { name: '冰塔', glyph: '❄️', cost: 70, range: 2.5, dmg: 5,   rate: 0.6, slow: 0.5, color: '#8ab4ff', note: '减速+轻伤' },
    bomb:    { name: '爆塔', glyph: '💣', cost: 100, range: 2,   dmg: 22,  rate: 1.0, splash: 1.3, color: '#ffae5e', note: '范围溅射' },
    tesla:   { name: '特斯拉', glyph: '⚡', cost: 140, range: 2.5, dmg: 16, rate: 0.8, chain: 3, color: '#c9a7ff', note: '链式闪电' }
  };

  const ENEMY_TYPES = {
    grunt:   { glyph: '🟫', hp: 40,  speed: 2.2, reward: 8,  color: '#a0784a' },
    runner:  { glyph: '🟩', hp: 22,  speed: 4.2, reward: 6,  color: '#7ec850' },
    tank:    { glyph: '🟥', hp: 140, speed: 1.1, reward: 18, color: '#d14d5b' },
    shield:  { glyph: '🟪', hp: 80,  speed: 2.0, reward: 14, shield: 25, color: '#c08efc' },
    boss:    { glyph: '👹', hp: 520, speed: 1.0, reward: 120, color: '#ff6b8a' }
  };

  // ---------- 状态 ----------
  const S = {
    grid: [],            // 0 空，或 tower key
    towers: [],          // { x, y, kind, lvl, cd }
    enemies: [],          // { id, kind, x, y, hp, maxHp, speed, slowT, path, pi }
    projectiles: [],      // { x, y, tx, ty, kind, ... }
    gold: START_GOLD,
    lives: MAX_LEAKED,
    wave: 0,
    spawning: false,
    spawnQueue: [],       // { kind, delay }
    waveDone: false,
    path: [],             // 当前最短路径（网格坐标）
    wavePathLen: 0,
    buffs: {},
    over: null,           // null | 'win' | 'lose'
    hover: null,
    selTower: null,
    pendingTower: null,
    choices: null,        // Roguelike 三选一
    score: 0,
    kills: 0,
    nextId: 1,
    lastFrame: 0,
    spawningDone: false,
    speedMul: 1,
    paused: false
  };

  // ---------- 初始化 ----------
  function reset() {
    S.grid = Array.from({ length: H }, () => new Array(W).fill(0));
    S.towers = [];
    S.enemies = [];
    S.projectiles = [];
    S.gold = START_GOLD;
    S.lives = MAX_LEAKED;
    S.wave = 0;
    S.waveDone = false;
    S.spawning = false;
    S.spawningDone = false;
    S.spawnQueue = [];
    S.over = null;
    S.buffs = {};
    S.choices = null;
    S.score = 0;
    S.kills = 0;
    S.pendingTower = null;
    S.selTower = null;
    S.hover = null;
    S.paused = false;
    S.path = computePath();
    S.wavePathLen = S.path ? S.path.length : 0;
  }

  // ---------- 寻路 ----------
  function computePath() {
    // 双向 BFS（简单版单向 BFS 够用）
    const queue = [[START.x, START.y]];
    const prev = {};
    prev[START.x + ',' + START.y] = null;
    while (queue.length) {
      const [x, y] = queue.shift();
      if (x === GOAL.x && y === GOAL.y) break;
      for (const [dx, dy] of DIRS) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || nx >= W || ny < 0 || ny >= H) continue;
        if (nx === START.x && ny === START.y) continue;
        if (nx === GOAL.x && ny === GOAL.y) {
          prev[nx + ',' + ny] = [x, y];
          continue;
        }
        if (S.grid[ny][nx] !== 0) continue;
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

  function canPlace(x, y) {
    if (x === START.x && y === START.y) return false;
    if (x === GOAL.x && y === GOAL.y) return false;
    if (S.grid[y][x] !== 0) return false;
    // 有敌人站在这一格时不能放塔
    if (S.enemies.some(e => Math.round(e.x) === x && Math.round(e.y) === y)) return false;
    // 暂时放进去再算路径，确保不断路
    S.grid[y][x] = 'test';
    const ok = !!computePath();
    S.grid[y][x] = 0;
    return ok;
  }

  // ---------- 波次 ----------
  function startNextWave() {
    if (S.wave >= TOTAL_WAVES) { S.over = 'win'; return; }
    S.wave++;
    S.spawning = true;
    S.spawningDone = false;
    S.choices = null;
    S.waveDone = false;
    S.path = computePath();
    if (!S.path) { S.over = 'lose'; return; }
    S.wavePathLen = S.path.length;
    S.spawnQueue = buildWave(S.wave);
    S.gold += 30;               // 开始奖金
    S.buffs = S.buffs || {};
    S.buffs.waveStartTime = performance.now();
  }

  function buildWave(n) {
    const q = [];
    let delay = 0;
    const push = (kind, count, gap) => {
      for (let i = 0; i < count; i++) { q.push({ kind, delay }); delay += gap; }
    };
    if (n === 10) { push('boss', 1, 0); push('grunt', 10, 0.35); push('runner', 8, 0.3); }
    else if (n === 9) { push('tank', 4, 0.7); push('shield', 6, 0.5); push('runner', 10, 0.25); }
    else if (n >= 7) { push('grunt', 6 + n, 0.4); push('shield', 3 + Math.floor(n/2), 0.6); push('tank', 2 + (n-6), 0.8); }
    else if (n >= 4) { push('grunt', 4 + n, 0.45); push('runner', 4 + n, 0.3); push('tank', 1, 1.2); }
    else { push('grunt', 3 + n * 2, 0.5); push('runner', n * 2, 0.35); }
    // 波次缩放血量
    return q.map(e => ({ kind: e.kind, delay: e.delay, hpMul: 1 + (n - 1) * 0.18 }));
  }

  // ---------- 塔与建造 ----------
  function placeTower(x, y, kind) {
    const def = TOWERS[kind];
    if (!def) return false;
    const cost = effectiveCost(kind);
    if (S.gold < cost) { flash('金币不够'); return false; }
    if (!canPlace(x, y)) { flash('这里不能放塔'); return false; }
    S.gold -= cost;
    const t = { x, y, kind, lvl: 1, cd: 0, total: 0 };
    S.towers.push(t);
    S.grid[y][x] = kind;
    S.path = computePath();
    // 如果波正在进行，已生成的敌人要立刻重算路径
    if (S.enemies.length) S.enemies.forEach(e => { recomputeEnemyPath(e); });
    flash(`已建 ${def.name}（路径 ${S.path ? S.path.length : '∞'} 格）`);
    return true;
  }

  function sellTower(x, y) {
    const idx = S.towers.findIndex(t => t.x === x && t.y === y);
    if (idx < 0) return false;
    const t = S.towers[idx];
    const def = TOWERS[t.kind];
    const refund = Math.floor(def.cost * (0.6 + (t.lvl - 1) * 0.3));
    S.gold += refund;
    S.towers.splice(idx, 1);
    S.grid[y][x] = 0;
    S.path = computePath();
    if (S.enemies.length) S.enemies.forEach(e => { recomputeEnemyPath(e); });
    flash(`拆除 ${def.name}（返还 ${refund} 金）`);
    return true;
  }

  function upgradeTower(x, y) {
    const t = S.towers.find(t => t.x === x && t.y === y);
    if (!t) return false;
    if (t.lvl >= 3) { flash('已满级'); return false; }
    const def = TOWERS[t.kind];
    const cost = Math.floor(def.cost * (0.8 + t.lvl * 0.6));
    if (S.gold < cost) { flash(`需要 ${cost} 金`); return false; }
    S.gold -= cost;
    t.lvl++;
    flash(`${def.name} 升级到 Lv.${t.lvl}`);
    return true;
  }

  // ---------- 敌人 ----------
  function spawnEnemy(spec) {
    const def = ENEMY_TYPES[spec.kind];
    if (!def) return;
    if (!S.path) return;
    S.enemies.push({
      id: S.nextId++,
      kind: spec.kind,
      x: START.x, y: START.y,
      hp: Math.round(def.hp * (spec.hpMul || 1)),
      maxHp: Math.round(def.hp * (spec.hpMul || 1)),
      speed: def.speed,
      slowT: 0,
      path: S.path.slice(),
      pi: 0,
      shield: def.shield || 0
    });
  }

  function recomputeEnemyPath(e) {
    if (!e) return;
    // 从当前所在格找路径到终点（坐标取整，不能用插值浮点）
    const sx = Math.max(0, Math.min(W - 1, Math.round(e.x)));
    const sy = Math.max(0, Math.min(H - 1, Math.round(e.y)));
    const queue = [[sx, sy]];
    const prev = {};
    prev[sx + ',' + sy] = null;
    while (queue.length) {
      const [x, y] = queue.shift();
      if (x === GOAL.x && y === GOAL.y) break;
      for (const [dx, dy] of DIRS) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || nx >= W || ny < 0 || ny >= H) continue;
        if (S.grid[ny][nx] !== 0 && !(nx === GOAL.x && ny === GOAL.y)) continue;
        if (prev[nx + ',' + ny] !== undefined) continue;
        prev[nx + ',' + ny] = [x, y];
        queue.push([nx, ny]);
      }
    }
    if (prev[GOAL.x + ',' + GOAL.y] === undefined) {
      // 被塔围死：算作漏怪，避免敌人永久冻结
      S.lives--;
      e.hp = 0;
      if (S.lives <= 0) S.over = 'lose';
      e.path = [[sx, sy]];
      e.pi = 0;
      return;
    }
    const path = [];
    let cur = [GOAL.x, GOAL.y];
    while (cur) { path.push(cur); cur = prev[cur[0] + ',' + cur[1]]; }
    path.reverse();
    e.path = path;
    e.x = path[0][0]; e.y = path[0][1];
    e.pi = 0;
  }

  function damageEnemy(e, dmg) {
    if (!e || e.hp <= 0) return false;
    if (e.shield > 0) {
      const s = Math.min(e.shield, dmg);
      e.shield -= s; dmg -= s;
    }
    if (dmg > 0) e.hp -= dmg;
    if (e.hp <= 0) {
      const def = ENEMY_TYPES[e.kind];
      S.gold += def.reward;
      S.score += def.reward * 2;
      S.kills++;
      flash(`击杀 ${def.glyph} +${def.reward}金`);
      return true;
    }
    return false;
  }

  // ---------- 塔射击 ----------
  function towerStats(t) {
    const def = TOWERS[t.kind];
    const mult = 1 + (t.lvl - 1) * 0.5 + (S.buffs.towerDmg || 0);
    return {
      dmg: def.dmg * mult,
      range: def.range * (1 + (t.lvl - 1) * 0.15) + (S.buffs.towerRange || 0),
      rate: def.rate / (1 + (t.lvl - 1) * 0.25) / (1 + (S.buffs.towerSpeed || 0))
    };
  }

  function updateTowers(dt) {
    for (const t of S.towers) {
      t.cd -= dt;
      if (t.cd > 0) continue;
      const st = towerStats(t);
      // 找最近的、路径最前的敌人
      let target = null, bestPi = -1, bestD = Infinity;
      for (const e of S.enemies) {
        const dx = e.x - t.x, dy = e.y - t.y;
        const d = Math.hypot(dx, dy);
        if (d > st.range) continue;
        if (e.pi > bestPi || (e.pi === bestPi && d < bestD)) {
          bestPi = e.pi; bestD = d; target = e;
        }
      }
      if (!target) continue;
      fireTower(t, target, st);
      t.cd = st.rate;
      t.total += 1;
    }
  }

  function fireTower(t, target, st) {
    const def = TOWERS[t.kind];
    if (t.kind === 'ice') {
      target.slowT = Math.max(target.slowT, def.slow);
      S.projectiles.push({ x: t.x, y: t.y, tx: target.x, ty: target.y, t: 0.25, kind: 'ice', dmg: st.dmg, target });
      SFX('freeze', 0.2);
    } else if (t.kind === 'bomb') {
      S.projectiles.push({ x: t.x, y: t.y, tx: target.x, ty: target.y, t: 0.35, kind: 'bomb', dmg: st.dmg, splash: def.splash });
      SFX('boom', 0.25);
    } else if (t.kind === 'tesla') {
      // 链式：主目标 + 附近两个（范围内最前的）
      const chain = [target];
      const used = new Set([target.id]);
      for (let k = 0; k < 2; k++) {
        let next = null, nd = Infinity;
        for (const e of S.enemies) {
          if (used.has(e.id)) continue;
          const d = Math.hypot(e.x - target.x, e.y - target.y);
          if (d <= def.range + 0.5 && d < nd) { nd = d; next = e; }
        }
        if (!next) break;
        chain.push(next); used.add(next.id);
      }
      S.projectiles.push({ x: t.x, y: t.y, tx: target.x, ty: target.y, t: 0.08, kind: 'tesla', chain, dmg: st.dmg });
      SFX('thunder', 0.25);
    } else {
      S.projectiles.push({ x: t.x, y: t.y, tx: target.x, ty: target.y, t: 0.2, kind: 'arrow', dmg: st.dmg, target });
      SFX('shoot', 0.15);
    }
  }

  // ---------- 主循环 ----------
  function frame(now) {
    const raw = now - S.lastFrame;
    S.lastFrame = now;
    const dt = Math.min(0.05, raw / 1000) * (S.paused ? 0 : S.speedMul);

    // 已结束：只重绘，不再推进逻辑
    if (S.over) {
      draw();
      updateUI();
      requestAnimationFrame(frame);
      return;
    }

    // 生成敌人
    if (S.spawning && S.spawnQueue.length) {
      S.spawnQueue[0].delay -= dt;
      if (S.spawnQueue[0].delay <= 0) {
        const s = S.spawnQueue.shift();
        spawnEnemy(s);
      }
    } else if (S.spawning && S.spawnQueue.length === 0) {
      S.spawning = false; S.spawningDone = true;
    }

    // 移动敌人
    for (const e of S.enemies) {
      if (e.slowT > 0) { e.slowT -= dt; }
      const cur = e.slowT > 0 ? e.speed * 0.5 : e.speed;
      // 沿 path 插值
      if (e.pi >= e.path.length - 1) continue;
      const nxt = e.path[e.pi + 1];
      const dx = nxt[0] - e.x, dy = nxt[1] - e.y;
      const d = Math.hypot(dx, dy);
      if (d < cur * dt) {
        e.x = nxt[0]; e.y = nxt[1];
        e.pi++;
        if (e.pi >= e.path.length - 1) {
          // 到达终点
          S.lives--;
          S.enemies = S.enemies.filter(x => x.id !== e.id);
          S.score = Math.max(0, S.score - 10);
          if (S.lives <= 0) S.over = 'lose';
        }
      } else {
        e.x += dx / d * cur * dt;
        e.y += dy / d * cur * dt;
      }
    }

    // 塔开火
    updateTowers(dt);

    // 投射物
    for (const p of S.projectiles) {
      if (p.done) continue;
      p.t -= dt;
      if (p.t > 0) continue;
      p.done = true;
      // 结算
      if (p.kind === 'arrow') {
        damageEnemy(p.target, p.dmg);
      } else if (p.kind === 'ice') {
        if (p.target && p.target.hp > 0) { damageEnemy(p.target, p.dmg); p.target.slowT = 0.8; }
      } else if (p.kind === 'bomb') {
        for (const e of S.enemies.slice()) {
          const d = Math.hypot(e.x - p.tx, e.y - p.ty);
          if (d <= p.splash) damageEnemy(e, p.dmg * (d < 0.5 ? 1 : 0.7));
        }
      } else if (p.kind === 'tesla') {
        for (let i = 0; i < p.chain.length; i++) {
          damageEnemy(p.chain[i], p.dmg * (i === 0 ? 1 : 0.7));
        }
      }
    }
    S.projectiles = S.projectiles.filter(p => !p.done);

    // 清理敌人
    S.enemies = S.enemies.filter(e => e.hp > 0);

    // 波结束
    if (S.spawningDone && S.enemies.length === 0 && !S.waveDone && !S.over) {
      S.waveDone = true;
      S.spawning = false;
      S.gold += Math.round((40 + S.wave * 10) * (S.buffs.pathGoldMul || 1));
      if (S.wave >= TOTAL_WAVES) S.over = 'win';
      else S.choices = rollChoices();
      SFX('wave', 0.4);
    }

    draw();
    updateUI();
    requestAnimationFrame(frame);
  }

  // ---------- Roguelike ----------
  const ALL_BUFFS = [
    { id: 'towerDmg',  text: '塔伤害 +25%',  fx: { towerDmg: 0.25 } },
    { id: 'towerRange',text: '塔射程 +0.8',  fx: { towerRange: 0.8 } },
    { id: 'towerSpeed',text: '塔攻速 +20%', fx: { towerSpeed: 0.2 } },
    { id: 'startGold', text: '起始额外 +100 金', fx: { startGold: 100 } },
    { id: 'pathGold',  text: '波末奖金 +50%', fx: { pathGoldMul: 1.5 } },
    { id: 'life',      text: '生命值上限 +5', fx: { life: 5 } },
    { id: 'arrowFree', text: '箭塔价格 -30%', fx: { discountArrow: 0.3 } },
    { id: 'iceFree',   text: '冰塔价格 -30%', fx: { discountIce: 0.3 } },
    { id: 'bombFree',  text: '爆塔价格 -30%', fx: { discountBomb: 0.3 } },
    { id: 'teslaFree', text: '特斯拉价格 -30%', fx: { discountTesla: 0.3 } }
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
              ({ ...ALL_BUFFS.find(x => x.id === id) });
    if (!c) return;
    Object.assign(S.buffs, c.fx || {});
    if (c.fx && c.fx.startGold) S.gold += c.fx.startGold;
    if (c.fx && c.fx.life) S.lives += c.fx.life;
    if (S.choices) S.choices = null;
    SFX('levelup', 0.3);
  }

  function effectiveCost(kind) {
    const def = TOWERS[kind];
    const disc = (S.buffs['discount' + kind[0].toUpperCase() + kind.slice(1)] || 0);
    return Math.max(10, Math.floor(def.cost * (1 - disc)));
  }

  // ---------- 渲染 ----------
  let canvas, ctx, cell, panX = 0, panY = 0;

  function init() {
    canvas = document.getElementById('mazeCanvas');
    ctx = canvas.getContext('2d');
    canvas.width = 640;
    canvas.height = 640;
    cell = canvas.width / W;
    panX = (canvas.width - W * cell) / 2;
    panY = (canvas.height - H * cell) / 2;
    bindEvents();
    requestAnimationFrame(frame);
  }

  function flash(msg) {
    const el = document.getElementById('flash');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(flash._t);
    flash._t = setTimeout(() => el.classList.remove('show'), 1400);
  }

  function SFX(n, v) {
    try { if (window.SFX && window.SFX.play) window.SFX.play(n, v); } catch (e) {}
  }

  function draw() {
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    // 背景格子
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const ox = panX + x * cell, oy = panY + y * cell;
        if ((x + y) % 2 === 0) ctx.fillStyle = '#172026'; else ctx.fillStyle = '#141a20';
        ctx.fillRect(ox, oy, cell, cell);
        ctx.strokeStyle = 'rgba(80,110,140,.2)';
        ctx.lineWidth = 1;
        ctx.strokeRect(ox + 0.5, oy + 0.5, cell - 1, cell - 1);
      }
    }
    // 起点终点
    drawCell(START.x, START.y, '#7ec850', '起');
    drawCell(GOAL.x, GOAL.y, '#ff5f7e', '终');

    // 路径高亮
    if (S.path) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255,209,102,.35)';
      ctx.setLineDash([4, 3]);
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < S.path.length; i++) {
        const ox = panX + S.path[i][0] * cell + cell / 2;
        const oy = panY + S.path[i][1] * cell + cell / 2;
        if (i === 0) ctx.moveTo(ox, oy); else ctx.lineTo(ox, oy);
      }
      ctx.stroke();
      ctx.restore();
    }

    // 塔
    for (const t of S.towers) {
      const def = TOWERS[t.kind];
      const ox = panX + t.x * cell, oy = panY + t.y * cell;
      ctx.fillStyle = def.color;
      ctx.fillRect(ox + 3, oy + 3, cell - 6, cell - 6);
      ctx.font = Math.floor(cell * 0.55) + 'px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(def.glyph, ox + cell / 2, oy + cell / 2 + 1);
      if (t.lvl > 1) {
        ctx.fillStyle = '#ffd166';
        ctx.font = 'bold ' + Math.floor(cell * 0.28) + 'px sans-serif';
        ctx.fillText('Lv.' + t.lvl, ox + cell / 2, oy + cell - 6);
      }
      // 选中范围
      if (S.selTower && S.selTower.x === t.x && S.selTower.y === t.y) {
        const st = towerStats(t);
        ctx.beginPath();
        ctx.arc(ox + cell / 2, oy + cell / 2, st.range * cell, 0, Math.PI * 2);
        ctx.strokeStyle = def.color;
        ctx.setLineDash([5, 4]);
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    // 悬停预览
    if (S.hover && S.hover.x >= 0 && S.hover.y >= 0 && S.pendingTower && !S.choices && !S.over) {
      const ox = panX + S.hover.x * cell, oy = panY + S.hover.y * cell;
      const def = TOWERS[S.pendingTower];
      const ok = canPlace(S.hover.x, S.hover.y) && S.gold >= effectiveCost(S.pendingTower);
      ctx.fillStyle = ok ? 'rgba(126,200,80,.28)' : 'rgba(255,95,126,.28)';
      ctx.fillRect(ox + 1, oy + 1, cell - 2, cell - 2);
      // 射程圈
      const cx = ox + cell / 2, cy = oy + cell / 2;
      ctx.beginPath();
      ctx.arc(cx, cy, def.range * cell, 0, Math.PI * 2);
      ctx.strokeStyle = ok ? def.color : '#ff5f7e';
      ctx.setLineDash([5, 4]);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.font = Math.floor(cell * 0.55) + 'px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.globalAlpha = 0.6;
      ctx.fillText(def.glyph, cx, cy);
      ctx.globalAlpha = 1;
    }

    // 敌人
    for (const e of S.enemies) {
      const def = ENEMY_TYPES[e.kind];
      const ox = panX + e.x * cell + cell / 2;
      const oy = panY + e.y * cell + cell / 2;
      ctx.beginPath();
      ctx.arc(ox, oy, cell * 0.28, 0, Math.PI * 2);
      ctx.fillStyle = def.color;
      ctx.fill();
      ctx.font = Math.floor(cell * 0.4) + 'px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fff';
      ctx.fillText(def.glyph, ox, oy);
      // 血条
      const pct = Math.max(0, e.hp / e.maxHp);
      ctx.fillStyle = 'rgba(0,0,0,.6)';
      ctx.fillRect(ox - cell * 0.32, oy - cell * 0.4, cell * 0.64, 4);
      ctx.fillStyle = pct > 0.5 ? '#7ec850' : pct > 0.25 ? '#ffd166' : '#ff5f7e';
      ctx.fillRect(ox - cell * 0.32, oy - cell * 0.4, cell * 0.64 * pct, 4);
      if (e.shield > 0) {
        ctx.strokeStyle = '#c08efc';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(ox, oy, cell * 0.34, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (e.slowT > 0) {
        ctx.strokeStyle = '#8ab4ff';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(ox, oy, cell * 0.36, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // 投射物
    for (const p of S.projectiles) {
      const ox = panX + p.tx * cell + cell / 2;
      const oy = panY + p.ty * cell + cell / 2;
      if (p.kind === 'arrow') {
        ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(ox, oy, 3, 0, 7); ctx.fillStyle = '#ffd166'; ctx.fill();
      } else if (p.kind === 'ice') {
        ctx.strokeStyle = '#8ab4ff'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(ox, oy, 5, 0, 7); ctx.fillStyle = '#8ab4ff'; ctx.fill();
      } else if (p.kind === 'bomb') {
        ctx.fillStyle = 'rgba(255,174,94,.5)';
        ctx.beginPath(); ctx.arc(ox, oy, p.splash * cell, 0, 7); ctx.fill();
      } else if (p.kind === 'tesla') {
        // 画链式弧线
        ctx.strokeStyle = 'rgba(201,167,255,.8)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        let fromX = panX + p.x * cell + cell / 2, fromY = panY + p.y * cell + cell / 2;
        ctx.moveTo(fromX, fromY);
        for (const e of p.chain) {
          const tx = panX + e.x * cell + cell / 2, ty = panY + e.y * cell + cell / 2;
          ctx.lineTo(tx, ty);
          fromX = tx; fromY = ty;
        }
        ctx.stroke();
      }
    }

    // 波次已开始提示
    if (S.spawning && S.spawnQueue.length > 0 && S.enemies.length === 0) {
      ctx.fillStyle = 'rgba(0,0,0,.55)';
      ctx.fillRect(canvas.width / 2 - 140, 20, 280, 30);
      ctx.fillStyle = '#ffd166';
      ctx.font = 'bold 14px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`第 ${S.wave} 波来袭！`, canvas.width / 2, 35);
    }

    // 暂停提示
    if (S.paused && !S.over) {
      ctx.fillStyle = 'rgba(0,0,0,.55)';
      ctx.fillRect(canvas.width / 2 - 60, canvas.height / 2 - 18, 120, 36);
      ctx.fillStyle = '#ffd166';
      ctx.font = 'bold 16px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('已暂停', canvas.width / 2, canvas.height / 2);
    }
  }

  function drawCell(x, y, color, label) {
    const ox = panX + x * cell, oy = panY + y * cell;
    ctx.fillStyle = color;
    ctx.fillRect(ox + 2, oy + 2, cell - 4, cell - 4);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 16px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, ox + cell / 2, oy + cell / 2);
  }

  // ---------- 事件 ----------
  function bindEvents() {
    canvas.addEventListener('mousemove', e => {
      const rect = canvas.getBoundingClientRect();
      const sc = canvas.width / rect.width;
      const px = (e.clientX - rect.left) * sc, py = (e.clientY - rect.top) * sc;
      const gx = Math.floor((px - panX) / cell);
      const gy = Math.floor((py - panY) / cell);
      S.hover = (gx >= 0 && gx < W && gy >= 0 && gy < H) ? { x: gx, y: gy } : null;
    });
    canvas.addEventListener('mouseleave', () => { S.hover = null; });
    canvas.addEventListener('contextmenu', e => { e.preventDefault(); onRight(); });
    canvas.addEventListener('click', e => {
      if (S.choices || S.over) return;
      const rect = canvas.getBoundingClientRect();
      const sc = canvas.width / rect.width;
      const px = (e.clientX - rect.left) * sc, py = (e.clientY - rect.top) * sc;
      const gx = Math.floor((px - panX) / cell);
      const gy = Math.floor((py - panY) / cell);
      if (gx < 0 || gx >= W || gy < 0 || gy >= H) return;
      onCellClick(gx, gy);
    });
    window.addEventListener('keydown', e => {
      if (e.key === '1') selectTower('arrow');
      else if (e.key === '2') selectTower('ice');
      else if (e.key === '3') selectTower('bomb');
      else if (e.key === '4') selectTower('tesla');
      else if (e.key === 'Escape') { S.pendingTower = null; S.selTower = null; }
      else if (e.key === ' ') { e.preventDefault(); S.paused = !S.paused; }
      else if (e.key === 'Enter') { e.preventDefault(); nextWave(); }
    });
  }

  function onCellClick(x, y) {
    const t = S.towers.find(t => t.x === x && t.y === y);
    if (S.pendingTower) {
      if (placeTower(x, y, S.pendingTower)) {
        // 按住 Shift 可连续放
      } else {
        S.selTower = t || null;
      }
      return;
    }
    S.selTower = t ? { x, y } : null;
  }

  function onRight() {
    if (!S.selTower) return;
    sellTower(S.selTower.x, S.selTower.y);
    S.selTower = null;
  }

  function selectTower(kind) {
    if (S.choices || S.over) return;
    if (S.pendingTower === kind) S.pendingTower = null;
    else { S.pendingTower = kind; S.selTower = null; }
  }

  function nextWave() {
    if (S.choices || S.over) return;
    if (S.spawning || S.enemies.length) { flash('请先清理当前波'); return; }
    startNextWave();
  }

  // ---------- UI ----------
  function updateUI() {
    document.getElementById('gold').textContent = S.gold;
    document.getElementById('lives').textContent = S.lives;
    document.getElementById('wave').textContent = `${S.wave}/${TOTAL_WAVES}`;
    document.getElementById('score').textContent = S.score;
    // 波次按钮
    const nb = document.getElementById('nextWaveBtn');
    if (nb) {
      nb.disabled = !(!S.spawning && S.enemies.length === 0 && !S.over && !S.choices && S.wave < TOTAL_WAVES);
    }
    // 塔按钮状态
    for (const [kind, def] of Object.entries(TOWERS)) {
      const btn = document.getElementById('tower_' + kind);
      if (!btn) continue;
      const cost = effectiveCost(kind);
      btn.dataset.cost = cost;
      btn.classList.toggle('on', S.pendingTower === kind);
      btn.disabled = S.gold < cost || !!S.choices || !!S.over;
      btn.querySelector('.cost').textContent = cost;
    }
    // 升级 / 拆除面板（只在内容变化时重建，否则点击会被每帧替换的节点吞掉）
    const up = document.getElementById('upgradePanel');
    const sel = S.selTower ? S.towers.find(t => t.x === S.selTower.x && t.y === S.selTower.y) : null;
    if (sel) {
      const def = TOWERS[sel.kind];
      const cost = Math.floor(def.cost * (0.8 + sel.lvl * 0.6));
      const refund = Math.floor(def.cost * (0.6 + (sel.lvl - 1) * 0.3));
      up.classList.remove('hidden');
      const sig = `${sel.x},${sel.y}|${sel.kind}|${sel.lvl}|${cost}|${refund}`;
      if (up.dataset.sig !== sig) {
        up.dataset.sig = sig;
        up.innerHTML = `<b>${def.glyph} ${def.name}</b> · Lv.${sel.lvl}` +
          `<div class="up-row"><span>升一级</span><button class="btn" id="btnUp" ${sel.lvl >= 3 ? 'disabled' : ''}>${sel.lvl >= 3 ? '已满级' : cost + ' 金'}</button></div>` +
          `<div class="up-row"><span>拆除</span><button class="btn ghost" id="btnSell">+${refund} 金</button></div>` +
          `<div class="up-row"><span>路径长度</span><b>${S.wavePathLen} 格</b></div>`;
        document.getElementById('btnUp').onclick = () => upgradeTower(sel.x, sel.y);
        document.getElementById('btnSell').onclick = () => { sellTower(sel.x, sel.y); S.selTower = null; };
      }
    } else {
      if (S.selTower) S.selTower = null;
      up.classList.add('hidden');
      up.dataset.sig = '';
    }
    // Roguelike 三选一
    const ch = document.getElementById('choices');
    if (S.choices) {
      ch.classList.remove('hidden');
      const sig = S.choices.map(c => c.id).join(',');
      if (ch.dataset.sig !== sig) {
        ch.dataset.sig = sig;
        ch.innerHTML = '<h3>选择一项强化</h3>' + S.choices.map(c =>
          `<button class="choice" data-id="${c.id}"><b>${c.text}</b></button>`
        ).join('');
        ch.querySelectorAll('.choice').forEach(b => b.onclick = () => applyChoice(b.dataset.id));
      }
    } else {
      if (ch.dataset.sig) { ch.dataset.sig = ''; ch.innerHTML = ''; }
      ch.classList.add('hidden');
    }
    // 结束
    const ov = document.getElementById('over');
    if (S.over) {
      ov.classList.remove('hidden');
      const sig = `${S.over}|${S.wave}|${S.kills}|${S.score}`;
      if (ov.dataset.sig !== sig) {
        ov.dataset.sig = sig;
        ov.innerHTML = `<h2>${S.over === 'win' ? '🎉 胜利！' : '💀 失败'}</h2>` +
          `<p>守住 ${S.wave}/${TOTAL_WAVES} 波 · 击杀 ${S.kills} · 分数 ${S.score}</p>` +
          `<button class="btn primary" id="btnRestart">再来一局</button>`;
        document.getElementById('btnRestart').onclick = () => { reset(); nextWave(); };
      }
    } else {
      if (ov.dataset.sig) ov.dataset.sig = '';
      ov.classList.add('hidden');
    }
  }

  // ---------- 启动 ----------
  window.addEventListener('DOMContentLoaded', () => {
    reset();
    init();
  });

  window.MAZE = {
    reset, nextWave, selectTower, TOWERS, ENEMY_TYPES,
    canPlace, placeTower, sellTower, upgradeTower, rollChoices, applyChoice,
    get debug() { return {
      grid: S.grid.slice(),
      towers: S.towers.map(t => ({ ...t })),
      enemies: S.enemies.map(e => ({ ...e, path: null })),
      gold: S.gold, lives: S.lives, wave: S.wave, score: S.score,
      wavePathLen: S.wavePathLen, pathLen: S.path ? S.path.length : 0,
      spawning: S.spawning, spawnQueueLen: S.spawnQueue.length,
      waveDone: S.waveDone, over: S.over, kills: S.kills,
      choices: S.choices ? S.choices.map(c => c.id) : null,
      buffs: { ...S.buffs }
    }; },
    get pathExists() { return !!S.path; }
  };
})();
