// v33.82 版本 bump：溺尸王三叉戟狂欢升级(自伤25%+CD2+战神之刃形态)、
// 史蒂夫大招(减全技能CD1+连招18伤吃增伤)、唤魔者不死图腾中央金字+绿粒子、
// 香蕉猫PVE普攻加成修复、局内外文字UI优化。
// 改动资源：game.js(181→182)、local-server.js(164→165)、board.css(104→105)、
// battle-preload.js(无查询串)、sw(1.3.193→1.3.200)、Android 3381→3382 / 33.81→33.82、PC&cloud 33.81.0→33.87.0。
// 本轮未改查询串：pve.js(保持 ?v=50)、pve.css(?v=35)、style.css(?v=13)、battle-v3.css(?v=40)。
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
  ['js/game.js?v=181', 'js/game.js?v=184'],
  ['js/local-server.js?v=164', 'js/local-server.js?v=168'],
  ['css/board.css?v=104', 'css/board.css?v=107'],
  ['v33.81 · 点击检查更新', 'v33.87 · 点击检查更新']
];
['mobile-app/www/index.html', 'mobile-app/android/app/src/main/assets/public/index.html',
 'desktop-app/www/index.html', 'cloud/www/index.html', 'public/index.html'].forEach(f => {
  replaceInFile(f, htmlPairs, f === 'mobile-app/www/index.html');
});

replaceInFile('mobile-app/www/sw.js', [['mc-card-battle-v1.3.193', 'mc-card-battle-v1.3.200']], true);
['mobile-app/android/app/src/main/assets/public', 'desktop-app/www', 'cloud/www', 'public'].forEach(d => {
  const src = path.join(ROOT, 'mobile-app/www/sw.js');
  const dst = path.join(ROOT, d, 'sw.js');
  if (fs.existsSync(src) && fs.existsSync(path.dirname(dst))) fs.copyFileSync(src, dst);
});

replaceInFile('desktop-app/package.json', [['"version": "33.81.0"', '"version": "33.87.0"']], true);
replaceInFile('cloud/package.json', [['"version": "33.81.0"', '"version": "33.87.0"']], true);
replaceInFile('tools/build_cloud_bundle.py', [['"version": "33.81.0"', '"version": "33.87.0"']], true);
replaceInFile('mobile-app/android/app/build.gradle', [
  ['versionCode 3381', 'versionCode 3387'],
  ['versionName "33.81"', 'versionName "33.87"']
], true);

// 同步所有测试/验证脚本的版本断言
const pairs = [
  ['mc-card-battle-v1.3.193', 'mc-card-battle-v1.3.200'],
  ['js/game.js?v=181', 'js/game.js?v=184'],
  ['game.js?v=181', 'game.js?v=184'],
  ['js/local-server.js?v=164', 'js/local-server.js?v=168'],
  ['local-server.js?v=164', 'local-server.js?v=168'],
  ['css/board.css?v=104', 'css/board.css?v=107'],
  ['board.css?v=104', 'board.css?v=107'],
  ['1\\.3\\.193', '1\\.3\\.194'],
  ['1.3.193', '1.3.200'],
  ['33.81.0', '33.87.0'],
  ['v33.81 · 点击检查更新', 'v33.87 · 点击检查更新'],
  ["idx.includes('v33.81')", "idx.includes('v33.87')"],
  ['versionCode 3381', 'versionCode 3387'],
  ['versionName "33.81"', 'versionName "33.87"']
];
fs.readdirSync(path.join(ROOT, 'tools')).filter(f => f.endsWith('.js')).forEach(f => {
  if (f === 'bump_v3382.js') return;
  replaceInFile(path.join('tools', f), pairs, false);
});
console.log('v33.82 bump done');
