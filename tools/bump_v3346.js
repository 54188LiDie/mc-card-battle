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
  ['css/board.css?v=93', 'css/board.css?v=96'],
  ['js/local-server.js?v=135', 'js/local-server.js?v=142'],
  ['js/game.js?v=149', 'js/game.js?v=156'],
  ['js/pve.js?v=36', 'js/pve.js?v=41'],
  ['js/audio.js?v=23', 'js/audio.js?v=24']
]);
edit('mobile-app/www/sw.js', [['mc-card-battle-v1.3.157', 'mc-card-battle-v1.3.159']]);
edit('desktop-app/package.json', [['"version": "33.45.0"', '"version": "33.47.0"']]);
console.log('bumped to v33.46');
