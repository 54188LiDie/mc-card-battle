// v33.11 战斗操作 UI 置顶验证
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');

let pass = 0, fail = 0;
function report(name, ok, extra) {
  console.log((ok ? '✅' : '❌') + ' ' + name + (extra !== undefined ? '  ' + JSON.stringify(extra) : ''));
  if (ok) pass++; else fail++;
}

const bv = read('mobile-app/www/css/battle-v3.css');
const bd = read('mobile-app/www/css/board.css');

// 提取 #game-screen .battle-bottom 块内的 z-index
function blockZ(css, selector) {
  const i = css.indexOf(selector);
  if (i < 0) return null;
  const j = css.indexOf('}', i);
  const m = css.slice(i, j).match(/z-index:\s*(\d+)/);
  return m ? parseInt(m[1], 10) : null;
}
const footerZ = blockZ(bv, '#game-screen .battle-bottom {');
const killFeedZ = blockZ(bd, '.kill-feed {');
const killSubZ = blockZ(bd, '.kill-subtitle {');
const critSubZ = blockZ(bd, '.crit-subtitle {');

report('V1 底部操作栏 z-index 已提升到 78', footerZ === 78, { footerZ });
report('V2 高于击杀浮层 kill-feed(76)', footerZ > killFeedZ, { footerZ, killFeedZ });
report('V3 高于 kill-subtitle(75)', footerZ > killSubZ, { footerZ, killSubZ });
report('V4 高于 crit-subtitle(74)', footerZ > critSubZ, { footerZ, critSubZ });
report('V5 低于弹窗(80)/运镜(9000) 不破坏模态', footerZ < 80 && footerZ < 9000);

// index.html 确认按钮都在 footer.battle-bottom 内
const idx = read('mobile-app/www/index.html');
const footerStart = idx.indexOf('<footer class="battle-bottom"');
const footerEnd = idx.indexOf('</footer>', footerStart);
const footerHtml = idx.slice(footerStart, footerEnd);
['btn-move', 'btn-charge', 'btn-dodge', 'btn-attack', 'skills-bar', 'skill-confirm-bar'].forEach(function (id) {
  report('V6 操作按钮 ' + id + ' 在置顶栏内', footerHtml.indexOf('id="' + id + '"') >= 0);
});

console.log('\nTOTAL ' + pass + '/' + (pass + fail));
process.exit(fail ? 1 : 0);
