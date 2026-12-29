/**
 * v32.76 专项测试：修复史蒂夫贴图遮挡
 *
 * 根因：S5 起棋子统一用角色贴图（.piece-body.piece-img）直接呈现，
 * 但 board.css 里旧的「图案皮肤」装饰伪元素没有清理，其中
 *   .piece.char-steve .piece-body::before  → 18×10px 橙色矩形（旧皮肤头发），
 *   z-index:1 绝对定位在 top:3px，正好盖住史蒂夫贴图的脸。
 * 其它旧皮肤（skin-default / skin-steve-diamond / char-golem_golden /
 * skin-zombie / skin-skeleton）的 ::before/::after 同样会盖住贴图。
 *
 * 修复：在贴图棋子上统一禁用这些装饰伪元素（!important 压过更高特异性）。
 * 建筑棋子 .piece.building .piece-body 不带 piece-img 类，不受影响。
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');

const results = [];
function report(name, ok, detail) {
  results.push({ name, ok });
  console.log((ok ? 'PASS' : 'FAIL') + ' | ' + name + (detail !== undefined ? ' | ' + JSON.stringify(detail) : ''));
}

const boardCss = fs.readFileSync(path.join(ROOT, 'mobile-app/www/css/board.css'), 'utf8');
const htmlSrc = fs.readFileSync(path.join(ROOT, 'mobile-app/www/index.html'), 'utf8');
const swSrc = fs.readFileSync(path.join(ROOT, 'mobile-app/www/sw.js'), 'utf8');

/* ============ S 系列：静态 ============ */
report('S1 版本 bump（board.css?v=118 / sw 1.3.249）',
  htmlSrc.includes('board.css?v=118') && swSrc.includes('1.3.249'));

report('S2 旧皮肤装饰仍在（史蒂夫 ::before 橙色头发块 / 金傀儡 ::after 等）',
  boardCss.includes('.piece.char-steve .piece-body::before') &&
  boardCss.includes('background: #f4a460;') &&
  boardCss.includes('.piece.char-golem_golden .piece-body::after'));

report('S3 贴图棋子禁用规则存在（::before + ::after，content/display 双重 !important）',
  /\.piece-body\.piece-img::before,\s*\.piece-body\.piece-img::after\s*\{[^}]*content:\s*none\s*!important;[^}]*display:\s*none\s*!important;/s.test(boardCss));

// 禁用规则必须位于所有旧皮肤装饰规则之后（CSS 层叠），且带 !important 压过
// .piece.char-X .piece-body::before 的 (0,3,1) 特异性
const skinLast = Math.max(
  boardCss.lastIndexOf('.piece.char-steve .piece-body::before'),
  boardCss.lastIndexOf('.piece.skin-skeleton .piece-body::before'),
  boardCss.lastIndexOf('.piece.char-golem_golden .piece-body::after')
);
const disableAt = boardCss.indexOf('.piece-body.piece-img::before');
report('S4 禁用规则位于旧皮肤规则之后 + 注释标明 v32.76 与建筑例外',
  skinLast > 0 && disableAt > skinLast &&
  boardCss.includes('v32.76 修复史蒂夫贴图遮挡') &&
  boardCss.includes('.piece.building .piece-body 不带 piece-img 类'));

report('S5 建筑棋子伪元素未被误伤（仍保留 ::before/::after 定义）',
  boardCss.includes('.piece.building .piece-body::before') &&
  boardCss.includes('.piece.building .piece-body::after'));

report('S6 史蒂夫贴图文件存在且棋子 className 仍带 char-steve',
  fs.existsSync(path.join(ROOT, 'mobile-app/www/images/steve.png')) &&
  fs.readFileSync(path.join(ROOT, 'mobile-app/www/js/game.js'), 'utf8')
    .includes('`char-${p.characterId}`'));

/* ============ 汇总 ============ */
const pass = results.filter(r => r.ok).length;
console.log('\n==== ' + pass + '/' + results.length + ' 通过 ====');
if (pass !== results.length) {
  console.log('FAILED: ' + results.filter(r => !r.ok).map(r => r.name).join(' | '));
  process.exit(1);
}
