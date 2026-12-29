/**
 * v33.30 专项测试：
 *  1) Chara 红刀/白刀标记在被标记敌方角色头顶持续显示（层数可见、随棋子移动、消耗后消失）
 *  2) 大招演出不再导致技能特效偏移：推近改瞬间切镜、震屏改抖遮罩层、取消回中动画、同步 --fxz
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

const gameSrc = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8').replace(/\r\n/g, '\n').replace(/\r\n/g, '\n');
const srvSrc = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8').replace(/\r\n/g, '\n').replace(/\r\n/g, '\n');
const bcss = fs.readFileSync(path.join(WWW, 'css', 'board.css'), 'utf8');
const v3css = fs.readFileSync(path.join(WWW, 'css', 'battle-v3.css'), 'utf8');
const idxSrc = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const swSrc = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8').replace(/\r\n/g, '\n');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'desktop-app', 'package.json'), 'utf8'));

/* ================= 版本 ================= */
report('VER SW v1.3.249', swSrc.includes('mc-card-battle-v1.3.249'));
report('VER local-server.js?v=195', idxSrc.includes('js/local-server.js?v=195'));
report('VER js/game.js?v=224', idxSrc.includes('js/game.js?v=224'));
report('VER board.css?v=118', idxSrc.includes('css/board.css?v=118'));
report('VER battle-v3.css?v=50', idxSrc.includes('css/battle-v3.css?v=50'));
report('VER PC 1.0.0', /^(1\.0\.0|1\.0(\.0)?)$/.test(pkg.version));

/* ================= 需求1：标记头顶特效 ================= */
report('M1 服务端广播红白刀标记字段',
  srvSrc.includes('charaRedMarks: gp.charaRedMarks || 0') &&
  srvSrc.includes('charaWhiteMarks: gp.charaWhiteMarks || 0'));

report('M2 前端 charaBladeMarkHtml 生成函数（红白 chip + 层数）',
  gameSrc.includes('function charaBladeMarkHtml(red, white)') &&
  gameSrc.includes('class="chara-blade-chip red"') &&
  gameSrc.includes('class="chara-blade-chip white"') &&
  gameSrc.includes('<b>\' + red + \'</b>') && gameSrc.includes('<b>\' + white + \'</b>'));

report('M3 棋子渲染模板插入头顶标记（随棋子移动）',
  gameSrc.includes("p.charaRedMarks || 0) > 0 || (p.charaWhiteMarks || 0) > 0") &&
  gameSrc.includes('charaBladeMarkHtml(p.charaRedMarks, p.charaWhiteMarks)'));

report('M4 增量同步：层数变化刷新 + 0层移除',
  gameSrc.includes("var cm = el.querySelector('.piece-chara-marks')") &&
  gameSrc.includes('Number(cm.dataset.red) !== wr') &&
  gameSrc.includes('Number(cm.dataset.white) !== ww') &&
  gameSrc.includes('} else if (cm) {\n        cm.remove();'));

report('M5 头顶标记 CSS：绝对定位在棋子上方 + 硬边多边形 + 层数发光',
  bcss.includes('.piece-chara-marks {') &&
  bcss.includes('top: -30px') &&
  bcss.includes('.chara-blade-chip .blade-shard') &&
  // v33.32 菱形标记改为剑型，历史断言兼容新旧两种硬边写法
  (bcss.includes('clip-path: polygon(50% 0, 100% 50%, 50% 100%, 0 50%)') ||
   bcss.includes('clip-path: polygon(50% 0, 62% 14%, 62% 56%, 100% 68%')) &&
  bcss.includes('@keyframes cbShardPulse') &&
  bcss.includes('.piece-chara-marks[data-red="5"]'));

/* ================= 需求3：标记不叠层 + 被动消耗刀光 ================= */
report('K1 标记不叠层（重复附加恒为1）',
  srvSrc.includes('target[key] = 1; // v33.30 不叠层') &&
  !srvSrc.includes('Math.min(5, (target[key] || 0) + (n || 1))'));

report('K2 被动消耗整枚刀光（清零）',
  srvSrc.includes('target[key] = 0; // v33.30 被动消耗'));

report('K3 六处被动触发均调用 consumeMark',
  (srvSrc.match(/charaConsumeMark\(/g) || []).length >= 7); // 6调用 + 定义

report('K4 UI 层数徽记改为单枚刀光（无叠层提示）',
  gameSrc.includes("title=\"红刀标记 ×' + red + '\"") &&
  bcss.includes('@keyframes cbShardPulse'));

/* ================= 需求2：大招演出不偏移 ================= */
report('U1 大招切镜改为瞬间（animate=false），无 0.45s transform 动画',
  gameSrc.includes('centerCameraOnPiece(el, Math.max(1.25, z0 * 1.15), false)') &&
  !gameSrc.includes('centerCameraOnPiece(el, Math.max(1.3, z0 * 1.25), true)'));

report('U2 切镜后清棋盘坐标缓存 + 同步特效缩放',
  gameSrc.includes('clearBoardRectCache();') &&
  gameSrc.includes('syncFxScaleToZoom();'));

report('U3 取消回中动画（不再二次动画化棋盘 transform）',
  !gameSrc.includes('centerCameraOnPiece(mine, 1, true);') &&
  gameSrc.includes('镜头保持推近位置直到玩家手动缩放/拖动'));

report('U4 震屏演出期间改抖遮罩层，不碰 board-wrapper',
  gameSrc.includes('if (State._ultCamActive) {') &&
  gameSrc.includes('shakeUltCinematic(intensity);') &&
  gameSrc.includes('function shakeUltCinematic(intensity)') &&
  gameSrc.includes("cine.classList.add(intensity === 'heavy' ? 'cine-shake-heavy' : 'cine-shake')"));

report('U5 演出状态标记 _ultCamActive 置位/复位',
  gameSrc.includes('State._ultCamActive = true;') &&
  gameSrc.includes('State._ultCamActive = false;'));

report('U6 syncFxScaleToZoom 同步 --fxz / root --fxz / FX.setScale',
  gameSrc.includes('function syncFxScaleToZoom()') &&
  gameSrc.includes("bc.style.setProperty('--fxz', fz)") &&
  gameSrc.includes("document.documentElement.style.setProperty('--fxz', fz)") &&
  gameSrc.includes('window.FX.setScale(State.zoomLevel || 1)'));

report('U7 暗幕演出 CSS：光晕脉冲 + 遮罩层抖动动画',
  v3css.includes('#ult-cinematic.ult-cine-flash .ult-cine-vignette') &&
  v3css.includes('@keyframes ultCineFlash') &&
  v3css.includes('#ult-cinematic.cine-shake-heavy') &&
  v3css.includes('@keyframes ultCineShakeHeavy'));

report('U8 旧逐帧覆写棋盘 transform 的震屏仅在非大招期执行',
  gameSrc.includes("board.style.transform = 'translate(' + (px + off[0]) + 'px,' + (py + off[1]) + 'px) scale(' + z + ')'"));

console.log('\n========== v33.30 标记头顶+大招演出 专项: ' + pass + ' PASS / ' + fail + ' FAIL ==========');
process.exit(fail > 0 ? 1 : 0);
