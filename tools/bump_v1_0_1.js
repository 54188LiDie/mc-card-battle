// v1.0.1 自动更新修复：历史测试版本断言同步（放宽到 1.0.x，避免每次补丁版本都要改测试）
const fs = require('fs');
const path = require('path');
const DIR = __dirname;
const PAIRS = [
  ['mc-card-battle-v1.3.251', 'mc-card-battle-v1.3.252'],
  ['mc-card-battle-v1\\.3\\.251', 'mc-card-battle-v1\\.3\\.252'],
  ['1.3.251', '1.3.252'],
  ['1\\.3\\.251', '1\\.3\\.252'],
  ['versionCode 100 /', 'versionCode (100|101) /'],
  ['versionCode 100', 'versionCode (100|101)'],
  ["htmlSrc.includes('v1.0 · 点击检查更新')", "/v1\\.0(?:\\.\\d+)? · 点击检查更新/.test(htmlSrc)"],
  ["html.includes('v1.0 · 点击检查更新')", "/v1\\.0(?:\\.\\d+)? · 点击检查更新/.test(html)"],
  ['cloudPkg.version === \'1.0.0\'', "/^1\\.0(?:\\.\\d+)?$/.test(cloudPkg.version)"],
  ['/^(1\\.0\\.0|1\\.0(\\.0)?)$/', '/^1\\.0(?:\\.\\d+)?$/'],
  ['/versionName "(34\\.3[0-9]|1\\.0)"|versionName "1\\.0"/', '/versionName "(34\\.3[0-9]|1\\.0(?:\\.\\d+)?)"/']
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
console.log('bump_v1_0_1: ' + changed + ' test files updated');
