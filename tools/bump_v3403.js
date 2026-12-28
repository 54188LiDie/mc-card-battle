// v34.03 版本 bump：蝶一五雷杀/空明斩机制 + 烈炎普攻燃烧 + 变身禁格挡 + 蛇刃继承加成
//   + PVE 武器条件增伤被动作用于技能伤害（白银/破舰/碎冠）
// 改动资源：local-server.js?v=176→177、game.js?v=194→195。
// sw 1.3.215→1.3.216、Android 3402/34.02→3403/34.03、PC&cloud 34.02.0→34.03.0。
// 不做全局 v34.02→v34.03（避免误伤历史测试源码注释里的 v34.02 说明）。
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
  ['js/local-server.js?v=176', 'js/local-server.js?v=177'],
  ['js/game.js?v=194', 'js/game.js?v=195'],
  ['v34.02 · 点击检查更新', 'v34.03 · 点击检查更新']
];
const wwwFiles = ['mobile-app/www/index.html', 'mobile-app/android/app/src/main/assets/public/index.html',
  'desktop-app/www/index.html', 'cloud/www/index.html', 'public/index.html'];
wwwFiles.forEach(f => replaceInFile(f, htmlPairs, f === 'mobile-app/www/index.html'));

replaceInFile('mobile-app/www/sw.js', [['mc-card-battle-v1.3.215', 'mc-card-battle-v1.3.216']], true);
['mobile-app/android/app/src/main/assets/public', 'desktop-app/www', 'cloud/www', 'public'].forEach(d => {
  const src = path.join(ROOT, 'mobile-app/www/sw.js');
  const dst = path.join(ROOT, d, 'sw.js');
  if (fs.existsSync(src) && fs.existsSync(path.dirname(dst))) fs.copyFileSync(src, dst);
});

replaceInFile('desktop-app/package.json', [['"version": "34.02.0"', '"version": "34.03.0"']], true);
replaceInFile('cloud/package.json', [['"version": "34.02.0"', '"version": "34.03.0"']], true);
replaceInFile('tools/build_cloud_bundle.py', [['"version": "34.02.0"', '"version": "34.03.0"']], true);
replaceInFile('mobile-app/android/app/build.gradle', [
  ['versionCode 3402', 'versionCode 3403'],
  ['versionName "34.02"', 'versionName "34.03"']
], true);

const pairs = [
  ['mc-card-battle-v1.3.215', 'mc-card-battle-v1.3.216'],
  ['1.3.215', '1.3.216'],
  ['js/local-server.js?v=176', 'js/local-server.js?v=177'],
  ['local-server.js?v=176', 'local-server.js?v=177'],
  ['js/game.js?v=194', 'js/game.js?v=195'],
  ['game.js?v=194', 'game.js?v=195'],
  ['34.02.0', '34.03.0'],
  ['v34.02 · 点击检查更新', 'v34.03 · 点击检查更新'],
  ["includes('v34.02')", "includes('v34.03')"],
  ['versionCode 3402', 'versionCode 3403'],
  ['versionName "34.02"', 'versionName "34.03"']
];
fs.readdirSync(path.join(ROOT, 'tools')).filter(f => f.endsWith('.js')).forEach(f => {
  if (f.startsWith('bump_') || f.startsWith('_sync_versions_')) return;
  replaceInFile(path.join('tools', f), pairs, false);
});
console.log('v34.03 bump done');
