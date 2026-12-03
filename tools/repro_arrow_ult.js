/** 李蝶4号 大招UI流复现：点大招按钮→弹窗→选爆炸箭/闪光箭 是否进入选点/选目标模式 */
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

const say = (n, ok, d) => console.log((ok ? 'PASS' : 'FAIL') + ' | ' + n + (d ? ' | ' + d : ''));

(async () => {
  const browser = await playwright.chromium.launch({ headless: true, executablePath: CHROME });
  const page = await browser.newPage({ viewport: { width: 420, height: 900 } });
  page.on('pageerror', e => console.log('PAGE_ERROR:', String(e).slice(0, 200)));
  await page.goto('http://127.0.0.1:8899/index.html?v=22', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1800);
  await page.evaluate(() => {
    let owned = []; try { owned = JSON.parse(localStorage.getItem('mc_characters') || '[]'); } catch (e) {}
    if (!owned.includes('lidie4')) owned.push('lidie4');
    localStorage.setItem('mc_characters', JSON.stringify(owned));
  });
  await page.goto('http://127.0.0.1:8899/index.html?v=22', { waitUntil: 'domcontentloaded' });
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
  // 关闭"对手信息"弹窗（会拦截点击）
  await page.evaluate(() => {
    const om = document.getElementById('opponent-modal');
    if (om) { om.style.display = 'none'; om.classList.remove('active'); om.remove(); }
    document.querySelectorAll('.modal-overlay-v2').forEach(el => { if (el.id !== 'arrow-ult-modal') el.style.display = 'none'; });
  });
  await page.waitForTimeout(300);

  const pre = await page.evaluate(() => {
    const s = window.__getState();
    const ultBtn = document.querySelector('.skill-btn.ultimate');
    return {
      isMyTurn: s.game && s.game.currentPlayerId === s.game.myId,
      hasUltBtn: !!ultBtn,
      ultName: ultBtn ? ultBtn.textContent.trim() : null,
      cd: (s.game.players.find(p => p.id === s.game.myId) || {}).skillCooldowns
    };
  });
  console.log('PRE:', JSON.stringify(pre));

  // ---- 1. 点击大招按钮 → 应弹出模式选择框 ----
  await page.evaluate(() => { const b=document.querySelector('.skill-btn.ultimate'); if(b) b.click(); });
  await page.waitForTimeout(400);
  const step1 = await page.evaluate(() => ({
    modal: !!document.getElementById('arrow-ult-modal'),
    actionMode: window.__getState().actionMode,
    pending: window.__getState().pendingUltMode
  }));
  say('点大招按钮 → 弹出三选一弹窗', step1.modal === true, JSON.stringify(step1));

  // ---- 2. 点「爆炸箭」→ 应进入选点模式（skill_target）而不是再次弹窗 ----
  await page.evaluate(() => { const b=document.getElementById('arrow-ult-explosion'); if(b) b.click(); });
  await page.waitForTimeout(400);
  const step2 = await page.evaluate(() => {
    const s = window.__getState();
    return {
      modalStillOpen: !!document.getElementById('arrow-ult-modal'),
      actionMode: s.actionMode,
      skillTargetId: s.skillTargetId,
      pendingUltMode: s.pendingUltMode
    };
  });
  say('选爆炸箭 → 进入选点模式(skill_target/arrow_ult)', step2.actionMode === 'skill_target' && step2.skillTargetId === 'arrow_ult' && step2.pendingUltMode === 'explosion', JSON.stringify(step2));
  say('选爆炸箭 → 弹窗已关闭(不再重复弹出)', step2.modalStillOpen === false, 'modalStillOpen=' + step2.modalStillOpen);

  // ---- 3. 闪光箭同样 ----
  await page.evaluate(() => { window.cancelSkill(); });
  await page.waitForTimeout(300);
  await page.evaluate(() => { const b=document.querySelector('.skill-btn.ultimate'); if(b) b.click(); });
  await page.waitForTimeout(400);
  await page.evaluate(() => { const b=document.getElementById('arrow-ult-flash'); if(b) b.click(); });
  await page.waitForTimeout(400);
  const step3 = await page.evaluate(() => {
    const s = window.__getState();
    return {
      modalStillOpen: !!document.getElementById('arrow-ult-modal'),
      actionMode: s.actionMode,
      skillTargetId: s.skillTargetId,
      pendingUltMode: s.pendingUltMode
    };
  });
  say('选闪光箭 → 进入选目标模式(skill_target_piece)', step3.actionMode === 'skill_target_piece' && step3.skillTargetId === 'arrow_ult' && step3.pendingUltMode === 'flash', JSON.stringify(step3));
  say('选闪光箭 → 弹窗已关闭', step3.modalStillOpen === false, 'modalStillOpen=' + step3.modalStillOpen);

  // ---- 4. 取消后 pendingUltMode 应清空，且再点大招能重新弹窗 ----
  await page.evaluate(() => { window.cancelSkill(); });
  await page.waitForTimeout(250);
  await page.evaluate(() => { const b=document.querySelector('.skill-btn.ultimate'); if(b) b.click(); });
  await page.waitForTimeout(400);
  const step4 = await page.evaluate(() => {
    const s = window.__getState();
    return { modal: !!document.getElementById('arrow-ult-modal'), pending: s.pendingUltMode };
  });
  say('取消后再点大招 → 可重新弹窗', step4.modal === true && (step4.pending === null || step4.pending === undefined), JSON.stringify(step4));

  await browser.close();
  process.exit(0);
})().catch(e => { console.error('FATAL', e); process.exit(1); });
