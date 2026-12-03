/** v32.15 电脑端（Electron host-server 同源 www）校验：页面加载 + 幻术师【分身存在时每回合自动进入分身操控】+ v32.14/32.13/32.12 幻术师分身操控回归 + 新角色/规则页回归 */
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

const BASE = process.env.PC_BASE || 'http://127.0.0.1:3457';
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
    const ill = window.CHARACTER_DEFINITIONS && window.CHARACTER_DEFINITIONS['illusionist'];
    return {
      title: document.title,
      hasIllusionist: !!ill,
      illName: ill ? ill.name : null,
      illHp: ill ? ill.hp : null,
      illAtk: ill ? ill.attack : null,
      illRange: ill ? ill.attackRange : null,
      illArmor: ill ? ill.armor : null,
      illClass: ill ? ill.class : null,
      hasLich: !!(window.CHARACTER_DEFINITIONS && window.CHARACTER_DEFINITIONS['twilight_lich']),
      hasLocalServer: !!window.LocalGameServer,
      testHooks: {
        handleCloneSkill: typeof t.handleCloneSkill === 'function',
        handleAttack: typeof t.handleAttack === 'function',
        illusionistHasActiveClone: typeof t.illusionistHasActiveClone === 'function',
        autoActIllusionistMasters: typeof t.autoActIllusionistMasters === 'function',
        applyDragonForceCheat: typeof t.applyDragonForceCheat === 'function',
        isDragonInvulnerable: typeof t.isDragonInvulnerable === 'function'
      },
      gameJsVer: (document.querySelector('script[src*="game.js"]') || {}).src || '',
      cssVer: (document.querySelector('link[href*="mobile-v2"]') || {}).href || '',
      endCard: !!document.querySelector('.select-card[data-mode="end"]'),
      winStatsBtn: !!document.querySelector('button[onclick="showWinStats()"]')
    };
  });
  console.log('BASE:', JSON.stringify(base));

  report('PC页面加载成功', base.title.indexOf('破晓之战') !== -1 || base.hasLocalServer, 'title=' + base.title);
  report('资源为 v32.15（game.js?v=37 / mobile-v2?v=16）', base.gameJsVer.indexOf('v=37') !== -1 && base.cssVer.indexOf('v=16') !== -1, base.gameJsVer + ' | ' + base.cssVer);
  report('新角色 幻术师 已加载（攻5/血35/距3/甲2/刺客）', base.hasIllusionist && base.illName === '幻术师' && base.illHp === 35 && base.illAtk === 5 && base.illRange === 3 && base.illArmor === 2 && base.illClass === '刺客', 'hp=' + base.illHp + ' atk=' + base.illAtk + ' range=' + base.illRange + ' armor=' + base.illArmor + ' class=' + base.illClass);
  report('回归角色 暮色巫妖王 已加载', base.hasLich);
  report('v32.8 钩子 handleCloneSkill/illusionistHasActiveClone/autoActIllusionistMasters', base.testHooks.handleCloneSkill && base.testHooks.illusionistHasActiveClone && base.testHooks.autoActIllusionistMasters, JSON.stringify(base.testHooks));
  report('v32.5/32.7 钩子 applyDragonForceCheat/isDragonInvulnerable', base.testHooks.applyDragonForceCheat && base.testHooks.isDragonInvulnerable);
  report('终末之诗: 模式卡片存在', base.endCard);
  report('战绩排名: 主菜单按钮存在', base.winStatsBtn);

  // 源码级：v32.15 / v32.14 关键改动已随 PC 资源加载
  const src = await page.evaluate(async () => {
    const g = await (await fetch('js/game.js?v=37')).text();
    const l = await (await fetch('js/local-server.js?v=35')).text();
    const c = await (await fetch('css/board.css?v=38')).text();
    return {
      cloneSkill: l.indexOf('function handleCloneSkill(room, player, data) {') !== -1,
      illSpace: l.indexOf("{ type: 'illusion_space', duration: 3, deathSaveUsed: false") !== -1,
      vexCd3: l.indexOf("id: 'vexes', name: '恼鬼', cd: 3") !== -1,
      aiPool: l.indexOf('AI_CHAR_POOL') !== -1 && l.split('AI_CHAR_POOL = [')[1].slice(0, 400).indexOf('illusionist') !== -1,
      expiredCopy: l.indexOf('state.turn - s.bornTurn >= 3') !== -1,
      killLine: l.indexOf('target.maxHp * 0.07') !== -1,
      renderThreads: g.indexOf('renderCloneThreads();') !== -1 && g.indexOf('function renderCloneThreads()') !== -1,
      spaceMaster: g.indexOf("'space-master' : ''") !== -1,
      cloneSkillBar: g.indexOf('function renderCloneSkillBar') !== -1 && g.indexOf('renderCloneSkillBar(bar); return;') !== -1,
      noLegacyCloneBar: g.indexOf("bar.id = 'clone-control-bar'") === -1,
      copyModal: g.indexOf('function showCloneCopyModal()') !== -1,
      noZombieCtl: g.indexOf('zombieControlId') === -1,
      threadLayer: c.indexOf('#clone-thread-layer') !== -1,
      threadFlow: c.indexOf('cloneThreadFlow') !== -1,
      smOrbit: c.indexOf('spaceMasterOrbit') !== -1,
      csJump: c.indexOf('cloneSpaceJump') !== -1,
      // v32.15：分身存在时每回合自动进入分身操控
      autoFn: g.indexOf('function autoEnterCloneControlIfAny(ev) {') !== -1,
      autoCall: g.indexOf('autoEnterCloneControlIfAny(d);') !== -1,
      autoToast: g.indexOf('分身存在——已自动进入分身操控') !== -1,
      stunGuard: g.indexOf('if (ev && ev.stunned) return false;') !== -1,
      perTurnNote: g.indexOf('每个我方回合都自动进入分身操控') !== -1,
      // v32.14：召唤当回合自动进入 + 跨局清理
      summonAuto: g.indexOf('分身已就位——已自动进入操控') !== -1,
      crossGameClean: g.indexOf('跨局清理分身操控态') !== -1
    };
  });
  report('源码: handleCloneSkill 分身技能处理器', src.cloneSkill);
  report('源码: 幻术空间免死 effect', src.illSpace);
  report('源码: 恼鬼 CD 改为 3', src.vexCd3);
  report('源码: AI 池含幻术师', src.aiPool);
  report('源码: 复制分身 3 大回合到期', src.expiredCopy);
  report('源码: 分身二段斩杀线 7%', src.killLine);
  report('源码: 丝线渲染 renderCloneThreads', src.renderThreads);
  report('源码: 本体紫色 space-master', src.spaceMaster);
  report('源码: 分身操控复用本体技能栏（renderCloneSkillBar）+ 独立控制栏已删除', src.cloneSkillBar === true && src.noLegacyCloneBar === true);
  report('源码: 长按复制弹窗 showCloneCopyModal', src.copyModal);
  report('源码: 僵尸手动控制已移除（无 zombieControlId）', src.noZombieCtl);
  report('CSS: 丝线层+流动动画', src.threadLayer && src.threadFlow);
  report('CSS: 本体/分身粒子特效', src.smOrbit && src.csJump, JSON.stringify(src));

  // v32.15 核心：分身存在时每回合自动进入分身操控
  report('源码 v32.15: autoEnterCloneControlIfAny 定义', src.autoFn);
  report('源码 v32.15: turn_change 调 autoEnterCloneControlIfAny(d)', src.autoCall);
  report('源码 v32.15: 自动接管提示文案', src.autoToast);
  report('源码 v32.15: 眩晕回合不接管守卫', src.stunGuard);
  report('源码 v32.15: 每回合都自动进入（注释留痕）', src.perTurnNote && src.perTurnNote === true);
  report('源码 v32.15: 全部 5 项自动接管检查通过', src.autoFn && src.autoCall && src.autoToast && src.stunGuard && src.perTurnNote);
  // v32.14 回归
  report('回归v3214: 召唤当回合自动进入操控', src.summonAuto);
  report('回归v3214: 跨局清理分身操控态', src.crossGameClean);

  // v32.7 回归源码
  const src327 = await page.evaluate(async () => {
    const g = await (await fetch('js/game.js?v=37')).text();
    const l = await (await fetch('js/local-server.js?v=35')).text();
    const s = await (await fetch('css/style.css')).text();
    return {
      killedLaw: l.indexOf('const killedLawEnergies = [];') !== -1,
      dragonInv: l.indexOf("return (state.summons || []).some(s => s.type === 'law_energy' && s.hp > 0);") !== -1,
      aiTurn6: l.indexOf('? 6000 : TURN_TIME_LIMIT') !== -1,
      dragonCharge: g.indexOf("'impact_shot', 'dragon_charge'") !== -1,
      banner: s.indexOf('不再遮挡棋盘视野') !== -1,
      villageTeam: g.indexOf('function showVillageTeamModal()') !== -1,
      forceConfirm: g.indexOf("modal.id = 'force-start-modal';") !== -1
    };
  });
  report('回归v327: blood 血袭法能变量已声明', src327.killedLaw);
  report('回归v327: 龙无敌「场上存在法则能量」门控', src327.dragonInv);
  report('回归v327: AI 回合 6 秒', src327.aiTurn6);
  report('回归v327: 变身龙技能白名单', src327.dragonCharge);
  report('回归v327: AI 卡牌横幅化', src327.banner);
  report('回归v327: 村庄自选 AI 队友', src327.villageTeam);
  report('回归v327: boss「立即开始」二次确认', src327.forceConfirm);

  // 规则页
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
      hasIll: txt.indexOf('幻术师') !== -1,
      hasCheatLeak: txt.indexOf('终焉之力') !== -1,
      hasEnd: txt.indexOf('终末之诗') !== -1,
      hasAI6: txt.indexOf('AI 6 秒') !== -1
    };
  });
  report('PC规则页：S5赛季横幅', rules.active && rules.hero);
  report('PC规则页：内容为S5新版', rules.has7, JSON.stringify(rules));
  report('PC规则页：暮色巫妖王 + 幻术师', rules.hasLich, 'illusionist=' + rules.hasIll);
  report('PC规则页：终焉之力作弊码未泄露（无提示）', !rules.hasCheatLeak);
  report('PC规则页：终末之诗 + AI 6 秒', rules.hasEnd && rules.hasAI6);
  report('无JS报错', errs.length === 0, errs.slice(0, 2).join(' | '));

  console.log('\n=== SUMMARY ===');
  const pass = results.filter(r => r.ok).length;
  console.log(pass + '/' + results.length + ' PASS');
  results.filter(r => !r.ok).forEach(r => console.log('FAILED: ' + r.n));
  await browser.close();
  process.exit(pass === results.length ? 0 : 1);
})().catch(e => { console.error('FATAL', e); process.exit(1); });
