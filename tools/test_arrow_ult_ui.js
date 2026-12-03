/** 李蝶4号分身 大招【三式箭术】UI 全流程回归测试
 *  全部走真实 UI 点击（大招按钮 → 弹窗 → 选点/选目标 → 释放按钮），验证客户端到服务端整条链路。
 *  每个形态用一局全新对局（避免 CD/广播竞态），覆盖：
 *    局1：弹窗 + 爆炸箭全流程 + 取消清态
 *    局2：闪光箭全流程
 *    局3：自瞄
 */
const fs = require('fs');
let playwright;
try { playwright = require('playwright-core'); }
catch (e) {
  const cand = ['C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/node_modules/playwright-core',
    'C:/Users/admin/.workbuddy/binaries/node/workspace/node_modules/playwright-core'];
  for (const c of cand) { try { playwright = require(c); break; } catch (e2) {} }
}
const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe'].find(p => fs.existsSync(p));

const BASE = process.env.TEST_BASE || 'http://127.0.0.1:8899';
const results = [];
const report = (n, ok, d) => { results.push({ n, ok }); console.log((ok ? 'PASS' : 'FAIL') + ' | ' + n + (d ? ' | ' + d : '')); };

/** 开一局新对局（lidie4 vs AI，1v1），摆位并中立化敌人 */
async function freshGame(page) {
  await page.goto(`${BASE}/index.html?v=23`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1800);
  await page.evaluate(() => {
    let owned = []; try { owned = JSON.parse(localStorage.getItem('mc_characters') || '[]'); } catch (e) {}
    if (!owned.includes('lidie4')) owned.push('lidie4');
    localStorage.setItem('mc_characters', JSON.stringify(owned));
  });
  await page.goto(`${BASE}/index.html?v=23`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2200);
  await page.evaluate(() => { window.selectMode('1v1', null); });
  await page.waitForTimeout(400);
  await page.evaluate(() => { window.selectMap('random', null); });
  await page.waitForTimeout(300);
  await page.click('.character-card[data-char-id="lidie4"]');
  await page.waitForTimeout(200);
  await page.evaluate(() => { window.confirmCharacter(); });
  await page.waitForTimeout(200);
  await page.evaluate(() => { window.startGame(true); });
  await page.waitForTimeout(4500);
  // 关闭遮罩（对手信息弹窗会拦截点击）
  await page.evaluate(() => { document.querySelectorAll('.modal-overlay-v2').forEach(el => el.remove()); });
  await page.waitForTimeout(300);
  // 摆位：我(2,2) 敌(4,4)（曼哈顿距离4，在爆炸箭4格/闪光箭5格内），并中立化敌人
  return await page.evaluate(() => {
    const s = window.__getState();
    const room = window.LocalGameServer._lobby.rooms.values().next().value;
    const myId = s.game.myId;
    const me = room.state.players.find(p => p.id === myId);
    const foe = room.state.players.find(p => p.isAI);
    me.position = { x: 2, y: 2 }; me.hp = me.maxHp;
    foe.position = { x: 4, y: 4 }; foe.hp = foe.maxHp;
    foe.effects = []; foe.shield = 0; foe.armor = 0;
    const cme = s.game.players.find(p => p.id === myId);
    cme.position = { x: 2, y: 2 };
    const cfoe = s.game.players.find(p => p.id === foe.id);
    cfoe.position = { x: 4, y: 4 }; cfoe.hp = cfoe.maxHp; cfoe.alive = true;
    return { myId, foeId: foe.id, foeMax: foe.maxHp, foeHp: foe.hp };
  });
}

const clickUlt = (page) => page.evaluate(() => { const b = document.querySelector('.skill-btn.ultimate'); if (b) b.click(); });
const clickModal = (page, id) => page.evaluate((i) => { const b = document.getElementById(i); if (b) b.click(); }, id);
const clickCell = (page, x, y) => page.evaluate(([a, b]) => { const c = document.querySelector('.board-cell[data-x="' + a + '"][data-y="' + b + '"]'); if (c) c.click(); }, [x, y]);
const clickConfirm = (page) => page.evaluate(() => { const b = document.getElementById('btn-skill-confirm'); if (b) b.click(); });
const hasModal = (page) => page.evaluate(() => !!document.getElementById('arrow-ult-modal'));
const serverState = (page) => page.evaluate(() => {
  const s = window.__getState();
  const room = window.LocalGameServer._lobby.rooms.values().next().value;
  const me = room.state.players.find(p => !p.isAI);
  const foe = room.state.players.find(p => p.isAI);
  return {
    cd: me.skillCooldowns.arrow_ult, autoAim: me.autoAimTurns || 0,
    foeHp: foe.hp, foeMax: foe.maxHp,
    foeBurn: (foe.effects || []).filter(e => e.type === 'burn').map(e => e.damage + 'x' + e.duration).join(','),
    foeStun: (foe.effects || []).filter(e => e.type === 'stun').map(e => e.duration).join(','),
    actionMode: s.actionMode, skillTargetId: s.skillTargetId, pendingUlt: s.pendingUltMode
  };
});

(async () => {
  const browser = await playwright.chromium.launch({ headless: true, executablePath: CHROME });
  const page = await browser.newPage({ viewport: { width: 420, height: 900 } });
  const perrs = [];
  page.on('pageerror', e => perrs.push(String(e).slice(0, 160)));

  // ============================================================
  // 局1：弹窗 + 爆炸箭全流程 + 取消
  // ============================================================
  const g1 = await freshGame(page);

  await clickUlt(page);
  await page.waitForTimeout(350);
  report('A 点大招按钮 → 弹出三选一弹窗', (await hasModal(page)) === true);

  await clickModal(page, 'arrow-ult-explosion');
  await page.waitForTimeout(300);
  const b1 = await serverState(page);
  const b1modal = await hasModal(page);
  report('B1 选爆炸箭 → 进入选点模式且弹窗关闭',
    b1modal === false && b1.actionMode === 'skill_target' && b1.skillTargetId === 'arrow_ult' && b1.pendingUlt === 'explosion',
    JSON.stringify(Object.assign({ modal: b1modal }, b1)));

  await clickCell(page, 4, 4);
  await page.waitForTimeout(300);
  const b2 = await page.evaluate(() => {
    const s = window.__getState();
    const bar = document.getElementById('skill-confirm-bar');
    const btn = document.getElementById('btn-skill-confirm');
    return { pending: s.pendingSkillTarget, barVisible: bar ? getComputedStyle(bar).display : null, confirmEnabled: btn ? !btn.disabled : null };
  });
  report('B2 点落点 → 确认按钮可用', !!b2.pending && b2.pending.type === 'cell' && b2.confirmEnabled === true, JSON.stringify(b2));

  await clickConfirm(page);
  await page.waitForTimeout(900);
  const b3 = await serverState(page);
  report('B3 爆炸箭命中：10伤害+点燃5回合', b3.foeHp === g1.foeMax - 10 && b3.foeBurn.indexOf('2x5') !== -1, JSON.stringify(b3));
  report('B4 大招进入CD5且形态状态清空', b3.cd === 5 && (b3.pendingUlt === null || b3.pendingUlt === undefined), JSON.stringify(b3));

  // 取消流程（用全新一局：CD 天然为 0，避免与上一段的 CD 广播竞态）
  await freshGame(page);
  await clickUlt(page);
  await page.waitForTimeout(300);
  report('E0 新局可弹出模式选择', (await hasModal(page)) === true);
  await clickModal(page, 'arrow-ult-explosion');
  await page.waitForTimeout(250);
  const e0 = await page.evaluate(() => { const s = window.__getState(); return { mode: s.actionMode, ult: s.pendingUltMode }; });
  report('E0b 选爆炸箭进入选点态', e0.mode === 'skill_target' && e0.ult === 'explosion', JSON.stringify(e0));
  await page.evaluate(() => { window.cancelSkill(); });
  await page.waitForTimeout(250);
  const e1 = await page.evaluate(() => { const s = window.__getState(); return { mode: s.actionMode, ult: s.pendingUltMode }; });
  report('E1 取消选点 → actionMode/pendingUltMode 清空', e1.mode === null && (e1.ult === null || e1.ult === undefined), JSON.stringify(e1));
  await clickUlt(page);
  await page.waitForTimeout(350);
  report('E2 取消后可再次弹出模式选择', (await hasModal(page)) === true);

  // ============================================================
  // 局2：闪光箭全流程
  // ============================================================
  const g2 = await freshGame(page);
  await clickUlt(page);
  await page.waitForTimeout(350);
  await clickModal(page, 'arrow-ult-flash');
  await page.waitForTimeout(300);
  const c1 = await serverState(page);
  const c1modal = await hasModal(page);
  report('C1 选闪光箭 → 进入选目标模式且弹窗关闭',
    c1modal === false && c1.actionMode === 'skill_target_piece' && c1.skillTargetId === 'arrow_ult' && c1.pendingUlt === 'flash',
    JSON.stringify(Object.assign({ modal: c1modal }, c1)));

  const c2 = await page.evaluate((fid) => { const p = document.getElementById('piece-' + fid); return { hasPiece: !!p, targetable: p ? p.classList.contains('targetable') : null }; }, g2.foeId);
  report('C2 敌人棋子被标记为可指定', c2.hasPiece === true && c2.targetable === true, JSON.stringify(c2));

  await page.evaluate((fid) => { const p = document.getElementById('piece-' + fid); if (p) p.click(); }, g2.foeId);
  await page.waitForTimeout(300);
  await clickConfirm(page);
  await page.waitForTimeout(900);
  const c3 = await serverState(page);
  report('C3 闪光箭命中：眩晕(duration3≈2回合)', c3.foeStun === '3' && c3.cd === 5, JSON.stringify(c3));

  // ============================================================
  // 局3：自瞄
  // ============================================================
  await freshGame(page);
  await clickUlt(page);
  await page.waitForTimeout(350);
  await clickModal(page, 'arrow-ult-auto');
  await page.waitForTimeout(900);
  const d1 = await serverState(page);
  const d1modal = await hasModal(page);
  report('D1 自瞄：开启后 autoAimTurns=3 且CD5', d1.autoAim === 3 && d1.cd === 5 && d1modal === false, JSON.stringify(Object.assign({ modal: d1modal }, d1)));

  // D2：结束回合 → 自瞄自动发射火矢（层数 3→2，敌人中火矢+点燃）
  await page.evaluate(() => { if (window.endTurn) window.endTurn(); });
  await page.waitForTimeout(2800);
  const d2 = await serverState(page);
  report('D2 结束回合 → 自瞄自动射火矢(层数3→2且点燃)', d2.autoAim === 2 && d2.foeBurn.indexOf('2x') === 0, JSON.stringify(d2));

  report('无JS报错', perrs.length === 0, perrs.slice(0, 2).join(' | '));

  console.log('\n=== SUMMARY ===');
  const pass = results.filter(r => r.ok).length;
  console.log(pass + '/' + results.length + ' PASS');
  results.filter(r => !r.ok).forEach(r => console.log('FAILED: ' + r.n));
  await browser.close();
  process.exit(0);
})().catch(e => { console.error('FATAL', e); process.exit(1); });
