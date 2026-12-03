/** v32.4 电脑端（Electron host-server 同源 www）校验：页面加载 + S5规则页 + 暮色巫妖王/僵尸控制/终末之诗增强 源码就位 */
const fs = require('fs');
let playwright;
try { playwright = require('playwright-core'); }
catch (e) {
  const cand = ['C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/node_modules/playwright-core',
    'C:/Users/admin/.workbuddy/binaries/node/workspace/node_modules/playwright-core'];
  for (const c of cand) { try { playwright = require(c); break; } catch (e2) {} }
  if (!playwright) { console.error('playwright-core not found'); process.exit(1); }
}
const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe'].find(p => fs.existsSync(p));
if (!CHROME) { console.error('chrome not found'); process.exit(1); }

const BASE = 'http://127.0.0.1:3457';
const results = [];
const report = (n, ok, d) => { results.push({ n, ok }); console.log((ok ? 'PASS' : 'FAIL') + ' | ' + n + (d ? ' | ' + d : '')); };

(async () => {
  const browser = await playwright.chromium.launch({ headless: true, executablePath: CHROME });
  const page = await browser.newPage({ viewport: { width: 480, height: 820 } });
  const errs = [];
  page.on('pageerror', e => errs.push(String(e).slice(0, 200)));

  await page.goto(BASE + '/index.html?ws=127.0.0.1:3457', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2500);

  const base = await page.evaluate(() => ({
    title: document.title,
    hasLich: !!(window.CHARACTER_DEFINITIONS && window.CHARACTER_DEFINITIONS['twilight_lich']),
    lichName: window.CHARACTER_DEFINITIONS && window.CHARACTER_DEFINITIONS['twilight_lich'] ? window.CHARACTER_DEFINITIONS['twilight_lich'].name : null,
    hasLidie: !!(window.CHARACTER_DEFINITIONS && window.CHARACTER_DEFINITIONS['lidie4']),
    hasDragon: !!(window.CHARACTER_DEFINITIONS && window.CHARACTER_DEFINITIONS['execution_dragon']),
    hasLocalServer: !!window.LocalGameServer,
    gameJsVer: (document.querySelector('script[src*="game.js"]') || {}).src || '',
    cssVer: (document.querySelector('link[href*="mobile-v2"]') || {}).href || '',
    endCard: !!document.querySelector('.select-card[data-mode="end"]'),
    winStatsBtn: !!document.querySelector('button[onclick="showWinStats()"]')
  }));
  console.log('BASE:', JSON.stringify(base));

  report('PC页面加载成功', base.title.indexOf('破晓之战') !== -1 || base.hasLocalServer, 'title=' + base.title);
  report('资源为 v32.4（game.js?v=26 / mobile-v2?v=16）', base.gameJsVer.indexOf('v=26') !== -1 && base.cssVer.indexOf('v=16') !== -1, base.gameJsVer + ' | ' + base.cssVer);
  report('新角色 twilight_lich 已随PC资源加载', base.hasLich && base.lichName === '暮色巫妖王', base.lichName);
  report('回归角色 lidie4/执行之龙 已加载', base.hasLidie && base.hasDragon);
  report('终末之诗: 模式卡片存在', base.endCard);
  report('战绩排名: 主菜单按钮存在', base.winStatsBtn);

  // 规则页（PC 端同样从 www 加载）
  await page.evaluate(() => { const s = document.getElementById('splash-screen') || document.querySelector('.splash'); if (s) s.style.display = 'none'; window.showRules(); });
  await page.waitForTimeout(500);
  const rules = await page.evaluate(() => {
    const scr = document.getElementById('rules-screen');
    const txt = scr ? scr.innerText : '';
    return {
      active: scr ? scr.classList.contains('active') : false,
      hero: !!scr.querySelector('.rules-hero-title'),
      has7: txt.indexOf('7 张') !== -1,
      hasLich: txt.indexOf('暮色巫妖王') !== -1,
      hasZombieCtl: txt.indexOf('长按僵尸图标可控制其行动') !== -1,
      hasEnd: txt.indexOf('终末之诗') !== -1,
      hasInvincible: txt.indexOf('完全无敌') !== -1,
      hasSmallTurn: txt.indexOf('5 个小回合') !== -1
    };
  });
  report('PC规则页：S5赛季横幅', rules.active && rules.hero);
  report('PC规则页：内容为S5新版', rules.has7, JSON.stringify(rules));
  report('PC规则页：暮色巫妖王 + 僵尸长按控制', rules.hasLich && rules.hasZombieCtl, JSON.stringify(rules));
  report('PC规则页：终末之诗增强(完全无敌/5小回合)', rules.hasEnd && rules.hasInvincible && rules.hasSmallTurn, JSON.stringify(rules));
  report('无JS报错', errs.length === 0, errs.slice(0, 2).join(' | '));

  console.log('\n=== SUMMARY ===');
  const pass = results.filter(r => r.ok).length;
  console.log(pass + '/' + results.length + ' PASS');
  results.filter(r => !r.ok).forEach(r => console.log('FAILED: ' + r.n));
  await browser.close();
  process.exit(pass === results.length ? 0 : 1);
})().catch(e => { console.error('FATAL', e); process.exit(1); });
