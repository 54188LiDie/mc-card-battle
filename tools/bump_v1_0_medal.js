// v1.0 战令勋章兑换资源 bump 后的历史测试字面量同步（按铁律7，仅处理 tools/*.js）
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const DIR = path.join(ROOT, 'tools');
const PAIRS = [
  ['daily.js?v=5', 'daily.js?v=6'],
  ['daily\\.js\\?v=5', 'daily\\.js\\?v=6'],
  ['points.js?v=9', 'points.js?v=10'],
  ['points\\.js\\?v=9', 'points\\.js\\?v=10'],
  ['mc-card-battle-v1.3.249', 'mc-card-battle-v1.3.251'],
  ['1.3.249', '1.3.251'],
  ['1\\.3\\.249', '1\\.3\\.250']
];
let changed = 0;
for (const name of fs.readdirSync(DIR)) {
  if (!name.endsWith('.js') || name === path.basename(__filename)) continue;
  const p = path.join(DIR, name);
  let s = fs.readFileSync(p, 'utf8');
  let ns = s;
  for (const [a, b] of PAIRS) ns = ns.split(a).join(b);
  if (ns !== s) { fs.writeFileSync(p, ns); changed++; }
}
console.log('bump_v1_0_medal: ' + changed + ' tool files updated');
