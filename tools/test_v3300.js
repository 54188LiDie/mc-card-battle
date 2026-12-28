// v33.00 专项测试：程序化 Canvas 粒子引擎 + 素材库删除 + 自绘技能图标 + 击杀范围收敛
// 用法: node tools/test_v3300.js
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const WWW = path.join(ROOT, 'mobile-app', 'www');

let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name + '  ' + JSON.stringify(detail === undefined ? null : detail)); }
}
const gj = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const fx = fs.existsSync(path.join(WWW, 'js', 'fx-engine.js'))
  ? fs.readFileSync(path.join(WWW, 'js', 'fx-engine.js'), 'utf8') : '';
const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(WWW, 'css', 'board.css'), 'utf8');
const cssBV = fs.readFileSync(path.join(WWW, 'css', 'battle-v3.css'), 'utf8');
const au = fs.readFileSync(path.join(WWW, 'js', 'audio.js'), 'utf8');

/* ==================== Canvas 粒子引擎 ==================== */
report('FX1 fx-engine.js 存在且暴露 window.FX',
  fx.includes('global.FX = {') && fx.includes('requestAnimationFrame(loop)'), {});
report('FX2 对象池 + 粒子硬上限（防卡顿）',
  fx.includes('var pool = []') && fx.includes('PARTICLE_CAP = 260') && fx.includes('if (live.length >= PARTICLE_CAP)'), {});
report('FX3 无活跃粒子即停 rAF（省电）',
  fx.includes('running = false; lastTs = 0;') && fx.includes('if (live.length)'), {});
report('FX4 程序化绘制 API：burst/slash/tornado/beam/ring',
  ['function burst', 'function slash', 'function tornado', 'function beam', 'function ring'].every(k => fx.includes(k)), {});
report('FX5 发光圆预渲染缓存（避免每帧建渐变）',
  fx.includes('function glowSprite') && fx.includes('glowCache[rgb]'), {});
report('FX6 DPR 上限 1.25（v33.95 轻量化，填充率控制）',
  fx.includes('Math.min(global.devicePixelRatio || 1, FX_LITE.dpr)') && fx.includes('dpr: 1.25'), {});

/* ==================== 素材库删除 ==================== */
report('AS1 images/fx 素材目录已删除',
  !fs.existsSync(path.join(WWW, 'images', 'fx')), {});
report('AS2 game.js 无图片素材引用',
  !/["']images\/fx\//.test(gj), {});
report('AS3 CSS 无 tornado_sheet / fx 图片引用',
  !css.includes('tornado_sheet.png') && !/url\([^)]*images\/fx\//.test(css), {});
report('AS4 雪碧图逐帧 setInterval 已移除',
  (gj.match(/_spriteTimers\.push\(timer\)/g) || []).length === 0, {});
report('AS5 粒子函数改走 Canvas 引擎',
  gj.includes('window.FX.burst(cx, cy, type, count)') && gj.includes('window.FX.slash(cx, cy'), {});

/* ==================== 自绘技能图标 ==================== */
report('GL1 自绘图标函数 + 语义分类表',
  gj.includes('function skillGlyph') && gj.includes('var GLYPH_SHAPES') && gj.includes('function glyphKind'), {});
report('GL2 程序化 SVG 发光图形（非 emoji 文本）',
  gj.includes('<svg class="glyph-glyph') && cssBV.includes('.glyph-glyph') && cssBV.includes('@keyframes glyphPulse'), {});
report('GL3 技能按钮接入自绘图标',
  gj.includes('class="skill-icon skill-glyph"') && (gj.match(/skillGlyph\(/g) || []).length >= 4, {});
report('GL4 弹出图标改自绘 + 能量环粒子',
  gj.includes("el.className = 'skill-icon-popup skill-glyph'") && gj.includes('window.FX.ring(cx, cy'), {});
report('GL5 保留技能图标映射表（向后兼容）',
  gj.includes("'flame_slash': '🔥'") && gj.includes("'awaken': '💜'"), {});

/* ==================== 击杀范围收敛 ==================== */
report('KD1 头像重叠堆叠（负 margin + 宽度上限）',
  css.includes('max-width: min(66vw, 340px)') && css.includes('margin-left: clamp(-14px'), {});
report('KD2 连杀头像上限收敛至4',
  gj.includes('_killFeed.heads.length > 4'), {});
report('KD3 最新头像尺寸收敛（58px上限）',
  css.includes('width: clamp(40px, 7.4vh, 58px)'), {});

/* ==================== 接线 ==================== */
report('IO1 index 引入 fx-engine + canvas',
  html.includes('js/fx-engine.js?v=9') && html.includes('id="fx-canvas"'), {});
report('IO2 game init 初始化引擎 + resize 同步',
  gj.includes('window.FX.init(); window.FX.resize();') && gj.includes('window.FX.resize()'), {});
report('IO3 缩放同步粒子倍率',
  gj.includes('window.FX.setScale(State.zoomLevel || 1)'), {});
report('IO4 新局清场 Canvas',
  gj.includes('window.FX.init(); window.FX.clear();'), {});
report('IO5 手机媒体查询同步重叠样式',
  css.includes('.kill-feed-heads { max-width: 72vw; }'), {});

console.log('----');
console.log(`v33.00 TOTAL ${pass + fail} | PASS ${pass} | FAIL ${fail}`);
process.exit(fail === 0 ? 0 : 1);
