// v33.87 作者工具资源缓存串递增：points.js v2→v3、style.css v16→v17、sw 1.3.199→1.3.200
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');

function replace(rel, pairs, required) {
  const p = path.join(ROOT, rel);
  if (!fs.existsSync(p)) return;
  let s = fs.readFileSync(p, 'utf8');
  pairs.forEach(([a, b]) => {
    if (required && !s.includes(a)) throw new Error(rel + ' missing: ' + a);
    s = s.split(a).join(b);
  });
  fs.writeFileSync(p, s);
}

const htmlPairs = [
  ['css/style.css?v=16', 'css/style.css?v=17'],
  ['js/points.js?v=2', 'js/points.js?v=3']
];
const wwwFiles = ['mobile-app/www/index.html', 'mobile-app/android/app/src/main/assets/public/index.html',
  'desktop-app/www/index.html', 'cloud/www/index.html', 'public/index.html'];
wwwFiles.forEach(f => replace(f, htmlPairs, f === 'mobile-app/www/index.html'));

replace('mobile-app/www/sw.js', [['mc-card-battle-v1.3.199', 'mc-card-battle-v1.3.200']], true);
['mobile-app/android/app/src/main/assets/public', 'desktop-app/www', 'cloud/www', 'public'].forEach(d => {
  const src = path.join(ROOT, 'mobile-app/www/sw.js');
  const dst = path.join(ROOT, d, 'sw.js');
  if (fs.existsSync(src) && fs.existsSync(path.dirname(dst))) fs.copyFileSync(src, dst);
});

const pairs = [
  ['mc-card-battle-v1.3.199', 'mc-card-battle-v1.3.200'],
  ['css/style.css?v=16', 'css/style.css?v=17'],
  ['style.css?v=16', 'style.css?v=17'],
  ['js/points.js?v=2', 'js/points.js?v=3'],
  ['points.js?v=2', 'points.js?v=3'],
  ['1\\.3\\.199', '1\\.3\\.200'],
  ['1.3.199', '1.3.200']
];
fs.readdirSync(path.join(ROOT, 'tools')).filter(f => f.endsWith('.js')).forEach(f => {
  if (f === 'bump_v3387_author.js') return;
  replace(path.join('tools', f), pairs, false);
});
console.log('v33.87 author asset bump done');
