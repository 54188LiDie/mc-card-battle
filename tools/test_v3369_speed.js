/* v33.69 专项：大招动画提速 + PVE 怪物回合快节奏 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const WWW = path.join(ROOT, 'mobile-app', 'www');
let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name + '  ' + (detail !== undefined ? JSON.stringify(detail) : '')); }
}

const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const sw = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');
const ls = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8');
const gj = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const bcss = fs.readFileSync(path.join(WWW, 'css', 'board.css'), 'utf8');
const vcss = fs.readFileSync(path.join(WWW, 'css', 'battle-v3.css'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'desktop-app', 'package.json'), 'utf8'));
const cloudPkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'cloud', 'package.json'), 'utf8'));
const gradle = fs.readFileSync(path.join(ROOT, 'mobile-app', 'android', 'app', 'build.gradle'), 'utf8');

/* ============ 版本 ============ */
report('VER v33.69 bump 全端一致',
  sw.includes('mc-card-battle-v1.3.258') &&
  html.includes('js/game.js?v=230') && html.includes('js/local-server.js?v=201') &&
  html.includes('css/board.css?v=123') && html.includes('css/battle-v3.css?v=51') &&
  /v1\.0(?:\.\d+)? · 点击检查更新/.test(html) &&
  /^1\.0(?:\.\d+)?$/.test(pkg.version) && /^1\.0(?:\.\d+)?$/.test(cloudPkg.version) &&
  /versionCode (343[0-9]|344[0-9]|3[5-9][0-9]{2}|[1-9][0-9]{2,})\b|versionCode (10[0-9])/.test(gradle) && /versionName "(34\.3[0-9]|1\.0(?:\.\d+)?)"/.test(gradle));

/* ============ ① 大招视频提速 ============ */
report('S1 大招视频 1.35 倍速播放',
  gj.includes('video.playbackRate = 1.35;'));
report('S2 视频兜底关闭 8.5s→6.2s / 淡出 480→320',
  gj.includes('closeTimer = setTimeout(closeUltVideo, 6200);') &&
  gj.includes('overlay.remove(); }, 320);'));

/* ============ ③ 非视频大招运镜提速 ============ */
report('S3 运镜交互锁 3.2s→2.2s / 切镜 170→120 / 震屏 420→300',
  gj.includes('State._camInteractUntil = Date.now() + 2200;') &&
  gj.includes('}, 120); // v33.69：暗幕压入') &&
  gj.includes('}, 300); // v33.69：420ms→300ms'));
report('S4 暗幕 1.5s→1.1s / 相机解锁 4.4s→3.0s（仍覆盖斩击）',
  /\}, 1100\);/.test(gj) &&
  /State\._ultCamActive = false;\s*State\._camInteractUntil = 0;\s*\}, 3000\);/.test(gj));
report('S5 非视频技能演出等待 1600→1100',
  gj.includes('setTimeout(function() { requestResumeTurnTimer(); }, 1100);'));
report('S6 CSS 暗幕脉冲 1.5s→1.1s',
  vcss.includes('animation: ultCineFlash 1.1s ease-out forwards'));

/* ============ ② Chara 屠杀大招时序提速 ============ */
report('S7 Chara 常量：红幕3000/视觉220/余量90/错峰150/批次200',
  ls.includes('var CHARA_GENOCIDE_OVERLAY_MS = 3000;') &&
  ls.includes('var CHARA_GENOCIDE_VISUAL_MS = 220;') &&
  ls.includes('var CHARA_GENOCIDE_TAIL_MS = 90;') &&
  ls.includes('var CHARA_GENOCIDE_INBATCH_MS = 150;') &&
  ls.includes('var CHARA_GENOCIDE_BATCH_MS = 200;'));
report('S8 斩击批次间隔走 CHARA_GENOCIDE_BATCH_MS',
  ls.includes('var batchDelay = sBatch * CHARA_GENOCIDE_BATCH_MS;'));
report('S9 前端斩击清理 760→480 / 红幕节点 4500→3000',
  gj.includes('var cleanupMs = 480 + (delay || 0);') &&
  gj.includes('overlay.parentNode.removeChild(overlay); }, 3000);'));
report('S10 CSS 红幕 4.5s→3s / 斩击 .3s→.22s',
  bcss.includes('animation: charaUltRed 3s ease-out forwards') &&
  bcss.includes('animation: charaRedBlackSlash .22s ease-out forwards'));
report('S11 spin1 普通二技能时序保持（0.5s/760ms 未被误改）',
  gj.includes("if (d.source === 'spin1') cleanupMs = 760 + (delay || 0);") &&
  bcss.includes('.chara-random-slash.redblack.spin1 { animation-duration: .5s; }'));

/* ============ ④ PVE 怪物快节奏 ============ */
report('S12 pveAiSuggestedDelay 助手存在（PVE/team1/isAI 延迟÷3）',
  /function pveAiSuggestedDelay\(room, aiPlayer, ms\)/.test(ls) &&
  ls.includes("if (room && room.mode === 'pve' && aiPlayer && aiPlayer.isAI && aiPlayer.team === 1)") &&
  ls.includes('return Math.max(120, Math.round(ms / 3));'));
report('S13 助手已导出到 _test',
  ls.includes('pveAiSuggestedDelay: pveAiSuggestedDelay'));
report('S14 所有 AI 重入延迟走助手（无遗留裸 setTimeout aiTakeTurn）',
  (ls.match(/setTimeout\(\(\) => aiTakeTurn\(room, aiPlayer\), pveAiSuggestedDelay\(room, aiPlayer, \d+\)\)/g) || []).length >= 36 &&
  !/setTimeout\(\(\) => aiTakeTurn\(room, aiPlayer\), \d+\)/.test(ls));
report('S15 思考延迟与回合过渡走助手',
  ls.includes('}, pveAiSuggestedDelay(room, current, aiDiffOf(room).thinkMs));') &&
  ls.includes('}, pveAiSuggestedDelay(room, nextPlayer, 1000));'));
report('S16 怪物专属钩子（苦力怕/BOSS/巡逻守卫）收尾走助手',
  (ls.match(/setTimeout\(function \(\) \{ if \(!state\._gameOver\) \{ try \{ handleEndTurn\(room, me\); \} catch \(e\) \{\} \} \}, pveAiSuggestedDelay\(room, me, \d+\)\);/g) || []).length >= 3);

/* ============ 运行时 ============ */
(function () {
  let s = 20261206;
  Math.random = function () {
    s |= 0; s = s + 0x6D2B79F5 | 0;
    let t = Math.imul(s ^ s >>> 15, 1 | s);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
})();
global.window = global; global.self = global;
eval(fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8'));
const T = window.LocalGameServer._test;
try {
  const mob = { id: 1, isAI: true, team: 1 };
  const ally = { id: 2, isAI: true, team: 0 };
  const human = { id: 3, isAI: false, team: 0 };
  const pve = { mode: 'pve' };
  const pvp = { mode: '1v1' };

  report('U1 PVE 怪物延迟压缩：900→300 / 600→200 / 500→167',
    T.pveAiSuggestedDelay(pve, mob, 900) === 300 &&
    T.pveAiSuggestedDelay(pve, mob, 600) === 200 &&
    T.pveAiSuggestedDelay(pve, mob, 500) === 167);
  report('U2 延迟下限 120ms（极短延迟不被压没）',
    T.pveAiSuggestedDelay(pve, mob, 60) === 120);
  report('U3 PVE 我方队友/玩家不压缩（零回归）',
    T.pveAiSuggestedDelay(pve, ally, 900) === 900 &&
    T.pveAiSuggestedDelay(pve, human, 900) === 900);
  report('U4 PVP 怪物/AI 不压缩（零回归）',
    T.pveAiSuggestedDelay(pvp, mob, 900) === 900 &&
    T.pveAiSuggestedDelay(pvp, ally, 600) === 600);
  report('U5 空 room/player 安全回退',
    T.pveAiSuggestedDelay(null, mob, 900) === 900 &&
    T.pveAiSuggestedDelay(pve, null, 700) === 700);
} catch (e) {
  report('运行时异常', false, String(e && e.stack || e));
}

console.log('\n==== v33.69 大招提速+PVE快节奏专项：' + pass + ' PASS / ' + fail + ' FAIL ====');
process.exit(fail ? 1 : 0);
