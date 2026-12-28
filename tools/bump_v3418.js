// v34.18 版本 bump：新角色「时间行者」+ 香蕉猫大招 CD4
// board.css?v=113→114、local-server.js?v=187→188、game.js?v=209→210、sw 1.3.230→1.3.231、
// Android 3417/34.17→3418/34.18、PC&cloud 34.17.0→34.18.0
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
  ['css/board.css?v=113', 'css/board.css?v=114'],
  ['js/local-server.js?v=187', 'js/local-server.js?v=188'],
  ['js/game.js?v=209', 'js/game.js?v=210'],
  ['v34.17 · 点击检查更新', 'v34.18 · 点击检查更新']
];
const wwwFiles = ['mobile-app/www/index.html', 'mobile-app/android/app/src/main/assets/public/index.html',
  'desktop-app/www/index.html', 'cloud/www/index.html', 'public/index.html'];
wwwFiles.forEach(f => replaceInFile(f, htmlPairs, f === 'mobile-app/www/index.html'));

replaceInFile('mobile-app/www/sw.js', [['mc-card-battle-v1.3.230', 'mc-card-battle-v1.3.231']], true);
['mobile-app/android/app/src/main/assets/public', 'desktop-app/www', 'cloud/www', 'public'].forEach(d => {
  const src = path.join(ROOT, 'mobile-app/www/sw.js');
  const dst = path.join(ROOT, d, 'sw.js');
  if (fs.existsSync(src) && fs.existsSync(path.dirname(dst))) fs.copyFileSync(src, dst);
});

replaceInFile('desktop-app/package.json', [['"version": "34.17.0"', '"version": "34.18.0"']], true);
replaceInFile('cloud/package.json', [['"version": "34.17.0"', '"version": "34.18.0"']], true);
replaceInFile('tools/build_cloud_bundle.py', [['"version": "34.17.0"', '"version": "34.18.0"']], true);
replaceInFile('mobile-app/android/app/build.gradle', [
  ['versionCode 3417', 'versionCode 3418'],
  ['versionName "34.17"', 'versionName "34.18"']
], true);

const pairs = [
  ['mc-card-battle-v1.3.230', 'mc-card-battle-v1.3.231'],
  ['1.3.230', '1.3.231'],
  ['css/board.css?v=113', 'css/board.css?v=114'],
  ['board.css?v=113', 'board.css?v=114'],
  ['js/local-server.js?v=187', 'js/local-server.js?v=188'],
  ['local-server.js?v=187', 'local-server.js?v=188'],
  ['js/game.js?v=209', 'js/game.js?v=210'],
  ['game.js?v=209', 'game.js?v=210'],
  ['v34.17 · 点击检查更新', 'v34.18 · 点击检查更新'],
  ['versionCode 3417', 'versionCode 3418'],
  ['versionName "34.17"', 'versionName "34.18"']
];
fs.readdirSync(path.join(ROOT, 'tools')).filter(f => f.endsWith('.js')).forEach(f => {
  if (f.startsWith('bump_') || f.startsWith('_sync_versions_')) return;
  replaceInFile(path.join('tools', f), pairs, false);
});
console.log('v34.18 bump done');
