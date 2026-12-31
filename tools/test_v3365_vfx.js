/* v33.66 专项：仅放大蛇刃大招剑雨；其他角色特效只做细节增强（尺寸不变） */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const WWW = path.join(ROOT, 'mobile-app', 'www');
let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name + '  ' + (detail !== undefined ? JSON.stringify(detail) : '')); }
}

const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const sw = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');
const gj = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const css = fs.readFileSync(path.join(WWW, 'css', 'battle-v3.css'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'desktop-app', 'package.json'), 'utf8'));
const cloudPkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'cloud', 'package.json'), 'utf8'));
const gradle = fs.readFileSync(path.join(ROOT, 'mobile-app', 'android', 'app', 'build.gradle'), 'utf8');

/* ================= 版本 ================= */
report('VER v33.66 bump 全端一致',
  sw.includes('mc-card-battle-v1.3.255') &&
  html.includes('js/game.js?v=227') && html.includes('css/battle-v3.css?v=50') &&
  html.includes('js/audio.js?v=33') && html.includes('js/local-server.js?v=199') &&
  /^1\.0(?:\.\d+)?$/.test(pkg.version) && /^1\.0(?:\.\d+)?$/.test(cloudPkg.version) &&
  /versionCode (343[0-9]|344[0-9]|3[5-9][0-9]{2}|[1-9][0-9]{2,})\b|versionCode (10[0-2])/.test(gradle) && /versionName "(34\.3[0-9]|1\.0(?:\.\d+)?)"/.test(gradle) &&
  /v1\.0(?:\.\d+)? · 点击检查更新/.test(html));

/* ================= 蛇刃大招剑雨放大 ================= */
report('S1 剑刃尺寸 12×34 → 20×56',
  /shEl\('sh-sword-rain', sx, sy, 20, 56/.test(gj));
report('S2 剑身与护手同比加宽',
  /\.sh-sword-rain::before \{[\s\S]{0,220}width: 6px; height: 42px/.test(css) &&
  /\.sh-sword-rain::after \{[\s\S]{0,220}width: 16px; height: 5px/.test(css));
report('S3 下落行程与终点缩放加大且仅用 --fxm',
  /@keyframes shSwordFall[\s\S]{0,400}translate\(calc\(var\(--sh-drift\) \* 1\.5\), 216px\)/.test(css) &&
  /@keyframes shSwordFall[\s\S]{0,400}scale\(calc\(1\.18 \* var\(--fxm\)\)\)/.test(css) &&
  !/@keyframes shSwordFall[\s\S]{0,400}var\(--fxz\)/.test(css));
report('S4 剑雨列距行距与冲击环同步放大',
  /var sx = oc\.x - 119 \+ scol \* 34/.test(gj) &&
  /var sy = oc\.y - 138 \+ srow \* 46/.test(gj) &&
  /shEl\('sh-storm-ring', oc\.x - 130, oc\.y - 130, 260, 260/.test(gj) &&
  /shEl\('sh-hit-core', tt\.x - 28, tt\.y - 28, 56, 56/.test(gj));
report('S5 8列×5行密集剑雨结构保持',
  /for \(var scol = 0; scol < 8; scol\+\+\)/.test(gj) &&
  /for \(var srow = 0; srow < 5; srow\+\+\)/.test(gj));

/* ================= 其他角色：只加细节，不放大尺寸 ================= */
report('D1 新增细节层：施法闪光/大招冲击波/命中外扩环',
  /vfx-cast-flash/.test(gj) && /vfx-ult-shock/.test(gj) && /vfx-hit-halo/.test(gj) &&
  /\.vfx-cast-flash \{/.test(css) && /\.vfx-ult-shock \{/.test(css) && /\.vfx-hit-halo \{/.test(css));
report('D2 细节层节点走 fxTake/parkLater 对象池',
  /var flash = fxTake\(layer\)/.test(gj) && /parkLater\(flash,/.test(gj) &&
  /var shock = fxTake\(layer\)/.test(gj) && /parkLater\(shock,/.test(gj) &&
  /var halo = fxTake\(layer\)/.test(gj) && /parkLater\(halo,/.test(gj));
report('D3 符文阵/光柱/命中十字/技能环尺寸保持原值（未放大）',
  /\.vfx-rune \{[\s\S]{0,200}width: 92px; height: 92px; margin: -46px/.test(css) &&
  /\.vfx-rune\.is-ult \{[\s\S]{0,120}width: 118px; height: 118px/.test(css) &&
  /\.vfx-pillar \{[\s\S]{0,200}width: 30px; height: 130px/.test(css) &&
  /\.vfx-pillar\.is-ult \{[\s\S]{0,120}width: 42px; height: 180px/.test(css) &&
  /\.vfx-hit-cross \{[\s\S]{0,200}width: 96px; height: 96px/.test(css) &&
  /\.vfx-hit-cross\.is-ult \{ width: 128px/.test(css) &&
  /\.vfx-skill-ring \{[\s\S]{0,160}width: 46px; height: 46px/.test(css) &&
  /\.vfx-skill-streak \{[\s\S]{0,160}width: 82px; height: 4px/.test(css));
report('D4 粒子数量保持原值（不增密）',
  /spawnBurstAt\(c0\.x, c0\.y, 'vfx-' \+ kind, isUltimate \? 18 : 9\)/.test(gj) &&
  /spawnBurstAt\(ct\.x, ct\.y, 'vfx-' \+ kind, 7\)/.test(gj));
report('D5 细节层动画仅用 --fxm 缩放',
  !/@keyframes vfxCastFlash[\s\S]{0,300}var\(--fxz\)/.test(css) &&
  !/@keyframes vfxUltShock[\s\S]{0,300}var\(--fxz\)/.test(css) &&
  !/@keyframes vfxHitHalo[\s\S]{0,300}var\(--fxz\)/.test(css) &&
  /vfx-cast-flash, \.vfx-cast-flash\.is-ult, \.vfx-ult-shock,[\s\S]{0,120}animation-duration: \.4s/.test(css));

console.log('\n结果: ' + pass + '/' + (pass + fail));
process.exit(fail ? 1 : 0);
