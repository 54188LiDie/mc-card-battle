// v33.18 版本号 bump：Sans 专属兑换码 sans666 + 已拥有折算不再污染共享码表
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');

const replacements = [
  ['local-server.js?v=110', 'local-server.js?v=111'],
  ['1.3.129', '1.3.130']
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
apply('desktop-app/package.json', [['33.17.0', '33.18.0']]);

const toolsDir = path.join(ROOT, 'tools');
fs.readdirSync(toolsDir)
  .filter(function (n) { return /^test_.*\.js$/.test(n); })
  .forEach(function (n) {
    apply(path.join('tools', n), replacements);
    apply(path.join('tools', n), [['33.17.0', '33.18.0']]);
  });

console.log('DONE');
