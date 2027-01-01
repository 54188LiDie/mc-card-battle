/**
 * test_v1_0_hpside_vision.js —— v1.0.3 专项测试：左侧状态栏 + 棋子血条居中 + 队友共享视野
 * 运行：node tools/test_v1_0_hpside_vision.js
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const W = p => fs.readFileSync(path.join(ROOT, 'mobile-app', 'www', p), 'utf8');

const gameJs = W('js/game.js');
const boardCss = W('css/board.css');
const indexHtml = W('index.html');
const swJs = W('sw.js');

let pass = 0, fail = 0;
const fails = [];
function ok(cond, label) {
  if (cond) { pass++; console.log('  PASS ' + label); }
  else { fail++; fails.push(label); console.log('  FAIL ' + label); }
}
// 提取 CSS 规则块：从 selector { 开始到配对 }
function cssBlock(css, selectorStart) {
  const i = css.indexOf(selectorStart);
  if (i < 0) return '';
  const open = css.indexOf('{', i);
  let depth = 0, j = open;
  for (; j < css.length; j++) {
    if (css[j] === '{') depth++;
    else if (css[j] === '}') { depth--; if (depth === 0) break; }
  }
  return css.slice(i, j + 1);
}

console.log('== S1 左侧状态栏 CSS ==');
ok(boardCss.includes('#hp-side-panel'), 'S1.1 #hp-side-panel 存在');
ok(boardCss.includes('.hsp-row'), 'S1.2 .hsp-row 样式');
ok(boardCss.includes('.hsp-hp-fill') && boardCss.includes('.hsp-shield-fill'), 'S1.3 血条/护盾填充样式');
ok(boardCss.includes('hspLowPulse'), 'S1.4 低血量脉冲动画');
ok(boardCss.includes('hsp-enemy') && boardCss.includes('hsp-ally') && boardCss.includes('hsp-dead') && boardCss.includes('hsp-turn'), 'S1.5 敌/友/死/回合态样式');
ok(!boardCss.includes('display: none !important; }\n\n/* ============ v1.0.3') || !/\.piece \.piece-hp-bar,\s*\.piece \.piece-shield-bar\s*\{\s*display:\s*none/.test(boardCss), 'S1.6 未隐藏棋子血条（血条保留）');

console.log('== S2 棋子血条居中对齐 ==');
ok(/\.piece-hp-bar\s*\{[^}]*left:\s*50%;[^}]*translateX\(-50%\)/.test(boardCss), 'S2.1 .piece-hp-bar 居中');
ok(/\.vex-hp-bar\s*\{[^}]*left:\s*50%;[^}]*translateX\(-50%\)/.test(boardCss), 'S2.2 .vex-hp-bar 居中');
ok(!boardCss.includes('靠左'), 'S2.3 旧「靠左」注释清除');
ok((boardCss.match(/\.piece-shield-bar\s*\{/g) || []).length >= 2 &&
  !/left:\s*0;\s*\/\*\s*v1\.0\.3/.test(boardCss), 'S2.4 护盾条无靠左遗留');

console.log('== S3 左侧状态栏 JS ==');
ok(gameJs.includes('function renderHpSidePanel()'), 'S3.1 renderHpSidePanel 定义');
ok(gameJs.includes('window.renderHpSidePanel = renderHpSidePanel;'), 'S3.2 window 测试钩子导出');
ok(/scheduleTargetHighlightRefresh\(\);\s*\n\s*\n?\s*\/\/ v1\.0\.3 左侧状态栏[\s\S]{0,120}renderHpSidePanel\(\)/.test(gameJs), 'S3.3 renderPieces 尾部接线');
ok(gameJs.includes("var hspPanel = $('hp-side-panel');"), 'S3.4 resetBattlePresentation 跨局清场');
ok(gameJs.includes(".hsp-row[data-pid=\"'"), 'S3.5 按 pid 增量更新');
ok(gameJs.includes('isPlayerInMyVision(p)'), 'S3.6 视野门禁（隐藏态敌人）');
ok(gameJs.includes('!p.isBoss && !p.inHellDuel'), 'S3.7 BOSS/地狱单挑跳过（BOSS 顶部血条不动）');
ok(gameJs.includes('hsp-dead'), 'S3.8 死亡置灰 class');
ok(gameJs.includes("row.classList.toggle('hsp-turn', p.id === g.currentPlayerId)"), 'S3.9 当前回合高亮');

console.log('== S4 队友共享视野 ==');
ok(gameJs.includes('function visionObservers()'), 'S4.1 visionObservers 定义');
ok(gameJs.includes('function unitVisionRadius(p)'), 'S4.2 unitVisionRadius 定义');
ok(gameJs.includes('window.visionObservers = visionObservers;'), 'S4.3 window 导出');
ok(gameJs.includes('window.unitVisionRadius = unitVisionRadius;'), 'S4.4 unitVisionRadius 导出');
ok(/function isPlayerInMyVision\(p\)[\s\S]*?visionObservers\(\)[\s\S]*?for\s*\(var i = 0[\s\S]*?isVisionBlockedByTerrain\(p\.position\.x, p\.position\.y, o\.position\)/.test(gameJs), 'S4.5 isPlayerInMyVision 多观察点循环');
ok(/function isCellInMyVision\(x, y\)[\s\S]*?visionObservers\(\)[\s\S]*?for\s*\(var i = 0/.test(gameJs), 'S4.6 isCellInMyVision 多观察点循环');
ok(/function isVisionBlockedByTerrain\(x, y, fromPos\)/.test(gameJs), 'S4.7 isVisionBlockedByTerrain 支持指定观察点');
ok(gameJs.includes('p.isBoss || p.inHellDuel || p.isWildMonster'), 'S4.8 BOSS/地狱/野怪不算队友视野');
ok(gameJs.includes('p.alive === false || !p.position || p.fogHidden'), 'S4.9 死亡/迷雾中队友不作为观察点');

console.log('== S5 版本串 ==');
ok(indexHtml.includes('js/game.js?v=230'), 'S5.1 index.html game.js?v=230');
ok(indexHtml.includes('css/board.css?v=123'), 'S5.2 index.html board.css?v=123');
ok(swJs.includes('mc-card-battle-v1.3.258'), 'S5.3 sw 1.3.258');

/* ================= U. 运行时：提取视野段真跑（队友共享视野逻辑） ================= */
const vm = require('vm');
const visionSeg = gameJs.slice(
  gameJs.indexOf('// ============ v34.09 视野机制'),
  gameJs.indexOf('// ============ v34.15 视野外特效过滤')
);
function makeCtx(game) {
  const sandbox = {
    State: { game: game, visionRevealed: {} },
    manhattanDist: (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y),
    feSameTeam: (a, b) => {
      if (!a || !b) return false;
      if (String(a.id) === String(b.id)) return true;
      const m = game.mode;
      if (m === '2v2' || m === '5v5' || m === 'pve' || m === 'village' || m === 'boss') return a.team !== undefined && a.team === b.team;
      return false;
    },
    console
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  return sandbox;
}
function freshGame(mode) {
  return {
    mode: mode, myId: 'me', currentPlayerId: 'me', dayNight: { id: 'noon' },
    board: Array.from({ length: 9 }, () => Array.from({ length: 9 }, () => ({ id: 'grass' }))),
    players: [
      { id: 'me', team: 0, alive: true, position: { x: 0, y: 8 } },
      { id: 'ally', team: 0, alive: true, position: { x: 8, y: 2 } },
      { id: 'foe', team: 1, alive: true, position: { x: 1, y: 7 } },
      { id: 'far_foe', team: 1, alive: true, position: { x: 8, y: 8 } }
    ]
  };
}

console.log('== U1 队友共享视野（PVE/2v2/5v5 同队） ==');
let g = freshGame('pve');
let ctx = makeCtx(g);
vm.runInContext(visionSeg, ctx);
ok(vm.runInContext('isPlayerInMyVision(State.game.players[2])', ctx) === true, 'U1.1 foe 距我 2 → 常规视野可见');
ok(vm.runInContext('isCellInMyVision(8, 8)', ctx) === true, 'U1.2 (8,8) 距我 8 视野外、距队友 6 → 靠队友点亮（共享视野生效）');
ok(vm.runInContext('isPlayerInMyVision(State.game.players[3])', ctx) === true, 'U1.3 far_foe 靠队友视野可见');
ok(vm.runInContext('visionObservers().length', ctx) === 2, 'U1.4 观察点 = 自己 + 1 名存活队友');

console.log('== U2 乱斗无队友共享 ==');
g = freshGame('brawl');
ctx = makeCtx(g);
vm.runInContext(visionSeg, ctx);
ok(vm.runInContext('visionObservers().length', ctx) === 1, 'U2.1 乱斗观察点只有自己');
ok(vm.runInContext('isCellInMyVision(8, 8)', ctx) === false, 'U2.2 (8,8) 距我 8 → 不因任何"队友"点亮');

console.log('== U3 死亡/迷雾队友不作为观察点 ==');
g = freshGame('pve');
g.players[1].alive = false;
ctx = makeCtx(g);
vm.runInContext(visionSeg, ctx);
ok(vm.runInContext('visionObservers().length', ctx) === 1, 'U3.1 死亡队友不算观察点');
ok(vm.runInContext('isCellInMyVision(8, 8)', ctx) === false, 'U3.2 死亡队友视野不再共享');
g = freshGame('pve');
g.players[1].fogHidden = true;
ctx = makeCtx(g);
vm.runInContext(visionSeg, ctx);
ok(vm.runInContext('visionObservers().length', ctx) === 1, 'U3.3 迷雾中队友不算观察点');

console.log('== U4 BOSS/野怪/地狱单挑不算队友 ==');
g = freshGame('pve');
g.players[1].isBoss = true;
ctx = makeCtx(g);
vm.runInContext(visionSeg, ctx);
ok(vm.runInContext('visionObservers().length', ctx) === 1, 'U4.1 isBoss 队友不算观察点');
g = freshGame('pve');
g.players[1].isWildMonster = true;
ctx = makeCtx(g);
vm.runInContext(visionSeg, ctx);
ok(vm.runInContext('visionObservers().length', ctx) === 1, 'U4.2 野怪不算观察点');
g = freshGame('pve');
g.players[1].inHellDuel = true;
ctx = makeCtx(g);
vm.runInContext(visionSeg, ctx);
ok(vm.runInContext('visionObservers().length', ctx) === 1, 'U4.3 地狱单挑队友不算观察点');

console.log('== U5 地形遮挡按观察点独立计算 ==');
// 山 A board[8][7]：紧邻目标 (8,8) → 挡我 (0,8)→(8,8) 的横向射线
// 山 B board[7][8]：紧邻目标 (8,8) → 挡队友 (8,2)→(8,8) 的纵向射线
g = freshGame('pve');
g.board[8][7] = { id: 'mountain' };
g.board[7][8] = { id: 'mountain' };
ctx = makeCtx(g);
vm.runInContext(visionSeg, ctx);
ok(vm.runInContext('isCellInMyVision(8, 8)', ctx) === false, 'U5.1 双方射线都被山脉遮挡 → (8,8) 不点亮');
ok(vm.runInContext('isVisionBlockedByTerrain(8, 8)', ctx) === true, 'U5.2 遮挡以自己为观察者生效');
ok(vm.runInContext('isVisionBlockedByTerrain(8, 8, State.game.players[1].position)', ctx) === true, 'U5.3 遮挡以队友为观察者也生效');
ok(vm.runInContext('isVisionBlockedByTerrain(4, 4, State.game.players[1].position)', ctx) === false, 'U5.4 无山路径不误判遮挡');

console.log('== U6 迷雾半径下限 ==');
g = freshGame('pve');
g.dayNight = { id: 'midnight' };
g.players[0].fogHidden = true;
ctx = makeCtx(g);
vm.runInContext(visionSeg, ctx);
ok(vm.runInContext('unitVisionRadius(State.game.players[0])', ctx) === 2, 'U6.1 midnight + 迷雾 → 半径下限 2');
ok(vm.runInContext('myVisionRadius()', ctx) === 2, 'U6.2 myVisionRadius 同口径');
g.dayNight = { id: 'noon' };
ok(vm.runInContext('unitVisionRadius(State.game.players[0])', ctx) === 5, 'U6.3 noon + 迷雾 → 6-1=5');

console.log('== U7 已点亮格（State.visionRevealed）兜底 ==');
g = freshGame('brawl');
ctx = makeCtx(g);
vm.runInContext(visionSeg, ctx);
vm.runInContext('revealVisionAround(8, 8, 1)', ctx);
ok(vm.runInContext('isCellInMyVision(8, 8)', ctx) === true, 'U7.1 已点亮格绕过视野半径');

console.log('\n==== 结果: ' + pass + ' PASS / ' + fail + ' FAIL ====');
if (fail > 0) { console.log('失败项:\n - ' + fails.join('\n - ')); process.exit(1); }
