/* v34.01 回归专项：李蝶一号冲锋小回合化 / 武术格挡无CD跨回合 / 形态元素统一 / 点券共用入口
 * ① 无畏冲锋+烈焰冲锋改为每小回合推进：tick 遍历所有活跃冲锋、各自用 owner 定位移动。
 * ② 武术格挡无冷却、非自己回合也能用：cd0、移除成功/超时设CD、移除 trySansMissWindow 的CD门、前后端放行非回合。
 * ③ 烈炎形态所有伤害视为火、紫电视为电磁（真伤 ignoreArmor 除外）：applyDamage 入口注入 opts.element。
 * ④ PVE/PVP 共用点券 + PVE 专门养成补给入口：单一 balance、PVE 中心 shop 直达按钮、共用说明。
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
const gj = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const pts = fs.readFileSync(path.join(WWW, 'js', 'points.js'), 'utf8');
const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');

/* ===== A. 冲锋每小回合推进 ===== */
report('A1 tick 遍历所有活跃冲锋（不再按 ownerId===player.id 过滤）',
  ls.includes('function tickLidie1ChargeOnTurnStart') &&
  ls.includes('var charges = state.ld1Charges.filter(function (c) {') &&
  /c\.active && c\.turnsLeft > 0 && !c\.dead/.test(ls));
report('A2 tick 用各冲锋 owner 定位移动/结算（无需当前回合玩家是李蝶一号）',
  /var owner = \(state\.players \|\| \[\]\)\.find\(function \(p\) \{ return p\.id === charge\.ownerId && p\.alive; \}\)/.test(ls) &&
  ls.includes('if (!owner || owner.characterId !== \'lidie1\') return;') &&
  ls.includes('var step = lidie1ChargeStep(room, state, owner, charge, owner.id);'));
report('A3 撞击伤害/强化普攻/死亡结算均用 owner',
  ls.includes('applySummonDamage(room, state, hit, charge.damage, owner)') &&
  ls.includes('applyDamage(hit, charge.damage, state, owner, {') &&
  ls.includes('lidie1SetEnhancedAttack(owner, charge.enhance') &&
  ls.includes('checkDeath(room, state, hit, owner)'));
report('A4 每小回合调用点在玩家回合开始（advanceTurn），且烈焰冲锋共用同一 charge 链',
  ls.includes("tickLidie1ChargeOnTurnStart(room, state, nextPlayer)") &&
  ls.includes("state.ld1Charges.push(fcharge)") && ls.includes("state.ld1Charges.push(charge)"));
report('A5 技能文案改为「小回合」',
  /name: '无畏冲锋'[\s\S]{0,120}每小回合移动2格/.test(ls) &&
  /name: '烈焰冲锋'[\s\S]{0,120}每小回合移动3格/.test(ls));

/* ===== B. 武术格挡无CD + 非自己回合可用 ===== */
report('B1 技能定义 cd:0（CHAR_DEFS + 形态表两处）',
  (ls.match(/id: 'ld1_guard', name: '武术格挡', cd: 0/g) || []).length === 2);
report('B2 trySansMissWindow 移除 CD 门（无 CD>0 跳过弹窗）',
  !/target\.skillCooldowns\.ld1_guard \|\| 0\) > 0\) return false/.test(ls) &&
  ls.includes('v34.01 李蝶一号【武术格挡】无冷却：每次受击均可响应'));
report('B3 成功/超时不再设置 ld1_guard CD',
  !/player\.skillCooldowns\.ld1_guard = 1/.test(ls) &&
  !/target\.skillCooldowns\.ld1_guard = 1/.test(ls));
report('B4 服务端回合校验对 ld1_guard 放行（非自己回合可主动用；v34.03 仅武道形态）',
  ls.includes("var isLidie1GuardFree = data.action === 'use_skill' && data.skillId === 'ld1_guard' &&") &&
  /gamePlayer\.characterId === 'lidie1' && \(gamePlayer\.lidie1Form \|\| 'wudao'\) === 'wudao'/.test(ls) &&
  ls.includes('!isSansMissResponse && !isLidie1GuardFree &&'));
report('B5 前端 useSkill 放行 ld1_guard 非回合点击（v34.03 仅武道形态）',
  /_guardFree = skillId === 'ld1_guard' && _myL1Form === 'wudao'/.test(gj) &&
  gj.includes("skillId !== 'sans_miss' && !_guardFree"));
report('B6 保留 MISS/格挡共用窗口与 0.5 秒时长',
  ls.includes("if (player.characterId === 'lidie1') return 500;") &&
  ls.includes("(target && target.characterId === 'lidie1') ? 'ld1_guard' : 'sans_miss'"));

/* ===== C. 形态元素统一（真伤除外） ===== */
report('C1 applyDamage 入口按形态注入火/电磁元素',
  ls.includes("if (damage > 0 && attacker && attacker.characterId === 'lidie1' && !opts.ignoreArmor) {") &&
  ls.includes("if (attacker.lidie1Form === 'lieyan') opts.element = 'fire';") &&
  ls.includes("else if (attacker.lidie1Form === 'zidian') opts.element = 'lightning';"));
report('C2 真伤(ignoreArmor)除外——注入条件含 !opts.ignoreArmor',
  /characterId === 'lidie1' && !opts\.ignoreArmor\) \{\s*\n\s*if \(attacker\.lidie1Form === 'lieyan'\)/.test(ls));

/* ===== D. 点券共用 + PVE 专门入口 ===== */
report('D1 点券余额单一字段（PVE/PVP 共用）',
  /function blankData\(\) \{ return \{ balance: 0, lifetime: 0/.test(pts) &&
  !/pveBalance|pvpBalance/.test(pts));
report('D2 PVE 中心新增专门养成补给入口，直达 shop 页签',
  html.includes("onclick=\"PointsUI.open('shop','pve')\"") &&
  html.includes('点券养成补给') &&
  html.includes('点券购买经验 / 突破材料'));
report('D3 点券中心明确「共用同一余额」说明',
  pts.includes('PVE / PVP 共用同一余额') &&
  /tip = isPve \? '共用余额/.test(pts));
report('D4 PVE 兑换项含经验/突破材料（历史能力保留）',
  pts.includes("id: 'exp500'") && pts.includes("id: 'matIron2'") &&
  pts.includes("e.target === 'pveExp' || e.target === 'pveMat'"));

/* ===== 运行时 ===== */
global.window = global; global.self = global;
global.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {}, clear: () => {} };
global.document = {
  getElementById: () => null, querySelector: () => null, querySelectorAll: () => [],
  createElement: () => ({ style: {}, classList: { add() {}, remove() {}, contains: () => false }, addEventListener() {}, appendChild() {}, remove() {}, querySelector: () => null, setAttribute() {} }),
  addEventListener() {}, body: { classList: { add() {}, remove() {}, contains: () => false }, appendChild() {} }
};
eval(ls);
const L = window.LocalGameServer && window.LocalGameServer._test;

report('R1 运行时导出 tickLidie1ChargeOnTurnStart', !!(L && typeof L.tickLidie1ChargeOnTurnStart === 'function'));
report('R2 形态表 cd:0（运行时）',
  !!(L && L.LIDIE1_FORM_ABILITIES.wudao.find(a => a.id === 'ld1_guard').cd === 0));

if (L && typeof L.tickLidie1ChargeOnTurnStart === 'function') {
  let _id = 0;
  function mkOwner(form) {
    return {
      id: 'p_ld1_' + (++_id), name: '李蝶一号', isAI: false, characterId: 'lidie1',
      lidie1Form: form || 'wudao', hp: 50, maxHp: 50, attack: 4, armor: 2,
      position: { x: 3, y: 6 }, alive: true, team: 0, skillCooldowns: {}, effects: []
    };
  }
  const board = Array.from({ length: 8 }, () => Array.from({ length: 8 }, () => ({ passable: true, absorbed: false, effect: null })));

  // 冲锋每个小回合推进：即使"当前回合玩家"不是冲锋拥有者，也应推进拥有者的冲锋
  const owner = mkOwner('wudao');
  const other = { id: 'p_other', name: '其他玩家', isAI: false, characterId: 'alex', hp: 100, maxHp: 100,
    position: { x: 0, y: 0 }, alive: true, team: 1, skillCooldowns: {}, effects: [] };
  const charge = { id: 'ld1_charge_test', ownerId: owner.id, dirX: 0, dirY: -1, turnsLeft: 3, stepPerTurn: 2, active: true, damage: 15, element: null };
  const state = { started: true, mode: 'pvp', board, players: [owner, other], currentPlayerIndex: 1,
    currentPlayerId: other.id, actionUsed: {}, log: [], ld1Charges: [charge] };
  const room = { id: 'r_t3401', mode: 'pvp', players: [owner, other], state, _boardSig: null };
  L.tickLidie1ChargeOnTurnStart(room, state, other); // 传入"其他玩家"作为当前回合玩家
  report('R3 非拥有者回合也推进拥有者冲锋（每小回合移动）', owner.position.y === 4 && charge.turnsLeft === 2,
    { y: owner.position.y, turnsLeft: charge.turnsLeft });
  L.tickLidie1ChargeOnTurnStart(room, state, other);
  report('R4 再一个回合继续推进（逐小回合）', owner.position.y === 2 && charge.turnsLeft === 1,
    { y: owner.position.y, turnsLeft: charge.turnsLeft });

  // 烈焰冲锋：同一 tick 链、每小回合推进
  const fowner = mkOwner('lieyan');
  const fcharge = { id: 'ld1_charge_test2', ownerId: fowner.id, dirX: 0, dirY: -1, turnsLeft: 2, stepPerTurn: 3, active: true, damage: 15, element: 'fire' };
  const fstate = { started: true, mode: 'pvp', board, players: [fowner, other], currentPlayerIndex: 1,
    currentPlayerId: other.id, actionUsed: {}, log: [], ld1Charges: [fcharge] };
  const froom = { id: 'r_t3401f', mode: 'pvp', players: [fowner, other], state: fstate, _boardSig: null };
  L.tickLidie1ChargeOnTurnStart(froom, fstate, other);
  report('R5 烈焰冲锋也每小回合推进（3格）', fowner.position.y === 3 && fcharge.turnsLeft === 1,
    { y: fowner.position.y, turnsLeft: fcharge.turnsLeft });

  // 形态元素：烈炎→火，紫电→电磁，真伤不变
  function dmgWith(form, opts) {
    const atk = mkOwner(form);
    const tgt = { id: 'p_tgt', name: '目标', characterId: 'alex', hp: 100, maxHp: 100, armor: 0, alive: true, team: 1,
      position: { x: 3, y: 5 }, effects: [], skillCooldowns: {} };
    const st = { started: true, mode: 'pvp', board, players: [atk, tgt], log: [], actionUsed: {} };
    const ro = { id: 'r_elem', mode: 'pvp', players: [atk, tgt], state: st, _boardSig: null };
    L.applyDamage(tgt, 10, st, atk, Object.assign({ room: ro }, opts || {}));
    return tgt;
  }
  const fireTgt = dmgWith('lieyan', {});
  const elecTgt = dmgWith('zidian', {});
  report('R6 烈炎形态普攻视为火（元素侵凌计数含 fire）',
    !!(fireTgt.elemHitCounters && fireTgt.elemHitCounters.fire >= 1),
    fireTgt.elemHitCounters);
  report('R7 紫电形态普攻视为电磁（元素侵凌计数含 lightning）',
    !!(elecTgt.elemHitCounters && elecTgt.elemHitCounters.lightning >= 1),
    elecTgt.elemHitCounters);
  const trueTgt = dmgWith('zidian', { ignoreArmor: true });
  report('R8 真伤(ignoreArmor)不被赋予元素（无元素侵凌计数）',
    !(trueTgt.elemHitCounters && (trueTgt.elemHitCounters.lightning || trueTgt.elemHitCounters.fire)),
    trueTgt.elemHitCounters);
}

console.log('\n==== ' + pass + ' passed, ' + fail + ' failed ====');
process.exit(fail ? 1 : 0);
