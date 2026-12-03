// 批量同步套件版本断言：local-server 72→73 / game 83→84 / board.css 54→55 / sw 1.3.75→1.3.76
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname);
const pairs = [
  // [from, to] —— 同时覆盖普通字符串与正则转义两种写法
  ['local-server.js?v=72', 'local-server.js?v=73'],
  ['local-server\\.js\\?v=72', 'local-server\\.js\\?v=73'],
  ['local-server?v=72', 'local-server?v=73'],
  ['game.js?v=83', 'game.js?v=84'],
  ['game\\.js\\?v=83', 'game\\.js\\?v=84'],
  ['game?v=83', 'game?v=84'],
  ['board.css?v=54&r=2', 'board.css?v=55'],
  ['board.css?v=54', 'board.css?v=55'],
  ['board\\.css\\?v=54(&\\?r=2)?', 'board\\.css\\?v=55'],
  ['1.3.75', '1.3.76'],
  ['1\\.3\\.75', '1\\.3\\.76']
];
let touched = 0;
fs.readdirSync(dir).filter(f => f.startsWith('test_') && f.endsWith('.js')).forEach(f => {
  const fp = path.join(dir, f);
  let c = fs.readFileSync(fp, 'utf8');
  const orig = c;
  pairs.forEach(([a, b]) => { c = c.split(a).join(b); });
  if (c !== orig) { fs.writeFileSync(fp, c); touched++; console.log('updated', f); }
});
console.log('total', touched);
