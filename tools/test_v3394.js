/* v33.95 专项：
 * ①李蝶三号反物质核弹——自定义引爆时间(2~5)、伤害随时间增长、冷却=引爆+2、能量每层+20%
 * ②PVE 大招享受全部增伤（state.__ultAmpActive / opts.ultAmp 忽略 noPveAmp）
 * ③村民国王【王国】大招范围 5→8 格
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

const ls = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8');
const gj = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');

/* ===== 静态接线 ===== */
report('S1 核弹自定义引爆常量/函数落地',
  ls.includes('var LD3_NUKE_FUSE_MIN = 2;') && ls.includes('var LD3_NUKE_FUSE_MAX = 5;') &&
  ls.includes('function ld3NukeBaseDamage(fuse)') && ls.includes('LD3_NUKE_DMG_PER_TURN = 0.3'));
report('S2 核弹释放读 mode 并设置 fuse/动态CD',
  ls.includes("? data.mode : LD3_NUKE_TURNS") && ls.includes('fuse: nuFuse, turnsLeft: nuFuse') &&
  ls.includes('cd = player._nukeFuse + 2;'));
report('S3 前端核弹引爆回合弹窗+mode透传',
  gj.includes('function showNukeFuseModal()') && gj.includes("skillId === 'antimatter_nuke' && !(State.pendingUltMode") &&
  gj.includes('nuke-fuse-'));
report('S4 PVE大招增伤接线（__ultAmpActive / ultAmp）',
  ls.includes('if (isUltimate) state.__ultAmpActive = true;') &&
  ls.includes('!(state && state.__ultAmpActive) && !opts.ultAmp') &&
  ls.includes('damageOpts: { noPveAmp: true, ultAmp: true }'));
report('S5 王国范围常量8格+广播+AI',
  ls.includes('var KINGDOM_RADIUS = 8;') &&
  ls.includes('radius: KINGDOM_RADIUS') &&
  ls.includes('manhattanDistance(king.position, p.position) > KINGDOM_RADIUS') &&
  ls.includes('if (nearestDist <= KINGDOM_RADIUS)'));

/* ===== 运行时 ===== */
global.window = global; global.self = global;
global.localStorage = { getItem: () => null, setItem: () => {}, remove: () => {} };
global.document = {
  getElementById: () => null, querySelector: () => null, querySelectorAll: () => [],
  createElement: () => ({ style: {}, classList: { add() {}, remove() {}, contains: () => false }, addEventListener() {}, appendChild() {}, remove() {}, querySelector: () => null, setAttribute() {} }),
  addEventListener() {}, body: { classList: { add() {}, remove() {}, contains: () => false }, appendChild() {} }
};
eval(ls);
const T = window.LocalGameServer && window.LocalGameServer._test;

function plainBoard(state) {
  for (let y = 0; y < state.board.length; y++) {
    for (let x = 0; x < state.board[y].length; x++) {
      state.board[y][x] = { id: 'plain', name: '平原', passable: true, x, y };
    }
  }
}

/* --- ①核弹伤害随时间增长 --- */
if (T && typeof T.ld3NukeBaseDamage === 'function') {
  const d2 = T.ld3NukeBaseDamage(2), d3 = T.ld3NukeBaseDamage(3), d4 = T.ld3NukeBaseDamage(4), d5 = T.ld3NukeBaseDamage(5);
  report('R1 核弹基础伤害随引爆回合增长（28/40/52/64）',
    d2 === 28 && d3 === 40 && d4 === 52 && d5 === 64, { d2, d3, d4, d5 });
  report('R2 越界引爆回合钳制到2~5',
    T.ld3NukeBaseDamage(1) === 28 && T.ld3NukeBaseDamage(9) === 64);
} else {
  report('R1 核弹测试钩子不可用', false, { hasT: !!T });
}

/* --- 核弹释放：fuse 与动态CD --- */
if (T && typeof T.handleUseSkill === 'function' && T.CHARACTER_DEFINITIONS.lidie3) {
  const def = T.CHARACTER_DEFINITIONS.lidie3;
  const me = { id: 'me', name: '蝶三', characterId: 'lidie3', character: def, alive: true, team: 0,
    hp: 50, maxHp: 50, attack: 3, armor: 2, position: { x: 1, y: 1 }, skillCooldowns: {}, effects: [],
    isAI: false, level: 1, hand: [], deck: [], discardPile: [], damageDealt: 0 };
  const board = Array.from({ length: 8 }, () => Array.from({ length: 8 }, () => ({ passable: true })));
  const st = { started: true, board, players: [me], summons: [], log: [], turn: 1, turnProgress: 1,
    currentPlayerIndex: 0, currentPlayerId: 'me', actionUsed: {}, pendingSansMiss: null, ld3Fields: [] };
  const room = { id: 'r94', players: [me], state: st };
  me.ws = { send: () => {} };
  T.handleUseSkill(room, me, { skillId: 'antimatter_nuke', targetX: 4, targetY: 1, mode: 5 });
  const f = st.ld3Fields.find(x => x.kind === 'nuke');
  report('R3 核弹释放按 mode=5 设置 fuse/turnsLeft',
    !!f && f.fuse === 5 && f.turnsLeft === 5, { fuse: f && f.fuse, turnsLeft: f && f.turnsLeft });
  report('R4 核弹冷却=引爆回合+2（mode=5 → CD7）',
    me.skillCooldowns.antimatter_nuke === 7, { cd: me.skillCooldowns.antimatter_nuke });
}

/* --- ③王国范围8格 --- */
if (T && T.KINGDOM_RADIUS === 8 && typeof T.kingdomTrigger === 'function') {
  const kingDef = T.CHARACTER_DEFINITIONS.villager_king;
  const mk = (id, x, y, team) => ({ id, name: id, characterId: 'villager_king', character: kingDef, alive: true,
    team, hp: 60, maxHp: 60, position: { x, y }, effects: [], damageDealt: 0, isAI: team === 1 });
  const king = mk('king', 3, 3, 0);
  const near = mk('near', 8, 3, 1);   // 曼哈顿距离5（旧范围 edge）
  const far = mk('far', 9, 3, 1);     // 曼哈顿距离6（旧范围外、新范围内）
  const ally = mk('ally', 7, 3, 0);   // 友军距离4，应回血
  const board = Array.from({ length: 12 }, () => Array.from({ length: 12 }, () => ({ passable: true })));
  const st = { started: true, mode: 'pve', board, players: [king, near, far, ally], summons: [], log: [], turn: 1,
    turnProgress: 1, currentPlayerIndex: 0, currentPlayerId: 'king', actionUsed: {} };
  const room = { id: 'r94k', players: st.players, state: st };
  near.hp = 60; far.hp = 60; ally.hp = 50;
  T.kingdomTrigger(room, st, king);
  report('R5 王国光波命中6格敌人（旧5格范围外）', far.hp < 60, { farHp: far.hp });
  report('R6 王国光波为范围内友军回血', ally.hp > 50, { allyHp: ally.hp });
} else {
  report('R5 王国测试钩子不可用', false, { radius: T && T.KINGDOM_RADIUS });
}

console.log('TOTAL ' + (pass + fail) + ' | PASS ' + pass + ' | FAIL ' + fail);
process.exit(fail ? 1 : 0);
