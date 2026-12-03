/**
 * v33.38 版本 bump：
 *   local-server 127 -> 128 / game 141 -> 142 / board.css 87 -> 88
 *   sw 1.3.149 -> 1.3.150 / PC 33.37.0 -> 33.38.0
 * 同步所有 tools/test_*.js 的版本断言。
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');

const pairs = [
  ['local-server.js?v=127', 'local-server.js?v=128'],
  ['game.js?v=141', 'game.js?v=142'],
  ['board.css?v=87', 'board.css?v=88'],
  ['1.3.149', '1.3.150'],
  ['33.37.0', '33.38.0']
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

console.log('v33.38 bump done');
