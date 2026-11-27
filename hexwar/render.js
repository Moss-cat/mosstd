/* =========================================================
   HEXWAR · 六角棋盘渲染与地图操作
   ========================================================= */
(function (HW) {
  'use strict';

  const C = HW.C;
  const G = HW.G;

  let canvas = null;
  let ctx = null;
  const view = { w: 0, h: 0, size: 24, cx: 0, cy: 0, fit: 24, zoom: 0, center: null };
  const MIN_ZOOM = 1, MAX_ZOOM = 9, DEFAULT_ZOOM = 2.6;

  function applyView() {
    view.size = view.fit * (view.zoom || DEFAULT_ZOOM);
    view.cx = view.w / 2 - view.center.x * view.size;
    view.cy = view.h / 2 - view.center.y * view.size;
  }

  function onScreen(x, y) {
    const m = view.size * 2;
    return x >= -m && x <= view.w + m && y >= -m && y <= view.h + m;
  }

  function resetView() {
    const st = G.state;
    view.zoom = DEFAULT_ZOOM;
    view.center = null;
    if (st && st.players) {
      const me = C.playerById(st, G.myId) || st.players[0];
      if (me) {
        const pos = hexPix(me.base.q, me.base.r, 1);
        view.center = { x: pos.x, y: pos.y };
      }
    }
    layout();
  }

  function hexPix(q, r, s) {
    return { x: s * 1.5 * q, y: s * Math.sqrt(3) * (r + q / 2) };
  }

  function hexRound(x, y, z) {
    let rx = Math.round(x), ry = Math.round(y), rz = Math.round(z);
    const dx = Math.abs(rx - x), dy = Math.abs(ry - y), dz = Math.abs(rz - z);
    if (dx > dy && dx > dz) rx = -ry - rz;
    else if (dy > dz) ry = -rx - rz;
    else rz = -rx - ry;
    return { q: rx, r: rz };
  }

  function hexPath(x, y, s) {
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = Math.PI / 180 * (60 * i);
      const px = x + s * Math.cos(a);
      const py = y + s * Math.sin(a);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  function hexA(hex, a) {
    const h = String(hex || '#ffffff').replace('#', '');
    const n = parseInt(h.length === 3 ? h.split('').map(function (c) { return c + c; }).join('') : h, 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }

  function roundRect(x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  /* ---------------- 尺寸 ---------------- */
  function layout() {
    if (!canvas) return;
    const box = canvas.parentElement.getBoundingClientRect();
    const w = Math.max(320, Math.floor(box.width));
    const h = Math.max(300, Math.floor(box.height));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const st = G.state;
    const tiles = st && st.map ? Object.keys(st.map).map(function (k) { return st.map[k]; }) : [];
    let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
    tiles.forEach(function (t) {
      const p = hexPix(t.q, t.r, 1);
      minX = Math.min(minX, p.x - 1);
      maxX = Math.max(maxX, p.x + 1);
      minY = Math.min(minY, p.y - .87);
      maxY = Math.max(maxY, p.y + .87);
    });
    if (!tiles.length) { minX = -6; maxX = 6; minY = -6; maxY = 6; }
    const pad = Math.max(18, Math.min(34, w * .05));
    view.fit = Math.min((w - pad * 2) / (maxX - minX), (h - pad * 2) / (maxY - minY));
    view.w = w; view.h = h;
    if (!view.center) view.center = { x: (minX + maxX) / 2, y: (minY + maxY) / 2 };
    if (!view.zoom) view.zoom = DEFAULT_ZOOM;
    applyView();
  }

  function pickTile(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const px = clientX - rect.left;
    const py = clientY - rect.top;
    const s = view.size || 24;
    const x = (px - view.cx) / s;
    const y = (py - view.cy) / s;
    const q = (2 / 3) * x;
    const r = (-1 / 3) * x + (Math.sqrt(3) / 3) * y;
    return hexRound(q, -q - r, r);
  }

  /* ---------------- 绘制 ---------------- */
  function drawTile(t, x, y, s) {
    hexPath(x, y, s * .97);
    if (t.type === 'gold') ctx.fillStyle = '#35290f';
    else if (t.type === 'rock') ctx.fillStyle = '#242a31';
    else ctx.fillStyle = ((t.q + t.r) & 1) ? '#16261c' : '#142219';
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = t.type === 'gold' ? 'rgba(255,209,102,.32)'
      : t.type === 'rock' ? 'rgba(96,110,124,.34)' : 'rgba(46,74,57,.6)';
    ctx.stroke();

    if (t.type === 'gold') {
      ctx.beginPath();
      ctx.arc(x, y, s * .27, 0, 6.2832);
      ctx.fillStyle = '#ffd166';
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = '#9c7418';
      ctx.stroke();
      ctx.fillStyle = '#5a4208';
      ctx.font = '700 ' + (s * .34) + 'px "Microsoft YaHei",sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('金', x, y + s * .02);
    } else if (t.type === 'rock') {
      ctx.beginPath();
      ctx.moveTo(x - s * .38, y + s * .24);
      ctx.lineTo(x - s * .1, y - s * .26);
      ctx.lineTo(x + s * .16, y + s * .24);
      ctx.closePath();
      ctx.fillStyle = '#3b444e';
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(x - s * .02, y + s * .26);
      ctx.lineTo(x + s * .24, y - s * .12);
      ctx.lineTo(x + s * .44, y + s * .26);
      ctx.closePath();
      ctx.fillStyle = '#2d353d';
      ctx.fill();
    }
  }

  function drawWaypoints(st, a, s) {
    if (!a.wps.length) return;
    ctx.save();
    ctx.setLineDash([6, 6]);
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(255,209,102,.62)';
    let from = hexPix(a.q, a.r, s);
    a.wps.forEach(function (w) {
      const to = hexPix(w[0], w[1], s);
      ctx.beginPath();
      ctx.moveTo(view.cx + from.x, view.cy + from.y);
      ctx.lineTo(view.cx + to.x, view.cy + to.y);
      ctx.stroke();
      from = to;
    });
    ctx.setLineDash([]);
    a.wps.forEach(function (w, i) {
      const p = hexPix(w[0], w[1], s);
      const x = view.cx + p.x, y = view.cy + p.y;
      ctx.beginPath();
      ctx.arc(x, y, s * .24, 0, 6.2832);
      ctx.fillStyle = '#ffd166';
      ctx.fill();
      ctx.fillStyle = '#241a04';
      ctx.font = '700 ' + (s * .3) + 'px Consolas,monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(i + 1, x, y + s * .01);
    });
    ctx.restore();
  }

  function drawBase(p, s) {
    const pos = hexPix(p.base.q, p.base.r, s);
    const x = view.cx + pos.x, y = view.cy + pos.y;

    ctx.beginPath();
    ctx.arc(x, y, s * 1.5, 0, 6.2832);
    ctx.fillStyle = hexA(p.color, p.alive ? .1 : .04);
    ctx.fill();

    hexPath(x, y, s * .74);
    ctx.fillStyle = '#0b1510';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = p.alive ? p.color : '#4a5a50';
    ctx.stroke();

    hexPath(x, y, s * .45);
    ctx.fillStyle = p.alive ? p.color : '#3d4a42';
    ctx.fill();

    ctx.fillStyle = '#08120c';
    ctx.font = '800 ' + (s * .4) + 'px "Microsoft YaHei",sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('堡', x, y + s * .01);

    const bw = s * 1.8, bh = Math.max(4, s * .16);
    const bx = x - bw / 2, by = y - s * 1.2;
    ctx.fillStyle = 'rgba(0,0,0,.55)';
    roundRect(bx, by, bw, bh, 3);
    ctx.fill();
    const pct = Math.max(0, p.base.hp / p.base.maxHp);
    ctx.fillStyle = pct > .5 ? '#7ec850' : pct > .25 ? '#ffd166' : '#ff5f7e';
    roundRect(bx, by, Math.max(0, bw * pct), bh, 3);
    ctx.fill();

    ctx.fillStyle = p.alive ? '#e6f3ea' : '#728477';
    ctx.font = '600 ' + (s * .32) + 'px "Microsoft YaHei",sans-serif';
    ctx.fillText(p.name, x, y + s * 1.06);
  }

  function drawTower(t, s) {
    const pos = hexPix(t.q, t.r, s);
    const x = view.cx + pos.x, y = view.cy + pos.y;
    const def = C.TOWER_TYPES[t.type];
    if (!def) return;
    const p = C.playerById(G.state, t.owner);
    const color = p ? p.color : '#888';
    ctx.beginPath();
    ctx.arc(x, y, s * .38, 0, 6.2832);
    ctx.fillStyle = '#0b1510';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = color;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y, s * .24, 0, 6.2832);
    ctx.fillStyle = hexA(def.color, .35);
    ctx.fill();
    ctx.fillStyle = def.color;
    ctx.font = '700 ' + (s * .33) + 'px "Microsoft YaHei",sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(def.glyph, x, y + s * .02);
    if (t.hp < t.maxHp) {
      const bw = s * .82, bh = 3;
      ctx.fillStyle = 'rgba(0,0,0,.6)';
      ctx.fillRect(x - bw / 2, y - s * .56, bw, bh);
      ctx.fillStyle = '#ffd166';
      ctx.fillRect(x - bw / 2, y - s * .56, bw * Math.max(0, t.hp / t.maxHp), bh);
    }
  }

  /* 结算后播放行军动画：沿本回合实际走过的格子插值 */
  function armyPix(a, s, animT) {
    if (animT < 1 && a.animPath && a.animPath.length > 1) {
      const path = a.animPath;
      const f = animT * (path.length - 1);
      const i = Math.min(path.length - 2, Math.floor(f));
      const t = f - i;
      const p0 = hexPix(path[i][0], path[i][1], s);
      const p1 = hexPix(path[i + 1][0], path[i + 1][1], s);
      return { x: view.cx + p0.x + (p1.x - p0.x) * t, y: view.cy + p0.y + (p1.y - p0.y) * t };
    }
    const p = hexPix(a.q, a.r, s);
    return { x: view.cx + p.x, y: view.cy + p.y };
  }

  function draw() {
    if (!ctx) return;
    if (G.screen !== 'game') return;
    const st = G.state;
    if (!st || !st.map) return;
    if (!view.size) layout();
    const s = view.size;
    const now = Date.now();
    let animT = 1;
    if (st.phase === 'plan') {
      const key = st.round + '|plan';
      const hasAnim = st.armies.some(function (a) { return a.animPath && a.animPath.length > 1; });
      if (hasAnim && G.animKey !== key) { G.animKey = key; G.animStart = now; }
      if (hasAnim && G.animKey === key) animT = Math.min(1, (now - G.animStart) / 1100);
    }
    ctx.clearRect(0, 0, view.w, view.h);

    const me = C.playerById(st, G.myId);
    const keys = Object.keys(st.map);

    /* 地块 */
    for (let i = 0; i < keys.length; i++) {
      const t = st.map[keys[i]];
      const pos = hexPix(t.q, t.r, s);
      const x = view.cx + pos.x, y = view.cy + pos.y;
      if (!onScreen(x, y)) continue;
      drawTile(t, x, y, s);
      st.players.forEach(function (p) {
        if (!p.alive) return;
        if (C.hexDist(t, p.base) <= 3) {
          hexPath(x, y, s * .97);
          ctx.fillStyle = hexA(p.color, .045);
          ctx.fill();
        }
      });
      if (st.flash && st.flash[keys[i]] && st.flash[keys[i]] > now) {
        const a = Math.min(.4, (st.flash[keys[i]] - now) / 1000);
        hexPath(x, y, s * .95);
        ctx.fillStyle = 'rgba(255,80,90,' + a.toFixed(3) + ')';
        ctx.fill();
      }
    }

    /* 建造可落点 */
    if (G.buildType && me && me.alive && st.phase === 'plan') {
      for (let i = 0; i < keys.length; i++) {
        const t = st.map[keys[i]];
        if (!buildable(st, t, me)) continue;
        const pos = hexPix(t.q, t.r, s);
        if (!onScreen(view.cx + pos.x, view.cy + pos.y)) continue;
        hexPath(view.cx + pos.x, view.cy + pos.y, s * .82);
        ctx.strokeStyle = 'rgba(126,200,80,.55)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 4]);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    /* 选中军队的可移动范围（按速度） */
    if (!G.buildType && !G.skillTarget && G.selArmy && me && me.alive && st.phase === 'plan') {
      const sel = st.armies.find(function (a) { return a.id === G.selArmy; });
      if (sel) {
        const spd = C.speedOf(st, sel);
        for (let i = 0; i < keys.length; i++) {
          const t = st.map[keys[i]];
          if (t.type === 'rock' || C.hexDist(t, sel) > spd) continue;
          const pos = hexPix(t.q, t.r, s);
          if (!onScreen(view.cx + pos.x, view.cy + pos.y)) continue;
          hexPath(view.cx + pos.x, view.cy + pos.y, s * .9);
          ctx.fillStyle = 'rgba(76,201,240,.08)';
          ctx.fill();
        }
      }
    }

    /* 技能可选目标 */
    if (G.skillTarget && me && me.alive && st.phase === 'plan') {
      const sk = C.skillsOf(me.race).find(function (x) { return x.id === G.skillTarget; });
      if (sk) {
        for (let i = 0; i < keys.length; i++) {
          const t = st.map[keys[i]];
          const ok = t.type !== 'rock' && (!(sk.fx && sk.fx.freeTower) || buildable(st, t, me));
          if (!ok) continue;
          const pos = hexPix(t.q, t.r, s);
          if (!onScreen(view.cx + pos.x, view.cy + pos.y)) continue;
          hexPath(view.cx + pos.x, view.cy + pos.y, s * .84);
          ctx.strokeStyle = 'rgba(255,160,90,.5)';
          ctx.lineWidth = 1.5;
          ctx.setLineDash([4, 4]);
          ctx.stroke();
          ctx.setLineDash([]);
        }
      }
    }

    /* 选中军队路线 */
    if (G.selArmy) {
      const a = st.armies.find(function (x) { return x.id === G.selArmy; });
      if (a) drawWaypoints(st, a, s);
    }

    /* 主塔 */
    st.players.forEach(function (p) { if (p.base.hp > 0 || p.alive) drawBase(p, s); });

    /* 防御塔 */
    st.towers.forEach(function (t) { drawTower(t, s); });

    /* 军队（同格错开） */
    const stack = {};
    st.armies.forEach(function (a) {
      const k = C.key(a.q, a.r);
      (stack[k] = stack[k] || []).push(a);
    });
    Object.keys(stack).forEach(function (k) {
      const list = stack[k];
      list.forEach(function (a, idx) {
        const p = C.playerById(st, a.owner);
        if (!p) return;
        const ap = armyPix(a, s, animT);
        let x = ap.x, y = ap.y;
        if (!onScreen(x, y)) return;
        if (list.length > 1) {
          const ang = (idx / list.length) * Math.PI * 2 - Math.PI / 2;
          x += Math.cos(ang) * s * .24;
          y += Math.sin(ang) * s * .24;
        }
        ctx.beginPath();
        ctx.arc(x, y, s * .34, 0, 6.2832);
        ctx.fillStyle = '#0a1410';
        ctx.fill();
        ctx.lineWidth = 2.4;
        ctx.strokeStyle = p.color;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(x, y, s * .22, 0, 6.2832);
        ctx.fillStyle = hexA(p.color, .25);
        ctx.fill();
        ctx.fillStyle = '#eef8f0';
        ctx.font = '700 ' + (s * .29) + 'px Consolas,monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(a.men), x, y + s * .015);
        if (G.selArmy === a.id) {
          ctx.beginPath();
          ctx.arc(x, y, s * .47, 0, 6.2832);
          ctx.strokeStyle = '#ffd166';
          ctx.lineWidth = 2;
          ctx.setLineDash([5, 4]);
          ctx.stroke();
          ctx.setLineDash([]);
        }
      });
    });

    /* 悬停 */
    if (G.hover && st.map[G.hover]) {
      const t = st.map[G.hover];
      const pos = hexPix(t.q, t.r, s);
      let ok = true;
      const sk = G.skillTarget
        ? C.skillsOf(me ? me.race : 'human').find(function (x) { return x.id === G.skillTarget; })
        : null;
      if (sk) {
        ok = t.type !== 'rock' && (!(sk.fx && sk.fx.freeTower) || (!!me && buildable(st, t, me)));
        const rad = (sk.fx && sk.fx.radius) || 0;
        if (ok && rad > 0) {
          for (let i = 0; i < keys.length; i++) {
            const tt = st.map[keys[i]];
            if (C.hexDist(tt, t) > rad) continue;
            const pp = hexPix(tt.q, tt.r, s);
            hexPath(view.cx + pp.x, view.cy + pp.y, s * .9);
            ctx.fillStyle = 'rgba(255,140,80,.12)';
            ctx.fill();
          }
        }
      } else if (G.buildType) {
        ok = !!me && buildable(st, t, me);
      }
      hexPath(view.cx + pos.x, view.cy + pos.y, s * .94);
      ctx.strokeStyle = G.skillTarget
        ? (ok ? 'rgba(255,170,90,.95)' : 'rgba(255,95,126,.8)')
        : G.buildType ? (ok ? 'rgba(126,200,80,.9)' : 'rgba(255,95,126,.8)') : 'rgba(255,209,102,.85)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  function buildable(st, t, me) {
    if (!t || t.type !== 'empty') return false;
    if (!me || !me.alive) return false;
    if (C.hexDist(t, me.base) > 4) return false;
    if (st.towers.some(function (x) { return x.q === t.q && x.r === t.r; })) return false;
    if (st.players.some(function (x) { return x.base.q === t.q && x.base.r === t.r; })) return false;
    if (st.armies.some(function (a) { return a.q === t.q && a.r === t.r; })) return false;
    return true;
  }

  /* ---------------- 交互 ---------------- */
  function onClick(e) {
    const st = G.state;
    if (!st || !st.map) return;
    if (st.phase !== 'plan') {
      HW.UI.toast(st.phase === 'resolve' ? '战斗结算中，等下一回合' : '对局已经结束');
      return;
    }
    const me = C.playerById(st, G.myId);
    if (!me || !me.alive) { HW.UI.toast('你已出局，只能观战'); return; }
    const t = pickTile(e.clientX, e.clientY);
    const tile = st.map[C.key(t.q, t.r)];
    if (!tile) return;

    if (G.skillTarget) {
      const sk = C.skillsOf(me.race).find(function (x) { return x.id === G.skillTarget; });
      if (!sk) { G.skillTarget = null; HW.UI.renderSkills(); return; }
      if (tile.type === 'rock') { HW.UI.toast('不能以山岩为目标'); return; }
      if (sk.fx && sk.fx.freeTower && !buildable(st, tile, me)) { HW.UI.toast('需要主塔 4 格内的空地块'); return; }
      HW.NET.sendCmd({ t: 'skill', id: sk.id, q: t.q, r: t.r });
      G.skillTarget = null;
      HW.UI.renderSkills();
      HW.UI.renderHints();
      HW.UI.sfx('select', .25);
      return;
    }

    if (G.buildType) {
      if (tile.type !== 'empty') { HW.UI.toast('这里不能建造'); return; }
      HW.NET.sendCmd({ t: 'build', btype: G.buildType, q: t.q, r: t.r });
      return;
    }

    const own = st.armies.find(function (a) {
      return a.owner === me.id && a.q === t.q && a.r === t.r;
    });
    if (own) {
      G.selArmy = own.id;
      G.buildType = null;
      G.skillTarget = null;
      HW.UI.renderArmies();
      HW.UI.renderShop();
      HW.UI.renderSkills();
      HW.UI.renderHints();
      HW.UI.sfx('select', .2);
      return;
    }

    if (!G.selArmy) { HW.UI.toast('先选中一支我方军队，再点地块设路点'); return; }
    const a = st.armies.find(function (x) { return x.id === G.selArmy; });
    if (!a) { G.selArmy = null; return; }
    if (tile.type === 'rock') { HW.UI.toast('山岩无法通行'); return; }
    if (a.wps.length >= C.MAX_WPS) { HW.UI.toast('最多 ' + C.MAX_WPS + ' 个路点'); return; }
    const wps = a.wps.concat([[t.q, t.r]]);
    const spd = C.speedOf(st, a);
    const need = C.routeLen(st, a, wps);
    if (need === Infinity) { HW.UI.toast('路线被山岩或敌方主塔阻断'); return; }
    if (need > spd) { HW.UI.toast('军队速度 ' + spd + ' 格，这条路线需要 ' + need + ' 格'); return; }
    if (G.mode === 'guest') { a.wps = wps; a.wpi = 0; HW.UI.renderArmies(); HW.UI.renderHints(); }
    HW.NET.sendCmd({ t: 'wps', army: a.id, wps: wps });
    HW.UI.sfx('click', .15);
  }

  function onRight(e) {
    e.preventDefault();
    const st = G.state;
    if (!st || st.phase !== 'plan') return;
    if (G.skillTarget) {
      G.skillTarget = null;
      HW.UI.renderSkills();
      HW.UI.renderHints();
      return;
    }
    if (G.buildType) {
      G.buildType = null;
      HW.UI.renderShop();
      HW.UI.renderHints();
      return;
    }
    if (!G.selArmy) return;
    const a = st.armies.find(function (x) { return x.id === G.selArmy; });
    if (!a || !a.wps.length) return;
    const wps = a.wps.slice(0, -1);
    if (G.mode === 'guest') { a.wps = wps; a.wpi = 0; HW.UI.renderArmies(); HW.UI.renderHints(); }
    HW.NET.sendCmd({ t: 'wps', army: a.id, wps: wps });
  }

  function onMove(e) {
    const st = G.state;
    if (!st || !st.map) return;
    const t = pickTile(e.clientX, e.clientY);
    const k = C.key(t.q, t.r);
    G.hover = st.map[k] ? k : null;
  }

  /* ---------------- 镜头：拖拽平移 / 滚轮缩放 ---------------- */
  let drag = null;

  function dragCenter() {
    return view.center ? { x: view.center.x, y: view.center.y } : null;
  }

  function onDown(e) {
    if (e.button !== 0) return;
    drag = { x: e.clientX, y: e.clientY, moved: false, center: dragCenter(), touch: false };
  }

  function onDrag(e) {
    if (!drag || !drag.center) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 6) return;
    drag.moved = true;
    view.center.x = drag.center.x - dx / view.size;
    view.center.y = drag.center.y - dy / view.size;
    applyView();
  }

  function onUp(e) {
    if (!drag || drag.touch) return;
    const wasClick = !drag.moved;
    drag = null;
    if (wasClick && e.target === canvas) onClick(e);
  }

  function onWheel(e) {
    e.preventDefault();
    if (!view.fit || !view.center) return;
    const rect = canvas.getBoundingClientRect();
    const px = e.clientX - rect.left, py = e.clientY - rect.top;
    const wx = (px - view.cx) / view.size, wy = (py - view.cy) / view.size;
    const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
    view.zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, view.zoom * factor));
    view.size = view.fit * view.zoom;
    view.center.x = wx + (view.w / 2 - px) / view.size;
    view.center.y = wy + (view.h / 2 - py) / view.size;
    applyView();
  }

  function onTouchStart(e) {
    if (e.touches.length !== 1) { drag = null; return; }
    const t = e.touches[0];
    drag = { x: t.clientX, y: t.clientY, moved: false, center: dragCenter(), touch: true };
  }

  function onTouchMove(e) {
    if (!drag || !drag.touch) return;
    e.preventDefault();
    const t = e.touches[0];
    if (t) onDrag({ clientX: t.clientX, clientY: t.clientY });
  }

  function onTouchEnd(e) {
    if (!drag || !drag.touch) return;
    const wasClick = !drag.moved;
    const t = e.changedTouches[0];
    drag = null;
    if (wasClick && t) onClick({ clientX: t.clientX, clientY: t.clientY });
  }

  function init() {
    canvas = document.getElementById('map');
    ctx = canvas.getContext('2d');
    canvas.addEventListener('contextmenu', onRight);
    canvas.addEventListener('mousemove', onMove);
    canvas.addEventListener('mouseleave', function () { G.hover = null; });
    canvas.addEventListener('mousedown', onDown);
    window.addEventListener('mousemove', onDrag);
    window.addEventListener('mouseup', onUp);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    canvas.addEventListener('touchstart', onTouchStart, { passive: true });
    canvas.addEventListener('touchmove', onTouchMove, { passive: false });
    canvas.addEventListener('touchend', onTouchEnd);
    window.addEventListener('resize', function () { layout(); });
    window.addEventListener('orientationchange', function () { setTimeout(layout, 150); });
  }

  function loop() {
    requestAnimationFrame(loop);
    if (G.screen !== 'game') return;
    HW.UI.updateTimer();
    draw();
  }

  HW.RENDER = { init: init, layout: layout, loop: loop, resetView: resetView };
})(window.HW = window.HW || {});
