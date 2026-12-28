// v34.26 版本 bump：视野优化（最小2格/山脉迷雾遮挡）+ 金坷垃饰品与开局形态选择
// local-server.js?v=192→193、game.js?v=215→216、pve.js?v=58→59、style.css?v=26→27
// sw 1.3.239→1.3.240、Android 3425/34.25→3426/34.26、PC&cloud 34.25.0→34.26.0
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
  ['js/local-server.js?v=192', 'js/local-server.js?v=193'],
  ['js/game.js?v=215', 'js/game.js?v=216'],
  ['js/pve.js?v=58', 'js/pve.js?v=59'],
  ['css/style.css?v=26', 'css/style.css?v=27'],
  ['v34.25 · 点击检查更新', 'v34.26 · 点击检查更新']
];
const wwwFiles = ['mobile-app/www/index.html', 'mobile-app/android/app/src/main/assets/public/index.html',
  'desktop-app/www/index.html', 'cloud/www/index.html', 'public/index.html'];
wwwFiles.forEach(f => replaceInFile(f, htmlPairs, f === 'mobile-app/www/index.html'));

replaceInFile('mobile-app/www/sw.js', [['mc-card-battle-v1.3.239', 'mc-card-battle-v1.3.240']], true);
['mobile-app/android/app/src/main/assets/public', 'desktop-app/www', 'cloud/www', 'public'].forEach(d => {
  const src = path.join(ROOT, 'mobile-app/www/sw.js');
  const dst = path.join(ROOT, d, 'sw.js');
  if (fs.existsSync(src) && fs.existsSync(path.dirname(dst))) fs.copyFileSync(src, dst);
});

replaceInFile('desktop-app/package.json', [['"version": "34.25.0"', '"version": "34.26.0"']], true);
replaceInFile('cloud/package.json', [['"version": "34.25.0"', '"version": "34.26.0"']], true);
replaceInFile('tools/build_cloud_bundle.py', [['"version": "34.25.0"', '"version": "34.26.0"']], true);
replaceInFile('mobile-app/android/app/build.gradle', [
  ['versionCode 3425', 'versionCode 3426'],
  ['versionName "34.25"', 'versionName "34.26"']
], true);

// 仅更新 tools/*.js 中的当前版本串（不处理 .py，历史测试断言按需单独放宽）
const pairs = [
  ['mc-card-battle-v1.3.239', 'mc-card-battle-v1.3.240'],
  ['1.3.239', '1.3.240'],
  ['js/local-server.js?v=192', 'js/local-server.js?v=193'],
  ['local-server.js?v=192', 'local-server.js?v=193'],
  ['js/game.js?v=215', 'js/game.js?v=216'],
  ['game.js?v=215', 'game.js?v=216'],
  ['js/pve.js?v=58', 'js/pve.js?v=59'],
  ['pve.js?v=58', 'pve.js?v=59'],
  ['css/style.css?v=26', 'css/style.css?v=27'],
  ['style.css?v=26', 'style.css?v=27'],
  ['v34.25 · 点击检查更新', 'v34.26 · 点击检查更新'],
  ['versionCode 3425', 'versionCode 3426'],
  ['versionName "34.25"', 'versionName "34.26"'],
  ['"version": "34.25.0"', '"version": "34.26.0"'],
  ['34.25.0', '34.26.0']
];
fs.readdirSync(path.join(ROOT, 'tools')).filter(f => f.endsWith('.js')).forEach(f => {
  if (f.startsWith('bump_') || f.startsWith('_sync_versions_')) return;
  replaceInFile(path.join('tools', f), pairs, false);
});
console.log('v34.26 bump done');
