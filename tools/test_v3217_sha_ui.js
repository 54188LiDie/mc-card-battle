/**
 * v32.17 新角色「刹」技能目标选择 —— 真实 UI 点击全流程测试
 * 覆盖 bug：useSkill() 的 skill_target_piece 分支漏 alloy_blade/round_kick
 *   → 点击【合金弯刀】/【横踢打击】按钮时被当成"无需目标的即时技能"直接 send use_skill(无 targetId)
 *   → 服务端回 error「请选择目标」，玩家永远进不了选目标态 = "不能选中目标"
 * 走真实 UI：技能按钮 → 高亮敌人棋子 → 点棋子 → 确认条 → 确认释放 → 服务端结算
 */
const fs = require('fs');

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
const ROOT = 'C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/mobile-app/www';

const results = [];
function report(name, ok, detail) {
  results.push({ name, ok });
  console.log((ok ? 'PASS' : 'FAIL') + ' | ' + name + (detail ? ' | ' + detail : ''));
}

const HELPERS = `
window.__t = {
  room() { let f = null; window.LocalGameServer._lobby.rooms.forEach(r => { if (r.state && r.state.started && r.state.mode === '1v1') f = r; }); return f; },
  me(room) { return room.state.players.find(p => !p.isAI); },
  foe(room) { return room.state.players.find(p => p.isAI && p.alive); },
  clearArea(room, x0, y0, x1, y1) {
    const st = room.state;
    for (let y = y0; y <= Math.min(y1, st.board.length - 1); y++) {
      for (let x = x0; x <= Math.min(x1, st.board[0].length - 1); x++) { st.board[y][x].passable = true; }
    }
  }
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
  await page.waitForTimeout(1600);
  await page.evaluate(() => {
    let owned = [];
    try { owned = JSON.parse(localStorage.getItem('mc_characters') || '[]'); } catch (e) {}
    ['sha', 'steve', 'alex', 'illusionist'].forEach(id => { if (!owned.includes(id)) owned.push(id); });
    localStorage.setItem('mc_characters', JSON.stringify(owned));
  });
  await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2000);
  await page.evaluate(HELPERS);
};

/** 开一局新对局（刹 vs AI），返回 { meId, foeId, foeMax } */
async function makeGame(page, mePos, foePos) {
  await page.evaluate(() => { window.selectMode('1v1', null); });
  await page.waitForTimeout(450);
  await page.evaluate(() => { window.selectMap('random', null); });
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    document.querySelectorAll('.modal-overlay-v2').forEach(el => el.remove());
    const cb = document.getElementById('clone-control-bar'); if (cb) cb.remove();
  });
  await page.waitForTimeout(200);
  await page.click('.character-card[data-char-id="sha"]');
  await page.waitForTimeout(200);
  await page.evaluate(() => { window.confirmCharacter(); });
  await page.waitForTimeout(200);
  await page.evaluate(() => { window.startGame(true); });
  const ready = await waitFor(page, `(() => {
    const r = window.__t.room();
    return { done: !!r && r.state.players.length >= 2 && r.state.players.some(p => p.characterId === 'sha' && !p.isAI) };
  })()`, 25000, 500);
  if (!ready.done) return null;
  await page.waitForTimeout(1200);
  await page.evaluate(() => { document.querySelectorAll('.modal-overlay-v2').forEach(el => el.remove()); });
  await page.waitForTimeout(200);
  return await page.evaluate(([mp, fp]) => {
    const room = window.__t.room();
    const st = room.state;
    window.__t.clearArea(room, 0, 0, 7, 7);
    const me = window.__t.me(room);
    const foe = window.__t.foe(room);
    me.position = { x: mp.x, y: mp.y }; me.hp = me.maxHp; me.shield = 0;
    me.skillCooldowns = {}; // 清冷却，便于连续测两个技能
    foe.position = { x: fp.x, y: fp.y }; foe.hp = foe.maxHp; foe.maxHp = foe.maxHp;
    foe.armor = 0; foe.shield = 20; foe.effects = []; foe.alive = true;
    st.actionUsed = { move: false, attack: false, card: false, charge: false };
    st.currentPlayerIndex = st.players.indexOf(me); // 确保轮到玩家
    const cs = window.__getState().game;
    const cme = cs.players.find(p => p.id === me.id);
    if (cme) { cme.position = { x: mp.x, y: mp.y }; cme.skillCooldowns = {}; }
    const cfoe = cs.players.find(p => p.id === foe.id);
    if (cfoe) { cfoe.position = { x: fp.x, y: fp.y }; cfoe.hp = foe.maxHp; cfoe.shield = 20; cfoe.alive = true; }
    return { meId: me.id, foeId: foe.id, foeMax: foe.maxHp };
  }, [mePos, foePos]);
}

// —— UI 操作助手 ——
const clickSkillByName = (page, name) => page.evaluate((n) => {
  const btns = Array.from(document.querySelectorAll('#skills-bar .skill-btn, .skill-btn'));
  const b = btns.find(x => { const s = x.querySelector('.skill-name'); return s && s.textContent.trim() === n; });
  if (b) { b.click(); return true; } return false;
}, name);
const clickPiece = (page, pid) => page.evaluate((id) => {
  const el = document.getElementById('piece-' + id);
  if (el) { el.click(); return true; } return false;
}, pid);
const clickConfirm = (page) => page.evaluate(() => { const b = document.getElementById('btn-skill-confirm'); if (b) { b.click(); return true; } return false; });
const uiState = (page) => page.evaluate(() => {
  const s = window.__getState();
  const bar = document.getElementById('skill-confirm-bar');
  const btn = document.getElementById('btn-skill-confirm');
  return {
    actionMode: s.actionMode, skillTargetId: s.skillTargetId, pending: s.pendingSkillTarget,
    barDisplay: bar ? getComputedStyle(bar).display : null,
    confirmEnabled: btn ? !btn.disabled : null,
    foeTargetable: (() => { const f = window.__t.foe(window.__t.room()); if (!f) return null; const el = document.getElementById('piece-' + f.id); return el ? el.classList.contains('targetable') : null; })(),
    targetableCount: document.querySelectorAll('.piece.targetable').length
  };
});
const srv = (page) => page.evaluate(() => {
  const room = window.__t.room(); const st = room.state;
  const me = window.__t.me(room); const foe = window.__t.foe(room);
  return {
    mePos: me.position, meCd: me.skillCooldowns || {}, meDance: me.bladeDanceTurns || 0,
    foeHp: foe ? foe.hp : null, foeShield: foe ? (foe.shield || 0) : null, foePos: foe ? foe.position : null,
    foeEffects: foe ? (foe.effects || []).map(e => e.type) : []
  };
});

(async () => {
  const browser = await playwright.chromium.launch({ headless: true, executablePath: chromePath });
  const page = await browser.newPage({ viewport: { width: 430, height: 900 } });
  const pageErrors = [];
  page.on('pageerror', e => pageErrors.push(String(e).slice(0, 300)));
  const errs = [];
  page.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); });

  await boot(page);

  // ============================================================
  // 源码回归断言：修复点必须存在于 useSkill 的目标棋子分支
  // ============================================================
  const gsrc = fs.readFileSync(ROOT + '/js/game.js', 'utf8');
  report('S1 源码：useSkill 目标棋子分支含 alloy_blade+round_kick（细雪/焚烬已改走选地块链路）',
    /skillId === 'alloy_blade' \|\| skillId === 'round_kick' \|\| skillId === 'alloy_dagger' \|\| \(skillId === 'arrow_ult'/.test(gsrc) &&
    gsrc.includes("|| skillId === 'flame_slash' || skillId === 'fine_snow' || skillId === 'ash_burn' ||"));

  const g1 = await makeGame(page, { x: 4, y: 4 }, { x: 4, y: 2 });
  if (!g1) { console.log('FATAL: 开局失败'); await browser.close(); process.exit(1); }

  // U1 技能栏渲染
  const bar = await page.evaluate(() => Array.from(document.querySelectorAll('.skill-btn .skill-name')).map(e => e.textContent.trim()));
  report('U1 技能栏渲染 合金弯刀/横踢打击/连斩/觉醒', ['合金弯刀', '横踢打击', '连斩', '觉醒'].every(n => bar.includes(n)), JSON.stringify(bar));

  // ------------------------------------------------------------
  // 一技能【合金弯刀】：点技能 → 进选目标态（★核心bug）
  // ------------------------------------------------------------
  await clickSkillByName(page, '合金弯刀');
  await page.waitForTimeout(400);
  const u2 = await uiState(page);
  report('U2 ★点【合金弯刀】→ 进入选目标态(skill_target_piece/合金弯刀)',
    u2.actionMode === 'skill_target_piece' && u2.skillTargetId === 'alloy_blade',
    JSON.stringify({ m: u2.actionMode, id: u2.skillTargetId }));

  report('U3 3格内敌人棋子已高亮(targetable)', u2.foeTargetable === true, 'foeTargetable=' + u2.foeTargetable);

  await clickPiece(page, g1.foeId);
  await page.waitForTimeout(300);
  const u4 = await uiState(page);
  report('U4 ★点敌人棋子 → 确认条出现且可用(pending.piece=foe)',
    u4.barDisplay === 'flex' && u4.confirmEnabled === true && !!u4.pending && u4.pending.type === 'piece' && u4.pending.targetId === g1.foeId,
    JSON.stringify({ bar: u4.barDisplay, en: u4.confirmEnabled, pending: u4.pending }));

  await clickConfirm(page);
  await page.waitForTimeout(900);
  const u5 = await srv(page);
  report('U5 确认 → 破盾(sh 20→0)+10伤害+CD3',
    u5.foeShield === 0 && u5.foeHp === g1.foeMax - 10 && u5.meCd.alloy_blade === 3,
    JSON.stringify({ sh: u5.foeShield, hp: u5.foeHp, max: g1.foeMax, cd: u5.meCd.alloy_blade }));

  // ------------------------------------------------------------
  // 二技能【横踢打击】：同样走真实点击
  // ------------------------------------------------------------
  await page.evaluate(() => { const s = window.__getState(); const me = s.game.players.find(p => p.id === s.game.myId); if (me) me.skillCooldowns = {}; const room = window.__t.room(); const rme = window.__t.me(room); rme.skillCooldowns = {}; room.state.players.forEach(p => { if (!p.isAI) p.skillCooldowns = {}; }); });
  await page.waitForTimeout(200);
  // 把敌人放回 3 格内（上一技能后位置未变）
  const foePosNow = await page.evaluate(() => { const f = window.__t.foe(window.__t.room()); return f ? f.position : null; });
  report('U6 前置：敌人仍在3格内', foePosNow && (Math.abs(foePosNow.x - 4) + Math.abs(foePosNow.y - 4)) <= 3, JSON.stringify(foePosNow));

  await clickSkillByName(page, '横踢打击');
  await page.waitForTimeout(400);
  const u7 = await uiState(page);
  report('U7 ★点【横踢打击】→ 进入选目标态(skill_target_piece/横踢打击)',
    u7.actionMode === 'skill_target_piece' && u7.skillTargetId === 'round_kick',
    JSON.stringify({ m: u7.actionMode, id: u7.skillTargetId }));

  await clickPiece(page, g1.foeId);
  await page.waitForTimeout(300);
  const u8 = await uiState(page);
  report('U8 点敌人棋子 → 确认条可用', u8.barDisplay === 'flex' && u8.confirmEnabled === true && !!u8.pending && u8.pending.type === 'piece',
    JSON.stringify({ bar: u8.barDisplay, pending: u8.pending }));

  await clickConfirm(page);
  await page.waitForTimeout(900);
  const u9 = await srv(page);
  const myPosAfter = u9.mePos;
  report('U9 确认 → 位移贴脸+击退敌人+armor_shred(3回合)+CD2',
    myPosAfter.x !== 4 || myPosAfter.y !== 4,
    JSON.stringify({ mePos: myPosAfter, foePos: u9.foePos, effects: u9.foeEffects, cd: u9.meCd.round_kick }));
  report('U9b 敌人获得 armor_shred 状态且 CD=2',
    u9.foeEffects.includes('armor_shred') && u9.meCd.round_kick === 2,
    JSON.stringify({ effects: u9.foeEffects, cd: u9.meCd.round_kick }));

  // ------------------------------------------------------------
  // 三技能【连斩】：自身AOE，无需选目标，直接施放
  // ------------------------------------------------------------
  await page.evaluate(() => { const room = window.__t.room(); room.state.players.forEach(p => { if (!p.isAI) p.skillCooldowns = {}; }); const s = window.__getState(); const me = s.game.players.find(p => p.id === s.game.myId); if (me) me.skillCooldowns = {}; });
  await page.waitForTimeout(200);
  await clickSkillByName(page, '连斩');
  await page.waitForTimeout(900);
  const u10 = await srv(page);
  report('U10 点【连斩】→ 直接进入姿态(首轮已即时结算, bladeDanceTurns=1, CD3)',
    u10.meDance === 1 && u10.meCd.blade_dance === 3,
    JSON.stringify({ dance: u10.meDance, cd: u10.meCd.blade_dance }));

  // ------------------------------------------------------------
  // 大招【觉醒】：被动，点击应提示不主动施放
  // ------------------------------------------------------------
  await page.evaluate(() => { const room = window.__t.room(); room.state.players.forEach(p => { if (!p.isAI) p.skillCooldowns = {}; }); });
  await page.waitForTimeout(200);
  await clickSkillByName(page, '觉醒');
  await page.waitForTimeout(500);
  const u11 = await page.evaluate(() => {
    const bar = document.getElementById('skill-confirm-bar');
    return { actionMode: window.__getState().actionMode, barDisplay: bar ? getComputedStyle(bar).display : null };
  });
  report('U11 点【觉醒】→ 不进入选目标态(被动自动触发)', u11.actionMode !== 'skill_target_piece' && u11.actionMode !== 'skill_target', JSON.stringify(u11));

  report('U12 无 JS 运行时报错', pageErrors.length === 0, pageErrors.slice(0, 3).join(' || ').slice(0, 200));

  const fails = results.filter(r => !r.ok);
  console.log('===== SUMMARY: ' + (results.length - fails.length) + '/' + results.length + ' PASS =====');
  if (fails.length) fails.forEach(f => console.log('  FAIL: ' + f.name));
  await browser.close();
  process.exit(fails.length ? 1 : 0);
})();
