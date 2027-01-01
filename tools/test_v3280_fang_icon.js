/**
 * v32.80 专项测试：删除唤魔者「尖牙」本体大图标，仅保留路径小地刺特效
 *
 * 期望：
 *  1) 棋盘上不再出现大牙齿 emoji（原先 .piece.fang-ghost + 🦷，22px + 橙色辉光，会盖住整格）
 *  2) 尖牙召唤物改为隐形锚点，不创建 DOM、不响应点击
 *  3) 尖牙的战斗表现仍在：施法音效 + 施法者物理粒子 + 命中光束
 *  4) 路径小地刺（.spike-fx / .ground-trap-spike）完全保留，含剩余回合角标
 *  5) 服务端小地刺机制不变：5 伤害、3 回合、敌方触发、友军免疫
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');

const results = [];
function report(name, ok, detail) {
  results.push({ name, ok });
  console.log((ok ? 'PASS' : 'FAIL') + ' | ' + name + (detail !== undefined ? ' | ' + JSON.stringify(detail) : ''));
}

const gameSrc = fs.readFileSync(path.join(ROOT, 'mobile-app/www/js/game.js'), 'utf8');
const serverSrc = fs.readFileSync(path.join(ROOT, 'mobile-app/www/js/local-server.js'), 'utf8');
const boardCss = fs.readFileSync(path.join(ROOT, 'mobile-app/www/css/board.css'), 'utf8');
const htmlSrc = fs.readFileSync(path.join(ROOT, 'mobile-app/www/index.html'), 'utf8');
const swSrc = fs.readFileSync(path.join(ROOT, 'mobile-app/www/sw.js'), 'utf8');

/* ==================== S 系列：静态链路 ==================== */
report('S1 版本 bump（local-server v82 / game v93 / board.css v58 / sw 1.3.25x）',
  htmlSrc.includes('local-server.js?v=201') && htmlSrc.includes('js/game.js?v=231') &&
  htmlSrc.includes('board.css?v=124') && swSrc.includes('1.3.260'));

report('S2 尖牙不再创建 DOM：早退并移除旧元素',
  gameSrc.includes("if (s.type === 'fang') {") &&
  gameSrc.includes('summon.remove()') &&
  gameSrc.includes('尖牙不再绘制本体') &&
  gameSrc.includes('尖牙自身改为隐形锚点'));

report('S3 大牙齿图标彻底移除（无 fang-ghost / fang-icon / 🦷 棋子）',
  !gameSrc.includes('fang-ghost') && !gameSrc.includes('fang-icon') &&
  !gameSrc.includes('🦷</div>'));

report('S4 board.css 清理尖牙本体样式与动画，保留小地刺样式',
  !boardCss.includes('.piece.fang-ghost') && !boardCss.includes('@keyframes fangFloat') &&
  !boardCss.includes('@keyframes fangGlow') &&
  boardCss.includes('.ground-trap-spike') && boardCss.includes('.spike-fx') && boardCss.includes('@keyframes spikeRise'));

report('S5 尖牙施法演出保留（slash3 音效 + 施法者物理粒子 + 命中光束）',
  gameSrc.includes("case 'fangs': AudioSystem.play('slash3'); break;") &&
  gameSrc.includes("createParticlesById(d.playerId, 'physical', 12);") &&
  gameSrc.includes("createSkillBeam(d.playerId, t.id, 'damage');"));

report('S6 小地刺渲染保留（spike-left/mid/right + 剩余回合角标）',
  gameSrc.includes('function renderGroundTraps()') &&
  gameSrc.includes('spike-left') && gameSrc.includes('spike-mid') && gameSrc.includes('spike-right') &&
  gameSrc.includes('ground-trap-turns'));

report('S7 技能按钮图标与技能名保留（只删棋盘本体）',
  gameSrc.includes("'fangs': '🦷'") && gameSrc.includes("'fangs': '尖牙'"));

/* ==================== U 系列：运行时 ==================== */
global.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
global.window = global; global.self = global;
eval(serverSrc);
const T = window.LocalGameServer._test;

function mkState() {
  const room = {
    id: 'r-fang', mode: '2v2',
    players: [{ name: '唤魔', characterId: 'evoker' }, { name: '敌', characterId: 'steve' }],
    ready: {}, spectators: []
  };
  const state = T.createGameState(room);
  room.state = state;
  const me = state.players[0], foe = state.players[1];
  me.id = 1; foe.id = 2;
  me.team = 0; foe.team = 1;
  me.position = { x: 2, y: 2 }; foe.position = { x: 5, y: 5 };
  // 地图地形是随机生成的，测试里把用到的格子统一改成可通行平原，避免抽到水/岩浆导致放刺被跳过
  [2, 3, 4, 5].forEach(y => {
    for (let x = 2; x <= 5; x++) {
      if (state.board[y] && state.board[y][x]) {
        state.board[y][x] = Object.assign({}, state.board[y][x], { id: 'plain', name: '平原', passable: true });
      }
    }
  });
  return { room, state, me, foe };
}

// U1 小地刺落点参数：5 伤害 / 3 回合
{
  const { room, state, me } = mkState();
  T.placeSpikeTrap(state, 3, 3, me, room);
  const trap = state.groundTraps['3,3'];
  report('U1 小地刺落点：5 伤害 / 3 回合',
    !!trap && trap.damage === 5 && trap.duration === 3 && trap.ownerId === me.id,
    trap ? { damage: trap.damage, duration: trap.duration } : null);
}

// U2 尖牙前进 3 格 → 留下 3 处小地刺（这正是玩家唯一看得见的轨迹）
{
  const { room, state, me } = mkState();
  T.placeSpikeTrap(state, 3, 2, me, room);
  T.placeSpikeTrap(state, 4, 2, me, room);
  T.placeSpikeTrap(state, 5, 2, me, room);
  const keys = Object.keys(state.groundTraps || {});
  report('U2 尖牙路径三格各留一处小地刺',
    keys.length === 3 && keys.every(k => state.groundTraps[k].duration === 3),
    { traps: keys.length });
}

// U3 敌方进入地刺吃 5 伤；友军免疫
{
  const { room, state, me, foe } = mkState();
  T.placeSpikeTrap(state, 3, 3, me, room);
  const onFoe = T.checkSpikeTrapAt(state, foe, 3, 3);
  const onMe = T.checkSpikeTrapAt(state, me, 3, 3);
  report('U3 地刺对敌方 5 伤、对友军不触发',
    !!onFoe && onFoe.damage === 5 && onMe === null,
    { foe: onFoe && onFoe.damage, ally: onMe });
}

// U4 同格重复放刺只刷新时间，不叠加
{
  const { room, state, me } = mkState();
  T.placeSpikeTrap(state, 4, 4, me, room);
  state.groundTraps['4,4'].duration = 1;
  T.placeSpikeTrap(state, 4, 4, me, room);
  report('U4 同格重复放刺 → 刷新到 3 回合且只有一处',
    Object.keys(state.groundTraps).length === 1 && state.groundTraps['4,4'].duration === 3,
    { traps: Object.keys(state.groundTraps).length, duration: state.groundTraps['4,4'].duration });
}

/* ==================== 汇总 ==================== */
const pass = results.filter(r => r.ok).length;
console.log('\n==== ' + pass + '/' + results.length + ' 通过 ====');
if (pass !== results.length) {
  console.log('FAILED: ' + results.filter(r => !r.ok).map(r => r.name).join(' | '));
  process.exit(1);
}
