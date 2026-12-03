/**
 * v32.20 刹（刺客）修复与调整 —— 专项测试
 *  1) 连斩（三技能）：施放即刻结算首轮两波（即时反馈），下回合再一轮，共2回合；波次击杀补 checkDeath
 *  2) 觉醒：每层怒气恢复5血（无上限，不按 maxHp 截断）；每次触发永久 +10 血量上限
 *  3) 大招UI显示怒气值数量（觉醒按钮 💜N）
 *  4) AI：刹技能决策优化；AI 可蓄力叠层至上限4
 *  5) 蓄力上限统一为4层（CHARGE_MAX_LEVEL）
 * 走真实 UI：点技能按钮 / 点蓄力；含源码断言 + 运行时断言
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
  rooms() { const out = []; window.LocalGameServer._lobby.rooms.forEach(r => { if (r.state && r.state.started) out.push(r); }); return out; },
  room(mode) { let f = null; window.__t.rooms().forEach(r => { if (!mode || r.state.mode === mode) f = r; }); return f; },
  me(room) { return room.state.players.find(p => !p.isAI); },
  foe(room) { return room.state.players.find(p => p.isAI && p.alive); },
  clearArea(room) { const st = room.state; for (let y=0;y<8;y++) for (let x=0;x<8;x++) st.board[y][x].passable = true; },
  resetAction(room) { room.state.actionUsed = { move:false, attack:false, card:false, charge:false }; }
};
window.__events = []; window.__errors = [];
window.__clearSpy = function() { window.__events = []; window.__errors = []; };
window.__installSpy = function() {
  if (window.__spyInstalled) return;
  window.__spyInstalled = true;
  const _orig = JSON.parse;
  JSON.parse = function(s, r) {
    const m = _orig.call(JSON, s, r);
    try {
      if (m && typeof m === 'object') {
        if (m.type === 'game_update' && m.data) {
          window.__events.push({ ev: m.data.event, d: m.data.data || m.data });
        } else if (m.type === 'error') {
          window.__errors.push(m.data && m.data.message);
        }
      }
    } catch (e) {}
    return m;
  };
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
    ['sha', 'steve'].forEach(id => { if (!owned.includes(id)) owned.push(id); });
    localStorage.setItem('mc_characters', JSON.stringify(owned));
  });
  await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2000);
  await page.evaluate(HELPERS);
  await page.evaluate(() => { window.__installSpy(); });
};

async function makeGame(page, charId) {
  await page.evaluate(() => { window.selectMode('1v1', null); });
  await page.waitForTimeout(450);
  await page.evaluate(() => { window.selectMap('random', null); });
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    document.querySelectorAll('.modal-overlay-v2').forEach(el => el.remove());
    const cb = document.getElementById('clone-control-bar'); if (cb) cb.remove();
  });
  await page.waitForTimeout(200);
  await page.click('.character-card[data-char-id="' + (charId || 'sha') + '"]');
  await page.waitForTimeout(220);
  await page.evaluate(() => { window.confirmCharacter(); });
  await page.waitForTimeout(220);
  await page.evaluate(() => { window.startGame(true); });
  const ready = await waitFor(page, `(() => {
    const r = window.__t.room('1v1');
    return { done: !!r && r.state.players.length >= 2 && r.state.players.some(p => !p.isAI && p.characterId === '${charId || 'sha'}') };
  })()`, 25000, 500);
  await page.waitForTimeout(1000);
  await page.evaluate(() => { document.querySelectorAll('.modal-overlay-v2').forEach(el => el.remove()); });
  return ready.done;
}

// UI 助手
const clickSkillByName = (page, name) => page.evaluate((n) => {
  const b = Array.from(document.querySelectorAll('#skills-bar .skill-btn, #ult-slot .skill-btn')).find(x => {
    const s = x.querySelector('.skill-name'); return s && s.textContent.trim() === n;
  });
  if (b) { b.click(); return true; } return false;
}, name);
const ultBtnInfo = (page) => page.evaluate(() => {
  const b = Array.from(document.querySelectorAll('#skills-bar .skill-btn, #ult-slot .skill-btn')).find(x => {
    const s = x.querySelector('.skill-name'); return s && s.textContent.trim() === '觉醒';
  });
  if (!b) return null;
  const cd = b.querySelector('.skill-cd');
  return { text: cd ? cd.textContent : null, stance: b.classList.contains('stance-active') };
});
const danceBtnInfo = (page) => page.evaluate(() => {
  const b = Array.from(document.querySelectorAll('#skills-bar .skill-btn, #ult-slot .skill-btn')).find(x => {
    const s = x.querySelector('.skill-name'); return s && s.textContent.trim() === '连斩';
  });
  if (!b) return null;
  const cd = b.querySelector('.skill-cd');
  return { text: cd ? cd.textContent : null, stance: b.classList.contains('stance-active') };
});
const chargeLabel = (page) => page.evaluate(() => {
  const b = document.getElementById('btn-charge');
  const l = b ? b.querySelector('.action-label') : null;
  return l ? l.textContent : null;
});
const toastText = (page) => page.evaluate(() => { const t = document.getElementById('toast'); return t ? t.textContent : null; });
const flashCells = (page) => page.evaluate(() => document.querySelectorAll('.board-cell.blade-dance-flash').length);

(async () => {
  // ============ S. 源码断言 ============
  const lsrc = fs.readFileSync(ROOT + '/js/local-server.js', 'utf8');
  const gsrc = fs.readFileSync(ROOT + '/js/game.js', 'utf8');
  const css = fs.readFileSync(ROOT + '/css/style.css', 'utf8') + fs.readFileSync(ROOT + '/css/battle-v3.css', 'utf8');

  report('S1 蓄力上限常量化 CHARGE_MAX_LEVEL=4（服务端）',
    lsrc.includes('const CHARGE_MAX_LEVEL = 4;')
      && lsrc.includes('curLevel >= CHARGE_MAX_LEVEL')
      && lsrc.includes('蓄力已达上限（${CHARGE_MAX_LEVEL}层）'));

  report('S2 连斩：施放即刻结算首轮两波 + 剩余1回合',
    lsrc.includes('player.bladeDanceTurns = 1; // 剩余1个回合的回合开始结算（第一轮已即时发动）')
      && /case 'blade_dance':[\s\S]{0,700}resolveBladeDanceWave\(room, state, player, 1\);[\s\S]{0,200}resolveBladeDanceWave\(room, state, player, 2\);/.test(lsrc));

  report('S3 连斩波次对玩家目标补 checkDeath（击杀结算）',
    /function resolveBladeDanceWave\(room, state, player, waveNo\)[\s\S]{0,900}checkDeath\(room, state, t, player\);/.test(lsrc));

  report('S4 觉醒：每层+5血（无上限）+ 每次+10血量上限',
    lsrc.includes('target.maxHp = (target.maxHp || target.hp) + 10; // 每次觉醒永久提高10点血量上限')
      && lsrc.includes('target.hp = rageUsed * 5; // 每层怒气恢复5血量，无上限（不按 maxHp 截断）')
      && !lsrc.includes('Math.min(target.maxHp, rageUsed * 3)'));

  report('S5 觉醒描述同步（角色/大招）',
    lsrc.includes('每层恢复5血量（无上限）')
      && lsrc.includes('每层恢复5血量（无上限，不封顶）'));

  report('S6 前端：大招UI显示怒气 + 连斩姿态指示 + 蓄力常量',
    gsrc.includes("cdSpanA.textContent = '💜' + (myPlayer.rage || 0);")
      && gsrc.includes('stance-active')
      && gsrc.includes("cdSpanB.textContent = '⚔' + bdLeft + '回合';")
      && gsrc.includes('CHARGE_MAX_LEVEL_CLIENT = 4')
      && gsrc.includes('>= CHARGE_MAX_LEVEL_CLIENT'));

  report('S7 前端：连斩范围紫闪 + 蓄力标签 x/4',
    gsrc.includes('blade-dance-flash')
      && gsrc.includes("('蓄力 ' + chLvl + '/' + CHARGE_MAX_LEVEL_CLIENT)"));

  report('S8 CSS：姿态按钮高亮 + 连斩紫闪样式',
    css.includes('.skill-btn.stance-active') && css.includes('.board-cell.blade-dance-flash'));

  report('S9 AI：刹技能优先级（连斩>合金弯刀>横踢）',
    lsrc.includes("'blade_dance': 1, 'alloy_blade': 2, 'round_kick': 3"));

  report('S10 AI：可蓄力叠层至上限（两处 < CHARGE_MAX_LEVEL）',
    (lsrc.match(/\(aiPlayer\.chargeLevel \|\| 0\) < CHARGE_MAX_LEVEL/g) || []).length === 2);

  report('S11 _test 暴露 CHARGE_MAX_LEVEL=4',
    lsrc.includes('CHARGE_MAX_LEVEL: CHARGE_MAX_LEVEL,'));

  // ============ 运行时 ============
  const browser = await playwright.chromium.launch({ headless: true, executablePath: chromePath });
  const page = await browser.newPage({ viewport: { width: 420, height: 900 } });
  const pageErrors = [];
  page.on('pageerror', e => pageErrors.push(String(e).slice(0, 200)));

  await boot(page);
  const g1 = await makeGame(page, 'sha');
  if (!g1) { console.log('FATAL: 开局失败'); await browser.close(); process.exit(1); }

  // 布置：刹与敌相距2格、清护甲/护盾/冷却，确保轮到我
  await page.evaluate(() => {
    const r = window.__t.room('1v1'); const st = r.state;
    window.__t.clearArea(r);
    const me = window.__t.me(r); const foe = window.__t.foe(r);
    me.position = { x: 3, y: 4 }; me.hp = me.maxHp; me.maxHp = 20; me.alive = true; me.rage = 0; me.skillCooldowns = {}; me.bladeDanceTurns = 0;
    foe.position = { x: 3, y: 2 }; foe.hp = 40; foe.maxHp = 40; foe.armor = 0; foe.shield = 0; foe.effects = []; foe.alive = true;
    st.currentPlayerIndex = st.players.indexOf(me);
    window.__t.resetAction(r);
    const cs = window.__getState().game;
    cs.currentPlayerId = me.id; cs.myId = me.id;
    const cme = cs.players.find(p => p.id === me.id);
    if (cme) { cme.position = { x:3, y:4 }; cme.hp = me.maxHp; cme.skillCooldowns = {}; cme.bladeDanceTurns = 0; cme.rage = 0; }
  });

  // ---- U1 + U2 怒气UI：设置怒气7 → 触发一次广播 → 觉醒按钮显示 💜7 ----
  await page.evaluate(() => {
    const r = window.__t.room('1v1'); const me = window.__t.me(r);
    me.rage = 7;
    window.__t.resetAction(r);
    window.LocalGameServer._test.handleCharge(r, me); // 触发一次全量广播（players快照含rage）
  });
  await page.waitForTimeout(600);
  const u1 = await ultBtnInfo(page);
  report('U1 大招UI显示怒气值数量（觉醒按钮 💜7）', !!u1 && u1.text === '💜7', JSON.stringify(u1));

  // 还原怒气/蓄力
  await page.evaluate(() => {
    const r = window.__t.room('1v1'); const me = window.__t.me(r);
    me.rage = 0; me.chargeLevel = 0;
    window.__t.resetAction(r);
    const cs = window.__getState().game;
    const cme = cs.players.find(p => p.id === me.id); if (cme) { cme.rage = 0; cme.chargeLevel = 0; }
  });
  await page.waitForTimeout(300);

  const u2 = await clickSkillByName(page, '觉醒');
  await page.waitForTimeout(400);
  const u2t = await toastText(page);
  const u2m = await page.evaluate(() => window.__getState().actionMode);
  report('U2 点【觉醒】→ 提示被动怒气信息（不进入选目标态）',
    u2 && /觉醒为被动大招/.test(u2t || '') && u2m !== 'skill_target' && u2m !== 'skill_target_piece',
    JSON.stringify({ toast: u2t, mode: u2m }));

  // ---- U3 + U4 连斩：点技能 → 敌人立即掉血 + 姿态显示 ----
  await page.evaluate(() => {
    const r = window.__t.room('1v1'); const me = window.__t.me(r);
    me.skillCooldowns = {}; me.bladeDanceTurns = 0;
    window.__t.resetAction(r);
    const cs = window.__getState().game;
    const cme = cs.players.find(p => p.id === me.id); if (cme) { cme.skillCooldowns = {}; cme.bladeDanceTurns = 0; }
  });
  await page.waitForTimeout(250);
  const foeHpBefore = await page.evaluate(() => window.__t.foe(window.__t.room('1v1')).hp);
  await clickSkillByName(page, '连斩');
  await page.waitForTimeout(280);
  const u4f = await flashCells(page); // 应在700ms闪烁窗口内
  await page.waitForTimeout(900);
  const u3 = await page.evaluate(() => {
    const r = window.__t.room('1v1'); const me = window.__t.me(r); const foe = window.__t.foe(r);
    return { foeHp: foe.hp, dance: me.bladeDanceTurns, cd: (me.skillCooldowns || {}).blade_dance };
  });
  report('U3 ★点【连斩】→ 首轮即时结算（敌人立刻-20血）、姿态剩余1回合、CD3',
    u3.foeHp === foeHpBefore - 20 && u3.dance === 1 && u3.cd === 3,
    JSON.stringify({ before: foeHpBefore, after: u3, }));

  const u4 = await danceBtnInfo(page);
  report('U4 连斩按钮显示姿态剩余（⚔1回合）且高亮', !!u4 && /⚔1回合/.test(u4.text || '') && u4.stance === true, JSON.stringify(u4));

  report('U4b 施放时2格范围紫闪（闪烁窗口内 cells>0）', u4f > 0, 'flashCells=' + u4f);

  // ---- U5 姿态进行中再点【连斩】→ 提示，不再扣血 ----
  const foeHpNow = await page.evaluate(() => window.__t.foe(window.__t.room('1v1')).hp);
  await clickSkillByName(page, '连斩');
  await page.waitForTimeout(500);
  const u5t = await toastText(page);
  const u5 = await page.evaluate(() => {
    const r = window.__t.room('1v1'); const foe = window.__t.foe(r);
    return { foeHp: foe.hp };
  });
  report('U5 姿态中再点【连斩】→ 提示进行中，不再重复扣血',
    /姿态进行中/.test(u5t || '') && u5.foeHp === foeHpNow,
    JSON.stringify({ toast: u5t, hpBefore: foeHpNow, hpAfter: u5.foeHp }));

  // ---- U6 蓄力：标签 x/4，满4层后第5次被拒 ----
  await page.evaluate(() => {
    const r = window.__t.room('1v1'); const me = window.__t.me(r);
    me.chargeLevel = 0; window.__t.resetAction(r);
    const cs = window.__getState().game;
    const cme = cs.players.find(p => p.id === me.id); if (cme) { cme.chargeLevel = 0; }
  });
  await page.waitForTimeout(200);
  await page.evaluate(() => { window.doCharge(); });
  await page.waitForTimeout(700);
  const u6label = await chargeLabel(page);
  report('U6 蓄力后按钮标签显示 蓄力 1/4', u6label === '蓄力 1/4', JSON.stringify({ label: u6label }));

  // 直接压满4层（每回合限1次，手动重置 actionUsed）
  const u6cap = await page.evaluate(async () => {
    const r = window.__t.room('1v1'); const me = window.__t.me(r);
    const T = window.LocalGameServer._test;
    me.chargeLevel = 3;
    window.__t.resetAction(r);
    T.handleCharge(r, me);           // → 4
    const lvl4 = me.chargeLevel;
    window.__clearSpy();
    window.__t.resetAction(r);
    T.handleCharge(r, me);           // 第5层 → 被拒
    await new Promise(res => setTimeout(res, 400));
    return { lvl4, after: me.chargeLevel, errs: window.__errors.slice() };
  });
  report('U6b ★蓄力上限为4层（第5层被拒）',
    u6cap.lvl4 === 4 && u6cap.after === 4 && u6cap.errs.some(e => /蓄力已达上限/.test(e)),
    JSON.stringify(u6cap));

  // ---- R1 觉醒：maxHp+10 / hp=rage*5（无上限） ----
  const r1 = await page.evaluate(() => {
    const r = window.__t.room('1v1'); const me = window.__t.me(r); const foe = window.__t.foe(r);
    const T = window.LocalGameServer._test;
    me.rage = 15; me.hp = 20; me.maxHp = 20; me.attack = 5; me.damageAmp = 0;
    const res = T.applyDamage(me, 999, r.state, foe);
    return { triggered: !!res.awakenTriggered, hp: me.hp, maxHp: me.maxHp, attack: me.attack, amp: me.damageAmp || 0 };
  });
  report('R1 觉醒：怒15→75血(无上限)/上限30/攻+15/增伤20%',
    r1.triggered && r1.hp === 75 && r1.maxHp === 30 && r1.attack === 20 && r1.amp === 0.2,
    JSON.stringify(r1));

  // ---- R2 _test.CHARGE_MAX_LEVEL ----
  const r2 = await page.evaluate(() => window.LocalGameServer._test.CHARGE_MAX_LEVEL);
  report('R2 _test.CHARGE_MAX_LEVEL === 4', r2 === 4, 'val=' + r2);

  // ---- R3 连斩两轮共40伤（runtime，方向对齐 v3217 R6） ----
  const r3 = await page.evaluate(() => {
    const r = window.__t.room('1v1'); const me = window.__t.me(r); const foe = window.__t.foe(r);
    const T = window.LocalGameServer._test;
    window.__t.clearArea(r);
    me.position = { x: 3, y: 4 }; foe.position = { x: 4, y: 4 };
    me.hp = 20; me.maxHp = 20; me.alive = true; me.bladeDanceTurns = 0; me.skillCooldowns = {};
    me.attack = 5; me.rage = 0; me.damageAmp = 0; // 清掉 R1 遗留的增伤
    foe.hp = 100; foe.maxHp = 100; foe.armor = 0; foe.shield = 0; foe.effects = [];
    T.handleUseSkill(r, me, { skillId: 'blade_dance' });
    const loss1 = 100 - foe.hp;
    T.tickBladeDancePerTurn(r, r.state, me);
    return { loss1, lossTotal: 100 - foe.hp, dance: me.bladeDanceTurns };
  });
  report('R3 连斩：首轮20伤 + 下回合再20伤（共40），姿态归零',
    r3.loss1 === 20 && r3.lossTotal === 40 && r3.dance === 0, JSON.stringify(r3));

  report('U7 无 JS 运行时报错', pageErrors.length === 0, pageErrors.slice(0, 3).join(' || ').slice(0, 200));

  const fails = results.filter(x => !x.ok);
  console.log('===== SUMMARY: ' + (results.length - fails.length) + '/' + results.length + ' PASS =====');
  if (fails.length) fails.forEach(f => console.log('  FAIL: ' + f.name));
  await browser.close();
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.error('FATAL', e); process.exit(1); });
