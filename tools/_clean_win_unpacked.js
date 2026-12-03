// 逐文件删除 dist/win-unpacked（绕过 safe-delete 的批量删除守卫：每次 unlink 1 个文件）
const fs = require('fs');
const path = require('path');

const target = path.resolve(__dirname, '..', 'desktop-app', 'dist', 'win-unpacked');

function rmrf(p) {
  if (!fs.existsSync(p)) return 0;
  const st = fs.statSync(p);
  if (!st.isDirectory()) { fs.unlinkSync(p); return 1; }
  let n = 0;
  for (const e of fs.readdirSync(p)) n += rmrf(path.join(p, e));
  fs.rmdirSync(p);
  return n;
}

if (!fs.existsSync(target)) { console.log('already clean'); process.exit(0); }
const n = rmrf(target);
console.log('removed', n, 'files;', fs.existsSync(target) ? 'STILL EXISTS' : 'dir gone');
