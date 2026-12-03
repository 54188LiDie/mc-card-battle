/**
 * v33.36 版本 bump：
 *   local-server 125 -> 126 / game 139 -> 140 / board.css 85 -> 86
 *   sw 1.3.147 -> 1.3.148 / PC 33.35.0 -> 33.36.0
 * 同步所有 tools/test_*.js 的版本断言。
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');

const pairs = [
  ['local-server.js?v=125', 'local-server.js?v=126'],
  ['game.js?v=139', 'game.js?v=140'],
  ['board.css?v=85', 'board.css?v=86'],
  ['1.3.147', '1.3.148'],
  ['33.35.0', '33.36.0']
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

console.log('v33.36 bump done');
