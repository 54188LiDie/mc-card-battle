/** v32.0 游戏规则介绍页校验（headless） */
const fs = require('fs');
let playwright;
try { playwright = require('playwright-core'); }
catch (e) {
  const cand = [
    'C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/node_modules/playwright-core',
    'C:/Users/admin/.workbuddy/binaries/node/workspace/node_modules/playwright-core'
  ];
  for (const c of cand) { try { playwright = require(c); break; } catch (e2) {} }
  if (!playwright) { console.error('playwright-core not found'); process.exit(1); }
}
const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe'].find(p => fs.existsSync(p));

const results = [];
const report = (n, ok, d) => { results.push({ n, ok }); console.log((ok ? 'PASS' : 'FAIL') + ' | ' + n + (d ? ' | ' + d : '')); };

(async () => {
  const browser = await playwright.chromium.launch({ headless: true, executablePath: CHROME });
  const page = await browser.newPage({ viewport: { width: 420, height: 900 } });
  const errs = [];
  page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.goto('http://127.0.0.1:8899/index.html?v=22', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2000);
  await page.evaluate(() => { window.showRules(); });
  await page.waitForTimeout(500);

  const info = await page.evaluate(() => {
    const scr = document.getElementById('rules-screen');
    const sel = document.querySelector('.screen.active');
    const txt = scr ? scr.innerText : '';
    const hero = scr ? scr.querySelector('.rules-hero-title') : null;
    const heroSub = scr ? scr.querySelector('.rules-hero-sub') : null;
    return {
      active: scr ? scr.classList.contains('active') : false,
      activeId: sel ? sel.id : null,
      len: txt.length,
      has7: txt.indexOf('7 张') !== -1,
      has30: txt.indexOf('30 秒') !== -1 && txt.indexOf('6 秒') !== -1,
      hasVillage: txt.indexOf('保卫村庄') !== -1,
      hasBoss: txt.indexOf('风暴猎人') !== -1,
      hasWither: txt.indexOf('凋零') !== -1,
      hasBurn: txt.indexOf('燃烧') !== -1,
      hasDodge: txt.indexOf('闪避') !== -1,
      hasParry: txt.indexOf('弹反') !== -1,
      heroTitle: hero ? hero.innerText : null,
      heroSub: heroSub ? heroSub.innerText : null,
      h3count: scr ? scr.querySelectorAll('h3').length : 0,
      heroBg: hero ? getComputedStyle(hero.parentElement).backgroundImage.slice(0, 40) : null
    };
  });
  console.log('INFO:', JSON.stringify(info));

  report('规则页打开并激活', info.active === true, 'active=' + info.activeId);
  report('赛季横幅渲染', !!info.heroTitle && info.heroTitle.indexOf('S5') !== -1, info.heroTitle);
  report('手牌上限7张', info.has7);
  report('回合限时 30秒/6秒(AI)', info.has30);
  report('含保卫村庄模式', info.hasVillage);
  report('含BOSS风暴猎人', info.hasBoss);
  report('含状态效果(凋零/燃烧)', info.hasWither && info.hasBurn);
  report('含闪避/弹反机制', info.hasDodge && info.hasParry);
  report('分节数量>=7', info.h3count >= 7, 'h3=' + info.h3count);
  report('无JS报错', errs.length === 0, errs.slice(0, 2).join(' | '));

  await page.screenshot({ path: 'C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/tools/_rules_v320.png', fullPage: true });

  console.log('\n=== SUMMARY ===');
  const pass = results.filter(r => r.ok).length;
  console.log(pass + '/' + results.length + ' PASS');
  results.filter(r => !r.ok).forEach(r => console.log('FAILED: ' + r.n));
  await browser.close();
  process.exit(0);
})().catch(e => { console.error('FATAL', e); process.exit(1); });
