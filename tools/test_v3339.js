/**
 * v33.39 专项测试
 *   A) 旋刀二段方向：服务端下发原始 angle/span，前端据此重建；旋球 keyframes 消费 --cqa
 *   B) 一局结束统一清场：resetBattlePresentation 覆盖死亡皮肤/相机/MISS/特效池，三入口调用
 *   C) PVE 队友击杀算玩家击杀：isPlayerKill 增加 PVE 同队判断，PVP 不误伤
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const WWW = path.join(ROOT, 'mobile-app', 'www');
let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name + '  ' + (detail !== undefined ? JSON.stringify(detail) : '')); }
}

const gm = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const srv = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8');
const css = fs.readFileSync(path.join(WWW, 'css', 'board.css'), 'utf8');
const idx = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const sw = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'desktop-app', 'package.json'), 'utf8'));

/* ================= 版本 ================= */
report('VER local-server.js?v=195', idx.includes('js/local-server.js?v=195'));
report('VER js/game.js?v=224', idx.includes('js/game.js?v=224'));
report('VER board.css?v=118', idx.includes('css/board.css?v=118'));
report('VER sw 1.3.250', sw.includes('mc-card-battle-v1.3.250'));
report('VER PC 1.0.0', /^(1\.0\.0|1\.0(\.0)?)$/.test(pkg.version));

/* ============ A. 旋刀二段方向 ============ */
report('A1 服务端投掷下发原始 angle/span',
  srv.includes("event: 'chara_spin_throw', ownerId: player.id, from: player.position, to: throwTo,") &&
  srv.includes('angle: Math.atan2(sy, sx), span: 4') &&
  srv.includes('event: \'chara_spin_throw\''));
report('A2 前端用原始 angle/span 重建投掷线段（对齐大招方案）',
  gm.includes("var spinAng = (typeof d.angle === 'number')") &&
  gm.includes('? d.angle : Math.atan2(st.y - sf.y, st.x - sf.x);') &&
  gm.includes('? d.span * spinCellPx : Math.hypot(st.x - sf.x, st.y - sf.y);') &&
  gm.includes('st = { x: sf.x + Math.cos(spinAng) * spinLen, y: sf.y + Math.sin(spinAng) * spinLen };'));
report('A3 旋球/拖尾共用 spinAng 方向',
  gm.includes("orb.style.width = Math.round(spinLen) + 'px';") &&
  gm.includes("orb.style.setProperty('--cqa', (spinAng * 180 / Math.PI) + 'deg');"));
report('A4 旋球 keyframes 真正消费 --cqa（修复永远水平向右）',
  /@keyframes charaSpinOrb \{[\s\S]{0,260}rotate\(var\(--cqa,0deg\)\) translateX\(0\)/.test(css) &&
  /@keyframes charaSpinOrb \{[\s\S]{0,400}rotate\(var\(--cqa,0deg\)\) translateX\(100%\)/.test(css));
report('A5 旧无 rotate 的旋球关键帧已移除',
  !css.includes('0%   { opacity: 0; transform: translateX(0) scale(.4); }'));

/* ============ B. 局末统一清场 ============ */
report('B1 新增 resetBattlePresentation 统一清场函数',
  gm.includes('function resetBattlePresentation()') &&
  gm.includes('window.__resetBattlePresentation = resetBattlePresentation;') &&
  gm.includes('clearAllFxTimers(); } catch (e) { try { fxClearPools(); }'));
report('B2 清死亡皮肤节点（#game-screen 顶层）与受害者快照',
  gm.includes("document.querySelectorAll('#game-screen > .kill-skin-fx')") &&
  gm.includes('if (State._deathSkinVictims) State._deathSkinVictims = {};'));
report('B3 清相机演出态 + MISS 窗口 + 跨局定时器',
  gm.includes('State._ultCamActive = false;') &&
  gm.includes('try { hideSansMissPrompt(); } catch (e) {}') &&
  gm.includes('if (_hlRefreshTimer) { clearTimeout(_hlRefreshTimer); _hlRefreshTimer = null; }'));
report('B4 三入口（新局/结算/退大厅）均调用统一清场',
  (gm.match(/resetBattlePresentation\(\);/g) || []).length >= 3);
report('B5 不用 innerHTML 清特效层（避免对象池孤儿回流）',
  !/\$\('effects-layer'\)\.innerHTML\s*=\s*''/.test(gm) &&
  gm.includes('//    不可对特效层直接 innerHTML=\'\''));

/* ============ C. PVE 队友击杀 ============ */
report('C1 isPlayerKill 增加 PVE 同队判断（保留原 return 兼容断言）',
  gm.includes("if (g.mode === 'pve') {") &&
  gm.includes('if (me && killer && me.team !== undefined && me.team === killer.team) return true;') &&
  gm.includes('return !!(g && d && d.killerId != null && String(d.killerId) === String(g.myId));'));
report('C2 仅 PVE 生效，召唤物/异常 id 回退原判断',
  /if \(g\.mode === 'pve'\) \{[\s\S]{0,420}var killer = ps\.find/.test(gm) &&
  gm.includes("var me = ps.find(function (p) { return String(p.id) === String(g.myId); });"));
report('C3 showKillSubtitle/showKillFeed 仍共用 isPlayerKill（无需改）',
  /function showKillSubtitle\(d\) \{\s*if \(!isPlayerKill\(d\)\) return false/.test(gm) &&
  /function showKillFeed\(d\) \{\s*if \(!isPlayerKill\(d\)\) return false/.test(gm));

/* ================= 运行时：isPlayerKill PVE 同队 ================= */
(function () {
  // 抽取 isPlayerKill 函数体，用最小 State/DOM 桩执行
  const m = gm.match(/function isPlayerKill\(d\) \{[\s\S]*?\n  \}/);
  if (!m) { report('R1 isPlayerKill 可抽取用于运行时验证', false); return; }
  let State = { game: null };
  let fn;
  try { fn = new Function('State', m[0] + '; return isPlayerKill;')(State); }
  catch (e) { report('R1 isPlayerKill 可抽取用于运行时验证', false, e.message); return; }
  report('R1 isPlayerKill 可抽取用于运行时验证', true);
  const players = [
    { id: 'p0', team: 0 }, { id: 'ally1', team: 0 }, { id: 'enemy0', team: 1 }
  ];
  State.game = { mode: 'pve', myId: 'p0', players };
  report('R2 PVE 队友击杀算玩家击杀', fn({ killerId: 'ally1' }) === true);
  report('R3 PVE 敌方击杀不算', fn({ killerId: 'enemy0' }) === false);
  report('R4 PVE 召唤物/未知 id 回退不算', fn({ killerId: 'summon_x' }) === false);
  State.game = { mode: '2v2', myId: 'p0', players };
  report('R5 PVP 同队队友击杀不误算', fn({ killerId: 'ally1' }) === false);
  State.game = { mode: 'pve', myId: 'p0', players };
  report('R6 本人击杀仍算', fn({ killerId: 'p0' }) === true);
})();

console.log('TOTAL ' + (pass + fail) + ' | PASS ' + pass + ' | FAIL ' + fail);
process.exit(fail ? 1 : 0);
