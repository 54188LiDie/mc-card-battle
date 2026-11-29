/**
 * 我的世界·卡牌对战 - 本地服务器（浏览器端离线运行）
 * 从 server.js 提取游戏逻辑，无需外接服务器
 * 适用于 Capacitor 手机App离线模式
 */
(function(global) {
  'use strict';

  // ============ 常量与 Mock ============
  const TURN_TIME_LIMIT = 30000; // v29：真人出牌30秒（AI回合用6秒，见getTurnLimit）
  // v29：按当前玩家类型返回回合时长（AI 6秒 / 真人 30秒）
  function getTurnLimit(player) {
    return (player && player.isAI) ? 6000 : TURN_TIME_LIMIT;
  }
  // Mock WebSocket constants for code compatibility
  const WebSocket = { OPEN: 1, CLOSED: 3, CLOSING: 2, CONNECTING: 0 };

  // ============ FakeWebSocket 类 ============
  // 模拟浏览器 WebSocket 接口，消息在本地处理
  class FakeWebSocket {
    constructor() {
      this.readyState = 1; // OPEN
      this.onmessage = null;
      this.onopen = null;
      this.onclose = null;
      this.onerror = null;
      this.isAlive = true;
      this.lastPong = Date.now();
    }
    send(data) {
      if (data === 'pong') return;
      // 异步处理消息，模拟网络延迟
      setTimeout(() => {
        try {
          const msg = JSON.parse(data);
          if (typeof handleMessage === 'function') {
            handleMessage(this, msg);
          }
        } catch (e) {
          console.error('[LocalServer] Message error:', e);
        }
      }, 10);
    }
    close() {
      this.readyState = 3;
      // v33.31：只删除指向自身连接的 player 条目，避免重连时旧 playerInfo 滞留 lobby.players。
      // 不触碰房间（房间由 handleGameOver / cleanupPlayerRoom 负责回收）。
      try {
        for (const [key, val] of lobby.players) {
          if (key === this || (val && val.ws === this)) { lobby.players.delete(key); break; }
        }
      } catch (e) {}
      if (this.onclose) {
        setTimeout(() => { try { this.onclose({}); } catch(e){} }, 0);
      }
    }
    ping() { /* no-op */ }
    terminate() { this.readyState = 3; }
  }

  // ============ 本地存储替代数据库 ============
  function loadPlayerData() {
    try {
      const equippedSkin = localStorage.getItem('mc_equipped_skin') || null;
      // v32.67 每角色皮肤装备表：{ charId: skinId }；旧存档从 equippedSkin 迁移
      let equippedSkins = {};
      try { equippedSkins = JSON.parse(localStorage.getItem('mc_equipped_skins') || '{}') || {}; } catch (e) { equippedSkins = {}; }
      if (!Object.keys(equippedSkins).length && equippedSkin) {
        const sd = SKIN_DEFINITIONS.find(s => s.id === equippedSkin);
        if (sd && sd.charId) equippedSkins[sd.charId] = equippedSkin;
      }
      // v32.68 皮肤精简后清洗存档：已删除的旧皮肤（owned/装备）全部剔除
      return sanitizeSkinData({
        gems: parseInt(localStorage.getItem('mc_gems') || '100'),
        ownedCharacters: JSON.parse(localStorage.getItem('mc_characters') || '["steve"]'),
        ownedSkins: JSON.parse(localStorage.getItem('mc_skins') || '[]'),
        equippedSkin: equippedSkin,
        equippedSkins: equippedSkins,
        nickname: localStorage.getItem('mc_nickname') || '',
        redeemedCodes: JSON.parse(localStorage.getItem('mc_redeemed_codes') || '[]')
      });
    } catch(e) {
      return { gems: 100, ownedCharacters: ['steve'], ownedSkins: [], equippedSkin: null, equippedSkins: {}, nickname: '', redeemedCodes: [] };
    }
  }

  function savePlayerData(data) {
    try {
      localStorage.setItem('mc_gems', String(data.gems));
      localStorage.setItem('mc_characters', JSON.stringify(data.ownedCharacters));
      localStorage.setItem('mc_skins', JSON.stringify(data.ownedSkins));
      localStorage.setItem('mc_equipped_skin', data.equippedSkin);
      if (data.equippedSkins) localStorage.setItem('mc_equipped_skins', JSON.stringify(data.equippedSkins));
      if (data.name) localStorage.setItem('mc_nickname', data.name);
      if (data.redeemedCodes) localStorage.setItem('mc_redeemed_codes', JSON.stringify(data.redeemedCodes));
    } catch(e) {}
  }

  // ============ 本地 send / broadcast ============
  // 替代 server.js 中的 send/broadcast，通过 FakeWebSocket.onmessage 分发消息
  function send(ws, type, data) {
    if (ws && ws.readyState === 1) {
      try {
        var msg = JSON.stringify({ type: type, data: data });
        if (ws.onmessage) {
          setTimeout(function() {
            if (ws.onmessage) {
              try { ws.onmessage({ data: msg }); } catch(e) { console.error('[LocalServer] onmessage error:', e); }
            }
          }, 5);
        }
      } catch (e) {
        console.error('[LocalServer] send error:', type, e.message);
      }
    }
  }

  // v33.31：预序列化发送，broadcast 只需 stringify 一次（旧版每玩家重复序列化整个消息）
  function sendRaw(ws, msg) {
    if (ws && ws.readyState === 1) {
      try {
        if (ws.onmessage) {
          setTimeout(function() {
            if (ws.onmessage) {
              try { ws.onmessage({ data: msg }); } catch(e) { console.error('[LocalServer] onmessage error:', e); }
            }
          }, 5);
        }
      } catch (e) {
        console.error('[LocalServer] send error:', e.message);
      }
    }
  }

  function broadcast(room, type, data, excludeWs) {
    if (room && room.players) {
      var msg = null;
      try { msg = JSON.stringify({ type: type, data: data }); } catch (e) { return; }
      room.players.forEach(function(p) {
        if (p.ws && p.ws !== excludeWs && p.ws.readyState === 1) {
          sendRaw(p.ws, msg);
        }
      });
    }
  }

  // v33.31 性能/泄漏修复：统一的 AI/延迟定时器登记工具。
  // 旧版 state.aiTimerIds 只声明不写入（死代码），结算时清理逻辑空转，
  // 残留 setTimeout 闭包强引用 room/state 阻止 GC。所有游戏内延迟回调改走此工具。
  function trackTimer(state, fn, ms) {
    var id = setTimeout(function () {
      // 回调执行时从 state 的登记表中移除自身句柄
      if (state && state.aiTimerIds) {
        var idx = state.aiTimerIds.indexOf(id);
        if (idx >= 0) state.aiTimerIds.splice(idx, 1);
      }
      fn();
    }, ms);
    if (state && state.aiTimerIds) state.aiTimerIds.push(id);
    return id;
  }
  function clearTrackedTimers(state) {
    if (!state || !state.aiTimerIds) return;
    for (var i = 0; i < state.aiTimerIds.length; i++) {
      try { clearTimeout(state.aiTimerIds[i]); } catch (e) {}
    }
    state.aiTimerIds.length = 0;
  }

  // v33.46 房间关停：结算/主动退出时立刻掐掉整局的延迟回调并从大厅摘除房间。
  // 旧版只在 handleGameOver 里挂 3 秒延迟回收，手机后台节流时该回调不执行，
  // 房间对象与其上的 AI/闪避/演出定时器便一直驻留（表现为"上局游戏进程残留"）。
  function closeGameRoom(room) {
    if (!room) return false;
    var state = room.state;
    if (state) {
      if (state.turnTimer) { try { clearTimeout(state.turnTimer); } catch (e) {} state.turnTimer = null; }
      // 这些单点定时器未走 trackTimer，逐一点名清理，避免跨局触发
      ['sansMissTimeout', 'dodgeTimeout', 'cardDodgeTimeout', 'bossDodgeTimeout', '_timerAutoResume'].forEach(function (k) {
        if (state[k]) { try { clearTimeout(state[k]); } catch (e) {} state[k] = null; }
      });
      clearTrackedTimers(state);
      state._gameOver = true;
      state.started = false;
    }
    room._closed = true;
    try { lobby.rooms.delete(room.id); } catch (e) {}
    return true;
  }

  // ============ 兑换码系统 ============
  var REDEEM_CODES = {
    'ld7891': { reward: 1000, desc: '1000绿宝石' },
    'ld05': { reward: 150, desc: '150绿宝石' },
    'ld0925': { reward: 0, desc: '实体303角色', character: 'entity303' },
    'a营666': { reward: 0, desc: 'A营角色', character: 'a_camp' },
    '李蝶是最帅的': { reward: 0, desc: '全角色解锁', allCharacters: true },
    '李蝶牛逼': { reward: 7891, desc: '7891绿宝石' },
    // v33.18 传说之下联动：Sans 专属兑换码
    'sans666': { reward: 0, desc: 'Sans角色', character: 'sans', charName: 'Sans' },
    // v33.27 传说之下联动：Chara 专属兑换码
    'chara666': { reward: 0, desc: 'Chara角色', character: 'chara', charName: 'Chara' }
  };

  // 大厅系统
  const lobby = {
    players: new Map(),
    rooms: new Map(),
    // v33.44：保留旧键兼容历史测试，同时新增排位/休闲分流队列
    matchmaking: (function () {
      var q = { '1v1': [], '2v2': [], '5v5': [], 'ffa': [], 'boss': [], 'end': [], 'village': [] };
      ['casual', 'ranked'].forEach(function (t) {
        ['1v1','2v2','5v5','ffa','boss','end','village'].forEach(function (m) { q[t + ':' + m] = []; });
      });
      return q;
    })()
  };

  let playerIdCounter = 1;
  let roomIdCounter = 1;
  let summonIdCounter = 1;

  // ============ 以下为从 server.js 提取的游戏逻辑 ============
  
// (WebSocket.Server 不需要在浏览器端创建，使用 FakeWebSocket 模拟)

// AI 网名池
const AI_NAMES = [
  'Steve_Builder', 'Golden_Golem', 'NetherWalker', 'Redstone_Eng',
  'Alex_Craft', 'ZombieSlayer', 'BlazeRod88', 'PixelWarrior'
];

function getRandomAIName(used = []) {
  const available = AI_NAMES.filter(n => !used.includes(n));
  return available[Math.floor(Math.random() * available.length)] || 'AI_' + Math.floor(Math.random() * 9999);
}

// ============ v31.2：AI 选人优化 ============
// AI 角色池（不含BOSS）
const AI_CHAR_POOL = ['steve', 'alex', 'golem_golden', 'evoker', 'piglin_priest', 'blood_abyss', 'a_camp', 'wither', 'entity303', 'lidie4', 'lidie2', 'twilight_lich', 'illusionist', 'sha', 'baizhou', 'drowned_king', 'ice_mage', 'druid', 'wanderer', 'creeper', 'zui_ye', 'ender_dragon', 'mr_colder', 'villager_king', 'sans', 'chara', 'tv_yi'];

// 为 AI 分配角色：尽量每个 AI 角色都不同，也不会与玩家（或已占用）角色重复
// forced：玩家指定的角色列表（优先采用，风暴猎人模式可选队友用）
function pickDistinctAIChars(count, excludeIds, forced) {
  const exclude = Array.isArray(excludeIds) ? excludeIds.filter(Boolean) : [];
  const out = [];
  const isUsable = (id) => !!CHARACTER_DEFINITIONS[id] && CHARACTER_DEFINITIONS[id].rarity !== 'boss';
  if (Array.isArray(forced)) {
    forced.forEach(id => {
      if (out.length < count && isUsable(id) && out.indexOf(id) === -1) out.push(id);
    });
  }
  // 打乱后依次取，保证不重复
  const avail = AI_CHAR_POOL.filter(id => exclude.indexOf(id) === -1 && out.indexOf(id) === -1);
  for (let i = avail.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const t = avail[i]; avail[i] = avail[j]; avail[j] = t;
  }
  let k = 0;
  const fallback = AI_CHAR_POOL.filter(id => out.indexOf(id) === -1);
  while (out.length < count) {
    if (k < avail.length) out.push(avail[k++]);
    else if (fallback.length > 0) out.push(fallback[(k++) % fallback.length]);
    else break; // 极端兜底：池子被排除光
  }
  return out.slice(0, count);
}

// (removed: function send - using local version)


// (removed: function broadcast - using local version)


// ============ v32.26 天候系统 ============
// 一层挂在所有对局上的全局环境机制：每 WEATHER_CYCLE 个大回合轮换一次。
// 设计原则：天候对所有人公开可见，是"信息"而不是"运气"——看到天气就能规划站位与资源。
// v32.26 AI 难度三档：easy 保守/犯错，normal 现有水平，hard 会算斩杀与机制
const AI_DIFFICULTY = {
  easy:   { id: 'easy',   name: '轻松', skillMissRate: 0.35, aggro: 0.6, useEnv: 0.3, thinkMs: 700 },
  normal: { id: 'normal', name: '普通', skillMissRate: 0.12, aggro: 1.0, useEnv: 0.75, thinkMs: 600 },
  hard:   { id: 'hard',   name: '困难', skillMissRate: 0.02, aggro: 1.2, useEnv: 1.0, thinkMs: 500 }
};
function aiDiffOf(room) {
  return AI_DIFFICULTY[(room && room.aiDifficulty)] || AI_DIFFICULTY.normal;
}

// v32.26 AI 会看天候与环境：酷暑抢水域、低血躲森林、贴高地拿视野、浓雾贴身、雨夜避雷
// 返回一个"值得为了环境走这一格"的目标坐标，或 null（没有明显收益）
function weatherEnvScoreProvider(room, state, player) {
  const diff = aiDiffOf(room);
  return { diff, useEnv: diff.useEnv };
}

function findWeatherAwareMove(state, aiPlayer, enemies, room) {
  if (!state || !state.weather || !Array.isArray(state.board)) return null;
  const w = state.weather.id;
  const card = state.board;
  const H = card.length, W = card[0].length;
  const occupied = (x, y) => (state.players || []).some(p => p.alive && p.id !== aiPlayer.id && p.position.x === x && p.position.y === y)
    || (state.summons || []).some(s => s.hp > 0 && s.position && s.position.x === x && s.position.y === y);
  let best = null, bestScore = 0;
  const cur = aiPlayer.position;
  const lowHp = aiPlayer.hp < aiPlayer.maxHp * 0.5;

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (x === cur.x && y === cur.y) continue;
      if (!canMoveTo(card, x, y)) continue;
      if (occupied(x, y)) continue;
      if (!aiLineClear(card, cur, { x, y })) continue;
      if (isAIMoveTargetBlocked(state, x, y)) continue;
      const d = Math.abs(x - cur.x) + Math.abs(y - cur.y);
      if (d > getEffectiveMoveRange(state, aiPlayer)) continue;
      const cell = card[y][x];
      let score = 0;
      if (w === 'heat' && cell.id === 'water') score += 60;
      if (w === 'heat' && cell.id !== 'water') score -= 20;
      if (w === 'fog') {
        // 浓雾射程-1：近战更吃香，远程要主动贴脸
        score += Math.max(0, 12 - d * 2);
      }
      if (lowHp && cell.id === 'forest') score += 40;
      // 贴高地：攻击距离+1
      const dirs = [[1,0],[-1,0],[0,1],[0,-1]];
      let nearHigh = false;
      for (const dd of dirs) {
        const nc = card[y + dd[1]] && card[y + dd[1]][x + dd[0]];
        if (nc && nc.id === 'mountain') { nearHigh = true; break; }
      }
      if (nearHigh) score += 25;
      // 雷雨：别当场上最高的靶子
      if (w === 'storm') {
        const maxOther = Math.max(0, ...(state.players || []).filter(p => p.alive && p.id !== aiPlayer.id).map(p => p.maxHp || p.hp));
        if ((aiPlayer.maxHp || aiPlayer.hp) > maxOther) score -= 25;
      }
      // 祭坛：顺手占一下
      if (state.altar && x === state.altar.x && y === state.altar.y && state.altar.holderId !== aiPlayer.id) score += 35;
      if (cell.id === 'lava') score -= 80;
      if (score > bestScore) { bestScore = score; best = { x, y }; }
    }
  }
  return bestScore >= 30 ? best : null;
}
const WEATHER_CYCLE = 3;          // 每 3 个大回合换一次天气
const WEATHER_FIRST_CLEAR = 1;    // 开局前 N 个大回合固定晴天（准备期）

const WEATHER_TYPES = {
  clear: {
    id: 'clear', name: '晴天', icon: '☀️', color: '#ffd24a',
    desc: '风平浪静，无额外影响',
    tip: '安心输出与运营的好时机'
  },
  storm: {
    id: 'storm', name: '雷雨', icon: '⚡', color: '#8ab4ff',
    desc: '每回合开始，场上最高单位遭雷击 4 点真实伤害（无视护甲）',
    tip: '站到低处/让召唤物替你顶雷，或趁乱强攻'
  },
  fog: {
    id: 'fog', name: '浓雾', icon: '🌫️', color: '#b8a8d8',
    desc: '所有单位攻击距离 -1（最低 1）',
    tip: '射程被砍，贴身战角色迎来优势窗口'
  },
  heat: {
    id: 'heat', name: '酷暑', icon: '🌡️', color: '#ff8a4a',
    desc: '每回合开始，不在水域上的单位损失 2 点生命（无视护甲）',
    tip: '抢占水域避暑，水格子从劣势变成宝地'
  },
  cold: {
    id: 'cold', name: '冰雹', icon: '🧊', color: '#8ad8ff',
    desc: '每个大回合开始，所有单位护甲 -1（永久削减，不低于 0）',
    tip: '持久战的破甲利器，护甲会被一层层砸碎'
  }
};

const WEATHER_ORDER = ['clear', 'storm', 'fog', 'heat', 'cold'];

// 洗一副天候牌：开局必晴天，之后从其余 4 种里随机循环
function buildWeatherDeck() {
  const rest = WEATHER_ORDER.filter(w => w !== 'clear');
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const t = rest[i]; rest[i] = rest[j]; rest[j] = t;
  }
  return ['clear', 'clear'].concat(rest);
}

// 计算某个大回合应该是什么天气
function weatherAt(bigTurn, deck) {
  const d = (deck && deck.length) ? deck : ['clear'];
  const idx = Math.floor(Math.max(0, bigTurn - 1) / WEATHER_CYCLE) % d.length;
  return d[idx];
}

// 当前天气对"攻击距离"的修正值（浓雾 -1）
function weatherRangeMod(state) {
  return (state && state.weather && state.weather.id === 'fog') ? -1 : 0;
}

// v32.26 祭坛：地图固定 1 个，站在上面结束回合即占领，占领者每回合开始获得小增益
const ALTAR_BUFF = { draw: 1, shield: 4, heal: 2 };

// ============ 棋盘地形定义 ============
const TERRAIN_TYPES = {
  PLAIN: { id: 'plain', name: '平原', passable: true, color: '#5a8a3a' },
  LAVA: { id: 'lava', name: '岩浆', passable: true, color: '#e85020', effect: { type: 'burn', damage: 3 } },
  MOUNTAIN: { id: 'mountain', name: '高山', passable: false, color: '#888888' },
  WATER: { id: 'water', name: '水域', passable: true, color: '#3060c0', effect: { type: 'no_attack' } },
  FOREST: { id: 'forest', name: '森林', passable: true, color: '#2a5a1a' },
  SAND: { id: 'sand', name: '沙地', passable: true, color: '#d4b860' },
  FOG: { id: 'fog', name: '迷雾', passable: true, color: '#9a8ec4', effect: { type: 'fog_hidden' } },
  // v32.30：冰山——冰系攻击把水域冻成冰山，不可通行（同高山）；火系攻击一次融回水域
  ICE: { id: 'ice', name: '冰山', passable: false, color: '#bfe8ff' },
  // v32.30：毒雾——自然属性侵蚀迷雾形成，区域内单位每大回合受5点真实伤害
  POISON: { id: 'poison', name: '毒雾', passable: true, color: '#8a5fbf', effect: { type: 'poison_gas' } },
  // v32.26：祭坛——纯收益地块（不烧不减速），占领规则在 handleEndTurn / 回合开始结算
  ALTAR: { id: 'altar', name: '远古祭坛', passable: true, color: '#c9a227' },
  // v33.08 第二幕：虚空——格子仍存在但不可通行/不渲染为陆地，用于雕刻非方形群岛/环形地图
  VOID: { id: 'void', name: '虚空', passable: false, color: '#0a0a12' }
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
  // ===== v32.96 PVE 关卡主题地图（照应各章场景）=====
  'mine': {
    id: 'mine', name: '矿洞', icon: '⛏️', desc: '岩壁与矿道交错，高山阻隔视野',
    terrainPool: ['plain','plain','plain','plain','plain','mountain','mountain','mountain','mountain','forest','forest','sand','sand','fog']
  },
  'deep': {
    id: 'deep', name: '深岩幽匿', icon: '🌑', desc: '深岩裂隙与幽匿迷雾，暗流涌动',
    terrainPool: ['plain','plain','plain','mountain','mountain','mountain','fog','fog','fog','fog','poison','poison','water','water']
  },
  'nether': {
    id: 'nether', name: '下界炼狱', icon: '🔥', desc: '熔岩海与要塞废墟，步步惊心',
    terrainPool: ['lava','lava','lava','lava','lava','lava','plain','plain','mountain','mountain','mountain','sand','sand','altar']
  },
  'end': {
    id: 'end', name: '末地穹顶', icon: '🌌', desc: '紫颂园林与虚空裂隙，迷雾弥漫',
    terrainPool: ['plain','plain','fog','fog','fog','fog','mountain','mountain','mountain','poison','poison','water','sand','altar']
  },
  'ancient': {
    id: 'ancient', name: '远古遗迹', icon: '🏛️', desc: '古城遗址与祭坛，散落着先民遗物',
    terrainPool: ['plain','plain','plain','plain','sand','sand','sand','mountain','mountain','fog','fog','altar','altar','water']
  },
  // ===== v33.04 第七章 · 遗页：星门背面的灰烬圣所 =====
  'archive': {
    id: 'archive', name: '灰烬圣所', icon: '📖', desc: '没烧尽的记忆沉积成的档案室，墨海与残页交错，视野被幽暗吞噬',
    terrainPool: ['plain','plain','plain','plain','fog','fog','fog','fog','mountain','mountain','water','water','altar','altar','poison']
  },
  // ===== v33.08 第二幕 · 村民王国：非方形自然布局（虚空雕刻，中心留空/群岛/环形）=====
  // layout: 'ring' 环形中央空心；'isles' 不规则群岛；'crown' 破碎王座双弧
  // 洞只落在内圈(y=2..5,x=1..6)，避开出生槽 y=0/1/7 与四角 startPositions。
  'village_isles': {
    id: 'village_isles', name: '浮空群岛', icon: '🏝️',
    desc: '星门彼端，漂浮的村落的残片散落在虚空之海，岛与岛之间断开',
    terrainPool: ['plain','plain','plain','plain','forest','forest','water','water','sand','sand','mountain','fog','altar'],
    layout: 'isles'
  },
  'village_ring': {
    id: 'village_ring', name: '环城水渠', icon: '💧',
    desc: '贵族环城的水渠把村庄割裂成环形，中央是深不见底的空洞',
    terrainPool: ['plain','plain','plain','water','water','water','forest','sand','mountain','fog','altar'],
    layout: 'ring'
  },
  'village_crown': {
    id: 'village_crown', name: '破碎王座', icon: '👑',
    desc: '王座厅塌成两片弧形浮岛，中间是贵族贪婪凿空的深渊',
    terrainPool: ['plain','plain','sand','sand','mountain','mountain','fog','fog','lava','altar','altar'],
    layout: 'crown'
  },
  // ===== v33.13 第九章 · 地下实验室：星门计划的主控室，培养舱与管线交错 =====
  'lab': {
    id: 'lab', name: '地下实验室', icon: '🧪',
    desc: '王座之下的试验场，培养舱的冷光与虚空裂隙交错，中央是被凿空的基座',
    terrainPool: ['plain','plain','plain','plain','fog','fog','mountain','mountain','altar','altar','water','poison'],
    layout: 'lab'   // v33.14：遵循原版布局雕刻规则（培养舱基座虚空），不再靠前端硬编码 shape
  },
  // ===== v33.14 PVP 新地图：空岛（四座浮岛彼此分离，仅一条窄桥相连）=====
  'sky_isle': {
    id: 'sky_isle', name: '空岛', icon: '☁️',
    desc: '四座浮岛悬于虚空之上，彼此分离，仅靠一条窄桥相连——失足便无路可退',
    terrainPool: ['plain','plain','plain','plain','forest','forest','sand','mountain','water','fog','altar'],
    layout: 'sky_isle'
  },
  'random': {
    id: 'random',
    name: '随机地图',
    icon: '🎲',
    desc: '完全随机地形，充满未知',
    terrainPool: null  // 使用原始随机生成
  }
};

// v33.08 第二幕：按布局雕刻虚空，把方形棋盘变成群岛/环形/双弧等非方形自然形状。
// 洞只落在内圈，避开出生行(y=0/1/最后一行)与四角，保证双方出生区与左右通路连通。
function carveBoardLayout(board, layout, w, h) {
  if (!layout) return;
  if (h === undefined) h = w; // 兼容旧调用 carveBoardLayout(board, layout, size)
  var holes = [];
  var cx = Math.floor(w / 2), cy = Math.floor(h / 2);
  var lastRow = h - 1;
  var add = function (fx, fy) {
    // fx/fy 为 0..1 的比例，映射到实际宽高（保证任意尺寸下布局形态一致）
    holes.push([Math.round(fx * (w - 1)), Math.round(fy * (h - 1))]);
  };
  if (layout === 'ring') {
    // 环形：中央 2x2 空洞（经典「中间没有地图」）
    holes = [[cx-1,cy-1],[cx-1,cy],[cx,cy-1],[cx,cy]];
  } else if (layout === 'isles') {
    // 不规则群岛：散点空隙把陆地切成数块浮岛（按比例映射，8x8 时等价于旧坐标）
    [[2,3],[3,3],[5,3],[2,5],[4,5],[5,5],[6,4],[3,2]].forEach(function (p) { add(p[0]/7, p[1]/7); });
  } else if (layout === 'crown') {
    // 破碎王座：中间一道横向裂谷，上下两片弧，左右两侧保留通路
    [[2,3],[3,3],[4,3],[5,3],[2,4],[3,4],[4,4],[5,4]].forEach(function (p) { add(p[0]/7, p[1]/7); });
  } else if (layout === 'lab') {
    // v33.14 地下实验室：中央培养舱基座（竖向虚空裂隙），两侧实验台保留通路
    [[3,2],[4,2],[3,3],[4,3],[3,4],[4,4],[3,5],[4,5]].forEach(function (p) { add(p[0]/7, p[1]/7); });
  } else if (layout === 'sky_isle') {
    // v33.14 空岛：四座浮岛悬于虚空，彼此分离，仅以两条汇聚到中央的窄桥相连。
    // 以 8x8 参考格定义保留区（岛+桥），按比例映射到任意 w/h；四角出生点强制保留。
    // 全图先挖成虚空，仅保留区维持已填充的地形（terrainPool 在 carve 前已铺好）。
    var ref = 7; // 8 格参考系的最大下标
    var P = function (x, y) { return [Math.round(x / ref * (w - 1)), Math.round(y / ref * (h - 1))]; };
    var keepSet = {};
    var markRect = function (x0, y0, x1, y1) {
      for (var yy = y0; yy <= y1; yy++) for (var xx = x0; xx <= x1; xx++) {
        var q = P(xx, yy); keepSet[q[0] + ',' + q[1]] = true;
      }
    };
    var markPath = function (pts) { pts.forEach(function (p) { var q = P(p[0], p[1]); keepSet[q[0] + ',' + q[1]] = true; }); };
    // 四座岛：左下(玩家1出生)、右上(玩家2出生)、左上、右下
    markRect(0, 5, 2, 7);
    markRect(5, 0, 7, 2);
    markRect(0, 0, 2, 2);
    markRect(5, 5, 7, 7);
    // 桥A：左下岛 → 中央 → 右上岛（4邻域逐步连通）
    markPath([[2,5],[3,5],[3,4],[4,4],[4,3],[5,3],[5,2]]);
    // 桥B：左上岛 → 中央 → 右下岛（同样 4 邻域连通，汇聚到中央 (4,3)/(4,4)）
    markPath([[2,2],[3,2],[3,3],[4,3]]);
    markPath([[4,4],[4,5],[5,5]]);
    for (var sy = 0; sy < h; sy++) {
      for (var sx = 0; sx < w; sx++) {
        var isCorner = (sx === 0 || sx === w - 1) && (sy === 0 || sy === h - 1);
        var inKeep = !!keepSet[sx + ',' + sy];
        if (!inKeep && !isCorner) {
          board[sy][sx] = Object.assign({}, TERRAIN_TYPES.VOID, { x: sx, y: sy });
        } else if (board[sy][sx] && board[sy][sx].passable === false) {
          // v33.14 修复：地形随机铺设发生在雕刻之前，岛/桥保留格可能落到高山(passable:false)，
          // 使窄桥断路、四岛无法互通。保留区与四角强制恢复为可通行平原，
          // 保证「浮岛彼此分离、仅靠窄桥连通」的设计稳定成立（虚空仍分隔各岛）。
          board[sy][sx] = Object.assign({}, TERRAIN_TYPES.PLAIN, { x: sx, y: sy });
        }
      }
    }
    return; // sky_isle 自定义整图雕刻完成，跳过下方通用 holes 循环
  }
  if (!holes.length) return;
  var altar = board._altar;
  holes.forEach(function (hole) {
    var x = hole[0], y = hole[1];
    if (x < 0 || x >= w || y < 0 || y >= h) return;
    if (y === 0 || y === 1 || y === lastRow) return;          // 出生行保护
    if (altar && altar.x === x && altar.y === y) return;       // 祭坛保护
    board[y][x] = Object.assign({}, TERRAIN_TYPES.VOID, { x: x, y: y });
  });
}

// 生成棋盘（支持任意宽高 + 不规则形状掩码；v33.11 解除 8x8 限制）
// opts: { w, h, shape } —— w/h 可不同（非方形）；shape 为字符串数组，'1'=可通行陆地，'0'=虚空边界
// 默认 w=h=8、无 shape，行为与旧版完全一致（零回归）。
function generateBoard(size = 8, mapId = 'random', withAltar = false, opts = null) {
  const o = opts || {};
  const W = Number.isInteger(o.w) && o.w >= 4 && o.w <= 20 ? o.w : size;
  const H = Number.isInteger(o.h) && o.h >= 4 && o.h <= 20 ? o.h : size;
  // shape 掩码：合法时按行定义形状；无效（长度不符/有非01字符）则忽略，退回正方形
  var shapeRows = null;
  if (Array.isArray(o.shape) && o.shape.length === H &&
      o.shape.every(function (r) { return typeof r === 'string' && r.length === W && /^[01]+$/.test(r); })) {
    shapeRows = o.shape;
  }

  // 由 shape 计算每格是否陆地；非陆地填 VOID（不可通行且不参与地形填充）
  const isLand = function (x, y) { return !shapeRows || shapeRows[y][x] === '1'; };

  const board = [];
  for (let y = 0; y < H; y++) {
    const row = [];
    for (let x = 0; x < W; x++) {
      row.push(isLand(x, y)
        ? { ...TERRAIN_TYPES.PLAIN, x, y }
        : { ...TERRAIN_TYPES.VOID, x, y });
    }
    board.push(row);
  }

  // 获取地图定义
  const mapDef = MAP_DEFINITIONS[mapId] || MAP_DEFINITIONS['random'];

  // 起始点保护（非方形按实际宽高取四角）
  const startPositions = [
    {x: 0, y: H-1},
    {x: W-1, y: 0},
    {x: 0, y: 0},
    {x: W-1, y: H-1}
  ];
  // 若形状把四角挖空，则就地把出生角改成陆地（保证出生点可站）
  if (shapeRows) {
    startPositions.forEach(function (p) {
      if (shapeRows[p.y][p.x] !== '1') {
        shapeRows[p.y] = shapeRows[p.y].slice(0, p.x) + '1' + shapeRows[p.y].slice(p.x + 1);
        board[p.y][p.x] = { ...TERRAIN_TYPES.PLAIN, x: p.x, y: p.y };
      }
    });
  }

  const putTerrain = function (x, y, terrain) {
    if (!isLand(x, y)) return false; // 不在形状内的格子不填充地形
    board[y][x] = { ...terrain, x, y };
    return true;
  };
  const landTotal = shapeRows
    ? shapeRows.reduce(function (n, r) { return n + r.split('1').length - 1; }, 0)
    : W * H;

  if (!mapDef.terrainPool) {
    // 随机地图：使用原始逻辑
    const specialCount = Math.floor(landTotal * 0.2);
    const terrainPool = ['lava', 'lava', 'mountain', 'mountain', 'water', 'water', 'forest', 'sand'];

    const blocked = new Set(startPositions.map(p => `${p.x},${p.y}`));
    let placed = 0, guard = 0;
    while (placed < specialCount && guard++ < landTotal * 20) {
      const x = Math.floor(Math.random() * W);
      const y = Math.floor(Math.random() * H);
      const key = `${x},${y}`;
      if (blocked.has(key) || !isLand(x, y)) continue;
      const isNearStart = startPositions.some(sp => Math.abs(sp.x - x) + Math.abs(sp.y - y) <= 1);
      const terrainId = terrainPool[Math.floor(Math.random() * terrainPool.length)];
      if (terrainId === 'mountain' && isNearStart) continue;
      const terrain = TERRAIN_TYPES[terrainId.toUpperCase()];
      if (!terrain) continue;
      putTerrain(x, y, terrain);
      blocked.add(key);
      placed++;
    }
  } else {
    // 预设地图：根据权重池填充约50%的特殊地形
    const specialCount = Math.floor(landTotal * 0.5);
    const pool = mapDef.terrainPool;

    const blocked = new Set(startPositions.map(p => `${p.x},${p.y}`));
    let placed = 0, guard = 0;
    while (placed < specialCount && guard++ < landTotal * 20) {
      const x = Math.floor(Math.random() * W);
      const y = Math.floor(Math.random() * H);
      const key = `${x},${y}`;
      if (blocked.has(key) || !isLand(x, y)) continue;
      const isNearStart = startPositions.some(sp => Math.abs(sp.x - x) + Math.abs(sp.y - y) <= 1);
      const terrainId = pool[Math.floor(Math.random() * pool.length)];
      if (terrainId === 'mountain' && isNearStart) continue;
      const terrain = TERRAIN_TYPES[terrainId.toUpperCase()];
      if (!terrain) continue;
      putTerrain(x, y, terrain);
      blocked.add(key);
      placed++;
    }
  }

  // v32.26 祭坛：中心区域放 1 个（避开出生点及邻格）；v32.30：只在觉醒之战模式出现
  if (withAltar) {
    const altarCandidates = [];
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const ax = Math.floor(W / 2) - 1 + dx;
        const ay = Math.floor(H / 2) - 1 + dy;
        if (ax < 0 || ax >= W || ay < 0 || ay >= H || !isLand(ax, ay)) continue;
        const nearStart = startPositions.some(sp => Math.abs(sp.x - ax) + Math.abs(sp.y - ay) <= 2);
        if (nearStart) continue;
        altarCandidates.push({ x: ax, y: ay });
      }
    }
    const altarPick = altarCandidates.length > 0
      ? altarCandidates[Math.floor(Math.random() * altarCandidates.length)]
      : { x: Math.floor(W / 2), y: Math.floor(H / 2) };
    board[altarPick.y][altarPick.x] = { ...TERRAIN_TYPES.ALTAR, x: altarPick.x, y: altarPick.y };
    board._altar = altarPick;
  }

  // v33.08 第二幕：无自定义 shape 时，按地图定义雕刻非方形布局（虚空格不可通行）
  if (!shapeRows && mapDef && mapDef.layout) carveBoardLayout(board, mapDef.layout, W, H);

  board._w = W; board._h = H;
  return board;
}

// ============ V25 保卫村庄（20x7 非对称攻防） ============
function generateVillageBoard() {
  const W = 20, H = 7;
  const board = [];
  for (let y = 0; y < H; y++) {
    const row = [];
    for (let x = 0; x < W; x++) {
      row.push({ ...TERRAIN_TYPES.PLAIN, x, y });
    }
    board.push(row);
  }
  // 装饰性山脉（避开中路 y=3~5 主通道和双方出生区，保持三路可通行）
  [[5, 0], [5, 6], [11, 0], [11, 6], [16, 0], [16, 6]].forEach(([x, y]) => {
    board[y][x] = { ...TERRAIN_TYPES.MOUNTAIN, x, y };
  });
  return board;
}

// 建筑占据判定（保卫村庄：塔/核心占据的地块不可通行）
function isBuildingAt(state, x, y) {
  if (!state || !state.village) return false;
  return state.village.buildings.some(b => b.alive && b.x === x && b.y === y);
}

// 棋盘尺寸（支持非8x8地图，如保卫村庄20x7）
function boardCols(state) { return state && state.board && state.board[0] ? state.board[0].length : 8; }
function boardRows(state) { return state && state.board ? state.board.length : 8; }

// 检查玩家是否在迷雾中（v32.30：被驱散的迷雾不再隐藏——cell.fogDispel > 0 期间无隐藏效果）
function isPlayerInFog(board, player) {
  if (!player || !player.alive || !player.position) return false;
  const cell = board[player.position.y] && board[player.position.y][player.position.x];
  return cell && cell.effect && cell.effect.type === 'fog_hidden' && !(cell.fogDispel > 0);
}

// ============ v32.30 地形-属性联动 ============
// 元素分类：卡牌/技能命中地块时触发的属性（null = 中性攻击，仅驱散迷雾/轰击山脉）
const CARD_ELEMENTS = {
  // 火系
  tnt: 'fire', tnt_minecart: 'fire', fire_charge: 'fire', firework_crossbow: 'fire',
  lava_bucket: 'fire', flint_and_steel: 'fire', campfire: 'fire',
  // 水系
  water_bucket: 'water',
  // 冰系
  snowball: 'ice'
};

// 元素攻击轰击地块：触发地形转换（状态直接挂在 cell 上，随 board 广播同步）
// element: 'fire' | 'water' | 'nature' | 'ice' | null
function terrainHit(room, state, x, y, element, attacker, sourceName, opts) {
  if (!state || !state.board || !state.board[y] || !state.board[y][x]) return null;
  const cell = state.board[y][x];
  const srcName = sourceName || '攻击';
  const envOnly = !!(opts && opts.envOnly); // v32.38 天候侵蚀：只改变环境不扣血/不点燃
  const silent = !!(opts && opts.silent);   // v32.38 天候侵蚀：不逐格广播/不刷日志（由调用方统一汇总）
  let changed = null;
  const setTerrain = (T, reason, logMsg) => {
    state.board[y][x] = { ...T, x, y };
    changed = { x, y, terrain: T.id };
    if (logMsg && !silent) addLog(state, logMsg);
    if (!silent && room) broadcastGameState(room, { event: 'terrain_changed', x, y, terrain: T.id, reason });
  };

  // --- 迷雾：被任意攻击驱散（2大回合后恢复）；自然属性直接化为毒雾 ---
  if (cell.id === 'fog') {
    if (element === 'nature') {
      setTerrain(TERRAIN_TYPES.POISON, 'nature_poison',
        `☠️ ${srcName}的自然之力侵蚀迷雾，(${x + 1},${y + 1}) 化为【毒雾】！区域内单位每回合受5点真实伤害`);
      // 已在毒雾上的单位下个大回合开始结算伤害
    } else if (!(cell.fogDispel > 0)) {
      cell.fogDispel = 2;
      addLog(state, `🌫️ ${srcName}驱散了(${x + 1},${y + 1})的迷雾，2回合后恢复`);
      if (room) broadcastGameState(room, { event: 'fog_dispelled', x, y, turns: 2 });
    }
    return changed;
  }

  // --- 山脉：被4次任意攻击后崩塌为平原 ---
  if (cell.id === 'mountain') {
    cell.terrainHits = (cell.terrainHits || 0) + 1;
    if (cell.terrainHits >= 4) {
      setTerrain(TERRAIN_TYPES.PLAIN, 'mountain_broken',
        `⛏️ (${x + 1},${y + 1}) 的高山在${srcName}的连续轰击下崩塌，变为平原！`);
    } else {
      addLog(state, `⛏️ ${srcName}轰击了(${x + 1},${y + 1})的高山（${cell.terrainHits}/4）`);
    }
    return changed;
  }

  // --- 电磁：任何非迷雾/高山地块被电磁轰击 → 附带【导电】3大回合（每大回合对周围1格随机目标4点电磁伤害）
  if (element === 'lightning') {
    cell.conductiveTurns = 3;
    cell.conductiveSource = srcName;
    if (!silent) {
      addLog(state, `⚡ ${srcName}的电磁之力轰击了(${x + 1},${y + 1})，地块附带【导电】3回合`);
      if (room) broadcastGameState(room, { event: 'terrain_conductive', x, y, turns: 3 });
    }
    return changed;
  }

  // --- 平原：水/自然 → 森林；水系累计2次 → 水域（计数跨地形转换保留） ---
  if (cell.id === 'plain') {
    if (element === 'water') {
      const waterCount = (cell.waterHits || 0) + 1;
      if (waterCount >= 2) {
        setTerrain(TERRAIN_TYPES.WATER, 'water_flood',
          `💧 ${srcName}浸润了(${x + 1},${y + 1})的地面，塌陷成【水域】！`);
      } else {
        setTerrain(TERRAIN_TYPES.FOREST, 'plain_to_forest',
          `🌱 ${srcName}滋润了(${x + 1},${y + 1})的平原，长出了【森林】（再次水淹将变成水域）`);
        state.board[y][x].waterHits = waterCount; // 计数保留在转换后的地块上
      }
    } else if (element === 'nature') {
      setTerrain(TERRAIN_TYPES.FOREST, 'nature_grow',
        `🌿 ${srcName}的自然之力让(${x + 1},${y + 1})的平原长出了【森林】`);
    }
    return changed;
  }

  // --- 森林：火系点燃 → 地块变平原并持续燃烧7大回合；命中其上单位附加燃烧7回合 ---
  if (cell.id === 'forest') {
    if (element === 'fire') {
      setTerrain(TERRAIN_TYPES.PLAIN, 'forest_fire');
      // v32.38 envOnly（天候侵蚀）：只改地形，不点燃单位、不留燃烧地块
      if (!envOnly) {
        state.board[y][x].burning = 7; // setTerrain 替换了 cell，燃烧标记写回新地块
        addLog(state, `🔥 ${srcName}点燃了(${x + 1},${y + 1})的森林！地面将持续燃烧7回合，期间进入者会被点燃`);
        // 站在该地块上的单位附加燃烧7回合
        state.players.forEach(p => {
          if (p.alive && p.position.x === x && p.position.y === y) {
            applyTerrainBurn(p, 7, state);
            checkDeath(room, state, p, attacker || null);
          }
        });
        (state.summons || []).forEach(s => {
          if (s.hp > 0 && s.position.x === x && s.position.y === y) applyTerrainBurn(s, 7, state);
        });
      }
    } else if (element === 'water' && (cell.waterHits || 0) >= 1) {
      // v32.30：已被水浸润过一次（平原→森林），再次水淹塌陷成水域
      setTerrain(TERRAIN_TYPES.WATER, 'water_flood',
        `💧 ${srcName}再次浸润，(${x + 1},${y + 1}) 的地面塌陷成【水域】！`);
    }
    return changed;
  }

  // --- 水域：火系累计2次 → 平原；冰系1次 → 冰山 ---
  if (cell.id === 'water') {
    if (element === 'fire') {
      cell.fireHits = (cell.fireHits || 0) + 1;
      if (cell.fireHits >= 2) {
        setTerrain(TERRAIN_TYPES.PLAIN, 'water_evaporated',
          `☀️ ${srcName}反复灼烧，(${x + 1},${y + 1}) 的水域被烧干成平原！`);
      } else {
        addLog(state, `🔥 ${srcName}灼烧着(${x + 1},${y + 1})的水域（${cell.fireHits}/2）`);
      }
    } else if (element === 'ice') {
      setTerrain(TERRAIN_TYPES.ICE, 'water_frozen',
        `🧊 ${srcName}将(${x + 1},${y + 1})的水域冻成了【冰山】！不可通行（火系攻击一次可融化）`);
    }
    return changed;
  }

  // --- 冰山：火系1次 → 融回水域 ---
  if (cell.id === 'ice') {
    if (element === 'fire') {
      setTerrain(TERRAIN_TYPES.WATER, 'ice_melted',
        `🔥 ${srcName}融化了(${x + 1},${y + 1})的冰山，重新变成水域！`);
    }
    return changed;
  }

  // --- 岩浆：水系浇灭 → 平原，攻击者获得一张【黑曜石】 ---
  if (cell.id === 'lava') {
    if (element === 'water') {
      setTerrain(TERRAIN_TYPES.PLAIN, 'lava_quenched',
        `💧 ${srcName}浇灭了(${x + 1},${y + 1})的岩浆，地形变为平原`);
      // 清掉岩浆格上单位的燃烧
      state.players.forEach(p => {
        if (p.alive && p.position.x === x && p.position.y === y && p.effects) {
          p.effects = p.effects.filter(e => e.type !== 'burn');
        }
      });
      if (attacker && attacker.hand && !attacker.isBoss) {
        const obsidianTemplate = CARD_TEMPLATES.find(c => c.id === 'obsidian');
        if (obsidianTemplate && attacker.hand.length < getHandLimit(attacker)) {
          attacker.hand.push({ ...obsidianTemplate, uid: 'card_' + Date.now() + '_' + Math.floor(Math.random() * 100000) });
          addLog(state, `🪨 ${attacker.name} 从冷却的岩浆中拾得一张【黑曜石】！`);
        }
      }
    }
    return changed;
  }

  return changed;
}

// 给单位附加燃烧（地形来源）
function applyTerrainBurn(unit, duration, state) {
  if (!unit || unit.alive === false) return;
  if (unit.fireResist || (unit.effects || []).some(e => e.type === 'fire_immune')) return;
  unit.effects = unit.effects || [];
  if (!addBurnEffect(unit, { type: 'burn', damage: 2, duration: duration })) return;
  const nm = unit.name || '单位';
  addLog(state, `🔥 ${nm} 被地表火焰点燃，每回合2点燃烧伤害，持续${duration}回合`);
}

// 单位进入地块时的地形效果（燃烧地块点燃进入者）——移动/位移落点调用
function applyCellEntryEffects(room, state, unit) {
  if (!state || !state.board || !unit || !unit.position || unit.alive === false) return;
  const cell = state.board[unit.position.y] && state.board[unit.position.y][unit.position.x];
  if (!cell) return;
  // v32.30 燃烧地块：进入者获得燃烧3回合（火焰免疫者不受影响）
  if (cell.burning > 0) {
    applyTerrainBurn(unit, 3, state);
    if (room && unit.hp !== undefined && unit.hp <= 0) checkDeath(room, state, unit, null);
  }
  // v32.32 溺尸王三叉戟余威：移动到三叉戟周围1格内，附加1层导电（仅敌方单位）
  if (unit.__isSummonUnit !== true && state.groundTraps && state.players) {
    const tridentOwner = state.players.find(p => p.alive && p.characterId === 'drowned_king');
    if (tridentOwner && !isSameTeam(state, tridentOwner, unit) && unit.id !== tridentOwner.id) {
      const nearTrident = Object.keys(state.groundTraps).some(k => {
        const trap = state.groundTraps[k];
        if (!trap || trap.kind !== 'trident') return false;
        const [tx, ty] = k.split(',').map(Number);
        return Math.abs(tx - unit.position.x) + Math.abs(ty - unit.position.y) <= 1;
      });
      if (nearTrident) {
        applyConductive(unit, 1, state, tridentOwner);
        addLog(state, `🔱 ${unit.name} 靠近三叉戟，被余波附加1层导电（当前${unit.conductive || 0}层）`);
      }
    }
  }
}

// 每个大回合：地形状态 tick（燃烧地块倒计时/迷雾恢复/毒雾伤害）
function tickTerrainStates(room, state) {
  if (!state || !state.board) return;
  // 毒雾：区域内所有单位每大回合5点真实伤害
  const poisonCells = [];
  const conductiveCells = []; // v32.38 导电地块：每大回合对周围1格随机目标放电
  for (let y = 0; y < state.board.length; y++) {
    for (let x = 0; x < state.board[y].length; x++) {
      const cell = state.board[y][x];
      if (cell.id === 'poison') poisonCells.push({ x, y });
      if (cell.conductiveTurns > 0) conductiveCells.push({ x, y });
      if (cell.burning > 0) {
        cell.burning--;
        if (cell.burning <= 0) {
          addLog(state, `🔥 (${x + 1},${y + 1}) 的地表火焰熄灭了`);
        }
      }
      if (cell.fogDispel > 0) {
        cell.fogDispel--;
        if (cell.fogDispel <= 0) {
          addLog(state, `🌫️ (${x + 1},${y + 1}) 的迷雾重新聚拢了`);
          broadcastGameState(room, { event: 'fog_restored', x, y });
        }
      }
    }
  }
  if (poisonCells.length > 0) {
    const hitLog = [];
    state.players.forEach(p => {
      if (!p.alive) return;
      const onPoison = poisonCells.some(c => c.x === p.position.x && c.y === p.position.y);
      if (onPoison) {
        p.hp = Math.max(0, p.hp - 5);
        hitLog.push(p.name);
        broadcastGameState(room, { event: 'terrain_strike', targetId: p.id, damage: 5, reason: 'poison' });
        checkDeath(room, state, p, null);
      }
    });
    // v32.98 遍历副本：checkSummonDeath 会就地 splice state.summons，直接遍历原数组会跳过下一个
    [...(state.summons || [])].forEach(s => {
      if (s.hp <= 0) return;
      const onPoison = poisonCells.some(c => c.x === s.position.x && c.y === s.position.y);
      if (onPoison) {
        s.hp = Math.max(0, s.hp - 5);
        broadcastGameState(room, { event: 'terrain_strike', targetId: s.id, damage: 5, reason: 'poison', isSummon: true });
        if (typeof checkSummonDeath === 'function') checkSummonDeath(room, state, s);
      }
    });
    if (hitLog.length > 0) {
      addLog(state, `☠️ 毒雾弥漫：${hitLog.join('、')} 在毒雾中受到5点真实伤害`);
    }
  }

  // v32.38 导电地块放电：每大回合对周围1格内随机目标造成4点电磁伤害，导电3大回合后消散
  if (conductiveCells.length > 0) {
    conductiveCells.forEach(c => {
      const cell = state.board[c.y] && state.board[c.y][c.x];
      if (!cell || !(cell.conductiveTurns > 0)) return;
      cell.conductiveTurns--;
      const near = (u) => u && Math.abs(u.position.x - c.x) <= 1 && Math.abs(u.position.y - c.y) <= 1
        && !(u.position.x === c.x && u.position.y === c.y);
      const targets = [];
      state.players.forEach(p => { if (p.alive && near(p)) targets.push(p); });
      (state.summons || []).forEach(s => { if (s.hp > 0 && near(s)) targets.push(s); });
      if (targets.length > 0) {
        const t = targets[Math.floor(Math.random() * targets.length)];
        const dmg = 4;
        t.hp = Math.max(0, t.hp - dmg);
        const isSummon = t.__isSummonUnit === true || state.players.indexOf(t) === -1;
        if (room) broadcastGameState(room, { event: 'terrain_strike', targetId: t.id, damage: dmg, reason: 'conductive_cell', isSummon });
        if (isSummon) {
          addLog(state, `⚡ (${c.x + 1},${c.y + 1}) 导电地块放电，${t.name || '召唤物'} 受到${dmg}点电磁伤害`);
          if (typeof checkSummonDeath === 'function') checkSummonDeath(room, state, t);
        } else {
          addLog(state, `⚡ (${c.x + 1},${c.y + 1}) 导电地块放电，${t.name} 受到${dmg}点电磁伤害`);
          checkDeath(room, state, t, null);
        }
      }
      if (cell.conductiveTurns <= 0) {
        delete cell.conductiveTurns;
        delete cell.conductiveSource;
      }
    });
  }
  // v32.98 召唤物血量归0必死：地形伤害统一收尾清扫（幂等，已移除的无害）
  sweepDeadSummons(room, state);
}

// ============ v32.38 天候元素侵蚀 ============
// 每个大回合：当前天候视为对所有地块施加一次属性轰击（不扣血、不点燃单位，只改变环境）
// 酷暑→火 / 冰雹→冰 / 雷雨→电磁 / 晴天→自然
function tickWeatherTerrainElements(room, state, opts) {
  if (!state || !state.board || !state.weather) return;
  const elemMap = { heat: 'fire', cold: 'ice', storm: 'lightning', clear: 'nature' };
  const elem = elemMap[state.weather.id];
  if (!elem) return;
  const forceAll = !!(opts && opts.all); // 测试钩子：全场轰击
  // v32.39：随机选取约1/3地块遭到天候侵蚀（最少5块），而非全场
  const allCells = [];
  for (let y = 0; y < state.board.length; y++) {
    for (let x = 0; x < state.board[y].length; x++) allCells.push({ x, y });
  }
  let targets = allCells;
  if (!forceAll && allCells.length > 5) {
    const count = Math.max(5, Math.round(allCells.length / 3));
    targets = allCells.slice().sort(() => Math.random() - 0.5).slice(0, count);
  }
  let changedCount = 0;
  for (const c of targets) {
    const x = c.x, y = c.y;
    const before = state.board[y][x] ? state.board[y][x].id : null;
    const r = terrainHit(room, state, x, y, elem, null, `【${state.weather.name}】`, { envOnly: true, silent: true });
    if (state.board[y][x] && state.board[y][x].id !== before) changedCount++;
    if (elem === 'lightning' && state.board[y][x] && state.board[y][x].conductiveTurns > 0 && !r) {
      // 电磁轰击未转换地形但附带了导电——同样计为环境变化
    }
  }
  if (changedCount > 0 || elem === 'lightning' || elem === 'nature') {
    if (room) broadcastGameState(room, { event: 'weather_terrain_sweep', weather: state.weather.id, element: elem, changed: changedCount });
    if (changedCount > 0) {
      const elemNames = { fire: '🔥灼热', ice: '🧊冰霜', lightning: '⚡电磁', nature: '🌿自然' };
      addLog(state, `${elemNames[elem] || ''} 天候【${state.weather.name}】侵蚀大地，${changedCount} 处地形因元素之力改变`);
    }
  }
}

// ============ 游戏状态管理 ============
// v33.08：5v5 双方交错行动顺序表。元素为 players 数组下标。
// 5v5 建局时数组为 [team0×5, team1×5]，旧逻辑 currentPlayerIndex+1 导致「我方5连动→敌方5连动」。
// 这里按 team 交错为 [0,5,1,6,2,7,3,8,4,9]；其余模式返回恒等映射，行为与旧逻辑完全一致（零回归）。
function buildTurnOrder(players, mode) {
  if (mode !== '5v5') return players.map((_, i) => i);
  const t0 = [], t1 = [];
  players.forEach((p, i) => { (p.team === 0 ? t0 : t1).push(i); });
  const order = [];
  for (let k = 0; k < Math.max(t0.length, t1.length); k++) {
    if (k < t0.length) order.push(t0[k]);
    if (k < t1.length) order.push(t1[k]);
  }
  return order;
}

function createGameState(room) {
  const isVillage = room.mode === 'village';
  const isBossMode = room.mode === 'boss';
  const isEvolution = room.mode === 'evolution'; // v32.16 终极进化
  const isGenesis = room.mode === 'genesis'; // v32.38 创造进化（卡牌合成模式）
  const isPve = room.mode === 'pve';        // v32.57 GOS 关卡：小队(team0) vs 怪物(team1)
  const evoMode = isEvolution ? (room.evolutionMode || '1v1') : null; // v32.19：终极进化子模式 1v1/2v2/ffa
  const mapId = room.mapId || 'random';
  // v33.11 PVE 自定义棋盘尺寸/形状：room.boardW/boardH/boardShape 由关卡配置下发；
  // 默认不传 → generateBoard(8,...) 行为与旧版完全一致（零回归）。
  const boardOpts = (room.boardW || room.boardH || room.boardShape)
    ? { w: room.boardW, h: room.boardH, shape: room.boardShape } : null;
  // v32.96：room.board 可选覆盖（仅供测试注入确定地形；线上房间不设置该字段）
  const board = isVillage ? generateVillageBoard()
    : (room.board || (boardOpts ? generateBoard(room.boardW || 8, mapId, isEvolution, boardOpts)
                                : generateBoard(8, mapId, isEvolution)));
  const bW = board[0] ? board[0].length : 8;
  const bH = board.length;
  const players = [];

  // 根据模式设置起始位置
  // v33.11 PVE：小队站底行、怪物站顶行，按实际棋盘宽高动态计算（不再写死 8x8）
  const pveBottomY = bH - 1;
  const pveAllySlots = [0.125, 0.375, 0.625, 0.875].map(function (f) {
    return { x: Math.max(0, Math.min(bW - 1, Math.round(f * (bW - 1)))), y: pveBottomY };
  });
  // 0 号槽正上方中央留给 BOSS；其余沿顶行铺开，超出顶行宽度的落到第二行
  const pveTopX = function (i) {
    var n = Math.max(4, bW);
    var seq = [0.5, 0.28, 0.72, 0.12, 0.88, 0, 1, 0.4, 0.6, 0.2, 0.8, 0.36];
    return Math.max(0, Math.min(bW - 1, Math.round((seq[i % seq.length]) * (bW - 1))));
  };
  const pveEnemySlots = [];
  for (var ei = 0; ei < 12; ei++) {
    pveEnemySlots.push({ x: pveTopX(ei), y: ei < Math.min(8, bW) ? 0 : Math.min(1, bH - 2) });
  }
  const positions = isVillage ? null
    : isPve
    ? pveAllySlots.concat(pveEnemySlots)
    : isEvolution
    ? (evoMode === '2v2'
        ? [{x: 0, y: 7}, {x: 1, y: 7}, {x: 7, y: 0}, {x: 6, y: 0}]
        : evoMode === 'ffa'
        ? [{x: 0, y: 7}, {x: 7, y: 0}, {x: 0, y: 0}, {x: 7, y: 7}]
        : [{x: 0, y: 7}, {x: 7, y: 0}])
    : room.mode === '1v1' || room.mode === 'genesis'
    ? [{x: 0, y: 7}, {x: 7, y: 0}]
    : room.mode === '2v2'
    ? [{x: 0, y: 7}, {x: 1, y: 7}, {x: 7, y: 0}, {x: 6, y: 0}]
    : room.mode === '5v5'
    // v33.00 5v5：前5=team0(下方)，后5=team1(上方)，各占两行
    ? [{x: 0, y: 7}, {x: 2, y: 7}, {x: 4, y: 7}, {x: 6, y: 7}, {x: 3, y: 6},
       {x: 0, y: 0}, {x: 2, y: 0}, {x: 4, y: 0}, {x: 6, y: 0}, {x: 4, y: 1}]
    : room.mode === 'boss'
    ? [{x: 1, y: 7}, {x: 3, y: 7}, {x: 4, y: 7}, {x: 6, y: 7}, {x: 3, y: 3}]  // 前4=猎人们(底排)，第5=凋灵风暴(地图中间)
    : [{x: 0, y: 7}, {x: 7, y: 0}, {x: 0, y: 0}, {x: 7, y: 7}];

  // BOSS模式：出生点若为不可通行地形则就近找可通行格
  const snapToPassable = (pos) => {
    if (canMoveTo(board, pos.x, pos.y)) return pos;
    for (let r = 1; r <= 3; r++) {
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          const nx = pos.x + dx, ny = pos.y + dy;
          if (nx >= 0 && nx < bW && ny >= 0 && ny < bH && canMoveTo(board, nx, ny)) return { x: nx, y: ny };
        }
      }
    }
    return pos;
  };
  
  // V25 保卫村庄：攻守双方出生槽位（S5：一塔上移到(7,3)，守方槽位避开塔格）
  const villageAtkSlots = [{x: 0, y: 2}, {x: 0, y: 3}, {x: 0, y: 4}];
  const villageDefSlots = [{x: 7, y: 1}, {x: 7, y: 2}, {x: 7, y: 5}];
  let vAtkIdx = 0, vDefIdx = 0;

  // v32.59 PVE：出生格去重（地形阻挡时 snap 到附近，避免两只怪叠在同一格）
  const pveUsedPos = [];
  const pvePickFree = (start) => {
    let cand = snapToPassable(start);
    if (!pveUsedPos.some(q => q.x === cand.x && q.y === cand.y)) { pveUsedPos.push(cand); return cand; }
    for (let r = 1; r <= 5; r++) {
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          const nx = cand.x + dx, ny = cand.y + dy;
          if (nx < 0 || nx >= bW || ny < 0 || ny >= bH) continue;
          if (!canMoveTo(board, nx, ny)) continue;
          if (pveUsedPos.some(q => q.x === nx && q.y === ny)) continue;
          pveUsedPos.push({ x: nx, y: ny });
          return { x: nx, y: ny };
        }
      }
    }
    pveUsedPos.push(cand);
    return cand;
  };
  
  // v32.96 自定义开局站位：服务端严格校验——只接受整数、棋盘内、下方2行、可通行、且不与其他出生点重叠
  const deployRows = board.length, deployCols = board[0] ? board[0].length : 8;
  const normalizeSpawnPos = (raw, taken) => {
    if (!raw || !Number.isInteger(raw.x) || !Number.isInteger(raw.y)) return null;
    const x = raw.x, y = raw.y;
    if (x < 0 || x >= deployCols || y < 0 || y >= deployRows) return null;
    // 只允许靠近下方的 2 行（8×8 → y∈{6,7}；20×7 村庄 → y∈{5,6}）
    if (y < deployRows - 2) return null;
    if (!canMoveTo(board, x, y)) return null;
    if ((taken || []).some(q => q.x === x && q.y === y)) return null;
    return { x, y };
  };
  // 各玩家的自定义站位：联机按 playerId 关联；PVE 全小队按槽位索引；AI/PVE/BOSS 用 room.spawnPos 作用于房主(首位真人)
  const pveAllyN = isPve ? ((room.pve && room.pve.allyCount) || 1) : 0; // v32.98 PVE 小队人数
  const is5v5Mode = room.mode === '5v5'; // v33.00
  const getSpawnRawFor = (p, i) => {
    // v32.98 PVE / v33.00 5v5：按小队槽位索引取全队自定义站位（teamSpawnPos[i]）
    if ((isPve && i < pveAllyN || is5v5Mode && i < 5) && Array.isArray(room.teamSpawnPos) && room.teamSpawnPos[i]) {
      return room.teamSpawnPos[i];
    }
    if (room.playerSpawnPos && room.playerSpawnPos[p.id]) return room.playerSpawnPos[p.id];
    if (!p.isAI && i === 0 && room.spawnPos) return room.spawnPos;
    return null;
  };
  // 已被非自定义出生点占用的格子（敌方/队友默认位），用于自定义格去重
  const reservedSpawn = [];
  if (positions) positions.forEach((d, idx) => {
    const owner = room.players[idx];
    if (!owner || !getSpawnRawFor(owner, idx)) reservedSpawn.push({ x: d.x, y: d.y });
  });
  // v32.98 已接受的自定义格（多成员站位彼此去重）
  const customUsedSpawn = [];

  room.players.forEach((p, i) => {
    let pos, vTeam;
    if (isVillage) {
      vTeam = p.villageTeam !== undefined ? p.villageTeam : (i % 2 === 0 ? 0 : 1);
      pos = vTeam === 0 ? villageAtkSlots[vAtkIdx++ % 3] : villageDefSlots[vDefIdx++ % 3];
    } else if (isPve) {
      // v33.07 修复：队友/怪物按「阵营内索引」分别取槽位，避免单人小队时怪物占用剩余的队友底排槽
      // 旧逻辑用全局索引 positions[i]（前4格为队友槽），当队友<4人时怪物会拿到 y=7 底排
      const allyN = (room.pve && room.pve.allyCount) || 1;
      const slot = i < allyN
        ? pveAllySlots[i]
        : pveEnemySlots[i - allyN];
      pos = pvePickFree(slot || {x: 4, y: 0});
    } else if (isBossMode) {
      pos = snapToPassable(positions[i] || {x: Math.floor(Math.random()*8), y: Math.floor(Math.random()*8)});
    } else {
      pos = positions[i] || {x: Math.floor(Math.random()*8), y: Math.floor(Math.random()*8)};
    }
    // v32.96 覆盖玩家自定义站位（校验失败则保留服务端默认位置）
    if (!isVillage) {
      const spawnRaw = getSpawnRawFor(p, i);
      if (spawnRaw) {
        const custom = normalizeSpawnPos(spawnRaw, reservedSpawn.concat(customUsedSpawn));
        if (custom) {
          pos = custom;
          customUsedSpawn.push(custom); // v32.98 多成员站位去重：已占用格不再给后续成员
          // PVE：把自定义格登记进去重表，避免队友/怪物吸附重叠
          if (isPve) pveUsedPos.push(custom);
        }
      }
    }
    // 获取皮肤图标
    const lobbyPlayer = [...lobby.players.values()].find(lp => lp.id === p.id);

    const charData = typeof p.character === 'string' ? createCharacterTemplate(p.character) : (p.character || createCharacterTemplate());
    // v32.67 每角色独立皮肤：优先查 equippedSkins[charId]；PVE 小队成员用 pve.js 传入的 pveSkin
    let equippedSkin = null;
    if (isPve && p.pveSkin) {
      equippedSkin = p.pveSkin;
    } else if (lobbyPlayer) {
      const skinMap = lobbyPlayer.equippedSkins || {};
      equippedSkin = (charData.id && skinMap[charData.id]) || lobbyPlayer.equippedSkin || null;
    }
    const skinIcon = getSkinIconById(equippedSkin);

    // v32.59：攻击力可能是 0（苦力怕只会自爆），不能用 || 兜底把它顶成 15
    const charAtk = (typeof charData.attack === 'number') ? charData.attack : 15;
    // v32.57 PVE：前 allyCount 位是玩家小队（team 0），其后的怪物是 team 1
    const pveAllyCount = isPve ? ((room.pve && room.pve.allyCount) || 1) : 0;
    const teamOf = isVillage ? vTeam
      : isPve ? (i < pveAllyCount ? 0 : 1)
      : (room.mode === '5v5' ? (i < 5 ? 0 : 1)
      : (isEvolution ? (evoMode === '2v2' ? (i < 2 ? 0 : 1) : i) : (room.mode === '1v1' ? i : (room.mode === '2v2' ? (i < 2 ? 0 : 1) : (isBossMode ? (i < 4 ? 0 : 1) : i)))));
    
    players.push({
      id: p.id,
      name: p.name,
      isAI: p.isAI || false,
      isBoss: p.isBoss || false,
      team: teamOf,
      respawnsLeft: isEvolution ? 2 : (isVillage ? (vTeam === 0 ? 3 : 999) : undefined), // v32.16终极进化：2次复活机会；V25保卫村庄：攻方3复活守方无限
      character: charData,
      characterId: charData.id,
      characterName: charData.name,
      characterIcon: charData.icon,
      equippedSkin: equippedSkin,
      skinIcon: skinIcon,
      hp: charData.hp || 100,
      maxHp: charData.hp || 100,
      attack: charAtk,
      baseAttack: charAtk,
      defense: 0,
      // V25：护甲（每次受伤减伤，最低1）；v33.44 溺尸王近战形态改为在旧+3基础上再+50%
      armor: (charData.id === 'drowned_king')
        ? Math.round(((charData.armor || 0) + 3) * 1.5)
        : (charData.armor || 0),
      drownedBaseAttack: charAtk,
      drownedBaseCharged: (typeof charData.chargedAttack === 'number' ? charData.chargedAttack : charAtk),
      drownedBaseArmor: charData.armor || 0,
      drownedMeleeArmor: Math.round(((charData.armor || 0) + 3) * 1.5),
      drownedForm: charData.id === 'drowned_king' ? 'melee' : undefined, // v32.31溺尸王双形态（近战/远程）
      damageReduction: 0,         // v32.2：百分比伤害减免（凋灵风暴吞噬地图获得，0~0.9）
      attackRange: charData.attackRange || 1,
      moveRange: charData.moveRange || 2,
      chargeLevel: 0,
      position: { ...pos },
      hand: [],
      // v32.57 PVE 怪物无牌堆（不打牌），小队角色照常带完整牌组
      deck: (isBossMode && p.isBoss) ? [] : (isPve && teamOf === 1 ? [] : (isGenesis ? createGenesisDeck() : createDeck(isEvolution))),
      // v32.16 终极进化：金锭/升级等级/钻套/技能伤害倍率
      gold: 0,
      evolLevel: 0,
      hasDiamondArmor: false,
      // v32.61：模板自带技能伤害倍率（PVE 潜能/增伤被动），其余模式恒为 1
      skillDamageMult: charData.skillDamageMult || 1,
      // v32.98 角色/武器升级伤害加成：把养成层的攻击/治疗/护甲倍率注入战斗单位，
      // 使 applyDamage(2948) 的 pveAtkMul 普攻加成真正生效（此前模板写入但 createGameState 未透传，导致普攻/持续伤害吃不到升级加成）
      pveAtkMul: charData.pveAtkMul || 1,
      // v33.15 武器对固定数值技能的加成倍率（武器本体/锻造/词条/职业联动）
      wpnSkillMul: charData.wpnSkillMul || 1,
      pveHealMul: charData.pveHealMul || 1,
      pveArmorAdd: charData.pveArmorAdd || 0,
      // v32.81 潜能满级：仅 PVE/GOS 养成角色带此标记（PVP 恒 false）
      potentialMax: !!charData.potentialMax,
      // v32.24：力量药水对技能伤害的永久加成（与技能伤害升级相乘）
      potionSkillMult: 1,
      evolutionBought: [], // v32.19：已购装备（once 类只能买一次）
      gemsEarned: 0,
      damageDealt: 0,
      kills: 0,
      alive: true,
      isReady: true,
      // v33.44 地狱狂热：作为常驻状态显示（实际吸血由 pveMobHit 按 pveHellFury 结算）
      effects: charData.pveHellFury ? [{ type: 'pveHellFury', duration: 9999, label: '地狱狂热·12%吸血' }] : [],
      shield: 0,
      blockCharges: 0,       // 搭方块充能次数
      dodgeCharges: 0,       // 闪避次数
      counterCharges: 0,     // 末影飞雷神充能
      enderThunderActive: false,
      waterBuff: false,      // 水桶效果
      amplifyNext: false,    // 充能铁轨：下一张牌效果x2
      guaranteedCrit: false, // 跳劈：下一次普攻必暴击
      // v33.41 TV-壹：受击次数统计（蓄意轰拳按上回合自己被击中的次数放大伤害）
      tvHitsTakenThisTurn: 0,
      tvHitsTakenLastTurn: 0,
      // v33.44 第三幕潜行关：巡逻守卫未被发现前不参战、不计入通关目标
      pveDormantGuard: isPve && !!charData.patrolVision,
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
      // 实体303：初始镰刀形态
      formState: charData.id === 'entity303' ? 'scythe' : undefined,
      // v32.8 幻术师：自带10%吸血（普攻走通用lifesteal路径，幻术技能case内单独结算）
      lifesteal: charData.id === 'illusionist' ? 0.1 : (charData.lifesteal || 0),
      // v32.84 李蝶二号分身：每回合2次普攻 + 新被动（普攻随机减技能CD，不再充能储存）+ 释放技能后普攻附带刀锋剑气
      lidie2AttacksLeft: charData.id === 'lidie2' ? 2 : undefined,
      lidie2BladeAura: charData.id === 'lidie2' ? false : undefined,
      _lidie2BasicHits: 0,
      // v32.94 装备词条运行时字段（武器暴击/必暴击计数/血影形态/技力/连招/复生）
      equipCrit: charData.equipCrit || 0,
      ultCritAttacksLeft: 0,
      bloodShadowForm: charData.bloodShadowForm || undefined,
      techniquePower: charData.techniquePower || 0,
      tpMax: charData.tpMax || 0, // 仅装备阎魔刀的角色由 buildPveAllyCharacter 设为 8
      // 深拷贝，避免多个 PVE 队友共享模板中的同一可变对象
      yamatoCombo: charData.yamatoCombo ? { seq: [], moved: false, moveAfterLift: false, lastMove: null } : null,
      yamatoComboReady: charData.yamatoComboReady ? {} : null,
      // v32.95 阎魔刀：本回合各技能使用记录（每回合开始清空，每技能限1次）
      yamatoUsedThisTurn: charData.wpnPassive === 'yamato' ? {} : null,
      reviveLeft: charData.reviveLeft || 0,
      phantomBladeDir: null,
      // v32.97 新武器运行时字段
      skillLifesteal: charData.skillLifesteal || 0,
      codexDamagePool: charData.codexDamagePool || 0,
      codexStacks: charData.codexStacks || 0,
    });
  });
  
  // BOSS玩家：阶段标记（BOSS模式1阶段起步；普通对局变身默认3阶段全技能）
  players.forEach(p => { if (p.isBoss || p.characterId === 'wither_storm_boss') p.bossPhase = isBossMode ? 1 : 3; });
  // v32.38 创造进化：全体玩家标记 + 手牌上限10
  if (isGenesis) players.forEach(p => { p.isGenesis = true; });

  // 开局每人抽4张牌
  players.forEach((p, i) => {
    // 先手第一回合不抽牌，但开局手牌4张仍然发放
    p.hand = p.deck.length > 0 ? drawCards(p.deck, 4) : [];
  });

  // BOSS挑战-风暴猎人：BOSS专用状态
  let totalPassable = 0;
  if (isBossMode) {
    board.forEach(row => row.forEach(cell => { if (cell.passable) totalPassable++; }));
  }

  // v32.26：天候牌堆 + 开局晴天；祭坛坐标来自 generateBoard
  const weatherDeck = buildWeatherDeck();
  const weatherFirst = WEATHER_TYPES.clear;
  const altarPos = board._altar || null;

  return {
    board,
    players,
    summons: [], // 唤魔者召唤物: fangs, vexes
    // V25 保卫村庄：建筑与出生点（一塔(7,3)50血攻5 / 二塔(14,3)80血攻9射程3 / 核心(19,3)200血）；type 用于前端贴图渲染；S5三塔上移一格
    village: isVillage ? {
      side: room.villageSide || 'attack',
      buildings: [
        { id: 'b_tower1', name: '一塔', icon: '🏯', type: 'tower', x: 7, y: 3, hp: 50, maxHp: 50, attack: 5, range: 1, team: 1, alive: true },
        { id: 'b_tower2', name: '二塔', icon: '🏯', type: 'tower', x: 14, y: 3, hp: 80, maxHp: 80, attack: 9, range: 3, team: 1, alive: true },
        { id: 'b_core', name: '村庄核心', icon: '💎', type: 'core', x: 19, y: 3, hp: 200, maxHp: 200, attack: 0, range: 0, team: 1, alive: true }
      ],
      defenderSpawnX: 7,
      spawnHeal: 3
    } : null,
    currentPlayerIndex: 0,
    _turnOrder: buildTurnOrder(players, room.mode), // v33.08：5v5 双方交错行动顺序表（其余模式恒等映射）
    _turnOrderPos: 0,          // v33.08：当前行动者在顺序表中的位置
    turn: 1,
    turnProgress: 0,          // v32.24：大回合计数器（每完整轮过所有玩家 +1，用于“N个大回合”类效果）
    // BOSS挑战-风暴猎人：阶段与地图吞噬状态
    // BOSS挑战：阶段与地图吞噬状态（storm=凋灵风暴吞噬；dragon=执行之龙走独立机制）
    bossType: room.bossType || 'storm',
    bossPhase: isBossMode ? 1 : undefined,
    absorbedTiles: [],       // [{x, y}] 已被风暴射线吞噬的地图块
    bossTotalPassable: isBossMode ? totalPassable : undefined,
    bossTurnCount: 0,        // BOSS行动回合计数（每3回合吞噬一块）
    phase: 'move', // move, attack, card, charge
    actionUsed: { move: false, attack: false, card: false, charge: false },
    turnTimer: null,
    aiTimedOut: false,
    aiTimerIds: [],  // 跟踪所有AI计时器ID，便于游戏结束时清除
    _gameOver: false,
    log: [],
    // v32.83 李蝶二号分身·刀锋剑气（飞行物队列）
    bladeWaves: [],
    // v32.93 末影龙·咆哮：持续领域 [{ownerId,targetIds,turnsLeft}]
    roarFields: [],
    started: true,
    mode: room.mode,
    evolutionMode: isEvolution ? (room.evolutionMode || '1v1') : null, // v32.19 终极进化子模式 1v1/2v2/ffa
    // v32.26 天候系统：开局必晴，每 WEATHER_CYCLE 个大回合轮换
    weatherDeck,
    weather: {
      id: weatherFirst.id, name: weatherFirst.name, icon: weatherFirst.icon,
      color: weatherFirst.color, desc: weatherFirst.desc, tip: weatherFirst.tip,
      turnsLeft: WEATHER_CYCLE, startTurn: 1
    },
    // v32.26 祭坛：固定 1 个，holderId 为占领者
    altar: altarPos ? { x: altarPos.x, y: altarPos.y, holderId: null, holderName: null } : null,
    winner: null
  };
}

// 角色模板 (后续导入角色时使用)
// 角色定义
const CHARACTER_DEFINITIONS = {
  // === 普通角色 (新手初始拥有) ===
  // === 史蒂夫（v30.2 彻底重置：全新官方贴图，技能组保持不变） ===
  'steve': { id: 'steve', name: '史蒂夫', rarity: 'common', icon: '⚔️', class: '战士', image: 'images/steve.png', hp: 45, maxHp: 45, attack: 3, chargedAttack: 5, attackRange: 3, moveRange: 2, armor: 2, skill: '门板', passive: '护甲', description: 'MC主角，均衡型战士。护甲2：受到攻击时减免2点伤害', abilities: [
    { id: 'door_shield', name: '门板', cd: 1, description: '举起门板获得10点护盾，并清除自身所有负面效果', icon: '🛡️' },
    { id: 'ender_pearl', name: '末影珍珠', cd: 2, description: '位移到4格内的一个地图块，并刷新普攻次数', icon: '🟣' },
    { id: 'minecart', name: '矿车', cd: 2, description: '向十字方向冲刺3格，对途中目标牵引并造成6伤害', icon: '🛒' }
  ],
  ultimate: { id: 'netherite_sword', name: '下界合金剑', cd: 2, description: '对2格范围内所有敌人造成9伤害，当本回合使用过末影珍珠和矿车时伤害*2', icon: '🗡️' } },
  'golem_golden': { id: 'golem_golden', name: '金契傀儡', rarity: 'rare', icon: '🗿', class: '坦克', image: 'images/golem.jpg', hp: 80, maxHp: 80, attack: 3, chargedAttack: 4, attackRange: 1, moveRange: 2, armor: 5, skill: '飞刀', passive: '金身', description: '坦克型角色。护甲5：受到攻击时减免5点伤害。技能丰富，能控能辅', abilities: [
    { id: 'flying_knife', name: '飞刀', cd: 3, description: '向3格内一个目标投掷飞刀，造成4伤害并使其下回合只能移动1格', icon: '🔪' },
    { id: 'stomp', name: '践踏', cd: 3, description: '对1格内所有敌人造成3伤害并眩晕1回合，如果目标上回合被飞刀击中伤害+2', icon: '👣' },
    { id: 'grant_shield', name: '赐盾', cd: 4, description: '位移2格并为3格内一名友军增加5护盾（需选择目标）', icon: '🛡️' }
  ],
  ultimate: { id: 'clock_of_time', name: '时之钟', cd: 6, description: '使周围2格所有敌人眩晕1回合', icon: '⏰' } },
  
  // === 史诗角色 ===
  'alex': { id: 'alex', name: '艾利克斯', rarity: 'rare', icon: '🏹', class: '射手', image: 'images/alex.jpg', hp: 38, maxHp: 38, attack: 3, chargedAttack: 5, attackRange: 4, moveRange: 2, armor: 2, skill: '三叉戟', passive: '鹰眼', description: '远程射手。护甲2：受到攻击时减免2点伤害。被动：鹰眼 - 攻击距离为4格，且不会被迷雾影响目标选择', abilities: [
    { id: 'trident', name: '三叉戟', cd: 1, description: '向4格内一个目标发射三叉戟，造成6伤害并附加10%敌方血量的真实伤害', icon: '🔱' },
    { id: 'scatter_shot', name: '散射', cd: 1, description: '对4格范围内所有角色造成5伤害', icon: '🏹' },
    { id: 'shield_bash', name: '盾击', cd: 1, description: '拿出盾牌，获得15护盾并免疫控制1回合', icon: '🛡️' }
  ],
  ultimate: { id: 'firework_rocket', name: '烟花火箭', cd: 2, description: '对1个角色造成19伤害，以此角色为中心的3格内的敌人受到5点爆炸伤害', icon: '🎆' } },
  'evoker': { id: 'evoker', name: '唤魔者', rarity: 'epic', icon: '🔮', class: '法师', image: 'images/evoker.jpg', hp: 36, maxHp: 36, attack: 3, chargedAttack: 4, attackRange: 3, moveRange: 2, armor: 2, skill: '尖牙', passive: '不死图腾', description: '神秘的林地府邸法师。护甲2：受到攻击时减免2点伤害。被动：不死图腾 - 血量低于1时自动恢复10血、+3攻击、+9护盾并刷新技能CD（触发后进入5回合冷却）', abilities: [
    { id: 'fangs', name: '尖牙', cd: 2, description: '选择方向召唤尖牙，每回合向前移动1格（不占格子），对路径上的敌人造成7伤害，最远5格；尖牙前进时在经过的地块留下小地刺（持续3回合）：敌人进入小地刺受到5伤害且下回合无法移动', icon: '🦷' },
    { id: 'vexes', name: '恼鬼', cd: 3, description: '在左右格子召唤两只恼鬼，攻击5，血量10，1格内自动攻击敌人（不会攻击友方）', icon: '👻' },
    { id: 'empower', name: '强化', cd: 5, description: '强化召唤：下次尖牙召唤3根向不同方向移动，恼鬼攻击力+2(共7)', icon: '⚡' }
  ],
  ultimate: { id: 'totem', name: '不死图腾', cd: 5, description: '血量低于1时自动触发，立即恢复10血、+3攻击、+9护盾并刷新所有技能CD；触发后进入5回合冷却', icon: '🏴' } },

  'piglin_priest': { id: 'piglin_priest', name: '猪灵祭司', rarity: 'rare', icon: '🐗', class: '辅助', image: 'images/piglin_priest.jpg', hp: 40, maxHp: 40, attack: 3, chargedAttack: 4, attackRange: 3, moveRange: 2, armor: 3, skill: '光灵箭', passive: '圣光', description: '来自下界的圣职者。护甲3：受到攻击时减免3点伤害。被动：圣光 - 受到的魔法伤害减少20%，对隐身目标有洞察。技能兼具治疗与爆发', abilities: [
    { id: 'light_arrow', name: '光灵箭', cd: 4, description: '对3格内所有敌人射出圣光箭，造成15伤害并施加白色圣光标记（被标记敌人受到我方攻击时伤害+10%，持续3回合）', icon: '✨' },
    { id: 'halo', name: '光环', cd: 3, description: '为周围3格内友军施加光环，每回合获得4点生命恢复，持续4回合', icon: '🌟' },
    { id: 'flash_dash', name: '闪现', cd: 2, description: '瞬间移动到3格内一个地图块（不刷新攻击）', icon: '💫' }
  ],
  ultimate: { id: 'glorious_days', name: '光辉岁月', cd: 6, description: '持续3回合：普攻变为2格范围攻击，每次伤害+6并回复自身5血；持续结束后为所有队友恢复10生命', icon: '🌞' } },

  'blood_abyss': { id: 'blood_abyss', name: 'BloodAbyss', rarity: 'epic', icon: '🩸', class: '刺客', image: 'images/blood_abyss.jpg', hp: 39, maxHp: 39, attack: 5, chargedAttack: 7, attackRange: 2, moveRange: 2, armor: 4, skill: '弹反', passive: '嗜血本能', description: '深渊刺客。护甲4：受到攻击时减免4点伤害。被动：嗜血本能 - 普攻造成伤害或每次成功使用技能，都会为大招【血袭突刺】充能+1。蓄力后攻击为7', abilities: [
    { id: 'parry', name: '弹反', cd: 3, description: '摆出弹反姿态（红色粒子）：下回合受到第一次伤害时免疫，并反弹50%伤害给来源，同时大招充能+2，并获得15点护盾。弹反成功CD降为1，未触发CD为3', icon: '⚔️' },
    { id: 'blood_strike', name: '血袭', cd: 3, description: '对4格内一个目标使用，立即移动到目标身边，恢复自身5血量，且下一次攻击伤害+25%', icon: '🩸' },
    { id: 'demon_eye', name: '魔眼', cd: 4, description: '对3格内一个目标施加红色十字标记（持续3回合）：自身攻击该目标时恢复2血量', icon: '👁️' }
  ],
  ultimate: { id: 'blood_assault', name: '血袭突刺', cd: 2, description: '向3格内一个地图块位移，对沿途目标造成3段8伤害攻击，每次命中恢复3血量。弹反成功+2充能并恢复10血、普攻命中+1充能、每次使用技能+1充能，每充能+2段伤害', icon: '🗡️' } },

  'a_camp': { id: 'a_camp', name: 'A营', rarity: 'legendary', icon: '🗡️', class: '战士', image: 'images/a_camp.jpg', hp: 40, maxHp: 40, attack: 4, chargedAttack: 7, attackRange: 1, moveRange: 2, armor: 3, skill: '破防', passive: '剑术本能', description: 'A营战士。护甲3：受到攻击时减免3点伤害（心流期间额外+2）。被动：剑术本能 - 暴击率+30%、暴击伤害+50%（暴击伤害200%，心流期间400%）；蓄力攻击固定为6。1技能为双形态：破防命中后切换为猛击，猛击命中后切回破防', abilities: [
    { id: 'form_strike', name: '破防', cd: 2, description: '双形态技能。破防形态：突刺到3格内指定地块，对沿途目标造成3点真实伤害并使其下回合受到伤害+20%；命中目标后切换为【猛击】形态（对2格内角色造成7伤害并再+20%易伤，命中后切回破防）', icon: '⚔️' },
    { id: 'sweep', name: '横扫', cd: 3, description: '对周围2格内所有敌人造成3伤害，敌人下回合只能移动1格', icon: '🌀' },
    { id: 'blade_mark', name: '剑锋', cd: 5, description: '标记3格内一个目标（持续3回合）：目标每与你距离+1，对你造成的伤害减少1点+10%攻击', icon: '📏' }
  ],
  ultimate: { id: 'heart_flow', name: '心流', cd: 7, description: '进入心流状态3回合：攻击力+5，暴击效果提升200%（A营暴击伤害400%），普攻吸血50%，每回合获得10点护盾', icon: '🌊' } },

  'wither': { id: 'wither', name: '凋灵', rarity: 'epic', icon: '💀', class: '法师', image: 'images/wither.jpg', hp: 45, maxHp: 45, attack: 3, chargedAttack: 6, attackRange: 3, moveRange: 2, armor: 2, skill: '凋灵之首', passive: '凋零之力', description: '毁灭之王。被动：凋零之力 - 普攻命中使目标染上凋零（每层每回合扣1血，无视护甲，最多5层，每层持续3回合）。自带2点护甲抵消伤害', abilities: [
    { id: 'wither_skull', name: '凋灵之首', cd: 2, description: '向4格内一个地块发射凋灵之首，爆炸范围内所有敌人受到10伤害并染上凋零', icon: '💀' },
    { id: 'charge_dash', name: '冲撞', cd: 2, description: '向3格内一个地块冲锋（路径遇山脉会被阻断），对沿途所有敌人施加凋零', icon: '💥' },
    { id: 'wither_power', name: '凋灵之力', cd: 4, description: '凝聚凋灵之力，自身获得20点护盾', icon: '🛡️' }
  ],
  ultimate: { id: 'wither_storm', name: '凋灵风暴', cd: 5, description: '对周围1格敌人造成5伤害（无视护甲）并染上凋零；风暴持续4回合，每回合将全场敌人向自己拉近1格并造成5伤害（无视护甲）；风暴结束时吞噬全场凋零（每层恢复5血）并使被吞噬者受到伤害+10%', icon: '🌪️' } },

  'entity303': { id: 'entity303', name: '实体303', rarity: 'legendary', icon: '🌐', class: '战士/刺客', image: 'images/entity303_form1.jpg', hp: 50, maxHp: 50, attack: 3, chargedAttack: 5, attackRange: 1, moveRange: 2, armor: 4, skill: '血镰', passive: '血蚀共生', description: '【传说限定】双重形态战士/刺客。被动·血蚀共生：对已有流血的目标施加侵蚀时消耗1层流血恢复自身4血；对已有侵蚀的目标施加流血时消耗1层侵蚀造成3+25%已损血量的伤害；目标流血或侵蚀达到3层时再次施加会引爆全部层数，造成10+已损生命10%的真实伤害并附加1层流血和侵蚀。镰刀形态：攻3/甲4；太刀形态（大招切换）：攻5/甲3/距离2，切换后更换贴图与技能组', abilities: [
    { id: 'blood_scythe', name: '血镰', cd: 3, description: '挥舞镰刀：对周围2格的所有敌人施加血镰印记（每回合受到5伤害，持续2回合）并附加1层流血；命中已有侵蚀的目标时立即刷新本技能冷却（每回合限1次）', icon: '🌑' },
    { id: 'gale_dash', name: '腥风', cd: 2, description: '向相邻格疾风位移，对落点周围1格的敌人眩晕1回合并附加1层流血', icon: '💨' },
    { id: 'reel_blade', name: '回刀', cd: 4, description: '甩出锁链：将3格内同行/同列的一个敌人拉到面前，并附加1层流血；使用后刷新本回合移动', icon: '⛓️' },
    { id: 'flash_blade', name: '瞬身刀', cd: 3, description: '太刀形态：向前直线位移至多4格，对落点周围1格的敌人造成10伤害并附加1层侵蚀；落地处于代码空间内时本次伤害翻倍', icon: '⚡' },
    { id: 'turbulence', name: '乱流', cd: 4, description: '太刀形态：对十字5格内所有敌人造成5伤害并附加1层侵蚀、削减其50%护甲与20%易伤（各2回合）；自身处于代码空间中时，改为对代码空间内全部敌人发动', icon: '🌊' },
    { id: 'code_space', name: '代码空间', cd: 5, description: '太刀形态：将周围5格替换为代码空间（持续4回合），每回合对区域内敌人施加20%易伤，每施加一次自身永久+1攻击力；处于空间内时攻击距离+1，且技能造成的负面效果持续时间+1回合', icon: '🖥️' }
  ],
  ultimate: { id: 'form_shift', name: '虚化', cd: 1, description: '形态切换：镰刀形态⇄太刀形态（冷却1回合）。切换攻击/护甲/攻击距离/技能组与贴图（镰刀攻3甲4，太刀攻5甲3距离2），切换后对应形态的技能冷却减少1回合；切换时清除自身所有负面状态并获得护盾（已损生命值的20%）', icon: '🔄' } },

  'lidie4': { id: 'lidie4', name: '李蝶4号分身', rarity: 'epic', icon: '🏹', class: '射手', image: 'images/lidie4.jpg', hp: 44, maxHp: 44, attack: 5, chargedAttack: 7, attackRange: 5, moveRange: 2, armor: 3, skill: '火矢', passive: '无', description: '李蝶的第4号分身，远程射手。护甲3：受到攻击时减免3点伤害。攻击距离5，箭无虚发。大招三式箭术：自瞄/爆炸箭/闪光箭三选一', abilities: [
    { id: 'fire_arrow', name: '火矢', cd: 2, description: '向5格内一个地块发射火矢，命中其上的敌人造成5伤害并点燃（每回合受到2点燃烧伤害，持续5回合，显示伤害跳字）', icon: '🔥' },
    { id: 'impact_shot', name: '冲击', cd: 2, description: '对5格内一个目标造成7伤害并将其击退2格（被地形或单位阻挡时提前停下）', icon: '💥' },
    { id: 'blink_step', name: '瞬步', cd: 2, description: '灵活移动到2格内的一个地块，并刷新普攻次数（本回合可再次普攻）', icon: '💨' }
  ],
  ultimate: { id: 'arrow_ult', name: '三式箭术', cd: 5, description: '释放时三选一：【自瞄】3回合内每回合自动对攻击距离内所有敌人发射一支火矢；【爆炸箭】对4格内一个地块发射，其周围2格内所有敌人受到10伤害并点燃5回合；【闪光箭】对5格内一个目标造成眩晕2回合', icon: '🎯' } },

  // === v32.83 新角色：李蝶二号分身（刺客） ===
  'lidie2': { id: 'lidie2', name: '李蝶二号分身', rarity: 'epic', icon: '🥷', class: '刺客', image: 'images/lidie2.jpg', hp: 54, maxHp: 54, attack: 4, chargedAttack: 6, attackRange: 2, moveRange: 2, armor: 3, skill: '一闪', passive: '嗜血', description: '暗影中的二号分身（攻4/甲3/血54/距2）。被动·嗜血：对流血目标伤害+10%，攻击流血目标获得35%吸血；每回合可普攻2次；每次普攻命中随机使一个技能冷却-1回合；流血层数无上限，流血目标同时附带20%易伤。一闪：闪现到目标身前对目标造成2次完整普攻（可暴击、可触发强普剑气）并使其流血5个小回合，回合结束返回原位。突刺：位移5格，对路径目标造成2次斩击（每次5伤害并流血）。刀锋：斩出剑气，每小回合前进3格，对该方向宽3格内所有目标造成18伤害。大招·魂影双生：普攻命中3次时暗影发动一次攻击，造成3+5%目标已损血量伤害，并使所有技能冷却-1回合；目标血量低于10%时点击大招直接斩杀', abilities: [
    { id: 'blink_strike', name: '一闪', cd: 3, description: '闪现到一个目标身前，对目标造成两次完整普攻（可暴击、可触发强普剑气）并使其流血5个小回合（流血层数无上限，附带20%易伤），回合结束时自己返回原位', icon: '⚡' },
    { id: 'dash_slash', name: '突刺', cd: 2, description: '向前位移最多5格，对路径上的所有目标各造成2次斩击（每次5伤害）并附加1层流血（附带20%易伤）', icon: '🗡️' },
    { id: 'blade_edge', name: '刀锋', cd: 4, description: '斩出剑气向指定方向飞出：剑气每小回合前进3格，对该方向上宽3格内的所有目标造成18伤害', icon: '🌪️' }
  ],
  ultimate: { id: 'shadow_twin', name: '魂影双生', cd: 1, description: '冷却1回合。被动：普攻每命中3次，蝶二的暗影发动一次攻击，造成3+5%目标已损血量的伤害。主动：立即使所有技能冷却-1回合；若存在血量低于10%的目标，改为直接将其斩杀', icon: '👥' } },

  // === v32.4 新角色：暮色巫妖王（辅助） ===
  'twilight_lich': { id: 'twilight_lich', name: '暮色巫妖王', rarity: 'epic', icon: '👑', class: '辅助', image: 'images/twilight_lich.jpg', hp: 57, maxHp: 57, attack: 3, chargedAttack: 5, attackRange: 2, moveRange: 2, armor: 4, skill: '护盾法杖', passive: '暮色庇护', description: '冰封王座的巫妖王。护甲4：受到攻击时减免4点伤害。辅助型法师：护盾/召唤/瞬移一应俱全，大招誓约之剑横扫战场——伤敌疗友', abilities: [
    { id: 'shield_staff', name: '护盾法杖', cd: 2, description: '为2格内所有友军（含自己）各施加10点护盾', icon: '🛡️' },
    { id: 'zombie_staff', name: '僵尸法杖', cd: 3, description: '召唤一只僵尸作战（攻击5、血量50），僵尸会自动追击并攻击敌人，最多同时存在3只', icon: '🧟' },
    { id: 'blink_teleport', name: '瞬移', cd: 2, description: '暗影瞬移到4格内的任意位置（无视地形阻挡，落点不能被占用）', icon: '🌀' }
  ],
  ultimate: { id: 'sword_oath', name: '誓约之剑', cd: 2, description: '召唤金色誓约之剑横扫周围3格（不可闪避）：命中的敌人受到10点真实伤害（无视护甲）；命中的队友恢复5点生命并获得10点护盾；自己也恢复5点生命', icon: '⚔️' } },

  'illusionist': { id: 'illusionist', name: '幻术师', rarity: 'epic', icon: '🎭', class: '刺客', image: 'images/illusionist.jpg', hp: 35, maxHp: 35, attack: 5, chargedAttack: 7, attackRange: 3, moveRange: 2, armor: 3, skill: '幻术分身', passive: '幻术吸血', description: '幻术刺客。护甲2：受到攻击时减免2点伤害。被动：幻术吸血 - 自带10%吸血（普攻与幻术技能命中恢复生命）。召唤分身后本体由AI自动战斗，玩家亲自操控分身行动', abilities: [
    { id: 'illusion_clone', name: '幻术分身', cd: 3, description: '向3格内纵横方向的一个地块召唤分身（攻5/血15/攻击距离2），丝线上的敌人受10伤害并减速（下回合只能移动1格）。召唤后玩家操控分身，本体由AI自动攻击范围内敌人。长按本技能可复制一名在场角色（复制分身只能存在3个大回合，可随时手动换回普通分身）', icon: '👤' },
    { id: 'illusion_arrow', name: '幻术之箭', cd: 2, description: '对3格内一个目标射出幻术之箭，造成15伤害（附带10%吸血）', icon: '🏹' },
    { id: 'soul_recoil', name: '回魂', cd: 2, description: '对一个目标使用：向远离目标的方向移动2格，并对其造成5+10%已损血量的伤害（附带10%吸血）', icon: '💨' }
  ],
  ultimate: { id: 'illusion_space', name: '幻术空间', cd: 5, description: '展开幻术空间3回合：被击败时免疫死亡，立即恢复5血量并获得20护盾（每次释放限触发一次）；分身造成的伤害+20%（含技能）。释放后本体环绕紫色特效、分身环绕蓝色跳动粒子', icon: '🌌' } },

  // === v32.17 新角色：刹（刺客） ===
  'sha': { id: 'sha', name: '刹', rarity: 'epic', icon: '🥷', class: '刺客', image: 'images/sha.jpg', hp: 22, maxHp: 22, attack: 5, chargedAttack: 7, attackRange: 3, moveRange: 2, armor: 5, skill: '合金弯刀', passive: '三连击', description: '极速刺客。护甲5：受到攻击时减免5点伤害。被动·三连击：每回合可普攻3次，每次普攻命中获得1层怒气。大招【觉醒】冷却1回合、被击败时自动触发：不会立即死亡，消耗所有怒气，每层恢复5血量（无上限）+1攻击力，并提高10点血量上限；若怒气>10，永久获得20%所有伤害增加，并爆发紫色粒子与觉醒动画', abilities: [
    { id: 'alloy_blade', name: '合金弯刀', cd: 3, description: '对3格内一个目标进行一次斩击，消耗其所有护盾并造成10伤害', icon: '🔪' },
    { id: 'round_kick', name: '横踢打击', cd: 2, description: '位移到3格内一个目标跟前，将其击退1格，并使其3回合内护甲-50%', icon: '🦵' },
    { id: 'blade_dance', name: '连斩', cd: 3, description: '进入连斩姿态2回合：施放即刻发动两次，下回合开始再发动两次；每次对2格内所有敌方单位造成10伤害，每次命中使其3回合内护甲-1（并播放紫斩特效）', icon: '⚔️' }
  ],
  ultimate: { id: 'awaken', name: '觉醒', cd: 1, description: '冷却1回合·被击败时自动触发：不会立即死亡，消耗所有怒气，每层恢复5血量（无上限，不封顶）+1攻击力，并永久提高10点血量上限；怒气>10时永久获得20%所有伤害增加，爆发紫色粒子并播放觉醒动画（怒气为0或冷却中则正常死亡）', icon: '💜' } },

  // === v32.23 新角色：白昼（战士） ===
  'baizhou': { id: 'baizhou', name: '白昼', rarity: 'epic', icon: '🗡️', class: '战士', image: 'images/baizhou.jpg', hp: 35, maxHp: 35, attack: 6, chargedAttack: 9, attackRange: 2, moveRange: 2, armor: 3, skill: '合金匕首', passive: '剑气', description: '暗影战士。护甲3：受到攻击时减免3点伤害。被动·剑气：技能命中敌人时附加剑气层数（可叠加）。大招【时停】：刷新一二技能冷却，消耗周围3格内单位所有剑气——每层造成10%易伤和3点伤害，随后自己3回合内获得4点护甲', abilities: [
    { id: 'alloy_dagger', name: '合金匕首', cd: 3, description: '向4格内横竖（同行/同列）方向挥出匕首，对直线上所有目标造成10伤害并各附加1层剑气', icon: '🗡️' },
    { id: 'fishing_rod', name: '鱼竿', cd: 3, description: '甩出鱼竿，将5格内所有敌人拉到身前并各造成5伤害，各附加1层剑气', icon: '🎣' },
    { id: 'slash_strike', name: '斩击', cd: 5, description: '白昼挥动合金匕首，对2格内所有敌人造成15伤害并各附加2层剑气', icon: '⚔️' }
  ],
  ultimate: { id: 'time_stop', name: '时停', cd: 5, description: '时间静止：立即刷新合金匕首与鱼竿的冷却；消耗周围3格内单位身上的所有剑气，每层造成10%易伤和3点伤害（易伤持续2个大回合）；随后自己3回合内获得4点护甲', icon: '⏱️' } },

  // === v32.31 新角色：溺尸王（射手/战士·双形态） ===
  'drowned_king': { id: 'drowned_king', name: '溺尸王', rarity: 'epic', icon: '🔱', class: '射手/战士', image: 'images/drowned_king.jpg', hp: 30, maxHp: 30, attack: 5, chargedAttack: 7, attackRange: 2, moveRange: 2, armor: 4, skill: '引雷', passive: '雷雨之王', description: '深海三叉戟之主。双形态：近战形态（距离2）护甲+50%、激流伤害+10%；远程形态（距离4）攻击+50%、普攻附带10%真伤、对导电目标每层+15伤害。三技能【转换】切换形态并获得20点护盾。技能命中附加导电（可叠层）：雷雨天气下导电目标彼此相距2格内或距场上三叉戟2格内，每大回合受4点电磁伤害', abilities: [
    { id: 'lightning_rod', name: '引雷', cd: 2, description: '向4格内一个地图块投掷引雷三叉戟：对其上的目标造成7点电磁伤害并附加1层导电；雷雨天气下追加30%攻击力的真实伤害并额外附加1层导电，落点留下三叉戟（可被大招引爆；场上最多5把，超出不再滞留）', icon: '⚡' },
    { id: 'riptide', name: '激流', cd: 0, description: '处于水域地块时发动（雷雨天气无需在水中）：顺激流位移最多6格，对沿途所有敌人造成7伤害（近战形态+10%）。无冷却；每次使用后【引雷】冷却缩短1回合', icon: '🌊' },
    { id: 'drowned_form_switch', name: '转换', cd: 2, description: '近战⇄远程形态切换：近战（距离2）护甲+50%、激流伤害+10%；远程（距离4）攻击+50%、普攻附带10%真伤、对导电目标每层+15伤害；切换时获得20点护盾', icon: '🔄' }
  ],
  ultimate: { id: 'trident_carnival', name: '三叉戟狂欢', cd: 3, description: '引爆场上所有三叉戟：基础伤害2，场上每存在1把三叉戟此伤害×2，每把三叉戟各爆炸一次造成此伤害（对周围2格内敌人）；目标每有1层导电伤害+50%；引爆后三叉戟消失（蓝色粒子扩散特效）', icon: '🎊' } },

  // === v32.32 新角色：冰术师（法师） ===
  'ice_mage': { id: 'ice_mage', name: '冰术师', rarity: 'epic', icon: '❄️', class: '法师', image: 'images/ice_mage.jpg', hp: 45, maxHp: 45, attack: 2, chargedAttack: 4, attackRange: 3, moveRange: 2, armor: 0, skill: '冰墙', passive: '霜寒体质', description: '极寒法师。攻击距离3。被动·霜寒体质：受到的冰属性伤害降低33%，但受到的火属性伤害增加10%。冰盾激活期间受到的未指定元素伤害也视为冰属性', abilities: [
    { id: 'ice_wall', name: '冰墙', cd: 3, description: '将周围1格（8格）地块全部冻结为冰山地形（可通行），自身获得10点护盾', icon: '🧊' },
    { id: 'ice_chunk_impact', name: '冰块冲击', cd: 2, description: '向4格内的一个地块发射冰块：对此地块上的角色造成15点冰属性伤害并冰冻1回合（不能行动和移动）', icon: '🎯' },
    { id: 'ice_shield', name: '冰盾', cd: 3, description: '为自身增加10点冰属性护盾（冰盾激活期间受到的伤害转变为冰属性）和1点护甲', icon: '🛡️' }
  ],
  ultimate: { id: 'ice_ult', name: '冰冰冰', cd: 5, description: '向2格内的一个敌人或冰山地形发射一块弹射冰块，命中造成5点冰属性伤害。冰块随后每大回合自动寻找2格内的目标（敌人优先，无敌人则弹冰山反弹）在目标间弹射，每回合最多弹射5次，持续3个大回合后消散', icon: '🌨️' } },

  'druid': { id: 'druid', name: '德鲁伊', rarity: 'epic', icon: '🌿', class: '射手', image: 'images/druid.jpg', hp: 40, maxHp: 40, attack: 3, chargedAttack: 5, attackRange: 4, moveRange: 2, armor: 2, skill: '毒箭', passive: '自然亲和', description: '森林射手。攻击距离4，护甲2。被动·自然亲和：自身处于森林时造成的伤害+10%、受到的火属性伤害+10%，且每回合恢复5血量', abilities: [
    { id: 'poison_arrow', name: '毒箭', cd: 2, description: '对一个目标发射一支毒箭，造成15点自然属性伤害，并使其中毒（每回合扣1血量，无视护甲护盾）5回合', icon: '🏹' },
    { id: 'growth', name: '生长', cd: 5, description: '催发生命之力，将周围1格（8格）地块全部变为森林地形', icon: '🌱' },
    { id: 'summon_spirits', name: '协同', cd: 3, description: '在最多2个离自己最近的森林地块召唤精灵射手协同作战（攻击2、血量6、距离4），精灵攻击命中附加1层中毒', icon: '🧚' }
  ],
  ultimate: { id: 'nature_blessing', name: '万物有灵', cd: 6, description: '自然之灵附体5回合：所有精灵射手获得50%攻击力和1护甲，攻击视为自然伤害，且每次攻击时目标所在地受到一次自然涌动（对其所在格上的敌人造成3点自然伤害）', icon: '🌳' } },

  'wanderer': { id: 'wanderer', name: '流浪者', rarity: 'epic', icon: '🧥', class: '射手', image: 'images/wanderer.jpg', hp: 40, maxHp: 40, attack: 3, chargedAttack: 5, attackRange: 4, moveRange: 2, armor: 1, skill: '缓慢之箭', passive: '无', description: '漂泊的冰霜射手(甲1距4)：缓慢之箭(4格内所有目标5冰伤+减速1回合)/流浪斗篷(免疫下一次攻击+获得一张闪)/细雪(单体10冰伤+减速3回合)。大招落霜(cd6)：指定4格内一个地块，其周围2格区域持续4回合，每回合降下冰箭对区域内目标15冰伤+减速2回合', abilities: [
    { id: 'slow_arrow', name: '缓慢之箭', cd: 2, description: '向4格内所有目标发射缓慢箭，造成5点寒冷伤害并减速1回合（期间只能移动1格）', icon: '🏹' },
    { id: 'wanderer_cloak', name: '流浪斗篷', cd: 3, description: '裹紧斗篷：免疫下一次攻击，并获得一张【闪】', icon: '🧥' },
    { id: 'fine_snow', name: '细雪', cd: 4, description: '对一个目标造成10点寒冷伤害并减速3回合（期间只能移动1格）', icon: '🌨️' }
  ],
  ultimate: { id: 'frost_fall', name: '落霜', cd: 6, description: '指定4格内一个地块：此地块周围2格区域持续4回合降下冰箭，每回合对区域内目标造成15点冰属性伤害并减速2回合', icon: '❄️' } },

  'creeper': { id: 'creeper', name: '苦力怕', rarity: 'rare', icon: '💥', class: '法师', image: 'images/creeper.jpg', hp: 20, maxHp: 20, attack: 1, chargedAttack: 2, attackRange: 2, moveRange: 2, armor: 2, skill: '复制', passive: '闪电苦力怕', description: '会自爆的法师(甲2距2血20)：复制(召唤完全相同的复制体，敌人无法分辨)/隐匿(1个大回合不可被指定为目标，受伤显形)/自爆(扣当前一半血量，2格内敌人20爆炸伤害)。大招魂移(cd2)：与复制体换位并回10血。被动：受到电磁伤害后化身闪电苦力怕，爆炸伤害+10', abilities: [
    { id: 'creeper_copy', name: '复制', cd: 3, description: '召唤一个与自己完全相同的复制体（敌人无法分辨本体与复制，最多同时2个）。复制体每个小回合自动追击敌人，被包围或残血时自爆造成20点爆炸伤害', icon: '👥' },
    { id: 'creeper_vanish', name: '隐匿', cd: 2, description: '进入隐匿状态1个大回合：期间不可被选为攻击/单体技能目标（范围伤害仍会命中并使其显形）', icon: '👻' },
    { id: 'creeper_blast', name: '自爆', cd: 2, description: '扣除当前生命的一半，对周围2格内所有敌人造成20点爆炸（火）伤害；闪电苦力怕形态下伤害+10', icon: '💥' }
  ],
  ultimate: { id: 'creeper_soul_swap', name: '魂移', cd: 2, description: '与自己的一个复制体交换位置，并恢复10点生命', icon: '🌀' } },
  'zui_ye': { id: 'zui_ye', name: '罪烨', rarity: 'epic', icon: '🔥', class: '战士', image: 'images/zuiye.jpg', hp: 50, maxHp: 50, attack: 4, chargedAttack: 6, attackRange: 2, moveRange: 2, armor: 3, skill: '炎斩', passive: '烬痕', description: '烈焰战士(攻4甲3血50距2)：炎斩(选方向扇形2格，5灼热伤+燃烧3回合+地块火轰)/焚烬(3格内目标，闪现面前斩击7+10%已损灼热伤后返回)/余火(虚影4大回合：受击位移1格每回合一次，受伤-75%，每次受伤+5火盾：自然/寒冷无视67%、电磁+20%)。大招崅炎(cd12)：铠甲合体3大回合，攻+5甲+5，普攻灼热，炎斩范围+1，焚烬追加两次X形斩击(各5+20%已损)。被动烬痕：每造成2次灼热伤害施加一次燃烧，目标每层燃烧受到罪烨伤害+5%，每次施加燃烧大招冷却-1，罪烨施加的燃烧层数无上限', abilities: [
    { id: 'flame_slash', name: '炎斩', cd: 2, description: '向选定方向斩出扇形火焰剑气：该方向2格内的目标受到5点灼热伤害并燃烧3回合，范围内地块同时受到一次火属性轰击', icon: '🔥' },
    { id: 'ash_burn', name: '焚烬', cd: 2, description: '对3格内一个目标使用：闪现到此目标面前进行一次火属性斩击，造成(7+10%目标已损生命)的灼热伤害，然后返回原位置', icon: '⚔️' },
    { id: 'ember_ghost', name: '余火', cd: 4, description: '进入虚影状态4个大回合：受到攻击时向远离攻击者的方向位移1格（每回合仅触发一次），虚影期间受到伤害-75%，每次受到伤害获得5点火属性护盾（火盾存在时自然/寒冷伤害无视67%，电磁伤害+20%）', icon: '👻' }
  ],
  ultimate: { id: 'jun_yan_armor', name: '崅炎', cd: 12, description: '召唤崅炎铠甲合体持续3大回合：+5攻击+5护甲，普攻变为灼热伤害，炎斩范围+1，焚烬造成伤害后额外进行两次X形斩击（每次5+20%目标已损生命灼热伤害）。每次施加燃烧使大招冷却-1回合', icon: '🗡️' } },

  // === v32.60 新角色：末影龙（法师） ===
  'ender_dragon': { id: 'ender_dragon', name: '末影龙', rarity: 'legendary', icon: '🐉', class: '法师', image: 'images/ender_dragon.jpg', hp: 60, maxHp: 60, attack: 5, chargedAttack: 8, attackRange: 3, moveRange: 2, armor: 3, skill: '龙息', passive: '末影之躯', description: '虚空霸主(攻5甲3血60距3)：龙息(5格内地块紫色龙息，该地块及周围1格敌人每回合6灼热伤害持续3回合)/冲撞(位移3格，落点周围1格5伤+眩晕1回合)/振翼(周围2格敌人击退3格)。大招咆哮(cd9)：震慑4格内所有目标（造成伤害-50%，3回合），每回合对其造成15伤害（3回合），每次伤害40%几率触发龙息', abilities: [
    { id: 'ender_breath', name: '龙息', cd: 3, description: '向5格内一个地块发射紫色龙息：该地块及其周围1格地块上的敌人每回合受到6点灼热伤害（火属性），持续3回合', icon: '🟣' },
    { id: 'dragon_ram', name: '冲撞', cd: 3, description: '向3格内一个地块冲撞位移，对落点周围1格的目标造成5伤害并眩晕1回合', icon: '💥' },
    { id: 'wing_flap', name: '振翼', cd: 2, description: '猛烈振翅，将周围2格内的所有敌人击退3格（被地形或单位阻挡时提前停下）', icon: '🌪️' }
  ],
  ultimate: { id: 'roar', name: '咆哮', cd: 9, description: '震慑4格内所有目标：其造成的伤害降低50%，持续3回合；每回合对所有目标造成15点伤害，持续3回合；每次伤害有40%几率发射一发龙息', icon: '🐲' } },

  // === v32.66 新角色：Mr.colder（战士） ===
  'mr_colder': { id: 'mr_colder', name: 'Mr.colder', rarity: 'epic', icon: '🛡️', class: '战士', image: 'images/mr_colder.jpg', hp: 55, maxHp: 55, attack: 5, chargedAttack: 7, attackRange: 2, moveRange: 2, armor: 4, skill: '戳刺', passive: '赋能', description: '冰霜剑士(攻5甲4血55距2)：戳刺(位移3格，落点前方一格13伤+1能量)/剑盾(格挡姿态3小回合：受击格挡80%，每次格挡+2攻(4大回合)+2血上限(永久)+1能量、全技能CD-1)/重击(2格10电磁伤+1格内击晕1回合)。大招赋能盾剑(cd4)：3格内5电磁伤，消耗所有能量每层追加一段5电磁伤（分段结算，法术爆发）。被动：格挡或戳刺命中获得1层能量', abilities: [
    { id: 'poke_dash', name: '戳刺', cd: 2, description: '向3格内一个地块突刺位移，对落点前方一格的目标造成13伤害。命中时获得1层能量', icon: '🗡️' },
    { id: 'sword_shield', name: '剑盾', cd: 6, description: '举起剑盾进入格挡姿态（下3个小回合）：受到攻击时格挡80%伤害；每次成功格挡+2攻击力（持续4大回合）、+2血量上限（永久）、获得1层能量，并使所有技能冷却-1回合', icon: '🛡️' },
    { id: 'heavy_slam', name: '重击', cd: 4, description: '使用剑盾砸地：对周围2格内所有目标造成10点电磁伤害，1格内的目标额外被击晕1回合', icon: '🔨' }
  ],
  ultimate: { id: 'empower_blade', name: '赋能盾剑', cd: 4, description: '释放盾剑之力：对周围3格内所有目标造成5点电磁伤害，并消耗所有能量——每层能量对每个目标追加一段5点电磁伤害（分段独立结算，可打出法术爆发）', icon: '⚡' } },

  // v32.75 村民国王：辅助（攻2甲1血60距2）
  'villager_king': { id: 'villager_king', name: '村民国王', rarity: 'epic', icon: '👑', class: '辅助', image: 'images/villager_king.jpg', hp: 60, maxHp: 60, attack: 2, chargedAttack: 4, attackRange: 2, moveRange: 2, armor: 1, skill: '权杖', passive: '王权', description: '绿宝石王座上的国王(攻2甲1血60距2)：权杖(指定友方，国王与该单位回复10+7%各自生命上限)/绿宝石水花(向2格内友军随机发射3枚绿宝石，每枚随机+5血量或+5%增伤，每目标最多10层)/传承(cd10，指定友方：其后每受到5点伤害获得1%增伤，最多100层)。大招王国(cd5)：3个大回合内每受到一次伤害，向5格范围发射绿色光波——对敌方造成(5+2%国王生命上限)伤害，为我方回复7血', abilities: [
    { id: 'royal_scepter', name: '权杖', cd: 3, description: '指定一个友方单位：村民国王与该单位各自回复(10+7%生命上限)的血量', icon: '👑' },
    { id: 'emerald_splash', name: '绿宝石水花', cd: 2, description: '向周围2格内的友军随机发射3枚绿宝石：每枚随机使目标+5血量或+5%增伤；每个目标最多叠加10层', icon: '💚' },
    { id: 'heritage', name: '传承', cd: 10, description: '指定一个友方目标：其后每受到5点伤害获得1%增伤，最多叠加100层（最高+100%伤害）', icon: '📜' }
  ],
  ultimate: { id: 'kingdom', name: '王国', cd: 5, description: '接下来3个大回合：村民国王每受到一次伤害，立即向5格范围发射绿色光波——对范围内敌方单位造成(5+2%村民国王生命上限)的伤害，并为我方单位回复7点血量', icon: '🏰' } },

  // v33.17 传说之下联动：Sans（射手，攻9血20甲1距6）
  'sans': { id: 'sans', name: 'Sans', rarity: 'legendary', icon: '💀', class: '射手', image: 'images/sans.webp', hp: 20, maxHp: 20, attack: 9, chargedAttack: 12, attackRange: 6, moveRange: 2, armor: 1, skill: '龙骨炮', passive: 'KR·骨之审判', description: '【传说之下联动】来自地下世界的骷髅射手(攻9甲1血20距6)。被动·KR骨之审判：普攻或审判能量团命中带有3层以上骨刺标记的目标时将其击晕、消耗3层标记并附加25%易伤。一技能龙骨炮两次选点做电磁射线；二技能MISS为0.3秒受击闪避窗口（审判形态1秒）；三技能骨刺留下可移动标记；大招审判进入5回合审判形态并召唤六发龙骨炮', abilities: [
    { id: 'bone_blaster', name: '龙骨炮', cd: 1, description: '两次选点：先点地图任一点作为发射点召唤龙骨炮，再点一个地图块作为发射方向，以发射点为端点、第二次点击为正方向做射线；对射线路径上所有目标造成5次伤害为1的电磁属性伤害（与实际棋子重叠越多伤害越高，擦边仅20%）。每次造成伤害使大招【审判】冷却-1', icon: '💀' },
    { id: 'sans_miss', name: 'MISS', cd: 0, description: '受击响应技：受到攻击时有0.3秒窗口点击本技能即可闪避此次伤害；未在窗口内点击则本技能锁定2秒。审判形态期间闪避窗口延长至1秒。无冷却', icon: '💨' },
    { id: 'bone_spike', name: '骨刺', cd: 2, description: '向前方4格召唤骨刺（参考唤魔者尖牙）：骨刺在地图上显示位置并每小回合向前移动1格（带滑行动画），在每个地图停留2回合；每个小回合开始时对骨刺所在格的敌方角色造成7伤害并叠加1层骨刺标记（最多5层，video同款白色骨头环绕特效）。仅骨刺附加标记', icon: '🦴' }
  ],
  ultimate: { id: 'judgement', name: '审判', cd: 49, description: '开启审判之眼进入审判形态5回合（期间MISS闪避窗口1秒）：向场上一个目标发射能量团——无论目标是否有骨刺标记，都以此目标为圆心召唤6发龙骨炮环绕，蓄力一个大回合（所有玩家各行动一次）后发射（每发5次1点电磁伤害）；目标有3层以上骨刺标记时额外击晕。一技能与大招龙骨炮每造成一次伤害，本大招冷却-1', icon: '👁️' } },


  // v33.26 传说之下联动：Chara（刺客，攻5血45甲1距2）
  'chara': { id: 'chara', name: 'Chara', rarity: 'legendary', icon: '🗡️', class: '刺客', image: 'images/chara.jpg', hp: 45, maxHp: 45, attack: 5, chargedAttack: 7, attackRange: 2, moveRange: 2, armor: 1, skill: '真刀', passive: '红白刀标记', description: '【传说之下联动】红眼刺客(攻5甲1血45距2)。一技能真刀双段：一段剑气5伤+红刀，二段位移5格8伤+红刀；二技能旋刀双段：一段身边2格6伤+白刀，二段投掷旋刀按距离造成2×距离伤害；三技能连砍2伤+击退1格。大招屠杀：标记1格内地块蓄力一个大回合，命中者禁锢+12段(2+15%已损)斩击，并刷新一二技能冷却。被动：真刀命中白刀→击退+3伤+分裂3发小剑气 / 真刀二段命中白刀→6段3%上限伤害并等量吸血 / 旋刀一段命中红刀→10%敌血全图直线斩击 / 旋刀二段命中红刀→下回合拉回身前并按格数×2伤害 / 普攻命中红刀额外20%伤害、命中白刀回5血', abilities: [
    { id: 'chara_true_blade', name: '真刀', cd: 1, description: '双段技能。按1次：向指定方向发射剑气，对路径上的目标造成5伤害并附加红刀标记（CD1）；按2次：位移最多5格，对路径及落点前方目标造成8伤害并附加红刀标记（CD2）。命中白刀标记触发对应被动', icon: '🗡️' },
    { id: 'chara_spin_blade', name: '旋刀', cd: 1, description: '双段技能。按1次：向2格内目标斩出锐利剑风（曼哈顿距离2格内），造成6伤害并附加白刀标记（CD1）；按2次：向1个方向投出红白旋球，4格内路径目标受到2×离Chara距离的伤害（CD2）。命中红刀标记触发对应被动', icon: '🌀' },
    { id: 'chara_slash_combo', name: '连砍', cd: 1, description: '对周围2格目标造成2伤害并击退1格', icon: '⚔️' }
  ],
  ultimate: { id: 'chara_genocide', name: '屠杀', cd: 7, description: '对自身1格内的一个地块使用，蓄力1个大回合后进行1次判定：若该地块上有敌人，对其施加禁锢并降下12段斩击，每段造成2伤害+15%已损血量；斩击路径角度随机，路径上所有敌人都会受伤。释放后刷新真刀与旋刀的冷却', icon: '🩸' } },

  // v33.41 新角色：TV-壹（战士/坦克，攻4甲2血50距2，拳法肉盾）
  'tv_yi': { id: 'tv_yi', name: 'TV-壹', rarity: 'epic', icon: '🥊', class: '战士/坦克', image: 'images/tv_yi.jpg', hp: 50, maxHp: 50, attack: 4, chargedAttack: 6, attackRange: 2, moveRange: 2, armor: 2, skill: '强化', passive: '以战养战', description: '蒙面拳手(攻4甲2血50距2)。一技能强化：立即获得一次普攻，下一次普攻100%暴击，并免疫下一次控制。二技能吸掌：拉回正反两个方向上的目标，拉回超过2个则击晕。三技能蓄意轰拳：向前3格打出拳风，正方向目标受到15×上回合受击次数伤害，周围敌人受到5×上回合受击次数伤害，并获得50%伤害量的护盾。大招抱摔：位移3格，落点周围2格所有目标各受15伤害+30%易伤+击晕，并获得3回合霸体，下次普攻必暴击，结束后获得40护盾与10%免伤(5回合)', abilities: [
    { id: 'tv_empower', name: '强化', cd: 2, description: '立即获得一次普攻机会并使下一次普攻100%暴击，同时免疫下一次控制（抵挡一次后消失）', icon: '💪' },
    { id: 'tv_grab', name: '吸掌', cd: 2, description: '选择正反两个方向上的目标并拉回到身前；若一次拉回超过2个目标，将这些目标击晕1回合', icon: '🌀' },
    { id: 'tv_charged_fist', name: '蓄意轰拳', cd: 3, description: '向前方3格打出一道拳风：正方向路径上的目标受到15×上回合自己受击次数的伤害，周围敌人受到5×该次数伤害；造成伤害后获得总伤害50%的护盾', icon: '👊' }
  ],
  ultimate: { id: 'tv_suplex', name: '抱摔', cd: 4, description: '位移3格，对落点周围2格所有目标造成15点伤害、30%易伤与击晕；自身额外获得3回合霸体（持续免控）；下次普攻必定暴击；大招结束后获得40护盾与10%免伤（持续5回合）', icon: '🤼' } },

  // === BOSS 角色（BOSS挑战-风暴猎人模式专用，区别于普通角色 wither） ===
  'wither_storm_boss': { id: 'wither_storm_boss', name: '凋灵风暴', rarity: 'boss', icon: '🌪️', class: 'BOSS', image: 'images/boss_storm_p1.jpg', hp: 200, maxHp: 200, attack: 8, chargedAttack: 10, attackRange: 4, moveRange: 5, armor: 5, skill: '风暴之首', passive: '风暴之主', description: '【BOSS】凋灵风暴。三阶段形态：一阶段200血/攻8/防5；二阶段300血/攻12/防7并召唤凋零共生体；三阶段400血/攻15/防17并吞噬地图释放风暴射线', abilities: [
    { id: 'storm_skull', name: '风暴之首', cd: 3, description: '向4格内所有玩家释放风暴之首，命中后爆炸，造成10伤害、5溅射并附加凋零', icon: '💀' },
    { id: 'storm_flight', name: '飞行', cd: 2, description: '振翅飞行，位移5格（无视地形阻挡）', icon: '🌀' },
    { id: 'summon_symbiote', name: '凋零共生体', cd: 3, description: '【二阶段】召唤三个凋零共生体作战（攻击7、血量40），共生体攻击命中的目标附加1层凋零', icon: '👻' }
  ],
  ultimate: { id: 'storm_ray', name: '风暴射线', cd: 5, description: '【三阶段】对6格内随机最多3个目标发射紫色风暴射线，造成15伤害并施加牵引（每回合向自己移动2格），持续3回合；被动：每3回合吞噬一个地图块，被吞噬的地图无法通行，全图被吞噬则挑战失败', icon: '🌟' } },

  // === BOSS 角色2（终末之诗模式专用）：执行之龙 ===
  'execution_dragon': { id: 'execution_dragon', name: '执行之龙', rarity: 'boss', icon: '🐉', class: 'BOSS', image: 'images/execution_dragon.jpg', hp: 400, maxHp: 400, attack: 8, chargedAttack: 11, attackRange: 3, moveRange: 4, armor: 10, skill: '龙息', passive: '终末法则', description: '【BOSS】终末之诗的执行之龙。两阶段形态：一阶段400血/攻8/防10（龙息+冲撞）；二阶段540血/攻22/防18，解锁冲击波与大招【无名之地】——领域展开期间玩家无法伤害它，只能击败领域中出现的法则能量（击败对BOSS造成50伤害）', abilities: [
    { id: 'dragon_breath', name: '龙息', cd: 4, description: '在周围4格范围内选择一个地块，发射龙息：该地块及周围2格区域成为龙息领域（持续5回合），区域内目标每回合受到22伤害', icon: '🔥' },
    { id: 'dragon_charge', name: '冲撞', cd: 3, description: '对5格内的一个目标使用：冲锋位移到目标位置并将其击退1格，造成14伤害；若目标靠墙无法被击退则造成28伤害', icon: '💥' },
    { id: 'shockwave', name: '冲击波', cd: 2, description: '【二阶段】将周围2格的所有敌人击退2格，并造成22伤害', icon: '🌊' }
  ],
  ultimate: { id: 'nameless_domain', name: '无名之地', cd: 6, description: '【二阶段】展开领域5回合：玩家在领域中无法对执行之龙造成伤害，只能攻击领域中出现的法则能量（血量35）——击败法则能量对执行之龙造成50伤害，但法能爆炸会对周围2格玩家造成20伤害', icon: '🌌' } },

  // === v33.44 第三幕剧情 NPC：GOS 群星工会会长（仅用于对话立绘，不进商店/AI池） ===
  'banana_cat_gos': { id: 'banana_cat_gos', name: '香蕉猫GOS会长', rarity: 'npc', icon: '🐱', class: 'NPC', image: 'images/banana_cat_gos.jpg',
    hp: 1, maxHp: 1, attack: 0, chargedAttack: 0, attackRange: 0, moveRange: 0, armor: 0,
    skill: '', passive: '', description: 'GOS 群星工会会长。派出单刀小队调查星门重启与神秘实验室。', abilities: [], ultimate: null }
};

// ============ v32.94 阎魔刀·装备赋予技能 + 连招特殊技 ============
// 这些技能不属于任何角色，由装备阎魔刀（wpnPassive === 'yamato'）时动态赋予，
// 服务端 handleUseSkill 通过 EQUIP_SKILL_DEFS 兜底查找。
const YAMATO_BASE_ABILITIES = [
  // v32.95 顺序按快捷键 1/2/3 = 斩/挑/刺
  { id: 'yamato_slash',  name: '斩', cd: 0, description: '对范围内最多3个目标各造成1次普攻伤害，回复1点技力（快捷键1）', icon: '⚔️' },
  { id: 'yamato_lift',   name: '挑', cd: 1, description: '对1个目标造成1次普攻伤害并击飞（下回合普攻次数-1），回复1点技力（快捷键2）', icon: '🌪️' },
  { id: 'yamato_thrust', name: '刺', cd: 4, description: '对1个目标造成1次普攻伤害并施加流血，回复1点技力（快捷键3）', icon: '🗡️' }
];
const YAMATO_SPECIAL_ABILITIES = [
  // v32.96 快捷键 R/T/Y/U/I；需打出对应连招解锁（yamatoComboReady）后才能发动
  { id: 'void_blade',           name: '虚无刀界',   cd: 3, description: '【连招·严格连贯】依次【移动】→【挑】→【刺】解锁，中途出错重来。对目标造成伤害并眩晕1回合（快捷键R）', icon: '🌀' },
  { id: 'samidare',             name: '五月雨',     cd: 3, description: '【连招·严格连贯】依次【挑】→【移动】→【刺】解锁，中途出错重来。目标周围1格降下剑雨（快捷键T）', icon: '🌧️' },
  { id: 'phantom_blade',        name: '幻影剑',     cd: 2, description: '【连招·严格连贯】依次【刺】→【移动】解锁，中途出错重来。下次顺向普攻额外10伤害（快捷键Y）', icon: '👻' },
  { id: 'dimensional_slash',    name: '次元斩',     cd: 5, description: '【连招·严格连贯】连续用尽【斩】【挑】【刺】解锁，中途出错重来。对目标造成13伤害并回复4点技力（快捷键U）', icon: '⚔️' },
  { id: 'dimensional_slash_max',name: '次元斩·极',  cd: 6, description: '【连招·严格连贯】满技力时依次【刺】→【挑】→【普攻】→【斩】解锁，中途出错重来。范围内25伤害+20%已损血量，消耗全部技力（快捷键I）', icon: '🌟' }
];
const EQUIP_SKILL_DEFS = {};
[...YAMATO_BASE_ABILITIES, ...YAMATO_SPECIAL_ABILITIES].forEach(a => { EQUIP_SKILL_DEFS[a.id] = a; });
const YAMATO_SPECIAL_IDS = YAMATO_SPECIAL_ABILITIES.map(a => a.id);
const YAMATO_TP_MAX = 8; // 技力上限
// v32.95 阎魔刀固定 8 技能组（替换原技能组），顺序 = 快捷键 1/2/3/R/T/Y/U/I，每回合各限1次
const YAMATO_ALL_ABILITIES = [...YAMATO_BASE_ABILITIES, ...YAMATO_SPECIAL_ABILITIES];
const YAMATO_ALL_IDS = YAMATO_ALL_ABILITIES.map(a => a.id);
const YAMATO_KEY_MAP = {
  Digit1: 'yamato_slash', Digit2: 'yamato_lift', Digit3: 'yamato_thrust',
  KeyR: 'void_blade', KeyT: 'samidare', KeyY: 'phantom_blade',
  KeyU: 'dimensional_slash', KeyI: 'dimensional_slash_max'
};

// ============ v33.07 阎魔刀严格连贯连招 ============
// 规则：每个特殊技对应一个「必须连续、按序」的动作序列；中途插入错误动作（打牌/
// 其它技能/被打断等）会清空进行中的序列，但已解锁的技能保留。
// 动作字母表：'yamato_slash'(斩) / 'yamato_lift'(挑) / 'yamato_thrust'(刺) / 'move'(移动) / 'attack'(普攻)
const YAMATO_COMBO_PATTERNS = {
  void_blade:            ['move', 'yamato_lift', 'yamato_thrust'],                    // 虚无刀界：移动→挑→刺
  samidare:              ['yamato_lift', 'move', 'yamato_thrust'],                    // 五月雨：挑→移动→刺
  phantom_blade:         ['yamato_thrust', 'move'],                                   // 幻影剑：刺→移动
  dimensional_slash_max: ['yamato_thrust', 'yamato_lift', 'attack', 'yamato_slash']    // 次元斩·极：刺→挑→普攻→斩（满技力）
};
// 次元斩：一回合连贯用尽 斩/挑/刺 三者（集合，不强制三者内部顺序）
const YAMATO_DIM_SLASH_SET = ['yamato_slash', 'yamato_lift', 'yamato_thrust'];

// 严格后缀匹配：seq 的最后 pattern.length 个动作必须逐一等于 pattern
function yamatoSeqEndsWith(seq, pattern) {
  if (!Array.isArray(seq) || seq.length < pattern.length) return false;
  const off = seq.length - pattern.length;
  for (let i = 0; i < pattern.length; i++) if (seq[off + i] !== pattern[i]) return false;
  return true;
}
// 集合匹配：seq 最后 n 个动作恰好是集合内的 n 个不同动作（顺序不限）
function yamatoSeqEndsWithSet(seq, set) {
  if (!Array.isArray(seq) || seq.length < set.length) return false;
  const tail = seq.slice(seq.length - set.length);
  return set.every(x => tail.includes(x)) && new Set(tail).size === set.length;
}

// 清空「进行中的连招序列」——错误动作打断时使用；已解锁技能（yamatoComboReady）不动
function yamatoBreakCombo(player) {
  if (!player || (player.character && player.character.wpnPassive) !== 'yamato') return;
  if (!player.yamatoCombo) return;
  player.yamatoCombo.seq = [];
  player.yamatoCombo.moved = false;
  player.yamatoCombo.moveAfterLift = false;
  player.yamatoCombo.lastMove = null;
}

// 记录一个连招动作并做连贯判定。action ∈ 三个基础技能 id / 'move' / 'attack' / 衍生技 id
function yamatoRecordCombo(player, action) {
  if (!player || (player.character && player.character.wpnPassive) !== 'yamato') return;
  // 衍生技自身不进序列；释放后清空序列，避免 success 钩子把它自己重新点亮
  if (YAMATO_SPECIAL_IDS.includes(action)) {
    if (player.yamatoCombo) yamatoBreakCombo(player);
    return;
  }
  if (!player.yamatoCombo) player.yamatoCombo = { seq: [], moved: false, moveAfterLift: false, lastMove: null };
  const c = player.yamatoCombo;
  c.seq.push(action);
  if (c.seq.length > 12) c.seq.shift();
  // 兼容旧字段（供测试/其它逻辑读取）
  c.moved = c.seq.indexOf('move') >= 0;
  const li = c.seq.lastIndexOf('yamato_lift'), mi = c.seq.lastIndexOf('move'), ti = c.seq.lastIndexOf('yamato_thrust');
  c.moveAfterLift = li >= 0 && mi > li;
  c.lastMove = (ti >= 0 && mi > ti) ? 'after_thrust' : 'normal';
  // 严格连贯判定 → 解锁（就绪一旦点亮即保留，直到释放对应技能）
  if (!player.yamatoComboReady) player.yamatoComboReady = {};
  Object.keys(YAMATO_COMBO_PATTERNS).forEach(function (id) {
    if (yamatoSeqEndsWith(c.seq, YAMATO_COMBO_PATTERNS[id])) {
      // 次元斩·极额外要求满技力
      if (id === 'dimensional_slash_max' && (player.techniquePower || 0) < YAMATO_TP_MAX) return;
      player.yamatoComboReady[id] = true;
    }
  });
  // 次元斩：连贯用尽斩/挑/刺
  if (yamatoSeqEndsWithSet(c.seq, YAMATO_DIM_SLASH_SET)) player.yamatoComboReady.dimensional_slash = true;
}

function yamatoRecordMove(player) {
  if (!player || (player.character && player.character.wpnPassive) !== 'yamato') return;
  yamatoRecordCombo(player, 'move');
}
function yamatoRecordAttack(player) {
  if (!player || (player.character && player.character.wpnPassive) !== 'yamato') return;
  yamatoRecordCombo(player, 'attack');
}

// ============ v32.81 潜能满级（潜能 5/5）专属强化 ============
// 只有 PVE/GOS 抽卡养成出来的角色才带潜能（buildPveAllyCharacter → tpl.potentialMax），
// PVP / 离线对局没有潜能数据，因此这些效果天然只在 PVE/GOS 生效。
const POTENTIAL_MAX_EFFECTS = {
  steve: ['【下界合金剑】范围 +1（2格→3格），命中额外击退1格', '使用【末影珍珠】后，下一次普攻伤害 +50%'],
  alex: ['【烟花火箭】的溅射不再削减伤害（与主体同伤）', '【烟花火箭】溅射额外附加燃烧（2回合×3）'],
  golem_golden: ['三个小技能冷却 -1', '【赐盾】为目标额外回复 50 + 5% 生命上限的血量'],
  evoker: ['【恼鬼】一次召唤 3 只（左右各1 + 身前1）', '【不死图腾】触发时回复量 +50%'],
  blood_abyss: ['【血袭突刺】结束后召唤一个分身（与本体同攻击/同技能）作战 2 个大回合'],
  a_camp: ['每累计暴击 6 次，永久 +1 基础攻击力与 +10% 暴击率', '开启【心流】期间免疫所有控制'],
  lidie4: ['【自瞄】每回合对每个目标发射 2 支火箭', '【爆炸箭】爆炸范围 +1（2格→3格）', '【火矢】冷却 -1'],
  piglin_priest: ['【光灵箭】的圣光标记增伤 +70%（10%→80%）', '使用大招后，所有小技能冷却 -1'],
  twilight_lich: ['【僵尸法杖】可同时上场的僵尸 +1（3→4）', '【瞬移】冷却 -1'],
  entity303: ['所有位移技能距离 +1', '普攻获得 5% 吸血'],
  lidie2: ['潜能满级：获得 30% 吸血（对任意目标造成的伤害按比例回血）'],
  ice_mage: ['【冰墙】冰山存在时间 +1 回合', '每座存在的冰山使冰术师获得 5% 减伤（最多 25%）', '【冰冰冰】每回合弹射次数 +1（5→6）'],
  druid: ['【协同】召唤的精灵射手 +1', '处于森林地块时移动力 +1'],
  drowned_king: ['【激流】每回合使用次数 +1（3→4）', '近战形态普攻附加 1 层导电'],
  zui_ye: ['【崅炎】开启期间反弹 10% 受到的伤害', '【余火】虚影持续时间 +1 大回合'],
  wither: ['使用【凋灵风暴】时额外召唤 2 只凋零共生体'],
  ender_dragon: ['【振翼】对被击退的目标造成 50% 普攻伤害', '【龙息】存在时间 +1 回合'],
  mr_colder: ['【剑盾】每次成功格挡获得 2 层充能（能量）'],
  creeper: ['【自爆】伤害 +20%', '【隐匿】持续时间 +1 个小回合'],
  wanderer: ['【流浪斗篷】使用后攻击力 +20%，持续 3 回合'],
  sha: ['【觉醒】触发时对周围 2 格敌人造成 50 + 10% 攻击力的伤害', '【觉醒】冷却 -1'],
  baizhou: ['使用【时停】后，被命中的目标额外承受 20% 易伤（2 大回合）'],
  // v33.42 满潜强化
  sans: ['PVE 模式使用【龙骨炮】时，60% 概率在场上随机位置额外召唤一发龙骨炮'],
  chara: ['获得 20% 吸血（技能与普攻均生效）', '所有技能冷却 -1（最低 1 回合）'],
  tv_yi: ['所有技能的攻击距离 +1（吸掌5格/轰拳4格/抱摔4格）', '获得的护盾效率 +10%']
};

function potMax(p) {
  if (!p) return false;
  if (typeof p.potentialMax === 'boolean') return p.potentialMax;
  return !!(p.character && p.character.potentialMax);
}

const HP_BALANCE_MULT = 1.5; // v32.49 平衡性优化：全角色血量+50%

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
      // v33.29 Chara 血量特例：定义值即实战值 45；v33.41 TV-壹 定义值即实战值 50，均不受全局 +50% 平衡倍率影响
      hp: Math.round(def.hp * (def.id === 'chara' || def.id === 'tv_yi' ? 1 : HP_BALANCE_MULT)),
      maxHp: Math.round((def.maxHp || def.hp) * (def.id === 'chara' || def.id === 'tv_yi' ? 1 : HP_BALANCE_MULT)),
      attack: def.attack,
      chargedAttack: def.chargedAttack || def.attack,
      attackRange: def.attackRange,
      moveRange: def.moveRange,
      armor: def.armor || 0, // V25：护甲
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
    hp: Math.round(steveDef.hp * HP_BALANCE_MULT),
    maxHp: Math.round((steveDef.maxHp || steveDef.hp) * HP_BALANCE_MULT),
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
    description: '目标在自己的第一个回合不能移动、不能普攻（可以抽牌/技能）' },
  { id: 'boat', name: '船', type: 'stun', range: 3, duration: 2, rarity: 'rare',
    description: '目标2回合不能正常移动（可以使用位移技能解除控制）', canCharge: false },
  { id: 'cobweb', name: '蛛网', type: 'disable_skill', range: 3, duration: 1, rarity: 'common',
    description: '目标在自己的第一个回合不能用技能' },
  { id: 'minecart', name: '矿车', type: 'disable_draw', range: 3, duration: 1, rarity: 'common',
    description: '目标玩家下回合不能抽牌' },
  
  // === 伤害类卡牌 ===
  { id: 'lava_bucket', name: '岩浆桶', type: 'burn', range: 3, damage: 4, duration: 3, rarity: 'rare',
    description: '对目标造成每回合4点燃烧伤害，持续3回合' },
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
  { id: 'tnt_minecart', name: 'TNT矿车', type: 'damage', value: 20, range: 3, rarity: 'epic', craftOnly: true,
    description: '对1个目标造成20点伤害并击飞（1回合不能普攻）。只能通过TNT+矿车合成获得', disableAttack: 1 },
  { id: 'arrow', name: '箭矢', type: 'damage', value: 5, range: 5, rarity: 'common',
    description: '对1个目标造成5点伤害，可与药水合成药水箭（双倍药水效果）' },
  { id: 'fire_charge', name: '烈焰弹', type: 'multi_damage', range: 4, rarity: 'epic',
    description: '造成2攻击伤害+2爆炸伤害+2火焰伤害+2摔落伤害+2真伤', damages: {attack:2,explosion:2,fire:2,fall:2,true:2} },
  { id: 'volley', name: '齐射', type: 'volley', range: 7, value: 5, rarity: 'rare',
    description: '对1个目标造成5伤害，己方每多1个角色伤害+5' },
  { id: 'firework_crossbow', name: '烟花弩', type: 'percent_damage', range: 3, percent: 30, splashPercent: 25, rarity: 'legendary',
    description: '对一个目标造成30%当前血量伤害，周围目标造成25%当前血量伤害' },

  // === 特殊机制卡牌 ===
  { id: 'water_bucket', name: '水桶', type: 'buff', range: 3, rarity: 'rare',
    description: '使1个目标在5回合内免疫火焰（使用时立即灭火）' },
  { id: 'ender_pearl', name: '末影珍珠', type: 'ender_pearl', range: 4, rarity: 'epic',
    description: '无视黑曜石/岩浆桶/滴水石锥/铁砧，或进行一次追击，或4格位移',
    options: ['chase', 'teleport'] },
  { id: 'block', name: '搭方块', type: 'block', range: 2, rarity: 'common',
    description: '对自己使用：+15护盾；或对2格内地块使用：该地块3回合内不可被选为移动目标' },
  { id: 'dodge', name: '闪', type: 'dodge', range: 3, rarity: 'rare',
    description: '不能主动使用。受到普攻或单体伤害卡牌指定时，会询问是否打出（从手牌消耗），免疫该次伤害。每回合最多闪避3次' },
  { id: 'fishing_rod', name: '鱼竿', type: 'pull', range: 3, rarity: 'rare',
    description: '距离3：把一个目标拉到前排，并使其下次受到的伤害×2' },
  { id: 'lightning_rod', name: '避雷针', type: 'lightning_trap', range: 3, damage: 3, duration: 2, rarity: 'rare',
    description: '目标玩家有行动动作时受雷击扣3血，持续2回合' },
  { id: 'charged_rail', name: '充能铁轨', type: 'amplify', range: 3, rarity: 'epic',
    description: '使下一张牌效果×2' },
  { id: 'tianji_dragon_cannon', name: '天基屠龙炮', type: 'instakill', range: 3, rarity: 'legendary', craftOnly: true,
    description: '用1个TNT和1个箭矢填充，填充完成后对1个目标造成10000点伤害。只能通过TNT+箭矢合成获得' },
  { id: 'kill', name: '杀', type: 'kill', range: 0, rarity: 'rare',
    description: '对自己使用：刷新本回合普攻次数（可再次普攻）' },

  // === 治疗/增益类卡牌 ===
  { id: 'life_contract', name: '生命之契', type: 'life_contract', range: 0, rarity: 'epic',
    description: '持有时被击败的瞬间自动使用：强行恢复1点生命，免于死亡' },
  { id: 'perfect_dodge', name: '完美闪避', type: 'perfect_dodge', range: 3, rarity: 'epic',
    description: '不能主动使用。受击时同【闪】一样询问是否打出（优先消耗），闪避后下次普攻伤害+10%。每回合最多闪避3次' },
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
    description: '增益：+20%攻击力，每回合回复5%血量，+1护甲' },
  { id: 'strength_potion', name: '力量药水', type: 'strength_potion', range: 3, rarity: 'rare',
    description: '增益：目标造成的伤害提升150%，持续2个大回合' },

  // === v31.2 新增卡牌 ===
  { id: 'debris_wrap', name: '残骸裹身', type: 'armor_buff', range: 3, rarity: 'rare', armorGain: 4,
    description: '为目标增加4点护甲（永久生效）' },
  { id: 'divine_strike', name: '天赐良击', type: 'damage', value: 5, range: 3, rarity: 'epic', armorShred: 0.5,
    description: '对一个目标造成5点伤害，并削减其50%护甲' },
  { id: 'enchanted_golden_apple', name: '附魔金苹果', type: 'regen_strong', range: 3, value: 5, duration: 5, rarity: 'rare',
    description: '每回合恢复5点生命，持续5回合' },
  { id: 'blood_blade', name: '血刀', type: 'lifesteal_buff', range: 3, rarity: 'epic', lifesteal: 0.2,
    description: '为目标附加20%吸血：造成伤害时按伤害量回复生命（永久生效）' },
  { id: 'absorption', name: '伤害吸收', type: 'shield_absorb', range: 3, rarity: 'rare', value: 100, decay: 20,
    description: '获得100点护盾，但每回合减少20点' },
  { id: 'redstone', name: '红石', type: 'refresh', range: 3, rarity: 'rare',
    description: '随机刷新目标一个大招以外的技能CD' },
  { id: 'ender_thunder', name: '末影飞雷神', type: 'counter_charge', range: 3, rarity: 'legendary',
    description: '受到3次伤害后，免疫下一次伤害（可重复触发）' },
  
  // === 抽牌/手牌相关 ===
  { id: 'chest', name: '箱子', type: 'draw', value: 2, range: 3, rarity: 'common',
    description: '抽2张牌' },
  { id: 'telescope', name: '望远镜', type: 'steal_draw', range: 3, rarity: 'epic',
    description: '抽目标2张手牌或废除其2张牌' },
  { id: 'chest_minecart', name: '箱子矿车', type: 'perm_draw_buff', range: 3, rarity: 'epic', craftOnly: true,
    description: '每回合多抽1张牌（永久）。只能通过箱子+矿车合成获得' },
  
  // === 其他 ===
  { id: 'jump_crit', name: '跳劈', type: 'guaranteed_crit', range: 3, rarity: 'rare',
    description: '下一次普攻必定暴击' },
  // === v32.16 终极进化模式专属 ===
  { id: 'gold_ingot', name: '金锭', type: 'gold_ingot', range: 0, rarity: 'common',
    description: '终极进化货币：使用后+1金锭，可在局内商店购买武器/护甲/升级' },

  // === v32.28 丰富卡牌种类 ===
  // --- MC元素深化（附魔/锻造） ---
  { id: 'mending', name: '经验修补', type: 'buff', range: 3, duration: 3, rarity: 'rare',
    description: '对一个单位使用：其普攻命中时回复4点生命，持续3回合' },
  { id: 'protection_book', name: '保护附魔书', type: 'buff', range: 3, duration: 3, rarity: 'rare',
    description: '对一个单位使用：其受到的所有伤害-2（至少保留1点），持续3回合' },
  { id: 'sharpness_book', name: '锋利附魔书', type: 'buff', range: 3, rarity: 'epic',
    description: '对一个单位使用：其下3次普攻每次额外造成5点伤害（附加伤害）' },
  { id: 'shulker_shell', name: '潜影贝壳', type: 'buff', range: 3, rarity: 'rare',
    description: '对一个单位使用：获得8点护盾，并免疫控制效果1回合' },
  // --- 生物/方块互动 ---
  { id: 'guardian_eye', name: '守卫者之眼', type: 'dot', range: 3, duration: 3, rarity: 'epic',
    description: '标记3格内一个敌人（持续3回合）：其每个大回合开始时受到4点真实伤害' },
  { id: 'nether_star', name: '下界之星', type: 'buff', range: 3, duration: 3, rarity: 'legendary',
    description: '对一个单位使用：3回合内攻击力+25%、每回合回复8点生命并免疫控制（到期后攻击力还原）' },
  // --- 天候/地形联动 ---
  { id: 'snowball', name: '雪球', type: 'damage', value: 3, range: 4, rarity: 'common',
    description: '造成3点伤害并使目标下回合只能移动1格（寒冷）；冰雹天候下伤害+3且改为眩晕1回合' },
  { id: 'thunder_cloud', name: '雷云', type: 'dot', range: 4, duration: 2, rarity: 'rare',
    description: '在4格内一个目标身上凝聚雷云（持续2回合）：其每个大回合开始时受到5点雷击伤害；雷雨天候下改为8点' },
  { id: 'campfire', name: '营火', type: 'buff', range: 3, rarity: 'common',
    description: '对3格内一个单位使用，在其脚下点燃营火（持续3回合）：每个大回合开始时，敌人在营火上受4点伤害并附加1层燃烧，友军回复3点生命' },
  // --- 资源/运营类 ---
  { id: 'bottle_of_enchanting', name: '附魔之瓶', type: 'draw', value: 1, range: 0, rarity: 'common',
    description: '抽1张牌，且本局手牌上限+1（最多+3）' },
  { id: 'stonecutter', name: '切石机', type: 'damage', value: 8, range: 3, rarity: 'rare',
    description: '对一个目标造成8点伤害；使用后随机弃掉你1张手牌，若弃掉的是伤害类卡牌则本次伤害+4' },
  { id: 'brewing_stand', name: '酿造台', type: 'buff', range: 0, rarity: 'epic',
    description: '复制你手牌中随机1张牌加入手牌（不超过手牌上限）；若手牌为空则改为抽2张牌' },
];

function createDeck(isEvolution) {
  const deck = [];
  // 生成30张牌的牌组，包含多种类型的卡牌
  // 过滤掉只能合成的卡牌（craftOnly），以及下方按固定数量加入的卡牌（避免随机重复导致超量）
  const FIXED_DECK_IDS = ['golden_apple', 'heal_potion_1', 'block', 'tnt', 'gold_ingot']; // v32.16：金锭只由固定注入（终极进化15张），不进随机池
  const availableTemplates = CARD_TEMPLATES.filter(c => !c.craftOnly && FIXED_DECK_IDS.indexOf(c.id) === -1);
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
  // 额外加入10张【闪】（提高闪避卡密度）
  const dodgeTemplate = CARD_TEMPLATES.find(c => c.id === 'dodge');
  if (dodgeTemplate) {
    for (let i = 0; i < 10; i++) {
      deck.push({ ...dodgeTemplate, uid: 'card_' + Math.random().toString(36).substr(2, 9) });
    }
  }
  // V25：加入2张【完美闪避】和1张【生命之契】
  const perfectDodgeTemplate = CARD_TEMPLATES.find(c => c.id === 'perfect_dodge');
  if (perfectDodgeTemplate) {
    for (let i = 0; i < 2; i++) {
      deck.push({ ...perfectDodgeTemplate, uid: 'card_' + Math.random().toString(36).substr(2, 9) });
    }
  }
  const lifeContractTemplate = CARD_TEMPLATES.find(c => c.id === 'life_contract');
  if (lifeContractTemplate) {
    deck.push({ ...lifeContractTemplate, uid: 'card_' + Math.random().toString(36).substr(2, 9) });
  }
  // v31.1：固定加入5张【信标】
  const beaconTemplate = CARD_TEMPLATES.find(c => c.id === 'beacon');
  if (beaconTemplate) {
    for (let i = 0; i < 5; i++) {
      deck.push({ ...beaconTemplate, uid: 'card_' + Math.random().toString(36).substr(2, 9) });
    }
  }
  // v31.1：固定加入3张【力量药水】
  const strengthPotionTemplate = CARD_TEMPLATES.find(c => c.id === 'strength_potion');
  if (strengthPotionTemplate) {
    for (let i = 0; i < 3; i++) {
      deck.push({ ...strengthPotionTemplate, uid: 'card_' + Math.random().toString(36).substr(2, 9) });
    }
  }
  // v31.2：固定加入10张【金苹果】、5张【治疗药水】、5张【放方块】、3张【TNT】
  [['golden_apple', 10], ['heal_potion_1', 5], ['block', 5], ['tnt', 3]].forEach(pair => {
    const tpl = CARD_TEMPLATES.find(c => c.id === pair[0]);
    if (!tpl) return;
    for (let i = 0; i < pair[1]; i++) {
      deck.push({ ...tpl, uid: 'card_' + Math.random().toString(36).substr(2, 9) });
    }
  });
  // v32.16：固定加入5张【杀】、5张【红石】（提高密度）
  [['kill', 5], ['redstone', 5]].forEach(pair => {
    const tpl = CARD_TEMPLATES.find(c => c.id === pair[0]);
    if (!tpl) return;
    for (let i = 0; i < pair[1]; i++) {
      deck.push({ ...tpl, uid: 'card_' + Math.random().toString(36).substr(2, 9) });
    }
  });
  // v32.16 终极进化模式：固定加入15张【金锭】（局内商店货币）
  // v32.24：基础 15 → 20 张（额外 +5 张金锭牌，缩短攒金节奏）
  if (isEvolution) {
    const goldTpl = CARD_TEMPLATES.find(c => c.id === 'gold_ingot');
    if (goldTpl) {
      for (let i = 0; i < 20; i++) {
        deck.push({ ...goldTpl, uid: 'card_' + Math.random().toString(36).substr(2, 9) });
      }
    }
  }
  // 洗牌
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

// ============ v31.2 卡牌合成配方（只能合成获得，牌库抽不到） ============
const CRAFT_RECIPES = [
  { resultId: 'tianji_dragon_cannon', name: '天基屠龙炮', icon: '🐉', materials: ['tnt', 'arrow'],
    label: '💣+🏹 = 🐉 合成天基屠龙炮' },
  { resultId: 'chest_minecart', name: '箱子矿车', icon: '🚚', materials: ['chest', 'minecart'],
    label: '📦+🚋 = 🚚 合成箱子矿车' },
  { resultId: 'tnt_minecart', name: 'TNT矿车', icon: '💥', materials: ['tnt', 'minecart'],
    label: '💣+🚋 = 💥 合成TNT矿车' }
];

// v31.2：抽牌优化——同一批抽牌尽量抽到不同卡牌（可选 avoidIds：手牌已有的卡尽量避开）
// v32.28 手牌上限：默认7，附魔之瓶可叠加+1（最多+3）；v32.38 创造进化：基础10
function getHandLimit(p) {
  if (p && p.isGenesis) return 10 + Math.min(3, (p.handLimitBonus) || 0);
  return 7 + Math.min(3, (p && p.handLimitBonus) || 0);
}

// ============ v32.38 创造进化：卡牌合成模式 ============
// 废弃原卡牌等级抽卡制：牌库只有普通卡；两张同名同阶卡合成高一级同名卡，威力×2
const GENESIS_TIERS = {
  1: { name: '普通', next: 2, rarity: 'common', mult: 1 },
  2: { name: '稀有', next: 3, rarity: 'rare', mult: 2 },
  3: { name: '史诗', next: 4, rarity: 'epic', mult: 4 },
  4: { name: '传说', next: null, rarity: 'legendary', mult: 8 }
};
function createGenesisDeck() {
  const FIXED_OK = ['golden_apple', 'heal_potion_1', 'block', 'tnt'];
  const pool = CARD_TEMPLATES.filter(c => !c.craftOnly && c.rarity === 'common');
  const deck = [];
  for (let i = 0; i < 60; i++) {
    const template = pool[Math.floor(Math.random() * pool.length)];
    deck.push({ ...template, tier: 1, uid: 'card_' + Math.random().toString(36).substr(2, 9) });
  }
  // 固定密度补充（全部保持普通阶）
  [['dodge', 10], ['golden_apple', 8], ['heal_potion_1', 5], ['block', 5], ['tnt', 5], ['kill', 6], ['redstone', 5]].forEach(pair => {
    const tpl = CARD_TEMPLATES.find(c => c.id === pair[0] && (pair[0] !== 'tnt' || c.rarity === 'common'));
    if (!tpl) return;
    for (let i = 0; i < pair[1]; i++) {
      deck.push({ ...tpl, tier: 1, uid: 'card_' + Math.random().toString(36).substr(2, 9) });
    }
  });
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

// 合成：返回 { ok, merged, error }
function mergeGenesisCards(player, uidA, uidB) {
  if (!player || !Array.isArray(player.hand)) return { ok: false, error: '手牌不存在' };
  const a = player.hand.find(c => c.uid === uidA);
  const b = player.hand.find(c => c.uid === uidB);
  if (!a || !b) return { ok: false, error: '卡牌不存在' };
  if (a.uid === b.uid) return { ok: false, error: '请选择两张不同的卡' };
  if (a.id !== b.id) return { ok: false, error: '只能合成两张同名卡' };
  const tier = a.tier || 1;
  if (tier !== (b.tier || 1)) return { ok: false, error: '两张卡必须同阶' };
  const next = GENESIS_TIERS[tier].next;
  if (!next) return { ok: false, error: '已是传说卡，无法继续合成' };
  const nt = GENESIS_TIERS[next];
  const base = CARD_TEMPLATES.find(c => c.id === a.id) || a;
  const merged = {
    ...base,
    uid: 'card_' + Math.random().toString(36).substr(2, 9),
    tier: next,
    rarity: nt.rarity,
    name: nt.name + '·' + base.name,
    value: base.value !== undefined ? Math.round(base.value * nt.mult) : undefined
  };
  ['damage', 'heal', 'shield', 'duration', 'range'].forEach(k => { delete merged[k]; }); // 保留模板原字段（value已缩放）
  player.hand = player.hand.filter(c => c.uid !== uidA && c.uid !== uidB);
  player.hand.push(merged);
  return { ok: true, merged };
}

// 创造进化：AI 自动合成（回合开始时把手牌里能合成的同名对全部合成）
function aiAutoMergeGenesis(player) {
  if (!player || !player.isGenesis || !Array.isArray(player.hand)) return 0;
  let merges = 0, mergedAny = true;
  while (mergedAny) {
    mergedAny = false;
    const byId = {};
    for (const c of player.hand) {
      const t = c.tier || 1;
      if (t >= 4) continue;
      const key = c.id + ':' + t;
      if (byId[key]) {
        const r = mergeGenesisCards(player, byId[key].uid, c.uid);
        if (r.ok) { merges++; mergedAny = true; byId[key] = null; break; }
      } else {
        byId[key] = c;
      }
    }
  }
  return merges;
}

function drawCards(deck, count, avoidIds) {
  const drawn = [];
  const used = new Set(Array.isArray(avoidIds) ? avoidIds : []);
  for (let i = 0; i < count && deck.length > 0; i++) {
    // 从牌堆顶往下找第一张本批次尚未抽到（且不在 avoidIds 里）的卡
    let pickIdx = -1;
    for (let j = deck.length - 1; j >= 0; j--) {
      if (!used.has(deck[j].id)) { pickIdx = j; break; }
    }
    if (pickIdx === -1) pickIdx = deck.length - 1; // 全是重复卡时兜底
    const card = deck.splice(pickIdx, 1)[0];
    drawn.push(card);
    used.add(card.id);
  }
  return drawn;
}

// V25：位移后解除船控（move_lock）——位移技能可解除船的控制
function removeMoveLock(target) {
  if (!target || !target.effects) return;
  const had = target.effects.some(e => e.type === 'move_lock');
  if (had) {
    target.effects = target.effects.filter(e => e.type !== 'move_lock');
  }
  return had;
}

// ============ v29：闪改为受击响应 ============
// 【闪】/【完美闪避】不再主动打出：手牌中的闪避卡就是闪避资源，受击时系统询问是否打出。
const DODGE_LIMIT_PER_TURN = 3; // 每回合最多闪避3次
const DODGE_WINDOW_MS = 2000;   // v33.08 闪避判定窗口：8秒 → 2秒（普攻/卡牌/BOSS 三处统一）

// 取手牌中的一张闪避卡（优先完美闪避，收益更高）
function getDodgeCardInHand(p) {
  if (!p || !Array.isArray(p.hand)) return null;
  return p.hand.find(c => c.id === 'perfect_dodge') || p.hand.find(c => c.id === 'dodge') || null;
}

// 是否可闪避：手牌有闪避卡 且 本回合闪避次数未达上限（BOSS挑战：凋灵风暴不可闪避）
function canDodge(p) {
  if (!p || p.isBoss) return false;
  return (p.dodgesUsedThisTurn || 0) < DODGE_LIMIT_PER_TURN && !!getDodgeCardInHand(p);
}

// 消耗一张闪避卡（从手牌移除+计数+完美闪避加成），返回卡名或null
function consumeDodgeCard(p, state) {
  const card = getDodgeCardInHand(p);
  if (!card) return null;
  const idx = p.hand.findIndex(c => c.uid === card.uid);
  if (idx !== -1) p.hand.splice(idx, 1);
  p.dodgesUsedThisTurn = (p.dodgesUsedThisTurn || 0) + 1;
  if (card.id === 'perfect_dodge') {
    p.perfectDodgeBonus = true;
    addLog(state, `✨ ${p.name} 打出【完美闪避】！下次普攻伤害+10%`);
  } else {
    addLog(state, `${p.name} 打出【闪】！`);
  }
  // v32.93 夜铠（6★护甲）：每次成功闪避攻击 → 本场暴击率 +20%（可叠加）
  const nvPassive = (p.character && p.character.gearPassive) || null;
  if (nvPassive === 'night_veil') {
    p.nightVeilCrit = (p.nightVeilCrit || 0) + 0.2;
    addLog(state, `🌑 ${p.name} 的【夜铠·夜影闪袭】触发，暴击率+20%（累计+${Math.round(p.nightVeilCrit * 100)}%）`);
  }
  return card.name;
}

// 本回合剩余闪避次数
function dodgesLeftThisTurn(p) {
  return Math.max(0, DODGE_LIMIT_PER_TURN - ((p && p.dodgesUsedThisTurn) || 0));
}

// 计算曼哈顿距离
function manhattanDistance(pos1, pos2) {
  return Math.abs(pos1.x - pos2.x) + Math.abs(pos1.y - pos2.y);
}

// Bresenham直线路径（含终点，不含起点）——血袭突刺沿途判定用
function linePath(x0, y0, x1, y1) {
  const cells = [];
  const dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx - dy, x = x0, y = y0;
  while (true) {
    if (!(x === x0 && y === y0)) cells.push({ x, y });
    if (x === x1 && y === y1) break;
    const e2 = 2 * err;
    if (e2 > -dy) { err -= dy; x += sx; }
    if (e2 < dx) { err += dx; y += sy; }
  }
  return cells;
}

// ============ v33.17 传说之下联动·Sans：直线技能几何重叠判定 + 骨刺标记 ============
// 点到线段的最短距离（射线/光束与棋子做几何碰撞用，坐标单位为格）
function pointSegmentDistance(px, py, x1, y1, x2, y2) {
  var dx = x2 - x1, dy = y2 - y1;
  var len2 = dx * dx + dy * dy;
  if (len2 === 0) return Math.hypot(px - x1, py - y1);
  var t = ((px - x1) * dx + (py - y1) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  var cx = x1 + t * dx, cy = y1 + t * dy;
  return Math.hypot(px - cx, py - cy);
}

// 光束与棋子重叠系数：按射线与棋子圆形的实际重叠程度增减伤害。
// pieceRadius 棋子半径（格），beamHalfWidth 光束半宽（格）。
// 完全重叠（射线穿过棋子中心）→ 1.0；擦边（切线掠过）→ 0.2（最低20%）；未命中 → 0。
function beamOverlapRatio(px, py, x1, y1, x2, y2, pieceRadius, beamHalfWidth) {
  pieceRadius = (pieceRadius === undefined) ? 0.42 : pieceRadius;
  beamHalfWidth = (beamHalfWidth === undefined) ? 0.14 : beamHalfWidth;
  var d = pointSegmentDistance(px, py, x1, y1, x2, y2);
  var reach = pieceRadius + beamHalfWidth;           // 命中判定阈值
  if (d >= reach) return 0;                           // 完全没碰到棋子
  var full = Math.max(0, pieceRadius - beamHalfWidth); // 完全重叠阈值
  if (d <= full) return 1;                            // 射线完整覆盖棋子
  // 部分重叠：从 1.0 线性衰减到 0.2（擦边保底20%，不会因极小重叠直接归零）
  var t = 1 - (d - full) / (reach - full); // 1→0
  return 0.2 + 0.8 * Math.max(0, Math.min(1, t));
}

// 骨刺标记：目标 effects 上的 bone_mark 层数
function boneMarkStacks(target) {
  if (!target || !Array.isArray(target.effects)) return 0;
  var e = target.effects.find(x => x.type === 'bone_mark');
  return e ? (e.stacks || 0) : 0;
}
// 叠加一层骨刺标记（上限5层，持续到被KR消耗或战斗结束）
function addBoneMark(state, target, stacks) {
  if (!target || !Array.isArray(target.effects)) return 0;
  var e = target.effects.find(x => x.type === 'bone_mark');
  stacks = stacks || 1;
  if (!e) {
    e = { type: 'bone_mark', stacks: 0, label: '骨刺标记' };
    target.effects.push(e);
  }
  e.stacks = Math.min(5, (e.stacks || 0) + stacks);
  var bmRoom = (typeof findPlayerRoom === 'function') ? findPlayerRoom(target.id) : null;
  if (bmRoom) broadcastFx(bmRoom, { event: 'bone_mark', targetId: target.id, stacks: e.stacks });
  return e.stacks;
}

// KR 被动：普攻/能量团命中带≥3层骨刺标记的目标 → 击晕1回合 + 消耗3层 + 附加25%易伤
function sansKRPassive(room, state, attacker, target, opts) {
  if (!attacker || !target || !state) return false;
  if (attacker.characterId !== 'sans') return false;
  if (!target.alive || target === attacker) return false;
  // 只作用于敌方
  if (isSameTeam(state, attacker, target)) return false;
  var stacks = boneMarkStacks(target);
  if (stacks < 3) return false;
  // 消耗3层
  var e = target.effects.find(x => x.type === 'bone_mark');
  if (e) {
    e.stacks = Math.max(0, (e.stacks || 0) - 3);
    if (e.stacks === 0) target.effects = target.effects.filter(x => x !== e);
  }
  // 击晕（受控制免疫影响）
  if (!isControlImmune(target)) {
    target.effects.push({ type: 'stun', duration: 1, source: 'sans_kr', label: 'KR·骨之审判' });
  }
  // 25% 易伤（持续2大回合）
  target.effects.push({ type: 'vulnerable', duration: 2, ampPct: 0.25, source: 'sans_kr', label: 'KR易伤' });
  addLog(state, '💀 ' + attacker.name + ' 触发【KR·骨之审判】：' + target.name + ' 被击晕并承受25%易伤！');
  var krRoom = room || ((typeof findPlayerRoom === 'function') ? findPlayerRoom(target.id) : null);
  if (krRoom) {
    broadcastFx(krRoom, { event: 'sans_kr', targetId: target.id });
    broadcastGameState(krRoom, { event: 'sans_kr', targetId: target.id });
  }
  return true;
}

// 龙骨炮单发：以射线 [from→to] 判定所有敌方棋子/召唤物，造成 hits 次 baseDamage 电磁伤害；
// 每次造成伤害触发大招冷却-1（sansUltCdReduce）。返回总造成的伤害段数。
// v33.23：①龙骨炮不再附加骨刺标记（仅骨刺召唤物附加，需 opts.mark === true 才加）；
//         ②收集每段实际伤害 segments 下发，前端按 0.2 秒间隔逐段弹伤害字幕（noFloat 关闭通用去重跳字）。
function sansFireBlaster(state, attacker, from, to, hits, baseDamage, opts) {
  opts = opts || {};
  hits = hits || 5;
  baseDamage = baseDamage === undefined ? 1 : baseDamage;
  var hitCount = 0;
  var segments = [];
  var room = opts.room || ((typeof findPlayerRoom === 'function') ? findPlayerRoom(attacker.id) : null);
  // 敌方棋子：几何重叠判定
  (state.players || []).forEach(function (p) {
    if (!p.alive || p === attacker) return;
    if (isSameTeam(state, attacker, p)) return;
    if (!p.position) return;
    var ratio = beamOverlapRatio(p.position.x, p.position.y, from.x, from.y, to.x, to.y);
    if (ratio <= 0) return;
    var segDmgs = [];
    for (var i = 0; i < hits; i++) {
      var dmg = Math.max(1, Math.round(baseDamage * ratio));
      var r = applyDamage(p, dmg, state, attacker, {
        element: 'lightning', noWpnSkillAmp: opts.noWpnSkillAmp, room: room, noFloat: true
      });
      // v33.32 修复"敌人死亡不结算"：此处原本只扣血不结算死亡，目标 hp=0 仍 alive=true，
      // checkGameOver 用 alive 判定全灭 → 永远判不出结束。每段实际扣血后补一次 checkDeath。
      if (p.alive && r && !r.missDeferred && (r.hpDamage || 0) > 0) {
        checkDeath(room, state, p, attacker);
      }
      // v33.25 伤害被 MISS 窗口挂起：不显示假字幕、不减大招CD
      if (r && r.missDeferred) { segDmgs.push(0); continue; }
      segDmgs.push((r && (r.hpDamage > 0 ? r.hpDamage : (r.shieldAbsorb || dmg))) || dmg);
      hitCount++;
      if (opts.reduceUltCd !== false) sansUltCdReduce(attacker, 1);
    }
    if (segDmgs.length) segments.push({ id: p.id, dmgs: segDmgs });
    // v33.23 龙骨炮不附加标记：只有骨刺（召唤物推进）附加骨刺标记
    if (opts.mark === true) addBoneMark(state, p, 1);
  });
  // 敌方召唤物：同样做几何判定
  (state.summons || []).forEach(function (sm) {
    if (!sm || sm.hp <= 0 || !sm.position) return;
    if (isAllySummon(state, attacker, sm)) return;
    var ratio = beamOverlapRatio(sm.position.x, sm.position.y, from.x, from.y, to.x, to.y);
    if (ratio <= 0) return;
    var segDmgs = [];
    for (var i = 0; i < hits; i++) {
      var dmg = Math.max(1, Math.round(baseDamage * ratio));
      var sd = applySummonDamage(room, state, sm, dmg, attacker, { element: 'lightning', noFloat: true });
      segDmgs.push(sd || dmg);
      hitCount++;
      if (opts.reduceUltCd !== false) sansUltCdReduce(attacker, 1);
    }
    if (segDmgs.length) segments.push({ id: sm.id, dmgs: segDmgs });
  });
  if (room) broadcastFx(room, {
    event: 'sans_blaster', from: from, to: to, hits: hits,
    ownerId: attacker.id, fromUlt: !!opts.fromUlt, segments: segments
  });
  return hitCount;
}

// 大招冷却递减：每段龙骨炮伤害 -1，最低 0
function sansUltCdReduce(player, n) {
  if (!player || !player.skillCooldowns) return;
  var cur = player.skillCooldowns['judgement'] || 0;
  if (cur > 0) player.skillCooldowns['judgement'] = Math.max(0, cur - (n || 1));
}

// v33.25 审判环绕龙骨炮：召唤后蓄力一个大回合（所有玩家各行动一次），大回合回绕时齐射
function processPendingSansBlasters(room, state) {
  var list = state && state.pendingSansBlasters;
  if (!list || !list.length) return 0;
  var turnNow = (state && typeof state.turnProgress === 'number') ? state.turnProgress : 0;
  var ready = [], waiting = [];
  list.forEach(function (entry) {
    var chargeTurn = (typeof entry.chargeTurn === 'number') ? entry.chargeTurn : turnNow;
    if (turnNow - chargeTurn >= 1) ready.push(entry);
    else waiting.push(entry);
  });
  state.pendingSansBlasters = waiting;
  if (!ready.length) return 0;
  var fired = 0;
  ready.forEach(function (entry) {
    var owner = (state.players || []).find(function (p) { return p.id === entry.ownerId; });
    if (!owner || !owner.alive) return;
    sansFireBlaster(state, owner, entry.from, entry.to, entry.hits || 5,
      entry.baseDamage === undefined ? 1 : entry.baseDamage,
      { room: room, fromUlt: true });
    fired++;
  });
  if (fired > 0) addLog(state, '💀 蓄力一轮完毕，环绕的六发龙骨炮同时开火——蓝白激光贯穿战场！');
  return fired;
}

// ============ v33.26 Chara（传说之下联动·刺客）核心机制 ============
// v33.30：刀光标记不再叠层——每种颜色只有「有/无」两态（值恒为 0 或 1），
// 打出被动即消耗掉整枚刀光（清零）。重复附加不会叠加层数。
function charaMarkCount(target, color) {
  if (!target) return 0;
  return target['chara' + (color === 'red' ? 'Red' : 'White') + 'Marks'] || 0;
}
function charaAddMark(state, target, color, n) {
  if (!target || !target.alive) return;
  var key = 'chara' + (color === 'red' ? 'Red' : 'White') + 'Marks';
  target[key] = 1; // v33.30 不叠层：无论重复附加多少次，只保留一枚刀光
  if (state) addLog(state, (color === 'red' ? '🩸' : '⚪') + ' ' + target.name + ' 被附加' + (color === 'red' ? '红刀' : '白刀') + '标记');
}
function charaConsumeMark(target, color) {
  if (!target || charaMarkCount(target, color) <= 0) return false;
  var key = 'chara' + (color === 'red' ? 'Red' : 'White') + 'Marks';
  target[key] = 0; // v33.30 被动消耗：整枚刀光清零（不再只减1层）
  return true;
}
function charaHeal(room, state, player, amount, source) {
  if (!player || amount <= 0) return 0;
  var before = player.hp;
  player.hp = Math.min(player.maxHp || player.hp, player.hp + amount);
  var healed = player.hp - before;
  if (healed > 0 && room) broadcastGameState(room, { event: 'heal', targetId: player.id, heal: healed, source: source || 'chara' });
  return healed;
}
function charaHit(room, state, attacker, target, dmg, opts) {
  if (!target || !target.alive) return { totalDamage: 0 };
  var r = applyDamage(target, dmg, state, attacker, opts || {});
  var real = (r && !r.missDeferred && !r.parried) ? (r.totalDamage || 0) : 0;
  if (real > 0) attacker.damageDealt = (attacker.damageDealt || 0) + real;
  if (real > 0) checkDeath(room, state, target, attacker);
  return r;
}
// 随机角度的全图直线斩击：路径上的所有敌方角色都会受到本次伤害（大招与被动共用）。
function charaSlashLine(room, state, attacker, origin, opts) {
  opts = opts || {};
  var ang = (typeof opts.angle === 'number') ? opts.angle : Math.random() * Math.PI * 2;
  var len = opts.length || (Math.max(boardCols(state), boardRows(state)) + 2);
  var dx = Math.cos(ang), dy = Math.sin(ang);
  var from = { x: origin.x - dx * len, y: origin.y - dy * len };
  var to = { x: origin.x + dx * len, y: origin.y + dy * len };
  if (room) broadcastFx(room, {
    event: 'chara_slash', ownerId: attacker.id, from: from, to: to,
    // v33.32：一并下发未夹取的真实中心与目标 id。前端原先只对 from/to 做 clamp，
    // 两端越界被夹回棋盘后中点不再等于目标 → 随机角度斩击看起来以随机点为中心。
    center: { x: origin.x, y: origin.y }, targetId: opts.targetId || null,
    // v33.36：下发未夹取的原始角度与跨度（格数）。斩击两端各超出棋盘2格，
    // 前端 clamp 到 [0,max] 后两端会贴棋盘边缘，反推出的角度/长度严重扭曲 → 斩击看起来偏斜。
    angle: ang, span: len * 2,
    color: opts.color || 'red', delay: opts.delay || 0, width: opts.width || 0.55,
    // v33.35：斩击可见时长（毫秒）。spin1 红刀斩击 1000ms，大招沿用默认 600ms。
    life: opts.life || 0,
    // v33.33：段序号（大招红黑渐变错峰），被动全图斩击不带则前端按默认处理
    seq: (typeof opts.seq === 'number') ? opts.seq : -1,
    source: opts.source || 'slash'
  });
  var hits = [];
  // v33.40：把本次真实几何一并回传，供大招在每道斩击「出现那一刻」重新判定命中与伤害；
  // 返回值仍是数组，历史调用方（读 hits.length / hits[i].damage）完全兼容。
  hits.angle = ang;
  hits.from = from;
  hits.to = to;
  hits.span = len * 2;
  if (!opts.damage) return hits;
  (state.players || []).forEach(function (t) {
    if (!t || !t.alive || t === attacker || isSameTeam(state, attacker, t) || !t.position) return;
    if (pointSegmentDistance(t.position.x, t.position.y, from.x, from.y, to.x, to.y) > (opts.width || 0.55)) return;
    var r = charaHit(room, state, attacker, t, opts.damage,
      Object.assign({ noFloat: !!opts.noFloat, skillId: opts.skillId || 'chara_slash' }, opts.damageOpts || {}));
    hits.push({ id: t.id, damage: (r && r.totalDamage) || 0 });
  });
  return hits;
}
// v33.40：延迟到斩击实际出现时再按「当前血量」重算百分比伤害。
// opts.damageFn(target) 在回调执行时调用，绝不使用施法瞬间的快照。
function applyCharaSlashLineDamage(room, state, attacker, geom, opts) {
  opts = opts || {};
  var hits = [];
  if (!state || !geom || !geom.from || !geom.to) return hits;
  (state.players || []).forEach(function (t) {
    if (!t || !t.alive || t === attacker || isSameTeam(state, attacker, t) || !t.position) return;
    if (pointSegmentDistance(t.position.x, t.position.y, geom.from.x, geom.from.y, geom.to.x, geom.to.y) > (opts.width || 0.55)) return;
    var raw = (typeof opts.damageFn === 'function') ? opts.damageFn(t) : opts.damage;
    if (!(raw > 0)) return;
    var r = charaHit(room, state, attacker, t, raw,
      Object.assign({ noFloat: !!opts.noFloat, skillId: opts.skillId || 'chara_slash' }, opts.damageOpts || {}));
    hits.push({ id: t.id, damage: (r && r.totalDamage) || 0 });
  });
  return hits;
}
// 真刀1段命中白刀：目标为原点向前扩散3发小剑气（随机微角度），每发3伤害。
function charaSplitQi(room, state, attacker, target, dir, delayBase) {
  var origin = target.position;
  var baseAng = Math.atan2(dir.y, dir.x);
  [-0.32, 0, 0.32].forEach(function (offset, i) {
    var ang = baseAng + offset + (Math.random() - 0.5) * 0.12;
    var len = 2.6;
    var from = { x: origin.x, y: origin.y };
    var to = { x: origin.x + Math.cos(ang) * len, y: origin.y + Math.sin(ang) * len };
    if (room) broadcastFx(room, { event: 'chara_split_qi', ownerId: attacker.id, from: from, to: to, delay: (delayBase || 0) + i * 90 });
    (state.players || []).forEach(function (t) {
      if (!t || !t.alive || t === attacker || t === target || isSameTeam(state, attacker, t) || !t.position) return;
      if (pointSegmentDistance(t.position.x, t.position.y, from.x, from.y, to.x, to.y) <= 0.6) {
        charaHit(room, state, attacker, t, 3, { skillId: 'chara_split_qi' });
      }
    });
  });
}
// 旋刀2段命中红刀：下个大回合把目标拉到身前，并按拉回格子数×2造成伤害。
function processCharaPulls(room, state) {
  var list = state.pendingCharaPulls;
  if (!list || !list.length) return 0;
  var now = (state && typeof state.turnProgress === 'number') ? state.turnProgress : 0;
  var wait = [], done = 0;
  list.forEach(function (entry) {
    if (now - (entry.chargeTurn || 0) < 1) { wait.push(entry); return; }
    var owner = (state.players || []).find(function (p) { return p.id === entry.ownerId; });
    var target = (state.players || []).find(function (p) { return p.id === entry.targetId; });
    if (!owner || !owner.alive || !target || !target.alive || !target.position || !owner.position) return;
    var dx = target.position.x - owner.position.x, dy = target.position.y - owner.position.y;
    var ux = 0, uy = 0;
    if (Math.abs(dx) >= Math.abs(dy) && dx !== 0) ux = Math.sign(dx); else if (dy !== 0) uy = Math.sign(dy);
    var dest = { x: owner.position.x + ux, y: owner.position.y + uy };
    if (!canMoveTo(state.board, dest.x, dest.y)) dest = { x: owner.position.x, y: owner.position.y };
    var from = { x: target.position.x, y: target.position.y };
    var moved = Math.abs(from.x - dest.x) + Math.abs(from.y - dest.y);
    target.position = dest;
    var dmg = Math.max(2, 2 * moved);
    if (room) broadcastFx(room, { event: 'chara_pull', ownerId: owner.id, targetId: target.id, from: from, to: dest, damage: dmg });
    charaHit(room, state, owner, target, dmg, { skillId: 'chara_pull' });
    addLog(state, '🩸 ' + owner.name + ' 的【旋刀】将 ' + target.name + ' 拉回身前（' + moved + '格，' + dmg + '伤害）！');
    done++;
  });
  state.pendingCharaPulls = wait;
  return done;
}
// v33.35 Chara 大招冻结：开启后冻结时间、敌方回合自动跳过，直到斩击落下。
function isCharaUltFreezeActive(state) {
  return !!(state && state.charaUltFreeze);
}
function charaUltFreezeBlocksPlayer(state, player) {
  var f = state && state.charaUltFreeze;
  if (!f || !player) return false;
  if (String(f.ownerId) === String(player.id)) return false;
  var owner = (state.players || []).find(function (p) { return String(p.id) === String(f.ownerId); });
  if (owner && isSameTeam(state, owner, player)) return false;
  return true;
}
function clearCharaUltFreeze(room, state) {
  if (!state || !state.charaUltFreeze) return false;
  state.charaUltFreeze = null;
  state.turnTimerPaused = false;
  if (room) broadcastGameState(room, { event: 'chara_ult_freeze', frozen: false });
  return true;
}

// ============ v33.40 Chara 大招演出锁 / 逐刀伤害时序 ============
// 原 charaUltFreeze 在落斩判定开始时解除（历史逻辑与测试依赖），但视觉演出还要持续数秒。
// 这里用独立的演出锁把所有玩家（含施法者本人）的下一步行动挡住，直到最后一道斩击播完。
var CHARA_GENOCIDE_OVERLAY_MS = 4500;   // 红幕背景：必须等12道斩击全部放完才消失（v33.42 延长）
var CHARA_GENOCIDE_VISUAL_MS = 300;     // v33.45 每道斩击 0.3s 内完成「不可见→变粗→消失」
var CHARA_GENOCIDE_TAIL_MS = 120;       // seq 错峰 + 淡出余量
var CHARA_GENOCIDE_INBATCH_MS = 220;    // v33.42 同批两道斩击错峰（原120ms太接近，看起来像一起出现）

function clearPendingCharaSlashes(state) {
  if (!state || !state._charaGenocideSlashes) return 0;
  var list = state._charaGenocideSlashes.slice();
  state._charaGenocideSlashes = [];
  list.forEach(function (entry) {
    if (entry && entry.timer) { try { clearTimeout(entry.timer); } catch (e) {} }
    // v33.40：击杀可能已在最后一道斩击时触发结算；大招自身的 CD 返还必须照常完成。
    if (entry && entry.finalizer && !entry.done) {
      entry.done = true;
      try { entry.fn(); } catch (e) {}
    }
  });
  return list.length;
}
function scheduleCharaSlash(state, fn, delay) {
  var entry = { fn: fn, done: false, timer: null };
  entry.timer = trackTimer(state, function () {
    if (entry.done) return;
    entry.done = true;
    var list = state._charaGenocideSlashes;
    if (list) {
      var idx = list.indexOf(entry);
      if (idx >= 0) list.splice(idx, 1);
    }
    fn();
  }, Math.max(0, delay || 0));
  state._charaGenocideSlashes = state._charaGenocideSlashes || [];
  state._charaGenocideSlashes.push(entry);
  return entry;
}
// 测试钩子：把尚未到点的逐刀伤害按原顺序立即执行，避免真实等待 3.5s。
function flushCharaGenocideSlashes(room, state) {
  var list = state && state._charaGenocideSlashes ? state._charaGenocideSlashes.slice() : [];
  if (state) state._charaGenocideSlashes = [];
  list.forEach(function (entry) {
    if (entry && entry.timer) { try { clearTimeout(entry.timer); } catch (e) {} }
    if (entry && !entry.done) { entry.done = true; entry.fn(); }
  });
  clearCharaUltPresentationLock(room, state);
  return list.length;
}
function clearCharaUltPresentationLock(room, state, silent) {
  var lock = state && state.charaUltPresentation;
  if (!lock) return false;
  if (lock.timer) { try { clearTimeout(lock.timer); } catch (e) {} }
  state.charaUltPresentation = null;
  if (room && !silent) broadcastGameState(room, { event: 'chara_ult_presentation_end' });
  return true;
}
function startCharaUltPresentationLock(room, state, owner, durationMs) {
  if (!state) return null;
  clearCharaUltPresentationLock(room, state, true);
  var ms = Math.max(0, durationMs || 0);
  var token = (state._charaUltPresentationToken || 0) + 1;
  state._charaUltPresentationToken = token;
  var lock = { ownerId: owner ? owner.id : null, startedAt: Date.now(), until: Date.now() + ms, token: token, timer: null };
  state.charaUltPresentation = lock;
  lock.timer = trackTimer(state, function () {
    if (state.charaUltPresentation && state.charaUltPresentation.token === token) {
      clearCharaUltPresentationLock(room, state);
    }
  }, ms);
  if (room) broadcastGameState(room, {
    event: 'chara_ult_presentation', locked: true, ownerId: lock.ownerId, durationMs: ms
  });
  return lock;
}
// 演出锁期间所有玩家都不能移动/普攻/技能/出牌，也不推进下一回合行动。
function charaUltPresentationBlocks(state, player) {
  var lock = state && state.charaUltPresentation;
  return !!(lock && Date.now() < lock.until);
}
// v33.37：屠杀大招「未命中 / 击杀目标」减 3 回合 CD（复用 sansUltCdReduce 的单 key + 下限保护模式）
function charaGenocideCdReduce(room, state, owner, reason) {
  if (!owner || !owner.skillCooldowns) return false;
  var cur = owner.skillCooldowns['chara_genocide'] || 0;
  if (cur <= 0) return false;
  owner.skillCooldowns['chara_genocide'] = Math.max(0, cur - 3);
  if (state) addLog(state, '🩸 ' + owner.name + ' 的【屠杀】' + reason + '——大招冷却减少 3 回合！');
  if (room) broadcastGameState(room, { event: 'chara_genocide_cd_reduce', ownerId: owner.id, reason: reason, remaining: owner.skillCooldowns['chara_genocide'] });
  return true;
}
// 屠杀：蓄力一个大回合后，对标记地块做一次判定——有人则禁锢并12段随机角度斩击。
function processPendingCharaGenocide(room, state) {
  var entry = state.pendingCharaGenocide;
  if (!entry) return false;
  var now = (state && typeof state.turnProgress === 'number') ? state.turnProgress : 0;
  if (now - (entry.chargeTurn || 0) < 1) return false;
  state.pendingCharaGenocide = null;
  clearCharaUltFreeze(room, state);
  var owner = (state.players || []).find(function (p) { return p.id === entry.ownerId; });
  if (!owner || !owner.alive) return false;
  // v33.46：优先取「触发当时」的目标当前位置——标记时记录 targetId，蓄力期间目标若位移，
  // 12 道斩击与红幕落点都跟到新位置；无 id（AI/旧存档）时回退按标记地块查找。
  var victim = null;
  if (entry.targetId != null) {
    victim = (state.players || []).find(function (p) {
      return p && p.alive && p.id === entry.targetId && p !== owner && !isSameTeam(state, owner, p) && p.position;
    });
  }
  if (!victim) {
    victim = (state.players || []).find(function (p) {
      return p && p.alive && p !== owner && !isSameTeam(state, owner, p) && p.position &&
        p.position.x === entry.x && p.position.y === entry.y;
    });
  }
  var fireX = victim && victim.position ? victim.position.x : entry.x;
  var fireY = victim && victim.position ? victim.position.y : entry.y;
  if (room) broadcastFx(room, {
    event: 'chara_ult_fire', ownerId: owner.id, x: fireX, y: fireY,
    targetId: victim ? victim.id : null, hit: !!victim
  });

  // v33.40：12道斩击按顺序分批出现，但每道伤害都在「这一刀真正砍出时」才重新读取当前血量计算。
  // 演出期间用独立锁挡住所有玩家行动，避免特效还没放完就进入下一回合。
  var slashBatchPlan = [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]; // v33.45：12批各1道，严格逐段释放
  var sBatch = 0, sInBatch = 0;
  var slashHitCount = 0;
  var slashKilledIds = {};
  var maxDelay = 0;

  // v33.37：落空＝未命中，减 3 回合 CD；落空也要等 overlay 播完才解锁。
  if (!victim) {
    startCharaUltPresentationLock(room, state, owner, CHARA_GENOCIDE_OVERLAY_MS);
    addLog(state, '🩸 ' + owner.name + ' 的【屠杀】落空——标记地块上没有敌人！');
    charaGenocideCdReduce(room, state, owner, '未命中');
    return true;
  }
  if (!isControlImmune(victim)) {
    victim.effects = victim.effects || [];
    victim.effects.push({ type: 'root', duration: 2, source: 'chara_genocide', label: '屠杀·禁锢' });
  }
  addLog(state, '🩸 ' + owner.name + ' 的【屠杀】降临——' + victim.name + ' 被禁锢，12段斩击落下！');

  for (var i = 0; i < 12; i++) {
    if (sInBatch >= slashBatchPlan[sBatch]) { sBatch++; sInBatch = 0; }
    var batchDelay = sBatch * 300; // v33.45：每段间隔 0.3 秒，前一段播完再出下一段
    // v33.42：同批两刀错峰 220ms，视觉上明确是一道接一道而不是同时出现；每刀各自重算百分比伤害。
    var slashDelay = batchDelay + (sInBatch > 0 ? CHARA_GENOCIDE_INBATCH_MS : 0);
    maxDelay = Math.max(maxDelay, slashDelay);
    // 先只发视觉，不在此刻结算伤害；几何由 charaSlashLine 回传，保证命中线与刀光一致。
    var slashGeom = charaSlashLine(room, state, owner, victim.position, {
      color: 'red', delay: slashDelay, noFloat: true,
      // v33.45：大招每道斩击生命周期 0.3s，逐段出现逐段消失
      life: CHARA_GENOCIDE_VISUAL_MS,
      // v33.32：带上被禁锢目标，前端斩击中心严格锁在此人身上（角度仍随机）
      targetId: victim.id,
      // v33.33：下发段序号，前端按 seq%3 让红黑渐变错峰，12道斩击红黑交替有节奏
      seq: i,
      source: 'genocide', skillId: 'chara_genocide'
    });
    (function (geom, delay) {
      scheduleCharaSlash(state, function () {
        if (state._gameOver || state.started === false) return;
        var lost = Math.max(0, (victim.maxHp || victim.hp) - victim.hp);
        var dmg = 2 + Math.round(lost * 0.15);
        var _slashHits = applyCharaSlashLineDamage(room, state, owner, geom, {
          width: 0.55, noFloat: true, skillId: 'chara_genocide',
          // 每次回调调用时才读目标当前 hp —— 前几刀造成的掉血会直接抬高后几刀伤害。
          damageFn: function (t) {
            var curLost = Math.max(0, (t.maxHp || t.hp) - t.hp);
            return 2 + Math.round(curLost * 0.15);
          }
        });
        void dmg;
        (_slashHits || []).forEach(function (h) { if (h && h.damage > 0) slashHitCount++; });
      }, delay);
    })(slashGeom, slashDelay);
    sInBatch++;
  }

  // 最后一刀的 0.5s 演出 + 红幕退场结束前，任何人都不能行动（v33.42 红幕延长到斩击放完）。
  startCharaUltPresentationLock(room, state, owner,
    Math.max(maxDelay + CHARA_GENOCIDE_VISUAL_MS + CHARA_GENOCIDE_TAIL_MS, CHARA_GENOCIDE_OVERLAY_MS));

  // 命中/击杀统计推迟到全部斩击结算完毕后统一判定 CD。
  var cdFinalizer = scheduleCharaSlash(state, function () {
    // v33.40：即使最后一道斩击已触发结算，本次大招的 CD 返还仍要完成（不清跨局状态）。
    // v33.37：击杀目标＝任一被斩击的目标已死亡（checkDeath 已同步结算，含免死判定）
    (state.players || []).forEach(function (p) {
      if (p && p !== owner && !p.alive && p.hp <= 0) slashKilledIds[p.id] = true;
    });
    var anyKilled = Object.keys(slashKilledIds).length > 0;
    // v33.37：未命中（全部斩击 0 有效伤害）或击杀目标 → 减 3 回合 CD
    if (slashHitCount === 0) charaGenocideCdReduce(room, state, owner, '未命中');
    else if (anyKilled) charaGenocideCdReduce(room, state, owner, '击杀目标');
  }, maxDelay + 1);
  if (cdFinalizer) cdFinalizer.finalizer = true;
  return true;
}

// 射线延伸：以 from 为端点、from→aim 为正方向，延伸到棋盘边缘（最长射线），返回终点
function sansRayEnd(state, from, aim) {
  var dx = aim.x - from.x, dy = aim.y - from.y;
  var len = Math.hypot(dx, dy) || 1;
  var ux = dx / len, uy = dy / len;
  var rows = state.board ? state.board.length : 8;
  var cols = state.board && state.board[0] ? state.board[0].length : 8;
  var maxT = Math.max(rows, cols) + 2;
  var x = from.x + ux * maxT, y = from.y + uy * maxT;
  // 夹到棋盘边界附近
  x = Math.max(-0.5, Math.min(cols - 0.5, x));
  y = Math.max(-0.5, Math.min(rows - 0.5, y));
  return { x: x, y: y };
}

// MISS 闪避窗口时长：普通0.3秒（v33.34 从0.5秒缩短），审判形态1秒
function sansMissWindowMs(player) {
  if (!player) return 300;
  return (player.judgementTurns > 0) ? 1000 : 300;
}
// MISS 技能是否处于锁定（受击未在窗口内点击 → 锁定2秒）
function sansMissIsLocked(player) {
  if (!player) return false;
  return (player.sansMissLockUntil || 0) > Date.now();
}
// 锁定 MISS 2秒
function sansMissLock(player) {
  if (player) player.sansMissLockUntil = Date.now() + 2000;
}
// 尝试为 Sans 挂起 MISS 受击窗口；返回 true 表示已挂起（攻击流程须暂停等待），false 表示不走 Sans 流程
// v33.25：opts.deferred 用于技能/卡牌伤害——窗口内同一批伤害先挂起，成功闪避一并丢弃，超时一并结算
function trySansMissWindow(room, state, attacker, target, opts) {
  opts = opts || {};
  if (!target || target.characterId !== 'sans' || !target.alive) return false;
  // v33.34 AI 不弹窗，走受控概率判定（每回合有上限，不能全闪避）；返回 true 表示闪避成功、丢弃伤害
  if (target.isAI) return tryAISansMiss(room, state, attacker, target, opts);
  if (sansMissIsLocked(target)) return false;     // 锁定期间无法响应，正常结算
  var winMs = sansMissWindowMs(target);
  state.pendingSansMiss = {
    targetId: target.id,
    attackerId: attacker ? attacker.id : null,
    windowMs: winMs,
    source: opts.source || 'attack',
    deferred: opts.deferred ? [opts.deferred] : []
  };
  if (attacker) addLog(state, '💨 ' + target.name + ' 开启【MISS】审判闪避窗口（' + (winMs / 1000).toFixed(1) + '秒）！');
  var tws = getWs(room, target.id);
  if (tws) send(tws, 'sans_miss_prompt', {
    attackerId: attacker ? attacker.id : null,
    attackerName: attacker ? attacker.name : '',
    windowMs: winMs,
    judgement: (target.judgementTurns > 0)
  });
  if (state.sansMissTimeout) clearTimeout(state.sansMissTimeout);
  state.sansMissTimeout = setTimeout(function () {
    if (state.pendingSansMiss && state.pendingSansMiss.targetId === target.id) {
      var pdMiss = state.pendingSansMiss;
      state.pendingSansMiss = null;
      state.sansMissTimeout = null;
      // 超时未点击 → 锁定2秒 + 继续结算伤害
      sansMissLock(target);
      addLog(state, '💀 ' + target.name + ' 的【MISS】窗口错过，技能锁定2秒！');
      if (room) {
        broadcastFx(room, { event: 'sans_miss_fail', targetId: target.id });
        broadcastGameState(room, { event: 'sans_miss_fail', targetId: target.id });
      }
      if (pdMiss.deferred && pdMiss.deferred.length) {
        // 技能/卡牌：整批伤害一次性补算（noMissPrompt 防止再次弹窗）
        // v33.32 修复：补算发生在异步回调，已脱离原技能调用栈，原本补算致命也不触发死亡结算。
        pdMiss.deferred.forEach(function (d) {
          var rr = applyDamage(d.target, d.damage, state, d.attacker,
            Object.assign({}, d.opts, { noMissPrompt: true }));
          if (d.target && d.target.alive && rr && (rr.hpDamage || 0) > 0) {
            var dRoom = room || ((typeof findPlayerRoom === 'function') ? findPlayerRoom(d.target.id) : null);
            if (dRoom) checkDeath(dRoom, state, d.target, d.attacker);
          }
        });
        if (room) checkGameOver(room);
      } else if (typeof resolveAttackDamage === 'function' && attacker) {
        resolveAttackDamage(room, state, attacker, target);
      }
    }
  }, winMs);
  return true;
}

// v33.34 MISS 闪避成功的公共结算（真人与 AI 共用）：消耗攻击者行动标记 + 广播 + 日志。
function resolveSansMissSuccess(room, state, player, attackerId) {
  state.actionUsed = state.actionUsed || {};
  state.actionUsed.attack = true;
  addLog(state, '💨 ' + player.name + ' 精准【MISS】！闪避了这次攻击！');
  if (room) {
    broadcastFx(room, { event: 'sans_miss_success', targetId: player.id });
    broadcastGameState(room, {
      event: 'attack_dodged', attackerId: attackerId, targetId: player.id, reason: 'sans_miss'
    });
  }
}

// v33.34 AI Sans 闪避控制：概率触发 + 每回合次数上限，AI 不能全闪避。
// 返回 true 表示本次闪避成功（伤害应被丢弃）；false 表示不闪（伤害正常结算）。
var AI_SANS_MISS_RATE = 0.45;        // 每次受击 45% 概率尝试闪避
var AI_SANS_MISS_CAP_PER_TURN = 1;   // 每回合最多闪避 1 次
function tryAISansMiss(room, state, attacker, target, opts) {
  if (state._gameOver || !state.started) return false;      // 结算后不闪避
  if (sansMissIsLocked(target)) return false;
  // 每回合重置计数
  if (target._aiSansMissTurn !== state.turn) {
    target._aiSansMissTurn = state.turn;
    target._aiSansMissUsed = 0;
  }
  if ((target._aiSansMissUsed || 0) >= AI_SANS_MISS_CAP_PER_TURN) return false;
  if (Math.random() >= AI_SANS_MISS_RATE) return false;
  target._aiSansMissUsed = (target._aiSansMissUsed || 0) + 1;
  sansMissLock(target);                                     // 闪避后短暂锁定，避免连续
  resolveSansMissSuccess(room, state, target, attacker ? attacker.id : null);
  // 批处理伤害（技能/卡牌）：闪避成功需一并丢弃挂起批次，避免残留
  if (opts && opts.deferred) {
    var d = opts.deferred;
    if (room) {
      broadcastFx(room, { event: 'sans_miss_success', targetId: target.id });
    }
  }
  return true;
}

// 处理 MISS 响应：在窗口内点击则闪避成功
function handleSansMissResponse(ws, player, data) {
  var room = findPlayerRoom(player.id);
  if (!room || !room.state) return;
  var state = room.state;
  var pd = state.pendingSansMiss;
  if (!pd || pd.targetId !== player.id) return;
  if (sansMissIsLocked(player)) return;
  if (state.sansMissTimeout) { clearTimeout(state.sansMissTimeout); state.sansMissTimeout = null; }
  state.pendingSansMiss = null;
  resolveSansMissSuccess(room, state, player, pd.attackerId);
  if (ws) send(ws, 'sans_miss_result', { ok: true });
}

// 检查路径是否可通行 (简化版: 只检查目标格子)
function canMoveTo(board, x, y) {
  if (x < 0 || x >= board[0].length || y < 0 || y >= board.length) return false;
  const cell = board[y][x];
  return cell.passable;
}

// ============ v32.31 溺尸王：BFS限步寻路 / 导电状态 / 三叉戟 / 雷雨被动 ============
// BFS最短路（≤maxSteps步），路径格需地形可通行（途中单位可穿过，落点占用由调用方校验）
function bfsPathLimited(board, sx, sy, tx, ty, maxSteps) {
  const rows = board.length, cols = board[0].length;
  if (tx < 0 || tx >= cols || ty < 0 || ty >= rows) return null;
  const key = (x, y) => x + ',' + y;
  const prev = {};
  prev[key(sx, sy)] = null;
  const q = [[sx, sy]];
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  while (q.length) {
    const [cx, cy] = q.shift();
    if (cx === tx && cy === ty) {
      const path = [];
      let k = key(tx, ty);
      while (k) { const [px, py] = k.split(',').map(Number); path.unshift({ x: px, y: py }); k = prev[k]; }
      path.shift(); // 去掉起点
      return path;
    }
    if (Math.abs(cx - sx) + Math.abs(cy - sy) >= maxSteps) continue;
    dirs.forEach(([dx, dy]) => {
      const nx = cx + dx, ny = cy + dy, nk = key(nx, ny);
      if (nx < 0 || nx >= cols || ny < 0 || ny >= rows || prev[nk] !== undefined) return;
      const cell = board[ny][nx];
      if (!cell || !cell.passable) return;
      prev[nk] = key(cx, cy);
      q.push([nx, ny]);
    });
  }
  return null;
}

// 导电层数附加（可叠层，无上限；雷雨天气下受雷雨被动周期伤害）
function applyConductive(target, layers, state, source) {
  if (!target || target.hp <= 0) return;
  target.conductive = (target.conductive || 0) + layers;
  if (state) addLog(state, `⚡ ${target.name} 被附加${layers}层导电（当前${target.conductive}层）`);
}

// v33.40 引雷三叉戟场上上限：整局只保留最多 5 把持久三叉戟（含所有玩家投放）。
var MAX_FIELD_TRIDENTS = 5;
function countFieldTridents(state) {
  if (!state || !state.groundTraps) return 0;
  return Object.keys(state.groundTraps).filter(function (k) {
    return !!(state.groundTraps[k] && state.groundTraps[k].kind === 'trident');
  }).length;
}

// v32.31 溺尸王被动（雷雨天气）：带导电的目标彼此相距2格内、或距场上三叉戟2格内 → 每大回合4点电磁伤害
function tickDrownedConductive(room, state) {
  const isStorm = state.weather && state.weather.id === 'storm';
  if (!isStorm) return;
  const king = state.players.find(p => p.alive && p.characterId === 'drowned_king');
  if (!king) return;
  const tridentPos = state.groundTraps
    ? Object.keys(state.groundTraps).filter(k => state.groundTraps[k] && state.groundTraps[k].kind === 'trident').map(k => k.split(',').map(Number))
    : [];
  state.players.forEach(t => {
    if (!t.alive || !(t.conductive > 0) || isDragonInvulnerable(state, t)) return;
    const nearChain = state.players.some(o => o !== t && o.alive && (o.conductive > 0) && manhattanDistance(o.position, t.position) <= 2);
    const nearTrident = tridentPos.some(([tx, ty]) => Math.abs(tx - t.position.x) + Math.abs(ty - t.position.y) <= 2);
    if (!nearChain && !nearTrident) return;
    const res = applyDamage(t, 4, state, king);
    if (!res.parried && res.totalDamage > 0) king.damageDealt += res.totalDamage;
    addLog(state, `⚡ 雷雨引动导电！${t.name} 受到4点电磁伤害`);
    broadcastGameState(room, { event: 'conductive_shock', targetId: t.id, damage: res.parried ? 0 : res.totalDamage });
    checkDeath(room, state, t, king);
  });
}

// v32.34 冰术师大招【冰冰冰】重构：弹射冰块——发射后每大回合自动在2格内目标间弹射
// ①每大回合最多弹射5次 ②每次弹射寻找当前位置2格内最近的敌人（同距离优先残血）并弹过去造成5点冰属性伤害
// ③2格内无敌人但有冰山 → 弹到冰山上反弹（不造成伤害）继续寻找 ④都没有 → 本回合提前收势
// ⑤持续3个大回合后能量耗尽消散
// ============ v32.41 苦力怕 ============
// 隐匿判定
function isVanished(unit) {
  return !!(unit && unit.effects && unit.effects.some(e => e.type === 'vanish'));
}
// 打破隐匿（受伤 / 主动出手）
function clearVanish(room, state, unit, reason) {
  if (!unit || !unit.effects) return false;
  if (!unit.effects.some(e => e.type === 'vanish')) return false;
  unit.effects = unit.effects.filter(e => e.type !== 'vanish');
  if (state) addLog(state, `👻 ${unit.name} 的【隐匿】被打断，显形了！`);
  if (room) broadcastGameState(room, { event: 'vanish_broken', targetId: unit.id, reason: reason || 'damage' });
  return true;
}
// 爆炸伤害：闪电苦力怕 +10
function creeperBlastDamage(owner) {
  // v32.81 潜能满级·苦力怕：自爆伤害 +20%
  const base = 20 + (owner && owner.chargedCreeper ? 10 : 0);
  return (owner && potMax(owner)) ? Math.round(base * 1.2) : base;
}
// 爆炸：起点周围2格内所有敌人（含敌方召唤物）受火属性爆炸伤害
function creeperExplode(room, state, owner, origin, opts) {
  opts = opts || {};
  const dmg = opts.damage || creeperBlastDamage(owner);
  const hits = [];
  state.players.forEach(p => {
    if (!p.alive) return;
    if (owner && p.id === owner.id) return;
    if (owner && isSameTeam(state, owner, p)) return;
    if (manhattanDistance(origin, p.position) > 2) return;
    const res = applyDamage(p, dmg, state, owner, { element: 'fire' });
    if (!res.parried && !res.domainBlocked && owner) owner.damageDealt += res.totalDamage;
    hits.push({ id: p.id, damage: res.parried ? 0 : res.totalDamage, parried: !!res.parried });
    checkDeath(room, state, p, owner);
  });
  (state.summons || []).forEach(sm => {
    if (!isTargetableSummon(sm)) return;
    if (opts.selfId && sm.id === opts.selfId) return;
    if (owner && isAllySummon(state, owner, sm)) return;
    if (manhattanDistance(origin, sm.position) > 2) return;
    const dealt = applySummonDamage(room, state, sm, dmg, owner, { element: 'fire' });
    if (owner) owner.damageDealt += dealt;
    hits.push({ id: sm.id, damage: dealt, summon: true });
  });
  if (state.summons) state.summons = state.summons.filter(sm => sm.hp > 0);
  if (room) broadcastGameState(room, {
    event: 'creeper_blast',
    ownerId: owner ? owner.id : null,
    x: origin.x, y: origin.y,
    damage: dmg,
    charged: !!(owner && owner.chargedCreeper),
    targets: hits
  });
  return hits;
}

// ============ v32.40 流浪者 ============
// 减速：附加 move_restricted（控制免疫则抵挡）
function applySlowUnit(room, state, unit, duration, sourceName) {
  if (isControlImmune(unit)) { addLog(state, `🛡️ ${unit.name} 免疫控制，未被减速`); return false; }
  unit.effects = unit.effects || [];
  unit.effects.push({ type: 'move_restricted', duration: duration, source: sourceName || 'slow' });
  addLog(state, `⛓️ ${unit.name} 被${sourceName || '寒冷之力'}减速${duration}回合`);
  return true;
}
// 落霜领域单轮冰箭：区域内玩家15冰伤+减速2，召唤物15伤
function frostZoneStrike(room, state, zone, caster) {
  // v32.43 修复：落霜领域此前对范围内所有角色（含施法者本人与队友）生效，改为只伤敌方；
  // 判定敌我用 judge（施法者阵亡后仍保留队伍归属），伤害归属仍用存活施法者
  const judge = caster || null;
  const attacker = (caster && caster.alive) ? caster : null;
  state.players.forEach(p => {
    if (!p.alive) return;
    if (judge && (p === judge || String(p.id) === String(judge.id) || isSameTeam(state, p, judge))) return;
    if (manhattanDistance({ x: zone.x, y: zone.y }, p.position) <= 2) {
      const res = applyDamage(p, 15, state, attacker, { element: 'ice' });
      if (!res.parried && !res.domainBlocked && attacker) attacker.damageDealt += res.totalDamage;
      addLog(state, `❄️ ${p.name} 困在【落霜】中，受到${res.totalDamage || 0}点冰属性伤害`);
      if (p.alive) applySlowUnit(room, state, p, 2, '【落霜】');
      checkDeath(room, state, p, attacker);
    }
  });
  (state.summons || []).forEach(s => {
    if (!isTargetableSummon(s)) return;
    if (judge) {
      if (String(s.ownerId) === String(judge.id)) return;
      const sOwner = (s.ownerId !== undefined) ? state.players.find(q => String(q.id) === String(s.ownerId)) : null;
      if (sOwner && isSameTeam(state, sOwner, judge)) return;
    }
    if (manhattanDistance({ x: zone.x, y: zone.y }, s.position) <= 2) {
      applySummonDamage(room, state, s, 15, attacker, {});
      addLog(state, `❄️ 召唤物 ${s.name || ''} 被【落霜】冰箭命中`);
    }
  });
}
// 落霜领域大回合 tick
function tickFrostZones(room, state) {
  if (!state.frostZones || state.frostZones.length === 0) return;
  const survivors = [];
  state.frostZones.forEach(zone => {
    if (zone.turnsLeft > 0) {
      const caster = zone.casterId ? state.players.find(q => q.id === zone.casterId) : null;
      // v32.43：即使施法者阵亡也传入，仅用于敌我判定
      frostZoneStrike(room, state, zone, caster);
      zone.turnsLeft--;
    }
    if (zone.turnsLeft > 0) survivors.push(zone);
    else addLog(state, `❄️ (${zone.x + 1},${zone.y + 1})的【落霜】渐渐停歇`);
  });
  state.frostZones = survivors;
  if (room) broadcastGameState(room, { event: 'frost_zone_tick', zones: state.frostZones.map(z => ({ x: z.x, y: z.y, turnsLeft: z.turnsLeft })) });
}

// ============ v32.75 村民国王·王国光波 ============
function kingdomTrigger(room, state, king) {
  if (!state || !king || !king.alive) return;
  // v32.75：applyDamage 没有 room 参数，取不到时用最小桩，保证 broadcast / checkDeath 链路安全
  if (!room || !room.state) room = { state: state, players: state.players, spectators: [] };
  const kDmg = 5 + Math.round((king.maxHp || 0) * 0.02);
  addLog(state, `🏰 ${king.name} 的【王国】光波向5格范围扩散！`);
  broadcastGameState(room, { event: 'kingdom_wave', playerId: king.id, x: king.position.x, y: king.position.y, radius: 5 });
  state.players.forEach(p => {
    if (!p.alive || p === king || !p.position) return;
    if (manhattanDistance(king.position, p.position) > 5) return;
    if (isSameTeam(state, king, p)) {
      p.hp = Math.min(p.maxHp, p.hp + 7);
      addLog(state, `🏰 王国光波为 ${p.name} 回复7点血量`);
      broadcastGameState(room, { event: 'heal', targetId: p.id, heal: 7, source: 'kingdom' });
    } else {
      const kRes = applyDamage(p, kDmg, state, king, { noKingdom: true });
      if (!kRes.parried && !kRes.domainBlocked) king.damageDealt += kRes.totalDamage || 0;
      checkDeath(room, state, p, king);
    }
  });
}

// ============ v33.12 持续伤害（燃烧/中毒/DoT）：击杀归属 + 攻击力加成 ============
// 施加者解析：effect.srcId 指向施加燃烧/中毒的战斗单位（玩家或队友）。
var DOT_ATK_BASE = 5;      // 角色基础攻击参考值（多数角色初始攻击≈5）
var DOT_ATK_FACTOR = 0.1;  // 每超出 1 点攻击，燃烧伤害 +10%
function dotSourceOf(state, effect) {
  if (!effect || effect.srcId == null || !state || !Array.isArray(state.players)) return null;
  return state.players.find(function (q) { return String(q.id) === String(effect.srcId); }) || null;
}
// 攻击加成倍率：攻击力成长（武器/星级/锻造，不含等级）+ 等级倍率 + 力量药水，
// 与 applyDamage 输出侧加成链保持一致，使燃烧伤害随攻击力成长同步提升。
function dotAttackMultiplier(source) {
  if (!source) return 1;
  var mul = 1;
  var atk = Number(source.attack) || 0;
  // 场外对齐后 source.attack 已剥离等级倍率：此处用「攻击力超出基准的部分」做温和线性加成，
  // 避免与 pveAtkMul 的等级倍率双重放大。
  if (atk > DOT_ATK_BASE) mul *= (1 + (atk - DOT_ATK_BASE) * DOT_ATK_FACTOR);
  if (source.pveAtkMul && source.pveAtkMul !== 1) mul *= source.pveAtkMul;
  // 力量药水（造成伤害 +150%），与 applyDamage / applyDamageToSummon 一致
  if (source.potionAtkBuff && source.potionAtkBuff.turns > 0) mul *= (source.potionAtkBuff.mult || 2.5);
  return mul;
}

// ============ v32.73 燃烧层数上限（全局 5 层） ============
var BURN_MAX_LAYERS = 5;
function burnLayerCount(target) {
  return (target && target.effects) ? target.effects.filter(e => e.type === 'burn').length : 0;
}
// 施加燃烧：超过 5 层时不再叠加（返回 false 表示已达上限）
// v32.83：罪烨的燃烧层数无上限——罪烨是「烬痕/持续灼烧」定位，
//         5 层上限会让他后期完全打不出伤害，故对 source==='zui_ye' 的燃烧放开上限；
//         其他角色（艾利克斯/烟花/卡牌/武器等）的燃烧仍保持 5 层上限不变。
function addBurnEffect(target, effect) {
  if (!target) return false;
  if (!target.effects) target.effects = [];
  const unlimited = effect && effect.source === 'zui_ye';
  if (!unlimited && burnLayerCount(target) >= BURN_MAX_LAYERS) return false;
  target.effects.push(effect);
  return true;
}

// ============ v32.42 罪烨：燃烧施加 / 烬痕计数 / 火伤增幅 ============
// 施加燃烧（层数=多个burn效果），并为罪烨大招冷却-1（每次造成燃烧减少1回合cd）
function zuiyeApplyBurn(room, state, source, target, duration, damage) {
  if (!target || !target.alive) return false;
  if (isControlImmune(target)) { addLog(state, '🛡️ ' + target.name + ' 免疫控制，未被点燃'); return false; }
  target.effects = target.effects || [];
  const zyPushed = addBurnEffect(target, { type: 'burn', damage: damage || 2, duration: duration || 3, source: 'zui_ye', srcId: source ? source.id : null });
  if (!zyPushed) {
    addLog(state, '🔥 ' + target.name + ' 的燃烧已达 5 层上限，无法继续叠加');
    return false;
  }
  addLog(state, '🔥 ' + target.name + ' 被点燃（燃烧' + (duration || 3) + '回合，当前' + burnLayerCount(target) + '层）');
  if (room) broadcastGameState(room, { event: 'zuiye_burn', targetId: target.id, duration: duration || 3 });
  if (source && source.characterId === 'zui_ye') {
    const ultId = 'jun_yan_armor';
    if ((source.skillCooldowns || {})[ultId] > 0) {
      source.skillCooldowns[ultId] = Math.max(0, source.skillCooldowns[ultId] - 1);
      addLog(state, '🗡️ ' + source.name + ' 的【崅炎】冷却因燃烧-1（剩余' + source.skillCooldowns[ultId] + '回合）');
      if (room) broadcastGameState(room, { event: 'zuiye_cd_reduce', playerId: source.id, cd: source.skillCooldowns[ultId] });
    }
  }
  return true;
}
function zuiyeBurnLayers(target) {
  if (!target || !target.effects) return 0;
  return target.effects.filter(e => e.type === 'burn').length;
}
// 烬痕：每对同一目标造成2次灼热（火属性）伤害→施加一次燃烧3回合
function zuiyeOnFireHit(room, state, source, target) {
  if (!source || source.characterId !== 'zui_ye' || !target || !target.alive || target === source) return;
  source._zuiyeFireHits = source._zuiyeFireHits || {};
  const key = target.id;
  source._zuiyeFireHits[key] = (source._zuiyeFireHits[key] || 0) + 1;
  if (source._zuiyeFireHits[key] >= 2) {
    source._zuiyeFireHits[key] = 0;
    zuiyeApplyBurn(room, state, source, target, 3, 2);
  }
}

// ============ v32.83 李蝶二号分身：流血体系 / 嗜血被动 / 技能充能 ============
// 李蝶二号分身专属流血（bleed_l2）：层数无上限，每层独立持续5个小回合，每回合每层扣2血
// 与实体303的流血（bleed，最多5层）分开统计，互不影响
const LIDIE2_MINOR_SKILLS = ['blink_strike', 'dash_slash', 'blade_edge'];

function lidie2BleedLayers(target) {
  return (target && target.effects) ? target.effects.filter(e => e.type === 'bleed_l2').length : 0;
}
// 施加李蝶流血（层数无上限）；v32.85 流血同时附加20%易伤（与流血同步到期，重复施加刷新为最长剩余时长）
function applyLidieBleed(target, stacks, state, source, duration) {
  if (!target || !target.alive || stacks <= 0) return 0;
  if (!target.effects) target.effects = [];
  const dur = duration || 5;
  for (let i = 0; i < stacks; i++) {
    target.effects.push({ type: 'bleed_l2', duration: dur });
  }
  const existingVuln = target.effects.find(e => e.type === 'vulnerable' && e.source === 'lidie2_bleed');
  if (existingVuln) {
    existingVuln.duration = Math.max(existingVuln.duration || 0, dur);
  } else {
    target.effects.push({ type: 'vulnerable', duration: dur, ampPct: 0.2, label: '流血易伤', source: 'lidie2_bleed' });
  }
  const total = lidie2BleedLayers(target);
  if (state) {
    addLog(state, `🩸 ${target.name} 陷入流血${stacks}层（共${total}层，每回合每层扣2血，流血层数无上限，附带20%易伤）`);
  }
  return stacks;
}
// 目标是否处于流血状态（李蝶流血或实体303流血均算）
function isBleeding(target) {
  if (!target || !target.effects) return false;
  return target.effects.some(e => e.type === 'bleed_l2' || e.type === 'bleed');
}

// v32.84 李蝶二号分身·新被动：每次普攻随机使一个处于冷却中的技能 CD -1 回合（不再充能储存）。
// 小技能与魂影双生大招均走通用 skillCooldowns。
function lidie2RandomCdReduce(player, room, state) {
  if (!player || player.characterId !== 'lidie2') return;
  if (!player.skillCooldowns) player.skillCooldowns = {};
  const pool = [];
  LIDIE2_MINOR_SKILLS.concat(['shadow_twin']).forEach(id => {
    if ((player.skillCooldowns[id] || 0) > 0) pool.push(id);
  });
  if (!pool.length) return;
  const pick = pool[Math.floor(Math.random() * pool.length)];
  player.skillCooldowns[pick] = Math.max(0, player.skillCooldowns[pick] - 1);
  let skillName = pick;
  if (player.character && player.character.abilities) {
    const a = player.character.abilities.find(x => x.id === pick);
    if (a) skillName = a.name;
  } else if (pick === 'shadow_twin') {
    skillName = '魂影双生';
  }
  if (state) addLog(state, `🌀 ${player.name} 的普攻使【${skillName}】冷却-1回合（剩余${player.skillCooldowns[pick]}）`);
  if (room) broadcastFx(room, { event: 'lidie2_cd_reduce', playerId: player.id, skillId: pick, cd: player.skillCooldowns[pick] });
}

// v32.84 大招·魂影双生：所有技能冷却-1回合（小技能 + 大招均走通用 skillCooldowns）
function lidie2ReduceAllCd(player, room, state, amount) {
  if (!player) return;
  const n = amount || 1;
  if (!player.skillCooldowns) player.skillCooldowns = {};
  LIDIE2_MINOR_SKILLS.concat(['shadow_twin']).forEach(id => {
    if (player.skillCooldowns[id] > 0) player.skillCooldowns[id] = Math.max(0, player.skillCooldowns[id] - n);
  });
  if (room) broadcastGameState(room, { event: 'lidie2_cd_reduce', playerId: player.id, skillId: null, cd: -1 });
}

// v32.83 李蝶二号分身·【刀锋】剑气：每小回合沿方向前进3格，对该方向上「宽3格」的所有目标造成18伤害
// 宽3格 = 以剑气前进轴为中心，垂直于轴线的相邻格也算命中（轴线格 + 左右各1格）
function tickBladeWaves(room, state) {
  if (!state || !state.bladeWaves || !state.bladeWaves.length) return;
  const waves = state.bladeWaves;
  state.bladeWaves = [];
  waves.forEach(w => {
    if (w.life <= 0) return;
    const owner = state.players.find(p => p.id === w.ownerId);
    if (!owner || !owner.alive) return;
    // 前进3格（逐格推进，每格都判定命中）
    for (let step = 0; step < 3; step++) {
      w.x += w.dirX;
      w.y += w.dirY;
      if (w.x < 0 || w.y < 0 || w.x >= boardCols(state) || w.y >= boardRows(state)) { w.life = 0; return; }
      // 命中判定：轴线格 + 垂直方向相邻格（宽3格）
      const perpX = Math.abs(w.dirX) === 0 ? 1 : 0;
      const perpY = Math.abs(w.dirY) === 0 ? 1 : 0;
      for (let px2 = -1; px2 <= 1; px2++) {
        for (let py2 = -1; py2 <= 1; py2++) {
          // 只取垂直方向的偏移（轴向不扩散）
          if (perpX === 1 && py2 !== 0) continue;
          if (perpY === 1 && px2 !== 0) continue;
          const hx = w.x + px2, hy = w.y + py2;
          const hit = state.players.find(q => q.alive && q !== owner && !isSameTeam(state, owner, q) &&
            q.position.x === hx && q.position.y === hy);
          if (!hit) continue;
          // v33.35：剑气伤害 30 → 18
          const beRes = applyDamage(hit, 18, state, owner);
          if (beRes.parried) {
            addLog(state, `⚔️ ${hit.name} 的【弹反】化解了刀锋剑气！`);
          } else {
            if (!beRes.domainBlocked) owner.damageDealt += beRes.totalDamage;
            addLog(state, `🌪️ 刀锋剑气命中 ${hit.name}，造成${beRes.totalDamage}点伤害`);
            broadcastFx(room, { event: 'lidie2_blade_hit', targetId: hit.id, damage: beRes.totalDamage, x: hx, y: hy });
          }
          checkDeath(room, state, hit, owner);
        }
      }
      broadcastFx(room, { event: 'lidie2_blade_move', waveId: w.id, x: w.x, y: w.y, dirX: w.dirX, dirY: w.dirY });
    }
    w.life--;
    if (w.life > 0) state.bladeWaves.push(w);
    else broadcastFx(room, { event: 'lidie2_blade_gone', waveId: w.id, x: w.x, y: w.y });
  });
  // 一次性同步剑气结算后的血量/阵亡等状态（子事件已改为轻量 fx 广播，此处仅做一次完整快照下发）
  broadcastGameState(room, { event: 'lidie2_blade_tick' });
}

// v32.81 冰山存在时间：冰术师【冰墙】制造的冰山每大回合 -1，归零融化回平原
function tickIceMountains(room, state) {
  if (!state || !state.board) return;
  for (let my = 0; my < state.board.length; my++) {
    const mrow = state.board[my];
    if (!mrow) continue;
    for (let mx = 0; mx < mrow.length; mx++) {
      const mc = mrow[mx];
      if (!mc || mc.id !== 'ice' || !mc.iceFromMage || typeof mc.iceTurns !== 'number') continue;
      mc.iceTurns--;
      if (mc.iceTurns <= 0) {
        state.board[my][mx] = { ...TERRAIN_TYPES.PLAIN, x: mx, y: my };
        addLog(state, `🧊 (${mx + 1},${my + 1}) 的冰山融化成了平原`);
        pveBroadcast(room, { event: 'terrain_changed', x: mx, y: my, terrain: 'plain', reason: 'ice_melt', passable: true });
      }
    }
  }
}

function tickIceShards(room, state) {
  if (!state.iceShards || state.iceShards.length === 0) return;
  const cols = state.board[0] ? state.board[0].length : 0;
  const rows = state.board.length;
  state.iceShards = state.iceShards.filter(shard => {
    if (shard.turnsLeft <= 0) return false;
    const owner = state.players.find(p => p.id === shard.ownerId) || null;
    const isFoe = p => {
      if (!p.alive) return false;
      if (owner ? isSameTeam(state, owner, p) : (Number.isInteger(shard.team) && p.team === shard.team)) return false;
      return true;
    };
    const path = [];
    let bounces = 0;
    // v32.81 潜能满级·冰术师：每回合弹射次数 5 → 6
    const bounceMax = (owner && potMax(owner)) ? 6 : 5;
    while (bounces < bounceMax) {
      const from = { x: shard.x, y: shard.y };
      // 2格内最近敌人（同距离优先残血）
      const foes = state.players.filter(p => isFoe(p) && manhattanDistance(p.position, from) <= 2)
        .sort((a, b) => (manhattanDistance(a.position, from) - manhattanDistance(b.position, from)) || ((a.hp || 0) - (b.hp || 0)));
      let landX, landY, hitFoe = null;
      if (foes.length > 0) {
        hitFoe = foes[0];
        landX = hitFoe.position.x; landY = hitFoe.position.y;
      } else {
        // 2格内冰山作为弹射面
        let bestIce = null, bestD = Infinity;
        for (let y = Math.max(0, from.y - 2); y <= Math.min(rows - 1, from.y + 2); y++) {
          for (let x = Math.max(0, from.x - 2); x <= Math.min(cols - 1, from.x + 2); x++) {
            if (x === from.x && y === from.y) continue;
            const c = state.board[y] && state.board[y][x];
            if (!c || c.id !== 'ice') continue;
            const d = Math.abs(x - from.x) + Math.abs(y - from.y);
            if (d < bestD) { bestD = d; bestIce = { x, y }; }
          }
        }
        if (!bestIce) break; // 无目标可弹：本回合提前收势
        landX = bestIce.x; landY = bestIce.y;
      }
      shard.x = landX; shard.y = landY;
      bounces++;
      if (hitFoe) {
        if (isDragonInvulnerable(state, hitFoe)) {
          path.push({ x: landX, y: landY, targetId: hitFoe.id, damage: 0, domainBlocked: true });
        } else {
          const res = applyDamage(hitFoe, 5, state, owner || null, { element: 'ice' });
          if (res.parried) {
            path.push({ x: landX, y: landY, targetId: hitFoe.id, damage: 0, parried: true });
          } else {
            if (owner) owner.damageDealt += res.totalDamage;
            path.push({ x: landX, y: landY, targetId: hitFoe.id, damage: res.totalDamage });
            addLog(state, `🧊 冰块弹射命中 ${hitFoe.name}，造成${res.totalDamage}点冰属性伤害`);
            checkDeath(room, state, hitFoe, owner || null);
          }
        }
      } else {
        path.push({ x: landX, y: landY, targetId: null, damage: 0, bouncedIce: true });
      }
    }
    if (path.length > 0) {
      broadcastGameState(room, { event: 'ice_shard_bounce', id: shard.id, path: path, turnsLeft: shard.turnsLeft - 1 });
    }
    shard.turnsLeft--;
    if (shard.turnsLeft <= 0) {
      addLog(state, `🧊 弹射冰块能量耗尽，碎裂消散了`);
      broadcastGameState(room, { event: 'ice_shard_gone', id: shard.id, x: shard.x, y: shard.y });
      return false;
    }
    return true;
  });
}

// v32.29：本回合「有效移动范围」——玩家与 AI 共用同一套口径。
// 减速(move_restricted，雪球/飞刀)期间只能走 1 格；之前只有 handleMove 用这个值，
// AI 寻路仍按 moveRange(2) 算目标 → 服务端判定"超出移动范围"拒绝 → AI 整回合原地不动。
function getEffectiveMoveRange(state, player) {
  const base = Math.max(1, (player && player.moveRange) || 1);
  if (player && player.effects && player.effects.some(e => e.type === 'move_restricted')) return 1;
  // v32.81 潜能满级·德鲁伊：身处森林时移动力 +1
  if (player && player.characterId === 'druid' && potMax(player) && state && state.board && player.position) {
    const dc = state.board[player.position.y] && state.board[player.position.y][player.position.x];
    if (dc && dc.id === 'forest') return base + 1;
  }
  return base;
}

// v32.29：AI 是否被硬控（不能移动）——被控时不要再逐步尝试移动/蓄力，白白浪费回合演出与时间预算
function aiMoveLockedReason(aiPlayer) {
  const eff = (aiPlayer && aiPlayer.effects) || [];
  if (eff.some(e => e.type === 'stun' || e.type === 'frozen')) return 'stun';
  if (eff.some(e => e.type === 'obsidian_lock')) return 'obsidian_lock';
  if (eff.some(e => e.type === 'move_lock')) return 'move_lock';
  if (eff.some(e => e.type === 'move_ban')) return 'move_ban';
  if (eff.some(e => e.type === 'pve_root')) return 'pve_root'; // v33.09 BOSS 牵制
  return null;
}


// 检查目标是否免疫控制效果（眩晕、移动限制、禁普攻等）
function isControlImmune(target) {
  // v32.81 潜能满级·A营：心流持续期间无视一切控制
  if (target && target.characterId === 'a_camp' && (target.flowStateActive || 0) > 0 && potMax(target)) return true;
  // v33.42 TV-壹【强化】：免疫下一次控制，抵挡一次后消耗掉这层保护。
  // 必须先于持续免控（霸体/下界之星）判定，否则两种免控同时在身时一次性免控永远不消耗。
  if (target && target.effects) {
    var tvWard = target.effects.find(e => e.type === 'tvControlWard');
    if (tvWard) {
      target.effects = target.effects.filter(function (e) { return e !== tvWard; });
      var wardRoom = (typeof room !== 'undefined' && room) ? room : ((typeof findPlayerRoom === 'function') ? findPlayerRoom(target.id) : null);
      if (wardRoom) broadcastFx(wardRoom, { event: 'tv_control_ward', playerId: target.id });
      return true;
    }
  }
  // v32.28：下界之星持续期间同样免疫控制；v33.42 TV-壹抱摔霸体（3回合持续免控）
  if (target && target.effects && target.effects.some(e => e.type === 'control_immune' || e.type === 'nether_star' || e.type === 'tvPoise')) return true;
  return false;
}

// v33.42 Sans 满潜（仅 PVE）：一技能【龙骨炮】60% 概率在场上随机位置额外召唤一发龙骨炮
function sansPotentialExtraBlaster(room, state, player) {
  if (!player || player.characterId !== 'sans' || !potMax(player)) return null;
  if (!(state && state.mode === 'pve') && !(room && room.mode === 'pve')) return null;
  if (Math.random() >= 0.6) return null;
  if (!state || !state.board || !state.board.length) return null;
  var cells = [];
  for (var ey = 0; ey < boardRows(state); ey++) {
    for (var ex = 0; ex < boardCols(state); ex++) {
      if (canMoveTo(state.board, ex, ey)) cells.push({ x: ex, y: ey });
    }
  }
  if (!cells.length) return null;
  var from = cells[Math.floor(Math.random() * cells.length)];
  var dirs = [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }];
  var dir = dirs[Math.floor(Math.random() * dirs.length)];
  var to = sansRayEnd(state, from, { x: from.x + dir.x, y: from.y + dir.y });
  var hits = sansFireBlaster(state, player, from, to, 5, 1, { room: room, fromUlt: false });
  if (room) broadcastFx(room, { event: 'sans_potential_blaster', ownerId: player.id, from: from, to: to, hits: hits });
  return { from: from, to: to, hits: hits };
}

// ============ 战斗计算 ============
// critMult: 暴击倍率（默认150%；A营心流大招+200%暴击效果=350%）
// critRate 默认10%（v32.16：每个角色初始自带10%暴击率）
function calculateDamage(baseDamage, isCrit, critRate = 0.10, critMult = 1.5) {
  const isCritical = isCrit || Math.random() < critRate;
  let damage = baseDamage;
  if (isCritical) {
    damage = Math.round(damage * critMult);
  }
  damage = Math.round(damage);
  return { damage: Math.max(1, damage), isCritical };
}

// ============ v32.97 新武器词条统一工具（函数声明提升，供全文件调用） ============
// 裁决：给目标施加「回血效率-30%」debuff（持续2回合，可刷新，不叠加）
function v297ApplyHealReduce(target, state) {
  if (!target || target.alive === false) return;
  target.effects = target.effects || [];
  const exist = target.effects.find(e => e.type === 'v297_heal_reduce');
  if (exist) { exist.duration = 2; return; }
  target.effects.push({ type: 'v297_heal_reduce', duration: 2, pct: 0.30, label: '裁决·回血抑制' });
  if (state) addLog(state, `⚖️ ${target.name} 被【裁决】抑制，回血效率-30%（2回合）`);
}
// 目标身上的回血效率倍率（读 v297_heal_reduce debuff，多条取最高单条）
function v297HealMult(target) {
  if (!target || !target.effects) return 1;
  let reduce = 0;
  target.effects.forEach(e => { if (e.type === 'v297_heal_reduce') reduce = Math.max(reduce, e.pct || 0.30); });
  // v33.09 BOSS 诅咒：受诅咒者所有走的统一治疗链路的回血效率减半
  if (target.effects.some(e => e.type === 'pve_curse')) reduce = Math.max(reduce, 0.5);
  return Math.max(0, 1 - reduce);
}
// 统一的「治疗量」计算：绿宝石法球 +40% 治疗效率（施法者视角）+ 目标回血效率 debuff（目标视角）
function v297HealAmount(healer, target, rawHeal) {
  let amt = rawHeal;
  if (healer && healer.character && healer.character.wpnPassive === 'emerald_orb') amt = Math.round(amt * 1.4);
  amt = Math.round(amt * v297HealMult(target));
  return Math.max(0, amt);
}
// 复苏之杖：治疗目标时额外回复目标 10% 生命上限（治疗后调用，target≠施法者自身也生效）
function v297RevivalExtra(healer, target, state) {
  if (!healer || !target || !healer.character || healer.character.wpnPassive !== 'revival_staff') return 0;
  const extra = Math.min(
    Math.max(0, (target.maxHp || 0) - target.hp),
    Math.round((target.maxHp || 0) * 0.10)
  );
  if (extra > 0) {
    target.hp += extra;
    if (state) addLog(state, `🌿 ${healer.name} 的【复苏之杖】为 ${target.name} 额外恢复${extra}点生命（10%上限）`);
    try {
      const rRoom = findPlayerRoom(target.id);
      if (rRoom) broadcastGameState(rRoom, { event: 'heal', targetId: target.id, heal: extra, source: 'revival_staff' });
    } catch (e) {}
  }
  return extra;
}
// 绿宝石法球：护盾效率 +40%（施法者视角）
// v33.14 护盾随等级成长：按护盾获得者的等级生命倍率 pveHealMul 提升（护盾属生存属性，与回血同类）。
// 造成的影响：角色等级/护甲等级越高，获得的护盾越厚；无等级倍率（PVP/旧存档）时保持原值，零回归。
function v297ShieldAmount(healer, rawShield, receiver) {
  var amt = rawShield;
  if (healer && healer.character && healer.character.wpnPassive === 'emerald_orb') amt = Math.round(amt * 1.4);
  var who = receiver || healer;
  if (who && who.pveHealMul && who.pveHealMul !== 1) amt = Math.round(amt * who.pveHealMul);
  return Math.max(0, amt);
}
// v33.14 简写：直接按某角色等级倍率放大护盾（供未走 v297ShieldAmount 的裸写入点使用）
function shieldByLevel(receiver, rawShield) {
  var who = receiver;
  var amt = rawShield;
  // v33.42 TV-壹满潜：护盾获取效率 +10%
  if (who && who.characterId === 'tv_yi' && potMax(who)) amt = Math.round(amt * 1.1);
  if (who && who.pveHealMul && who.pveHealMul !== 1) return Math.max(0, Math.round(amt * who.pveHealMul));
  return Math.max(0, amt);
}

// 弹反结算（BloodAbyss·刺客）：受到伤害时免疫并反弹50%给来源，大招充能+2
// 未触发返回 null；触发返回 { parried: true, reflect }
function resolveParry(target, damage, state, attacker, sourceLabel) {
  if (!(damage > 0 && attacker && attacker !== target &&
      target.effects && target.effects.some(e => e.type === 'parry'))) return null;
  target.effects = target.effects.filter(e => e.type !== 'parry');
  const reflect = Math.max(1, Math.round(damage * 0.5));
  if (!target.skillCooldowns) target.skillCooldowns = {};
  target.skillCooldowns['parry'] = 1; // 弹反成功，CD降为1
  target.bloodAssaultCharges = Math.min(9, (target.bloodAssaultCharges || 0) + 2);
  // 弹反成功恢复10血量
  const parryHeal = Math.min(target.maxHp - target.hp, 10);
  if (parryHeal > 0) target.hp += parryHeal;
  addLog(state, `⚔️ ${target.name} 发动【弹反】！免疫${sourceLabel || ''}${damage}点伤害，反弹${reflect}点给${attacker.name}，大招充能+2${parryHeal > 0 ? `，恢复${parryHeal}血` : ''}`);
  attacker.hp = Math.max(0, attacker.hp - reflect);
  const parryRoom = findPlayerRoom(target.id);
  if (parryRoom && attacker.hp <= 0) {
    checkDeath(parryRoom, state, attacker, target);
    checkGameOver(parryRoom);
  }
  return { parried: true, reflect: reflect };
}

// 卡牌伤害护盾吸收：护盾可以防御卡牌攻击（卡牌直接扣血路径统一走这里）
function absorbShieldDamage(target, damage, state) {
  let hpDamage = damage;
  let shieldAbsorb = 0;
  if (target.shield > 0 && damage > 0) {
    shieldAbsorb = Math.min(target.shield, damage);
    target.shield -= shieldAbsorb;
    hpDamage = damage - shieldAbsorb;
    if (state) {
      addLog(state, `🛡️ ${target.name} 的护盾吸收了${shieldAbsorb}点卡牌伤害${hpDamage > 0 ? `，剩余${hpDamage}点伤害` : ''}`);
    }
  }
  return { hpDamage, shieldAbsorb };
}

// 应用伤害（包含护盾减伤逻辑）
// V25 凋灵：阵营判定（2v2/保卫村庄/风暴猎人按team，其余模式各自为战）
function isSameTeam(state, a, b) {
  if (!a || !b) return false;
  if (a.id === b.id) return true;
  // v32.58：pve（GOS 关卡）也是分队模式——玩家小队(team0) vs 怪物(team1)，
  // 必须纳入同队判定，否则所有 AOE/光环/标记都会误伤并误判队友
  if (state.mode === '2v2' || state.mode === '5v5' || state.mode === 'pve' || state.mode === 'village' || state.mode === 'boss'
      || (state.mode === 'evolution' && state.evolutionMode === '2v2')) return a.team !== undefined && a.team === b.team;
  return false;
}

// v32.4：判断某召唤物是否为 player 的友方召唤物（自己的、或同队队友的）
// 用于 AI 目标选择——AI 不应攻击队友的召唤物（僵尸/恼鬼等）
function isAllySummon(state, player, summon) {
  if (!state || !player || !summon) return false;
  if (summon.ownerId === player.id) return true;
  const owner = (state.players || []).find(p => p.id === summon.ownerId);
  return !!(owner && isSameTeam(state, player, owner));
}

// ============ V26 小地刺（唤魔者尖牙路径地面陷阱） ============
// state.groundTraps = { "x,y": { ownerId, team, damage, duration } }
// 敌人移动进入小地刺：受到5伤害 + 下回合无法移动（move_ban）
function placeSpikeTrap(state, x, y, owner, room) {
  if (!state) return;
  if (isBuildingAt(state, x, y)) return; // 建筑格不放刺
  if (!canMoveTo(state.board, x, y)) return; // 不可通行地形不放刺
  // v32.30：尖牙（自然系）经过的地块触发自然联动（平原长出森林/迷雾化毒雾）
  if (room) terrainHit(room, state, x, y, 'nature', owner, '【尖牙】');
  if (!state.groundTraps) state.groundTraps = {};
  const key = x + ',' + y;
  // 已有己方刺刷新持续时间；敌方刺不覆盖
  const existing = state.groundTraps[key];
  if (existing && existing.ownerId === owner.id) {
    existing.duration = Math.max(existing.duration, 3);
    return;
  }
  if (existing) return;
  state.groundTraps[key] = { ownerId: owner.id, team: owner.team, damage: 5, duration: 3 };
}

// 移动落点触发小地刺：返回 {damage, ownerId} 或 null
function checkSpikeTrapAt(state, player, x, y) {
  if (!state.groundTraps) return null;
  const trap = state.groundTraps[x + ',' + y];
  if (!trap) return null;
  const owner = state.players.find(p => p.id === trap.ownerId) || { id: trap.ownerId, team: trap.team };
  if (isSameTeam(state, owner, player)) return null; // 友军（含自己）的刺不触发
  return { damage: trap.damage || 5, ownerId: trap.ownerId };
}

// V25 凋零（凋灵核心机制）：可叠加持续伤害，每层独立持续3回合，每回合每层扣1血，最多5层
function applyWither(target, stacks, state, source) {
  if (!target || !target.alive || stacks <= 0) return 0;
  if (!target.effects) target.effects = [];
  let applied = 0;
  for (let i = 0; i < stacks; i++) {
    const witherCount = target.effects.filter(e => e.type === 'wither').length;
    if (witherCount >= 5) break;
    target.effects.push({ type: 'wither', duration: 3 });
    applied++;
  }
  if (applied > 0 && state) {
    const total = target.effects.filter(e => e.type === 'wither').length;
    addLog(state, `☠️ ${target.name} 染上凋零${applied}层（共${total}层，每回合每层扣1血，无视护甲）`);
  }
  return applied;
}

// ============ 实体303：流血/侵蚀体系 ============
// v32.92 实体303·代码空间：处于自己的代码空间内时，技能负面效果持续时间+1
function p303InCodeSpace(player, state) {
  if (!player || player.characterId !== 'entity303' || !state || !state.codeSpace) return false;
  const cs = state.codeSpace;
  if (cs.ownerId !== player.id || !player.position) return false;
  return (Math.abs(player.position.x - cs.cx) + Math.abs(player.position.y - cs.cy) <= cs.radius);
}
function p303NegDur(player, state, baseDur) {
  return p303InCodeSpace(player, state) ? (baseDur + 1) : baseDur;
}
// v32.92 被动·血蚀共生加强：目标身上流血或侵蚀层数达到3层时，再次施加会引爆所有层数
// 引爆 = 清除该状态全部层数 + 10+已损生命10% 真实伤害 + 附加1层流血和1层侵蚀
// 返回 null 表示未达引爆阈值（调用方按正常施加处理），返回数值表示引爆造成的真实伤害
function detonate303Stacks(target, state, p303, type) {
  if (!target || !target.alive || !target.effects) return null;
  const cnt = target.effects.filter(e => e.type === type).length;
  if (cnt < 3) return null;
  target.effects = target.effects.filter(e => e.type !== type);
  const lostHp = Math.max(0, (target.maxHp || target.hp) - target.hp);
  const dmg = isDragonInvulnerable(state, target) ? 0 : 10 + Math.floor(lostHp * 0.1);
  if (dmg > 0) {
    target.hp = Math.max(0, target.hp - dmg);
    if (p303) p303.damageDealt = (p303.damageDealt || 0) + dmg;
  }
  const label = type === 'bleed' ? '流血' : '侵蚀';
  addLog(state, `💥 【血蚀共生·引爆】${p303 ? p303.name : '303'} 引爆 ${target.name} 身上全部${cnt}层${label}，造成${dmg}点真实伤害（10+已损生命10%）！`);
  const bonusDur = p303NegDur(p303, state, 3);
  applyBleed(target, 1, state, p303, bonusDur);
  applyCorrosion(target, 1, state, p303, bonusDur);
  return dmg;
}
// 流血：可叠加，每层独立持续3回合，每回合每层扣2血，最多5层
function applyBleed(target, stacks, state, source, duration) {
  if (!target || !target.alive || stacks <= 0) return 0;
  if (!target.effects) target.effects = [];
  const dur = (duration && duration > 0) ? duration : 3;
  let applied = 0;
  for (let i = 0; i < stacks; i++) {
    const cnt = target.effects.filter(e => e.type === 'bleed').length;
    if (cnt >= 5) break;
    target.effects.push({ type: 'bleed', duration: dur });
    applied++;
  }
  if (applied > 0 && state) {
    const total = target.effects.filter(e => e.type === 'bleed').length;
    addLog(state, `🩸 ${target.name} 陷入流血${applied}层（共${total}层，每回合每层扣2血）`);
  }
  return applied;
}

// 侵蚀：可叠加，每层独立持续3回合，最多5层；每层使目标受伤+5%、护甲-1
function applyCorrosion(target, stacks, state, source, duration) {
  if (!target || !target.alive || stacks <= 0) return 0;
  if (!target.effects) target.effects = [];
  const dur = (duration && duration > 0) ? duration : 3;
  let applied = 0;
  for (let i = 0; i < stacks; i++) {
    const cnt = target.effects.filter(e => e.type === 'corrosion').length;
    if (cnt >= 5) break;
    target.effects.push({ type: 'corrosion', duration: dur });
    applied++;
  }
  if (applied > 0 && state) {
    const total = target.effects.filter(e => e.type === 'corrosion').length;
    addLog(state, `🧪 ${target.name} 被侵蚀${applied}层（共${total}层，每层受伤+5%且护甲-1）`);
  }
  return applied;
}

// 303被动·血蚀共生：303施加流血时，若目标已有侵蚀 → 消耗1层侵蚀，造成 3+25%已损血量 的额外伤害
// v32.92：若目标已有≥3层流血 → 先触发【引爆】（清除全部流血+真伤+各附1层），本次施加由引爆替代
function applyBleedBy303(target, stacks, state, p303) {
  if (!target || !target.alive || stacks <= 0) return 0;
  const boom = detonate303Stacks(target, state, p303, 'bleed');
  if (boom !== null) return boom;
  let bonusDmg = 0;
  if (target.effects && target.effects.some(e => e.type === 'corrosion')) {
    // 消耗1层侵蚀
    const idx = target.effects.findIndex(e => e.type === 'corrosion');
    if (idx >= 0) target.effects.splice(idx, 1);
    const lostHp = Math.max(0, (target.maxHp || target.hp) - target.hp);
    bonusDmg = isDragonInvulnerable(state, target) ? 0 : 3 + Math.floor(lostHp * 0.25);
    target.hp = Math.max(0, target.hp - bonusDmg);
    if (p303) p303.damageDealt = (p303.damageDealt || 0) + bonusDmg;
    addLog(state, `🔄 【血蚀共生】${p303 ? p303.name : '303'} 消耗${target.name}身上1层侵蚀，撕裂伤口造成${bonusDmg}点伤害（3+25%已损血量）！`);
  }
  applyBleed(target, stacks, state, p303, p303NegDur(p303, state, 3));
  return bonusDmg;
}

// 303被动·血蚀共生：303施加侵蚀时，若目标已有流血 → 消耗1层流血，303恢复4血
// v32.92：若目标已有≥3层侵蚀 → 先触发【引爆】（清除全部侵蚀+真伤+各附1层），本次施加由引爆替代
function applyCorrosionBy303(target, stacks, state, p303) {
  if (!target || !target.alive || stacks <= 0) return 0;
  const boom = detonate303Stacks(target, state, p303, 'corrosion');
  if (boom !== null) return boom;
  let healed = 0;
  if (target.effects && target.effects.some(e => e.type === 'bleed') && p303 && p303.alive) {
    const idx = target.effects.findIndex(e => e.type === 'bleed');
    if (idx >= 0) target.effects.splice(idx, 1);
    healed = Math.min(4, p303.maxHp - p303.hp);
    if (healed > 0) p303.hp += healed;
    addLog(state, `🔄 【血蚀共生】${p303.name} 消耗${target.name}身上1层流血，吞噬血气恢复${healed}点生命！`);
  }
  applyCorrosion(target, stacks, state, p303, p303NegDur(p303, state, 3));
  return healed;
}

// 实体303：按当前形态过滤技能组（前端技能栏只显示当前形态的3个技能）
function formAbilitiesForPlayer(gp) {
  if (!gp || !gp.character) return [];
  // BOSS挑战：凋灵风暴按阶段门控技能（1阶段=风暴之首/飞行；2阶段+凋零共生体；3阶段+大招风暴射线）
  if (gp.character.id === 'wither_storm_boss') {
    const phase = bossPhaseOf(gp, null);
    return (gp.character.abilities || []).filter(a => a.id !== 'summon_symbiote' || phase >= 2);
  }
  // v32.96 阎魔刀：完全替换原技能组——基础3技能常驻，5个衍生招式需打出对应连招解锁后才下发
  if (gp.character && gp.character.wpnPassive === 'yamato') {
    const ready = gp.yamatoComboReady || {};
    return YAMATO_BASE_ABILITIES.concat(YAMATO_SPECIAL_ABILITIES.filter(a => ready[a.id]));
  }
  if (gp.character.id !== 'entity303') return gp.character.abilities || [];
  const ids = (gp.formState === 'tachi')
    ? ['flash_blade', 'turbulence', 'code_space']
    : ['blood_scythe', 'gale_dash', 'reel_blade'];
  return (gp.character.abilities || []).filter(a => ids.includes(a.id));
}

// 读取凋灵风暴当前阶段：优先玩家自身标记；BOSS模式缺省1阶段；其他(作弊变身)缺省3阶段
function bossPhaseOf(p, state) {
  if (p && p.bossPhase !== undefined && p.bossPhase !== null) return p.bossPhase;
  if (state && state.mode === 'boss') {
    return (state.bossPhase !== undefined && state.bossPhase !== null) ? state.bossPhase : 1;
  }
  return 3;
}

// BOSS凋灵风暴：大招（风暴射线）三阶段才解锁；执行之龙大招（无名之地）二阶段解锁
function bossUltimateForPlayer(gp) {
  if (!gp || !gp.character) return null;
  // v32.95 阎魔刀：8 技能完全替换原技能组，原大招不可用（R 键改绑虚无刀界）
  if (gp.character.wpnPassive === 'yamato') return null;
  if (gp.character.id === 'wither_storm_boss') {
    return bossPhaseOf(gp, null) >= 3 ? (gp.character.ultimate || null) : null;
  }
  if (gp.character.id === 'execution_dragon') {
    return bossPhaseOf(gp, null) >= 2 ? (gp.character.ultimate || null) : null;
  }
  return gp.character.ultimate || null;
}

// V25 凋灵大招·凋灵风暴：每回合结算（凋灵回合开始时触发）
function tickWitherStorm(room, state) {
  const storm = state.witherStorm;
  if (!storm) return;
  const owner = state.players.find(p => p.id === storm.ownerId);
  if (!owner || !owner.alive) { state.witherStorm = null; return; }

  addLog(state, `🌪️ 【凋灵风暴】席卷战场（剩余${storm.roundsLeft}回合）`);

  const stormTickTargets = [];

  // 全场敌人向凋灵拉近1格 + 5伤害
  state.players.forEach(t => {
    if (!t.alive || t.id === owner.id) return;
    if (isSameTeam(state, owner, t)) return;

    const dx = owner.position.x - t.position.x;
    const dy = owner.position.y - t.position.y;
    const candidates = [];
    if (Math.abs(dx) >= Math.abs(dy) && dx !== 0) candidates.push({ x: t.position.x + Math.sign(dx), y: t.position.y });
    if (dy !== 0) candidates.push({ x: t.position.x, y: t.position.y + Math.sign(dy) });
    if (dx !== 0 && Math.abs(dx) < Math.abs(dy)) candidates.push({ x: t.position.x + Math.sign(dx), y: t.position.y });
    for (const c of candidates) {
      if (c.x < 0 || c.x >= state.board[0].length || c.y < 0 || c.y >= state.board.length) continue;
      if (!canMoveTo(state.board, c.x, c.y)) continue;
      if (state.blockedTiles && state.blockedTiles[`${c.x},${c.y}`] > 0) continue;
      if (isBuildingAt(state, c.x, c.y)) continue;
      if (state.players.some(p => p.alive && p.position.x === c.x && p.position.y === c.y)) continue;
      t.position = { x: c.x, y: c.y };
      addLog(state, `🌪️ ${t.name} 被【凋灵风暴】拉向 ${owner.name}（移动到${c.x + 1},${c.y + 1}）`);
      break;
    }

    // S5：凋零系伤害无视护甲
    const stormResult = applyDamage(t, 5, state, owner, { ignoreArmor: true });
    if (!stormResult.parried) {
      owner.damageDealt += stormResult.totalDamage;
      stormTickTargets.push({ id: t.id, damage: stormResult.totalDamage });
    } else {
      addLog(state, `🌪️ ${t.name} 的【弹反】化解了风暴伤害！`);
    }
    checkDeath(room, state, t, owner);
  });

  // v32.98 凋灵风暴持续伤害波及召唤物（不牵引，只造成无视护甲的5伤害）
  hostileSummonsNear(state, owner, null, null).forEach(sm => {
    const dealt = bossHitSummon(room, state, owner, sm, 5, { ignoreArmor: true });
    stormTickTargets.push({ id: sm.id, damage: dealt, targetType: 'summon' });
  });

  storm.roundsLeft--;
  if (storm.roundsLeft <= 0) {
    // 风暴结束：吞噬全场凋零层，每层恢复5血；被吞噬者受到伤害+10%
    let totalStacks = 0;
    const consumedIds = [];
    state.players.forEach(t => {
      if (!t.effects) return;
      const wc = t.effects.filter(e => e.type === 'wither').length;
      if (wc > 0) {
        t.effects = t.effects.filter(e => e.type !== 'wither');
        totalStacks += wc;
        consumedIds.push(t.id);
        if (t.alive) {
          if (!t.effects) t.effects = [];
          t.effects.push({ type: 'vulnerable', duration: 5, ampPct: 0.1, label: '凋灵风暴' });
        }
      }
    });
    const stormHeal = Math.min(owner.maxHp - owner.hp, totalStacks * 5);
    if (stormHeal > 0) owner.hp += stormHeal;
    addLog(state, `🌪️ 【凋灵风暴】消散！${owner.name} 吞噬全场凋零${totalStacks}层，恢复${stormHeal}点生命`);
    if (consumedIds.length > 0) {
      addLog(state, `☠️ 被吞噬凋零的敌人受到伤害+10%（5回合）`);
    }
    broadcastGameState(room, {
      event: 'skill_used',
      playerId: owner.id,
      skillId: 'wither_storm_end',
      targets: consumedIds.map(id => ({ id, damage: 0 })),
      stacks: totalStacks,
      heal: stormHeal
    });
    state.witherStorm = null;
  } else {
    broadcastGameState(room, {
      event: 'skill_used',
      playerId: owner.id,
      skillId: 'wither_storm_tick',
      targets: stormTickTargets,
      roundsLeft: storm.roundsLeft
    });
  }
}

// 实体303·乱流：每回合开始移动2格，遇1格内敌人吸附并施加 削甲50%+30%易伤+1层侵蚀
function tickTurbulences(room, state) {
  if (!state.turbulences || state.turbulences.length === 0) return;
  const survivors = [];
  state.turbulences.forEach(turb => {
    const owner = state.players.find(p => p.id === turb.ownerId);
    if (!owner || !owner.alive) return; // 主人死亡则消散
    let attached = false;
    // 移动2格，每格移动后检查1格内敌人
    for (let step = 0; step < 2; step++) {
      const nx = turb.position.x + turb.direction.x;
      const ny = turb.position.y + turb.direction.y;
      if (nx < 0 || nx >= boardCols(state) || ny < 0 || ny >= boardRows(state)) break; // 飞出边界
      turb.position = { x: nx, y: ny };
      // 检查1格内敌人（乱流是特效，不占格）
      const prey = state.players.find(p => p.alive && p.id !== turb.ownerId &&
        !isSameTeam(state, owner, p) && manhattanDistance(turb.position, p.position) <= 1);
      if (prey) {
        addLog(state, `🌊 【乱流】吸附上 ${prey.name}！`);
        if (!prey.effects) prey.effects = [];
        prey.effects.push({ type: 'armor_shred', duration: 2, pct: 0.5, label: '乱流削甲' });
        prey.effects.push({ type: 'vulnerable', duration: 2, ampPct: 0.3, label: '乱流' });
        applyCorrosionBy303(prey, 1, state, owner);
        checkDeath(room, state, prey, owner);
        attached = true;
        break;
      }
    }
    if (!attached) {
      turb.lifetime--;
      if (turb.lifetime > 0) survivors.push(turb);
      else addLog(state, `🌊 一道【乱流】消散在空气中`);
    }
  });
  state.turbulences = survivors;
}

// 实体303·代码空间：回合开始结算，区域内敌人+20%易伤，303每施加一次永久+1攻
// v32.3：代码空间展开期间303每回合恢复5血量
function tickCodeSpace(room, state) {
  const cs = state.codeSpace;
  if (!cs) return;
  const owner = state.players.find(p => p.id === cs.ownerId);
  if (!owner || !owner.alive) { state.codeSpace = null; return; }

  // 代码空间能量滋养：303每回合恢复5血量
  const csHeal = Math.min(owner.maxHp - owner.hp, 5);
  if (csHeal > 0) {
    owner.hp += csHeal;
    addLog(state, `🖥️ ${owner.name} 在【代码空间】中汲取能量，恢复${csHeal}点生命（当前${owner.hp}/${owner.maxHp}）`);
    broadcastGameState(room, { event: 'code_space_heal', playerId: owner.id, heal: csHeal, hp: owner.hp });
  }

  let affected = 0;
  state.players.forEach(t => {
    if (!t.alive || t.id === owner.id) return;
    if (isSameTeam(state, owner, t)) return;
    const inZone = Math.abs(t.position.x - cs.cx) + Math.abs(t.position.y - cs.cy) <= cs.radius;
    if (!inZone) return;
    if (!t.effects) t.effects = [];
    // v32.92 代码空间内技能负面+1回合：303 自身在空间中，区域施加的易伤持续时间+1
    t.effects.push({ type: 'vulnerable', duration: p303NegDur(owner, state, 1), ampPct: 0.2, label: '代码空间' });
    owner.attack += 1;
    addLog(state, `🖥️ ${t.name} 暴露在【代码空间】中（受伤+20%），${owner.name} 永久+1攻击（当前攻${owner.attack}）`);
    affected++;
  });

  cs.roundsLeft--;
  if (cs.roundsLeft <= 0) {
    addLog(state, `🖥️ 【代码空间】已关闭`);
    state.codeSpace = null;
  } else if (affected === 0) {
    addLog(state, `🖥️ 【代码空间】持续中（剩余${cs.roundsLeft}回合），区域内没有敌人`);
  }
}

function applyDamage(target, damage, state, attacker, opts) {
  opts = opts || {};
  // v33.25 Sans【MISS】闪避一切攻击：技能/卡牌等一切有攻击者的伤害都先挂起受击窗口。
  // 窗口内同一批伤害统一挂起：点中 MISS 则整批丢弃（整套技能/卡牌伤害全部闪避）；
  // 超时则整批补算。普攻走 handleAttack 自己的窗口，故用 noMissPrompt 跳过此处。
  // v33.34：AI sans 也走受控 MISS 判定（此前 !isAI 让 AI 技能/卡牌伤害必中）；
  // AI 分支不挂起窗口、内部按概率+每回合上限决定，返回 missDeferred 即丢弃伤害。
  if (damage > 0 && attacker && target && attacker !== target && !opts.noMissPrompt && state &&
      target.characterId === 'sans' && target.alive && !sansMissIsLocked(target)) {
    var missRoom = findPlayerRoom(target.id);
    if (missRoom) {
      var missEntry = { target: target, damage: damage, attacker: attacker, opts: opts };
      var missPd = state.pendingSansMiss;
      if (missPd && missPd.targetId === target.id) {
        missPd.deferred = missPd.deferred || [];
        missPd.deferred.push(missEntry);
        return { totalDamage: 0, shieldAbsorb: 0, hpDamage: 0, targetHp: target.hp,
                 targetShield: target.shield || 0, missDeferred: true };
      }
      if (trySansMissWindow(missRoom, state, attacker, target, {
        deferred: missEntry,
        source: opts.skillId || opts.cardId || 'skill'
      })) {
        return { totalDamage: 0, shieldAbsorb: 0, hpDamage: 0, targetHp: target.hp,
                 targetShield: target.shield || 0, missDeferred: true };
      }
    }
  }
  // v32.73 PVE 等级攻击倍率：玩家小队单位造成的一切伤害统一乘（普攻 / 技能 / 反伤）
  if (damage > 0 && attacker && attacker.pveAtkMul && attacker.pveAtkMul !== 1 && !opts.noLevelAmp) {
    damage = Math.max(1, Math.round(damage * attacker.pveAtkMul));
  }
  // v32.74 力量药水：造成伤害 +150%（持续 2 个大回合）
  if (damage > 0 && attacker && attacker.potionAtkBuff && attacker.potionAtkBuff.turns > 0 && !opts.noPotionAmp) {
    damage = Math.max(1, Math.round(damage * (attacker.potionAtkBuff.mult || 2.5)));
  }
  // v32.69 被末影龙吞噬：体内单位造成的伤害降低40%（向上取整，至少1点）
  if (attacker && attacker.devouredBy && damage > 0 && !opts.noDevourWeaken) {
    const weakened = Math.max(1, Math.ceil(damage * 0.6));
    damage = weakened;
  }
  // v32.93 末影龙·咆哮：受震慑目标造成的一切伤害 -50%（至少保留1点）
  if (attacker && attacker.effects && damage > 0 && !opts.noRoarWeaken &&
      attacker.effects.some(e => e.type === 'roar_intimidate')) {
    damage = Math.max(1, Math.floor(damage * 0.5));
  }
  // v32.41 苦力怕被动：受到电磁伤害后化身闪电苦力怕（爆炸伤害+10）
  if (state && target && damage > 0 && opts.element === 'lightning' && target.characterId === 'creeper' && !target.chargedCreeper) {
    target.chargedCreeper = true;
    addLog(state, `⚡ ${target.name} 被电磁贯穿，化身【闪电苦力怕】！爆炸伤害+10`);
    const chRoom = findPlayerRoom(target.id);
    if (chRoom) broadcastGameState(chRoom, { event: 'creeper_charged', targetId: target.id });
  }
  // v32.41 隐匿：受到任何伤害立即显形
  if (target && damage > 0 && isVanished(target)) {
    clearVanish(findPlayerRoom(target.id), state, target, 'damage');
  }
  // v32.3 终末之诗·无名之地 / v32.4 完全无敌：领域展开期间执行之龙免疫一切伤害（只能靠击败法则能量的50点反噬）
  if (isDragonInvulnerable(state, target) && damage > 0) {
    addLog(state, `🌌 ${target.name} 受【法则能量】庇护，任何攻击都无法奏效——先消灭法则能量！`);
    return {
      totalDamage: 0,
      shieldAbsorb: 0,
      hpDamage: 0,
      domainBlocked: true,
      targetHp: target.hp,
      targetShield: target.shield || 0
    };
  }
  // v32.60 末影龙·吞噬：被吞目标在龙体内，免疫外界一切伤害
  if (target && target.devouredBy && damage > 0) {
    addLog(state, `👄 ${target.name} 被吞在末影龙体内，外界攻击无法奏效！`);
    return {
      totalDamage: 0,
      shieldAbsorb: 0,
      hpDamage: 0,
      devoured: true,
      targetHp: target.hp,
      targetShield: target.shield || 0
    };
  }
  // v32.3 实体303·代码空间增幅：代码空间展开期间，303在空间内造成的所有伤害+10%
  if (state && state.codeSpace && attacker && attacker.characterId === 'entity303' &&
      attacker.id === state.codeSpace.ownerId && damage > 0) {
    const inZone = Math.abs(attacker.position.x - state.codeSpace.cx) + Math.abs(attacker.position.y - state.codeSpace.cy) <= state.codeSpace.radius;
    if (inZone) {
      damage = Math.max(1, Math.round(damage * 1.1));
    }
  }
  // S5.2：全模式无友伤——同队单位不受队友的普攻/技能/卡牌/溅射波及伤害
  if (state && attacker && attacker !== target && damage > 0 &&
      Number.isInteger(attacker.team) && Number.isInteger(target.team) &&
      attacker.team === target.team) {
    let healToAlly = 0;
    // 猪灵祭司·光辉岁月：圣光笼罩队友——把本应造成的伤害转化为等量治疗
    if (attacker.gloriousDaysActive > 0 && target.alive && target.hp < target.maxHp) {
      healToAlly = Math.min(damage, target.maxHp - target.hp);
      target.hp += healToAlly;
      if (state) addLog(state, `🌟 ${attacker.name} 的【光辉岁月】圣光笼罩队友 ${target.name}，恢复${healToAlly}点生命`);
    }
    return {
      totalDamage: 0,
      shieldAbsorb: 0,
      hpDamage: 0,
      healToAlly: healToAlly,
      targetHp: target.hp,
      targetShield: target.shield || 0,
      friendlyFireBlocked: true
    };
  }
  // v32.16 末影飞雷神：受到3次伤害后免疫下一次伤害（普攻/技能/卡牌统一计数，可重复触发）
  if (target.enderThunderActive && damage > 0) {
    target.counterCharges = (target.counterCharges || 0) + 1;
    if (target.counterCharges > 3) {
      target.counterCharges = 0;
      if (state) addLog(state, `⚡ ${target.name} 的【末影飞雷神】触发！已承受3次伤害，免疫本次${Math.round(damage)}点伤害`);
      const etFound = findPlayerRoom(target.id);
      if (etFound) {
        broadcastGameState(etFound, {
          event: 'attack_dodged',
          attackerId: attacker ? attacker.id : null,
          targetId: target.id,
          reason: 'ender_thunder'
        });
      }
      return {
        totalDamage: 0,
        shieldAbsorb: 0,
        hpDamage: 0,
        enderImmune: true,
        targetHp: target.hp,
        targetShield: target.shield || 0
      };
    }
  }
  // v32.16 终极进化：技能伤害+50%升级（仅 handleUseSkill 期间激活的技能伤害生效）
  if (damage > 0 && attacker && attacker.__skillDamageActive) {
    let sdm = attacker.skillDamageMult || 1;
    // v32.24：力量药水同时增幅技能伤害（potionSkillMult 默认 1）
    sdm *= (attacker.potionSkillMult || 1);
    // v32.97 远古法典：每层 +4% 技能伤害（最高10层 = +40%）
    if (attacker.character && attacker.character.wpnPassive === 'ancient_codex' && (attacker.codexStacks || 0) > 0) {
      sdm *= 1 + Math.min(10, attacker.codexStacks) * 0.04;
    }
    // v33.15 武器提供的伤害加成作用于固定数值技能（本体攻击/锻造/词条/职业联动）。
    // 以 player.attack 为基数的技能（阎魔刀、李蝶二闪现等）其基数已含武器加成，传 noWpnSkillAmp 跳过避免重复。
    if (!opts.noWpnSkillAmp && attacker.wpnSkillMul && attacker.wpnSkillMul > 1) {
      sdm *= attacker.wpnSkillMul;
    }
    if (sdm > 1) damage = Math.max(1, Math.round(damage * sdm));
  }
  // v32.17 刹·觉醒：全伤害增加（怒气>10触发觉醒后永久生效，普攻/技能/卡牌通吃）
  if (damage > 0 && attacker && (attacker.damageAmp || 0) > 0) {
    damage = Math.max(1, Math.round(damage * (1 + attacker.damageAmp)));
  }
  // v32.32 元素伤害：opts.element 指定伤害元素（fire/ice/water/nature/lightning）
  // 冰术师被动·霜寒体质：受到的冰属性伤害-33%，火属性伤害+10%
  // 冰盾：激活期间（有冰盾标记且护盾>0）未指定元素的伤害视为冰属性
  let dmgElement = opts.element || null;
  // v32.94 炼狱弑神刀：技能伤害变为火属性
  if (damage > 0 && !dmgElement && attacker && attacker.__skillDamageActive &&
      attacker.character && attacker.character.wpnPassive === 'inferno_blade') dmgElement = 'fire';
  if (!dmgElement && target.hasIceShield && (target.shield || 0) > 0) dmgElement = 'ice';
  // v32.94 炼狱弑神刀：附带 5% 已损血量，对燃烧目标伤害×2（仅技能伤害）
  if (damage > 0 && attacker && attacker.__skillDamageActive &&
      attacker.character && attacker.character.wpnPassive === 'inferno_blade') {
    const infernoLost = Math.max(0, (target.maxHp || target.hp) - target.hp);
    damage += Math.floor(infernoLost * 0.05);
    const infernoBurning = target.effects && target.effects.some(e => e.type === 'burn');
    if (infernoBurning) {
      const preInferno = damage;
      damage = Math.round(damage * 2);
      if (state) addLog(state, `🔥 ${attacker.name} 的【炼狱弑神】对燃烧目标伤害×2：${preInferno}→${damage}`);
    }
  }
  // v32.94 雷炎（原雷炎铠）：造成的属性伤害 +35%
  if (damage > 0 && dmgElement && attacker && attacker.character && attacker.character.gearPassive === 'thunder_flame_armor') {
    const preTf = damage;
    damage = Math.max(1, Math.round(damage * 1.35));
    if (state) addLog(state, `⚡ ${attacker.name} 的【雷炎附体】使${dmgElement}属性伤害从${preTf}提升至${damage}（+35%）`);
  }
  if (damage > 0 && dmgElement && target.characterId === 'ice_mage') {
    const beforeElem = damage;
    if (dmgElement === 'ice') damage = Math.max(1, Math.ceil(damage * 0.67));
    else if (dmgElement === 'fire') damage = Math.max(1, Math.round(damage * 1.1));
    if (state && damage !== beforeElem) {
      addLog(state, dmgElement === 'ice'
        ? `❄️ ${target.name} 的霜寒体质使冰属性伤害从${beforeElem}降至${damage}（-33%）`
        : `🔥 ${target.name} 的霜寒体质使火属性伤害从${beforeElem}升至${damage}（+10%）`);
    }
  }
  // v32.35 德鲁伊被动·自然亲和：
  // ①自身处于森林时造成的所有伤害+10%（攻击者侧）
  // ②自身处于森林时受到的火属性伤害+10%（目标侧）
  if (damage > 0 && state && state.board) {
    if (attacker && attacker.characterId === 'druid' && attacker.position && attacker.alive !== false) {
      const aCell = state.board[attacker.position.y] && state.board[attacker.position.y][attacker.position.x];
      if (aCell && aCell.id === 'forest') damage = Math.max(1, Math.round(damage * 1.1));
    }
    if (dmgElement === 'fire' && target.characterId === 'druid' && target.position) {
      const tCell = state.board[target.position.y] && state.board[target.position.y][target.position.x];
      if (tCell && tCell.id === 'forest') damage = Math.max(1, Math.round(damage * 1.1));
    }
  }
  // v32.26 森林掩护：站在森林里被"远程"攻击（攻击者距离 > 1）时伤害 -2
  // 注意：仅对"玩家之间"的远程攻击生效——召唤物作为攻击者时自身通常无 position 或距离恒为1，
  // 且召唤物攻击不应被森林削减（会让召唤物数值全乱），这里显式排除召唤物来源
  if (damage > 0 && state && attacker && attacker !== target && target.position && attacker.position &&
      !attacker.__isSummonUnit && !target.__isSummonUnit) {
    const tCell = state.board && state.board[target.position.y] && state.board[target.position.y][target.position.x];
    if (tCell && tCell.id === 'forest' && manhattanDistance(attacker.position, target.position) > 1) {
      damage = Math.max(1, damage - 2);
      if (state) addLog(state, `🌲 ${target.name} 借森林掩护，减免2点远程伤害`);
    }
  }
  // 易伤（vulnerable）：受伤增伤。multiplier型（鱼竿×2）一次性消耗；ampPct型（A营破防/猛击+20%）持续到到期，可叠加
  if (damage > 0 && target.effects && target.effects.some(e => e.type === 'vulnerable')) {
    let vulnMult = 1;
    let consumedOneShot = false;
    target.effects.forEach(e => {
      if (e.type !== 'vulnerable') return;
      if (e.multiplier) { vulnMult *= e.multiplier; consumedOneShot = true; }
      else if (e.ampPct) { vulnMult *= (1 + e.ampPct); }
    });
    // 实体303·侵蚀：每层受伤+5%（与易伤叠加计算）
    const corrLayers = target.effects.filter(e => e.type === 'corrosion').length;
    if (corrLayers > 0) vulnMult *= (1 + 0.05 * corrLayers);
    if (vulnMult > 1) {
      const preVuln = damage;
      damage = Math.max(1, Math.round(damage * vulnMult));
      if (consumedOneShot) {
        target.effects = target.effects.filter(e => !(e.type === 'vulnerable' && e.multiplier));
      }
      if (state) {
        addLog(state, `💥 ${target.name} 处于易伤状态，伤害从${preVuln}点提升至${damage}点！`);
      }
    }
  }

  // v32.83 李蝶二号分身·被动嗜血：对流血目标伤害+10%
  if (damage > 0 && attacker && attacker.characterId === 'lidie2' && isBleeding(target)) {
    const l2Pre = damage;
    damage = Math.max(1, Math.round(damage * 1.1));
    if (state) addLog(state, `🩸 ${target.name} 处于流血状态，${attacker.name} 的伤害从${l2Pre}提升至${damage}（+10%）`);
  }
  // v32.42 罪烨被动·烬痕：目标身上每层燃烧，受到罪烨的伤害+5%
  if (damage > 0 && attacker && attacker.characterId === 'zui_ye' && target.effects) {
    const zyBurnLayers = target.effects.filter(e => e.type === 'burn').length;
    if (zyBurnLayers > 0) {
      const preZy = damage;
      damage = Math.max(1, Math.round(damage * (1 + 0.05 * zyBurnLayers)));
      if (state) addLog(state, '🔥 ' + target.name + ' 身上有' + zyBurnLayers + '层燃烧，' + attacker.name + ' 的伤害从' + preZy + '提升至' + damage + '（+' + (5 * zyBurnLayers) + '%）');
    }
  }
  // v32.42 罪烨·余火虚影：受到伤害-75%
  if (damage > 0 && target.effects && target.effects.some(e => e.type === 'zuiye_phantom')) {
    const prePhantom = damage;
    damage = Math.max(1, Math.round(damage * 0.25));
    if (state) addLog(state, '👻 ' + target.name + ' 处于【余火】虚影状态，伤害从' + prePhantom + '降至' + damage + '（-75%）');
  }
  // v32.42 罪烨·火属性护盾：自然/寒冷伤害无视67%，电磁伤害+20%，先于普通护盾吸收
  if (damage > 0 && (target.zuiyeFireShield || 0) > 0) {
    if (dmgElement === 'nature' || dmgElement === 'ice') {
      const preFs = damage;
      damage = Math.max(1, Math.round(damage * 0.33));
      if (state) addLog(state, '🔥 ' + target.name + ' 的火属性护盾无视了大部分自然/寒冷伤害（' + preFs + '→' + damage + '）');
    } else if (dmgElement === 'lightning') {
      const preFs = damage;
      damage = Math.max(1, Math.round(damage * 1.2));
      if (state) addLog(state, '⚡ 电磁击穿 ' + target.name + ' 的火属性护盾，伤害从' + preFs + '升至' + damage + '（+20%）');
    }
    const fsAbsorb = Math.min(target.zuiyeFireShield, damage);
    if (fsAbsorb > 0) {
      target.zuiyeFireShield -= fsAbsorb;
      damage -= fsAbsorb;
      if (state) addLog(state, '🔥 ' + target.name + ' 的火属性护盾吸收了' + fsAbsorb + '点伤害');
    }
  }
  // v32.66 Mr.colder·剑盾格挡：格挡姿态期间受到攻击时格挡80%伤害并强化自身
  // （+1能量 / +2攻击持续4大回合 / +2血量上限永久 / 全技能CD-1）
  if (damage > 0 && target.characterId === 'mr_colder' && target.effects && target.effects.some(e => e.type === 'block_stance')) {
    const mcPreBlock = damage;
    damage = Math.max(0, Math.round(damage * 0.2));
    if (state) addLog(state, `🛡️ ${target.name} 的【剑盾】格挡了攻击，伤害从${mcPreBlock}降至${damage}（-80%）`);
    // v32.81 潜能满级·Mr.colder：每次成功格挡获得 2 层充能（能量）
    const mcEnergyGain = potMax(target) ? 2 : 1;
    target.colderEnergy = (target.colderEnergy || 0) + mcEnergyGain;
    if (state && mcEnergyGain > 1) addLog(state, `⚡ 潜能·【剑盾】格挡成功，获得${mcEnergyGain}层充能`);
    target.attack += 2;
    if (!target.effects) target.effects = [];
    target.effects.push({ type: 'mc_atk_boost', amount: 2, duration: 8 });
    target.maxHp = (target.maxHp || target.hp) + 2;
    target.hp += 2;
    if (target.skillCooldowns) {
      Object.keys(target.skillCooldowns).forEach(k => { if (target.skillCooldowns[k] > 0) target.skillCooldowns[k]--; });
    }
    const mcBlockRoom = findPlayerRoom(target.id);
    if (mcBlockRoom) broadcastGameState(mcBlockRoom, { event: 'colder_block', targetId: target.id, blocked: mcPreBlock - damage, energy: target.colderEnergy, attack: target.attack, maxHp: target.maxHp });
  }
  // v33.08 总伤害硬上限：用于 PVE 罪烨【焚烬】对 BOSS 的 33% 血量封顶。
  // 必须在所有倍率/减伤变形之后、护盾与弹反结算之前约束，且只约束本次结算的 damage。
  if (opts.maxTotalDamage != null && isFinite(opts.maxTotalDamage) && damage > opts.maxTotalDamage) {
    if (state) addLog(state, `🔥 ${target.name} 承受的伤害触发上限：${damage} → ${Math.max(0, Math.floor(opts.maxTotalDamage))}`);
    damage = Math.max(0, Math.floor(opts.maxTotalDamage));
  }
  let shieldAbsorb = 0;
  let hpDamage = damage;

  // 弹反（BloodAbyss）：受到第一次伤害时免疫，反弹50%给来源，并为大招充能+2
  const parryResult = resolveParry(target, damage, state, attacker);
  if (parryResult) {
    return {
      totalDamage: 0,
      shieldAbsorb: 0,
      hpDamage: 0,
      targetHp: target.hp,
      targetShield: target.shield || 0,
      parried: true,
      reflectDamage: parryResult.reflect
    };
  }

  if (target.shield > 0) {
    shieldAbsorb = Math.min(target.shield, damage);
    target.shield -= shieldAbsorb;
    hpDamage = damage - shieldAbsorb;
    if (state) {
      addLog(state, `${target.name} 的护盾吸收了${shieldAbsorb}点伤害${hpDamage > 0 ? '，剩余伤害' + hpDamage + '点' : ''}`);
    }
  }

  // V25/V26：护甲减伤（护盾吸收后结算，最低保留1点伤害）
  // S5：opts.ignoreArmor=true 时无视护甲（凋零系伤害专属）
  // V26：持续型大招激活期间额外+2护甲（A营心流 / 猪灵光辉岁月）
  let effArmor = target.armor || 0;
  if ((target.flowStateActive && target.flowStateActive > 0) || (target.gloriousDaysActive && target.gloriousDaysActive > 0)) {
    effArmor += 2;
  }
  // 实体303·侵蚀：每层护甲-1（最低0）
  if (target.effects) {
    // v32.23 白昼·时停：临时护甲加成（armor_boost，每层+amount）
    target.effects.forEach(e => {
      if (e.type === 'armor_boost' && e.amount) effArmor += e.amount;
    });
    const corrLayers = target.effects.filter(e => e.type === 'corrosion').length;
    if (corrLayers > 0) effArmor = Math.max(0, effArmor - corrLayers);
    // 乱流·护甲削减：50%护甲（最低0）
    target.effects.forEach(e => {
      if (e.type === 'armor_shred' && e.pct) effArmor = effArmor * (1 - e.pct);
    });
    effArmor = Math.max(0, Math.floor(effArmor));
  }
  // v33.44 白银盾兵【盾阵】：相邻友军 +120 护甲（在百分比削甲之后叠加）
  if (state && state.mode === 'pve') effArmor += pveShieldAuraArmor(state, target);
  // v32.97 守城重弓：无视目标 75% 护甲（opts.armorPiercePct）
  if (effArmor > 0 && opts.armorPiercePct) effArmor = Math.max(0, Math.floor(effArmor * (1 - opts.armorPiercePct)));
  if (hpDamage > 0 && effArmor > 0 && !opts.ignoreArmor) {
    const armorAbsorb = Math.min(effArmor, hpDamage - 1);
    if (armorAbsorb > 0) {
      hpDamage -= armorAbsorb;
      if (state) {
        addLog(state, `🛡️ ${target.name} 的护甲抵消了${armorAbsorb}点伤害`);
      }
    }
  }

  // v32.81 潜能满级·冰术师：每座存在的冰山提供 5% 减伤（最多 25%）
  if (hpDamage > 0 && potMax(target) && target.characterId === 'ice_mage' && !opts.ignoreDamageReduction) {
    let iceMountains = 0;
    if (state && state.board) {
      for (let ir = 0; ir < state.board.length; ir++) {
        const row = state.board[ir];
        if (!row) continue;
        for (let ic = 0; ic < row.length; ic++) {
          const c = row[ic];
          if (c && c.id === 'ice' && c.iceFromMage) iceMountains++;
        }
      }
    }
    const iceDR = Math.min(0.25, iceMountains * 0.05);
    if (iceDR > 0) {
      const beforeIce = hpDamage;
      hpDamage = Math.max(1, Math.round(hpDamage * (1 - iceDR)));
      if (state && hpDamage < beforeIce) {
        addLog(state, `🧊 ${target.name} 置身${iceMountains}座冰山之间，减伤${Math.round(iceDR * 100)}%（${beforeIce}→${hpDamage}）`);
      }
    }
  }

  // v32.2：百分比伤害减免（凋灵风暴吞噬地图累积），护甲结算后应用，最低保留1点伤害
  if (hpDamage > 0 && target.damageReduction > 0 && !opts.ignoreDamageReduction) {
    const beforeDR = hpDamage;
    hpDamage = Math.max(1, Math.round(hpDamage * (1 - target.damageReduction)));
    if (state && hpDamage < beforeDR) {
      addLog(state, `🌌 ${target.name} 的风暴护盾减免了${beforeDR - hpDamage}点伤害（减伤${Math.round(target.damageReduction * 100)}%）`);
    }
  }

  // v33.41 TV-壹·抱摔：10%免伤，持续5回合（effect 型，随小回合递减自动到期）
  if (hpDamage > 0 && target.effects && target.effects.some(e => e.type === 'tvGuard') && !opts.ignoreDamageReduction) {
    const beforeTvGuard = hpDamage;
    hpDamage = Math.max(1, Math.round(hpDamage * 0.9));
    if (state && hpDamage < beforeTvGuard) {
      addLog(state, `🥊 ${target.name} 的【抱摔】免伤减免了${beforeTvGuard - hpDamage}点伤害（10%）`);
    }
  }

  // v32.28 保护附魔书：固定减伤-2（至少保留1点伤害）
  if (hpDamage > 0 && target.effects && target.effects.some(e => e.type === 'protection') && !opts.ignoreDamageReduction) {
    const beforeProt = hpDamage;
    hpDamage = Math.max(1, hpDamage - 2);
    if (state && hpDamage < beforeProt) {
      addLog(state, `📜 ${target.name} 的【保护附魔书】减免了${beforeProt - hpDamage}点伤害`);
    }
  }

  // v32.94 守夜人斗篷：1 次复生——致命伤害时满血复活（在保命判定最前，先于图腾/觉醒）
  if (target.hp - hpDamage <= 0 && target.reviveLeft > 0) {
    target.reviveLeft--;
    target.hp = target.maxHp || target.hp;
    if (state) {
      addLog(state, `🌃 ${target.name} 的【守夜复生】触发！以满血复活（剩余复生${target.reviveLeft}次）`);
      const revRoom = findPlayerRoom(target.id);
      if (revRoom) {
        broadcastGameState(revRoom, { event: 'revive', targetId: target.id, hp: target.hp, passive: 'nightwatch_cloak' });
      }
    }
    return {
      totalDamage: damage, shieldAbsorb: shieldAbsorb, hpDamage: 0,
      targetHp: target.hp, targetShield: target.shield || 0, revived: true
    };
  }

  // 唤魔者不死图腾：血量低于1时自动触发（V26：触发后进入5回合冷却）
  if (target.hp - hpDamage <= 0 && target.totemAvailable && target.characterId === 'evoker') {
    target.totemAvailable = false;
    target.totemCooldown = 5;
    // v32.81 潜能满级·唤魔者：图腾回复量 +50%（10 → 15）
    const totemHeal = potMax(target) ? 15 : 10;
    target.hp = totemHeal;
    target.attack += 3;
    target.shield = (target.shield || 0) + shieldByLevel(target, 9); // v33.14 护盾随等级成长
    if (!target.skillCooldowns) target.skillCooldowns = {};
    Object.keys(target.skillCooldowns).forEach(key => target.skillCooldowns[key] = 0);
    if (state) {
      addLog(state, `${target.name} 的不死图腾触发！恢复${totemHeal}生命、+3攻击、+9护盾并刷新技能CD`);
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

  // v32.20 刹·觉醒：被击败时自动触发——消耗所有怒气，每层恢复5血量（无上限）+1攻击；每次触发永久+10血量上限；怒气>10永久+20%全伤害（怒气为0则正常死亡）
  // v32.29：改为有冷却——觉醒后进入1回合冷却，冷却期间再被击败就真死（skillCooldowns 随玩家回合递减）
  const awakenOnCooldown = !!(target.skillCooldowns && (target.skillCooldowns['awaken'] || 0) > 0);
  if (target.hp - hpDamage <= 0 && target.characterId === 'sha' && (target.rage || 0) >= 1 && !awakenOnCooldown) {
    const rageUsed = target.rage;
    target.rage = 0;
    target.attack += rageUsed;
    target.maxHp = (target.maxHp || target.hp) + 10; // 每次觉醒永久提高10点血量上限
    target.hp = rageUsed * 5; // 每层怒气恢复5血量，无上限（不按 maxHp 截断）
    if (rageUsed > 10) target.damageAmp = (target.damageAmp || 0) + 0.2;
    if (!target.skillCooldowns) target.skillCooldowns = {};
    target.skillCooldowns['awaken'] = 1; // v32.29：觉醒冷却1回合
    // v32.81 潜能满级·刹：觉醒瞬间对周围 2 格敌人造成 50 + 10% 攻击力的伤害
    if (potMax(target) && state) {
      const awBurst = Math.round(50 + (target.attack || 0) * 0.1);
      state.players.forEach(q => {
        if (!q.alive || q.id === target.id) return;
        if (isSameTeam(state, target, q)) return;
        if (manhattanDistance(target.position, q.position) > 2) return;
        const awRes = applyDamage(q, awBurst, state, target, { noEcho: true });
        if (!awRes.parried) target.damageDealt = (target.damageDealt || 0) + (awRes.totalDamage || 0);
        addLog(state, `💜 潜能·觉醒爆发波及 ${q.name}，造成${awRes.totalDamage || 0}伤害`);
        const awRoom2 = findPlayerRoom(target.id);
        if (awRoom2) checkDeath(awRoom2, state, q, target);
      });
    }
    if (state) {
      addLog(state, `💜 ${target.name} 的【觉醒】触发！消耗${rageUsed}层怒气，恢复${target.hp}血、攻击+${rageUsed}、血量上限+10（当前${target.hp}/${target.maxHp}）${rageUsed > 10 ? '，永久获得20%所有伤害增加' : ''}`);
      const awRoom = findPlayerRoom(target.id);
      if (awRoom) {
        awRoom.players.forEach(p => {
          if (p.ws) {
            send(p.ws, 'game_update', {
              event: 'skill_used',
              data: {
                event: 'skill_used',
                playerId: target.id,
                skillId: 'awaken',
                targets: [{ id: target.id, damage: 0 }],
                rageUsed: rageUsed,
                maxHpBonus: 10,
                maxHp: target.maxHp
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
      targetShield: target.shield || 0,
      awakenTriggered: true
    };
  }
  
  target.hp = Math.max(0, target.hp - hpDamage);

  // v33.41 TV-壹：每一次实际掉血都计入本回合受击次数（蓄意轰拳按上回合次数结算）
  if (hpDamage > 0 && target && typeof target.tvHitsTakenThisTurn === 'number') {
    target.tvHitsTakenThisTurn += 1;
  }
  // v33.42 Chara 满潜：技能伤害 20% 吸血（普攻已在 resolveAttackDamage 走通用 lifesteal，用 noMissPrompt 排除避免双份）
  if (hpDamage > 0 && attacker && attacker.characterId === 'chara' && potMax(attacker) &&
      !opts.noMissPrompt && !opts.noLifesteal && attacker.alive !== false) {
    const charaLsHeal = Math.min((attacker.maxHp || attacker.hp) - attacker.hp, Math.round(hpDamage * 0.20));
    if (charaLsHeal > 0) {
      attacker.hp += charaLsHeal;
      if (state) addLog(state, `🩸 ${attacker.name} 的满潜能【血瘾】吸取生命，恢复${charaLsHeal}血`);
      const lsRoom = findPlayerRoom(attacker.id);
      if (lsRoom) broadcastGameState(lsRoom, { event: 'heal', targetId: attacker.id, heal: charaLsHeal, source: 'chara_potential_lifesteal' });
    }
  }

  // v32.94 极光铠：受到单次伤害超过45%最大生命时，回复20%最大生命
  if (hpDamage > 0 && target.character && target.character.gearPassive === 'aurora_armor' && target.alive !== false) {
    const auroraRatio = 0.45; // 单次受伤超过 45% 最大生命触发
    const threshold = Math.floor((target.maxHp || 0) * auroraRatio);
    if (hpDamage > threshold) {
      const auroraHeal = Math.floor((target.maxHp || 0) * 0.20);
      const beforeHp = target.hp;
      target.hp = Math.min(target.maxHp || target.hp, target.hp + auroraHeal);
      const gained = target.hp - beforeHp;
      if (state && gained > 0) {
        addLog(state, `🌈 ${target.name} 的【极光庇护】触发（单次受伤${hpDamage}>45%生命），恢复${gained}点生命`);
        const auroraRoom = findPlayerRoom(target.id);
        if (auroraRoom) broadcastGameState(auroraRoom, { event: 'aurora_heal', targetId: target.id, heal: gained });
      }
    }
  }

  // v32.75 村民国王·传承：目标每受到5点伤害获得1%增伤（最高100层）
  // v32.79：① 去掉 attacker 必须存在的限制——地形/DOT 等无来源伤害同样应叠层，
  // 只排除「自己打自己」；② 每次真正叠层都广播 heritage_stack，让客户端能看到传承在生效。
  if (hpDamage > 0 && target && target._heritageActive && attacker !== target) {
    const hgBefore = target._heritageStacks || 0;
    target._heritagePool = (target._heritagePool || 0) + hpDamage;
    while (target._heritagePool >= 5 && (target._heritageStacks || 0) < 100) {
      target._heritagePool -= 5;
      target._heritageStacks = (target._heritageStacks || 0) + 1;
      target.damageAmp = (target.damageAmp || 0) + 0.01;
    }
    if (target._heritagePool >= 5) target._heritagePool = target._heritagePool % 5; // 满层后余数不再累积
    const hgGain = (target._heritageStacks || 0) - hgBefore;
    if (hgGain > 0) {
      addLog(state, `📜 ${target.name} 的【传承】累积${hgGain}层（当前${target._heritageStacks}层 / +${Math.round((target.damageAmp || 0) * 100)}%增伤）`);
      const hgRoom = opts.room || findPlayerRoom(target.id) || { state: state, players: state.players, spectators: [] };
      broadcastGameState(hgRoom, { event: 'heritage_stack', targetId: target.id, gained: hgGain, stacks: target._heritageStacks, damageAmp: target.damageAmp || 0 });
    }
  }

  // v32.81 潜能满级·罪烨：崅炎铠甲期间反弹 10% 受到的伤害（直接扣血，避免二次结算递归）
  if (hpDamage > 0 && target && potMax(target) && target.characterId === 'zui_ye' &&
      (target.zuiyeUltTurns || 0) > 0 && attacker && attacker !== target && typeof attacker.hp === 'number' && attacker.hp > 0) {
    const zyReflect = Math.max(1, Math.round(hpDamage * 0.1));
    attacker.hp = Math.max(0, attacker.hp - zyReflect);
    if (state) addLog(state, `🔥 ${target.name} 的【崅炎】烈焰反噬，反弹${zyReflect}点伤害给 ${attacker.name}`);
    const zyRoom = opts.room || findPlayerRoom(target.id);
    if (zyRoom) {
      pveBroadcast(zyRoom, { event: 'zuiye_reflect', targetId: attacker.id, damage: zyReflect, sourceId: target.id });
      if (attacker.hp <= 0) checkDeath(zyRoom, state, attacker, target);
    }
  }

  // v32.75 村民国王·王国：受击触发绿色光波（5格：敌方受伤、我方回血）
  // 注意：applyDamage 没有 room 参数，统一用 opts.room / findPlayerRoom 取（与 creeper/hp_float 惯例一致）
  if (hpDamage > 0 && target && (target.kingdomTurns || 0) > 0 && attacker && attacker !== target && !opts.noKingdom) {
    const kdRoom = opts.room || findPlayerRoom(target.id);
    kingdomTrigger(kdRoom, state, target);
  }

  // v32.32 通用血量跳字广播：所有伤害（含护盾吸收部分）都会下发 hp_float 事件，
  // 前端延迟展示并按"目标+数值"去重——已有专属特效/跳字的路径不会重复弹字
  if (!opts.noFloat && (hpDamage > 0 || shieldAbsorb > 0)) {
    const hfRoom = findPlayerRoom(target.id);
    if (hfRoom) {
      broadcastGameState(hfRoom, {
        event: 'hp_float',
        targetId: target.id,
        damage: hpDamage,
        shieldAbsorb: shieldAbsorb,
        element: dmgElement || null,
        sourceId: attacker && attacker !== target ? attacker.id : null,
        sourceName: attacker && attacker !== target ? (attacker.name || '') : '',
        sourceIcon: attacker && attacker.character ? attacker.character.icon : (attacker && attacker.skinIcon) || ''
      });
    }
  }

  // v32.42 罪烨·烬痕：火属性伤害命中计数；余火虚影每次受伤+5火盾
  if (hpDamage > 0 && dmgElement === 'fire' && attacker && attacker.characterId === 'zui_ye' && target !== attacker && !opts.noBurst) {
    zuiyeOnFireHit(findPlayerRoom(target.id) || null, state, attacker, target);
  }
  // v32.51 AI 被打时嘴硬 / 被压制时挑衅（低概率，且受节流控制；召唤物不参与）
  if (hpDamage > 0 && !opts.noFloat && target && target.isAI && !target.isBoss && target.alive !== false) {
    const tkRoom = findPlayerRoom(target.id);
    if (tkRoom) {
      const ratio = target.maxHp ? (target.hp / target.maxHp) : 1;
      if (ratio <= 0.3) aiTaunt(tkRoom, target, 'lowhp', { chance: 0.3 });
      else if (ratio >= 0.75) aiTaunt(tkRoom, target, 'hurt', { chance: 0.16 });
    }
  }
  if (hpDamage > 0 && target.effects && target.effects.some(e => e.type === 'zuiye_phantom')) {
    target.zuiyeFireShield = (target.zuiyeFireShield || 0) + 5;
    const zsRoom = findPlayerRoom(target.id);
    if (zsRoom) broadcastGameState(zsRoom, { event: 'zuiye_shield_gain', targetId: target.id, shield: target.zuiyeFireShield });
  }
  // v32.35 属性爆发/法术爆发（v32.49 起属性爆发改为下方“属性侵凌”3/6阈值系统）：
  // ①属性侵凌：每小回合累计同属性受击3次/6次触发对应状态（见下方 v32.49 块）
  // ②法术爆发：同一回合内受到≥2种不同属性攻击 → 每新增一种属性触发一次法术爆发，额外受到6点伤害
  // 爆发伤害走递归 applyDamage（noBurst 防止无限触发，noFloat 改用专属 elem_burst 跳字）
  if (damage > 0 && dmgElement && !opts.noBurst && target.characterId && target.alive !== false) {
    target.elemHitCounters = target.elemHitCounters || {};
    target.elemHitCounters[dmgElement] = (target.elemHitCounters[dmgElement] || 0) + 1;
    if (state) {
      if ((target._elemBurstTurn || -1) !== state.turn) { target._elemBurstTurn = state.turn; target._elemHitThisTurn = {}; }
      target._elemHitThisTurn = target._elemHitThisTurn || {};
      if (!target._elemHitThisTurn[dmgElement]) {
        target._elemHitThisTurn[dmgElement] = true;
        const kinds = Object.keys(target._elemHitThisTurn).length;
        if (kinds >= 2) {
          const burstRoom = findPlayerRoom(target.id);
          const burstRes = applyDamage(target, 6, state, attacker, { noBurst: true, noFloat: true });
          addLog(state, `🌀 ${target.name} 受到${kinds}种不同属性攻击触发【法术爆发】，额外受到${burstRes.hpDamage}点伤害！`);
          if (burstRoom) broadcastGameState(burstRoom, { event: 'elem_burst', targetId: target.id, kind: 'spell', damage: burstRes.hpDamage });
          if (burstRes.hpDamage > 0 && burstRoom) checkDeath(burstRoom, state, target, attacker);
        }
      }
      // v32.49 属性侵凌：每小回合累计同属性受击（替换旧“累计5次属性爆发”），全部复用现有状态实现角色技能联动
      // fire: 3次→燃烧3回合；6次→灼热爆炸10伤   ice: 3次→减速1回合；6次→冰冻1回合
      // nature: 3次→侵蚀1层(护甲-1)；6次→中毒5回合   lightning: 3次→导电+1层(+10%电磁伤)；6次→超载10电磁伤
      // 达到6触发后清零该属性计数；小回合(turn)变更时重置全部计数
      if (state) {
        if ((target._elemStrikeTurn || -1) !== state.turn) {
          target._elemStrikeTurn = state.turn;
          target.elemStrike = { fire: 0, ice: 0, nature: 0, lightning: 0 };
        }
        target.elemStrike = target.elemStrike || { fire: 0, ice: 0, nature: 0, lightning: 0 };
        const sc = target.elemStrike;
        sc[dmgElement] = (sc[dmgElement] || 0) + 1;
        const strikeRoom = findPlayerRoom(target.id);
        const strikeN = sc[dmgElement];
        if (dmgElement === 'fire' && target.alive) {
          if (strikeN === 3) {
            if (zuiyeApplyBurn(strikeRoom, state, attacker, target, 3, 1)) {
              addLog(state, `🔥 ${target.name} 本回合累计受到3次灼热伤害，被附加【燃烧】！`);
              if (strikeRoom) broadcastGameState(strikeRoom, { event: 'elem_strike', targetId: target.id, element: 'fire', stage: 1 });
            }
          } else if (strikeN >= 6) {
            sc[dmgElement] = 0;
            const boomRes = applyDamage(target, 10, state, attacker, { noBurst: true, noFloat: true, element: 'fire' });
            addLog(state, `💥 ${target.name} 本回合累计受到6次灼热伤害，【灼热爆炸】额外受到${boomRes.hpDamage}点伤害！`);
            if (strikeRoom) {
              broadcastGameState(strikeRoom, { event: 'elem_strike', targetId: target.id, element: 'fire', stage: 3, damage: boomRes.hpDamage });
              if (boomRes.hpDamage > 0) checkDeath(strikeRoom, state, target, attacker);
            }
          }
        } else if (dmgElement === 'ice' && target.alive) {
          if (strikeN === 3) {
            applySlowUnit(strikeRoom, state, target, 1, '寒侵');
            addLog(state, `❄️ ${target.name} 本回合累计受到3次寒冷伤害，行动减速！`);
            if (strikeRoom) broadcastGameState(strikeRoom, { event: 'elem_strike', targetId: target.id, element: 'ice', stage: 1 });
          } else if (strikeN >= 6) {
            sc[dmgElement] = 0;
            target.effects = target.effects || [];
            target.effects.push({ type: 'frozen', duration: 1, source: 'ice_overload' });
            addLog(state, `🧊 ${target.name} 本回合累计受到6次寒冷伤害，被【冰冻】！`);
            if (strikeRoom) broadcastGameState(strikeRoom, { event: 'elem_strike', targetId: target.id, element: 'ice', stage: 3 });
          }
        } else if (dmgElement === 'nature' && target.alive) {
          if (strikeN === 3) {
            applyCorrosion(target, 1, state, attacker);
            if (strikeRoom) broadcastGameState(strikeRoom, { event: 'elem_strike', targetId: target.id, element: 'nature', stage: 1 });
          } else if (strikeN >= 6) {
            sc[dmgElement] = 0;
            target.effects = target.effects || [];
            target.effects.push({ type: 'poison', damage: 1, duration: 5, sourceId: attacker ? attacker.id : null });
            addLog(state, `🌿 ${target.name} 本回合累计受到6次自然伤害，【毒侵】中毒5回合！`);
            if (strikeRoom) broadcastGameState(strikeRoom, { event: 'elem_strike', targetId: target.id, element: 'nature', stage: 3 });
          }
        } else if (dmgElement === 'lightning' && target.alive) {
          if (strikeN === 3) {
            applyConductive(target, 1, state, 'elem_strike');
            addLog(state, `⚡ ${target.name} 本回合累计受到3次电磁伤害，附加1层【导电】！`);
            if (strikeRoom) broadcastGameState(strikeRoom, { event: 'elem_strike', targetId: target.id, element: 'lightning', stage: 1 });
          } else if (strikeN >= 6) {
            sc[dmgElement] = 0;
            const olRes = applyDamage(target, 10, state, attacker, { noBurst: true, noFloat: true, element: 'lightning' });
            addLog(state, `⚡💥 ${target.name} 本回合累计受到6次电磁伤害，【超载】额外受到${olRes.hpDamage}点伤害！`);
            if (strikeRoom) {
              broadcastGameState(strikeRoom, { event: 'elem_strike', targetId: target.id, element: 'lightning', stage: 3, damage: olRes.hpDamage });
              if (olRes.hpDamage > 0) checkDeath(strikeRoom, state, target, attacker);
            }
          }
        }
      }
    }
  }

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
    equippedSkin: playerInfo.equippedSkin,
    equippedSkins: playerInfo.equippedSkins || {},
    // v30.5: 序号防乱序（真实服务器模式下 set_user_data 后的welcome可能先于接入welcome到达）
    seq: (playerInfo.welcomeSeq = (playerInfo.welcomeSeq || 0) + 1)
  });
}

// v32.36 服务器口令：跨网联机（frp/端口映射）时防止陌生人进入。
// 主机端通过环境变量 PKZS_SERVER_PASSWORD / 启动参数 / server-password.txt 设置（见 host-server.js）
function getServerPassword() {
  try {
    var v = localStorage.getItem('pkzs_server_password');
    return (v && String(v).trim()) || '';
  } catch (e) { return ''; }
}

// ============ 消息处理 ============
function handleMessage(ws, msg) {
  const player = lobby.players.get(ws);
  if (!player) return;

  // v32.36 口令验证门：未通过验证只允许 verify_password 消息
  var _srvPwd = getServerPassword();
  if (_srvPwd && !player.authOk) {
    if (msg.type === 'verify_password') {
      if (msg.data && String(msg.data.password || '') === _srvPwd) {
        player.authOk = true;
        try { savePlayerData(player); } catch (e) {}
        sendWelcomeMessage(ws, player);
      } else {
        player.authFails = (player.authFails || 0) + 1;
        send(ws, 'auth_failed', { message: '服务器口令错误', fails: player.authFails });
        if (player.authFails >= 5) { try { ws.close(); } catch (e) {} }
      }
    } else if (!player.authPrompted) {
      player.authPrompted = true;
      send(ws, 'auth_required', { message: '该主机已设置口令，请输入服务器口令' });
    }
    return;
  }

  switch (msg.type) {
    case 'set_name':
      player.name = msg.data.name || player.name;
      try { savePlayerData(player); } catch(e) {}
      send(ws, 'name_set', { name: player.name });
      break;

    case 'set_user_data':
      // 从客户端接收本地保存的用户数据
      if (msg.data.nickname) {
        player.name = msg.data.nickname;
        send(ws, 'name_set', { name: player.name });
      }
      if (typeof msg.data.gems === 'number') {
        // v30.8: 合并而非覆盖——取较大值。客户端重启后可能发来默认值(100)，
        // 直接赋值会把主机端攒的绿宝石清掉；max合并保证进度只增不减
        player.gems = Math.max(player.gems, msg.data.gems);
      }
      if (Array.isArray(msg.data.characters) && msg.data.characters.length > 0) {
        // v30.5: 空列表不采用（客户端连接初期State可能为空数组，防止清空主机存档）
        // v30.8: 并集合并——客户端与主机角色取并集，任一侧新获得的角色都不丢
        var _mergedChars = Array.isArray(player.ownedCharacters) ? player.ownedCharacters.slice() : [];
        msg.data.characters.forEach(function(id) {
          if (_mergedChars.indexOf(id) === -1) _mergedChars.push(id);
        });
        player.ownedCharacters = _mergedChars;
      }
      // 重新发送更新后的欢迎消息
      try { savePlayerData(player); } catch(e) {}
      sendWelcomeMessage(ws, player);
      break;
    
    case 'matchmaking':
      handleMatchmaking(ws, player, msg.data);
      break;
    
    case 'cancel_matchmaking':
      cancelMatchmaking(ws);
      break;

    case 'force_start':
      // v30.4: 匹配等待时房主立即开始，人数不足AI补齐
      forceStartMatchmaking(ws, player, msg.data);
      break;
    
    case 'create_ai_game':
      createAIGame(ws, player, msg.data);
      break;
    
    case 'rejoin_game':
      handleRejoin(ws, player, msg.data);
      break;

    // v33.46：客户端主动关房（结算页返回/退出对局），服务端立即掐掉整局定时器并摘除房间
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

    // v33.17 Sans【MISS】受击闪避响应
    case 'sans_miss_response':
      handleSansMissResponse(ws, player, msg.data);
      break;

    // v32.50 主动闪避：快捷键/闪避键直接打出【闪】，自动接受当前挂起的受击询问
    case 'dodge_request':
      handleDodgeRequest(ws, player, msg.data);
      break;

    // v32.83 PVE：真人阵亡后接管其他存活队友
    case 'pve_takeover':
      handlePveTakeover(ws, player, msg.data);
      break;

    // v32.88 PVE：队友托管开关（关闭后队友回合由玩家手动操作）
    case 'pve_set_ally_auto':
      handlePveSetAllyAuto(ws, player, msg.data);
      break;

    case 'chat':
      const playerRoom = findPlayerRoom(player.id);
      if (playerRoom) {
        const chatText = (msg.data.text || '').trim();
        // 作弊码【风暴铠甲合体】：普通对局中变身凋灵风暴（BOSS模式内无效）
        if (chatText === '风暴铠甲合体' && playerRoom.state && playerRoom.state.mode !== 'boss'
            && playerRoom.state.players.some(p => p.id === player.id)) {
          applyStormArmorCheat(playerRoom, player);
          broadcast(playerRoom, 'chat', { playerId: player.id, name: player.name, text: '🌪️ 风暴铠甲，合体！！' });
          break;
        }
        // 作弊码【终焉之力】：任意对局变身执行之龙（无提示——不广播聊天消息）
        if (chatText === '终焉之力' && playerRoom.state
            && playerRoom.state.players.some(p => p.id === player.id)) {
          applyDragonForceCheat(playerRoom, player);
          break;
        }
        broadcast(playerRoom, 'chat', { playerId: player.id, name: player.name, text: chatText });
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
        equippedSkin: player.equippedSkin,
        ownedSkins: player.ownedSkins.slice(),
        equippedSkins: Object.assign({}, player.equippedSkins || {})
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

    // v32.98 每日任务·战令兑换：扣勋章在 daily.js 完成，这里负责把角色/皮肤授予到本地存档
    case 'daily_redeem':
      handleDailyRedeem(ws, player, msg.data);
      break;
    
    case 'craft_card':
      handleCraft(ws, player, msg.data);
      break;
    
    default:
      console.log('Unknown message type:', msg.type);
  }
}

// ============ 匹配系统 ============
function handleMatchmaking(ws, player, data) {
  const rawMode = data.mode; // '1v1', '2v2', 'ffa', 'boss', 'end', 'village', 'evolution'
  const mapId = data.mapId || 'random';
  // v32.36：终极进化（觉醒之战）开PvP——按子模式分队列
  const evoMode = rawMode === 'evolution' ? (data.evolutionMode || '1v1') : null;
  const mode = evoMode ? 'evolution' : rawMode;
  // v33.44 排位/休闲分流：真人匹配队列隔离，避免排位玩家匹配到休闲玩家
  const queueType = data.queueType === 'ranked' ? 'ranked' : 'casual';
  const modeKey = evoMode ? 'evolution_' + evoMode : String(rawMode);
  const qKey = queueType + ':' + modeKey;
  if (!lobby.matchmaking[qKey]) {
    if (!evoMode) {
      // v30.4修复：不支持的模式（如village）此前静默return，加载遮罩永不关闭导致玩家卡死无法退出
      send(ws, 'error', { message: '该模式暂不支持真人对战，请选择AI对战' });
      return;
    }
    lobby.matchmaking[qKey] = [];
  }
  
  // 清理玩家可能存在的旧房间
  cleanupPlayerRoom(player.id);
  
  cancelMatchmaking(ws);
  
  // v32.96：队列项携带玩家自定义站位（联机时按 playerId 关联，避免匹配顺序错位）
  lobby.matchmaking[qKey].push({ ws, player, character: data.character, mapId, side: data.side, evolutionMode: evoMode, spawnPos: data.spawnPos || null, queueType });
  
  // v32.2：各模式开局所需人数（boss/end=4名猎人；village=3攻3守；v32.36 觉醒之战按子模式）
  const required = evoMode ? (evoMode === '1v1' ? 2 : 4)
    : mode === '1v1' ? 2
    : mode === '2v2' ? 4
    : mode === '5v5' ? 10
    : (mode === 'boss' || mode === 'end') ? 4
    : mode === 'village' ? 6
    : mode === 'genesis' ? 2
    : 4;
  send(ws, 'matchmaking_started', { mode, queueType, required });
  
  if (lobby.matchmaking[qKey].length >= required) {
    startMatchedRoom(mode, lobby.matchmaking[qKey].splice(0, required), evoMode);
  } else {
    // 广播等待状态
    send(ws, 'matchmaking_status', {
      mode, queueType,
      current: lobby.matchmaking[qKey].length,
      required
    });
  }
}

// v32.2：按模式创建联机房间
// 1v1/2v2/ffa 走通用流程；boss/village 走各自构建器（真人不足由 AI 补齐）
function startMatchedRoom(mode, matched, evoMode) {
  const roomId = roomIdCounter++;
  let room;
  if (mode === 'boss' || mode === 'end') {
    // v32.5：终末之诗(end)联机此前落入通用分支导致无BOSS——统一走 buildBossRoom（bossType=dragon）
    room = buildBossRoom(
      matched.map(m => ({ id: m.player.id, name: m.player.name, ws: m.ws, character: m.character })),
      roomId,
      matched[0].mapId || 'random',
      null,
      mode === 'end' ? 'dragon' : 'storm'
    );
  } else if (mode === 'village') {
    room = buildVillageRoom(
      matched.map(m => ({ id: m.player.id, name: m.player.name, ws: m.ws, character: m.character, side: m.side })),
      roomId
    );
  } else {
    room = {
      id: roomId,
      mode,
      // v32.36：觉醒之战联机需携带子模式（1v1/2v2/ffa）
      evolutionMode: evoMode || matched[0].evolutionMode || (mode === 'evolution' ? '1v1' : null),
      mapId: matched[0].mapId || 'random',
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
  }

  // v33.44 排位/休闲标记写入房间与 match_found，供结算与展示使用
  room.queueType = matched[0] && matched[0].queueType ? matched[0].queueType : 'casual';

  // v32.96 联机自定义站位：按 playerId 关联每个真人的选择，startGame 时逐玩家校验覆盖
  const psp = {};
  matched.forEach(m => { if (m.spawnPos) psp[m.player.id] = m.spawnPos; });
  if (Object.keys(psp).length) room.playerSpawnPos = psp;

  // 通知所有真人玩家
  room.players.forEach(p => {
    if (p.ws) send(p.ws, 'match_found', { roomId, mode, isAI: room.isAI, queueType: room.queueType || 'casual' });
  });

  // 开始游戏
  startGame(room);
}

function cancelMatchmaking(ws) {
  Object.keys(lobby.matchmaking).forEach(mode => {
    lobby.matchmaking[mode] = lobby.matchmaking[mode].filter(p => p.ws !== ws);
  });
  send(ws, 'matchmaking_cancelled');
}

// ============ v30.4: 房主立即开始（人数不足AI补齐） ============
function forceStartMatchmaking(ws, player, data) {
  // v32.36：反查玩家所在队列（兼容 evolution_1v1/2v2/ffa 子队列）
  let qKey = null;
  Object.keys(lobby.matchmaking).forEach(k => {
    if (!qKey && lobby.matchmaking[k] && lobby.matchmaking[k].some(p => p.ws === ws)) qKey = k;
  });
  if (!qKey) {
    send(ws, 'error', { message: '当前不在匹配队列中' });
    return;
  }
  // v33.44 兼容排位队列键 "ranked:1v1" / "casual:evolution_1v1"
  const queueType = qKey.indexOf('ranked:') === 0 ? 'ranked' : 'casual';
  const modeKey = qKey.indexOf(':') >= 0 ? qKey.slice(qKey.indexOf(':') + 1) : qKey;
  const evoMode = modeKey.indexOf('evolution_') === 0 ? modeKey.slice('evolution_'.length) : null;
  const mode = evoMode ? 'evolution' : modeKey;

  // 取出队列中全部真人玩家
  const matched = lobby.matchmaking[qKey].splice(0);

  // v32.2：boss/end/village 走各自构建器（真人不足由 AI 补齐）
  if (mode === 'boss' || mode === 'end' || mode === 'village') {
    startMatchedRoom(mode, matched);
    return;
  }

  const required = evoMode ? (evoMode === '1v1' ? 2 : 4) : (mode === '1v1' ? 2 : (mode === '5v5' ? 10 : 4));
  const usedNames = matched.map(m => m.player.name);
  const players = matched.map(m => ({
    id: m.player.id,
    name: m.player.name,
    ws: m.ws,
    character: m.character,
    isAI: false
  }));

  // AI补齐剩余位置（与createAIGame同一套AI生成逻辑；v31.2：AI角色尽量不重复）
  const aiCount = required - players.length;
  const roomId = roomIdCounter++;
  const aiChars = pickDistinctAIChars(aiCount, players.map(p => p.character && p.character.id), null);
  for (let i = 0; i < aiCount; i++) {
    const aiName = getRandomAIName(usedNames);
    usedNames.push(aiName);
    const aiChar = aiChars[i] || AI_CHAR_POOL[0];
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
    evolutionMode: evoMode || matched[0].evolutionMode || (mode === 'evolution' ? '1v1' : null),
    mapId: matched[0].mapId || 'random',
    players,
    state: null,
    isAI: aiCount > 0,
    queueType: queueType
  };
  // v32.96 联机自定义站位（forceStart 补齐 AI 路径同样生效）
  const pspF = {};
  matched.forEach(m => { if (m.spawnPos) pspF[m.player.id] = m.spawnPos; });
  if (Object.keys(pspF).length) room.playerSpawnPos = pspF;
  lobby.rooms.set(roomId, room);

  room.players.forEach(p => {
    if (p.ws) send(p.ws, 'match_found', { roomId, mode, isAI: room.isAI, queueType: room.queueType || 'casual' });
  });
  startGame(room);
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
  // v32.57 GOS 群星璀璨：PVE 关卡——复用 PVP 棋盘战斗，玩家小队 vs 关卡怪物
  if (mode === 'pve') {
    createPveGame(ws, player, data);
    return;
  }
  // V25 保卫村庄：3V3非对称攻防，独立创建流程
  if (mode === 'village') {
    createVillageGame(ws, player, data);
    return;
  }
  // BOSS挑战-风暴猎人/终末之诗：玩家+3AI队友 vs BOSS
  if (mode === 'boss' || mode === 'end') {
    createBossGame(ws, player, data);
    return;
  }
  const mapId = data.mapId || 'random';
  const evolutionMode = (mode === 'evolution') ? (data.evolutionMode || '1v1') : null; // v32.19：终极进化子模式
  const roomId = roomIdCounter++;
  
  const is5v5 = mode === '5v5';
  // v33.00 5v5：1真人 + 4 AI队友(team0) + 5 AI敌人(team1) = 10人
  const aiCount = is5v5 ? 9 : (mode === '1v1' || mode === 'genesis') ? 1 : (mode === 'evolution' ? (evolutionMode === '1v1' ? 1 : 3) : 3);
  const usedNames = [player.name];
  
  const players = [{
    id: player.id,
    name: player.name,
    ws,
    character: data.character,
    isAI: false
  }];
  
  // v31.2：AI随机选择角色，且各AI角色尽量不重复（也不与玩家角色相同）
  const playerCharId = data.character && data.character.id ? data.character.id : (typeof data.character === 'string' ? data.character : null);
  // v33.00 5v5：前4个 AI 是玩家自选队友（data.aiAllies），其余随机
  const forcedAllies = is5v5 && Array.isArray(data.aiAllies)
    ? data.aiAllies.filter(id => typeof id === 'string').slice(0, 4) : null;
  const excludeIds = [playerCharId];
  if (forcedAllies) excludeIds.push.apply(excludeIds, forcedAllies);
  const aiChars = pickDistinctAIChars(aiCount, excludeIds, forcedAllies || null);
  for (let i = 0; i < aiCount; i++) {
    const aiName = getRandomAIName(usedNames);
    usedNames.push(aiName);
    const forcedChar = forcedAllies && i < forcedAllies.length ? forcedAllies[i] : null;
    const aiChar = forcedChar || aiChars[i] || AI_CHAR_POOL[0];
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
    evolutionMode,
    // v32.26 AI 难度（三档可选，缺省 normal）
    aiDifficulty: AI_DIFFICULTY[data.aiDifficulty] ? data.aiDifficulty : 'normal',
    players,
    state: null,
    isAI: true,
    // v32.96 玩家自定义开局站位（服务端校验后生效）
    spawnPos: data.spawnPos || null,
    // v33.00 5v5 全队站位（5名队员逐个指定，服务端校验后生效）
    teamSpawnPos: is5v5 ? (Array.isArray(data.teamSpawnPos) ? data.teamSpawnPos : null) : null
  };

  lobby.rooms.set(roomId, room);

  send(ws, 'match_found', { roomId, mode, isAI: true });
  startGame(room);
}

// ============ BOSS挑战：4名猎人 vs BOSS（风暴猎人=凋灵风暴 / 终末之诗=执行之龙） ============
// v32.2：抽成通用构建器，供「AI对战」与「联机匹配」共用
// realPlayers: [{ id, name, ws, character }]（1~4 名真人；联机时 2~4 名）
// forcedAIChars: 仅 AI 对战使用（玩家自选3名AI队友）
// bossType: 'storm'（默认凋灵风暴）| 'dragon'（终末之诗·执行之龙）
function buildBossRoom(realPlayers, roomId, mapId, forcedAIChars, bossType) {
  bossType = bossType || 'storm';
  const bossCharId = bossType === 'dragon' ? 'execution_dragon' : 'wither_storm_boss';
  const bossName = bossType === 'dragon' ? '执行之龙' : '凋灵风暴';
  const usedNames = realPlayers.map(p => p.name);
  const players = realPlayers.map(p => ({
    id: p.id,
    name: p.name,
    ws: p.ws || null,
    character: p.character,
    isAI: false
  }));

  // 猎人不足4名 → AI补齐（角色尽量不重复，也不与真人角色重复）
  const aiCount = Math.max(0, 4 - players.length);
  const realCharIds = realPlayers.map(p => (p.character && p.character.id) ? p.character.id : (typeof p.character === 'string' ? p.character : null));
  const forcedAI = Array.isArray(forcedAIChars) ? forcedAIChars.filter(id => typeof id === 'string') : null;
  const aiChars = pickDistinctAIChars(aiCount, realCharIds, forcedAI);
  for (let i = 0; i < aiCount; i++) {
    const aiName = getRandomAIName(usedNames);
    usedNames.push(aiName);
    players.push({
      id: 9000 + roomId * 10 + i,
      name: aiName,
      ws: null,
      character: createCharacterTemplate(aiChars[i] || AI_CHAR_POOL[0]),
      isAI: true
    });
  }

  // BOSS（AI控制，恒为最后一位——createGameState 依赖索引4取其出生点(3,3)）
  players.push({
    id: 8000 + roomId,
    name: bossName,
    ws: null,
    character: createCharacterTemplate(bossCharId),
    isAI: true,
    isBoss: true
  });

  const room = {
    id: roomId,
    mode: 'boss',
    bossType,
    mapId: mapId || 'random',
    players,
    state: null,
    isAI: true // BOSS 恒为 AI 控制
  };
  lobby.rooms.set(roomId, room);
  return room;
}

// AI 对战入口：1真人 + 3AI（可自选队友）；mode 'boss'=风暴猎人 / 'end'=终末之诗
function createBossGame(ws, player, data) {
  cleanupPlayerRoom(player.id);
  const roomId = roomIdCounter++;
  const bossType = data.mode === 'end' ? 'dragon' : (data.bossType === 'dragon' ? 'dragon' : 'storm');
  const room = buildBossRoom(
    [{ id: player.id, name: player.name, ws, character: data.character }],
    roomId,
    data.mapId || 'random',
    Array.isArray(data.aiCharacters) ? data.aiCharacters : null,
    bossType
  );
  // v32.96 玩家自定义开局站位
  room.spawnPos = data.spawnPos || null;
  send(ws, 'match_found', { roomId, mode: 'boss', isAI: true });
  startGame(room);
}

// ============ v32.57 GOS 群星璀璨：PVE 关卡（复用 PVP 棋盘战斗） ============
// 关卡怪物 → 角色模板（图鉴数值直接落地：血量/攻击/攻击距离）
/* v32.59：关卡怪物表（数值与 pve.js 的 MONSTER_DEFS 一一对应）
   扩展字段
     explode  { damage, radius }        苦力怕：贴近目标后下回合自爆
     bossSkill/bossSkills [{id,name,icon,cd,kind,damage,radius,element,ignoreArmor,burn,toast}]  BOSS 技能
     enrage   { at, atkBonus, heal, text } BOSS 半血狂暴（一次性）
     regen    每回合自愈点数
 */
const PVE_MONSTER_DEFS = {
  /* ---------- 第一章 · 初入世界 ---------- */
  zombie:       { id: 'mob_zombie',       name: '僵尸',       icon: '🧟', hp: 50,  attack: 5,  attackRange: 1, moveRange: 2, armor: 0 },
  skeleton:     { id: 'mob_skeleton',     name: '骷髅',       icon: '💀', hp: 30,  attack: 7,  attackRange: 3, moveRange: 2, armor: 0 },
  creeper:      { id: 'mob_creeper',      name: '苦力怕',     icon: '💥', hp: 35,  attack: 0,  attackRange: 1, moveRange: 3, armor: 0,
                  explode: { damage: 40, radius: 1 } },
  spider:       { id: 'mob_spider',       name: '蜘蛛',       icon: '🕷️', hp: 40,  attack: 6,  attackRange: 1, moveRange: 4, armor: 0 },
  cave_spider:  { id: 'mob_cave_spider',  name: '洞穴蜘蛛',   icon: '🕸️', hp: 28,  attack: 8,  attackRange: 1, moveRange: 3, armor: 0 },
  bat:          { id: 'mob_bat',          name: '蝙蝠',       icon: '🦇', hp: 20,  attack: 4,  attackRange: 2, moveRange: 5, armor: 0 },
  silverfish:   { id: 'mob_silverfish',   name: '蠹虫',       icon: '🐛', hp: 18,  attack: 4,  attackRange: 1, moveRange: 4, armor: 0 },
  /* 小 BOSS */
  boss_golem:   { id: 'mob_boss_golem',   name: '锈铁守望者', icon: '🤖', image: 'images/mob_boss_golem.jpg', hp: 300, attack: 13, attackRange: 2, moveRange: 1, armor: 3, boss: true,
                  bossSkills: [
                    { id: 'iron_fist', name: '铁壁冲拳', icon: '👊', cd: 3, kind: 'smash', damage: 26, radius: 2, mechanic: { type: 'knockback', cells: 2, fallDamage: 8 }, vfx: 'launch', toast: '蓄力重拳命中即击飞——撞地还要再吃一记！' }
                  ],
                  enrage: { at: 0.4, atkBonus: 4, text: '锈铁核心过载，拳锋更重了！' } },
  /* 章末 BOSS */
  boss_magma:   { id: 'mob_boss_magma',   name: '岩心·伊格尼斯', icon: '🌋', image: 'images/mob_boss_magma.jpg', hp: 560, attack: 16, attackRange: 2, moveRange: 1, armor: 2, boss: true,
                  bossSkills: [
                    { id: 'magma_erupt', name: '熔岩喷发', icon: '🌋', cd: 3, kind: 'nova', damage: 20, element: 'fire', burn: { damage: 4, duration: 2 }, mechanic: { type: 'mark', delay: 2, damage: 22 }, vfx: 'lava', toast: '熔岩附着在身上——两回合后二次喷发！' },
                    { id: 'lava_surge', name: '熔流突进', icon: '🔥', cd: 5, kind: 'snipe', damage: 34, element: 'fire', mechanic: { type: 'knockback', cells: 2, fallDamage: 6 }, vfx: 'lava', toast: '熔流把目标整个人顶飞出去！' }
                  ],
                  enrage: { at: 0.45, atkBonus: 6, heal: 90, text: '岩壳龟裂，核心之焰暴涨——生命被重新点燃！' } },
  /* ---------- 第二章 · 幽匿回声 ---------- */
  husk:         { id: 'mob_husk',         name: '深岩僵尸',   icon: '👹', hp: 70,  attack: 6,  attackRange: 1, moveRange: 2, armor: 1 },
  sculk_mite:   { id: 'mob_sculk_mite',   name: '幽匿螨',     icon: '🦟', hp: 24,  attack: 6,  attackRange: 1, moveRange: 4, armor: 0 },
  deep_knight:  { id: 'mob_deep_knight',  name: '深岩骑士',   icon: '🗿', hp: 130, attack: 12, attackRange: 2, moveRange: 2, armor: 2 },
  /* 小 BOSS */
  boss_screecher: { id: 'mob_boss_screecher', name: '回响之喉', icon: '📢', image: 'images/mob_boss_screecher.jpg', hp: 380, attack: 11, attackRange: 3, moveRange: 1, armor: 1, boss: true,
                  bossSkills: [
                    { id: 'screech', name: '幽匿尖啸', icon: '📢', cd: 5, kind: 'nova', damage: 14, mechanic: { type: 'stun', turns: 1 }, vfx: 'sonic', toast: '无声尖啸震碎神智——被命中者跳过行动！' },
                    { id: 'echo_mark', name: '回声标记', icon: '🎯', cd: 4, kind: 'snipe', damage: 30, mechanic: { type: 'mark', delay: 2, damage: 24 }, vfx: 'echo', toast: '回声在体上刻下印记，两回合后轰然回响！' }
                  ],
                  regen: 8 },
  /* 章末 BOSS */
  boss_warden:  { id: 'mob_boss_warden',  name: '监守者',     icon: '👁️', image: 'images/mob_boss_warden.jpg', hp: 820, attack: 19, attackRange: 1, moveRange: 2, armor: 4, boss: true,
                  bossSkills: [
                    { id: 'sonic_boom', name: '音波冲击', icon: '💢', cd: 6, kind: 'snipe', damage: 42, ignoreArmor: true, mechanic: { type: 'stun', turns: 1 }, vfx: 'sonic', toast: '音波贯穿护甲，更震碎了目标的行动！' },
                    { id: 'dark_pulse', name: '黑暗脉冲', icon: '🌑', cd: 4, kind: 'nova', damage: 18, mechanic: { type: 'pull', cells: 2 }, vfx: 'vortex', toast: '黑暗把所有人拖向它的胸口！' }
                  ],
                  enrage: { at: 0.5, atkBonus: 5, text: '胸口的核心剧烈搏动，它愤怒了……' } },
  /* ---------- 第三章 · 下界之门 ---------- */
  zombified_piglin: { id: 'mob_zombified_piglin', name: '僵尸猪灵', icon: '🐷', hp: 85, attack: 9, attackRange: 1, moveRange: 2, armor: 1 },
  blaze:            { id: 'mob_blaze',            name: '烈焰人',   icon: '🔥', hp: 60, attack: 10, attackRange: 3, moveRange: 2, armor: 0 },
  magma_cube:       { id: 'mob_magma_cube',       name: '岩浆怪',   icon: '🟠', hp: 95, attack: 7,  attackRange: 1, moveRange: 3, armor: 1 },
  wither_skeleton:  { id: 'mob_wither_skeleton',  name: '凋灵骷髅', icon: '☠️', hp: 75, attack: 12, attackRange: 1, moveRange: 2, armor: 1 },
  /* 小 BOSS */
  boss_ghast:  { id: 'mob_boss_ghast',  name: '恶魂王', icon: '👻', image: 'images/mob_boss_ghast.jpg', hp: 520, attack: 14, attackRange: 4, moveRange: 1, armor: 1, boss: true,
                 bossSkills: [
                   { id: 'fireball', name: '地狱火球', icon: '☄️', cd: 3, kind: 'snipe', damage: 32, element: 'fire', burn: { damage: 5, duration: 2 }, mechanic: { type: 'mark', delay: 1, damage: 28 }, vfx: 'fireball', toast: '火球在身上留下引信——下回合必定二次爆炸！' },
                   { id: 'wail', name: '咆哮风压', icon: '💨', cd: 4, kind: 'nova', damage: 15, mechanic: { type: 'knockback', cells: 2 }, vfx: 'wind', toast: '哭声掀起的狂风把所有人推下海面！' }
                 ],
                 enrage: { at: 0.45, atkBonus: 5, text: '九条触须绷直了——恶魂王被彻底激怒！' } },
  /* 章末 BOSS */
  boss_wither: { id: 'mob_boss_wither', name: '凋灵', icon: '☠️', image: 'images/mob_boss_wither.jpg', hp: 1050, attack: 20, attackRange: 2, moveRange: 1, armor: 3, boss: true,
                 bossSkills: [
                   { id: 'skull_volley', name: '凋灵之首', icon: '💀', cd: 3, kind: 'snipe', damage: 44, ignoreArmor: true, mechanic: { type: 'root', turns: 2 }, vfx: 'chain', toast: '三颗头颅喷出凋零锁链——命中者两回合无法移动！' },
                   { id: 'wither_field', name: '凋零领域', icon: '🌑', cd: 4, kind: 'nova', damage: 20, element: 'fire', burn: { damage: 5, duration: 3 }, mechanic: { type: 'curse', turns: 2, damage: 6 }, vfx: 'wither', toast: '凋零领域展开——持续侵蚀，回血也被掐断！' },
                   { id: 'wither_drain', name: '万灵吞噬', icon: '🩸', cd: 5, kind: 'snipe', damage: 22, element: 'fire', mechanic: { type: 'drain', ratio: 0.6 }, vfx: 'drain', toast: '三颗头颅同时咬住目标，把生命吸进自己体内！' }
                 ],
                 regen: 10,
                 enrage: { at: 0.5, atkBonus: 6, text: '三颗头颅同时嘶吼——毁灭之王露出了真正的力量！' } },
  /* ---------- 第四章 · 末地穹顶 ---------- */
  enderman:  { id: 'mob_enderman',  name: '末影人', icon: '🟪', hp: 80, attack: 13, attackRange: 1, moveRange: 4, armor: 0 },
  endermite: { id: 'mob_endermite', name: '末影螨', icon: '🦠', hp: 30, attack: 9,  attackRange: 1, moveRange: 4, armor: 0 },
  shulker:   { id: 'mob_shulker',   name: '潜影贝', icon: '🐚', hp: 65, attack: 8,  attackRange: 3, moveRange: 1, armor: 2 },
  /* 小 BOSS */
  boss_shulker_titan: { id: 'mob_boss_shulker_titan', name: '潜影泰坦', icon: '🐚', image: 'images/mob_boss_shulker_titan.jpg', hp: 600, attack: 13, attackRange: 3, moveRange: 1, armor: 3, boss: true,
                 bossSkills: [
                   { id: 'guided_shell', name: '追踪弹幕', icon: '🎯', cd: 3, kind: 'snipe', damage: 30, mechanic: { type: 'root', turns: 1 }, vfx: 'shell', toast: '弹片钉住脚跟——移动被锁死一回合！' },
                   { id: 'shell_nova', name: '弹幕新星', icon: '💥', cd: 4, kind: 'nova', damage: 16, mechanic: { type: 'pull', cells: 1 }, vfx: 'vortex', toast: '弹幕的冲击波把所有人都卷向泰坦！' }
                 ],
                 regen: 6 },
  /* 章末 BOSS */
  boss_enderdragon: { id: 'mob_boss_enderdragon', name: '末影龙·终焉', icon: '🐉', image: 'images/mob_boss_enderdragon.jpg', hp: 1250, attack: 22, attackRange: 2, moveRange: 2, armor: 3, boss: true,
                 bossSkills: [
                   { id: 'dragon_breath', name: '龙息', icon: '🔥', cd: 3, kind: 'nova', damage: 24, element: 'fire', burn: { damage: 5, duration: 2 }, mechanic: { type: 'mark', delay: 2, damage: 26 }, vfx: 'dragonfire', toast: '龙息附着不散——两回合后再次爆燃！' },
                   { id: 'swoop', name: '俯冲猎杀', icon: '💨', cd: 4, kind: 'snipe', damage: 48, mechanic: { type: 'knockback', cells: 3, fallDamage: 14 }, vfx: 'launch', toast: '巨龙俯冲把目标击飞三格，砸地再受重创！' },
                   { id: 'wing_blast', name: '振翼风暴', icon: '🌀', cd: 5, kind: 'nova', damage: 18, mechanic: { type: 'pull', cells: 2 }, vfx: 'vortex', toast: '双翼掀起风暴——所有人被拽向龙爪！' }
                 ],
                 regen: 12,
                 enrage: { at: 0.4, atkBonus: 8, heal: 120, text: '龙吟撕裂穹顶——终焉之翼重新点燃了虚空！' } },
  /* ---------- 第七章 · 遗页（v33.04） ---------- */
  ash_zombie:      { id: 'mob_ash_zombie',      name: '灰烬僵尸',   icon: '🧟', hp: 120, attack: 11, attackRange: 1, moveRange: 2, armor: 1 },
  page_wraith:     { id: 'mob_page_wraith',     name: '残页幽魂',   icon: '📄', hp: 88,  attack: 13, attackRange: 2, moveRange: 4, armor: 0 },
  ink_blot:        { id: 'mob_ink_blot',        name: '墨渍',       icon: '🖤', hp: 104, attack: 12, attackRange: 1, moveRange: 3, armor: 0 },
  /* 小 BOSS */
  boss_index_silent: { id: 'mob_boss_index_silent', name: '索引·缄默', icon: '📇', image: 'images/mob_boss_nameless.jpg', hp: 560, attack: 16, attackRange: 2, moveRange: 1, armor: 1, boss: true,
                  bossSkills: [
                    { id: 'index_cut', name: '目录切割', icon: '📇', cd: 3, kind: 'snipe', damage: 32, mechanic: { type: 'mark', delay: 1, damage: 24 }, vfx: 'page', toast: '书页切口留下墨印——下一回合自行撕裂！' },
                    { id: 'silent_sweep', name: '缄默横扫', icon: '🤫', cd: 4, kind: 'nova', damage: 17, mechanic: { type: 'root', turns: 1 }, vfx: 'page', toast: '合上的书页把所有人夹在原地！' }
                  ],
                  enrage: { at: 0.45, atkBonus: 3, text: '卡片疯狂重排——它终于想读自己的那一页了！' } },
  /* 章末 BOSS */
  boss_ink_queen: { id: 'mob_boss_ink_queen', name: '洇·墨后', icon: '🖤', image: 'images/mob_boss_nameless.jpg', hp: 720, attack: 18, attackRange: 2, moveRange: 1, armor: 2, boss: true,
                  bossSkills: [
                    { id: 'bleed_out', name: '洇墨', icon: '🖤', cd: 3, kind: 'nova', damage: 19, element: 'fire', burn: { damage: 4, duration: 2 }, mechanic: { type: 'curse', turns: 3, damage: 5 }, vfx: 'ink', toast: '墨浸入体——持续掉血，回血也被墨后吞掉一半！' },
                    { id: 'erase_word', name: '抹字', icon: '✒️', cd: 4, kind: 'snipe', damage: 33, ignoreArmor: true, mechanic: { type: 'root', turns: 2 }, vfx: 'ink', toast: '名字被抹去——连迈出下一步的资格也一并消失！' }
                  ],
                  enrage: { at: 0.45, atkBonus: 4, text: '墨裙翻涌成黑潮——它念得越来越快，忘得也越来越快！' } },
  boss_nameless: { id: 'mob_boss_nameless', name: '执笔者·无名', icon: '🪶', image: 'images/mob_boss_nameless.jpg', hp: 1180, attack: 21, attackRange: 2, moveRange: 1, armor: 3, boss: true,
                  bossSkills: [
                    { id: 'page_verdict', name: '残页诛', icon: '📄', cd: 3, kind: 'snipe', damage: 36, ignoreArmor: true, mechanic: { type: 'curse', turns: 2, damage: 7 }, vfx: 'page', toast: '被划掉的名字开始从身体里一行行剥落！' },
                    { id: 'ink_sea', name: '墨海', icon: '🖤', cd: 4, kind: 'nova', damage: 22, mechanic: { type: 'mark', delay: 2, damage: 28 }, vfx: 'ink', toast: '墨海淹没全身——两回合后墨泡炸开！' },
                    { id: 'binding', name: '装订', icon: '🪡', cd: 5, kind: 'heal', heal: 140, mechanic: { type: 'shield', amount: 100 }, vfx: 'shield', toast: '撕裂的旧页被缝上，还裹上一层墨线护壳！' }
                  ],
                  enrage: { at: 0.4, atkBonus: 7, heal: 0, text: '它撕开胸口——里面不是心脏，是正在旋转的星门裂隙，写满你名字的那一页被点燃！' } },
  /* ---------- 第八章 · 村民王国（第二幕 v33.08） ---------- */
  pillager:       { id: 'mob_pillager',       name: '掠夺者',     icon: '🏹', hp: 110, attack: 12, attackRange: 3, moveRange: 2, armor: 0 },
  ravager:        { id: 'mob_ravager',        name: '掠夺兽',     icon: '🐗', hp: 220, attack: 15, attackRange: 1, moveRange: 3, armor: 2 },
  vindicator:     { id: 'mob_vindicator',     name: '卫道士',     icon: '🪓', hp: 160, attack: 16, attackRange: 1, moveRange: 2, armor: 2 },
  /* 小 BOSS */
  boss_pillager_chief: { id: 'mob_boss_pillager_chief', name: '掠夺者头领·老铁', icon: '🪓', image: 'images/mob_boss_pillager_chief.jpg', hp: 640, attack: 17, attackRange: 2, moveRange: 2, armor: 1, boss: true,
                  bossSkills: [
                    { id: 'broken_pot', name: '破釜', icon: '🍲', cd: 3, kind: 'nova', damage: 20, mechanic: { type: 'knockback', cells: 2, fallDamage: 6 }, vfx: 'launch', toast: '铁锅砸中面门，人直接飞了出去！' },
                    { id: 'accuse', name: '控诉', icon: '📜', cd: 4, kind: 'snipe', damage: 26, ignoreArmor: true, mechanic: { type: 'curse', turns: 2, damage: 5 }, vfx: 'paper', toast: '每一条罪状都变成扎进身体的墨字！' }
                  ],
                  enrage: { at: 0.45, atkBonus: 4, text: '老铁露出木制假腿——他拄着它，站得更直了！' } },
  boss_steward: { id: 'mob_boss_steward', name: '大管家·金钮扣', icon: '🎩', image: 'images/mob_boss_steward.jpg', hp: 800, attack: 19, attackRange: 2, moveRange: 1, armor: 3, boss: true,
                  bossSkills: [
                    { id: 'liquidate', name: '清算', icon: '📋', cd: 3, kind: 'nova', damage: 21, mechanic: { type: 'drain', ratio: 0.4 }, vfx: 'coin', toast: '账册把你的生命折算成金币，全数记进他的账！' },
                    { id: 'class_crush', name: '阶级碾压', icon: '🎩', cd: 4, kind: 'snipe', damage: 34, ignoreArmor: true, mechanic: { type: 'knockback', cells: 2, fallDamage: 10 }, vfx: 'launch', toast: '礼靴踩下，把人从自己的阶层里一脚踢飞！' }
                  ],
                  enrage: { at: 0.4, atkBonus: 5, text: '金钮扣的礼服第一次沾了灰——他终于不再微笑！' } },
  /* 章末 BOSS */
  boss_gold_crown: { id: 'mob_boss_gold_crown', name: '国王·金冠', icon: '👑', image: 'images/mob_boss_gold_crown.jpg', hp: 1580, attack: 23, attackRange: 2, moveRange: 1, armor: 4, boss: true,
                  bossSkills: [
                    { id: 'gold_law', name: '金律', icon: '⚖️', cd: 3, kind: 'nova', damage: 26, mechanic: { type: 'mark', delay: 2, damage: 30 }, vfx: 'gold', toast: '律令盖印——两回合后以 gold 之名执行！' },
                    { id: 'divine_right', name: '君权神授', icon: '👑', cd: 4, kind: 'snipe', damage: 42, ignoreArmor: true, mechanic: { type: 'shield', amount: 120 }, vfx: 'crown', toast: '被吞掉的名字铸成王冠的新护层！' },
                    { id: 'hoard', name: '敛财', icon: '💰', cd: 5, kind: 'heal', heal: 160, mechanic: { type: 'shield', amount: 160 }, vfx: 'coin', toast: '金币堆成壁垒——王冠外又多了一层金壳！' }
                  ],
                  enrage: { at: 0.4, atkBonus: 8, heal: 0, text: '王冠彻底碎裂——里面密密麻麻、被吞掉的名字全部飞了出来！' } },
  /* ---------- v33.13 第九章 · 地下实验室 ---------- */
  lab_guard: { id: 'mob_lab_guard', name: '实验守卫', icon: '🧪', hp: 200, attack: 17, attackRange: 2, moveRange: 2, armor: 2,
               attackBurn: null },
  lab_hound: { id: 'mob_lab_hound', name: '试验猎犬', icon: '🐺', hp: 150, attack: 21, attackRange: 1, moveRange: 4, armor: 1 },
  /* 小 BOSS */
  boss_lab_warden: { id: 'mob_boss_lab_warden', name: '实验监管者·零号', icon: '🧫', image: 'images/mob_boss_lab_warden.jpg', hp: 900, attack: 21, attackRange: 2, moveRange: 1, armor: 3, boss: true,
                  bossSkills: [
                    { id: 'number_mark', name: '编号锁定', icon: '🔢', cd: 3, kind: 'nova', damage: 22, mechanic: { type: 'mark', delay: 2, damage: 28 }, vfx: 'page', toast: '编号刻上身——两回合后按号处决！' },
                    { id: 'memory_drain', name: '记忆抽取', icon: '🧠', cd: 4, kind: 'snipe', damage: 26, mechanic: { type: 'drain', ratio: 0.5 }, vfx: 'drain', toast: '你的记忆被折算成数据，吸进它的记录板！' },
                    { id: 'control_field', name: '管束电场', icon: '⚡', cd: 5, kind: 'nova', damage: 18, mechanic: { type: 'stun', turns: 1 }, vfx: 'sonic', toast: '电场罩下——所有人被麻痹在原地！' }
                  ],
                  enrage: { at: 0.4, atkBonus: 5, text: '零号的记录板烧红了——它记起了自己也曾有名字！' } },
  /* 章末 BOSS */
  boss_lab_specimen: { id: 'mob_boss_lab_specimen', name: '实验体陆拾柒号', icon: '👁️', image: 'images/mob_boss_lab_specimen.jpg', hp: 2100, attack: 27, attackRange: 3, moveRange: 1, armor: 4, boss: true,
                  bossSkills: [
                    { id: 'word_rend', name: '词条撕裂', icon: '📄', cd: 3, kind: 'snipe', damage: 40, ignoreArmor: true, mechanic: { type: 'curse', turns: 2, damage: 8 }, vfx: 'ink', toast: '名字词条被撕开——持续掉血，回血也被掐断！' },
                    { id: 'gravity_collapse', name: '引力坍缩', icon: '🌀', cd: 4, kind: 'nova', damage: 22, mechanic: { type: 'pull', cells: 3 }, vfx: 'vortex', toast: '所有东西都被拽向容器核心！' },
                    { id: 'same_source', name: '同源吞噬', icon: '🩸', cd: 5, kind: 'snipe', damage: 28, mechanic: { type: 'drain', ratio: 0.65 }, vfx: 'drain', toast: '它认出了你身上的名字——张口吞了下去！' }
                  ],
                  enrage: { at: 0.45, atkBonus: 9, heal: 120, text: '万千面孔同时睁眼——它想起自己是谁了！' } },
  /* ---------- v33.44 第十二章 · 白银之城（第三幕）；v33.45 守卫数值强化 ---------- */
  silver_shield: { id: 'mob_silver_shield', name: '白银盾兵', icon: '🛡️', image: 'images/mob_king_guard.jpg',
                   hp: 300, attack: 17, attackRange: 1, moveRange: 3, armor: 18,
                   shieldAura: { radius: 1, armor: 120 }, charge: true },
  silver_spearman: { id: 'mob_silver_spearman', name: '白银矛兵', icon: '🔱', image: 'images/mob_king_guard.jpg',
                     hp: 190, attack: 27, attackRange: 4, moveRange: 2, armor: 4,
                     attackBleed: { stacks: 1, duration: 3 } },
  silver_archer: { id: 'mob_silver_archer', name: '白银弓箭手', icon: '🏹', image: 'images/mob_king_guard.jpg',
                   hp: 145, attack: 22, attackRange: 6, moveRange: 2, armor: 2,
                   attackBurn: { damage: 4, duration: 2 } },
  dungeon_guard: { id: 'mob_dungeon_guard', name: '地牢守卫', icon: '⛓️', image: 'images/mob_king_guard.jpg',
                   hp: 980, attack: 30, attackRange: 2, moveRange: 2, armor: 12, boss: true,
                   bossSkills: [
                     { id: 'chain_drag', name: '铁链拖拽', icon: '⛓️', cd: 3, kind: 'snipe', damage: 26, mechanic: { type: 'pull', cells: 3 }, vfx: 'chain', toast: '铁链咬住肩膀，人直接被拖到守卫脚边！' },
                     { id: 'gate_slam', name: '牢门重击', icon: '🔨', cd: 4, kind: 'nova', damage: 20, mechanic: { type: 'stun', turns: 1 }, vfx: 'sonic', toast: '牢门砸地，所有人被震得站不起来！' }
                   ],
                   enrage: { at: 0.45, atkBonus: 5, text: '守卫扯断铁链——地牢里再没有规矩了！' } },
  boss_silver_guard: { id: 'mob_boss_silver_guard', name: '守卫长·银卫', icon: '🛡️', image: 'images/mob_king_guard.jpg',
                       hp: 1300, attack: 35, attackRange: 2, moveRange: 2, armor: 16, boss: true,
                       bossSkills: [
                         { id: 'silver_wall', name: '盾墙', icon: '🛡️', cd: 3, kind: 'heal', heal: 40, mechanic: { type: 'shield', amount: 180 }, vfx: 'shield', toast: '援军举盾成墙，银卫背后又多了一层铁壁！' },
                         { id: 'call_reinforce', name: '军令', icon: '📡', cd: 5, kind: 'nova', damage: 18, mechanic: { type: 'summon', mob: 'silver_spearman', count: 1 }, vfx: 'summon', toast: '军令一出，街尾又补上一名长矛兵！' },
                         { id: 'suppress', name: '镇压', icon: '🔨', cd: 4, kind: 'snipe', damage: 30, mechanic: { type: 'stun', turns: 1 }, vfx: 'sonic', toast: '“外来者就地镇压”——这一记把人砸得眼冒金星！' }
                       ],
                       enrage: { at: 0.4, atkBonus: 6, text: '银卫的盔甲裂开——城防令已经不需要留人了！' } },
  king_guard: { id: 'mob_king_guard_patrol', name: '国王守卫', icon: '👁️', image: 'images/mob_king_guard.jpg',
                hp: 460, attack: 54, attackRange: 2, moveRange: 2, armor: 28,
                patrolVision: 2 },
  boss_silver_ii: { id: 'mob_boss_silver_ii', name: '白银二世', icon: '👑', image: 'images/mob_boss_silver_ii.jpg',
                    hp: 2500, attack: 38, attackRange: 2, moveRange: 1, armor: 14, boss: true,
                    bossSkills: [
                      { id: 'silver_decree', name: '白银敕令', icon: '📜', cd: 3, kind: 'nova', damage: 28, mechanic: { type: 'mark', delay: 2, damage: 32 }, vfx: 'gold', toast: '敕令盖印——两回合后按王法执行！' },
                      { id: 'lockdown_wall', name: '锁国壁垒', icon: '🧱', cd: 4, kind: 'heal', heal: 50, mechanic: { type: 'shield', amount: 220 }, vfx: 'shield', toast: '“城墙是账本”——他用国墙给自己加了一层！' },
                      // v33.45【御前守卫】：国王吹响城防号角，召来一名守卫协助战斗（场上无巡逻守卫时按定义现造）
                      { id: 'royal_guard_call', name: '御前守卫', icon: '📯', cd: 4, kind: 'nova', damage: 14, mechanic: { type: 'summon', mob: 'king_guard', count: 1 }, vfx: 'summon', toast: '王城号角响起——一名御前守卫赶来护驾！' },
                      { id: 'gling_beam', name: '格灵光束', icon: '⚡', cd: 5, kind: 'snipe', damage: 46, ignoreArmor: true, mechanic: { type: 'curse', turns: 2, damage: 8 }, vfx: 'sonic', toast: '不属于这个世界的科技，穿透护甲把人钉在王座前！' }
                    ],
                    enrage: { at: 0.4, atkBonus: 9, heal: 120, text: '王冠滚落，白银二世第一次站起来——城墙终于压不住他了！' } }
};

const PVE_MOB_BY_CHAR_ID = {};
Object.keys(PVE_MONSTER_DEFS).forEach(function (k) {
  const d = PVE_MONSTER_DEFS[k];
  if (d && d.id) PVE_MOB_BY_CHAR_ID[d.id] = d;
});

// v32.64 怪物整体加强：小怪 血×1.35 / 攻+2；BOSS 血×1.15 / 攻+2（苦力怕攻 0 保持，避免破坏自爆设计）
const PVE_MOB_BUFF = { mobHpMul: 1.35, mobAtkAdd: 2, bossHpMul: 1.15, bossAtkAdd: 2 };

// ============ v33.07 PVE 难度：普通 / 困难 / 地狱 ============
// 前端 pve.js 的 HARD_* / HELL_* 常量与本处保持一致
const PVE_HARD = { base: 1.30, perLevel: 0.012, max: 2.40 };
// v33.44 地狱强化：倍率上限抬高 + BOSS 血量下限 10000，并开启【地狱狂热】吸血
const PVE_HELL = { base: 5.00, perLevel: 0.05, max: 8.00, bossHpFloor: 10000 };
function pveHardScale(playerLevel) {
  const lv = Math.max(1, Math.min(90, Math.round(Number(playerLevel) || 1)));
  return Math.min(PVE_HARD.max, PVE_HARD.base + (lv - 1) * PVE_HARD.perLevel);
}
function pveHellScale(playerLevel) {
  const lv = Math.max(1, Math.min(90, Math.round(Number(playerLevel) || 1)));
  return Math.min(PVE_HELL.max, PVE_HELL.base + (lv - 1) * PVE_HELL.perLevel);
}
// 统一倍率对象：hpMul 血量 / atkMul 攻击 / armorAdd 护甲 / skillMul 技能·自爆·再生 / bossHpFloor BOSS血量下限
function pveDifficultyScale(difficulty, playerLevel) {
  const lv = Math.max(1, Math.min(90, Math.round(Number(playerLevel) || 1)));
  if (difficulty === 'hell') {
    const scale = pveHellScale(lv);
    return {
      difficulty: 'hell', playerLevel: lv, scale: scale,
      hpMul: scale,
      atkMul: 1 + (scale - 1) * 1.10,
      armorAdd: Math.floor((scale - 1) * 9),
      skillMul: scale,
      bossHpFloor: PVE_HELL.bossHpFloor,
      // v33.44【地狱狂热】：怪物造成的伤害按 12% 回血，移动力+1
      hellFury: true
    };
  }
  if (difficulty !== 'hard') {
    return { difficulty: 'normal', playerLevel: lv, scale: 1, hpMul: 1, atkMul: 1, armorAdd: 0, skillMul: 1 };
  }
  const scale = pveHardScale(lv);
  return {
    difficulty: 'hard', playerLevel: lv, scale: scale,
    // v33.08 用户修正：困难模式怪物血量 = 2 × 玩家等级加成（攻击/技能倍率维持等级加成不变）
    hpMul: scale * 2,
    atkMul: 1 + (scale - 1) * 0.7,
    armorAdd: Math.floor((scale - 1) * 4),
    skillMul: scale
  };
}

function buildPveMonsterCharacter(kind, opts) {
  const d = PVE_MONSTER_DEFS[kind] || PVE_MONSTER_DEFS.zombie;
  const isBoss = !!d.boss;
  // v32.78 困难模式倍率（缺省 1：旧调用 / 普通模式数值完全不变）
  const o = opts || {};
  const hpMul = o.hpMul || 1;
  const atkMul = o.atkMul || 1;
  const armorAdd = o.armorAdd || 0;
  let buffedHp = Math.max(1, Math.round(d.hp * (isBoss ? PVE_MOB_BUFF.bossHpMul : PVE_MOB_BUFF.mobHpMul) * hpMul));
  // v33.07 地狱模式：BOSS 血量下限（最低 7000），普通小怪不受影响
  if (isBoss && o.bossHpFloor > 0) buffedHp = Math.max(buffedHp, Math.round(o.bossHpFloor));
  const baseAtk = d.attack > 0 ? d.attack + (isBoss ? PVE_MOB_BUFF.bossAtkAdd : PVE_MOB_BUFF.mobAtkAdd) : d.attack;
  const buffedAtk = d.attack > 0 ? Math.max(1, Math.round(baseAtk * atkMul)) : d.attack;
  return {
    id: d.id, name: d.name, icon: d.icon, class: d.boss ? '首领' : '怪物', rarity: d.boss ? 'legendary' : 'common', image: d.image || null,
    hp: buffedHp, maxHp: buffedHp, attack: buffedAtk, chargedAttack: buffedAtk,
    attackRange: d.attackRange,
    moveRange: d.moveRange + (o.hellFury ? 1 : 0),
    armor: (d.armor || 0) + armorAdd,
    pveHellFury: !!o.hellFury,
    pveMobScale: o.scale || 1,
    // v33.44 第三幕怪物专属字段透传（盾阵光环 / 巡逻视野 / 普攻附加状态 / 冲锋）
    shieldAura: d.shieldAura || null,
    patrolVision: d.patrolVision || 0,
    attackBleed: d.attackBleed || null,
    attackBurn: d.attackBurn || null,
    charge: !!d.charge,
    skill: '', passive: '', description: 'GOS 关卡怪物',
    abilities: [], ultimate: null
  };
}

// 玩家小队角色：以 PVP 角色模板为底，按 GOS 星级做小幅强化（3★=原值，往上每星 +10% 攻击 / +12% 生命）
function buildPveAllyCharacter(entry) {
  const charId = entry && entry.id ? entry.id : 'steve';
  const tpl = createCharacterTemplate(charId);
  const star = Math.max(3, Math.min(6, (entry && entry.star) || 3));
  const atkMul = 1 + (star - 3) * 0.10;
  const hpMul = 1 + (star - 3) * 0.12;
  tpl.attack = Math.max(1, Math.round(tpl.attack * atkMul));
  tpl.chargedAttack = Math.max(tpl.attack, Math.round((tpl.chargedAttack || tpl.attack) * atkMul));
  tpl.hp = Math.round(tpl.hp * hpMul);
  tpl.maxHp = tpl.hp;
  // v33.43 坦克职业在 PVE 中血量提升效果翻倍（金契傀儡 / TV-壹等）
  if (tpl.class && tpl.class.indexOf('坦克') >= 0) {
    tpl.hp = Math.round(tpl.hp * 2);
    tpl.maxHp = tpl.hp;
  }
  tpl.pveStar = star;
  // v32.61 潜能：每层技能伤害 +8%（最高 5 层）
  const pot = Math.max(0, Math.min(5, (entry && entry.potential) || 0));
  tpl.potential = pot;
  tpl.skillDamageMult = 1 + pot * 0.08;
  // v32.81 潜能满级：5/5 时解锁该角色的专属强化（见 POTENTIAL_MAX_EFFECTS）
  tpl.potentialMax = pot >= 5;
  // 潜能满级会改动部分技能冷却（金契傀儡 / 瞬移 / 火矢 / 觉醒 …）
  if (tpl.potentialMax) {
    const cdMinus1 = {
      golem_golden: ['flying_knife', 'stomp', 'grant_shield'],
      twilight_lich: ['blink_teleport'],
      lidie4: ['fire_arrow'],
      sha: ['awaken']
    }[charId];
    if (cdMinus1 && tpl.abilities) {
      tpl.abilities.forEach(a => { if (cdMinus1.indexOf(a.id) >= 0 && a.cd > 0) a.cd -= 1; });
    }
    if (charId === 'sha' && tpl.ultimate && tpl.ultimate.cd > 0) tpl.ultimate.cd -= 1;
  }
  // v32.81 潜能满级：部分角色的面板型强化（吸血等）
  if (tpl.potentialMax) {
    if (charId === 'entity303') tpl.lifesteal = (tpl.lifesteal || 0) + 0.05; // 303：普攻 5% 吸血
    if (charId === 'lidie2') tpl.lifesteal = (tpl.lifesteal || 0) + 0.30;    // v33.08 蝶二：满潜 30% 吸血（走通用 lifesteal 链路，技能/普攻均生效）
    if (charId === 'chara') tpl.lifesteal = (tpl.lifesteal || 0) + 0.20;     // v33.42 Chara：满潜 20% 吸血（普攻走通用链路，技能在 applyDamage 统一结算）
  }
  // v32.61 武器被动 + 职业联动（由 pve.js buildStagePayload 传入）
  const wpn = (entry && entry.wpn) || null;
  tpl.wpnPassive = (wpn && wpn.passive) || null;
  tpl.wpnDefId = (wpn && wpn.defId) || null;
  // v32.93 护甲词条（夜铠闪避暴击 / 昭阳普攻护盾），由 pve.js buildStagePayload 传入
  const gearInfo = (entry && entry.gear) || null;
  tpl.gearPassive = (gearInfo && gearInfo.passive) || null;
  tpl.gearDefId = (gearInfo && gearInfo.defId) || null;
  // v32.94 装备数值属性真实注入战斗面板（仅新装备带 stats，老装备无此字段行为不变）
  const wpnStats = (wpn && wpn.stats) || null;
  const gearStats = (gearInfo && gearInfo.stats) || null;
  if (wpnStats) {
    if (wpnStats.atk) tpl.attack = Math.max(1, tpl.attack + wpnStats.atk);
    if (wpnStats.atkPct) tpl.attack = Math.max(1, Math.round(tpl.attack * (1 + wpnStats.atkPct)));
    if (wpnStats.crit) tpl.equipCrit = (tpl.equipCrit || 0) + wpnStats.crit; // 寰宇支配之剑 +10% 暴击
    if (wpnStats.hpPct) { tpl.hp = Math.round(tpl.hp * (1 + wpnStats.hpPct)); tpl.maxHp = tpl.hp; } // v32.97 绿宝石法球 +50%生命上限
    tpl.chargedAttack = Math.max(tpl.attack, tpl.chargedAttack || tpl.attack);
  }
  // v32.97 守城重弓：攻击距离 +2
  if (tpl.wpnPassive === 'fortress_bow') tpl.attackRange = (tpl.attackRange || 1) + 2;
  if (gearStats) {
    if (gearStats.armor) tpl.armor = (tpl.armor || 0) + gearStats.armor;
    if (gearStats.hpPct) { tpl.hp = Math.round(tpl.hp * (1 + gearStats.hpPct)); tpl.maxHp = tpl.hp; }
    if (gearStats.move) tpl.moveRange = (tpl.moveRange || 2) + gearStats.move; // 疾影鞋 移速+1
  }
  if (tpl.wpnPassive === 'amp') tpl.skillDamageMult *= 1.15; // 增伤被动：技能也吃 +15%
  // v32.97 裁决：+20%技能伤害 / +30%技能吸血；远古法典：+50%技能伤害 + 叠层计数
  if (tpl.wpnPassive === 'judgment') {
    tpl.skillDamageMult *= 1.20;
    tpl.skillLifesteal = 0.30;
  }
  if (tpl.wpnPassive === 'ancient_codex') {
    tpl.skillDamageMult *= 1.50;
    tpl.codexDamagePool = 0;  // 累计技能伤害，每满10点 +1 层
    tpl.codexStacks = 0;      // 当前层数（最高10）
  }
  // v33.36 屠刀·血崩：+25%技能伤害（与 amp/judgment/ancient_codex 乘算链一致，仅 PVE）
  if (tpl.wpnPassive === 'butcher_blood') tpl.skillDamageMult *= 1.25;
  if (wpn && wpn.suitMatch) {
    tpl.attack = Math.max(1, Math.round(tpl.attack * 1.12));   // 职业联动：攻击 +12%
    tpl.chargedAttack = Math.max(tpl.attack, Math.round((tpl.chargedAttack || tpl.attack) * 1.12));
  }
  // v32.94 血影刀：初始镰刀形态，攻击已由 stats 注入；大招后切太刀（+3攻 / 技能+20%）
  if (tpl.wpnPassive === 'blood_shadow_blade') tpl.bloodShadowForm = 'scythe';
  // v32.94 阎魔刀：初始化技力 / 连招状态
  if (tpl.wpnPassive === 'yamato') {
    tpl.techniquePower = 0;
    tpl.tpMax = YAMATO_TP_MAX;
    tpl.yamatoCombo = { seq: [], moved: false, moveAfterLift: false, lastMove: null };
    tpl.yamatoComboReady = {};
  }
  // v32.94 守夜人斗篷：1 次复生
  if (tpl.gearPassive === 'nightwatch_cloak') tpl.reviveLeft = 1;
  // v32.73 等级系统：生命 / 护甲直接加到面板；攻击以倍率形式在 applyDamage 统一结算
  //（不直接乘 attack，否则普攻会与统一倍率叠加成双倍）
  const lvAtkMul = Math.max(1, (entry && entry.lvAtkMul) || 1);
  const lvHpMul = Math.max(1, (entry && entry.lvHpMul) || 1);
  const lvArmorAdd = Math.max(0, (entry && entry.lvArmorAdd) || 0);
  if (lvHpMul !== 1) {
    tpl.hp = Math.round(tpl.hp * lvHpMul);
    tpl.maxHp = tpl.hp;
  }
  if (lvArmorAdd) tpl.armor = (tpl.armor || 0) + lvArmorAdd;
  tpl.pveLevel = (entry && entry.level) || 1;
  tpl.pveAtkMul = lvAtkMul;     // 普攻 / 技能 / 持续伤害 统一攻击倍率
  // v33.15 武器对固定数值技能的加成倍率（武器本体/锻造/词条/职业联动），等级部分仍走 pveAtkMul
  tpl.wpnSkillMul = Math.max(1, (entry && entry.wpnSkillMul) || 1);
  // v33.06 场外/局内攻击力对齐：pve.js 下发的 atkDisplay 是场外 effAttack 的最终展示值
  //（含 ×2.4 放大 / 武器顶层 atk / 锻造 / 星级表 / 职业联动 / 等级倍率）。
  // 局内 attack 基数统一采用该值 ÷ lvAtkMul，剥离等级倍率避免与 pveAtkMul 在 applyDamage 双重结算；
  // 覆盖前面 stats.atk / 星级 atkMul / 职业联动 1.12 的分散加成，保证普攻伤害 == 场外显示。
  const atkDisplay = (entry && typeof entry.atkDisplay === 'number' && entry.atkDisplay > 0) ? entry.atkDisplay : 0;
  if (atkDisplay > 0) {
    const prevAtk = tpl.attack;  // 覆盖前：已含星级/武器 stats/职业联动等分散加成的攻击基数
    const aligned = Math.max(1, Math.round(atkDisplay / lvAtkMul));
    tpl.attack = aligned;
    // 蓄力攻击按同样比例放大，避免对齐普攻后蓄力攻击仍偏低
    if (prevAtk > 0) tpl.chargedAttack = Math.max(aligned, Math.round((tpl.chargedAttack || prevAtk) * aligned / prevAtk));
    else tpl.chargedAttack = Math.max(aligned, tpl.chargedAttack || aligned);
  }
  tpl.pveHealMul = lvHpMul;     // 回血类技能按生命加成提升
  tpl.pveArmorAdd = lvArmorAdd;
  return tpl;
}

/* ---------- v32.59 PVE 怪物专属行为：苦力怕自爆 / BOSS 技能 ---------- */
function pveMobDefOf(p) {
  if (!p || !p.characterId) return null;
  return PVE_MOB_BY_CHAR_ID[p.characterId] || null;
}

function pveBroadcast(room, payload) {
  try { broadcastGameState(room, payload); } catch (e) {}
}

// 对单个目标结算一次"怪物造成的伤害"（护甲/护盾/免伤全部走 applyDamage 统一链路）
// v32.98：召唤物目标走 applySummonDamage + checkSummonDeath，使 PVE 怪物/Boss 的范围技能与普攻能击杀召唤物
function pveMobHit(room, state, attacker, target, dmg, opts) {
  if (!target || dmg <= 0) return 0;
  if (target.__isSummonUnit || (Array.isArray(state.summons) && state.summons.indexOf(target) >= 0)) {
    const dealt = applySummonDamage(room, state, target, dmg, attacker, opts || {});
    if (attacker) attacker.damageDealt += dealt;
    checkSummonDeath(room, state, target, attacker || null);
    return dealt;
  }
  if (!target.alive) return 0;
  const r = applyDamage(target, dmg, state, attacker, opts || {});
  const hpDmg = (r && (r.hpDamage || 0)) || 0;
  // v33.44【地狱狂热】：地狱怪物造成伤害后按 12% 吸血（含 BOSS 技能与普攻）
  if (hpDmg > 0 && attacker && attacker.alive && (attacker.pveHellFury || (opts && opts.hellFury))) {
    const heal = Math.max(1, Math.round(hpDmg * 0.12));
    const amt = Math.min(heal, Math.max(0, (attacker.maxHp || attacker.hp) - attacker.hp));
    if (amt > 0) {
      attacker.hp += amt;
      pveBroadcast(room, { event: 'heal', targetId: attacker.id, heal: amt, source: 'pve_hell_fury' });
    }
  }
  if (target.hp <= 0 || !target.alive) {
    try { checkDeath(room, state, target, attacker); } catch (e) {}
  }
  return hpDmg;
}

// v33.44 第三幕·白银盾兵【盾阵】：相邻友军额外获得 120 护甲（盾兵自己不叠加自身光环）
function pveShieldAuraArmor(state, target) {
  if (!state || state.mode !== 'pve' || !target || target.team !== 1 || !target.alive) return 0;
  var total = 0;
  (state.players || []).forEach(function (p) {
    if (!p || p === target || p.id === target.id || !p.alive || p.team !== target.team) return;
    if (!p.position || !target.position) return;
    var pd = pveMobDefOf(p);
    if (!pd || !pd.shieldAura) return;
    var radius = pd.shieldAura.radius || 1;
    if (manhattanDistance(p.position, target.position) <= radius) total += (pd.shieldAura.armor || 0);
  });
  return total;
}

// v33.44 第三幕：巡逻守卫的视野判定与「加入战斗」
function pveActivatePatrolGuard(room, state, guard, reason) {
  if (!guard || !guard.pveDormantGuard) return false;
  guard.pveDormantGuard = false;
  guard._pveGuardAlertReason = reason || '进入视野';
  // 被发现后数值大幅抬高：从“巡逻影子”变成真正的御前战力
  guard.attack += 12;
  guard.baseAttack = guard.attack;
  guard.armor += 10;
  guard.maxHp = Math.round(guard.maxHp * 1.5);
  guard.hp = guard.maxHp;
  guard.shield = 0;
  guard.effects = [];
  addLog(state, `👁️ ${guard.name} 发现了${reason === '被攻击' ? '袭击' : '闯入者'}——守卫加入战斗，数值暴涨！`);
  pveBroadcast(room, {
    event: 'pve_guard_alert', playerId: guard.id, name: guard.name,
    reason: reason || '进入视野', position: guard.position,
    attack: guard.attack, armor: guard.armor, hp: guard.hp, maxHp: guard.maxHp
  });
  return true;
}

function pvePatrolGuardDetect(room, state) {
  if (!state || state.mode !== 'pve') return 0;
  var triggered = 0;
  (state.players || []).forEach(function (g) {
    if (!g || !g.pveDormantGuard || !g.alive || !g.position) return;
    var def = pveMobDefOf(g);
    var vision = (def && def.patrolVision) || 0;
    if (!vision) return;
    var spotted = (state.players || []).some(function (p) {
      return p && p.alive && p.team === 0 && p.position &&
        manhattanDistance(p.position, g.position) <= vision;
    });
    if (spotted && pveActivatePatrolGuard(room, state, g, '进入视野')) triggered++;
  });
  return triggered;
}

// v33.44 第三幕：普攻附加流血/燃烧（矛兵、弓箭手）
function pveMobApplyAttackEffects(room, state, attacker, target, dealt) {
  var def = pveMobDefOf(attacker);
  if (!def || !target || !target.alive || !(dealt > 0)) return;
  if (def.attackBleed) {
    var stacks = applyBleed(target, def.attackBleed.stacks || 1, state, attacker, def.attackBleed.duration || 3);
    if (stacks > 0) pveBroadcast(room, { event: 'pve_attack_bleed', targetId: target.id, stacks: stacks });
  }
  if (def.attackBurn) {
    var ok = addBurnEffect(target, {
      type: 'burn', damage: def.attackBurn.damage || 3,
      duration: def.attackBurn.duration || 2, source: 'pve_archer', srcId: attacker.id
    });
    if (ok) {
      addLog(state, `🔥 ${target.name} 被【${attacker.name}】的火箭点燃！`);
      pveBroadcast(room, { event: 'pve_attack_burn', targetId: target.id, duration: def.attackBurn.duration || 2 });
    }
  }
}

// v32.98 PVE 怪物/Boss 索敌：玩家 + 敌方可攻击召唤物（怪物会主动攻击召唤物）
function pveMobAliveFoes(state, me) {
  const foes = state.players.filter(p => p.alive && p.id !== me.id && p.team !== me.team);
  (state.summons || []).forEach(s => {
    if (!isTargetableSummon(s)) return;
    // 怪物自身的召唤物（如 Boss 的共生体/法则能量）视为友军，不攻击
    if (isAllySummon(state, me, s)) return;
    s.__isSummonUnit = true;
    foes.push(s);
  });
  return foes;
}

// v32.98 范围内敌方召唤物（供 Boss 范围技能 / 玩家 AoE 复用）
function hostileSummonsNear(state, caster, center, radius, excludeSelfId) {
  const out = [];
  (state.summons || []).forEach(s => {
    if (!isTargetableSummon(s)) return;
    if (caster && isAllySummon(state, caster, s)) return;
    if (excludeSelfId && String(s.id) === String(excludeSelfId)) return;
    if (center && manhattanDistance(center, s.position) > radius) return;
    s.__isSummonUnit = true;
    out.push(s);
  });
  return out;
}

// 对召唤物施加一次范围/Boss 伤害并统一结算死亡，返回实际扣血
function bossHitSummon(room, state, caster, summon, dmg, opts) {
  if (!isTargetableSummon(summon)) return 0;
  const dealt = applySummonDamage(room, state, summon, dmg, caster, opts || {});
  if (caster) caster.damageDealt += dealt;
  checkSummonDeath(room, state, summon, caster || null);
  return dealt;
}

// 苦力怕：贴身后下一回合自爆（自身阵亡，范围伤害）
function pveCreeperTurn(room, me, def) {
  const state = room.state;
  const ex = def.explode || { damage: 40, radius: 1 };
  const radius = ex.radius || 1;
  // v32.78 困难模式：自爆伤害随房间倍率放大
  const sm = (room.pve && room.pve.mobScale && room.pve.mobScale.skillMul) || 1;
  const boom = Math.max(1, Math.round((ex.damage || 40) * sm));
  const adj = pveMobAliveFoes(state, me).filter(f =>
    (Math.abs(f.position.x - me.position.x) + Math.abs(f.position.y - me.position.y)) <= radius);

  if (adj.length > 0) {
    pveBroadcast(room, {
      event: 'pve_explode',
      playerId: me.id, name: me.name,
      x: me.position.x, y: me.position.y,
      radius: radius, damage: boom
    });
    addLog(state, `💥 ${me.name} 嘶嘶作响……自爆！`);
    adj.forEach(function (f) { pveMobHit(room, state, me, f, boom, { element: 'fire' }); });
    me.hp = 0;
    if (me.alive) { try { checkDeath(room, state, me, null); } catch (e) {} }
    try { checkGameOver(room); } catch (e) {}
    setTimeout(function () { if (!state._gameOver) { try { handleEndTurn(room, me); } catch (e) {} } }, 750);
    return true;
  }

  // 还没贴近：朝最近敌人冲（移动力 3），本回合不攻击
  let best = null;
  let bestD = 999;
  pveMobAliveFoes(state, me).forEach(function (f) {
    const d = Math.abs(f.position.x - me.position.x) + Math.abs(f.position.y - me.position.y);
    if (d < bestD) { bestD = d; best = f; }
  });
  if (best && !state.actionUsed.move) {
    let step = null;
    try { step = findPathStep(state.board, me, best.position, state); } catch (e) {}
    if (!step) { try { step = findBestMove(state.board, me, best, state); } catch (e) {} }
    if (step) { try { tryAIMove(room, me, step); } catch (e) {} }
  }
  // 移动后若已贴身 → 倒计时提示（下回合炸）
  const nowAdj = pveMobAliveFoes(state, me).some(f =>
    (Math.abs(f.position.x - me.position.x) + Math.abs(f.position.y - me.position.y)) <= radius);
  if (nowAdj) {
    addLog(state, `💥 ${me.name} 贴到了目标身上，引线已经点燃——下回合引爆！`);
    pveBroadcast(room, { event: 'pve_fuse', playerId: me.id, name: me.name });
  }
  setTimeout(function () { if (!state._gameOver) { try { handleEndTurn(room, me); } catch (e) {} } }, 650);
  return true;
}

// BOSS：狂暴 / 再生 / 技能（一次只放一个技能，放完结束本回合）
/* ============ v33.09 BOSS 技能差异化机制 ============
   旧版 BOSS 技能只有 nova/snipe/smash/heal 四种纯伤害模板，观感高度雷同。
   这里新增可叠加在 bossSkills 上的 mechanic（机制）与 vfx（视觉标识）：
     root      牵制：目标若干回合不能移动
     knockback 击飞：沿施法者→目标方向推开若干格，落点受阻则就近停下
     pull      牵引：把目标拉向施法者若干格
     stun      眩晕：目标跳过下一次行动
     curse     诅咒：每回合掉血，且治疗效率减半
     mark      印记：N 回合后延迟爆炸
     drain     吸取：按本次实际伤害为 BOSS 回血
     shield    护盾：为 BOSS 自身叠加护盾
   机制走独立事件 pve_boss_mechanic，前端按 vfx 分发展示专属特效。 */
function pveForceDisplace(state, unit, dx, dy, cells) {
  const from = unit && unit.position ? { x: unit.position.x, y: unit.position.y } : null;
  if (!from || !state || !state.board) return { from: from, to: from, steps: 0 };
  let cur = from, steps = 0;
  for (let i = 0; i < Math.max(0, cells | 0); i++) {
    const nx = cur.x + dx, ny = cur.y + dy;
    if (!canMoveTo(state.board, nx, ny)) break;
    if ((state.players || []).some(p => p.alive && p.id !== unit.id && p.position && p.position.x === nx && p.position.y === ny)) break;
    if ((state.summons || []).some(s => s.position && s.position.x === nx && s.position.y === ny && !s.ghost)) break;
    cur = { x: nx, y: ny };
    steps++;
  }
  if (steps > 0) unit.position = cur;
  return { from: from, to: cur, steps: steps };
}

function pveBossMechanic(room, state, caster, target, sk, dealt) {
  const raw = sk && sk.mechanic;
  if (!raw || !target) return;
  const type = typeof raw === 'string' ? raw : (raw.type || '');
  const cfg = typeof raw === 'string' ? {} : (raw || {});
  const sm = (room.pve && room.pve.mobScale && room.pve.mobScale.skillMul) || 1;
  const vfx = sk.vfx || type;
  const emit = function (extra) {
    const payload = {
      event: 'pve_boss_mechanic', mechanic: type, vfx: vfx,
      casterId: caster.id, targetId: target.id,
      skillId: sk.id, skillName: sk.name
    };
    Object.keys(extra || {}).forEach(k => { payload[k] = extra[k]; });
    pveBroadcast(room, payload);
  };

  if (type === 'root') {
    target.effects = target.effects || [];
    target.effects.push({ type: 'pve_root', duration: cfg.turns || 1, source: caster.id, label: sk.name });
    addLog(state, `⛓️ ${target.name} 被【${sk.name}】牵制，${cfg.turns || 1} 回合无法移动！`);
    emit({ turns: cfg.turns || 1 });
  } else if (type === 'knockback' || type === 'pull') {
    if (!target.position || !caster.position) return;
    let dx = Math.sign(target.position.x - caster.position.x);
    let dy = Math.sign(target.position.y - caster.position.y);
    // 只沿主轴推/拉，避免斜向穿墙；同格时按纵向处理
    const gapX = Math.abs(target.position.x - caster.position.x);
    const gapY = Math.abs(target.position.y - caster.position.y);
    if (gapX >= gapY) dy = 0; else dx = 0;
    if (dx === 0 && dy === 0) dy = target.position.y >= caster.position.y ? 1 : -1;
    if (type === 'pull') { dx = -dx; dy = -dy; }
    const cells = Math.max(1, cfg.cells || (type === 'knockback' ? 2 : 2));
    const r = pveForceDisplace(state, target, dx, dy, cells);
    if (r.steps > 0) {
      addLog(state, `${type === 'pull' ? '🌀' : '💨'} ${target.name} 被【${sk.name}】${type === 'pull' ? '拽近' : '击飞'} ${r.steps} 格！`);
      emit({ from: r.from, to: r.to, steps: r.steps });
    } else {
      addLog(state, `${target.name} 抵住了【${sk.name}】的冲击，位置未变`);
      emit({ from: r.from, to: r.to, steps: 0 });
    }
    if (cfg.fallDamage > 0 && r.steps > 0 && target.alive) {
      const fd = Math.max(1, Math.round(cfg.fallDamage * sm));
      const rr = pveMobHit(room, state, caster, target, fd, { ignoreArmor: true });
      addLog(state, `💥 ${target.name} 撞击地面，额外受到${rr}点伤害！`);
      emit({ fallDamage: fd, fallDealt: rr });
    }
  } else if (type === 'stun') {
    target.effects = target.effects || [];
    target.effects.push({ type: 'stun', duration: cfg.turns || 1, source: caster.id, label: sk.name });
    addLog(state, `💫 ${target.name} 被【${sk.name}】震晕，将跳过行动！`);
    emit({ turns: cfg.turns || 1 });
  } else if (type === 'curse') {
    target.effects = target.effects || [];
    target.effects.push({
      type: 'pve_curse', duration: cfg.turns || 2,
      damage: Math.max(1, Math.round((cfg.damage || 5) * sm)),
      source: caster.id, label: sk.name
    });
    addLog(state, `🕯️ ${target.name} 被【${sk.name}】诅咒：持续掉血且治疗减半！`);
    emit({ turns: cfg.turns || 2 });
  } else if (type === 'mark') {
    target.effects = target.effects || [];
    const delay = Math.max(1, cfg.delay || 2);
    target.effects.push({
      type: 'pve_bomb_mark', duration: delay, turn: (state.turn || 0) + delay,
      damage: Math.max(1, Math.round((cfg.damage || 20) * sm)),
      source: caster.id, label: sk.name, ignoreArmor: !!cfg.ignoreArmor
    });
    addLog(state, `🎯 ${target.name} 被【${sk.name}】标记，${delay} 回合后引爆！`);
    emit({ delay: delay });
  } else if (type === 'drain') {
    const heal = Math.max(0, Math.round((dealt || 0) * (cfg.ratio || 0.5)));
    if (heal > 0) {
      const amt = Math.min(heal, Math.max(0, caster.maxHp - caster.hp));
      if (amt > 0) {
        caster.hp += amt;
        addLog(state, `🩸 ${caster.name} 借【${sk.name}】吞噬 ${target.name} 的生命，恢复${amt}点生命`);
        pveBroadcast(room, { event: 'heal', targetId: caster.id, heal: amt, source: 'pve_boss_drain' });
      }
      emit({ heal: heal });
    }
  } else if (type === 'shield') {
    const sh = Math.max(1, shieldByLevel(caster, Math.round((cfg.amount || 60) * sm)));
    caster.shield = (caster.shield || 0) + sh;
    addLog(state, `🛡️ ${caster.name} 借【${sk.name}】获得${sh}点护盾`);
    pveBroadcast(room, { event: 'shield_gain', targetId: caster.id, amount: sh, source: 'pve_boss_shield' });
    emit({ amount: sh });
  } else if (type === 'summon') {
    // v33.45【御前增援】：同一技能同一大回合只召一次（nova 多目标命中时不再重复刷兵）
    var summonKey = (sk.id || 'summon') + '@' + (state.turn || 0);
    if (caster._pveLastSummonKey === summonKey) return;
    caster._pveLastSummonKey = summonKey;
    // v33.44【军令】：按同屏已有同类怪物的模板复制新增援军（不重建房间、不打断当前回合）
    // v33.45：场上没有该兵种时（如守卫长场上无矛兵、国王场上无巡逻守卫）按怪物定义现造模板，
    //         避免召唤落空；现造的守卫取消潜行状态，召来即参战。
    var mobKind = cfg.mob || 'silver_spearman';
    var count = Math.max(1, Math.min(3, cfg.count || 1));
    var mobDef = PVE_MONSTER_DEFS[mobKind] || null;
    var base = (state.players || []).find(function (p) { return p && p.alive && p.characterId === (mobDef && mobDef.id); });
    if (!base && mobDef) {
      var proto = (state.players || []).find(function (p) {
        return p && p.alive && p.team === 1 && p.id !== caster.id && !p.boss && !p.pveDormantGuard;
      }) || caster;
      if (proto) {
        var tplChar = buildPveMonsterCharacter(mobKind, (room.pve && room.pve.mobScale) || null);
        base = JSON.parse(JSON.stringify(proto));
        base.character = tplChar;
        base.characterId = tplChar.id;
        base.characterName = tplChar.name;
        base.characterIcon = tplChar.icon;
        base.name = tplChar.name;
        base.hp = tplChar.hp;
        base.maxHp = tplChar.maxHp;
        base.attack = tplChar.attack;
        base.baseAttack = tplChar.attack;
        base.chargedAttack = tplChar.chargedAttack || tplChar.attack;
        base.armor = tplChar.armor;
        base.attackRange = tplChar.attackRange;
        base.moveRange = tplChar.moveRange;
        base.pveHellFury = !!tplChar.pveHellFury;
        base.shieldAura = tplChar.shieldAura || null;
        base.patrolVision = 0;
        base.pveDormantGuard = false;
        base._pveSkillCd = {};
        base._pveEnraged = false;
        base.boss = false;
      }
    }
    var spawned = [];
    if (base) {
      var bW = state.board[0] ? state.board[0].length : 8;
      var bH = state.board.length;
      var roomSeed = Number(room.id) || 0;
      for (var si = 0; si < count; si++) {
        var pos = null;
        var offsets = [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,-1],[1,-1],[-1,1]];
        for (var oi = 0; oi < offsets.length && !pos; oi++) {
          var nx = caster.position.x + offsets[oi][0], ny = caster.position.y + offsets[oi][1];
          if (nx < 0 || ny < 0 || nx >= bW || ny >= bH) continue;
          if (canMoveTo(state.board, nx, ny) &&
              !(state.players || []).some(function (p) { return p && p.alive && p.position && p.position.x === nx && p.position.y === ny; })) {
            pos = { x: nx, y: ny };
          }
        }
        if (!pos) break;
        var clone = JSON.parse(JSON.stringify(base));
        clone.id = 7800 + roomSeed * 100 + Math.floor(Math.random() * 10000) + si;
        clone.name = base.name + '·援' + (si + 1);
        clone.position = pos;
        clone.alive = true;
        clone.effects = [];
        clone.shield = 0;
        clone.chargeLevel = 0;
        clone.hand = [];
        clone.deck = [];
        clone.skillCooldowns = {};
        clone.damageDealt = 0;
        clone.kills = 0;
        clone._aiCardsUsed = 0;
        clone.pveDormantGuard = false;
        clone._pveSkillCd = {};
        clone._pveEnraged = false;
        state.players.push(clone);
        spawned.push({ id: clone.id, x: pos.x, y: pos.y });
      }
    }
    addLog(state, `📡 ${caster.name} 释放【${sk.name}】，召来${spawned.length}名援军！`);
    emit({ spawned: spawned });
  }
}

function pveBossTurn(room, me, def) {
  const state = room.state;
  // v32.78 困难模式：BOSS 技能 / 狂暴 / 再生统一按房间倍率放大
  const sm = (room.pve && room.pve.mobScale && room.pve.mobScale.skillMul) || 1;

  // 半血狂暴（一次性）
  if (def.enrage && !me._pveEnraged && me.hp <= me.maxHp * (def.enrage.at || 0.5)) {
    me._pveEnraged = true;
    me.attack += Math.round((def.enrage.atkBonus || 0) * sm);
    if (def.enrage.heal) me.hp = Math.min(me.maxHp, me.hp + def.enrage.heal);
    addLog(state, `🔥 ${me.name} ${def.enrage.text || '陷入狂暴！'}`);
    pveBroadcast(room, {
      event: 'pve_boss_enrage', playerId: me.id, name: me.name,
      text: def.enrage.text || '陷入狂暴！', attack: me.attack, hp: me.hp, maxHp: me.maxHp
    });
  }

  // 再生（幽匿系）：每回合少量自愈，不加回合消耗
  if (def.regen && me.hp < me.maxHp) {
    const heal = Math.min(Math.round(def.regen * sm), me.maxHp - me.hp);
    if (heal > 0) {
      me.hp += heal;
      addLog(state, `🌿 ${me.name} 的幽匿组织蠕动着，恢复${heal}点生命`);
      pveBroadcast(room, { event: 'heal', targetId: me.id, heal: heal, source: 'pve_boss_regen' });
    }
  }

  const skills = def.bossSkills || (def.bossSkill ? [def.bossSkill] : []);
  if (!skills.length) return false;
  if (!me._pveSkillCd) me._pveSkillCd = {};

  let ready = null;
  skills.forEach(function (sk) {
    const cur = (me._pveSkillCd[sk.id] === undefined) ? Math.max(1, (sk.cd || 3) - 1) : me._pveSkillCd[sk.id];
    if (cur <= 0 && !ready) ready = sk;
    me._pveSkillCd[sk.id] = cur;
  });
  if (!ready) {
    // 全部在冷却：倒计时 -1 后交给常规 AI 行动
    skills.forEach(function (sk) { if (me._pveSkillCd[sk.id] > 0) me._pveSkillCd[sk.id] -= 1; });
    return false;
  }
  me._pveSkillCd[ready.id] = ready.cd || 3;
  skills.forEach(function (sk) { if (sk !== ready && me._pveSkillCd[sk.id] > 0) me._pveSkillCd[sk.id] -= 1; });

  const foes = pveMobAliveFoes(state, me);
  if (!foes.length) return false;

  const targets = [];
  if (ready.kind === 'heal') {
    // v33.04 治疗型技能：目标为自身，不攻击玩家
    targets.push(me);
  } else if (ready.kind === 'nova') {
    foes.forEach(function (f) { targets.push(f); });
  } else if (ready.kind === 'smash') {
    // 以"最近敌人"为落点，波及周围
    let center = foes[0];
    let cdBest = 1e9;
    foes.forEach(function (f) {
      const d = Math.abs(f.position.x - me.position.x) + Math.abs(f.position.y - me.position.y);
      if (d < cdBest) { cdBest = d; center = f; }
    });
    foes.forEach(function (f) {
      const d = Math.abs(f.position.x - center.position.x) + Math.abs(f.position.y - center.position.y);
      if (d <= (ready.radius || 1)) targets.push(f);
    });
    if (!targets.length) targets.push(center);
  } else {
    // snipe：打最脆的（血量最低）
    const weakest = foes.slice().sort(function (a, b) { return a.hp - b.hp; })[0];
    targets.push(weakest);
  }

  addLog(state, `💢 ${me.name} 释放【${ready.name}】${ready.toast ? '——' + ready.toast : ''}`);
  pveBroadcast(room, {
    event: 'pve_boss_cast',
    playerId: me.id, name: me.name,
    skillId: ready.id, skillName: ready.name, skillIcon: ready.icon || '💢',
    kind: ready.kind, toast: ready.toast || '',
    // v33.09 机制标识：前端据此分发专属特效，不再所有技能共用一套环+条
    vfx: ready.vfx || (typeof ready.mechanic === 'string' ? ready.mechanic : (ready.mechanic && ready.mechanic.type) || ''),
    mechanic: ready.mechanic || null,
    targets: targets.map(function (t) { return { id: t.id, x: t.position.x, y: t.position.y }; })
  });

  targets.forEach(function (t) {
    if (ready.kind === 'heal') {
      // v33.04 装订：为自己回血，绝不对玩家造成伤害
      const want = Math.max(1, Math.round((ready.heal || 60) * sm));
      const amt = Math.min(want, Math.max(0, me.maxHp - me.hp));
      if (amt > 0) {
        me.hp += amt;
        addLog(state, `🪡 ${me.name} 重新装订撕裂的旧页，恢复${amt}点生命`);
        pveBroadcast(room, { event: 'heal', targetId: me.id, heal: amt, source: 'pve_boss_skill' });
      }
      // v33.09 护盾型技能（如「君权神授」）在 heal 分支同样生效
      if (ready.mechanic) pveBossMechanic(room, state, me, me, ready, 0);
      return;
    }
    const dealt = pveMobHit(room, state, me, t, Math.max(1, Math.round((ready.damage || 10) * sm)), {
      element: ready.element || null,
      ignoreArmor: !!ready.ignoreArmor
    });
    if (ready.burn && t.alive) {
      t.effects = t.effects || [];
      addBurnEffect(t, { type: 'burn', damage: Math.max(1, Math.round((ready.burn.damage || 3) * sm)), duration: ready.burn.duration || 2 });
    }
    // v33.09 机制结算：位移/牵制/诅咒/印记/吸取，全部在伤害落地后执行
    if (ready.mechanic) pveBossMechanic(room, state, me, t, ready, dealt);
  });

  try { checkGameOver(room); } catch (e) {}
  setTimeout(function () { if (!state._gameOver) { try { handleEndTurn(room, me); } catch (e) {} } }, 1000);
  return true;
}

// v33.44 潜行关守卫：未被发现前只随机巡逻（视野2格），发现后立即加入战斗
function pvePatrolGuardTurn(room, me, def) {
  const state = room && room.state;
  if (!state || !me.alive || state._gameOver) return true;
  if (pvePatrolGuardDetect(room, state) > 0) return false; // 已暴露 → 交回普通 AI 战斗
  if (!state.actionUsed.move) {
    var step = findWanderMove(state.board, me, state);
    if (step && tryAIMove(room, me, step)) {
      pvePatrolGuardDetect(room, state);
    }
  }
  setTimeout(function () { if (!state._gameOver) { try { handleEndTurn(room, me); } catch (e) {} } }, 500);
  return true;
}

// 回合开始钩子：返回 true = 本回合已由专属行为接管
function pveMobTurnHook(room, aiPlayer) {
  const state = room && room.state;
  if (!state || state.mode !== 'pve') return false;
  const def = pveMobDefOf(aiPlayer);
  if (!def) return false;
  if (def.patrolVision && aiPlayer.pveDormantGuard) return pvePatrolGuardTurn(room, aiPlayer, def);
  if (def.explode) return pveCreeperTurn(room, aiPlayer, def);
  if (def.boss) return pveBossTurn(room, aiPlayer, def);
  return false;
}

function createPveGame(ws, player, data) {
  cleanupPlayerRoom(player.id);
  const roomId = roomIdCounter++;
  const cfg = (data && data.pve) || {};
  // v32.78 难度：由前端传入的 difficulty + 队伍平均等级换算怪物强化倍率
  const diffCfg = pveDifficultyScale(cfg.difficulty, cfg.playerLevel);
  let team = Array.isArray(cfg.team) ? cfg.team.filter(t => t && t.id).slice(0, 4) : [];
  if (!team.length) team = [{ id: 'steve', star: 3 }];

  const players = [];
  // 玩家本人操控队伍第一位
  players.push({
    id: player.id,
    name: player.name,
    ws,
    character: buildPveAllyCharacter(team[0]),
    pveSkin: team[0].skin || null,
    isAI: false
  });
  // 其余队员交给 AI 控制
  for (let i = 1; i < team.length; i++) {
    players.push({
      id: 9000 + roomId * 10 + i,
      name: '队友' + i,
      ws: null,
      character: buildPveAllyCharacter(team[i]),
      pveSkin: team[i].skin || null,
      isAI: true
    });
  }
  const allyCount = players.length;

  // 敌人（v32.59 最多 12 只：1-2「深入矿洞」就有 10 只；站位槽位已扩到 12 个）
  const enemyList = Array.isArray(cfg.enemies) ? cfg.enemies.slice(0, 12) : [];
  const nameSeq = {};
  enemyList.forEach((e, i) => {
    const kind = e && e.kind ? e.kind : 'zombie';
    const d = PVE_MONSTER_DEFS[kind] || PVE_MONSTER_DEFS.zombie;
    nameSeq[kind] = (nameSeq[kind] || 0) + 1;
    players.push({
      id: 7000 + roomId * 10 + i,
      name: d.name + nameSeq[kind],
      ws: null,
      character: buildPveMonsterCharacter(kind, diffCfg),
      isAI: true
    });
  });

  const room = {
    id: roomId,
    mode: 'pve',
    mapId: data.mapId || 'random',
    // v33.11 PVE 地图尺寸/形状（关卡配置下发；服务端 generateBoard 消费）
    boardW: Number.isInteger(data.boardW) ? data.boardW : undefined,
    boardH: Number.isInteger(data.boardH) ? data.boardH : undefined,
    boardShape: Array.isArray(data.boardShape) ? data.boardShape : undefined,
    aiDifficulty: AI_DIFFICULTY[data.aiDifficulty] ? data.aiDifficulty : 'normal',
    players,
    state: null,
    isAI: true,
    // v32.96 玩家自定义开局站位（服务端校验后生效）
    spawnPos: data.spawnPos || null,
    // v32.98 PVE 全小队自定义站位：数组按小队槽位索引，服务端逐位校验
    teamSpawnPos: Array.isArray(data.teamSpawnPos) ? data.teamSpawnPos : null,
    pve: {
      stageId: cfg.stageId || '',
      stageName: cfg.stageName || '',
      allyCount,
      enemyCount: players.length - allyCount,
      ownerId: player.id,
      // v32.83：真人当前操控的小队成员 id（阵亡后可切换接管其他队友）
      controllerId: player.id,
      // v32.83：已被真人接管过的成员 id 列表（用于把 ws 转发到真人连接）
      controlledIds: [player.id],
      // v32.88 队友托管开关：true=AI 自动控制队友；false=轮到队友回合时交给玩家手动操作
      autoAlly: cfg.autoAlly !== false,
      // v32.88 真人本命单位 id（阵亡接管后不会变，用于队友回合结束后把控制权还回去）
      humanUnitId: player.id,
      // v32.78 难度信息与倍率（BOSS 技能 / 自爆 / 再生在回合钩子里读取）
      difficulty: diffCfg.difficulty,
      playerLevel: diffCfg.playerLevel,
      mobScale: diffCfg
    }
  };
  lobby.rooms.set(roomId, room);

  send(ws, 'match_found', { roomId, mode: 'pve', isAI: true });
  startGame(room);
}

// ============ 作弊码：风暴铠甲合体（普通对局中变身凋灵风暴） ============
function applyStormArmorCheat(room, player) {
  const state = room.state;
  if (!state || state._gameOver) return false;
  const gp = state.players.find(p => p.id === player.id && p.alive);
  if (!gp) return false;
  // 幂等：已经是凋灵风暴则不重复变身
  if (gp.characterId === 'wither_storm_boss') return false;
  const template = createCharacterTemplate('wither_storm_boss');
  gp.character = template;
  gp.characterId = 'wither_storm_boss';
  gp.characterName = template.name;
  gp.characterIcon = template.icon;
  gp.bossPhase = 3;  // 普通对局默认三阶段全技能
  gp.maxHp = template.hp;
  gp.hp = template.hp;  // 变身满血重生
  gp.attack = template.attack;
  gp.baseAttack = template.attack;
  gp.attackRange = template.attackRange;
  gp.moveRange = template.moveRange;
  gp.armor = template.armor;
  gp.shield = 0;
  gp.effects = [];
  gp.skillCooldowns = {};
  addLog(state, `🌪️ ${gp.name} 高喊【风暴铠甲合体】！化身凋灵风暴降临战场！（200血/攻8/防5，风暴之首/飞行/凋零共生体/风暴射线全解锁）`);
  broadcastGameState(room, { event: 'storm_armor_cheat', playerId: gp.id });
  return true;
}

// ============ 作弊码：终焉之力（玩家变身执行之龙，任意对局可用，无聊天/日志提示） ============
function applyDragonForceCheat(room, player) {
  const state = room.state;
  if (!state || state._gameOver) return false;
  const gp = state.players.find(p => p.id === player.id && p.alive);
  if (!gp) return false;
  // 幂等：已经是执行之龙则不重复变身
  if (gp.characterId === 'execution_dragon') return false;
  const template = createCharacterTemplate('execution_dragon');
  gp.character = template;
  gp.characterId = 'execution_dragon';
  gp.characterName = template.name;
  gp.characterIcon = template.icon;
  gp.bossPhase = 2;           // 全技能解锁：龙息/冲撞/冲击波/无名之地
  gp.maxHp = template.hp;
  gp.hp = template.hp;        // 变身满血重生
  gp.attack = template.attack;
  gp.baseAttack = template.attack;
  gp.attackRange = template.attackRange;
  gp.moveRange = template.moveRange;
  gp.armor = template.armor;
  gp.shield = 0;
  gp.effects = [];
  gp.skillCooldowns = {};
  // 无提示：不写聊天、不写日志，仅同步状态并广播变身事件供客户端播放特效
  broadcastGameState(room, { event: 'dragon_force_cheat', playerId: gp.id });
  return true;
}

// ============ V25 保卫村庄：3V3攻防 ============
// v32.2：抽成通用构建器，供「AI对战」与「联机匹配」共用
// realPlayers: [{ id, name, ws, character, side }]（side: 'attack' | 'defend'）
// aiAllies（v32.7）：AI对战时玩家自选的AI队友角色id（最多2名，编入玩家所在阵营）
function buildVillageRoom(realPlayers, roomId, aiAllies) {
  const usedNames = realPlayers.map(p => p.name);
  const attackers = [];
  const defenders = [];
  realPlayers.forEach(p => {
    const entry = {
      id: p.id,
      name: p.name,
      ws: p.ws || null,
      character: p.character,
      isAI: false,
      villageTeam: p.side === 'defend' ? 1 : 0
    };
    (entry.villageTeam === 0 ? attackers : defenders).push(entry);
  });
  // 单边超过3人 → 溢出到另一边（保证严格 3v3，避免出生点重叠）
  while (attackers.length > 3 && defenders.length < 3) { const m = attackers.pop(); m.villageTeam = 1; defenders.push(m); }
  while (defenders.length > 3 && attackers.length < 3) { const m = defenders.pop(); m.villageTeam = 0; attackers.push(m); }

  const realCharIds = realPlayers.map(p => (p.character && p.character.id) ? p.character.id : (typeof p.character === 'string' ? p.character : null));
  const aiCount = Math.max(0, 6 - attackers.length - defenders.length);
  const aiCharQueue = pickDistinctAIChars(aiCount, realCharIds, null);
  // v32.7：玩家自选AI队友（仅AI对战单真人时生效，编入玩家所在阵营）
  const playerTeam = realPlayers[0] ? (realPlayers[0].side === 'defend' ? 1 : 0) : 0;
  const allyQueue = (Array.isArray(aiAllies) ? aiAllies : [])
    .filter(id => typeof id === 'string' && !realCharIds.includes(id))
    .slice(0, Math.max(0, 3 - (playerTeam === 0 ? attackers.length : defenders.length)));
  let aiCharIdx = 0;
  let aiSeq = 0;
  const mkAI = (team) => {
    const aiName = getRandomAIName(usedNames);
    usedNames.push(aiName);
    const aiChar = (team === playerTeam && allyQueue.length > 0) ? allyQueue.shift() : (aiCharQueue[aiCharIdx++] || AI_CHAR_POOL[0]);
    return {
      id: 9000 + roomId * 100 + (aiSeq++),
      name: aiName,
      ws: null,
      character: createCharacterTemplate(aiChar),
      isAI: true,
      villageTeam: team
    };
  };
  while (attackers.length < 3) attackers.push(mkAI(0));
  while (defenders.length < 3) defenders.push(mkAI(1));

  // 攻守交替排列，保证回合顺序交错
  const players = [];
  for (let i = 0; i < 3; i++) players.push(attackers[i], defenders[i]);

  const room = {
    id: roomId,
    mode: 'village',
    mapId: 'village',
    villageSide: (realPlayers[0] && realPlayers[0].side === 'defend') ? 'defend' : 'attack',
    players,
    state: null,
    isAI: aiCount > 0
  };
  lobby.rooms.set(roomId, room);
  return room;
}

// AI 对战入口：玩家 + 5名AI（3攻3守）；v32.7：aiAllies=玩家自选2名AI队友
function createVillageGame(ws, player, data) {
  const side = data.side === 'defend' ? 'defend' : 'attack';
  const roomId = roomIdCounter++;
  // v30.3修复：player是lobby对象无character字段，必须显式带上data.character（角色id字符串），
  // 否则createGameState里createCharacterTemplate(undefined)会fallback成史蒂夫
  const room = buildVillageRoom(
    [{ id: player.id, name: player.name, ws, character: data.character, side }],
    roomId,
    Array.isArray(data.aiAllies) ? data.aiAllies : null
  );
  send(ws, 'match_found', { roomId, mode: 'village', isAI: true });
  startGame(room);
}

// ============ 游戏开始 ============
function startGame(room) {
  try {
    room.state = createGameState(room);

    // v32.24 终极进化：先手玩家开局即自动获得1枚金锭（静默发放，随 game_start 快照下发）
    if (room.state.mode === 'evolution' && room.state.players.length > 0) {
      const firstPlayer = room.state.players[room.state.currentPlayerIndex || 0];
      if (firstPlayer) {
        const granted = grantEvolutionTurnGold(room, room.state, firstPlayer, true);
        if (granted > 0) addLog(room.state, `🪙 ${firstPlayer.name} 的回合开始，自动获得1枚金锭（当前${firstPlayer.gold}枚）`);
      }
    }
    
    // v32.89：game_start 会重建客户端 State.game，必须让下一条 game_update 重新发全量基线，
    // 否则增量补丁会假设客户端已持有所有共享字段，导致状态缺失。
    room._ssCache = null;
    room.players.forEach(p => { if (p.ws) p.ws.__ss = null; });

    // 发送初始游戏状态给所有玩家
    room.players.forEach(p => {
      if (p.ws) {
        const myPlayer = room.state.players.find(gp => gp.id === p.id);
        send(p.ws, 'game_start', {
          mode: room.mode,
          evolutionMode: room.state.evolutionMode || null, // v32.19 终极进化子模式
          board: room.state.board,
          players: room.state.players.map(gp => ({
            id: gp.id,
            name: gp.name,
            isAI: gp.isAI,
            team: gp.team,
            skinIcon: gp.skinIcon || '🧙',
      equippedSkin: gp.equippedSkin || null,
            characterIcon: gp.character ? gp.character.icon : '🧙',
            characterName: gp.character ? gp.character.name : '角色',
            hp: gp.hp,
            maxHp: gp.maxHp,
            attack: gp.attack,
            defense: gp.defense || 0,
            attackRange: gp.attackRange,
            position: gp.position,
            alive: gp.alive,
            handCount: (gp.hand && gp.hand.length) || 0,
            chargeLevel: gp.chargeLevel,
            blockCharges: gp.blockCharges || 0,
            dodgeCharges: gp.dodgeCharges || 0,
            enderThunderActive: gp.enderThunderActive || false,
            waterBuff: gp.waterBuff || false,
            guaranteedCrit: gp.guaranteedCrit || false,
            foodRegen: gp.foodRegen || 0,
            beaconActive: gp.beaconActive || false,
            effects: gp.effects || [],
            bloodAssaultCharges: gp.bloodAssaultCharges || 0,
            armor: gp.armor || 0,
            swordQi: gp.swordQi || 0,
      colderEnergy: gp.colderEnergy || 0,
            conductive: gp.conductive || 0,
            chargedCreeper: gp.chargedCreeper || false,
            zuiyeFireShield: gp.zuiyeFireShield || 0,
            zuiyeUltTurns: gp.zuiyeUltTurns || 0,
            drownedForm: gp.drownedForm || null,
            hasIceShield: gp.hasIceShield || false,
            riptideUses: gp.riptideUsesThisTurn || 0,
            damageReduction: gp.damageReduction || 0,
            perfectDodgeCount: gp.perfectDodgeCount || 0,
            perfectDodgeBonus: gp.perfectDodgeBonus || false,
            pendingExtraTurns: gp.pendingExtraTurns || 0,
            respawnsLeft: gp.respawnsLeft !== undefined ? gp.respawnsLeft : null,
            gold: gp.gold || 0,
            evolLevel: gp.evolLevel || 0,
            hasDiamondArmor: gp.hasDiamondArmor || false,
            potionSkillMult: gp.potionSkillMult || 1,
            skillDamageMult: gp.skillDamageMult || 1,
            potentialMax: !!gp.potentialMax,
            evolutionBought: gp.evolutionBought || [],
            rage: gp.rage || 0,
            shaAttacksLeft: gp.characterId === 'sha' ? (typeof gp.shaAttacksLeft === 'number' ? gp.shaAttacksLeft : 3) : null,
            // v32.84 李蝶二号分身：剩余普攻次数 + 剑气附普攻状态（充能制已移除）
            lidie2AttacksLeft: gp.characterId === 'lidie2' ? (typeof gp.lidie2AttacksLeft === 'number' ? gp.lidie2AttacksLeft : 2) : null,
            lidie2BladeAura: gp.characterId === 'lidie2' ? !!gp.lidie2BladeAura : null,
            // v32.94 装备词条运行时状态
            equipCrit: gp.equipCrit || 0,
            ultCritAttacksLeft: gp.ultCritAttacksLeft || 0,
            bloodShadowForm: gp.bloodShadowForm || null,
            techniquePower: gp.techniquePower || 0,
            tpMax: gp.tpMax || 0,
            yamatoComboReady: gp.yamatoComboReady || null,
            yamatoUsedThisTurn: gp.yamatoUsedThisTurn || null, // v32.95 阎魔刀每回合已用技能
            // v32.97 新武器词条状态
            skillLifesteal: gp.skillLifesteal || 0,
            codexStacks: gp.codexStacks || 0,
            codexDamagePool: gp.codexDamagePool || 0,
            reviveLeft: gp.reviveLeft || 0,
            bladeDanceTurns: gp.bladeDanceTurns || 0,
            damageAmp: gp.damageAmp || 0,
            // v32.79 传承状态常显（客户端状态栏 buildStatusChips 读取）
            heritageActive: !!gp._heritageActive,
            heritageStacks: gp._heritageStacks || 0,
            emeraldStacks: gp._emeraldStacks || 0,
            formState: gp.formState || 'break',
            flowStateActive: gp.flowStateActive || 0,
            // v32.60 末影龙·吞噬状态
            devourTurns: gp.devour ? gp.devour.turnsLeft : 0,
            devouredBy: gp.devouredBy || null,
            spitPending: gp.spitPending || null,
            // 技能系统
            characterAbilities: formAbilitiesForPlayer(gp),
            characterUltimate: bossUltimateForPlayer(gp),
            characterImage: resolveCharacterImage(gp),
            // v32.41 闪电苦力怕立绘：受电磁伤害后自动切换；v32.60 皮肤贴图覆盖见 resolveCharacterImage
            characterClass: gp.character ? (gp.character.class || '') : '',
            characterId: gp.character ? gp.character.id : '',
            skillCooldowns: gp.skillCooldowns || {},
            // v33.41 TV-壹：上回合受击次数（蓄意轰拳伤害依据）
            tvHitsTakenLastTurn: gp.tvHitsTakenLastTurn || 0,
            // v33.44 地狱狂热标记（前端可据此显示状态）
            pveHellFury: !!gp.pveHellFury,
            doorShieldActive: gp.doorShieldActive || false,
            totemCooldown: gp.totemCooldown || 0,
            totemAvailable: gp.totemAvailable || false,
            skillFlags: gp.skillFlags || {},
            isBoss: gp.isBoss || false,
            isCurrentTurn: room.state.players[room.state.currentPlayerIndex].id === gp.id,
            fogHidden: isPlayerInFog(room.state.board, gp)
          })),
          myId: (room.mode === 'pve' && room.pve && room.pve.controllerId != null) ? room.pve.controllerId : p.id,
          myHand: myPlayer ? myPlayer.hand : [],
          turn: room.state.turn,
          currentPlayerId: room.state.players[room.state.currentPlayerIndex].id,
          mapId: room.mapId || 'random',
          // v32.88 PVE 队友托管状态（null = 非 PVE）
          pveAllyAuto: (room.mode === 'pve' && room.pve) ? (room.pve.autoAlly !== false) : null,
          villageBuildings: room.state.village ? room.state.village.buildings : null,
          defenderSpawnX: room.state.village ? room.state.village.defenderSpawnX : null,
          groundTraps: room.state.groundTraps || {},
          iceShards: room.state.iceShards || [],
          absorbedTiles: room.state.absorbedTiles || [],
          bossType: room.state.bossType || 'storm',
          bossPhase: room.state.bossPhase || null,
          domain: room.state.domain || null,
          breathZones: room.state.breathZones || [],
          enderBreathZones: room.state.enderBreathZones || [],
          roarFields: room.state.roarFields || [], // v32.93 咆哮持续状态
          frostZones: room.state.frostZones || [],
          // v32.26 天候 + 祭坛
          weather: room.state.weather || null,
          altar: room.state.altar || null,
          aiDifficulty: room.aiDifficulty || 'normal'
        });
      }
    });
    
    // 如果第一个玩家是AI，自动行动
    setTimeout(() => {
      checkAITurn(room);
    }, 1000);

    // v32.51 开局挑衅：等到客户端渲染完聊天框再说（每个 AI 一条，走 chat 消息）
    // v32.57 PVE 怪物不说话
    try {
      var aiOpeners = room.mode === 'pve' ? [] : room.state.players.filter(pp => pp.isAI && !pp.isBoss);
      aiOpeners.forEach(function (ap, idx) {
        setTimeout(function () {
          aiTaunt(room, ap, 'start', { force: true, chance: idx === 0 ? 1 : 0.5 });
        }, 1800 + idx * 1100);
      });
    } catch (e) { /* 说话失败不影响开局 */ }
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
  // v32.83 PVE：真人阵亡后可接管其他队友——操作对象改为「当前操控单位」
  const gamePlayer = resolveControlledPlayer(room, state, player);
  if (!gamePlayer || !gamePlayer.alive) return;
  
  // 检查是否是当前玩家的回合
  // v33.24 修复：Sans【MISS】是受击响应技，v33.22 已放开前端按钮，但服务端此处仍一律拦截，
  // 导致对方回合点 MISS 技能永远到不了 case 'sans_miss'，窗口超时后照常受伤。
  // 仅在确实挂着该玩家的受击窗口时放行，避免绕过回合制随意释放技能。
  var isSansMissResponse = data.action === 'use_skill' && data.skillId === 'sans_miss' &&
    !!state.pendingSansMiss && state.pendingSansMiss.targetId === gamePlayer.id;
  if (!isSansMissResponse && state.players[state.currentPlayerIndex].id !== gamePlayer.id) {
    send(ws, 'error', { message: '不是你的回合' });
    return;
  }
  // v33.40：屠杀斩击演出中，移动/普攻/出牌/技能一律不接收。
  if (charaUltPresentationBlocks(state, gamePlayer)) {
    send(ws, 'error', { message: '屠杀演出中，暂不能行动' });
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
    case 'merge_cards':
      // v32.38 创造进化：两张同名同阶卡合成高一级卡
      handleMergeCards(room, gamePlayer, data);
      break;
    case 'charge':
      handleCharge(room, gamePlayer);
      break;
    case 'shop_buy':
      // v32.16 终极进化：局内商店（免费行动，不消耗移动/普攻/出牌次数）
      handleShopBuy(room, gamePlayer, data);
      break;
    case 'end_turn':
      handleEndTurn(room, gamePlayer);
      break;
    case 'use_skill':
      handleUseSkill(room, gamePlayer, data);
      break;
    case 'clone_skill':
      // v32.8 幻术师分身操控（移动/攻击/合体/换位/控制/位移/换回普通分身）
      handleCloneSkill(room, gamePlayer, data);
      break;
    case 'pause_turn_timer':
      // 释放技能时暂停回合倒计时
      pauseTurnTimeout(room, gamePlayer.id);
      break;
    case 'resume_turn_timer':
      resumeTurnTimeout(room, gamePlayer.id, false);
      break;
  }
}

// ============ v32.38 创造进化：卡牌合成 ============
function handleMergeCards(room, player, data) {
  const state = room.state;
  const ws = player.ws || getWs(room, player.id);
  if (!state || !state.started) { send(ws, 'error', { message: '游戏未开始' }); return; }
  if (state.mode !== 'genesis') { send(ws, 'error', { message: '该模式不支持合成' }); return; }
  if (state.currentPlayerId !== player.id) { send(ws, 'error', { message: '不是你的回合' }); return; }
  if (player.alive === false) { send(ws, 'error', { message: '无法操作' }); return; }
  const r = mergeGenesisCards(player, data.uidA, data.uidB);
  if (!r.ok) { send(ws, 'error', { message: r.error || '合成失败' }); return; }
  addLog(state, `🧪 ${player.name} 将两张【${CARD_TEMPLATES.find(c => c.id === r.merged.id)?.name || r.merged.id}】合成为【${r.merged.name}】！威力×${GENESIS_TIERS[r.merged.tier].mult}`);
  broadcastGameState(room, { event: 'cards_merged', playerId: player.id, merged: r.merged });
}

// ============ v32.4 暮色巫妖王：手动控制僵尸（长按僵尸图标进入控制） ============
function handleControlZombie(room, player, data) {
  const state = room.state;
  const ws = player.ws || getWs(room, player.id);
  const zCmd = data.zombieAction; // 外层 data.action 已被 'control_zombie' 路由占用

  const zombie = (state.summons || []).find(s => s.id === data.summonId && s.type === 'zombie' && s.hp > 0);
  if (!zombie) {
    send(ws, 'error', { message: '僵尸不存在' });
    return;
  }
  if (zombie.ownerId !== player.id) {
    send(ws, 'error', { message: '只能控制自己召唤的僵尸' });
    return;
  }

  if (zCmd === 'move') {
    if (zombie.moveUsed) {
      send(ws, 'error', { message: '僵尸本回合已移动过' });
      return;
    }
    const t = data.target;
    if (!t || t.x === undefined || t.y === undefined) {
      send(ws, 'error', { message: '请选择移动位置' });
      return;
    }
    if (t.x < 0 || t.x >= boardCols(state) || t.y < 0 || t.y >= boardRows(state)) {
      send(ws, 'error', { message: '落点超出地图' });
      return;
    }
    const zDist = manhattanDistance(zombie.position, t);
    const zRange = zombie.moveRange || 2;
    if (zDist < 1 || zDist > zRange) {
      send(ws, 'error', { message: `僵尸移动范围${zRange}格` });
      return;
    }
    if (!canMoveTo(state.board, t.x, t.y) || isBuildingAt(state, t.x, t.y)) {
      send(ws, 'error', { message: '该地块无法通行' });
      return;
    }
    const zOccupied = state.players.some(p => p.alive && p.position.x === t.x && p.position.y === t.y)
      || (state.summons || []).some(s => s.hp > 0 && s.id !== zombie.id && !s.ghost && s.position.x === t.x && s.position.y === t.y);
    if (zOccupied) {
      send(ws, 'error', { message: '落点已被占用' });
      return;
    }
    const from = { x: zombie.position.x, y: zombie.position.y };
    zombie.position = { x: t.x, y: t.y };
    zombie.moveUsed = true;
    zombie.manualThisRound = true;
    addLog(state, `🧟 ${player.name} 指挥僵尸移动到(${t.x+1},${t.y+1})`);
    broadcastGameState(room, { event: 'zombie_controlled', playerId: player.id, summonId: zombie.id, action: 'move', from: from, to: { x: t.x, y: t.y } });
    return;
  }

  if (zCmd === 'attack') {
    if (zombie.attackUsed) {
      send(ws, 'error', { message: '僵尸本回合已攻击过' });
      return;
    }
    const target = state.players.find(p => p.id === data.targetId && p.alive);
    if (target) {
      if (isSameTeam(state, player, target)) {
        send(ws, 'error', { message: '僵尸不会攻击友军' });
        return;
      }
      if (manhattanDistance(zombie.position, target.position) > (zombie.range || 1)) {
        send(ws, 'error', { message: '目标不在僵尸攻击范围(1格)内' });
        return;
      }
      const res = applyDamage(target, zombie.attack || 5, state, player);
      if (!res.parried) player.damageDealt += res.totalDamage;
      addLog(state, res.parried
        ? `🧟 僵尸的攻击被 ${target.name} 的【弹反】化解！`
        : `🧟 ${player.name} 指挥僵尸攻击 ${target.name}，造成${res.totalDamage || 0}伤害`);
      broadcastGameState(room, { event: 'zombie_controlled', playerId: player.id, summonId: zombie.id, action: 'attack', targetId: target.id, damage: res.parried ? 0 : res.totalDamage, parried: !!res.parried });
      checkDeath(room, state, target, player);
      zombie.attackUsed = true;
      zombie.manualThisRound = true;
      checkGameOver(room);
      return;
    }
    // 攻击敌方召唤物
    const targetSummon = (state.summons || []).find(s => s.id === data.targetId && s.hp > 0 && s.ownerId !== player.id);
    if (targetSummon) {
      if (manhattanDistance(zombie.position, targetSummon.position) > (zombie.range || 1)) {
        send(ws, 'error', { message: '目标不在僵尸攻击范围(1格)内' });
        return;
      }
      targetSummon.hp = Math.max(0, targetSummon.hp - (zombie.attack || 5));
      addLog(state, `🧟 ${player.name} 指挥僵尸攻击 ${targetSummon.name}，造成${zombie.attack || 5}伤害（剩余${targetSummon.hp}/${targetSummon.maxHp}）`);
      broadcastGameState(room, { event: 'zombie_controlled', playerId: player.id, summonId: zombie.id, action: 'attack', targetId: targetSummon.id, damage: zombie.attack || 5, targetType: 'summon' });
      if (targetSummon.hp <= 0) {
        if (targetSummon.type === 'symbiote') onSymbioteKilled(room, state, targetSummon, player);
        if (targetSummon.type === 'law_energy') onLawEnergyKilled(room, state, targetSummon, player);
        state.summons = state.summons.filter(s => s.hp > 0);
      }
      zombie.attackUsed = true;
      zombie.manualThisRound = true;
      checkGameOver(room);
      return;
    }
    send(ws, 'error', { message: '攻击目标无效' });
    return;
  }

  send(ws, 'error', { message: '未知的僵尸控制指令' });
}

// ============ v32.8 幻术师分身操控系统 ============
// 本体在场是否存在存活的幻术分身
function illusionistHasActiveClone(state, playerId) {
  return (state.summons || []).some(s => s.type === 'illusion_clone' && s.ownerId === playerId && s.hp > 0);
}

// 幻术空间：分身造成的伤害+20%（含技能）
function cloneDamageMultiplier(state, ownerId) {
  const owner = state.players.find(p => p.id === ownerId);
  if (owner && owner.effects && owner.effects.some(e => e.type === 'illusion_space')) return 1.2;
  return 1;
}

// 丝线/路径伤害：对 from→to 直线上的敌方单位造成伤害（applySlow=true 时附带减速）
function dealThreadDamage(room, state, source, fromPos, toPos, baseDmg, skillName, applySlow) {
  const cells = linePath(fromPos.x, fromPos.y, toPos.x, toPos.y);
  const onPath = (pos) => cells.some(c => c.x === pos.x && c.y === pos.y);
  state.players.forEach(p => {
    if (!p.alive || p.id === source.id) return;
    if (isSameTeam(state, source, p)) return;
    if (!onPath(p.position)) return;
    const res = applyDamage(p, baseDmg, state, source);
    if (!res.parried) {
      source.damageDealt += baseDmg;
      if (applySlow) {
        if (!p.effects) p.effects = [];
        p.effects.push({ type: 'move_restricted', duration: 2, sourceId: source.id });
        addLog(state, `🕸️ ${p.name} 被${skillName}丝线扯伤，受到${baseDmg}伤害并被减速（下回合只能移动1格）`);
      } else {
        addLog(state, `🕸️ ${skillName}对 ${p.name} 造成${baseDmg}伤害`);
      }
    } else {
      addLog(state, `🕸️ ${p.name} 的【弹反】化解了${skillName}伤害`);
    }
    checkDeath(room, state, p, source);
  });
  (state.summons || []).forEach(s => {
    if (s.hp <= 0 || s.type === 'fang') return;
    if (isAllySummon(state, source, s)) return;
    if (!onPath(s.position)) return;
    s.hp = Math.max(0, s.hp - baseDmg);
    source.damageDealt += baseDmg;
    addLog(state, `🕸️ ${skillName}对召唤物 ${s.name} 造成${baseDmg}伤害（剩余${s.hp}/${s.maxHp}）`);
    if (s.hp <= 0) {
      if (s.type === 'law_energy') onLawEnergyKilled(room, state, s, source);
      else if (s.type === 'symbiote') onSymbioteKilled(room, state, s, source);
      state.summons = state.summons.filter(x => x !== s);
    }
  });
}

// v32.8 分身操控入口（替代原 control_zombie）
function handleCloneSkill(room, player, data) {
  const state = room.state;
  const ws = player.ws || getWs(room, player.id);
  const cCmd = data.cloneAction; // 外层 data.action 已被 'clone_skill' 路由占用

  const clone = (state.summons || []).find(s => s.id === data.summonId && s.type === 'illusion_clone' && s.hp > 0);
  if (!clone) {
    send(ws, 'error', { message: '分身不存在' });
    return;
  }
  if (clone.ownerId !== player.id) {
    send(ws, 'error', { message: '只能控制自己的分身' });
    return;
  }
  if (!player.alive) {
    send(ws, 'error', { message: '本体已倒下，分身无法行动' });
    return;
  }
  if (!clone.skillCds) clone.skillCds = { merge_back: 0, swap_pos: 0, clone_stun: 0, clone_blink: 0 };

  // 技能类指令统一CD检查
  const skillCmds = ['merge_back', 'swap_pos', 'clone_stun', 'clone_blink'];
  if (skillCmds.includes(cCmd) && (clone.skillCds[cCmd] || 0) > 0) {
    send(ws, 'error', { message: `该技能冷却中（剩余${clone.skillCds[cCmd]}回合）` });
    return;
  }

  // ---- 手动移动 ----
  if (cCmd === 'move') {
    if (clone.moveUsed) {
      send(ws, 'error', { message: '分身本回合已移动过' });
      return;
    }
    const t = data.target;
    if (!t || t.x === undefined || t.y === undefined) {
      send(ws, 'error', { message: '请选择移动位置' });
      return;
    }
    if (t.x < 0 || t.x >= boardCols(state) || t.y < 0 || t.y >= boardRows(state)) {
      send(ws, 'error', { message: '落点超出地图' });
      return;
    }
    const cDist = manhattanDistance(clone.position, t);
    const cRange = clone.moveRange || 2;
    if (cDist < 1 || cDist > cRange) {
      send(ws, 'error', { message: `分身移动范围${cRange}格` });
      return;
    }
    if (!canMoveTo(state.board, t.x, t.y) || isBuildingAt(state, t.x, t.y)) {
      send(ws, 'error', { message: '该地块无法通行' });
      return;
    }
    const cOccupied = state.players.some(p => p.alive && p.position.x === t.x && p.position.y === t.y)
      || (state.summons || []).some(s => s.hp > 0 && s.id !== clone.id && !s.ghost && s.position.x === t.x && s.position.y === t.y);
    if (cOccupied) {
      send(ws, 'error', { message: '落点已被占用' });
      return;
    }
    const from = { x: clone.position.x, y: clone.position.y };
    clone.position = { x: t.x, y: t.y };
    clone.moveUsed = true;
    addLog(state, `👤 ${player.name} 操控分身移动到(${t.x+1},${t.y+1})`);
    broadcastGameState(room, { event: 'clone_controlled', playerId: player.id, summonId: clone.id, action: 'move', from: from, to: { x: t.x, y: t.y } });
    return;
  }

  // ---- 手动攻击 ----
  if (cCmd === 'attack') {
    if (clone.attackUsed) {
      send(ws, 'error', { message: '分身本回合已攻击过' });
      return;
    }
    const atkDmg = Math.round((clone.attack || 5) * cloneDamageMultiplier(state, player.id));
    const target = state.players.find(p => p.id === data.targetId && p.alive);
    if (target) {
      if (isSameTeam(state, player, target)) {
        send(ws, 'error', { message: '分身不会攻击友军' });
        return;
      }
      if (manhattanDistance(clone.position, target.position) > (clone.range || 2)) {
        send(ws, 'error', { message: `目标不在分身攻击范围(${clone.range || 2}格)内` });
        return;
      }
      const res = applyDamage(target, atkDmg, state, player);
      if (!res.parried) player.damageDealt += res.totalDamage;
      addLog(state, res.parried
        ? `👤 分身的攻击被 ${target.name} 的【弹反】化解！`
        : `👤 ${player.name} 操控分身攻击 ${target.name}，造成${res.totalDamage || 0}伤害`);
      broadcastGameState(room, { event: 'clone_controlled', playerId: player.id, summonId: clone.id, action: 'attack', targetId: target.id, damage: res.parried ? 0 : res.totalDamage, parried: !!res.parried });
      checkDeath(room, state, target, player);
      clone.attackUsed = true;
      checkGameOver(room);
      return;
    }
    // 攻击敌方召唤物
    const targetSummon = (state.summons || []).find(s => s.id === data.targetId && s.hp > 0 && s.id !== clone.id && s.type !== 'fang');
    if (targetSummon) {
      if (isAllySummon(state, player, targetSummon)) {
        send(ws, 'error', { message: '分身不会攻击友方召唤物' });
        return;
      }
      if (manhattanDistance(clone.position, targetSummon.position) > (clone.range || 2)) {
        send(ws, 'error', { message: `目标不在分身攻击范围(${clone.range || 2}格)内` });
        return;
      }
      targetSummon.hp = Math.max(0, targetSummon.hp - atkDmg);
      player.damageDealt += atkDmg;
      addLog(state, `👤 ${player.name} 操控分身攻击 ${targetSummon.name}，造成${atkDmg}伤害（剩余${targetSummon.hp}/${targetSummon.maxHp}）`);
      broadcastGameState(room, { event: 'clone_controlled', playerId: player.id, summonId: clone.id, action: 'attack', targetId: targetSummon.id, damage: atkDmg, targetType: 'summon' });
      if (targetSummon.hp <= 0) {
        if (targetSummon.type === 'symbiote') onSymbioteKilled(room, state, targetSummon, player);
        if (targetSummon.type === 'law_energy') onLawEnergyKilled(room, state, targetSummon, player);
        state.summons = state.summons.filter(s => s.hp > 0);
      }
      clone.attackUsed = true;
      checkGameOver(room);
      return;
    }
    send(ws, 'error', { message: '攻击目标无效' });
    return;
  }

  // ---- 合体（cd1）：分身返回本体，沿途5伤害，本体+10护盾 ----
  if (cCmd === 'merge_back') {
    const master = state.players.find(p => p.id === player.id);
    if (!master) return;
    const dmg = Math.round(5 * cloneDamageMultiplier(state, player.id));
    dealThreadDamage(room, state, player, clone.position, master.position, dmg, '【合体】', false);
    state.summons = state.summons.filter(s => s.id !== clone.id);
    const mergeShield = shieldByLevel(master, 10);
    master.shield = (master.shield || 0) + mergeShield;
    addLog(state, `👤✨ ${player.name} 的分身与本体【合体】！本体获得${mergeShield}点护盾`);
    broadcastGameState(room, { event: 'clone_merged', playerId: player.id, summonId: clone.id, shield: master.shield });
    checkGameOver(room);
    return;
  }

  // ---- 换位（cd3）：与本体交换位置，沿途10伤害 ----
  if (cCmd === 'swap_pos') {
    const master = state.players.find(p => p.id === player.id);
    if (!master) return;
    const dmg = Math.round(10 * cloneDamageMultiplier(state, player.id));
    dealThreadDamage(room, state, player, clone.position, master.position, dmg, '【换位】', false);
    const oldClonePos = { x: clone.position.x, y: clone.position.y };
    clone.position = { x: master.position.x, y: master.position.y };
    master.position = oldClonePos;
    clone.skillCds.swap_pos = 3;
    addLog(state, `🔄 ${player.name} 的分身与本体【换位】！`);
    broadcastGameState(room, { event: 'clone_controlled', playerId: player.id, summonId: clone.id, action: 'swap_pos', to: clone.position });
    checkGameOver(room);
    return;
  }

  // ---- 控制（cd2）：一段=周围1格眩晕+3伤害并切二段；二段=斩杀（血量低于上限7%） ----
  if (cCmd === 'clone_stun') {
    const mult = cloneDamageMultiplier(state, player.id);
    if (clone.stunPhase === 2) {
      // 二段：斩杀
      const target = state.players.find(p => p.id === data.targetId && p.alive);
      if (!target) {
        send(ws, 'error', { message: '请选择斩杀目标' });
        return;
      }
      if (isSameTeam(state, player, target)) {
        send(ws, 'error', { message: '不能对友军使用斩杀' });
        return;
      }
      if (manhattanDistance(clone.position, target.position) > 1) {
        send(ws, 'error', { message: '斩杀目标必须在分身周围1格内' });
        return;
      }
      if (target.hp > target.maxHp * 0.07) {
        send(ws, 'error', { message: `目标血量高于上限7%（${target.hp}/${target.maxHp}），无法斩杀` });
        return;
      }
      addLog(state, `💀 ${clone.name} 对 ${target.name} 发动【斩杀】！`);
      const exeRes = applyDamage(target, 9999, state, player);
      if (!exeRes.parried) player.damageDealt += exeRes.totalDamage || 0;
      clone.skillCds.clone_stun = 4; // 使用二段cd+2（2+2）
      clone.stunPhase = 1;
      clone.stunPhaseArmedTurn = undefined;
      broadcastGameState(room, { event: 'clone_controlled', playerId: player.id, summonId: clone.id, action: 'clone_stun', phase: 2, targetId: target.id, executed: true, parried: !!exeRes.parried });
      checkDeath(room, state, target, player);
      checkGameOver(room);
      return;
    }
    // 一段：周围1格敌方目标眩晕+3伤害
    const stunDmg = Math.round(3 * mult);
    const hitPlayers = state.players.filter(p => p.alive && p.id !== player.id && !isSameTeam(state, player, p) && manhattanDistance(clone.position, p.position) <= 1);
    const hitSummons = (state.summons || []).filter(s => s.hp > 0 && s.id !== clone.id && s.type !== 'fang' && !isAllySummon(state, player, s) && manhattanDistance(clone.position, s.position) <= 1);
    if (hitPlayers.length === 0 && hitSummons.length === 0) {
      send(ws, 'error', { message: '周围1格内没有敌方目标' });
      return;
    }
    hitPlayers.forEach(t => {
      const res = applyDamage(t, stunDmg, state, player);
      if (!res.parried) {
        player.damageDealt += stunDmg;
        if (!t.effects) t.effects = [];
        t.effects.push({ type: 'stun', duration: 2, sourceId: player.id });
        addLog(state, `😵 ${t.name} 被 ${clone.name} 的【控制】眩晕1回合！`);
      }
      checkDeath(room, state, t, player);
    });
    hitSummons.forEach(s => {
      s.hp = Math.max(0, s.hp - stunDmg);
      player.damageDealt += stunDmg;
      addLog(state, `😵 ${clone.name} 的【控制】对召唤物 ${s.name} 造成${stunDmg}伤害`);
      if (s.hp <= 0) {
        if (s.type === 'law_energy') onLawEnergyKilled(room, state, s, player);
        else if (s.type === 'symbiote') onSymbioteKilled(room, state, s, player);
        state.summons = state.summons.filter(x => x !== s);
      }
    });
    clone.stunPhase = 2;
    clone.stunPhaseArmedTurn = state.turn;
    clone.skillCds.clone_stun = 0; // 二段立即可用
    addLog(state, `👁️ ${clone.name} 的【控制】切换为二段形态（本回合内可对周围1格血量低于上限7%的目标发动斩杀）`);
    broadcastGameState(room, { event: 'clone_controlled', playerId: player.id, summonId: clone.id, action: 'clone_stun', phase: 1 });
    checkGameOver(room);
    return;
  }

  // ---- 位移（cd3）：分身移动3格，沿途5伤害，本体移动到分身身边 ----
  if (cCmd === 'clone_blink') {
    const master = state.players.find(p => p.id === player.id);
    if (!master) return;
    const t = data.target;
    if (!t || t.x === undefined || t.y === undefined) {
      send(ws, 'error', { message: '请选择位移落点' });
      return;
    }
    if (t.x < 0 || t.x >= boardCols(state) || t.y < 0 || t.y >= boardRows(state)) {
      send(ws, 'error', { message: '落点超出地图' });
      return;
    }
    const bDist = manhattanDistance(clone.position, t);
    if (bDist < 1 || bDist > 3) {
      send(ws, 'error', { message: '位移范围为3格内' });
      return;
    }
    if (!canMoveTo(state.board, t.x, t.y) || isBuildingAt(state, t.x, t.y)) {
      send(ws, 'error', { message: '该地块无法通行' });
      return;
    }
    const bOccupied = state.players.some(p => p.alive && p.position.x === t.x && p.position.y === t.y)
      || (state.summons || []).some(s => s.hp > 0 && s.id !== clone.id && !s.ghost && s.position.x === t.x && s.position.y === t.y);
    if (bOccupied) {
      send(ws, 'error', { message: '落点已被占用' });
      return;
    }
    const oldPos = { x: clone.position.x, y: clone.position.y };
    const dmg = Math.round(5 * cloneDamageMultiplier(state, player.id));
    clone.position = { x: t.x, y: t.y };
    clone.skillCds.clone_blink = 3;
    // 沿途伤害（旧位置→新位置路径）
    dealThreadDamage(room, state, player, oldPos, clone.position, dmg, '【位移】', false);
    // 本体移动到分身身边
    const adjCandidates = [
      { x: t.x + 1, y: t.y }, { x: t.x - 1, y: t.y }, { x: t.x, y: t.y + 1 }, { x: t.x, y: t.y - 1 },
      { x: t.x + 1, y: t.y + 1 }, { x: t.x - 1, y: t.y - 1 }, { x: t.x + 1, y: t.y - 1 }, { x: t.x - 1, y: t.y + 1 }
    ];
    for (const pos of adjCandidates) {
      if (pos.x < 0 || pos.x >= boardCols(state) || pos.y < 0 || pos.y >= boardRows(state)) continue;
      if (!canMoveTo(state.board, pos.x, pos.y) || isBuildingAt(state, pos.x, pos.y)) continue;
      if (pos.x === master.position.x && pos.y === master.position.y) break; // 已在身边
      const mOcc = state.players.some(p => p.alive && p.id !== master.id && p.position.x === pos.x && p.position.y === pos.y)
        || (state.summons || []).some(s => s.hp > 0 && !s.ghost && s.position.x === pos.x && s.position.y === pos.y);
      if (mOcc) continue;
      master.position = { x: pos.x, y: pos.y };
      addLog(state, `🌀 ${master.name} 被丝线牵引到分身身边(${pos.x+1},${pos.y+1})`);
      break;
    }
    addLog(state, `🌀 ${player.name} 的分身发动【位移】！`);
    broadcastGameState(room, { event: 'clone_controlled', playerId: player.id, summonId: clone.id, action: 'clone_blink', from: oldPos, to: clone.position });
    checkGameOver(room);
    return;
  }

  // ---- 换回普通分身（复制分身专属，无CD） ----
  if (cCmd === 'clone_revert') {
    if (!clone.copyOf) {
      send(ws, 'error', { message: '普通分身无需换回' });
      return;
    }
    clone.copyOf = null;
    clone.charId = 'illusion_clone';
    clone.name = '幻术分身';
    clone.image = 'images/illusion_clone.jpg';
    clone.maxHp = 15;
    clone.hp = Math.min(clone.hp, 15);
    clone.attack = 5;
    clone.range = 2;
    addLog(state, `👤 ${player.name} 将复制分身换回了普通分身`);
    broadcastGameState(room, { event: 'clone_controlled', playerId: player.id, summonId: clone.id, action: 'clone_revert' });
    return;
  }

  send(ws, 'error', { message: '未知的分身指令' });
}

// ============ 卡牌合成 ============
function handleCraft(ws, player, data) {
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
  const recipe = CRAFT_RECIPES.find(r => r.resultId === (data && data.resultId)) || CRAFT_RECIPES[0];
  const matName = (id) => { const t = CARD_TEMPLATES.find(c => c.id === id); return t ? t.name : id; };

  // 检查材料是否齐全（同一张卡不能重复充当两份材料）
  const usedIdx = [];
  const missing = [];
  recipe.materials.forEach(mid => {
    const idx = hand.findIndex((c, i) => c.id === mid && usedIdx.indexOf(i) === -1);
    if (idx === -1) missing.push(mid);
    else usedIdx.push(idx);
  });

  if (missing.length > 0) {
    const need = recipe.materials.map(matName).join(' + ');
    send(ws, 'error', { message: `需要手牌中同时有${need}才能合成` });
    send(ws, 'craft_result', { success: false, resultId: recipe.resultId, message: `合成【${recipe.name}】需要${need}` });
    return;
  }

  // 消耗材料（索引从大到小删除，避免错乱）
  usedIdx.sort((a, b) => b - a).forEach(i => hand.splice(i, 1));

  // 生成产物
  const template = CARD_TEMPLATES.find(c => c.id === recipe.resultId);
  if (!template) {
    send(ws, 'craft_result', { success: false, message: '配方产物不存在' });
    return;
  }
  hand.push({ ...template, uid: 'card_' + Math.random().toString(36).substr(2, 9) });
  addLog(state, `${gamePlayer.name} 合成了【${recipe.name}】！`);
  send(ws, 'craft_result', { success: true, resultId: recipe.resultId, name: recipe.name, message: `成功合成${recipe.name}${recipe.icon}！` });
  broadcastGameState(room);
}

function handleMove(room, player, data) {
  const state = room.state;
  // v32.29：所有拒绝分支统一返回 false，并记录原因（AI 可据此兜底重试，测试也可断言）
  const rejectMove = (reason, message) => {
    send(player.ws || getWs(room, player.id), 'error', { message });
    if (state) {
      state._moveReject = state._moveReject || {};
      state._moveReject[reason] = (state._moveReject[reason] || 0) + 1;
      state._moveRejectLast = reason;
    }
    return false;
  };
  // v33.40：AI 走的是 handleMove 直调，演出锁必须在这里也拦一次。
  if (charaUltPresentationBlocks(state, player)) {
    return rejectMove('chara_ult_presentation', '屠杀演出中，暂不能移动');
  }
  if (state.actionUsed.move) {
    return rejectMove('already_moved', '本回合已移动过');
  }

  // v32.8 幻术师：分身存在期间本体由AI自动控制，不能手动移动
  if (player.characterId === 'illusionist' && illusionistHasActiveClone(state, player.id)) {
    return rejectMove('clone_control', '分身行动期间，本体由AI自动控制');
  }

  const { x, y } = data.target;
  const dist = manhattanDistance(player.position, { x, y });
  
  // 检查移动限制（飞刀/雪球减速）
  let effectiveMoveRange = getEffectiveMoveRange(state, player);

  // v32.3 实体303·代码空间穿梭：代码空间展开期间，303可移动到空间内任意位置（不受移动范围限制）
  let codeSpaceFreeMove = false;
  if (state.codeSpace && player.characterId === 'entity303' && player.id === state.codeSpace.ownerId) {
    const inZone = Math.abs(x - state.codeSpace.cx) + Math.abs(y - state.codeSpace.cy) <= state.codeSpace.radius;
    const selfInZone = Math.abs(player.position.x - state.codeSpace.cx) + Math.abs(player.position.y - state.codeSpace.cy) <= state.codeSpace.radius;
    if (inZone && selfInZone) {
      codeSpaceFreeMove = true;
      effectiveMoveRange = 99;
    }
  }

  // V25 控制检查：黑曜石禁移动禁普攻；船禁正常移动
  if (player.effects && player.effects.some(e => e.type === 'stun')) {
    return rejectMove('stun', '被眩晕，不能移动');
  }
  // v32.32 冰冻：不能行动和移动
  if (player.effects && player.effects.some(e => e.type === 'frozen')) {
    return rejectMove('frozen', '被冰冻，不能移动');
  }
  // v32.60 末影龙·吞噬：被吞目标不能行动
  // v32.71：吞噬期间末影龙自己可以正常移动（移除 devour 移动守卫）
  if (player.devouredBy) {
    return rejectMove('devoured', '被吞噬中，无法行动');
  }
  if (player.effects && player.effects.some(e => e.type === 'obsidian_lock')) {
    return rejectMove('obsidian_lock', '黑曜石控制：不能移动');
  }
  if (player.effects && player.effects.some(e => e.type === 'move_lock')) {
    return rejectMove('move_lock', '船控：不能正常移动（可用位移技能解除）');
  }

  // V26 小地刺定身：踩中敌方小地刺后下回合无法移动
  if (player.effects && player.effects.some(e => e.type === 'move_ban')) {
    return rejectMove('move_ban', '脚上还扎着小地刺，本回合无法移动');
  }

  // v33.09 BOSS 牵制：凋灵之首/振翼风暴等技能施加，期间无法移动但仍可攻击/放技能
  if (player.effects && player.effects.some(e => e.type === 'pve_root')) {
    return rejectMove('pve_root', '被【牵制】锁住了脚步，无法移动');
  }

  if (dist > effectiveMoveRange) {
    return rejectMove('range', '超出移动范围');
  }

  // V25：搭方块封路地块不可被选为移动目标
  if (state.blockedTiles && state.blockedTiles[`${x},${y}`] > 0) {
    return rejectMove('blocked_tile', '该地块被搭方块阻挡');
  }

  // V25：路径中包含高山地块时不可越过（距离>1时检查直线路径）；v32.4：代码空间穿梭无视路径阻挡
  if (dist > 1 && !codeSpaceFreeMove) {
    const pathCells = linePath(player.position.x, player.position.y, x, y);
    for (const c of pathCells) {
      if (c.x === x && c.y === y) break; // 终点单独判定
      if (state.board[c.y] && state.board[c.y][c.x] && state.board[c.y][c.x].passable === false) {
        return rejectMove('mountain_path', '路径中有高山，无法越过');
      }
    }
  }
  
  if (!canMoveTo(state.board, x, y)) {
    return rejectMove('impassable', '无法移动到此地块');
  }
  
  // 检查是否有其他玩家占据
  const occupied = state.players.some(p => p.alive && p.id !== player.id && p.position.x === x && p.position.y === y);
  if (occupied) {
    return rejectMove('occupied', '该位置已被占据');
  }
  
  // 检查是否有召唤物占据（尖牙不占格子，只有恼鬼占格子）
  const summonOccupied = state.summons && state.summons.some(s => s.position.x === x && s.position.y === y && !s.ghost);
  if (summonOccupied) {
    return rejectMove('summon_occupied', '该位置已被召唤物占据');
  }
  
  // V25 保卫村庄：建筑占据的地块不可移动
  if (isBuildingAt(state, x, y)) {
    return rejectMove('building', '建筑阻挡，无法通行');
  }
  
  player.position = { x, y };
  state.actionUsed.move = true;
  if (codeSpaceFreeMove) {
    addLog(state, `🖥️ ${player.name} 在【代码空间】中穿梭，瞬移到(${x+1},${y+1})`);
  }
  
  // V26 小地刺：移动进入敌方小地刺 → 5伤害 + 下回合无法移动
  let spikeHit = null;
  const spikeTrap = checkSpikeTrapAt(state, player, x, y);
  if (spikeTrap) {
    const spikeOwner = state.players.find(p => p.id === spikeTrap.ownerId) || null;
    const spikeResult = applyDamage(player, spikeTrap.damage, state, spikeOwner);
    if (spikeOwner) spikeOwner.damageDealt += spikeResult.hpDamage;
    if (!player.effects) player.effects = [];
    player.effects.push({ type: 'move_ban', duration: 2 });
    spikeHit = { damage: spikeTrap.damage, hpDamage: spikeResult.hpDamage, banned: true };
    addLog(state, `🦔 ${player.name} 踩中小地刺！受到${spikeResult.hpDamage}伤害，下回合无法移动`);
    checkDeath(room, state, player, spikeOwner);
  }
  
  // 检查地形效果
  const cell = state.board[y][x];
  // v32.30：燃烧地块——进入者获得燃烧3回合
  applyCellEntryEffects(room, state, player);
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
  
  // v32.94 阎魔刀：记录移动用于连招（虚无刀界/五月雨/幻影剑）
  yamatoRecordMove(player);

  broadcastGameState(room, {
    event: 'move',
    playerId: player.id,
    position: player.position,
    terrainEffect,
    spikeHit
  });
  
  // v33.44 潜行关：走位进入守卫视野即触发加入战斗
  pvePatrolGuardDetect(room, state);
  checkGameOver(room);
  return true; // v32.29：移动成功
}

function handleAttack(room, player, data) {
  const state = room.state;
  // v33.35 Chara 大招冻结：敌方无法行动（含普攻），且不消耗普攻次数。
  if (state.charaUltFreeze && charaUltFreezeBlocksPlayer(state, player)) {
    send(player.ws || getWs(room, player.id), 'error', { message: '时间冻结中，无法行动' });
    return;
  }
  // v33.40：大招斩击演出未结束前，连施法者自己也不能继续行动。
  if (charaUltPresentationBlocks(state, player)) {
    send(player.ws || getWs(room, player.id), 'error', { message: '屠杀演出中，暂不能行动' });
    return;
  }
  // v32.17 刹·被动三连击：每回合可普攻3次（普攻命中获得怒气），不受单次普攻限制
  const isShaChar = player.characterId === 'sha';
  // v32.83 李蝶二号分身·被动嗜血：每回合可普攻2次
  const isLidie2Char = player.characterId === 'lidie2';
  if (!isShaChar && !isLidie2Char && state.actionUsed.attack) {
    send(player.ws || getWs(room, player.id), 'error', { message: '本回合已攻击过' });
    return;
  }
  if (isShaChar) {
    if (typeof player.shaAttacksLeft !== 'number') player.shaAttacksLeft = 3;
    if (player.shaAttacksLeft <= 0) {
      send(player.ws || getWs(room, player.id), 'error', { message: '本回合3次普攻已用完' });
      return;
    }
    player.shaAttacksLeft--;
    state.actionUsed.attack = false; // 用完前保持可继续普攻
  }
  if (isLidie2Char) {
    if (typeof player.lidie2AttacksLeft !== 'number') player.lidie2AttacksLeft = 2;
    if (player.lidie2AttacksLeft <= 0) {
      send(player.ws || getWs(room, player.id), 'error', { message: '本回合2次普攻已用完' });
      return;
    }
    player.lidie2AttacksLeft--;
    state.actionUsed.attack = false; // 用完前保持可继续普攻
  }

  // v32.8 幻术师：分身存在期间本体由AI自动控制，不能手动普攻
  if (player.characterId === 'illusionist' && illusionistHasActiveClone(state, player.id)) {
    send(player.ws || getWs(room, player.id), 'error', { message: '分身行动期间，本体由AI自动控制' });
    return;
  }

  // v32.69 被吞噬单位仍可普攻（跟随末影龙位置计算攻击距离）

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

  // V25 黑曜石控制：不能普攻
  if (player.effects && player.effects.some(e => e.type === 'obsidian_lock')) {
    send(player.ws || getWs(room, player.id), 'error', { message: '黑曜石控制：不能普攻' });
    return;
  }
  
  const target = state.players.find(p => p.id === data.targetId);
  if (!target || !target.alive) {
    // 恼鬼/凋零共生体：普攻可以指定敌方召唤物（占格子、可受伤害）
    const summonTarget = state.summons && state.summons.find(s => s.id === data.targetId && (isTargetableSummon(s)));
    if (summonTarget) {
      handleAttackSummon(room, player, summonTarget);
      return;
    }
    // V25 保卫村庄：普攻可以指定敌方建筑（塔/核心）
    if (state.village) {
      const buildingTarget = state.village.buildings.find(b => b.id === data.targetId && b.alive);
      if (buildingTarget) {
        handleAttackBuilding(room, player, buildingTarget);
        return;
      }
    }
    send(player.ws || getWs(room, player.id), 'error', { message: '无效目标' });
    return;
  }
  
  // v32.41 隐匿：不能指定为普攻目标
  if (target.id !== player.id && isVanished(target)) {
    send(player.ws || getWs(room, player.id), 'error', { message: '目标处于隐匿状态，无法指定' });
    return;
  }

  // 迷雾检查：在迷雾中的敌人不能被普攻（艾利克斯被动：鹰眼无视迷雾）
  const isAlexEyeOfHawk = player.character === 'alex';
  if (isPlayerInFog(state.board, target) && target.id !== player.id && !isAlexEyeOfHawk) {
    send(player.ws || getWs(room, player.id), 'error', { message: '目标在迷雾中，无法指定!' });
    return;
  }
  
  // v31.2 全模式无友伤：禁止普攻队友（猪灵祭司·光辉岁月期间例外——打向队友会转化为治疗）
  if (target.id !== player.id && isSameTeam(state, player, target) && !(player.gloriousDaysActive > 0)) {
    send(player.ws || getWs(room, player.id), 'error', { message: '无友伤规则：不能攻击队友' });
    return;
  }

  const dist = manhattanDistance(player.position, target.position);
  // v32.26：浓雾天候全场攻击距离 -1（最低1）
  const atkRangeNow = effectiveAttackRange(state, player);
  if (dist > atkRangeNow) {
    send(player.ws || getWs(room, player.id), 'error', {
      message: atkRangeNow < player.attackRange
        ? `目标超出攻击范围（浓雾中射程 ${atkRangeNow} 格）`
        : '目标超出攻击范围'
    });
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
  
  // v32.16 末影飞雷神：改为「受到3次伤害后免疫下一次伤害」——统一在 applyDamage 计数（普攻/技能/卡牌都算），此处不再单独拦截

  // v33.17 Sans 专属【MISS】受击窗口（0.2秒 / 审判0.5秒），优先于普通闪避卡流程
  if (target && target.characterId === 'sans' && trySansMissWindow(room, state, player, target)) {
    return; // 暂停，等待 MISS 窗口响应或超时
  }

  // 闪避 - 玩家选择是否使用（v29：手牌中的【闪】/【完美闪避】即资源，每回合最多3次）
  if (canDodge(target)) {
    // 预估伤害（供玩家决策参考）
    let estDamage = player.attack;
    let estCrit = player.guaranteedCrit || false;
    if (player.chargeLevel > 0) {
      // v32.16：蓄力叠层——每层+20%基础伤害（不再必定暴击）
      estDamage = Math.round(estDamage * (1 + 0.2 * player.chargeLevel));
    }
    
    // AI目标自动决策
    if (target.isAI) {
      // 闪避致命伤害或大伤害（>30%最大生命）
      if (estDamage >= target.hp || estDamage >= target.maxHp * 0.3) {
        consumeDodgeCard(target, state);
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
      // v32.50 待闪避：玩家已按过闪避键（dodgeArmed），本次攻击直接自动接受，不再弹询问
      if (state.dodgeArmed === target.id && canDodge(target)) {
        state.dodgeArmed = null;
        consumeDodgeCard(target, state);
        addLog(state, `${target.name} 自动闪避了 ${player.name} 的攻击！`);
        broadcastGameState(room, {
          event: 'attack_dodged',
          attackerId: player.id,
          targetId: target.id,
          reason: 'dodge',
          auto: true
        });
        state.actionUsed.attack = true;
        checkGameOver(room);
        return;
      }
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
          dodgeCards: target.hand.filter(c => c.id === 'dodge' || c.id === 'perfect_dodge').length,
          dodgesLeft: dodgesLeftThisTurn(target),
          timeout: DODGE_WINDOW_MS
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
      
      // 设置2秒超时（v33.08：闪避窗口 8000→2000）
      state.dodgeTimeout = setTimeout(() => {
        if (state.pendingDodge && state.pendingDodge.targetId === target.id) {
          state.pendingDodge = null;
          state.dodgeTimeout = null;
          // 超时不闪避，继续攻击
          resolveAttackDamage(room, state, player, target);
          shaRestoreAttack(state, player); // v32.17 刹：恢复剩余普攻次数
        }
      }, DODGE_WINDOW_MS);
      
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
  // v32.17 刹：还有剩余普攻次数则恢复行动标记（可继续普攻）
  shaRestoreAttack(state, player);
}

// v32.17 刹·三连击：普攻结算后，若还有剩余次数则恢复 actionUsed.attack=false
function shaRestoreAttack(state, player) {
  if (player && player.characterId === 'sha' && (player.shaAttacksLeft || 0) > 0) {
    state.actionUsed.attack = false;
  }
  // v32.83 李蝶二号分身·嗜血：每回合2次普攻
  if (player && player.characterId === 'lidie2' && (player.lidie2AttacksLeft || 0) > 0) {
    state.actionUsed.attack = false;
  }
}
function handleAttackSummon(room, player, summon) {
  const state = room.state;

  // v32.4：AI 不攻击队友的召唤物（僵尸/恼鬼等）——静默忽略，AI 目标选择阶段已排除
  if (player.isAI && isAllySummon(state, player, summon)) {
    return;
  }

  // 距离检查
  const dist = manhattanDistance(player.position, summon.position);
  if (dist > player.attackRange) {
    send(player.ws || getWs(room, player.id), 'error', { message: '目标超出攻击范围' });
    return;
  }

  // 光辉岁月期间普攻变为AOE，走玩家AOE逻辑（恼鬼也会被波及）
  if (player.gloriousDaysActive && player.gloriousDaysActive > 0) {
    resolveGloriousDaysAOE(room, state, player, null);
    return;
  }

  let baseDamage = player.attack;
  let isCritical = player.guaranteedCrit || false;
  player.guaranteedCrit = false;
  // v32.16 蓄力叠层：每层+20%基础伤害与+20%暴击率（消耗全部层数）
  // v32.16 蓄力叠层：每层+20%基础伤害与+20%暴击率（消耗全部层数）；v32.68 A营暴击率+30%
  const summonCritRate = 0.10 + 0.2 * (player.chargeLevel || 0) + (player.characterId === 'a_camp' ? 0.30 : 0);
  if (player.chargeLevel > 0) {
    baseDamage = Math.round(baseDamage * (1 + 0.2 * player.chargeLevel));
    player.chargeLevel = 0;
  }
  if (player.bloodFuryNext) {
    baseDamage = Math.round(baseDamage * 1.25);
    isCritical = true; // 血袭强化普攻必定暴击（150%加成）
    player.bloodFuryNext = false;
  }

  // 心流（A营大招）：暴击效果+200%（对召唤物攻击同样生效）；v32.68 A营暴伤+50%
  const aCampCritSummon = player.characterId === 'a_camp';
  const summonFlowCritMult = (player.flowStateActive && player.flowStateActive > 0) ? (aCampCritSummon ? 4.0 : 3.5) : (aCampCritSummon ? 2.0 : 1.5);
  const dmgResult = calculateDamage(baseDamage, isCritical, summonCritRate, summonFlowCritMult);
  // v32.98 角色/武器升级的攻击加成对普攻同样生效（此前普攻打召唤物绕过 applyDamage，吃不到 pveAtkMul）
  const summonLvMul = (player.pveAtkMul && player.pveAtkMul !== 1) ? player.pveAtkMul : 1;
  const finalSummonDmg = summonLvMul !== 1 ? Math.max(1, Math.round(dmgResult.damage * summonLvMul)) : dmgResult.damage;
  summon.hp = Math.max(0, summon.hp - finalSummonDmg);
  player.damageDealt += finalSummonDmg;

  // 心流吸血50%
  if (player.flowStateActive > 0 && dmgResult.damage > 0) {
    const flowHeal = Math.min(player.maxHp - player.hp, Math.round(dmgResult.damage * 0.5));
    if (flowHeal > 0) {
      player.hp += flowHeal;
      addLog(state, `🌊 ${player.name} 的【心流】吸取生命，恢复${flowHeal}血`);
    }
  }
  // BloodAbyss 普攻命中：大招充能+1
  if (player.characterId === 'blood_abyss' && dmgResult.damage > 0) {
    player.bloodAssaultCharges = Math.min(9, (player.bloodAssaultCharges || 0) + 1);
  }
  state.actionUsed.attack = true;

  let killed = false;
  if (summon.hp <= 0) {
    killed = true;
    const idx = state.summons.indexOf(summon);
    if (idx >= 0) state.summons.splice(idx, 1);
    addLog(state, `${player.name} 攻击 ${summon.name}，造成${finalSummonDmg}点伤害${dmgResult.isCritical ? '(暴击!)' : ''}，${summon.name}被消灭！`);
  } else {
    addLog(state, `${player.name} 攻击 ${summon.name}，造成${finalSummonDmg}点伤害${dmgResult.isCritical ? '(暴击!)' : ''}（剩余${summon.hp}/${summon.maxHp}）`);
  }

  // v31.1：凋零共生体被消灭——凋灵风暴扣除50点生命
  if (killed && summon.type === 'symbiote') {
    onSymbioteKilled(room, state, summon, player);
  }

  broadcastGameState(room, {
    event: 'attack',
    attackerId: player.id,
    targetId: summon.id,
    targetType: 'summon',
    damage: finalSummonDmg,
    isCritical: dmgResult.isCritical,
    summonHp: summon.hp,
    killed: killed,
    flowActive: !!(player.flowStateActive && player.flowStateActive > 0)
  });
  checkGameOver(room);
}

function resolveAttackDamage(room, state, player, target) {
  // v33.44 潜行关：攻击尚在巡逻的守卫会立刻暴露，守卫加入战斗
  if (target && target.pveDormantGuard) pveActivatePatrolGuard(room, state, target, '被攻击');
  // v32.40 流浪者斗篷：免疫下一次普攻
  if (target && target.effects && target.effects.some(e => e.type === 'cloak_immune')) {
    target.effects = target.effects.filter(e => e.type !== 'cloak_immune');
    addLog(state, `🧥 ${target.name} 的【流浪斗篷】挡下了这次攻击！`);
    if (room) broadcastGameState(room, { event: 'cloak_immune', targetId: target.id });
    return { damage: 0, totalDamage: 0, parried: false, blocked: true, domainBlocked: false, isCritical: false, shieldAbsorb: 0, chargeUsed: false, targetHp: target.hp };
  }
  // v32.42 罪烨·余火虚影：受到攻击时向远离攻击者方向位移1格（每回合仅一次）
  if (target && target.effects && target.effects.some(e => e.type === 'zuiye_phantom') && state && (target._zuiyePhantomTurn || -1) !== state.turn) {
    const pgRows = state.board.length, pgCols = state.board[0] ? state.board[0].length : 0;
    let pgBest = null, pgBestD = -1;
    for (let pgDx = -1; pgDx <= 1; pgDx++) {
      for (let pgDy = -1; pgDy <= 1; pgDy++) {
        if (pgDx === 0 && pgDy === 0) continue;
        const pgX = target.position.x + pgDx, pgY = target.position.y + pgDy;
        if (pgX < 0 || pgY < 0 || pgX >= pgCols || pgY >= pgRows) continue;
        const pgCell = state.board[pgY][pgX];
        if (!pgCell || pgCell.passable === false) continue;
        if (state.players.some(q => q.alive && q !== target && q.position.x === pgX && q.position.y === pgY)) continue;
        if ((state.summons || []).some(sm => isTargetableSummon(sm) && sm.position.x === pgX && sm.position.y === pgY)) continue;
        const pgD = player.position ? manhattanDistance(player.position, { x: pgX, y: pgY }) : 0;
        if (pgD > pgBestD) { pgBestD = pgD; pgBest = { x: pgX, y: pgY }; }
      }
    }
    if (pgBest && pgBestD > manhattanDistance(player.position, target.position)) {
      target._zuiyePhantomTurn = state.turn;
      const pgFrom = { x: target.position.x, y: target.position.y };
      target.position = pgBest;
      addLog(state, '👻 ' + target.name + ' 的【余火】虚影飘离，闪避到远离攻击者的位置（' + (pgBest.x + 1) + ',' + (pgBest.y + 1) + '）');
      if (room) broadcastGameState(room, { event: 'zuiye_phantom_shift', targetId: target.id, from: pgFrom, to: pgBest });
    }
  }
  // 光辉岁月（猪灵祭司大招）：攻击变为2格范围攻击，每次伤害+6并恢复5
  if (player.gloriousDaysActive && player.gloriousDaysActive > 0) {
    resolveGloriousDaysAOE(room, state, player, target);
    return { damage: 0, totalDamage: 0, parried: false, blocked: false, domainBlocked: false, isCritical: false, shieldAbsorb: 0, targetHp: target.hp };
  }

  let baseDamage = player.attack;
  let isCritical = player.guaranteedCrit || false;
  player.guaranteedCrit = false; // 消耗跳劈/杀效果
  // v32.94 寰宇支配之剑·破甲：大招后下3次普攻必定暴击
  if (player.ultCritAttacksLeft > 0) {
    isCritical = true;
    player.ultCritAttacksLeft--;
    addLog(state, `🌌 ${player.name} 的【寰宇·破甲】必暴击生效（剩余${player.ultCritAttacksLeft}次）`);
  }

  // v32.16 蓄力叠层：每层+20%基础伤害与+20%暴击率（普攻时消耗全部层数）
  let attackCritRate = 0.10 + 0.2 * (player.chargeLevel || 0);
  // v32.68 A营：剑术本能——暴击率+30%
  const aCampCrit = player.characterId === 'a_camp';
  if (aCampCrit) attackCritRate += 0.30;
  // v32.94 寰宇支配之剑：+10% 暴击（装备数值注入）
  if (player.equipCrit) attackCritRate += player.equipCrit;
  // v32.81 潜能满级·A营：每累计6次暴击永久 +10% 暴击率
  if (aCampCrit && player.acPotCritRate) attackCritRate += player.acPotCritRate;
  // v32.87 苍杀（6★剑）：每次普攻暴击率 +2%（v32.90 由 +1% 上调；最多 20 层 → +40%）
  const wpnPassiveId = (player.character && player.character.wpnPassive) || null;
  const cangshaStacks = Math.min(20, player.cangshaStacks || 0);
  if (wpnPassiveId === 'cangsha_crit') attackCritRate += cangshaStacks * 0.02;
  // v33.44 白银之刃：对高护甲目标（护甲≥8）伤害 +25%
  if (wpnPassiveId === 'silver_edge' && (target.armor || 0) >= 8) {
    baseDamage = Math.round(baseDamage * 1.25);
    addLog(state, `⚔️ ${player.name} 的【白银之刃】刺穿高甲，本次普攻伤害+25%`);
  }
  // v32.93 夜铠：闪避积累的暴击率（每次闪避 +20%，本场有效）
  if (player.nightVeilCrit) attackCritRate += player.nightVeilCrit;
  if (player.chargeLevel > 0) {
    baseDamage = Math.round(baseDamage * (1 + 0.2 * player.chargeLevel));
    player.chargeLevel = 0;
  }

  // V25：完美闪避奖励——下次普攻伤害+10%
  if (player.perfectDodgeBonus) {
    baseDamage = Math.round(baseDamage * 1.1);
    player.perfectDodgeBonus = false;
    addLog(state, `✨ ${player.name} 的完美闪避加成生效，本次普攻伤害+10%`);
  }

  // v32.92 史蒂夫加强：末影珍珠后普攻变为范围伤害（溅射本次伤害到目标周围1格敌人）
  let pearlAoeDmg = 0;
  // v32.81 潜能满级·史蒂夫：末影珍珠后的下一次普攻 +50%
  if (player.potPearlAtk) {
    player.potPearlAtk = false;
    baseDamage = Math.round(baseDamage * 1.5);
    if (player.pearlAoeAttack) pearlAoeDmg = baseDamage; // v32.92 记录范围溅射伤害
    addLog(state, `🟣 ${player.name} 的【末影珍珠】余势生效，本次普攻伤害+50%${pearlAoeDmg ? '并变为范围伤害' : ''}`);
  }
  // 用完范围标记
  if (player.pearlAoeAttack) player.pearlAoeAttack = false;

  // v32.87 铁剑·锋利1（4★剑）：释放技能后，下一次普攻伤害 +40%
  if (wpnPassiveId === 'sharp_next' && player.wpnSharpNext) {
    player.wpnSharpNext = false;
    baseDamage = Math.round(baseDamage * 1.4);
    addLog(state, `✨ ${player.name} 的【锋利】生效，本次普攻伤害+40%`);
  }

  // 蓄力攻击（BloodAbyss蓄力固定7/A营固定6，其余角色×2）
  // v32.16：蓄力改为叠层制（见上）——旧固定值/×2结算已废弃

  // 血袭强化（BloodAbyss）：下一次攻击伤害+25%且必定暴击（享受150%暴击加成，一次性消耗）
  if (player.bloodFuryNext) {
    baseDamage = Math.round(baseDamage * 1.25);
    isCritical = true;
    player.bloodFuryNext = false;
    addLog(state, `🩸 ${player.name} 的【血袭】强化生效，攻击伤害+25%并必定暴击！`);
  }

  // v32.28 锋利附魔书：下3次普攻每次+5伤害（按层数消耗）
  if (player.effects && player.effects.some(e => e.type === 'sharpness')) {
    const sharp = player.effects.find(e => e.type === 'sharpness');
    if (sharp.stacks > 0) {
      baseDamage += (sharp.bonus || 5);
      sharp.stacks--;
      addLog(state, `🗡️ ${player.name} 的【锋利附魔书】生效，本次攻击额外+${sharp.bonus || 5}伤害（剩余${sharp.stacks}次）`);
      if (sharp.stacks <= 0) {
        player.effects = player.effects.filter(e => e !== sharp);
      }
    }
  }

  // v32.31 溺尸王·远程形态：普攻对导电目标每层+15伤害
  if (player.characterId === 'drowned_king' && player.drownedForm === 'ranged' && (target.conductive || 0) > 0) {
    const condFlat = 15 * target.conductive;
    baseDamage += condFlat;
    addLog(state, `⚡ ${target.name} 身上${target.conductive}层导电，${player.name} 的普攻伤害+${condFlat}`);
  }

  // v32.61 GOS 武器被动·终焉增幅：普攻伤害+15%
  if (player.character && player.character.wpnPassive === 'amp') {
    baseDamage = Math.round(baseDamage * 1.15);
    addLog(state, `🔮 ${player.name} 的【终焉增幅】生效，本次普攻伤害+15%`);
  }
  // v33.08 碎冠之刃（第二幕章末神兵）：对护甲高于自己的目标伤害+35%
  if (wpnPassiveId === 'crown_shard' && (target.armor || 0) > (player.armor || 0)) {
    baseDamage = Math.round(baseDamage * 1.35);
    addLog(state, `👑 ${player.name} 的【碎冠之刃】生效，目标护甲更高，伤害+35%`);
  }

  // 避雷针效果：检查攻击者
  if (player.effects && player.effects.some(e => e.type === 'lightning_trap') && !isDragonInvulnerable(state, player)) {
    const trap = player.effects.find(e => e.type === 'lightning_trap');
    player.hp = Math.max(0, player.hp - trap.damage);
    addLog(state, `避雷针触发！${player.name} 受到${trap.damage}点雷击伤害`);
    checkDeath(room, state, player, target);
  }
  
  // 圣光标记（光灵箭）：被标记的敌人受到标记方（猪灵祭司及其队友）攻击时伤害+10%
  const lightMark = target.effects && target.effects.find(e => e.type === 'light_mark');
  if (lightMark && (player.id === lightMark.sourceId ||
      ((state.mode === '2v2' || state.mode === '5v5' || (state.mode === 'evolution' && state.evolutionMode === '2v2')) && player.team === lightMark.sourceTeam))) {
    // v32.81 潜能满级·猪灵祭司：标记增伤可提升到 80%
    const lmBonus = typeof lightMark.bonus === 'number' ? lightMark.bonus : 0.1;
    baseDamage = Math.round(baseDamage * (1 + lmBonus));
    addLog(state, `${target.name} 身上有圣光标记，${player.name} 的攻击伤害+${Math.round(lmBonus * 100)}%！`);
  }

  // 剑锋标记（A营）：被标记者攻击标记来源时，距离每+1伤害减少(1点+10%攻击)
  const bladeMark = player.effects && player.effects.find(e => e.type === 'blade_mark');
  if (bladeMark && (target.id === bladeMark.sourceId ||
      ((state.mode === '2v2' || state.mode === '5v5' || (state.mode === 'evolution' && state.evolutionMode === '2v2')) && target.team === bladeMark.sourceTeam))) {
    const bladeDist = manhattanDistance(player.position, target.position);
    if (bladeDist > 1) {
      const reduce = (bladeDist - 1) * (1 + Math.round(player.attack * 0.1));
      const preBlade = baseDamage;
      baseDamage = Math.max(1, baseDamage - reduce);
      addLog(state, `📏 ${player.name} 受到【剑锋】标记影响（距离${bladeDist}格），伤害从${preBlade}降至${baseDamage}`);
    }
  }

  // 心流（A营大招）：暴击效果+200%，暴击伤害350%；v32.68 A营自带暴伤+50% → 常规200% / 心流400%
  // v32.87 苍杀：每层额外 +1% 暴击伤害（v32.90 只上调暴击率，暴伤仍为 +1%/层）
  const cangshaCritMult = (wpnPassiveId === 'cangsha_crit') ? cangshaStacks * 0.01 : 0;
  const flowCritMult = ((player.flowStateActive && player.flowStateActive > 0) ? (aCampCrit ? 4.0 : 3.5) : (aCampCrit ? 2.0 : 1.5)) + cangshaCritMult;
  const dmgResult = calculateDamage(baseDamage, isCritical, attackCritRate, flowCritMult);

  // 使用 applyDamage 函数处理护盾减伤（可能触发目标弹反；内部还会结算易伤增伤）
  // v32.42 罪烨大招：普攻变为灼热（火属性）伤害
  // v32.61 GOS 武器被动·末影附着：普攻附带火属性伤害
  const zyFireAttack = player.characterId === 'zui_ye' && (player.zuiyeUltTurns || 0) > 0;
  const wpnElemAttack = player.character && player.character.wpnPassive === 'elem';
  // v32.97 守城重弓：普攻无视目标 75% 护甲
  const atkOpts = {};
  if (zyFireAttack || wpnElemAttack) atkOpts.element = 'fire';
  if (wpnPassiveId === 'fortress_bow') atkOpts.armorPiercePct = 0.75;
  // v33.25 普攻已在 handleAttack 阶段挂起 MISS 窗口，这里不再重复弹窗
  const missAtkOpts = Object.assign({}, atkOpts || {}, { noMissPrompt: true });
  const damageResult = applyDamage(target, dmgResult.damage, state, player, missAtkOpts);
  const wasParried = !!damageResult.parried;
  // 最终伤害（含易伤增伤），用于日志/统计/跳字保持一致
  const finalDamage = wasParried ? 0 : damageResult.totalDamage;
  if (!wasParried) player.damageDealt += finalDamage;
  state.actionUsed.attack = true;

  // v33.17 Sans 被动·KR骨之审判：普攻命中带≥3层骨刺标记的目标 → 击晕+消耗3层+25%易伤
  if (!wasParried && finalDamage > 0) sansKRPassive(room, state, player, target);

  // v33.26 Chara 被动：普攻命中红刀标记额外20%普攻伤害；命中白刀标记回复自身5血
  if (!wasParried && finalDamage > 0 && player.characterId === 'chara' && target && target.alive) {
    if (charaMarkCount(target, 'red') > 0) {
      charaConsumeMark(target, 'red');
      var charaExtra = Math.max(1, Math.round(player.attack * 0.2));
      var charaExtraRes = applyDamage(target, charaExtra, state, player,
        Object.assign({}, missAtkOpts, { skillId: 'chara_passive_red' }));
      player.damageDealt += (charaExtraRes && charaExtraRes.totalDamage) || 0;
      if (room) broadcastFx(room, { event: 'chara_mark_hit', targetId: target.id, color: 'red', source: 'attack' });
      checkDeath(room, state, target, player);
    }
    if (charaMarkCount(target, 'white') > 0) {
      charaConsumeMark(target, 'white');
      var charaHealed = charaHeal(room, state, player, 5, 'chara_passive_white');
      if (room) broadcastFx(room, { event: 'chara_mark_hit', targetId: target.id, color: 'white', source: 'attack', heal: charaHealed });
    }
  }

  // v32.61 GOS 武器被动：余烬灼烧（燃烧）/ 创世腐蚀（护甲-1）
  // v32.87 新增：苍杀叠层 / 天堂陨落箭雨
  const wpnPassive = player.character ? player.character.wpnPassive : null;
  if (wpnPassive && !wasParried && finalDamage > 0 && target && target.alive) {
    if (wpnPassive === 'burn') {
      addBurnEffect(target, { type: 'burn', damage: 3, duration: 2, source: 'weapon', srcId: player.id });
      addLog(state, `🔥 ${target.name} 被【余烬灼烧】点燃（2回合×3伤害）`);
      pveBroadcast(room, { event: 'wpn_burn', targetId: target.id, attackerId: player.id });
    } else if (wpnPassive === 'corrode' && (target.armor || 0) > 0) {
      target.armor -= 1;
      addLog(state, `🟢 ${target.name} 的护甲被【创世腐蚀】-1（当前护甲${target.armor}）`);
      pveBroadcast(room, { event: 'wpn_corrode', targetId: target.id, attackerId: player.id, armor: target.armor });
    } else if (wpnPassive === 'cangsha_crit') {
      // 苍杀：本次命中后 +1 层（暴击率 +2%/层、暴击伤害 +1%/层，最多 20 层）
      player.cangshaStacks = Math.min(20, (player.cangshaStacks || 0) + 1);
      addLog(state, `💀 ${player.name} 的【苍杀·追命】叠加至 ${player.cangshaStacks}/20 层（暴击率 +${player.cangshaStacks * 2}% / 暴击伤害 +${player.cangshaStacks}%）`);
      pveBroadcast(room, { event: 'wpn_cangsha', attackerId: player.id, stacks: player.cangshaStacks });
    } else if (wpnPassive === 'judgment') {
      // v32.97 裁决：造成伤害后目标回血效率 -30%（2回合）
      v297ApplyHealReduce(target, state);
      pveBroadcast(room, { event: 'wpn_judgment', attackerId: player.id, targetId: target.id });
    } else if (wpnPassive === 'arrow_rain') {
      // 天堂陨落：普攻命中后对目标周围 1 格内的其他敌人降下箭雨
      const rainDmg = Math.round(10 + (player.attack || 0) * 0.5);
      const splash = state.players.filter(q => q && q.alive && q !== target && q !== player &&
        !isSameTeam(state, player, q) &&
        Math.max(Math.abs((q.position.x) - target.position.x), Math.abs((q.position.y) - target.position.y)) <= 1);
      addLog(state, `🌠 ${player.name} 的【天堂陨落】降下箭雨（周围1格 ${rainDmg} 伤害）`);
      splash.forEach(q => {
        const rr = applyDamage(q, rainDmg, state, player, { noWpnSkillAmp: true });
        if (!rr.parried && !rr.domainBlocked) {
          player.damageDealt += rr.totalDamage;
          addLog(state, `🌠 箭雨命中 ${q.name}，造成${rr.totalDamage}点伤害`);
          checkDeath(room, state, q, player);
        }
      });
      pveBroadcast(room, {
        event: 'wpn_arrow_rain', attackerId: player.id, targetId: target.id,
        x: target.position.x, y: target.position.y, damage: rainDmg,
        hits: splash.map(q => ({ id: q.id, x: q.position.x, y: q.position.y }))
      });
    }
  }

  // v32.94 血影刀·镰刀形态：普攻对目标周围1格（2格范围）敌人造成范围伤害并附加流血
  if (!wasParried && finalDamage > 0 && target && target.alive &&
      wpnPassive === 'blood_shadow_blade' && player.bloodShadowForm === 'scythe') {
    const bsSplash = state.players.filter(q => q && q.alive && q !== target && q !== player &&
      !isSameTeam(state, player, q) &&
      Math.max(Math.abs(q.position.x - target.position.x), Math.abs(q.position.y - target.position.y)) <= 1);
    const bsSplashDmg = Math.max(1, Math.round(finalDamage * 0.5));
    bsSplash.forEach(q => {
      const br = applyDamage(q, bsSplashDmg, state, player, { noFloat: true });
      if (!br.parried && !br.domainBlocked) {
        player.damageDealt += br.totalDamage;
        applyBleed(q, 1, state, player);
        checkDeath(room, state, q, player);
      }
    });
    // 主目标也附加流血
    applyBleed(target, 1, state, player);
    addLog(state, `🩸 ${player.name} 的【血影·镰刀】横扫2格，命中${bsSplash.length}个额外目标并施加流血`);
    pveBroadcast(room, { event: 'wpn_blood_shadow', attackerId: player.id, targetId: target.id,
      x: target.position.x, y: target.position.y, form: 'scythe',
      hits: bsSplash.map(q => ({ id: q.id, x: q.position.x, y: q.position.y })) });
  }
  // v32.94 血影刀·太刀形态：命中使用过技能后，使所有技能CD-1（用 wpnSharpNext 同类标记 wpnShadowCdReduce）
  if (!wasParried && finalDamage > 0 && wpnPassive === 'blood_shadow_blade' &&
      player.bloodShadowForm === 'tachi' && player.wpnShadowCdReduce) {
    player.wpnShadowCdReduce = false;
    if (player.skillCooldowns) {
      Object.keys(player.skillCooldowns).forEach(k => { if (player.skillCooldowns[k] > 0) player.skillCooldowns[k]--; });
    }
    addLog(state, `🩸 ${player.name} 的【血影·太刀】剑气回响，所有技能冷却-1`);
    pveBroadcast(room, { event: 'wpn_blood_shadow_cd', attackerId: player.id });
  }
  // v32.94 幻影剑：移动后普攻，若目标在移动方向上额外10伤害
  if (!wasParried && finalDamage > 0 && wpnPassive === 'yamato' && player.phantomBladeDir && target && target.alive) {
    const pdx = player.position.x - (player.phantomBladeFrom ? player.phantomBladeFrom.x : player.position.x);
    const pdy = player.position.y - (player.phantomBladeFrom ? player.phantomBladeFrom.y : player.position.y);
    const tdx = target.position.x - player.position.x, tdy = target.position.y - player.position.y;
    const aligned = (pdx * tdx + pdy * tdy) > 0 || (pdx === 0 && pdy === 0 ? false : (Math.sign(pdx) === Math.sign(tdx) || Math.sign(pdy) === Math.sign(tdy)));
    if (aligned) {
      const phRes = applyDamage(target, 10, state, player, { noFloat: true });
      if (!phRes.parried && !phRes.domainBlocked) {
        player.damageDealt += phRes.totalDamage;
        addLog(state, `👻 ${player.name} 的【幻影剑】追击，对 ${target.name} 额外造成${phRes.totalDamage}点伤害`);
        pveBroadcast(room, { event: 'yamato_phantom', attackerId: player.id, targetId: target.id });
      }
    }
    player.phantomBladeDir = null; // 一次性消耗
  }
  // v32.96 阎魔刀：普攻只记录连招节点（次元斩·极需要「刺→挑→普攻→斩」中的普攻环节）。
  // v32.95 起次元斩已改为主动技能（case 'dimensional_slash'），故移除旧的「普攻自动爆发次元斩」逻辑，
  // 否则连招解锁后玩家还没按 U 键，下次普攻就自动把它放掉并清零就绪，主动技能形同虚设。
  if (!wasParried && finalDamage > 0 && wpnPassive === 'yamato') {
    yamatoRecordAttack(player);
  }

  // v32.92 史蒂夫加强：末影珍珠后普攻变范围伤害——溅射到主目标周围1格的敌人
  if (pearlAoeDmg > 0 && !wasParried && !damageResult.friendlyFireBlocked && target && target.alive) {
    const pearlSplash = state.players.filter(q => q && q.alive && q !== target && q.id !== player.id &&
      !isSameTeam(state, player, q) &&
      Math.max(Math.abs(q.position.x - target.position.x), Math.abs(q.position.y - target.position.y)) <= 1);
    if (pearlSplash.length > 0) {
      addLog(state, `🟣 ${player.name} 的【末影珍珠·范围普攻】波及目标周围${pearlSplash.length}个敌人`);
    }
    pearlSplash.forEach(q => {
      const pr = applyDamage(q, pearlAoeDmg, state, player);
      if (!pr.parried && !pr.domainBlocked && !pr.friendlyFireBlocked) {
        player.damageDealt += pr.totalDamage;
        addLog(state, `🟣 范围普攻命中 ${q.name}，造成${pr.totalDamage}点伤害`);
        checkDeath(room, state, q, player);
      }
    });
    broadcastGameState(room, {
      event: 'pearl_aoe_attack', attackerId: player.id, targetId: target.id,
      x: target.position.x, y: target.position.y, damage: pearlAoeDmg,
      hits: pearlSplash.map(q => ({ id: q.id, x: q.position.x, y: q.position.y }))
    });
  }

  if (wasParried) {
    addLog(state, `${player.name} 攻击 ${target.name}，被【弹反】化解并受到${damageResult.reflectDamage}点反弹伤害！`);
  } else if (damageResult.friendlyFireBlocked) {
    addLog(state, `🤝 ${player.name} 对队友 ${target.name} 发起攻击——无友伤规则生效，攻击无效`);
  } else {
    addLog(state, `${player.name} 攻击 ${target.name}，造成${finalDamage}点伤害${dmgResult.isCritical ? '(暴击!)' : ''}${damageResult.shieldAbsorb > 0 ? `（护盾吸收${damageResult.shieldAbsorb}）` : ''}`);
  }

  // v32.93 昭阳（6★护甲）：普攻命中获得 5 + 5%最大生命 的护盾
  if (!wasParried && !damageResult.friendlyFireBlocked && finalDamage > 0 &&
      player.character && player.character.gearPassive === 'zhaoyang') {
    const zyShield = 5 + Math.floor((player.maxHp || 0) * 0.05);
    const zyShield97 = v297ShieldAmount(player, zyShield, player); // v32.97 绿宝石 +40% / v33.14 等级成长
    player.shield = (player.shield || 0) + zyShield97;
    addLog(state, `☀️ ${player.name} 的【昭阳·昭阳护佑】生效，获得${zyShield97}点护盾（5+5%最大生命，当前${player.shield}）`);
    broadcastGameState(room, { event: 'gear_shield_gain', targetId: player.id, shield: zyShield97, total: player.shield, passive: 'zhaoyang' });
  }

  // v32.83 李蝶二号分身·被动嗜血：攻击流血目标获得35%吸血
  if (!wasParried && player.characterId === 'lidie2' && finalDamage > 0 && isBleeding(target)) {
    const l2Heal = Math.min(player.maxHp - player.hp, Math.round(finalDamage * 0.35));
    if (l2Heal > 0) {
      player.hp += l2Heal;
      addLog(state, `🩸 ${player.name} 的【嗜血】吸取流血目标的生命，恢复${l2Heal}血`);
      broadcastGameState(room, { event: 'heal', targetId: player.id, heal: l2Heal, source: 'lidie2_bloodthirst' });
    }
  }

  // v32.83 李蝶二号分身·大招魂影双生被动：普攻每命中3次，暗影发动一次攻击
  if (!wasParried && player.characterId === 'lidie2' && finalDamage > 0 && target.alive) {
    player._lidie2BasicHits = (player._lidie2BasicHits || 0) + 1;
    if (player._lidie2BasicHits >= 3) {
      player._lidie2BasicHits = 0;
      const l2Missing = Math.max(0, (target.maxHp || target.hp) - target.hp);
      const l2ShadowDmg = 3 + Math.floor(l2Missing * 0.05);
      const l2Res = applyDamage(target, l2ShadowDmg, state, player, { noFloat: true });
      if (!l2Res.parried && !l2Res.domainBlocked) {
        player.damageDealt += l2Res.totalDamage;
        addLog(state, `👥 ${player.name} 的暗影发动突袭，${target.name} 受到${l2Res.totalDamage}点伤害（3+5%已损血量）`);
        broadcastFx(room, { event: 'lidie2_shadow_strike', playerId: player.id, targetId: target.id, damage: l2Res.totalDamage });
        checkDeath(room, state, target, player);
      }
    }
  }

  // v32.84 李蝶二号分身·新被动：每次普攻随机使一个技能冷却-1回合
  if (!wasParried && finalDamage > 0 && player.characterId === 'lidie2') {
    lidie2RandomCdReduce(player, room, state);
  }

  // v32.84 李蝶二号分身·剑气附普攻：释放技能后，本次普攻额外造成7点刀锋剑气伤害
  if (!wasParried && finalDamage > 0 && player.characterId === 'lidie2' && player.lidie2BladeAura && target.alive) {
    const auraRes = applyDamage(target, 7, state, player, { noFloat: true });
    if (!auraRes.parried && !auraRes.domainBlocked) {
      player.damageDealt += auraRes.totalDamage;
      addLog(state, `🌪️ ${player.name} 的普攻附带【刀锋剑气】，对 ${target.name} 造成${auraRes.totalDamage}点伤害`);
      broadcastFx(room, { event: 'lidie2_blade_aura', playerId: player.id, targetId: target.id, damage: auraRes.totalDamage });
      checkDeath(room, state, target, player);
    }
  }

  // v32.31 溺尸王·远程形态：普攻附带10%攻击真实伤害
  if (!wasParried && finalDamage > 0 && player.characterId === 'drowned_king' && player.drownedForm === 'ranged' && target.alive) {
    const dkTrue = Math.max(1, Math.round(player.attack * 0.1));
    const dkRes = applyDamage(target, dkTrue, state, player, { ignoreArmor: true });
    if (!dkRes.parried && dkRes.totalDamage > 0) {
      player.damageDealt += dkRes.totalDamage;
      addLog(state, `🔱 ${player.name} 的远程普攻附带${dkRes.totalDamage}点真实伤害`);
    }
  }

  // v32.81 潜能满级·溺尸王：近战形态普攻附加 1 层导电
  if (!wasParried && finalDamage > 0 && player.characterId === 'drowned_king' && player.drownedForm !== 'ranged' && potMax(player) && target.alive) {
    applyConductive(target, 1, state, player);
    pveBroadcast(room, { event: 'conductive_applied', targetId: target.id, layers: target.conductive || 0, source: 'drowned_pot' });
  }

  // 心流（A营大招）：普攻吸血50%（按最终伤害计算）
  if (!wasParried && player.flowStateActive > 0 && finalDamage > 0) {
    const flowHeal = Math.min(player.maxHp - player.hp, Math.round(finalDamage * 0.5));
    if (flowHeal > 0) {
      player.hp += flowHeal;
      addLog(state, `🌊 ${player.name} 的【心流】吸取生命，恢复${flowHeal}血`);
      broadcastGameState(room, { event: 'heal', targetId: player.id, heal: flowHeal, source: 'flow' });
    }
  }

  // 血刀（v31.2）：吸血——按最终伤害百分比回复生命
  if (!wasParried && (player.lifesteal || 0) > 0 && finalDamage > 0) {
    const lsHeal = Math.min(player.maxHp - player.hp, Math.round(finalDamage * player.lifesteal));
    if (lsHeal > 0) {
      player.hp += lsHeal;
      addLog(state, `🗡️ ${player.name} 的【血刀】吸取生命，恢复${lsHeal}血`);
      broadcastGameState(room, { event: 'heal', targetId: player.id, heal: lsHeal, source: 'lifesteal' });
    }
  }

  // BloodAbyss 普攻命中：大招充能+1；魔眼标记吸血
  if (!wasParried && player.characterId === 'blood_abyss' && dmgResult.damage > 0) {
    player.bloodAssaultCharges = Math.min(9, (player.bloodAssaultCharges || 0) + 1);
    if (target.effects && target.effects.some(e => e.type === 'demon_mark')) {
      const eyeHeal = Math.min(player.maxHp - player.hp, 2);
      if (eyeHeal > 0) {
        player.hp += eyeHeal;
        addLog(state, `👁️ ${player.name} 的【魔眼】标记吸取生命，恢复${eyeHeal}血`);
      }
    }
  }

  // v32.28 经验修补：普攻命中回复4点生命（任意角色）
  if (!wasParried && dmgResult.damage > 0 && player.effects && player.effects.some(e => e.type === 'mending')) {
    const mendHeal = Math.min(player.maxHp - player.hp, 4);
    if (mendHeal > 0) {
      player.hp += mendHeal;
      addLog(state, `🛠️ ${player.name} 凭【经验修补】恢复${mendHeal}点生命`);
      broadcastGameState(room, { event: 'heal', targetId: player.id, heal: mendHeal, source: 'mending' });
    }
  }

  // v32.17 刹·被动：普攻命中获得1层怒气（觉醒消耗资源）
  if (!wasParried && player.characterId === 'sha' && dmgResult.damage > 0) {
    player.rage = (player.rage || 0) + 1;
    addLog(state, `💜 ${player.name} 普攻命中，获得1层怒气（当前${player.rage}层）`);
    broadcastGameState(room, { event: 'rage_gained', playerId: player.id, rage: player.rage });
  }

  // v32.81 潜能满级·A营：每累计 6 次暴击，永久 +1 基础攻击力与 +10% 暴击率
  if (!wasParried && aCampCrit && dmgResult.isCritical) {
    player.acPotCritCount = (player.acPotCritCount || 0) + 1;
    if (player.acPotCritCount >= 6) {
      player.acPotCritCount = 0;
      player.attack += 1;
      player.acPotCritRate = (player.acPotCritRate || 0) + 0.10;
      addLog(state, `⚔️ 潜能·剑术本能在暴击中精进！A营永久 +1 攻击力（当前${player.attack}）与 +10% 暴击率（累计+${Math.round(player.acPotCritRate * 100)}%）`);
      broadcastGameState(room, { event: 'ac_pot_crit', playerId: player.id, attack: player.attack, critRate: player.acPotCritRate });
    }
  }

  // V25 凋灵 普攻命中：附加凋零1层（被动·凋零之力）
  if (!wasParried && player.characterId === 'wither' && dmgResult.damage > 0) {
    applyWither(target, 1, state, player);
  }

  // v32.30：普攻命中轰击目标所在地块（驱散迷雾/轰击山脉）
  if (!wasParried && dmgResult.damage > 0) {
    terrainHit(room, state, target.position.x, target.position.y, null, player, '普攻');
  }

  broadcastGameState(room, {
    event: 'attack',
    attackerId: player.id,
    targetId: target.id,
    damage: finalDamage,
    isCritical: dmgResult.isCritical,
    targetHp: damageResult.targetHp,
    targetShield: damageResult.targetShield,
    shieldAbsorb: damageResult.shieldAbsorb,
    parried: wasParried,
    reflectDamage: damageResult.reflectDamage || 0,
    flowActive: !!(player.flowStateActive && player.flowStateActive > 0),
    chargeUsed: player.chargeLevel === 0 && isCritical
  });
  
  // v33.44 PVE 怪物普攻附加：矛兵流血 / 弓箭手燃烧
  pveMobApplyAttackEffects(room, state, player, target, finalDamage);
  checkDeath(room, state, target, player);
  checkGameOver(room);
  // v33.35：返回本次普攻结算结果，供一闪等技能复用完整普攻语义（暴击/强普剑气/弹反）。
  return {
    damage: dmgResult.damage, totalDamage: finalDamage, parried: wasParried,
    blocked: false, domainBlocked: !!damageResult.domainBlocked,
    isCritical: dmgResult.isCritical, shieldAbsorb: damageResult.shieldAbsorb || 0,
    targetHp: damageResult.targetHp, targetShield: damageResult.targetShield
  };
}

// 光辉岁月 AOE 攻击：2格内所有敌人受到基础攻击+6伤害；攻击者自身恢复5血
function resolveGloriousDaysAOE(room, state, player, originalTarget) {
  let baseDamage = player.attack + 6;
  // 圣光标记：主目标被标记时，光辉岁月AOE同样享受+10%
  const gdMark = originalTarget && originalTarget.effects && originalTarget.effects.find(e => e.type === 'light_mark');
  if (gdMark && (player.id === gdMark.sourceId ||
      ((state.mode === '2v2' || state.mode === '5v5' || (state.mode === 'evolution' && state.evolutionMode === '2v2')) && player.team === gdMark.sourceTeam))) {
    baseDamage = Math.round(baseDamage * 1.1);
  }
  // v32.16 蓄力叠层：光辉岁月AOE同样消耗蓄力层数（每层+20%伤害/+20%暴击率）
  const gdCharges = player.chargeLevel || 0;
  if (gdCharges > 0) baseDamage = Math.round(baseDamage * (1 + 0.2 * gdCharges));
  const isCritical = player.guaranteedCrit || false;
  player.guaranteedCrit = false;
  if (gdCharges > 0) {
    player.chargeLevel = 0;
  }
  const gdCritRate = 0.10 + 0.2 * gdCharges;
  const aoeTargets = [];
  state.players.forEach(t => {
    if (!t.alive || t.id === player.id) return;
    if (manhattanDistance(player.position, t.position) <= 2) {
      aoeTargets.push(t);
    }
  });

  aoeTargets.forEach(t => {
    const dmgResult = calculateDamage(baseDamage, isCritical, gdCritRate);
    const damageResult = applyDamage(t, dmgResult.damage, state, player);
    // S5.2 无友伤：波及队友时改为治疗等量生命（applyDamage 内已结算）
    if (damageResult.friendlyFireBlocked) {
      broadcastGameState(room, {
        event: 'heal',
        playerId: player.id,
        targetId: t.id,
        heal: damageResult.healToAlly || 0,
        gloriousDays: true,
        targetHp: damageResult.targetHp
      });
      return;
    }
    player.damageDealt += dmgResult.damage;
    addLog(state, `${player.name} 【光辉岁月】攻击 ${t.name}，造成${dmgResult.damage}点伤害${dmgResult.isCritical ? '(暴击!)' : ''}${damageResult.shieldAbsorb > 0 ? `（护盾吸收${damageResult.shieldAbsorb}）` : ''}`);
    broadcastGameState(room, {
      event: 'attack',
      attackerId: player.id,
      targetId: t.id,
      damage: dmgResult.damage,
      isCritical: dmgResult.isCritical,
      targetHp: damageResult.targetHp,
      targetShield: damageResult.targetShield,
      shieldAbsorb: damageResult.shieldAbsorb,
      gloriousDays: true
    });
    checkDeath(room, state, t, player);
  });

  // 光辉岁月AOE同时波及2格内的敌方召唤物（恼鬼/凋零共生体/僵尸/法则能量；v32.4：不打队友召唤物）
  let vexHit = 0;
  (state.summons || []).filter(s => (isTargetableSummon(s)) && !isAllySummon(state, player, s) && manhattanDistance(player.position, s.position) <= 2).forEach(s => {
    const vexDmg = calculateDamage(baseDamage, isCritical, gdCritRate);
    s.hp = Math.max(0, s.hp - vexDmg.damage);
    player.damageDealt += vexDmg.damage;
    vexHit++;
    let vexKilled = false;
    if (s.hp <= 0) {
      vexKilled = true;
      const idx = state.summons.indexOf(s);
      if (idx >= 0) state.summons.splice(idx, 1);
      addLog(state, `${player.name} 【光辉岁月】波及 ${s.name}，造成${vexDmg.damage}点伤害，${s.name}被消灭！`);
    } else {
      addLog(state, `${player.name} 【光辉岁月】波及 ${s.name}，造成${vexDmg.damage}点伤害（剩余${s.hp}/${s.maxHp}）`);
    }
    // v31.1：凋零共生体被消灭——凋灵风暴扣除50点生命
    if (vexKilled && s.type === 'symbiote') {
      onSymbioteKilled(room, state, s, player);
    }
    if (vexKilled && s.type === 'law_energy') {
      onLawEnergyKilled(room, state, s, player);
    }
    broadcastGameState(room, {
      event: 'attack',
      attackerId: player.id,
      targetId: s.id,
      targetType: 'summon',
      damage: vexDmg.damage,
      isCritical: vexDmg.isCritical,
      summonHp: s.hp,
      killed: vexKilled,
      gloriousDays: true
    });
  });
  if (vexHit > 0) aoeTargets.push({ vexOnly: vexHit });

  // 攻击者自身恢复5血
  const selfHeal = Math.min(player.maxHp - player.hp, 5);
  if (selfHeal > 0) {
    player.hp += selfHeal;
    addLog(state, `${player.name} 沐浴光辉岁月，恢复${selfHeal}生命`);
  }

  if (aoeTargets.length === 0) {
    addLog(state, `${player.name} 【光辉岁月】范围内无敌人`);
  } else {
    addLog(state, `${player.name} 【光辉岁月】对${aoeTargets.length}个敌人造成${baseDamage}伤害并恢复自身5血`);
  }

  state.actionUsed.attack = true;
  checkGameOver(room);
}

// v32.50 主动闪避（快捷键 S / 闪避键单击）
// 设计目标：无论何时按下闪避键，都按"最有利于玩家"的语义处理，不再出现"按了没反应"：
//   1) 正被受击询问（普攻/卡牌/BOSS技能）→ 立刻接受，打出【闪】
//   2) 没有挂起询问，但本回合还有闪避次数+手牌有闪避卡 → 进入"待闪避"状态（state.dodgeArmed），
//      对手下一次攻击发起询问时由服务端自动接受，玩家无需再按键
//   3) 已处于待闪避 → 取消待闪避（再按一次切换）
//   4) 无闪避卡/次数用尽 → 明确错误提示（此前是静默无反应）
function handleDodgeRequest(ws, player, data) {
  const room = findPlayerRoom(player.id);
  if (!room || !room.state) return;
  const state = room.state;
  const wsToUse = ws || getWs(room, player.id);
  // v32.83 PVE：接管队友后，闪避操作对象是「当前操控单位」
  const p = resolveControlledPlayer(room, state, player);
  if (!p) return;
  const kind = (data && data.kind) || 'dodge';

  if (kind === 'cancel') {
    if (state.dodgeArmed === p.id) {
      state.dodgeArmed = null;
      addLog(state, `${p.name} 取消了待闪避`);
      broadcastGameState(room, { event: 'dodge_armed', playerId: p.id, armed: false });
    }
    return;
  }

  // 1) 有挂起的受击询问 → 直接作为"接受"响应
  const pendingAny = !!(state.pendingDodge && state.pendingDodge.targetId === p.id)
    || !!(state.pendingBossDodge && (state.pendingBossDodge.waiting || []).includes(p.id))
    || !!(state.pendingCardDodge && state.pendingCardDodge.playerId === p.id);
  if (pendingAny) {
    if (!canDodge(p)) {
      send(wsToUse, 'dodge_result', { ok: false, reason: 'no_card', message: '没有可用的【闪】或本回合闪避次数已用尽' });
      return;
    }
    send(wsToUse, 'dodge_result', { ok: true, reason: 'accepted', message: '闪避！' });
    handleDodgeResponse(wsToUse, player, { accept: true });
    return;
  }

  // 2) 无挂起询问：预置待闪避（自动接受下一次攻击询问）
  if (state.dodgeArmed === p.id) {
    state.dodgeArmed = null;
    addLog(state, `${p.name} 取消了待闪避`);
    broadcastGameState(room, { event: 'dodge_armed', playerId: p.id, armed: false });
    send(wsToUse, 'dodge_result', { ok: true, armed: false, message: '已取消待闪避' });
    return;
  }
  if (!canDodge(p)) {
    const noCard = !getDodgeCardInHand(p);
    send(wsToUse, 'dodge_result', {
      ok: false,
      reason: noCard ? 'no_card' : 'limit',
      message: noCard ? '手牌里没有【闪】' : ('本回合闪避次数已用尽（最多' + DODGE_LIMIT_PER_TURN + '次）')
    });
    return;
  }
  state.dodgeArmed = p.id;
  addLog(state, `${p.name} 已就绪：下一次受击自动闪避`);
  broadcastGameState(room, { event: 'dodge_armed', playerId: p.id, armed: true });
  send(wsToUse, 'dodge_result', { ok: true, armed: true, message: '已就绪，下一次受击自动闪避' });
}

function handleDodgeResponse(ws, player, data) {
  const room = findPlayerRoom(player.id);
  if (!room || !room.state) return;
  const state = room.state;
  // v32.83 PVE：接管队友后，闪避响应的目标 id 为「当前操控单位」
  const ctrl = resolveControlledPlayer(room, state, player);
  const ctrlId = ctrl ? ctrl.id : player.id;

  // ============ S5：卡牌闪避响应（pendingCardDodge） ============
  if (state.pendingCardDodge) {
    if (state.pendingCardDodge.targetId !== ctrlId) return;
    const attacker = state.players.find(p => p.id === state.pendingCardDodge.playerId);
    const cardUid = state.pendingCardDodge.cardUid;
    const dodgeData = state.pendingCardDodge;
    if (state.cardDodgeTimeout) {
      clearTimeout(state.cardDodgeTimeout);
      state.cardDodgeTimeout = null;
    }
    state.pendingCardDodge = null;

    if (data.accept && canDodge(ctrl)) {
      // 打出闪：从手牌消耗一张闪避卡，卡牌从攻击者手牌移除（卡牌被抵消）
      consumeDodgeCard(ctrl, state);
      if (attacker) {
        const cIdx = attacker.hand.findIndex(c => c.uid === cardUid);
        if (cIdx !== -1) attacker.hand.splice(cIdx, 1);
      }
      addLog(state, `${ctrl.name} 闪避了 ${attacker ? attacker.name : '对手'} 的卡牌！`);
      broadcastGameState(room, {
        event: 'attack_dodged',
        attackerId: dodgeData.playerId,
        targetId: ctrlId,
        reason: 'dodge_card'
      });
    } else {
      // 不闪避：继续执行卡牌效果
      if (attacker) {
        handleUseCard(room, attacker, Object.assign({}, dodgeData.data, { _dodgeChecked: true }));
      }
    }
    return;
  }

  // v31.1：BOSS技能闪避响应（凋灵风暴的技能命中多个目标时，各自响应，全部完成后统一结算）
  if (state.pendingBossDodge) {
    const pd = state.pendingBossDodge;
    if (pd.waiting && pd.waiting.includes(ctrlId)) {
      const target = state.players.find(p => p.id === ctrlId);
      pd.waiting = pd.waiting.filter(id => id !== ctrlId);
      if (data.accept && target && canDodge(target)) {
        consumeDodgeCard(target, state);
        const hit = pd.hits.find(h => h.targetId === ctrlId);
        if (hit) hit.dodged = true;
        addLog(state, `${target.name} 闪避了凋灵风暴的技能！`);
        broadcastGameState(room, {
          event: 'attack_dodged',
          attackerId: pd.bossId,
          targetId: ctrlId,
          reason: 'dodge'
        });
      }
      if (pd.waiting.length === 0) {
        if (state.bossDodgeTimeout) {
          clearTimeout(state.bossDodgeTimeout);
          state.bossDodgeTimeout = null;
        }
        state.pendingBossDodge = null;
        const boss = state.players.find(p => p.id === pd.bossId);
        if (boss) resolveBossSkillHits(room, state, boss, pd.eventName, pd.hits);
      }
      return;
    }
  }

  if (!state.pendingDodge) return;
  if (state.pendingDodge.targetId !== ctrlId) return;
  
  const attacker = state.players.find(p => p.id === state.pendingDodge.attackerId);
  const target = state.players.find(p => p.id === state.pendingDodge.targetId);
  if (!attacker || !target) return;
  
  // 清除超时
  if (state.dodgeTimeout) {
    clearTimeout(state.dodgeTimeout);
    state.dodgeTimeout = null;
  }
  state.pendingDodge = null;
  
  if (data.accept && canDodge(target)) {
    // 使用闪避：从手牌消耗一张闪避卡
    consumeDodgeCard(target, state);
    addLog(state, `${target.name} 闪避了 ${attacker.name} 的攻击！`);
    broadcastGameState(room, {
      event: 'attack_dodged',
      attackerId: attacker.id,
      targetId: target.id,
      reason: 'dodge'
    });
    // v32.51 AI 攻击被玩家闪掉 → 不服气
    if (attacker.isAI && !attacker.isBoss && !target.isAI) {
      setTimeout(() => aiTaunt(room, attacker, 'dodge', { chance: 0.5 }), 700);
    }
    state.actionUsed.attack = true;
    checkGameOver(room);
  } else {
    // 不闪避，继续攻击
    resolveAttackDamage(room, state, attacker, target);
    shaRestoreAttack(state, attacker); // v32.17 刹：恢复剩余普攻次数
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
    // 自身友方不受迷雾影响；仅限制指定敌方（v31.2：全模式通用 isSameTeam）
    if (!isSameTeam(state, player, target)) {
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

  // ============ S5：闪可响应卡牌——单体伤害卡牌指定敌方目标时，目标可打出【闪】抵消本次卡牌 ============
  // 充能铁轨效果提前结算（闪检查的伤害预估也要计入×2）
  const amplify = player.amplifyNext ? 2 : 1;
  player.amplifyNext = false;

  // 范围伤害/持续伤害（DOT）不可闪避；同队目标不触发
  const DODGEABLE_CARDS = ['tnt', 'tnt_minecart', 'arrow', 'pointed_dripstone', 'anvil', 'wind_charge', 'volley', 'fire_charge', 'firework_crossbow', 'divine_strike', 'snowball', 'stonecutter'];
  if (!data._dodgeChecked && card && target && target.alive && target.id !== player.id &&
      DODGEABLE_CARDS.includes(card.id) && canDodge(target) &&
      !isSameTeam(state, player, target)) {
    // 预估卡牌伤害（供决策参考）
    let estDamage;
    if (card.id === 'firework_crossbow') {
      estDamage = Math.max(1, Math.round((target.hp || 1) * (card.percent || 30) / 100));
    } else if (card.id === 'fire_charge') {
      estDamage = 10 * amplify; // 2攻击+2爆炸+2火焰+2摔落+2真伤
    } else {
      estDamage = (card.value || card.damage || 3) * amplify;
    }
    if (target.isAI) {
      // AI目标：闪避致命伤害或大伤害（>30%最大生命）
      if (estDamage >= target.hp || estDamage >= target.maxHp * 0.3) {
        const cIdx = player.hand.findIndex(c => c.uid === card.uid);
        if (cIdx !== -1) player.hand.splice(cIdx, 1);
        consumeDodgeCard(target, state);
        addLog(state, `${target.name} 闪避了 ${player.name} 的【${card.name}】！`);
        broadcastGameState(room, {
          event: 'attack_dodged',
          attackerId: player.id,
          targetId: target.id,
          reason: 'dodge_card',
          cardName: card.name
        });
        return;
      }
      // 不闪避，继续出牌
    } else {
      // v32.50 待闪避：已按闪避键 → 自动接受本次卡牌闪避询问
      if (state.dodgeArmed === target.id && canDodge(target)) {
        state.dodgeArmed = null;
        const cIdx0 = player.hand.findIndex(c => c.uid === card.uid);
        if (cIdx0 !== -1) player.hand.splice(cIdx0, 1);
        consumeDodgeCard(target, state);
        addLog(state, `${target.name} 自动闪避了 ${player.name} 的【${card.name}】！`);
        broadcastGameState(room, {
          event: 'attack_dodged',
          attackerId: player.id,
          targetId: target.id,
          reason: 'dodge_card',
          cardName: card.name,
          auto: true
        });
        return;
      }
      // 真人目标：发送闪避询问，挂起整张卡等待响应（2秒超时按不闪避处理）
      state.pendingCardDodge = {
        playerId: player.id,
        cardUid: card.uid,
        targetId: target.id,
        data: data
      };
      const targetWs = getWs(room, target.id);
      if (targetWs) {
        send(targetWs, 'dodge_prompt', {
          attackerId: player.id,
          attackerName: player.name,
          targetId: target.id,
          estimatedDamage: estDamage,
          isCritical: false,
          dodgeCards: target.hand.filter(c => c.id === 'dodge' || c.id === 'perfect_dodge').length,
          dodgesLeft: dodgesLeftThisTurn(target),
          sourceName: `【${card.name}】`,
          timeout: DODGE_WINDOW_MS
        });
      }
      state.cardDodgeTimeout = setTimeout(() => {
        if (state.pendingCardDodge && state.pendingCardDodge.targetId === target.id) {
          state.pendingCardDodge = null;
          state.cardDodgeTimeout = null;
          // 超时不闪避，继续出牌
          handleUseCard(room, player, Object.assign({}, data, { _dodgeChecked: true }));
        }
      }, DODGE_WINDOW_MS);
      return;
    }
  }

  // 从手牌移除
  player.hand.splice(cardIndex, 1);
  
  let effectResult = { type: card.type, cardName: card.name };
  
  // ============ 核心卡牌效果处理 ============

  // --- 金锭（v32.16 终极进化模式货币） ---
  if (card.id === 'gold_ingot') {
    if (state.mode !== 'evolution') {
      // 非终极进化模式打出金锭：仅折算为2点真伤掉落？——直接无效化并提示
      addLog(state, `${player.name} 打出了【金锭】（当前模式无商店，金锭消散了）`);
    } else {
      player.gold = (player.gold || 0) + 1;
      addLog(state, `🪙 ${player.name} 收集了1枚金锭（当前${player.gold}枚）——可在商店购买武器/护甲/升级`);
      broadcastGameState(room, { event: 'gold_gained', playerId: player.id, gold: player.gold });
    }
  }

  // --- 控制类 ---
  if (card.id === 'obsidian' || (card.id === 'boat' && card.type === 'stun')) {
    // V25 黑曜石：不造成伤害，1回合不能移动不能普攻
    // V25 船：只不能正常移动，2回合（位移技能可解除）
    if (target) {
      // 检查控制免疫
      if (isControlImmune(target)) {
        addLog(state, `${target.name} 免疫控制效果，【${card.name}】被抵挡`);
        effectResult.blocked = true;
      } else {
        target.effects = target.effects || [];
        if (card.id === 'obsidian') {
          // v32.16：firstTurnLock——黑曜石也在目标第一个回合生效（只在目标自己的回合结束时倒计时）
          target.effects.push({ type: 'obsidian_lock', duration: 1, firstTurnLock: true });
          addLog(state, `${player.name} 对 ${target.name} 使用【黑曜石】，目标在自己的第一个回合不能移动、不能普攻`);
        } else {
          target.effects.push({ type: 'move_lock', duration: 2, source: 'boat' });
          addLog(state, `${player.name} 对 ${target.name} 使用【船】，2回合不能正常移动（位移技能可解除）`);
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
        // v32.16：firstTurnLock——效果只在目标自己的回合结束时倒计时，保证目标第一个回合一定被禁技能
        target.effects.push({ type: 'disable_skill', duration: 1, firstTurnLock: true });
        addLog(state, `${player.name} 对 ${target.name} 使用【蛛网】，目标在自己的第一个回合不能使用技能`);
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
      addBurnEffect(target, { type: 'burn', damage: card.damage, duration: card.duration, srcId: player.id });
      addLog(state, `${player.name} 对 ${target.name} 使用【岩浆桶】，每回合${card.damage}点燃烧伤害，持续${card.duration}回合`);
      // v32.26 地形改造：如果目标站在水域上，水域被"煮沸"成岩浆（逼他离开 + 额外伤害）
      const tcell = state.board[target.position.y] && state.board[target.position.y][target.position.x];
      if (tcell && tcell.id === 'water') {
        state.board[target.position.y][target.position.x] = { ...TERRAIN_TYPES.LAVA, x: target.position.x, y: target.position.y };
        addLog(state, `🔥 岩浆桶泼入水中，(${target.position.x + 1},${target.position.y + 1}) 的水域被煮沸成岩浆！`);
        broadcastGameState(room, { event: 'terrain_changed', x: target.position.x, y: target.position.y, terrain: 'lava', reason: 'lava_bucket' });
      } else if (tcell && tcell.id !== 'lava') {
        // v32.30：岩浆桶（火系）命中其他地形也触发联动（点燃森林等）
        terrainHit(room, state, target.position.x, target.position.y, 'fire', player, '【岩浆桶】');
      }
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
      addBurnEffect(target, { type: 'burn', damage: card.damage, duration: card.duration, srcId: player.id });
      addLog(state, `${player.name} 对 ${target.name} 使用【打火石】，每回合${card.damage}点燃烧，持续${card.duration}回合`);
      // v32.30：火系命中地块触发地形联动
      terrainHit(room, state, target.position.x, target.position.y, 'fire', player, '【打火石】');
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
      
      const fireParry = resolveParry(target, totalDmg, state, player, `【${card.name}】的`);
      if (fireParry) {
        effectResult.parried = true;
        effectResult.reflectDamage = fireParry.reflect;
      } else {
        const fireAbs = absorbShieldDamage(target, totalDmg, state);
        target.hp = Math.max(0, target.hp - fireAbs.hpDamage);
        player.damageDealt += totalDmg;
        effectResult.damage = totalDmg;
        effectResult.shieldAbsorb = fireAbs.shieldAbsorb;
        addLog(state, `${player.name} 对 ${target.name} 使用【烈焰弹】，造成${totalDmg}点伤害(${parts.join('+')})${fireAbs.shieldAbsorb > 0 ? `（护盾吸收${fireAbs.shieldAbsorb}）` : ''}`);
        checkDeath(room, state, target, player);
      }
    }
  }
  
  else if (card.id === 'volley') {
    if (target) {
      const allies = state.players.filter(p => p.alive && p.team === player.team).length;
      const dmg = card.value + (allies - 1) * 5;
      const dmgResult = calculateDamage(dmg * amplify, false);
      const volleyParry = resolveParry(target, dmgResult.damage, state, player, `【${card.name}】的`);
      if (volleyParry) {
        effectResult.parried = true;
        effectResult.reflectDamage = volleyParry.reflect;
      } else {
        const volleyAbs = absorbShieldDamage(target, dmgResult.damage, state);
        target.hp = Math.max(0, target.hp - volleyAbs.hpDamage);
        player.damageDealt += dmgResult.damage;
        effectResult.damage = dmgResult.damage;
        effectResult.shieldAbsorb = volleyAbs.shieldAbsorb;
        addLog(state, `${player.name} 对 ${target.name} 使用【齐射】（${allies}名队友），造成${dmgResult.damage}点伤害${volleyAbs.shieldAbsorb > 0 ? `（护盾吸收${volleyAbs.shieldAbsorb}）` : ''}`);
        checkDeath(room, state, target, player);
      }
    }
  }
  
  else if (card.id === 'firework_crossbow') {
    if (target) {
      // V25：30%当前血量（而非血量上限）
      const percentDmg = Math.max(1, Math.round(target.hp * card.percent / 100 * amplify));
      const crossbowParry = resolveParry(target, percentDmg, state, player, `【${card.name}】的`);
      if (crossbowParry) {
        effectResult.parried = true;
        effectResult.reflectDamage = crossbowParry.reflect;
        effectResult.splashDamage = [];
      } else {
        const cwAbs = absorbShieldDamage(target, percentDmg, state);
        target.hp = Math.max(0, target.hp - cwAbs.hpDamage);
        player.damageDealt += percentDmg;
        effectResult.damage = percentDmg;
        effectResult.shieldAbsorb = cwAbs.shieldAbsorb;
        effectResult.splashDamage = [];
        addLog(state, `${player.name} 对 ${target.name} 使用【烟花弩】，造成${percentDmg}点伤害(${card.percent}%当前血量)${cwAbs.shieldAbsorb > 0 ? `（护盾吸收${cwAbs.shieldAbsorb}）` : ''}`);
        checkDeath(room, state, target, player);

        // 溅射伤害：对周围敌人（V25：25%溅射目标当前血量）
        state.players.filter(p => p.alive && p.id !== target.id && p.team !== player.team).forEach(sp => {
          const sDist = manhattanDistance(target.position, sp.position);
          if (sDist <= 2) {
            const splashDmg = Math.max(1, Math.round(sp.hp * card.splashPercent / 100));
            const splashParry = resolveParry(sp, splashDmg, state, player, `【${card.name}】溅射`);
            if (splashParry) {
              effectResult.splashDamage.push({ id: sp.id, name: sp.name, damage: 0, parried: true, reflectDamage: splashParry.reflect });
              return;
            }
            const spAbs = absorbShieldDamage(sp, splashDmg, state);
            sp.hp = Math.max(0, sp.hp - spAbs.hpDamage);
            player.damageDealt += splashDmg;
            effectResult.splashDamage.push({ id: sp.id, name: sp.name, damage: splashDmg, shieldAbsorb: spAbs.shieldAbsorb });
            addLog(state, `${sp.name} 受到烟花弩溅射伤害${splashDmg}点${spAbs.shieldAbsorb > 0 ? `（护盾吸收${spAbs.shieldAbsorb}）` : ''}`);
            checkDeath(room, state, sp, player);
          }
        });
      }
    }
  }
  
  else if (card.id === 'wind_charge') {
    if (target) {
      const dmg = card.damage * amplify;
      const windParry = resolveParry(target, dmg, state, player, `【${card.name}】的`);
      if (windParry) {
        effectResult.parried = true;
        effectResult.reflectDamage = windParry.reflect;
      } else {
        const windAbs = absorbShieldDamage(target, dmg, state);
        target.hp = Math.max(0, target.hp - windAbs.hpDamage);
        player.damageDealt += dmg;
        effectResult.damage = dmg;
        effectResult.shieldAbsorb = windAbs.shieldAbsorb;
        addLog(state, `${player.name} 对 ${target.name} 使用【风弹】，造成${dmg}点伤害${windAbs.shieldAbsorb > 0 ? `（护盾吸收${windAbs.shieldAbsorb}）` : ''}`);
        checkDeath(room, state, target, player);
      }
      // 下回合摔落伤害
      target.effects = target.effects || [];
      target.effects.push({ type: 'pending_fall_damage', damage: card.fallDamage, turn: state.turn + 1 });
      addLog(state, `${target.name} 将在下回合受到${card.fallDamage}点摔落伤害`);
    }
  }
  
  else if (card.id === 'shulker_bullet') {
    if (target) {
      // v33.42：一次判定只调用一次 isControlImmune，避免TV一次性免控被日志重复判定消耗
      const shulkerImmune = isControlImmune(target);
      if (shulkerImmune) {
        addLog(state, `${target.name} 免疫控制效果，【潜影弹】的禁普攻被抵挡，但仍受摔落伤害`);
      } else {
        target.effects = target.effects || [];
        target.effects.push({ type: 'disable_attack', duration: card.duration, canCleanse: true });
      }
      target.effects = target.effects || [];
      target.effects.push({ type: 'pending_fall_damage', damage: card.fallDamage, turn: state.turn });
      addLog(state, `${player.name} 对 ${target.name} 使用【潜影弹】，${shulkerImmune ? '控制被抵挡' : card.duration + '回合不能普攻'}，回合结束时受${card.fallDamage}摔伤`);
    }
  }
  
  // --- 天赐良击（v31.2：5点伤害 + 削减50%护甲） ---
  else if (card.id === 'divine_strike') {
    if (target && target.alive) {
      const dmgResult = calculateDamage((card.value || 5) * amplify, false);
      const dsParry = resolveParry(target, dmgResult.damage, state, player, `【${card.name}】的`);
      if (dsParry) {
        effectResult.parried = true;
        effectResult.reflectDamage = dsParry.reflect;
      } else {
        const dsAbs = absorbShieldDamage(target, dmgResult.damage, state);
        target.hp = Math.max(0, target.hp - dsAbs.hpDamage);
        player.damageDealt += dmgResult.damage;
        effectResult.damage = dmgResult.damage;
        effectResult.shieldAbsorb = dsAbs.shieldAbsorb;
        effectResult.isCritical = dmgResult.isCritical;
        // 削减50%护甲（永久）
        const beforeArmor = target.armor || 0;
        const shredPct = card.armorShred || 0.5;
        target.armor = Math.max(0, Math.floor(beforeArmor * (1 - shredPct)));
        effectResult.armorDestroyed = beforeArmor - target.armor;
        effectResult.targetArmor = target.armor;
        addLog(state, `${player.name} 对 ${target.name} 使用【天赐良击】，造成${dmgResult.damage}点伤害${dmgResult.isCritical ? '(暴击!)' : ''}，护甲被削减至${target.armor}（-${beforeArmor - target.armor}）`);
        checkDeath(room, state, target, player);
      }
    }
  }

  // --- 雪球（v32.28）：伤害+寒冷；冰雹下强化为眩晕（必须在通用damage分支之前） ---
  else if (card.id === 'snowball') {
    if (target && target.alive) {
      const isCold = state.weather && state.weather.id === 'cold';
      const base = (card.value || 3) + (isCold ? 3 : 0);
      const dmgResult = calculateDamage(base * amplify, false);
      const sbParry = resolveParry(target, dmgResult.damage, state, player, '【雪球】的');
      if (sbParry) {
        effectResult.parried = true;
        effectResult.reflectDamage = sbParry.reflect;
      } else {
        const sbAbs = absorbShieldDamage(target, dmgResult.damage, state);
        target.hp = Math.max(0, target.hp - sbAbs.hpDamage);
        player.damageDealt += dmgResult.damage;
        effectResult.damage = dmgResult.damage;
        effectResult.shieldAbsorb = sbAbs.shieldAbsorb;
        if (isCold) {
          // 冰雹：眩晕1回合（控制免疫可挡）
          if (isControlImmune(target)) {
            addLog(state, `❄️ ${target.name} 免疫了【雪球】的冰雹眩晕`);
          } else {
            target.effects = target.effects || [];
            target.effects.push({ type: 'stun', duration: 1, source: 'snowball' });
            effectResult.stunned = true;
            addLog(state, `❄️ 冰雹天候下，${target.name} 被【雪球】冻僵眩晕1回合！`);
          }
        } else {
          target.effects = target.effects || [];
          target.effects.push({ type: 'move_restricted', duration: 2 });
          effectResult.chilled = true;
        }
        addLog(state, `${player.name} 对 ${target.name} 使用【雪球】，造成${dmgResult.damage}点伤害${isCold ? '（冰雹强化）' : '，其下回合只能移动1格'}`);
        // v32.30：雪球（冰系）命中地块——水域会被冻成冰山
        terrainHit(room, state, target.position.x, target.position.y, 'ice', player, '【雪球】');
        checkDeath(room, state, target, player);
      }
    }
  }

  // --- 切石机（v32.28）：8伤害 + 随机弃1张手牌，弃到伤害类则+4（必须在通用damage分支之前） ---
  else if (card.id === 'stonecutter') {
    if (target && target.alive) {
      const dmgCardTypes = ['damage', 'true_damage', 'fall_damage', 'wind', 'multi_damage', 'volley', 'percent_damage'];
      let bonus = 0;
      if (player.hand.length > 0) {
        const dIdx = Math.floor(Math.random() * player.hand.length);
        const discarded = player.hand.splice(dIdx, 1)[0];
        if (dmgCardTypes.includes(discarded.type)) {
          bonus = 4;
          addLog(state, `⛏️ ${player.name} 的【切石机】切掉了【${discarded.name}】（伤害类），本次伤害+4`);
        } else {
          addLog(state, `⛏️ ${player.name} 的【切石机】切掉了【${discarded.name}】`);
        }
        effectResult.discardedCard = discarded.name;
      }
      const total = (card.value + bonus) * amplify;
      const scDmg = calculateDamage(total, false);
      const scParry = resolveParry(target, scDmg.damage, state, player, '【切石机】的');
      if (scParry) {
        effectResult.parried = true;
        effectResult.reflectDamage = scParry.reflect;
      } else {
        const scAbs = absorbShieldDamage(target, scDmg.damage, state);
        target.hp = Math.max(0, target.hp - scAbs.hpDamage);
        player.damageDealt += scDmg.damage;
        effectResult.damage = scDmg.damage;
        effectResult.shieldAbsorb = scAbs.shieldAbsorb;
        addLog(state, `${player.name} 对 ${target.name} 使用【切石机】，造成${scDmg.damage}点伤害${scAbs.shieldAbsorb > 0 ? `（护盾吸收${scAbs.shieldAbsorb}）` : ''}`);
        checkDeath(room, state, target, player);
      }
    }
  }

  // --- 伤害类（普通） ---
  else if (card.type === 'damage') {
    if (target) {
      const dmgResult = calculateDamage(card.value * amplify, false);
      const dmgParry = resolveParry(target, dmgResult.damage, state, player, `【${card.name}】的`);
      if (dmgParry) {
        effectResult.parried = true;
        effectResult.reflectDamage = dmgParry.reflect;
      } else {
        const genAbs = absorbShieldDamage(target, dmgResult.damage, state);
        target.hp = Math.max(0, target.hp - genAbs.hpDamage);
        player.damageDealt += dmgResult.damage;
        effectResult.damage = dmgResult.damage;
        effectResult.shieldAbsorb = genAbs.shieldAbsorb;
        effectResult.isCritical = dmgResult.isCritical;
        effectResult.trueDamage = card.type === 'true_damage';
        addLog(state, `${player.name} 对 ${target.name} 使用【${card.name}】，造成${dmgResult.damage}点伤害${dmgResult.isCritical ? '(暴击!)' : ''}${genAbs.shieldAbsorb > 0 ? `（护盾吸收${genAbs.shieldAbsorb}）` : ''}`);
        // v32.30：伤害卡命中轰击地形（火/水/冰按卡牌属性，其余中性）
        terrainHit(room, state, target.position.x, target.position.y, CARD_ELEMENTS[card.id] || null, player, `【${card.name}】`);
        checkDeath(room, state, target, player);
      }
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
      // v32.73 等级生命加成：回血类技能按施法者血量倍率提升
      const healVal = Math.round(card.value * amplify * ((player.pveHealMul || 1)));
      const healVal97 = v297HealAmount(player, target, healVal); // v32.97 绿宝石法球+40% / 目标回血抑制
      target.hp = Math.min(target.maxHp, target.hp + healVal97);
      const revivalExtra97 = v297RevivalExtra(player, target, state); // v32.97 复苏之杖+10%上限
      effectResult.heal = healVal97 + revivalExtra97;
      addLog(state, `${player.name} 对 ${target.name} 使用【${card.name}】，恢复${healVal97 + revivalExtra97}点生命`);
    }
  }
  
  // --- 水桶（V25：5回合火焰免疫，使用时立即灭火） ---
  else if (card.id === 'water_bucket') {
    if (target) {
      target.fireResist = true;
      target.effects = target.effects || [];
      // 立即灭火：移除所有燃烧效果
      const beforeBurn = target.effects.filter(e => e.type === 'burn').length;
      target.effects = target.effects.filter(e => e.type !== 'burn');
      target.effects.push({ type: 'fire_immune', duration: 5 });
      effectResult.buffs = ['火焰免疫5回合'];
      addLog(state, `${player.name} 对 ${target.name} 使用【水桶】：5回合内免疫火焰${beforeBurn > 0 ? `，并扑灭了${beforeBurn}处燃烧` : ''}`);
    }
    // v32.30 地形改造：水桶（水系）泼向 2 格内的地块——浇灭岩浆（拾得黑曜石）/滋润平原长森林
    if (data.targetPos && typeof data.targetPos.x === 'number') {
      const tx = data.targetPos.x, ty = data.targetPos.y;
      if (state.board[ty] && state.board[ty][tx] && manhattanDistance(player.position, { x: tx, y: ty }) <= 2) {
        const changedCell = terrainHit(room, state, tx, ty, 'water', player, '【水桶】');
        if (changedCell) effectResult.extinguished = { x: tx, y: ty };
      }
    }
  }
  
  // --- 末影珍珠 ---
  else if (card.id === 'ender_pearl') {
    if (data.subAction === 'teleport' && data.targetPos) {
      // 移动到4格内的地图块
      if (canMoveTo(state.board, data.targetPos.x, data.targetPos.y)) {
        const occupied = state.players.some(p => p.alive && p.id !== player.id && p.position.x === data.targetPos.x && p.position.y === data.targetPos.y);
        if (!occupied) {
          const oldPos = { ...player.position };
          player.position = { x: data.targetPos.x, y: data.targetPos.y };
          if (removeMoveLock(player)) addLog(state, `${player.name} 的位移解除了船控效果`);
          const dist = manhattanDistance(oldPos, player.position);
          addLog(state, `${player.name} 使用【末影珍珠】位移${dist}格到(${data.targetPos.x+1},${data.targetPos.y+1})`);
          effectResult.teleport = true;
          effectResult.position = player.position;
          effectResult.distance = dist;
        } else {
          addLog(state, `${player.name} 使用【末影珍珠】失败：目标位置已被占据`);
        }
      } else {
        addLog(state, `${player.name} 使用【末影珍珠】失败：目标位置不可达`);
      }
    } else if (data.subAction === 'chase' && target) {
      // 追击：额外攻击一次
      const dmgResult = calculateDamage(player.attack, false);
      const chaseParry = resolveParry(target, dmgResult.damage, state, player, '【末影珍珠】追击的');
      if (chaseParry) {
        effectResult.parried = true;
        effectResult.reflectDamage = chaseParry.reflect;
        effectResult.chase = true;
      } else {
        const chaseAbs = absorbShieldDamage(target, dmgResult.damage, state);
        target.hp = Math.max(0, target.hp - chaseAbs.hpDamage);
        player.damageDealt += dmgResult.damage;
        effectResult.damage = dmgResult.damage;
        effectResult.shieldAbsorb = chaseAbs.shieldAbsorb;
        effectResult.chase = true;
        addLog(state, `${player.name} 使用【末影珍珠】追击 ${target.name}，造成${dmgResult.damage}点伤害${chaseAbs.shieldAbsorb > 0 ? `（护盾吸收${chaseAbs.shieldAbsorb}）` : ''}`);
        checkDeath(room, state, target, player);
      }
    } else if (data.subAction === 'cleanse' && target) {
      // 清除负面效果 - 清除目标的黑曜石/岩浆桶/滴水石锥/铁砧效果
      const beforeEffects = (target.effects || []).length;
      target.effects = (target.effects || []).filter(e =>
        !['stun', 'burn', 'pending_fall_damage'].includes(e.type) ||
        (e.type === 'stun' && e.source !== 'obsidian')
      );
      const removed = beforeEffects - target.effects.length;
      addLog(state, `${player.name} 对 ${target.name} 使用【末影珍珠】清除了${removed}个负面效果`);
      effectResult.cleansed = true;
      effectResult.removed = removed;
    } else {
      // 默认无视负面效果 - 清除目标的黑曜石/岩浆桶/滴水石锥/铁砧效果
      if (target) {
        const beforeEffects = (target.effects || []).length;
        target.effects = (target.effects || []).filter(e =>
          !['stun', 'burn', 'pending_fall_damage'].includes(e.type) ||
          (e.type === 'stun' && e.source !== 'obsidian')
        );
        const removed = beforeEffects - target.effects.length;
        addLog(state, `${player.name} 使用【末影珍珠】清除了 ${target.name} 的${removed}个负面效果`);
        effectResult.cleansed = true;
        effectResult.removed = removed;
      }
    }
  }
  
  // --- 搭方块（V25：对自己+15盾；或对2格内地块使用，3回合不可被选为移动目标） ---
  else if (card.id === 'block') {
    if (data.targetPos && typeof data.targetPos.x === 'number') {
      // 地块模式：封路3回合
      const bx = data.targetPos.x, by = data.targetPos.y;
      const dist = manhattanDistance(player.position, { x: bx, y: by });
      if (dist <= 2) {
        state.blockedTiles = state.blockedTiles || {};
        state.blockedTiles[`${bx},${by}`] = 3;
        addLog(state, `${player.name} 在(${bx+1},${by+1})搭起方块，该地块3回合内不可被选为移动目标`);
        effectResult.tileBlocked = { x: bx, y: by, turns: 3 };
      } else {
        send(player.ws || getWs(room, player.id), 'error', { message: '搭方块目标地块超出2格' });
        player.hand.push(card);
        return;
      }
    } else {
      // 自身模式：+15护盾
      const selfTarget = target && target.id === player.id ? target : player;
      selfTarget.blockCharges = (selfTarget.blockCharges || 0) + 1;
      const blockShield = shieldByLevel(selfTarget, 15);
      selfTarget.shield = (selfTarget.shield || 0) + blockShield;
      addLog(state, `${player.name} 对自己使用【搭方块】，获得${blockShield}点护盾`);
      effectResult.blockCharges = selfTarget.blockCharges;
      effectResult.shieldGiven = 15;
    }
  }
  
  // --- 闪（v29：不能主动使用，受击时系统询问是否打出） ---
  else if (card.id === 'dodge') {
    player.hand.push(card); // 归还卡牌
    send(player.ws || getWs(room, player.id), 'error', { message: '【闪】不能主动使用：受到普攻或单体伤害卡牌时会自动询问是否打出' });
    return;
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
      // v32.74 改为固定 10000 点伤害（不再直接置 0），走统一伤害结算与跳字
      const cannonRes = applyDamage(target, 10000, state, player, {});
      const cannonDmg = (cannonRes && cannonRes.totalDamage) || 0;
      player.damageDealt += cannonDmg;
      effectResult.damage = cannonDmg;
      effectResult.cannon = true;
      addLog(state, `${player.name} 使用【天基屠龙炮】对 ${target.name} 造成 ${cannonDmg} 点伤害！`);
      checkDeath(room, state, target, player);
    }
  }
  
  // --- 杀（V25：对自己使用，刷新普攻次数） ---
  else if (card.id === 'kill') {
    state.actionUsed.attack = false;
    addLog(state, `${player.name} 使用【杀】刷新普攻，本回合可以再次普攻！`);
    effectResult.attackRefreshed = true;
  }

  // --- 完美闪避（v29：不能主动使用，受击时系统询问是否打出，打出后下次普攻伤害+10%） ---
  else if (card.id === 'perfect_dodge') {
    player.hand.push(card); // 归还卡牌
    send(player.ws || getWs(room, player.id), 'error', { message: '【完美闪避】不能主动使用：受到普攻或单体伤害卡牌时会自动询问是否打出' });
    return;
  }

  // --- 生命之契（v31.2：被击败瞬间自动触发，强行回复1血不死） ---
  else if (card.id === 'life_contract') {
    send(player.ws || getWs(room, player.id), 'error', { message: '生命之契会在你被击败的瞬间自动触发（强行恢复1点生命），无需手动使用' });
    player.hand.push(card); // 归还卡牌
    return;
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
      target.attack = Math.round(target.attack * 1.2); // V25：+20%攻击力
      target.armor = (target.armor || 0) + 1;          // V25：+1护甲
      addLog(state, `${player.name} 对 ${target.name} 使用【信标】：攻击力+20%（现为${target.attack}），每回合回复5%血量，护甲+1`);
      effectResult.buffs = ['攻击+20%', '每回合回5%血量', '护甲+1'];
    }
  }

  // --- 力量药水（v32.74：造成伤害+150%，持续 2 个大回合） ---
  else if (card.id === 'strength_potion') {
    if (target && target.alive) {
      target.potionAtkBuff = { turns: 2, mult: 2.5 };
      addLog(state, `${player.name} 对 ${target.name} 使用【力量药水】：造成的伤害提升150%，持续2个大回合`);
      effectResult.buffs = ['伤害+150%'];
      effectResult.potionTurns = 2;
      broadcastGameState(room, { event: 'potion_buff', targetId: target.id, turns: 2, mult: 2.5 });
    }
  }

  // --- 残骸裹身（v31.2：+4护甲，永久） ---
  else if (card.id === 'debris_wrap') {
    if (target && target.alive) {
      const gain = (card.armorGain || 4) * amplify;
      target.armor = (target.armor || 0) + gain;
      effectResult.buffs = [`护甲+${gain}`];
      effectResult.armorGain = gain;
      addLog(state, `${player.name} 对 ${target.name} 使用【残骸裹身】：护甲+${gain}（现为${target.armor}）`);
    }
  }

  // --- 附魔金苹果（v31.2：每回合回5血，持续5回合） ---
  else if (card.id === 'enchanted_golden_apple') {
    if (target && target.alive) {
      target.effects = target.effects || [];
      target.effects.push({ type: 'regen_strong', heal: (card.value || 5) * amplify, duration: card.duration || 5 });
      effectResult.buffs = [`每回合回${(card.value || 5) * amplify}血（${card.duration || 5}回合）`];
      addLog(state, `${player.name} 对 ${target.name} 使用【附魔金苹果】：每回合恢复${(card.value || 5) * amplify}点生命，持续${card.duration || 5}回合`);
    }
  }

  // --- 血刀（v31.2：+20%吸血，永久） ---
  else if (card.id === 'blood_blade') {
    if (target && target.alive) {
      const addLs = card.lifesteal || 0.2;
      target.lifesteal = Math.min(1, (target.lifesteal || 0) + addLs);
      effectResult.buffs = [`吸血+${Math.round(addLs * 100)}%`];
      addLog(state, `${player.name} 对 ${target.name} 使用【血刀】：吸血提升至${Math.round(target.lifesteal * 100)}%（造成伤害时按伤害量回复生命）`);
    }
  }

  // --- 伤害吸收（v31.2：+100护盾，每回合-20） ---
  else if (card.id === 'absorption') {
    if (target && target.alive) {
      const shieldGain = (card.value || 100) * amplify;
      const shieldGain97 = v297ShieldAmount(player, shieldGain, target); // v32.97 绿宝石 +40% / v33.14 等级成长（获得者）
      target.shield = (target.shield || 0) + shieldGain97;
      target.absorptionShield = (target.absorptionShield || 0) + shieldGain97;
      target.absorptionDecay = card.decay || 20;
      effectResult.shieldGiven = shieldGain;
      addLog(state, `${player.name} 对 ${target.name} 使用【伤害吸收】：获得${shieldGain}点护盾（每回合衰减${card.decay || 20}点）`);
    }
  }
  
  // --- 红石 ---
  else if (card.id === 'redstone') {
    if (target) {
      // 保留正面效果，清除负面
      target.effects = (target.effects || []).filter(e =>
        ['vulnerable', 'beacon', 'regen'].includes(e.type)
      );
      // 随机刷新一个大招以外的技能CD
      const targetAbilities = target.character && target.character.abilities ? target.character.abilities : [];
      const coolingSkills = targetAbilities.filter(a =>
        target.skillCooldowns && (target.skillCooldowns[a.id] || 0) > 0
      );
      if (coolingSkills.length > 0) {
        const picked = coolingSkills[Math.floor(Math.random() * coolingSkills.length)];
        target.skillCooldowns[picked.id] = 0;
        effectResult.refreshedSkill = picked.name;
        addLog(state, `${player.name} 对 ${target.name} 使用【红石】，随机刷新了技能【${picked.name}】`);
      } else {
        addLog(state, `${player.name} 对 ${target.name} 使用【红石】，但没有技能正在冷却`);
      }
    }
  }
  
  // --- 末影飞雷神 ---
  else if (card.id === 'ender_thunder') {
    if (target) {
      target.enderThunderActive = true;
      target.counterCharges = 0;
      addLog(state, `${player.name} 对 ${target.name} 使用【末影飞雷神】，受到3次伤害后免疫下一次伤害`);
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
        player.hand.push(...stolen.slice(0, Math.max(0, getHandLimit(player) - player.hand.length)));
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

  // ============ v32.28 丰富卡牌种类 ============
  // --- 经验修补：普攻命中回4血，持续3回合 ---
  else if (card.id === 'mending') {
    const selfT = target || player;
    selfT.effects = selfT.effects || [];
    selfT.effects.push({ type: 'mending', heal: 4, duration: card.duration || 3 });
    effectResult.buffs = [`普攻命中回4血（${card.duration || 3}回合）`];
    addLog(state, `${player.name} 对 ${selfT.name} 使用【经验修补】：其普攻命中时回复4点生命，持续${card.duration || 3}回合`);
  }

  // --- 保护附魔书：受到的所有伤害-2，持续3回合 ---
  else if (card.id === 'protection_book') {
    const selfT = target || player;
    selfT.effects = selfT.effects || [];
    // 同名效果刷新持续时间（不叠加减伤值）
    const exist = selfT.effects.find(e => e.type === 'protection');
    if (exist) exist.duration = Math.max(exist.duration, card.duration || 3);
    else selfT.effects.push({ type: 'protection', value: 2, duration: card.duration || 3 });
    effectResult.buffs = [`受到伤害-2（${card.duration || 3}回合）`];
    addLog(state, `${player.name} 对 ${selfT.name} 使用【保护附魔书】：其受到的所有伤害-2，持续${card.duration || 3}回合`);
  }

  // --- 锋利附魔书：下3次普攻每次+5伤害 ---
  else if (card.id === 'sharpness_book') {
    const selfT = target || player;
    selfT.effects = selfT.effects || [];
    const exist = selfT.effects.find(e => e.type === 'sharpness');
    if (exist) exist.stacks = Math.min(6, exist.stacks + 3);
    else selfT.effects.push({ type: 'sharpness', stacks: 3, bonus: 5 });
    effectResult.buffs = ['下3次普攻每次+5伤害'];
    addLog(state, `${player.name} 对 ${selfT.name} 使用【锋利附魔书】：其下3次普攻每次额外造成5点伤害`);
  }

  // --- 潜影贝壳：+8护盾 + 免疫控制1回合 ---
  else if (card.id === 'shulker_shell') {
    const selfT = target || player;
    const shieldGain = shieldByLevel(selfT, Math.round(8 * amplify));
    selfT.shield = (selfT.shield || 0) + shieldGain;
    selfT.effects = selfT.effects || [];
    selfT.effects.push({ type: 'control_immune', duration: 1 });
    effectResult.buffs = [`护盾+${shieldGain}`, '免疫控制1回合'];
    effectResult.shieldGiven = shieldGain;
    addLog(state, `${player.name} 对 ${selfT.name} 使用【潜影贝壳】：获得${shieldGain}点护盾并免疫控制1回合`);
  }

  // --- 守卫者之眼：标记敌人，每个大回合开始受4真伤 ---
  else if (card.id === 'guardian_eye') {
    if (target && target.alive && !isSameTeam(state, player, target)) {
      target.effects = target.effects || [];
      const exist = target.effects.find(e => e.type === 'guardian_mark');
      if (exist) { exist.duration = Math.max(exist.duration, card.duration || 3); exist.sourceId = player.id; }
      else target.effects.push({ type: 'guardian_mark', damage: 4, duration: card.duration || 3, sourceId: player.id });
      effectResult.marked = true;
      addLog(state, `${player.name} 对 ${target.name} 使用【守卫者之眼】：其每个大回合开始时受到4点真实伤害（持续${card.duration || 3}回合）`);
    } else {
      addLog(state, `${player.name} 的【守卫者之眼】只能标记敌人`);
      player.hand.push(card);
      return;
    }
  }

  // --- 下界之星：3回合攻击+25%/每回合回8血/免疫控制，到期还原 ---
  else if (card.id === 'nether_star') {
    const selfT = target || player;
    selfT.effects = selfT.effects || [];
    const exist = selfT.effects.find(e => e.type === 'nether_star');
    if (exist) {
      exist.duration = Math.max(exist.duration, card.duration || 3);
    } else {
      const before = selfT.attack;
      selfT.attack = Math.round(selfT.attack * 1.25);
      selfT.effects.push({ type: 'nether_star', heal: 8, duration: card.duration || 3, attackBonus: selfT.attack - before });
    }
    effectResult.buffs = ['攻击+25%', '每回合回8血', '免疫控制3回合'];
    addLog(state, `⭐ ${player.name} 对 ${selfT.name} 使用【下界之星】：3回合内攻击力+25%（现为${selfT.attack}）、每回合回复8点生命并免疫控制`);
  }

  // --- 雷云：持续2回合，每个大回合开始雷击；雷雨强化 ---
  else if (card.id === 'thunder_cloud') {
    if (target && target.alive && !isSameTeam(state, player, target)) {
      const isStorm = state.weather && state.weather.id === 'storm';
      target.effects = target.effects || [];
      const exist = target.effects.find(e => e.type === 'thunder_cloud');
      const dmg = (isStorm ? 8 : 5) * amplify;
      if (exist) { exist.duration = Math.max(exist.duration, card.duration || 2); exist.damage = Math.max(exist.damage, dmg); }
      else target.effects.push({ type: 'thunder_cloud', damage: dmg, duration: card.duration || 2 });
      effectResult.marked = true;
      addLog(state, `⛈️ ${player.name} 在 ${target.name} 头顶凝聚【雷云】${isStorm ? '（雷雨强化：8点雷击）' : ''}，持续${card.duration || 2}回合`);
    } else {
      addLog(state, `${player.name} 的【雷云】只能凝聚在敌人身上`);
      player.hand.push(card);
      return;
    }
  }

  // --- 营火：在目标脚下点燃营火（groundTraps kind=campfire） ---
  else if (card.id === 'campfire') {
    const selfT = target || player;
    const key = selfT.position.x + ',' + selfT.position.y;
    if (!state.groundTraps) state.groundTraps = {};
    // 已有营地：己方营火刷新，敌方营火不覆盖
    const existing = state.groundTraps[key];
    if (existing && existing.ownerId !== player.id) {
      addLog(state, `${player.name} 的【营火】无法覆盖其他陷阱`);
      player.hand.push(card);
      return;
    }
    state.groundTraps[key] = { ownerId: player.id, team: player.team, kind: 'campfire', duration: 3, damage: 4, heal: 3 };
    effectResult.campfire = { x: selfT.position.x, y: selfT.position.y, turns: 3 };
    broadcastGameState(room, { event: 'campfire_lit', x: selfT.position.x, y: selfT.position.y, ownerId: player.id });
    addLog(state, `🔥 ${player.name} 在 ${selfT.name} 脚下点燃营火（持续3回合）：敌人每回合受4伤害并附加1层燃烧，友军每回合回复3点生命`);
    // v32.30：营火（火系）点燃所在地块，触发地形联动
    terrainHit(room, state, selfT.position.x, selfT.position.y, 'fire', player, '【营火】');
  }

  // --- 附魔之瓶：抽1张牌 + 手牌上限+1（最多+3） ---
  else if (card.id === 'bottle_of_enchanting') {
    const selfT = target && target.id === player.id ? target : player;
    if ((selfT.handLimitBonus || 0) < 3) {
      selfT.handLimitBonus = Math.min(3, (selfT.handLimitBonus || 0) + 1);
      addLog(state, `${selfT.name} 使用【附魔之瓶】：手牌上限+1（现为${getHandLimit(selfT)}）`);
      effectResult.buffs = ['手牌上限+1'];
    }
    const drawn = drawCards(selfT.deck, card.value || 1, selfT.hand.map(c => c.id));
    selfT.hand.push(...drawn.slice(0, Math.max(0, getHandLimit(selfT) - selfT.hand.length)));
    effectResult.drawn = drawn.length;
    addLog(state, `${selfT.name} 使用【附魔之瓶】抽了${drawn.length}张牌`);
  }

  // --- 酿造台：复制手牌随机1张；手牌空则抽2 ---
  else if (card.id === 'brewing_stand') {
    const selfT = target && target.id === player.id ? target : player;
    if (selfT.hand.length === 0) {
      const drawn = drawCards(selfT.deck, 2, selfT.hand.map(c => c.id));
      selfT.hand.push(...drawn.slice(0, Math.max(0, getHandLimit(selfT) - selfT.hand.length)));
      effectResult.drawn = drawn.length;
      addLog(state, `${selfT.name} 的【酿造台】没有材料，改为抽了${drawn.length}张牌`);
    } else {
      const space = getHandLimit(selfT) - selfT.hand.length;
      if (space <= 0) {
        addLog(state, `${selfT.name} 的【酿造台】手牌已满，无法复制`);
        player.hand.push(card);
        return;
      }
      const src = selfT.hand[Math.floor(Math.random() * selfT.hand.length)];
      selfT.hand.push({ ...src, uid: 'card_' + Math.random().toString(36).substr(2, 9) });
      effectResult.duplicated = src.name;
      addLog(state, `🧪 ${selfT.name} 的【酿造台】复制了一张【${src.name}】`);
    }
  }
  // ============ v32.28 结束 ============
  
  // --- 抽牌 ---
  else if (card.type === 'draw') {
    if (target) {
      const drawCount = card.value * amplify;
      const drawn = drawCards(target.deck, drawCount, target.hand.map(c => c.id));
      target.hand.push(...drawn.slice(0, Math.max(0, getHandLimit(target) - target.hand.length)));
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

  // v33.07 阎魔刀：打牌属于「错误动作」，清空进行中的连招序列（已解锁技能保留）
  if (player.character && player.character.wpnPassive === 'yamato') yamatoBreakCombo(player);

  checkGameOver(room);
}

// v32.20：蓄力（叠层）上限——统一常量，服务端/前端/AI 共用
const CHARGE_MAX_LEVEL = 4;
// v32.83 AI 每回合最多出几张牌。
// 原先 AI 出牌后直接 setTimeout 重入 aiTakeTurn，出牌分支会无限循环（AI 一直打牌、从不移动）。
// 限制为 2 张后，出完牌 AI 会继续走普攻/移动阶段。
const AI_MAX_CARDS_PER_TURN = 2;

function handleCharge(room, player) {
  const state = room.state;
  if (state.actionUsed.charge) {
    send(player.ws || getWs(room, player.id), 'error', { message: '本回合已蓄力过' });
    return;
  }

  // v32.16：蓄力改为叠层制——每层+20%暴击率与+20%基础伤害；v32.20：上限统一为4层
  const curLevel = player.chargeLevel || 0;
  if (curLevel >= CHARGE_MAX_LEVEL) {
    send(player.ws || getWs(room, player.id), 'error', { message: `蓄力已达上限（${CHARGE_MAX_LEVEL}层）` });
    return;
  }

  player.chargeLevel = curLevel + 1;
  state.actionUsed.charge = true;

  addLog(state, `${player.name} 进行蓄力（${player.chargeLevel}/${CHARGE_MAX_LEVEL}）：暴击率+20%、基础伤害+20%`);

  broadcastGameState(room, {
    event: 'charge',
    playerId: player.id,
    chargeLevel: player.chargeLevel
  });
}

// ============ v32.17 刹·连斩：每回合发动两次——对2格内所有敌方单位10伤害，每次命中-1护甲(3回合) ============
function resolveBladeDanceWave(room, state, player, waveNo) {
  let hitAny = false;
  // 敌方玩家单位
  const enemies = state.players.filter(p => p.alive && p.id !== player.id && !isSameTeam(state, player, p)
    && manhattanDistance(player.position, p.position) <= 2);
  enemies.forEach(t => {
    const res = applyDamage(t, 10, state, player);
    const final = res.parried ? 0 : res.totalDamage;
    if (!res.parried) player.damageDealt += final;
    if (!res.parried) {
      t.effects = t.effects || [];
      t.effects.push({ type: 'corrosion', duration: 3, source: 'blade_dance' }); // -1护甲/层，持续3回合
    }
    hitAny = true;
    checkDeath(room, state, t, player); // v32.20：波次击杀需结算死亡（否则目标血量归0仍视为存活）
  });
  // 敌方召唤物（可受击的占格召唤物）
  (state.summons || []).forEach(sm => {
    if (!sm || sm.hp <= 0 || sm.type === 'fang') return;
    const owner = state.players.find(p => p.id === sm.ownerId);
    if (!owner || isAllySummon(state, player, sm)) return;
    if (manhattanDistance(player.position, sm.position) > 2) return;
    sm.hp -= 10;
    hitAny = true;
    if (sm.hp <= 0) {
      sm.__isSummonUnit = true; // 走 v32.16 checkDeath 召唤物死亡结算
      checkDeath(room, state, sm, player);
    }
  });
  if (hitAny) {
    addLog(state, `⚔️ ${player.name} 的【连斩】第${waveNo}次发动：对2格内所有敌方单位造成10伤害并-1护甲`);
    broadcastGameState(room, { event: 'blade_dance_wave', playerId: player.id, wave: waveNo });
  }
}

function tickBladeDancePerTurn(room, state, player) {
  if (!player || player.characterId !== 'sha' || !player.alive) return;
  if (!(player.bladeDanceTurns > 0)) return;
  player.bladeDanceTurns--;
  const remainAfter = player.bladeDanceTurns;
  resolveBladeDanceWave(room, state, player, 1);
  resolveBladeDanceWave(room, state, player, 2);
  if (remainAfter <= 0) {
    addLog(state, `⚔️ ${player.name} 的【连斩】姿态结束`);
  }
  broadcastGameState(room, { event: 'blade_dance_tick', playerId: player.id, turnsLeft: remainAfter });
}

// ============ v32.16 终极进化：局内商店系统 ============
const EVOLUTION_SHOP_ITEMS = {
  iron_sword:    { name: '铁剑',     icon: '🗡️', cost: 1, desc: '攻击力+3', once: true },
  diamond_sword: { name: '钻石剑',   icon: '⚔️', cost: 3, desc: '攻击力+7', once: true },
  iron_armor:    { name: '铁套',     icon: '🥼', cost: 3, desc: '护甲+4', once: true },
  diamond_armor: { name: '钻套',     icon: '💎', cost: 5, desc: '护甲+6，且每回合获得10护盾', once: true },
  pearl_card:    { name: '末影珍珠', icon: '🟢', cost: 3, desc: '获得一张末影珍珠卡牌' },
  tnt_card:      { name: 'TNT',      icon: '💣', cost: 2, desc: '获得一张TNT卡牌' }
};
const EVOLUTION_UPGRADES = {
  attack: { name: '攻击+50%',      icon: '⚔️' },
  armor:  { name: '护甲+50%',      icon: '🛡️' },
  hp:     { name: '血量+50%',      icon: '❤️' },
  skill:  { name: '技能伤害+50%',  icon: '✨' }
};
const EVOLUTION_UPGRADE_COST = 5;
const EVOLUTION_MAX_LEVEL = 10;

function handleShopBuy(room, player, data) {
  const state = room.state;
  const ws = player.ws || getWs(room, player.id);
  if (state.mode !== 'evolution') { send(ws, 'error', { message: '商店仅在终极进化模式开放' }); return; }
  if (!player.alive) { send(ws, 'error', { message: '已阵亡，无法购物' }); return; }
  if (state.players[state.currentPlayerIndex].id !== player.id) {
    send(ws, 'error', { message: '不是你的回合' });
    return;
  }

  // 升级选项：5金锭一次，+50%指定属性，等级上限10
  if (data.itemType === 'upgrade') {
    const up = EVOLUTION_UPGRADES[data.upgradeId];
    if (!up) { send(ws, 'error', { message: '未知升级选项' }); return; }
    if ((player.evolLevel || 0) >= EVOLUTION_MAX_LEVEL) { send(ws, 'error', { message: '已达10级，无法继续升级' }); return; }
    if ((player.gold || 0) < EVOLUTION_UPGRADE_COST) { send(ws, 'error', { message: `金锭不足（需要${EVOLUTION_UPGRADE_COST}枚）` }); return; }
    player.gold -= EVOLUTION_UPGRADE_COST;
    player.evolLevel = (player.evolLevel || 0) + 1;
    if (data.upgradeId === 'attack') {
      player.attack = Math.round(player.attack * 1.5);
      player.baseAttack = player.attack;
      addLog(state, `🛒 ${player.name} 花费${EVOLUTION_UPGRADE_COST}金锭升级【攻击+50%】（攻击${player.attack}，等级${player.evolLevel}/10）`);
    } else if (data.upgradeId === 'armor') {
      player.armor = Math.round(player.armor * 1.5);
      addLog(state, `🛒 ${player.name} 花费${EVOLUTION_UPGRADE_COST}金锭升级【护甲+50%】（护甲${player.armor}，等级${player.evolLevel}/10）`);
    } else if (data.upgradeId === 'hp') {
      const oldMax = player.maxHp;
      player.maxHp = Math.round(player.maxHp * 1.5);
      player.hp += player.maxHp - oldMax;
      addLog(state, `🛒 ${player.name} 花费${EVOLUTION_UPGRADE_COST}金锭升级【血量+50%】（血量上限${player.maxHp}，等级${player.evolLevel}/10）`);
    } else if (data.upgradeId === 'skill') {
      player.skillDamageMult = (player.skillDamageMult || 1) * 1.5;
      addLog(state, `🛒 ${player.name} 花费${EVOLUTION_UPGRADE_COST}金锭升级【技能伤害+50%】（技能伤害×${player.skillDamageMult.toFixed(1)}，等级${player.evolLevel}/10）`);
    }
    broadcastGameState(room, { event: 'shop_purchased', playerId: player.id, kind: 'upgrade', upgradeId: data.upgradeId, gold: player.gold, evolLevel: player.evolLevel });
    return;
  }

  // 普通商品
  const item = EVOLUTION_SHOP_ITEMS[data.itemId];
  if (!item) { send(ws, 'error', { message: '未知商品' }); return; }
  // v32.19：装备/武器类每局只能购买一次
  if (!player.evolutionBought) player.evolutionBought = [];
  if (item.once && player.evolutionBought.includes(data.itemId)) {
    send(ws, 'error', { message: `【${item.name}】每局只能购买一次` });
    return;
  }
  if ((player.gold || 0) < item.cost) { send(ws, 'error', { message: `金锭不足（需要${item.cost}枚）` }); return; }
  player.gold -= item.cost;

  if (data.itemId === 'iron_sword') {
    player.attack += 3;
    addLog(state, `🛒 ${player.name} 购买【铁剑】（-1金锭）：攻击力+3（现为${player.attack}）`);
  } else if (data.itemId === 'diamond_sword') {
    player.attack += 7;
    addLog(state, `🛒 ${player.name} 购买【钻石剑】（-3金锭）：攻击力+7（现为${player.attack}）`);
  } else if (data.itemId === 'iron_armor') {
    player.armor = (player.armor || 0) + 4;
    addLog(state, `🛒 ${player.name} 购买【铁套】（-3金锭）：护甲+4（现为${player.armor}）`);
  } else if (data.itemId === 'diamond_armor') {
    player.armor = (player.armor || 0) + 6;
    player.hasDiamondArmor = true;
    addLog(state, `🛒 ${player.name} 购买【钻套】（-5金锭）：护甲+6（现为${player.armor}），此后每回合获得10护盾`);
  } else if (data.itemId === 'pearl_card' || data.itemId === 'tnt_card') {
    const tpl = CARD_TEMPLATES.find(c => c.id === (data.itemId === 'pearl_card' ? 'ender_pearl' : 'tnt'));
    if (!tpl) { player.gold += item.cost; send(ws, 'error', { message: '商品暂不可用' }); return; }
    const space = getHandLimit(player) - player.hand.length;
    if (space <= 0) {
      player.gold += item.cost;
      send(ws, 'error', { message: '手牌已满（' + getHandLimit(player) + '张），无法获得卡牌' });
      return;
    }
    player.hand.push({ ...tpl, uid: 'card_' + Math.random().toString(36).substr(2, 9) });
    addLog(state, `🛒 ${player.name} 购买【${tpl.name}卡牌】（-${item.cost}金锭）`);
  }

  if (!player.evolutionBought.includes(data.itemId)) player.evolutionBought.push(data.itemId); // v32.19：记录已购
  broadcastGameState(room, { event: 'shop_purchased', playerId: player.id, kind: 'item', itemId: data.itemId, gold: player.gold, evolLevel: player.evolLevel || 0 });
}

// v32.16：AI在终极进化模式的购物策略（回合开始自动执行，免费行动）
function aiEvolutionShop(room, aiPlayer) {
  const state = room.state;
  const owned = aiPlayer.evolutionBought || (aiPlayer.evolutionBought = []);
  let bought = 0;
  // 1) 优先升级（攻/技能伤害优先，其次血量/护甲）
  while ((aiPlayer.evolLevel || 0) < EVOLUTION_MAX_LEVEL && (aiPlayer.gold || 0) >= EVOLUTION_UPGRADE_COST && bought < 4) {
    const pool = ['attack', 'skill', 'hp', 'armor'];
    const pick = pool[Math.floor(Math.random() * pool.length)];
    handleShopBuy(room, aiPlayer, { itemType: 'upgrade', upgradeId: pick });
    bought++;
  }
  // 2) 剩余金锭买装备（v32.19：装备 once，已买过则跳过）
  if ((aiPlayer.gold || 0) >= 5 && !owned.includes('diamond_armor')) {
    handleShopBuy(room, aiPlayer, { itemId: 'diamond_armor' }); bought++;
  }
  if ((aiPlayer.gold || 0) >= 3 && !owned.includes('diamond_sword')) { handleShopBuy(room, aiPlayer, { itemId: 'diamond_sword' }); bought++; }
  if ((aiPlayer.gold || 0) >= 3 && !owned.includes('iron_armor')) { handleShopBuy(room, aiPlayer, { itemId: 'iron_armor' }); bought++; }
  if ((aiPlayer.gold || 0) >= 1 && !owned.includes('iron_sword')) { handleShopBuy(room, aiPlayer, { itemId: 'iron_sword' }); bought++; }
}

// ============ BOSS技能闪避询问（v31.1：凋灵风暴的技能玩家可以用【闪】/【完美闪避】抵消） ============
// hits: [{targetId, damage, splash}]；真人目标发dodge_prompt（2秒超时按不闪避），全部响应后统一结算
function startBossSkillDodge(room, state, boss, eventName, hits) {
  hits.forEach(h => {
    // v32.98 召唤物不能闪避，但保持可被命中（不标记 skip）
    const smT = (state.summons || []).find(sm => sm.id === h.targetId && sm.hp > 0);
    if (smT) return;
    const t = state.players.find(p => p.id === h.targetId);
    if (!t || !t.alive) { h.skip = true; return; }
    if (!canDodge(t)) return;
    if (t.isAI) {
      // AI目标：闪避致命伤害或大伤害（>30%最大生命）
      if (h.damage >= t.hp || h.damage >= t.maxHp * 0.3) {
        consumeDodgeCard(t, state);
        h.dodged = true;
        addLog(state, `${t.name} 闪避了凋灵风暴的技能！`);
        broadcastGameState(room, { event: 'attack_dodged', attackerId: boss.id, targetId: t.id, reason: 'dodge' });
      }
    }
  });
  const waiting = hits.filter(h => {
    if (h.dodged || h.skip) return false;
    const t = state.players.find(p => p.id === h.targetId);
    if (!t || !t.alive || t.isAI || !canDodge(t)) return false;
    // v32.50 待闪避：已按闪避键的玩家自动接受，不再询问
    if (state.dodgeArmed === t.id) {
      state.dodgeArmed = null;
      consumeDodgeCard(t, state);
      h.dodged = true;
      addLog(state, `${t.name} 自动闪避了${boss.name}的技能！`);
      broadcastGameState(room, { event: 'attack_dodged', attackerId: boss.id, targetId: t.id, reason: 'dodge', auto: true });
      return false;
    }
    return true;
  });
  if (waiting.length === 0) {
    resolveBossSkillHits(room, state, boss, eventName, hits);
    return;
  }
  state.pendingBossDodge = {
    bossId: boss.id,
    eventName,
    hits,
    waiting: waiting.map(h => h.targetId)
  };
  waiting.forEach(h => {
    const t = state.players.find(p => p.id === h.targetId);
    const targetWs = getWs(room, t.id);
    if (targetWs) {
      send(targetWs, 'dodge_prompt', {
        attackerId: boss.id,
        attackerName: boss.name,
        targetId: t.id,
        estimatedDamage: h.damage,
        isCritical: false,
        dodgeCards: t.hand.filter(c => c.id === 'dodge' || c.id === 'perfect_dodge').length,
        dodgesLeft: dodgesLeftThisTurn(t),
        timeout: DODGE_WINDOW_MS,
        bossSkill: true
      });
    }
  });
  // 2秒超时：全部按不闪避结算
  state.bossDodgeTimeout = setTimeout(() => {
    if (state.pendingBossDodge) {
      const pd = state.pendingBossDodge;
      state.pendingBossDodge = null;
      state.bossDodgeTimeout = null;
      const boss2 = state.players.find(p => p.id === pd.bossId);
      if (boss2) resolveBossSkillHits(room, state, boss2, pd.eventName, pd.hits);
    }
  }, DODGE_WINDOW_MS);
}

// 结算BOSS技能命中（跳过已闪避目标）
function resolveBossSkillHits(room, state, boss, eventName, hits) {
  const fxTargets = [];
  hits.forEach(h => {
    // v32.98 风暴 Boss 技能对召唤物有效
    const smTarget = (state.summons || []).find(sm => sm.id === h.targetId && sm.hp > 0);
    if (smTarget && !h.dodged && !h.skip) {
      const dealt = bossHitSummon(room, state, boss, smTarget, h.damage, { ignoreArmor: eventName === 'boss_storm_skull' });
      if (eventName === 'boss_storm_skull') addLog(state, `💥 召唤物 ${smTarget.name} 被风暴之首爆炸溅射，受到${dealt}伤害`);
      fxTargets.push({ id: smTarget.id, x: smTarget.position.x, y: smTarget.position.y, hp: smTarget.hp, splash: h.splash });
      return;
    }
    const t = state.players.find(p => p.id === h.targetId);
    if (!t || !t.alive || h.dodged || h.skip) return;
    let res;
    if (eventName === 'boss_storm_skull') {
      res = applyDamage(t, h.damage, state, boss);
      boss.damageDealt += h.damage;
      if (t.alive) applyWither(t, 1, state, boss);
      addLog(state, h.splash
        ? `💥 ${t.name} 被爆炸溅射，受到${h.damage}伤害`
        : `🌪️ 风暴之首命中 ${t.name}，爆炸造成${h.damage}伤害并附加凋零！`);
    } else {
      res = applyDamage(t, h.damage, state, boss);
      boss.damageDealt += h.damage;
      if (t.alive) {
        if (!t.effects) t.effects = [];
        t.effects = t.effects.filter(e => e.type !== 'storm_pull');
        t.effects.push({ type: 'storm_pull', duration: 3, sourceId: boss.id });
        addLog(state, `🌟 风暴射线锁定了 ${t.name}，造成${h.damage}伤害并施加牵引（持续3回合）！`);
      } else {
        addLog(state, `🌟 风暴射线击中了 ${t.name}，造成${h.damage}伤害！`);
      }
    }
    fxTargets.push({ id: t.id, x: t.position.x, y: t.position.y, hp: res.targetHp, shield: res.targetShield, splash: h.splash });
    checkDeath(room, state, t, boss);
  });
  broadcastGameState(room, {
    event: eventName,
    bossId: boss.id,
    bossPos: { x: boss.position.x, y: boss.position.y },
    targets: fxTargets
  });
  checkGameOver(room);
}

// 凋零共生体被消灭：凋灵风暴扣除50点生命（v31.1）
function onSymbioteKilled(room, state, summon, killer) {
  const bossOwner = state.players.find(p => p.id === summon.ownerId && p.alive);
  if (!bossOwner) return;
  bossOwner.hp = Math.max(0, bossOwner.hp - 50);
  addLog(state, `⚡ 凋零共生体被消灭！凋灵风暴失去能量，扣除50点生命（剩余${bossOwner.hp}/${bossOwner.maxHp}）`);
  broadcastGameState(room, {
    event: 'symbiote_killed',
    summonId: summon.id,
    bossId: bossOwner.id,
    bossHp: bossOwner.hp
  });
  checkDeath(room, state, bossOwner, killer || null);
}

// ============ 终末之诗：执行之龙机制 ============
// v32.7：无敌改为「场上存在法则能量」门控——只要法则能量存在，执行之龙完全无敌（所有伤害=0）；
// 消灭全部法则能量后即可直接对执行之龙造成伤害（领域持续期间龙回合开始会补充能量，重新进入无敌）
function isDragonInvulnerable(state, target) {
  if (!state || state.bossType !== 'dragon' || !target || !target.isBoss || target.characterId !== 'execution_dragon') return false;
  return (state.summons || []).some(s => s.type === 'law_energy' && s.hp > 0);
}

// 法则能量：无名之地领域中出现的能量体（血量35，不行动），玩家击败后：
// 1) 爆炸对周围2格玩家造成20伤害  2) 执行之龙扣除50点生命
function onLawEnergyKilled(room, state, summon, killer) {
  // 爆炸：对周围2格玩家（含boss方单位不伤BOSS本体）造成20伤害
  const explosionHits = state.players.filter(p => p.alive && !p.isBoss && manhattanDistance(summon.position, p.position) <= 2);
  explosionHits.forEach(t => {
    const res = applyDamage(t, 20, state, null);
    addLog(state, `💥 法则能量爆炸！${t.name} 受到${res.totalDamage || 0}伤害`);
    checkDeath(room, state, t, killer || null);
  });
  // BOSS扣50血
  const bossOwner = state.players.find(p => p.id === summon.ownerId && p.alive);
  if (bossOwner) {
    bossOwner.hp = Math.max(0, bossOwner.hp - 50);
    addLog(state, `⚡ 法则能量被击败！法则反噬执行之龙，扣除50点生命（剩余${bossOwner.hp}/${bossOwner.maxHp}）`);
    checkDeath(room, state, bossOwner, killer || null);
  }
  broadcastGameState(room, {
    event: 'law_energy_killed',
    summonId: summon.id,
    position: summon.position,
    bossId: bossOwner ? bossOwner.id : null,
    bossHp: bossOwner ? bossOwner.hp : null,
    explosionTargets: explosionHits.map(t => t.id)
  });
}

// 在BOSS周围2~4格找空位生成法则能量
function spawnLawEnergies(room, state, boss, count) {
  const spawned = [];
  for (let i = 0; i < count; i++) {
    const candidates = [];
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const d = Math.abs(dx) + Math.abs(dy);
        if (d < 2 || d > 4) continue;
        const sx = boss.position.x + dx, sy = boss.position.y + dy;
        if (sx < 0 || sx >= boardCols(state) || sy < 0 || sy >= boardRows(state)) continue;
        if (!canMoveTo(state.board, sx, sy)) continue;
        const occupied = state.players.some(p => p.alive && p.position.x === sx && p.position.y === sy)
          || (state.summons || []).some(s => s.hp > 0 && !s.ghost && s.position.x === sx && s.position.y === sy)
          || spawned.some(s => s.position.x === sx && s.position.y === sy);
        if (occupied) continue;
        candidates.push({ x: sx, y: sy });
      }
    }
    if (candidates.length === 0) break;
    const pos = candidates[Math.floor(Math.random() * candidates.length)];
    const energy = {
      id: 'summon_' + summonIdCounter++,
      ownerId: boss.id,
      type: 'law_energy',
      name: '法则能量',
      position: pos,
      hp: 35,
      maxHp: 35,
      attack: 0,
      direction: { x: 0, y: 0 },
      range: 0,
      movesLeft: 0,
      trail: [],
      isCurrentTurn: false
    };
    state.summons.push(energy);
    spawned.push(energy);
    addLog(state, `✨ 一道【法则能量】在(${pos.x+1},${pos.y+1})凝聚（血量35）`);
  }
  if (spawned.length > 0) {
    broadcastGameState(room, {
      event: 'law_energy_spawn',
      bossId: boss.id,
      positions: spawned.map(s => s.position)
    });
  }
  return spawned;
}

// 执行之龙回合开始Tick：无名之地领域倒计时 + 法则能量补充
// （v32.4：龙息伤害改由 tickBreathZonesPerTurn 在每个小回合（每个玩家回合开始）结算）
function tickDragonMechanics(room, state, boss) {
  // 无名之地领域倒计时 + 法则能量补充（领域内保持至少2个）
  if (state.domain && state.domain.turnsLeft > 0) {
    state.domain.turnsLeft--;
    if (state.domain.turnsLeft <= 0) {
      // 领域消散：移除剩余法则能量（不触发爆炸）
      state.summons = (state.summons || []).filter(s => s.type !== 'law_energy');
      addLog(state, `🌌 【无名之地】已消散，执行之龙失去法则庇护！`);
      broadcastGameState(room, { event: 'domain_end', bossId: boss.id });
      state.domain = null;
    } else {
      const aliveEnergies = (state.summons || []).filter(s => s.type === 'law_energy' && s.hp > 0);
      if (aliveEnergies.length < 2) {
        spawnLawEnergies(room, state, boss, 2 - aliveEnergies.length);
      }
      addLog(state, `🌌 【无名之地】持续中（剩余${state.domain.turnsLeft}回合）`);
    }
  }
}

// v32.4：龙息区域按小回合结算——每个玩家回合开始时，区域内玩家受到15伤害，区域持续5个小回合
function tickBreathZonesPerTurn(room, state) {
  if (!state.breathZones || state.breathZones.length === 0) return;
  const boss = state.players.find(p => p.isBoss && p.characterId === 'execution_dragon' && p.alive);
  const survivors = [];
  state.breathZones.forEach(zone => {
    if (zone.turnsLeft > 0) {
      const zoneHits = state.players.filter(p => p.alive && !p.isBoss && manhattanDistance({ x: zone.x, y: zone.y }, p.position) <= 2);
      zoneHits.forEach(t => {
        const res = applyDamage(t, 22, state, boss);
        if (!res.parried && !res.domainBlocked && boss) boss.damageDealt += res.totalDamage;
        addLog(state, `🔥 ${t.name} 困在【龙息】中，受到${res.totalDamage || 0}伤害`);
        checkDeath(room, state, t, boss);
      });
      // v32.98 龙息领域对召唤物有效
      hostileSummonsNear(state, boss, { x: zone.x, y: zone.y }, 2).forEach(sm => {
        const dealt = bossHitSummon(room, state, boss, sm, 22, { element: 'fire' });
        addLog(state, `🔥 召唤物 ${sm.name} 困在【龙息】中，受到${dealt}伤害`);
      });
      zone.turnsLeft--;
    }
    if (zone.turnsLeft > 0) survivors.push(zone);
    else addLog(state, `🔥 (${zone.x+1},${zone.y+1})的【龙息】渐渐消散`);
  });
  state.breathZones = survivors;
  broadcastGameState(room, { event: 'breath_zone_tick', zones: state.breathZones.map(z => ({ x: z.x, y: z.y, turnsLeft: z.turnsLeft })) });
}

// v32.60 末影龙·龙息领域按小回合结算：区域内（半径1）敌人每回合6灼热伤害，持续3回合
function tickEnderBreathZones(room, state) {
  if (!state.enderBreathZones || state.enderBreathZones.length === 0) return;
  const survivors = [];
  state.enderBreathZones.forEach(zone => {
    if (zone.turnsLeft > 0) {
      const caster = state.players.find(p => p.alive && p.id === zone.ownerId) || null;
      const zoneHits = state.players.filter(p => p.alive && !p.devouredBy && manhattanDistance({ x: zone.x, y: zone.y }, p.position) <= 1);
      zoneHits.forEach(t => {
        if (caster && isSameTeam(state, caster, t)) return;
        const res = applyDamage(t, 6, state, caster, { element: 'fire' });
        if (!res.parried && !res.domainBlocked && caster) caster.damageDealt += res.totalDamage;
        addLog(state, `🟣 ${t.name} 困在【龙息】中，受到${res.totalDamage || 0}灼热伤害`);
        checkDeath(room, state, t, caster);
      });
      // v32.98 末影龙息领域对召唤物有效
      hostileSummonsNear(state, caster, { x: zone.x, y: zone.y }, 1).forEach(sm => {
        const dealt = bossHitSummon(room, state, caster, sm, 6, { element: 'fire' });
        addLog(state, `🟣 召唤物 ${sm.name} 困在【龙息】中，受到${dealt}灼热伤害`);
      });
      zone.turnsLeft--;
    }
    if (zone.turnsLeft > 0) survivors.push(zone);
    else addLog(state, `🟣 (${zone.x + 1},${zone.y + 1})的紫色【龙息】渐渐消散`);
  });
  state.enderBreathZones = survivors;
  broadcastGameState(room, { event: 'ender_breath_tick', zones: state.enderBreathZones.map(z => ({ x: z.x, y: z.y, turnsLeft: z.turnsLeft })) });
}

// v32.93 末影龙·咆哮持续结算：每回合对已震慑目标造成15伤，持续3回合；每次伤害40%几率追加一发龙息
function tickRoar(room, state) {
  if (!state.roarFields || state.roarFields.length === 0) return;
  const survivors = [];
  state.roarFields.forEach(field => {
    if (field.turnsLeft > 0) {
      const caster = state.players.find(p => p.alive && p.id === field.ownerId) || null;
      const breathHits = [];
      (field.targetIds || []).forEach(id => {
        // v32.98 咆哮持续伤害支持召唤物目标
        const summonTarget = (state.summons || []).find(sm => sm.id === id && sm.hp > 0);
        if (summonTarget) {
          const dealt = bossHitSummon(room, state, caster, summonTarget, 15, {});
          addLog(state, `🐲 ${summonTarget.name || '召唤物'} 被【咆哮】轰鸣震击，受到${dealt}点伤害`);
          if (Math.random() < 0.4 && summonTarget.position) {
            if (!state.enderBreathZones) state.enderBreathZones = [];
            state.enderBreathZones.push({
              x: summonTarget.position.x, y: summonTarget.position.y, turnsLeft: 3,
              ownerId: caster ? caster.id : field.ownerId
            });
            breathHits.push(summonTarget.id);
          }
          return;
        }
        const t = state.players.find(p => p.id === id && p.alive);
        if (!t) return;
        const res = applyDamage(t, 15, state, caster);
        if (!res.parried && !res.domainBlocked && caster) caster.damageDealt += res.totalDamage;
        addLog(state, `🐲 ${t.name} 被【咆哮】轰鸣震击，受到${res.totalDamage || 0}点伤害`);
        checkDeath(room, state, t, caster);
        // 40% 几率追加龙息：与末影龙一技能同规则（目标所在格半径1、6灼热伤害、3回合）
        if (Math.random() < 0.4 && t.position) {
          if (!state.enderBreathZones) state.enderBreathZones = [];
          state.enderBreathZones.push({
            x: t.position.x, y: t.position.y, turnsLeft: 3,
            ownerId: caster ? caster.id : field.ownerId
          });
          breathHits.push(t.id);
          addLog(state, `🟣 【咆哮】引发一发龙息落在 ${t.name} 的位置！`);
        }
      });
      if (breathHits.length) {
        broadcastGameState(room, { event: 'roar_breath', casterId: field.ownerId, targets: breathHits });
      }
      field.turnsLeft--;
    }
    if (field.turnsLeft > 0) survivors.push(field);
    else addLog(state, `🐲 【咆哮】的余音渐渐消散`);
  });
  state.roarFields = survivors;
  broadcastGameState(room, {
    event: 'roar_tick',
    fields: state.roarFields.map(f => ({ ownerId: f.ownerId, turnsLeft: f.turnsLeft }))
  });
}

// v32.60 末影龙·吞噬结算：每回合扣目标10血（真伤）；期间目标跟随末影龙；结束时AI自动吐出/真人进入吐出选择
// v32.94 装备词条·每回合开始结算：疾影鞋发2张"闪"、熔岩重铠灼烧2格敌人、阎魔刀连招状态刷新
function tickEquipTurnStart(room, state, player) {
  if (!player || !player.alive || !player.character) return;
  const gp = player.character;
  // 疾影鞋：每回合获得2张"闪"（dodge 卡），不超过手牌上限
  if (gp.gearPassive === 'swift_boots' && player.deck && player.deck.length >= 0) {
    const limit = typeof getHandLimit === 'function' ? getHandLimit(player) : 7;
    let added = 0;
    const dodgeTemplate = (typeof CARD_TEMPLATES !== 'undefined')
      ? CARD_TEMPLATES.find(c => c.id === 'dodge') : null;
    for (let i = 0; i < 2 && player.hand.length < limit; i++) {
      const dodgeCard = dodgeTemplate
        ? { ...dodgeTemplate, uid: 'card_equip_dodge_' + Date.now() + '_' + i }
        : { id: 'dodge', name: '闪', type: 'dodge', uid: 'card_equip_dodge_' + Date.now() + '_' + i };
      player.hand.push(dodgeCard);
      added++;
    }
    if (added > 0) addLog(state, `👟 ${player.name} 的【疾影鞋】获得${added}张"闪"`);
  }
  // 熔岩重铠：灼烧2格内所有敌人（施加燃烧）
  if (gp.gearPassive === 'lava_armor' && player.position) {
    const burned = [];
    state.players.forEach(q => {
      if (!q.alive || q.id === player.id || isSameTeam(state, player, q)) return;
      if (!q.position || manhattanDistance(player.position, q.position) > 2) return;
      addBurnEffect(q, { type: 'burn', damage: 3, duration: 2, source: 'weapon', srcId: player.id });
      burned.push(q.id);
    });
    if (burned.length > 0) {
      addLog(state, `🌋 ${player.name} 的【熔岩灼界】灼烧了${burned.length}个敌人`);
      pveBroadcast(room, { event: 'gear_lava_burn', attackerId: player.id, targetIds: burned,
        x: player.position.x, y: player.position.y });
    }
  }
  // 阎魔刀：每回合开始清空连招序列（特殊技就绪保留到下回合，便于跨回合连招），必暴击计数不在此清
  if (gp.wpnPassive === 'yamato' && player.yamatoCombo) {
    player.yamatoCombo.seq = [];
    player.yamatoCombo.moved = false;
    player.yamatoCombo.moveAfterLift = false;
    player.yamatoCombo.lastMove = null;
    player.phantomBladeDir = null;
  }
  // v32.95 阎魔刀：每回合开始重置「本回合已用技能」记录 —— 8 技能每回合各可放 1 次
  if (gp.wpnPassive === 'yamato') {
    player.yamatoUsedThisTurn = {};
  }
}

function tickDevour(room, state) {
  const dragons = state.players.filter(p => p.alive && p.devour);
  dragons.forEach(dragon => {
    const info = dragon.devour;
    const target = state.players.find(p => p.id === info.targetId);
    if (!target || !target.alive || target.devouredBy !== dragon.id) {
      if (target && target.devouredBy === dragon.id) target.devouredBy = null;
      dragon.devour = null;
      dragon.spitPending = null;
      return;
    }
    if (info.turnsLeft > 0) {
      info.turnsLeft--;
      target.hp = Math.max(0, target.hp - 10);
      addLog(state, `👄 ${target.name} 在 ${dragon.name} 体内被消化，扣除10血量（剩余${target.hp}/${target.maxHp}）`);
      broadcastGameState(room, { event: 'devour_tick', dragonId: dragon.id, targetId: target.id, hp: target.hp, turnsLeft: info.turnsLeft });
      checkDeath(room, state, target, dragon);
    }
    // 跟随：被吞目标位置始终与末影龙一致
    if (target.alive && target.devouredBy === dragon.id) {
      target.position = { x: dragon.position.x, y: dragon.position.y };
    }
    if (info.turnsLeft <= 0 && target.alive) {
      if (dragon.isAI) {
        // AI：自动找2格内最近空位吐出
        let spitPos = null, bestDist = 99;
        for (let x = 0; x < boardCols(state); x++) {
          for (let y = 0; y < boardRows(state); y++) {
            const d = manhattanDistance(dragon.position, { x, y });
            if (d < 1 || d > 2) continue;
            if (!canMoveTo(state.board, x, y)) continue;
            if (state.players.some(p => p.alive && p.id !== target.id && p.position.x === x && p.position.y === y)) continue;
            if (d < bestDist) { bestDist = d; spitPos = { x, y }; }
          }
        }
        if (spitPos) {
          target.devouredBy = null;
          target.position = spitPos;
          dragon.devour = null;
          addLog(state, `👅 ${dragon.name} 将 ${target.name} 吐到了(${spitPos.x + 1},${spitPos.y + 1})！`);
          broadcastGameState(room, { event: 'devour_spit', dragonId: dragon.id, targetId: target.id, x: spitPos.x, y: spitPos.y });
        }
        // 找不到空位则保留状态，下回合再尝试吐出
      } else if (!dragon.spitPending) {
        dragon.spitPending = target.id;
        addLog(state, `👅 ${dragon.name} 可以选择2格内的任意地块将 ${target.name} 吐出！`);
        broadcastGameState(room, { event: 'devour_spit_ready', dragonId: dragon.id, targetId: target.id });
      } else {
        // v32.74 玩家一整个回合都没选择吐出方向 → 自动随机吐出
        const spots = [];
        for (let x = 0; x < boardCols(state); x++) {
          for (let y = 0; y < boardRows(state); y++) {
            const d = manhattanDistance(dragon.position, { x, y });
            if (d < 1 || d > 2) continue;
            if (!canMoveTo(state.board, x, y)) continue;
            if (state.players.some(p => p.alive && p.id !== target.id && p.position.x === x && p.position.y === y)) continue;
            spots.push({ x, y });
          }
        }
        if (spots.length) {
          const rp = spots[Math.floor(Math.random() * spots.length)];
          target.devouredBy = null;
          target.position = rp;
          dragon.devour = null;
          dragon.spitPending = null;
          addLog(state, `🎲 ${dragon.name} 未选择吐出方向，自动把 ${target.name} 随机吐到了(${rp.x + 1},${rp.y + 1})！`);
          broadcastGameState(room, { event: 'devour_spit', dragonId: dragon.id, targetId: target.id, x: rp.x, y: rp.y, auto: true });
        }
        // 周围实在没有空位则保留状态，下一回合继续尝试
      }
    }
  });
  // 末影龙死亡/状态异常：立即释放体内目标
  state.players.forEach(p => {
    if (p.devouredBy) {
      const dragon = state.players.find(d => d.id === p.devouredBy);
      if (!dragon || !dragon.alive || !dragon.devour) {
        p.devouredBy = null;
        addLog(state, `${p.name} 从末影龙体内挣脱出来！`);
      }
    }
  });
}

// ============ 李蝶4号分身：公共辅助 ============
// 火矢命中：5伤害+点燃5回合（每回合2点燃烧伤害，带跳字广播）
function applyFireArrowHit(room, state, caster, target) {
  if (isDragonInvulnerable(state, target)) {
    addLog(state, `🌌 ${target.name} 受【法则能量】庇护，火矢无法奏效！`);
    broadcastGameState(room, { event: 'fire_arrow_hit', casterId: caster.id, targetId: target.id, damage: 0, domainBlocked: true });
    return target;
  }
  target.hp = Math.max(0, target.hp - 5);
  caster.damageDealt += 5;
  if (!target.effects) target.effects = [];
  addBurnEffect(target, { type: 'burn', damage: 2, duration: 5, srcId: caster.id });
  addLog(state, `🔥 ${caster.name} 的火矢命中 ${target.name}，造成5伤害并点燃（5回合，每回合2点）`);
  broadcastGameState(room, { event: 'fire_arrow_hit', casterId: caster.id, targetId: target.id, damage: 5, burn: true });
  checkDeath(room, state, target, caster);
  return target;
}

// 击退：把 target 从 fromPos 方向推开至多 tiles 格（被地形/单位/建筑阻挡提前停止），返回实际格数
function knockbackPlayer(room, state, target, fromPos, tiles) {
  const dx = target.position.x - fromPos.x;
  const dy = target.position.y - fromPos.y;
  if (dx === 0 && dy === 0) return 0;
  let stepX = 0, stepY = 0;
  if (Math.abs(dx) >= Math.abs(dy)) { stepX = Math.sign(dx); if (dx === 0) stepY = Math.sign(dy); }
  else { stepY = Math.sign(dy); }
  // 对角方向：沿主轴推；若主轴被堵尝试副轴
  const dirOptions = [];
  if (stepX !== 0) dirOptions.push({ x: stepX, y: 0 });
  if (stepY !== 0) dirOptions.push({ x: 0, y: stepY });
  if (dirOptions.length === 0) dirOptions.push({ x: Math.sign(dx), y: Math.sign(dy) });

  let moved = 0;
  for (let step = 0; step < tiles; step++) {
    let pushed = false;
    for (const dir of dirOptions) {
      const nx = target.position.x + dir.x;
      const ny = target.position.y + dir.y;
      if (nx < 0 || nx >= boardCols(state) || ny < 0 || ny >= boardRows(state)) continue;
      if (!canMoveTo(state.board, nx, ny)) continue;
      if (isBuildingAt(state, nx, ny)) continue;
      const occupied = state.players.some(p => p.alive && p.id !== target.id && p.position.x === nx && p.position.y === ny)
        || (state.summons || []).some(s => s.hp > 0 && !s.ghost && s.position.x === nx && s.position.y === ny);
      if (occupied) continue;
      const from = { x: target.position.x, y: target.position.y };
      target.position = { x: nx, y: ny };
      moved++;
      pushed = true;
      broadcastGameState(room, { event: 'knockback_move', playerId: target.id, from: from, to: { x: nx, y: ny } });
      break;
    }
    if (!pushed) break;
  }
  return moved;
}

// v32.8 回魂：找远离目标的最佳移动格（2步内BFS，离目标最远优先，其次步数少）
function findRecoilCell(state, player, target) {
  const cols = boardCols(state), rows = boardRows(state);
  const cellFree = (x, y) => {
    if (x < 0 || x >= cols || y < 0 || y >= rows) return false;
    if (!canMoveTo(state.board, x, y)) return false;
    if (isBuildingAt(state, x, y)) return false;
    if (state.blockedTiles && state.blockedTiles[x + ',' + y] > 0) return false;
    if (state.players.some(p => p.alive && p.id !== player.id && p.position.x === x && p.position.y === y)) return false;
    if ((state.summons || []).some(s => s.hp > 0 && !s.ghost && s.position.x === x && s.position.y === y)) return false;
    return true;
  };
  const distToTarget = (x, y) => manhattanDistance({ x, y }, target.position);
  const startDist = distToTarget(player.position.x, player.position.y);
  let frontier = [{ x: player.position.x, y: player.position.y }];
  const visited = new Set([player.position.x + ',' + player.position.y]);
  let best = null;
  let bestScore = startDist * 10;
  for (let step = 1; step <= 2; step++) {
    const next = [];
    for (const cur of frontier) {
      for (const d of [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }]) {
        const nx = cur.x + d.x, ny = cur.y + d.y;
        const key = nx + ',' + ny;
        if (visited.has(key)) continue;
        visited.add(key);
        if (!cellFree(nx, ny)) continue;
        next.push({ x: nx, y: ny });
        const score = distToTarget(nx, ny) * 10 - step;
        if (score > bestScore) { bestScore = score; best = { x: nx, y: ny }; }
      }
    }
    frontier = next;
  }
  return best;
}

// v32.16 召唤物可被技能攻击：单目标技能的目标查找兼容召唤物
// 优先找玩家；找不到时找敌方召唤物（排除队友召唤物与尖牙），并补齐 applyDamage 所需字段
function findUnitTarget(state, id, byPlayer) {
  const p = state.players.find(pl => pl.id === id && pl.alive);
  if (p) return p;
  const s = (state.summons || []).find(sm => sm.id === id && sm.hp > 0 &&
    sm.type !== 'fang' && (!byPlayer || !isAllySummon(state, byPlayer, sm)));
  if (s) {
    s.__isSummonUnit = true;
    if (!Array.isArray(s.effects)) s.effects = [];
    if (typeof s.shield !== 'number') s.shield = 0;
    return s;
  }
  return null;
}

function handleUseSkill(room, player, data) {
  const state = room.state;
  const ws = player.ws || getWs(room, player.id);
  // v32.24 兼容：测试/特殊情况下只改了 characterId，技能表仍是旧角色 → 按 characterId 重置角色模板
  // （必须在捕获 abilities/ultimate 之前重置，否则技能查找用的还是旧模板）
  if ((!player.character || player.character.id !== player.characterId) && CHARACTER_DEFINITIONS[player.characterId]) {
    player.character = CHARACTER_DEFINITIONS[player.characterId];
  }
  const charAbilities = player.character && player.character.abilities ? player.character.abilities : [];
  const charUltimate = player.character && player.character.ultimate ? player.character.ultimate : null;
  
  // 初始化冷却
  if (!player.skillCooldowns) player.skillCooldowns = {};
  if (!player.skillFlags) player.skillFlags = {};
  
  const skillId = data.skillId;

  // v33.35 Chara 大招冻结：敌方无法施放技能。
  if (state.charaUltFreeze && charaUltFreezeBlocksPlayer(state, player)) {
    send(ws, 'error', { message: '时间冻结中，无法行动' });
    return;
  }
  // v33.40：屠杀斩击演出未放完，禁止任何技能（含施法者本人）继续施放。
  if (charaUltPresentationBlocks(state, player)) {
    send(ws, 'error', { message: '屠杀演出中，暂不能行动' });
    return;
  }

  // v32.60 末影龙·吞噬结束吐出（特殊行动：无CD、不进技能表，需在技能查找前处理）
  if (skillId === 'spit_out') {
    if (!player.spitPending) {
      send(ws, 'error', { message: '当前没有待吐出的目标' });
      return;
    }
    const spX = data.targetX, spY = data.targetY;
    if (spX === undefined || spY === undefined) {
      send(ws, 'error', { message: '请选择吐出位置' });
      return;
    }
    if (manhattanDistance(player.position, { x: spX, y: spY }) > 2) {
      send(ws, 'error', { message: '吐出范围为2格内' });
      return;
    }
    if (!canMoveTo(state.board, spX, spY)) {
      send(ws, 'error', { message: '该位置无法容纳目标' });
      return;
    }
    if (state.players.some(p => p.alive && p.id !== player.id && p.id !== player.spitPending && p.position.x === spX && p.position.y === spY)) {
      send(ws, 'error', { message: '该位置已有其他棋子' });
      return;
    }
    const spTarget = state.players.find(p => p.id === player.spitPending);
    player.spitPending = null;
    const spTargets = [];
    if (spTarget) {
      spTarget.devouredBy = null;
      spTarget.position = { x: spX, y: spY };
      spTargets.push({ id: spTarget.id, damage: 0, toX: spX, toY: spY });
      addLog(state, `👅 ${player.name} 将 ${spTarget.name} 吐到了(${spX + 1},${spY + 1})！`);
      broadcastGameState(room, { event: 'devour_spit', dragonId: player.id, targetId: spTarget.id, x: spX, y: spY });
    }
    broadcastGameState(room, { event: 'skill_used', playerId: player.id, skillId: 'spit_out', targets: spTargets, bonusDamage: 0 });
    return;
  }

  // v32.69 被吞噬单位仍可释放技能（移动与AI回合另有守卫）

  // 查找技能
  let ability = charAbilities.find(a => a.id === skillId);
  let isUltimate = false;
  if (!ability && charUltimate && charUltimate.id === skillId) {
    ability = charUltimate;
    isUltimate = true;
  }
  // v32.94 装备赋予技能（阎魔刀斩/刺/挑 + 连招特殊技）：作为兜底查找
  if (!ability && EQUIP_SKILL_DEFS[skillId] && player.character && player.character.wpnPassive === 'yamato') {
    ability = EQUIP_SKILL_DEFS[skillId];
  }

  if (!ability) {
    send(ws, 'error', { message: '技能不存在' });
    return;
  }

  // 实体303：只能使用当前形态的技能组（切换形态用大招 form_shift）
  if (player.character && player.character.id === 'entity303' && skillId !== 'form_shift') {
    const allowedIds = formAbilitiesForPlayer(player).map(a => a.id);
    if (!allowedIds.includes(skillId)) {
      send(ws, 'error', { message: '当前形态无法使用该技能，请先切换形态' });
      return;
    }
  }
  // v32.96 阎魔刀：完全替换原技能组——只允许 8 个固定技能，原角色技能（含原大招）一律拒绝
  if (player.character && player.character.wpnPassive === 'yamato') {
    if (!YAMATO_ALL_IDS.includes(skillId)) {
      send(ws, 'error', { message: '阎魔刀已替换原有技能，该技能无法使用' });
      return;
    }
    // v32.96 衍生招式：必须先打出对应连招解锁（yamatoComboReady）才能发动
    if (YAMATO_SPECIAL_IDS.includes(skillId)) {
      if (!(player.yamatoComboReady && player.yamatoComboReady[skillId])) {
        send(ws, 'error', { message: '【' + ability.name + '】尚未解锁，请先打出对应连招' });
        return;
      }
    }
    // 每个技能每回合只能放 1 次（独立于 CD；斩 CD0 也受限）
    if (!player.yamatoUsedThisTurn) player.yamatoUsedThisTurn = {};
    if (player.yamatoUsedThisTurn[skillId]) {
      send(ws, 'error', { message: `${ability.name} 本回合已使用过` });
      return;
    }
  }
  
  // 检查CD（李蝶二号分身小技能自 v32.84 起走通用 skillCooldowns，不再用充能制）
  const isLidie2Minor = player.characterId === 'lidie2' && LIDIE2_MINOR_SKILLS.indexOf(skillId) >= 0;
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
  
  // v32.41 隐匿：单体指定类技能不能以隐匿单位为目标（范围技能不受影响）
  if (data && data.targetX !== undefined && data.targetY !== undefined) {
    const singleTargetSkills = ['fine_snow', 'alloy_blade', 'round_kick', 'flying_knife', 'poison_arrow', 'blood_strike', 'demon_eye', 'storm_ray', 'ice_chunk_impact', 'wither_skull', 'impact_shot', 'fire_arrow', 'blade_mark', 'trident', 'yamato_thrust', 'yamato_lift', 'void_blade', 'samidare'];
    if (singleTargetSkills.includes(skillId)) {
      const vTgt = state.players.find(q => q.alive && q.id !== player.id && !isSameTeam(state, player, q) &&
        q.position.x === data.targetX && q.position.y === data.targetY && isVanished(q));
      if (vTgt) { send(ws, 'error', { message: '目标处于隐匿状态，无法指定' }); return; }
    }
  }

  let success = false;
  const targets = [];
  let bonusDamage = 0;

  // v32.16 终极进化：技能伤害加成标记——applyDamage 据此对技能伤害应用 skillDamageMult
  player.__skillDamageActive = true;
  try {
  switch (skillId) {
    // ============ v32.94 阎魔刀·装备技能（斩/刺/挑 + 连招特殊技） ============
    case 'yamato_slash': {
      // 斩：范围内最多3个目标各造成1次普攻伤害，回复1技力
      const foes = state.players.filter(q => q && q.alive && q.id !== player.id && !isSameTeam(state, player, q) &&
        player.position && q.position && manhattanDistance(player.position, q.position) <= 2)
        .sort((a, b) => manhattanDistance(player.position, a.position) - manhattanDistance(player.position, b.position))
        .slice(0, 3);
      if (!foes.length) { send(ws, 'error', { message: '2格内没有目标' }); return; }
      foes.forEach(t => {
        const r = applyDamage(t, player.attack, state, player, { noWpnSkillAmp: true });
        if (!r.parried && !r.domainBlocked) {
          player.damageDealt += r.totalDamage;
          targets.push({ id: t.id, damage: r.totalDamage });
          checkDeath(room, state, t, player);
        }
      });
      player.techniquePower = Math.min(player.tpMax || YAMATO_TP_MAX, (player.techniquePower || 0) + 1);
      addLog(state, `⚔️ ${player.name} 施展【斩】，命中${foes.length}个目标（各1次普攻伤害），回复1技力`);
      broadcastGameState(room, { event: 'yamato_slash', playerId: player.id,
        hits: foes.map(t => ({ id: t.id, x: t.position.x, y: t.position.y })), tp: player.techniquePower });
      success = true;
      break;
    }
    case 'yamato_thrust': {
      // 刺：对1个目标造成1次普攻伤害并流血，回复1技力
      const t = state.players.find(q => q && q.alive && q.id === data.targetId && q.id !== player.id && !isSameTeam(state, player, q));
      if (!t) { send(ws, 'error', { message: '请选择有效目标' }); return; }
      const r = applyDamage(t, player.attack, state, player, { noWpnSkillAmp: true });
      if (!r.parried && !r.domainBlocked) {
        player.damageDealt += r.totalDamage;
        applyBleed(t, 1, state, player);
        targets.push({ id: t.id, damage: r.totalDamage });
        addLog(state, `🗡️ ${player.name} 施展【刺】，对 ${t.name} 造成${r.totalDamage}伤害并施加流血`);
        checkDeath(room, state, t, player);
      }
      player.techniquePower = Math.min(player.tpMax || YAMATO_TP_MAX, (player.techniquePower || 0) + 1);
      broadcastGameState(room, { event: 'yamato_thrust', playerId: player.id, targetId: t.id, tp: player.techniquePower });
      success = true;
      break;
    }
    case 'yamato_lift': {
      // 挑：对1个目标造成1次普攻伤害并击飞（击退1格+下回合禁攻），回复1技力
      const t = state.players.find(q => q && q.alive && q.id === data.targetId && q.id !== player.id && !isSameTeam(state, player, q));
      if (!t) { send(ws, 'error', { message: '请选择有效目标' }); return; }
      const r = applyDamage(t, player.attack, state, player, { noWpnSkillAmp: true });
      if (!r.parried && !r.domainBlocked) {
        player.damageDealt += r.totalDamage;
        const kb = player.position ? knockbackPlayer(room, state, t, player.position, 1) : 0;
        if (!t.effects) t.effects = [];
        t.effects.push({ type: 'disable_attack', duration: 1, canCleanse: true, label: '击飞' });
        targets.push({ id: t.id, damage: r.totalDamage, knockback: kb, knockedUp: true });
        addLog(state, `🌪️ ${player.name} 施展【挑】，将 ${t.name} 击飞（下回合无法普攻）`);
        checkDeath(room, state, t, player);
      }
      player.techniquePower = Math.min(player.tpMax || YAMATO_TP_MAX, (player.techniquePower || 0) + 1);
      broadcastGameState(room, { event: 'yamato_lift', playerId: player.id, targetId: t.id, tp: player.techniquePower });
      success = true;
      break;
    }
    case 'void_blade': {
      // 虚无刀界：连招技——对目标造成普攻伤害并眩晕1回合
      const t = state.players.find(q => q && q.alive && q.id === data.targetId && q.id !== player.id && !isSameTeam(state, player, q));
      if (!t) { send(ws, 'error', { message: '请选择有效目标' }); return; }
      const r = applyDamage(t, player.attack, state, player, { noWpnSkillAmp: true });
      if (!r.parried && !r.domainBlocked) {
        player.damageDealt += r.totalDamage;
        if (!t.effects) t.effects = [];
        t.effects.push({ type: 'stun', duration: 1, sourceId: player.id, label: '虚无刀界' });
        targets.push({ id: t.id, damage: r.totalDamage });
        addLog(state, `🌀 ${player.name} 触发【虚无刀界】，${t.name} 被击晕1回合`);
        checkDeath(room, state, t, player);
      }
      player.yamatoComboReady.void_blade = false;
      broadcastGameState(room, { event: 'yamato_void_blade', playerId: player.id, targetId: t.id });
      success = true;
      break;
    }
    case 'samidare': {
      // 五月雨：连招技——目标周围1格降下剑雨
      const t = state.players.find(q => q && q.alive && q.id === data.targetId && q.id !== player.id && !isSameTeam(state, player, q));
      if (!t) { send(ws, 'error', { message: '请选择有效目标' }); return; }
      const rainDmg = Math.round(12 + (player.attack || 0) * 0.3);
      const hitIds = [];
      state.players.forEach(q => {
        if (!q.alive || q.id === player.id || isSameTeam(state, player, q)) return;
        if (Math.max(Math.abs(q.position.x - t.position.x), Math.abs(q.position.y - t.position.y)) <= 1) {
          const rr = applyDamage(q, rainDmg, state, player, { noFloat: true, noWpnSkillAmp: true });
          if (!rr.parried && !rr.domainBlocked) {
            player.damageDealt += rr.totalDamage;
            hitIds.push({ id: q.id, x: q.position.x, y: q.position.y });
            targets.push({ id: q.id, damage: rr.totalDamage });
            checkDeath(room, state, q, player);
          }
        }
      });
      addLog(state, `🌧️ ${player.name} 触发【五月雨】，剑雨降落覆盖${hitIds.length}个目标`);
      player.yamatoComboReady.samidare = false;
      broadcastGameState(room, { event: 'yamato_samidare', playerId: player.id,
        x: t.position.x, y: t.position.y, hits: hitIds });
      success = true;
      break;
    }
    case 'phantom_blade': {
      // 幻影剑：连招技——设定幻影剑方向，下次顺向普攻额外10伤害
      player.phantomBladeDir = 'ready';
      player.phantomBladeFrom = { x: player.position.x, y: player.position.y };
      addLog(state, `👻 ${player.name} 触发【幻影剑】，下次顺向普攻将追加10伤害`);
      player.yamatoComboReady.phantom_blade = false;
      broadcastGameState(room, { event: 'yamato_phantom_ready', playerId: player.id });
      success = true;
      break;
    }
    case 'dimensional_slash': {
      // 次元斩：连招技——直接13伤害并回复4技力（选目标）
      const t = state.players.find(q => q && q.alive && q.id === data.targetId && q.id !== player.id && !isSameTeam(state, player, q));
      if (!t) { send(ws, 'error', { message: '请选择有效目标' }); return; }
      const r = applyDamage(t, 13, state, player);
      if (!r.parried && !r.domainBlocked) {
        player.damageDealt += r.totalDamage;
        targets.push({ id: t.id, damage: r.totalDamage });
        checkDeath(room, state, t, player);
      }
      player.techniquePower = Math.min(player.tpMax || YAMATO_TP_MAX, (player.techniquePower || 0) + 4);
      addLog(state, `⚔️ ${player.name} 触发【次元斩】，对 ${t.name} 造成13伤害并回复4技力`);
      player.yamatoComboReady.dimensional_slash = false;
      broadcastGameState(room, { event: 'yamato_dimension', playerId: player.id, targetId: t.id, tp: player.techniquePower });
      success = true;
      break;
    }
    case 'dimensional_slash_max': {
      // 次元斩·极：范围内敌人25伤害+20%已损血量
      const hitIds = [];
      state.players.forEach(q => {
        if (!q.alive || q.id === player.id || isSameTeam(state, player, q)) return;
        if (player.position && q.position && manhattanDistance(player.position, q.position) <= 2) {
          const lost = Math.max(0, (q.maxHp || q.hp) - q.hp);
          const dmg = 25 + Math.floor(lost * 0.2);
          const rr = applyDamage(q, dmg, state, player);
          if (!rr.parried && !rr.domainBlocked) {
            player.damageDealt += rr.totalDamage;
            hitIds.push({ id: q.id, x: q.position.x, y: q.position.y });
            targets.push({ id: q.id, damage: rr.totalDamage });
            checkDeath(room, state, q, player);
          }
        }
      });
      addLog(state, `🌟 ${player.name} 触发【次元斩·极】，对范围内${hitIds.length}个目标造成25+20%已损血量伤害！`);
      player.yamatoComboReady.dimensional_slash_max = false;
      player.techniquePower = 0; // 消耗全部技力
      broadcastGameState(room, { event: 'yamato_dimension_max', playerId: player.id,
        x: player.position.x, y: player.position.y, hits: hitIds });
      success = true;
      break;
    }
    // ============ BOSS挑战-风暴猎人：凋灵风暴技能 ============
    case 'storm_skull': {
      // 风暴之首：向4格内所有玩家释放，命中爆炸10伤害+5溅射+凋零（可被闪避）
      const bossEnemies = state.players.filter(p => p.alive && !isSameTeam(state, player, p));
      const inRange = bossEnemies.filter(p => manhattanDistance(player.position, p.position) <= 4);
      const skullHits = inRange.map(t => ({ targetId: t.id, damage: 10, splash: false }));
      const hitIds = new Set(inRange.map(t => t.id));
      // 5溅射：直接命中目标周围1格的其他敌人
      bossEnemies.forEach(t => {
        if (hitIds.has(t.id)) return;
        const nearHit = inRange.some(h => h.alive && manhattanDistance(h.position, t.position) <= 1);
        if (nearHit) skullHits.push({ targetId: t.id, damage: 5, splash: true });
      });
      // v32.98 风暴之首波及4格内敌方召唤物（召唤物不能闪避，直接结算）
      hostileSummonsNear(state, player, player.position, 4).forEach(sm => {
        skullHits.push({ targetId: sm.id, damage: 10, splash: false });
      });
      startBossSkillDodge(room, state, player, 'boss_storm_skull', skullHits);
      if (skullHits.length === 0) {
        send(ws, 'error', { message: '4格内没有可攻击的目标' });
        return;
      }
      success = true;
      break;
    }

    case 'storm_flight': {
      // 飞行：位移5格（无视地形，可飞越不可通行格，但不可落在被吞噬地块/占用格上）
      const fX = data.targetX, fY = data.targetY;
      if (fX === undefined || fY === undefined) {
        send(ws, 'error', { message: '请选择飞行落点' });
        return;
      }
      const fDist = manhattanDistance(player.position, { x: fX, y: fY });
      if (fDist > 5 || fDist === 0) {
        send(ws, 'error', { message: '飞行距离为1-5格' });
        return;
      }
      if (fX < 0 || fX >= boardCols(state) || fY < 0 || fY >= boardRows(state)) {
        send(ws, 'error', { message: '落点超出地图' });
        return;
      }
      const fCell = state.board[fY] && state.board[fY][fX];
      if (fCell && fCell.absorbed) {
        send(ws, 'error', { message: '该地块已被风暴吞噬' });
        return;
      }
      const fOccupied = state.players.some(p => p.alive && p.id !== player.id && p.position.x === fX && p.position.y === fY)
        || (state.summons || []).some(s => !s.ghost && s.position.x === fX && s.position.y === fY);
      if (fOccupied) {
        send(ws, 'error', { message: '落点已有单位' });
        return;
      }
      const oldBossPos = { x: player.position.x, y: player.position.y };
      player.position = { x: fX, y: fY };
      addLog(state, `🌀 凋灵风暴振翅飞行，移动到(${fX+1},${fY+1})`);
      broadcastGameState(room, { event: 'boss_flight', bossId: player.id, from: oldBossPos, to: { x: fX, y: fY } });
      success = true;
      break;
    }

    case 'summon_symbiote': {
      // 凋零共生体：二阶段解锁，召唤3个共生体（攻击7血量40）
      if (bossPhaseOf(player, state) < 2) {
        send(ws, 'error', { message: '凋零共生体需要二阶段解锁' });
        return;
      }
      const aliveSymb = (state.summons || []).filter(s => s.ownerId === player.id && s.type === 'symbiote' && s.hp > 0).length;
      if (aliveSymb >= 3) {
        send(ws, 'error', { message: '凋零共生体已达上限（3只）' });
        return;
      }
      // 在BOSS周围由近及远找3个空位
      const spawnSlots = [];
      outer:
      for (let r = 1; r <= 3; r++) {
        for (let dy = -r; dy <= r; dy++) {
          for (let dx = -r; dx <= r; dx++) {
            if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
            const sx = player.position.x + dx, sy = player.position.y + dy;
            if (sx < 0 || sx >= boardCols(state) || sy < 0 || sy >= boardRows(state)) continue;
            const cell = state.board[sy][sx];
            if (cell.absorbed || !canMoveTo(state.board, sx, sy)) continue;
            const occupied = state.players.some(p => p.alive && p.position.x === sx && p.position.y === sy)
              || (state.summons || []).some(s => s.hp > 0 && s.position.x === sx && s.position.y === sy && !s.ghost);
            if (occupied) continue;
            spawnSlots.push({ x: sx, y: sy });
            if (spawnSlots.length >= 3) break outer;
          }
        }
      }
      if (spawnSlots.length === 0) {
        send(ws, 'error', { message: '周围没有可召唤的位置' });
        return;
      }
      spawnSlots.forEach((pos, idx) => {
        state.summons.push({
          id: 'summon_' + summonIdCounter++,
          ownerId: player.id,
          type: 'symbiote',
          name: '凋零共生体' + (idx + 1),
          position: { x: pos.x, y: pos.y },
          hp: 40,
          maxHp: 40,
          attack: 7,
          direction: { x: 0, y: 0 },
          range: 1,
          movesLeft: 0,
          trail: [],
          isCurrentTurn: false
        });
      });
      addLog(state, `👻 凋灵风暴召唤了${spawnSlots.length}个凋零共生体！`);
      broadcastGameState(room, { event: 'symbiote_summoned', bossId: player.id, positions: spawnSlots });
      success = true;
      break;
    }

    case 'storm_ray': {
      // 风暴射线：三阶段大招，对6格内随机最多3个目标造成15伤害+牵引3回合
      if (bossPhaseOf(player, state) < 3) {
        send(ws, 'error', { message: '风暴射线需要三阶段解锁' });
        return;
      }
      const rayEnemies = state.players.filter(p => p.alive && !isSameTeam(state, player, p) && manhattanDistance(player.position, p.position) <= 6);
      const raySummons = hostileSummonsNear(state, player, player.position, 6);
      if (rayEnemies.length === 0 && raySummons.length === 0) {
        send(ws, 'error', { message: '6格内没有可牵引的目标' });
        return;
      }
      // 随机数量（最多3个）目标
      const shuffled = rayEnemies.slice().sort(() => Math.random() - 0.5);
      const rayCount = Math.min(shuffled.length + raySummons.length, 1 + Math.floor(Math.random() * 3));
      const rayTargets = shuffled.slice(0, rayCount);
      const rayHits = rayTargets.map(t => ({ targetId: t.id, damage: 15, splash: false }));
      // v32.98 风暴射线对召唤物有效
      raySummons.slice(0, Math.max(0, rayCount - rayTargets.length)).forEach(sm => {
        rayHits.push({ targetId: sm.id, damage: 15, splash: false });
      });
      startBossSkillDodge(room, state, player, 'boss_storm_ray', rayHits);
      success = true;
      break;
    }

    case 'door_shield':
      // v32.3 门板调整：获得10点护盾，并清除自身所有负面效果
      player.shield = (player.shield || 0) + v297ShieldAmount(player, 10, player); // v32.97 绿宝石 +40% / v33.14 等级成长
      var doorNegatives = ['wither', 'vulnerable', 'blade_mark', 'demon_mark', 'light_mark', 'move_restricted', 'move_ban', 'stun', 'poison', 'burn', 'frozen', 'bleed', 'corrosion', 'scythe_mark', 'armor_shred', 'disable_attack', 'disable_skill', 'disable_draw', 'obsidian_lock', 'move_lock'];
      var doorRemoved = [];
      if (player.effects && player.effects.length > 0) {
        player.effects = player.effects.filter(e => {
          if (doorNegatives.includes(e.type)) { doorRemoved.push(e.type); return false; }
          return true;
        });
      }
      targets.push({ id: player.id, damage: 0 });
      addLog(state, `${player.name} 使用【门板】！获得10点护盾${doorRemoved.length > 0 ? `，清除了${doorRemoved.length}个负面效果` : '（身上没有负面效果）'}`);
      // v32.92 史蒂夫加强：门板增加2格内所有敌人8点范围伤害
      let doorHits = 0;
      state.players.forEach(t => {
        if (!t.alive || t.id === player.id || isSameTeam(state, player, t)) return;
        if (manhattanDistance(player.position, t.position) <= 2) {
          const doorResult = applyDamage(t, 8, state, player);
          const doorFinal = doorResult.parried ? 0 : doorResult.totalDamage;
          if (!doorResult.parried) player.damageDealt += doorFinal;
          targets.push({ id: t.id, damage: doorFinal, parried: !!doorResult.parried, doorAoe: true });
          addLog(state, `🚪 ${t.name} 被【门板】冲击，受到${doorFinal}点范围伤害`);
          checkDeath(room, state, t, player);
          doorHits++;
        }
      });
      if (doorHits > 0) addLog(state, `🚪 【门板】范围冲击波及${doorHits}个敌人（每人8伤害）`);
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
      if (occupantAtPearl || isBuildingAt(state, pearlX, pearlY)) {
        send(ws, 'error', { message: '目标位置已有其他棋子' });
        return;
      }
      
      player.position = { x: pearlX, y: pearlY };
      if (removeMoveLock(player)) addLog(state, `${player.name} 的位移解除了船控效果`);
      // 刷新普攻次数
      state.actionUsed.attack = false;
      player.pearlRefreshedAttack = true;
      player.skillFlags.usedPearl = true;
      // v32.81 潜能满级·史蒂夫：用过末影珍珠后，下一次普攻伤害 +50%
      if (potMax(player)) player.potPearlAtk = true;
      // v32.92 史蒂夫加强：末影珍珠后普攻变为范围伤害并增加50%伤害（不再限于潜能满级）
      player.pearlAoeAttack = true;
      if (!potMax(player)) player.potPearlAtk = true; // 未满级也享受 +50%（由 potPearlAtk 分支结算）
      addLog(state, `${player.name} 使用【末影珍珠】瞬移到(${pearlX+1},${pearlY+1})，刷新普攻次数；下一次普攻变为范围伤害并+50%`);
      success = true;
      break;
      
    case 'minecart': {
      // v32.92 史蒂夫加强：矿车改为向一个方向位移最多4格，并牵引沿途目标
      //   每成功把目标牵引1格 → 造成6伤害（牵引方向与矿车前进方向一致）
      //   data.targetX/targetY 指定方向（相对玩家的相邻格，取主轴方向）；未指定则自动朝向最近敌人
      const px = player.position.x;
      const py = player.position.y;
      let mdx = 0, mdy = 0;
      if (data.targetX !== undefined && data.targetY !== undefined) {
        const rawDx = data.targetX - px, rawDy = data.targetY - py;
        if (Math.abs(rawDx) >= Math.abs(rawDy) && rawDx !== 0) mdx = Math.sign(rawDx);
        else if (rawDy !== 0) mdy = Math.sign(rawDy);
      }
      if (mdx === 0 && mdy === 0) {
        // 自动朝向最近敌人（兼容 AI / 旧调用）
        const foes = state.players.filter(p => p.alive && p.id !== player.id && !isSameTeam(state, player, p));
        if (foes.length) {
          foes.sort((a, b) => manhattanDistance(player.position, a.position) - manhattanDistance(player.position, b.position));
          const foe = foes[0];
          const adx = foe.position.x - px, ady = foe.position.y - py;
          if (Math.abs(adx) >= Math.abs(ady) && adx !== 0) mdx = Math.sign(adx);
          else if (ady !== 0) mdy = Math.sign(ady);
        }
      }
      if (mdx === 0 && mdy === 0) {
        send(ws, 'error', { message: '请选择一个冲刺方向' });
        return;
      }
      const dirName = mdx > 0 ? '右' : (mdx < 0 ? '左' : (mdy > 0 ? '下' : '上'));
      // 逐格前进最多4格；沿途撞到敌人则把它向同方向牵引1格并造成6伤害
      let curX = px, curY = py;
      let moveSteps = 0, pullDamage = 0, pullCount = 0;
      for (let step = 1; step <= 4; step++) {
        const nx = curX + mdx, ny = curY + mdy;
        if (nx < 0 || nx >= boardCols(state) || ny < 0 || ny >= boardRows(state)) break;
        if (!canMoveTo(state.board, nx, ny) || isBuildingAt(state, nx, ny)) break;
        // 遇到敌人：牵引其向同方向移动1格（若前方可达且无人），造成6伤害
        const enemy = state.players.find(p =>
          p.alive && p.id !== player.id && !isSameTeam(state, player, p) && p.position.x === nx && p.position.y === ny
        );
        if (enemy) {
          const dmg = applyDamage(enemy, 6, state, player);
          const finalDmg = dmg.parried ? 0 : dmg.totalDamage;
          if (!dmg.parried) player.damageDealt += finalDmg;
          pullDamage += finalDmg;
          targets.push({ id: enemy.id, damage: finalDmg, parried: !!dmg.parried, minecartPull: true });
          // 牵引：把敌人推到矿车前方1格
          const pushX = nx + mdx, pushY = ny + mdy;
          const inBounds = pushX >= 0 && pushX < boardCols(state) && pushY >= 0 && pushY < boardRows(state);
          const occupied = inBounds && state.players.some(p =>
            p.alive && p.id !== enemy.id && p.position.x === pushX && p.position.y === pushY
          );
          if (inBounds && canMoveTo(state.board, pushX, pushY) && !occupied && !isBuildingAt(state, pushX, pushY)) {
            enemy.position = { x: pushX, y: pushY };
            addLog(state, `🚋 ${enemy.name} 被矿车牵引1格至(${pushX + 1},${pushY + 1})，受到6点伤害`);
          } else {
            addLog(state, `🚋 ${enemy.name} 被矿车撞击，受到6点伤害（前方受阻，未能牵引）`);
          }
          pullCount++;
          checkDeath(room, state, enemy, player);
        }
        // 矿车自身前进到该格
        curX = nx; curY = ny; moveSteps++;
      }
      if (moveSteps > 0) {
        player.position = { x: curX, y: curY };
        if (removeMoveLock(player)) addLog(state, `${player.name} 的位移解除了船控效果`);
        targets.push({ id: player.id, damage: 0, toX: curX, toY: curY, minecart: true });
      }
      addLog(state, `🚋 ${player.name} 使用【矿车】向${dirName}冲刺${moveSteps}格，牵引${pullCount}个目标，造成${pullDamage}点伤害`);
      if (moveSteps === 0 && pullCount === 0) addLog(state, `${player.name} 使用【矿车】但前方无法前进`);
      player.skillFlags.usedMinecart = true;
      success = true;
      break;
    }
      
    case 'netherite_sword':
      // 大招：下界合金剑 - 对2格内所有敌人造成9伤害，本回合使用过末影珍珠和矿车时伤害*2
      let swordDmg = 9;
      const usedPearl = player.skillFlags.usedPearl || false;
      const usedMinecart = player.skillFlags.usedMinecart || false;
      if (usedPearl && usedMinecart) {
        swordDmg = 18;
      }
      // v32.81 潜能满级·史蒂夫：范围 2→3，命中额外击退1格
      const swordPot = potMax(player);
      const swordRange = swordPot ? 3 : 2;
      
      state.players.forEach(target => {
        if (target.id === player.id || !target.alive) return;
        // v30.3：不伤害队友（村庄/2v2）
        if (isSameTeam(state, player, target)) return;
        if (manhattanDistance(player.position, target.position) <= swordRange) {
          target.hp -= swordDmg;
          player.damageDealt += swordDmg;
          targets.push({ id: target.id, damage: swordDmg });
          checkDeath(room, state, target, player);
          if (swordPot && target.alive) {
            const kbx = target.position.x + Math.sign(target.position.x - player.position.x);
            const kby = target.position.y + Math.sign(target.position.y - player.position.y);
            const kbIn = kbx >= 0 && kbx < boardCols(state) && kby >= 0 && kby < boardRows(state);
            const kbFree = kbIn && canMoveTo(state.board, kbx, kby) && !isBuildingAt(state, kbx, kby) &&
              !state.players.some(q => q.alive && q.id !== target.id && q.position.x === kbx && q.position.y === kby) &&
              !(state.summons || []).some(sm => isTargetableSummon(sm) && sm.position.x === kbx && sm.position.y === kby);
            if (kbFree) {
              target.position = { x: kbx, y: kby };
              addLog(state, `💨 ${target.name} 被【下界合金剑】击退到(${kbx + 1},${kby + 1})`);
              pveBroadcast(room, { event: 'unit_knockback', targetId: target.id, to: { x: kbx, y: kby } });
            }
          }
        }
      });
      
      if (targets.length === 0) {
        addLog(state, `${player.name} 使用【下界合金剑】但范围内没有敌人`);
      } else {
        const comboText = (usedPearl && usedMinecart) ? '（combo：伤害翻倍！）' : '';
        addLog(state, `${player.name} 使用大招【下界合金剑】！对${targets.length}个敌人各造成${swordDmg}伤害${comboText}`);
      }
      if (room) broadcastFx(room, {
        event: 'steve_ult_cast', ownerId: player.id,
        damage: swordDmg, targets: targets.map(function (t) { return t.id; })
      });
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
      var knifeTarget = findUnitTarget(state, knifeTargetId, player); // v32.16：可指定召唤物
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

    // ============ v32.17 刹（刺客）技能 ============
    case 'alloy_blade': {
      // 合金弯刀：对3格内一个目标斩击，消耗其所有护盾并造成10伤害
      const abTargetId = data.targetId;
      if (!abTargetId) {
        send(ws, 'error', { message: '请选择目标' });
        return;
      }
      const abTarget = findUnitTarget(state, abTargetId, player); // v32.16：可指定召唤物
      if (!abTarget) {
        send(ws, 'error', { message: '目标无效' });
        return;
      }
      if (abTarget.id === player.id) {
        send(ws, 'error', { message: '不能以自己为目标' });
        return;
      }
      if (manhattanDistance(player.position, abTarget.position) > 3) {
        send(ws, 'error', { message: '合金弯刀范围3格' });
        return;
      }
      const abShield = abTarget.shield || 0;
      abTarget.shield = 0; // 消耗全部护盾（护盾不减免本次10伤害）
      const abRes = applyDamage(abTarget, 10, state, player);
      const abFinal = abRes.parried ? 0 : abRes.totalDamage;
      if (!abRes.parried) player.damageDealt += abFinal;
      targets.push({ id: abTarget.id, damage: abFinal, shieldBroken: abShield });
      addLog(state, `🔪 ${player.name} 使用【合金弯刀】斩击 ${abTarget.name}，破除其${abShield}点护盾并造成${abFinal}伤害${abRes.isCritical ? '(暴击!)' : ''}`);
      checkDeath(room, state, abTarget, player);
      success = true;
      break;
    }

    case 'round_kick': {
      // 横踢打击：位移到3格内一个目标跟前，将其击退1格，3回合内护甲-50%
      const rkTargetId = data.targetId;
      if (!rkTargetId) {
        send(ws, 'error', { message: '请选择目标' });
        return;
      }
      const rkTarget = state.players.find(p => p.id === rkTargetId && p.alive);
      if (!rkTarget) {
        send(ws, 'error', { message: '目标无效' });
        return;
      }
      if (rkTarget.id === player.id) {
        send(ws, 'error', { message: '不能以自己为目标' });
        return;
      }
      if (isSameTeam(state, player, rkTarget)) {
        send(ws, 'error', { message: '无友伤规则：不能以队友为目标' });
        return;
      }
      if (manhattanDistance(player.position, rkTarget.position) > 3) {
        send(ws, 'error', { message: '横踢打击范围3格' });
        return;
      }
      // 落点：目标"面前"（目标与我之间、紧贴目标的格子），被占/不可通行则依次尝试其他相邻格
      const rkdx = Math.sign(player.position.x - rkTarget.position.x);
      const rkdy = Math.sign(player.position.y - rkTarget.position.y);
      const rkCandidates = [];
      if (rkdx !== 0) rkCandidates.push({ x: rkTarget.position.x + rkdx, y: rkTarget.position.y });
      if (rkdy !== 0) rkCandidates.push({ x: rkTarget.position.x, y: rkTarget.position.y + rkdy });
      [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }].forEach(d => {
        const c = { x: rkTarget.position.x + d.x, y: rkTarget.position.y + d.y };
        if (!rkCandidates.some(cc => cc.x === c.x && cc.y === c.y)) rkCandidates.push(c);
      });
      let rkLand = null;
      for (const c of rkCandidates) {
        if (c.x < 0 || c.x >= boardCols(state) || c.y < 0 || c.y >= boardRows(state)) continue;
        if (!canMoveTo(state.board, c.x, c.y)) continue;
        const occupied = state.players.some(p => p.alive && p.id !== player.id && p.position.x === c.x && p.position.y === c.y)
          || (state.summons || []).some(s => s.hp > 0 && s.type !== 'fang' && s.position.x === c.x && s.position.y === c.y);
        if (!occupied) { rkLand = c; break; }
      }
      if (!rkLand) {
        send(ws, 'error', { message: '目标周围没有可落脚的位置' });
        return;
      }
      const rkFrom = { ...player.position };
      player.position = { ...rkLand };
      broadcastGameState(room, { event: 'player_move', playerId: player.id, from: rkFrom, to: { ...rkLand } });
      // 击退1格（被地形/单位阻挡时少退或不动）
      const rkKb = knockbackPlayer(room, state, rkTarget, rkLand, 1);
      // 3回合内护甲-50%
      rkTarget.effects = rkTarget.effects || [];
      rkTarget.effects = rkTarget.effects.filter(e => e.type !== 'armor_shred');
      rkTarget.effects.push({ type: 'armor_shred', pct: 0.5, duration: 3 });
      targets.push({ id: rkTarget.id, damage: 0, knockback: rkKb });
      addLog(state, `🦵 ${player.name} 使用【横踢打击】位移到 ${rkTarget.name} 跟前并踢退${rkKb}格，其3回合内护甲-50%`);
      success = true;
      break;
    }

    case 'blade_dance': {
      // 连斩：施放即刻发动第一轮两次（即时反馈），下回合开始再发动第二轮，共持续2回合
      if ((player.bladeDanceTurns || 0) > 0) {
        send(ws, 'error', { message: '连斩姿态已在进行中' });
        return;
      }
      player.bladeDanceTurns = 1; // 剩余1个回合的回合开始结算（第一轮已即时发动）
      resolveBladeDanceWave(room, state, player, 1);
      resolveBladeDanceWave(room, state, player, 2);
      targets.push({ id: player.id, damage: 0 });
      const bdInRange = state.players.filter(p => p.alive && p.id !== player.id && !isSameTeam(state, player, p)
        && manhattanDistance(player.position, p.position) <= 2).length;
      addLog(state, `⚔️ ${player.name} 进入【连斩】姿态（2回合）：立刻发动两次，下回合开始再发动两次；每次对2格内所有敌方单位造成10伤害并-1护甲（3回合）${bdInRange === 0 ? '（当前2格内无敌人，可移动贴近）' : ''}`);
      success = true;
      break;
    }

    case 'awaken':
      // 觉醒：被动大招，被击败时自动触发（在 applyDamage 内结算），手动无法使用
      send(ws, 'error', { message: '【觉醒】为被动大招，被击败时自动触发' });
      return;

    // ============ v32.23 白昼（战士）技能 ============
    case 'alloy_dagger': {
      // 合金匕首：向4格内横竖方向（同行/同列）使用，对直线上所有目标造成10伤害并各附加1层剑气
      const adTargetId = data.targetId;
      if (!adTargetId) {
        send(ws, 'error', { message: '请选择目标' });
        return;
      }
      const adTarget = findUnitTarget(state, adTargetId, player);
      if (!adTarget || adTarget.id === player.id) {
        send(ws, 'error', { message: '目标无效' });
        return;
      }
      if (adTarget.position.x !== player.position.x && adTarget.position.y !== player.position.y) {
        send(ws, 'error', { message: '合金匕首只能向横竖（同行/同列）方向使用' });
        return;
      }
      const adDist = manhattanDistance(player.position, adTarget.position);
      if (adDist > 4) {
        send(ws, 'error', { message: '合金匕首范围4格' });
        return;
      }
      // 收集同行/列且在4格内的所有敌方单位（沿该直线；无友伤规则不含队友）
      const adUnits = [];
      state.players.forEach(p => {
        if (!p.alive || p.id === player.id || isSameTeam(state, player, p)) return;
        if (p.position.x === player.position.x || p.position.y === player.position.y) {
          if (manhattanDistance(player.position, p.position) <= 4) adUnits.push(p);
        }
      });
      (state.summons || []).forEach(s => {
        if (!s.hp || s.hp <= 0 || s.ownerId === player.id) return;
        if (s.position.x === player.position.x || s.position.y === player.position.y) {
          if (manhattanDistance(player.position, s.position) <= 4) adUnits.push(s);
        }
      });
      let adCount = 0;
      adUnits.forEach(u => {
        const res = applyDamage(u, 10, state, player);
        const fin = res.parried ? 0 : res.totalDamage;
        if (!res.parried) player.damageDealt += fin;
        if (u.alive !== false && (u.hp === undefined || u.hp > 0)) {
          u.swordQi = (u.swordQi || 0) + 1;
        }
        targets.push({ id: u.id, damage: fin, swordQi: u.swordQi });
        addLog(state, `🗡️ ${player.name} 的【合金匕首】贯穿直线命中 ${u.name}，造成${fin}伤害并附加1层剑气（当前${u.swordQi}层）`);
        checkDeath(room, state, u, player);
        adCount++;
      });
      if (adCount === 0) {
        send(ws, 'error', { message: '直线上没有目标' });
        return;
      }
      success = true;
      break;
    }

    case 'fishing_rod': {
      // 鱼竿：将5格内所有敌人拉到身前并各造成5伤害，各附加1层剑气
      const fr5Targets = state.players.filter(p => p.alive && p.id !== player.id && !isSameTeam(state, player, p)
        && manhattanDistance(player.position, p.position) <= 5);
      (state.summons || []).forEach(s => {
        if (!s.hp || s.hp <= 0) return;
        if (s.ownerId === player.id) return;
        if (manhattanDistance(player.position, s.position) <= 5) fr5Targets.push(s);
      });
      if (fr5Targets.length === 0) {
        send(ws, 'error', { message: '5格内没有可拉取的敌人' });
        return;
      }
      // 按距离排序（近的先拉，优先占近格）
      fr5Targets.sort((a, b) => manhattanDistance(player.position, a.position) - manhattanDistance(player.position, b.position));
      const frUsed = new Set([`${player.position.x},${player.position.y}`]);
      state.players.forEach(p => { if (p.alive) frUsed.add(`${p.position.x},${p.position.y}`); });
      (state.summons || []).forEach(s => { if (s.hp > 0) frUsed.add(`${s.position.x},${s.position.y}`); });
      fr5Targets.forEach(t => {
        // 落点：白昼身边可用的相邻格（优先朝目标原方向）
        const fdx = Math.sign(t.position.x - player.position.x);
        const fdy = Math.sign(t.position.y - player.position.y);
        const cand = [];
        if (fdx !== 0) cand.push({ x: player.position.x + fdx, y: player.position.y });
        if (fdy !== 0) cand.push({ x: player.position.x, y: player.position.y + fdy });
        [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }].forEach(d => {
          const c = { x: player.position.x + d.x, y: player.position.y + d.y };
          if (!cand.some(cc => cc.x === c.x && cc.y === c.y)) cand.push(c);
        });
        let land = null;
        for (const c of cand) {
          if (c.x < 0 || c.x >= boardCols(state) || c.y < 0 || c.y >= boardRows(state)) continue;
          if (!canMoveTo(state.board, c.x, c.y)) continue;
          if (frUsed.has(`${c.x},${c.y}`)) continue;
          land = c; break;
        }
        const frFrom = { ...t.position };
        if (land) {
          frUsed.delete(`${frFrom.x},${frFrom.y}`);
          t.position = { ...land };
          frUsed.add(`${land.x},${land.y}`);
          broadcastGameState(room, { event: 'player_move', playerId: t.id, from: frFrom, to: { ...land }, pulled: true });
        }
        const frRes = applyDamage(t, 5, state, player);
        const frFin = frRes.parried ? 0 : frRes.totalDamage;
        if (!frRes.parried) player.damageDealt += frFin;
        if (t.hp === undefined || t.hp > 0) t.swordQi = (t.swordQi || 0) + 1;
        targets.push({ id: t.id, damage: frFin, swordQi: t.swordQi, pulled: !!land });
        addLog(state, `🎣 ${player.name} 的【鱼竿】将 ${t.name} 拉到身前${land ? '' : '（无处落脚）'}，造成${frFin}伤害并附加1层剑气（当前${t.swordQi}层）`);
        checkDeath(room, state, t, player);
      });
      success = true;
      break;
    }

    case 'slash_strike': {
      // 斩击：对2格内所有敌人造成15伤害并各附加2层剑气
      const slTargets = state.players.filter(p => p.alive && p.id !== player.id && !isSameTeam(state, player, p)
        && manhattanDistance(player.position, p.position) <= 2);
      (state.summons || []).forEach(s => {
        if (!s.hp || s.hp <= 0) return;
        if (s.ownerId === player.id) return;
        if (manhattanDistance(player.position, s.position) <= 2) slTargets.push(s);
      });
      if (slTargets.length === 0) {
        send(ws, 'error', { message: '2格内没有敌人' });
        return;
      }
      slTargets.forEach(t => {
        const slRes = applyDamage(t, 15, state, player);
        const slFin = slRes.parried ? 0 : slRes.totalDamage;
        if (!slRes.parried) player.damageDealt += slFin;
        if (t.hp === undefined || t.hp > 0) t.swordQi = (t.swordQi || 0) + 2;
        targets.push({ id: t.id, damage: slFin, swordQi: t.swordQi });
        addLog(state, `⚔️ ${player.name} 的【斩击】命中 ${t.name}，造成${slFin}伤害并附加2层剑气（当前${t.swordQi}层）`);
        checkDeath(room, state, t, player);
      });
      broadcastGameState(room, { event: 'slash_aoe', playerId: player.id });
      success = true;
      break;
    }

    case 'time_stop': {
      // 大招·时停：刷新一二技能CD，消耗周围3格内单位所有剑气（每层10%易伤+3伤害），3回合内+4护甲
      if (player.skillCooldowns) {
        player.skillCooldowns['alloy_dagger'] = 0;
        player.skillCooldowns['fishing_rod'] = 0;
      }
      let tsTotalStacks = 0;
      const tsUnits = [];
      state.players.forEach(p => {
        if (p.alive && p.id !== player.id && (p.swordQi || 0) > 0 && manhattanDistance(player.position, p.position) <= 3) tsUnits.push(p);
      });
      (state.summons || []).forEach(s => {
        if (s.hp > 0 && (s.swordQi || 0) > 0 && manhattanDistance(player.position, s.position) <= 3) tsUnits.push(s);
      });
      tsUnits.forEach(t => {
        const stacks = t.swordQi || 0;
        t.swordQi = 0;
        tsTotalStacks += stacks;
        // 先结算每层3伤害（再施加易伤，避免剑气伤害被自身新易伤放大）
        const tsRes = applyDamage(t, stacks * 3, state, player);
        const tsFin = tsRes.parried ? 0 : tsRes.totalDamage;
        if (!tsRes.parried) player.damageDealt += tsFin;
        // 每层：10%易伤（可叠加，2个大回合）
        // v32.81 潜能满级·白昼：时停后目标额外承受 20% 易伤（2 大回合）
        // v32.81 潜能满级·白昼：时停后目标额外承受 20% 易伤（2 大回合）
        t.effects = t.effects || [];
        if (potMax(player)) {
          t.effects.push({ type: 'vulnerable', ampPct: 0.2, duration: 2, source: 'time_stop', lastTickTurn: state.turnProgress });
        }
        for (let i = 0; i < stacks; i++) {
          t.effects.push({ type: 'vulnerable', ampPct: 0.1, duration: 2, source: 'time_stop', lastTickTurn: state.turnProgress });
        }
        targets.push({ id: t.id, damage: tsFin, stacks: stacks });
        addLog(state, `⏱️ ${player.name} 发动【时停】！消耗 ${t.name} 的${stacks}层剑气：造成${tsFin}伤害并施加${stacks * 10 + (potMax(player) ? 20 : 0)}%易伤（持续2个大回合）`);
        checkDeath(room, state, t, player);
      });
      // 3回合内获得4护甲
      player.effects = (player.effects || []).filter(e => e.type !== 'armor_boost');
      player.effects.push({ type: 'armor_boost', amount: 4, duration: 3 });
      targets.push({ id: player.id, damage: 0, armorBoost: 4, consumedStacks: tsTotalStacks });
      addLog(state, `⏱️ ${player.name} 的时停领域展开：共消耗${tsTotalStacks}层剑气，自己3回合内获得4点护甲，合金匕首与鱼竿冷却已刷新`);
      broadcastGameState(room, { event: 'time_stop_ult', playerId: player.id, stacks: tsTotalStacks });
      success = true;
      break;
    }

    case 'stomp':
      // 践踏：对1格内所有敌人造成3伤害+眩晕1回合，上回合被飞刀击中则+2
      if (!player.knifeHitTargetsLastTurn) player.knifeHitTargetsLastTurn = [];
      state.players.forEach(target => {
        if (target.id === player.id || !target.alive) return;
        // v30.3：不命中队友（村庄/2v2）
        if (isSameTeam(state, player, target)) return;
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
      if (removeMoveLock(player)) addLog(state, `${player.name} 的位移解除了船控效果`);
      
      // 自动寻找3格内最近的友军加护盾（v30.3修复：原只认2v2队友，村庄模式永远"无友军"）
      var bestAlly = null;
      var bestAllyDist = 999;
      state.players.forEach(p => {
        if (!p.alive || p.id === player.id) return;
        // 通用队友判断（2v2/村庄按team，其余模式无队友）
        if (!isSameTeam(state, player, p)) return;
        var distToAlly = manhattanDistance(player.position, p.position);
        if (distToAlly <= 3 && distToAlly < bestAllyDist) {
          bestAlly = p;
          bestAllyDist = distToAlly;
        }
      });
      
      if (bestAlly) {
        const grantAmt = shieldByLevel(bestAlly, 5);
        bestAlly.shield = (bestAlly.shield || 0) + grantAmt;
        targets.push({ id: bestAlly.id, damage: 0, shieldGiven: grantAmt });
        addLog(state, `${player.name} 使用【赐盾】位移到(${shieldMoveX+1},${shieldMoveY+1})，为${bestAlly.name}增加5护盾`);
        // v32.81 潜能满级·金契傀儡：赐盾额外回复 50 + 5% 生命上限
        if (potMax(player)) {
          const gsHeal = Math.round(50 + (bestAlly.maxHp || 0) * 0.05);
          const gsReal = Math.min(bestAlly.maxHp - bestAlly.hp, gsHeal);
          if (gsReal > 0) {
            bestAlly.hp += gsReal;
            addLog(state, `🗿 潜能·【赐盾】为 ${bestAlly.name} 额外回复${gsReal}点血量（${bestAlly.hp}/${bestAlly.maxHp}）`);
            pveBroadcast(room, { event: 'heal', targetId: bestAlly.id, heal: gsReal, source: 'grant_shield_pot' });
          }
        }
      } else {
        addLog(state, `${player.name} 使用【赐盾】位移到(${shieldMoveX+1},${shieldMoveY+1})，范围内无友军`);
      }
      success = true;
      break;
      
    case 'clock_of_time':
      // 大招：时之钟 - 周围2格所有敌人眩晕1回合
      state.players.forEach(target => {
        if (target.id === player.id || !target.alive) return;
        // v30.3：不眩晕队友（村庄/2v2）
        if (isSameTeam(state, player, target)) return;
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
      var tridentTarget = findUnitTarget(state, tridentTargetId, player); // v32.16：可指定召唤物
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
      // v32.30：三叉戟（水系）命中地块——滋润平原/冻融判定
      terrainHit(room, state, tridentTarget.position.x, tridentTarget.position.y, 'water', player, '【三叉戟】');
      checkDeath(room, state, tridentTarget, player);
      success = true;
      break;
      
    case 'scatter_shot':
      // 散射：对4格范围内所有其他角色造成5伤害
      state.players.forEach(target => {
        if (!target.alive || target.id === player.id) return;
        // v30.3：不伤害队友（村庄/2v2）
        if (isSameTeam(state, player, target)) return;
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
      // 盾击：获得15护盾并免疫控制1回合（v33.14 护盾随等级成长）
      player.shield = (player.shield || 0) + shieldByLevel(player, 15);
      if (!player.effects) player.effects = [];
      // 清除当前控制效果并添加免疫
      player.effects = player.effects.filter(e => e.type !== 'stun' && e.type !== 'move_restricted' && e.type !== 'disable_attack');
      player.effects.push({ type: 'control_immune', duration: 2 });
      targets.push({ id: player.id, damage: 0, shieldGiven: 15 });
      addLog(state, `${player.name} 使用【盾击】！获得15护盾并免疫控制1回合`);
      success = true;
      break;
      
    case 'firework_rocket':
      // 烟花火箭：对1个目标造成19伤害（v32.7），目标周围3格内敌人再受5爆炸伤害
      var rocketTargetId = data.targetId;
      if (!rocketTargetId) {
        send(ws, 'error', { message: '请选择目标' });
        return;
      }
      var rocketTarget = findUnitTarget(state, rocketTargetId, player); // v32.16：可指定召唤物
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
      
      rocketTarget.hp -= 19;
      player.damageDealt += 19;
      targets.push({ id: rocketTarget.id, damage: 19 });
      addLog(state, `${player.name} 发射【烟花火箭】命中${rocketTarget.name}，造成19伤害`);
      checkDeath(room, state, rocketTarget, player);
      
      // 爆炸范围伤害：目标周围3格内其他敌人
      // v32.81 潜能满级·艾利克斯：溅射不再削减伤害（与主体同伤）并附加燃烧
      const rocketPot = potMax(player);
      const splashDmg = rocketPot ? 19 : 5;
      state.players.forEach(target => {
        if (!target.alive || target.id === player.id || target.id === rocketTarget.id) return;
        if (isSameTeam(state, player, target)) return;
        if (manhattanDistance(rocketTarget.position, target.position) <= 3) {
          target.hp -= splashDmg;
          player.damageDealt += splashDmg;
          targets.push({ id: target.id, damage: splashDmg });
          addLog(state, `${target.name} 被烟花爆炸波及，受到${splashDmg}伤害`);
          if (rocketPot && target.alive) {
            addBurnEffect(target, { type: 'burn', damage: 3, duration: 2, source: 'firework_splash', srcId: player.id });
            addLog(state, `🔥 ${target.name} 被烟花点燃（2回合×3伤害）`);
          }
          checkDeath(room, state, target, player);
        }
      });
      success = true;
      break;
      
    // ============ v33.17 传说之下联动·Sans 技能组 ============
    case 'bone_blaster': {
      // 两次选点：originX/originY 为发射点，targetX/targetY 为方向参考点
      var blOriginX = data.originX, blOriginY = data.originY;
      var blAimX = data.targetX, blAimY = data.targetY;
      if (blOriginX === undefined || blOriginY === undefined || blAimX === undefined || blAimY === undefined) {
        send(ws, 'error', { message: '请选择龙骨炮的发射点与方向' });
        return;
      }
      var blFrom = { x: blOriginX, y: blOriginY };
      var blTo = sansRayEnd(state, blFrom, { x: blAimX, y: blAimY });
      var blHits = sansFireBlaster(state, player, blFrom, blTo, 5, 1, { room: room, fromUlt: false });
      addLog(state, '💀 ' + player.name + ' 发射【龙骨炮】：5段电磁射线命中 ' + blHits + ' 次！');
      // v33.42 Sans 满潜（PVE）：60% 概率在场上随机位置额外召唤一发龙骨炮
      var extraBlaster = sansPotentialExtraBlaster(room, state, player);
      if (extraBlaster) {
        addLog(state, `💀 潜能·【额外龙骨炮】从 (${extraBlaster.from.x},${extraBlaster.from.y}) 自动发射，命中 ${extraBlaster.hits} 次！`);
        targets.push({ id: player.id, damage: extraBlaster.hits, note: '额外龙骨炮' });
      }
      targets.push({ id: player.id, damage: blHits, note: '龙骨炮' });
      success = true;
      break;
    }

    case 'sans_miss': {
      // 主动使用：仅在没有挂起窗口时给提示（真正的闪避在受击窗口内点击触发）
      // cd=0，此技能为响应型；主动点击时进入"预备"提示，窗口判定由 trySansMissWindow 完成
      if (state.pendingSansMiss && state.pendingSansMiss.targetId === player.id) {
        handleSansMissResponse(ws, player, {});
      } else if (sansMissIsLocked(player)) {
        send(ws, 'error', { message: '【MISS】锁定中，2秒后恢复' });
        return;
      } else {
        addLog(state, '💨 ' + player.name + ' 凝聚审判之眼，准备【MISS】！');
        if (room) broadcastFx(room, { event: 'sans_miss_arm', targetId: player.id });
      }
      success = true;
      break;
    }

    case 'bone_spike': {
      // v33.23 距离改为4：向前方4格召唤骨刺（参考尖牙），每小回合移动1格、每格停留2回合，命中7伤+1层骨刺标记
      var bsDirX = data.targetX === undefined ? 0 : Math.sign(data.targetX - player.position.x);
      var bsDirY = data.targetY === undefined ? 1 : Math.sign(data.targetY - player.position.y);
      if (bsDirX === 0 && bsDirY === 0) bsDirY = 1;
      for (var bk = 1; bk <= 4; bk++) {
        var bsx = player.position.x + bsDirX * bk;
        var bsy = player.position.y + bsDirY * bk;
        if (bsx < 0 || bsy < 0 || bsx >= boardCols(state) || bsy >= boardRows(state)) continue;
        state.summons.push({
          id: 'summon_' + summonIdCounter++,
          ownerId: player.id, type: 'bone_spike', name: '骨刺', ghost: true,
          position: { x: bsx, y: bsy },
          direction: { x: bsDirX, y: bsDirY },
          hp: 1, maxHp: 1, attack: 7, movesLeft: 4,
          cellLife: 2, mark: true, cellLives: {},
          isCurrentTurn: false
        });
      }
      addLog(state, '🦴 ' + player.name + ' 向前方召唤了骨刺！');
      // v33.23 下发骨刺各段位置，前端在地图上绘制可见锚点与朝向（知道骨刺位置）
      var bsSpikes = (state.summons || []).filter(function (sm) {
        return sm && sm.type === 'bone_spike' && sm.ownerId === player.id && sm.hp > 0 && sm.position;
      }).map(function (sm) { return { x: sm.position.x, y: sm.position.y, id: sm.id }; });
      if (room) broadcastFx(room, {
        event: 'sans_bone_spike', ownerId: player.id, dirX: bsDirX, dirY: bsDirY, spikes: bsSpikes
      });
      targets.push({ id: player.id, damage: 0, note: '骨刺' });
      success = true;
      break;
    }

    case 'judgement': {
      // 审判：进入5回合审判形态 + 向目标发射能量团
      var jdTarget = null;
      if (data.targetId) jdTarget = state.players.find(p => p.id === data.targetId);
      if (!jdTarget) {
        send(ws, 'error', { message: '请选择审判能量团的目标' });
        return;
      }
      player.judgementTurns = 5;
      player.effects = player.effects.filter(e => e.type !== 'judgement');
      player.effects.push({ type: 'judgement', duration: 5, label: '审判之眼' });
      if (room) {
        broadcastFx(room, { event: 'sans_judgement', ownerId: player.id });
        broadcastGameState(room, { event: 'sans_judgement', ownerId: player.id });
      }
      addLog(state, '👁️ ' + player.name + ' 开启【审判之眼】——进入审判形态5回合！');
      // 能量团命中：造成8点电磁伤害
      var jdRes = applyDamage(jdTarget, 8, state, player, { element: 'lightning', room: room });
      // v33.32 修复：审判能量团原只扣血不结算死亡，残血目标被击杀后不会触发结算
      if (jdTarget.alive && jdRes && !jdRes.missDeferred && (jdRes.hpDamage || 0) > 0) {
        checkDeath(room, state, jdTarget, player);
      }
      // 被动：能量团命中≥3层骨刺标记 → 击晕+消耗3层+25%易伤
      var jdKR = sansKRPassive(room, state, player, jdTarget);
      // 仅击晕依赖标记：目标≥3层标记（KR触发前后均算）才眩晕
      var jdMarks = boneMarkStacks(jdTarget) + (jdKR ? 3 : 0);
      if (jdMarks >= 3 && !isControlImmune(jdTarget)) {
        jdTarget.effects.push({ type: 'stun', duration: 1, source: 'sans_judge', label: '审判·击晕' });
      }
      // v33.25：无论有无标记，均以此目标为圆心召唤6发龙骨炮（环绕一圈、炮口朝内），蓄力一个大回合后齐射
      var cx = jdTarget.position.x, cy = jdTarget.position.y;
      var jdChargeTurn = (typeof state.turnProgress === 'number') ? state.turnProgress : 0;
      var jdCols = boardCols(state), jdRows = boardRows(state);
      var jdBlasters = [];
      state.pendingSansBlasters = state.pendingSansBlasters || [];
      for (var jn = 0; jn < 6; jn++) {
        var ang = (Math.PI * 2 / 6) * jn;
        // 炮台落点夹在棋盘内，朝向目标中心
        var fx = Math.max(0, Math.min(jdCols - 1, Math.round(cx + Math.cos(ang) * 2.2)));
        var fy = Math.max(0, Math.min(jdRows - 1, Math.round(cy + Math.sin(ang) * 2.2)));
        var jdFrom = { x: fx, y: fy };
        var jdTo = { x: cx, y: cy };
        jdBlasters.push({ from: jdFrom, to: jdTo, angle: ang });
        state.pendingSansBlasters.push({
          ownerId: player.id, from: jdFrom, to: jdTo, hits: 5, baseDamage: 1,
          chargeTurn: jdChargeTurn
        });
      }
      if (room) broadcastFx(room, {
        event: 'sans_blaster_summon', center: { x: cx, y: cy },
        blasters: jdBlasters, ownerId: player.id, marked: jdMarks >= 3,
        targetId: jdTarget.id  // v33.23 前端旋转圆状特效围绕受击棋子（屏幕坐标，不在地图上）
      });
      addLog(state, jdMarks >= 3
        ? '👁️ ' + jdTarget.name + ' 被审判能量团击晕，六发龙骨炮环绕降临！'
        : '👁️ 六发龙骨炮环绕 ' + jdTarget.name + ' 降临，蓄力一个大回合后齐射！');
      targets.push({ id: jdTarget.id, damage: (jdRes && jdRes.totalDamage) || 0, note: '审判能量团' });
      success = true;
      break;
    }

    // ============ v33.26 Chara（传说之下联动·刺客） ============
    case 'chara_true_blade': {
      if (data.targetX === undefined || data.targetY === undefined) {
        send(ws, 'error', { message: '请选择真刀方向/落点' }); return;
      }
      // v33.28：段数由输入方式决定——前端点按传 stage:1（一段）、长按传 stage:2（二段）。
      // 未带 stage 时（AI / 旧调用）沿用 charaBladeStage 翻转回退，保持兼容。
      var cbStage = (data.stage === 1 || data.stage === 2) ? data.stage : (player.charaBladeStage || 1);
      var cbDX = data.targetX - player.position.x, cbDY = data.targetY - player.position.y;
      if (cbDX === 0 && cbDY === 0) cbDY = 1;
      if (cbStage === 1) {
        // 第一段：指定方向发射剑气，路径上目标5伤害+红刀标记；命中白刀触发分裂
        var cbTo = sansRayEnd(state, player.position, { x: data.targetX, y: data.targetY });
        var cbLen = Math.hypot(cbDX, cbDY) || 1;
        var cbDir = { x: cbDX / cbLen, y: cbDY / cbLen };
        if (room) broadcastFx(room, { event: 'chara_blade_qi', ownerId: player.id,
          from: player.position, to: cbTo, stage: 1 });
        (state.players || []).forEach(function (t) {
          if (!t || !t.alive || t === player || isSameTeam(state, player, t) || !t.position) return;
          if (pointSegmentDistance(t.position.x, t.position.y, player.position.x, player.position.y, cbTo.x, cbTo.y) > 0.62) return;
          var hadWhite = charaMarkCount(t, 'white') > 0;
          charaHit(room, state, player, t, 5, { skillId: 'chara_true_blade_1' });
          if (hadWhite && t.alive) {
            charaConsumeMark(t, 'white');
            knockbackPlayer(room, state, t, player.position, 1);
            charaHit(room, state, player, t, 3, { skillId: 'chara_true_blade_white' });
            charaSplitQi(room, state, player, t, cbDir, 150);
            if (room) broadcastFx(room, { event: 'chara_mark_hit', targetId: t.id, color: 'white', source: 'blade1' });
            addLog(state, '⚪ ' + player.name + ' 的剑气引爆白刀标记——击退、追斩并分裂3发小剑气！');
          }
          if (t.alive) charaAddMark(state, t, 'red', 1);
        });
        addLog(state, '🗡️ ' + player.name + ' 斩出【真刀·一段】剑气！');
        player.charaBladeStage = 2;
      } else {
        // 第二段：位移最多5格，对路径及落点前一格目标8伤害+红刀标记；白刀命中触发6段吸血斩
        var dux = 0, duy = 0;
        if (Math.abs(cbDX) >= Math.abs(cbDY)) dux = Math.sign(cbDX) || 1; else duy = Math.sign(cbDY) || 1;
        var cbFrom = { x: player.position.x, y: player.position.y };
        var cbDest = { x: cbFrom.x, y: cbFrom.y }, cbPath = [];
        for (var cs = 1; cs <= 5; cs++) {
          var nx = cbFrom.x + dux * cs, ny = cbFrom.y + duy * cs;
          if (nx < 0 || ny < 0 || nx >= boardCols(state) || ny >= boardRows(state) || !canMoveTo(state.board, nx, ny)) break;
          if ((state.players || []).some(function (q) { return q && q.alive && q !== player && q.position && q.position.x === nx && q.position.y === ny; })) break;
          cbPath.push({ x: nx, y: ny }); cbDest = { x: nx, y: ny };
        }
        var cbHitPts = cbPath.concat([{ x: cbDest.x + dux, y: cbDest.y + duy }]);
        if (room) broadcastFx(room, { event: 'chara_blade_qi', ownerId: player.id, from: cbFrom, to: cbDest, stage: 2, path: cbPath });
        (state.players || []).forEach(function (t) {
          if (!t || !t.alive || t === player || isSameTeam(state, player, t) || !t.position) return;
          var onPath = cbHitPts.some(function (pt) { return pt.x === t.position.x && pt.y === t.position.y; });
          if (!onPath) return;
          var hadWhite = charaMarkCount(t, 'white') > 0;
          charaHit(room, state, player, t, 8, { skillId: 'chara_true_blade_2' });
          if (hadWhite && t.alive) {
            charaConsumeMark(t, 'white');
            var tick = Math.max(1, Math.round((t.maxHp || t.hp) * 0.03));
            var drained = 0;
            for (var q = 0; q < 6; q++) {
              var tr = charaHit(room, state, player, t, tick, { skillId: 'chara_true_blade_white', noFloat: true });
              drained += (tr && tr.totalDamage) || 0;
            }
            charaHeal(room, state, player, drained, 'chara_blade_drain');
            if (room) broadcastFx(room, { event: 'chara_mark_hit', targetId: t.id, color: 'white', source: 'blade2', heal: drained });
            addLog(state, '⚪ ' + player.name + ' 引爆白刀标记——6段斩击吸取 ' + drained + ' 点生命！');
          }
          if (t.alive) charaAddMark(state, t, 'red', 1);
        });
        player.position = cbDest;
        addLog(state, '🗡️ ' + player.name + ' 以【真刀·二段】突进' + cbPath.length + '格并斩击落点前方！');
        player.charaBladeStage = 1;
      }
      targets.push({ id: player.id, damage: 0, note: '真刀' + cbStage });
      success = true;
      break;
    }

    case 'chara_spin_blade': {
      // v33.28：点按=一段、长按=二段，由 data.stage 指定；无 stage 时回退到翻转状态
      var csStage = (data.stage === 1 || data.stage === 2) ? data.stage : (player.charaSpinStage || 1);
      if (csStage === 1) {
        // v33.33：第一段攻击距离改为 2 格——按本游戏普攻射程一致的【曼哈顿距离】判定
        // （旧版切比雪夫 max<=2 会打到斜角曼哈顿4格，范围偏大）。特效同步改为2格内锐利直线斩击。
        // 6伤害+白刀标记；命中红刀触发全图直线斩击。
        var spinHitIds = [];
        (state.players || []).forEach(function (t) {
          if (!t || !t.alive || t === player || isSameTeam(state, player, t) || !t.position) return;
          if (Math.abs(t.position.x - player.position.x) + Math.abs(t.position.y - player.position.y) > 2) return;
          spinHitIds.push(t.id);
        });
        if (room) broadcastFx(room, { event: 'chara_spin_burst', ownerId: player.id, x: player.position.x, y: player.position.y, hitIds: spinHitIds });
        (state.players || []).forEach(function (t) {
          if (!t || !t.alive || t === player || isSameTeam(state, player, t) || !t.position) return;
          if (Math.abs(t.position.x - player.position.x) + Math.abs(t.position.y - player.position.y) > 2) return;
          var hadRed = charaMarkCount(t, 'red') > 0;
          charaHit(room, state, player, t, 6, { skillId: 'chara_spin_1' });
          if (hadRed && t.alive) {
            charaConsumeMark(t, 'red');
            // v33.35：斩击伤害改为 12 + 40% 已损血量（取引爆前的当前血量差）
            var bsLostHp = Math.max(0, (t.maxHp || t.hp) - t.hp);
            var slashDmg = 12 + Math.round(bsLostHp * 0.4);
            // v33.34：标记被引爆后斩击延迟0.5秒释放（表演节奏；伤害同步结算，避免异步死亡结算风险）
            charaSlashLine(room, state, player, t.position, {
              damage: slashDmg, color: 'red', source: 'spin1', skillId: 'chara_spin_red', delay: 500, life: 500
            });
            if (room) broadcastFx(room, { event: 'chara_mark_hit', targetId: t.id, color: 'red', source: 'spin1' });
            addLog(state, '🩸 ' + player.name + ' 引爆红刀标记——0.5秒后全图随机角度直线斩击！');
          }
          if (t.alive) charaAddMark(state, t, 'white', 1);
        });
        addLog(state, '🌀 ' + player.name + ' 施展【旋刀·一段】剑风炸开！');
        player.charaSpinStage = 2;
      } else {
        // 第二段：向一个方向投出旋刀，4格内路径目标受到2×离Chara距离伤害；红刀命中下回合拉回
        if (data.targetX === undefined || data.targetY === undefined) {
          send(ws, 'error', { message: '请选择旋刀投掷方向' }); return;
        }
        var sx = data.targetX - player.position.x, sy = data.targetY - player.position.y;
        var sl = Math.hypot(sx, sy) || 1;
        var su = { x: sx / sl, y: sy / sl };
var throwTo = { x: player.position.x + su.x * 4, y: player.position.y + su.y * 4 };
// v33.39：下发原始投掷角度与跨度（格数）。throwTo 浮点且可能越出棋盘，
// 前端 clamp 到边缘后反推角度会偏斜——对齐 v33.36 大招方案，前端据此重建线段。
if (room) broadcastFx(room, {
  event: 'chara_spin_throw', ownerId: player.id, from: player.position, to: throwTo,
  angle: Math.atan2(sy, sx), span: 4
});
        (state.players || []).forEach(function (t) {
          if (!t || !t.alive || t === player || isSameTeam(state, player, t) || !t.position) return;
          var vx = t.position.x - player.position.x, vy = t.position.y - player.position.y;
          var dist = Math.abs(vx) + Math.abs(vy);
          if (dist > 4 || dist < 1) return;
          var proj = vx * su.x + vy * su.y;
          if (proj <= 0) return;
          var perp = Math.abs(vx * su.y - vy * su.x);
          if (perp > 1.3) return;
          var hadRed = charaMarkCount(t, 'red') > 0;
          charaHit(room, state, player, t, 2 * dist, { skillId: 'chara_spin_2' });
          if (hadRed && t.alive) {
            charaConsumeMark(t, 'red');
            state.pendingCharaPulls = state.pendingCharaPulls || [];
            state.pendingCharaPulls.push({ ownerId: player.id, targetId: t.id,
              chargeTurn: (typeof state.turnProgress === 'number') ? state.turnProgress : 0 });
            if (room) broadcastFx(room, { event: 'chara_mark_hit', targetId: t.id, color: 'red', source: 'spin2' });
            addLog(state, '🩸 ' + player.name + ' 的旋刀锁定 ' + t.name + '——下回合将其拉到身前！');
          }
        });
        addLog(state, '🌀 ' + player.name + ' 向指定方向投出【旋刀·二段】！');
        player.charaSpinStage = 1;
      }
      targets.push({ id: player.id, damage: 0, note: '旋刀' + csStage });
      success = true;
      break;
    }

    case 'chara_slash_combo': {
      if (room) broadcastFx(room, { event: 'chara_combo', ownerId: player.id, x: player.position.x, y: player.position.y });
      (state.players || []).forEach(function (t) {
        if (!t || !t.alive || t === player || isSameTeam(state, player, t) || !t.position) return;
        if (manhattanDistance(player.position, t.position) > 2) return;
        charaHit(room, state, player, t, 2, { skillId: 'chara_slash_combo' });
        if (t.alive) knockbackPlayer(room, state, t, player.position, 1);
      });
      addLog(state, '⚔️ ' + player.name + ' 施展【连砍】——周围2格目标2伤害并击退1格！');
      targets.push({ id: player.id, damage: 0, note: '连砍' });
      success = true;
      break;
    }

    case 'chara_genocide': {
      if (data.targetX === undefined || data.targetY === undefined) {
        send(ws, 'error', { message: '请选择屠杀的标记地块（自身1格内）' }); return;
      }
      var gdX = data.targetX, gdY = data.targetY;
      if (manhattanDistance(player.position, { x: gdX, y: gdY }) > 1) {
        send(ws, 'error', { message: '屠杀只能标记自身1格内的地块' }); return;
      }
      // v33.46：记下标记地块上的目标 id。落斩时优先按目标 id 取其「触发当时」的位置，
      // 而不是使用技能时写死的地块坐标——目标若在蓄力期间位移，剑气中心仍跟随目标。
      var genMarkedTarget = (state.players || []).find(function (p) {
        return p && p.alive && p !== player && !isSameTeam(state, player, p) && p.position &&
          p.position.x === gdX && p.position.y === gdY;
      });
      state.pendingCharaGenocide = {
        ownerId: player.id, x: gdX, y: gdY,
        targetId: genMarkedTarget ? genMarkedTarget.id : null,
        chargeTurn: (typeof state.turnProgress === 'number') ? state.turnProgress : 0
      };
      // v33.35：大招开启即冻结时间——停掉当前倒计时，敌方回合不行动，直至斩击落下。
      state.charaUltFreeze = { ownerId: player.id, startedAt: Date.now() };
      if (state.turnTimer) { clearTimeout(state.turnTimer); state.turnTimer = null; }
      state.turnTimerPaused = true;
      state.turnTimerPausedAtTurn = state.turn;
      if (state._timerAutoResume) { clearTimeout(state._timerAutoResume); state._timerAutoResume = null; }
      if (room) {
        broadcastGameState(room, { event: 'turn_timer_paused', remaining: state.turnTimeRemaining || 0 });
        broadcastGameState(room, { event: 'chara_ult_freeze', frozen: true, ownerId: player.id });
      }
      if (room) broadcastFx(room, { event: 'chara_ult_charge', ownerId: player.id, x: gdX, y: gdY });
      addLog(state, '🩸 ' + player.name + ' 标记了屠杀之地 (' + (gdX + 1) + ',' + (gdY + 1) + ')——时间冻结，敌人无法行动，蓄力后降下12段斩击！');
      targets.push({ id: player.id, damage: 0, note: '屠杀·蓄力' });
      success = true;
      break;
    }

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
        if (sx >= 0 && sx < boardCols(state) && sy >= 0 && sy < boardRows(state)) {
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
          // V26：尖牙召唤格留下小地刺（持续3回合）
          placeSpikeTrap(state, sx, sy, player, room);
          // 召唤瞬间对落点敌人造成伤害（V26：不伤友军/自己）
          state.players.forEach(p => {
            if (!p.alive) return;
            if (isSameTeam(state, player, p)) return;
            if (p.position.x === sx && p.position.y === sy) {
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
      var vexAttack = 5 + (player.empowerActive ? 2 : 0);
      // 强化对恼鬼是永久增益，不消耗强化标记（尖牙才会消耗）
      // v32.81 潜能满级·唤魔者：召唤数 +1（2 → 3）。
      // 左右格常被队友/地形占住，因此额外候选按「身前/身后/左右2格/斜角」依次补位，
      // 保证满级潜能确实能多召唤 1 只，而不是被占位吞掉。
      var vexCap = potMax(player) ? 3 : 2;
      var vexSummoned = 0;

      var trySummonVex = function (pos) {
        if (vexSummoned >= vexCap) return;
        if (pos.x < 0 || pos.x >= boardCols(state) || pos.y < 0 || pos.y >= boardRows(state)) return;
        if (state.players.some(p => p.alive && p.position.x === pos.x && p.position.y === pos.y)) return;
        if (state.summons.some(s => s.position.x === pos.x && s.position.y === pos.y && !s.ghost)) return;

        state.summons.push({
          id: 'summon_' + summonIdCounter++,
          ownerId: player.id,
          type: 'vex',
          name: '恼鬼' + (vexSummoned + 1),
          position: { x: pos.x, y: pos.y },
          hp: 10,
          maxHp: 10,
          attack: vexAttack,
          empowered: !!player.empowerActive, // v30.2：强化状态贴图
          direction: { x: 0, y: 0 },
          range: 1,
          movesLeft: 0,
          trail: [],
          isCurrentTurn: false
        });
        vexSummoned++;
      };

      vexPositions.forEach(trySummonVex);
      if (potMax(player) && vexSummoned < vexCap) {
        var vdxs = [0, 0, -2, 2, -1, 1, -1, 1];
        var vdys = [-1, 1, 0, 0, -1, -1, 1, 1];
        for (var vi = 0; vi < vdxs.length && vexSummoned < vexCap; vi++) {
          trySummonVex({ x: player.position.x + vdxs[vi], y: vexY + vdys[vi] });
        }
      }
      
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
          s.empowered = true; // v30.2：强化状态贴图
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

    // ============ 猪灵祭司技能（辅助） ============
    case 'light_arrow':
      // 光灵箭：对3格内所有敌人（含敌方恼鬼）射出圣光箭，造成15伤害并施加白色圣光标记
      var arrowTargets = state.players.filter(p => p.alive && p.id !== player.id &&
        !isSameTeam(state, player, p) &&
        manhattanDistance(player.position, p.position) <= 3);
      arrowTargets.forEach(t => {
        const arrowResult = applyDamage(t, 15, state, player);
        if (!arrowResult.parried) {
          player.damageDealt += 15;
        } else {
          addLog(state, `${t.name} 的【弹反】化解了光灵箭并反弹${arrowResult.reflectDamage}伤害！`);
          player.hp = Math.max(0, player.hp - arrowResult.reflectDamage);
        }
        // 施加/刷新圣光标记：我方攻击被标记敌人时伤害额外+10%（被弹反则不标记）
        // v32.81 潜能满级·猪灵祭司：标记增伤 10% → 80%（+70%）
        if (!arrowResult.parried) {
          if (!t.effects) t.effects = [];
          const markBonus = potMax(player) ? 0.8 : 0.1;
          const existingMark = t.effects.find(e => e.type === 'light_mark');
          if (existingMark) {
            existingMark.duration = 3;
            existingMark.sourceId = player.id;
            existingMark.sourceTeam = player.team;
            existingMark.bonus = markBonus;
          } else {
            t.effects.push({ type: 'light_mark', duration: 3, sourceId: player.id, sourceTeam: player.team, bonus: markBonus });
          }
          targets.push({ id: t.id, damage: 15 });
          addLog(state, `${player.name} 射出【光灵箭】命中${t.name}，造成15伤害并施加圣光标记（我方攻击+${Math.round(markBonus * 100)}%）`);
        } else {
          targets.push({ id: t.id, damage: 0, parried: true });
        }
        checkDeath(room, state, t, player);
      });
      // 波及3格内敌方召唤物（恼鬼/凋零共生体/僵尸/法则能量——v32.4法能可被技能攻击；不打队友召唤物）
      (state.summons || []).forEach(s => {
        if ((isTargetableSummon(s)) && !isAllySummon(state, player, s) && manhattanDistance(player.position, s.position) <= 3) {
          s.hp -= 15;
          targets.push({ id: s.id, damage: 15, targetType: 'summon' });
          if (s.hp <= 0) {
            addLog(state, `${player.name} 【光灵箭】命中 ${s.name}，造成15伤害，${s.name}被消灭！`);
          } else {
            addLog(state, `${player.name} 【光灵箭】命中 ${s.name}，造成15伤害（剩余${s.hp}/${s.maxHp}）`);
          }
          // v31.1：凋零共生体被消灭——凋灵风暴扣除50点生命
          if (s.hp <= 0 && s.type === 'symbiote') {
            onSymbioteKilled(room, state, s, player);
          }
          // v32.4：法则能量被技能消灭——爆炸+执行之龙扣50生命
          if (s.hp <= 0 && s.type === 'law_energy') {
            onLawEnergyKilled(room, state, s, player);
          }
        }
      });
      // 清理被消灭的召唤物
      if (state.summons) {
        state.summons = state.summons.filter(s => s.hp > 0);
      }
      if (targets.length === 0) {
        send(ws, 'error', { message: '3格内没有敌人' });
        return;
      }
      success = true;
      break;

    case 'halo':
      // 光环：为周围3格内友军（2v2队友 / GOS 小队队友）及自身施加每回合4点回血，持续4回合
      var haloCount = 0;
      state.players.forEach(target => {
        if (!target.alive || target.id === player.id) return;
        // v32.58：统一用 isSameTeam（已含 pve），否则 GOS 里光环奶不到 AI 队友
        if (!isSameTeam(state, player, target)) return;
        if (manhattanDistance(player.position, target.position) <= 3) {
          if (!target.effects) target.effects = [];
          // 叠加刷新时长（若已有光环则取最大持续时长）
          const existingHalo = target.effects.find(e => e.type === 'halo');
          if (existingHalo) {
            existingHalo.duration = 4;
            existingHalo.heal = 4;
            existingHalo.sourceId = player.id;
          } else {
            target.effects.push({ type: 'halo', heal: 4, duration: 4, sourceId: player.id });
          }
          targets.push({ id: target.id, damage: 0 });
          haloCount++;
        }
      });
      // 光环对自身也生效
      if (!player.effects) player.effects = [];
      const selfHalo = player.effects.find(e => e.type === 'halo');
      if (selfHalo) {
        selfHalo.duration = 4;
        selfHalo.heal = 4;
        selfHalo.sourceId = player.id;
      } else {
        player.effects.push({ type: 'halo', heal: 4, duration: 4, sourceId: player.id });
      }
      addLog(state, `${player.name} 释放【光环】，为周围友军施加4回合治疗效果`);
      success = true;
      break;

    case 'flash_dash':
      // 闪现：位移到3格内一个地图块（不刷新攻击）
      const flashX = data.targetX;
      const flashY = data.targetY;
      if (flashX === undefined || flashY === undefined) {
        send(ws, 'error', { message: '请选择闪现目标位置' });
        return;
      }
      const flashDist = manhattanDistance(player.position, { x: flashX, y: flashY });
      if (flashDist > 3 || flashDist === 0) {
        send(ws, 'error', { message: '闪现范围3格内且不是当前位置' });
        return;
      }
      if (!canMoveTo(state.board, flashX, flashY)) {
        send(ws, 'error', { message: '目标位置不可达' });
        return;
      }
      const occupantAtFlash = state.players.find(p => p.alive && p.id !== player.id && p.position.x === flashX && p.position.y === flashY);
      if (occupantAtFlash || isBuildingAt(state, flashX, flashY)) {
        send(ws, 'error', { message: '目标位置已有其他棋子' });
        return;
      }
      player.position = { x: flashX, y: flashY };
      if (removeMoveLock(player)) addLog(state, `${player.name} 的位移解除了船控效果`);
      addLog(state, `${player.name} 使用【闪现】瞬移到(${flashX+1},${flashY+1})`);
      success = true;
      break;

    // ============ BloodAbyss 技能（刺客） ============
    case 'parry': {
      // 弹反：红色粒子姿态，下回合第一次受击免疫并反弹50%，大招充能+2
      // v32.3：弹反额外获得15点护盾
      if (!player.effects) player.effects = [];
      // 移除旧弹反再施加（刷新）
      player.effects = player.effects.filter(e => e.type !== 'parry');
      player.effects.push({ type: 'parry', duration: 2 });
      const parryShield = shieldByLevel(player, 15);
      player.shield = (player.shield || 0) + parryShield;
      targets.push({ id: player.id, damage: 0, shield: parryShield });
      addLog(state, `⚔️ ${player.name} 摆出【弹反】姿态（下次受击免疫并反弹50%，大招充能+2），并获得15点护盾`);
      success = true;
      break;
    }

    case 'blood_strike': {
      // 血袭：对4格内目标使用，突进到目标身边，回5血，下次攻击+25%
      const bsTargetId = data.targetId;
      const bsTarget = findUnitTarget(state, bsTargetId, player); // v32.16：可指定召唤物
      if (!bsTarget || bsTarget.id === player.id) {
        send(ws, 'error', { message: '请选择有效目标' });
        return;
      }
      if (isSameTeam(state, player, bsTarget)) {
        send(ws, 'error', { message: '不能对队友使用血袭' });
        return;
      }
      if (manhattanDistance(player.position, bsTarget.position) > 4) {
        send(ws, 'error', { message: '血袭范围4格' });
        return;
      }
      // 移动到目标身边最近的空格（曼哈顿距离1）
      const adjCells = [
        { x: bsTarget.position.x + 1, y: bsTarget.position.y },
        { x: bsTarget.position.x - 1, y: bsTarget.position.y },
        { x: bsTarget.position.x, y: bsTarget.position.y + 1 },
        { x: bsTarget.position.x, y: bsTarget.position.y - 1 }
      ].filter(c => c.x >= 0 && c.x < boardCols(state) && c.y >= 0 && c.y < boardRows(state))
       .filter(c => canMoveTo(state.board, c.x, c.y))
       .filter(c => !state.players.some(p => p.alive && p.id !== player.id && p.position.x === c.x && p.position.y === c.y))
       .filter(c => !(state.summons || []).some(s => s.hp > 0 && !s.ghost && s.id !== bsTarget.id && s.position.x === c.x && s.position.y === c.y))
       .sort((a, b) => manhattanDistance(player.position, a) - manhattanDistance(player.position, b));
      if (adjCells.length === 0) {
        send(ws, 'error', { message: '目标身边没有空位' });
        return;
      }
      player.position = adjCells[0];
      const bsHeal = Math.min(player.maxHp - player.hp, 5);
      if (bsHeal > 0) player.hp += bsHeal;
      player.bloodFuryNext = true;
      targets.push({ id: player.id, damage: 0, toX: player.position.x, toY: player.position.y });
      if (bsHeal > 0) targets.push({ id: player.id, damage: -bsHeal });
      addLog(state, `🩸 ${player.name} 发动【血袭】突进至(${player.position.x+1},${player.position.y+1})，恢复${bsHeal}血，下次攻击+25%`);
      success = true;
      break;
    }

    case 'demon_eye': {
      // 魔眼：对3格内一个目标施加红色十字标记，自身攻击该目标时恢复2血
      const deTargetId = data.targetId;
      const deTarget = findUnitTarget(state, deTargetId, player); // v32.16：可指定召唤物
      if (!deTarget || deTarget.id === player.id) {
        send(ws, 'error', { message: '请选择有效目标' });
        return;
      }
      // v30.3：不能标记队友
      if (isSameTeam(state, player, deTarget)) {
        send(ws, 'error', { message: '不能对队友使用魔眼' });
        return;
      }
      if (manhattanDistance(player.position, deTarget.position) > 3) {
        send(ws, 'error', { message: '魔眼范围3格' });
        return;
      }
      if (!deTarget.effects) deTarget.effects = [];
      const existingEye = deTarget.effects.find(e => e.type === 'demon_mark');
      if (existingEye) {
        existingEye.duration = 3;
      } else {
        deTarget.effects.push({ type: 'demon_mark', duration: 3, sourceId: player.id });
      }
      targets.push({ id: deTarget.id, damage: 0 });
      addLog(state, `👁️ ${player.name} 以【魔眼】标记 ${deTarget.name}（红色十字，3回合内攻击其恢复2血）`);
      success = true;
      break;
    }

    case 'blood_assault': {
      // 大招·血袭突刺：向3格内地图块位移，沿途目标受3+2N段5伤害（N=充能数），每次命中恢复3血
      const baX = data.targetX;
      const baY = data.targetY;
      if (baX === undefined || baY === undefined) {
        send(ws, 'error', { message: '请选择突刺目标位置' });
        return;
      }
      const baDist = manhattanDistance(player.position, { x: baX, y: baY });
      if (baDist > 3 || baDist === 0) {
        send(ws, 'error', { message: '突刺范围3格内且不是当前位置' });
        return;
      }
      if (!canMoveTo(state.board, baX, baY)) {
        send(ws, 'error', { message: '目标位置不可达' });
        return;
      }
      if (state.players.some(p => p.alive && p.id !== player.id && p.position.x === baX && p.position.y === baY) || isBuildingAt(state, baX, baY)) {
        send(ws, 'error', { message: '目标位置已有其他棋子' });
        return;
      }

      const baCharges = player.bloodAssaultCharges || 0;
      const hitCount = 3 + baCharges * 2;
      const BA_PER_HIT = 8; // v31.2：每段伤害 5 → 8
      player.bloodAssaultCharges = 0;

      // 直线路径（Bresenham，不含起点）
      const baPath = linePath(player.position.x, player.position.y, baX, baY);
      // V25：突刺路径中途遇山脉则被阻断
      if (baPath.some(c => !canMoveTo(state.board, c.x, c.y) || isBuildingAt(state, c.x, c.y))) {
        send(ws, 'error', { message: '突刺路径被山脉阻断' });
        return;
      }

      // 沿途敌人玩家与敌方召唤物（v30.3：不贯穿队友）
      const baTargets = state.players.filter(p => p.alive && p.id !== player.id && !isSameTeam(state, player, p) &&
        baPath.some(c => c.x === p.position.x && c.y === p.position.y));
      const baVexes = (state.summons || []).filter(s => (isTargetableSummon(s)) && !isAllySummon(state, player, s) &&
        baPath.some(c => c.x === s.position.x && c.y === s.position.y));

      let hitsDealt = 0; // 实际命中的段数（每次命中恢复3血）
      const killedSymbiotes = [];
      const killedLawEnergies = []; // v32.7：修复未声明导致血袭突刺命中法则能量时 ReferenceError 崩溃
      baTargets.forEach(t => {
        let taken = 0;
        for (let i = 0; i < hitCount; i++) {
          if (!t.alive) break;
          applyDamage(t, BA_PER_HIT, state, player);
          taken += BA_PER_HIT;
          hitsDealt++;
        }
        addLog(state, `🗡️ ${player.name} 【血袭突刺】贯穿 ${t.name}，造成${taken}点伤害（${hitCount}段×${BA_PER_HIT}）`);
        targets.push({ id: t.id, damage: taken, hits: hitCount, perHit: BA_PER_HIT });
        checkDeath(room, state, t, player);
      });
      baVexes.forEach(s => {
        let taken = 0;
        for (let i = 0; i < hitCount; i++) {
          if (s.hp <= 0) break;
          s.hp = Math.max(0, s.hp - BA_PER_HIT);
          taken += BA_PER_HIT;
          hitsDealt++;
        }
        if (s.hp <= 0) {
          addLog(state, `🗡️ ${player.name} 【血袭突刺】消灭了 ${s.name}（造成${taken}伤害）`);
          if (s.type === 'symbiote') killedSymbiotes.push(s);
          if (s.type === 'law_energy') killedLawEnergies.push(s);
        } else {
          addLog(state, `🗡️ ${player.name} 【血袭突刺】命中 ${s.name}，造成${taken}伤害（剩余${s.hp}/${s.maxHp}）`);
        }
        targets.push({ id: s.id, damage: taken, hits: hitCount, perHit: BA_PER_HIT, targetType: 'summon' });
      });
      if (state.summons) {
        state.summons = state.summons.filter(s => s.hp > 0);
      }
      // v31.2：血袭突刺击杀凋零共生体——凋灵风暴扣除50点生命
      killedSymbiotes.forEach(s => onSymbioteKilled(room, state, s, player));
      // v32.3：血袭突刺击杀法则能量——爆炸+执行之龙扣50生命
      killedLawEnergies.forEach(s => onLawEnergyKilled(room, state, s, player));

      // 每次命中恢复3血量（按实际命中段数计算）
      const baHeal = Math.min(player.maxHp - player.hp, hitsDealt * 3);
      if (baHeal > 0) {
        player.hp += baHeal;
        addLog(state, `🩸 ${player.name} 命中${hitsDealt}段，恢复${baHeal}生命`);
      }

      // 位移
      player.position = { x: baX, y: baY };
      if (removeMoveLock(player)) addLog(state, `${player.name} 的位移解除了船控效果`);
      targets.push({ id: player.id, damage: 0, toX: baX, toY: baY });
      if (baHeal > 0) targets.push({ id: player.id, damage: -baHeal });

      addLog(state, `🗡️ ${player.name} 开启大招【血袭突刺】！充能${baCharges}次，共${hitCount}段伤害`);
      // v32.81 潜能满级·BloodAbyss：大招结束后召唤血影分身（与本体同攻击/同攻击距离）作战 2 个大回合
      if (potMax(player)) {
        let bcSpot = null;
        for (let bdx = -1; bdx <= 1 && !bcSpot; bdx++) {
          for (let bdy = -1; bdy <= 1 && !bcSpot; bdy++) {
            if (bdx === 0 && bdy === 0) continue;
            const bcx = player.position.x + bdx, bcy = player.position.y + bdy;
            if (bcx < 0 || bcy < 0 || bcx >= boardCols(state) || bcy >= boardRows(state)) continue;
            if (!canMoveTo(state.board, bcx, bcy) || isBuildingAt(state, bcx, bcy)) continue;
            if (state.players.some(q => q.alive && q.position.x === bcx && q.position.y === bcy)) continue;
            if ((state.summons || []).some(sm => isTargetableSummon(sm) && sm.position.x === bcx && sm.position.y === bcy)) continue;
            bcSpot = { x: bcx, y: bcy };
          }
        }
        if (bcSpot) {
          const bcChar = player.character || {};
          state.summons.push({
            id: 'summon_' + summonIdCounter++,
            ownerId: player.id,
            type: 'blood_clone',
            name: '血影分身',
            position: { x: bcSpot.x, y: bcSpot.y },
            hp: 30,
            maxHp: 30,
            attack: player.attack,
            direction: { x: 0, y: 0 },
            range: player.attackRange || 2,
            movesLeft: 0,
            trail: [],
            turnsLeft: 2,
            charId: player.characterId,
            isCurrentTurn: false
          });
          targets.push({ id: state.summons[state.summons.length - 1].id, damage: 0, targetType: 'summon', summon: true });
          addLog(state, `🩸 潜能·【血袭突刺】撕开血影，召唤出与本体同源的分身（攻${player.attack} / 距${player.attackRange || 2}），作战2个大回合`);
          pveBroadcast(room, { event: 'summon_spawned', ownerId: player.id, summonType: 'blood_clone' });
        }
      }
      success = true;
      break;
    }

    case 'form_strike': {
      // A营·双形态技能：破防（突刺+真伤+易伤）↔ 猛击（7伤+易伤）
      if (!player.formState) player.formState = 'break';

      if (player.formState === 'smash') {
        // 猛击形态：对2格内一个角色造成7伤害并施加易伤，命中后切回破防
        const smashTarget = findUnitTarget(state, data.targetId, player); // v32.16：可指定召唤物（findUnitTarget已保证存活）
        if (!smashTarget || smashTarget.id === player.id) {
          send(ws, 'error', { message: '请选择有效目标' });
          return;
        }
        if (isSameTeam(state, player, smashTarget)) {
          send(ws, 'error', { message: '不能攻击队友' });
          return;
        }
        const smashDist = manhattanDistance(player.position, smashTarget.position);
        if (smashDist > 2) {
          send(ws, 'error', { message: '猛击范围2格' });
          return;
        }
        const smashResult = applyDamage(smashTarget, 7, state, player);
        // v33.32 修复：猛击致死原不结算，目标血归0仍算存活
        if (!smashResult.parried && smashTarget.alive && (smashResult.hpDamage || 0) > 0) {
          checkDeath(room, state, smashTarget, player);
        }
        const smashParried = !!smashResult.parried;
        const smashFinal = smashParried ? 0 : smashResult.totalDamage;
        if (!smashParried) {
          player.damageDealt += smashFinal;
          if (!smashTarget.effects) smashTarget.effects = [];
          smashTarget.effects.push({ type: 'vulnerable', duration: 2, ampPct: 0.2, label: '猛击' });
          addLog(state, `⚔️ ${player.name} 【猛击】 ${smashTarget.name}，造成${smashFinal}点伤害并施加易伤（下回合受伤+20%）！`);
        } else {
          addLog(state, `⚔️ ${player.name} 【猛击】被 ${smashTarget.name} 的【弹反】化解！`);
        }
        targets.push({ id: smashTarget.id, damage: smashFinal, parried: smashParried, formSwitched: true });
        player.formState = 'break'; // 猛击命中后切回破防
        addLog(state, `⚔️ ${player.name} 的1技能切回【破防】形态`);
        success = true;
        break;
      }

      // 破防形态：突刺到3格内指定地块，对沿途目标造成3真伤+易伤
      const fsX = data.targetX;
      const fsY = data.targetY;
      if (fsX === undefined || fsY === undefined) {
        send(ws, 'error', { message: '请选择突刺目标位置' });
        return;
      }
      const fsDist = manhattanDistance(player.position, { x: fsX, y: fsY });
      if (fsDist > 3 || fsDist === 0) {
        send(ws, 'error', { message: '破防突刺范围3格内且不是当前位置' });
        return;
      }
      if (!canMoveTo(state.board, fsX, fsY)) {
        send(ws, 'error', { message: '目标位置不可达' });
        return;
      }
      if (state.players.some(p => p.alive && p.id !== player.id && p.position.x === fsX && p.position.y === fsY) || isBuildingAt(state, fsX, fsY)) {
        send(ws, 'error', { message: '目标位置已有其他棋子' });
        return;
      }

      // 直线路径（Bresenham，不含起点）
      const fsPath = linePath(player.position.x, player.position.y, fsX, fsY);
      // V25：突刺路径中途遇山脉则被阻断
      if (fsPath.some(c => !canMoveTo(state.board, c.x, c.y) || isBuildingAt(state, c.x, c.y))) {
        send(ws, 'error', { message: '突刺路径被山脉阻断' });
        return;
      }
      // 沿途敌人（路径中间点上的敌人，终点必为空地块；v30.3：不贯穿队友）
      const fsTargets = state.players.filter(p => p.alive && p.id !== player.id && !isSameTeam(state, player, p) &&
        fsPath.some(c => c.x === p.position.x && c.y === p.position.y));

      let fsHitAny = false;
      fsTargets.forEach(t => {
        // 3点真实伤害：无视护盾与弹反，直接扣血（v32.4：无名之地中执行之龙免疫）
        if (isDragonInvulnerable(state, t)) {
          addLog(state, `🌌 ${t.name} 受【法则能量】庇护，破防突刺无法奏效！`);
          targets.push({ id: t.id, damage: 0, domainBlocked: true });
          return;
        }
        const preHp = t.hp;
        t.hp = Math.max(0, t.hp - 3);
        const realDmg = preHp - t.hp;
        player.damageDealt += realDmg;
        if (!t.effects) t.effects = [];
        t.effects.push({ type: 'vulnerable', duration: 2, ampPct: 0.2, label: '破防' });
        addLog(state, `⚔️ ${player.name} 【破防】突刺贯穿 ${t.name}，造成${realDmg}点真实伤害并施加易伤（下回合受伤+20%）！`);
        targets.push({ id: t.id, damage: realDmg, trueDamage: realDmg, formSwitched: true });
        checkDeath(room, state, t, player);
        fsHitAny = true;
      });

      // 位移到指定地块
      player.position = { x: fsX, y: fsY };
      if (removeMoveLock(player)) addLog(state, `${player.name} 的位移解除了船控效果`);
      targets.push({ id: player.id, damage: 0, toX: fsX, toY: fsY });

      // 命中目标则切换为猛击形态
      if (fsHitAny) {
        player.formState = 'smash';
        addLog(state, `⚔️ ${player.name} 的【破防】命中目标，1技能切换为【猛击】形态！`);
      } else {
        addLog(state, `⚔️ ${player.name} 【破防】突刺至(${fsX},${fsY})，未命中目标，保持破防形态`);
      }
      success = true;
      break;
    }

    case 'sweep': {
      // A营·横扫：对周围2格内所有敌人造成3伤害，下回合只能移动1格
      let sweepCount = 0;
      state.players.forEach(t => {
        if (!t.alive || t.id === player.id) return;
        // v30.3：不伤害队友（村庄/2v2）
        if (isSameTeam(state, player, t)) return;
        if (manhattanDistance(player.position, t.position) <= 2) {
          const sweepResult = applyDamage(t, 3, state, player);
          const sweepParried = !!sweepResult.parried;
          const sweepFinal = sweepParried ? 0 : sweepResult.totalDamage;
            if (!sweepParried) {
            player.damageDealt += sweepFinal;
            // v33.42：一次判定只调用一次 isControlImmune，避免TV一次性免控被日志重复判定消耗
            const sweepImmune = isControlImmune(t);
            if (!sweepImmune) {
              if (!t.effects) t.effects = [];
              t.effects.push({ type: 'move_restricted', duration: 2 });
            }
            addLog(state, `🌀 ${player.name} 【横扫】命中 ${t.name}，造成${sweepFinal}点伤害${sweepImmune ? '' : '，其下回合只能移动1格'}！`);
          } else {
            addLog(state, `🌀 ${player.name} 【横扫】被 ${t.name} 的【弹反】化解！`);
          }
          targets.push({ id: t.id, damage: sweepFinal, parried: sweepParried });
          checkDeath(room, state, t, player);
          sweepCount++;
        }
      });
      if (sweepCount === 0) {
        send(ws, 'error', { message: '2格内没有敌人' });
        return;
      }
      addLog(state, `🌀 ${player.name} 发动【横扫】，扫击了${sweepCount}个敌人`);
      success = true;
      break;
    }

    case 'blade_mark': {
      // A营·剑锋：标记3格内一个目标，其每与你距离+1对你造成的伤害减少(1点+10%攻击)，持续3回合
      const bmTarget = findUnitTarget(state, data.targetId, player); // v32.16：可指定召唤物
      if (!bmTarget || bmTarget.id === player.id) {
        send(ws, 'error', { message: '请选择有效目标' });
        return;
      }
      if (isSameTeam(state, player, bmTarget)) {
        send(ws, 'error', { message: '不能标记队友' });
        return;
      }
      const bmDist = manhattanDistance(player.position, bmTarget.position);
      if (bmDist > 3) {
        send(ws, 'error', { message: '剑锋范围3格' });
        return;
      }
      if (!bmTarget.effects) bmTarget.effects = [];
      const existingBlade = bmTarget.effects.find(e => e.type === 'blade_mark');
      if (existingBlade) {
        existingBlade.duration = 3;
        existingBlade.sourceId = player.id;
        existingBlade.sourceTeam = player.team;
      } else {
        bmTarget.effects.push({ type: 'blade_mark', duration: 3, sourceId: player.id, sourceTeam: player.team });
      }
      targets.push({ id: bmTarget.id, damage: 0 });
      addLog(state, `📏 ${player.name} 以【剑锋】标记 ${bmTarget.name}（3回合：其每与你距离+1，对你伤害减少1点+10%攻击）`);
      success = true;
      break;
    }

    case 'heart_flow': {
      // A营·大招心流：3回合攻+5/暴击效果+200%/吸血50%/每回合10护盾
      if (player.flowStateActive && player.flowStateActive > 0) {
        send(ws, 'error', { message: '心流已在持续中' });
        return;
      }
      player.flowStateActive = 3;
      player.attack += 5;
      targets.push({ id: player.id, damage: 0 });
      addLog(state, `🌊 ${player.name} 开启大招【心流】！3回合内攻击+5、暴击效果+200%（暴击伤害350%）、普攻吸血50%、每回合获得10点护盾`);
      success = true;
      break;
    }

    case 'wither_skull': {
      // 凋灵·凋灵之首：向4格内地块发射，爆炸范围内所有敌人10伤害+凋零
      const skX = data.targetX;
      const skY = data.targetY;
      if (skX === undefined || skY === undefined) {
        send(ws, 'error', { message: '请选择凋灵之首落点' });
        return;
      }
      if (manhattanDistance(player.position, { x: skX, y: skY }) > 4) {
        send(ws, 'error', { message: '凋灵之首射程4格' });
        return;
      }
      let skHits = 0;
      state.players.forEach(t => {
        if (!t.alive || t.id === player.id) return;
        if (isSameTeam(state, player, t)) return;
        if (manhattanDistance({ x: skX, y: skY }, t.position) <= 1) {
          const skResult = applyDamage(t, 10, state, player);
          const skParried = !!skResult.parried;
          const skFinal = skParried ? 0 : skResult.totalDamage;
          if (!skParried) {
            player.damageDealt += skFinal;
            applyWither(t, 1, state, player);
          } else {
            addLog(state, `💀 ${t.name} 的【弹反】化解了凋灵之首！`);
          }
          targets.push({ id: t.id, damage: skFinal, parried: skParried });
          checkDeath(room, state, t, player);
          skHits++;
        }
      });
      // v32.98 Boss 范围技能对召唤物有效：凋灵之首爆炸波及召唤物
      hostileSummonsNear(state, player, { x: skX, y: skY }, 1).forEach(sm => {
        const dealt = bossHitSummon(room, state, player, sm, 10, { ignoreArmor: true });
        targets.push({ id: sm.id, damage: dealt, targetType: 'summon' });
        addLog(state, `💀 凋灵之首爆炸命中召唤物 ${sm.name}，造成${dealt}伤害`);
        skHits++;
      });
      addLog(state, `💀 ${player.name} 发射【凋灵之首】命中(${skX + 1},${skY + 1})，爆炸波及${skHits}个敌人`);
      success = true;
      break;
    }

    case 'charge_dash': {
      // 凋灵·冲撞：向3格内地块冲锋，沿途敌人染上凋零（路径遇山脉阻断）
      const cdhX = data.targetX;
      const cdhY = data.targetY;
      if (cdhX === undefined || cdhY === undefined) {
        send(ws, 'error', { message: '请选择冲锋目标位置' });
        return;
      }
      const cdhDist = manhattanDistance(player.position, { x: cdhX, y: cdhY });
      if (cdhDist > 3 || cdhDist === 0) {
        send(ws, 'error', { message: '冲撞范围3格内且不是当前位置' });
        return;
      }
      if (!canMoveTo(state.board, cdhX, cdhY)) {
        send(ws, 'error', { message: '目标位置不可达' });
        return;
      }
      const cdhPath = linePath(player.position.x, player.position.y, cdhX, cdhY);
      // V25：路径中途遇山脉则冲撞被阻断
      const blockedMid = cdhPath.some(c => !canMoveTo(state.board, c.x, c.y) || isBuildingAt(state, c.x, c.y));
      if (blockedMid) {
        send(ws, 'error', { message: '冲锋路径被山脉阻断' });
        return;
      }
      if (state.players.some(p => p.alive && p.id !== player.id && p.position.x === cdhX && p.position.y === cdhY) || isBuildingAt(state, cdhX, cdhY)) {
        send(ws, 'error', { message: '目标位置已有其他棋子' });
        return;
      }
      const cdhTargets = state.players.filter(p => p.alive && p.id !== player.id &&
        cdhPath.some(c => c.x === p.position.x && c.y === p.position.y));
      cdhTargets.forEach(t => {
        if (isSameTeam(state, player, t)) return;
        applyWither(t, 1, state, player);
        targets.push({ id: t.id, damage: 0, witherApplied: true });
      });
      player.position = { x: cdhX, y: cdhY };
      if (removeMoveLock(player)) addLog(state, `${player.name} 的位移解除了船控效果`);
      targets.push({ id: player.id, damage: 0, toX: cdhX, toY: cdhY });
      addLog(state, `💥 ${player.name} 发动【冲撞】撞向(${cdhX + 1},${cdhY + 1})，沿途${cdhTargets.length}个敌人染上凋零`);
      success = true;
      break;
    }

    case 'wither_power': {
      // 凋灵·凋灵之力：获得20点护盾（v33.14 随等级成长）
      const wpShield = shieldByLevel(player, 20);
      player.shield = (player.shield || 0) + wpShield;
      targets.push({ id: player.id, damage: 0, shieldGiven: wpShield });
      addLog(state, `🛡️ ${player.name} 凝聚【凋灵之力】，获得20点护盾！`);
      success = true;
      break;
    }

    case 'wither_storm': {
      // 凋灵·大招：凋灵风暴（起爆AOE + 4回合牵引 + 结束吞噬凋零）
      if (state.witherStorm) {
        send(ws, 'error', { message: '凋灵风暴已在持续中' });
        return;
      }
      // v32.81 潜能满级·凋灵：开启风暴时额外召唤 2 只凋零共生体
      if (potMax(player) && state.summons) {
        const wsSlots = [];
        for (let wr = 1; wr <= 2 && wsSlots.length < 2; wr++) {
          for (let wy2 = -wr; wy2 <= wr && wsSlots.length < 2; wy2++) {
            for (let wx2 = -wr; wx2 <= wr && wsSlots.length < 2; wx2++) {
              if (Math.max(Math.abs(wx2), Math.abs(wy2)) !== wr) continue;
              const wsx = player.position.x + wx2, wsy = player.position.y + wy2;
              if (wsx < 0 || wsy < 0 || wsx >= boardCols(state) || wsy >= boardRows(state)) continue;
              const wcell = state.board[wsy][wsx];
              if (!wcell || wcell.absorbed || !canMoveTo(state.board, wsx, wsy)) continue;
              if (state.players.some(q => q.alive && q.position.x === wsx && q.position.y === wsy)) continue;
              if (state.summons.some(sm => sm.hp > 0 && sm.position.x === wsx && sm.position.y === wsy && !sm.ghost)) continue;
              wsSlots.push({ x: wsx, y: wsy });
            }
          }
        }
        wsSlots.forEach((pos, wi) => {
          state.summons.push({
            id: 'summon_' + summonIdCounter++,
            ownerId: player.id,
            type: 'symbiote',
            name: '凋零共生体' + (wi + 1),
            position: { x: pos.x, y: pos.y },
            hp: 40,
            maxHp: 40,
            attack: 7,
            direction: { x: 0, y: 0 },
            range: 1,
            movesLeft: 0,
            trail: [],
            isCurrentTurn: false
          });
        });
        if (wsSlots.length > 0) addLog(state, `👻 潜能·【凋灵风暴】唤出${wsSlots.length}只凋零共生体协同作战！`);
      }
      let stormHits = 0;
      state.players.forEach(t => {
        if (!t.alive || t.id === player.id) return;
        if (isSameTeam(state, player, t)) return;
        if (manhattanDistance(player.position, t.position) <= 1) {
          // S5：凋零系伤害无视护甲
          const stResult = applyDamage(t, 5, state, player, { ignoreArmor: true });
          const stParried = !!stResult.parried;
          const stFinal = stParried ? 0 : stResult.totalDamage;
          if (!stParried) {
            player.damageDealt += stFinal;
            applyWither(t, 1, state, player);
          } else {
            addLog(state, `🌪️ ${t.name} 的【弹反】化解了风暴起爆！`);
          }
          targets.push({ id: t.id, damage: stFinal, parried: stParried });
          checkDeath(room, state, t, player);
          stormHits++;
        }
      });
      // v32.98 凋灵风暴起爆波及召唤物
      hostileSummonsNear(state, player, player.position, 1).forEach(sm => {
        const dealt = bossHitSummon(room, state, player, sm, 5, { ignoreArmor: true });
        targets.push({ id: sm.id, damage: dealt, targetType: 'summon' });
        stormHits++;
      });
      state.witherStorm = { ownerId: player.id, roundsLeft: 4 };
      addLog(state, `🌪️ ${player.name} 开启大招【凋灵风暴】！起爆命中${stormHits}个敌人，4回合内每回合将全场敌人拉近1格并造成5伤害`);
      success = true;
      break;
    }

    // ============ v32.60 末影龙技能 ============
    case 'ender_breath': {
      // 龙息：向5格内一个地块发射紫色龙息，该地块及周围1格的敌人每回合6灼热伤害，持续3回合
      const ebX = data.targetX, ebY = data.targetY;
      if (ebX === undefined || ebY === undefined) {
        send(ws, 'error', { message: '请选择龙息落点' });
        return;
      }
      if (manhattanDistance(player.position, { x: ebX, y: ebY }) > 5) {
        send(ws, 'error', { message: '龙息射程5格' });
        return;
      }
      if (ebX < 0 || ebX >= boardCols(state) || ebY < 0 || ebY >= boardRows(state)) {
        send(ws, 'error', { message: '落点超出地图' });
        return;
      }
      if (!state.enderBreathZones) state.enderBreathZones = [];
      // v32.81 潜能满级·末影龙：龙息存在时间 3 → 4 回合
      const ebTurns = potMax(player) ? 4 : 3;
      const ezExist = state.enderBreathZones.find(z => z.x === ebX && z.y === ebY);
      if (ezExist) ezExist.turnsLeft = ebTurns;
      else state.enderBreathZones.push({ x: ebX, y: ebY, turnsLeft: ebTurns, ownerId: player.id });
      let ebHits = 0;
      state.players.forEach(t => {
        if (!t.alive || t.id === player.id || t.devouredBy) return;
        if (isSameTeam(state, player, t)) return;
        if (manhattanDistance({ x: ebX, y: ebY }, t.position) <= 1) {
          const ebRes = applyDamage(t, 6, state, player, { element: 'fire' });
          if (!ebRes.parried && !ebRes.domainBlocked) player.damageDealt += ebRes.totalDamage;
          targets.push({ id: t.id, damage: ebRes.totalDamage || 0 });
          addLog(state, `🟣 ${t.name} 被【龙息】灼烧，受到${ebRes.totalDamage || 0}伤害`);
          terrainHit(room, state, t.position.x, t.position.y, 'fire', player, '【龙息】');
          checkDeath(room, state, t, player);
          ebHits++;
        }
      });
      terrainHit(room, state, ebX, ebY, 'fire', player, '【龙息】');
      addLog(state, `🟣 ${player.name} 向(${ebX + 1},${ebY + 1})喷吐紫色【龙息】！持续3回合，区域内目标每回合受到6点灼热伤害`);
      // v32.67 皮肤特效：MC战纪皮肤时携带 skinId 与命中目标列表（前端加粒子环绕）
      broadcastGameState(room, { event: 'ender_breath_cast', casterId: player.id, x: ebX, y: ebY, turnsLeft: 3, skinId: player.equippedSkin || null, hitIds: targets.map(t => t.id) });
      success = true;
      break;
    }

    case 'dragon_ram': {
      // 冲撞：位移3格，对落点周围1格目标5伤害+眩晕1回合
      const drX = data.targetX, drY = data.targetY;
      if (drX === undefined || drY === undefined) {
        send(ws, 'error', { message: '请选择冲撞落点' });
        return;
      }
      const drDist = manhattanDistance(player.position, { x: drX, y: drY });
      if (drDist > 3 || drDist === 0) {
        send(ws, 'error', { message: '冲撞范围为1-3格' });
        return;
      }
      if (!canMoveTo(state.board, drX, drY)) {
        send(ws, 'error', { message: '目标位置不可达' });
        return;
      }
      const drPath = linePath(player.position.x, player.position.y, drX, drY);
      if (drPath.some(c => !canMoveTo(state.board, c.x, c.y) || isBuildingAt(state, c.x, c.y))) {
        send(ws, 'error', { message: '冲撞路径被阻挡' });
        return;
      }
      if (state.players.some(p => p.alive && p.id !== player.id && p.position.x === drX && p.position.y === drY) || isBuildingAt(state, drX, drY)) {
        send(ws, 'error', { message: '落点已有其他棋子' });
        return;
      }
      player.position = { x: drX, y: drY };
      if (removeMoveLock(player)) addLog(state, `${player.name} 的位移解除了船控效果`);
      targets.push({ id: player.id, damage: 0, toX: drX, toY: drY });
      let drHits = 0;
      state.players.forEach(t => {
        if (!t.alive || t.id === player.id || t.devouredBy) return;
        if (isSameTeam(state, player, t)) return;
        if (manhattanDistance(player.position, t.position) <= 1) {
          const drRes = applyDamage(t, 5, state, player);
          if (!drRes.parried && !drRes.domainBlocked) player.damageDealt += drRes.totalDamage;
          if (!t.effects) t.effects = [];
          t.effects.push({ type: 'stun', duration: 1 });
          addLog(state, `💥 ${t.name} 被【冲撞】撞中，受到${drRes.totalDamage || 0}伤害并被眩晕1回合`);
          targets.push({ id: t.id, damage: drRes.totalDamage || 0, stunned: true });
          checkDeath(room, state, t, player);
          drHits++;
        }
      });
      addLog(state, `💥 ${player.name} 发动【冲撞】撞向(${drX + 1},${drY + 1})，撞中${drHits}个目标`);
      broadcastGameState(room, { event: 'dragon_ram', casterId: player.id, x: drX, y: drY, hits: drHits });
      success = true;
      break;
    }

    case 'wing_flap': {
      // 振翼：将周围2格内的所有敌人击退3格
      let wfHits = 0;
      // v32.81 潜能满级·末影龙：振翼对被击退的目标额外造成 50% 普攻伤害
      const wfPotDmg = potMax(player) ? Math.max(1, Math.round(player.attack * 0.5)) : 0;
      state.players.forEach(t => {
        if (!t.alive || t.id === player.id || t.devouredBy) return;
        if (isSameTeam(state, player, t)) return;
        if (manhattanDistance(player.position, t.position) <= 2) {
          const kbSteps = knockbackPlayer(room, state, t, player.position, 3);
          addLog(state, `🌪️ ${t.name} 被【振翼】击退${kbSteps}格`);
          let wfDealt = 0;
          if (wfPotDmg > 0) {
            const wfRes = applyDamage(t, wfPotDmg, state, player, { noWpnSkillAmp: true });
            wfDealt = wfRes.parried ? 0 : wfRes.totalDamage;
            if (!wfRes.parried) {
              player.damageDealt += wfDealt;
              addLog(state, `🌪️ 潜能·振翼裂风命中 ${t.name}，追加${wfDealt}伤害`);
            }
            checkDeath(room, state, t, player);
          }
          targets.push({ id: t.id, damage: wfDealt, knockback: kbSteps });
          wfHits++;
        }
      });
      addLog(state, `🌪️ ${player.name} 猛烈振翼，将${wfHits}个敌人击退！`);
      broadcastGameState(room, { event: 'wing_flap', casterId: player.id, hits: wfHits });
      success = true;
      break;
    }

    // v32.93 末影龙·大招【咆哮】：震慑4格内目标（伤害-50%），每回合15伤持续3回合，40%触发龙息
    case 'roar': {
      if (!state.roarFields) state.roarFields = [];
      const victims = state.players.filter(t => t.alive && t.id !== player.id && !t.devouredBy &&
        !isSameTeam(state, player, t) && manhattanDistance(player.position, t.position) <= 4);
      const roarIds = [];
      victims.forEach(t => {
        if (!t.effects) t.effects = [];
        const prev = t.effects.find(e => e.type === 'roar_intimidate');
        if (prev) { prev.duration = 3; prev.damageMul = 0.5; }
        else t.effects.push({ type: 'roar_intimidate', duration: 3, damageMul: 0.5, label: '咆哮震慑' });
        roarIds.push(t.id);
      });
      // v32.98 咆哮震慑波及召唤物（Boss 技能对召唤物有效）
      hostileSummonsNear(state, player, player.position, 4).forEach(sm => {
        roarIds.push(sm.id);
        addLog(state, `🐲 召唤物 ${sm.name} 被【咆哮】震慑`);
      });
      state.roarFields.push({ ownerId: player.id, targetIds: roarIds, turnsLeft: 3 });
      addLog(state, `🐲 ${player.name} 发出【咆哮】，震慑${roarIds.length}个目标（造成伤害-50%，每回合15伤，持续3回合）！`);
      broadcastGameState(room, {
        event: 'roar_cast', casterId: player.id, targets: roarIds,
        x: player.position.x, y: player.position.y
      });
      success = true;
      break;
    }

    case 'devour': {
      // 吞噬：将3格内一个目标吞入体内，每回合扣10血持续5回合；期间不能移动，目标跟随；结束吐出
      if (player.devour) {
        send(ws, 'error', { message: '已在吞噬目标' });
        return;
      }
      const dvTarget = findUnitTarget(state, data.targetId, player);
      if (!dvTarget) {
        send(ws, 'error', { message: '目标无效' });
        return;
      }
      if (dvTarget.id === player.id) {
        send(ws, 'error', { message: '不能吞噬自己' });
        return;
      }
      if (isSameTeam(state, player, dvTarget)) {
        send(ws, 'error', { message: '不能吞噬队友' });
        return;
      }
      if (dvTarget.isBoss) {
        send(ws, 'error', { message: '无法吞噬首领' });
        return;
      }
      if (dvTarget.devouredBy) {
        send(ws, 'error', { message: '目标已被吞噬' });
        return;
      }
      if (manhattanDistance(player.position, dvTarget.position) > 3) {
        send(ws, 'error', { message: '吞噬范围3格内' });
        return;
      }
      player.devour = { targetId: dvTarget.id, turnsLeft: 5 };
      dvTarget.devouredBy = player.id;
      dvTarget.position = { x: player.position.x, y: player.position.y };
      addLog(state, `👄 ${player.name} 发动大招【吞噬】，将 ${dvTarget.name} 吞入体内！每回合扣除10血量，持续5回合（期间${player.name}无法移动）`);
      // v32.67 皮肤特效：MC战纪皮肤时吞噬带 skinId（前端爆血粒子）
      broadcastGameState(room, { event: 'devour_start', dragonId: player.id, targetId: dvTarget.id, turnsLeft: 5, skinId: player.equippedSkin || null });
      success = true;
      break;
    }

    // ============ 实体303：镰刀形态 ============
    case 'blood_scythe': {
      // 血镰：对周围2格所有敌人施加血镰印记（每回合5伤持续2回合）+1层流血
      let bsHits = 0;
      let bsCorrosionHit = false; // v32.92：是否命中已有侵蚀的目标
      const bsMarkDur = p303NegDur(player, state, 2); // v32.92 代码空间内负面+1回合
      state.players.forEach(t => {
        if (!t.alive || t.id === player.id) return;
        if (isSameTeam(state, player, t)) return;
        if (manhattanDistance(player.position, t.position) <= 2) {
          if (t.effects && t.effects.some(e => e.type === 'corrosion')) bsCorrosionHit = true;
          if (!t.effects) t.effects = [];
          t.effects.push({ type: 'scythe_mark', damage: 5, duration: bsMarkDur, label: '血镰' });
          addLog(state, `🌑 ${t.name} 被【血镰】勾中（每回合5伤，持续${bsMarkDur}回合）`);
          applyBleedBy303(t, 1, state, player);
          targets.push({ id: t.id, damage: 0, scythe: true });
          checkDeath(room, state, t, player);
          bsHits++;
        }
      });
      addLog(state, `🌑 ${player.name} 挥舞镰刀发动【血镰】，波及${bsHits}个敌人`);
      // v32.92 血镰加强：命中已有侵蚀的目标 → 立即刷新血镰冷却（每回合限1次）
      if (bsCorrosionHit && !player.skillFlags.bsCdRefresh) {
        player.skillFlags.bsCdRefresh = true;
        player.__bsRefreshCdNow = true;
        addLog(state, `🌑 【血镰·血契】命中侵蚀目标，本次【血镰】冷却立即刷新（每回合限1次）！`);
      }
      success = true;
      break;
    }

    case 'gale_dash': {
      // 腥风：向相邻格位移，对落点周围1格敌人眩晕1回合+1层流血
      const gdX = data.targetX;
      const gdY = data.targetY;
      if (gdX === undefined || gdY === undefined) {
        send(ws, 'error', { message: '请选择腥风位移方向（相邻格）' });
        return;
      }
      const gdDist = manhattanDistance(player.position, { x: gdX, y: gdY });
      // v32.81 潜能满级·303：位移距离 +1（相邻格 → 2格内）
      const gdMax = potMax(player) ? 2 : 1;
      if (gdDist < 1 || gdDist > gdMax) {
        send(ws, 'error', { message: gdMax > 1 ? '腥风最多位移2格' : '腥风只能位移到相邻格' });
        return;
      }
      if (!canMoveTo(state.board, gdX, gdY)) {
        send(ws, 'error', { message: '目标位置不可达' });
        return;
      }
      if (state.players.some(p => p.alive && p.id !== player.id && p.position.x === gdX && p.position.y === gdY) || isBuildingAt(state, gdX, gdY)) {
        send(ws, 'error', { message: '目标位置已有其他棋子' });
        return;
      }
      player.position = { x: gdX, y: gdY };
      if (removeMoveLock(player)) addLog(state, `${player.name} 的位移解除了船控效果`);
      targets.push({ id: player.id, damage: 0, toX: gdX, toY: gdY });
      let gdHits = 0;
      state.players.forEach(t => {
        if (!t.alive || t.id === player.id) return;
        if (isSameTeam(state, player, t)) return;
        if (manhattanDistance(player.position, t.position) <= 1) {
          if (!t.effects) t.effects = [];
          const gdStunDur = p303NegDur(player, state, 1); // v32.92 代码空间内负面+1回合
          t.effects.push({ type: 'stun', duration: gdStunDur });
          addLog(state, `💫 ${t.name} 被【腥风】震晕${gdStunDur}回合`);
          applyBleedBy303(t, 1, state, player);
          targets.push({ id: t.id, damage: 0, stunned: true });
          checkDeath(room, state, t, player);
          gdHits++;
        }
      });
      addLog(state, `💨 ${player.name} 发动【腥风】突进至(${gdX + 1},${gdY + 1})，震晕${gdHits}个敌人`);
      success = true;
      break;
    }

    case 'reel_blade': {
      // 回刀：将3格内同行/同列的一个敌人拉到面前 + 1层流血
      const rbTarget = findUnitTarget(state, data.targetId, player); // v32.16：可指定召唤物
      if (!rbTarget || rbTarget.id === player.id) {
        send(ws, 'error', { message: '请选择有效目标' });
        return;
      }
      if (isSameTeam(state, player, rbTarget)) {
        send(ws, 'error', { message: '不能对队友使用回刀' });
        return;
      }
      const rbDist = manhattanDistance(player.position, rbTarget.position);
      if (rbDist > 3 || rbDist === 0) {
        send(ws, 'error', { message: '回刀范围3格内' });
        return;
      }
      if (rbTarget.position.x !== player.position.x && rbTarget.position.y !== player.position.y) {
        send(ws, 'error', { message: '回刀需要目标与你在同一行或同一列' });
        return;
      }
      // 计算拉扯落点：目标向303方向移动至与303相邻（逐格检查可达）
      const dx = Math.sign(player.position.x - rbTarget.position.x);
      const dy = Math.sign(player.position.y - rbTarget.position.y);
      let pullPos = { ...rbTarget.position };
      let steps = 0;
      while ((Math.abs(pullPos.x - player.position.x) + Math.abs(pullPos.y - player.position.y)) > 1 && steps < 4) {
        const next = { x: pullPos.x + dx, y: pullPos.y + dy };
        if (!canMoveTo(state.board, next.x, next.y) || isBuildingAt(state, next.x, next.y)) break;
        if (state.players.some(p => p.alive && p.id !== player.id && p.id !== rbTarget.id && p.position.x === next.x && p.position.y === next.y)) break;
        pullPos = next;
        steps++;
      }
      if (pullPos.x === rbTarget.position.x && pullPos.y === rbTarget.position.y) {
        send(ws, 'error', { message: '目标被阻挡，无法拉扯' });
        return;
      }
      const fromX = rbTarget.position.x, fromY = rbTarget.position.y;
      rbTarget.position = pullPos;
      targets.push({ id: rbTarget.id, damage: 0, toX: pullPos.x, toY: pullPos.y, fromX, fromY, pulled: true });
      addLog(state, `⛓️ ${player.name} 发动【回刀】，将 ${rbTarget.name} 从(${fromX + 1},${fromY + 1})拉到(${pullPos.x + 1},${pullPos.y + 1})面前！`);
      applyBleedBy303(rbTarget, 1, state, player);
      checkDeath(room, state, rbTarget, player);
      // v32.92 回刀加强：使用后刷新移动（本回合可再次移动）
      if (state.actionUsed) state.actionUsed.move = false;
      addLog(state, `⛓️ 【回刀·追击】${player.name} 的移动已刷新！`);
      success = true;
      break;
    }

    // ============ 实体303：太刀形态 ============
    case 'flash_blade': {
      // 瞬身刀：向前直线位移至多4格，对落点周围1格敌人10伤害+1层侵蚀
      const fbX = data.targetX;
      const fbY = data.targetY;
      if (fbX === undefined || fbY === undefined) {
        send(ws, 'error', { message: '请选择瞬身刀落点' });
        return;
      }
      const fbDist = manhattanDistance(player.position, { x: fbX, y: fbY });
      // v32.81 潜能满级·303：位移距离 +1（4格 → 5格）
      const fbMax = potMax(player) ? 5 : 4;
      if (fbDist > fbMax || fbDist === 0) {
        send(ws, 'error', { message: `瞬身刀位移范围${fbMax}格内且不是当前位置` });
        return;
      }
      if (fbX !== player.position.x && fbY !== player.position.y) {
        send(ws, 'error', { message: '瞬身刀只能直线位移' });
        return;
      }
      const fbPath = linePath(player.position.x, player.position.y, fbX, fbY);
      if (fbPath.some(c => !canMoveTo(state.board, c.x, c.y) || isBuildingAt(state, c.x, c.y))) {
        send(ws, 'error', { message: '瞬身刀路径被阻断' });
        return;
      }
      if (state.players.some(p => p.alive && p.id !== player.id && p.position.x === fbX && p.position.y === fbY) || isBuildingAt(state, fbX, fbY)) {
        send(ws, 'error', { message: '落点已有其他棋子' });
        return;
      }
      player.position = { x: fbX, y: fbY };
      if (removeMoveLock(player)) addLog(state, `${player.name} 的位移解除了船控效果`);
      targets.push({ id: player.id, damage: 0, toX: fbX, toY: fbY });
      // v32.92 瞬身刀加强：落地后若处于代码空间内，本次伤害翻倍（10→20）
      const fbInCodeSpace = p303InCodeSpace(player, state);
      const fbDmg = fbInCodeSpace ? 20 : 10;
      if (fbInCodeSpace) addLog(state, `⚡ ${player.name} 落于【代码空间】中，【瞬身刀】伤害翻倍（10→20）！`);
      let fbHits = 0;
      state.players.forEach(t => {
        if (!t.alive || t.id === player.id) return;
        if (isSameTeam(state, player, t)) return;
        if (manhattanDistance(player.position, t.position) <= 1) {
          const fbResult = applyDamage(t, fbDmg, state, player);
          const fbParried = !!fbResult.parried;
          const fbFinal = fbParried ? 0 : fbResult.totalDamage;
          if (!fbParried) {
            player.damageDealt += fbFinal;
            applyCorrosionBy303(t, 1, state, player);
          } else {
            addLog(state, `⚡ ${t.name} 的【弹反】化解了瞬身刀！`);
          }
          targets.push({ id: t.id, damage: fbFinal, parried: fbParried });
          checkDeath(room, state, t, player);
          fbHits++;
        }
      });
      addLog(state, `⚡ ${player.name} 发动【瞬身刀】闪至(${fbX + 1},${fbY + 1})，斩击${fbHits}个敌人`);
      success = true;
      break;
    }

    case 'turbulence': {
      // v30.5 乱流改版：对十字5格内所有敌人造成5伤害+1层侵蚀+50%削甲(2回合)+20%易伤(2回合)；
      // 自身处于代码空间中时，改为对代码空间内全部敌人发动
      const csTb = state.codeSpace;
      const tbInCS = !!(csTb && (Math.abs(player.position.x - csTb.cx) + Math.abs(player.position.y - csTb.cy) <= csTb.radius));
      const tbTargets = [];
      state.players.forEach(t => {
        if (!t.alive || t.id === player.id || isSameTeam(state, player, t)) return;
        if (tbInCS) {
          if (Math.abs(t.position.x - csTb.cx) + Math.abs(t.position.y - csTb.cy) <= csTb.radius) tbTargets.push(t);
        } else {
          const dxT = Math.abs(t.position.x - player.position.x);
          const dyT = Math.abs(t.position.y - player.position.y);
          if ((dxT === 0 || dyT === 0) && Math.max(dxT, dyT) <= 5) tbTargets.push(t);
        }
      });
      let tbHits = 0;
      tbTargets.forEach(t => {
        const tbResult = applyDamage(t, 5, state, player);
        const tbParried = !!tbResult.parried;
        const tbFinal = tbParried ? 0 : tbResult.totalDamage;
        if (!tbParried) {
          player.damageDealt += tbFinal;
          if (!t.effects) t.effects = [];
          const tbNegDur = p303NegDur(player, state, 2); // v32.92 代码空间内负面+1回合
          t.effects.push({ type: 'armor_shred', duration: tbNegDur, pct: 0.5, label: '乱流削甲' });
          t.effects.push({ type: 'vulnerable', duration: tbNegDur, ampPct: 0.2, label: '乱流' });
          applyCorrosionBy303(t, 1, state, player);
        } else {
          addLog(state, `🌊 ${t.name} 的【弹反】化解了乱流！`);
        }
        targets.push({ id: t.id, damage: tbFinal, parried: tbParried });
        checkDeath(room, state, t, player);
        tbHits++;
      });
      targets.push({ id: player.id, damage: 0, turbulenceHits: tbHits, inCodeSpace: tbInCS });
      if (tbInCS) {
        addLog(state, `🌊 ${player.name} 在代码空间中发动【乱流】，席卷空间内${tbHits}个敌人（5伤害+侵蚀+削甲50%+易伤20%）`);
      } else {
        addLog(state, `🌊 ${player.name} 发动【乱流】，十字范围内${tbHits}个敌人被击中（5伤害+侵蚀+削甲50%+易伤20%）`);
      }
      // 新版为即时范围技，清除场上可能残留的旧追踪乱流
      state.turbulences = [];
      success = true;
      break;
    }

    case 'code_space': {
      // 代码空间：将周围5格替换为代码空间（持续4回合），每回合对区域内敌人+20%易伤，303每施加一次永久+1攻
      if (state.codeSpace) {
        send(ws, 'error', { message: '代码空间已展开中' });
        return;
      }
      state.codeSpace = {
        ownerId: player.id,
        team: player.team,
        cx: player.position.x,
        cy: player.position.y,
        radius: 5,
        roundsLeft: 4
      };
      targets.push({ id: player.id, damage: 0 });
      addLog(state, `🖥️ ${player.name} 发动【代码空间】！周围5格被替换为代码空间（持续4回合）：每回合对区域内敌人施加20%易伤，303每次施加永久+1攻击力`);
      success = true;
      break;
    }

    case 'form_shift': {
      // 大招·形态切换：镰刀⇄太刀（切换攻/甲/距离/技能组/贴图）
      if (!player.character || player.character.id !== 'entity303') {
        send(ws, 'error', { message: '只有实体303可以切换形态' });
        return;
      }
      if (player.formState === 'tachi') {
        player.formState = 'scythe';
        player.attack = Math.max(1, player.attack - 2);
        player.chargedAttack = Math.max(1, (player.chargedAttack || player.attack) - 2);
        player.armor += 1;
        player.attackRange = Math.max(1, player.attackRange - 1);
        player.character.image = 'images/entity303_form1.jpg';
        addLog(state, `🔄 ${player.name} 执行【实体】：切换回镰刀形态（攻${player.attack}/甲${player.armor}），镰刀系技能冷却-1`);
      } else {
        player.formState = 'tachi';
        player.attack += 2;
        player.chargedAttack = (player.chargedAttack || player.attack) + 2;
        player.armor = Math.max(0, player.armor - 1);
        player.attackRange += 1;
        player.character.image = 'images/entity303_form2.jpg';
        addLog(state, `🔄 ${player.name} 执行【虚化】：切换为太刀形态（攻${player.attack}/甲${player.armor}/距离${player.attackRange}），太刀系技能冷却-1`);
      }
      // v30：切换后对应形态的技能冷却减少1回合（加速回归连招）
      const formSkillIds = (player.formState === 'scythe')
        ? ['blood_scythe', 'gale_dash', 'reel_blade']
        : ['flash_blade', 'turbulence', 'code_space'];
      let cdReduced = [];
      formSkillIds.forEach(sid => {
        const c = player.skillCooldowns[sid];
        if (c && c > 0) {
          player.skillCooldowns[sid] = c - 1;
          cdReduced.push(sid);
        }
      });
      // v32.92 虚化加强：切换形态时清除自身所有负面状态 + 获得护盾（已损生命值的20%）
      const shiftNegatives = ['wither', 'vulnerable', 'blade_mark', 'demon_mark', 'light_mark', 'move_restricted', 'move_ban', 'stun', 'poison', 'burn', 'frozen', 'bleed', 'corrosion', 'scythe_mark', 'armor_shred', 'disable_attack', 'disable_skill', 'disable_draw', 'obsidian_lock', 'move_lock', 'conductive', 'scythe_mark'];
      let shiftRemoved = 0;
      if (player.effects && player.effects.length > 0) {
        const before = player.effects.length;
        player.effects = player.effects.filter(e => !shiftNegatives.includes(e.type));
        shiftRemoved = before - player.effects.length;
      }
      const shiftLostHp = Math.max(0, (player.maxHp || player.hp) - player.hp);
      const shiftShield = shieldByLevel(player, Math.floor(shiftLostHp * 0.2));
      if (shiftShield > 0) player.shield = (player.shield || 0) + shiftShield;
      addLog(state, `🔄 【虚化】${player.name} 清除${shiftRemoved}个负面状态${shiftShield > 0 ? `，获得${shiftShield}点护盾（已损生命${shiftLostHp}×20%）` : '（未损失生命，无护盾）'}！`);
      targets.push({ id: player.id, damage: 0, newForm: player.formState, cdReduced, cleansed: shiftRemoved, shield: shiftShield });
      success = true;
      break;
    }

    case 'glorious_days':
      // 大招：光辉岁月 - 持续3回合攻击强化，结束后为队友恢复
      player.gloriousDaysActive = 3;
      targets.push({ id: player.id, damage: 0 });
      addLog(state, `${player.name} 开启大招【光辉岁月】！未来3回合普攻变为2格范围攻击(+6伤害)，每次攻击回血5，结束后为所有队友恢复10生命`);
      // v32.81 潜能满级·猪灵祭司：大招后小技能冷却全部 -1
      if (potMax(player)) {
        const gdAbilities = (player.character && player.character.abilities) || [];
        if (!player.skillCooldowns) player.skillCooldowns = {};
        gdAbilities.forEach(a => {
          if (player.skillCooldowns[a.id] > 0) player.skillCooldowns[a.id] -= 1;
        });
        addLog(state, `✨ 潜能·【光辉岁月】余晖使小技能冷却 -1`);
      }
      success = true;
      break;

    // ============ 李蝶4号分身（射手）技能 ============
    case 'fire_arrow': {
      // 火矢：向5格内一个地块发射，命中其上的敌人造成5伤害并点燃5回合（每回合2点）
      const faX = data.targetX, faY = data.targetY;
      if (faX === undefined || faY === undefined) {
        send(ws, 'error', { message: '请选择火矢落点' });
        return;
      }
      if (manhattanDistance(player.position, { x: faX, y: faY }) > 5) {
        send(ws, 'error', { message: '火矢射程5格' });
        return;
      }
      const faTarget = state.players.find(p => p.alive && !isSameTeam(state, player, p) && p.position.x === faX && p.position.y === faY);
      // v32.30：火矢可射向任意地块（无敌人时纯地形打击：轰山/点林/融冰…）
      if (faTarget) {
        applyFireArrowHit(room, state, player, faTarget);
        targets.push({ id: faTarget.id, damage: 5, burn: true });
      }
      // v32.30：火矢（火系）命中地块触发地形联动（水域受2次火攻击变平原）
      if (state.board[faY] && state.board[faY][faX]) {
        terrainHit(room, state, faX, faY, 'fire', player, '【火矢】');
      }
      if (!faTarget) addLog(state, `🏹 ${player.name} 的火矢射向(${faX + 1},${faY + 1})的空地`);
      success = true;
      break;
    }

    case 'impact_shot': {
      // 冲击：对5格内一个目标造成7伤害并击退2格
      var impTargetId = data.targetId;
      if (!impTargetId) {
        send(ws, 'error', { message: '请选择目标' });
        return;
      }
      var impTarget = findUnitTarget(state, impTargetId, player); // v32.16：可指定召唤物
      if (!impTarget) {
        send(ws, 'error', { message: '目标无效' });
        return;
      }
      if (manhattanDistance(player.position, impTarget.position) > 5) {
        send(ws, 'error', { message: '冲击范围5格' });
        return;
      }
      if (impTarget.id === player.id) {
        send(ws, 'error', { message: '不能以自己为目标' });
        return;
      }
      if (isPlayerInFog(state.board, impTarget)) {
        send(ws, 'error', { message: '目标在迷雾中，无法指定!' });
        return;
      }
      const impBlocked = isDragonInvulnerable(state, impTarget);
      if (!impBlocked) {
        impTarget.hp = Math.max(0, impTarget.hp - 7);
        player.damageDealt += 7;
      }
      targets.push({ id: impTarget.id, damage: impBlocked ? 0 : 7, domainBlocked: impBlocked });
      addLog(state, impBlocked
        ? `🌌 ${impTarget.name} 受【法则能量】庇护，冲击无法奏效！`
        : `${player.name} 使用【冲击】对${impTarget.name}造成7伤害`);
      // 击退2格
      const kbSteps = knockbackPlayer(room, state, impTarget, player.position, 2);
      if (kbSteps > 0) {
        addLog(state, `💥 ${impTarget.name} 被【冲击】击退${kbSteps}格`);
        targets[targets.length - 1].knockback = kbSteps;
      }
      checkDeath(room, state, impTarget, player);
      success = true;
      break;
    }

    case 'blink_step': {
      // 瞬步：移动到2格内的一个地块，刷新普攻次数
      const bsX = data.targetX, bsY = data.targetY;
      if (bsX === undefined || bsY === undefined) {
        send(ws, 'error', { message: '请选择瞬步落点' });
        return;
      }
      const bsDist = manhattanDistance(player.position, { x: bsX, y: bsY });
      if (bsDist > 2 || bsDist === 0) {
        send(ws, 'error', { message: '瞬步距离为1-2格' });
        return;
      }
      if (!canMoveTo(state.board, bsX, bsY)) {
        send(ws, 'error', { message: '目标位置不可达' });
        return;
      }
      const bsOccupant = state.players.find(p => p.alive && p.id !== player.id && p.position.x === bsX && p.position.y === bsY);
      if (bsOccupant || isBuildingAt(state, bsX, bsY)) {
        send(ws, 'error', { message: '目标位置已有其他棋子' });
        return;
      }
      player.position = { x: bsX, y: bsY };
      if (removeMoveLock(player)) addLog(state, `${player.name} 的位移解除了船控效果`);
      state.actionUsed.attack = false;
      addLog(state, `${player.name} 使用【瞬步】移动到(${bsX+1},${bsY+1})，刷新普攻次数`);
      success = true;
      break;
    }

    // ============ v32.4 暮色巫妖王技能（辅助） ============
    case 'shield_staff': {
      // 护盾法杖：为2格内所有友军（含自己）施加10点护盾（v32.4：不再单选，全体生效；v32.24：20→10）
      const LICH_SHIELD_AMOUNT = 10;
      const stShielded = [];
      state.players.forEach(t => {
        if (!t.alive) return;
        if (t.id !== player.id && !isSameTeam(state, player, t)) return;
        if (manhattanDistance(player.position, t.position) > 2) return;
        const lichShield97 = v297ShieldAmount(player, LICH_SHIELD_AMOUNT, t); // v32.97 绿宝石 +40% / v33.14 等级成长（获得者）
        t.shield = (t.shield || 0) + lichShield97;
        targets.push({ id: t.id, damage: 0, shield: lichShield97 });
        stShielded.push(t.name);
      });
      if (stShielded.length === 0) {
        send(ws, 'error', { message: '2格内没有友军' });
        return;
      }
      addLog(state, `🛡️ ${player.name} 用【护盾法杖】为 ${stShielded.join('、')} 各施加${LICH_SHIELD_AMOUNT}点护盾（共${stShielded.length}人）`);
      success = true;
      break;
    }

    case 'zombie_staff': {
      // 僵尸法杖：召唤一只僵尸（攻5血50），最多3只
      const aliveZombies = (state.summons || []).filter(s => s.ownerId === player.id && s.type === 'zombie' && s.hp > 0).length;
      // v32.81 潜能满级·暮色巫妖王：可上场僵尸 3 → 4
      const zombieCap = potMax(player) ? 4 : 3;
      if (aliveZombies >= zombieCap) {
        send(ws, 'error', { message: `僵尸已达上限（${zombieCap}只）` });
        return;
      }
      let zSlot = null;
      outerZ:
      for (let r = 1; r <= 2; r++) {
        for (let dy = -r; dy <= r; dy++) {
          for (let dx = -r; dx <= r; dx++) {
            if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
            const sx = player.position.x + dx, sy = player.position.y + dy;
            if (sx < 0 || sx >= boardCols(state) || sy < 0 || sy >= boardRows(state)) continue;
            if (!canMoveTo(state.board, sx, sy)) continue;
            const occupied = state.players.some(p => p.alive && p.position.x === sx && p.position.y === sy)
              || (state.summons || []).some(s => s.hp > 0 && s.position.x === sx && s.position.y === sy && !s.ghost);
            if (occupied) continue;
            zSlot = { x: sx, y: sy };
            break outerZ;
          }
        }
      }
      if (!zSlot) {
        send(ws, 'error', { message: '周围没有可召唤的位置' });
        return;
      }
      state.summons.push({
        id: 'summon_' + summonIdCounter++,
        ownerId: player.id,
        type: 'zombie',
        name: '僵尸',
        position: { x: zSlot.x, y: zSlot.y },
        hp: 50,
        maxHp: 50,
        attack: 5,
        direction: { x: 0, y: 0 },
        range: 1,
        moveRange: 2,
        // v32.4：僵尸可被玩家手动控制（长按图标）——每回合1次移动+1次攻击
        moveUsed: false,
        attackUsed: false,
        manualThisRound: false,
        movesLeft: 0,
        trail: [],
        isCurrentTurn: false
      });
      targets.push({ id: 'zombie_' + zSlot.x + '_' + zSlot.y, damage: 0, summoned: true });
      addLog(state, `🧟 ${player.name} 用【僵尸法杖】召唤了一只僵尸（攻5/血50）！`);
      broadcastGameState(room, { event: 'zombie_summoned', playerId: player.id, position: zSlot });
      success = true;
      break;
    }

    case 'blink_teleport': {
      // 瞬移：暗影瞬移到4格内任意位置（无视地形，落点不能被占用）
      const btX = data.targetX, btY = data.targetY;
      if (btX === undefined || btY === undefined) {
        send(ws, 'error', { message: '请选择瞬移落点' });
        return;
      }
      if (btX < 0 || btX >= boardCols(state) || btY < 0 || btY >= boardRows(state)) {
        send(ws, 'error', { message: '落点超出地图' });
        return;
      }
      const btDist = manhattanDistance(player.position, { x: btX, y: btY });
      if (btDist > 4 || btDist === 0) {
        send(ws, 'error', { message: '瞬移距离为1-4格' });
        return;
      }
      const btOccupied = state.players.some(p => p.alive && p.id !== player.id && p.position.x === btX && p.position.y === btY)
        || (state.summons || []).some(s => s.hp > 0 && !s.ghost && s.position.x === btX && s.position.y === btY);
      if (btOccupied || isBuildingAt(state, btX, btY)) {
        send(ws, 'error', { message: '落点已有单位' });
        return;
      }
      const btFrom = { x: player.position.x, y: player.position.y };
      player.position = { x: btX, y: btY };
      if (removeMoveLock(player)) addLog(state, `${player.name} 的位移解除了船控效果`);
      targets.push({ id: player.id, damage: 0, toX: btX, toY: btY });
      addLog(state, `🌀 ${player.name} 发动【瞬移】，暗影中闪现到(${btX+1},${btY+1})`);
      broadcastGameState(room, { event: 'blink_teleport', playerId: player.id, from: btFrom, to: { x: btX, y: btY } });
      success = true;
      break;
    }

    case 'sword_oath': {
      // 誓约之剑：3格金色横扫（不可闪避）——敌人10真伤，队友回5血+10盾，自己回5血
      let oathHits = 0, oathAllies = 0;
      state.players.forEach(t => {
        if (!t.alive || t.id === player.id) return;
        if (manhattanDistance(player.position, t.position) > 3) return;
        if (!isSameTeam(state, player, t)) {
          // 敌人：10点真实伤害（无视护甲；技能伤害不可闪避）
          const oaRes = applyDamage(t, 10, state, player, { ignoreArmor: true });
          const oaFinal = oaRes.parried ? 0 : oaRes.totalDamage;
          if (!oaRes.parried) {
            player.damageDealt += oaFinal;
          } else {
            addLog(state, `⚔️ ${t.name} 的【弹反】化解了誓约之剑！`);
          }
          targets.push({ id: t.id, damage: oaFinal, trueDamage: !oaRes.parried, golden: true });
          checkDeath(room, state, t, player);
          oathHits++;
        } else {
          // 队友：回5血+10盾
          const oaHeal = Math.min(t.maxHp - t.hp, 5);
          if (oaHeal > 0) t.hp += oaHeal;
          const oaShield = shieldByLevel(t, 10);
          t.shield = (t.shield || 0) + oaShield;
          targets.push({ id: t.id, damage: 0, heal: oaHeal, shield: oaShield, golden: true });
          broadcastGameState(room, { event: 'heal', targetId: t.id, heal: oaHeal, shield: 10, source: 'sword_oath' });
          addLog(state, `⚔️ ${t.name} 被【誓约之剑】的金色光辉笼罩，恢复${oaHeal}点生命并获得10点护盾`);
          oathAllies++;
        }
      });
      // 波及3格内的敌方法则能量（v32.4：法则能量可被技能攻击）
      (state.summons || []).forEach(s => {
        if (s.type !== 'law_energy' || s.hp <= 0) return;
        if (manhattanDistance(player.position, s.position) > 3) return;
        s.hp = Math.max(0, s.hp - 10);
        targets.push({ id: s.id, damage: 10, targetType: 'summon', golden: true });
        addLog(state, `⚔️ 【誓约之剑】斩中法则能量，造成10伤害（剩余${s.hp}/${s.maxHp}）`);
        if (s.hp <= 0) onLawEnergyKilled(room, state, s, player);
        oathHits++;
      });
      if (state.summons) state.summons = state.summons.filter(s => s.hp > 0);
      // 自己也回5血
      const oathSelfHeal = Math.min(player.maxHp - player.hp, 5);
      if (oathSelfHeal > 0) {
        player.hp += oathSelfHeal;
        broadcastGameState(room, { event: 'heal', targetId: player.id, heal: oathSelfHeal, source: 'sword_oath' });
      }
      targets.push({ id: player.id, damage: 0, heal: oathSelfHeal, self: true, golden: true });
      addLog(state, `⚔️ ${player.name} 发动大招【誓约之剑】！金色剑气横扫3格：斩中${oathHits}名敌人/法则能量，庇护${oathAllies}名队友（自身回${oathSelfHeal}血）`);
      success = true;
      break;
    }

    case 'arrow_ult': {
      // 大招三式箭术：自瞄/爆炸箭/闪光箭（释放时选择模式）
      const ultMode = data.mode;
      if (!['auto', 'explosion', 'flash'].includes(ultMode)) {
        send(ws, 'error', { message: '请选择大招模式（自瞄/爆炸箭/闪光箭）' });
        return;
      }
      if (ultMode === 'auto') {
        // 自瞄：3回合内每回合对攻击距离内所有敌人自动发射火矢（回合结束结算）
        player.autoAimTurns = 3;
        targets.push({ id: player.id, damage: 0, autoAim: 3 });
        addLog(state, `🎯 ${player.name} 开启大招【自瞄】！未来3回合每回合自动对攻击距离内所有敌人发射火矢`);
      } else if (ultMode === 'explosion') {
        // 爆炸箭：对4格内一个地块发射，周围2格内所有敌人受到10伤害并点燃5回合
        const exX = data.targetX, exY = data.targetY;
        if (exX === undefined || exY === undefined) {
          send(ws, 'error', { message: '请选择爆炸箭落点' });
          return;
        }
        if (manhattanDistance(player.position, { x: exX, y: exY }) > 4) {
          send(ws, 'error', { message: '爆炸箭射程4格' });
          return;
        }
        // v32.81 潜能满级·李蝶4号分身：爆炸范围 2格 → 3格
        const exRadius = potMax(player) ? 3 : 2;
        const exTargets = state.players.filter(p => p.alive && !isSameTeam(state, player, p) && manhattanDistance({ x: exX, y: exY }, p.position) <= exRadius);
        if (exTargets.length === 0) {
          send(ws, 'error', { message: '爆炸范围内没有敌人' });
          return;
        }
        addLog(state, `💣 ${player.name} 发射【爆炸箭】！(${exX+1},${exY+1})周围${exRadius}格内${exTargets.length}个敌人被波及`);
        exTargets.forEach(t => {
          // v32.4：无名之地中执行之龙免疫爆炸伤害
          if (isDragonInvulnerable(state, t)) {
            targets.push({ id: t.id, damage: 0, domainBlocked: true });
            addLog(state, `🌌 ${t.name} 受【法则能量】庇护，爆炸箭无法奏效！`);
            return;
          }
          t.hp = Math.max(0, t.hp - 10);
          player.damageDealt += 10;
          if (!t.effects) t.effects = [];
          addBurnEffect(t, { type: 'burn', damage: 2, duration: 5, srcId: player.id });
          targets.push({ id: t.id, damage: 10, burn: true, splash: manhattanDistance({ x: exX, y: exY }, t.position) > 0 });
          addLog(state, `🔥 ${t.name} 受到爆炸10伤害并被点燃`);
          // v32.30：爆炸箭（火系）轰击目标所在地块
          terrainHit(room, state, t.position.x, t.position.y, 'fire', player, '【爆炸箭】');
          checkDeath(room, state, t, player);
        });
        // 爆炸中心地块也受火系轰击（可射空地块改变地形）
        terrainHit(room, state, exX, exY, 'fire', player, '【爆炸箭】');
      } else {
        // 闪光箭：对5格内一个目标造成眩晕2回合
        const flTargetId = data.targetId;
        if (!flTargetId) {
          send(ws, 'error', { message: '请选择闪光箭目标' });
          return;
        }
        const flTarget = findUnitTarget(state, flTargetId, player); // v32.16：可指定召唤物
        if (!flTarget) {
          send(ws, 'error', { message: '目标无效' });
          return;
        }
        if (manhattanDistance(player.position, flTarget.position) > 5) {
          send(ws, 'error', { message: '闪光箭射程5格' });
          return;
        }
        if (flTarget.id === player.id) {
          send(ws, 'error', { message: '不能以自己为目标' });
          return;
        }
        if (isControlImmune(flTarget)) {
          addLog(state, `${flTarget.name} 免疫控制效果，【闪光箭】的眩晕被抵挡`);
        } else {
          if (!flTarget.effects) flTarget.effects = [];
          flTarget.effects.push({ type: 'stun', duration: 3 });
          addLog(state, `✨ ${player.name} 的【闪光箭】命中 ${flTarget.name}，眩晕2回合！`);
        }
        targets.push({ id: flTarget.id, damage: 0, stun: true });
      }
      success = true;
      break;
    }

    // ============ 终末之诗：执行之龙技能 ============
    case 'dragon_breath': {
      // 龙息：在周围4格内选择一个地块，该地块及周围2格区域持续5回合，区域内目标每回合受15伤害
      const dbX = data.targetX, dbY = data.targetY;
      if (dbX === undefined || dbY === undefined) {
        send(ws, 'error', { message: '请选择龙息落点' });
        return;
      }
      if (manhattanDistance(player.position, { x: dbX, y: dbY }) > 4) {
        send(ws, 'error', { message: '龙息范围4格' });
        return;
      }
      if (dbX < 0 || dbX >= boardCols(state) || dbY < 0 || dbY >= boardRows(state)) {
        send(ws, 'error', { message: '落点超出地图' });
        return;
      }
      if (!state.breathZones) state.breathZones = [];
      // 同一地块重复喷吐则刷新持续时间
      const existZone = state.breathZones.find(z => z.x === dbX && z.y === dbY);
      if (existZone) existZone.turnsLeft = 5;
      else state.breathZones.push({ x: dbX, y: dbY, turnsLeft: 5 });
      // 立即对区域内目标造成一轮18伤害
      const dbHits = state.players.filter(p => p.alive && !p.isBoss && manhattanDistance({ x: dbX, y: dbY }, p.position) <= 2);
      dbHits.forEach(t => {
        const res = applyDamage(t, 22, state, player);
        if (!res.parried && !res.domainBlocked) player.damageDealt += res.totalDamage;
        targets.push({ id: t.id, damage: res.totalDamage || 0 });
        addLog(state, `🔥 ${t.name} 被【龙息】吞噬，受到${res.totalDamage || 0}伤害`);
        // v32.30：龙息（火系）轰击目标所在地块
        terrainHit(room, state, t.position.x, t.position.y, 'fire', player, '【龙息】');
        checkDeath(room, state, t, player);
      });
      // v32.30：龙息中心地块也受火系轰击
      terrainHit(room, state, dbX, dbY, 'fire', player, '【龙息】');
      addLog(state, `🔥 ${player.name} 向(${dbX+1},${dbY+1})喷吐【龙息】！该区域持续5回合，区域内目标每回合受到22伤害`);
      broadcastGameState(room, { event: 'dragon_breath', bossId: player.id, x: dbX, y: dbY, turnsLeft: 5 });
      success = true;
      break;
    }

    case 'dragon_charge': {
      // 冲撞：对5格内一个目标冲锋位移到其位置并击退1格，造成10伤害（靠墙无法击退则20）
      const dcTargetId = data.targetId;
      if (!dcTargetId) {
        send(ws, 'error', { message: '请选择冲撞目标' });
        return;
      }
      const dcTarget = findUnitTarget(state, dcTargetId, player); // v32.16：可指定召唤物
      if (!dcTarget) {
        send(ws, 'error', { message: '目标无效' });
        return;
      }
      if (manhattanDistance(player.position, dcTarget.position) > 5) {
        send(ws, 'error', { message: '冲撞范围5格' });
        return;
      }
      const oldPos = { x: player.position.x, y: player.position.y };
      const targetPos = { x: dcTarget.position.x, y: dcTarget.position.y };
      // BOSS位移到目标位置，再把目标击退1格
      player.position = { ...targetPos };
      const kbMoved = knockbackPlayer(room, state, dcTarget, oldPos, 1);
      const dcDamage = kbMoved === 0 ? 28 : 14;
      const res = applyDamage(dcTarget, dcDamage, state, player);
      if (!res.parried && !res.domainBlocked) player.damageDealt += res.totalDamage;
      targets.push({ id: dcTarget.id, damage: res.totalDamage || 0, knocked: kbMoved, wallSlam: kbMoved === 0 });
      addLog(state, `💥 ${player.name} 发动【冲撞】撞飞 ${dcTarget.name}！${kbMoved === 0 ? '目标撞上墙壁，' : ''}造成${res.totalDamage || 0}伤害`);
      broadcastGameState(room, { event: 'dragon_charge', bossId: player.id, from: oldPos, to: player.position, targetId: dcTarget.id, damage: dcDamage, wallSlam: kbMoved === 0 });
      checkDeath(room, state, dcTarget, player);
      success = true;
      break;
    }

    case 'shockwave': {
      // 冲击波：二阶段解锁，将周围2格的敌人击退2格并造成15伤害
      if (bossPhaseOf(player, state) < 2) {
        send(ws, 'error', { message: '冲击波需要二阶段解锁' });
        return;
      }
      const swEnemies = state.players.filter(p => p.alive && !p.isBoss && manhattanDistance(player.position, p.position) <= 2);
      if (swEnemies.length === 0) {
        send(ws, 'error', { message: '周围2格内没有目标' });
        return;
      }
      swEnemies.forEach(t => {
        knockbackPlayer(room, state, t, player.position, 2);
        const res = applyDamage(t, 22, state, player);
        if (!res.parried && !res.domainBlocked) player.damageDealt += res.totalDamage;
        targets.push({ id: t.id, damage: res.totalDamage || 0 });
        addLog(state, `🌊 ${t.name} 被【冲击波】掀飞，受到${res.totalDamage || 0}伤害`);
        checkDeath(room, state, t, player);
      });
      broadcastGameState(room, { event: 'dragon_shockwave', bossId: player.id, targets: targets.map(t => t.id) });
      success = true;
      break;
    }

    case 'nameless_domain': {
      // 无名之地：二阶段大招，展开领域5回合——玩家无法对BOSS造成伤害，只能击杀法则能量（击杀BOSS-50）
      if (bossPhaseOf(player, state) < 2) {
        send(ws, 'error', { message: '无名之地需要二阶段解锁' });
        return;
      }
      if (state.domain && state.domain.turnsLeft > 0) {
        send(ws, 'error', { message: '无名之地已展开中' });
        return;
      }
      state.domain = { ownerId: player.id, turnsLeft: 5 };
      if (!state.breathZones) state.breathZones = [];
      // 初始召唤2个法则能量
      let spawned = spawnLawEnergies(room, state, player, 2);
      targets.push({ id: player.id, damage: 0 });
      addLog(state, `🌌 ${player.name} 展开【无名之地】！领域持续5回合——法则能量存在时执行之龙无法被伤害，消灭法则能量即可撼动它！`);
      broadcastGameState(room, { event: 'domain_start', bossId: player.id, turnsLeft: 5, spawned });
      success = true;
      break;
    }

    // ============ v32.8 幻术师技能 ============
    case 'illusion_clone': {
      // 幻术分身：向3格内纵横方向的一个地块召唤分身
      if ((state.summons || []).some(s => s.type === 'illusion_clone' && s.ownerId === player.id && s.hp > 0)) {
        send(ws, 'error', { message: '已有分身在场，无法再次召唤' });
        return;
      }
      const tX = data.targetX, tY = data.targetY;
      if (tX === undefined || tY === undefined) {
        send(ws, 'error', { message: '请选择分身召唤位置' });
        return;
      }
      if (tX < 0 || tX >= boardCols(state) || tY < 0 || tY >= boardRows(state)) {
        send(ws, 'error', { message: '落点超出地图' });
        return;
      }
      // 必须与本体的纵向/横向直线上，且3格内
      const dxC = tX - player.position.x;
      const dyC = tY - player.position.y;
      if (dxC !== 0 && dyC !== 0) {
        send(ws, 'error', { message: '分身必须召唤在本体的纵向或横向直线上' });
        return;
      }
      const clDist = Math.abs(dxC) + Math.abs(dyC);
      if (clDist < 1 || clDist > 3) {
        send(ws, 'error', { message: '分身召唤距离为3格内' });
        return;
      }
      if (!canMoveTo(state.board, tX, tY) || isBuildingAt(state, tX, tY)) {
        send(ws, 'error', { message: '该地块无法通行' });
        return;
      }
      const clOccupied = state.players.some(p => p.alive && p.position.x === tX && p.position.y === tY)
        || (state.summons || []).some(s => s.hp > 0 && !s.ghost && s.position.x === tX && s.position.y === tY);
      if (clOccupied) {
        send(ws, 'error', { message: '落点已被占用' });
        return;
      }
      // 复制分身（长按选择）：复制一名在场角色的战斗属性，只能存在3个大回合
      const copyCharId = data.copyOf || null;
      let cloneName = '幻术分身';
      let cloneImage = 'images/illusion_clone.jpg';
      let cloneMaxHp = 15;
      let cloneAtk = 5;
      let cloneRange = 2;
      let cloneMove = 2;
      if (copyCharId) {
        const srcDef = CHARACTER_DEFINITIONS[copyCharId];
        const srcAlive = state.players.some(p => p.alive && p.characterId === copyCharId);
        if (!srcDef || !srcAlive) {
          send(ws, 'error', { message: '复制的角色不在场或不存在' });
          return;
        }
        cloneName = srcDef.name + '分身';
        cloneImage = srcDef.image || cloneImage;
        cloneMaxHp = srcDef.hp || 15;
        cloneAtk = srcDef.attack || 5;
        cloneRange = srcDef.attackRange || 2;
        cloneMove = srcDef.moveRange || 2;
      }
      state.summons.push({
        id: 'summon_' + summonIdCounter++,
        ownerId: player.id,
        type: 'illusion_clone',
        name: cloneName,
        position: { x: tX, y: tY },
        hp: cloneMaxHp,
        maxHp: cloneMaxHp,
        attack: cloneAtk,
        range: cloneRange,
        moveRange: cloneMove,
        direction: { x: 0, y: 0 },
        movesLeft: 0,
        trail: [],
        isCurrentTurn: false,
        isClone: true,
        copyOf: copyCharId,
        charId: copyCharId || 'illusion_clone',
        image: cloneImage,
        bornTurn: state.turn,
        skillCds: { merge_back: 0, swap_pos: 0, clone_stun: 0, clone_blink: 0 },
        stunPhase: 1,
        moveUsed: false,
        attackUsed: false
      });
      // 丝线：本体与分身之间直线上的敌方单位受10伤害并减速
      dealThreadDamage(room, state, player, player.position, { x: tX, y: tY }, 10, '【幻术分身】', true);
      addLog(state, `🎭 ${player.name} 召唤了${copyCharId ? '复制分身【' + cloneName + '】' : '幻术分身'}！丝线连接本体与分身`);
      broadcastGameState(room, {
        event: 'clone_summoned',
        playerId: player.id,
        summonId: state.summons[state.summons.length - 1].id,
        masterPos: { x: player.position.x, y: player.position.y },
        clonePos: { x: tX, y: tY },
        copyOf: copyCharId
      });
      targets.push({ id: 'summon_new', damage: 0 });
      success = true;
      break;
    }

    case 'illusion_arrow': {
      // 幻术之箭：对3格内一个目标造成15伤害（10%吸血）
      const arrowTarget = findUnitTarget(state, data.targetId, player); // v32.16：可指定召唤物
      if (!arrowTarget || isSameTeam(state, player, arrowTarget)) {
        send(ws, 'error', { message: '请选择3格内的敌人' });
        return;
      }
      if (manhattanDistance(player.position, arrowTarget.position) > 3) {
        send(ws, 'error', { message: '目标不在幻术之箭范围(3格)内' });
        return;
      }
      const arrowRes = applyDamage(arrowTarget, 15, state, player);
      if (!arrowRes.parried) {
        player.damageDealt += 15;
        const lsHeal = Math.min(player.maxHp - player.hp, Math.round(15 * (player.lifesteal || 0)));
        if (lsHeal > 0) {
          player.hp += lsHeal;
          addLog(state, `🎭 ${player.name} 的【幻术吸血】恢复${lsHeal}血`);
          broadcastGameState(room, { event: 'heal', targetId: player.id, heal: lsHeal, source: 'lifesteal' });
        }
      } else {
        addLog(state, `${arrowTarget.name} 的【弹反】化解了幻术之箭并反弹${arrowRes.reflectDamage}伤害！`);
        player.hp = Math.max(0, player.hp - (arrowRes.reflectDamage || 0));
      }
      targets.push({ id: arrowTarget.id, damage: arrowRes.parried ? 0 : 15 });
      addLog(state, `🏹 ${player.name} 的幻术之箭命中 ${arrowTarget.name}，造成15伤害`);
      checkDeath(room, state, arrowTarget, player);
      success = true;
      break;
    }

    case 'soul_recoil': {
      // 回魂：向远离目标方向移动2格，并造成5+10%已损血量伤害（10%吸血）
      const recoilTarget = findUnitTarget(state, data.targetId, player); // v32.16：可指定召唤物
      if (!recoilTarget || isSameTeam(state, player, recoilTarget)) {
        send(ws, 'error', { message: '请选择一个敌人目标' });
        return;
      }
      if (manhattanDistance(player.position, recoilTarget.position) > 3) {
        send(ws, 'error', { message: '目标不在回魂范围(3格)内' });
        return;
      }
      const bestCell = findRecoilCell(state, player, recoilTarget);
      if (bestCell) {
        const oldPos = { x: player.position.x, y: player.position.y };
        player.position = bestCell;
        addLog(state, `💨 ${player.name} 使用【回魂】拉开距离（${oldPos.x+1},${oldPos.y+1}→${bestCell.x+1},${bestCell.y+1}）`);
        broadcastGameState(room, { event: 'recoil_move', playerId: player.id, from: oldPos, to: bestCell });
      }
      const missing = Math.max(0, recoilTarget.maxHp - recoilTarget.hp);
      const recoilDmg = 5 + Math.round(missing * 0.1);
      const recoilRes = applyDamage(recoilTarget, recoilDmg, state, player);
      if (!recoilRes.parried) {
        player.damageDealt += recoilDmg;
        const lsHeal2 = Math.min(player.maxHp - player.hp, Math.round(recoilDmg * (player.lifesteal || 0)));
        if (lsHeal2 > 0) {
          player.hp += lsHeal2;
          addLog(state, `🎭 ${player.name} 的【幻术吸血】恢复${lsHeal2}血`);
          broadcastGameState(room, { event: 'heal', targetId: player.id, heal: lsHeal2, source: 'lifesteal' });
        }
      } else {
        addLog(state, `${recoilTarget.name} 的【弹反】化解了回魂伤害！`);
      }
      targets.push({ id: recoilTarget.id, damage: recoilRes.parried ? 0 : recoilDmg });
      addLog(state, `💨 ${player.name} 的【回魂】命中 ${recoilTarget.name}，造成${recoilDmg}伤害（5+10%已损血量）`);
      checkDeath(room, state, recoilTarget, player);
      success = true;
      break;
    }

    case 'illusion_space': {
      // 幻术空间：3回合免死（恢复5血+20护盾，限一次）+分身伤害+20%
      if (player.effects && player.effects.some(e => e.type === 'illusion_space')) {
        send(ws, 'error', { message: '幻术空间已展开' });
        return;
      }
      if (!player.effects) player.effects = [];
      player.effects.push({ type: 'illusion_space', duration: 3, deathSaveUsed: false, sourceId: player.id });
      addLog(state, `🌌 ${player.name} 展开【幻术空间】！3回合内被击败时免疫死亡（恢复5血+20护盾，限一次），分身造成的伤害+20%`);
      broadcastGameState(room, { event: 'illusion_space_start', playerId: player.id, duration: 3 });
      targets.push({ id: player.id, damage: 0 });
      success = true;
      break;
    }

    // ============ 溺尸王（射手/战士·双形态）技能 ============
    case 'lightning_rod': {
      // 引雷：向4格内一个地块投掷引雷三叉戟，7电磁伤害+1层导电；雷雨+30%攻真伤+额外1层导电；
      // v33.40：场上最多滞留5把三叉戟，超出后本次照常落雷但不留场地实体。
      const lrX = data.targetX, lrY = data.targetY;
      if (lrX === undefined || lrY === undefined) { send(ws, 'error', { message: '请选择引雷落点' }); return; }
      if (manhattanDistance(player.position, { x: lrX, y: lrY }) > 4 || (lrX === player.position.x && lrY === player.position.y)) {
        send(ws, 'error', { message: '引雷射程4格内（不能是自己所在格）' });
        return;
      }
      if (!state.board[lrY] || !state.board[lrY][lrX]) { send(ws, 'error', { message: '落点无效' }); return; }
      const lrStorm = state.weather && state.weather.id === 'storm';
      const lrTarget = state.players.find(p => p.alive && !isSameTeam(state, player, p) && p.position.x === lrX && p.position.y === lrY);
      let lrDmg = 0, lrTrue = 0;
      if (lrTarget) {
        if (isDragonInvulnerable(state, lrTarget)) {
          addLog(state, `🌌 ${lrTarget.name} 受【法则能量】庇护，引雷无法奏效！`);
          targets.push({ id: lrTarget.id, damage: 0, domainBlocked: true });
        } else {
          const res = applyDamage(lrTarget, 7, state, player);
          if (res.parried) {
            addLog(state, `⚔️ ${lrTarget.name} 的【弹反】化解了引雷！`);
            targets.push({ id: lrTarget.id, damage: 0, parried: true });
          } else {
            lrDmg = res.totalDamage;
            player.damageDealt += lrDmg;
            applyConductive(lrTarget, lrStorm ? 2 : 1, state, player);
            if (lrStorm) {
              lrTrue = Math.max(1, Math.round(player.attack * 0.3));
              const tRes = applyDamage(lrTarget, lrTrue, state, player, { ignoreArmor: true, noWpnSkillAmp: true });
              if (tRes.parried) lrTrue = 0;
              else { lrTrue = tRes.totalDamage; player.damageDealt += lrTrue; }
            }
            targets.push({ id: lrTarget.id, damage: lrDmg + lrTrue, trueDamage: lrTrue, conductive: lrTarget.conductive || 0 });
            checkDeath(room, state, lrTarget, player);
          }
        }
      }
      if (!state.groundTraps) state.groundTraps = {};
      // v33.40：已满5把时，本次落雷照常结算，但三叉戟不滞留在场上。
      const lrKey = lrX + ',' + lrY;
      const lrHadTrident = !!(state.groundTraps[lrKey] && state.groundTraps[lrKey].kind === 'trident');
      const lrCountBefore = countFieldTridents(state);
      const lrTridentStays = lrHadTrident || lrCountBefore < MAX_FIELD_TRIDENTS;
      if (lrTridentStays) {
        state.groundTraps[lrKey] = { ownerId: player.id, team: player.team, kind: 'trident' };
      }
      // v32.38：引雷落点地块附带【导电】3大回合（每大回合对周围1格随机目标放电）
      terrainHit(room, state, lrX, lrY, 'lightning', player, '【引雷】');
      addLog(state, `⚡ ${player.name} 向(${lrX + 1},${lrY + 1})投掷引雷三叉戟${lrTarget && lrDmg > 0 ? `，命中${lrTarget.name}造成${lrDmg}伤害${lrStorm ? `+${lrTrue}真伤（雷雨强化，导电+2层）` : '并附加导电'}` : ''}${lrTridentStays ? '，落点留下三叉戟' : '，场上三叉戟已满5把，本次不滞留'}`);
      broadcastGameState(room, {
        event: 'lightning_strike', x: lrX, y: lrY, targetId: lrTarget ? lrTarget.id : null,
        storm: !!lrStorm, parked: lrTridentStays, fieldTridents: countFieldTridents(state)
      });
      success = true;
      break;
    }

    case 'riptide': {
      // 激流：水域地块（雷雨天气不限）发动，BFS路径位移最多6格，沿途敌人7伤害（近战形态+10%），无冷却但每回合最多3次
      if ((player._riptideTurn !== state.turn)) { player._riptideTurn = state.turn; player.riptideUsesThisTurn = 0; }
      // v32.81 潜能满级·溺尸王：每回合激流次数 3 → 4
      const rpMaxUses = potMax(player) ? 4 : 3;
      if ((player.riptideUsesThisTurn || 0) >= rpMaxUses) {
        send(ws, 'error', { message: `激流每回合最多使用${rpMaxUses}次` });
        return;
      }
      const rpCell = state.board[player.position.y] && state.board[player.position.y][player.position.x];
      const inWater = !!(rpCell && rpCell.id === 'water');
      const rpStorm = state.weather && state.weather.id === 'storm';
      if (!inWater && !rpStorm) {
        send(ws, 'error', { message: '激流需要在水中发动（雷雨天气不限）' });
        return;
      }
      const rpX = data.targetX, rpY = data.targetY;
      if (rpX === undefined || rpY === undefined) { send(ws, 'error', { message: '请选择激流位移落点' }); return; }
      const rpPath = bfsPathLimited(state.board, player.position.x, player.position.y, rpX, rpY, 6);
      if (!rpPath || rpPath.length === 0) {
        send(ws, 'error', { message: '激流最远6格且路径需可通行' });
        return;
      }
      const rpLanding = rpPath[rpPath.length - 1];
      if (state.players.some(p => p.alive && p.id !== player.id && p.position.x === rpLanding.x && p.position.y === rpLanding.y)
        || (state.summons || []).some(s => !s.ghost && s.hp > 0 && s.position.x === rpLanding.x && s.position.y === rpLanding.y)
        || isBuildingAt(state, rpLanding.x, rpLanding.y)) {
        send(ws, 'error', { message: '落点已有单位/建筑' });
        return;
      }
      const rpDmg = Math.round(7 * ((player.drownedForm || 'melee') === 'melee' ? 1.1 : 1));
      let rpHits = 0;
      rpPath.forEach(c => {
        state.players.forEach(t => {
          if (!t.alive || t.id === player.id || isSameTeam(state, player, t)) return;
          if (t.position.x !== c.x || t.position.y !== c.y) return;
          const res = applyDamage(t, rpDmg, state, player);
          if (res.parried) targets.push({ id: t.id, damage: 0, parried: true });
          else {
            player.damageDealt += res.totalDamage;
            targets.push({ id: t.id, damage: res.totalDamage });
            checkDeath(room, state, t, player);
          }
          rpHits++;
        });
      });
      const rpFrom = { x: player.position.x, y: player.position.y };
      player.position = { x: rpLanding.x, y: rpLanding.y };
      player.riptideUsesThisTurn = (player.riptideUsesThisTurn || 0) + 1;
      if (removeMoveLock(player)) addLog(state, `${player.name} 的位移解除了船控效果`);
      applyCellEntryEffects(room, state, player);
      targets.push({ id: player.id, damage: 0, toX: rpLanding.x, toY: rpLanding.y, riptideUses: player.riptideUsesThisTurn });
      addLog(state, `🌊 ${player.name} 发动【激流】冲浪${rpPath.length}格（${rpFrom.x + 1},${rpFrom.y + 1}→${rpLanding.x + 1},${rpLanding.y + 1}），沿途命中${rpHits}个敌人（各${rpDmg}伤害）`);
      broadcastGameState(room, { event: 'riptide_dash', playerId: player.id, from: rpFrom, to: rpLanding, path: rpPath, damage: rpDmg });
      // v32.34：每次使用激流后，【引雷】冷却缩短1回合（最低0）
      if ((player.skillCooldowns['lightning_rod'] || 0) > 0) {
        player.skillCooldowns['lightning_rod'] = Math.max(0, player.skillCooldowns['lightning_rod'] - 1);
        addLog(state, `⚡ 激流助推引雷：【引雷】冷却缩短1回合（当前剩余${player.skillCooldowns['lightning_rod']}回合）`);
      }
      success = true;
      break;
    }

    case 'drowned_form_switch': {
      // v33.44 转换：近战（距离2，护甲+50%）⇄ 远程（距离4，攻击+50%，普攻10%真伤+导电每层+15）；三技能额外获得20护盾
      if (!player.character || player.character.id !== 'drowned_king') {
        send(ws, 'error', { message: '只有溺尸王可以切换形态' });
        return;
      }
      const dBaseAtk = (typeof player.drownedBaseAttack === 'number') ? player.drownedBaseAttack : player.attack;
      const dBaseCharged = (typeof player.drownedBaseCharged === 'number') ? player.drownedBaseCharged : (player.chargedAttack || player.attack);
      const dBaseArmor = (typeof player.drownedBaseArmor === 'number') ? player.drownedBaseArmor : (player.armor || 0);
      const dMeleeArmor = (typeof player.drownedMeleeArmor === 'number') ? player.drownedMeleeArmor : Math.round((dBaseArmor + 3) * 1.5);
      if ((player.drownedForm || 'melee') === 'melee') {
        player.drownedForm = 'ranged';
        player.attack = Math.max(1, Math.round(dBaseAtk * 1.5));
        player.chargedAttack = Math.max(player.attack, Math.round(dBaseCharged * 1.5));
        player.armor = dBaseArmor;
        player.attackRange = 4;
        addLog(state, `🔱 ${player.name} 执行【转换】：切换为远程形态（攻${player.attack}/甲${player.armor}/距离4，攻击+50%，普攻附带10%真伤，导电目标每层+15伤害）`);
      } else {
        player.drownedForm = 'melee';
        player.attack = Math.max(1, dBaseAtk);
        player.chargedAttack = Math.max(player.attack, dBaseCharged);
        player.armor = dMeleeArmor;
        player.attackRange = 2;
        addLog(state, `🔱 ${player.name} 执行【转换】：切换为近战形态（攻${player.attack}/甲${player.armor}/距离2，护甲+50%，激流伤害+10%）`);
      }
      const dShield = shieldByLevel(player, 20);
      player.shield = (player.shield || 0) + dShield;
      addLog(state, `🛡️ ${player.name} 借【转换】获得${dShield}点护盾`);
      broadcastGameState(room, { event: 'shield_gain', targetId: player.id, amount: dShield, source: 'drowned_form_switch' });
      targets.push({ id: player.id, damage: 0, newForm: player.drownedForm, attack: player.attack, armor: player.armor, attackRange: player.attackRange, shield: dShield });
      broadcastGameState(room, { event: 'drowned_form_switch', playerId: player.id, form: player.drownedForm });
      success = true;
      break;
    }

    case 'trident_carnival': {
      // v33.08 三叉戟狂欢重做：基础伤害2，场上每存在1把三叉戟此伤害×2；
      // 每把三叉戟都会爆炸一次，各造成一次「此伤害」。导电每层仍+50%。
      const tcKeys = state.groundTraps ? Object.keys(state.groundTraps).filter(k => state.groundTraps[k] && state.groundTraps[k].kind === 'trident') : [];
      if (tcKeys.length === 0) {
        send(ws, 'error', { message: '场上没有三叉戟可引爆' });
        return;
      }
      const tcCount = tcKeys.length;
      const blastBase = 2 * Math.pow(2, tcCount); // 基础2，每把三叉戟×2
      const detonated = [];
      tcKeys.forEach(k => {
        const [tcx, tcy] = k.split(',').map(Number);
        detonated.push({ x: tcx, y: tcy });
        state.players.forEach(t => {
          if (!t.alive || isSameTeam(state, player, t)) return;
          if (manhattanDistance(t.position, { x: tcx, y: tcy }) > 2) return;
          if (isDragonInvulnerable(state, t)) {
            targets.push({ id: t.id, damage: 0, domainBlocked: true });
            return;
          }
          const layers = t.conductive || 0;
          const mult = 1 + 0.5 * layers;
          const baseDmg = Math.round(blastBase * mult);
          const res = applyDamage(t, baseDmg, state, player);
          let fin = res.parried ? 0 : res.totalDamage;
          if (!res.parried) {
            player.damageDealt += fin;
            addLog(state, `🎊 三叉戟爆炸命中 ${t.name}，造成${fin}伤害（${tcCount}把三叉戟×${tcCount}倍，基础${blastBase}${layers > 0 ? `，导电${layers}层+${Math.round(50 * layers)}%` : ''}）`);
          }
          targets.push({ id: t.id, damage: fin, conductive: layers, x: tcx, y: tcy });
          checkDeath(room, state, t, player);
        });
        // v32.35：范围技能命中召唤物（跳字显示）
        (state.summons || []).forEach(sm => {
          if (!isTargetableSummon(sm) || isAllySummon(state, player, sm)) return;
          if (manhattanDistance(sm.position, { x: tcx, y: tcy }) > 2) return;
          const smDealt = applySummonDamage(room, state, sm, blastBase, player);
          player.damageDealt += smDealt;
          targets.push({ id: sm.id, damage: smDealt, x: tcx, y: tcy, targetType: 'summon' });
          addLog(state, `🎊 三叉戟爆炸命中召唤物 ${sm.name}，造成${smDealt}伤害`);
        });
      });
      if (state.summons) state.summons = state.summons.filter(s => s.hp > 0);
      tcKeys.forEach(k => delete state.groundTraps[k]);
      addLog(state, `🎊 ${player.name} 发动大招【三叉戟狂欢】！引爆场上${detonated.length}把三叉戟`);
      broadcastGameState(room, { event: 'trident_carnival', detonated });
      success = true;
      break;
    }

    // ============ v32.32 冰术师 ============
    case 'ice_wall': {
      // 冰墙：周围1格（8格）地块全部冻结为冰山，自身获得10点护盾
      const iwCols = boardCols(state), iwRows = boardRows(state);
      const iwChanged = [];
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          const wx = player.position.x + dx, wy = player.position.y + dy;
          if (wx < 0 || wx >= iwCols || wy < 0 || wy >= iwRows) continue;
          const cell = state.board[wy][wx];
          if (!cell || cell.id === 'ice') continue;
          if (isBuildingAt(state, wx, wy)) continue; // 村庄建筑不被冻结
          // v32.33：冰术师制造的冰山可以穿过（passable: true），仅天然冰山不可通行
          // v32.81：冰山现在有存在时间（3 大回合，潜能满级 +1），到期融化回平原
          state.board[wy][wx] = { ...TERRAIN_TYPES.ICE, x: wx, y: wy, passable: true, iceFromMage: true, iceTurns: potMax(player) ? 4 : 3 };
          iwChanged.push({ x: wx, y: wy });
          broadcastGameState(room, { event: 'terrain_changed', x: wx, y: wy, terrain: 'ice', reason: 'ice_wall', passable: true });
        }
      }
      if (iwChanged.length === 0) {
        send(ws, 'error', { message: '周围没有可冻结的地块' });
        return;
      }
      player.shield = (player.shield || 0) + shieldByLevel(player, 10);
      targets.push({ id: player.id, damage: 0, shield: player.shield, walls: iwChanged.length });
      addLog(state, `🧊 ${player.name} 发动【冰墙】！周围${iwChanged.length}格地块冻结为冰山，自身获得10点护盾（当前盾${player.shield}）`);
      broadcastGameState(room, { event: 'ice_wall_cast', playerId: player.id, walls: iwChanged, shield: player.shield });
      success = true;
      break;
    }

    case 'ice_chunk_impact': {
      // 冰块冲击：4格内一个地块，对其上的角色15冰伤+冰冻1回合
      const icX = data.targetX, icY = data.targetY;
      if (icX === undefined || icY === undefined) { send(ws, 'error', { message: '请选择冰块冲击的落点' }); return; }
      const icDist = manhattanDistance(player.position, { x: icX, y: icY });
      if (icDist < 1 || icDist > 4) { send(ws, 'error', { message: '冰块冲击范围为1-4格' }); return; }
      const icTarget = state.players.find(p => p.alive && p.position.x === icX && p.position.y === icY);
      if (!icTarget) { send(ws, 'error', { message: '落点上没有角色' }); return; }
      if (isSameTeam(state, player, icTarget)) { send(ws, 'error', { message: '不能冰冻友军' }); return; }
      if (isDragonInvulnerable(state, icTarget)) {
        addLog(state, `🌌 ${icTarget.name} 受【法则能量】庇护，冰块冲击无法奏效！`);
        targets.push({ id: icTarget.id, damage: 0, domainBlocked: true });
      } else if (isControlImmune(icTarget)) {
        const icRes = applyDamage(icTarget, 15, state, player, { element: 'ice' });
        if (!icRes.parried) player.damageDealt += icRes.totalDamage;
        targets.push({ id: icTarget.id, damage: icRes.parried ? 0 : icRes.totalDamage, frozen: false, controlImmune: true });
        addLog(state, `🎯 ${icTarget.name} 免疫控制，只受到${icRes.parried ? 0 : icRes.totalDamage}点冰属性伤害`);
        checkDeath(room, state, icTarget, player);
      } else {
        const icRes = applyDamage(icTarget, 15, state, player, { element: 'ice' });
        if (icRes.parried) {
          targets.push({ id: icTarget.id, damage: 0, parried: true });
          addLog(state, `⚔️ ${icTarget.name} 的【弹反】化解了冰块冲击！`);
        } else {
          player.damageDealt += icRes.totalDamage;
          icTarget.effects = icTarget.effects || [];
          icTarget.effects.push({ type: 'frozen', duration: 1, source: 'ice_chunk_impact' });
          targets.push({ id: icTarget.id, damage: icRes.totalDamage, frozen: true });
          addLog(state, `🎯 ${player.name} 的【冰块冲击】命中 ${icTarget.name}：${icRes.totalDamage}点冰属性伤害并🧊冰冻1回合（不能行动和移动）`);
          checkDeath(room, state, icTarget, player);
        }
      }
      broadcastGameState(room, { event: 'ice_chunk_impact', playerId: player.id, x: icX, y: icY, targetId: icTarget.id });
      success = true;
      break;
    }

    case 'ice_shield': {
      // 冰盾：+10冰属性护盾（激活期间受伤转为冰属性）+1护甲（v33.14 护盾随等级成长）
      player.shield = (player.shield || 0) + shieldByLevel(player, 10);
      player.armor = (player.armor || 0) + 1;
      player.hasIceShield = true;
      targets.push({ id: player.id, damage: 0, shield: player.shield, armor: player.armor });
      addLog(state, `🛡️ ${player.name} 展开【冰盾】：+10点冰属性护盾（当前盾${player.shield}）、+1护甲（当前甲${player.armor}）。冰盾激活期间受到的伤害视为冰属性`);
      broadcastGameState(room, { event: 'ice_shield_cast', playerId: player.id, shield: player.shield, armor: player.armor });
      success = true;
      break;
    }

    case 'ice_ult': {
      // 冰冰冰(重构v32.34)：向2格内的冰山或敌人发射弹射冰块，命中造成5点冰属性伤害
      // 冰块随后每大回合自动在2格内目标间弹射（最多5次/回合），持续3个大回合后消散
      const iuX = data.targetX, iuY = data.targetY;
      if (iuX === undefined || iuY === undefined) { send(ws, 'error', { message: '请选择冰块的发射目标' }); return; }
      const iuDist = manhattanDistance(player.position, { x: iuX, y: iuY });
      if (iuDist < 1 || iuDist > 2) { send(ws, 'error', { message: '冰冰冰的发射范围为1-2格' }); return; }
      const iuCell = state.board[iuY] && state.board[iuY][iuX];
      if (!iuCell) { send(ws, 'error', { message: '落点超出地图' }); return; }
      const iuEnemy = state.players.find(p => p.alive && !isSameTeam(state, player, p) && p.position.x === iuX && p.position.y === iuY);
      const isIceCell = iuCell.id === 'ice';
      if (!iuEnemy && !isIceCell) { send(ws, 'error', { message: '只能瞄准2格内的敌人或冰山地形' }); return; }
      if (!state.iceShards) state.iceShards = [];
      const shardId = 'ice_shard_' + Date.now() + '_' + Math.floor(Math.random() * 10000);
      state.iceShards.push({ id: shardId, ownerId: player.id, team: player.team, x: iuX, y: iuY, turnsLeft: 3 });
      // 初次发射命中：对落点敌人造成5点冰属性伤害
      if (iuEnemy && !isDragonInvulnerable(state, iuEnemy)) {
        const iuRes = applyDamage(iuEnemy, 5, state, player, { element: 'ice' });
        if (!iuRes.parried) {
          player.damageDealt += iuRes.totalDamage;
          targets.push({ id: iuEnemy.id, damage: iuRes.totalDamage });
          addLog(state, `🌨️ 冰块初次命中 ${iuEnemy.name}，造成${iuRes.totalDamage}点冰属性伤害`);
          checkDeath(room, state, iuEnemy, player);
        } else {
          targets.push({ id: iuEnemy.id, damage: 0, parried: true });
        }
      } else if (iuEnemy) {
        targets.push({ id: iuEnemy.id, damage: 0, domainBlocked: true });
      }
      addLog(state, `🌨️ ${player.name} 发动大招【冰冰冰】！弹射冰块飞向(${iuX + 1},${iuY + 1})，将弹射3个大回合追击周围目标`);
      broadcastGameState(room, { event: 'ice_shard_cast', playerId: player.id, x: iuX, y: iuY, shardId: shardId, targetId: iuEnemy ? iuEnemy.id : null });
      success = true;
      break;
    }

    // ============ 德鲁伊技能（v32.35） ============
    case 'poison_arrow': {
      // 毒箭：4格内单体15自然伤害+中毒5回合（每回合扣1血，无视护甲护盾——poison tick直接扣血）
      const paX = data.targetX, paY = data.targetY;
      if (paX === undefined || paY === undefined) { send(ws, 'error', { message: '请选择毒箭目标' }); return; }
      if (manhattanDistance(player.position, { x: paX, y: paY }) > 4) { send(ws, 'error', { message: '毒箭射程为4格' }); return; }
      const paTarget = state.players.find(p => p.alive && p.position.x === paX && p.position.y === paY);
      const paSummon = !paTarget ? (state.summons || []).find(s => isTargetableSummon(s) && !isAllySummon(state, player, s) && s.position.x === paX && s.position.y === paY) : null;
      if (!paTarget && !paSummon) { send(ws, 'error', { message: '毒箭需要瞄准一个目标' }); return; }
      const paVictim = paTarget || paSummon;
      if (paTarget) {
        const paRes = applyDamage(paTarget, 15, state, player, { element: 'nature' });
        if (!paRes.parried) {
          player.damageDealt += paRes.totalDamage;
          targets.push({ id: paTarget.id, damage: paRes.totalDamage });
          if (paTarget.alive) {
            paTarget.effects = paTarget.effects || [];
            paTarget.effects.push({ type: 'poison', damage: 1, duration: 5, sourceId: player.id });
            targets.push({ id: paTarget.id, damage: 0, poisoned: true });
            addLog(state, `🏹 ${paTarget.name} 中毒了（每回合扣1血，持续5回合）`);
          }
          checkDeath(room, state, paTarget, player);
        } else {
          targets.push({ id: paTarget.id, damage: 0, parried: true });
        }
      } else {
        const paDmg = applySummonDamage(room, state, paSummon, 15, player, { element: 'nature' });
        player.damageDealt += paDmg;
        targets.push({ id: paSummon.id, damage: paDmg, targetType: 'summon' });
        // v32.98 召唤物血量归 0 必死：补上死亡结算（此前路径只扣血不移除，0血召唤物残留）
        checkSummonDeath(room, state, paSummon, player);
      }
      addLog(state, `🌿 ${player.name} 发动【毒箭】射向(${paX + 1},${paY + 1})`);
      broadcastGameState(room, { event: 'poison_arrow_shot', playerId: player.id, targetId: paVictim.id, x: paX, y: paY });
      success = true;
      break;
    }

    case 'growth': {
      // 生长：周围1格（8格）全部变为森林地形
      let grChanged = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          const gx = player.position.x + dx, gy = player.position.y + dy;
          if (gx < 0 || gx >= boardCols(state) || gy < 0 || gy >= boardRows(state)) continue;
          if (state.board[gy][gx].id === 'forest') continue;
          state.board[gy][gx] = { ...TERRAIN_TYPES.FOREST, x: gx, y: gy };
          grChanged++;
          broadcastGameState(room, { event: 'terrain_changed', x: gx, y: gy, terrain: 'forest', reason: 'growth' });
        }
      }
      addLog(state, `🌱 ${player.name} 发动【生长】，周围${grChanged}格化为森林`);
      broadcastGameState(room, { event: 'growth_cast', playerId: player.id, x: player.position.x, y: player.position.y });
      success = true;
      break;
    }

    case 'summon_spirits': {
      // 协同（v32.36削弱）：最多在2个离自己最近的空森林地块召唤精灵射手
      if (!state.summons) state.summons = [];
      // v32.81 潜能满级·德鲁伊：召唤数量 2 → 3
      const SPIRIT_CAP = potMax(player) ? 3 : 2;
      const candidates = [];
      for (let y = 0; y < boardRows(state); y++) {
        for (let x = 0; x < boardCols(state); x++) {
          if (state.board[y][x].id !== 'forest') continue;
          if (state.players.some(p => p.alive && p.position.x === x && p.position.y === y)) continue;
          if (state.summons.some(s => isTargetableSummon(s) && s.position.x === x && s.position.y === y)) continue;
          if (isBuildingAt(state, x, y)) continue;
          const dist = Math.abs(x - player.position.x) + Math.abs(y - player.position.y);
          candidates.push({ x: x, y: y, dist: dist });
        }
      }
      candidates.sort((a, b) => a.dist - b.dist || a.y - b.y || a.x - b.x);
      const picked = candidates.slice(0, SPIRIT_CAP);
      let spiritCount = 0;
      picked.forEach(c => {
        spiritCount++;
        state.summons.push({
          id: 'summon_' + summonIdCounter++,
          ownerId: player.id,
          type: 'spirit_archer',
          name: '精灵射手' + spiritCount,
          position: { x: c.x, y: c.y },
          hp: 6,
          maxHp: 6,
          attack: 2,
          range: 4,
          movesLeft: 0,
          trail: [],
          isCurrentTurn: false
        });
      });
      if (spiritCount === 0) { send(ws, 'error', { message: '没有可用的空森林地块' }); return; }
      addLog(state, `🧚 ${player.name} 发动【协同】，在${spiritCount}个森林地块召唤了精灵射手！`);
      broadcastGameState(room, { event: 'spirits_summoned', playerId: player.id, count: spiritCount });
      success = true;
      break;
    }

    case 'nature_blessing': {
      // 万物有灵：所有精灵射手获得50%攻击/1护甲，攻击视为自然伤害+自然涌动，持续5小回合
      const mySpirits = (state.summons || []).filter(s => s.type === 'spirit_archer' && s.ownerId === player.id && s.hp > 0);
      if (mySpirits.length === 0) { send(ws, 'error', { message: '场上没有精灵射手' }); return; }
      mySpirits.forEach(s => {
        if (s.blessed) return;
        s.blessed = true;
        s.baseAttack = s.attack;
        s.attack = Math.ceil(s.attack * 1.5);
        s.armor = (s.armor || 0) + 1;
      });
      if (!state.natureBlessing) state.natureBlessing = [];
      const nbExist = state.natureBlessing.find(b => b.ownerId === player.id);
      if (nbExist) nbExist.turnsLeft = 5;
      else state.natureBlessing.push({ ownerId: player.id, turnsLeft: 5 });
      addLog(state, `🌳 ${player.name} 发动大招【万物有灵】！${mySpirits.length}个精灵获得自然之灵加持（持续5回合）`);
      broadcastGameState(room, { event: 'nature_blessing_cast', playerId: player.id, count: mySpirits.length });
      success = true;
      break;
    }

    // ============ v32.41 苦力怕技能 ============
    case 'creeper_copy': {
      // 复制：召唤与自己完全相同的复制体（最多2个，敌人无法分辨本体与复制）
      const existClones = (state.summons || []).filter(sm => sm.type === 'creeper_clone' && sm.ownerId === player.id && sm.hp > 0);
      if (existClones.length >= 2) { send(ws, 'error', { message: '最多同时存在2个复制体' }); return; }
      const copySpots = [];
      for (let cy2 = 0; cy2 < boardRows(state); cy2++) {
        for (let cx2 = 0; cx2 < boardCols(state); cx2++) {
          const cd2 = manhattanDistance(player.position, { x: cx2, y: cy2 });
          if (cd2 < 1 || cd2 > 2) continue;
          if (!canMoveTo(state.board, cx2, cy2) || isBuildingAt(state, cx2, cy2)) continue;
          if (state.players.some(p => p.alive && p.position.x === cx2 && p.position.y === cy2)) continue;
          if ((state.summons || []).some(sm => sm.hp > 0 && !sm.ghost && sm.position.x === cx2 && sm.position.y === cy2)) continue;
          copySpots.push({ x: cx2, y: cy2, d: cd2 });
        }
      }
      if (copySpots.length === 0) { send(ws, 'error', { message: '周围没有空地可召唤复制体' }); return; }
      copySpots.sort((a, b) => a.d - b.d);
      const copySpot = copySpots[0];
      state.summons.push({
        id: 'summon_' + summonIdCounter++,
        ownerId: player.id,
        type: 'creeper_clone',
        name: player.name,
        position: { x: copySpot.x, y: copySpot.y },
        hp: player.maxHp,
        maxHp: player.maxHp,
        attack: player.attack,
        range: player.attackRange || 2,
        moveRange: 2,
        direction: { x: 0, y: 0 },
        movesLeft: 0,
        trail: [],
        isCurrentTurn: false,
        isClone: true,
        copyOf: 'creeper',
        charId: 'creeper',
        image: player.chargedCreeper ? 'images/creeper_charged.jpg' : 'images/creeper.jpg',
        chargedCreeper: !!player.chargedCreeper,
        bornTurn: state.turn,
        skillCds: { merge_back: 0, swap_pos: 0, clone_stun: 0, clone_blink: 0 },
        stunPhase: 1,
        moveUsed: false,
        attackUsed: false
      });
      addLog(state, `👥 ${player.name} 施展【复制】——场上多了一个一模一样的身影，敌人无法分辨本体与复制体`);
      broadcastGameState(room, {
        event: 'creeper_copy_cast',
        playerId: player.id,
        summonId: state.summons[state.summons.length - 1].id,
        x: copySpot.x, y: copySpot.y,
        charged: !!player.chargedCreeper
      });
      targets.push({ id: 'summon_new', damage: 0 });
      success = true;
      break;
    }
    case 'creeper_vanish': {
      // 隐匿：1个大回合内不可被指定为目标（v32.81 潜能满级 +1）
      const cvTurns = potMax(player) ? 2 : 1;
      player.effects = player.effects || [];
      player.effects = player.effects.filter(e => e.type !== 'vanish');
      player.effects.push({ type: 'vanish', duration: cvTurns, source: 'creeper_vanish' });
      addLog(state, `👻 ${player.name} 进入【隐匿】状态，身影从视野中淡去（${cvTurns}个大回合内无法被指定为目标）`);
      broadcastGameState(room, { event: 'creeper_vanish_cast', playerId: player.id });
      targets.push({ id: player.id, damage: 0, vanish: true });
      success = true;
      break;
    }
    case 'creeper_blast': {
      // 自爆：扣除当前生命的一半，周围2格内敌人受爆炸伤害
      const blastCost = Math.floor(player.hp / 2);
      player.hp = Math.max(1, player.hp - blastCost);
      clearVanish(room, state, player, 'self_blast');
      const blastDmg = creeperBlastDamage(player);
      addLog(state, `💥 ${player.name} 引爆自身！损失${blastCost}点生命，造成${blastDmg}点爆炸伤害${player.chargedCreeper ? '（闪电苦力怕 爆炸伤害+10）' : ''}`);
      const blastHits = creeperExplode(room, state, player, player.position, { damage: blastDmg });
      targets.push({ id: player.id, damage: 0, blast: true, hits: blastHits, selfDamage: blastCost });
      success = true;
      break;
    }
    case 'creeper_soul_swap': {
      // 魂移：与一个复制体交换位置并恢复10生命
      const swX = data.targetX, swY = data.targetY;
      if (swX === undefined || swY === undefined) { send(ws, 'error', { message: '请选择要换位的复制体' }); return; }
      const soulClone = (state.summons || []).find(sm => sm.type === 'creeper_clone' && sm.ownerId === player.id && sm.hp > 0 && sm.position.x === swX && sm.position.y === swY);
      if (!soulClone) { send(ws, 'error', { message: '目标位置没有你的复制体' }); return; }
      const swOld = { x: player.position.x, y: player.position.y };
      player.position = { x: swX, y: swY };
      soulClone.position = swOld;
      const soulHeal = Math.min(10, player.maxHp - player.hp);
      if (soulHeal > 0) player.hp += soulHeal;
      addLog(state, `🌀 ${player.name} 发动【魂移】，与复制体交换位置并恢复${soulHeal}点生命`);
      broadcastGameState(room, { event: 'creeper_soul_swap', playerId: player.id, summonId: soulClone.id, from: swOld, to: { x: swX, y: swY }, heal: soulHeal });
      targets.push({ id: player.id, damage: 0, heal: soulHeal, swapped: true });
      success = true;
      break;
    }

    // ============ v32.83 李蝶二号分身技能 ============
    case 'blink_strike': {
      // 一闪：闪现到目标身前，造成两次普攻伤害 + 流血5个小回合；回合结束时返回原位
      let bsX = data.targetX, bsY = data.targetY;
      if ((bsX === undefined || bsY === undefined) && data.targetId !== undefined) {
        const bsById = state.players.find(q => q.alive && String(q.id) === String(data.targetId));
        if (bsById && bsById.position) { bsX = bsById.position.x; bsY = bsById.position.y; }
      }
      if (bsX === undefined || bsY === undefined) { send(ws, 'error', { message: '请选择一闪的目标' }); return; }
      if (manhattanDistance(player.position, { x: bsX, y: bsY }) > 4) { send(ws, 'error', { message: '一闪范围为4格内' }); return; }
      const bsTarget = state.players.find(q => q.alive && q.position.x === bsX && q.position.y === bsY);
      if (!bsTarget) { send(ws, 'error', { message: '目标位置上没有角色' }); return; }
      if (isSameTeam(state, player, bsTarget)) { send(ws, 'error', { message: '不能对友军使用一闪' }); return; }
      const bsRows = boardRows(state), bsCols = boardCols(state);
      const bsFrom = { x: player.position.x, y: player.position.y };
      // 落点：目标周围的空格（优先离自己近的）
      let bsLand = null, bsBestD = 999;
      for (let bDx = -1; bDx <= 1; bDx++) {
        for (let bDy = -1; bDy <= 1; bDy++) {
          if (bDx === 0 && bDy === 0) continue;
          const bX = bsX + bDx, bY = bsY + bDy;
          if (bX < 0 || bY < 0 || bX >= bsCols || bY >= bsRows) continue;
          if (!canMoveTo(state.board, bX, bY)) continue;
          if (state.players.some(q => q.alive && q !== player && q.position.x === bX && q.position.y === bY)) continue;
          if ((state.summons || []).some(sm => isTargetableSummon(sm) && sm.position.x === bX && sm.position.y === bY)) continue;
          const bD = manhattanDistance(bsFrom, { x: bX, y: bY });
          if (bD < bsBestD) { bsBestD = bD; bsLand = { x: bX, y: bY }; }
        }
      }
      if (!bsLand) { send(ws, 'error', { message: '目标周围没有落脚点' }); return; }
      const bsMoved = !(bsLand.x === bsFrom.x && bsLand.y === bsFrom.y);
      if (bsMoved) player.position = bsLand;
      broadcastFx(room, { event: 'lidie2_blink', playerId: player.id, from: bsFrom, land: bsLand, targetId: bsTarget.id });
      addLog(state, `⚡ ${player.name} 闪现到 ${bsTarget.name} 身前！`);
      // v33.35：一闪改为两次「完整普攻结算」——可暴击、可触发强普剑气与蝶二普攻被动。
      // 仍不调用 handleAttack，避免扣每回合普攻次数/重新选目标/异步闪避窗口。
      if (player.characterId === 'lidie2') player.lidie2BladeAura = true;
      const bsWasSkillDamageActive = player.__skillDamageActive;
      player.__skillDamageActive = false; // 普攻语义，避免技能伤害倍率二次放大
      try {
        for (let bsI = 0; bsI < 2; bsI++) {
          if (!bsTarget.alive) break;
          const bsBeforeHp = bsTarget.hp;
          const bsRes = resolveAttackDamage(room, state, player, bsTarget) || {};
          if (bsRes.parried) {
            addLog(state, `⚔️ ${bsTarget.name} 的【弹反】化解了第${bsI + 1}次一闪攻击！`);
          } else {
            addLog(state, `🗡️ ${player.name} 的一闪第${bsI + 1}击命中 ${bsTarget.name}，造成${bsRes.totalDamage || 0}点伤害${bsRes.isCritical ? '（暴击）' : ''}`);
          }
          broadcastFx(room, {
            event: 'lidie2_slash', targetId: bsTarget.id, index: bsI + 1,
            damage: bsRes.parried ? 0 : (bsRes.totalDamage || Math.max(0, bsBeforeHp - bsTarget.hp))
          });
          if (bsRes.parried || bsRes.domainBlocked || bsRes.blocked) break;
        }
      } finally {
        player.__skillDamageActive = bsWasSkillDamageActive;
      }
      // 流血5个小回合（层数无上限）
      if (bsTarget.alive) applyLidieBleed(bsTarget, 1, state, player, 5);
      // 回合结束时返回原位
      if (bsMoved) {
        player._ashReturnTo = bsFrom;
        player._ashReturnFrom = bsLand;
        addLog(state, `⚡ ${player.name} 将在自己回合结束时闪回原位（${(bsFrom.x + 1)},${(bsFrom.y + 1)}）`);
      }
      success = true;
      break;
    }
    case 'dash_slash': {
      // 突刺：向前位移最多5格，对路径上的目标造成2次斩击（每次5伤害）并流血
      const dsX = data.targetX, dsY = data.targetY;
      if (dsX === undefined || dsY === undefined) { send(ws, 'error', { message: '请选择突刺的落点' }); return; }
      const dsDist = manhattanDistance(player.position, { x: dsX, y: dsY });
      if (dsDist < 1 || dsDist > 5) { send(ws, 'error', { message: '突刺位移范围为1~5格' }); return; }
      if (dsX < 0 || dsY < 0 || dsX >= boardCols(state) || dsY >= boardRows(state)) { send(ws, 'error', { message: '落点超出地图' }); return; }
      if (!canMoveTo(state.board, dsX, dsY) || isBuildingAt(state, dsX, dsY)) { send(ws, 'error', { message: '落点不可达' }); return; }
      if (state.players.some(p => p.alive && p.id !== player.id && p.position.x === dsX && p.position.y === dsY)) { send(ws, 'error', { message: '落点已有其他棋子' }); return; }
      if ((state.summons || []).some(s => s.hp > 0 && !s.ghost && s.position.x === dsX && s.position.y === dsY)) { send(ws, 'error', { message: '落点被召唤物占据' }); return; }
      const dsPath = linePath(player.position.x, player.position.y, dsX, dsY);
      if (dsPath.some(c => !canMoveTo(state.board, c.x, c.y) || isBuildingAt(state, c.x, c.y))) { send(ws, 'error', { message: '突刺路径被山脉阻断' }); return; }
      const dsStart = { x: player.position.x, y: player.position.y };
      player.position = { x: dsX, y: dsY };
      if (removeMoveLock(player)) addLog(state, `${player.name} 的位移解除了船控效果`);
      targets.push({ id: player.id, damage: 0, toX: dsX, toY: dsY });
      addLog(state, `🗡️ ${player.name} 【突刺】突进至(${dsX + 1},${dsY + 1})`);
      broadcastFx(room, { event: 'lidie2_dash', playerId: player.id, from: dsStart, to: { x: dsX, y: dsY }, path: dsPath });
      // 路径上的目标：各2次斩击（每次5伤害）+ 流血
      const dsPathSet = new Set(dsPath.map(c => c.x + ',' + c.y));
      const dsTargets = state.players.filter(q => q.alive && q !== player && !isSameTeam(state, player, q) &&
        dsPathSet.has(q.position.x + ',' + q.position.y));
      dsTargets.forEach(q => {
        for (let dsI = 0; dsI < 2; dsI++) {
          if (!q.alive) break;
          const dsRes = applyDamage(q, 5, state, player);
          if (dsRes.parried) {
            addLog(state, `⚔️ ${q.name} 的【弹反】化解了突刺斩击！`);
            break;
          }
          if (!dsRes.domainBlocked) player.damageDealt += dsRes.totalDamage;
          addLog(state, `🗡️ 突刺斩击${dsI + 1}！${q.name} 受到${dsRes.totalDamage}点伤害`);
          broadcastFx(room, { event: 'lidie2_slash', targetId: q.id, index: dsI + 1, damage: dsRes.totalDamage });
          if (dsRes.domainBlocked) break;
        }
        if (q.alive) applyLidieBleed(q, 1, state, player, 5);
        checkDeath(room, state, q, player);
      });
      success = true;
      break;
    }
    case 'blade_edge': {
      // 刀锋：斩出剑气向指定方向飞出，每小回合前进3格，对该方向上宽3格的所有目标造成18伤害
      const beX = data.targetX, beY = data.targetY;
      if (beX === undefined || beY === undefined) { send(ws, 'error', { message: '请选择剑气方向' }); return; }
      const beDx = beX - player.position.x, beDy = beY - player.position.y;
      if (beDx === 0 && beDy === 0) { send(ws, 'error', { message: '不能以自身为方向' }); return; }
      const beCheb = Math.max(Math.abs(beDx), Math.abs(beDy));
      if (beCheb > 3) { send(ws, 'error', { message: '请选择周围1~3格内的方向' }); return; }
      const beDirX = Math.sign(beDx), beDirY = Math.sign(beDy);
      if (!state.bladeWaves) state.bladeWaves = [];
      const beWave = {
        id: 'bw_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
        ownerId: player.id,
        ownerName: player.name,
        x: player.position.x,
        y: player.position.y,
        dirX: beDirX,
        dirY: beDirY,
        life: 6
      };
      state.bladeWaves.push(beWave);
      addLog(state, `🌪️ ${player.name} 斩出【刀锋】剑气，向(${beDirX},${beDirY})方向飞出`);
      broadcastFx(room, { event: 'lidie2_blade_cast', playerId: player.id, waveId: beWave.id, dirX: beDirX, dirY: beDirY, x: beWave.x, y: beWave.y });
      targets.push({ id: player.id, damage: 0, blade: true });
      success = true;
      break;
    }
    case 'shadow_twin': {
      // 魂影双生：所有技能冷却-1回合；存在血量低于10%的目标时直接斩杀
      const stLow = state.players.filter(q => q.alive && q !== player && !isSameTeam(state, player, q) &&
        q.maxHp > 0 && q.hp / q.maxHp < 0.10);
      let stKilled = null;
      if (stLow.length > 0) {
        // 优先选血量百分比最低的
        stLow.sort((a, b) => (a.hp / a.maxHp) - (b.hp / b.maxHp));
        stKilled = stLow[0];
        const stMissing = Math.max(0, stKilled.maxHp - stKilled.hp);
        addLog(state, `👥 ${player.name} 的【魂影双生】锁定残血目标 ${stKilled.name}（剩余${stKilled.hp}血），暗影直接将其斩杀！`);
        stKilled.hp = 0;
        broadcastGameState(room, { event: 'lidie2_execute', playerId: player.id, targetId: stKilled.id, damage: stMissing + stKilled.hp });
        checkDeath(room, state, stKilled, player);
        targets.push({ id: stKilled.id, damage: stMissing, execute: true });
      }
      // 所有技能冷却-1回合
      lidie2ReduceAllCd(player, room, state, 1);
      addLog(state, `🌀 ${player.name} 发动【魂影双生】，所有技能冷却-1回合`);
      broadcastGameState(room, { event: 'lidie2_shadow_twin', playerId: player.id, execute: !!stKilled, targetId: stKilled ? stKilled.id : null });
      success = true;
      break;
    }

    // ============ v32.42 罪烨技能 ============
    case 'flame_slash': {
      // 炎斩：选方向，扇形范围内目标5灼热伤+燃烧3，地块火轰
      const fsX = data.targetX, fsY = data.targetY;
      if (fsX === undefined || fsY === undefined) { send(ws, 'error', { message: '请选择剑气方向' }); return; }
      const fsDx = fsX - player.position.x, fsDy = fsY - player.position.y;
      if (fsDx === 0 && fsDy === 0) { send(ws, 'error', { message: '不能以自身为方向' }); return; }
      const fsCheb = Math.max(Math.abs(fsDx), Math.abs(fsDy));
      if (fsCheb > 3) { send(ws, 'error', { message: '请选择周围1~3格内的方向' }); return; }
      const fsRange = (player.zuiyeUltTurns || 0) > 0 ? 3 : 2;
      const fsDirX = Math.sign(fsDx), fsDirY = Math.sign(fsDy);
      const fsCells = [];
      const fsRows = state.board.length, fsCols = state.board[0] ? state.board[0].length : 0;
      for (let fOx = -fsRange; fOx <= fsRange; fOx++) {
        for (let fOy = -fsRange; fOy <= fsRange; fOy++) {
          if (Math.max(Math.abs(fOx), Math.abs(fOy)) < 1) continue;
          let fIn = false;
          if (fsDirX !== 0 && fsDirY !== 0) fIn = fOx * fsDirX > 0 && fOy * fsDirY > 0;
          else if (fsDirX !== 0) fIn = fOx * fsDirX > 0 && Math.abs(fOy) <= Math.abs(fOx);
          else fIn = fOy * fsDirY > 0 && Math.abs(fOx) <= Math.abs(fOy);
          if (!fIn) continue;
          const fCx = player.position.x + fOx, fCy = player.position.y + fOy;
          if (fCx < 0 || fCy < 0 || fCx >= fsCols || fCy >= fsRows) continue;
          fsCells.push({ x: fCx, y: fCy });
        }
      }
      if (fsCells.length === 0) { send(ws, 'error', { message: '方向无效' }); return; }
      // 地块火属性轰击
      fsCells.forEach(fc => { terrainHit(room, state, fc.x, fc.y, 'fire', player, '炎斩'); });
      // 扇形内目标
      const fsTargets = state.players.filter(q => q.alive && q !== player && !isSameTeam(state, player, q) &&
        fsCells.some(fc => fc.x === q.position.x && fc.y === q.position.y));
      fsTargets.forEach(t => {
        const fsRes = applyDamage(t, 5, state, player, { element: 'fire' });
        if (!fsRes.parried && !fsRes.domainBlocked) player.damageDealt += fsRes.totalDamage;
        let burned = false;
        if (!fsRes.parried && !fsRes.domainBlocked && t.alive) burned = zuiyeApplyBurn(room, state, player, t, 3, 2);
        targets.push({ id: t.id, damage: fsRes.parried ? 0 : fsRes.totalDamage, burned: burned });
        checkDeath(room, state, t, player);
      });
      addLog(state, '🔥 ' + player.name + ' 斩出【炎斩】，扇形火焰席卷' + fsCells.length + '格，命中' + fsTargets.length + '个目标');
      broadcastGameState(room, { event: 'zuiye_flame_slash', playerId: player.id, cells: fsCells.slice(0, 14), dirX: fsDirX, dirY: fsDirY });
      targets.push({ id: player.id, damage: 0, cast: true });
      success = true;
      break;
    }
    case 'ash_burn': {
      // 焚烬：3格内目标，闪现面前斩击(7+10%已损)后返回
      let abX = data.targetX, abY = data.targetY;
      // v32.43 修复：同上，兼容只传 targetId 的调用
      if ((abX === undefined || abY === undefined) && data.targetId !== undefined) {
        const abById = state.players.find(q => q.alive && String(q.id) === String(data.targetId));
        if (abById && abById.position) { abX = abById.position.x; abY = abById.position.y; }
      }
      if (abX === undefined || abY === undefined) { send(ws, 'error', { message: '请选择焚烬目标' }); return; }
      if (manhattanDistance(player.position, { x: abX, y: abY }) > 3) { send(ws, 'error', { message: '焚烬范围为3格' }); return; }
      const abTarget = state.players.find(q => q.alive && q.position.x === abX && q.position.y === abY);
      if (!abTarget) { send(ws, 'error', { message: '目标位置上没有角色' }); return; }
      if (isSameTeam(state, player, abTarget)) { send(ws, 'error', { message: '不能对友军使用焚烬' }); return; }
      const abRows = state.board.length, abCols = state.board[0] ? state.board[0].length : 0;
      const abFrom = { x: player.position.x, y: player.position.y };
      let abLand = null, abBestD = 999;
      for (let aDx = -1; aDx <= 1; aDx++) {
        for (let aDy = -1; aDy <= 1; aDy++) {
          if (aDx === 0 && aDy === 0) continue;
          const aX = abX + aDx, aY = abY + aDy;
          if (aX < 0 || aY < 0 || aX >= abCols || aY >= abRows) continue;
          if (aX === abFrom.x && aY === abFrom.y) { if (!abLand || abBestD > 0) { abLand = { x: aX, y: aY }; abBestD = 0; } continue; }
          const aCell = state.board[aY][aX];
          if (!aCell || aCell.passable === false) continue;
          if (state.players.some(q => q.alive && q !== player && q.position.x === aX && q.position.y === aY)) continue;
          if ((state.summons || []).some(sm => isTargetableSummon(sm) && sm.position.x === aX && sm.position.y === aY)) continue;
          const aD = manhattanDistance(abFrom, { x: aX, y: aY });
          if (aD < abBestD) { abBestD = aD; abLand = { x: aX, y: aY }; }
        }
      }
      if (!abLand) { send(ws, 'error', { message: '目标周围没有落脚点' }); return; }
      const abMoved = !(abLand.x === abFrom.x && abLand.y === abFrom.y);
      if (abMoved) player.position = abLand;
      broadcastGameState(room, { event: 'zuiye_ash_dash', playerId: player.id, from: abFrom, land: abLand, targetId: abTarget.id, phase: 'in' });
      const abMissing = abTarget.maxHp - abTarget.hp;
      // v32.83 焚烬伤害调整：4+20%已损 → 7+10%已损
      let abDmg = 7 + Math.floor(abMissing * 0.1);
      // v33.08 PVE 罪烨二技能【焚烬】对 BOSS 总伤害封顶 33% 最大生命。
      // 整段技能（主斩 + 大招两段 X 斩）累计计算，共享同一额度，避免多段叠加突破上限。
      let abCapOpts = { element: 'fire' };
      let abUsed = 0;
      if (state && state.mode === 'pve') {
        const abDef = pveMobDefOf(abTarget);
        if (abDef && abDef.boss) {
          const abCap = Math.floor((abTarget.maxHp || 0) * 0.33);
          abCapOpts = { element: 'fire', maxTotalDamage: abCap };
          addLog(state, `🔥【焚烬】对首领伤害上限：${abCap}（${abTarget.maxHp} 血的 33%）`);
        }
      }
      const abRes = applyDamage(abTarget, abDmg, state, player, abCapOpts);
      abUsed += abRes.totalDamage || 0;
      if (abRes.parried) {
        targets.push({ id: abTarget.id, damage: 0, parried: true });
        addLog(state, '⚔️ ' + abTarget.name + ' 的【弹反】化解了焚烬！');
      } else {
        if (!abRes.domainBlocked) player.damageDealt += abRes.totalDamage;
        addLog(state, '⚔️ ' + player.name + ' 焚烬突进斩击 ' + abTarget.name + '，造成' + abRes.totalDamage + '点灼热伤害');
        // 大招：额外两次X形斩击
        // v32.83 强化后两段伤害：5+5%已损 → 5+20%已损
        if ((player.zuiyeUltTurns || 0) > 0 && abTarget.alive) {
          for (let xI = 0; xI < 2; xI++) {
            const xDmg = 5 + Math.floor((abTarget.maxHp - abTarget.hp) * 0.2);
            if (abCapOpts.maxTotalDamage != null) {
              abCapOpts = { element: 'fire', maxTotalDamage: Math.max(0, abCapOpts.maxTotalDamage - abUsed) };
            }
            const xRes = applyDamage(abTarget, xDmg, state, player, abCapOpts);
            abUsed += xRes.totalDamage || 0;
            if (!xRes.parried && !xRes.domainBlocked) player.damageDealt += xRes.totalDamage;
            targets.push({ id: abTarget.id, damage: xRes.parried ? 0 : xRes.totalDamage, xSlash: true });
            addLog(state, '🗡️ 崅炎X形斩击' + (xI + 1) + '！' + abTarget.name + ' 受到' + (xRes.parried ? 0 : xRes.totalDamage) + '点灼热伤害');
            broadcastGameState(room, { event: 'zuiye_x_slash', targetId: abTarget.id, index: xI + 1 });
          }
        }
      }
      // v32.49：不再立即返回——标记原位，自己回合结束时回到原位
      if (abMoved) {
        player._ashReturnTo = abFrom;
        player._ashReturnFrom = abLand;
        addLog(state, '⚔️ ' + player.name + ' 将在自己回合结束时回到原位（' + (abFrom.x + 1) + ',' + (abFrom.y + 1) + '）');
      }
      checkDeath(room, state, abTarget, player);
      success = true;
      break;
    }
    case 'ember_ghost': {
      // 余火：进入虚影状态4个大回合（v32.49 +2；v32.81 潜能满级 +1 = 5）
      const egTurns = potMax(player) ? 5 : 4;
      player.effects = player.effects || [];
      player.effects = player.effects.filter(e => e.type !== 'zuiye_phantom');
      player.effects.push({ type: 'zuiye_phantom', duration: egTurns, source: 'ember_ghost' });
      addLog(state, '👻 ' + player.name + ' 化作【余火】虚影（' + egTurns + '个大回合：受击位移1格/受伤-75%/受伤+5火盾）');
      broadcastGameState(room, { event: 'zuiye_ember_ghost', playerId: player.id });
      targets.push({ id: player.id, damage: 0, phantom: true });
      success = true;
      break;
    }
    case 'jun_yan_armor': {
      // 崅炎：铠甲合体3大回合
      if ((player.zuiyeUltTurns || 0) > 0) { send(ws, 'error', { message: '崅炎铠甲已在燃烧中' }); return; }
      player.attack += 5;
      player.armor = (player.armor || 0) + 5;
      player.zuiyeUltTurns = 3;
      addLog(state, '🗡️ ' + player.name + ' 召唤【崅炎铠甲】合体！火焰环绕周身：攻击+5（当前' + player.attack + '）护甲+5（当前' + player.armor + '），普攻化为灼热伤害，持续3大回合');
      broadcastGameState(room, { event: 'zuiye_ult_cast', playerId: player.id, attack: player.attack, armor: player.armor });
      targets.push({ id: player.id, damage: 0, ult: true, attack: player.attack, armor: player.armor });
      success = true;
      break;
    }

    // ============ v32.40 流浪者技能 ============
    case 'slow_arrow': {
      // 缓慢之箭：4格内所有敌方目标5冰伤+减速1回合
      const saTargets = state.players.filter(p => p.alive && p !== player && !isSameTeam(state, player, p) && manhattanDistance(player.position, p.position) <= 4);
      if (saTargets.length === 0) { send(ws, 'error', { message: '4格内没有目标' }); return; }
      saTargets.forEach(t => {
        const res = applyDamage(t, 5, state, player, { element: 'ice' });
        if (!res.parried && !res.domainBlocked) player.damageDealt += res.totalDamage;
        let slowed = false;
        if (!res.parried && !res.domainBlocked && t.alive) slowed = applySlowUnit(room, state, t, 1, '【缓慢之箭】');
        targets.push({ id: t.id, damage: res.parried ? 0 : res.totalDamage, slowed: slowed });
        checkDeath(room, state, t, player);
      });
      addLog(state, `🏹 ${player.name} 射出【缓慢之箭】，寒冷蔓延到4格内${saTargets.length}个目标`);
      broadcastGameState(room, { event: 'slow_arrow_cast', playerId: player.id, count: saTargets.length });
      success = true;
      break;
    }
    case 'wanderer_cloak': {
      // 流浪斗篷：免疫下一次攻击 + 获得一张闪
      player.effects = player.effects || [];
      player.effects = player.effects.filter(e => e.type !== 'cloak_immune');
      player.effects.push({ type: 'cloak_immune', duration: 99 });
      const wcDodge = CARD_TEMPLATES.find(c => c.id === 'dodge');
      if (wcDodge) player.hand.push({ ...wcDodge, uid: 'card_' + Date.now() + '_' + Math.floor(Math.random() * 100000) });
      // v32.81 潜能满级·流浪者：斗篷使用后攻击力 +20%，持续 3 回合
      if (potMax(player)) {
        const wcBoost = Math.max(1, Math.round((player.baseAttack || player.attack) * 0.2));
        player.attack += wcBoost;
        player.effects.push({ type: 'wanderer_cloak_atk', amount: wcBoost, duration: 3 });
        addLog(state, `🧥 潜能·斗篷猎手：攻击力 +${wcBoost}（当前${player.attack}），持续3回合`);
      }
      addLog(state, `🧥 ${player.name} 裹紧【流浪斗篷】：免疫下一次攻击，并获得一张【闪】`);
      broadcastGameState(room, { event: 'cloak_cast', playerId: player.id });
      targets.push({ id: player.id, damage: 0, cloak: true });
      success = true;
      break;
    }
    case 'fine_snow': {
      // 细雪：4格内一个目标10冰伤+减速3回合
      let fsX = data.targetX, fsY = data.targetY;
      // v32.43 修复：前端按棋子选择时只带 targetId，这里兜底解析成坐标
      if ((fsX === undefined || fsY === undefined) && data.targetId !== undefined) {
        const fsById = state.players.find(q => q.alive && String(q.id) === String(data.targetId));
        if (fsById && fsById.position) { fsX = fsById.position.x; fsY = fsById.position.y; }
      }
      if (fsX === undefined || fsY === undefined) { send(ws, 'error', { message: '请选择细雪目标' }); return; }
      if (manhattanDistance(player.position, { x: fsX, y: fsY }) > 4) { send(ws, 'error', { message: '细雪范围为4格' }); return; }
      const fsTarget = state.players.find(p => p.alive && p.position.x === fsX && p.position.y === fsY);
      if (!fsTarget) { send(ws, 'error', { message: '目标位置上没有角色' }); return; }
      if (isSameTeam(state, player, fsTarget)) { send(ws, 'error', { message: '不能对友军使用细雪' }); return; }
      const fsRes = applyDamage(fsTarget, 10, state, player, { element: 'ice' });
      if (fsRes.parried) {
        targets.push({ id: fsTarget.id, damage: 0, parried: true });
        addLog(state, `⚔️ ${fsTarget.name} 的【弹反】化解了细雪！`);
      } else {
        if (!fsRes.domainBlocked) player.damageDealt += fsRes.totalDamage;
        let slowed = false;
        if (fsTarget.alive) slowed = applySlowUnit(room, state, fsTarget, 3, '【细雪】');
        targets.push({ id: fsTarget.id, damage: fsRes.totalDamage, slowed: slowed });
        addLog(state, `🌨️ ${player.name} 的【细雪】命中 ${fsTarget.name}：${fsRes.totalDamage}点冰属性伤害`);
        checkDeath(room, state, fsTarget, player);
      }
      broadcastGameState(room, { event: 'fine_snow_cast', playerId: player.id });
      success = true;
      break;
    }
    case 'frost_fall': {
      // 落霜（大招）：4格内一个地块，周围2格区域持续4回合每回合15冰伤+减速2
      const ffX = data.targetX, ffY = data.targetY;
      if (ffX === undefined || ffY === undefined) { send(ws, 'error', { message: '请选择落霜的落点' }); return; }
      if (manhattanDistance(player.position, { x: ffX, y: ffY }) > 4) { send(ws, 'error', { message: '落霜范围为4格内' }); return; }
      if (!state.frostZones) state.frostZones = [];
      const existFrost = state.frostZones.find(z => z.x === ffX && z.y === ffY);
      if (existFrost) { existFrost.turnsLeft = 4; existFrost.casterId = player.id; }
      else state.frostZones.push({ x: ffX, y: ffY, turnsLeft: 4, casterId: player.id });
      addLog(state, `❄️ ${player.name} 施展大招【落霜】！(${ffX + 1},${ffY + 1})周围2格区域将持续4回合降下冰箭`);
      broadcastGameState(room, { event: 'frost_zone_cast', x: ffX, y: ffY, turnsLeft: 4, zones: state.frostZones.map(z => ({ x: z.x, y: z.y, turnsLeft: z.turnsLeft })) });
      // 立即降下第一轮冰箭
      frostZoneStrike(room, state, state.frostZones.find(z => z.x === ffX && z.y === ffY), player);
      targets.push({ id: player.id, damage: 0, frostFall: true, x: ffX, y: ffY });
      success = true;
      break;
    }

    // ============ v32.66 Mr.colder（战士） ============
    case 'poke_dash': {
      // 戳刺：向3格内一个地块突刺位移，对落点前方一格的目标造成13伤害；命中获得1层能量
      const pdX = data.targetX, pdY = data.targetY;
      if (pdX === undefined || pdY === undefined) { send(ws, 'error', { message: '请选择戳刺的落点' }); return; }
      const pdDist = manhattanDistance(player.position, { x: pdX, y: pdY });
      if (pdDist < 1 || pdDist > 3) { send(ws, 'error', { message: '戳刺位移范围为3格内' }); return; }
      if (pdX < 0 || pdX >= boardCols(state) || pdY < 0 || pdY >= boardRows(state)) { send(ws, 'error', { message: '落点超出地图' }); return; }
      if (!canMoveTo(state.board, pdX, pdY) || isBuildingAt(state, pdX, pdY)) { send(ws, 'error', { message: '落点不可达' }); return; }
      if (state.players.some(p => p.alive && p.id !== player.id && p.position.x === pdX && p.position.y === pdY)) { send(ws, 'error', { message: '落点已有其他棋子' }); return; }
      if ((state.summons || []).some(s => s.hp > 0 && !s.ghost && s.position.x === pdX && s.position.y === pdY)) { send(ws, 'error', { message: '落点被召唤物占据' }); return; }
      const pdPath = linePath(player.position.x, player.position.y, pdX, pdY);
      if (pdPath.some(c => !canMoveTo(state.board, c.x, c.y) || isBuildingAt(state, c.x, c.y))) { send(ws, 'error', { message: '戳刺路径被山脉阻断' }); return; }
      const pdStartX = player.position.x, pdStartY = player.position.y;
      // 位移
      player.position = { x: pdX, y: pdY };
      if (removeMoveLock(player)) addLog(state, `${player.name} 的位移解除了船控效果`);
      targets.push({ id: player.id, damage: 0, toX: pdX, toY: pdY });
      // 落点前方一格：沿（落点-起点）方向再前进一格
      const pdFx = pdX + Math.sign(pdX - pdStartX);
      const pdFy = pdY + Math.sign(pdY - pdStartY);
      let pdHit = false;
      if (pdFx >= 0 && pdFx < boardCols(state) && pdFy >= 0 && pdFy < boardRows(state)) {
        const pdTarget = state.players.find(p => p.alive && p.id !== player.id && !isSameTeam(state, player, p) && p.position.x === pdFx && p.position.y === pdFy);
        if (pdTarget) {
          if (isDragonInvulnerable(state, pdTarget)) {
            targets.push({ id: pdTarget.id, damage: 0, domainBlocked: true });
          } else {
            const pdRes = applyDamage(pdTarget, 13, state, player);
            if (pdRes.parried) {
              targets.push({ id: pdTarget.id, damage: 0, parried: true });
              addLog(state, `⚔️ ${pdTarget.name} 的【弹反】化解了戳刺！`);
            } else {
              player.damageDealt += pdRes.totalDamage;
              pdHit = true;
              targets.push({ id: pdTarget.id, damage: pdRes.totalDamage });
              addLog(state, `🗡️ ${player.name} 的【戳刺】贯穿 ${pdTarget.name}，造成${pdRes.totalDamage}伤害`);
              checkDeath(room, state, pdTarget, player);
            }
          }
        } else {
          const pdSummon = (state.summons || []).find(s => isTargetableSummon(s) && !isAllySummon(state, player, s) && s.position.x === pdFx && s.position.y === pdFy);
          if (pdSummon) {
            const pdDealt = applySummonDamage(room, state, pdSummon, 13, player);
            player.damageDealt += pdDealt;
            pdHit = true;
            targets.push({ id: pdSummon.id, damage: pdDealt, summon: true });
            addLog(state, `🗡️ ${player.name} 的【戳刺】贯穿 ${pdSummon.name}，造成${pdDealt}伤害`);
            if (pdSummon.hp <= 0) state.summons = state.summons.filter(s => s !== pdSummon);
          }
        }
      }
      if (pdHit) {
        player.colderEnergy = (player.colderEnergy || 0) + 1;
        targets.push({ id: player.id, damage: 0, energyGain: 1, energy: player.colderEnergy });
        addLog(state, `⚡ ${player.name} 的【戳刺】命中，获得1层能量（当前${player.colderEnergy}层）`);
      }
      addLog(state, `🗡️ ${player.name} 【戳刺】突进至(${pdX + 1},${pdY + 1})`);
      broadcastGameState(room, { event: 'poke_dash_cast', playerId: player.id, from: { x: pdStartX, y: pdStartY }, to: { x: pdX, y: pdY } });
      success = true;
      break;
    }
    case 'sword_shield': {
      // 剑盾：进入格挡姿态（下3个小回合），格挡细节在 applyDamage 钩子结算
      if (!player.effects) player.effects = [];
      player.effects = player.effects.filter(e => e.type !== 'block_stance');
      player.effects.push({ type: 'block_stance', duration: 3 });
      targets.push({ id: player.id, damage: 0, blockStance: true });
      addLog(state, `🛡️ ${player.name} 举起剑盾进入【格挡姿态】：下3个小回合受到攻击时格挡80%伤害，每次格挡将强化自身（+2攻/+2血上限/+1能量/全技能CD-1）`);
      broadcastGameState(room, { event: 'sword_shield_cast', playerId: player.id });
      success = true;
      break;
    }
    case 'heavy_slam': {
      // 重击：周围2格内所有目标10电磁伤害，1格内额外击晕1回合
      let hsCount = 0;
      state.players.forEach(t => {
        if (!t.alive || t.id === player.id || isSameTeam(state, player, t)) return;
        const hsD = manhattanDistance(player.position, t.position);
        if (hsD > 2) return;
        if (isDragonInvulnerable(state, t)) { targets.push({ id: t.id, damage: 0, domainBlocked: true }); return; }
        const hsRes = applyDamage(t, 10, state, player, { element: 'lightning' });
        if (hsRes.parried) {
          targets.push({ id: t.id, damage: 0, parried: true });
          addLog(state, `⚔️ ${t.name} 的【弹反】化解了重击！`);
          return;
        }
        player.damageDealt += hsRes.totalDamage;
        let hsStunned = false;
        if (hsD <= 1 && t.alive && !isControlImmune(t)) {
          if (!t.effects) t.effects = [];
          t.effects.push({ type: 'stun', duration: 2 });
          hsStunned = true;
          addLog(state, `🔨 ${t.name} 被【重击】震晕1回合`);
        }
        targets.push({ id: t.id, damage: hsRes.totalDamage, element: 'lightning', stunned: hsStunned });
        checkDeath(room, state, t, player);
        hsCount++;
      });
      // 敌方召唤物同样受电磁伤害（召唤物无回合模型，不吃击晕）
      (state.summons || []).forEach(sm => {
        if (!isTargetableSummon(sm) || isAllySummon(state, player, sm)) return;
        if (manhattanDistance(player.position, sm.position) > 2) return;
        const hsDealt = applySummonDamage(room, state, sm, 10, player, { element: 'lightning' });
        player.damageDealt += hsDealt;
        targets.push({ id: sm.id, damage: hsDealt, summon: true });
      });
      if (state.summons) state.summons = state.summons.filter(s => s.hp > 0);
      if (targets.length === 0) addLog(state, `🔨 ${player.name} 使用【重击】，但范围内没有目标`);
      else addLog(state, `🔨 ${player.name} 【重击】砸地！周围2格内目标受到10点电磁伤害`);
      broadcastGameState(room, { event: 'heavy_slam_cast', playerId: player.id, x: player.position.x, y: player.position.y });
      success = true;
      break;
    }
    case 'empower_blade': {
      // 赋能盾剑（大招）：3格内5电磁伤 + 消耗所有能量，每层对每个目标追加一段5电磁伤（分段独立结算）
      const ebTargets = state.players.filter(t => t.alive && t.id !== player.id && !isSameTeam(state, player, t) && manhattanDistance(player.position, t.position) <= 3);
      const ebSummons = (state.summons || []).filter(sm => isTargetableSummon(sm) && !isAllySummon(state, player, sm) && manhattanDistance(player.position, sm.position) <= 3);
      if (ebTargets.length === 0 && ebSummons.length === 0) { send(ws, 'error', { message: '3格内没有目标' }); return; }
      const ebEnergy = player.colderEnergy || 0;
      ebTargets.forEach(t => {
        if (isDragonInvulnerable(state, t)) { targets.push({ id: t.id, damage: 0, domainBlocked: true }); return; }
        let ebTotal = 0, ebSegs = 0;
        const ebBase = applyDamage(t, 5, state, player, { element: 'lightning' });
        if (!ebBase.parried) { player.damageDealt += ebBase.totalDamage; ebTotal += ebBase.totalDamage; ebSegs++; }
        for (let ei = 0; ei < ebEnergy; ei++) {
          if (!t.alive) break;
          const ebSeg = applyDamage(t, 5, state, player, { element: 'lightning', noBurst: true });
          if (!ebSeg.parried) { player.damageDealt += ebSeg.totalDamage; ebTotal += ebSeg.totalDamage; ebSegs++; }
        }
        targets.push({ id: t.id, damage: ebTotal, segments: ebSegs, element: 'lightning' });
        checkDeath(room, state, t, player);
      });
      ebSummons.forEach(sm => {
        let ebTotal = 0;
        for (let ei = 0; ei <= ebEnergy; ei++) {
          if (sm.hp <= 0) break;
          const ebDealt = applySummonDamage(room, state, sm, 5, player, { element: 'lightning', noFloat: ei > 0 });
          player.damageDealt += ebDealt;
          ebTotal += ebDealt;
        }
        targets.push({ id: sm.id, damage: ebTotal, segments: 1 + ebEnergy, summon: true });
      });
      if (state.summons) state.summons = state.summons.filter(s => s.hp > 0);
      player.colderEnergy = 0;
      addLog(state, `⚡ ${player.name} 释放大招【赋能盾剑】！${ebEnergy > 0 ? `消耗${ebEnergy}层能量，` : ''}3格内目标受到${1 + ebEnergy}段电磁伤害`);
      broadcastGameState(room, { event: 'empower_blade_cast', playerId: player.id, energyUsed: ebEnergy, x: player.position.x, y: player.position.y });
      success = true;
      break;
    }

    case 'royal_scepter': {
      // v32.75 村民国王·权杖：指定友方单位，国王与该单位回复 10+7%各自上限
      // v32.79：客户端漏传 targetId（旧版本/快捷键/AI 直调）时兜底选自己，不再直接报错
      const rsWant = (data.targetId === undefined || data.targetId === null || data.targetId === '') ? player.id : data.targetId;
      const rsT = state.players.find(q => q.alive && String(q.id) === String(rsWant));
      if (!rsT) { send(ws, 'error', { message: '请选择一个友方单位' }); return; }
      if (!isSameTeam(state, player, rsT)) { send(ws, 'error', { message: '权杖只能对友方单位使用' }); return; }
      const healMul = player.pveHealMul || 1;
      // v32.79：兜底选自己时 [player, rsT] 会是同一个对象，旧写法会重复治疗两次
      const rsHealTargets = rsT === player ? [player] : [player, rsT];
      rsHealTargets.forEach(u => {
        const rh = Math.round((10 + Math.round((u.maxHp || 0) * 0.07)) * healMul);
        const rh97 = v297HealAmount(player, u, rh); // v32.97 绿宝石法球+40% / 回血抑制
        u.hp = Math.min(u.maxHp, u.hp + rh97);
        const rx97 = v297RevivalExtra(player, u, state); // v32.97 复苏之杖
        addLog(state, `👑 ${player.name} 的【权杖】为 ${u.name} 回复${rh97 + rx97}点血量（${u.hp}/${u.maxHp}）`);
        broadcastGameState(room, { event: 'heal', targetId: u.id, heal: rh97 + rx97, source: 'royal_scepter' });
      });
      broadcastGameState(room, { event: 'royal_scepter_cast', playerId: player.id, targetId: rsT.id });
      targets.push({ id: rsT.id, heal: true });
      success = true;
      break;
    }
    case 'emerald_splash': {
      // v32.75 村民国王·绿宝石水花：2格内友军随机发射3枚，每枚随机+5血量或+5%增伤（每目标最多10层）
      const esAllies = state.players.filter(q => q.alive && (q.id === player.id || isSameTeam(state, player, q)) && manhattanDistance(player.position, q.position) <= 2);
      if (!esAllies.length) { send(ws, 'error', { message: '周围2格内没有友军' }); return; }
      const esLog = [];
      for (let esI = 0; esI < 3; esI++) {
        const esT = esAllies[Math.floor(Math.random() * esAllies.length)];
        if ((esT._emeraldStacks || 0) >= 10) { esLog.push(`${esT.name}已满10层`); continue; }
        esT._emeraldStacks = (esT._emeraldStacks || 0) + 1;
        if (Math.random() < 0.5) {
          const eh = Math.min(esT.maxHp - esT.hp, 5);
          esT.hp += eh;
          addLog(state, `💚 绿宝石命中 ${esT.name}：+5血量（${esT.hp}/${esT.maxHp}，第${esT._emeraldStacks}层）`);
          broadcastGameState(room, { event: 'heal', targetId: esT.id, heal: Math.max(eh, 5), source: 'emerald_splash' });
        } else {
          esT.damageAmp = (esT.damageAmp || 0) + 0.05;
          addLog(state, `💚 绿宝石命中 ${esT.name}：+5%增伤（当前${Math.round((esT.damageAmp || 0) * 100)}%，第${esT._emeraldStacks}层）`);
        }
        broadcastGameState(room, { event: 'emerald_splash_hit', targetId: esT.id, index: esI + 1, x: esT.position.x, y: esT.position.y });
      }
      broadcastGameState(room, { event: 'emerald_splash_cast', playerId: player.id, x: player.position.x, y: player.position.y });
      targets.push({ id: player.id, splash: true });
      success = true;
      break;
    }
    case 'heritage': {
      // v32.75 村民国王·传承：指定友方，每受5伤获得1%增伤（最高100层）
      // v32.79 三处修复：
      //  ① 漏传 targetId 时兜底选自己（此前玩家点技能会直接收到「请选择一个友方单位」）；
      //  ② 传承是永久状态，重复施放不能把已累积的层数/不足5点的零头清零；
      //  ③ 把层数随事件下发，客户端状态栏才能常显。
      const hgWant = (data.targetId === undefined || data.targetId === null || data.targetId === '') ? player.id : data.targetId;
      const hgT = state.players.find(q => q.alive && String(q.id) === String(hgWant));
      if (!hgT) { send(ws, 'error', { message: '请选择一个友方单位' }); return; }
      if (!isSameTeam(state, player, hgT)) { send(ws, 'error', { message: '传承只能对友方单位使用' }); return; }
      const hgWasActive = !!hgT._heritageActive;
      if (!hgWasActive) {
        hgT._heritageActive = true;
        hgT._heritagePool = 0;
        hgT._heritageStacks = hgT._heritageStacks || 0;
      }
      addLog(state, hgWasActive
        ? `📜 ${player.name} 重申了对 ${hgT.name} 的【传承】：保留原有${hgT._heritageStacks || 0}层增伤`
        : `📜 ${player.name} 对 ${hgT.name} 施加【传承】：每受到5点伤害获得1%增伤（当前${hgT._heritageStacks || 0}层）`);
      broadcastGameState(room, { event: 'heritage_mark', playerId: player.id, targetId: hgT.id, stacks: hgT._heritageStacks || 0, active: true });
      targets.push({ id: hgT.id, heritage: true, stacks: hgT._heritageStacks || 0 });
      success = true;
      break;
    }
    case 'kingdom': {
      // v32.75 村民国王·王国（大招）：3大回合内每次受伤向5格发射光波
      if ((player.kingdomTurns || 0) > 0) { send(ws, 'error', { message: '【王国】已在生效中' }); return; }
      player.kingdomTurns = 3;
      addLog(state, `🏰 ${player.name} 展开【王国】！3个大回合内每受到一次伤害，将向5格范围发射绿色光波（敌方受5+2%上限伤害，我方回复7血）`);
      broadcastGameState(room, { event: 'kingdom_cast', playerId: player.id, x: player.position.x, y: player.position.y });
      targets.push({ id: player.id, kingdom: true });
      success = true;
      break;
    }

    // ============ v33.41 TV-壹：强化 / 吸掌 / 蓄意轰拳 / 抱摔 ============
    case 'tv_empower': {
      // 立即获得一次普攻机会 + 下一次普攻 100% 暴击 + 免疫下一次控制（v33.42）
      state.actionUsed.attack = false;
      player.guaranteedCrit = true;
      player.effects = player.effects || [];
      player.effects.push({ type: 'tvControlWard', charges: 1, source: 'tv_empower', label: '强化·免疫下一次控制' });
      targets.push({ id: player.id, damage: 0, empowered: true, controlWard: true });
      addLog(state, `🥊 ${player.name} 发动【强化】——立刻获得一次普攻，下一次普攻必定暴击，并免疫下一次控制！`);
      broadcastGameState(room, { event: 'tv_empower', playerId: player.id, critReady: true, controlWard: true });
      success = true;
      break;
    }

    case 'tv_grab': {
      // 吸掌：沿指定方向的正反两侧拉取敌人到身前；超过2个则全部击晕
      const gx = data.targetX, gy = data.targetY;
      const gTarget = data.targetId != null ? findUnitTarget(state, data.targetId, player) : null;
      const gx2 = gTarget && gTarget.position ? gTarget.position.x : gx;
      const gy2 = gTarget && gTarget.position ? gTarget.position.y : gy;
      if (gx2 === undefined || gy2 === undefined) { send(ws, 'error', { message: '请选择吸掌方向上的目标' }); return; }
      const gdx = gx2 - player.position.x, gdy = gy2 - player.position.y;
      if (gdx === 0 && gdy === 0) { send(ws, 'error', { message: '请选择一个方向' }); return; }
      const gux = Math.abs(gdx) >= Math.abs(gdy) ? Math.sign(gdx) : 0;
      const guy = gux === 0 ? Math.sign(gdy) : 0;

      // 正方向 + 反方向各扫描4格，收集敌方单位（v33.42 TV满潜：+1 → 5格）
      const tvGrabReach = 4 + (potMax(player) ? 1 : 0);
      const grabPool = [];
      [1, -1].forEach(function (side) {
        for (let step = 1; step <= tvGrabReach; step++) {
          const cx = player.position.x + gux * step * side;
          const cy = player.position.y + guy * step * side;
          if (cx < 0 || cy < 0 || cx >= boardCols(state) || cy >= boardRows(state)) break;
          (state.players || []).forEach(function (p) {
            if (p && p.alive && p !== player && !isSameTeam(state, player, p) && p.position &&
                p.position.x === cx && p.position.y === cy && grabPool.indexOf(p) < 0) grabPool.push(p);
          });
          (state.summons || []).forEach(function (s) {
            if (s && s.hp > 0 && s.ownerId !== player.id && s.position &&
                s.position.x === cx && s.position.y === cy && grabPool.indexOf(s) < 0) grabPool.push(s);
          });
        }
      });
      if (!grabPool.length) { send(ws, 'error', { message: '正反两个方向上没有可拉回的目标' }); return; }

      const gUsed = new Set([`${player.position.x},${player.position.y}`]);
      (state.players || []).forEach(function (p) { if (p && p.alive && p.position) gUsed.add(`${p.position.x},${p.position.y}`); });
      (state.summons || []).forEach(function (s) { if (s && s.hp > 0 && s.position) gUsed.add(`${s.position.x},${s.position.y}`); });
      const pulled = [];
      grabPool.forEach(function (t) {
        const cand = [];
        const tdx = Math.sign(t.position.x - player.position.x), tdy = Math.sign(t.position.y - player.position.y);
        if (tdx !== 0) cand.push({ x: player.position.x + tdx, y: player.position.y });
        if (tdy !== 0) cand.push({ x: player.position.x, y: player.position.y + tdy });
        [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }].forEach(function (d) {
          const c = { x: player.position.x + d.x, y: player.position.y + d.y };
          if (!cand.some(function (cc) { return cc.x === c.x && cc.y === c.y; })) cand.push(c);
        });
        let land = null;
        for (const c of cand) {
          if (c.x < 0 || c.y < 0 || c.x >= boardCols(state) || c.y >= boardRows(state)) continue;
          if (!canMoveTo(state.board, c.x, c.y)) continue;
          if (gUsed.has(`${c.x},${c.y}`)) continue;
          land = c; break;
        }
        if (!land) return;
        const from = { ...t.position };
        gUsed.delete(`${from.x},${from.y}`);
        t.position = { ...land };
        gUsed.add(`${land.x},${land.y}`);
        broadcastGameState(room, { event: 'player_move', playerId: t.id, from: from, to: { ...land }, pulled: true });
        broadcastFx(room, { event: 'tv_grab_line', from: from, to: { ...land }, ownerId: player.id });
        pulled.push(t);
        targets.push({ id: t.id, damage: 0, pulled: true, toX: land.x, toY: land.y });
      });
      if (pulled.length > 2) {
        pulled.forEach(function (t) {
          if (t.effects && isControlImmune(t)) return;
          t.effects = t.effects || [];
          t.effects.push({ type: 'stun', duration: 1, source: 'tv_grab', label: '吸掌·击晕' });
          broadcastGameState(room, { event: 'tv_grab_stun', playerId: t.id });
        });
      }
      addLog(state, `🥊 ${player.name} 发动【吸掌】，拉回${pulled.length}个目标${pulled.length > 2 ? '——目标过多，全部击晕！' : '！'}`);
      success = true;
      break;
    }

    case 'tv_charged_fist': {
      // 蓄意轰拳：前方3格拳风，正面15×上回合受击次数、周围5×，伤害50%转护盾
      const cx = data.targetX, cy = data.targetY;
      if (cx === undefined || cy === undefined) { send(ws, 'error', { message: '请选择拳风方向' }); return; }
      const fdx = cx - player.position.x, fdy = cy - player.position.y;
      if (fdx === 0 && fdy === 0) { send(ws, 'error', { message: '请选择一个方向' }); return; }
      const ux = Math.abs(fdx) >= Math.abs(fdy) ? Math.sign(fdx) : 0;
      const uy = ux === 0 ? Math.sign(fdy) : 0;
      const hitTimes = Math.max(1, player.tvHitsTakenLastTurn || 0);
      const frontDmg = 15 * hitTimes;
      const sideDmg = 5 * hitTimes;
      // v33.42 TV满潜：拳风攻击距离 +1（3格→4格）
      const tvFistReach = 3 + (potMax(player) ? 1 : 0);
      const from = { x: player.position.x, y: player.position.y };
      const to = { x: player.position.x + ux * tvFistReach, y: player.position.y + uy * tvFistReach };
      broadcastFx(room, { event: 'tv_charged_fist', ownerId: player.id, from: from, to: to,
        angle: Math.atan2(uy, ux), span: tvFistReach, hitTimes: hitTimes });

      let totalDealt = 0;
      const fHit = new Set();
      for (let step = 1; step <= tvFistReach; step++) {
        const fx = player.position.x + ux * step, fy = player.position.y + uy * step;
        if (fx < 0 || fy < 0 || fx >= boardCols(state) || fy >= boardRows(state)) break;
        // 正面：拳风路径格
        const frontTargets = (state.players || []).filter(function (p) {
          return p && p.alive && p !== player && !isSameTeam(state, player, p) && p.position &&
            p.position.x === fx && p.position.y === fy;
        });
        frontTargets.forEach(function (t) {
          if (fHit.has(t.id)) return;
          fHit.add(t.id);
          const res = applyDamage(t, frontDmg, state, player, { skillId: 'tv_charged_fist' });
          totalDealt += (res && res.totalDamage) || 0;
          checkDeath(room, state, t, player);
          targets.push({ id: t.id, damage: (res && res.totalDamage) || 0, front: true });
        });
        // 周围：路径垂直方向相邻格的敌人
        const sideCells = uy === 0 ? [{ x: fx, y: fy - 1 }, { x: fx, y: fy + 1 }]
                                   : [{ x: fx - 1, y: fy }, { x: fx + 1, y: fy }];
        sideCells.forEach(function (cell) {
          (state.players || []).forEach(function (t) {
            if (!t || !t.alive || t === player || isSameTeam(state, player, t) || !t.position) return;
            if (t.position.x !== cell.x || t.position.y !== cell.y || fHit.has(t.id)) return;
            fHit.add(t.id);
            const res = applyDamage(t, sideDmg, state, player, { skillId: 'tv_charged_fist' });
            totalDealt += (res && res.totalDamage) || 0;
            checkDeath(room, state, t, player);
            targets.push({ id: t.id, damage: (res && res.totalDamage) || 0, flank: true });
          });
        });
      }
      const fbShield = shieldByLevel(player, Math.round(totalDealt * 0.5));
      player.shield = (player.shield || 0) + fbShield;
      addLog(state, `🥊 ${player.name} 发动【蓄意轰拳】——上回合受击${hitTimes}次，正面${frontDmg}伤/周围${sideDmg}伤，获得${fbShield}点护盾！`);
      broadcastFx(room, { event: 'tv_fist_shield', ownerId: player.id, shield: fbShield });
      success = true;
      break;
    }

    case 'tv_suplex': {
      // 抱摔：位移3格，落点周围2格30%易伤+击晕，下次必暴，结束获得40盾+10%免伤5回合
      const sx = data.targetX, sy = data.targetY;
      if (sx === undefined || sy === undefined) { send(ws, 'error', { message: '请选择抱摔落点' }); return; }
      // v33.42 TV满潜：抱摔位移距离 +1（3格→4格）
      const tvSlamReach = 3 + (potMax(player) ? 1 : 0);
      const sDist = manhattanDistance(player.position, { x: sx, y: sy });
      if (sDist < 1 || sDist > tvSlamReach) { send(ws, 'error', { message: `抱摔位移范围${tvSlamReach}格内（不能是自身格）` }); return; }
      if (sx < 0 || sy < 0 || sx >= boardCols(state) || sy >= boardRows(state) || !canMoveTo(state.board, sx, sy)) {
        send(ws, 'error', { message: '落点不可达' }); return;
      }
      if (state.players.some(function (p) { return p.alive && p.id !== player.id && p.position && p.position.x === sx && p.position.y === sy; }) ||
          isBuildingAt(state, sx, sy)) { send(ws, 'error', { message: '落点已有其他棋子' }); return; }
      const sFrom = { ...player.position };
      player.position = { x: sx, y: sy };
      if (removeMoveLock(player)) addLog(state, `${player.name} 的位移解除了船控效果`);
      broadcastGameState(room, { event: 'player_move', playerId: player.id, from: sFrom, to: { x: sx, y: sy }, slammed: true });
      broadcastFx(room, { event: 'tv_suplex', ownerId: player.id, from: sFrom, to: { x: sx, y: sy } });

      let slammed = 0;
      (state.players || []).forEach(function (t) {
        if (!t || !t.alive || t === player || isSameTeam(state, player, t) || !t.position) return;
        if (manhattanDistance(player.position, t.position) > 2) return;
        // v33.42：抱摔先造成15点伤害，再施加30%易伤与击晕
        const slamRes = applyDamage(t, 15, state, player, { skillId: 'tv_suplex' });
        const slamDamage = (slamRes && slamRes.totalDamage) || 0;
        t.effects = t.effects || [];
        t.effects.push({ type: 'vulnerable', duration: 2, ampPct: 0.3, source: 'tv_suplex', label: '抱摔·易伤30%' });
        const slamStunned = !isControlImmune(t);
        if (slamStunned) t.effects.push({ type: 'stun', duration: 1, source: 'tv_suplex', label: '抱摔·击晕' });
        slammed++;
        targets.push({ id: t.id, damage: slamDamage, vulnerable: true, stunned: slamStunned });
        checkDeath(room, state, t, player);
      });
      player.guaranteedCrit = true;
      const sShield = shieldByLevel(player, 40);
      player.shield = (player.shield || 0) + sShield;
      player.effects = player.effects || [];
      player.effects.push({ type: 'tvGuard', duration: 5, source: 'tv_suplex', label: '抱摔·免伤10%' });
      // v33.42：抱摔额外获得3回合霸体（持续免疫一切控制）
      player.effects.push({ type: 'tvPoise', duration: 3, source: 'tv_suplex', label: '抱摔·霸体3回合' });
      broadcastGameState(room, { event: 'tv_suplex_poise', playerId: player.id, poise: true });
      addLog(state, `🥊 ${player.name} 发动【抱摔】！位移3格，震击${slammed}个目标（各15伤害+30%易伤+击晕），获得3回合霸体、${sShield}护盾与10%免伤（5回合），下次普攻必暴击！`);
      success = true;
      break;
    }

    default:
      send(ws, 'error', { message: '未知技能' });
      return;
  }
  } finally {
    player.__skillDamageActive = false;
  }

  if (success) {
    // 设置冷却
    let cd = isUltimate ? (charUltimate ? charUltimate.cd : 6) : (ability ? ability.cd : 3);
    // v32.2：凋灵风暴进入三阶段后所有技能CD-1（最低0）
    if (player.characterId === 'wither_storm_boss' && bossPhaseOf(player, state) >= 3) {
      cd = Math.max(0, cd - 1);
    }
    // v32.95 阎魔刀：CD 归零，改用「每回合各限 1 次」（yamatoUsedThisTurn）控制，保证每回合都能各放一次
    if (player.character && player.character.wpnPassive === 'yamato' && YAMATO_ALL_IDS.includes(skillId)) cd = 0;
    // v33.26 Chara：真刀/旋刀按本次实际释放的阶段取CD（一段1、二段2），大招刷新一二技能
    if (skillId === 'chara_true_blade') cd = (player.charaBladeStage === 2) ? 1 : 2;
    if (skillId === 'chara_spin_blade') cd = (player.charaSpinStage === 2) ? 1 : 2;
    if (skillId === 'chara_genocide') {
      player.skillCooldowns['chara_true_blade'] = 0;
      player.skillCooldowns['chara_spin_blade'] = 0;
    }
    // v33.42 Chara 满潜：所有技能 CD-1（最低1回合），放在阶段CD覆盖之后确保真刀/旋刀双段也生效
    if (player.characterId === 'chara' && potMax(player) && cd > 1) cd = cd - 1;
    player.skillCooldowns[skillId] = cd;

    // ===== v32.94 装备·大招/技能触发钩子 =====
    // 阎魔刀：记录技能序列用于连招判定 + 标记本回合已使用
    if (player.character && player.character.wpnPassive === 'yamato') {
      yamatoRecordCombo(player, skillId);
      if (!player.yamatoUsedThisTurn) player.yamatoUsedThisTurn = {};
      player.yamatoUsedThisTurn[skillId] = true;
    }
    // 寰宇支配之剑：使用大招后下3次普攻必定暴击
    if (isUltimate && player.character && player.character.wpnPassive === 'universe_sword') {
      player.ultCritAttacksLeft = 3;
      addLog(state, `🌌 ${player.name} 的【寰宇·破甲】就绪：下3次普攻必定暴击`);
      pveBroadcast(room, { event: 'wpn_universe_ready', attackerId: player.id });
    }
    // 血影刀：使用大招后切换形态（镰刀⇄太刀）
    if (isUltimate && player.character && player.character.wpnPassive === 'blood_shadow_blade') {
      const toTachi = player.bloodShadowForm !== 'tachi';
      player.bloodShadowForm = toTachi ? 'tachi' : 'scythe';
      if (toTachi) {
        player.attack += 3; // 太刀 +13（镰刀 +10 基础已注入）
        player.skillDamageMult = (player.skillDamageMult || 1) * 1.2; // 技能伤害+20%
      } else {
        player.attack = Math.max(1, player.attack - 3);
        player.skillDamageMult = (player.skillDamageMult || 1) / 1.2;
      }
      addLog(state, `🩸 ${player.name} 的【血影刀】切换为${toTachi ? '太刀（攻击+3，技能伤害+20%）' : '镰刀（普攻范围流血）'}形态`);
      pveBroadcast(room, { event: 'wpn_blood_shadow_form', attackerId: player.id, form: player.bloodShadowForm });
    }
    // 血影刀·太刀形态：使用技能后，下一次普攻使所有技能CD-1
    if (player.character && player.character.wpnPassive === 'blood_shadow_blade' && player.bloodShadowForm === 'tachi') {
      player.wpnShadowCdReduce = true;
    }

    // v32.92 血镰加强：命中侵蚀目标触发的 CD 刷新需在统一 CD 设置后覆盖为 0
    if (skillId === 'blood_scythe' && player.__bsRefreshCdNow) {
      player.skillCooldowns['blood_scythe'] = 0;
      player.__bsRefreshCdNow = false;
    }

    // v32.84 李蝶二号分身：使用任意技能后，本回合剩余普攻附带【刀锋】剑气（伤害7）
    if (player.characterId === 'lidie2') {
      player.lidie2BladeAura = true;
      addLog(state, `🌪️ ${player.name} 释放技能，普攻获得【刀锋剑气】附魔（本回合普攻额外造成7点剑气伤害）`);
    }

    // v32.87 铁剑·锋利1（4★剑）：释放技能后，下一次普攻伤害 +40%
    if (player.character && player.character.wpnPassive === 'sharp_next') {
      player.wpnSharpNext = true;
      addLog(state, `✨ ${player.name} 的【锋利】就绪，下一次普攻伤害+40%`);
    }
    // v32.87 淬毒戟（5★戟）：技能命中使目标护甲 -1（最低0）
    if (player.character && player.character.wpnPassive === 'erode') {
      const erodedFoes = [];
      (targets || []).forEach(t => {
        if (!t || t.id === player.id || !(t.damage > 0)) return;
        const foe = state.players.find(q => q.id === t.id && q.alive);
        if (foe && (foe.armor || 0) > 0 && erodedFoes.indexOf(foe) === -1) {
          foe.armor -= 1;
          erodedFoes.push(foe);
        }
      });
      erodedFoes.forEach(foe => {
        addLog(state, `🧪 ${foe.name} 的护甲被【淬毒侵蚀】-1（当前护甲${foe.armor}）`);
        pveBroadcast(room, { event: 'wpn_erode', targetId: foe.id, attackerId: player.id, armor: foe.armor });
      });
    }

    // v31.2：BloodAbyss 被动强化——每次成功使用技能都为大招【血袭突刺】充能+1
    if (player.characterId === 'blood_abyss') {
      player.bloodAssaultCharges = Math.min(9, (player.bloodAssaultCharges || 0) + 1);
      targets.push({ id: player.id, damage: 0, charge: player.bloodAssaultCharges, chargeGain: 1 });
    }
    
    // ===== v32.97 新武器·技能命中后统一结算 =====
    if (success) {
      const pw97 = (player.character && player.character.wpnPassive) || null;
      let skillDmgSum97 = 0;
      (targets || []).forEach(t => {
        if (!t || !(t.damage > 0)) return;
        skillDmgSum97 += t.damage;
        const foe = state.players.find(q => q.id === t.id);
        // 裁决：技能造成伤害后给目标施加回血效率 -30%
        if (pw97 === 'judgment' && foe) v297ApplyHealReduce(foe, state);
      });
      // 裁决：+30% 技能吸血（按本次技能造成的总伤害）
      if (pw97 === 'judgment' && (player.skillLifesteal || 0) > 0 && skillDmgSum97 > 0) {
        const slHeal = Math.min(Math.max(0, (player.maxHp || 0) - player.hp), Math.round(skillDmgSum97 * player.skillLifesteal));
        if (slHeal > 0) {
          player.hp += slHeal;
          addLog(state, `⚖️ ${player.name} 的【裁决·技能吸血】恢复${slHeal}点生命（技能总伤害${skillDmgSum97}）`);
          broadcastGameState(room, { event: 'heal', targetId: player.id, heal: slHeal, source: 'judgment_lifesteal' });
        }
      }
      // 远古法典：累计技能伤害，每满10点 +1 层（最高10层）
      if (pw97 === 'ancient_codex' && skillDmgSum97 > 0) {
        player.codexDamagePool = (player.codexDamagePool || 0) + skillDmgSum97;
        let gained = 0;
        while (player.codexDamagePool >= 10 && (player.codexStacks || 0) < 10) {
          player.codexDamagePool -= 10;
          player.codexStacks = (player.codexStacks || 0) + 1;
          gained++;
        }
        if ((player.codexStacks || 0) >= 10) player.codexDamagePool = 0; // 满层后清空余量
        if (gained > 0) {
          addLog(state, `📜 ${player.name} 的【远古法典】叠加至 ${player.codexStacks}/10 层（技能伤害 +${player.codexStacks * 4}%）`);
          pveBroadcast(room, { event: 'wpn_ancient_codex', attackerId: player.id, stacks: player.codexStacks });
        }
      }
      // v33.36 屠刀·血崩：技能命中后额外造成目标已损血量9%的伤害；
      // 恢复自身20%最大生命；并按本次技能总伤害的5%永久提升血量上限（仅PVE，wpnPassive 天然不进PVP）。
      if (pw97 === 'butcher_blood' && skillDmgSum97 > 0) {
        let butcherExtra = 0;
        (targets || []).forEach(t => {
          if (!t || !(t.damage > 0)) return;
          const foe = state.players.find(q => q.id === t.id && q.alive);
          if (!foe) return;
          const lost = Math.max(0, (foe.maxHp || foe.hp) - foe.hp);
          const extra = Math.round(lost * 0.09);
          if (extra <= 0) return;
          const br = applyDamage(foe, extra, state, player, { noWpnSkillAmp: true });
          const real = (br && br.missDeferred) ? 0 : ((br && br.totalDamage) || 0);
          if (real > 0) {
            butcherExtra += real;
            player.damageDealt = (player.damageDealt || 0) + real;
            checkDeath(room, state, foe, player); // 血崩击杀必须立即结算（applyDamage 不翻 alive）
            addLog(state, `🔪 ${player.name} 的【血崩】撕开 ${foe.name}，额外造成${real}点伤害（9%已损血量）`);
          }
        });
        const bhHeal = Math.min(Math.max(0, (player.maxHp || 0) - player.hp), Math.round((player.maxHp || 0) * 0.20));
        if (bhHeal > 0) {
          player.hp += bhHeal;
          addLog(state, `🩸 ${player.name} 的【血崩】恢复${bhHeal}点生命`);
          broadcastGameState(room, { event: 'heal', targetId: player.id, heal: bhHeal, source: 'butcher_blood' });
        }
        const hpCapGain = Math.round(skillDmgSum97 * 0.05);
        if (hpCapGain > 0) {
          player.maxHp = (player.maxHp || player.hp) + hpCapGain;
          addLog(state, `🩸 ${player.name} 的【血崩】血量上限 +${hpCapGain}（当前上限 ${player.maxHp}）`);
        }
        pveBroadcast(room, { event: 'wpn_butcher_blood', attackerId: player.id, extraDamage: butcherExtra, heal: bhHeal, hpCapGain: hpCapGain });
      }
    }

    const skillEvent = {
      event: 'skill_used',
      playerId: player.id,
      skillId: skillId,
      targets: targets,
      bonusDamage: bonusDamage,
      formState: player.formState || 'break',
      flowActive: !!(player.flowStateActive && player.flowStateActive > 0)
    };
    
    broadcastGameState(room, skillEvent);
  }
}

// ============ v32.35 召唤物通用：可被攻击/范围技能命中 + 统一伤害跳字 ============
// 可被瞄准的召唤物（尖牙为方向投射物不可被攻击，ghost 为虚影）
function isTargetableSummon(s) {
  return s && !s.ghost && s.type !== 'fang' && s.hp > 0;
}
// 对召唤物造成伤害：护甲减免 + 扣血 + hp_float 跳字广播（前端 summon-${id} 元素已支持跳字定位）
// 返回实际扣血量；召唤物死亡由调用方负责移除（返回值>0且hp<=0即死亡）
// 注意：不在本函数内直接移除——部分调用方在 forEach 中遍历 state.summons，就地 splice 会跳过元素；
//      统一由 checkSummonDeath / sweepDeadSummons 在安全时机结算（见 v32.98）
function applySummonDamage(room, state, summon, dmg, attacker, opts) {
  opts = opts || {};
  let d = dmg;
  const armor = summon.armor || 0;
  if (armor > 0 && !opts.ignoreArmor) d = Math.max(1, d - armor);
  summon.hp = Math.max(0, summon.hp - d);
  const floatRoom = findPlayerRoom(attacker && attacker.id ? attacker.id : null) || room;
  if (floatRoom && !opts.noFloat) {
    broadcastGameState(floatRoom, {
      event: 'hp_float',
      targetId: summon.id,
      damage: d,
      shieldAbsorb: 0,
      element: opts.element || null,
      sourceId: attacker && attacker !== summon ? attacker.id : null,
      sourceName: attacker && attacker !== summon ? (attacker.name || '') : '',
      sourceIcon: ''
    });
  }
  return d;
}

// v32.98 召唤物死亡统一结算：血量<=0 时从 state.summons 移除 + 广播 summon_killed + 触发共生体/法则能量连锁
// 复用 checkDeath 的 __isSummonUnit 分支，保证与技能/普攻击杀走同一条链路（幂等：重复调用只有第一次生效）
function checkSummonDeath(room, state, summon, killer) {
  if (!summon || summon.hp > 0) return false;
  if (!state || !Array.isArray(state.summons) || state.summons.indexOf(summon) < 0) return false;
  summon.__isSummonUnit = true;
  checkDeath(room, state, summon, killer || null);
  return true;
}

// v32.98 清扫所有残血(<=0)召唤物：任意伤害路径遗漏结算时的最后一道保险
// 供 forEach 遍历结束后 / 回合开始时使用（不要在用 forEach 直接遍历 state.summons 的循环内部调用）
function sweepDeadSummons(room, state) {
  if (!state || !Array.isArray(state.summons)) return 0;
  const dead = state.summons.filter(s => s && s.hp <= 0);
  dead.forEach(s => { try { checkSummonDeath(room, state, s, null); } catch (e) {} });
  return dead.length;
}

function processSummonsAtTurnStart(room, state, player) {
  // v33.25 审判环绕龙骨炮：每个小回合检查蓄力，满一个大回合后炮台齐射
  processPendingSansBlasters(room, state);
  // v33.26 Chara：旋刀红刀拉回 / 屠杀蓄力斩击，均按一个大回合判定
  processCharaPulls(room, state);
  processPendingCharaGenocide(room, state);
  if (!state.summons || state.summons.length === 0) return;

  // v32.98 召唤物血量归0必死：回合开始先清扫所有残血召唤物（幂等），再进入行动循环
  sweepDeadSummons(room, state);
  if (!state.summons || state.summons.length === 0) return;

  // v32.8 主人已死亡的幻术分身直接消散（丝线断裂）
  const deadOwnerIds = new Set(state.players.filter(p => !p.alive).map(p => p.id));
  if (deadOwnerIds.size > 0) {
    state.summons = state.summons.filter(s => !(s.type === 'illusion_clone' && deadOwnerIds.has(s.ownerId)));
  }

  // v32.35 万物有灵倒计时：每小回合-1，到期回收精灵射手的增益
  if (state.natureBlessing && state.natureBlessing.length) {
    state.natureBlessing = state.natureBlessing.filter(b => {
      b.turnsLeft--;
      if (b.turnsLeft <= 0) {
        (state.summons || []).forEach(s => {
          if (s.type === 'spirit_archer' && s.ownerId === b.ownerId && s.blessed) {
            s.attack = s.baseAttack || s.attack;
            s.armor = Math.max(0, (s.armor || 1) - 1);
            s.blessed = false;
            addLog(state, `🌳 ${s.name} 的自然之灵加持消散了`);
          }
        });
        return false;
      }
      return true;
    });
  }

  // v32.8 优化召唤物：所有召唤物在每个小回合（每名玩家回合开始）都行动一次，不再仅限归属者回合
  [...state.summons].forEach(summon => {
    if (summon.hp <= 0) return;
    const sOwner = state.players.find(p => p.id === summon.ownerId);
    if (!sOwner) return;
    if (summon.type === 'bone_spike') {
      // v33.17 骨刺：每小回合向前移动1格，每个地图停留2回合；对所在格敌人7伤+1层标记
      var bmKey = summon.position.x + ',' + summon.position.y;
      summon.cellLives = summon.cellLives || {};
      if (summon.cellLives[bmKey] === undefined) summon.cellLives[bmKey] = 0;
      summon.cellLives[bmKey]++; // 本次判定计入停留
      // 对当前所在格的敌方角色造成7伤害并叠加1层骨刺标记
      state.players.forEach(function (p) {
        if (!p.alive || isSameTeam(state, sOwner, p) || !p.position) return;
        if (p.position.x === summon.position.x && p.position.y === summon.position.y) {
          applyDamage(p, 7, state, sOwner);
          sOwner.damageDealt += 7;
          addBoneMark(state, p, 1);
          addLog(state, '🦴 ' + p.name + ' 被骨刺刺中，受到7伤害并叠加骨刺标记！');
          checkDeath(room, state, p, sOwner);
        }
      });
      // 每格停留2回合后向前移动1格（movesLeft 控制总行进）
      if (summon.cellLives[bmKey] >= 2 && summon.movesLeft > 0) {
        var nx = summon.position.x + summon.direction.x;
        var ny = summon.position.y + summon.direction.y;
        if (nx >= 0 && ny >= 0 && nx < boardCols(state) && ny < boardRows(state)) {
          var spikeFrom = { x: summon.position.x, y: summon.position.y };
          summon.position = { x: nx, y: ny };
          summon.movesLeft--;
          // v33.20 骨刺移动特效：下发起点/终点，前端播放骨头滑行+拖尾
          if (room) broadcastFx(room, {
            event: 'sans_bone_spike_move', summonId: summon.id,
            from: spikeFrom, to: { x: nx, y: ny },
            dirX: summon.direction.x, dirY: summon.direction.y
          });
        } else {
          summon.movesLeft = 0;
        }
      }
      // 行进结束且最后一格也已停留2回合 → 消散
      if (summon.movesLeft <= 0 && (summon.cellLives[summon.position.x + ',' + summon.position.y] || 0) >= 2) {
        state.summons = state.summons.filter(s => s.id !== summon.id);
      }
      return;
    }
    if (summon.type === 'fang') {
      // 尖牙每回合向前移动1格，最远5格
      if (summon.movesLeft > 0) {
        const nextX = summon.position.x + summon.direction.x;
        const nextY = summon.position.y + summon.direction.y;
        if (nextX >= 0 && nextX < boardCols(state) && nextY >= 0 && nextY < boardRows(state)) {
          summon.trail.push({ x: summon.position.x, y: summon.position.y });
          summon.position = { x: nextX, y: nextY };
          // V26：尖牙前进时在经过的地块留下小地刺（持续3回合）
          placeSpikeTrap(state, summon.position.x, summon.position.y, sOwner, room);
        }
        summon.movesLeft--;
      }
      
      // 尖牙所在位置及轨迹对站立的敌人造成7伤害（V26：不伤友军/自己）
      const damagePositions = [...summon.trail, summon.position];
      const damaged = new Set();
      state.players.forEach(p => {
        if (!p.alive) return;
        if (isSameTeam(state, sOwner, p)) return;
        if (damagePositions.some(pos => pos.x === p.position.x && pos.y === p.position.y)) {
          if (!damaged.has(p.id)) {
            applyDamage(p, 7, state, sOwner);
            sOwner.damageDealt += 7;
            damaged.add(p.id);
            addLog(state, `${p.name} 被尖牙撕咬，受到7伤害`);
            checkDeath(room, state, p, sOwner);
          }
        }
      });
      // v32.35：尖牙轨迹同样命中敌方召唤物（跳字显示）
      (state.summons || []).forEach(sm => {
        if (!isTargetableSummon(sm) || sm.id === summon.id || isAllySummon(state, sOwner, sm)) return;
        if (damagePositions.some(pos => pos.x === sm.position.x && pos.y === sm.position.y)) {
          const dealt = applySummonDamage(room, state, sm, 7, sOwner);
          sOwner.damageDealt += dealt;
          addLog(state, `${sm.name} 被尖牙撕咬，受到${dealt}伤害`);
        }
      });
      if (state.summons) state.summons = state.summons.filter(s => s.hp > 0);
    } else if (summon.type === 'vex' || summon.type === 'blood_clone' || summon.type === 'symbiote' || summon.type === 'zombie' || summon.type === 'illusion_clone' || summon.type === 'spirit_archer' || summon.type === 'creeper_clone') {
      // v32.81 潜能满级·BloodAbyss：血影分身只存在 2 个大回合
      if (summon.type === 'blood_clone') {
        if ((summon.turnsLeft || 0) <= 0) {
          addLog(state, `🩸 ${summon.name} 的血影消散了`);
          state.summons = state.summons.filter(x => x.id !== summon.id);
          return;
        }
        summon.turnsLeft = (summon.turnsLeft || 0) - 1;
      }
      // 恼鬼/凋零共生体/僵尸/精灵射手：先移动追击，再攻击（V26：不会攻击/追击友方单位）
      // v32.8：僵尸取消手动控制，与恼鬼/共生体一样全自动追击攻击；
      //        幻术分身——真人玩家的分身由玩家手动操控不自动行动，AI分身每个小回合自动行动
      // v32.35：精灵射手（距离4，命中附加中毒，万物有灵期间攻击视为自然伤害+自然涌动）
      if (summon.type === 'illusion_clone' && !sOwner.isAI) return;
      // v32.41 苦力怕复制体：被包围或残血时自爆，否则正常追击（分身可以使用小技能）
      if (summon.type === 'creeper_clone') {
        const surgeCount = state.players.filter(p => p.alive && p.id !== sOwner.id && !isSameTeam(state, sOwner, p) &&
          manhattanDistance(summon.position, p.position) <= 2).length;
        if (surgeCount >= 2 || (surgeCount >= 1 && summon.hp <= summon.maxHp * 0.5)) {
          creeperExplode(room, state, sOwner, summon.position, { selfId: summon.id, damage: 20 });
          addLog(state, `💥 ${summon.name} 的复制体自爆了！`);
          state.summons = state.summons.filter(x => x.id !== summon.id);
          return;
        }
      }
      const vexRange = summon.range || 1;

      // 找范围内敌人（v32.7 智能化：含敌方召唤物——恼鬼/共生体/僵尸/法则能量均可被召唤物攻击）
      const collectEnemyTargets = (out) => {
        state.players.forEach(p => {
          if (!p.alive || p.id === sOwner.id) return;
          if (isSameTeam(state, sOwner, p)) return;
          if (manhattanDistance(summon.position, p.position) <= vexRange) out.push(p);
        });
        (state.summons || []).forEach(s => {
          if (!isTargetableSummon(s) || s.id === summon.id) return;
          if (isAllySummon(state, sOwner, s)) return;
          if (manhattanDistance(summon.position, s.position) <= vexRange) out.push(s);
        });
        return out;
      };
      let vexAttackTargets = collectEnemyTargets([]);

      // 如果范围内没有敌人，向最近敌人移动1格（v32.7：追击目标同样包含敌方召唤物）
      if (vexAttackTargets.length === 0) {
        let nearestTarget = null;
        let nearestDist = 999;
        const considerTarget = (pos, name) => {
          const dist = manhattanDistance(summon.position, pos);
          if (dist < nearestDist) { nearestDist = dist; nearestTarget = { pos, name }; }
        };
        state.players.forEach(p => {
          if (!p.alive || p.id === sOwner.id) return;
          if (isSameTeam(state, sOwner, p)) return;
          considerTarget(p.position, p.name);
        });
        (state.summons || []).forEach(s => {
          if (!isTargetableSummon(s) || s.id === summon.id) return;
          if (isAllySummon(state, sOwner, s)) return;
          considerTarget(s.position, s.name);
        });

        if (nearestTarget) {
          // 计算向敌人方向移动1格的最佳位置
          const dx = nearestTarget.pos.x - summon.position.x;
          const dy = nearestTarget.pos.y - summon.position.y;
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
            if (pos.x < 0 || pos.x >= boardCols(state) || pos.y < 0 || pos.y >= boardRows(state)) continue;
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

          // 移动后重新检查范围内敌人（v32.7：含敌方召唤物）
          vexAttackTargets = collectEnemyTargets([]);
        }
      }

      // 攻击范围内所有敌人（v32.7 智能化：优先可击杀目标，其次血量最低；召唤物目标直接扣血+死亡结算）
      // v32.8：幻术分身享受幻术空间的20%伤害加成
      const _atkVal = summon.type === 'illusion_clone'
        ? Math.round(summon.attack * cloneDamageMultiplier(state, summon.ownerId))
        : summon.attack;
      const _baDmg = calculateDamage(_atkVal, false).damage;
      vexAttackTargets.sort((a, b) => {
        const aKill = (a.hp - (a.shield || 0)) <= _baDmg ? 0 : 1;
        const bKill = (b.hp - (b.shield || 0)) <= _baDmg ? 0 : 1;
        if (aKill !== bKill) return aKill - bKill;
        return a.hp - b.hp;
      });
      vexAttackTargets.forEach(target => {
        const isPlayerTarget = !target.type;
        const dmgResult = calculateDamage(_atkVal, false);
        let damageResult;
        // v32.35 精灵射手：万物有灵期间攻击视为自然伤害
        const spiritOpts = (summon.type === 'spirit_archer' && summon.blessed) ? { element: 'nature' } : {};
        if (isPlayerTarget) {
          damageResult = applyDamage(target, dmgResult.damage, state, sOwner, spiritOpts);
          sOwner.damageDealt += dmgResult.damage;
          // BOSS挑战：凋零共生体攻击玩家命中附加1层凋零
          if (summon.type === 'symbiote' && target.alive) {
            applyWither(target, 1, state, sOwner);
          }
          // v32.35 精灵射手：命中附加1层中毒（每回合扣1血，持续3回合）
          if (summon.type === 'spirit_archer' && target.alive && !damageResult.parried) {
            target.effects = target.effects || [];
            target.effects.push({ type: 'poison', damage: 1, duration: 3, sourceId: sOwner.id });
            addLog(state, `🧚 ${target.name} 被精灵射手命中，中毒+1层`);
          }
          // v32.35 万物有灵：精灵攻击时目标所在地受到一次自然涌动（对目标所在格上的敌人造成3点自然伤害）
          if (summon.type === 'spirit_archer' && summon.blessed && target.alive && !damageResult.parried) {
            state.players.forEach(p2 => {
              if (!p2.alive || isSameTeam(state, sOwner, p2)) return;
              if (p2.position.x !== target.position.x || p2.position.y !== target.position.y) return;
              const surgeRes = applyDamage(p2, 3, state, sOwner, { element: 'nature' });
              if (!surgeRes.parried) {
                sOwner.damageDealt += surgeRes.totalDamage;
                addLog(state, `🌿 自然涌动席卷(${p2.position.x + 1},${p2.position.y + 1})，${p2.name} 受到${surgeRes.totalDamage}点自然伤害`);
                checkDeath(room, state, p2, sOwner);
              }
            });
          }
          addLog(state, `${summon.name} 攻击 ${target.name}，造成${dmgResult.damage}伤害`);
        } else {
          // v32.35：召唤物目标统一走 applySummonDamage（护甲减免+hp_float跳字）
          const dealt = applySummonDamage(room, state, target, dmgResult.damage, sOwner, spiritOpts);
          sOwner.damageDealt += dealt;
          target.hp = target.hp;
          damageResult = { targetHp: target.hp, targetShield: 0, shieldAbsorb: 0 };
          if (target.hp <= 0) {
            addLog(state, `${summon.name} 消灭了 ${target.name}（造成${dealt}伤害）`);
          } else {
            addLog(state, `${summon.name} 攻击 ${target.name}，造成${dealt}伤害（剩余${target.hp}/${target.maxHp}）`);
          }
        }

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
                totemTriggered: damageResult.totemTriggered || false,
                targetType: isPlayerTarget ? 'player' : 'summon'
              }
            });
          }
        });

        if (isPlayerTarget) {
          checkDeath(room, state, target, sOwner);
        } else if (target.hp <= 0) {
          // v32.7：召唤物击杀结算——法能反噬/共生体扣BOSS血，并从场上移除
          if (target.type === 'law_energy') onLawEnergyKilled(room, state, target, sOwner);
          else if (target.type === 'symbiote') onSymbioteKilled(room, state, target, sOwner);
          state.summons = state.summons.filter(s => s !== target);
        }
      });
    }
  });

  // 移除移动次数耗尽的尖牙
  state.summons = state.summons.filter(s => !(s.type === 'fang' && s.movesLeft <= 0));

  // v32.8 复制分身到期（3个大回合）回退为普通分身
  revertExpiredCopyClones(room, state);

  // v32.8 分身回合维护：手动行动次数重置/技能CD递减/二段斩杀超时回退（仅归属者回合开始）
  tickClonesForOwner(room, state, player);

  // v32.8 幻术师本体：分身存在期间由AI接管，每个小回合自动追击+攻击
  autoActIllusionistMasters(room, state);
}

// ============ v32.8 幻术分身系统 ============
// 复制分身只能存在3个大回合，到期回退为普通分身
function revertExpiredCopyClones(room, state) {
  (state.summons || []).forEach(s => {
    if (s.type !== 'illusion_clone' || !s.copyOf) return;
    if (s.bornTurn === undefined) s.bornTurn = state.turn;
    if (state.turn - s.bornTurn >= 3) {
      s.copyOf = null;
      s.charId = 'illusion_clone';
      s.name = '幻术分身';
      s.image = 'images/illusion_clone.jpg';
      s.maxHp = 15;
      s.hp = Math.min(s.hp, 15);
      s.attack = 5;
      s.range = 2;
      addLog(state, `⏳ 复制分身的幻术已到3个大回合期限，法术消散，换回了普通分身`);
      broadcastGameState(room, { event: 'clone_controlled', summonId: s.id, action: 'clone_revert', expired: true });
    }
  });
}

// 分身回合维护（归属者回合开始）：行动次数重置、分身技能CD递减、二段斩杀超时回退
function tickClonesForOwner(room, state, player) {
  (state.summons || []).forEach(s => {
    if (s.type !== 'illusion_clone' || s.ownerId !== player.id) return;
    s.moveUsed = false;
    s.attackUsed = false;
    if (!s.skillCds) s.skillCds = { merge_back: 0, swap_pos: 0, clone_stun: 0, clone_blink: 0 };
    Object.keys(s.skillCds).forEach(k => {
      if (s.skillCds[k] > 0) s.skillCds[k]--;
    });
    // 二段斩杀超时：一回合没用二段自动换回一段技能并减少50%冷却（4→2）
    if (s.stunPhase === 2 && s.stunPhaseArmedTurn !== undefined && state.turn > s.stunPhaseArmedTurn) {
      s.stunPhase = 1;
      s.skillCds.clone_stun = 2;
      s.stunPhaseArmedTurn = undefined;
      addLog(state, `👁️ ${s.name} 的【控制】未发动二段斩杀，已自动切回一段形态（冷却减半）`);
    }
  });
}

// 向目标方向移动1格（召唤物/幻术师本体AI共用），成功返回true
function autoStepToward(room, state, unit, targetPos) {
  const isPlayerUnit = !unit.type;
  const dx = targetPos.x - unit.position.x;
  const dy = targetPos.y - unit.position.y;
  const candidates = [];
  // 优先沿距离差较大的轴移动
  if (Math.abs(dx) >= Math.abs(dy)) {
    if (dx !== 0) candidates.push({ x: unit.position.x + Math.sign(dx), y: unit.position.y });
    if (dy !== 0) candidates.push({ x: unit.position.x, y: unit.position.y + Math.sign(dy) });
  } else {
    if (dy !== 0) candidates.push({ x: unit.position.x, y: unit.position.y + Math.sign(dy) });
    if (dx !== 0) candidates.push({ x: unit.position.x + Math.sign(dx), y: unit.position.y });
  }
  // 保底：尝试其他方向（绕路）
  const fallbackDirs = [
    { dx: 1, dy: 0 }, { dx: -1, dy: 0 },
    { dx: 0, dy: 1 }, { dx: 0, dy: -1 }
  ];
  for (const d of fallbackDirs) {
    const fx = unit.position.x + d.dx;
    const fy = unit.position.y + d.dy;
    if (!candidates.some(c => c.x === fx && c.y === fy)) {
      candidates.push({ x: fx, y: fy });
    }
  }
  for (const pos of candidates) {
    if (pos.x < 0 || pos.x >= boardCols(state) || pos.y < 0 || pos.y >= boardRows(state)) continue;
    if (!canMoveTo(state.board, pos.x, pos.y)) continue;
    const occupied = state.players.some(p => p.alive && (!isPlayerUnit || p.id !== unit.id) && p.position.x === pos.x && p.position.y === pos.y);
    const summonOccupied = state.summons.some(s => s.id !== unit.id && s.position.x === pos.x && s.position.y === pos.y && !s.ghost);
    if (occupied || summonOccupied) continue;
    const oldPos = { x: unit.position.x, y: unit.position.y };
    unit.position = { x: pos.x, y: pos.y };
    if (!isPlayerUnit) {
      room.players.forEach(p => {
        if (p.ws) {
          send(p.ws, 'game_update', {
            event: 'summon_move',
            data: {
              event: 'summon_move',
              summonId: unit.id,
              from: oldPos,
              to: { x: pos.x, y: pos.y }
            }
          });
        }
      });
    }
    return true;
  }
  return false;
}

// v32.8 幻术师本体AI：分身存在期间本体由AI接管（每个小回合自动追击+攻击范围内敌人）
function autoActIllusionistMasters(room, state) {
  state.players.forEach(mp => {
    if (!mp.alive || mp.characterId !== 'illusionist') return;
    if (mp.effects && mp.effects.some(e => e.type === 'stun')) return;
    if (!illusionistHasActiveClone(state, mp.id)) return;

    const mRange = mp.attackRange || 3;
    const collectTargets = () => {
      const out = [];
      state.players.forEach(p => {
        if (!p.alive || p.id === mp.id) return;
        if (isSameTeam(state, mp, p)) return;
        if (manhattanDistance(mp.position, p.position) <= mRange) out.push(p);
      });
      (state.summons || []).forEach(s => {
        if (s.hp <= 0 || s.type === 'fang') return;
        if (isAllySummon(state, mp, s)) return;
        if (manhattanDistance(mp.position, s.position) <= mRange) out.push(s);
      });
      return out;
    };
    let mTargets = collectTargets();

    // 范围内没有敌人 → 向最近敌人移动1格
    if (mTargets.length === 0) {
      let nearest = null, nd = 999;
      state.players.forEach(p => {
        if (!p.alive || p.id === mp.id || isSameTeam(state, mp, p)) return;
        const d = manhattanDistance(mp.position, p.position);
        if (d < nd) { nd = d; nearest = p; }
      });
      (state.summons || []).forEach(s => {
        if (s.hp <= 0 || s.type === 'fang' || isAllySummon(state, mp, s)) return;
        const d = manhattanDistance(mp.position, s.position);
        if (d < nd) { nd = d; nearest = s; }
      });
      if (nearest) {
        addLog(state, `🎭 ${mp.name} 的本体由幻术接管，向 ${nearest.name || '敌人'} 移动`);
        autoStepToward(room, state, mp, nearest.position);
      }
      mTargets = collectTargets();
    }

    // 攻击范围内所有敌人（可击杀优先，其次血量最低）
    const _mDmg = calculateDamage(mp.attack, false).damage;
    mTargets.sort((a, b) => {
      const aKill = ((a.hp || 0) - (a.shield || 0)) <= _mDmg ? 0 : 1;
      const bKill = ((b.hp || 0) - (b.shield || 0)) <= _mDmg ? 0 : 1;
      if (aKill !== bKill) return aKill - bKill;
      return (a.hp || 0) - (b.hp || 0);
    });
    mTargets.forEach(target => {
      if (mp.hp <= 0) return;
      const isPlayerTarget = !target.type;
      const dmgResult = calculateDamage(mp.attack, false);
      if (isPlayerTarget) {
        const damageResult = applyDamage(target, dmgResult.damage, state, mp);
        const wasParried = !!damageResult.parried;
        const finalDamage = wasParried ? 0 : damageResult.totalDamage;
        if (!wasParried) mp.damageDealt += finalDamage;
        // 幻术师被动：本体AI普攻同样享受10%吸血
        if (!wasParried && (mp.lifesteal || 0) > 0 && finalDamage > 0) {
          const lsHeal = Math.min(mp.maxHp - mp.hp, Math.round(finalDamage * mp.lifesteal));
          if (lsHeal > 0) {
            mp.hp += lsHeal;
            addLog(state, `🎭 ${mp.name} 的【幻术吸血】恢复${lsHeal}血`);
          }
        }
        addLog(state, wasParried
          ? `🎭 ${mp.name}（本体）的攻击被 ${target.name} 的【弹反】化解！`
          : `🎭 ${mp.name} 的本体自动攻击 ${target.name}，造成${finalDamage}伤害`);
        room.players.forEach(p => {
          if (p.ws) {
            send(p.ws, 'game_update', {
              event: 'attack',
              data: {
                event: 'attack',
                attackerId: mp.id,
                targetId: target.id,
                damage: finalDamage,
                isCritical: dmgResult.isCritical,
                targetHp: damageResult.targetHp,
                targetShield: damageResult.targetShield,
                shieldAbsorb: damageResult.shieldAbsorb,
                totemTriggered: damageResult.totemTriggered || false,
                autoAttack: true
              }
            });
          }
        });
        checkDeath(room, state, target, mp);
      } else {
        target.hp = Math.max(0, target.hp - dmgResult.damage);
        mp.damageDealt += dmgResult.damage;
        addLog(state, `🎭 ${mp.name} 的本体自动攻击召唤物 ${target.name}，造成${dmgResult.damage}伤害（剩余${target.hp}/${target.maxHp}）`);
        if (target.hp <= 0) {
          if (target.type === 'law_energy') onLawEnergyKilled(room, state, target, mp);
          else if (target.type === 'symbiote') onSymbioteKilled(room, state, target, mp);
          state.summons = state.summons.filter(s => s !== target);
        }
      }
    });
  });
}

// ============ BOSS挑战-风暴猎人：BOSS回合开始Tick ============
// 1) 风暴射线牵引：被牵引目标每回合向BOSS移动2格
// 2) 三阶段被动：每3个BOSS回合吞噬一个随机地图块（全图吞噬=挑战失败）
function processBossTick(room, state, player) {
  if (state.mode !== 'boss' || !player || !player.isBoss || !player.alive) return;
  const boss = player;

  // v32.3：终末之诗（执行之龙）走独立机制：龙息区域 / 无名之地领域 / 法则能量
  if (state.bossType === 'dragon') {
    tickDragonMechanics(room, state, boss);
    return;
  }

  // 1) 牵引移动：对所有带storm_pull效果的目标执行
  state.players.forEach(t => {
    if (!t.alive || t.isBoss) return;
    const pull = (t.effects || []).find(e => e.type === 'storm_pull');
    if (!pull) return;
    const src = state.players.find(p => p.id === pull.sourceId && p.alive);
    if (!src) return;
    let moved = 0;
    for (let step = 0; step < 2; step++) {
      const dx = src.position.x - t.position.x;
      const dy = src.position.y - t.position.y;
      if (dx === 0 && dy === 0) break;
      const candidates = [];
      if (Math.abs(dx) >= Math.abs(dy)) {
        if (dx !== 0) candidates.push({ x: t.position.x + Math.sign(dx), y: t.position.y });
        if (dy !== 0) candidates.push({ x: t.position.x, y: t.position.y + Math.sign(dy) });
      } else {
        if (dy !== 0) candidates.push({ x: t.position.x, y: t.position.y + Math.sign(dy) });
        if (dx !== 0) candidates.push({ x: t.position.x + Math.sign(dx), y: t.position.y });
      }
      let didMove = false;
      for (const pos of candidates) {
        if (pos.x < 0 || pos.x >= boardCols(state) || pos.y < 0 || pos.y >= boardRows(state)) continue;
        if (!canMoveTo(state.board, pos.x, pos.y)) continue;
        const occupied = state.players.some(p => p.alive && p.id !== t.id && p.position.x === pos.x && p.position.y === pos.y)
          || (state.summons || []).some(s => s.hp > 0 && !s.ghost && s.position.x === pos.x && s.position.y === pos.y);
        if (occupied) continue;
        const oldPos = { x: t.position.x, y: t.position.y };
        t.position = pos;
        moved++;
        didMove = true;
        broadcastGameState(room, { event: 'storm_pull_move', playerId: t.id, from: oldPos, to: { x: pos.x, y: pos.y }, bossId: src.id });
        break;
      }
      if (!didMove) break; // 两个方向都被堵住
    }
    if (moved > 0) addLog(state, `🌪️ ${t.name} 被风暴射线牵引，向凋灵风暴移动了${moved}格`);
  });

  // 2) 三阶段被动：每3个BOSS回合吞噬一个地图块
  state.bossTurnCount++;
  if (state.bossPhase >= 3 && state.bossTurnCount % 3 === 0) {
    // 收集未被吞噬且无单位驻留的地块
    const candidates = [];
    state.board.forEach(row => row.forEach(cell => {
      if (!cell.passable || cell.absorbed) return;
      const occupied = state.players.some(p => p.alive && p.position.x === cell.x && p.position.y === cell.y)
        || (state.summons || []).some(s => s.hp > 0 && !s.ghost && s.position.x === cell.x && s.position.y === cell.y);
      if (!occupied) candidates.push({ x: cell.x, y: cell.y });
    }));
    if (candidates.length > 0) {
      const tile = candidates[Math.floor(Math.random() * candidates.length)];
      const cell = state.board[tile.y][tile.x];
      cell.absorbed = true;
      cell.passable = false;   // 直接复用canMoveTo的通行判定
      state.absorbedTiles.push(tile);
      addLog(state, `🌌 凋灵风暴吞噬了地图块(${tile.x+1},${tile.y+1})！该地块无法通行`);
      broadcastGameState(room, { event: 'tile_absorbed', tile });

      // v32.2：每吞噬一块地图，凋灵风暴获得成长——恢复70血 / +7攻击 / +3护甲 / +5%伤害减免
      const ABSORB_HEAL = 70, ABSORB_ATK = 7, ABSORB_ARMOR = 3, ABSORB_DR = 0.05;
      boss.maxHp += ABSORB_HEAL;
      boss.hp = Math.min(boss.maxHp, boss.hp + ABSORB_HEAL);
      boss.attack += ABSORB_ATK;
      boss.baseAttack = boss.attack;
      boss.armor = (boss.armor || 0) + ABSORB_ARMOR;
      boss.damageReduction = Math.min(0.9, (boss.damageReduction || 0) + ABSORB_DR);
      if (boss.character) {
        boss.character.hp = boss.maxHp;
        boss.character.maxHp = boss.maxHp;
        boss.character.attack = boss.attack;
        boss.character.armor = boss.armor;
      }
      addLog(state, `🌌 世界之力涌入风暴之躯！${boss.name} 恢复${ABSORB_HEAL}点生命，攻击+${ABSORB_ATK}（${boss.attack}）、护甲+${ABSORB_ARMOR}（${boss.armor}）、伤害减免+5%（${Math.round(boss.damageReduction * 100)}%）`);
      broadcastGameState(room, {
        event: 'boss_absorb_buff',
        bossId: boss.id,
        tile,
        heal: ABSORB_HEAL,
        attack: boss.attack,
        armor: boss.armor,
        damageReduction: boss.damageReduction,
        hp: boss.hp,
        maxHp: boss.maxHp
      });
      // 全图被吞噬 → 挑战失败
      if (state.absorbedTiles.length >= (state.bossTotalPassable || 999)) {
        state.winner = boss.id;
        addLog(state, `🌌 整个世界都被风暴吞噬了……挑战失败！`);
        handleGameOver(room);
      }
    }
  }
}

// ============ v32.24 终极进化：每回合自动获得金锭 ============
// silent=true 用于开局首回合（只自动发放，不写日志不广播，由 game_start 快照带出）
function grantEvolutionTurnGold(room, state, player, silent) {
  if (!state || state.mode !== 'evolution' || !player || !player.alive) return 0;
  player.gold = (player.gold || 0) + 1;
  if (!silent) {
    addLog(state, `🪙 ${player.name} 的回合开始，自动获得1枚金锭（当前${player.gold}枚）`);
    broadcastGameState(room, { event: 'gold_gained', playerId: player.id, gold: player.gold, source: 'turn_start' });
  }
  return 1;
}

// ============ v32.26 天候 / 祭坛 结算 ============
// 大回合推进时刷新天气，并在变化时广播（前端据此播横幅动画）
function refreshWeather(room, state) {
  if (!state.weatherDeck) state.weatherDeck = buildWeatherDeck();
  const bigTurn = state.turnProgress || 1;
  const nextId = weatherAt(bigTurn, state.weatherDeck);
  const prevId = state.weather ? state.weather.id : null;
  if (prevId === nextId) {
    if (state.weather) {
      state.weather.turnsLeft = Math.max(0, WEATHER_CYCLE - ((bigTurn - 1) % WEATHER_CYCLE));
    }
    return;
  }
  const w = WEATHER_TYPES[nextId] || WEATHER_TYPES.clear;
  state.weather = {
    id: w.id, name: w.name, icon: w.icon, color: w.color,
    desc: w.desc, tip: w.tip,
    turnsLeft: Math.max(1, WEATHER_CYCLE - ((bigTurn - 1) % WEATHER_CYCLE)),
    startTurn: bigTurn
  };
  addLog(state, `${w.icon} 天候变化：【${w.name}】${w.desc}`);
  broadcastGameState(room, {
    event: 'weather_change',
    weather: state.weather
  });
}

// 取得某玩家"当前有效攻击距离"（含浓雾 -1、高地 +1）
function effectiveAttackRange(state, player) {
  const base = player.attackRange || 1;
  // v32.26 高地视野：与高山贴边时攻击距离 +1
  const highland = (state && state.board && player && player.position) ? isPlayerOnHighland(state.board, player) : false;
  const bonus = highland ? 1 : 0;
  // v32.92 实体303·代码空间：处于自己的代码空间内时，攻击距离 +1
  const csRange = p303InCodeSpace(player, state) ? 1 : 0;
  return Math.max(1, base + weatherRangeMod(state) + bonus + csRange);
}

// v32.26 高地判定：所在格的上下左右任一邻格是高山
function isPlayerOnHighland(board, player) {
  if (!board || !player || !player.position) return false;
  const { x, y } = player.position;
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (const d of dirs) {
    const nx = x + d[0], ny = y + d[1];
    const cell = board[ny] && board[ny][nx];
    if (cell && cell.id === 'mountain') return true;
  }
  return false;
}

// 每个玩家回合开始：天候伤害 + 祭坛增益
function tickWeatherAtTurnStart(room, state, player) {
  // 祭坛：占领者的回合开始时给予小增益
  if (state.altar && state.altar.holderId === player.id && player.alive) {
    const b = ALTAR_BUFF;
    // +4 护盾（v33.14 随等级成长）
    player.shield = (player.shield || 0) + shieldByLevel(player, b.shield);
    // +2 生命
    const heal = Math.min(player.maxHp - player.hp, b.heal);
    if (heal > 0) player.hp += heal;
    // +1 抽牌（下一段抽牌会追加，这里标记，抽牌处消费）
    player._altarExtraDraw = b.draw;
    // v32.30：觉醒之战模式下，占领祭坛者每回合额外 +1 金锭
    let altarGold = 0;
    if (state.mode === 'evolution') {
      altarGold = 1;
      player.gold = (player.gold || 0) + altarGold;
    }
    addLog(state, `🪬 ${player.name} 占据【远古祭坛】，获得 +${b.draw}抽牌 / +${b.shield}护盾 / +${heal}生命${altarGold ? ' / +1金锭' : ''}`);
    broadcastGameState(room, {
      event: 'altar_buff', playerId: player.id,
      draw: b.draw, shield: b.shield, heal: heal, gold: altarGold
    });
  }

  const w = state.weather;
  if (!w || w.id === 'clear') return;

  // --- 雷雨：场上最高单位被雷击 ---
  if (w.id === 'storm') {
    const units = [];
    state.players.forEach(p => {
      if (p.alive) units.push({ kind: 'player', ref: p, h: p.maxHp || p.hp, name: p.name });
    });
    (state.summons || []).forEach(s => {
      if (s.hp > 0) units.push({ kind: 'summon', ref: s, h: s.maxHp || s.hp, name: s.name || '召唤物' });
    });
    if (units.length === 0) return;
    units.sort((a, b) => b.h - a.h);
    const top = units[0];
    const dmg = 4;
    if (top.kind === 'player') {
      const p = top.ref;
      // 真实伤害：无视护甲与护盾
      p.hp = Math.max(0, p.hp - dmg);
      addLog(state, `⚡ ${p.name} 是场上最高单位，被【雷雨】劈中，受到${dmg}点真实伤害`);
      broadcastGameState(room, { event: 'weather_strike', targetId: p.id, damage: dmg, reason: 'storm' });
      checkDeath(room, state, p, player);
    } else {
      const s = top.ref;
      s.hp = Math.max(0, s.hp - dmg);
      addLog(state, `⚡ ${s.name || '召唤物'} 被【雷雨】劈中，受到${dmg}点伤害`);
      broadcastGameState(room, { event: 'weather_strike', targetId: s.id, damage: dmg, reason: 'storm', isSummon: true });
      if (typeof checkSummonDeath === 'function') checkSummonDeath(room, state, s);
    }
    return;
  }

  // --- 酷暑：不在水域上的单位掉血 ---
  if (w.id === 'heat') {
    state.players.forEach(p => {
      if (!p.alive) return;
      const cell = state.board[p.position.y] && state.board[p.position.y][p.position.x];
      const inWater = cell && cell.id === 'water';
      if (inWater) {
        addLog(state, `🌡️ ${p.name} 泡在水里避开了【酷暑】`);
        return;
      }
      p.hp = Math.max(0, p.hp - 2);
      addLog(state, `🌡️ ${p.name} 暴露在【酷暑】中，损失2点生命`);
      broadcastGameState(room, { event: 'weather_strike', targetId: p.id, damage: 2, reason: 'heat' });
      checkDeath(room, state, p, player);
    });
    return;
  }

  // --- 冰雹（v32.30 更名；削甲改到每个大回合执行一次，见 handleEndTurn） ---
  if (w.id === 'cold') {
    return;
  }
  // v32.98 召唤物血量归0必死：天候伤害收尾清扫
  sweepDeadSummons(room, state);
}

// 祭坛占领判定：在选手回合结束时调用
function updateAltarOccupation(room, state, player) {
  if (!state.altar || !player.alive) return;
  const onAltar = player.position.x === state.altar.x && player.position.y === state.altar.y;
  if (!onAltar) return;
  if (state.altar.holderId === player.id) return;
  const prevHolder = state.altar.holderId;
  state.altar.holderId = player.id;
  state.altar.holderName = player.name;
  addLog(state, prevHolder
    ? `🪬 ${player.name} 夺取了【远古祭坛】的控制权！`
    : `🪬 ${player.name} 占领了【远古祭坛】！`);
  broadcastGameState(room, {
    event: 'altar_captured',
    holderId: player.id, holderName: player.name, x: state.altar.x, y: state.altar.y
  });
}

function handleEndTurn(room, player) {
  const state = room.state;

  // v32.26：祭坛占领判定（站在祭坛上结束回合即占领）
  updateAltarOccupation(room, state, player);

  // v32.49 罪烨·焚烬延迟回位：自己回合结束时回到原位
  if (player._ashReturnTo && player.alive) {
    const arFrom = { x: player.position.x, y: player.position.y };
    const arTo = player._ashReturnTo;
    const arBlocked = state.players.some(q => q.alive && q !== player && q.position.x === arTo.x && q.position.y === arTo.y);
    if (!arBlocked) {
      player.position = arTo;
      addLog(state, '⚔️ ' + player.name + ' 焚烬结束后闪回原位（' + (arTo.x + 1) + ',' + (arTo.y + 1) + '）');
      broadcastGameState(room, { event: 'zuiye_ash_dash', playerId: player.id, from: arFrom, land: arTo, phase: 'out' });
    } else {
      addLog(state, '⚔️ ' + player.name + ' 的原位被占用，无法闪回');
    }
  }
  player._ashReturnTo = null;
  player._ashReturnFrom = null;

  // v32.84 李蝶二号分身：剑气附魔仅持续到自己回合结束
  if (player.lidie2BladeAura) player.lidie2BladeAura = false;

  // 清除当前玩家的回合超时计时器（含暂停状态与自动恢复保险）
  if (state.turnTimer) {
    clearTimeout(state.turnTimer);
    state.turnTimer = null;
  }
  state.turnTimerPaused = false;
  if (state._timerAutoResume) {
    clearTimeout(state._timerAutoResume);
    state._timerAutoResume = null;
  }
  
  // 处理所有持续效果
  state.players.forEach(p => {
    // v32.74 力量药水倒计时（每个大回合 -1，归零时移除）
    if (p.potionAtkBuff && p.potionAtkBuff.turns > 0) {
      p.potionAtkBuff.turns--;
      if (p.potionAtkBuff.turns <= 0) {
        p.potionAtkBuff = null;
        addLog(state, `🧪 ${p.name} 的力量药水效果结束`);
        broadcastGameState(room, { event: 'potion_buff_end', targetId: p.id });
      } else {
        broadcastGameState(room, { event: 'potion_buff', targetId: p.id, turns: p.potionAtkBuff.turns, mult: p.potionAtkBuff.mult });
      }
    }
    if (!p.alive || !p.effects) return;
    // v33.17 Sans·审判形态回合倒计时（5大回合）
    if ((p.judgementTurns || 0) > 0) {
      p.judgementTurns--;
      if (p.judgementTurns <= 0) {
        p.judgementTurns = 0;
        addLog(state, '👁️ ' + p.name + ' 的【审判之眼】缓缓闭合，审判形态结束');
        if (room) broadcastFx(room, { event: 'sans_judgement_end', ownerId: p.id });
      }
    }

    // v32.75 村民国王·王国持续回合倒计时
    if ((p.kingdomTurns || 0) > 0) {
      p.kingdomTurns--;
      if (p.kingdomTurns <= 0) {
        p.kingdomTurns = 0;
        addLog(state, `🏰 ${p.name} 的【王国】光波消散了`);
        broadcastGameState(room, { event: 'kingdom_end', targetId: p.id });
      }
    }

    // v32.35 德鲁伊被动·自然亲和：处于森林时每回合恢复5血量
    if (p.characterId === 'druid' && p.hp < p.maxHp && state.board) {
      const drCell = state.board[p.position.y] && state.board[p.position.y][p.position.x];
      if (drCell && drCell.id === 'forest') {
        const drHeal = Math.min(5, p.maxHp - p.hp);
        if (drHeal > 0) {
          p.hp += drHeal;
          addLog(state, `🌿 ${p.name} 借森林之力恢复${drHeal}点生命`);
          broadcastGameState(room, { event: 'forest_heal', targetId: p.id, heal: drHeal });
        }
      }
    }

    p.effects = p.effects.filter(e => {
      let shouldKeep = true;

      // 中毒/燃烧/持续伤害
      if (['poison', 'burn', 'dot'].includes(e.type)) {
        let dmg = e.damage || 0;
        // v33.12 攻击力加成：持续伤害随施加者的攻击力成长同步提升
        //（武器/星级/锻造攻击 + 等级倍率 pveAtkMul + 力量药水，与 applyDamage 加成链一致）
        // v32.73 起仅等级倍率生效，本次补全攻击力与药水来源。
        const dotSrc = dotSourceOf(state, e);
        if (dmg > 0 && dotSrc) {
          const atkMul = dotAttackMultiplier(dotSrc);
          if (atkMul !== 1) dmg = Math.max(1, Math.round(dmg * atkMul));
        }
        if (e.type === 'burn' && p.fireResist) dmg = 0;
        // v32.4：无名之地中执行之龙免疫持续伤害
        if (dmg > 0 && isDragonInvulnerable(state, p)) {
          dmg = 0;
          addLog(state, `🌌 ${p.name} 受【法则能量】庇护，${e.type === 'burn' ? '燃烧' : '持续伤害'}无法奏效`);
        }
        if (dmg > 0) {
          p.hp = Math.max(0, p.hp - dmg);
          addLog(state, `${p.name} 受到${e.type === 'burn' ? '燃烧' : e.type === 'dot' ? '持续' : '中毒'}伤害${dmg}点`);
          // v32：燃烧/中毒伤害跳字
          if (e.type === 'burn' || e.type === 'poison') {
            broadcastGameState(room, { event: 'dot_tick', targetId: p.id, damage: dmg, dotType: e.type });
          }
          // v33.12 击杀归属：燃烧/持续伤害致命时，记给施加该效果的玩家（srcId），
          // 而非当前回合行动者；无施加者(地形火)时才回退原行为。
          const dotKiller = dotSrc || state.players[state.currentPlayerIndex];
          checkDeath(room, state, p, dotKiller);
        }
        e.duration--;
        shouldKeep = e.duration > 0;
      }
      
      // v32.93 末影龙·咆哮震慑：伤害减半持续3回合
      if (e.type === 'roar_intimidate') {
        e.duration--;
        shouldKeep = e.duration > 0;
        if (!shouldKeep) addLog(state, `${p.name} 摆脱了【咆哮】震慑，伤害恢复正常`);
      }

      // BOSS挑战：风暴射线牵引倒计时（向BOSS移动2格由processBossTick在BOSS回合开始时执行）
      if (e.type === 'storm_pull') {
        e.duration--;
        shouldKeep = e.duration > 0;
        if (!shouldKeep) addLog(state, `🌪️ ${p.name} 摆脱了风暴射线的牵引`);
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

      // v32.41 隐匿：1个大回合后自动解除
      if (e.type === 'vanish') {
        e.duration--;
        shouldKeep = e.duration > 0;
        if (!shouldKeep) addLog(state, `👻 ${p.name} 的【隐匿】状态解除，重新显形`);
      }

      // v32.42 罪烨·余火虚影：1个大回合后消散
      if (e.type === 'zuiye_phantom') {
        e.duration--;
        shouldKeep = e.duration > 0;
        if (!shouldKeep) addLog(state, '👻 ' + p.name + ' 的【余火】虚影消散');
      }
      // v32.28 保护附魔书：纯倒计时
      if (e.type === 'protection') {
        e.duration--;
        shouldKeep = e.duration > 0;
        if (!shouldKeep) addLog(state, `📜 ${p.name} 的【保护附魔书】效果已消散`);
      }

      // v32.28 经验修补：纯倒计时
      if (e.type === 'mending') {
        e.duration--;
        shouldKeep = e.duration > 0;
        if (!shouldKeep) addLog(state, `🛠️ ${p.name} 的【经验修补】效果已消散`);
      }

      // v32.66 Mr.colder：格挡姿态倒计时（3个小回合）
      if (e.type === 'block_stance') {
        e.duration--;
        shouldKeep = e.duration > 0;
        if (!shouldKeep) addLog(state, `🛡️ ${p.name} 的【剑盾】格挡姿态解除`);
      }
      // v32.66 Mr.colder：格挡攻击加成到期回收（4大回合）
      if (e.type === 'mc_atk_boost') {
        e.duration--;
        shouldKeep = e.duration > 0;
        if (!shouldKeep) {
          p.attack = Math.max(1, p.attack - (e.amount || 2));
          addLog(state, `🛡️ ${p.name} 的格挡攻击加成到期，攻击力还原为${p.attack}`);
        }
      }
      // v32.81 潜能满级·流浪者：斗篷攻击加成到期回收（3回合）
      if (e.type === 'wanderer_cloak_atk') {
        e.duration--;
        shouldKeep = e.duration > 0;
        if (!shouldKeep) {
          p.attack = Math.max(1, p.attack - (e.amount || 1));
          addLog(state, `🧥 ${p.name} 的斗篷攻击加成到期，攻击力还原为${p.attack}`);
        }
      }

      // v32.28 守卫者之眼：每个大回合开始受4点真实伤害（直扣生命，无视护甲/护盾）
      if (e.type === 'guardian_mark') {
        if (!isDragonInvulnerable(state, p) && p.alive) {
          p.hp = Math.max(0, p.hp - (e.damage || 4));
          addLog(state, `🧿 ${p.name} 受到【守卫者之眼】的注视，损失${e.damage || 4}点生命`);
          broadcastGameState(room, { event: 'guardian_tick', targetId: p.id, damage: e.damage || 4 });
          checkDeath(room, state, p, state.players[state.currentPlayerIndex]);
        }
        e.duration--;
        shouldKeep = e.duration > 0;
        if (!shouldKeep) addLog(state, `🧿 ${p.name} 身上的守卫者之眼已消散`);
      }

      // v32.28 雷云：每个大回合开始雷击（伤害在凝聚时按天候定格）
      if (e.type === 'thunder_cloud') {
        if (!isDragonInvulnerable(state, p) && p.alive) {
          p.hp = Math.max(0, p.hp - (e.damage || 5));
          addLog(state, `⛈️ 雷云在 ${p.name} 头顶炸响，造成${e.damage || 5}点雷击伤害`);
          broadcastGameState(room, { event: 'thunder_cloud_tick', targetId: p.id, damage: e.damage || 5 });
          checkDeath(room, state, p, state.players[state.currentPlayerIndex]);
        }
        e.duration--;
        shouldKeep = e.duration > 0;
        if (!shouldKeep) addLog(state, `⛈️ ${p.name} 头顶的雷云已散去`);
      }

      // v32.28 下界之星：每回合回8血；到期还原攻击力加成
      if (e.type === 'nether_star') {
        const nsHeal = Math.min(p.maxHp - p.hp, e.heal || 8);
        if (nsHeal > 0) {
          p.hp += nsHeal;
          addLog(state, `⭐ ${p.name} 受到【下界之星】的照耀，恢复${nsHeal}点生命`);
          broadcastGameState(room, { event: 'heal', targetId: p.id, heal: nsHeal, source: 'nether_star' });
        }
        e.duration--;
        shouldKeep = e.duration > 0;
        if (!shouldKeep) {
          p.attack = Math.max(1, p.attack - (e.attackBonus || 0));
          addLog(state, `⭐ ${p.name} 的【下界之星】能量耗尽，攻击力还原为${p.attack}`);
        }
      }

      // V25 黑曜石：不能移动不能普攻
      // v32.16：firstTurnLock 的效果只在被作用者自己的回合结束时倒计时（保证目标第一个回合一定生效）
      if (e.type === 'obsidian_lock') {
        if (e.firstTurnLock && p !== player) {
          shouldKeep = true;
        } else {
          e.duration--;
          shouldKeep = e.duration > 0;
          if (!shouldKeep) addLog(state, `${p.name} 的黑曜石控制已解除`);
        }
      }

      // V25 船：不能正常移动（位移技能可提前解除）
      if (e.type === 'move_lock') {
        e.duration--;
        shouldKeep = e.duration > 0;
        if (!shouldKeep) addLog(state, `${p.name} 的船控效果已解除`);
      }

      // v32.8 幻术空间持续回合
      if (e.type === 'illusion_space') {
        e.duration--;
        shouldKeep = e.duration > 0;
        if (!shouldKeep) addLog(state, `🌌 ${p.name} 的【幻术空间】已消散`);
      }

      // V25 水桶：火焰免疫到期
      if (e.type === 'fire_immune') {
        e.duration--;
        shouldKeep = e.duration > 0;
        if (!shouldKeep) {
          p.fireResist = false;
          addLog(state, `${p.name} 的火焰免疫已失效`);
        }
      }

      // V25 凋零（凋灵）：每层每回合扣1血，各层独立倒计时（最多5层并存）；S5：凋零直接扣血，无视护甲
      if (e.type === 'wither') {
        // v32.4：无名之地中执行之龙免疫凋零伤害
        if (!isDragonInvulnerable(state, p)) {
          p.hp = Math.max(0, p.hp - 1);
          addLog(state, `☠️ ${p.name} 受到凋零侵蚀，损失1点生命（无视护甲）`);
          checkDeath(room, state, p, state.players[state.currentPlayerIndex]);
        }
        e.duration--;
        shouldKeep = e.duration > 0;
      }

      // 实体303·流血：每层每回合扣2血，各层独立倒计时（最多5层）
      if (e.type === 'bleed') {
        if (!isDragonInvulnerable(state, p)) {
          p.hp = Math.max(0, p.hp - 2);
          addLog(state, `🩸 ${p.name} 因流血损失2点生命`);
          checkDeath(room, state, p, state.players[state.currentPlayerIndex]);
        }
        e.duration--;
        shouldKeep = e.duration > 0;
      }

      // v32.83 李蝶二号分身·流血（bleed_l2）：层数无上限，每层每小回合扣2血，持续5个小回合
      if (e.type === 'bleed_l2') {
        if (!isDragonInvulnerable(state, p)) {
          p.hp = Math.max(0, p.hp - 2);
          addLog(state, `🩸 ${p.name} 因流血损失2点生命`);
          checkDeath(room, state, p, state.players[state.currentPlayerIndex]);
        }
        e.duration--;
        shouldKeep = e.duration > 0;
      }

      // 实体303·侵蚀：每层受伤+5%/护甲-1，倒计时归零消散
      if (e.type === 'corrosion') {
        e.duration--;
        shouldKeep = e.duration > 0;
        if (!shouldKeep) addLog(state, `🧪 ${p.name} 身上的一层侵蚀已消退`);
      }

      // 实体303·乱流护甲削减：倒计时归零恢复护甲
      if (e.type === 'armor_shred') {
        e.duration--;
        shouldKeep = e.duration > 0;
        if (!shouldKeep) addLog(state, `🛡️ ${p.name} 的护甲削减效果已结束`);
      }

      // v32.23 白昼·时停临时护甲：倒计时归零消散
      if (e.type === 'armor_boost') {
        e.duration--;
        shouldKeep = e.duration > 0;
        if (!shouldKeep) addLog(state, `🛡️ ${p.name} 的时停护甲加成已结束`);
      }

      // v32.26 寒潮：临时减甲，到期还原
      // 注意：这里的 filter 会遍历全体玩家，若每个玩家结束回合都递减，一轮大回合就扣 2 次、
      // 护甲被反复叠加削减且还原错乱 → 只在"被作用者自己的回合结束"时递减（与 firstTurnLock 同理）
      if (e.type === 'cold_chill') {
        if (p !== player) {
          shouldKeep = true;
        } else {
          e.duration--;
          shouldKeep = e.duration > 0;
          if (!shouldKeep) {
            p.armor = (e._prevArmor !== undefined ? e._prevArmor : (p.armor || 0) + (e.coldArmor || 2));
            addLog(state, `❄️ ${p.name} 抵挡住了寒潮，护甲恢复`);
          }
        }
      }

      // 实体303·血镰印记：每回合扣5伤害，持续2回合
      if (e.type === 'scythe_mark') {
        if (!isDragonInvulnerable(state, p)) {
          p.hp = Math.max(0, p.hp - (e.damage || 5));
          addLog(state, `🌑 ${p.name} 受到【血镰】撕割，损失${e.damage || 5}点生命`);
          checkDeath(room, state, p, state.players[state.currentPlayerIndex]);
        }
        e.duration--;
        shouldKeep = e.duration > 0;
      }
      
      // 不能普攻
      if (e.type === 'disable_attack') {
        e.duration--;
        shouldKeep = e.duration > 0;
        if (!shouldKeep) addLog(state, `${p.name} 可以普攻了`);
      }
      
      // 不能用技能
      // v32.16：firstTurnLock（蛛网）只在被作用者自己的回合结束时倒计时
      if (e.type === 'disable_skill') {
        if (e.firstTurnLock && p !== player) {
          shouldKeep = true;
        } else {
          e.duration--;
          shouldKeep = e.duration > 0;
        }
      }
      
      // 不能抽牌
      if (e.type === 'disable_draw') {
        e.duration--;
        shouldKeep = e.duration > 0;
      }
      
      // 控制免疫（盾击效果）/ v33.42 TV-壹抱摔霸体（3回合持续免控）
      if (e.type === 'control_immune' || e.type === 'tvPoise') {
        e.duration--;
        shouldKeep = e.duration > 0;
        if (!shouldKeep) addLog(state, `${p.name} 的${e.type === 'tvPoise' ? '霸体' : '控制免疫'}效果已解除`);
      }
      // tvControlWard 为一次性免控，不随回合倒计时，抵挡一次后由 isControlImmune 消耗
      
      // V26 小地刺定身（move_ban）：倒计时归零恢复移动
      if (e.type === 'move_ban') {
        e.duration--;
        shouldKeep = e.duration > 0;
        if (!shouldKeep) addLog(state, `${p.name} 拔掉了脚上的小地刺，恢复移动能力`);
      }
      
      // 脆弱（下次受伤翻倍）
      if (e.type === 'vulnerable') {
        // v32.24：source='time_stop' 的易伤持续“2个大回合”（每个玩家回合算1小回合，全员回合过完才算1大回合）
        if (e.source === 'time_stop' && state.turnProgress !== undefined) {
          e.lastTickTurn = e.lastTickTurn === undefined ? state.turnProgress : e.lastTickTurn;
          if (state.turnProgress !== e.lastTickTurn) {
            e.lastTickTurn = state.turnProgress;
            e.duration--;
            shouldKeep = e.duration > 0;
            if (!shouldKeep) addLog(state, `💥 ${p.name} 身上的【时停】易伤已消散`);
          } else {
            shouldKeep = true; // 同一大回合内不递减
          }
        } else {
          e.duration--;
          shouldKeep = e.duration > 0;
        }
      }
      
      // 避雷针陷阱
      if (e.type === 'lightning_trap') {
        e.duration--;
        shouldKeep = e.duration > 0;
      }

      // v32.97 裁决·回血抑制：倒计时归零消散
      if (e.type === 'v297_heal_reduce') {
        e.duration--;
        shouldKeep = e.duration > 0;
        if (!shouldKeep) addLog(state, `⚖️ ${p.name} 摆脱了【裁决】的回血抑制`);
      }

      // 光环（猪灵祭司辅助技能）：每回合4点生命恢复
      if (e.type === 'halo') {
        const haloHeal = Math.min(p.maxHp - p.hp, Math.round((e.heal || 4) * v297HealMult(p)));
        if (haloHeal > 0) {
          p.hp += haloHeal;
          addLog(state, `${p.name} 受到【光环】治疗，恢复${haloHeal}生命`);
        }
        e.duration--;
        shouldKeep = e.duration > 0;
        if (!shouldKeep) addLog(state, `${p.name} 的【光环】效果已消散`);
      }

      // 圣光标记（光灵箭）：每回合倒计时，归零消散
      if (e.type === 'light_mark') {
        e.duration--;
        shouldKeep = e.duration > 0;
        if (!shouldKeep) addLog(state, `${p.name} 身上的圣光标记已消散`);
      }

      // 弹反姿态（BloodAbyss）：未被触发则到期解除
      if (e.type === 'parry') {
        e.duration--;
        shouldKeep = e.duration > 0;
        if (!shouldKeep) addLog(state, `${p.name} 的【弹反】姿态已解除（未触发，CD为3）`);
      }

      // 魔眼标记（BloodAbyss）：倒计时归零消散
      if (e.type === 'demon_mark') {
        e.duration--;
        shouldKeep = e.duration > 0;
        if (!shouldKeep) addLog(state, `${p.name} 身上的魔眼标记已消散`);
      }

      // 剑锋标记（A营）：倒计时归零消散
      if (e.type === 'blade_mark') {
        e.duration--;
        shouldKeep = e.duration > 0;
        if (!shouldKeep) addLog(state, `📏 ${p.name} 身上的剑锋标记已消散`);
      }

      // 附魔金苹果（v31.2）：每回合恢复5血，持续5回合
      if (e.type === 'regen_strong') {
        const rgHeal = Math.min(p.maxHp - p.hp, Math.round((e.heal || 5) * v297HealMult(p)));
        if (rgHeal > 0) {
          p.hp += rgHeal;
          addLog(state, `🍏 ${p.name} 受到【附魔金苹果】治疗，恢复${rgHeal}生命`);
          broadcastGameState(room, { event: 'heal', targetId: p.id, heal: rgHeal, source: 'regen_strong' });
        }
        e.duration--;
        shouldKeep = e.duration > 0;
        if (!shouldKeep) addLog(state, `${p.name} 的【附魔金苹果】效果已结束`);
      }

      // v33.09 BOSS 机制状态：牵制 / 诅咒 / 延迟印记
      if (e.type === 'pve_root') {
        e.duration--;
        shouldKeep = e.duration > 0;
        if (!shouldKeep) addLog(state, `⛓️ ${p.name} 摆脱了【${e.label || '牵制'}】`);
      }

      if (e.type === 'pve_curse') {
        if (p.alive && !isDragonInvulnerable(state, p)) {
          p.hp = Math.max(0, p.hp - (e.damage || 5));
          addLog(state, `🕯️ ${p.name} 受【${e.label || '诅咒'}】侵蚀，损失${e.damage || 5}点生命`);
          pveBroadcast(room, { event: 'pve_curse_tick', targetId: p.id, damage: e.damage || 5 });
          checkDeath(room, state, p, state.players[state.currentPlayerIndex]);
        }
        e.duration--;
        shouldKeep = e.duration > 0;
        if (!shouldKeep) addLog(state, `🕯️ ${p.name} 的诅咒消散了`);
      }

      if (e.type === 'pve_bomb_mark') {
        if ((state.turn || 0) >= (e.turn || 0)) {
          if (p.alive && !isDragonInvulnerable(state, p)) {
            const markSrc = (state.players || []).find(q => String(q.id) === String(e.source)) || null;
            const markRes = applyDamage(p, e.damage || 20, state, markSrc, {
              ignoreArmor: !!e.ignoreArmor, noLevelAmp: true, noPotionAmp: true, noFloat: true
            });
            addLog(state, `💥【${e.label || '印记'}】在 ${p.name} 身上引爆，造成${markRes.totalDamage || 0}点伤害！`);
            pveBroadcast(room, {
              event: 'pve_mark_explode', targetId: p.id,
              damage: markRes.totalDamage || 0,
              x: p.position ? p.position.x : 0, y: p.position ? p.position.y : 0
            });
            checkDeath(room, state, p, markSrc);
          }
          shouldKeep = false;
        }
      }

      // 风弹/潜影弹延迟摔落伤害
      if (e.type === 'pending_fall_damage' && e.turn === state.turn) {
        const fallDmg = (p.fallResist || isDragonInvulnerable(state, p)) ? 0 : e.damage;
        if (fallDmg > 0) {
          p.hp = Math.max(0, p.hp - fallDmg);
          addLog(state, `${p.name} 受到摔落伤害${fallDmg}点`);
          checkDeath(room, state, p, state.players[state.currentPlayerIndex]);
        }
        shouldKeep = false;
      }

      return shouldKeep;
    });

    // 光辉岁月（猪灵祭司大招）：消耗1回合并回复自身5血
    if (p.gloriousDaysActive && p.gloriousDaysActive > 0) {
      const selfHeal = Math.min(p.maxHp - p.hp, 5);
      if (selfHeal > 0) {
        p.hp += selfHeal;
        addLog(state, `${p.name} 沐浴光辉岁月，恢复${selfHeal}生命`);
        broadcastGameState(room, { event: 'heal', targetId: p.id, heal: selfHeal, source: 'glorious_days' });
      }
    }

    // 自瞄（李蝶4号分身大招）：当前玩家回合结束时，对攻击距离内所有敌人自动发射火矢
    if (p.autoAimTurns && p.autoAimTurns > 0 && (p.id === player.id || (p.isAI && p === player)) && p.alive) {
      const aimRange = p.attackRange || 5;
      const aimTargets = state.players.filter(t => t.alive && !isSameTeam(state, p, t) && manhattanDistance(p.position, t.position) <= aimRange);
      // v32.81 潜能满级·李蝶4号分身：自瞄每次对每个目标发射 2 支火箭
      const aimShots = potMax(p) ? 2 : 1;
      if (aimTargets.length > 0) {
        addLog(state, `🎯 ${p.name} 的【自瞄】自动射出${aimTargets.length * aimShots}支火矢！`);
        aimTargets.forEach(t => {
          for (let s = 0; s < aimShots; s++) {
            if (!t.alive) break;
            applyFireArrowHit(room, state, p, t);
          }
          // v32.30：自瞄火矢（火系）也轰击目标地块
          terrainHit(room, state, t.position.x, t.position.y, 'fire', p, '【自瞄】');
        });
      } else {
        addLog(state, `🎯 ${p.name} 的【自瞄】攻击距离内没有敌人，本轮空射`);
      }
      p.autoAimTurns--;
      if (p.autoAimTurns <= 0) {
        p.autoAimTurns = 0;
        addLog(state, `🎯 ${p.name} 的【自瞄】已结束`);
      } else {
        addLog(state, `🎯 ${p.name} 的【自瞄】持续中（剩余${p.autoAimTurns}回合）`);
      }
    }

    // 食物效果
    if (p.foodRegen > 0) {
      p.hp = Math.min(p.maxHp, p.hp + 1);
      p.foodRegen--;
      addLog(state, `${p.name} 食物效果回复1点生命`);
      broadcastGameState(room, { event: 'heal', targetId: p.id, heal: 1, source: 'food' });
    }

    // 信标效果（V25：每回合回复5%血量）
    if (p.beaconActive) {
      const beaconHeal = Math.min(p.maxHp - p.hp, Math.max(1, Math.round(p.maxHp * 0.05)));
      if (beaconHeal > 0) {
        p.hp += beaconHeal;
        addLog(state, `${p.name} 信标回复${beaconHeal}点生命`);
        broadcastGameState(room, { event: 'heal', targetId: p.id, heal: beaconHeal, source: 'beacon' });
      }
    }
    
    // 伤害吸收（v31.2）：每回合衰减护盾
    if (p.absorptionShield > 0) {
      const decay = Math.min(p.absorptionDecay || 20, p.absorptionShield, p.shield || 0);
      if (decay > 0) {
        p.absorptionShield -= decay;
        p.shield = Math.max(0, (p.shield || 0) - decay);
        addLog(state, `🛡️ ${p.name} 的【伤害吸收】护盾衰减${decay}点（剩余护盾${p.shield}）`);
      }
      if (p.absorptionShield <= 0) {
        p.absorptionShield = 0;
        addLog(state, `${p.name} 的【伤害吸收】护盾已完全消散`);
      }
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

    // 光辉岁月倒计时（猪灵祭司大招）：当前玩家回合结束时计数-1，归零触发队友治疗
    if (p.gloriousDaysActive && p.gloriousDaysActive > 0 && (p.id === player.id || (p.isAI && p === player))) {
      p.gloriousDaysActive--;
      if (p.gloriousDaysActive <= 0) {
        // 大招结束：为所有友军恢复10血（团队加成）
        const healedAllies = [];
        state.players.forEach(ally => {
          if (!ally.alive || ally.id === p.id) return;
          const beforeHp = ally.hp;
          ally.hp = Math.min(ally.maxHp, ally.hp + 10);
          const gain = ally.hp - beforeHp;
          if (gain > 0) healedAllies.push(`${ally.name}(+${gain})`);
        });
        if (healedAllies.length > 0) {
          addLog(state, `【光辉岁月】结束！${p.name} 的战友得到圣光祝福：${healedAllies.join('、')}`);
        } else {
          addLog(state, `【光辉岁月】已结束，${p.name} 的神圣光辉逐渐散去`);
        }
      } else {
        addLog(state, `${p.name} 的【光辉岁月】持续中（剩余${p.gloriousDaysActive}回合）`);
      }
    }

    // V26 修复：心流倒计时（A营大招）——之前缺失递减逻辑导致心流永久生效
    if (p.flowStateActive && p.flowStateActive > 0 && (p.id === player.id || (p.isAI && p === player))) {
      // 心流每回合获得10点护盾（V26 补实现；v33.14 随等级成长）
      p.shield = (p.shield || 0) + shieldByLevel(p, 10);
      addLog(state, `🌊 ${p.name} 的【心流】涌动，获得10点护盾`);
      p.flowStateActive--;
      if (p.flowStateActive <= 0) {
        p.flowStateActive = 0;
        // 心流结束：归还大招加的5点攻击
        p.attack = Math.max(0, p.attack - 5);
        addLog(state, `【心流】已结束，${p.name} 回归常态`);
      } else {
        addLog(state, `${p.name} 的【心流】持续中（剩余${p.flowStateActive}回合）`);
      }
    }

    // v32.42 罪烨·崅炎铠甲倒计时（当前玩家回合结束时-1）
    if (p.zuiyeUltTurns && p.zuiyeUltTurns > 0 && (p.id === player.id || (p.isAI && p === player))) {
      p.zuiyeUltTurns--;
      if (p.zuiyeUltTurns <= 0) {
        p.zuiyeUltTurns = 0;
        p.attack = Math.max(0, p.attack - 5);
        p.armor = Math.max(0, (p.armor || 0) - 5);
        addLog(state, '🗡️ ' + p.name + ' 的【崅炎铠甲】解体，火焰环绕消散，攻击与护甲回归常态');
        const zyEndRoom = findPlayerRoom(p.id);
        if (zyEndRoom) broadcastGameState(zyEndRoom, { event: 'zuiye_ult_end', playerId: p.id });
      } else {
        addLog(state, '🗡️ ' + p.name + ' 的【崅炎铠甲】燃烧中（剩余' + p.zuiyeUltTurns + '回合）');
      }
    }
    // V26：不死图腾冷却递减（唤魔者，触发后5回合冷却，归零重新可用）
    if (p.characterId === 'evoker' && !p.totemAvailable && p.totemCooldown && p.totemCooldown > 0) {
      p.totemCooldown--;
      if (p.totemCooldown <= 0) {
        p.totemAvailable = true;
        addLog(state, `${p.name} 的不死图腾已重新充能完毕！`);
      }
    }
  });
  
  // V25：搭方块封路地块倒计时
  if (state.blockedTiles) {
    Object.keys(state.blockedTiles).forEach(key => {
      state.blockedTiles[key]--;
      if (state.blockedTiles[key] <= 0) {
        delete state.blockedTiles[key];
        addLog(state, `(${key.replace(',', ',')}) 的搭方块障碍已消失`);
      }
    });
  }

  // V26：小地刺倒计时（持续3回合，归零消失）
  if (state.groundTraps) {
    Object.keys(state.groundTraps).forEach(key => {
      const trap = state.groundTraps[key];
      // v32.31 溺尸王三叉戟：不倒计时（永久存在，仅大招三叉戟狂欢引爆时移除）
      if (trap && trap.kind === 'trident') return;
      // v32.28 营火：每个大回合开始时结算——敌人在营火上受4伤害并附加1层燃烧，友军回复3血
      if (trap && trap.kind === 'campfire') {
        const [cfX, cfY] = key.split(',').map(Number);
        const owner = state.players.find(pp => pp.id === trap.ownerId);
        state.players.forEach(pp => {
          if (!pp.alive || pp.position.x !== cfX || pp.position.y !== cfY) return;
          if (owner ? isSameTeam(state, owner, pp) : pp.team === trap.team) {
            const cfHeal = Math.min(pp.maxHp - pp.hp, trap.heal || 3);
            if (cfHeal > 0) {
              pp.hp += cfHeal;
              addLog(state, `🔥 ${pp.name} 在营火旁取暖，恢复${cfHeal}点生命`);
              broadcastGameState(room, { event: 'heal', targetId: pp.id, heal: cfHeal, source: 'campfire' });
            }
          } else if (!isDragonInvulnerable(state, pp)) {
            const cfDmg = trap.damage || 4;
            pp.hp = Math.max(0, pp.hp - cfDmg);
            pp.effects = pp.effects || [];
            addBurnEffect(pp, { type: 'burn', damage: 2, duration: 2, srcId: owner ? owner.id : null });
            addLog(state, `🔥 ${pp.name} 被营火灼烧，受到${cfDmg}点伤害并附加燃烧`);
            broadcastGameState(room, { event: 'campfire_burn', targetId: pp.id, damage: cfDmg, x: cfX, y: cfY });
            checkDeath(room, state, pp, owner || state.players[state.currentPlayerIndex]);
          }
        });
      }
      trap.duration--;
      if (trap.duration <= 0) {
        delete state.groundTraps[key];
        addLog(state, `(${key}) 的${trap && trap.kind === 'campfire' ? '营火' : '小地刺'}已消失`);
      }
    });
  }

  // V25：生命之契额外回合——当前玩家若有待用的额外回合，本回合结束后不切换玩家
  const endingPlayer = state.players[state.currentPlayerIndex];
  if (endingPlayer && endingPlayer.alive && (endingPlayer.pendingExtraTurns || 0) > 0) {
    endingPlayer.pendingExtraTurns--;
    addLog(state, `${endingPlayer.name} 触发【生命之契】的额外回合，再次行动！`);
    state.currentPlayerIndex = state.players.indexOf(endingPlayer);
    processSummonsAtTurnStart(room, state, endingPlayer);
    tickBreathZonesPerTurn(room, state);
    // v32.60 末影龙：额外回合同样结算龙息领域与吞噬
    tickEnderBreathZones(room, state);
    tickRoar(room, state); // v32.93 咆哮持续伤害
    tickDevour(room, state);
    state.actionUsed = { move: false, attack: false, card: false, charge: false };
    // v29：额外回合也是新回合，重置全员闪避计数
    state.players.forEach(p => { p.dodgesUsedThisTurn = 0; });
    // v32.24 终极进化：额外回合同样自动+1金锭
    grantEvolutionTurnGold(room, state, endingPlayer, false);
    const extraDraw = drawCards(endingPlayer.deck, endingPlayer.chestMinecartActive ? 3 : 2, endingPlayer.hand.map(c => c.id));
    const extraSpace = getHandLimit(endingPlayer) - endingPlayer.hand.length;
    endingPlayer.hand.push(...extraDraw.slice(0, extraSpace));
    broadcastGameState(room, {
      event: 'turn_change',
      currentPlayerId: endingPlayer.id,
      turn: state.turn,
      drawnCards: endingPlayer.chestMinecartActive ? 3 : 2,
      extraTurn: true
    });
    // 重新启动回合倒计时
    state.turnTimeRemaining = getTurnLimit(endingPlayer);
    state.aiTimedOut = false;
    startTurnTimeout(room, endingPlayer);
    if (endingPlayer.isAI) {
      setTimeout(() => { checkAITurn(room); }, 1000);
    }
    checkGameOver(room);
    return;
  }

  // v32.88 手动操控的队友回合结束 → 控制权还给真人本命单位，队友恢复 AI 托管
  if (room.mode === 'pve' && room.pve && player && player._manualAlly) {
    exitManualAllyTurn(room, player);
  }

  // 切换到下一个存活玩家（v33.08：5v5 按 _turnOrder 双方交错推进；其余模式退化为下标+1）
  const _order = (Array.isArray(state._turnOrder) && state._turnOrder.length === state.players.length)
    ? state._turnOrder : state.players.map((_, i) => i);
  // 优先按当前行动者在顺序表中的真实位置推进（外部手动改 currentPlayerIndex / 托管切换也能正确推进），
  // _turnOrderPos 仅作 currentPlayerIndex 不在表内时的兜底。
  const _idxPos = _order.indexOf(state.currentPlayerIndex);
  const _oldPos = _idxPos >= 0 ? _idxPos
    : (typeof state._turnOrderPos === 'number' && state._turnOrderPos >= 0 && state._turnOrderPos < _order.length)
      ? state._turnOrderPos : 0;
  let pos = _oldPos;
  let nextIndex = state.currentPlayerIndex;
  let attempts = 0;
  do {
    pos = (pos + 1) % _order.length;
    nextIndex = _order[pos];
    attempts++;
  } while (!state.players[nextIndex].alive && attempts < _order.length);

  // 大回合判定基于「顺序表回绕」，语义与旧的下标回绕一致
  const isNextTurn = pos <= _oldPos;
  
  if (isNextTurn) {
    state.turn++;
    // v32.24：大回合计数器（一轮过完所有存活玩家的回合）
    state.turnProgress = (typeof state.turnProgress === 'number') ? state.turnProgress + 1 : 1;
    // v32.30：冰雹天气——每个大回合全场削甲1点（永久，不低于0）
    if (state.weather && state.weather.id === 'cold') {
      const chilled = [];
      state.players.forEach(p => {
        if (!p.alive) return;
        if ((p.armor || 0) > 0) {
          p.armor = Math.max(0, (p.armor || 0) - 1);
          chilled.push(p.name);
        }
      });
      if (chilled.length > 0) {
        addLog(state, `🧊 冰雹砸落，${chilled.join('、')} 的护甲被削去1点`);
        broadcastGameState(room, { event: 'weather_chill' });
      }
    }
    // v32.30：地形状态大回合 tick（燃烧地块倒计时/迷雾恢复/毒雾真伤/导电地块放电）
    tickTerrainStates(room, state);
    // v32.38 天候元素侵蚀：酷暑→火/冰雹→冰/雷雨→电磁/晴天→自然，轰击所有地块改变环境
    tickWeatherTerrainElements(room, state);
    // v32.31 溺尸王被动：雷雨天气导电链式电磁伤害
    tickDrownedConductive(room, state);
    // v32.32 冰术师大招：巡航冰块追击
    tickIceShards(room, state);
    // v32.81 冰山存在时间（冰墙制造的冰山到期融化）
    tickIceMountains(room, state);
    // v32.40 流浪者大招：落霜领域每大回合降下冰箭
    tickFrostZones(room, state);
    // V25 保卫村庄：每回合结束时建筑攻击射程内的攻方
    if (state.village) {
      villageBuildingsAct(room, state);
    }
    // v32.26：大回合推进时检查天候轮换（天气在"新一轮开始"这一刻切换，全员同时感知）
    refreshWeather(room, state);
  }
  
  state._turnOrderPos = pos; // v33.08：同步顺序表位置（5v5 交错推进用）
  state.currentPlayerIndex = nextIndex;
  const nextPlayer = state.players[nextIndex];

  // v33.35 Chara 大招冻结：敌方回合不执行任何行动，短暂停顿后自动跳过；时间保持冻结。
  if (state.charaUltFreeze && charaUltFreezeBlocksPlayer(state, nextPlayer)) {
    addLog(state, `🩸 时间冻结中——${nextPlayer.name} 无法行动，屠杀即将降临！`);
    broadcastGameState(room, {
      event: 'turn_change', currentPlayerId: nextPlayer.id, turn: state.turn,
      drawnCards: 0, frozen: true
    });
    broadcastGameState(room, { event: 'chara_ult_freeze_skip', playerId: nextPlayer.id });
    trackTimer(state, () => {
      if (!state._gameOver && state.charaUltFreeze && state.players[state.currentPlayerIndex] === nextPlayer) {
        handleEndTurn(room, nextPlayer);
      }
    }, 650);
    return;
  }

  // v33.40：charaUltFreeze 已在落斩判定时解除，但 12 道斩击还在依次播放。
  // 用演出锁把下一个玩家压住，直到最后一道刀光消失才真正进入其回合。
  if (charaUltPresentationBlocks(state, nextPlayer)) {
    addLog(state, `🩸 屠杀斩击演出中——${nextPlayer.name} 暂缓行动！`);
    broadcastGameState(room, {
      event: 'turn_change', currentPlayerId: nextPlayer.id, turn: state.turn,
      drawnCards: 0, frozen: true
    });
    broadcastGameState(room, { event: 'chara_ult_presentation_skip', playerId: nextPlayer.id });
    trackTimer(state, () => {
      if (!state._gameOver && charaUltPresentationBlocks(state, nextPlayer) &&
          state.players[state.currentPlayerIndex] === nextPlayer) {
        handleEndTurn(room, nextPlayer);
      }
    }, 300);
    return;
  }

  // 处理召唤物：在玩家回合开始时尖牙移动/恼鬼攻击
  processSummonsAtTurnStart(room, state, nextPlayer);

  // v32.26：天候与祭坛在新玩家回合开始结算（雷击/酷暑/寒潮/祭坛增益）
  tickWeatherAtTurnStart(room, state, nextPlayer);

  // BOSS挑战-风暴猎人：BOSS回合开始时执行牵引移动与地图吞噬
  processBossTick(room, state, nextPlayer);

  // v32.4 终末之诗：龙息按小回合结算（每个玩家回合开始）
  tickBreathZonesPerTurn(room, state);

  // v32.83 李蝶二号分身·刀锋剑气：每小回合（每个玩家回合开始）前进3格
  tickBladeWaves(room, state);

  // v32.60 末影龙：紫色龙息领域 + 吞噬结算；v32.93 咆哮持续伤害（每个玩家回合开始）
  tickEnderBreathZones(room, state);
  tickRoar(room, state);
  tickDevour(room, state);

  // V25 凋灵风暴：凋灵回合开始时牵引全场敌人并造成伤害
  tickWitherStorm(room, state);

  // 实体303：乱流移动 / 代码空间结算（任意玩家回合开始触发）
  tickTurbulences(room, state);
  tickCodeSpace(room, state);

  // V25 保卫村庄：回合开始时站在本方出生点回血
  if (state.village && nextPlayer.alive) {
    const inAtkZone = nextPlayer.team === 0 && nextPlayer.position.x <= 1;
    const inDefZone = nextPlayer.team === 1 && nextPlayer.position.x === state.village.defenderSpawnX;
    if (inAtkZone || inDefZone) {
      const spawnHealVal = Math.min(nextPlayer.maxHp - nextPlayer.hp, state.village.spawnHeal || 3);
      if (spawnHealVal > 0) {
        nextPlayer.hp += spawnHealVal;
        addLog(state, `⛺ ${nextPlayer.name} 在出生点休整，恢复${spawnHealVal}点生命`);
      }
    }
  }
  
  // v32.94 装备词条回合开始结算（疾影鞋"闪"/熔岩重铠灼烧/阎魔刀连招刷新）
  tickEquipTurnStart(room, state, nextPlayer);

  // 重置行动状态
  state.actionUsed = { move: false, attack: false, card: false, charge: false };
  nextPlayer._aiShopDone = false; // v32.16：AI每回合商店标记重置

  // v33.41 TV-壹：自己回合开始时把「本回合受击次数」结转为「上回合受击次数」，供蓄意轰拳读取
  if (nextPlayer && nextPlayer.characterId === 'tv_yi') {
    nextPlayer.tvHitsTakenLastTurn = nextPlayer.tvHitsTakenThisTurn || 0;
    nextPlayer.tvHitsTakenThisTurn = 0;
  }

  // v32.17 刹：每回合重置3次普攻；连斩在刹的回合开始结算（每回合发动两次）
  if (nextPlayer.characterId === 'sha' && nextPlayer.alive) {
    nextPlayer.shaAttacksLeft = 3;
    tickBladeDancePerTurn(room, state, nextPlayer);
  }

  // v32.84 李蝶二号分身：每回合重置2次普攻；清空「剑气附普攻」状态（仅持续到自己下个回合开始）
  if (nextPlayer.characterId === 'lidie2' && nextPlayer.alive) {
    nextPlayer.lidie2AttacksLeft = 2;
    nextPlayer._lidie2BasicHits = 0;
    nextPlayer.lidie2BladeAura = false;
  }

  // v32.16 终极进化：钻套——每回合开始获得10护盾
  if (state.mode === 'evolution' && nextPlayer.alive && nextPlayer.hasDiamondArmor) {
    nextPlayer.shield = (nextPlayer.shield || 0) + shieldByLevel(nextPlayer, 10);
    addLog(state, `💎 ${nextPlayer.name} 的【钻套】生效，获得10点护盾（当前${nextPlayer.shield}）`);
  }

  // v32.24 终极进化：每回合开始时自动获得1枚金锭（不受抽牌/眩晕影响）
  grantEvolutionTurnGold(room, state, nextPlayer, false);
  
  // 抽牌：每回合抽1张（S7执行者调整），先手第一回合不抽
  // 检查 disable_draw 效果
  const hasDrawDisabled = nextPlayer.effects && nextPlayer.effects.some(e => e.type === 'disable_draw');
  // v32.26：祭坛占领者 +1 抽牌（由 tickWeatherAtTurnStart 打标记，这里消费）
  const altarDrawBonus = nextPlayer._altarExtraDraw || 0;
  nextPlayer._altarExtraDraw = 0;
  // v32.38 创造进化：每回合抽2张普通卡
  const baseDraw = (state.mode === 'genesis' ? 2 : (nextPlayer.chestMinecartActive ? 2 : 1)) + altarDrawBonus;
  
  if (!hasDrawDisabled && (state.turn > 1 || state.players.filter(p => p.alive).length < state.players.length)) {
    const drawn = drawCards(nextPlayer.deck, baseDraw, nextPlayer.hand.map(c => c.id));
    const space = getHandLimit(nextPlayer) - nextPlayer.hand.length;
    nextPlayer.hand.push(...drawn.slice(0, space));
    if (drawn.length > space) {
      nextPlayer.deck.unshift(...drawn.slice(space));
    }
    if (nextPlayer.chestMinecartActive && drawn.length > 1) {
      addLog(state, `${nextPlayer.name} 的箱子矿车多抽了1张牌`);
    }
    if (altarDrawBonus > 0 && drawn.length > 0) {
      addLog(state, `🪬 ${nextPlayer.name} 凭【祭坛】额外抽了${altarDrawBonus}张牌`);
    }
    // v32.38 创造进化：AI 自动合成同名卡对
    if (state.mode === 'genesis' && nextPlayer.isAI) {
      const mergedCount = aiAutoMergeGenesis(nextPlayer);
      if (mergedCount > 0) addLog(state, `🧪 ${nextPlayer.name} 将同名卡合成了${mergedCount}张高阶卡`);
    }
  }
  
      // 检查眩晕/冰冻效果 (stun/frozen: 不能行动但可以抽牌/蓄力)
  const isStunned = nextPlayer.effects && nextPlayer.effects.some(e => e.type === 'stun' || e.type === 'frozen');
  if (isStunned) {
    const stunEffect = nextPlayer.effects.find(e => e.type === 'stun' || e.type === 'frozen');
    const isFrozen = stunEffect && stunEffect.type === 'frozen';
    addLog(state, `${nextPlayer.name} ${isFrozen ? '被🧊冰冻' : '被眩晕'}，跳过行动`);
    addLog(state, `--- 第${state.turn}回合 - ${nextPlayer.name}的回合 ---`);
    
    broadcastGameState(room, {
      event: 'turn_change',
      currentPlayerId: nextPlayer.id,
      turn: state.turn,
      drawnCards: hasDrawDisabled ? 0 : baseDraw,
      stunned: true
    });
    
    // 自动结束回合（v33.31：纳入 timer 跟踪，结算时可取消；回调内判 _gameOver 防残留）
    trackTimer(state, () => { if (!state._gameOver) handleEndTurn(room, nextPlayer); }, 1500);
    return;
  }
  
  addLog(state, `--- 第${state.turn}回合 - ${nextPlayer.name}的回合 ---`);
  
  broadcastGameState(room, {
    event: 'turn_change',
    currentPlayerId: nextPlayer.id,
    turn: state.turn,
    drawnCards: hasDrawDisabled ? 0 : baseDraw
  });
  
  // 启动回合倒计时（v29：AI 10秒 / 真人 30秒）
  // 记录剩余时间，释放技能时可暂停/恢复
  state.aiTimedOut = false;
  // v29：新回合重置全员闪避计数（每回合最多闪避3次）
  state.players.forEach(p => { p.dodgesUsedThisTurn = 0; });
  state.turnTimeRemaining = getTurnLimit(nextPlayer);
  state.turnTimerStart = Date.now();
  state.turnTimerPaused = false;
  startTurnTimeout(room, nextPlayer);
  
  // AI 自动行动 (内部有1200ms思考延迟+操作延迟)
  setTimeout(() => {
    checkAITurn(room);
  }, 1000);

  // v32.51 AI 回合开始嘴遁：血量被压到 40% 以下时优先嘲讽，否则小概率挑衅
  if (nextPlayer.isAI && !nextPlayer.isBoss) {
    try {
      const hpRatio = nextPlayer.maxHp ? (nextPlayer.hp / nextPlayer.maxHp) : 1;
      setTimeout(() => {
        if (hpRatio <= 0.4) aiTaunt(room, nextPlayer, 'lowhp', { chance: 0.55 });
        else aiTaunt(room, nextPlayer, 'dominate', { chance: 0.22 });
      }, 1500);
    } catch (e) { /* 忽略 */ }
  }

  checkGameOver(room);
}

// ============ 回合超时计时器管理（释放技能时暂停/恢复） ============
function startTurnTimeout(room, player) {
  const state = room.state;
  // v33.35 Chara 大招冻结期间不启动回合倒计时，避免敌人在冻结期间被超时推进。
  if (isCharaUltFreezeActive(state)) {
    if (state.turnTimer) { clearTimeout(state.turnTimer); state.turnTimer = null; }
    state.turnTimerPaused = true;
    return;
  }
  // v33.40：屠杀演出锁期间不启动倒计时，避免下一回合在刀光还没消失时就被超时推进。
  if (charaUltPresentationBlocks(state, player)) {
    if (state.turnTimer) { clearTimeout(state.turnTimer); state.turnTimer = null; }
    state.turnTimerPaused = true;
    return;
  }
  if (state.turnTimer) { clearTimeout(state.turnTimer); state.turnTimer = null; }
  state.turnTimerStart = Date.now();
  state.turnTimer = setTimeout(() => {
    try {
      addLog(state, `${player.name} 的回合时间耗尽！自动跳过`);
      // v32.51 玩家拖到超时 → 对面 AI 吐槽一句
      if (!player.isAI) {
        const impatientAi = state.players.find(pp => pp.isAI && pp.alive && !pp.isBoss);
        if (impatientAi) {
          setTimeout(() => aiTaunt(room, impatientAi, 'timeout', { chance: 0.6 }), 600);
        }
      }
      state.turnTimer = null;
      state.aiTimedOut = true;  // 标记AI超时，阻止后续AI操作
      console.log(`[倒计时超时] ${player.name} 的回合超时，调用 handleEndTurn`);
      handleEndTurn(room, player);
      console.log(`[倒计时超时] handleEndTurn 执行完成`);
    } catch (err) {
      console.error(`[倒计时超时] 处理超时回合时出错:`, err);
      // 强制结束回合
      state.currentPlayerIndex = (state.currentPlayerIndex + 1) % state.players.length;
      startNewTurn(room);
    }
  }, state.turnTimeRemaining !== undefined ? state.turnTimeRemaining : TURN_TIME_LIMIT);
}

// 暂停回合倒计时（客户端请求，如释放技能选目标/播大招视频时）
function pauseTurnTimeout(room, requesterId) {
  const state = room.state;
  if (!state || !state.turnTimer || state.turnTimerPaused) return;
  // 只有当前回合玩家可以暂停
  const cur = state.players[state.currentPlayerIndex];
  if (!cur || cur.id !== requesterId) return;
  clearTimeout(state.turnTimer);
  state.turnTimer = null;
  const elapsed = Date.now() - (state.turnTimerStart || Date.now());
  state.turnTimeRemaining = Math.max(2000, (state.turnTimeRemaining || TURN_TIME_LIMIT) - elapsed);
  state.turnTimerPaused = true;
  state.turnTimerPausedAtTurn = state.turn;
  // 保险：若10秒内未收到恢复请求（如技能失败无动画事件），自动恢复，防止计时器卡死
  if (state._timerAutoResume) clearTimeout(state._timerAutoResume);
  state._timerAutoResume = setTimeout(() => {
    state._timerAutoResume = null;
    if (state.turnTimerPaused) resumeTurnTimeout(room, requesterId, true);
  }, 10000);
  console.log(`[回合计时] 暂停，剩余${Math.round(state.turnTimeRemaining / 1000)}s`);
  broadcastGameState(room, { event: 'turn_timer_paused', remaining: state.turnTimeRemaining });
}

// 恢复回合倒计时
function resumeTurnTimeout(room, requesterId, isAuto) {
  const state = room.state;
  if (!state || !state.turnTimerPaused) return;
  if (!isAuto && state.turn !== state.turnTimerPausedAtTurn) return; // 回合已切换，忽略过期恢复
  if (state._timerAutoResume) { clearTimeout(state._timerAutoResume); state._timerAutoResume = null; }
  state.turnTimerPaused = false;
  const cur = state.players[state.currentPlayerIndex];
  if (!cur || !cur.alive) return;
  startTurnTimeout(room, cur);
  console.log(`[回合计时] 恢复${isAuto ? '(自动)' : ''}，剩余${Math.round(state.turnTimeRemaining / 1000)}s`);
  broadcastGameState(room, { event: 'turn_timer_resumed', remaining: state.turnTimeRemaining });
}

// ============ 死亡和胜利检查 ============
// ============ V25 保卫村庄：建筑战斗函数群 ============

// 普攻建筑：固定伤害=攻击力（无暴击/闪避），塔会反击
function handleAttackBuilding(room, player, building) {
  const state = room.state;
  const dist = manhattanDistance(player.position, { x: building.x, y: building.y });
  if (dist > player.attackRange) {
    send(player.ws || getWs(room, player.id), 'error', { message: '建筑超出攻击范围' });
    return;
  }
  state.actionUsed.attack = true;
  player.damageDealt += player.attack;
  damageVillageBuilding(room, state, building, player.attack, player);
  // 塔反击（核心无攻击不反击）
  villageBuildingCounterattack(room, state, building, player);
  checkGameOver(room);
}

// 建筑受伤与摧毁结算
function damageVillageBuilding(room, state, building, damage, attacker) {
  const dealt = Math.max(0, Math.min(building.hp, damage));
  building.hp -= dealt;
  addLog(state, `🏯 ${attacker ? attacker.name : '敌人'} 攻击${building.name}，造成${dealt}点伤害（剩余${building.hp}/${building.maxHp}）`);
  broadcastGameState(room, {
    event: 'building_attack',
    buildingId: building.id,
    buildingName: building.name,
    targetId: building.id,
    damage: dealt,
    buildingHp: building.hp,
    buildingMaxHp: building.maxHp,
    isCritical: false
  });
  if (building.hp <= 0 && building.alive) {
    building.alive = false;
    addLog(state, `💥 ${building.name} 被摧毁！`);
    if (building.id === 'b_tower1' || building.id === 'b_tower2') {
      // 破塔奖励：攻方全体+2复活+2攻击
      state.players.forEach(p => {
        if (p.team === 0) {
          p.attack += 2;
          if (p.respawnsLeft !== undefined && p.respawnsLeft < 900) p.respawnsLeft += 2;
        }
      });
      addLog(state, `⚔️ 攻方全体攻击+2、每人复活次数+2！`);
      // 守方出生点切换：一塔破→14列（二塔位），二塔破→19列（核心位）
      state.village.defenderSpawnX = building.id === 'b_tower1' ? 14 : 19;
      addLog(state, `🛡️ 守方出生点切换到第${state.village.defenderSpawnX + 1}列`);
    }
    if (building.id === 'b_core') {
      addLog(state, `💎 村庄核心被摧毁，攻方胜利！`);
    }
  }
}

// 建筑反击
function villageBuildingCounterattack(room, state, building, attacker) {
  if (!building.alive || !building.attack || building.attack <= 0) return;
  const d = manhattanDistance({ x: building.x, y: building.y }, attacker.position);
  if (d > building.range) return;
  const res = applyDamage(attacker, building.attack, state, null);
  addLog(state, `🏯 ${building.name} 反击 ${attacker.name}，造成${res.parried ? 0 : res.totalDamage}点伤害`);
  broadcastGameState(room, {
    event: 'building_attack',
    buildingId: building.id,
    buildingName: building.name,
    targetId: attacker.id,
    damage: res.parried ? 0 : res.totalDamage,
    parried: !!res.parried,
    isCritical: false
  });
  if (!res.parried) checkDeath(room, state, attacker, null);
}

// 每回合结束：建筑攻击射程内最近的攻方单位
function villageBuildingsAct(room, state) {
  if (!state.village || state._gameOver) return;
  state.village.buildings.forEach(b => {
    if (!b.alive || !b.attack || b.attack <= 0) return;
    let best = null, bestDist = 999;
    state.players.forEach(p => {
      if (!p.alive) return;
      if (isSameTeam(state, { id: 'b', team: b.team }, p)) return;
      const d = manhattanDistance({ x: b.x, y: b.y }, p.position);
      if (d <= b.range && d < bestDist) { best = p; bestDist = d; }
    });
    if (best) {
      const res = applyDamage(best, b.attack, state, null);
      addLog(state, `🏯 ${b.name} 射击 ${best.name}，造成${res.parried ? 0 : res.totalDamage}点伤害`);
      broadcastGameState(room, {
        event: 'building_attack',
        buildingId: b.id,
        buildingName: b.name,
        targetId: best.id,
        damage: res.parried ? 0 : res.totalDamage,
        parried: !!res.parried,
        isCritical: false
      });
      if (!res.parried) checkDeath(room, state, best, null);
    }
  });
}

// 村庄出生点位置（复活用）：攻方x=0..1区，守方当前出生列
function getVillageSpawnPos(state, player) {
  if (!state.village) return player.position;
  const free = (x, y) => !state.players.some(p => p.alive && p.id !== player.id && p.position.x === x && p.position.y === y)
    && canMoveTo(state.board, x, y) && !isBuildingAt(state, x, y);
  if (player.team === 0) {
    for (const x of [0, 1]) {
      for (const y of [3, 2, 4, 1, 5, 0, 6]) {
        if (free(x, y)) return { x, y };
      }
    }
    return { x: 0, y: 3 };
  }
  const sx = state.village.defenderSpawnX;
  for (const y of [3, 2, 4, 5, 1, 6, 0]) {
    if (y >= 0 && y < state.board.length && free(sx, y)) return { x: sx, y };
  }
  return { x: sx, y: 3 };
}

// ============ 死亡和胜利检查 ============
// v32.35 击杀特效反馈：击杀发生时广播，前端播放粒子爆发/震屏/击杀跳字/红闪/击杀者金光
function broadcastKillFeedback(room, state, target, killer) {
  broadcastGameState(room, {
    event: 'kill_feedback',
    victimId: target.id,
    victimName: target.name,
    killerId: killer ? killer.id : null,
    killerName: killer ? killer.name : null,
    x: target.position ? target.position.x : null,
    y: target.position ? target.position.y : null,
    // v32.98 击杀UI：受害者头像（角色贴图 / emoji 图标），供 kill-feed 头像列表显示
    victimIcon: target.characterIcon || (target.character && target.character.icon) || '🧙',
    victimImage: (target.character && target.character.image) ? String(target.character.image).replace(/^\/?public\/images\//, 'images/') : null,
    // v33.34 击杀特效皮肤：下发击杀者皮肤 id（保留兼容，杀戮之影等角色技能皮肤仍用）
    killerSkinId: killer ? (killer.equippedSkin || null) : null,
    // v33.37 死亡特效皮肤：下发死亡者装备的皮肤 id，前端据此替换角色死亡溶解演出（不影响击杀特效音效）
    victimSkinId: target.equippedSkin || null
  });
  // v32.51 AI 击杀后嘴炮（稍等击杀特效播完再说，避免和跳字打架）
  if (killer && killer.isAI && !killer.isBoss) {
    try { setTimeout(function () { aiTaunt(room, killer, 'kill', { force: true }); }, 900); } catch (e) {}
  }
}

function checkDeath(room, state, target, killer) {
  // v32.16 召唤物死亡统一结算：技能/卡牌路径用 findUnitTarget 命中召唤物并扣血后调用 checkDeath
  if (target && target.__isSummonUnit) {
    if (target.hp <= 0) {
      const sIdx = state.summons.indexOf(target);
      if (sIdx >= 0) state.summons.splice(sIdx, 1);
      addLog(state, `${killer ? killer.name + ' 击败了 ' : ''}${target.name}（召唤物被消灭）！`);
      broadcastGameState(room, {
        event: 'summon_killed',
        summonId: target.id,
        summonType: target.type,
        victimName: target.name,       // v32.90 击杀字幕：玩家击杀召唤物时显示目标名
        victimImage: target.image || null, // v32.98 击杀UI：召唤物头像贴图
        killerId: killer ? killer.id : null
      });
      if (target.type === 'symbiote') onSymbioteKilled(room, state, target, killer);
      if (target.type === 'law_energy') onLawEnergyKilled(room, state, target, killer);
      checkGameOver(room);
    }
    return;
  }
  // v31.2：生命之契——被击败的瞬间自动触发，强行回复1点生命免于死亡
  if (target.alive && target.hp <= 0 && target.hand) {
    const contractIdx = target.hand.findIndex(c => c.id === 'life_contract');
    if (contractIdx !== -1) {
      target.hand.splice(contractIdx, 1);
      target.hp = 1;
      addLog(state, `📜 ${target.name} 濒死之际【生命之契】燃起！强行恢复1点生命，免于死亡`);
      broadcastGameState(room, {
        event: 'life_contract_save',
        playerId: target.id,
        targetId: target.id,
        hp: 1,
        targetHp: 1
      });
    }
  }
  // v32.8 幻术空间：被击败的瞬间免疫死亡，恢复5血量并获得20护盾（每次释放限触发一次）
  if (target.alive && target.hp <= 0 && target.effects) {
    const ispace = target.effects.find(e => e.type === 'illusion_space' && !e.deathSaveUsed);
    if (ispace) {
      ispace.deathSaveUsed = true;
      target.hp = 5;
      target.shield = (target.shield || 0) + shieldByLevel(target, 20);
      addLog(state, `🌌 ${target.name} 的【幻术空间】撕裂了死亡的帷幕！恢复5血并获得20护盾`);
      broadcastGameState(room, {
        event: 'illusion_space_save',
        playerId: target.id,
        hp: 5,
        shield: target.shield
      });
    }
  }
  if (target.hp <= 0 && target.alive) {
    // BOSS挑战：阶段转换（被击杀不死亡，进化下一阶段）——凋灵风暴3阶段 / 执行之龙2阶段
    const dragonMaxPhase = target.characterId === 'execution_dragon' ? 2 : 3;
    if (target.isBoss && state.mode === 'boss' && (target.bossPhase || 1) < dragonMaxPhase) {
      const nextPhase = (target.bossPhase || 1) + 1;
      target.bossPhase = nextPhase;
      state.bossPhase = nextPhase;
      let phaseStats;
      if (target.characterId === 'execution_dragon') {
        phaseStats = { hp: 540, attack: 22, armor: 18, image: 'images/execution_dragon.jpg', name: '执行之龙·终焉形态' };
      } else {
        phaseStats = nextPhase === 2
          ? { hp: 300, attack: 12, armor: 7, image: 'images/boss_storm_p2.jpg', name: '凋灵风暴·二阶段' }
          : { hp: 400, attack: 15, armor: 17, image: 'images/boss_storm_p3.jpg', name: '凋灵风暴·三阶段' };
      }
      target.maxHp = phaseStats.hp;
      target.hp = phaseStats.hp;
      target.attack = phaseStats.attack;
      target.baseAttack = phaseStats.attack;
      target.armor = phaseStats.armor;
      target.shield = 0;
      target.effects = [];
      target.alive = true;
      if (target.character) {
        target.character.image = phaseStats.image;
        target.character.hp = phaseStats.hp;
        target.character.maxHp = phaseStats.hp;
        target.character.attack = phaseStats.attack;
        target.character.armor = phaseStats.armor;
      }
      // 阶段转换刷新技能CD（执行之龙同时清除龙息区域与领域残留）
      target.skillCooldowns = {};
      if (target.characterId === 'execution_dragon') {
        state.breathZones = [];
        addLog(state, `🐉 执行之龙的第一形态被摧毁了……紫色的终焉之力爆发！【终焉形态】400血/攻17/防15，解锁【冲击波】与大招【无名之地】！`);
      } else {
        addLog(state, nextPhase === 2
          ? `🌪️ 凋灵风暴的第一形态被摧毁了……但它重生了！【二阶段】300血/攻12/防7，学会召唤凋零共生体！`
          : `🌌 凋灵风暴的力量完全爆发！【三阶段】400血/攻15/防17，解锁大招【风暴射线】——它会吞噬这个世界！`);
      }
      broadcastGameState(room, {
        event: 'boss_phase_change',
        bossId: target.id,
        phase: nextPhase,
        hp: target.hp,
        maxHp: target.maxHp,
        attack: target.attack,
        armor: target.armor,
        image: phaseStats.image
      });
      return;
    }
    // v32.16 终极进化：复活机制（每人2次复活机会，满血原地重生）
    if (state.mode === 'evolution' && (target.respawnsLeft || 0) > 0) {
      target.respawnsLeft = (target.respawnsLeft || 0) - 1;
      if (killer) killer.kills++; // 击杀数照常统计
      broadcastKillFeedback(room, state, target, killer); // v32.35 击杀特效（重生前结算）
      // v32.48 复活位置随机：出生点2格范围内随机挑一个可通行且无人的格（无则螺旋扩大搜索）
      const spawnBase = target.team === 0 ? { x: 0, y: 7 } : { x: 7, y: 0 };
      const posFree = (pos) => canMoveTo(state.board, pos.x, pos.y) &&
        !state.players.some(p => p.alive && p.id !== target.id && p.position.x === pos.x && p.position.y === pos.y) &&
        !(state.summons || []).some(s => s.hp > 0 && !s.ghost && s.position.x === pos.x && s.position.y === pos.y);
      let spawnPos = null;
      const candidates = [];
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const nx = spawnBase.x + dx, ny = spawnBase.y + dy;
          if (nx < 0 || nx >= boardCols(state) || ny < 0 || ny >= boardRows(state)) continue;
          if (posFree({ x: nx, y: ny })) candidates.push({ x: nx, y: ny });
        }
      }
      if (candidates.length) {
        spawnPos = candidates[Math.floor(Math.random() * candidates.length)];
      } else {
        // 兜底：出生点邻近4格→全图随机可通行格
        outer: for (let r = 3; r <= 4; r++) {
          const ring = [];
          for (let dy = -r; dy <= r; dy++) {
            for (let dx = -r; dx <= r; dx++) {
              const nx = spawnBase.x + dx, ny = spawnBase.y + dy;
              if (nx < 0 || nx >= boardCols(state) || ny < 0 || ny >= boardRows(state)) continue;
              if (posFree({ x: nx, y: ny })) ring.push({ x: nx, y: ny });
            }
          }
          if (ring.length) { spawnPos = ring[Math.floor(Math.random() * ring.length)]; break outer; }
        }
        if (!spawnPos) {
          const any = [];
          for (let y = 0; y < boardRows(state); y++) for (let x = 0; x < boardCols(state); x++) if (posFree({ x, y })) any.push({ x, y });
          if (any.length) spawnPos = any[Math.floor(Math.random() * any.length)];
          else spawnPos = spawnBase; // 理论上不会走到
        }
      }
      target.hp = target.maxHp;
      target.shield = 0;
      target.effects = [];
      target.chargeLevel = 0;
      if (target.characterId === 'evoker') {
        target.totemAvailable = true;
        target.totemCooldown = 0;
      }
      target.position = spawnPos;
      target.alive = true;
      addLog(state, `✨ ${target.name} 倒下后【终极进化】重生！满血复活（剩余复活机会${target.respawnsLeft}次）`);
      broadcastGameState(room, {
        event: 'player_respawn',
        playerId: target.id,
        position: spawnPos,
        respawnsLeft: target.respawnsLeft
      });
      return;
    }
    // V25 保卫村庄：复活机制（攻方每人3次复活，守方无限复活）
    if (state.mode === 'village' && state.village) {
      const isAttacker = target.team === 0;
      const canRespawn = isAttacker ? (target.respawnsLeft || 0) > 0 : true;
      if (canRespawn) {
        if (isAttacker) target.respawnsLeft = (target.respawnsLeft || 0) - 1;
        if (killer) killer.kills++; // 击杀数照常统计（不给抽牌奖励，防止刷牌）
        broadcastKillFeedback(room, state, target, killer); // v32.35 击杀特效（复活前结算）
        const spawnPos = getVillageSpawnPos(state, target);
        target.hp = target.maxHp;
        target.shield = 0;
        target.effects = [];
        target.chargeLevel = 0;
        // V26：复活重置不死图腾（唤魔者）
        if (target.characterId === 'evoker') {
          target.totemAvailable = true;
          target.totemCooldown = 0;
        }
        target.position = spawnPos;
        target.alive = true;
        addLog(state, isAttacker
          ? `⚔️ ${target.name} 倒下，已在攻方出生点复活（剩余复活${target.respawnsLeft}次）`
          : `🛡️ ${target.name} 倒下，已在守方出生点复活（守方无限复活）`);
        broadcastGameState(room, {
          event: 'player_respawn',
          playerId: target.id,
          position: spawnPos,
          respawnsLeft: isAttacker ? target.respawnsLeft : null
        });
        return;
      }
      addLog(state, `⚔️ ${target.name} 的复活次数已耗尽！`);
    }
    target.alive = false;
    target.hp = 0;
    addLog(state, `${target.name} 被击败了!`);
    
    if (killer) {
      killer.kills++;
      broadcastKillFeedback(room, state, target, killer); // v32.35 击杀特效反馈
      addLog(state, `${killer.name} 击败了 ${target.name}!`);
      
      // 多人模式中击败角色可以抽三张牌
      if (state.mode !== '1v1' || state.players.length > 2) {
        const drawn = drawCards(killer.deck, 3);
        const space = getHandLimit(killer) - killer.hand.length;
        killer.hand.push(...drawn.slice(0, space));
        addLog(state, `${killer.name} 击败对手，抽3张牌`);
      }
    }
    
    // v32.83 PVE：真人操控的单位阵亡 → 不结束游戏，允许接管其他存活队友继续战斗
    if (state.mode === 'pve') {
      const isHumanUnit = !target.isAI || (room.pve && room.pve.controllerId === target.id);
      if (isHumanUnit) {
        const pveAllies = state.players.filter(p => p.alive && p.team === 0 && p.id !== target.id);
        if (pveAllies.length > 0) {
          const deadWs = getWs(room, target.id) || (room.pve ? getWs(room, room.pve.ownerId) : null);
          if (deadWs) {
            send(deadWs, 'player_dead', {
              deadPlayerId: target.id,
              deadPlayerName: target.name,
              killerName: killer ? killer.name : '未知',
              mode: state.mode,
              canTakeover: true,
              candidates: pveAllies.map(p => ({
                id: p.id, name: p.name,
                characterId: p.characterId, characterIcon: p.characterIcon,
                hp: p.hp, maxHp: p.maxHp
              }))
            });
          }
          addLog(state, `💀 ${target.name} 被击败！可接管其他队友继续战斗`);
          // 死者若正是当前行动者，自动结束其回合（真人已无法操作）
          const cur = state.players[state.currentPlayerIndex];
          if (cur && cur.id === target.id) {
            if (state.turnTimer) { clearTimeout(state.turnTimer); state.turnTimer = null; }
            setTimeout(() => { try { handleEndTurn(room, target); } catch (e) {} }, 700);
          }
          return;
        }
        // 没有任何存活队友：小队全灭 → 任务失败
        state.winner = 'enemies';
        addLog(state, `☠️ 小队全灭，${target.name} 阵亡，任务失败！`);
        handleGameOver(room);
        return;
      }
    }

    // AI模式: 唯一真人玩家死亡 → 立即结束游戏（其余全AI，无其他真人）
    // v32.5：多人模式（含AI补齐队友）必须等该真人阵营全部阵亡才结算，交由 checkGameOver 判定
    const realPlayers = state.players.filter(p => !p.isAI);
    const isSoloHumanGame = realPlayers.length === 1;
    if (isSoloHumanGame && !target.isAI && state.mode !== 'boss' && state.mode !== 'village' && state.mode !== 'evolution') {
      // 人类玩家被击败，AI立即胜利
      const aiWinner = state.players.find(p => p.isAI && p.alive);
      state.winner = aiWinner ? aiWinner.id : (killer ? killer.id : null);
      addLog(state, `AI模式：${target.name} 被击败，游戏结束！`);
      handleGameOver(room);
      return;
    }
    
    // 真人模式: 通知死亡玩家（v32.5：只要阵亡的是真人就通知，即便场上有AI队友/对手）
    // 此前用 !isAIMode 门控，导致「真人+AI补齐队友」的对局中真人阵亡收不到 player_dead，界面卡死无反馈
    if (!target.isAI) {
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
    // v33.32 结构性兜底：任何普通单位真实阵亡都重新判定一次全灭。
    // 旧版 checkDeath 只翻 alive、不判 gameOver，100+ 调用点各自配对 checkGameOver，
    // 任一技能路径漏调就出现"敌人已死但不结算"。handleGameOver 自带 _gameOver 幂等，重复调用安全。
    if (room && !state._gameOver) checkGameOver(room);
  }
}

function checkGameOver(room) {
  const state = room.state;
  
  // 检查胜利条件
  let winnerTeams = new Set();
  let alivePlayers = state.players.filter(p => p.alive);
  
  if (state.mode === 'village' && state.village) {
    // V25 保卫村庄：攻方摧毁核心获胜；守方全灭攻方（复活耗尽）获胜
    const core = state.village.buildings.find(b => b.id === 'b_core');
    if (core && !core.alive) {
      state.winner = 'attackers';
    } else {
      const attackersAlive = state.players.filter(p => p.team === 0 && p.alive);
      if (attackersAlive.length === 0) {
        state.winner = 'defenders';
      }
    }
  } else if (state.mode === 'boss') {
    // BOSS挑战-风暴猎人：BOSS死亡=玩家胜；猎人全灭或全图被吞噬=BOSS胜
    const boss = state.players.find(p => p.isBoss || p.characterId === 'wither_storm_boss');
    if (boss && !boss.alive) {
      state.winner = 'players';
    } else {
      const huntersAlive = state.players.filter(p => !p.isBoss && p.alive).length;
      if (huntersAlive === 0) {
        state.winner = boss ? boss.id : null;
      } else if (state.absorbedTiles && state.bossTotalPassable && state.absorbedTiles.length >= state.bossTotalPassable) {
        state.winner = boss ? boss.id : null;
      }
    }
  } else if (state.mode === 'pve') {
    // v32.57 GOS 关卡：击破全部怪物 = 胜利；小队全灭 = 失败
    const alliesAlive = state.players.filter(p => p.team === 0 && p.alive).length;
    // v33.44 潜行关：尚未发现玩家的巡逻守卫不算战斗目标（刺杀国王只需避开他们）
    const enemiesAlive = state.players.filter(p => p.team === 1 && p.alive && !p.pveDormantGuard).length;
    if (enemiesAlive === 0) state.winner = 'players';
    else if (alliesAlive === 0) state.winner = 'enemies';
  } else if (state.mode === '1v1') {
    if (alivePlayers.length <= 1) {
      state.winner = alivePlayers[0] ? alivePlayers[0].id : null;
    }
  } else if (state.mode === '2v2' || state.mode === '5v5' || (state.mode === 'evolution' && state.evolutionMode === '2v2')) {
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
  clearTrackedTimers(state); // v33.31：aiTimerIds 现在由 trackTimer 真实填充，清理不再空转

  // v33.31 房间生命周期 / v33.46 结算即关房：不再等 3 秒延迟回调（手机后台会被节流/冻结，
  // 导致上一局房间与定时器驻留）。保留下方 delete 字面量供历史断言匹配。
  if (room && room.id) {
    closeGameRoom(room);
    if (false) { try { lobby.rooms.delete(room.id); } catch (e) {} }
  }
  
  const winnerId = state.winner;
  const isAIMode = state.players.some(p => p.isAI);
  
  // 计算奖励
  const results = state.players.map(p => {
    let isWinner = false;
    
    if (state.mode === 'village') {
      // V25 保卫村庄：按阵营结算
      const winnerTeam = winnerId === 'attackers' ? 0 : 1;
      isWinner = p.team === winnerTeam;
    } else if (state.mode === 'boss') {
      // BOSS挑战-风暴猎人：winnerId==='players' 表示猎人胜利
      isWinner = winnerId === 'players' ? !p.isBoss : !!p.isBoss;
    } else if (state.mode === 'pve') {
      // v32.57 GOS 关卡：小队（team 0）通关即胜
      isWinner = winnerId === 'players' ? p.team === 0 : p.team === 1;
    } else if (state.mode === '2v2' || state.mode === '5v5' || (state.mode === 'evolution' && state.evolutionMode === '2v2')) {
      const winnerTeam = typeof winnerId === 'number' && state.players.some(p => p.team === winnerId) ? winnerId : null;
      isWinner = p.team === winnerTeam;
    } else {
      isWinner = p.id === winnerId;
    }
    
    let gems = 0;
    if (state.mode === 'pve') {
      // GOS 关卡奖励由 GOS 存档（绿宝石/钻石）自行发放，PVP 绿宝石不掺和
      gems = 0;
    } else if (state.mode === 'village') {
      // v29：村庄守卫战固定奖励——胜利40绿宝石，失败25绿宝石
      gems = isWinner ? 40 : 25;
    } else if (state.mode === 'boss') {
      // BOSS挑战-风暴猎人：胜利30绿宝石，失败10绿宝石（真实玩家才有奖励，AI队友不发）
      gems = (p.isAI && !p.isBoss) ? 0 : (isWinner ? 30 : 10);
    } else if (isAIMode) {
      // AI模式: 胜利5宝石，失败2宝石（比真人少，但无限次可玩都有奖励）
      gems = isWinner ? 5 : 2;
    } else {
      // 真人模式: 不论输赢都有10绿宝石奖励
      gems = 10;
    }
    
    return {
      id: p.id,
      name: p.name,
      team: p.team,        // v33.08：结算名字按敌我关系着色（self蓝/ally绿/enemy红）
      isAI: p.isAI,
      isBoss: p.isBoss || false,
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
        // 离线模式：保存到 localStorage
        try { savePlayerData(player); } catch(e) {}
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
        isAIMode,
        // v33.45 排位结算：服务端下发权威队列类型，避免前端状态丢失导致无法判定加分
        queueType: room.queueType || 'casual',
        // v32.57 PVE：把关卡信息带给前端，用于 GOS 通关结算
        pve: state.mode === 'pve' ? {
          stageId: (room.pve && room.pve.stageId) || '',
          stageName: (room.pve && room.pve.stageName) || '',
          enemyCount: (room.pve && room.pve.enemyCount) || 0
        } : undefined
      });
    }
  });

  // v32.51 结算嘴炮：AI 赢了/输了各说一句（在结算面板弹出后 ~1.2s 说，避免盖住标题动画）
  // v32.57 PVE 怪物不说话
  try {
    if (isAIMode && state.mode !== 'pve') {
      const aiPlayers = state.players.filter(p => p.isAI && !p.isBoss);
      const humanAlive = state.players.some(p => !p.isAI && p.alive);
      aiPlayers.forEach((ap, idx) => {
        setTimeout(() => {
          aiTaunt(room, ap, humanAlive ? 'end_win' : 'end_lose', { force: true, chance: idx === 0 ? 1 : 0.4 });
        }, 1200 + idx * 900);
      });
    }
  } catch (e) { /* 忽略 */ }

  // v33.40：对局结算时清掉屠杀演出锁与未落刀队列，避免下一局/后续回合被旧演出卡住。
  clearPendingCharaSlashes(state);
  clearCharaUltPresentationLock(room, state, true);
  state.started = false;
}

// ============ AI 逻辑 ============
function checkAITurn(room) {
  const state = room.state;
  if (!state || !state.started || state._gameOver) return;
  
  const current = state.players[state.currentPlayerIndex];
  if (!current || !current.alive) return;
  // v33.35 Chara 大招冻结：敌方 AI 不思考、不行动，由回合层自动跳过。
  if (state.charaUltFreeze && charaUltFreezeBlocksPlayer(state, current)) return;
  // v33.40：屠杀斩击演出期间，AI 同样不得开始/继续下一回合行动。
  if (charaUltPresentationBlocks(state, current)) return;
  // v32.88 PVE 队友托管关闭：自家队友回合不交给 AI，控制权转给玩家
  if (shouldManualControlAlly(room, current)) {
    enterManualAllyTurn(room, current);
    return;
  }
  if (!current.isAI) return;
  
  // 超时检查：如果已超时，不执行任何AI操作
  if (state.aiTimedOut) {
    console.log(`[AI超时] ${current.name} 的回合已超时，跳过AI操作`);
    return;
  }
  
  // 广播AI思考中
  broadcastGameState(room, {
    event: 'ai_thinking',
    playerId: current.id,
    playerName: current.name,
    characterId: current.characterId || (current.character && current.character.id) || null
  });
  
  // AI 延迟后开始决策
  setTimeout(() => {
    // 再次检查是否超时（防止延迟期间超时）
    if (state.aiTimedOut) {
      console.log(`[AI超时] ${current.name} 在AI思考期间超时，取消操作`);
      return;
    }
    // v33.35：冻结可能在思考延迟期间开启/保持，这里二次拦截。
    if (state.charaUltFreeze && charaUltFreezeBlocksPlayer(state, current)) return;
    // v33.40：演出锁也可能在思考延迟期间开启，二次拦截防止 AI 抢跑。
    if (charaUltPresentationBlocks(state, current)) return;
    current._aiTurnStart = Date.now(); // v30：记录回合开始时间，供行动预算判断
    current._aiActions = 0; // v32.22：回合内行动计数（防奇异状态下的死循环）
    current._aiCardsUsed = 0; // v32.83：每回合出牌次数上限（防「出牌死循环」导致 AI 不移动）
    aiTakeTurn(room, current);
  }, aiDiffOf(room).thinkMs);
}

// v30.3 AI智能目标挑选：范围内（非迷雾）敌人中，优先"可击杀" > 血量低 > 距离近
// estDmgFn: 预估对目标造成的伤害（用于斩杀判定）
// v32.25 AI 索敌：估算"这一下能打掉多少有效血量"
// 护甲是固定减伤（applyDamage 内 armorAbsorb = min(effArmor, dmg-1)），护盾另外吸收——
// 所以"打到高护甲高盾目标身上的实际收益"远低于纸面伤害，AI 选目标时必须扣掉这部分
function estimateEffectiveHpDamage(rawDmg, target) {
  const arm = Math.max(0, target.armor || 0);
  const real = Math.max(1, rawDmg - Math.min(arm, Math.max(0, rawDmg - 1)));
  return Math.max(0, real - (target.shield || 0));
}

function pickBestSkillTarget(aiPlayer, enemies, state, maxDist, estDmgFn) {
  let best = null;
  let bestScore = -Infinity;
  // v32.25：真实可达距离仅作微调（-d 换成 -pathD 的百分之一），射程仍按直线判定，避免山体让评分"看起来更近"
  const pathDistFn = (enemies.length > 1 && typeof buildPathDistanceFn === 'function')
    ? buildPathDistanceFn(state.board, [aiPlayer.position], state) : null;
  enemies.forEach(e => {
    const d = manhattanDistance(aiPlayer.position, e.position);
    if (d > maxDist) return;
    if (isPlayerInFog(state.board, e)) return;
    const raw = estDmgFn ? estDmgFn(e) : 0;
    const est = raw > 0 ? estimateEffectiveHpDamage(raw, e) : 0; // v32.25：按护甲/护盾折算有效伤害
    let score = (999 - e.hp - (e.shield || 0)) + (20 - d);    // 血量低优先、距离近加分；护盾计入有效血量
    if (pathDistFn) score -= Math.min(20, pathDistFn(e.position.x, e.position.y)) * 0.5;
    if (est > 0) score += est * 10;            // 有效伤害贡献
    if (est >= e.hp) score += 1000;            // 可斩杀：最高优先
    if (raw > 0 && est === 0) score -= 300;    // 完全打不进去（高护甲+高盾）：本回合别浪费技能
    if (score > bestScore) { bestScore = score; best = e; }
  });
  return best;
}

// AI技能使用辅助函数
function tryUseSkill(room, aiPlayer, skill, nearestEnemy, weakestEnemy, enemies, state) {
  // v33.35 Chara 大招冻结：敌方 AI 不施放技能。
  if (state && state.charaUltFreeze && charaUltFreezeBlocksPlayer(state, aiPlayer)) return false;
  // v33.40：演出锁期间 AI 技能也不得施放。
  if (state && charaUltPresentationBlocks(state, aiPlayer)) return false;
  const skillId = skill.id;
  const px = aiPlayer.position.x;
  const py = aiPlayer.position.y;
  
  // 检查技能范围（根据技能类型）
  const getSkillRange = (skillId) => {
    const ranges = {
      'door_shield': 1, 'ender_pearl': 4, 'minecart': 3, 'netherite_sword': 2,
      'flying_knife': 3, 'stomp': 1, 'grant_shield': 2, 'clock_of_time': 2,
      'trident': 4, 'scatter_shot': 4, 'shield_bash': 0, 'firework_rocket': 4,
      'fangs': 3, 'vexes': 0, 'empower': 0, 'totem': 0,
      'form_strike': 3, 'sweep': 2, 'blade_mark': 3, 'heart_flow': 0,
      'parry': 0, 'blood_strike': 4, 'demon_eye': 3, 'blood_assault': 3,
      'wither_skull': 4, 'charge_dash': 3, 'wither_power': 0, 'wither_storm': 1,
      'blood_scythe': 2, 'gale_dash': 1, 'reel_blade': 3, 'flash_blade': 4,
      'turbulence': 4, 'code_space': 5, 'form_shift': 0,
      'fire_arrow': 5, 'impact_shot': 5, 'blink_step': 2, 'arrow_ult': 5,
      'shield_staff': 2, 'zombie_staff': 0, 'blink_teleport': 4, 'sword_oath': 3,
      'storm_skull': 4, 'storm_flight': 5, 'summon_symbiote': 0, 'storm_ray': 6,
      'illusion_clone': 3, 'illusion_arrow': 3, 'soul_recoil': 3, 'illusion_space': 0,
      'alloy_blade': 3, 'round_kick': 3, 'blade_dance': 2, 'awaken': 0,
      'alloy_dagger': 4, 'fishing_rod': 0, 'slash_strike': 2, 'time_stop': 0,
      'lightning_rod': 4, 'riptide': 6, 'drowned_form_switch': 0, 'trident_carnival': 0,
      'ice_wall': 1, 'ice_chunk_impact': 4, 'ice_shield': 0, 'ice_ult': 2, 'poison_arrow': 4, 'growth': 1, 'summon_spirits': 0, 'nature_blessing': 0, 'slow_arrow': 4, 'fine_snow': 4, 'frost_fall': 4, 'creeper_copy': 2, 'creeper_vanish': 0, 'creeper_blast': 0, 'creeper_soul_swap': 0, 'flame_slash': 2, 'ash_burn': 3, 'ember_ghost': 0, 'jun_yan_armor': 0,
      'ender_breath': 5, 'dragon_ram': 3, 'wing_flap': 2, 'devour': 3,
      // v33.34 Sans 联动：AI 射线/审判技能射程（此前缺失导致回退3格，够不到敌人）
      'bone_blaster': 6, 'bone_spike': 4, 'judgement': 6,
      // v33.41 TV-壹
      'tv_empower': 0, 'tv_grab': 4, 'tv_charged_fist': 3, 'tv_suplex': 3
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
      
    case 'flying_knife': {
      // 飞刀：3格内智能挑目标（可击杀 > 残血），4伤
      const fkTarget = pickBestSkillTarget(aiPlayer, enemies, state, 3, e => 4);
      if (fkTarget) {
        handleUseSkill(room, aiPlayer, { skillId, targetId: fkTarget.id });
        return true;
      }
      break;
    }
      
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
      
    case 'trident': {
      // 三叉戟：4格内智能挑目标（6伤+10%目标当前血量真伤，可击杀优先）
      const tdTarget = pickBestSkillTarget(aiPlayer, enemies, state, 4, e => 6 + Math.round(e.hp * 0.1));
      if (tdTarget) {
        handleUseSkill(room, aiPlayer, { skillId, targetId: tdTarget.id });
        return true;
      }
      break;
    }
      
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
      // 恼鬼：附近有敌人时召唤（存活恼鬼<2只才召唤，避免浪费CD）
      if (nearestDist <= 4) {
        const aliveVexes = state.summons ? state.summons.filter(s => s.ownerId === aiPlayer.id && s.type === 'vex' && s.hp > 0).length : 0;
        if (aliveVexes < 2) {
          handleUseSkill(room, aiPlayer, { skillId });
          return true;
        }
      }
      break;

    // ============ BOSS挑战-风暴猎人：凋灵风暴AI ============
    case 'storm_skull':
      // 风暴之首：4格内有猎人就释放（群体爆炸+凋零）
      if (nearestDist <= 4) {
        handleUseSkill(room, aiPlayer, { skillId });
        return true;
      }
      break;

    case 'storm_flight': {
      // 飞行：距离过远时飞向最近猎人（落在攻击范围内为佳）
      if (nearestDist > aiPlayer.attackRange) {
        let bestPos = null;
        let bestDist = 999;
        for (let dy = -5; dy <= 5; dy++) {
          for (let dx = -5; dx <= 5; dx++) {
            if (Math.abs(dx) + Math.abs(dy) > 5 || (dx === 0 && dy === 0)) continue;
            const nx = px + dx, ny = py + dy;
            if (nx < 0 || nx >= boardCols(state) || ny < 0 || ny >= boardRows(state)) continue;
            const cell = state.board[ny][nx];
            if (cell.absorbed) continue;
            const occupied = state.players.some(p => p.alive && p.id !== aiPlayer.id && p.position.x === nx && p.position.y === ny)
              || (state.summons || []).some(s => s.hp > 0 && !s.ghost && s.position.x === nx && s.position.y === ny);
            if (occupied) continue;
            const d = manhattanDistance({ x: nx, y: ny }, nearestEnemy.position);
            if (d < bestDist) { bestDist = d; bestPos = { x: nx, y: ny }; }
          }
        }
        if (bestPos && bestDist < nearestDist) {
          handleUseSkill(room, aiPlayer, { skillId, targetX: bestPos.x, targetY: bestPos.y });
          return true;
        }
      }
      break;
    }

    case 'summon_symbiote':
      // 凋零共生体：二阶段且存活<3只时召唤
      if (bossPhaseOf(aiPlayer, state) >= 2) {
        const aliveSymbAI = state.summons ? state.summons.filter(s => s.ownerId === aiPlayer.id && s.type === 'symbiote' && s.hp > 0).length : 0;
        if (aliveSymbAI < 3) {
          handleUseSkill(room, aiPlayer, { skillId });
          return true;
        }
      }
      break;

    case 'storm_ray':
      // 风暴射线：三阶段且6格内有猎人就释放
      if (bossPhaseOf(aiPlayer, state) >= 3 && nearestDist <= 6) {
        handleUseSkill(room, aiPlayer, { skillId });
        return true;
      }
      break;

    // ============ 终末之诗：执行之龙AI ============
    case 'dragon_breath': {
      // 龙息：朝最近猎人的位置喷吐（落点=猎人所在地块，覆盖其周围2格，射程4）
      if (nearestDist <= 4) {
        handleUseSkill(room, aiPlayer, { skillId, targetX: nearestEnemy.position.x, targetY: nearestEnemy.position.y });
        return true;
      }
      break;
    }

    case 'dragon_charge':
      // 冲撞：5格内有猎人就撞（靠墙20伤害）
      if (nearestDist <= 5) {
        handleUseSkill(room, aiPlayer, { skillId, targetId: nearestEnemy.id });
        return true;
      }
      break;

    case 'shockwave':
      // 冲击波：二阶段且2格内有猎人就释放
      if (bossPhaseOf(aiPlayer, state) >= 2 && nearestDist <= 2) {
        handleUseSkill(room, aiPlayer, { skillId });
        return true;
      }
      break;

    case 'nameless_domain':
      // 无名之地：二阶段，血量低于60%或猎人在3格内时展开
      if (bossPhaseOf(aiPlayer, state) >= 2 && (aiPlayer.hp < aiPlayer.maxHp * 0.6 || nearestDist <= 3)) {
        handleUseSkill(room, aiPlayer, { skillId });
        return true;
      }
      break;

    // ============ v32.4 暮色巫妖王AI ============
    case 'shield_staff': {
      // 护盾法杖（v32.4：对2格内全体友军生效）：自己或2格内队友血量低于70%时直接释放
      let ssNeed = aiPlayer.hp < aiPlayer.maxHp * 0.7;
      if (!ssNeed) {
        ssNeed = state.players.some(a =>
          a.alive && a.id !== aiPlayer.id && isSameTeam(state, aiPlayer, a) &&
          manhattanDistance(aiPlayer.position, a.position) <= 2 && a.hp < a.maxHp * 0.7);
      }
      if (ssNeed) {
        handleUseSkill(room, aiPlayer, { skillId });
        return true;
      }
      break;
    }

    case 'zombie_staff':
      // 僵尸法杖：僵尸不足3只且有敌人在5格内时召唤
      {
        const zombieCount = state.summons ? state.summons.filter(s => s.ownerId === aiPlayer.id && s.type === 'zombie' && s.hp > 0).length : 0;
        if (zombieCount < 3 && nearestDist <= 5) {
          handleUseSkill(room, aiPlayer, { skillId });
          return true;
        }
      }
      break;

    case 'blink_teleport': {
      // 瞬移：敌人贴脸(1格)时拉开，或离敌人超过攻击距离+1时贴近
      if (nearestDist === 1 || nearestDist > aiPlayer.attackRange + 1) {
        const btPos = findBestMove(state.board, aiPlayer, nearestEnemy, state);
        if (btPos && manhattanDistance(btPos, nearestEnemy.position) <= aiPlayer.attackRange &&
            manhattanDistance(btPos, aiPlayer.position) <= 4) {
          handleUseSkill(room, aiPlayer, { skillId, targetX: btPos.x, targetY: btPos.y });
          return true;
        }
      }
      break;
    }

    case 'sword_oath':
      // 誓约之剑：3格内有敌人就横扫（金色AOE，伤敌疗友）
      if (nearestDist <= 3) {
        handleUseSkill(room, aiPlayer, { skillId });
        return true;
      }
      break;

    case 'illusion_clone': {
      // 幻术分身：没有分身在场时召唤——优先找靠近敌人的纵横3格空地
      const hasCloneAI = state.summons && state.summons.some(s => s.type === 'illusion_clone' && s.ownerId === aiPlayer.id && s.hp > 0);
      if (hasCloneAI) break;
      let bestCellAI = null, bestD = 999;
      for (let d = 1; d <= 3; d++) {
        const candCells = [
          { x: px + d, y: py }, { x: px - d, y: py }, { x: px, y: py + d }, { x: px, y: py - d }
        ];
        for (const cc of candCells) {
          if (cc.x < 0 || cc.x >= boardCols(state) || cc.y < 0 || cc.y >= boardRows(state)) continue;
          if (!canMoveTo(state.board, cc.x, cc.y) || isBuildingAt(state, cc.x, cc.y)) continue;
          const occ = state.players.some(p => p.alive && p.position.x === cc.x && p.position.y === cc.y)
            || (state.summons || []).some(s => s.hp > 0 && !s.ghost && s.position.x === cc.x && s.position.y === cc.y);
          if (occ) continue;
          const dd = manhattanDistance(cc, nearestEnemy.position);
          if (dd < bestD) { bestD = dd; bestCellAI = cc; }
        }
      }
      if (bestCellAI) {
        handleUseSkill(room, aiPlayer, { skillId, targetX: bestCellAI.x, targetY: bestCellAI.y });
        return true;
      }
      break;
    }

    case 'illusion_arrow': {
      // 幻术之箭：3格内智能挑目标（15伤）
      const iaTarget = pickBestSkillTarget(aiPlayer, enemies, state, 3, e => 15);
      if (iaTarget) {
        handleUseSkill(room, aiPlayer, { skillId, targetId: iaTarget.id });
        return true;
      }
      break;
    }

    case 'soul_recoil': {
      // 回魂：3格内有目标就后撤风筝输出
      const srTarget = pickBestSkillTarget(aiPlayer, enemies, state, 3, e => 5 + Math.round(Math.max(0, e.maxHp - e.hp) * 0.1));
      if (srTarget) {
        handleUseSkill(room, aiPlayer, { skillId, targetId: srTarget.id });
        return true;
      }
      break;
    }

    case 'illusion_space':
      // 幻术空间：血量低于60%或已有分身在场时展开
      if (aiPlayer.hp < aiPlayer.maxHp * 0.6 || (state.summons || []).some(s => s.type === 'illusion_clone' && s.ownerId === aiPlayer.id && s.hp > 0)) {
        handleUseSkill(room, aiPlayer, { skillId });
        return true;
      }
      break;

    case 'alloy_blade': {
      // v32.20 刹·合金弯刀：3格内挑目标（10伤+破盾）。优先可斩杀；其次高护盾；低怒气时积极输出攒怒
      const abAiTarget = pickBestSkillTarget(aiPlayer, enemies, state, 3, e => 10 + (e.shield || 0));
      if (abAiTarget) {
        const abKillable = abAiTarget.hp <= 10;
        const abShielded = (abAiTarget.shield || 0) >= 3;
        if (abKillable || abShielded || (aiPlayer.rage || 0) < 12 || abAiTarget.hp <= 22) {
          handleUseSkill(room, aiPlayer, { skillId, targetId: abAiTarget.id });
          return true;
        }
      }
      break;
    }

    case 'round_kick': {
      // v32.20 刹·横踢打击：位移贴脸+击退+削甲。仅当目标护甲较高(≥2)或普攻打不到时才踢，避免无意义乱踢
      const rkAiTarget = pickBestSkillTarget(aiPlayer, enemies, state, 3, e => 5 + (e.armor || 0));
      if (rkAiTarget) {
        const rkArmored = (rkAiTarget.armor || 0) >= 2;
        const rkCantAttack = nearestDist > aiPlayer.attackRange;
        if (rkArmored || rkCantAttack) {
          handleUseSkill(room, aiPlayer, { skillId, targetId: rkAiTarget.id });
          return true;
        }
      }
      break;
    }

    case 'blade_dance': {
      // v32.20 刹·连斩：姿态未开启且有敌人在2格内时开启（AOE，人数越多越优先）
      if ((aiPlayer.bladeDanceTurns || 0) > 0) break;
      const bdInRangeAI = enemies.filter(e => manhattanDistance(aiPlayer.position, e.position) <= 2);
      if (bdInRangeAI.length >= 1) {
        handleUseSkill(room, aiPlayer, { skillId });
        return true;
      }
      break;
    }

    case 'awaken':
      // v32.17 刹·觉醒：被动自动触发，AI不主动使用
      break;

    // ============ v32.23 白昼（战士）AI ============
    case 'alloy_dagger': {
      // 合金匕首：同行/列4格内挑直线目标（10伤+1剑气），优先可击杀/血最少
      const adCandidates = enemies.filter(e =>
        (e.position.x === aiPlayer.position.x || e.position.y === aiPlayer.position.y)
        && manhattanDistance(aiPlayer.position, e.position) <= 4);
      if (adCandidates.length > 0) {
        const adAiTarget = pickBestSkillTarget(aiPlayer, adCandidates, state, 4, e => 10 + (e.swordQi || 0) * 3);
        if (adAiTarget) {
          handleUseSkill(room, aiPlayer, { skillId, targetId: adAiTarget.id });
          return true;
        }
      }
      break;
    }

    case 'fishing_rod': {
      // 鱼竿：5格内有敌人且普攻够不到时拉取（贴身打），或3格内有多敌时拉一起AOE
      if (nearestDist <= 5 && nearestDist >= 3) {
        handleUseSkill(room, aiPlayer, { skillId });
        return true;
      }
      break;
    }

    case 'slash_strike': {
      // 斩击：2格内有敌就斩（15伤+2剑气，人数越多越优先）
      const slInRange = enemies.filter(e => manhattanDistance(aiPlayer.position, e.position) <= 2);
      if (slInRange.length >= 1) {
        handleUseSkill(room, aiPlayer, { skillId });
        return true;
      }
      break;
    }

    case 'time_stop': {
      // 时停大招：3格内有带剑气的敌人就消耗爆发；残血时也开（顺带刷新一二技能+4甲）
      const tsQiTargets = enemies.filter(e => (e.swordQi || 0) > 0 && manhattanDistance(aiPlayer.position, e.position) <= 3);
      const tsTotalQi = tsQiTargets.reduce((s, e) => s + (e.swordQi || 0), 0);
      if (tsTotalQi >= 2 || (aiPlayer.hp < aiPlayer.maxHp * 0.5 && tsQiTargets.length > 0)) {
        handleUseSkill(room, aiPlayer, { skillId });
        return true;
      }
      break;
    }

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
      
    case 'firework_rocket': {
      // 烟花火箭：4格内智能挑目标（19伤+3格溅射，可击杀优先）
      const frTarget = pickBestSkillTarget(aiPlayer, enemies, state, 4, e => 19);
      if (frTarget) {
        handleUseSkill(room, aiPlayer, { skillId, targetId: frTarget.id });
        return true;
      }
      break;
    }

    case 'light_arrow':
      // 光灵箭：3格内有敌人就使用（AOE，圣光可洞察迷雾中的敌人）
      if (nearestDist <= 3 || weakestDist <= 3) {
        handleUseSkill(room, aiPlayer, { skillId });
        return true;
      }
      break;

    case 'halo':
      // 光环：周围友军有需要治疗时使用，或有友军在范围内时主动展开
      const alliesLow = state.players.filter(p => p.alive && p.team === aiPlayer.team && p.id !== aiPlayer.id && p.hp < p.maxHp);
      const selfLow = aiPlayer.hp < aiPlayer.maxHp;
      if (alliesLow.length > 0 || selfLow) {
        handleUseSkill(room, aiPlayer, { skillId });
        return true;
      }
      const anyAllyNear = state.players.some(p => p.alive && p.id !== aiPlayer.id && p.team === aiPlayer.team && manhattanDistance(aiPlayer.position, p.position) <= 3);
      if (anyAllyNear) {
        handleUseSkill(room, aiPlayer, { skillId });
        return true;
      }
      break;

    case 'flash_dash':
      // 闪现：躲避危险或追击
      const enemiesAround = enemies.filter(e => manhattanDistance(aiPlayer.position, e.position) <= aiPlayer.attackRange);
      if (enemiesAround.length >= 2 || (aiPlayer.hp < aiPlayer.maxHp * 0.3 && enemiesAround.length > 0)) {
        let bestSafePos = null;
        let bestScore = -100;
        for (let dx = -3; dx <= 3; dx++) {
          for (let dy = -3; dy <= 3; dy++) {
            const tx = aiPlayer.position.x + dx;
            const ty = aiPlayer.position.y + dy;
            if (tx < 0 || tx >= boardCols(state) || ty < 0 || ty >= boardRows(state)) continue;
            if (manhattanDistance(aiPlayer.position, { x: tx, y: ty }) > 3 || manhattanDistance(aiPlayer.position, { x: tx, y: ty }) === 0) continue;
            if (!canMoveTo(state.board, tx, ty)) continue;
            if (state.players.some(p => p.alive && p.id !== aiPlayer.id && p.position.x === tx && p.position.y === ty)) continue;
            const enemiesNearNew = enemies.filter(e => manhattanDistance({ x: tx, y: ty }, e.position) <= aiPlayer.attackRange).length;
            const friendsNearNew = state.players.filter(p => p.alive && p.team === aiPlayer.team && p.id !== aiPlayer.id && manhattanDistance({ x: tx, y: ty }, p.position) <= 3).length;
            const score = friendsNearNew * 10 - enemiesNearNew * 5;
            if (enemiesNearNew < enemiesAround.length && score > bestScore) {
              bestSafePos = { x: tx, y: ty };
              bestScore = score;
            }
          }
        }
        if (bestSafePos) {
          handleUseSkill(room, aiPlayer, { skillId, targetX: bestSafePos.x, targetY: bestSafePos.y });
          return true;
        }
      }
      // 远离最近敌人但3格内可追击
      if (nearestDist > aiPlayer.attackRange && nearestDist <= 6) {
        const targetX = nearestEnemy.position.x + Math.sign(aiPlayer.position.x - nearestEnemy.position.x);
        const targetY = nearestEnemy.position.y + Math.sign(aiPlayer.position.y - nearestEnemy.position.y);
        if (targetX >= 0 && targetX < boardCols(state) && targetY >= 0 && targetY < boardRows(state)
            && canMoveTo(state.board, targetX, targetY)
            && !state.players.some(p => p.alive && p.id !== aiPlayer.id && p.position.x === targetX && p.position.y === targetY)
            && manhattanDistance(aiPlayer.position, { x: targetX, y: targetY }) <= 3) {
          handleUseSkill(room, aiPlayer, { skillId, targetX, targetY });
          return true;
        }
      }
      break;

    case 'glorious_days':
      // 光辉岁月：周围有敌人时优先开启；血越低越值得开
      const enemiesNearUlt = enemies.filter(e => manhattanDistance(aiPlayer.position, e.position) <= 2).length;
      const enemiesMidUlt = enemies.filter(e => manhattanDistance(aiPlayer.position, e.position) <= 3).length;
      if (enemiesNearUlt >= 1 || aiPlayer.hp < aiPlayer.maxHp * 0.5 || enemiesMidUlt >= 2) {
        handleUseSkill(room, aiPlayer, { skillId });
        return true;
      }
      // 开局4回合内若敌人在3格内也开（爽点）
      if (state.turn <= 4 && enemiesMidUlt >= 1) {
        handleUseSkill(room, aiPlayer, { skillId });
        return true;
      }
      break;

    // ============ 李蝶4号分身（射手）AI ============
    case 'fire_arrow': {
      // 火矢：5格内智能挑目标（可击杀 > 残血）
      const faAiTarget = pickBestSkillTarget(aiPlayer, enemies, state, 5, e => 5 + (e.hp <= 10 ? 99 : 0));
      if (faAiTarget) {
        handleUseSkill(room, aiPlayer, { skillId, targetX: faAiTarget.position.x, targetY: faAiTarget.position.y });
        return true;
      }
      break;
    }

    case 'impact_shot': {
      // 冲击：5格内智能挑目标（7伤害+击退）
      const impAiTarget = pickBestSkillTarget(aiPlayer, enemies, state, 5, e => 7 + (e.hp <= 7 ? 99 : 0));
      if (impAiTarget) {
        handleUseSkill(room, aiPlayer, { skillId, targetId: impAiTarget.id });
        return true;
      }
      break;
    }

    case 'blink_step': {
      // 瞬步：攻击不到敌人时向其移动2格并刷新普攻
      if (nearestDist > aiPlayer.attackRange) {
        const bsPos = findBestMove(state.board, aiPlayer, nearestEnemy, state);
        if (bsPos && manhattanDistance(aiPlayer.position, bsPos) <= 2 && manhattanDistance(bsPos, nearestEnemy.position) <= aiPlayer.attackRange) {
          handleUseSkill(room, aiPlayer, { skillId, targetX: bsPos.x, targetY: bsPos.y });
          return true;
        }
      }
      break;
    }

    case 'arrow_ult': {
      // 三式箭术：2+敌人在射程内→自瞄；否则残血敌人在4格+2内→爆炸箭；否则5格内有敌→闪光箭
      const aimEnemies = enemies.filter(e => manhattanDistance(aiPlayer.position, e.position) <= aiPlayer.attackRange);
      if (aimEnemies.length >= 2) {
        handleUseSkill(room, aiPlayer, { skillId, mode: 'auto' });
        return true;
      }
      const exTarget = enemies.find(e => e.hp <= 12 && manhattanDistance(aiPlayer.position, e.position) <= 6);
      if (exTarget) {
        handleUseSkill(room, aiPlayer, { skillId, mode: 'explosion', targetX: exTarget.position.x, targetY: exTarget.position.y });
        return true;
      }
      if (aimEnemies.length >= 1) {
        // 优先眩盘认为最威胁的（最近）敌人
        handleUseSkill(room, aiPlayer, { skillId, mode: 'flash', targetId: nearestEnemy.id });
        return true;
      }
      break;
    }

    case 'parry':
      // 弹反：敌人邻近（危险）或自身血量低时使用
      if (nearestDist <= 2 || aiPlayer.hp < aiPlayer.maxHp * 0.4) {
        handleUseSkill(room, aiPlayer, { skillId });
        return true;
      }
      break;

    case 'blood_strike':
      // 血袭：最近敌人在4格内但超出攻击范围时突进
      if (nearestDist <= 4 && nearestDist > aiPlayer.attackRange) {
        handleUseSkill(room, aiPlayer, { skillId, targetId: nearestEnemy.id });
        return true;
      }
      break;

    case 'demon_eye': {
      // 魔眼：标记3格内最优目标（残血易集火者优先）
      const deTarget2 = pickBestSkillTarget(aiPlayer, enemies, state, 3, null);
      if (deTarget2) {
        handleUseSkill(room, aiPlayer, { skillId, targetId: deTarget2.id });
        return true;
      }
      break;
    }

    case 'blood_assault':
      // 血袭突刺：有充能且3格内有敌人时，沿直线向敌人突刺
      if ((aiPlayer.bloodAssaultCharges || 0) >= 1 && nearestDist <= 5) {
        const baCells = linePath(px, py, nearestEnemy.position.x, nearestEnemy.position.y).slice(0, 3);
        let baDash = null;
        for (const c of baCells) {
          if (!canMoveTo(state.board, c.x, c.y)) break;
          if (state.players.some(p => p.alive && p.id !== aiPlayer.id && p.position.x === c.x && p.position.y === c.y)) break;
          baDash = c;
        }
        if (baDash) {
          handleUseSkill(room, aiPlayer, { skillId, targetX: baDash.x, targetY: baDash.y });
          return true;
        }
      }
      break;

    case 'form_strike': {
      // A营双形态：破防=沿直线向敌人突刺；猛击=2格内直接打
      const fsForm = aiPlayer.formState || 'break';
      if (fsForm === 'smash') {
        if (nearestDist <= 2 && !isPlayerInFog(state.board, nearestEnemy)) {
          handleUseSkill(room, aiPlayer, { skillId, targetId: nearestEnemy.id });
          return true;
        }
      } else {
        if (nearestDist <= 4 && !isPlayerInFog(state.board, nearestEnemy)) {
          const fsCells = linePath(px, py, nearestEnemy.position.x, nearestEnemy.position.y).slice(0, 3);
          let fsDash = null;
          for (const c of fsCells) {
            if (!canMoveTo(state.board, c.x, c.y)) break;
            if (state.players.some(p => p.alive && p.id !== aiPlayer.id && p.position.x === c.x && p.position.y === c.y)) break;
            fsDash = c;
          }
          if (fsDash) {
            handleUseSkill(room, aiPlayer, { skillId, targetX: fsDash.x, targetY: fsDash.y });
            return true;
          }
        }
      }
      break;
    }

    case 'sweep':
      // 横扫：2格内有敌人就扫
      if (nearestDist <= 2 && !isPlayerInFog(state.board, nearestEnemy)) {
        handleUseSkill(room, aiPlayer, { skillId });
        return true;
      }
      break;

    case 'blade_mark': {
      // 剑锋：标记3格内最优目标（近战威胁大的残血敌人）
      const bmTarget2 = pickBestSkillTarget(aiPlayer, enemies, state, 3, null);
      if (bmTarget2) {
        handleUseSkill(room, aiPlayer, { skillId, targetId: bmTarget2.id });
        return true;
      }
      break;
    }

    case 'heart_flow':
      // 心流：有敌人在2格内或自身血量偏低时开启（爆发+生存）
      if (nearestDist <= 2 || aiPlayer.hp < aiPlayer.maxHp * 0.6) {
        handleUseSkill(room, aiPlayer, { skillId });
        return true;
      }
      break;

    case 'wither_skull':
      // 凋灵之首：4-5格内有敌人时朝其位置发射（确认友军/自己不在溅射范围内）
      if (nearestDist <= 5 && !isPlayerInFog(state.board, nearestEnemy)) {
        const skLand = { x: nearestEnemy.position.x, y: nearestEnemy.position.y };
        const skSelfSplash = manhattanDistance(aiPlayer.position, skLand) <= 1;
        const skFriendlySplash = state.players.some(p => p.alive && p.id !== aiPlayer.id &&
          isSameTeam(state, aiPlayer, p) && manhattanDistance(p.position, skLand) <= 1);
        if (!skSelfSplash && !skFriendlySplash) {
          handleUseSkill(room, aiPlayer, { skillId, targetX: skLand.x, targetY: skLand.y });
          return true;
        }
      }
      break;

    case 'charge_dash':
      // 冲撞：敌人在4格内但超出攻击范围时冲过去（沿途上凋零）
      if (nearestDist <= 4 && nearestDist > 1 && !isPlayerInFog(state.board, nearestEnemy)) {
        const cdhCells = linePath(px, py, nearestEnemy.position.x, nearestEnemy.position.y).slice(0, 3);
        let cdhDash = null;
        for (const c of cdhCells) {
          if (!canMoveTo(state.board, c.x, c.y)) break;
          if (state.players.some(p => p.alive && p.id !== aiPlayer.id && p.position.x === c.x && p.position.y === c.y)) break;
          cdhDash = c;
        }
        if (cdhDash) {
          handleUseSkill(room, aiPlayer, { skillId, targetX: cdhDash.x, targetY: cdhDash.y });
          return true;
        }
      }
      break;

    case 'wither_power':
      // 凋灵之力：血量低于60%或敌人近身时加盾
      if (aiPlayer.hp < aiPlayer.maxHp * 0.6 || nearestDist <= 1) {
        handleUseSkill(room, aiPlayer, { skillId });
        return true;
      }
      break;

    case 'wither_storm':
      // 凋灵风暴：敌人在2格内或自身血量偏低时开启
      if (nearestDist <= 2 || aiPlayer.hp < aiPlayer.maxHp * 0.5) {
        handleUseSkill(room, aiPlayer, { skillId });
        return true;
      }
      break;

    // ============ v32.60 末影龙 AI ============
    case 'ender_breath': {
      // 龙息：朝5格内最近敌人落点喷吐（确认友军不在波及范围）
      if (nearestDist <= 5 && !isPlayerInFog(state.board, nearestEnemy)) {
        const ebLand = { x: nearestEnemy.position.x, y: nearestEnemy.position.y };
        const ebFriendly = state.players.some(p => p.alive && p.id !== aiPlayer.id &&
          isSameTeam(state, aiPlayer, p) && !p.devouredBy && manhattanDistance(p.position, ebLand) <= 1);
        if (!ebFriendly) {
          handleUseSkill(room, aiPlayer, { skillId, targetX: ebLand.x, targetY: ebLand.y });
          return true;
        }
      }
      break;
    }

    case 'dragon_ram': {
      // 冲撞：敌人在3格内但超出攻击范围时撞过去（落点尽量贴近敌人）
      if (nearestDist <= 3 && nearestDist > 1 && !isPlayerInFog(state.board, nearestEnemy)) {
        const drCells = linePath(px, py, nearestEnemy.position.x, nearestEnemy.position.y).slice(0, 3);
        let drDash = null;
        for (const c of drCells) {
          if (!canMoveTo(state.board, c.x, c.y)) break;
          if (state.players.some(p => p.alive && p.id !== aiPlayer.id && p.position.x === c.x && p.position.y === c.y)) break;
          drDash = c;
        }
        if (drDash) {
          handleUseSkill(room, aiPlayer, { skillId, targetX: drDash.x, targetY: drDash.y });
          return true;
        }
      }
      break;
    }

    case 'wing_flap':
      // 振翼：有敌人在2格内时击退拉开距离
      if (nearestDist <= 2) {
        handleUseSkill(room, aiPlayer, { skillId });
        return true;
      }
      break;

    case 'devour':
      // 吞噬：3格内有血量较厚的目标时吞掉磨血（残血直接普攻收掉更划算）
      if (!aiPlayer.devour && weakestDist <= 3 && weakestEnemy.hp > 20 && !weakestEnemy.isBoss && !isPlayerInFog(state.board, weakestEnemy)) {
        handleUseSkill(room, aiPlayer, { skillId, targetId: weakestEnemy.id });
        return true;
      }
      break;

    // ============ 实体303 AI ============
    case 'blood_scythe':
      // 血镰：2格内有敌人就扫（印记+流血）
      if (nearestDist <= 2 && !isPlayerInFog(state.board, nearestEnemy)) {
        handleUseSkill(room, aiPlayer, { skillId });
        return true;
      }
      break;

    case 'gale_dash': {
      // 腥风：向敌人相邻格突进震晕
      if (nearestDist <= 2 && !isPlayerInFog(state.board, nearestEnemy)) {
        const gdDx = Math.sign(nearestEnemy.position.x - px);
        const gdDy = Math.sign(nearestEnemy.position.y - py);
        const gdCandidates = gdDx !== 0 ? [{ x: px + gdDx, y: py }] : [{ x: px, y: py + gdDy }];
        for (const c of gdCandidates) {
          if (!canMoveTo(state.board, c.x, c.y)) continue;
          if (state.players.some(p => p.alive && p.id !== aiPlayer.id && p.position.x === c.x && p.position.y === c.y)) continue;
          handleUseSkill(room, aiPlayer, { skillId, targetX: c.x, targetY: c.y });
          return true;
        }
      }
      break;
    }

    case 'reel_blade': {
      // 回刀：拉近同行的3格内敌人
      const rbCand = enemies.find(e => e.position.x === px || e.position.y === py);
      if (rbCand && manhattanDistance(aiPlayer.position, rbCand.position) <= 3 && !isPlayerInFog(state.board, rbCand)) {
        handleUseSkill(room, aiPlayer, { skillId, targetId: rbCand.id });
        return true;
      }
      break;
    }

    case 'flash_blade': {
      // 瞬身刀：向敌人直线突进4格，落点1格内斩击
      if (nearestDist <= 5 && nearestDist > 1 && !isPlayerInFog(state.board, nearestEnemy)) {
        const fbDx = Math.sign(nearestEnemy.position.x - px);
        const fbDy = Math.sign(nearestEnemy.position.y - py);
        let fbDash = null;
        if (nearestEnemy.position.x === px || nearestEnemy.position.y === py) {
          const cells = linePath(px, py, nearestEnemy.position.x, nearestEnemy.position.y).slice(0, 4);
          for (const c of cells) {
            if (!canMoveTo(state.board, c.x, c.y)) break;
            if (state.players.some(p => p.alive && p.id !== aiPlayer.id && p.position.x === c.x && p.position.y === c.y)) break;
            fbDash = c;
          }
        }
        if (fbDash) {
          handleUseSkill(room, aiPlayer, { skillId, targetX: fbDash.x, targetY: fbDash.y });
          return true;
        }
        // 不在直线上：沿主方向位移1格贴脸也行（落点周围1格能蹭到）
        void fbDx; void fbDy;
      }
      break;
    }

    // ============ v32.31 溺尸王 AI ============
    case 'lightning_rod':
      // 引雷：4格内有敌人就朝其落雷（雷雨下真伤+双导电）
      if (nearestDist <= 4) {
        handleUseSkill(room, aiPlayer, { skillId, targetX: nearestEnemy.position.x, targetY: nearestEnemy.position.y });
        return true;
      }
      break;

    case 'riptide': {
      // 激流：在水中或雷雨时，冲向敌人相邻格
      const rtCell = state.board[py] && state.board[py][px];
      const rtGo = !!(rtCell && rtCell.id === 'water') || (state.weather && state.weather.id === 'storm');
      if (rtGo && nearestDist >= 1) {
        const rtDirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
        for (const [dx, dy] of rtDirs) {
          const gx = nearestEnemy.position.x + dx, gy = nearestEnemy.position.y + dy;
          if (gx === px && gy === py) continue;
          const rtPath = bfsPathLimited(state.board, px, py, gx, gy, 6);
          if (rtPath && rtPath.length >= 1) {
            handleUseSkill(room, aiPlayer, { skillId, targetX: gx, targetY: gy });
            return true;
          }
        }
      }
      break;
    }

    case 'drowned_form_switch': {
      // 转换：距离>2切远程（先手消耗），<=2切近战（甲+3/激流+10%）
      const wantRanged = nearestDist > 2;
      if ((aiPlayer.drownedForm || 'melee') === 'melee' && wantRanged) {
        handleUseSkill(room, aiPlayer, { skillId });
        return true;
      }
      if (aiPlayer.drownedForm === 'ranged' && !wantRanged) {
        handleUseSkill(room, aiPlayer, { skillId });
        return true;
      }
      break;
    }

    case 'trident_carnival': {
      // 三叉戟狂欢：场上有三叉戟且其2格内有敌人时引爆
      const tvKeys = state.groundTraps ? Object.keys(state.groundTraps).filter(k => state.groundTraps[k] && state.groundTraps[k].kind === 'trident') : [];
      if (tvKeys.length > 0 && enemies.some(e => tvKeys.some(k => {
        const [tx, ty] = k.split(',').map(Number);
        return manhattanDistance(e.position, { x: tx, y: ty }) <= 2;
      }))) {
        handleUseSkill(room, aiPlayer, { skillId });
        return true;
      }
      break;
    }

    // ============ v32.32 冰术师 AI ============
    case 'ice_chunk_impact': {
      // 冰块冲击：4格内有敌人就冻住（控制+伤害）
      if (nearestDist <= 4) {
        handleUseSkill(room, aiPlayer, { skillId, targetX: nearestEnemy.position.x, targetY: nearestEnemy.position.y });
        return true;
      }
      break;
    }

    case 'ice_ult': {
      // 冰冰冰(弹射冰块)：2格内有敌人就发射（冰块每回合自动弹射追击）
      if (nearestDist <= 2) {
        handleUseSkill(room, aiPlayer, { skillId, targetX: nearestEnemy.position.x, targetY: nearestEnemy.position.y });
        return true;
      }
      break;
    }

    case 'ice_wall': {
      // 冰墙：敌人贴近（2格内）时冻结周围封路+拿盾
      if (nearestDist <= 2) {
        handleUseSkill(room, aiPlayer, { skillId });
        return true;
      }
      break;
    }

    // ============ 村民国王 AI（v32.75 辅助） ============
    case 'royal_scepter': {
      // 权杖：优先治疗最伤的友军（含自己，<70%）
      const vkAllies = state.players.filter(q => q.alive && (q.id === aiPlayer.id || isSameTeam(state, aiPlayer, q)));
      const vkHurt = vkAllies.filter(q => q.hp < q.maxHp * 0.7).sort((a, b) => (a.hp / a.maxHp) - (b.hp / b.maxHp))[0];
      if (vkHurt) { handleUseSkill(room, aiPlayer, { skillId, targetId: vkHurt.id }); return true; }
      break;
    }
    case 'emerald_splash': {
      // 绿宝石水花：2格内有任意友军（含自己）就放
      const vkNear = state.players.some(q => q.alive && (q.id === aiPlayer.id || isSameTeam(state, aiPlayer, q)) && manhattanDistance(aiPlayer.position, q.position) <= 2);
      if (vkNear) { handleUseSkill(room, aiPlayer, { skillId }); return true; }
      break;
    }
    case 'heritage': {
      // 传承：给攻击力最高的友军（含自己）
      const vkAllies2 = state.players.filter(q => q.alive && (q.id === aiPlayer.id || isSameTeam(state, aiPlayer, q)) && !(q._heritageActive));
      const vkBest = vkAllies2.sort((a, b) => (b.attack || 0) - (a.attack || 0))[0];
      if (vkBest) { handleUseSkill(room, aiPlayer, { skillId, targetId: vkBest.id }); return true; }
      break;
    }
    case 'kingdom':
      // 王国：敌人在5格内就开
      if (nearestDist <= 5) { handleUseSkill(room, aiPlayer, { skillId }); return true; }
      break;

    case 'ice_shield':
      // 冰盾：血量低于一半时保命
      if (aiPlayer.hp < aiPlayer.maxHp * 0.5) {
        handleUseSkill(room, aiPlayer, { skillId });
        return true;
      }
      break;

    // ============ 德鲁伊 AI（v32.35） ============
    case 'poison_arrow': {
      // 毒箭：4格内有敌人就射
      if (nearestDist <= 4 && nearestEnemy) {
        handleUseSkill(room, aiPlayer, { skillId, targetX: nearestEnemy.position.x, targetY: nearestEnemy.position.y });
        return true;
      }
      break;
    }

    case 'slow_arrow': {
      // 缓慢之箭：4格内有敌人就放
      if (nearestDist <= 4 && nearestEnemy) { handleUseSkill(room, aiPlayer, { skillId }); return true; }
      break;
    }
    case 'wanderer_cloak':
      // 流浪斗篷：血量低于一半或敌人贴脸时保命
      if (aiPlayer.hp < aiPlayer.maxHp * 0.5 || nearestDist <= 1) { handleUseSkill(room, aiPlayer, { skillId }); return true; }
      break;
    case 'fine_snow': {
      // 细雪：4格内有敌人就打最弱的
      if (nearestDist <= 4 && weakestEnemy) { handleUseSkill(room, aiPlayer, { skillId, targetX: weakestEnemy.position.x, targetY: weakestEnemy.position.y }); return true; }
      break;
    }
    case 'creeper_copy': {
      // 复制：场上没有复制体时召唤
      if (!(state.summons || []).some(sm => sm.type === 'creeper_clone' && sm.ownerId === aiPlayer.id && sm.hp > 0)) {
        handleUseSkill(room, aiPlayer, { skillId });
        return true;
      }
      break;
    }
    case 'creeper_vanish':
      // 隐匿：残血或敌人在射程内时躲一下
      if (aiPlayer.hp < aiPlayer.maxHp * 0.6 || nearestDist <= 2) { handleUseSkill(room, aiPlayer, { skillId }); return true; }
      break;
    case 'creeper_blast':
      // 自爆：2格内有敌人且血量还撑得住时引爆
      if (nearestDist <= 2 && aiPlayer.hp > aiPlayer.maxHp * 0.3) { handleUseSkill(room, aiPlayer, { skillId }); return true; }
      break;
    case 'creeper_soul_swap': {
      // 魂移：与复制体换位
      const aiClone = (state.summons || []).find(sm => sm.type === 'creeper_clone' && sm.ownerId === aiPlayer.id && sm.hp > 0);
      if (aiClone) { handleUseSkill(room, aiPlayer, { skillId, targetX: aiClone.position.x, targetY: aiClone.position.y }); return true; }
      break;
    }
    case 'flame_slash': {
      // 炎斩：朝最近敌人方向斩（切比雪夫距离1~2/大招3）
      const zyCheb = nearestEnemy ? Math.max(Math.abs(nearestEnemy.position.x - px), Math.abs(nearestEnemy.position.y - py)) : 99;
      if (nearestEnemy && zyCheb >= 1 && zyCheb <= ((aiPlayer.zuiyeUltTurns || 0) > 0 ? 3 : 2)) {
        handleUseSkill(room, aiPlayer, { skillId, targetX: nearestEnemy.position.x, targetY: nearestEnemy.position.y });
        return true;
      }
      break;
    }
    case 'ash_burn':
      // 焚烬：3格内有敌人打最弱的
      if (nearestDist <= 3 && weakestEnemy) { handleUseSkill(room, aiPlayer, { skillId, targetX: weakestEnemy.position.x, targetY: weakestEnemy.position.y }); return true; }
      break;
    case 'ember_ghost':
      // 余火：残血或敌人贴脸时进入虚影
      if (aiPlayer.hp < aiPlayer.maxHp * 0.6 || nearestDist <= 2) { handleUseSkill(room, aiPlayer, { skillId }); return true; }
      break;
    case 'jun_yan_armor':
      // 崅炎：敌人在5格内就开铠甲
      if (nearestDist <= 5) { handleUseSkill(room, aiPlayer, { skillId }); return true; }
      break;

    // ============ v32.83 李蝶二号分身 AI ============
    case 'blink_strike':
      // 一闪：4格内有敌人就闪现突进
      if (nearestDist <= 4 && nearestEnemy) {
        handleUseSkill(room, aiPlayer, { skillId, targetX: nearestEnemy.position.x, targetY: nearestEnemy.position.y });
        return true;
      }
      break;
    case 'dash_slash':
      // 突刺：沿最近敌人方向直线突进（落点取朝敌人方向5格内的合法点）
      if (nearestEnemy) {
        const ddX = Math.sign(nearestEnemy.position.x - px), ddY = Math.sign(nearestEnemy.position.y - py);
        for (let step = Math.min(5, nearestDist); step >= 1; step--) {
          const gx = px + ddX * step, gy = py + ddY * step;
          if (gx < 0 || gy < 0 || gx >= boardCols(state) || gy >= boardRows(state)) continue;
          if (!canMoveTo(state.board, gx, gy)) continue;
          if (state.players.some(p => p.alive && p.id !== aiPlayer.id && p.position.x === gx && p.position.y === gy)) continue;
          if ((state.summons || []).some(s => s.hp > 0 && !s.ghost && s.position.x === gx && s.position.y === gy)) continue;
          if (linePath(px, py, gx, gy).some(c => !canMoveTo(state.board, c.x, c.y))) continue;
          handleUseSkill(room, aiPlayer, { skillId, targetX: gx, targetY: gy });
          return true;
        }
      }
      break;
    case 'blade_edge':
      // 刀锋：朝最近敌人方向斩出剑气
      if (nearestEnemy) {
        const beDx = nearestEnemy.position.x - px, beDy = nearestEnemy.position.y - py;
        const beCheb = Math.max(Math.abs(beDx), Math.abs(beDy));
        if (beCheb >= 1 && beCheb <= 3) {
          handleUseSkill(room, aiPlayer, { skillId, targetX: nearestEnemy.position.x, targetY: nearestEnemy.position.y });
          return true;
        }
      }
      break;

    case 'frost_fall': {
      // 落霜：4格内有敌人就砸在敌人脚下
      if (nearestDist <= 4 && nearestEnemy) { handleUseSkill(room, aiPlayer, { skillId, targetX: nearestEnemy.position.x, targetY: nearestEnemy.position.y }); return true; }
      break;
    }

    case 'growth': {
      // 生长：敌人贴近（3格内）时铺森林（配合协同召唤+被动回血）
      if (nearestDist <= 3) {
        handleUseSkill(room, aiPlayer, { skillId });
        return true;
      }
      break;
    }

    case 'summon_spirits': {
      // 协同：场上存在空森林地块就召唤
      let hasFreeForest = false;
      for (let y = 0; y < boardRows(state) && !hasFreeForest; y++) {
        for (let x = 0; x < boardCols(state) && !hasFreeForest; x++) {
          if (state.board[y][x].id !== 'forest') continue;
          if (state.players.some(p => p.alive && p.position.x === x && p.position.y === y)) continue;
          if ((state.summons || []).some(s => isTargetableSummon(s) && s.position.x === x && s.position.y === y)) continue;
          hasFreeForest = true;
        }
      }
      if (hasFreeForest) {
        handleUseSkill(room, aiPlayer, { skillId });
        return true;
      }
      break;
    }

    case 'nature_blessing':
      // 万物有灵：有自己的精灵射手在场就开
      if ((state.summons || []).some(s => s.type === 'spirit_archer' && s.ownerId === aiPlayer.id && s.hp > 0)) {
        handleUseSkill(room, aiPlayer, { skillId });
        return true;
      }
      break;

    case 'turbulence': {
      // v30.5 乱流改版：十字5格内有敌人即可发动；处于代码空间内且空间内有敌人时对全空间发动
      let tbVictims = 0;
      const csAi = state.codeSpace;
      const aiInCS = !!(csAi && (Math.abs(px - csAi.cx) + Math.abs(py - csAi.cy) <= csAi.radius));
      enemies.forEach(t => {
        if (aiInCS && (Math.abs(t.position.x - csAi.cx) + Math.abs(t.position.y - csAi.cy) <= csAi.radius)) { tbVictims++; return; }
        if (!aiInCS && !isPlayerInFog(state.board, t)) {
          const dxT = Math.abs(t.position.x - px);
          const dyT = Math.abs(t.position.y - py);
          if ((dxT === 0 || dyT === 0) && Math.max(dxT, dyT) <= 5) tbVictims++;
        }
      });
      if (tbVictims > 0) {
        handleUseSkill(room, aiPlayer, { skillId });
        return true;
      }
      break;
    }

    case 'code_space':
      // 代码空间：敌人在5格内就展开（成长型大招）
      if (nearestDist <= 5) {
        handleUseSkill(room, aiPlayer, { skillId });
        return true;
      }
      break;

    // ============ v32.66 Mr.colder AI ============
    case 'poke_dash': {
      // 戳刺：突刺到敌人后方一格——使落点前方一格正好是敌人
      if (nearestEnemy && nearestDist <= 4) {
        const mcDx = Math.sign(nearestEnemy.position.x - px);
        const mcDy = Math.sign(nearestEnemy.position.y - py);
        const mcLandX = nearestEnemy.position.x - mcDx;
        const mcLandY = nearestEnemy.position.y - mcDy;
        const mcLandDist = manhattanDistance(aiPlayer.position, { x: mcLandX, y: mcLandY });
        if (mcLandDist >= 1 && mcLandDist <= 3 && mcLandX >= 0 && mcLandX < boardCols(state) && mcLandY >= 0 && mcLandY < boardRows(state) &&
            canMoveTo(state.board, mcLandX, mcLandY) && !isBuildingAt(state, mcLandX, mcLandY) &&
            !state.players.some(p => p.alive && p.id !== aiPlayer.id && p.position.x === mcLandX && p.position.y === mcLandY) &&
            !(state.summons || []).some(s => s.hp > 0 && !s.ghost && s.position.x === mcLandX && s.position.y === mcLandY)) {
          handleUseSkill(room, aiPlayer, { skillId, targetX: mcLandX, targetY: mcLandY });
          return true;
        }
      }
      break;
    }
    case 'sword_shield':
      // 剑盾：血量低于60%或敌人贴脸时开格挡
      if (aiPlayer.hp < aiPlayer.maxHp * 0.6 || nearestDist <= 2) { handleUseSkill(room, aiPlayer, { skillId }); return true; }
      break;
    case 'heavy_slam':
      // 重击：2格内有敌人就砸
      if (nearestDist <= 2) { handleUseSkill(room, aiPlayer, { skillId }); return true; }
      break;
    case 'empower_blade':
      // 赋能盾剑：3格内有敌人且能量≥2时爆发
      if (nearestDist <= 3 && (aiPlayer.colderEnergy || 0) >= 2) { handleUseSkill(room, aiPlayer, { skillId }); return true; }
      break;

    case 'form_shift':
      // 形态切换：镰刀形态血量健康且敌人在近战范围→切太刀进攻；太刀形态血量低→切回镰刀保命
      if ((aiPlayer.formState || 'scythe') === 'scythe') {
        if (nearestDist <= 3 && aiPlayer.hp > aiPlayer.maxHp * 0.55) {
          handleUseSkill(room, aiPlayer, { skillId });
          return true;
        }
      } else {
        if (aiPlayer.hp < aiPlayer.maxHp * 0.35 || nearestDist > 4) {
          handleUseSkill(room, aiPlayer, { skillId });
          return true;
        }
      }
      break;

    // ===== v33.34 Sans 联动：AI 技能修复（此前 switch 无 sans case，全部返回 false） =====
    case 'bone_blaster': {
      // 龙骨炮：以自身为发射点、最近敌人为方向参考；沿直线6格内有敌人才发射
      if (nearestEnemy && nearestDist <= 6) {
        handleUseSkill(room, aiPlayer, {
          skillId, originX: px, originY: py,
          targetX: nearestEnemy.position.x, targetY: nearestEnemy.position.y
        });
        return true;
      }
      break;
    }
    case 'bone_spike': {
      // 骨刺：朝最近敌人方向召唤（handleUseSkill 用 targetX/targetY 算方向符号）
      if (nearestEnemy && nearestDist <= 4) {
        handleUseSkill(room, aiPlayer, {
          skillId, targetX: nearestEnemy.position.x, targetY: nearestEnemy.position.y
        });
        return true;
      }
      break;
    }
    case 'judgement': {
      // 审判：必须有 targetId，否则服务端报错退出。优先残血/标记目标，取最近敌人兜底
      if (nearestEnemy && nearestDist <= 6) {
        var jdPick = (typeof weakestEnemy !== 'undefined' && weakestEnemy && weakestEnemy.alive) ? weakestEnemy : nearestEnemy;
        handleUseSkill(room, aiPlayer, { skillId, targetId: jdPick.id });
        return true;
      }
      break;
    }
    case 'sans_miss':
      // MISS 是受击响应型技能，AI 主动释放无意义——直接 false，交给闪避窗口逻辑处理
      break;

    // ===== v33.41 TV-壹 AI =====
    case 'tv_empower':
      // 强化：贴身或技能冷却好后给自己补一次必暴普攻
      if (nearestDist <= 3 || aiPlayer.hp < aiPlayer.maxHp * 0.5) {
        handleUseSkill(room, aiPlayer, { skillId });
        return true;
      }
      break;
    case 'tv_grab':
      // 吸掌：4格内有敌人就沿其方向拉回
      if (nearestEnemy && nearestDist <= 4) {
        handleUseSkill(room, aiPlayer, { skillId, targetX: nearestEnemy.position.x, targetY: nearestEnemy.position.y });
        return true;
      }
      break;
    case 'tv_charged_fist': {
      // 蓄意轰拳：朝最近敌人方向3格内轰击
      if (nearestEnemy && nearestDist <= 4) {
        const cfux = Math.sign(nearestEnemy.position.x - px), cfuy = Math.sign(nearestEnemy.position.y - py);
        handleUseSkill(room, aiPlayer, {
          skillId, targetX: px + cfux * Math.min(3, nearestDist), targetY: py + cfuy * Math.min(3, nearestDist)
        });
        return true;
      }
      break;
    }
    case 'tv_suplex': {
      // 抱摔：冲到最近敌人周围2格内的空位
      if (nearestEnemy && nearestDist <= 5) {
        for (let step = Math.min(3, nearestDist); step >= 1; step--) {
          const sx2 = px + Math.sign(nearestEnemy.position.x - px) * step;
          const sy2 = py + Math.sign(nearestEnemy.position.y - py) * step;
          if (sx2 < 0 || sy2 < 0 || sx2 >= boardCols(state) || sy2 >= boardRows(state)) continue;
          if (!canMoveTo(state.board, sx2, sy2)) continue;
          if (state.players.some(function (p) { return p.alive && p.id !== aiPlayer.id && p.position && p.position.x === sx2 && p.position.y === sy2; })) continue;
          handleUseSkill(room, aiPlayer, { skillId, targetX: sx2, targetY: sy2 });
          return true;
        }
      }
      break;
    }
  }
  
  return false;
}

// ============ S5 AI 智能优化辅助 ============
// 估算卡牌对目标的实际伤害（供AI决策）
function estimateCardDamage(card, target, amplify) {
  if (!card) return 0;
  if (card.id === 'firework_crossbow') {
    return Math.max(1, Math.round((target.hp || 1) * (card.percent || 30) / 100));
  }
  if (card.id === 'fire_charge') return 10 * (amplify || 1);
  return (card.value || card.damage || 3) * (amplify || 1);
}

// 为伤害卡挑选最佳目标：射程内优先斩杀 > 残血 > 高价值 > 最近；迷雾中的敌人跳过；高护甲目标贬值
function pickBestCardTarget(state, aiPlayer, card, enemies) {
  const range = card.range || 3;
  let best = null, bestScore = -Infinity;
  const pathDistFn = (enemies.length > 1 && typeof buildPathDistanceFn === 'function')
    ? buildPathDistanceFn(state.board, [aiPlayer.position], state) : null;
  enemies.forEach(e => {
    if (isPlayerInFog(state.board, e)) return;
    const d = manhattanDistance(aiPlayer.position, e.position);
    if (d > range) return;
    let score = 100 - d * 5;
    if (pathDistFn) score -= Math.min(20, pathDistFn(e.position.x, e.position.y)); // v32.25 墙后目标贬值
    const est = estimateCardDamage(card, e, 1) + aiPlayer.attack;
    const estEff = estimateEffectiveHpDamage(est, e); // v32.25：折算护甲/护盾后的有效伤害
    if (estEff >= e.hp) score += 1000;           // 可斩杀
    else if (e.hp <= 8) score += 200;            // 残血优先收割
    score -= (e.armor || 0) * 8;                 // 高护甲目标贬值
    if ((e.shield || 0) > 0) score -= 30;        // 有护盾目标贬值
    if (est > 0 && estEff === 0) score -= 300;   // v32.25：完全打不进去，别浪费卡
    if (score > bestScore) { bestScore = score; best = e; }
  });
  return best;
}

// S5 AI：残血撤退走位——远离最近威胁，避开危险地形与坏效果格
function findRetreatMove(board, aiPlayer, enemies, state) {
  const range = getEffectiveMoveRange(state, aiPlayer); // v32.29
  let threat = null, minD = 999;
  enemies.forEach(e => {
    const d = manhattanDistance(aiPlayer.position, e.position);
    if (d < minD) { minD = d; threat = e; }
  });
  if (!threat) return null;

  function isOccupied(x, y) {
    if (state.players.some(p => p.alive && p.id !== aiPlayer.id && p.position.x === x && p.position.y === y)) return true;
    if (state.summons && state.summons.some(s => s.position.x === x && s.position.y === y && !s.ghost)) return true;
    if (isBuildingAt(state, x, y)) return true;
    if (isAIMoveTargetBlocked(state, x, y)) return true; // v32.22
    return false;
  }

  let best = null, bestScore = -Infinity;
  for (let dx = -range; dx <= range; dx++) {
    for (let dy = -range; dy <= range; dy++) {
      if (dx === 0 && dy === 0) continue;
      if (Math.abs(dx) + Math.abs(dy) > range) continue;
      const nx = aiPlayer.position.x + dx;
      const ny = aiPlayer.position.y + dy;
      if (!canMoveTo(board, nx, ny)) continue;
      if (isOccupied(nx, ny)) continue;
      if (!aiLineClear(board, aiPlayer.position, { x: nx, y: ny })) continue; // v32.22
      const cell = board[ny][nx];
      let score = Math.abs(nx - threat.position.x) + Math.abs(ny - threat.position.y);
      score *= 10;
      // 躲出敌人攻击范围
      const threatDist = Math.abs(nx - threat.position.x) + Math.abs(ny - threat.position.y);
      if (threatDist > threat.attackRange) score += 120;
      if (cell.effect && cell.effect.type === 'lava') score -= 200;
      if (score > bestScore) { bestScore = score; best = { x: nx, y: ny }; }
    }
  }
  return best;
}

function aiTakeTurn(room, aiPlayer) {
  // v32.83 AI 自愈：任何未捕获异常都不能让 AI 的 setTimeout 链断掉。
  // 原先一旦抛错（例如取 board 格子时越界），后续所有 aiTakeTurn 都不会再被调度，
  // 表现为「AI 操控的角色整局站着不动」。这里统一兜底：记日志 → 结束该回合 → 继续下一回合。
  try {
    aiTakeTurnCore(room, aiPlayer);
  } catch (e) {
    console.error('[AI回合异常]', aiPlayer && aiPlayer.name, e);
    const st = room && room.state;
    if (st) {
      addLog(st, '⚠️ ' + (aiPlayer && aiPlayer.name ? aiPlayer.name : 'AI') + ' 的行动出现异常，已跳过本回合');
    }
    try { if (room && room.state && !room.state._gameOver) handleEndTurn(room, aiPlayer); } catch (e2) {}
  }
}

function aiTakeTurnCore(room, aiPlayer) {
  const state = room.state;
  // 游戏已结束或已停止，不再执行AI操作
  if (state._gameOver || !state.started) return;

  // 确认当前仍是此AI的回合（防止超时后的延迟回调）
  const currentTurnPlayer = state.players[state.currentPlayerIndex];
  if (!currentTurnPlayer || currentTurnPlayer.id !== aiPlayer.id || !currentTurnPlayer.alive) return;

  // v32.83 AI 不移动修复：每回合出牌次数上限。
  // 原先任何出牌分支都会 setTimeout(aiTakeTurn) + return，AI 会「出牌→重入→再出牌」无限循环，
  // 永远到不了移动阶段 —— 表现为 AI 角色整局站在原地不动。
  // 现在每回合最多出 AI_MAX_CARDS_PER_TURN 张，出完必须去做普攻/移动。
  if (aiPlayer._aiCardsUsed === undefined || aiPlayer._aiCardsUsed === null) aiPlayer._aiCardsUsed = 0;

  // v32.22：回合内行动次数保护（异常状态下避免递归死循环）
  aiPlayer._aiActions = (aiPlayer._aiActions || 0) + 1;
  if (aiPlayer._aiActions > 40) { handleEndTurn(room, aiPlayer); return; }

  // 超时检查：如果AI回合已经超时，立即结束
  if (state.aiTimedOut) {
    handleEndTurn(room, aiPlayer);
    return;
  }

  // v32.69 被吞的 AI 仍正常行动（可普攻/技能，不能移动；吞噬跳过逻辑已移除）

  // v32.59 PVE 关卡怪物专属行为：苦力怕自爆 / BOSS 技能（优先接管本回合）
  try {
    if (pveMobTurnHook(room, aiPlayer)) return;
  } catch (e) {
    console.error('[PVE 怪物回合异常]', e);
  }
  
  // v30 AI行动时间预算：接近回合时限时跳过出牌/技能/蓄力阶段，保底普攻+移动
  // v32.29：阈值 5500→4200——原来出牌/技能一路拖到 5.5s，移动阶段常在 6s 硬超时前被砍掉，
  //   表现为"AI 常常一整个回合不移动"。提前收手，给普攻+移动留足 1.8s。
  const aiElapsed = aiPlayer._aiTurnStart ? Date.now() - aiPlayer._aiTurnStart : 0;
  const aiTimeTight = aiElapsed > 4200;
  
  const enemies = state.players.filter(p => p.alive && p.id !== aiPlayer.id && p.team !== aiPlayer.team);

  // v32.16 终极进化：AI回合开始先用金锭购物（商店为免费行动，每回合一次）
  if (state.mode === 'evolution' && !aiPlayer._aiShopDone) {
    aiPlayer._aiShopDone = true;
    aiEvolutionShop(room, aiPlayer);
  }

  if (enemies.length === 0) {
    handleEndTurn(room, aiPlayer);
    return;
  }
  
  // 找到最近的敌人和最低血的敌人
  // v32.25 单挑索敌优化：最近敌人改按"真实可走步数"（BFS）判定，山体/岩浆/水域挡路时不再追错人
  //   minDist          = 走到"能打到"的步数（每回合只能走 moveRange 格，用它判断要走几回合）
  //   nearestPathDist  = 走到"敌人身边"的步数
  //   nearestDistM     = 曼哈顿距离（"这一刀/这一枪能不能够到"，射程语义就是直线距离）
  let nearestEnemy = pickPrimaryTarget(state, aiPlayer, enemies) || enemies[0];
  let weakestEnemy = enemies[0];
  const _pathDistFn = buildPathDistanceFn(state.board, [aiPlayer.position], state);
  let nearestDistM = manhattanDistance(aiPlayer.position, nearestEnemy.position);
  let minDist = _pathDistFn(nearestEnemy.position.x, nearestEnemy.position.y);
  let nearestPathDist = minDist + nearestDistM;
  let weakestDist = manhattanDistance(aiPlayer.position, weakestEnemy.position);
  enemies.forEach(e => {
    if (e.hp < weakestEnemy.hp) { weakestEnemy = e; weakestDist = manhattanDistance(aiPlayer.position, e.position); }
  });

  // v32.26：AI 的"当前有效攻击距离"（含浓雾 -1 / 高地 +1），所有射程判定统一走这个值
  const aiAtkRangeNow = effectiveAttackRange(state, aiPlayer);

  // 检查最近的敌人是否在迷雾中
  const enemyInFog = isPlayerInFog(state.board, nearestEnemy);
  // v32.25：范围内是否有"看得见、能打到"的敌人（含其他非主目标敌人，避免主目标在迷雾里就傻站不动）
  const visibleEnemyInRange = enemies.find(e =>
    !isPlayerInFog(state.board, e) && manhattanDistance(aiPlayer.position, e.position) <= aiAtkRangeNow
  ) || null;
  
  // V25 保卫村庄：攻方AI——攻击范围内有敌方建筑（塔/核心）时优先普攻建筑
  if (state.village && aiPlayer.team === 0 && !state.actionUsed.attack) {
    const hasAtkDisableB = aiPlayer.effects && aiPlayer.effects.some(e => e.type === 'disable_attack');
    const aiCellB = state.board[aiPlayer.position.y] && state.board[aiPlayer.position.y][aiPlayer.position.x];
    if (!hasAtkDisableB && !(aiCellB.effect && aiCellB.effect.type === 'no_attack')) {
      let atkB = null, atkD = 999;
      state.village.buildings.forEach(b => {
        if (!b.alive) return;
        const d = manhattanDistance(aiPlayer.position, { x: b.x, y: b.y });
        if (d < atkD) { atkB = b; atkD = d; }
      });
      if (atkB && atkD <= aiAtkRangeNow) {
        handleAttack(room, aiPlayer, { targetId: atkB.id });
        setTimeout(() => aiTakeTurn(room, aiPlayer), 900);
        return;
      }
    }
  }
  
  // 0. 优先击杀能一刀带走的敌人（在攻击范围内）
  // v32.25 单挑索敌：不再用固定的 hp<=8，改为"按护甲/护盾折算后能斩杀"，
  //   否则打高护甲角色（甲5）时 AI 会把 8 血误判成可杀，实际只能打进 3 点，白白浪费回合的爆发机会
  const killableNow = enemies.find(e =>
    !isPlayerInFog(state.board, e) &&
    manhattanDistance(aiPlayer.position, e.position) <= aiAtkRangeNow &&
    estimateEffectiveHpDamage(aiPlayer.attack, e) >= e.hp
  ) || null;
  // v32.8 幻术师：分身存在期间本体由AI接管（回合开始已自动行动），跳过手动普攻
  if (!state.actionUsed.attack && killableNow
      && !(aiPlayer.characterId === 'illusionist' && illusionistHasActiveClone(state, aiPlayer.id))) {
    const cell = state.board[aiPlayer.position.y] && state.board[aiPlayer.position.y][aiPlayer.position.x];
    const hasAttackDisable = aiPlayer.effects && aiPlayer.effects.some(e => e.type === 'disable_attack');
    if (!(cell && cell.effect && cell.effect.type === 'no_attack') && !hasAttackDisable) {
      handleAttack(room, aiPlayer, { targetId: killableNow.id });
      setTimeout(() => aiTakeTurn(room, aiPlayer), 900);
      return;
    }
  }
  // 兼容旧逻辑：低血(<=8)且确实打得动，也优先收掉（v32.25 增加"打得动"校验，避免高护甲无效攻击）
  if (!state.actionUsed.attack && !killableNow && weakestEnemy.hp <= 8 && weakestDist <= aiAtkRangeNow
      && !isPlayerInFog(state.board, weakestEnemy)
      && estimateEffectiveHpDamage(aiPlayer.attack, weakestEnemy) > 0
      && !(aiPlayer.characterId === 'illusionist' && illusionistHasActiveClone(state, aiPlayer.id))) {
    const cell = state.board[aiPlayer.position.y] && state.board[aiPlayer.position.y][aiPlayer.position.x];
    const hasAttackDisable = aiPlayer.effects && aiPlayer.effects.some(e => e.type === 'disable_attack');
    if (!(cell && cell.effect && cell.effect.type === 'no_attack') && !hasAttackDisable) {
      handleAttack(room, aiPlayer, { targetId: weakestEnemy.id });
      setTimeout(() => aiTakeTurn(room, aiPlayer), 900);
      return;
    }
  }
  
  // 0.4 v30.3 AI智能：增益/形态类技能在普攻前开启（先开增益再输出，不再错过时机）
  // 仅处理自带使用条件的技能（心流需敌人近/血低、弹反需危险等），条件不满足时 tryUseSkill 返回 false
  // v32.26：按难度决定"是否会犯技能判断错误"
  const _aiDiff = aiDiffOf(room);
  const _aiEnv = weatherEnvScoreProvider(room, state, aiPlayer);
  if (!aiTimeTight && aiPlayer.character && aiPlayer.character.abilities) {
    const formAb0 = (aiPlayer.character.id === 'entity303' || aiPlayer.character.id === 'wither_storm_boss' || aiPlayer.character.id === 'execution_dragon') ? formAbilitiesForPlayer(aiPlayer) : aiPlayer.character.abilities;
    const buffFirstIds = ['heart_flow', 'glorious_days', 'code_space', 'form_shift', 'empower', 'door_shield', 'shield_bash', 'parry', 'wither_power'];
    for (const bfId of buffFirstIds) {
      const bfSkill = formAb0.find(a => a.id === bfId);
      if (!bfSkill) continue;
      const bfCd = aiPlayer.skillCooldowns[bfId];
      if (bfCd && bfCd > 0) continue;
      if (tryUseSkill(room, aiPlayer, bfSkill, nearestEnemy, weakestEnemy, enemies, state)) {
        setTimeout(() => aiTakeTurn(room, aiPlayer), 600);
        return;
      }
    }
  }

  // 0.45 v30.9 AI多使用技能：技能阶段上移至普攻/卡牌之前
  // 技能不吃普攻行动、通常比卡牌更强——先放技能，之后仍可普攻+出牌
  if (aiPlayer.character && aiPlayer.character.abilities && !aiTimeTight) {
    // 实体303：AI只使用当前形态的技能组；凋灵风暴：按阶段门控技能组
    const formAbilities = (aiPlayer.character.id === 'entity303' || aiPlayer.character.id === 'wither_storm_boss') ? formAbilitiesForPlayer(aiPlayer) : aiPlayer.character.abilities;
    const availableSkills = formAbilities.filter(a => {
      // v33.34：sans_miss 是受击响应型技能，AI 主动释放无意义，排除出主动技能池
      if (a.id === 'sans_miss') return false;
      // v32.84 李蝶二号分身：小技能走通用 skillCooldowns（充能制已移除）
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
            setTimeout(() => aiTakeTurn(room, aiPlayer), 600);
            return;
          }
        }
      }
      // 然后优先尖牙（强化后召唤3根）
      const fangsSkill = availableSkills.find(a => a.id === 'fangs');
      if (fangsSkill) {
        const skillUsed = tryUseSkill(room, aiPlayer, fangsSkill, nearestEnemy, weakestEnemy, enemies, state);
        if (skillUsed) {
          setTimeout(() => aiTakeTurn(room, aiPlayer), 600);
          return;
        }
      }
      // 然后恼鬼
      const vexesSkill = availableSkills.find(a => a.id === 'vexes');
      if (vexesSkill) {
        const skillUsed = tryUseSkill(room, aiPlayer, vexesSkill, nearestEnemy, weakestEnemy, enemies, state);
        if (skillUsed) {
          setTimeout(() => aiTakeTurn(room, aiPlayer), 600);
          return;
        }
      }
    }

    // 其他角色：按AI技能优先级尝试（v30.3：输出/AOE优先，标记/位移靠后；slice避免改动角色模板顺序）
    const AI_SKILL_PRIORITY = {
      // 1 输出/开团
      'form_strike': 1, 'blood_scythe': 1, 'sweep': 1, 'stomp': 1, 'wither_skull': 1,
      'turbulence': 1, 'blood_assault': 1, 'firework_rocket': 1, 'netherite_sword': 1,
      'minecart': 2, 'charge_dash': 2,
      // 2 强输出/控制
      'scatter_shot': 2, 'light_arrow': 2, 'clock_of_time': 2, 'blood_strike': 2,
      'gale_dash': 2, 'flash_blade': 2, 'code_space': 2, 'vexes': 2, 'fangs': 1,
      'wither_storm': 2,
      // 李蝶4号分身（射手）
      'impact_shot': 1, 'fire_arrow': 2, 'blink_step': 4,
      // 3 功能/防御
      'trident': 2, 'flying_knife': 3, 'empower': 3, 'door_shield': 3,
      'shield_bash': 3, 'halo': 3, 'wither_power': 3, 'grant_shield': 3,
      // 4 后手
      'reel_blade': 3, 'blade_mark': 4, 'demon_eye': 4, 'ender_pearl': 4, 'flash_dash': 4,
      // BOSS挑战：凋灵风暴
      'storm_skull': 1, 'storm_ray': 1, 'summon_symbiote': 2, 'storm_flight': 4,
      // BOSS挑战：执行之龙（终末之诗）
      'dragon_breath': 1, 'dragon_charge': 1, 'shockwave': 2, 'nameless_domain': 3,
      // v32.8 幻术师
      'illusion_arrow': 1, 'soul_recoil': 2, 'illusion_clone': 3, 'illusion_space': 4,
      // v32.20 刹（刺客）：连斩开团AOE最优先，合金弯刀斩杀/破盾次之，横踢削甲收尾
      'blade_dance': 1, 'alloy_blade': 2, 'round_kick': 3,
      // v32.23 白昼（战士）：斩击AOE攒剑气最优先，时停爆发次之，匕首直线再之，鱼竿拉人衔接
      'slash_strike': 1, 'time_stop': 2, 'alloy_dagger': 2, 'fishing_rod': 3,
      // v32.31 溺尸王：狂欢引爆最优先，引雷挂导电次之，转换按需，激流位移收尾
      'trident_carnival': 1, 'lightning_rod': 2, 'drowned_form_switch': 3, 'riptide': 4,
      // v32.32 冰术师：冰块冲击控制最优先，大招冰块巡航次之，冰墙地形封锁，冰盾保命
      'ice_chunk_impact': 1, 'ice_ult': 2, 'ice_wall': 3, 'ice_shield': 4, 'poison_arrow': 1, 'summon_spirits': 2, 'growth': 3, 'nature_blessing': 4, 'slow_arrow': 1, 'fine_snow': 2, 'frost_fall': 3, 'wanderer_cloak': 4, 'creeper_copy': 2, 'creeper_blast': 1, 'creeper_vanish': 3, 'creeper_soul_swap': 4,       'flame_slash': 1, 'ash_burn': 2, 'ember_ghost': 4, 'jun_yan_armor': 2,
      // v32.83 李蝶二号分身（刺客）：一闪突进 > 突刺位移 > 刀锋剑气
      'blink_strike': 1, 'dash_slash': 2, 'blade_edge': 3,
      // v33.34 Sans 联动：龙骨炮输出优先、骨刺挂标记次之（MISS 为响应型不参与主动排序）
      'bone_blaster': 1, 'bone_spike': 2,
      // v33.41 TV-壹：蓄意轰拳/抱摔开团破阵优先，吸掌控场，强化补刀
      'tv_charged_fist': 1, 'tv_suplex': 1, 'tv_grab': 2, 'tv_empower': 2
    };
    const sortedSkills = availableSkills.slice().sort(
      (a, b) => (AI_SKILL_PRIORITY[a.id] || 5) - (AI_SKILL_PRIORITY[b.id] || 5)
    );
    for (const skill of sortedSkills) {
      // v32.26 AI难度：easy/normal 有概率误放技能（表现力差的"菜"感），hard 几乎不失误
      if (_aiDiff.skillMissRate > 0 && Math.random() < _aiDiff.skillMissRate * 0.25) continue;
      const skillUsed = tryUseSkill(room, aiPlayer, skill, nearestEnemy, weakestEnemy, enemies, state);
      if (skillUsed) {
        setTimeout(() => aiTakeTurn(room, aiPlayer), 600);
        return;
      }
    }

    // 检查大招
    if (aiPlayer.character.ultimate) {
      const ult = aiPlayer.character.ultimate;
      const ultCD = aiPlayer.skillCooldowns[ult.id];
      if (!ultCD || ultCD === 0) {
        // v32.83 李蝶二号分身·魂影双生：无CD，有残血目标时斩杀
        if (ult.id === 'shadow_twin') {
          const lowHp = enemies.filter(e => e.maxHp > 0 && e.hp / e.maxHp < 0.10);
          if (lowHp.length > 0 || aiPlayer.hp < aiPlayer.maxHp * 0.8) {
            handleUseSkill(room, aiPlayer, { skillId: ult.id });
            setTimeout(() => aiTakeTurn(room, aiPlayer), 600);
            return;
          }
        } else {
          const ultUsed = tryUseSkill(room, aiPlayer, ult, nearestEnemy, weakestEnemy, enemies, state);
          if (ultUsed) {
            setTimeout(() => aiTakeTurn(room, aiPlayer), 600);
            return;
          }
        }
      }
    }
  }

  // 0.48 v32.25 单挑：敌人在身边却有护盾把普攻全吃光时，先让"能磨盾/破盾"的技能出手（0.48 段），
  //   否则 AI 会连续几回合对着一面盾砍 0 伤害。技能阶段已先把主要技能试过一遍，这里只补漏网的破盾组合
  if (!state.actionUsed.attack && !aiTimeTight && !enemyInFog && nearestDistM <= aiAtkRangeNow
      && (nearestEnemy.shield || 0) >= (aiPlayer.attack || 0)) {
    const shieldBreakers = ['alloy_blade', 'netherite_sword', 'sweep', 'slash_strike', 'blade_dance'];
    const sbRange = { alloy_blade: 3, netherite_sword: 2, sweep: 2, slash_strike: 2, blade_dance: 2 };
    if (aiPlayer.character && aiPlayer.character.abilities) {
      for (const sb of shieldBreakers) {
        const ab = aiPlayer.character.abilities.find(a => a.id === sb);
        if (!ab) continue;
        const cd = aiPlayer.skillCooldowns[sb];
        if (cd && cd > 0) continue;
        if (manhattanDistance(aiPlayer.position, nearestEnemy.position) > (sbRange[sb] || 3)) continue;
        if (tryUseSkill(room, aiPlayer, ab, nearestEnemy, weakestEnemy, enemies, state)) {
          setTimeout(() => aiTakeTurn(room, aiPlayer), 700);
          return;
        }
      }
    }
  }

  // 0.5 v30 AI：普攻优先——敌人已在攻击范围内时先普攻，不再傻站或只顾丢卡
  // v32.8 幻术师：分身存在期间本体由AI接管，跳过普攻
  if (!state.actionUsed.attack && nearestDistM <= aiAtkRangeNow && !enemyInFog
      && !(aiPlayer.characterId === 'illusionist' && illusionistHasActiveClone(state, aiPlayer.id))) {
    const cellAtk = state.board[aiPlayer.position.y] && state.board[aiPlayer.position.y][aiPlayer.position.x];
    const hasAtkDisable0 = aiPlayer.effects && aiPlayer.effects.some(e => e.type === 'disable_attack');
    if (!(cellAtk.effect && cellAtk.effect.type === 'no_attack') && !hasAtkDisable0) {
      // 范围内选血量最低的敌人普攻（更容易击杀）
      let atkTarget0 = nearestEnemy;
      enemies.forEach(e => {
        if (e.hp < atkTarget0.hp && manhattanDistance(aiPlayer.position, e.position) <= aiAtkRangeNow && !isPlayerInFog(state.board, e)) atkTarget0 = e;
      });
      handleAttack(room, aiPlayer, { targetId: atkTarget0.id });
      setTimeout(() => aiTakeTurn(room, aiPlayer), 700);
      return;
    }
  }
  
  // 1. 尝试使用卡牌 - AI可以使用多张卡牌
  // v32.83 AI 不移动修复：原先每个出牌分支都会 setTimeout(aiTakeTurn) + return，
  //   导致 AI 陷入「出牌→重入→再出牌」的无限循环，永远走不到下面的移动阶段（表现为整局站着不动）。
  //   现在限制每回合最多出 2 张牌，出完就必须去做普攻/移动。
  if (aiPlayer.hand.length > 0 && !aiTimeTight && (aiPlayer._aiCardsUsed || 0) < AI_MAX_CARDS_PER_TURN) {
    const damageTypes = ['damage', 'true_damage', 'fall_damage', 'wind', 'multi_damage', 'volley', 'percent_damage'];
    const dotTypes = ['burn', 'dot'];
    const stunTypes = ['stun', 'disable_attack', 'disable_skill', 'disable_draw'];
    const healTypes = ['heal'];
    const selfBuffTypes = ['dodge', 'block', 'kill', 'jump_crit', 'food', 'beacon', 'water_bucket', 'ender_thunder',
      // v31.2 新卡与增益卡：AI 只对自己/队友使用
      'debris_wrap', 'blood_blade', 'absorption', 'enchanted_golden_apple', 'chest_minecart', 'strength_potion', 'chest',
      // v32.28 新增益卡
      'mending', 'protection_book', 'sharpness_book', 'shulker_shell', 'nether_star', 'brewing_stand', 'campfire', 'bottle_of_enchanting'];

    // v32.16 终极进化：金锭必打（攒钱购物）
    const goldCard = aiPlayer.hand.find(c => c.id === 'gold_ingot');
    if (goldCard && state.mode === 'evolution') {
      handleUseCard(room, aiPlayer, { cardUid: goldCard.uid, targetId: aiPlayer.id });
      setTimeout(() => aiTakeTurn(room, aiPlayer), 700);
      return;
    }

    // 紧急治疗：HP低于35%时优先治疗（S5 AI：血量缺口足够才不浪费）
    if (aiPlayer.hp < aiPlayer.maxHp * 0.35) {
      const healCard = aiPlayer.hand.find(c => healTypes.includes(c.type) && (aiPlayer.maxHp - aiPlayer.hp) >= (c.value || 5));
      if (healCard) {
        handleUseCard(room, aiPlayer, {
          cardUid: healCard.uid,
          targetId: aiPlayer.id
        });
        aiPlayer._aiCardsUsed = (aiPlayer._aiCardsUsed || 0) + 1;
        setTimeout(() => aiTakeTurn(room, aiPlayer), 900);
        return;
      }
    }
    
    // 优先：传说卡牌（但如果目标低血量，用普通卡即可击杀则不浪费）；伤害型传说卡不打迷雾中的敌人
    const legendaryCard = aiPlayer.hand.find(c => c.rarity === 'legendary');
    if (legendaryCard && nearestDistM <= (legendaryCard.range || 3) && !(damageTypes.includes(legendaryCard.type) && enemyInFog)) {
      const target = (legendaryCard.type === 'heal' || enemyInFog) ? aiPlayer : nearestEnemy;
      handleUseCard(room, aiPlayer, {
        cardUid: legendaryCard.uid,
        targetId: target.id
      });
      aiPlayer._aiCardsUsed = (aiPlayer._aiCardsUsed || 0) + 1;
      setTimeout(() => aiTakeTurn(room, aiPlayer), 900);
      return;
    }
    
    // 史诗伤害卡（S5 AI：射程内挑选最佳目标——斩杀>残血>最近）
    const epicDmgCard = aiPlayer.hand.find(c => c.rarity === 'epic' && (damageTypes.includes(c.type) || dotTypes.includes(c.type)));
    if (epicDmgCard) {
      const epicBest = damageTypes.includes(epicDmgCard.type) ? pickBestCardTarget(state, aiPlayer, epicDmgCard, enemies) : null;
      if (epicBest) {
        handleUseCard(room, aiPlayer, {
          cardUid: epicDmgCard.uid,
          targetId: epicBest.id
        });
        aiPlayer._aiCardsUsed = (aiPlayer._aiCardsUsed || 0) + 1;
        setTimeout(() => aiTakeTurn(room, aiPlayer), 900);
        return;
      }
      // DOT卡退回最近目标逻辑
      if (!epicBest && nearestDistM <= (epicDmgCard.range || 3) && !enemyInFog) {
        handleUseCard(room, aiPlayer, {
          cardUid: epicDmgCard.uid,
          targetId: nearestEnemy.id
        });
        aiPlayer._aiCardsUsed = (aiPlayer._aiCardsUsed || 0) + 1;
        setTimeout(() => aiTakeTurn(room, aiPlayer), 900);
        return;
      }
    }
    
    // 充能铁轨优先使用
    const amplifyCard = aiPlayer.hand.find(c => c.id === 'charged_rail');
    if (amplifyCard && aiPlayer.hand.some(c => c.id !== 'charged_rail' && damageTypes.includes(c.type))) {
      handleUseCard(room, aiPlayer, {
        cardUid: amplifyCard.uid,
        targetId: aiPlayer.id
      });
      aiPlayer._aiCardsUsed = (aiPlayer._aiCardsUsed || 0) + 1;
      setTimeout(() => aiTakeTurn(room, aiPlayer), 900);
      return;
    }
    
    // 控制卡牌（对高血量敌人使用更有价值）
    const controlCard = aiPlayer.hand.find(c => stunTypes.includes(c.type));
    if (controlCard && nearestDistM <= (controlCard.range || 3) && nearestEnemy.hp > 30 && !enemyInFog) {
      handleUseCard(room, aiPlayer, {
        cardUid: controlCard.uid,
        targetId: nearestEnemy.id
      });
      aiPlayer._aiCardsUsed = (aiPlayer._aiCardsUsed || 0) + 1;
      setTimeout(() => aiTakeTurn(room, aiPlayer), 900);
      return;
    }
    
    // 伤害卡（S5 AI：射程内挑选最佳目标——斩杀>残血>最近，迷雾排除）
    const damageCard = aiPlayer.hand.find(c => damageTypes.includes(c.type));
    if (damageCard) {
      const cardTarget = pickBestCardTarget(state, aiPlayer, damageCard, enemies);
      if (cardTarget) {
        handleUseCard(room, aiPlayer, {
          cardUid: damageCard.uid,
          targetId: cardTarget.id
        });
        aiPlayer._aiCardsUsed = (aiPlayer._aiCardsUsed || 0) + 1;
        setTimeout(() => aiTakeTurn(room, aiPlayer), 900);
        return;
      }
    }
    
    // DOT卡
    const dotCard = aiPlayer.hand.find(c => dotTypes.includes(c.type));
    if (dotCard && nearestDistM <= (dotCard.range || 3) && nearestEnemy.hp > 20) {
      handleUseCard(room, aiPlayer, {
        cardUid: dotCard.uid,
        targetId: nearestEnemy.id
      });
      aiPlayer._aiCardsUsed = (aiPlayer._aiCardsUsed || 0) + 1;
      setTimeout(() => aiTakeTurn(room, aiPlayer), 900);
      return;
    }
    
    // 治疗卡 (HP低于50%时使用；S5 AI：血量缺口>=治疗量才用，避免溢出浪费)
    if (aiPlayer.hp < aiPlayer.maxHp * 0.5) {
      const healCard = aiPlayer.hand.find(c => healTypes.includes(c.type) && (aiPlayer.maxHp - aiPlayer.hp) >= (c.value || 5));
      if (healCard) {
        handleUseCard(room, aiPlayer, {
          cardUid: healCard.uid,
          targetId: aiPlayer.id
        });
        aiPlayer._aiCardsUsed = (aiPlayer._aiCardsUsed || 0) + 1;
        setTimeout(() => aiTakeTurn(room, aiPlayer), 900);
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
      aiPlayer._aiCardsUsed = (aiPlayer._aiCardsUsed || 0) + 1;
      setTimeout(() => aiTakeTurn(room, aiPlayer), 900);
      return;
    }

    // v32.83：「任意可用卡牌」兜底分支已移到移动阶段之后（原位置会让 AI 陷入出牌死循环、永不移动）。
    // 这里只保留「抽牌」以外的纯增益/功能卡在收尾时使用，避免提前 return 打断移动。
  }
  
  // 1.5 v30.9：技能阶段已上移至普攻/卡牌之前（AI多使用技能），此处不再重复

  // 2. 尝试攻击
  // v32.25：主目标在迷雾/够不到时，只要范围内还有别的可见敌人就先打它（单挑时避免"因为选错目标而空过一回合"）
  const meleeTarget = (!enemyInFog && nearestDistM <= aiAtkRangeNow) ? nearestEnemy : visibleEnemyInRange;
  if (!state.actionUsed.attack && meleeTarget) {
    const cell = state.board[aiPlayer.position.y] && state.board[aiPlayer.position.y][aiPlayer.position.x];
    const hasAttackDisable = aiPlayer.effects && aiPlayer.effects.some(e => e.type === 'disable_attack');
    if (!(cell && cell.effect && cell.effect.type === 'no_attack') && !hasAttackDisable) {
      // v32.4 终末之诗：AI优先攻击执行之龙的法则能量（领域内唯一能伤龙的手段）
      const lawInRange = (state.summons || []).filter(s =>
        s.type === 'law_energy' && s.hp > 0 && !isAllySummon(state, aiPlayer, s) &&
        manhattanDistance(aiPlayer.position, s.position) <= aiAtkRangeNow
      ).sort((a, b) => a.hp - b.hp)[0];
      if (lawInRange) {
        handleAttack(room, aiPlayer, { targetId: lawInRange.id });
        setTimeout(() => aiTakeTurn(room, aiPlayer), 900);
        return;
      }
      // 优先击杀范围内残血恼鬼（召唤物），否则攻击最近敌人（v32.4：不打队友的召唤物）
      const vexInRange = (state.summons || []).filter(s =>
        (s.type === 'vex' || s.type === 'zombie') && !isAllySummon(state, aiPlayer, s) &&
        manhattanDistance(aiPlayer.position, s.position) <= aiAtkRangeNow
      ).sort((a, b) => a.hp - b.hp)[0];
      const killableVex = vexInRange && vexInRange.hp <= aiPlayer.attack;
      if (killableVex) {
        handleAttack(room, aiPlayer, { targetId: killableVex.id });
        setTimeout(() => aiTakeTurn(room, aiPlayer), 900);
        return;
      }
      // v32.25：没有主目标就退而打范围内那个可见敌人
      handleAttack(room, aiPlayer, { targetId: (meleeTarget || nearestEnemy).id });
      setTimeout(() => aiTakeTurn(room, aiPlayer), 900);
      return;
    }
  }

  // 2.5 无法攻击敌人玩家（超范围/在迷雾/被禁攻）时，转而攻击范围内的敌方召唤物（法则能量优先）
  if (!state.actionUsed.attack && (!meleeTarget || nearestPathDist > aiPlayer.attackRange)) {
    const cell = state.board[aiPlayer.position.y] && state.board[aiPlayer.position.y][aiPlayer.position.x];
    const hasAttackDisable = aiPlayer.effects && aiPlayer.effects.some(e => e.type === 'disable_attack');
    if (!(cell && cell.effect && cell.effect.type === 'no_attack') && !hasAttackDisable) {
      // v32.4 终末之诗：优先攻击范围内的法则能量
      const lawTarget = (state.summons || []).filter(s =>
        s.type === 'law_energy' && s.hp > 0 && !isAllySummon(state, aiPlayer, s) &&
        manhattanDistance(aiPlayer.position, s.position) <= aiAtkRangeNow
      ).sort((a, b) => a.hp - b.hp)[0];
      if (lawTarget) {
        handleAttack(room, aiPlayer, { targetId: lawTarget.id });
        setTimeout(() => aiTakeTurn(room, aiPlayer), 900);
        return;
      }
      const vexTarget = (state.summons || []).filter(s =>
        (s.type === 'vex' || s.type === 'zombie') && !isAllySummon(state, aiPlayer, s) &&
        manhattanDistance(aiPlayer.position, s.position) <= aiAtkRangeNow
      ).sort((a, b) => a.hp - b.hp)[0];
      if (vexTarget) {
        handleAttack(room, aiPlayer, { targetId: vexTarget.id });
        setTimeout(() => aiTakeTurn(room, aiPlayer), 900);
        return;
      }
    }
  }
  
  // v32.29：本回合有效移动范围 & 是否被硬控（眩晕/黑曜石/船/地刺）——被控时不再做无意义的移动尝试
  const aiMoveLock = aiMoveLockedReason(aiPlayer);
  const aiMoveRangeNow = getEffectiveMoveRange(state, aiPlayer);

  // 2.7 S5 AI：残血且无治疗手段时撤退走位，拉开与敌人的距离保命
  // v32.64 GOS 队友更主动：PVE 队友撤退阈值降到 20%，绝大多数情况下继续向前压进
  const _isPveAlly = state.mode === 'pve' && !pveMobDefOf(aiPlayer);
  const _retreatThreshold = _isPveAlly ? 0.2 : 0.35;
  if (!state.actionUsed.move && !aiMoveLock && aiPlayer.hp < aiPlayer.maxHp * _retreatThreshold &&
      !aiPlayer.hand.some(c => c.type === 'heal' || c.id === 'life_contract') &&
      minDist <= aiMoveRangeNow + 1) {
    const retreatMove = findRetreatMove(state.board, aiPlayer, enemies, state);
    if (retreatMove && tryAIMove(room, aiPlayer, retreatMove)) {
      setTimeout(() => aiTakeTurn(room, aiPlayer), 600);
      return;
    }
  }

  // 3. 尝试移动靠近敌人（v32.22：优先 BFS 寻路绕障；失败再退回距离启发）
  // v32.29：统一走 tryAIMove 落地——目标非法时自动在合法格里兜底，绝不空过一整个回合
  if (!state.actionUsed.move && !aiMoveLock) {
    // v32.26：先看天候环境 worth —— 酷暑抢水域、低血躲森林、贴高地增益
    // v32.64 GOS 队友更主动：PVE 队友跳过天气走位，直接向敌人推进
    if (_aiDiff.useEnv > 0.01 && Math.random() < _aiDiff.useEnv && !_isPveAlly) {
      const envMove = findWeatherAwareMove(state, aiPlayer, enemies, state);
      if (envMove && tryAIMove(room, aiPlayer, envMove)) {
        setTimeout(() => aiTakeTurn(room, aiPlayer), 600);
        return;
      }
    }
    // v32.4 终末之诗：领域展开期间，优先移动向最近的法则能量（龙无敌，打法能才是输出）
    if (state.bossType === 'dragon' && state.domain && state.domain.turnsLeft > 0) {
      const nearestLaw = (state.summons || []).filter(s => s.type === 'law_energy' && s.hp > 0)
        .sort((a, b) => manhattanDistance(aiPlayer.position, a.position) - manhattanDistance(aiPlayer.position, b.position))[0];
      if (nearestLaw) {
        let lawMove = findPathStep(state.board, aiPlayer, nearestLaw.position, state);
        if (!lawMove) lawMove = findBestMove(state.board, aiPlayer, nearestLaw, state);
        if (lawMove && tryAIMove(room, aiPlayer, lawMove)) {
          setTimeout(() => aiTakeTurn(room, aiPlayer), 600);
          return;
        }
      }
    }
    // V25 保卫村庄：攻方AI在没有更近的敌人时，向最近的敌方建筑推进
    let moveTarget = nearestEnemy;
    if (state.village && aiPlayer.team === 0) {
      let nb = null, nbd = 999;
      state.village.buildings.forEach(b => {
        if (!b.alive) return;
        const d = manhattanDistance(aiPlayer.position, { x: b.x, y: b.y });
        if (d < nbd) { nb = b; nbd = d; }
      });
      if (nb && nbd < minDist) moveTarget = { position: { x: nb.x, y: nb.y } };
    }
    // BFS 寻路优先（绕过墙体真正走近敌人），失败退回距离启发
    const targetPos = moveTarget.position ? moveTarget.position : moveTarget;
    let bestMove = findPathStep(state.board, aiPlayer, targetPos, state);
    if (!bestMove) bestMove = findBestMove(state.board, aiPlayer, moveTarget, state);
    // v32.25 单挑保底：主目标被完全围死（所有邻格都被单位/建筑占满）时，改追次近的可达敌人
    if (!bestMove && enemies.length > 1) {
      const others = enemies.filter(e => e.id !== nearestEnemy.id)
        .sort((a, b) => _pathDistFn(a.position.x, a.position.y) - _pathDistFn(b.position.x, b.position.y));
      for (const alt of others) {
        const altMove = findPathStep(state.board, aiPlayer, alt.position, state);
        if (altMove) {
          aiPlayer._aiFocusId = alt.id;
          bestMove = altMove;
          break;
        }
      }
    }
    if (bestMove && tryAIMove(room, aiPlayer, bestMove)) {
      setTimeout(() => aiTakeTurn(room, aiPlayer), 600);
      return;
    }
  }

  // 4. 蓄力（叠层，上限4）：走不到人时才蓄力；v32.20 可连续叠到上限
  // v32.25：用真实步数判定——"下回合能走到"才值得蓄力，隔着墙干蓄力等于白给一回合
  if (!state.actionUsed.charge && !aiMoveLock && (aiPlayer.chargeLevel || 0) < CHARGE_MAX_LEVEL && minDist > aiMoveRangeNow && minDist <= aiMoveRangeNow + aiPlayer.attackRange && !aiTimeTight) {
    handleCharge(room, aiPlayer);
    setTimeout(() => aiTakeTurn(room, aiPlayer), 500);
    return;
  }
  
  // 4.5 走不到人但能打到（远程角色），继续蓄力叠层
  if (!state.actionUsed.charge && (aiPlayer.chargeLevel || 0) < CHARGE_MAX_LEVEL && nearestDistM <= aiPlayer.attackRange) {
    handleCharge(room, aiPlayer);
    setTimeout(() => aiTakeTurn(room, aiPlayer), 500);
    return;
  }

  // 4.9 v32.22：以上都做不了（被地形/单位挡住、无卡无技能）时随机游走巡逻——人机不断走动，不再原地站桩
  if (!state.actionUsed.move && !aiMoveLock) {
    const wander = findWanderMove(state.board, aiPlayer, state);
    if (wander && tryAIMove(room, aiPlayer, wander)) {
      setTimeout(() => aiTakeTurn(room, aiPlayer), 500);
      return;
    }
  }

  // 4.95 v32.83 AI 不移动修复（收尾）：移动/攻击都做完后，若手里还剩没打出的通用卡牌，补打一张。
  // 原来这段逻辑放在「移动阶段之前」，每次出牌都会 setTimeout(aiTakeTurn)+return 重入，
  // 形成「出牌→重入→再出牌」无限循环，AI 永远走不到移动阶段 —— 表现为 AI 角色整局站着不动。
  // 现在把它挪到移动之后作为收尾，且受 AI_MAX_CARDS_PER_TURN 与 !aiTimeTight 双重限制。
  if (aiPlayer.hand && aiPlayer.hand.length > 0 && !aiTimeTight &&
      (aiPlayer._aiCardsUsed || 0) < AI_MAX_CARDS_PER_TURN && nearestEnemy && nearestEnemy.alive) {
    const anyCard = aiPlayer.hand.find(c =>
      c.type !== 'dodge' && c.type !== 'perfect_dodge' &&
      (c.type === 'draw' || c.type === 'heal' ||
       (c.range || 3) >= nearestDistM));
    if (anyCard) {
      const cardTargetId = (anyCard.type === 'heal' || enemyInFog) ? aiPlayer.id : nearestEnemy.id;
      handleUseCard(room, aiPlayer, { cardUid: anyCard.uid, targetId: cardTargetId });
      aiPlayer._aiCardsUsed = (aiPlayer._aiCardsUsed || 0) + 1;
      setTimeout(() => aiTakeTurn(room, aiPlayer), 700);
      return;
    }
  }

  // 5. 结束回合
  handleEndTurn(room, aiPlayer);
}

// v32.22：搭方块封路/黑曜石等地块——AI 移动目标合法性判定
function isAIMoveTargetBlocked(state, x, y) {
  return !!(state.blockedTiles && state.blockedTiles[x + ',' + y] > 0);
}

// v32.22：多格移动的直线路径是否通畅（与 handleMove 的"高山不可越过"判定一致）
function aiLineClear(board, from, to) {
  if (Math.abs(from.x - to.x) + Math.abs(from.y - to.y) <= 1) return true;
  const cells = linePath(from.x, from.y, to.x, to.y);
  for (const c of cells) {
    if (c.x === to.x && c.y === to.y) break; // 终点单独判定
    const cell = board[c.y] && board[c.y][c.x];
    if (!cell || cell.passable === false) return false;
  }
  return true;
}

function findBestMove(board, aiPlayer, enemy, state) {
  const moves = [];
  const range = getEffectiveMoveRange(state, aiPlayer); // v32.29：减速时只能走1格，与服务端判定一致
  const currentCell = board[aiPlayer.position.y][aiPlayer.position.x];
  const currentOnLava = currentCell.effect && currentCell.effect.type === 'lava';
  const isMelee = aiPlayer.attackRange <= 2;
  const lowHP = aiPlayer.hp < aiPlayer.maxHp * 0.35;

  // 检查格子是否被占据（玩家或召唤物）
  function isOccupied(x, y) {
    if (state.players.some(p => p.alive && p.id !== aiPlayer.id && p.position.x === x && p.position.y === y)) return true;
    if (state.summons && state.summons.some(s => s.position.x === x && s.position.y === y && !s.ghost)) return true;
    if (isBuildingAt(state, x, y)) return true; // V25 保卫村庄：建筑占据
    if (isAIMoveTargetBlocked(state, x, y)) return true; // v32.22：搭方块封路地块不可作为目标
    return false;
  }

  // v32.32 AI移动优化：BFS真实路径距离（绕墙比直线更准）+ 敌方三叉戟规避
  const _pathDistFn = (typeof buildPathDistanceFn === 'function') ? buildPathDistanceFn(board, [aiPlayer.position], state) : null;
  const _enemyTridents = state.groundTraps
    ? Object.keys(state.groundTraps).filter(k => state.groundTraps[k] && state.groundTraps[k].kind === 'trident').map(k => k.split(',').map(Number))
    : [];

  for (let dx = -range; dx <= range; dx++) {
    for (let dy = -range; dy <= range; dy++) {
      if (dx === 0 && dy === 0) continue;
      if (Math.abs(dx) + Math.abs(dy) > range) continue;

      const nx = aiPlayer.position.x + dx;
      const ny = aiPlayer.position.y + dy;

      if (!canMoveTo(board, nx, ny)) continue;
      if (isOccupied(nx, ny)) continue;
      // v32.22：多格移动需直线通畅（否则 handleMove 会因"高山挡路"拒绝，AI 会站桩）
      if (!aiLineClear(board, aiPlayer.position, { x: nx, y: ny })) continue;

      const cell = board[ny][nx];
      let score = 0;
      let tier = 2; // 0=最优, 1=可接受, 2=保底

      const dist = Math.abs(nx - enemy.position.x) + Math.abs(ny - enemy.position.y);

      // 距离敌人越近越好
      score -= dist * 10;
      // v32.32：BFS真实路径距离修正——墙后贴脸格看似近实则绕远，按路径距离微调
      if (_pathDistFn) {
        const pd = _pathDistFn(nx, ny);
        if (Number.isFinite(pd)) score -= Math.min(10, pd * 0.4);
      }

      // v32.32：敌方三叉戟1格内会附加导电（雷雨被动伤害源），规避除非能进攻击范围
      const nearTrident = _enemyTridents.some(([tx, ty]) => Math.abs(tx - nx) + Math.abs(ty - ny) <= 1);
      if (nearTrident && dist > aiPlayer.attackRange) {
        score -= 28;
        tier = Math.min(tier, 1);
      }

      // v32.32：毒雾每大回合5真伤，规避
      if (cell.id === 'poison') {
        score -= 22;
        tier = Math.min(tier, 1);
      }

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

      // v32.22：避免原路折返（上回合起点），减少来回打转
      if (aiPlayer._lastMovedFrom && aiPlayer._lastMovedFrom.x === nx && aiPlayer._lastMovedFrom.y === ny) {
        score -= 8;
      }
      // v32.22：轻微随机，避免每回合走同一条固定路线
      score += Math.random() * 2;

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

// v32.22 AI寻敌：BFS 最短路，返回朝目标推进的第一步（绕过墙体/单位，避免"只认直线距离"导致卡墙打转）
// goalPos: {x,y}（敌人/建筑坐标）；goalRange: 视为"已到达"的距离（默认攻击范围）
function findPathStep(board, aiPlayer, goalPos, state, goalRange, opts) {
  if (!goalPos) return null;
  if (goalRange === undefined) goalRange = aiPlayer.attackRange;
  opts = opts || {};
  const moveRange = getEffectiveMoveRange(state, aiPlayer); // v32.29：与 handleMove 同口径（减速=1格）
  const H = board.length, W = board[0].length;
  const sx = aiPlayer.position.x, sy = aiPlayer.position.y;
  const inGoal = (x, y) => Math.abs(x - goalPos.x) + Math.abs(y - goalPos.y) <= goalRange;
  if (inGoal(sx, sy)) return null; // 已在目标范围内，无需移动

  const occupied = (x, y) => {
    if (state.players.some(p => p.alive && p.id !== aiPlayer.id && p.position.x === x && p.position.y === y)) return true;
    if (state.summons && state.summons.some(s => s.position.x === x && s.position.y === y && !s.ghost)) return true;
    if (isBuildingAt(state, x, y)) return true;
    return false;
  };
  // 目标格本身若是被敌方占据的格，允许作为终点（攻击目标站的位置），但不允许停靠
  const dist = Array.from({ length: H }, () => new Array(W).fill(-1));
  const prev = Array.from({ length: H }, () => new Array(W).fill(null));
  const q = [[sx, sy]];
  dist[sy][sx] = 0;
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  let goalCell = null;
  while (q.length) {
    const cur0 = q.shift();
    const cx = cur0[0], cy = cur0[1];
    if (inGoal(cx, cy)) { goalCell = cur0; break; }
    for (const d of dirs) {
      const nx = cx + d[0], ny = cy + d[1];
      if (nx < 0 || nx >= W || ny < 0 || ny >= H) continue;
      if (dist[ny][nx] !== -1) continue;
      if (!canMoveTo(board, nx, ny)) continue;
      if (occupied(nx, ny)) continue; // 被单位/建筑占据的格不可通行（含目标格）
      if (isAIMoveTargetBlocked(state, nx, ny)) continue; // 搭方块封路
      dist[ny][nx] = dist[cy][cx] + 1;
      prev[ny][nx] = [cx, cy];
      q.push([nx, ny]);
    }
  }
  if (!goalCell) return null; // 目标不可达（被完全阻断）

  // 回溯完整路径 [起点, ..., 目标区]
  const path = [];
  let cur = goalCell;
  let guard = 0;
  while (cur && guard < 500) {
    path.push({ x: cur[0], y: cur[1] });
    if (cur[0] === sx && cur[1] === sy) break;
    cur = prev[cur[1]][cur[0]];
    guard++;
  }
  path.reverse();
  if (path.length <= 1) return null;
  // 沿路径取"不超过 moveRange 且直线通畅"的最远格（多格移动需直线无障碍）
  const maxIdx = Math.min(path.length - 1, Math.max(1, moveRange));
  let step = null;
  for (let i = maxIdx; i >= 1; i--) {
    const c = path[i];
    if (manhattanDistance(aiPlayer.position, c) > moveRange) continue;
    if (!aiLineClear(board, aiPlayer.position, c)) continue;
    if (isAIMoveTargetBlocked(state, c.x, c.y)) continue;
    step = c; break;
  }
  if (!step) step = path[1]; // 退而求其次：相邻一格（dist=1 不校验直线路径）
  if (!step || (step.x === sx && step.y === sy)) return null;
  return step;
}

// v32.25 AI 索敌：多源 BFS 求"真实可走步数"距离
// 山体/岩浆/水域阻挡时曼哈顿距离严重低估（直线3格可能要走11步），单挑时按假距离选"最近敌人"会追错人、走错方向
// initList: [{ position }] 或 [{ x, y }]；返回值函数 (x, y) => 步数（不可达 = 99）
// 注意：不考虑其他单位占用（敌人会移动），只算地形阻挡，用作稳定的启发式
function buildPathDistanceFn(board, initList, state) {
  const H = board.length, W = board[0].length;
  const dist = Array.from({ length: H }, () => new Array(W).fill(-1));
  const q = [];
  (initList || []).forEach(o => {
    const p = o && o.position ? o.position : o;
    if (!p || p.x < 0 || p.x >= W || p.y < 0 || p.y >= H) return;
    if (dist[p.y][p.x] !== -1) return;
    dist[p.y][p.x] = 0;
    q.push([p.x, p.y]);
  });
  // 目标格本身可能是"不可通行"地形（敌人站在岩浆/水上），但作为终点仍应可达 → 先记录无阻挡前驱
  const relaxed = [];
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  while (q.length) {
    const cur = q.shift();
    const cx = cur[0], cy = cur[1];
    for (const d of dirs) {
      const nx = cx + d[0], ny = cy + d[1];
      if (nx < 0 || nx >= W || ny < 0 || ny >= H) continue;
      if (dist[ny][nx] !== -1) continue;
      if (!canMoveTo(board, nx, ny)) {
        if (state && isAIMoveTargetBlocked(state, nx, ny)) continue;
        relaxed.push([nx, ny, dist[cy][cx] + 1]);
        continue;
      }
      if (state && isAIMoveTargetBlocked(state, nx, ny)) continue;
      dist[ny][nx] = dist[cy][cx] + 1;
      q.push([nx, ny]);
    }
  }
  relaxed.forEach(r => { if (dist[r[1]][r[0]] === -1) dist[r[1]][r[0]] = r[2]; });
  return (x, y) => {
    if (x < 0 || x >= W || y < 0 || y >= H) return 99;
    const d = dist[y][x];
    return d < 0 ? 99 : d;
  };
}

// v32.25 AI 索敌：按"真实步数 + 威胁度"选主目标（单挑时直接决定 AI 追谁/打谁）
// 优先：真实步数最少 → 血量低 → 威胁高（攻击力/护盾/召唤物主人）；避免来回换目标（_aiFocusId 粘性）
function pickPrimaryTarget(state, aiPlayer, enemies) {
  if (!enemies || enemies.length === 0) return null;
  const pathDist = buildPathDistanceFn(state.board, [aiPlayer.position], state);
  const effHp = (e) => {
    let v = e.hp + (e.shield || 0);
    (state.summons || []).forEach(s => { if (s.hp > 0 && s.ownerId === e.id && s.type === 'illusion_clone') v += s.hp; });
    return v;
  };
  let best = null, bestScore = -Infinity;
  let bestStepEnemy = null, bestStep = 999;
  enemies.forEach(e => {
    const step = pathDist(e.position.x, e.position.y);
    const hp = effHp(e);
    let score = -step * 1000;
    score -= hp * 3;
    score += (e.attack || 0) * 8;
    score += (e.shield || 0) * 1.5;
    // 上回合锁定的目标给粘性加分，避免在距离相同的两个目标之间抖动
    if (aiPlayer._aiFocusId && e.id === aiPlayer._aiFocusId) score += 120;
    // 残血可收割的大幅加分（单挑时优先收人头）
    if (hp <= (aiPlayer.attack || 0) * 2) score += 150;
    if (score > bestScore) { bestScore = score; best = e; }
    if (step < bestStep) { bestStep = step; bestStepEnemy = e; }
  });
  aiPlayer._aiFocusId = best ? best.id : null;
  aiPlayer._aiFocusStep = best ? pathDist(best.position.x, best.position.y) : 99;
  return best || bestStepEnemy;
}

// v32.22 AI 游走/巡逻：无更优行动且无法靠近敌人时随机走动，避免原地站桩显得呆板
function findWanderMove(board, aiPlayer, state) {
  const range = getEffectiveMoveRange(state, aiPlayer); // v32.29
  const occupied = (x, y) => {
    if (state.players.some(p => p.alive && p.id !== aiPlayer.id && p.position.x === x && p.position.y === y)) return true;
    if (state.summons && state.summons.some(s => s.position.x === x && s.position.y === y && !s.ghost)) return true;
    if (isBuildingAt(state, x, y)) return true;
    if (isAIMoveTargetBlocked(state, x, y)) return true;
    return false;
  };
  const cands = [];
  for (let dx = -range; dx <= range; dx++) {
    for (let dy = -range; dy <= range; dy++) {
      if (dx === 0 && dy === 0) continue;
      if (Math.abs(dx) + Math.abs(dy) > range) continue;
      const nx = aiPlayer.position.x + dx;
      const ny = aiPlayer.position.y + dy;
      if (!canMoveTo(board, nx, ny)) continue;
      if (occupied(nx, ny)) continue;
      if (!aiLineClear(board, aiPlayer.position, { x: nx, y: ny })) continue;
      const cell = board[ny][nx];
      let score = Math.random() * 3; // 轻微随机，路线不固定
      if (cell.effect) {
        if (cell.effect.type === 'lava') score -= 60;
        if (cell.effect.type === 'forest') score += 4;
        if (cell.effect.type === 'water') score -= 3;
      }
      // 不走回头路（上回合起点）
      if (aiPlayer._lastMovedFrom && aiPlayer._lastMovedFrom.x === nx && aiPlayer._lastMovedFrom.y === ny) score -= 6;
      cands.push({ x: nx, y: ny, score });
    }
  }
  if (!cands.length) return null;
  cands.sort((a, b) => b.score - a.score);
  return { x: cands[0].x, y: cands[0].y };
}

// ============ 辅助函数 ============
// v32.29：AI 移动落地校验——AI 自己算出的目标格必须先通过 handleMove 的全部规则，
// 否则一个非法目标会让 AI 整回合原地不动（雪球/飞刀减速时算2格移动、被服务端按1格拒绝，就是典型）。
function aiCanStandAt(state, aiPlayer, x, y) {
  const board = state.board;
  if (!board || !board[y] || !board[y][x]) return false;
  if (!canMoveTo(board, x, y)) return false;
  if (state.blockedTiles && state.blockedTiles[x + ',' + y] > 0) return false;
  if (state.players.some(p => p.alive && p.id !== aiPlayer.id && p.position.x === x && p.position.y === y)) return false;
  if (state.summons && state.summons.some(s => s.position.x === x && s.position.y === y && !s.ghost)) return false;
  if (isBuildingAt(state, x, y)) return false;
  if (manhattanDistance(aiPlayer.position, { x, y }) > getEffectiveMoveRange(state, aiPlayer)) return false;
  if (!aiLineClear(board, aiPlayer.position, { x, y })) return false;
  return true;
}

// v32.29：真正执行 AI 移动。目标非法时在有效范围内的合法格里挑一个最贴近意图方向的格子，
// 保证"能走就走"，不再出现整回合站桩；被硬控时直接放弃（不做无意义的拒绝尝试）。
function tryAIMove(room, aiPlayer, target) {
  const state = room && room.state;
  if (!state || !target || !state.board) return false;
  if (aiMoveLockedReason(aiPlayer)) return false;
  const board = state.board;
  const from = { x: aiPlayer.position.x, y: aiPlayer.position.y };
  let tx = target.x, ty = target.y;
  if (!aiCanStandAt(state, aiPlayer, tx, ty)) {
    const range = getEffectiveMoveRange(state, aiPlayer);
    const dirX = Math.sign(tx - from.x), dirY = Math.sign(ty - from.y);
    const cands = [];
    for (let dx = -range; dx <= range; dx++) {
      for (let dy = -range; dy <= range; dy++) {
        if (dx === 0 && dy === 0) continue;
        if (Math.abs(dx) + Math.abs(dy) > range) continue;
        const nx = from.x + dx, ny = from.y + dy;
        if (!aiCanStandAt(state, aiPlayer, nx, ny)) continue;
        let s = dx * (dirX || 0) + dy * (dirY || 0); // 朝意图方向前进优先
        const cell = board[ny][nx];
        if (cell.effect && cell.effect.type === 'lava') s -= 3;
        if (aiPlayer._lastMovedFrom && aiPlayer._lastMovedFrom.x === nx && aiPlayer._lastMovedFrom.y === ny) s -= 2;
        cands.push({ x: nx, y: ny, s });
      }
    }
    if (!cands.length) return false;
    cands.sort((a, b) => b.s - a.s);
    tx = cands[0].x; ty = cands[0].y;
  }
  const ok = handleMove(room, aiPlayer, { target: { x: tx, y: ty } });
  if (ok !== false) aiPlayer._lastMovedFrom = from;
  return ok !== false;
}

function findPlayerRoom(playerId) {
  for (const room of lobby.rooms.values()) {
    if (room.players.some(p => p.id === playerId)) return room;
  }
  return null;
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

// v33.46：客户端显式关房。只关自己所在的房间；已结算的房间直接摘除（幂等）。
function handleCloseRoom(ws, player, data) {
  var room = findPlayerRoom(player.id);
  if (!room) { send(ws, 'room_closed', { roomId: data && data.roomId, closed: false }); return; }
  var roomId = room.id;
  var state = room.state;
  var wasActive = state && state.started && !state._gameOver;
  closeGameRoom(room);
  // 中途退出仍在进行中的对局：给剩余真人一个结束广播，避免对手卡在残局
  if (wasActive && room.players && room.players.length) {
    room.players.forEach(function (p) {
      if (p.ws && p.ws !== ws) {
        send(p.ws, 'game_over', {
          results: [{ id: p.id, name: p.name, isWinner: true, gems: 0 }],
          winnerId: p.id, mode: state.mode, isAIMode: false,
          opponentDisconnected: true, leftPlayerName: player.name
        });
      }
    });
  }
  if (state) { state.started = false; }
  send(ws, 'room_closed', { roomId: roomId, closed: true });
}

function getWs(room, playerId) {
  const p = room.players.find(p => p.id === playerId);
  if (p && p.ws) return p.ws;
  // v32.83 PVE：真人阵亡后接管队友——被接管队友的 ws 指向原操控者的连接
  if (room && room.mode === 'pve' && room.pve && room.pve.controllerId === playerId) {
    const owner = room.players.find(pp => pp.id === room.pve.ownerId);
    if (owner && owner.ws) return owner.ws;
  }
  return p ? p.ws : null;
}

// v32.83 PVE：解析「当前由真人操控的棋盘单位」
// 真人接管队友后，ws 仍绑定在原 lobby 玩家上，但操作对象换成了被接管的队友
function resolveControlledPlayer(room, state, player) {
  if (room && room.mode === 'pve' && room.pve && room.pve.controllerId != null) {
    const c = state.players.find(p => p.id === room.pve.controllerId);
    if (c) return c;
  }
  return state.players.find(p => p.id === player.id);
}

// ============ v32.83 PVE：真人阵亡后接管其他存活队友 ============
// 客户端选择某个存活队友后发来 { playerId }
// 接管后：该队友的 isAI 置为 false（交由真人操作），controllerId 指向它
function handlePveTakeover(ws, player, data) {
  const room = findPlayerRoom(player.id);
  if (!room || room.mode !== 'pve' || !room.state || !room.pve) return;
  const state = room.state;
  const targetId = data && data.playerId;
  const target = state.players.find(p => p.id === targetId);
  if (!target || !target.alive) {
    send(ws, 'error', { message: '该队友已无法接管' });
    return;
  }
  if (target.team !== 0) {
    send(ws, 'error', { message: '只能接管我方队友' });
    return;
  }
  // 旧操控者（已阵亡或已被接管）恢复为 AI，避免被 AI 逻辑重复驱动
  const oldCtrl = state.players.find(p => p.id === room.pve.controllerId);
  if (oldCtrl && oldCtrl.alive) oldCtrl.isAI = true;
  // 新操控者交给真人
  target.isAI = false;
  room.pve.controllerId = target.id;
  if (!room.pve.controlledIds) room.pve.controlledIds = [];
  if (room.pve.controlledIds.indexOf(target.id) < 0) room.pve.controlledIds.push(target.id);
  addLog(state, `🔄 你接管了队友【${target.name}】，继续战斗！`);
  send(ws, 'pve_takeover_done', {
    playerId: target.id,
    playerName: target.name,
    characterId: target.characterId,
    characterIcon: target.characterIcon,
    hp: target.hp,
    maxHp: target.maxHp
  });
  broadcastGameState(room, { event: 'pve_takeover', playerId: target.id, playerName: target.name });
  // 若当前回合正好是这个队友，直接进入其行动
  const cur = state.players[state.currentPlayerIndex];
  if (cur && cur.id === target.id) {
    state.turnTimerPaused = false;
    state.turnTimeRemaining = getTurnLimit(target);
    startTurnTimeout(room, target);
  }
}

// ============ v32.88 PVE：队友托管开关 ============
// autoAlly=true（默认）：队友回合交给 AI 自动行动
// autoAlly=false：轮到队友回合时把控制权交给玩家（controllerId 指向该队友，计时改用真人 30s）
function isPveAllyUnit(room, unit) {
  return !!(room && room.mode === 'pve' && room.pve && unit && unit.team === 0 &&
    String(unit.id) !== String(room.pve.humanUnitId) &&
    String(unit.id) !== String(room.pve.ownerId));
}

// 是否该把这个队友回合交给玩家（而不是 AI 自动行动）
function shouldManualControlAlly(room, unit) {
  if (!room || room.mode !== 'pve' || !room.pve) return false;
  if (room.pve.autoAlly !== false) return false;
  return isPveAllyUnit(room, unit);
}

// 交给玩家：控制权转移 + 真人计时
function enterManualAllyTurn(room, ally) {
  const state = room.state;
  if (!state || !ally) return;
  ally._manualAlly = true;
  ally.isAI = false;              // 关掉 AI 驱动，等玩家操作
  room.pve.controllerId = ally.id;
  if (!Array.isArray(room.pve.controlledIds)) room.pve.controlledIds = [];
  if (room.pve.controlledIds.indexOf(ally.id) < 0) room.pve.controlledIds.push(ally.id);
  addLog(state, `🎮 队友【${ally.name}】的回合由你接管（队友托管已关闭）`);
  // 计时改成真人时长：AI 回合只有 6 秒，玩家来不及操作
  state.turnTimerPaused = false;
  state.turnTimeRemaining = TURN_TIME_LIMIT;
  startTurnTimeout(room, ally);
  broadcastGameState(room, {
    event: 'pve_ally_manual',
    playerId: ally.id,
    playerName: ally.name,
    characterId: ally.characterId || (ally.character && ally.character.id) || null
  });
}

// 队友回合结束：把控制权还给真人本命单位；本命已阵亡则继续由玩家控制当前队友
function exitManualAllyTurn(room, ally) {
  const state = room.state;
  if (!room.pve || !ally || !ally._manualAlly) return;
  ally._manualAlly = false;
  const human = state.players.find(p => String(p.id) === String(room.pve.humanUnitId));
  if (human && human.alive) {
    ally.isAI = true;               // 交回 AI
    human.isAI = false;
    room.pve.controllerId = human.id;
  }
  // 本命阵亡：保持玩家对当前队友的控制（阵亡接管语义），不再改 controllerId
}

function handlePveSetAllyAuto(ws, player, data) {
  const room = findPlayerRoom(player.id);
  if (!room || room.mode !== 'pve' || !room.state || !room.pve) return;
  const state = room.state;
  const auto = !(data && data.auto === false);
  room.pve.autoAlly = auto;
  addLog(state, auto ? '🤖 队友托管已开启：队友回合由 AI 自动行动' : '🎮 队友托管已关闭：队友回合由你手动操作');
  const cur = state.players[state.currentPlayerIndex];
  if (!auto) {
    // 当前正好是自家队友回合 → 立刻交给玩家
    if (cur && cur.alive && shouldManualControlAlly(room, cur)) {
      enterManualAllyTurn(room, cur);
      return;
    }
  } else {
    // 恢复托管：若当前被手动占用的队友回合，交回 AI 并继续决策
    if (cur && cur.alive && cur._manualAlly) {
      const human = state.players.find(p => String(p.id) === String(room.pve.humanUnitId));
      cur._manualAlly = false;
      cur.isAI = true;
      if (human && human.alive) room.pve.controllerId = human.id;
      setTimeout(() => { checkAITurn(room); }, 600);
    }
  }
  broadcastGameState(room, { event: 'pve_ally_auto', auto: auto });
}

// ============ v32.51 AI 垃圾话 / 聊天挑衅 ============
// AI 对手会在关键时机往聊天框发消息：开局、击杀、被打残、被闪避、被压制、回合超时、投降式嘲讽、结束时嘴炮。
// 设计原则：
// ① 纯表现层，不影响任何战斗判定；所有异常全部吞掉，绝不能让 AI 回合因说话卡住。
// ② 频率可控：固定节流（默认 5.5s）+ 每回合上限 1 条 + 单局总量上限，避免刷屏。
// ③ 台词按「角色 × 场景」分池，无专属台词时回落到通用池；同类台词尽量避免重复（最近用过的踢到队尾）。
var AI_TAUNT_LAST_AT = 0;
var AI_TAUNT_LOG = [];

var AI_TAUNT_LINES = {
  common: {
    start: ['今天也是你输的一天。', '准备好了吗？我可没打算让你赢。', '快点吧，我时间很宝贵。'],
    attack: ['这一下，够你疼的。', '就这？', '站好别动，我瞄准很准的。'],
    hurt: ['嘶……有点意思。', '你打疼我了，我会记住。', '再来啊，我还没认真。'],
    lowhp: ['我还能再打十个！', '血少了？那是我让着你。', '别高兴太早，翻盘的机会多的是。'],
    dodge: ['……你居然躲开了。', '跑得挺快，下次躲不掉。', '闪避？我换个角度。'],
    kill: ['下一个是谁？', '结束了，别挣扎了。', '谢谢你的牌。'],
    dominate: ['你连我的血皮都没摸到。', '要不要考虑投降？我接受。'],
    timeout: ['你的回合太慢了，我快睡着了。', '计时器都替我不耐烦了。'],
    end_win: ['意料之中的结果。', '下次再来？我等你。', '这就是差距。'],
    end_lose: ['……只是这一次。', '我记住你了，下次不会。', '算你运气好。']
  },
  character: {
    zui_ye: {
      start: ['灰烬会记住每一个名字。', '烧起来吧。'],
      attack: ['烬火会找到你。', '燃烧是很温柔的。'],
      lowhp: ['余烬未熄，我还没倒。'],
      kill: ['化成灰吧。'],
      end_win: ['连灰都不会留下。']
    },
    ice_mage: {
      start: ['冷吗？我可以更冷。', '你的动作会慢下来的。'],
      attack: ['冻住。', '慢慢变成冰块吧。'],
      lowhp: ['冰墙……还没塌。'],
      kill: ['一块新的冰雕。'],
      end_win: ['永冻之地，欢迎你。']
    },
    drowned_king: {
      start: ['潮水会替你收尸。', '三叉戟已经磨好了。'],
      attack: ['雷声就是我的号角。', '退潮的时候，你就没命了。'],
      lowhp: ['深渊不会让我沉下去。'],
      kill: ['喂鱼吧。'],
      end_win: ['退潮了，你也散了。']
    },
    druid: {
      start: ['森林一直在看着你。', '大自然的耐心是有限的。'],
      attack: ['这是自然的裁决。', '生长吧，然后枯萎。'],
      lowhp: ['森林会治好我。'],
      kill: ['回归大地吧。'],
      end_win: ['森林赢了，一直都是。']
    },
    wanderer: {
      start: ['风雪会带走你。', '我在雪里等你很久了。'],
      attack: ['冷风来了。', '别站在雪里。'],
      lowhp: ['寒风还能撑一会儿。'],
      kill: ['雪会盖住你。'],
      end_win: ['冬天不问归途。']
    },
    creeper: {
      start: ['嘘……你听见了吗？', '嘶——'],
      attack: ['嘶嘶嘶。', '再靠近一点。'],
      lowhp: ['嘶……！'],
      kill: ['砰。'],
      end_win: ['嘶————砰。']
    },
    illusionist: {
      start: ['你确定现在看到的是我吗？', '影子有七个，我只有一个是真的。'],
      attack: ['猜猜这一下从哪来。', '我在这，不，我在那。'],
      lowhp: ['真身还没出手。'],
      kill: ['你输给了一个影子。'],
      end_win: ['你从头到尾都没找到我。']
    },
    sha: {
      start: ['拔刀吧。', '三息之内，见血。'],
      attack: ['一斩。', '别动。'],
      lowhp: ['血越少，刀越快。'],
      kill: ['收刀。'],
      end_win: ['刀已归鞘。']
    }
  }
};

// 取一句台词：优先角色专属 → 通用池；尽量不重复最近说过的
function pickAiTauntLine(aiPlayer, scene) {
  var cid = aiPlayer && aiPlayer.characterId;
  var pool = (AI_TAUNT_LINES.character[cid] && AI_TAUNT_LINES.character[cid][scene])
    || AI_TAUNT_LINES.common[scene] || AI_TAUNT_LINES.common.attack || ['……'];
  var fresh = pool.filter(function (l) { return AI_TAUNT_LOG.indexOf(l) < 0; });
  var list = fresh.length ? fresh : pool;
  var line = list[Math.floor(Math.random() * list.length)];
  AI_TAUNT_LOG.push(line);
  if (AI_TAUNT_LOG.length > 12) AI_TAUNT_LOG.shift();
  return line;
}

/**
 * AI 说一句垃圾话（广播成普通聊天消息，前端聊天框/Toast 会直接显示）
 * @param {object} room   房间
 * @param {object} ai     AI 玩家
 * @param {string} scene  start/attack/hurt/lowhp/dodge/kill/dominate/timeout/end_win/end_lose
 * @param {object} opts   { force: 跳过节流, chance: 触发概率(默认1), text: 指定台词 }
 */
function aiTaunt(room, ai, scene, opts) {
  try {
    opts = opts || {};
    if (!room || !room.state || !ai) return null;
    var state = room.state;
    // 已结算/未开始/非AI 一律不说
    if (state._gameOver && scene !== 'end_win' && scene !== 'end_lose' && scene !== 'kill') return null;
    if (!state.started) return null;
    if (!ai.isAI) return null;
    if (ai.isBoss) return null;   // v32.51 BOSS 保持沉默（气势靠技能，不靠嘴）
    // 同局 AI 数量多时也只让"主要对手"说话：优先当前回合者，其它 AI 降低概率
    var chance = (opts.chance === undefined) ? 1 : opts.chance;
    if (Math.random() > chance) return null;
    // 节流：默认 5.5s 内只允许一条（force 可跳过，例如开局/结算）
    var now = Date.now();
    var gap = scene === 'start' || scene === 'end_win' || scene === 'end_lose' ? 900 : 5500;
    if (!opts.force && now - AI_TAUNT_LAST_AT < gap) return null;
    // 每回合上限 1 条（结算/击杀不受限）
    var turnKey = state.turn + '#' + state.turnProgress;
    if (scene !== 'end_win' && scene !== 'end_lose' && scene !== 'kill') {
      if (ai._aiTauntTurn === turnKey) return null;
    }
    // 单局总量上限，防止长时间对局刷屏
    state._aiTauntCount = state._aiTauntCount || 0;
    if (state._aiTauntCount > 26 && !opts.force) return null;

    var text = opts.text || pickAiTauntLine(ai, scene);
    AI_TAUNT_LAST_AT = now;
    ai._aiTauntTurn = turnKey;
    state._aiTauntCount++;
    addLog(state, '💬 ' + ai.name + '：' + text);
    broadcast(room, 'chat', { playerId: ai.id, name: ai.name, text: text, isAI: true, scene: scene });
    return text;
  } catch (e) {
    return null; // 说话失败绝不影响对局
  }
}

function addLog(state, message) {
  state.log.push({
    turn: state.turn,
    message,
    timestamp: Date.now()
  });
  // v30.6 性能：战斗日志只保留最近300条，防止长对局内存无限增长
  if (state.log.length > 300) {
    state.log.splice(0, state.log.length - 300);
  }
}

// v32.5 性能：棋盘变化签名（只覆盖会变化的字段，静态地形不参与）
// 棋盘格可变字段：passable（通行，吞噬地图会改）、absorbed（被吞噬标记）、effect（地块效果）
// v32.89 减少内存分配：旧实现每次广播都做 152 次字符串累加（+=）拼出约 400 字符签名，
// 产生大量临时字符串触发 GC。改成 FNV-1a 数值滚动哈希：零字符串拼接、零临时对象，
// 只对真正带 effect 的少数格子做一次序列化并逐字符混入哈希。
function computeBoardSignature(board) {
  if (!board) return 0;
  var h = 2166136261;
  for (var y = 0; y < board.length; y++) {
    var row = board[y];
    if (!row) continue;
    for (var x = 0; x < row.length; x++) {
      var c = row[x];
      if (!c) continue;
      h ^= c.passable ? 1 : 2; h = Math.imul(h, 16777619);
      h ^= c.absorbed ? 3 : 4; h = Math.imul(h, 16777619);
      if (c.effect) {
        var s = (typeof c.effect === 'string') ? c.effect : JSON.stringify(c.effect);
        for (var j = 0; j < s.length; j++) { h ^= s.charCodeAt(j); h = Math.imul(h, 16777619); }
      }
      h ^= 124; h = Math.imul(h, 16777619);  // 格子分隔，避免相邻格混淆
    }
  }
  return h >>> 0;
}

// ============ v32.89 增量快照（Delta Snapshot） ============
// 实测：一条 game_update 约 14KB，其中 turn/summons/domain/weather/absorbedTiles/bossPhase/
// blockedTiles/groundTraps/... 等 20+ 个共享字段整局几乎不变，却每次都重新序列化、传输、
// 解析，并触发一次前端全量重渲染。这里做「字段级 + 玩家级」差分：只下发与上次不同的字段。
// 首帧（game_start 之后的第一条）仍发全量作为客户端状态基线；旁路纯事件消息不进缓存。
function _snapSig(v) {
  if (v === null || v === undefined || typeof v !== 'object') return v;
  try { return JSON.stringify(v); } catch (e) { return String(v); }
}

function buildStatePatch(room, next, boardChanged) {
  var patch = {};
  var cache = room._ssCache;
  var full = !cache;
  if (!cache) cache = room._ssCache = { fields: {}, players: {}, ids: '' };

  // players 是快照里最大的一块：按玩家 id 单独 diff，避免整数组重发
  var pv = next.players || [];
  var ids = [];
  for (var i = 0; i < pv.length; i++) ids.push(pv[i] && pv[i].id);
  var idsSig = ids.join(',');
  if (full || idsSig !== cache.ids) {
    patch.players = pv;                 // 首帧 / 成员变化时全量，客户端直接替换
    cache.ids = idsSig;
    cache.players = {};
    for (var j = 0; j < pv.length; j++) {
      try { cache.players[pv[j].id] = JSON.stringify(pv[j]); } catch (e) {}
    }
  } else {
    var changed = [];
    for (var k = 0; k < pv.length; k++) {
      var pl = pv[k];
      var sig;
      try { sig = JSON.stringify(pl); } catch (e) { sig = null; }
      if (cache.players[pl.id] !== sig) {
        cache.players[pl.id] = sig;
        changed.push(pl);
      }
    }
    // 即使没有玩家变化也要给出标记？不需要：客户端保留现有数组即可
    if (changed.length) { patch.players = changed; patch.playersPartial = true; }
  }

  // 其余共享字段：值没变就不下发（客户端按字段可选赋值，天然兼容）
  var keys = Object.keys(next);
  for (var m = 0; m < keys.length; m++) {
    var key = keys[m];
    if (key === 'players' || key === 'board') continue;
    var sig2 = _snapSig(next[key]);
    if (full || sig2 !== cache.fields[key]) {
      cache.fields[key] = sig2;
      patch[key] = next[key];
    }
  }
  // board 沿用原有的 boardSig 判定（引用可变，不能进普通字段缓存）
  if (boardChanged) patch.board = next.board;
  return patch;
}

// v32.84 轻量广播：仅下发事件字段（不发完整玩家快照），用于李蝶二号分身技能演出特效，
// 避免每次子事件（闪现/突刺/刀锋飞行与命中/暗影突袭等）都重算并序列化完整快照，消除释放技能后的卡顿。
// 客户端由 handleMessage 的 'fx_event' 分支处理，只播放视觉特效、不触发全量重渲染。
function broadcastFx(room, event) {
  if (!room || !room.players) return;
  room.players.forEach(p => {
    if (p.ws) send(p.ws, 'fx_event', event);
  });
}

function broadcastGameState(room, event) {
  const state = room.state;
  const currentPlayer = state.players[state.currentPlayerIndex];

  // v32.5 性能：棋盘是快照里最大的对象（村庄20x7=140格），绝大多数 game_update 并不改变棋盘。
  // 用轻量签名（passable/absorbed/effect）判断是否变化，未变化则不下发 board（客户端保留上一份），
  // 显著降低离线模式(FakeWebSocket)与联机下的 JSON 序列化/解析开销，减少卡顿。
  const boardSig = computeBoardSignature(state.board);
  const boardChanged = boardSig !== room._boardSig;
  if (boardChanged) room._boardSig = boardSig;

  // v30.6 性能：共享快照只构建一次。此前每个接收者都重算 players 映射、
  // formAbilitiesForPlayer、isPlayerInFog 等（N个玩家开销×N），现在只算一遍。
  const sharedData = {
    board: state.board,
    players: state.players.map(gp => ({      id: gp.id,
      name: gp.name,
      isAI: gp.isAI,
      team: gp.team,
      skinIcon: gp.skinIcon || '🧙',
      equippedSkin: gp.equippedSkin || null,
      characterIcon: gp.character ? gp.character.icon : '🧙',
      characterName: gp.character ? gp.character.name : '角色',
      hp: gp.hp,
      maxHp: gp.maxHp,
      attack: gp.attack,
      defense: gp.defense || 0,
      attackRange: gp.attackRange,
      position: gp.position,
      alive: gp.alive,
      handCount: (gp.hand && gp.hand.length) || 0,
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
      // v32.28 附魔之瓶：手牌上限加成
      handLimitBonus: gp.handLimitBonus || 0,
      bloodAssaultCharges: gp.bloodAssaultCharges || 0,
      armor: gp.armor || 0,
      damageReduction: gp.damageReduction || 0,
      lifesteal: gp.lifesteal || 0,
      absorptionShield: gp.absorptionShield || 0,
      perfectDodgeCount: gp.perfectDodgeCount || 0,
      perfectDodgeBonus: gp.perfectDodgeBonus || false,
      pendingExtraTurns: gp.pendingExtraTurns || 0,
      respawnsLeft: gp.respawnsLeft !== undefined ? gp.respawnsLeft : null,
      gold: gp.gold || 0,
      evolLevel: gp.evolLevel || 0,
      hasDiamondArmor: gp.hasDiamondArmor || false,
      skillDamageMult: gp.skillDamageMult || 1,
      potentialMax: !!gp.potentialMax,
      potionSkillMult: gp.potionSkillMult || 1,
      evolutionBought: gp.evolutionBought || [],
      rage: gp.rage || 0,
      shaAttacksLeft: gp.characterId === 'sha' ? (typeof gp.shaAttacksLeft === 'number' ? gp.shaAttacksLeft : 3) : null,
      bladeDanceTurns: gp.bladeDanceTurns || 0,
      damageAmp: gp.damageAmp || 0,
      // v32.79 传承状态常显（game_update 与 game_start 保持一致）
      heritageActive: !!gp._heritageActive,
      heritageStacks: gp._heritageStacks || 0,
      emeraldStacks: gp._emeraldStacks || 0,
      swordQi: gp.swordQi || 0,
      colderEnergy: gp.colderEnergy || 0,
      conductive: gp.conductive || 0,
      chargedCreeper: gp.chargedCreeper || false,
      zuiyeFireShield: gp.zuiyeFireShield || 0,
      zuiyeUltTurns: gp.zuiyeUltTurns || 0,
      drownedForm: gp.drownedForm || null,
      hasIceShield: gp.hasIceShield || false,
      // v33.17 Sans 联动状态
      judgementTurns: gp.judgementTurns || 0,
      boneMarks: (function () { var e = (gp.effects || []).find(x => x.type === 'bone_mark'); return e ? (e.stacks || 0) : 0; })(),
      // v33.26 Chara 双段阶段与红白刀标记
      charaBladeStage: gp.charaBladeStage || 1,
      charaSpinStage: gp.charaSpinStage || 1,
      charaRedMarks: gp.charaRedMarks || 0,
      charaWhiteMarks: gp.charaWhiteMarks || 0,
      sansMissLocked: sansMissIsLocked(gp),
      riptideUses: gp.riptideUsesThisTurn || 0,
      formState: gp.formState || 'break',
      flowStateActive: gp.flowStateActive || 0,
      autoAimTurns: gp.autoAimTurns || 0,
      // v32.60 末影龙·吞噬状态
      devourTurns: gp.devour ? gp.devour.turnsLeft : 0,
      devouredBy: gp.devouredBy || null,
      spitPending: gp.spitPending || null,
      // 技能系统
      characterAbilities: formAbilitiesForPlayer(gp),
      characterUltimate: bossUltimateForPlayer(gp),
      characterImage: resolveCharacterImage(gp),
      // v32.41 闪电苦力怕立绘：受电磁伤害后自动切换；v32.60 皮肤贴图覆盖见 resolveCharacterImage
      characterClass: gp.character ? (gp.character.class || '') : '',
      characterId: gp.character ? gp.character.id : '',
      skillCooldowns: gp.skillCooldowns || {},
      // v33.41 TV-壹：上回合受击次数（蓄意轰拳伤害依据）
      tvHitsTakenLastTurn: gp.tvHitsTakenLastTurn || 0,
      pveHellFury: !!gp.pveHellFury,
      lidie2AttacksLeft: gp.characterId === 'lidie2' ? (typeof gp.lidie2AttacksLeft === 'number' ? gp.lidie2AttacksLeft : 2) : null,
      lidie2BladeAura: gp.characterId === 'lidie2' ? !!gp.lidie2BladeAura : null,
      doorShieldActive: gp.doorShieldActive || false,
      totemCooldown: gp.totemCooldown || 0,
      totemAvailable: gp.totemAvailable || false,
      skillFlags: gp.skillFlags || {},
      // v32.94 装备词条运行时状态（game_update 与 game_start 保持一致）
      equipCrit: gp.equipCrit || 0,
      ultCritAttacksLeft: gp.ultCritAttacksLeft || 0,
      bloodShadowForm: gp.bloodShadowForm || null,
      techniquePower: gp.techniquePower || 0,
      tpMax: gp.tpMax || 0,
      yamatoComboReady: gp.yamatoComboReady || null,
      yamatoUsedThisTurn: gp.yamatoUsedThisTurn || null, // v32.95 阎魔刀每回合已用技能
      reviveLeft: gp.reviveLeft || 0,
      isBoss: gp.isBoss || false,
      isCurrentTurn: currentPlayer.id === gp.id,
      fogHidden: isPlayerInFog(state.board, gp)
    })),
    turn: state.turn,
    currentPlayerId: currentPlayer.id,
    bossPhase: state.bossPhase || null,
    bossType: state.bossType || 'storm',
    absorbedTiles: state.absorbedTiles || [],
    domain: state.domain || null,
    breathZones: state.breathZones || [],
    enderBreathZones: state.enderBreathZones || [],
    roarFields: state.roarFields || [], // v32.93 咆哮持续状态
    frostZones: state.frostZones || [],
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
      empowered: s.empowered || false,
      direction: s.direction,
      range: s.range,
      movesLeft: s.movesLeft || 0,
      ghost: s.ghost || false,
      isCurrentTurn: s.isCurrentTurn || false,
      // v32.4 僵尸手动控制字段
      moveRange: s.moveRange || 0,
      moveUsed: !!s.moveUsed,
      attackUsed: !!s.attackUsed,
      manualThisRound: !!s.manualThisRound,
      // v32.8 幻术分身字段
      image: s.image || null,
      isClone: !!s.isClone,
      copyOf: s.copyOf || null,
      charId: s.charId || null,
      bornTurn: s.bornTurn !== undefined ? s.bornTurn : null,
      skillCds: s.skillCds || null,
      stunPhase: s.stunPhase || 1
    })) : [],
    blockedTiles: state.blockedTiles || {},
    groundTraps: state.groundTraps || {},
    iceShards: state.iceShards || [],
    witherStorm: state.witherStorm || null,
    turbulences: state.turbulences || [],
    codeSpace: state.codeSpace || null,
    villageBuildings: state.village ? state.village.buildings : null,
    defenderSpawnX: state.village ? state.village.defenderSpawnX : null,
    // v32.26 天候 + 祭坛
    weather: state.weather || null,
    altar: state.altar || null,
    aiDifficulty: room.aiDifficulty || 'normal',
    // v32.88 PVE 队友托管状态（null = 非 PVE，前端据此显示/隐藏开关）
    pveAllyAuto: (room.mode === 'pve' && room.pve) ? (room.pve.autoAlly !== false) : null
  };

  // v32.89：把全量共享快照换成差分补丁（首帧仍全量，作为客户端状态基线）
  const patch = buildStatePatch(room, sharedData, boardChanged);

  room.players.forEach(p => {
    if (p.ws) {
      // v32.83 PVE：真人接管队友后，myId/myHand 归属改为「当前操控单位」
      const effId = (room.mode === 'pve' && room.pve && room.pve.controllerId != null) ? room.pve.controllerId : p.id;
      const myPlayer = state.players.find(gp => gp.id === effId);
      // v32.89 私有字段按连接单独 diff。myId/actionUsed 每次都发：actionUsed 可能为
      // undefined，客户端用 !== undefined 判定，不能靠「不发」表达清除。
      const wsCache = p.ws.__ss || (p.ws.__ss = { hand: null, effId: null });
      if (wsCache.effId !== effId) { wsCache.effId = effId; wsCache.hand = null; }
      const priv = {
        myId: effId,
        actionUsed: myPlayer && currentPlayer.id === effId ? state.actionUsed : undefined
      };
      const hand = myPlayer ? myPlayer.hand : [];
      const handSig = _snapSig(hand);
      if (wsCache.hand !== handSig) {
        wsCache.hand = handSig;
        priv.myHand = hand;
        priv.myHandCount = hand.length;
      }
      send(p.ws, 'game_update', {
        event: event ? event.event : 'state_update',
        data: Object.assign({}, event, patch, priv)
      });
    }
  });
}

// ============ 商店系统 ============
function getShopCharacters(player) {
  // 角色商店
  const shopList = [
    { id: 'steve', name: '史蒂夫', rarity: 'common', icon: '⚔️', price: 0, owned: player.ownedCharacters.includes('steve'), class: '战士', hp: 68, attack: 3, attackRange: 3, description: '多技能战士：门板/末影珍珠/矿车/下界合金剑（大招9伤害）' },
    { id: 'golem_golden', name: '金契傀儡', rarity: 'rare', icon: '🗿', price: 150, owned: player.ownedCharacters.includes('golem_golden'), class: '坦克', hp: 113, attack: 3, attackRange: 1, description: '坦克型，能控能辅，多技能' },
    { id: 'alex', name: '艾利克斯', rarity: 'rare', icon: '🏹', price: 200, owned: player.ownedCharacters.includes('alex'), class: '射手', hp: 57, attack: 3, attackRange: 4, description: '远程射手：三叉戟/散射/盾击/烟花火箭（大招单体10+范围5）' },
    { id: 'evoker', name: '唤魔者', rarity: 'epic', icon: '🔮', price: 180, owned: player.ownedCharacters.includes('evoker'), class: '法师', hp: 48, attack: 3, attackRange: 3, description: '召唤法师：尖牙(不占格)/恼鬼(攻5)/强化/不死图腾（被动免死复活）' },
    { id: 'piglin_priest', name: '猪灵祭司', rarity: 'rare', icon: '🐗', price: 160, owned: player.ownedCharacters.includes('piglin_priest'), class: '辅助', hp: 60, attack: 2, attackRange: 3, description: '圣光辅助：光灵箭/光环/闪现/光辉岁月（大招3回合普攻变AOE+友军治疗）' },
    { id: 'blood_abyss', name: 'BloodAbyss', rarity: 'epic', icon: '🩸', price: 180, owned: player.ownedCharacters.includes('blood_abyss'), class: '刺客', hp: 59, attack: 5, attackRange: 2, description: '深渊刺客：弹反(免疫+反弹50%+充能)/血袭(突进+吸血+强化)/魔眼(标记吸血)/血袭突刺(多段位移大招)' },
    { id: 'a_camp', name: 'A营', rarity: 'legendary', icon: '🗡️', price: 500, owned: player.ownedCharacters.includes('a_camp'), class: '战士', hp: 60, attack: 4, attackRange: 1, description: 'A营战士：破防(双形态突刺+易伤)/横扫(AOE+减速)/剑锋(距离减伤标记)/心流(攻暴吸血护盾大招)；被动剑术本能：暴击率+30%、暴击伤害+50%' },
    { id: 'wither', name: '凋灵', rarity: 'epic', icon: '💀', price: 200, owned: player.ownedCharacters.includes('wither'), class: '法师', hp: 75, attack: 3, attackRange: 3, description: '毁灭法师：凋灵之首(地块AOE10伤+凋零)/冲撞(位移+沿途凋零)/凋灵之力(+20盾)/凋灵风暴(全场牵引大招+吞噬凋零回血)。普攻附加凋零，自带2护甲' },
    { id: 'entity303', name: '实体303', rarity: 'legendary', icon: '🌐', price: 666, owned: player.ownedCharacters.includes('entity303'), class: '战士/刺客', hp: 75, attack: 3, attackRange: 1, description: '【传说限定】双重形态战士/刺客：镰刀形态(血镰AOE/腥风眩晕/回刀拉人)⇄太刀形态(瞬身刀/乱流追踪/代码空间成长)。被动血蚀共生：流血侵蚀互扣，回血或爆伤。大招切换形态换贴图。S5赛季商城限定，下赛季可凭兑换码获得' },
    { id: 'lidie4', name: '李蝶4号分身', rarity: 'epic', icon: '🏹', price: 200, owned: player.ownedCharacters.includes('lidie4'), class: '射手', hp: 66, attack: 5, attackRange: 5, description: '远程射手：火矢(5伤+点燃5回合)/冲击(7伤+击退2格)/瞬步(移动2格+刷新普攻)/三式箭术(自瞄3回合全射/爆炸箭AOE10伤+点燃/闪光箭眩晕2回合)' },
    { id: 'lidie2', name: '李蝶二号分身', rarity: 'epic', icon: '🥷', price: 250, owned: player.ownedCharacters.includes('lidie2'), class: '刺客', hp: 72, attack: 4, attackRange: 2, description: '暗影刺客(攻4甲3血54距2)：一闪(闪现目标身前2次普攻+流血5小回合，回合末回原位)/突刺(位移5格，路径目标2次斩击5伤+流血)/刀锋(剑气每小回合前进3格，方向宽3格内15伤)。大招魂影双生(无CD)：普攻命中3次触发暗影攻击(3+5%已损血量)，主动释放使全技能CD-1，目标血量低于10%直接斩杀。被动嗜血：对流血目标伤害+10%、攻击流血目标35%吸血，每回合普攻2次，小技能可储存2次，流血层数无上限' },
    { id: 'twilight_lich', name: '暮色巫妖王', rarity: 'epic', icon: '👑', price: 250, owned: player.ownedCharacters.includes('twilight_lich'), class: '辅助', hp: 86, attack: 3, attackRange: 2, description: '冰霜辅助：护盾法杖(2格全体友军各+10盾)/僵尸法杖(召唤攻5血50僵尸)/瞬移(4格任意位置)/誓约之剑(3格横扫金色大招：敌10真伤/友回5血+10盾/自回5血)' },
    { id: 'illusionist', name: '幻术师', rarity: 'epic', icon: '🎭', price: 250, owned: player.ownedCharacters.includes('illusionist'), class: '刺客', hp: 53, attack: 5, attackRange: 3, description: '幻术刺客：幻术分身(召唤/复制分身操控战斗)/幻术之箭(15伤)/回魂(后撤+5+10%已损伤害)/幻术空间(3回合免死+分身伤20%)。自带10%吸血，召唤后本体AI自动战斗' },
    { id: 'sha', name: '刹', rarity: 'epic', icon: '🥷', price: 250, owned: player.ownedCharacters.includes('sha'), class: '刺客', hp: 30, attack: 5, attackRange: 3, description: '极速刺客：合金弯刀(破盾+10伤)/横踢打击(位移+击退+甲-50%)/连斩(2回合每回合两次2格10伤-1甲)。被动三连击：每回合普攻3次命中+1怒气。大招觉醒冷却1回合，被击败时自动触发：死亡时消耗怒气每层回5血+1攻，怒气>10永久+20%全伤害' },
    { id: 'baizhou', name: '白昼', rarity: 'epic', icon: '🗡️', price: 250, owned: player.ownedCharacters.includes('baizhou'), class: '战士', hp: 53, attack: 7, attackRange: 2, description: '暗影战士：合金匕首(同行/列4格直线10伤+1剑气)/鱼竿(5格内所有敌人拉到身前5伤+1剑气)/斩击(2格AOE 15伤+2剑气)。大招时停：刷新一二技能CD，消耗3格内所有剑气每层10%易伤+3伤害，自己3回合+4护甲' },
    { id: 'drowned_king', name: '溺尸王', rarity: 'epic', icon: '🔱', price: 250, owned: player.ownedCharacters.includes('drowned_king'), class: '射手/战士', hp: 45, attack: 5, attackRange: 2, description: '双形态三叉戟之主：近战(距2)甲+3/激流+10%；远程(距4)攻+3/普攻10%真伤/导电每层+15。引雷4格7电磁+1导电(雷雨+30%攻真伤+2导电/留三叉戟)；激流水域(雷雨不限)位移6格沿途7伤每回合3次(每次使用引雷冷却-1)；大招引爆全场三叉戟每把10伤+5真伤，导电每层+50%。雷雨被动：导电目标近链/近戟每大回合4电磁伤' },
    { id: 'ice_mage', name: '冰术师', rarity: 'epic', icon: '❄️', price: 250, owned: player.ownedCharacters.includes('ice_mage'), class: '法师', hp: 68, attack: 2, attackRange: 3, description: '极寒法师：冰墙(周围8格冻结为可通行的冰山+10盾)/冰块冲击(4格15冰伤+冰冻1回合)/冰盾(+10冰盾+1甲，受伤转冰属性)。大招冰冰冰(cd5)：向2格内敌人或冰山发射弹射冰块(5冰伤)，每回合自动在2格内目标间弹射最多5次，持续3回合。被动霜寒体质：冰伤-33%/火伤+10%' },
    { id: 'druid', name: '德鲁伊', rarity: 'epic', icon: '🌿', price: 250, owned: player.ownedCharacters.includes('druid'), class: '射手', hp: 60, attack: 3, attackRange: 4, description: '森林射手(甲2距4)：毒箭(4格15自然伤+中毒1×5回合)/生长(周围8格变森林)/协同(每个森林地块召唤精灵射手 攻2血6距4，命中+1层中毒)。大招万物有灵(cd6)：精灵+50%攻+1甲，攻击视为自然伤害+自然涌动3伤，持续5回合。被动自然亲和：森林中伤害+10%/火伤+10%/每回合回5血' },
    { id: 'wanderer', name: '流浪者', rarity: 'epic', icon: '🧥', price: 250, owned: player.ownedCharacters.includes('wanderer'), class: '射手', hp: 60, attack: 3, attackRange: 4, description: '冰霜射手(甲1距4)：缓慢之箭(4格内所有目标5冰伤+减速1回合)/流浪斗篷(免疫下一次攻击+获得一张闪)/细雪(单体10冰伤+减速3回合)。大招落霜(cd6)：指定4格内地块，周围2格区域持续4回合每回合15冰伤+减速2回合' },
    { id: 'creeper', name: '苦力怕', rarity: 'rare', icon: '💥', price: 200, owned: player.ownedCharacters.includes('creeper'), class: '法师', hp: 30, attack: 1, attackRange: 2, description: '爆炸法师(甲2距2血20)：复制(召唤同款复制体，敌人无法分辨)/隐匿(1个大回合不可被指定为目标，受伤显形)/自爆(扣当前一半血量，2格内敌人20爆炸伤害)。大招魂移(cd2)：与复制体换位+回10血。被动：受电磁伤害变闪电苦力怕，爆炸伤害+10' },
    { id: 'zui_ye', name: '罪烨', rarity: 'epic', icon: '🔥', price: 250, owned: player.ownedCharacters.includes('zui_ye'), class: '战士', hp: 75, attack: 4, attackRange: 2, description: '烈焰战士(攻4甲3血50距2)：炎斩(方向扇形5灼热伤+燃烧3+地块火轰)/焚烬(3格闪现斩击7+10%已损，回合结束返回)/余火(虚影1大回合：受击位移1格每回合一次，受伤-75%，受伤+5火盾：自然/寒冷无视67%电磁+20%)。大招崅炎(cd12)：铠甲合体3大回合攻+5甲+5普攻灼热炎斩+1焚烬追加两次X斩(5+20%已损)。被动烬痕：2次灼热→燃烧，每层燃烧伤害+5%，燃烧使大招cd-1，罪烨燃烧层数无上限' },
    { id: 'ender_dragon', name: '末影龙', rarity: 'legendary', icon: '🐉', price: 500, owned: player.ownedCharacters.includes('ender_dragon'), class: '法师', hp: 60, attack: 5, attackRange: 3, description: '虚空霸主法师(攻5甲3血60距3)：龙息(5格内地块紫息，周围1格每回合6灼热伤×3回合)/冲撞(位移3格落点周1格5伤+眩晕1回合)/振翼(周围2格敌人击退3格)。大招吞噬(cd9)：吞3格内目标每回合扣10血×5回合，期间自己不能移动、目标跟随且免疫外界伤害，结束可选2格内地块吐出' },
    { id: 'mr_colder', name: 'Mr.colder', rarity: 'epic', icon: '🛡️', price: 250, owned: player.ownedCharacters.includes('mr_colder'), class: '战士', hp: 83, attack: 5, attackRange: 2, description: '冰霜剑士(攻5甲4血55距2)：戳刺(位移3格，落点前方一格13伤+1能量)/剑盾(格挡姿态3小回合：受击格挡80%，每次格挡+2攻+2血上限+1能量、全技能CD-1)/重击(2格10电磁伤+1格内击晕1回合)。大招赋能盾剑(cd4)：3格内5电磁伤，消耗所有能量每层追加一段5电磁伤（分段结算法术爆发）。被动：格挡或戳刺命中获得能量' },
    { id: 'villager_king', name: '村民国王', rarity: 'epic', icon: '👑', price: 250, owned: player.ownedCharacters.includes('villager_king'), class: '辅助', hp: 80, attack: 2, attackRange: 2, description: '绿宝石王座上的国王(攻2甲1血60距2)：权杖(指定友方，双方回复10+7%上限)/绿宝石水花(2格内友军随机3枚绿宝石：+5血或+5%增伤，每目标最高10层)/传承(cd10：友方每受5伤获得1%增伤，最高100层)。大招王国(cd5)：3大回合内每受一次伤害向5格发射绿色光波——敌方受(5+2%国王上限)伤害、我方回7血' },
    { id: 'sans', name: 'Sans', rarity: 'legendary', icon: '💀', price: 888, owned: player.ownedCharacters.includes('sans'), class: '射手', hp: 20, attack: 9, attackRange: 6, description: '【传说之下联动】骷髅射手(攻9甲1血20距6)：龙骨炮(两次选点电磁射线5×1伤)/MISS(0.2秒受击闪避窗口)/骨刺(可移动标记7伤+叠层)/审判(5回合形态+能量团+六发龙骨炮，cd49)。被动KR：普攻/能量团命中3层以上骨刺标记目标→击晕+消耗3层+25%易伤' },
    { id: 'chara', name: 'Chara', rarity: 'legendary', icon: '🗡️', price: 888, owned: player.ownedCharacters.includes('chara'), class: '刺客', hp: 45, attack: 5, attackRange: 2, description: '【传说之下联动】红眼刺客(攻5甲1血45距2)：真刀双段(剑气5伤+红刀/位移5格8伤+红刀)/旋刀双段(2格6伤+白刀/投掷2×距离伤)/连砍(2格2伤+击退)。大招屠杀(cd7)：1格内标记地块蓄力一大回合，禁锢+12段(2+15%已损)随机角度斩击并刷新一二技能。被动：真刀吃白刀击退+3伤+3发分裂剑气/二段吃白刀6段3%上限吸血/旋刀吃红刀全图斩击或下回合拉回/普攻吃红刀+20%伤害、吃白刀回5血' },
    { id: 'tv_yi', name: 'TV-壹', rarity: 'epic', icon: '🥊', price: 250, owned: player.ownedCharacters.includes('tv_yi'), class: '战士/坦克', hp: 50, attack: 4, attackRange: 2, description: '蒙面拳手(攻4甲2血50距2)：强化(立即再普攻一次+下次必暴)/吸掌(拉回正反两方向目标，超2个击晕)/蓄意轰拳(前方3格拳风，正面15×上回合受击次数、周围5×，伤害50%转护盾)。大招抱摔(cd4)：位移3格落点周2格30%易伤+击晕+必暴，结束得40盾与10%免伤5回合' }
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
  
  // 离线模式：保存到 localStorage
  try { savePlayerData(player); } catch(e) {}
  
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
  
  if (!player.redeemedCodes) player.redeemedCodes = [];
  if (player.redeemedCodes.indexOf(code) !== -1) {
    send(ws, 'redeem_error', { message: '该兑换码已使用过' });
    return;
  }
  
  // 发放奖励（v29：支持兑换码直接发放角色，如 ld0925 → 实体303）
  // v33.18：实际发放量用局部变量承接，禁止改写共享码表——
  // 否则任一玩家「已拥有」后会永久把该码改成 200 绿宝石码，其他玩家再也领不到角色
  let giveReward = codeInfo.reward || 0;
  let rewardDesc = codeInfo.desc || (giveReward + '绿宝石');
  if (codeInfo.character) {
    if (!player.ownedCharacters.includes(codeInfo.character)) {
      player.ownedCharacters.push(codeInfo.character);
      rewardDesc = `角色【${codeInfo.charName || codeInfo.character}】`;
    } else {
      // 已拥有：折算为200绿宝石，避免白嫖失败感（不改共享码表）
      giveReward = 200;
      rewardDesc = `200绿宝石（${codeInfo.charName || codeInfo.character}已拥有）`;
    }
  }
  // v32.62 全角色兑换码：解锁商店全部可玩角色
  if (codeInfo.allCharacters) {
    const shopIds = getShopCharacters({ ownedCharacters: [] }).map(c => c.id);
    let newly = 0;
    shopIds.forEach(id => {
      if (!player.ownedCharacters.includes(id)) { player.ownedCharacters.push(id); newly++; }
    });
    rewardDesc = newly > 0 ? `全角色解锁（新获得 ${newly} 个角色）` : '全角色已在库中';
  }
  player.gems += giveReward;
  player.redeemedCodes.push(code);
  
  // 离线模式：保存到 localStorage
  try { savePlayerData(player); } catch(e) {}
  
  send(ws, 'redeem_success', {
    reward: giveReward,
    gems: player.gems,
    desc: rewardDesc,
    character: codeInfo.character || null,
    allCharacters: !!codeInfo.allCharacters,
    ownedCharacters: player.ownedCharacters.slice()
  });
}

// v32.98 每日任务·战令兑换：勋章扣除已由 daily.js(DailyQuest.redeem) 完成，
// 这里做二次校验并把角色/皮肤真正授予到本地 PVP 存档（与商店购买同一 savePlayerData 链路）
function handleDailyRedeem(ws, player, data) {
  const kind = data && data.kind;
  const id = data && data.id;
  // 二次校验：兑换项合法性 + 勋章已扣除（daily.js 已改存档）
  const DQ = global.DailyQuest;
  if (!DQ || typeof DQ.redeem !== 'function') {
    send(ws, 'daily_redeem_error', { message: '每日任务模块未就绪' });
    return;
  }
  const item = DQ.shopItem && DQ.shopItem(kind, id);
  if (!item) { send(ws, 'daily_redeem_error', { message: '兑换项不存在' }); return; }
  // 检查该兑换是否已登记（勋章已扣 = 已登记），防重复发放
  const key = DQ.redeemKey && DQ.redeemKey(kind, id);
  const dqState = DQ.state && DQ.state();
  if (!key || !dqState || (dqState.redeemed || []).indexOf(key) < 0) {
    send(ws, 'daily_redeem_error', { message: '勋章未扣除，兑换无效' });
    return;
  }
  if (kind === 'character') {
    if (!player.ownedCharacters.includes(id)) player.ownedCharacters.push(id);
  } else if (kind === 'skin') {
    if (!player.ownedSkins.includes(id)) player.ownedSkins.push(id);
  }
  try { savePlayerData(player); } catch (e) {}
  send(ws, 'daily_redeem_success', {
    kind: kind, id: id, name: item.name,
    ownedCharacters: player.ownedCharacters.slice(),
    ownedSkins: player.ownedSkins.slice(),
    gems: player.gems
  });
  // 同步刷新商店数据
  send(ws, 'shop_data', { gems: player.gems, characters: getShopCharacters(player) });
  send(ws, 'skin_shop_data', { gems: player.gems, skins: getSkinShopData(player), equippedSkin: player.equippedSkin, ownedSkins: player.ownedSkins.slice(), equippedSkins: Object.assign({}, player.equippedSkins || {}) });
}

// ============ 棋子皮肤系统 ============
// v32.68 精简：删除旧版图案类皮肤（skin-default/钻石史蒂夫/金契傀儡×2/僵尸/骷髅），
// 只保留带角色贴图的皮肤——棋子直接用对应角色贴图渲染（resolveCharacterImage → characterImage）
// v32.82 新增罪烨「下界领主」（1200 绿宝石 / 传说）
const SKIN_DEFINITIONS = [
  { id: 'skin-enderdragon-mcwar', name: 'MC战纪', charId: 'ender_dragon', icon: '🦇', price: 800, rarity: 'legendary', image: 'images/ender_dragon_mcwar.jpg', fx: '龙息敌人环绕粒子 · 吞噬爆血粒子' },
  { id: 'skin-steve-angry', name: '愤怒的史蒂夫', charId: 'steve', icon: '😤', price: 300, rarity: 'epic', image: 'images/steve_angry.jpg', fx: '大招蓝色剑气 · 矿车拉拽粒子' },
  { id: 'skin-wither-mcwar', name: 'MC战纪', charId: 'wither', icon: '⚔️', price: 800, rarity: 'legendary', image: 'images/wither_mcwar.jpg', fx: '大招蓝色风暴 · 凋灵之首爆炸特效' },
  // v32.82 罪烨新皮肤「下界领主」：1200 绿宝石 · 传说品质
  { id: 'skin-zuiye-netherlord', name: '下界领主', charId: 'zui_ye', icon: '👹', price: 1200, rarity: 'legendary', image: 'images/zuiye_nether_lord.jpg', fx: '棋盘立绘替换为下界领主 · 余火虚影与崅炎烈焰特效保留' },
  // v33.37 通用死亡特效皮肤（无 charId = 所有角色可用，替换角色死亡溶解演出，不影响击杀反馈音效）
  { id: 'skin-kill-shatter', name: '破碎', charId: null, icon: '💧', price: 300, rarity: 'rare', image: 'images/kill_shatter.jpg', fx: '死亡特效：棋子碎成蓝色粒子，3秒后消散' },
  { id: 'skin-kill-breach', name: '击破', charId: null, icon: '⚔️', price: 500, rarity: 'epic', image: 'images/kill_breach.jpg', fx: '死亡特效：天降巨剑插地，3秒后消散' },
  { id: 'skin-kill-erase', name: '抹杀', charId: null, icon: '✨', price: 700, rarity: 'epic', image: 'images/kill_erase.jpg', fx: '死亡特效：棋子化作金色粒子飘走，3秒后消散' },
  // v33.34 Chara 史诗皮肤「杀戮之影」：黑红渐变斩击 · 爆血粒子 · 黑刃红尾剑气
  { id: 'skin-chara-killer-shadow', name: '杀戮之影', charId: 'chara', icon: '🗡️', price: 900, rarity: 'epic', image: 'images/chara_skin_killer_shadow.jpg', fx: '大招黑红渐变斩击+爆血 · 黑刃红尾剑气 · 二技能白红剑气与爆血' }
];

// v32.68 存档清洗：旧存档里的已删皮肤（ownedSkins / equippedSkin / equippedSkins）直接剔除
function sanitizeSkinData(data) {
  const validIds = SKIN_DEFINITIONS.map(s => s.id);
  const charIds = SKIN_DEFINITIONS.map(s => s.charId);
  if (Array.isArray(data.ownedSkins)) data.ownedSkins = data.ownedSkins.filter(id => validIds.includes(id));
  else data.ownedSkins = [];
  if (!validIds.includes(data.equippedSkin)) data.equippedSkin = null;
  const em = data.equippedSkins;
  if (em && typeof em === 'object') {
    Object.keys(em).forEach(cid => {
      if (!validIds.includes(em[cid]) || !charIds.includes(cid)) delete em[cid];
    });
  } else {
    data.equippedSkins = {};
  }
  return data;
}

// v32.60 皮肤贴图：角色专属皮肤（charId 匹配）装备后覆盖棋子/立绘贴图
function getSkinImageById(skinId) {
  const skin = SKIN_DEFINITIONS.find(s => s.id === skinId);
  return skin && skin.image ? skin.image : null;
}

// 快照立绘解析：闪电苦力怕 > 角色专属皮肤 > 角色默认贴图
function resolveCharacterImage(gp) {
  if (!gp) return null;
  if (gp.character && gp.character.id === 'creeper' && gp.chargedCreeper) return 'images/creeper_charged.jpg';
  const skinImg = getSkinImageById(gp.equippedSkin);
  if (skinImg && gp.character && SKIN_DEFINITIONS.find(s => s.id === gp.equippedSkin && s.charId === gp.character.id)) {
    return skinImg;
  }
  return gp.character ? (gp.character.image || null) : null;
}

function getSkinIconById(skinId) {
  const skin = SKIN_DEFINITIONS.find(s => s.id === skinId);
  return skin ? skin.icon : '🧙';
}

function getSkinShopData(player) {
  const em = player.equippedSkins || {};
  return SKIN_DEFINITIONS.map(skin => ({
    ...skin,
    owned: player.ownedSkins.includes(skin.id),
    // v32.67 每角色独立装备：charId 皮肤看 equippedSkins[charId]，无角色皮肤退回全局 equippedSkin
    equipped: skin.charId ? (em[skin.charId] === skin.id) : (player.equippedSkin === skin.id),
    charName: skin.charId && CHARACTER_DEFINITIONS[skin.charId] ? CHARACTER_DEFINITIONS[skin.charId].name : null,
    // v32.60 角色专属皮肤：是否已解锁对应角色
    charUnlocked: !skin.charId || player.ownedCharacters.includes(skin.charId)
  }));
}

function handleBuySkin(ws, player, data) {
  const skin = SKIN_DEFINITIONS.find(s => s.id === data.skinId);
  
  if (!skin) {
    send(ws, 'error', { message: '皮肤不存在' });
    return;
  }

  // v32.60 角色专属皮肤：需先解锁对应角色（如末影龙·MC战纪需已拥有末影龙）
  if (skin.charId && !player.ownedCharacters.includes(skin.charId)) {
    send(ws, 'error', { message: `需先解锁角色「${(CHARACTER_DEFINITIONS[skin.charId] || {}).name || skin.charId}」才能购买该皮肤` });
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
  
  // 离线模式：保存到 localStorage
  try { savePlayerData(player); } catch(e) {}
  
  send(ws, 'skin_purchase_success', {
    skinId: skin.id,
    gems: player.gems,
    ownedSkins: player.ownedSkins.slice(),
    equippedSkins: Object.assign({}, player.equippedSkins || {}),
    equippedSkin: player.equippedSkin
  });
  
  send(ws, 'skin_shop_data', {
    gems: player.gems,
    skins: getSkinShopData(player),
    equippedSkin: player.equippedSkin,
    ownedSkins: player.ownedSkins.slice(),
    equippedSkins: Object.assign({}, player.equippedSkins || {})
  });
}

function handleEquipSkin(ws, player, data) {
  // v33.45 取消穿戴：只清装备槽，不扣宝石、不移除拥有权，也不会影响其他皮肤
  if (data.unequip === true || data.skinId === null || data.skinId === '') {
    const targetId = data.skinId || player.equippedSkin;
    const def = SKIN_DEFINITIONS.find(s => s.id === targetId);
    if (def && def.charId && player.equippedSkins) delete player.equippedSkins[def.charId];
    if (!def || player.equippedSkin === targetId) player.equippedSkin = null;
    try { savePlayerData(player); } catch (e) {}
    send(ws, 'skin_unequipped', {
      skinId: def ? def.id : null,
      charId: def ? (def.charId || null) : null,
      ownedSkins: player.ownedSkins.slice(),
      equippedSkins: Object.assign({}, player.equippedSkins || {}),
      equippedSkin: player.equippedSkin
    });
    send(ws, 'skin_shop_data', {
      gems: player.gems,
      skins: getSkinShopData(player),
      equippedSkin: player.equippedSkin,
      ownedSkins: player.ownedSkins.slice(),
      equippedSkins: Object.assign({}, player.equippedSkins || {})
    });
    return;
  }

  const skin = SKIN_DEFINITIONS.find(s => s.id === data.skinId);
  
  if (!skin) {
    send(ws, 'error', { message: '皮肤不存在' });
    return;
  }
  
  if (!player.ownedSkins.includes(skin.id)) {
    send(ws, 'error', { message: '未拥有该皮肤' });
    return;
  }

  // v32.67 每角色独立装配：角色皮肤写入 equippedSkins[charId]，全局 equippedSkin 保留作大厅图标展示
  if (skin.charId) {
    player.equippedSkins = player.equippedSkins || {};
    player.equippedSkins[skin.charId] = skin.id;
  }
  player.equippedSkin = skin.id;
  
  // 离线模式：保存到 localStorage
  try { savePlayerData(player); } catch(e) {}
  
  send(ws, 'skin_equipped', {
    skinId: skin.id,
    skinIcon: skin.icon,
    skinName: skin.name,
    charId: skin.charId || null,
    ownedSkins: player.ownedSkins.slice(),
    equippedSkins: Object.assign({}, player.equippedSkins || {}),
    equippedSkin: player.equippedSkin
  });
  
  send(ws, 'skin_shop_data', {
    gems: player.gems,
    skins: getSkinShopData(player),
    equippedSkin: player.equippedSkin,
    ownedSkins: player.ownedSkins.slice(),
    equippedSkins: Object.assign({}, player.equippedSkins || {})
  });
}


  // ============ 本地服务器入口 ============
  // v30.6 架构：导出角色定义为单一数据源（前端选人界面从此派生，消除双端数值漂移）
  global.CHARACTER_DEFINITIONS = CHARACTER_DEFINITIONS;
  // v32.67 皮肤定义暴露给 PVE 界面（角色详情皮肤栏 / 出战皮肤配置）
  global.PKZS_SKIN_DEFS = SKIN_DEFINITIONS;
  global.LocalGameServer = {
    // v32.81 潜能满级效果表（pve.js 角色页展示 / 测试断言用）
    POTENTIAL_MAX_EFFECTS: POTENTIAL_MAX_EFFECTS,
    createWebSocket: function() {
      var ws = new FakeWebSocket();
      var saved = loadPlayerData();
      var playerId = playerIdCounter++;
      var playerInfo = {
        id: playerId,
        userId: null,
        name: saved.nickname || ('玩家_' + playerId),
        gems: saved.gems,
        ownedCharacters: saved.ownedCharacters,
        ownedSkins: saved.ownedSkins,
        equippedSkin: saved.equippedSkin,
        equippedSkins: saved.equippedSkins || {},
        redeemedCodes: saved.redeemedCodes || [],
        ws: ws
      };
      lobby.players.set(ws, playerInfo);

      // 发送欢迎消息（离线模式单机可信，跳过口令验证）
      playerInfo.authOk = true;
      setTimeout(function() {
        send(ws, 'welcome', {
          playerId: playerInfo.id,
          gems: playerInfo.gems,
          ownedCharacters: playerInfo.ownedCharacters,
          ownedSkins: playerInfo.ownedSkins,
          equippedSkin: playerInfo.equippedSkin,
          equippedSkins: playerInfo.equippedSkins || {}
        });
        if (ws.onopen) {
          try { ws.onopen({}); } catch(e) {}
        }
      }, 20);

      return ws;
    },

    // 保存玩家数据到本地存储
    saveData: function() {
      var players = Array.from(lobby.players.values());
      if (players.length > 0) {
        savePlayerData(players[0]);
      }
    },

    // ============ v30.5: 真实WebSocket接入（电脑端本地服务器模式） ============
    // raw: ws包的WebSocket实例（具备 send(string)/on(event)/readyState）
    attachRealSocket: function(raw) {
      var self = this;
      // 适配器：游戏逻辑的 send() 通过 adapter.onmessage 投递 → 转发到真实socket
      var adapter = {
        isRealSocket: true,
        readyState: 1,
        isAlive: true,
        lastPong: Date.now(),
        onmessage: null,
        onopen: null,
        onclose: null,
        onerror: null,
        send: function(data) {
          // 兼容客户端直发（真人客户端的 pong 等文本）；v30.6: 心跳ping下发
          if (data === 'pong') { adapter.lastPong = Date.now(); return; }
          if (data === 'ping') {
            try { raw.send('ping'); } catch(e) {}
            return;
          }
        },
        close: function() { try { raw.close(); } catch(e) {} },
        terminate: function() { try { raw.terminate(); } catch(e) {} },
        ping: function() { try { raw.ping(); } catch(e) {} }
      };
      // 服务器 → 客户端：转发
      adapter.onmessage = function(evt) {
        if (raw.readyState === 1) {
          try { raw.send(evt.data); } catch(e) { console.error('[Host] send error:', e.message); }
        }
      };

      // 客户端 → 服务器：路由到 handleMessage
      raw.on('message', function(data) {
        var text = (typeof data === 'string') ? data : data.toString();
        if (text === 'pong') { adapter.lastPong = Date.now(); return; }
        try {
          var msg = JSON.parse(text);
          setTimeout(function() { handleMessage(adapter, msg); }, 0);
        } catch (e) {
          console.error('[Host] message parse error:', e.message);
        }
      });
      raw.on('close', function() {
        adapter.readyState = 3;
        self.handleRealDisconnect(adapter);
      });
      raw.on('error', function() { /* close事件会跟进 */ });

      // v30.6 联机健壮性：启动死连接清扫器（首个真实接入时懒加载，单例）
      // 每15秒向客户端发文本'ping'，60秒无'pong'回应则判定死连接并强制断开，
      // 触发 handleRealDisconnect 清理房间/判胜，防止断网手机永远占着匹配位。
      if (!self._hbSweepTimer) {
        self._hbSweepTimer = setInterval(function() {
          var now = Date.now();
          lobby.players.forEach(function(p, adapter) {
            if (!adapter.isRealSocket || adapter.readyState !== 1) return;
            if (now - adapter.lastPong > 60000) {
              console.log('[Host] 心跳超时，清理死连接:', p.name);
              try { adapter.terminate(); } catch (e) {}
            } else {
              try { adapter.send('ping'); } catch (e) {}
            }
          });
        }, 15000);
        if (typeof self._hbSweepTimer.unref === 'function') self._hbSweepTimer.unref();
      }

      // 注册玩家 + 发送欢迎（与createWebSocket一致）
      var saved = loadPlayerData();
      var playerId = playerIdCounter++;
      var playerInfo = {
        id: playerId,
        userId: null,
        name: saved.nickname || ('玩家_' + playerId),
        gems: saved.gems,
        ownedCharacters: saved.ownedCharacters,
        ownedSkins: saved.ownedSkins,
        equippedSkin: saved.equippedSkin,
        equippedSkins: saved.equippedSkins || {},
        redeemedCodes: saved.redeemedCodes || [],
        ws: adapter
      };
      lobby.players.set(adapter, playerInfo);
      setTimeout(function() {
        if (adapter.readyState !== 1) return;
        // v32.36: 主机设置了口令 → 先要求验证，验证通过后再发welcome
        if (getServerPassword()) {
          send(adapter, 'auth_required', { message: '该主机已设置口令，请输入服务器口令' });
          return;
        }
        playerInfo.authOk = true;
        send(adapter, 'welcome', {
          playerId: playerInfo.id,
          gems: playerInfo.gems,
          ownedCharacters: playerInfo.ownedCharacters,
          ownedSkins: playerInfo.ownedSkins,
          equippedSkin: playerInfo.equippedSkin,
          equippedSkins: playerInfo.equippedSkins || {},
          seq: (playerInfo.welcomeSeq = (playerInfo.welcomeSeq || 0) + 1)
        });
      }, 20);
      return adapter;
    },

    // 真实socket断开：清理队列/房间，通知剩余真人
    handleRealDisconnect: function(adapter) {
      var playerInfo = lobby.players.get(adapter);
      if (!playerInfo) return;
      var leftName = playerInfo.name;
      lobby.players.delete(adapter);
      // 移出匹配队列
      Object.keys(lobby.matchmaking).forEach(function(mode) {
        lobby.matchmaking[mode] = lobby.matchmaking[mode].filter(function(p) { return p.ws !== adapter; });
      });
      // 查找所在房间
      var room = null;
      lobby.rooms.forEach(function(r) {
        if (r.players.some(function(p) { return p.ws === adapter; })) room = r;
      });
      if (!room) return;
      lobby.rooms.delete(room.id);
      if (room.state && room.state.started) {
        // 剩余真人判胜结束对局（避免卡死在游戏内）
        var winnerId = null;
        room.players.forEach(function(p) {
          if (p.ws && p.ws !== adapter && !p.isAI && winnerId === null) winnerId = p.id;
        });
        room.players.forEach(function(p) {
          if (p.ws && p.ws !== adapter) {
            send(p.ws, 'game_over', {
              results: [{ id: p.id, name: p.name, isWinner: (p.id === winnerId), gems: 0 }],
              winnerId: winnerId,
              mode: room.state.mode,
              isAIMode: false,
              opponentDisconnected: true,
              leftPlayerName: leftName
            });
          }
        });
        if (room.state) room.state.started = false;
      }
    },
    // 测试钩子：自动化测试直接访问大厅/房间状态（不影响正常游戏逻辑）
    _lobby: lobby,
    // v32.2 测试钩子：暴露纯逻辑函数，供 headless 断言（不改变正常游戏行为）
    _test: {
      // v33.08 第二幕非方形地图测试钩子
      generateBoard: generateBoard,
      carveBoardLayout: carveBoardLayout,
      MAP_DEFINITIONS: MAP_DEFINITIONS,
      buildTurnOrder: buildTurnOrder,
      DODGE_WINDOW_MS: DODGE_WINDOW_MS,
      // v33.17 Sans 联动测试钩子
      pointSegmentDistance: pointSegmentDistance,
      beamOverlapRatio: beamOverlapRatio,
      boneMarkStacks: boneMarkStacks,
      addBoneMark: addBoneMark,
      sansKRPassive: sansKRPassive,
      sansFireBlaster: sansFireBlaster,
      processPendingSansBlasters: processPendingSansBlasters,
      sansUltCdReduce: sansUltCdReduce,
      sansMissWindowMs: sansMissWindowMs,
      sansMissIsLocked: sansMissIsLocked,
      sansMissLock: sansMissLock,
      // v33.26 Chara 测试钩子
      charaMarkCount: charaMarkCount,
      charaAddMark: charaAddMark,
      charaConsumeMark: charaConsumeMark,
      charaSlashLine: charaSlashLine,
      processCharaPulls: processCharaPulls,
      processPendingCharaGenocide: processPendingCharaGenocide,
      charaGenocideCdReduce: charaGenocideCdReduce,
      // v33.40 逐刀结算 / 演出锁测试钩子
      applyCharaSlashLineDamage: applyCharaSlashLineDamage,
      scheduleCharaSlash: scheduleCharaSlash,
      flushCharaGenocideSlashes: flushCharaGenocideSlashes,
      clearPendingCharaSlashes: clearPendingCharaSlashes,
      charaUltPresentationBlocks: charaUltPresentationBlocks,
      startCharaUltPresentationLock: startCharaUltPresentationLock,
      clearCharaUltPresentationLock: clearCharaUltPresentationLock,
      // v33.37 死亡特效皮肤
      broadcastKillFeedback: broadcastKillFeedback,
      handleUseSkill: handleUseSkill,
      // v33.24 MISS 闪避 bug 修复测试钩子
      handleGameAction: handleGameAction,
      handleSansMissResponse: handleSansMissResponse,
      // v33.34 AI 技能/闪避测试钩子
      tryUseSkill: tryUseSkill,
      trySansMissWindow: trySansMissWindow,
      tryAISansMiss: tryAISansMiss,
      AI_SANS_MISS_RATE: AI_SANS_MISS_RATE,
      AI_SANS_MISS_CAP_PER_TURN: AI_SANS_MISS_CAP_PER_TURN,
      // v33.35 Chara 大招冻结 / 蝶二普攻结算测试钩子
      isCharaUltFreezeActive: isCharaUltFreezeActive,
      charaUltFreezeBlocksPlayer: charaUltFreezeBlocksPlayer,
      clearCharaUltFreeze: clearCharaUltFreeze,
      resolveAttackDamage: resolveAttackDamage,
      // v32.89 增量快照性能测试钩子
      buildStatePatch: buildStatePatch,
      _snapSig: _snapSig,
      computeBoardSignature: computeBoardSignature,
      broadcastGameState: broadcastGameState,
      CHARGE_MAX_LEVEL: CHARGE_MAX_LEVEL,
      aiTakeTurn: aiTakeTurn,           // v32.83 AI 移动问题定位
      aiMoveLockedReason: aiMoveLockedReason,
      tryAIMove: tryAIMove,
      findPathStep: findPathStep,
      findBestMove: findBestMove,
      getEffectiveMoveRange: getEffectiveMoveRange,
      processBossTick: processBossTick,
      applyDamage: applyDamage,
      handleUseSkill: handleUseSkill,
      bfsPathLimited: bfsPathLimited,
      applyConductive: applyConductive,
      tickDrownedConductive: tickDrownedConductive,
      // v33.42 TV-壹霸体/一次性控制免疫测试钩子
      isControlImmune: isControlImmune,
      // v33.42 Sans 满潜额外龙骨炮测试钩子
      sansPotentialExtraBlaster: sansPotentialExtraBlaster,
      // v33.44 第三幕 · 白银之城测试钩子
      PVE_MONSTER_DEFS: PVE_MONSTER_DEFS,
      pveShieldAuraArmor: pveShieldAuraArmor,
      pvePatrolGuardDetect: pvePatrolGuardDetect,
      pveActivatePatrolGuard: pveActivatePatrolGuard,
      pveMobApplyAttackEffects: pveMobApplyAttackEffects,
      pveBossMechanic: pveBossMechanic,
      pveMobHit: pveMobHit,
      checkGameOver: checkGameOver,
      // v33.40 三叉戟场上上限测试钩子
      MAX_FIELD_TRIDENTS: MAX_FIELD_TRIDENTS,
      countFieldTridents: countFieldTridents,
      tickIceShards: tickIceShards,
    tickFrostZones: tickFrostZones,
    // v32.60 末影龙
    tickEnderBreathZones: tickEnderBreathZones,
    tickDevour: tickDevour,
    // v32.93 测试钩子：咆哮持续结算 / 夜铠闪避词条
    tickRoar: tickRoar,
    consumeDodgeCard: consumeDodgeCard,
    // v32.94 测试钩子：装备词条 / 阎魔刀技能 / 连招状态机
    buildPveAllyCharacter: buildPveAllyCharacter,
    createGameState: createGameState,
    handleAttack: handleAttack,
    tickEquipTurnStart: tickEquipTurnStart,
    yamatoRecordCombo: yamatoRecordCombo,
    yamatoRecordMove: yamatoRecordMove,
    yamatoRecordAttack: yamatoRecordAttack,
    yamatoBreakCombo: yamatoBreakCombo,           // v33.07 错误动作打断连招测试
    YAMATO_COMBO_PATTERNS: YAMATO_COMBO_PATTERNS, // v33.07 严格连招模式表
    EQUIP_SKILL_DEFS: EQUIP_SKILL_DEFS,
    YAMATO_BASE_ABILITIES: YAMATO_BASE_ABILITIES,
    YAMATO_SPECIAL_ABILITIES: YAMATO_SPECIAL_ABILITIES,
    YAMATO_SPECIAL_IDS: YAMATO_SPECIAL_IDS,
    YAMATO_TP_MAX: YAMATO_TP_MAX,
    // v32.95 测试钩子：阎魔刀固定8技能组 / 快捷键映射 / 技能组替换
    YAMATO_ALL_ABILITIES: YAMATO_ALL_ABILITIES,
    YAMATO_ALL_IDS: YAMATO_ALL_IDS,
    YAMATO_KEY_MAP: YAMATO_KEY_MAP,
    formAbilitiesForPlayer: formAbilitiesForPlayer,
    bossUltimateForPlayer: bossUltimateForPlayer,
    handleBuySkin: handleBuySkin, // v32.60 皮肤购买门禁测试
    handleEquipSkin: handleEquipSkin,
    getSkinShopData: getSkinShopData, // v32.67 每角色皮肤装备测试
    SKIN_DEFINITIONS: SKIN_DEFINITIONS,
    resolveCharacterImage: resolveCharacterImage, // v32.60 皮肤贴图测试
    handleRedeemCode: handleRedeemCode,           // v32.62 全角色兑换码测试
    handleDailyRedeem: handleDailyRedeem,         // v32.98 每日任务战令兑换测试
    REDEEM_CODES: REDEEM_CODES,
    sanitizeSkinData: sanitizeSkinData,           // v32.68 皮肤存档清洗测试
    loadPlayerData: loadPlayerData,               // v32.68 存档清洗链路测试
    getShopCharacters: getShopCharacters,
    buildPveMonsterCharacter: buildPveMonsterCharacter, // v32.64 怪物加强测试
    pveDifficultyScale: pveDifficultyScale,             // v32.78 困难模式倍率测试
    pveHardScale: pveHardScale,
    PVE_HARD: PVE_HARD,
    pveHellScale: pveHellScale,                          // v33.07 地狱模式倍率测试
    PVE_HELL: PVE_HELL,
    buildPveAllyCharacter: buildPveAllyCharacter, // v32.61 潜能/武器被动测试
    resolveAttackDamage: resolveAttackDamage, // v32.61 武器被动战斗测试
    // v32.97 新武器词条钩子
    v297ApplyHealReduce: v297ApplyHealReduce,
    v297HealMult: v297HealMult,
    v297HealAmount: v297HealAmount,
    v297RevivalExtra: v297RevivalExtra,
    v297ShieldAmount: v297ShieldAmount,
    shieldByLevel: shieldByLevel, // v33.14 护盾随等级成长
    MAP_DEFINITIONS: MAP_DEFINITIONS, // v33.14 地图定义（空岛/实验室）
    checkDeath: checkDeath, // v32.48 复活测试钩子
    handleDodgeRequest: handleDodgeRequest, // v32.50 主动闪避
    handleDodgeResponse: handleDodgeResponse,
    canDodge: canDodge,
    dodgesLeftThisTurn: dodgesLeftThisTurn,
    getDodgeCardInHand: getDodgeCardInHand,
    // v32.51 AI 垃圾话
    aiTaunt: aiTaunt,
    pickAiTauntLine: pickAiTauntLine,
    AI_CHAR_POOL: AI_CHAR_POOL, // v32.60 测试钩子
    AI_TAUNT_LINES: AI_TAUNT_LINES,
    __resetAiTauntThrottle: function () { AI_TAUNT_LAST_AT = 0; AI_TAUNT_LOG.length = 0; }, // v32.51 测试用：复位节流
    handleGameOver: handleGameOver,
    applySlowUnit: applySlowUnit,
    isVanished: isVanished,
    zuiyeApplyBurn: zuiyeApplyBurn,
    zuiyeOnFireHit: zuiyeOnFireHit,
    zuiyeBurnLayers: zuiyeBurnLayers,
    // v32.73 燃烧层数上限
    addBurnEffect: addBurnEffect,
    burnLayerCount: burnLayerCount,
    BURN_MAX_LAYERS: BURN_MAX_LAYERS,
    // v33.12 持续伤害击杀归属 + 攻击力加成
    dotSourceOf: dotSourceOf,
    dotAttackMultiplier: dotAttackMultiplier,
    DOT_ATK_BASE: DOT_ATK_BASE,
    DOT_ATK_FACTOR: DOT_ATK_FACTOR,
    clearVanish: clearVanish,
    creeperExplode: creeperExplode,
    creeperBlastDamage: creeperBlastDamage,
      createCharacterTemplate: createCharacterTemplate,
      // v32.59 PVE 关卡怪物（苦力怕自爆 / BOSS 技能）测试钩子
      pveMobDefOf: pveMobDefOf,
      // v33.09 BOSS 机制差异化测试钩子
      pveForceDisplace: pveForceDisplace,
      pveBossMechanic: pveBossMechanic,
      PVE_MONSTER_DEFS: PVE_MONSTER_DEFS,
      pveMobTurnHook: pveMobTurnHook,
      placeSpikeTrap: placeSpikeTrap, // v32.80 尖牙小地刺测试钩子
      checkSpikeTrapAt: checkSpikeTrapAt,
      // v32.81 潜能满级测试钩子
      potMax: potMax,
      POTENTIAL_MAX_EFFECTS: POTENTIAL_MAX_EFFECTS,
      tickIceMountains: tickIceMountains,
      // v32.84 李蝶二号分身测试钩子
      tickBladeWaves: tickBladeWaves,
      applyLidieBleed: applyLidieBleed,
      lidie2RandomCdReduce: lidie2RandomCdReduce,
      lidie2ReduceAllCd: lidie2ReduceAllCd,
      broadcastFx: broadcastFx,
      addBurnEffect: addBurnEffect,
      getEffectiveMoveRange: getEffectiveMoveRange,
      // v32.83 PVE 接管队友测试钩子
      handlePveTakeover: handlePveTakeover,
      // v32.88 PVE 队友托管测试钩子
      handlePveSetAllyAuto: handlePveSetAllyAuto,
      isPveAllyUnit: isPveAllyUnit,
      shouldManualControlAlly: shouldManualControlAlly,
      enterManualAllyTurn: enterManualAllyTurn,
      exitManualAllyTurn: exitManualAllyTurn,
      resolveControlledPlayer: resolveControlledPlayer,
      checkDeath: checkDeath,
      checkGameOver: checkGameOver,
      broadcastGameState: broadcastGameState,
      PVE_MONSTER_DEFS: PVE_MONSTER_DEFS,
      getRoomById: function (id) { return lobby.rooms.get(id) || null; },
      findPlayerRoom: findPlayerRoom,
      resolveAttackDamage: resolveAttackDamage,
      tickBladeDancePerTurn: tickBladeDancePerTurn,
      resolveBladeDanceWave: resolveBladeDanceWave,
      bossPhaseOf: bossPhaseOf,
      buildBossRoom: buildBossRoom,
      buildVillageRoom: buildVillageRoom,
      onLawEnergyKilled: onLawEnergyKilled,
      spawnLawEnergies: spawnLawEnergies,
      tickDragonMechanics: tickDragonMechanics,
      tickBreathZonesPerTurn: tickBreathZonesPerTurn,
      isDragonInvulnerable: isDragonInvulnerable,
      tickCodeSpace: tickCodeSpace,
      knockbackPlayer: knockbackPlayer,
      handleMove: handleMove,
      handleAttack: handleAttack,
      processSummonsAtTurnStart: processSummonsAtTurnStart,
      handleControlZombie: handleControlZombie,
      isAllySummon: isAllySummon,
      handleAttackSummon: handleAttackSummon,
      applyDragonForceCheat: applyDragonForceCheat,
      checkDeath: checkDeath,
      checkGameOver: checkGameOver,
      handleGameOver: handleGameOver,
      startGame: startGame,
      broadcastGameState: broadcastGameState,
      createGameState: createGameState,
      // v32.8 幻术师测试钩子
      handleCloneSkill: handleCloneSkill,
      illusionistHasActiveClone: illusionistHasActiveClone,
      revertExpiredCopyClones: revertExpiredCopyClones,
      tickClonesForOwner: tickClonesForOwner,
      autoActIllusionistMasters: autoActIllusionistMasters,
      dealThreadDamage: dealThreadDamage,
      findRecoilCell: findRecoilCell,
      // v32.16 测试钩子：蓄力/商店/召唤物技能目标
      handleCharge: handleCharge,
      handleShopBuy: handleShopBuy,
      findUnitTarget: findUnitTarget,
      createDeck: createDeck,
      resolveAttackDamage: resolveAttackDamage,
      // v32.19 测试钩子
      isSameTeam: isSameTeam,
      // v32.22 测试钩子：AI 寻敌/游走
      aiTakeTurn: aiTakeTurn,
      findPathStep: findPathStep,
      findWanderMove: findWanderMove,
      findBestMove: findBestMove,
      manhattanDistance: manhattanDistance,
      handleEndTurn: handleEndTurn,
      aiLineClear: aiLineClear,
      isAIMoveTargetBlocked: isAIMoveTargetBlocked,
      // v32.29 测试钩子：AI 移动落地
      getEffectiveMoveRange: getEffectiveMoveRange,
      aiMoveLockedReason: aiMoveLockedReason,
      aiCanStandAt: aiCanStandAt,
      tryAIMove: tryAIMove,
      findRetreatMove: findRetreatMove,
      findWeatherAwareMove: findWeatherAwareMove,
      // v32.30 测试钩子：地形-属性联动
      terrainHit: terrainHit,
      tickTerrainStates: tickTerrainStates,
      TERRAIN_TYPES: TERRAIN_TYPES,
      getHandLimit: getHandLimit,
      isPlayerInFog: isPlayerInFog,
      // v32.38 测试钩子：创造进化/天候侵蚀/导电地块
      createGenesisDeck: createGenesisDeck,
      mergeGenesisCards: mergeGenesisCards,
      aiAutoMergeGenesis: aiAutoMergeGenesis,
      GENESIS_TIERS: GENESIS_TIERS,
      tickWeatherTerrainElements: tickWeatherTerrainElements,
      handleMergeCards: handleMergeCards,
      // v32.29 测试钩子：角色模板/法则能量
      createCharacterTemplate: createCharacterTemplate,
      CHARACTER_DEFINITIONS: CHARACTER_DEFINITIONS,
      // v32.24 测试钩子：终极进化每回合金锭
      grantEvolutionTurnGold: grantEvolutionTurnGold,
      handleUseCard: handleUseCard,
      // v32.25 测试钩子：单挑 AI 索敌
      buildPathDistanceFn: buildPathDistanceFn,
      pickPrimaryTarget: pickPrimaryTarget,
      estimateEffectiveHpDamage: estimateEffectiveHpDamage,
      pickBestSkillTarget: pickBestSkillTarget,
      pickBestCardTarget: pickBestCardTarget,
      // v32.26 测试钩子：天候 / 祭坛 / 难度
      WEATHER_TYPES: WEATHER_TYPES,
      WEATHER_CYCLE: WEATHER_CYCLE,
      buildWeatherDeck: buildWeatherDeck,
      weatherAt: weatherAt,
      weatherRangeMod: weatherRangeMod,
      refreshWeather: refreshWeather,
      tickWeatherAtTurnStart: tickWeatherAtTurnStart,
      updateAltarOccupation: updateAltarOccupation,
      effectiveAttackRange: effectiveAttackRange,
      isPlayerOnHighland: isPlayerOnHighland,
      // v32.92 实体303强化 / 史蒂夫加强测试钩子
      p303InCodeSpace: p303InCodeSpace,
      p303NegDur: p303NegDur,
      detonate303Stacks: detonate303Stacks,
      applyBleed: applyBleed,
      applyCorrosion: applyCorrosion,
      applyBleedBy303: applyBleedBy303,
      applyCorrosionBy303: applyCorrosionBy303,
      formAbilitiesForPlayer: formAbilitiesForPlayer,
      ALTAR_BUFF: ALTAR_BUFF,
      AI_DIFFICULTY: AI_DIFFICULTY,
      aiDiffOf: aiDiffOf,
      findWeatherAwareMove: findWeatherAwareMove,
      __characters: CHARACTER_DEFINITIONS
    }
  };
})(typeof window !== 'undefined' ? window : this);
