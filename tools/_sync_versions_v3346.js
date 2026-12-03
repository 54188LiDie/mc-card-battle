// 批量同步全部历史套件的版本断言到 v33.46
const fs = require('fs');
const path = require('path');
const dir = __dirname;
const pairs = [
  ['local-server.js?v=135', 'local-server.js?v=142'],
  ['local-server\\.js\\?v=135', 'local-server\\.js\\?v=136'],
  ['local-server?v=135', 'local-server?v=136'],
  ['local-server\\?v=135', 'local-server\\?v=136'],
  ['game.js?v=149', 'game.js?v=156'],
  ['game\\.js\\?v=149', 'game\\.js\\?v=150'],
  ['game?v=149', 'game?v=150'],
  ['game\\?v=149', 'game\\?v=150'],
  ['pve.js?v=36', 'pve.js?v=41'],
  ['pve\\.js\\?v=36', 'pve\\.js\\?v=37'],
  ['board.css?v=93', 'board.css?v=96'],
  ['board\\.css\\?v=93', 'board\\.css\\?v=94'],
  ['audio.js?v=23', 'audio.js?v=24'],
  ['audio\\.js\\?v=23', 'audio\\.js\\?v=24'],
  ['1.3.157', '1.3.159'],
  ['1\\.3\\.157', '1\\.3\\.158'],
  ['33.45.0', '33.47.0'],
  ['33\\.45\\.0', '33\\.46\\.0']
];
let touched = 0;
fs.readdirSync(dir).filter(f => f.startsWith('test_') && f.endsWith('.js')).forEach(f => {
  const fp = path.join(dir, f);
  let c = fs.readFileSync(fp, 'utf8');
  const orig = c;
  pairs.forEach(([a, b]) => { c = c.split(a).join(b); });
  if (c !== orig) { fs.writeFileSync(fp, c); touched++; }
});
console.log('updated test files:', touched);
