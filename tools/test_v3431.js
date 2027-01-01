/* v34.31 专项：开局/抽卡发牌特效 + 普攻特效左上角偏移修复
 * 用法: node tools/test_v3431.js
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

const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const sw = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');
const gm = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const bv = fs.readFileSync(path.join(WWW, 'css', 'battle-v3.css'), 'utf8');
const gradle = fs.readFileSync(path.join(ROOT, 'mobile-app', 'android', 'app', 'build.gradle'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'desktop-app', 'package.json'), 'utf8'));

/* ===== A. 版本串 ===== */
report('A1 版本串 bump v34.31',
  /js\/game\.js\?v=(221|222|223|22[4-9]|2[3-9][0-9])/.test(html) &&
  /css\/battle-v3\.css\?v=5[0-9]/.test(html) &&
  /mc-card-battle-v1\.3\.24(6|7|8|9)|mc-card-battle-v1\.3\.2[5-9][0-9]/.test(sw) &&
  /v(34\.(3[2-9])|1\.0(?:\.\d+)?) · 点击检查更新/.test(html) &&
  /^1\.0(?:\.\d+)?$/.test(pkg.version) &&
  /versionCode (343[0-9]|344[0-9]|3[5-9][0-9]{2}|[1-9][0-9]{2,})\b|versionCode (10[0-9])/.test(gradle) && /versionName "(34\.3[0-9]|1\.0(?:\.\d+)?)"/.test(gradle));

/* ===== B. 开局与抽卡发牌特效 ===== */
report('B1 手牌 uid 差分识别开局整手牌与单张抽卡',
  /var _prevHandUids = \[\];/.test(gm) &&
  /var _dealQueue = _newUids\.filter\(function \(u\) \{ return !_prevSet\[u\]; \}\);/.test(gm) &&
  /_isOpeningDeal = _newUids\.length > 0 && \(_prevHandUids\.length === 0 \|\| _dealQueue\.length === _newUids\.length\)/.test(gm) &&
  /cardEl\.classList\.add\('card-dealing'\)/.test(gm) &&
  /cardEl\.style\.setProperty\('--deal-i', String\(_dealIdx\)\)/.test(gm));

report('B2 发牌闪光与动画结束清理（不干扰 hover/点击）',
  /handArea\.classList\.add\('dealing-flash'\)/.test(gm) &&
  /window\.__lastDealVisual = \{/.test(gm) &&
  /el\.addEventListener\('animationend', done, \{ once: true \}\);/.test(gm) &&
  /el\.classList\.remove\('card-dealing'\)/.test(gm));

report('B3 发牌 CSS 关键帧与牌堆微光',
  /@keyframes cardDealIn \{/.test(bv) &&
  /#game-screen \.hand-area \.card\.card-dealing \{[\s\S]{0,220}animation: cardDealIn \.42s/.test(bv) &&
  /animation-delay: calc\(var\(--deal-i, 0\) \* 62ms\)/.test(bv) &&
  /#game-screen \.hand-area\.dealing-flash \{ overflow: visible; \}/.test(bv) &&
  /@keyframes handDealFlash \{/.test(bv) &&
  /prefers-reduced-motion: reduce/.test(bv));

/* ===== C. 普攻特效左上角偏移修复 ===== */
report('C1 布局失效时清空棋盘 rect 缓存',
  /function invalidateBoardLayout\(\) \{[\s\S]{0,220}clearBoardRectCache\(\);/.test(gm));

report('C2 相机首次同步以当前矩阵为基线',
  /var _fxCamState = null;/.test(gm) &&
  /if \(!_fxCamState\) \{ _fxCamState = cur; return; \}/.test(gm));

report('C3 隐藏/零尺寸棋子不产出 (0,0) 特效',
  /function fxPieceRect\(el\) \{[\s\S]{0,300}getComputedStyle\(el\)\.display === 'none'[\s\S]{0,160}r\.width > 0 && r\.height > 0/.test(gm) &&
  (gm.match(/fxPieceRect\(/g) || []).length >= 8);

report('C4 格子坐标回退按棋盘真实屏幕 rect 换算',
  /function fxCellCenter\(x, y\) \{[\s\S]{0,600}var gr = gb\.getBoundingClientRect\(\);[\s\S]{0,240}gr\.left - bc\.left/.test(gm));

console.log('\n==== v34.31 发牌特效 + 普攻特效坐标修复专项：' + pass + ' PASS / ' + fail + ' FAIL ====');
process.exit(fail ? 1 : 0);
