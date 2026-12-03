// v30.4 headless 复现：真人对战匹配等待 → 取消匹配是否能退出 + 立即开始按钮
// 运行前置：python -m http.server 8899 --bind 127.0.0.1 (cwd = mobile-app/www)
const pw = require('C:/Users/admin/.workbuddy/binaries/node/workspace/node_modules/playwright-core');

const CHROME = 'C:/Users/admin/.agent-browser/browsers/chrome-154.0.8037.57/chrome.exe';
const BASE = 'http://127.0.0.1:8899/index.html';
const results = [];
function report(name, pass, detail) {
  results.push({ name, pass, detail });
  console.log((pass ? 'PASS' : 'FAIL') + ' | ' + name + (detail ? ' | ' + detail : ''));
}

(async () => {
  const browser = await pw.chromium.launch({
    executablePath: CHROME,
    headless: true,
    args: ['--no-sandbox', '--disable-gpu', '--window-size=430,932']
  });
  const ctx = await browser.newContext({ viewport: { width: 430, height: 932 } });
  const page = await ctx.newPage();
  const pageErrors = [];
  page.on('pageerror', e => pageErrors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') console.log('[console.error]', m.text().slice(0, 200)); });

  await page.goto(BASE, { waitUntil: 'load', timeout: 15000 });
  await page.evaluate(() => {
    localStorage.setItem('mc_characters', JSON.stringify(['steve', 'alex', 'golem_golden', 'evoker', 'piglin_priest', 'blood_abyss', 'a_camp', 'wither', 'entity303']));
  });
  await page.reload({ waitUntil: 'load' });
  await page.waitForTimeout(1800);

  const activeScreen = () => page.evaluate(() => {
    const el = document.querySelector('.screen.active');
    return el ? el.id : '(none)';
  });

  // ===== 流程：主菜单 → 1v1 → 随机地图 → 史蒂夫 → 确认 → 真人对战 =====
  try {
    await page.evaluate(() => { window.showModeSelect(); });
    await page.waitForTimeout(350);
    await page.evaluate(() => { window.selectMode('1v1', null); });
    await page.waitForTimeout(350);
    await page.evaluate(() => { window.selectMap('random', null); });
    await page.waitForTimeout(350);
    await page.click('.character-card[data-char-id="steve"]');
    await page.waitForTimeout(300);
    await page.evaluate(() => { window.confirmCharacter(); });
    await page.waitForTimeout(250);
    // 对手弹窗：第一个按钮 = 真人对战
    await page.click('#opponent-modal .primary-btn');
    await page.waitForTimeout(600);
    const scr = await activeScreen();
    report('进入匹配等待界面', scr === 'matching', 'screen=' + scr);
    const statusText = await page.$eval('#match-status', el => el.textContent).catch(() => '');
    console.log('[match-status]', statusText);
    const hasForceBtn = await page.$('#btn-force-start');
    report('立即开始按钮存在(修复后)', !!hasForceBtn, hasForceBtn ? '' : '未找到#btn-force-start');

    // ===== 复现：点击取消匹配 =====
    const cancelBtn = await page.$('#matching .mc-btn-red');
    if (!cancelBtn) throw new Error('未找到取消匹配按钮');
    await cancelBtn.click();
    await page.waitForTimeout(800);
    const scr2 = await activeScreen();
    report('取消匹配可退出', scr2 === 'mode-select', '点击取消后 screen=' + scr2);

    // ===== 边界：取消后重新进入匹配，应能再次进入并再次取消 =====
    await page.evaluate(() => { window.showModeSelect(); });
    await page.waitForTimeout(300);
    await page.evaluate(() => { window.selectMode('1v1', null); });
    await page.waitForTimeout(300);
    await page.evaluate(() => { window.selectMap('random', null); });
    await page.waitForTimeout(300);
    await page.click('.character-card[data-char-id="alex"]');
    await page.waitForTimeout(250);
    await page.evaluate(() => { window.confirmCharacter(); });
    await page.waitForTimeout(250);
    await page.click('#opponent-modal .primary-btn');
    await page.waitForTimeout(600);
    const scr3 = await activeScreen();
    report('取消后可重新匹配', scr3 === 'matching', 'screen=' + scr3);
    await page.click('#matching .mc-btn-red');
    await page.waitForTimeout(700);
    const scr4 = await activeScreen();
    report('二次取消仍可退出', scr4 === 'mode-select', 'screen=' + scr4);

    // ===== 边界：村庄模式 + 真人对战（服务端无 village 匹配队列）=====
    await page.evaluate(() => { window.showModeSelect(); });
    await page.waitForTimeout(300);
    await page.evaluate(() => { window.selectMode('village', null); });
    await page.waitForTimeout(300);
    await page.evaluate(() => { window.selectVillageSide('attack', null); });
    await page.waitForTimeout(300);
    await page.evaluate(() => { window.selectMap('random', null); });
    await page.waitForTimeout(300);
    await page.click('.character-card[data-char-id="steve"]');
    await page.waitForTimeout(250);
    await page.evaluate(() => { window.confirmCharacter(); });
    await page.waitForTimeout(350);
    // v30.4修复后：村庄模式对手弹窗只有AI对战按钮，不会进入卡死路径
    const modalBtns = await page.evaluate(() => {
      const m = document.getElementById('opponent-modal');
      if (!m) return [];
      return Array.from(m.querySelectorAll('button')).map(b => b.textContent.trim().slice(0, 6));
    });
    report('村庄+真人: 弹窗无真人对战按钮(防卡死)', modalBtns.length === 2 && !modalBtns.some(t => t.includes('真人')),
      'buttons=' + JSON.stringify(modalBtns));
    modalBtns.length === 2; // 弹窗留着不影响下一节（下节重新reload）

    // ===== 修复验证：立即开始（AI补齐）=====（刷新页面获得干净状态）
    await page.reload({ waitUntil: 'load' });
    await page.waitForTimeout(1600);
    await page.evaluate(() => { window.showModeSelect(); });
    await page.waitForTimeout(300);
    await page.evaluate(() => { window.selectMode('1v1', null); });
    await page.waitForTimeout(300);
    await page.evaluate(() => { window.selectMap('random', null); });
    await page.waitForTimeout(300);
    await page.click('.character-card[data-char-id="alex"]');
    await page.waitForTimeout(250);
    await page.evaluate(() => { window.confirmCharacter(); });
    await page.waitForTimeout(250);
    await page.click('#opponent-modal .primary-btn');
    await page.waitForTimeout(600);
    const inMatch = await activeScreen();
    if (inMatch !== 'matching') throw new Error('未进入匹配界面: ' + inMatch);
    const forceBtn = await page.$('#btn-force-start');
    report('立即开始按钮存在', !!forceBtn, forceBtn ? '' : '未找到#btn-force-start');
    await forceBtn.click();
    // 等待 game_start：技能栏出现或进入game-screen
    await page.waitForSelector('#skills-bar .skill-btn, #ult-slot .skill-btn', { timeout: 15000 });
    const gameScreen = await activeScreen();
    report('立即开始→AI补齐开局', gameScreen === 'game-screen', 'screen=' + gameScreen);
  } catch (e) {
    report('匹配等待流程', false, e.message);
  }

  // ===== 汇总 =====
  const fails = results.filter(r => !r.pass);
  console.log('===== 结果: ' + (results.length - fails.length) + '/' + results.length + ' PASS =====');
  if (pageErrors.length) console.log('PAGE ERRORS: ' + pageErrors.slice(0, 5).join(' || '));
  await browser.close();
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.error('SCRIPT ERROR:', e); process.exit(2); });
