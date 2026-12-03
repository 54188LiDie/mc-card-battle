/**
 * v33.41 版本 bump：新增角色 TV-壹
 *   local-server 130 -> 131 / game 144 -> 145 / board.css 90 -> 91
 *   sw 1.3.152 -> 1.3.153 / PC 33.40.0 -> 33.41.0
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');

const pairs = [
  ['local-server.js?v=130', 'local-server.js?v=131'],
  ['game.js?v=144', 'game.js?v=145'],
  ['board.css?v=90', 'board.css?v=91'],
  ['1.3.152', '1.3.153'],
  ['33.40.0', '33.41.0']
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

console.log('v33.41 bump done');
