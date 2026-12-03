/**
 * v33.40 版本 bump：
 *   local-server 129 -> 130 / game 143 -> 144 / board.css 89 -> 90
 *   sw 1.3.151 -> 1.3.152 / PC 33.39.0 -> 33.40.0
 * 同步所有 tools/test_*.js 的版本断言。
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');

const pairs = [
  ['local-server.js?v=129', 'local-server.js?v=130'],
  ['game.js?v=143', 'game.js?v=144'],
  ['board.css?v=89', 'board.css?v=90'],
  ['1.3.151', '1.3.152'],
  ['33.39.0', '33.40.0']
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

console.log('v33.40 bump done');
