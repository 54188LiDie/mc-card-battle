/**
 * v33.25 专项测试：
 *  1) 审判炮群召唤后蓄力一个大回合：turnProgress 未推进不发射，推进1后齐射
 *  2) 一技能龙骨炮激光坐标夹取，修复射线终点半格越界导致激光不显示
 *  3) 移除旧粒子小激光（window.FX.beam 连发），仅保留变大变小粗激光
 *  4) 版本断言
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
const gameSrc = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const idxSrc = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const swSrc = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'desktop-app', 'package.json'), 'utf8'));

/* ================= 版本 ================= */
report('VER SW v1.3.249', swSrc.includes('mc-card-battle-v1.3.249'));
report('VER local-server.js?v=195', idxSrc.includes('js/local-server.js?v=195'));
report('VER js/game.js?v=224', idxSrc.includes('js/game.js?v=224'));
report('VER board.css?v=118 (未改)', idxSrc.includes('css/board.css?v=118'));
report('VER PC 1.0.0', /^(1\.0\.0|1\.0(\.0)?)$/.test(pkg.version));

/* ================= 蓄力一个大回合 ================= */
report('SRV1 召唤时写入 chargeTurn',
  srvSrc.includes('var jdChargeTurn = (typeof state.turnProgress ===') &&
  srvSrc.includes('chargeTurn: jdChargeTurn'));
report('SRV2 发射门槛为满一个大回合',
  srvSrc.includes('if (turnNow - chargeTurn >= 1) ready.push(entry);') &&
  srvSrc.includes('state.pendingSansBlasters = waiting;'));
report('SRV3 技能描述与日志已同步',
  srvSrc.includes('蓄力一个大回合（所有玩家各行动一次）后发射') &&
  srvSrc.includes('蓄力一轮完毕，环绕的六发龙骨炮同时开火'));
report('FE1 召唤提示改为蓄力一轮',
  gameSrc.includes('蓄力一轮后齐射') && !gameSrc.includes('下回合齐射'));

/* ================= 激光显示修复 ================= */
report('FE2 坐标夹取函数存在',
  gameSrc.includes('function l2CellCenterClamped(pos)') &&
  gameSrc.includes('Math.max(0, Math.min(maxX, Math.round(pos.x)))') &&
  gameSrc.includes('Math.max(0, Math.min(maxY, Math.round(pos.y)))'));
report('FE3 sans_blaster 使用夹取坐标',
  /var a = l2CellCenterClamped\(d\.from\);/.test(gameSrc) &&
  /var b = l2CellCenterClamped\(d\.to\);/.test(gameSrc));
report('FE4 棋盘未就绪兜底',
  gameSrc.includes('棋盘 DOM 尚未就绪时用棋盘矩形中心'));
report('FE5 旧粒子小激光已移除',
  !gameSrc.includes("window.FX.beam(a.x, a.y, b.x, b.y") &&
  gameSrc.includes('已移除旧粒子小激光'));
report('FE6 变大变小粗激光保留',
  gameSrc.includes("className = 'sans-gb-beam'") &&
  gameSrc.includes("className = 'sans-gb-beam-core'"));

/* ================= MISS 闪避一切攻击 ================= */
report('SRV4 技能/卡牌伤害统一走 MISS 受击窗口',
  /function applyDamage\([\s\S]{0,6000}?missDeferred: true/.test(srvSrc) &&
  srvSrc.includes('v33.25 Sans【MISS】闪避一切攻击'));
report('SRV5 窗口内整批挂起 + 超时整批补算',
  srvSrc.includes('missPd.deferred.push(missEntry)') &&
  srvSrc.includes('pdMiss.deferred.forEach'));
report('SRV6 普攻不重复弹窗',
  srvSrc.includes('noMissPrompt: true') &&
  srvSrc.includes('普攻已在 handleAttack 阶段挂起 MISS 窗口'));
report('SRV7 被挂起的段不显示假伤害/不减大招CD',
  srvSrc.includes('if (r && r.missDeferred) { segDmgs.push(0); continue; }'));
report('SRV8 技能描述覆盖技能与卡牌',
  (srvSrc.includes('受到攻击时有0.5秒窗口点击本技能即可闪避此次伤害') ||
   srvSrc.includes('受到攻击时有0.3秒窗口点击本技能即可闪避此次伤害'))); // v33.34 0.5→0.3

/* ================= 动态验证蓄力时机 ================= */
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
  try {
    const T = evalServer();
    const L = global.window.LocalGameServer;
    const owner = { id: 'u_judge', name: 'Sans', characterId: 'sans', alive: true,
      hp: 20, maxHp: 20, skillCooldowns: {}, effects: [], position: { x: 1, y: 1 } };
    const state = {
      started: true, turnProgress: 5, turn: 8, players: [owner], summons: [], log: [],
      pendingSansBlasters: [{ ownerId: owner.id, from: { x: 1, y: 1 }, to: { x: 3, y: 1 },
        hits: 5, baseDamage: 1, chargeTurn: 5 }]
    };
    const room = { id: 'r_judge', players: [owner], state: state };

    report('RUN1 蓄力中（同一大回合）不发射',
      T.processPendingSansBlasters(room, state) === 0 && state.pendingSansBlasters.length === 1);

    state.turnProgress = 6;
    const fired = T.processPendingSansBlasters(room, state);
    report('RUN2 大回合推进后齐射并清空队列',
      fired === 1 && state.pendingSansBlasters.length === 0, { fired: fired, left: state.pendingSansBlasters.length });

    // 旧格式（无 chargeTurn）兼容：按当前回合重新起算，不会误发射
    state.pendingSansBlasters = [{ ownerId: owner.id, from: { x: 1, y: 1 }, to: { x: 3, y: 1 }, hits: 5, baseDamage: 1 }];
    report('RUN3 旧记录无 chargeTurn 时按当前回合重新计时（不误发射）',
      T.processPendingSansBlasters(room, state) === 0 && state.pendingSansBlasters.length === 1);

    // ---- MISS 闪避技能/卡牌伤害 ----
    const sans = { id: 'u_miss_sans', name: 'Sans', characterId: 'sans', alive: true,
      hp: 20, maxHp: 20, armor: 1, team: 0, skillCooldowns: {}, effects: [], position: { x: 2, y: 2 } };
    const foe = { id: 'u_miss_foe', name: '敌人', alive: true, hp: 30, maxHp: 30,
      team: 1, skillCooldowns: {}, effects: [], position: { x: 3, y: 2 } };
    const mState = { started: true, board: [[{ passable: true }]], players: [sans, foe],
      currentPlayerIndex: 0, currentPlayerId: foe.id,
      summons: [], log: [], turn: 1, turnProgress: 1, pendingSansMiss: null };
    const mRoom = { id: 'r_miss_all', players: [sans, foe], state: mState };
    L._lobby.rooms.set(mRoom.id, mRoom);

    const hp0 = sans.hp;
    const r1 = T.applyDamage(sans, 7, mState, foe, { skillId: 'test_skill' });
    report('RUN4 技能伤害被 MISS 窗口挂起且未扣血',
      !!(r1 && r1.missDeferred) && sans.hp === hp0 &&
      !!(mState.pendingSansMiss && mState.pendingSansMiss.deferred.length === 1));

    const r2 = T.applyDamage(sans, 7, mState, foe, { cardId: 'test_card' });
    report('RUN5 卡牌伤害并入同一批挂起',
      !!(r2 && r2.missDeferred) && mState.pendingSansMiss.deferred.length === 2);

    T.handleSansMissResponse(null, sans, {});
    report('RUN6 点中 MISS 后整批闪避、血量不变',
      mState.pendingSansMiss === null && sans.hp === hp0,
      { hp: sans.hp, pending: mState.pendingSansMiss });

    sans.sansMissLockUntil = 0;
    const hp1 = sans.hp;
    T.applyDamage(sans, 7, mState, foe, { skillId: 'test_skill2' });
    await new Promise(r => setTimeout(r, 650));
    report('RUN7 窗口超时后技能伤害正常补算',
      sans.hp < hp1 && mState.pendingSansMiss === null, { before: hp1, after: sans.hp });
    L._lobby.rooms.delete(mRoom.id);
  } catch (e) {
    report('RUN0 动态测试执行异常', false, String(e && e.stack || e));
  }
  console.log('\nTOTAL ' + (pass + fail) + ' | PASS ' + pass + ' | FAIL ' + fail);
  process.exit(fail ? 1 : 0);
})();
