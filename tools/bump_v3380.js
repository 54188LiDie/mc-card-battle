// v33.80 版本 bump：新增墨蝶守护6★(永久霸体)、原版6★装备PVE护甲血量+60%、
// 无极限可买全部PVE装备、无极限装备词条真实生效。
// 改动资源：game.js(179→180)、local-server.js(162→163)、pve.js(49→50)、
// sw(1.3.191→1.3.200)、Android 3379→3380 / 33.79→33.80、PC&cloud 33.79.0→33.87.0。
// CSS 本轮未改：board.css?v=107 / pve.css?v=37 / style.css?v=13 保持不变。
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
  ['js/game.js?v=179', 'js/game.js?v=184'],
  ['js/local-server.js?v=162', 'js/local-server.js?v=168'],
  ['js/pve.js?v=49', 'js/pve.js?v=52'],
  ['v33.79 · 点击检查更新', 'v33.87 · 点击检查更新']
];
['mobile-app/www/index.html', 'mobile-app/android/app/src/main/assets/public/index.html',
 'desktop-app/www/index.html', 'cloud/www/index.html', 'public/index.html'].forEach(f => {
  replaceInFile(f, htmlPairs, f === 'mobile-app/www/index.html');
});

replaceInFile('mobile-app/www/sw.js', [['mc-card-battle-v1.3.191', 'mc-card-battle-v1.3.200']], true);
['mobile-app/android/app/src/main/assets/public', 'desktop-app/www', 'cloud/www', 'public'].forEach(d => {
  const src = path.join(ROOT, 'mobile-app/www/sw.js');
  const dst = path.join(ROOT, d, 'sw.js');
  if (fs.existsSync(src) && fs.existsSync(path.dirname(dst))) fs.copyFileSync(src, dst);
});

replaceInFile('desktop-app/package.json', [['"version": "33.79.0"', '"version": "33.87.0"']], true);
replaceInFile('cloud/package.json', [['"version": "33.79.0"', '"version": "33.87.0"']], true);
replaceInFile('tools/build_cloud_bundle.py', [['"version": "33.79.0"', '"version": "33.87.0"']], true);
replaceInFile('mobile-app/android/app/build.gradle', [
  ['versionCode 3379', 'versionCode 3387'],
  ['versionName "33.79"', 'versionName "33.87"']
], true);

// 同步所有测试/验证脚本的版本断言
const pairs = [
  ['mc-card-battle-v1.3.191', 'mc-card-battle-v1.3.200'],
  ['js/game.js?v=179', 'js/game.js?v=184'],
  ['game.js?v=179', 'game.js?v=184'],
  ['js/local-server.js?v=162', 'js/local-server.js?v=168'],
  ['local-server.js?v=162', 'local-server.js?v=168'],
  ['js/pve.js?v=49', 'js/pve.js?v=52'],
  ['pve.js?v=49', 'pve.js?v=52'],
  ['1\\.3\\.191', '1\\.3\\.192'],
  ['1.3.191', '1.3.200'],
  ['33.79.0', '33.87.0'],
  ['v33.79 · 点击检查更新', 'v33.87 · 点击检查更新'],
  ["idx.includes('v33.79')", "idx.includes('v33.87')"],
  ['versionCode 3379', 'versionCode 3387'],
  ['versionName "33.79"', 'versionName "33.87"']
];
fs.readdirSync(path.join(ROOT, 'tools')).filter(f => f.endsWith('.js')).forEach(f => {
  if (f === 'bump_v3380.js') return;
  replaceInFile(path.join('tools', f), pairs, false);
});
console.log('v33.80 bump done');
