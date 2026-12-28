// v33.94 版本 bump：李蝶三号反物质核弹自定义引爆 + PVE大招增伤 + 王国8格 + PVE怪物回合合并
// 改动资源：local-server.js?v=170→171、game.js?v=188→189（board.css 未改，保持 v110）
// sw 1.3.206→1.3.207、Android 3393/33.93→3394/33.94、PC&cloud 33.93.0→33.94.0。
// 其余资源串（style/pve.css/battle-v3.css/board.css/pve/points）不变。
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
  ['js/local-server.js?v=170', 'js/local-server.js?v=171'],
  ['js/game.js?v=188', 'js/game.js?v=189'],
  ['v33.93 · 点击检查更新', 'v33.94 · 点击检查更新']
];
const wwwFiles = ['mobile-app/www/index.html', 'mobile-app/android/app/src/main/assets/public/index.html',
  'desktop-app/www/index.html', 'cloud/www/index.html', 'public/index.html'];
wwwFiles.forEach(f => replaceInFile(f, htmlPairs, f === 'mobile-app/www/index.html'));

replaceInFile('mobile-app/www/sw.js', [['mc-card-battle-v1.3.206', 'mc-card-battle-v1.3.207']], true);
['mobile-app/android/app/src/main/assets/public', 'desktop-app/www', 'cloud/www', 'public'].forEach(d => {
  const src = path.join(ROOT, 'mobile-app/www/sw.js');
  const dst = path.join(ROOT, d, 'sw.js');
  if (fs.existsSync(src) && fs.existsSync(path.dirname(dst))) fs.copyFileSync(src, dst);
});

replaceInFile('desktop-app/package.json', [['"version": "33.93.0"', '"version": "33.94.0"']], true);
replaceInFile('cloud/package.json', [['"version": "33.93.0"', '"version": "33.94.0"']], true);
replaceInFile('tools/build_cloud_bundle.py', [['"version": "33.93.0"', '"version": "33.94.0"']], true);
replaceInFile('mobile-app/android/app/build.gradle', [
  ['versionCode 3393', 'versionCode 3394'],
  ['versionName "33.93"', 'versionName "33.94"']
], true);

// 同步历史测试脚本里的版本字面量断言（含裸资源串）
const pairs = [
  ['mc-card-battle-v1.3.206', 'mc-card-battle-v1.3.207'],
  ['1.3.206', '1.3.207'],
  ['js/local-server.js?v=170', 'js/local-server.js?v=171'],
  ['local-server.js?v=170', 'local-server.js?v=171'],
  ['js/game.js?v=188', 'js/game.js?v=189'],
  ['game.js?v=188', 'game.js?v=189'],
  ['33.93.0', '33.94.0'],
  ['v33.93 · 点击检查更新', 'v33.94 · 点击检查更新'],
  ['v33.93', 'v33.94'],
  ["idx.includes('v33.93')", "idx.includes('v33.94')"],
  ['versionCode 3393', 'versionCode 3394'],
  ['versionName "33.93"', 'versionName "33.94"']
];
fs.readdirSync(path.join(ROOT, 'tools')).filter(f => f.endsWith('.js')).forEach(f => {
  if (f.startsWith('bump_') || f.startsWith('_sync_versions_')) return;
  replaceInFile(path.join('tools', f), pairs, false);
});
console.log('v33.94 bump done');
