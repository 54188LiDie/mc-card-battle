/** v32.7 电脑端（Electron host-server 同源 www）校验：页面加载 + S5规则页 + blood修复/龙无敌法能门控/变身龙技能/AI6秒/艾利克斯/村庄自选队友/召唤智能/boss二次确认 源码就位 */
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

  const base = await page.evaluate(() => {
    const t = (window.LocalGameServer && window.LocalGameServer._test) || {};
    return {
      title: document.title,
      hasLich: !!(window.CHARACTER_DEFINITIONS && window.CHARACTER_DEFINITIONS['twilight_lich']),
      lichName: window.CHARACTER_DEFINITIONS && window.CHARACTER_DEFINITIONS['twilight_lich'] ? window.CHARACTER_DEFINITIONS['twilight_lich'].name : null,
      hasAlex: !!(window.CHARACTER_DEFINITIONS && window.CHARACTER_DEFINITIONS['alex']),
      alexUlt: window.CHARACTER_DEFINITIONS && window.CHARACTER_DEFINITIONS['alex'] ? window.CHARACTER_DEFINITIONS['alex'].ultimate : null,
      hasDragon: !!(window.CHARACTER_DEFINITIONS && window.CHARACTER_DEFINITIONS['execution_dragon']),
      hasLocalServer: !!window.LocalGameServer,
      testHooks: {
        isAllySummon: typeof t.isAllySummon === 'function',
        handleAttackSummon: typeof t.handleAttackSummon === 'function',
        applyDragonForceCheat: typeof t.applyDragonForceCheat === 'function',
        isDragonInvulnerable: typeof t.isDragonInvulnerable === 'function',
        broadcastGameState: typeof t.broadcastGameState === 'function'
      },
      gameJsVer: (document.querySelector('script[src*="game.js"]') || {}).src || '',
      cssVer: (document.querySelector('link[href*="mobile-v2"]') || {}).href || '',
      endCard: !!document.querySelector('.select-card[data-mode="end"]'),
      winStatsBtn: !!document.querySelector('button[onclick="showWinStats()"]')
    };
  });
  console.log('BASE:', JSON.stringify(base));

  report('PC页面加载成功', base.title.indexOf('破晓之战') !== -1 || base.hasLocalServer, 'title=' + base.title);
  report('资源为 v32.7（game.js?v=29 / mobile-v2?v=16）', base.gameJsVer.indexOf('v=29') !== -1 && base.cssVer.indexOf('v=16') !== -1, base.gameJsVer + ' | ' + base.cssVer);
  report('新角色 twilight_lich 已随PC资源加载', base.hasLich && base.lichName === '暮色巫妖王', base.lichName);
  report('艾利克斯已加载且大招CD2', base.hasAlex && base.alexUlt && base.alexUlt.cd === 2, base.alexUlt ? JSON.stringify(base.alexUlt) : 'null');
  report('回归角色 执行之龙 已加载', base.hasDragon);
  report('v32.5/32.7 钩子 isAllySummon/applyDragonForceCheat/isDragonInvulnerable', base.testHooks.isAllySummon && base.testHooks.applyDragonForceCheat && base.testHooks.isDragonInvulnerable, JSON.stringify(base.testHooks));
  report('终末之诗: 模式卡片存在', base.endCard);
  report('战绩排名: 主菜单按钮存在', base.winStatsBtn);

  // 源码级：v32.7 关键改动已随 PC 资源加载
  const src = await page.evaluate(async () => {
    const g = await (await fetch('js/game.js?v=29')).text();
    const l = await (await fetch('js/local-server.js?v=29')).text();
    const s = await (await fetch('css/style.css')).text();
    return {
      killedLaw: l.indexOf('const killedLawEnergies = [];') !== -1,
      dragonInv: l.indexOf("return (state.summons || []).some(s => s.type === 'law_energy' && s.hp > 0);") !== -1,
      aiTurn6: l.indexOf('? 6000 : TURN_TIME_LIMIT') !== -1,
      alexUlt19: l.indexOf("e => 19)") !== -1,
      dragonBreath: g.indexOf("State.skillTargetId === 'dragon_breath'") !== -1,
      dragonCharge: g.indexOf("'impact_shot', 'dragon_charge'") !== -1,
      banner: s.indexOf('不再遮挡棋盘视野') !== -1,
      villageTeam: g.indexOf('function showVillageTeamModal()') !== -1,
      collectTargets: l.indexOf('const collectEnemyTargets = (out) => {') !== -1,
      forceConfirm: g.indexOf("modal.id = 'force-start-modal';") !== -1
    };
  });
  report('源码: blood 血袭法能变量已声明', src.killedLaw);
  report('源码: 执行之龙无敌改「场上存在法则能量」门控', src.dragonInv);
  report('源码: AI 回合 6 秒', src.aiTurn6);
  report('源码: 烟花火箭伤害 19', src.alexUlt19);
  report('源码: 变身龙技能白名单(龙息/冲撞)', src.dragonBreath && src.dragonCharge);
  report('源码: AI 卡牌横幅化', src.banner, JSON.stringify(src));
  report('源码: 村庄自选 AI 队友弹窗', src.villageTeam);
  report('源码: 召唤体智能 collectEnemyTargets', src.collectTargets);
  report('源码: boss「立即开始」二次确认', src.forceConfirm);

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
      hasCheatLeak: txt.indexOf('终焉之力') !== -1,
      hasEnd: txt.indexOf('终末之诗') !== -1,
      hasInvincible: txt.indexOf('完全无敌') !== -1,
      hasLaw: txt.indexOf('法则能量') !== -1,
      hasAI6: txt.indexOf('AI 6 秒') !== -1
    };
  });
  report('PC规则页：S5赛季横幅', rules.active && rules.hero);
  report('PC规则页：内容为S5新版', rules.has7, JSON.stringify(rules));
  report('PC规则页：暮色巫妖王', rules.hasLich);
  report('PC规则页：终焉之力作弊码未泄露（无提示）', !rules.hasCheatLeak);
  report('PC规则页：龙无敌法能门控 + 完全无敌文案', rules.hasEnd && rules.hasInvincible && rules.hasLaw);
  report('PC规则页：AI 6 秒限时', rules.hasAI6);
  report('无JS报错', errs.length === 0, errs.slice(0, 2).join(' | '));

  console.log('\n=== SUMMARY ===');
  const pass = results.filter(r => r.ok).length;
  console.log(pass + '/' + results.length + ' PASS');
  results.filter(r => !r.ok).forEach(r => console.log('FAILED: ' + r.n));
  await browser.close();
  process.exit(pass === results.length ? 0 : 1);
})().catch(e => { console.error('FATAL', e); process.exit(1); });
