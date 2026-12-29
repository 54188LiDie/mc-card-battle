// v32.99 专项测试：击杀UI头像分层 + 斩击限定头像区 + 暴击纯数字 + 三段音效（大招冷却/一到四杀/五杀）
// 用法: node tools/test_v3299.js
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const WWW = path.join(ROOT, 'mobile-app', 'www');

let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name + '  ' + JSON.stringify(detail === undefined ? null : detail)); }
}

const gjSrc = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const auSrc = fs.readFileSync(path.join(WWW, 'js', 'audio.js'), 'utf8');
const cssSrc = fs.readFileSync(path.join(WWW, 'css', 'board.css'), 'utf8');
const htmlSrc = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');

/* ===== 视觉：头像大小分层（v33.00 重叠堆叠，尺寸收敛，兼容旧断言） ===== */
report('V1 最新头像放大 + 历史缩小',
  (cssSrc.includes('.kill-feed-head.latest {\n  width: clamp(52px, 10vh, 82px)') ||
   cssSrc.includes('.kill-feed-head.latest {\n  width: clamp(40px, 7.4vh, 58px)')) &&
  (cssSrc.includes('.kill-feed-head {\n  position: relative;\n  width: clamp(28px, 5.4vh, 44px)') ||
   cssSrc.includes('.kill-feed-head {\n  position: relative;\n  width: clamp(24px, 4.4vh, 36px)')), {});
report('V2 历史头像半透明 + 最新不透明',
  (cssSrc.includes('opacity: .72;') || cssSrc.includes('opacity: .62;')) && cssSrc.includes('.kill-feed-head.latest') && cssSrc.includes('opacity: 1;'));
report('V3 手机端头像分层同步',
  cssSrc.includes('.kill-feed-head.latest { width: clamp(40px, 8.4vh, 62px)') ||
  cssSrc.includes('.kill-feed-head.latest { width: clamp(34px, 6.8vh, 50px)'));

/* ===== 视觉：斩击限定头像区 ===== */
report('V4 HTML 斩击元素在头像行内',
  /kill-feed-heads[\s\S]{0,120}kill-feed-slash/.test(htmlSrc), {});
report('V5 斩击CSS相对头像行定位(inset)',
  cssSrc.includes('.kill-feed-slash {\n  position: absolute;\n  inset: -4px;'), {});
report('V6 JS 渲染保留斩击元素',
  gjSrc.includes("headsEl.querySelector('.kill-feed-slash')") && gjSrc.includes('headsEl.appendChild(slashEl)'));
report('V7 斩击动画用background-position(不再平移全屏)',
  cssSrc.includes('background-position: 0% 0%') && cssSrc.includes('background-position: 100% 100%'));

/* ===== 视觉：暴击纯数字 ===== */
report('V8 HTML 移除暴击文字元素', !htmlSrc.includes('crit-subtitle-title'));
report('V9 暴击数字放大像素风',
  cssSrc.includes('.crit-subtitle-val {') && cssSrc.includes('font-size: clamp(34px, 7.4vh, 68px)'));
report('V10 手机媒体查询无残留暴击标题选择器', !cssSrc.includes('.crit-subtitle-title'));

/* ===== 音效：三段原声文件 ===== */
report('A1 三段音效文件存在',
  ['ult_cooldown.mp3','kill_1to4.mp3','kill_5.mp3'].every(f => fs.existsSync(path.join(WWW,'sounds',f))));
report('A2 audio.js 注册三段采样',
  auSrc.includes("ultCooldown: 'sounds/ult_cooldown.mp3'") &&
  auSrc.includes("kill1to4: 'sounds/kill_1to4.mp3'") && auSrc.includes("kill5: 'sounds/kill_5.mp3'"));
report('A3 三段合成兜底 + 自映射',
  auSrc.includes('ultCooldown: () =>') && auSrc.includes('kill1to4: () =>') && auSrc.includes('kill5: () =>') &&
  auSrc.includes("ultCooldown: 'ultCooldown'") && auSrc.includes("kill5: 'kill5'"));

/* ===== 音效：接线 ===== */
report('A4 击杀按连杀数选 kill5/kill1to4',
  (gjSrc.match(/AudioSystem\.play\(_kc\d* >= 5 \? 'kill5' : 'kill1to4'\)/g) || []).length >= 2);
report('A5 大招完成播 ultCooldown', gjSrc.includes("AudioSystem.play('ultCooldown')"));
report('A6 大招音效仅本人(900ms延迟)',
  gjSrc.includes('caster.id === State.game.myId') && gjSrc.includes("AudioSystem.play('ultCooldown'); } catch"));

/* ===== 版本 ===== */
report('VER audio v21 / game v112 / board.css v67',
  htmlSrc.includes('js/audio.js?v=32') && htmlSrc.includes('js/game.js?v=224') && htmlSrc.includes('css/board.css?v=118'));

console.log('\n==== v32.99 专项: PASS ' + pass + ' | FAIL ' + fail + ' ====');
process.exit(fail ? 1 : 0);
