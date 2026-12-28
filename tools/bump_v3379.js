// v33.79 版本 bump：PVE后期任务说明/特殊地块保护、PVP无极限乱斗(古城)、
// 德鲁伊精灵射手3只可攻击、蝶三核弹满潜DEBUFF/黑洞2回合、蝶二强化普攻攻击力加成+当回合刷CD。
// 改动资源：game.js(178→179)、local-server.js(161→162)、pve.js(48→49)、
// board.css(103→104)、pve.css(34→35)、style.css(12→13)、
// sw(1.3.190→1.3.200)、Android 3378→3379 / 33.78→33.79、PC&cloud 33.78.0→33.87.0。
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
  ['js/game.js?v=178', 'js/game.js?v=184'],
  ['js/local-server.js?v=161', 'js/local-server.js?v=168'],
  ['js/pve.js?v=48', 'js/pve.js?v=52'],
  ['css/board.css?v=103', 'css/board.css?v=107'],
  ['css/pve.css?v=34', 'css/pve.css?v=37'],
  ['css/style.css?v=12', 'css/style.css?v=17'],
  ['v33.78 · 点击检查更新', 'v33.87 · 点击检查更新']
];
['mobile-app/www/index.html', 'mobile-app/android/app/src/main/assets/public/index.html',
 'desktop-app/www/index.html', 'cloud/www/index.html', 'public/index.html'].forEach(f => {
  replaceInFile(f, htmlPairs, f === 'mobile-app/www/index.html');
});

replaceInFile('mobile-app/www/sw.js', [['mc-card-battle-v1.3.190', 'mc-card-battle-v1.3.200']], true);
['mobile-app/android/app/src/main/assets/public', 'desktop-app/www', 'cloud/www', 'public'].forEach(d => {
  const src = path.join(ROOT, 'mobile-app/www/sw.js');
  const dst = path.join(ROOT, d, 'sw.js');
  if (fs.existsSync(src) && fs.existsSync(path.dirname(dst))) fs.copyFileSync(src, dst);
});

replaceInFile('desktop-app/package.json', [['"version": "33.78.0"', '"version": "33.87.0"']], true);
replaceInFile('cloud/package.json', [['"version": "33.78.0"', '"version": "33.87.0"']], true);
replaceInFile('tools/build_cloud_bundle.py', [['"version": "33.78.0"', '"version": "33.87.0"']], true);
replaceInFile('mobile-app/android/app/build.gradle', [
  ['versionCode 3378', 'versionCode 3387'],
  ['versionName "33.78"', 'versionName "33.87"']
], true);

// 同步所有测试/验证脚本的版本断言（长串在前，短串在后）
const pairs = [
  ['mc-card-battle-v1.3.190', 'mc-card-battle-v1.3.200'],
  ['js/game.js?v=178', 'js/game.js?v=184'],
  ['game.js?v=178', 'game.js?v=184'],
  ['js/local-server.js?v=161', 'js/local-server.js?v=168'],
  ['local-server.js?v=161', 'local-server.js?v=168'],
  ['js/pve.js?v=48', 'js/pve.js?v=52'],
  ['pve.js?v=48', 'pve.js?v=52'],
  ['css/board.css?v=103', 'css/board.css?v=107'],
  ['board.css?v=103', 'board.css?v=107'],
  ['css/pve.css?v=34', 'css/pve.css?v=37'],
  ['pve.css?v=34', 'pve.css?v=37'],
  ['css/style.css?v=12', 'css/style.css?v=17'],
  ['style.css?v=12', 'style.css?v=13'],
  ['1\\.3\\.190', '1\\.3\\.191'],
  ['1.3.190', '1.3.200'],
  ['33.78.0', '33.87.0'],
  ['v33.78 · 点击检查更新', 'v33.87 · 点击检查更新'],
  ["idx.includes('v33.78')", "idx.includes('v33.87')"],
  ['versionCode 3378', 'versionCode 3387'],
  ['versionName "33.78"', 'versionName "33.87"']
];
fs.readdirSync(path.join(ROOT, 'tools')).filter(f => f.endsWith('.js')).forEach(f => {
  if (f === 'bump_v3379.js') return;
  replaceInFile(path.join('tools', f), pairs, false);
});
console.log('v33.79 bump done');
