/* v1.0 专项：技能方向 bug 修复 + UI 舒适化
 * 用法: node tools/test_v1_0_skill_direction.js
 * 覆盖：四向/八向统一归一化、CSS 角度兜底、方向选点拦截与高亮、
 *       斜向剑气宽3格判定、喷嚏炮方向推导、UI 设计与版本收尾。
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

const gm = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const ls = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8');
const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const sw = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');
const comfort = fs.existsSync(path.join(WWW, 'css', 'ui-comfort.css'))
  ? fs.readFileSync(path.join(WWW, 'css', 'ui-comfort.css'), 'utf8') : '';

/* ===== S. 静态：前端方向工具 ===== */
report('S1 前端新增统一方向工具并挂到 window.__skillDirection',
  gm.includes('function normalizeFourDir(dx, dy)') &&
  gm.includes('function normalizeEightDir(dx, dy)') &&
  gm.includes('function fxSkillAngle(dx, dy)') &&
  gm.includes('window.__skillDirection = {') &&
  gm.includes('angle: fxSkillAngle'),
  {});

report('S2 纵向特效角度不再用 dirX || 1 兜底（旧版歪 45°）',
  !/Math\.atan2\(dirY \|\| 0, dirX \|\| 1\)/.test(gm) &&
  gm.includes('var ang = fxSkillAngle(dirX, dirY) + 90;') &&
  gm.includes('var baseDeg = fxSkillAngle(dirX, dirY);') &&
  gm.includes('var ang = fxSkillAngle(dirX, dirY); // v1.0 统一方向角度'),
  {});

report('S3 喷嚏炮前端统一四向归一化 + (0,0) 本地拦截保留选目标态',
  gm.includes('var _scDir = normalizeFourDir(target.x - _scSelf.position.x, target.y - _scSelf.position.y);') &&
  gm.includes('if (!_scDir.dirX && !_scDir.dirY) {') &&
  gm.includes("showToast('💨 请点击上/下/左/右方向的地块选择喷射方向', 'error')") &&
  gm.includes('_skillPayload.dirX = _scDir.dirX;'),
  {});

report('S4 方向型技能点自身格统一拦截 + 十字方向高亮 + 清理残留',
  gm.includes('var DIRECTION_SKILL_IDS = {') &&
  gm.includes("if (DIRECTION_SKILL_IDS[State.skillTargetId]) {") &&
  gm.includes("showToast('请点击自身以外的格子选择技能方向', 'error')") &&
  /if \(skillId === 'sneeze_cannon'\) \{\s*\/\/ v1.0 方向修复/.test(gm) &&
  gm.includes("scCell.classList.add('skill-dir-cell')") &&
  ls.length > 0 &&
  gm.includes("'sans-origin', 'skill-dir-cell')"),
  {});

/* ===== S. 静态：服务端方向工具 ===== */
report('S5 服务端统一方向工具 + _test 导出',
  ls.includes('function normalizeSkillDirection(dx, dy, eight)') &&
  ls.includes('function skillPerpOffset(dirX, dirY)') &&
  ls.includes('normalizeSkillDirection: normalizeSkillDirection') &&
  ls.includes('skillPerpOffset: skillPerpOffset') &&
  ls.includes('tickBladeWaves: tickBladeWaves'),
  {});

report('S6 斜向剑气不再用 3×3 双循环（旧版斜向变 AOE）',
  !/const perpX = Math\.abs\(w\.dirX\) === 0 \? 1 : 0/.test(ls) &&
  !/if \(perpX === 1 && py2 !== 0\) continue/.test(ls) &&
  ls.includes('const perp = skillPerpOffset(w.dirX, w.dirY);') &&
  ls.includes('const hx = w.x + perp.x * off, hy = w.y + perp.y * off;'),
  {});

report('S7 喷嚏炮服务端支持落点推导方向 + 四向归一化 + 拒绝零向量',
  ls.includes('scRawX = data.targetX - player.position.x;') &&
  ls.includes('const scDir = normalizeSkillDirection(scRawX, scRawY, false);') &&
  ls.includes('const scDx = scDir.dirX, scDy = scDir.dirY;') &&
  ls.includes("message: '喷嚏炮方向无效'"),
  {});

/* ===== S. 静态：UI 舒适化与版本收尾 ===== */
report('S8 UI 舒适化覆盖层接入并统一设计令牌',
  html.includes('css/ui-comfort.css?v=1') &&
  comfort.includes('--ui-r-lg: 14px') && comfort.includes('--ui-gap: 12px') &&
  comfort.includes('.mode-entry-card') && comfort.includes('.mode-service-btn, .action-card') &&
  comfort.includes('.modal-box, .pts-panel') && comfort.includes('.pve-custom-pull'),
  {});

report('S9 方向格可视化 + 资源版本 / SW 缓存版本同步',
  comfort.includes('.board-cell.skill-dir-cell') &&
  html.includes('js/game.js?v=225') && html.includes('js/local-server.js?v=196') &&
  html.includes('css/pve.css?v=44') &&
  sw.includes("mc-card-battle-v1.3.251") && sw.includes("'/public/css/ui-comfort.css'"),
  {});

/* ===== 提取前端纯函数做运行时校验 ===== */
function fnFromSource(src, name) {
  const start = src.indexOf('function ' + name + '(');
  if (start < 0) return null;
  const open = src.indexOf('{', start);
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}') { depth--; if (depth === 0) return src.slice(start, i + 1); }
  }
  return null;
}
const fe = {};
['normalizeFourDir', 'normalizeEightDir', 'fxSkillAngle'].forEach(n => {
  const code = fnFromSource(gm, n);
  try { fe[n] = new Function(code + '; return ' + n + ';')(); } catch (e) { fe[n] = null; }
});

/* ===== U. 运行时 ===== */
global.window = global; global.self = global;
global.document = {
  getElementById: () => null, querySelector: () => null, querySelectorAll: () => [],
  createElement: () => ({ style: {}, dataset: {}, classList: { add() {}, remove() {}, contains: () => false }, addEventListener() {}, appendChild() {}, remove() {}, querySelector: () => null, setAttribute() {} }),
  addEventListener() {}, body: { classList: { add() {}, remove() {}, contains: () => false }, appendChild() {} }
};
eval(ls);
const T = window.LocalGameServer._test;

report('U1 四向归一化：横/竖/斜/零向量前后端口径一致',
  !!fe.normalizeFourDir && !!T.normalizeSkillDirection &&
  [[3, 1], [-3, 1], [1, 3], [1, -3], [2, 2], [-2, 2], [0, 0], [0, -5], [5, 0]].every(([dx, dy]) => {
    const a = fe.normalizeFourDir(dx, dy), b = T.normalizeSkillDirection(dx, dy, false);
    return a && a.dirX === b.dirX && a.dirY === b.dirY &&
      (a.dirX === 0 || a.dirY === 0) && Math.abs(a.dirX) <= 1 && Math.abs(a.dirY) <= 1;
  }),
  { f: fe.normalizeFourDir ? fe.normalizeFourDir(2, 2) : null, s: T.normalizeSkillDirection(2, 2, false) });

report('U2 八向归一化：允许斜向且各轴符号正确',
  !!fe.normalizeEightDir && [[2, 3], [-4, 1], [0, -3], [0, 0]].every(([dx, dy]) => {
    const a = fe.normalizeEightDir(dx, dy), b = T.normalizeSkillDirection(dx, dy, true);
    return a && a.dirX === b.dirX && a.dirY === b.dirY;
  }) && fe.normalizeEightDir(2, 3).dirX === 1 && fe.normalizeEightDir(2, 3).dirY === 1,
  {});

report('U3 方向角度：纵向为 ±90°（旧 dirX||1 会得到 ±45°）',
  !!fe.fxSkillAngle &&
  Math.abs(fe.fxSkillAngle(0, -1) + 90) < 1e-9 &&
  Math.abs(fe.fxSkillAngle(0, 1) - 90) < 1e-9 &&
  Math.abs(fe.fxSkillAngle(-1, 0) - 180) < 1e-9 &&
  Math.abs(fe.fxSkillAngle(1, 1) - 45) < 1e-9 &&
  fe.fxSkillAngle(0, 0) === 0,
  { up: fe.fxSkillAngle && fe.fxSkillAngle(0, -1), down: fe.fxSkillAngle && fe.fxSkillAngle(0, 1) });

report('U4 垂直偏移：水平/纵向/斜向均给出正确的宽3格方向',
  [[1, 0, 0, 1], [-1, 0, 0, 1], [0, 1, 1, 0], [0, -1, 1, 0], [1, 1, -1, 1], [-1, 1, -1, -1]]
    .every(([dx, dy, ex, ey]) => {
      const p = T.skillPerpOffset(dx, dy);
      return p.x === ex && p.y === ey;
    }),
  { diag: T.skillPerpOffset(1, 1), horiz: T.skillPerpOffset(1, 0) });

function mkDuel() {
  const mk = (id) => T.buildPveAllyCharacter({ id: id, star: 6, level: 1 });
  const room = {
    id: 'rd_' + Math.random().toString(36).slice(2), mode: 'pve',
    players: [
      { name: '我', characterId: 'ssr', character: mk('ssr') },
      { name: '宽3格目标', characterId: 'alex', character: mk('alex') },
      { name: '3x3角落目标', characterId: 'alex', character: mk('alex') },
      { name: '友', characterId: 'steve', character: mk('steve') }
    ],
    ready: {}, spectators: [], pve: { stageId: 't', allyCount: 1 }
  };
  const state = T.createGameState(room);
  room.state = state;
  const players = state.players;
  players.forEach((p, i) => { p.id = 'p' + i; });
  players[0].team = 0; players[3].team = 0; players[1].team = 1; players[2].team = 1;
  state.board = state.board.map(row => row.map(c => ({ id: 'plain', name: '平原', passable: true, x: c.x, y: c.y })));
  players[0].position = { x: 3, y: 3 };
  players[1].position = { x: 5, y: 3 };   // 第一步 (4,4) 的垂直带上
  players[2].position = { x: 3, y: 3 };   // 旧 3×3 会命中，新宽3格不命中
  players[3].position = { x: 7, y: 7 };
  players.forEach(p => {
    p.hp = 500; p.maxHp = 500; p.armor = 0; p.shield = 0; p.effects = [];
    p.__noSkillCrit = true; p.pveAllyDodgeRate = 0;
    p.damageAmp = 0; p.skillDamageMult = 1; p.pveAtkMul = 1;
  });
  state.currentPlayerId = players[0].id; state.currentPlayerIndex = 0;
  state.weather = null;
  state.actionUsed = { move: false, attack: false, card: false, charge: false };
  return { room, state, me: players[0], inBand: players[1], corner: players[2], ally: players[3] };
}

{
  const c = mkDuel();
  c.state.bladeWaves = [{ id: 'bw_dir', ownerId: c.me.id, x: 3, y: 3,
    dirX: 1, dirY: 1, damage: 5, life: 6, source: 'blade_edge' }];
  const h0 = c.inBand.hp, c0 = c.corner.hp;
  T.tickBladeWaves(c.room, c.state);
  report('U5 斜向剑气只命中宽3格：带上目标掉血、3×3 角落目标不掉血',
    c.inBand.hp < h0 && c.corner.hp === c0,
    { inBandLost: h0 - c.inBand.hp, cornerLost: c0 - c.corner.hp });
}

{
  const c = mkDuel();
  c.me.skillCooldowns = {};
  T.handleUseSkill(c.room, c.me, { skillId: 'sneeze_cannon', targetX: 3, targetY: 0 });
  const s = c.me.ssrCannon;
  report('U6 喷嚏炮缺少 dirX/dirY 时从落点推导方向（向上）',
    !!s && s.dirX === 0 && s.dirY === -1 && s.charging === true,
    { s });
}

{
  const c = mkDuel();
  c.me.skillCooldowns = {};
  T.handleUseSkill(c.room, c.me, { skillId: 'sneeze_cannon', dirX: 1, dirY: 1 });
  report('U7 斜向非法方向包被归一到主轴（而非斜向蓄力）',
    !!c.me.ssrCannon && c.me.ssrCannon.dirX === 1 && c.me.ssrCannon.dirY === 0,
    { s: c.me.ssrCannon });
}

{
  const c = mkDuel();
  c.me.skillCooldowns = {};
  T.handleUseSkill(c.room, c.me, { skillId: 'sneeze_cannon', dirX: 0, dirY: 0 });
  report('U8 (0,0) 无效方向不进入蓄力状态',
    !(c.me.ssrCannon && c.me.ssrCannon.charging), { s: c.me.ssrCannon });
}

console.log('\n==== v1.0 技能方向 + UI 舒适化专项 ' + pass + '/' + (pass + fail) + ' PASS ====');
process.exit(fail ? 1 : 0);
