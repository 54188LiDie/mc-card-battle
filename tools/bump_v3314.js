// v33.14 版本号 bump：BOSS改名+贴图 / PVE原版地形 / PVP空岛 / 地狱奖励 / 护盾成长 / HUD去半透明
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');

const replacements = [
  ['pve.js?v=32', 'pve.js?v=33'],
  ['pve.css?v=28', 'pve.css?v=29'],
  ['battle-v3.css?v=24', 'battle-v3.css?v=25'],
  ['local-server.js?v=107', 'local-server.js?v=108'],
  ['1.3.125', '1.3.126']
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

apply('mobile-app/www/index.html', replacements);
apply('mobile-app/www/sw.js', replacements);
apply('desktop-app/package.json', [['33.13.0', '33.14.0']]);

const toolsDir = path.join(ROOT, 'tools');
fs.readdirSync(toolsDir)
  .filter(function (n) { return /^test_.*\.js$/.test(n); })
  .forEach(function (n) {
    apply(path.join('tools', n), replacements);
    apply(path.join('tools', n), [['33.13.0', '33.14.0']]);
  });

console.log('DONE');
