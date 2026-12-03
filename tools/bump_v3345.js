const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
function edit(rel, pairs) {
  const p = path.join(ROOT, rel);
  let s = fs.readFileSync(p, 'utf8');
  pairs.forEach(([a, b]) => {
    if (!s.includes(a)) throw new Error(rel + ' missing: ' + a);
    s = s.split(a).join(b);
  });
  fs.writeFileSync(p, s);
}
edit('mobile-app/www/index.html', [
  ['css/board.css?v=92', 'css/board.css?v=93'],
  ['js/local-server.js?v=134', 'js/local-server.js?v=135'],
  ['js/game.js?v=148', 'js/game.js?v=149'],
  ['js/pve.js?v=35', 'js/pve.js?v=36']
]);
edit('mobile-app/www/sw.js', [['mc-card-battle-v1.3.156', 'mc-card-battle-v1.3.157']]);
edit('desktop-app/package.json', [['"version": "33.44.0"', '"version": "33.45.0"']]);
console.log('bumped to v33.45');
