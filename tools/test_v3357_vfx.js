/* v33.63 全角色特效精致化专项测试 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS ' + name); }
  else { fail++; console.log('FAIL ' + name + (detail ? ' | ' + JSON.stringify(detail) : '')); }
}

const gj = fs.readFileSync(path.join(ROOT, 'mobile-app/www/js/game.js'), 'utf8');
const css = fs.readFileSync(path.join(ROOT, 'mobile-app/www/css/battle-v3.css'), 'utf8');
const ls = fs.readFileSync(path.join(ROOT, 'mobile-app/www/js/local-server.js'), 'utf8');

// --- 主题全覆盖 ---
const defsBlock = (ls.match(/const CHARACTER_DEFINITIONS = \{([\s\S]*?)\n  \};/) || [])[1] || '';
const chars = [...defsBlock.matchAll(/^  '([a-z_0-9]+)':\s*\{\s*id:/gm)].map(m => m[1]);
const themesBlock = (gj.match(/var CHARACTER_THEMES = \{([\s\S]*?)\n  \};/) || [])[1] || '';
const themes = [...themesBlock.matchAll(/(?:^|\n)\s*'?(?:[a-z_0-9]+)'?:\s*\{ main:/g)].length;
report('T1 全部角色都有专属主题（' + chars.length + ' 角色 / ' + themes + ' 主题）',
  chars.length >= 36 && themes >= 36, { chars: chars.length, themes });
report('T2 新补角色主题齐全（v34.10 含 lidie1/null_lord）',
  ['tv_yi', 'banana_cat', 'puffer_joe', 'mustard', 'snake_him', 'lidie1', 'null_lord'].every(id => themesBlock.includes(id + ':')),
  ['tv_yi', 'banana_cat', 'puffer_joe', 'mustard', 'snake_him', 'lidie1', 'null_lord'].filter(id => !themesBlock.includes(id + ':')));

// --- JS 特效逻辑 ---
report('F1 角色专属符号表覆盖全部 sigil',
  /var SIGIL_GLYPH = \{[\s\S]{0,900}\};/.test(gj) && gj.includes("code:'⌘'") && gj.includes("trident:'🔱'") && gj.includes("puppet:'🗿'"));
report('F2 施法者符文阵/光柱/符号升腾三合一函数',
  /function spawnCasterSigil\(casterId, theme, isUltimate\)/.test(gj) &&
  /'vfx-rune'/.test(gj) && /'vfx-pillar'/.test(gj) && /'vfx-sigil-rise'/.test(gj));
report('F3 命中十字冲击函数',
  /function spawnHitCross\(targetId, theme, kind, isUltimate, idx\)/.test(gj) && gj.includes("'vfx-hit-cross'"));
report('F4 playSkillVfx 统一入口调用三层演出（全角色受益）',
  /playSkillVfx\(d, skillId, isUltimate, targets\)/.test(gj) &&
  /spawnCasterSigil\(d\.playerId, theme, isUltimate\)/.test(gj) &&
  /spawnHitCross\(t\.id, theme, kind, isUltimate, idx\)/.test(gj));
report('F5 角色主题从施法者 playerId 直接取，避免并发污染',
  /var caster = \(State\.game\.players \|\| \[\]\)\.find/.test(gj) &&
  /charTheme\(caster && \(caster\.characterId/.test(gj));

// --- 铁律：坐标 / 缩放 / 清场 ---
report('R1 坐标走 pieceCenterInLayer（屏幕空间已含 zoom）',
  /var c = pieceCenterInLayer\(casterId\)/.test(gj) && /var c = pieceCenterInLayer\(targetId\)/.test(gj));
report('R2 节点走 fxTake/parkLater 对象池，可跨局清场',
  /var rune = fxTake\(layer\)/.test(gj) && /parkLater\(rune,/.test(gj) &&
  /var pillar = fxTake\(layer\)/.test(gj) && /parkLater\(pillar,/.test(gj) &&
  /var cross = fxTake\(layer\)/.test(gj) && /parkLater\(cross,/.test(gj));
report('R3 未用 innerHTML 破坏特效层',
  !/\$\('effects-layer'\)\.innerHTML\s*=/.test(gj) && !/getElementById\('effects-layer'\)\.innerHTML\s*=/.test(gj));

// --- CSS 动画与缩放铁律 ---
['vfxRuneSpin', 'vfxRuneCounter', 'vfxPillarRise', 'vfxSigilRise', 'vfxCrossH', 'vfxCrossV'].forEach((k, i) => {
  report('C' + (i + 1) + ' 关键帧 @' + k, css.includes('@keyframes ' + k));
});
report('C7 四类特效节点样式齐全',
  ['.vfx-rune {', '.vfx-pillar {', '.vfx-sigil-rise {', '.vfx-hit-cross {'].every(s => css.includes(s)));
report('C8 长度缩放只走 --fxm，未乘 --fxz（铁律）',
  /scale\(calc\([^)]*var\(--fxm\)\)/.test(css) &&
  !/calc\([^)]*--fxz[^)]*--fxm/.test(css) && !/calc\([^)]*--fxm[^)]*--fxz/.test(css));
report('C9 reduced-motion 降级存在',
  /prefers-reduced-motion: reduce/.test(css) && /\.vfx-rune[\s\S]{0,120}animation-duration/.test(css));
report('C10 CSS 括号平衡',
  (css.match(/\{/g) || []).length === (css.match(/\}/g) || []).length);

console.log('全角色特效专项: ' + pass + '/' + (pass + fail));
process.exit(fail ? 1 : 0);
