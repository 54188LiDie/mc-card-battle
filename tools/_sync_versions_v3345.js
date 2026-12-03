// 批量同步全部历史套件的版本断言到 v33.45
const fs = require('fs');
const path = require('path');
const dir = __dirname;
const pairs = [
  ['local-server.js?v=134', 'local-server.js?v=135'],
  ['local-server\\.js\\?v=134', 'local-server\\.js\\?v=135'],
  ['local-server?v=134', 'local-server?v=135'],
  ['local-server\\?v=134', 'local-server\\?v=135'],
  ['game.js?v=148', 'game.js?v=149'],
  ['game\\.js\\?v=148', 'game\\.js\\?v=149'],
  ['game?v=148', 'game?v=149'],
  ['game\\?v=148', 'game\\?v=149'],
  ['pve.js?v=35', 'pve.js?v=36'],
  ['pve\\.js\\?v=35', 'pve\\.js\\?v=36'],
  ['board.css?v=92', 'board.css?v=93'],
  ['board\\.css\\?v=92', 'board\\.css\\?v=93'],
  ['1.3.156', '1.3.157'],
  ['1\\.3\\.156', '1\\.3\\.157'],
  ['33.44.0', '33.45.0'],
  ['33\\.44\\.0', '33\\.45\\.0']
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
