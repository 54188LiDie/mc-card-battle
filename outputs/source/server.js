/**
 * Minecraft风格卡牌棋类对战游戏 - 服务器端
 * 支持: 1v1, 2v2, 4人乱斗 | AI对战 / 真人对战
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const WebSocket = require('ws');

const PORT = 3456;
const TURN_TIME_LIMIT = 20000; // 20秒回合时间限制

// ============ HTTP 静态文件服务 ============
const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2'
};

const server = http.createServer((req, res) => {
  let filePath = req.url === '/' ? '/public/index.html' : req.url;
  
  // 处理 SPA 路由 - 所有非静态文件请求都返回 index.html
  const ext = path.extname(filePath);
  if (!ext || !MIME_TYPES[ext]) {
    filePath = '/public/index.html';
  }
  
  filePath = path.join(__dirname, filePath);
  
  fs.readFile(filePath, (err, data) => {
    if (err) {
      // 回退到 index.html
      const fallback = path.join(__dirname, 'public', 'index.html');
      fs.readFile(fallback, (e2, d2) => {
        if (e2) {
          res.writeHead(404);
          res.end('404 Not Found');
          return;
        }
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(d2);
      });
      return;
    }
    const contentType = MIME_TYPES[path.extname(filePath)] || 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': contentType });
    res.end(data);
  });
});

// ============ WebSocket 服务器 ============
const wss = new WebSocket.Server({ server, maxPayload: 64 * 1024 }); // 64KB 消息上限

// 大厅系统
const lobby = {
  players: new Map(),    // ws -> {id, name, gems, ownedCharacters}
  rooms: new Map(),      // roomId -> room object
  matchmaking: {         // 匹配队列
    '1v1': [],
    '2v2': [],
    'ffa': []
  }
};

let playerIdCounter = 1;
let roomIdCounter = 1;

// AI 网名池
const AI_NAMES = [
  'Steve_Builder', 'Creeper_Hunter', 'Diamond_Miner', 'EnderKnight',
  'NetherWalker', 'Redstone_Eng', 'Alex_Craft', 'ZombieSlayer',
  'BlazeRod88', 'PixelWarrior', 'CraftMaster', 'BlockBreaker',
  'EmeraldSeeker', 'VoidTraveler', 'ObsidianDef', 'GhastBuster'
];

function getRandomAIName(used = []) {
  const available = AI_NAMES.filter(n => !used.includes(n));
  return available[Math.floor(Math.random() * available.length)] || 'AI_' + Math.floor(Math.random() * 9999);
}

function send(ws, type, data) {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({ type, data }));
  }
}

function broadcast(room, type, data, excludeWs = null) {
  room.players.forEach(p => {
    if (p.ws && p.ws !== excludeWs && p.ws.readyState === WebSocket.OPEN) {
      send(p.ws, type, data);
    }
  });
}

// ============ 棋盘地形定义 ============
const TERRAIN_TYPES = {
  PLAIN: { id: 'plain', name: '平原', passable: true, color: '#5a8a3a' },
  LAVA: { id: 'lava', name: '岩浆', passable: true, color: '#e85020', effect: { type: 'burn', damage: 3 } },
  MOUNTAIN: { id: 'mountain', name: '高山', passable: false, color: '#888888' },
  WATER: { id: 'water', name: '水域', passable: true, color: '#3060c0', effect: { type: 'no_attack' } },
  FOREST: { id: 'forest', name: '森林', passable: true, color: '#2a5a1a' },
  SAND: { id: 'sand', name: '沙地', passable: true, color: '#d4b860' }
};

// 生成 8x8 棋盘
function generateBoard(size = 8) {
  const board = [];
  for (let y = 0; y < size; y++) {
    const row = [];
    for (let x = 0; x < size; x++) {
      row.push({ ...TERRAIN_TYPES.PLAIN, x, y });
    }
    board.push(row);
  }
  
  // 随机放置地形 (约20%特殊地形)
  const totalCells = size * size;
  const specialCount = Math.floor(totalCells * 0.2);
  const terrainPool = ['lava', 'lava', 'mountain', 'mountain', 'water', 'water', 'forest', 'sand'];
  
  // 确保起始点不被障碍物挡住
  const startPositions = [
    {x: 0, y: size-1},  // 左下
    {x: size-1, y: 0},  // 右上
    {x: 0, y: 0},       // 左上 (2v2/ffa)
    {x: size-1, y: size-1} // 右下 (2v2/ffa)
  ];
  
  const blocked = new Set(startPositions.map(p => `${p.x},${p.y}`));
  let placed = 0;
  while (placed < specialCount) {
    const x = Math.floor(Math.random() * size);
    const y = Math.floor(Math.random() * size);
    const key = `${x},${y}`;
    if (blocked.has(key)) continue;
    // 不要在起始点旁边放高山
    const isNearStart = startPositions.some(sp => Math.abs(sp.x - x) + Math.abs(sp.y - y) <= 1);
    const terrainId = terrainPool[Math.floor(Math.random() * terrainPool.length)];
    if (terrainId === 'mountain' && isNearStart) continue;
    
    const terrain = TERRAIN_TYPES[terrainId.toUpperCase()];
    board[y][x] = { ...terrain, x, y };
    blocked.add(key);
    placed++;
  }
  
  return board;
}

// ============ 游戏状态管理 ============
function createGameState(room) {
  const board = generateBoard(8);
  const players = [];
  
  // 根据模式设置起始位置
  const positions = room.mode === '1v1' 
    ? [{x: 0, y: 7}, {x: 7, y: 0}]
    : room.mode === '2v2'
    ? [{x: 0, y: 7}, {x: 1, y: 7}, {x: 7, y: 0}, {x: 6, y: 0}]
    : [{x: 0, y: 7}, {x: 7, y: 0}, {x: 0, y: 0}, {x: 7, y: 7}];
  
  room.players.forEach((p, i) => {
    const pos = positions[i] || {x: Math.floor(Math.random()*8), y: Math.floor(Math.random()*8)};
    // 获取皮肤图标
    const lobbyPlayer = [...lobby.players.values()].find(lp => lp.id === p.id);
    const skinIcon = lobbyPlayer ? getSkinIconById(lobbyPlayer.equippedSkin) : (p.isAI ? '🤖' : '🧙');
    
    const charData = typeof p.character === 'string' ? createCharacterTemplate(p.character) : (p.character || createCharacterTemplate());
    
    players.push({
      id: p.id,
      name: p.name,
      isAI: p.isAI || false,
      team: room.mode === '1v1' ? i : (room.mode === '2v2' ? (i < 2 ? 0 : 1) : i),
      character: charData,
      skinIcon: skinIcon,
      hp: charData.hp || 100,
      maxHp: charData.hp || 100,
      attack: charData.attack || 15,
      baseAttack: charData.attack || 15,
      defense: 0,
      attackRange: charData.attackRange || 1,
      moveRange: charData.moveRange || 2,
      chargeLevel: 0,
      position: { ...pos },
      hand: [],
      deck: createDeck(),
      gemsEarned: 0,
      damageDealt: 0,
      kills: 0,
      alive: true,
      isReady: true,
      effects: [],           // [{type, damage, duration, source}]
      shield: 0,
      blockCharges: 0,       // 搭方块充能次数
      dodgeCharges: 0,       // 闪避次数
      counterCharges: 0,     // 末影飞雷神充能
      enderThunderActive: false,
      waterBuff: false,      // 水桶效果
      amplifyNext: false,    // 充能铁轨：下一张牌效果x2
      guaranteedCrit: false, // 跳劈：下一次普攻必暴击
      killExtraAttack: false,// 杀：额外普攻
      chestMinecartActive: false, // 箱子矿车永久效果
      beaconActive: false,   // 信标效果
      foodRegen: 0,          // 食物持续回合
      fireResist: false,     // 水桶：火焰免疫
      explosionResist: false,// 水桶：爆炸减伤
      fallResist: false,     // 水桶：摔落免疫
      obsidianImmune: false, // 水桶：黑曜石免疫
      // 技能系统
      skillCooldowns: {},   // { skillId: remainingCD }
      skillFlags: {},       // { usedPearl: false, usedMinecart: false } 用于大招combo
      doorShieldActive: false, // 门板免疫效果
      pearlRefreshedAttack: false, // 末影珍珠是否已刷新普攻
      knifeHitTargetsThisTurn: [], // 飞刀本回合命中目标ID列表
      knifeHitTargetsLastTurn: [], // 飞刀上回合命中目标ID列表
    });
  });
  
  // 开局每人抽4张牌
  players.forEach((p, i) => {
    // 先手第一回合不抽牌，但开局手牌4张仍然发放
    p.hand = drawCards(p.deck, 4);
  });
  
  return {
    board,
    players,
    currentPlayerIndex: 0,
    turn: 1,
    phase: 'move', // move, attack, card, charge
    actionUsed: { move: false, attack: false, card: false, charge: false },
    turnTimer: null,
    aiTimedOut: false,
    log: [],
    started: true,
    mode: room.mode,
    winner: null
  };
}

// 角色模板 (后续导入角色时使用)
// 角色定义
const CHARACTER_DEFINITIONS = {
  // === 普通角色 (新手初始拥有) ===
  'steve': { id: 'steve', name: '史蒂夫', rarity: 'common', icon: '⚔️', class: '战士', image: '/public/images/steve.jpg', hp: 25, maxHp: 25, attack: 3, chargedAttack: 5, attackRange: 1, moveRange: 2, skill: '门板', passive: '护甲', description: 'MC主角，均衡型战士。被动：护甲 - 减少10%物理伤害', abilities: [
    { id: 'door_shield', name: '门板', cd: 3, description: '对1格内所有目标造成3伤害，本回合免疫伤害和控制，强化下一次普攻为暴击', icon: '🛡️' },
    { id: 'ender_pearl', name: '末影珍珠', cd: 4, description: '位移到4格内的一个地图块，并刷新普攻次数', icon: '🟣' },
    { id: 'minecart', name: '矿车', cd: 5, description: '向十字方向冲刺3格，对途中目标牵引并造成6伤害', icon: '🛒' }
  ],
  ultimate: { id: 'netherite_sword', name: '下界合金剑', cd: 6, description: '对2格范围内所有敌人造成6伤害，当本回合使用过末影珍珠和矿车时伤害*2', icon: '🗡️' } },
  'alex': { id: 'alex', name: '艾利克斯', rarity: 'common', icon: '🏹', hp: 100, attack: 15, attackRange: 3, moveRange: 2, skill: '齐射', passive: '鹰眼', description: '远程射手。被动：鹰眼 - 攻击距离+1。技能：齐射 - 对目标造成5伤害，己方每多1角色伤害+5，距离7' },
  
  // === 普通角色 (可购买) ===
  'villager': { id: 'villager', name: '村民', rarity: 'common', icon: '🧑‍🌾', hp: 90, attack: 12, attackRange: 1, moveRange: 2, skill: '食物', passive: '交易大师', description: '辅助型角色。被动：交易大师 - 每回合额外抽1张牌。技能：食物 - 每回合回复1生命，持续3回合' },
  'snow_golem': { id: 'snow_golem', name: '雪傀儡', rarity: 'common', icon: '⛄', hp: 85, attack: 14, attackRange: 2, moveRange: 2, skill: '蛛网', passive: '冰霜', description: '控制型角色。被动：冰霜 - 普攻附加减速效果。技能：蛛网 - 目标下回合不能用技能' },
  
  // === 稀有角色 ===
  'iron_golem': { id: 'iron_golem', name: '铁傀儡', rarity: 'rare', icon: '🤖', hp: 160, attack: 20, attackRange: 1, moveRange: 1, skill: '搭方块', passive: '铁壁', description: '坦克型角色。被动：铁壁 - 受到伤害减少15%。技能：搭方块 - 抵挡一次攻击' },
  'skeleton': { id: 'skeleton', name: '骷髅射手', rarity: 'rare', icon: '💀', hp: 95, attack: 22, attackRange: 3, moveRange: 2, skill: '箭矢', passive: '狙击', description: '远程输出。被动：狙击 - 暴击率+5%。技能：箭矢 - 对目标造成5伤害，距离5' },
  'witch': { id: 'witch', name: '女巫', rarity: 'rare', icon: '🧙', hp: 85, attack: 16, attackRange: 2, moveRange: 2, skill: '治疗药水2', passive: '炼药', description: '治疗型角色。被动：炼药 - 使用治疗药水效果翻倍。技能：治疗药水2 - 回复20血' },
  'blaze': { id: 'blaze', name: '烈焰人', rarity: 'rare', icon: '🔥', hp: 100, attack: 24, attackRange: 2, moveRange: 2, skill: '烈焰弹', passive: '灼热', description: '火系输出。被动：灼热 - 普攻附带2点火焰伤害。技能：烈焰弹 - 2攻击+2爆炸+2火焰+2摔落+2真伤，距离4' },
  
  // === 史诗角色 ===
  'enderman': { id: 'enderman', name: '末影人', rarity: 'epic', icon: '👤', hp: 110, attack: 22, attackRange: 2, moveRange: 3, skill: '末影珍珠', passive: '瞬移', description: '高机动刺客。被动：瞬移 - 移动距离+1。技能：末影珍珠 - 追击/位移4格' },
  'creeper': { id: 'creeper', name: '苦力怕', rarity: 'epic', icon: '🟩', hp: 95, attack: 26, attackRange: 1, moveRange: 2, skill: 'TNT', passive: '自爆', description: '爆发型角色。被动：自爆 - 死亡时对周围敌人造成20伤害。技能：TNT - 对目标造成10伤害' },
  'piglin': { id: 'piglin', name: '猪灵', rarity: 'epic', icon: '🐷', hp: 115, attack: 20, attackRange: 1, moveRange: 2, skill: '充能铁轨', passive: '贪婪', description: '增益型角色。被动：贪婪 - 击杀敌人额外抽1张牌。技能：充能铁轨 - 下一张牌效果×2' },
  'guardian': { id: 'guardian', name: '远古守卫者', rarity: 'epic', icon: '🐡', hp: 140, attack: 18, attackRange: 3, moveRange: 1, skill: '水桶', passive: '潮涌', description: '防御型角色。被动：潮涌 - 免疫火焰/摔落伤害。技能：水桶 - 免疫黑曜石/火焰/摔落，爆炸减伤50%' },
  'golem_golden': { id: 'golem_golden', name: '金契傀儡', rarity: 'epic', icon: '🗿', class: '坦克', image: '/public/images/golem.jpg', hp: 60, maxHp: 60, attack: 2, chargedAttack: 4, attackRange: 1, moveRange: 2, skill: '飞刀', passive: '金身', description: '坦克型角色。被动：金身 - 受到伤害减少20%。技能丰富，能控能辅', abilities: [
    { id: 'flying_knife', name: '飞刀', cd: 3, description: '向3格内一个目标投掷飞刀，造成4伤害并使其下回合只能移动1格', icon: '🔪' },
    { id: 'stomp', name: '践踏', cd: 4, description: '对1格内所有敌人造成3伤害并眩晕1回合，如果目标上回合被飞刀击中伤害+2', icon: '👣' },
    { id: 'grant_shield', name: '赐盾', cd: 4, description: '位移2格并为3格内一名友军增加5护盾（需选择目标）', icon: '🛡️' }
  ],
  ultimate: { id: 'clock_of_time', name: '时之钟', cd: 6, description: '使周围2格所有敌人眩晕1回合', icon: '⏰' } },
  
  // === 传说角色 (不可购买) ===
  'ender_dragon': { id: 'ender_dragon', name: '末影龙', rarity: 'legendary', icon: '🐉', hp: 200, attack: 28, attackRange: 3, moveRange: 3, skill: '天基屠龙炮', passive: '龙息', description: '终极存在。被动：龙息 - 每回合对所有敌人造成5点真伤。技能：天基屠龙炮 - 秒杀一个目标' },
  'wither': { id: 'wither', name: '凋零', rarity: 'legendary', icon: '☠️', hp: 180, attack: 30, attackRange: 2, moveRange: 2, skill: '生命之灵', passive: '凋零之力', description: '毁灭化身。被动：凋零之力 - 攻击造成额外20%真伤。技能：生命之灵 - HP<4时：斩杀/额外回合/回复' }
};

function createCharacterTemplate(charId) {
  if (charId && CHARACTER_DEFINITIONS[charId]) {
    const def = CHARACTER_DEFINITIONS[charId];
    return {
      id: def.id,
      name: def.name,
      rarity: def.rarity,
      class: def.class || '',
      icon: def.icon,
      image: def.image || null,
      hp: def.hp,
      maxHp: def.maxHp || def.hp,
      attack: def.attack,
      chargedAttack: def.chargedAttack || def.attack,
      attackRange: def.attackRange,
      moveRange: def.moveRange,
      skill: def.skill,
      passive: def.passive,
      description: def.description,
      abilities: def.abilities ? def.abilities.map(a => ({...a})) : [],
      ultimate: def.ultimate ? {...def.ultimate} : null
    };
  }
  // fallback
  return {
    id: 'steve',
    name: '史蒂夫',
    rarity: 'common',
    class: '战士',
    icon: '⚔️',
    image: '/public/images/steve.jpg',
    hp: 25,
    maxHp: 25,
    attack: 3,
    chargedAttack: 5,
    attackRange: 1,
    moveRange: 2,
    skill: '门板',
    passive: '护甲',
    description: 'MC主角，均衡型战士。被动：护甲 - 减少10%物理伤害',
    abilities: [
      { id: 'door_shield', name: '门板', cd: 3, description: '对1格内所有目标造成3伤害，本回合免疫伤害和控制，强化下一次普攻为暴击', icon: '🛡️' },
      { id: 'ender_pearl', name: '末影珍珠', cd: 4, description: '位移到4格内的一个地图块，并刷新普攻次数', icon: '🟣' },
      { id: 'minecart', name: '矿车', cd: 5, description: '向十字方向冲刺3格，对途中目标牵引并造成6伤害', icon: '🛒' }
    ],
    ultimate: { id: 'netherite_sword', name: '下界合金剑', cd: 6, description: '对2格范围内所有敌人造成6伤害，当本回合使用过末影珍珠和矿车时伤害*2', icon: '🗡️' }
  };
}

// ============ 卡牌模板系统 ============
// 卡牌稀有度: common(普通), rare(稀有), epic(史诗), legendary(传说)
// 卡牌类型详细说明见各卡牌的type字段
const CARD_TEMPLATES = [
  // === 控制类卡牌 ===
  { id: 'obsidian', name: '黑曜石', type: 'stun', range: 3, duration: 1, rarity: 'rare',
    description: '目标下回合不能行动（可以抽牌），扣1点血', bleed: 1 },
  { id: 'boat', name: '船', type: 'stun', range: 3, duration: 2, rarity: 'rare',
    description: '目标玩家2回合不能行动（可以抽牌），可以蓄力。可用斧子免疫', canCharge: true },
  { id: 'cobweb', name: '蛛网', type: 'disable_skill', range: 3, duration: 1, rarity: 'common',
    description: '目标玩家下回合不能用技能' },
  { id: 'minecart', name: '矿车', type: 'disable_draw', range: 3, duration: 1, rarity: 'common',
    description: '目标玩家下回合不能抽牌' },
  
  // === 伤害类卡牌 ===
  { id: 'lava_bucket', name: '岩浆桶', type: 'burn', range: 3, damage: 3, duration: 3, rarity: 'rare',
    description: '对目标造成每回合3点燃烧伤害，持续3回合' },
  { id: 'pointed_dripstone', name: '滴水石锥', type: 'true_damage', range: 3, value: 5, rarity: 'epic',
    description: '造成5点真伤，使用搭方块增加伤害，每用一次伤害×2', comboWith: 'block' },
  { id: 'anvil', name: '铁砧', type: 'fall_damage', range: 3, value: 10, rarity: 'epic',
    description: '造成10点摔落伤害，每用一次搭方块伤害×2，可用于附魔', comboWith: 'block' },
  { id: 'wind_charge', name: '风弹', type: 'wind', range: 5, damage: 3, fallDamage: 3, rarity: 'common',
    description: '造成3点伤害，下回合造成3点摔落伤害，距离5' },
  { id: 'sand_gravel', name: '沙子沙砾', type: 'dot', range: 3, damage: 2, duration: 3, rarity: 'common',
    description: '每回合造成2点伤害，持续3回合。可与铁锭合成打火石' },
  { id: 'flint_and_steel', name: '打火石', type: 'burn', range: 3, damage: 2, duration: 2, uses: 5, rarity: 'rare',
    description: '可使用5次，对目标造成燃烧，每回合扣2血，持续2回合。沙子沙砾+铁锭合成' },
  { id: 'shulker_bullet', name: '潜影弹', type: 'disable_attack', range: 4, duration: 1, fallDamage: 5, rarity: 'epic',
    description: '除射手外目标1回合内不能普攻，回合结束时造成5摔伤。牛奶可解除' },
  { id: 'tnt', name: 'TNT', type: 'damage', value: 10, range: 3, rarity: 'common',
    description: '对1个目标造成10点伤害，也可以用来破坏建筑' },
  { id: 'tnt_minecart', name: 'TNT矿车', type: 'damage', value: 20, range: 3, rarity: 'epic',
    description: '对1个目标造成20点伤害并击飞（1回合不能普攻）', disableAttack: 1 },
  { id: 'arrow', name: '箭矢', type: 'damage', value: 5, range: 5, rarity: 'common',
    description: '对1个目标造成5点伤害，可与药水合成药水箭（双倍药水效果）' },
  { id: 'fire_charge', name: '烈焰弹', type: 'multi_damage', range: 4, rarity: 'epic',
    description: '造成2攻击伤害+2爆炸伤害+2火焰伤害+2摔落伤害+2真伤', damages: {attack:2,explosion:2,fire:2,fall:2,true:2} },
  { id: 'volley', name: '齐射', type: 'volley', range: 7, value: 5, rarity: 'rare',
    description: '对1个目标造成5伤害，己方每多1个角色伤害+5' },
  { id: 'firework_crossbow', name: '烟花弩', type: 'percent_damage', range: 3, percent: 50, splashPercent: 25, rarity: 'legendary',
    description: '对一个目标造成50%血量伤害，周围目标造成25%血量伤害' },
  
  // === 特殊机制卡牌 ===
  { id: 'water_bucket', name: '水桶', type: 'buff', range: 3, rarity: 'rare',
    description: '无视黑曜石、火焰、摔落伤害；与岩浆桶可合成黑曜石，减少50%爆炸伤害',
    effects: ['ignore_obsidian', 'ignore_fire', 'ignore_fall', 'reduce_explosion'] },
  { id: 'ender_pearl', name: '末影珍珠', type: 'ender_pearl', range: 4, rarity: 'epic',
    description: '无视黑曜石/岩浆桶/滴水石锥/铁砧，或进行一次追击，或4格位移',
    options: ['chase', 'teleport'] },
  { id: 'block', name: '搭方块', type: 'block', range: 3, rarity: 'common',
    description: '抵挡一次攻击（不能被末影珍珠追击）' },
  { id: 'dodge', name: '闪', type: 'dodge', range: 3, rarity: 'rare',
    description: '闪避一次伤害（摔落除外）' },
  { id: 'fishing_rod', name: '鱼竿', type: 'pull', range: 5, rarity: 'rare',
    description: '把一个目标拉到前排，并使下次伤害×2，造成1击退' },
  { id: 'lightning_rod', name: '避雷针', type: 'lightning_trap', range: 3, damage: 3, duration: 2, rarity: 'rare',
    description: '目标玩家有行动动作时受雷击扣3血，持续2回合' },
  { id: 'charged_rail', name: '充能铁轨', type: 'amplify', range: 3, rarity: 'epic',
    description: '使下一张牌效果×2' },
  { id: 'tianji_dragon_cannon', name: '天基屠龙炮', type: 'instakill', range: 3, rarity: 'legendary',
    description: '用1个TNT和1个箭矢填充，填充完成后下回合秒杀1个目标。需要TNT+箭矢合成' },
  { id: 'life_spirit', name: '生命之灵', type: 'life_spirit', range: 3, rarity: 'legendary',
    description: '血量低于4时使用：对方血>10抽4卡+额外回合；对方血4~10抽4卡回5血+额外回合；对方血<4直接斩杀恢复25%血上限' },
  { id: 'kill', name: '杀', type: 'kill', range: 3, rarity: 'rare',
    description: '额外普攻一次或使普攻成为强普（必定暴击）' },
  
  // === 治疗/增益类卡牌 ===
  { id: 'golden_apple', name: '金苹', type: 'heal', value: 5, range: 3, rarity: 'common',
    description: '回复5点生命值' },
  { id: 'heal_potion_1', name: '治疗药水1', type: 'heal', value: 10, range: 3, rarity: 'common',
    description: '回复10点生命值' },
  { id: 'heal_potion_2', name: '治疗药水2', type: 'heal', value: 20, range: 3, rarity: 'rare',
    description: '回复20点生命值' },
  { id: 'milk', name: '牛奶', type: 'cleanse', range: 3, rarity: 'common',
    description: '解除所有控制效果' },
  { id: 'food', name: '食物', type: 'regen', range: 3, value: 1, duration: 3, rarity: 'common',
    description: '每回合回复1点生命，持续3回合' },
  { id: 'beacon', name: '信标', type: 'beacon', range: 3, rarity: 'epic',
    description: '力量：+5攻击；生命恢复：每回合+2血；抗性提升：+3防御' },
  { id: 'redstone', name: '红石', type: 'refresh', range: 3, rarity: 'rare',
    description: '刷新所有技能CD' },
  { id: 'ender_thunder', name: '末影飞雷神', type: 'counter_charge', range: 3, rarity: 'legendary',
    description: '每次被攻击时充能，被攻击2次后闪避下一次攻击' },
  
  // === 抽牌/手牌相关 ===
  { id: 'chest', name: '箱子', type: 'draw', value: 2, range: 3, rarity: 'common',
    description: '抽2张牌' },
  { id: 'telescope', name: '望远镜', type: 'steal_draw', range: 3, rarity: 'epic',
    description: '抽目标2张手牌或废除其2张牌' },
  { id: 'chest_minecart', name: '箱子矿车', type: 'perm_draw_buff', range: 3, rarity: 'epic',
    description: '每回合多抽1张牌（永久）' },
  
  // === 其他 ===
  { id: 'jump_crit', name: '跳劈', type: 'guaranteed_crit', range: 3, rarity: 'rare',
    description: '下一次普攻必定暴击' },
];

function createDeck() {
  // 生成30张牌的牌组，包含多种类型的卡牌
  const deck = [];
  // 保证基础卡牌比例：伤害卡40%，控制卡20%，治疗/增益卡25%，特殊卡15%
  const commons = CARD_TEMPLATES.filter(c => c.rarity === 'common');
  const rares = CARD_TEMPLATES.filter(c => c.rarity === 'rare');
  const epics = CARD_TEMPLATES.filter(c => c.rarity === 'epic');
  const legendaries = CARD_TEMPLATES.filter(c => c.rarity === 'legendary');
  
  for (let i = 0; i < 30; i++) {
    const roll = Math.random();
    let pool;
    if (roll < 0.45) pool = commons;
    else if (roll < 0.70) pool = rares;
    else if (roll < 0.90) pool = epics;
    else pool = legendaries.length > 0 ? legendaries : epics;
    const template = pool[Math.floor(Math.random() * pool.length)];
    deck.push({ ...template, uid: 'card_' + Math.random().toString(36).substr(2, 9) });
  }
  // 洗牌
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

function drawCards(deck, count) {
  const drawn = [];
  for (let i = 0; i < count && deck.length > 0; i++) {
    drawn.push(deck.pop());
  }
  return drawn;
}

// 计算曼哈顿距离
function manhattanDistance(pos1, pos2) {
  return Math.abs(pos1.x - pos2.x) + Math.abs(pos1.y - pos2.y);
}

// 检查路径是否可通行 (简化版: 只检查目标格子)
function canMoveTo(board, x, y) {
  if (x < 0 || x >= board[0].length || y < 0 || y >= board.length) return false;
  const cell = board[y][x];
  return cell.passable;
}

// ============ 战斗计算 ============
function calculateDamage(baseDamage, isCrit, critRate = 0.05) {
  const isCritical = isCrit || Math.random() < critRate;
  let damage = baseDamage;
  if (isCritical) {
    damage = Math.round(damage * 1.5);
  }
  damage = Math.round(damage);
  return { damage: Math.max(1, damage), isCritical };
}

// ============ 消息处理 ============
wss.on('connection', (ws) => {
  const playerId = playerIdCounter++;
  const playerInfo = {
    id: playerId,
    name: '玩家_' + playerId,
    gems: 100, // 新玩家初始100绿宝石
    ownedCharacters: ['steve', 'alex', 'golem_golden'], // 新玩家拥有3个角色：史蒂夫、艾利克斯、金契傀儡
    ownedSkins: ['skin_default'], // 新玩家拥有默认皮肤
    equippedSkin: 'skin_default', // 当前装备的皮肤
    ws
  };
  lobby.players.set(ws, playerInfo);
  
  console.log(`Player ${playerId} connected. Total: ${lobby.players.size}`);
  
  // 发送欢迎消息
  send(ws, 'welcome', {
    playerId,
    gems: playerInfo.gems,
    ownedCharacters: playerInfo.ownedCharacters,
    ownedSkins: playerInfo.ownedSkins,
    equippedSkin: playerInfo.equippedSkin
  });
  
  // 心跳保活
  ws.isAlive = true;
  ws.lastPong = Date.now();
  ws.on('pong', () => {
    ws.isAlive = true;
    ws.lastPong = Date.now();
  });
  
  ws.on('message', (message) => {
    // 处理心跳响应
    if (message.toString() === 'pong') {
      ws.isAlive = true;
      ws.lastPong = Date.now();
      return;
    }
    try {
      const msg = JSON.parse(message);
      handleMessage(ws, msg);
    } catch (e) {
      console.error('Message parse error:', e);
    }
  });
  
  ws.on('close', () => {
    const player = lobby.players.get(ws);
    if (player) {
      console.log(`Player ${player.id} disconnected`);
      // 从匹配队列立即移除
      Object.keys(lobby.matchmaking).forEach(mode => {
        lobby.matchmaking[mode] = lobby.matchmaking[mode].filter(p => p.ws !== ws);
      });
      
      // 从房间暂时标记为断连，30秒宽限期后仍未重连则移除
      lobby.rooms.forEach((room, roomId) => {
        const playerInRoom = room.players.find(p => p.ws === ws);
        if (playerInRoom) {
          playerInRoom.disconnected = true;
          playerInRoom.disconnectTime = Date.now();
          broadcast(room, 'player_disconnected', { playerId: player.id });
          console.log(`Player ${player.id} marked disconnected (grace period 30s)`);
          
          // 30秒后检查是否已重连
          setTimeout(() => {
            const currentRoom = lobby.rooms.get(roomId);
            if (currentRoom) {
              const p = currentRoom.players.find(p => p.id === player.id);
              if (p && p.disconnected) {
                // 仍未重连，正式移除
                currentRoom.players = currentRoom.players.filter(p => p.id !== player.id);
                broadcast(currentRoom, 'player_left', { playerId: player.id });
                console.log(`Player ${player.id} fully removed from room (grace period expired)`);
                if (currentRoom.players.length === 0) {
                  lobby.rooms.delete(roomId);
                }
              }
            }
          }, 30000);
        }
      });
      
      // 延迟删除玩家数据（给重连留机会）
      setTimeout(() => {
        const stillExists = lobby.players.get(ws);
        if (stillExists) {
          lobby.players.delete(ws);
        }
      }, 30000);
    }
  });
});

function handleMessage(ws, msg) {
  const player = lobby.players.get(ws);
  if (!player) return;
  
  switch (msg.type) {
    case 'set_name':
      player.name = msg.data.name || player.name;
      send(ws, 'name_set', { name: player.name });
      break;
    
    case 'matchmaking':
      handleMatchmaking(ws, player, msg.data);
      break;
    
    case 'cancel_matchmaking':
      cancelMatchmaking(ws);
      break;
    
    case 'create_ai_game':
      createAIGame(ws, player, msg.data);
      break;
    
    case 'rejoin_game':
      handleRejoin(ws, player, msg.data);
      break;
    
    case 'select_character':
      player.character = msg.data.character;
      send(ws, 'character_selected', { character: msg.data.character });
      break;
    
    // 游戏内操作
    case 'game_action':
      handleGameAction(ws, player, msg.data);
      break;
    
    case 'chat':
      const playerRoom = findPlayerRoom(player.id);
      if (playerRoom) {
        broadcast(playerRoom, 'chat', { playerId: player.id, name: player.name, text: msg.data.text });
      }
      break;
    
    case 'get_shop':
      send(ws, 'shop_data', { gems: player.gems, characters: getShopCharacters(player) });
      break;
    
    case 'buy_character':
      handleBuyCharacter(ws, player, msg.data);
      break;
    
    case 'get_skin_shop':
      send(ws, 'skin_shop_data', {
        gems: player.gems,
        skins: getSkinShopData(player),
        equippedSkin: player.equippedSkin
      });
      break;
    
    case 'buy_skin':
      handleBuySkin(ws, player, msg.data);
      break;
    
    case 'equip_skin':
      handleEquipSkin(ws, player, msg.data);
      break;
    
    default:
      console.log('Unknown message type:', msg.type);
  }
}

// ============ 匹配系统 ============
function handleMatchmaking(ws, player, data) {
  const mode = data.mode; // '1v1', '2v2', 'ffa'
  if (!lobby.matchmaking[mode]) return;
  
  cancelMatchmaking(ws);
  
  lobby.matchmaking[mode].push({ ws, player, character: data.character });
  send(ws, 'matchmaking_started', { mode });
  
  const required = mode === '1v1' ? 2 : (mode === '2v2' ? 4 : 4);
  
  if (lobby.matchmaking[mode].length >= required) {
    // 创建房间
    const roomId = roomIdCounter++;
    const matched = lobby.matchmaking[mode].splice(0, required);
    
    const room = {
      id: roomId,
      mode,
      players: matched.map(m => ({
        id: m.player.id,
        name: m.player.name,
        ws: m.ws,
        character: m.character,
        isAI: false
      })),
      state: null,
      isAI: false
    };
    
    lobby.rooms.set(roomId, room);
    
    // 通知所有玩家
    room.players.forEach(p => {
      send(p.ws, 'match_found', { roomId, mode });
    });
    
    // 开始游戏
    startGame(room);
  } else {
    // 广播等待状态
    send(ws, 'matchmaking_status', { 
      mode, 
      current: lobby.matchmaking[mode].length, 
      required 
    });
  }
}

function cancelMatchmaking(ws) {
  Object.keys(lobby.matchmaking).forEach(mode => {
    lobby.matchmaking[mode] = lobby.matchmaking[mode].filter(p => p.ws !== ws);
  });
  send(ws, 'matchmaking_cancelled');
}

// ============ 重连恢复 ============
function handleRejoin(ws, player, data) {
  const { playerId, roomId } = data;
  
  // 查找房间
  const room = lobby.rooms.get(roomId);
  if (!room || !room.players.find(p => p.id === playerId)) {
    send(ws, 'rejoin_failed', { reason: '房间不存在或已结束' });
    return;
  }
  
  // 找到断连的玩家并更新ws引用
  const roomPlayer = room.players.find(p => p.id === playerId);
  if (roomPlayer && roomPlayer.disconnected) {
    // 更新ws映射
    lobby.players.delete(ws); // 删除临时的新ws
    const oldWs = roomPlayer.ws;
    roomPlayer.ws = ws;
    roomPlayer.disconnected = false;
    lobby.players.set(ws, player);
    
    // 发送完整游戏状态
    send(ws, 'rejoin_success', {
      board: room.board,
      players: room.players.map(p => ({
        id: p.id,
        name: p.name,
        character: p.character,
        hp: p.hp,
        maxHp: p.maxHp,
        position: p.position,
        isAI: p.isAI
      })),
      myId: playerId,
      myHand: roomPlayer.hand,
      turn: room.turn,
      currentPlayerId: room.currentPlayerId,
      roomId
    });
    
    broadcast(room, 'player_reconnected', { playerId });
    console.log(`Player ${playerId} rejoined game`);
  } else {
    send(ws, 'rejoin_failed', { reason: '无法恢复游戏' });
  }
}

// ============ AI 对战 ============
function createAIGame(ws, player, data) {
  const mode = data.mode;
  const roomId = roomIdCounter++;
  
  const aiCount = mode === '1v1' ? 1 : (mode === '2v2' ? 3 : 3);
  const usedNames = [player.name];
  
  const players = [{
    id: player.id,
    name: player.name,
    ws,
    character: data.character,
    isAI: false
  }];
  
  for (let i = 0; i < aiCount; i++) {
    const aiName = getRandomAIName(usedNames);
    usedNames.push(aiName);
    // AI随机选择一个非传说角色
    const aiCharPool = ['steve', 'alex', 'villager', 'snow_golem', 'iron_golem', 'skeleton', 'witch', 'blaze', 'enderman', 'creeper', 'piglin', 'guardian', 'golem_golden'];
    const aiChar = aiCharPool[Math.floor(Math.random() * aiCharPool.length)];
    players.push({
      id: 9000 + roomId * 10 + i,
      name: aiName,
      ws: null,
      character: createCharacterTemplate(aiChar),
      isAI: true
    });
  }
  
  const room = {
    id: roomId,
    mode,
    players,
    state: null,
    isAI: true
  };
  
  lobby.rooms.set(roomId, room);
  
  send(ws, 'match_found', { roomId, mode, isAI: true });
  startGame(room);
}

// ============ 游戏开始 ============
function startGame(room) {
  room.state = createGameState(room);
  
  // 发送初始游戏状态给所有玩家
  room.players.forEach(p => {
    if (p.ws) {
      const myPlayer = room.state.players.find(gp => gp.id === p.id);
      send(p.ws, 'game_start', {
        mode: room.mode,
        board: room.state.board,
        players: room.state.players.map(gp => ({
          id: gp.id,
          name: gp.name,
          isAI: gp.isAI,
          team: gp.team,
          skinIcon: gp.skinIcon || '🧙',
          characterIcon: gp.character ? gp.character.icon : '🧙',
          characterName: gp.character ? gp.character.name : '角色',
          hp: gp.hp,
          maxHp: gp.maxHp,
          attack: gp.attack,
          defense: gp.defense || 0,
          attackRange: gp.attackRange,
          position: gp.position,
          alive: gp.alive,
          handCount: gp.hand.length,
          chargeLevel: gp.chargeLevel,
          blockCharges: gp.blockCharges || 0,
          dodgeCharges: gp.dodgeCharges || 0,
          enderThunderActive: gp.enderThunderActive || false,
          waterBuff: gp.waterBuff || false,
          guaranteedCrit: gp.guaranteedCrit || false,
          foodRegen: gp.foodRegen || 0,
          beaconActive: gp.beaconActive || false,
          effects: gp.effects || [],
          // 技能系统
          characterAbilities: gp.character ? (gp.character.abilities || []) : [],
          characterUltimate: gp.character ? (gp.character.ultimate || null) : null,
          characterImage: gp.character ? (gp.character.image || null) : null,
          characterClass: gp.character ? (gp.character.class || '') : '',
          skillCooldowns: gp.skillCooldowns || {},
          doorShieldActive: gp.doorShieldActive || false,
          skillFlags: gp.skillFlags || {},
          isCurrentTurn: room.state.players[room.state.currentPlayerIndex].id === gp.id
        })),
        myId: p.id,
        myHand: myPlayer ? myPlayer.hand : [],
        turn: room.state.turn,
        currentPlayerId: room.state.players[room.state.currentPlayerIndex].id
      });
    }
  });
  
  // 如果第一个玩家是AI，自动行动
  setTimeout(() => {
    checkAITurn(room);
  }, 1000);
}

// ============ 游戏操作处理 ============
function handleGameAction(ws, player, data) {
  const room = findPlayerRoom(player.id);
  if (!room || !room.state) return;
  
  const state = room.state;
  const gamePlayer = state.players.find(p => p.id === player.id);
  if (!gamePlayer || !gamePlayer.alive) return;
  
  // 检查是否是当前玩家的回合
  if (state.players[state.currentPlayerIndex].id !== player.id) {
    send(ws, 'error', { message: '不是你的回合' });
    return;
  }
  
  switch (data.action) {
    case 'move':
      handleMove(room, gamePlayer, data);
      break;
    case 'attack':
      handleAttack(room, gamePlayer, data);
      break;
    case 'use_card':
      handleUseCard(room, gamePlayer, data);
      break;
    case 'charge':
      handleCharge(room, gamePlayer);
      break;
    case 'end_turn':
      handleEndTurn(room, gamePlayer);
      break;
    case 'use_skill':
      handleUseSkill(room, gamePlayer, data);
      break;
  }
}

function handleMove(room, player, data) {
  const state = room.state;
  if (state.actionUsed.move) {
    send(player.ws || getWs(room, player.id), 'error', { message: '本回合已移动过' });
    return;
  }
  
  const { x, y } = data.target;
  const dist = manhattanDistance(player.position, { x, y });
  
  // 检查移动限制（飞刀效果）
  let effectiveMoveRange = player.moveRange;
  if (player.effects && player.effects.some(e => e.type === 'move_restricted')) {
    effectiveMoveRange = 1;
  }
  
  if (dist > effectiveMoveRange) {
    send(player.ws || getWs(room, player.id), 'error', { message: '超出移动范围' });
    return;
  }
  
  if (!canMoveTo(state.board, x, y)) {
    send(player.ws || getWs(room, player.id), 'error', { message: '无法移动到此地块' });
    return;
  }
  
  // 检查是否有其他玩家占据
  const occupied = state.players.some(p => p.alive && p.id !== player.id && p.position.x === x && p.position.y === y);
  if (occupied) {
    send(player.ws || getWs(room, player.id), 'error', { message: '该位置已被占据' });
    return;
  }
  
  player.position = { x, y };
  state.actionUsed.move = true;
  
  // 检查地形效果
  const cell = state.board[y][x];
  let terrainEffect = null;
  if (cell.effect) {
    if (cell.effect.type === 'burn') {
      const dmgResult = calculateDamage(cell.effect.damage, false);
      player.hp -= dmgResult.damage;
      terrainEffect = { type: 'burn', damage: dmgResult.damage };
      addLog(state, `${player.name} 进入岩浆，受到${dmgResult.damage}点火焰伤害`);
      checkDeath(state, player, null);
    }
  }
  
  broadcastGameState(room, {
    event: 'move',
    playerId: player.id,
    position: player.position,
    terrainEffect
  });
  
  checkGameOver(room);
}

function handleAttack(room, player, data) {
  const state = room.state;
  if (state.actionUsed.attack) {
    send(player.ws || getWs(room, player.id), 'error', { message: '本回合已攻击过' });
    return;
  }
  
  // 检查水域效果
  const cell = state.board[player.position.y][player.position.x];
  if (cell.effect && cell.effect.type === 'no_attack') {
    send(player.ws || getWs(room, player.id), 'error', { message: '在水中无法攻击' });
    return;
  }
  
  // 检查 disable_attack 效果
  if (player.effects && player.effects.some(e => e.type === 'disable_attack')) {
    send(player.ws || getWs(room, player.id), 'error', { message: '潜影弹效果：不能普攻' });
    return;
  }
  
  const target = state.players.find(p => p.id === data.targetId);
  if (!target || !target.alive) {
    send(player.ws || getWs(room, player.id), 'error', { message: '无效目标' });
    return;
  }
  
  const dist = manhattanDistance(player.position, target.position);
  if (dist > player.attackRange) {
    send(player.ws || getWs(room, player.id), 'error', { message: '目标超出攻击范围' });
    return;
  }
  
  // 搭方块护盾：抵挡一次攻击
  if (target.blockCharges > 0) {
    target.blockCharges--;
    addLog(state, `${target.name} 的搭方块抵挡了 ${player.name} 的攻击！`);
    broadcastGameState(room, {
      event: 'attack_blocked',
      attackerId: player.id,
      targetId: target.id,
      blockCharges: target.blockCharges
    });
    state.actionUsed.attack = true;
    return;
  }
  
  // 末影飞雷神：充能计数
  if (target.enderThunderActive) {
    target.counterCharges = (target.counterCharges || 0) + 1;
    if (target.counterCharges >= 2) {
      target.counterCharges = 0;
      addLog(state, `${target.name} 的末影飞雷神触发！闪避了 ${player.name} 的攻击！`);
      broadcastGameState(room, {
        event: 'attack_dodged',
        attackerId: player.id,
        targetId: target.id,
        reason: 'ender_thunder'
      });
      state.actionUsed.attack = true;
      return;
    }
  }
  
  // 闪避
  if (target.dodgeCharges > 0) {
    target.dodgeCharges--;
    addLog(state, `${target.name} 闪避了 ${player.name} 的攻击！`);
    broadcastGameState(room, {
      event: 'attack_dodged',
      attackerId: player.id,
      targetId: target.id,
      reason: 'dodge'
    });
    state.actionUsed.attack = true;
    return;
  }
  
  // 门板免疫：目标开启门板时免疫本次伤害
  if (target.doorShieldActive) {
    addLog(state, `${target.name} 的门板免疫了 ${player.name} 的攻击！`);
    broadcastGameState(room, {
      event: 'attack_dodged',
      attackerId: player.id,
      targetId: target.id,
      reason: 'door_shield'
    });
    state.actionUsed.attack = true;
    return;
  }
  
  let baseDamage = player.attack;
  let isCritical = player.guaranteedCrit || false;
  player.guaranteedCrit = false; // 消耗跳劈/杀效果
  
  // 蓄力攻击
  if (player.chargeLevel > 0) {
    baseDamage = Math.round(baseDamage * 2);
    isCritical = true; // 蓄力攻击必定暴击
    player.chargeLevel = 0;
  }
  
  // 避雷针效果：检查攻击者
  if (player.effects && player.effects.some(e => e.type === 'lightning_trap')) {
    const trap = player.effects.find(e => e.type === 'lightning_trap');
    player.hp = Math.max(0, player.hp - trap.damage);
    addLog(state, `避雷针触发！${player.name} 受到${trap.damage}点雷击伤害`);
    checkDeath(state, player, target);
  }
  
  const dmgResult = calculateDamage(baseDamage, isCritical);
  target.hp -= dmgResult.damage;
  player.damageDealt += dmgResult.damage;
  state.actionUsed.attack = true;
  
  addLog(state, `${player.name} 攻击 ${target.name}，造成${dmgResult.damage}点伤害${dmgResult.isCritical ? '(暴击!)' : ''}`);
  
  broadcastGameState(room, {
    event: 'attack',
    attackerId: player.id,
    targetId: target.id,
    damage: dmgResult.damage,
    isCritical: dmgResult.isCritical,
    targetHp: target.hp,
    chargeUsed: player.chargeLevel === 0 && isCritical
  });
  
  checkDeath(state, target, player);
  checkGameOver(room);
}

function handleUseCard(room, player, data) {
  const state = room.state;
  
  const cardIndex = player.hand.findIndex(c => c.uid === data.cardUid);
  if (cardIndex === -1) {
    send(player.ws || getWs(room, player.id), 'error', { message: '无效卡牌' });
    return;
  }
  
  const card = player.hand[cardIndex];
  const target = state.players.find(p => p.id === data.targetId);
  
  // 卡牌距离检查
  const cardRange = card.range || 3;
  if (target && target.alive) {
    const dist = manhattanDistance(player.position, target.position);
    if (dist > cardRange) {
      send(player.ws || getWs(room, player.id), 'error', { message: '目标超出卡牌范围' });
      return;
    }
  }
  
  // 充能铁轨效果：效果x2
  const amplify = player.amplifyNext ? 2 : 1;
  player.amplifyNext = false;
  
  // 从手牌移除
  player.hand.splice(cardIndex, 1);
  
  let effectResult = { type: card.type, cardName: card.name };
  
  // ============ 核心卡牌效果处理 ============
  
  // --- 控制类 ---
  if (card.id === 'obsidian' || (card.id === 'boat' && card.type === 'stun')) {
    // 黑曜石/船：目标下回合不能行动
    if (target) {
      const dur = card.id === 'boat' ? 2 : 1;
      // 检查水桶免疫
      if (target.obsidianImmune) {
        addLog(state, `${target.name} 的水桶效果免疫了【${card.name}】`);
        effectResult.blocked = true;
      } else {
        target.effects = target.effects || [];
        target.effects.push({ type: 'stun', duration: dur, canDraw: true, canCharge: card.canCharge || false, source: card.id });
        addLog(state, `${player.name} 对 ${target.name} 使用【${card.name}】，${dur}回合不能行动`);
        if (card.bleed) {
          target.hp = Math.max(0, target.hp - card.bleed);
          effectResult.bleed = card.bleed;
          addLog(state, `${target.name} 受到${card.bleed}点流血伤害`);
          checkDeath(state, target, player);
        }
      }
    }
  }
  
  else if (card.id === 'cobweb') {
    if (target) {
      target.effects = target.effects || [];
      target.effects.push({ type: 'disable_skill', duration: 1 });
      addLog(state, `${player.name} 对 ${target.name} 使用【蛛网】，下回合不能使用技能`);
    }
  }
  
  else if (card.id === 'minecart') {
    if (target) {
      target.effects = target.effects || [];
      target.effects.push({ type: 'disable_draw', duration: 1 });
      addLog(state, `${player.name} 对 ${target.name} 使用【矿车】，下回合不能抽牌`);
    }
  }
  
  // --- 持续伤害类 ---
  else if (card.id === 'lava_bucket') {
    if (target) {
      target.effects = target.effects || [];
      target.effects.push({ type: 'burn', damage: card.damage, duration: card.duration });
      addLog(state, `${player.name} 对 ${target.name} 使用【岩浆桶】，每回合${card.damage}点燃烧伤害，持续${card.duration}回合`);
    }
  }
  
  else if (card.id === 'sand_gravel') {
    if (target) {
      target.effects = target.effects || [];
      target.effects.push({ type: 'dot', damage: card.damage, duration: card.duration, source: 'sand_gravel' });
      addLog(state, `${player.name} 对 ${target.name} 使用【沙子沙砾】，每回合${card.damage}点伤害，持续${card.duration}回合`);
    }
  }
  
  else if (card.id === 'flint_and_steel') {
    if (target) {
      target.effects = target.effects || [];
      target.effects.push({ type: 'burn', damage: card.damage, duration: card.duration });
      addLog(state, `${player.name} 对 ${target.name} 使用【打火石】，每回合${card.damage}点燃烧，持续${card.duration}回合`);
    }
  }
  
  // --- 真伤类 ---
  else if (card.id === 'pointed_dripstone') {
    if (target) {
      let dmg = card.value * amplify;
      // 检查 comboWith 搭方块次数
      if (player.blockCharges > 0) {
        dmg = dmg * Math.pow(2, player.blockCharges);
        addLog(state, `滴水石锥与搭方块共鸣！伤害×${Math.pow(2, player.blockCharges)}`);
      }
      target.hp = Math.max(0, target.hp - dmg);
      player.damageDealt += dmg;
      effectResult.damage = dmg;
      effectResult.trueDamage = true;
      addLog(state, `${player.name} 对 ${target.name} 使用【滴水石锥】，造成${dmg}点真伤`);
      checkDeath(state, target, player);
    }
  }
  
  else if (card.id === 'anvil') {
    if (target) {
      let dmg = card.value * amplify;
      if (player.blockCharges > 0) {
        dmg = dmg * Math.pow(2, player.blockCharges);
        addLog(state, `铁砧与搭方块共鸣！伤害×${Math.pow(2, player.blockCharges)}`);
      }
      // 摔落伤害 - 检查水桶免疫
      if (target.fallResist) {
        dmg = 0;
        addLog(state, `${target.name} 的水桶效果免疫了摔落伤害`);
        effectResult.blocked = true;
      } else {
        target.hp = Math.max(0, target.hp - dmg);
        player.damageDealt += dmg;
        effectResult.damage = dmg;
        addLog(state, `${player.name} 对 ${target.name} 使用【铁砧】，造成${dmg}点摔落伤害`);
        checkDeath(state, target, player);
      }
    }
  }
  
  else if (card.id === 'fire_charge') {
    if (target) {
      let totalDmg = 0;
      const parts = [];
      if (card.damages.attack) { totalDmg += card.damages.attack * amplify; parts.push(`攻击${card.damages.attack*amplify}`); }
      if (card.damages.explosion) {
        const expDmg = target.explosionResist ? Math.round(card.damages.explosion * 0.5) : card.damages.explosion;
        totalDmg += expDmg * amplify;
        parts.push(`爆炸${expDmg*amplify}`);
      }
      if (card.damages.fire) {
        const fireDmg = target.fireResist ? 0 : card.damages.fire;
        totalDmg += fireDmg * amplify;
        if (fireDmg > 0) parts.push(`火焰${fireDmg*amplify}`);
      }
      if (card.damages.fall) {
        const fallDmg = target.fallResist ? 0 : card.damages.fall;
        totalDmg += fallDmg * amplify;
        if (fallDmg > 0) parts.push(`摔落${fallDmg*amplify}`);
      }
      if (card.damages.true) { totalDmg += card.damages.true * amplify; parts.push(`真伤${card.damages.true*amplify}`); }
      
      target.hp = Math.max(0, target.hp - totalDmg);
      player.damageDealt += totalDmg;
      effectResult.damage = totalDmg;
      addLog(state, `${player.name} 对 ${target.name} 使用【烈焰弹】，造成${totalDmg}点伤害(${parts.join('+')})`);
      checkDeath(state, target, player);
    }
  }
  
  else if (card.id === 'volley') {
    if (target) {
      const allies = state.players.filter(p => p.alive && p.team === player.team).length;
      const dmg = card.value + (allies - 1) * 5;
      const dmgResult = calculateDamage(dmg * amplify, false);
      target.hp -= dmgResult.damage;
      player.damageDealt += dmgResult.damage;
      effectResult.damage = dmgResult.damage;
      addLog(state, `${player.name} 对 ${target.name} 使用【齐射】（${allies}名队友），造成${dmgResult.damage}点伤害`);
      checkDeath(state, target, player);
    }
  }
  
  else if (card.id === 'firework_crossbow') {
    if (target) {
      const percentDmg = Math.round(target.maxHp * card.percent / 100 * amplify);
      target.hp = Math.max(0, target.hp - percentDmg);
      player.damageDealt += percentDmg;
      effectResult.damage = percentDmg;
      effectResult.splashDamage = [];
      addLog(state, `${player.name} 对 ${target.name} 使用【烟花弩】，造成${percentDmg}点伤害(${card.percent}%血量)`);
      checkDeath(state, target, player);
      
      // 溅射伤害：对周围敌人
      const splashDmg = Math.round(target.maxHp * card.splashPercent / 100);
      state.players.filter(p => p.alive && p.id !== target.id && p.team !== player.team).forEach(sp => {
        const sDist = manhattanDistance(target.position, sp.position);
        if (sDist <= 2) {
          sp.hp = Math.max(0, sp.hp - splashDmg);
          player.damageDealt += splashDmg;
          effectResult.splashDamage.push({ id: sp.id, name: sp.name, damage: splashDmg });
          addLog(state, `${sp.name} 受到烟花弩溅射伤害${splashDmg}点`);
          checkDeath(state, sp, player);
        }
      });
    }
  }
  
  else if (card.id === 'wind_charge') {
    if (target) {
      const dmg = card.damage * amplify;
      target.hp = Math.max(0, target.hp - dmg);
      player.damageDealt += dmg;
      effectResult.damage = dmg;
      addLog(state, `${player.name} 对 ${target.name} 使用【风弹】，造成${dmg}点伤害`);
      checkDeath(state, target, player);
      // 下回合摔落伤害
      target.effects = target.effects || [];
      target.effects.push({ type: 'pending_fall_damage', damage: card.fallDamage, turn: state.turn + 1 });
      addLog(state, `${target.name} 将在下回合受到${card.fallDamage}点摔落伤害`);
    }
  }
  
  else if (card.id === 'shulker_bullet') {
    if (target) {
      target.effects = target.effects || [];
      target.effects.push({ type: 'disable_attack', duration: card.duration, canCleanse: true });
      target.effects.push({ type: 'pending_fall_damage', damage: card.fallDamage, turn: state.turn });
      addLog(state, `${player.name} 对 ${target.name} 使用【潜影弹】，${card.duration}回合不能普攻，回合结束时受${card.fallDamage}摔伤`);
    }
  }
  
  // --- 伤害类（普通） ---
  else if (card.type === 'damage') {
    if (target) {
      const dmgResult = calculateDamage(card.value * amplify, false);
      target.hp -= dmgResult.damage;
      player.damageDealt += dmgResult.damage;
      effectResult.damage = dmgResult.damage;
      effectResult.isCritical = dmgResult.isCritical;
      effectResult.trueDamage = card.type === 'true_damage';
      addLog(state, `${player.name} 对 ${target.name} 使用【${card.name}】，造成${dmgResult.damage}点伤害${dmgResult.isCritical ? '(暴击!)' : ''}`);
      checkDeath(state, target, player);
      // TNT矿车击飞效果
      if (card.disableAttack) {
        target.effects = target.effects || [];
        target.effects.push({ type: 'disable_attack', duration: card.disableAttack });
      }
    }
  }
  
  // --- 治疗类 ---
  else if (card.type === 'heal') {
    if (target) {
      const healVal = card.value * amplify;
      target.hp = Math.min(target.maxHp, target.hp + healVal);
      effectResult.heal = healVal;
      addLog(state, `${player.name} 对 ${target.name} 使用【${card.name}】，恢复${healVal}点生命`);
    }
  }
  
  // --- 水桶 ---
  else if (card.id === 'water_bucket') {
    if (target) {
      target.waterBuff = true;
      target.fireResist = true;
      target.fallResist = true;
      target.explosionResist = true;
      target.obsidianImmune = true;
      effectResult.buffs = ['火焰免疫', '摔落免疫', '爆炸减伤50%', '黑曜石免疫'];
      addLog(state, `${player.name} 对 ${target.name} 使用【水桶】：免疫火焰/摔落/黑曜石，爆炸减伤50%`);
    }
  }
  
  // --- 末影珍珠 ---
  else if (card.id === 'ender_pearl') {
    if (data.subAction === 'teleport' && data.targetPos) {
      if (canMoveTo(state.board, data.targetPos.x, data.targetPos.y)) {
        const occupied = state.players.some(p => p.alive && p.id !== player.id && p.position.x === data.targetPos.x && p.position.y === data.targetPos.y);
        if (!occupied) {
          const oldPos = { ...player.position };
          player.position = { x: data.targetPos.x, y: data.targetPos.y };
          const dist = manhattanDistance(oldPos, player.position);
          addLog(state, `${player.name} 使用【末影珍珠】位移${dist}格`);
          effectResult.teleport = true;
          effectResult.position = player.position;
        }
      }
    } else if (data.subAction === 'chase' && target) {
      // 追击：额外攻击一次
      const dmgResult = calculateDamage(player.attack, false);
      target.hp -= dmgResult.damage;
      player.damageDealt += dmgResult.damage;
      effectResult.damage = dmgResult.damage;
      effectResult.chase = true;
      addLog(state, `${player.name} 使用【末影珍珠】追击 ${target.name}，造成${dmgResult.damage}点伤害`);
      checkDeath(state, target, player);
    } else {
      // 默认无视负面效果 - 清除目标的黑曜石/岩浆桶/滴水石锥/铁砧效果
      if (target) {
        target.effects = (target.effects || []).filter(e => 
          !['stun', 'burn', 'pending_fall_damage'].includes(e.type) || 
          (e.type === 'stun' && e.source !== 'obsidian'));
        addLog(state, `${player.name} 使用【末影珍珠】清除了 ${target.name} 的负面效果`);
        effectResult.cleansed = true;
      }
    }
  }
  
  // --- 搭方块 ---
  else if (card.id === 'block') {
    if (target) {
      target.blockCharges = (target.blockCharges || 0) + 1;
      target.shield = (target.shield || 0) + 100; // 抵挡一次攻击用大护盾表示
      addLog(state, `${player.name} 对 ${target.name} 使用【搭方块】，抵挡一次攻击`);
      effectResult.blockCharges = target.blockCharges;
    }
  }
  
  // --- 闪 ---
  else if (card.id === 'dodge') {
    if (target) {
      target.dodgeCharges = (target.dodgeCharges || 0) + 1;
      addLog(state, `${player.name} 对 ${target.name} 使用【闪】，闪避一次伤害`);
    }
  }
  
  // --- 鱼竿 ---
  else if (card.id === 'fishing_rod') {
    if (target) {
      // 拉近目标到身边
      const pullX = Math.max(0, Math.min(7, player.position.x + (target.position.x > player.position.x ? 1 : -1)));
      const pullY = Math.max(0, Math.min(7, player.position.y + (target.position.y > player.position.y ? 1 : -1)));
      const occupied = state.players.some(p => p.alive && p.id !== target.id && p.position.x === pullX && p.position.y === pullY);
      if (!occupied) {
        const oldPos = { ...target.position };
        target.position = { x: pullX, y: pullY };
        addLog(state, `${player.name} 使用【鱼竿】将 ${target.name} 拉至(${pullX},${pullY})，下次伤害×2`);
        target.effects = target.effects || [];
        target.effects.push({ type: 'vulnerable', duration: 1, multiplier: 2 });
        effectResult.pulled = true;
        effectResult.position = target.position;
      }
    }
  }
  
  // --- 避雷针 ---
  else if (card.id === 'lightning_rod') {
    if (target) {
      target.effects = target.effects || [];
      target.effects.push({ type: 'lightning_trap', damage: card.damage * amplify, duration: card.duration });
      addLog(state, `${player.name} 对 ${target.name} 使用【避雷针】，有行动时受${card.damage*amplify}雷击，持续${card.duration}回合`);
    }
  }
  
  // --- 充能铁轨 ---
  else if (card.id === 'charged_rail') {
    player.amplifyNext = true;
    addLog(state, `${player.name} 使用【充能铁轨】，下一张牌效果×2`);
    effectResult.amplified = true;
  }
  
  // --- 天基屠龙炮 ---
  else if (card.id === 'tianji_dragon_cannon') {
    if (target) {
      // 秒杀
      target.hp = 0;
      player.damageDealt += target.maxHp; // 记录满血伤害
      effectResult.instakill = true;
      effectResult.damage = target.maxHp;
      addLog(state, `${player.name} 使用【天基屠龙炮】秒杀了 ${target.name}！`);
      checkDeath(state, target, player);
    }
  }
  
  // --- 生命之灵 ---
  else if (card.id === 'life_spirit') {
    if (player.hp >= 4) {
      send(player.ws || getWs(room, player.id), 'error', { message: '生命之灵只能在血量低于4时使用' });
      player.hand.push(card); // 归还卡牌
      return;
    }
    if (target) {
      if (target.hp > 10) {
        const drawn = drawCards(player.deck, 4);
        player.hand.push(...drawn.slice(0, Math.max(0, 10 - player.hand.length)));
        addLog(state, `${player.name} 使用【生命之灵】！对方血>10：抽4张卡并立即获得额外回合`);
        effectResult.extraTurn = true;
        effectResult.drawn = 4;
        // 不切换到下一个玩家，当前玩家再行动
        state.actionUsed = { move: false, attack: false, card: false, charge: false };
      } else if (target.hp > 4) {
        const drawn = drawCards(player.deck, 4);
        player.hand.push(...drawn.slice(0, Math.max(0, 10 - player.hand.length)));
        player.hp = Math.min(player.maxHp, player.hp + 5);
        addLog(state, `${player.name} 使用【生命之灵】！抽4张卡，回复5血，获得额外回合`);
        effectResult.extraTurn = true;
        effectResult.drawn = 4;
        effectResult.heal = 5;
        state.actionUsed = { move: false, attack: false, card: false, charge: false };
      } else {
        // 直接斩杀
        target.hp = 0;
        player.hp = Math.max(player.hp, Math.round(player.maxHp * 0.25));
        player.damageDealt += target.maxHp;
        effectResult.instakill = true;
        effectResult.damage = target.maxHp;
        effectResult.heal = Math.round(player.maxHp * 0.25) - (player.hp - Math.round(player.maxHp * 0.25));
        addLog(state, `${player.name} 使用【生命之灵】！直接斩杀 ${target.name}，恢复至25%血量`);
        checkDeath(state, target, player);
      }
    }
  }
  
  // --- 杀 ---
  else if (card.id === 'kill') {
    if (data.subAction === 'strong_attack') {
      player.guaranteedCrit = true;
      addLog(state, `${player.name} 使用【杀】-强普模式，下一次普攻必定暴击`);
      effectResult.strongAttack = true;
    } else {
      // 额外普攻
      if (target && target.alive) {
        const dist = manhattanDistance(player.position, target.position);
        if (dist <= player.attackRange) {
          let baseDamage = player.attack;
          const dmgResult = calculateDamage(baseDamage, false);
          target.hp -= dmgResult.damage;
          player.damageDealt += dmgResult.damage;
          effectResult.damage = dmgResult.damage;
          effectResult.isCritical = dmgResult.isCritical;
          addLog(state, `${player.name} 使用【杀】额外普攻 ${target.name}，造成${dmgResult.damage}点伤害`);
          checkDeath(state, target, player);
        }
      }
    }
  }
  
  // --- 牛奶 ---
  else if (card.id === 'milk') {
    if (target) {
      const removedEffects = (target.effects || []).filter(e => 
        ['stun', 'disable_attack', 'disable_skill', 'disable_draw', 'burn', 'dot', 'poison', 'freeze'].includes(e.type)
      );
      target.effects = (target.effects || []).filter(e => 
        !['stun', 'disable_attack', 'disable_skill', 'disable_draw', 'burn', 'dot', 'poison', 'freeze'].includes(e.type)
      );
      effectResult.cleansed = removedEffects.length;
      addLog(state, `${player.name} 对 ${target.name} 使用【牛奶】，解除了${removedEffects.length}个控制效果`);
    }
  }
  
  // --- 食物 ---
  else if (card.id === 'food') {
    if (target) {
      target.foodRegen = (target.foodRegen || 0) + card.duration;
      addLog(state, `${player.name} 对 ${target.name} 使用【食物】，每回合回复1点生命，持续${card.duration}回合`);
    }
  }
  
  // --- 信标 ---
  else if (card.id === 'beacon') {
    if (target) {
      target.beaconActive = true;
      target.attack += 5;
      target.defense = (target.defense || 0) + 3;
      addLog(state, `${player.name} 对 ${target.name} 使用【信标】：攻击+5，每回合+2血，防御+3`);
      effectResult.buffs = ['攻击+5', '每回合回2血', '防御+3'];
    }
  }
  
  // --- 红石 ---
  else if (card.id === 'redstone') {
    if (target) {
      // 刷新技能CD - 清除所有负面效果
      target.effects = (target.effects || []).filter(e => 
        ['vulnerable', 'beacon', 'regen'].includes(e.type)
      );
      addLog(state, `${player.name} 对 ${target.name} 使用【红石】，刷新所有技能CD`);
    }
  }
  
  // --- 末影飞雷神 ---
  else if (card.id === 'ender_thunder') {
    if (target) {
      target.enderThunderActive = true;
      target.counterCharges = 0;
      addLog(state, `${player.name} 对 ${target.name} 使用【末影飞雷神】，被攻击2次后闪避下一次攻击`);
    }
  }
  
  // --- 望远镜 ---
  else if (card.id === 'telescope') {
    if (target && target.hand.length > 0) {
      const stealCount = Math.min(2, target.hand.length);
      if (data.subAction === 'destroy') {
        // 废除2张牌
        const destroyed = target.hand.splice(0, stealCount);
        effectResult.destroyed = destroyed.length;
        addLog(state, `${player.name} 对 ${target.name} 使用【望远镜】，废除了${destroyed.length}张牌`);
      } else {
        // 抽2张牌
        const stolen = target.hand.splice(0, stealCount);
        player.hand.push(...stolen.slice(0, Math.max(0, 10 - player.hand.length)));
        effectResult.stolen = stolen.length;
        addLog(state, `${player.name} 对 ${target.name} 使用【望远镜】，抽了${stolen.length}张牌`);
      }
    }
  }
  
  // --- 箱子矿车 ---
  else if (card.id === 'chest_minecart') {
    if (target) {
      target.chestMinecartActive = true;
      addLog(state, `${player.name} 对 ${target.name} 使用【箱子矿车】，每回合多抽1张牌（永久）`);
    }
  }
  
  // --- 跳劈 ---
  else if (card.id === 'jump_crit') {
    if (target) {
      target.guaranteedCrit = true;
      addLog(state, `${player.name} 对 ${target.name} 使用【跳劈】，下一次普攻必定暴击`);
    }
  }
  
  // --- 抽牌 ---
  else if (card.type === 'draw') {
    if (target) {
      const drawCount = card.value * amplify;
      const drawn = drawCards(target.deck, drawCount);
      target.hand.push(...drawn.slice(0, Math.max(0, 10 - target.hand.length)));
      effectResult.drawn = drawn.length;
      addLog(state, `${player.name} 对 ${target.name} 使用【${card.name}】，抽${drawn.length}张牌`);
    }
  }
  
  // 广播卡牌使用事件
  broadcastGameState(room, {
    event: 'use_card',
    playerId: player.id,
    card: card,
    targetId: data.targetId,
    targetPos: data.targetPos,
    subAction: data.subAction,
    effect: effectResult,
    targetHp: target ? target.hp : undefined
  });
  
  // 记录战斗日志
  state.log.push({
    turn: state.turn,
    player: player.name,
    action: 'use_card',
    cardName: card.name,
    cardEffect: card.description,
    target: target ? target.name : '未知',
    effect: effectResult,
    timestamp: Date.now()
  });
  
  checkGameOver(room);
}

function handleCharge(room, player) {
  const state = room.state;
  if (state.actionUsed.charge) {
    send(player.ws || getWs(room, player.id), 'error', { message: '本回合已蓄力过' });
    return;
  }
  
  if (player.chargeLevel > 0) {
    send(player.ws || getWs(room, player.id), 'error', { message: '已有蓄力层数' });
    return;
  }
  
  player.chargeLevel = 1;
  state.actionUsed.charge = true;
  
  addLog(state, `${player.name} 进行蓄力，下次攻击伤害翻倍`);
  
  broadcastGameState(room, {
    event: 'charge',
    playerId: player.id,
    chargeLevel: player.chargeLevel
  });
}

function handleUseSkill(room, player, data) {
  const state = room.state;
  const ws = player.ws || getWs(room, player.id);
  const charAbilities = player.character && player.character.abilities ? player.character.abilities : [];
  const charUltimate = player.character && player.character.ultimate ? player.character.ultimate : null;
  
  // 初始化冷却
  if (!player.skillCooldowns) player.skillCooldowns = {};
  if (!player.skillFlags) player.skillFlags = {};
  
  const skillId = data.skillId;
  
  // 查找技能
  let ability = charAbilities.find(a => a.id === skillId);
  let isUltimate = false;
  if (!ability && charUltimate && charUltimate.id === skillId) {
    ability = charUltimate;
    isUltimate = true;
  }
  
  if (!ability) {
    send(ws, 'error', { message: '技能不存在' });
    return;
  }
  
  // 检查CD
  const currentCD = player.skillCooldowns[skillId] || 0;
  if (currentCD > 0) {
    send(ws, 'error', { message: `${ability.name} 冷却中（剩余${currentCD}回合）` });
    return;
  }
  
  // 检查眩晕/技能禁用
  if (player.effects && player.effects.some(e => e.type === 'disable_skill')) {
    send(ws, 'error', { message: '被禁用技能' });
    return;
  }
  
  let success = false;
  const targets = [];
  let bonusDamage = 0;
  
  switch (skillId) {
    case 'door_shield':
      // 门板：对1格内所有目标造成3伤害，本回合免疫伤害和控制，强化下一次普攻为暴击
      state.players.forEach(target => {
        if (target.id === player.id || !target.alive) return;
        if (manhattanDistance(player.position, target.position) <= 1) {
          target.hp -= 3;
          player.damageDealt += 3;
          targets.push({ id: target.id, damage: 3 });
          checkDeath(state, target, player);
        }
      });
      player.doorShieldActive = true;
      player.guaranteedCrit = true;
      addLog(state, `${player.name} 使用【门板】！对周围敌人造成3伤害，本回合免疫伤害，下次普攻必暴击`);
      if (targets.length === 0) {
        addLog(state, `门板范围内没有敌人`);
      }
      success = true;
      break;
      
    case 'ender_pearl':
      // 末影珍珠：位移到4格内的一个地图块，刷新普攻次数
      const pearlX = data.targetX;
      const pearlY = data.targetY;
      if (pearlX === undefined || pearlY === undefined) {
        send(ws, 'error', { message: '请选择目标位置' });
        return;
      }
      const pearlDist = manhattanDistance(player.position, { x: pearlX, y: pearlY });
      if (pearlDist > 4) {
        send(ws, 'error', { message: '末影珍珠位移范围4格' });
        return;
      }
      if (!canMoveTo(state.board, pearlX, pearlY)) {
        send(ws, 'error', { message: '目标位置不可达' });
        return;
      }
      // 检查目标位置是否有其他玩家
      const occupantAtPearl = state.players.find(p => p.alive && p.id !== player.id && p.position.x === pearlX && p.position.y === pearlY);
      if (occupantAtPearl) {
        send(ws, 'error', { message: '目标位置已有其他棋子' });
        return;
      }
      
      player.position = { x: pearlX, y: pearlY };
      // 刷新普攻次数
      state.actionUsed.attack = false;
      player.pearlRefreshedAttack = true;
      player.skillFlags.usedPearl = true;
      addLog(state, `${player.name} 使用【末影珍珠】瞬移到(${pearlX+1},${pearlY+1})，刷新普攻次数`);
      success = true;
      break;
      
    case 'minecart':
      // 矿车：向十字方向冲刺3格，对途中目标牵引并造成6伤害
      const px = player.position.x;
      const py = player.position.y;
      const directions = [
        { dx: 0, dy: -1, name: '上' },  // 上
        { dx: 0, dy: 1, name: '下' },   // 下
        { dx: -1, dy: 0, name: '左' },  // 左
        { dx: 1, dy: 0, name: '右' }    // 右
      ];
      
      const hitEnemies = new Map(); // id -> { enemy, origPos, hitOrder }
      let hitOrder = 0;
      
      directions.forEach(dir => {
        for (let step = 1; step <= 3; step++) {
          const cx = px + dir.dx * step;
          const cy = py + dir.dy * step;
          if (cx < 0 || cx >= 8 || cy < 0 || cy >= 8) break;
          // Stop at unwalkable terrain
          if (!canMoveTo(state.board, cx, cy)) break;
          
          const enemy = state.players.find(p => 
            p.alive && p.id !== player.id && p.position.x === cx && p.position.y === cy
          );
          if (enemy && !hitEnemies.has(enemy.id)) {
            hitEnemies.set(enemy.id, { enemy, origPos: { x: cx, y: cy }, hitOrder: hitOrder++ });
          }
        }
      });
      
      if (hitEnemies.size === 0) {
        addLog(state, `${player.name} 使用【矿车】冲刺，但没有击中任何敌人`);
      } else {
        addLog(state, `${player.name} 使用【矿车】向十字方向冲刺！`);
        hitEnemies.forEach(({ enemy, origPos }) => {
          enemy.hp -= 6;
          player.damageDealt += 6;
          targets.push({ id: enemy.id, damage: 6 });
          // 牵引：向玩家方向拉1格
          const pullX = origPos.x + Math.sign(px - origPos.x);
          const pullY = origPos.y + Math.sign(py - origPos.y);
          const withinBounds = pullX >= 0 && pullX < 8 && pullY >= 0 && pullY < 8;
          const targetOccupied = withinBounds && state.players.some(p => 
            p.alive && p.id !== enemy.id && p.position.x === pullX && p.position.y === pullY
          );
          if (withinBounds && canMoveTo(state.board, pullX, pullY) && !targetOccupied) {
            enemy.position = { x: pullX, y: pullY };
            addLog(state, `${enemy.name} 被矿车牵引到(${pullX+1},${pullY+1})`);
          }
          checkDeath(state, enemy, player);
        });
        addLog(state, `矿车对${hitEnemies.size}个敌人各造成6伤害`);
      }
      player.skillFlags.usedMinecart = true;
      success = true;
      break;
      
    case 'netherite_sword':
      // 大招：下界合金剑 - 对2格内所有敌人造成6伤害，本回合使用过末影珍珠和矿车时伤害*2
      let swordDmg = 6;
      const usedPearl = player.skillFlags.usedPearl || false;
      const usedMinecart = player.skillFlags.usedMinecart || false;
      if (usedPearl && usedMinecart) {
        swordDmg = 12;
      }
      
      state.players.forEach(target => {
        if (target.id === player.id || !target.alive) return;
        if (manhattanDistance(player.position, target.position) <= 2) {
          target.hp -= swordDmg;
          player.damageDealt += swordDmg;
          targets.push({ id: target.id, damage: swordDmg });
          checkDeath(state, target, player);
        }
      });
      
      if (targets.length === 0) {
        addLog(state, `${player.name} 使用【下界合金剑】但范围内没有敌人`);
      } else {
        const comboText = (usedPearl && usedMinecart) ? '（combo：伤害翻倍！）' : '';
        addLog(state, `${player.name} 使用大招【下界合金剑】！对${targets.length}个敌人各造成${swordDmg}伤害${comboText}`);
      }
      success = true;
      bonusDamage = swordDmg;
      break;
      
    // ============ 金契傀儡技能 ============
    case 'flying_knife':
      // 飞刀：向3格内一个目标造成4伤害，使其下回合只能移动1格
      var knifeTargetId = data.targetId;
      if (!knifeTargetId) {
        send(ws, 'error', { message: '请选择目标' });
        return;
      }
      var knifeTarget = state.players.find(p => p.id === knifeTargetId && p.alive);
      if (!knifeTarget) {
        send(ws, 'error', { message: '目标无效' });
        return;
      }
      if (manhattanDistance(player.position, knifeTarget.position) > 3) {
        send(ws, 'error', { message: '飞刀范围3格' });
        return;
      }
      if (knifeTarget.id === player.id) {
        send(ws, 'error', { message: '不能以自己为目标' });
        return;
      }
      
      knifeTarget.hp -= 4;
      player.damageDealt += 4;
      // 添加移动限制效果（持续1回合，本回合开始生效到下回合）
      if (!knifeTarget.effects) knifeTarget.effects = [];
      knifeTarget.effects.push({ type: 'move_restricted', duration: 2 });
      // 记录本回合被飞刀击中（用于践踏combo）
      if (!player.knifeHitTargetsThisTurn) player.knifeHitTargetsThisTurn = [];
      player.knifeHitTargetsThisTurn.push(knifeTarget.id);
      targets.push({ id: knifeTarget.id, damage: 4 });
      addLog(state, `${player.name} 使用【飞刀】对${knifeTarget.name}造成4伤害，${knifeTarget.name}下回合只能移动1格`);
      checkDeath(state, knifeTarget, player);
      success = true;
      break;
      
    case 'stomp':
      // 践踏：对1格内所有敌人造成3伤害+眩晕1回合，上回合被飞刀击中则+2
      if (!player.knifeHitTargetsLastTurn) player.knifeHitTargetsLastTurn = [];
      state.players.forEach(target => {
        if (target.id === player.id || !target.alive) return;
        if (manhattanDistance(player.position, target.position) <= 1) {
          var stompDmg = 3;
          if (player.knifeHitTargetsLastTurn.includes(target.id)) {
            stompDmg += 2;
          }
          target.hp -= stompDmg;
          player.damageDealt += stompDmg;
          targets.push({ id: target.id, damage: stompDmg });
          // 眩晕1回合
          if (!target.effects) target.effects = [];
          target.effects.push({ type: 'stun', duration: 2 });
          checkDeath(state, target, player);
        }
      });
      if (targets.length === 0) {
        addLog(state, `${player.name} 使用【践踏】，但范围内没有敌人`);
      } else {
        addLog(state, `${player.name} 使用【践踏】！对${targets.length}个敌人造成伤害并眩晕1回合`);
      }
      success = true;
      break;
      
    case 'grant_shield':
      // 赐盾：位移2格，为3格内一名友军增加5护盾
      var shieldMoveX = data.targetX;
      var shieldMoveY = data.targetY;
      
      if (shieldMoveX === undefined || shieldMoveY === undefined) {
        send(ws, 'error', { message: '请选择位移位置' });
        return;
      }
      
      var shieldMoveDist = manhattanDistance(player.position, { x: shieldMoveX, y: shieldMoveY });
      if (shieldMoveDist > 2) {
        send(ws, 'error', { message: '赐盾位移范围2格' });
        return;
      }
      if (!canMoveTo(state.board, shieldMoveX, shieldMoveY)) {
        send(ws, 'error', { message: '位移目标位置不可达' });
        return;
      }
      var occupantAtShield = state.players.find(p => p.alive && p.id !== player.id && p.position.x === shieldMoveX && p.position.y === shieldMoveY);
      if (occupantAtShield) {
        send(ws, 'error', { message: '位移目标位置已有其他棋子' });
        return;
      }
      
      // 执行位移
      player.position = { x: shieldMoveX, y: shieldMoveY };
      
      // 自动寻找3格内最近的友军加护盾
      var bestAlly = null;
      var bestAllyDist = 999;
      state.players.forEach(p => {
        if (!p.alive || p.id === player.id) return;
        // 同队为友军（1v1模式下对方是敌人）
        var isAlly = (room.mode === '2v2') ? (p.team === player.team) : false;
        if (!isAlly && room.mode !== '2v2') return;
        var distToAlly = manhattanDistance(player.position, p.position);
        if (distToAlly <= 3 && distToAlly < bestAllyDist) {
          bestAlly = p;
          bestAllyDist = distToAlly;
        }
      });
      
      if (bestAlly) {
        bestAlly.shield = (bestAlly.shield || 0) + 5;
        addLog(state, `${player.name} 使用【赐盾】位移到(${shieldMoveX+1},${shieldMoveY+1})，为${bestAlly.name}增加5护盾`);
      } else {
        addLog(state, `${player.name} 使用【赐盾】位移到(${shieldMoveX+1},${shieldMoveY+1})，范围内无友军`);
      }
      success = true;
      break;
      
    case 'clock_of_time':
      // 大招：时之钟 - 周围2格所有敌人眩晕1回合
      state.players.forEach(target => {
        if (target.id === player.id || !target.alive) return;
        if (manhattanDistance(player.position, target.position) <= 2) {
          if (!target.effects) target.effects = [];
          target.effects.push({ type: 'stun', duration: 2 });
          targets.push({ id: target.id, damage: 0 });
        }
      });
      if (targets.length === 0) {
        addLog(state, `${player.name} 使用大招【时之钟】但范围内没有敌人`);
      } else {
        addLog(state, `${player.name} 使用大招【时之钟】！周围${targets.length}个敌人眩晕1回合`);
      }
      success = true;
      break;
      
    default:
      send(ws, 'error', { message: '未知技能' });
      return;
  }
  
  if (success) {
    // 设置冷却
    const cd = isUltimate ? (charUltimate ? charUltimate.cd : 6) : (ability ? ability.cd : 3);
    player.skillCooldowns[skillId] = cd;
    
    broadcastGameState(room, {
      event: 'skill_used',
      playerId: player.id,
      skillId: skillId,
      targets: targets,
      bonusDamage: bonusDamage
    });
  }
}

function handleEndTurn(room, player) {
  const state = room.state;
  
  // 清除当前玩家的回合超时计时器
  if (state.turnTimer) {
    clearTimeout(state.turnTimer);
    state.turnTimer = null;
  }
  
  // 处理所有持续效果
  state.players.forEach(p => {
    if (!p.alive || !p.effects) return;
    
    p.effects = p.effects.filter(e => {
      let shouldKeep = true;
      
      // 中毒/燃烧/持续伤害
      if (['poison', 'burn', 'dot'].includes(e.type)) {
        let dmg = e.damage || 0;
        if (e.type === 'burn' && p.fireResist) dmg = 0;
        if (dmg > 0) {
          p.hp = Math.max(0, p.hp - dmg);
          addLog(state, `${p.name} 受到${e.type === 'burn' ? '燃烧' : e.type === 'dot' ? '持续' : '中毒'}伤害${dmg}点`);
          checkDeath(state, p, state.players[state.currentPlayerIndex]);
        }
        e.duration--;
        shouldKeep = e.duration > 0;
      }
      
      // 眩晕/不能行动
      if (e.type === 'stun') {
        e.duration--;
        shouldKeep = e.duration > 0;
        if (!shouldKeep) addLog(state, `${p.name} 的眩晕效果已解除`);
      }
      
      // 移动限制（飞刀效果）
      if (e.type === 'move_restricted') {
        e.duration--;
        shouldKeep = e.duration > 0;
        if (!shouldKeep) addLog(state, `${p.name} 的移动限制已解除`);
      }
      
      // 不能普攻
      if (e.type === 'disable_attack') {
        e.duration--;
        shouldKeep = e.duration > 0;
        if (!shouldKeep) addLog(state, `${p.name} 可以普攻了`);
      }
      
      // 不能用技能
      if (e.type === 'disable_skill') {
        e.duration--;
        shouldKeep = e.duration > 0;
      }
      
      // 不能抽牌
      if (e.type === 'disable_draw') {
        e.duration--;
        shouldKeep = e.duration > 0;
      }
      
      // 脆弱（下次受伤翻倍）
      if (e.type === 'vulnerable') {
        e.duration--;
        shouldKeep = e.duration > 0;
      }
      
      // 避雷针陷阱
      if (e.type === 'lightning_trap') {
        e.duration--;
        shouldKeep = e.duration > 0;
      }
      
      // 风弹/潜影弹延迟摔落伤害
      if (e.type === 'pending_fall_damage' && e.turn === state.turn) {
        const fallDmg = p.fallResist ? 0 : e.damage;
        if (fallDmg > 0) {
          p.hp = Math.max(0, p.hp - fallDmg);
          addLog(state, `${p.name} 受到摔落伤害${fallDmg}点`);
          checkDeath(state, p, state.players[state.currentPlayerIndex]);
        }
        shouldKeep = false;
      }
      
      return shouldKeep;
    });
    
    // 食物效果
    if (p.foodRegen > 0) {
      p.hp = Math.min(p.maxHp, p.hp + 1);
      p.foodRegen--;
      addLog(state, `${p.name} 食物效果回复1点生命`);
    }
    
    // 信标效果
    if (p.beaconActive) {
      p.hp = Math.min(p.maxHp, p.hp + 2);
      addLog(state, `${p.name} 信标回复2点生命`);
    }
    
    // 门板免疫：在当前玩家回合结束后解除
    if (p.doorShieldActive && p.id === player.id) {
      p.doorShieldActive = false;
    }
    
    // 飞刀命中追踪：回合切换
    if (p.id === player.id || (p.isAI && p === player)) {
      p.knifeHitTargetsLastTurn = [...(p.knifeHitTargetsThisTurn || [])];
      p.knifeHitTargetsThisTurn = [];
    }
    
    // 技能冷却递减（只有当前玩家触发冷却递减）
    if (p.id === player.id || (p.isAI && p === player)) {
      if (p.skillCooldowns) {
        Object.keys(p.skillCooldowns).forEach(key => {
          if (p.skillCooldowns[key] > 0) {
            p.skillCooldowns[key]--;
          }
        });
      }
      // 重置技能标记
      p.skillFlags = {};
      p.pearlRefreshedAttack = false;
    }
  });
  
  // 切换到下一个存活玩家
  let nextIndex = state.currentPlayerIndex;
  let attempts = 0;
  do {
    nextIndex = (nextIndex + 1) % state.players.length;
    attempts++;
  } while (!state.players[nextIndex].alive && attempts < state.players.length);
  
  const isNextTurn = nextIndex <= state.currentPlayerIndex;
  
  if (isNextTurn) {
    state.turn++;
  }
  
  state.currentPlayerIndex = nextIndex;
  const nextPlayer = state.players[nextIndex];
  
  // 重置行动状态
  state.actionUsed = { move: false, attack: false, card: false, charge: false };
  
  // 抽牌：每回合抽2张，先手第一回合不抽
  // 检查 disable_draw 效果
  const hasDrawDisabled = nextPlayer.effects && nextPlayer.effects.some(e => e.type === 'disable_draw');
  const baseDraw = nextPlayer.chestMinecartActive ? 3 : 2;
  
  if (!hasDrawDisabled && (state.turn > 1 || state.players.filter(p => p.alive).length < state.players.length)) {
    const drawn = drawCards(nextPlayer.deck, baseDraw);
    const space = 10 - nextPlayer.hand.length;
    nextPlayer.hand.push(...drawn.slice(0, space));
    if (drawn.length > space) {
      nextPlayer.deck.unshift(...drawn.slice(space));
    }
    if (nextPlayer.chestMinecartActive && drawn.length > 2) {
      addLog(state, `${nextPlayer.name} 的箱子矿车多抽了1张牌`);
    }
  }
  
  // 检查眩晕效果 (stun: 不能行动但可以抽牌/蓄力)
  const isStunned = nextPlayer.effects && nextPlayer.effects.some(e => e.type === 'stun');
  if (isStunned) {
    const stunEffect = nextPlayer.effects.find(e => e.type === 'stun');
    addLog(state, `${nextPlayer.name} 被眩晕，跳过行动`);
    addLog(state, `--- 第${state.turn}回合 - ${nextPlayer.name}的回合 ---`);
    
    broadcastGameState(room, {
      event: 'turn_change',
      currentPlayerId: nextPlayer.id,
      turn: state.turn,
      drawnCards: hasDrawDisabled ? 0 : baseDraw,
      stunned: true
    });
    
    // 自动结束回合
    setTimeout(() => handleEndTurn(room, nextPlayer), 1500);
    return;
  }
  
  addLog(state, `--- 第${state.turn}回合 - ${nextPlayer.name}的回合 ---`);
  
  broadcastGameState(room, {
    event: 'turn_change',
    currentPlayerId: nextPlayer.id,
    turn: state.turn,
    drawnCards: hasDrawDisabled ? 0 : baseDraw
  });
  
  // 启动20秒回合倒计时（所有玩家包括AI）
  state.aiTimedOut = false;
  state.turnTimer = setTimeout(() => {
    addLog(state, `${nextPlayer.name} 的回合时间耗尽！自动跳过`);
    state.turnTimer = null;
    state.aiTimedOut = true;  // 标记AI超时，阻止后续AI操作
    handleEndTurn(room, nextPlayer);
  }, TURN_TIME_LIMIT);
  
  // AI 自动行动 (内部有1200ms思考延迟+操作延迟)
  setTimeout(() => {
    checkAITurn(room);
  }, 1000);
  
  checkGameOver(room);
}

// ============ 死亡和胜利检查 ============
function checkDeath(state, target, killer) {
  if (target.hp <= 0 && target.alive) {
    target.alive = false;
    target.hp = 0;
    addLog(state, `${target.name} 被击败了!`);
    
    if (killer) {
      killer.kills++;
      addLog(state, `${killer.name} 击败了 ${target.name}!`);
      
      // 多人模式中击败角色可以抽三张牌
      if (state.mode !== '1v1' || state.players.length > 2) {
        const drawn = drawCards(killer.deck, 3);
        const space = 10 - killer.hand.length;
        killer.hand.push(...drawn.slice(0, space));
        addLog(state, `${killer.name} 击败对手，抽3张牌`);
      }
    }
  }
}

function checkGameOver(room) {
  const state = room.state;
  
  // 检查胜利条件
  let winnerTeams = new Set();
  let alivePlayers = state.players.filter(p => p.alive);
  
  if (state.mode === '1v1') {
    if (alivePlayers.length <= 1) {
      state.winner = alivePlayers[0] ? alivePlayers[0].id : null;
    }
  } else if (state.mode === '2v2') {
    const aliveTeams = new Set(alivePlayers.map(p => p.team));
    if (aliveTeams.size <= 1) {
      state.winner = aliveTeams.size === 1 ? [...aliveTeams][0] : null;
    }
  } else {
    // 4人乱斗 - 最后一人存活
    if (alivePlayers.length <= 1) {
      state.winner = alivePlayers[0] ? alivePlayers[0].id : null;
    }
  }
  
  if (state.winner !== null) {
    handleGameOver(room);
  }
}

function handleGameOver(room) {
  const state = room.state;
  
  // 清除回合计时器
  if (state.turnTimer) {
    clearTimeout(state.turnTimer);
    state.turnTimer = null;
  }
  
  const winnerId = state.winner;
  
  // 计算奖励
  const results = state.players.map(p => {
    let gems = 0;
    let isWinner = false;
    
    if (state.mode === '2v2') {
      const winnerTeam = typeof winnerId === 'number' && state.players.some(p => p.team === winnerId) ? winnerId : null;
      isWinner = p.team === winnerTeam;
    } else {
      isWinner = p.id === winnerId;
    }
    
    if (isWinner) {
      gems += 10; // 胜利奖励10绿宝石
      if (p.damageDealt > 100) {
        gems += 20; // 伤害超100额外20绿宝石
      }
      gems += p.kills * 10; // 每击杀额外10绿宝石
    }
    
    return {
      id: p.id,
      name: p.name,
      isAI: p.isAI,
      isWinner,
      damageDealt: p.damageDealt,
      kills: p.kills,
      gems
    };
  });
  
  // 给真实玩家发放绿宝石
  results.forEach(r => {
    if (!r.isAI && r.gems > 0) {
      const player = [...lobby.players.values()].find(lp => lp.id === r.id);
      if (player) {
        player.gems += r.gems;
      }
    }
  });
  
  // 广播游戏结束
  room.players.forEach(p => {
    if (p.ws) {
      send(p.ws, 'game_over', {
        results,
        winnerId,
        mode: state.mode
      });
    }
  });
  
  state.started = false;
}

// ============ AI 逻辑 ============
function checkAITurn(room) {
  const state = room.state;
  if (!state || !state.started) return;
  
  const current = state.players[state.currentPlayerIndex];
  if (!current || !current.isAI || !current.alive) return;
  
  // 超时检查
  if (state.aiTimedOut) {
    handleEndTurn(room, current);
    return;
  }
  
  // 广播AI思考中
  broadcastGameState(room, {
    event: 'ai_thinking',
    playerId: current.id,
    playerName: current.name
  });
  
  // AI 延迟后开始决策
  setTimeout(() => {
    aiTakeTurn(room, current);
  }, 1200);
}

function aiTakeTurn(room, aiPlayer) {
  const state = room.state;
  
  // 确认当前仍是此AI的回合（防止超时后的延迟回调）
  const currentTurnPlayer = state.players[state.currentPlayerIndex];
  if (!currentTurnPlayer || currentTurnPlayer.id !== aiPlayer.id || !currentTurnPlayer.alive) return;
  
  // 超时检查：如果AI回合已经超时，立即结束
  if (state.aiTimedOut) {
    handleEndTurn(room, aiPlayer);
    return;
  }
  
  const enemies = state.players.filter(p => p.alive && p.id !== aiPlayer.id && p.team !== aiPlayer.team);
  
  if (enemies.length === 0) {
    handleEndTurn(room, aiPlayer);
    return;
  }
  
  // 找到最近的敌人和最低血的敌人
  let nearestEnemy = enemies[0];
  let weakestEnemy = enemies[0];
  let minDist = manhattanDistance(aiPlayer.position, nearestEnemy.position);
  enemies.forEach(e => {
    const d = manhattanDistance(aiPlayer.position, e.position);
    if (d < minDist) { minDist = d; nearestEnemy = e; }
    if (e.hp < weakestEnemy.hp) weakestEnemy = e;
  });
  
  // 1. 尝试使用卡牌 - AI可以使用多张卡牌
  if (aiPlayer.hand.length > 0) {
    const damageTypes = ['damage', 'true_damage', 'fall_damage', 'wind', 'multi_damage', 'volley', 'percent_damage'];
    const dotTypes = ['burn', 'dot'];
    const stunTypes = ['stun', 'disable_attack', 'disable_skill', 'disable_draw'];
    const healTypes = ['heal'];
    const selfBuffTypes = ['dodge', 'block', 'kill', 'jump_crit', 'food', 'beacon', 'water_bucket', 'ender_thunder'];
    
    // 优先：传说卡牌
    const legendaryCard = aiPlayer.hand.find(c => c.rarity === 'legendary');
    if (legendaryCard && minDist <= (legendaryCard.range || 3)) {
      const target = legendaryCard.type === 'heal' ? aiPlayer : nearestEnemy;
      handleUseCard(room, aiPlayer, {
        cardUid: legendaryCard.uid,
        targetId: target.id
      });
      setTimeout(() => aiTakeTurn(room, aiPlayer), 1800);
      return;
    }
    
    // 史诗伤害卡
    const epicDmgCard = aiPlayer.hand.find(c => c.rarity === 'epic' && (damageTypes.includes(c.type) || dotTypes.includes(c.type)));
    if (epicDmgCard && minDist <= (epicDmgCard.range || 3)) {
      handleUseCard(room, aiPlayer, {
        cardUid: epicDmgCard.uid,
        targetId: nearestEnemy.id
      });
      setTimeout(() => aiTakeTurn(room, aiPlayer), 1800);
      return;
    }
    
    // 充能铁轨优先使用
    const amplifyCard = aiPlayer.hand.find(c => c.id === 'charged_rail');
    if (amplifyCard && aiPlayer.hand.some(c => c.id !== 'charged_rail' && damageTypes.includes(c.type))) {
      handleUseCard(room, aiPlayer, {
        cardUid: amplifyCard.uid,
        targetId: aiPlayer.id
      });
      setTimeout(() => aiTakeTurn(room, aiPlayer), 1800);
      return;
    }
    
    // 控制卡牌
    const controlCard = aiPlayer.hand.find(c => stunTypes.includes(c.type));
    if (controlCard && minDist <= (controlCard.range || 3) && nearestEnemy.hp > 30) {
      handleUseCard(room, aiPlayer, {
        cardUid: controlCard.uid,
        targetId: nearestEnemy.id
      });
      setTimeout(() => aiTakeTurn(room, aiPlayer), 1800);
      return;
    }
    
    // 伤害卡
    const damageCard = aiPlayer.hand.find(c => damageTypes.includes(c.type));
    if (damageCard && minDist <= (damageCard.range || 3)) {
      handleUseCard(room, aiPlayer, {
        cardUid: damageCard.uid,
        targetId: nearestEnemy.id
      });
      setTimeout(() => aiTakeTurn(room, aiPlayer), 1800);
      return;
    }
    
    // DOT卡
    const dotCard = aiPlayer.hand.find(c => dotTypes.includes(c.type));
    if (dotCard && minDist <= (dotCard.range || 3) && nearestEnemy.hp > 20) {
      handleUseCard(room, aiPlayer, {
        cardUid: dotCard.uid,
        targetId: nearestEnemy.id
      });
      setTimeout(() => aiTakeTurn(room, aiPlayer), 1800);
      return;
    }
    
    // 治疗卡 (HP低于50%时使用)
    if (aiPlayer.hp < aiPlayer.maxHp * 0.5) {
      const healCard = aiPlayer.hand.find(c => healTypes.includes(c.type));
      if (healCard) {
        handleUseCard(room, aiPlayer, {
          cardUid: healCard.uid,
          targetId: aiPlayer.id
        });
        setTimeout(() => aiTakeTurn(room, aiPlayer), 1800);
        return;
      }
    }
    
    // 自我增益卡
    const selfBuffCard = aiPlayer.hand.find(c => selfBuffTypes.includes(c.id));
    if (selfBuffCard) {
      handleUseCard(room, aiPlayer, {
        cardUid: selfBuffCard.uid,
        targetId: aiPlayer.id
      });
      setTimeout(() => aiTakeTurn(room, aiPlayer), 1800);
      return;
    }
    
    // 任意可用卡牌
    const anyCard = aiPlayer.hand.find(c => (c.range || 3) >= minDist || c.type === 'draw');
    if (anyCard) {
      handleUseCard(room, aiPlayer, {
        cardUid: anyCard.uid,
        targetId: anyCard.type === 'heal' ? aiPlayer.id : nearestEnemy.id
      });
      setTimeout(() => aiTakeTurn(room, aiPlayer), 1800);
      return;
    }
  }
  
  // 2. 尝试攻击
  if (!state.actionUsed.attack && minDist <= aiPlayer.attackRange) {
    const cell = state.board[aiPlayer.position.y][aiPlayer.position.x];
    const hasAttackDisable = aiPlayer.effects && aiPlayer.effects.some(e => e.type === 'disable_attack');
    if (!(cell.effect && cell.effect.type === 'no_attack') && !hasAttackDisable) {
      handleAttack(room, aiPlayer, { targetId: nearestEnemy.id });
      setTimeout(() => aiTakeTurn(room, aiPlayer), 1200);
      return;
    }
  }
  
  // 3. 尝试移动靠近敌人
  if (!state.actionUsed.move) {
    const bestMove = findBestMove(state.board, aiPlayer, nearestEnemy, state);
    if (bestMove) {
      handleMove(room, aiPlayer, { target: bestMove });
      setTimeout(() => aiTakeTurn(room, aiPlayer), 1000);
      return;
    }
  }
  
  // 4. 蓄力
  if (!state.actionUsed.charge && aiPlayer.chargeLevel === 0 && minDist <= aiPlayer.attackRange + 1) {
    handleCharge(room, aiPlayer);
    setTimeout(() => aiTakeTurn(room, aiPlayer), 800);
    return;
  }
  
  // 5. 结束回合
  handleEndTurn(room, aiPlayer);
}

function findBestMove(board, aiPlayer, enemy, state) {
  const moves = [];
  const range = aiPlayer.moveRange;
  
  for (let dx = -range; dx <= range; dx++) {
    for (let dy = -range; dy <= range; dy++) {
      if (dx === 0 && dy === 0) continue;
      if (Math.abs(dx) + Math.abs(dy) > range) continue;
      
      const nx = aiPlayer.position.x + dx;
      const ny = aiPlayer.position.y + dy;
      
      if (!canMoveTo(board, nx, ny)) continue;
      const occupied = state.players.some(p => p.alive && p.id !== aiPlayer.id && p.position.x === nx && p.position.y === ny);
      if (occupied) continue;
      
      const dist = Math.abs(nx - enemy.position.x) + Math.abs(ny - enemy.position.y);
      moves.push({ x: nx, y: ny, dist });
    }
  }
  
  moves.sort((a, b) => a.dist - b.dist);
  return moves[0] || null;
}

// ============ 辅助函数 ============
function findPlayerRoom(playerId) {
  for (const room of lobby.rooms.values()) {
    if (room.players.some(p => p.id === playerId)) return room;
  }
  return null;
}

function getWs(room, playerId) {
  const p = room.players.find(p => p.id === playerId);
  return p ? p.ws : null;
}

function addLog(state, message) {
  state.log.push({
    turn: state.turn,
    message,
    timestamp: Date.now()
  });
}

function broadcastGameState(room, event) {
  const state = room.state;
  
  room.players.forEach(p => {
    if (p.ws) {
      const myPlayer = state.players.find(gp => gp.id === p.id);
      send(p.ws, 'game_update', {
        event: event.event,
        data: {
          ...event,
          board: state.board,
          players: state.players.map(gp => ({
            id: gp.id,
            name: gp.name,
            isAI: gp.isAI,
            team: gp.team,
            skinIcon: gp.skinIcon || '🧙',
            characterIcon: gp.character ? gp.character.icon : '🧙',
            characterName: gp.character ? gp.character.name : '角色',
            hp: gp.hp,
            maxHp: gp.maxHp,
            attack: gp.attack,
            defense: gp.defense || 0,
            attackRange: gp.attackRange,
            position: gp.position,
            alive: gp.alive,
            handCount: gp.hand.length,
            chargeLevel: gp.chargeLevel,
            shield: gp.shield || 0,
            blockCharges: gp.blockCharges || 0,
            dodgeCharges: gp.dodgeCharges || 0,
            counterCharges: gp.counterCharges || 0,
            enderThunderActive: gp.enderThunderActive || false,
            waterBuff: gp.waterBuff || false,
            guaranteedCrit: gp.guaranteedCrit || false,
            amplifyNext: gp.amplifyNext || false,
            foodRegen: gp.foodRegen || 0,
            beaconActive: gp.beaconActive || false,
            effects: gp.effects || [],
            // 技能系统
            characterAbilities: gp.character ? (gp.character.abilities || []) : [],
            characterUltimate: gp.character ? (gp.character.ultimate || null) : null,
            characterImage: gp.character ? (gp.character.image || null) : null,
            characterClass: gp.character ? (gp.character.class || '') : '',
            skillCooldowns: gp.skillCooldowns || {},
            doorShieldActive: gp.doorShieldActive || false,
            skillFlags: gp.skillFlags || {},
            isCurrentTurn: state.players[state.currentPlayerIndex].id === gp.id
          })),
          myHand: myPlayer ? myPlayer.hand : [],
          myHandCount: myPlayer ? myPlayer.hand.length : 0,
          turn: state.turn,
          currentPlayerId: state.players[state.currentPlayerIndex].id,
          actionUsed: state.players[state.currentPlayerIndex].id === p.id ? state.actionUsed : undefined,
          log: state.log.slice(-10)
        }
      });
    }
  });
}

// ============ 商店系统 ============
function getShopCharacters(player) {
  // 角色商店 - 从CHARACTER_DEFINITIONS构建
  const shopList = [
    { id: 'steve', name: '史蒂夫', rarity: 'common', icon: '⚔️', price: 0, owned: player.ownedCharacters.includes('steve'), class: '战士', hp: 25, attack: 3, attackRange: 1, description: '多技能战士：门板/末影珍珠/矿车/下界合金剑' },
    { id: 'alex', name: '艾利克斯', rarity: 'common', icon: '🏹', price: 0, owned: player.ownedCharacters.includes('alex'), hp: 100, attack: 15, attackRange: 3, description: '远程射手，被动鹰眼+1距离' },
    { id: 'villager', name: '村民', rarity: 'common', icon: '🧑‍🌾', price: 50, owned: player.ownedCharacters.includes('villager'), hp: 90, attack: 12, attackRange: 1, description: '辅助型，被动每回合多抽1牌' },
    { id: 'snow_golem', name: '雪傀儡', rarity: 'common', icon: '⛄', price: 50, owned: player.ownedCharacters.includes('snow_golem'), hp: 85, attack: 14, attackRange: 2, description: '控制型，被动普攻减速' },
    { id: 'iron_golem', name: '铁傀儡', rarity: 'rare', icon: '🤖', price: 200, owned: player.ownedCharacters.includes('iron_golem'), hp: 160, attack: 20, attackRange: 1, description: '坦克型，被动铁壁减伤15%' },
    { id: 'skeleton', name: '骷髅射手', rarity: 'rare', icon: '💀', price: 200, owned: player.ownedCharacters.includes('skeleton'), hp: 95, attack: 22, attackRange: 3, description: '远程输出，被动暴击率+5%' },
    { id: 'witch', name: '女巫', rarity: 'rare', icon: '🧙', price: 250, owned: player.ownedCharacters.includes('witch'), hp: 85, attack: 16, attackRange: 2, description: '治疗型，被动治疗药水翻倍' },
    { id: 'blaze', name: '烈焰人', rarity: 'rare', icon: '🔥', price: 300, owned: player.ownedCharacters.includes('blaze'), hp: 100, attack: 24, attackRange: 2, description: '火系输出，被动普攻附加火焰' },
    { id: 'enderman', name: '末影人', rarity: 'epic', icon: '👤', price: 500, owned: player.ownedCharacters.includes('enderman'), hp: 110, attack: 22, attackRange: 2, description: '高机动刺客，被动移动距离+1' },
    { id: 'creeper', name: '苦力怕', rarity: 'epic', icon: '🟩', price: 500, owned: player.ownedCharacters.includes('creeper'), hp: 95, attack: 26, attackRange: 1, description: '爆发型，被动死亡时自爆' },
    { id: 'piglin', name: '猪灵', rarity: 'epic', icon: '🐷', price: 550, owned: player.ownedCharacters.includes('piglin'), hp: 115, attack: 20, attackRange: 1, description: '增益型，被动击杀额外抽牌' },
    { id: 'guardian', name: '远古守卫者', rarity: 'epic', icon: '🐡', price: 600, owned: player.ownedCharacters.includes('guardian'), hp: 140, attack: 18, attackRange: 3, description: '防御型，被动免疫火焰摔落' },
    { id: 'golem_golden', name: '金契傀儡', rarity: 'epic', icon: '🗿', price: 700, owned: player.ownedCharacters.includes('golem_golden'), hp: 60, attack: 2, attackRange: 1, description: '坦克型，能控能辅，多技能' },
    { id: 'ender_dragon', name: '末影龙', rarity: 'legendary', icon: '🐉', price: -1, owned: player.ownedCharacters.includes('ender_dragon'), hp: 200, attack: 28, attackRange: 3, description: '终极存在，不可购买' },
    { id: 'wither', name: '凋零', rarity: 'legendary', icon: '☠️', price: -1, owned: player.ownedCharacters.includes('wither'), hp: 180, attack: 30, attackRange: 2, description: '毁灭化身，不可购买' }
  ];
  
  return shopList;
}

function handleBuyCharacter(ws, player, data) {
  const characters = getShopCharacters(player);
  const char = characters.find(c => c.id === data.characterId);
  
  if (!char) {
    send(ws, 'error', { message: '角色不存在' });
    return;
  }
  
  if (char.owned) {
    send(ws, 'error', { message: '已拥有该角色' });
    return;
  }
  
  if (char.rarity === 'legendary') {
    send(ws, 'error', { message: '传说级角色无法购买，只能通过特殊方式获得' });
    return;
  }
  
  if (player.gems < char.price) {
    send(ws, 'error', { message: '绿宝石不足' });
    return;
  }
  
  player.gems -= char.price;
  player.ownedCharacters.push(char.id);
  
  send(ws, 'purchase_success', {
    characterId: char.id,
    gems: player.gems
  });
  
  send(ws, 'shop_data', { gems: player.gems, characters: getShopCharacters(player) });
}

// ============ 棋子皮肤系统 ============
const SKIN_DEFINITIONS = [
  { id: 'skin_default', name: '默认史蒂夫', icon: '🧙', price: 0, rarity: 'common' },
  { id: 'skin_alex', name: '艾利克斯', icon: '🧝', price: 50, rarity: 'common' },
  { id: 'skin_zombie', name: '僵尸', icon: '🧟', price: 100, rarity: 'common' },
  { id: 'skin_skeleton', name: '骷髅', icon: '💀', price: 150, rarity: 'rare' },
  { id: 'skin_creeper', name: '苦力怕', icon: '🟩', price: 200, rarity: 'rare' },
  { id: 'skin_enderman', name: '末影人', icon: '👤', price: 300, rarity: 'rare' },
  { id: 'skin_pigman', name: '僵尸猪人', icon: '🐷', price: 350, rarity: 'epic' },
  { id: 'skin_blaze', name: '烈焰人', icon: '🔥', price: 400, rarity: 'epic' },
  { id: 'skin_wither', name: '凋零', icon: '☠️', price: 600, rarity: 'epic' },
  { id: 'skin_dragon', name: '末影龙', icon: '🐉', price: 1000, rarity: 'legendary' },
  { id: 'skin_villager', name: '村民', icon: '🧑‍🌾', price: 80, rarity: 'common' },
  { id: 'skin_golem', name: '铁傀儡', icon: '🤖', price: 500, rarity: 'epic' }
];

function getSkinIconById(skinId) {
  const skin = SKIN_DEFINITIONS.find(s => s.id === skinId);
  return skin ? skin.icon : '🧙';
}

function getSkinShopData(player) {
  return SKIN_DEFINITIONS.map(skin => ({
    ...skin,
    owned: player.ownedSkins.includes(skin.id),
    equipped: player.equippedSkin === skin.id
  }));
}

function handleBuySkin(ws, player, data) {
  const skin = SKIN_DEFINITIONS.find(s => s.id === data.skinId);
  
  if (!skin) {
    send(ws, 'error', { message: '皮肤不存在' });
    return;
  }
  
  if (player.ownedSkins.includes(skin.id)) {
    send(ws, 'error', { message: '已拥有该皮肤' });
    return;
  }
  
  if (player.gems < skin.price) {
    send(ws, 'error', { message: '绿宝石不足' });
    return;
  }
  
  player.gems -= skin.price;
  player.ownedSkins.push(skin.id);
  
  send(ws, 'skin_purchase_success', {
    skinId: skin.id,
    gems: player.gems
  });
  
  send(ws, 'skin_shop_data', {
    gems: player.gems,
    skins: getSkinShopData(player),
    equippedSkin: player.equippedSkin
  });
}

function handleEquipSkin(ws, player, data) {
  const skin = SKIN_DEFINITIONS.find(s => s.id === data.skinId);
  
  if (!skin) {
    send(ws, 'error', { message: '皮肤不存在' });
    return;
  }
  
  if (!player.ownedSkins.includes(skin.id)) {
    send(ws, 'error', { message: '未拥有该皮肤' });
    return;
  }
  
  player.equippedSkin = skin.id;
  
  send(ws, 'skin_equipped', {
    skinId: skin.id,
    skinIcon: skin.icon,
    skinName: skin.name
  });
  
  send(ws, 'skin_shop_data', {
    gems: player.gems,
    skins: getSkinShopData(player),
    equippedSkin: player.equippedSkin
  });
}

// ============ 心跳保活 ============
const HEARTBEAT_INTERVAL = 30000; // 30秒

const heartbeatTimer = setInterval(() => {
  wss.clients.forEach(ws => {
    if (ws.isAlive === false) {
      console.log(`[Heartbeat] Terminating dead connection`);
      return ws.terminate();
    }
    ws.isAlive = false;
    ws.ping();
    // 也发文本ping作为兼容（部分客户端/browser不支持原生ping）
    if (ws.readyState === WebSocket.OPEN) {
      ws.send('ping');
    }
  });
}, HEARTBEAT_INTERVAL);

wss.on('close', () => {
  clearInterval(heartbeatTimer);
});

// ============ HTTP Keep-Alive ============
server.keepAliveTimeout = 65000;    // 65秒
server.headersTimeout = 66000;      // 66秒（需 > keepAliveTimeout）

// ============ localtunnel 公网隧道 ============
let tunnelUrl = null;
let tunnel = null;
let tunnelRetryCount = 0;
const TUNNEL_MAX_RETRIES = 10;

async function startTunnel() {
  if (tunnelRetryCount >= TUNNEL_MAX_RETRIES) {
    console.log(`  公网隧道: 已重试${TUNNEL_MAX_RETRIES}次，放弃。通过局域网地址访问。`);
    return;
  }
  try {
    // 尝试多种方式加载 localtunnel
    let lt;
    try {
      lt = require('localtunnel');
    } catch (e1) {
      try {
        // 从 NODE_PATH 自动解析
        const path = require('path');
        const possiblePaths = [
          path.join(__dirname, 'node_modules', 'localtunnel'),
          path.join(process.env.APPDATA || '', 'npm', 'node_modules', 'localtunnel')
        ];
        // 也尝试环境变量中的 NODE_PATH
        if (process.env.NODE_PATH) {
          process.env.NODE_PATH.split(path.delimiter).forEach(p => {
            possiblePaths.push(path.join(p, 'localtunnel'));
          });
        }
        let found = false;
        for (const p of possiblePaths) {
          try { lt = require(p); found = true; break; } catch (e) {}
        }
        if (!found) throw new Error('localtunnel not found in any path');
      } catch (e2) {
        throw new Error('localtunnel not found');
      }
    }
    tunnel = await lt({ port: PORT });
    tunnelUrl = tunnel.url;
    tunnelRetryCount = 0;  // 成功则重置计数
    console.log(`  公网访问: ${tunnelUrl}`);
    
    tunnel.on('close', () => {
      console.log('[Tunnel] 隧道断开，10秒后重连...');
      tunnelUrl = null;
      setTimeout(startTunnel, 10000);
    });
    
    tunnel.on('error', (err) => {
      console.error('[Tunnel] Error:', err.message);
    });
  } catch (e) {
    tunnelRetryCount++;
    console.log(`  公网隧道: 启动失败 (${e.message})，可通过局域网地址访问`);
    // 指数退避重试
    const delay = Math.min(10000 * Math.pow(1.5, tunnelRetryCount), 60000);
    setTimeout(startTunnel, delay);
  }
}

// ============ 启动服务器 ============
server.listen(PORT, '0.0.0.0', () => {
  const os = require('os');
  const ifaces = os.networkInterfaces();
  const localIPs = [];
  Object.keys(ifaces).forEach(name => {
    ifaces[name].forEach(iface => {
      if (iface.family === 'IPv4' && !iface.internal) {
        localIPs.push(iface.address);
      }
    });
  });

  console.log(`\n========================================`);
  console.log(`  Minecraft卡牌对战游戏服务器已启动`);
  console.log(`  本地访问: http://localhost:${PORT}`);
  if (localIPs.length > 0) {
    console.log(`  局域网访问:`);
    localIPs.forEach(ip => {
      console.log(`    http://${ip}:${PORT}`);
    });
  }
  console.log(`========================================`);
  
  // 延迟启动localtunnel（等服务器稳定后再建隧道）
  setTimeout(startTunnel, 2000);
});
