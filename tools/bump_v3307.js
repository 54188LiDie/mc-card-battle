// v33.07 版本号 bump：game.js / local-server.js / pve.js / pve.css / sw / PC package.json + 同步测试断言
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');

const replacements = [
  ['game.js?v=118', 'game.js?v=119'],
  ['local-server.js?v=101', 'local-server.js?v=102'],
  ['pve.js?v=26', 'pve.js?v=27'],
  ['pve.css?v=23', 'pve.css?v=24'],
  ['1.3.117', '1.3.118'],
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
apply('desktop-app/package.json', [['33.06.0', '33.07.0']]);

// 同步所有测试脚本中的版本断言字面量
const toolsDir = path.join(ROOT, 'tools');
fs.readdirSync(toolsDir)
  .filter(function (n) { return /^test_.*\.js$/.test(n); })
  .forEach(function (n) { apply(path.join('tools', n), replacements); });

// v33.07 旧文案断言更新（阎魔刀连招描述改为「严格连贯」表述）
apply('tools/test_v3296_yamato_combo.js', [
  ["lsSrc.includes('移动后依次使用【挑】→【刺】解锁')", "lsSrc.includes('严格连贯')"],
  ["lsSrc.includes('同一回合内用尽【斩】【挑】【刺】解锁')", "lsSrc.includes('连续用尽【斩】【挑】【刺】')"],
]);

console.log('DONE');
