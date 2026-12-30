// v1.0 UI 舒适化 + 技能方向修复：资源 bump 后的历史测试字面量同步
// 改动资源：game.js?v=224→225、local-server.js?v=195→196、pve.css?v=43→44、sw 1.3.250→1.3.251
const fs = require('fs');
const path = require('path');
const DIR = __dirname;
const PAIRS = [
  ['mc-card-battle-v1.3.250', 'mc-card-battle-v1.3.251'],
  ['1.3.250', '1.3.251'],
  ['1\\.3\\.250', '1\\.3\\.251'],
  ['js/game.js?v=224', 'js/game.js?v=225'],
  ['js/game\\.js\\?v=224', 'js/game\\.js\\?v=225'],
  ['game.js?v=224', 'game.js?v=225'],
  ['game\\.js\\?v=224', 'game\\.js\\?v=225'],
  ['js/local-server.js?v=195', 'js/local-server.js?v=196'],
  ['js/local-server\\.js\\?v=195', 'js/local-server\\.js\\?v=196'],
  ['local-server.js?v=195', 'local-server.js?v=196'],
  ['local-server\\.js\\?v=195', 'local-server\\.js\\?v=196'],
  ['css/pve.css?v=43', 'css/pve.css?v=44'],
  ['css/pve\\.css\\?v=43', 'css/pve\\.css\\?v=44'],
  ['pve.css?v=43', 'pve.css?v=44'],
  ['pve\\.css\\?v=43', 'pve\\.css\\?v=44']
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
console.log('bump_v1_0_ui_dir: ' + changed + ' tool files updated');
