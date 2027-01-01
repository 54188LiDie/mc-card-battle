/**
 * _sync_versions_v1_0_3.js —— v1.0.3 历史测试版本断言批量同步
 * v1.0.2→v1.0.3 bump（game 227→229 / board 120→122 / local-server 199→200 / sw 1.3.255→1.3.257）
 * 历史套件断言未随 bump 更新，本脚本按铁律 7 批量同步（纯文本 + 正则转义两种写法）。
 * 运行：node tools/_sync_versions_v1_0_3.js
 */
const fs = require('fs');
const path = require('path');

const TOOLS = path.resolve(__dirname);
const SKIP = new Set([
  '_sync_versions_v1_0_3.js',
  'test_v1_0_hpside_vision.js', // 本版本新套件，已是新值
  'test_v1_0_vivian.js',        // 已手工同步
  'test_v1_0_newyear.js',       // 已手工同步
  'test_v1_0_new_chars.js'      // 不含版本串断言
]);

// 替换映射：[旧, 新]，含普通与正则转义两种写法
const PAIRS = [
  ['game.js?v=227', 'game.js?v=229'],
  ['game\\.js\\?v=227', 'game\\.js\\?v=229'],
  ['game\\.js\\?v=22[0-8]', 'game\\.js\\?v=229'],
  ['board.css?v=120', 'board.css?v=122'],
  ['board\\.css\\?v=120', 'board\\.css\\?v=122'],
  ['board\\.css\\?v=1(19|20|21)', 'board\\.css\\?v=122'],
  ['local-server.js?v=199', 'local-server.js?v=200'],
  ['local-server\\.js\\?v=199', 'local-server\\.js\\?v=200'],
  ['local-server\\.js\\?v=19[89]', 'local-server\\.js\\?v=200'],
  ["mc-card-battle-v1.3.255", 'mc-card-battle-v1.3.257'],
  ['mc-card-battle-v1\\.3\\.255', 'mc-card-battle-v1\\.3\\.257'],
  ['1\\.3\\.2(4[0-9]|5[0-6])', '1\\.3\\.257'],
  ['1.3.2(49|5[0-6])', '1.3.257'],
  ['v1\\.3\\.25[0-6]', 'v1\\.3\\.257'],
  ['1.3.255', '1.3.257'],
  ['1\\.3\\.255', '1\\.3\\.257'],
  ['sw 1.3.255', 'sw 1.3.257'],
  ['local-server v199', 'local-server v200'],
  ['game v227', 'game v229'],
  ['board 120', 'board 122']
];

let touched = 0;
const files = fs.readdirSync(TOOLS).filter(f => /^(test_|probe_)/.test(f) && f.endsWith('.js') && !SKIP.has(f));
for (const f of files) {
  const p = path.join(TOOLS, f);
  let src = fs.readFileSync(p, 'utf8');
  const before = src;
  for (const [a, b] of PAIRS) src = src.split(a).join(b);
  if (src !== before) {
    fs.writeFileSync(p, src);
    touched++;
    console.log('SYNC ' + f);
  }
}
console.log('==== 同步完成: ' + touched + ' 个文件 ====');
