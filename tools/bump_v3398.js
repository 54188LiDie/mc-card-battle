// v33.98 版本 bump：修复 PVP 选李蝶一号开局报 "state is not defined"（startGame 裸 state）
// 仅 local-server.js 代码改动 → local-server.js?v=173→174；game/points/daily/css 版本串不变。
// sw 1.3.210→1.3.211、Android 3397/33.97→3398/33.98、PC&cloud 33.97.0→33.98.0。
// 注意：不做全局 v33.97→v33.98（会误伤历史测试源码注释里的 v33.97 说明），仅精确替换版本断言模式。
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
  ['js/local-server.js?v=173', 'js/local-server.js?v=174'],
  ['v33.97 · 点击检查更新', 'v33.98 · 点击检查更新']
];
const wwwFiles = ['mobile-app/www/index.html', 'mobile-app/android/app/src/main/assets/public/index.html',
  'desktop-app/www/index.html', 'cloud/www/index.html', 'public/index.html'];
wwwFiles.forEach(f => replaceInFile(f, htmlPairs, f === 'mobile-app/www/index.html'));

replaceInFile('mobile-app/www/sw.js', [['mc-card-battle-v1.3.210', 'mc-card-battle-v1.3.211']], true);
['mobile-app/android/app/src/main/assets/public', 'desktop-app/www', 'cloud/www', 'public'].forEach(d => {
  const src = path.join(ROOT, 'mobile-app/www/sw.js');
  const dst = path.join(ROOT, d, 'sw.js');
  if (fs.existsSync(src) && fs.existsSync(path.dirname(dst))) fs.copyFileSync(src, dst);
});

replaceInFile('desktop-app/package.json', [['"version": "33.97.0"', '"version": "33.98.0"']], true);
replaceInFile('cloud/package.json', [['"version": "33.97.0"', '"version": "33.98.0"']], true);
replaceInFile('tools/build_cloud_bundle.py', [['"version": "33.97.0"', '"version": "33.98.0"']], true);
replaceInFile('mobile-app/android/app/build.gradle', [
  ['versionCode 3397', 'versionCode 3398'],
  ['versionName "33.97"', 'versionName "33.98"']
], true);

const pairs = [
  ['mc-card-battle-v1.3.210', 'mc-card-battle-v1.3.211'],
  ['1.3.210', '1.3.211'],
  ['js/local-server.js?v=173', 'js/local-server.js?v=174'],
  ['local-server.js?v=173', 'local-server.js?v=174'],
  ['33.97.0', '33.98.0'],
  ['v33.97 · 点击检查更新', 'v33.98 · 点击检查更新'],
  ["includes('v33.97')", "includes('v33.98')"],
  ['versionCode 3397', 'versionCode 3398'],
  ['versionName "33.97"', 'versionName "33.98"']
];
fs.readdirSync(path.join(ROOT, 'tools')).filter(f => f.endsWith('.js')).forEach(f => {
  if (f.startsWith('bump_') || f.startsWith('_sync_versions_')) return;
  replaceInFile(path.join('tools', f), pairs, false);
});
console.log('v33.98 bump done');
