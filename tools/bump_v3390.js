// v33.90 版本 bump：PVE BOSS 血条不挡地图 + 每 BOSS 差异化风格 + 角色技能漫画风渐变特效
// 改动资源：board.css?v=107→108、battle-v3.css?v=41→42、pve.css?v=38→39、
//           game.js?v=185→186、pve.js?v=53→54；index.html 版本号 v33.89→v33.90
// sw 1.3.202→1.3.203、Android 3389/33.89→3390/33.90、PC&cloud 33.89.0→33.90.0。
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');

function replaceInFile(rel, pairs, required) {
  const p = path.join(ROOT, rel);
  if (!fs.existsSync(p)) return;
  let s = fs.readFileSync(p, 'utf8');
  pairs.forEach(([a, b]) => {
    if (required && !s.includes(a)) throw new Error(rel + ' missing: ' + a);
    s = s.split(a).join(b);
  });
  fs.writeFileSync(p, s);
}

const htmlPairs = [
  ['css/board.css?v=107', 'css/board.css?v=108'],
  ['css/battle-v3.css?v=41', 'css/battle-v3.css?v=42'],
  ['css/pve.css?v=38', 'css/pve.css?v=39'],
  ['js/game.js?v=185', 'js/game.js?v=186'],
  ['js/pve.js?v=53', 'js/pve.js?v=54'],
  ['v33.89 · 点击检查更新', 'v33.90 · 点击检查更新']
];
const wwwFiles = ['mobile-app/www/index.html', 'mobile-app/android/app/src/main/assets/public/index.html',
  'desktop-app/www/index.html', 'cloud/www/index.html', 'public/index.html'];
wwwFiles.forEach(f => replaceInFile(f, htmlPairs, f === 'mobile-app/www/index.html'));

replaceInFile('mobile-app/www/sw.js', [['mc-card-battle-v1.3.202', 'mc-card-battle-v1.3.203']], true);
['mobile-app/android/app/src/main/assets/public', 'desktop-app/www', 'cloud/www', 'public'].forEach(d => {
  const src = path.join(ROOT, 'mobile-app/www/sw.js');
  const dst = path.join(ROOT, d, 'sw.js');
  if (fs.existsSync(src) && fs.existsSync(path.dirname(dst))) fs.copyFileSync(src, dst);
});

replaceInFile('desktop-app/package.json', [['"version": "33.89.0"', '"version": "33.90.0"']], true);
replaceInFile('cloud/package.json', [['"version": "33.89.0"', '"version": "33.90.0"']], true);
replaceInFile('tools/build_cloud_bundle.py', [['"version": "33.89.0"', '"version": "33.90.0"']], true);
replaceInFile('mobile-app/android/app/build.gradle', [
  ['versionCode 3389', 'versionCode 3390'],
  ['versionName "33.89"', 'versionName "33.90"']
], true);

// 同步历史测试脚本里的版本字面量断言（与既有 bump 脚本一致的全局替换）
const pairs = [
  ['mc-card-battle-v1.3.202', 'mc-card-battle-v1.3.203'],
  ['1.3.202', '1.3.203'],
  ['css/board.css?v=107', 'css/board.css?v=108'],
  ['board.css?v=107', 'board.css?v=108'],
  ['css/battle-v3.css?v=41', 'css/battle-v3.css?v=42'],
  ['battle-v3.css?v=41', 'battle-v3.css?v=42'],
  ['css/pve.css?v=38', 'css/pve.css?v=39'],
  ['pve.css?v=38', 'pve.css?v=39'],
  ['js/game.js?v=185', 'js/game.js?v=186'],
  ['game.js?v=185', 'game.js?v=186'],
  ['js/pve.js?v=53', 'js/pve.js?v=54'],
  ['pve.js?v=53', 'pve.js?v=54'],
  ['33.89.0', '33.90.0'],
  ['v33.89 · 点击检查更新', 'v33.90 · 点击检查更新'],
  ['v33.89', 'v33.90'],
  ["idx.includes('v33.89')", "idx.includes('v33.90')"],
  ['versionCode 3389', 'versionCode 3390'],
  ['versionName "33.89"', 'versionName "33.90"']
];
// 与历史 bump 脚本一致：所有 tools/*.js（含历史专项）的版本串断言随最新 bump 全局替换。
// 注意 .py 验包脚本不会被处理，需手动派生 v33.90 版本（项目已知踩坑点）。
fs.readdirSync(path.join(ROOT, 'tools')).filter(f => f.endsWith('.js')).forEach(f => {
  if (f.startsWith('bump_') || f.startsWith('_sync_versions_')) return;
  replaceInFile(path.join('tools', f), pairs, false);
});
console.log('v33.90 bump done');
