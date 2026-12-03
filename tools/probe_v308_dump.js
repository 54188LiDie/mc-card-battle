// v30.8 调试探针：welcome后客户端localStorage全量dump + State.playerName
const pw = require('C:/Users/admin/.workbuddy/binaries/node/workspace/node_modules/playwright-core');
const CHROME = 'C:/Users/admin/.agent-browser/browsers/chrome-154.0.8037.57/chrome.exe';
const PORT = process.argv[2] || '3461';
(async () => {
  const browser = await pw.chromium.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox', '--disable-gpu'] });
  const page = await (await browser.newContext({ viewport: { width: 480, height: 820 } })).newPage();
  const wsMsgs = [];
  page.on('websocket', w => {
    w.on('framereceived', f => { try { const d = JSON.parse(f.payload); if (['welcome', 'name_set'].includes(d.type)) wsMsgs.push(d.type + ':' + JSON.stringify(d.data).slice(0, 150)); } catch (e) {} });
  });
  await page.goto('http://127.0.0.1:' + PORT + '/index.html?ws=127.0.0.1:' + PORT, { waitUntil: 'load' });
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem('mc_characters', JSON.stringify(['steve']));
    localStorage.setItem('mc_nickname', '调试玩家');
  });
  await page.reload({ waitUntil: 'load' });
  await page.waitForTimeout(2500);
  const dump = await page.evaluate(() => {
    const o = {};
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); o[k] = String(localStorage.getItem(k)).slice(0, 60); }
    return o;
  });
  console.log('localStorage:', JSON.stringify(dump, null, 1));
  console.log('ws msgs:', wsMsgs.join(' || ') || '(none captured)');
  await browser.close();
})().catch(e => { console.error('FATAL', e.message); process.exit(2); });
