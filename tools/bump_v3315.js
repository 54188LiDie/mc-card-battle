// v33.15 版本号 bump：实验室副本奖励提升 + 技能伤害吃武器加成
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');

const replacements = [
  ['pve.js?v=33', 'pve.js?v=34'],
  ['local-server.js?v=108', 'local-server.js?v=109'],
  ['1.3.126', '1.3.127']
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
apply('desktop-app/package.json', [['33.14.0', '33.15.0']]);

const toolsDir = path.join(ROOT, 'tools');
fs.readdirSync(toolsDir)
  .filter(function (n) { return /^test_.*\.js$/.test(n); })
  .forEach(function (n) {
    apply(path.join('tools', n), replacements);
    apply(path.join('tools', n), [['33.14.0', '33.15.0']]);
  });

console.log('DONE');
