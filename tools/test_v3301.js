// v33.01 专项：击杀特效延迟1秒 + 击杀音效加大 + 击杀UI移到下方中央 + 召唤物攻击特效位置修复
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
const au = fs.readFileSync(path.join(WWW, 'js', 'audio.js'), 'utf8');
const css = fs.readFileSync(path.join(WWW, 'css', 'board.css'), 'utf8');
const idx = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');

/* ===== 1. 击杀特效延迟 0.67 秒 ===== */
// kill_feedback 与 summon_killed 两处都应有 setTimeout(..., 670) 包裹 showKillFeed
const killCase = gj.slice(gj.indexOf("case 'kill_feedback':"), gj.indexOf("case 'poison_arrow_shot':"));
const summonCase = gj.slice(gj.indexOf("case 'summon_killed':"), gj.indexOf("case 'use_card':"));
report('D1 kill_feedback 击杀反馈延迟1秒',
  /setTimeout\(function \(\) \{/.test(killCase) &&
  killCase.indexOf('showKillFeed(d)') > killCase.indexOf('setTimeout(function () {') &&
  killCase.indexOf('showKillFeed(d)') < killCase.indexOf('}, 670)') &&
  killCase.includes('}, 670)'));
report('D2 summon_killed 击杀反馈延迟1秒',
  /setTimeout\(function \(\) \{/.test(summonCase) &&
  summonCase.indexOf('showKillFeed(d)') > summonCase.indexOf('setTimeout(function () {') &&
  summonCase.indexOf('showKillFeed(d)') < summonCase.indexOf('}, 670)') &&
  summonCase.includes('}, 670)'));
report('D3 受击音 hit2 即时播放（不受延迟包裹）',
  /AudioSystem\.play\('hit2'\); \/\/ 受击音即时播放/.test(killCase));
report('D4 延迟回调防新局串场守卫',
  (killCase.match(/if \(!State\.game\) return;/g) || []).length >= 1);
report('D5 击杀音效选择逻辑仍在延迟块内（连杀判定）',
  (gj.match(/AudioSystem\.play\(_kc\d* >= 5 \? 'kill5' : 'kill1to4'\)/g) || []).length >= 2);

/* ===== 2. 击杀音效加大 ===== */
report('V1 audio.js 定义击杀音效增益常量',
  /var KILL_SFX_GAIN = [\d.]+;/.test(au));
report('V2 play() 对 kill5/kill1to4 应用增益',
  /if \(volume === undefined && \(name === 'kill5' \|\| name === 'kill1to4'\)\) volume = KILL_SFX_GAIN/.test(au));
const gainMatch = au.match(/var KILL_SFX_GAIN = ([\d.]+);/);
const gain = gainMatch ? parseFloat(gainMatch[1]) : 0;
report('V3 增益大于普通音效默认音量(0.8)', gain > 0.8, { gain });

/* ===== 3. 击杀UI移到屏幕下方中央 ===== */
const kfBlock = css.slice(css.indexOf('.kill-feed {'), css.indexOf('.kill-feed.show {'));
report('P1 kill-feed 用 bottom 定位', /bottom:\s*\d+%/.test(kfBlock) && /top:\s*auto/.test(kfBlock));
report('P2 kill-feed 水平居中', /left:\s*50%/.test(kfBlock) && /translateX\(-50%\)/.test(kfBlock));
report('P3 kill-feed transform-origin 改为底部', /transform-origin:\s*bottom center/.test(kfBlock));
report('P4 手机媒体查询同步到底部',
  /\.kill-feed \{ top: auto; bottom: \d+%; \}/.test(css));

/* ===== 4. 召唤物攻击特效位置修复 ===== */
const summonAtk = gj.slice(gj.indexOf('function handleSummonAttackEvent'), gj.indexOf('function ', gj.indexOf('function handleSummonAttackEvent') + 10));
report('S1 召唤物攻击 beam 挂到 effects-layer（未缩放层）',
  /\$\('effects-layer'\)\.appendChild\(beam\)/.test(summonAtk));
report('S2 不再挂到 board-wrapper（会二次变换错位）',
  !/\$\('board-wrapper'\)\.appendChild\(beam\)/.test(summonAtk));
report('S3 坐标基准仍是未缩放的 board-container',
  /getBoardRect\(\)/.test(summonAtk));

/* ===== 5. 接线完整性/防回退 ===== */
report('R1 showKillFeed 钩子仍暴露', gj.includes('window.__killFeed') && gj.includes('show: showKillFeed'));
report('R2 击杀UI DOM 仍在', idx.includes('id="kill-feed"') && idx.includes('kill-feed-heads'));
report('R3 Canvas 粒子引擎仍在', fs.existsSync(path.join(WWW, 'js', 'fx-engine.js')) && gj.includes('window.FX.burst'));
report('R4 5v5 仍在', idx.includes('data-mode="5v5"') && gj.includes('show5v5TeamModal'));

console.log('\n==== v33.01 专项: PASS ' + pass + ' | FAIL ' + fail + ' ====');
process.exit(fail ? 1 : 0);
