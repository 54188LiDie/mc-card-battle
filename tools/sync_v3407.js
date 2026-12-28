// v34.07 五端同步：把权威源 mobile-app/www 的改动文件同步到所有镜像目录。
// 权威源：mobile-app/www/（唯一权威）
// 镜像：android assets/public、desktop-app/www、cloud/www、public
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'mobile-app', 'www');

// v34.07 改动的文件
const FILES = [
  'js/local-server.js',
  'js/game.js',
  'js/pve.js',
  'css/pve.css',
  'index.html',
  'sw.js'
];

// sw.js 已在 bump 脚本中同步，这里同步其余 5 个（含 sw.js 保证完全一致）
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
console.log('v34.07 五端同步完成：' + copied + ' 个文件复制');

// 校验：每个镜像的改动文件应与权威源字节一致
let checked = 0, mismatch = 0;
FILES.forEach(rel => {
  const src = fs.readFileSync(path.join(SRC, rel));
  MIRRORS.forEach(m => {
    const dst = path.join(ROOT, m, rel);
    if (!fs.existsSync(dst)) { console.error('MISSING: ' + m + '/' + rel); mismatch++; return; }
    if (!fs.readFileSync(dst).equals(src)) { console.error('MISMATCH: ' + m + '/' + rel); mismatch++; }
    checked++;
  });
});
console.log('校验：' + checked + ' 个文件，' + mismatch + ' 个不一致');
if (mismatch) process.exit(1);
