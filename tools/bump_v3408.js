// v34.08 版本 bump：极简线条+粒子特效统一模式 / 技能释放减卡顿 /
// SSR 鼻涕弹伤害9+地形元素 / 喷嚏炮每吸收1发+10点固定伤害
// 改动资源：local-server.js?v=181→182、game.js?v=197→198、fx-engine.js?v=7→8、pve.js?v=56→57。
// sw 1.3.220→1.3.221、Android 3407/34.07→3408/34.08、PC&cloud 34.07.0→34.08.0。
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
  ['js/local-server.js?v=181', 'js/local-server.js?v=182'],
  ['js/game.js?v=197', 'js/game.js?v=198'],
  ['js/fx-engine.js?v=7', 'js/fx-engine.js?v=8'],
  ['js/pve.js?v=56', 'js/pve.js?v=57'],
  ['v34.07 · 点击检查更新', 'v34.08 · 点击检查更新']
];
const wwwFiles = ['mobile-app/www/index.html', 'mobile-app/android/app/src/main/assets/public/index.html',
  'desktop-app/www/index.html', 'cloud/www/index.html', 'public/index.html'];
wwwFiles.forEach(f => replaceInFile(f, htmlPairs, f === 'mobile-app/www/index.html'));

replaceInFile('mobile-app/www/sw.js', [['mc-card-battle-v1.3.220', 'mc-card-battle-v1.3.221']], true);
['mobile-app/android/app/src/main/assets/public', 'desktop-app/www', 'cloud/www', 'public'].forEach(d => {
  const src = path.join(ROOT, 'mobile-app/www/sw.js');
  const dst = path.join(ROOT, d, 'sw.js');
  if (fs.existsSync(src) && fs.existsSync(path.dirname(dst))) fs.copyFileSync(src, dst);
});

replaceInFile('desktop-app/package.json', [['"version": "34.07.0"', '"version": "34.08.0"']], true);
replaceInFile('cloud/package.json', [['"version": "34.07.0"', '"version": "34.08.0"']], true);
replaceInFile('tools/build_cloud_bundle.py', [['"version": "34.07.0"', '"version": "34.08.0"']], true);
replaceInFile('mobile-app/android/app/build.gradle', [
  ['versionCode 3407', 'versionCode 3408'],
  ['versionName "34.07"', 'versionName "34.08"']
], true);

const pairs = [
  ['mc-card-battle-v1.3.220', 'mc-card-battle-v1.3.221'],
  ['1.3.220', '1.3.221'],
  ['js/local-server.js?v=181', 'js/local-server.js?v=182'],
  ['local-server.js?v=181', 'local-server.js?v=182'],
  ['js/game.js?v=197', 'js/game.js?v=198'],
  ['game.js?v=197', 'game.js?v=198'],
  ['js/fx-engine.js?v=7', 'js/fx-engine.js?v=8'],
  ['fx-engine.js?v=7', 'fx-engine.js?v=8'],
  ['js/pve.js?v=56', 'js/pve.js?v=57'],
  ['pve.js?v=56', 'pve.js?v=57'],
  ['34.07.0', '34.08.0'],
  ['v34.07 · 点击检查更新', 'v34.08 · 点击检查更新'],
  ['versionCode 3407', 'versionCode 3408'],
  ['versionName "34.07"', 'versionName "34.08"']
];
fs.readdirSync(path.join(ROOT, 'tools')).filter(f => f.endsWith('.js')).forEach(f => {
  if (f.startsWith('bump_') || f.startsWith('_sync_versions_')) return;
  replaceInFile(path.join('tools', f), pairs, false);
});
console.log('v34.08 bump done');
