/**
 * 截取 v32.98 Minecraft 风格击杀 UI + 暴击字幕
 * 通过 window.__killFeed / window.__critSubtitle 测试钩子直接渲染，
 * 无需真实击杀事件（离线模式无服务端广播）。
 * 用法: node tools/shot_kill_feed.js
 */
const fs = require('fs');
let playwright;
try { playwright = require('playwright-core'); }
catch (e) { playwright = require('C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/node_modules/playwright-core'); }
const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe'].find(p => fs.existsSync(p));
const OUT = 'C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/_shots';

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await playwright.chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
  const ctx = await browser.newContext({ viewport: { width: 900, height: 620 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  await page.goto('http://127.0.0.1:8899/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);

  // 隐藏启动遮罩
  await page.evaluate(() => {
    const sp = document.querySelector('.splash-overlay');
    if (sp) sp.style.display = 'none';
    window.__gosSkipStory = true; // 跳过 PVE 剧情，直通战斗棋盘
  });

  // 进入一场 PVE 战斗，让棋盘与 State.game/myId 就位（击杀钩子内部要读 myId）
  await page.evaluate(() => {
    try { window.PVE.resetSave(); } catch (e) {}
    try { window.PVE.enter(); window.PVE.closeModal(); } catch (e) {}
  });
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    try { window.PVE.startStage('1-1'); } catch (e) {}
  });
  await page.waitForTimeout(3000);

  // 用测试钩子渲染连续击杀链（4 个受害者，最新青绿边框）+ 受害者名称
  const feedState = await page.evaluate(() => {
    const KF = window.__killFeed;
    if (!KF) return { error: 'no __killFeed' };
    KF.reset();
    const g = window.__game || {};
    let myId = g.game && g.game.myId;
    // 保险：若战斗态尚未写入 myId，直接补齐，确保 isPlayerKill 判定通过
    if (myId == null) { myId = '__shot_killer__'; try { g.game.myId = myId; } catch (e) {} }
    const victims = [
      { killerId: myId, victimName: '僵尸', summonType: 'zombie' },
      { killerId: myId, victimName: '恼鬼', summonType: 'vex' },
      { killerId: myId, victimName: '精灵射手', summonType: 'spirit_archer' },
      { killerId: myId, victimName: '实体303' }
    ];
    victims.forEach(v => KF.show(v));
    return { myId: myId, gameActive: !!g.game, feed: KF.state() };
  });
  console.log('feedState:', JSON.stringify(feedState));

  // 暴击字幕
  await page.evaluate(() => {
    const CS = window.__critSubtitle;
    const g = window.__game || {};
    if (CS) CS.show({ attackerId: (g.game && g.game.myId), damage: 128 });
  });

  await page.waitForTimeout(300);
  await page.screenshot({ path: OUT + '/v3298_killfeed_crit.png' });

  // 单独一张：击杀 UI 满屏连杀（8 连杀）
  await page.evaluate(() => {
    const KF = window.__killFeed;
    KF.reset();
    const g = window.__game || {};
    let myId = g.game && g.game.myId;
    if (myId == null) { myId = '__shot_killer__'; try { g.game.myId = myId; } catch (e) {} }
    for (let i = 0; i < 8; i++) {
      KF.show({ killerId: myId, victimName: ['僵尸','恼鬼','骷髅','苦力怕','末影人','蜘蛛','精灵射手','实体303'][i],
        summonType: i % 3 === 0 ? 'zombie' : (i % 3 === 1 ? 'vex' : 'spirit_archer') });
    }
    const CS = window.__critSubtitle; if (CS) CS.hide();
  });
  await page.waitForTimeout(300);
  await page.screenshot({ path: OUT + '/v3298_killfeed_8kills.png' });

  await browser.close();
  console.log('shots saved to', OUT);
})();
