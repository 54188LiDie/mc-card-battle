// v34.13 五端同步：把权威源 mobile-app/www 的改动文件同步到所有镜像目录。
// 权威源：mobile-app/www/（唯一权威）
// 镜像：android assets/public、desktop-app/www、cloud/www、public
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'mobile-app', 'www');

const FILES = [
  'js/game.js',
  'js/local-server.js',
  'css/style.css',
  'css/battle-v3.css',
  'css/mobile-v2.css',
  'index.html',
  'sw.js',
  'images/class_assassin.png',
  'images/class_mage.png',
  'images/class_archer.png',
  'images/class_warrior.png',
  'images/class_tank.png',
  'images/class_support.png',
  'images/dread_lord.jpg'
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
    if (!fs.existsSync(path.dirname(dst))) { console.error('MISSING DIR: ' + m); return; }
    fs.copyFileSync(src, dst);
    copied++;
  });
});
console.log('v34.13 五端同步完成：' + copied + ' 个文件复制');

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
