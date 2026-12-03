// v33.05 专项：击杀 UI 显示「本局累计总击杀数」而非连杀链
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
const idx = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');

/* ============ 1. 总击杀数语义 ============ */
report('S1 标注 v33.05 总击杀数改动', gj.includes('v33.05') && gj.includes('本局累计总击杀数'));
report('S2 _killFeed 已移除 chainTimer 字段',
  !/var _killFeed = \{[^}]*chainTimer/.test(gj));
report('S3 showKillFeed 内不再设置 4.2 秒超时归零',
  !/setTimeout\(resetKillFeed,\s*4200\)/.test(gj) && !gj.includes('4.2 秒无新击杀'));
report('S4 全局无 chainTimer 残留',
  !gj.includes('chainTimer'));
report('S5 showKillFeed 仍对本局击杀 count +1',
  /_killFeed\.count \+= 1/.test(gj));

// 截取 resetKillFeed 函数体
const resetBody = gj.slice(gj.indexOf('function resetKillFeed()'), gj.indexOf('function resetKillFeed()') + 320);
report('S6 resetKillFeed 仍在开新局/清场归零（本局边界）',
  /_killFeed\.count = 0/.test(resetBody) && !resetBody.includes('chainTimer'));

/* ============ 2. 展示与接线不变 ============ */
report('D1 击杀 UI DOM 仍在（N KILLS）',
  idx.includes('id="kill-feed-count"') && idx.includes('kill-feed-word') && idx.includes('id="kill-feed-heads"'));
report('D2 count 直接渲染到 DOM',
  /countEl\.textContent = String\(_killFeed\.count\)/.test(gj));
report('D3 头像仍保留最近 4 个',
  gj.includes('_killFeed.heads.length > 4'));
report('D4 音效按总击杀数分层（第5杀起 kill5）',
  (gj.match(/AudioSystem\.play\(_kc\d* >= 5 \? 'kill5' : 'kill1to4'\)/g) || []).length >= 2);
report('D5 击杀反馈延迟 0.67 秒仍在',
  (gj.match(/}, 670\);/g) || []).length >= 2);
report('D6 清场/新局仍调 resetKillFeed',
  (gj.match(/resetKillFeed\(\)/g) || []).length >= 2);
report('D7 window.__killFeed 钩子仍暴露 count',
  gj.includes('window.__killFeed') && /state:\s*function \(\) \{ return \{ count: _killFeed\.count/.test(gj));

/* ============ 3. 防回退 ============ */
report('R1 Canvas 粒子引擎在',
  fs.existsSync(path.join(WWW, 'js', 'fx-engine.js')) && gj.includes('window.FX.burst'));
report('R2 角色主题/皮肤光环在',
  gj.includes('var CHARACTER_THEMES = {') && gj.includes('var SKIN_AURA_THEMES = {'));
report('R3 第七章 PVE 在',
  fs.readFileSync(path.join(WWW, 'js', 'pve.js'), 'utf8').includes("id: 7, name: '遗页'"));

console.log('\n==== v33.05 专项：' + pass + ' PASS / ' + fail + ' FAIL ====');
process.exit(fail ? 1 : 0);
