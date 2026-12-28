// v33.77 版本 bump：铁壁提督关炮台机制（靠近玩家/2格占领/每回合炮击/耐久可击毁）
// + 地图块方方正正 + 大地图框架优化（格子缓存）。
// 改动资源：game.js(176→177)、local-server.js(159→160)、board.css(101→102)、
// sw(1.3.188→1.3.200)、Android 3376→3377 / 33.77、PC&cloud 33.76.0→33.87.0。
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
  ['js/game.js?v=176', 'js/game.js?v=184'],
  ['js/local-server.js?v=159', 'js/local-server.js?v=168'],
  ['css/board.css?v=101', 'css/board.css?v=107'],
  ['v33.76 · 点击检查更新', 'v33.87 · 点击检查更新']
];
['mobile-app/www/index.html', 'mobile-app/android/app/src/main/assets/public/index.html',
 'desktop-app/www/index.html', 'cloud/www/index.html', 'public/index.html'].forEach(f => {
  replaceInFile(f, htmlPairs, f === 'mobile-app/www/index.html');
});

replaceInFile('mobile-app/www/sw.js', [['mc-card-battle-v1.3.188', 'mc-card-battle-v1.3.200']], true);
['mobile-app/android/app/src/main/assets/public', 'desktop-app/www', 'cloud/www', 'public'].forEach(d => {
  const src = path.join(ROOT, 'mobile-app/www/sw.js');
  const dst = path.join(ROOT, d, 'sw.js');
  if (fs.existsSync(src) && fs.existsSync(path.dirname(dst))) fs.copyFileSync(src, dst);
});

replaceInFile('desktop-app/package.json', [['"version": "33.76.0"', '"version": "33.87.0"']], true);
replaceInFile('cloud/package.json', [['"version": "33.76.0"', '"version": "33.87.0"']], true);
replaceInFile('tools/build_cloud_bundle.py', [['"version": "33.76.0"', '"version": "33.87.0"']], true);
replaceInFile('mobile-app/android/app/build.gradle', [
  ['versionCode 3376', 'versionCode 3387'],
  ['versionName "33.76"', 'versionName "33.87"']
], true);

// 同步所有测试/验证脚本的版本断言（长串在前，短串在后）
const pairs = [
  ['mc-card-battle-v1.3.188', 'mc-card-battle-v1.3.200'],
  ['js/game.js?v=176', 'js/game.js?v=184'],
  ['game.js?v=176', 'game.js?v=184'],
  ['js/local-server.js?v=159', 'js/local-server.js?v=168'],
  ['local-server.js?v=159', 'local-server.js?v=168'],
  ['css/board.css?v=101', 'css/board.css?v=107'],
  ['board.css?v=101', 'board.css?v=107'],
  ['1\\.3\\.188', '1\\.3\\.189'],
  ['1.3.188', '1.3.200'],
  ['33.76.0', '33.87.0'],
  ['v33.76 · 点击检查更新', 'v33.87 · 点击检查更新'],
  ["idx.includes('v33.76')", "idx.includes('v33.87')"],
  ['versionCode 3376', 'versionCode 3387'],
  ['versionName "33.76"', 'versionName "33.87"']
];
fs.readdirSync(path.join(ROOT, 'tools')).filter(f => f.endsWith('.js')).forEach(f => {
  if (f === 'bump_v3377.js') return;
  replaceInFile(path.join('tools', f), pairs, false);
});
console.log('v33.77 bump done');
