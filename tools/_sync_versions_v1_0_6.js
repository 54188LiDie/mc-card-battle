// v1.0.6：同步历史测试/验包脚本中的版本字面量（只改断言，不改业务逻辑）
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const TOOLS = path.join(ROOT, 'tools');

const PAIRS = [
  ['game.js?v=230', 'game.js?v=231'],
  ['board.css?v=123', 'board.css?v=124'],
  ['battle-v3.css?v=51', 'battle-v3.css?v=52'],
  ['mobile-v2.css?v=21', 'mobile-v2.css?v=22'],
  ['1.3.259', '1.3.260'],
  ['v1.0.5 · 点击检查更新', 'v1.0.6 · 点击检查更新'],
  ['"version": "1.0.5"', '"version": "1.0.6"'],
  ['versionCode 105', 'versionCode 106'],
  ['破晓之战S7执行者-v1.0.5-玩家版.apk', '破晓之战S7执行者-v1.0.6-玩家版.apk'],
  ['破晓之战S7执行者-v1.0.5-作者工具版.apk', '破晓之战S7执行者-v1.0.6-作者工具版.apk']
];
const RE_PAIRS = [
  [/1\\\.0\\\.5/g, '1\\.0\\.6'],
  [/(?<![\d.])1\.0\.5(?![\d.])/g, '1.0.6']
];

let changed = [];
fs.readdirSync(TOOLS).forEach(f => {
  if (!/^(test_.*\.js|verify_.*\.(js|py))$/.test(f)) return;
  const p = path.join(TOOLS, f);
  let s = fs.readFileSync(p, 'utf8');
  const orig = s;
  PAIRS.forEach(([a, b]) => { if (s.includes(a)) s = s.split(a).join(b); });
  RE_PAIRS.forEach(([re, b]) => { s = s.replace(re, b); });
  if (s !== orig) { fs.writeFileSync(p, s); changed.push(f); }
});
console.log('版本断言同步：' + changed.length + ' 个文件');
