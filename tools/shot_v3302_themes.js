/**
 * v33.02 运行时验证 + 截图：不同角色技能栏主色/徽记风格对比
 * 用法: node tools/shot_v3302_themes.js
 */
const fs = require('fs');
let playwright;
try { playwright = require('playwright-core'); }
catch (e) { playwright = require('C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/node_modules/playwright-core'); }
const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe'].find(p => fs.existsSync(p));
const OUT = 'C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/_shots';

async function runChar(browser, charId, tag) {
  const ctx = await browser.newContext({ viewport: { width: 900, height: 620 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto('http://127.0.0.1:8899/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(900);
  await page.evaluate(() => {
    const sp = document.querySelector('.splash-overlay'); if (sp) sp.style.display = 'none';
    window.__gosSkipStory = true;
  });
  // 设置存档：拥有目标角色，team[0] 设为其，并给几个技能以便渲染
  await page.evaluate((cid) => {
    window.PVE.resetSave();
    const s = window.PVE.state();
    s.roster[cid] = s.roster[cid] || { star: 5, level: 1, awaken: 0, weapon: null, gear: null };
    s.team[0] = cid;
    if (!s.team[1]) { s.roster['steve'] = s.roster['steve'] || { star: 5, level: 1 }; s.team[1] = 'steve'; }
    window.PVE.save();
    window.PVE.enter(); window.PVE.closeModal();
  }, charId);
  await page.waitForTimeout(300);
  await page.evaluate(() => { try { window.PVE.startStage('1-1'); } catch (e) {} });
  await page.waitForTimeout(2600);

  const info = await page.evaluate(() => {
    const bar = document.getElementById('skills-bar');
    const cs = bar ? getComputedStyle(bar) : null;
    const sigils = bar ? bar.querySelectorAll('.char-sigil').length : 0;
    return {
      char: bar ? bar.dataset.char : null,
      family: bar ? bar.dataset.charFamily : null,
      themed: bar ? bar.classList.contains('char-themed') : false,
      mainVar: bar ? bar.style.getPropertyValue('--char-main') : null,
      rgbVar: bar ? bar.style.getPropertyValue('--char-rgb') : null,
      sigils: sigils,
      btnBorder: (() => { const b = bar && bar.querySelector('.skill-btn'); return b ? getComputedStyle(b).borderTopColor : null; })(),
      btnCount: bar ? bar.querySelectorAll('.skill-btn').length : 0
    };
  });
  console.log(tag + '_THEME:', JSON.stringify(info));

  await page.screenshot({ path: OUT + '/v3302_theme_' + tag + '.png' });
  console.log(tag + '_ERRORS:', JSON.stringify(errors));
  await ctx.close();
  return info;
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await playwright.chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
  const a = await runChar(browser, 'steve', 'steve');
  const b = await runChar(browser, 'wither', 'wither');
  const ok = a.themed && b.themed && a.sigils > 0 && b.sigils > 0 &&
    a.mainVar !== b.mainVar && a.char === 'steve' && b.char === 'wither' &&
    a.btnBorder !== b.btnBorder;
  console.log('RESULT:', ok ? 'ALL OK' : 'FAIL');
  await browser.close();
  process.exit(ok ? 0 : 1);
})().catch(e => { console.error(String(e)); process.exit(1); });
