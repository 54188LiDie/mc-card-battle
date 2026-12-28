// v33.56 版本 bump：游戏内更新下载加速（国内镜像 + 自动回退 + 慢源看门狗 + PC进度条修复）
// 本版只改 game.js（资源版本已在同步时改为 v159），其余资源版本不动。
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');

function replaceInFile(rel, pairs) {
  const p = path.join(ROOT, rel);
  let s = fs.readFileSync(p, 'utf8');
  pairs.forEach(([a, b]) => {
    if (!s.includes(a)) throw new Error(rel + ' missing: ' + a);
    s = s.split(a).join(b);
  });
  fs.writeFileSync(p, s);
}

// 1. 各镜像 index.html 页脚版本
['mobile-app/www/index.html', 'mobile-app/android/app/src/main/assets/public/index.html',
 'desktop-app/www/index.html', 'cloud/www/index.html', 'public/index.html'].forEach(f => {
  replaceInFile(f, [['v33.55 · 点击检查更新', 'v33.56 · 点击检查更新']]);
});

// 2. sw.js 缓存版本
replaceInFile('mobile-app/www/sw.js', [['mc-card-battle-v1.3.167', 'mc-card-battle-v1.3.168']]);

// 3. 主版本号
replaceInFile('desktop-app/package.json', [['"version": "33.55.0"', '"version": "33.56.0"']]);
replaceInFile('cloud/package.json', [['"version": "33.55.0"', '"version": "33.56.0"']]);
replaceInFile('tools/build_cloud_bundle.py', [['"version": "33.55.0"', '"version": "33.56.0"']]);
replaceInFile('mobile-app/android/app/build.gradle', [
  ['versionCode 3355', 'versionCode 3356'],
  ['versionName "33.55"', 'versionName "33.56"']
]);

// 4. tools 测试断言里的版本串：sw / 页脚 / 主版本
const pairs = [
  ['mc-card-battle-v1.3.167', 'mc-card-battle-v1.3.168'],
  ['1.3.167', '1.3.168'],
  ['1\\.3\\.167', '1\\.3\\.168'],
  ['v33.55 · 点击检查更新', 'v33.56 · 点击检查更新'],
];
const files = require('child_process').execSync('git ls-files "tools/*.js"').toString().trim().split('\n').filter(Boolean);
files.push('tools/test_download_mirror.js');
let touched = 0;
files.forEach(f => {
  const p = path.join(ROOT, f);
  if (!fs.existsSync(p)) return;
  let s = fs.readFileSync(p, 'utf8');
  let out = s;
  pairs.forEach(([a, b]) => { out = out.split(a).join(b); });
  if (out !== s) { fs.writeFileSync(p, out); touched++; }
});

console.log('bumped v33.56; tool files updated:', touched);
