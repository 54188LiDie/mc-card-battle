/* ============================================================
   pve.js —— GOS 群星璀璨（PVE 星域共鸣）v32.56
   与 PVP 完全解耦：独立存档 / 独立界面 / 独立战斗
   数据源：window.CHARACTER_DEFINITIONS（local-server.js 导出的单一数据源）

   货币
     · 绿宝石（emerald）→ 共鸣（角色 + 武器）
     · 钻石（diamond）  → 本源共鸣（必出 4 星及以上角色）
   ============================================================ */
(function () {
  'use strict';

  var SAVE_KEY = 'pkzs_gos_v1';

  /* ---------- 共鸣消耗 ---------- */
  var GEM_COST = 10;        // 绿宝石 / 次共鸣
  var GEM_COST_10 = 100;    // 十连共鸣
  var DIA_COST = 10;        // 钻石 / 次本源共鸣
  var DIA_COST_10 = 100;    // 十连本源共鸣

  /* ---------- 角色星级 → 伤害倍率 ---------- */
  var STAR_DMG = { 3: 1.00, 4: 1.20, 5: 1.35, 6: 1.50 };
  var STAR_NAME = { 3: '三星', 4: '四星', 5: '五星', 6: '六星' };
  var STAR_COLOR = { 3: '#5aa9e6', 4: '#b46bff', 5: '#ffc857', 6: '#ff5a5a' };

  /* ---------- 角色稀有度 → 固有星级 ---------- */
  var RARITY_STAR = { common: 3, rare: 4, epic: 5, legendary: 6 };

  /* ---------- 战斗平衡系数（PVE 专属，不影响 PVP 数值） ---------- */
  var HP_MUL = 1.6;    // 角色基础生命放大
  var ATK_MUL = 2.4;   // 角色攻击放大
  var ENEMY_ACTION_RATIO = 0.5;  // 每回合出手的敌人比例（怪多时不会一拥而上）

  /* ---------- 武器表 ----------
     v32.61：5★/6★ 高阶武器带被动（服务端战斗真实生效）：
       burn    燃烧   —— 普攻附加灼烧（2回合×3伤害）
       elem    元素附着 —— 普攻变为火属性（灼热）伤害
       amp     增伤   —— 普攻与技能伤害 +15%
       corrode 腐蚀   —— 普攻命中使目标护甲 -1（最低 0，本场生效）
     suit：武器类型对应职业（匹配时角色攻击 +12%） */
  var SUIT_CLASS = { '剑': '战士', '弓': '射手', '杖': '法师', '短刃': '刺客', '盾': '坦克', '戟': '战士', '斧': '战士' };
  // v32.87 双职业联动武器（如苍杀：战士 / 刺客都能吃联动加成）
  function weaponSuitClasses(def) {
    if (!def) return [];
    if (Array.isArray(def.suitClasses) && def.suitClasses.length) return def.suitClasses.slice();
    return SUIT_CLASS[def.type] ? [SUIT_CLASS[def.type]] : [];
  }
  var WEAPON_DEFS = {
    w3_wood: { id: 'w3_wood', name: '木剑', star: 3, icon: '🗡️', atk: 2, type: '剑' },
    w3_iron: { id: 'w3_iron', name: '铁剑', star: 3, icon: '⚔️', atk: 3, type: '剑' },
    w3_bow: { id: 'w3_bow', name: '短弓', star: 3, icon: '🏹', atk: 2, type: '弓' },
    w3_rod: { id: 'w3_rod', name: '木法杖', star: 3, icon: '🪄', atk: 2, type: '杖' },
    w3_shield: { id: 'w3_shield', name: '木盾', star: 3, icon: '🛡️', atk: 1, hp: 8, type: '盾' },
    w4_diamond: { id: 'w4_diamond', name: '钻石剑', star: 4, icon: '💠', atk: 6, type: '剑' },
    w4_longbow: { id: 'w4_longbow', name: '精铁长弓', star: 4, icon: '🎯', atk: 5, type: '弓' },
    w4_dagger: { id: 'w4_dagger', name: '暗影匕首', star: 4, icon: '🔪', atk: 7, type: '短刃' },
    w5_nether: { id: 'w5_nether', name: '下界合金剑', star: 5, icon: '🔥', atk: 11, type: '剑',
      passive: { id: 'burn', name: '余烬灼烧', desc: '普攻附加灼烧：2回合内每回合3点伤害', icon: '🔥' } },
    w5_ender: { id: 'w5_ender', name: '末影长弓', star: 5, icon: '🌌', atk: 10, type: '弓',
      passive: { id: 'elem', name: '末影附着', desc: '普攻附带火属性（灼热）伤害', icon: '🌌' } },
    w6_genesis: { id: 'w6_genesis', name: '创世之刃', star: 6, icon: '🌟', atk: 18, type: '剑', image: 'images/w6_genesis.jpg', 
      passive: { id: 'corrode', name: '创世腐蚀', desc: '普攻命中使目标护甲-1（最低0，本场生效）', icon: '🟢' } },
    w6_final: { id: 'w6_final', name: '终焉法杖', star: 6, icon: '🔮', atk: 16, type: '杖', image: 'images/w6_final.jpg', 
      passive: { id: 'amp', name: '终焉增幅', desc: '普攻与技能伤害+15%', icon: '🟣' } },
    /* v32.87 新武器 */
    w6_cangsha: { id: 'w6_cangsha', name: '苍杀', star: 6, icon: '💀', atk: 15, type: '剑', image: 'images/w6_cangsha.jpg', 
      suitClasses: ['战士', '刺客'],
      passive: { id: 'cangsha_crit', name: '苍杀·追命', desc: '每次普攻使暴击率+2%、暴击伤害+1%（最多叠20层，本场有效）', icon: '💀' } },
    w6_heavenfall: { id: 'w6_heavenfall', name: '天堂陨落长弓', star: 6, icon: '🌠', atk: 12, type: '弓', image: 'images/w6_heavenfall.jpg', 
      passive: { id: 'arrow_rain', name: '天堂陨落', desc: '普攻命中后降下箭雨，对目标周围1格内敌人造成10点伤害（随攻击力提升）', icon: '🌠' } },
    w5_poison_halberd: { id: 'w5_poison_halberd', name: '淬毒戟', star: 5, icon: '🔱', atk: 6, type: '戟',
      passive: { id: 'erode', name: '淬毒侵蚀', desc: '技能命中使目标护甲-1（最低0，本场生效）', icon: '🧪' } },
    w4_iron_sharp: { id: 'w4_iron_sharp', name: '铁剑·锋利1', star: 4, icon: '🗡️', atk: 4, type: '剑',
      passive: { id: 'sharp_next', name: '锋利', desc: '释放技能后，下一次普攻伤害+40%', icon: '✨' } },
    /* v32.94 新 6★武器：stats 为进入服务端战斗的数值属性（老武器无此字段，行为不变） */
    w6_universe: { id: 'w6_universe', name: '寰宇支配之剑', star: 6, icon: '🌌', atk: 20, type: '剑', image: 'images/w6_universe.jpg', 
      stats: { atk: 20, crit: 0.10 },
      passive: { id: 'universe_sword', name: '破甲·寰宇', desc: '+10%暴击；使用大招后下3次普攻必定暴击', icon: '🌌' } },
    w6_inferno: { id: 'w6_inferno', name: '炼狱弑神刀', star: 6, icon: '🔥', atk: 7, type: '短刃',
      stats: { atk: 7 },
      passive: { id: 'inferno_blade', name: '炼狱弑神', desc: '技能伤害变为火属性并附带5%已损血量，对燃烧目标伤害×2', icon: '🔥' } },
    w6_blood_shadow: { id: 'w6_blood_shadow', name: '血影刀', star: 6, icon: '🩸', atk: 10, type: '短刃', image: 'images/w6_blood_shadow.jpg', 
      suitClasses: ['战士', '刺客'],
      stats: { atk: 10 },
      passive: { id: 'blood_shadow_blade', name: '血影双形态', desc: '镰刀形态：普攻2格范围伤害并流血；使用大招后切换太刀形态（技能伤害+20%，用技能使下次普攻全技能CD-1）', icon: '🩸' } },
    w6_yamato: { id: 'w6_yamato', name: '阎魔刀', star: 6, icon: '⚔️', atk: 0, type: '剑',
      stats: { atkPct: 0.20 },
      passive: { id: 'yamato', name: '阎魔刀·斩刺挑', desc: '攻击+20%，替换原技能组为8技能：1斩/2挑/3刺/R虚无刀界/T五月雨/Y幻影剑/U次元斩/I次元斩·极，每回合各限1次', icon: '⚔️' } },
    /* v32.97 新 6★武器：法师 / 射手 / 辅助坦克 */
    w6_judgment: { id: 'w6_judgment', name: '裁决', star: 6, icon: '⚖️', atk: 16, type: '杖', image: 'images/w6_judgment.jpg', 
      passive: { id: 'judgment', name: '裁决', desc: '+30%技能吸血，+20%技能伤害；造成伤害后目标回血效率-30%（持续2回合）', icon: '⚖️' } },
    w6_ancient_codex: { id: 'w6_ancient_codex', name: '远古法典', star: 6, icon: '📜', atk: 15, type: '杖',
      passive: { id: 'ancient_codex', name: '远古法典', desc: '+50%技能伤害；每造成10点技能伤害使技能伤害+4%（最高10层，+40%）', icon: '📜' } },
    w6_fortress_bow: { id: 'w6_fortress_bow', name: '守城重弓', star: 6, icon: '🏹', atk: 15, type: '弓', image: 'images/w6_fortress_bow.jpg', 
      stats: { atk: 15 },
      passive: { id: 'fortress_bow', name: '守城重弓', desc: '+15攻击，攻击距离+2，无视目标75%护甲', icon: '🏹' } },
    w6_emerald_orb: { id: 'w6_emerald_orb', name: '绿宝石法球', star: 6, icon: '💚', atk: 8, type: '盾', image: 'images/w6_emerald_orb.jpg', 
      suitClasses: ['辅助', '坦克'],
      stats: { hpPct: 0.50 },
      passive: { id: 'emerald_orb', name: '绿宝石法球', desc: '+50%生命上限；治疗/护盾效率+40%', icon: '💚' } },
    w6_revival_staff: { id: 'w6_revival_staff', name: '复苏之杖', star: 6, icon: '🌿', atk: 3, type: '杖', image: 'images/w6_revival_staff.jpg', 
      suitClasses: ['辅助'],
      stats: { atk: 3 },
      passive: { id: 'revival_staff', name: '复苏之杖', desc: '+3攻击；治疗目标时额外为其回复10%生命上限', icon: '🌿' } },
    /* v33.04 第七章 · 遗页 章末奖励 */
    w7_nameless_quill: { id: 'w7_nameless_quill', name: '无名之羽', star: 6, icon: '🪶', atk: 14, type: '杖',
      stats: { atk: 14 },
      passive: { id: 'nameless_quill', name: '无名之羽', desc: '+14攻击；普攻无视目标30%护甲；击杀后回复自身10%生命（记起一个名字）', icon: '🪶' } },
    /* v33.08 第八章 · 村民王国 章末奖励 */
    w8_crown_shard: { id: 'w8_crown_shard', name: '碎冠之刃', star: 6, icon: '👑', atk: 17, type: '剑',
      stats: { atk: 17 },
      passive: { id: 'crown_shard', name: '碎冠之刃', desc: '+17攻击；对护甲高于自己的目标伤害+35%（王冠的重量，压在比你更弱的人身上）', icon: '👑' } },
    /* v33.13 第九章 · 地下实验室 章末奖励 */
    w9_lab_core: { id: 'w9_lab_core', name: '无名核心', star: 6, icon: '🧬', atk: 19, type: '杖', image: 'images/w9_lab_core.jpg', 
      stats: { atk: 19 },
      passive: { id: 'lab_core', name: '无名核心', desc: '+19攻击；对带有诅咒/控制状态的目标伤害+40%；击杀回血 8%（从编号里抢回名字）', icon: '🧬' } },
    /* v33.44 第十二章 · 白银之城 章末奖励 */
    w12_silver_edge: { id: 'w12_silver_edge', name: '白银之刃', star: 6, icon: '⚔️', atk: 20, type: '剑', image: 'images/w12_silver_edge.jpg', 
      stats: { atk: 20 },
      passive: { id: 'silver_edge', name: '白银之刃', desc: '+20攻击；对护甲8以上的目标伤害+25%（刺穿锁国的墙）', icon: '⚔️' } },
    /* v33.67 第三幕续 · 格灵岛入侵 章末奖励 */
    w13_grinn_edge: { id: 'w13_grinn_edge', name: '破舰·格灵之刃', star: 6, icon: '⚓', atk: 24, type: '剑', image: 'images/w13_grinn_edge.jpg', 
      stats: { atk: 24 },
      passive: { id: 'grinn_edge', name: '破舰', desc: '+24攻击；对水域中的敌人伤害+30%，击沉舰船类目标时回复15%血量', icon: '⚓' } },
    /* v33.70 第十三章 · 格灵岛反攻 章末奖励 */
    w14_grinn_core: { id: 'w14_grinn_core', name: '岛核·格灵之心', star: 6, icon: '👑', atk: 30, type: '剑', image: 'images/w14_grinn_core.jpg', 
      stats: { atk: 30 },
      passive: { id: 'grinn_core', name: '岛核共鸣', desc: '+30攻击；血量越低伤害越高（最多+35%），击破召唤物或脉格类目标时回复10%血量', icon: '👑' } },
    /* v33.36 新 6★武器：屠刀 · 血崩 */
    w6_butcher: { id: 'w6_butcher', name: '屠刀', star: 6, icon: '🔪', atk: 12, type: '短刃', image: 'images/w6_butcher.jpg', 
      stats: { atk: 12 },
      passive: { id: 'butcher_blood', name: '血崩', desc: '+25%技能伤害；每次使用技能额外造成9%目标已损血量的伤害，恢复自身20%血量，并获得5%此次伤害的额外血量上限加成', icon: '🩸' } },
    /* v33.51 新 6★武器：星辉剑 / 红斧 / 电磁三叉戟 / 曜黑盾 */
    w6_starlight: { id: 'w6_starlight', name: '星辉剑', star: 6, icon: '🌟', atk: 7, type: '剑',
      // v33.52：星辉剑为刺客武器（显式覆盖 type=剑 默认映射的战士）
      suitClasses: ['刺客'],
      stats: { atk: 7, skillFlat: 2, cdReduce: 1 },
      passive: { id: 'starlight_sword', name: '夜幕', desc: '+7攻击；基础技能伤害+2，所有技能冷却-1；对带有寂夜的目标造成的伤害+55%', icon: '🌟' } },
    w6_red_axe: { id: 'w6_red_axe', name: '红斧', star: 6, icon: '🪓', atk: 8, type: '斧', image: 'images/w6_red_axe.jpg', 
      stats: { atk: 8, atkRange: 1, move: 1, armorPiercePct: 0.40 },
      passive: { id: 'red_axe', name: '裂甲', desc: '攻击距离+1，移动距离+1，获得40%破甲', icon: '🪓' } },
    w6_emerald_trident: { id: 'w6_emerald_trident', name: '电磁三叉戟', star: 6, icon: '🔱', atk: 12, type: '戟', image: 'images/w6_emerald_trident.jpg', 
      stats: { atk: 12 },
      passive: { id: 'emerald_trident', name: '雷噬回锋', desc: '+12攻击；释放【三叉戟狂欢】时将爆炸后的三叉戟召回，对召回路径上的目标造成10点电磁伤害', icon: '🔱' } },
    w6_obsidian_shield: { id: 'w6_obsidian_shield', name: '曜黑盾', star: 6, icon: '🛡️', atk: 2, type: '盾',
      stats: { atk: 2, armor: 3 },
      passive: { id: 'obsidian_shield', name: '汲血为盾', desc: '+2攻击、+3护甲；每回合吸收周围3格内敌人5%血量转化为自身护盾', icon: '🛡️' } },
    /* v33.62 新 6★武器：蛇刃（撕咬） */
    w6_snake_blade: { id: 'w6_snake_blade', name: '蛇刃', star: 6, icon: '🐍', atk: 14, type: '剑', image: 'images/w6_snake_blade.jpg', 
      stats: { atk: 14, atkRange: 2 },
      passive: { id: 'snake_bite', name: '撕咬', desc: '普攻距离+2；命中后对目标连续撕咬5次，每次造成10%普攻伤害并削减1点护甲', icon: '🐍' } },
    /* v33.76 新 6★武器：血怒 */
    w15_blood_rage: { id: 'w15_blood_rage', name: '血怒', star: 6, icon: '🩸', atk: 10, type: '短刃', image: 'images/w15_blood_rage.jpg', 
      stats: { atk: 10, armorPiercePct: 0.20 },
      passive: { id: 'blood_rage', name: '血怒', desc: '+10攻击、永久20%破甲；每5个大回合获得1张【力量药水】', icon: '🩸' } }
  };
  var WEAPON_POOL = {
    3: ['w3_wood', 'w3_iron', 'w3_bow', 'w3_rod', 'w3_shield'],
    4: ['w4_diamond', 'w4_longbow', 'w4_dagger', 'w4_iron_sharp'],
    5: ['w5_nether', 'w5_ender', 'w5_poison_halberd'],
    6: ['w6_genesis', 'w6_final', 'w6_cangsha', 'w6_heavenfall', 'w6_universe', 'w6_inferno', 'w6_blood_shadow', 'w6_yamato',
      'w6_judgment', 'w6_ancient_codex', 'w6_fortress_bow', 'w6_emerald_orb', 'w6_revival_staff', 'w7_nameless_quill',
      'w6_starlight', 'w6_red_axe', 'w6_emerald_trident', 'w6_obsidian_shield', 'w6_snake_blade',
      'w8_crown_shard', 'w6_butcher', 'w15_blood_rage']
  };

  /* ---------- 装备表 ---------- */
  var GEAR_DEFS = {
    g_leather: { id: 'g_leather', name: '皮革护甲', star: 3, icon: '🥾', armor: 1, hp: 5 },
    g_iron: { id: 'g_iron', name: '铁护甲', star: 3, icon: '🪖', armor: 2, hp: 10 },
    g_diamond: { id: 'g_diamond', name: '钻石护甲', star: 4, icon: '🔷', armor: 3, hp: 18 },
    g_nether: { id: 'g_nether', name: '合金护甲', star: 5, icon: '🔥', armor: 5, hp: 30 },
    /* v32.93 新 6★护甲：词条在服务端战斗真实生效 */
    g_night_veil: { id: 'g_night_veil', name: '夜铠', star: 6, icon: '🌑', armor: 5, hp: 10,
      passive: { id: 'night_veil', name: '夜影闪袭', desc: '每次闪避后，下一次攻击（普攻和技能）必定暴击', icon: '🌑' } },
    g_zhaoyang: { id: 'g_zhaoyang', name: '昭阳', star: 6, icon: '☀️', armor: 4, hp: 15,
      passive: { id: 'zhaoyang', name: '昭阳护佑', desc: '普攻命中获得5+5%最大生命的护盾', icon: '☀️' } },
    /* v32.94 新 6★护甲：stats 为进入服务端战斗的数值属性 */
    g_swift_boots: { id: 'g_swift_boots', name: '疾影鞋', star: 6, icon: '👟', armor: 3, hp: 10,
      stats: { armor: 3, hpPct: 0.10, move: 1 },
      passive: { id: 'swift_boots', name: '疾影', desc: '移速+1，每回合获得2张“闪”', icon: '👟' } },
    g_aurora: { id: 'g_aurora', name: '极光铠', star: 6, icon: '🌈', armor: 7, hp: 20,
      stats: { armor: 7, hpPct: 0.20 },
      passive: { id: 'aurora_armor', name: '极光庇护', desc: '受到单次伤害超过45%最大生命时，回复20%最大生命', icon: '🌈' } },
    g_thunder_flame: { id: 'g_thunder_flame', name: '雷炎', star: 6, icon: '⚡', armor: 4, hp: 15,
      stats: { armor: 4, hpPct: 0.15 },
      passive: { id: 'thunder_flame_armor', name: '雷炎附体', desc: '造成的属性伤害+35%', icon: '⚡' } },
    g_nightwatch: { id: 'g_nightwatch', name: '守夜人斗篷', star: 6, icon: '🌃', armor: 2, hp: 5,
      stats: { armor: 2, hpPct: 0.05 },
      passive: { id: 'nightwatch_cloak', name: '守夜复生', desc: '获得1次复生（致命伤害时满血复活）', icon: '🌃' } },
    g_lava: { id: 'g_lava', name: '崅炎重铠', star: 6, icon: '🌋', armor: 8, hp: 20,
      stats: { armor: 8, hpPct: 0.20 },
      passive: { id: 'lava_armor', name: '熔岩灼界', desc: '每回合灼烧2格内所有敌人（施加燃烧）', icon: '🌋' } },
    /* v33.51 新 6★护甲：海神护甲 / 巨兽守护 */
    g_sea_god: { id: 'g_sea_god', name: '海神护甲', star: 6, icon: '🌊', armor: 5, hp: 25,
      stats: { armor: 5, hpPct: 0.25 },
      passive: { id: 'sea_god', name: '潮涌', desc: '+5护甲；在水中可以普攻，且造成的电磁伤害+5', icon: '🌊' } },
    g_beast_guard: { id: 'g_beast_guard', name: '巨兽守护', star: 6, icon: '🐗', armor: 6, hp: 30,
      stats: { armor: 6, hpPct: 0.30 },
      passive: { id: 'beast_guard', name: '巨兽之息', desc: '+6护甲；每回合增加3%生命上限', icon: '🐗' } },
    /* v33.76 新 6★护甲：护腕 */
    g_wrist_guard: { id: 'g_wrist_guard', name: '护腕', star: 6, icon: '🧤', armor: 2, hp: 10,
      stats: { armor: 2 },
      passive: { id: 'wrist_guard', name: '血怒护腕', desc: '+2护甲、+20%韧性（受到伤害-20%）；血量越低伤害越高（最高200%）。TV-壹专属：蓄意轰拳献祭50%当前血量换取67%增伤，护盾>300时转化为血量并提升上限', icon: '🧤' } },
    /* v33.76 新 6★护甲：远古重铠 */
    g_ancient_armor: { id: 'g_ancient_armor', name: '远古重铠', star: 6, icon: '🛡️', armor: 12, hp: 50,
      stats: { armor: 12, hp: 50, hpPct: 0.60 },
      passive: { id: 'ancient_power', name: '远古力量', desc: '+12护甲、+50血量、+60%生命上限；每回合回复10%最大生命', icon: '🛡️' } },
    /* v33.80 新 6★护甲：墨蝶守护（被动永久霸体，PVE 与无极限均生效） */
    g_moth_guard: { id: 'g_moth_guard', name: '墨蝶守护', star: 6, icon: '🦋', armor: 17, hp: 20,
      stats: { armor: 17, hp: 20 },
      passive: { id: 'moth_guard', name: '墨蝶守护', desc: '+17护甲、+20生命；永久霸体（免疫一切控制）', icon: '🦋' } }
  };
  /* v32.65 抽卡可出护甲：普通共鸣的武器位有 25% 概率改为掉落同星级护甲
     v32.93：6★ 神兵池专属两件护甲也进入普通共鸣的 6★护甲掉落（不进角色池）
     v32.94：新增 5 件 6★护甲 */
  var GEAR_POOL = {
    3: ['g_leather', 'g_iron'],
    4: ['g_diamond'],
    5: ['g_nether'],
    6: ['g_night_veil', 'g_zhaoyang', 'g_swift_boots', 'g_aurora', 'g_thunder_flame', 'g_nightwatch', 'g_lava', 'g_sea_god', 'g_beast_guard', 'g_wrist_guard', 'g_ancient_armor', 'g_moth_guard']
  };

  /* ============================================================
     v34.04 饰品系统（PVE）
       · 每名角色 2 个饰品栏，饰品由副本掉落（不进共鸣池）
       · 饰品提供「基础效果」= 面板数值（攻击 / 生命 / 护甲 / 暴击），
         并带专属被动词条（passive），进入战斗后由服务端真实结算
       · 饰品与护甲/武器一样按星级分档，共享背包（accBag）
     ============================================================ */
  var ACC_DEFS = {
    a_atk_ring: { id: 'a_atk_ring', name: '力量指环', star: 3, icon: '💍', stats: { atk: 2 },
      passive: { id: 'acc_atk', name: '锋锐', desc: '攻击力+2', icon: '💍' } },
    a_hp_amulet: { id: 'a_hp_amulet', name: '生命护符', star: 3, icon: '📿', stats: { hp: 10 },
      passive: { id: 'acc_hp', name: '坚韧', desc: '生命上限+10', icon: '📿' } },
    a_armor_band: { id: 'a_armor_band', name: '守护手环', star: 3, icon: '🔮', stats: { armor: 1 },
      passive: { id: 'acc_armor', name: '壁垒', desc: '护甲+1', icon: '🔮' } },
    a_crit_pendant: { id: 'a_crit_pendant', name: '精密吊坠', star: 4, icon: '🎯', stats: { crit: 0.05 },
      passive: { id: 'acc_crit', name: '精密', desc: '暴击率+5%', icon: '🎯' } },
    a_vamp_fang: { id: 'a_vamp_fang', name: '吸血獠牙', star: 4, icon: '🦷', stats: { atk: 1 },
      passive: { id: 'acc_lifesteal', name: '嗜血', desc: '普攻伤害的15%回复生命', icon: '🦷' } },
    a_pierce_eye: { id: 'a_pierce_eye', name: '破甲之眼', star: 5, icon: '👁️', stats: { atk: 2 },
      passive: { id: 'acc_pierce', name: '洞悉', desc: '无视目标30%护甲', icon: '👁️' } },
    a_crit_crown: { id: 'a_crit_crown', name: '暴君之冠', star: 5, icon: '👑', stats: { crit: 0.10, atk: 2 },
      passive: { id: 'acc_critdmg', name: '暴君', desc: '暴击率+10%，暴击伤害+50%', icon: '👑' } },
    a_titan_core: { id: 'a_titan_core', name: '泰坦之心', star: 6, icon: '💎', stats: { hp: 40, armor: 4 },
      passive: { id: 'acc_titan', name: '泰坦', desc: '生命上限+40、护甲+4，受到伤害-10%', icon: '💎' } },
    a_storm_sigil: { id: 'a_storm_sigil', name: '风暴徽记', star: 6, icon: '⚡', stats: { atk: 4, crit: 0.10 },
      passive: { id: 'acc_storm', name: '风暴', desc: '攻击+4、暴击率+10%，技能伤害+20%', icon: '⚡' } },
    // v34.07 新增 12 件饰品（5★×11 + 6★×1），副本掉落
    a_fire_heart: { id: 'a_fire_heart', name: '烈火之心', star: 5, icon: '🔥', stats: { atk: 2 },
      passive: { id: 'acc_burn_aura', name: '燃烧', desc: '周围2格敌人每回合受到1次燃烧', icon: '🔥' } },
    a_prophet_eye: { id: 'a_prophet_eye', name: '预言之眼', star: 5, icon: '👁️', stats: { crit: 0.05 },
      passive: { id: 'acc_prophecy', name: '预言', desc: '对攻击你的目标造成减速（冷却1回合）', icon: '👁️' } },
    a_dark_erosion: { id: 'a_dark_erosion', name: '黑暗侵蚀', star: 5, icon: '🌑', stats: { atk: 2 },
      passive: { id: 'acc_dark_night', name: '暗夜', desc: '获得60%破甲', icon: '🌑' } },
    a_tree_guard: { id: 'a_tree_guard', name: '树灵守护', star: 5, icon: '🌳', stats: { hp: 20 },
      passive: { id: 'acc_life', name: '生命', desc: '每回合回复15%血量', icon: '🌳' } },
    a_berserk_core: { id: 'a_berserk_core', name: '狂暴核心', star: 5, icon: '💢', stats: { atk: 2 },
      passive: { id: 'acc_frenzy', name: '狂击', desc: '普攻次数+1', icon: '💢' } },
    a_clear_mirror: { id: 'a_clear_mirror', name: '明晰镜', star: 5, icon: '🪞', stats: { crit: 0.05 },
      passive: { id: 'acc_insight', name: '识破', desc: '暴击伤害+50%', icon: '🪞' } },
    a_dyson_sphere: { id: 'a_dyson_sphere', name: '戴森球', star: 5, icon: '🔆', stats: { atk: 3 },
      passive: { id: 'acc_devour', name: '吞噬', desc: '技能伤害+75%', icon: '🔆' } },
    a_god_bane: { id: 'a_god_bane', name: '鬼神引', star: 6, icon: '🗡️', stats: { atk: 4 },
      passive: { id: 'acc_burnout', name: '燃尽本源', desc: '每回合失去15%生命（最多75%），自身所有伤害+80%×扣血回合数', icon: '🗡️' } },
    a_raging_wave: { id: 'a_raging_wave', name: '怒涛', star: 5, icon: '🌊', stats: { hp: 15 },
      passive: { id: 'acc_rage_wave', name: '怒涛', desc: '在水中时所有伤害+50%，每回合回复10%血量', icon: '🌊' } },
    a_source_core: { id: 'a_source_core', name: '源能核心', star: 5, icon: '⚡', stats: { atk: 2 },
      passive: { id: 'acc_source_core', name: '源能', desc: '电磁和灼热伤害+85%', icon: '⚡' } },
    a_named_blade: { id: 'a_named_blade', name: '名刀司命', star: 5, icon: '⚔️', stats: { atk: 2 },
      passive: { id: 'acc_kusanagi', name: '司命', desc: '免疫一次死亡并获得3回合无敌', icon: '⚔️' } },
    a_butler_orb: { id: 'a_butler_orb', name: '执事法球', star: 5, icon: '🔮', stats: { atk: 1, crit: 0.05 },
      passive: { id: 'acc_butler_orb', name: '执事', desc: '获得40%冷却缩减', icon: '🔮' } },
    // v34.26 新增：金坷垃——多形态角色开局自选形态
    a_jin_kela: { id: 'a_jin_kela', name: '金坷垃', star: 6, icon: '🌾', stats: { atk: 2 },
      passive: { id: 'acc_form_choice', name: '开局变形', desc: '拥有多个形态的角色开局可自选形态出战（李蝶一号/蛇刃Him）', icon: '🌾' } },
    // v1.0.3 新年限定活动：特殊饰品「新年夜」——活动任务礼包限定，不进掉落池
    a_new_year_eve: { id: 'a_new_year_eve', name: '新年夜', star: 6, icon: '🎆', stats: {},
      passive: { id: 'acc_new_year_base', name: '跨年焰火', desc: '基础数值+20%（攻击/护甲/生命上限），技能伤害+50%', icon: '🎆' } }
  };
  var ACC_POOL = {
    3: ['a_atk_ring', 'a_hp_amulet', 'a_armor_band'],
    4: ['a_crit_pendant', 'a_vamp_fang'],
    5: ['a_pierce_eye', 'a_crit_crown', 'a_fire_heart', 'a_prophet_eye', 'a_dark_erosion', 'a_tree_guard',
        'a_berserk_core', 'a_clear_mirror', 'a_dyson_sphere', 'a_raging_wave', 'a_source_core', 'a_named_blade', 'a_butler_orb'],
    6: ['a_titan_core', 'a_storm_sigil', 'a_god_bane', 'a_jin_kela']
  };
  // 按星级随机取一件饰品（副本掉落用）
  function pickAccByStar(star) {
    var pool = ACC_POOL[star] || ACC_POOL[3];
    return pool[Math.floor(Math.random() * pool.length)];
  }

  // v34.08 饰品爆率：普通15% / 困难50% / 地狱必出1件且再概率出第2件（50%）。
  // 替换原「首通必掉1件」规则：每次通关（含重复挑战）都按当前难度掷骰。
  var ACC_DROP_RATE = { normal: 0.15, hard: 0.50, hell: 1 };
  var ACC_HELL_EXTRA_RATE = 0.50; // 地狱必出1件后，额外第2件的概率
  // rollAccDrops(diff, star) → 饰品 defId 数组（可能为空）。同款不重复入包由调用方去重。
  function rollAccDrops(diff, star) {
    var d = (diff === 'hard' || diff === 'hell') ? diff : 'normal';
    var out = [];
    // 测试钩子：__forceAccDrop 可强制掉落数量（0/1/2），用于稳定断言；正常游玩不设置。
    var forced = (typeof window !== 'undefined' && window.__forceAccDrop !== undefined) ? window.__forceAccDrop : null;
    if (d === 'hell') {
      out.push(pickAccByStar(star));
      if (forced !== null ? forced >= 2 : (Math.random() < ACC_HELL_EXTRA_RATE)) out.push(pickAccByStar(star));
    } else {
      var rate = ACC_DROP_RATE[d];
      if (forced !== null ? forced >= 1 : (Math.random() < rate)) out.push(pickAccByStar(star));
    }
    return out;
  }

  /* ============================================================
     v32.73 等级系统（角色 / 武器）
       · 经验来源：局内每击杀 1 个目标 +1，通关 +2
       · 角色：1-90 级，每段升级消耗经验不同，每 5 级台阶加护甲
       · 武器：1-90 级，同样经验消耗，只加攻击（含技能伤害 / 燃烧凋零 / 回血按血量加成）
       · 20/40/60/80 级需要突破（消耗副本材料）
     ============================================================ */
  /* ============================================================
     v33.07 关卡难度（普通 / 困难 / 地狱）
       · 困难模式怪物强度随「出战队伍平均等级」提升，且始终高于普通
       · Lv.1 → ×1.30；每升 1 级 +0.012；上限 ×2.40（等级加成）
       · 困难模式怪物血量 = 2 × 等级加成（Lv.1 即 ×2.60），再乘玩家等级加成
       · 地狱模式比困难更强（Lv.1 ×5.0 / 每级 +0.05 / 上限 ×8.0），BOSS 血量下限 10000，怪物获得【地狱狂热】
       · 解锁条件（v33.08 修正）：通关「某关困难」仅解锁「该关地狱」，不解锁其他关卡
       · 服务端 pveDifficultyScale 使用同一组常量，前端仅用于展示与传参
     ============================================================ */
  var DIFFICULTIES = {
    normal: { id: 'normal', name: '普通', icon: '🛡️' },
    hard:   { id: 'hard',   name: '困难', icon: '🔥' },
    hell:   { id: 'hell',   name: '地狱', icon: '💀' }
  };
  var HARD_BASE = 1.30, HARD_PER_LEVEL = 0.012, HARD_MAX = 2.40;
  var HELL_BASE = 5.00, HELL_PER_LEVEL = 0.05, HELL_MAX = 8.00, HELL_BOSS_HP_FLOOR = 10000;

  function hardMobScale(playerLevel) {
    var lv = Math.max(1, Math.min(90, Math.round(playerLevel || 1)));
    return Math.min(HARD_MAX, HARD_BASE + (lv - 1) * HARD_PER_LEVEL);
  }
  function hellMobScale(playerLevel) {
    var lv = Math.max(1, Math.min(90, Math.round(playerLevel || 1)));
    return Math.min(HELL_MAX, HELL_BASE + (lv - 1) * HELL_PER_LEVEL);
  }

  /* ============================================================
     v33.53 危机合约：重启测试（独立于剧情的 PVE 模式）
     ============================================================ */
  var CONTRACT_WAVES = [
    { label: '第一波', enemies: [{ kind: 'zombie', count: 5 }] },
    { label: '第二波', enemies: [{ kind: 'zombie', count: 3 }, { kind: 'skeleton', count: 2 }, { kind: 'creeper', count: 1 }] },
    { label: '第三波', enemies: [{ kind: 'zombie', count: 2 }, { kind: 'boss_warden', count: 1, bossHpFloor: 10000 }] }
  ];
  var CONTRACT_TAGS = [
    { id: 'regen', name: '再生', icon: '♻️', desc: '敌人被击败后能复活1次', max: 1 },
    { id: 'resistance', name: '抗性', icon: '🛡️', desc: '连续受到相同伤害会产生抗性减免（最高75%）', max: 1 },
    { id: 'vitality', name: '活力', icon: '💚', desc: '敌人血量提升120%；2级提升240%', max: 2 },
    { id: 'power', name: '力量', icon: '💪', desc: '敌人伤害增加60%；2级增加120%', max: 2 },
    { id: 'immune', name: '免疫', icon: '🚫', desc: '敌人受到3次伤害后免疫下次伤害', max: 1 },
    { id: 'recovery', name: '回复', icon: '💞', desc: '敌人每回合回复5%血量；2级回复10%', max: 2 },
    { id: 'speed', name: '速度', icon: '💨', desc: '敌人每回合移动2次', max: 1 },
    { id: 'clone', name: '复制', icon: '👥', desc: '敌人数量×2', max: 1 },
    { id: 'decapitate', name: '斩首', icon: '⚔️', desc: '怪物优先攻击输出最高的角色', max: 1 }
  ];
  var CONTRACT_LIMITS = [
    { id: 'bind', name: '束缚', icon: '⛓️', desc: '不能闪避（MISS仍可使用）', max: 1 },
    { id: 'weak', name: '虚弱', icon: '🩸', desc: '造成伤害减少20%；2级减少40%', max: 2 },
    { id: 'slow', name: '缓慢', icon: '🐌', desc: '移动距离-1', max: 1 },
    { id: 'fragile', name: '脆弱', icon: '💔', desc: '受到伤害增加50%', max: 1 },
    { id: 'silence', name: '沉默', icon: '🤐', desc: '技能伤害-40%', max: 1 },
    { id: 'noSkill', name: '禁技', icon: '🔒', desc: '一回合只能用1个技能', max: 1 },
    { id: 'fatigue', name: '疲劳', icon: '😵', desc: '每5回合眩晕跳过下回合', max: 1 }
  ];
  var contractPick = { tags: {}, limits: {} };
  function contractCount() {
    var n = 0;
    Object.keys(contractPick.tags).forEach(function (k) { if (contractPick.tags[k] > 0) n++; });
    Object.keys(contractPick.limits).forEach(function (k) { if (contractPick.limits[k] > 0) n++; });
    return n;
  }
  function contractReward(cnt, win) {
    if (!win) return { emerald: 0, diamond: 0, exp: 0 };
    return {
      emerald: 60 + cnt * 35,
      diamond: cnt >= 10 ? 3 : (cnt >= 5 ? 1 : 0),
      exp: 40 + cnt * 12
    };
  }
  // v33.08 地狱解锁改为按关卡：通关某关困难，只解锁该关地狱。
  // 传入 stageId 时按关精确判定；不传时返回"是否至少有一关已解锁"（兼容全局难度条/旧调用）。
  function hellUnlocked(stageId) {
    var s = state();
    var map = s.hellUnlockedStages || {};
    if (stageId != null) return map[stageId] === true;
    return Object.keys(map).some(function (k) { return map[k] === true; }) || s.hellUnlocked === true;
  }
  function difficulty() {
    var d = state().difficulty;
    return (d === 'hard' || d === 'hell') ? d : 'normal';
  }
  // v33.13 幕切换：主界面选第一幕/第二幕，记住选择并重绘关卡列表
  function setAct(act) {
    var s = state();
    var a = parseInt(act, 10);
    if (a !== 1 && a !== 2 && a !== 3) return;
    var changed = s.currentAct !== a;
    s.currentAct = a;
    save();
    renderStages();
    if (changed) toast((a === 1 ? '🌀 已切到第一幕 · 星门重启' : '🏰 已切到第二幕 · 村民王国'));
    try { if (typeof window.AudioSystem !== 'undefined') window.AudioSystem.play('click'); } catch (e) {}
    return a;
  }
  function currentAct() { var s = state(); return (s.currentAct === 2 || s.currentAct === 3) ? s.currentAct : 1; }
  function setDifficulty(d, stageId) {
    var s = state();
    if (d === 'hell' && !hellUnlocked(stageId)) {
      toast(stageId
        ? '🔒 此关地狱：需先以「困难」难度通关本关'
        : '🔒 地狱模式：需先以「困难」难度通关任意一关，且仅解锁该关');
      return s.difficulty;
    }
    s.difficulty = (d === 'hard' || d === 'hell') ? d : 'normal';
    save();
    renderStages();
    toast(s.difficulty === 'hell' ? '💀 地狱模式：怪物强度狂暴，BOSS 至少 7000 血'
      : s.difficulty === 'hard' ? '⚔️ 困难模式：怪物随队伍等级变强' : '🛡️ 已切回普通模式');
    return s.difficulty;
  }
  // 出战队伍的平均角色等级（1-90），困难模式动态强度的依据
  function teamLevel() {
    var ids = teamChars().filter(Boolean);
    if (!ids.length) return 1;
    var s = state(), sum = 0;
    ids.forEach(function (id) { sum += ((s.roster[id] || {}).level || 1); });
    return Math.max(1, Math.min(90, Math.round(sum / ids.length)));
  }
  // 可重复副本：材料副本 + 经验副本（v32.78 全部默认解锁，无前置）
  function isRepeatStage(st) { return !!(st && (st.matDrops || st.expDungeon)); }

  var LEVEL_CAP = 90;

  // 成长段：升到 [from,to] 区间内的等级时，按该段的 攻/血/护甲 成长结算
  var LEVEL_SEGS = [
    { from: 1,  to: 20, cost: 1,  atk: 0.01, hp: 0.02, armorStep: 1 },
    { from: 21, to: 40, cost: 3,  atk: 0.02, hp: 0.03, armorStep: 2 },
    { from: 41, to: 60, cost: 7,  atk: 0.02, hp: 0.04, armorStep: 2 },
    { from: 61, to: 80, cost: 10, atk: 0.02, hp: 0.04, armorStep: 2, atkStep: 0.01 },
    { from: 81, to: 90, cost: 50, atk: 0.05, hp: 0.05, armorStep: 3, atkStep: 0.05 }
  ];

  // 武器成长段：只加攻击百分比
  var WEAPON_SEGS = [
    { from: 1,  to: 20, cost: 1,  atk: 0.01 },
    { from: 21, to: 40, cost: 3,  atk: 0.03 },
    { from: 41, to: 60, cost: 7,  atk: 0.05 },
    { from: 61, to: 80, cost: 10, atk: 0.05 },
    { from: 81, to: 90, cost: 50, atk: 0.07 }
  ];

  // 突破门槛（达到该等级后必须先突破才能继续升级）
  var BREAK_LEVELS = [20, 40, 60, 80];

  /* ---------- 突破材料 ---------- */
  var MAT_DEFS = {
    iron1: { id: 'iron1', name: '1阶铁锭', icon: '⬜' },
    iron2: { id: 'iron2', name: '2阶铁锭', icon: '🟦' },
    gold: { id: 'gold', name: '金锭', icon: '🟨' },
    diamond: { id: 'diamond', name: '钻石', icon: '💎' },
    tpl1: { id: 'tpl1', name: '锻造模板', icon: '📜' },
    tpl2: { id: 'tpl2', name: '2阶锻造模板', icon: '📘' }
  };
  var MAT_ORDER = ['iron1', 'iron2', 'gold', 'diamond', 'tpl1', 'tpl2'];

  // 角色突破：金锭 + 钻石
  var ROLE_BREAK = {
    20: { gold: 2, diamond: 1 },
    40: { gold: 4, diamond: 2 },
    60: { gold: 6, diamond: 4 },
    80: { gold: 8, diamond: 6 }
  };
  // 武器突破：铁锭 + 锻造模板（按阶）
  var WEAPON_BREAK = {
    20: { iron1: 2, tpl1: 1 },
    40: { iron2: 3, tpl1: 2 },
    60: { iron2: 5, tpl2: 2 },
    80: { iron2: 7, tpl2: 4 }
  };

  function segOf(level, segs) {
    for (var i = 0; i < segs.length; i++) if (level >= segs[i].from && level <= segs[i].to) return segs[i];
    return segs[segs.length - 1];
  }

  // 升到 lv 级所需的经验（1 级不花经验）
  function levelUpCost(level) {
    var target = Math.max(2, Math.min(LEVEL_CAP, level));
    return segOf(target, LEVEL_SEGS).cost;
  }
  function weaponUpCost(level) {
    var target = Math.max(2, Math.min(LEVEL_CAP, level));
    return segOf(target, WEAPON_SEGS).cost;
  }

  // 累计成长：从 1 级升到 level 级的全部加成
  function levelBonus(level) {
    var lv = Math.max(1, Math.min(LEVEL_CAP, level || 1));
    var atkPct = 0, hpPct = 0, armor = 0;
    for (var i = 2; i <= lv; i++) {
      var seg = segOf(i, LEVEL_SEGS);
      atkPct += seg.atk;
      hpPct += seg.hp;
      if (i % 5 === 0) {
        armor += seg.armorStep || 0;
        atkPct += seg.atkStep || 0;
      }
    }
    return { atkPct: atkPct, hpPct: hpPct, armor: armor };
  }

  function weaponLevelBonus(wlv) {
    var lv = Math.max(1, Math.min(LEVEL_CAP, wlv || 1));
    var atkPct = 0;
    for (var i = 2; i <= lv; i++) atkPct += segOf(i, WEAPON_SEGS).atk;
    return { atkPct: atkPct };
  }

  /* v32.93 装备等级：与武器同一套经验/突破规则
     每级 +2% 生命，每 5 级 +3 护甲（90 级封顶，突破门槛同为 20/40/60/80）
     等级按护甲类型（defId）记在 gearLv 里，同款护甲的多件副本共享等级 */
  function gearLevelBonus(glv) {
    var lv = Math.max(1, Math.min(LEVEL_CAP, glv || 1));
    return { hpPct: (lv - 1) * 0.02, armor: Math.floor((lv - 1) / 5) * 3 };
  }

  function gearLvRecord(defId) {
    var s = state();
    s.gearLv = s.gearLv || {};
    if (!s.gearLv[defId] || typeof s.gearLv[defId] !== 'object') {
      s.gearLv[defId] = { lv: 1, awaken: 0, potential: 0, refine: 0 };
    }
    var g = s.gearLv[defId];
    if (typeof g.lv !== 'number' || g.lv < 1) g.lv = 1;
    if (g.lv > LEVEL_CAP) g.lv = LEVEL_CAP;
    if (typeof g.awaken !== 'number') g.awaken = 0;
    // v33.52 护甲潜能（0~5）：重复抽到同款护甲觉醒，每层 +3 护甲 / +5% 生命
    if (typeof g.potential !== 'number' || g.potential < 0) g.potential = 0;
    if (g.potential > 5) g.potential = 5;
    // v33.54 护甲精锻（0~5）：与潜能独立的一条成长线
    if (typeof g.refine !== 'number' || g.refine < 0) g.refine = 0;
    if (g.refine > 5) g.refine = 5;
    return g;
  }
  // v33.52 护甲潜能加成：每层 +3 护甲、+5% 生命；满 5 层额外减伤 10%（服务端读取 gearPotential）
  function gearPotentialBonus(defId) {
    var p = defId ? (gearLvRecord(defId).potential || 0) : 0;
    p = Math.max(0, Math.min(5, p));
    return { armor: p * 3, hpPct: p * 0.05, reduce: p >= 5 ? 0.10 : 0, potential: p };
  }
  // v33.54 护甲精锻：每层 +2 护甲 / +4% 生命；满 5 层额外减伤 8%
  function gearRefineBonus(defId) {
    var r = defId ? (gearLvRecord(defId).refine || 0) : 0;
    r = Math.max(0, Math.min(5, r));
    return { armor: r * 2, hpPct: r * 0.04, reduce: r >= 5 ? 0.08 : 0, refine: r };
  }
  function gearRefineCost(defId) {
    var r = defId ? (gearLvRecord(defId).refine || 0) : 0;
    if (r >= 5) return null;
    // 前两层用 1 阶材料，后三层用 2 阶材料，避免一次性耗尽低级材料
    return r < 2 ? { iron1: 2 * (r + 1), tpl1: 1 } : { iron2: r, tpl2: 1 };
  }
  // 精锻需要拥有该款护甲（背包或已装备），消耗锻造材料，最高 5 层
  function refineGear(defId) {
    var s = state();
    if (!GEAR_DEFS[defId]) return false;
    var owned = s.gearBag.indexOf(defId) >= 0;
    if (!owned) { for (var cid in s.roster) if (s.roster[cid].gear === defId) { owned = true; break; } }
    if (!owned) { toast('没有这件护甲，无法精锻'); return false; }
    var g = gearLvRecord(defId);
    if ((g.refine || 0) >= 5) { toast('护甲精锻已达 5/5'); return false; }
    var cost = gearRefineCost(defId);
    if (!cost || !canAfford(cost)) { toast('精锻材料不足：' + matListText(cost || {})); return false; }
    spendMats(cost);
    g.refine = (g.refine || 0) + 1;
    save();
    try { if (typeof window.AudioSystem !== 'undefined') window.AudioSystem.play('victory'); } catch (e) {}
    return true;
  }

  function gearLevelInfo(defId) {
    if (!defId || !GEAR_DEFS[defId]) return null;
    var g = gearLvRecord(defId);
    var awaken = g.awaken || 0;
    var cap = awaken >= BREAK_LEVELS.length ? LEVEL_CAP : BREAK_LEVELS[awaken];
    var lv = g.lv || 1;
    var maxed = lv >= LEVEL_CAP;
    var blocked = !maxed && lv >= cap;
    var need = awaken >= BREAK_LEVELS.length ? null : BREAK_LEVELS[awaken];
    return {
      level: lv, awaken: awaken, cap: cap, maxed: maxed, blocked: blocked,
      cost: maxed ? 0 : weaponUpCost(lv + 1),
      nextBreak: need,
      breakCost: need === null ? null : WEAPON_BREAK[need],
      cur: gearLevelBonus(lv), next: maxed ? null : gearLevelBonus(lv + 1)
    };
  }

  function levelUpGear(defId) {
    var s = state();
    if (!GEAR_DEFS[defId]) return false;
    // 必须至少拥有一件该护甲（背包里或已装备）
    var owned = s.gearBag.indexOf(defId) >= 0;
    if (!owned) { for (var cid in s.roster) if (s.roster[cid].gear === defId) { owned = true; break; } }
    if (!owned) { toast('没有这件护甲'); return false; }
    var info = gearLevelInfo(defId);
    if (info.maxed) { toast('护甲已达 90 级上限'); return false; }
    if (info.blocked) { toast('护甲需要突破后才能继续升级'); return false; }
    if ((s.exp || 0) < info.cost) { toast('经验不足（需要 ' + info.cost + '）'); return false; }
    s.exp -= info.cost;
    gearLvRecord(defId).lv = info.level + 1;
    save();
    try { if (typeof window.AudioSystem !== 'undefined') window.AudioSystem.play('purchase'); } catch (e) {}
    return true;
  }

  function breakthroughGear(defId) {
    var s = state();
    if (!GEAR_DEFS[defId]) return false;
    var info = gearLevelInfo(defId);
    if (info.nextBreak === null) { toast('已完成全部突破'); return false; }
    if (info.level < info.nextBreak) { toast('达到 ' + info.nextBreak + ' 级后才能突破'); return false; }
    var cost = info.breakCost;
    if (!canAfford(cost)) { toast('突破材料不足：' + matListText(cost)); return false; }
    spendMats(cost);
    gearLvRecord(defId).awaken = (info.awaken || 0) + 1;
    save();
    try { if (typeof window.AudioSystem !== 'undefined') window.AudioSystem.play('victory'); } catch (e) {}
    return true;
  }

  // 未突破时的等级上限
  function levelCapOf(r) {
    var awaken = (r && r.awaken) || 0;
    return awaken >= BREAK_LEVELS.length ? LEVEL_CAP : BREAK_LEVELS[awaken];
  }
  function nextBreakLevel(r) {
    var awaken = (r && r.awaken) || 0;
    return awaken >= BREAK_LEVELS.length ? null : BREAK_LEVELS[awaken];
  }

  function matCount(id) { return (state().mats || {})[id] || 0; }
  function addMat(id, n) {
    var s = state();
    s.mats = s.mats || {};
    s.mats[id] = (s.mats[id] || 0) + (n || 1);
  }
  function canAfford(list) {
    for (var k in list) if (matCount(k) < list[k]) return false;
    return true;
  }
  function spendMats(list) {
    var s = state();
    s.mats = s.mats || {};
    for (var k in list) s.mats[k] = Math.max(0, (s.mats[k] || 0) - list[k]);
  }
  function matListText(list) {
    var out = [];
    for (var k in list) {
      var d = MAT_DEFS[k] || { icon: '❔', name: k };
      out.push(d.icon + d.name + '×' + list[k] + '（' + matCount(k) + '）');
    }
    return out.join('　');
  }

  /* ============================================================
     怪物定义（图鉴数据源）
     range = 攻击距离：1 只能打最前排，数字越大越能越位打后排
     ============================================================ */
  var MONSTER_DEFS = {
    /* ---------- 第一章 · 初入世界 ---------- */
    zombie: {
      id: 'zombie', name: '僵尸', icon: '🧟',
      hp: 68, atk: 7, range: 1, armor: 0,
      chapter: '第一章 · 初入世界', habitat: '矿洞',
      desc: '矿洞里游荡的行尸。动作迟缓，只会贴在近处撕咬，攻击距离极短。',
      trait: '近战 · 攻击距离 1'
    },
    skeleton: {
      id: 'skeleton', name: '骷髅', icon: '💀',
      hp: 41, atk: 9, range: 3, armor: 0,
      chapter: '第一章 · 初入世界', habitat: '矿洞',
      desc: '骨弓手。皮薄但箭术精准，躲在后方也能射穿前排的缝隙，威胁比僵尸更大。',
      trait: '远程 · 攻击距离 3'
    },
    creeper: {
      id: 'creeper', name: '苦力怕', icon: '💥',
      hp: 47, atk: 0, range: 1, armor: 0,
      chapter: '第一章 · 初入世界', habitat: '矿洞',
      desc: '不会挥拳的绿色怪物。它只会一路小跑贴近你，然后嘶嘶作响——下一回合，整条矿道都会被炸塌。',
      trait: '⚠️ 自爆 · 贴身的下回合引爆 40 点范围伤害',
      danger: true
    },
    spider: {
      id: 'spider', name: '蜘蛛', icon: '🕷️',
      hp: 54, atk: 8, range: 1, armor: 0,
      chapter: '第一章 · 初入世界', habitat: '蛛巢岔道',
      desc: '在矿道死角结网的猎手。八条腿让它一次能跃过好几格，追人极快。',
      trait: '突进 · 移动力 4'
    },
    cave_spider: {
      id: 'cave_spider', name: '洞穴蜘蛛', icon: '🕸️',
      hp: 38, atk: 10, range: 1, armor: 0,
      chapter: '第一章 · 初入世界', habitat: '蛛巢岔道',
      desc: '体型更小、毒牙更利。血量薄得像纸，但一口下去很疼。',
      trait: '剧毒 · 高攻脆皮'
    },
    bat: {
      id: 'bat', name: '蝙蝠', icon: '🦇',
      hp: 27, atk: 6, range: 2, armor: 0,
      chapter: '第一章 · 初入世界', habitat: '蛛巢岔道',
      desc: '在天顶倒挂成群。它们俯冲一下就换位，很难被近战追上。',
      trait: '飞行 · 移动力 5 / 攻击距离 2'
    },
    silverfish: {
      id: 'silverfish', name: '蠹虫', icon: '🐛',
      hp: 32, atk: 8, range: 1, armor: 0,
      chapter: '第一章 · 初入世界', habitat: '矿车枢纽',
      desc: '藏在石缝里的虫子。守望者一唤，它们就成群钻出来。',
      trait: '群居 · 数量取胜'
    },
    boss_golem: {
      id: 'boss_golem', name: '锈铁守望者', icon: '🤖', boss: true, image: 'images/mob_boss_golem.jpg',
      hp: 345, atk: 15, range: 2, armor: 3,
      chapter: '第一章 · 初入世界', habitat: '矿车枢纽',
      desc: '矿工们用铁块拼出来的看守者。矿道废弃后它没有停下巡逻，锈迹爬满关节，它只记得一件事：不许任何人靠近枢纽。',
      trait: '🛡️ 首领 · 护甲3 ｜ 【铁壁冲拳】击飞2格并造成落地伤害 ｜ 守住阵型别被推出去'
    },
    boss_magma: {
      id: 'boss_magma', name: '岩心·伊格尼斯', icon: '🌋', boss: true, image: 'images/mob_boss_magma.jpg',
      hp: 644, atk: 18, range: 2, armor: 2,
      chapter: '第一章 · 初入世界', habitat: '岩心熔炉',
      desc: '地心熔炉的看火者。它胸口嵌着一块不该存在于这个世界的碎片——正是那块碎片在日夜灼烧它。',
      trait: '🌋 首领 · 【熔岩喷发】附着熔岩，两回合后二次喷发 ｜ 【熔流突进】击飞2格 ｜ 半血狂暴再生'
    },
    /* ---------- 第二章 · 幽匿回声 ---------- */
    husk: {
      id: 'husk', name: '深岩僵尸', icon: '👹',
      hp: 95, atk: 8, range: 1, armor: 1,
      chapter: '第二章 · 幽匿回声', habitat: '深岩裂隙',
      desc: '在深板岩层风干的尸体。皮肉硬得像岩壳，比普通僵尸耐打得多。',
      trait: '厚皮 · 护甲 1'
    },
    sculk_mite: {
      id: 'sculk_mite', name: '幽匿螨', icon: '🦟',
      hp: 32, atk: 8, range: 1, armor: 0,
      chapter: '第二章 · 幽匿回声', habitat: '幽匿回廊',
      desc: '贴在幽匿脉络上吸食声音的小虫。它们动起来没有一丝声响。',
      trait: '无声 · 移动力 4'
    },
    deep_knight: {
      id: 'deep_knight', name: '深岩骑士', icon: '🗿',
      hp: 176, atk: 14, range: 2, armor: 2,
      chapter: '第二章 · 幽匿回声', habitat: '遗失之城',
      desc: '远古城市的守卫残躯。它们早已死去，却仍握着长矛，守着早已无人居住的家。',
      trait: '守墓者 · 护甲 2 / 攻击距离 2'
    },
    boss_screecher: {
      id: 'boss_screecher', name: '回响之喉', icon: '📢', boss: true, image: 'images/mob_boss_screecher.jpg',
      hp: 437, atk: 13, range: 3, armor: 1,
      chapter: '第二章 · 幽匿回声', habitat: '远古祭坛',
      desc: '祭坛中央那团会呼吸的膜。它替这座城市发声——用尖叫。被它标记的人，回声里全是自己的名字。',
      trait: '📢 首领 · 【幽匿尖啸】震晕全场，跳过行动 ｜ 【回声标记】延迟引爆 ｜ 每回合自愈'
    },
    boss_warden: {
      id: 'boss_warden', name: '监守者', icon: '👁️', boss: true, image: 'images/mob_boss_warden.jpg',
      hp: 943, atk: 21, range: 1, armor: 4,
      chapter: '第二章 · 幽匿回声', habitat: '远古城市核心',
      desc: '盲眼的巨像。它不看，它听。整座城市的震动都是它的眼睛——你踩下的每一步，它都知道。',
      trait: '👁️ 最终首领 · 【音波冲击】无视护甲并震晕 ｜ 【黑暗脉冲】把所有人拽向它 ｜ 半血狂暴'
    },
    /* ---------- 第三章 · 下界之门 ---------- */
    zombified_piglin: {
      id: 'zombified_piglin', name: '僵尸猪灵', icon: '🐷',
      hp: 115, atk: 11, range: 1, armor: 1,
      chapter: '第三章 · 下界之门', habitat: '下界之门',
      desc: '金剑锈在手里，伤疤叠着伤疤。它们本不打架——直到闻到活人的气味。',
      trait: '群怒 · 护甲 1'
    },
    blaze: {
      id: 'blaze', name: '烈焰人', icon: '🔥',
      hp: 81, atk: 12, range: 3, armor: 0,
      chapter: '第三章 · 下界之门', habitat: '下界要塞',
      desc: '旋转的火焰柱。愤怒时浑身燃起金焰，一排火焰弹隔着半个大厅砸过来。',
      trait: '远程 · 攻击距离 3'
    },
    magma_cube: {
      id: 'magma_cube', name: '岩浆怪', icon: '🟠',
      hp: 128, atk: 9, range: 1, armor: 1,
      chapter: '第三章 · 下界之门', habitat: '熔岩海',
      desc: '熔岩海里跳出来的方块。越跳越高，落地时溅起的岩浆能烫穿靴子。',
      trait: '弹跳 · 护甲 1 / 移动力 3'
    },
    wither_skeleton: {
      id: 'wither_skeleton', name: '凋灵骷髅', icon: '☠️',
      hp: 101, atk: 14, range: 1, armor: 1,
      chapter: '第三章 · 下界之门', habitat: '下界要塞',
      desc: '高得反常的黑骨。石剑淬着凋零——被它砍中的伤口，会一直烂下去。',
      trait: '凋零之刃 · 高攻'
    },
    boss_ghast: {
      id: 'boss_ghast', name: '恶魂王', icon: '👻', boss: true, image: 'images/mob_boss_ghast.jpg',
      hp: 598, atk: 16, range: 4, armor: 1,
      chapter: '第三章 · 下界之门', habitat: '熔岩海上空',
      desc: '熔岩海上空的白色巨影。整片下界的哭声，都是它的回音。火球落下时，海面会被砸出一个洞。',
      trait: '👻 首领 · 【地狱火球】留下引信，下回合二次爆炸 ｜ 【咆哮风压】吹飞全场2格'
    },
    boss_wither: {
      id: 'boss_wither', name: '凋灵', icon: '☠️', boss: true, image: 'images/mob_boss_wither.jpg',
      hp: 1208, atk: 22, range: 2, armor: 3,
      chapter: '第三章 · 下界之门', habitat: '凋灵祭坛',
      desc: '三个头颅，一具骸骨，从灵魂沙里升起来的毁灭之王。它收集碎片——用它自己的方式。',
      trait: '☠️ 章末首领 · 【凋灵之首】凋零锁链牵制2回合（无法移动）｜ 【凋零领域】持续侵蚀+回血减半 ｜ 【万灵吞噬】按伤害回血'
    },
    /* ---------- 第四章 · 末地穹顶 ---------- */
    enderman: {
      id: 'enderman', name: '末影人', icon: '🟪',
      hp: 108, atk: 15, range: 1, armor: 0,
      chapter: '第四章 · 末地穹顶', habitat: '末地裂隙',
      desc: '紫瞳、修长、沉默。你盯它的那一刻，它已经站到了你背后。',
      trait: '瞬影 · 移动力 4'
    },
    endermite: {
      id: 'endermite', name: '末影螨', icon: '🦠',
      hp: 41, atk: 11, range: 1, armor: 0,
      chapter: '第四章 · 末地穹顶', habitat: '虚空回廊',
      desc: '随末影人瞬移漏下的碎屑。小得可怜，也密得可怕。',
      trait: '群扰 · 移动力 4'
    },
    shulker: {
      id: 'shulker', name: '潜影贝', icon: '🐚',
      hp: 88, atk: 10, range: 3, armor: 2,
      chapter: '第四章 · 末地穹顶', habitat: '苍穹堡垒',
      desc: '长在末地石上的壳。它不开口，只发射一颗会拐弯的弹。',
      trait: '追踪弹 · 护甲 2 / 攻击距离 3'
    },
    boss_shulker_titan: {
      id: 'boss_shulker_titan', name: '潜影泰坦', icon: '🐚', boss: true, image: 'images/mob_boss_shulker_titan.jpg',
      hp: 690, atk: 15, range: 3, armor: 3,
      chapter: '第四章 · 末地穹顶', habitat: '苍穹堡垒',
      desc: '堡垒顶端的母贝。百年吞下的虚空让它胀成了堡垒本身——壳开的那一刻，弹幕会盖住整片天。',
      trait: '🐚 首领 · 【追踪弹幕】钉住脚步，锁移动 ｜ 【弹幕新星】冲击波把人卷向泰坦 ｜ 每回合自愈'
    },
    boss_enderdragon: {
      id: 'boss_enderdragon', name: '末影龙·终焉', icon: '🐉', boss: true, image: 'images/mob_boss_enderdragon.jpg',
      hp: 1438, atk: 24, range: 2, armor: 3,
      chapter: '第四章 · 末地穹顶', habitat: '终焉龙巢',
      desc: '穹顶之上最后的声音。它绕着黑曜石柱飞了几百年，只为等一块碎片——和带走碎片的人。',
      trait: '🐉 最终首领 · 【俯冲猎杀】击飞3格+砸地重创 ｜ 【振翼风暴】把所有人卷向龙爪 ｜ 【龙息】残留爆燃 ｜ 半血狂暴再生'
    },
    /* ---------- 第七章 · 遗页（v33.04） ---------- */
    ash_zombie: {
      id: 'ash_zombie', name: '灰烬僵尸', icon: '🧟',
      hp: 96, atk: 11, range: 1, armor: 1,
      chapter: '第七章 · 遗页', habitat: '落灰之阶',
      desc: '烧剩的冒险者残影，身上还挂着未燃尽的记忆碎片，走一步就落一层纸灰。它们不攻击活人，只是在重复自己最后走过的路。',
      trait: '近战 · 攻击距离 1 / 移动力 2'
    },
    page_wraith: {
      id: 'page_wraith', name: '残页幽魂', icon: '📄',
      hp: 62, atk: 13, range: 2, armor: 0,
      chapter: '第七章 · 遗页', habitat: '无量书廊',
      desc: '被撕下的书页折成的幽灵，边缘焦黑。飞行时留下一串淡墨轨迹——那是它正读到的句子，还没读完就散了。',
      trait: '飞行 · 攻击距离 2 / 移动力 4'
    },
    ink_blot: {
      id: 'ink_blot', name: '墨渍', icon: '🖤',
      hp: 78, atk: 12, range: 1, armor: 0,
      chapter: '第七章 · 遗页', habitat: '墨海',
      desc: '墨海里溢出的液态影子，没有固定形状。它经过的地方，纸上的字会一个个消失——包括你的名字。',
      trait: '侵蚀 · 移动力 3 / 命中附加遗忘'
    },
    boss_index_silent: {
      id: 'boss_index_silent', name: '索引·缄默', icon: '📇', boss: true,
      hp: 540, atk: 16, range: 2, armor: 1,
      chapter: '第七章 · 遗页', habitat: '缄默阅览室',
      desc: '由无数悬挂的书签与卡片拼成的人形，中央是一张空白的脸。它替《残页之书》编制目录——知道每一句话在哪一页，却读不懂任何一句。',
      trait: '📇 小首领 · 【目录切割】留下墨印，下回合撕裂 ｜ 【缄默横扫】合上书页锁住移动'
    },
    boss_ink_queen: {
      id: 'boss_ink_queen', name: '洇·墨后', icon: '🖤', boss: true,
      hp: 700, atk: 18, range: 2, armor: 2,
      chapter: '第七章 · 遗页', habitat: '墨海',
      desc: '墨海中浮起的高挑女性轮廓，裙摆是不断晕开的墨渍。记忆在墨中溶掉时凝结成她的意志——她轻声念着被泡掉的字，念一个忘一个。',
      trait: '🖤 小首领 · 【洇墨】诅咒3回合，持续掉血且回血减半 ｜ 【抹字】无视护甲并锁移动2回合'
    },
    boss_nameless: {
      id: 'boss_nameless', name: '执笔者·无名', icon: '🪶', boss: true, image: 'images/mob_boss_nameless.jpg',
      hp: 1480, atk: 23, range: 2, armor: 3,
      chapter: '第七章 · 遗页', habitat: '终页 · 执笔之厅',
      desc: '星门背面的记账者。四十九轮里它抄下每一个被烧掉的名字，却没有一个名字属于它——记录者不入账。它决定烧掉这本账，好让磨盘停下。',
      trait: '🪶 最终首领 · 【残页诛】剥落生命的诅咒 ｜ 【墨海】延迟爆裂 ｜ 【装订】回血并裹上墨线护壳 ｜ 半血狂暴：胸口裂隙点亮'
    },
    /* ---------- 第八章 · 村民王国（v33.08）---------- */
    pillager: {
      id: 'pillager', name: '掠夺者', icon: '🏹',
      hp: 88, atk: 11, range: 3, armor: 0,
      chapter: '第八章 · 村民王国', habitat: '浮空群岛',
      desc: '手持劣质弩的瘦削身影，护甲是拼凑的破铁皮。他们喊着饥饿的号子冲锋——没人告诉你，他们曾经也是这座村庄的居民。',
      trait: '远程 · 攻击距离 3 / 移动力 2'
    },
    ravager: {
      id: 'ravager', name: '掠夺兽', icon: '🐗',
      hp: 180, atk: 14, range: 1, armor: 2,
      chapter: '第八章 · 村民王国', habitat: '浮空群岛',
      desc: '被饿得发狂的巨兽，背上驮着掠夺者全部的家当——一口破锅、几件旧衣。它冲撞时眼里没有凶光，只有求生的慌乱。',
      trait: '重甲冲锋 · 攻击距离 1 / 移动力 3'
    },
    vindicator: {
      id: 'vindicator', name: '卫道士', icon: '🪓',
      hp: 130, atk: 15, range: 1, armor: 2,
      chapter: '第八章 · 村民王国', habitat: '环城水渠 / 王座厅',
      desc: '贵族雇佣的私卫，斧刃锃亮，制服笔挺。他们不为信仰而战，只为月底那袋金币——谁付钱，就砍谁。',
      trait: '近战 · 攻击距离 1 / 移动力 2 / 高护甲'
    },
    boss_pillager_chief: {
      id: 'boss_pillager_chief', name: '掠夺者头领·老铁', icon: '🪓', boss: true, image: 'images/mob_boss_pillager_chief.jpg',
      hp: 620, atk: 17, range: 2, armor: 1,
      chapter: '第八章 · 村民王国', habitat: '俘虏营',
      desc: '断了一条腿的掠夺者头领，弩弓上刻着七道划痕——据说是他埋葬的孩子的数目。他早想明白了：饥饿不会让人变坏，但会让好人没有选择。',
      trait: '🪓 小首领 · 【破釜】铁锅砸飞2格 ｜ 【控诉】每条罪状化作持续掉血的诅咒'
    },
    boss_steward: {
      id: 'boss_steward', name: '大管家·金钮扣', icon: '🎩', boss: true, image: 'images/mob_boss_steward.jpg',
      hp: 780, atk: 19, range: 2, armor: 3,
      chapter: '第八章 · 村民王国', habitat: '王座厅',
      desc: '贵族秩序的执行者，礼服没有一粒灰尘。他微笑着计算每个人的价值：能产出的叫“劳力”，不能的叫“多余”。',
      trait: '🎩 小首领 · 【清算】把你折算成金币吸进自己身体 ｜ 【阶级碾压】一脚踢飞2格'
    },
    boss_gold_crown: {
      id: 'boss_gold_crown', name: '国王·金冠', icon: '👑', boss: true, image: 'images/mob_boss_gold_crown.jpg',
      hp: 1680, atk: 24, range: 2, armor: 4,
      chapter: '第八章 · 村民王国', habitat: '破碎王座',
      desc: '村民王国的“父亲”。他宣布掠夺者是野蛮人，却从不提是他们亲手把穷人赶出了城门。王冠的每一颗宝石，都是一道被注销的户籍。',
      trait: '👑 最终首领 · 【金律】盖印，两回合后以金之名处决 ｜ 【君权神授】把吞掉的名字铸成护盾 ｜ 【敛财】堆出金币壁垒 ｜ 半血狂暴：王冠裂开露出空洞'
    },
    /* ---------- 第九章 · 地下实验室（v33.13）---------- */
    lab_guard: {
      id: 'lab_guard', name: '实验守卫', icon: '🧪',
      hp: 150, atk: 16, range: 2, armor: 2,
      chapter: '第九章 · 地下实验室', habitat: '王座之下 / 培养舱回廊',
      desc: '穿着白袍的看守，脸上没有表情。他们的袖口缝着编号，唯独没有名字——据说名字词条，被抽走做了别的用处。',
      trait: '远程 · 攻击距离 2 / 护甲 2 / 命中附加短暂麻痹'
    },
    lab_hound: {
      id: 'lab_hound', name: '试验猎犬', icon: '🐺',
      hp: 110, atk: 19, range: 1, armor: 1,
      chapter: '第九章 · 地下实验室', habitat: '王座之下 / 造物主之间',
      desc: '由战犬与未知生物拼合的造物，奔跑时会漏出淡青色的培养液。它仍记得“服从”这两个字，却忘了要对谁摇尾巴。',
      trait: '迅捷突袭 · 攻击距离 1 / 移动力 4 / 高攻'
    },
    boss_lab_warden: {
      id: 'boss_lab_warden', name: '实验监管者·零号', icon: '🧫', boss: true, image: 'images/mob_boss_lab_warden.jpg',
      hp: 820, atk: 20, range: 2, armor: 3,
      chapter: '第九章 · 地下实验室', habitat: '培养舱回廊',
      desc: '第一个被抽去名字、又被装上编号的人。他负责看管后来者，像一台尽职的机器——偶尔，会对着培养舱发很久的呆。',
      trait: '🧫 小首领 · 【编号锁定】标记目标，两回合后按编号处决 ｜ 【记忆抽取】把你的生命折算成数据吸进体内 ｜ 【管束电场】麻痹全场'
    },
    boss_lab_specimen: {
      id: 'boss_lab_specimen', name: '实验体陆拾柒号', icon: '👁️', boss: true, image: 'images/mob_boss_lab_specimen.jpg',
      hp: 1950, atk: 26, range: 3, armor: 4,
      chapter: '第九章 · 地下实验室', habitat: '造物主之间',
      desc: '第 067 号标本。无数被抹去的名字词条被缝合进同一具躯体——它已经不记得自己原来叫什么，只记得这个编号。它睁开许多只眼，只想把名字一个个讨回来。',
      trait: '👁️ 最终首领 · 【词条撕裂】无视护甲并施加诅咒 ｜ 【引力坍缩】把所有人拽向核心 ｜ 【同源吞噬】按伤害回血 ｜ 半血狂暴：万千面孔同时睁眼'
    },
    /* ---------- 第十二章 · 白银之城（第三幕 v33.44）---------- */
    silver_shield: {
      id: 'silver_shield', name: '白银盾兵', icon: '🛡️', image: 'images/mob_king_guard.jpg',
      hp: 300, atk: 17, range: 1, armor: 18,
      chapter: '第十二章 · 白银之城', habitat: '白银之城街道',
      desc: '白银二世的城墙不是石头砌的，是这些人举着盾拼出来的。他们冲得比谁都快，盾阵一合，身边同袍便像穿上了第二层铠甲。',
      trait: '🛡️ 重甲冲锋 · 移动力3主动前压 ｜ 【盾阵】相邻友军额外获得120护甲'
    },
    silver_spearman: {
      id: 'silver_spearman', name: '白银矛兵', icon: '🔱', image: 'images/mob_king_guard.jpg',
      hp: 190, atk: 27, range: 4, armor: 4,
      chapter: '第十二章 · 白银之城', habitat: '白银之城街道',
      desc: '四格长矛能在你碰到他之前先把你钉在地上。矛尖淬过药，伤口不会立刻要命，但血会一直流。',
      trait: '🔱 长矛 · 攻击距离4 / 高伤 / 命中附加流血'
    },
    silver_archer: {
      id: 'silver_archer', name: '白银弓箭手', icon: '🏹', image: 'images/mob_king_guard.jpg',
      hp: 145, atk: 22, range: 6, armor: 2,
      chapter: '第十二章 · 白银之城', habitat: '白银之城街道 / 城防高台',
      desc: '站在街尾就能把火箭送进你的胸口。闭关锁国之后，他们射得最多的不是入侵者，而是试图出城的人。',
      trait: '🏹 火矢 · 攻击距离6 / 命中附加燃烧'
    },
    dungeon_guard: {
      id: 'dungeon_guard', name: '地牢守卫', icon: '⛓️', boss: true, image: 'images/mob_king_guard.jpg',
      hp: 980, atk: 30, range: 2, armor: 12,
      chapter: '第十二章 · 白银之城', habitat: '白银城地牢',
      desc: '地牢里唯一还认得路的人。他记得每一间牢房关过谁，却从不记得放走过谁。',
      trait: '⛓️ 地牢首领 · 【铁链拖拽】把人拽到脚边 ｜ 【牢门重击】震晕 ｜ 半血狂暴'
    },
    boss_silver_guard: {
      id: 'boss_silver_guard', name: '守卫长·银卫', icon: '🛡️', boss: true, image: 'images/mob_king_guard.jpg',
      hp: 1300, atk: 35, range: 2, armor: 16,
      chapter: '第十二章 · 白银之城', habitat: '白银之城求援战场',
      desc: '求救信号召来的援军首领。盔甲比街道上的官兵厚得多，他说这座城不需要外人，也不需要真相。',
      trait: '🛡️ 小首领 · 【盾墙】获得厚盾 ｜ 【军令】召来长矛援兵（场上无兵种也能喊来） ｜ 【镇压】击晕'
    },
    king_guard: {
      id: 'king_guard', name: '国王守卫', icon: '👁️', image: 'images/mob_king_guard.jpg',
      hp: 460, atk: 54, range: 2, armor: 28,
      chapter: '第十二章 · 白银之城', habitat: '王城御道',
      desc: '他们不巡逻人，只巡逻视线。两步之内，影子也会被记账；一旦被看见，这份账就用命来还。被国王召来的守卫不再潜伏，直接拔剑。',
      trait: '👁️ 潜行守卫 · 视野半径2格随机巡逻 ｜ 进入视野后加入战斗（超高数值）｜ 可被国王召来护驾'
    },
    boss_silver_ii: {
      id: 'boss_silver_ii', name: '白银二世', icon: '👑', boss: true, image: 'images/mob_boss_silver_ii.jpg',
      hp: 2500, atk: 38, range: 2, armor: 14,
      chapter: '第十二章 · 白银之城', habitat: '白银王座',
      desc: '白银二世。他下令闭关锁国那天，城里锣鼓齐鸣；格灵的舰队抵达那天，他仍在王座上数金币。对他来说，城墙是账本，百姓是四舍五入掉的零头。',
      trait: '👑 最终首领 · 【白银敕令】盖印处决 ｜ 【锁国壁垒】巨盾 ｜ 【御前守卫】召来守卫护驾 ｜ 【格灵科技】无视护甲的光束 ｜ 半血狂暴'
    },
    /* ---------- v33.67 第三幕续 · 格灵岛舰队入侵（第十二章）---------- */
    gling_skiff: {
      id: 'gling_skiff', name: '格灵轻型快船', icon: '⛵',
      hp: 90, atk: 9, range: 3, armor: 1,
      chapter: '第十二章 · 白银之城', habitat: '白银之城外海浅滩',
      desc: '格灵岛侦察舰队的急先锋。船体轻、速度快，贴着浅滩不断骚扰海岸，给登陆步兵打掩护。',
      trait: '⛵ 高机动 · 移动力4 / 远程3 / 分批近海骚扰'
    },
    gling_infantry: {
      id: 'gling_infantry', name: '格灵登岸步兵', icon: '🪖',
      hp: 120, atk: 12, range: 1, armor: 3,
      chapter: '第十二章 · 白银之城', habitat: '白银之城海岸沙滩',
      desc: '第一批踩上白银之城沙滩的入侵者。重甲短刀，登陆后直扑瞭望塔与防线缺口。',
      trait: '🪖 登陆兵 · 重甲 / 近战 / 目标是抢占沙滩阵地'
    },
    gling_archer: {
      id: 'gling_archer', name: '格灵弓箭手', icon: '🏹',
      hp: 80, atk: 14, range: 5, armor: 1,
      chapter: '第十二章 · 白银之城', habitat: '格灵登陆舰船',
      desc: '站在船舷就能把箭送上海滩的远程手，射程极长，专挑守军薄弱环节点射。',
      trait: '🏹 长程点射 · 攻击距离5 / 高伤'
    },
    gling_warship: {
      id: 'gling_warship', name: '格灵中型战舰', icon: '🚢',
      hp: 260, atk: 18, range: 5, armor: 6,
      chapter: '第十二章 · 白银之城', habitat: '白银之城近海深水区',
      desc: '先锋舰队的主力。装甲厚、舰炮远，能在陆地守军够不到的地方持续炮击。',
      trait: '🚢 舰炮齐射 · 远程5 / 范围炮击 / 厚甲'
    },
    gling_bombard: {
      id: 'gling_bombard', name: '格灵炮击舰', icon: '🛳️',
      hp: 200, atk: 22, range: 7, armor: 4,
      chapter: '第十二章 · 白银之城', habitat: '白银之城近海深水区',
      desc: '专门拆防御工事的重炮舰。射程冠绝全场，一发就能把守军掀翻在沙滩上。',
      trait: '🛳️ 远程炮击 · 攻击距离7 / 命中击退 / 威胁岸防炮台'
    },
    gling_heavy: {
      id: 'gling_heavy', name: '格灵重装登岸兵', icon: '🛡️',
      hp: 240, atk: 16, range: 1, armor: 9,
      chapter: '第十二章 · 白银之城', habitat: '白银之城海岸防线',
      desc: '先锋舰队踏上沙滩的重甲部队，盾厚得像一堵会走路的墙，正面几乎砍不动。',
      trait: '🛡️ 重甲冲锋 · 护甲9 / 近战压制'
    },
    gling_engineer: {
      id: 'gling_engineer', name: '格灵工程兵', icon: '🔧',
      hp: 110, atk: 8, range: 2, armor: 2,
      chapter: '第十二章 · 白银之城', habitat: '岸防炮台阵地',
      desc: '带着炸药包潜入炮阵的破坏专家。放着不管，白银之城的岸防炮台会被一节节拆掉。',
      trait: '🔧 头号威胁 · 每回合破坏岸防炮台 / 必须优先击杀'
    },
    gling_ironclad: {
      id: 'gling_ironclad', name: '格灵重装装甲舰', icon: '⚔️',
      hp: 420, atk: 24, range: 4, armor: 12,
      chapter: '第十二章 · 白银之城', habitat: '外海深海战区',
      desc: '格灵攻坚的核心。铁甲厚到炮弹都跳弹，只有当它贴近时引爆才能快速击穿。',
      trait: '⚔️ 重甲要塞 · 护甲12 / 【舷侧齐射】/ 残血放出精英海战士 / 贴近可爆破秒杀'
    },
    gling_escort: {
      id: 'gling_escort', name: '格灵火力护卫舰', icon: '🔫',
      hp: 240, atk: 20, range: 6, armor: 5,
      chapter: '第十二章 · 白银之城', habitat: '外海深海战区',
      desc: '为核心装甲舰护航的快速火力舰。高机动、远射程，编织出交叉火力的另一半。',
      trait: '🔫 交叉火力 · 移动力3 / 远程6'
    },
    gling_marine: {
      id: 'gling_marine', name: '格灵精英海战士', icon: '🗡️',
      hp: 180, atk: 26, range: 1, armor: 6,
      chapter: '第十二章 · 白银之城', habitat: '外海深海战区',
      desc: '装甲舰残血时从舱门涌出的精锐。登船近战无人可挡，是打断你输出节奏的尖刀。',
      trait: '🗡️ 精英突袭 · 高伤近战 / 由残血装甲舰召唤'
    },
    gling_sniper: {
      id: 'gling_sniper', name: '格灵舰船狙击手', icon: '🎯',
      hp: 100, atk: 34, range: 8, armor: 1,
      chapter: '第十二章 · 白银之城', habitat: '外海深海战区',
      desc: '藏在舰队后排的狙击手。射程覆盖整个战场，瞄准镜锁定的要害无视护甲。',
      trait: '🎯 无视护甲 · 攻击距离8 / 【精准射击】穿透'
    },
    gling_siege: {
      id: 'gling_siege', name: '格灵重装攻城兵', icon: '🔨',
      hp: 300, atk: 28, range: 1, armor: 11,
      chapter: '第十二章 · 白银之城', habitat: '白银之城主城城门',
      desc: '水陆联军的破城锤。重甲巨力，专门朝城门最脆弱的地方一次次撞上去。',
      trait: '🔨 破城先锋 · 护甲11 / 对城门造成额外破坏'
    },
    gling_catapult: {
      id: 'gling_catapult', name: '格灵投石工程队', icon: '🪨',
      hp: 150, atk: 30, range: 6, armor: 2,
      chapter: '第十二章 · 白银之城', habitat: '白银之城外墙',
      desc: '在城下架起投石机的工程队。巨石越过城墙砸进城内，守军防不胜防。',
      trait: '🪨 越墙投石 · 远程6 / 范围伤害'
    },
    gling_turret: {
      id: 'gling_turret', name: '旗舰核心炮台', icon: '💠',
      hp: 320, atk: 20, range: 6, armor: 8,
      chapter: '第十二章 · 白银之城', habitat: '格灵总指挥旗舰',
      desc: '旗舰的四座核心炮台。只有全部摧毁，才能破除舰体护盾，逼出舰队统领。',
      trait: '💠 核心炮台 · 固定不动 / 四座全破破除护盾'
    },
    boss_gling_flagship: {
      id: 'boss_gling_flagship', name: '格灵总指挥旗舰', icon: '⚓', boss: true, image: 'images/boss_grinn_flagship.jpg',
      hp: 3200, atk: 30, range: 7, armor: 18,
      chapter: '第十二章 · 白银之城', habitat: '白银之城近海终极战场',
      desc: '格灵岛远征军的意志中枢，一座会移动的海上堡垒。全屏炮轰、巨浪冲击、烈焰爆破——它一出现，整片海都是战场。',
      trait: '⚓ 终极旗舰 · 【全屏舰载炮轰】｜【海面巨浪冲击】｜【大范围火焰爆破】｜ 四座核心炮台护盾'
    },
    boss_gling_commander: {
      id: 'boss_gling_commander', name: '格灵舰队统领', icon: '⚔️', boss: true, image: 'images/boss_grinn_commander.jpg',
      hp: 1800, atk: 34, range: 1, armor: 10,
      chapter: '第十二章 · 白银之城', habitat: '白银之城近海终极战场',
      desc: '旗舰被击沉后登岸的格灵最高指挥官。近战狂攻、护盾格挡，濒死时撕下披风进入狂暴——伤害翻倍。',
      trait: '⚔️ 舰队统领 · 【近战狂攻】｜【护盾格挡】｜ 残血狂暴伤害翻倍 ｜ 玩家绝境buff逆风翻盘'
    },

    /* ---------- 第十三章 · 格灵岛反攻突袭（v33.70） ---------- */
    island_coast_infantry: {
      id: 'island_coast_infantry', name: '格灵岸防步兵', icon: '🪖',
      hp: 210, atk: 15, range: 1, armor: 4,
      chapter: '第十三章 · 格灵岛反攻', habitat: '南岸潮间带',
      desc: '格灵岛的正规陆军，配备合金护甲与制式长矛，在潮滩上列阵推进。',
      trait: '近战 · 合金护甲'
    },
    island_crossbow: {
      id: 'island_crossbow', name: '格灵弩手', icon: '🏹',
      hp: 150, atk: 18, range: 4, armor: 1,
      chapter: '第十三章 · 格灵岛反攻', habitat: '南岸潮间带',
      desc: '躲在步兵身后的远程兵，浸水格会让它命中下降。',
      trait: '远程 · 攻击距离 4'
    },
    island_patrol: {
      id: 'island_patrol', name: '登陆巡逻兵', icon: '🔭',
      hp: 170, atk: 14, range: 2, armor: 2,
      chapter: '第十三章 · 格灵岛反攻', habitat: '南岸潮间带',
      desc: '沿着潮线来回巡逻的哨兵，警惕性很高。',
      trait: '巡逻 · 攻击距离 2'
    },
    boss_tide_centurion: {
      id: 'boss_tide_centurion', name: '滩头百夫长', icon: '🌊', boss: true, image: 'images/boss_tide_centurion.jpg',
      hp: 1400, atk: 25, range: 1, armor: 8,
      chapter: '第十三章 · 格灵岛反攻', habitat: '潮滩水线',
      desc: '潮滩防线的小队长。只会沿浸水格直线踏浪冲锋，撞开路径上的单位；一旦冲进礁石死角就会落空。',
      trait: '🌊 踏浪冲锋 · 沿浸水格直线突进击退 / 礁石死角可使冲锋落空'
    },
    island_scout: {
      id: 'island_scout', name: '丛林斥候', icon: '🌿',
      hp: 140, atk: 16, range: 2, armor: 1,
      chapter: '第十三章 · 格灵岛反攻', habitat: '雾林哨站',
      desc: '潜伏在灌木丛中的眼睛，视线被浓雾限制。',
      trait: '隐匿 · 隐匿于灌木'
    },
    island_dart: {
      id: 'island_dart', name: '毒镖手', icon: '🎯',
      hp: 120, atk: 17, range: 3, armor: 0,
      chapter: '第十三章 · 格灵岛反攻', habitat: '雾林哨站',
      desc: '吹管射出淬毒飞镖的伏兵，命中附加中毒。',
      trait: '远程 · 中毒'
    },
    island_ambusher: {
      id: 'island_ambusher', name: '伏击盗贼', icon: '🗡️',
      hp: 160, atk: 21, range: 1, armor: 1,
      chapter: '第十三章 · 格灵岛反攻', habitat: '雾林哨站',
      desc: '藏在灌木里等待背后一击的刺客，显形后爆发极高。',
      trait: '伏击 · 高爆发'
    },
    boss_mist_hunter: {
      id: 'boss_mist_hunter', name: '雾影猎手', icon: '🌫️', boss: true, image: 'images/boss_mist_hunter.jpg',
      hp: 1700, atk: 28, range: 3, armor: 6,
      chapter: '第十三章 · 格灵岛反攻', habitat: '雾林哨站',
      desc: '哨站头目。每回合结束与随机灌木格互换位置，并在原地留下毒雾；只有侦察逼其显形才能锁定。',
      trait: '🌫️ 影遁换位 · 每回合换位并留下毒雾 / 需侦察逼其显形'
    },
    island_fort_guard: {
      id: 'island_fort_guard', name: '炮垒守备队', icon: '🎖️',
      hp: 230, atk: 16, range: 2, armor: 4,
      chapter: '第十三章 · 格灵岛反攻', habitat: '岸防炮垒',
      desc: '驻守高台炮垒的正规军，熟悉每一门炮台的位置。',
      trait: '阵地 · 高台防御'
    },
    island_shield: {
      id: 'island_shield', name: '重装盾兵', icon: '🛡️',
      hp: 320, atk: 12, range: 1, armor: 9,
      chapter: '第十三章 · 格灵岛反攻', habitat: '岸防炮垒',
      desc: '举着合金塔盾的重甲兵，正面极难击穿。',
      trait: '重装 · 高护甲'
    },
    island_powder_engineer: {
      id: 'island_powder_engineer', name: '火药房工兵', icon: '🧨',
      hp: 130, atk: 10, range: 1, armor: 0,
      chapter: '第十三章 · 格灵岛反攻', habitat: '岸防炮垒',
      desc: '专门点燃弹药库的工兵，一旦得手会引发范围爆炸——必须优先击杀。',
      trait: '⚠️ 点燃弹药库 · 范围爆炸'
    },
    boss_iron_admiral: {
      id: 'boss_iron_admiral', name: '铁壁提督', icon: '🎖️', boss: true, image: 'images/boss_iron_admiral.jpg',
      hp: 2100, atk: 27, range: 3, armor: 11,
      chapter: '第十三章 · 格灵岛反攻', habitat: '岸防炮垒高台',
      desc: '炮垒指挥官。每两回合调动未占领的炮台齐射，落弹留下燃烧格；玩家抢占炮台后可用炮火把燃烧格清成安全区。',
      trait: '💣 齐射号令 · 随机落弹+燃烧格 / 抢占炮台可反制'
    },
    island_bog_beast: {
      id: 'island_bog_beast', name: '沼地妖兽', icon: '🐊',
      hp: 300, atk: 19, range: 1, armor: 3,
      chapter: '第十三章 · 格灵岛反攻', habitat: '腐沼迷境',
      desc: '黑沼里伏击的巨兽，皮糙肉厚，喜欢把猎物拖进毒沼。',
      trait: '血厚 · 近战'
    },
    island_plague_medic: {
      id: 'island_plague_medic', name: '毒巫医', icon: '🧪',
      hp: 190, atk: 15, range: 3, armor: 1,
      chapter: '第十三章 · 格灵岛反攻', habitat: '腐沼迷境',
      desc: '能把浅滩临时转化为毒沼的巫医，是瘴气蔓延的源头。',
      trait: '☠️ 转化毒沼 · 远程'
    },
    island_corpse: {
      id: 'island_corpse', name: '腐尸召唤物', icon: '🧟',
      hp: 160, atk: 13, range: 1, armor: 0,
      chapter: '第十三章 · 格灵岛反攻', habitat: '腐沼迷境',
      desc: '母巫秽雨召出的腐尸，专门堵住高地入口。',
      trait: '召唤物 · 堵路'
    },
    boss_mire_matron: {
      id: 'boss_mire_matron', name: '腐沼母巫', icon: '🧙', boss: true, image: 'images/boss_mire_matron.jpg',
      hp: 2400, atk: 26, range: 3, armor: 7,
      chapter: '第十三章 · 格灵岛反攻', habitat: '腐沼迷境深处',
      desc: '沼泽首领。每四回合降下秽雨，将半数浅滩变为毒沼并召唤腐尸堵住高地；要抢在变格前占据高地。',
      trait: '☠️ 秽雨笼罩 · 半数浅滩变毒沼+召唤腐尸堵高地'
    },
    island_greatsword: {
      id: 'island_greatsword', name: '要塞大剑卫', icon: '⚔️',
      hp: 280, atk: 22, range: 1, armor: 5,
      chapter: '第十三章 · 格灵岛反攻', habitat: '山地要塞',
      desc: '守在坡道上的重剑卫，占据高处时格外凶猛。',
      trait: '高低差加成 · 近战'
    },
    island_spearman: {
      id: 'island_spearman', name: '掷矛兵', icon: '🔱',
      hp: 180, atk: 20, range: 3, armor: 1,
      chapter: '第十三章 · 格灵岛反攻', habitat: '山地要塞',
      desc: '从高台往下投掷长矛的远程兵，高位攻击又快又准。',
      trait: '远程 · 高位压制'
    },
    island_shieldwall: {
      id: 'island_shieldwall', name: '盾墙方阵', icon: '🛡️',
      hp: 340, atk: 14, range: 1, armor: 10,
      chapter: '第十三章 · 格灵岛反攻', habitat: '山地要塞',
      desc: '相邻结成方阵的盾兵，正面伤害减半——需绕侧后或破阵。',
      trait: '盾墙 · 正面减伤50%'
    },
    island_high_mage: {
      id: 'island_high_mage', name: '高台法师', icon: '🔮',
      hp: 170, atk: 24, range: 4, armor: 0,
      chapter: '第十三章 · 格灵岛反攻', habitat: '山地要塞顶层',
      desc: '站在顶层平台施法的法师，视野覆盖整条坡道。',
      trait: '远程 · 高台压制'
    },
    boss_landslide_giant: {
      id: 'boss_landslide_giant', name: '山崩巨汉', icon: '🗿', boss: true, image: 'images/boss_landslide_giant.jpg',
      hp: 2900, atk: 31, range: 2, armor: 12,
      chapter: '第十三章 · 格灵岛反攻', habitat: '山地要塞顶层',
      desc: '要塞守将。每回合从顶层向坡道与谷底投掷落石，砸出碎石障碍并震退相邻单位；可用碎石卡断敌方增援。',
      trait: '⛰️ 落石轰击 · 碎石障碍格(不可通行2回合)+震退'
    },
    island_city_elite: {
      id: 'island_city_elite', name: '城防精锐', icon: '🪖',
      hp: 240, atk: 20, range: 2, armor: 5,
      chapter: '第十三章 · 格灵岛反攻', habitat: '主城街巷',
      desc: '主城城防军的精锐，分多路封堵街口。',
      trait: '多线 · 中等护甲'
    },
    island_ranger: {
      id: 'island_ranger', name: '游侠', icon: '🏹',
      hp: 170, atk: 19, range: 4, armor: 1,
      chapter: '第十三章 · 格灵岛反攻', habitat: '主城屋顶',
      desc: '占据屋顶的远程射手，居高临下压制街道。',
      trait: '屋顶 · 远程压制'
    },
    island_arsonist: {
      id: 'island_arsonist', name: '纵火队', icon: '🔥',
      hp: 150, atk: 16, range: 2, armor: 0,
      chapter: '第十三章 · 格灵岛反攻', habitat: '主城街巷',
      desc: '放火形成火巷格阻断通路的纵火兵，可从相邻水道取水灭火。',
      trait: '🔥 火巷 · 阻断通路+灼烧'
    },
    island_militia: {
      id: 'island_militia', name: '增援民兵', icon: '🪓',
      hp: 140, atk: 13, range: 1, armor: 1,
      chapter: '第十三章 · 格灵岛反攻', habitat: '主城要点',
      desc: '据点失守时刷出的敌方增援民兵，人数众多。',
      trait: '据点增援'
    },
    boss_flame_marquis: {
      id: 'boss_flame_marquis', name: '烈焰侯爵', icon: '🔥', boss: true, image: 'images/boss_flame_marquis.jpg',
      hp: 3200, atk: 30, range: 3, armor: 9,
      chapter: '第十三章 · 格灵岛反攻', habitat: '主城官邸',
      desc: '城主。每三回合点燃一条主街格线，把地图切割成互不连通的区块，迫使玩家分兵；快速抢点可避免被分割包围。',
      trait: '🔥 火巷封锁 · 每3回合切割地图 / 需快速抢点'
    },
    island_temple_guard: {
      id: 'island_temple_guard', name: '神殿圣卫', icon: '🛡️',
      hp: 260, atk: 20, range: 1, armor: 7,
      chapter: '第十三章 · 格灵岛反攻', habitat: '神殿回廊',
      desc: '守护回廊的重甲圣卫，光照下攻防更高。',
      trait: '光照加成 · 重甲'
    },
    island_rune_priest: {
      id: 'island_rune_priest', name: '符文祭司', icon: '📜',
      hp: 200, atk: 21, range: 3, armor: 2,
      chapter: '第十三章 · 格灵岛反攻', habitat: '神殿回廊',
      desc: '能切换整片区域明暗的祭司，明暗翻转时最危险。',
      trait: '🌗 切换明暗 · 远程'
    },
    island_phantom: {
      id: 'island_phantom', name: '幻影守卫', icon: '👻',
      hp: 130, atk: 24, range: 2, armor: 0,
      chapter: '第十三章 · 格灵岛反攻', habitat: '神殿暗影区',
      desc: '只在暗影区显形的幻影，光照下会被驱散。',
      trait: '暗影隐身 · 需范围技清除'
    },
    boss_dual_priest: {
      id: 'boss_dual_priest', name: '双相神官', icon: '🌗', boss: true, image: 'images/boss_dual_priest.jpg',
      hp: 3400, atk: 28, range: 4, armor: 8,
      chapter: '第十三章 · 格灵岛反攻', habitat: '神殿中央祭坛',
      desc: '神殿守护者。每隔一回合翻转全图明暗：阴影中召唤幻影，光亮中给自己护盾；需在光照回合破盾、暗影回合清幻影。',
      trait: '🌗 明暗转换 · 光中护盾/暗中召幻影 / 符文踩踏解通路'
    },
    island_vein: {
      id: 'island_vein', name: '岛脉能量体', icon: '⚡',
      hp: 260, atk: 18, range: 2, armor: 3,
      chapter: '第十三章 · 格灵岛反攻', habitat: '王座能量脉格',
      desc: '王座周围的能量脉格凝聚体，激活后会释放范围冲击波；瘫痪全部脉格可让岛主陷入虚弱。',
      trait: '⚡ 脉格 · 瘫痪全部使BOSS虚弱'
    },
    boss_grinn_lord: {
      id: 'boss_grinn_lord', name: '格灵之主', icon: '👑', boss: true, image: 'images/boss_grinn_lord_p1.jpg',
      hp: 5200, atk: 34, range: 4, armor: 14,
      chapter: '第十三章 · 格灵岛反攻', habitat: '岛主王座大殿',
      desc: '格灵岛的岛主。一阶段远程指挥脉格冲击波，血量过半离座觉醒：脉格全转爆发格、地图持续重组、可用空间逐回合缩小；相邻队友可合击，血越低伤害越高。',
      trait: '👑 双阶段 · 【深渊锚定】封锁格｜【岛核崩鸣】熔岩废墟 / 脉格全瘫=虚弱窗口'
    },
    /* v33.76 PVE BOSS 挑战 */
    boss_storm_pve: {
      id: 'boss_storm_pve', name: '凋灵风暴·PVE挑战', icon: '🌪️', boss: true, image: 'images/boss_storm_p1.jpg',
      hp: 12000, atk: 48, range: 4, armor: 28,
      chapter: 'BOSS挑战', habitat: '吞噬世界之风',
      desc: '从风暴猎人模式移植而来的终末灾害。三阶段合计约12000血，技能伤害、吞噬回血与召唤物同步强化，拖得越久越难打。',
      trait: '🌪️ 三阶段 · 风暴之首/共生体/风暴射线 · 吞噬地图成长'
    },
    boss_dragon_pve: {
      id: 'boss_dragon_pve', name: '执行之龙·PVE挑战', icon: '🐉', boss: true, image: 'images/execution_dragon.jpg',
      hp: 12000, atk: 60, range: 3, armor: 42,
      chapter: 'BOSS挑战', habitat: '无名之地',
      desc: '从终末之诗模式移植而来的法则之龙。两阶段合计约12000血，龙息、冲撞、冲击波与无名之地全面强化。',
      trait: '🐉 双阶段 · 龙息领域/无名之地 · 法则能量强化'
    }
  };

  /* ============================================================
     章节 & 关卡
     ============================================================ */
  // v33.13 幕（Act）系统：第一幕·星门重启 / 第二幕·村民王国，主界面先选幕再进关卡；副本按幕归属
  var ACTS = [
    { id: 1, name: '星门重启', icon: '🌀', sub: 'ACT I · 星门重启', desc: '从矿洞深处到末地穹顶，再到星门背面那页没烧尽的记忆。', accent: '#7fd7ff' },
    { id: 2, name: '村民王国', icon: '🏰', sub: 'ACT II · 村民王国', desc: '门的另一边，王冠、谎言，与被埋在地下的一切。', accent: '#e8c86b' },
    { id: 3, name: '白银之城', icon: '🏙️', sub: 'ACT III · 白银之城', desc: '闭关锁国的繁华之城，格灵的神秘科技，与藏在王座后的刀。', accent: '#cfe8ff' }
  ];
  var CHAPTERS = [
    { id: 1, name: '初入世界', icon: '🌍', open: true, act: 1, sub: '矿洞深处不合常理的光' },
    { id: 2, name: '幽匿回声', icon: '🌑', open: true, act: 1, sub: '深岩之下，有什么在呼吸' },
    { id: 3, name: '下界之门', icon: '🔥', open: true, act: 1, sub: '门后是烧了几百年的天空' },
    { id: 4, name: '末地穹顶', icon: '🌌', open: true, act: 1, sub: '穹顶之上，只剩末影与龙' },
    // v33.07 材料 / 经验副本不再计入主线章节：dungeon:true 的组在「副本挑战」分区独立展示，不占用章号
    { id: 5, name: '秘境试炼', icon: '🏛️', open: true, act: 1, dungeon: true, sub: '材料副本 · 反复踏入取回突破所需' },
    { id: 6, name: '经验试炼', icon: '🧪', open: true, act: 1, dungeon: true, sub: '经验副本 · 以高强度战斗换取大量经验' },
    { id: 7, name: '遗页', icon: '📖', open: true, act: 1, sub: '被撕掉的那最后一页 · 星门背面' },
    // v33.08 第二幕 · 村民王国：星门彼端的世界，误会与阶级的 dark fable
    { id: 8, name: '村民王国', icon: '🏰', open: true, act: 2, sub: '门的那一边，谁才是真正的掠夺者' },
    // v33.13 第二幕续 · 地下实验室：傀儡国王背后的黑手，与被藏起来的名字
    { id: 9, name: '地下实验室', icon: '🧪', open: true, act: 2, sub: '王冠是空的，线的一头，连着地下' },
    // v33.13 第二幕专属副本：副本也按幕分开归属
    { id: 10, name: '王国残骸试炼', icon: '🏚️', open: true, act: 2, dungeon: true, sub: '材料副本 · 从王国的残骸里取回突破所需' },
    { id: 11, name: '培养舱试炼', icon: '🧬', open: true, act: 2, dungeon: true, sub: '经验副本 · 高强度对抗换取大量经验' },
    // v33.44 第三幕 · 白银之城：GOS 汇报 → 乔装潜入 → 地牢/求援 → 真相 → 刺杀国王
    { id: 12, name: '白银之城', icon: '🏙️', open: true, act: 3, sub: '闭关锁国的城，与城外不属于这个世界的科技' },
    // v33.70 第三幕续 · 格灵岛反攻突袭：外海滩头一路突入岛内核心（13-1~13-8）
    { id: 13, name: '格灵岛反攻', icon: '🏝️', open: true, act: 3, sub: '登陆、突入、夺还——岛主王座下的科技之源' },
    // v33.76 PVE BOSS 挑战：原 PVP 风暴猎人 / 终末之诗移植入 PVE（约12000血强化版）
    { id: 14, name: 'BOSS挑战', icon: '🐉', open: true, act: 3, dungeon: true, sub: '凋灵风暴与执行之龙 · 12000血强化复刻' }
  ];
  // 主线章节（非副本）/ 副本章节；可传 act 过滤（v33.13 幕分离）
  function mainChapters(act) {
    return CHAPTERS.filter(function (c) {
      return !c.dungeon && (act == null || c.act === act);
    });
  }
  function dungeonChapters(act) {
    return CHAPTERS.filter(function (c) {
      return !!c.dungeon && (act == null || c.act === act);
    });
  }
  function actOfChapter(chapterId) {
    var ch = CHAPTERS.filter(function (c) { return c.id === chapterId; })[0];
    return ch ? (ch.act || 1) : 1;
  }
  function actById(id) {
    return ACTS.filter(function (a) { return a.id === id; })[0] || ACTS[0];
  }

  var STAGES = [
    /* ============ 第一章 · 初入世界 ============ */
    {
      id: '1-1', chapter: 1, no: 1, map: 'mine',
      name: '矿洞', icon: '⛏️',
      goal: '击败所有敌人',
      reward: { emerald: 50, diamond: 10 },
      pre: 's1_1_pre', post: 's1_1_post',
      enemies: [
        { id: 'zombie', count: 4, rank: 1 },
        { id: 'skeleton', count: 2, rank: 3 }
      ]
    },
    {
      id: '1-2', chapter: 1, no: 2, map: 'mine',
      name: '深入矿洞', icon: '🕯️',
      goal: '击败所有敌人',
      reward: { emerald: 150, diamond: 0 },
      pre: 's1_2_pre', post: 's1_2_post',
      enemies: [
        { id: 'creeper', count: 1, rank: 1 },
        { id: 'zombie', count: 6, rank: 1 },
        { id: 'skeleton', count: 3, rank: 3 }
      ]
    },
    {
      id: '1-3', chapter: 1, no: 3, map: 'mine',
      name: '蛛巢岔道', icon: '🕸️',
      goal: '击败所有敌人',
      reward: { emerald: 130, diamond: 15 },
      pre: 's1_3_pre', post: 's1_3_post',
      enemies: [
        { id: 'spider', count: 3, rank: 1 },
        { id: 'cave_spider', count: 2, rank: 1 },
        { id: 'bat', count: 2, rank: 3 }
      ]
    },
    {
      id: '1-4', chapter: 1, no: 4, map: 'mine',
      name: '矿车枢纽', icon: '🚃',
      goal: '击败锈铁守望者',
      miniBoss: true,
      reward: { emerald: 220, diamond: 30, gear: 'g_iron' },
      pre: 's1_4_pre', post: 's1_4_post',
      cg: { name: '锈铁守望者', icon: '🤖', title: 'MINI BOSS', line: '“禁止……通行……”' },
      enemies: [
        { id: 'boss_golem', count: 1, rank: 1 },
        { id: 'silverfish', count: 3, rank: 1 }
      ]
    },
    {
      id: '1-5', chapter: 1, no: 5, map: 'nether',
      name: '岩心熔炉', icon: '🌋',
      goal: '击败岩心·伊格尼斯',
      boss: true,
      reward: { emerald: 400, diamond: 60, weapon: 'w4_diamond' },
      pre: 's1_5_pre', post: 's1_5_post',
      cg: { name: '岩心·伊格尼斯', icon: '🌋', title: 'CHAPTER BOSS · 第一章 · 章末首领', line: '“又一块……碎片……”' },
      enemies: [
        { id: 'boss_magma', count: 1, rank: 1 },
        { id: 'spider', count: 2, rank: 1 },
        { id: 'skeleton', count: 2, rank: 3 }
      ]
    },
    /* ============ 第二章 · 幽匿回声 ============ */
    {
      id: '2-1', chapter: 2, no: 1, map: 'deep',
      name: '深岩裂隙', icon: '⛰️',
      goal: '击败所有敌人',
      reward: { emerald: 200, diamond: 20 },
      pre: 's2_1_pre', post: 's2_1_post',
      enemies: [
        { id: 'husk', count: 3, rank: 1 },
        { id: 'silverfish', count: 4, rank: 1 }
      ]
    },
    {
      id: '2-2', chapter: 2, no: 2, map: 'deep',
      name: '幽匿回廊', icon: '🌿',
      goal: '击败所有敌人',
      reward: { emerald: 220, diamond: 25 },
      pre: 's2_2_pre', post: 's2_2_post',
      enemies: [
        { id: 'sculk_mite', count: 4, rank: 1 },
        { id: 'cave_spider', count: 2, rank: 1 },
        { id: 'skeleton', count: 2, rank: 3 }
      ]
    },
    {
      id: '2-3', chapter: 2, no: 3, map: 'deep',
      name: '远古祭坛', icon: '📢',
      goal: '击败回响之喉',
      miniBoss: true,
      reward: { emerald: 300, diamond: 40, gear: 'g_diamond' },
      pre: 's2_3_pre', post: 's2_3_post',
      cg: { name: '回响之喉', icon: '📢', title: 'MINI BOSS', line: '“你的名字……我听见了……”' },
      enemies: [
        { id: 'boss_screecher', count: 1, rank: 1 },
        { id: 'sculk_mite', count: 3, rank: 1 },
        { id: 'cave_spider', count: 2, rank: 1 }
      ]
    },
    {
      id: '2-4', chapter: 2, no: 4, map: 'deep',
      name: '遗失之城', icon: '🏛️',
      goal: '击败所有敌人',
      reward: { emerald: 330, diamond: 45 },
      pre: 's2_4_pre', post: 's2_4_post',
      enemies: [
        { id: 'deep_knight', count: 2, rank: 1 },
        { id: 'husk', count: 2, rank: 1 },
        { id: 'bat', count: 2, rank: 3 }
      ]
    },
    {
      id: '2-5', chapter: 2, no: 5, map: 'deep',
      name: '远古城市核心', icon: '👁️',
      goal: '击败监守者',
      boss: true,
      reward: { emerald: 600, diamond: 100, weapon: 'w5_nether' },
      pre: 's2_5_pre', post: 's2_5_post',
      cg: { name: '监守者', icon: '👁️', title: 'CHAPTER BOSS · 第二章 · 章末首领', line: '“……听到了。”' },
      enemies: [
        { id: 'boss_warden', count: 1, rank: 1 },
        { id: 'deep_knight', count: 1, rank: 1 }
      ]
    },
    /* ============ 第三章 · 下界之门 ============ */
    {
      id: '3-1', chapter: 3, no: 1, map: 'nether',
      name: '下界之门', icon: '⛩️',
      goal: '击败所有敌人',
      reward: { emerald: 350, diamond: 30 },
      pre: 's3_1_pre', post: 's3_1_post',
      enemies: [
        { id: 'zombified_piglin', count: 3, rank: 1 },
        { id: 'blaze', count: 2, rank: 3 }
      ]
    },
    {
      id: '3-2', chapter: 3, no: 2, map: 'nether',
      name: '熔岩海', icon: '🌋',
      goal: '击败所有敌人',
      reward: { emerald: 380, diamond: 35 },
      pre: 's3_2_pre', post: 's3_2_post',
      enemies: [
        { id: 'magma_cube', count: 3, rank: 1 },
        { id: 'zombified_piglin', count: 2, rank: 1 },
        { id: 'blaze', count: 2, rank: 3 }
      ]
    },
    {
      id: '3-3', chapter: 3, no: 3, map: 'nether',
      name: '下界要塞', icon: '🏰',
      goal: '击败所有敌人',
      reward: { emerald: 400, diamond: 40 },
      pre: 's3_3_pre', post: 's3_3_post',
      enemies: [
        { id: 'wither_skeleton', count: 3, rank: 1 },
        { id: 'blaze', count: 2, rank: 1 },
        { id: 'magma_cube', count: 1, rank: 3 }
      ]
    },
    {
      id: '3-4', chapter: 3, no: 4, map: 'nether',
      name: '熔岩海上空', icon: '👻',
      goal: '击败恶魂王',
      miniBoss: true,
      reward: { emerald: 450, diamond: 55, gear: 'g_diamond' },
      pre: 's3_4_pre', post: 's3_4_post',
      cg: { name: '恶魂王', icon: '👻', title: 'MINI BOSS', line: '“呜——嗷——”（整片下界都在跟着哭）' },
      enemies: [
        { id: 'boss_ghast', count: 1, rank: 3 },
        { id: 'magma_cube', count: 2, rank: 1 }
      ]
    },
    {
      id: '3-5', chapter: 3, no: 5, map: 'nether',
      name: '凋灵祭坛', icon: '☠️',
      goal: '击败凋灵',
      boss: true,
      reward: { emerald: 800, diamond: 90, weapon: 'w5_ender' },
      pre: 's3_5_pre', post: 's3_5_post',
      cg: { name: '凋灵', icon: '☠️', title: 'CHAPTER BOSS · 第三章 · 章末首领', line: '“碎片……都该，归我。”' },
      enemies: [
        { id: 'boss_wither', count: 1, rank: 1 },
        { id: 'wither_skeleton', count: 2, rank: 1 }
      ]
    },
    /* ============ 第四章 · 末地穹顶 ============ */
    {
      id: '4-1', chapter: 4, no: 1, map: 'end',
      name: '末地裂隙', icon: '🟪',
      goal: '击败所有敌人',
      reward: { emerald: 450, diamond: 45 },
      pre: 's4_1_pre', post: 's4_1_post',
      enemies: [
        { id: 'enderman', count: 2, rank: 1 },
        { id: 'endermite', count: 4, rank: 1 }
      ]
    },
    {
      id: '4-2', chapter: 4, no: 2, map: 'end',
      name: '虚空回廊', icon: '🕳️',
      goal: '击败所有敌人',
      reward: { emerald: 480, diamond: 50 },
      pre: 's4_2_pre', post: 's4_2_post',
      enemies: [
        { id: 'endermite', count: 4, rank: 1 },
        { id: 'enderman', count: 2, rank: 1 },
        { id: 'shulker', count: 2, rank: 3 }
      ]
    },
    {
      id: '4-3', chapter: 4, no: 3, map: 'end',
      name: '紫颂园林', icon: '🌿',
      goal: '击败所有敌人',
      reward: { emerald: 500, diamond: 55 },
      pre: 's4_3_pre', post: 's4_3_post',
      enemies: [
        { id: 'shulker', count: 3, rank: 3 },
        { id: 'enderman', count: 3, rank: 1 }
      ]
    },
    {
      id: '4-4', chapter: 4, no: 4, map: 'end',
      name: '苍穹堡垒', icon: '🐚',
      goal: '击败潜影泰坦',
      miniBoss: true,
      reward: { emerald: 560, diamond: 65, gear: 'g_nether' },
      pre: 's4_4_pre', post: 's4_4_post',
      cg: { name: '潜影泰坦', icon: '🐚', title: 'MINI BOSS', line: '“——咔。”（壳开了）' },
      enemies: [
        { id: 'boss_shulker_titan', count: 1, rank: 1 },
        { id: 'shulker', count: 2, rank: 3 }
      ]
    },
    {
      id: '4-5', chapter: 4, no: 5, map: 'end',
      name: '终焉龙巢', icon: '🐉',
      goal: '击败末影龙·终焉',
      boss: true,
      reward: { emerald: 1000, diamond: 120, weapon: 'w6_genesis' },
      pre: 's4_5_pre', post: 's4_5_post',
      cg: { name: '末影龙·终焉', icon: '🐉', title: 'CHAPTER BOSS · 第四章 · 最终首领', line: '“把它，还回来。”' },
      enemies: [
        { id: 'boss_enderdragon', count: 1, rank: 1 },
        { id: 'enderman', count: 2, rank: 1 }
      ]
    },

    /* ============ 第五章 · 秘境试炼（v32.73 突破材料副本，可重复挑战） ============ */
    {
      id: '5-1', chapter: 5, no: 1, map: 'ancient',
      name: '铁匠遗物', icon: '⚒️',
      goal: '击败所有敌人',
      matDrops: { iron1: 1 },
      reward: { emerald: 0, diamond: 0 },
      enemies: [
        { id: 'boss_golem', count: 1, rank: 1 },
        { id: 'silverfish', count: 3, rank: 1 }
      ]
    },
    {
      id: '5-2', chapter: 5, no: 2, map: 'ancient',
      name: '猪灵堡垒', icon: '🐷',
      goal: '击败所有敌人',
      matDrops: { gold: 1 },
      reward: { emerald: 0, diamond: 0 },
      enemies: [
        { id: 'zombified_piglin', count: 4, rank: 1 },
        { id: 'blaze', count: 2, rank: 3 }
      ]
    },
    {
      id: '5-3', chapter: 5, no: 3, map: 'ancient',
      name: '古城遗址', icon: '🏚️',
      goal: '击败所有敌人',
      matDrops: { iron2: 1 },
      reward: { emerald: 0, diamond: 0 },
      enemies: [
        { id: 'deep_knight', count: 2, rank: 1 },
        { id: 'boss_screecher', count: 1, rank: 1 }
      ]
    },
    {
      id: '5-4', chapter: 5, no: 4, map: 'ancient',
      name: '钻石傀儡', icon: '💠',
      goal: '击败所有敌人',
      matDrops: { diamond: 1 },
      reward: { emerald: 0, diamond: 0 },
      enemies: [
        { id: 'boss_golem', count: 2, rank: 1 },
        { id: 'silverfish', count: 2, rank: 1 }
      ]
    },
    {
      id: '5-5', chapter: 5, no: 5, map: 'ancient',
      name: '废墟图书馆', icon: '📚',
      goal: '击败所有敌人',
      matDrops: { tpl1: 1 },
      reward: { emerald: 0, diamond: 0 },
      enemies: [
        { id: 'wither_skeleton', count: 3, rank: 1 },
        { id: 'blaze', count: 2, rank: 3 }
      ]
    },
    {
      id: '5-6', chapter: 5, no: 6, map: 'ancient',
      name: '废墟图书馆 Lv2', icon: '📖',
      goal: '击败凋灵',
      matDrops: { tpl2: 1 },
      reward: { emerald: 0, diamond: 0 },
      enemies: [
        { id: 'boss_wither', count: 1, rank: 1 },
        { id: 'wither_skeleton', count: 2, rank: 1 }
      ]
    },

    /* ============ 第六章 · 经验试炼（v32.78 经验副本，高强度 / 可重复 / 默认开放） ============ */
    {
      id: '6-1', chapter: 6, no: 1, map: 'ancient',
      name: '余烬回廊', icon: '🩸',
      goal: '击败所有试炼守卫',
      expDungeon: true,
      expPerKill: 10,   // 每击败 1 只怪物 +10 经验
      expClear: 20,     // 通关额外 +20 经验
      reward: { emerald: 0, diamond: 0 },
      cg: { name: '余烬的看门人', icon: '🩸', title: 'TRIAL · 经验试炼', line: '“你们要的不是胜利，是记得自己为何而战。”' },
      enemies: [
        { id: 'boss_warden', count: 1, rank: 1 },
        { id: 'boss_wither', count: 1, rank: 1 },
        { id: 'deep_knight', count: 2, rank: 1 },
        { id: 'wither_skeleton', count: 2, rank: 3 }
      ]
    },

    /* ============ 第七章 · 遗页（v33.04 黑暗史诗） ============ */
    {
      id: '7-1', chapter: 7, no: 1, map: 'archive',
      name: '落灰之阶', icon: '🪶',
      goal: '击败所有敌人',
      reward: { emerald: 320, diamond: 40 },
      pre: 's7_1_pre', post: 's7_1_post',
      enemies: [
        { id: 'ash_zombie', count: 5, rank: 1 },
        { id: 'page_wraith', count: 3, rank: 3 }
      ]
    },
    {
      id: '7-2', chapter: 7, no: 2, map: 'archive',
      name: '缄默阅览室', icon: '📇',
      goal: '击败索引·缄默',
      miniBoss: true,
      reward: { emerald: 420, diamond: 55 },
      pre: 's7_2_pre', post: 's7_2_post',
      cg: { name: '索引·缄默', icon: '📇', title: 'MINI BOSS · 第七章', line: '“我知道每一句在哪里。我不知道它们说了什么。”' },
      enemies: [
        { id: 'boss_index_silent', count: 1, rank: 1 },
        { id: 'ink_blot', count: 4, rank: 1 }
      ]
    },
    {
      id: '7-3', chapter: 7, no: 3, map: 'archive',
      name: '无量书廊', icon: '📚',
      goal: '击败所有敌人',
      reward: { emerald: 480, diamond: 60 },
      pre: 's7_3_pre', post: 's7_3_post',
      enemies: [
        { id: 'ink_blot', count: 6, rank: 1 },
        { id: 'page_wraith', count: 4, rank: 3 }
      ]
    },
    {
      id: '7-4', chapter: 7, no: 4, map: 'archive',
      name: '墨海', icon: '🖤',
      goal: '击败洇·墨后',
      miniBoss: true,
      reward: { emerald: 560, diamond: 70 },
      pre: 's7_4_pre', post: 's7_4_post',
      cg: { name: '洇·墨后', icon: '🖤', title: 'MINI BOSS · 第七章', line: '“我念一个字，就忘一个字。念到最后，只剩你。”' },
      enemies: [
        { id: 'boss_ink_queen', count: 1, rank: 1 },
        { id: 'ink_blot', count: 5, rank: 1 }
      ]
    },
    {
      id: '7-5', chapter: 7, no: 5, map: 'archive',
      name: '终页 · 执笔之厅', icon: '✒️',
      goal: '击败执笔者·无名',
      boss: true,
      reward: { emerald: 900, diamond: 120, weapon: 'w7_nameless_quill' },
      pre: 's7_5_pre', post: 's7_5_post',
      cg: { name: '执笔者·无名', icon: '🪶', image: 'images/ch7_entry_cg.jpg', title: 'CHAPTER BOSS · 第七章 · 终页', line: '“我记得四十九轮里的每一个人。没有一个记得我。”' },
      enemies: [
        { id: 'boss_nameless', count: 1, rank: 1 },
        { id: 'page_wraith', count: 2, rank: 1 }
      ]
    },
    /* ============ 第八章 · 村民王国（第二幕 · 星门彼端）============ */
    {
      id: '8-1', chapter: 8, no: 1, map: 'village_isles',
      // v33.11 不规则地图：浮空群岛 10x8（宽于方形），中间散点虚空
      board: { w: 10, h: 8 },
      shape: ['1111111111','1111111111','1100110011','1111111111','1101001011','1110110111','1111001111','1111111111'],
      name: '星门 · 浮空群岛', icon: '🌀',
      goal: '击退袭击村庄的掠夺者',
      reward: { emerald: 520, diamond: 65 },
      pre: 's8_1_pre', post: 's8_1_post',
      cg: { name: '星门', icon: '🌀', title: 'ACT II · 第二幕 · 村民王国', line: '门的另一边，不是黄金，是一双又一双饥饿的眼睛。' },
      enemies: [
        { id: 'pillager', count: 5, rank: 1 },
        { id: 'ravager', count: 1, rank: 2 }
      ]
    },
    {
      id: '8-2', chapter: 8, no: 2, map: 'village_ring',
      // v33.11 环城水渠 11x9，中央大环洞（「中间没有地图」）
      board: { w: 11, h: 9 },
      shape: ['11111111111','11111111111','11111111111','11110001111','11100000111','11110001111','11111111111','11111111111','11111111111'],
      name: '环城水渠', icon: '💧',
      goal: '击退围城的掠夺者',
      reward: { emerald: 600, diamond: 75 },
      pre: 's8_2_pre', post: 's8_2_post',
      enemies: [
        { id: 'pillager', count: 6, rank: 1 },
        { id: 'vindicator', count: 2, rank: 2 }
      ]
    },
    {
      id: '8-3', chapter: 8, no: 3, map: 'village_isles',
      // v33.11 俘虏的证词 9x8（非方形：宽≠高），中部收缩不规则
      board: { w: 9, h: 8 },
      shape: ['111111111','111111111','111111111','110010011','110111011','111010111','111111111','111111111'],
      name: '俘虏的证词', icon: '⛓️',
      goal: '击败掠夺者头领',
      miniBoss: true,
      reward: { emerald: 700, diamond: 90 },
      pre: 's8_3_pre', post: 's8_3_post',
      cg: { name: '掠夺者头领·老铁', icon: '🪓', image: 'images/mob_boss_pillager_chief.jpg', title: 'MINI BOSS · 第八章', line: '“你们叫我们掠夺者。我们只是……没地方回去的人。”' },
      enemies: [
        { id: 'boss_pillager_chief', count: 1, rank: 1 },
        { id: 'pillager', count: 4, rank: 1 }
      ]
    },
    {
      id: '8-4', chapter: 8, no: 4, map: 'village_crown',
      // v33.11 王座厅 10x7（缩小高度），横向裂谷 + 左右通路
      board: { w: 10, h: 7 },
      shape: ['1111111111','1111111111','1111111111','1100000011','1110110111','1111111111','1111111111'],
      name: '王座厅的真相', icon: '👑',
      goal: '击败贵族私卫',
      miniBoss: true,
      reward: { emerald: 820, diamond: 105 },
      pre: 's8_4_pre', post: 's8_4_post',
      cg: { name: '大管家·金钮扣', icon: '🎩', image: 'images/mob_boss_steward.jpg', title: 'MINI BOSS · 第八章', line: '“穷人没有资格愤怒，他们只配被管理。”' },
      enemies: [
        { id: 'boss_steward', count: 1, rank: 1 },
        { id: 'vindicator', count: 3, rank: 2 }
      ]
    },
    {
      id: '8-5', chapter: 8, no: 5, map: 'village_crown',
      // v33.11 破碎王座 11x9（最大），双弧：中央竖向深渊，两侧通路
      board: { w: 11, h: 9 },
      shape: ['11111111111','11111111111','11111011111','11111011111','11110001111','11110001111','11111011111','11111111111','11111111111'],
      name: '破碎王座 · 贪婪的化身', icon: '💰',
      goal: '击败国王·金冠',
      boss: true,
      reward: { emerald: 1200, diamond: 160, weapon: 'w8_crown_shard' },
      pre: 's8_5_pre', post: 's8_5_post',
      cg: { name: '国王·金冠', icon: '👑', image: 'images/mob_boss_gold_crown.jpg', title: 'CHAPTER BOSS · 第二幕', line: '“王冠很重？那是用它压着多少人的骨头换来的。”' },
      enemies: [
        { id: 'boss_gold_crown', count: 1, rank: 1 },
        { id: 'boss_steward', count: 1, rank: 2 }
      ]
    },
    /* ============ 第九章 · 地下实验室（第二幕续 · v33.13）============
       王冠碎了，机关却还在转。傀儡的背后，是更深的黑。 */
    {
      id: '9-1', chapter: 9, no: 1, map: 'lab',
      // v33.14：遵循原版地形生成规则（lab 的 terrainPool + layout 雕刻），不再硬编码 shape
      name: '空王座', icon: '🕳️',
      goal: '循着王冠里的丝线，杀出王座厅',
      reward: { emerald: 900, diamond: 120 },
      pre: 's9_1_pre', post: 's9_1_post',
      enemies: [
        { id: 'lab_guard', count: 4, rank: 1 },
        { id: 'lab_hound', count: 2, rank: 2 }
      ]
    },
    {
      id: '9-2', chapter: 9, no: 2, map: 'lab',
      // v33.14：遵循原版地形生成规则（lab 的 terrainPool + layout 雕刻），不再硬编码 shape
      name: '培养舱回廊', icon: '🧫',
      goal: '击败实验监管者',
      miniBoss: true,
      reward: { emerald: 1050, diamond: 140 },
      pre: 's9_2_pre', post: 's9_2_post',
      cg: { name: '实验监管者·零号', icon: '🧫', image: 'images/mob_boss_lab_warden.jpg', title: 'MINI BOSS · 第九章', line: '“编号 001 到 013。每一个，都曾经有名字。”' },
      enemies: [
        { id: 'boss_lab_warden', count: 1, rank: 1 },
        { id: 'lab_guard', count: 3, rank: 1 }
      ]
    },
    {
      id: '9-3', chapter: 9, no: 3, map: 'lab',
      // v33.14：遵循原版地形生成规则（lab 的 terrainPool + layout 雕刻），不再硬编码 shape
      name: '造物主之间', icon: '👁️',
      goal: '击败实验体陆拾柒号',
      boss: true,
      reward: { emerald: 1600, diamond: 220, weapon: 'w9_lab_core' },
      pre: 's9_3_pre', post: 's9_3_post',
      cg: { name: '实验体陆拾柒号', icon: '👁️', image: 'images/mob_boss_lab_specimen.jpg', title: 'CHAPTER BOSS · 第二幕 · 真相', line: '“他们把我的名字词条抽走了。现在，我只剩编号——陆拾柒。”' },
      enemies: [
        { id: 'boss_lab_specimen', count: 1, rank: 1 },
        { id: 'lab_hound', count: 2, rank: 2 }
      ]
    },

    /* ============ 第十章 · 王国残骸试炼（第二幕材料副本，v33.13） ============ */
    {
      id: '10-1', chapter: 10, no: 1, map: 'lab',
      name: '残骸 · 铁矿脉', icon: '⛏️', goal: '击败所有敌人',
      // v33.15 第二幕后期副本：难度更高，材料产出大幅提升（原各 1 → 5~6 倍）
      matDrops: { iron1: 6, iron2: 3, tpl1: 1 }, reward: { emerald: 0, diamond: 0 },
      enemies: [ { id: 'lab_guard', count: 4, rank: 1 }, { id: 'lab_hound', count: 2, rank: 2 } ]
    },
    {
      id: '10-2', chapter: 10, no: 2, map: 'lab',
      name: '残骸 · 黄金库', icon: '💰', goal: '击败所有敌人',
      matDrops: { gold: 8, iron2: 3, tpl1: 2 }, reward: { emerald: 0, diamond: 0 },
      enemies: [ { id: 'lab_guard', count: 5, rank: 1 }, { id: 'pillager', count: 3, rank: 2 } ]
    },
    {
      id: '10-3', chapter: 10, no: 3, map: 'lab',
      name: '残骸 · 钻石柜', icon: '💠', goal: '击败所有敌人',
      matDrops: { diamond: 5, gold: 4, tpl2: 2, iron2: 3 }, reward: { emerald: 0, diamond: 0 },
      enemies: [ { id: 'lab_hound', count: 4, rank: 1 }, { id: 'vindicator', count: 3, rank: 2 } ]
    },

    /* ============ 第十一章 · 培养舱试炼（第二幕经验副本，v33.13） ============ */
    {
      id: '11-1', chapter: 11, no: 1, map: 'lab',
      name: '培养舱 · 苏醒', icon: '🧬', goal: '击败所有试炼守卫',
      // v33.15 经验大幅提升（16/34 → 32/120），并附带金锭/钻石/模板/铁锭材料
      expDungeon: true, expPerKill: 32, expClear: 120,
      matDrops: { gold: 5, diamond: 3, tpl2: 2, iron2: 4 },
      reward: { emerald: 0, diamond: 0 },
      enemies: [
        { id: 'boss_lab_warden', count: 1, rank: 1 },
        { id: 'lab_guard', count: 3, rank: 1 },
        { id: 'lab_hound', count: 3, rank: 2 }
      ]
    },

    /* ============ 第十二章 · 白银之城（第三幕第一章 v33.44）============ */
    {
      id: '12-1', chapter: 12, no: 1, map: 'silver_city',
      board: { w: 10, h: 8 },
      shape: ['1111111111','1111111111','1101111011','1111111111','1110110111','1111111111','1101111011','1111111111'],
      name: '乔装潜入 · 白银之城', icon: '🛡️',
      goal: '击退巡街官兵（击败后直接解锁第3关）',
      reward: { emerald: 1100, diamond: 140 },
      pre: 's12_1_pre', post: 's12_1_post',
      cg: { name: '白银城巡街队', icon: '🛡️', image: 'images/mob_king_guard.jpg', title: 'ACT III · 第三幕 · 白银之城', line: '“外乡人？这座城不欢迎没登记过的人。”' },
      enemies: [
        { id: 'silver_shield', count: 2, rank: 1 },
        { id: 'silver_spearman', count: 2, rank: 1 },
        { id: 'silver_archer', count: 1, rank: 1 }
      ]
    },
    {
      id: '12-2', chapter: 12, no: 2, map: 'silver_dungeon',
      board: { w: 9, h: 9 },
      shape: ['111111111','110111011','110111011','111111111','111101111','111111111','110111011','110111011','111111111'],
      name: '地牢 · 铁门之后', icon: '⛓️',
      goal: '击败地牢守卫，逃出白银城地牢',
      miniBoss: true, branch: 'dungeon',
      reward: { emerald: 1000, diamond: 130 },
      pre: 's12_2_pre', post: 's12_2_post',
      cg: { name: '地牢守卫', icon: '⛓️', image: 'images/mob_king_guard.jpg', title: 'BRANCH · 地牢', line: '“没打过巡街队的人，就得先从牢里出去。”' },
      enemies: [
        { id: 'dungeon_guard', count: 1, rank: 1 },
        { id: 'silver_spearman', count: 2, rank: 1 }
      ]
    },
    {
      id: '12-3', chapter: 12, no: 3, map: 'silver_city',
      board: { w: 11, h: 8 },
      shape: ['11111111111','11111111111','11011110111','11111111111','11110111111','11111111111','11011110111','11111111111'],
      name: '求援信号 · 守卫长', icon: '📡',
      goal: '击退援军与守卫长·银卫',
      miniBoss: true,
      reward: { emerald: 1300, diamond: 170 },
      pre: 's12_3_pre', post: 's12_3_post',
      cg: { name: '守卫长·银卫', icon: '🛡️', image: 'images/mob_king_guard.jpg', title: 'MINI BOSS · 第十二章', line: '“信号已经发出去了。你们走不了了。”' },
      enemies: [
        { id: 'boss_silver_guard', count: 1, rank: 1 },
        { id: 'silver_shield', count: 2, rank: 1 },
        { id: 'silver_archer', count: 1, rank: 2 }
      ]
    },
    {
      id: '12-4', chapter: 12, no: 4, map: 'silver_alley',
      board: { w: 10, h: 8 },
      shape: ['1111111111','1101111111','1111111111','1111011111','1111111111','1111110111','1111111111','1111111111'],
      name: '黑影 · 芩的真相', icon: '🌑',
      goal: '突破伏击，听黑影说完白银之城的故事',
      reward: { emerald: 1400, diamond: 180 },
      pre: 's12_4_pre', post: 's12_4_post',
      enemies: [
        { id: 'silver_spearman', count: 2, rank: 1 },
        { id: 'silver_archer', count: 2, rank: 1 },
        { id: 'silver_shield', count: 1, rank: 2 }
      ]
    },
    {
      id: '12-5', chapter: 12, no: 5, map: 'silver_throne',
      board: { w: 10, h: 9 },
      shape: ['1111111111','1111111111','1101111011','1111111111','1111011111','1111111111','1101111011','1111111111','1111111111'],
      name: '刺杀国王 · 白银二世', icon: '👑',
      goal: '避开视野2格的巡逻守卫，击杀白银二世',
      boss: true, stealth: true,
      reward: { emerald: 2000, diamond: 260, weapon: 'w12_silver_edge' },
      pre: 's12_5_pre', post: 's12_5_post',
      cg: { name: '白银二世', icon: '👑', image: 'images/mob_boss_silver_ii.jpg', title: 'CHAPTER BOSS · 第三幕 · 白银之城', line: '“城墙是账本，百姓是四舍五入掉的零头。”' },
      enemies: [
        { id: 'boss_silver_ii', count: 1, rank: 1 },
        { id: 'king_guard', count: 2, rank: 1 }
      ]
    },

    /* ============ v33.67 第三幕续 · 格灵岛舰队入侵（12-6~12-10）============
       海陆双线：上半水域敌舰 / 下半沙滩我方；剧情解锁避水咒后水中可普攻 */
    {
      id: '12-6', chapter: 12, no: 6, map: 'fleet_coast',
      board: { w: 16, h: 16 },
      name: '近海警戒 · 敌舰抵岸', icon: '🌊',
      goal: '坚守6回合，全歼侦察舰队，保全海岸瞭望塔',
      reward: { emerald: 1600, diamond: 200 },
      pre: 's12_6_pre', post: 's12_6_post',
      cg: { name: '格灵侦察舰队', icon: '⛵', image: 'images/boss_grinn_flagship.jpg', title: 'ACT III · 续章 · 格灵岛入侵', line: '“反叛的城邦，该学会什么叫大海的规矩了。”' },
      // 机制：坚守回合数 + 瞭望塔箭雨（可激活）+ 瞭望塔守护
      fleet: { holdTurns: 6, towerArrow: { damage: 18, cd: 3 }, protectTower: true },
      enemies: [
        { id: 'gling_skiff', count: 4, rank: 1 },
        { id: 'gling_infantry', count: 3, rank: 1 },
        { id: 'gling_archer', count: 2, rank: 1 }
      ]
    },
    {
      id: '12-7', chapter: 12, no: 7, map: 'fleet_coast',
      board: { w: 16, h: 16 },
      name: '岸防死守 · 炮火封锁', icon: '🔥',
      goal: '击溃先锋舰队，至少保全2座岸防炮台',
      reward: { emerald: 1800, diamond: 230 },
      pre: 's12_7_pre', post: 's12_7_post',
      cg: { name: '格灵先锋舰队', icon: '🚢', image: 'images/boss_grinn_flagship.jpg', title: 'WAVE · 岸防炮火', line: '“炮击舰就位——把他们的防线从海上轰平。”' },
      // 机制：双线压力 + 工程兵破坏炮台（优先击杀）+ 城防主炮蓄力
      fleet: { protectTowers: 2, towersTotal: 4, cannonCharge: { damage: 55, cd: 4 }, engineerPriority: true },
      enemies: [
        { id: 'gling_engineer', count: 3, rank: 1 },
        { id: 'gling_warship', count: 2, rank: 1 },
        { id: 'gling_bombard', count: 2, rank: 1 },
        { id: 'gling_heavy', count: 2, rank: 1 }
      ]
    },
    {
      id: '12-8', chapter: 12, no: 8, map: 'fleet_deep',
      board: { w: 16, h: 16 },
      name: '深海破舰 · 穿插突袭', icon: '⚓',
      goal: '摧毁全部重装战舰，瓦解海上封锁，夺取制海权',
      reward: { emerald: 2100, diamond: 260 },
      pre: 's12_8_pre', post: 's12_8_post',
      cg: { name: '格灵重装舰队', icon: '⚔️', image: 'images/boss_grinn_flagship.jpg', title: 'ASSAULT · 深海破舰', line: '“交叉火力已经织好——他们插翅难逃。”' },
      // 机制：逐个击破 + 靠近爆破秒杀重舰 + 残血敌舰精英突袭
      fleet: { breach: true, eliteSurge: true, flankFirst: true },
      enemies: [
        { id: 'gling_ironclad', count: 3, rank: 1 },
        { id: 'gling_escort', count: 3, rank: 1 },
        { id: 'gling_sniper', count: 2, rank: 1 },
        { id: 'gling_marine', count: 1, rank: 1 }
      ]
    },
    {
      id: '12-9', chapter: 12, no: 9, map: 'fleet_gate',
      board: { w: 16, h: 16 },
      name: '城门鏖战 · 绝境守城', icon: '🏰',
      goal: '守住城门不破，全歼攻城联军，肃清城墙内外',
      reward: { emerald: 2400, diamond: 300 },
      pre: 's12_9_pre', post: 's12_9_post',
      cg: { name: '格灵水陆联军', icon: '🔨', image: 'images/boss_grinn_commander.jpg', title: 'SIEGE · 城门鏖战', line: '“海战结束了。现在，是攻城的时间。”' },
      // 机制：多线进攻 + 城门血量守护单位 + 中途白银守卫援军
      fleet: { gateHp: 400, gateGuarded: true, allyReinforce: { turn: 3, mob: 'silver_shield', count: 2 } },
      enemies: [
        { id: 'gling_siege', count: 3, rank: 1 },
        { id: 'gling_catapult', count: 2, rank: 1 },
        { id: 'gling_heavy', count: 2, rank: 1 },
        { id: 'gling_marine', count: 2, rank: 1 }
      ]
    },
    {
      id: '12-10', chapter: 12, no: 10, map: 'fleet_flagship',
      board: { w: 16, h: 16 },
      name: '终焉决战 · 击沉主舰', icon: '⚓',
      goal: '摧毁四座核心炮台破盾，击沉旗舰，击败舰队统领',
      boss: true,
      reward: { emerald: 3000, diamond: 400, weapon: 'w13_grinn_edge' },
      pre: 's12_10_pre', post: 's12_10_post',
      cg: { name: '格灵总指挥旗舰', icon: '⚓', image: 'images/boss_grinn_flagship.jpg', title: 'FINAL BOSS · 终焉决战', line: '“这座城，和它的反叛，一起沉进海里吧。”' },
      // 机制：双阶段（破四炮台→统领登岸）+ 绝境buff（血越低攻暴越高）
      fleet: { flagship: true, turrets: 4, twoPhase: true, desperationBuff: true, commanderAppearTurn: 0 },
      enemies: [
        { id: 'gling_turret', count: 4, rank: 1 },
        { id: 'boss_gling_flagship', count: 1, rank: 1 }
      ]
    },

    /* ============ v33.70 第十三章 · 格灵岛反攻突袭（13-1~13-8）============
       承接舰队篇：登陆格灵岛，八关八种专属地形机制，BOSS 技能直接改写地图格。
       每关通过 island:{kind,...} 配置下发服务端 tickIslandBattle 处理。 */
    {
      id: '13-1', chapter: 13, no: 1, map: 'island_tide',
      board: { w: 12, h: 12 },
      name: '潮滩登陆 · 抢滩回合战', icon: '🏖️',
      goal: '10回合内击溃滩头百夫长，占领滩头旗帜格',
      reward: { emerald: 2200, diamond: 280 },
      pre: 's13_1_pre', post: 's13_1_post',
      cg: { name: '滩头百夫长', icon: '🌊', image: 'images/boss_tide_centurion.jpg', title: 'ACT III · 格灵岛反攻 · 第一关', line: '“潮水会替我告诉你们，哪里该站，哪里该死。”' },
      island: { kind: 'tide', turnLimit: 10, tideEvery: 3, flag: true },
      enemies: [
        { id: 'island_coast_infantry', count: 3, rank: 1 },
        { id: 'island_crossbow', count: 2, rank: 1 },
        { id: 'island_patrol', count: 2, rank: 1 },
        { id: 'boss_tide_centurion', count: 1, rank: 1 }
      ]
    },
    {
      id: '13-2', chapter: 13, no: 2, map: 'island_jungle',
      board: { w: 12, h: 12 },
      name: '雾林哨站 · 伏击破袭关', icon: '🌫️',
      goal: '侦察逼出伏兵，击杀雾影猎手，打通林间通路',
      reward: { emerald: 2400, diamond: 300 },
      pre: 's13_2_pre', post: 's13_2_post',
      cg: { name: '雾影猎手', icon: '🌿', image: 'images/boss_mist_hunter.jpg', title: 'AMBUSH · 雾林哨站', line: '“你看不见的地方，我一直在。”' },
      island: { kind: 'jungle', vision: 3, cmd: 'scout' },
      enemies: [
        { id: 'island_scout', count: 3, rank: 1 },
        { id: 'island_dart', count: 2, rank: 1 },
        { id: 'island_ambusher', count: 2, rank: 1 },
        { id: 'boss_mist_hunter', count: 1, rank: 1 }
      ]
    },
    {
      id: '13-3', chapter: 13, no: 3, map: 'island_fort',
      board: { w: 12, h: 12 },
      name: '岸防炮垒 · 阵地夺还关', icon: '💣',
      goal: '占领至少2座炮台，击溃铁壁提督，瘫痪炮垒',
      reward: { emerald: 2600, diamond: 330 },
      pre: 's13_3_pre', post: 's13_3_post',
      cg: { name: '铁壁提督', icon: '🎖️', image: 'images/boss_iron_admiral.jpg', title: 'FORTRESS · 岸防炮垒', line: '“炮台在我手里，这片高地就是你们的坟。”' },
      // v33.77 炮台靠近玩家出生行、周围2格即可占领；占领后每回合炮击；炮台有血量可被击毁（随难度增血）
      island: { kind: 'fort', turrets: 3, captureTurns: 1, captureRadius: 2,
                turretHp: 300, turretDamage: 90, sabotageDamage: 130, volleyEvery: 2, needTurrets: 2 },
      enemies: [
        { id: 'island_fort_guard', count: 3, rank: 1 },
        { id: 'island_shield', count: 2, rank: 1 },
        { id: 'island_powder_engineer', count: 2, rank: 1 },
        { id: 'boss_iron_admiral', count: 1, rank: 1 }
      ]
    },
    {
      id: '13-4', chapter: 13, no: 4, map: 'island_swamp',
      board: { w: 12, h: 12 },
      name: '腐沼迷境 · 状态生存关', icon: '☠️',
      goal: '在瘴气蔓延中击杀腐沼母巫，守住至少一处高地',
      reward: { emerald: 2800, diamond: 360 },
      pre: 's13_4_pre', post: 's13_4_post',
      cg: { name: '腐沼母巫', icon: '🧙', image: 'images/boss_mire_matron.jpg', title: 'MIRE · 腐沼迷境', line: '（沼泽里传来湿冷的呼吸，整片黑水都在缓慢上涨。）' },
      island: { kind: 'swamp', cmd: 'purify', taintEvery: 4, needHighland: 1 },
      enemies: [
        { id: 'island_bog_beast', count: 3, rank: 1 },
        { id: 'island_plague_medic', count: 2, rank: 1 },
        { id: 'island_corpse', count: 3, rank: 1 },
        { id: 'boss_mire_matron', count: 1, rank: 1 }
      ]
    },
    {
      id: '13-5', chapter: 13, no: 5, map: 'island_mountain',
      board: { w: 12, h: 12 },
      name: '山地要塞 · 高低差攻防关', icon: '⛰️',
      goal: '突破两层城墙，登上顶层平台击杀山崩巨汉',
      reward: { emerald: 3000, diamond: 390 },
      pre: 's13_5_pre', post: 's13_5_post',
      cg: { name: '山崩巨汉', icon: '🗿', image: 'images/boss_landslide_giant.jpg', title: 'CITADEL · 山地要塞', line: '“山顶的每一块石头，都是我为你们准备的墓碑。”' },
      island: { kind: 'mountain', cmd: 'rush', rockEvery: 2, walls: 2 },
      enemies: [
        { id: 'island_greatsword', count: 2, rank: 1 },
        { id: 'island_spearman', count: 2, rank: 1 },
        { id: 'island_shieldwall', count: 2, rank: 1 },
        { id: 'island_high_mage', count: 1, rank: 1 },
        { id: 'boss_landslide_giant', count: 1, rank: 1 }
      ]
    },
    {
      id: '13-6', chapter: 13, no: 6, map: 'island_city',
      board: { w: 13, h: 13 },
      name: '主城市巷 · 多线争夺关', icon: '🏙️',
      goal: '占领广场与官邸两处要点，击杀烈焰侯爵，肃清主城',
      reward: { emerald: 3200, diamond: 420 },
      pre: 's13_6_pre', post: 's13_6_post',
      cg: { name: '烈焰侯爵', icon: '🔥', image: 'images/boss_flame_marquis.jpg', title: 'CITY · 主城市巷', line: '“一条街，一道火墙。你们会被切割成一段一段的。”' },
      island: { kind: 'city', points: 3, needPoints: 2, fireLaneEvery: 3 },
      enemies: [
        { id: 'island_city_elite', count: 2, rank: 1 },
        { id: 'island_ranger', count: 2, rank: 1 },
        { id: 'island_arsonist', count: 2, rank: 1 },
        { id: 'island_militia', count: 2, rank: 1 },
        { id: 'boss_flame_marquis', count: 1, rank: 1 }
      ]
    },
    {
      id: '13-7', chapter: 13, no: 7, map: 'island_temple',
      board: { w: 12, h: 12 },
      name: '神殿回廊 · 机关解谜战', icon: '🏛️',
      goal: '解开符文通路，击败双相神官，抵达王座大门',
      reward: { emerald: 3500, diamond: 450 },
      pre: 's13_7_pre', post: 's13_7_post',
      cg: { name: '双相神官', icon: '🌗', image: 'images/boss_dual_priest.jpg', title: 'TEMPLE · 神殿回廊', line: '“光与影轮转不息。你只能看见其中一半的我。”' },
      island: { kind: 'temple', cmd: 'puzzle', runes: 4, flipEvery: 2 },
      enemies: [
        { id: 'island_temple_guard', count: 2, rank: 1 },
        { id: 'island_rune_priest', count: 2, rank: 1 },
        { id: 'island_phantom', count: 2, rank: 1 },
        { id: 'boss_dual_priest', count: 1, rank: 1 }
      ]
    },
    {
      id: '13-8', chapter: 13, no: 8, map: 'island_throne',
      board: { w: 13, h: 13 },
      name: '王座核心 · 双阶段BOSS决战', icon: '👑',
      goal: '击破岛主觉醒形态，摧毁岛核',
      boss: true,
      reward: { emerald: 5000, diamond: 700, weapon: 'w14_grinn_core' },
      pre: 's13_8_pre', post: 's13_8_post',
      cg: { name: '格灵之主', icon: '👑', image: 'images/boss_grinn_lord_p1.jpg', title: 'FINAL BOSS · 岛主王座', line: '“你们以为这里是终点？这里是格灵岛科技的起点。”', jumpScare: true },
      island: { kind: 'throne', cmd: 'combo', veins: 6, twoPhase: true, phase2At: 0.5 },
      enemies: [
        { id: 'island_vein', count: 6, rank: 1 },
        { id: 'boss_grinn_lord', count: 1, rank: 1 }
      ]
    },
    /* ============ 第十四章 · BOSS挑战（v33.76：PVP 挑战移植 PVE 强化版） ============ */
    {
      id: '14-1', chapter: 14, no: 1, map: 'random',
      name: '风暴猎人 · 凋灵风暴', icon: '🌪️',
      goal: '击败强化凋灵风暴（三阶段合计约12000血）',
      boss: true,
      bossChallenge: 'storm',
      reward: { emerald: 6000, diamond: 800, weapon: 'w15_blood_rage' },
      cg: { name: '凋灵风暴', icon: '🌪️', image: 'images/boss_storm_p1.jpg', title: 'BOSS CHALLENGE · 风暴猎人', line: '“这个世界，终将被风暴吞尽。”' },
      enemies: [{ id: 'boss_storm_pve', count: 1, rank: 1 }]
    },
    {
      id: '14-2', chapter: 14, no: 2, map: 'random',
      name: '终末之诗 · 执行之龙', icon: '🐉',
      goal: '击败强化执行之龙（两阶段合计约12000血）',
      boss: true,
      bossChallenge: 'dragon',
      reward: { emerald: 8000, diamond: 1000, gear: 'g_wrist_guard' },
      cg: { name: '执行之龙', icon: '🐉', image: 'images/execution_dragon.jpg', title: 'BOSS CHALLENGE · 终末之诗', line: '“法则之下，无名者终将被执行。”' },
      enemies: [{ id: 'boss_dragon_pve', count: 1, rank: 1 }]
    }
  ];

  /* ============================================================
     v33.79 每关任务说明：把 goal 拆成「怎么赢 / 特殊机制 / 失败条件」三段清晰提示。
     优先读关卡自带的 taskBrief（若有），否则按 island/fleet/bossChallenge/goal 自动推导，
     保证每一关（含主城市巷 13-6）都能在选关卡片与战斗内看到明确说明。
     ============================================================ */
  var ISLAND_TASK_BRIEF = {
    tide:     { how: '10回合内击败滩头百夫长并占领旗帜格', mech: '每3回合涨潮，浸水格上的单位会掉血；抢先站上旗帜格并守住', fail: '队伍全灭，或超过10回合仍未占领旗帜' },
    jungle:   { how: '用【侦察】逼出伏兵，击杀雾影猎手', mech: '林中视野受限，伏兵隐匿；先用侦察指令找出并逼出它们', fail: '队伍全灭' },
    fort:     { how: '占领至少2座炮台，再击败铁壁提督', mech: '站在炮台2格内即可占领；占领后炮台每回合自动炮击最近敌人，工程兵会拆炮台', fail: '队伍全灭，或炮台被拆光后无法达成占领数' },
    swamp:    { how: '击败腐沼母巫，同时守住至少1处高地', mech: '瘴气每4回合向四周蔓延，站瘴气格会持续掉血；用【净化】清瘴气并抢占高地', fail: '队伍全灭，或高地全部失守' },
    mountain: { how: '突破两层城墙，登顶击杀山崩巨汉', mech: '每2回合落石砸格；用【冲锋】撞开石墙开路，巨汉在最高层', fail: '队伍全灭' },
    city:     { how: '占领广场/官邸等至少2处要点，并击杀烈焰侯爵', mech: '走到要点周围1格内即持续占领（不必每回合都站在点上）；火巷每3回合蔓延但不会覆盖要点/符文/祭坛；用【合击】快速清场', fail: '队伍全灭，或要点长期被敌人夺回' },
    temple:   { how: '解开符文通路，击败双相神官', mech: '符文每2回合翻转明暗；用【解谜】按当前亮面点亮通路，神官有两阶段', fail: '队伍全灭' },
    throne:   { how: '先破盾打掉BOSS第一阶段，再击杀王座上的最终首领', mech: 'BOSS二阶段有护盾，需用【合击】集火破盾；破盾前本体高减伤', fail: '队伍全灭' }
  };
  var FLEET_TASK_BRIEF = {
    '12-6': { how: '坚守6回合并全歼侦察舰队，保住海岸瞭望塔', mech: '上半是水域敌舰、下半是沙滩我方；瞭望塔箭雨每3回合可自动射击，剧情解锁避水咒后可在水中普攻', fail: '瞭望塔被毁，或队伍全灭' },
    '12-7': { how: '击溃先锋舰队，至少保全2座岸防炮台', mech: '工程兵会拆炮台，优先击杀；城防主炮每4回合蓄力一发高伤', fail: '炮台保全数不足2座，或队伍全灭' },
    '12-8': { how: '摧毁全部重装战舰，夺取制海权', mech: '战舰防御高，注意交叉火力覆盖区；用远程和技能优先点杀', fail: '队伍全灭' },
    '12-9': { how: '守住城门不破，全歼攻城联军', mech: '水陆两路同时来袭，注意分兵防守城门与海岸', fail: '城门被攻破，或队伍全灭' },
    '12-10': { how: '摧毁4座核心炮台破盾，再击沉旗舰、击败舰队统领', mech: '旗舰有护盾，必须先摧毁4座核心炮台才能破盾；破盾后集中输出', fail: '队伍全灭' }
  };
  function buildStageTaskBrief(st) {
    if (!st) return null;
    if (st.taskBrief) return st.taskBrief;
    if (st.bossChallenge === 'storm') return { how: st.goal, mech: '凋灵风暴三阶段合计约12000血，阶段切换时吞噬增益（回血+攻防）并召唤共生体；杀共生体可削弱它', fail: '队伍全灭' };
    if (st.bossChallenge === 'dragon') return { how: st.goal, mech: '执行之龙两阶段合计约12000血，龙息大范围伤害、二阶段强化；注意走位躲龙息', fail: '队伍全灭' };
    if (st.island && ISLAND_TASK_BRIEF[st.island.kind]) return ISLAND_TASK_BRIEF[st.island.kind];
    if (FLEET_TASK_BRIEF[st.id]) return FLEET_TASK_BRIEF[st.id];
    if (st.fleet) return { how: st.goal, mech: '海陆双线作战：水域敌舰需远程/技能处理，剧情解锁避水咒后可在水中普攻', fail: '守护目标被毁，或队伍全灭' };
    // 通用关卡：从 goal 与敌人构成推导
    var bossFoe = (st.enemies || []).find(function (g) { return /boss|首领|王|巨兽|泰坦|凋灵|龙/i.test(g.id); });
    if (bossFoe) return { how: st.goal, mech: '关底首领血厚、技能强，先清小怪再集火首领；留意首领的专属机制', fail: '队伍全灭' };
    return { how: st.goal, mech: '清除场上所有敌人即可通关；善用职业技能与地形，注意卡牌和增益补给', fail: '队伍全灭' };
  }
  function renderStageTaskBrief(st) {
    var b = buildStageTaskBrief(st);
    if (!b) return '';
    return '<div class="pve-task-brief">' +
      '<div class="pve-task-line win"><span class="pve-task-tag">✅ 怎么赢</span>' + esc(b.how) + '</div>' +
      '<div class="pve-task-line mech"><span class="pve-task-tag">🔧 特殊机制</span>' + esc(b.mech) + '</div>' +
      '<div class="pve-task-line fail"><span class="pve-task-tag">⚠️ 失败条件</span>' + esc(b.fail) + '</div>' +
      '</div>';
  }

  /* ============================================================
     剧情脚本（Untertale 风格：立绘 + 打字机 + 黑边）
     who / icon / color / text ｜ narr=true 表示旁白
     ============================================================ */
  var NARR = { who: '', narr: true };
  var DIALOGUES = {
    /* ---------- 第一章 ---------- */
    s1_1_pre: [
      { who: '史蒂夫', icon: '🧙', color: '#8fd3ff', text: '……我们不是被丢下来的。是被放下来的。', mood: 'dread', scene: 'mine' },
      { ...NARR, epic: true, beat: true, text: '（星门在身后合拢，没有声音。它没有关上，像是一直没打算打开过。）' },
      { who: '艾利克斯', icon: '🏹', color: '#9ee6a0', text: '别急着给它安个恶意。先看看脚下——这矿道的铁轨，是朝里铺的。' },
      { ...NARR, epic: true, text: '（石壁上有一行被凿了无数遍的字，每一遍都比上一遍浅：「第七次，仍不点灯。」）' },
      { who: '史蒂夫', icon: '🧙', color: '#8fd3ff', text: '有人比我们先到。而且……不止一次。', mood: 'void' },
      { ...NARR, text: '（灰光够不到的地方，传来拖拽的脚步声。它们不像在靠近，更像是在等我们跟上。）', shake: true },
      { who: '史蒂夫', icon: '🧙', color: '#8fd3ff', text: '走吧。先弄清楚，这里究竟要我们赢什么。' }
    ],
    s1_1_post: [
      { who: '艾利克斯', icon: '🏹', color: '#9ee6a0', text: '它们的眼睛……全都是空的。这里不太对劲。' },
      { who: '史蒂夫', icon: '🧙', color: '#8fd3ff', text: '矿道还在往下走。既然都到这儿了，就看看底下到底藏着什么。' }
    ],
    s1_2_pre: [
      { ...NARR, text: '（矿道越来越窄，火把的光够不到尽头。前方传来细碎的“嘶——”声。）' },
      { who: '艾利克斯', icon: '🏹', color: '#9ee6a0', text: '等一下，那个声音……是苦力怕！' },
      { who: '史蒂夫', icon: '🧙', color: '#8fd3ff', text: '别让它贴近我！那玩意儿一炸，整条矿道都得塌。' }
    ],
    s1_2_post: [
      { ...NARR, text: '（爆炸震落了半面石壁。烟尘散开时，一条从没被记录过的岔路出现在你们眼前。）' },
      { who: '艾利克斯', icon: '🏹', color: '#9ee6a0', text: '……这条路，是它替我们炸出来的。' },
      { who: '史蒂夫', icon: '🧙', color: '#8fd3ff', text: '那就走。矿洞底下，好像有什么东西在发光。' }
    ],
    s1_3_pre: [
      { ...NARR, text: '（岔道里全是蛛网。黏糊糊的丝垂到肩膀上，一碰就断。）' },
      { who: '艾利克斯', icon: '🏹', color: '#9ee6a0', text: '蜘蛛巢。别站在网里，它们靠震动找人。' },
      { who: '史蒂夫', icon: '🧙', color: '#8fd3ff', text: '说得轻巧。脚下已经全是了。' }
    ],
    s1_3_post: [
      { ...NARR, text: '（最后一只蜘蛛缩回黑暗。蛛网深处，锈迹斑斑的铁轨一直延伸到看不见的地方。）' },
      { who: '艾利克斯', icon: '🏹', color: '#9ee6a0', text: '铁轨……这矿洞以前有人在运营。' },
      { who: '史蒂夫', icon: '🧙', color: '#8fd3ff', text: '顺着铁轨走，应该有枢纽。' }
    ],
    s1_4_pre: [
      { ...NARR, text: '（矿车枢纽。几十辆空矿车停在斜坡上，像一排没合上的牙齿。）' },
      { who: '???', icon: '🤖', color: '#c9d4ff', text: '——禁止。通行。' },
      { who: '艾利克斯', icon: '🏹', color: '#9ee6a0', text: '铁傀儡？它还在守着这里？矿工早就不在了啊！' },
      { who: '史蒂夫', icon: '🧙', color: '#8fd3ff', text: '它只记得命令。那就只能把它打停了。' }
    ],
    s1_4_post: [
      { ...NARR, text: '（守望者的关节一处一处熄灭。倒下前，它的手抬起来，指向矿道更深的地方。）' },
      { who: '艾利克斯', icon: '🏹', color: '#9ee6a0', text: '它……是在给我们指路？' },
      { who: '史蒂夫', icon: '🧙', color: '#8fd3ff', text: '不知道。但它守的东西，就在下面。' }
    ],
    s1_5_pre: [
      { ...NARR, text: '（铁轨尽头是一整片熔岩。热浪把空气扭成波纹，中央坐着一个人形的东西。）' },
      { who: '岩心·伊格尼斯', icon: '🌋', color: '#ff9c5a', text: '……又有人，来了。' },
      { who: '史蒂夫', icon: '🧙', color: '#8fd3ff', text: '你胸口那块碎片——那不是这个世界的石头。' },
      { who: '岩心·伊格尼斯', icon: '🌋', color: '#ff9c5a', text: '它烧了我。几百年。现在……轮到你们了。' },
      { who: '艾利克斯', icon: '🏹', color: '#9ee6a0', text: '它已经不清醒了。当心，它一动，整片熔岩都会动！' }
    ],
    s1_5_post: [
      { ...NARR, text: '（伊格尼斯跪进熔岩。胸口的碎片裂开，一点点冷下去。）' },
      { who: '岩心·伊格尼斯', icon: '🌋', color: '#ff9c5a', text: '……下面。回声。它在……叫我的名字。' },
      { who: '史蒂夫', icon: '🧙', color: '#8fd3ff', text: '“回声”？' },
      { ...NARR, text: '（碎片在你手里化作一枚温热的棱晶。脚下岩层裂开，一条向下的裂隙延伸进彻底的黑暗。）' },
      { who: '艾利克斯', icon: '🏹', color: '#9ee6a0', text: '星门把我们送到这里，不是偶然。' },
      { who: '史蒂夫', icon: '🧙', color: '#8fd3ff', text: '那就去听听，那个回声在说什么。' }
    ],
    /* ---------- 第二章 ---------- */
    s2_1_pre: [
      { ...NARR, text: '（深板岩层。这里没有风，却一直有很轻的呼吸声。）' },
      { who: '艾利克斯', icon: '🏹', color: '#9ee6a0', text: '这层岩壁……在动。' },
      { who: '史蒂夫', icon: '🧙', color: '#8fd3ff', text: '不是岩壁。是贴着岩壁的东西。' }
    ],
    s2_1_post: [
      { ...NARR, text: '（岩壁上的纹路亮了亮，像被惊醒的血管。）' },
      { who: '艾利克斯', icon: '🏹', color: '#9ee6a0', text: '这些发光的脉络……它们连着更深处。' },
      { who: '史蒂夫', icon: '🧙', color: '#8fd3ff', text: '跟着走。' }
    ],
    s2_2_pre: [
      { ...NARR, text: '（回廊两侧覆满幽匿块。踩上去时，声音像被吸走了。）' },
      { who: '艾利克斯', icon: '🏹', color: '#9ee6a0', text: '小声点。这里的东西……靠声音找猎物。' },
      { who: '史蒂夫', icon: '🧙', color: '#8fd3ff', text: '那你刚才那声“小声点”算什么？' },
      { ...NARR, text: '（回廊深处，一片幽匿块同时转向了这边。）' }
    ],
    s2_2_post: [
      { ...NARR, text: '（最后一层脉络瘪下去，回廊安静得能听见心跳。）' },
      { who: '艾利克斯', icon: '🏹', color: '#9ee6a0', text: '前面有台阶。人工修的那种。' },
      { who: '史蒂夫', icon: '🧙', color: '#8fd3ff', text: '也就是说，这里曾经有人住。' }
    ],
    s2_3_pre: [
      { ...NARR, text: '（祭坛中央悬着一团膜状的东西，随着呼吸一胀一缩。）' },
      { who: '回响之喉', icon: '📢', color: '#c7a6ff', text: '史——蒂——夫——' },
      { who: '史蒂夫', icon: '🧙', color: '#8fd3ff', text: '它怎么知道我的名字？' },
      { who: '回响之喉', icon: '📢', color: '#c7a6ff', text: '你踩下的每一步，都在回声里。' },
      { who: '艾利克斯', icon: '🏹', color: '#9ee6a0', text: '别听它说话！它在借声音定位！' }
    ],
    s2_3_post: [
      { ...NARR, text: '（膜状物炸开，回声像潮水一样退去。祭坛后方的石门缓缓开启。）' },
      { who: '艾利克斯', icon: '🏹', color: '#9ee6a0', text: '门后……是一座城。' },
      { who: '史蒂夫', icon: '🧙', color: '#8fd3ff', text: '一座早该消失的城。' }
    ],
    s2_4_pre: [
      { ...NARR, text: '（遗失之城的街道空无一人。石像在门前列队，长矛仍指着来路。）' },
      { who: '艾利克斯', icon: '🏹', color: '#9ee6a0', text: '这些骑士……它们还站着，可是已经死了很久了。' },
      { who: '史蒂夫', icon: '🧙', color: '#8fd3ff', text: '死人不会让路。' }
    ],
    s2_4_post: [
      { ...NARR, text: '（石像一具具跪下。城市中央的深坑里，传来极沉的一次搏动。）' },
      { who: '艾利克斯', icon: '🏹', color: '#9ee6a0', text: '史蒂夫……那个东西，醒了。' },
      { who: '史蒂夫', icon: '🧙', color: '#8fd3ff', text: '碎片在我手里发烫。它认得这个。' }
    ],
    s2_5_pre: [
      { ...NARR, text: '（深坑底部。一双没有眼睛的脸转了过来——它不需要眼睛。）' },
      { who: '监守者', icon: '👁️', color: '#7fe3d4', text: '……听到了。' },
      { who: '史蒂夫', icon: '🧙', color: '#8fd3ff', text: '我们不是来抢这座城的。' },
      { who: '监守者', icon: '👁️', color: '#7fe3d4', text: '碎片。在你手里。' },
      { who: '艾利克斯', icon: '🏹', color: '#9ee6a0', text: '它只认碎片……说不通的，准备打！' }
    ],
    s2_5_post: [
      { ...NARR, text: '（监守者跪了下去，胸口的核心一点点暗下来。它抬起手，指向城市最深处。）' },
      { who: '监守者', icon: '👁️', color: '#7fe3d4', text: '……不是。我，放的。' },
      { who: '史蒂夫', icon: '🧙', color: '#8fd3ff', text: '碎片不是它放的？那是谁？' },
      { ...NARR, text: '（核心熄灭。城市深处，第二块碎片开始发亮——那光，和星门的颜色一模一样。）' },
      { who: '艾利克斯', icon: '🏹', color: '#9ee6a0', text: '有人……比我们先到过这里。' },
      { who: '史蒂夫', icon: '🧙', color: '#8fd3ff', text: '第三章，走着瞧。' }
    ],
    /* ---------- 第三章 · 下界之门 ---------- */
    s3_1_pre: [
      { ...NARR, text: '（第二块碎片拼在第一块旁边，亮起一道竖直的裂缝。裂缝里吹出来的风，是烫的。）' },
      { who: '艾利克斯', icon: '🏹', color: '#9ee6a0', text: '门后面……天是烧着的？' },
      { who: '史蒂夫', icon: '🧙', color: '#8fd3ff', text: '这不是天。是整片都在烧。' },
      { ...NARR, text: '（门那头，几只握着锈剑的影子慢慢围了上来——它们闻到了活人的味道。）' },
      { who: '艾利克斯', icon: '🏹', color: '#9ee6a0', text: '僵尸猪灵！别开第一枪，它们记仇！' },
      { who: '史蒂夫', icon: '🧙', color: '#8fd3ff', text: '太晚了。它们已经在数我们人头了。' }
    ],
    s3_1_post: [
      { ...NARR, text: '（锈剑落了一地。裂缝另一侧，岩浆的海面在极远处翻涌。）' },
      { who: '艾利克斯', icon: '🏹', color: '#9ee6a0', text: '那片海……是岩浆。整片。' },
      { who: '史蒂夫', icon: '🧙', color: '#8fd3ff', text: '碎片在往那边烫。走。' }
    ],
    s3_2_pre: [
      { ...NARR, text: '（熔岩海。热浪把呼吸烤成碎片，方块从海里一跳一跳地追过来。）' },
      { who: '艾利克斯', icon: '🏹', color: '#9ee6a0', text: '岩浆怪会跳！落点会溅岩浆，别站在它落点旁边！' },
      { who: '史蒂夫', icon: '🧙', color: '#8fd3ff', text: '在这岛上，连方块都想杀我们。' }
    ],
    s3_2_post: [
      { ...NARR, text: '（最后一只岩浆怪瘪成了壳。海面浮出一条黑曜石铺成的堤道，通向一座要塞。）' },
      { who: '艾利克斯', icon: '🏹', color: '#9ee6a0', text: '堤道……有人修的。又是“有人”。' },
      { who: '史蒂夫', icon: '🧙', color: '#8fd3ff', text: '先到的人留下堤道，也留下了要塞。进去看看。' }
    ],
    s3_3_pre: [
      { ...NARR, text: '（下界要塞。走廊两侧燃着不灭的火，栏杆后面站着比人高的黑骨。）' },
      { who: '史蒂夫', icon: '🧙', color: '#8fd3ff', text: '凋灵骷髅。被那把石剑蹭一下，伤口会一直烂。' },
      { who: '艾利克斯', icon: '🏹', color: '#9ee6a0', text: '所以别被蹭。还有——火柱来了，散开！' }
    ],
    s3_3_post: [
      { ...NARR, text: '（要塞深处的窗洞外，一个白色的巨影从云层般的烟里飘过，哭声穿过整个下界。）' },
      { who: '艾利克斯', icon: '🏹', color: '#9ee6a0', text: '那个哭声……是恶魂。它在外面飞。' },
      { who: '史蒂夫', icon: '🧙', color: '#8fd3ff', text: '哭声停的时候，就是火球落下的时候。上去。' }
    ],
    s3_4_pre: [
      { ...NARR, text: '（熔岩海上空。恶魂王悬在烟柱之间，九条触须垂下来，像帷幕。）' },
      { who: '恶魂王', icon: '👻', color: '#d8d8e8', text: '呜——嗷——' },
      { who: '艾利克斯', icon: '🏹', color: '#9ee6a0', text: '整片下界都在跟着它哭……它一叫，海面都要翻！' },
      { who: '史蒂夫', icon: '🧙', color: '#8fd3ff', text: '它比我见过的一切都大。但火球总会落地——落地就能打。' }
    ],
    s3_4_post: [
      { ...NARR, text: '（恶魂王坠进熔岩海，哭声第一次停了。海面安静下来的那一刻，远处传来骨头拼合的咔哒声。）' },
      { who: '艾利克斯', icon: '🏹', color: '#9ee6a0', text: '听……那个声音，不是从海里来的。' },
      { who: '史蒂夫', icon: '🧙', color: '#8fd3ff', text: '是骨头。有人在下面搭骨头——很多骨头。' }
    ],
    s3_5_pre: [
      { ...NARR, text: '（凋灵祭坛。灵魂沙垒成的高台上，三颗头颅从黑暗里依次亮起。）' },
      { who: '凋灵', icon: '☠️', color: '#cfcfcf', text: '碎片。你带着两块。' },
      { who: '史蒂夫', icon: '🧙', color: '#8fd3ff', text: '你在收集它们？为了什么？' },
      { who: '凋灵', icon: '☠️', color: '#cfcfcf', text: '为了……完。一切都该，完。' },
      { who: '艾利克斯', icon: '🏹', color: '#9ee6a0', text: '它不是在收集，它是在拆！把最后一块抢在我们前头了——拦住它！' }
    ],
    s3_5_post: [
      { ...NARR, text: '（三颗头颅先后暗掉。骸骨散落时，第三块碎片从祭坛中央浮起——颜色比前两块深。）' },
      { who: '史蒂夫', icon: '🧙', color: '#8fd3ff', text: '第三块。它没来得及带走。' },
      { ...NARR, text: '（三块碎片在掌心拼合的瞬间，脚下的一切安静了——头顶裂开一个紫色的漩涡，像一只睁开的眼睛。）' },
      { who: '艾利克斯', icon: '🏹', color: '#9ee6a0', text: '漩涡……在等我们进去。' },
      { who: '史蒂夫', icon: '🧙', color: '#8fd3ff', text: '那就进去。终点就在上面。' }
    ],
    /* ---------- 第四章 · 末地穹顶 ---------- */
    s4_1_pre: [
      { ...NARR, text: '（末地。浮空的苍白岛屿，黑曜石柱撑着一片没有太阳的穹顶。）' },
      { who: '艾利克斯', icon: '🏹', color: '#9ee6a0', text: '这里是……世界的尽头？' },
      { who: '史蒂夫', icon: '🧙', color: '#8fd3ff', text: '别跟它们对视。末影人——别对视！' },
      { ...NARR, text: '（紫色的身影已经瞬移到了队伍侧翼。太迟了。）' }
    ],
    s4_1_post: [
      { ...NARR, text: '（末影人带着最后一丝紫光消散。岛屿深处的虚空里，一条回廊亮了起来。）' },
      { who: '艾利克斯', icon: '🏹', color: '#9ee6a0', text: '虚空上修的回廊……通向岛心。' },
      { who: '史蒂夫', icon: '🧙', color: '#8fd3ff', text: '碎片越来越烫。它就在这上面。' }
    ],
    s4_2_pre: [
      { ...NARR, text: '（虚空回廊。两侧是万丈虚空，紫颂植物从石缝里拧出来，细小的螨虫成群涌动。）' },
      { who: '艾利克斯', icon: '🏹', color: '#9ee6a0', text: '末影螨——末影人瞬移漏下来的碎屑！它们密得吓人！' },
      { who: '史蒂夫', icon: '🧙', color: '#8fd3ff', text: '小心贝壳。潜影贝的弹会拐弯。' }
    ],
    s4_2_post: [
      { ...NARR, text: '（回廊尽头是一片园林——紫颂植株高得像树，每一株后面都躲着紫瞳的影子。）' },
      { who: '艾利克斯', icon: '🏹', color: '#9ee6a0', text: '它们在园林里等我们。这是埋伏。' },
      { who: '史蒂夫', icon: '🧙', color: '#8fd3ff', text: '知道。踏进去。' }
    ],
    s4_3_pre: [
      { ...NARR, text: '（紫颂园林。植物无风自动，三只潜影贝同时张开了壳。）' },
      { who: '史蒂夫', icon: '🧙', color: '#8fd3ff', text: '弹幕会从三个方向拐过来——找掩体，逐个敲壳！' },
      { who: '艾利克斯', icon: '🏹', color: '#9ee6a0', text: '壳张开的时候它们最脆！打张壳的那只！' }
    ],
    s4_3_post: [
      { ...NARR, text: '（园林尽头，一座巨大的堡垒浮在虚空边缘。壳的摩擦声从顶端传下来，像磨刀。）' },
      { who: '艾利克斯', icon: '🏹', color: '#9ee6a0', text: '堡垒顶上那个……比潜影贝大一百倍。' },
      { who: '史蒂夫', icon: '🧙', color: '#8fd3ff', text: '那就让它见识一下，比它更大的麻烦。' }
    ],
    s4_4_pre: [
      { ...NARR, text: '（苍穹堡垒顶端。潜影泰坦的壳缓缓升起，比黑曜石柱还宽。）' },
      { who: '潜影泰坦', icon: '🐚', color: '#c9a6ff', text: '——咔。' },
      { who: '艾利克斯', icon: '🏹', color: '#9ee6a0', text: '壳开了！整片天都是弹幕——散开！' },
      { who: '史蒂夫', icon: '🧙', color: '#8fd3ff', text: '打它张壳的瞬间！那是它唯一的破绽！' }
    ],
    s4_4_post: [
      { ...NARR, text: '（泰坦的壳一片片剥落，坠入虚空。堡垒中央的传送门亮起——门后是龙巢。）' },
      { who: '艾利克斯', icon: '🏹', color: '#9ee6a0', text: '门后面……有翅膀的声音。' },
      { who: '史蒂夫', icon: '🧙', color: '#8fd3ff', text: '碎片只剩最后一段路了。走。' }
    ],
    s4_5_pre: [
      { ...NARR, text: '（终焉龙巢。黑曜石柱围成一圈，紫色的龙影绕柱而飞，每一次振翅都压得虚空发颤。）' },
      { who: '末影龙·终焉', icon: '🐉', color: '#b06cff', text: '把它，还回来。' },
      { who: '史蒂夫', icon: '🧙', color: '#8fd3ff', text: '碎片不是你的。也不是那个说“一切都该完”的家伙的。' },
      { who: '末影龙·终焉', icon: '🐉', color: '#b06cff', text: '星门，是我开的。你们，是碎屑。' },
      { who: '艾利克斯', icon: '🏹', color: '#9ee6a0', text: '原来把我们丢进矿洞的是它……那正好，今天讨回来！' }
    ],
    s4_5_post: [
      { ...NARR, epic: true, text: '（巨影坠下。紫色光点没有散去，而是在半空缓缓聚成一张脸——你自己的脸。）', mood: 'void', scene: 'void', shake: true },
      { who: '末影龙·终焉', icon: '🐉', color: '#b06cff', text: '别急着恨我。上一个走到这里的人，也姓史蒂夫。' },
      { who: '史蒂夫', icon: '🧙', color: '#8fd3ff', text: '……星门不是出口。是磨盘。' },
      { who: '末影龙·终焉', icon: '🐉', color: '#b06cff', text: '它把我们走过的路磨成碎片，再拿碎片去点下一次黎明。我输了，所以留下来守门。' },
      { ...NARR, epic: true, beat: true, text: '（三块碎片升起来，拼成完整的棱晶。只要握紧它，天就会亮——然后你会忘记自己曾经握过它。）' },
      { who: '艾利克斯', icon: '🏹', color: '#9ee6a0', text: '那就不亮了。让长夜留着它自己的名字吧。', mood: 'resolve' },
      { who: '史蒂夫', icon: '🧙', color: '#8fd3ff', text: '我们一路赢下来的不是天亮，是不必再向黑暗讨光的权利。' },
      { ...NARR, epic: true, beat: true, text: '（棱晶被放回龙巢。没有曙光，也没有凯歌。可你第一次看清了：星星一直都在，只是从前不敢抬头。）', flash: true }
    ],

    /* ---------- 第七章 · 遗页（v33.04） ---------- */
    s7_1_pre: [
      { who: '史蒂夫', icon: '🧙', color: '#8fd3ff', text: '这段记忆不是我的……可我记得，它记得我。', mood: 'dread', scene: 'archive' },
      { ...NARR, epic: true, text: '（脚下的矿道碎成纸屑。星门在头顶裂开一道向下的缝，把他们吐了进去。）', scene: 'archive' },
      { who: '艾利克斯', icon: '🏹', color: '#9ee6a0', text: '石壁上的字……"第七次，仍不点灯"。不是我们刻的。', scene: 'archive' },
      { ...NARR, epic: true, beat: true, text: '（每一轮的石壁都会被重置。能记得上一轮刻了什么的，只有刻字的人。）', scene: 'archive' },
      { who: '史蒂夫', icon: '🧙', color: '#8fd3ff', text: '所以刻字的，一直在这里。', mood: 'void', scene: 'archive', shake: true }
    ],
    s7_1_post: [
      { ...NARR, epic: true, text: '（纸灰落定。阶梯尽头是一扇没有门的阅览室，里面传出纸张翻动的声音。）', scene: 'archive' },
      { who: '艾利克斯', icon: '🏹', color: '#9ee6a0', text: '这些灰……是没烧完的记忆。它们堆在这里，堆成了地板。' }
    ],
    s7_2_pre: [
      { ...NARR, text: '（阅览室中央悬着无数书签，一张空白的脸在卡片间缓缓转身。）', scene: 'archive' },
      { who: '索引·缄默', icon: '📇', color: '#d8cfc0', text: '我知道每一句在哪里。我从来不知道它们说了什么。', mood: 'void', scene: 'archive' },
      { who: '史蒂夫', icon: '🧙', color: '#8fd3ff', text: '那你把它让开——我们要找记账的人。' }
    ],
    s7_2_post: [
      { ...NARR, epic: true, text: '（索引倒下时，散了一地的目录。每一条都记着一句话的页码，没有一句的内容。）', scene: 'archive' },
      { who: '索引·缄默', icon: '📇', color: '#d8cfc0', text: '我知道每一句在哪里。我从来不知道它们说了什么。', mood: 'sorrow' },
      { who: '艾利克斯', icon: '🏹', color: '#9ee6a0', text: '它是替人记账的。账本里没有它自己那笔。' },
      { ...NARR, epic: true, beat: true, text: '（这里的所有东西，都记得别人，忘了自己。）', scene: 'archive' }
    ],
    s7_3_pre: [
      { ...NARR, epic: true, text: '（书架在没有尽头的长廊里向两侧退去。每一本书脊上都亮着一个名字——一闪，就灭。）', scene: 'archive' },
      { who: '艾利克斯', icon: '🏹', color: '#9ee6a0', text: '每一本……都是一个被烧掉的人生。', mood: 'sorrow', scene: 'archive' },
      { who: '史蒂夫', icon: '🧙', color: '#8fd3ff', text: '别看太久。看久了，你会想把自己的名字也写上去。', mood: 'void' }
    ],
    s7_3_post: [
      { ...NARR, text: '（长廊尽头，地面开始变黑。墨的气味漫上来，像有人打翻了整片天空。）', scene: 'archive' },
      { who: '艾利克斯', icon: '🏹', color: '#9ee6a0', text: '前面是墨海。绕不过去。' }
    ],
    s7_4_pre: [
      { ...NARR, epic: true, text: '（墨没过膝盖。每走一步，就有一个字从脑子里被泡掉。）', scene: 'archive' },
      { who: '艾利克斯', icon: '🏹', color: '#9ee6a0', text: '别回头数我们走了几步——你数不清的，你会先忘了数。', scene: 'archive' },
      { who: '史蒂夫', icon: '🧙', color: '#8fd3ff', text: '那就记住一件事：我们要去把书合上。', mood: 'resolve' },
      { ...NARR, epic: true, beat: true, text: '（墨面浮起一行字，是他们刚才说过的话——已经开始模糊了。）', scene: 'archive' }
    ],
    s7_4_post: [
      { ...NARR, epic: true, text: '（墨后散成一片墨，沉回海里。水面浮起半句没念完的话，也沉了。）', scene: 'archive' },
      { who: '洇·墨后', icon: '🖤', color: '#7fa8a2', text: '我念一个字，就忘一个字。念到最后……只剩你。', mood: 'sorrow' },
      { who: '史蒂夫', icon: '🧙', color: '#8fd3ff', text: '那我替你记着。' }
    ],
    s7_5_pre: [
      { who: '执笔者·无名', icon: '🪶', color: '#c6532a', text: '你们赢了末影龙，赢了凋灵。然后呢？', mood: 'void', scene: 'archive' },
      { ...NARR, epic: true, text: '（它翻开书。一页上是史蒂夫，一页上是艾利克斯，字迹工工整整，像是早就写好了结局。）', scene: 'archive' },
      { who: '执笔者·无名', icon: '🪶', color: '#c6532a', text: '你们不点灯。可只要星门还转，就总有人要被点掉。', scene: 'archive' },
      { who: '执笔者·无名', icon: '🪶', color: '#c6532a', text: '我烧了这本书，星门就没账可算。轮回就停了。', beat: true },
      { who: '艾利克斯', icon: '🏹', color: '#9ee6a0', text: '代价呢？' },
      { who: '执笔者·无名', icon: '🪶', color: '#c6532a', text: '所有烧掉的记忆，一起烧干净。包括你们走到这里的这一路。', mood: 'dread', scene: 'archive', shake: true },
      { who: '史蒂夫', icon: '🧙', color: '#8fd3ff', text: '那我们连"等过天亮"都不剩了。', mood: 'resolve' },
      { ...NARR, epic: true, beat: true, text: '（史蒂夫握紧了拳。这一次，他要保护的不是光，是记得本身。）', scene: 'archive' }
    ],
    s7_5_post: [
      { ...NARR, epic: true, text: '（执笔者倒在摊开的书上。它没有流血——它流的，是墨。）', scene: 'archive' },
      { who: '执笔者·无名', icon: '🪶', color: '#c6532a', text: '……你们会记得我吗？', mood: 'sorrow', scene: 'archive' },
      { who: '史蒂夫', icon: '🧙', color: '#8fd3ff', text: '会。我会把你的名字刻在石壁上。', mood: 'resolve' },
      { ...NARR, epic: true, beat: true, text: '（石壁上多了一行新字：「执笔者，在此。」——这一次，不会被重置了。）', scene: 'archive' },
      { who: '执笔者·无名', icon: '🪶', color: '#c6532a', text: '那我……就不算白抄四十九轮了。', flash: true },
      { ...NARR, epic: true, text: '（星门还在转。但他们终于明白：真正的破晓，是有人替你记得，你曾存在。）', scene: 'archive', flash: true }
    ],
    /* ---------- 第八章 · 村民王国（第二幕）---------- */
    s8_1_pre: [
      { ...NARR, epic: true, title: '第二幕', sub: '村民王国 · 星门彼端' },
      { ...NARR, text: '（星门在身后收拢。风里有股焦味。远处一座石头村庄冒着烟，看不清是谁在烧。）', scene: 'village' },
      { who: '村民·阿麦', icon: '👨‍🌾', color: '#d9b56b', text: '外乡人——别、别站那儿！他们又来了……上回把粮仓搬空了。', mood: 'fear', scene: 'village' },
      { who: '史蒂夫', icon: '🧙', color: '#8fd3ff', text: '站到我后面。', mood: 'resolve' },
      { ...NARR, text: '（你迎上去。冲在最前的身影很瘦，铠甲是几片铁皮缀起来的，跑起来哗啦作响。）', scene: 'village' }
    ],
    s8_1_post: [
      { ...NARR, text: '（最后一个人倒下，手还攥着——你原以为是钱。掰开看，是半块长了霉的面包。）', scene: 'village' },
      { who: '村民·阿麦', icon: '👨‍🌾', color: '#d9b56b', text: '多谢恩人！这事得报给贵族大人，他们最见不得穷人挨饿。', mood: 'grateful' },
      { who: '史蒂夫', icon: '🧙', color: '#8fd3ff', text: '……他攥着这个做什么。', mood: 'doubt' },
      { ...NARR, text: '（阿麦看了一眼，把手往袖子里缩了缩：“谁知道呢。反正是抢的。”他没再说下去。）', scene: 'village' }
    ],
    s8_2_pre: [
      { ...NARR, text: '（水渠绕着村子。对岸那群人没在攻城，蹲在地上，捡村民倒掉的菜叶。有个小孩，踮着脚够一片。）', scene: 'village' },
      { who: '掠夺者', icon: '🏹', color: '#c98b6b', text: '还给我们……那地里本来长着我们的麦子。', mood: 'angry', scene: 'village' },
      { who: '贵族卫兵', icon: '🛡️', color: '#e8c86b', text: '无籍之人，也配谈“我们的”？放箭。', mood: 'cold', scene: 'village' },
      { who: '史蒂夫', icon: '🧙', color: '#8fd3ff', text: '……“无籍”。', mood: 'doubt', scene: 'village' }
    ],
    s8_2_post: [
      { ...NARR, text: '（渠边贴着张被雨泡皱的告示。你认得那行字，也认得下面那枚金印：「无户籍者，不得耕公田。违者逐。」）', scene: 'village' },
      { who: '史蒂夫', icon: '🧙', color: '#8fd3ff', text: '所以刚才那个小孩……不是从外面来的。', mood: 'shocked', scene: 'village' },
      { ...NARR, text: '（你把告示揭下来，折好，塞进包里。阿麦在身后喊你，你没回头。）', scene: 'village' }
    ],
    s8_3_pre: [
      { ...NARR, text: '（在一座塌了半边的浮岛上，你追上了领头的人。他把弩轻轻放下，掀开裤腿——木头接的假肢，磨得发亮。）', scene: 'village' },
      { who: '老铁', icon: '🪓', color: '#c98b6b', text: '打也打了。能坐会儿吗，腿有点跟不上。', mood: 'sorrow', scene: 'village' },
      { who: '老铁', icon: '🪓', color: '#c98b6b', text: '三年前闹灾，交不上“保护税”。第二天，我们的名字就从册子上没了。没了名字，田就不是我们的了。', mood: 'sorrow', scene: 'village' },
      { who: '老铁', icon: '🪓', color: '#c98b6b', text: '（摸了摸假肢）这条腿，是给贵族修城墙时落的。工钱没结，倒赔了一条腿。', mood: 'sorrow', scene: 'village' },
      { who: '史蒂夫', icon: '🧙', color: '#8fd3ff', text: '……对不起。我以为是他们抢了你们。', mood: 'sorrow', scene: 'village' }
    ],
    s8_3_post: [
      { ...NARR, text: '（他从怀里摸出半张烧焦的纸，是户籍册。一整村的名字，被红笔一个个划掉，只剩他自己的还留着半边。）', scene: 'village' },
      { who: '老铁', icon: '🪓', color: '#c98b6b', text: '留下我，是让我记得——记着自己是从哪天起，不算人的。', mood: 'cold', scene: 'village' },
      { who: '史蒂夫', icon: '🧙', color: '#8fd3ff', text: '带我去王座厅。', mood: 'resolve', scene: 'village' },
      { ...NARR, text: '（老铁站起来，拍了拍身上的灰。你这才注意到，他的铠甲内侧，缝着一行歪歪扭扭的小字——是个孩子的名字。）', scene: 'village' }
    ],
    s8_4_pre: [
      { ...NARR, text: '（王座厅的地砖很亮。老铁蹲下去摸了摸，脸色变了——这花纹，他家灶台也有一块。）', scene: 'village' },
      { who: '大管家·金钮扣', icon: '🎩', color: '#e8c86b', text: '外乡人，你被人哄了。那些人砸粮仓、烧村子，是暴民。', mood: 'cold', scene: 'village' },
      { who: '金钮扣', icon: '🎩', color: '#e8c86b', text: '（掸了掸袖口）贵族给了他们活路，他们不领情。人嘛，得懂感恩。', mood: 'cold', scene: 'village' },
      { who: '老铁', icon: '🪓', color: '#c98b6b', text: '活路？我攥着那半块霉面包，就是你们给的活路。', mood: 'angry', scene: 'village', shake: true },
      { who: '史蒂夫', icon: '🧙', color: '#8fd3ff', text: '（没看管家，只看着地砖）……这块砖，你从哪儿来的。', mood: 'doubt', scene: 'village' }
    ],
    s8_4_post: [
      { ...NARR, text: '（管家倒下，礼服第一次沾了灰，他自己的手却还护着怀里的账册。你翻开——一行行，都是名字，旁边标着价钱。有的后面画了叉。）', scene: 'village' },
      { who: '史蒂夫', icon: '🧙', color: '#8fd3ff', text: '（合上账册，没让老铁看见那几页）走吧。里头有人在等。', mood: 'resolve', scene: 'village' },
      { ...NARR, text: '（王座深处，传来一下、又一下缓慢的掌声。）', scene: 'village' }
    ],
    s8_5_pre: [
      { ...NARR, epic: true, text: '（王座上坐着一个人。金冠压得很低，你看不清他的脸。）', scene: 'village' },
      { who: '国王·金冠', icon: '👑', color: '#f0c04a', text: '来了。坐上那把椅子的人，总会以为自己是在主持公道。', mood: 'cold', scene: 'village' },
      { who: '金冠', icon: '👑', color: '#f0c04a', text: '上一个这么想的，被我做成了那把椅子的扶手。你闻闻，还有漆味。', mood: 'cold', scene: 'village' },
      { who: '老铁', icon: '🪓', color: '#c98b6b', text: '（抬头，死死盯着王冠）……那上面，有一颗宝石，是我娘的婚戒。', mood: 'angry', scene: 'village' },
      { who: '史蒂夫', icon: '🧙', color: '#8fd3ff', text: '够了。', mood: 'resolve', scene: 'village', shake: true }
    ],
    s8_5_post: [
      { ...NARR, text: '（王冠落地，裂开一道缝。里面没有光，也没有名字——只有细细的丝线，一头连着王座，一头钻进地砖的缝里，往地下去了。）', scene: 'village' },
      { who: '老铁', icon: '🪓', color: '#c98b6b', text: '……不对。国王呢？刚才还在说话的。', mood: 'shocked', scene: 'village' },
      { who: '史蒂夫', icon: '🧙', color: '#8fd3ff', text: '（捡起王冠，很轻，里面是空的）它不是人。是个……壳。', mood: 'doubt', scene: 'village' },
      { ...NARR, text: '（丝线轻轻绷了一下，像什么东西，在地的另一头，察觉到了这里。）', scene: 'village', shake: true },
      { ...NARR, epic: true, beat: true, title: '第二幕 · 未完', sub: '王冠碎了，牵线的人还没露面' }
    ],
    /* ---------- 第九章 · 地下实验室（v33.13）---------- */
    s9_1_pre: [
      { ...NARR, text: '（你把丝线绕在手上，一点点放。它穿过地砖、穿过暗沟，一直往下延伸，冷得像刚从水里捞出来。）', scene: 'lab' },
      { who: '史蒂夫', icon: '🧙', color: '#8fd3ff', text: '（拽了拽）绷得住。下面有东西。', mood: 'doubt', scene: 'lab' },
      { who: '老铁', icon: '🪓', color: '#c98b6b', text: '我跟你去。那根线上……系着我娘的戒指。', mood: 'resolve', scene: 'lab' },
      { ...NARR, text: '（王座厅的地砖被掀开，露出一道向下的铁梯。梯子上，每隔几级刻着一个编号。）', scene: 'lab' }
    ],
    s9_1_post: [
      { ...NARR, text: '（梯底是一间空厅。中央停着一把椅子，和上面那把一模一样——只是这一把，坐着个穿白袍的人，背对着你们。）', scene: 'lab' },
      { who: '史蒂夫', icon: '🧙', color: '#8fd3ff', text: '喂。', mood: 'doubt', scene: 'lab' },
      { ...NARR, text: '（白袍人转过来。脸上没有五官，只有一片光滑的树脂。他抬起手，指向走廊深处——那里传来培养液的咕嘟声。）', scene: 'lab', shake: true },
      { who: '老铁', icon: '🪓', color: '#c98b6b', text: '……“001”。他袖子上缝着号。', mood: 'cold', scene: 'lab' }
    ],
    s9_2_pre: [
      { ...NARR, text: '（走廊两侧全是玻璃罐。每个罐里浮着一个人，闭着眼，身上插满细管。罐子上贴着标签：002、003、004……）', scene: 'lab' },
      { who: '史蒂夫', icon: '🧙', color: '#8fd3ff', text: '（贴近一个罐子）还有气。他们都还活着。', mood: 'shocked', scene: 'lab' },
      { who: '？？？', icon: '🧫', color: '#9fd8c8', text: '别看了。看多了，你会开始数自己身上有几根管子。', mood: 'cold', scene: 'lab' },
      { ...NARR, text: '（走廊尽头，那个袖缝“001”的白袍人站了起来。他手里的记录板，最后一页写着你的名字。）', scene: 'lab', shake: true }
    ],
    s9_2_post: [
      { ...NARR, text: '（零号倒下，记录板滑落在地。你捡起来，一页页翻——每一页都是一个被抽走名字的人，旁边记着“词条去向”。）', scene: 'lab' },
      { who: '史蒂夫', icon: '🧙', color: '#8fd3ff', text: '（翻到某一页，停住）……“金冠，傀儡载体。词条：全数转移。”', mood: 'shocked', scene: 'lab' },
      { who: '老铁', icon: '🪓', color: '#c98b6b', text: '转移去哪了？', mood: 'doubt', scene: 'lab' },
      { ...NARR, text: '（记录板最后一页，只写了一个词：「容器」）。', scene: 'lab' },
      { ...NARR, text: '（走廊尽头那扇门，自己开了一条缝。）', scene: 'lab', shake: true }
    ],
    s9_3_pre: [
      { ...NARR, epic: true, text: '（最深处的房间中央，浮着一具说不清模样的东西。许多张脸在它身上此起彼伏地睁开眼，又闭上。）', scene: 'lab', flash: true },
      { who: '陆拾柒号', icon: '👁️', color: '#b48bd8', text: '（许多声音叠在一起）你们……是来还名字的吗？', mood: 'cold', scene: 'lab' },
      { who: '陆拾柒号', icon: '👁️', color: '#b48bd8', text: '他们给我缝了个号，陆拾柒。缝得太多次，我自己都快信了。', mood: 'sorrow', scene: 'lab' },
      { who: '老铁', icon: '🪓', color: '#c98b6b', text: '（攥紧那半张户籍册）你不是编号。你身上这些，都是别人被抢走的名字。', mood: 'angry', scene: 'lab', shake: true },
      { who: '史蒂夫', icon: '🧙', color: '#8fd3ff', text: '那就都拿回来。一个都不留。', mood: 'resolve', scene: 'lab' }
    ],
    s9_3_post: [
      { ...NARR, text: '（容器碎了。那些脸上同时松下来，像终于记起了什么。它们没有飞走，只是安静地合上了眼。）', scene: 'lab', flash: true },
      { ...NARR, text: '（老铁把半张户籍册摊开，放在容器残骸上。纸上的名字，一个一个，慢慢变得清晰。）', scene: 'lab' },
      { who: '老铁', icon: '🪓', color: '#c98b6b', text: '……铁柱。我娘叫秀兰。我都记得。', mood: 'sorrow', scene: 'lab' },
      { who: '史蒂夫', icon: '🧙', color: '#8fd3ff', text: '那些罐子里的人，得有人把他们弄醒。', mood: 'resolve', scene: 'lab' },
      { ...NARR, text: '（你转身。房间最里侧，还有一道更深的门——门牌上写着：“星门计划 · 主控室”。门缝里，透出一点熟悉的光。）', scene: 'lab', shake: true },
      { ...NARR, epic: true, beat: true, title: '第二幕 · 续 · 未完', sub: '还有一扇门，还有一道星门' }
    ],
    /* ---------- 第十二章 · 白银之城（第三幕 v33.44）---------- */
    s12_1_pre: [
      { ...NARR, epic: true, title: '第三幕 · 白银之城', sub: 'ACT III · 星门之后，还有一座城' },
      { ...NARR, text: '（GOS 群星工会，会长办公室。星门重启的报告摊在桌上，旁边压着一张实验室的残图。）', scene: 'silver' },
      { who: 'GOS会长香蕉猫', icon: '🐱', color: '#f6e27a', text: '星门重启了？神秘实验室？你们是想把整个公会拖进下一场战争吗？', mood: 'angry', scene: 'silver' },
      { who: 'GOS会长香蕉猫', icon: '🐱', color: '#f6e27a', text: '单刀小队，李蝶四号分身（蝶四）、刺客blood、A营。乔装进城，只调查，不许亮身份。明白了就走。', mood: 'cold', scene: 'silver' },
      { who: '史蒂夫', icon: '🧙', color: '#8fd3ff', text: '（点头）我们看过太多“只是调查”最后变成没人回来。', mood: 'resolve', scene: 'silver' },
      { ...NARR, text: '（白银之城的城门开着，街上却静得反常。每一个路过的目光，都在几人身上停了半秒。）', scene: 'silver', shake: true }
    ],
    s12_1_post: [
      { ...NARR, text: '（官兵倒下，街角的铜锣却自己响了一声。像有人把消息送去了很远的地方。）', scene: 'silver' },
      { who: '蝶四（李蝶四号分身）', icon: '🦋', color: '#ff9bb3', text: '打是打完了……可这城看我们的眼神，比刚才更冷。', mood: 'unease', scene: 'silver' },
      { who: 'A营', icon: '🪖', color: '#8fd3ff', text: '别看了，走。能被查到我们脸上，就说明乔装已经没用了。', mood: 'resolve', scene: 'silver' }
    ],
    s12_2_pre: [
      { ...NARR, text: '（铁门在身后落下。没有审讯，没有问话——他们把人丢进地牢，就像把不认识的货存进仓库。）', scene: 'dungeon', shake: true },
      { who: 'blood（刺客blood）', icon: '🩸', color: '#ff7f7f', text: '……好，省得我们找了。地牢守卫总知道点什么。', mood: 'cold', scene: 'dungeon' },
      { who: '地牢守卫', icon: '⛓️', color: '#aac4d8', text: '牢房够用。你们会一直待到城外的人把你们忘了。', mood: 'angry', scene: 'dungeon' }
    ],
    s12_2_post: [
      { ...NARR, text: '（守卫倒在铁链堆里。钥匙在他腰间，串着很多把，每一把都开过某个人的自由。）', scene: 'dungeon' },
      { who: '蝶四（李蝶四号分身）', icon: '🦋', color: '#ff9bb3', text: '……第3关的路，应该开了。无论是打赢街上那队，还是从这儿爬出来。', mood: 'resolve', scene: 'dungeon' }
    ],
    s12_3_pre: [
      { ...NARR, text: '（城头升起一枚赤色信号弹。几息之后，街尾传来整齐的脚步声——不是一队，是一整支。）', scene: 'silver', flash: true },
      { who: '守卫长·银卫', icon: '🛡️', color: '#d7e9ff', text: '巡街队失联。按城防令，外来者就地镇压。', mood: 'cold', scene: 'silver' },
      { who: 'A营', icon: '🪖', color: '#8fd3ff', text: '一座城对着三个外人发动军令……这城到底在怕什么？', mood: 'angry', scene: 'silver' },
      { who: 'blood（刺客blood）', icon: '🩸', color: '#ff7f7f', text: '先活着再说。', mood: 'resolve', scene: 'silver' }
    ],
    s12_3_post: [
      { ...NARR, text: '（援军最后一个倒下。可就在这时，巷口涌出更多甲影，长矛密得像雨。）', scene: 'silver', shake: true },
      { ...NARR, text: '（李蝶四号分身的手已经摸向武器。下一刻，一道黑影从屋檐落下，把三人整个拽进了巷子深处。）', scene: 'silver', flash: true },
      { ...NARR, epic: true, beat: true, title: '第三幕 · 第一章 · 未完', sub: '黑影说：别出声，跟我走' }
    ],
    s12_4_pre: [
      { ...NARR, text: '（巷子尽头本该是死路，黑影却掀开一块松动的地砖。三人跟着钻进去，刚喘一口气，头顶就炸开一阵箭雨。）', scene: 'alley', shake: true },
      { who: '芩', icon: '🌑', color: '#c7a8ff', text: '别动！他们追上来了——我叫芩，本地人。先听我说完，再决定要不要信我。', mood: 'urgent', scene: 'alley' },
      { who: '芩', icon: '🌑', color: '#c7a8ff', text: '白银二世觉得白银之城无所不有，下令闭关锁国，断了一切通商。', mood: 'sorrow', scene: 'alley' },
      { who: '芩', icon: '🌑', color: '#c7a8ff', text: '可几千里外的小岛“格灵”，掌握着不属于这个世界的科技。他们的船已经到了城下。', mood: 'angry', scene: 'alley' },
      { who: '芩', icon: '🌑', color: '#c7a8ff', text: '上头不管，只管欺压百姓。城里人人自危，却连往外逃的资格都没有。', mood: 'sorrow', scene: 'alley' },
      { who: '蝶四（李蝶四号分身）', icon: '🦋', color: '#ff9bb3', text: '所以我们不是被“误会”了。我们是被这座城拿来转移视线的。', mood: 'cold', scene: 'alley' },
      { who: '史蒂夫', icon: '🧙', color: '#8fd3ff', text: '那就帮这里的人。从王座开始。', mood: 'resolve', scene: 'alley' }
    ],
    s12_4_post: [
      { ...NARR, text: '（伏兵散去。芩指着王城的方向，那里的灯火彻夜不熄。）', scene: 'alley' },
      { who: '芩', icon: '🌑', color: '#c7a8ff', text: '王城御道上有巡逻守卫，视野两格。被看见，就来不及了。', mood: 'urgent', scene: 'alley' },
      { who: 'A营', icon: '🪖', color: '#8fd3ff', text: '那就别被看见。', mood: 'resolve', scene: 'alley' }
    ],
    s12_5_pre: [
      { ...NARR, epic: true, text: '（王城御道。守卫无声地来回移动，视线扫过每一块地砖。）', scene: 'throne', shake: true },
      { who: 'blood（刺客blood）', icon: '🩸', color: '#ff7f7f', text: '别进入他们两格以内。一旦被盯上，那些人就不是官兵了。', mood: 'cold', scene: 'throne' },
      { who: '白银二世', icon: '👑', color: '#ffd77a', text: '（坐在王座上，头也不抬）又来一个要见我的。登记了吗？', mood: 'cold', scene: 'throne' },
      { who: '史蒂夫', icon: '🧙', color: '#8fd3ff', text: '（握紧武器）不用登记。我们只来收账。', mood: 'resolve', scene: 'throne' }
    ],
    s12_5_post: [
      { ...NARR, text: '（白银二世倒下，王冠滚到脚边。城里第一次没有锣鼓，只有很轻、很长的呼吸。）', scene: 'throne', flash: true },
      { who: '芩', icon: '🌑', color: '#c7a8ff', text: '……结束了？不。格灵的船，明天就到。', mood: 'sorrow', scene: 'throne' },
      { who: '蝶四（李蝶四号分身）', icon: '🦋', color: '#ff9bb3', text: '那就让他们知道，这座城不再是一盘散沙。', mood: 'resolve', scene: 'throne' },
      { ...NARR, epic: true, beat: true, title: '第三幕 · 第一章 · 完', sub: '闭关的墙倒了，城外来的不一定是敌人' }
    ],

    /* ---------- v33.67 第三幕续 · 格灵岛舰队入侵 ---------- */
    s12_6_pre: [
      { ...NARR, epic: true, title: '第三幕 · 续章 · 格灵岛入侵', sub: '推翻暴君之后，海那边的霸主来了', scene: 'coast' },
      { who: '芩', icon: '🌑', color: '#c7a8ff', text: '旧国王倒了，可他闭关锁国躲了很多年的债——今天被格灵岛上门来收了。', mood: 'dread', scene: 'coast' },
      { who: '蝶四（李蝶四号分身）', icon: '🦋', color: '#ff9bb3', text: '海面上全是他们的侦察船。先别急着打——我们没有水战的本钱。', mood: 'dread', scene: 'coast' },
      { ...NARR, text: '（哨兵从瞭望塔上抛下一卷湿透的竹简，上面是从沉船里找到的古符——避水咒。）', scene: 'coast' },
      { who: '芩', icon: '🌑', color: '#c7a8ff', text: '这是前朝镇海的符术。写下它的人说：念动时，水便不再是阻隔。收好——接下来的五关，你能在水里出手了。', mood: 'resolve', scene: 'coast' },
      { ...NARR, epic: true, beat: true, flash: true, text: '【剧情道具·避水咒 已获得】　此后格灵岛战场，我方在水中亦可普攻。', title: '📜 避水咒', sub: '仅限格灵岛五关生效' }
    ],
    s12_6_post: [
      { ...NARR, text: '（最后一艘侦察快船在浅滩搁浅。瞭望塔上的警钟却越敲越急。）', scene: 'coast' },
      { who: '哨兵', icon: '🗼', color: '#ffd08a', text: '不是侦察！远处桅杆连成一片——是主力舰队！', mood: 'dread', scene: 'coast', shake: true },
      { who: '蝶四（李蝶四号分身）', icon: '🦋', color: '#ff9bb3', text: '关城门，起岸防炮。让他们知道白银之城换了主人，也换了打法。', mood: 'resolve', scene: 'coast' },
      { ...NARR, epic: true, beat: true, title: '战备 · 全线拉响', sub: '海岸阻击战，正式开始' }
    ],
    s12_7_pre: [
      { ...NARR, text: '（岸防炮台一门门点亮引信。海平线上，格灵先锋的炮击舰开始架炮。）', scene: 'coast' },
      { who: '芩', icon: '🌑', color: '#c7a8ff', text: '那些扛着炸药包往炮台跑的是工程兵——先杀他们，炮台不能塌。', mood: 'dread', scene: 'coast' },
      { who: '蝶四（李蝶四号分身）', icon: '🦋', color: '#ff9bb3', text: '主炮我来做蓄力。你盯住海面，别让他们的炮舰靠太近。', mood: 'resolve', scene: 'coast' }
    ],
    s12_7_post: [
      { ...NARR, text: '（先锋舰队旗舰冒出黑烟，掉头退出射程。岸边只剩被炮火犁过的沙滩。）', scene: 'coast' },
      { who: '哨兵', icon: '🗼', color: '#ffd08a', text: '他们撤了？', mood: 'sorrow', scene: 'coast' },
      { who: '芩', icon: '🌑', color: '#c7a8ff', text: '不是撤。是换更重的船来。海面要封死了。', mood: 'dread', scene: 'coast' },
      { ...NARR, epic: true, beat: true, title: '警报 · 深海封锁', sub: '制海权，只能靠自己去夺' }
    ],
    s12_8_pre: [
      { ...NARR, epic: true, title: '主动进攻 · 深海战区', sub: '没有陆地掩护，只有舰队列阵', scene: 'deep' },
      { who: '蝶四（李蝶四号分身）', icon: '🦋', color: '#ff9bb3', text: '他们的重甲舰抱成团，交叉火力盖住整片海。硬冲是送死。', mood: 'dread', scene: 'deep' },
      { who: '芩', icon: '🌑', color: '#c7a8ff', text: '先啃侧翼，把阵型撕开。重甲舰贴近了就引爆——那是它们唯一的弱点。', mood: 'resolve', scene: 'deep' },
      { ...NARR, text: '（避水咒在掌心发烫。脚下的海水，第一次不再像一道墙。）', scene: 'deep' }
    ],
    s12_8_post: [
      { ...NARR, text: '（最后一艘装甲舰沉入海中。海面上浮起一片油污，倒映着难得的晴空。）', scene: 'deep' },
      { who: '蝶四（李蝶四号分身）', icon: '🦋', color: '#ff9bb3', text: '制海权拿回来了。但他们放弃了海战——所有人都在往岸上冲。', mood: 'dread', scene: 'deep' },
      { ...NARR, epic: true, beat: true, shake: true, title: '围城 · 兵临城下', sub: '海战结束，巷战开始' }
    ],
    s12_9_pre: [
      { ...NARR, text: '（格灵的登陆部队从四面涌向城门。投石机的巨石越过城墙，砸进街巷。）', scene: 'gate' },
      { who: '芩', icon: '🌑', color: '#c7a8ff', text: '正门、侧墙、箭塔——三处同时被打。城门一旦破，城里就全完了。', mood: 'dread', scene: 'gate' },
      { who: '蝶四（李蝶四号分身）', icon: '🦋', color: '#ff9bb3', text: '守住第三回合，白银城的卫队就会来援。在那之前，城门交给我。', mood: 'resolve', scene: 'gate' }
    ],
    s12_9_post: [
      { ...NARR, text: '（城外的攻城器械一座接一座倒下。最后一名攻城兵扔下锤子，跪在了城门前。）', scene: 'gate' },
      { who: '哨兵', icon: '🗼', color: '#ffd08a', text: '地面部队……全灭了！', mood: 'resolve', scene: 'gate' },
      { ...NARR, epic: true, beat: true, flash: true, text: '（海平面上，一面巨大的黑色旗舰缓缓升起，遮住了半边天。）', scene: 'gate' },
      { who: '芩', icon: '🌑', color: '#c7a8ff', text: '他们的底牌，来了。', mood: 'dread', scene: 'gate' }
    ],
    s12_10_pre: [
      { ...NARR, epic: true, beat: true, title: 'FINAL · 终焉决战', sub: '击沉主舰，斩断入侵的根源', scene: 'flagship' },
      { who: '蝶四（李蝶四号分身）', icon: '🦋', color: '#ff9bb3', text: '那艘旗舰有四座核心炮台。护盾不破，打舰体都是白费。', mood: 'resolve', scene: 'flagship' },
      { who: '芩', icon: '🌑', color: '#c7a8ff', text: '先把炮台一座座拆掉。护盾碎了，统领一定会出现——到时候，我挡在前面。', mood: 'resolve', scene: 'flagship' },
      { ...NARR, text: '（你握紧避水咒。海水翻涌，旗舰的阴影压下来。这是最后一战。）', scene: 'flagship' }
    ],
    s12_10_post: [
      { ...NARR, epic: true, beat: true, flash: true, text: '（旗舰在烈焰中倾覆，缓缓沉入海中。统领倒在被浪打湿的沙滩上，再没能站起来。）', scene: 'flagship' },
      { who: '蝶四（李蝶四号分身）', icon: '🦋', color: '#ff9bb3', text: '结束了……格灵岛，再没有能力打过来了。', mood: 'resolve', scene: 'flagship' },
      { who: '芩', icon: '🌑', color: '#c7a8ff', text: '城修好，海也重新划界。这一次，是我们自己守下来的。', mood: 'resolve', scene: 'flagship' },
      { ...NARR, epic: true, beat: true, title: '第三幕 · 续章 · 完', sub: '格灵岛远征舰队全军覆没 · 白银之城开启全新城邦时代' }
    ],

    /* ---------- 第十三章 · 格灵岛反攻突袭（v33.70） ---------- */
    s13_1_pre: [
      { ...NARR, epic: true, beat: true, title: '第十三章 · 格灵岛反攻', sub: '抢滩登陆 · 从南岸潮间带开始', scene: 'tide' },
      { who: '蝶四（李蝶四号分身）', icon: '🦋', color: '#ff9bb3', text: '舰队沉了，但岛还在。我们得上去——从这片会涨落的潮滩开始。', mood: 'resolve', scene: 'tide' },
      { who: '芩', icon: '🌑', color: '#c7a8ff', text: '浸水格会拖慢移动，礁石能挡箭。盯住退潮线——它会随着回合数推移。', mood: 'info', scene: 'tide' },
      { ...NARR, text: '（浪花退去，露出湿亮的沙面。百夫长站在水线尽头，等着你们。）', scene: 'tide' }
    ],
    s13_1_post: [
      { ...NARR, text: '（百夫长冲进礁石死角，冲锋彻底落空。滩头旗帜被拔起，插上了GOS的标记。）', scene: 'tide' },
      { who: '蝶四（李蝶四号分身）', icon: '🦋', color: '#ff9bb3', text: '站稳了。往岛内走——雾林里应该还有哨站。', mood: 'resolve', scene: 'tide' }
    ],
    s13_2_pre: [
      { who: '芩', icon: '🌑', color: '#c7a8ff', text: '林子里有伏兵，藏在灌木格里看不见。先侦察，照亮周围一圈再动手。', mood: 'info', scene: 'jungle' },
      { ...NARR, text: '（浓雾贴着地面爬行。每走一步，视野只够看清身边三格。）', scene: 'jungle' }
    ],
    s13_2_post: [
      { ...NARR, text: '（雾影猎手被逼出灌木，倒在Small径尽头。一张布防图从他身上滑落。）', scene: 'jungle' },
      { who: '蝶四（李蝶四号分身）', icon: '🦋', color: '#ff9bb3', text: '布防图……海岸炮垒正对着我们的援军船队。得先拆了它。', mood: 'dread', scene: 'jungle' }
    ],
    s13_3_pre: [
      { who: '芩', icon: '🌑', color: '#c7a8ff', text: '三座炮台就在阵地前沿，靠近到两格内就能夺过来。占下后它会替我们轰击提督——但炮台有耐久，别让工兵拆了。', mood: 'info', scene: 'fort' },
      { ...NARR, text: '（弹药库的火药房工兵在四处游走。他们点到库房，整片阵地都会炸。）', scene: 'fort' }
    ],
    s13_3_post: [
      { ...NARR, epic: true, text: '（最后一轮齐射没能落下——炮台已经被调转炮口。提督的阵地陷在一片火光里。）', scene: 'fort' },
      { who: '蝶四（李蝶四号分身）', icon: '🦋', color: '#ff9bb3', text: '门户开了。但前面那片黑水……是被人污染过的毒沼泽。', mood: 'dread', scene: 'fort' }
    ],
    s13_4_pre: [
      { who: '芩', icon: '🌑', color: '#c7a8ff', text: '毒沼每回合叠一层瘴气，站得越久掉血越狠。高地能净化——用净化指令保住小队。', mood: 'info', scene: 'swamp' },
      { ...NARR, text: '（黑水里浮着腐尸，远处母巫的声音混在雾里，听不出方向。）', scene: 'swamp' }
    ],
    s13_4_post: [
      { ...NARR, text: '（母巫沉入沼底，瘴气开始消散。小队在高地上清点人数，还都站着。）', scene: 'swamp' },
      { who: '蝶四（李蝶四号分身）', icon: '🦋', color: '#ff9bb3', text: '穿过这片，山地要塞就在眼前了。', mood: 'resolve', scene: 'swamp' }
    ],
    s13_5_pre: [
      { who: '芩', icon: '🌑', color: '#c7a8ff', text: '三层高差：站得高打得准。坡道是唯一的上下通路——用冲锋沿坡突进。', mood: 'info', scene: 'mountain' },
      { ...NARR, text: '（顶层平台上，巨汉抱起一块比人还大的岩石。）', scene: 'mountain' }
    ],
    s13_5_post: [
      { ...NARR, epic: true, text: '（巨汉被落石砸出的碎石卡断了增援路线，孤立在顶层，最终倒下。）', scene: 'mountain' },
      { who: '蝶四（李蝶四号分身）', icon: '🦋', color: '#ff9bb3', text: '要塞陷落。主城暴露了——岛主把最后的主力都集结在那里。', mood: 'dread', scene: 'mountain' }
    ],
    s13_6_pre: [
      { who: '芩', icon: '🌑', color: '#c7a8ff', text: '广场、官邸、仓库三个要点分兵去占。侯爵每三回合点一条火巷把地图切开——别被分割包围。', mood: 'info', scene: 'city' },
      { ...NARR, text: '（十字街口，纵火队已经提着火把待命。）', scene: 'city' }
    ],
    s13_6_post: [
      { ...NARR, text: '（广场与官邸的火被从水道取来的水浇灭。侯爵倒在自家官邸门前。）', scene: 'city' },
      { who: '蝶四（李蝶四号分身）', icon: '🦋', color: '#ff9bb3', text: '残敌退去高地神殿。岛主的直属卫队，在那里列阵等着我们。', mood: 'resolve', scene: 'city' }
    ],
    s13_7_pre: [
      { who: '芩', icon: '🌑', color: '#c7a8ff', text: '符文石板要按顺序踩。踩错就触发机关。用解谜指令读出提示；明暗会每两回合翻转。', mood: 'info', scene: 'temple' },
      { ...NARR, text: '（回廊的光在移动。影子里的守卫，数量似乎比刚才多了一倍。）', scene: 'temple' }
    ],
    s13_7_post: [
      { ...NARR, epic: true, text: '（最后一块符文亮起，通路开启。双相神官在光中碎裂，王座大门缓缓升起。）', scene: 'temple' },
      { who: '蝶四（李蝶四号分身）', icon: '🦋', color: '#ff9bb3', text: '门后就是岛核……和岛主本人。', mood: 'dread', scene: 'temple' }
    ],
    s13_8_pre: [
      { ...NARR, epic: true, beat: true, title: 'FINAL · 岛主王座', sub: '瘫痪脉格，击破双形态', scene: 'throne' },
      { who: '格灵之主', icon: '👑', color: '#ffd08a', text: '“你们打到这里，该明白了——格灵岛的科技，从来不是用来打仗的。”', mood: 'dread', scene: 'throne' },
      { who: '芩', icon: '🌑', color: '#c7a8ff', text: '先瘫痪脉格逼他虚弱，那是唯一的输出窗口。血量过半他会觉醒——地形会一直重组。', mood: 'resolve', scene: 'throne' },
      { ...NARR, text: '（相邻队友可以合击。背水一战——血越低，打得越狠。）', scene: 'throne' }
    ],
    s13_8_post: [
      { ...NARR, epic: true, beat: true, flash: true, text: '（岛核崩鸣，王座在光芒里垮塌。格灵之主伸出的手，最终没能触到那道光。）', scene: 'throne' },
      { who: '格灵之主', icon: '👑', color: '#ffd08a', text: '“……星门。你们要找的答案，一直在星门背后。”', mood: 'dread', scene: 'throne' },
      { who: '蝶四（李蝶四号分身）', icon: '🦋', color: '#ff9bb3', text: '格灵岛的统治瓦解了。被征服的诸岛自由了。', mood: 'resolve', scene: 'throne' },
      { ...NARR, epic: true, beat: true, title: '格灵岛科技发达的秘密', sub: '他们从不造武器——他们造的是能把人送回起点的门。' },
      { ...NARR, text: '（小队踏上归途。GOS工会的灯，还亮着。）' }
    ]
  };

  /* ============================================================
     v32.78 黑暗史诗 · 破晓编年史
       立意：星门以记忆为燃料换取刹那黎明；四位守门人都是上一轮的挑战者。
       「真正的破晓，不是天亮了，是你终于不必再等天亮。」
       支持演绎指令：title/sub 题词卡、epic 全屏旁白、mood 情绪、
       scene 场景、beat 慢速、shake 震屏、flash 闪光
     ============================================================ */
  var CHRONICLE_ORDER = [
    { key: 'epic_prologue', name: '序章 · 长夜的账', icon: '🌑' },
    { key: 'epic_ch1', name: '其一 · 火与代价', icon: '🌋' },
    { key: 'epic_ch2', name: '其二 · 沉默的守门人', icon: '👁️' },
    { key: 'epic_ch3', name: '其三 · 以毁灭为解', icon: '☠️' },
    { key: 'epic_ch4', name: '终章 · 不必天亮', icon: '🐉' },
    { key: 'epic_ch7', name: '遗页 · 被记住的判词', icon: '🪶' },
    { key: 'epic_ch8', name: '第二幕 · 王冠与名字', icon: '🏰' },
    { key: 'epic_ch9', name: '续 · 地下的编号', icon: '🧪' }
  ];
  var EPIC_CHRONICLE = {
    epic_prologue: [
      { title: '破 晓 之 战', sub: 'THE PRICE OF DAWN · 序章', mood: 'void', scene: 'void' },
      { ...NARR, epic: true, text: '在世界还没有名字的时候，长夜就已经在那里了。' },
      { ...NARR, epic: true, beat: true, text: '它没有恶意。它只是不记得，光是什么样子。' },
      { who: '碑文', icon: '🪦', color: '#b9a7d6', text: '于是有人造了星门——用一个人的记忆，换一个刹那的黎明。' },
      { ...NARR, epic: true, text: '第一个走进去的人，以为自己是去点灯的。' },
      { ...NARR, epic: true, beat: true, text: '第七个走进去的人，在石壁上刻下：仍不点灯。', shake: true },
      { who: '史蒂夫', icon: '🧙', color: '#8fd3ff', text: '……这段碑文，我好像读过。', mood: 'dread' },
      { who: '艾利克斯', icon: '🏹', color: '#9ee6a0', text: '别念了。石头上的字，会回念你。' },
      { ...NARR, epic: true, text: '（你抬头。星门在头顶缓缓转动，像一个正在数数的人。）', flash: true }
    ],
    epic_ch1: [
      { title: '其 一 · 火 与 代 价', sub: 'CHAPTER I · THE FIRST KEEPER', mood: 'dread', scene: 'mine' },
      { ...NARR, epic: true, text: '伊格尼斯不是怪物。他是第七个走到熔岩尽头的人。' },
      { who: '岩心·伊格尼斯', icon: '🌋', color: '#ff9c5a', text: '我烧了三百年，只为让后面的人不必摸黑。' },
      { ...NARR, epic: true, beat: true, text: '可火要烧，总得有柴。星门给他的柴，是他自己的名字。' },
      { who: '艾利克斯', icon: '🏹', color: '#9ee6a0', text: '所以他连自己叫什么都忘了……只记得「要照亮」。', mood: 'sorrow' },
      { who: '岩心·伊格尼斯', icon: '🌋', color: '#ff9c5a', text: '别学我。别把代价，说成理想。', beat: true },
      { ...NARR, epic: true, text: '（碎片落进你掌心。它温热，像刚被谁握过。）', shake: true }
    ],
    epic_ch2: [
      { title: '其 二 · 沉 默 的 守 门 人', sub: 'CHAPTER II · THE ONE WHO LISTENED', mood: 'sorrow', scene: 'deep' },
      { ...NARR, epic: true, text: '深岩之下没有风，却一直有很轻的呼吸声。那是监守者在替整座城听。' },
      { who: '监守者', icon: '👁️', color: '#9fb8c9', text: '我封住了声音，就没人会听见星门报出他们的名字。' },
      { ...NARR, epic: true, beat: true, text: '他以为沉默是庇护。可听不见名字的人，也再没法被谁叫回去。' },
      { who: '史蒂夫', icon: '🧙', color: '#8fd3ff', text: '最温柔的牢，是替别人决定「别听」。', mood: 'void' },
      { who: '艾利克斯', icon: '🏹', color: '#9ee6a0', text: '那我们就替他把这一声，喊出来。' },
      { ...NARR, epic: true, text: '（音波散尽。古城第一次安静得，像终于被允许睡去。）', flash: true }
    ],
    epic_ch3: [
      { title: '其 三 · 以 毁 灭 为 解', sub: 'CHAPTER III · THE WRONG ANSWER', mood: 'dread', scene: 'nether' },
      { ...NARR, epic: true, text: '凋灵是唯一一个看穿了磨盘的人。' },
      { who: '凋灵', icon: '☠️', color: '#d8c2a0', text: '烧掉星门，循环就断了。我算过，只需要毁掉一切。' },
      { ...NARR, epic: true, beat: true, text: '可毁灭也是燃料。它烧得越旺，下一轮黎明就来得越准时。' },
      { who: '史蒂夫', icon: '🧙', color: '#8fd3ff', text: '你不是解药。你是它最听话的那块柴。', shake: true },
      { who: '凋灵', icon: '☠️', color: '#d8c2a0', text: '……那我便把这句话，留给下一个算账的人。', beat: true },
      { ...NARR, epic: true, text: '（下界的天，几百年没黑过，也几百年没亮过。）', mood: 'void' }
    ],
    epic_ch4: [
      { title: '终 章 · 不 必 天 亮', sub: 'FINALE · NO DAWN REQUIRED', mood: 'resolve', scene: 'end' },
      { ...NARR, epic: true, text: '末影龙没有撒谎。它确实是上一个走到终点的人。' },
      { who: '末影龙·终焉', icon: '🐉', color: '#b06cff', text: '我赢了所有战斗，只输了一件事：我舍不得让长夜继续黑着。' },
      { ...NARR, epic: true, beat: true, text: '于是它握紧棱晶，天亮了一瞬，记忆碎了一世，又被送回矿洞的第一格。' },
      { who: '艾利克斯', icon: '🏹', color: '#9ee6a0', text: '这次我们不握。让它自己亮，或者自己不亮。' },
      { who: '史蒂夫', icon: '🧙', color: '#8fd3ff', text: '长夜不是敌人。要我们一遍遍证明自己配得上光的，才是。', mood: 'void' },
      { ...NARR, epic: true, beat: true, text: '（编年史到此为止。后面没有字了——不是没写完，是终于不必再有人替它写。）', flash: true }
    ],
    /* v33.04 第七章 · 遗页：被撕掉的最后一页 */
    epic_ch7: [
      { title: '遗 页', sub: 'THE UNWRITTEN PAGE · 第七章', mood: 'void', scene: 'archive' },
      { ...NARR, epic: true, text: '编年史到这里就没有字了。不是写完了——是有人把最后一页撕掉了。', scene: 'archive' },
      { ...NARR, epic: true, beat: true, text: '星门还在转。它烧掉了记忆，却从没人问过：灰，去了哪里。', scene: 'archive' },
      { who: '碑文', icon: '🪦', color: '#b9a7d6', text: '灰会落。落久了，就成了地板。' },
      { ...NARR, epic: true, text: '地板之上，有人把灰一页页拾起来，装订成书。', scene: 'archive' },
      { who: '执笔者·无名', icon: '🪶', color: '#c6532a', text: '我抄了四十九轮。我记得你们每一个人。', scene: 'archive' },
      { ...NARR, epic: true, beat: true, text: '「可是书里，没有执笔者这一栏。」', scene: 'archive', shake: true },
      { who: '执笔者·无名', icon: '🪶', color: '#c6532a', text: '记录者不入账。这是规矩。所以我不存在。', mood: 'void' },
      { ...NARR, epic: true, text: '不存在的人，烧掉不存在的书——这算不上谋杀。', scene: 'archive', flash: true },
      { ...NARR, epic: true, beat: true, text: '「被记住，是恩赐，也是判词。」', scene: 'archive', flash: true }
    ],
    /* v33.08 第八章 · 村民王国：名字比王冠更重 */
    epic_ch8: [
      { title: '村 民 王 国', sub: 'THE KINGDOM OF NAMES · 第二幕', mood: 'gold', scene: 'village' },
      { ...NARR, epic: true, text: '星门的另一头，没有黄金。有一座村庄，和一群被叫做掠夺者的人。', scene: 'village' },
      { who: '老铁', icon: '🪓', color: '#c98b6b', text: '我们不是抢。我们只是想把名字，从那本册子上要回来。', scene: 'village' },
      { ...NARR, epic: true, text: '他掀开裤腿。木头的假肢，是替贵族修城墙换来的“工钱”。', scene: 'village' },
      { ...NARR, epic: true, beat: true, text: '王冠很亮。亮得照不见，它底下压着多少个人。', scene: 'village', flash: true },
      { ...NARR, epic: true, text: '王冠碎了。里面却空空的——只剩几根，通向地下的丝线。', scene: 'village', shake: true }
    ],
    /* v33.13 第九章 · 地下实验室：每个人都有编号，没有人有名字 */
    epic_ch9: [
      { title: '地 下 实 验 室', sub: 'THE NUMBERED · 第二幕 · 续', mood: 'void', scene: 'lab' },
      { ...NARR, epic: true, text: '丝线的一头，连着一把空椅子。椅子上坐过的人，袖口缝着“001”。', scene: 'lab' },
      { ...NARR, epic: true, text: '再往下，是一排排玻璃罐。罐子里浮着人，标签上写着编号。', scene: 'lab' },
      { who: '零号', icon: '🧫', color: '#9fd8c8', text: '名字？名字是最不稳的东西。所以我们把它抽出来，换成号。', scene: 'lab' },
      { ...NARR, epic: true, beat: true, text: '金冠不是国王。它只是……一件穿着王袍的壳。', scene: 'lab', shake: true },
      { ...NARR, epic: true, text: '最深处的容器里，许多张脸同时睁眼。它们想起来了：自己曾经，都有名字。', scene: 'lab', flash: true },
      { ...NARR, epic: true, beat: true, text: '「主控室的门开着。星门计划，还没结束。」', scene: 'lab', flash: true }
    ]
  };
  // 并入 DIALOGUES，让 runDialogue / replayStory 统一消费
  CHRONICLE_ORDER.forEach(function (c) { DIALOGUES[c.key] = EPIC_CHRONICLE[c.key]; });

  /* ---------- 通关祝福池（肉鸽三选一） ---------- */
  var BUFF_POOL = [
    { id: 'atk15', name: '力量祝福', icon: '⚔️', desc: '全队攻击 +15%', apply: function (u) { u.atk = Math.round(u.atk * 1.15); } },
    { id: 'hp20', name: '坚韧祝福', icon: '❤️', desc: '全队最大生命 +20%', apply: function (u) { u.maxHp = Math.round(u.maxHp * 1.2); u.hp = Math.round(u.hp * 1.2); } },
    { id: 'skill20', name: '秘法祝福', icon: '✨', desc: '全队技能伤害 +20%', apply: function (u) { u.skillMul = (u.skillMul || 1) * 1.2; } },
    { id: 'armor2', name: '护盾祝福', icon: '🛡️', desc: '全队护甲 +2', apply: function (u) { u.armor = (u.armor || 0) + 2; } },
    { id: 'heal30', name: '治愈祝福', icon: '💚', desc: '立即为全队回复 30% 生命', apply: function (u) { u.hp = Math.min(u.maxHp, Math.round(u.hp + u.maxHp * 0.3)); } },
    { id: 'crit15', name: '锐锋祝福', icon: '🎯', desc: '全队暴击率 +15%', apply: function (u) { u.crit = (u.crit || 0.05) + 0.15; } }
  ];

  /* ============================================================
     存档
     ============================================================ */
  function defaultSave() {
    var s = {
      v: 2,
      emeralds: 0,          // 绿宝石：普通共鸣
      diamonds: 0,          // 钻石：本源共鸣
      exp: 100,             // v32.88 经验池（上线即送 100，击杀/通关继续累积，用于角色/武器/护甲升级）
      welcomeExp: true,     // v32.88 上线经验已发放（老存档一次性补发一次）
      freePulls: 0,         // v32.88 免费共鸣次数（兑换码赠送，普通共鸣优先消耗，不花绿宝石）
      allyAuto: true,       // v32.88 队友托管偏好（true=AI 自动控制队友，false=队友回合玩家自己操作）
      currentAct: 1,        // v33.13 幕选择：1=星门重启 2=村民王国（主界面选幕后记住）
      difficulty: 'normal', // v33.07 关卡难度（normal / hard / hell），困难随队伍等级强化怪物
      hellUnlocked: false,  // v33.07 旧全局解锁标记（保留兼容，v33.08 起按关判定）
      hellUnlockedStages: {}, // v33.08 按关卡地狱解锁：stageId -> true（通关该关困难后置位）
      mats: { iron1: 0, iron2: 0, gold: 0, diamond: 0, tpl1: 0, tpl2: 0 }, // v32.73 突破材料
      roster: {},           // charId -> { star, level, awaken, weapon(instId), gear(defId), accs:[defId|null,defId|null] }
      weapons: {},          // instId -> { defId }
      gearBag: [],
      gearLv: {},           // v32.87 护甲等级：defId -> { lv, awaken }
      // v34.04 饰品系统：accBag=饰品背包(defId数组)，每角色2个饰品栏由 roster[cid].accs 承载
      accBag: [],
      team: [null, null, null, null],
      // v33.83 位置天赋：4 个上场位各自独立天赋 { atk, hp, armor, crit }（各 0-5 级）
      talents: [emptySlotTalent(), emptySlotTalent(), emptySlotTalent(), emptySlotTalent()],
      cleared: {},          // stageId -> true（该关奖励已领取）
      failedStages: {},     // v33.44 stageId -> true（第三幕分支：12-1 失败后才开放地牢 12-2）
      hellCleared: {},      // v33.14 stageId -> true（该关地狱难度通关的超丰盛奖励已领取，防重复）
      bestiary: {},         // monsterId -> { met: 次数, first: 时间戳 }
      pity: { p10: 0, p67: 0, p91: 0 },
      weaponPity: { p10: 0, p67: 0, p91: 0 }, // v32.93 神兵池独立保底（与普通/本源共鸣分开计数）
      // v34.04 装备共鸣：独立护甲池 + 独立保底，与武器/神兵池分开
      gearPity: { p10: 0, p67: 0, p91: 0 },
      gearPulls: 0,
      totalPulls: 0,
      sourcePulls: 0,
      weaponPulls: 0,       // v32.93 神兵共鸣累计次数
      giftTen: 1,           // 上线赠送的十连共鸣次数（未领取）
      redeemed: [],         // v32.58 已兑换的兑换码（每个码只能兑一次）
      seenDialog: {},       // v32.59 已看过的剧情脚本（同一段剧情只播一次，可重看）
      seenCinematic: {},    // v33.10 已看过的第二幕过场 CG（按关卡记录，可随时重看）
      // v33.67 第三幕续·格灵岛入侵：避水咒（剧情永久解锁，仅这五关在水中可普攻）
      waterCharm: false,    // 通关 12-5 后由剧情授予；解锁后 12-6~12-10 自动生效
      // v33.53 危机合约：clears=通关次数，best=最高选中条目数，badgeSpecial/badgePlated=成就章
      contract: { clears: 0, best: 0, badgeSpecial: false, badgePlated: false, runs: 0 },
      _weaponSeq: 1
    };
    ['steve', 'alex'].forEach(function (id) {
      if (charDef(id)) s.roster[id] = { star: 4, level: 1, awaken: 0, weapon: null, gear: null, accs: [null, null] };
    });
    s.team[0] = s.roster['steve'] ? 'steve' : null;
    s.team[1] = s.roster['alex'] ? 'alex' : null;
    s.weapons['w_1'] = { defId: 'w3_iron', forge: 0, wlv: 1, wAwaken: 0 };
    // v32.87 修正：初始护甲直接装备给史蒂夫（不再同时在背包里留一份重复副本）
    if (s.roster['steve']) { s.roster['steve'].weapon = 'w_1'; s.roster['steve'].gear = 'g_leather'; }
    s._weaponSeq = 2;
    return s;
  }

  var S = null;

  function load() {
    try {
      var raw = localStorage.getItem(SAVE_KEY);
      if (!raw) { S = defaultSave(); save(); return S; }
      var d = JSON.parse(raw);
      if (!d || typeof d !== 'object' || !d.roster) { S = defaultSave(); save(); return S; }
      // v32.88 上线赠礼：老存档一次性补发 100 经验（必须在 base 补键之前判断，否则会被默认值抹掉）
      var legacyExpGrant = false;
      if (!d.welcomeExp) {
        var hadExp0 = (typeof d.exp === 'number' && !isNaN(d.exp)) ? d.exp : 0;
        d.exp = hadExp0 + 100;
        d.welcomeExp = true;
        legacyExpGrant = true;
      }
      var base = defaultSave();
      for (var k in base) if (!(k in d)) d[k] = base[k];
      // v32.73 老存档迁移：补等级/突破/武器等级/材料
      if (typeof d.exp !== 'number' || isNaN(d.exp)) d.exp = 0;
      // v32.88 免费共鸣次数 / 经验发放标记
      if (typeof d.freePulls !== 'number' || isNaN(d.freePulls) || d.freePulls < 0) d.freePulls = 0;
      if (d.welcomeExp !== true) d.welcomeExp = true;
      // v32.93 神兵池独立保底与累计次数（老存档迁移）
      if (!d.weaponPity || typeof d.weaponPity !== 'object') d.weaponPity = { p10: 0, p67: 0, p91: 0 };
      ['p10', 'p67', 'p91'].forEach(function (k) {
        if (typeof d.weaponPity[k] !== 'number' || isNaN(d.weaponPity[k]) || d.weaponPity[k] < 0) d.weaponPity[k] = 0;
      });
      if (typeof d.weaponPulls !== 'number' || isNaN(d.weaponPulls) || d.weaponPulls < 0) d.weaponPulls = 0;
      // v34.04 饰品系统老存档迁移：accBag / 每角色 accs[2] / 装备共鸣保底
      if (!Array.isArray(d.accBag)) d.accBag = [];
      if (!d.gearPity || typeof d.gearPity !== 'object') d.gearPity = { p10: 0, p67: 0, p91: 0 };
      ['p10', 'p67', 'p91'].forEach(function (k) {
        if (typeof d.gearPity[k] !== 'number' || isNaN(d.gearPity[k]) || d.gearPity[k] < 0) d.gearPity[k] = 0;
      });
      if (typeof d.gearPulls !== 'number' || isNaN(d.gearPulls) || d.gearPulls < 0) d.gearPulls = 0;
      if (d.roster && typeof d.roster === 'object') {
        Object.keys(d.roster).forEach(function (cid) {
          var rr = d.roster[cid];
          if (rr && typeof rr === 'object' && !Array.isArray(rr.accs)) rr.accs = [null, null];
        });
      }
      // v32.88 队友托管偏好（缺省开启）
      if (typeof d.allyAuto !== 'boolean') d.allyAuto = true;
      // v33.67 避水咒：老存档迁移缺省 false（通关 12-5 剧情后授予）
      if (typeof d.waterCharm !== 'boolean') d.waterCharm = false;
      // v33.07 老存档迁移：补难度字段（缺省普通）+ 地狱解锁标记
      if (d.difficulty !== 'hard' && d.difficulty !== 'hell' && d.difficulty !== 'normal') d.difficulty = 'normal';
      if (typeof d.hellUnlocked !== 'boolean') d.hellUnlocked = false;
      // v33.08 老存档迁移：v33.07 的全局解锁视作"当时所有已开放关卡均已解锁"，
      // 避免老玩家失去既有进度；新玩家仍严格按关解锁。
      if (!d.hellUnlockedStages || typeof d.hellUnlockedStages !== 'object') d.hellUnlockedStages = {};
      if (d.hellUnlocked === true) {
        (typeof STAGES !== 'undefined' && Array.isArray(STAGES) ? STAGES : []).forEach(function (sg) {
          if (sg && sg.id) d.hellUnlockedStages[sg.id] = true;
        });
      }
      if (!d.mats || typeof d.mats !== 'object') d.mats = { iron1: 0, iron2: 0, gold: 0, diamond: 0, tpl1: 0, tpl2: 0 };
      MAT_ORDER.forEach(function (m) { if (typeof d.mats[m] !== 'number') d.mats[m] = 0; });
      // v33.53 危机合约存档迁移（补齐子字段，避免老存档半缺）
      if (!d.contract || typeof d.contract !== 'object') d.contract = base.contract;
      ['clears', 'best', 'runs'].forEach(function (k) {
        if (typeof d.contract[k] !== 'number' || isNaN(d.contract[k])) d.contract[k] = 0;
      });
      if (typeof d.contract.badgeSpecial !== 'boolean') d.contract.badgeSpecial = false;
      if (typeof d.contract.badgePlated !== 'boolean') d.contract.badgePlated = false;
      if (d.roster && typeof d.roster === 'object') {
        Object.keys(d.roster).forEach(function (cid) {
          var r = d.roster[cid];
          if (!r || typeof r !== 'object') return;
          if (typeof r.level !== 'number' || r.level < 1) r.level = 1;
          if (r.level > LEVEL_CAP) r.level = LEVEL_CAP;
          if (typeof r.awaken !== 'number') r.awaken = 0;
        });
      }
      if (d.weapons && typeof d.weapons === 'object') {
        Object.keys(d.weapons).forEach(function (wid) {
          var w = d.weapons[wid];
          if (!w || typeof w !== 'object') return;
          if (typeof w.wlv !== 'number' || w.wlv < 1) w.wlv = 1;
          if (w.wlv > LEVEL_CAP) w.wlv = LEVEL_CAP;
          if (typeof w.wAwaken !== 'number') w.wAwaken = 0;
        });
      }
      if (!d.pity || typeof d.pity !== 'object') d.pity = { p10: 0, p67: 0, p91: 0 };
      if (!Array.isArray(d.team) || d.team.length !== 4) d.team = [null, null, null, null];
      // v33.83 位置天赋老存档迁移：补齐 4 个槽位与各分支等级（缺省全 0）
      d.talents = ensureTalents(d);
      if (!Array.isArray(d.gearBag)) d.gearBag = [];
      // v32.87 老存档迁移：补护甲等级表
      if (!d.gearLv || typeof d.gearLv !== 'object') d.gearLv = {};
      Object.keys(d.gearLv).forEach(function (gid) {
        var g = d.gearLv[gid];
        if (!g || typeof g !== 'object') { d.gearLv[gid] = { lv: 1, awaken: 0, potential: 0, refine: 0 }; return; }
        if (typeof g.lv !== 'number' || g.lv < 1) g.lv = 1;
        if (g.lv > LEVEL_CAP) g.lv = LEVEL_CAP;
        if (typeof g.awaken !== 'number') g.awaken = 0;
        // v33.52 护甲潜能老存档迁移
        if (typeof g.potential !== 'number' || g.potential < 0) g.potential = 0;
        if (g.potential > 5) g.potential = 5;
        // v33.54 护甲精锻老存档迁移
        if (typeof g.refine !== 'number' || g.refine < 0) g.refine = 0;
        if (g.refine > 5) g.refine = 5;
      });
      if (!d.bestiary || typeof d.bestiary !== 'object') d.bestiary = {};
      S = d;
      // v32.88 补发经验需立即落盘，否则每次重进都会重复发放
      if (legacyExpGrant) { try { save(); } catch (e3) {} }
      return S;
    } catch (e) {
      S = defaultSave();
      try { save(); } catch (e2) {}
      return S;
    }
  }

  function save() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) {}
  }

  function state() { return S || load(); }

  /* ============================================================
     查询辅助
     ============================================================ */
  function allCharDefs() {
    var out = [];
    var defs = window.CHARACTER_DEFINITIONS || {};
    for (var id in defs) {
      var d = defs[id];
      if (!d || d.rarity === 'boss') continue;
      out.push({
        id: id,
        name: d.name || id,
        icon: d.icon || '❓',
        cls: d.class || '',
        rarity: d.rarity || 'common',
        image: d.image || '',
        hp: d.hp || 40,
        attack: d.attack || 3,
        armor: d.armor || 0,
        attackRange: d.attackRange || 1,
        abilities: d.abilities || [],
        ultimate: d.ultimate || null,
        passive: d.passive || '',
        description: d.description || ''
      });
    }
    return out;
  }

  function charDef(id) {
    var list = allCharDefs();
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }

  // v32.63 角色贴图解析：抽卡卡片 / CG 卡牌 / 对话立绘 共用
  var _nameImgCache = null;
  function charImgOf(defId) {
    var d = charDef(defId);
    return d && d.image ? d.image : null;
  }
  function nameImgOf(who) {
    if (!who) return null;
    if (!_nameImgCache) {
      _nameImgCache = {};
      allCharDefs().forEach(function (d) { if (d.name && d.image) _nameImgCache[d.name] = d.image; });
    }
    return _nameImgCache[who] || null;
  }

  function charBaseStar(def) {
    return RARITY_STAR[def && def.rarity] || 4;
  }

  function weaponById(instId) {
    if (!instId) return null;
    var inst = state().weapons[instId];
    if (!inst) return null;
    var def = WEAPON_DEFS[inst.defId];
    if (!def) return null;
    return { instId: instId, def: def, forge: inst.forge || 0 };
  }

  // v33.84 武器贴图：有 image 的武器显示圆形贴图，无贴图回退 emoji
  function weaponIconHtml(def, extraCls) {
    if (def && def.image) {
      return '<img class="pve-wpn-img' + (extraCls ? ' ' + extraCls : '') + '" src="' + def.image + '" alt="">';
    }
    return def ? (def.icon || '🗡️') : '🗡️';
  }

  // v32.64 武器锻造：每级 攻+2 / 血+4，最高 5 级（重复抽到同款武器自动锻造）
  var FORGE_MAX = 5;
  var FORGE_ATK = 2;
  var FORGE_HP = 4;

  function findWeaponInstByDef(defId) {
    var ws = state().weapons;
    for (var k in ws) if (ws[k].defId === defId) return k;
    return null;
  }

  function gearDef(defId) { return defId ? (GEAR_DEFS[defId] || null) : null; }
  // v33.80 原版6★装备的护甲/固定生命在 PVE 内 +60%（仅护甲与固定血量，hpPct 不变；无极限用独立商店数值不受影响）
  function gearPveStatMul(defId) {
    var d = GEAR_DEFS[defId];
    return (d && d.star === 6) ? 1.6 : 1;
  }

  // v34.04 饰品：定义查询 / 已装备饰品定义列表 / 面板数值汇总
  function accDef(defId) { return defId ? (ACC_DEFS[defId] || null) : null; }
  function equippedAccDefs(charId) {
    var r = state().roster[charId];
    if (!r) return [];
    var slots = Array.isArray(r.accs) ? r.accs : [null, null];
    var out = [];
    slots.forEach(function (aid) { var d = accDef(aid); if (d) out.push(d); });
    return out;
  }
  // 汇总某角色两件饰品的基础属性（atk 固定值 / hp 固定值 / armor 固定值 / crit 概率）
  function accStats(charId) {
    var t = { atk: 0, hp: 0, armor: 0, crit: 0 };
    equippedAccDefs(charId).forEach(function (d) {
      var st = d.stats || {};
      if (st.atk) t.atk += st.atk;
      if (st.hp) t.hp += st.hp;
      if (st.armor) t.armor += st.armor;
      if (st.crit) t.crit += st.crit;
    });
    return t;
  }
  // 汇总饰品被动词条 id（供服务端消费）
  function accPassiveIds(charId) {
    return equippedAccDefs(charId).map(function (d) { return d.passive ? d.passive.id : null; }).filter(Boolean);
  }

  function newWeaponInst(defId) {
    var s = state();
    s._weaponSeq = (s._weaponSeq || 1);
    var instId = 'w_' + (s._weaponSeq++);
    s.weapons[instId] = { defId: defId, forge: 0 };
    return instId;
  }

  /* ============================================================
     数值（PVE 实际战斗数值）
     ============================================================ */
  // v32.61 职业联动：武器类型匹配角色职业 → 攻击 +12%
  function suitMatch(charId) {
    var s = state();
    var r = s.roster[charId];
    var w = r ? weaponById(r.weapon) : null;
    if (!w) return false;
    var def = charDef(charId);
    if (!def) return false;
    // v32.87 支持多职业联动（苍杀：战士 / 刺客）
    return weaponSuitClasses(w.def).indexOf(def.cls) >= 0;
  }

  function suitClassOf(type) { return SUIT_CLASS[type] || null; }

  function effAttack(charId) {
    var s = state();
    var r = s.roster[charId];
    if (!r) return 0;
    var def = charDef(charId);
    if (!def) return 0;
    var mul = STAR_DMG[r.star] || 1;
    var w = weaponById(r.weapon);
    var suit = suitMatch(charId) ? 1.12 : 1;
    // v32.64 武器锻造加成：每级攻+2
    var forgeAtk = w ? (w.forge || 0) * FORGE_ATK : 0;
    // v32.73 等级加成：角色等级 + 武器等级 都是攻击百分比
    var lvMul = 1 + levelBonus(r.level).atkPct + (w ? weaponLevelBonus(w.wlv).atkPct : 0);
    // v34.04 饰品：固定攻击加成计入基础攻击（与武器本体攻击同层）
    var accAtk = accStats(charId).atk;
    var raw = (def.attack * mul + (w ? w.def.atk : 0) + forgeAtk + accAtk) * suit * lvMul;
    return Math.max(1, Math.round(raw * ATK_MUL));
  }

  // v33.15 武器对技能的伤害加成倍率：
  // PVE 技能多为固定数值、不吃 player.attack，导致武器本体攻击 / 锻造 / 词条 atk / 职业联动对技能无效；
  // 而角色等级 + 武器等级百分比已由 pveAtkMul 统一作用于所有伤害，不能重复。
  // 这里只把「加法型武器攻击」折算成相对角色裸攻击的倍率，供服务端技能伤害块乘用。
  // 基准 = 角色基础攻击 × 星级倍率（不含任何武器）；分子额外计入武器 atk + 锻造 + 词条 atk + 职业联动 12%。
  function weaponSkillMul(charId) {
    var s = state();
    var r = s.roster[charId];
    if (!r) return 1;
    var def = charDef(charId);
    if (!def) return 1;
    var starMul = STAR_DMG[r.star] || 1;
    var baseAtk = (def.attack || 0) * starMul;
    if (baseAtk <= 0) return 1;
    var w = weaponById(r.weapon);
    if (!w) return 1; // 无武器：技能伤害保持原值
    var forgeAtk = (w.forge || 0) * FORGE_ATK;
    var stats = (w.def && w.def.stats) || {};
    var wpnAtk = ((w.def && w.def.atk) || 0) + forgeAtk + (stats.atk || 0);
    var suit = suitMatch(charId) ? 1.12 : 1;
    return Math.max(1, (baseAtk + wpnAtk * suit) / baseAtk);
  }

  // 战斗用倍率（由 buildStagePayload 传给服务端）
  function roleAtkMul(charId) {
    var r = state().roster[charId];
    if (!r) return 1;
    var w = weaponById(r.weapon);
    return 1 + levelBonus(r.level).atkPct + (w ? weaponLevelBonus(w.wlv).atkPct : 0);
  }
  function roleHpMul(charId) {
    var r = state().roster[charId];
    if (!r) return 1;
    var mul = 1 + levelBonus(r.level).hpPct;
    // v32.87 护甲等级的生命加成计入战斗（与武器等级攻击加成同理）
    if (r.gear && GEAR_DEFS[r.gear]) mul += gearLevelBonus(gearLvRecord(r.gear).lv).hpPct;
    // v33.52 护甲潜能：每层 +5% 生命
    if (r.gear && GEAR_DEFS[r.gear]) mul += gearPotentialBonus(r.gear).hpPct;
    // v33.54 护甲精锻：每层 +4% 生命
    if (r.gear && GEAR_DEFS[r.gear]) mul += gearRefineBonus(r.gear).hpPct;
    return mul;
  }
  function roleArmorAdd(charId) {
    var r = state().roster[charId];
    if (!r) return 0;
    var add = levelBonus(r.level).armor;
    // v32.87 护甲等级的护甲加成计入战斗
    if (r.gear && GEAR_DEFS[r.gear]) add += gearLevelBonus(gearLvRecord(r.gear).lv).armor;
    // v33.52 护甲潜能：每层 +3 护甲
    if (r.gear && GEAR_DEFS[r.gear]) add += gearPotentialBonus(r.gear).armor;
    // v33.54 护甲精锻：每层 +2 护甲
    if (r.gear && GEAR_DEFS[r.gear]) add += gearRefineBonus(r.gear).armor;
    return add;
  }

  function effMaxHp(charId) {
    var s = state();
    var r = s.roster[charId];
    if (!r) return 0;
    var def = charDef(charId);
    if (!def) return 0;
    var w = weaponById(r.weapon);
    var g = gearDef(r.gear);
    // v32.73 等级成长：每级 +血量百分比（替代原来的 6%/级）
    var lvBonus = 1 + levelBonus(r.level).hpPct;
    // v32.64 武器锻造加成：每级血+4（仅带血量词条的武器）
    var forgeHp = (w && w.def.hp) ? (w.forge || 0) * FORGE_HP : 0;
    // v32.93 护甲等级：每级 +2% 总生命（基础生命 + 护甲生命为基数）
    var gearLvHp = 0;
    if (g && r.gear) {
      var gb = gearLevelBonus(gearLvRecord(r.gear).lv);
      var gp = gearPotentialBonus(r.gear);
      var gr = gearRefineBonus(r.gear); // v33.54 精锻生命加成并入同一基数
      // v33.80 原版6★护甲固定血量 +60%（仅固定血量，hpPct 不变）
      var gearFlatHp = Math.round((g.hp || 0) * gearPveStatMul(r.gear));
      gearLvHp = Math.round((Math.round(def.hp * lvBonus * HP_MUL) + gearFlatHp) * (gb.hpPct + gp.hpPct + gr.hpPct));
    }
    // v34.04 饰品：固定生命加成
    var accHp = accStats(charId).hp;
    return Math.round(def.hp * lvBonus * HP_MUL) + (w ? (w.def.hp || 0) + forgeHp : 0) + (g ? Math.round((g.hp || 0) * gearPveStatMul(r.gear)) : 0) + gearLvHp + accHp;
  }

  function effArmor(charId) {
    var s = state();
    var r = s.roster[charId];
    if (!r) return 0;
    var def = charDef(charId);
    var g = gearDef(r.gear);
    // v32.73 等级成长：每 5 级台阶加护甲
    // v32.93 护甲等级：每 5 级 +3 护甲
    var gearLvArmor = (g && r.gear) ? gearLevelBonus(gearLvRecord(r.gear).lv).armor : 0;
    var gearPotArmor = (g && r.gear) ? gearPotentialBonus(r.gear).armor : 0;
    var gearRefineArmor = (g && r.gear) ? gearRefineBonus(r.gear).armor : 0; // v33.54 精锻护甲
    // v33.80 原版6★护甲护甲值 +60%
    var gearBaseArmor = g ? Math.round((g.armor || 0) * gearPveStatMul(r.gear)) : 0;
    // v34.04 饰品：固定护甲加成
    var accArmor = accStats(charId).armor;
    return (def ? (def.armor || 0) : 0) + gearBaseArmor + levelBonus(r.level).armor + gearLvArmor + gearPotArmor + gearRefineArmor + accArmor;
  }

  function power(charId) {
    return effAttack(charId) * 8 + Math.round(effMaxHp(charId) * 0.4) + effArmor(charId) * 10;
  }

  /* ============================================================
     v32.73 经验 / 升级 / 突破
     ============================================================ */
  function addExp(n) {
    if (!n || n <= 0) return 0;
    var s = state();
    s.exp = (s.exp || 0) + n;
    save();
    return n;
  }

  // v32.98 每日任务奖励落地：绿宝石 / 经验 / 突破材料一次性写入 PVE 存档
  function applyDailyReward(reward) {
    if (!reward) return null;
    var s = state();
    var applied = { emeralds: 0, exp: 0, mats: {} };
    if (reward.emeralds > 0) { s.emeralds = (s.emeralds || 0) + reward.emeralds; applied.emeralds = reward.emeralds; }
    if (reward.exp > 0) { s.exp = (s.exp || 0) + reward.exp; applied.exp = reward.exp; }
    if (reward.mats) {
      Object.keys(reward.mats).forEach(function (mid) {
        var n = reward.mats[mid] || 0;
        if (n > 0) { s.mats[mid] = (s.mats[mid] || 0) + n; applied.mats[mid] = n; }
      });
    }
    save();
    try { updateWalletUI(); } catch (e) {}
    return applied;
  }

  function roleLevelInfo(cid) {
    var r = state().roster[cid];
    if (!r) return null;
    var cap = levelCapOf(r);
    var maxed = r.level >= LEVEL_CAP;
    var blocked = !maxed && r.level >= cap;
    return {
      level: r.level, awaken: r.awaken || 0, cap: cap, maxed: maxed, blocked: blocked,
      cost: maxed ? 0 : levelUpCost(r.level + 1),
      nextBreak: nextBreakLevel(r),
      breakCost: nextBreakLevel(r) === null ? null : ROLE_BREAK[nextBreakLevel(r)],
      cur: levelBonus(r.level), next: maxed ? null : levelBonus(r.level + 1)
    };
  }

  function levelUpRole(cid) {
    var s = state();
    var r = s.roster[cid];
    if (!r) return false;
    var info = roleLevelInfo(cid);
    if (info.maxed) { toast('已达 90 级上限'); return false; }
    if (info.blocked) { toast('需要突破后才能继续升级'); return false; }
    if ((s.exp || 0) < info.cost) { toast('经验不足（需要 ' + info.cost + '）'); return false; }
    s.exp -= info.cost;
    r.level += 1;
    save();
    try { if (typeof window.AudioSystem !== 'undefined') window.AudioSystem.play('purchase'); } catch (e) {}
    return true;
  }

  function breakthroughRole(cid) {
    var s = state();
    var r = s.roster[cid];
    if (!r) return false;
    var need = nextBreakLevel(r);
    if (need === null) { toast('已完成全部突破'); return false; }
    if (r.level < need) { toast('达到 ' + need + ' 级后才能突破'); return false; }
    var cost = ROLE_BREAK[need];
    if (!canAfford(cost)) { toast('突破材料不足：' + matListText(cost)); return false; }
    spendMats(cost);
    r.awaken = (r.awaken || 0) + 1;
    save();
    try { if (typeof window.AudioSystem !== 'undefined') window.AudioSystem.play('victory'); } catch (e) {}
    return true;
  }

  function weaponLevelInfo(instId) {
    var inst = state().weapons[instId];
    if (!inst) return null;
    var awaken = inst.wAwaken || 0;
    var cap = awaken >= BREAK_LEVELS.length ? LEVEL_CAP : BREAK_LEVELS[awaken];
    var wlv = inst.wlv || 1;
    var maxed = wlv >= LEVEL_CAP;
    var blocked = !maxed && wlv >= cap;
    var need = awaken >= BREAK_LEVELS.length ? null : BREAK_LEVELS[awaken];
    return {
      level: wlv, awaken: awaken, cap: cap, maxed: maxed, blocked: blocked,
      cost: maxed ? 0 : weaponUpCost(wlv + 1),
      nextBreak: need,
      breakCost: need === null ? null : WEAPON_BREAK[need],
      cur: weaponLevelBonus(wlv), next: maxed ? null : weaponLevelBonus(wlv + 1),
      forge: inst.forge || 0
    };
  }

  function levelUpWeapon(instId) {
    var s = state();
    var inst = s.weapons[instId];
    if (!inst) return false;
    var info = weaponLevelInfo(instId);
    if (info.maxed) { toast('武器已达 90 级上限'); return false; }
    if (info.blocked) { toast('武器需要突破后才能继续升级'); return false; }
    if ((s.exp || 0) < info.cost) { toast('经验不足（需要 ' + info.cost + '）'); return false; }
    s.exp -= info.cost;
    inst.wlv = (inst.wlv || 1) + 1;
    save();
    try { if (typeof window.AudioSystem !== 'undefined') window.AudioSystem.play('purchase'); } catch (e) {}
    return true;
  }

  function breakthroughWeapon(instId) {
    var s = state();
    var inst = s.weapons[instId];
    if (!inst) return false;
    var info = weaponLevelInfo(instId);
    if (info.nextBreak === null) { toast('已完成全部突破'); return false; }
    if ((inst.wlv || 1) < info.nextBreak) { toast('达到 ' + info.nextBreak + ' 级后才能突破'); return false; }
    var cost = info.breakCost;
    if (!canAfford(cost)) { toast('突破材料不足：' + matListText(cost)); return false; }
    spendMats(cost);
    inst.wAwaken = (inst.wAwaken || 0) + 1;
    save();
    try { if (typeof window.AudioSystem !== 'undefined') window.AudioSystem.play('victory'); } catch (e) {}
    return true;
  }

  /* ============================================================
     共鸣（抽取角色与武器）
     普通共鸣：绿宝石 10 / 次（十连 100）
       80% 3★武器 / 15% 4★角色 / 3% 5★ / 1% 6★角色 / 1% 6★武器
       保底：每 10 次必出 4★以上；67 次必出 5★以上；91 次必出 6★角色
     本源共鸣：钻石 10 / 次（十连 100）→ 必出 4★及以上角色
     ============================================================ */
  function pickRand(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  // v33.60 抽卡优先未拥有：先在候选池内筛掉已拥有的条目，全部拥有后再回退全池随机。
  // 星级与保底概率不变，只在同星级池内部改变“抽到哪一个”的偏好。
  function pickPreferUnowned(arr, isOwned) {
    var fresh = (arr || []).filter(function (d) { return !isOwned(d); });
    return pickRand(fresh.length ? fresh : arr);
  }
  // 角色池：优先未解锁角色（roster 中尚无记录）
  function pickCharDef(star) {
    var s = state();
    return pickPreferUnowned(charPoolByStar(star), function (d) { return !!s.roster[d.id]; });
  }

  // 按目标星级挑角色：固有星级等于 star 的池；没有则向下/向上取最近
  function charPoolByStar(star) {
    var all = allCharDefs();
    var exact = all.filter(function (d) { return charBaseStar(d) === star; });
    if (exact.length) return exact;
    for (var d1 = 1; d1 <= 2; d1++) {
      var lo = all.filter(function (d) { return charBaseStar(d) === star - d1; });
      if (lo.length) return lo;
      var hi = all.filter(function (d) { return charBaseStar(d) === star + d1; });
      if (hi.length) return hi;
    }
    return all;
  }

  function grantChar(cd, star) {
    var s = state();
    var had = !!s.roster[cd.id];
    var realStar = Math.max(star, charBaseStar(cd));
    if (!had) {
      s.roster[cd.id] = { star: realStar, level: 1, weapon: null, gear: null, potential: 0 };
      return { kind: 'char', defId: cd.id, star: realStar, name: cd.name, icon: cd.icon, dup: false, upgraded: false, converted: 0 };
    }
    var cur = s.roster[cd.id].star || 4;
    var upgraded = false;
    if (realStar > cur) {
      s.roster[cd.id].star = realStar;
      upgraded = true;
    }
    // v32.87 重复角色改为获得经验：4★=2 / 5★=6 / 6★=10（潜能未满仍优先觉醒潜能）
    var dupExp = realStar >= 6 ? 10 : (realStar >= 5 ? 6 : 2);
    s.exp = (s.exp || 0) + dupExp;
    // v32.61 潜能：重复角色获得潜能（最高5层，每层技能伤害+8%）
    var pot = s.roster[cd.id].potential || 0;
    if (pot < 5) {
      s.roster[cd.id].potential = pot + 1;
      return { kind: 'char', defId: cd.id, star: realStar, name: cd.name, icon: cd.icon, dup: true, upgraded: upgraded, potentialGot: true, potential: pot + 1, converted: dupExp, cur: 'exp' };
    }
    // v32.87 重复角色改为获得经验：4★=2 / 5★=6 / 6★=10
    return { kind: 'char', defId: cd.id, star: realStar, name: cd.name, icon: cd.icon, dup: true, upgraded: upgraded, converted: dupExp, cur: 'exp' };
  }

  function grantWeapon(star) {
    var wpool = WEAPON_POOL[star] || WEAPON_POOL[3];
    // v33.60 优先未拥有的武器（同款全拥有后回退随机，仍走锻造/满级折算）
    var defId = pickPreferUnowned(wpool, function (id) { return !!findWeaponInstByDef(id); });
    var wd = WEAPON_DEFS[defId];
    // v32.64 武器锻造：重复抽到同款武器 → 锻造+1（最高5级）；满级折算 1 绿宝石
    var owned = findWeaponInstByDef(defId);
    if (owned) {
      var cur = state().weapons[owned];
      var f = cur.forge || 0;
      if (f < FORGE_MAX) {
        cur.forge = f + 1;
        return { kind: 'weapon', instId: owned, defId: defId, star: star, name: wd.name, icon: wd.icon, dup: true, forged: true, forge: f + 1, converted: 0 };
      }
      var s2 = state();
      s2.emeralds += 1;
      return { kind: 'weapon', instId: owned, defId: defId, star: star, name: wd.name, icon: wd.icon, dup: true, forged: false, forge: FORGE_MAX, converted: 1, cur: 'emerald' };
    }
    var instId = newWeaponInst(defId);
    return { kind: 'weapon', instId: instId, defId: defId, star: star, name: wd.name, icon: wd.icon, dup: false };
  }

  /* v32.65 抽掉落护甲：gearBag 存 defId，重复副本可同时装备给多名角色。
     v33.52 潜能：重复抽到同款护甲时先觉醒潜能（最高5层），满层后副本仍入包并可卖出。 */
  function grantGear(star) {
    var gpool = GEAR_POOL[star] || GEAR_POOL[3];
    var s = state();
    // v33.60 优先未拥有的护甲（背包或已装备过都算已拥有）
    function gearOwned(id) {
      if (s.gearBag.indexOf(id) >= 0) return true;
      for (var cid in s.roster) if (s.roster[cid].gear === id) return true;
      return false;
    }
    var defId = pickPreferUnowned(gpool, gearOwned);
    var gd = GEAR_DEFS[defId];
    // 是否已有该款护甲（背包或已装备）
    var had = gearOwned(defId);
    s.gearBag.push(defId);
    var g = gearLvRecord(defId);
    var pot = g.potential || 0;
    if (had && pot < 5) {
      g.potential = pot + 1;
      return { kind: 'gear', defId: defId, star: gd.star, name: gd.name, icon: gd.icon,
        dup: true, potentialGot: true, potential: pot + 1 };
    }
    return { kind: 'gear', defId: defId, star: gd.star, name: gd.name, icon: gd.icon, dup: had };
  }

  function resetPity(star, isChar) {
    var s = state();
    if (star >= 4) s.pity.p10 = 0;
    if (star >= 5) { s.pity.p67 = 0; s.pity.p10 = 0; }
    if (star >= 6 && isChar) { s.pity.p91 = 0; s.pity.p67 = 0; s.pity.p10 = 0; }
  }

  function rollNormal() {
    var s = state();
    s.pity.p10++; s.pity.p67++; s.pity.p91++;

    var star, kind;
    if (s.pity.p91 >= 91) { kind = 'char'; star = 6; }
    else if (s.pity.p67 >= 67) { star = 5; kind = Math.random() < 0.5 ? 'char' : 'weapon'; }
    else if (s.pity.p10 >= 10) { star = Math.random() < 0.7 ? 4 : 5; kind = Math.random() < 0.5 ? 'char' : 'weapon'; }
    else {
      var r = Math.random();
      if (r < 0.80) { kind = 'weapon'; star = 3; }
      else if (r < 0.95) { kind = 'char'; star = 4; }
      else if (r < 0.98) { star = 5; kind = Math.random() < 0.5 ? 'char' : 'weapon'; }
      else if (r < 0.99) { kind = 'char'; star = 6; }
      else { kind = 'weapon'; star = 6; }
    }
    resetPity(star, kind === 'char');

    var res;
    if (kind === 'weapon') {
      // 武器位 25% 变体：改掉同星级护甲（v32.93 起 6★ 也可掉夜铠/昭阳）
      if (Math.random() < 0.25) res = grantGear(star);
      else res = grantWeapon(star);
    }
    else res = grantChar(pickCharDef(star), star);
    s.totalPulls++;
    return res;
  }

  /* v32.93 神兵共鸣：独立武器池（v34.04 起护甲从神兵池分离，神兵池只出武器）
     3★80% / 4★15% / 5★4% / 6★1%；10 抽必 4★+、67 抽必 5★+、91 抽必 6★ */
  function resetWeaponPity(star) {
    var s = state();
    var w = s.weaponPity || (s.weaponPity = { p10: 0, p67: 0, p91: 0 });
    if (star >= 4) w.p10 = 0;
    if (star >= 5) { w.p67 = 0; w.p10 = 0; }
    if (star >= 6) { w.p91 = 0; w.p67 = 0; w.p10 = 0; }
  }
  function rollWeapon() {
    var s = state();
    var w = s.weaponPity || (s.weaponPity = { p10: 0, p67: 0, p91: 0 });
    w.p10++; w.p67++; w.p91++;
    var star;
    // v33.08：91 抽保底固定出武器，护甲变体只在非保底出货时触发（保底语义不稀释）
    var pityWeapon = w.p91 >= 91;
    if (w.p91 >= 91) star = 6;
    else if (w.p67 >= 67) star = Math.random() < 0.3 ? 6 : 5;
    else if (w.p10 >= 10) star = Math.random() < 0.75 ? 4 : 5;
    else {
      var r = Math.random();
      star = r < 0.80 ? 3 : (r < 0.95 ? 4 : (r < 0.99 ? 5 : 6));
    }
    resetWeaponPity(star);
    s.weaponPulls++;
    // v34.04：护甲已从神兵池分离到独立「装备共鸣」池，神兵共鸣只出武器
    return grantWeapon(star);
  }

  /* v34.04 装备共鸣：独立护甲池 + 独立保底（与神兵/普通/本源共鸣分开）
     3★80% / 4★15% / 5★4% / 6★1%；10 抽必 4★+、67 抽必 5★+、91 抽必 6★ */
  function resetGearPity(star) {
    var s = state();
    var g = s.gearPity || (s.gearPity = { p10: 0, p67: 0, p91: 0 });
    if (star >= 4) g.p10 = 0;
    if (star >= 5) { g.p67 = 0; g.p10 = 0; }
    if (star >= 6) { g.p91 = 0; g.p67 = 0; g.p10 = 0; }
  }
  function rollGear() {
    var s = state();
    var g = s.gearPity || (s.gearPity = { p10: 0, p67: 0, p91: 0 });
    g.p10++; g.p67++; g.p91++;
    var star;
    if (g.p91 >= 91) star = 6;
    else if (g.p67 >= 67) star = Math.random() < 0.3 ? 6 : 5;
    else if (g.p10 >= 10) star = Math.random() < 0.75 ? 4 : 5;
    else {
      var r = Math.random();
      star = r < 0.80 ? 3 : (r < 0.95 ? 4 : (r < 0.99 ? 5 : 6));
    }
    resetGearPity(star);
    s.gearPulls++;
    return grantGear(star);
  }

  // 本源共鸣：必出 4★及以上角色
  function rollSource() {
    var s = state();
    var r = Math.random();
    var star = r < 0.75 ? 4 : (r < 0.95 ? 5 : 6);
    var res = grantChar(pickCharDef(star), star);
    s.sourcePulls++;
    return res;
  }

  /* v1.0 自定义抽取数量：支持百抽 / 千抽等任意 1~MAX_PULL_COUNT 次共鸣。
     计费线性（单价 × 次数），与历史 1 抽 / 十连的 10 / 100 完全一致；
     免费共鸣次数须整体覆盖本次抽取才生效（不混合扣费，沿用 v32.88 语义）。 */
  var MAX_PULL_COUNT = 5000;
  var PULL_PRESETS = [10, 50, 100, 500, 1000];
  var customPullCount = 100;

  function clampPullCount(n) {
    n = Math.floor(Number(n));
    if (!isFinite(n) || n < 1) return 1;
    return Math.min(MAX_PULL_COUNT, n);
  }
  function setPullCount(n) {
    customPullCount = clampPullCount(n);
    if (currentTab === 'gacha') renderGacha();
    return customPullCount;
  }
  function getPullCount() { return customPullCount; }
  function pullCost(kind, n) {
    return clampPullCount(n) * (kind === 'source' ? DIA_COST : GEM_COST);
  }

  function pull(kind, n, opts) {
    var s = state();
    opts = opts || {};
    n = clampPullCount(n);
    var isSource = kind === 'source';
    var isWeapon = kind === 'weapon'; // v32.93 神兵池：独立武器池 + 独立保底
    var isGear = kind === 'gear';     // v34.04 装备共鸣：独立护甲池 + 独立保底
    var out = [];

    if (!opts.free) {
      // v32.88 免费共鸣次数（兑换码赠送）：仅普通共鸣可用，神兵/装备/本源池仍按正常货币扣费
      var useFree = !isSource && !isWeapon && !isGear && (typeof s.freePulls === 'number' ? s.freePulls : 0) >= n;
      if (useFree) {
        s.freePulls -= n;
      } else {
        var cost = pullCost(kind, n);
        var have = isSource ? s.diamonds : s.emeralds;
        if (have < cost) {
          return {
            ok: false,
            err: isSource ? '钻石不足' : '绿宝石不足',
            need: cost, have: have,
            freePulls: (typeof s.freePulls === 'number' ? s.freePulls : 0)
          };
        }
        if (isSource) s.diamonds -= cost; else s.emeralds -= cost;
      }
    }

    for (var i = 0; i < n; i++) out.push(isSource ? rollSource() : (isWeapon ? rollWeapon() : (isGear ? rollGear() : rollNormal())));
    save();
    return {
      ok: true, results: out,
      kind: isSource ? 'source' : (isWeapon ? 'weapon' : (isGear ? 'gear' : 'normal')),
      freeUsed: useFree ? n : 0, freeLeft: s.freePulls || 0
    };
  }

  /* ============================================================
     队伍 / 装备
     ============================================================ */
  function setTeamSlot(idx, charId) {
    var s = state();
    if (idx < 0 || idx > 3) return;
    if (charId && !s.roster[charId]) return;
    for (var i = 0; i < 4; i++) if (i !== idx && s.team[i] === charId) s.team[i] = null;
    s.team[idx] = charId || null;
    save();
  }

  function teamChars() {
    var s = state();
    return s.team.map(function (id) { return id && s.roster[id] ? id : null; });
  }

  function equipWeapon(charId, instId) {
    var s = state();
    if (!s.roster[charId]) return false;
    if (instId && !s.weapons[instId]) return false;
    if (instId) for (var cid in s.roster) if (s.roster[cid].weapon === instId) s.roster[cid].weapon = null;
    s.roster[charId].weapon = instId || null;
    save();
    return true;
  }

  function equipGear(charId, defId) {
    var s = state();
    if (!s.roster[charId]) return false;
    if (defId && !GEAR_DEFS[defId]) return false;
    if (defId && s.gearBag.indexOf(defId) === -1) return false;
    var old = s.roster[charId].gear;
    s.roster[charId].gear = defId || null;
    if (old) s.gearBag.push(old);
    if (defId) s.gearBag.splice(s.gearBag.indexOf(defId), 1);
    save();
    return true;
  }

  // v34.04 饰品装备：饰品为共享背包（同款可给多角色同时装备），只改角色 accs 槽位
  // slot=0/1；defId=null 表示卸下该槽位
  function equipAcc(charId, slot, defId) {
    var s = state();
    var r = s.roster[charId];
    if (!r) return false;
    slot = (slot === 1) ? 1 : 0;
    if (!Array.isArray(r.accs)) r.accs = [null, null];
    if (defId && !ACC_DEFS[defId]) return false;
    if (defId && s.accBag.indexOf(defId) === -1) return false;
    // 同一角色两个槽位不能放同一件饰品
    if (defId && r.accs[1 - slot] === defId) return false;
    r.accs[slot] = defId || null;
    save();
    return true;
  }

  /* ============================================================
     v32.65 武器仓库 · 一键出售 4★及以下
     v32.87 护甲同样可出售；武器/护甲也可在角色详情里单件卖出
     折算：3★=2 / 4★=5 / 5★=10 / 6★=20 绿宝石
           武器锻造每级 +1；护甲每 5 级 +1
     已装备的武器/护甲自动跳过（不会被误卖）
     ============================================================ */
  var SELL_PRICE = { 3: 2, 4: 5, 5: 10, 6: 20 };

  function weaponSellValue(instId) {
    var w = state().weapons[instId];
    if (!w) return 0;
    var def = WEAPON_DEFS[w.defId];
    if (!def) return 0;
    return (SELL_PRICE[def.star] || 0) + (w.forge || 0);
  }

  function gearSellValue(defId) {
    var gd = GEAR_DEFS[defId];
    if (!gd) return 0;
    var lv = gearLvRecord(defId).lv || 1;
    return (SELL_PRICE[gd.star] || 0) + Math.floor((lv - 1) / 5);
  }

  function weaponEquippedBy(instId) {
    var s = state();
    for (var cid in s.roster) if (s.roster[cid].weapon === instId) return cid;
    return null;
  }

  // v33.52 单件出售二次确认：避免误触直接卖掉高星武器/护甲
  function confirmSellWeapon(instId, fromCid) {
    var s = state();
    var w = s.weapons[instId];
    if (!w) { toast('武器不存在'); return; }
    if (weaponEquippedBy(instId)) { toast('已装备的武器不能出售，先卸下'); return; }
    var def = WEAPON_DEFS[w.defId];
    var val = weaponSellValue(instId);
    if (val <= 0) { toast('该武器无法出售'); return; }
    var name = def ? def.name : (w.defId || '武器');
    var stars = def ? (def.star || 0) : 0;
    var html = '<div class="pve-modal-title">💰 确认出售武器</div>' +
      '<div class="pve-sell-summary">' +
      '<div class="pve-sell-row"><span>🗡️ 武器</span><b>' + name + '</b></div>' +
      '<div class="pve-sell-row"><span>⭐ 星级</span><b>' + stars + '★</b></div>' +
      (w.forge ? '<div class="pve-sell-row"><span>🔨 锻造</span><b>+' + w.forge + '</b></div>' : '') +
      '<div class="pve-sell-row total"><span>💚 折算</span><b>' + val + ' 绿宝石</b></div>' +
      '</div>' +
      '<div class="pve-tip">出售后无法找回。请确认这是你要卖掉的武器。</div>' +
      '<div class="pve-win-actions">' +
      '<button class="pve-btn" onclick="PVE.closeModal()">取消</button>' +
      '<button class="pve-btn pve-btn-danger" onclick="PVE.sellWConfirm(\'' + instId + '\',\'' + (fromCid || '') + '\')">确认出售</button>' +
      '</div>';
    openModal(html);
  }
  function confirmSellGear(defId, fromCid) {
    var s = state();
    if (s.gearBag.indexOf(defId) === -1) { toast('背包里没有这件护甲'); return; }
    var gd = GEAR_DEFS[defId];
    var val = gearSellValue(defId);
    var name = gd ? gd.name : (defId || '护甲');
    var stars = gd ? (gd.star || 0) : 0;
    var html = '<div class="pve-modal-title">💰 确认出售护甲</div>' +
      '<div class="pve-sell-summary">' +
      '<div class="pve-sell-row"><span>🛡️ 护甲</span><b>' + name + '</b></div>' +
      '<div class="pve-sell-row"><span>⭐ 星级</span><b>' + stars + '★</b></div>' +
      '<div class="pve-sell-row total"><span>💚 折算</span><b>' + val + ' 绿宝石</b></div>' +
      '</div>' +
      '<div class="pve-tip">出售后无法找回。请确认这是你要卖掉的护甲。</div>' +
      '<div class="pve-win-actions">' +
      '<button class="pve-btn" onclick="PVE.closeModal()">取消</button>' +
      '<button class="pve-btn pve-btn-danger" onclick="PVE.sellGConfirm(\'' + defId + '\',\'' + (fromCid || '') + '\')">确认出售</button>' +
      '</div>';
    openModal(html);
  }

  // 单件卖出武器（拒绝已装备）
  function sellWeaponInst(instId, fromCid) {
    var s = state();
    if (!s.weapons[instId]) return false;
    if (weaponEquippedBy(instId)) { toast('已装备的武器不能出售，先卸下'); return false; }
    var val = weaponSellValue(instId);
    if (val <= 0) return false;
    delete s.weapons[instId];
    s.emeralds += val;
    save();
    try { if (typeof window.AudioSystem !== 'undefined') window.AudioSystem.play('purchase'); } catch (e) {}
    toast('已出售武器，获得 ' + val + ' 绿宝石');
    renderChars();
    updateWalletUI();
    if (fromCid) openChar(fromCid);
    return true;
  }

  // 单件卖出护甲（从背包里移除一件副本；已装备的护甲不在背包里，自然不会被卖）
  function sellGearCopy(defId, fromCid) {
    var s = state();
    var idx = s.gearBag.indexOf(defId);
    if (idx === -1) { toast('背包里没有这件护甲'); return false; }
    var val = gearSellValue(defId);
    s.gearBag.splice(idx, 1);
    s.emeralds += val;
    save();
    try { if (typeof window.AudioSystem !== 'undefined') window.AudioSystem.play('purchase'); } catch (e) {}
    toast('已出售护甲，获得 ' + val + ' 绿宝石');
    renderChars();
    updateWalletUI();
    if (fromCid) openChar(fromCid);
    return true;
  }

  function sellPreview(maxStar) {
    var s = state();
    var n = { 3: 0, 4: 0 }, refund = 0, equipped = 0;
    for (var instId in s.weapons) {
      var w = s.weapons[instId];
      var def = WEAPON_DEFS[w.defId];
      if (!def || !SELL_PRICE[def.star] || def.star > maxStar) continue;
      if (weaponEquippedBy(instId)) { equipped++; continue; }
      n[def.star]++;
      refund += weaponSellValue(instId);
    }
    // v32.87 护甲：背包里 4★ 及以下的副本一并折算
    var gn = { 3: 0, 4: 0 }, gearRefund = 0;
    s.gearBag.forEach(function (gid) {
      var gd = GEAR_DEFS[gid];
      if (!gd || !SELL_PRICE[gd.star] || gd.star > maxStar) return;
      gn[gd.star]++;
      gearRefund += gearSellValue(gid);
    });
    return {
      n3: n[3], n4: n[4], refund: refund, equipped: equipped,
      g3: gn[3], g4: gn[4], gearRefund: gearRefund, total: refund + gearRefund
    };
  }

  /* ============================================================
     v34.19 PVE 武器/护甲卡片：固定外框只显示贴图与名字，点击全屏查看效果与升级选项
     ============================================================ */
  function gearCardHtml(kind, id, cid, name, iconHtml, on, back) {
    var fn = "PVE.openGearDetail('" + kind + "','" + id + "','" + (cid || '') + "','" + (back || '') + "')";
    return '<div class="pve-gear-card' + (on ? ' on' : '') + '" onclick="' + fn + '">' +
      '<span class="pve-gear-card-img">' + iconHtml + '</span>' +
      '<span class="pve-gear-card-name">' + esc(name) + '</span>' +
      '</div>';
  }
  function gearCardGridHtml(items, title, count) {
    var h = '<div class="pve-detail-sec">' + title + '（' + count + '）</div><div class="pve-gear-grid">';
    if (!items.length) h += '<div class="pve-empty-mini">暂无物品</div>';
    items.forEach(function (it) { h += it; });
    return h + '</div>';
  }
  function gearDetailModal(kind, id, cid, back) {
    var s = state();
    var r = cid ? s.roster[cid] : null;
    var isWeapon = kind === 'weapon';
    var on = false, name = '', iconHtml = '', effects = '', actions = '';
    var wi, gi, gp, gr, gRefineCost, f, sellVal, pas;

    if (isWeapon) {
      var w = weaponById(id);
      if (!w) { closeModal(); return; }
      wi = weaponLevelInfo(id) || { level: 1, cost: 1, maxed: false, blocked: false, cur: { atkPct: 0 } };
      f = w.forge || 0;
      pas = w.def.passive;
      sellVal = weaponSellValue(id);
      on = !!(r && r.weapon === id);
      name = w.def.name;
      iconHtml = weaponIconHtml(w.def, 'pve-gd-img');
      var suits = weaponSuitClasses(w.def);
      var match = !!(r && charDef(cid) && suits.indexOf(charDef(cid).cls) >= 0);
      effects += '<div class="pve-gd-row"><span>品质</span><b>' + starBadge(w.def.star) + '</b></div>';
      effects += '<div class="pve-gd-row"><span>基础属性</span><b>+' + (w.def.atk + f * FORGE_ATK) + ' 攻' +
        (w.def.hp ? ' · +' + (w.def.hp + f * FORGE_HP) + ' 血' : '') + '</b></div>';
      effects += '<div class="pve-gd-row"><span>等级</span><b>Lv.' + wi.level +
        (wi.cur.atkPct ? ' · 攻+' + Math.round(wi.cur.atkPct * 100) + '%' : '') + '</b></div>';
      if (f > 0) effects += '<div class="pve-gd-row"><span>锻造</span><b>' + f + '/' + FORGE_MAX + '（攻+' + f * FORGE_ATK + ' 血+' + f * FORGE_HP + '）</b></div>';
      if (suits.length) effects += '<div class="pve-gd-row"><span>适配职业</span><b>' + suits.join(' / ') + (match ? ' · 联动 +12% 攻' : '') + '</b></div>';
      if (pas) effects += '<div class="pve-gd-passive">' + pas.icon + ' <b>' + esc(pas.name) + '</b>：' + esc(pas.desc) + '</div>';
      if (on) effects += '<div class="pve-gd-on">✅ 当前已装备</div>';
      actions += wi.maxed ? '<button class="pve-btn" disabled>已满级</button>' :
        wi.blocked ? '<button class="pve-btn pve-btn-primary" onclick="PVE.gdWpnBreak(\'' + id + '\',\'' + (cid || '') + '\',\'' + back + '\')">🔓 突破</button>' :
          '<button class="pve-btn pve-btn-primary" onclick="PVE.gdWpnLvUp(\'' + id + '\',\'' + (cid || '') + '\',\'' + back + '\')">⬆ 升级（' + wi.cost + ' 经验）</button>';
      if (r) {
        actions += '<button class="pve-btn" onclick="PVE.gdEquipW(\'' + id + '\',\'' + cid + '\',\'' + back + '\')">' + (on ? '卸下武器' : '装备此武器') + '</button>';
        if (!on && s.weapons[id]) actions += '<button class="pve-btn pve-btn-danger" onclick="PVE.gdSellW(\'' + id + '\',\'' + cid + '\',\'' + back + '\')">💰 出售（' + sellVal + '💚）</button>';
      }
    } else {
      var g = GEAR_DEFS[id];
      if (!g) { closeModal(); return; }
      gi = gearLevelInfo(id) || { level: 1, cost: 1, maxed: false, blocked: false, cur: { armor: 0, hpPct: 0 } };
      gp = gearPotentialBonus(id);
      gr = gearRefineBonus(id);
      gRefineCost = gearRefineCost(id);
      sellVal = gearSellValue(id);
      pas = g.passive;
      on = !!(r && r.gear === id);
      name = g.name;
      iconHtml = '<span class="pve-gd-emoji">' + g.icon + '</span>';
      effects += '<div class="pve-gd-row"><span>品质</span><b>' + starBadge(g.star) + '</b></div>';
      effects += '<div class="pve-gd-row"><span>基础属性</span><b>+' + (g.armor + gi.cur.armor + gp.armor + gr.armor) + ' 甲 · +' + (g.hp || 0) + ' 血' +
        ((gi.cur.hpPct || gp.hpPct || gr.hpPct) ? ' · 血+' + Math.round((gi.cur.hpPct + gp.hpPct + gr.hpPct) * 100) + '%' : '') + '</b></div>';
      effects += '<div class="pve-gd-row"><span>等级</span><b>Lv.' + gi.level + '</b></div>';
      if (gp.potential > 0) effects += '<div class="pve-gd-row"><span>潜能</span><b>' + gp.potential + '/5 · 甲+' + gp.armor + ' 血+' + Math.round(gp.hpPct * 100) + '%' + (gp.reduce ? ' · 满潜减伤10%' : '') + '</b></div>';
      if (gr.refine > 0) effects += '<div class="pve-gd-row"><span>精锻</span><b>' + gr.refine + '/5 · 甲+' + gr.armor + ' 血+' + Math.round(gr.hpPct * 100) + '%' + (gr.reduce ? ' · 满锻减伤8%' : '') + '</b></div>';
      if (pas) effects += '<div class="pve-gd-passive">' + pas.icon + ' <b>' + esc(pas.name) + '</b>：' + esc(pas.desc) + '</div>';
      if (on) effects += '<div class="pve-gd-on">✅ 当前已装备</div>';
      actions += gi.maxed ? '<button class="pve-btn" disabled>已满级</button>' :
        gi.blocked ? '<button class="pve-btn pve-btn-primary" onclick="PVE.gdGearBreak(\'' + id + '\',\'' + (cid || '') + '\',\'' + back + '\')">🔓 突破</button>' :
          '<button class="pve-btn pve-btn-primary" onclick="PVE.gdGearLvUp(\'' + id + '\',\'' + (cid || '') + '\',\'' + back + '\')">⬆ 升级（' + gi.cost + ' 经验）</button>';
      actions += gRefineCost ? '<button class="pve-btn" title="' + matListText(gRefineCost) + '" onclick="PVE.gdGearRefine(\'' + id + '\',\'' + (cid || '') + '\',\'' + back + '\')">⚒ 精锻（' + matListText(gRefineCost) + '）</button>' :
        '<button class="pve-btn" disabled>⚒ 精锻已满</button>';
      if (r) {
        actions += '<button class="pve-btn" onclick="PVE.gdEquipG(\'' + id + '\',\'' + cid + '\',\'' + back + '\')">' + (on ? '卸下护甲' : '装备此护甲') + '</button>';
        if (!on && s.gearBag.indexOf(id) >= 0) actions += '<button class="pve-btn pve-btn-danger" onclick="PVE.gdSellG(\'' + id + '\',\'' + cid + '\',\'' + back + '\')">💰 出售（' + sellVal + '💚）</button>';
      }
    }
    var title = (isWeapon ? '🗡️ 武器详情' : '🥾 护甲详情') + (cid && charDef(cid) ? ' · ' + esc(charDef(cid).name) : '');
    var html = '<div class="pve-gd-wrap">' +
      '<div class="pve-gd-head"><button class="pve-mini-btn" onclick="PVE.gdBack(\'' + (cid || '') + '\',\'' + back + '\',\'' + (isWeapon ? 'weapon' : 'gear') + '\')">◀ 返回</button>' +
      '<span>' + title + '</span><button class="pve-mini-btn" onclick="PVE.closeModal()">✕ 关闭</button></div>' +
      '<div class="pve-gd-hero">' + iconHtml + '<div class="pve-gd-name">' + esc(name) + ' ' + starBadge(isWeapon ? weaponById(id).def.star : GEAR_DEFS[id].star) + '</div></div>' +
      '<div class="pve-detail-sec">✨ 具体效果</div><div class="pve-gd-effects">' + effects + '</div>' +
      '<div class="pve-detail-sec">⬆ 升级选项</div><div class="pve-gd-actions">' + actions + '</div>' +
      '</div>';
    openModal(html, true);
  }
  function gdRefresh(kind, id, cid, back, refreshChar) {
    if (refreshChar && cid) { renderChars(); openChar(cid); }
    else renderChars();
    updateWalletUI();
    gearDetailModal(kind, id, cid, back);
  }
  function gdBack(cid, back, kind) {
    if (back === 'warehouse') warehouseModal();
    else if (back === 'picker') openEquipPicker(cid, kind || 'weapon', 0);
    else if (cid) openChar(cid);
    else closeModal();
  }

  /* ============================================================
     v33.55 PVE 仓库：统一查看背包内全部武器/护甲，可就地升级/突破/精锻
     v34.19：改为固定尺寸卡片网格（贴图+名字），点击全屏查看详情与升级选项
     ============================================================ */
  function warehouseModal() {
    var s = state();
    var html = '<div class="pve-modal-title">📦 仓库</div>' +
      '<div class="pve-tip">背包内全部武器与护甲一览，可在此直接升级、突破与精锻。已装备的物品标注「装备中」。</div>';

    /* ---- 武器区：固定外框，只显示贴图与名字 ---- */
    var wIds = Object.keys(s.weapons);
    var wCards = [];
    wIds.forEach(function (instId) {
      var w = weaponById(instId);
      if (!w) return;
      var eqChar = null;
      for (var cid in s.roster) if (s.roster[cid].weapon === instId) { eqChar = cid; break; }
      wCards.push(gearCardHtml('weapon', instId, '', w.def.name,
        weaponIconHtml(w.def, 'pve-wpn-img-lg'), !!eqChar, 'warehouse'));
    });
    html += gearCardGridHtml(wCards, '🗡️ 武器', wIds.length);

    /* ---- 护甲区：固定外框，只显示贴图与名字 ---- */
    var gearIds = s.gearBag.slice();
    for (var cid2 in s.roster) { var gEq = s.roster[cid2].gear; if (gEq && gearIds.indexOf(gEq) === -1) gearIds.unshift(gEq); }
    var gCards = [], whSeen = {};
    gearIds.forEach(function (gid) {
      var g = GEAR_DEFS[gid];
      if (!g || whSeen[gid]) return;
      whSeen[gid] = true;
      var eqChar2 = null;
      for (var cid3 in s.roster) if (s.roster[cid3].gear === gid) { eqChar2 = cid3; break; }
      gCards.push(gearCardHtml('gear', gid, '', g.name, '<span class="pve-gear-card-emoji">' + g.icon + '</span>', !!eqChar2, 'warehouse'));
    });
    html += gearCardGridHtml(gCards, '🥾 护甲', gCards.length);
    html += '<div class="pve-win-actions"><button class="pve-btn pve-btn-primary" onclick="PVE.closeModal()">关闭</button></div>';
    openModal(html);
  }

  // 仓库内升级：执行底层逻辑后重绘仓库弹窗（不跳回角色详情）
  function whWpnLvUp(instId) { if (levelUpWeapon(instId)) { warehouseModal(); updateWalletUI(); } }
  function whWpnBreak(instId) { if (breakthroughWeapon(instId)) { warehouseModal(); updateWalletUI(); } }
  function whGearLvUp(gid) { if (levelUpGear(gid)) { warehouseModal(); updateWalletUI(); } }
  function whGearBreak(gid) { if (breakthroughGear(gid)) { warehouseModal(); updateWalletUI(); } }
  function whGearRefine(gid) { if (refineGear(gid)) { warehouseModal(); updateWalletUI(); } }

  function sellWeaponsModal() {
    var pv = sellPreview(4);
    if (!pv.n3 && !pv.n4 && !pv.g3 && !pv.g4) {
      toast(pv.equipped ? '没有可出售的武器/护甲（已装备的 ' + pv.equipped + ' 件自动跳过）' : '没有可出售的武器或护甲');
      return;
    }
    var html = '<div class="pve-modal-title">⚔️ 一键出售 4★ 及以下</div>' +
      '<div class="pve-sell-summary">' +
      '<div class="pve-sell-row"><span>🗡️ 三星武器</span><b>× ' + pv.n3 + '</b></div>' +
      '<div class="pve-sell-row"><span>💠 四星武器</span><b>× ' + pv.n4 + '</b></div>' +
      '<div class="pve-sell-row"><span>🥾 三星护甲</span><b>× ' + pv.g3 + '</b></div>' +
      '<div class="pve-sell-row"><span>🔷 四星护甲</span><b>× ' + pv.g4 + '</b></div>' +
      '<div class="pve-sell-row total"><span>💰 共折算</span><b>' + pv.total + ' 绿宝石</b></div>' +
      (pv.equipped ? '<div class="pve-sell-note">已装备的 ' + pv.equipped + ' 件武器会自动跳过</div>' : '') +
      '</div>' +
      '<div class="pve-tip">出售按 3★=2💚、4★=5💚 折算，武器锻造每级额外 +1💚、护甲每 5 级额外 +1💚。出售后无法找回。</div>' +
      '<div class="pve-win-actions">' +
      '<button class="pve-btn" onclick="PVE.closeModal()">取消</button>' +
      '<button class="pve-btn pve-btn-danger" onclick="PVE.doSellWeapons()">确认出售</button>' +
      '</div>';
    openModal(html);
  }

  function doSellWeapons() {
    var s = state();
    var pv = sellPreview(4);
    if (!pv.n3 && !pv.n4 && !pv.g3 && !pv.g4) { closeModal(); return; }
    for (var instId in s.weapons) {
      var w = s.weapons[instId];
      var def = WEAPON_DEFS[w.defId];
      if (!def || !SELL_PRICE[def.star] || def.star > 4) continue;
      if (weaponEquippedBy(instId)) continue;
      delete s.weapons[instId];
    }
    // 护甲：按 3★/4★ 逐个从背包移除（保留 5★ 合金护甲）
    for (var i = s.gearBag.length - 1; i >= 0; i--) {
      var gd = GEAR_DEFS[s.gearBag[i]];
      if (!gd || !SELL_PRICE[gd.star] || gd.star > 4) continue;
      s.gearBag.splice(i, 1);
    }
    s.emeralds += pv.total;
    save();
    closeModal();
    renderChars();
    updateWalletUI();
    toast('已出售 ' + (pv.n3 + pv.n4 + pv.g3 + pv.g4) + ' 件武器/护甲，获得 ' + pv.total + ' 绿宝石');
  }

  /* ============================================================
     关卡进度
     ============================================================ */
  function stageById(id) {
    for (var i = 0; i < STAGES.length; i++) if (STAGES[i].id === id) return STAGES[i];
    return null;
  }

  // v33.67 格灵岛舰队入侵五关（第三幕续，挂在白银之城章 12-6~12-10）
  var FLEET_STAGE_IDS = ['12-6', '12-7', '12-8', '12-9', '12-10'];
  function isFleetStage(id) { return FLEET_STAGE_IDS.indexOf(id) >= 0; }

  // v33.70 格灵岛反攻突袭八关（第十三章 13-1~13-8）
  var ISLAND_STAGE_IDS = ['13-1', '13-2', '13-3', '13-4', '13-5', '13-6', '13-7', '13-8'];
  function isIslandStage(id) { return ISLAND_STAGE_IDS.indexOf(id) >= 0; }

  // v33.07 主线前置：跳过副本关卡，取真正的前一个主线关卡作为解锁条件
  function prevMainStageId(idx) {
    for (var j = idx - 1; j >= 0; j--) {
      if (!isRepeatStage(STAGES[j])) return STAGES[j].id;
    }
    return null;
  }
  // v33.13 幕首关：每一幕的第一关默认解锁（玩家在主界面可自由选第一幕/第二幕）
  function isActFirstStage(st) {
    if (!st || isRepeatStage(st)) return false;
    var first = STAGES.filter(function (x) {
      return !isRepeatStage(x) && actOfChapter(x.chapter) === actOfChapter(st.chapter);
    })[0];
    return !!first && first.id === st.id;
  }
  function stageUnlocked(stageId) {
    var s = state();
    var idx = -1;
    for (var i = 0; i < STAGES.length; i++) if (STAGES[i].id === stageId) { idx = i; break; }
    if (idx <= 0) return true;
    // 所有副本（材料 / 经验）默认解锁，不设任何前置
    if (isRepeatStage(STAGES[idx])) return true;
    // v33.13 幕首关默认解锁：第二幕 8-1 / 第三幕 12-1 无需先通关上一幕
    if (isActFirstStage(STAGES[idx])) return true;
    // v33.44 第三幕分支：12-1 打赢直接开 12-3；打输才开放地牢 12-2，通关地牢同样开 12-3
    if (stageId === '12-2') return !!(s.failedStages && s.failedStages['12-1']) || !!s.cleared['12-2'];
    if (stageId === '12-3') return !!s.cleared['12-1'] || !!s.cleared['12-2'];
    var prevId = prevMainStageId(idx);
    return prevId ? !!s.cleared[prevId] : true;
  }

  // 展开敌人：{ id, count, rank } → 逐只实例
  function expandEnemies(st) {
    var out = [];
    var seq = 0;
    st.enemies.forEach(function (grp) {
      var def = MONSTER_DEFS[grp.id];
      if (!def) return;
      for (var i = 0; i < (grp.count || 1); i++) {
        out.push({ def: def, rank: grp.rank || 1, seq: seq++ });
      }
    });
    return out;
  }

  // v34.08 饰品掉落统一入口：按难度掷骰，掉落入 accBag 并写入 drops 展示。
  // 同款共享背包（同款不重复入包），但若掷出第2件同款则尝试换一个不同的。
  function grantAccDrops(s, st, diff, drops, accStar) {
    var ids = rollAccDrops(diff, accStar);
    var granted = [];
    ids.forEach(function (id) {
      if (!id || !ACC_DEFS[id]) return;
      // 第2件尽量不与第1件同款
      if (granted.indexOf(id) >= 0) {
        var alt = pickAccByStar(accStar);
        for (var i = 0; i < 8 && granted.indexOf(alt) >= 0; i++) alt = pickAccByStar(accStar);
        id = alt;
      }
      if (s.accBag.indexOf(id) === -1) s.accBag.push(id); // 同款共享，不重复入包
      granted.push(id);
      drops.push({ kind: 'acc', name: ACC_DEFS[id].name, icon: ACC_DEFS[id].icon });
    });
    return granted;
  }

  function claimStageReward(stageId, diff) {
    var s = state();
    var st = stageById(stageId);
    if (!st) return { ok: false, err: '关卡不存在' };
    // v32.78 副本（材料 / 经验）：可重复挑战，每次通关都结算，无首通限制
    if (isRepeatStage(st)) {
      s.cleared[stageId] = true;
      var mdrops = [];
      if (st.matDrops) {
        for (var mk in st.matDrops) {
          var cnt = st.matDrops[mk] || 1;
          addMat(mk, cnt);
          var md = MAT_DEFS[mk] || { name: mk, icon: '❔' };
          mdrops.push({ kind: 'mat', id: mk, name: md.name, icon: md.icon, count: cnt });
        }
      }
      // v34.08 饰品爆率：重复挑战也按难度概率掉落
      var repeatAccStar = st.reward.accRoll || (st.chapter <= 2 ? 3 : (st.chapter <= 4 ? 4 : (st.chapter <= 6 ? 5 : 6)));
      grantAccDrops(s, st, diff || difficulty(), mdrops, repeatAccStar);
      save();
      // 经验副本的经验在 onBattleEnd 按击杀数单独结算（每击杀 +10 / 通关 +20）
      return { ok: true, gain: { emerald: 0, diamond: 0, drops: mdrops }, repeat: true };
    }
    if (s.cleared[stageId]) return { ok: false, err: '该关卡奖励已领取' };
    if (!stageUnlocked(stageId)) return { ok: false, err: '前置关卡未通关' };
    s.cleared[stageId] = true;
    var ge = st.reward.emerald || 0;
    var gd = st.reward.diamond || 0;
    s.emeralds += ge;
    s.diamonds += gd;

    // v32.59：关卡掉落（装备 / 武器）
    var drops = [];
    if (st.reward.gear && GEAR_DEFS[st.reward.gear]) {
      s.gearBag.push(st.reward.gear);
      drops.push({ kind: 'gear', name: GEAR_DEFS[st.reward.gear].name, icon: GEAR_DEFS[st.reward.gear].icon });
    }
    if (st.reward.weapon && WEAPON_DEFS[st.reward.weapon]) {
      var instId = newWeaponInst(st.reward.weapon);
      drops.push({ kind: 'weapon', name: WEAPON_DEFS[st.reward.weapon].name, icon: WEAPON_DEFS[st.reward.weapon].icon, instId: instId });
    }
    // v34.08 饰品掉落：按难度概率掷骰（普通15% / 困难50% / 地狱必出1件且再概率出第2件），
    // 替换原「首通必掉1件」。关卡显式 reward.acc 仍作为必出保底，accRoll 决定星级档位。
    var accStar = st.reward.accRoll || (st.chapter <= 2 ? 3 : (st.chapter <= 4 ? 4 : (st.chapter <= 6 ? 5 : 6)));
    if (st.reward.acc && ACC_DEFS[st.reward.acc]) {
      if (s.accBag.indexOf(st.reward.acc) === -1) s.accBag.push(st.reward.acc);
      drops.push({ kind: 'acc', name: ACC_DEFS[st.reward.acc].name, icon: ACC_DEFS[st.reward.acc].icon });
    }
    grantAccDrops(s, st, diff || difficulty(), drops, accStar);
    save();
    return { ok: true, gain: { emerald: ge, diamond: gd, drops: drops } };
  }

  /* ============================================================
     v33.14 地狱模式 · 超丰盛通关奖励
     通关地狱难度后额外领取，奖励远超普通/困难首通：
       · 绿宝石 ×6 / 钻石 ×6（在关卡基础 reward 上放大）
       · 大量稀有材料（金锭 / 2阶铁锭 / 2阶锻造模板 / 钻石）
       · 大量经验 +240
       · 首领关额外送一把随机 6★ 神兵
     每关仅可领取一次（存档 hellCleared 防重复）。
     ============================================================ */
  function hellRewardOf(st) {
    var base = (st && st.reward) || {};
    var ge = Math.max(300, Math.round((base.emerald || 0) * 6));
    var gd = Math.max(60, Math.round((base.diamond || 0) * 6));
    var mats = { gold: 8, iron2: 12, tpl2: 3, diamond: 6 };
    var exp = 240;
    var weapon = null;
    // 首领/章末关额外送 6★ 神兵
    if (st && (st.boss || st.miniBoss)) {
      var pool = Object.keys(WEAPON_DEFS).filter(function (id) {
        return WEAPON_DEFS[id] && WEAPON_DEFS[id].star === 6;
      });
      if (pool.length) weapon = pool[Math.floor(Math.random() * pool.length)];
    }
    return { emerald: ge, diamond: gd, mats: mats, exp: exp, weapon: weapon };
  }
  function claimHellReward(stageId) {
    var s = state();
    var st = stageById(stageId);
    if (!st) return { ok: false, err: '关卡不存在' };
    if (isRepeatStage(st)) return { ok: false, err: '副本无地狱奖励' };
    s.hellCleared = s.hellCleared || {};
    if (s.hellCleared[stageId]) return { ok: false, err: '地狱奖励已领取', repeat: true };
    var rw = hellRewardOf(st);
    s.hellCleared[stageId] = true;
    s.emeralds += rw.emerald;
    s.diamonds += rw.diamond;
    var drops = [];
    for (var mk in rw.mats) {
      addMat(mk, rw.mats[mk]);
      var md = MAT_DEFS[mk] || { name: mk, icon: '❔' };
      drops.push({ kind: 'mat', id: mk, name: md.name, icon: md.icon, count: rw.mats[mk] });
    }
    if (rw.weapon && WEAPON_DEFS[rw.weapon]) {
      var instId = newWeaponInst(rw.weapon);
      drops.push({ kind: 'weapon', name: WEAPON_DEFS[rw.weapon].name, icon: WEAPON_DEFS[rw.weapon].icon, instId: instId, sixStar: true });
    }
    if (rw.exp > 0) addExp(rw.exp);
    save();
    updateWalletUI();
    return { ok: true, gain: { emerald: rw.emerald, diamond: rw.diamond, mats: rw.mats, exp: rw.exp, drops: drops } };
  }

  /* ============================================================
     图鉴
     ============================================================ */
  function unlockBestiary(monsterId) {
    var s = state();
    var rec = s.bestiary[monsterId];
    if (rec) { rec.met = (rec.met || 1) + 1; save(); return false; }
    s.bestiary[monsterId] = { met: 1, first: Date.now() };
    save();
    return true;
  }

  function dexUnlocked(id) { return !!state().bestiary[id]; }

  function dexCount() {
    var s = state();
    var n = 0;
    for (var id in MONSTER_DEFS) if (s.bestiary[id]) n++;
    return { got: n, total: Object.keys(MONSTER_DEFS).length };
  }

  /* ============================================================
     通用 UI 辅助
     ============================================================ */
  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function toast(msg) {
    var t = document.getElementById('toast');
    if (!t) { console.log('[GOS]', msg); return; }
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.classList.remove('show'); }, 1800);
  }
  function starBadge(star) {
    var c = STAR_COLOR[star] || '#888';
    return '<span class="pve-star" style="color:' + c + ';border-color:' + c + '">' + (star || 4) + '★</span>';
  }

  /* ============================================================
     入口 / 屏幕切换
     ============================================================ */
  var currentTab = 'stage';

  function goScreen(id) {
    if (typeof window.showScreen === 'function') {
      try { window.showScreen(id); return; } catch (e) {}
    }
    var screens = document.querySelectorAll('.screen');
    for (var i = 0; i < screens.length; i++) screens[i].classList.remove('active');
    var el = $(id);
    if (el) el.classList.add('active');
    try { if (typeof window.AudioSystem !== 'undefined') window.AudioSystem.play('click'); } catch (e) {}
  }

  // v33.88 顶层模式导航 + 兼容旧入口：showPlayModeSelect 仍指向 PVP 中心
  window.showRootModeSelect = function () { goScreen('main-menu'); };
  window.showPvpMode = function () { goScreen('playmode-select'); };
  window.showPveMode = function () { goScreen('pve-home'); };
  window.showPlayModeSelect = function () { goScreen('playmode-select'); };

  /* ---------- v33.53 危机合约界面 ---------- */
  var lastContractRun = null;
  function contractWalletUI() {
    var s = state();
    var e1 = $('contract-emeralds'), e2 = $('contract-diamonds');
    if (e1) e1.textContent = s.emeralds || 0;
    if (e2) e2.textContent = s.diamonds || 0;
  }
  function contractEnter() {
    load();
    contractWalletUI();
    goScreen('contract-home');
    renderContract();
  }
  function contractExit() {
    closeModal();
    // v33.88 危机合约属于 PVE，退出回 PVE 中心
    goScreen('pve-home');
  }
  function contractToggle(group, id) {
    var list = group === 'tags' ? CONTRACT_TAGS : CONTRACT_LIMITS;
    var def = list.find(function (d) { return d.id === id; });
    if (!def) return;
    var cur = contractPick[group][id] || 0;
    var next = cur + 1;
    if (next > def.max) next = 0;
    if (next === 0) delete contractPick[group][id];
    else contractPick[group][id] = next;
    renderContract();
  }
  function contractReset() {
    contractPick = { tags: {}, limits: {} };
    renderContract();
  }
  function contractCard(def, group) {
    var lv = contractPick[group][def.id] || 0;
    var lvTxt = def.max > 1 ? (lv ? ' Lv.' + lv : '') : '';
    return '<button class="contract-pick' + (lv ? ' active' : '') + '" onclick="PVE.contractToggle(\'' + group + '\',\'' + def.id + '\')">' +
      '<span class="cp-icon">' + def.icon + '</span>' +
      '<span class="cp-name">' + esc(def.name) + lvTxt + '</span>' +
      '<span class="cp-desc">' + esc(def.desc) + '</span>' +
      (def.max > 1 ? '<span class="cp-lv">' + (lv ? lv + '/' + def.max : '未选择') + '</span>' : '<span class="cp-lv">' + (lv ? '已选择' : '未选择') + '</span>') +
      '</button>';
  }
  function renderContract() {
    var box = $('contract-content');
    if (!box) return;
    var s = state();
    var c = s.contract || { clears: 0, best: 0, badgeSpecial: false, badgePlated: false };
    var cnt = contractCount();
    var rw = contractReward(cnt, true);
    var waves = CONTRACT_WAVES.map(function (w, i) {
      var detail = w.enemies.map(function (e) {
        var d = MONSTER_DEFS[e.kind] || {};
        return (d.icon || '👹') + (d.name || e.kind) + '×' + e.count + (e.bossHpFloor ? '(10000血)' : '');
      }).join('　');
      return '<div class="contract-wave"><b>' + esc(w.label) + '</b><span>' + esc(detail) + '</span></div>';
    }).join('');
    var tagHtml = CONTRACT_TAGS.map(function (d) { return contractCard(d, 'tags'); }).join('');
    var limitHtml = CONTRACT_LIMITS.map(function (d) { return contractCard(d, 'limits'); }).join('');
    var badge = cnt >= 10 ? '🥇 镀层成就章' : (cnt >= 5 ? '🥈 特殊成就章' : '⚪ 暂无成就章（选满5/10条解锁）');
    box.innerHTML =
      '<div class="contract-top">' +
        '<div class="contract-stat">通关次数 <b>' + (c.clears || 0) + '</b></div>' +
        '<div class="contract-stat">最高选择 <b>' + (c.best || 0) + '</b> 条</div>' +
        '<div class="contract-stat">' + (c.badgePlated ? '🥇' : (c.badgeSpecial ? '🥈' : '·')) + ' 已获成就章</div>' +
      '</div>' +
      '<div class="contract-section"><h3>⚔️ 三波挑战（固定困难难度）</h3>' + waves + '</div>' +
      '<div class="contract-section"><h3>👹 敌方标签（' + Object.keys(contractPick.tags).length + '/9）</h3><div class="contract-grid">' + tagHtml + '</div></div>' +
      '<div class="contract-section"><h3>⛓️ 我方限制（' + Object.keys(contractPick.limits).length + '/7）</h3><div class="contract-grid">' + limitHtml + '</div></div>' +
      '<div class="contract-summary">' +
        '<div class="cs-count">已选择 <b>' + cnt + '</b> 条　' + badge + '</div>' +
        '<div class="cs-reward">预计通关奖励：💚 ' + rw.emerald + '　💎 ' + rw.diamond + '　🧪 ' + rw.exp + '</div>' +
        '<div class="cs-actions"><button class="contract-btn ghost" onclick="PVE.contractReset()">清空选择</button>' +
        '<button class="contract-btn main" onclick="PVE.contractStart()">⚠️ 开始挑战</button></div>' +
      '</div>';
  }
  function contractStart() {
    var cnt = contractCount();
    if (cnt <= 0) { toast('请至少选择 1 条标签或限制'); return; }
    if (!teamChars().filter(Boolean).length) { toast('请先在 GOS 队伍页配置出战角色'); return; }
    var fakeStage = { id: 'contract_restart', name: '危机合约：重启测试', enemies: [{ id: 'zombie', count: 1 }], map: 'random' };
    var payload;
    try { payload = buildStagePayload(fakeStage); }
    catch (e) { console.error('[危机合约出战构造失败]', e); toast('出战准备失败，请重试'); return; }
    payload.difficulty = 'hard';
    payload.contract = {
      id: 'contract_restart', name: '危机合约：重启测试',
      tags: JSON.parse(JSON.stringify(contractPick.tags)),
      limits: JSON.parse(JSON.stringify(contractPick.limits))
    };
    lastContractRun = { count: cnt, tags: payload.contract.tags, limits: payload.contract.limits };
    var s = state();
    s.contract.runs = (s.contract.runs || 0) + 1;
    save();
    window.startPveBattle(payload);
  }
  function contractOnBattleEnd(win, info) {
    info = info || {};
    var ct = state().contract;
    var run = lastContractRun || { count: 0 };
    // 服务端结算优先（含波次进度），前端出战记录兜底
    var sv = info.contract || {};
    var cnt = (typeof sv.count === 'number' && sv.count > 0) ? sv.count : run.count;
    var rw = contractReward(cnt, win);
    var newSpecial = false, newPlated = false;
    if (win) {
      ct.clears = (ct.clears || 0) + 1;
      ct.best = Math.max(ct.best || 0, cnt);
      if (cnt >= 5 && !ct.badgeSpecial) { ct.badgeSpecial = true; newSpecial = true; }
      if (cnt >= 10 && !ct.badgePlated) { ct.badgePlated = true; newPlated = true; }
      state().emeralds = (state().emeralds || 0) + rw.emerald;
      state().diamonds = (state().diamonds || 0) + rw.diamond;
      addExp(rw.exp);
      save();
    } else {
      save();
    }
    contractWalletUI();
    var badgeTxt = newPlated ? '🥇 解锁【镀层成就章】！' : (newSpecial ? '🥈 解锁【特殊成就章】！' : '');
    var html = '<div class="pve-win-box' + (win ? '' : ' lose') + '">' +
      '<div class="pve-win-title">' + (win ? '🏆 危机合约通关！' : '💀 挑战失败') + '</div>' +
      '<div class="pve-win-sub">重启测试 · 已选 ' + cnt + ' 条标签/限制 · 三波全清</div>' +
      '<div class="pve-win-statline">伤害 ' + (info.damage || 0) + '　击杀 ' + (info.kills || 0) + '</div>' +
      (badgeTxt ? '<div class="pve-hell-unlock">' + badgeTxt + '</div>' : '') +
      (win ? '<div class="pve-win-exp">💚 +' + rw.emerald + '　💎 +' + rw.diamond + '　🧪 +' + rw.exp + '</div>' : '') +
      '<div class="pve-win-btns">' +
        '<button class="pve-win-btn" onclick="PVE.closeModal();PVE.contractEnter()">返回合约</button>' +
        '<button class="pve-win-btn primary" onclick="PVE.closeModal();PVE.contractStartAgain()">再次挑战</button>' +
      '</div></div>';
    openModal(html);
  }
  function contractStartAgain() {
    contractEnter();
  }

  function enter() {
    load();
    try { if (window.__lockBattleLandscape) window.__lockBattleLandscape(false); } catch (e) {}
    goScreen('gos-home');
    tab(currentTab || 'stage');
    if (document.body.classList.contains('portrait-mode')) document.body.classList.remove('portrait-mode');
    setTimeout(checkWelcomeGift, 260);
  }

  function exit() {
    // v33.88 PVE 退出回 PVE 中心，保持模式独立
    goScreen('pve-home');
    try { if (typeof window.updateGemDisplay === 'function') window.updateGemDisplay(); } catch (e) {}
  }

  function tab(name) {
    currentTab = name;
    var ids = ['stage', 'team', 'char', 'dex', 'gacha'];
    ids.forEach(function (t) {
      var box = $('pve-tab-' + t);
      if (box) box.classList.toggle('active', t === name);
    });
    var navs = document.querySelectorAll('.pve-nav button');
    for (var i = 0; i < navs.length; i++) {
      navs[i].classList.toggle('active', navs[i].getAttribute('data-tab') === name);
    }
    if (name === 'stage') renderStages();
    else if (name === 'team') renderTeam();
    else if (name === 'char') renderChars();
    else if (name === 'dex') renderDex();
    else if (name === 'gacha') renderGacha();
    updateWalletUI();
  }

  function updateWalletUI() {
    var s = state();
    var e1 = $('pve-emeralds');
    if (e1) e1.textContent = s.emeralds;
    var e2 = $('pve-diamonds');
    if (e2) e2.textContent = s.diamonds;
    var e3 = $('pve-exp');
    if (e3) e3.textContent = s.exp || 0;
  }
  var updateDiamondUI = updateWalletUI;

  /* ============================================================
     上线礼包：十连共鸣
     ============================================================ */
  function checkWelcomeGift() {
    var s = state();
    if (!s.giftTen) return;
    var html = '<div class="pve-gift-box">' +
      '<div class="pve-gift-glow"></div>' +
      '<div class="pve-gift-title">🎁 上线好礼</div>' +
      '<div class="pve-gift-sub">欢迎来到 GOS · 群星璀璨</div>' +
      '<div class="pve-gift-main"><span class="pve-gift-num">10</span><span class="pve-gift-unit">连共鸣</span></div>' +
      '<div class="pve-gift-desc">免费获得 10 次共鸣，角色与武器即在此刻与你建立联系<br>上线即赠 <b>100 经验</b>（已入账，可用于角色与武器升级）</div>' +
      '<button class="pve-btn pve-btn-primary pve-gift-btn" onclick="PVE.claimGiftTen()">立即领取</button>' +
      '</div>';
    openModal(html);
  }

  function claimGiftTen() {
    var s = state();
    if (!s.giftTen) { closeModal(); return; }
    s.giftTen = 0;
    save();
    var r = pull('normal', 10, { free: true });
    if (!r.ok) { closeModal(); return; }
    // v32.68 上线好礼也是普通十连：先播前置动画再进 CG
    playGachaIntroVideo('normal', 10, function () {
      playGachaCinematic(r.results, 'normal', function () {
        showPullResult(r.results, 'normal', '上线好礼 · 十连共鸣');
        updateWalletUI();
        if (currentTab === 'gacha') renderGacha();
      });
    });
  }

  /* ============================================================
     v32.58 兑换码（GOS 专属，与 PVP 的兑换码互不影响）
     ============================================================ */
  var REDEEM_CODES = {
    'GOS群星璀璨': { emeralds: 676767, label: 'GOS 群星璀璨 · 启航礼' },
    // v32.88 100 抽兑换码：赠送 100 次普通共鸣（不花绿宝石，抽卡页自动优先消耗）
    '李蝶100米': { pulls: 100, label: '李蝶100米 · 100 连共鸣' },
    // v33.62 蛇刃Him 专属兑换码（PVE 角色入库）
    'qwert': { char: 'snake_him', label: '蛇刃Him · 角色解锁' }
  };

  // 归一化：去所有空白（含全角空格）+ 转小写，容忍「GOS 群星璀璨」「gos群星璀璨」等写法
  function normalizeCode(raw) {
    return String(raw == null ? '' : raw).replace(/[\s\u3000]+/g, '').toLowerCase();
  }

  function redeem(raw) {
    var code = normalizeCode(raw);
    if (!code) { toast('请输入兑换码'); return { ok: false, reason: 'empty' }; }
    var hitKey = null, def = null;
    for (var k in REDEEM_CODES) {
      if (normalizeCode(k) === code) { hitKey = k; def = REDEEM_CODES[k]; break; }
    }
    if (!def) { toast('兑换码无效，请检查后重试'); return { ok: false, reason: 'invalid' }; }
    var s = state();
    if (!Array.isArray(s.redeemed)) s.redeemed = [];
    if (s.redeemed.indexOf(hitKey) >= 0) { toast('该兑换码已经兑换过了'); return { ok: false, reason: 'used' }; }

    s.redeemed.push(hitKey);
    var gem = def.emeralds || 0, dia = def.diamonds || 0;
    var pulls = def.pulls || 0;
    s.emeralds += gem;
    s.diamonds += dia;
    if (pulls) {
      if (typeof s.freePulls !== 'number' || isNaN(s.freePulls)) s.freePulls = 0;
      s.freePulls += pulls;
    }
    // v33.62 角色类兑换码：直接写入 PVE 角色名册（重复则走觉醒/经验折算）
    var gotChar = null;
    if (def.char) {
      var cd = charDef(def.char);
      if (cd) gotChar = grantChar(cd, charBaseStar(cd));
    }
    save();
    updateWalletUI();
    if (currentTab === 'gacha') renderGacha();

    var rewardHtml = '';
    if (gem) rewardHtml += '<div class="pve-redeem-gain"><i class="ico-gem"></i><b>+' + gem.toLocaleString() + '</b><span>绿宝石</span></div>';
    if (dia) rewardHtml += '<div class="pve-redeem-gain"><i class="ico-dia"></i><b>+' + dia.toLocaleString() + '</b><span>钻石</span></div>';
    if (pulls) rewardHtml += '<div class="pve-redeem-gain"><i class="ico-pull"></i><b>+' + pulls + '</b><span>免费共鸣</span></div>';
    if (gotChar) rewardHtml += '<div class="pve-redeem-gain"><b>' + esc(gotChar.icon || '🎁') + ' ' + esc(gotChar.name || def.char) + '</b><span>角色入库</span></div>';
    openModal(
      '<div class="pve-redeem-result">' +
      '<div class="pve-modal-title">🎉 兑换成功</div>' +
      '<div class="pve-redeem-label">' + esc(def.label) + '</div>' +
      rewardHtml +
      '<button class="pve-btn pve-btn-primary pve-redeem-ok-btn" onclick="PVE.closeModal()">收下</button>' +
      '</div>'
    );
    try { if (typeof window.AudioSystem !== 'undefined') window.AudioSystem.play('purchase'); } catch (e) {}
    return { ok: true, emeralds: gem, diamonds: dia, pulls: pulls, freePulls: s.freePulls || 0, char: gotChar };
  }

  function openRedeem() {
    openModal(
      '<div class="pve-redeem-box">' +
      '<div class="pve-modal-title">🎟️ 兑换码</div>' +
      '<div class="pve-redeem-sub">输入兑换码领取奖励（绿宝石 / 钻石 / 免费共鸣次数 / 角色 · 每个码只能兑换一次）</div>' +
      '<input id="pve-redeem-input" class="pve-redeem-input" type="text" placeholder="请输入兑换码" autocomplete="off" spellcheck="false">' +
      '<div class="pve-redeem-actions">' +
      '<button class="pve-btn" onclick="PVE.closeModal()">取消</button>' +
      '<button class="pve-btn pve-btn-primary" onclick="PVE.doRedeem()">兑换</button>' +
      '</div></div>'
    );
    setTimeout(function () {
      var inp = $('pve-redeem-input');
      if (inp) { try { inp.focus({ preventScroll: true }); } catch (e) { inp.focus(); } }
    }, 60);
  }

  function doRedeem() {
    var inp = $('pve-redeem-input');
    var val = inp ? inp.value : '';
    var r = redeem(val);
    if (!r.ok && r.reason === 'empty' && inp) { try { inp.focus(); } catch (e) {} }
  }

  /* ============================================================
     v33.10 第二幕《村民王国》沉浸式过场 CG
     15 个镜头 / 5 幕，与第八章 5 个关卡一一对应：
     首次进入某关先播该幕 CG，再进原剧情对话；可随时在选关页重看完整版
     ============================================================ */
  function cg8Key(stageId) { return 'cg8_' + stageId; }

  function playStageCg(stageId, force, onDone) {
    var finish = function () { if (onDone) onDone(); };
    var st = stageById(stageId);
    if (!st || st.chapter !== 8 || !window.StoryCG || window.__gosSkipStory) { finish(); return; }
    var s = state(), key = cg8Key(st.id);
    if (!force && s.seenCinematic[key]) { finish(); return; }
    s.seenCinematic[key] = true;
    var showIntro = false;
    if (st.no === 1 && !s.seenCinematic.cg8_intro) { showIntro = true; s.seenCinematic.cg8_intro = true; }
    save();
    window.StoryCG.play({ act: st.no, intro: showIntro, bgmEnd: 'menu', onDone: finish });
  }

  function playChapterCg(onDone, bgmEnd) {
    if (!window.StoryCG) { toast('过场 CG 尚未就绪'); if (onDone) onDone(); return; }
    window.StoryCG.play({ intro: true, bgmEnd: bgmEnd || 'menu', onDone: onDone });
  }

  /* ============================================================
     v32.59 剧情演出（Undertale 风格：黑边 + 立绘 + 打字机）
     ============================================================ */
  var DLG = { lines: [], i: 0, typing: false, timer: null, onDone: null, root: null, full: '' };

  function dlgPlaySound(name) {
    try { if (typeof window.AudioSystem !== 'undefined') window.AudioSystem.play(name); } catch (e) {}
  }

  function runDialogue(key, onDone, opts) {
    opts = opts || {};
    var s = state();
    var lines = DIALOGUES[key];
    if (!lines || !lines.length) { if (onDone) onDone(); return; }
    if (!opts.force && s.seenDialog[key]) { if (onDone) onDone(); return; }
    s.seenDialog[key] = true; save();

    if (DLG.root && DLG.root.parentNode) DLG.root.parentNode.removeChild(DLG.root);
    var root = document.createElement('div');
    root.className = 'gos-dlg';
    root.innerHTML =
      '<div class="gos-dlg-atmos"></div>' +
      '<div class="gos-dlg-titlecard" id="gos-dlg-titlecard">' +
        '<div class="gos-dlg-titlecard-kicker" id="gos-dlg-titlecard-kicker"></div>' +
        '<div class="gos-dlg-titlecard-main" id="gos-dlg-titlecard-main"></div>' +
        '<div class="gos-dlg-titlecard-sub" id="gos-dlg-titlecard-sub"></div>' +
      '</div>' +
      '<div class="gos-dlg-flash" id="gos-dlg-flash"></div>' +
      '<div class="gos-dlg-letterbox top"></div>' +
      '<div class="gos-dlg-letterbox bottom"></div>' +
      '<div class="gos-dlg-stage">' +
        '<div class="gos-dlg-portrait" id="gos-dlg-portrait"><span id="gos-dlg-picon">🧙</span></div>' +
        '<div class="gos-dlg-box">' +
          '<div class="gos-dlg-name" id="gos-dlg-name"></div>' +
          '<div class="gos-dlg-text" id="gos-dlg-text"></div>' +
          '<div class="gos-dlg-next" id="gos-dlg-next">▼</div>' +
        '</div>' +
      '</div>' +
      '<button class="gos-dlg-skip" type="button">跳过 ▸▸</button>';
    document.body.appendChild(root);

    DLG.lines = lines; DLG.i = 0; DLG.onDone = onDone || null; DLG.root = root;

    root.addEventListener('click', function (e) {
      if (e.target && e.target.className === 'gos-dlg-skip') return;
      dlgAdvance();
    });
    var skipBtn = root.querySelector('.gos-dlg-skip');
    if (skipBtn) skipBtn.addEventListener('click', function (e) { e.stopPropagation(); dlgFinish(); });

    setTimeout(function () { dlgShow(0); }, 60);
  }

  function dlgShow(i) {
    if (!DLG.root) return;
    if (i >= DLG.lines.length) { dlgFinish(); return; }
    var ln = DLG.lines[i] || {};
    DLG.i = i;
    var root = DLG.root;
    var portrait = $('gos-dlg-portrait');
    var picon = $('gos-dlg-picon');
    var nameEl = $('gos-dlg-name');
    var textEl = $('gos-dlg-text');
    var nextEl = $('gos-dlg-next');
    if (!textEl) return;

    // v32.78 黑暗史诗演绎：情绪色调 / 场景 / 题词卡 / 全屏旁白 / 震屏 / 闪光
    var isTitle = !!ln.title;
    root.className = 'gos-dlg' +
      (ln.mood ? ' mood-' + ln.mood : '') + (ln.scene ? ' scene-' + ln.scene : '') +
      (isTitle ? ' titlecard-mode' : '') + (ln.epic && ln.narr ? ' epic-narr' : '') +
      (ln.narr ? ' narr' : '');
    var tcard = $('gos-dlg-titlecard');
    var tcMain = $('gos-dlg-titlecard-main');
    var tcSub = $('gos-dlg-titlecard-sub');
    var tcKick = $('gos-dlg-titlecard-kicker');
    if (isTitle && tcard) {
      if (tcKick) tcKick.textContent = '✦ 破 晓 编 年 史 ✦';
      if (tcSub) tcSub.textContent = ln.sub || '';
      if (tcMain) tcMain.textContent = '';
    }
    if (ln.shake) {
      root.classList.add('shake');
      setTimeout(function () { if (DLG.root === root) root.classList.remove('shake'); }, 620);
    }
    if (ln.flash) {
      var f = $('gos-dlg-flash');
      if (f) { f.classList.remove('on'); void f.offsetWidth; f.classList.add('on'); }
    }

    if (ln.narr) {
      if (portrait) portrait.style.display = 'none';
      if (nameEl) { nameEl.textContent = ''; nameEl.style.display = 'none'; }
    } else {
      if (portrait) {
        portrait.style.display = 'flex';
        // v32.63 说话人有角色贴图则用贴图立绘，否则回退 emoji
        var dimg = nameImgOf(ln.who);
        if (picon) {
          if (dimg) {
            picon.innerHTML = '<img class="gos-dlg-pimg" src="' + dimg + '" alt="">';
            portrait.classList.add('has-img');
          } else {
            picon.textContent = ln.icon || '💬';
            portrait.classList.remove('has-img');
          }
        }
      }
      if (nameEl) {
        nameEl.textContent = ln.who || '';
        nameEl.style.display = 'block';
        nameEl.style.color = ln.color || '#ffd479';
      }
    }
    if (nextEl) nextEl.style.visibility = 'hidden';

    DLG.full = String(isTitle ? (ln.title || '') : (ln.text || ''));
    DLG.typing = true;
    var n = 0;
    textEl.textContent = '';
    clearInterval(DLG.timer);
    var speed = ln.beat ? 58 : (ln.narr ? 34 : 24);
    DLG.timer = setInterval(function () {
      n += 1;
      var piece = DLG.full.slice(0, n);
      textEl.textContent = piece;
      if (isTitle && tcMain) tcMain.textContent = piece;
      if (n % 3 === 0) dlgPlaySound('click');
      if (n >= DLG.full.length) {
        clearInterval(DLG.timer);
        DLG.typing = false;
        if (nextEl) nextEl.style.visibility = 'visible';
      }
    }, speed);
  }

  function dlgAdvance() {
    var textEl = $('gos-dlg-text');
    if (DLG.typing) {
      // 打字中：立刻显示全文
      clearInterval(DLG.timer);
      DLG.typing = false;
      if (textEl) textEl.textContent = DLG.full;
      var nextEl = $('gos-dlg-next');
      if (nextEl) nextEl.style.visibility = 'visible';
      return;
    }
    dlgPlaySound('click');
    dlgShow(DLG.i + 1);
  }

  function dlgFinish() {
    clearInterval(DLG.timer);
    DLG.typing = false;
    var root = DLG.root;
    DLG.root = null;
    var cb = DLG.onDone;
    DLG.onDone = null;
    if (root) {
      root.classList.add('out');
      setTimeout(function () { if (root.parentNode) root.parentNode.removeChild(root); }, 240);
    }
    if (cb) setTimeout(cb, 60);
  }

  /* ---------- BOSS 登场 CG ---------- */
  function showBossCg(cg, onDone) {
    cg = cg || {};
    // v33.71 13-8 开战 Jump Scare：先播图8突脸 + 鬼叫，再进入 BOSS CG
    if (cg.jumpScare && typeof window.showJumpScare === 'function') {
      try {
        window.showJumpScare(cg.image, { duration: 1500, scream: true, label: '警告 · 高能预警' });
      } catch (e) {}
    }
    var root = document.createElement('div');
    root.className = 'gos-cg' + (cg.image ? ' has-art' : '');
    root.innerHTML =
      '<div class="gos-cg-bg"></div>' +
      (cg.image ? '<div class="gos-cg-art" style="background-image:url(' + esc(cg.image) + ')"></div>' : '') +
      '<div class="gos-cg-rays"></div>' +
      '<div class="gos-cg-icon">' + (cg.icon || '💀') + '</div>' +
      '<div class="gos-cg-body">' +
        '<div class="gos-cg-title">' + esc(cg.title || 'BOSS') + '</div>' +
        '<div class="gos-cg-name">' + esc(cg.name || '') + '</div>' +
        (cg.line ? '<div class="gos-cg-line">' + esc(cg.line) + '</div>' : '') +
      '</div>' +
      '<div class="gos-cg-start">⚔️ 点击应战</div>';
    document.body.appendChild(root);
    dlgPlaySound('explosion_sfx');
    var done = false;
    root.addEventListener('click', function () {
      if (done) return;
      done = true;
      root.classList.add('out');
      dlgPlaySound('click');
      setTimeout(function () { if (root.parentNode) root.parentNode.removeChild(root); if (onDone) onDone(); }, 320);
    });
  }

  /* ---------- 关卡 BOSS 血条（战斗中由 game.js 每次状态同步调用） ---------- */
  function syncBossBar(players) {
    if (!players || !players.length) {
      var old = $('gos-boss-bar');
      if (old) old.parentNode.removeChild(old);
      return;
    }
    var boss = null;
    for (var i = 0; i < players.length; i++) {
      var p = players[i];
      if (!p || !p.alive) continue;
      if (p.team === 1 && typeof p.characterId === 'string' && p.characterId.indexOf('mob_boss') === 0) { boss = p; break; }
    }
    var bar = $('gos-boss-bar');
    if (!boss) { if (bar) bar.parentNode.removeChild(bar); return; }

    var key = String(boss.characterId || '').replace('mob_boss_', 'boss_');
    var def = MONSTER_DEFS[key] || null;
    var pct = boss.maxHp ? Math.max(0, Math.min(100, boss.hp / boss.maxHp * 100)) : 0;

    // v33.90 每个 BOSS 独立血条风格：按 characterId 映射主题 class（配色/纹样/徽记/描边均不同）
    var themeCls = bossBarThemeClass(key);
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'gos-boss-bar';
      bar.className = 'gos-boss-bar';
      // v33.90 紧凑单行结构：徽记 + 名称/阶段 + 血条 + 数值，技能提示折叠到 title，不再占用地图空间
      bar.innerHTML = '<div class="gos-boss-emblem"></div>' +
        '<div class="gos-boss-body">' +
          '<div class="gos-boss-line"><span class="gos-boss-icon"></span>' +
            '<span class="gos-boss-name"></span><span class="gos-boss-tag">首领</span>' +
            '<span class="gos-boss-num"></span></div>' +
          '<div class="gos-boss-track"><i></i><span class="gos-boss-track-glint"></span></div>' +
        '</div>' +
        '<div class="gos-boss-skill"></div>';
      document.body.appendChild(bar);
    }
    // 清掉旧主题 class 后套用新主题，保持幂等
    Array.prototype.slice.call(bar.classList).forEach(function (c) {
      if (c.indexOf('bb-') === 0) bar.classList.remove(c);
    });
    if (themeCls) bar.classList.add(themeCls);
    bar.setAttribute('data-boss', key);
    var iconEl = bar.querySelector('.gos-boss-icon');
    var nameEl = bar.querySelector('.gos-boss-name');
    var fillEl = bar.querySelector('.gos-boss-track i');
    var numEl = bar.querySelector('.gos-boss-num');
    var skillEl = bar.querySelector('.gos-boss-skill');
    if (iconEl) iconEl.textContent = boss.characterIcon || (def ? def.icon : '👁️');
    if (nameEl) nameEl.textContent = boss.name || (def ? def.name : '首领');
    if (numEl) numEl.textContent = boss.hp + ' / ' + boss.maxHp;
    if (fillEl) {
      fillEl.style.width = pct + '%';
      // v33.90 血量渐变交给主题 CSS（--bb-*），此处只保留危急时的覆盖色
      if (pct < 30) fillEl.style.background = 'linear-gradient(90deg,#ff3b30,#ff9d3d,#fff0b0)';
      else fillEl.style.background = '';
    }
    if (skillEl) {
      var skills = (def && (def.skillHint || def.trait)) || '';
      skillEl.textContent = skills || '';
      if (skills) bar.title = (def ? def.name : '首领') + ' · ' + skills;
    }
    bar.classList.toggle('enraged', pct < 50);
  }

  // v33.90 BOSS 血条主题表：每个 BOSS 一种风格（配色 / 纹样 / 徽记）
  var BOSS_BAR_THEMES = {
    boss_golem: 'bb-iron', boss_magma: 'bb-magma', boss_screecher: 'bb-sonic',
    boss_warden: 'bb-warden', boss_ghast: 'bb-ghast', boss_wither: 'bb-wither',
    boss_shulker_titan: 'bb-shulker', boss_enderdragon: 'bb-dragon', boss_nameless: 'bb-quill',
    boss_pillager_chief: 'bb-pillager', boss_steward: 'bb-steward', boss_gold_crown: 'bb-crown',
    boss_lab_warden: 'bb-lab', boss_lab_specimen: 'bb-specimen', boss_silver_ii: 'bb-silver'
  };
  function bossBarThemeClass(key) { return BOSS_BAR_THEMES[key] || 'bb-default'; }

  /* ============================================================
     关卡列表
     ============================================================ */
  function renderStages() {
    var box = $('pve-tab-stage');
    if (!box) return;
    var s = state();
    var diff = difficulty();
    var lv = teamLevel();
    var hScale = hardMobScale(lv), eScale = hellMobScale(lv);
    var scale = diff === 'hell' ? eScale : hScale;
    var unlocked = hellUnlocked();
    var curAct = s.currentAct || 1;
    if (curAct !== 1 && curAct !== 2 && curAct !== 3) curAct = 1;
    var html = '<div class="pve-section-title">🌌 星门远征 <span class="pve-sub">通关奖励每关仅可领取一次 · 副本默认开放</span></div>';

    // ===== v33.13 幕选择：第一幕·星门重启 / 第二幕·村民王国 =====
    html += '<div class="pve-act-select">';
    ACTS.forEach(function (a) {
      var actStages = STAGES.filter(function (st) { return actOfChapter(st.chapter) === a.id && !isRepeatStage(st); });
      var actDone = actStages.filter(function (st) { return !!s.cleared[st.id]; }).length;
      html += '<button class="pve-act-card' + (curAct === a.id ? ' active' : '') + '" ' +
        'style="--act-accent:' + a.accent + '" onclick="PVE.setAct(' + a.id + ')">' +
        '<span class="pve-act-icon">' + a.icon + '</span>' +
        '<span class="pve-act-meta"><span class="pve-act-sub">' + esc(a.sub) + '</span>' +
        '<span class="pve-act-name">' + esc(a.name) + '</span>' +
        '<span class="pve-act-desc">' + esc(a.desc) + '</span></span>' +
        '<span class="pve-act-prog">' + actDone + '/' + actStages.length + '</span>' +
        '</button>';
    });
    html += '</div>';

    // v33.08 难度选择：地狱需先通关对应关卡的困难（按关卡解锁）
    html += '<div class="pve-difficulty-bar">' +
      '<span class="pve-diff-label">⚔️ 难度</span>' +
      '<button class="pve-diff-btn' + (diff === 'normal' ? ' active' : '') + '" onclick="PVE.setDifficulty(\'normal\')">🛡️ 普通</button>' +
      '<button class="pve-diff-btn hard' + (diff === 'hard' ? ' active' : '') + '" onclick="PVE.setDifficulty(\'hard\')">🔥 困难</button>' +
      '<button class="pve-diff-btn hell' + (diff === 'hell' ? ' active' : '') + (unlocked ? '' : ' locked') + '" onclick="PVE.setDifficulty(\'hell\')">' +
      (unlocked ? '💀 地狱' : '🔒 地狱') + '</button>' +
      '<span class="pve-diff-hint">' +
      (diff === 'hell'
        ? ('队伍平均 Lv.' + lv + '　怪物血量 ×' + eScale.toFixed(2) + '　BOSS 至少 ' + HELL_BOSS_HP_FLOOR + ' 血（仅已解锁关卡可出战）')
        : diff === 'hard'
          ? ('队伍平均 Lv.' + lv + '　怪物血量 ×' + (hScale * 2).toFixed(2) + '（翻倍×等级加成）· 所有关卡生效')
          : (unlocked ? '怪物按关卡原始强度出战' : '通关某关困难 → 仅解锁该关地狱')) +
      '</span></div>';
    // v32.78 黑暗史诗编年史入口
    html += '<div class="pve-chronicle-bar"><span class="pve-chronicle-label">📜 破晓编年史</span>' +
      CHRONICLE_ORDER.map(function (c) {
        return '<button class="pve-chronicle-btn" onclick="PVE.playChronicle(\'' + c.key + '\')">' +
          c.icon + ' ' + esc(c.name) + '</button>';
      }).join('') + '</div>';

    var STAGE_MAP_LABEL = { mine: '矿洞', deep: '深渊', nether: '下界', end: '末地', ancient: '远古遗迹', archive: '灰烬圣所',
      village_isles: '浮空群岛', village_ring: '环城水渠', village_crown: '破碎王座', lab: '地下实验室', random: '随机地图' };
    // v33.07 章节渲染抽成函数：主线连续编号、副本独立分区且不带章号
    var renderChapter = function (ch, chapterNoText, isDungeon) {
      var listAll = STAGES.filter(function (st) { return st.chapter === ch.id; });
      var doneCount = listAll.filter(function (st) { return !!s.cleared[st.id]; }).length;
      html += '<div class="pve-chapter' + (isDungeon ? ' is-dungeon' : '') + '">' +
        '<span class="pve-chapter-no">' + esc(chapterNoText) + '</span>' +
        '<span class="pve-chapter-name">' + esc(ch.name) + '</span>' +
        '<span class="pve-chapter-prog">' + doneCount + '/' + listAll.length + '</span></div>';
      if (ch.sub) html += '<div class="pve-chapter-sub">' + esc(ch.sub) + '</div>';
      // v33.10 第二幕：整幕沉浸式过场 CG 可随时完整回看
      if (ch.id === 8) html += '<div class="pve-chapter-cg"><button class="pve-cg-btn" onclick="PVE.playChapterCg()">🎬 完整过场 CG · 五幕连播</button></div>';

      if (!ch.open) {
        html += '<div class="pve-stage locked"><div class="pve-stage-icon">🔒</div>' +
          '<div class="pve-stage-main"><div class="pve-stage-name">尚未开放</div>' +
          '<div class="pve-stage-sub">新星域正在孕育…</div></div>' +
          '<div class="pve-stage-actions"><button class="pve-btn" disabled>敬请期待</button></div></div>';
        return;
      }

      listAll.forEach(function (st) {
        var unlocked = stageUnlocked(st.id);
        var cleared = !!s.cleared[st.id];
        var foes = st.enemies.map(function (g) {
          var d = MONSTER_DEFS[g.id];
          return (d ? d.icon + d.name : g.id) + '×' + g.count;
        }).join(' · ');
        var isBoss = !!st.boss, isMini = !!st.miniBoss;
        var cls = 'pve-stage' + (unlocked ? '' : ' locked') + (cleared && !isRepeatStage(st) ? ' cleared' : '') +
          (isBoss ? ' is-boss' : (isMini ? ' is-miniboss' : '')) + (isRepeatStage(st) ? ' is-repeat' : '') +
          (st.expDungeon ? ' is-exp' : '') + (diff === 'hard' ? ' is-hard' : '') + (diff === 'hell' ? ' is-hell' : '');

        var rewardChips = '';
        if (st.expDungeon) {
          // v32.78 经验副本：击杀 / 通关经验 + 高强度标记
          rewardChips += '<span class="pve-reward-tag exp">🧪 每击杀 +' + (st.expPerKill || 10) + ' 经验</span>';
          rewardChips += '<span class="pve-reward-tag exp">🏆 通关 +' + (st.expClear || 20) + ' 经验</span>';
          rewardChips += '<span class="pve-hard-tag">💀 高强度</span>';
          rewardChips += '<span class="pve-repeat-tag">🔁 可重复 · 默认开放</span>';
        }
        // v33.15 材料展示独立于经验副本：11-1 经验副本也带金锭/钻石/模板/铁锭掉落
        if (st.matDrops) {
          for (var mk in st.matDrops) {
            var md = MAT_DEFS[mk] || { icon: '❔', name: mk };
            rewardChips += '<span class="pve-reward-tag mat">' + md.icon + ' ' + esc(md.name) + ' ×' + st.matDrops[mk] + '</span>';
          }
          if (!st.expDungeon) rewardChips += '<span class="pve-repeat-tag">🔁 可重复</span>';
        }
        if (!st.expDungeon && !st.matDrops && cleared) {
          rewardChips = '<span class="pve-claimed">✅ 奖励已领取</span>';
        } else {
          if (st.reward.emerald) rewardChips += '<span class="pve-reward-tag emerald">绿宝石 ' + st.reward.emerald + '</span>';
          if (st.reward.diamond) rewardChips += '<span class="pve-reward-tag diamond">钻石 ' + st.reward.diamond + '</span>';
          if (st.reward.gear && GEAR_DEFS[st.reward.gear]) rewardChips += '<span class="pve-reward-tag gear">' + GEAR_DEFS[st.reward.gear].icon + ' ' + esc(GEAR_DEFS[st.reward.gear].name) + '</span>';
          if (st.reward.weapon && WEAPON_DEFS[st.reward.weapon]) rewardChips += '<span class="pve-reward-tag weapon">' + WEAPON_DEFS[st.reward.weapon].icon + ' ' + esc(WEAPON_DEFS[st.reward.weapon].name) + '</span>';
          // v34.08 饰品掉率随难度：普通15% / 困难50% / 地狱必出+概率2件
          var _accRate = ACC_DROP_RATE[difficulty()] || ACC_DROP_RATE.normal;
          var _accTip = difficulty() === 'hell' ? '必出·概率2件' : Math.round(_accRate * 100) + '%';
          rewardChips += '<span class="pve-reward-tag acc">💎 饰品 ' + _accTip + '</span>';
        }

        html += '<div class="' + cls + '">' +
          '<div class="pve-stage-icon">' + (unlocked ? st.icon : '🔒') + '</div>' +
          '<div class="pve-stage-main">' +
          '<div class="pve-stage-name">第' + st.no + '关 · ' + esc(st.name) +
          (isBoss ? '<span class="pve-boss-tag final">章末首领</span>' : (isMini ? '<span class="pve-boss-tag mini">小首领</span>' : '')) +
          (diff === 'hard' ? '<span class="pve-diff-tag">🔥 困难 ×' + (scale * 2).toFixed(2) + '</span>' : '') +
          (diff === 'hell' ? '<span class="pve-diff-tag hell">💀 地狱 ×' + scale.toFixed(2) + (isBoss || isMini ? ' · ≥' + HELL_BOSS_HP_FLOOR + '血' : '') + '</span>' : '') +
          (hellUnlocked(st.id) ? '<span class="pve-diff-tag hell">💀 本关地狱已解锁</span>' : '') +
          '</div>' +
          '<div class="pve-stage-sub">' + esc(foes) + '</div>' +
          (st.map && STAGE_MAP_LABEL[st.map] ? '<div class="pve-stage-map">🗺️ ' + esc(STAGE_MAP_LABEL[st.map]) + '</div>' : '') +
          '<div class="pve-stage-goal">🎯 ' + esc(st.goal) + '</div>' +
          renderStageTaskBrief(st) +
          '<div class="pve-stage-reward">' + rewardChips + '</div>' +
          '</div>' +
          '<div class="pve-stage-actions">' +
          (unlocked
            ? '<button class="pve-btn pve-btn-primary" onclick="PVE.startStage(\'' + st.id + '\')">' + (diff === 'hell' && !hellUnlocked(st.id) ? '🔒 地狱未解锁' : '出战') + '</button>'
            : '<button class="pve-btn" disabled>未解锁</button>') +
          (unlocked && st.expDungeon !== true && st.matDrops == null && hellUnlocked(st.id)
            ? '<button class="pve-mini-btn" onclick="PVE.setDifficulty(\'hell\',\'' + st.id + '\')">💀 切本关地狱</button>' : '') +
          (st.pre ? '<button class="pve-mini-btn" onclick="PVE.replayStory(\'' + st.id + '\')">📖 剧情</button>' : '') +
          (st.chapter === 8 ? '<button class="pve-mini-btn pve-cg-mini" onclick="PVE.replayStageCg(\'' + st.id + '\')">🎬 本幕 CG</button>' : '') +
          '</div></div>';
      });
    };

    // ① 主线章节：按当前幕过滤，幕内连续编号（副本不占章号）
    var actMain = mainChapters(curAct);
    html += '<div class="pve-section-title pve-mainline-title">📖 ' + esc(actById(curAct).name) + ' · 主线 <span class="pve-sub">剧情推进 · 逐章解锁</span></div>';
    actMain.forEach(function (ch, i) { renderChapter(ch, '第 ' + (i + 1) + ' 章', false); });

    // ② 副本挑战：按当前幕过滤，材料 / 经验副本独立分区，不计入主线
    var actDungeon = dungeonChapters(curAct);
    if (actDungeon.length) {
      html += '<div class="pve-section-title pve-dungeon-title">🔁 副本挑战 <span class="pve-sub">不计入主线章节 · 默认开放 · 可重复</span></div>';
      actDungeon.forEach(function (ch) { renderChapter(ch, '副本', true); });
    }

    if (!teamChars().filter(Boolean).length) {
      html += '<div class="pve-hint-warn">⚠️ 队伍为空，请先到「队伍」页配置至少 1 名角色</div>';
    }
    var dex = dexCount();
    html += '<div class="pve-tip">📖 图鉴进度 ' + dex.got + ' / ' + dex.total + '　·　首次遭遇的怪物会自动收录到图鉴</div>';
    box.innerHTML = html;
  }

  // v32.78 破晓编年史：任意篇章可反复回看（force 跳过 seenDialog 检查）
  function playChronicle(key) {
    var lines = EPIC_CHRONICLE[key];
    if (!lines || !lines.length) { toast('该篇章尚未写就'); return; }
    closeModal();
    runDialogue(key, function () { toast('编年史合上了'); }, { force: true });
  }

  // 重看剧情（不消耗、不重复记录）
  function replayStory(stageId) {
    var st = stageById(stageId);
    if (!st || !st.pre) return;
    var s = state();
    var lines = [];
    (DIALOGUES[st.pre] || []).forEach(function (l) { lines.push(l); });
    var finish = function () { toast('剧情回放结束'); };
    runDialogue(st.pre, function () {
      if (s.cleared[st.id] && st.post) runDialogue(st.post, finish, { force: true });
      else finish();
    }, { force: true });
  }

  /* ============================================================
     队伍编成（站位 = 队伍槽位顺序，1 最前）
     ============================================================ */
  var RANK_NAME = ['前排', '次位', '后位', '末位'];

  /* ============================================================
     v33.83 PVE 位置天赋系统
     · 4 个上场位（前排/次位/后位/末位）各自独立天赋，互不影响
     · 站在某位置上的角色，获得"该位置"的天赋加成（天赋绑定位置，不绑定角色）
     · 每条天赋 0-5 级，消耗经验池 exp，消耗递增 20/35/50/65/80
     · 分支：锋锐(攻击) / 坚壁(生命) / 重甲(护甲) / 洞察(暴击)
     ============================================================ */
  var TALENT_DEFS = [
    { id: 'atk', name: '锋锐', icon: '⚔️', desc: '每级 该位置角色造成的伤害 +4%（作用于普攻/技能/持续伤害）', per: 0.04, max: 5 },
    { id: 'hp', name: '坚壁', icon: '❤️', desc: '每级 该位置角色最大生命 +6%', per: 0.06, max: 5 },
    { id: 'armor', name: '重甲', icon: '🛡️', desc: '每级 该位置角色护甲 +2', per: 2, max: 5 },
    { id: 'crit', name: '洞察', icon: '🎯', desc: '每级 该位置角色暴击率 +3%', per: 0.03, max: 5 }
  ];
  function talentCost(lv) { return 20 + lv * 15; } // 当前等级升下一级的消耗：20/35/50/65/80
  function emptySlotTalent() { return { atk: 0, hp: 0, armor: 0, crit: 0 }; }
  function ensureTalents(s) {
    if (!Array.isArray(s.talents) || s.talents.length !== 4) s.talents = [emptySlotTalent(), emptySlotTalent(), emptySlotTalent(), emptySlotTalent()];
    for (var i = 0; i < 4; i++) {
      if (!s.talents[i] || typeof s.talents[i] !== 'object') s.talents[i] = emptySlotTalent();
      TALENT_DEFS.forEach(function (d) {
        if (typeof s.talents[i][d.id] !== 'number' || s.talents[i][d.id] < 0) s.talents[i][d.id] = 0;
        if (s.talents[i][d.id] > d.max) s.talents[i][d.id] = d.max;
      });
    }
    return s.talents;
  }
  // 计算某位置的天赋加成（服务端据此注入战斗面板）
  function talentBonusOfSlot(slot) {
    var s = state();
    var t = (s.talents && s.talents[slot]) || emptySlotTalent();
    return {
      atkMul: 1 + (t.atk || 0) * 0.04,
      hpMul: 1 + (t.hp || 0) * 0.06,
      armorAdd: (t.armor || 0) * 2,
      critAdd: (t.crit || 0) * 0.03
    };
  }
  function addTalentPoint(slot, branchId) {
    var s = state();
    if (slot < 0 || slot > 3) return { ok: false, err: '无效位置' };
    var def = null;
    TALENT_DEFS.forEach(function (d) { if (d.id === branchId) def = d; });
    if (!def) return { ok: false, err: '无效天赋分支' };
    ensureTalents(s);
    var lv = s.talents[slot][branchId] || 0;
    if (lv >= def.max) return { ok: false, err: '该天赋已满级' };
    var cost = talentCost(lv);
    if ((s.exp || 0) < cost) return { ok: false, err: '经验不足（需 ' + cost + '）' };
    s.exp -= cost;
    s.talents[slot][branchId] = lv + 1;
    save();
    return { ok: true, lv: lv + 1, cost: cost };
  }
  function resetSlotTalent(slot) {
    var s = state();
    if (slot < 0 || slot > 3) return { ok: false, err: '无效位置' };
    ensureTalents(s);
    var refund = 0;
    TALENT_DEFS.forEach(function (d) {
      var lv = s.talents[slot][d.id] || 0;
      for (var i = 0; i < lv; i++) refund += talentCost(i);
    });
    s.talents[slot] = emptySlotTalent();
    s.exp = (s.exp || 0) + refund; // 洗点全额返还经验
    save();
    return { ok: true, refund: refund };
  }

  function renderTeam() {
    var box = $('pve-tab-team');
    if (!box) return;
    var s = state();
    var team = teamChars();
    ensureTalents(s);
    var html = '<div class="pve-section-title">👥 出战队伍 <span class="pve-sub">最多 4 人，点击槽位选人</span></div>';
    html += '<div class="pve-talent-intro">✨ <b>位置天赋</b>：4 个上场位各有独立天赋，站上去的角色即可获得该位加成（消耗经验加点，洗点全额返还）。</div>';
    html += '<div class="pve-team-grid">';
    for (var i = 0; i < 4; i++) {
      var cid = team[i];
      var rankTag = '<span class="pve-rank-tag">' + (i + 1) + ' · ' + RANK_NAME[i] + '</span>';
      var t = s.talents[i];
      var tLvSum = (t.atk || 0) + (t.hp || 0) + (t.armor || 0) + (t.crit || 0);
      var tSummary = '⚔️' + t.atk + ' ❤️' + t.hp + ' 🛡️' + t.armor + ' 🎯' + t.crit;
      var talentBtn = '<button class="pve-slot-talent-btn' + (tLvSum ? ' active' : '') + '" onclick="event.stopPropagation();PVE.openSlotTalent(' + i + ')">' +
        '✨ 天赋 ' + (tLvSum ? 'Lv.' + tLvSum : '加点') + '</button>' +
        '<div class="pve-slot-talent-sum">' + tSummary + '</div>';
      if (cid) {
        var d = charDef(cid);
        var r = s.roster[cid];
        var timg = charImgOf(cid);
        html += '<div class="pve-team-slot filled" onclick="PVE.openTeamPicker(' + i + ')">' +
          rankTag +
          '<div class="pve-team-avatar">' + (timg ? '<img class="pve-char-img" src="' + timg + '" alt="">' : (d ? d.icon : '❓')) + '</div>' +
          '<div class="pve-team-name">' + esc(d ? d.name : cid) + '</div>' +
          '<div class="pve-team-meta">' + starBadge(r.star) + ' 战力 ' + power(cid) + '</div>' +
          talentBtn +
          '<button class="pve-mini-btn" onclick="event.stopPropagation();PVE.setSlot(' + i + ',null)">移出</button>' +
          '</div>';
      } else {
        html += '<div class="pve-team-slot" onclick="PVE.openTeamPicker(' + i + ')">' +
          rankTag +
          '<div class="pve-team-avatar empty">＋</div><div class="pve-team-name">空位</div>' +
          '<div class="pve-team-meta">点击选择角色</div>' +
          talentBtn +
          '</div>';
      }
    }
    html += '</div>';
    var totalPower = team.filter(Boolean).reduce(function (a, c) { return a + power(c); }, 0);
    html += '<div class="pve-team-total">队伍总战力 <b>' + totalPower + '</b></div>';
    // v32.96/v32.98 自定义开局站位入口：v32.98 支持为小队全部成员分别指定位置
    var dpos = (typeof window !== 'undefined' && window.__getState && window.__getState().deployPos);
    var dtp = (typeof window !== 'undefined' && window.__getDeployTeamPos && window.__getDeployTeamPos()) || [];
    var dset = dtp.filter(Boolean).length;
    var dlabel = dset > 1 ? (dset + ' 人已设位') : (dpos ? ('(' + dpos.x + ',' + dpos.y + ')') : '默认');
    html += '<button class="pve-deploy-btn" onclick="openDeployPanel()">🎯 开局站位：<b>' + dlabel + '</b> · 点击调整</button>';
    html += '<div class="pve-tip">站位说明：点击「开局站位」可为小队每一位成员分别指定棋盘下方 2 行的初始位置（不设则按队伍槽位自动排布）。' +
      '星级越高伤害越高（4★ +20% / 5★ +35% / 6★ +50%）。</div>';
    box.innerHTML = html;
  }

  function openTeamPicker(slot) {
    var s = state();
    var ids = Object.keys(s.roster);
    if (!ids.length) { toast('还没有角色，先去共鸣吧'); return; }
    var html = '<div class="pve-modal-title">选择角色 → ' + (slot + 1) + ' 号位（' + RANK_NAME[slot] + '）</div><div class="pve-pick-grid">';
    ids.forEach(function (cid) {
      var d = charDef(cid);
      var r = s.roster[cid];
      var inTeam = s.team.indexOf(cid) !== -1;
      var pimg = charImgOf(cid);
      html += '<div class="pve-pick-card' + (inTeam ? ' in-team' : '') + '" onclick="PVE.setSlot(' + slot + ',\'' + cid + '\')">' +
        '<div class="pve-pick-icon">' + (pimg ? '<img class="pve-char-img" src="' + pimg + '" alt="">' : (d ? d.icon : '❓')) + '</div>' +
        '<div class="pve-pick-name">' + esc(d ? d.name : cid) + '</div>' +
        '<div class="pve-pick-meta">' + starBadge(r.star) + ' 战力 ' + power(cid) + '</div>' +
        (inTeam ? '<div class="pve-pick-flag">已在队伍</div>' : '') +
        '</div>';
    });
    html += '</div>';
    openModal(html);
  }

  function setSlot(slot, charId) {
    setTeamSlot(slot, charId);
    closeModal();
    renderTeam();
    toast(charId ? '已加入队伍' : '已移出队伍');
  }

  // v33.83 位置天赋面板：4 个上场位独立加点
  function openSlotTalent(slot) {
    var s = state();
    ensureTalents(s);
    var cid = teamChars()[slot];
    var who = cid ? esc((charDef(cid) || {}).name || cid) : '空位（下一个站上来的角色生效）';
    var t = s.talents[slot];
    var html = '<div class="pve-modal-title">✨ ' + (slot + 1) + ' 号位 · ' + RANK_NAME[slot] + ' 天赋</div>';
    html += '<div class="pve-talent-who">当前位置：<b>' + who + '</b>　经验 <b>🧪' + (s.exp || 0) + '</b></div>';
    html += '<div class="pve-talent-desc">该位置的加成只作用于站在这里的角色；换人不动天赋，天赋绑定位置。</div>';
    html += '<div class="pve-talent-list">';
    TALENT_DEFS.forEach(function (d) {
      var lv = t[d.id] || 0;
      var full = lv >= d.max;
      var cost = full ? 0 : talentCost(lv);
      var pips = '';
      for (var k = 0; k < d.max; k++) pips += '<i class="' + (k < lv ? 'on' : '') + '"></i>';
      html += '<div class="pve-talent-row">' +
        '<div class="pve-talent-head"><span class="pve-talent-icon">' + d.icon + '</span>' +
        '<span class="pve-talent-name">' + d.name + '</span>' +
        '<span class="pve-talent-pips">' + pips + '</span>' +
        '<span class="pve-talent-lv">' + lv + '/' + d.max + '</span></div>' +
        '<div class="pve-talent-desc2">' + d.desc + '</div>' +
        '<button class="pve-talent-add" ' + (full ? 'disabled' : '') +
        ' onclick="PVE.talentAdd(' + slot + ',\'' + d.id + '\')">' +
        (full ? '已满级' : '加点 🧪' + cost) + '</button>' +
        '</div>';
    });
    html += '</div>';
    var refund = 0;
    TALENT_DEFS.forEach(function (d) { for (var i = 0; i < (t[d.id] || 0); i++) refund += talentCost(i); });
    html += '<button class="pve-talent-reset" onclick="PVE.talentReset(' + slot + ')"' + (refund ? '' : ' disabled') + '>↺ 洗点（返还 🧪' + refund + '）</button>';
    openModal(html);
  }

  function talentAdd(slot, branchId) {
    var res = addTalentPoint(slot, branchId);
    if (!res.ok) { toast(res.err); return; }
    try { if (typeof window.AudioSystem !== 'undefined') window.AudioSystem.play('purchase'); } catch (e) {}
    openSlotTalent(slot); // 刷新面板
    renderTeam();
    updateWalletUI();
    toast('✨ ' + RANK_NAME[slot] + ' 天赋 +1（消耗 🧪' + res.cost + '）');
  }

  function talentReset(slot) {
    var res = resetSlotTalent(slot);
    if (!res.ok) { toast(res.err); return; }
    openSlotTalent(slot);
    renderTeam();
    updateWalletUI();
    toast('↺ 已洗点，返还 🧪' + res.refund);
  }

  /* ============================================================
     角色养成
     ============================================================ */
  function renderChars() {
    var box = $('pve-tab-char');
    if (!box) return;
    var s = state();
    var ids = Object.keys(s.roster);
    var wCount = 0;
    for (var wId in s.weapons) wCount++;
    var html = '<div class="pve-section-title">🎭 星域角色 <span class="pve-sub">共 ' + ids.length + ' 名</span></div>';
    html += '<div class="pve-warehouse-row">' +
      '<span class="pve-warehouse-info">⚔️ 武器仓库 <b>' + wCount + '</b> 件</span>' +
      // v33.55 仓库：查看全部武器/护甲并就地升级、精锻、突破
      '<button class="pve-mini-btn pve-wh-open" onclick="PVE.openWarehouse()">📦 仓库</button>' +
      '<button class="pve-mini-btn pve-sell-btn" onclick="PVE.sellWeaponsModal()">💰 一键出售 3/4★ 武器护甲</button>' +
      '</div>';
    if (!ids.length) {
      html += '<div class="pve-empty">还没有角色，去「共鸣」招募伙伴吧</div>';
      box.innerHTML = html;
      return;
    }
    html += '<div class="pve-char-grid">';
    ids.forEach(function (cid) {
      var d = charDef(cid);
      var r = s.roster[cid];
      var w = weaponById(r.weapon);
      var g = gearDef(r.gear);
      // v32.65 角色卡用角色贴图，无贴图回退 emoji
      var cimg = charImgOf(cid);
      var iconHtml = cimg ? '<img class="pve-char-img" src="' + cimg + '" alt="">' : (d ? d.icon : '❓');
      html += '<div class="pve-char-card" onclick="PVE.openChar(\'' + cid + '\')">' +
        '<div class="pve-char-top">' +
        '<div class="pve-char-icon">' + iconHtml + '</div>' +
        '<div class="pve-char-head"><div class="pve-char-name">' + esc(d ? d.name : cid) + '</div>' +
        '<div class="pve-char-cls">' + esc(d ? d.cls : '') + ' ' + starBadge(r.star) +
        '<span class="pve-lv-mini">Lv.' + (r.level || 1) + '</span>' +
        ((r.potential || 0) > 0 ? '<span class="pve-pot-badge">⚡潜能' + r.potential + '</span>' : '') + '</div></div></div>' +
        '<div class="pve-char-stats">' +
        '<span>⚔️ ' + effAttack(cid) + '</span><span>❤️ ' + effMaxHp(cid) + '</span><span>🛡️ ' + effArmor(cid) + '</span>' +
        '</div>' +
        '<div class="pve-char-gear">' + (w ? weaponIconHtml(w.def, 'pve-wpn-img-sm') + ' ' + esc(w.def.name) + (w.forge ? ' ⚒' + w.forge : '') : '🗡️ 未装备武器') +
        ' <span class="pve-sep">|</span> ' + (g ? g.icon + ' ' + esc(g.name) : '🥾 未装备护甲') + '</div>' +
        '<div class="pve-char-power">战力 <b>' + power(cid) + '</b></div>' +
        '</div>';
    });
    html += '</div>';
    box.innerHTML = html;
  }

  // ===== v34.07 角色四格装备栏：武器 / 装备 / 饰品1 / 饰品2，点击格子打开替换面板（一页20件）=====
  var EQUIP_PICKER_PAGE_SIZE = 20;
  function slotEquippedInfo(cid, slotType) {
    var s = state();
    var r = s.roster[cid];
    if (!r) return { icon: '➕', name: '未装备', sub: '点击装备', empty: true };
    if (slotType === 'weapon') {
      var w = weaponById(r.weapon);
      if (!w) return { icon: '🗡️', name: '未装备武器', sub: '点击装备', empty: true };
      return { icon: weaponIconHtml(w.def, 'pve-wpn-img-lg'), name: w.def.name, sub: weaponIconHtml(w.def, '') ? ('Lv.' + ((weaponLevelInfo(r.weapon) || {}).level || 1)) : '', empty: false };
    }
    if (slotType === 'gear') {
      var g = GEAR_DEFS[r.gear];
      if (!g) return { icon: '🥾', name: '未装备护甲', sub: '点击装备', empty: true };
      return { icon: g.icon, name: g.name, sub: 'Lv.' + ((gearLevelInfo(r.gear) || {}).level || 1), empty: false };
    }
    var accSlots = Array.isArray(r.accs) ? r.accs : [null, null];
    // v34.26 修复：饰品1/饰品2 显示槽位与 openEquipPicker/equipAcc 保持一致（acc0→0，acc1→1）
    var idx = slotType === 'acc0' ? 0 : 1;
    var ad = accDef(accSlots[idx]);
    if (!ad) return { icon: '💎', name: '饰品' + (idx + 1) + ' 空', sub: '点击装备', empty: true };
    return { icon: ad.icon, name: ad.name, sub: starBadge(ad.star), empty: false };
  }
  function renderEquipSlots(cid) {
    var slots = [
      { key: 'weapon', label: '武器' },
      { key: 'gear', label: '装备' },
      { key: 'acc0', label: '饰品1' },
      { key: 'acc1', label: '饰品2' }
    ];
    var html = '<div class="pve-detail-sec">🎒 装备栏（点击格子替换）</div><div class="pve-equip-slots">';
    slots.forEach(function (sl) {
      var info = slotEquippedInfo(cid, sl.key);
      html += '<div class="pve-equip-slot' + (info.empty ? ' empty' : '') + '" onclick="PVE.openEquipPicker(\'' + cid + '\',\'' + sl.key + '\',0)">' +
        '<div class="pve-equip-slot-label">' + sl.label + '</div>' +
        '<div class="pve-equip-slot-icon">' + info.icon + '</div>' +
        '<div class="pve-equip-slot-name">' + esc(info.name) + '</div>' +
        '<div class="pve-equip-slot-sub">' + info.sub + '</div>' +
        '</div>';
    });
    html += '</div>';
    return html;
  }
  // 替换面板：按格子类型列出候选物品，一页20件，支持翻页
  function openEquipPicker(cid, slotType, page) {
    var s = state();
    var r = s.roster[cid];
    if (!r) return;
    page = page || 0;
    var items = []; // { key, icon, name, sub, passive, on, onclick }
    if (slotType === 'weapon') {
      for (var instId in s.weapons) {
        var owner = null;
        for (var c2 in s.roster) if (s.roster[c2].weapon === instId) owner = c2;
        if (owner && owner !== cid) continue;
        var w = weaponById(instId);
        if (!w) continue;
        items.push({ key: instId, icon: weaponIconHtml(w.def, 'pve-wpn-img-lg'), name: w.def.name + ' ' + starBadge(w.def.star), rawName: w.def.name,
          sub: 'Lv.' + ((weaponLevelInfo(instId) || {}).level || 1), passive: w.def.passive ? (w.def.passive.name + '：' + w.def.passive.desc) : '',
          on: r.weapon === instId, onclick: "PVE.equipWFromPicker('" + cid + "','" + instId + "','" + slotType + "'," + page + ")" });
      }
    } else if (slotType === 'gear') {
      var seen = {};
      s.gearBag.slice().forEach(function (gid) {
        var g = GEAR_DEFS[gid];
        if (!g || seen[gid]) return;
        seen[gid] = 1;
        items.push({ key: gid, icon: '<span class="pve-gear-card-emoji">' + g.icon + '</span>', name: g.name + ' ' + starBadge(g.star), rawName: g.name,
          sub: 'Lv.' + ((gearLevelInfo(gid) || {}).level || 1),
          passive: g.passive ? (g.passive.name + '：' + g.passive.desc) : '', on: r.gear === gid,
          onclick: "PVE.equipGFromPicker('" + cid + "','" + gid + "','" + slotType + "'," + page + ")" });
      });
      if (r.gear && GEAR_DEFS[r.gear] && !seen[r.gear]) {
        var g2 = GEAR_DEFS[r.gear];
        items.push({ key: r.gear, icon: '<span class="pve-gear-card-emoji">' + g2.icon + '</span>', name: g2.name + ' ' + starBadge(g2.star), rawName: g2.name,
          sub: 'Lv.' + ((gearLevelInfo(r.gear) || {}).level || 1),
          passive: g2.passive ? (g2.passive.name + '：' + g2.passive.desc) : '', on: true, onclick: "PVE.equipG('" + cid + "','" + r.gear + "')" });
      }
    } else {
      var accIdx = slotType === 'acc0' ? 0 : 1;
      s.accBag.slice().forEach(function (aid) {
        var ad = accDef(aid);
        if (!ad) return;
        var st = ad.stats || {};
        var statTxt = (st.atk ? '攻+' + st.atk + ' ' : '') + (st.hp ? '血+' + st.hp + ' ' : '') + (st.armor ? '甲+' + st.armor + ' ' : '') + (st.crit ? '暴+' + Math.round(st.crit * 100) + '%' : '');
        items.push({ key: aid, icon: ad.icon, name: ad.name + ' ' + starBadge(ad.star), sub: statTxt,
          passive: ad.passive ? (ad.passive.name + '：' + ad.passive.desc) : '', on: (r.accs || [])[accIdx] === aid,
          onclick: "PVE.equipAFromPicker('" + cid + "'," + accIdx + ",'" + aid + "','" + slotType + "'," + page + ")" });
      });
    }
    var totalPages = Math.max(1, Math.ceil(items.length / EQUIP_PICKER_PAGE_SIZE));
    if (page >= totalPages) page = totalPages - 1;
    var pageItems = items.slice(page * EQUIP_PICKER_PAGE_SIZE, (page + 1) * EQUIP_PICKER_PAGE_SIZE);
    var slotName = { weapon: '武器', gear: '装备', acc0: '饰品1', acc1: '饰品2' }[slotType];
    var html = '<div class="pve-modal-title">替换' + slotName + ' · ' + esc(charDef(cid) ? charDef(cid).name : cid) + '</div>' +
      '<div class="pve-picker-meta">共 ' + items.length + ' 件 · 第 ' + (page + 1) + '/' + totalPages + ' 页</div>';
    var isGearSlot = slotType === 'weapon' || slotType === 'gear';
    html += '<div class="' + (isGearSlot ? 'pve-gear-grid' : 'pve-opt-list') + '">';
    if (!pageItems.length) html += '<div class="pve-empty-mini">暂无可用物品，去共鸣/副本获取</div>';
    pageItems.forEach(function (it) {
      if (isGearSlot) {
        html += gearCardHtml(slotType, it.key, cid, it.rawName || it.name, it.icon, it.on, 'picker');
      } else {
        html += '<div class="pve-opt' + (it.on ? ' on' : '') + '" onclick="' + it.onclick + '">' +
          '<span class="pve-opt-icon">' + it.icon + '</span>' +
          '<span class="pve-opt-name">' + it.name + '<span class="pve-wlv-tag">' + it.sub + '</span>' +
          (it.passive ? '<span class="pve-wpn-passive">' + esc(it.passive) + '</span>' : '') + '</span>' +
          (it.on ? '<span class="pve-on-tag">装备中</span>' : '') + '</div>';
      }
    });
    html += '</div><div class="pve-picker-nav">';
    html += '<button class="pve-mini-btn" ' + (page <= 0 ? 'disabled' : '') + ' onclick="PVE.openEquipPicker(\'' + cid + '\',\'' + slotType + '\',' + (page - 1) + ')">◀ 上一页</button>';
    html += '<button class="pve-mini-btn" ' + (page >= totalPages - 1 ? 'disabled' : '') + ' onclick="PVE.openEquipPicker(\'' + cid + '\',\'' + slotType + '\',' + (page + 1) + ')">下一页 ▶</button>';
    html += '<button class="pve-mini-btn" onclick="PVE.openChar(\'' + cid + '\')">返回角色</button>';
    html += '</div>';
    openModal(html);
  }

  function openChar(cid) {
    var s = state();
    var r = s.roster[cid];
    if (!r) return;
    var d = charDef(cid);
    var weaponOpts = [];
    for (var instId in s.weapons) {
      var owner = null;
      for (var c2 in s.roster) if (s.roster[c2].weapon === instId) owner = c2;
      if (!owner || owner === cid) weaponOpts.push(instId);
    }
    var html = '<div class="pve-modal-title">' + (d ? d.icon + ' ' + esc(d.name) : cid) + ' ' + starBadge(r.star) +
      ((r.potential || 0) > 0 ? '<span class="pve-pot-badge">⚡ 潜能 ' + r.potential + '/5</span>' : '') + '</div>';
    // v32.65 角色详情用角色贴图横幅
    var heroImg = charImgOf(cid);
    if (heroImg) html += '<div class="pve-char-hero"><img class="pve-char-heroimg" src="' + heroImg + '" alt=""></div>';
    html += '<div class="pve-char-detail-stats">' +
      '<div><span>攻击</span><b>' + effAttack(cid) + '</b></div>' +
      '<div><span>生命</span><b>' + effMaxHp(cid) + '</b></div>' +
      '<div><span>护甲</span><b>' + effArmor(cid) + '</b></div>' +
      '<div><span>战力</span><b>' + power(cid) + '</b></div></div>';

    // v34.07 四格装备栏（武器/装备/饰品1/饰品2），点击格子替换
    html += renderEquipSlots(cid);

    // v32.73 等级 / 经验 / 突破
    var li = roleLevelInfo(cid);
    var expNow = state().exp || 0;
    html += '<div class="pve-lv-box">' +
      '<div class="pve-lv-head"><span class="pve-lv-tag">Lv.' + li.level + ' / ' + LEVEL_CAP + '</span>' +
      '<span class="pve-lv-exp">🧪 经验 ' + expNow + '</span></div>' +
      '<div class="pve-lv-bonus">等级加成：攻击 +' + Math.round(li.cur.atkPct * 100) + '%　生命 +' + Math.round(li.cur.hpPct * 100) + '%　护甲 +' + li.cur.armor +
      (li.awaken ? '　<span class="pve-lv-awake">已突破 ' + li.awaken + ' 次</span>' : '') + '</div>' +
      '<div class="pve-lv-actions">';
    if (li.maxed) html += '<span class="pve-lv-done">已满级</span>';
    else if (li.blocked) html += '<button class="pve-btn pve-btn-primary" onclick="PVE.roleBreak(\'' + cid + '\')">🔓 突破到 ' + (li.cap + 1) + ' 级上限</button>' +
      '<span class="pve-lv-need">' + matListText(li.breakCost) + '</span>';
    else html += '<button class="pve-btn pve-btn-primary" onclick="PVE.roleLvUp(\'' + cid + '\')">⬆ 升级（' + li.cost + ' 经验）</button>' +
      '<span class="pve-lv-need">下一级：攻 +' + Math.round((li.next.atkPct - li.cur.atkPct) * 100) + '%　血 +' + Math.round((li.next.hpPct - li.cur.hpPct) * 100) + '%</span>';
    html += '</div></div>';
    if ((r.potential || 0) > 0) {
      html += '<div class="pve-detail-sec">⚡ 潜能加成</div>' +
        '<div class="pve-pot-line">技能伤害 +' + (r.potential * 8) + '%（潜能 ' + r.potential + '/5）</div>';
      // v32.81 潜能满级专属强化（PVE/GOS 生效）
      var potMaxList = (window.LocalGameServer && window.LocalGameServer.POTENTIAL_MAX_EFFECTS)
        ? window.LocalGameServer.POTENTIAL_MAX_EFFECTS[cid] : null;
      if (potMaxList && potMaxList.length) {
        var maxed = (r.potential || 0) >= 5;
        html += '<div class="pve-pot-max' + (maxed ? ' on' : '') + '">' +
          '<div class="pve-pot-max-head">' + (maxed ? '🔥 潜能满级 · 专属强化已觉醒' : '🔒 潜能满级（5/5）解锁专属强化') + '</div>' +
          potMaxList.map(function (ln) { return '<div class="pve-pot-max-line">· ' + ln + '</div>'; }).join('') +
          '</div>';
      }
    }

    var wCards = [];
    weaponOpts.forEach(function (instId) {
      var w = weaponById(instId);
      if (!w) return;
      wCards.push(gearCardHtml('weapon', instId, cid, w.def.name,
        weaponIconHtml(w.def, 'pve-wpn-img-lg'), r.weapon === instId, 'char'));
    });
    html += gearCardGridHtml(wCards, '🗡️ 武器栏（1/1）', wCards.length);

    var gearOpts = s.gearBag.slice();
    if (r.gear && gearOpts.indexOf(r.gear) === -1) gearOpts.unshift(r.gear);
    var gCards = [], seenGear = {};
    gearOpts.forEach(function (gid) {
      var g = GEAR_DEFS[gid];
      if (!g || seenGear[gid]) return;
      seenGear[gid] = true;
      gCards.push(gearCardHtml('gear', gid, cid, g.name,
        '<span class="pve-gear-card-emoji">' + g.icon + '</span>', r.gear === gid, 'char'));
    });
    html += gearCardGridHtml(gCards, '🥾 装备栏（1/1）', gCards.length);

    // v34.04 饰品栏：每角色 2 槽位，饰品由副本掉落（共享背包），点击在槽位间装备/卸下
    var accSlots = Array.isArray(r.accs) ? r.accs : [null, null];
    html += '<div class="pve-detail-sec">💎 饰品栏（' + (accSlots.filter(Boolean).length) + '/2）</div><div class="pve-opt-list">';
    if (!s.accBag.length) html += '<div class="pve-empty-mini">背包里还没有饰品，通关副本可获得</div>';
    // 已装备的两件（若有）先显示
    var shownAcc = {};
    accSlots.forEach(function (aid, sl) {
      var ad = accDef(aid);
      if (!ad) return;
      shownAcc[aid] = true;
      var st = ad.stats || {};
      var statTxt = (st.atk ? '攻+' + st.atk + ' ' : '') + (st.hp ? '血+' + st.hp + ' ' : '') +
        (st.armor ? '甲+' + st.armor + ' ' : '') + (st.crit ? '暴击+' + Math.round(st.crit * 100) + '%' : '');
      html += '<div class="pve-opt on" onclick="PVE.equipA(\'' + cid + '\',' + sl + ',null)">' +
        '<span class="pve-opt-icon">' + ad.icon + '</span>' +
        '<span class="pve-opt-name">' + esc(ad.name) + ' ' + starBadge(ad.star) +
        '<span class="pve-wlv-tag">槽位 ' + (sl + 1) + '</span>' +
        (ad.passive ? '<span class="pve-wpn-passive">' + ad.passive.icon + ' ' + esc(ad.passive.name) + '：' + esc(ad.passive.desc) + '</span>' : '') +
        '</span>' +
        '<span class="pve-opt-val">' + statTxt + '</span>' +
        '<span class="pve-on-tag">点击卸下</span></div>';
    });
    // 背包里未装备的饰品
    s.accBag.slice().forEach(function (aid) {
      var ad = accDef(aid);
      if (!ad || shownAcc[aid]) return;
      var freeSlot = accSlots.indexOf(null);
      if (freeSlot === -1) return; // 两栏已满不显示可装备项
      var st = ad.stats || {};
      var statTxt = (st.atk ? '攻+' + st.atk + ' ' : '') + (st.hp ? '血+' + st.hp + ' ' : '') +
        (st.armor ? '甲+' + st.armor + ' ' : '') + (st.crit ? '暴击+' + Math.round(st.crit * 100) + '%' : '');
      html += '<div class="pve-opt" onclick="PVE.equipA(\'' + cid + '\',' + freeSlot + ',\'' + aid + '\')">' +
        '<span class="pve-opt-icon">' + ad.icon + '</span>' +
        '<span class="pve-opt-name">' + esc(ad.name) + ' ' + starBadge(ad.star) +
        (ad.passive ? '<span class="pve-wpn-passive">' + ad.passive.icon + ' ' + esc(ad.passive.name) + '：' + esc(ad.passive.desc) + '</span>' : '') +
        '</span>' +
        '<span class="pve-opt-val">' + statTxt + '</span></div>';
    });
    html += '</div>';

    // v32.67 皮肤栏：展示该角色全部皮肤，已拥有的可一键装配（与主界面皮肤商店共享数据）
    var skinDefs = [];
    (window.PKZS_SKIN_DEFS || []).forEach(function (sk) { if (sk.charId === cid) skinDefs.push(sk); });
    if (skinDefs.length) {
      var ownedSkinMap = {};
      try { (JSON.parse(localStorage.getItem('mc_skins') || '[]') || []).forEach(function (id) { ownedSkinMap[id] = 1; }); } catch (e) {}
      var emMap = {};
      try { emMap = JSON.parse(localStorage.getItem('mc_equipped_skins') || '{}') || {}; } catch (e) {}
      html += '<div class="pve-detail-sec">🎨 皮肤</div><div class="pve-opt-list">';
      skinDefs.forEach(function (sk) {
        var owned = !!ownedSkinMap[sk.id];
        var on = emMap[cid] === sk.id;
        var thumb = sk.image
          ? '<span class="pve-opt-icon pve-skin-thumb" style="background-image:url(\'' + sk.image + '\')"></span>'
          : '<span class="pve-opt-icon">' + sk.icon + '</span>';
        html += '<div class="pve-opt' + (on ? ' on' : '') + '" onclick="' + (owned
          ? "PVE.equipSkin('" + cid + "','" + sk.id + "')"
          : "toast('🔒 先去主界面「皮肤商店」购买该皮肤')") + '">' +
          thumb +
          '<span class="pve-opt-name">' + esc(sk.name) +
          (sk.fx ? '<span class="pve-wpn-passive">✨ ' + esc(sk.fx) + '</span>' : '') +
          '</span>' +
          '<span class="pve-opt-val">' + ({ common: '普通', rare: '稀有', epic: '史诗', legendary: '传说' }[sk.rarity] || sk.rarity) + '</span>' +
          (on ? '<span class="pve-on-tag">点击卸下</span>' : (owned ? '' : '<span class="pve-on-tag" style="background:#5a3a3a">未拥有</span>')) + '</div>';
      });
      html += '</div>';
    }

    html += '<div class="pve-tip">重复共鸣到同一角色获得潜能（最高5层，每层技能伤害+8%）；每次重复还额外获得经验（4★2 / 5★6 / 6★10）。重复武器自动锻造（每级攻+2血+4，最高5级），满级折算1绿宝石。重复护甲觉醒潜能（最高5层，每层甲+3血+5%，满层减伤10%）。装备与职业匹配的武器攻击+12%。护甲与武器都可升级、突破与出售。装配皮肤后上场即使用皮肤贴图与专属特效。</div>';
    openModal(html);
  }

  // v32.67 PVE 装配皮肤：写入与主界面共享的每角色装备表
  // v33.45：再次点击已装配皮肤即取消穿戴，拥有权不变
  function equipSkin(cid, skinId) {
    try {
      var em = JSON.parse(localStorage.getItem('mc_equipped_skins') || '{}') || {};
      var unequip = em[cid] === skinId;
      if (unequip) delete em[cid];
      else em[cid] = skinId;
      localStorage.setItem('mc_equipped_skins', JSON.stringify(em));
      // 同步全局 equippedSkin（大厅图标展示用），卸下时只在它指向当前皮肤时清除
      var globalSkin = localStorage.getItem('mc_equipped_skin');
      if (unequip) { if (globalSkin === skinId) localStorage.removeItem('mc_equipped_skin'); }
      else localStorage.setItem('mc_equipped_skin', skinId);
    } catch (e) { toast('皮肤保存失败'); return; }
    toast(unequip ? '已卸下皮肤' : '🎨 皮肤已装配，上场生效', unequip ? 'info' : 'success');
    closeModal();
    openChar(cid);
  }

  // v32.96：再次点击已装备的武器/护甲即卸下（比较必须在 equip 之前，否则值已被改写）
  function equipW(cid, instId) {
    var s = state();
    if (s.roster[cid] && s.roster[cid].weapon === instId) {
      equipWeapon(cid, null);
      toast('已卸下武器', 'info');
    } else {
      equipWeapon(cid, instId);
    }
    closeModal(); openChar(cid); renderChars();
  }
  function equipG(cid, gid) {
    var s = state();
    if (s.roster[cid] && s.roster[cid].gear === gid) {
      equipGear(cid, null);
      toast('已卸下护甲', 'info');
    } else {
      equipGear(cid, gid);
    }
    closeModal(); openChar(cid); renderChars();
  }

  /* ============================================================
     图鉴
     ============================================================ */
  function renderDex() {
    var box = $('pve-tab-dex');
    if (!box) return;
    var s = state();
    var cnt = dexCount();
    var html = '<div class="pve-section-title">📖 星域图鉴 <span class="pve-sub">已收录 ' + cnt.got + ' / ' + cnt.total + '</span></div>';
    html += '<div class="pve-dex-grid">';
    for (var id in MONSTER_DEFS) {
      var m = MONSTER_DEFS[id];
      var got = !!s.bestiary[id];
      html += '<div class="pve-dex-card' + (got ? '' : ' locked') + (m.boss ? ' boss' : '') + '"' +
        (got ? ' onclick="PVE.openDex(\'' + id + '\')"' : '') + '>' +
        '<div class="pve-dex-icon' + (got && m.image ? ' has-img' : '') + '"' +
        (got && m.image ? ' style="background-image:url(\'' + m.image + '\')"' : '') + '>' +
        (got && !m.image ? m.icon : '') + '</div>' +
        '<div class="pve-dex-name">' + (got ? esc(m.name) : '???') + (m.boss ? '<span class="pve-dex-boss">首领</span>' : '') + '</div>' +
        '<div class="pve-dex-where">' + esc(m.chapter) + ' · ' + esc(m.habitat) + '</div>' +
        (got
          ? '<div class="pve-dex-stats"><span>❤️ ' + m.hp + '</span><span>⚔️ ' + m.atk + '</span><span>🎯 ' + m.range + '</span></div>'
          : '<div class="pve-dex-stats dim">遭遇后解锁</div>') +
        '</div>';
    }
    html += '</div>';
    html += '<div class="pve-tip">📌 每首次遭遇一种怪物，图鉴会自动收录该怪物的属性与习性。</div>';
    box.innerHTML = html;
  }

  function openDex(id) {
    var m = MONSTER_DEFS[id];
    if (!m || !dexUnlocked(id)) return;
    var rec = state().bestiary[id] || {};
    var html = '<div class="pve-modal-title">' + m.icon + ' ' + esc(m.name) + '</div>' +
      '<div class="pve-dex-detail">' +
      '<div class="pve-dex-detail-icon' + (m.image ? ' has-img' : '') + '"' +
      (m.image ? ' style="background-image:url(\'' + m.image + '\')"' : '') + '>' +
      (m.image ? '' : m.icon) + '</div>' +
      '<div class="pve-dex-detail-stats">' +
      '<div><span>生命</span><b>' + m.hp + '</b></div>' +
      '<div><span>攻击</span><b>' + m.atk + '</b></div>' +
      '<div><span>距离</span><b>' + m.range + '</b></div>' +
      '</div></div>' +
      '<div class="pve-dex-trait">' + esc(m.trait) + '</div>' +
      '<div class="pve-dex-desc">' + esc(m.desc) + '</div>' +
      '<div class="pve-dex-meta">出处：' + esc(m.chapter) + ' · ' + esc(m.habitat) +
      (rec.met ? '　·　已遭遇 ' + rec.met + ' 次' : '') + '</div>' +
      '<div class="pve-win-actions"><button class="pve-btn pve-btn-primary" onclick="PVE.closeModal()">关闭</button></div>';
    openModal(html);
  }

  /* ============================================================
     共鸣界面
     ============================================================ */
  function customPullButton(kind, label) {
    var isSource = kind === 'source';
    var cost = pullCost(kind, customPullCount);
    var cur = isSource ? '钻石' : '绿宝石';
    var freeOk = kind === 'normal' && (state().freePulls || 0) >= customPullCount;
    return '<button class="pve-btn pve-btn-gacha pve-btn-gacha-custom" onclick="PVE.pullCustom(\'' + kind + '\')">' +
      '<span>' + label + ' ' + customPullCount + ' 连</span>' +
      '<small>' + (freeOk ? '免费 · 剩 ' + state().freePulls : cur + ' ' + cost) + '</small></button>';
  }

  function renderGacha() {
    var box = $('pve-tab-gacha');
    if (!box) return;
    var s = state();
    var html = '<div class="pve-section-title">🎇 星域共鸣 <span class="pve-sub">角色 · 武器 · 护甲</span></div>';

    html += '<div class="pve-rate-box">' +
      '<div class="pve-rate-title">普通共鸣 · 出货概率</div>' +
      '<div class="pve-rate-row"><span style="color:#5aa9e6">80%</span> 三星武器 / 护甲（武器位 25% 掉护甲）</div>' +
      '<div class="pve-rate-row"><span style="color:#b46bff">15%</span> 四星角色 / 护甲</div>' +
      '<div class="pve-rate-row"><span style="color:#ffc857">3%</span> 五星角色 / 武器 / 护甲</div>' +
      '<div class="pve-rate-row"><span style="color:#ff5a5a">1%</span> 六星角色</div>' +
      '<div class="pve-rate-row"><span style="color:#ff5a5a">1%</span> 六星武器</div>' +
      '</div>';

    html += '<div class="pve-pity-box">' +
      '<div class="pve-pity-item"><div class="pve-pity-label">四星保底</div><div class="pve-pity-bar"><i style="width:' + Math.min(100, s.pity.p10 / 10 * 100) + '%"></i></div><div class="pve-pity-num">' + s.pity.p10 + '/10</div></div>' +
      '<div class="pve-pity-item"><div class="pve-pity-label">五星保底</div><div class="pve-pity-bar gold"><i style="width:' + Math.min(100, s.pity.p67 / 67 * 100) + '%"></i></div><div class="pve-pity-num">' + s.pity.p67 + '/67</div></div>' +
      '<div class="pve-pity-item"><div class="pve-pity-label">六星保底</div><div class="pve-pity-bar red"><i style="width:' + Math.min(100, s.pity.p91 / 91 * 100) + '%"></i></div><div class="pve-pity-num">' + s.pity.p91 + '/91</div></div>' +
      '</div>';

    // v1.0 自定义抽取数量：一个档位控件供四个共鸣池共用（简洁、避免重复控件）
    html += '<div class="pve-custom-pull">' +
      '<div class="pve-custom-head"><span class="pve-custom-title">自定义抽取数量</span>' +
      '<span class="pve-custom-cost">绿宝石 ' + pullCost('normal', customPullCount) + ' / 钻石 ' + pullCost('source', customPullCount) + '</span></div>' +
      '<div class="pve-custom-row"><div class="pve-pull-presets">' +
      PULL_PRESETS.map(function (p) {
        var lab = p === 100 ? '百抽' : p === 1000 ? '千抽' : p + ' 连';
        return '<button class="pve-pull-preset' + (p === customPullCount ? ' on' : '') + '" onclick="PVE.setPullCount(' + p + ')">' + lab + '</button>';
      }).join('') +
      '</div><label class="pve-pull-count-label"><input id="pve-pull-count" class="pve-pull-count" type="number" min="1" max="' + MAX_PULL_COUNT + '" value="' + customPullCount + '" onchange="PVE.setPullCount(this.value)"><span>次</span></label></div>' +
      '<div class="pve-custom-tip">1–' + MAX_PULL_COUNT + ' 次自由填写 · 单价 10 · 批量抽取自动聚合结果</div>' +
      '</div>';

    // v32.88 免费共鸣次数（兑换码赠送）
    var free = (typeof s.freePulls === 'number' && s.freePulls > 0) ? s.freePulls : 0;
    if (free > 0) {
      html += '<div class="pve-free-box">' +
        '<i class="ico-pull"></i>' +
        '<span class="pve-free-label">免费共鸣</span>' +
        '<b class="pve-free-num">' + free + '</b>' +
        '<span class="pve-free-tip">次 · 普通共鸣优先消耗，不花绿宝石</span>' +
        '</div>';
    }

    html += '<div class="pve-gacha-actions">' +
      '<button class="pve-btn pve-btn-gacha' + (free >= 1 ? ' pve-gacha-free' : '') + '" onclick="PVE.pullGem(1)"><span>共鸣</span><small>' + (free >= 1 ? '免费 · 剩 ' + free : '绿宝石 ' + GEM_COST) + '</small></button>' +
      '<button class="pve-btn pve-btn-gacha pve-btn-gacha10' + (free >= 10 ? ' pve-gacha-free' : '') + '" onclick="PVE.pullGem(10)"><span>十连共鸣</span><small>' + (free >= 10 ? '免费 · 剩 ' + free : '绿宝石 ' + GEM_COST_10) + '</small></button>' +
      customPullButton('normal', '普通') +
      '</div>';

    html += '<div class="pve-source-box">' +
      '<div class="pve-source-head"><span class="pve-source-title">💠 本源共鸣</span>' +
      '<span class="pve-source-tag">必出 4★ 及以上角色</span></div>' +
      '<div class="pve-rate-row"><span style="color:#b46bff">75%</span> 四星角色</div>' +
      '<div class="pve-rate-row"><span style="color:#ffc857">20%</span> 五星角色</div>' +
      '<div class="pve-rate-row"><span style="color:#ff5a5a">5%</span> 六星角色</div>' +
      '<div class="pve-gacha-actions">' +
      '<button class="pve-btn pve-btn-gacha pve-btn-source" onclick="PVE.pullDia(1)"><span>本源共鸣</span><small>钻石 ' + DIA_COST + '</small></button>' +
      '<button class="pve-btn pve-btn-gacha pve-btn-source pve-btn-gacha10" onclick="PVE.pullDia(10)"><span>十连本源</span><small>钻石 ' + DIA_COST_10 + '</small></button>' +
      customPullButton('source', '本源') +
      '</div></div>';

    // v32.93 神兵共鸣：独立武器池；v34.04 起护甲从神兵池分离，神兵池只出武器
    var wp = s.weaponPity || { p10: 0, p67: 0, p91: 0 };
    html += '<div class="pve-source-box pve-weapon-box">' +
      '<div class="pve-source-head"><span class="pve-source-title">⚔️ 神兵共鸣</span>' +
      '<span class="pve-source-tag">独立武器池 · 只出武器</span></div>' +
      '<div class="pve-rate-row"><span style="color:#5aa9e6">80%</span> 三星武器</div>' +
      '<div class="pve-rate-row"><span style="color:#b46bff">15%</span> 四星武器</div>' +
      '<div class="pve-rate-row"><span style="color:#ffc857">4%</span> 五星武器</div>' +
      '<div class="pve-rate-row"><span style="color:#ff5a5a">1%</span> 六星武器</div>' +
      '<div class="pve-rate-row" style="opacity:.8">v34.04 起护甲已分离到独立「装备共鸣」池</div>' +
      '<div class="pve-pity-box">' +
      '<div class="pve-pity-item"><div class="pve-pity-label">四星保底</div><div class="pve-pity-bar"><i style="width:' + Math.min(100, (wp.p10 || 0) / 10 * 100) + '%"></i></div><div class="pve-pity-num">' + (wp.p10 || 0) + '/10</div></div>' +
      '<div class="pve-pity-item"><div class="pve-pity-label">五星保底</div><div class="pve-pity-bar gold"><i style="width:' + Math.min(100, (wp.p67 || 0) / 67 * 100) + '%"></i></div><div class="pve-pity-num">' + (wp.p67 || 0) + '/67</div></div>' +
      '<div class="pve-pity-item"><div class="pve-pity-label">六星保底</div><div class="pve-pity-bar red"><i style="width:' + Math.min(100, (wp.p91 || 0) / 91 * 100) + '%"></i></div><div class="pve-pity-num">' + (wp.p91 || 0) + '/91</div></div>' +
      '</div>' +
      '<div class="pve-gacha-actions">' +
      '<button class="pve-btn pve-btn-gacha pve-btn-weapon" onclick="PVE.pullWeapon(1)"><span>神兵共鸣</span><small>绿宝石 ' + GEM_COST + '</small></button>' +
      '<button class="pve-btn pve-btn-gacha pve-btn-weapon pve-btn-gacha10" onclick="PVE.pullWeapon(10)"><span>十连神兵</span><small>绿宝石 ' + GEM_COST_10 + '</small></button>' +
      customPullButton('weapon', '神兵') +
      '</div></div>';

    // v34.04 装备共鸣：独立护甲池 + 独立保底（与神兵/武器分离）
    var gp = s.gearPity || { p10: 0, p67: 0, p91: 0 };
    html += '<div class="pve-source-box pve-gear-box">' +
      '<div class="pve-source-head"><span class="pve-source-title">🛡️ 装备共鸣</span>' +
      '<span class="pve-source-tag">独立护甲池 · 只出护甲</span></div>' +
      '<div class="pve-rate-row"><span style="color:#5aa9e6">80%</span> 三星护甲</div>' +
      '<div class="pve-rate-row"><span style="color:#b46bff">15%</span> 四星护甲</div>' +
      '<div class="pve-rate-row"><span style="color:#ffc857">4%</span> 五星护甲</div>' +
      '<div class="pve-rate-row"><span style="color:#ff5a5a">1%</span> 六星护甲</div>' +
      '<div class="pve-pity-box">' +
      '<div class="pve-pity-item"><div class="pve-pity-label">四星保底</div><div class="pve-pity-bar"><i style="width:' + Math.min(100, (gp.p10 || 0) / 10 * 100) + '%"></i></div><div class="pve-pity-num">' + (gp.p10 || 0) + '/10</div></div>' +
      '<div class="pve-pity-item"><div class="pve-pity-label">五星保底</div><div class="pve-pity-bar gold"><i style="width:' + Math.min(100, (gp.p67 || 0) / 67 * 100) + '%"></i></div><div class="pve-pity-num">' + (gp.p67 || 0) + '/67</div></div>' +
      '<div class="pve-pity-item"><div class="pve-pity-label">六星保底</div><div class="pve-pity-bar red"><i style="width:' + Math.min(100, (gp.p91 || 0) / 91 * 100) + '%"></i></div><div class="pve-pity-num">' + (gp.p91 || 0) + '/91</div></div>' +
      '</div>' +
      '<div class="pve-gacha-actions">' +
      '<button class="pve-btn pve-btn-gacha pve-btn-weapon" onclick="PVE.pullGear(1)"><span>装备共鸣</span><small>绿宝石 ' + GEM_COST + '</small></button>' +
      '<button class="pve-btn pve-btn-gacha pve-btn-weapon pve-btn-gacha10" onclick="PVE.pullGear(10)"><span>十连装备</span><small>绿宝石 ' + GEM_COST_10 + '</small></button>' +
      customPullButton('gear', '装备') +
      '</div></div>';

    html += '<div class="pve-tip">🆕 自定义抽取数量：可输入 1–' + MAX_PULL_COUNT + ' 次，支持百抽 / 千抽，单价 10，批量结果自动聚合展示。十连共鸣必出四星以上；累计 67 次必出五星；91 次必出六星角色。⚔️ 神兵共鸣是独立武器池：只出武器，独立保底（10/67/91），不消耗免费共鸣次数。🛡️ v34.04 装备共鸣是独立护甲池：只出护甲，独立保底（10/67/91），与神兵池分开。重复角色获得潜能（每层技能伤害+8%，最高5层）：每次重复额外获得经验（4★2 / 5★6 / 6★10）。重复武器自动锻造（最高5级），满级折算1绿宝石；多余武器与护甲可在角色页单件卖出或一键出售（3/4★）。护甲每级 +2% 生命、每 5 级 +3 护甲，可升级与突破；重复护甲觉醒潜能（每层甲+3血+5%，满5层减伤10%）。饰品由副本掉落，每角色可装备2件，提供攻击/生命/护甲/暴击等基础属性与专属词条。' +
      '<br>🆕 v32.94 新增 6★神兵：寰宇支配之剑（大招后3次必暴击）、炼狱弑神刀（技能火伤+已损血量，燃烧目标×2）、血影刀（双形态：镰刀范围流血／大招切太刀技能+20%）、阎魔刀（额外技能槽 斩/刺/挑 + 虚无刀界等连招特殊技，需攒技力）；6★护甲：疾影鞋／极光铠／雷炎／守夜人斗篷／崅炎重铠，均带专属战斗词条。' +
      '<br>🆕 v32.97 新增 6★神兵：裁决（技能吸血30%+技能伤害20%，命中使目标回血-30%）、远古法典（技能伤害50%+每10点技能伤害叠4%，最高10层）、守城重弓（+15攻击/射程+2/无视75%护甲）、绿宝石法球（+50%生命/治疗护盾效率+40%）、复苏之杖（+3攻击/治疗额外回复目标10%生命）。' +
      '<br>🎟️ 活动兑换码「<b>李蝶100米</b>」可直接领取 <b>100 次免费共鸣</b>（右上角 🎟️ 兑换；仅限普通共鸣）；首次进入 GOS 即赠 <b>100 经验</b>。</div>';
    box.innerHTML = html;
    updateWalletUI();
  }

  function pullGem(n) { doPull('normal', n); }
  function pullDia(n) { doPull('source', n); }
  function pullWeapon(n) { doPull('weapon', n); } // v32.93 独立武器池
  function pullGear(n) { doPull('gear', n); }     // v34.04 独立装备（护甲）池
  // v1.0 自定义数量：四个共鸣池共用同一档位，避免每个池重复一套控件
  function pullCustom(kind) { doPull(kind, customPullCount); }

  function doPull(kind, n) {
    n = clampPullCount(n);
    var r = pull(kind, n);
    if (!r.ok) {
      var msg = r.err + '（需要 ' + r.need + '，现有 ' + r.have + '）';
      if (r.freePulls > 0 && kind === 'normal') {
        msg += ' · 还有 ' + r.freePulls + ' 次免费共鸣' + (n > 1 ? '，可先用较小档位消耗' : '');
      }
      toast(msg);
      return;
    }
    if (r.freeUsed) toast('已消耗 ' + r.freeUsed + ' 次免费共鸣，剩余 ' + r.freeLeft + ' 次');
    var best = r.results.map(function (x) { return x.star; }).sort(function (a, b) { return b - a; })[0];
    var finishPull = function () {
      showPullResult(r.results, kind, null, best);
      updateWalletUI();
      if (currentTab === 'gacha') renderGacha();
    };
    // v1.0 批量抽取（>10 次）：跳过前置视频，仅在出 5★/6★ 时播一次高星 CG，避免百抽/千抽长时间等待
    if (n > 10) {
      if (best >= 5) playGachaCinematic(r.results, kind, finishPull);
      else finishPull();
      return;
    }
    // v32.68 前置动画：普通十连/本源共鸣先播全屏视频，播完（或跳过）再进结果 CG
    playGachaIntroVideo(kind, n, function () {
      playGachaCinematic(r.results, kind, finishPull);
    });
  }

  /* ============================================================
     v32.68 抽卡前置动画（全屏视频）
     - 普通共鸣十连：召唤阵动画（videos/gacha_normal10.mp4）
     - 本源共鸣（单抽/十连）：钻石剑动画（videos/gacha_source.mp4）
     播完自动进 CG；点击屏幕任意位置可跳过；视频加载失败直接进 CG
     ============================================================ */
  var GACHA_INTRO_VIDEOS = {
    normal10: 'videos/gacha_normal10.mp4',
    source: 'videos/gacha_source.mp4'
  };

  function playGachaIntroVideo(kind, n, done) {
    if (window.__gosSkipStory) { done(); return; }
    var src = null;
    if ((kind === 'normal' || kind === 'weapon') && n >= 10) src = GACHA_INTRO_VIDEOS.normal10;
    else if (kind === 'source') src = GACHA_INTRO_VIDEOS.source;
    if (!src) { done(); return; }

    var old = document.getElementById('pve-gacha-video');
    if (old) old.remove();

    var el = document.createElement('div');
    el.id = 'pve-gacha-video';
    // v32.71 修复：样式全部定义在 .pve-gacha-video 类上，此前漏了 className，
    // 覆盖层退化成 body 末尾的普通 div（无 fixed/z-index），视频在页面底端"看不见地播放"
    el.className = 'pve-gacha-video';
    el.innerHTML =
      '<video class="pve-gv-player" src="' + src + '" autoplay playsinline webkit-playsinline preload="auto"></video>' +
      '<span class="pve-gv-skip">跳过 »</span>' +
      '<span class="pve-gv-hint">点击屏幕任意位置跳过</span>';
    document.body.appendChild(el);

    var finished = false;
    var finish = function () {
      if (finished) return;
      finished = true;
      var node = document.getElementById('pve-gacha-video');
      if (node) {
        node.classList.add('out');
        setTimeout(function () { if (node.parentNode) node.parentNode.removeChild(node); }, 260);
      }
      done();
    };

    var video = el.querySelector('video');
    el.addEventListener('click', finish);
    if (!video) { finish(); return; }
    video.addEventListener('ended', finish);
    video.addEventListener('error', finish);
    try {
      var pr = video.play();
      if (pr && pr.catch) pr.catch(function () {});
    } catch (e) {}
    // 自动播放被 WebView 拦截（画面从未开始）时的兜底：直接进 CG
    setTimeout(function () {
      if (!finished && video.paused && video.currentTime <= 0) finish();
    }, 2500);
  }

  /* ============================================================
     v32.61 抽卡 CG（我的世界风格）
     分阶段：裂缝聚能 → 方块粒子汇聚 → 卡牌升起 → 揭示爆闪
     6★ 追加七彩丁达尔光柱；品质越高 CG 越长（6★ 完整 10 秒）
     ============================================================ */
  var _cineTimer = null;

  function playGachaCinematic(results, kind, done) {
    if (window.__gosSkipStory) { done(); return; }   // 测试环境直通
    var best = results.map(function (x) { return x.star; }).sort(function (a, b) { return b - a; })[0] || 3;
    var bestCards = results.filter(function (x) { return x.star === best; });
    var hero = bestCards.find(function (x) { return x.kind === 'char'; }) || bestCards[0];
    var dur = best >= 6 ? 10000 : best >= 5 ? 8000 : best >= 4 ? 5500 : 3200;
    var qc = STAR_COLOR[best] || '#888';
    var qualityName = STAR_NAME[best] || '三星';
    var isSource = kind === 'source';

    // 旧 CG 未结束则直接清掉
    var old = document.getElementById('pve-cine');
    if (old) old.remove();
    if (_cineTimer) { clearTimeout(_cineTimer); _cineTimer = null; }

    var el = document.createElement('div');
    el.id = 'pve-cine';
    el.className = 'pve-cine q' + best + (best >= 6 ? ' tyndall' : '');

    // MC 风方块粒子（从四周飞向中心）
    var blocks = '';
    for (var i = 0; i < 22; i++) {
      var size = 8 + Math.floor(Math.random() * 16);
      var delay = (Math.random() * 1.8).toFixed(2);
      var durB = (1.1 + Math.random() * 1.4).toFixed(2);
      var side = i % 4;
      var top, left;
      if (side === 0) { top = -8; left = Math.random() * 100; }
      else if (side === 1) { top = Math.random() * 100; left = 104; }
      else if (side === 2) { top = 104; left = Math.random() * 100; }
      else { top = Math.random() * 100; left = -8; }
      // 目标位移：飞到屏幕中心（50vw/50vh 处）
      var dx = (50 - left).toFixed(1), dy = (50 - top).toFixed(1);
      blocks += '<i class="pve-cine-block" style="width:' + size + 'px;height:' + size + 'px;' +
        'top:' + top + '%;left:' + left + '%;--dx:' + dx + 'vw;--dy:' + dy + 'vh;' +
        'animation-delay:' + delay + 's;animation-duration:' + durB + 's;"></i>';
    }

    var subText = hero.dup
      ? (hero.forged ? '⚒ 武器锻造 +' + hero.forge + ' · ' + qualityName
        : hero.potentialGot ? '⚡ 潜能苏醒 · 经验 +' + (hero.converted || 0) + ' · ' + qualityName
        : hero.converted > 0 ? '重复 · 经验 +' + hero.converted + (hero.cur === 'emerald' ? ' 绿宝石' : '')
        : '重逢 · ' + qualityName)
      : (hero.kind === 'weapon' ? '新武器 · ' + qualityName
        : hero.kind === 'gear' ? '新护甲 · ' + qualityName
        : '新星降临 · ' + qualityName);

    var heroImg = hero.kind === 'char' ? charImgOf(hero.defId) : null;
    el.innerHTML =
      '<div class="pve-cine-sky"></div>' +
      blocks +
      '<div class="pve-cine-rift"></div>' +
      (best >= 6 ? '<div class="pve-cine-tyndall"><i></i><i></i><i></i><i></i><i></i><i></i></div>' : '') +
      '<div class="pve-cine-flash"></div>' +
      '<div class="pve-cine-stage">' +
      '<div class="pve-cine-card" style="--star-color:' + qc + '">' +
      '<div class="pve-cine-card-icon">' + (heroImg ? '<img class="pve-cine-img" src="' + heroImg + '" alt="">' : hero.icon) + '</div>' +
      '<div class="pve-cine-card-name">' + esc(hero.name) + '</div>' +
      '<div class="pve-cine-card-star" style="color:' + qc + '">' + '★'.repeat(best) + '</div>' +
      '</div>' +
      '<div class="pve-cine-label">' + (isSource ? '💠 本源共鸣' : '🎇 星域共鸣') + '</div>' +
      '<div class="pve-cine-sub">' + subText + '</div>' +
      '</div>' +
      '<button class="pve-cine-skip">跳过 »</button>';

    document.body.appendChild(el);
    try { if (typeof window.AudioSystem !== 'undefined') window.AudioSystem.play(best >= 5 ? 'victory' : 'click'); } catch (e) {}

    // v32.68 点击屏幕任意位置跳过（防止重复触发 done，加 finished 守卫）
    var finished = false;
    var finish = function () {
      if (finished) return;
      finished = true;
      if (_cineTimer) { clearTimeout(_cineTimer); _cineTimer = null; }
      var node = document.getElementById('pve-cine');
      if (node) { node.classList.add('out'); setTimeout(function () { if (node.parentNode) node.parentNode.removeChild(node); }, 320); }
      done();
    };
    el.addEventListener('click', finish);
    el.querySelector('.pve-cine-skip').addEventListener('click', function (ev) { ev.stopPropagation(); finish(); });
    _cineTimer = setTimeout(finish, dur);
  }

  /* v1.0 批量共鸣结果：百抽/千抽时不再渲染上千张卡片，改为聚合统计 + 高星亮点 */
  var PULL_RESULT_CARD_LIMIT = 20;
  function bulkPullSummary(results) {
    var stars = { 3: 0, 4: 0, 5: 0, 6: 0 }, kinds = { char: 0, weapon: 0, gear: 0 };
    var fresh = { char: 0, weapon: 0, gear: 0 }, dup = 0, exp = 0, gem = 0, potential = 0;
    results.forEach(function (x) {
      stars[x.star] = (stars[x.star] || 0) + 1;
      var k = x.kind || 'char';
      kinds[k] = (kinds[k] || 0) + 1;
      if (x.dup) {
        dup++;
        if (x.converted > 0) {
          if (x.cur === 'exp' || x.potentialGot) exp += x.converted;
          else if (x.cur === 'emerald') gem += x.converted;
        }
        if (x.potentialGot) potential++;
      } else fresh[k] = (fresh[k] || 0) + 1;
    });
    return { stars: stars, kinds: kinds, fresh: fresh, dup: dup, exp: exp, gem: gem, potential: potential };
  }

  function showBulkPullResult(results, kind, titleOverride, bestStar) {
    var sm = bulkPullSummary(results);
    var cls = bestStar >= 6 ? 'six' : bestStar >= 5 ? 'five' : bestStar >= 4 ? 'four' : 'three';
    var title = titleOverride || (bestStar >= 6 ? '🌟 星辉降临！' : bestStar >= 5 ? '✨ 金色共鸣！' : '共鸣结果');
    var kindName = kind === 'source' ? '本源共鸣' : kind === 'weapon' ? '神兵共鸣' : kind === 'gear' ? '装备共鸣' : '普通共鸣';
    var html = '<div class="pve-pull-wrap ' + cls + ' pve-pull-bulk">';
    html += '<div class="pve-pull-title">' + title + '</div>';
    html += '<div class="pve-pull-kind">' + kindName + ' · ' + results.length + ' 次</div>';
    html += '<div class="pve-pull-summary">';
    html += '<div class="pve-pull-sum-row"><span>星级分布</span><b>' +
      [6, 5, 4, 3].map(function (st) { return '<i style="color:' + (STAR_COLOR[st] || '#888') + '">' + st + '★ ' + (sm.stars[st] || 0) + '</i>'; }).join('') +
      '</b></div>';
    html += '<div class="pve-pull-sum-row"><span>新增获得</span><b>角色 ' + sm.fresh.char + ' · 武器 ' + sm.fresh.weapon + ' · 护甲 ' + sm.fresh.gear + '</b></div>';
    html += '<div class="pve-pull-sum-row"><span>重复转化</span><b>' + sm.dup + ' 件' +
      (sm.potential ? ' · 潜能 +' + sm.potential : '') +
      (sm.exp ? ' · 经验 +' + sm.exp : '') +
      (sm.gem ? ' · 绿宝石 +' + sm.gem : '') + '</b></div>';
    html += '</div>';
    // 亮点：优先 6★/5★、新获得，最多 12 张
    var highlights = results.slice().sort(function (a, b) {
      return (b.star - a.star) || ((a.dup ? 1 : 0) - (b.dup ? 1 : 0));
    }).slice(0, 12);
    html += '<div class="pve-pull-sum-label">高星亮点' + (highlights.length < results.length ? '（全部收益已入账）' : '') + '</div>';
    html += '<div class="pve-pull-grid">';
    highlights.forEach(function (x) {
      var c = STAR_COLOR[x.star] || '#888';
      var img = x.kind === 'char' ? charImgOf(x.defId) : null;
      html += '<div class="pve-pull-card" style="--star-color:' + c + '">' +
        '<div class="pve-pull-icon">' + (img ? '<img class="pve-pull-img" src="' + img + '" alt="">' : x.icon) + '</div>' +
        '<div class="pve-pull-name">' + esc(x.name) + '</div>' +
        '<div class="pve-pull-star">' + (x.star || 3) + '★' + (x.kind === 'weapon' ? ' 武器' : x.kind === 'gear' ? ' 护甲' : ' 角色') + '</div>' +
        '</div>';
    });
    html += '</div>';
    html += '<button class="pve-btn pve-btn-primary pve-pull-ok" onclick="PVE.closeModal()">确定</button></div>';
    openModal(html);
    try { if (typeof window.AudioSystem !== 'undefined') window.AudioSystem.play(bestStar >= 5 ? 'victory' : 'click'); } catch (e) {}
  }

  function showPullResult(results, kind, titleOverride, bestStar) {
    if (!bestStar) bestStar = results.map(function (x) { return x.star; }).sort(function (a, b) { return b - a; })[0];
    if (results.length > PULL_RESULT_CARD_LIMIT) return showBulkPullResult(results, kind, titleOverride, bestStar);
    var cls = bestStar >= 6 ? 'six' : bestStar >= 5 ? 'five' : bestStar >= 4 ? 'four' : 'three';
    var title = titleOverride || (bestStar >= 6 ? '🌟 星辉降临！' : bestStar >= 5 ? '✨ 金色共鸣！' : bestStar >= 4 ? '💜 紫色回响' : '共鸣结果');
    var html = '<div class="pve-pull-wrap ' + cls + '">';
    html += '<div class="pve-pull-title">' + title + '</div>';
    html += '<div class="pve-pull-kind">' + (kind === 'source' ? '本源共鸣' : kind === 'weapon' ? '神兵共鸣' : kind === 'gear' ? '装备共鸣' : '普通共鸣') + ' · ' + results.length + ' 次</div>';
    html += '<div class="pve-pull-grid' + (results.length === 1 ? ' single' : '') + '">';
    results.forEach(function (x) {
      var c = STAR_COLOR[x.star] || '#888';
      // v32.63 角色卡用角色贴图，无贴图（武器/怪物）回退 emoji
      var img = x.kind === 'char' ? charImgOf(x.defId) : null;
      var iconHtml = img
        ? '<img class="pve-pull-img" src="' + img + '" alt="">'
        : x.icon;
      html += '<div class="pve-pull-card" style="--star-color:' + c + '">' +
        '<div class="pve-pull-icon">' + iconHtml + '</div>' +
        '<div class="pve-pull-name">' + esc(x.name) + '</div>' +
        '<div class="pve-pull-star">' + (x.star || 3) + '★' + (x.kind === 'weapon' ? ' 武器' : x.kind === 'gear' ? ' 护甲' : ' 角色') + '</div>' +
        (x.dup ? '<div class="pve-pull-dup">' + (x.forged ? '⚒ 锻造 ' + x.forge + '/' + FORGE_MAX
          : x.potentialGot ? '⚡ ' + (x.kind === 'gear' ? '护甲潜能' : '潜能') + ' +' + (x.potential || 1) + (x.converted ? ' · 经验+' + x.converted : '')
          : x.upgraded ? '升星！'
          : x.converted > 0 ? (x.cur === 'exp' ? '重复 🧪+' + x.converted + '经验' : '重复 +' + x.converted + (x.cur === 'emerald' ? '💚' : '💎'))
          : '') + '</div>' : '') +
        '</div>';
    });
    html += '</div>';
    html += '<button class="pve-btn pve-btn-primary pve-pull-ok" onclick="PVE.closeModal()">确定</button></div>';
    openModal(html);
    try { if (typeof window.AudioSystem !== 'undefined') window.AudioSystem.play(bestStar >= 5 ? 'victory' : 'click'); } catch (e) {}
  }

  /* ============================================================
     弹层
     ============================================================ */
  function openModal(html, fullscreen) {
    var m = $('pve-modal');
    if (!m) return;
    var body = $('pve-modal-body');
    if (body) body.innerHTML = html;
    m.classList.toggle('fullscreen', !!fullscreen);
    m.style.display = 'flex';
  }
  function closeModal() {
    var m = $('pve-modal');
    if (m) { m.style.display = 'none'; m.classList.remove('fullscreen'); }
  }

  /* ============================================================
     关卡战斗：直接复用 PVP 棋盘战斗（game.js 的 game-screen）
     GOS 这边只做两件事——
       1) startStage：把关卡配置（小队星级 + 怪物站位）交给战斗系统
       2) onBattleEnd：战斗结束后接管结算（首通奖励 / 失败提示）
     ============================================================ */
  var lastStageId = null;
  var lastRunDifficulty = null; // v33.07 开战时的难度（用于结算时判定困难通关解锁地狱）

  // v32.67 PVE 皮肤配置：读取主界面皮肤系统共享的 localStorage（拥有 + 每角色装备表）
  function equippedSkinFor(cid) {
    try {
      var owned = JSON.parse(localStorage.getItem('mc_skins') || '[]') || [];
      var em = JSON.parse(localStorage.getItem('mc_equipped_skins') || '{}') || {};
      var sid = em[cid];
      if (!sid || owned.indexOf(sid) === -1) return null;
      var def = null;
      (window.PKZS_SKIN_DEFS || []).forEach(function (sk) { if (sk.id === sid && sk.charId === cid) def = sk; });
      return def ? sid : null;
    } catch (e) { return null; }
  }

  function buildStagePayload(st) {
    var s = state();
    // v33.83：保留原始上场位索引（teamChars 含空位，filter 后索引会错位），天赋绑定"位置"
    var slots = teamChars();
    var team = [];
    slots.forEach(function (id, slotIndex) {
      if (!id) return; // 空位跳过，但 slotIndex 保持原始位置
      var r = s.roster[id] || {};
      var w = weaponById(r.weapon);
      // v33.83 位置天赋：取该角色所在槽位的天赋加成，服务端 buildPveAllyCharacter 注入面板
      var tb = talentBonusOfSlot(slotIndex);
      team.push({
        id: id, star: r.star || 3,
        slotIndex: slotIndex, talentBonus: tb,
        potential: r.potential || 0,
        level: r.level || 1,
        // v32.73 等级加成：攻击（角色+武器） / 生命 / 护甲，服务端 buildPveAllyCharacter 消费
        lvAtkMul: roleAtkMul(id),
        // v33.15 武器对固定数值技能的伤害加成倍率（武器本体攻击 / 锻造 / 词条 atk / 职业联动），
        // 服务端 applyDamage 技能块乘用；等级百分比已由 lvAtkMul 覆盖，此处不重复
        wpnSkillMul: weaponSkillMul(id),
        // v33.06 场外显示攻击力作为局内普攻基数权威：effAttack 已含 ×2.4 放大 / 武器顶层攻击 /
        // 锻造加成 / 星级表 / 职业联动 / 等级倍率，下发后服务端据此对齐局内伤害，消除"局内偏低"
        atkDisplay: effAttack(id),
        lvHpMul: roleHpMul(id),
        lvArmorAdd: roleArmorAdd(id),
        skin: equippedSkinFor(id), // v32.67 出战皮肤（服务端 createGameState → resolveCharacterImage 换贴图）
        // v32.94 武器数值属性（stats：atk/atkPct/crit）交给服务端 buildPveAllyCharacter 注入战斗面板
        wpn: w ? {
          passive: w.def.passive ? w.def.passive.id : null,
          suitMatch: suitMatch(id),
          defId: w.def.id,
          stats: w.def.stats || null
        } : null,
        // v32.93 护甲词条（夜铠闪避暴击 / 昭阳普攻护盾）交给服务端战斗层消费
        // v32.94 护甲数值属性（stats：armor/hpPct/move）同样下发
        gear: (r.gear && GEAR_DEFS[r.gear])
          ? {
              passive: GEAR_DEFS[r.gear].passive ? GEAR_DEFS[r.gear].passive.id : null,
              defId: r.gear,
              stats: GEAR_DEFS[r.gear].stats || null,
              // v33.80 标记原版6★装备：服务端据此对护甲/固定血量 +60%（仅PVE）
              boost60: GEAR_DEFS[r.gear].star === 6,
              // v33.52 护甲潜能：层数 + 满潜减伤（服务端 buildPveAllyCharacter 消费）
              potential: gearPotentialBonus(r.gear).potential,
              reduce: gearPotentialBonus(r.gear).reduce,
              // v33.54 护甲精锻：层数 + 满锻减伤（与潜能减伤相加）
              refine: gearRefineBonus(r.gear).refine,
              refineReduce: gearRefineBonus(r.gear).reduce
            } : null,
        // v34.04 饰品：两件饰品的基础属性与专属被动词条交给服务端战斗层消费
        accs: equippedAccDefs(id).map(function (ad) {
          return { defId: ad.id, stats: ad.stats || null, passive: ad.passive ? ad.passive.id : null };
        }),
        accStats: accStats(id),       // { atk, hp, armor, crit } 固定/概率基础属性
        accPassives: accPassiveIds(id) // 被动词条 id 数组
      });
    });
    var enemies = expandEnemies(st).map(function (e) { return { kind: e.def.id }; });
    // v32.78 难度：服务端按 difficulty + playerLevel 计算怪物强化倍率
    var diff = difficulty();
    var lv = teamLevel();
    return {
      stageId: st.id, stageName: st.name, team: team, enemies: enemies,
      // v33.79 每关任务说明：怎么赢/特殊机制/失败条件（进战斗时可查看）
      taskBrief: buildStageTaskBrief(st),
      // v33.76 BOSS挑战：服务端据此复用凋灵风暴/执行之龙原机制并套用12000血强化
      bossChallenge: st.bossChallenge || null,
      difficulty: diff, playerLevel: lv,
      // v33.67 避水咒：剧情永久解锁后，进入格灵岛五关自动生效（服务端据此豁免水中禁攻）
      waterCharm: !!s.waterCharm && isFleetStage(st.id),
      // v33.67 格灵岛五关专属机制（坚守回合/守护炮台/爆破/城门/双阶段旗舰）
      fleet: st.fleet || null,
      // v33.70 第十三章 · 格灵岛反攻八关专属地形机制（潮汐/视野/炮台/瘴气/高低差/多线/符文/脉格）
      island: st.island || null,
      isIsland: isIslandStage(st.id),
      // v32.96 关卡主题地图（照应关卡场景，服务端据此生成对应地形）
      mapId: st.map || 'random',
      // v33.11 PVE 地图尺寸/形状：可配置非方形宽高与不规则掩码（'1'=陆地 '0'=虚空）
      // 未配置的关卡不传，服务端默认仍 8x8（零回归）
      boardW: st.board && st.board.w ? st.board.w : undefined,
      boardH: st.board && st.board.h ? st.board.h : undefined,
      boardShape: st.shape || undefined,
      // v32.88 队友托管偏好（战斗中也可随时在顶栏切换，并回写该字段）
      autoAlly: s.allyAuto !== false
    };
  }

  function startStage(stageId) {
    var st = stageById(stageId);
    if (!st) return;
    if (!stageUnlocked(stageId)) { toast('前置关卡未通关'); return; }
    // v33.08 按关卡地狱解锁：难度为地狱但本关未通关困难时禁止出战
    if (difficulty() === 'hell' && !hellUnlocked(stageId)) {
      toast('🔒 本关地狱未解锁：请先用「困难」难度通关本关');
      return;
    }
    if (!teamChars().filter(Boolean).length) { toast('请先配置队伍'); tab('team'); return; }
    if (typeof window.startPveBattle !== 'function') { toast('战斗系统未就绪'); return; }

    lastStageId = st.id;
    lastRunDifficulty = difficulty();
    closeModal();

    var beginBattle = function () {
      // 首次遭遇的怪物 → 自动收录图鉴
      var newOnes = [];
      st.enemies.forEach(function (g) {
        var d = MONSTER_DEFS[g.id];
        if (d && unlockBestiary(g.id)) newOnes.push(d.name);
      });
      if (newOnes.length) {
        toast('📖 新图鉴解锁：' + newOnes.join('、'));
        try { if (typeof window.AudioSystem !== 'undefined') window.AudioSystem.play('purchase'); } catch (e) {}
      }
      window.startPveBattle(buildStagePayload(st));
    };

    var afterDialog = function () {
      // v33.67 避水咒：TD-1 剧情（格灵密信）播完后永久授予，仅限格灵岛五关在水中可普攻
      if (st.id === '12-6' && !state().waterCharm) {
        state().waterCharm = true; save();
        toast('📜 获得剧情道具【避水咒】：格灵岛五关可在水中普攻');
      }
      if (st.cg && !window.__gosSkipStory) showBossCg(st.cg, beginBattle);
      else beginBattle();
    };

    var afterCg = function () {
      // 前置剧情（已看过的自动跳过）
      runDialogue(st.pre, afterDialog);
    };

    // 测试环境可用 __gosSkipStory 直通战斗
    if (window.__gosSkipStory) { afterDialog(); return; }
    // v33.10 第二幕：首次进入本关先播对应幕的过场 CG，再进原剧情对话
    if (st.chapter === 8) playStageCg(st.id, false, afterCg);
    else afterCg();
  }

  // 战斗结束回调（game.js 收到 PVE 的 game_over 后调用）
  function onBattleEnd(win, info) {
    info = info || {};
    // v33.53 危机合约：独立结算链路，不写剧情关卡的 cleared/hellUnlockedStages
    if (info.isContract) { contractOnBattleEnd(win, info); return; }
    var st = stageById(info.stageId || lastStageId || '');
    var res = { ok: false, gain: { emerald: 0, diamond: 0, drops: [] } };
    // v33.08 按关卡解锁：困难难度通关某关，只解锁"该关"地狱，不影响其他关卡
    var runDiff = lastRunDifficulty || difficulty();
    var justUnlockedHell = false;
    if (win && runDiff === 'hard' && st) {
      var sNow = state();
      if (!sNow.hellUnlockedStages || typeof sNow.hellUnlockedStages !== 'object') sNow.hellUnlockedStages = {};
      if (sNow.hellUnlockedStages[st.id] !== true) {
        sNow.hellUnlockedStages[st.id] = true;
        justUnlockedHell = true;
        save();
      }
    }
    // v33.44 第三幕分支：12-1 未击败官兵 → 被抓进地牢，解锁 12-2；打赢则直接解锁 12-3
    var justOpenedDungeon = false;
    if (!win && st && st.id === '12-1') {
      var sFail = state();
      if (!sFail.failedStages || typeof sFail.failedStages !== 'object') sFail.failedStages = {};
      if (sFail.failedStages['12-1'] !== true) {
        sFail.failedStages['12-1'] = true;
        justOpenedDungeon = true;
        save();
      }
    }
    // v34.08：传入本局实际难度，按普通15%/困难50%/地狱必出+概率2件掉饰品
    if (win && st) res = claimStageReward(st.id, runDiff);
    // v34.08：重复挑战已通关关卡——首通奖励不再发，但饰品按难度概率继续掉落（静默入包，不弹重复奖励面板）。
    if (win && st && res && !res.ok && res.err === '该关卡奖励已领取') {
      var replayDrops = [];
      var replayStar = st.reward.accRoll || (st.chapter <= 2 ? 3 : (st.chapter <= 4 ? 4 : (st.chapter <= 6 ? 5 : 6)));
      grantAccDrops(state(), st, runDiff, replayDrops, replayStar);
      if (replayDrops.length) {
        try { toast('💎 重复挑战获得饰品：' + replayDrops.map(function (d) { return d.name; }).join('、')); } catch (e) {}
      }
    }
    // v33.14 地狱难度通关 → 自动领取超丰盛奖励（每关仅一次，存档防重复）
    var hellRes = null;
    if (win && runDiff === 'hell' && st) hellRes = claimHellReward(st.id);
    // v32.78 经验：普通关 每击杀 +1 / 通关 +2；经验副本 每击杀 +10 / 通关 +20
    var kills = info.kills || 0;
    var isExpRun = !!(st && st.expDungeon);
    var perKill = isExpRun ? (st.expPerKill || 10) : 1;
    var clearExp = isExpRun ? (st.expClear || 20) : 2;
    var expGain = kills * perKill + (win ? clearExp : 0);
    if (expGain > 0) addExp(expGain);
    updateWalletUI();

    var renderResult = function () {
      var sub = st ? ('第' + st.no + '关 · ' + esc(st.name) + '　' + esc(st.goal)) : '关卡';
      var html = '<div class="pve-win-box' + (win ? '' : ' lose') + '">' +
        '<div class="pve-win-title">' + (win ? (st && st.boss ? '🏆 首领击破！' : '🏆 关卡通关！') : '💀 小队全灭') + '</div>' +
        '<div class="pve-win-sub">' + sub + '</div>' +
        '<div class="pve-win-statline">伤害 ' + (info.damage || 0) + '　击杀 ' + (info.kills || 0) + '</div>' +
        (justUnlockedHell ? '<div class="pve-hell-unlock">💀 困难难度通关达成！【本关地狱】已解锁（仅此关卡，BOSS 至少 7000 血）</div>' : '') +
        (expGain > 0 ? '<div class="pve-win-exp">🧪 经验 +' + expGain + '　（击杀 ' + kills + '×' + perKill +
          (win ? '　通关 +' + clearExp : '') + '　现有 ' + (state().exp || 0) + '）</div>' : '');

      if (win) {
        if (res.ok) {
          html += '<div class="pve-win-reward">🟢 绿宝石 +' + res.gain.emerald +
            (res.gain.diamond ? '　💠 钻石 +' + res.gain.diamond : '') + '</div>';
          if (res.gain.drops && res.gain.drops.length) {
            html += '<div class="pve-win-drops">' + res.gain.drops.map(function (d) {
              return '<span class="pve-drop">' + d.icon + ' ' + esc(d.name) + '</span>';
            }).join('') + '</div>';
          }
        } else {
          html += '<div class="pve-win-reward dim">本关首通奖励已领取过</div>';
        }
        // v33.14 地狱超丰盛奖励展示
        if (runDiff === 'hell') {
          if (hellRes && hellRes.ok) {
            var hg = hellRes.gain;
            var matChips = Object.keys(hg.mats || {}).map(function (mk) {
              var md = MAT_DEFS[mk] || { name: mk, icon: '❔' };
              return '<span class="pve-hell-chip">' + md.icon + ' ' + md.name + ' ×' + hg.mats[mk] + '</span>';
            }).join('');
            html += '<div class="pve-hell-reward">' +
              '<div class="pve-hell-reward-title">💀 地狱通关 · 超丰盛奖励 💀</div>' +
              '<div class="pve-hell-reward-line">🟢 绿宝石 +' + hg.emerald + '　💠 钻石 +' + hg.diamond + '　🧪 经验 +' + hg.exp + '</div>' +
              (matChips ? '<div class="pve-hell-chips">' + matChips + '</div>' : '') +
              (hg.drops && hg.drops.length ? '<div class="pve-win-drops">' + hg.drops.map(function (d) {
                return '<span class="pve-drop' + (d.sixStar ? ' six-star' : '') + '">' + d.icon + ' ' + esc(d.name) + '</span>';
              }).join('') + '</div>' : '') +
              '</div>';
          } else if (hellRes && hellRes.repeat) {
            html += '<div class="pve-hell-reward dim">💀 本关地狱超丰盛奖励已领取过</div>';
          }
        }
      } else {
        html += '<div class="pve-tip">提升星级、换更好的武器护甲，或调整队伍人数后再来</div>';
      try { if (window.AudioSystem && window.AudioSystem.playBgm) window.AudioSystem.playBgm('defeat', { volume: 0.5 }); } catch (e) {}
        if (justOpenedDungeon) {
          html += '<div class="pve-tip">⛓️ 小队被官兵押进地牢：【地牢 · 铁门之后】已解锁，通关后同样能进入第3关</div>';
        }
      }

      html += '<div class="pve-win-actions">' +
        (win ? '' : '<button class="pve-btn" onclick="PVE.retryStage()">🔁 再次挑战</button>') +
        (win && st && st.chapter === 8 ? '<button class="pve-btn" onclick="PVE.replayChapterCg()">🎬 回看过场 CG</button>' : '') +
        '<button class="pve-btn pve-btn-primary" onclick="PVE.leaveBattle()">返回星门</button>' +
        '</div></div>';

      openModal(html);
      try { if (typeof window.AudioSystem !== 'undefined') window.AudioSystem.play(win ? 'victory' : 'defeat'); } catch (e) {}
      // v33.08/v33.13：第二幕（第八/九章）通关 → 结算画面播放用户视频原声音乐
      if (win && st && (st.chapter === 8 || st.chapter === 9)) {
        // v33.46：通关结算按章节选曲——第二幕仍是用户视频原声，其余走程序化胜利曲
        try {
          if (window.AudioSystem && window.AudioSystem.playBgm) {
            var resultBgm = (st && (st.chapter === 8 || st.chapter === 9)) ? 'ch8_result' : 'victory';
            window.AudioSystem.playBgm(resultBgm, { volume: 0.55 });
          }
        } catch (e) {}
      }
    };

    // v33.44：12-3 通关跳出「黑影救援」CG，播完再弹结算
    var afterWinStory = function () {
      if (win && st && st.id === '12-3' && !window.__gosSkipStory) {
        var sc = state();
        if (!sc.seenCinematic.cg12_rescue) {
          sc.seenCinematic.cg12_rescue = true;
          save();
          showBossCg({
            name: '黑影', icon: '🌑', image: 'images/cg12/rescue.jpg',
            title: 'ACT III · 救援', line: '（一道黑影从屋檐落下，把三人从合围里拽了出去。她没有回头，只说了一句：别出声，跟我走。）'
          }, renderResult);
          return;
        }
      }
      renderResult();
    };
    // v32.59：首通 + 有后日谈 → 先播剧情，再弹结算
    if (win && st && st.post && res.ok && !window.__gosSkipStory) runDialogue(st.post, afterWinStory);
    else afterWinStory();
  }

  function stopResultBgm() {
    try { if (window.AudioSystem && window.AudioSystem.stopBgm) window.AudioSystem.stopBgm(0.5); } catch (e) {}
  }

  function retryStage() {
    var id = lastStageId;
    closeModal();
    stopResultBgm(); // v33.08 停结算音乐
    if (id) startStage(id);
  }

  function leaveBattle() {
    closeModal();
    stopResultBgm(); // v33.08 停结算音乐
    lastStageId = null;
    try { if (window.__lockBattleLandscape) window.__lockBattleLandscape(false); } catch (e) {}
    goScreen('gos-home');
    tab(currentTab || 'stage');
  }

  /* ============================================================
     对外导出
     ============================================================ */
  window.PVE = {
    TITLE: 'GOS 群星璀璨',
    STAR_DMG: STAR_DMG, STAR_NAME: STAR_NAME, STAR_COLOR: STAR_COLOR,
    WEAPON_DEFS: WEAPON_DEFS, GEAR_DEFS: GEAR_DEFS,
    MONSTER_DEFS: MONSTER_DEFS, CHAPTERS: CHAPTERS, STAGES: STAGES, BUFF_POOL: BUFF_POOL,
    GEM_COST: GEM_COST, GEM_COST_10: GEM_COST_10, DIA_COST: DIA_COST, DIA_COST_10: DIA_COST_10,

    load: load, save: save, state: state,
    // v33.67 格灵岛五关 / 避水咒
    isFleetStage: isFleetStage, FLEET_STAGE_IDS: FLEET_STAGE_IDS,
    // v33.70 格灵岛反攻八关 / 第十三章
    isIslandStage: isIslandStage, ISLAND_STAGE_IDS: ISLAND_STAGE_IDS,
    resetSave: function () { localStorage.removeItem(SAVE_KEY); S = null; load(); },

    allCharDefs: allCharDefs, charDef: charDef, weaponById: weaponById, gearDef: gearDef,
    effAttack: effAttack, effMaxHp: effMaxHp, effArmor: effArmor, power: power,
    suitMatch: suitMatch, suitClassOf: suitClassOf, playGachaCinematic: playGachaCinematic,

    pull: pull, rollNormal: rollNormal, rollSource: rollSource,
    // v32.93 独立武器池
    rollWeapon: rollWeapon, pullWeapon: pullWeapon, GEAR_POOL: GEAR_POOL,
    pullGem: pullGem, pullDia: pullDia, claimGiftTen: claimGiftTen,
    // v1.0 自定义抽取数量
    MAX_PULL_COUNT: MAX_PULL_COUNT, PULL_PRESETS: PULL_PRESETS,
    setPullCount: setPullCount, getPullCount: getPullCount, pullCost: pullCost,
    pullCustom: pullCustom, clampPullCount: clampPullCount,
    bulkPullSummary: bulkPullSummary, PULL_RESULT_CARD_LIMIT: PULL_RESULT_CARD_LIMIT,
    // v34.04 饰品系统 + 独立装备共鸣池
    ACC_DEFS: ACC_DEFS, ACC_POOL: ACC_POOL, accDef: accDef, accStats: accStats,
    accPassiveIds: accPassiveIds, equippedAccDefs: equippedAccDefs, pickAccByStar: pickAccByStar,
    // v34.08 饰品爆率钩子
    ACC_DROP_RATE: ACC_DROP_RATE, ACC_HELL_EXTRA_RATE: ACC_HELL_EXTRA_RATE,
    rollAccDrops: rollAccDrops, grantAccDrops: grantAccDrops,
    equipAcc: equipAcc,
    rollGear: rollGear, pullGear: pullGear, gearPity: function () { return state().gearPity; },

    setTeamSlot: setTeamSlot, teamChars: teamChars, equipWeapon: equipWeapon, equipGear: equipGear,
    // v34.04 饰品装备（cid, slot 0/1, defId|null）
    equipA: function (cid, slot, defId) { if (equipAcc(cid, slot, defId)) { renderChars(); openChar(cid); updateWalletUI(); } },
    // v34.07 四格装备栏 / 替换面板（一页20件）
    openEquipPicker: openEquipPicker, renderEquipSlots: renderEquipSlots, slotEquippedInfo: slotEquippedInfo,
    EQUIP_PICKER_PAGE_SIZE: EQUIP_PICKER_PAGE_SIZE,
    equipWFromPicker: function (cid, instId, slotType, page) { if (equipWeapon(cid, instId)) { renderChars(); updateWalletUI(); } openEquipPicker(cid, slotType, page); },
    equipGFromPicker: function (cid, gid, slotType, page) { if (equipGear(cid, gid)) { renderChars(); updateWalletUI(); } openEquipPicker(cid, slotType, page); },
    equipAFromPicker: function (cid, slot, defId, slotType, page) { if (equipAcc(cid, slot, defId)) { renderChars(); updateWalletUI(); } openEquipPicker(cid, slotType, page); },
    // v33.83 PVE 位置天赋
    TALENT_DEFS: TALENT_DEFS, talentCost: talentCost, talentBonusOfSlot: talentBonusOfSlot,
    addTalentPoint: addTalentPoint, resetSlotTalent: resetSlotTalent,
    openSlotTalent: openSlotTalent, talentAdd: talentAdd, talentReset: talentReset,

    stageById: stageById, stageUnlocked: stageUnlocked, claimStageReward: claimStageReward,
    claimHellReward: claimHellReward, hellRewardOf: hellRewardOf, // v33.14 地狱超丰盛奖励
    expandEnemies: expandEnemies,
    // v33.79 每关任务说明（怎么赢/特殊机制/失败条件）
    buildStageTaskBrief: buildStageTaskBrief, ISLAND_TASK_BRIEF: ISLAND_TASK_BRIEF, FLEET_TASK_BRIEF: FLEET_TASK_BRIEF,
    // v33.13 幕系统：第一幕·星门重启 / 第二幕·村民王国
    ACTS: ACTS, CHAPTERS: CHAPTERS, actOfChapter: actOfChapter, actById: actById,
    setAct: setAct, currentAct: currentAct, isActFirstStage: isActFirstStage,
    mainChapters: mainChapters, dungeonChapters: dungeonChapters,
    // v33.07 难度选择 / 经验副本 / 地狱模式
    setDifficulty: setDifficulty, difficulty: difficulty, teamLevel: teamLevel,
    hardMobScale: hardMobScale, hellMobScale: hellMobScale, hellUnlocked: hellUnlocked, isRepeatStage: isRepeatStage,
    DIFFICULTIES: DIFFICULTIES, HARD_BASE: HARD_BASE, HARD_PER_LEVEL: HARD_PER_LEVEL, HARD_MAX: HARD_MAX,
    HELL_BASE: HELL_BASE, HELL_PER_LEVEL: HELL_PER_LEVEL, HELL_MAX: HELL_MAX, HELL_BOSS_HP_FLOOR: HELL_BOSS_HP_FLOOR,

    // v32.73 等级系统
    roleLvUp: function (cid) { if (levelUpRole(cid)) { renderChars(); openChar(cid); updateWalletUI(); } },
    roleBreak: function (cid) { if (breakthroughRole(cid)) { renderChars(); openChar(cid); updateWalletUI(); } },
    wpnLvUp: function (instId, cid) { if (levelUpWeapon(instId)) { renderChars(); if (cid) openChar(cid); updateWalletUI(); } },
    wpnBreak: function (instId, cid) { if (breakthroughWeapon(instId)) { renderChars(); if (cid) openChar(cid); updateWalletUI(); } },
    // v32.87 护甲升级 / 突破 / 单件卖出
    gearLvUp: function (gid, cid) { if (levelUpGear(gid)) { renderChars(); if (cid) openChar(cid); updateWalletUI(); } },
    gearBreak: function (gid, cid) { if (breakthroughGear(gid)) { renderChars(); if (cid) openChar(cid); updateWalletUI(); } },
    // v33.52：单件出售改为二次确认（sellW/sellG 弹窗，sellWConfirm/sellGConfirm 才真正卖出）
    sellW: function (instId, cid) { confirmSellWeapon(instId, cid); },
    sellG: function (gid, cid) { confirmSellGear(gid, cid); },
    sellWConfirm: function (instId, cid) { closeModal(); sellWeaponInst(instId, cid); },
    sellGConfirm: function (gid, cid) { closeModal(); sellGearCopy(gid, cid); },
    levelBonus: levelBonus, weaponLevelBonus: weaponLevelBonus,
    levelUpCost: levelUpCost, weaponUpCost: weaponUpCost,
    roleLevelInfo: roleLevelInfo, weaponLevelInfo: weaponLevelInfo,
    addExp: addExp, roleAtkMul: roleAtkMul, roleHpMul: roleHpMul, roleArmorAdd: roleArmorAdd,
    applyDailyReward: applyDailyReward, // v32.98 每日任务奖励落地
    levelCapOf: levelCapOf, addMat: addMat, matCount: matCount,
    // v32.87 护甲等级 / 出售
    gearLevelBonus: gearLevelBonus, gearLevelInfo: gearLevelInfo, gearLvRecord: gearLvRecord,
    levelUpGear: levelUpGear, breakthroughGear: breakthroughGear,
    gearSellValue: gearSellValue, weaponSellValue: weaponSellValue,
    gearPotentialBonus: gearPotentialBonus, // v33.52 护甲潜能加成
    // v33.54 护甲精锻
    gearRefineBonus: gearRefineBonus, gearRefineCost: gearRefineCost,
    gearRefine: refineGear,
    // v33.55 仓库：查看/升级全部武器护甲
    openWarehouse: warehouseModal,
    whWpnLvUp: whWpnLvUp, whWpnBreak: whWpnBreak,
    whGearLvUp: whGearLvUp, whGearBreak: whGearBreak, whGearRefine: whGearRefine,
    // v34.19 武器/护甲固定卡片 + 全屏详情与升级选项
    openGearDetail: gearDetailModal, gdBack: gdBack,
    gdWpnLvUp: function (instId, cid, back) { if (levelUpWeapon(instId)) gdRefresh('weapon', instId, cid, back, true); },
    gdWpnBreak: function (instId, cid, back) { if (breakthroughWeapon(instId)) gdRefresh('weapon', instId, cid, back, true); },
    gdGearLvUp: function (gid, cid, back) { if (levelUpGear(gid)) gdRefresh('gear', gid, cid, back, true); },
    gdGearBreak: function (gid, cid, back) { if (breakthroughGear(gid)) gdRefresh('gear', gid, cid, back, true); },
    gdGearRefine: function (gid, cid, back) { if (refineGear(gid)) gdRefresh('gear', gid, cid, back, true); },
    gdEquipW: function (instId, cid, back) {
      var r = cid ? state().roster[cid] : null;
      if (r) { equipWeapon(cid, r.weapon === instId ? null : instId); openChar(cid); }
      gearDetailModal('weapon', instId, cid, back);
    },
    gdEquipG: function (gid, cid, back) {
      var r = cid ? state().roster[cid] : null;
      if (r) { equipGear(cid, r.gear === gid ? null : gid); openChar(cid); }
      gearDetailModal('gear', gid, cid, back);
    },
    gdSellW: function (instId, cid) { confirmSellWeapon(instId, cid); },
    gdSellG: function (gid, cid) { confirmSellGear(gid, cid); },
    sellWeaponInst: sellWeaponInst, sellGearCopy: sellGearCopy,
    WEAPON_DEFS: WEAPON_DEFS, WEAPON_POOL: WEAPON_POOL, GEAR_DEFS: GEAR_DEFS,
    weaponSuitClasses: weaponSuitClasses, suitMatch: suitMatch, SELL_PRICE: SELL_PRICE,
    MAT_DEFS: MAT_DEFS, MAT_ORDER: MAT_ORDER, ROLE_BREAK: ROLE_BREAK, WEAPON_BREAK: WEAPON_BREAK,
    LEVEL_SEGS: LEVEL_SEGS, WEAPON_SEGS: WEAPON_SEGS, LEVEL_CAP: LEVEL_CAP, BREAK_LEVELS: BREAK_LEVELS,

    MONSTER_LIST: MONSTER_DEFS, DIALOGUES: DIALOGUES,
    // v32.78 黑暗史诗编年史
    CHRONICLE_ORDER: CHRONICLE_ORDER, EPIC_CHRONICLE: EPIC_CHRONICLE, playChronicle: playChronicle,
    runDialogue: runDialogue, replayStory: replayStory, showBossCg: showBossCg,
    // v33.10 第二幕过场 CG（分幕嵌入剧情 + 完整回看）
    playStageCg: playStageCg, playChapterCg: playChapterCg,
    replayStageCg: function (stageId) { playStageCg(stageId, true); },
    replayChapterCg: function () { playChapterCg(null, 'ch8_result'); },
    cg8Key: cg8Key,
    charImgOf: charImgOf, nameImgOf: nameImgOf,
    grantWeapon: grantWeapon, grantChar: grantChar, // v32.64 锻造/兑换规则测试
    grantGear: grantGear, sellPreview: sellPreview, doSellWeapons: doSellWeapons, sellWeaponsModal: sellWeaponsModal, // v32.65 护甲掉落/一键出售
    syncBossBar: syncBossBar,
    // v33.90 BOSS 血条差异化主题钩子
    bossBarThemeClass: bossBarThemeClass, BOSS_BAR_THEMES: BOSS_BAR_THEMES,

    dexUnlocked: dexUnlocked, dexCount: dexCount, unlockBestiary: unlockBestiary,

    enter: enter, exit: exit, tab: tab, goScreen: goScreen,
    openRedeem: openRedeem, doRedeem: doRedeem, redeem: redeem,
    REDEEM_CODES: REDEEM_CODES, normalizeCode: normalizeCode,
    showRootModeSelect: function () { window.showRootModeSelect(); },
    showPvpMode: function () { window.showPvpMode(); },
    showPveMode: function () { window.showPveMode(); },
    showPlayModeSelect: function () { window.showPlayModeSelect(); },
    renderStages: renderStages, renderTeam: renderTeam, renderChars: renderChars,
    renderDex: renderDex, renderGacha: renderGacha,
    openTeamPicker: openTeamPicker, setSlot: setSlot, openChar: openChar, openDex: openDex,
    equipW: equipW, equipG: equipG, equipSkin: equipSkin, openModal: openModal, closeModal: closeModal,

    startStage: startStage, onBattleEnd: onBattleEnd, retryStage: retryStage, leaveBattle: leaveBattle,
    // v33.53 危机合约：独立入口与标签/限制选择
    CONTRACT_WAVES: CONTRACT_WAVES, CONTRACT_TAGS: CONTRACT_TAGS, CONTRACT_LIMITS: CONTRACT_LIMITS,
    contractEnter: contractEnter, contractExit: contractExit, contractToggle: contractToggle,
    contractReset: contractReset, contractStart: contractStart, contractStartAgain: contractStartAgain,
    contractCount: contractCount, contractReward: contractReward, contractPick: contractPick,
    renderContract: renderContract, onContractBattleEnd: contractOnBattleEnd,

    _debug: {
      getSave: function () { return state(); },
      checkWelcomeGift: checkWelcomeGift,
      buildStagePayload: buildStagePayload,
      talentBonusOfSlot: talentBonusOfSlot, ensureTalents: ensureTalents,
      dlgStep: function () { dlgAdvance(); },
      dlgFinish: function () { dlgFinish(); },
      dlgIndex: function () { return DLG.i; },
      dlgActive: function () { return !!(DLG.root && DLG.root.parentNode); },
      dlgFull: function () { return DLG.full; }
    }
  };
  // 兼容旧调用名（PVE 已改名 GOS，但内部仍有引用 pve-xxx 的 id）
  window.GOS = window.PVE;
})();
