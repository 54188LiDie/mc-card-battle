/* v34.09 专项测试：视野机制（纯显示层，全模式生效）
 *  - 视野半径随时段：正午6格 → 午夜2格，越接近午夜越小，最低2格（v34.26 调整）
 *  - 观察者在迷雾中额外 -1，最低2格
 *  - 视野外的其他玩家（队友+敌人）棋子与信息面板不显示；自己始终可见
 * 用法: node tools/test_v3409.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const WWW = path.join(ROOT, 'mobile-app', 'www');
let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name + (detail !== undefined ? ' | ' + JSON.stringify(detail) : '')); }
}

const gm = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const css = fs.readFileSync(path.join(WWW, 'css', 'style.css'), 'utf8');
const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');

/* ===================== A. 视野半径映射表（静态） ===================== */
report('A1 视野半径映射表存在且为正午6/午夜2',
  /var VISION_RADIUS_BY_PHASE = \{/.test(gm) &&
  /morning: 4, forenoon: 5, noon: 6, afternoon: 5/.test(gm) &&
  /dusk: 4, ziye: 3, midnight: 2, dawn: 3/.test(gm));
report('A2 visionRadiusForPhase 存在，未知时段回退6避免误隐藏',
  /function visionRadiusForPhase\(phaseId\)/.test(gm) &&
  /return \(typeof r === 'number'\) \? r : 6/.test(gm));
report('A3 myVisionRadius 存在且在迷雾中 -1、最低2（v1.0.3 重构为 unitVisionRadius）',
  /function myVisionRadius\(\)/.test(gm) &&
  /function unitVisionRadius\(p\)/.test(gm) &&
  /if \(p && p\.fogHidden\) base = base - 1/.test(gm) &&
  /return Math\.max\(2, base\)/.test(gm) &&
  /return unitVisionRadius\(me\)/.test(gm));
report('A4 isPlayerInMyVision 存在：自己可见、数据不全保守显示、按曼哈顿距离判定（v1.0.3 多观察点）',
  /function isPlayerInMyVision\(p\)/.test(gm) &&
  /if \(p\.id === g\.myId\) return true/.test(gm) &&
  /var obsList = visionObservers\(\)/.test(gm) &&
  /if \(!obsList\.length\) return true/.test(gm) &&
  /manhattanDist\(o\.position, p\.position\) <= unitVisionRadius\(o\)/.test(gm));
report('A5 视野逻辑暴露到 window 供测试/复用',
  /window\.VISION_RADIUS_BY_PHASE = VISION_RADIUS_BY_PHASE/.test(gm) &&
  /window\.visionRadiusForPhase = visionRadiusForPhase/.test(gm) &&
  /window\.myVisionRadius = myVisionRadius/.test(gm) &&
  /window\.isPlayerInMyVision = isPlayerInMyVision/.test(gm));

/* ===================== B. 渲染层接入（静态） ===================== */
report('B1 renderPieces 计算 _myVision 并按视野隐藏棋子',
  /const _myVision = myVisionRadius\(\)/.test(gm) &&
  /const visionHidden = !isPlayerInMyVision\(p\)/.test(gm) &&
  /const visionClass = visionHidden \? 'vision-hidden' : ''/.test(gm));
report('B2 棋子 className 拼接含 visionClass',
  /\$\{visionClass\} \$\{lightMarked\}/.test(gm));
report('B3 renderPlayers 计算视野隐藏并 toggle panel class',
  /const visionHidden = !isPlayerInMyVision\(p\)/.test(gm) &&
  /panel\.classList\.toggle\('vision-hidden', visionHidden\)/.test(gm));
report('B4 CSS 隐藏规则覆盖棋子与信息面板（display:none !important）',
  /\.piece\.vision-hidden, \.player-panel\.vision-hidden \{ display: none !important; \}/.test(css));

/* ===================== C. 五端资源串（静态，标记版本基线） ===================== */
report('C1 game.js 已 bump 到 ?v=200',
  /js\/game\.js\?v=2[0-9][0-9]/.test(html));

/* ===================== D. 运行时验证（提取视野核心函数块） ===================== */
(function () {
  const m = gm.match(/\/\/ ============ v34\.09 视野机制[\s\S]*?window\.isPlayerInMyVision = isPlayerInMyVision;/);
  report('D0 成功提取视野核心函数块', !!m);
  if (!m) return;

  const prevWindow = global.window;
  const prevState = global.State;
  const prevDist = global.manhattanDist;
  const prevSame = global.feSameTeam;
  global.window = global.window || {};
  global.manhattanDist = function (a, b) { return Math.abs(a.x - b.x) + Math.abs(a.y - b.y); };
  // v1.0.3 队友共享视野：视野块新增 feSameTeam 依赖
  global.feSameTeam = function (a, b) { if (!a || !b) return false; if (String(a.id) === String(b.id)) return true; return a.team !== undefined && a.team === b.team; };
  // 在测试作用域内 eval 函数块，导出到 window（此处 window 即 global.window）
  try { eval(m[0]); } catch (e) { report('D0b eval 视野函数块无异常', false, String(e)); }

  const VR = global.window.visionRadiusForPhase;
  const MVR = global.window.myVisionRadius;
  const PIPV = global.window.isPlayerInMyVision;
  const TBL = global.window.VISION_RADIUS_BY_PHASE;

  report('D1 映射表各时段数值正确',
    TBL && TBL.morning === 4 && TBL.forenoon === 5 && TBL.noon === 6 &&
    TBL.afternoon === 5 && TBL.dusk === 4 && TBL.ziye === 3 &&
    TBL.midnight === 2 && TBL.dawn === 3, TBL);

  report('D2 visionRadiusForPhase 正午6/午夜2/未知回退6',
    VR && VR('noon') === 6 && VR('midnight') === 2 && VR('__unknown__') === 6);

  // 越接近午夜视野越小：从正午沿两方向递减到午夜，最低2
  const chainA = ['noon', 'afternoon', 'dusk', 'ziye', 'midnight'].map(x => VR(x));
  const chainB = ['noon', 'forenoon', 'morning', 'dawn', 'midnight'].map(x => VR(x));
  function strictlyDecreasing(a) { for (let i = 1; i < a.length; i++) if (a[i] >= a[i - 1]) return false; return true; }
  report('D3 越接近午夜视野越小（两条路径严格递减）',
    strictlyDecreasing(chainA) && strictlyDecreasing(chainB) &&
    chainA[chainA.length - 1] === 2 && chainB[chainB.length - 1] === 2,
    { chainA, chainB });

  allMinimumTwo();
  function allMinimumTwo() {
    const vals = Object.keys(TBL).map(k => VR(k));
    report('D4 所有时段视野半径最低为2（含午夜=2）',
      vals.every(v => v >= 2) && Math.min.apply(null, vals) === 2, vals);
  }

  // 运行时：myVisionRadius 迷雾减一
  global.State = {
    game: {
      myId: 'me',
      dayNight: { id: 'noon' },
      players: [{ id: 'me', team: 0, position: { x: 4, y: 4 }, fogHidden: false }]
    }
  };
  report('D5 正午非迷雾视野=6',
    MVR() === 6, MVR());
  global.State.game.players[0].fogHidden = true;
  report('D6 正午迷雾中视野=5（额外-1）',
    MVR() === 5, MVR());
  global.State.game.dayNight.id = 'midnight';
  report('D7 午夜迷雾中视野=2（最低2，不再减）',
    MVR() === 2, MVR());

  // 运行时：isPlayerInMyVision
  global.State = {
    game: {
      myId: 'me',
      dayNight: { id: 'noon' }, // 视野=6
      players: [
        { id: 'me', team: 0, position: { x: 4, y: 4 }, fogHidden: false },
        { id: 'ally', team: 0, position: { x: 7, y: 4 }, fogHidden: false }, // 距离3
        { id: 'far', team: 1, position: { x: 0, y: 0 }, fogHidden: false }   // 距离8
      ]
    }
  };
  const me = global.State.game.players[0];
  const ally = global.State.game.players[1];
  const far = global.State.game.players[2];
  report('D8 自己始终可见', PIPV(me) === true);
  report('D9 视野内队友可见（距离3 ≤ 6）', PIPV(ally) === true);
  report('D10 视野外敌人隐藏（距离8 > 6）——队友敌人同规则', PIPV(far) === false);

  // 视野收紧到午夜=2：队友自身是观察点 → 队友位置仍可见（v1.0.3 共享视野）
  global.State.game.dayNight.id = 'midnight';
  report('D11 午夜视野=2时队友位置仍可见（队友自身为观察点）', PIPV(ally) === true);
  report('D11b 午夜视野=2时远处敌人仍隐藏（所有观察点都看不到）', PIPV(far) === false);

  // 数据不全保守显示
  report('D12 数据不全（无position）时保守显示避免误隐藏',
    PIPV({ id: 'x' }) === true);

  global.window = prevWindow;
  global.State = prevState;
  global.manhattanDist = prevDist;
  global.feSameTeam = prevSame;
})();

console.log('\n========== 结果汇总 ==========');
console.log((fail === 0 ? 'PASS' : 'FAIL') + ' ' + pass + '/' + (pass + fail));
if (fail) process.exit(1);
