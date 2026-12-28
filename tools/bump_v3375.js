// v33.75 版本 bump：蝶二三技能9伤+强化普攻改选方向剑气波；后期大地图 UI/地块精致化。
// 改动资源：game.js(174→175)、local-server.js(157→158)、board.css(100→101)、sw(1.3.186→1.3.200)、
// Android 3374→3375 / 33.75、PC&cloud 33.74.0→33.87.0。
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
  ['js/game.js?v=174', 'js/game.js?v=184'],
  ['js/local-server.js?v=157', 'js/local-server.js?v=168'],
  ['css/board.css?v=100', 'css/board.css?v=107'],
  ['v33.74 · 点击检查更新', 'v33.87 · 点击检查更新']
];
['mobile-app/www/index.html', 'mobile-app/android/app/src/main/assets/public/index.html',
 'desktop-app/www/index.html', 'cloud/www/index.html', 'public/index.html'].forEach(f => {
  replaceInFile(f, htmlPairs, f === 'mobile-app/www/index.html');
});

replaceInFile('mobile-app/www/sw.js', [['mc-card-battle-v1.3.186', 'mc-card-battle-v1.3.200']], true);
['mobile-app/android/app/src/main/assets/public', 'desktop-app/www', 'cloud/www', 'public'].forEach(d => {
  const src = path.join(ROOT, 'mobile-app/www/sw.js');
  const dst = path.join(ROOT, d, 'sw.js');
  if (fs.existsSync(src) && fs.existsSync(path.dirname(dst))) fs.copyFileSync(src, dst);
});

replaceInFile('desktop-app/package.json', [['"version": "33.74.0"', '"version": "33.87.0"']], true);
replaceInFile('cloud/package.json', [['"version": "33.74.0"', '"version": "33.87.0"']], true);
replaceInFile('tools/build_cloud_bundle.py', [['"version": "33.74.0"', '"version": "33.87.0"']], true);
replaceInFile('mobile-app/android/app/build.gradle', [
  ['versionCode 3374', 'versionCode 3387'],
  ['versionName "33.74"', 'versionName "33.87"']
], true);

// 同步所有测试/验证脚本的版本断言（长串在前，短串在后）
const pairs = [
  ['mc-card-battle-v1.3.186', 'mc-card-battle-v1.3.200'],
  ['js/game.js?v=174', 'js/game.js?v=184'],
  ['game.js?v=174', 'game.js?v=184'],
  ['js/local-server.js?v=157', 'js/local-server.js?v=168'],
  ['local-server.js?v=157', 'local-server.js?v=168'],
  ['css/board.css?v=100', 'css/board.css?v=107'],
  ['board.css?v=100', 'board.css?v=107'],
  ['1\\.3\\.186', '1\\.3\\.187'],
  ['1.3.186', '1.3.200'],
  ['33.74.0', '33.87.0'],
  ['v33.74 · 点击检查更新', 'v33.87 · 点击检查更新'],
  ["idx.includes('v33.74')", "idx.includes('v33.87')"],
  ['versionCode 3374', 'versionCode 3387'],
  ['versionName "33.74"', 'versionName "33.87"']
];
fs.readdirSync(path.join(ROOT, 'tools')).filter(f => f.endsWith('.js')).forEach(f => {
  if (f === 'bump_v3375.js') return;
  replaceInFile(path.join('tools', f), pairs, false);
});
console.log('v33.75 bump done');
