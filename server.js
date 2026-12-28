/**
 * Minecraft风格卡牌棋类对战游戏 - 服务器端
 * 支持: 1v1, 2v2, 4人乱斗 | AI对战 / 真人对战
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const WebSocket = require('ws');
const database = require('./database');
// 初始化数据库连接
database.getDatabase();

const PORT = process.env.PORT || 3456;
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

// ============ API 请求处理 ============
function handleAPIRequest(req, res) {
  const url = req.url;
  const method = req.method;
  
  // 解析请求体
  let body = '';
  req.on('data', chunk => {
    body += chunk.toString();
  });
  
  req.on('end', () => {
    let data = {};
    try {
      if (body) {
        data = JSON.parse(body);
      }
    } catch (e) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: false, message: '无效的请求数据' }));
      return;
    }
    
    // 路由处理
    if (url === '/api/register' && method === 'POST') {
      // 注册
      const { phone, password, nickname } = data;
      if (!phone || !password || !nickname) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, message: '手机号、密码和昵称都不能为空' }));
        return;
      }
      
      database.registerUser(phone, password, nickname, (err, user) => {
        if (err) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, message: err.message }));
        } else {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: true, user }));
        }
      });
      
    } else if (url === '/api/login' && method === 'POST') {
      // 登录
      const { phone, password } = data;
      if (!phone || !password) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, message: '手机号和密码都不能为空' }));
        return;
      }
      
      database.loginUser(phone, password, (err, user) => {
        if (err) {
          res.writeHead(401, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, message: err.message }));
        } else {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: true, user }));
        }
      });
      
    } else if (url === '/api/send-code' && method === 'POST') {
      // 发送验证码
      const { phone } = data;
      if (!phone) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, message: '手机号不能为空' }));
        return;
      }
      
      const code = Math.floor(1000 + Math.random() * 9000).toString();
      database.saveVerificationCode(phone, code, (err) => {
        if (err) {
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, message: '发送验证码失败' }));
        } else {
          // 在开发阶段，直接在控制台输出验证码
          console.log(`[验证码] 手机号: ${phone}, 验证码: ${code}`);
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: true, message: '验证码已发送' }));
        }
      });
      
    } else if (url === '/api/verify-code' && method === 'POST') {
      // 验证验证码
      const { phone, code } = data;
      database.verifyCode(phone, code, (err, success) => {
        if (err) {
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, message: '验证失败' }));
        } else if (success) {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: true, message: '验证成功' }));
        } else {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, message: '验证码错误或已过期' }));
        }
      });
      
    } else if (url.startsWith('/api/user/') && method === 'GET') {
      // 获取用户信息
      const userId = parseInt(url.split('/')[3]);
      database.getUserById(userId, (err, user) => {
        if (err) {
          res.writeHead(404, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, message: err.message }));
        } else {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: true, user }));
        }
      });
      
    } else if (url === '/api/user/emerald' && method === 'POST') {
      // 更新用户绿宝石
      const { userId, amount } = data;
      database.updateUserEmerald(userId, amount, (err) => {
        if (err) {
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, message: '更新绿宝石失败' }));
        } else {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: true }));
        }
      });
      
    } else if (url === '/api/user/buy-character' && method === 'POST') {
      // 购买角色
      const { userId, characterId, price } = data;
      database.buyCharacter(userId, characterId, price, (err) => {
        if (err) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, message: err.message }));
        } else {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: true }));
        }
      });
      
    } else if (url === '/api/user/stats' && method === 'POST') {
      // 更新用户战绩
      const { userId, stats } = data;
      database.updateUserStats(userId, stats, (err) => {
        if (err) {
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, message: '更新战绩失败' }));
        } else {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: true }));
        }
      });
      
    } else {
      res.writeHead(404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: false, message: 'API不存在' }));
    }
  });
}

const server = http.createServer((req, res) => {
  // 处理API请求
  if (req.url.startsWith('/api/')) {
    handleAPIRequest(req, res);
    return;
  }
  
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
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' });
        res.end(d2);
      });
      return;
    }
    const ext = path.extname(filePath);
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    const headers = { 'Content-Type': contentType, 'Cache-Control': 'no-cache, no-store, must-revalidate' };
    // Service Worker 允许控制根路径
    if (filePath.endsWith('sw.js')) {
      headers['Service-Worker-Allowed'] = '/';
    }
    res.writeHead(200, headers);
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
let summonIdCounter = 1;

// AI 网名池
const AI_NAMES = [
  'Steve_Builder', 'Golden_Golem', 'NetherWalker', 'Redstone_Eng',
  'Alex_Craft', 'ZombieSlayer', 'BlazeRod88', 'PixelWarrior'
];

function getRandomAIName(used = []) {
  const available = AI_NAMES.filter(n => !used.includes(n));
  return available[Math.floor(Math.random() * available.length)] || 'AI_' + Math.floor(Math.random() * 9999);
}

function send(ws, type, data) {
  if (ws && ws.readyState === WebSocket.OPEN) {
    try {
      ws.send(JSON.stringify({ type, data }));
    } catch (e) {
      console.error('[send ERROR] type:', type, 'error:', e.message);
      // Try to send a simplified error message
      try {
        ws.send(JSON.stringify({ type: 'error', data: { message: '服务器数据异常: ' + e.message } }));
      } catch (_) {}
    }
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
  SAND: { id: 'sand', name: '沙地', passable: true, color: '#d4b860' },
  FOG: { id: 'fog', name: '迷雾', passable: true, color: '#9a8ec4', effect: { type: 'fog_hidden' } }
};

// ============ 地图定义 ============
const MAP_DEFINITIONS = {
  'ocean_temple': {
    id: 'ocean_temple',
    name: '海洋神殿',
    icon: '🌊',
    desc: '以水域为主，穿插草地和高山，水中无法普攻',
    // 权重池：水最多，其次平原和高山
    terrainPool: ['water','water','water','water','water','water','plain','plain','plain','plain','mountain','mountain','mountain','sand','sand']
  },
  'nether_lava': {
    id: 'nether_lava',
    name: '下界岩浆',
    icon: '🔥',
    desc: '以岩浆为主，穿插高山，没有水面，步步惊心',
    terrainPool: ['lava','lava','lava','lava','lava','lava','lava','plain','plain','plain','plain','mountain','mountain','mountain','mountain']
  },
  'fog_swamp': {
    id: 'fog_swamp',
    name: '迷雾沼泽',
    icon: '🌫️',
    desc: '以草地为主，穿插水面、高山、岩浆和迷雾，迷雾中隐身',
    terrainPool: ['plain','plain','plain','plain','plain','plain','fog','fog','fog','water','water','water','mountain','mountain','lava','lava']
  },
  'random': {
    id: 'random',
    name: '随机地图',
    icon: '🎲',
    desc: '完全随机地形，充满未知',
    terrainPool: null  // 使用原始随机生成
  }
};

// 生成 8x8 棋盘（支持地图选择）
function generateBoard(size = 8, mapId = 'random') {
  const board = [];
  for (let y = 0; y < size; y++) {
    const row = [];
    for (let x = 0; x < size; x++) {
      row.push({ ...TERRAIN_TYPES.PLAIN, x, y });
    }
    board.push(row);
  }
  
  // 获取地图定义
  const mapDef = MAP_DEFINITIONS[mapId] || MAP_DEFINITIONS['random'];
  
  // 起始点保护
  const startPositions = [
    {x: 0, y: size-1},
    {x: size-1, y: 0},
    {x: 0, y: 0},
    {x: size-1, y: size-1}
  ];
  
  if (!mapDef.terrainPool) {
    // 随机地图：使用原始逻辑
    const totalCells = size * size;
    const specialCount = Math.floor(totalCells * 0.2);
    const terrainPool = ['lava', 'lava', 'mountain', 'mountain', 'water', 'water', 'forest', 'sand'];
    
    const blocked = new Set(startPositions.map(p => `${p.x},${p.y}`));
    let placed = 0;
    while (placed < specialCount) {
      const x = Math.floor(Math.random() * size);
      const y = Math.floor(Math.random() * size);
      const key = `${x},${y}`;
      if (blocked.has(key)) continue;
      const isNearStart = startPositions.some(sp => Math.abs(sp.x - x) + Math.abs(sp.y - y) <= 1);
      const terrainId = terrainPool[Math.floor(Math.random() * terrainPool.length)];
      if (terrainId === 'mountain' && isNearStart) continue;
      const terrain = TERRAIN_TYPES[terrainId.toUpperCase()];
      board[y][x] = { ...terrain, x, y };
      blocked.add(key);
      placed++;
    }
  } else {
    // 预设地图：根据权重池填充约50%的特殊地形
    const totalCells = size * size;
    const specialCount = Math.floor(totalCells * 0.5);  // 50%特殊地形
    const pool = mapDef.terrainPool;
    
    const blocked = new Set(startPositions.map(p => `${p.x},${p.y}`));
    let placed = 0;
    while (placed < specialCount) {
      const x = Math.floor(Math.random() * size);
      const y = Math.floor(Math.random() * size);
      const key = `${x},${y}`;
      if (blocked.has(key)) continue;
      const isNearStart = startPositions.some(sp => Math.abs(sp.x - x) + Math.abs(sp.y - y) <= 1);
      const terrainId = pool[Math.floor(Math.random() * pool.length)];
      if (terrainId === 'mountain' && isNearStart) continue;
      const terrain = TERRAIN_TYPES[terrainId.toUpperCase()];
      if (!terrain) continue;
      board[y][x] = { ...terrain, x, y };
      blocked.add(key);
      placed++;
    }
  }
  
  return board;
}

// 检查玩家是否在迷雾中
function isPlayerInFog(board, player) {
  if (!player || !player.alive || !player.position) return false;
  const cell = board[player.position.y] && board[player.position.y][player.position.x];
  return cell && cell.effect && cell.effect.type === 'fog_hidden';
}

// ============ 游戏状态管理 ============
function createGameState(room) {
  const mapId = room.mapId || 'random';
  const board = generateBoard(8, mapId);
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
    const equippedSkin = lobbyPlayer ? lobbyPlayer.equippedSkin : 'skin-default';
    
    players.push({
      id: p.id,
      name: p.name,
      isAI: p.isAI || false,
      team: room.mode === '1v1' ? i : (room.mode === '2v2' ? (i < 2 ? 0 : 1) : i),
      character: charData,
      characterId: charData.id,
      characterName: charData.name,
      characterIcon: charData.icon,
      equippedSkin: equippedSkin,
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
      // 唤魔者专属状态
      totemAvailable: charData.id === 'evoker',
      empowerActive: false,
      // v33.66 死亡触发技能字段（PVP 免死判定所需，对齐 local-server.js）
      rage: charData.id === 'sha' ? 0 : undefined,          // 刹·觉醒：怒气层数
      snakeForm: charData.id === 'snake_him' ? 'black' : undefined, // 蛇刃Him 四形态
      snakeEnergy: charData.id === 'snake_him' ? 0 : undefined,
      snakeImmuneNext: false,
      reviveLeft: charData.reviveLeft || 0,                 // 守夜人斗篷·复生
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
    summons: [], // 唤魔者召唤物: fangs, vexes
    currentPlayerIndex: 0,
    turn: 1,
    phase: 'move', // move, attack, card, charge
    actionUsed: { move: false, attack: false, card: false, charge: false },
    turnTimer: null,
    aiTimedOut: false,
    aiTimerIds: [],  // 跟踪所有AI计时器ID，便于游戏结束时清除
    _gameOver: false,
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
  'steve': { id: 'steve', name: '史蒂夫', rarity: 'common', icon: '⚔️', class: '战士', image: '/public/images/steve.jpg', hp: 50, maxHp: 50, attack: 3, chargedAttack: 5, attackRange: 3, moveRange: 2, skill: '门板', passive: '护甲', description: 'MC主角，均衡型战士。被动：护甲 - 减少10%物理伤害', abilities: [
    { id: 'door_shield', name: '门板', cd: 3, description: '对1格内所有目标造成3伤害，本回合免疫伤害和控制，强化下一次普攻为暴击', icon: '🛡️' },
    { id: 'ender_pearl', name: '末影珍珠', cd: 4, description: '位移到4格内的一个地图块，并刷新普攻次数', icon: '🟣' },
    { id: 'minecart', name: '矿车', cd: 5, description: '向十字方向冲刺3格，对途中目标牵引并造成6伤害', icon: '🛒' }
  ],
  ultimate: { id: 'netherite_sword', name: '下界合金剑', cd: 2, description: '对2格范围内所有敌人造成9伤害，当本回合使用过末影珍珠和矿车时伤害*2', icon: '🗡️' } },
  'golem_golden': { id: 'golem_golden', name: '金契傀儡', rarity: 'epic', icon: '🗿', class: '坦克', image: '/public/images/golem.jpg', hp: 75, maxHp: 75, attack: 3, chargedAttack: 4, attackRange: 1, moveRange: 2, skill: '飞刀', passive: '金身', description: '坦克型角色。被动：金身 - 受到伤害减少20%。技能丰富，能控能辅', abilities: [
    { id: 'flying_knife', name: '飞刀', cd: 3, description: '向3格内一个目标投掷飞刀，造成4伤害并使其下回合只能移动1格', icon: '🔪' },
    { id: 'stomp', name: '践踏', cd: 4, description: '对1格内所有敌人造成3伤害并眩晕1回合，如果目标上回合被飞刀击中伤害+2', icon: '👣' },
    { id: 'grant_shield', name: '赐盾', cd: 4, description: '位移2格并为3格内一名友军增加5护盾（需选择目标）', icon: '🛡️' }
  ],
  ultimate: { id: 'clock_of_time', name: '时之钟', cd: 6, description: '使周围2格所有敌人眩晕1回合', icon: '⏰' } },
  
  // === 史诗角色 ===
  'alex': { id: 'alex', name: '艾利克斯', rarity: 'epic', icon: '🏹', class: '射手', image: '/public/images/alex.jpg', hp: 38, maxHp: 38, attack: 3, chargedAttack: 5, attackRange: 4, moveRange: 2, skill: '三叉戟', passive: '鹰眼', description: '远程射手。被动：鹰眼 - 攻击距离为4格，且不会被迷雾影响目标选择', abilities: [
    { id: 'trident', name: '三叉戟', cd: 3, description: '向4格内一个目标发射三叉戟，造成6伤害并附加10%敌方血量的真实伤害', icon: '🔱' },
    { id: 'scatter_shot', name: '散射', cd: 2, description: '对4格范围内所有角色造成5伤害', icon: '🏹' },
    { id: 'shield_bash', name: '盾击', cd: 4, description: '拿出盾牌，获得15护盾并免疫控制1回合', icon: '🛡️' }
  ],
  ultimate: { id: 'firework_rocket', name: '烟花火箭', cd: 6, description: '对1个角色造成10伤害，以此角色为中心的3格内的敌人受到5点爆炸伤害', icon: '🎆' } },
  'evoker': { id: 'evoker', name: '唤魔者', rarity: 'epic', icon: '🔮', class: '法师', image: '/public/images/evoker.jpg', hp: 32, maxHp: 32, attack: 3, chargedAttack: 4, attackRange: 3, moveRange: 2, skill: '尖牙', passive: '不死图腾', description: '神秘的林地府邸法师。被动：不死图腾 - 血量低于1时自动恢复10血、+3攻击、+9护盾并刷新技能CD', abilities: [
    { id: 'fangs', name: '尖牙', cd: 3, description: '选择方向召唤尖牙，每回合向前移动1格（不占格子），对路径上的角色造成7伤害，最远5格', icon: '🦷' },
    { id: 'vexes', name: '恼鬼', cd: 6, description: '在左右格子召唤两只恼鬼，攻击5，血量10，1格内自动攻击敌人', icon: '👻' },
    { id: 'empower', name: '强化', cd: 7, description: '强化召唤：下次尖牙召唤3根向不同方向移动，恼鬼攻击力+2(共7)', icon: '⚡' }
  ],
  ultimate: { id: 'totem', name: '不死图腾', cd: 0, description: '血量低于1时自动触发，立即恢复10血、+3攻击、+9护盾并刷新所有技能CD', icon: '🏴' } }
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
  // fallback - 只保留史蒂夫和金契傀儡
  const steveDef = CHARACTER_DEFINITIONS['steve'];
  return {
    id: steveDef.id,
    name: steveDef.name,
    rarity: steveDef.rarity,
    class: steveDef.class || '',
    icon: steveDef.icon,
    image: steveDef.image || null,
    hp: steveDef.hp,
    maxHp: steveDef.maxHp || steveDef.hp,
    attack: steveDef.attack,
    chargedAttack: steveDef.chargedAttack || steveDef.attack,
    attackRange: steveDef.attackRange,
    moveRange: steveDef.moveRange,
    skill: steveDef.skill,
    passive: steveDef.passive,
    description: steveDef.description,
    abilities: steveDef.abilities ? steveDef.abilities.map(a => ({...a})) : [],
    ultimate: steveDef.ultimate ? {...steveDef.ultimate} : null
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
  { id: 'tianji_dragon_cannon', name: '天基屠龙炮', type: 'instakill', range: 3, rarity: 'legendary', craftOnly: true,
    description: '用1个TNT和1个箭矢填充，填充完成后下回合秒杀1个目标。只能通过TNT+箭矢合成获得' },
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
  const deck = [];
  // 生成30张牌的牌组，包含多种类型的卡牌
  // 过滤掉只能合成的卡牌（craftOnly）
  const availableTemplates = CARD_TEMPLATES.filter(c => !c.craftOnly);
  const commons = availableTemplates.filter(c => c.rarity === 'common');
  const rares = availableTemplates.filter(c => c.rarity === 'rare');
  const epics = availableTemplates.filter(c => c.rarity === 'epic');
  const legendaries = availableTemplates.filter(c => c.rarity === 'legendary');
  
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

// 检查目标是否免疫控制效果（眩晕、移动限制、禁普攻等）
function isControlImmune(target) {
  return target.effects && target.effects.some(e => e.type === 'control_immune');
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

// 应用伤害（包含护盾减伤逻辑）
function applyDamage(target, damage, state, attacker) {
  let shieldAbsorb = 0;
  let hpDamage = damage;
  
  if (target.shield > 0) {
    shieldAbsorb = Math.min(target.shield, damage);
    target.shield -= shieldAbsorb;
    hpDamage = damage - shieldAbsorb;
    if (state) {
      addLog(state, `${target.name} 的护盾吸收了${shieldAbsorb}点伤害${hpDamage > 0 ? '，剩余伤害' + hpDamage + '点' : ''}`);
    }
  }
  
  // v33.66 守夜人斗篷：1 次复生——致命伤时满血复活（最先判定，先于图腾/觉醒/形态）
  if (target.hp - hpDamage <= 0 && target.reviveLeft > 0) {
    target.reviveLeft--;
    target.hp = target.maxHp || target.hp;
    if (state) {
      addLog(state, `🌃 ${target.name} 的【守夜复生】触发！以满血复活（剩余复生${target.reviveLeft}次）`);
      const revRoom = findPlayerRoom(target.id);
      if (revRoom) broadcastGameState(revRoom, { event: 'revive', targetId: target.id, hp: target.hp, passive: 'nightwatch_cloak' });
    }
    return { totalDamage: damage, shieldAbsorb, hpDamage: 0, targetHp: target.hp, targetShield: target.shield || 0, revived: true };
  }

  // v33.66 蛇刃Him 被击败不死亡：黑刃→解放；解放/噬魂→周围1格爆发20伤后化为曜魂
  if (target.characterId === 'snake_him' && target.alive !== false &&
      (target.snakeForm === 'black' || target.snakeForm === 'liberated' || target.snakeForm === 'devoured') &&
      target.hp - hpDamage <= 0) {
    const shPrev = target.snakeForm;
    const shBurst = shPrev !== 'black';
    const shRoom = findPlayerRoom(target.id);
    const shCfg = { yohun: { name: '曜魂', hp: 20, attack: 7, armor: 2, range: 2, move: 3 },
                    liberated: { name: '蛇刃-解放', hp: 40, attack: 12, armor: 3, range: 2, move: 2 } };
    const nextForm = shBurst ? 'yohun' : 'liberated';
    const cfg = shCfg[nextForm];
    target.snakeForm = nextForm;
    target.hp = cfg.hp; target.maxHp = cfg.hp;
    target.attack = cfg.attack; target.baseAttack = cfg.attack;
    target.armor = cfg.armor; target.attackRange = cfg.range; target.moveRange = cfg.move;
    target.shield = 0; target.effects = []; target.skillCooldowns = {};
    target.snakeImmuneNext = false;
    if (nextForm === 'liberated') target.snakeEnergy = 0;
    if (target.character) {
      target.character.name = cfg.name; target.character.hp = cfg.hp; target.character.maxHp = cfg.hp;
      target.character.attack = cfg.attack; target.character.armor = cfg.armor;
    }
    target.characterName = cfg.name;
    if (state) addLog(state, `🐍 ${target.name} ${shBurst ? '【被击败】爆发蛇刃冲击并化为' : '【黑刃被击败】觉醒为'}【${cfg.name}】`);
    if (shRoom) broadcastGameState(shRoom, { event: 'snake_him_transform', playerId: target.id, from: shPrev, form: nextForm, name: cfg.name });
    if (shBurst && state) {
      (state.players || []).forEach(function (q) {
        if (!q || !q.alive || q.id === target.id || q.team === target.team) return;
        if (!q.position || !target.position || manhattanDistance(target.position, q.position) > 1) return;
        const r = applyDamage(q, 20, state, target);
        if (!r.parried) target.damageDealt = (target.damageDealt || 0) + (r.totalDamage || 0);
        checkDeath(shRoom, state, q, target);
      });
    }
    return { totalDamage: damage, shieldAbsorb, hpDamage: 0, targetHp: target.hp, targetShield: 0, snakeTransform: nextForm };
  }

  // 唤魔者不死图腾：血量低于1时自动触发
  if (target.hp - hpDamage <= 0 && target.totemAvailable && target.characterId === 'evoker') {
    target.totemAvailable = false;
    target.hp = 10;
    target.attack += 3;
    target.shield += 9;
    if (!target.skillCooldowns) target.skillCooldowns = {};
    Object.keys(target.skillCooldowns).forEach(key => target.skillCooldowns[key] = 0);
    if (state) {
      addLog(state, `${target.name} 的不死图腾触发！恢复10生命、+3攻击、+9护盾并刷新技能CD`);
      // 广播图腾触发事件给客户端播放动画
      const totemRoom = findPlayerRoom(target.id);
      if (totemRoom) {
        totemRoom.players.forEach(p => {
          if (p.ws) {
            send(p.ws, 'game_update', {
              event: 'skill_used',
              data: {
                event: 'skill_used',
                playerId: target.id,
                skillId: 'totem',
                targets: [{ id: target.id, damage: 0 }]
              }
            });
          }
        });
      }
    }
    return {
      totalDamage: damage,
      shieldAbsorb: shieldAbsorb,
      hpDamage: 0,
      targetHp: target.hp,
      targetShield: target.shield,
      totemTriggered: true
    };
  }

  // v33.66 刹·觉醒：致命伤时消耗全部怒气——每层回5血/+1攻、血量上限+10；怒气>10永久+20%伤害；冷却中或怒气0则正常死亡
  const awakenCd = !!(target.skillCooldowns && (target.skillCooldowns['awaken'] || 0) > 0);
  if (target.hp - hpDamage <= 0 && target.characterId === 'sha' && (target.rage || 0) >= 1 && !awakenCd) {
    const used = target.rage;
    target.rage = 0;
    target.attack += used;
    target.maxHp = (target.maxHp || target.hp) + 10;
    target.hp = used * 5;
    if (used > 10) target.damageAmp = (target.damageAmp || 0) + 0.2;
    if (!target.skillCooldowns) target.skillCooldowns = {};
    target.skillCooldowns['awaken'] = 1;
    if (state) {
      addLog(state, `💜 ${target.name} 的【觉醒】触发！消耗${used}层怒气，恢复${target.hp}血、攻击+${used}、血量上限+10`);
      const awRoom = findPlayerRoom(target.id);
      if (awRoom) broadcastGameState(awRoom, { event: 'skill_used', data: { event: 'skill_used', playerId: target.id, skillId: 'awaken', rageUsed: used, maxHp: target.maxHp } });
    }
    return { totalDamage: damage, shieldAbsorb, hpDamage: 0, targetHp: target.hp, targetShield: target.shield || 0, awakenTriggered: true };
  }
  
  target.hp = Math.max(0, target.hp - hpDamage);
  
  return {
    totalDamage: damage,
    shieldAbsorb: shieldAbsorb,
    hpDamage: hpDamage,
    targetHp: target.hp,
    targetShield: target.shield
  };
}

// 发送欢迎消息
function sendWelcomeMessage(ws, playerInfo) {
  send(ws, 'welcome', {
    playerId: playerInfo.id,
    gems: playerInfo.gems,
    ownedCharacters: playerInfo.ownedCharacters,
    ownedSkins: playerInfo.ownedSkins,
    equippedSkin: playerInfo.equippedSkin
  });
}

// ============ 兑换码系统 ============
const REDEEM_CODES = {
  'ld7891': { reward: 1000, desc: '1000绿宝石' },
  // v33.18 传说之下联动：Sans 专属兑换码
  'sans666': { reward: 0, desc: 'Sans角色', character: 'sans', charName: 'Sans' }
};

// ============ 消息处理 ============
wss.on('connection', (ws, request) => {
  const playerId = playerIdCounter++;
  const playerInfo = {
    id: playerId,
    userId: null,
    name: '玩家_' + playerId,
    gems: 100, // 新玩家初始100绿宝石
    ownedCharacters: ['steve'],
    ownedSkins: ['skin-default'],
    equippedSkin: 'skin-default',
    redeemedCodes: new Set(), // 已使用的兑换码
    ws
  };

  // 发送欢迎消息
  sendWelcomeMessage(ws, playerInfo);

  lobby.players.set(ws, playerInfo);

  console.log(`Player ${playerId} connected. Total: ${lobby.players.size}`);
  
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

    case 'set_user_data':
      // 从客户端接收本地保存的用户数据
      if (msg.data.nickname) {
        player.name = msg.data.nickname;
        send(ws, 'name_set', { name: player.name });
      }
      if (typeof msg.data.gems === 'number') {
        player.gems = msg.data.gems;
      }
      if (Array.isArray(msg.data.characters)) {
        player.ownedCharacters = msg.data.characters;
      }
      // 重新发送更新后的欢迎消息
      sendWelcomeMessage(ws, player);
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

    // v33.46：客户端主动关房（结算页返回/退出对局）
    case 'close_room':
      handleCloseRoom(ws, player, msg.data);
      break;
    
    case 'select_character':
      player.character = msg.data.character;
      send(ws, 'character_selected', { character: msg.data.character });
      break;
    
    // 游戏内操作
    case 'game_action':
      handleGameAction(ws, player, msg.data);
      break;
    
    case 'dodge_response':
      handleDodgeResponse(ws, player, msg.data);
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
    
    case 'redeem_code':
      handleRedeemCode(ws, player, msg.data);
      break;
    
    case 'craft_card':
      handleCraft(ws, player);
      break;
    
    default:
      console.log('Unknown message type:', msg.type);
  }
}

// ============ 匹配系统 ============
function handleMatchmaking(ws, player, data) {
  const mode = data.mode; // '1v1', '2v2', 'ffa'
  const mapId = data.mapId || 'random';
  if (!lobby.matchmaking[mode]) return;
  
  // 清理玩家可能存在的旧房间
  cleanupPlayerRoom(player.id);
  
  cancelMatchmaking(ws);
  
  lobby.matchmaking[mode].push({ ws, player, character: data.character, mapId });
  send(ws, 'matchmaking_started', { mode });
  
  const required = mode === '1v1' ? 2 : (mode === '2v2' ? 4 : 4);
  
  if (lobby.matchmaking[mode].length >= required) {
    // 创建房间
    const roomId = roomIdCounter++;
    const matched = lobby.matchmaking[mode].splice(0, required);
    
    // 使用第一个玩家的地图选择
    const roomMapId = matched[0].mapId || 'random';
    
    const room = {
      id: roomId,
      mode,
      mapId: roomMapId,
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
  // 清理玩家可能存在的旧房间
  cleanupPlayerRoom(player.id);
  
  const mode = data.mode;
  const mapId = data.mapId || 'random';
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
    const aiCharPool = ['steve', 'alex', 'golem_golden', 'evoker'];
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
    mapId,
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
  try {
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
            characterId: gp.character ? gp.character.id : '',
            skillCooldowns: gp.skillCooldowns || {},
            doorShieldActive: gp.doorShieldActive || false,
            skillFlags: gp.skillFlags || {},
            isCurrentTurn: room.state.players[room.state.currentPlayerIndex].id === gp.id,
            fogHidden: isPlayerInFog(room.state.board, gp)
          })),
          myId: p.id,
          myHand: myPlayer ? myPlayer.hand : [],
          turn: room.state.turn,
          currentPlayerId: room.state.players[room.state.currentPlayerIndex].id,
          mapId: room.mapId || 'random'
        });
      }
    });
    
    // 如果第一个玩家是AI，自动行动
    setTimeout(() => {
      checkAITurn(room);
    }, 1000);
  } catch (e) {
    console.error('[startGame ERROR]', e.message, e.stack);
    // Notify players about the error
    room.players.forEach(p => {
      if (p.ws) {
        send(p.ws, 'error', { message: '游戏启动失败: ' + e.message });
      }
    });
  }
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

// ============ 卡牌合成 ============
function handleCraft(ws, player) {
  const room = findPlayerRoom(player.id);
  if (!room || !room.state) {
    send(ws, 'error', { message: '不在对局中' });
    return;
  }
  
  const state = room.state;
  const gamePlayer = state.players.find(p => p.id === player.id);
  if (!gamePlayer || !gamePlayer.alive) {
    send(ws, 'error', { message: '无法合成' });
    return;
  }
  
  const hand = gamePlayer.hand;
  
  // 找到TNT和箭矢
  const tntIndex = hand.findIndex(c => c.id === 'tnt');
  const arrowIndex = hand.findIndex(c => c.id === 'arrow');
  
  if (tntIndex === -1 || arrowIndex === -1) {
    send(ws, 'error', { message: '需要手牌中同时有TNT和箭矢才能合成' });
    send(ws, 'craft_result', { success: false, message: '需要TNT💣和箭矢🏹各一张' });
    return;
  }
  
  // 消耗材料（先删后，避免索引错乱）
  const removeIdx1 = Math.max(tntIndex, arrowIndex);
  const removeIdx2 = Math.min(tntIndex, arrowIndex);
  hand.splice(removeIdx1, 1);
  hand.splice(removeIdx2, 1);
  
  // 创建天基屠龙炮
  const template = CARD_TEMPLATES.find(c => c.id === 'tianji_dragon_cannon');
  const cannonCard = { ...template, uid: 'card_' + Math.random().toString(36).substr(2, 9) };
  hand.push(cannonCard);
  
  addLog(state, `${gamePlayer.name} 使用【TNT】+【箭矢】合成了【天基屠龙炮】！`);
  
  // 通知合成者结果
  send(ws, 'craft_result', { success: true, message: '成功合成天基屠龙炮🐉！' });
  
  // 广播更新后的状态（前台重新渲染手牌）
  broadcastGameState(room);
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
  
  // 检查是否有召唤物占据（尖牙不占格子，只有恼鬼占格子）
  const summonOccupied = state.summons && state.summons.some(s => s.position.x === x && s.position.y === y && !s.ghost);
  if (summonOccupied) {
    send(player.ws || getWs(room, player.id), 'error', { message: '该位置已被召唤物占据' });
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
      checkDeath(room, state, player, null);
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
  
  // 迷雾检查：在迷雾中的敌人不能被普攻（艾利克斯被动：鹰眼无视迷雾）
  const isAlexEyeOfHawk = player.character === 'alex';
  if (isPlayerInFog(state.board, target) && target.id !== player.id && !isAlexEyeOfHawk) {
    send(player.ws || getWs(room, player.id), 'error', { message: '目标在迷雾中，无法指定!' });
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
  
  // 闪避 - 玩家选择是否使用
  if (target.dodgeCharges > 0) {
    // 预估伤害（供玩家决策参考）
    let estDamage = player.attack;
    let estCrit = player.guaranteedCrit || false;
    if (player.chargeLevel > 0) {
      estDamage = Math.round(estDamage * 2);
      estCrit = true;
    }
    
    // AI目标自动决策
    if (target.isAI) {
      // 闪避致命伤害或大伤害（>30%最大生命）
      if (estDamage >= target.hp || estDamage >= target.maxHp * 0.3) {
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
      // 不闪避，继续攻击流程
    } else {
      // 真人玩家 - 发送闪避提示
      state.pendingDodge = {
        attackerId: player.id,
        targetId: target.id,
        estimatedDamage: estDamage,
        isCritical: estCrit
      };
      
      // 向目标玩家发送闪避提示
      const targetWs = getWs(room, target.id);
      if (targetWs) {
        send(targetWs, 'dodge_prompt', {
          attackerId: player.id,
          attackerName: player.name,
          targetId: target.id,
          estimatedDamage: estDamage,
          isCritical: estCrit,
          dodgeCharges: target.dodgeCharges,
          timeout: 8000
        });
      }
      
      // 通知所有玩家：正在等待闪避决定
      room.players.forEach(p => {
        if (p.ws && p.id !== target.id) {
          send(p.ws, 'game_update', {
            event: 'dodge_pending',
            attackerId: player.id,
            targetId: target.id,
            targetName: target.name
          });
        }
      });
      
      // 设置8秒超时
      state.dodgeTimeout = setTimeout(() => {
        if (state.pendingDodge && state.pendingDodge.targetId === target.id) {
          state.pendingDodge = null;
          state.dodgeTimeout = null;
          // 超时不闪避，继续攻击
          resolveAttackDamage(room, state, player, target);
        }
      }, 8000);
      
      return; // 暂停，等待玩家响应
    }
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
  
  resolveAttackDamage(room, state, player, target);
}

function resolveAttackDamage(room, state, player, target) {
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
    checkDeath(room, state, player, target);
  }
  
  const dmgResult = calculateDamage(baseDamage, isCritical);
  
  // 使用 applyDamage 函数处理护盾减伤
  const damageResult = applyDamage(target, dmgResult.damage, state, player);
  player.damageDealt += dmgResult.damage;
  state.actionUsed.attack = true;
  
  addLog(state, `${player.name} 攻击 ${target.name}，造成${dmgResult.damage}点伤害${dmgResult.isCritical ? '(暴击!)' : ''}${damageResult.shieldAbsorb > 0 ? `（护盾吸收${damageResult.shieldAbsorb}）` : ''}`);
  
  broadcastGameState(room, {
    event: 'attack',
    attackerId: player.id,
    targetId: target.id,
    damage: dmgResult.damage,
    isCritical: dmgResult.isCritical,
    targetHp: damageResult.targetHp,
    targetShield: damageResult.targetShield,
    shieldAbsorb: damageResult.shieldAbsorb,
    chargeUsed: player.chargeLevel === 0 && isCritical
  });
  
  checkDeath(room, state, target, player);
  checkGameOver(room);
}

function handleDodgeResponse(ws, player, data) {
  const room = findPlayerRoom(player.id);
  if (!room || !room.state) return;
  const state = room.state;
  if (!state.pendingDodge) return;
  if (state.pendingDodge.targetId !== player.id) return;
  
  const attacker = state.players.find(p => p.id === state.pendingDodge.attackerId);
  const target = state.players.find(p => p.id === state.pendingDodge.targetId);
  if (!attacker || !target) return;
  
  // 清除超时
  if (state.dodgeTimeout) {
    clearTimeout(state.dodgeTimeout);
    state.dodgeTimeout = null;
  }
  state.pendingDodge = null;
  
  if (data.accept && target.dodgeCharges > 0) {
    // 使用闪避
    target.dodgeCharges--;
    addLog(state, `${target.name} 闪避了 ${attacker.name} 的攻击！`);
    broadcastGameState(room, {
      event: 'attack_dodged',
      attackerId: attacker.id,
      targetId: target.id,
      reason: 'dodge'
    });
    state.actionUsed.attack = true;
    checkGameOver(room);
  } else {
    // 不闪避，继续攻击
    resolveAttackDamage(room, state, attacker, target);
  }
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
  
  // 迷雾检查：单体卡牌不能指定迷雾中的敌人（范围伤害不受影响）
  if (target && target.alive && target.id !== player.id && isPlayerInFog(state.board, target)) {
    // 自身友方不受迷雾影响；仅限制指定敌方
    const isSameTeam = state.mode === '2v2' && target.team === player.team;
    if (!isSameTeam) {
      send(player.ws || getWs(room, player.id), 'error', { message: '目标在迷雾中，无法指定!' });
      return;
    }
  }
  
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
      } else if (isControlImmune(target)) {
        addLog(state, `${target.name} 免疫控制效果，【${card.name}】被抵挡`);
        effectResult.blocked = true;
      } else {
        target.effects = target.effects || [];
        target.effects.push({ type: 'stun', duration: dur, canDraw: true, canCharge: card.canCharge || false, source: card.id });
        addLog(state, `${player.name} 对 ${target.name} 使用【${card.name}】，${dur}回合不能行动`);
        if (card.bleed) {
          target.hp = Math.max(0, target.hp - card.bleed);
          effectResult.bleed = card.bleed;
          addLog(state, `${target.name} 受到${card.bleed}点流血伤害`);
          checkDeath(room, state, target, player);
        }
      }
    }
  }
  
  else if (card.id === 'cobweb') {
    if (target) {
      if (isControlImmune(target)) {
        addLog(state, `${target.name} 免疫控制效果，【蛛网】被抵挡`);
      } else {
        target.effects = target.effects || [];
        target.effects.push({ type: 'disable_skill', duration: 1 });
        addLog(state, `${player.name} 对 ${target.name} 使用【蛛网】，下回合不能使用技能`);
      }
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
      const dmgResult = applyDamage(target, dmg, state, player);
      player.damageDealt += dmg;
      effectResult.damage = dmg;
      effectResult.trueDamage = true;
      effectResult.shieldAbsorb = dmgResult.shieldAbsorb;
      addLog(state, `${player.name} 对 ${target.name} 使用【滴水石锥】，造成${dmg}点真伤${dmgResult.shieldAbsorb > 0 ? `（护盾吸收${dmgResult.shieldAbsorb}）` : ''}`);
      checkDeath(room, state, target, player);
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
        addLog(state, `${target.name} 的水桶效果免疫了摔落伤害`);
        effectResult.blocked = true;
      } else {
        const dmgResult = applyDamage(target, dmg, state, player);
        player.damageDealt += dmg;
        effectResult.damage = dmg;
        effectResult.shieldAbsorb = dmgResult.shieldAbsorb;
        addLog(state, `${player.name} 对 ${target.name} 使用【铁砧】，造成${dmg}点摔落伤害${dmgResult.shieldAbsorb > 0 ? `（护盾吸收${dmgResult.shieldAbsorb}）` : ''}`);
        checkDeath(room, state, target, player);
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
      checkDeath(room, state, target, player);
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
      checkDeath(room, state, target, player);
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
      checkDeath(room, state, target, player);
      
      // 溅射伤害：对周围敌人
      const splashDmg = Math.round(target.maxHp * card.splashPercent / 100);
      state.players.filter(p => p.alive && p.id !== target.id && p.team !== player.team).forEach(sp => {
        const sDist = manhattanDistance(target.position, sp.position);
        if (sDist <= 2) {
          sp.hp = Math.max(0, sp.hp - splashDmg);
          player.damageDealt += splashDmg;
          effectResult.splashDamage.push({ id: sp.id, name: sp.name, damage: splashDmg });
          addLog(state, `${sp.name} 受到烟花弩溅射伤害${splashDmg}点`);
          checkDeath(room, state, sp, player);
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
      checkDeath(room, state, target, player);
      // 下回合摔落伤害
      target.effects = target.effects || [];
      target.effects.push({ type: 'pending_fall_damage', damage: card.fallDamage, turn: state.turn + 1 });
      addLog(state, `${target.name} 将在下回合受到${card.fallDamage}点摔落伤害`);
    }
  }
  
  else if (card.id === 'shulker_bullet') {
    if (target) {
      if (isControlImmune(target)) {
        addLog(state, `${target.name} 免疫控制效果，【潜影弹】的禁普攻被抵挡，但仍受摔落伤害`);
      } else {
        target.effects = target.effects || [];
        target.effects.push({ type: 'disable_attack', duration: card.duration, canCleanse: true });
      }
      target.effects = target.effects || [];
      target.effects.push({ type: 'pending_fall_damage', damage: card.fallDamage, turn: state.turn });
      addLog(state, `${player.name} 对 ${target.name} 使用【潜影弹】，${isControlImmune(target) ? '控制被抵挡' : card.duration + '回合不能普攻'}，回合结束时受${card.fallDamage}摔伤`);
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
      checkDeath(room, state, target, player);
      // TNT矿车击飞效果
      if (card.disableAttack) {
        if (isControlImmune(target)) {
          addLog(state, `${target.name} 免疫控制效果，【${card.name}】的禁普攻被抵挡`);
        } else {
          target.effects = target.effects || [];
          target.effects.push({ type: 'disable_attack', duration: card.disableAttack });
        }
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
      checkDeath(room, state, target, player);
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
      checkDeath(room, state, target, player);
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
        checkDeath(room, state, target, player);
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
          checkDeath(room, state, target, player);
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
          checkDeath(room, state, target, player);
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
          checkDeath(room, state, enemy, player);
        });
        addLog(state, `矿车对${hitEnemies.size}个敌人各造成6伤害`);
      }
      player.skillFlags.usedMinecart = true;
      success = true;
      break;
      
    case 'netherite_sword':
      // 大招：下界合金剑 - 对2格内所有敌人造成9伤害，本回合使用过末影珍珠和矿车时伤害*2
      let swordDmg = 9;
      const usedPearl = player.skillFlags.usedPearl || false;
      const usedMinecart = player.skillFlags.usedMinecart || false;
      if (usedPearl && usedMinecart) {
        swordDmg = 18;
      }
      
      state.players.forEach(target => {
        if (target.id === player.id || !target.alive) return;
        if (manhattanDistance(player.position, target.position) <= 2) {
          target.hp -= swordDmg;
          player.damageDealt += swordDmg;
          targets.push({ id: target.id, damage: swordDmg });
          checkDeath(room, state, target, player);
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
      // 迷雾检查：飞刀是单体技能，不能指定迷雾中的敌人
      if (isPlayerInFog(state.board, knifeTarget)) {
        send(ws, 'error', { message: '目标在迷雾中，无法指定!' });
        return;
      }
      
      knifeTarget.hp -= 4;
      player.damageDealt += 4;
      // 添加移动限制效果（持续1回合，本回合开始生效到下回合）
      if (isControlImmune(knifeTarget)) {
        addLog(state, `${knifeTarget.name} 免疫控制效果，飞刀的移动限制被抵挡`);
      } else {
        if (!knifeTarget.effects) knifeTarget.effects = [];
        knifeTarget.effects.push({ type: 'move_restricted', duration: 2 });
      }
      // 记录本回合被飞刀击中（用于践踏combo）
      if (!player.knifeHitTargetsThisTurn) player.knifeHitTargetsThisTurn = [];
      player.knifeHitTargetsThisTurn.push(knifeTarget.id);
      targets.push({ id: knifeTarget.id, damage: 4 });
      addLog(state, `${player.name} 使用【飞刀】对${knifeTarget.name}造成4伤害，${knifeTarget.name}下回合只能移动1格`);
      checkDeath(room, state, knifeTarget, player);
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
          if (isControlImmune(target)) {
            addLog(state, `${target.name} 免疫控制效果，【践踏】眩晕被抵挡`);
          } else {
            if (!target.effects) target.effects = [];
            target.effects.push({ type: 'stun', duration: 2 });
          }
          checkDeath(room, state, target, player);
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
        targets.push({ id: bestAlly.id, damage: 0, shieldGiven: 5 });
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
          if (isControlImmune(target)) {
            addLog(state, `${target.name} 免疫控制效果，【时之钟】眩晕被抵挡`);
          } else {
            if (!target.effects) target.effects = [];
            target.effects.push({ type: 'stun', duration: 2 });
          }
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
      
    // ============ 艾利克斯技能（射手） ============
    case 'trident':
      // 三叉戟：4格内一个目标，6伤害 + 10%目标当前血量真实伤害
      var tridentTargetId = data.targetId;
      if (!tridentTargetId) {
        send(ws, 'error', { message: '请选择目标' });
        return;
      }
      var tridentTarget = state.players.find(p => p.id === tridentTargetId && p.alive);
      if (!tridentTarget) {
        send(ws, 'error', { message: '目标无效' });
        return;
      }
      if (manhattanDistance(player.position, tridentTarget.position) > 4) {
        send(ws, 'error', { message: '三叉戟范围4格' });
        return;
      }
      if (tridentTarget.id === player.id) {
        send(ws, 'error', { message: '不能以自己为目标' });
        return;
      }
      // 艾利克斯被动：无视迷雾（射手鹰眼）
      
      var tridentTrueDmg = Math.round(tridentTarget.hp * 0.1);
      var tridentTotalDmg = 6 + tridentTrueDmg;
      tridentTarget.hp -= tridentTotalDmg;
      player.damageDealt += tridentTotalDmg;
      targets.push({ id: tridentTarget.id, damage: tridentTotalDmg, trueDamage: tridentTrueDmg });
      addLog(state, `${player.name} 使用【三叉戟】对${tridentTarget.name}造成${tridentTotalDmg}伤害（其中${tridentTrueDmg}真实伤害）`);
      checkDeath(room, state, tridentTarget, player);
      success = true;
      break;
      
    case 'scatter_shot':
      // 散射：对4格范围内所有其他角色造成5伤害
      state.players.forEach(target => {
        if (!target.alive || target.id === player.id) return;
        if (manhattanDistance(player.position, target.position) <= 4) {
          applyDamage(target, 5, state, player);
          player.damageDealt += 5;
          targets.push({ id: target.id, damage: 5 });
          checkDeath(room, state, target, player);
        }
      });
      if (targets.length === 0) {
        addLog(state, `${player.name} 使用【散射】，但没有命中任何目标`);
      } else {
        addLog(state, `${player.name} 使用【散射】！对4格内${targets.length}个目标造成5伤害`);
      }
      success = true;
      break;
      
    case 'shield_bash':
      // 盾击：获得15护盾并免疫控制1回合
      player.shield = (player.shield || 0) + 15;
      if (!player.effects) player.effects = [];
      // 清除当前控制效果并添加免疫
      player.effects = player.effects.filter(e => e.type !== 'stun' && e.type !== 'move_restricted' && e.type !== 'disable_attack');
      player.effects.push({ type: 'control_immune', duration: 2 });
      targets.push({ id: player.id, damage: 0, shieldGiven: 15 });
      addLog(state, `${player.name} 使用【盾击】！获得15护盾并免疫控制1回合`);
      success = true;
      break;
      
    case 'firework_rocket':
      // 烟花火箭：对1个目标造成10伤害，目标周围3格内敌人再受5爆炸伤害
      var rocketTargetId = data.targetId;
      if (!rocketTargetId) {
        send(ws, 'error', { message: '请选择目标' });
        return;
      }
      var rocketTarget = state.players.find(p => p.id === rocketTargetId && p.alive);
      if (!rocketTarget) {
        send(ws, 'error', { message: '目标无效' });
        return;
      }
      if (manhattanDistance(player.position, rocketTarget.position) > 4) {
        send(ws, 'error', { message: '烟花火箭射程4格' });
        return;
      }
      if (rocketTarget.id === player.id) {
        send(ws, 'error', { message: '不能以自己为目标' });
        return;
      }
      // 艾利克斯被动：无视迷雾
      
      rocketTarget.hp -= 10;
      player.damageDealt += 10;
      targets.push({ id: rocketTarget.id, damage: 10 });
      addLog(state, `${player.name} 发射【烟花火箭】命中${rocketTarget.name}，造成10伤害`);
      checkDeath(room, state, rocketTarget, player);
      
      // 爆炸范围伤害：目标周围3格内其他敌人
      state.players.forEach(target => {
        if (!target.alive || target.id === player.id || target.id === rocketTarget.id) return;
        if (manhattanDistance(rocketTarget.position, target.position) <= 3) {
          target.hp -= 5;
          player.damageDealt += 5;
          targets.push({ id: target.id, damage: 5 });
          addLog(state, `${target.name} 被烟花爆炸波及，受到5伤害`);
          checkDeath(room, state, target, player);
        }
      });
      success = true;
      break;
      
    // ============ 唤魔者技能（法师） ============
    case 'fangs':
      // 尖牙：选择方向召唤尖牙，每回合向前移动1格，最远5格
      var fangsX = data.targetX;
      var fangsY = data.targetY;
      if (fangsX === undefined || fangsY === undefined) {
        send(ws, 'error', { message: '请选择尖牙方向' });
        return;
      }
      
      var fangDX = fangsX - player.position.x;
      var fangDY = fangsY - player.position.y;
      if (fangDX === 0 && fangDY === 0) {
        send(ws, 'error', { message: '请选择尖牙方向' });
        return;
      }
      
      // 归一化方向
      var dirX = Math.sign(fangDX);
      var dirY = Math.sign(fangDY);
      
      // 是否强化：召唤3根向不同方向
      var fangDirs = [];
      if (player.empowerActive) {
        fangDirs = [
          { x: dirX, y: dirY },
          { x: -dirY, y: dirX },
          { x: dirY, y: -dirX }
        ];
        player.empowerActive = false;
      } else {
        fangDirs = [{ x: dirX, y: dirY }];
      }
      
      var fangSummoned = 0;
      fangDirs.forEach(dir => {
        var sx = player.position.x + dir.x;
        var sy = player.position.y + dir.y;
        if (sx >= 0 && sx < 8 && sy >= 0 && sy < 8) {
          state.summons.push({
            id: 'summon_' + summonIdCounter++,
            ownerId: player.id,
            type: 'fang',
            name: '尖牙',
            position: { x: sx, y: sy },
            hp: 1,
            maxHp: 1,
            attack: 7,
            direction: { x: dir.x, y: dir.y },
            range: 0,
            movesLeft: 5,
            trail: [],
            ghost: true,
            isCurrentTurn: false
          });
          fangSummoned++;
          // 召唤瞬间对落点角色造成伤害
          state.players.forEach(p => {
            if (p.alive && p.position.x === sx && p.position.y === sy) {
              applyDamage(p, 7, state, player);
              player.damageDealt += 7;
              targets.push({ id: p.id, damage: 7 });
              addLog(state, `${p.name} 被尖牙命中，受到7伤害`);
              checkDeath(room, state, p, player);
            }
          });
        }
      });
      
      if (fangSummoned === 0) {
        send(ws, 'error', { message: '该方向无法召唤尖牙' });
        return;
      }
      
      addLog(state, `${player.name} 召唤了${fangSummoned}根尖牙！`);
      success = true;
      break;
      
    case 'vexes':
      // 恼鬼：在左右格子召唤两只恼鬼
      var vexY = player.position.y;
      var vexPositions = [
        { x: player.position.x - 1, y: vexY },
        { x: player.position.x + 1, y: vexY }
      ];
      
      var vexSummoned = 0;
      var vexAttack = 5 + (player.empowerActive ? 2 : 0);
      // 强化对恼鬼是永久增益，不消耗强化标记（尖牙才会消耗）
      
      vexPositions.forEach((pos, idx) => {
        if (pos.x < 0 || pos.x >= 8) return;
        var occupied = state.players.some(p => p.alive && p.position.x === pos.x && p.position.y === pos.y);
        var summonOccupied = state.summons.some(s => s.position.x === pos.x && s.position.y === pos.y && !s.ghost);
        if (occupied || summonOccupied) return;
        
        state.summons.push({
          id: 'summon_' + summonIdCounter++,
          ownerId: player.id,
          type: 'vex',
          name: '恼鬼' + (idx + 1),
          position: { x: pos.x, y: pos.y },
          hp: 10,
          maxHp: 10,
          attack: vexAttack,
          direction: { x: 0, y: 0 },
          range: 1,
          movesLeft: 0,
          trail: [],
          isCurrentTurn: false
        });
        vexSummoned++;
      });
      
      if (vexSummoned === 0) {
        send(ws, 'error', { message: '左右格子被占用，无法召唤恼鬼' });
        return;
      }
      
      addLog(state, `${player.name} 召唤了${vexSummoned}只恼鬼！`);
      success = true;
      break;
      
    case 'empower':
      // 强化：下次尖牙召唤3根，恼鬼攻击+2
      player.empowerActive = true;
      state.summons.forEach(s => {
        if (s.ownerId === player.id && s.type === 'vex') {
          s.attack += 2;
        }
      });
      targets.push({ id: player.id, damage: 0 });
      addLog(state, `${player.name} 使用【强化】！下次尖牙召唤3根，恼鬼攻击+2(共7)`);
      success = true;
      break;
      
    case 'totem':
      // 不死图腾：被动触发，手动无法使用
      send(ws, 'error', { message: '不死图腾会在血量低于1时自动触发' });
      return;
      
    default:
      send(ws, 'error', { message: '未知技能' });
      return;
  }
  
  if (success) {
    // 设置冷却
    const cd = isUltimate ? (charUltimate ? charUltimate.cd : 6) : (ability ? ability.cd : 3);
    player.skillCooldowns[skillId] = cd;
    
    const skillEvent = {
      event: 'skill_used',
      playerId: player.id,
      skillId: skillId,
      targets: targets,
      bonusDamage: bonusDamage
    };
    
    broadcastGameState(room, skillEvent);
  }
}

function processSummonsAtTurnStart(room, state, player) {
  if (!state.summons || state.summons.length === 0) return;
  
  const playerSummons = state.summons.filter(s => s.ownerId === player.id);
  if (playerSummons.length === 0) return;
  
  playerSummons.forEach(summon => {
    if (summon.type === 'fang') {
      // 尖牙每回合向前移动1格，最远5格
      if (summon.movesLeft > 0) {
        const nextX = summon.position.x + summon.direction.x;
        const nextY = summon.position.y + summon.direction.y;
        if (nextX >= 0 && nextX < 8 && nextY >= 0 && nextY < 8) {
          summon.trail.push({ x: summon.position.x, y: summon.position.y });
          summon.position = { x: nextX, y: nextY };
        }
        summon.movesLeft--;
      }
      
      // 尖牙所在位置及轨迹对站立的角色造成7伤害
      const damagePositions = [...summon.trail, summon.position];
      const damaged = new Set();
      state.players.forEach(p => {
        if (!p.alive) return;
        if (damagePositions.some(pos => pos.x === p.position.x && pos.y === p.position.y)) {
          if (!damaged.has(p.id)) {
            applyDamage(p, 7, state, player);
            player.damageDealt += 7;
            damaged.add(p.id);
            addLog(state, `${p.name} 被尖牙撕咬，受到7伤害`);
            checkDeath(room, state, p, player);
          }
        }
      });
    } else if (summon.type === 'vex') {
      // 恼鬼：先移动追击，再攻击
      const vexRange = summon.range || 1;

      // 找范围内敌人
      let vexAttackTargets = [];
      state.players.forEach(p => {
        if (!p.alive || p.id === player.id) return;
        if (state.mode === '2v2' && p.team === player.team) return;
        const dist = manhattanDistance(summon.position, p.position);
        if (dist <= vexRange) vexAttackTargets.push(p);
      });

      // 如果范围内没有敌人，向最近敌人移动1格
      if (vexAttackTargets.length === 0) {
        let nearestTarget = null;
        let nearestDist = 999;
        state.players.forEach(p => {
          if (!p.alive || p.id === player.id) return;
          if (state.mode === '2v2' && p.team === player.team) return;
          const dist = manhattanDistance(summon.position, p.position);
          if (dist < nearestDist) { nearestDist = dist; nearestTarget = p; }
        });

        if (nearestTarget) {
          // 计算向敌人方向移动1格的最佳位置
          const dx = nearestTarget.position.x - summon.position.x;
          const dy = nearestTarget.position.y - summon.position.y;
          const candidates = [];
          // 优先沿距离差较大的轴移动
          if (Math.abs(dx) >= Math.abs(dy)) {
            if (dx !== 0) candidates.push({ x: summon.position.x + Math.sign(dx), y: summon.position.y });
            if (dy !== 0) candidates.push({ x: summon.position.x, y: summon.position.y + Math.sign(dy) });
          } else {
            if (dy !== 0) candidates.push({ x: summon.position.x, y: summon.position.y + Math.sign(dy) });
            if (dx !== 0) candidates.push({ x: summon.position.x + Math.sign(dx), y: summon.position.y });
          }
          // 保底：尝试其他方向（绕路）
          const fallbackDirs = [
            { dx: 1, dy: 0 }, { dx: -1, dy: 0 },
            { dx: 0, dy: 1 }, { dx: 0, dy: -1 }
          ];
          for (const d of fallbackDirs) {
            const fx = summon.position.x + d.dx;
            const fy = summon.position.y + d.dy;
            if (!candidates.some(c => c.x === fx && c.y === fy)) {
              candidates.push({ x: fx, y: fy });
            }
          }

          for (const pos of candidates) {
            if (pos.x < 0 || pos.x >= 8 || pos.y < 0 || pos.y >= 8) continue;
            if (!canMoveTo(state.board, pos.x, pos.y)) continue;
            // 不能踩到其他角色或召唤物
            const occupied = state.players.some(p => p.alive && p.position.x === pos.x && p.position.y === pos.y);
            const summonOccupied = state.summons.some(s => s.id !== summon.id && s.position.x === pos.x && s.position.y === pos.y && !s.ghost);
            if (occupied || summonOccupied) continue;

            // 移动
            const oldPos = { x: summon.position.x, y: summon.position.y };
            summon.position = { x: pos.x, y: pos.y };
            addLog(state, `${summon.name} 向 ${nearestTarget.name} 移动`);

            // 广播召唤物移动事件
            room.players.forEach(p => {
              if (p.ws) {
                send(p.ws, 'game_update', {
                  event: 'summon_move',
                  data: {
                    event: 'summon_move',
                    summonId: summon.id,
                    from: oldPos,
                    to: { x: pos.x, y: pos.y }
                  }
                });
              }
            });
            break;
          }

          // 移动后重新检查范围内敌人
          vexAttackTargets = [];
          state.players.forEach(p => {
            if (!p.alive || p.id === player.id) return;
            if (state.mode === '2v2' && p.team === player.team) return;
            const dist = manhattanDistance(summon.position, p.position);
            if (dist <= vexRange) vexAttackTargets.push(p);
          });
        }
      }

      // 攻击范围内所有敌人
      vexAttackTargets.forEach(target => {
        const dmgResult = calculateDamage(summon.attack, false);
        const damageResult = applyDamage(target, dmgResult.damage, state, player);
        player.damageDealt += dmgResult.damage;
        addLog(state, `${summon.name} 攻击 ${target.name}，造成${dmgResult.damage}伤害`);

        // 广播召唤物攻击事件（前端播放攻击动画）
        room.players.forEach(p => {
          if (p.ws) {
            send(p.ws, 'game_update', {
              event: 'summon_attack',
              data: {
                event: 'summon_attack',
                summonId: summon.id,
                summonPosition: summon.position,
                targetId: target.id,
                damage: dmgResult.damage,
                isCritical: dmgResult.isCritical,
                targetHp: damageResult.targetHp,
                targetShield: damageResult.targetShield,
                shieldAbsorb: damageResult.shieldAbsorb,
                totemTriggered: damageResult.totemTriggered || false
              }
            });
          }
        });

        checkDeath(room, state, target, player);
      });
    }
  });
  
  // 移除移动次数耗尽的尖牙
  state.summons = state.summons.filter(s => !(s.type === 'fang' && s.movesLeft <= 0));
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
          checkDeath(room, state, p, state.players[state.currentPlayerIndex]);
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
      
      // 控制免疫（盾击效果）
      if (e.type === 'control_immune') {
        e.duration--;
        shouldKeep = e.duration > 0;
        if (!shouldKeep) addLog(state, `${p.name} 的控制免疫效果已解除`);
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
          checkDeath(room, state, p, state.players[state.currentPlayerIndex]);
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
  
  // 处理召唤物：在玩家回合开始时尖牙移动/恼鬼攻击
  processSummonsAtTurnStart(room, state, nextPlayer);
  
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
    try {
      addLog(state, `${nextPlayer.name} 的回合时间耗尽！自动跳过`);
      state.turnTimer = null;
      state.aiTimedOut = true;  // 标记AI超时，阻止后续AI操作
      console.log(`[倒计时超时] ${nextPlayer.name} 的回合超时，调用 handleEndTurn`);
      handleEndTurn(room, nextPlayer);
      console.log(`[倒计时超时] handleEndTurn 执行完成`);
    } catch (err) {
      console.error(`[倒计时超时] 处理超时回合时出错:`, err);
      // 强制结束回合
      state.currentPlayerIndex = (state.currentPlayerIndex + 1) % state.players.length;
      startNewTurn(room);
    }
  }, TURN_TIME_LIMIT);
  
  // AI 自动行动 (内部有1200ms思考延迟+操作延迟)
  setTimeout(() => {
    checkAITurn(room);
  }, 1000);
  
  checkGameOver(room);
}

// ============ 死亡和胜利检查 ============
function checkDeath(room, state, target, killer) {
  // v33.66 生命之契：被击败瞬间自动触发，强行恢复1点生命免死
  if (target && target.alive && target.hp <= 0 && Array.isArray(target.hand)) {
    const ci = target.hand.findIndex(c => c && c.id === 'life_contract');
    if (ci !== -1) {
      target.hand.splice(ci, 1);
      target.hp = 1;
      if (state) addLog(state, `📜 ${target.name} 濒死之际【生命之契】燃起！强行恢复1点生命，免于死亡`);
      if (room) broadcastGameState(room, { event: 'life_contract_save', playerId: target.id, targetId: target.id, hp: 1 });
    }
  }
  // v33.66 幻术空间：被击败瞬间免疫死亡，恢复5血+20护盾（每次释放限一次）
  if (target && target.alive && target.hp <= 0 && Array.isArray(target.effects)) {
    const ispace = target.effects.find(e => e && e.type === 'illusion_space' && !e.deathSaveUsed);
    if (ispace) {
      ispace.deathSaveUsed = true;
      target.hp = 5;
      target.shield = (target.shield || 0) + 20;
      if (state) addLog(state, `🌌 ${target.name} 的【幻术空间】撕裂了死亡的帷幕！恢复5血并获得20护盾`);
      if (room) broadcastGameState(room, { event: 'illusion_space_save', playerId: target.id, hp: 5, shield: target.shield });
    }
  }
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
    
    // AI模式: 人类玩家死亡 → 立即结束游戏
    const isAIMode = state.players.some(p => p.isAI);
    if (isAIMode && !target.isAI) {
      // 人类玩家被击败，AI立即胜利
      const aiWinner = state.players.find(p => p.isAI && p.alive);
      state.winner = aiWinner ? aiWinner.id : (killer ? killer.id : null);
      addLog(state, `AI模式：${target.name} 被击败，游戏结束！`);
      handleGameOver(room);
      return;
    }
    
    // 真人模式: 通知死亡玩家
    if (!isAIMode && !target.isAI) {
      const deadWs = getWs(room, target.id);
      if (deadWs) {
        send(deadWs, 'player_dead', {
          deadPlayerId: target.id,
          deadPlayerName: target.name,
          killerName: killer ? killer.name : '未知',
          mode: state.mode
        });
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
  
  // 防止重复结算
  if (state._gameOver) return;
  state._gameOver = true;
  
  // 清除回合计时器
  if (state.turnTimer) {
    clearTimeout(state.turnTimer);
    state.turnTimer = null;
  }

  // 清除所有待执行的AI计时器回调，防止上一局进程残留
  if (state.aiTimerIds && state.aiTimerIds.length > 0) {
    state.aiTimerIds.forEach(tid => clearTimeout(tid));
    state.aiTimerIds = [];
  }

  // v33.46 结算即关房：立刻掐掉闪避/演出等单点定时器并从大厅摘除，不等待手机端可控的延迟回调
  closeGameRoom(room);
  
  const winnerId = state.winner;
  const isAIMode = state.players.some(p => p.isAI);
  
  // 计算奖励
  const results = state.players.map(p => {
    let isWinner = false;
    
    if (state.mode === '2v2') {
      const winnerTeam = typeof winnerId === 'number' && state.players.some(p => p.team === winnerId) ? winnerId : null;
      isWinner = p.team === winnerTeam;
    } else {
      isWinner = p.id === winnerId;
    }
    
    let gems = 0;
    if (isAIMode) {
      // AI模式: 胜利5宝石，失败2宝石（比真人少，但无限次可玩都有奖励）
      gems = isWinner ? 5 : 2;
    } else {
      // 真人模式: 不论输赢都有10绿宝石奖励
      gems = 10;
    }
    
    return {
      id: p.id,
      name: p.name,
      isAI: p.isAI,
      isWinner,
      damageDealt: p.damageDealt,
      kills: p.kills,
      gems,
      isAIMode
    };
  });
  
  // 给真实玩家发放绿宝石
  results.forEach(r => {
    if (!r.isAI && r.gems > 0) {
      const player = [...lobby.players.values()].find(lp => lp.id === r.id);
      if (player) {
        player.gems += r.gems;
        // 数据保存在客户端本地，服务器只维护内存状态
      }
    }
  });
  
  // 广播游戏结束
  room.players.forEach(p => {
    if (p.ws) {
      send(p.ws, 'game_over', {
        results,
        winnerId,
        mode: state.mode,
        isAIMode
      });
    }
  });
  
  state.started = false;
}

// ============ AI 逻辑 ============
function checkAITurn(room) {
  const state = room.state;
  if (!state || !state.started || state._gameOver) return;
  
  const current = state.players[state.currentPlayerIndex];
  if (!current || !current.isAI || !current.alive) return;
  
  // 超时检查：如果已超时，不执行任何AI操作
  if (state.aiTimedOut) {
    console.log(`[AI超时] ${current.name} 的回合已超时，跳过AI操作`);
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
    // 再次检查是否超时（防止延迟期间超时）
    if (state.aiTimedOut) {
      console.log(`[AI超时] ${current.name} 在AI思考期间超时，取消操作`);
      return;
    }
    aiTakeTurn(room, current);
  }, 1200);
}

// AI技能使用辅助函数
function tryUseSkill(room, aiPlayer, skill, nearestEnemy, weakestEnemy, enemies, state) {
  const skillId = skill.id;
  const px = aiPlayer.position.x;
  const py = aiPlayer.position.y;
  
  // 检查技能范围（根据技能类型）
  const getSkillRange = (skillId) => {
    const ranges = {
      'door_shield': 1, 'ender_pearl': 4, 'minecart': 3, 'netherite_sword': 2,
      'flying_knife': 3, 'stomp': 1, 'grant_shield': 2, 'clock_of_time': 2,
      'trident': 4, 'scatter_shot': 4, 'shield_bash': 0, 'firework_rocket': 4,
      'fangs': 3, 'vexes': 0, 'empower': 0, 'totem': 0
    };
    return ranges[skillId] || 3;
  };
  
  const range = getSkillRange(skillId);
  
  // 检查最近的敌人是否在范围内
  const nearestDist = manhattanDistance(aiPlayer.position, nearestEnemy.position);
  const weakestDist = manhattanDistance(aiPlayer.position, weakestEnemy.position);
  
  // 根据技能ID决定如何使用
  switch (skillId) {
    case 'door_shield':
      // 门板：如果敌人在1格内，或者自己HP低，使用
      if (nearestDist <= 1 || aiPlayer.hp < aiPlayer.maxHp * 0.6) {
        handleUseSkill(room, aiPlayer, { skillId });
        return true;
      }
      break;
      
    case 'ender_pearl':
      // 末影珍珠：如果离敌人较远，位移靠近
      if (nearestDist > aiPlayer.attackRange && nearestDist <= 4) {
        // 找到靠近敌人但自己能攻击到的位置
        const bestPos = findBestMove(state.board, aiPlayer, nearestEnemy, state);
        if (bestPos && manhattanDistance(bestPos, nearestEnemy.position) <= aiPlayer.attackRange) {
          handleUseSkill(room, aiPlayer, { skillId, targetX: bestPos.x, targetY: bestPos.y });
          return true;
        }
      }
      break;
      
    case 'minecart':
      // 矿车：如果有敌人在十字方向上，使用
      for (const enemy of enemies) {
        if (enemy.position.x === px || enemy.position.y === py) {
          const dist = manhattanDistance(aiPlayer.position, enemy.position);
          if (dist <= 3) {
            handleUseSkill(room, aiPlayer, { skillId });
            return true;
          }
        }
      }
      break;
      
    case 'netherite_sword':
      // 大招：如果有多个敌人在范围内，使用
      const enemiesInRange = enemies.filter(e => manhattanDistance(aiPlayer.position, e.position) <= 2);
      if (enemiesInRange.length >= 1) {
        handleUseSkill(room, aiPlayer, { skillId });
        return true;
      }
      break;
      
    case 'flying_knife':
      // 飞刀：对最近的敌人使用
      if (nearestDist <= 3 && !isPlayerInFog(state.board, nearestEnemy)) {
        handleUseSkill(room, aiPlayer, { skillId, targetId: nearestEnemy.id });
        return true;
      }
      break;
      
    case 'stomp':
      // 践踏：如果有敌人在1格内，使用
      if (nearestDist <= 1) {
        handleUseSkill(room, aiPlayer, { skillId });
        return true;
      }
      break;
      
    case 'grant_shield':
      // 赐盾：如果友军血量低，或者自己需要护盾
      const allies = state.players.filter(p => p.alive && p.id !== aiPlayer.id && p.team === aiPlayer.team);
      if (allies.length > 0 && allies.some(a => a.hp < a.maxHp * 0.5)) {
        const bestPos = findBestMove(state.board, aiPlayer, allies[0], state);
        if (bestPos && manhattanDistance(bestPos, allies[0].position) <= 3) {
          handleUseSkill(room, aiPlayer, { skillId, targetX: bestPos.x, targetY: bestPos.y });
          return true;
        }
      }
      break;
      
    case 'clock_of_time':
      // 时之钟：如果有多个敌人在范围内，使用
      const enemiesInClockRange = enemies.filter(e => manhattanDistance(aiPlayer.position, e.position) <= 2);
      if (enemiesInClockRange.length >= 1) {
        handleUseSkill(room, aiPlayer, { skillId });
        return true;
      }
      break;
      
    case 'trident':
      // 三叉戟：对最近的敌人使用（高伤害+真伤）
      if (nearestDist <= 4 && !isPlayerInFog(state.board, nearestEnemy)) {
        handleUseSkill(room, aiPlayer, { skillId, targetId: nearestEnemy.id });
        return true;
      }
      break;
      
    case 'scatter_shot':
      // 散射：4格范围内有敌人就使用
      if (nearestDist <= 4 && !isPlayerInFog(state.board, nearestEnemy)) {
        handleUseSkill(room, aiPlayer, { skillId });
        return true;
      }
      break;
      
    case 'fangs':
      // 尖牙：朝最近敌人方向召唤
      if (nearestDist <= 3 && !isPlayerInFog(state.board, nearestEnemy)) {
        handleUseSkill(room, aiPlayer, { skillId, targetX: nearestEnemy.position.x, targetY: nearestEnemy.position.y });
        return true;
      }
      break;
      
    case 'vexes':
      // 恼鬼：附近有敌人或需要分担伤害时召唤
      if (nearestDist <= 4) {
        handleUseSkill(room, aiPlayer, { skillId });
        return true;
      }
      break;
      
    case 'empower':
      // 强化：优先在尖牙CD好时使用，或场上有恼鬼时增强
      const hasVexes = state.summons && state.summons.some(s => s.ownerId === aiPlayer.id && s.type === 'vex');
      const fangsReady = !aiPlayer.skillCooldowns['fangs'] || aiPlayer.skillCooldowns['fangs'] === 0;
      if (hasVexes || (fangsReady && nearestDist <= 4)) {
        handleUseSkill(room, aiPlayer, { skillId });
        return true;
      }
      break;
      
    case 'totem':
      // 不死图腾：被动，AI不主动使用
      break;
      
    case 'shield_bash':
      // 盾击：如果自己HP低，或者敌人有控制技能，使用
      if (aiPlayer.hp < aiPlayer.maxHp * 0.5 || (aiPlayer.effects && aiPlayer.effects.some(e => e.type === 'stun'))) {
        handleUseSkill(room, aiPlayer, { skillId });
        return true;
      }
      break;
      
    case 'firework_rocket':
      // 烟花火箭：对血量最低的敌人使用（大招，高伤害+AOE）
      if (weakestDist <= 4 && !isPlayerInFog(state.board, weakestEnemy)) {
        handleUseSkill(room, aiPlayer, { skillId, targetId: weakestEnemy.id });
        return true;
      }
      break;
  }
  
  return false;
}

function aiTakeTurn(room, aiPlayer) {
  const state = room.state;

  // 游戏已结束或已停止，不再执行AI操作
  if (state._gameOver || !state.started) return;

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
  let weakestDist = manhattanDistance(aiPlayer.position, weakestEnemy.position);
  enemies.forEach(e => {
    const d = manhattanDistance(aiPlayer.position, e.position);
    if (d < minDist) { minDist = d; nearestEnemy = e; }
    if (e.hp < weakestEnemy.hp) { weakestEnemy = e; weakestDist = d; }
  });

  // 检查最近的敌人是否在迷雾中
  const enemyInFog = isPlayerInFog(state.board, nearestEnemy);
  
  // 0. 优先击杀低血量敌人（HP <= 8 且在攻击范围内）
  if (!state.actionUsed.attack && weakestEnemy.hp <= 8 && weakestDist <= aiPlayer.attackRange && !isPlayerInFog(state.board, weakestEnemy)) {
    const cell = state.board[aiPlayer.position.y][aiPlayer.position.x];
    const hasAttackDisable = aiPlayer.effects && aiPlayer.effects.some(e => e.type === 'disable_attack');
    if (!(cell.effect && cell.effect.type === 'no_attack') && !hasAttackDisable) {
      handleAttack(room, aiPlayer, { targetId: weakestEnemy.id });
      setTimeout(() => aiTakeTurn(room, aiPlayer), 1200);
      return;
    }
  }
  
  // 1. 尝试使用卡牌 - AI可以使用多张卡牌
  if (aiPlayer.hand.length > 0) {
    const damageTypes = ['damage', 'true_damage', 'fall_damage', 'wind', 'multi_damage', 'volley', 'percent_damage'];
    const dotTypes = ['burn', 'dot'];
    const stunTypes = ['stun', 'disable_attack', 'disable_skill', 'disable_draw'];
    const healTypes = ['heal'];
    const selfBuffTypes = ['dodge', 'block', 'kill', 'jump_crit', 'food', 'beacon', 'water_bucket', 'ender_thunder'];
    
    // 紧急治疗：HP低于35%时优先治疗
    if (aiPlayer.hp < aiPlayer.maxHp * 0.35) {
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
    
    // 优先：传说卡牌（但如果目标低血量，用普通卡即可击杀则不浪费）
    const legendaryCard = aiPlayer.hand.find(c => c.rarity === 'legendary');
    if (legendaryCard && minDist <= (legendaryCard.range || 3)) {
      const target = (legendaryCard.type === 'heal' || enemyInFog) ? aiPlayer : nearestEnemy;
      handleUseCard(room, aiPlayer, {
        cardUid: legendaryCard.uid,
        targetId: target.id
      });
      setTimeout(() => aiTakeTurn(room, aiPlayer), 1800);
      return;
    }
    
    // 史诗伤害卡（不浪费在高血量目标上如果低血量敌人可被击杀）
    const epicDmgCard = aiPlayer.hand.find(c => c.rarity === 'epic' && (damageTypes.includes(c.type) || dotTypes.includes(c.type)));
    if (epicDmgCard && minDist <= (epicDmgCard.range || 3) && !enemyInFog) {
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
    
    // 控制卡牌（对高血量敌人使用更有价值）
    const controlCard = aiPlayer.hand.find(c => stunTypes.includes(c.type));
    if (controlCard && minDist <= (controlCard.range || 3) && nearestEnemy.hp > 30 && !enemyInFog) {
      handleUseCard(room, aiPlayer, {
        cardUid: controlCard.uid,
        targetId: nearestEnemy.id
      });
      setTimeout(() => aiTakeTurn(room, aiPlayer), 1800);
      return;
    }
    
    // 伤害卡（优先对最低血量敌人使用以完成击杀）
    const damageCard = aiPlayer.hand.find(c => damageTypes.includes(c.type));
    if (damageCard) {
      // 选择最佳目标：低血量优先，其次最近
      let cardTarget = nearestEnemy;
      let cardTargetDist = minDist;
      if (weakestEnemy.hp <= (damageCard.value || 5) + 3 && !isPlayerInFog(state.board, weakestEnemy)) {
        cardTarget = weakestEnemy;
        cardTargetDist = weakestDist;
      }
      if (cardTargetDist <= (damageCard.range || 3) && !isPlayerInFog(state.board, cardTarget)) {
        handleUseCard(room, aiPlayer, {
          cardUid: damageCard.uid,
          targetId: cardTarget.id
        });
        setTimeout(() => aiTakeTurn(room, aiPlayer), 1800);
        return;
      }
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
      const cardTargetId = (anyCard.type === 'heal' || enemyInFog) ? aiPlayer.id : nearestEnemy.id;
      handleUseCard(room, aiPlayer, {
        cardUid: anyCard.uid,
        targetId: cardTargetId
      });
      setTimeout(() => aiTakeTurn(room, aiPlayer), 1800);
      return;
    }
  }
  
  // 1.5 尝试使用技能（唤魔者有特殊连招优先级）
  if (aiPlayer.character && aiPlayer.character.abilities) {
    const availableSkills = aiPlayer.character.abilities.filter(a => {
      const cd = aiPlayer.skillCooldowns[a.id];
      return !cd || cd === 0;
    });
    
    // 唤魔者特殊连招：强化 → 尖牙/恼鬼
    if (aiPlayer.characterId === 'evoker') {
      // 优先使用强化（如果尖牙或恼鬼CD好了）
      const empowerSkill = availableSkills.find(a => a.id === 'empower');
      if (empowerSkill && !aiPlayer.empowerActive) {
        const fangsReady = availableSkills.some(a => a.id === 'fangs');
        const vexesReady = availableSkills.some(a => a.id === 'vexes');
        if (fangsReady || vexesReady) {
          const skillUsed = tryUseSkill(room, aiPlayer, empowerSkill, nearestEnemy, weakestEnemy, enemies, state);
          if (skillUsed) {
            setTimeout(() => aiTakeTurn(room, aiPlayer), 1500);
            return;
          }
        }
      }
      // 然后优先尖牙（强化后召唤3根）
      const fangsSkill = availableSkills.find(a => a.id === 'fangs');
      if (fangsSkill) {
        const skillUsed = tryUseSkill(room, aiPlayer, fangsSkill, nearestEnemy, weakestEnemy, enemies, state);
        if (skillUsed) {
          setTimeout(() => aiTakeTurn(room, aiPlayer), 1500);
          return;
        }
      }
      // 然后恼鬼
      const vexesSkill = availableSkills.find(a => a.id === 'vexes');
      if (vexesSkill) {
        const skillUsed = tryUseSkill(room, aiPlayer, vexesSkill, nearestEnemy, weakestEnemy, enemies, state);
        if (skillUsed) {
          setTimeout(() => aiTakeTurn(room, aiPlayer), 1500);
          return;
        }
      }
    }
    
    // 其他角色：按默认优先级尝试技能
    for (const skill of availableSkills) {
      const skillUsed = tryUseSkill(room, aiPlayer, skill, nearestEnemy, weakestEnemy, enemies, state);
      if (skillUsed) {
        setTimeout(() => aiTakeTurn(room, aiPlayer), 1500);
        return;
      }
    }
    
    // 检查大招
    if (aiPlayer.character.ultimate) {
      const ult = aiPlayer.character.ultimate;
      const ultCD = aiPlayer.skillCooldowns[ult.id];
      if (!ultCD || ultCD === 0) {
        const ultUsed = tryUseSkill(room, aiPlayer, ult, nearestEnemy, weakestEnemy, enemies, state);
        if (ultUsed) {
          setTimeout(() => aiTakeTurn(room, aiPlayer), 1500);
          return;
        }
      }
    }
  }
  
  // 2. 尝试攻击
  if (!state.actionUsed.attack && minDist <= aiPlayer.attackRange && !enemyInFog) {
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
  
  // 4. 蓄力（仅在敌人刚超出攻击范围时蓄力，下回合靠近后暴击）
  if (!state.actionUsed.charge && aiPlayer.chargeLevel === 0 && minDist > aiPlayer.attackRange && minDist <= aiPlayer.attackRange + aiPlayer.moveRange + 1) {
    handleCharge(room, aiPlayer);
    setTimeout(() => aiTakeTurn(room, aiPlayer), 800);
    return;
  }
  
  // 4.5 如果无法做任何事但已经在攻击范围内，也蓄力
  if (!state.actionUsed.charge && aiPlayer.chargeLevel === 0 && minDist <= aiPlayer.attackRange) {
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
  const currentCell = board[aiPlayer.position.y][aiPlayer.position.x];
  const currentOnLava = currentCell.effect && currentCell.effect.type === 'lava';
  const isMelee = aiPlayer.attackRange <= 2;
  const lowHP = aiPlayer.hp < aiPlayer.maxHp * 0.35;

  // 检查格子是否被占据（玩家或召唤物）
  function isOccupied(x, y) {
    if (state.players.some(p => p.alive && p.id !== aiPlayer.id && p.position.x === x && p.position.y === y)) return true;
    if (state.summons && state.summons.some(s => s.position.x === x && s.position.y === y && !s.ghost)) return true;
    return false;
  }

  for (let dx = -range; dx <= range; dx++) {
    for (let dy = -range; dy <= range; dy++) {
      if (dx === 0 && dy === 0) continue;
      if (Math.abs(dx) + Math.abs(dy) > range) continue;

      const nx = aiPlayer.position.x + dx;
      const ny = aiPlayer.position.y + dy;

      if (!canMoveTo(board, nx, ny)) continue;
      if (isOccupied(nx, ny)) continue;

      const cell = board[ny][nx];
      let score = 0;
      let tier = 2; // 0=最优, 1=可接受, 2=保底

      const dist = Math.abs(nx - enemy.position.x) + Math.abs(ny - enemy.position.y);

      // 距离敌人越近越好
      score -= dist * 10;

      // 如果移动后能进入攻击范围，大幅加分
      if (dist <= aiPlayer.attackRange) {
        score += 50;
        tier = Math.min(tier, 0);
      }

      // 当前在岩浆上，优先逃离
      if (currentOnLava) {
        if (!cell.effect || cell.effect.type !== 'lava') {
          score += 80;
          tier = Math.min(tier, 0);
        }
      }

      // 地形评分
      if (cell.effect) {
        switch (cell.effect.type) {
          case 'lava':
            // 岩浆：扣分但不完全回避，保底可用
            score -= 40;
            break;
          case 'water':
            // 水域：近战扣分（无法攻击），远程无所谓
            if (isMelee) {
              score -= 15;
              if (dist > aiPlayer.attackRange) tier = Math.min(tier, 1);
            } else {
              score -= 2;
            }
            break;
          case 'fog':
            // 迷雾：轻微扣分，但可隐身
            score -= 3;
            break;
        }
      }

      // 森林有防御加成
      if (cell.effect && cell.effect.type === 'forest') score += 5;

      // 低血量时避免进入敌人攻击范围
      if (lowHP && dist <= enemy.attackRange) {
        score -= 25;
      }

      // 不移动也是一种选择，如果当前位置已经很好
      const currentDist = Math.abs(aiPlayer.position.x - enemy.position.x) + Math.abs(aiPlayer.position.y - enemy.position.y);
      if (currentDist <= aiPlayer.attackRange && dist > aiPlayer.attackRange) {
        // 当前已在攻击范围，不要移出
        score -= 30;
      }

      moves.push({ x: nx, y: ny, dist, score, tier });
    }
  }

  if (moves.length === 0) return null;

  // 先按tier排序（tier小的优先），再按score排序
  moves.sort((a, b) => {
    if (a.tier !== b.tier) return a.tier - b.tier;
    return b.score - a.score;
  });

  return moves[0];
}

// ============ 辅助函数 ============
function findPlayerRoom(playerId) {
  for (const room of lobby.rooms.values()) {
    if (room.players.some(p => p.id === playerId)) return room;
  }
  return null;
}

// v33.46 房间关停：结算/主动退出时立刻掐掉整局延迟回调并从大厅摘除房间。
// 手机后台会节流/冻结 setTimeout，旧版只靠结算后延迟回收会让上一局房间与 AI 定时器驻留。
function closeGameRoom(room) {
  if (!room) return false;
  const state = room.state;
  if (state) {
    if (state.turnTimer) { try { clearTimeout(state.turnTimer); } catch (e) {} state.turnTimer = null; }
    if (state.aiTimerIds && state.aiTimerIds.length > 0) {
      state.aiTimerIds.forEach(tid => { try { clearTimeout(tid); } catch (e) {} });
      state.aiTimerIds = [];
    }
    ['sansMissTimeout', 'dodgeTimeout', 'cardDodgeTimeout', 'bossDodgeTimeout', '_timerAutoResume'].forEach(k => {
      if (state[k]) { try { clearTimeout(state[k]); } catch (e) {} state[k] = null; }
    });
    state._gameOver = true;
    state.started = false;
  }
  room._closed = true;
  try { lobby.rooms.delete(room.id); } catch (e) {}
  return true;
}

// v33.46：客户端显式关房（返回大厅/中途退出），只关自己所在的房间。
function handleCloseRoom(ws, player, data) {
  const room = findPlayerRoom(player.id);
  if (!room) { send(ws, 'room_closed', { roomId: data && data.roomId, closed: false }); return; }
  const roomId = room.id;
  const state = room.state;
  const wasActive = state && state.started && !state._gameOver;
  closeGameRoom(room);
  if (wasActive && room.players && room.players.length) {
    room.players.forEach(p => {
      if (p.ws && p.ws !== ws) {
        send(p.ws, 'game_over', {
          results: [{ id: p.id, name: p.name, isWinner: true, gems: 0 }],
          winnerId: p.id, mode: state.mode, isAIMode: false,
          opponentDisconnected: true, leftPlayerName: player.name
        });
      }
    });
  }
  send(ws, 'room_closed', { roomId: roomId, closed: true });
}

// 清理玩家所在的旧房间（重置房间）
function cleanupPlayerRoom(playerId) {
  for (const [roomId, room] of lobby.rooms.entries()) {
    const p = room.players.find(p => p.id === playerId);
    if (p) {
      // 清除游戏状态中的计时器
      if (room.state) {
        if (room.state.turnTimer) clearTimeout(room.state.turnTimer);
        if (room.state.aiTimerIds && room.state.aiTimerIds.length > 0) {
          room.state.aiTimerIds.forEach(tid => clearTimeout(tid));
        }
        room.state._gameOver = true;
        room.state.started = false;
      }
      // 从房间移除该玩家
      room.players = room.players.filter(rp => rp.id !== playerId);
      // 如果房间空了，删除房间
      if (room.players.length === 0 || room.players.every(p => p.isAI)) {
        lobby.rooms.delete(roomId);
      }
    }
  }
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
        event: event ? event.event : 'state_update',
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
            characterId: gp.character ? gp.character.id : '',
            skillCooldowns: gp.skillCooldowns || {},
            doorShieldActive: gp.doorShieldActive || false,
            skillFlags: gp.skillFlags || {},
            isCurrentTurn: state.players[state.currentPlayerIndex].id === gp.id,
            fogHidden: isPlayerInFog(state.board, gp)
          })),
          myHand: myPlayer ? myPlayer.hand : [],
          myHandCount: myPlayer ? myPlayer.hand.length : 0,
          turn: state.turn,
          currentPlayerId: state.players[state.currentPlayerIndex].id,
          actionUsed: state.players[state.currentPlayerIndex].id === p.id ? state.actionUsed : undefined,
          log: state.log.slice(-10),
          summons: state.summons ? state.summons.map(s => ({
            id: s.id,
            ownerId: s.ownerId,
            type: s.type,
            name: s.name,
            position: s.position,
            hp: s.hp,
            maxHp: s.maxHp,
            attack: s.attack,
            direction: s.direction,
            range: s.range,
            movesLeft: s.movesLeft || 0,
            ghost: s.ghost || false,
            isCurrentTurn: s.isCurrentTurn || false
          })) : []
        }
      });
    }
  });
}

// ============ 商店系统 ============
function getShopCharacters(player) {
  // 角色商店
  const shopList = [
    { id: 'steve', name: '史蒂夫', rarity: 'common', icon: '⚔️', price: 0, owned: player.ownedCharacters.includes('steve'), class: '战士', hp: 50, attack: 3, attackRange: 3, description: '多技能战士：门板/末影珍珠/矿车/下界合金剑（大招9伤害）' },
    { id: 'golem_golden', name: '金契傀儡', rarity: 'epic', icon: '🗿', price: 150, owned: player.ownedCharacters.includes('golem_golden'), class: '坦克', hp: 75, attack: 3, attackRange: 1, description: '坦克型，能控能辅，多技能' },
    { id: 'alex', name: '艾利克斯', rarity: 'epic', icon: '🏹', price: 200, owned: player.ownedCharacters.includes('alex'), class: '射手', hp: 38, attack: 3, attackRange: 4, description: '远程射手：三叉戟/散射/盾击/烟花火箭（大招单体10+范围5）' },
    { id: 'evoker', name: '唤魔者', rarity: 'epic', icon: '🔮', price: 180, owned: player.ownedCharacters.includes('evoker'), class: '法师', hp: 32, attack: 3, attackRange: 3, description: '召唤法师：尖牙(不占格)/恼鬼(攻5)/强化/不死图腾（被动免死复活）' }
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
  
  // 数据保存在客户端本地，服务器只维护内存状态
  
  send(ws, 'purchase_success', {
    characterId: char.id,
    gems: player.gems
  });
  
  send(ws, 'shop_data', { gems: player.gems, characters: getShopCharacters(player) });
}

// ============ 兑换码处理 ============
function handleRedeemCode(ws, player, data) {
  var code = (data.code || '').trim().toLowerCase();
  
  if (!code) {
    send(ws, 'redeem_error', { message: '请输入兑换码' });
    return;
  }
  
  var codeInfo = REDEEM_CODES[code];
  if (!codeInfo) {
    send(ws, 'redeem_error', { message: '兑换码无效或已过期' });
    return;
  }
  
  if (player.redeemedCodes && player.redeemedCodes.has(code)) {
    send(ws, 'redeem_error', { message: '该兑换码已使用过' });
    return;
  }
  
  // 发放奖励（v33.18：支持 character 字段直接发放角色；发放量用局部变量，禁止改写共享码表）
  var giveReward = codeInfo.reward || 0;
  var rewardDesc = codeInfo.desc || (giveReward + '绿宝石');
  if (codeInfo.character) {
    if (!Array.isArray(player.ownedCharacters)) player.ownedCharacters = ['steve'];
    if (!player.ownedCharacters.includes(codeInfo.character)) {
      player.ownedCharacters.push(codeInfo.character);
      rewardDesc = '角色【' + (codeInfo.charName || codeInfo.character) + '】';
    } else {
      giveReward = 200;
      rewardDesc = '200绿宝石（' + (codeInfo.charName || codeInfo.character) + '已拥有）';
    }
  }
  player.gems += giveReward;
  if (!player.redeemedCodes) player.redeemedCodes = new Set();
  player.redeemedCodes.add(code);
  
  send(ws, 'redeem_success', {
    reward: giveReward,
    gems: player.gems,
    desc: rewardDesc,
    character: codeInfo.character || null,
    ownedCharacters: Array.isArray(player.ownedCharacters) ? player.ownedCharacters.slice() : []
  });
}

// ============ 棋子皮肤系统 ============
const SKIN_DEFINITIONS = [
  { id: 'skin-default', name: '默认史蒂夫', charId: 'steve', icon: '⚔️', price: 0, rarity: 'common' },
  { id: 'skin-steve-diamond', name: '钻石史蒂夫', charId: 'steve', icon: '💎', price: 200, rarity: 'rare' },
  { id: 'skin-golem-golden', name: '金契傀儡', charId: 'golem_golden', icon: '🗿', price: 0, rarity: 'epic' },
  { id: 'skin-golem-enchanted', name: '附魔金契傀儡', charId: 'golem_golden', icon: '✨', price: 300, rarity: 'epic' },
  { id: 'skin-zombie', name: '僵尸', charId: null, icon: '🧟', price: 100, rarity: 'common' },
  { id: 'skin-skeleton', name: '骷髅', charId: null, icon: '💀', price: 150, rarity: 'rare' }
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
  
  // 延迟启动localtunnel（等服务器稳定后再建隧道）- Electron 环境下跳过
  if (!process.env.SKIP_TUNNEL) {
    setTimeout(startTunnel, 2000);
  }
});
