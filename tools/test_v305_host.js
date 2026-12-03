// v30.5 headless E2E：手机+电脑双端经真实主机匹配 → 1v1真人开局
// 前置：host-server.js 独立运行于 3457；http.server 8899 服务 www
const pw = require('C:/Users/admin/.workbuddy/binaries/node/workspace/node_modules/playwright-core');

const CHROME = 'C:/Users/admin/.agent-browser/browsers/chrome-154.0.8037.57/chrome.exe';
const PORT = process.argv[2] || '3457';
const BASE = 'http://127.0.0.1:8899/index.html?ws=127.0.0.1:' + PORT; // ?ws= 走真实主机
const results = [];
function report(name, pass, detail) {
  results.push({ name, pass, detail });
  console.log((pass ? 'PASS' : 'FAIL') + ' | ' + name + (detail ? ' | ' + detail : ''));
}

async function newPlayer(browser, name) {
  const page = await (await browser.newContext({ viewport: { width: 430, height: 932 } })).newPage();
  page._errs = [];
  page.on('pageerror', e => page._errs.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') page._errs.push('[console]' + m.text().slice(0, 120)); });
  await page.goto(BASE, { waitUntil: 'load', timeout: 15000 });
  await page.evaluate((n) => {
    localStorage.setItem('mc_characters', JSON.stringify(['steve', 'alex', 'golem_golden', 'evoker', 'piglin_priest', 'blood_abyss', 'a_camp', 'wither', 'entity303']));
    localStorage.setItem('mc_nickname', n);
  }, name);
  await page.reload({ waitUntil: 'load' });
  await page.waitForTimeout(2000); // 等真实WS握手 + welcome
  return page;
}

async function gotoMatchmaking(page, charId) {
  await page.evaluate(() => { window.showModeSelect(); });
  await page.waitForTimeout(300);
  await page.evaluate(() => { window.selectMode('1v1', null); });
  await page.waitForTimeout(300);
  await page.evaluate(() => { window.selectMap('random', null); });
  await page.waitForTimeout(300);
  await page.click(`.character-card[data-char-id="${charId}"]`);
  await page.waitForTimeout(250);
  await page.evaluate(() => { window.confirmCharacter(); });
  try {
    await page.waitForSelector('#opponent-modal', { timeout: 5000 });
  } catch (e) {
    const scr = await activeScreen(page);
    throw new Error('对手弹窗未出现 screen=' + scr + ' errs=' + page._errs.slice(0, 3).join(';'));
  }
  await page.waitForTimeout(250);
  await page.click('#opponent-modal .primary-btn'); // 真人对战
  await page.waitForTimeout(700);
}

(async () => {
  const browser = await pw.chromium.launch({
    executablePath: CHROME, headless: true, args: ['--no-sandbox', '--disable-gpu']
  });

  // ===== 玩家A（模拟电脑端） =====
  const pA = await newPlayer(browser, '主机玩家A');
  const wsA = await pA.$eval('#ws-status', el => el.textContent).catch(() => '(no el)');
  report('玩家A连接主机', wsA.includes('已连接'), 'ws-status=' + wsA + ' errs=' + pA._errs.slice(0, 2).join(';'));
  const nameA = await pA.evaluate(() => document.getElementById('player-name-display').textContent);
  report('玩家A昵称来自主机昵称', nameA === '主机玩家A', '显示=' + nameA);

  // ===== 玩家A进入匹配等待 =====
  await gotoMatchmaking(pA, 'steve');
  const scrA = await activeScreen(pA);
  report('玩家A进入匹配等待', scrA === 'matching', 'screen=' + scrA);
  const statusA = await pA.$eval('#match-status', el => el.textContent).catch(() => '');
  report('A等待状态1/2', statusA.includes('1/2'), 'status=' + statusA);

  // ===== 玩家B（模拟手机端）加入匹配 → 应立即双方匹配成功 =====
  const pB = await newPlayer(browser, '手机玩家B');
  const wsB = await pB.$eval('#ws-status', el => el.textContent).catch(() => '(no el)');
  report('玩家B连接主机', wsB.includes('已连接'), 'ws-status=' + wsB);
  await gotoMatchmaking(pB, 'alex');
  await page_waitGame(pB, 'B');
  await page_waitGame(pA, 'A');

  // ===== 双方棋盘角色校验 =====
  const bSkills = await pB.$$eval('#skills-bar .skill-name', els => els.map(e => e.textContent)).catch(() => []);
  report('B使用自己的角色(alex三叉戟)', bSkills.some(n => n.includes('三叉戟')), 'skills=' + bSkills.slice(0, 4).join(','));
  const aPieces = await pA.evaluate(() => document.querySelectorAll('#pieces-layer .piece').length);
  report('A棋盘上有双方棋子', aPieces >= 2, 'pieces=' + aPieces);

  // ===== 汇总 =====
  const fails = results.filter(r => !r.pass);
  console.log('===== 结果: ' + (results.length - fails.length) + '/' + results.length + ' PASS =====');
  for (const p of [pA, pB]) if (p._errs.length) console.log('PAGE ERRORS(' + p._errs.length + '): ' + p._errs.slice(0, 3).join(' || '));
  await browser.close();
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.error('SCRIPT ERROR:', e); process.exit(2); });

function activeScreen(page) {
  return page.evaluate(() => { const el = document.querySelector('.screen.active'); return el ? el.id : '(none)'; });
}
async function page_waitGame(page, tag) {
  try {
    await page.waitForSelector('#skills-bar .skill-btn, #ult-slot .skill-btn', { timeout: 20000 });
    const s = await activeScreen(page);
    report('玩家' + tag + '匹配成功进局', s === 'game-screen', 'screen=' + s);
  } catch (e) {
    report('玩家' + tag + '匹配成功进局', false, e.message.slice(0, 80) + ' errs=' + page._errs.slice(0, 2).join(';'));
  }
}
