/**
 * v32.29 —— AI 移动 bug 专项测试
 *  根因：AI 寻路按 player.moveRange 计算目标，但 handleMove 按「有效移动范围」判定
 *        （减速 move_restricted 只能走1格）→ AI 算出2格目标被拒 → 整回合原地不动。
 *  修复：① getEffectiveMoveRange 统一口径（AI 5 处寻路 + handleMove + 前端高亮）
 *        ② tryAIMove 落地校验 + 合法格兜底，绝不让一回合白给
 *        ③ 被硬控（stun/obsidian/move_lock/move_ban）时不再做无意义尝试
 *        ④ handleMove 拒绝分支返回 false 并记录 _moveReject（AI 可感知 / 测试可断言）
 *        ⑤ AI 行动时间预算 5500→4200，给普攻+移动留出余量
 */
const fs = require('fs');
const path = require('path');

let playwright;
try { playwright = require('playwright-core'); }
catch (e) {
  const cand = [
    'C:/Users/admin/.workbuddy/binaries/node/workspace/node_modules/playwright-core',
    'C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/node_modules/playwright-core'
  ];
  for (const c of cand) { try { playwright = require(c); break; } catch (e2) {} }
  if (!playwright) { console.error('playwright-core not found'); process.exit(1); }
}
const CHROME_CANDIDATES = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe'
];
const chromePath = CHROME_CANDIDATES.find(p => fs.existsSync(p));
if (!chromePath) { console.error('chrome not found'); process.exit(1); }

const BASE = process.env.TEST_BASE || 'http://127.0.0.1:8899';
const ROOT = 'C:/Users/admin/WorkBuddy/2026-06-25-10-42-17';
const WWW = ROOT + '/mobile-app/www';

const results = [];
function report(name, ok, detail) {
  results.push({ name, ok: !!ok });
  console.log((ok ? 'PASS' : 'FAIL') + ' | ' + name + (detail ? ' | ' + detail : ''));
}

const serverSrc = fs.readFileSync(path.join(WWW, 'js/local-server.js'), 'utf8');
const gameSrc = fs.readFileSync(path.join(WWW, 'js/game.js'), 'utf8');
const htmlSrc = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const swSrc = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');

console.log('\n---------- S 系列：源码断言 ----------');

report('S1 版本号 bump（local-server?v=51 / game?v=53 / sw 1.3.49）',
  htmlSrc.includes('js/local-server.js?v=78') && htmlSrc.includes('js/game.js?v=89') &&
  swSrc.includes("CACHE_NAME = 'mc-card-battle-v1.3.58'"));

report('S2 getEffectiveMoveRange：减速(move_restricted)时返回 1',
  /function getEffectiveMoveRange\(state, player\)[\s\S]{0,400}move_restricted[\s\S]{0,60}return 1;/.test(serverSrc));

report('S3 AI 五个寻路函数全部改用 getEffectiveMoveRange（findBestMove/findPathStep/findWanderMove/findRetreatMove/findWeatherAwareMove）',
  /function findBestMove\(board, aiPlayer, enemy, state\)[\s\S]{0,200}getEffectiveMoveRange\(state, aiPlayer\)/.test(serverSrc) &&
  /function findPathStep\(board, aiPlayer, goalPos, state, goalRange, opts\)[\s\S]{0,600}getEffectiveMoveRange\(state, aiPlayer\)/.test(serverSrc) &&
  /function findWanderMove\(board, aiPlayer, state\)[\s\S]{0,200}getEffectiveMoveRange\(state, aiPlayer\)/.test(serverSrc) &&
  /function findRetreatMove\(board, aiPlayer, enemies, state\)[\s\S]{0,200}getEffectiveMoveRange\(state, aiPlayer\)/.test(serverSrc) &&
  /if \(d > getEffectiveMoveRange\(state, aiPlayer\)\) continue;/.test(serverSrc));

report('S4 findPathStep 的 maxIdx/距离判定改用 moveRange 局部变量（不再用裸 aiPlayer.moveRange）',
  serverSrc.includes('const moveRange = getEffectiveMoveRange(state, aiPlayer);') &&
  serverSrc.includes('const maxIdx = Math.min(path.length - 1, Math.max(1, moveRange));') &&
  !/aiPlayer\.moveRange\) continue;/.test(serverSrc));

report('S5 aiMoveLockedReason 覆盖 stun/obsidian_lock/move_lock/move_ban',
  /function aiMoveLockedReason\(aiPlayer\)[\s\S]{0,400}stun[\s\S]{0,200}obsidian_lock[\s\S]{0,200}move_lock[\s\S]{0,200}move_ban/.test(serverSrc));

report('S6 aiCanStandAt + tryAIMove：目标非法时合法格兜底，且检查 handleMove 返回值',
  serverSrc.includes('function aiCanStandAt(state, aiPlayer, x, y)') &&
  serverSrc.includes('function tryAIMove(room, aiPlayer, target)') &&
  /if \(aiMoveLockedReason\(aiPlayer\)\) return false;/.test(serverSrc) &&
  /const ok = handleMove\(room, aiPlayer, \{ target: \{ x: tx, y: ty \} \}\);/.test(serverSrc) &&
  /if \(ok !== false\) aiPlayer\._lastMovedFrom = from;/.test(serverSrc));

report('S7 handleMove 拒绝分支统一走 rejectMove 且返回 false（>=12 处）',
  (serverSrc.match(/return rejectMove\(/g) || []).length >= 12 &&
  serverSrc.includes('state._moveReject[reason] = (state._moveReject[reason] || 0) + 1;') &&
  /checkGameOver\(room\);\r?\n  return true; \/\/ v32\.29：移动成功/.test(serverSrc));

report('S8 aiTakeTurn 移动/撤退/游走全部走 tryAIMove，且被控时跳过移动段',
  (serverSrc.match(/tryAIMove\(room, aiPlayer/g) || []).length >= 5 &&
  serverSrc.includes('const aiMoveLock = aiMoveLockedReason(aiPlayer);') &&
  serverSrc.includes('if (!state.actionUsed.move && !aiMoveLock) {'));

report('S9 AI 行动时间预算阈值下调到 4200（原先 5500 会把移动挤进 6s 硬超时）',
  serverSrc.includes('const aiTimeTight = aiElapsed > 4200;') &&
  !serverSrc.includes('const aiTimeTight = aiElapsed > 5500;'));

report('S10 前端移动高亮同口径：减速时高亮 1 格',
  /const hasSlow = \(myPlayer\.effects \|\| \[\]\)\.some\(e => e && e\.type === 'move_restricted'\);/.test(gameSrc) &&
  /const range = hasSlow \? 1 : \(myPlayer\.moveRange \|\| 2\);/.test(gameSrc));

  report('S11 测试钩子已暴露（getEffectiveMoveRange/aiMoveLockedReason/aiCanStandAt/tryAIMove）',
  serverSrc.includes('getEffectiveMoveRange: getEffectiveMoveRange,') &&
  serverSrc.includes('aiMoveLockedReason: aiMoveLockedReason,') &&
  serverSrc.includes('aiCanStandAt: aiCanStandAt,') &&
  serverSrc.includes('tryAIMove: tryAIMove,'));

report('S15b 角色模板/定义已暴露给测试',
  serverSrc.includes('createCharacterTemplate: createCharacterTemplate,') &&
  serverSrc.includes('CHARACTER_DEFINITIONS: CHARACTER_DEFINITIONS,'));

// ===== v32.29 追加：刹觉醒 CD / 执行之龙加强 =====
report('S12 刹·觉醒：cd=1 + 触发时写入 skillCooldowns.awaken=1 + 冷却中不再触发',
  /ultimate: \{ id: 'awaken', name: '觉醒', cd: 1,/.test(serverSrc) &&
  serverSrc.includes("const awakenOnCooldown = !!(target.skillCooldowns && (target.skillCooldowns['awaken'] || 0) > 0);") &&
  serverSrc.includes("(target.rage || 0) >= 1 && !awakenOnCooldown") &&
  serverSrc.includes("target.skillCooldowns['awaken'] = 1; // v32.29：觉醒冷却1回合"));

report('S13 执行之龙加强（v32.36：400/攻8/防10 + 二阶段540/22/18）',
  /'execution_dragon': \{[^}]*hp: 400, maxHp: 400, attack: 8[^}]*armor: 10/.test(serverSrc) &&
  serverSrc.includes("phaseStats = { hp: 540, attack: 22, armor: 18,"));

report('S14 执行之龙技能加强：龙息22/cd4、冲撞14|28、冲击波22、法则能量35、无名之地cd6',
  serverSrc.includes("{ id: 'dragon_breath', name: '龙息', cd: 4,") &&
  serverSrc.includes("{ id: 'shockwave', name: '冲击波', cd: 2, description: '【二阶段】将周围2格的所有敌人击退2格，并造成22伤害'") &&
  serverSrc.includes('const dcDamage = kbMoved === 0 ? 28 : 14;') &&
  serverSrc.includes('const res = applyDamage(t, 22, state, boss);') &&
  /hp: 35,\r?\n\s+maxHp: 35,/.test(serverSrc) &&
  /ultimate: \{ id: 'nameless_domain', name: '无名之地', cd: 6,/.test(serverSrc));

report('S15 觉醒文案同步（前端不再显示「无CD」）',
  gameSrc.includes('【大招】觉醒（被动·冷却1回合）') &&
  !gameSrc.includes('【大招】觉醒（被动·无CD）') &&
  !serverSrc.includes('大招【觉醒】无CD自动触发'));

// ============================================================
// U 系列：真实运行时
// ============================================================
const HELPERS = `
window.__t = {
  T() { return window.LocalGameServer._test; },
  rooms() { const out = []; window.LocalGameServer._lobby.rooms.forEach(r => { if (r.state && r.state.started) out.push(r); }); return out; },
  room(mode) { let f = null; window.__t.rooms().forEach(r => { if (!mode || r.state.mode === mode) f = r; }); return f; },
  me(room) { return room.state.players.find(p => !p.isAI); },
  foe(room) { return room.state.players.find(p => p.isAI); },
  flat(st) { for (let y = 0; y < st.board.length; y++) for (let x = 0; x < st.board[0].length; x++) { st.board[y][x].passable = true; st.board[y][x].effect = null; st.board[y][x].id = 'grass'; } },
  base(room) {
    const st = room.state;
    const me = window.__t.me(room), foe = window.__t.foe(room);
    window.__t.flat(st);
    me.alive = true; foe.alive = true; foe.isAI = true;
    me.position = { x: 6, y: 1 }; foe.position = { x: 1, y: 1 };
    me.hp = 999; me.maxHp = 999; foe.hp = 45; foe.maxHp = 45;
    me.effects = []; foe.effects = []; me.hand = []; foe.hand = [];
    st.summons = []; st.blockedTiles = {}; st.groundTraps = {};
    st.actionUsed = { move: false, attack: false, card: false, charge: false };
    st.currentPlayerIndex = st.players.indexOf(foe);
    st._moveReject = {};
    return { st, me, foe };
  }
};`;

async function boot(page) {
  await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  await page.evaluate(() => {
    let owned = [];
    try { owned = JSON.parse(localStorage.getItem('mc_characters') || '[]'); } catch (e) {}
    ['steve', 'sha', 'alex'].forEach(id => { if (!owned.includes(id)) owned.push(id); });
    localStorage.setItem('mc_characters', JSON.stringify(owned));
    localStorage.setItem('mc_ai_difficulty', 'normal');
  });
  await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1800);
  await page.evaluate(() => { document.body.click(); });
  await page.waitForTimeout(500);
  await page.evaluate(HELPERS);
}

async function makeGame(page) {
  await page.evaluate(() => { window.selectMode('1v1', null); });
  await page.waitForTimeout(350);
  await page.evaluate(() => { window.selectMap('random', null); });
  await page.waitForTimeout(250);
  await page.evaluate(() => { document.querySelectorAll('.modal-overlay-v2').forEach(el => el.remove()); });
  await page.waitForTimeout(150);
  await page.click('.character-card[data-char-id="steve"]');
  await page.waitForTimeout(160);
  await page.evaluate(() => { window.confirmCharacter(); });
  await page.waitForTimeout(160);
  await page.evaluate(() => { window.startGame(true); });
  await page.waitForTimeout(5000);
  await page.evaluate(() => { document.querySelectorAll('.modal-overlay-v2').forEach(el => el.remove()); });
}

(async () => {
  console.log('\n---------- U 系列：真实运行时 ----------');
  const browser = await playwright.chromium.launch({ headless: true, executablePath: chromePath });
  const page = await browser.newPage({ viewport: { width: 420, height: 900 } });
  const pageErrors = [];
  page.on('pageerror', e => pageErrors.push(String(e).slice(0, 200)));

  await boot(page);
  await makeGame(page);
  const ready = await page.evaluate(() => !!window.__t.room('1v1'));
  report('U0 进入 1v1 对局', ready);

  // U1 减速：范围=1，findBestMove 只给 1 格，tryAIMove 成功
  const u1 = await page.evaluate(() => {
    const T = window.__t.T(); const room = window.__t.room('1v1');
    const { st, me, foe } = window.__t.base(room);
    foe.effects = [{ type: 'move_restricted', duration: 2 }];
    const range = T.getEffectiveMoveRange(st, foe);
    const bm = T.findBestMove(st.board, foe, me, st);
    const dist = bm ? Math.abs(bm.x - foe.position.x) + Math.abs(bm.y - foe.position.y) : -1;
    const ok = bm ? T.tryAIMove(room, foe, bm) : false;
    return { range, bm, dist, ok, pos: { ...foe.position }, reject: st._moveReject };
  });
  report('U1 减速下 findBestMove 目标 ≤1 格且移动成功',
    u1.range === 1 && u1.dist === 1 && u1.ok === true && (u1.pos.x !== 1 || u1.pos.y !== 1),
    JSON.stringify(u1));

  // U2 减速：findPathStep 目标 ≤1 格且移动成功
  const u2 = await page.evaluate(() => {
    const T = window.__t.T(); const room = window.__t.room('1v1');
    const { st, me, foe } = window.__t.base(room);
    foe.effects = [{ type: 'move_restricted', duration: 2 }];
    const ps = T.findPathStep(st.board, foe, me.position, st);
    const dist = ps ? Math.abs(ps.x - foe.position.x) + Math.abs(ps.y - foe.position.y) : -1;
    const ok = ps ? T.tryAIMove(room, foe, ps) : false;
    return { ps, dist, ok, pos: { ...foe.position }, reject: st._moveReject };
  });
  report('U2 减速下 findPathStep 目标 ≤1 格且移动成功',
    u2.dist === 1 && u2.ok === true && (u2.pos.x !== 1 || u2.pos.y !== 1),
    JSON.stringify(u2));

  // U3 正常（无减速）：范围=2，目标可 2 格
  const u3 = await page.evaluate(() => {
    const T = window.__t.T(); const room = window.__t.room('1v1');
    const { st, me, foe } = window.__t.base(room);
    const range = T.getEffectiveMoveRange(st, foe);
    const bm = T.findBestMove(st.board, foe, me, st);
    const dist = bm ? Math.abs(bm.x - foe.position.x) + Math.abs(bm.y - foe.position.y) : -1;
    return { range, bm, dist };
  });
  report('U3 未减速时范围=2，findBestMove 目标最大 2 格',
    u3.range === 2 && u3.dist >= 1 && u3.dist <= 2, JSON.stringify(u3));

  // U4-U6 硬控：锁定原因正确，tryAIMove 不执行且不产生拒绝记录
  const lockCases = await page.evaluate(() => {
    const T = window.__t.T(); const room = window.__t.room('1v1');
    const out = {};
    ['stun', 'obsidian_lock', 'move_ban'].forEach(type => {
      const { st, me, foe } = window.__t.base(room);
      foe.effects = [{ type, duration: 2 }];
      const reason = T.aiMoveLockedReason(foe);
      const ok = T.tryAIMove(room, foe, { x: 3, y: 1 });
      out[type] = { reason, ok, moved: foe.position.x !== 1 || foe.position.y !== 1, reject: Object.keys(st._moveReject).length };
    });
    return out;
  });
  report('U4 stun：锁定=stun，不尝试移动、位置不变、无拒绝记录',
    lockCases.stun.reason === 'stun' && lockCases.stun.ok === false && !lockCases.stun.moved && lockCases.stun.reject === 0,
    JSON.stringify(lockCases.stun));
  report('U5 obsidian_lock：锁定=obsidian_lock，不尝试移动',
    lockCases.obsidian_lock.reason === 'obsidian_lock' && lockCases.obsidian_lock.ok === false && !lockCases.obsidian_lock.moved,
    JSON.stringify(lockCases.obsidian_lock));
  report('U6 move_ban：锁定=move_ban，不尝试移动',
    lockCases.move_ban.reason === 'move_ban' && lockCases.move_ban.ok === false && !lockCases.move_ban.moved,
    JSON.stringify(lockCases.move_ban));

  // U7 handleMove 超范围 → 返回 false + 记录 range
  const u7 = await page.evaluate(() => {
    const T = window.__t.T(); const room = window.__t.room('1v1');
    const { st, me, foe } = window.__t.base(room);
    foe.effects = [{ type: 'move_restricted', duration: 2 }];
    const ret = T.handleMove(room, foe, { target: { x: 4, y: 1 } }); // 距离3，减速下只允许1
    return { ret, reject: st._moveReject, pos: { ...foe.position } };
  });
  report('U7 handleMove 越界返回 false 且记录 _moveReject.range',
    u7.ret === false && u7.reject.range >= 1 && u7.pos.x === 1, JSON.stringify(u7));

  // U8 handleMove 撞山 → false + mountain_path
  const u8 = await page.evaluate(() => {
    const T = window.__t.T(); const room = window.__t.room('1v1');
    const { st, me, foe } = window.__t.base(room);
    const mid = { x: 2, y: 1 };
    st.board[mid.y][mid.x].passable = false;
    const ret = T.handleMove(room, foe, { target: { x: 3, y: 1 } });
    return { ret, reject: st._moveReject, pos: { ...foe.position } };
  });
  report('U8 handleMove 路径有山返回 false 且记录 mountain_path',
    u8.ret === false && u8.reject.mountain_path >= 1 && u8.pos.x === 1, JSON.stringify(u8));

  // U9 tryAIMove 目标超范围 → 兜底到合法格并成功（核心：绝不空过回合）
  const u9 = await page.evaluate(() => {
    const T = window.__t.T(); const room = window.__t.room('1v1');
    const { st, me, foe } = window.__t.base(room);
    foe.effects = [{ type: 'move_restricted', duration: 2 }];
    const ok = T.tryAIMove(room, foe, { x: 5, y: 1 }); // 目标距离4，完全非法
    return { ok, pos: { ...foe.position }, reject: st._moveReject };
  });
  report('U9 tryAIMove 目标非法时兜底成功（减速下走1格，不空过回合）',
    u9.ok === true && Math.abs(u9.pos.x - 1) + Math.abs(u9.pos.y - 1) === 1 && Object.keys(u9.reject).length === 0,
    JSON.stringify(u9));

  // U10 aiCanStandAt：拒绝山/被占/超范围，接受合法格
  const u10 = await page.evaluate(() => {
    const T = window.__t.T(); const room = window.__t.room('1v1');
    const { st, me, foe } = window.__t.base(room);
    me.position = { x: 2, y: 1 };
    st.board[1][3].passable = false;
    return {
      okNeighbor: T.aiCanStandAt(st, foe, 1, 2),
      mountain: T.aiCanStandAt(st, foe, 3, 1),
      occupied: T.aiCanStandAt(st, foe, 2, 1),
      tooFar: T.aiCanStandAt(st, foe, 5, 1)
    };
  });
  report('U10 aiCanStandAt 判定：合法格 true / 山 false / 被占 false / 超范围 false',
    u10.okNeighbor === true && u10.mountain === false && u10.occupied === false && u10.tooFar === false,
    JSON.stringify(u10));

  // U11 完整 AI 回合（减速状态）：仍应移动
  const u11 = await page.evaluate(async () => {
    const T = window.__t.T(); const room = window.__t.room('1v1');
    const { st, me, foe } = window.__t.base(room);
    foe.effects = [{ type: 'move_restricted', duration: 3 }];
    st.aiTimedOut = false; st._gameOver = false; st.started = true;
    if (st.turnTimer) { clearTimeout(st.turnTimer); st.turnTimer = null; }
    foe._aiTurnStart = Date.now(); foe._aiActions = 0;
    const before = { x: foe.position.x, y: foe.position.y };
    T.aiTakeTurn(room, foe);
    let moved = false;
    for (let i = 0; i < 80; i++) { // 最多 8s
      await new Promise(r => setTimeout(r, 100));
      if (foe.position.x !== before.x || foe.position.y !== before.y) { moved = true; break; }
    }
    const step = Math.abs(foe.position.x - before.x) + Math.abs(foe.position.y - before.y);
    return { moved, step, pos: { ...foe.position }, reject: st._moveReject };
  });
  report('U11 减速下完整 AI 回合仍会移动（且单步 ≤1 格）',
    u11.moved === true && u11.step <= 1, JSON.stringify(u11));

  // U12 完整 AI 回合（眩晕）：不移动、不刷拒绝
  const u12 = await page.evaluate(async () => {
    const T = window.__t.T(); const room = window.__t.room('1v1');
    const { st, me, foe } = window.__t.base(room);
    foe.effects = [{ type: 'stun', duration: 1 }];
    st.aiTimedOut = false; st._gameOver = false; st.started = true;
    if (st.turnTimer) { clearTimeout(st.turnTimer); st.turnTimer = null; }
    foe._aiTurnStart = Date.now(); foe._aiActions = 0;
    T.aiTakeTurn(room, foe);
    await new Promise(r => setTimeout(r, 2500));
    return { moved: foe.position.x !== 1 || foe.position.y !== 1, reject: st._moveReject };
  });
  report('U12 眩晕下 AI 不做无效移动尝试（无 _moveReject 记录）',
    u12.moved === false && Object.keys(u12.reject).length === 0, JSON.stringify(u12));

  // U14 刹·觉醒 CD：首次触发 → hp 恢复 + skillCooldowns.awaken=1；冷却中再死 → 真死
  const u14 = await page.evaluate(() => {
    const T = window.__t.T(); const room = window.__t.room('1v1');
    const { st, me, foe } = window.__t.base(room);
    me.characterId = 'sha'; me.rage = 5; me.hp = 5; me.maxHp = 22; me.armor = 0;
    me.skillCooldowns = {}; me.damageAmp = 0;
    const r1 = T.applyDamage(me, 30, st, foe);
    const afterFirst = { hp: me.hp, maxHp: me.maxHp, cd: (me.skillCooldowns || {}).awaken, awaken: !!r1.awakenTriggered, alive: me.alive };
    me.rage = 5; // 即使又攒满怒气
    const r2 = T.applyDamage(me, 999, st, foe);
    const afterSecond = { hp: me.hp, awaken: !!r2.awakenTriggered, alive: me.alive, cd: (me.skillCooldowns || {}).awaken };
    return { afterFirst, afterSecond };
  });
  report('U14 觉醒 CD：首次触发回血并进入1回合冷却；冷却中再被击败则真死',
    u14.afterFirst.awaken === true && u14.afterFirst.hp === 25 && u14.afterFirst.cd === 1 &&
    u14.afterSecond.awaken === false && u14.afterSecond.hp <= 0,
    JSON.stringify(u14));

  // U15 执行之龙模板数值（一阶段）
  const u15 = await page.evaluate(() => {
    const T = window.__t.T();
    const tpl = T.createCharacterTemplate('execution_dragon');
    const def = T.CHARACTER_DEFINITIONS['execution_dragon'];
    return {
      hp: tpl.hp, maxHp: tpl.maxHp, attack: tpl.attack, armor: tpl.armor,
      breathCd: (def.abilities.find(a => a.id === 'dragon_breath') || {}).cd,
      ultCd: (def.ultimate || {}).cd
    };
  });
  report('U15 执行之龙模板：400血/攻8/防10，龙息cd4，无名之地cd6',
    u15.hp === 400 && u15.maxHp === 400 && u15.attack === 8 && u15.armor === 10 &&
    u15.breathCd === 4 && u15.ultCd === 6, JSON.stringify(u15));

  // U16 法则能量血量 35（spawnLawEnergies 真实生成）
  const u16 = await page.evaluate(() => {
    const T = window.__t.T(); const room = window.__t.room('1v1');
    const { st, me, foe } = window.__t.base(room);
    st.summons = [];
    const boss = foe;
    const spawned = T.spawnLawEnergies(room, st, boss, 2);
    const list = (st.summons || []).filter(s => s.type === 'law_energy');
    return { count: list.length, hp: list.map(s => s.hp), maxHp: list.map(s => s.maxHp) };
  });
  report('U16 法则能量生成：血量/上限均为 35',
    u16.count >= 1 && u16.hp.every(h => h === 35) && u16.maxHp.every(h => h === 35),
    JSON.stringify(u16));

  report('U13 运行期无 JS 异常', pageErrors.length === 0, pageErrors.slice(0, 2).join(' | '));

  await browser.close();

  const pass = results.filter(r => r.ok).length;
  console.log('\n========================================');
  console.log(`结果汇总: ${pass}/${results.length} 通过`);
  if (pass < results.length) {
    console.log('FAILED:');
    results.filter(r => !r.ok).forEach(r => console.log('  - ' + r.name));
    process.exit(1);
  }
})();
