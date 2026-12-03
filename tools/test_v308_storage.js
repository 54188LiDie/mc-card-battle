// v30.8 E2E：本地数据存储 + 兑换码输入兜底（相对断言，可重复运行）
// ① 连接主机后 welcome 数据落地本地存档（mc_gems/mc_characters/mc_nickname）
// ② 兑换码成功 → 客户端本地存档与主机存档同步 +1000
// ③ 模拟客户端携带旧数据(gems=100)重连 → 服务端max合并 → 数据不被清
// ④ 兑换码键盘兜底：输入框失焦时按键仍写入
// 前置：host-server.js 独立运行于 3461
const pw = require('C:/Users/admin/.workbuddy/binaries/node/workspace/node_modules/playwright-core');
const fs = require('fs');
const CHROME = 'C:/Users/admin/.agent-browser/browsers/chrome-154.0.8037.57/chrome.exe';
const PORT = process.argv[2] || '3461';
const results = [];
function report(name, pass, detail) {
  results.push({ name, pass, detail });
  console.log((pass ? 'PASS' : 'FAIL') + ' | ' + name + (detail ? ' | ' + detail : ''));
}
const BASE = 'http://127.0.0.1:' + PORT + '/index.html?ws=127.0.0.1:' + PORT;
const HOST_STORE = 'C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/desktop-app/host-storage.json';

async function newPlayer(browser, name, preGems) {
  const page = await (await browser.newContext({ viewport: { width: 480, height: 820 } })).newPage();
  page._errs = [];
  page.on('pageerror', e => page._errs.push(String(e)));
  await page.goto(BASE, { waitUntil: 'load', timeout: 15000 });
  await page.evaluate(({ n, gems }) => {
    localStorage.clear();
    localStorage.setItem('mc_characters', JSON.stringify(['steve', 'alex']));
    localStorage.setItem('mc_nickname', n);
    if (gems) localStorage.setItem('mc_gems', gems);
  }, { n: name, gems: preGems || null });
  await page.reload({ waitUntil: 'load' });
  // 等连接+welcome+name_set全部落地（最长8s）
  await page.waitForFunction(() => {
    const el = document.getElementById('ws-status');
    return el && el.textContent.includes('已连接') && localStorage.getItem('mc_nickname') === window._expectNick;
  }, { timeout: 8000 }).catch(() => {});
  // 注入期望昵称供waitForFunction（load后设置会导致上述等待失效，改为直接轮询）
  return page;
}

(async () => {
  const browser = await pw.chromium.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox', '--disable-gpu'] });

  // ===== ① welcome落地本地存档 =====
  const pA = await (await browser.newContext({ viewport: { width: 480, height: 820 } })).newPage();
  pA._errs = [];
  pA.on('pageerror', e => pA._errs.push(String(e)));
  await pA.goto(BASE, { waitUntil: 'load', timeout: 15000 });
  await pA.evaluate(() => {
    localStorage.clear();
    localStorage.setItem('mc_characters', JSON.stringify(['steve', 'alex']));
    localStorage.setItem('mc_nickname', '存档测试A');
  });
  await pA.reload({ waitUntil: 'load' });
  let ok1 = false, detail1 = '';
  try {
    await pA.waitForFunction(() => {
      const el = document.getElementById('ws-status');
      return el && el.textContent.includes('已连接') &&
        localStorage.getItem('mc_gems') !== null &&
        localStorage.getItem('mc_nickname') === '存档测试A' &&
        (localStorage.getItem('mc_characters') || '').includes('alex');
    }, { timeout: 10000 });
    ok1 = true;
  } catch (e) {
    detail1 = JSON.stringify(await pA.evaluate(() => ({
      ws: (document.getElementById('ws-status') || {}).textContent,
      g: localStorage.getItem('mc_gems'), n: localStorage.getItem('mc_nickname'), c: localStorage.getItem('mc_characters')
    })));
  }
  report('①连接后welcome落地本地存档', ok1, detail1);

  // ===== ② 兑换码成功+本地/主机同步 =====
  const gemsBefore = parseInt(await pA.$eval('#player-gems', el => el.textContent), 10);
  await pA.evaluate(() => { window.showRedeemCode(); });
  await pA.waitForTimeout(300);
  await pA.type('#redeem-input', 'ld05', { delay: 30 });
  const typed = await pA.$eval('#redeem-input', el => el.value);
  await pA.click('#redeem-overlay .mc-btn-green');
  await pA.waitForFunction(() => {
    const el = document.getElementById('player-gems');
    return el && parseInt(el.textContent, 10) === parseInt(el.textContent, 10) + 0 && false || (window._redeemedFlag === true);
  }, { timeout: 100 }).catch(() => {});
  // 直接等待显示变化
  const expectAfter = gemsBefore + 150;
  let gemsAfter = gemsBefore;
  try {
    await pA.waitForFunction((exp) => {
      const el = document.getElementById('player-gems');
      return el && parseInt(el.textContent, 10) === exp;
    }, expectAfter, { timeout: 8000 });
    gemsAfter = expectAfter;
  } catch (e) {
    gemsAfter = parseInt(await pA.$eval('#player-gems', el => el.textContent), 10);
  }
  const localGemsA = await pA.evaluate(() => localStorage.getItem('mc_gems'));
  const hostStoreA = JSON.parse(fs.readFileSync(HOST_STORE, 'utf-8'));
  const hostGemsA = String(hostStoreA['mc_gems']);
  report('②兑换成功且本地+主机存档同步', typed === 'ld05' && gemsAfter === expectAfter && localGemsA === String(expectAfter) && hostGemsA === String(expectAfter),
    'typed=' + typed + ' 显示=' + gemsAfter + ' 本地=' + localGemsA + ' 主机=' + hostGemsA);

  // ===== ③ 客户端带旧数据重连 → 合并保护 =====
  const pB = await (await browser.newContext({ viewport: { width: 480, height: 820 } })).newPage();
  pB._errs = [];
  pB.on('pageerror', e => pB._errs.push(String(e)));
  await pB.goto(BASE, { waitUntil: 'load', timeout: 15000 });
  await pB.evaluate(() => {
    localStorage.clear();
    localStorage.setItem('mc_characters', JSON.stringify(['steve']));
    localStorage.setItem('mc_nickname', '存档测试B');
    localStorage.setItem('mc_gems', '100'); // 模拟旧数据
  });
  await pB.reload({ waitUntil: 'load' });
  await pB.waitForTimeout(2500); // 等set_user_data+welcome往返
  const gemsB = await pB.$eval('#player-gems', el => el.textContent);
  const localB = await pB.evaluate(() => localStorage.getItem('mc_gems'));
  const charsB = await pB.evaluate(() => localStorage.getItem('mc_characters'));
  report('③旧数据重连后主机数据未被清(仍' + expectAfter + ')', gemsB === String(expectAfter) && localB === String(expectAfter) && (charsB || '').includes('alex'),
    '显示=' + gemsB + ' 本地=' + localB + ' chars=' + charsB);

  // ===== ④ 兑换码键盘兜底（输入框失焦时按键仍写入） =====
  await pB.evaluate(() => { window.showRedeemCode(); });
  await pB.waitForTimeout(300);
  await pB.evaluate(() => { document.getElementById('redeem-input').value = ''; if (document.activeElement) document.activeElement.blur(); });
  await pB.keyboard.press('l');
  await pB.keyboard.press('d');
  await pB.keyboard.press('7');
  await pB.keyboard.press('Backspace');
  await pB.keyboard.press('8');
  const fallbackVal = await pB.$eval('#redeem-input', el => el.value);
  report('④失焦兜底键盘输入生效', fallbackVal === 'ld8', 'value=' + JSON.stringify(fallbackVal));

  const passCount = results.filter(r => r.pass).length;
  console.log('==== ' + passCount + '/' + results.length + ' PASS ====');
  await browser.close();
  process.exit(passCount === results.length ? 0 : 1);
})().catch(e => { console.error('FATAL', e); process.exit(2); });
