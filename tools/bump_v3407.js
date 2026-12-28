// v34.07 版本 bump：猪灵祭司自愈+PVE大招CD3 / 李蝶四号大招CD3 / 李蝶一号满潜强化 /
// 12件新饰品+四格PVE配置UI / 自动索敌+后加角色技能范围提示
// 改动资源：local-server.js?v=180→181、game.js?v=196→197、pve.js?v=55→56、pve.css?v=39→40。
// sw 1.3.219→1.3.220、Android 3406/34.06→3407/34.07、PC&cloud 34.06.0→34.07.0。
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
  ['js/local-server.js?v=180', 'js/local-server.js?v=181'],
  ['js/game.js?v=196', 'js/game.js?v=197'],
  ['js/pve.js?v=55', 'js/pve.js?v=56'],
  ['css/pve.css?v=39', 'css/pve.css?v=40'],
  ['v34.06 · 点击检查更新', 'v34.07 · 点击检查更新']
];
const wwwFiles = ['mobile-app/www/index.html', 'mobile-app/android/app/src/main/assets/public/index.html',
  'desktop-app/www/index.html', 'cloud/www/index.html', 'public/index.html'];
wwwFiles.forEach(f => replaceInFile(f, htmlPairs, f === 'mobile-app/www/index.html'));

replaceInFile('mobile-app/www/sw.js', [['mc-card-battle-v1.3.219', 'mc-card-battle-v1.3.220']], true);
['mobile-app/android/app/src/main/assets/public', 'desktop-app/www', 'cloud/www', 'public'].forEach(d => {
  const src = path.join(ROOT, 'mobile-app/www/sw.js');
  const dst = path.join(ROOT, d, 'sw.js');
  if (fs.existsSync(src) && fs.existsSync(path.dirname(dst))) fs.copyFileSync(src, dst);
});

replaceInFile('desktop-app/package.json', [['"version": "34.06.0"', '"version": "34.07.0"']], true);
replaceInFile('cloud/package.json', [['"version": "34.06.0"', '"version": "34.07.0"']], true);
replaceInFile('tools/build_cloud_bundle.py', [['"version": "34.06.0"', '"version": "34.07.0"']], true);
replaceInFile('mobile-app/android/app/build.gradle', [
  ['versionCode 3406', 'versionCode 3407'],
  ['versionName "34.06"', 'versionName "34.07"']
], true);

const pairs = [
  ['mc-card-battle-v1.3.219', 'mc-card-battle-v1.3.220'],
  ['1.3.219', '1.3.220'],
  ['js/local-server.js?v=180', 'js/local-server.js?v=181'],
  ['local-server.js?v=180', 'local-server.js?v=181'],
  ['js/game.js?v=196', 'js/game.js?v=197'],
  ['game.js?v=196', 'game.js?v=197'],
  ['js/pve.js?v=55', 'js/pve.js?v=56'],
  ['pve.js?v=55', 'pve.js?v=56'],
  ['css/pve.css?v=39', 'css/pve.css?v=40'],
  ['pve.css?v=39', 'pve.css?v=40'],
  ['34.06.0', '34.07.0'],
  ['v34.06 · 点击检查更新', 'v34.07 · 点击检查更新'],
  ["includes('v34.06')", "includes('v34.07')"],
  ['versionCode 3406', 'versionCode 3407'],
  ['versionName "34.06"', 'versionName "34.07"']
];
fs.readdirSync(path.join(ROOT, 'tools')).filter(f => f.endsWith('.js')).forEach(f => {
  if (f.startsWith('bump_') || f.startsWith('_sync_versions_')) return;
  replaceInFile(path.join('tools', f), pairs, false);
});
console.log('v34.07 bump done');
