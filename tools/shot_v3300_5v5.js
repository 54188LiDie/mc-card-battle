/**
 * v33.00 5v5 前端验证 + 截图：模式卡片 / AI队友选择弹窗 / 全队站位面板
 * 用法: node tools/shot_v3300_5v5.js
 */
const fs = require('fs');
let playwright;
try { playwright = require('playwright-core'); }
catch (e) { playwright = require('C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/node_modules/playwright-core'); }
const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe'].find(p => fs.existsSync(p));
const OUT = 'C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/_shots';

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await playwright.chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
  const ctx = await browser.newContext({ viewport: { width: 900, height: 720 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto('http://127.0.0.1:8899/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1000);
  await page.evaluate(() => { const sp = document.querySelector('.splash-overlay'); if (sp) sp.style.display = 'none'; });

  /* 1) 展示模式选择页，确认 5v5 卡片存在 */
  await page.evaluate(() => { try { window.showScreen && window.showScreen('mode-select'); } catch (e) {} });
  await page.waitForTimeout(300);
  const card = await page.evaluate(() => {
    const c = document.querySelector('.select-card[data-mode="5v5"]');
    return c ? { text: c.textContent.replace(/\s+/g, ' ').trim(), visible: c.offsetParent !== null } : null;
  });
  console.log('MODE_CARD:', JSON.stringify(card));
  await page.screenshot({ path: OUT + '/v3300_5v5_mode_card.png' });

  /* 2) 设置 State + 选角色，触发确认 -> 5v5 队伍弹窗 */
  const teamModal = await page.evaluate(() => {
    const g = window.__game || {};
    g.selectedMode = '5v5';
    g.selectedCharacter = { id: 'steve', name: '史蒂夫', icon: '⚔️', image: 'images/steve.png', attack: 3, hp: 45, maxHp: 45 };
    try { window.confirmCharacter(); } catch (e) { return { error: String(e) }; }
    const m = document.getElementById('team5v5-modal');
    if (!m) return { error: 'no modal' };
    const cards = m.querySelectorAll('.boss-team-card');
    return {
      title: m.querySelector('.modal-title-v2') && m.querySelector('.modal-title-v2').textContent,
      candidateCount: cards.length,
      countText: m.querySelector('#team5v5-count') && m.querySelector('#team5v5-count').textContent,
      hasStart: !!m.querySelector('#team5v5-start'),
      hasDeploy: !!m.querySelector('#team5v5-deploy')
    };
  });
  console.log('TEAM_MODAL:', JSON.stringify(teamModal));
  await page.waitForTimeout(250);
  await page.screenshot({ path: OUT + '/v3300_5v5_team_modal.png' });

  /* 3) 选4个队友，验证计数 */
  const picked = await page.evaluate(() => {
    const m = document.getElementById('team5v5-modal');
    const cards = Array.from(m.querySelectorAll('.boss-team-card')).slice(0, 4);
    cards.forEach(c => c.click());
    return {
      countText: m.querySelector('#team5v5-count').textContent,
      pickedCards: m.querySelectorAll('.boss-team-card.picked').length
    };
  });
  console.log('PICKED:', JSON.stringify(picked));

  /* 4) 点设置站位 -> 部署面板（5人） */
  await page.evaluate(() => { document.getElementById('team5v5-deploy').click(); });
  await page.waitForTimeout(300);
  const deploy = await page.evaluate(() => {
    const g = window.__game || {};
    const bar = document.getElementById('deploy-member-bar');
    return {
      teamCount: g.deployTeamCount,
      memberBtns: bar ? bar.querySelectorAll('.deploy-member-btn').length : 0,
      modalVisible: (() => { const d = document.getElementById('deploy-modal'); return d && d.style.display !== 'none'; })()
    };
  });
  console.log('DEPLOY:', JSON.stringify(deploy));
  await page.screenshot({ path: OUT + '/v3300_5v5_deploy.png' });

  console.log('PAGE_ERRORS:', JSON.stringify(errors));
  await browser.close();
  const ok = card && card.visible && card.text.includes('5v5') &&
    teamModal && teamModal.candidateCount > 4 && teamModal.hasStart && teamModal.hasDeploy &&
    picked.pickedCards === 4 && picked.countText.includes('4/4') &&
    deploy.teamCount === 5 && deploy.memberBtns === 5 && errors.length === 0;
  console.log(ok ? 'RESULT: ALL OK' : 'RESULT: CHECK ABOVE');
  process.exit(ok ? 0 : 1);
})().catch(e => { console.error('FATAL', e); process.exit(2); });
