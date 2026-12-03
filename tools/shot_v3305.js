/**
 * v33.05 运行时验证：击杀 UI 显示本局累计总击杀数（跨时间不归零）
 * 用法: node tools/shot_v3305.js  (需先启 static-8899)
 */
const fs = require('fs');
let playwright;
try { playwright = require('playwright-core'); }
catch (e) { playwright = require('C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/node_modules/playwright-core'); }
const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe'].find(p => fs.existsSync(p));
const OUT = 'C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/_shots';

let pass = 0, fail = 0;
function report(name, cond, detail) {
  if (cond) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name + (detail !== undefined ? ' | ' + JSON.stringify(detail) : '')); }
}

async function main() {
  const browser = await playwright.chromium.launch({ executablePath: CHROME, headless: true });
  const ctx = await browser.newContext({ viewport: { width: 900, height: 620 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto('http://127.0.0.1:8899/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(900);
  await page.evaluate(() => { const sp = document.querySelector('.splash-overlay'); if (sp) sp.style.display = 'none'; });

  // 构造最小 game state，使 isPlayerKill 判定通过（killerId === myId）
  const setup = await page.evaluate(() => {
    const S = window.__game || (window.__getState && window.__getState());
    if (!S) return { ok: false, reason: 'no State' };
    S.game = S.game || {};
    S.game.myId = 'tester';
    window.__killFeed.reset();
    return { ok: true, hasShow: !!(window.__killFeed && window.__killFeed.show) };
  });
  console.log('SETUP:', JSON.stringify(setup));
  report('R0 测试环境就绪', setup.ok && setup.hasShow);

  // 连续 3 次击杀
  const after3 = await page.evaluate(() => {
    for (let i = 0; i < 3; i++) {
      window.__killFeed.show({ killerId: 'tester', victimName: '僵尸' + (i + 1), victimIcon: '🧟' });
    }
    return window.__killFeed.state().count;
  });
  console.log('AFTER3 count:', after3);
  report('R1 连续3次击杀 count=3', after3 === 3, { count: after3 });

  // 等待超过旧连杀超时 4.2 秒（等 4.6s），确认不归零
  await page.waitForTimeout(4600);
  const afterWait = await page.evaluate(() => ({
    count: window.__killFeed.state().count,
    domCount: document.getElementById('kill-feed-count').textContent
  }));
  console.log('AFTER_WAIT:', JSON.stringify(afterWait));
  report('R2 超过4.2秒后 count 不归零（总击杀数）', afterWait.count === 3, afterWait);
  report('R3 DOM 显示总数 3', afterWait.domCount === '3', afterWait);

  // 再击杀 2 次 → 累计 5，音效 tier 应进 kill5
  const after5 = await page.evaluate(() => {
    window.__killFeed.show({ killerId: 'tester', victimName: '骷髅', victimIcon: '💀' });
    window.__killFeed.show({ killerId: 'tester', victimName: '末影人', victimIcon: '🟣' });
    return window.__killFeed.state().count;
  });
  console.log('AFTER5 count:', after5);
  report('R4 再杀2次累计=5', after5 === 5, { count: after5 });

  // 头像列表不超过4
  const heads = await page.evaluate(() => window.__killFeed.state().heads.length);
  report('R5 头像列表最多4个', heads <= 4, { heads });

  await page.screenshot({ path: OUT + '/v3305_killfeed_total.png' });

  // 新局/清场 reset 归零
  const afterReset = await page.evaluate(() => {
    window.__killFeed.reset();
    return window.__killFeed.state().count;
  });
  report('R6 resetKillFeed 归零（本局边界）', afterReset === 0, { count: afterReset });

  report('R7 无运行时 JS 错误', errors.length === 0, errors);
  console.log('\n==== v33.05 运行时：' + pass + ' PASS / ' + fail + ' FAIL ====');
  await browser.close();
  process.exit(fail ? 1 : 0);
}
main().catch(e => { console.error(e); process.exit(1); });
