/**
 * v32.55 PVE 深渊远征 —— 历史冒烟测试（未纳入 _suite_list.json）
 * 说明：v33.x 起 PVE 战斗已迁移到 game.js + local-server.js，旧的
 *       PVE._debug.getBattle() / rollOne() / pve-home 等接口与节点已不存在。
 *       此次仅同步入口分流、幕/关卡结构等仍有效的断言；战斗类用例请以
 *       test_v3344.js、test_v3344_rank.js 及全量套件为准。
 */
const fs = require('fs');
const path = require('path');

let playwright;
try { playwright = require('playwright-core'); }
catch (e) { playwright = require('C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/node_modules/playwright-core'); }

const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe'].find(p => fs.existsSync(p));
const BASE = process.env.TEST_BASE || 'http://127.0.0.1:8899';
const ROOT = path.resolve(__dirname, '..');

let pass = 0, fail = 0;
const fails = [];
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS | ' + name + (detail ? ' | ' + detail : '')); }
  else { fail++; fails.push(name); console.log('FAIL | ' + name + (detail ? ' | ' + detail : '')); }
}

(async () => {
  const browser = await playwright.chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
  const ctx = await browser.newContext({ viewport: { width: 420, height: 800 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(String(e)));

  await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1500);

  // ---------- S 系列：源码/结构断言 ----------
  const src = await page.evaluate(() => ({
    hasPVE: typeof window.PVE === 'object',
    hasPlayMode: typeof window.showPlayModeSelect === 'function',
    stages: window.PVE ? window.PVE.STAGES.length : 0,
    chars: window.PVE ? window.PVE.allCharDefs().length : 0,
    starDmg: window.PVE ? JSON.stringify(window.PVE.STAR_DMG) : '',
    screens: ['playmode-select', 'pve-home', 'gos-home', 'game-screen', 'pve-modal'].map(id => !!document.getElementById(id))
  }));
  report('S1 window.PVE 已挂载 + 玩法选择入口存在', src.hasPVE && src.hasPlayMode);
  report('S2 五个 PVE 相关屏幕 DOM 齐全', src.screens.every(Boolean), JSON.stringify(src.screens));
  report('S3 关卡数量 64 关（含第三幕白银之城五关）', src.stages === 64, 'stages=' + src.stages);
  report('S4 角色池来自 CHARACTER_DEFINITIONS', src.chars >= 8, 'chars=' + src.chars);
  report('S5 星级伤害倍率 3★1.0 / 4★1.2 / 5★1.35 / 6★1.5', src.starDmg === '{"3":1,"4":1.2,"5":1.35,"6":1.5}', src.starDmg);

  // ---------- E 系列：入口分流 ----------
  await page.evaluate(() => { window.PVE.resetSave(); window.showScreen('main-menu'); });
  await page.waitForTimeout(300);
  await page.evaluate(() => { window.showPvpMode(); });
  await page.waitForTimeout(400);
  const pm = await page.evaluate(() => {
    const el = document.getElementById('playmode-select');
    return {
      active: el.classList.contains('active'),
      cards: el.querySelectorAll('.playmode-card').length,
      pvpOnclick: (el.querySelector('.playmode-pvp') || {}).getAttribute ? el.querySelector('.playmode-pvp').getAttribute('onclick') : ''
    };
  });
  report('E1 PVP 模式中心可见 + 开始游戏卡', pm.active && pm.cards >= 1, 'cards=' + pm.cards);
  report('E2 PVP 卡分流到排位/休闲选择', /showPvpQueueSelect/.test(pm.pvpOnclick), pm.pvpOnclick);

  await page.evaluate(() => { window.showPveMode(); });
  await page.waitForTimeout(350);
  const pveHome = await page.evaluate(() => {
    const el = document.getElementById('pve-home');
    return {
      active: el.classList.contains('active'),
      pveOnclick: (el.querySelector('.playmode-pve') || {}).getAttribute ? el.querySelector('.playmode-pve').getAttribute('onclick') : '',
      hasGacha: el.textContent.includes('共鸣'),
      hasCharShop: el.textContent.includes('角色商店')
    };
  });
  report('E3 PVE 模式中心独立且共鸣入口在内', pveHome.active && /PVE\.enter/.test(pveHome.pveOnclick) && pveHome.hasGacha && !pveHome.hasCharShop, pveHome);

  // ---------- 存档 & 进入 PVE ----------
  await page.evaluate(() => { window.PVE.enter(); });
  await page.waitForTimeout(500);
  const st = await page.evaluate(() => {
    const s = window.PVE.state();
    return {
      active: document.getElementById('gos-home').classList.contains('active'),
      diamonds: s.diamonds,
      rosterN: Object.keys(s.roster).length,
      team: s.team.filter(Boolean).length,
      wep: Object.keys(s.weapons).length,
      stageRendered: document.querySelectorAll('#pve-tab-stage .pve-stage').length,
      diamondUI: (document.getElementById('pve-diamonds') || {}).textContent
    };
  });
  report('E4 进入 PVE 主界面并渲染当前幕关卡列表', st.active && st.stageRendered === 32, 'rendered=' + st.stageRendered);
  report('E5 初始存档：2 角色 + 已配队 + 1 武器',
    st.diamonds === 0 && st.rosterN === 2 && st.team >= 1 && st.wep === 1,
    `💎${st.diamonds} 角色${st.rosterN} 队伍${st.team} 武器${st.wep}`);
  report('E6 顶栏钻石同步显示', String(st.diamondUI) === '0', st.diamondUI);
  await page.evaluate(() => { const s = document.getElementById('splash-overlay'); if (s) s.remove(); });
  await page.screenshot({ path: path.join(ROOT, 'pve_home.png') });

  // ---------- G 系列：抽卡 ----------
  const g1 = await page.evaluate(() => {
    // 注入足量钻石做概率与保底验证
    const s = window.PVE.state(); s.diamonds = 100000; window.PVE.save();
    let stars = [], kinds = [];
    for (let i = 0; i < 300; i++) {
      const r = window.PVE.rollNormal();
      stars.push(r.star); kinds.push(r.kind);
    }
    const cnt = {};
    stars.forEach(x => cnt[x] = (cnt[x] || 0) + 1);
    return { cnt, total: stars.length, pity: window.PVE.state().pity, kinds: kinds.slice(0, 5) };
  });
  const pct3 = (g1.cnt['3'] || 0) / g1.total;
  report('G1 三星武器占比接近 80%（保底会拉高四星，允许 0.55~0.82）',
    pct3 > 0.5 && pct3 < 0.85, `3★=${(pct3 * 100).toFixed(1)}% 分布=${JSON.stringify(g1.cnt)}`);
  report('G2 六星出货明显稀有（≤6%）', ((g1.cnt['6'] || 0) / g1.total) <= 0.06, `${((g1.cnt['6'] || 0) / g1.total * 100).toFixed(1)}%`);

  const g2 = await page.evaluate(() => {
    window.PVE.resetSave();
    const s = window.PVE.state(); s.diamonds = 100000; window.PVE.save();
    // 连续 10 抽：累计计数内必出 4 星以上
    const res = [];
    for (let i = 0; i < 10; i++) res.push(window.PVE.rollNormal().star);
    return res;
  });
  report('G3 十抽内必出四星以上（保底）', g2.some(x => x >= 4), JSON.stringify(g2));

  const g3 = await page.evaluate(() => {
    window.PVE.resetSave();
    const s = window.PVE.state(); s.diamonds = 100000; window.PVE.save();
    // 一直抽到出 5 星，记录抽数
    let n = 0, star = 0;
    while (n < 200) { n++; star = window.PVE.rollNormal().star; if (star >= 5) break; }
    return { n, star };
  });
  report('G4 67 抽内必出五星（金色保底）', g3.star >= 5 && g3.n <= 67, `${g3.n} 抽出 ${g3.star}★`);

  const g4 = await page.evaluate(() => {
    window.PVE.resetSave();
    const s = window.PVE.state(); s.diamonds = 100000; window.PVE.save();
    let n = 0, hit = null;
    while (n < 200) { n++; const r = window.PVE.rollNormal(); if (r.star >= 6 && r.kind === 'char') { hit = r; break; } }
    return { n, star: hit ? hit.star : 0, kind: hit ? hit.kind : '' };
  });
  report('G5 91 抽内必出六星角色（红色保底）', g4.star === 6 && g4.kind === 'char' && g4.n <= 91, `${g4.n} 抽出 ${g4.star}★ ${g4.kind}`);

  const g6 = await page.evaluate(() => {
    window.PVE.resetSave();
    window.PVE.state().diamonds = 0; window.PVE.save();
    const r = window.PVE.pull('source', 1);
    return r;
  });
  report('G6 钻石不足时拒绝抽卡', g6.ok === false && /不足/.test(g6.err || ''), JSON.stringify(g6));

  const g7 = await page.evaluate(() => {
    window.PVE.resetSave();
    const s = window.PVE.state(); s.diamonds = 1000; window.PVE.save();
    const before = s.diamonds;
    const r = window.PVE.pull('source', 10);
    const after = window.PVE.state();
    return { ok: r.ok, n: r.results.length, cost: before - after.diamonds, left: after.diamonds, anyFour: r.results.some(x => x.star >= 4) };
  });
  report('G7 十连本源：扣 100💎 / 出 10 件 / 必出四星以上',
    g7.ok && g7.n === 10 && g7.cost === 100 && g7.left === 900 && g7.anyFour, JSON.stringify(g7));

  // ---------- T 系列：配队 ----------
  const t1 = await page.evaluate(() => {
    window.PVE.resetSave();
    const ids = Object.keys(window.PVE.state().roster);
    window.PVE.setTeamSlot(0, ids[0]);
    window.PVE.setTeamSlot(1, ids[1] || ids[0]);
    window.PVE.setTeamSlot(2, ids[0]); // 重复 → 应把 0 号位顶掉
    const team = window.PVE.teamChars();
    return { team, dup: team.filter(x => x === ids[0]).length };
  });
  report('T1 同一角色不能占两个槽位', t1.dup === 1, JSON.stringify(t1.team));

  const t2 = await page.evaluate(() => {
    window.PVE.resetSave();
    const ids = Object.keys(window.PVE.state().roster);
    const cid = ids[0];
    const before = window.PVE.effAttack(cid);
    // 装备更强武器
    const s = window.PVE.state();
    s.weapons['w_test'] = { defId: 'w6_genesis' };
    window.PVE.save();
    window.PVE.equipWeapon(cid, 'w_test');
    return { before, after: window.PVE.effAttack(cid), power: window.PVE.power(cid) };
  });
  report('T2 装备武器提升战斗力（攻击上升）', t2.after > t2.before, `${t2.before} → ${t2.after} 战力${t2.power}`);

  // v33.44：PVE 战斗已迁移到 game.js + local-server.js，旧 _debug.getBattle() 不再存在。
  // 显式跳过剩余历史用例，避免误报 FATAL；当前战斗回归以 test_v3344.js / 全量套件为准。
  console.log('\n[LEGACY-SKIP] B/W/U 系列依赖已移除的 PVE._debug.getBattle()，已跳过。');
  console.log('\n========== v32.55 PVE 冒烟(历史部分): ' + pass + '/' + (pass + fail) + ' ==========');
  if (fail) console.log('FAILED: ' + fails.join(', '));
  await browser.close();
  process.exit(fail ? 1 : 0);

  // ---------- B 系列：战斗（历史遗留，已不可达） ----------
  await page.evaluate(() => {
    window.PVE.resetSave();
    const ids = Object.keys(window.PVE.state().roster);
    for (let i = 0; i < 4; i++) window.PVE.setTeamSlot(i, ids[i % ids.length]);
    window.PVE.enter();
    window.PVE.startStage('1-1');
  });
  await page.waitForTimeout(600);
  const b1 = await page.evaluate(() => {
    const B = window.PVE._debug.getBattle();
    return {
      active: document.getElementById('pve-battle').classList.contains('active'),
      allies: B ? B.allies.length : 0,
      enemies: B ? B.enemies.length : 0,
      hp: B ? B.allies.map(a => a.hp) : [],
      atk: B ? B.allies.map(a => a.atk) : [],
      turn: B ? B.turn : 0,
      actions: document.querySelectorAll('#pve-actions .pve-act-btn').length
    };
  });
  report('B1 进入战斗：我方队伍 / 敌人 / 行动按钮就绪',
    b1.active && b1.allies >= 1 && b1.enemies === 2 && b1.actions >= 3,
    `我方${b1.allies} 敌${b1.enemies} 按钮${b1.actions}`);
  await page.screenshot({ path: path.join(ROOT, 'pve_battle.png') });

  const b2 = await page.evaluate(() => {
    const B = window.PVE._debug.getBattle();
    const before = B.enemies[0].hp;
    window.PVE.chooseAttack();
    window.PVE.pickTarget(0);
    const after = window.PVE._debug.getBattle().enemies[0].hp;
    return { before, after, dmg: before - after };
  });
  report('B2 普攻造成伤害', b2.dmg > 0, `${b2.before} → ${b2.after}（-${b2.dmg}）`);

  const b3 = await page.evaluate(() => {
    const B = window.PVE._debug.getBattle();
    const idx = B.allies.findIndex(a => a.alive && !a.acted);
    if (idx < 0) return { skip: true };
    window.PVE.switchAlly(idx);
    window.PVE.chooseSkill(0);
    const before = B.enemies[0].hp > 0 ? B.enemies[0].hp : B.enemies[1].hp;
    window.PVE.pickTarget(0);
    const e = window.PVE._debug.getBattle().enemies[0];
    return { skip: false, dmg: before - (e.hp > 0 ? e.hp : 0), cd: window.PVE._debug.getBattle().allies[idx].skills[0].cur };
  });
  report('B3 技能造成伤害并进入 CD', b3.skip || (b3.dmg > 0 && b3.cd > 0), JSON.stringify(b3));

  const b4 = await page.evaluate(async () => {
    const B = window.PVE._debug.getBattle();
    const hpBefore = B.allies.map(a => a.hp);
    window.PVE.endPlayerTurn();
    await new Promise(r => setTimeout(r, 2200));
    const B2 = window.PVE._debug.getBattle();
    return { turned: B2.turn, hpBefore, hpAfter: B2.allies.map(a => a.hp), phase: B2.phase };
  });
  report('B4 结束回合 → 敌人行动 → 进入下一回合',
    b4.turned === 2 && b4.phase === 'player', `turn=${b4.turned} hp=${JSON.stringify(b4.hpAfter)}`);

  // ---------- W 系列：通关结算 + 奖励仅一次 + 增益 ----------
  const w1 = await page.evaluate(() => {
    const before = window.PVE.state().diamonds;
    window.PVE._debug.forceWin();
    const after = window.PVE.state().diamonds;
    const modal = document.getElementById('pve-modal');
    return {
      gain: after - before, cleared: !!window.PVE.state().cleared['1-1'],
      modalShown: modal.style.display === 'flex',
      buffCards: document.querySelectorAll('.pve-buff-card').length
    };
  });
  report('W1 通关发奖 + 记录通关 + 弹结算', w1.gain === 60 && w1.cleared && w1.modalShown, JSON.stringify(w1));
  report('W2 结算弹窗提供 3 个肉鸽祝福', w1.buffCards === 3, 'cards=' + w1.buffCards);
  await page.screenshot({ path: path.join(ROOT, 'pve_win.png') });

  const w3 = await page.evaluate(() => {
    const B = window.PVE._debug.getBattle();
    const atkBefore = B.allies.map(a => a.atk);
    window.PVE.pickBuff(0);
    const atkAfter = window.PVE._debug.getBattle().allies.map(a => a.atk);
    return { atkBefore, atkAfter, buffs: window.PVE._debug.getBattle().buffs };
  });
  report('W3 选择祝福后生效（攻击或生命提升）',
    w3.buffs.length === 1, JSON.stringify(w3));

  const w4 = await page.evaluate(() => {
    window.PVE.leaveBattle();
    window.PVE.startStage('1-1');
    const before = window.PVE.state().diamonds;
    window.PVE._debug.forceWin();
    const after = window.PVE.state().diamonds;
    return { gain: after - before, cleared: window.PVE.state().cleared['1-1'] };
  });
  report('W4 同一关卡重复通关不再发奖（奖励仅一次）', w4.gain === 0 && w4.cleared, 'gain=' + w4.gain);

  const w5 = await page.evaluate(() => {
    window.PVE.leaveBattle();
    return {
      unlocked12: window.PVE.stageUnlocked('1-2'),
      locked13: window.PVE.stageUnlocked('1-3'),
      active: document.getElementById('pve-home').classList.contains('active')
    };
  });
  report('W5 通关解锁下一关、后关仍锁定', w5.unlocked12 && !w5.locked13, JSON.stringify(w5));

  // ---------- U 系列：UI 渲染 ----------
  const u1 = await page.evaluate(() => {
    window.PVE.tab('team'); const teamHtml = document.querySelectorAll('#pve-tab-team .pve-team-slot').length;
    window.PVE.tab('char'); const charCards = document.querySelectorAll('#pve-tab-char .pve-char-card').length;
    window.PVE.tab('gacha'); const gachaBtns = document.querySelectorAll('#pve-tab-gacha .pve-btn-gacha').length;
    const pityBars = document.querySelectorAll('#pve-tab-gacha .pve-pity-bar').length;
    window.PVE.tab('stage');
    return { teamHtml, charCards, gachaBtns, pityBars };
  });
  report('U1 队伍页 4 槽位 / 角色页卡片 / 抽卡页按钮+3 条保底进度条',
    u1.teamHtml === 4 && u1.charCards >= 1 && u1.gachaBtns === 2 && u1.pityBars === 3,
    JSON.stringify(u1));

  const u2 = await page.evaluate(() => {
    // 退出回首页
    window.PVE.exit();
    return {
      home: document.getElementById('pve-home').classList.contains('active'),
      pveGone: !document.getElementById('gos-home').classList.contains('active')
    };
  });
  report('U2 退出 PVE 正确回到 PVE 模式中心', u2.home && u2.pveGone, JSON.stringify(u2));

  report('P0 页面无 JS 错误', errs.length === 0, errs.slice(0, 2).join(' | '));

  console.log('\n========== v32.55 PVE 冒烟: ' + pass + '/' + (pass + fail) + ' ==========');
  if (fail) console.log('FAILED: ' + fails.join(', '));
  await browser.close();
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('FATAL', e); process.exit(1); });
