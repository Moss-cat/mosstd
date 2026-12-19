/* =========================================================
   RHYTHM TD · 节奏塔防
   敌人沿路径走，每拍可以放一个塔，踩拍才够狠
   ========================================================= */
(function () {
  'use strict';

  const W = 12, H = 8;
  const WAVE_SPACING = 1800; // ms between enemy spawns
  const BEAT_MS = 600;       // BPM 100 → 每拍 600ms
  const MAX_LIVES = 15;
  const TOTAL_BEATS = 120;   // 总共 120 拍的关卡长度

  const TOWERS = {
    note:  { name: '音符塔', glyph: '♪', cost: 30, dmg: 15, range: 2.5, rate: 0.8, color: '#ffd166' },
    chord: { name: '和弦塔', glyph: '♫', cost: 60, dmg: 10, range: 2, rate: 0.35, color: '#9ef0a0', burst: 3 }, // 每拍多射几次
    rest:  { name: '休止塔', glyph: '⏸', cost: 50, dmg: 8, range: 3, rate: 1.0, slow: 0.4, slowDur: 1.2, color: '#8ab4ff' },
    wave:  { name: '波塔',   glyph: '〰️', cost: 90, dmg: 30, range: 2, rate: 1.5, splash: 1.5, color: '#c9a7ff' }
  };

  const ENEMIES = {
    quaver: { glyph: '♩', hp: 60,  speed: 2.0, reward: 10, color: '#d14d5b' },
    eighth: { glyph: '♫', hp: 30,  speed: 3.8, reward: 8,  color: '#ffae5e' },
    whole:  { glyph: '𝅝', hp: 180, speed: 1.2, reward: 25, color: '#8ab4ff' },
    sharp:  { glyph: '♯', hp: 100, speed: 1.8, reward: 18, color: '#c9a7ff', shield: 20 },
    final:  { glyph: '🎵', hp: 900, speed: 0.8, reward: 200, color: '#ffd166' }
  };

  // 预设蛇形路径（格子路径）
  const PATH = (() => {
    const p = [];
    // 横向蛇形
    for (let x = 0; x < W; x++) p.push({ x, y: 0 });
    for (let x = W - 1; x >= 0; x--) p.push({ x, y: 2 });
    for (let x = 0; x < W; x++) p.push({ x, y: 4 });
    for (let x = W - 1; x >= 0; x--) p.push({ x, y: 6 });
    return p;
  })();

  // 哪些格子是路径（敌人走），哪些是塔位
  const pathSet = new Set();
  for (let i = 0; i < PATH.length; i++) {
    pathSet.add(PATH[i].x + ',' + PATH[i].y);
    const n = PATH[i + 1];
    // 换行时敌人会垂直穿过中间格，这一格也不能建塔
    if (n && Math.abs(n.y - PATH[i].y) > 1) {
      pathSet.add(PATH[i].x + ',' + (PATH[i].y + Math.sign(n.y - PATH[i].y)));
    }
  }
  const buildable = new Set();
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (!pathSet.has(x + ',' + y)) buildable.add(x + ',' + y);

  const S = {
    towers: [],
    enemies: [],
    projectiles: [],
    gold: 150,
    lives: MAX_LIVES,
    beat: 0,
    lastBeatAt: 0,
    beatProgress: 0,
    beatFlash: 0,
    t: 0,
    over: null,
    hover: null,
    pendingTower: null,
    paused: false,
    speedMul: 1,
    spawnQueue: [],
    spawnNext: 0,
    bpm: 100,
    lastFrame: 0
  };

  function reset() {
    S.towers = []; S.enemies = []; S.projectiles = [];
    S.gold = 150; S.lives = MAX_LIVES;
    S.beat = 0; S.t = 0; S.over = null;
    S.pendingTower = null; S.paused = false; S.beatFlash = 0;
    S.lastBeatAt = 0;
    S.beatProgress = 0;
    buildSpawnQueue();
  }

  function buildSpawnQueue() {
    S.spawnQueue = [];
    let beat = 2;
    const push = (kind, gapBeats, repeat) => {
      for (let i = 0; i < repeat; i++) { S.spawnQueue.push({ beat, kind }); beat += gapBeats; }
    };
    push('quaver', 2, 6);
    push('eighth', 1, 5);
    push('quaver', 2, 8);
    push('sharp', 3, 3);
    push('whole', 4, 2);
    push('quaver', 1, 10);
    push('sharp', 2, 5);
    push('whole', 3, 4);
    push('final', 8, 1);
    S.spawnQueue.sort((a, b) => a.beat - b.beat);
    S.totalBeats = S.spawnQueue[S.spawnQueue.length - 1].beat + 10;
  }

  function canPlace(x, y) {
    if (x < 0 || x >= W || y < 0 || y >= H) return false;
    if (pathSet.has(x + ',' + y)) return false;
    if (S.towers.some(t => t.x === x && t.y === y)) return false;
    return true;
  }

  function placeTower(x, y, kind) {
    const def = TOWERS[kind];
    if (!def) return false;
    if (S.gold < def.cost) { flash('金币不够'); return false; }
    if (!canPlace(x, y)) { flash('只能在非路径格放塔'); return false; }
    S.gold -= def.cost;
    S.towers.push({ x, y, kind, cd: 0, burstLeft: 0, total: 0 });
    SFX('shoot', 0.2);
    flash(`已放 ${def.glyph} ${def.name}`);
    return true;
  }

  function trySpawnEnemy(beat) {
    while (S.spawnQueue.length && S.spawnQueue[0].beat <= beat) {
      const spec = S.spawnQueue.shift();
      const def = ENEMIES[spec.kind];
      S.enemies.push({
        id: Math.random(), kind: spec.kind,
        pathIdx: 0, progress: 0,
        x: PATH[0].x, y: PATH[0].y,
        hp: def.hp, maxHp: def.hp,
        speed: def.speed, shield: def.shield || 0,
        slowT: 0
      });
    }
  }

  function frame(now) {
    const raw = now - S.lastFrame;
    S.lastFrame = now;
    const dt = Math.min(0.05, raw / 1000) * (S.paused ? 0 : S.speedMul);

    if (S.over) { draw(); updateUI(); requestAnimationFrame(frame); return; }

    if (!S.lastBeatAt) S.lastBeatAt = now;
    const beatMs = 60000 / S.bpm;
    if (S.paused) {
      // 暂停时把节拍器钉住，恢复后不会抢拍
      S.lastBeatAt = now;
      S.beatProgress = 0;
      S.beatFlash = 0;
    } else {
      // 切后台回来时不补拍，避免一次性刷出一堆敌人
      if (now - S.lastBeatAt > beatMs * 4) S.lastBeatAt = now;
      while (now - S.lastBeatAt >= beatMs) {
        S.lastBeatAt += beatMs;
        S.beat++;
        S.beatFlash = 0.25;
        SFX('click', 0.12);
        trySpawnEnemy(S.beat);
      }
      S.beatProgress = ((now - S.lastBeatAt) % beatMs) / beatMs;
    }
    if (S.beatFlash > 0) S.beatFlash -= dt;

    // 敌人沿路径移动
    for (const e of S.enemies) {
      if (e.slowT > 0) e.slowT -= dt;
      const step = (e.slowT > 0 ? e.speed * (e.slowMul || 0.6) : e.speed) * dt;
      e.progress += step;
      while (e.progress >= 1 && e.pathIdx < PATH.length - 1) {
        e.progress -= 1;
        e.pathIdx++;
      }
      const cur = PATH[e.pathIdx];
      const nxt = PATH[Math.min(e.pathIdx + 1, PATH.length - 1)];
      e.x = cur.x + (nxt.x - cur.x) * e.progress;
      e.y = cur.y + (nxt.y - cur.y) * e.progress;
      if (e.pathIdx >= PATH.length - 1) {
        S.lives--; e.hp = 0;
        SFX('lose', 0.3);
        if (S.lives <= 0) S.over = 'lose';
      }
    }

    // 塔开火
    for (const t of S.towers) {
      t.cd -= dt;
      if (t.cd > 0) continue;
      const def = TOWERS[t.kind];
      // 找最靠前的敌人
      let target = null, bestIdx = -1, bestD = Infinity;
      for (const e of S.enemies) {
        if (e.hp <= 0) continue;
        const d = Math.hypot(e.x - t.x, e.y - t.y);
        if (d > def.range) continue;
        if (e.pathIdx > bestIdx || (e.pathIdx === bestIdx && d < bestD)) {
          bestIdx = e.pathIdx; bestD = d; target = e;
        }
      }
      if (!target) continue;
      const shots = def.burst || 1;
      for (let i = 0; i < shots; i++) fireTower(t, target, def, i);
      t.total += shots;
      t.cd = def.rate;
    }

    // 投射物
    for (const p of S.projectiles) {
      if (p.done) continue;
      p.t -= dt;
      if (p.t > 0) continue;
      p.done = true;
      if (p.kind === 'splash') {
        for (const e of S.enemies) {
          const d = Math.hypot(e.x - p.tx, e.y - p.ty);
          if (d <= p.splash) damageEnemy(e, p.dmg * (d < 0.5 ? 1 : 0.7));
        }
      } else {
        damageEnemy(p.target, p.dmg);
        if (p.slow && p.target && p.target.hp > 0) {
          p.target.slowT = p.slowDur || 1;
          p.target.slowMul = 1 - p.slow;
        }
      }
    }
    S.projectiles = S.projectiles.filter(p => !p.done);

    S.enemies = S.enemies.filter(e => e.hp > 0);

    // 胜利：所有敌人生成完且清空，还剩 beat
    if (S.spawnQueue.length === 0 && S.enemies.length === 0 && S.beat >= S.totalBeats - 5 && !S.over) {
      S.over = 'win';
    }

    draw();
    updateUI();
    requestAnimationFrame(frame);
  }

  function fireTower(t, target, def, seq) {
    const tx = target.x, ty = target.y;
    const delay = 0.18 + (seq || 0) * 0.05;
    if (seq === 0) SFX('shoot', 0.1);
    if (def.splash) {
      S.projectiles.push({ x: t.x, y: t.y, tx, ty, t: 0.25 + (seq || 0) * 0.05, kind: 'splash', dmg: def.dmg, splash: def.splash });
    } else {
      S.projectiles.push({ x: t.x, y: t.y, tx, ty, t: delay, kind: t.kind, dmg: def.dmg, slow: def.slow, slowDur: def.slowDur, target });
    }
  }

  function damageEnemy(e, dmg) {
    if (!e || e.hp <= 0) return;
    if (e.shield > 0) { const s = Math.min(e.shield, dmg); e.shield -= s; dmg -= s; }
    e.hp -= dmg;
    if (e.hp <= 0) {
      const def = ENEMIES[e.kind];
      S.gold += def.reward;
      SFX('boom', 0.2);
      flash(`击杀 +${def.reward}金`);
    }
  }

  // ---------- 渲染 ----------
  let canvas, ctx, cell;

  function init() {
    canvas = document.getElementById('rhythmCanvas');
    ctx = canvas.getContext('2d');
    canvas.width = 960; canvas.height = 640;
    cell = Math.min(canvas.width / W, canvas.height / H);
    bindEvents();
    requestAnimationFrame(frame);
  }

  function draw() {
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // 格子
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const ox = x * cell, oy = y * cell;
        if (pathSet.has(x + ',' + y)) ctx.fillStyle = '#243444';
        else ctx.fillStyle = ((x + y) & 1) ? '#162028' : '#141a20';
        ctx.fillRect(ox, oy, cell, cell);
        ctx.strokeStyle = 'rgba(80,110,140,.15)'; ctx.strokeRect(ox + 0.5, oy + 0.5, cell - 1, cell - 1);
      }
    }

    // 起点终点
    const start = PATH[0], end = PATH[PATH.length - 1];
    drawTile(start.x, start.y, '#7ec850', '入');
    drawTile(end.x, end.y, '#ff5f7e', '出');

    // 路径线
    ctx.save();
    ctx.strokeStyle = 'rgba(255,209,102,.35)';
    ctx.lineWidth = 3;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    for (let i = 0; i < PATH.length; i++) {
      const ox = PATH[i].x * cell + cell / 2, oy = PATH[i].y * cell + cell / 2;
      if (i === 0) ctx.moveTo(ox, oy); else ctx.lineTo(ox, oy);
    }
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // 塔
    for (const t of S.towers) {
      const def = TOWERS[t.kind];
      const ox = t.x * cell, oy = t.y * cell;
      ctx.fillStyle = def.color;
      ctx.fillRect(ox + 4, oy + 4, cell - 8, cell - 8);
      ctx.font = Math.floor(cell * 0.55) + 'px sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = '#0b1510';
      ctx.fillText(def.glyph, ox + cell / 2, oy + cell / 2 + 1);
    }

    // 敌人
    for (const e of S.enemies) {
      const def = ENEMIES[e.kind];
      const ox = e.x * cell + cell / 2, oy = e.y * cell + cell / 2;
      ctx.beginPath();
      ctx.arc(ox, oy, cell * 0.3, 0, 7);
      ctx.fillStyle = def.color; ctx.fill();
      ctx.font = Math.floor(cell * 0.5) + 'px sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fff';
      ctx.fillText(def.glyph, ox, oy);
      const pct = Math.max(0, e.hp / e.maxHp);
      ctx.fillStyle = 'rgba(0,0,0,.6)';
      ctx.fillRect(ox - cell * 0.32, oy - cell * 0.45, cell * 0.64, 4);
      ctx.fillStyle = pct > 0.5 ? '#7ec850' : pct > 0.25 ? '#ffd166' : '#ff5f7e';
      ctx.fillRect(ox - cell * 0.32, oy - cell * 0.45, cell * 0.64 * pct, 4);
      if (e.shield > 0) {
        ctx.strokeStyle = '#c08efc'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(ox, oy, cell * 0.36, 0, 7); ctx.stroke();
      }
      if (e.slowT > 0) {
        ctx.strokeStyle = '#8ab4ff'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(ox, oy, cell * 0.4, 0, 7); ctx.stroke();
      }
    }

    // 投射物
    for (const p of S.projectiles) {
      const ox = p.tx * cell + cell / 2, oy = p.ty * cell + cell / 2;
      if (p.kind === 'splash') {
        ctx.beginPath(); ctx.arc(ox, oy, p.splash * cell, 0, 7);
        ctx.fillStyle = 'rgba(201,167,255,.35)'; ctx.fill();
      } else {
        ctx.beginPath(); ctx.arc(ox, oy, 3, 0, 7);
        ctx.fillStyle = '#ffd166'; ctx.fill();
      }
    }

    // 悬停预览
    if (S.hover && S.pendingTower && !S.over) {
      const ok = canPlace(S.hover.x, S.hover.y) && S.gold >= TOWERS[S.pendingTower].cost;
      const def = TOWERS[S.pendingTower];
      const ox = S.hover.x * cell, oy = S.hover.y * cell;
      ctx.fillStyle = ok ? 'rgba(126,200,80,.28)' : 'rgba(255,95,126,.28)';
      ctx.fillRect(ox + 1, oy + 1, cell - 2, cell - 2);
      ctx.font = Math.floor(cell * 0.55) + 'px sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.globalAlpha = 0.6; ctx.fillText(def.glyph, ox + cell / 2, oy + cell / 2); ctx.globalAlpha = 1;
      ctx.beginPath(); ctx.arc(ox + cell / 2, oy + cell / 2, def.range * cell, 0, 7);
      ctx.strokeStyle = ok ? def.color : '#ff5f7e'; ctx.setLineDash([5, 4]); ctx.lineWidth = 1.2; ctx.stroke(); ctx.setLineDash([]);
    }

    // 节拍指示条
    const bx = 20, by = canvas.height - 30, bw = canvas.width - 40, bh = 8;
    ctx.fillStyle = '#141a20'; ctx.fillRect(bx, by, bw, bh);
    ctx.fillStyle = '#ffd166';
    ctx.fillRect(bx, by, bw * S.beatProgress, bh);
    ctx.strokeStyle = 'rgba(255,209,102,.4)'; ctx.strokeRect(bx, by, bw, bh);
    // 每拍标记
    const beatMs = 60000 / S.bpm;
    // 拍数显示
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 13px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
    ctx.fillText(`♪ Beat ${S.beat}`, canvas.width / 2, by - 4);
    // 节拍闪光
    if (S.beatFlash > 0) {
      ctx.fillStyle = `rgba(255,209,102,${S.beatFlash})`;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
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
    ctx.fillStyle = color; ctx.fillRect(ox + 2, oy + 2, cell - 4, cell - 4);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(label, ox + cell / 2, oy + cell / 2);
  }

  function flash(msg) {
    const el = document.getElementById('rhflash');
    if (!el) return;
    el.textContent = msg; el.classList.add('show');
    clearTimeout(flash._t); flash._t = setTimeout(() => el.classList.remove('show'), 1100);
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
      if (!S.pendingTower || S.over) return;
      const rect = canvas.getBoundingClientRect();
      const sc = canvas.width / rect.width;
      const x = Math.floor(((e.clientX - rect.left) * sc) / cell);
      const y = Math.floor(((e.clientY - rect.top) * sc) / cell);
      placeTower(x, y, S.pendingTower);
    });
    window.addEventListener('keydown', e => {
      const map = { '1': 'note', '2': 'chord', '3': 'rest', '4': 'wave' };
      if (map[e.key]) S.pendingTower = S.pendingTower === map[e.key] ? null : map[e.key];
      else if (e.key === ' ') { e.preventDefault(); S.paused = !S.paused; }
      else if (e.key === 'Escape') S.pendingTower = null;
    });
  }

  function updateUI() {
    document.getElementById('rhgold').textContent = S.gold;
    document.getElementById('rhlives').textContent = S.lives;
    document.getElementById('rhbeat').textContent = S.beat;
    // 塔按钮
    for (const [k, def] of Object.entries(TOWERS)) {
      const btn = document.getElementById('rht_' + k);
      if (!btn) continue;
      btn.classList.toggle('on', S.pendingTower === k);
      btn.disabled = S.gold < def.cost || !!S.over;
      btn.querySelector('.cost').textContent = def.cost;
    }
    // 结束
    const ov = document.getElementById('rh_over');
    if (S.over) {
      ov.classList.remove('hidden');
      const sig = `${S.over}|${S.beat}|${S.lives}`;
      if (ov.dataset.sig !== sig) {
        ov.dataset.sig = sig;
        ov.innerHTML = `<h2>${S.over === 'win' ? '🎵 完美演奏！' : '💀 节奏崩了'}</h2>` +
          `<p>第 ${S.beat} 拍 · 剩余生命 ${S.lives}</p>` +
          `<button class="btn primary" id="rhRestart">再来一局</button>`;
        document.getElementById('rhRestart').onclick = () => { reset(); };
      }
    } else {
      if (ov.dataset.sig) ov.dataset.sig = '';
      ov.classList.add('hidden');
    }
  }

  function selectTower(kind) {
    if (S.over) return;
    S.pendingTower = S.pendingTower === kind ? null : kind;
  }

  window.addEventListener('DOMContentLoaded', () => { reset(); init(); });
  window.RHYTHM = { reset, TOWERS, ENEMIES, placeTower, selectTower };
})();
