/* =========================================================
   绘制层：所有美术均为 Canvas 程序化绘制
   战斗、商店卡片、图鉴预览共用同一套函数，保证完全同步
   ========================================================= */

function hexA(hex, a) {
  if (typeof hex === 'string' && hex.indexOf('hsl(') === 0) {
    return hex.replace('hsl(', 'hsla(').replace(')', `,${a})`);
  }
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  return `rgba(${r},${g},${b},${a})`;
}

function rrect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function rect(ctx, x, y, w, h, col) {
  ctx.fillStyle = col;
  ctx.fillRect(x, y, w, h);
}

function circle(ctx, x, y, r, col) {
  ctx.fillStyle = col;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function poly(ctx, pts, col) {
  ctx.fillStyle = col;
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
  ctx.fill();
}

function seedOf(str) {
  let s = 0;
  for (let i = 0; i < str.length; i++) s = (s * 31 + str.charCodeAt(i)) % 997;
  return s;
}

/* 稀有度光环 + 呼吸光效 */
function drawAura(ctx, rarity, s, t) {
  const col = RARITY[rarity].color;
  const idx = RARITY_ORDER.indexOf(rarity);
  const pulse = 0.5 + 0.5 * Math.sin(t * 2);
  const r = s * 0.5;
  const g = ctx.createRadialGradient(0, 0, r * 0.15, 0, 0, r);
  g.addColorStop(0, hexA(col, 0.30 + 0.14 * pulse));
  g.addColorStop(0.65, hexA(col, 0.10 + 0.06 * pulse));
  g.addColorStop(1, hexA(col, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();

  if (idx >= 2) {
    ctx.save();
    ctx.rotate(t * 0.7 + idx);
    ctx.strokeStyle = hexA(col, 0.45 + 0.2 * pulse);
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 7]);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.95, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    ctx.setLineDash([]);
  }
  // 环绕光粒
  const n = idx * 2;
  for (let i = 0; i < n; i++) {
    const ang = t * 1.1 + (i * Math.PI * 2) / n;
    const rr = r * (0.85 + 0.08 * Math.sin(t * 2 + i));
    circle(ctx, Math.cos(ang) * rr, Math.sin(ang) * rr, 2.2, hexA(col, 0.9));
  }
}

/* 同名造型的差异化装饰：由 id 决定唯一组合，保证每座塔/每种怪外观不同 */
const VAR_ACCENTS = ['#ff6b6b', '#ffa14d', '#f5dd5d', '#9ce35d', '#5ee0a8', '#57cfff',
  '#7c8cff', '#c07bff', '#ff79c8', '#ff9c7a', '#8fd0ff', '#d6ff7a'];

function variantDeco(ctx, id, s, t, kind) {
  const v = seedOf(id);
  const ac = VAR_ACCENTS[v % VAR_ACCENTS.length];
  const style = Math.floor(v / 7) % 5;
  const n = 2 + (v % 4);
  const pulse = 0.5 + 0.5 * Math.sin(t * 2.4 + v);
  ctx.save();
  if (kind === 'enemy') {
    ctx.strokeStyle = hexA(ac, 0.45);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(0, s * 0.32, s * 0.22, s * 0.08, 0, 0, Math.PI * 2);
    ctx.stroke();
    if (style === 0) {
      for (const sx of [-1, 1]) {
        poly(ctx, [[sx * s * 0.13, -s * 0.26], [sx * s * 0.27, -s * 0.43], [sx * s * 0.20, -s * 0.22]], hexA(ac, 0.9));
      }
    } else if (style === 1) {
      for (let i = 0; i < n + 2; i++) {
        const bx = -s * 0.2 + i * (s * 0.4 / (n + 1));
        poly(ctx, [[bx - 2, -s * 0.12], [bx, -s * 0.31], [bx + 2, -s * 0.12]], hexA(ac, 0.72));
      }
    } else if (style === 2) {
      circle(ctx, 0, -s * 0.16, 3.4, hexA(ac, 0.95));
      circle(ctx, 0, -s * 0.16, 1.4, '#ffffff');
    } else if (style === 3) {
      ctx.strokeStyle = hexA(ac, 0.8);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-s * 0.16, -s * 0.04);
      ctx.lineTo(-s * 0.05, s * 0.06);
      ctx.lineTo(-s * 0.12, s * 0.12);
      ctx.stroke();
    } else {
      for (let i = 0; i < n; i++) {
        const a = t * 1.4 + i * 2.2;
        circle(ctx, Math.cos(a) * s * 0.28, Math.sin(a) * s * 0.14, 1.5, hexA(ac, 0.9));
      }
    }
  } else if (kind === 'device') {
    ctx.strokeStyle = hexA(ac, 0.45);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(0, s * 0.36, s * 0.28, s * 0.09, 0, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < n; i++) {
      const bx = -s * 0.3 + i * (s * 0.6 / Math.max(1, n - 1));
      circle(ctx, bx, s * 0.46, 1.5, hexA(ac, 0.85));
    }
    if (style === 0 || style === 3) {
      ctx.strokeStyle = hexA(ac, 0.3 + pulse * 0.25);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(0, s * 0.36, s * 0.34, s * 0.11, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (style === 2) {
      for (const sx of [-1, 1]) {
        poly(ctx, [[sx * s * 0.28, 0], [sx * s * 0.42, -s * 0.08], [sx * s * 0.40, s * 0.10]], hexA(ac, 0.6));
      }
    }
  }
  ctx.restore();
}

/* =========================================================
   炮塔
   ========================================================= */
/* =========================================================
   炮塔外观：底座 × 塔身 × 武器 × 挂件 × 专属配色
   210 座塔各自锁定一套不重复的组合，保证每座塔外观都不同。
   ========================================================= */
function shadeHex(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, Math.min(255, Math.round(((n >> 16) & 255) * f)));
  const g = Math.max(0, Math.min(255, Math.round(((n >> 8) & 255) * f)));
  const b = Math.max(0, Math.min(255, Math.round((n & 255) * f)));
  return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
}

function mixHex(a, b, k) {
  const na = parseInt(a.slice(1), 16), nb = parseInt(b.slice(1), 16);
  const ch = sh => Math.round(((na >> sh) & 255) * (1 - k) + ((nb >> sh) & 255) * k);
  return '#' + ((1 << 24) + (ch(16) << 16) + (ch(8) << 8) + ch(0)).toString(16).slice(1);
}

/* 每个炮塔族对应的武器形态 */
const TOWER_WEAPON_STYLE = {
  arrow: 'bolt', bolt: 'bolt', sniper: 'bolt',
  blade: 'blade',
  cannon: 'barrel', missile: 'barrel', magma: 'barrel',
  laser: 'beam', lightning: 'beam', void: 'beam',
  frost: 'aura', poison: 'aura', sonic: 'aura', tide: 'aura',
  holy: 'holy'
};

let TOWER_LOOK_INDEX = null;

/* 步长 7 与组合总数 450 互质：210 座塔的四元组组合互不重复 */
function towerLook(def) {
  if (!TOWER_LOOK_INDEX) {
    TOWER_LOOK_INDEX = new Map();
    TOWERS.forEach((d, i) => TOWER_LOOK_INDEX.set(d.id, i));
  }
  const idx = TOWER_LOOK_INDEX.has(def.id) ? TOWER_LOOK_INDEX.get(def.id) : seedOf(def.id) % 450;
  const v = (idx * 7 + 11) % 450;
  const el = ELEMENTS[def.element] || ELEMENTS.none;
  const seedAcc = VAR_ACCENTS[(idx * 5 + 3) % VAR_ACCENTS.length];
  const panel = mixHex(mixHex('#3c4655', el.color, 0.28 + (idx % 4) * 0.05), seedAcc, 0.12 + (idx % 3) * 0.05);
  const accent = mixHex(el.color, seedAcc, 0.32);
  return {
    idx,
    base: v % 5,
    body: Math.floor(v / 5) % 5,
    weapon: Math.floor(v / 25) % 3,
    extra: Math.floor(v / 75) % 6,
    style: TOWER_WEAPON_STYLE[def.shape] || 'beam',
    size: 0.94 + (idx % 5) * 0.022,
    pal: {
      panel,
      dark: shadeHex(panel, 0.6),
      light: shadeHex(panel, 1.3),
      metal: mixHex('#77808f', el.color, 0.18),
      accent,
      glow: RARITY[def.rarity].color
    }
  };
}

/* ---------- 底座：石台 / 六角平台 / 三脚架 / 履带 / 悬浮盘 ---------- */
function drawTowerBase(ctx, kind, p, t) {
  if (kind === 0) {
    poly(ctx, [[-18, 15], [-14, 6], [14, 6], [18, 15]], p.dark);
    poly(ctx, [[-14, 6], [14, 6], [12, 9], [-12, 9]], p.light);
    ctx.strokeStyle = hexA(p.accent, 0.45);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-13, 11.5); ctx.lineTo(13, 11.5);
    ctx.stroke();
    for (let i = -2; i <= 2; i++) circle(ctx, i * 6, 13.5, 1.1, p.metal);
  } else if (kind === 1) {
    const outer = [], inner = [];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * 6.283;
      outer.push([Math.cos(a) * 16, 10 + Math.sin(a) * 5.5]);
      inner.push([Math.cos(a) * 10, 10 + Math.sin(a) * 3.4]);
    }
    poly(ctx, outer, p.dark);
    poly(ctx, inner, p.panel);
    ctx.strokeStyle = hexA(p.accent, 0.7);
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    for (let i = 0; i <= 6; i++) {
      const q = inner[i % 6];
      if (i === 0) ctx.moveTo(q[0], q[1]); else ctx.lineTo(q[0], q[1]);
    }
    ctx.stroke();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * 6.283 + 0.52;
      circle(ctx, Math.cos(a) * 13, 10 + Math.sin(a) * 4.4, 1.1, p.metal);
    }
  } else if (kind === 2) {
    ctx.strokeStyle = p.metal;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(-14, 15); ctx.lineTo(-6, 2);
    ctx.moveTo(14, 15); ctx.lineTo(6, 2);
    ctx.moveTo(0, 16); ctx.lineTo(0, 2);
    ctx.stroke();
    circle(ctx, 0, 3, 6, p.dark);
    circle(ctx, 0, 3, 3.2, p.light);
    circle(ctx, -13, 15, 2.2, p.dark);
    circle(ctx, 13, 15, 2.2, p.dark);
  } else if (kind === 3) {
    rrect(ctx, -19, 3, 38, 13, 4);
    ctx.fillStyle = p.dark;
    ctx.fill();
    ctx.strokeStyle = p.metal;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    for (let i = -2; i <= 2; i++) {
      circle(ctx, i * 7.5, 9.5, 3.4, p.panel);
      circle(ctx, i * 7.5, 9.5, 1.3, p.metal);
    }
    rect(ctx, -13, 2, 26, 3, p.light);
  } else {
    const bob = Math.sin(t * 1.7) * 1.6;
    ctx.save();
    ctx.translate(0, bob);
    circle(ctx, 0, 12, 17, hexA(p.accent, 0.10));
    ctx.fillStyle = p.dark;
    ctx.beginPath();
    ctx.ellipse(0, 9, 16, 5.2, 0, 0, 6.283);
    ctx.fill();
    ctx.fillStyle = p.panel;
    ctx.beginPath();
    ctx.ellipse(0, 7.5, 11, 3.4, 0, 0, 6.283);
    ctx.fill();
    for (let i = 0; i < 3; i++) {
      const a = t * 1.1 + (i * 6.283) / 3;
      circle(ctx, Math.cos(a) * 14, 12 + Math.sin(a) * 3.4, 1.8, hexA(p.accent, 0.8));
    }
    ctx.restore();
  }
}

/* ---------- 塔身：方块 / 圆柱 / 方尖碑 / 圆盘托座 / 晶簇 ---------- */
function drawTowerBody(ctx, kind, p, t) {
  if (kind === 0) {
    rect(ctx, -11, -10, 22, 18, p.panel);
    rect(ctx, -11, -10, 22, 4, p.light);
    rect(ctx, -11, 3, 22, 5, p.dark);
    ctx.strokeStyle = hexA(p.accent, 0.55);
    ctx.lineWidth = 1.2;
    ctx.strokeRect(-7, -5, 14, 6);
    circle(ctx, 0, -2, 2.2, hexA(p.glow, 0.9));
    return -10;
  }
  if (kind === 1) {
    rrect(ctx, -9, -15, 18, 24, 7);
    ctx.fillStyle = p.panel;
    ctx.fill();
    ctx.strokeStyle = p.metal;
    ctx.lineWidth = 1.3;
    ctx.stroke();
    rect(ctx, -9, -11, 18, 3, p.light);
    rect(ctx, -9, -1, 18, 2.4, p.dark);
    for (let i = 0; i < 3; i++) circle(ctx, 0, -8 + i * 4, 1.1, hexA(p.accent, 0.8));
    return -15;
  }
  if (kind === 2) {
    poly(ctx, [[0, -19], [-8, 6], [8, 6]], p.panel);
    poly(ctx, [[0, -19], [-3, 6], [3, 6]], p.light);
    ctx.strokeStyle = hexA(p.accent, 0.75);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, -16); ctx.lineTo(0, 3);
    ctx.stroke();
    return -18;
  }
  if (kind === 3) {
    rect(ctx, -4, -9, 8, 16, p.dark);
    ctx.strokeStyle = p.metal;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-9, -6);
    ctx.quadraticCurveTo(-11, -13, -5, -14);
    ctx.moveTo(9, -6);
    ctx.quadraticCurveTo(11, -13, 5, -14);
    ctx.stroke();
    ctx.fillStyle = p.panel;
    ctx.beginPath();
    ctx.ellipse(0, -13, 11, 3.6, 0, 0, 6.283);
    ctx.fill();
    circle(ctx, 0, -12, 2, hexA(p.glow, 0.85));
    return -14;
  }
  const pulse = 0.5 + 0.5 * Math.sin(t * 2.4);
  poly(ctx, [[-2, 5], [-9, -6], [-4, -15], [1, -4]], p.panel);
  poly(ctx, [[2, 5], [8, -8], [4, -15], [-1, -5]], p.light);
  circle(ctx, 0, -8, 5, hexA(p.accent, 0.25 + pulse * 0.2));
  circle(ctx, 0, -8, 2.4, hexA(p.glow, 0.9));
  return -15;
}

/* ---------- 武器：弩炮 ---------- */
function drawBoltWeapon(ctx, variant, def, p, t) {
  const sc = def.shape === 'sniper' ? 1.45 : def.shape === 'bolt' ? 1.12 : 1;
  if (variant === 0) {
    rect(ctx, -3, -17 * sc, 6, 18 * sc, p.metal);
    rect(ctx, -4.5, -9 * sc, 9, 3, p.dark);
    rect(ctx, -4.5, -2, 9, 3, p.dark);
    poly(ctx, [[0, -24 * sc], [-5, -16 * sc], [5, -16 * sc]], hexA(p.accent, 0.95));
    rect(ctx, -1, -23 * sc, 2, 7 * sc, p.light);
  } else if (variant === 1) {
    ctx.strokeStyle = p.metal;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-13, 2);
    ctx.quadraticCurveTo(0, -9, 13, 2);
    ctx.stroke();
    ctx.strokeStyle = hexA(p.light, 0.9);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-13, 2); ctx.lineTo(0, -13); ctx.lineTo(13, 2);
    ctx.stroke();
    rect(ctx, -1.4, -14, 2.8, 15, p.light);
    poly(ctx, [[0, -21], [-4, -13], [4, -13]], hexA(p.accent, 0.95));
  } else {
    for (const sx of [-1, 1]) {
      rect(ctx, sx * 4 - 1.8, -15 * sc, 3.6, 16 * sc, p.metal);
      rect(ctx, sx * 4 - 2.4, -15 * sc, 4.8, 2.6, p.dark);
      circle(ctx, sx * 4, -15.5 * sc, 1.8, hexA(p.accent, 0.9));
    }
    ctx.strokeStyle = p.dark;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-7, -4); ctx.lineTo(7, -4);
    ctx.stroke();
  }
}

/* ---------- 武器：旋刃 ---------- */
function drawBladeWeapon(ctx, variant, p, t) {
  if (variant === 2) {
    ctx.save();
    ctx.rotate(t * 4.2);
    circle(ctx, 0, 0, 10, p.dark);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * 6.283;
      poly(ctx, [
        [Math.cos(a) * 10, Math.sin(a) * 10],
        [Math.cos(a + 0.16) * 15, Math.sin(a + 0.16) * 15],
        [Math.cos(a + 0.32) * 10, Math.sin(a + 0.32) * 10]
      ], p.metal);
    }
    circle(ctx, 0, 0, 4, p.panel);
    circle(ctx, 0, 0, 1.8, hexA(p.accent, 0.95));
    ctx.restore();
    return;
  }
  const n = variant === 0 ? 3 : 4;
  const len = variant === 0 ? 17 : 15;
  ctx.save();
  ctx.rotate(t * (variant === 0 ? 3.4 : -2.6) + 0.6);
  for (let i = 0; i < n; i++) {
    ctx.save();
    ctx.rotate((i / n) * 6.283);
    poly(ctx, [[0, -3], [len * 0.42, -len], [-2.5, -4]], p.light);
    poly(ctx, [[0, -2], [-len * 0.34, -len * 0.92], [-1, -3]], p.metal);
    ctx.restore();
  }
  ctx.restore();
  circle(ctx, 0, 0, 5, p.dark);
  circle(ctx, 0, 0, 2.2, hexA(p.accent, 0.95));
}

/* ---------- 武器：炮管 ---------- */
function drawBarrelWeapon(ctx, variant, p, t) {
  const kick = Math.sin(t * 1.3) * 0.03;
  if (variant === 0) {
    ctx.save();
    ctx.rotate(-0.5 + kick);
    rect(ctx, 0, -4.5, 23, 9, p.dark);
    rect(ctx, 0, -3, 20, 4, p.metal);
    rect(ctx, 20, -5, 5, 10, p.dark);
    circle(ctx, 22, 0, 2.6, hexA(p.accent, 0.6));
    ctx.restore();
    circle(ctx, 0, 0, 7, p.panel);
    circle(ctx, 0, 0, 3, p.dark);
  } else if (variant === 1) {
    ctx.save();
    ctx.rotate(-0.4 + kick);
    for (const sy of [-5, 4]) {
      rect(ctx, 0, sy - 3, 20, 6, p.dark);
      rect(ctx, 18, sy - 3, 4, 6, p.metal);
      circle(ctx, 21, sy, 2.2, hexA(p.accent, 0.7));
    }
    rect(ctx, 0, -8, 6, 16, p.panel);
    ctx.restore();
    circle(ctx, 0, 0, 6.5, p.dark);
  } else {
    ctx.save();
    ctx.rotate(-0.25);
    for (let i = -1; i <= 1; i++) {
      ctx.save();
      ctx.rotate(i * 0.34);
      rect(ctx, 0, -3, 17 - Math.abs(i) * 3, 6, i === 0 ? p.metal : p.dark);
      rect(ctx, 14 - Math.abs(i) * 3, -3, 3, 6, p.dark);
      circle(ctx, 15 - Math.abs(i) * 3, 0, 1.6, hexA(p.accent, 0.7));
      ctx.restore();
    }
    ctx.restore();
    circle(ctx, 0, 0, 7, p.panel);
    circle(ctx, 0, 0, 2.6, hexA(p.glow, 0.8));
  }
}

/* ---------- 武器：能量束 ---------- */
function drawBeamWeapon(ctx, variant, p, t) {
  const pulse = 0.5 + 0.5 * Math.sin(t * 4);
  if (variant === 0) {
    poly(ctx, [[0, -20], [-8, -6], [0, 2], [8, -6]], p.light);
    poly(ctx, [[0, -20], [-3, -6], [3, -6]], hexA('#ffffff', 0.85));
    poly(ctx, [[0, 2], [-8, -6], [0, -3], [8, -6]], shadeHex(p.accent, 0.9));
    circle(ctx, 0, -6, 2.6, hexA('#ffffff', 0.6 + pulse * 0.4));
    ctx.strokeStyle = hexA(p.accent, 0.5 + pulse * 0.4);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, -20); ctx.lineTo(0, -27);
    ctx.stroke();
  } else if (variant === 1) {
    circle(ctx, 0, -11, 6, p.dark);
    for (let i = 0; i < 3; i++) {
      ctx.strokeStyle = hexA(p.accent, 0.8 - i * 0.2);
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(0, -11 + (i - 1) * 4, 8 - i, 2.6, 0, 0, 6.283);
      ctx.stroke();
    }
    circle(ctx, 0, -13, 3.4 + pulse, hexA(p.accent, 0.85));
    circle(ctx, 0, -13, 1.4, '#ffffff');
  } else {
    ctx.save();
    ctx.translate(0, -11);
    ctx.rotate(t * 1.4);
    ctx.strokeStyle = hexA(p.accent, 0.9);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, 12, 4.6, 0, 0, 6.283);
    ctx.stroke();
    ctx.restore();
    ctx.save();
    ctx.translate(0, -11);
    ctx.rotate(-t * 1.1);
    ctx.strokeStyle = hexA(p.glow, 0.8);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(0, 0, 4.6, 11, 0, 0, 6.283);
    ctx.stroke();
    ctx.restore();
    circle(ctx, 0, -11, 4.5, p.dark);
    circle(ctx, 0, -11, 2.2, hexA('#ffffff', 0.85));
  }
}

/* ---------- 武器：范围/音波 ---------- */
function drawAuraWeapon(ctx, variant, p, t) {
  if (variant === 0) {
    circle(ctx, 0, -8, 11, p.dark);
    circle(ctx, 0, -8, 8, hexA(p.accent, 0.55));
    circle(ctx, -2, -10, 3.2, hexA(p.light, 0.9));
    for (let i = 0; i < 4; i++) {
      const k2 = (t * 0.8 + i * 0.25) % 1;
      circle(ctx, Math.sin(i * 2.4 + t * 2) * 7, -8 - k2 * 12, 1 + k2 * 1.6, hexA(p.light, 1 - k2));
    }
  } else if (variant === 1) {
    ctx.save();
    ctx.rotate(-0.5);
    ctx.fillStyle = p.dark;
    ctx.beginPath();
    ctx.moveTo(-4, -10); ctx.lineTo(8, -16); ctx.lineTo(8, 0); ctx.lineTo(-4, -4);
    ctx.closePath();
    ctx.fill();
    rect(ctx, -10, -8, 7, 8, p.panel);
    ctx.restore();
    ctx.strokeStyle = hexA(p.accent, 0.75);
    ctx.lineWidth = 1.8;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(5, -6, 8 + i * 4, -0.9, 0.6);
      ctx.stroke();
    }
  } else {
    for (const sx of [-1, 1]) {
      rect(ctx, sx * 6 - 2, -18, 4, 18, p.metal);
      circle(ctx, sx * 6, -19, 2.8, hexA(p.accent, 0.9));
    }
    for (let i = 0; i < 2; i++) {
      const k2 = (t * 0.9 + i * 0.5) % 1;
      circle(ctx, 0, -12, 4 + k2 * 14, hexA(p.accent, 0.35 * (1 - k2)));
    }
    circle(ctx, 0, -7, 3.4, hexA(p.glow, 0.85));
  }
}

/* ---------- 武器：圣光 ---------- */
function drawHolyWeapon(ctx, variant, p, t) {
  const pulse = 0.5 + 0.5 * Math.sin(t * 2);
  if (variant === 0) {
    poly(ctx, [[0, -23], [-7, -6], [-5, 3], [5, 3], [7, -6]], p.light);
    poly(ctx, [[0, -23], [-2, -6], [0, 3], [2, -6]], '#fff8dc');
    circle(ctx, 0, -11, 4.5, hexA(p.accent, 0.5 + pulse * 0.3));
    ctx.strokeStyle = hexA(p.accent, 0.8);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, -22, 8, 2.6, 0, 0, 6.283);
    ctx.stroke();
  } else if (variant === 1) {
    const flap = Math.sin(t * 2.2) * 2.6;
    poly(ctx, [[-4, -5], [-18, -13 + flap], [-12, 2], [-4, 3]], hexA(p.light, 0.9));
    poly(ctx, [[4, -5], [18, -13 + flap], [12, 2], [4, 3]], hexA(p.light, 0.9));
    circle(ctx, 0, -9, 7, p.panel);
    circle(ctx, 0, -9, 4.5, hexA(p.accent, 0.8));
    circle(ctx, 0, -9, 2, '#ffffff');
  } else {
    ctx.fillStyle = p.light;
    ctx.fillRect(-2.4, -22, 4.8, 24);
    ctx.fillRect(-9, -13, 18, 4.8);
    circle(ctx, 0, -11, 5, hexA(p.accent, 0.35 + pulse * 0.2));
    ctx.strokeStyle = hexA(p.accent, 0.7);
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 4; i++) {
      const a = i * 1.57 + t * 0.5;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 10, -11 + Math.sin(a) * 10);
      ctx.lineTo(Math.cos(a) * 15, -11 + Math.sin(a) * 15);
      ctx.stroke();
    }
  }
}

/* ---------- 挂件：旗 / 天线 / 侧刃 / 卫星 / 护盾 / 火星 ---------- */
function drawTowerExtra(ctx, kind, p, t) {
  if (kind === 0) {
    rect(ctx, -13, -10, 2, 18, p.metal);
    const w = Math.sin(t * 3) * 1.6;
    poly(ctx, [[-11, -10], [-1, -8 + w], [-11, -3]], hexA(p.accent, 0.9));
  } else if (kind === 1) {
    ctx.strokeStyle = p.metal;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(12, 4); ctx.lineTo(12, -16);
    ctx.stroke();
    const bl = 0.4 + 0.6 * Math.abs(Math.sin(t * 3));
    circle(ctx, 12, -17, 2.2, hexA(p.glow, 0.5 + bl * 0.5));
  } else if (kind === 2) {
    for (const sx of [-1, 1]) {
      poly(ctx, [[sx * 10, -2], [sx * 21, -12], [sx * 18, 4]], hexA(p.accent, 0.55));
      poly(ctx, [[sx * 10, 6], [sx * 18, 10], [sx * 10, 12]], hexA(p.metal, 0.7));
    }
  } else if (kind === 3) {
    for (let i = 0; i < 2; i++) {
      const a = t * 1.6 + i * Math.PI;
      circle(ctx, Math.cos(a) * 17, Math.sin(a) * 7 - 10, 2.4, hexA(p.glow, 0.9));
    }
    ctx.strokeStyle = hexA(p.accent, 0.3);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(0, -10, 17, 7, 0, 0, 6.283);
    ctx.stroke();
  } else if (kind === 4) {
    for (const sx of [-1, 1]) {
      poly(ctx, [[sx * 12, -6], [sx * 18, -8], [sx * 19, 2], [sx * 14, 7], [sx * 11, 0]], hexA(p.metal, 0.85));
      circle(ctx, sx * 15, -1, 1.4, hexA(p.accent, 0.9));
    }
  } else {
    for (let i = 0; i < 3; i++) {
      const k2 = (t * 0.5 + i * 0.33) % 1;
      circle(ctx, Math.sin(i * 2 + t * 2) * 12, 6 - k2 * 26, 1.4, hexA(p.accent, 0.85 * (1 - k2)));
    }
  }
}

/* ---------- 组合绘制 ---------- */
function drawTowerComposite(ctx, def, s, t) {
  const lk = towerLook(def);
  const p = lk.pal;
  drawTowerBase(ctx, lk.base, p, t);
  const top = drawTowerBody(ctx, lk.body, p, t);
  ctx.save();
  ctx.translate(0, top);
  if (lk.style === 'bolt') drawBoltWeapon(ctx, lk.weapon, def, p, t);
  else if (lk.style === 'blade') drawBladeWeapon(ctx, lk.weapon, p, t);
  else if (lk.style === 'barrel') drawBarrelWeapon(ctx, lk.weapon, p, t);
  else if (lk.style === 'beam') drawBeamWeapon(ctx, lk.weapon, p, t);
  else if (lk.style === 'aura') drawAuraWeapon(ctx, lk.weapon, p, t);
  else drawHolyWeapon(ctx, lk.weapon, p, t);
  ctx.restore();
  drawTowerExtra(ctx, lk.extra, p, t);
}

function drawTowerArt(ctx, def, s, t, opt) {
  opt = opt || {};
  const seed = seedOf(def.id);
  const lk = towerLook(def);
  const breathe = 1 + Math.sin(t * 2.1 + seed) * 0.035;

  // 地面投影
  ctx.fillStyle = 'rgba(0,0,0,0.30)';
  ctx.beginPath();
  ctx.ellipse(0, s * 0.40, s * 0.34, s * 0.12, 0, 0, Math.PI * 2);
  ctx.fill();

  if (opt.aura !== false) drawAura(ctx, def.rarity, s, t);

  ctx.save();
  ctx.scale(breathe * lk.size, breathe * lk.size);
  drawTowerComposite(ctx, def, s, t);

  // 元素宝石
  if (def.tint) {
    const p = 0.5 + 0.5 * Math.sin(t * 3 + seed);
    poly(ctx, [[0, -s * 0.52], [s * 0.075, -s * 0.44], [0, -s * 0.34], [-s * 0.075, -s * 0.44]], hexA(def.tint, 0.92));
    circle(ctx, 0, -s * 0.44, s * 0.048, hexA('#ffffff', 0.55 + p * 0.35));
  }
  ctx.restore();
}

/* =========================================================
   路径装置
   ========================================================= */
function drawDeviceArt(ctx, def, s, t, opt) {
  opt = opt || {};
  const seed = seedOf(def.id);
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.beginPath();
  ctx.ellipse(0, s * 0.38, s * 0.36, s * 0.13, 0, 0, Math.PI * 2);
  ctx.fill();

  if (opt.aura !== false) drawAura(ctx, def.rarity, s, t);

  ctx.save();
  ctx.scale(1 + Math.sin(t * 1.8 + seed) * 0.02, 1 + Math.sin(t * 1.8 + seed) * 0.02);

  switch (def.shape) {
    case 'barricade': {
      rect(ctx, -20, 12, 40, 5, '#4a3524');
      for (let i = 0; i < 3; i++) {
        const x = -14 + i * 14;
        ctx.save();
        ctx.translate(x, 0);
        ctx.rotate(i === 1 ? 0 : 0.55);
        rect(ctx, -3, -20, 6, 34, '#8a5f38');
        rect(ctx, -3, -20, 6, 5, '#b58551');
        ctx.restore();
      }
      rect(ctx, -19, -12, 38, 4, '#6b4a2e');
      rect(ctx, -19, 2, 38, 4, '#6b4a2e');
      break;
    }
    case 'ironwall': {
      rect(ctx, -20, -14, 40, 30, '#5a636f');
      rect(ctx, -20, -14, 40, 5, '#7c8794');
      for (let i = 0; i < 2; i++) {
        for (let j = 0; j < 3; j++) {
          rect(ctx, -16 + j * 13, -6 + i * 12, 9, 8, '#414a56');
          circle(ctx, -15 + j * 13, -5 + i * 12, 1.3, '#aab6c4');
        }
      }
      rect(ctx, -2, -14, 4, 30, '#39414c');
      break;
    }
    case 'thorn': {
      circle(ctx, 0, 4, 15, '#2f4a2a');
      circle(ctx, -10, 0, 9, '#3a5c33');
      circle(ctx, 10, -2, 10, '#365430');
      for (let i = 0; i < 9; i++) {
        const a = -Math.PI * 0.95 + i * 0.24;
        const rr = 15;
        poly(ctx, [
          [Math.cos(a) * rr, Math.sin(a) * rr + 2],
          [Math.cos(a + 0.12) * (rr + 13), Math.sin(a + 0.12) * (rr + 13) + 2],
          [Math.cos(a + 0.24) * rr, Math.sin(a + 0.24) * rr + 2]
        ], i % 2 ? '#c9dcc0' : '#9fbb96');
      }
      // 荆棘尖光
      circle(ctx, 0, 2, 4 + Math.sin(t * 3) * 1, hexA('#e8ffd8', 0.7));
      break;
    }
    case 'aegis': {
      rect(ctx, -20, 12, 40, 5, '#3d3a2a');
      // 盾面
      poly(ctx, [[0, -20], [17, -13], [17, 6], [0, 17], [-17, 6], [-17, -13]], '#cdbf8f');
      poly(ctx, [[0, -15], [13, -10], [13, 4], [0, 13], [-13, 4], [-13, -10]], '#7c8fa3');
      poly(ctx, [[0, -12], [9, -8], [9, 2], [0, 9], [-9, 2], [-9, -8]], '#5c7b96');
      // 符文
      ctx.save();
      ctx.translate(0, -1);
      ctx.rotate(t * 0.5);
      ctx.strokeStyle = hexA('#a8f0ff', 0.9);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-5, 3); ctx.lineTo(0, -6); ctx.lineTo(5, 3); ctx.lineTo(-5, 3);
      ctx.stroke();
      ctx.restore();
      const p = 0.5 + 0.5 * Math.sin(t * 2.4);
      circle(ctx, 0, -1, 4.5, hexA('#bff4ff', 0.5 + p * 0.4));
      break;
    }
    case 'totem': {
      rect(ctx, -18, 12, 36, 6, '#241b33');
      rect(ctx, -11, -10, 22, 24, '#3b2a52');
      rect(ctx, -11, -18, 22, 9, '#4b3568');
      rect(ctx, -11, -18, 22, 3, '#6a4c92');
      // 眼睛
      const blink = Math.sin(t * 1.6) > -0.85 ? 1 : 0.15;
      circle(ctx, -5, -13, 3 * blink, '#ff5da2');
      circle(ctx, 5, -13, 3 * blink, '#ff5da2');
      circle(ctx, -5, -13, 1.2, '#ffe0f0');
      circle(ctx, 5, -13, 1.2, '#ffe0f0');
      // 暗雾
      for (let i = 0; i < 5; i++) {
        const a = t * 0.9 + (i * Math.PI * 2) / 5;
        const rr = 17 + Math.sin(t * 2 + i) * 3;
        circle(ctx, Math.cos(a) * rr, Math.sin(a) * rr, 2.2, hexA('#c07bff', 0.55));
      }
      // 触须
      ctx.strokeStyle = '#5b3d80';
      ctx.lineWidth = 2;
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.moveTo(i * 5, 12);
        ctx.quadraticCurveTo(i * 7 + Math.sin(t * 2 + i) * 4, 18, i * 6, 22);
        ctx.stroke();
      }
      break;
    }
    case 'flametrap': {
      rect(ctx, -18, 6, 36, 12, '#3a2a1e');
      rect(ctx, -15, 8, 30, 4, '#573c22');
      for (let i = -2; i <= 2; i++) rect(ctx, i * 6 - 1, 2, 2, 8, '#7a4a22');
      const fl = 1 + Math.sin(t * 5) * 0.18;
      for (let i = -1; i <= 1; i++) {
        poly(ctx, [[i * 9, 6], [i * 9 - 5, -2 * fl], [i * 9, -9 * fl], [i * 9 + 5, -2 * fl]], hexA('#ff7a3d', 0.9));
        poly(ctx, [[i * 9, 6], [i * 9 - 2.5, 0], [i * 9, -5 * fl], [i * 9 + 2.5, 0]], hexA('#ffd27a', 0.9));
      }
      break;
    }
    case 'teslatrap': {
      rect(ctx, -17, 8, 34, 10, '#242a3b');
      rect(ctx, -13, 4, 26, 5, '#39435c');
      for (let i = -1; i <= 1; i++) {
        rect(ctx, i * 9 - 2, -10, 4, 15, '#6b7b9c');
        circle(ctx, i * 9, -12, 3.2, hexA('#8fd6ff', 0.9));
        circle(ctx, i * 9, -12, 1.4, '#ffffff');
      }
      ctx.strokeStyle = hexA('#9fe6ff', 0.6 + 0.3 * Math.sin(t * 8));
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-9, -12);
      ctx.lineTo(-3, -18);
      ctx.lineTo(2, -10);
      ctx.lineTo(9, -16);
      ctx.stroke();
      break;
    }
    case 'flashtrap': {
      rect(ctx, -16, 8, 32, 10, '#2c2b38');
      rect(ctx, -10, -2, 20, 12, '#3f3d52');
      ctx.save();
      ctx.rotate(t * 0.5);
      poly(ctx, [[0, -20], [6, -8], [0, 2], [-6, -8]], hexA('#fff6c9', 0.95));
      ctx.restore();
      const pulse = 0.35 + 0.65 * Math.abs(Math.sin(t * 2.2));
      circle(ctx, 0, -9, 13 * pulse, hexA('#ffe066', 0.22));
      circle(ctx, 0, -9, 4.5, hexA('#ffffff', 0.9));
      break;
    }
    case 'bleedtrap': {
      rect(ctx, -18, 6, 36, 12, '#2e2320');
      rect(ctx, -15, 8, 30, 4, '#4a3128');
      for (let i = -2; i <= 2; i++) {
        poly(ctx, [[i * 6 - 3, 6], [i * 6, -10 - Math.abs(i) * 1.5], [i * 6 + 3, 6]], '#b8b0a6');
        poly(ctx, [[i * 6 - 1, 6], [i * 6, -6 - Math.abs(i)], [i * 6 + 1, 6]], '#e8e2d8');
      }
      for (let i = 0; i < 3; i++) {
        const p = (t * 0.6 + i * 0.33) % 1;
        circle(ctx, (i - 1) * 8, -8 - p * 8, 1.6, hexA('#ff4d6d', 1 - p));
      }
      break;
    }
    default:
      circle(ctx, 0, 0, 13, '#888');
  }
  if (def.tint) {
    const p = 0.5 + 0.5 * Math.sin(t * 2.6 + seed);
    poly(ctx, [[0, -s * 0.5], [s * 0.07, -s * 0.42], [0, -s * 0.32], [-s * 0.07, -s * 0.42]], hexA(def.tint, 0.9));
    circle(ctx, 0, -s * 0.42, s * 0.045, hexA('#ffffff', 0.5 + p * 0.35));
  }
  variantDeco(ctx, def.id, s, t, 'device');
  ctx.restore();
}

/* =========================================================
   敌人外观差异：背饰 / 体型 / 胸甲纹样按编号分配
   ========================================================= */
let ENEMY_LOOK_INDEX = null;

function enemyLook(def) {
  if (!ENEMY_LOOK_INDEX) {
    ENEMY_LOOK_INDEX = new Map();
    ENEMIES.concat(ELITES, BOSSES).forEach((d, i) => ENEMY_LOOK_INDEX.set(d.id, i));
  }
  const idx = ENEMY_LOOK_INDEX.has(def.id) ? ENEMY_LOOK_INDEX.get(def.id) : seedOf(def.id) % 97;
  const el = ELEMENTS[def.element] || ELEMENTS.none;
  let back = idx % 6;
  if (def.shape === 'ram' && back === 1) back = 4; // 攻城车不披斗篷
  return {
    idx,
    back,
    front: Math.floor(idx / 6) % 5,
    scale: 0.88 + (idx % 5) * 0.038 + (def.boss ? 0.16 : def.elite ? 0.08 : 0),
    accent: mixHex(VAR_ACCENTS[(idx * 7 + 2) % VAR_ACCENTS.length], el.color, 0.3),
    glow: el.color
  };
}

/* 背后的差异化部件，在身体之前绘制 */
function drawEnemyBack(ctx, lk, t) {
  const ac = lk.accent;
  if (lk.back === 0) {
    for (let i = 0; i < 4; i++) {
      const x = -9 + i * 6;
      const h = 7 + (i % 2) * 4;
      poly(ctx, [[x - 3, -4], [x, -4 - h], [x + 3, -4]], hexA(ac, 0.85));
    }
  } else if (lk.back === 1) {
    poly(ctx, [[-8, -8], [-17, 17], [17, 17], [8, -8]], shadeHex(ac, 0.45));
    ctx.strokeStyle = hexA(ac, 0.6);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-8, -8); ctx.lineTo(-17, 17);
    ctx.moveTo(8, -8); ctx.lineTo(17, 17);
    ctx.stroke();
  } else if (lk.back === 2) {
    for (const sx of [-1, 1]) {
      ctx.strokeStyle = shadeHex(ac, 0.7);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(sx * 8, -4);
      ctx.quadraticCurveTo(sx * 16, 0, sx * 14, 8);
      ctx.stroke();
      circle(ctx, sx * 14, 9, 2.6, shadeHex(ac, 0.8));
    }
  } else if (lk.back === 3) {
    const sway = Math.sin(t * 5) * 3;
    ctx.strokeStyle = shadeHex(ac, 0.6);
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-4, 8);
    ctx.quadraticCurveTo(-16, 10 + sway, -20, -2);
    ctx.stroke();
    poly(ctx, [[-20, -2], [-24, -5], [-18, -7]], hexA(ac, 0.9));
  } else if (lk.back === 4) {
    for (const sx of [-1, 1]) {
      rrect(ctx, sx * 16 - 5, -10, 10, 9, 2);
      ctx.fillStyle = shadeHex(ac, 0.55);
      ctx.fill();
      ctx.strokeStyle = hexA(ac, 0.7);
      ctx.lineWidth = 1;
      ctx.stroke();
      circle(ctx, sx * 16, -6, 1.2, hexA('#ffffff', 0.7));
    }
  } else {
    ctx.save();
    ctx.translate(0, -2);
    ctx.rotate(t * 0.9);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * 6.283;
      poly(ctx, [
        [Math.cos(a) * 17, Math.sin(a) * 15],
        [Math.cos(a + 0.16) * 20, Math.sin(a + 0.16) * 18],
        [Math.cos(a + 0.32) * 17, Math.sin(a + 0.32) * 15]
      ], hexA(lk.glow, 0.75));
    }
    ctx.restore();
  }
}

/* 正面的胸甲、符文、核心等，在身体之后绘制 */
function drawEnemyFront(ctx, lk, t) {
  const pulse = 0.5 + 0.5 * Math.sin(t * 3 + lk.idx);
  if (lk.front === 0) {
    poly(ctx, [[0, -6], [6, -3], [5, 4], [0, 8], [-5, 4], [-6, -3]], hexA(lk.accent, 0.8));
    ctx.strokeStyle = hexA('#0b0f14', 0.5);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, -5); ctx.lineTo(0, 7);
    ctx.stroke();
  } else if (lk.front === 1) {
    circle(ctx, 0, -1, 5.5, hexA(lk.glow, 0.18 + pulse * 0.12));
    ctx.strokeStyle = hexA(lk.glow, 0.85);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(0, -1, 4.4, 0, 6.283);
    ctx.moveTo(-4.4, -1); ctx.lineTo(4.4, -1);
    ctx.moveTo(0, -5.4); ctx.lineTo(0, 3.4);
    ctx.stroke();
  } else if (lk.front === 2) {
    for (const sx of [-1, 1]) {
      poly(ctx, [[sx * 8, -4], [sx * (15 + pulse * 2), -1], [sx * 8, 3]], hexA(lk.accent, 0.85));
    }
  } else if (lk.front === 3) {
    circle(ctx, 0, -1, 4.6, hexA(lk.glow, 0.25 + pulse * 0.3));
    circle(ctx, 0, -1, 2.2, hexA('#ffffff', 0.85));
  } else {
    ctx.strokeStyle = hexA(lk.accent, 0.8);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-5, -3); ctx.lineTo(5, 1);
    ctx.moveTo(-5, 3); ctx.lineTo(5, -1);
    ctx.stroke();
  }
}

/* =========================================================
   敌人
   ========================================================= */
/* 精英专属：荧光五角星印记，每个精英颜色不同 */
function drawEliteSigil(ctx, def, s, t) {
  const col = def.eliteColor || def.color || '#ffd166';
  const r = s * 0.68;
  const seed = (def.id || '').length * 1.7;
  ctx.save();
  ctx.translate(0, s * 0.15);
  ctx.rotate(t * 0.45 + seed);
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = hexA(col, 0.18);
  ctx.lineWidth = 4.5;
  starPath(ctx, r);
  ctx.stroke();
  ctx.strokeStyle = hexA(col, 0.75);
  ctx.lineWidth = 1.4;
  starPath(ctx, r);
  ctx.stroke();
  ctx.strokeStyle = hexA(col, 0.35);
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(0, 0, r * 0.42, 0, 6.283); ctx.stroke();
  if (def.decor === 'orbit' || def.decor === 'rune') {
    for (let i = 0; i < 4; i++) {
      const a = t * 1.2 + i * 1.571;
      ctx.fillStyle = hexA(col, 0.8);
      ctx.beginPath();
      ctx.arc(Math.cos(a) * r * 1.12, Math.sin(a) * r * 1.12, 1.8, 0, 6.283);
      ctx.fill();
    }
  }
  if (def.decor === 'orbit') {
    ctx.strokeStyle = hexA(col, 0.32);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.25, r * 0.5, t * 0.8, 0, 6.283);
    ctx.stroke();
  }
  ctx.restore();
}

function starPath(ctx, r) {
  for (let i = 0; i < 5; i++) {
    const a1 = -1.571 + i * 2.513;
    const x1 = Math.cos(a1) * r, y1 = Math.sin(a1) * r;
    const a2 = a1 + 1.2566;
    const x2 = Math.cos(a2) * r * 0.42, y2 = Math.sin(a2) * r * 0.42;
    if (i === 0) ctx.moveTo(x1, y1); else ctx.lineTo(x1, y1);
    ctx.lineTo(x2, y2);
  }
  ctx.closePath();
}

function drawEnemyArt(ctx, def, s, t, opt) {
  opt = opt || {};
  const seed = seedOf(def.id);
  const lk = enemyLook(def);
  const walk = Math.sin(t * 7 + seed) * 0.10;
  const bob = Math.abs(Math.sin(t * 7 + seed)) * 2.2;

  if (def.elite) drawEliteSigil(ctx, def, s, t);

  ctx.fillStyle = 'rgba(0,0,0,0.30)';
  ctx.beginPath();
  ctx.ellipse(0, s * 0.40, s * 0.26, s * 0.09, 0, 0, Math.PI * 2);
  ctx.fill();

  if (def.tint && !def.elite) {
    ctx.strokeStyle = hexA(def.tint, 0.45);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(0, s * 0.34, s * 0.2, s * 0.07, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.save();
  ctx.translate(0, -bob * 0.5);
  const evs = lk.scale;
  ctx.scale((1 + walk * 0.2) * evs, (1 - walk * 0.2) * evs);
  const c = def.color || '#888';
  drawEnemyBack(ctx, lk, t);

  switch (def.shape) {
    case 'goblin': {
      // 耳朵
      poly(ctx, [[-7, -12], [-17, -16], [-9, -5]], '#6aa843');
      poly(ctx, [[7, -12], [17, -16], [9, -5]], '#6aa843');
      // 身体
      circle(ctx, 0, 0, 11, c);
      circle(ctx, 0, 3, 8, '#6aa843');
      // 眼睛
      circle(ctx, -4, -3, 3, '#fff');
      circle(ctx, 4, -3, 3, '#fff');
      circle(ctx, -3.6, -3, 1.4, '#1a1a1a');
      circle(ctx, 4.4, -3, 1.4, '#1a1a1a');
      // 嘴
      rect(ctx, -4, 3, 8, 2, '#2c3b21');
      // 棍棒
      rect(ctx, 9, -8, 3, 16, '#8a5f38');
      circle(ctx, 10.5, -10, 4, '#a97a4a');
      break;
    }
    case 'bat': {
      const flap = Math.sin(t * 12) * 0.6;
      ctx.save();
      ctx.scale(1, 1);
      poly(ctx, [[-4, -2], [-22, -10 + flap * 10], [-14, 4], [-4, 5]], '#6a4aa8');
      poly(ctx, [[4, -2], [22, -10 + flap * 10], [14, 4], [4, 5]], '#6a4aa8');
      ctx.restore();
      circle(ctx, 0, 0, 8, '#4b3478');
      poly(ctx, [[-6, -6], [-3, -14], [0, -6]], '#4b3478');
      poly(ctx, [[6, -6], [3, -14], [0, -6]], '#4b3478');
      circle(ctx, -3, -1, 2, '#ff5da2');
      circle(ctx, 3, -1, 2, '#ff5da2');
      break;
    }
    case 'skeleton': {
      // 腿
      rect(ctx, -5, 6, 3, 10, '#cfd8e3');
      rect(ctx, 2, 6, 3, 10, '#cfd8e3');
      // 躯干
      rect(ctx, -6, -6, 12, 13, '#dfe6ef');
      for (let i = 0; i < 3; i++) rect(ctx, -6, -3 + i * 4, 12, 1.6, '#9aa7b8');
      // 头骨
      circle(ctx, 0, -14, 8, '#eef3f9');
      rect(ctx, -5, -10, 10, 5, '#eef3f9');
      circle(ctx, -3, -15, 2.2, '#2a3240');
      circle(ctx, 3, -15, 2.2, '#2a3240');
      rect(ctx, -1, -11, 2, 3, '#8e9bab');
      // 剑
      rect(ctx, 8, -12, 2.4, 20, '#b9c6d8');
      rect(ctx, 5, -8, 8, 2.2, '#8a6a3a');
      break;
    }
    case 'orc': {
      // 身体
      rrect(ctx, -12, -10, 24, 22, 5, c);
      rrect(ctx, -9, -8, 18, 16, 4, '#4d7f3c');
      // 头
      circle(ctx, 0, -14, 9, '#679c4d');
      // 獠牙
      poly(ctx, [[-4, -8], [-6, -3], [-1, -7]], '#f2e6c8');
      poly(ctx, [[4, -8], [6, -3], [1, -7]], '#f2e6c8');
      circle(ctx, -3.5, -16, 2, '#1f2a17');
      circle(ctx, 3.5, -16, 2, '#1f2a17');
      // 肩甲
      rect(ctx, -14, -9, 6, 5, '#7a5a3a');
      rect(ctx, 8, -9, 6, 5, '#7a5a3a');
      // 斧
      rect(ctx, 12, -14, 3, 22, '#7a5a3a');
      poly(ctx, [[13, -16], [22, -12], [13, -8]], '#c8d2de');
      break;
    }
    case 'golem': {
      rrect(ctx, -13, -12, 26, 25, 4, '#6f747d');
      rrect(ctx, -10, -9, 20, 18, 3, '#878d97');
      // 岩块
      rect(ctx, -12, -11, 8, 7, '#5d626b');
      rect(ctx, 4, -4, 9, 8, '#5d626b');
      rect(ctx, -8, 3, 7, 7, '#5d626b');
      // 发光裂纹
      const gl = 0.5 + 0.5 * Math.sin(t * 2.4);
      ctx.strokeStyle = hexA('#ffb347', 0.5 + gl * 0.4);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-4, -8); ctx.lineTo(0, -2); ctx.lineTo(-3, 4); ctx.lineTo(2, 9);
      ctx.stroke();
      // 眼睛
      circle(ctx, -5, -16, 2.4, '#ffb347');
      circle(ctx, 5, -16, 2.4, '#ffb347');
      // 手臂
      rect(ctx, -19, -6, 6, 15, '#6f747d');
      rect(ctx, 13, -6, 6, 15, '#6f747d');
      break;
    }
    case 'mage': {
      // 袍子
      poly(ctx, [[0, -16], [-12, 12], [12, 12]], '#5c3a8f');
      poly(ctx, [[0, -10], [-7, 12], [7, 12]], '#7b52b8');
      // 兜帽与脸
      circle(ctx, 0, -15, 8, '#3e2760');
      circle(ctx, 0, -14, 5.5, '#241733');
      circle(ctx, -2, -14, 1.6, '#c07bff');
      circle(ctx, 2, -14, 1.6, '#c07bff');
      // 法杖
      rect(ctx, 12, -22, 2.6, 32, '#8a6a3a');
      const p = 0.5 + 0.5 * Math.sin(t * 3);
      circle(ctx, 13.4, -24, 4 + p, hexA('#c46bff', 0.75));
      circle(ctx, 13.4, -24, 2, '#f0d8ff');
      break;
    }
    case 'ram': {
      // 车体
      rrect(ctx, -16, -8, 32, 16, 3, '#8a5f38');
      rect(ctx, -16, -8, 32, 3, '#a97a4a');
      // 顶棚
      poly(ctx, [[-12, -8], [0, -18], [12, -8]], '#6b4a2e');
      // 撞角
      rect(ctx, 14, -4, 10, 8, '#5d5d5d');
      poly(ctx, [[24, -6], [32, 0], [24, 6]], '#9aa4b2');
      // 轮子
      circle(ctx, -9, 9, 5.5, '#4a3524');
      circle(ctx, 9, 9, 5.5, '#4a3524');
      circle(ctx, -9, 9, 1.8, '#8a6a3a');
      circle(ctx, 9, 9, 1.8, '#8a6a3a');
      // 撞击火花
      if (opt.hit) circle(ctx, 30, 0, 4, '#ffd27a');
      break;
    }
    case 'banshee': {
      const sway = Math.sin(t * 3) * 3;
      // 幽灵尾
      ctx.fillStyle = hexA('#7fe8e0', 0.75);
      ctx.beginPath();
      ctx.moveTo(-9, 2);
      ctx.quadraticCurveTo(-14 + sway, 10, -6, 14);
      ctx.quadraticCurveTo(0, 18, 6, 14);
      ctx.quadraticCurveTo(14 + sway, 10, 9, 2);
      ctx.closePath();
      ctx.fill();
      // 身体
      circle(ctx, 0, -4, 10, hexA('#a8f7f1', 0.9));
      // 头发
      ctx.fillStyle = hexA('#4fd6cf', 0.85);
      ctx.beginPath();
      ctx.arc(0, -8, 11, Math.PI, Math.PI * 2);
      ctx.fill();
      // 眼
      circle(ctx, -4, -4, 2.2, '#0d3b3a');
      circle(ctx, 4, -4, 2.2, '#0d3b3a');
      // 嘴
      ctx.fillStyle = '#0d3b3a';
      ctx.beginPath();
      ctx.ellipse(0, 3, 3, 5 + Math.sin(t * 9) * 1.8, 0, 0, Math.PI * 2);
      ctx.fill();
      // 手
      poly(ctx, [[-10, -6], [-18, -2], [-11, 3]], hexA('#a8f7f1', 0.9));
      poly(ctx, [[10, -6], [18, -2], [11, 3]], hexA('#a8f7f1', 0.9));
      break;
    }
    case 'warlord': {
      // 披风
      poly(ctx, [[-14, -10], [-20, 16], [20, 16], [14, -10]], '#8a2f2f');
      // 身体
      rrect(ctx, -14, -12, 28, 26, 5, '#4a4f57');
      rrect(ctx, -11, -9, 22, 19, 4, '#6a7280');
      // 头与头盔
      circle(ctx, 0, -17, 10, '#679c4d');
      poly(ctx, [[-11, -20], [0, -30], [11, -20], [8, -16], [-8, -16]], '#b8a05a');
      rect(ctx, -8, -19, 16, 3, '#d8c07a');
      // 角
      poly(ctx, [[-10, -24], [-19, -30], [-12, -20]], '#e8e0c0');
      poly(ctx, [[10, -24], [19, -30], [12, -20]], '#e8e0c0');
      // 眼
      circle(ctx, -4, -17, 2.4, '#ff5b5b');
      circle(ctx, 4, -17, 2.4, '#ff5b5b');
      // 巨斧
      rect(ctx, 15, -18, 4, 34, '#7a5a3a');
      poly(ctx, [[16, -24], [30, -16], [16, -8]], '#cfd8e3');
      // 战旗
      rect(ctx, -20, -26, 2, 26, '#5d5d5d');
      poly(ctx, [[-18, -26], [-4, -23 + Math.sin(t * 2) * 2], [-18, -14]], '#c23b3b');
      break;
    }
    case 'saboteur': {
      const pulse = 0.5 + 0.5 * Math.sin(t * 5);
      // 身体
      circle(ctx, 0, 0, 10, '#c2407a');
      // 头
      circle(ctx, 0, -12, 8, '#ff5da2');
      poly(ctx, [[-8, -14], [-15, -20], [-7, -9]], '#ff8ac0');
      poly(ctx, [[8, -14], [15, -20], [7, -9]], '#ff8ac0');
      circle(ctx, -3, -13, 2, '#2b0a19');
      circle(ctx, 3, -13, 2, '#2b0a19');
      // 双刃
      rect(ctx, -20, -4, 8, 3, '#dfe6ef');
      rect(ctx, 12, -4, 8, 3, '#dfe6ef');
      circle(ctx, -13, -4 + pulse * 2, 3, hexA('#ff9ad0', 0.6 + pulse * 0.3));
      circle(ctx, 13, -4 - pulse * 2, 3, hexA('#ff9ad0', 0.6 + pulse * 0.3));
      break;
    }
    case 'tyrant': {
      // 腿
      rect(ctx, -10, 8, 8, 12, '#4a4f57');
      rect(ctx, 2, 8, 8, 12, '#4a4f57');
      // 巨大躯干
      rrect(ctx, -18, -14, 36, 28, 6, '#3e434b');
      rrect(ctx, -14, -11, 28, 22, 5, '#5c636e');
      // 肩甲
      rrect(ctx, -24, -16, 12, 14, 3, '#8a6a3a');
      rrect(ctx, 12, -16, 12, 14, 3, '#8a6a3a');
      for (let i = 0; i < 3; i++) circle(ctx, -21 + i * 3, -10, 1.2, '#e8d8a8');
      // 头
      circle(ctx, 0, -20, 9, '#679c4d');
      // 巨角
      poly(ctx, [[-8, -26], [-24, -34], [-10, -18]], '#e8e0c0');
      poly(ctx, [[8, -26], [24, -34], [10, -18]], '#e8e0c0');
      circle(ctx, -4, -20, 2.6, '#ff3b3b');
      circle(ctx, 4, -20, 2.6, '#ff3b3b');
      // 獠牙
      poly(ctx, [[-5, -14], [-8, -8], [-1, -13]], '#f2e6c8');
      poly(ctx, [[5, -14], [8, -8], [1, -13]], '#f2e6c8');
      // 重锤
      rect(ctx, 20, -30, 4, 46, '#5d5d5d');
      rrect(ctx, 14, -36, 16, 12, 2, '#8a8f98');
      break;
    }
    case 'abyss': {
      const pulse = 0.5 + 0.5 * Math.sin(t * 2.6);
      // 翅膀
      poly(ctx, [[-10, -6], [-34, -22], [-24, 8], [-10, 10]], hexA('#7b2fbf', 0.8));
      poly(ctx, [[10, -6], [34, -22], [24, 8], [10, 10]], hexA('#7b2fbf', 0.8));
      // 身体
      rrect(ctx, -16, -14, 32, 30, 6, '#3a1a52');
      rrect(ctx, -12, -10, 24, 23, 5, '#5d2a80');
      // 胸口核心
      circle(ctx, 0, 2, 7 + pulse * 1.6, hexA('#d24cff', 0.75));
      circle(ctx, 0, 2, 3.4, '#f6d8ff');
      // 头
      circle(ctx, 0, -20, 11, '#4a2266');
      // 王冠
      poly(ctx, [[-10, -26], [-6, -38], [-2, -30], [2, -38], [6, -30], [10, -26], [10, -22], [-10, -22]], '#b14cff');
      // 眼
      circle(ctx, -4, -20, 2.8, '#ff5da2');
      circle(ctx, 4, -20, 2.8, '#ff5da2');
      circle(ctx, -4, -20, 1.2, '#fff');
      circle(ctx, 4, -20, 1.2, '#fff');
      // 触须
      ctx.strokeStyle = '#8a3fbf';
      ctx.lineWidth = 2;
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.moveTo(i * 6, 16);
        ctx.quadraticCurveTo(i * 9 + Math.sin(t * 3 + i) * 6, 24, i * 7, 30);
        ctx.stroke();
      }
      break;
    }
    case 'wolf': {
      // 尾巴
      ctx.strokeStyle = '#6b5646';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-9, 0);
      ctx.quadraticCurveTo(-18, -4 + Math.sin(t * 6) * 3, -15, -12);
      ctx.stroke();
      // 身体
      rrect(ctx, -11, -6, 22, 14, 4, '#8a7360');
      rrect(ctx, -8, -4, 16, 9, 3, '#a58b73');
      // 腿
      rect(ctx, -8, 8, 3.6, 8, '#6b5646');
      rect(ctx, 4, 8, 3.6, 8, '#6b5646');
      // 头
      circle(ctx, 9, -9, 7, '#a58b73');
      poly(ctx, [[5, -13], [2, -20], [8, -13]], '#8a7360');
      poly(ctx, [[12, -13], [16, -20], [14, -12]], '#8a7360');
      circle(ctx, 11, -10, 1.8, '#ffd166');
      poly(ctx, [[15, -7], [20, -5], [15, -3]], '#f2e6c8');
      break;
    }
    case 'spider': {
      // 八条腿
      ctx.strokeStyle = '#3a2740';
      ctx.lineWidth = 2;
      for (let i = 0; i < 4; i++) {
        const a = 0.5 + i * 0.35;
        ctx.beginPath();
        ctx.moveTo(-4, 0);
        ctx.lineTo(-12 - i * 2, -6 + i * 4);
        ctx.lineTo(-16 - i * 2, 2 + i * 4);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(4, 0);
        ctx.lineTo(12 + i * 2, -6 + i * 4);
        ctx.lineTo(16 + i * 2, 2 + i * 4);
        ctx.stroke();
      }
      // 腹部
      circle(ctx, -4, 2, 10, '#4a3055');
      circle(ctx, -4, 2, 5, '#613f70');
      // 头胸
      circle(ctx, 7, -2, 7, '#563765');
      // 眼
      circle(ctx, 9, -4, 1.8, '#ff4d6d');
      circle(ctx, 11, -1, 1.5, '#ff4d6d');
      circle(ctx, 7, -5, 1.3, '#ff8aa0');
      break;
    }
    case 'knight': {
      // 披风
      poly(ctx, [[-8, -8], [-14, 14], [8, 14], [8, -8]], '#6b2f3a');
      // 腿
      rect(ctx, -7, 8, 5, 9, '#5a626e');
      rect(ctx, 2, 8, 5, 9, '#5a626e');
      // 铠甲
      rrect(ctx, -10, -10, 20, 20, 3, '#8a949f');
      rrect(ctx, -7, -7, 14, 14, 2, '#b3bcc7');
      // 头盔
      circle(ctx, 0, -15, 8, '#9aa4af');
      rect(ctx, -7, -17, 14, 4, '#6e7883');
      rect(ctx, -2, -15, 4, 7, '#3a3f47');
      // 盾
      poly(ctx, [[-14, -6], [-19, -2], [-18, 8], [-12, 10], [-10, 2]], '#c9b071');
      ctx.strokeStyle = '#8a7340';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      // 剑
      rect(ctx, 10, -14, 2.6, 22, '#d7e2f0');
      rect(ctx, 7, -6, 9, 2.4, '#8a6a3a');
      break;
    }
    case 'wraith': {
      const sway2 = Math.sin(t * 2.4) * 2.5;
      // 幽灵下半身
      ctx.fillStyle = hexA('#4b3a63', 0.82);
      ctx.beginPath();
      ctx.moveTo(-9, 0);
      ctx.quadraticCurveTo(-13 + sway2, 9, -5, 14);
      ctx.quadraticCurveTo(0, 18, 5, 14);
      ctx.quadraticCurveTo(13 + sway2, 9, 9, 0);
      ctx.closePath();
      ctx.fill();
      // 兜帽
      ctx.fillStyle = '#5b4777';
      ctx.beginPath();
      ctx.arc(0, -6, 10, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(-10, -6, 20, 7);
      // 空洞双眼
      circle(ctx, -4, -5, 2.2, '#c07bff');
      circle(ctx, 4, -5, 2.2, '#c07bff');
      // 镰刀
      rect(ctx, 12, -18, 2.4, 30, '#5a4a3a');
      ctx.strokeStyle = '#b9c6d8';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(16, -18, 8, Math.PI * 0.15, Math.PI * 1.05);
      ctx.stroke();
      break;
    }
    case 'wyvern': {
      const flap = Math.sin(t * 9) * 0.5;
      /* 双翼 */
      poly(ctx, [[-5, -2], [-24, -12 + flap * 14], [-15, 3], [-5, 5]], '#4f7fa8');
      poly(ctx, [[5, -2], [24, -12 + flap * 14], [15, 3], [5, 5]], '#4f7fa8');
      ctx.strokeStyle = 'rgba(200,236,255,0.45)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(-6, -1); ctx.lineTo(-20, -9 + flap * 10);
      ctx.moveTo(6, -1); ctx.lineTo(20, -9 + flap * 10);
      ctx.stroke();
      /* 身体 */
      ctx.fillStyle = '#2f5878';
      ctx.beginPath();
      ctx.ellipse(0, 1, 8, 6, 0, 0, 6.283);
      ctx.fill();
      /* 长尾 */
      ctx.strokeStyle = '#2f5878';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, 5);
      ctx.quadraticCurveTo(-9, 12, -16, 10 + Math.sin(t * 4) * 2);
      ctx.stroke();
      poly(ctx, [[-17, 8], [-23, 10], [-17, 12]], '#6fa8d8');
      /* 头与喙 */
      circle(ctx, 0, -8, 5.5, '#3a6a8c');
      poly(ctx, [[-4, -9], [-11, -7], [-4, -5]], '#ffd166');
      circle(ctx, 1.8, -9, 1.7, '#fff36b');
      break;
    }
    case 'eye': {
      const bob2 = Math.sin(t * 3) * 2;
      /* 触须 */
      ctx.strokeStyle = 'rgba(154,107,255,0.75)';
      ctx.lineWidth = 1.8;
      for (let i = 0; i < 4; i++) {
        const a = 1.2 + i * 0.45;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 6, Math.sin(a) * 6 + 2);
        ctx.quadraticCurveTo(
          Math.cos(a) * 13, Math.sin(a) * 13 + 8,
          Math.cos(a) * 10 + Math.sin(t * 3 + i) * 2, Math.sin(a) * 16 + 6
        );
        ctx.stroke();
      }
      /* 法球 */
      circle(ctx, 0, bob2 - 2, 11, '#3a2a52');
      circle(ctx, 0, bob2 - 2, 8.6, '#8a6bd8');
      circle(ctx, 0, bob2 - 2, 6.2, '#ddd6ff');
      /* 瞳孔 */
      circle(ctx, Math.sin(t * 1.6) * 2, bob2 - 2, 3.4, '#20142e');
      circle(ctx, -1.2, bob2 - 3.4, 1.2, '#ffffff');
      /* 光环 */
      ctx.strokeStyle = hexA('#ffe08a', 0.55);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(0, bob2 - 2, 14, 5, t * 0.6, 0, 6.283);
      ctx.stroke();
      break;
    }
  }
  drawEnemyFront(ctx, lk, t);
  variantDeco(ctx, def.id, s, t, 'enemy');
  ctx.restore();
}

/* =========================================================
   芯片
   ========================================================= */
function drawChipArt(ctx, chip, s, t) {
  const col = RARITY[chip.rarity].color;
  const pulse = 0.5 + 0.5 * Math.sin(t * 2.4 + seedOf(chip.id));

  // 光晕
  const g = ctx.createRadialGradient(0, 0, 2, 0, 0, s * 0.55);
  g.addColorStop(0, hexA(col, 0.35 + pulse * 0.15));
  g.addColorStop(1, hexA(col, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, s * 0.55, 0, Math.PI * 2);
  ctx.fill();

  const w = s * 0.66;
  // 引脚
  ctx.fillStyle = '#8c97a5';
  for (let i = 0; i < 3; i++) {
    const y = -w * 0.22 + i * w * 0.22;
    ctx.fillRect(-w / 2 - 5, y - 1.6, 5, 3.2);
    ctx.fillRect(w / 2, y - 1.6, 5, 3.2);
  }
  // 板体
  rrect(ctx, -w / 2, -w / 2, w, w, 3);
  ctx.fillStyle = '#1a2230';
  ctx.fill();
  ctx.strokeStyle = hexA(col, 0.85);
  ctx.lineWidth = 1.6;
  ctx.stroke();
  // 电路
  ctx.strokeStyle = hexA(col, 0.35);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-w * 0.30, -w * 0.26); ctx.lineTo(w * 0.30, -w * 0.26);
  ctx.moveTo(-w * 0.30, w * 0.26); ctx.lineTo(w * 0.30, w * 0.26);
  ctx.stroke();
  // 中心核心
  rrect(ctx, -w * 0.22, -w * 0.22, w * 0.44, w * 0.44, 2);
  ctx.fillStyle = hexA(col, 0.22 + pulse * 0.18);
  ctx.fill();
  ctx.strokeStyle = col;
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.save();
  ctx.strokeStyle = '#f2f7ff';
  ctx.fillStyle = '#f2f7ff';
  ctx.lineWidth = 1.7;
  const u = w * 0.16;
  switch (chip.icon) {
    case 'blade':
      poly(ctx, [[0, -u], [u * 0.7, u * 0.6], [0, u * 0.2], [-u * 0.7, u * 0.6]], '#f2f7ff');
      break;
    case 'bolt':
      poly(ctx, [[-u * 0.3, -u], [u * 0.7, -u * 0.15], [u * 0.05, -u * 0.15], [u * 0.4, u], [-u * 0.65, u * 0.05], [0, u * 0.05]], '#ffe066');
      break;
    case 'scope':
      ctx.beginPath(); ctx.arc(0, 0, u * 0.8, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-u, 0); ctx.lineTo(u, 0); ctx.moveTo(0, -u); ctx.lineTo(0, u); ctx.stroke();
      break;
    case 'shield':
      poly(ctx, [[0, -u], [u * 0.85, -u * 0.55], [u * 0.7, u * 0.5], [0, u], [-u * 0.7, u * 0.5], [-u * 0.85, -u * 0.55]], '#9fd8ff');
      break;
    case 'crit':
      poly(ctx, [[0, -u * 1.1], [u * 0.32, -u * 0.3], [u * 1.1, -u * 0.2], [u * 0.5, u * 0.35], [u * 0.68, u * 1.1], [0, u * 0.6], [-u * 0.68, u * 1.1], [-u * 0.5, u * 0.35], [-u * 1.1, -u * 0.2], [-u * 0.32, -u * 0.3]], '#ffd166');
      break;
    case 'pierce':
      poly(ctx, [[-u, -u * 0.5], [u * 0.4, -u * 0.5], [u, 0], [u * 0.4, u * 0.5], [-u, u * 0.5]], '#ff9f6b');
      break;
    case 'burn':
      poly(ctx, [[0, -u * 1.1], [u * 0.7, u * 0.1], [u * 0.3, u * 0.9], [-u * 0.5, u * 0.9], [-u * 0.8, u * 0.1]], '#ff8a3d');
      circle(ctx, 0, u * 0.4, u * 0.32, '#ffe066');
      break;
    case 'freeze':
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * u, Math.sin(a) * u);
      }
      ctx.stroke();
      break;
    case 'coin':
      ctx.beginPath(); ctx.arc(0, 0, u * 0.8, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-u * 0.3, 0); ctx.lineTo(u * 0.3, 0); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, -u * 0.5); ctx.lineTo(0, u * 0.5); ctx.stroke();
      break;
    case 'blueprint':
      ctx.strokeRect(-u * 0.8, -u * 0.8, u * 1.6, u * 1.6);
      ctx.beginPath();
      ctx.moveTo(-u * 0.8, u * 0.35); ctx.lineTo(-u * 0.1, u * 0.35); ctx.lineTo(-u * 0.1, -u * 0.3);
      ctx.lineTo(u * 0.55, -u * 0.3); ctx.lineTo(u * 0.55, u * 0.7);
      ctx.stroke();
      break;
    case 'blast':
      circle(ctx, 0, 0, u * 0.85, 'rgba(255,200,120,0.25)');
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        poly(ctx, [
          [Math.cos(a) * u * 0.35, Math.sin(a) * u * 0.35],
          [Math.cos(a + 0.18) * u, Math.sin(a + 0.18) * u],
          [Math.cos(a - 0.18) * u, Math.sin(a - 0.18) * u]
        ], '#ffb45e');
      }
      break;
    case 'chain':
      ctx.beginPath();
      ctx.arc(-u * 0.45, 0, u * 0.34, 0, Math.PI * 2);
      ctx.arc(u * 0.45, 0, u * 0.34, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-u * 0.12, 0);
      ctx.lineTo(u * 0.12, 0);
      ctx.stroke();
      break;
    case 'venom':
      poly(ctx, [[0, -u], [u * 0.7, u * 0.25], [0, u * 0.95], [-u * 0.7, u * 0.25]], '#8ff06a');
      circle(ctx, 0, u * 0.2, u * 0.28, '#e8ffd8');
      break;
    case 'heal':
      rect(ctx, -u * 0.28, -u * 0.85, u * 0.56, u * 1.7, '#8ff0c0');
      rect(ctx, -u * 0.85, -u * 0.28, u * 1.7, u * 0.56, '#8ff0c0');
      break;
    case 'thorns':
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        poly(ctx, [
          [Math.cos(a) * u * 0.2, Math.sin(a) * u * 0.2],
          [Math.cos(a + 0.2) * u, Math.sin(a + 0.2) * u],
          [Math.cos(a - 0.2) * u, Math.sin(a - 0.2) * u]
        ], '#d8a15a');
      }
      circle(ctx, 0, 0, u * 0.22, '#f2e6c8');
      break;
    case 'regen':
      ctx.beginPath();
      ctx.arc(0, 0, u * 0.8, -Math.PI * 0.4, Math.PI * 0.9);
      ctx.stroke();
      poly(ctx, [[u * 0.55, -u * 0.85], [u * 0.95, -u * 0.35], [u * 0.3, -u * 0.35]], '#8ff0c0');
      break;
    case 'armor':
      poly(ctx, [[0, -u], [u * 0.8, -u * 0.5], [u * 0.7, u * 0.5], [0, u], [-u * 0.7, u * 0.5], [-u * 0.8, -u * 0.5]], '#9fd8ff');
      ctx.strokeStyle = '#1a2230';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-u * 0.5, -u * 0.1);
      ctx.lineTo(u * 0.5, u * 0.35);
      ctx.stroke();
      break;
    case 'amp':
      for (let i = 0; i < 3; i++) {
        const x = -u * 0.55 + i * u * 0.55;
        poly(ctx, [[x, -u * 0.75], [x + u * 0.4, 0], [x, u * 0.75], [x + u * 0.1, 0]], '#ffe066');
      }
      break;
    default:
      circle(ctx, 0, 0, u * 0.6, '#f2f7ff');
  }
  /* 每枚芯片的独特焊点与刻痕 */
  const cv = seedOf(chip.id);
  const cac = VAR_ACCENTS[cv % VAR_ACCENTS.length];
  const cn = 1 + (cv % 3);
  for (let i = 0; i < cn; i++) {
    circle(ctx, -u * 0.42 + (cv % 4) * u * 0.10 + i * u * 0.11, u * 0.40 - (cv % 2) * u * 0.05, u * 0.045, hexA(cac, 0.9));
  }
  if (cv % 2) {
    ctx.strokeStyle = hexA(cac, 0.5);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(u * 0.40, -u * 0.42);
    ctx.lineTo(u * 0.52, -u * 0.30);
    ctx.stroke();
  }
  ctx.restore();
}

/* =========================================================
   地形（离屏画布，每关重建）
   ========================================================= */
function buildTerrain(pathCells, pathSet, theme) {
  theme = theme || { g1: '#1d2a22', g2: '#1a261f', g3: '#18231c', p1: '#413425', p2: '#4b3d2b', edge: 'rgba(24,32,26,0.9)' };
  const cv = document.createElement('canvas');
  cv.width = COLS * CELL;
  cv.height = ROWS * CELL;
  const c = cv.getContext('2d');

  // 草地
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const n = ((x * 73856093) ^ (y * 19349663)) & 255;
      const base = n % 3 === 0 ? theme.g1 : n % 3 === 1 ? theme.g2 : theme.g3;
      c.fillStyle = base;
      c.fillRect(x * CELL, y * CELL, CELL, CELL);
      // 草簇
      if (n % 7 === 0) {
        c.fillStyle = 'rgba(150,200,160,0.14)';
        c.fillRect(x * CELL + 10, y * CELL + 26, 3, 7);
        c.fillRect(x * CELL + 18, y * CELL + 22, 3, 11);
        c.fillRect(x * CELL + 26, y * CELL + 27, 3, 6);
      } else if (n % 11 === 0) {
        c.fillStyle = 'rgba(200,220,200,0.08)';
        c.fillRect(x * CELL + 14, y * CELL + 34, 14, 3);
      }
      c.strokeStyle = 'rgba(0,0,0,0.26)';
      c.lineWidth = 1;
      c.strokeRect(x * CELL + 0.5, y * CELL + 0.5, CELL - 1, CELL - 1);
    }
  }

  // 道路底色
  pathCells.forEach(cell => {
    const x = cell.x * CELL, y = cell.y * CELL;
    c.fillStyle = theme.p1;
    c.fillRect(x, y, CELL, CELL);
    c.fillStyle = theme.p2;
    c.fillRect(x + 2, y + 2, CELL - 4, CELL - 4);
    // 碎石
    const n = (cell.x * 41 + cell.y * 97) & 255;
    for (let i = 0; i < 4; i++) {
      const px = x + 6 + ((n * (i + 3) * 7) % (CELL - 14));
      const py = y + 6 + ((n * (i + 5) * 11) % (CELL - 14));
      c.fillStyle = i % 2 ? 'rgba(180,160,120,0.35)' : 'rgba(60,50,40,0.55)';
      c.fillRect(px, py, 5, 4);
    }
  });

  // 路缘
  pathCells.forEach(cell => {
    const x = cell.x * CELL, y = cell.y * CELL;
    const dirs = [[0, -1], [0, 1], [-1, 0], [1, 0]];
    dirs.forEach(d => {
      const nx = cell.x + d[0], ny = cell.y + d[1];
      if (pathSet.has(nx + ',' + ny)) return;
      c.fillStyle = theme.edge;
      if (d[0] === 0) c.fillRect(x, d[1] < 0 ? y : y + CELL - 5, CELL, 5);
      else c.fillRect(d[0] < 0 ? x : x + CELL - 5, y, 5, CELL);
    });
  });

  return cv;
}

/* =========================================================
   障碍物（岩石 / 晶簇 / 遗迹）
   ========================================================= */
function drawObstacleArt(ctx, type, size, tt, ratio, flash) {
  const s = size / 44;
  const shake = flash > 0 ? (Math.random() - 0.5) * 4 : 0;
  ctx.save();
  ctx.translate(shake, 0);
  ctx.scale(s, s);

  // 影子
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.beginPath();
  ctx.ellipse(0, 15, 16, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();

  if (type === 'rock') {
    poly(ctx, [[-15, 13], [-17, 2], [-9, -11], [3, -15], [14, -6], [16, 6], [8, 14]], '#5b6068');
    poly(ctx, [[-15, 13], [-17, 2], [-9, -11], [-2, -12], [-6, 6], [-8, 14]], '#767c86');
    poly(ctx, [[3, -15], [14, -6], [16, 6], [7, 7], [1, -4]], '#8b929c');
    ctx.strokeStyle = 'rgba(30,34,40,0.85)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-6, -8); ctx.lineTo(-1, 0); ctx.lineTo(-5, 8);
    ctx.moveTo(5, -8); ctx.lineTo(9, 0);
    ctx.stroke();
    // 苔藓
    const moss = 0.5 + 0.5 * Math.sin(tt * 1.4);
    poly(ctx, [[-14, 4], [-8, -2], [-3, 2], [-9, 8]], hexA('#6fae4e', 0.35 + 0.25 * moss));
    for (let i = 0; i < 3; i++) {
      const p = (tt * 0.3 + i * 0.33) % 1;
      circle(ctx, -10 + i * 9, -12 - p * 8, 1.4, hexA('#b6c2b0', 0.6 * (1 - p)));
    }
  } else if (type === 'crystal') {
    const glow = 0.55 + 0.45 * Math.sin(tt * 2.2);
    circle(ctx, 0, 2, 18, hexA('#a06bff', 0.10 + 0.10 * glow));
    poly(ctx, [[0, -19], [-11, 1], [-4, 6], [2, -2]], '#8f63e0');
    poly(ctx, [[0, -19], [2, -2], [8, 2], [6, -13]], '#b98cff');
    poly(ctx, [[11, -10], [16, 4], [9, 8], [6, 0]], '#7a4fd0');
    poly(ctx, [[-14, 8], [-8, -1], [-3, 9]], '#6c4bc0');
    ctx.strokeStyle = hexA('#e8d6ff', 0.55 + 0.3 * glow);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, -17); ctx.lineTo(1, -6); ctx.lineTo(6, -2);
    ctx.stroke();
    for (let i = 0; i < 4; i++) {
      const p = (tt * 0.5 + i * 0.25) % 1;
      circle(ctx, Math.sin(i * 2.3 + tt * 2) * 14, 2 - p * 20, 1.6, hexA('#d9b6ff', 1 - p));
    }
  } else {
    // 遗迹残柱
    rect(ctx, -12, -22, 8, 34, '#6f6558');
    rect(ctx, -12, -22, 8, 4, '#8a7f6f');
    rect(ctx, -13, -24, 10, 4, '#9a8f7d');
    // 断口
    poly(ctx, [[-4, -22], [-4, -12], [1, -16], [0, -22]], '#5b5348');
    // 底座碎石
    poly(ctx, [[-17, 14], [-10, 8], [-2, 13], [4, 9], [16, 14], [10, 17], [-9, 17]], '#817768');
    poly(ctx, [[6, 14], [12, 10], [16, 15], [9, 17]], '#948a7a');
    // 裂纹
    ctx.strokeStyle = 'rgba(40,36,30,0.8)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-9, -18); ctx.lineTo(-8, -10); ctx.lineTo(-10, -4);
    ctx.moveTo(-7, 2); ctx.lineTo(-6, 8);
    ctx.stroke();
    // 幽光
    const p2 = 0.5 + 0.5 * Math.sin(tt * 2.6);
    circle(ctx, -8, -6, 2.2, hexA('#9fe6ff', 0.5 + 0.4 * p2));
  }

  // 受损裂纹（血量越低越暗）
  if (ratio < 0.6) {
    ctx.fillStyle = `rgba(0,0,0,${(0.6 - ratio) * 0.5})`;
    ctx.beginPath();
    ctx.ellipse(0, 2, 17, 14, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  if (flash > 0) {
    ctx.fillStyle = `rgba(255,255,255,${Math.min(0.5, flash * 2)})`;
    ctx.beginPath();
    ctx.ellipse(0, 0, 18, 15, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/* =========================================================
   机械母巢机器人：5 种底盘 × 5 种武装 = 25 种造型，
   配合 150 套配色/体型，覆盖全部专属僚机。
   ========================================================= */
function drawRobotArt(ctx, robot, s, t, opt) {
  opt = opt || {};
  const look = robot.look || { chassis: 0, tool: 0, size: 1 };
  const col = robot.color || '#6fe3c4';
  const dark = shadeHex(col, 0.42);
  const light = shadeHex(col, 1.28);
  const k = (s / 42) * (look.size || 1);
  const hover = robot.type === 'drone' ? Math.sin(t * 4.2) * 2.6 : Math.sin(t * 7) * 1.1;
  ctx.save();
  ctx.scale(k, k);
  ctx.translate(0, hover - 3);

  /* 地面阴影 */
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(0, 16, 13, 3.4, 0, 0, 6.283);
  ctx.fill();

  const chassis = look.chassis % 5;
  if (chassis === 0) {
    /* 四旋翼 */
    for (const sx of [-1, 1]) {
      ctx.strokeStyle = '#7c8794';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sx * 4, 2);
      ctx.lineTo(sx * 13, -5);
      ctx.stroke();
      const a = t * 24 * sx;
      ctx.strokeStyle = hexA(light, 0.6);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(sx * 13, -5, 6, 1.8, a, 0, 6.283);
      ctx.stroke();
    }
  } else if (chassis === 1) {
    /* 履带 */
    rrect(ctx, -14, 6, 28, 8, 3);
    ctx.fillStyle = '#2b323b';
    ctx.fill();
    ctx.strokeStyle = '#59636f';
    ctx.lineWidth = 1.1;
    ctx.stroke();
    for (let i = -1; i <= 1; i++) {
      circle(ctx, i * 7.5, 10, 3, '#3c4551');
      circle(ctx, i * 7.5, 10, 1.1, '#7d8896');
    }
  } else if (chassis === 2) {
    /* 蜘蛛腿 */
    ctx.strokeStyle = dark;
    ctx.lineWidth = 2.2;
    for (let i = 0; i < 4; i++) {
      const sx = i < 2 ? -1 : 1;
      const off = (i % 2) * 6;
      const swing = Math.sin(t * 8 + i * 1.6) * 2;
      ctx.beginPath();
      ctx.moveTo(sx * 6, 4);
      ctx.lineTo(sx * 13, 6 + off * 0.4 + swing);
      ctx.lineTo(sx * 11, 14 + swing * 0.5);
      ctx.stroke();
    }
  } else if (chassis === 3) {
    /* 双轮 */
    for (const sx of [-1, 1]) {
      circle(ctx, sx * 10, 9, 5.5, '#2b323b');
      circle(ctx, sx * 10, 9, 2.2, light);
      ctx.strokeStyle = hexA(light, 0.5);
      ctx.lineWidth = 1.2;
      const a = t * 7 * sx;
      ctx.beginPath();
      ctx.moveTo(sx * 10, 9);
      ctx.lineTo(sx * 10 + Math.cos(a) * 4, 9 + Math.sin(a) * 4);
      ctx.stroke();
    }
  } else {
    /* 悬浮环 */
    const gl = 0.4 + 0.3 * Math.abs(Math.sin(t * 3));
    ctx.strokeStyle = hexA(col, gl);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 9, 13, 4.2, 0, 0, 6.283);
    ctx.stroke();
    circle(ctx, 0, 9, 6, hexA(col, 0.16));
  }

  /* 机身 */
  rrect(ctx, -9, -9, 18, 16, 5);
  ctx.fillStyle = dark;
  ctx.fill();
  ctx.strokeStyle = col;
  ctx.lineWidth = 1.4;
  ctx.stroke();
  rect(ctx, -7, -7, 14, 3, light);
  /* 核心与眼 */
  circle(ctx, 0, 0, 4.2, hexA(col, 0.35));
  const blink = 0.6 + 0.4 * Math.abs(Math.sin(t * 4 + chassis));
  circle(ctx, 0, 0, 2.1, hexA('#ffffff', blink));
  /* 天线 */
  ctx.strokeStyle = dark;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-6, -9);
  ctx.lineTo(-8, -14);
  ctx.stroke();
  circle(ctx, -8, -15, 1.4, hexA(col, 0.9));

  /* 武装 */
  const tool = look.tool % 5;
  ctx.save();
  if (tool === 0) {
    /* 脉冲枪 */
    ctx.rotate(-0.35);
    rect(ctx, 4, -2.4, 13, 4.8, '#6d7784');
    rect(ctx, 15, -3.4, 3.4, 6.8, dark);
    circle(ctx, 17, 0, 1.8, hexA(col, 0.95));
  } else if (tool === 1) {
    /* 钻头 */
    const spin = t * 12;
    for (let i = 0; i < 3; i++) {
      const a = spin + i * 2.1;
      poly(ctx, [[9, 0], [9 + Math.cos(a) * 3, Math.sin(a) * 3], [17, 0], [9 + Math.cos(a + 1.4) * 3, Math.sin(a + 1.4) * 3]], '#8b96a4');
    }
    circle(ctx, 16, 0, 1.6, '#d8e4f0');
  } else if (tool === 2) {
    /* 锯刃 */
    ctx.rotate(t * 6);
    circle(ctx, 12, 0, 6, dark);
    for (let i = 0; i < 8; i++) {
      const a2 = (i / 8) * 6.283;
      poly(ctx, [
        [12 + Math.cos(a2) * 6, Math.sin(a2) * 6],
        [12 + Math.cos(a2 + 0.2) * 9, Math.sin(a2 + 0.2) * 9],
        [12 + Math.cos(a2 + 0.4) * 6, Math.sin(a2 + 0.4) * 6]
      ], '#c8d2df');
    }
  } else if (tool === 3) {
    /* 双管炮 */
    for (const sy of [-3.4, 1.8]) {
      rect(ctx, 5, sy, 12, 3, '#6d7784');
      rect(ctx, 15.5, sy - 0.4, 2.6, 3.8, dark);
    }
  } else {
    /* 钳爪 */
    const open = 2.6 + Math.sin(t * 5) * 1.6;
    ctx.strokeStyle = light;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(7, 0);
    ctx.quadraticCurveTo(13, -open, 17, -open - 1);
    ctx.moveTo(7, 0);
    ctx.quadraticCurveTo(13, open, 17, open + 1);
    ctx.stroke();
    circle(ctx, 17, -open - 1, 1.6, col);
    circle(ctx, 17, open + 1, 1.6, col);
  }
  ctx.restore();

  ctx.restore();
}

/* =========================================================
   元素图鉴图标
   ========================================================= */
function drawElementArt(ctx, def, s, t) {
  const col = def.color || '#9aa7b8';
  const k = def.key;
  const pulse = .5 + .5 * Math.sin(t * 2.4);
  const R = s * .34;

  const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, s * .52);
  glow.addColorStop(0, hexA(col, .26 + pulse * .18));
  glow.addColorStop(1, hexA(col, 0));
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, s * .52, 0, Math.PI * 2);
  ctx.fill();

  const pts = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 - .52;
    pts.push([Math.cos(a) * R, Math.sin(a) * R]);
  }
  const bg = ctx.createLinearGradient(0, -R, 0, R);
  bg.addColorStop(0, hexA(col, .38));
  bg.addColorStop(1, hexA(col, .07));
  poly(ctx, pts, bg);

  ctx.strokeStyle = hexA(col, .9);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255,255,255,.14)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-R * .55, -R * .6);
  ctx.lineTo(R * .1, -R * .92);
  ctx.stroke();

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (k === 'fire') {
    for (let i = 0; i < 3; i++) {
      const ox = (i - 1) * 5.4 + Math.sin(t * 3 + i * 2.1) * 1.6;
      const h = 9 + Math.sin(t * 4.6 + i * 1.7) * 2.6;
      const fg = ctx.createLinearGradient(0, -h, 0, 8);
      fg.addColorStop(0, 'rgba(255,244,190,.98)');
      fg.addColorStop(.5, 'rgba(255,140,60,.92)');
      fg.addColorStop(1, 'rgba(255,70,40,0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.moveTo(ox, 8);
      ctx.quadraticCurveTo(ox - 5.4, 1, ox - 2.2, -h);
      ctx.quadraticCurveTo(ox + .6, -h * .62, ox + 2.2, -h * .92);
      ctx.quadraticCurveTo(ox + 6, -1, ox, 8);
      ctx.fill();
    }
    for (let i = 0; i < 7; i++) {
      const ph = (t * .85 + i / 7) % 1;
      const ex = ((i * 37) % 15 - 7) + Math.sin(t * 4 + i * 1.3) * 3;
      const ey = 9 - ph * 34;
      ctx.fillStyle = 'rgba(255,' + (135 + (i * 29) % 95) + ',70,' + (1 - ph).toFixed(2) + ')';
      ctx.beginPath();
      ctx.arc(ex, ey, 1.5 + (1 - ph) * .8, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (k === 'ice') {
    ctx.save();
    ctx.rotate(t * .45);
    ctx.strokeStyle = 'rgba(205,245,255,.92)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 13, Math.sin(a) * 13);
      ctx.lineTo(-Math.cos(a) * 13, -Math.sin(a) * 13);
      ctx.stroke();
      for (const dir of [1, -1]) {
        for (const off of [5, 9]) {
          const bx = Math.cos(a) * off * dir;
          const by = Math.sin(a) * off * dir;
          ctx.beginPath();
          ctx.moveTo(bx, by);
          ctx.lineTo(bx + Math.cos(a + .8) * 3.4, by + Math.sin(a + .8) * 3.4);
          ctx.moveTo(bx, by);
          ctx.lineTo(bx + Math.cos(a - .8) * 3.4, by + Math.sin(a - .8) * 3.4);
          ctx.stroke();
        }
      }
    }
    ctx.restore();
    for (let i = 0; i < 4; i++) {
      const a = t * 1.6 + i * 1.57;
      const rr = 17 + Math.sin(t * 3 + i) * 2;
      ctx.fillStyle = 'rgba(235,252,255,' + (.35 + .5 * Math.abs(Math.sin(t * 3 + i))).toFixed(2) + ')';
      ctx.beginPath();
      ctx.arc(Math.cos(a) * rr, Math.sin(a) * rr, 1.3, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (k === 'shock') {
    const rot = t * 1.15;
    ctx.strokeStyle = 'rgba(232,214,255,.95)';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 6; i++) {
      const a = rot + i * Math.PI / 3;
      const jitter = Math.sin(t * 22 + i * 3) * 2.4;
      const r1 = R * .92, r2 = R * .62;
      const mx = Math.cos(a + .22) * ((r1 + r2) / 2) + jitter;
      const my = Math.sin(a + .22) * ((r1 + r2) / 2) - jitter;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r1, Math.sin(a) * r1);
      ctx.lineTo(mx, my);
      ctx.lineTo(Math.cos(a + .1) * r2, Math.sin(a + .1) * r2);
      ctx.stroke();
    }
    const core = .55 + .45 * Math.abs(Math.sin(t * 9));
    ctx.strokeStyle = 'rgba(255,255,255,' + core.toFixed(2) + ')';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(1, -10);
    ctx.lineTo(-3, -2);
    ctx.lineTo(1, -2);
    ctx.lineTo(-2, 9);
    ctx.stroke();
  } else if (k === 'poison') {
    const drop = 1 + Math.sin(t * 3) * .06;
    ctx.fillStyle = 'rgba(150,240,130,.9)';
    ctx.beginPath();
    ctx.moveTo(0, -8 * drop);
    ctx.quadraticCurveTo(6, 2, 0, 7);
    ctx.quadraticCurveTo(-6, 2, 0, -8 * drop);
    ctx.fill();
    ctx.fillStyle = 'rgba(225,255,205,.7)';
    ctx.beginPath();
    ctx.ellipse(-1.6, 1, 1.6, 2.4, -.4, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 6; i++) {
      const ph = (t * .55 + i * .17) % 1;
      const bx = Math.sin(i * 2.3 + t * 1.4) * 11;
      const by = 10 - ph * 30;
      ctx.strokeStyle = 'rgba(160,245,120,' + (.7 * (1 - ph)).toFixed(2) + ')';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(bx, by, 1.8 + ph * 2.4, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (k === 'sonic') {
    for (let d = 0; d < 4; d++) {
      const base = Math.PI / 4 + d * Math.PI / 2;
      for (let i = 0; i < 3; i++) {
        const ph = (t * 1.1 + i * .3 + d * .06) % 1;
        const r = 4 + ph * 17;
        ctx.strokeStyle = 'rgba(150,230,255,' + ((1 - ph) * .85).toFixed(2) + ')';
        ctx.lineWidth = 1.7 - ph * .7;
        ctx.beginPath();
        ctx.arc(0, 0, r, base - .52, base + .52);
        ctx.stroke();
      }
    }
    ctx.fillStyle = 'rgba(220,250,255,.95)';
    ctx.beginPath();
    ctx.arc(0, 0, 2.3, 0, Math.PI * 2);
    ctx.fill();
  } else if (k === 'void') {
    ctx.save();
    ctx.rotate(t * .5);
    for (let i = 0; i < 3; i++) {
      const rr = 8 + i * 4;
      ctx.strokeStyle = 'rgba(180,140,255,' + (.75 - i * .18).toFixed(2) + ')';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(0, 0, rr, i * 1.4, i * 1.4 + 2.2);
      ctx.stroke();
    }
    ctx.restore();
    for (let i = 0; i < 5; i++) {
      const a = -t * 1.2 + i * 1.257;
      const rr = 12 + Math.sin(t * 2 + i) * 2;
      ctx.fillStyle = 'rgba(205,165,255,' + (.4 + .45 * Math.abs(Math.sin(t * 2 + i))).toFixed(2) + ')';
      ctx.beginPath();
      ctx.arc(Math.cos(a) * rr, Math.sin(a) * rr, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
    const cg = ctx.createRadialGradient(0, 0, 0, 0, 0, 7);
    cg.addColorStop(0, '#0a0612');
    cg.addColorStop(.65, 'rgba(90,50,160,.85)');
    cg.addColorStop(1, 'rgba(154,107,255,0)');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(0, 0, 7, 0, Math.PI * 2);
    ctx.fill();
  } else if (k === 'holy') {
    ctx.save();
    ctx.rotate(t * .35);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const lg = ctx.createLinearGradient(0, 0, Math.cos(a) * 17, Math.sin(a) * 17);
      lg.addColorStop(0, 'rgba(255,235,160,.85)');
      lg.addColorStop(1, 'rgba(255,235,160,0)');
      ctx.strokeStyle = lg;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 4, Math.sin(a) * 4);
      ctx.lineTo(Math.cos(a) * 17, Math.sin(a) * 17);
      ctx.stroke();
    }
    ctx.restore();
    ctx.fillStyle = 'rgba(255,245,200,' + (.8 + pulse * .2).toFixed(2) + ')';
    ctx.fillRect(-1.6, -9, 3.2, 18);
    ctx.fillRect(-7, -3.6, 14, 3.2);
  } else if (k === 'armor') {
    const shake = Math.sin(t * 12) * .6;
    ctx.save();
    ctx.translate(shake, 0);
    ctx.fillStyle = 'rgba(50,60,72,.85)';
    ctx.beginPath();
    ctx.moveTo(0, -12);
    ctx.lineTo(10, -7);
    ctx.lineTo(9, 3);
    ctx.quadraticCurveTo(6, 9, 0, 12);
    ctx.quadraticCurveTo(-6, 9, -9, 3);
    ctx.lineTo(-10, -7);
    ctx.closePath();
    ctx.fill();
    const mg = ctx.createLinearGradient(-10, -12, 10, 12);
    mg.addColorStop(0, 'rgba(220,230,242,.95)');
    mg.addColorStop(.45, 'rgba(150,164,182,.9)');
    mg.addColorStop(1, 'rgba(95,108,124,.9)');
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.moveTo(0, -9);
    ctx.lineTo(7.6, -5);
    ctx.lineTo(6.8, 2.4);
    ctx.quadraticCurveTo(4.6, 7, 0, 9.4);
    ctx.quadraticCurveTo(-4.6, 7, -6.8, 2.4);
    ctx.lineTo(-7.6, -5);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(40,48,58,.8)';
    for (const [rx, ry] of [[-4.4, -3.6], [4.4, -3.6], [0, 5.2]]) {
      ctx.beginPath();
      ctx.arc(rx, ry, 1.2, 0, Math.PI * 2);
      ctx.fill();
    }
    const sh = (t * 1.5) % 1;
    ctx.globalAlpha = .5;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-9 + sh * 18, -8);
    ctx.lineTo(-5 + sh * 18, 8);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.restore();
  } else if (k === 'flash') {
    const flick = .45 + .55 * Math.abs(Math.sin(t * 16));
    if (Math.random() < .22) {
      ctx.fillStyle = 'rgba(255,255,240,.5)';
      ctx.beginPath();
      ctx.arc(0, 0, R * 1.05, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.save();
    ctx.rotate(t * -2.4);
    ctx.strokeStyle = 'rgba(255,246,140,' + flick.toFixed(2) + ')';
    ctx.lineWidth = 1.8;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const len = 8 + Math.random() * 10;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 4, Math.sin(a) * 4);
      ctx.lineTo(Math.cos(a + .06) * len, Math.sin(a + .06) * len);
      ctx.stroke();
    }
    ctx.restore();
    const cg = ctx.createRadialGradient(0, 0, 0, 0, 0, 8);
    cg.addColorStop(0, 'rgba(255,255,255,' + flick.toFixed(2) + ')');
    cg.addColorStop(.5, 'rgba(255,243,107,' + (flick * .85).toFixed(2) + ')');
    cg.addColorStop(1, 'rgba(255,243,107,0)');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(0, 0, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,235,' + (.7 + flick * .3).toFixed(2) + ')';
    ctx.beginPath();
    ctx.arc(0, 0, 2.6, 0, Math.PI * 2);
    ctx.fill();
  } else if (k === 'mech') {
    ctx.save();
    ctx.rotate(t * 1.3);
    ctx.fillStyle = 'rgba(70,200,175,.9)';
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.save();
      ctx.rotate(a);
      ctx.fillRect(-1.6, -13, 3.2, 4.6);
      ctx.restore();
    }
    ctx.strokeStyle = 'rgba(140,255,225,.9)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, 8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = 'rgba(15,40,36,.9)';
    ctx.beginPath();
    ctx.arc(0, 0, 4.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(150,255,235,.95)';
    ctx.beginPath();
    ctx.arc(0, 0, 2.2, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 3; i++) {
      const a = -t * 1.8 + i * (Math.PI * 2 / 3);
      const dx = Math.cos(a) * 14, dy = Math.sin(a) * 14;
      ctx.fillStyle = 'rgba(160,255,230,.9)';
      ctx.beginPath();
      ctx.moveTo(dx + 3, dy);
      ctx.lineTo(dx - 2.4, dy - 2.4);
      ctx.lineTo(dx - 2.4, dy + 2.4);
      ctx.closePath();
      ctx.fill();
    }
  } else if (k === 'wind') {
    for (let i = 0; i < 3; i++) {
      const ph = (t * .9 + i * .28) % 1;
      const r = 5 + ph * 15;
      ctx.strokeStyle = 'rgba(143,240,200,' + ((1 - ph) * .8).toFixed(2) + ')';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, r, -1.1 + i * .4, .9 + i * .4);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, r, 2.1 + i * .4, 3.5 + i * .4);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(200,255,230,.85)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-11, 0);
    ctx.quadraticCurveTo(-3, -6, 6, -2);
    ctx.stroke();
  } else if (k === 'water') {
    for (let i = 0; i < 3; i++) {
      const ph = (t * .6 + i * .33) % 1;
      ctx.strokeStyle = 'rgba(110,190,255,' + ((1 - ph) * .7).toFixed(2) + ')';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(0, 7, 4 + ph * 15, 1.6 + ph * 6, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(90,180,255,.95)';
    ctx.beginPath();
    ctx.moveTo(0, -12);
    ctx.quadraticCurveTo(8, 1, 0, 8);
    ctx.quadraticCurveTo(-8, 1, 0, -12);
    ctx.fill();
    ctx.fillStyle = 'rgba(220,245,255,.8)';
    ctx.beginPath();
    ctx.ellipse(-2.4, 1, 1.9, 3, -.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (k === 'metal') {
    ctx.save();
    const mg = ctx.createLinearGradient(-12, -12, 12, 12);
    mg.addColorStop(0, '#fff3b0');
    mg.addColorStop(.4, '#ffd75e');
    mg.addColorStop(1, '#a87a1e');
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.moveTo(-9, -8);
    ctx.lineTo(0, -11);
    ctx.lineTo(9, -7);
    ctx.lineTo(10, 3);
    ctx.lineTo(0, 11);
    ctx.lineTo(-10, 3);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(120,86,18,.75)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-9, -8);
    ctx.lineTo(0, 0);
    ctx.lineTo(9, -7);
    ctx.moveTo(0, 0);
    ctx.lineTo(0, 11);
    ctx.stroke();
    const sw = (t * .9) % 1;
    ctx.globalAlpha = .7;
    ctx.strokeStyle = '#fff9d8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-10 + sw * 20, -10);
    ctx.lineTo(-6 + sw * 20, 10);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.restore();
    for (let i = 0; i < 3; i++) {
      const a = t * 1.4 + i * 2.1;
      ctx.fillStyle = 'rgba(255,240,150,.9)';
      ctx.beginPath();
      ctx.arc(Math.cos(a) * 15, Math.sin(a) * 15, 1.2, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    const sweep = (t * .55) % 1;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
    ctx.clip();
    const bx = -R * 2 + sweep * R * 4;
    const sg = ctx.createLinearGradient(bx, -R, bx + 9, R);
    sg.addColorStop(0, 'rgba(255,255,255,0)');
    sg.addColorStop(.5, 'rgba(255,255,255,.5)');
    sg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sg;
    ctx.fillRect(-R * 2, -R, R * 4, R * 2);
    ctx.restore();
    ctx.fillStyle = 'rgba(220,230,240,.85)';
    ctx.beginPath();
    ctx.arc(0, 0, 3.4, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();

  ctx.fillStyle = 'rgba(255,255,255,.22)';
  ctx.beginPath();
  ctx.ellipse(-R * .34, -R * .52, R * .3, R * .14, -.6, 0, Math.PI * 2);
  ctx.fill();
}

