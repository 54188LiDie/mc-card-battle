/* v34.08 专项测试：
 *  - 特效极简线条+粒子统一模式（fx-engine MINIMAL + minimal API + game.js 守卫 + 设置项）
 *  - 技能释放减卡顿（fx_event 短路重 DOM 演出）
 *  - SSR 鼻涕弹伤害 7→9 + 地形元素（水→寒冷ice / 森林→自然nature / 岩浆→灼热fire）
 *  - 喷嚏炮每吸收1发远程伤害 +10点固定伤害（原 +20%）
 * 用法: node tools/test_v3408.js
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

const ls = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8');
const gm = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const fx = fs.readFileSync(path.join(WWW, 'js', 'fx-engine.js'), 'utf8');
const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');

/* ===================== A. 特效极简线条+粒子模式（静态） ===================== */
report('A1 fx-engine 新增 MINIMAL 极简档位（enabled/lines/particles/lineLife/lineWidth）',
  /var MINIMAL = \{/.test(fx) &&
  /enabled: true/.test(fx) && /lines: 1/.test(fx) &&
  /particles: 8/.test(fx) && /lineLife: 0\.24/.test(fx) && /lineWidth: 3/.test(fx));
report('A2 fx-engine 新增极简线条 lineStroke（复用 dot 粒子，零新增 DOM/kind）',
  /function lineStroke\(x1, y1, x2, y2, type, opts\)/.test(fx) &&
  /p\.kind = 'dot'; p\.x = x1 \+ dx \* t/.test(fx) &&
  /p\.size = MINIMAL\.lineWidth \* scale/.test(fx) &&
  /p\.life = MINIMAL\.lineLife \* FX_LITE\.life/.test(fx));
report('A3 fx-engine 新增统一 minimal() 演出 API（线条+粒子）',
  /function minimal\(opts\)/.test(fx) &&
  /if \(!MINIMAL\.enabled\) return false/.test(fx) &&
  /lineStroke\(opts\.x1, opts\.y1, opts\.x2, opts\.y2, type, opts\)/.test(fx) &&
  /burst\(cx, cy, type, MINIMAL\.particles, \{ sizeMul: 0\.7 \}\)/.test(fx));
report('A4 fx-engine 导出极简模式控制与 stats 钩子',
  /function setMinimal\(on\) \{ MINIMAL\.enabled = !!on/.test(fx) &&
  /function isMinimal\(\) \{ return MINIMAL\.enabled/.test(fx) &&
  /minimal: minimal, lineStroke: lineStroke, setMinimal: setMinimal, isMinimal: isMinimal/.test(fx) &&
  /minimal: MINIMAL \/\/ v34\.08/.test(fx));
report('A5 game.js 极简模式开关（localStorage 持久化 + 默认开）',
  /var MINIMAL_FX_KEY = 'mc_minimal_fx'/.test(gm) &&
  /localStorage\.getItem\(MINIMAL_FX_KEY\) !== '0'/.test(gm) &&
  /window\.toggleMinimalFx = toggleMinimalFx/.test(gm));
report('A6 game.js playMinimalFx 统一演出（事件→颜色→线条+粒子）',
  /function playMinimalFx\(d\)/.test(gm) &&
  /window\.FX\.minimal\(\{ x1: a\.x, y1: a\.y, x2: b\.x, y2: b\.y/.test(gm) &&
  /window\.playMinimalFx = playMinimalFx/.test(gm));
report('A7 fx_event 极简守卫短路重 DOM 演出（原函数保留兼容）',
  /if \(msg && msg\.type === 'fx_event' && isMinimalFxEnabled\(\) && playMinimalFx\(msg\.data\)\) return;/.test(gm) &&
  /playSansFx\(msg\.data\);/.test(gm) &&
  /playCharaFx\(msg\.data\);/.test(gm) &&
  /playSsrCannonFx\(msg\.data\);/.test(gm) &&
  /case 'fx_event':[\s\S]{0,160}playLidie2Fx\(msg\.data\)/.test(gm));
report('A8 设置弹窗新增极简特效开关 + 图标同步',
  /id="settings-minimal-fx-item"/.test(html) &&
  /toggleMinimalFx\(\);syncBattleSettingsIcons\(\)/.test(html) &&
  /id="settings-minimal-fx-icon"/.test(html) &&
  /mfxItem\.classList\.toggle\('settings-on', isMinimalFxEnabled\(\)\)/.test(gm));
report('A9 启动时同步极简模式偏好到 FX 引擎',
  /window\.FX\.setMinimal\(isMinimalFxEnabled\(\)\)/.test(gm));

/* ===================== B. SSR 鼻涕弹（静态） ===================== */
report('B1 鼻涕弹伤害 7→9（charaHit 基础值）',
  /charaHit\(room, state, player, t, 9, \{ element: sbElement, skillId: 'snot_bullet'/.test(ls));
report('B2 地形属性判定函数 ssrBulletElement（水→ice/森林→nature/岩浆→fire）',
  /function ssrBulletElement\(state, player\)/.test(ls) &&
  /if \(cell\.id === 'water'\) return 'ice'/.test(ls) &&
  /if \(cell\.id === 'forest'\) return 'nature'/.test(ls) &&
  /if \(cell\.id === 'lava'\) return 'fire'/.test(ls) &&
  /return ssrRandomElement\(\)/.test(ls));
report('B3 鼻涕弹调用地形判定（非纯随机）',
  /const sbElement = ssrBulletElement\(state, player\)/.test(ls));
report('B4 角色/技能/商店描述同步 9点伤害+地形元素',
  /对命中单位造成9点伤害/.test(ls) &&
  /自身处于水中造成寒冷伤害、森林造成自然伤害、岩浆造成灼热伤害/.test(ls) &&
  /5格内地块9点伤害/.test(ls));

/* ===================== C. 喷嚏炮 +10点（静态） ===================== */
report('C1 喷嚏炮伤害公式具名函数（基础20 + 每发+10点）',
  /function sneezeCannonDamage\(absorbed\)/.test(ls) &&
  /Math\.max\(1, Math\.round\(20 \+ 10 \* \(absorbed \|\| 0\)\)\)/.test(ls));
report('C2 轰出调用伤害公式（单一真相源）',
  /const dmg = sneezeCannonDamage\(cannon\.absorbed\)/.test(ls));
report('C3 吸收/蓄力/轰出/跳字文本 +20% → +10点',
  /最终伤害\+10点/.test(ls) &&
  /\+10点×/.test(ls) &&
  /每发伤害\+10点/.test(ls) &&
  /🌬️吸收\+10点/.test(gm) &&
  /🌬️ 吸收 \+10点/.test(gm));
report('C4 _test 导出 SSR 钩子',
  /ssrBulletElement: ssrBulletElement/.test(ls) &&
  /sneezeCannonDamage: sneezeCannonDamage/.test(ls));

/* ===================== D. 运行时动态断言 ===================== */
const store = {};
global.localStorage = {
  getItem(k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; },
  setItem(k, v) { store[k] = String(v); },
  removeItem(k) { delete store[k]; }
};
global.window = global; global.self = global;
global.document = {
  getElementById: () => null, querySelector: () => null, querySelectorAll: () => [],
  createElement: () => ({ style: {}, classList: { add() {}, remove() {}, contains: () => false }, addEventListener() {}, appendChild() {}, remove() {}, querySelector: () => null, setAttribute() {} }),
  addEventListener() {}, readyState: 'complete', body: { classList: { add() {}, remove() {}, contains: () => false }, appendChild() {} }
};
global.requestAnimationFrame = function () {};
global.addEventListener = function () {};
try {
  eval(ls);
  global.__T = (global.LocalGameServer && global.LocalGameServer._test) ? global.LocalGameServer._test : null;
} catch (e) { global.__T = null; }
const T = global.__T;

if (T && T.ssrBulletElement) {
  // 地形元素判定
  function mkCell(id) { return { y: 0, x: 0 }; }
  const boardWater = [[{ id: 'water' }]];
  const boardForest = [[{ id: 'forest' }]];
  const boardLava = [[{ id: 'lava' }]];
  const boardPlain = [[{ id: 'plain' }]];
  const me = { position: { x: 0, y: 0 } };
  report('D1 水中→寒冷(ice)', T.ssrBulletElement({ board: boardWater }, me) === 'ice');
  report('D2 森林→自然(nature)', T.ssrBulletElement({ board: boardForest }, me) === 'nature');
  report('D3 岩浆→灼热(fire)', T.ssrBulletElement({ board: boardLava }, me) === 'fire');
  const plainElems = ['fire', 'water', 'nature', 'ice', 'lightning'];
  let plainOk = true;
  for (let i = 0; i < 50; i++) if (plainElems.indexOf(T.ssrBulletElement({ board: boardPlain }, me)) < 0) plainOk = false;
  report('D4 其余地形→随机属性之一', plainOk);
  report('D5 无位置/无棋盘→随机属性之一',
    plainElems.indexOf(T.ssrBulletElement({}, {})) >= 0);
} else {
  report('D1-D5 SSR 运行时钩子不可用', false, { hasT: !!T });
}

if (T && T.sneezeCannonDamage) {
  report('D6 喷嚏炮伤害：0发=20', T.sneezeCannonDamage(0) === 20);
  report('D7 喷嚏炮伤害：1发=30', T.sneezeCannonDamage(1) === 30);
  report('D8 喷嚏炮伤害：3发=50', T.sneezeCannonDamage(3) === 50);
  report('D9 喷嚏炮伤害：undefined=20', T.sneezeCannonDamage() === 20);
} else {
  report('D6-D9 喷嚏炮运行时钩子不可用', false, { hasT: !!T });
}

/* ===================== E. fx-engine 运行时（静态解析 eval，mock document/canvas） ===================== */
(function () {
  // 用轻量 mock 让 fx-engine 可加载（不触发真实 canvas 绘制）
  const mockCanvas = { width: 0, height: 0, style: {}, getContext: function () {
    return { setTransform: function () {}, clearRect: function () {}, drawImage: function () {},
      createRadialGradient: function () { return { addColorStop: function () {} }; },
      fillRect: function () {}, save: function () {}, restore: function () {}, translate: function () {},
      rotate: function () {}, beginPath: function () {}, moveTo: function () {}, lineTo: function () {},
      stroke: function () {}, set globalCompositeOperation(v) {}, set globalAlpha(v) {}, set fillStyle(v) {} };
  } };
  const prevDoc = global.document;
  global.document = {
    readyState: 'complete',
    getElementById: function (id) { return id === 'fx-canvas' ? mockCanvas : { getBoundingClientRect: function () { return { width: 800, height: 600 }; }, clientWidth: 800, clientHeight: 600 }; },
    createElement: function () { return mockCanvas; },
    addEventListener: function () {}
  };
  global.devicePixelRatio = 1;
  delete global.FX;
  try { eval(fx); } catch (e) { /* ignore mock 绘制异常 */ }
  const FX = global.FX;
  report('E1 FX.minimal/FX.setMinimal/FX.isMinimal 导出可用',
    !!(FX && typeof FX.minimal === 'function' && typeof FX.setMinimal === 'function' && typeof FX.isMinimal === 'function'));
  if (FX && FX.stats) {
    const st = FX.stats();
    report('E2 stats().minimal 暴露极简档位',
      !!(st && st.minimal && st.minimal.enabled === true && st.minimal.particles === 8), st && st.minimal);
    report('E3 setMinimal(false) 关闭后 minimal() 返回 false 不演出',
      FX.setMinimal(false) === false && FX.minimal({ cx: 10, cy: 10 }) === false && FX.isMinimal() === false);
    FX.setMinimal(true);
  }
  global.document = prevDoc;
})();

/* ===================== F. 饰品爆率（静态 + 运行时） ===================== */
const pv = fs.readFileSync(path.join(WWW, 'js', 'pve.js'), 'utf8');
report('F1 爆率常量与概率函数存在',
  /var ACC_DROP_RATE = \{ normal: 0\.15, hard: 0\.50, hell: 1 \}/.test(pv) &&
  /var ACC_HELL_EXTRA_RATE = 0\.50/.test(pv) &&
  /function rollAccDrops\(diff, star\)/.test(pv) &&
  /function grantAccDrops\(s, st, diff, drops, accStar\)/.test(pv));
report('F2 claimStageReward 接收难度并传 runDiff/按难度掷骰',
  /function claimStageReward\(stageId, diff\)/.test(pv) &&
  /claimStageReward\(st\.id, runDiff\)/.test(pv) &&
  /grantAccDrops\(s, st, diff \|\| difficulty\(\), drops, accStar\)/.test(pv));
report('F3 重复挑战也按难度掉饰品',
  /grantAccDrops\(s, st, diff \|\| difficulty\(\), mdrops, repeatAccStar\)/.test(pv));
report('F4 奖励预览显示难度概率',
  /饰品 ' \+ _accTip \+ '/.test(pv) && /必出·概率2件/.test(pv));

// 运行时：加载 pve.js（复用 localStorage/document mock）
(function () {
  const prevDoc = global.document;
  global.document = {
    getElementById: () => null, querySelector: () => null, querySelectorAll: () => [],
    createElement: () => ({ style: {}, classList: { add() {}, remove() {}, contains: () => false }, addEventListener() {}, appendChild() {}, remove() {}, querySelector: () => null, setAttribute() {} }),
    addEventListener() {}, readyState: 'complete', body: { classList: { add() {}, remove() {}, contains: () => false }, appendChild() {} }
  };
  delete global.PVE;
  try { eval(pv); } catch (e) { /* ignore */ }
  const P = global.PVE;
  report('F5 PVE 导出爆率钩子',
    !!(P && P.ACC_DROP_RATE && P.rollAccDrops && P.grantAccDrops),
    { hasP: !!P, rate: P && P.ACC_DROP_RATE });
  if (P && P.rollAccDrops) {
    report('F6 爆率数值正确（normal .15 / hard .50 / hell 1）',
      P.ACC_DROP_RATE.normal === 0.15 && P.ACC_DROP_RATE.hard === 0.50 && P.ACC_DROP_RATE.hell === 1 &&
      P.ACC_HELL_EXTRA_RATE === 0.50);
    // 用 __forceAccDrop 钩子做确定性断言
    global.window.__forceAccDrop = 0;
    const n0 = P.rollAccDrops('normal', 3).length;
    global.window.__forceAccDrop = 1;
    const h1 = P.rollAccDrops('hard', 3).length;
    const hell1 = P.rollAccDrops('hell', 3).length;
    global.window.__forceAccDrop = 2;
    const hell2 = P.rollAccDrops('hell', 3).length;
    global.window.__forceAccDrop = undefined;
    report('F7 forceDrop=0 普通不掉 / =1 困难掉1 / 地狱force1掉1 / force2掉2',
      n0 === 0 && h1 === 1 && hell1 === 1 && hell2 === 2,
      { n0, h1, hell1, hell2 });
    // 统计验证：normal 大量采样命中率约15%（±8%）
    let hit = 0, N = 2000;
    global.window.__forceAccDrop = undefined;
    for (let i = 0; i < N; i++) if (P.rollAccDrops('normal', 3).length > 0) hit++;
    const rate = hit / N;
    report('F8 普通模式统计命中率约15%（' + (rate * 100).toFixed(1) + '%）',
      rate >= 0.09 && rate <= 0.22, { rate });
    let hitH = 0;
    for (let i = 0; i < N; i++) if (P.rollAccDrops('hard', 3).length > 0) hitH++;
    const rateH = hitH / N;
    report('F9 困难模式统计命中率约50%（' + (rateH * 100).toFixed(1) + '%）',
      rateH >= 0.42 && rateH <= 0.58, { rateH });
    let hellExtra = 0, hellCount = 0;
    for (let i = 0; i < N; i++) { const d = P.rollAccDrops('hell', 3); hellCount += d.length; if (d.length >= 1) hellExtra++; }
    report('F10 地狱模式必出（100% ≥1件）且概率2件（平均约1.5件）',
      hellExtra === N && hellCount >= N * 1.35 && hellCount <= N * 1.65,
      { hellExtra, avg: (hellCount / N).toFixed(2) });
  }
  global.document = prevDoc;
})();

console.log('\n========== 结果汇总 ==========');
console.log((fail === 0 ? 'PASS' : 'FAIL') + ' ' + pass + '/' + (pass + fail));
process.exit(fail === 0 ? 0 : 1);
