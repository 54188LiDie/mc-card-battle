// v33.64 版本 bump：语音少量出现 + 同角色音色统一。
// 改动资源：audio.js(v29→30)、game.js(v165→166)、sw(1.3.175→1.3.200)、Android 3364 / PC&cloud 33.87.0
const fs = require('fs');
const path = require('path');
const cp = require('child_process');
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
  ['js/audio.js?v=29', 'js/audio.js?v=31'],
  ['js/game.js?v=165', 'js/game.js?v=184'],
  ['v33.63 · 点击检查更新', 'v33.87 · 点击检查更新']
];
['mobile-app/www/index.html', 'mobile-app/android/app/src/main/assets/public/index.html',
 'desktop-app/www/index.html', 'cloud/www/index.html', 'public/index.html'].forEach(f => {
  replaceInFile(f, htmlPairs, f === 'mobile-app/www/index.html');
});

replaceInFile('mobile-app/www/sw.js', [['mc-card-battle-v1.3.175', 'mc-card-battle-v1.3.200']], true);
['mobile-app/android/app/src/main/assets/public', 'desktop-app/www', 'cloud/www', 'public'].forEach(d => {
  const src = path.join(ROOT, 'mobile-app/www/sw.js');
  const dst = path.join(ROOT, d, 'sw.js');
  if (fs.existsSync(src) && fs.existsSync(path.dirname(dst))) fs.copyFileSync(src, dst);
});

replaceInFile('desktop-app/package.json', [['"version": "33.63.0"', '"version": "33.87.0"']], true);
replaceInFile('cloud/package.json', [['"version": "33.63.0"', '"version": "33.87.0"']], true);
replaceInFile('tools/build_cloud_bundle.py', [['"version": "33.63.0"', '"version": "33.87.0"']], true);
replaceInFile('mobile-app/android/app/build.gradle', [
  ['versionCode 3363', 'versionCode 3387'],
  ['versionName "33.63"', 'versionName "33.87"']
], true);

const pairs = [
  ['audio.js?v=29', 'audio.js?v=31'],
  ['game.js?v=165', 'game.js?v=184'],
  ['mc-card-battle-v1.3.175', 'mc-card-battle-v1.3.200'],
  ['1.3.175', '1.3.200'],
  ['1\\.3\\.175', '1\\.3\\.176'],
  ['33.63.0', '33.87.0'],
  ['v33.63 · 点击检查更新', 'v33.87 · 点击检查更新'],
  ['versionCode 3363', 'versionCode 3387'],
  ['versionName "33.63"', 'versionName "33.87"'],
  ['VER v33.63 bump', 'VER v33.66 bump']
];
const files = cp.execSync('git ls-files "tools/*.js"').toString().trim().split('\n').filter(Boolean);
['tools/test_v3364_voice.js'].forEach(f => { if (!files.includes(f)) files.push(f); });
let touched = 0;
files.forEach(f => {
  const p = path.join(ROOT, f);
  if (!fs.existsSync(p)) return;
  let s = fs.readFileSync(p, 'utf8'), out = s;
  pairs.forEach(([a, b]) => { out = out.split(a).join(b); });
  if (out !== s) { fs.writeFileSync(p, out); touched++; }
});
console.log('bumped v33.64; tool files updated:', touched);
