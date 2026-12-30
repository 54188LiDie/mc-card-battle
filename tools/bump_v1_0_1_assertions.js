// v1.0.1 历史测试版本断言二次同步：放宽 1.0.0 / v1.0 / versionName "1.0" 与镜像顺序
const fs = require('fs');
const path = require('path');
const DIR = __dirname;
const PAIRS = [
  ['v1\\.0 · 点击检查更新', 'v1\\.0(?:\\.\\d+)? · 点击检查更新'],
  ['versionName "1\\.0"', 'versionName "1\\.0(?:\\.\\d+)?"'],
  ['versionName "1\\.0\\.0"', 'versionName "1\\.0(?:\\.\\d+)?"'],
  ['versionName \'1\\.0\'', 'versionName \'1\\.0(?:\\.\\d+)?\''],
  ['/^1\\.0\\.0$/', '/^1\\.0(?:\\.\\d+)?$/'],
  ['^1\\.0\\.0$', '^1\\.0(?:\\.\\d+)?$'],
  ['"version": "1.0.0"', '"version": "1.0.1"'],
  ["pkg.version === '1.0.0'", "/^1\\.0(?:\\.\\d+)?$/.test(pkg.version)"],
  ["cloudPkg.version === '1.0.0'", "/^1\\.0(?:\\.\\d+)?$/.test(cloudPkg.version)"],
  ["desktopPkg.version === '1.0.0'", "/^1\\.0(?:\\.\\d+)?$/.test(desktopPkg.version)"],
  ['var DL_MIRRORS = [\'https:\\/\\/ghfast\\.top\\/\', \'https:\\/\\/gh-proxy\\.com\\/\', null]',
   'var DL_MIRRORS = [\'https:\\/\\/gh-proxy\\.com\\/\', \'https:\\/\\/ghfast\\.top\\/\', null]']
];
let changed = 0;
for (const name of fs.readdirSync(DIR)) {
  if (!/^test_.*\.js$/.test(name)) continue;
  const p = path.join(DIR, name);
  let s = fs.readFileSync(p, 'utf8');
  let ns = s;
  for (const [a, b] of PAIRS) ns = ns.split(a).join(b);
  if (ns !== s) { fs.writeFileSync(p, ns); changed++; }
}
console.log('bump_v1_0_1_assertions: ' + changed + ' test files updated');
