// v1.0.4：同步历史测试/验包脚本中的版本字面量（只改断言，不改业务逻辑）
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const TOOLS = path.join(ROOT, 'tools');

const PAIRS = [
  ['game.js?v=229', 'game.js?v=230'],
  ['board.css?v=122', 'board.css?v=123'],
  ['local-server.js?v=200', 'local-server.js?v=201'],
  ['battle-v3.css?v=50', 'battle-v3.css?v=51'],
  ['1.3.257', '1.3.258'],
  ['v1.0.3 · 点击检查更新', 'v1.0.4 · 点击检查更新'],
  ['"version": "1.0.3"', '"version": "1.0.4"'],
  ['versionCode 103', 'versionCode 104'],
  ['破晓之战S7执行者-v1.0.3-玩家版.apk', '破晓之战S7执行者-v1.0.4-玩家版.apk'],
  ['破晓之战S7执行者-v1.0.3-作者工具版.apk', '破晓之战S7执行者-v1.0.4-作者工具版.apk']
];

let changed = [];
fs.readdirSync(TOOLS).forEach(f => {
  if (!/^(test_.*\.js|verify_.*\.(js|py))$/.test(f)) return;
  const p = path.join(TOOLS, f);
  let s = fs.readFileSync(p, 'utf8');
  const orig = s;
  PAIRS.forEach(([a, b]) => { if (s.includes(a)) s = s.split(a).join(b); });
  if (s !== orig) { fs.writeFileSync(p, s); changed.push(f); }
});
console.log('版本断言同步：' + changed.length + ' 个文件');
console.log(changed.join(' '));
