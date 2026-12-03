// 探针：dump 战斗日志全文
const pw = require('C:/Users/admin/.workbuddy/binaries/node/workspace/node_modules/playwright-core');
const CHROME = 'C:/Users/admin/.agent-browser/browsers/chrome-154.0.8037.57/chrome.exe';

(async () => {
  const browser = await pw.chromium.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox', '--disable-gpu'] });
  const page = await (await browser.newContext({ viewport: { width: 430, height: 932 } })).newPage();
  await page.goto('http://127.0.0.1:8899/index.html', { waitUntil: 'load', timeout: 15000 });
  await page.evaluate(() => {
    localStorage.setItem('mc_characters', JSON.stringify(['steve', 'alex', 'golem_golden', 'evoker', 'piglin_priest', 'blood_abyss', 'a_camp', 'wither', 'entity303']));
  });
  await page.reload({ waitUntil: 'load' });
  await page.waitForTimeout(2500);
  await page.evaluate(() => { window.selectMode('1v1', null); });
  await page.waitForTimeout(450);
  await page.evaluate(() => { window.selectMap('random', null); });
  await page.waitForTimeout(450);
  await page.click('.character-card[data-char-id="wither"]');
  await page.waitForTimeout(300);
  await page.evaluate(() => { window.confirmCharacter(); });
  await page.waitForTimeout(250);
  await page.evaluate(() => { window.startGame(true); });
  await page.waitForSelector('#skills-bar .skill-btn', { timeout: 15000 });
  await page.evaluate(() => {
    setInterval(() => { try { window.endTurn(); } catch (e) {} }, 3000);
  });
  await page.waitForTimeout(60000);
  const log = await page.evaluate(() => document.getElementById('battle-log') ? document.getElementById('battle-log').innerText : '(no log)');
  console.log('===== BATTLE LOG =====');
  console.log(log);
  await browser.close();
})().catch(e => { console.error('FATAL', e); process.exit(1); });
