// v33.99 版本 bump：修复李蝶一号选形态不变身（前端 useSkill 直接释放分支漏传 mode）
// 仅 game.js 代码改动 → game.js?v=192→193；local-server/points/daily/css 版本串不变。
// sw 1.3.211→1.3.212、Android 3398/33.98→3399/33.99、PC&cloud 33.99.0。
// 不做全局 v33.98→v33.99（避免误伤历史测试源码注释里的 v33.98 说明）。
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
  ['js/game.js?v=192', 'js/game.js?v=193'],
  ['v33.98 · 点击检查更新', 'v33.99 · 点击检查更新']
];
const wwwFiles = ['mobile-app/www/index.html', 'mobile-app/android/app/src/main/assets/public/index.html',
  'desktop-app/www/index.html', 'cloud/www/index.html', 'public/index.html'];
wwwFiles.forEach(f => replaceInFile(f, htmlPairs, f === 'mobile-app/www/index.html'));

replaceInFile('mobile-app/www/sw.js', [['mc-card-battle-v1.3.211', 'mc-card-battle-v1.3.212']], true);
['mobile-app/android/app/src/main/assets/public', 'desktop-app/www', 'cloud/www', 'public'].forEach(d => {
  const src = path.join(ROOT, 'mobile-app/www/sw.js');
  const dst = path.join(ROOT, d, 'sw.js');
  if (fs.existsSync(src) && fs.existsSync(path.dirname(dst))) fs.copyFileSync(src, dst);
});

replaceInFile('desktop-app/package.json', [['"version": "33.98.0"', '"version": "33.99.0"']], true);
replaceInFile('cloud/package.json', [['"version": "33.98.0"', '"version": "33.99.0"']], true);
replaceInFile('tools/build_cloud_bundle.py', [['"version": "33.98.0"', '"version": "33.99.0"']], true);
replaceInFile('mobile-app/android/app/build.gradle', [
  ['versionCode 3398', 'versionCode 3399'],
  ['versionName "33.98"', 'versionName "33.99"']
], true);

const pairs = [
  ['mc-card-battle-v1.3.211', 'mc-card-battle-v1.3.212'],
  ['1.3.211', '1.3.212'],
  ['js/game.js?v=192', 'js/game.js?v=193'],
  ['game.js?v=192', 'game.js?v=193'],
  ['33.98.0', '33.99.0'],
  ['v33.98 · 点击检查更新', 'v33.99 · 点击检查更新'],
  ["includes('v33.98')", "includes('v33.99')"],
  ['versionCode 3398', 'versionCode 3399'],
  ['versionName "33.98"', 'versionName "33.99"']
];
fs.readdirSync(path.join(ROOT, 'tools')).filter(f => f.endsWith('.js')).forEach(f => {
  if (f.startsWith('bump_') || f.startsWith('_sync_versions_')) return;
  replaceInFile(path.join('tools', f), pairs, false);
});
console.log('v33.99 bump done');
