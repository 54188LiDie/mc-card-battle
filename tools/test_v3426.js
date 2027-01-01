/* v34.26 专项：视野最小2格 + 山脉/迷雾遮挡后方一格 + PVE 金坷垃开局选形态
 * 用法: node tools/test_v3426.js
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
const pv = fs.readFileSync(path.join(WWW, 'js', 'pve.js'), 'utf8');
const css = fs.readFileSync(path.join(WWW, 'css', 'style.css'), 'utf8');
const gradle = fs.readFileSync(path.join(ROOT, 'mobile-app', 'android', 'app', 'build.gradle'), 'utf8');

/* ===== A. 静态断言 ===== */
report('A1 版本串 bump v34.26+',
  /js\/local-server\.js\?v=(195|19[6-9]|2[0-9][0-9])/.test(html) &&
  /js\/game\.js\?v=(21[6-9]|2[23][0-9])/.test(html) &&
  /js\/pve\.js\?v=(59|6[0-9])/.test(html) &&
  /css\/style\.css\?v=27/.test(html) &&
  /mc-card-battle-v1\.3\.2(4[0-9]|[5-9][0-9])/.test(sw) &&
  /v34\.(2[6-9]|3[0-9]) · 点击检查更新|v1\.0(?:\.\d+)? · 点击检查更新/.test(html) &&
  /versionCode 342[6-9]|versionCode 343[0-9]|versionCode (10[0-9])/.test(gradle) && /versionName "34\.(2[6-9]|3[0-9])"|versionName "1\.0(?:\.\d+)?"/.test(gradle));

report('A2 视野最小2格（时段表 + Math.max(2, base)）',
  /dusk: 4, ziye: 3, midnight: 2, dawn: 3/.test(gm) &&
  /return Math\.max\(2, base\)/.test(gm));

report('A3 山脉/迷雾遮挡后方一格接入视野判定（v1.0.3 支持 fromPos 指定观察者）',
  /function visionBlockerTerrain\(cell\)/.test(gm) &&
  /cell\.id === 'mountain' \|\| cell\.id === 'fog'/.test(gm) &&
  /function isVisionBlockedByTerrain\(x, y, fromPos\)/.test(gm) &&
  /!isVisionBlockedByTerrain\(p\.position\.x, p\.position\.y, o\.position\)/.test(gm) &&
  /!isVisionBlockedByTerrain\(x, y, o\.position\)/.test(gm) &&
  /window\.isVisionBlockedByTerrain = isVisionBlockedByTerrain/.test(gm));

report('A4 金坷垃饰品定义与6★掉落池',
  /a_jin_kela: \{ id: 'a_jin_kela', name: '金坷垃', star: 6/.test(pv) &&
  /passive: \{ id: 'acc_form_choice', name: '开局变形'/.test(pv) &&
  /6: \[[^\]]*a_jin_kela[^\]]*\]/.test(pv));

report('A5 服务端注入金坷垃标记并按 startForms 开局变身',
  /tpl\.accFormChoice = accPassives\.indexOf\('acc_form_choice'\) >= 0/.test(ls) &&
  /var startForms = cfg\.startForms \|\| \{\}/.test(ls) &&
  /lidie1Transform\(room, room\.state, gp, sf\)/.test(ls) &&
  /snakeHimTransform\(room, room\.state, gp, sf, '【金坷垃】开局化身为'\)/.test(ls) &&
  /event: 'start_forms_applied'/.test(ls));

report('A6 前端开局形态选择弹窗与发包',
  /var START_FORM_CHOICES = \{/.test(gm) &&
  /function showStartFormModal\(cfg\)/.test(gm) &&
  /if \(!cfg\.startForms && showStartFormModal\(cfg\)\) return;/.test(gm) &&
  /startForms: cfg\.startForms \|\| null/.test(gm) &&
  /\.start-form-overlay \{/.test(css));

/* ===== B. 运行时：视野遮挡（提取视野核心函数块） ===== */
(function () {
  const m = gm.match(/\/\/ ============ v34\.09 视野机制[\s\S]*?window\.isCellInMyVision = isCellInMyVision;[\s\S]*?window\.isVisionBlockedByTerrain = isVisionBlockedByTerrain;/);
  report('B0 成功提取视野函数块', !!m);
  if (!m) return;
  const prevWindow = global.window, prevState = global.State, prevDist = global.manhattanDist, prevSame = global.feSameTeam;
  global.window = global.window || {};
  global.manhattanDist = function (a, b) { return Math.abs(a.x - b.x) + Math.abs(a.y - b.y); };
  // v1.0.3 队友共享视野：视野块新增 feSameTeam 依赖
  global.feSameTeam = function (a, b) { if (!a || !b) return false; if (String(a.id) === String(b.id)) return true; return a.team !== undefined && a.team === b.team; };
  try { eval(m[0]); } catch (e) { report('B0b eval 视野块无异常', false, String(e)); }
  const MVR = global.window.myVisionRadius;
  const ICV = global.window.isCellInMyVision;
  const IPV = global.window.isPlayerInMyVision;
  const BLK = global.window.isVisionBlockedByTerrain;

  const board = Array.from({ length: 10 }, (_, y) =>
    Array.from({ length: 10 }, (_, x) => ({ id: 'plain', x, y, passable: true })));
  global.State = {
    visionRevealed: {},
    game: {
      myId: 'me', dayNight: { id: 'midnight' },
      players: [
        { id: 'me', position: { x: 4, y: 4 }, fogHidden: false },
        { id: 'behind_m', position: { x: 4, y: 2 }, fogHidden: false },
        { id: 'behind_f', position: { x: 6, y: 4 }, fogHidden: false },
        { id: 'clear', position: { x: 4, y: 3 }, fogHidden: false }
      ],
      board
    }
  };
  report('B1 午夜迷雾中视野最低仍为2', MVR() === 2, MVR());
  // 山脉在正前方 (4,3)，其后方一格 (4,2) 被遮挡
  board[3][4].id = 'mountain';
  // 迷雾在右方 (5,4)，其后方一格 (6,4) 被遮挡
  board[4][5].id = 'fog';
  report('B2 山脉自身可见，后方一格不可见',
    ICV(4, 3) === true && BLK(4, 2) === true && ICV(4, 2) === false,
    { mountain: ICV(4, 3), behind: ICV(4, 2) });
  report('B3 迷雾自身可见，后方一格不可见',
    ICV(5, 4) === true && BLK(6, 4) === true && ICV(6, 4) === false,
    { fog: ICV(5, 4), behind: ICV(6, 4) });
  report('B4 无遮挡方向正常可见，棋子同步隐藏',
    ICV(4, 5) === true && IPV(global.State.game.players[3]) === true &&
    IPV(global.State.game.players[1]) === false && IPV(global.State.game.players[2]) === false);
  // 火/电磁点亮的额外视野可绕过地形遮挡
  global.State.visionRevealed['4,2'] = 1;
  report('B5 已点亮视野绕过地形遮挡', ICV(4, 2) === true && IPV(global.State.game.players[1]) === true);
  global.window = prevWindow; global.State = prevState; global.manhattanDist = prevDist; global.feSameTeam = prevSame;
})();

/* ===== C. 运行时：PVE 饰品与形态 ===== */
global.localStorage = {
  _d: {},
  getItem(k) { return this._d[k] !== undefined ? this._d[k] : null; },
  setItem(k, v) { this._d[k] = String(v); },
  removeItem(k) { delete this._d[k]; }
};
global.window = global; global.self = global;
global.document = {
  getElementById: () => null, querySelector: () => null, querySelectorAll: () => [],
  createElement: () => ({ style: {}, classList: { add() {}, remove() {}, contains: () => false }, addEventListener() {}, appendChild() {}, remove() {}, querySelector: () => null, setAttribute() {} }),
  addEventListener() {}, body: { classList: { add() {}, remove() {}, contains: () => false }, appendChild() {} }
};
eval(ls);
eval(pv);
const T = window.LocalGameServer._test;
const P = window.PVE;

report('C1 金坷垃在 ACC_DEFS / ACC_POOL 中可被查询与掉落',
  !!(P.ACC_DEFS.a_jin_kela && P.ACC_DEFS.a_jin_kela.passive.id === 'acc_form_choice' &&
    P.ACC_POOL[6].includes('a_jin_kela') && P.accDef('a_jin_kela').name === '金坷垃'));

report('C2 服务端 buildPveAllyCharacter 注入 accFormChoice 标记',
  T.buildPveAllyCharacter({ id: 'lidie1', star: 6, accPassives: ['acc_form_choice'] }).accFormChoice === true &&
  !T.buildPveAllyCharacter({ id: 'lidie1', star: 6, accPassives: [] }).accFormChoice);

report('C3 李蝶一号开局变身烈炎/紫电保留养成面板基准', (function () {
  const a = T.buildPveAllyCharacter({ id: 'lidie1', star: 6, level: 10, accPassives: ['acc_form_choice'] });
  const p = { characterId: 'lidie1', character: Object.assign({}, a), lidie1Form: 'wudao',
    hp: a.maxHp, maxHp: a.maxHp, attack: a.attack, baseAttack: a.attack,
    chargedAttack: a.chargedAttack, armor: a.armor,
    pveLidie1Atk: a.pveLidie1Atk, pveLidie1Charged: a.pveLidie1Charged,
    pveLidie1Hp: a.pveLidie1Hp, pveLidie1Armor: a.pveLidie1Armor };
  const ok = T.lidie1Transform(null, null, p, 'lieyan');
  return ok && p.lidie1Form === 'lieyan' && p.lidie1FormTransformed === true &&
    p.attack > a.pveLidie1Atk / 4 && p.maxHp > 50;
})());

report('C4 蛇刃Him 开局变身为噬魂·蛇刃-解放保持攻击强化', (function () {
  const a = T.buildPveAllyCharacter({ id: 'snake_him', star: 6, accPassives: ['acc_form_choice'] });
  const p = { characterId: 'snake_him', character: Object.assign({}, a), snakeForm: 'liberated',
    hp: a.maxHp, maxHp: a.maxHp, attack: a.attack, baseAttack: a.attack,
    armor: a.armor, pveSnakeAtk: a.pveSnakeAtk };
  const ok = T.snakeHimTransform(null, null, p, 'devoured', '【金坷垃】开局化身为');
  return ok && p.snakeForm === 'devoured' && p.attack > 200 && p.characterName === '噬魂·蛇刃-解放';
})());

console.log('\n==== v34.26 视野优化 + 金坷垃专项：' + pass + ' PASS / ' + fail + ' FAIL ====');
process.exit(fail ? 1 : 0);
