// v34.14 版本 bump：无极限模式大改（1武器+1装备 / 90级经验升级 / 野怪与中央巨龙）
// game.js?v=205→206、local-server.js?v=185→186、board.css?v=112→113、sw 1.3.226→1.3.227
// Android 3413/34.13→3414/34.14、PC&cloud 34.13.0→34.14.0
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
  ['js/game.js?v=205', 'js/game.js?v=206'],
  ['js/local-server.js?v=185', 'js/local-server.js?v=186'],
  ['css/board.css?v=112', 'css/board.css?v=113'],
  ['v34.13 · 点击检查更新', 'v34.14 · 点击检查更新']
];
const wwwFiles = ['mobile-app/www/index.html', 'mobile-app/android/app/src/main/assets/public/index.html',
  'desktop-app/www/index.html', 'cloud/www/index.html', 'public/index.html'];
wwwFiles.forEach(f => replaceInFile(f, htmlPairs, f === 'mobile-app/www/index.html'));

replaceInFile('mobile-app/www/sw.js', [['mc-card-battle-v1.3.226', 'mc-card-battle-v1.3.227']], true);
['mobile-app/android/app/src/main/assets/public', 'desktop-app/www', 'cloud/www', 'public'].forEach(d => {
  const src = path.join(ROOT, 'mobile-app/www/sw.js');
  const dst = path.join(ROOT, d, 'sw.js');
  if (fs.existsSync(src) && fs.existsSync(path.dirname(dst))) fs.copyFileSync(src, dst);
});

replaceInFile('desktop-app/package.json', [['"version": "34.13.0"', '"version": "34.14.0"']], true);
replaceInFile('cloud/package.json', [['"version": "34.13.0"', '"version": "34.14.0"']], true);
replaceInFile('tools/build_cloud_bundle.py', [['"version": "34.13.0"', '"version": "34.14.0"']], true);
replaceInFile('mobile-app/android/app/build.gradle', [
  ['versionCode 3413', 'versionCode 3414'],
  ['versionName "34.13"', 'versionName "34.14"']
], true);

const pairs = [
  ['mc-card-battle-v1.3.226', 'mc-card-battle-v1.3.227'],
  ['1.3.226', '1.3.227'],
  ['js/game.js?v=205', 'js/game.js?v=206'],
  ['game.js?v=205', 'game.js?v=206'],
  ['js/local-server.js?v=185', 'js/local-server.js?v=186'],
  ['local-server.js?v=185', 'local-server.js?v=186'],
  ['css/board.css?v=112', 'css/board.css?v=113'],
  ['board.css?v=112', 'board.css?v=113'],
  ['34.13.0', '34.14.0'],
  ['v34.13 · 点击检查更新', 'v34.14 · 点击检查更新'],
  ['versionCode 3413', 'versionCode 3414'],
  ['versionName "34.13"', 'versionName "34.14"']
];
fs.readdirSync(path.join(ROOT, 'tools')).filter(f => f.endsWith('.js')).forEach(f => {
  if (f.startsWith('bump_') || f.startsWith('_sync_versions_')) return;
  replaceInFile(path.join('tools', f), pairs, false);
});
console.log('v34.14 bump done');
