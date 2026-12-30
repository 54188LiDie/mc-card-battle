/**
 * v33.29 专项测试：
 *  1) Chara 实战血量改为 45（绕过全局 HP_BALANCE_MULT=1.5），其他角色不受影响
 *  2) Chara 技能特效锐利化：多边形硬边刀光、去除圆角/模糊、drop-shadow 轮廓光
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

const srvSrc = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8');
const bcss = fs.readFileSync(path.join(WWW, 'css', 'board.css'), 'utf8');
const idxSrc = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const swSrc = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'desktop-app', 'package.json'), 'utf8'));

/* ================= 版本 ================= */
report('VER SW v1.3.251', swSrc.includes('mc-card-battle-v1.3.251'));
report('VER local-server.js?v=196', idxSrc.includes('js/local-server.js?v=196'));
report('VER board.css?v=118', idxSrc.includes('css/board.css?v=118'));
report('VER PC 1.0.0', /^(1\.0\.0|1\.0(\.0)?)$/.test(pkg.version));

/* ================= 静态：血量特例 ================= */
report('S1 Chara 血量特例源码存在',
  /def\.id === 'chara'(\s*\|\|\s*def\.id === '[^']+')*( \|\| def\.id === 'time_traveler')?( \|\| def\.id === '[a-z_0-9]+')* \? 1 : HP_BALANCE_MULT/.test(srvSrc) &&
  srvSrc.includes('v33.29 Chara 血量特例'));

/* ================= 静态：锐利特效 ================= */
report('S2 剑气用楔形 polygon 硬边 + 展开动画',
  bcss.includes('clip-path: polygon(0 0, 58% 0, 100% 50%, 58% 100%, 0 100%)') &&
  bcss.includes('@keyframes charaQiFire') &&
  bcss.includes('border-radius: 0; /* v33.29 锐利化'));

report('S3 随机斩击双尖柳叶刀 + 硬边渐变 + 0.28s 节奏保留',
  bcss.includes('.chara-random-slash {') &&
  bcss.includes('clip-path: polygon(0 50%, 30% 0, 70% 0, 100% 50%, 70% 100%, 30% 100%)') &&
  bcss.includes('animation: charaRandomSlash .28s') &&
  bcss.includes('@keyframes charaRandomSlash'));

report('S4 连砍刀光双尖多边形 + 轮廓光',
  bcss.includes('clip-path: polygon(0 50%, 16% 0, 84% 0, 100% 50%, 84% 100%, 16% 100%)') &&
  bcss.includes('drop-shadow(0 0 3px rgba(255,255,255,.95))'));

report('S5 剑风/旋刀改为八角星锐利多边形',
  bcss.includes('.chara-wind-burst') &&
  bcss.includes('polygon(50% 0, 61% 35%, 100% 50%, 61% 65%, 50% 100%, 39% 65%, 0 50%, 39% 35%)') &&
  bcss.includes('polygon(50% 0, 68% 32%, 100% 50%, 68% 68%, 50% 100%, 32% 68%, 0 50%, 32% 32%)'));

report('S6 位移残影/拉回轨迹去除 blur 改楔形',
  bcss.includes('polygon(0 12%, 62% 0, 100% 50%, 62% 100%, 0 88%)') &&
  bcss.includes('polygon(0 20%, 82% 0, 100% 50%, 82% 100%, 0 80%)'));

report('S7 大招落点菱形准星 + 红幕网格保留',
  bcss.includes('transform: scale(.9) rotate(45deg)') &&
  bcss.includes('.chara-ult-overlay') && bcss.includes('repeating-linear-gradient'));

// Chara 特效区块内不得再有 blur / 圆角 / 矩形柔光 box-shadow
const charaCss = bcss.slice(bcss.indexOf('/* ============ v33.26 Chara 特效'),
  bcss.indexOf('/* ============ v33.26 Chara 特效') + 4200);
report('S8 旧圆润样式已清除（无 blur/圆角/box-shadow）',
  !/blur\(/.test(charaCss) && !/border-radius:\s*(50%|8px|6px|20px)/.test(charaCss) &&
  !/box-shadow/.test(charaCss));

/* ================= 动态：血量 ================= */
function evalServer() {
  global.localStorage = { getItem: () => null, setItem: () => {}, remove: () => {} };
  global.window = global; global.self = global;
  global.document = {
    getElementById: () => null, querySelector: () => null, querySelectorAll: () => [],
    createElement: () => ({ style: {}, classList: { add() {}, remove() {}, contains: () => false }, addEventListener() {}, appendChild() {}, remove() {}, querySelector: () => null, setAttribute() {} }),
    addEventListener() {}, body: { classList: { add() {}, remove() {}, contains: () => false }, appendChild() {} }
  };
  eval(fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8'));
  return window.LocalGameServer._test;
}
(async function () {
  const T = evalServer();
  const charaTpl = T.createCharacterTemplate('chara');
  report('D1 Chara 实战模板血量 45', charaTpl.hp === 45 && charaTpl.maxHp === 45,
    { hp: charaTpl.hp, maxHp: charaTpl.maxHp });

  const steveTpl = T.createCharacterTemplate('steve');
  report('D2 其他角色仍吃 1.5 倍率（史蒂夫 45→68，未误伤）',
    steveTpl.hp === 68 && steveTpl.maxHp === 68,
    { hp: steveTpl.hp, maxHp: steveTpl.maxHp });

  const sansTpl = T.createCharacterTemplate('sans');
  report('D3 Sans 等其他联动角色仍吃 1.5 倍率',
    sansTpl.hp === Math.round((T.CHARACTER_DEFINITIONS.sans.hp || 0) * 1.5),
    { hp: sansTpl.hp, def: T.CHARACTER_DEFINITIONS.sans.hp });

  console.log('\n========== v33.29 锐利特效+血量 专项: ' + pass + ' PASS / ' + fail + ' FAIL ==========');
  process.exit(fail > 0 ? 1 : 0);
})();
