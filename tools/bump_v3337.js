/**
 * v33.37 版本 bump：
 *   local-server 126 -> 127 / game 140 -> 141 / board.css 86 -> 87
 *   sw 1.3.148 -> 1.3.149 / PC 33.36.0 -> 33.37.0
 * 同步所有 tools/test_*.js 的版本断言。
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');

const pairs = [
  ['local-server.js?v=126', 'local-server.js?v=127'],
  ['game.js?v=140', 'game.js?v=141'],
  ['board.css?v=86', 'board.css?v=87'],
  ['1.3.148', '1.3.149'],
  ['33.36.0', '33.37.0']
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

console.log('v33.37 bump done');
