/**
 * v33.42 版本 bump：TV-壹抱摔15伤害+3回合霸体、强化附带一次性控制免疫
 *   local-server 131 -> 132 / game 145 -> 146
 *   sw 1.3.153 -> 1.3.154 / PC 33.41.0 -> 33.42.0
 *   board.css 保持 v=91（本版无样式改动）
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');

const pairs = [
  ['local-server.js?v=131', 'local-server.js?v=132'],
  ['game.js?v=145', 'game.js?v=146'],
  ['1.3.153', '1.3.154'],
  ['33.41.0', '33.42.0']
];

function replaceIn(file) {
  let src = fs.readFileSync(file, 'utf8');
  let out = src;
  pairs.forEach(([a, b]) => { out = out.split(a).join(b); });
  if (out !== src) {
    fs.writeFileSync(file, out, 'utf8');
    console.log('bumped ' + path.relative(ROOT, file));
  }
}

replaceIn(path.join(ROOT, 'mobile-app', 'www', 'index.html'));
replaceIn(path.join(ROOT, 'mobile-app', 'www', 'sw.js'));
replaceIn(path.join(ROOT, 'desktop-app', 'package.json'));

const toolsDir = path.join(ROOT, 'tools');
fs.readdirSync(toolsDir)
  .filter(f => f.startsWith('test_') && f.endsWith('.js'))
  .forEach(f => replaceIn(path.join(toolsDir, f)));

console.log('v33.42 bump done');
