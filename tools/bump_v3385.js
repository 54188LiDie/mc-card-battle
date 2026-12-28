// v33.85 版本 bump：
//  ①史蒂夫战神之刃被溺尸王夺取（steveBladeStolen，退化下界合金剑）
//  ②大量金色粒子飞散 + 夺取中央大字演出
//  ③溺尸王战神之刃形态专属技能组（旋风斩/重劈/电磁/引电）+ 精致特效
//  ④本地账号/多存档槽系统（account.js）
// 改动资源：local-server.js(167→168)、game.js(183→184)、board.css(106→107)、
// battle-v3.css(40→41)、style.css(13→14)、新增 account.js?v=2、
// sw(1.3.196→1.3.200)、Android 3384→3385 / 33.84→33.85、PC&cloud 33.84.0→33.87.0。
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
  ['js/local-server.js?v=167', 'js/local-server.js?v=168'],
  ['js/game.js?v=183', 'js/game.js?v=184'],
  ['css/board.css?v=106', 'css/board.css?v=107'],
  ['css/battle-v3.css?v=40', 'css/battle-v3.css?v=41'],
  ['css/style.css?v=13', 'css/style.css?v=17'],
  ['v33.84 · 点击检查更新', 'v33.87 · 点击检查更新']
];
const wwwFiles = ['mobile-app/www/index.html', 'mobile-app/android/app/src/main/assets/public/index.html',
  'desktop-app/www/index.html', 'cloud/www/index.html', 'public/index.html'];
wwwFiles.forEach(f => replaceInFile(f, htmlPairs, f === 'mobile-app/www/index.html'));

replaceInFile('mobile-app/www/sw.js', [['mc-card-battle-v1.3.196', 'mc-card-battle-v1.3.200']], true);
['mobile-app/android/app/src/main/assets/public', 'desktop-app/www', 'cloud/www', 'public'].forEach(d => {
  const src = path.join(ROOT, 'mobile-app/www/sw.js');
  const dst = path.join(ROOT, d, 'sw.js');
  if (fs.existsSync(src) && fs.existsSync(path.dirname(dst))) fs.copyFileSync(src, dst);
});

replaceInFile('desktop-app/package.json', [['"version": "33.84.0"', '"version": "33.87.0"']], true);
replaceInFile('cloud/package.json', [['"version": "33.84.0"', '"version": "33.87.0"']], true);
replaceInFile('tools/build_cloud_bundle.py', [['"version": "33.84.0"', '"version": "33.87.0"']], true);
replaceInFile('mobile-app/android/app/build.gradle', [
  ['versionCode 3384', 'versionCode 3387'],
  ['versionName "33.84"', 'versionName "33.87"']
], true);

// 同步所有测试/验证脚本的版本断言
const pairs = [
  ['mc-card-battle-v1.3.196', 'mc-card-battle-v1.3.200'],
  ['js/local-server.js?v=167', 'js/local-server.js?v=168'],
  ['local-server.js?v=167', 'local-server.js?v=168'],
  ['js/game.js?v=183', 'js/game.js?v=184'],
  ['game.js?v=183', 'game.js?v=184'],
  ['css/board.css?v=106', 'css/board.css?v=107'],
  ['board.css?v=106', 'board.css?v=107'],
  ['css/battle-v3.css?v=40', 'css/battle-v3.css?v=41'],
  ['battle-v3.css?v=40', 'battle-v3.css?v=41'],
  ['css/style.css?v=13', 'css/style.css?v=17'],
  ['1\\.3\\.196', '1\\.3\\.197'],
  ['1.3.196', '1.3.200'],
  ['33.84.0', '33.87.0'],
  ['v33.84 · 点击检查更新', 'v33.87 · 点击检查更新'],
  ["idx.includes('v33.84')", "idx.includes('v33.87')"],
  ['versionCode 3384', 'versionCode 3387'],
  ['versionName "33.84"', 'versionName "33.87"']
];
fs.readdirSync(path.join(ROOT, 'tools')).filter(f => f.endsWith('.js')).forEach(f => {
  if (f === 'bump_v3385.js') return;
  replaceInFile(path.join('tools', f), pairs, false);
});
console.log('v33.85 bump done');
