/**
 * v33.24 专项测试：修复「点了 MISS 技能仍受伤」
 * 根因：v33.22 只放开前端回合拦截，服务端 handleGameAction 仍一律拒绝非回合操作，
 *       导致对方回合点 MISS 永远到不了 case 'sans_miss'。
 *  1) 静态：服务端回合门禁对受击窗口内的 sans_miss 放行，且仅限该玩家
 *  2) 动态：构造房间，对方回合挂起 MISS 窗口，经 game_action/use_skill 响应 → 不结算伤害
 *  3) 动态：非窗口期在对方回合点 MISS 仍被拒绝（防绕过回合制）
 *  4) 前端响应链路保持 + 版本断言
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const WWW = path.join(ROOT, 'mobile-app', 'www');
let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name + '  ' + (detail !== undefined ? JSON.stringify(detail) : '')); }
}

const srvSrc = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8');
const gameSrc = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const idxSrc = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const swSrc = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'desktop-app', 'package.json'), 'utf8'));

/* ================= 版本 ================= */
report('VER SW v1.3.249', swSrc.includes('mc-card-battle-v1.3.249'));
report('VER js/game.js?v=224 (未改)', idxSrc.includes('js/game.js?v=224'));
report('VER local-server.js?v=195', idxSrc.includes('js/local-server.js?v=195'));
report('VER board.css?v=118 (未改)', idxSrc.includes('css/board.css?v=118'));
report('VER PC 1.0.0', /^(1\.0\.0|1\.0(\.0)?)$/.test(pkg.version));

/* ================= 静态：服务端门禁 ================= */
report('SRV1 game_action 回合门禁存在 sans_miss 例外（v33.96 含 ld1_guard 格挡）',
  /var isSansMissResponse = data\.action === 'use_skill' &&\s*\(data\.skillId === 'sans_miss' \|\| data\.skillId === 'ld1_guard'( \|\| data\.skillId === 'dread_parry')?\) &&\s*!!state\.pendingSansMiss && state\.pendingSansMiss\.targetId === gamePlayer\.id;/.test(srvSrc) &&
  /if \(!isSansMissResponse( && !isLidie1GuardFree)? &&\s*state\.players\[state\.currentPlayerIndex\]\.id !== gamePlayer\.id\)/.test(srvSrc));
report('SRV2 例外仅限挂起窗口的目标玩家',
  srvSrc.includes('state.pendingSansMiss.targetId === gamePlayer.id') &&
  srvSrc.includes('避免绕过回合制随意释放技能'));
report('SRV3 case sans_miss 仍在窗口内直接响应',
  /case 'sans_miss':[\s\S]{0,320}?handleSansMissResponse\(ws, player, \{\}\)/.test(srvSrc));
report('SRV4 测试钩子导出', srvSrc.includes('handleGameAction: handleGameAction,') &&
  srvSrc.includes('handleSansMissResponse: handleSansMissResponse,'));

/* ================= 前端链路保持 ================= */
// v33.28 起 onclick 带 stage 参数，仍走 use_skill
report('FE1 技能栏点击仍走 use_skill', /btn\.onclick = \(\) => useSkill\(ability\.id/.test(gameSrc));
report('FE2 非回合放行 sans_miss（v33.22）',
  /if \(!isMyTurn && skillId !== 'sans_miss' && (skillId !== 'ld1_guard'|!_guardFree)\)/.test(gameSrc));
report('FE3 弹窗按钮直接发 sans_miss_response', gameSrc.includes("send('sans_miss_response', {})"));

/* ================= 动态复现 ================= */
function evalServer() {
  const sandbox = {
    console, performance: { now: () => Date.now() },
    setTimeout, clearTimeout, setInterval, clearInterval, Math, JSON, Date, Array, Object, Number, String
  };
  global.localStorage = { getItem: () => null, setItem: () => {}, remove: () => {} };
  global.window = global; global.self = global;
  global.document = {
    getElementById: () => null, querySelector: () => null, querySelectorAll: () => [],
    createElement: () => ({ style: {}, classList: { add() {}, remove() {}, contains: () => false }, addEventListener() {}, appendChild() {}, remove() {}, querySelector: () => null, setAttribute() {} }),
    addEventListener() {}, body: { classList: { add() {}, remove() {}, contains: () => false }, appendChild() {} }
  };
  eval(fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8'));
  return window.LocalGameServer._test;
}

function mkPlayer(T, id, name, charId) {
  const def = T.CHARACTER_DEFINITIONS[charId] || {};
  return {
    id: id, name: name, characterId: charId, character: def,
    alive: true, hp: def.hp || 20, maxHp: def.maxHp || 20,
    position: { x: 1, y: 1 }, skillCooldowns: {}, effects: [], hand: [], team: 'A'
  };
}

(async function () {
  try {
    const T = evalServer();
    const L = global.window.LocalGameServer;
    const sans = mkPlayer(T, 'p_miss_1', 'Sans', 'sans');
    const foe = mkPlayer(T, 'p_miss_2', '敌人', 'steve');
    const msgs = [];
    const fakeWs = { readyState: 1, onmessage: function (ev) { try { msgs.push(JSON.parse(ev.data)); } catch (e) {} } };
    sans.ws = fakeWs;
    const board = Array.from({ length: 8 }, () => Array.from({ length: 8 }, () => ({ passable: true, effect: null })));
    const state = {
      started: true, mode: 'pvp', board: board,
      players: [sans, foe], currentPlayerIndex: 1, currentPlayerId: 'p_miss_2',
      pendingSansMiss: { targetId: 'p_miss_1', attackerId: 'p_miss_2', windowMs: 500 },
      actionUsed: {}, log: []
    };
    const room = { id: 'r_miss_test', mode: 'pvp', players: [sans, foe], state: state, _boardSig: null };
    L._lobby.rooms.set(room.id, room);

    report('RUN1 环境构建成功（对方回合 + 挂起 MISS 窗口）',
      state.players[state.currentPlayerIndex].id !== sans.id && !!state.pendingSansMiss);

    const hpBefore = sans.hp;
    T.handleGameAction(fakeWs, sans, { action: 'use_skill', skillId: 'sans_miss' });
    await new Promise(r => setTimeout(r, 40));

    report('RUN2 对方回合点 MISS：窗口被消费、攻击标记写入',
      state.pendingSansMiss === null && state.actionUsed.attack === true,
      { pending: state.pendingSansMiss, actionUsed: state.actionUsed });
    report('RUN3 对方回合点 MISS：未受伤（核心 bug 修复）', sans.hp === hpBefore, { before: hpBefore, after: sans.hp });
    report('RUN4 收到 sans_miss_result 成功回执',
      msgs.some(m => m.type === 'sans_miss_result' && m.data && m.data.ok === true), msgs.map(m => m.type));
    report('RUN5 广播 attack_dodged 且原因为 sans_miss',
      msgs.some(m => m.type === 'game_update' && m.data && m.data.event === 'attack_dodged' &&
        m.data.data && m.data.data.reason === 'sans_miss'),
      msgs.filter(m => m.type === 'game_update').map(m => m.data && m.data.event));

    // 非窗口期：仍应被回合门禁拒绝，避免绕过回合制
    msgs.length = 0;
    state.pendingSansMiss = null;
    sans.hp = hpBefore;
    T.handleGameAction(fakeWs, sans, { action: 'use_skill', skillId: 'sans_miss' });
    await new Promise(r => setTimeout(r, 40));
    report('RUN6 非窗口期在对方回合点 MISS 仍被拒绝',
      msgs.some(m => m.type === 'error' && m.data && m.data.message === '不是你的回合') && sans.hp === hpBefore,
      msgs.map(m => m.type + ':' + (m.data && m.data.message || '')));

    L._lobby.rooms.delete(room.id);
  } catch (e) {
    report('RUN0 动态测试执行异常', false, String(e && e.stack || e));
  }
  console.log('\nTOTAL ' + (pass + fail) + ' | PASS ' + pass + ' | FAIL ' + fail);
  process.exit(fail ? 1 : 0);
})();
