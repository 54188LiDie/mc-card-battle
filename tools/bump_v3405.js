// v34.05 版本 bump：PVE 卡牌伤害翻倍 + PVE 我方角色 10% 概率闪避攻击
// 改动资源：local-server.js?v=178→179（pve.js?v=55、game.js?v=195 未改，保持）。
// sw 1.3.217→1.3.218、Android 3404/34.04→3405/34.05、PC&cloud 34.04.0→34.05.0。
// 不做全局 v34.04→v34.05（避免误伤历史测试源码注释里的 v34.04 说明）。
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
  ['js/local-server.js?v=178', 'js/local-server.js?v=179'],
  ['v34.04 · 点击检查更新', 'v34.05 · 点击检查更新']
];
const wwwFiles = ['mobile-app/www/index.html', 'mobile-app/android/app/src/main/assets/public/index.html',
  'desktop-app/www/index.html', 'cloud/www/index.html', 'public/index.html'];
wwwFiles.forEach(f => replaceInFile(f, htmlPairs, f === 'mobile-app/www/index.html'));

replaceInFile('mobile-app/www/sw.js', [['mc-card-battle-v1.3.217', 'mc-card-battle-v1.3.218']], true);
['mobile-app/android/app/src/main/assets/public', 'desktop-app/www', 'cloud/www', 'public'].forEach(d => {
  const src = path.join(ROOT, 'mobile-app/www/sw.js');
  const dst = path.join(ROOT, d, 'sw.js');
  if (fs.existsSync(src) && fs.existsSync(path.dirname(dst))) fs.copyFileSync(src, dst);
});

replaceInFile('desktop-app/package.json', [['"version": "34.04.0"', '"version": "34.05.0"']], true);
replaceInFile('cloud/package.json', [['"version": "34.04.0"', '"version": "34.05.0"']], true);
replaceInFile('tools/build_cloud_bundle.py', [['"version": "34.04.0"', '"version": "34.05.0"']], true);
replaceInFile('mobile-app/android/app/build.gradle', [
  ['versionCode 3404', 'versionCode 3405'],
  ['versionName "34.04"', 'versionName "34.05"']
], true);

const pairs = [
  ['mc-card-battle-v1.3.217', 'mc-card-battle-v1.3.218'],
  ['1.3.217', '1.3.218'],
  ['js/local-server.js?v=178', 'js/local-server.js?v=179'],
  ['local-server.js?v=178', 'local-server.js?v=179'],
  ['34.04.0', '34.05.0'],
  ['v34.04 · 点击检查更新', 'v34.05 · 点击检查更新'],
  ["includes('v34.04')", "includes('v34.05')"],
  ['versionCode 3404', 'versionCode 3405'],
  ['versionName "34.04"', 'versionName "34.05"']
];
fs.readdirSync(path.join(ROOT, 'tools')).filter(f => f.endsWith('.js')).forEach(f => {
  if (f.startsWith('bump_') || f.startsWith('_sync_versions_')) return;
  replaceInFile(path.join('tools', f), pairs, false);
});
console.log('v34.05 bump done');
