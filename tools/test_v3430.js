/* v34.30 专项：水墨破阵视野显示 + 上方 UI 边缘渐变过渡 + 卡牌信息/大招贴最右
 * 用法: node tools/test_v3430.js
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
const bc = fs.readFileSync(path.join(WWW, 'css', 'board.css'), 'utf8');
const bv = fs.readFileSync(path.join(WWW, 'css', 'battle-v3.css'), 'utf8');
const pv = fs.readFileSync(path.join(WWW, 'css', 'pve.css'), 'utf8');
const gradle = fs.readFileSync(path.join(ROOT, 'mobile-app', 'android', 'app', 'build.gradle'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'desktop-app', 'package.json'), 'utf8'));

/* ===== A. 版本串 ===== */
report('A1 版本串 bump v34.30',
  /css\/battle-v3\.css\?v=(49|5[0-9])/.test(html) &&
  /css\/pve\.css\?v=44/.test(html) &&
  /css\/board\.css\?v=1[12][0-9]/.test(html) &&
  /mc-card-battle-v1\.3\.24(4|5|6|7|8|9)|mc-card-battle-v1\.3\.2[5-9][0-9]/.test(sw) &&
  /v(34\.(3[0-9])|1\.0(?:\.\d+)?) · 点击检查更新/.test(html) &&
  /^1\.0(?:\.\d+)?$/.test(pkg.version) &&
  /versionCode (343[0-9]|344[0-9]|3[5-9][0-9]{2}|[1-9][0-9]{2,})\b|versionCode (10[0-9])/.test(gradle) && /versionName "(34\.3[0-9]|1\.0(?:\.\d+)?)"/.test(gradle));

/* ===== B. 水墨破阵视野显示 ===== */
report('B1 水墨地形 filter 不再覆盖 vision-dark',
  /\.inkbreak-board \.board-cell\.vision-dark,[\s\S]{0,320}brightness\(\.44\) contrast\(\.86\) saturate\(\.35\)/.test(bc) &&
  /\.inkbreak-board \.board-cell\.plain\.vision-dark/.test(bc) &&
  /\.inkbreak-board \.board-cell\.forest\.vision-dark/.test(bc) &&
  /\.inkbreak-board \.board-cell\.water\.vision-dark/.test(bc) &&
  /\.inkbreak-board \.board-cell\.mountain\.vision-dark/.test(bc));

report('B2 水墨视野内高亮范围仍有可读亮度',
  /\.inkbreak-board \.board-cell\.vision-dark\.skill-range-danger,[\s\S]{0,260}brightness\(\.7\) contrast\(\.92\)/.test(bc) &&
  /\.inkbreak-board \.board-cell\.vision-dark\.card-range/.test(bc) &&
  /\.inkbreak-board \.board-cell\.vision-dark\.move-range/.test(bc));

report('B3 水墨视野外增加墨色内阴影晕染',
  /\.inkbreak-board \.board-cell\.vision-dark,[\s\S]{0,320}inset 0 0 10px rgba\(18, 18, 24, \.42\)/.test(bc));

/* ===== C. 上方 UI 边缘渐变过渡 ===== */
report('C1 顶栏下缘渐隐羽化带',
  /#game-screen \.battle-top::after \{[\s\S]{0,260}linear-gradient\(to bottom, rgba\(8, 8, 18, \.32\) 0%, rgba\(8, 8, 18, \.12\) 45%, rgba\(8, 8, 18, 0\) 100%\)/.test(bv));

report('C2 顶栏按钮取消像素硬边，改柔和渐变圆角',
  /#game-screen \.battle-top \.mc-btn,[\s\S]{0,260}border: 1px solid rgba\(150, 160, 205, \.38\) !important;/.test(bv) &&
  /linear-gradient\(180deg, rgba\(56, 58, 92, \.84\) 0%, rgba\(28, 30, 52, \.76\) 100%\) !important/.test(bv) &&
  /border-radius: 6px 12px 12px 6px/.test(bv) &&
  /#game-screen \.battle-top-right > \.mc-btn \{ border-radius: 5px; \}/.test(bv));

report('C3 顶栏组件圆角与描边柔化',
  /#game-screen \.battle-top-left \.self-slot \.player-panel \{ border-radius: 12px; \}/.test(bv) &&
  /#game-screen \.battle-top-center \.turn-info \{ border-radius: 999px 6px 6px 999px; \}/.test(bv) &&
  /#game-screen \.battle-top-right > \.weather-banner \{[\s\S]{0,120}border-radius: 5px 999px 999px 5px;/.test(bv));

report('C4 BOSS 血条下缘圆角与柔光过渡',
  /body > \.gos-boss-bar \{[\s\S]{0,200}border-bottom-left-radius: 12px;[\s\S]{0,80}border-bottom-right-radius: 12px;/.test(pv) &&
  /body > \.gos-boss-bar \{[\s\S]{0,200}0 6px 18px rgba\(0, 0, 0, \.34\)/.test(pv));

report('C5 侧栏朝棋盘侧渐隐托底',
  /#game-screen \.battle-left \{[\s\S]{0,180}linear-gradient\(to right, rgba\(8, 8, 18, \.34\) 0%, rgba\(8, 8, 18, \.14\) 70%, rgba\(8, 8, 18, 0\) 100%\)/.test(bv) &&
  /#game-screen \.battle-right \{[\s\S]{0,180}right: max\(2px, env\(safe-area-inset-right, 0px\)\);/.test(bv));

/* ===== D. 卡牌信息与大招靠屏幕最右 ===== */
report('D1 右栏锚定屏幕最右侧',
  /#game-screen \.battle-right \{[\s\S]{0,240}right: max\(2px, env\(safe-area-inset-right, 0px\)\);/.test(bv) &&
  /#game-screen \.card-info-dock \{[\s\S]{0,220}border-radius: 5px 12px 12px 5px;/.test(bv) &&
  /#game-screen \.ult-slot \.skill-btn\.ultimate \{ border-radius: 5px 12px 12px 5px; \}/.test(bv));

console.log('\n==== v34.30 水墨视野 + 上方 UI 边缘过渡 + 右栏贴边专项：' + pass + ' PASS / ' + fail + ' FAIL ====');
process.exit(fail ? 1 : 0);
