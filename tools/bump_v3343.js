/**
 * v33.43 版本 bump：Chara斩击分批增强+红幕延至斩击放完 / 坦克PVE血量翻倍
 *   local-server 132 -> 133 / game 146 -> 147 / board.css 91 -> 92
 *   sw 1.3.154 -> 1.3.155 / PC 33.42.0 -> 33.43.0
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');

const pairs = [
  ['local-server.js?v=132', 'local-server.js?v=133'],
  ['game.js?v=146', 'game.js?v=147'],
  ['board.css?v=91', 'board.css?v=92'],
  ['1.3.154', '1.3.155'],
  ['33.42.0', '33.43.0']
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

console.log('v33.43 bump done');
