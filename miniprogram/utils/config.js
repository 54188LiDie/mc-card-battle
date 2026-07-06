// utils/config.js - 游戏配置数据

// 角色定义
const CHARACTER_DEFINITIONS = {
  steve: {
    id: 'steve', name: '史蒂夫', rarity: 'common', icon: '⚔️', class: '战士',
    hp: 50, maxHp: 50, attack: 3, chargedAttack: 5, attackRange: 3, moveRange: 2,
    skill: '门板', passive: '护甲',
    description: 'MC主角，均衡型战士。被动：护甲 - 减少10%物理伤害',
    abilities: [
      { id: 'door_shield', name: '门板', cd: 3, description: '对1格内所有目标造成3伤害，本回合免疫伤害和控制，强化下一次普攻为暴击', icon: '🛡️' },
      { id: 'ender_pearl', name: '末影珍珠', cd: 4, description: '位移到4格内的一个地图块，并刷新普攻次数', icon: '🟣' },
      { id: 'minecart', name: '矿车', cd: 5, description: '向十字方向冲刺3格，对途中目标牵引并造成6伤害', icon: '🛒' }
    ],
    ultimate: { id: 'netherite_sword', name: '下界合金剑', cd: 6, description: '对2格范围内所有敌人造成12伤害，当本回合使用过末影珍珠和矿车时伤害*2', icon: '🗡️' }
  },
  golem_golden: {
    id: 'golem_golden', name: '金契傀儡', rarity: 'epic', icon: '🗿', class: '坦克',
    hp: 60, maxHp: 60, attack: 2, chargedAttack: 4, attackRange: 1, moveRange: 2,
    skill: '飞刀', passive: '金身',
    description: '坦克型角色。被动：金身 - 受到伤害减少20%。技能丰富，能控能辅',
    abilities: [
      { id: 'flying_knife', name: '飞刀', cd: 3, description: '向3格内一个目标投掷飞刀，造成4伤害并使其下回合只能移动1格', icon: '🔪' },
      { id: 'stomp', name: '践踏', cd: 4, description: '对1格内所有敌人造成3伤害并眩晕1回合，如果目标上回合被飞刀击中伤害+2', icon: '👣' },
      { id: 'grant_shield', name: '赐盾', cd: 4, description: '位移2格并为3格内一名友军增加5护盾（需选择目标）', icon: '🛡️' }
    ],
    ultimate: { id: 'clock_of_time', name: '时之钟', cd: 6, description: '使周围2格所有敌人眩晕1回合', icon: '⏰' }
  }
};

// 皮肤定义
const SKIN_DEFINITIONS = [
  { id: 'skin-default', name: '默认史蒂夫', charId: 'steve', icon: '⚔️', price: 0, rarity: 'common' },
  { id: 'skin-steve-diamond', name: '钻石史蒂夫', charId: 'steve', icon: '💎', price: 200, rarity: 'rare' },
  { id: 'skin-golem-golden', name: '金契傀儡', charId: 'golem_golden', icon: '🗿', price: 0, rarity: 'epic' },
  { id: 'skin-golem-enchanted', name: '附魔金契傀儡', charId: 'golem_golden', icon: '✨', price: 300, rarity: 'epic' },
  { id: 'skin-zombie', name: '僵尸', charId: null, icon: '🧟', price: 100, rarity: 'common' },
  { id: 'skin-skeleton', name: '骷髅', charId: null, icon: '💀', price: 150, rarity: 'rare' }
];

// 棋盘地形类型
const TERRAIN_TYPES = {
  normal: { name: '普通', color: '#5a8a3a', icon: '' },
  lava: { name: '岩浆', color: '#e85020', icon: '🔥' },
  mountain: { name: '高山', color: '#888', icon: '⛰️' },
  water: { name: '水域', color: '#3060c0', icon: '🌊' },
  forest: { name: '森林', color: '#2a6a2a', icon: '🌲' },
  sand: { name: '沙地', color: '#c8b070', icon: '🏜️' }
};

// 卡牌稀有度颜色
const RARITY_COLORS = {
  common: '#999',
  rare: '#4a8aff',
  epic: '#aa4aff',
  legendary: '#ffaa00'
};

// 工具函数
function manhattanDist(a, b) {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

function getRarityColor(rarity) {
  return RARITY_COLORS[rarity] || '#999';
}

function getTerrainInfo(type) {
  return TERRAIN_TYPES[type] || TERRAIN_TYPES.normal;
}

module.exports = {
  CHARACTER_DEFINITIONS,
  SKIN_DEFINITIONS,
  TERRAIN_TYPES,
  RARITY_COLORS,
  manhattanDist,
  getRarityColor,
  getTerrainInfo
};
