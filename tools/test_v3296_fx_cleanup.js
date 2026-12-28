// v32.96 专项测试：特效/字幕残留清理与帧率优化
// 用法: node tools/test_v3296_fx_cleanup.js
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
const boardCss = fs.readFileSync(path.join(WWW, 'css', 'board.css'), 'utf8');
const fxSrc = fs.existsSync(path.join(WWW, 'js', 'fx-engine.js'))
  ? fs.readFileSync(path.join(WWW, 'js', 'fx-engine.js'), 'utf8') : '';

/* ==================== 静态：统一回收调度 ==================== */
report('S1 parkLater 统一回收（句柄挂元素 _parkTimer）',
  gjSrc.includes('function parkLater(el, ms)') &&
  gjSrc.includes("el._parkTimer = setTimeout(function () { el._parkTimer = null; fxPark(el); }, ms)"), {});
report('S2 所有 fxPark 调用已改 parkLater（仅 parkLater 内部保留 setTimeout）',
  (gjSrc.match(/parkLater\(/g) || []).length >= 20 &&
  (gjSrc.match(/setTimeout[^\n]*fxPark/g) || []).length === 1, {});
report('S3 fxPark 幂等守卫',
  gjSrc.includes("if (el.dataset && el.dataset.fxPool !== '0') return;"), {});
report('S4 fxTake 复用前取消旧定时器',
  gjSrc.includes('if (el._parkTimer) { clearTimeout(el._parkTimer); el._parkTimer = null; }'), {});
report('S5 fxClearPools 取消待触发定时器',
  gjSrc.includes('if (arr[i]._parkTimer) { clearTimeout(arr[i]._parkTimer); arr[i]._parkTimer = null; }'), {});

/* ==================== 静态：整局清场 ==================== */
report('S6 clearAllFxTimers 统一清场函数 + 测试钩子',
  gjSrc.includes('function clearAllFxTimers()') && gjSrc.includes('window.__clearAllFxTimers'), {});
report('S7 clearAllFxTimers 清理雪碧定时器 + 特效层 DOM',
  gjSrc.includes('for (var s = 0; s < _spriteTimers.length; s++) clearInterval(_spriteTimers[s])') &&
  gjSrc.includes("while (layer.firstChild)"), {});
report('S8 特效定时器受控清理（v33 Canvas引擎 rAF 单循环 + 清场）',
  (gjSrc.match(/_spriteTimers\.push\(timer\)/g) || []).length === 2 ||
  (fxSrc.includes('requestAnimationFrame(loop)') && fxSrc.includes('function clear()') &&
   gjSrc.includes('window.FX.clear()')), {});
report('S9 onGameOver 调用清场（雷雨/字幕/特效）',
  (function () {
    var m = gjSrc.match(/function onGameOver\(data\) \{([\s\S]{0,1200})/);
    if (!m) return false;
    return m[1].includes('hideKillSubtitle()') && m[1].includes('syncWeatherAmbient(null)') && m[1].includes('clearAllFxTimers()');
  })(), {});
report('S10 onGameStart 新局清场',
  (function () {
    var m = gjSrc.match(/function onGameStart\(data\) \{([\s\S]{0,4000})/);
    if (!m) return false;
    return m[1].includes('clearAllFxTimers()') && m[1].includes('hideKillSubtitle()');
  })(), {});

/* ==================== 静态：帧率优化 ==================== */
report('S11 粒子数量受控（旧 DOM 预算48 或 v33 Canvas 硬上限）',
  ((gjSrc.match(/if \(_particleBudget >= 48\) return;/g) || []).length === 2 &&
   (gjSrc.match(/count = Math\.min\(count, 48 - _particleBudget\);/g) || []).length === 2) ||
  (fxSrc.includes('PARTICLE_CAP = 260') && fxSrc.includes('if (live.length >= PARTICLE_CAP)')), {});
report('S12 跳字移除重复 appendChild（fxTake 已挂载）',
  !gjSrc.includes('layer.appendChild(el);\n    parkLater(el, 1500)') &&
  !gjSrc.includes('if (_ftLayer) _ftLayer.appendChild(el);'), {});
report('S13 移除 sprite-fx 无效 will-change（实际声明，排除注释）',
  !boardCss.split('\n').some(function (ln) {
    var t = ln.trim();
    return !t.startsWith('/*') && !t.startsWith('*') && /will-change:\s*background-position/.test(t);
  }), {});

console.log('----');
console.log(`v32.96 FX-CLEANUP TOTAL ${pass + fail} | PASS ${pass} | FAIL ${fail}`);
process.exit(fail === 0 ? 0 : 1);
