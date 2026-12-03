const fs = require('fs');
let playwright;
try { playwright = require('playwright-core'); } catch (e) { playwright = require('C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/node_modules/playwright-core'); }
const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe'].find(p => fs.existsSync(p));
const BASE = 'http://127.0.0.1:8899';
const OUT = 'C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/_shots';
if (!fs.existsSync(OUT)) fs.mkdirSync(OUT, { recursive: true });

(async () => {
  const browser = await playwright.chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
  const ctx = await browser.newContext({ viewport: { width: 900, height: 480 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  page.on('pageerror', e => console.log('PAGEERROR', String(e)));

  await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1500);
  await page.evaluate(() => {
    window.__gosSkipStory = true;
    const sp = document.getElementById('splash-overlay');
    if (sp) sp.style.display = 'none';
    window.PVE.resetSave();
    window.PVE.enter();
    window.PVE.closeModal();
    const s = window.PVE._debug.getSave();
    s.emeralds = 3200; s.diamonds = 260; s.giftTen = 0;
    ['1-1', '1-2', '1-3', '1-4', '2-1', '2-2'].forEach(id => { s.cleared[id] = true; });
    ['zombie', 'skeleton', 'creeper', 'spider', 'boss_golem', 'husk', 'sculk_mite', 'deep_knight'].forEach(k => { s.bestiary[k] = { met: 2, first: Date.now() }; });
    window.PVE.save();
    window.PVE.tab('stage');
  });
  await page.waitForTimeout(500);
  await page.screenshot({ path: OUT + '/c2_01_stage.png' });

  // 滚到第二章
  await page.evaluate(() => {
    const chapters = Array.from(document.querySelectorAll('#pve-tab-stage .pve-chapter'));
    const el = chapters[1] || chapters[chapters.length - 1];
    if (!el) return;
    const box = document.querySelector('.pve-body') || el.parentElement;
    box.scrollTop = el.offsetTop - box.getBoundingClientRect().top - 8;
  });
  await page.waitForTimeout(400);
  await page.screenshot({ path: OUT + '/c2_02_stage_ch2.png' });

  // 图鉴
  await page.evaluate(() => window.PVE.tab('dex'));
  await page.waitForTimeout(400);
  await page.screenshot({ path: OUT + '/c2_03_dex.png' });

  // 剧情：1-5 前置（伊格尼斯）
  await page.evaluate(() => {
    window.__gosSkipStory = false;
    window.PVE.tab('stage');
    window.PVE.startStage('1-5');
  });
  await page.waitForTimeout(1400);
  await page.evaluate(() => { const b = document.querySelector('.gos-dlg-skip'); if (b) b.click(); });
  await page.waitForTimeout(300);
  await page.evaluate(() => { window.__gosStoryShot = true; });
  // 重新播一次并截第 2 句
  await page.evaluate(() => { window.PVE.replayStory('1-5'); });
  await page.waitForTimeout(900);
  await page.screenshot({ path: OUT + '/c2_04_dialogue.png' });
  await page.evaluate(() => { const b = document.querySelector('.gos-dlg-skip'); if (b) b.click(); });
  await page.waitForTimeout(500);
  await page.evaluate(() => { const b = document.querySelector('.gos-dlg-skip'); if (b) b.click(); });
  await page.waitForTimeout(900);
  await page.screenshot({ path: OUT + '/c2_05_cg.png' });

  // 点击 CG 进战斗
  await page.evaluate(() => { const c = document.querySelector('.gos-cg'); if (c) c.click(); });
  await page.waitForTimeout(6000);
  await page.screenshot({ path: OUT + '/c2_06_boss_battle.png' });

  // 首领技能横幅（服务端直调触发）
  await page.evaluate(() => {
    const T = window.LocalGameServer._test;
    const room = T.findPlayerRoom(window.__game.game.myId);
    if (!room) return;
    const boss = room.state.players.find(p => p.characterId === 'mob_boss_magma');
    if (!boss) return;
    boss._pveSkillCd = { magma_erupt: 0 };
    T.pveMobTurnHook(room, boss);
  });
  await page.waitForTimeout(700);
  await page.screenshot({ path: OUT + '/c2_07_boss_skill.png' });

  await browser.close();
  console.log('shots done');
})();
