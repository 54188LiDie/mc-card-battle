/**
 * v33.35 版本 bump：
 *   local-server 124 -> 125 / game 138 -> 139 / board.css 84 -> 85
 *   sw 1.3.146 -> 1.3.147 / PC 33.34.0 -> 33.35.0
 * 同步所有 tools/test_*.js 的 S1 版本断言，避免全量回归误报。
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');

const pairs = [
  ['local-server.js?v=124', 'local-server.js?v=125'],
  ['game.js?v=138', 'game.js?v=139'],
  ['board.css?v=84', 'board.css?v=85'],
  ['1.3.146', '1.3.147'],
  ['33.34.0', '33.35.0']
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

console.log('v33.35 bump done');
