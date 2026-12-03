// 批量同步全部历史套件的版本断言到 v33.44
const fs = require('fs');
const path = require('path');
const dir = __dirname;
const pairs = [
  ['local-server.js?v=133', 'local-server.js?v=134'],
  ['local-server\\.js\\?v=133', 'local-server\\.js\\?v=134'],
  ['local-server?v=133', 'local-server?v=134'],
  ['local-server\\?v=133', 'local-server\\?v=134'],
  ['game.js?v=147', 'game.js?v=148'],
  ['game\\.js\\?v=147', 'game\\.js\\?v=148'],
  ['game?v=147', 'game?v=148'],
  ['game\\?v=147', 'game\\?v=148'],
  ['pve.js?v=34', 'pve.js?v=35'],
  ['pve\\.js\\?v=34', 'pve\\.js\\?v=35'],
  ['pve.css?v=29', 'pve.css?v=31'],
  ['pve\\.css\\?v=29', 'pve\\.css\\?v=30'],
  ['1.3.155', '1.3.156'],
  ['1\\.3\\.155', '1\\.3\\.156'],
  ['33.43.0', '33.44.0'],
  ['33\\.43\\.0', '33\\.44\\.0']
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
