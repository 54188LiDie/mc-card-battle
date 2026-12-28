// v33.81 版本 bump：霸体免疫眩晕/冰冻、BOSS 抗连晕、无极限武器合成显示修复与规则更新、
// 商店卡片紧凑化(4列)、河豚乔基础血量 40→65。
// 改动资源：game.js(180→181)、local-server.js(163→164)、
// sw(1.3.192→1.3.200)、Android 3380→3381 / 33.80→33.81、PC&cloud 33.80.0→33.87.0。
// 本轮未改：pve.js(保持 ?v=50)、CSS（board/pve/style 查询串不变）。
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
  ['js/game.js?v=180', 'js/game.js?v=184'],
  ['js/local-server.js?v=163', 'js/local-server.js?v=168'],
  ['v33.80 · 点击检查更新', 'v33.87 · 点击检查更新']
];
['mobile-app/www/index.html', 'mobile-app/android/app/src/main/assets/public/index.html',
 'desktop-app/www/index.html', 'cloud/www/index.html', 'public/index.html'].forEach(f => {
  replaceInFile(f, htmlPairs, f === 'mobile-app/www/index.html');
});

replaceInFile('mobile-app/www/sw.js', [['mc-card-battle-v1.3.192', 'mc-card-battle-v1.3.200']], true);
['mobile-app/android/app/src/main/assets/public', 'desktop-app/www', 'cloud/www', 'public'].forEach(d => {
  const src = path.join(ROOT, 'mobile-app/www/sw.js');
  const dst = path.join(ROOT, d, 'sw.js');
  if (fs.existsSync(src) && fs.existsSync(path.dirname(dst))) fs.copyFileSync(src, dst);
});

replaceInFile('desktop-app/package.json', [['"version": "33.80.0"', '"version": "33.87.0"']], true);
replaceInFile('cloud/package.json', [['"version": "33.80.0"', '"version": "33.87.0"']], true);
replaceInFile('tools/build_cloud_bundle.py', [['"version": "33.80.0"', '"version": "33.87.0"']], true);
replaceInFile('mobile-app/android/app/build.gradle', [
  ['versionCode 3380', 'versionCode 3387'],
  ['versionName "33.80"', 'versionName "33.87"']
], true);

// 同步所有测试/验证脚本的版本断言（pve.js 本轮未改，不替换其查询串）
const pairs = [
  ['mc-card-battle-v1.3.192', 'mc-card-battle-v1.3.200'],
  ['js/game.js?v=180', 'js/game.js?v=184'],
  ['game.js?v=180', 'game.js?v=184'],
  ['js/local-server.js?v=163', 'js/local-server.js?v=168'],
  ['local-server.js?v=163', 'local-server.js?v=168'],
  ['1\\.3\\.192', '1\\.3\\.193'],
  ['1.3.192', '1.3.200'],
  ['33.80.0', '33.87.0'],
  ['v33.80 · 点击检查更新', 'v33.87 · 点击检查更新'],
  ["idx.includes('v33.80')", "idx.includes('v33.87')"],
  ['versionCode 3380', 'versionCode 3387'],
  ['versionName "33.80"', 'versionName "33.87"']
];
fs.readdirSync(path.join(ROOT, 'tools')).filter(f => f.endsWith('.js')).forEach(f => {
  if (f === 'bump_v3381.js') return;
  replaceInFile(path.join('tools', f), pairs, false);
});
console.log('v33.81 bump done');
