// v33.89 版本 bump：卡牌玩法优化（伤害/护盾/治疗随角色属性成长）+ 法师卡牌+30% + PVP兑换码按钮
// 本版仅改动 local-server.js（?v=168→169）；style/pve/board/game/pve/points 资源串不变。
// sw 1.3.201→1.3.202、Android 3388/33.88→3389/33.89、PC&cloud 33.88.0→33.89.0。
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
  ['js/local-server.js?v=168', 'js/local-server.js?v=169'],
  ['v33.88 · 点击检查更新', 'v33.89 · 点击检查更新']
];
const wwwFiles = ['mobile-app/www/index.html', 'mobile-app/android/app/src/main/assets/public/index.html',
  'desktop-app/www/index.html', 'cloud/www/index.html', 'public/index.html'];
wwwFiles.forEach(f => replaceInFile(f, htmlPairs, f === 'mobile-app/www/index.html'));

replaceInFile('mobile-app/www/sw.js', [['mc-card-battle-v1.3.201', 'mc-card-battle-v1.3.202']], true);
['mobile-app/android/app/src/main/assets/public', 'desktop-app/www', 'cloud/www', 'public'].forEach(d => {
  const src = path.join(ROOT, 'mobile-app/www/sw.js');
  const dst = path.join(ROOT, d, 'sw.js');
  if (fs.existsSync(src) && fs.existsSync(path.dirname(dst))) fs.copyFileSync(src, dst);
});

replaceInFile('desktop-app/package.json', [['"version": "33.88.0"', '"version": "33.89.0"']], true);
replaceInFile('cloud/package.json', [['"version": "33.88.0"', '"version": "33.89.0"']], true);
replaceInFile('tools/build_cloud_bundle.py', [['"version": "33.88.0"', '"version": "33.89.0"']], true);
replaceInFile('mobile-app/android/app/build.gradle', [
  ['versionCode 3388', 'versionCode 3389'],
  ['versionName "33.88"', 'versionName "33.89"']
], true);

const pairs = [
  ['mc-card-battle-v1.3.201', 'mc-card-battle-v1.3.202'],
  ['1.3.201', '1.3.202'],
  ['js/local-server.js?v=168', 'js/local-server.js?v=169'],
  ['local-server.js?v=168', 'local-server.js?v=169'],
  ['33.88.0', '33.89.0'],
  ['v33.88 · 点击检查更新', 'v33.89 · 点击检查更新'],
  ['v33.88', 'v33.89'],
  ["idx.includes('v33.88')", "idx.includes('v33.89')"],
  ['versionCode 3388', 'versionCode 3389'],
  ['versionName "33.88"', 'versionName "33.89"']
];
fs.readdirSync(path.join(ROOT, 'tools')).filter(f => f.endsWith('.js')).forEach(f => {
  if (f.startsWith('bump_') || f.startsWith('_sync_versions_')) return;
  replaceInFile(path.join('tools', f), pairs, false);
});
console.log('v33.89 bump done');
