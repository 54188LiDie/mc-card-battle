/**
 * v33.31 专项测试：性能审计优化
 *  A) story-cg.js：统一 dispose 修复正常关闭 keydown 泄漏；拆双 rAF 句柄；drawFx 颜色串预生成
 *  B) fx-engine.js：对象池 take() 真正生效（消除每粒子对象字面量）
 *  C) game.js：LoadingScreen 重连 stop + 令牌；renderPieces O(n²) 优化；雷雨 timer 内聚
 *  D) local-server.js：trackTimer 真实登记；结算延迟删房；broadcast 序列化复用；handleEndTurn 守卫；FakeWebSocket close 清 player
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

const gameSrc = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const srvSrc = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8');
const cgSrc = fs.readFileSync(path.join(WWW, 'js', 'story-cg.js'), 'utf8');
const fxSrc = fs.readFileSync(path.join(WWW, 'js', 'fx-engine.js'), 'utf8');
const boardCss = fs.readFileSync(path.join(WWW, 'css', 'board.css'), 'utf8');
const idxSrc = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const swSrc = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'desktop-app', 'package.json'), 'utf8'));

/* ================= 版本 ================= */
report('VER SW v1.3.250', swSrc.includes('mc-card-battle-v1.3.250'));
report('VER local-server.js?v=195', idxSrc.includes('js/local-server.js?v=195'));
report('VER js/game.js?v=224', idxSrc.includes('js/game.js?v=224'));
report('VER fx-engine.js?v=9', idxSrc.includes('js/fx-engine.js?v=9'));
report('VER story-cg.js?v=2', idxSrc.includes('js/story-cg.js?v=2'));
report('VER board.css?v=118', idxSrc.includes('css/board.css?v=118'));
report('VER PC 1.0.0', /^(1\.0\.0|1\.0(\.0)?)$/.test(pkg.version));

/* ============ A. story-cg.js ============ */
report('A1 统一 dispose 存在且被 finishAndClose 调用（修复正常关闭 keydown 泄漏）',
  cgSrc.includes('C.dispose = function () {') &&
  cgSrc.includes('C.dispose(); // v33.31') &&
  /function finishAndClose\(\)[\s\S]{0,260}C\.dispose\(\);/.test(cgSrc));

report('A2 dispose 内含 keydown 移除 + AudioContext 关闭 + resize 移除',
  cgSrc.includes("if (C._extraCleanup) C._extraCleanup();") &&
  cgSrc.includes("window.removeEventListener('keydown', C.onKey)") &&
  cgSrc.includes('if (C.actx) { try { C.actx.close(); } catch (e) {} C.actx = null; }'));

report('A3 双 rAF 句柄分离（rafFx / rafUi），无旧 C.raf = 写点',
  cgSrc.includes('rafFx: null, rafUi: null') &&
  cgSrc.includes('C.rafFx = requestAnimationFrame(fxLoop)') &&
  cgSrc.includes('C.rafUi = requestAnimationFrame(loop)') &&
  !/C\.raf\s*=\s*requestAnimationFrame/.test(cgSrc));

report('A4 startLoops/stopLoops 统一启停，finish 停 rAF、replay 重启',
  cgSrc.includes('function startLoops() {') &&
  cgSrc.includes('function stopLoops() {') &&
  /stopLoops\(\); \/\/ v33\.31/.test(cgSrc) &&
  /startLoops\(\); \/\/ v33\.31/.test(cgSrc));

report('A5 drawFx 颜色串预生成，去 toFixed(2) 每帧分配',
  cgSrc.includes('var _colorPrefix = {') &&
  cgSrc.includes('cp: _colorPrefix[c]') &&
  cgSrc.includes('cx.fillStyle = p.cp + al + \')\';') &&
  !cgSrc.includes('.toFixed(2)'));

report('A6 loop 进度段宽/时间字符串缓存（值变才写 DOM）',
  cgSrc.includes('if (C._segW[j] !== w)') &&
  cgSrc.includes('if (sec !== C._lastSec)') &&
  cgSrc.includes('_lastSec: -1, _segW: []'));

/* ============ B. fx-engine.js ============ */
report('B1 spawn 从池取对象（take 真正生效）',
  fxSrc.includes('function spawn() {') &&
  fxSrc.includes('var p = take() || {};') &&
  fxSrc.includes('// v33.31 修复对象池死代码'));

report('B2 6 处 emit 不再用对象字面量（无 spawn({...})）',
  !/spawn\(\{/.test(fxSrc) &&
  (fxSrc.match(/var p = spawn\(\)/g) || []).length >= 5 &&
  (fxSrc.match(/var bp = spawn\(\)/g) || []).length >= 1);

report('B3 warmup 预热对象现在可被复用（take 与 give 成对生效）',
  /function take\(\) \{\s*return pool\.length \? pool\.pop\(\) : \{\};/.test(fxSrc) &&
  /function give\(p\) \{\s*if \(pool\.length < PARTICLE_CAP\) pool\.push\(p\);/.test(fxSrc) &&
  fxSrc.includes('while (pool.length < 120) pool.push({});'));

report('B4 粒子上限仍在（内存安全）',
  fxSrc.includes('var PARTICLE_CAP = 260;') &&
  fxSrc.includes('if (live.length >= PARTICLE_CAP) { give(p); return null; }'));

/* ============ C. game.js ============ */
report('C1 LoadingScreen.start 先 stop + 代际令牌',
  /start\(\) \{[\s\S]{0,120}this\.stop\(\);/.test(gameSrc) &&
  gameSrc.includes('const gen = ++this._tickGen;') &&
  gameSrc.includes('this._boundTick = () => this._tick(gen);'));

report('C2 stop 取消 rAF 句柄 + gen++，_tick 令牌校验',
  gameSrc.includes('this._tickGen++; // 让任何在途旧链的令牌失效') &&
  gameSrc.includes('cancelAnimationFrame(this._rafId)') &&
  gameSrc.includes('if (!this._running || gen !== this._tickGen) return;'));

report('C3 hide 兜底 stop（不依赖节点存在）',
  /hide\(\) \{[\s\S]{0,900}this\.stop\(\); \/\/ v33\.31/.test(gameSrc));

report('C4 LoadingScreen 每帧 DOM 写入去重（_lastWidth/_lastNum）',
  gameSrc.includes('_lastWidth: null,    // v33.31') &&
  gameSrc.includes("if (widthStr !== this._lastWidth)") &&
  gameSrc.includes('if (xpNum !== this._lastNum)'));

report('C5 renderPieces 玩家索引与 effects 集合预建（去 O(n²)）',
  gameSrc.includes('const _playerById = Object.create(null);') &&
  gameSrc.includes('function _effectTypeSet(p) {') &&
  gameSrc.includes('const _et = _effectTypeSet(p);') &&
  (gameSrc.match(/const \w+ = _et\.has\('/g) || []).length >= 8);

report('C6 renderPieces/renderPlayers 的 find(me) 均提到循环外（各一次）',
  (gameSrc.match(/State\.game\.players\.find\(me => me\.id === State\.game\.myId\)/g) || []).length === 2 &&
  gameSrc.includes('const _mePlayer = State.game.players.find(me') &&
  gameSrc.includes('const _meP = State.game.players.find(me'));

report('C7 雷雨 timer 并入 clearAllFxTimers 统一清场',
  /function clearAllFxTimers\(\) \{[\s\S]{0,180}if \(_stormLightningTimer\) \{ clearInterval\(_stormLightningTimer\)/.test(gameSrc));

report('C8 新局补 hideDodgePrompt（清理残留闪避 timer）',
  gameSrc.includes('try { hideDodgePrompt(); } catch (e) {} // v33.31'));

/* ============ D. local-server.js ============ */
report('D1 trackTimer / clearTrackedTimers 工具存在',
  srvSrc.includes('function trackTimer(state, fn, ms) {') &&
  srvSrc.includes('function clearTrackedTimers(state) {') &&
  srvSrc.includes('state.aiTimerIds.push(id);'));

report('D2 handleGameOver 用真实清理 + 延迟删房',
  srvSrc.includes('clearTrackedTimers(state); // v33.31') &&
  srvSrc.includes('lobby.rooms.delete(room.id);') &&
  srvSrc.includes('// v33.31 房间生命周期'));

report('D3 延迟回合回调补 _gameOver 守卫（不在函数入口拦截，避免正常调用被挡）',
  !/function handleEndTurn\(room, player\) \{[\s\S]{0,120}if \(!state \|\| state\._gameOver\) return;/.test(srvSrc) &&
  srvSrc.includes('trackTimer(state, () => { if (!state._gameOver) handleEndTurn(room, nextPlayer); }, 1500);'));

report('D4 关键延迟回合回调改走 trackTimer',
  srvSrc.includes('trackTimer(state, () => { if (!state._gameOver) handleEndTurn(room, nextPlayer); }, 1500);'));

report('D5 broadcast 层序列化一次复用（sendRaw）',
  srvSrc.includes('function sendRaw(ws, msg) {') &&
  /var msg = null;\s*try \{ msg = JSON\.stringify\(\{ type: type, data: data \}\); \} catch \(e\) \{ return; \}/.test(srvSrc) &&
  srvSrc.includes('sendRaw(p.ws, msg);'));

report('D6 FakeWebSocket.close 清理自身 player 条目',
  /close\(\) \{[\s\S]{0,420}lobby\.players\.delete\(key\); break;/.test(srvSrc));

report('D7 既有功能回归：aiTimerIds 字段仍在 state 中',
  srvSrc.includes('aiTimerIds: [],  // 跟踪所有AI计时器ID'));

/* ============ E. A营心流普攻视频→斩击 ============ */
report('E1 flow_attack.mp4 视频播放已移除',
  !gameSrc.includes("playUltimateVideo('videos/flow_attack.mp4'") &&
  /d\.flowActive && !d\.parried[\s\S]{0,120}playFlowAttackSlash\(/.test(gameSrc));

report('E2 playFlowAttackSlash 蓝色多段斩击函数存在',
  gameSrc.includes('function playFlowAttackSlash(attackerId, targetId, isCritical)') &&
  (gameSrc.match(/window\.FX\.slash\(/g) || []).length >= 1 &&
  gameSrc.includes("window.FX.burst(cx, cy, 'ice'") &&
  gameSrc.includes('v33.31：心流（A营大招）普攻斩击'));

/* ============ F. 特效方向/缩放修复 ============ */
report('F1 屏幕空间长度特效禁止二次缩放（CSS scale: var(--fxm)）',
  boardCss.includes('v33.31 修复：屏幕空间长度特效禁止二次缩放') &&
  boardCss.includes('#effects-layer > .attack-beam,') &&
  boardCss.includes('#effects-layer > .skill-beam,') &&
  boardCss.includes('#effects-layer > .sans-gb-beam,') &&
  boardCss.includes('#effects-layer > .chara-qi-beam,') &&
  /#effects-layer > \.crescent-flame-fx,[\s\S]{0,420}?scale: var\(--fxm, 1\);/.test(boardCss));

report('F2 centerCameraOnPiece 补齐 --fxz 同步',
  /wrapper\.style\.transform = tf;[\s\S]{0,240}syncFxScaleToZoom\(\);/.test(gameSrc) &&
  gameSrc.includes('旧版未同步 --fxz → 缩放/回中后特效尺寸与棋盘脱节'));

report('F3 Sans 副骷髅补 gb-sub 类名（--gb-scale 生效）',
  gameSrc.includes("'sans-gb-ghost gb-ring-member gb-charging gb-orbit-sub gb-sub'"));

report('F4 Canvas 粒子缩放上限对齐 zoomLevel(2.5)',
  fxSrc.includes('Math.max(0.4, Math.min(2.5, s || 1))'));

console.log('\n=== 结果 ===');
console.log('TOTAL ' + (pass + fail) + ' | PASS ' + pass + ' | FAIL ' + fail);
process.exit(fail ? 1 : 0);
