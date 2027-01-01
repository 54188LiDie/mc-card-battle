/* v34.15 专项测试：无极限升级经验对齐 PVE / 视野外特效过滤与位置优化
 * 用法: node tools/test_v3415.js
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
const pv = fs.readFileSync(path.join(WWW, 'js', 'pve.js'), 'utf8');
const sw = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');
const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');

/* ===================== A. 版本串 ===================== */
report('A1 版本串 bump v34.17（历史断言随版本前移）',
  /js\/local-server\.js\?v=18[7-9]|js\/local-server\.js\?v=1[89][0-9]|js\/local-server\.js\?v=2[0-9][0-9]/.test(html) &&
  /js\/game\.js\?v=20[89]|js\/game\.js\?v=2[1-9][0-9]/.test(html) &&
  /css\/board\.css\?v=11[3-9]|css\/board\.css\?v=1[2-9][0-9]/.test(html) &&
  /mc-card-battle-v1\.3\.(2[2-9]|3[0-9])/.test(sw) &&
  /v34\.1[7-9] · 点击检查更新|v34\.[2-9][0-9] · 点击检查更新|v1\.0(?:\.\d+)? · 点击检查更新/.test(html) &&
  /versionCode 341[7-9]|versionCode 34[2-9][0-9]|versionCode (10[0-9])/.test(fs.readFileSync(path.join(ROOT, 'mobile-app', 'android', 'app', 'build.gradle'), 'utf8')));

/* ===================== B. 服务端运行时：经验曲线 ===================== */
const store = {};
global.localStorage = {
  getItem(k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; },
  setItem(k, v) { store[k] = String(v); },
  removeItem(k) { delete store[k]; }
};
global.window = global; global.self = global;
global.document = {
  getElementById: () => null, querySelector: () => null, querySelectorAll: () => [],
  createElement: () => ({ style: {}, dataset: {}, classList: { add() {}, remove() {}, contains: () => false }, addEventListener() {}, appendChild() {}, remove() {}, querySelector: () => null, setAttribute() {} }),
  addEventListener() {}, body: { classList: { add() {}, remove() {}, contains: () => false }, appendChild() {} }
};
eval(ls);
const T = window.LocalGameServer._test;

// 从 pve.js 提取 LEVEL_SEGS 与 levelUpCost 作为权威对照
const segMatch = pv.match(/var LEVEL_SEGS = \[([\s\S]*?)\];/);
const PVE_SEGS = segMatch ? eval('[' + segMatch[1] + ']') : [];
function pveLevelUpCost(level) {
  const target = Math.max(2, Math.min(90, level));
  const seg = PVE_SEGS.find(s => target >= s.from && target <= s.to) || PVE_SEGS[PVE_SEGS.length - 1];
  return seg.cost;
}

report('B1 服务端经验表与 PVE LEVEL_SEGS 完全一致（1~89 级逐级对照）',
  PVE_SEGS.length === 5 &&
  Array.from({ length: 89 }, (_, i) => i + 1).every(lv => T.brawlExpNeeded(lv) === pveLevelUpCost(lv + 1)) &&
  [1, 3, 7, 10, 50].every((c, i) => T.brawlExpNeeded([1, 20, 40, 60, 80][i]) === c));

report('B2 升级台阶实际花费：1→2 花1、20→21 花3、40→41 花7、60→61 花10、80→81 花50', (function () {
  const p = { id: 1, name: 'P1', alive: true, attack: 5, hp: 100, maxHp: 100,
    brawlBaseHp: 100, brawlBaseShield: 30, brawlMaxShield: 30, shield: 30,
    position: { x: 1, y: 1 }, effects: [], skillCooldowns: {}, ws: null, team: 0 };
  const board = Array.from({ length: 12 }, () => Array.from({ length: 12 }, (_, x) => ({ id: 'plain', x, passable: true, effect: null })));
  const state = { mode: 'brawl', players: [p], currentPlayerIndex: 0, log: [], board, turn: 1, altars: [], _turnOrderBaseLen: 1, _turnOrder: [0] };
  const room = { id: 1, mode: 'brawl', state, players: [p], currentPlayer: p };
  const cases = [[1, 1], [20, 3], [40, 7], [60, 10], [80, 50]];
  return cases.every(([lv, cost]) => {
    p.brawlLevel = lv; p.brawlExp = 0; p.brawlWeaponLevel = lv;
    const need = T.brawlExpNeeded(lv);
    T.brawlGrantExp(room, state, p, need - 1, 'normal');
    if (p.brawlLevel !== lv || p.brawlExp !== need - 1) return false;
    T.brawlGrantExp(room, state, p, 1, 'normal');
    return need === cost && p.brawlLevel === lv + 1 && p.brawlExp === 0 && p.brawlWeaponLevel === lv + 1;
  });
})());

report('B3 商店说明展示与 PVE 一致的经验分段',
  /升级花费与 PVE 一致/.test(gm) && /2~20级 1/.test(gm) && /81~90级 50/.test(gm));

/* ===================== C. 视野外特效过滤静态断言 ===================== */
report('C1 fx_event 入口统一视野门禁',
  /if \(msg && msg\.type === 'fx_event' && !fxEventInVision\(msg\.data\)\) return;/.test(gm) &&
  /if \(!d \|\| !d\.event \|\| !window\.FX \|\| !window\.FX\.minimal\) return;\s*if \(!fxEventInVision\(d\)\) return;/.test(gm));

report('C2 极简演出视野裁剪 + 全部落点不可见则不播放',
  /var hasCoords = fxEventVisPoints\(d\)\.length > 0;/.test(gm) &&
  /if \(d\.from && fxPosInVision\(d\.from\)\) a = l2CellCenterPrecise\(d\.from\);/.test(gm) &&
  /if \(d\.to && fxPosInVision\(d\.to\)\) b = l2CellCenterPrecise\(d\.to\);/.test(gm) &&
  /if \(hasCoords\) return; \/\/ 所有落点都在视野外 → 完全不显示/.test(gm) &&
  /window\.playMinimalFx = playMinimalFx/.test(gm));

report('C3 跳字 / 粒子 / 溅血 / NULL / 恐惧魔王特效全部接入视野门禁',
  /function showFloatText\(targetId, text, type\) \{\s*if \(!fxUnitInVision\(targetId\)\) return;/.test(gm) &&
  /function showSkillFloatText\(targetId, text, cls\) \{\s*if \(!fxUnitInVision\(targetId\)\) return;/.test(gm) &&
  /function handleHpFloatEvent\(d\) \{\s*if \(!fxUnitInVision\(d\.targetId\)\) return;/.test(gm) &&
  /function spawnBloodSplash\(targetId, damage\) \{\s*if \(!fxUnitInVision\(targetId\)\) return;/.test(gm) &&
  /function createParticlesAtCell\(x, y, type, count\) \{\s*if \(!isCellInMyVision\(Math\.round\(x\), Math\.round\(y\)\)\) return;/.test(gm) &&
  /function createParticles\(targetId, type, count\) \{\s*if \(!fxUnitInVision\(targetId\)\) return;/.test(gm) &&
  /function spawnNullMistCell\(x, y, size, ms\) \{[\s\S]{0,160}if \(!isCellInMyVision\(Math\.round\(x\), Math\.round\(y\)\)\) return;/.test(gm) &&
  /function playNullFx\(d\) \{\s*if \(!d \|\| !d\.event \|\| !fxEventInVision\(d\)\) return;/.test(gm) &&
  /function playDreadFx\(d\) \{\s*if \(!d \|\| !d\.event \|\| !fxEventInVision\(d\)\) return;/.test(gm) &&
  /if \(d\.from && !fxPosInVision\(d\.from\)\) a = b \? b : null;/.test(gm) &&
  /if \(d\.to && !fxPosInVision\(d\.to\)\) b = a \? a : null;/.test(gm));

report('C4 特效位置优化：精确半格插值 + 棋盘边界钳制 + 保留历史夹取兼容',
  /function l2CellCenterPrecise\(pos\)/.test(gm) &&
  /var x = Math\.max\(0, Math\.min\(maxX, pos\.x\)\);/.test(gm) &&
  /function fxClampBoardPoint\(p\)/.test(gm) &&
  /a = fxClampBoardPoint\(a\); b = fxClampBoardPoint\(b\);/.test(gm) &&
  /a = fxClampBoardPoint\(a\); b = fxClampBoardPoint\(b\); \/\/ v34\.15 落点夹进棋盘/.test(gm) &&
  /Math\.max\(0, Math\.min\(maxX, Math\.round\(pos\.x\)\)\)/.test(gm));

/* ===================== D. 视野 helper 运行时验证 ===================== */
const visionMatch = gm.match(/\/\/ ============ v34\.09 视野机制[\s\S]*?window\.canRangeSkillHitOutsideVision = canRangeSkillHitOutsideVision;/);
const helperMatch = gm.match(/\/\/ ============ v34\.15 视野外特效过滤与位置优化 ============[\s\S]*?window\.fxClampBoardPoint = fxClampBoardPoint;/);
report('D0 成功提取视野机制与特效门禁核心块', !!(visionMatch && helperMatch));
if (visionMatch && helperMatch) {
  const sandbox = {
    State: {
      game: {
        myId: 1,
        dayNight: { id: 'noon' }, // 视野=6
        players: [{ id: 1, position: { x: 4, y: 4 } }, { id: 2, position: { x: 5, y: 4 } }, { id: 3, position: { x: 11, y: 11 } }],
        summons: [{ id: 90, position: { x: 8, y: 4 } }],
        buildings: []
      }
    },
    $: () => ({ clientWidth: 400, clientHeight: 400 }),
    window: {}
  };
  try {
    const manhattanDist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
    // v1.0.3 视野段新增 feSameTeam 依赖（队友共享视野）；特效视野测试与队友无关，mock 恒 false
    const fn = new Function('State', '$', 'window', 'manhattanDist', 'feSameTeam', visionMatch[0] + '\n' + helperMatch[0] + '\nreturn { fxPosInVision, fxUnitInVision, fxEventInVision, fxEventVisPoints, fxClampBoardPoint, isCellInMyVision };');
    const H = fn(sandbox.State, sandbox.$, sandbox.window, manhattanDist, () => false);
    report('D1 fxPosInVision 正确区分视野内/外格',
      H.fxPosInVision({ x: 5, y: 4 }) === true &&
      H.fxPosInVision({ x: 11, y: 11 }) === false &&
      H.fxPosInVision(null) === false);
    report('D2 fxUnitInVision 覆盖 players/summons，找不到单位保守放行',
      H.fxUnitInVision(2) === true &&
      H.fxUnitInVision(3) === false &&
      H.fxUnitInVision(90) === true &&
      H.fxUnitInVision(999) === true);
    report('D3 fxEventInVision 任一落点可见即放行、全不可见则拦截、无坐标放行',
      H.fxEventInVision({ from: { x: 11, y: 11 }, to: { x: 8, y: 4 } }) === true &&
      H.fxEventInVision({ event: 'x', from: { x: 11, y: 11 }, to: { x: 10, y: 10 }, targetId: 3 }) === false &&
      H.fxEventInVision({ event: 'global_banner' }) === true);
    report('D4 fxClampBoardPoint 保留有限坐标、拒绝非有限坐标（v34.16 不再硬夹左上角）',
      (function () {
        const a = H.fxClampBoardPoint({ x: -50, y: 999 });
        return a.x === -50 && a.y === 999 &&
          H.fxClampBoardPoint({ x: 100, y: 100 }).x === 100 &&
          H.fxClampBoardPoint({ x: NaN, y: 5 }) === null &&
          H.fxClampBoardPoint(null) === null;
      })());
  } catch (e) {
    report('D0b helper eval 无异常', false, String(e));
  }
}

console.log('==== v34.15 专项: ' + pass + '/' + (pass + fail) + ' ====');
process.exit(fail ? 1 : 0);
