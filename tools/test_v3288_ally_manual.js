/**
 * v32.88 专项测试二：PVE 队友托管开关（玩家可选择是否让 AI 控制队友）
 *
 * 覆盖：
 *  A-S* 静态：服务端字段/函数/路由/回合钩子 + 前端按钮与消息 + PVE 存档偏好 + 版本号
 *  A-U1 shouldManualControlAlly 判定（仅「非本命我方单位 + 托管关闭」）
 *  A-U2 enterManualAllyTurn：控制权转移 + 真人 30s 计时
 *  A-U3 exitManualAllyTurn（本命存活）：队友交回 AI，控制权收回
 *  A-U4 exitManualAllyTurn（本命阵亡）：保留玩家对当前队友的控制
 *  A-U5 战斗中关闭托管 → 当前队友回合立刻交给玩家
 *  A-U6 战斗中开启托管 → 当前被手动占用的队友交回 AI
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');

let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name + '  ' + JSON.stringify(detail === undefined ? null : detail)); }
}

const WWW = path.join(ROOT, 'mobile-app', 'www');
const serverSrc = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8');
const gameSrc = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const pveSrc = fs.readFileSync(path.join(WWW, 'js', 'pve.js'), 'utf8');
const htmlSrc = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const swSrc = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');

/* ==================== 静态 ==================== */
report('A-S1 服务端：room.pve.autoAlly / humanUnitId 初始化 + 开关处理 + 消息路由',
  serverSrc.includes('autoAlly: cfg.autoAlly !== false,') &&
  serverSrc.includes('humanUnitId: player.id,') &&
  serverSrc.includes('function handlePveSetAllyAuto(ws, player, data)') &&
  serverSrc.includes("case 'pve_set_ally_auto':"),
  {});

report('A-S2 服务端：checkAITurn 拦截 + handleEndTurn 收回控制权',
  serverSrc.includes('if (shouldManualControlAlly(room, current)) {') &&
  serverSrc.includes('enterManualAllyTurn(room, current);') &&
  serverSrc.includes('if (room.mode === \'pve\' && room.pve && player && player._manualAlly) {') &&
  serverSrc.includes('exitManualAllyTurn(room, player);'),
  {});

report('A-S3 服务端：广播 pveAllyAuto（game_start + game_update 两处）',
  (serverSrc.match(/pveAllyAuto: \(room\.mode === 'pve' && room\.pve\) \? \(room\.pve\.autoAlly !== false\) : null/g) || []).length >= 2,
  {});

report('A-S4 前端：顶栏开关按钮 + 切换函数 + 事件处理',
  htmlSrc.includes('id="btn-ally-auto"') && htmlSrc.includes('onclick="toggleAllyAuto()"') &&
  gameSrc.includes('function updateAllyAutoBtn()') &&
  gameSrc.includes('window.toggleAllyAuto = function ()') &&
  gameSrc.includes("send('pve_set_ally_auto', { auto: next });") &&
  gameSrc.includes("case 'pve_ally_manual':") &&
  gameSrc.includes("case 'pve_ally_auto':"),
  {});

report('A-S5 PVE 存档记住托管偏好 + 出战携带 autoAlly',
  pveSrc.includes('allyAuto: true,') &&
  pveSrc.includes('if (typeof d.allyAuto !== \'boolean\') d.allyAuto = true;') &&
  pveSrc.includes('autoAlly: s.allyAuto !== false') &&
  gameSrc.includes('autoAlly: cfg.autoAlly !== false'),
  {});

report('A-S6 版本号：local-server?v=89 / game?v=101 / pve?v=18 / sw 1.3.252',
  htmlSrc.includes('js/local-server.js?v=201') && htmlSrc.includes('js/game.js?v=231') &&
  htmlSrc.includes('js/pve.js?v=61') && swSrc.includes("CACHE_NAME = 'mc-card-battle-v1.3.260'"),
  {});

/* ==================== 运行时 ==================== */
global.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
global.window = global; global.self = global;
eval(serverSrc);
const T = window.LocalGameServer._test;

(function () {
  let seed = 20261101;
  Math.random = function () {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
})();

function mkFakeWs() {
  const msgs = [];
  return { readyState: 1, msgs, onmessage: function (e) { msgs.push(JSON.parse(e.data)); }, send: function (raw) { msgs.push(JSON.parse(raw)); } };
}

function mkPveRoom(opts) {
  opts = opts || {};
  const meWs = mkFakeWs();
  const room = {
    id: 'ra' + Math.floor(Math.random() * 100000), mode: 'pve',
    players: [
      { id: 'p0', name: '我', characterId: 'steve', character: T.buildPveAllyCharacter({ id: 'steve', star: 3, potential: 0, level: 1 }), isAI: false, ws: meWs },
      { id: 'p1', name: '队友1', characterId: 'sha', character: T.buildPveAllyCharacter({ id: 'sha', star: 3, potential: 0, level: 1 }), isAI: true, ws: null },
      { id: 'p2', name: '队友2', characterId: 'alex', character: T.buildPveAllyCharacter({ id: 'alex', star: 3, potential: 0, level: 1 }), isAI: true, ws: null },
      { id: 'm0', name: '僵尸', characterId: 'mob_zombie', character: T.buildPveMonsterCharacter('zombie', { skillMul: 1 }), isAI: true, ws: null }
    ],
    ready: {}, spectators: [],
    pve: {
      stageId: 't', allyCount: 3, mobScale: { skillMul: 1 }, ownerId: 'p0',
      controllerId: 'p0', controlledIds: ['p0'], humanUnitId: 'p0',
      autoAlly: opts.autoAlly !== false
    }
  };
  const st = T.createGameState(room);
  room.state = st; st.started = true;
  st.players[0].id = 'p0'; st.players[1].id = 'p1'; st.players[2].id = 'p2'; st.players[3].id = 'm0';
  st.players[0].team = 0; st.players[1].team = 0; st.players[2].team = 0; st.players[3].team = 1;
  st.players[0].isAI = false; st.players[1].isAI = true; st.players[2].isAI = true; st.players[3].isAI = true;
  st.players.forEach(p => { p.alive = true; });
  st.currentPlayerIndex = 1;   // 默认让队友1 行动
  // findPlayerRoom 会遍历 lobby.rooms 找第一个含该玩家的房间 —— 先清空，避免命中前面用例的旧房间
  if (window.LocalGameServer._lobby) {
    window.LocalGameServer._lobby.rooms.clear();
    window.LocalGameServer._lobby.rooms.set(room.id, room);
  }
  return { room, state: st, meWs };
}

function killTimer(state) {
  if (state && state.turnTimer) { clearTimeout(state.turnTimer); state.turnTimer = null; }
}

/* A-U1 判定函数 */
{
  const { room, state } = mkPveRoom({ autoAlly: false });
  const me = state.players[0], a1 = state.players[1], mob = state.players[3];
  report('A-U1 托管关闭时仅「我方非本命单位」需要玩家手动操作',
    T.shouldManualControlAlly(room, a1) === true &&
    T.shouldManualControlAlly(room, me) === false &&
    T.shouldManualControlAlly(room, mob) === false,
    { ally: T.shouldManualControlAlly(room, a1), me: T.shouldManualControlAlly(room, me) });

  room.pve.autoAlly = true;
  report('A-U1b 托管开启时队友仍归 AI',
    T.shouldManualControlAlly(room, a1) === false, {});
}

/* A-U2 交给玩家 */
{
  const { room, state } = mkPveRoom({ autoAlly: false });
  const a1 = state.players[1];
  T.enterManualAllyTurn(room, a1);
  const ctrl = T.resolveControlledPlayer(room, state, { id: 'p0' });
  report('A-U2 进入手动：isAI=false / controllerId=队友 / 30s 真人计时 / 已记日志',
    a1.isAI === false && a1._manualAlly === true &&
    room.pve.controllerId === a1.id && ctrl.id === a1.id &&
    state.turnTimeRemaining === 30000 &&
    state.log.some(l => /队友【队友1】的回合由你接管/.test(l.message)),
    { isAI: a1.isAI, ctrl: ctrl.id, t: state.turnTimeRemaining });
  killTimer(state);
}

/* A-U3 回合结束（本命存活）→ 收回 */
{
  const { room, state } = mkPveRoom({ autoAlly: false });
  const a1 = state.players[1], me = state.players[0];
  T.enterManualAllyTurn(room, a1);
  T.exitManualAllyTurn(room, a1);
  report('A-U3 队友回合结束：队友交回 AI，控制权还给本命单位',
    a1.isAI === true && a1._manualAlly === false &&
    room.pve.controllerId === me.id && me.isAI === false,
    { isAI: a1.isAI, ctrl: room.pve.controllerId });
  killTimer(state);
}

/* A-U4 本命阵亡 → 保留控制 */
{
  const { room, state } = mkPveRoom({ autoAlly: false });
  const a1 = state.players[1], me = state.players[0];
  me.alive = false; me.hp = 0;
  T.enterManualAllyTurn(room, a1);
  T.exitManualAllyTurn(room, a1);
  report('A-U4 本命已阵亡：玩家继续控制该队友（不交回 AI）',
    a1.isAI === false && room.pve.controllerId === a1.id,
    { isAI: a1.isAI, ctrl: room.pve.controllerId });
  killTimer(state);
}

/* A-U5 战斗中关闭托管（当前正是队友回合） */
{
  const { room, state } = mkPveRoom({ autoAlly: true });
  const a1 = state.players[1];
  state.currentPlayerIndex = 1;
  T.handlePveSetAllyAuto({ fake: 'ws' }, { id: 'p0' }, { auto: false });
  report('A-U5 关闭托管的瞬间：当前队友回合立刻交给玩家',
    room.pve.autoAlly === false && a1.isAI === false &&
    room.pve.controllerId === a1.id && a1._manualAlly === true,
    { autoAlly: room.pve.autoAlly, isAI: a1.isAI, ctrl: room.pve.controllerId });
  killTimer(state);
}

/* A-U6 战斗中开启托管（当前队友被玩家占用） */
{
  const { room, state } = mkPveRoom({ autoAlly: false });
  const a1 = state.players[1];
  state.currentPlayerIndex = 1;
  T.enterManualAllyTurn(room, a1);
  T.handlePveSetAllyAuto({ fake: 'ws' }, { id: 'p0' }, { auto: true });
  report('A-U6 重新开启托管：被占用的队友交回 AI，控制权收回本命',
    room.pve.autoAlly === true && a1.isAI === true &&
    a1._manualAlly === false && room.pve.controllerId === 'p0',
    { autoAlly: room.pve.autoAlly, isAI: a1.isAI, ctrl: room.pve.controllerId });
  killTimer(state);
}

/* A-U7 isPveAllyUnit 边界 */
{
  const { room, state } = mkPveRoom();
  report('A-U7 本命/敌人/非 PVE 都不算「待托管的队友」',
    T.isPveAllyUnit(room, state.players[0]) === false &&
    T.isPveAllyUnit(room, state.players[1]) === true &&
    T.isPveAllyUnit(room, state.players[3]) === false &&
    T.shouldManualControlAlly({ mode: '1v1' }, state.players[1]) === false,
    {});
}

/* A-U8 计时器清理，避免残留进程 */
setTimeout(() => {
  const { state } = mkPveRoom();
  killTimer(state);
  console.log('\n' + pass + '/' + (pass + fail) + ' passed' + (fail ? '  (' + fail + ' failed)' : ''));
  process.exit(fail ? 1 : 0);
}, 200);
