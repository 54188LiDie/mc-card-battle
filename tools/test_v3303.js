// v33.03 专项：①「叮」音效改为大招冷却完成时播放 ②皮肤常驻光环 ③技能图标流转特效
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
const b3 = fs.readFileSync(path.join(WWW, 'css', 'battle-v3.css'), 'utf8');
const bd = fs.readFileSync(path.join(WWW, 'css', 'board.css'), 'utf8');

/* ============ 1. 「叮」音效时机：使用时不播，冷却完成时播 ============ */
report('S1 使用大招处已移除 900ms 播放 ultCooldown',
  !/setTimeout\(function \(\) \{ try \{ AudioSystem\.play\('ultCooldown'\)/.test(gj));
report('S2 使用大招分支保留运镜注释说明改动',
  gj.includes('v33.03「叮」音效改为「大招冷却完成」那一刻播放'));
report('S3 存在大招CD监听状态变量 _ultCdPrev',
  gj.includes('var _ultCdPrev = null'));
report('S4 提供重置函数 resetUltCooldownWatch',
  gj.includes('function resetUltCooldownWatch() { _ultCdPrev = null; }'));
report('S5 新局清场调用重置(避免误响)',
  gj.includes('resetUltCooldownWatch()') && /resetUltCooldownWatch\(\); \} catch/.test(gj));
// CD 由 >0 → 0 才播放
const cdSnippet = gj.slice(
  gj.indexOf("if (ultUltimate.id !== 'awaken')"),
  gj.indexOf("if (ultUltimate.id !== 'awaken')") + 600
);
report('S6 检测 CD 由>0变为0时播放叮',
  /_ultCdPrev\.cd > 0 && ucd === 0/.test(cdSnippet) && /AudioSystem\.play\('ultCooldown'\)/.test(cdSnippet));
report('S7 同一大招 id 才触发(换角色不误响)',
  /_ultCdPrev\.id === ultUltimate\.id/.test(cdSnippet));
report('S8 每帧更新 CD 基线',
  /_ultCdPrev = \{ id: ultUltimate\.id, cd: ucd \}/.test(cdSnippet));
report('S9 觉醒大招(awaken)不参与CD监听',
  cdSnippet.includes("ultUltimate.id !== 'awaken'"));
report('S10 audio.js 仍注册 ultCooldown 采样与合成兜底', (() => {
  const au = fs.readFileSync(path.join(WWW, 'js', 'audio.js'), 'utf8');
  return au.includes("ultCooldown: 'sounds/ult_cooldown.mp3'") && au.includes("ultCooldown: 'ultCooldown'");
})());

/* ============ 2. 皮肤常驻光环 ============ */
report('P1 皮肤光环主题表存在', gj.includes('var SKIN_AURA_THEMES = {'));
const skinBlock = gj.slice(gj.indexOf('var SKIN_AURA_THEMES = {'), gj.indexOf('var DEFAULT_SKIN_AURA'));
report('P2 覆盖全部4款皮肤', (skinBlock.match(/'skin-[a-z-]+':/g) || []).length >= 4,
  { count: (skinBlock.match(/'skin-[a-z-]+':/g) || []).length });
report('P3 每款皮肤有独立主色/光晕/rgb',
  /main:/.test(skinBlock) && /glow:/.test(skinBlock) && /rgb:/.test(skinBlock) && /spark:/.test(skinBlock));
report('P4 默认皮肤光环回落', gj.includes('var DEFAULT_SKIN_AURA = {'));
report('P5 skinAuraTheme 查询函数', gj.includes('function skinAuraTheme(skinId)'));
report('P6 skinAuraHtml 生成光环HTML',
  gj.includes('function skinAuraHtml(skinId)') && gj.includes('class="skin-aura"') && gj.includes('sa-spark'));
report('P7 棋子渲染注入皮肤光环',
  gj.includes("${p.equippedSkin ? skinAuraHtml(p.equippedSkin) : ''}"));
report('P8 光环注入在 piece-body 之前(贴图在上层)', (() => {
  const i = gj.indexOf('${p.equippedSkin ? skinAuraHtml');
  const j = gj.indexOf('${pieceBodyHTML}', i);
  return i > 0 && j > i;
})());
// CSS
report('P9 board.css 光环样式定义',
  bd.includes('.skin-aura {') && bd.includes('.sa-ring-a') && bd.includes('.sa-ring-b') && bd.includes('.sa-spark'));
report('P10 光环旋转/光点呼吸动画',
  bd.includes('@keyframes saSpin') && bd.includes('@keyframes saSparkPulse'));
report('P11 光环颜色用 CSS 变量(按皮肤主题染色)',
  bd.includes('var(--sa-main') && bd.includes('var(--sa-glow') && bd.includes('var(--sa-rgb'));
report('P12 光点半径基于 cell-size 非自身宽度',
  /translateX\(calc\(var\(--cell-size, 50px\) \* 0\.52\)\)/.test(bd));
report('P13 减少动画偏好下关闭光环',
  /prefers-reduced-motion[\s\S]{0,200}\.skin-aura[\s\S]{0,120}animation: none/.test(bd));
report('P14 保留原有命中触发式皮肤特效',
  gj.includes("d.skinId === 'skin-enderdragon-mcwar'") && gj.includes('spawnSkinOrbitFx'));

/* ============ 3. 技能图标流转特效 ============ */
report('I1 流转动画关键帧存在', b3.includes('@keyframes skillIconFlow'));
report('I2 图标::before 外圈流转环',
  b3.includes('.char-themed .skill-btn .skill-icon::before') && b3.includes('skillIconFlow 3.4s'));
report('I3 图标::after 内圈反向点环',
  b3.includes('.char-themed .skill-btn .skill-icon::after') && b3.includes('infinite reverse'));
report('I4 流转色跟随角色主题变量',
  /border-top-color: var\(--char-main/.test(b3) && /border-right-color: var\(--char-glow/.test(b3));
report('I5 大招流转更快更亮',
  b3.includes('.char-themed .skill-btn.ultimate .skill-icon::before') && b3.includes('animation-duration: 2.2s'));
report('I6 冷却中暂停流转',
  b3.includes('.char-themed .skill-btn.on-cooldown .skill-icon::before') && b3.includes('animation-play-state: paused'));
report('I7 图标建立层叠上下文(光环不遮挡图标)',
  /\.char-themed \.skill-btn \.skill-icon \{[\s\S]{0,120}isolation: isolate/.test(b3));
report('I8 减少动画偏好下关闭流转',
  /prefers-reduced-motion[\s\S]{0,320}skill-icon::before/.test(b3));
report('I9 保留 glyphPulse 原图标呼吸',
  b3.includes('@keyframes glyphPulse') && b3.includes('@keyframes glyphPulseUlt'));

/* ============ 4. 不破坏既有 ============ */
report('K1 保留角色主题表', gj.includes('var CHARACTER_THEMES = {') && gj.includes('function charTheme'));
report('K2 保留 setFxCharId', gj.includes('function setFxCharId'));
report('K3 保留 skillGlyph', gj.includes('function skillGlyph'));
report('K4 保留棋子贴图渲染', gj.includes('class="piece-body piece-img"'));

console.log('\n==== v33.03 专项: PASS ' + pass + ' | FAIL ' + fail + ' ====');
process.exit(fail ? 1 : 0);
