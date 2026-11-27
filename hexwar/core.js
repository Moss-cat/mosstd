/* =========================================================
   HEXWAR · 六角争霸
   核心规则与结算（宿主权威）
   ========================================================= */
(function (HW) {
  'use strict';

  const RADIUS = 19;
  const PLAN_SECONDS = 30;
  const START_GOLD = 150;
  const BASE_INCOME = 5;
  const MINE_INCOME = 12;
  const ARMY_COST = 180;
  const BASE_UP_COST = 160;
  const ARMY_UP_COST = 120;
  const MAX_ARMIES = 4;
  const MAX_WPS = 8;
  const SEAT_COLORS = ['#4cc9f0', '#ff6b8a', '#ffd166', '#ab8bff'];
  const ANCHORS = [[15, 0], [15, -15], [0, -15], [-15, 0], [-15, 15], [0, 15]];
  const BASE_SLOTS = { 2: [0, 3], 3: [0, 2, 4], 4: [0, 2, 3, 5] };
  const DIRS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];

  /* ---------------- 种族 ---------------- */
  const RACES = [
    { id: 'human', name: '人类', glyph: '人', color: '#7fb3ff', tag: '策略 · 经济', desc: '精于算计：黄金收益 +25%，所有造价 -5%。', mod: { goldMul: 1.25, costMul: .95, spd: 8 } },
    { id: 'dwarf', name: '矮人', glyph: '矮', color: '#ffae5e', tag: '武器 · 重甲', desc: '锻造大师：塔伤 +30%，兵伤 +10%，行军 -2 格。', mod: { towerDmg: 1.3, unitDmg: 1.1, spd: 6 } },
    { id: 'gnome', name: '侏儒', glyph: '侏', color: '#8de0c0', tag: '机械 · 建造', desc: '机械流水线：造价 -20%，塔伤 +10%，塔血 +20%。', mod: { costMul: .8, towerDmg: 1.1, towerHp: 1.2, spd: 8 } },
    { id: 'alien', name: '外星人', glyph: '外', color: '#8bffb3', tag: '套路 · 体质', desc: '诡异构造：兵血 +25%，行军 +2 格。', mod: { unitHp: 1.25, spd: 10 } },
    { id: 'beast', name: '野兽', glyph: '蛮', color: '#e0a35e', tag: '数量 · 压制', desc: '兽群战术：每支军队 +20 人，兵血 -10%。', mod: { startMen: 20, unitHp: .9, spd: 8 } },
    { id: 'elf', name: '精灵', glyph: '灵', color: '#9ef0a0', tag: '自然 · 射程', desc: '林间射手：塔射程 +1，行军 +2 格，兵伤 -5%。', mod: { towerRange: 1, spd: 10, unitDmg: .95 } },
    { id: 'demon', name: '恶魔', glyph: '魔', color: '#ff6b8a', tag: '掠夺 · 杀戮', desc: '嗜血：击杀掠夺 +50%，兵伤 +15%，金收 -5%。', mod: { lootMul: 1.5, unitDmg: 1.15, goldMul: .95, spd: 8 } },
    { id: 'orc', name: '兽人', glyph: '兽', color: '#ff8a4c', tag: '蛮力 · 冲锋', desc: 'WAAAGH：兵伤 +35%，兵血 +5%，行军 -2 格。', mod: { unitDmg: 1.35, unitHp: 1.05, spd: 6 } },
    { id: 'hobbit', name: '霍比特人', glyph: '霍', color: '#c8e06a', tag: '挖矿 · 家园', desc: '土里刨金：挖矿收益 +60%，主塔 +10% 血量。', mod: { mineMul: 1.6, baseHp: 1.1, spd: 8 } },
    { id: 'mage', name: '法师', glyph: '法', color: '#8ab4ff', tag: '法术 · 奥能', desc: '奥术增幅：塔射程 +1，塔伤 +15%，兵血 -10%。', mod: { towerRange: 1, towerDmg: 1.15, unitHp: .9, spd: 8 } },
    { id: 'dragon', name: '龙', glyph: '龙', color: '#ffb347', tag: '技能 · 龙威', desc: '龙威：主塔 +40% 血量，塔伤 +20%，金收 -10%。', mod: { baseHp: 1.4, towerDmg: 1.2, goldMul: .9, spd: 8 } },
    { id: 'ancient', name: '远古神', glyph: '神', color: '#c9a7ff', tag: '信仰 · 祭祀', desc: '远古信仰：挖矿 +30%，主塔 +25% 血量，行军 -2 格。', mod: { mineMul: 1.3, baseHp: 1.25, spd: 6 } }
  ];
  const RACE_BY_ID = {};
  RACES.forEach(r => { RACE_BY_ID[r.id] = r; });

  /* ---------------- 建筑 ---------------- */
  const TOWER_TYPES = {
    arrow: { id: 'arrow', name: '箭塔', glyph: '箭', cost: 60, dmg: 12, range: 2, hp: 140, color: '#7ec850', desc: '稳定单体输出' },
    cannon: { id: 'cannon', name: '炮塔', glyph: '炮', cost: 110, dmg: 26, range: 1, hp: 200, color: '#ff9f43', desc: '贴身重击' },
    frost: { id: 'frost', name: '冰塔', glyph: '冰', cost: 90, dmg: 7, range: 2, hp: 150, color: '#5bc0eb', desc: '命中减速敌军', slow: true },
    market: { id: 'market', name: '市集', glyph: '金', cost: 80, dmg: 0, range: 0, hp: 130, color: '#ffd166', desc: '每回合 +9 黄金', income: 9 }
  };

  /* ---------------- 种族技能树（主塔 Lv.2 / Lv.3 解锁） ---------------- */
  const RACE_SKILLS = {
    human: [
      { id: 'trade', lvl: 2, name: '战地商队', cost: 60, desc: '立即获得 110 黄金', fx: { gold: 110 } },
      { id: 'tactic', lvl: 3, name: '战术会议', cost: 90, desc: '本回合我军攻击 +25%、防御 +20%', fx: { atk: .25, def: .2 } }
    ],
    dwarf: [
      { id: 'rune', lvl: 2, name: '符文锻炉', cost: 70, desc: '本回合所有防御塔伤害 +45%', fx: { tower: .45 } },
      { id: 'phalanx', lvl: 3, name: '重甲方阵', cost: 80, desc: '本回合我军防御 +45%，每队回复 20 人', fx: { def: .45, heal: 20 } }
    ],
    gnome: [
      { id: 'assemble', lvl: 2, name: '紧急组装', cost: 50, target: 'tile', desc: '在主塔 4 格内免费建造一座箭塔', fx: { freeTower: true } },
      { id: 'overclock', lvl: 3, name: '超频齿轮', cost: 80, desc: '本回合所有塔射程 +1、伤害 +25%', fx: { tower: .25, range: 1 } }
    ],
    alien: [
      { id: 'phase', lvl: 2, name: '异形疾行', cost: 50, desc: '本回合我军移动 +2 格', fx: { move: 2 } },
      { id: 'parasite', lvl: 3, name: '精神寄生', cost: 90, desc: '本回合所有敌军攻击 -30%', fx: { enemyAtk: .3 } }
    ],
    beast: [
      { id: 'howl', lvl: 2, name: '兽群呼唤', cost: 70, desc: '在基地免费获得一支 80 人步兵队', fx: { spawn: 80 } },
      { id: 'frenzy', lvl: 3, name: '嗜血狂奔', cost: 90, desc: '本回合我军攻击 +30%、移动 +2', fx: { atk: .3, move: 2 } }
    ],
    elf: [
      { id: 'bless', lvl: 2, name: '林间祝福', cost: 60, desc: '每队回复 30 人，本回合防御 +20%', fx: { heal: 30, def: .2 } },
      { id: 'thorns', lvl: 3, name: '荆棘之雨', cost: 100, target: 'tile', desc: '对目标周围 1 格内敌军造成 45 伤害并减速', fx: { damage: 45, radius: 1, slow: true } }
    ],
    demon: [
      { id: 'blood', lvl: 2, name: '血祭', cost: 40, desc: '每队损失 10 人，立即获得 130 黄金', fx: { sacrifice: 10, gold: 130 } },
      { id: 'hellfire', lvl: 3, name: '地狱火', cost: 110, target: 'tile', desc: '对目标周围 1 格内敌军造成 70 伤害', fx: { damage: 70, radius: 1 } }
    ],
    orc: [
      { id: 'warcry', lvl: 2, name: '战吼', cost: 60, desc: '本回合我军攻击 +35%', fx: { atk: .35 } },
      { id: 'charge', lvl: 3, name: '狂暴冲锋', cost: 90, desc: '本回合我军移动 +3、攻击 +15%', fx: { move: 3, atk: .15 } }
    ],
    hobbit: [
      { id: 'harvest', lvl: 2, name: '丰收', cost: 50, desc: '立即获得 90 黄金', fx: { gold: 90 } },
      { id: 'tunnel', lvl: 3, name: '地道网络', cost: 70, desc: '本回合移动 +2，矿工额外 +8 金/队', fx: { move: 2, mine: 8 } }
    ],
    mage: [
      { id: 'missile', lvl: 2, name: '奥术飞弹', cost: 70, target: 'tile', desc: '对目标格内敌军造成 55 伤害', fx: { damage: 55, radius: 0 } },
      { id: 'slowtime', lvl: 3, name: '时间缓流', cost: 90, desc: '本回合所有敌军移动 -2、攻击 -15%', fx: { enemyMove: 2, enemyAtk: .15 } }
    ],
    dragon: [
      { id: 'breath', lvl: 2, name: '龙息', cost: 100, target: 'tile', desc: '对目标周围 1 格内敌军造成 80 伤害', fx: { damage: 80, radius: 1 } },
      { id: 'scales', lvl: 3, name: '龙鳞护盾', cost: 90, desc: '本回合我军防御 +50%，主塔回复 120', fx: { def: .5, baseHeal: 120 } }
    ],
    ancient: [
      { id: 'rite', lvl: 2, name: '祭祀', cost: 60, desc: '立即获得 100 黄金，每队回复 10 人', fx: { gold: 100, heal: 10 } },
      { id: 'oracle', lvl: 3, name: '神谕', cost: 100, desc: '本回合攻击 +20%、防御 +20%、移动 +2', fx: { atk: .2, def: .2, move: 2 } }
    ]
  };

  function skillsOf(raceId) { return RACE_SKILLS[raceId] || []; }

  /* ---------------- 六角工具 ---------------- */
  const key = (q, r) => q + ',' + r;
  function hexDist(a, b) {
    const dq = a.q - b.q, dr = a.r - b.r;
    return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2;
  }
  function neighbors(q, r) {
    return DIRS.map(function (d) { return { q: q + d[0], r: r + d[1] }; });
  }
  function hexRound(x, y, z) {
    let rx = Math.round(x), ry = Math.round(y), rz = Math.round(z);
    const dx = Math.abs(rx - x), dy = Math.abs(ry - y), dz = Math.abs(rz - z);
    if (dx > dy && dx > dz) rx = -ry - rz;
    else if (dy > dz) ry = -rx - rz;
    else rz = -rx - ry;
    return { q: rx, r: rz };
  }
  function hexLine(a, b) {
    const n = hexDist(a, b);
    if (!n) return [{ q: a.q, r: a.r }];
    const out = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const x = a.q + (b.q - a.q) * t;
      const z = a.r + (b.r - a.r) * t;
      out.push(hexRound(x, -x - z, z));
    }
    return out;
  }

  /* ---------------- 地图 ---------------- */
  function genMap(n) {
    const map = {};
    for (let q = -RADIUS; q <= RADIUS; q++) {
      const lo = Math.max(-RADIUS, -q - RADIUS);
      const hi = Math.min(RADIUS, -q + RADIUS);
      for (let r = lo; r <= hi; r++) map[key(q, r)] = { q: q, r: r, type: 'empty' };
    }
    const rot = function (q, r) { return [q + r, -q]; };
    const seen = { '0,0': 1 };
    map['0,0'].type = 'gold';
    const list = Object.keys(map).map(function (k) { return map[k]; });
    list.forEach(function (t) {
      if (seen[key(t.q, t.r)]) return;
      const orbit = [];
      let cq = t.q, cr = t.r;
      for (let i = 0; i < 6; i++) {
        const k = key(cq, cr);
        if (!seen[k]) { seen[k] = 1; orbit.push([cq, cr]); }
        const nr = rot(cq, cr); cq = nr[0]; cr = nr[1];
      }
      const d = hexDist({ q: 0, r: 0 }, t);
      let type = 'empty';
      if (d >= 2) {
        const roll = Math.random();
        const goldP = 0.09 + (d >= 4 ? 0.05 : 0);
        const rockP = 0.13 + (d >= 4 ? 0.05 : 0);
        if (roll < goldP) type = 'gold';
        else if (roll < goldP + rockP) type = 'rock';
      }
      orbit.forEach(function (p) {
        const tile = map[key(p[0], p[1])];
        if (tile) tile.type = type;
      });
    });
    // 六个基地锚点附近保持可站立
    ANCHORS.forEach(function (a) {
      const t0 = map[key(a[0], a[1])];
      if (t0) t0.type = 'empty';
      neighbors(a[0], a[1]).forEach(function (nb) {
        const t = map[key(nb.q, nb.r)];
        if (t && t.type === 'rock') t.type = 'empty';
      });
    });
    // 保底金矿
    let golds = Object.keys(map).filter(function (k) { return map[k].type === 'gold'; });
    if (golds.length < 8) {
      Object.keys(map).forEach(function (k) {
        const t = map[k];
        if (golds.length >= 8) return;
        if (t.type === 'empty' && hexDist({ q: 0, r: 0 }, t) === 3) { t.type = 'gold'; golds.push(k); }
      });
    }
    return map;
  }

  function carveLanes(map, spots) {
    for (let i = 0; i < spots.length; i++) {
      for (let j = i + 1; j < spots.length; j++) {
        hexLine(spots[i], spots[j]).forEach(function (p) {
          const t = map[key(p.q, p.r)];
          if (t && t.type === 'rock') t.type = 'empty';
        });
      }
    }
  }

  /* ---------------- 查询 ---------------- */
  function playerById(st, id) {
    return st.players.find(function (p) { return p.id === id; }) || null;
  }
  function baseAt(st, q, r) {
    return st.players.find(function (p) { return p.alive && p.base.q === q && p.base.r === r; }) || null;
  }
  function hostile(st, a, b) {
    if (a === b) return false;
    const pa = playerById(st, a), pb = playerById(st, b);
    if (!pa || !pb) return false;
    if (st.teamMode === 'team') return pa.team !== pb.team;
    return true;
  }
  function atkOf(st, a) {
    const p = playerById(st, a.owner);
    if (!p) return 1;
    const buff = p.buff || {};
    return (p.mod.unitDmg || 1) * (1 + 0.15 * (p.armyLvl - 1)) * Math.max(.15, 1 + (buff.atk || 0));
  }
  function defOf(st, a) {
    const p = playerById(st, a.owner);
    if (!p) return 1;
    const buff = p.buff || {};
    return (p.mod.unitHp || 1) * (1 + 0.15 * (p.armyLvl - 1)) * Math.max(.15, 1 + (buff.def || 0));
  }
  function towerCost(p, type) {
    const def = TOWER_TYPES[type];
    return def ? Math.round(def.cost * (p.mod.costMul || 1)) : 0;
  }
  function armyCost(p) { return Math.round(ARMY_COST * (p.mod.costMul || 1)); }
  function baseUpCost(p) { return Math.round(BASE_UP_COST * p.baseLvl * (p.mod.costMul || 1)); }
  function armyUpCost(p) { return Math.round(ARMY_UP_COST * p.armyLvl * (p.mod.costMul || 1)); }

  /* ---------------- 建局 ---------------- */
  let uid = 0;
  function addArmy(st, p, q, r, men) {
    const total = men || (100 + (p.mod.startMen || 0));
    st.armies.push({
      id: 'a' + (++uid), owner: p.id, q: q, r: r,
      men: total, maxMen: total, wps: [], wpi: 0, slow: 0, acc: 0
    });
  }

  function spawnSpot(st, p) {
    const cands = neighbors(p.base.q, p.base.r).filter(function (nb) {
      const t = st.map[key(nb.q, nb.r)];
      if (!t || t.type === 'rock') return false;
      if (st.players.some(function (x) { return x.base.q === nb.q && x.base.r === nb.r; })) return false;
      return true;
    });
    cands.sort(function (a, b) { return hexDist(a, { q: 0, r: 0 }) - hexDist(b, { q: 0, r: 0 }); });
    const free = cands.find(function (nb) {
      return !st.armies.some(function (a) { return a.q === nb.q && a.r === nb.r; });
    });
    return free || cands[0] || { q: p.base.q, r: p.base.r };
  }

  function createGame(seats, opts) {
    uid = 0;
    const n = seats.length;
    const map = genMap(n);
    const spots = (BASE_SLOTS[n] || BASE_SLOTS[2]).map(function (i) {
      return { q: ANCHORS[i][0], r: ANCHORS[i][1] };
    });
    carveLanes(map, spots);
    const st = {
      phase: 'plan', round: 1, teamMode: opts.teamMode || 'ffa',
      endsAt: Date.now() + PLAN_SECONDS * 1000, timeLeft: PLAN_SECONDS,
      map: map, towers: [], armies: [], players: [], log: [], flash: {},
      winner: null, you: null
    };
    st.players = seats.map(function (s, i) {
      const race = RACE_BY_ID[s.race] || RACES[0];
      const mod = race.mod;
      const baseHp = Math.round(900 * (mod.baseHp || 1));
      return {
        id: s.id, name: s.name, race: race.id, raceName: race.name, glyph: race.glyph,
        color: SEAT_COLORS[i], team: opts.teamMode === 'team' ? (i % 2) : i,
        seat: i, gold: START_GOLD, ready: false, alive: true, connected: true,
        baseLvl: 1, armyLvl: 1, used: [], buff: {},
        base: { q: spots[i].q, r: spots[i].r, hp: baseHp, maxHp: baseHp },
        mod: mod
      };
    });
    st.players.forEach(function (p) {
      addArmy(st, p, p.base.q, p.base.r);
      const spot = spawnSpot(st, p);
      addArmy(st, p, spot.q, spot.r);
    });
    st.log.push('第 1 回合 · 规划阶段开始，布置你的军队与防线');
    return st;
  }

  /* ---------------- 玩家指令 ---------------- */
  function tryBuild(st, pid, type, q, r) {
    const p = playerById(st, pid);
    const def = TOWER_TYPES[type];
    if (!p || !p.alive) return '你已出局';
    if (!def) return '未知建筑';
    q = Math.round(+q); r = Math.round(+r);
    const t = st.map[key(q, r)];
    if (!t) return '地块不存在';
    if (t.type !== 'empty') return '这里不能建造';
    if (st.towers.some(function (x) { return x.q === q && x.r === r; })) return '已经有建筑了';
    if (st.players.some(function (x) { return x.base.q === q && x.base.r === r; })) return '主塔所在地';
    if (st.armies.some(function (a) { return a.q === q && a.r === r; })) return '有军队驻扎，先让它们离开';
    if (hexDist({ q: q, r: r }, p.base) > 4) return '只能建在主塔 4 格范围内';
    const cost = towerCost(p, type);
    if (p.gold < cost) return '黄金不足';
    p.gold -= cost;
    const hp = Math.round(def.hp * (p.mod.towerHp || 1));
    st.towers.push({
      id: 't' + (++uid), owner: pid, type: type, q: q, r: r,
      hp: hp, maxHp: hp
    });
    st.log.push(p.name + ' 建造了' + def.name + ' (' + q + ',' + r + ')');
    return null;
  }

  function tryBuy(st, pid) {
    const p = playerById(st, pid);
    if (!p || !p.alive) return '你已出局';
    if (st.armies.filter(function (a) { return a.owner === pid; }).length >= MAX_ARMIES) return '军队已达上限';
    const cost = armyCost(p);
    if (p.gold < cost) return '黄金不足';
    p.gold -= cost;
    const spot = spawnSpot(st, p);
    addArmy(st, p, spot.q, spot.r);
    st.log.push(p.name + ' 招募了一支新步兵队');
    return null;
  }

  function tryUpgrade(st, pid, what) {
    const p = playerById(st, pid);
    if (!p || !p.alive) return '你已出局';
    if (what === 'base') {
      if (p.baseLvl >= 4) return '主塔已满级';
      const cost = baseUpCost(p);
      if (p.gold < cost) return '黄金不足';
      p.gold -= cost;
      p.baseLvl++;
      const add = Math.round(180 * (p.mod.baseHp || 1));
      p.base.maxHp += add;
      p.base.hp += add;
      st.log.push(p.name + ' 将主塔升级至 Lv.' + p.baseLvl);
      return null;
    }
    if (what === 'army') {
      if (p.armyLvl >= 5) return '军队已满级';
      const cost = armyUpCost(p);
      if (p.gold < cost) return '黄金不足';
      p.gold -= cost;
      p.armyLvl++;
      st.log.push(p.name + ' 的军队强化至 Lv.' + p.armyLvl);
      return null;
    }
    return '未知升级';
  }

  function useSkill(st, pid, id, q, r) {
    const p = playerById(st, pid);
    if (!p || !p.alive) return '你已出局';
    if (st.phase !== 'plan') return '只能在规划阶段使用技能';
    const sk = skillsOf(p.race).find(function (x) { return x.id === id; });
    if (!sk) return '未知技能';
    if (p.baseLvl < sk.lvl) return '主塔需要 Lv.' + sk.lvl + ' 才能解锁';
    if ((p.used || []).indexOf(id) >= 0) return '本回合已经用过这个技能';
    if (p.gold < sk.cost) return '黄金不足';

    const fx = sk.fx || {};
    let tq = null, tr = null;
    if (sk.target === 'tile') {
      tq = Math.round(+q); tr = Math.round(+r);
      const t = st.map[key(tq, tr)];
      if (!t) return '目标地块不存在';
      if (fx.freeTower) {
        if (t.type !== 'empty') return '这里不能建塔';
        if (st.towers.some(function (x) { return x.q === tq && x.r === tr; })) return '这里已有建筑';
        if (st.players.some(function (x) { return x.base.q === tq && x.base.r === tr; })) return '不能建在主塔上';
        if (st.armies.some(function (a) { return a.q === tq && a.r === tr; })) return '有军队驻扎';
        if (hexDist({ q: tq, r: tr }, p.base) > 4) return '只能建在主塔 4 格范围内';
      }
    }

    p.gold -= sk.cost;
    p.used = p.used || [];
    p.used.push(id);
    p.buff = p.buff || {};
    const notes = [];

    if (fx.gold) p.gold += fx.gold;
    if (fx.heal) {
      st.armies.filter(function (a) { return a.owner === pid; }).forEach(function (a) {
        a.men = Math.min(a.maxMen, a.men + fx.heal);
      });
    }
    if (fx.spawn) {
      const spot = spawnSpot(st, p);
      addArmy(st, p, spot.q, spot.r, fx.spawn);
      notes.push('获得 ' + fx.spawn + ' 人援军');
    }
    if (fx.baseHeal) p.base.hp = Math.min(p.base.maxHp, p.base.hp + fx.baseHeal);
    if (fx.sacrifice) {
      let lost = 0;
      st.armies.filter(function (a) { return a.owner === pid; }).forEach(function (a) {
        const take = Math.min(a.men, fx.sacrifice);
        a.men -= take;
        lost += take;
      });
      st.armies = st.armies.filter(function (a) { return a.men > 0; });
      if (lost) notes.push('献祭 ' + lost + ' 人');
    }
    if (fx.atk) p.buff.atk = (p.buff.atk || 0) + fx.atk;
    if (fx.def) p.buff.def = (p.buff.def || 0) + fx.def;
    if (fx.move) p.buff.move = (p.buff.move || 0) + fx.move;
    if (fx.mine) p.buff.mine = (p.buff.mine || 0) + fx.mine;
    if (fx.tower) p.buff.tower = (p.buff.tower || 0) + fx.tower;
    if (fx.range) p.buff.range = (p.buff.range || 0) + fx.range;

    if (fx.freeTower) {
      const def = TOWER_TYPES.arrow;
      const hp = Math.round(def.hp * (p.mod.towerHp || 1));
      st.towers.push({ id: 't' + (++uid), owner: pid, type: 'arrow', q: tq, r: tr, hp: hp, maxHp: hp });
      notes.push('组装出箭塔');
    }
    if (fx.damage) {
      const radius = fx.radius || 0;
      const hit = st.armies.filter(function (a) {
        return a.men > 0 && hostile(st, a.owner, pid) && hexDist(a, { q: tq, r: tr }) <= radius;
      });
      hit.forEach(function (a) {
        a.men = Math.max(0, a.men - fx.damage);
        if (fx.slow) a.slow = 2;
        markFlash(st, a.q, a.r);
      });
      st.armies = st.armies.filter(function (a) { return a.men > 0; });
      notes.push(hit.length ? '命中 ' + hit.length + ' 支敌军' : '没有命中敌军');
    }
    if (fx.enemyAtk || fx.enemyMove) {
      st.players.forEach(function (e) {
        if (!e.alive || !hostile(st, e.id, pid)) return;
        e.buff = e.buff || {};
        if (fx.enemyAtk) e.buff.atk = (e.buff.atk || 0) - fx.enemyAtk;
        if (fx.enemyMove) e.buff.move = (e.buff.move || 0) - fx.enemyMove;
      });
      notes.push('削弱所有敌军');
    }

    st.log.push(p.name + ' 施放「' + sk.name + '」' + (notes.length ? '，' + notes.join('，') : ''));
    return null;
  }

  function applyCmd(st, pid, cmd) {
    if (!st || !cmd || !cmd.t) return '无效指令';
    const p = playerById(st, pid);
    if (!p) return '你不在本局中';
    if (cmd.t === 'ready') {
      if (st.phase !== 'plan') return null;
      p.ready = !!cmd.v;
      return null;
    }
    if (st.phase !== 'plan') return '只能在规划阶段行动';
    if (!p.alive) return '你的主塔已被摧毁';
    if (cmd.t === 'wps') {
      const a = st.armies.find(function (x) { return x.id === cmd.army; });
      if (!a || a.owner !== pid) return '这不是你的军队';
      if (!Array.isArray(cmd.wps)) return '路线无效';
      if (cmd.wps.length > MAX_WPS) return '最多 ' + MAX_WPS + ' 个路点';
      const clean = [];
      for (let i = 0; i < cmd.wps.length; i++) {
        const w = cmd.wps[i];
        if (!Array.isArray(w) || w.length < 2) return '路线无效';
        const q = Math.round(+w[0]), r = Math.round(+w[1]);
        const t = st.map[key(q, r)];
        if (!t) return '路点在地图外';
        if (t.type === 'rock') return '路点不能设在山岩上';
        if (clean.length && clean[clean.length - 1][0] === q && clean[clean.length - 1][1] === r) continue;
        clean.push([q, r]);
      }
      const spd = speedOf(st, a);
      const need = routeLen(st, a, clean);
      if (need === Infinity) return '路线被山岩或敌方主塔阻断';
      if (need > spd) return '本回合速度 ' + spd + ' 格，路线需要 ' + need + ' 格';
      a.wps = clean;
      a.wpi = 0;
      return null;
    }
    if (cmd.t === 'build') return tryBuild(st, pid, cmd.btype, cmd.q, cmd.r);
    if (cmd.t === 'buy') return tryBuy(st, pid);
    if (cmd.t === 'upgrade') return tryUpgrade(st, pid, cmd.what);
    if (cmd.t === 'skill') return useSkill(st, pid, cmd.id, cmd.q, cmd.r);
    return '未知指令';
  }

  /* ---------------- 寻路 ---------------- */
  function bfsPath(st, from, to, ownerId) {
    if (from.q === to.q && from.r === to.r) return [];
    const startK = key(from.q, from.r);
    const queue = [{ q: from.q, r: from.r }];
    const came = {}; came[startK] = null;
    let found = false;
    while (queue.length) {
      const cur = queue.shift();
      if (cur.q === to.q && cur.r === to.r) { found = true; break; }
      for (let i = 0; i < DIRS.length; i++) {
        const nq = cur.q + DIRS[i][0], nr = cur.r + DIRS[i][1], nk = key(nq, nr);
        if (came[nk] !== undefined) continue;
        const t = st.map[nk];
        if (!t || t.type === 'rock') continue;
        const eb = baseAt(st, nq, nr);
        if (eb && eb.id !== ownerId) continue;
        came[nk] = key(cur.q, cur.r);
        queue.push({ q: nq, r: nr });
      }
    }
    if (!found) return null;
    const path = [];
    let k = key(to.q, to.r);
    while (k) {
      const parts = k.split(',');
      path.push({ q: +parts[0], r: +parts[1] });
      k = came[k];
    }
    return path.reverse();
  }

  function markFlash(st, q, r) {
    st.flash[key(q, r)] = Date.now() + 800;
  }

  /* 本回合可移动格数：种族速度 + 技能加成，冰塔减速减半 */
  function speedOf(st, a) {
    const p = playerById(st, a.owner);
    if (!p) return 3;
    let s = (p.mod.spd || 3) + ((p.buff && p.buff.move) || 0);
    if (a.slow > 0) s = Math.floor(s / 2);
    return Math.max(1, s);
  }

  /* 规划路线总长度（按实际可走路径计算） */
  function routeLen(st, a, wps) {
    const list = wps || a.wps || [];
    let from = { q: a.q, r: a.r };
    let total = 0;
    for (let i = 0; i < list.length; i++) {
      const to = { q: list[i][0], r: list[i][1] };
      if (from.q === to.q && from.r === to.r) continue;
      const path = bfsPath(st, from, to, a.owner);
      if (!path) return Infinity;
      total += path.length - 1;
      from = to;
    }
    return total;
  }

  function moveArmies(st) {
    const halt = {};
    st.armies.forEach(function (a) { a.animPath = [[a.q, a.r]]; });
    st.armies.forEach(function (a) {
      const p = playerById(st, a.owner);
      if (!p || !p.alive || !a.wps.length || halt[a.id]) return;
      let steps = speedOf(st, a);
      let guard = 0;
      while (steps > 0 && guard++ < 64 && a.wps.length) {
        const wp = a.wps[a.wpi];
        if (!wp) { a.wps = []; a.wpi = 0; break; }
        const target = { q: wp[0], r: wp[1] };
        if (a.q === target.q && a.r === target.r) {
          if (a.wpi >= a.wps.length - 1) { a.wps = []; a.wpi = 0; break; }
          a.wpi++;
          continue;
        }
        const path = bfsPath(st, a, target, a.owner);
        if (!path || path.length < 2) { a.wps = []; a.wpi = 0; break; }
        const next = path[1];
        a.q = next.q;
        a.r = next.r;
        a.animPath.push([a.q, a.r]);
        steps--;
        /* 抵达路点：最后一个路点到达后原地驻守，不循环巡逻 */
        if (a.q === target.q && a.r === target.r) {
          if (a.wpi >= a.wps.length - 1) { a.wps = []; a.wpi = 0; break; }
          a.wpi++;
        }
        /* 撞上敌军：双方立即停下，进入交战 */
        const foe = st.armies.find(function (o) {
          return o !== a && o.men > 0 && o.q === a.q && o.r === a.r && hostile(st, o.owner, a.owner);
        });
        if (foe) { halt[a.id] = true; halt[foe.id] = true; break; }
        /* 贴住敌方防御塔或主塔：停下开打 */
        const touching = st.players.some(function (tp) {
          return tp.alive && hostile(st, tp.id, a.owner) && hexDist(a, tp.base) === 1;
        }) || st.towers.some(function (t) {
          const tp = playerById(st, t.owner);
          return tp && tp.alive && hostile(st, t.owner, a.owner) && hexDist(a, t) === 1;
        });
        if (touching) { halt[a.id] = true; break; }
      }
      if (a.slow > 0) a.slow--;
    });
  }

  /* ---------------- 结算 ---------------- */
  function resolveCombat(st, events) {
    const groups = {};
    st.armies.forEach(function (a) {
      if (a.men <= 0) return;
      const k = key(a.q, a.r);
      (groups[k] = groups[k] || []).push(a);
    });
    Object.keys(groups).forEach(function (k) {
      const list = groups[k];
      if (list.length < 2) return;
      const owners = [];
      list.forEach(function (a) { if (owners.indexOf(a.owner) < 0) owners.push(a.owner); });
      let hasFight = false;
      owners.forEach(function (o1) {
        owners.forEach(function (o2) { if (hostile(st, o1, o2)) hasFight = true; });
      });
      if (!hasFight) return;
      markFlash(st, list[0].q, list[0].r);
      const before = {};
      list.forEach(function (a) { before[a.id] = a.men; });

      owners.forEach(function (o) {
        const mine = list.filter(function (a) { return a.owner === o && a.men > 0; });
        if (!mine.length) return;
        let foePower = 0;
        list.forEach(function (a) {
          if (a.owner !== o && a.men > 0 && hostile(st, a.owner, o)) foePower += a.men * atkOf(st, a);
        });
        if (!foePower) return;
        const def = Math.max(.5, defOf(st, mine[0]));
        const loss = Math.round(foePower * 0.16 / def);
        if (loss <= 0) return;
        const totalMen = mine.reduce(function (s, a) { return s + a.men; }, 0) || 1;
        let dealt = 0;
        mine.forEach(function (a) {
          const take = Math.min(a.men, Math.round(loss * a.men / totalMen));
          a.men -= take; dealt += take;
        });
        const p = playerById(st, o);
        if (dealt > 0 && p) events.push(p.name + ' 的部队在 (' + k + ') 交战，损失 ' + dealt + ' 人');
      });

      let deaths = 0;
      const dead = list.filter(function (a) { return a.men <= 0; });
      dead.forEach(function (a) {
        deaths++;
        const p = playerById(st, a.owner);
        events.push((p ? p.name : '?') + ' 的一支军队被歼灭');
      });
      if (dead.length) st.armies = st.armies.filter(function (a) { return dead.indexOf(a) < 0; });

      if (deaths > 0) {
        owners.forEach(function (o) {
          const hasFoe = owners.some(function (x) { return hostile(st, x, o); });
          const p = playerById(st, o);
          if (hasFoe && p) p.gold += Math.round(10 * (p.mod.lootMul || 1));
        });
      }
      // 幸存者重新计算也无意义，战报保持简洁
      Object.keys(before).forEach(function () { });
    });
  }

  function towersFire(st, events) {
    const shooters = [];
    st.players.forEach(function (p) {
      if (!p.alive) return;
      const buff = p.buff || {};
      shooters.push({
        owner: p.id, q: p.base.q, r: p.base.r,
        dmg: 9 * p.baseLvl * (p.mod.towerDmg || 1) * (1 + (buff.tower || 0)),
        range: 2 + (p.baseLvl >= 3 ? 1 : 0) + (buff.range || 0),
        base: true
      });
    });
    st.towers.forEach(function (t) {
      const p = playerById(st, t.owner);
      const def = TOWER_TYPES[t.type];
      if (!p || !p.alive || !def || !def.dmg) return;
      const buff = p.buff || {};
      shooters.push({
        owner: t.owner, q: t.q, r: t.r,
        dmg: def.dmg * (p.mod.towerDmg || 1) * (1 + (buff.tower || 0)),
        range: def.range + (p.mod.towerRange || 0) + (buff.range || 0),
        slow: !!def.slow, base: false
      });
    });
    shooters.forEach(function (s) {
      const targets = st.armies.filter(function (a) {
        return a.men > 0 && hostile(st, a.owner, s.owner) && hexDist(a, s) <= s.range;
      });
      if (!targets.length) return;
      targets.sort(function (a, b) { return a.men - b.men; });
      const t = targets[0];
      const kills = Math.max(1, Math.round(s.dmg / Math.max(.5, defOf(st, t))));
      t.men = Math.max(0, t.men - kills);
      if (s.slow) t.slow = 2;
      markFlash(st, t.q, t.r);
      if (t.men <= 0) {
        st.armies = st.armies.filter(function (x) { return x !== t; });
        const p = playerById(st, s.owner);
        events.push((p ? p.name : '?') + ' 的' + (s.base ? '主塔' : '防御塔') + '击溃了一支敌军');
      }
    });
  }

  function destroyPlayer(st, p, killerId, events) {
    p.alive = false;
    p.base.hp = 0;
    p.ready = false;
    st.armies = st.armies.filter(function (a) { return a.owner !== p.id; });
    st.towers = st.towers.filter(function (t) { return t.owner !== p.id; });
    const k = playerById(st, killerId);
    events.push(p.name + ' 的主塔倒塌' + (k ? '，' + k.name + ' 完成击杀' : ''));
  }

  function resolveSiege(st, events) {
    st.armies.slice().forEach(function (a) {
      if (a.men <= 0) return;
      const p = playerById(st, a.owner);
      if (!p || !p.alive) return;
      st.players.slice().forEach(function (tp) {
        if (!tp.alive || !hostile(st, tp.id, a.owner)) return;
        if (hexDist(a, tp.base) !== 1) return;
        const dmg = Math.round(a.men * atkOf(st, a) * 0.9);
        tp.base.hp = Math.max(0, tp.base.hp - dmg);
        markFlash(st, tp.base.q, tp.base.r);
        events.push(p.name + ' 的军队冲击 ' + tp.name + ' 的主塔，造成 ' + dmg + ' 伤害');
        if (tp.base.hp <= 0) destroyPlayer(st, tp, a.owner, events);
      });
      st.towers.slice().forEach(function (t) {
        const tp = playerById(st, t.owner);
        if (!tp || !tp.alive || !hostile(st, t.owner, a.owner)) return;
        if (hexDist(a, t) !== 1) return;
        const dmg = Math.round(a.men * atkOf(st, a) * 0.6);
        t.hp -= dmg;
        markFlash(st, t.q, t.r);
        if (t.hp <= 0) {
          events.push(p.name + ' 拆掉了 ' + tp.name + ' 的' + TOWER_TYPES[t.type].name);
          st.towers = st.towers.filter(function (x) { return x !== t; });
        }
      });
    });
  }

  function collectEconomy(st, events) {
    const mined = {};
    st.armies.forEach(function (a) {
      const p = playerById(st, a.owner);
      if (!p || !p.alive) return;
      const t = st.map[key(a.q, a.r)];
      if (!t || t.type !== 'gold') return;
      const g = Math.round(MINE_INCOME * (p.mod.goldMul || 1) * (p.mod.mineMul || 1)) + ((p.buff && p.buff.mine) || 0);
      p.gold += g;
      mined[p.id] = (mined[p.id] || 0) + g;
    });
    Object.keys(mined).forEach(function (id) {
      const p = playerById(st, id);
      if (p) events.push(p.name + ' 的矿队收入 +' + mined[id] + ' 黄金');
    });
    st.players.forEach(function (p) {
      if (!p.alive) return;
      let inc = BASE_INCOME * (p.mod.goldMul || 1);
      st.towers.forEach(function (t) {
        const def = TOWER_TYPES[t.type];
        if (t.owner === p.id && def && def.income) inc += def.income;
      });
      p.gold += Math.round(inc);
    });
  }

  function checkVictory(st) {
    if (st.phase === 'over') return;
    const alive = st.players.filter(function (p) { return p.alive; });
    let winners = null;
    if (st.teamMode === 'team') {
      const teams = [];
      alive.forEach(function (p) { if (teams.indexOf(p.team) < 0) teams.push(p.team); });
      if (teams.length <= 1) winners = alive.map(function (p) { return p.id; });
    } else if (alive.length <= 1) {
      winners = alive.map(function (p) { return p.id; });
    }
    if (winners) {
      st.phase = 'over';
      st.winner = winners;
      st.endsAt = Date.now();
      st.players.forEach(function (p) { p.ready = false; });
      const names = alive.map(function (p) { return p.name; }).join('、');
      st.log.push(winners.length ? '对局结束：' + names + ' 获胜' : '同归于尽，无人获胜');
    }
  }

  function resolveRound(st) {
    const events = [];
    moveArmies(st);
    resolveCombat(st, events);
    towersFire(st, events);
    resolveSiege(st, events);
    collectEconomy(st, events);
    // 技能增益只持续本回合，结算后清空
    st.players.forEach(function (p) { p.buff = {}; });
    checkVictory(st);
    if (st.phase !== 'over') {
      st.round++;
      st.phase = 'plan';
      st.players.forEach(function (p) { p.ready = false; p.used = []; });
      st.endsAt = Date.now() + PLAN_SECONDS * 1000;
      st.timeLeft = PLAN_SECONDS;
      events.push('第 ' + st.round + ' 回合 · 规划阶段开始');
    }
    events.forEach(function (e) { st.log.push(e); });
    if (st.log.length > 50) st.log = st.log.slice(st.log.length - 50);
    // 清掉过期闪光标记
    const now = Date.now();
    Object.keys(st.flash).forEach(function (k) { if (st.flash[k] < now) delete st.flash[k]; });
  }

  /* ---------------- 简单 AI ---------------- */
  function pickBuildSpot(st, p) {
    const spots = [];
    Object.keys(st.map).forEach(function (k) {
      const t = st.map[k];
      if (t.type !== 'empty') return;
      if (hexDist(t, p.base) < 2 || hexDist(t, p.base) > 3) return;
      if (st.towers.some(function (x) { return x.q === t.q && x.r === t.r; })) return;
      if (st.armies.some(function (a) { return a.q === t.q && a.r === t.r; })) return;
      spots.push(t);
    });
    spots.sort(function (a, b) { return hexDist(a, { q: 0, r: 0 }) - hexDist(b, { q: 0, r: 0 }); });
    return spots[0] || null;
  }

  function nearestTile(st, from, type) {
    let best = null, bd = 99;
    Object.keys(st.map).forEach(function (k) {
      const t = st.map[k];
      if (t.type !== type) return;
      const d = hexDist(from, t);
      if (d < bd) { bd = d; best = t; }
    });
    return best;
  }

  function aiTakeTurn(st, pid) {
    const p = playerById(st, pid);
    if (!p || !p.alive || st.phase !== 'plan') return;
    if (st.towers.filter(function (t) { return t.owner === pid; }).length < 2) {
      const needs = ['arrow', 'arrow'];
      const spot = pickBuildSpot(st, p);
      if (spot && p.gold >= towerCost(p, needs[0])) {
        applyCmd(st, pid, { t: 'build', btype: needs[0], q: spot.q, r: spot.r });
      }
    }
    if (st.armies.filter(function (a) { return a.owner === pid; }).length < 3 && p.gold >= armyCost(p)) {
      applyCmd(st, pid, { t: 'buy' });
    }
    if (p.baseLvl < 3 && p.gold >= baseUpCost(p)) applyCmd(st, pid, { t: 'upgrade', what: 'base' });
    else if (p.gold >= armyUpCost(p)) applyCmd(st, pid, { t: 'upgrade', what: 'army' });
    // AI 会使用无需选点的种族技能
    skillsOf(p.race).forEach(function (sk) {
      if (sk.target) return;
      if (p.baseLvl >= sk.lvl && p.gold >= sk.cost && (p.used || []).indexOf(sk.id) < 0) {
        useSkill(st, pid, sk.id);
      }
    });

    const enemy = st.players.find(function (x) { return x.alive && hostile(st, x.id, pid); });
    st.armies.filter(function (a) { return a.owner === pid; }).slice(0, 3).forEach(function (a) {
      const cands = [];
      const gold = nearestTile(st, a, 'gold');
      if (gold && Math.random() < .75) cands.push([gold.q, gold.r]);
      if (enemy) {
        const adjacent = neighbors(enemy.base.q, enemy.base.r).filter(function (nb) {
          const t = st.map[key(nb.q, nb.r)];
          return t && t.type !== 'rock';
        }).sort(function (x, y) { return hexDist(x, a) - hexDist(y, a); })[0];
        if (adjacent) cands.push([adjacent.q, adjacent.r]);
      }
      const wps = [];
      const spd = speedOf(st, a);
      cands.forEach(function (w) {
        if (routeLen(st, a, wps.concat([w])) <= spd) wps.push(w);
      });
      if (wps.length) applyCmd(st, pid, { t: 'wps', army: a.id, wps: wps });
    });
    p.ready = true;
  }

  /* ---------------- 共享状态 ---------------- */
  HW.G = HW.G || {
    mode: null, myId: null, state: null, lobby: null, you: null,
    race: 'human', name: '', roomCode: '', screen: 'lobby',
    selArmy: null, buildType: null, skillTarget: null, hover: null,
    clock: null, aiTimer: null, readyAt: 0, lastSec: -1, overShown: false
  };

  HW.C = {
    RADIUS: RADIUS, PLAN_SECONDS: PLAN_SECONDS, START_GOLD: START_GOLD,
    ARMY_COST: ARMY_COST, MAX_ARMIES: MAX_ARMIES, MAX_WPS: MAX_WPS,
    SEAT_COLORS: SEAT_COLORS, RACES: RACES, RACE_BY_ID: RACE_BY_ID,
    TOWER_TYPES: TOWER_TYPES, RACE_SKILLS: RACE_SKILLS, skillsOf: skillsOf,
    key: key, hexDist: hexDist, neighbors: neighbors, hexLine: hexLine,
    playerById: playerById, baseAt: baseAt, hostile: hostile,
    speedOf: speedOf, routeLen: routeLen,
    atkOf: atkOf, defOf: defOf,
    towerCost: towerCost, armyCost: armyCost, baseUpCost: baseUpCost, armyUpCost: armyUpCost,
    createGame: createGame, applyCmd: applyCmd, resolveRound: resolveRound,
    aiTakeTurn: aiTakeTurn, checkVictory: checkVictory
  };
})(window.HW = window.HW || {});
