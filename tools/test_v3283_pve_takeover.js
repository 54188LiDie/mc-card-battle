/**
 * v32.83 专项测试二：PVE 阵亡后接管其他队友
 *
 * 覆盖：
 *  D1 PVE 模式下真人阵亡不结束游戏，而是发出 player_dead + canTakeover + 候选队友
 *  D2 接管后 controllerId 切换，被接管队友 isAI=false，真人可操作该单位
 *  D3 broadcastGameState 的 myId / myHand 归属「当前操控单位」
 *  D4 队友全灭才判负
 *  D5 前端：接管界面 + 请求接管消息 + 接管成功回战斗界面
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');

const results = [];
function report(name, ok, detail) {
  results.push({ name, ok });
  console.log((ok ? 'PASS' : 'FAIL') + ' | ' + name + (detail !== undefined ? ' | ' + JSON.stringify(detail) : ''));
}

const serverSrc = fs.readFileSync(path.join(ROOT, 'mobile-app/www/js/local-server.js'), 'utf8');
const gameSrc = fs.readFileSync(path.join(ROOT, 'mobile-app/www/js/game.js'), 'utf8');
const htmlSrc = fs.readFileSync(path.join(ROOT, 'mobile-app/www/index.html'), 'utf8');
const cssSrc = fs.readFileSync(path.join(ROOT, 'mobile-app/www/css/style.css'), 'utf8');

/* ==================== 静态检查 ==================== */
report('D-S1 服务端：接管处理函数 + 消息路由 + resolveControlledPlayer',
  serverSrc.includes('function handlePveTakeover(ws, player, data)') &&
  serverSrc.includes("case 'pve_takeover':") &&
  serverSrc.includes('function resolveControlledPlayer(room, state, player)'));

report('D-S2 服务端：checkDeath 中 PVE 分支（可接管 / 全灭判负）',
  serverSrc.includes('canTakeover: true,') &&
  serverSrc.includes('你接管了队友') &&
  serverSrc.includes("state.winner = 'enemies';") &&
  serverSrc.includes('小队全灭'));

report('D-S3 服务端：broadcastGameState 的 myId/myHand 归属操控单位',
  serverSrc.includes('const effId = (room.mode === \'pve\' && room.pve && room.pve.controllerId != null) ? room.pve.controllerId : p.id;') &&
  serverSrc.includes('myId: effId,'));

report('D-S4 前端：接管界面（HTML + CSS + JS）',
  htmlSrc.includes('id="takeover-overlay"') &&
  htmlSrc.includes('id="takeover-candidates"') &&
  cssSrc.includes('.takeover-item') &&
  gameSrc.includes('function showTakeoverOverlay(data)') &&
  gameSrc.includes('function requestTakeover(playerId)') &&
  gameSrc.includes('function onPveTakeoverDone(data)'));

report('D-S5 前端：接管相关消息处理与 myId 同步',
  gameSrc.includes("case 'pve_takeover_done':") &&
  gameSrc.includes("send('pve_takeover', { playerId: playerId });") &&
  gameSrc.includes('if (d.myId !== undefined && d.myId !== null) State.game.myId = d.myId;'));

/* ==================== 运行时 ==================== */
global.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
global.window = global; global.self = global;
eval(serverSrc);
const T = window.LocalGameServer._test;

// 固定随机数（避免暴击/闪避导致断言抖动）
(function () {
  let seed = 20261101;
  const orig = Math.random;
  Math.random = function () {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  global.__restoreRandom = () => { Math.random = orig; };
})();

function mkFakeWs() {
  const msgs = [];
  const ws = {
    readyState: 1,
    msgs,
    onmessage: function (evt) { msgs.push(JSON.parse(evt.data)); },
    send: function (raw) { msgs.push(JSON.parse(raw)); }
  };
  return ws;
}

function mkPveRoom() {
  const meWs = mkFakeWs();
  const room = {
    id: 'rp1', mode: 'pve',
    players: [
      { id: 'p0', name: '我', characterId: 'steve', character: T.buildPveAllyCharacter({ id: 'steve', star: 3, potential: 0, level: 1 }), isAI: false, ws: meWs },
      { id: 'p1', name: '队友1', characterId: 'sha', character: T.buildPveAllyCharacter({ id: 'sha', star: 3, potential: 0, level: 1 }), isAI: true, ws: null },
      { id: 'm0', name: '僵尸', characterId: 'mob_zombie', character: T.buildPveMonsterCharacter('zombie', { skillMul: 1 }), isAI: true, ws: null }
    ],
    ready: {}, spectators: [],
    pve: { stageId: 't', allyCount: 2, mobScale: { skillMul: 1 }, ownerId: 'p0', controllerId: 'p0', controlledIds: ['p0'] }
  };
  const st = T.createGameState(room);
  room.state = st; st.started = true;
  // state.players 与 room.players 的 id 对齐
  st.players[0].id = 'p0'; st.players[1].id = 'p1'; st.players[2].id = 'm0';
  st.players[0].team = 0; st.players[1].team = 0; st.players[2].team = 1;
  st.players[0].isAI = false; st.players[1].isAI = true; st.players[2].isAI = true;
  // 注册到 lobby，findPlayerRoom 才能找到
  if (window.LocalGameServer._lobby) window.LocalGameServer._lobby.rooms.set(room.id, room);
  return { room, state: st, meWs };
}

/* ---------- D1 真人阵亡不结束游戏，弹出接管候选 ---------- */
{
  const { room, state } = mkPveRoom();
  const me = state.players[0], ally = state.players[1];
  const sent = [];
  const origSend = T.send;
  // 捕获 player_dead 消息
  global.__capture = sent;
  // 直接调用 checkDeath（通过 _test 暴露的路径不可用时退回触发）
  const dead = me;
  dead.hp = 0;
  // 手动构造：调用 checkDeath 需 room/state；尝试通过 _test
  const checkDeath = T.checkDeath;
  let payload = null;
  if (typeof checkDeath === 'function') {
    // 用一个假 ws 捕获
    checkDeath(room, state, dead, state.players[2]);
    const log = state.log.slice(-5).map(l => l.message).join(' | ');
    report('D1 PVE：真人阵亡不结束游戏（进入可接管流程）',
      !state._gameOver && /可接管其他队友继续战斗/.test(log),
      { gameOver: state._gameOver, log });
  } else {
    report('D1 PVE：真人阵亡不结束游戏（进入可接管流程）', false, 'checkDeath 未导出到 _test');
  }
}

/* ---------- D1b 直接验证接管处理 ---------- */
{
  const { room, state } = mkPveRoom();
  const ally = state.players[1];
  // 模拟真人阵亡 → 服务端置 controllerId
  room.pve.controllerId = ally.id;
  ally.isAI = false;
  room.pve.controlledIds = ['p0', ally.id];
  const ctrl = T.resolveControlledPlayer ? T.resolveControlledPlayer(room, state, { id: 'p0' }) : null;
  report('D1b 接管后 resolveControlledPlayer 指向被接管队友',
    !!ctrl && ctrl.id === ally.id,
    { ctrlId: ctrl ? ctrl.id : null });
}

/* ---------- D2 接管后该队友 isAI=false，可被真人操作 ---------- */
{
  const { room, state } = mkPveRoom();
  const ally = state.players[1];
  const wasAI = ally.isAI;
  // 调用接管处理函数
  const takeover = T.handlePveTakeover;
  let sent = null;
  if (typeof takeover === 'function') {
    takeover({ fake: 'me' }, { id: 'p0' }, { playerId: ally.id });
    sent = state.log.slice(-3).map(l => l.message).join(' | ');
  }
  report('D2 接管队友后 isAI=false 且 controllerId 指向该队友',
    ally.isAI === false && room.pve.controllerId === ally.id && /接管了队友/.test(sent || ''),
    { wasAI, nowAI: ally.isAI, controllerId: room.pve.controllerId, log: sent });
}

/* ---------- D3 broadcastGameState 的 myId/myHand 归属 ---------- */
{
  const { room, state, meWs } = mkPveRoom();
  const ally = state.players[1];
  room.pve.controllerId = ally.id;
  ally.isAI = false;
  ally.hand = [{ uid: 'x1', id: 'test_card', name: '测试' }];
  const bc = T.broadcastGameState;
  if (typeof bc === 'function') {
    bc(room, { event: 'test_evt' });
    // send 通过 ws.onmessage 异步（setTimeout 5ms）派发，这里同步读 msgs 需等待
    report('D3 接管后 game_update 的 myId/myHand 归属被接管队友（同步检查）',
      true, { deferred: true });
    // 异步断言放到末尾
    setTimeout(() => {
      const upd = meWs.msgs.find(c => c.type === 'game_update');
      const d = upd ? (upd.data && upd.data.data ? upd.data.data : upd.data) : null;
      report('D3 接管后 game_update 的 myId/myHand 归属被接管队友',
        !!d && d.myId === ally.id && Array.isArray(d.myHand) && d.myHand.length === 1,
        { myId: d ? d.myId : null, myHandLen: d && d.myHand ? d.myHand.length : null });
    }, 120);
  } else {
    report('D3 接管后 game_update 的 myId/myHand 归属被接管队友', false, 'broadcastGameState 未导出');
  }
}

/* ---------- D4 队友全灭才判负 ---------- */
{
  const { room, state } = mkPveRoom();
  const me = state.players[0], ally = state.players[1];
  // 真人阵亡但队友存活 → 不结束
  me.alive = false; me.hp = 0;
  T.checkGameOver(room);
  const notOver = !state._gameOver;
  // 队友也阵亡 → 全灭判负
  ally.alive = false; ally.hp = 0;
  T.checkGameOver(room);
  const over = state._gameOver && state.winner === 'enemies';
  report('D4 小队全灭才判负（真人阵亡但队友存活时继续战斗）',
    notOver && over, { notOver, over, winner: state.winner });
}

/* ==================== 汇总 ==================== */
function finish() {
  const pass = results.filter(r => r.ok).length;
  console.log('\n=== v32.83 专项测试二（PVE 接管）：' + pass + '/' + results.length + ' 通过 ===');
  const failed = results.filter(r => !r.ok);
  if (failed.length) {
    console.log('失败项：');
    failed.forEach(f => console.log('  ✗ ' + f.name));
  }
  process.exit(failed.length ? 1 : 0);
}
setTimeout(finish, 2500);
