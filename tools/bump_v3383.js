// v33.83 版本 bump：SSR 喷嚏炮完整特效（蓄力旋涡/吸收护盾/方向巨炮光束/命中爆发）、
// PVE 位置天赋系统（4 个上场位各自独立加点，绑定位置不绑定角色）。
// 改动资源：game.js(182→183)、local-server.js(165→166)、board.css(105→106)、
// pve.js(50→51)、pve.css(35→36)、sw(1.3.194→1.3.200)、Android 3382→3383 / 33.82→33.83、
// PC&cloud 33.82.0→33.87.0。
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
  ['js/game.js?v=182', 'js/game.js?v=184'],
  ['js/local-server.js?v=165', 'js/local-server.js?v=168'],
  ['css/board.css?v=105', 'css/board.css?v=107'],
  ['js/pve.js?v=50', 'js/pve.js?v=52'],
  ['css/pve.css?v=35', 'css/pve.css?v=37'],
  ['v33.82 · 点击检查更新', 'v33.87 · 点击检查更新']
];
['mobile-app/www/index.html', 'mobile-app/android/app/src/main/assets/public/index.html',
 'desktop-app/www/index.html', 'cloud/www/index.html', 'public/index.html'].forEach(f => {
  replaceInFile(f, htmlPairs, f === 'mobile-app/www/index.html');
});

replaceInFile('mobile-app/www/sw.js', [['mc-card-battle-v1.3.194', 'mc-card-battle-v1.3.200']], true);
['mobile-app/android/app/src/main/assets/public', 'desktop-app/www', 'cloud/www', 'public'].forEach(d => {
  const src = path.join(ROOT, 'mobile-app/www/sw.js');
  const dst = path.join(ROOT, d, 'sw.js');
  if (fs.existsSync(src) && fs.existsSync(path.dirname(dst))) fs.copyFileSync(src, dst);
});

replaceInFile('desktop-app/package.json', [['"version": "33.82.0"', '"version": "33.87.0"']], true);
replaceInFile('cloud/package.json', [['"version": "33.82.0"', '"version": "33.87.0"']], true);
replaceInFile('tools/build_cloud_bundle.py', [['"version": "33.82.0"', '"version": "33.87.0"']], true);
replaceInFile('mobile-app/android/app/build.gradle', [
  ['versionCode 3382', 'versionCode 3387'],
  ['versionName "33.82"', 'versionName "33.87"']
], true);

// 同步所有测试/验证脚本的版本断言
const pairs = [
  ['mc-card-battle-v1.3.194', 'mc-card-battle-v1.3.200'],
  ['js/game.js?v=182', 'js/game.js?v=184'],
  ['game.js?v=182', 'game.js?v=184'],
  ['js/local-server.js?v=165', 'js/local-server.js?v=168'],
  ['local-server.js?v=165', 'local-server.js?v=168'],
  ['css/board.css?v=105', 'css/board.css?v=107'],
  ['board.css?v=105', 'board.css?v=107'],
  ['js/pve.js?v=50', 'js/pve.js?v=52'],
  ['pve.js?v=50', 'pve.js?v=52'],
  ['css/pve.css?v=35', 'css/pve.css?v=37'],
  ['pve.css?v=35', 'pve.css?v=37'],
  ['1\\.3\\.194', '1\\.3\\.195'],
  ['1.3.194', '1.3.200'],
  ['33.82.0', '33.87.0'],
  ['v33.82 · 点击检查更新', 'v33.87 · 点击检查更新'],
  ["idx.includes('v33.82')", "idx.includes('v33.87')"],
  ['versionCode 3382', 'versionCode 3387'],
  ['versionName "33.82"', 'versionName "33.87"']
];
fs.readdirSync(path.join(ROOT, 'tools')).filter(f => f.endsWith('.js')).forEach(f => {
  if (f === 'bump_v3383.js') return;
  replaceInFile(path.join('tools', f), pairs, false);
});
console.log('v33.83 bump done');
