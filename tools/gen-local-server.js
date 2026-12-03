/**
 * 从 server.js 提取游戏逻辑，生成浏览器端可运行的 local-server.js
 */
const fs = require('fs');
const path = require('path');

const serverCode = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
const lines = serverCode.split('\n');

// 需要提取的行范围（游戏逻辑部分）
// 跳过: requires, HTTP server, WebSocket connection handler, heartbeat/tunnel/listen
const skipRanges = [
  [0, 11],      // requires
  [12, 233],    // HTTP server + MIME + handleAPIRequest
  [825, 915],   // WebSocket connection handler (ends at line 915, handleMessage starts at 917)
  [4245, 4362], // heartbeat, tunnel, listen
];

function shouldSkip(lineNum) {
  return skipRanges.some(([start, end]) => lineNum >= start && lineNum <= end);
}

// 提取游戏逻辑代码
const gameLogicLines = [];
for (let i = 0; i < lines.length; i++) {
  if (!shouldSkip(i)) {
    gameLogicLines.push(lines[i]);
  }
}

let gameLogic = gameLogicLines.join('\n');

// 移除提取代码中的 send 函数定义（用 wrapper 的本地版本替代）
// 使用 brace counting 来精确匹配函数体
function removeFunction(code, funcSignature) {
  const sigIndex = code.indexOf(funcSignature);
  if (sigIndex === -1) return code;
  
  // 找到函数开始的大括号
  let braceStart = code.indexOf('{', sigIndex);
  if (braceStart === -1) return code;
  
  // 计数大括号深度，找到函数结束
  let depth = 0;
  let endIdx = braceStart;
  for (let i = braceStart; i < code.length; i++) {
    if (code[i] === '{') depth++;
    else if (code[i] === '}') {
      depth--;
      if (depth === 0) {
        endIdx = i + 1;
        break;
      }
    }
  }
  
  // 移除函数定义（包括前面的注释行）
  let startIdx = sigIndex;
  // 向前查找注释行
  const beforeCode = code.substring(0, sigIndex);
  const prevNewline = beforeCode.lastIndexOf('\n');
  if (prevNewline !== -1) {
    const prevLine = beforeCode.substring(prevNewline + 1);
    if (prevLine.trim().startsWith('//')) {
      startIdx = prevNewline + 1;
    }
  }
  
  return code.substring(0, startIdx) + '// (removed: ' + funcSignature.split('(')[0].trim() + ' - using local version)\n' + code.substring(endIdx);
}

gameLogic = removeFunction(gameLogic, 'function send(ws, type, data)');
gameLogic = removeFunction(gameLogic, 'function broadcast(room, type, data, excludeWs');

// 移除提取代码中的 lobby/playerIdCounter 等定义（用 wrapper 中的）
gameLogic = gameLogic.replace(
  /\/\/ 大厅系统\nconst lobby = \{[\s\S]*?\};\n\nlet playerIdCounter = \d+;\nlet roomIdCounter = \d+;\nlet summonIdCounter = \d+;/,
  '// lobby and counters are defined in the wrapper below'
);

// 添加 localStorage 保存调用到关键函数中
// 1. handleGameOver: 游戏结束后保存绿宝石
gameLogic = gameLogic.replace(
  /player\.gems \+= r\.gems;\s*\n\s*\/\/ 数据保存在客户端本地，服务器只维护内存状态/,
  "player.gems += r.gems;\n        // 离线模式：保存到 localStorage\n        try { savePlayerData(player); } catch(e) {}"
);

// 2. handleBuyCharacter: 购买角色后保存
gameLogic = gameLogic.replace(
  /player\.ownedCharacters\.push\(char\.id\);\s*\n\s*\n\s*\/\/ 数据保存在客户端本地，服务器只维护内存状态/,
  "player.ownedCharacters.push(char.id);\n  \n  // 离线模式：保存到 localStorage\n  try { savePlayerData(player); } catch(e) {}"
);

// 3. handleBuySkin: 购买皮肤后保存
gameLogic = gameLogic.replace(
  /player\.ownedSkins\.push\(skin\.id\);\s*\n\s*\n\s*send\(ws, 'skin_purchase_success'/,
  "player.ownedSkins.push(skin.id);\n  \n  // 离线模式：保存到 localStorage\n  try { savePlayerData(player); } catch(e) {}\n  \n  send(ws, 'skin_purchase_success'"
);

// 4. handleEquipSkin: 装备皮肤后保存
gameLogic = gameLogic.replace(
  /player\.equippedSkin = skin\.id;\s*\n\s*\n\s*send\(ws, 'skin_equipped'/,
  "player.equippedSkin = skin.id;\n  \n  // 离线模式：保存到 localStorage\n  try { savePlayerData(player); } catch(e) {}\n  \n  send(ws, 'skin_equipped'"
);

// 构建 local-server.js
const output = `/**
 * 我的世界·卡牌对战 - 本地服务器（浏览器端离线运行）
 * 从 server.js 提取游戏逻辑，无需外接服务器
 * 适用于 Capacitor 手机App离线模式
 */
(function(global) {
  'use strict';

  // ============ 常量与 Mock ============
  const TURN_TIME_LIMIT = 20000;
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
      return {
        gems: parseInt(localStorage.getItem('mc_gems') || '100'),
        ownedCharacters: JSON.parse(localStorage.getItem('mc_characters') || '["steve","golem_golden","alex","evoker"]'),
        ownedSkins: JSON.parse(localStorage.getItem('mc_skins') || '["skin-default"]'),
        equippedSkin: localStorage.getItem('mc_equipped_skin') || 'skin-default',
        nickname: localStorage.getItem('mc_nickname') || ''
      };
    } catch(e) {
      return { gems: 100, ownedCharacters: ['steve','golem_golden','alex','evoker'], ownedSkins: ['skin-default'], equippedSkin: 'skin-default', nickname: '' };
    }
  }

  function savePlayerData(data) {
    try {
      localStorage.setItem('mc_gems', String(data.gems));
      localStorage.setItem('mc_characters', JSON.stringify(data.ownedCharacters));
      localStorage.setItem('mc_skins', JSON.stringify(data.ownedSkins));
      localStorage.setItem('mc_equipped_skin', data.equippedSkin);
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

  function broadcast(room, type, data, excludeWs) {
    if (room && room.players) {
      room.players.forEach(function(p) {
        if (p.ws && p.ws !== excludeWs && p.ws.readyState === 1) {
          send(p.ws, type, data);
        }
      });
    }
  }

  // 大厅系统
  const lobby = {
    players: new Map(),
    rooms: new Map(),
    matchmaking: { '1v1': [], '2v2': [], 'ffa': [] }
  };

  let playerIdCounter = 1;
  let roomIdCounter = 1;
  let summonIdCounter = 1;

  // ============ 以下为从 server.js 提取的游戏逻辑 ============
  // {{GAME_LOGIC}}

  // ============ 本地服务器入口 ============
  global.LocalGameServer = {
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
        ws: ws
      };
      lobby.players.set(ws, playerInfo);

      // 发送欢迎消息
      setTimeout(function() {
        send(ws, 'welcome', {
          playerId: playerInfo.id,
          gems: playerInfo.gems,
          ownedCharacters: playerInfo.ownedCharacters,
          ownedSkins: playerInfo.ownedSkins,
          equippedSkin: playerInfo.equippedSkin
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
    }
  };
})(typeof window !== 'undefined' ? window : this);
`;

// 将游戏逻辑代码插入到模板中
const output2 = output.replace('// {{GAME_LOGIC}}', gameLogic);

fs.writeFileSync(path.join(__dirname, '..', 'mobile-app', 'www', 'js', 'local-server.js'), output2, 'utf8');
console.log('local-server.js generated successfully');
console.log('Output size:', output2.length, 'bytes');
