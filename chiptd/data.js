/* =========================================================
   数据层：5 世界 × 100 关 = 500 关
   225 炮塔 / 36 装置 / 100 种芯片 / 240 普通怪 / 38 精英 / 12 BOSS
   ========================================================= */

const CELL = 48;
const COLS = 20;
const ROWS = 12;

const RARITY_ORDER = ['common', 'rare', 'epic', 'legendary', 'mythic'];

/* 稀有度权重：普通 54.75% / 稀有 30% / 史诗 12% / 传奇 3% / 神话 0.25% */
const RARITY = {
  common:    { name: '普通', color: '#a8b3c4', price: 20,    weight: 54.75 },
  rare:      { name: '稀有', color: '#3ea6ff', price: 100,   weight: 30 },
  epic:      { name: '史诗', color: '#b45cff', price: 500,   weight: 12 },
  legendary: { name: '传奇', color: '#ffb81c', price: 2500,  weight: 3 },
  mythic:    { name: '神话', color: '#ff3b6b', price: 12500, weight: 0.25 }
};

/* 怪物不用稀有度，改用难度标签 */
const DIFFICULTIES = [
  { name: '普通', color: '#a8b3c4' },
  { name: '进阶', color: '#7ec850' },
  { name: '困难', color: '#3ea6ff' },
  { name: '凶险', color: '#8f7bff' },
  { name: '噩梦', color: '#ff9f43' },
  { name: '地狱', color: '#ff4d6d' },
  { name: '炼狱', color: '#ff3b6b' },
  { name: '终焉', color: '#c07bff' }
];

/* ================= 元素相克 =================
   strong 指向被本元素克制的元素，克制时伤害 ×1.3，被克 ×0.8。
   新元素：重甲 / 爆闪 / 机械母巢 / 风 / 水 / 金 */
const ELEMENTS = {
  none:  { name: '物理',     color: '#9aa7b8', strong: null, effect: '没有元素加成。' },
  fire:  { name: '火焰',     color: '#ff7043', strong: 'ice', effect: '攻击附加灼烧。' },
  ice:   { name: '冰霜',     color: '#7fd8ff', strong: 'shock', effect: '攻击使敌人减速。' },
  shock: { name: '电磁',     color: '#c07bff', strong: 'poison', effect: '攻击附加触电与短暂麻痹。' },
  poison:{ name: '毒液',     color: '#74e36a', strong: 'fire', effect: '攻击附加持续毒伤。' },
  sonic: { name: '音波',     color: '#57cfff', strong: 'void', effect: '声波覆盖范围内全部敌人。' },
  void:  { name: '虚空',     color: '#9a6bff', strong: 'holy', effect: '攻击附加虚空侵蚀。' },
  holy:  { name: '神圣',     color: '#ffe08a', strong: 'sonic', effect: '攻击并修复范围内装置。' },
  armor: { name: '重甲',     color: '#b9c4d2', strong: 'wind', effect: '攻击有 22% 几率击晕目标 0.45 秒。' },
  flash: { name: '爆闪',     color: '#fff36b', strong: 'metal', effect: '攻击使目标致盲 1.5 秒并短暂眩晕。' },
  mech:  { name: '机械母巢', color: '#6fe3c4', strong: null, effect: '特殊的母巢属性：不克制任何属性，只周期放出无人机与 TNT 自爆机器人。' },
  wind:  { name: '风',       color: '#8ff0c8', strong: 'flash', effect: '攻击将目标沿路径击退。' },
  water: { name: '水',       color: '#4aa8ff', strong: 'fire', effect: '克制火焰，攻击附带轻微减速。' },
  metal: { name: '金',       color: '#ffd75e', strong: 'armor', effect: '攻击附加破甲与流血。' }
};
const SHAPE_ELEMENT = {
  arrow: 'none', bolt: 'armor', blade: 'wind', sniper: 'metal',
  cannon: 'fire', missile: 'fire', magma: 'fire', frost: 'ice',
  laser: 'flash', lightning: 'shock', poison: 'poison', sonic: 'sonic',
  void: 'void', holy: 'holy', tide: 'water'
};
const ENEMY_ELEMENT = {
  goblin: 'none', orc: 'none', golem: 'armor', ram: 'mech', knight: 'metal',
  warlord: 'armor', skeleton: 'poison', spider: 'poison', wolf: 'wind',
  mage: 'fire', tyrant: 'fire', banshee: 'sonic', saboteur: 'shock',
  bat: 'void', wraith: 'void', abyss: 'void',
  wyvern: 'wind', eye: 'flash'
};

/* 能否攻击空中目标：近战、炮击与地面法术无法对空 */
const SHAPE_ANTI_AIR = {
  arrow: true, bolt: true, frost: true, laser: true, lightning: true,
  missile: true, sniper: true, sonic: true, void: true, holy: true,
  blade: false, cannon: false, poison: false, magma: false, tide: false
};

/* 图鉴「元素」页使用的列表 */
const ELEMENT_LIST = Object.keys(ELEMENTS).filter(k => k !== 'none')
  .map(k => Object.assign({ key: k, kind: 'element' }, ELEMENTS[k]));

/* 多元素炮塔可追加的元素池 */
const TOWER_EXTRA_ELEMENTS = ['fire', 'ice', 'shock', 'poison', 'sonic', 'void', 'holy', 'wind', 'water', 'metal', 'armor', 'flash'];

/* ================= 世界 ================= */
const WORLDS = [
  {
    id: 'jade', name: '翡翠边境', sub: 'WORLD 1 · 1 - 100',
    theme: { g1: '#1d2a22', g2: '#18231c', g3: '#22322a', p1: '#413425', p2: '#4b3d2b', edge: 'rgba(24,32,26,0.9)', accent: '#7ec850' }
  },
  {
    id: 'iron', name: '熔铁荒漠', sub: 'WORLD 2 · 101 - 200',
    theme: { g1: '#2b241c', g2: '#241e17', g3: '#33291d', p1: '#4a3324', p2: '#573c27', edge: 'rgba(38,28,20,0.9)', accent: '#ff9f43' }
  },
  {
    id: 'frost', name: '霜寂冰原', sub: 'WORLD 3 · 201 - 300',
    theme: { g1: '#1b2733', g2: '#17222d', g3: '#213040', p1: '#334455', p2: '#3d5062', edge: 'rgba(22,32,42,0.9)', accent: '#7fe0ff' }
  },
  {
    id: 'void', name: '虚空深渊', sub: 'WORLD 4 · 301 - 400',
    theme: { g1: '#221a2b', g2: '#1c1524', g3: '#2b2035', p1: '#3a2a44', p2: '#463253', edge: 'rgba(30,22,38,0.9)', accent: '#c07bff' }
  },
  {
    id: 'star', name: '星陨神域', sub: 'WORLD 5 · 401 - 500',
    theme: { g1: '#242016', g2: '#1e1a12', g3: '#2e2919', p1: '#4a3f22', p2: '#584a28', edge: 'rgba(40,34,18,0.9)', accent: '#ffd75e' }
  }
];

/* ================= 炮塔技能（史诗+ 自动/被动） ================= */
const TOWER_SKILLS = {
  arrow:     { name: '穿云箭',   type: 'auto',    cd: 8,  desc: '每 8 秒射出穿透箭，命中多个敌人' },
  bolt:      { name: '破城',     type: 'passive', desc: '对带护甲目标伤害 +35%' },
  blade:     { name: '旋风斩',   type: 'auto',    cd: 6,  desc: '每 6 秒对周围敌人造成 130% 伤害' },
  frost:     { name: '绝对零度', type: 'auto',    cd: 9,  desc: '每 9 秒冻结范围内敌人 1.2 秒' },
  cannon:    { name: '燃烧弹',   type: 'auto',    cd: 7,  desc: '每 7 秒发射燃烧弹，附加 4 秒灼烧' },
  laser:     { name: '过载',     type: 'auto',    cd: 6,  desc: '每 6 秒下一束激光造成 300% 伤害' },
  poison:    { name: '瘟疫',     type: 'passive', desc: '毒伤可叠加 3 层' },
  lightning: { name: '雷暴',     type: 'auto',    cd: 8,  desc: '每 8 秒对 3 个敌人落雷' },
  missile:   { name: '弹幕',     type: 'auto',    cd: 9,  desc: '每 9 秒齐射 5 枚火箭' },
  sonic:     { name: '共振',     type: 'passive', desc: '减速效果提升至 55%' },
  sniper:    { name: '斩首',     type: 'passive', desc: '对生命低于 30% 的敌人必定暴击' },
  magma:     { name: '地火',     type: 'auto',    cd: 10, desc: '每 10 秒在路径上喷发熔岩' },
  void:      { name: '吞噬',     type: 'auto',    cd: 11, desc: '每 11 秒吞噬目标 15% 当前生命' },
  holy:      { name: '神圣壁垒', type: 'passive', desc: '范围内装置修复量 +60%' },
  tide:      { name: '潮涌',     type: 'auto',    cd: 8,  desc: '每 8 秒掀起潮浪，击退并减速路径上的敌人' }
};

/* ================= 炮塔：15 形状 × 15 = 225 =================
   每个形状固定 6 普通 / 4 稀有 / 3 史诗 / 1 传奇 / 1 神话，
   序号越大越强；史诗及以上附带该形状的专属技能。 */
const TOWER_RARITY_PLAN = [
  { rarity: 'common',    count: 6, mul: 1.0,  tier: 1 },
  { rarity: 'rare',      count: 4, mul: 1.22, tier: 2 },
  { rarity: 'epic',      count: 3, mul: 1.5,  tier: 5 },
  { rarity: 'legendary', count: 1, mul: 1.85, tier: 7 },
  { rarity: 'mythic',    count: 1, mul: 2.2,  tier: 8 }
];

const TOWER_RARITY_FLAVOR = {
  common: '　量产型防线单位。',
  rare: '　结构与精度都经过改良。',
  epic: '　已经觉醒专属战技。',
  legendary: '　传说中才会出现的战争造物。',
  mythic: '　足以改写整场战局的存在。'
};

const TOWER_FAMILIES = [
  { id: 'arrow', name: '箭塔', shape: 'arrow', cost: 60, dmg: 28, rate: 1.2, range: 2.6, hp: 90, desc: '廉价的速射箭塔，前期主力输出。',
    names: ['松风哨站', '鹰翎瞭望台', '三棱穿杨', '破甲弩机', '疾风箭幕', '落羽烽燧', '穿云猎场', '鹰眼望楼', '连珠箭匣', '裂空矢阵', '追星箭雨', '千步穿魂', '鸣镝之巢', '天穹箭瀑', '弑月长弓'] },
  { id: 'bolt', name: '重弩', shape: 'bolt', cost: 90, dmg: 34, rate: 0.6, range: 3.2, hp: 85, desc: '慢速重弩，单发伤害高。',
    names: ['榆木弩台', '铁骨弩架', '绞盘强弩', '破城槌弩', '裂甲巨弩', '雷霆弩机', '陨星投矛', '攻城蝎弩', '贯石连弩', '龙脊弩车', '山崩弩阵', '碎岳投枪', '猎龙巨弩', '暴风弩潮', '天罚弩座'] },
  { id: 'blade', name: '旋刃塔', shape: 'blade', cost: 110, dmg: 22, rate: 1.0, range: 2.2, hp: 100, splash: 0.6, desc: '旋转飞刃，命中后小范围溅射。',
    names: ['飞刃回廊', '双刃旋阁', '刃轮工坊', '割喉锯盘', '裂空刃阵', '风暴刃旋', '千刃绞盘', '赤月轮舞', '断头刑台', '荆棘轮锯', '旋风刑架', '碎骨磨盘', '万刃风巢', '灭世刃轮', '归墟锯齿'] },
  { id: 'frost', name: '冰霜塔', shape: 'frost', cost: 200, dmg: 12, rate: 1.0, range: 2.5, hp: 95, slow: 0.35, desc: '寒气减速命中的敌人。',
    names: ['寒露凝霜', '冰晶温室', '霜华回廊', '冰锥陷阱', '极寒冰狱', '霜爆之环', '绝对零度', '永冻王座', '凛冬祭坛', '冰封穹顶', '碎冰风暴', '白霜囚笼', '寒潮发生器', '极地冰核', '万年玄冰'] },
  { id: 'cannon', name: '火炮', shape: 'cannon', cost: 260, dmg: 48, rate: 0.55, range: 2.8, hp: 110, splash: 0.9, desc: '炮弹落点范围溅射，清理密集怪群。',
    names: ['土炮掩体', '黄铜炮台', '榴弹抛射', '攻城臼炮', '燃烧弹仓', '爆裂重炮', '熔火巨炮', '天崩炮', '硝烟堡垒', '轰鸣炮阵', '炼狱迫击', '雷霆加农', '火山炮口', '陨石发射井', '末日炮座'] },
  { id: 'laser', name: '棱镜塔', shape: 'laser', cost: 300, dmg: 18, rate: 2.2, range: 2.8, hp: 90, desc: '高频棱镜射线，攻速极快。',
    names: ['微光棱镜', '聚光晶簇', '激光刻刀', '棱镜回廊', '聚能晶柱', '过载棱镜', '裂空射线', '湮灭光束', '恒星之眼', '光子洪流', '视界灼线', '炽白审判', '极光矩阵', '戴森球', '伽马熔炉'] },
  { id: 'poison', name: '毒气塔', shape: 'poison', cost: 320, dmg: 9, rate: 1.2, range: 2.6, hp: 115, dot: 14, desc: '毒雾持续腐蚀敌人。',
    names: ['毒雾沼泽', '毒液喷口', '腐蚀菌床', '瘟疫祭坛', '剧毒喷吐', '腐骨瘴气', '腐蚀之潮', '瘟疫之源', '万毒王座', '蝎尾毒池', '绿脓孢子', '溃烂之息', '瘴母孵巢', '九头蛇毒腺', '终末毒云'] },
  { id: 'lightning', name: '闪电塔', shape: 'lightning', cost: 340, dmg: 34, rate: 0.9, range: 3.0, hp: 120, chain: 3, desc: '闪电在多个敌人之间连锁跳跃。',
    names: ['电击线圈', '闪电导柱', '连锁电弧', '雷云收集器', '静电发生器', '惊雷阵', '万雷天牢', '雷神之怒', '特斯拉线圈', '紫电回响', '风暴之核', '雷鸣审判', '球形闪电', '天劫引雷针', '湮雷主宰'] },
  { id: 'missile', name: '火箭巢', shape: 'missile', cost: 420, dmg: 70, rate: 0.5, range: 3.6, hp: 100, splash: 1.0, desc: '齐射火箭，大范围爆炸伤害。',
    names: ['火箭发射架', '双联火箭巢', '齐射火箭排', '弹幕发射器', '蜂群导弹', '地毯轰炸', '天罚导弹井', '巡航猎手', '集束火箭', '高爆箭雨', '卫星投弹', '洲际火雨', '轨道炮击', '千机编队', '天穹火狱'] },
  { id: 'sonic', name: '音波塔', shape: 'sonic', cost: 460, dmg: 26, rate: 1.1, range: 3.2, hp: 105, slow: 0.3, desc: '音波震荡，减速并穿透敌人。',
    names: ['音叉阵', '音波哨', '震荡鼓', '共鸣腔', '音爆发生器', '次声波舱', '共振废墟', '寂灭之音', '法拉第笼', '白噪风暴', '超声波洗地', '音障爆裂', '谐波熔炉', '万籁俱寂', '创世回响'] },
  { id: 'sniper', name: '狙击塔', shape: 'sniper', cost: 700, dmg: 200, rate: 0.35, range: 6.0, hp: 100, ignoreArmor: true, desc: '超远射程，无视护甲。',
    names: ['猎手枪座', '长管狙击', '穿甲狙击', '斩首者', '暗影狙杀', '千里追魂', '死神之瞳', '鹰眼测距仪', '无声刺客', '弹道计算器', '破晓枪声', '一枪入魂', '归零狙击', '因果狙击', '天外一击'] },
  { id: 'magma', name: '熔岩塔', shape: 'magma', cost: 760, dmg: 95, rate: 0.5, range: 3.2, hp: 145, splash: 1.2, dot: 20, desc: '熔岩弹溅射并持续燃烧。',
    names: ['火石堆', '熔岩池', '岩浆喷口', '火山口', '地火祭坛', '熔核反应堆', '炼狱火山', '灭世熔炉', '玄武岩炮', '炽岩裂谷', '熔金瀑布', '地心之怒', '黑曜熔炉', '岩浆之王', '星球熔心'] },
  { id: 'void', name: '虚空塔', shape: 'void', cost: 900, dmg: 150, rate: 0.9, range: 3.4, hp: 170, ignoreArmor: true, chain: 2, desc: '虚空射线无视护甲并穿透连锁。',
    names: ['虚空裂隙', '裂隙之眼', '吞噬漩涡', '深渊喉舌', '虚空低语', '湮灭之眼', '万象归墟', '虚空终局', '熵增囚笼', '奇点之影', '反向重力', '次元裂口', '群星坟场', '永夜之门', '虚无主宰'] },
  { id: 'holy', name: '圣光塔', shape: 'holy', cost: 980, dmg: 240, rate: 0.65, range: 3.8, hp: 160, heal: 18, desc: '圣光重创敌人并修复范围内装置。',
    names: ['圣光祷告', '曜光圣坛', '审判之柱', '神圣壁垒', '圣裁之光', '天启圣殿', '神罚之座', '救赎圣像', '晨曦大教堂', '白金权杖', '圣痕审判庭', '天使长号角', '圣火祭坛', '创世圣言', '万神之冕'] },
  { id: 'tide', name: '潮汐塔', shape: 'tide', cost: 280, dmg: 26, rate: 1.05, range: 2.7, hp: 110, slow: 0.22, desc: '潮汐水压压制敌人，克制火焰属性。',
    names: ['潮汐回廊', '涌泉哨塔', '深澜之眼', '汐纹喷口', '寒潮之喉', '碧波漩涡', '怒涛之柱', '归墟潮眼', '海啸发生器', '万钧水压', '潮汐王座', '漩涡深渊', '蓝洞回响', '海神裁决', '淹没之城'] }
];

const TOWERS = [];
TOWER_FAMILIES.forEach(f => {
  let k = 0;
  TOWER_RARITY_PLAN.forEach((plan, pi) => {
    for (let c = 0; c < plan.count; c++, k++) {
      /* 基础造价同样压缩到窄区间，让 210 座塔的造价集中在 60~150 */
      const baseCost = 60 + (f.cost - 60) * 0.05;
      const primary = SHAPE_ELEMENT[f.shape] || 'none';
      const elements = primary === 'none' ? [] : [primary];
      const addExtra = (seed) => {
        for (let i = 0; i < TOWER_EXTRA_ELEMENTS.length; i++) {
          const key = TOWER_EXTRA_ELEMENTS[(seed + i) % TOWER_EXTRA_ELEMENTS.length];
          if (!elements.includes(key)) { elements.push(key); return; }
        }
      };
      /* 稀有及以上附带额外元素，稀有 2 种、史诗及以上 3 种 */
      if (pi >= 1) addExtra(k * 3 + pi * 5);
      if (pi >= 2) addExtra(k * 5 + pi * 7 + 3);
      const t = {
        id: f.shape + '_' + (k + 1),
        name: f.names[k],
        shape: f.shape,
        kind: 'tower',
        rarity: plan.rarity,
        tier: plan.tier,
        cost: Math.round((55 + baseCost * 0.35 + [0, 45, 130, 280, 480][pi]) / 5) * 5,
        dmg: Math.round(f.dmg * plan.mul),
        rate: +(f.rate * (1 + ((k % 5) - 2) * 0.04)).toFixed(2),
        range: +(f.range + 0.06 * pi).toFixed(2),
        hp: Math.round(f.hp * (1 + 0.3 * pi)),
        element: primary,
        elements,
        desc: f.desc + TOWER_RARITY_FLAVOR[plan.rarity],
        color: RARITY[plan.rarity].color,
        tint: RARITY[plan.rarity].color
      };
      if (f.slow) t.slow = +(f.slow + 0.02 * pi).toFixed(2);
      if (f.splash) t.splash = f.splash;
      if (f.chain) t.chain = f.chain;
      if (f.dot) t.dot = f.dot;
      if (f.heal) t.heal = Math.round(f.heal * (1 + 0.3 * pi));
      if (f.ignoreArmor) t.ignoreArmor = true;
      if (pi >= 2) t.skill = Object.assign({}, TOWER_SKILLS[f.id]);
      if (f.names[k] === '戴森球') t.income = 6;
      TOWERS.push(t);
    }
  });
});

/* ================= 装置：5 族 × 4 阶 = 20 ================= */
const DEVICE_TIERS = [
  { prefix: '木质', rarity: 'common',    tint: '#c9a227' },
  { prefix: '精钢', rarity: 'rare',      tint: '#8fd6ff' },
  { prefix: '秘银', rarity: 'epic',      tint: '#c07bff' },
  { prefix: '深渊', rarity: 'legendary', tint: '#ff5da2' }
];

const DEVICE_FAMILIES = [
  { id: 'barricade', name: '拒马',     shape: 'barricade', cost: 90,   hp: 1200,  desc: '木质拒马，挡住整条路径，敌人必须拆掉才能继续前进。' },
  { id: 'ironwall',  name: '铁壁',     shape: 'ironwall',  cost: 300,  hp: 3400,  desc: '铆钉铁墙，血量厚实，拖住敌人推进节奏。' },
  { id: 'thorn',     name: '荆棘桩',   shape: 'thorn',     cost: 900,  hp: 2800,  reflect: 55, desc: '攻击它的敌人会被荆棘反伤。' },
  { id: 'aegis',     name: '圣盾壁垒', shape: 'aegis',     cost: 3200, hp: 10000, regen: 45, desc: '持续自我修复，极难被小怪磨穿。' },
  { id: 'totem',     name: '深渊图腾', shape: 'totem',     cost: 7000, hp: 16000, auraSlow: 0.4, auraDps: 70, desc: '光环减速并持续侵蚀周围敌人。' },
  /* 触发机关：放在路径上不阻挡，敌人经过时触发范围状态 */
  { id: 'flametrap', name: '火焰机关', shape: 'flametrap', cost: 500, hp: 900, effect: 'burn',  power: 26, trap: true, desc: '踩中后喷出烈焰，使范围内敌人燃烧。' },
  { id: 'teslatrap', name: '电击机关', shape: 'teslatrap', cost: 600, hp: 900, effect: 'shock', power: 30, trap: true, desc: '触发电弧，使范围内敌人触电并短暂麻痹。' },
  { id: 'flashtrap', name: '闪光机关', shape: 'flashtrap', cost: 700, hp: 800, effect: 'blind', power: 4,  trap: true, desc: '爆闪强光，致盲范围内敌人。' },
  { id: 'bleedtrap', name: '荆棘机关', shape: 'bleedtrap', cost: 650, hp: 1000, effect: 'bleed', power: 24, trap: true, desc: '弹出荆刺，使范围内敌人流血。' }
];

const DEVICES = [];
DEVICE_FAMILIES.forEach(f => {
  DEVICE_TIERS.forEach((tt, i) => {
    const n = i + 1;
    DEVICES.push({
      id: f.id + '_' + n,
      name: tt.prefix + f.name,
      rarity: tt.rarity,
      kind: 'device',
      shape: f.shape,
      family: f.id,
      tier: n,
      tint: tt.tint,
      cost: Math.round((70 + f.cost * 0.015 + (n - 1) * 12) / 5) * 5,
      hp: Math.round(f.hp * Math.pow(1.7, n - 1)),
      reflect: f.reflect ? Math.round(f.reflect * Math.pow(1.6, n - 1)) : 0,
      regen: f.regen ? Math.round(f.regen * Math.pow(1.6, n - 1)) : 0,
      auraSlow: f.auraSlow || 0,
      auraDps: f.auraDps ? Math.round(f.auraDps * Math.pow(1.6, n - 1)) : 0,
      trap: !!f.trap,
      effect: f.effect || null,
      power: f.power ? Math.round(f.power * Math.pow(1.55, n - 1)) : 0,
      desc: f.desc
    });
  });
});

/* ================= 芯片：100 种独特芯片 × 强化度 =================
   72 属性芯片（12 主属性，每片另带 30% 副属性）
   + 18 副作用芯片（单级，收益与代价并存）
   + 10 技能芯片（镶嵌后给炮塔附加自动技能）。
   暴击 / 精英增伤 / 穿甲三类只到 Ⅲ 级。
   系统芯片独立：便宜芯片 ×3、模板芯片 ×1、增幅芯片 ×4。 */
const ROMAN = ['Ⅰ', 'Ⅱ', 'Ⅲ', 'Ⅳ', 'Ⅴ', 'Ⅵ'];
const CHIP_RARITY = ['common', 'common', 'rare', 'epic', 'legendary', 'mythic'];
const CHIP_PRICE = [30, 45, 120, 560, 2800, 7000];

/* 12 个主属性键，按此顺序排列；副属性取主属性之后第 5 个键 */
const CHIP_ATTRS = [
  { key: 'dmgMul',      icon: 'blade',  base: 0.025 },
  { key: 'rateMul',     icon: 'bolt',   base: 0.02 },
  { key: 'rangeMul',    icon: 'scope',  base: 0.022 },
  { key: 'hpMul',       icon: 'shield', base: 0.04 },
  { key: 'crit',        icon: 'crit',   base: 0.022 },
  { key: 'eliteMul',    icon: 'pierce', base: 0.04 },
  { key: 'burn',        icon: 'burn',   base: 3 },
  { key: 'slow',        icon: 'freeze', base: 0.018 },
  { key: 'gold',        icon: 'coin',   base: 0.035 },
  { key: 'armorPierce', icon: 'armor',  base: 0.06 },
  { key: 'splash',      icon: 'blast',  base: 0.04 },
  { key: 'regen',       icon: 'regen',  base: 5 }
];

/* 只有 3 级强化的芯片类型 */
const CHIP_LIMIT3 = { crit: 1, eliteMul: 1, armorPierce: 1 };

const CHIP_SUB_RATIO = 0.3;
const trimNum = (v, d) => String(+v.toFixed(d));
const fmtPct = v => trimNum(v * 100, 2) + '%';

const CHIP_ATTR_TEXT = {
  dmgMul:      v => `炮塔伤害 +${fmtPct(v)}`,
  rateMul:     v => `炮塔攻速 +${fmtPct(v)}`,
  rangeMul:    v => `炮塔射程 +${fmtPct(v)}`,
  hpMul:       v => `炮塔生命 +${fmtPct(v)}`,
  crit:        v => `暴击率 +${fmtPct(v)}（造成双倍伤害）`,
  eliteMul:    v => `对精英与 BOSS 伤害 +${fmtPct(v)}`,
  burn:        v => `攻击附加 ${trimNum(v, 2)}/秒 灼烧`,
  slow:        v => `攻击使敌人减速 ${fmtPct(v)}`,
  gold:        v => `该炮塔击杀金币 +${fmtPct(v)}`,
  armorPierce: v => `无视目标 ${fmtPct(v)} 护甲`,
  splash:      v => `溅射半径 +${trimNum(v, 3)} 格`,
  regen:       v => `每秒自我修复 ${trimNum(v, 2)} 点生命`
};

/* 每个主属性键的独特名字（不带阶位前缀） */
const CHIP_ATTR_NAMES = {
  dmgMul:      ['锋刃', '裂石', '破军', '鹰击', '狂澜', '天罚', '灭罪'],
  rateMul:     ['疾风', '迅雷', '连珠', '飞羽', '追星', '掠影', '时轮'],
  rangeMul:    ['鹰眼', '远眺', '星图', '长弓', '视界', '天穹', '极目'],
  hpMul:       ['磐石', '铁壁', '山岳', '龙鳞', '不朽', '龟甲', '厚土'],
  crit:        ['血怒', '致命', '断罪'],
  eliteMul:    ['破甲', '屠戮', '猎王'],
  burn:        ['灼烧', '火种', '炎爆', '焚天', '熔心', '烈狱', '燎原'],
  slow:        ['冰封', '霜缚', '寒潮', '雪狱', '凝滞', '极寒', '冻土'],
  gold:        ['贪婪', '聚宝', '金潮', '财源', '点金', '拾遗', '宝库'],
  armorPierce: ['穿甲', '破盾', '透骨'],
  splash:      ['爆裂', '震荡', '扩散', '裂地', '轰鸣', '崩解', '波及'],
  regen:       ['再生', '自愈', '长生', '复元', '回天', '续命', '春泥']
};

const CHIPS = [];

/* 属性芯片：72 种（9 键各 7 名做 Ⅰ–Ⅵ，暴击 / 精英增伤 / 穿甲各 3 名做 Ⅰ–Ⅲ）
   副属性取主属性之后第 5 个键，并随名字逐条后移，保证 72 种主副组合唯一 */
CHIP_ATTRS.forEach((def, di) => {
  const names = CHIP_ATTR_NAMES[def.key];
  const three = !!CHIP_LIMIT3[def.key];
  const lvMax = three ? 3 : 6;
  names.forEach((nm, ni) => {
    const sub = CHIP_ATTRS[(di + 5 + ni) % CHIP_ATTRS.length];
    for (let lv = 1; lv <= lvMax; lv++) {
      const v = def.base * lv;
      const sv = sub.base * CHIP_SUB_RATIO * lv;
      const effect = {};
      effect[def.key] = v;
      effect[sub.key] = sv;
      CHIPS.push({
        id: 'atk_' + def.key + '_' + (ni + 1) + '_' + lv,
        name: nm + '·' + ROMAN[lv - 1],
        baseName: nm,
        rarity: three ? ['rare', 'epic', 'legendary'][lv - 1] : CHIP_RARITY[lv - 1],
        kind: 'chip',
        price: three ? [120, 560, 2800][lv - 1] : CHIP_PRICE[lv - 1],
        icon: def.icon,
        tier: lv,
        effect,
        desc: `${CHIP_ATTR_TEXT[def.key](v)}；副属性：${CHIP_ATTR_TEXT[sub.key](sv)}`
      });
    }
  });
});

/* 副作用芯片：18 种，单级史诗，收益与代价同时生效 */
const CHIP_SIDE_DEFS = [
  { name: '扩散弹头', icon: 'blast', effect: { dmgMul: -0.07, splash: 1.7 },
    desc: '伤害 -7%；攻击变为范围伤害，溅射半径 +1.7 格' },
  { name: '音爆转换器', icon: 'chain', effect: { rateMul: 1.4, dmgMul: -0.45, element: 'sonic' },
    desc: '攻速 +140%；伤害 -45%；攻击附加音波（克制虚空）' },
  { name: '玻璃炮管', icon: 'blade', effect: { dmgMul: 1.4, hpMul: -0.4 },
    desc: '伤害 +140%；生命 -40%' },
  { name: '超载线圈', icon: 'bolt', effect: { rateMul: 1.6, selfDps: 0.015 },
    desc: '攻速 +160%；每秒损失 1.5% 最大生命' },
  { name: '磁轨加速', icon: 'scope', effect: { rangeMul: 1.1, rateMul: -0.25 },
    desc: '射程 +110%；攻速 -25%' },
  { name: '熔火涂层', icon: 'burn', effect: { element: 'fire', burn: 36, hpMul: -0.25 },
    desc: '攻击附加火焰（克制冰霜），附加 36/秒 灼烧；生命 -25%' },
  { name: '毒素催化', icon: 'venom', effect: { dot: 38, dmgMul: -0.2 },
    desc: '攻击附加 38/秒 毒伤；伤害 -20%' },
  { name: '电弧匕首', icon: 'crit', effect: { crit: 0.4, rangeMul: -0.2 },
    desc: '暴击率 +40%；射程 -20%' },
  { name: '屠戮协议', icon: 'pierce', effect: { eliteMul: 1.3, gold: -0.5 },
    desc: '对精英与 BOSS 伤害 +130%；该炮塔击杀金币 -50%' },
  { name: '贫铀弹芯', icon: 'armor', effect: { armorPierce: 0.9, rateMul: -0.3 },
    desc: '无视目标 90% 护甲；攻速 -30%' },
  { name: '收割之镰', icon: 'crit', effect: { crit: 0.3, eliteMul: 0.7, hpMul: -0.3 },
    desc: '暴击率 +30%；对精英与 BOSS 伤害 +70%；生命 -30%' },
  { name: '荆棘外骨骼', icon: 'thorns', effect: { reflect: 180, hpMul: 0.3, dmgMul: -0.15 },
    desc: '反伤 180/秒；生命 +30%；伤害 -15%' },
  { name: '战地维修臂', icon: 'heal', effect: { heal: 120, dmgMul: -0.3 },
    desc: '每秒修复 3.8 格内装置 120 点；伤害 -30%' },
  { name: '连锁增幅器', icon: 'chain', effect: { chainBonus: 10, dmgMul: -0.25 },
    desc: '连锁弹射 +10 个目标；伤害 -25%' },
  { name: '贪婪回路', icon: 'coin', effect: { gold: 3.5, dmgMul: -0.3 },
    desc: '该炮塔击杀金币 +350%；伤害 -30%' },
  { name: '静滞立场', icon: 'freeze', effect: { slow: 0.55, rateMul: -0.2 },
    desc: '攻击使敌人减速 +55%；攻速 -20%' },
  { name: '血肉熔炉', icon: 'regen', effect: { hpMul: 1.8, selfDps: 0.02 },
    desc: '生命 +180%；每秒损失 2% 最大生命' },
  { name: '虚空献祭', icon: 'amp', effect: { dmgMul: 2.0, noGold: true },
    desc: '伤害 +200%；但该炮塔击杀不再获得金币' }
];
CHIP_SIDE_DEFS.forEach((c, i) => CHIPS.push({
  id: 'side_' + (i + 1),
  name: c.name,
  baseName: c.name,
  rarity: 'epic',
  kind: 'chip',
  price: 900,
  icon: c.icon,
  tier: 1,
  side: true,
  effect: c.effect,
  desc: c.desc
}));

/* 技能芯片：10 种，镶嵌后给炮塔附加一个自动技能 */
const CHIP_SKILL_DEFS = [
  { name: '烈焰核心', skillId: 'nova', rarity: 'epic', price: 1200, icon: 'burn',
    desc: '自动技能「烈焰新星」：每 7 秒在目标处引爆烈焰，对 1.6 格内敌人造成 260% 伤害并附加灼烧。' },
  { name: '雷链发生器', skillId: 'chain', rarity: 'epic', price: 1200, icon: 'chain',
    desc: '自动技能「雷链」：每 6 秒释放闪电链，在 6 个敌人之间弹跳，每次造成 140% 伤害。' },
  { name: '霜环核心', skillId: 'frost', rarity: 'epic', price: 1200, icon: 'freeze',
    desc: '自动技能「霜环」：每 8 秒冻结全场敌人 1.5 秒，并使其减速 40% 持续 3 秒。' },
  { name: '毒雾喷嘴', skillId: 'venom', rarity: 'epic', price: 1200, icon: 'venom',
    desc: '自动技能「毒雾」：每 9 秒在目标区域留下毒雾，持续 4 秒，每秒造成 90% 伤害。' },
  { name: '共振腔', skillId: 'quake', rarity: 'legendary', price: 2600, icon: 'blast',
    desc: '自动技能「震波」：每 10 秒引发环形震波，对 2.5 格内敌人造成 300% 伤害并击退。' },
  { name: '虚空棱镜', skillId: 'voidrift', rarity: 'legendary', price: 2600, icon: 'amp',
    desc: '自动技能「虚空重击」：每 11 秒撕开裂隙，对最强敌人造成 500% 真实伤害。' },
  { name: '圣徽', skillId: 'judgement', rarity: 'legendary', price: 2600, icon: 'pierce',
    desc: '自动技能「圣裁」：每 12 秒降下圣光，对范围内敌人造成 420% 伤害并修复友方装置。' },
  { name: '狙击校准器', skillId: 'snipe', rarity: 'legendary', price: 2600, icon: 'scope',
    desc: '自动技能「狙击校准」：每 6 秒狙击射程内最远的敌人，造成 600% 伤害且无视护甲。' },
  { name: '炼金炉', skillId: 'goldrain', rarity: 'mythic', price: 6000, icon: 'coin',
    desc: '自动技能「炼金」：每 10 秒产出 25 金币，并把该塔 15% 的伤害转化为金币。' },
  { name: '维修无人机', skillId: 'repair', rarity: 'mythic', price: 6000, icon: 'regen',
    desc: '自动技能「维修」：每 8 秒修复 4 格内所有装置 12% 最大生命。' }
];
CHIP_SKILL_DEFS.forEach((c, i) => CHIPS.push({
  id: 'skill_' + (i + 1),
  name: c.name,
  baseName: c.name,
  rarity: c.rarity,
  kind: 'chip',
  price: c.price,
  icon: c.icon,
  tier: 1,
  skillChip: true,
  effect: { skillId: c.skillId },
  desc: c.desc
}));

/* 便宜芯片：只有 3 种，效果各不相同 */
CHIPS.push({ id: 'cheap_1', name: '便宜芯片·Ⅰ', rarity: 'rare', kind: 'chip', price: 150, icon: 'coin', tier: 1, system: true, effect: { cheap: 0.05 }, desc: '锻造费用 -5%，系统芯片' });
CHIPS.push({ id: 'cheap_2', name: '便宜芯片·Ⅱ', rarity: 'epic', kind: 'chip', price: 600, icon: 'coin', tier: 2, system: true, effect: { cheap: 0.09 }, desc: '锻造费用 -9%，系统芯片' });
CHIPS.push({ id: 'cheap_3', name: '便宜芯片·Ⅲ', rarity: 'legendary', kind: 'chip', price: 2600, icon: 'coin', tier: 3, system: true, effect: { cheap: 0.14 }, desc: '锻造费用 -14%，系统芯片' });

/* 模板芯片：只有一种，史诗，与便宜芯片分开 */
CHIPS.push({
  id: 'blueprint', name: '模板芯片', rarity: 'epic', kind: 'chip',
  price: 900, icon: 'blueprint', tier: 1, system: true, effect: { blueprint: true },
  desc: '把锻造炮塔标记为模板，可作为基底再次嵌套，支持无限锻造链'
});

/* 增幅芯片：系统芯片，全部属性提升 */
for (let t = 1; t <= 4; t++) {
  CHIPS.push({
    id: 'amp_' + t, name: '增幅芯片·' + ROMAN[t - 1],
    rarity: ['rare', 'epic', 'legendary', 'mythic'][t - 1], kind: 'chip',
    price: [120, 560, 2800, 7000][t - 1], icon: 'amp', tier: t, system: true,
    effect: { allMul: 0.045 * t },
    desc: `伤害 / 攻速 / 射程 / 生命 全部 +${(4.5 * t).toFixed(1)}%`
  });
}

/* ================= 普通敌人：13 族 × 16 变体 = 208 =================
   编号按阶位优先：id 1~8 依次对应 1~8 阶，9~16 为同阶的第二变体，
   这样关卡 pool 里的 `族_1` ~ `族_8` 正好覆盖全部 8 个阶位。 */
const ENEMY_TINTS = [
  '#9aa4b2', '#7ec850', '#7fe0ff', '#8f7bff', '#ff7a3d', '#b14cff', '#ff4d6d', '#c07bff'
];

const ENEMY_FAMILIES = [
  { id: 'goblin',   name: '哥布林',   shape: 'goblin',   hp: 70,   speed: 1.15, reward: 14, dmg: 10, desc: '最基础的炮灰。',
    names: ['碎牙地精', '泥沼拾荒者', '短刀窃贼', '火把纵火徒', '铜盔打手', '骨饰萨满', '洞穴哨兵', '毒镖投手', '熔渣矿工', '铁钩掠夺者', '瘟疫鼠仆', '双头监工', '血牙督军', '空洞窥视者', '破锣鼓手', '溃烂狂徒'] },
  { id: 'bat',      name: '夜蝠',     shape: 'bat',      hp: 95,   speed: 1.9,  reward: 18, dmg: 6,  desc: '飞行速度快，容易漏怪。',
    names: ['洞穴蝠群', '吸血幼蝠', '赤眼飞鼠', '尖啸翼魔', '暗翼掠食者', '血喉蝠王', '灰皮扑翼者', '毒腺翼手', '夜巡影蝠', '音爆蝙蝠', '空洞回声', '蝠翼撕裂者', '腐肉啃食者', '盲眼疾飞', '蝠群母巢', '暮色翼主'] },
  { id: 'skeleton', name: '骷髅兵',   shape: 'skeleton', hp: 150,  speed: 1.0,  reward: 22, dmg: 14, desc: '脆但数量多的骨头架子。',
    names: ['锈剑骷髅', '断裂骨架', '骸骨长矛手', '腐朽弓手', '白骨盾卫', '空洞颅骨', '墓穴守夜人', '骨钉投掷者', '亡灵鼓手', '碎裂胸甲', '阴森骨堆', '双刃骸骨', '骨刺巨像', '永眠骑士', '颅骨领主', '千骨之王'] },
  { id: 'orc',      name: '兽人战士', shape: 'orc',      hp: 260,  speed: 0.85, reward: 30, dmg: 22, desc: '正面推进单位。',
    names: ['獠牙步兵', '粗皮蛮兵', '巨斧战士', '断耳斥候', '铁腕督战', '兽血狂徒', '骨链格斗士', '巨盾压制者', '投矛猎手', '战鼓统领', '裂颚勇士', '独眼战将', '蛮荒征服者', '碎颅重锤', '兽人百夫长', '咆哮战神'] },
  { id: 'golem',    name: '石魔',     shape: 'golem',    hp: 620,  speed: 0.6,  reward: 55, dmg: 40, armor: 0.3, desc: '护甲厚，拆装置极快。',
    names: ['青岩傀儡', '碎岩守卫', '泥石巨像', '铁矿石心', '苔藓石人', '熔渣雕像', '黑曜石卫', '方尖碑行者', '花岗岩重拳', '裂纹守门人', '大地之拳', '巨石碾压者', '水晶躯壳', '山岩暴君', '不眠石像', '远古巨岩'] },
  { id: 'mage',     name: '破坏巫师', shape: 'mage',     hp: 240,  speed: 0.95, reward: 40, dmg: 12, sabotage: 38, desc: '远程侵蚀炮塔结构。',
    names: ['灰袍咒师', '灼热术士', '侵蚀法师', '咒文书生', '腐蚀巫祝', '星纹占星者', '白骨祭司', '雷火咒者', '幻影织法者', '枯萎德鲁伊', '血契巫师', '无面咒师', '崩塌召唤者', '疯狂秘术师', '禁忌学者', '末日预言家'] },
  { id: 'ram',      name: '攻城车',   shape: 'ram',      hp: 1100, speed: 0.5,  reward: 80, dmg: 90, desc: '移动缓慢，拆装置能力恐怖。',
    names: ['木轮撞车', '铁头冲车', '破门槌', '尖木撞角', '铆钉攻城槌', '火焰撞车', '履带冲城兽', '巨木撞锤', '钢铁破门者', '碎石冲车', '熔铁撞城车', '雷霆撞角', '移动堡垒', '攻城巨兽', '崩城者', '末日撞城槌'] },
  { id: 'banshee',  name: '尖啸女妖', shape: 'banshee',  hp: 320,  speed: 1.25, reward: 45, dmg: 8,  sabotage: 60, desc: '尖啸直接侵蚀炮塔。',
    names: ['尖啸亡魂', '泣血女鬼', '破音歌者', '哀嚎幽灵', '白纱哭灵', '失声咏叹', '穿墙嘶鸣', '撕裂回声', '招魂歌女', '墓园夜莺', '亡者合唱', '尖啸主母', '悲鸣寡妇', '无声哭嚎', '往生挽歌', '永夜歌姬'] },
  { id: 'wolf',     name: '荒狼',     shape: 'wolf',     hp: 180,  speed: 1.6,  reward: 24, dmg: 12, desc: '高速突进，冲阵极快。',
    names: ['灰背野狼', '獠牙头狼', '裂耳斥候狼', '血口猎犬', '铁爪迅狼', '雪原追猎者', '饥饿狼群', '独眼头狼', '白骨啃食者', '短毛突袭狼', '尖牙撕裂者', '平原游猎者', '巨颚狼王', '月下嚎叫者', '狼群之母', '狂暴狼神'] },
  { id: 'spider',   name: '毒蛛',     shape: 'spider',   hp: 120,  speed: 1.35, reward: 20, dmg: 8,  desc: '成群爬行的小型敌人。',
    names: ['毒牙蛛', '结网潜伏者', '食腐织网者', '尖腿爬行者', '毒囊爆裂蛛', '洞穴织工', '八目猎手', '丝线绞杀者', '蛛群母体', '腐蚀吐丝者', '白骨蛛仆', '黏液喷吐者', '地穴巡猎蛛', '巨腹毒蛛', '千眼织梦者', '蛛后护卫'] },
  { id: 'knight',   name: '堕落骑士', shape: 'knight',   hp: 420,  speed: 0.8,  reward: 46, dmg: 30, armor: 0.2, desc: '重甲近战。',
    names: ['锈甲骑士', '断誓守卫', '黑铁重骑', '裂盾战士', '无声骑士', '亡誓冲锋者', '铁面执法官', '巨剑压阵者', '白银堕落者', '血纹骑士', '破晓叛徒', '重甲碾压者', '骑士团长', '不灭战魂', '王庭行刑官', '末路圣骑士'] },
  { id: 'wraith',   name: '怨灵',     shape: 'wraith',   hp: 300,  speed: 1.1,  reward: 48, dmg: 10, sabotage: 45, desc: '飘忽不定，专杀炮塔。',
    names: ['低语怨灵', '无形哀魂', '穿墙幽魂', '冷雾游魂', '蚀骨哀嚎', '无面怨影', '苍白低语者', '附身恶灵', '吸魂幽灵', '空洞之影', '怨念集合体', '蚀心亡魂', '缄默巡游者', '永夜游魂', '亡者之主', '万千怨念'] },
  { id: 'imp',      name: '小恶魔',   shape: 'bat',      hp: 130,  speed: 1.5,  reward: 26, dmg: 9,  burnDev: true, desc: '会点燃装置，使其持续燃烧。',
    names: ['炭火小鬼', '焦尾恶魔', '点燃者', '火星捣蛋鬼', '硫磺小魔', '烈焰仆从', '炽热顽童', '爆燃爪牙', '炭渣恶作剧', '火焰鞭笞者', '硫火飞魔', '灼烧使者', '地狱跑腿', '怒火小魔王', '焚屋者', '炼狱火花'] },
  { id: 'wyvern',   name: '苍穹翼龙', shape: 'wyvern',   hp: 110,  speed: 1.45, reward: 28, dmg: 8,  air: true, desc: '无视路线，直线飞向基地。',
    names: ['裂风翼龙', '灰羽掠空者', '尖啸翔兽', '赤翼俯冲者', '云海巡猎者', '暴风翼魔', '雷喙飞龙', '霜羽滑翔者', '毒翼刺鸟', '夜航影翼', '铁羽撕天者', '双首风龙', '飓风之翼', '天穹霸主', '星陨翼王', '虚空翔龙'] },
  { id: 'eye',      name: '浮空邪眼', shape: 'eye',      hp: 140,  speed: 1.1,  reward: 32, dmg: 6,  sabotage: 26, air: true, desc: '悬空凝视，直线越过防线并侵蚀炮塔。',
    names: ['悬浮邪眼', '凝视之瞳', '空洞魔眼', '血丝浮眼', '虚空监视者', '裂隙之眼', '灼光瞳孔', '千目浮游体', '盲眼先知', '星辉之瞳', '深渊凝视', '诅咒眼球', '追猎之眼', '万象观测者', '终焉之瞳', '全知之眼'] }
];

const ENEMY_SCOPES = {
  jade: '翡翠边境', iron: '熔铁荒漠', frost: '霜寂冰原',
  void: '虚空深渊', star: '星陨神域', all: '全境通用'
};
const ENEMY_SCOPE_MAP = {
  goblin: 'all', bat: 'all', skeleton: 'jade', orc: 'iron', golem: 'all',
  mage: 'iron', ram: 'void', banshee: 'frost', wolf: 'all', spider: 'jade',
  knight: 'frost', wraith: 'void', imp: 'star', wyvern: 'star', eye: 'star'
};

const ENEMIES = [];
ENEMY_FAMILIES.forEach(f => {
  for (let n = 1; n <= 16; n++) {
    const tier = ((n - 1) % 8) + 1;
    const v = (tier - 1) * 2 + Math.floor((n - 1) / 8);
    ENEMIES.push({
      id: f.id + '_' + n,
      name: f.names[n - 1],
      shape: f.shape,
      kind: 'enemy',
      hp: Math.round(f.hp * Math.pow(1.13, v)),
      speed: +(f.speed + 0.02 * v).toFixed(2),
      reward: Math.round(f.reward * Math.pow(1.28, v)),
      dmg: Math.round(f.dmg * Math.pow(1.22, v)),
      armor: f.armor || 0,
      sabotage: f.sabotage || 0,
      burnDev: !!f.burnDev,
      air: !!f.air,
      element: ENEMY_ELEMENT[f.shape] || 'none',
      scope: ENEMY_SCOPE_MAP[f.id] || 'all',
      difficulty: DIFFICULTIES[tier - 1],
      tier: tier,
      tint: ENEMY_TINTS[tier - 1],
      color: ENEMY_TINTS[tier - 1],
      desc: f.desc
    });
  }
});

/* ================= 精英重制：5 世界 × 12 = 60 =================
   普通小怪外形，但拥有“开挂”级技能；每个 boss 后解锁下一种。 */
const ELITE_SKILLS = {
  sabotage: { name: '结构侵蚀', desc: '持续破坏附近炮塔' },
  summon:   { name: '召唤爪牙', desc: '周期性召唤小怪' },
  shield:   { name: '硬化甲壳', desc: '周期性获得 50% 减伤' },
  aura:     { name: '战意光环', desc: '周围敌人移速 +25%' },
  heal:     { name: '再生组织', desc: '每秒回复 1.5% 生命' },
  disable:  { name: '电磁瘫痪', desc: '周期性瘫痪一座炮塔' },
  enrage:   { name: '狂暴',     desc: '生命低于 40% 时移速与伤害 +50%' }
};
const ELITE_SKILL_ORDER = ['aura', 'sabotage', 'enrage', 'summon', 'shield', 'heal', 'disable'];

const ELITE_SPECIALS = {
  blink:    { name: '空间闪现', desc: '每 5 秒向前闪现一大段距离' },
  ignore:   { name: '无视路线', desc: '直线飞向基地，完全无视路线' },
  immunity: { name: '相位免疫', desc: '每 6 秒获得 2 秒免疫' },
  dodge:    { name: '残影闪避', desc: '25% 概率完全闪避攻击' },
  frenzy:   { name: '嗜血狂化', desc: '生命低于一半后移速与伤害大增' },
  regen:    { name: '超速再生', desc: '每秒回复大量生命' }
};

const ELITE_NAMES_60 = [
  ['翠影游猎者', '藤甲潜伏王', '毒雾织网者', '石心守卫', '裂叶刺客', '苔痕祭司', '月下追猎', '荆棘暴君', '雾隐屠夫', '森罗守望', '青鳞领主', '万木之灾'],
  ['熔渣碾骨者', '锈火督军', '齿轮暴徒', '焦土猎手', '铁砂巫师', '断轨破坏王', '熔炉监工', '黑烟刺客', '铆钉巨兽', '赤锈战车', '钢牙屠夫', '高炉之主'],
  ['霜刃巡礼者', '冰棺守墓人', '裂冰猎手', '白噪女妖', '寒潮先知', '冻土暴君', '雪盲刺客', '冰棱执政官', '永冻骑士', '霜牙女皇', '极夜行者', '绝对零度'],
  ['虚影缠魂者', '深渊低语者', '裂隙巡游者', '无面吞噬者', '暗星祭司', '虚空织网者', '归零猎手', '群星弃子', '永夜君王', '湮灭骑士', '空洞之母', '终末回响'],
  ['星骸守望者', '陨光猎手', '银河占星师', '曜日执政官', '星链囚徒', '彗尾刺客', '星尘女妖', '天穹暴君', '星核守卫', '极星审判者', '星海吞噬者', '创世残响']
];
const ELITE_SHAPES_BY_WORLD = [
  ['goblin', 'spider', 'wolf', 'skeleton', 'bat'],
  ['orc', 'mage', 'golem', 'imp', 'ram'],
  ['knight', 'banshee', 'wolf', 'golem', 'wraith'],
  ['wraith', 'banshee', 'ram', 'golem', 'eye'],
  ['knight', 'wyvern', 'wraith', 'mage', 'eye']
];
const ELITE_ELEMENT_BY_WORLD = [
  ['poison', 'poison', 'wind', 'metal', 'void'],
  ['fire', 'fire', 'metal', 'fire', 'armor'],
  ['ice', 'sonic', 'ice', 'armor', 'void'],
  ['void', 'sonic', 'metal', 'armor', 'flash'],
  ['holy', 'wind', 'void', 'flash', 'flash']
];
const ELITE_SPECIAL_ORDER = ['blink', 'ignore', 'immunity', 'dodge', 'frenzy', 'regen'];

const ELITES = [];
ELITES.length = 0;
for (let w = 0; w < 5; w++) {
  for (let r = 0; r < 12; r++) {
    const shape = ELITE_SHAPES_BY_WORLD[w][r % 5];
    const special = ELITE_SPECIAL_ORDER[(r + w) % ELITE_SPECIAL_ORDER.length];
    const id = 'elite_' + (w * 12 + r + 1);
    const baseSkill = r % 3 === 0 ? ELITE_SKILL_ORDER[(r + w) % ELITE_SKILL_ORDER.length] : null;
    ELITES.push({
      id,
      name: ELITE_NAMES_60[w][r],
      shape,
      kind: 'elite',
      elite: true,
      world: w,
      rank: r,
      tier: Math.min(8, 1 + Math.floor((w * 12 + r) / 8)),
      difficulty: DIFFICULTIES[Math.min(7, 2 + Math.floor(r / 2))],
      tint: `hsl(${(w * 72 + r * 6) % 360}, 82%, 62%)`,
      eliteColor: `hsl(${(w * 72 + r * 6) % 360}, 90%, 66%)`,
      hp: Math.round(420 * Math.pow(1.27, r) * (1 + w * 0.95)),
      speed: +(0.62 + 0.022 * r + w * 0.02).toFixed(2),
      reward: Math.round(70 * Math.pow(1.34, r) * (1 + w * 0.6)),
      dmg: Math.round(26 * Math.pow(1.26, r) * (1 + w * 0.4)),
      armor: Math.min(0.5, 0.06 + 0.025 * r),
      sabotage: 40 + r * 12,
      leak: 3,
      element: ELITE_ELEMENT_BY_WORLD[w][r % 5],
      color: `hsl(${(w * 72 + r * 6) % 360}, 82%, 62%)`,
      air: special === 'ignore',
      special,
      decor: w === 4 ? 'orbit' : w === 3 ? 'rune' : 'star',
      skillId: special,
      skills: baseSkill ? [special, baseSkill] : [special],
      desc: `${ELITE_SPECIALS[special].name}：${ELITE_SPECIALS[special].desc}` +
        (baseSkill ? `；${ELITE_SKILLS[baseSkill].name}` : '')
    });
  }
}

/* ================= BOSS：12 种（带技能） ================= */
const BOSS_DEFS = [
  { name: '熔岩巨兽', shape: 'tyrant',  hp: 9000,  speed: 0.42, reward: 900,  dmg: 200, armor: 0.3,  skills: ['aoe', 'summon'] },
  { name: '霜牙领主', shape: 'warlord', hp: 13000, speed: 0.38, reward: 1200, dmg: 240, armor: 0.28, skills: ['shield', 'aura'] },
  { name: '瘟疫母巢', shape: 'abyss',   hp: 17000, speed: 0.34, reward: 1500, dmg: 180, armor: 0.22, skills: ['summon', 'heal'] },
  { name: '雷霆战车', shape: 'ram',     hp: 21000, speed: 0.5,  reward: 1800, dmg: 420, armor: 0.3,  skills: ['phase', 'aoe'] },
  { name: '暗影君王', shape: 'abyss',   hp: 26000, speed: 0.4,  reward: 2200, dmg: 300, armor: 0.25, skills: ['disable', 'summon'] },
  { name: '血月屠夫', shape: 'tyrant',  hp: 31000, speed: 0.38, reward: 2600, dmg: 500, armor: 0.34, skills: ['enrage', 'aoe'] },
  { name: '虚空织者', shape: 'wraith',  hp: 37000, speed: 0.42, reward: 3000, dmg: 260, armor: 0.22, skills: ['phase', 'aoe'] },
  { name: '永冻女王', shape: 'banshee', hp: 44000, speed: 0.36, reward: 3500, dmg: 220, armor: 0.2,  skills: ['shield', 'disable'] },
  { name: '钢铁泰坦', shape: 'golem',   hp: 52000, speed: 0.3,  reward: 4000, dmg: 600, armor: 0.42, skills: ['shield', 'aoe'] },
  { name: '深渊主教', shape: 'mage',    hp: 61000, speed: 0.34, reward: 4600, dmg: 300, armor: 0.24, skills: ['heal', 'summon'] },
  { name: '末日骑士', shape: 'knight',  hp: 72000, speed: 0.38, reward: 5200, dmg: 550, armor: 0.36, skills: ['enrage', 'phase'] },
  { name: '终焉之核', shape: 'abyss',   hp: 90000, speed: 0.32, reward: 8000, dmg: 800, armor: 0.35, skills: ['aoe', 'summon', 'disable'] }
];

const BOSS_SKILLS = {
  aoe:     { name: '范围爆破', desc: '周期性对所有附近炮塔造成伤害' },
  summon:  { name: '虚空召唤', desc: '周期性召唤爪牙' },
  shield:  { name: '不朽壁垒', desc: '周期性获得 60% 减伤' },
  aura:    { name: '统御光环', desc: '周围敌人移速 +30%' },
  heal:    { name: '血肉再生', desc: '每秒回复 1.2% 生命' },
  disable: { name: '脉冲瘫痪', desc: '周期性瘫痪两座炮塔' },
  enrage:  { name: '终末狂暴', desc: '生命低于 40% 时移速与伤害 +60%' },
  phase:   { name: '相位跃迁', desc: '周期性向前突进' },
  /* 第五世界「星陨神域」BOSS 专属 */
  starfall:  { name: '陨星坠击', desc: '召来陨星轰击 3 座炮塔，造成重创并短暂瘫痪' },
  startow:   { name: '星链禁锢', desc: '星链缠住 3 座炮塔，使其无法开火并攻击失灵' },
  starshield:{ name: '星辰护佑', desc: '获得星辉护盾并回复生命，同时召唤星辰爪牙' },
  starjudge: { name: '星神降临', desc: '生命降至一半时进入星神形态，引发全图陨星风暴' }
};

const BOSSES = BOSS_DEFS.map((b, i) => ({
  id: 'boss_' + (i + 1),
  name: b.name,
  shape: b.shape,
  kind: 'boss',
  elite: true,
  boss: true,
  tier: 8,
  difficulty: DIFFICULTIES[Math.min(7, 4 + Math.floor(i / 2))],
  tint: ['#ff7a3d', '#7fe0ff', '#7ec850', '#ffd166', '#b14cff', '#ff4d6d', '#c07bff', '#a8f0ff', '#c8d2df', '#ff9f43', '#ff5da2', '#ff3b6b'][i],
  hp: b.hp, speed: b.speed, reward: b.reward, dmg: b.dmg, armor: b.armor,
  sabotage: 140, leak: 5,
  element: ENEMY_ELEMENT[b.shape] || 'none',
  skills: b.skills,
  color: ['#ff7a3d', '#7fe0ff', '#7ec850', '#ffd166', '#b14cff', '#ff4d6d', '#c07bff', '#a8f0ff', '#c8d2df', '#ff9f43', '#ff5da2', '#ff3b6b'][i],
  desc: b.skills.map(s => BOSS_SKILLS[s].name).join(' / ')
}));

/* ================= 联机无尽模式专属怪物 ================= */
const ENDLESS_SPECIALS = [
  {
    id: 'special_voidmaw', name: '虚空噬界者', shape: 'wraith', kind: 'special',
    elite: true, boss: false, tier: 8, difficulty: DIFFICULTIES[7],
    hp: 1800, speed: 1.0, reward: 160, dmg: 36, armor: 0.15,
    sabotage: 120, leak: 4, element: 'void',
    skills: ['shield', 'summon'], color: '#b14cff',
    desc: '联机专属：虚空护盾与召唤爪牙，血量极高。'
  },
  {
    id: 'special_skypiercer', name: '裂空猎杀者', shape: 'wyvern', kind: 'special',
    elite: true, boss: false, tier: 8, difficulty: DIFFICULTIES[7],
    hp: 1150, speed: 1.55, reward: 150, dmg: 28, armor: 0.05,
    sabotage: 90, leak: 4, element: 'wind', air: true,
    skills: ['phase', 'enrage'], color: '#7fe0ff',
    desc: '联机专属空中怪物：无视路线，会相位突进与狂暴。'
  },
  {
    id: 'special_titan', name: '终末泰坦', shape: 'golem', kind: 'special',
    elite: true, boss: true, tier: 8, difficulty: DIFFICULTIES[7],
    hp: 4200, speed: 0.72, reward: 320, dmg: 62, armor: 0.3,
    sabotage: 160, leak: 6, element: 'armor',
    skills: ['summon', 'shield', 'enrage', 'aoe'], color: '#ff9f43',
    desc: '联机专属 BOSS：召唤、护盾、狂暴与全图震击。'
  }
];

/* ================= 机械母巢机器人：15 × 11 = 165 种 ================= */
const MECH_NAME_A = ['蜂群', '螳臂', '蛛网', '蝎尾', '蚁群', '隼眼', '鼬式', '獾甲', '狼牙', '鲨齿', '电鳗', '鹰翼', '蜈足', '蟾囊', '螯钳'];
const MECH_NAME_B = ['哨兵', '侦察机', '切割者', '爆破虫', '重炮台', '磁暴器', '喷火兽', '冰棱蛛', '酸液蛾', '电浆螳', '护卫者'];
const MECH_COLORS = ['#6fe3c4', '#7fd8ff', '#ffd75e', '#ff9f43', '#ff6b8a', '#b18cff', '#8ff0a8', '#5ad1ff', '#ff7ad9', '#c8d2df'];

const ROBOT_TYPES = {
  drone: { name: '无人机', desc: '空中点射' },
  tnt:   { name: '自爆机', desc: '贴身自爆' },
  melee: { name: '格斗机', desc: '近身连斩' }
};

const ROBOT_ATTRS = {
  bleed:     { name: '圆锯', desc: '命中造成流血' },
  knockback: { name: '冲击', desc: '命中击退敌人' },
  stun:      { name: '重锤', desc: '命中短暂击晕' },
  burn:      { name: '喷火', desc: '命中附加灼烧' },
  shock:     { name: '电浆', desc: '命中附加触电' },
  slow:      { name: '冰棱', desc: '命中减速' }
};
const ROBOT_ATTR_ORDER = ['bleed', 'knockback', 'stun', 'burn', 'shock', 'slow'];

const MECH_ROBOTS = [];
for (let a = 0; a < MECH_NAME_A.length; a++) {
  for (let b = 0; b < MECH_NAME_B.length; b++) {
    const i = a * MECH_NAME_B.length + b;
    const type = ['drone', 'tnt', 'melee'][i % 3];
    const attr = type === 'tnt' ? 'knockback'
      : type === 'melee' ? ['bleed', 'stun', 'slow'][Math.floor(i / 3) % 3]
      : ['shock', 'burn', 'slow'][Math.floor(i / 3) % 3];
    MECH_ROBOTS.push({
      id: 'mech_' + i,
      name: MECH_NAME_A[a] + MECH_NAME_B[b],
      kind: 'robot',
      type,
      attr,
      color: MECH_COLORS[(a * 3 + b) % MECH_COLORS.length],
      rarity: ['rare', 'epic', 'legendary'][i % 3],
      dmgMul: +(0.35 + (i % 7) * 0.17).toFixed(2),
      speedMul: +(0.82 + ((i * 3) % 5) * 0.08).toFixed(2),
      lifeMul: +(0.82 + (i % 4) * 0.1).toFixed(2),
      splash: type === 'tnt' ? +(0.6 + (i % 3) * 0.18).toFixed(2) : 0,
      desc: `${ROBOT_TYPES[type].desc}型僚机 · ${ROBOT_ATTRS[attr].name}（${ROBOT_ATTRS[attr].desc}）。`,
      look: { chassis: i % 5, tool: Math.floor(i / 5) % 5, size: +(0.88 + (i % 4) * 0.05).toFixed(2) }
    });
  }
}
const MECH_ROBOT_MAP = {};
MECH_ROBOTS.forEach(r => { MECH_ROBOT_MAP[r.id] = r; });

/* 只有外形确实像巢的炮塔才是机械母巢；其它高稀有度炮塔保留自己的属性、攻击与技能。
   母巢不攻击、不放技能，只投放僚机。 */
const MECH_HIVE_RE = /巢|孵|蜂群|虫群|编队/;
let mechCursor = 0;
TOWERS.forEach(t => {
  t.elements = (t.elements || (t.element && t.element !== 'none' ? [t.element] : [])).filter(e => e !== 'mech');
  if (!MECH_HIVE_RE.test(t.name)) {
    t.mechRobot = null;
    return;
  }
  t.elements.push('mech');
  delete t.skill;
  const robot = MECH_ROBOTS[mechCursor++ % MECH_ROBOTS.length];
  t.mechRobot = robot.id;
  t.desc = `机械母巢型炮塔：自身不攻击、不放技能，只持续放出专属僚机「${robot.name}」。` + TOWER_RARITY_FLAVOR[t.rarity];
});

/* ================= 关卡路径模板 ================= */
const PATH_TEMPLATES = [
  [[0, 2], [16, 2], [16, 6], [4, 6], [4, 9], [19, 9]],
  [[0, 10], [6, 10], [6, 3], [13, 3], [13, 8], [19, 8]],
  [[0, 5], [4, 5], [4, 1], [9, 1], [9, 10], [15, 10], [15, 4], [19, 4]],
  [[0, 8], [3, 8], [3, 2], [8, 2], [8, 6], [12, 6], [12, 10], [19, 10]],
  [[0, 6], [2, 6], [2, 1], [7, 1], [7, 9], [11, 9], [11, 3], [16, 3], [16, 7], [19, 7]],
  [[0, 2], [5, 2], [5, 7], [10, 7], [10, 2], [14, 2], [14, 9], [19, 9]],
  [[0, 10], [2, 10], [2, 4], [6, 4], [6, 10], [10, 10], [10, 3], [15, 3], [15, 9], [19, 9]],
  [[0, 1], [4, 1], [4, 6], [9, 6], [9, 1], [13, 1], [13, 7], [16, 7], [16, 3], [19, 3]],
  [[0, 4], [7, 4], [7, 9], [12, 9], [12, 2], [17, 2], [17, 6], [19, 6]],
  [[0, 9], [4, 9], [4, 3], [8, 3], [8, 8], [13, 8], [13, 2], [18, 2], [18, 7], [19, 7]]
];

const WORLD_POOLS = [
  ['goblin', 'bat', 'skeleton', 'wolf', 'wyvern'],
  ['orc', 'spider', 'mage', 'golem', 'wyvern'],
  ['knight', 'banshee', 'wolf', 'golem', 'eye'],
  ['wraith', 'golem', 'ram', 'banshee', 'eye'],
  ['knight', 'banshee', 'wraith', 'mage', 'wyvern']
];

const BOSS_LEVELS = [];
for (let n = 10; n <= 500; n += 10) BOSS_LEVELS.push(n);

const LEVELS = [];
for (let w = 0; w < 5; w++) {
  for (let i = 0; i < 100; i++) {
    const g = w * 100 + i; // 0..499
    const tier = Math.min(8, 1 + Math.floor(g / 63));
    const poolAll = WORLD_POOLS[w].map((id, k) => {
      const t = Math.max(1, Math.min(8, tier - (k === 0 ? 0 : 1)));
      return id + '_' + t;
    });
    /* 第一个 boss 前只有 3 种普通怪，每击败一个 boss 增加一种 */
    const pool = poolAll.slice(0, Math.min(5, 3 + Math.floor(i / 10)));
    const isBoss = BOSS_LEVELS.indexOf(g + 1) >= 0;
    const bossIdx = BOSS_LEVELS.indexOf(g + 1);
    /* 越难的关卡精英越多：1 ~ 8 只 */
    const eliteCount = isBoss ? 0 : Math.min(8, 1 + Math.floor(g / 70));
    /* 精英同样在每个 boss 后解锁一种：3 → 12 */
    const eliteUnlock = Math.min(12, 3 + Math.floor(i / 10));
    const eliteIds = [];
    for (let k = 0; k < eliteCount; k++) {
      const idx = w * 12 + ((g * 7 + k * 5) % eliteUnlock);
      eliteIds.push(ELITES[idx].id);
    }
    LEVELS.push({
      global: g,
      world: w,
      index: i,
      name: `${WORLDS[w].name} · ${i + 1}`,
      carry: Math.min(8, 3 + w + Math.floor(i / 25)),
      waveCount: Math.min(10, 4 + Math.floor(i / 10)),
      path: PATH_TEMPLATES[(g * 3 + w * 5) % PATH_TEMPLATES.length],
      pool,
      tier,
      elite: eliteIds[0] || null,
      elites: eliteIds,
      boss: isBoss ? BOSSES[bossIdx % BOSSES.length].id : null
    });
  }
}

/* ================= 索引 ================= */
const TOWER_MAP = {};
TOWERS.forEach(t => TOWER_MAP[t.id] = t);
const DEVICE_MAP = {};
DEVICES.forEach(d => DEVICE_MAP[d.id] = d);
const CHIP_MAP = {};
CHIPS.forEach(c => CHIP_MAP[c.id] = c);
const ENEMY_MAP = {};
ENEMIES.concat(ELITES, BOSSES, ENDLESS_SPECIALS).forEach(e => ENEMY_MAP[e.id] = e);
const ITEM_MAP = {};
TOWERS.concat(DEVICES, CHIPS).forEach(it => ITEM_MAP[it.id] = it);

/* ================= 波次生成 ================= */
function makeWaves(cfg) {
  const waves = [];
  for (let w = 1; w <= cfg.waveCount; w++) {
    const list = [];
    const budget = 4 + w * 1.7 + (cfg.tier - 1) * 3;
    let spent = 0, i = 0;
    while (spent < budget) {
      const id = cfg.pool[i % cfg.pool.length];
      const def = ENEMY_MAP[id];
      list.push({ id, hpScale: 1 + (w - 1) * 0.06 });
      spent += 1 + def.hp / 1200;
      i++;
      if (list.length > 45) break;
    }
    /* 第一波不会出现飞行怪；若该关池子全是飞行单位，用普通地面怪顶上 */
    if (w === 1) {
      const ground = list.filter(x => {
        const d = ENEMY_MAP[x.id];
        return !d || !d.air;
      });
      if (ground.length) {
        waves.push(ground);
      } else {
        const fb = ENEMIES.find(e => !e.air) || ENEMIES[0];
        const n = Math.max(3, Math.min(list.length, 6));
        waves.push(Array.from({ length: n }, () => ({ id: fb.id, hpScale: 1 })));
      }
    } else {
      waves.push(list);
    }
  }

  /* 精英分散在最后几波，越难的关卡数量越多 */
  const elites = cfg.elites || (cfg.elite ? [cfg.elite] : []);
  const spread = Math.min(cfg.waveCount, Math.max(1, Math.ceil(elites.length / 2)));
  elites.forEach((id, k) => {
    const wi = cfg.waveCount - 1 - (k % spread);
    waves[Math.max(0, wi)].push({ id, hpScale: 1 });
  });

  if (cfg.boss) waves[cfg.waveCount - 1].push({ id: cfg.boss, hpScale: 1 });
  return waves;
}
