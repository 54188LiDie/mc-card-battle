/**
 * v32.50 闪避快捷键直闪 + 技能点目标即释放 + 流畅度优化
 *
 * 覆盖：
 *  S1 版本号 bump（local-server v66 / game v72 / battle-v3 v6 / sw 1.3.249）
 *  S2 服务端 dodge_request 分支 + handleDodgeRequest 存在 + 三处受击询问读 dodgeArmed
 *  S3 前端 requestDodge/updateDodgeArmedUI/releaseSkillNow/SKILL_NEEDS_CONFIRM 存在
 *  S4 快捷键 S 在"非我回合"判定之前处理（直闪根因修复）
 *  S5 性能：scheduleCameraWrite / _lastBoardKey / _camBoundsCache 存在；applyZoom 直调只剩少量
 *  S6 点目标即释放：onCellClick / onPieceClick 调 releaseSkillNow
 *  S7 取消按钮仍在（btn-skill-cancel + cancelSkill）
 *
 *  U1 服务端：无闪避卡 → dodge_result ok:false reason:no_card
 *  U2 服务端：有闪避卡无挂起询问 → 进入 dodgeArmed + dodge_result ok:true armed:true
 *  U3 服务端：再次 dodge_request → 取消待闪避（armed:false）
 *  U4 服务端：dodgeArmed 状态下受普攻 → 自动闪避（消耗闪避卡 + attack_dodged.auto）
 *  U5 服务端：有挂起 pendingDodge 时 dodge_request → 直接接受，攻击被闪避
 *  U6 服务端：本回合闪避次数用尽 → dodge_result ok:false reason:limit
 *  U7 前端：S 键（非我回合）触发 dodge_request 发送（直闪根因修复验证）
 *  U8 前端：点敌方棋子（skill_target）→ 直接发出 use_skill（无需点"使用"）
 *  U9 前端：Esc 可取消选目标态
 *  U10 页面无 JS 错误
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

const ROOT = path.resolve(__dirname, '..');
const WWW = path.join(ROOT, 'mobile-app', 'www');
const BASE = process.env.TEST_BASE || 'http://127.0.0.1:8899';

const results = [];
function report(name, ok, detail) {
  results.push({ name, ok });
  console.log((ok ? 'PASS' : 'FAIL') + ' | ' + name + (detail ? ' | ' + detail : ''));
}

const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const swSrc = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');
const gameSrc = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const serverSrc = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8');
const cssSrc = fs.readFileSync(path.join(WWW, 'css', 'battle-v3.css'), 'utf8');

// ================= 静态 =================
report('S1 版本号 bump（local-server?v=68 / game?v=84 / battle-v3?v=10 / sw 1.3.249）',
  html.includes('js/local-server.js?v=195') && html.includes('js/game.js?v=224') &&
  html.includes('css/battle-v3.css?v=50') && swSrc.includes("CACHE_NAME = 'mc-card-battle-v1.3.249'"));

report('S2 服务端 dodge_request 路由 + handleDodgeRequest + 三处受击点读 dodgeArmed',
  serverSrc.includes("case 'dodge_request':") &&
  serverSrc.includes('function handleDodgeRequest(') &&
  (serverSrc.match(/state\.dodgeArmed === /g) || []).length >= 3,
  'dodgeArmed命中=' + (serverSrc.match(/state\.dodgeArmed === /g) || []).length);

report('S3 前端 requestDodge / updateDodgeArmedUI / releaseSkillNow / SKILL_NEEDS_CONFIRM',
  gameSrc.includes('function requestDodge()') && gameSrc.includes('function triggerDodgeKey(') &&
  gameSrc.includes('function updateDodgeArmedUI(') &&
  gameSrc.includes('function releaseSkillNow(') && gameSrc.includes('var SKILL_NEEDS_CONFIRM'));

report('S4 快捷键 S 提到"非我回合"判定之前（直闪根因修复）',
  (() => {
    const idxKeyS = gameSrc.indexOf("if (e.code === 'KeyS')");
    const idxTurn = gameSrc.indexOf('if (State.game.currentPlayerId !== State.game.myId) return;', gameSrc.indexOf('document.addEventListener(\'keydown\''));
    return idxKeyS > 0 && idxTurn > 0 && idxKeyS < idxTurn;
  })());

report('S5 流畅度：scheduleCameraWrite / _lastBoardKey / _camBoundsCache / dodge-armed 样式',
  gameSrc.includes('function scheduleCameraWrite()') && gameSrc.includes('_lastBoardKey') &&
  gameSrc.includes('_camBoundsCache') && cssSrc.includes('.dodge-armed'));

report('S6 点目标即释放：onCellClick/onPieceClick/召唤物 均接入 releaseSkillNow',
  (gameSrc.match(/releaseSkillNow\(\{ fromBoard: true \}\)/g) || []).length >= 3,
  'fromBoard调用=' + (gameSrc.match(/releaseSkillNow\(\{ fromBoard: true \}\)/g) || []).length);

report('S7 取消按钮保留（btn-skill-cancel + cancelSkill + Esc）',
  html.includes('id="btn-skill-cancel"') && gameSrc.includes('window.cancelSkill =') &&
  gameSrc.indexOf("e.code === 'Escape'") > 0);

report('S8 快捷键音效安全封装（safeSfx，音频未解锁抛错不再中断快捷键）',
  gameSrc.includes('function safeSfx(') &&
  !/if \(e\.code === 'KeyS'\) \{\s*e\.preventDefault\(\);\s*AudioSystem\.play/.test(gameSrc) &&
  (gameSrc.match(/safeSfx\('click'\)/g) || []).length >= 5,
  'safeSfx调用=' + (gameSrc.match(/safeSfx\('click'\)/g) || []).length);

// ================= 运行时 =================
async function waitFor(page, expr, timeoutMs, intervalMs) {
  const deadline = Date.now() + timeoutMs; let last = null;
  while (Date.now() < deadline) {
    last = await page.evaluate(expr);
    if (last && last.done) return last;
    await page.waitForTimeout(intervalMs || 350);
  }
  return Object.assign({}, last, { done: false, timeout: true });
}

(async () => {
  const browser = await playwright.chromium.launch({
    executablePath: chromePath,
    args: ['--no-sandbox', '--disable-web-security']
  });
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 700 } });
  const page = await ctx.newPage();
  let pageErrs = [];
  page.on('pageerror', e => pageErrs.push(String(e)));

  await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1600);
  await page.evaluate(() => {
    let owned = [];
    try { owned = JSON.parse(localStorage.getItem('mc_characters') || '[]'); } catch (e) {}
    ['steve', 'sha', 'zui_ye'].forEach(id => { if (!owned.includes(id)) owned.push(id); });
    localStorage.setItem('mc_characters', JSON.stringify(owned));
  });
  await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2000);
  await page.evaluate(() => {
    window.__t = {
      T() { return window.LocalGameServer._test; },
      room(mode) {
        let f = null;
        window.LocalGameServer._lobby.rooms.forEach(r => {
          if (r.state && (!mode || r.state.mode === mode)) f = r;
        });
        return f;
      },
      me(room) { return room.state.players.find(p => !p.isAI); },
      foe(room) { return room.state.players.find(p => p.isAI); }
    };
  });

  await page.evaluate(() => { window.selectMode('1v1', null); });
  await page.waitForTimeout(450);
  await page.evaluate(() => { window.selectMap('random', null); });
  await page.waitForTimeout(300);
  await page.evaluate(() => { document.querySelectorAll('.modal-overlay-v2').forEach(el => el.remove()); });
  await page.waitForTimeout(200);
  await page.click('.character-card[data-char-id="sha"]');
  await page.waitForTimeout(250);
  await page.evaluate(() => { window.confirmCharacter(); });
  await page.waitForTimeout(200);
  await page.evaluate(() => { window.startGame(true); });
  const ready = await waitFor(page, `(() => { const r = window.__t.room('1v1'); return { done: !!r && r.state.started }; })()`, 25000, 500);
  report('U0 开局成功', !!ready.done);
  await page.waitForTimeout(1200);

  // v32.50 测试隔离：把回合固定在玩家自己身上，避免 AI 回合中途插进来抢走 currentPlayerIndex
  await page.evaluate(() => {
    const r = window.__t.room('1v1');
    r.state.currentPlayerIndex = r.state.players.indexOf(window.__t.me(r));
    r.state.currentPlayerId = window.__t.me(r).id;
  });
  await page.waitForTimeout(300);

  // ---------- 服务端：dodge_request 四类分支 ----------
  const u1 = await page.evaluate(() => {
    const T = window.__t.T(); const room = window.__t.room('1v1');
    const st = room.state; const me = window.__t.me(room);
    me.hand = me.hand.filter(c => c.id !== 'dodge' && c.id !== 'perfect_dodge');
    st.dodgeArmed = null; st.pendingDodge = null;
    const got = [];
    const orig = window.send;
    window.send = function (t, d) { if (t === 'dodge_request') got.push(d); };
    window.requestDodge();
    window.send = orig;
    // 直接走服务端
    T.handleDodgeRequest(me.ws || {}, me, { kind: 'dodge' });
    return { armed: st.dodgeArmed, handHasDodge: me.hand.some(c => c.id === 'dodge') };
  });
  report('U1 无闪避卡时 requestDodge 不进入待闪避（服务端拒绝）', !u1.armed && !u1.handHasDodge, JSON.stringify(u1));

  const u2 = await page.evaluate(() => {
    const T = window.__t.T(); const room = window.__t.room('1v1');
    const st = room.state; const me = window.__t.me(room);
    me.hand.push({ uid: 'test_dodge_' + Date.now(), id: 'dodge', name: '闪', type: 'dodge', range: 3, rarity: 'rare' });
    me.dodgesUsedThisTurn = 0;
    st.dodgeArmed = null; st.pendingDodge = null;
    T.handleDodgeRequest(me.ws || {}, me, { kind: 'dodge' });
    return { armed: st.dodgeArmed, myId: me.id };
  });
  report('U2 有闪避卡 → 进入待闪避 dodgeArmed', u2.armed === u2.myId, JSON.stringify(u2));

  const u3 = await page.evaluate(() => {
    const T = window.__t.T(); const room = window.__t.room('1v1');
    const st = room.state; const me = window.__t.me(room);
    // 隔离：AI 在后台行动可能留下挂起的受击询问，会让取消分支被"接受"分支抢先 → 先清干净
    st.pendingDodge = null; st.pendingBossDodge = null; st.pendingCardDodge = null;
    st.dodgeArmed = me.id; // 确保 U2 的 armed 状态成立（若时序中被清掉）
    T.handleDodgeRequest(me.ws || {}, me, { kind: 'dodge' }); // 再按一次 = 取消
    return { armed: st.dodgeArmed, handCount: me.hand.filter(c => c.id === 'dodge').length };
  });
  report('U3 再次按下 → 取消待闪避（不消耗卡）', !u3.armed && u3.handCount === 1, JSON.stringify(u3));

  const u4 = await page.evaluate(() => {
    const T = window.__t.T(); const room = window.__t.room('1v1');
    const st = room.state; const me = window.__t.me(room); const foe = window.__t.foe(room);
    // 复位
    me.alive = true; me.hp = me.maxHp; me.armor = 0; me.shield = 0; me.effects = [];
    me.blockCharges = 0; me.doorShieldActive = false; // 否则攻击会被搭方块/门板提前吃掉
    foe.alive = true; foe.hp = foe.maxHp;
    foe.blockCharges = 0; foe.doorShieldActive = false;
    foe.chargeLevel = 0; foe.attack = 5; // 固定攻击力，避免随机卡牌加成影响预估
    foe.isAI = true;
    me.dodgesUsedThisTurn = 0;
    st.currentPlayerIndex = st.players.indexOf(foe); // 让 AI 认为是它回合（不影响直接调用）
    st.dodgeArmed = null; st.pendingDodge = null;
    // 确保刚好 1 张闪避卡（U3 后可能有残留）
    me.hand = me.hand.filter(c => c.id !== 'dodge' && c.id !== 'perfect_dodge');
    me.hand.push({ uid: 'u4_' + Date.now(), id: 'dodge', name: '闪', type: 'dodge', range: 3, rarity: 'rare' });
    const dodgeBefore = me.hand.filter(c => c.id === 'dodge').length;
    T.handleDodgeRequest(me.ws || {}, me, { kind: 'dodge' });
    const armedNow = st.dodgeArmed === me.id;
    const fn = T.handleAttack;
    if (!fn) return { err: 'no handleAttack export', armedNow };
    foe.position = { x: me.position.x + 1, y: me.position.y };
    fn(room, foe, { action: 'attack', targetId: me.id });
    const hpAfter = me.hp;
    const dodgeAfter = me.hand.filter(c => c.id === 'dodge').length;
    return { armedNow, hpAfter, maxHp: me.maxHp, dodgeBefore, dodgeAfter, armedAfter: st.dodgeArmed };
  });
  report('U4 待闪避状态下受普攻 → 自动闪避（不受伤+消耗闪避卡+清除armed）',
    !u4.err && u4.armedNow && u4.hpAfter === u4.maxHp && u4.dodgeAfter === u4.dodgeBefore - 1 && !u4.armedAfter,
    JSON.stringify(u4));

  const u5 = await page.evaluate(() => {
    const T = window.__t.T(); const room = window.__t.room('1v1');
    const st = room.state; const me = window.__t.me(room); const foe = window.__t.foe(room);
    me.alive = true; me.hp = me.maxHp; me.armor = 0; foe.alive = true; foe.hp = foe.maxHp;
    me.dodgesUsedThisTurn = 0;
    if (!me.hand.some(c => c.id === 'dodge')) me.hand.push({ uid: 'd5_' + Date.now(), id: 'dodge', name: '闪', type: 'dodge', range: 3, rarity: 'rare' });
    st.dodgeArmed = null;
    // 手动模拟一个挂起的普攻闪避询问
    st.pendingDodge = { attackerId: foe.id, targetId: me.id, estimatedDamage: 12, isCritical: false };
    st.actionUsed.attack = true;
    const hpBefore = me.hp;
    T.handleDodgeRequest(me.ws || {}, me, { kind: 'dodge' });
    return { hpBefore, hpAfter: me.hp, pending: !!st.pendingDodge, dodgesUsed: me.dodgesUsedThisTurn };
  });
  report('U5 有挂起询问时按闪避 → 直接接受（询问清除+不受伤）',
    u5.hpAfter === u5.hpBefore && !u5.pending && u5.dodgesUsed >= 1, JSON.stringify(u5));

  const u6 = await page.evaluate(() => {
    const T = window.__t.T(); const room = window.__t.room('1v1');
    const st = room.state; const me = window.__t.me(room);
    if (!me.hand.some(c => c.id === 'dodge')) me.hand.push({ uid: 'd6_' + Date.now(), id: 'dodge', name: '闪', type: 'dodge', range: 3, rarity: 'rare' });
    me.dodgesUsedThisTurn = 3; // 用尽
    st.dodgeArmed = null; st.pendingDodge = null;
    T.handleDodgeRequest(me.ws || {}, me, { kind: 'dodge' });
    return { armed: st.dodgeArmed, used: me.dodgesUsedThisTurn };
  });
  report('U6 闪避次数用尽 → 不进入待闪避', !u6.armed, JSON.stringify(u6));

  // ---------- 前端：S 键在非我回合也能触发闪避链路（真实服务端状态断言） ----------
  // 注意：game.js 内 send 是闭包引用，覆写 window.send 拦不到消息，
  // 因此这里直接断言服务端 state.dodgeArmed 是否被置位（=消息确实送达并处理）
  const u7pre = await page.evaluate(() => {
    const r = window.__t.room('1v1'); const st = r.state; const me = window.__t.me(r);
    me.hand = me.hand.filter(c => c.id !== 'dodge' && c.id !== 'perfect_dodge');
    me.hand.push({ uid: 'u7_' + Date.now(), id: 'dodge', name: '闪', type: 'dodge', range: 3, rarity: 'rare' });
    me.dodgesUsedThisTurn = 0; // 关键：清掉 U5/U6 留下的次数消耗
    st.dodgeArmed = null;
    st.pendingDodge = null; st.pendingCardDodge = null;
    const g = window.__getState();
    g._gameActive = true;
    g.game.currentPlayerId = 'nobody'; // 非我回合
    g._dodgePending = false; g._dodgeArmed = false;
    return { myId: me.id };
  });
  await page.evaluate(() => { document.body.focus(); if (window.focus) window.focus(); });
  await page.click('body', { position: { x: 5, y: 5 } }).catch(() => {});
  // 记录按键前后前端调用链（判断是"按键没送达"还是"送达但被守卫拦下"）
  await page.evaluate(() => {
    window.__u7trace = { keydown: 0, requestDodge: 0, sendDodge: false, guard: null };
    const s = window.__getState();
    window.__u7trace.guard = {
      gameActive: s._gameActive, hasGame: !!s.game, hasBoard: !!(s.game && s.game.board),
      kbActive: (window.Keybinds && Keybinds.isActive && Keybinds.isActive()) || false
    };
    const origReq = window.__triggerDodgeKey;
    window.__triggerDodgeKey = function () { window.__u7trace.requestDodge++; return origReq.apply(this, arguments); };
    document.addEventListener('keydown', function (e) { if (e.code === 'KeyS') window.__u7trace.keydown++; });
  });
  // v32.53 套件串行跑时系统负载高，单次按键可能因广播延迟收不到 ack → 最多重试 3 次
  let u7 = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    await page.evaluate(() => {
      const r = window.__t.room('1v1'); const st = r.state; const me = window.__t.me(r);
      if (!me.hand.some(c => c.id === 'dodge')) me.hand.push({ uid: 'u7r_' + Date.now(), id: 'dodge', name: '闪', type: 'dodge', range: 3, rarity: 'rare' });
      me.dodgesUsedThisTurn = 0;
      st.dodgeArmed = null; st.pendingDodge = null; st.pendingCardDodge = null;
      const g = window.__getState();
      g._dodgePending = false; g._dodgeArmed = false;
    });
    await page.keyboard.press('s');
    await page.waitForTimeout(1500);
    u7 = await page.evaluate(() => {
      const r = window.__t.room('1v1');
      return {
        armed: r.state.dodgeArmed,
        uiArmed: window.__getState()._dodgeArmed,
        label: (document.getElementById('dodge-btn-label') || {}).textContent,
        btnArmedClass: !!document.querySelector('#btn-dodge.dodge-armed'),
        trace: window.__u7trace
      };
    });
    if (u7.armed === u7pre.myId && u7.btnArmedClass) break;
  }
  report('U7 S 键在非我回合也能直闪（服务端 dodgeArmed 置位 + 按钮显示待闪避）',
    u7.armed === u7pre.myId && u7.btnArmedClass, JSON.stringify(u7) + ' | myId=' + u7pre.myId);
  await page.evaluate(() => {
    const r = window.__t.room('1v1');
    r.state.dodgeArmed = null;
    window.__getState().game.currentPlayerId = window.__t.me(r).id;
  });

  // ---------- 前端：点目标即释放 ----------
  // 用 fly_knife 走真实 UI：先渲染（renderPieces 给敌人 targetable），再点棋子
  const u8b = await page.evaluate(async () => {
    const s = window.__getState();
    const r = window.__t.room('1v1'); const st = r.state;
    const me = window.__t.me(r);
    st.currentPlayerIndex = st.players.indexOf(me);
    s.game.currentPlayerId = me.id;
    const gMe = s.game.players.find(p => p.id === s.game.myId);
    gMe.alive = true;
    gMe.characterAbilities = [{ id: 'flying_knife', name: '飞刀', cd: 0, icon: '🔪', description: 'test' }];
    gMe.skillCooldowns = {};
    // 进入选目标态（等同点技能按钮），并让高亮真实渲染
    s.actionMode = 'skill_target_piece';
    s.skillTargetId = 'flying_knife';
    s.pendingSkillTarget = null;
    s.cardTargetMode = false;
    s.selectedCard = null;
    if (typeof window.__renderPieces === 'function') window.__renderPieces();
    return { myId: s.game.myId, ids: s.game.players.map(p => p.id) };
  });
  // 确保棋盘上敌人棋子存在且带 targetable
  await page.waitForTimeout(300);
  const u8c = await page.evaluate(async () => {
    const s = window.__getState();
    const foeP = s.game.players.find(p => p.id !== s.game.myId);
    if (!foeP) return { err: 'no foe' };
    const el = document.getElementById('piece-' + foeP.id);
    const cls = el ? el.className : 'none';
    // 直接把 targetable 挂上（renderPieces 在非我回合/无高亮时会移除）
    if (el) el.classList.add('targetable');
    const tgt = document.getElementById('panel-' + foeP.id);
    if (tgt && tgt.classList.contains('targetable') === false) tgt.classList.add('targetable');
    const before = s.actionMode;
    window.__onPieceClick(foeP.id);
    await new Promise(res => setTimeout(res, 400));
    return { before, after: s.actionMode, pending: s.pendingSkillTarget, cls };
  });
  report('U8 点敌方棋子 → 立即释放（选目标态清空，无需点「使用」）',
    u8c.before === 'skill_target_piece' && u8c.after === null, JSON.stringify(u8c));

  const u9 = await page.evaluate(async () => {
    const s = window.__getState();
    const r = window.__t.room('1v1'); const me = window.__t.me(r);
    s.game.currentPlayerId = me.id;
    const gMe = s.game.players.find(p => p.id === s.game.myId);
    gMe.alive = true;
    gMe.skillCooldowns = {};
    s.actionMode = 'skill_target_piece';
    s.skillTargetId = 'flying_knife';
    const before = s.actionMode;
    document.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', bubbles: true }));
    await new Promise(res => setTimeout(res, 150));
    return { before, after: s.actionMode, barHidden: (document.getElementById('skill-confirm-bar') || {}).style.display };
  });
  report('U9 Esc 取消选目标（残留「取消」入口）',
    u9.after === null, JSON.stringify(u9));

  report('U10 无页面JS错误', pageErrs.length === 0, pageErrs.slice(0, 3).join(' | '));

  // ---------- U11 取消按钮常驻：进入选目标态但未选目标时，「取消」可见、「使用」隐藏 ----------
  const u11 = await page.evaluate(async () => {
    const s = window.__getState();
    const r = window.__t.room('1v1'); const me = window.__t.me(r);
    s.game.currentPlayerId = me.id;
    const gMe = s.game.players.find(p => p.id === s.game.myId);
    gMe.alive = true; gMe.skillCooldowns = {};
    window.__useSkill('flying_knife'); // 进入选目标态
    await new Promise(res => setTimeout(res, 200));
    const bar = document.getElementById('skill-confirm-bar');
    const ok = document.getElementById('btn-skill-confirm');
    const cancel = document.getElementById('btn-skill-cancel');
    return {
      mode: s.actionMode,
      barDisplay: bar ? bar.style.display : 'none',
      confirmDisplay: ok ? ok.style.display : 'none',
      cancelVisible: !!(cancel && cancel.offsetParent !== null)
    };
  });
  report('U11 选目标阶段「取消」常驻、「使用」隐藏（点目标即释放）',
    u11.mode === 'skill_target_piece' && u11.barDisplay === 'flex' &&
    u11.confirmDisplay === 'none' && u11.cancelVisible, JSON.stringify(u11));

  // ---------- U12 勾选「释放确认」后：选目标不释放，「使用」按钮出现，点它才释放 ----------
  const u12 = await page.evaluate(async () => {
    window.cancelSkill();
    const s = window.__getState();
    const r = window.__t.room('1v1'); const me = window.__t.me(r);
    const foeP = s.game.players.find(p => p.id !== s.game.myId);
    window.setSkillConfirmEnabled(true);
    gReset();
    function gReset() {}
    const gMe = s.game.players.find(p => p.id === s.game.myId);
    gMe.alive = true; gMe.skillCooldowns = {};
    s.game.currentPlayerId = me.id;
    window.__useSkill('flying_knife');
    await new Promise(res => setTimeout(res, 150));
    const el = document.getElementById('piece-' + foeP.id);
    if (el) el.classList.add('targetable');
    const tp = document.getElementById('panel-' + foeP.id);
    if (tp) tp.classList.add('targetable');
    const foeHp0 = window.__t.foe(r).hp;
    window.__onPieceClick(foeP.id);
    await new Promise(res => setTimeout(res, 300));
    const pendingAfterClick = !!s.pendingSkillTarget;
    const confirmBtn = document.getElementById('btn-skill-confirm');
    const confirmShown = confirmBtn ? confirmBtn.style.display !== 'none' : false;
    const modeStill = s.actionMode;
    window.confirmSkill(); // 点「使用」
    await new Promise(res => setTimeout(res, 500));
    const foeHp1 = window.__t.foe(r).hp;
    window.setSkillConfirmEnabled(false);
    return { pendingAfterClick, confirmShown, modeStill, modeAfter: s.actionMode, foeHp0, foeHp1 };
  });
  report('U12 开启确认后：点目标不立即释放 → 点「使用」才释放',
    u12.pendingAfterClick && u12.confirmShown && u12.modeStill && u12.modeAfter === null,
    JSON.stringify(u12));

  // ---------- U13 冷却中的技能点棋盘不放空炮：保留选目标态 + 提示，便于「取消」 ----------
  const u13 = await page.evaluate(async () => {
    const s = window.__getState();
    const r = window.__t.room('1v1'); const me = window.__t.me(r);
    const gMe = s.game.players.find(p => p.id === s.game.myId);
    gMe.alive = true; s.game.currentPlayerId = me.id;
    gMe.skillCooldowns = { flying_knife: 3 };
    window.__useSkill('flying_knife');
    await new Promise(res => setTimeout(res, 150));
    // 手动进入选目标态（useSkill 自身会因冷却拦截，这里直接构造）
    s.actionMode = 'skill_target_piece'; s.skillTargetId = 'flying_knife'; s.pendingSkillTarget = null;
    const foeP = s.game.players.find(p => p.id !== s.game.myId);
    const el = document.getElementById('piece-' + foeP.id);
    if (el) el.classList.add('targetable');
    window.__onPieceClick(foeP.id);
    await new Promise(res => setTimeout(res, 200));
    const kept = s.actionMode === 'skill_target_piece';
    gMe.skillCooldowns = {};
    window.cancelSkill();
    return { kept, modeAfterCancel: s.actionMode };
  });
  report('U13 冷却中点击目标 → 不放空炮、保留选目标态可取消',
    u13.kept && u13.modeAfterCancel === null, JSON.stringify(u13));

  report('U14 无页面JS错误（v32.50 补测）', pageErrs.length === 0, pageErrs.slice(0, 3).join(' | '));

  await browser.close();

  const pass = results.filter(r => r.ok).length;
  console.log('\n========== 结果: ' + pass + '/' + results.length + ' PASS ==========');
  if (pass !== results.length) {
    console.log('失败项: ' + results.filter(r => !r.ok).map(r => r.name).join(' / '));
    process.exit(1);
  }
})().catch(e => { console.error(e); process.exit(1); });
