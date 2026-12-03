// v33.11 版本号 bump：game/local-server/pve/battle-v3 + sw + PC
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');

const replacements = [
  ['game.js?v=122', 'game.js?v=123'],
  ['local-server.js?v=104', 'local-server.js?v=105'],
  ['pve.js?v=30', 'pve.js?v=31'],
  ['battle-v3.css?v=23', 'battle-v3.css?v=24'],
  ['1.3.122', '1.3.123']
];

function apply(file, pairs) {
  const p = path.join(ROOT, file);
  if (!fs.existsSync(p)) return;
  let src = fs.readFileSync(p, 'utf8');
  const before = src;
  pairs.forEach(function (pair) { src = src.split(pair[0]).join(pair[1]); });
  if (src !== before) {
    fs.writeFileSync(p, src, 'utf8');
    console.log('BUMP', file);
  }
}

apply('desktop-app/package.json', [['33.10.0', '33.11.0']]);

const toolsDir = path.join(ROOT, 'tools');
fs.readdirSync(toolsDir)
  .filter(function (n) { return /^test_.*\.js$/.test(n); })
  .forEach(function (n) { apply(path.join('tools', n), replacements); });

console.log('DONE');
