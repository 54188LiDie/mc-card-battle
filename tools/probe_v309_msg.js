// 探针：记录消息类型与 skill_used 原始结构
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
  await page.waitForTimeout(400);
  await page.evaluate(() => { window.selectMap('random', null); });
  await page.waitForTimeout(400);
  await page.click('.character-card[data-char-id="wither"]');
  await page.waitForTimeout(300);
  await page.evaluate(() => { window.confirmCharacter(); });
  await page.waitForTimeout(250);
  await page.evaluate(() => {
    window.__types = {};
    window.__skillRaw = [];
    window.__logs = [];
    const _orig = JSON.parse;
    JSON.parse = function (s, r) {
      const m = _orig.call(JSON, s, r);
      try {
        if (m && typeof m === 'object' && m.type) {
          window.__types[m.type] = (window.__types[m.type] || 0) + 1;
          if (m.type === 'game_update') {
            if (m.data && m.data.event === 'skill_used') {
              window.__skillRaw.push(JSON.stringify({ pid: m.data.playerId, sid: m.data.skillId, keys: Object.keys(m.data).slice(0, 20) }));
            }
            if (m.data && Array.isArray(m.data.log) && m.data.log.length) {
              window.__logs.push(m.data.log[m.data.log.length - 1].message);
            }
          }
        }
      } catch (e) { window.__spyErr = String(e); }
      return m;
    };
  });
  await page.evaluate(() => { window.startGame(true); });
  await page.waitForSelector('#skills-bar .skill-btn', { timeout: 15000 });
  await page.evaluate(() => {
    window.__endTimer = setInterval(() => { try { window.endTurn(); } catch (e) {} }, 2500);
  });
  await page.waitForTimeout(70000);
  await page.evaluate(() => clearInterval(window.__endTimer));
  const out = await page.evaluate(() => ({
    types: window.__types,
    skillRaw: window.__skillRaw.slice(0, 10),
    logs: window.__logs.slice(-25),
    spyErr: window.__spyErr || null
  }));
  console.log('TYPES:', JSON.stringify(out.types));
  console.log('SKILL_RAW:', out.skillRaw.join('\n') || '(none)');
  console.log('SPY_ERR:', out.spyErr);
  console.log('--- LOGS ---');
  out.logs.forEach(l => console.log('  ' + l));
  await browser.close();
})().catch(e => { console.error('FATAL', e); process.exit(1); });
