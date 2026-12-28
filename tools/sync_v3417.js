// v34.17 五端同步：把权威源 mobile-app/www 的改动文件同步到所有镜像目录。
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'mobile-app', 'www');

const FILES = [
  'js/game.js', 'js/local-server.js', 'index.html', 'sw.js',
  'css/style.css', 'css/battle-v3.css',
  'images/time/sun_dawn.svg', 'images/time/sun_morning.svg',
  'images/time/sun_forenoon.svg', 'images/time/sun_noon.svg',
  'images/time/sun_afternoon.svg', 'images/time/sun_dusk.svg',
  'images/time/moon_ziye.svg', 'images/time/moon_midnight.svg'
];
const MIRRORS = [
  'mobile-app/android/app/src/main/assets/public',
  'desktop-app/www',
  'cloud/www',
  'public'
];

let copied = 0;
FILES.forEach(rel => {
  const src = path.join(SRC, rel);
  if (!fs.existsSync(src)) { console.error('MISSING SRC: ' + rel); return; }
  MIRRORS.forEach(m => {
    const dst = path.join(ROOT, m, rel);
    if (!fs.existsSync(path.dirname(dst))) fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.copyFileSync(src, dst);
    copied++;
  });
});
console.log('v34.17 五端同步完成：' + copied + ' 个文件复制');

let bad = 0;
FILES.forEach(rel => {
  const src = fs.readFileSync(path.join(SRC, rel));
  MIRRORS.forEach(m => {
    const dstPath = path.join(ROOT, m, rel);
    if (!fs.existsSync(dstPath)) { console.error('MISSING: ' + m + '/' + rel); bad++; return; }
    if (!fs.readFileSync(dstPath).equals(src)) { console.error('DIFF: ' + m + '/' + rel); bad++; }
  });
});
console.log('校验：' + (bad === 0 ? '全部一致' : (bad + ' 个不一致')));
process.exit(bad === 0 ? 0 : 1);
