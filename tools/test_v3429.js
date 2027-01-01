/* v34.29 专项：局内 UI 边缘嵌合、无重叠 + BOSS 血条不遮挡结束回合
 * 用法: node tools/test_v3429.js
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
const pv = fs.readFileSync(path.join(WWW, 'css', 'pve.css'), 'utf8');
const gradle = fs.readFileSync(path.join(ROOT, 'mobile-app', 'android', 'app', 'build.gradle'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'desktop-app', 'package.json'), 'utf8'));

/* ===== A. 版本串 ===== */
report('A1 版本串 bump v34.29+',
  /js\/game\.js\?v=(219|220|221|222|223|22[4-9]|2[3-9][0-9])/.test(html) &&
  /css\/battle-v3\.css\?v=(4[89]|5[0-9])/.test(html) &&
  /css\/pve\.css\?v=(42|43|44|4[5-9])/.test(html) &&
  /mc-card-battle-v1\.3\.24(3|4|5|6|7|8|9)|mc-card-battle-v1\.3\.2[5-9][0-9]/.test(sw) &&
  /v(34\.(29|3[0-9])|1\.0(?:\.\d+)?) · 点击检查更新/.test(html) &&
  /^1\.0(?:\.\d+)?$/.test(pkg.version) &&
  /versionCode (343[0-9]|344[0-9]|3[5-9][0-9]{2}|[1-9][0-9]{2,})\b|versionCode (10[0-9])/.test(gradle) && /versionName "(34\.3[0-9]|1\.0(?:\.\d+)?)"/.test(gradle));

/* ===== B. BOSS 血条不遮挡结束回合 ===== */
report('B1 BOSS 血条下移到顶栏下缘、保留原断言锚点',
  /body > \.gos-boss-bar \{[\s\S]{0,200}top: var\(--hud-top-h, 62px\)/.test(pv) &&
  /\.gos-boss-bar\s*\{[\s\S]{0,600}top:\s*calc\(3px/.test(pv) &&
  /border-top-left-radius: 0;[\s\S]{0,80}border-top: none;/.test(pv));

report('B2 getChromeDims 计入 BOSS 血条与操作提示高度',
  /var bossBarEl = \$\('gos-boss-bar'\);/.test(gm) &&
  /topH: topH,\s*\n\s*th: topH \+ bossBarH,/.test(gm) &&
  /var hintEl = \$\('action-hint'\);/.test(gm) &&
  /bh: \(botEl \? botEl\.getBoundingClientRect\(\)\.height : 0\) \+ hintH,/.test(gm));

report('B3 暴露 --hud-top-h / --boss-h 并在 BOSS 血条变化后重排',
  /documentElement\.style\.setProperty\('--hud-top-h', pureTopH\)/.test(gm) &&
  /documentElement\.style\.setProperty\('--boss-h', bossH\)/.test(gm) &&
  /window\.__syncBossLayout = function \(\) \{ invalidateBoardLayout\(\); syncUltSlotSafeArea\(\); scheduleUIRender\(\); \};/.test(gm) &&
  (gm.match(/window\.PVE\.syncBossBar\(State\.game\.players\)/g) || []).length >= 2);

/* ===== C. 左右栏贴棋盘边缘嵌合 ===== */
report('C1 renderBoard 写入棋盘实际宽度 --board-w',
  /setProperty\('--board-w', (_boardW|\(bCols \* \(cellSize \+ 1\) - 1\)) \+ 'px'\)/.test(gm));

report('C2 各视口左右栏宽度变量与贴边定位',
  /#game-screen \.battle-left \{[\s\S]{0,120}--dock-l: min\(126px, 15vw\)/.test(bv) &&
  /#game-screen \.battle-right \{[\s\S]{0,120}--dock-r: min\(138px, 16vw\)/.test(bv) &&
  bv.includes('--dock-l: min(136px, 16vw)') && bv.includes('--dock-r: min(122px, 15vw)') &&
  bv.includes('--dock-l: min(200px, 16vw)') && bv.includes('--dock-r: min(210px, 17vw)') &&
  bv.includes('--dock-l: min(84px, 20vw)') && bv.includes('--dock-r: min(92px, 22vw)') &&
  /#game-screen \.battle-left \{[\s\S]{0,300}left: max\(2px, calc\(50% - var\(--board-w, 480px\) \/ 2 - var\(--dock-l, 126px\)\)\)/.test(bv) &&
  /#game-screen \.battle-right \{[\s\S]{0,300}right: max\(2px, calc\(50% - var\(--board-w, 480px\) \/ 2 - var\(--dock-r, 138px\)\)\)/.test(bv));

report('C3 侧栏朝棋盘侧边缘拉直（消除剥离感）',
  /#game-screen \.battle-left \.player-panel \{ border-top-right-radius: 0; border-bottom-right-radius: 0; border-right: none; \}/.test(bv) &&
  /#game-screen \.card-info-dock \{ border-top-left-radius: 0; border-bottom-left-radius: 0; border-right: none; border-bottom: none; \}/.test(bv));

/* ===== D. 顶栏/底栏内部边缘嵌合 ===== */
report('D1 顶栏相邻组件贴合（时间+血条、回合+结束回合、功能键+天气）',
  /#game-screen \.battle-top \{ gap: 0; \}/.test(bv) &&
  /#game-screen \.battle-top-left \.self-slot \.player-panel \+ \.player-panel \{[\s\S]{0,180}margin-top: -1px;/.test(bv) &&
  /#game-screen \.battle-top-center \.turn-info \{ border-radius: 999px 0 0 999px; padding-right: 0; \}/.test(bv) &&
  /#game-screen \.battle-top-center \.turn-info #end-turn-btn \{ border-radius: 0 8px 8px 0; margin-left: 8px; \}/.test(bv) &&
  /#game-screen \.battle-top-right \{ gap: 0; \}/.test(bv));

report('D2 底栏三段连体 + 操作提示贴手牌上沿不压棋盘',
  /#game-screen \.battle-bottom \{ gap: 0; padding-left: 6px; padding-right: 6px; \}/.test(bv) &&
  /#game-screen \.action-hint \{ margin-bottom: 0; border-radius: 10px 10px 0 0; \}/.test(bv) &&
  /#game-screen \.action-buttons \{ gap: 0; \}/.test(bv) &&
  /#game-screen \.hand-area \{ border-radius: 0; margin: 0 -1px; \}/.test(bv) &&
  /#game-screen \.battle-bottom-right \{ gap: 0; \}/.test(bv));

/* ===== E. 竖屏旋转提示不重叠 ===== */
report('E1 竖屏提示改顶栏/BOSS 血条下方小胶囊',
  /#game-screen #rotate-hint \{[\s\S]{0,220}inset: auto;[\s\S]{0,220}top: calc\(var\(--hud-top-h, 90px\) \+ var\(--boss-h, 0px\) \+ 4px\)/.test(bv) &&
  /#game-screen #rotate-hint \.rotate-sub \{ display: none; \}/.test(bv));

console.log('\n==== v34.29 局内 UI 边缘嵌合 + BOSS 血条避让专项：' + pass + ' PASS / ' + fail + ' FAIL ====');
process.exit(fail ? 1 : 0);
