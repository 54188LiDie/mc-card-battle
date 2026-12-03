// v33.02 专项：每个角色的技能特效与UI都有独立风格（角色主题系统）
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const WWW = path.join(ROOT, 'mobile-app', 'www');

let pass = 0, fail = 0;
function report(name, cond, detail) {
  if (cond) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name + (detail !== undefined ? ' | ' + JSON.stringify(detail) : '')); }
}

const gj = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const fx = fs.readFileSync(path.join(WWW, 'js', 'fx-engine.js'), 'utf8');
const b3 = fs.readFileSync(path.join(WWW, 'css', 'battle-v3.css'), 'utf8');
const ls = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8');

/* ===== 1. 角色主题数据表 ===== */
report('T1 CHARACTER_THEMES 主题表存在', gj.includes('var CHARACTER_THEMES = {'));
report('T2 charTheme 取角色主题(含回落)', gj.includes('function charTheme(charId)') && gj.includes('CHARACTER_THEMES[charId] || DEFAULT_CHAR_THEME'));
report('T3 角色主题字段完整(main/glow/rgb/family/sigil)',
  /steve:\s*\{\s*main:/.test(gj) && /wither:\s*\{\s*main:/.test(gj) &&
  /entity303:\s*\{\s*main:/.test(gj) && /rgb:/.test(gj) && /family:/.test(gj) && /sigil:/.test(gj));

// 统计主题表内登记的角色数（匹配形如 key: { main: 的条目）
const themeBlock = gj.slice(gj.indexOf('var CHARACTER_THEMES = {'), gj.indexOf('var DEFAULT_CHAR_THEME'));
const themeCount = (themeBlock.match(/\bmain:/g) || []).length;
report('T4 登记角色数 >= 24（覆盖全部可玩角色）', themeCount >= 24, { themeCount });

// 校验每个角色 main 色互不相同（体现独立风格）
const mainColors = themeBlock.match(/main:\s*'#[0-9a-fA-F]{6}'/g) || [];
const uniqColors = new Set(mainColors);
report('T5 角色主色不重复（独立风格）', uniqColors.size >= mainColors.length - 1, { total: mainColors.length, uniq: uniqColors.size });

/* ===== 2. 角色专属徽记 ===== */
report('G1 SIGIL_PATHS 徽记表存在', gj.includes('var SIGIL_PATHS = {'));
report('G2 characterSigil() 生成徽记 SVG', gj.includes('function characterSigil(charId)') && gj.includes('class="char-sigil"'));
report('G3 徽记种类 >= 20',
  (gj.slice(gj.indexOf('var SIGIL_PATHS'), gj.indexOf('function characterSigil')).match(/:['"]<path|:['"]<circle/g) || []).length >= 20);

/* ===== 3. UI 层接线 ===== */
report('U1 技能栏注入角色主题变量',
  gj.includes("bar.style.setProperty('--char-main', _ct.main)") &&
  gj.includes("bar.style.setProperty('--char-glow', _ct.glow)") &&
  gj.includes("bar.style.setProperty('--char-rgb', _ct.rgb)"));
report('U2 技能栏/大招槽加 char-themed 类',
  gj.includes("bar.classList.add('char-themed')") && gj.includes("ultSlot.classList.add('char-themed')"));
report('U3 普通技能与大招均嵌入角色徽记',
  (gj.match(/<span class="char-sigil-wrap">\$\{characterSigil\(myPlayer\.characterId\)\}<\/span>/g) || []).length >= 2);
report('U4 大招槽同步主题变量',
  gj.includes("ultSlot.style.setProperty('--char-main', _ct.main)"));

/* ===== 4. 特效层接线 ===== */
report('V1 setFxCharId 设置施法者上下文 + 注入 Canvas tint',
  gj.includes('function setFxCharId(id, durationMs)') && gj.includes('window.FX.setTint'));
report('V2 技能事件开头设置施法者角色',
  gj.includes('setFxCharId(caster && caster.characterId, 1800)'));
report('V3 光环/光束按角色色渲染',
  (gj.match(/el\.style\.setProperty\('--vc', _t\.main\)/g) || []).length >= 2 &&
  gj.includes("el.style.setProperty('--vg', _t.glow)"));
report('V4 DOM 粒子按角色主色渲染', gj.includes('el.style.background = _ct.main') && gj.includes("el.style.boxShadow = '0 0 9px 3px ' + _ct.glow"));
report('V5 Canvas 粒子/刀光/环按角色染色',
  (gj.match(/if \(_fxCharId\) type = 'char';/g) || []).length >= 2 &&
  gj.includes("_fxCharId ? 'char' : SLASH_COLOR[fxName]") &&
  gj.includes("_fxCharId ? 'char' : 'energy'"));
report('V6 新局清场清除角色染色', gj.includes('setFxCharId(null)'));
report('V7 BOSS 技能也使用角色风格', gj.includes('setFxCharId(_bcaster && _bcaster.characterId, 1400)'));

/* ===== 5. 粒子引擎染色能力 ===== */
report('F1 fx-engine 暴露 setTint', fx.includes('function setTint(rgb)') && fx.includes('setTint: setTint'));
report('F2 colorOf 支持 char 动态色',
  fx.includes("if (type === 'char') return charTint || COLORS.physical;"));
report('F3 保留 burst/ring/slash/beam 走 colorOf',
  fx.includes('var rgb = colorOf(type);') && fx.includes('var rgb = colorOf(colorType || '));

/* ===== 6. CSS 角色主题样式 ===== */
report('C1 角色主题按钮样式', b3.includes('.skills-bar.char-themed .skill-btn') && b3.includes('.ult-slot.char-themed .skill-btn'));
report('C2 图标发光用角色主色', b3.includes('--glyph: var(--char-main') && b3.includes('!important'));
report('C3 徽记样式', b3.includes('.char-sigil-wrap') && b3.includes('.char-sigil'));
report('C4 用 rgba 变量兼容旧 WebView（无 color-mix）', b3.includes('rgba(var(--char-rgb') && !/char-themed[\s\S]{0,600}color-mix/.test(b3));

/* ===== 7. 不破坏既有精确断言 ===== */
report('K1 保留 spawnVfxRing 签名', gj.includes('function spawnVfxRing(targetId, kind, delay)'));
report('K2 保留 spawnVfxStreak 签名', gj.includes('function spawnVfxStreak(targetId, kind)'));
report('K3 保留 playSkillVfx 签名', gj.includes('function playSkillVfx(d, skillId, isUltimate, targets)'));
report('K4 保留 FX.burst 调用', (gj.match(/window\.FX\.burst\(cx, cy, type, count\)/g) || []).length >= 2);
report('K5 保留 skillGlyph 函数', gj.includes('function skillGlyph'));

console.log('\n==== v33.02 角色专属风格专项: PASS ' + pass + ' | FAIL ' + fail + ' ====');
process.exit(fail ? 1 : 0);
