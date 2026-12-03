// v33.13 版本号 bump：幕系统 + 第二幕剧情续写（pve.js / local-server.js / pve.css 改动）
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');

const replacements = [
  ['pve.js?v=31', 'pve.js?v=32'],
  ['pve.css?v=27', 'pve.css?v=28'],
  ['local-server.js?v=106', 'local-server.js?v=107'],
  ['1.3.124', '1.3.125']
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

// 主源码入口
apply('mobile-app/www/index.html', replacements);
apply('mobile-app/www/sw.js', replacements);
// PC 版本
apply('desktop-app/package.json', [['33.12.0', '33.13.0']]);

// 所有测试的 S1 / V2 版本断言
const toolsDir = path.join(ROOT, 'tools');
fs.readdirSync(toolsDir)
  .filter(function (n) { return /^test_.*\.js$/.test(n); })
  .forEach(function (n) {
    apply(path.join('tools', n), replacements);
    apply(path.join('tools', n), [['33.12.0', '33.13.0']]);
  });

console.log('DONE');
