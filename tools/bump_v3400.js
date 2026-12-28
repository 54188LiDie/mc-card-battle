// v34.00 版本 bump：引擎基础架构优化——fx-engine 尺寸热路径去 DOM 读（ResizeObserver）
// 仅 fx-engine.js 代码改动 → fx-engine.js?v=6→7；其余资源版本串不变。
// sw 1.3.212→1.3.213、Android 3399/33.99→3400/34.00、PC&cloud 34.00.0。
// 不做全局 v33.99→v34.00（避免误伤历史测试源码注释里的 v33.99 说明）。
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
  ['js/fx-engine.js?v=6', 'js/fx-engine.js?v=7'],
  ['v33.99 · 点击检查更新', 'v34.00 · 点击检查更新']
];
const wwwFiles = ['mobile-app/www/index.html', 'mobile-app/android/app/src/main/assets/public/index.html',
  'desktop-app/www/index.html', 'cloud/www/index.html', 'public/index.html'];
wwwFiles.forEach(f => replaceInFile(f, htmlPairs, f === 'mobile-app/www/index.html'));

replaceInFile('mobile-app/www/sw.js', [['mc-card-battle-v1.3.212', 'mc-card-battle-v1.3.213']], true);
['mobile-app/android/app/src/main/assets/public', 'desktop-app/www', 'cloud/www', 'public'].forEach(d => {
  const src = path.join(ROOT, 'mobile-app/www/sw.js');
  const dst = path.join(ROOT, d, 'sw.js');
  if (fs.existsSync(src) && fs.existsSync(path.dirname(dst))) fs.copyFileSync(src, dst);
});

replaceInFile('desktop-app/package.json', [['"version": "33.99.0"', '"version": "34.00.0"']], true);
replaceInFile('cloud/package.json', [['"version": "33.99.0"', '"version": "34.00.0"']], true);
replaceInFile('tools/build_cloud_bundle.py', [['"version": "33.99.0"', '"version": "34.00.0"']], true);
replaceInFile('mobile-app/android/app/build.gradle', [
  ['versionCode 3399', 'versionCode 3400'],
  ['versionName "33.99"', 'versionName "34.00"']
], true);

const pairs = [
  ['mc-card-battle-v1.3.212', 'mc-card-battle-v1.3.213'],
  ['1.3.212', '1.3.213'],
  ['js/fx-engine.js?v=6', 'js/fx-engine.js?v=7'],
  ['fx-engine.js?v=6', 'fx-engine.js?v=7'],
  ['33.99.0', '34.00.0'],
  ['v33.99 · 点击检查更新', 'v34.00 · 点击检查更新'],
  ["includes('v33.99')", "includes('v34.00')"],
  ['versionCode 3399', 'versionCode 3400'],
  ['versionName "33.99"', 'versionName "34.00"']
];
fs.readdirSync(path.join(ROOT, 'tools')).filter(f => f.endsWith('.js')).forEach(f => {
  if (f.startsWith('bump_') || f.startsWith('_sync_versions_')) return;
  replaceInFile(path.join('tools', f), pairs, false);
});
console.log('v34.00 bump done');
