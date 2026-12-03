// 快速探针：selectMode('1v1') 后页面状态
const pw = require('C:/Users/admin/.workbuddy/binaries/node/workspace/node_modules/playwright-core');
const CHROME = 'C:/Users/admin/.agent-browser/browsers/chrome-154.0.8037.57/chrome.exe';

(async () => {
  const browser = await pw.chromium.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox', '--disable-gpu'] });
  const page = await (await browser.newContext({ viewport: { width: 430, height: 932 } })).newPage();
  page.on('pageerror', e => console.log('PAGEERROR:', String(e).slice(0, 200)));
  page.on('console', m => { if (m.type() === 'error') console.log('CONSOLE-ERR:', m.text().slice(0, 200)); });
  await page.goto('http://127.0.0.1:8899/index.html', { waitUntil: 'load', timeout: 15000 });
  await page.evaluate(() => {
    localStorage.setItem('mc_characters', JSON.stringify(['steve', 'alex', 'golem_golden', 'evoker', 'piglin_priest', 'blood_abyss', 'a_camp', 'wither', 'entity303']));
  });
  await page.reload({ waitUntil: 'load' });
  await page.waitForTimeout(2500);
  const s1 = await page.evaluate(() => ({
    hasState: typeof State !== 'undefined',
    isLocal: State && State._isLocalServer,
    hasRemote: State && !!State._remoteServer,
    menuVisible: !!document.querySelector('#main-menu') && getComputedStyle(document.querySelector('#main-menu')).display !== 'none',
    owned: State ? State.ownedCharacters : null,
    chars: Array.from(document.querySelectorAll('.character-card')).map(e => e.getAttribute('data-char-id')).slice(0, 12)
  }));
  console.log('before selectMode:', JSON.stringify(s1));
  const r = await page.evaluate(() => { try { window.selectMode('1v1', null); return 'ok'; } catch (e) { return 'ERR ' + e.message; } });
  await page.waitForTimeout(600);
  const s2 = await page.evaluate(() => ({
    mode: State.selectedMode,
    cards: Array.from(document.querySelectorAll('.character-card')).map(e => e.getAttribute('data-char-id')).slice(0, 12),
    charSelectVisible: !!document.getElementById('character-select') && getComputedStyle(document.getElementById('character-select')).display !== 'none'
  }));
  console.log('selectMode:', r, JSON.stringify(s2));
  await browser.close();
})().catch(e => { console.error('FATAL', e); process.exit(1); });
