const fs = require('fs');
const s = fs.readFileSync('mobile-app/www/js/pve.js', 'utf8');
const re = /shape:\s*\[([^\]]+)\]/g;
let m, i = 0;
while ((m = re.exec(s))) {
  i++;
  const rows = [...m[1].matchAll(/'([01]+)'/g)].map(a => a[1]);
  let left = 0;
  rows.forEach(r => { if (r[0] === '0') left++; if (r[1] === '0') left++; });
  if (left > 0) console.log('shape#' + i, 'w=' + rows[0].length, 'h=' + rows.length, 'leftZeros=' + left, rows.join('|'));
}
console.log('total shapes', i);
