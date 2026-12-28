// v33.84 版本 bump：19 把 6★武器圆形贴图（PVE 仓库/装备栏/角色卡）、
// 创世之刃·锋芒（普攻命中每层+10%自身攻击，最多5层，持续5大回合）。
// 改动资源：local-server.js(166→167)、pve.js(51→52)、pve.css(36→37)、
// game.js/board.css 未改不 bump；sw(1.3.195→1.3.200)、Android 3383→3384 / 33.83→33.84、
// PC&cloud 33.83.0→33.87.0。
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
  ['js/local-server.js?v=166', 'js/local-server.js?v=168'],
  ['js/pve.js?v=51', 'js/pve.js?v=52'],
  ['css/pve.css?v=36', 'css/pve.css?v=37'],
  ['v33.83 · 点击检查更新', 'v33.87 · 点击检查更新']
];
['mobile-app/www/index.html', 'mobile-app/android/app/src/main/assets/public/index.html',
 'desktop-app/www/index.html', 'cloud/www/index.html', 'public/index.html'].forEach(f => {
  replaceInFile(f, htmlPairs, f === 'mobile-app/www/index.html');
});

replaceInFile('mobile-app/www/sw.js', [['mc-card-battle-v1.3.195', 'mc-card-battle-v1.3.200']], true);
['mobile-app/android/app/src/main/assets/public', 'desktop-app/www', 'cloud/www', 'public'].forEach(d => {
  const src = path.join(ROOT, 'mobile-app/www/sw.js');
  const dst = path.join(ROOT, d, 'sw.js');
  if (fs.existsSync(src) && fs.existsSync(path.dirname(dst))) fs.copyFileSync(src, dst);
});

replaceInFile('desktop-app/package.json', [['"version": "33.83.0"', '"version": "33.87.0"']], true);
replaceInFile('cloud/package.json', [['"version": "33.83.0"', '"version": "33.87.0"']], true);
replaceInFile('tools/build_cloud_bundle.py', [['"version": "33.83.0"', '"version": "33.87.0"']], true);
replaceInFile('mobile-app/android/app/build.gradle', [
  ['versionCode 3383', 'versionCode 3387'],
  ['versionName "33.83"', 'versionName "33.87"']
], true);

// 同步所有测试/验证脚本的版本断言
const pairs = [
  ['mc-card-battle-v1.3.195', 'mc-card-battle-v1.3.200'],
  ['js/local-server.js?v=166', 'js/local-server.js?v=168'],
  ['local-server.js?v=166', 'local-server.js?v=168'],
  ['js/pve.js?v=51', 'js/pve.js?v=52'],
  ['pve.js?v=51', 'pve.js?v=52'],
  ['css/pve.css?v=36', 'css/pve.css?v=37'],
  ['pve.css?v=36', 'pve.css?v=37'],
  ['1\\.3\\.195', '1\\.3\\.196'],
  ['1.3.195', '1.3.200'],
  ['33.83.0', '33.87.0'],
  ['v33.83 · 点击检查更新', 'v33.87 · 点击检查更新'],
  ["idx.includes('v33.83')", "idx.includes('v33.87')"],
  ['versionCode 3383', 'versionCode 3387'],
  ['versionName "33.83"', 'versionName "33.87"']
];
fs.readdirSync(path.join(ROOT, 'tools')).filter(f => f.endsWith('.js')).forEach(f => {
  if (f === 'bump_v3384.js') return;
  replaceInFile(path.join('tools', f), pairs, false);
});
console.log('v33.84 bump done');
