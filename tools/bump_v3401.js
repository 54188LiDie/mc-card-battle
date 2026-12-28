// v34.01 版本 bump：李蝶一号冲锋小回合化 / 武术格挡无CD跨回合 / 形态元素统一 / 点券共用养成入口
// 改动资源：game.js?v=193→194、local-server.js?v=174→175、points.js?v=6→7
// sw 1.3.213→1.3.214、Android 3400/34.00→3401/34.01、PC&cloud 34.01.0。
// 不做全局 v34.00→v34.01（避免误伤历史测试源码注释里的 v34.00 说明）。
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
  ['js/game.js?v=193', 'js/game.js?v=194'],
  ['js/local-server.js?v=174', 'js/local-server.js?v=175'],
  ['js/points.js?v=6', 'js/points.js?v=7'],
  ['v34.00 · 点击检查更新', 'v34.01 · 点击检查更新']
];
const wwwFiles = ['mobile-app/www/index.html', 'mobile-app/android/app/src/main/assets/public/index.html',
  'desktop-app/www/index.html', 'cloud/www/index.html', 'public/index.html'];
wwwFiles.forEach(f => replaceInFile(f, htmlPairs, f === 'mobile-app/www/index.html'));

replaceInFile('mobile-app/www/sw.js', [['mc-card-battle-v1.3.213', 'mc-card-battle-v1.3.214']], true);
['mobile-app/android/app/src/main/assets/public', 'desktop-app/www', 'cloud/www', 'public'].forEach(d => {
  const src = path.join(ROOT, 'mobile-app/www/sw.js');
  const dst = path.join(ROOT, d, 'sw.js');
  if (fs.existsSync(src) && fs.existsSync(path.dirname(dst))) fs.copyFileSync(src, dst);
});

replaceInFile('desktop-app/package.json', [['"version": "34.00.0"', '"version": "34.01.0"']], true);
replaceInFile('cloud/package.json', [['"version": "34.00.0"', '"version": "34.01.0"']], true);
replaceInFile('tools/build_cloud_bundle.py', [['"version": "34.00.0"', '"version": "34.01.0"']], true);
replaceInFile('mobile-app/android/app/build.gradle', [
  ['versionCode 3400', 'versionCode 3401'],
  ['versionName "34.00"', 'versionName "34.01"']
], true);

const pairs = [
  ['mc-card-battle-v1.3.213', 'mc-card-battle-v1.3.214'],
  ['1.3.213', '1.3.214'],
  ['js/game.js?v=193', 'js/game.js?v=194'],
  ['game.js?v=193', 'game.js?v=194'],
  ['js/local-server.js?v=174', 'js/local-server.js?v=175'],
  ['local-server.js?v=174', 'local-server.js?v=175'],
  ['js/points.js?v=6', 'js/points.js?v=7'],
  ['points.js?v=6', 'points.js?v=7'],
  ['34.00.0', '34.01.0'],
  ['v34.00 · 点击检查更新', 'v34.01 · 点击检查更新'],
  ["includes('v34.00')", "includes('v34.01')"],
  ['versionCode 3400', 'versionCode 3401'],
  ['versionName "34.00"', 'versionName "34.01"']
];
fs.readdirSync(path.join(ROOT, 'tools')).filter(f => f.endsWith('.js')).forEach(f => {
  if (f.startsWith('bump_') || f.startsWith('_sync_versions_')) return;
  replaceInFile(path.join('tools', f), pairs, false);
});
console.log('v34.01 bump done');
