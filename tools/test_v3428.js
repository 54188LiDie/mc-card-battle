/* v34.28 专项：被湮灭之息命中的角色周身少量黑色雾气特效
 * 用法: node tools/test_v3428.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const WWW = path.join(ROOT, 'mobile-app', 'www');
let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name + (detail !== undefined ? ' | ' + JSON.stringify(detail) : '')); }
}

const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const sw = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');
const gm = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const ls = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8');
const bc = fs.readFileSync(path.join(WWW, 'css', 'board.css'), 'utf8');
const gradle = fs.readFileSync(path.join(ROOT, 'mobile-app', 'android', 'app', 'build.gradle'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'desktop-app', 'package.json'), 'utf8'));

/* ===== A. 版本串 ===== */
report('A1 版本串 bump v34.28+',
  /js\/game\.js\?v=(21[89]|2[23][0-9])/.test(html) &&
  /css\/board\.css\?v=1[12][0-9]/.test(html) &&
  /mc-card-battle-v1\.3\.24[2-9]|mc-card-battle-v1\.3\.2[5-9][0-9]/.test(sw) &&
  /v34\.(2[89]|3[0-9]) · 点击检查更新|v1\.0(?:\.\d+)? · 点击检查更新/.test(html) &&
  /^1\.0(?:\.\d+)?$/.test(pkg.version) &&
  /versionCode (343[0-9]|344[0-9]|3[5-9][0-9]{2}|[1-9][0-9]{2,})\b|versionCode (10[0-9])/.test(gradle) && /versionName "(34\.3[0-9]|1\.0(?:\.\d+)?)"/.test(gradle));

/* ===== B. 前端棋子周身黑雾 class 链路 ===== */
report('B1 renderPieces 按 nihil_breath 状态注入黑雾 class',
  /const nihilMistCls = _et\.has\('nihil_breath'\) \? 'nihil-mist-aura' : '';/.test(gm) &&
  /\$\{nihilMistCls\}`\.trim\(\)/.test(gm) &&
  /const _et = _effectTypeSet\(p\);/.test(gm));

report('B2 保留一次性湮灭之息命中黑雾演出（不破坏 v34.10）',
  /ev === 'null_nihil_apply'/.test(gm) &&
  /spawnNullMistOn\(d\.targetId, 110, 700\)/.test(gm) &&
  /spawnNullMistOn\(d\.targetId, 150, 800\)/.test(gm));

report('B3 黑雾随棋子渲染，视野外随 vision-hidden 自动隐藏且局末无残留',
  /const visionClass = visionHidden \? 'vision-hidden' : '';/.test(gm) &&
  /\.piece\.vision-hidden/.test(fs.readFileSync(path.join(WWW, 'css', 'style.css'), 'utf8')) &&
  !/nihil-mist-aura[\s\S]{0,200}setInterval/.test(gm));

/* ===== C. CSS 少量黑色雾气样式 ===== */
report('C1 两个周身黑雾团伪元素 + 暗色径向渐变',
  /\.piece\.nihil-mist-aura::before,\s*\n\s*\.piece\.nihil-mist-aura::after/.test(bc) &&
  /background: radial-gradient\(circle, rgba\(18, 16, 26, \.74\)/.test(bc) &&
  /filter: blur\(2px\)/.test(bc) &&
  /z-index: 0/.test(bc));

report('C2 黑雾轻量漂浮动画 + 减少动态效果兼容',
  /animation: nihilMistFloatA 2\.8s ease-in-out infinite/.test(bc) &&
  /animation: nihilMistFloatB 3\.6s ease-in-out infinite/.test(bc) &&
  /@keyframes nihilMistFloatA/.test(bc) &&
  /@keyframes nihilMistFloatB/.test(bc) &&
  /prefers-reduced-motion[\s\S]{0,120}\.piece\.nihil-mist-aura::before/.test(bc));

/* ===== D. 服务端湮灭之息状态生命周期 ===== */
report('D1 服务端 addNihilBreath 写入 nihil_breath 状态并下发 fx',
  /e = \{ type: 'nihil_breath', stacks: 0, srcId: srcId, label: '湮灭之息' \};/.test(ls) &&
  /broadcastFx\(room, \{ event: 'null_nihil_apply', targetId: target\.id, stacks: e\.stacks \}\)/.test(ls));

report('D2 引爆后清除状态（前端黑雾随之消失）',
  /target\.effects = target\.effects\.filter\(function \(e\) \{ return !\(e && e\.type === 'nihil_breath'\); \}\);/.test(ls));

/* ===== E. 判定逻辑行为验证 ===== */
(function () {
  const m = gm.match(/const nihilMistCls = _et\.has\('nihil_breath'\) \? 'nihil-mist-aura' : '';/);
  report('E0 成功提取黑雾 class 判定', !!m);
  if (!m) return;
  const calc = new Function('_et', m[0] + '\nreturn nihilMistCls;');
  report('E1 带湮灭之息 → 黑雾 class；无湮灭之息 → 空',
    calc(new Set(['nihil_breath'])) === 'nihil-mist-aura' &&
    calc(new Set(['burn', 'vulnerable'])) === '' &&
    calc(new Set()) === '');
})();

console.log('\n==== v34.28 湮灭之息周身黑雾专项：' + pass + ' PASS / ' + fail + ' FAIL ====');
process.exit(fail ? 1 : 0);
