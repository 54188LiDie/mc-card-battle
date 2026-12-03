/**
 * v32.25 —— 单挑 AI 索敌优化 专项测试
 *  病根清单（v32.24 及以前）：
 *   1. "最近敌人"用曼哈顿距离 → 山体/岩浆挡路时直线近≠真近，AI 会追一个根本走不过去的目标
 *   2. 主目标在迷雾/够不到时即使旁边有别的敌人也不打 → 单挑白过一回合
 *   3. 技能/卡牌目标评分用 999-hp 且把护甲当血量看 → 实际只能打 3 点的一刀被当成"可斩杀"
 *   4. 斩杀判定写死 hp<=8 → 高护甲角色（甲5）8 血根本砍不动
 *   5. 普攻被护盾全吃掉时不换破盾手段 → 对着盾砍 0 伤害
 *   6. 目标切换无粘性 → 同距离目标间来回抖动
 *   7. 主目标被围死时不换次目标
 *
 * S 系列：源码断言   U 系列：运行时（真实 _test 钩子 + 真实 aiTakeTurn）
 */
const fs = require('fs');
const path = require('path');

let playwright;
try { playwright = require('playwright-core'); }
catch (e) {
  const cand = [
    'C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/node_modules/playwright-core',
    'C:/Users/admin/.workbuddy/binaries/node/workspace/node_modules/playwright-core'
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
const WWW = 'C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/mobile-app/www';

const results = [];
function report(name, ok, detail) {
  results.push({ name, ok });
  console.log((ok ? 'PASS' : 'FAIL') + ' | ' + name + (detail ? ' | ' + detail : ''));
}

const serverSrc = fs.readFileSync(path.join(WWW, 'js/local-server.js'), 'utf8');

// ================= 源码断言 =================
report('S1 新增 buildPathDistanceFn（BFS 真实步数距离）',
  /function buildPathDistanceFn\(board, initList, state\)/.test(serverSrc) &&
  serverSrc.includes('不可达 = 99'));

report('S2 新增 pickPrimaryTarget（真实步数 + 威胁度 + 粘性选主目标）',
  /function pickPrimaryTarget\(state, aiPlayer, enemies\)/.test(serverSrc) &&
  serverSrc.includes('_aiFocusId') && serverSrc.includes('_aiFocusStep'));

report('S3 主目标用 BFS 步数判定（不再纯曼哈顿）',
  /let nearestEnemy = pickPrimaryTarget\(state, aiPlayer, enemies\)/.test(serverSrc) &&
  /const _pathDistFn = buildPathDistanceFn\(state\.board, \[aiPlayer\.position\], state\)/.test(serverSrc) &&
  /let minDist = _pathDistFn\(nearestEnemy\.position\.x, nearestEnemy\.position\.y\)/.test(serverSrc));

report('S4 区分"够得到"(曼哈顿) 与"走几步"(BFS) 两套距离',
  serverSrc.includes('let nearestDistM = manhattanDistance(aiPlayer.position, nearestEnemy.position);') &&
  serverSrc.includes('let nearestPathDist = minDist + nearestDistM;') &&
  /if \(!state\.actionUsed\.attack && nearestDistM <= aiAtkRangeNow && !enemyInFog/.test(serverSrc));

// v32.26：攻击距离判定统一改为 effectiveAttackRange（含浓雾-1 / 高地+1），语义不变
report('S5 主目标不可打时改打范围内其他可见敌人（visibleEnemyInRange / meleeTarget）',
  serverSrc.includes('const visibleEnemyInRange = enemies.find(e =>') &&
  serverSrc.includes('const meleeTarget = (!enemyInFog && nearestDistM <= aiAtkRangeNow) ? nearestEnemy : visibleEnemyInRange;') &&
  serverSrc.includes('const aiAtkRangeNow = effectiveAttackRange(state, aiPlayer);'));

report('S6 新增 estimateEffectiveHpDamage（按护甲固定减伤 + 护盾折算有效伤害）',
  /function estimateEffectiveHpDamage\(rawDmg, target\)/.test(serverSrc) &&
  serverSrc.includes('const real = Math.max(1, rawDmg - Math.min(arm, Math.max(0, rawDmg - 1)));') &&
  serverSrc.includes('return Math.max(0, real - (target.shield || 0));'));

report('S7 技能选目标用有效伤害评分（不再把护甲算成血量）',
  /const est = raw > 0 \? estimateEffectiveHpDamage\(raw, e\) : 0/.test(serverSrc) &&
  serverSrc.includes('if (raw > 0 && est === 0) score -= 300;'));

report('S8 卡牌选目标用有效伤害判断斩杀',
  serverSrc.includes('const estEff = estimateEffectiveHpDamage(est, e);') &&
  serverSrc.includes('if (estEff >= e.hp) score += 1000;') &&
  serverSrc.includes('if (est > 0 && estEff === 0) score -= 300;'));

report('S9 斩杀判定改为"按实际伤害可击杀"（不再写死 hp<=8）',
  /const killableNow = enemies\.find\(e =>[\s\S]{0,220}estimateEffectiveHpDamage\(aiPlayer\.attack, e\) >= e\.hp/.test(serverSrc) &&
  serverSrc.includes('handleAttack(room, aiPlayer, { targetId: killableNow.id });'));

report('S10 普攻被护盾全吃掉时先找破盾技能（0.48 段）',
  serverSrc.includes('0.48 v32.25 单挑') &&
  serverSrc.includes("const shieldBreakers = ['alloy_blade', 'netherite_sword', 'sweep', 'slash_strike', 'blade_dance'];") &&
  serverSrc.includes('(nearestEnemy.shield || 0) >= (aiPlayer.attack || 0)'));

report('S11 蓄力改用真实步数（隔着墙不白蓄力）',
  /minDist > aiMoveRangeNow && minDist <= aiMoveRangeNow \+ aiPlayer\.attackRange/.test(serverSrc) &&
  /nearestDistM <= aiPlayer\.attackRange\) \{\r?\n    handleCharge/.test(serverSrc));

report('S12 主目标被围死时改追可达的次目标',
  serverSrc.includes('if (!bestMove && enemies.length > 1)') &&
  serverSrc.includes('const altMove = findPathStep(state.board, aiPlayer, alt.position, state);'));

report('S13 _test 暴露 v32.25 索敌钩子',
  /buildPathDistanceFn: buildPathDistanceFn/.test(serverSrc) && /pickPrimaryTarget: pickPrimaryTarget/.test(serverSrc));

// ================= 运行时 =================
const HELPERS = `
window.__t = {
  rooms() { const out = []; window.LocalGameServer._lobby.rooms.forEach(r => { if (r.state && r.state.started) out.push(r); }); return out; },
  room(mode) { let f = null; window.__t.rooms().forEach(r => { if (!mode || r.state.mode === mode) f = r; }); return f; },
  me(room) { return room.state.players.find(p => !p.isAI); },
  foe(room) { return room.state.players.find(p => p.isAI && p.alive); },
  clearArea(room) { const st = room.state; for (let y=0;y<st.board.length;y++) for (let x=0;x<st.board[0].length;x++) { st.board[y][x].passable = true; st.board[y][x].effect = null; } },
  resetAction(room) { room.state.actionUsed = { move:false, attack:false, card:false, charge:false }; },
  // 把 AI 布置成"只会走位/普攻"的裸体状态，避免技能与卡牌干扰索敌观察
  nakedAI(ai) { ai.hand = []; ai.character = null; ai.skillCooldowns = {}; ai.effects = []; ai._lastMovedFrom = null; ai._aiFocusId = null; }
};
`;

async function waitFor(page, expr, timeoutMs, intervalMs) {
  const deadline = Date.now() + timeoutMs; let last = null;
  while (Date.now() < deadline) {
    last = await page.evaluate(expr);
    if (last && last.done) return last;
    await page.waitForTimeout(intervalMs || 350);
  }
  return Object.assign({}, last, { done: false, timeout: true });
}

const boot = async (page) => {
  await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1500);
  await page.evaluate(() => {
    let owned = [];
    try { owned = JSON.parse(localStorage.getItem('mc_characters') || '[]'); } catch (e) {}
    ['sha', 'steve'].forEach(id => { if (!owned.includes(id)) owned.push(id); });
    localStorage.setItem('mc_characters', JSON.stringify(owned));
  });
  await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1800);
  await page.evaluate(() => { document.body.click(); });
  await page.waitForTimeout(600);
  await page.evaluate(HELPERS);
};

async function makeGame(page, charId) {
  await page.evaluate(() => { window.selectMode('1v1', null); });
  await page.waitForTimeout(400);
  await page.evaluate(() => { window.selectMap('random', null); });
  await page.waitForTimeout(280);
  await page.evaluate(() => {
    document.querySelectorAll('.modal-overlay-v2').forEach(el => el.remove());
    const cb = document.getElementById('clone-control-bar'); if (cb) cb.remove();
  });
  await page.waitForTimeout(180);
  await page.click('.character-card[data-char-id="' + charId + '"]');
  await page.waitForTimeout(200);
  await page.evaluate(() => { window.confirmCharacter(); });
  await page.waitForTimeout(200);
  await page.evaluate(() => { window.startGame(true); });
  const ready = await waitFor(page, `(() => {
    const r = window.__t.room('1v1');
    return { done: !!r && r.state.players.length >= 2 && r.state.players.some(p => !p.isAI && p.characterId === '${charId}') };
  })()`, 25000, 500);
  // 等开局动画/发牌结束，AI 进入真正的回合（太早注入会撞上"加载中"导致 aiTakeTurn 直接 return）
  await waitFor(page, `(() => { const r = window.__t.room('1v1'); return { done: !!r && !!r.state.started && !r.state.loading }; })()`, 8000, 300);
  await page.waitForTimeout(2500);
  await page.evaluate(() => { document.querySelectorAll('.modal-overlay-v2').forEach(el => el.remove()); });
  return ready.done;
}

(async () => {
  const browser = await playwright.chromium.launch({ headless: true, executablePath: chromePath });
  const page = await browser.newPage({ viewport: { width: 420, height: 900 } });
  const pageErrors = [];
  page.on('pageerror', e => pageErrors.push(String(e.stack || e).slice(0, 900)));

  await boot(page);
  const built = await makeGame(page, 'steve');
  report('U0 建局成功（steve 1v1）', built);

  // ---- U1 BFS 真实步数：绕墙距离远大于曼哈顿 ----
  const u1 = await page.evaluate(() => {
    const T = window.LocalGameServer._test;
    const r = window.__t.room('1v1');
    const st = r.state;
    window.__t.clearArea(r);
    const rows = st.board.length, cols = st.board[0].length;
    // 竖墙 x=4 从 y=0 到 y=rows-2（留最底一行绕行）
    const wallTop = rows - 2;
    for (let y = 0; y <= wallTop; y++) st.board[y][4].passable = false;
    const fn = T.buildPathDistanceFn(st.board, [{ x: 1, y: 1 }], st);
    const toAcross = fn(7, 1);       // 隔着一整面墙
    const toSameSide = fn(1, 4);     // 同侧
    // 墙体本身不可走：从墙相邻的 (3,0) 出发，墙格 (4,0) 应可达（一步贴上去），
    // 而墙"另一侧"的 (5,0) 必须绕到底行 → 距离远大于 2
    const fn2 = T.buildPathDistanceFn(st.board, [{ x: 3, y: 0 }], st);
    const toAcrossTop = fn2(5, 0);
    for (let y = 0; y <= wallTop; y++) st.board[y][4].passable = true;
    return { toAcross, toSameSide, toAcrossTop, rows };
  });
  report('U1 BFS 步数：墙对面要绕远（>曼哈顿6），隔墙相邻格的"对角"距离同样被正确拉长',
    u1.toAcross > 6 && u1.toAcross < 99 && u1.toSameSide === 3 && u1.toAcrossTop >= 3,
    JSON.stringify(u1));

  // ---- U2 选主目标：不追"直线近但被墙隔开"的敌人 ----
  const u2 = await page.evaluate(() => {
    const T = window.LocalGameServer._test;
    const r = window.__t.room('1v1');
    const st = r.state;
    window.__t.clearArea(r);
    const rows = st.board.length, cols = st.board[0].length;
    const ai = window.__t.foe(r);
    // 造两个假敌人（不真的进 players，只给 pickPrimaryTarget 用）
    const nearBehindWall = { id: 'fakeA', alive: true, position: { x: 5, y: 1 }, hp: 20, shield: 0, attack: 5, team: 9 };
    const farReachable = { id: 'fakeB', alive: true, position: { x: 1, y: 6 }, hp: 20, shield: 0, attack: 5, team: 9 };
    const wallTop = rows - 3; // 墙更厚，逼它必须走远路
    for (let y = 0; y <= wallTop; y++) st.board[y][4].passable = false;
    ai.position = { x: 1, y: 1 };
    ai._aiFocusId = null;
    const picked = T.pickPrimaryTarget(st, ai, [nearBehindWall, farReachable]);
    const fn = T.buildPathDistanceFn(st.board, [ai.position], st);
    const dA = fn(5, 1), dB = fn(1, 6);
    for (let y = 0; y <= wallTop; y++) st.board[y][4].passable = true;
    return { picked: picked && picked.id, dA, dB };
  });
  report('U2 主目标按真实步数选：隔墙的"直线近敌人"不再被优先',
    u2.picked === 'fakeB' && u2.dA > u2.dB, JSON.stringify(u2));

  // ---- U3 粘性：两目标等距时不来回抖动 ----
  const u3 = await page.evaluate(() => {
    const T = window.LocalGameServer._test;
    const r = window.__t.room('1v1');
    const st = r.state;
    window.__t.clearArea(r);
    const ai = window.__t.foe(r);
    ai.position = { x: 3, y: 3 };
    ai._aiFocusId = null;
    const a = { id: 'x1', alive: true, position: { x: 3, y: 1 }, hp: 20, shield: 0, attack: 5, team: 9 };
    const b = { id: 'x2', alive: true, position: { x: 1, y: 3 }, hp: 20, shield: 0, attack: 5, team: 9 };
    const p1 = T.pickPrimaryTarget(st, ai, [a, b]);
    // 把锁定目标血量抬高（等价于"另一个更诱人"），粘性应让它仍然选同一个
    const locked = p1 && p1.id === 'x1' ? a : b;
    const other = locked === a ? b : a;
    locked.hp = 30; other.hp = 20;
    const p2 = T.pickPrimaryTarget(st, ai, [a, b]);
    return { first: p1 && p1.id, second: p2 && p2.id, stickyId: ai._aiFocusId };
  });
  report('U3 目标粘性：同距离目标不会因血量微差来回换人',
    u3.first && u3.second === u3.first, JSON.stringify(u3));

  // ---- U4 有效伤害：护甲固定减伤 + 护盾折算 ----
  const u4 = await page.evaluate(() => {
    const T = window.LocalGameServer._test;
    const fn = T.estimateEffectiveHpDamage;
    if (typeof fn !== 'function') return { missing: true };
    const noArmor = fn(10, { armor: 0, shield: 0 });
    const armor5 = fn(10, { armor: 5, shield: 0 });
    const armor20 = fn(10, { armor: 20, shield: 0 });   // 护甲超过伤害：最多吸收 dmg-1，至少进 1
    const shield3 = fn(10, { armor: 0, shield: 3 });
    const shieldOver = fn(10, { armor: 0, shield: 30 }); // 盾厚过伤害：打不进血
    return { noArmor, armor5, armor20, shield3, shieldOver };
  });
  report('U4 有效伤害折算：甲5→10伤只进5、盾30→进0（不再把护甲当血算）',
    u4.noArmor === 10 && u4.armor5 === 5 && u4.armor20 === 1 && u4.shield3 === 7 && u4.shieldOver === 0,
    JSON.stringify(u4));

  // ---- U5 技能选目标：不挑"高护盾打不进"的目标 ----
  const u5 = await page.evaluate(() => {
    const T = window.LocalGameServer._test;
    const r = window.__t.room('1v1');
    const st = r.state;
    window.__t.clearArea(r);
    const ai = window.__t.foe(r);
    ai.position = { x: 3, y: 3 };
    ai.team = 1;
    // tank: 3 血但 20 盾 → 10 伤技能打进去是 0；soft: 12 血 0 盾 → 打进去 10
    const tanky = { id: 'tank', alive: true, position: { x: 3, y: 2 }, hp: 3, shield: 20, armor: 0, team: 9, effects: [] };
    const soft = { id: 'soft', alive: true, position: { x: 3, y: 4 }, hp: 12, shield: 0, armor: 0, team: 9, effects: [] };
    const picked = T.pickBestSkillTarget ? T.pickBestSkillTarget(ai, [tanky, soft], st, 3, () => 10) : null;
    // 对照组：两个都没盾时，应优先 3 血那个（能斩杀）
    const tanky2 = { ...tanky, shield: 0 }, soft2 = { ...soft, shield: 0 };
    const picked2 = T.pickBestSkillTarget ? T.pickBestSkillTarget(ai, [tanky2, soft2], st, 3, () => 10) : null;
    return { picked: picked && picked.id, picked2: picked2 && picked2.id };
  });
  report('U5 技能选目标：跳过"厚盾打不进"的目标，无盾时优先可斩杀目标',
    u5.picked === 'soft' && u5.picked2 === 'tank', JSON.stringify(u5));

  // ---- U6 斩杀判定：高护甲 8 血不再被当可斩杀 ----
  const u6 = await page.evaluate(async () => {
    const T = window.LocalGameServer._test;
    const r = window.__t.room('1v1');
    const st = r.state;
    window.__t.clearArea(r);
    const ai = window.__t.foe(r);
    const me = window.__t.me(r);
    window.__t.nakedAI(ai);
    me.alive = true; me.team = 0; ai.team = 1;
    ai.alive = true; ai.attack = 5; ai.attackRange = 1;
    ai.position = { x: 3, y: 3 };
    ai._aiActions = 0; ai._aiTurnStart = Date.now();
    me.position = { x: 3, y: 2 };
    me.hp = 8; me.maxHp = 35; me.armor = 10; me.shield = 0; // 甲10 → 5点普攻只进1
    st.summons = [];
    st._gameOver = false; st.aiTimedOut = false;
    window.__t.resetAction(r);
    st.currentPlayerIndex = st.players.indexOf(ai);
    const before = me.hp;
    T.aiTakeTurn(r, ai);
    await new Promise(res => setTimeout(res, 1800));
    return { before, after: me.hp, attacked: !!st.actionUsed.attack };
  });
  report('U6 高护甲 8 血目标：AI 不再误判"可斩杀"（攻击后剩余血 > 0）',
    u6.before === 8 && u6.after > 3, JSON.stringify(u6));

  // ---- U7 迷雾中的主目标 → 改打旁边可见敌人 ----
  const u7 = await page.evaluate(async () => {
    const T = window.LocalGameServer._test;
    const r = window.__t.room('1v1');
    const st = r.state;
    window.__t.clearArea(r);
    const ai = window.__t.foe(r);
    const me = window.__t.me(r);
    window.__t.nakedAI(ai);
    // 造一个第三人：可见、在范围内
    if (!st.players.some(p => p.id === 'ghostling')) {
      st.players.push({ id: 'ghostling', name: '陪练', isAI: false, alive: true, team: 5, hp: 30, maxHp: 30,
        armor: 0, shield: 0, attack: 3, attackRange: 1, moveRange: 1, position: { x: 4, y: 4 }, hand: [], effects: [], skillCooldowns: {} });
    }
    const dummy = st.players.find(p => p.id === 'ghostling');
    dummy.alive = true; dummy.hp = 30; dummy.position = { x: 4, y: 4 };
    ai.alive = true; ai.attack = 5; ai.attackRange = 1; ai.position = { x: 3, y: 4 };
    ai.team = 1; me.team = 0; dummy.team = 5;
    me.alive = true; me.hp = 20; me.position = { x: 3, y: 5 };
    // 把真实玩家所在格设为迷雾 → 主目标在迷雾里
    st.board[5][3].effect = { type: 'fog_hidden', duration: 99 };
    st.summons = [];
    st._gameOver = false; st.aiTimedOut = false;
    window.__t.resetAction(r);
    ai._aiActions = 0; ai._aiTurnStart = Date.now();
    st.currentPlayerIndex = st.players.indexOf(ai);
    const meBefore = me.hp, dummyBefore = dummy.hp;
    T.aiTakeTurn(r, ai);
    await new Promise(res => setTimeout(res, 1800));
    const out = { meBefore, meAfter: me.hp, dummyBefore, dummyAfter: dummy.hp, attacked: !!st.actionUsed.attack };
    st.board[5][3].effect = null;
    st.players = st.players.filter(p => p.id !== 'ghostling');
    return out;
  });
  report('U7 主目标在迷雾：改打范围内其他可见敌人，不再空过回合',
    u7.dummyAfter < u7.dummyBefore && u7.meAfter === u7.meBefore, JSON.stringify(u7));

  // ---- U8 真实走位：隔墙时朝可达目标靠近 ----
  const u8 = await page.evaluate(async () => {
    const T = window.LocalGameServer._test;
    const r = window.__t.room('1v1');
    const st = r.state;
    window.__t.clearArea(r);
    const ai = window.__t.foe(r);
    const me = window.__t.me(r);
    const rows = st.board.length;
    window.__t.nakedAI(ai);
    st.summons = [];
    ai.alive = true; ai.team = 1; ai.attackRange = 1; ai.moveRange = 2;
    ai.position = { x: 1, y: 1 };
    me.alive = true; me.team = 0; me.position = { x: 6, y: 1 };
    // 竖墙 x=4 y=0..rows-2 → 只能绕到最底行
    for (let y = 0; y <= rows - 2; y++) st.board[y][4].passable = false;
    st._gameOver = false; st.aiTimedOut = false;
    window.__t.resetAction(r);
    ai._aiActions = 0; ai._aiTurnStart = Date.now();
    st.currentPlayerIndex = st.players.indexOf(ai);
    T.aiTakeTurn(r, ai);
    await new Promise(res => setTimeout(res, 1500));
    const pos = { ...ai.position };
    for (let y = 0; y <= rows - 2; y++) st.board[y][4].passable = true;
    // 绕墙必须往下走（y 增大）或维持在起始行，不允许"贴着墙往上钻"
    return { pos, wentDownOrSide: pos.y > 1 || pos.x !== 1 };
  });
  report('U8 隔墙寻敌：AI 实际走位朝绕行方向推进（不是原地/往墙里钻）',
    u8.wentDownOrSide, JSON.stringify(u8));

  // ---- U9 普攻被盾全吃时改走破盾技能 ----
  const u9 = await page.evaluate(async () => {
    const T = window.LocalGameServer._test;
    const r = window.__t.room('1v1');
    const st = r.state;
    window.__t.clearArea(r);
    const ai = window.__t.foe(r);
    const me = window.__t.me(r);
    // 让 AI 变刹（有合金弯刀：消耗目标全部护盾+10伤害）
    ai.character = T.__characters['sha'];
    ai.characterId = 'sha';
    ai.hand = [];
    ai.skillCooldowns = {};
    ai.effects = [];
    ai.alive = true; ai.team = 1; ai.attack = 5; ai.attackRange = 1;
    ai.position = { x: 3, y: 3 };
    me.alive = true; me.team = 0; me.hp = 40; me.maxHp = 40; me.armor = 0; me.shield = 15;
    me.position = { x: 3, y: 2 };
    st.summons = [];
    st._gameOver = false; st.aiTimedOut = false;
    window.__t.resetAction(r);
    ai._aiActions = 0; ai._aiTurnStart = Date.now();
    st.currentPlayerIndex = st.players.indexOf(ai);
    const shieldBefore = me.shield;
    T.aiTakeTurn(r, ai);
    await new Promise(res => setTimeout(res, 2200));
    return { shieldBefore, shieldAfter: me.shield, hpAfter: me.hp, spent: st.actionUsed.attack };
  });
  report('U9 目标有厚盾：AI 用破盾技能处理（护盾下降），而不是空砍',
    u9.shieldAfter < u9.shieldBefore, JSON.stringify(u9));

  report('U10 全流程无页面异常', pageErrors.length === 0, pageErrors.slice(0, 2).join(' || '));

  await browser.close();

  const pass = results.filter(r => r.ok).length;
  console.log('\n================ v32.25 专项结果: ' + pass + '/' + results.length + ' ================');
  process.exit(pass === results.length ? 0 : 1);
})().catch(e => { console.error('RUNNER ERROR', e); process.exit(2); });
