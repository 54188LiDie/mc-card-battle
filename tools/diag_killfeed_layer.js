/**
 * 诊断：击杀 UI 与卡牌栏的层叠/遮挡关系
 * 用法: node tools/diag_killfeed_layer.js  (需先启 static-8899)
 */
const fs = require('fs');
let playwright;
try { playwright = require('playwright-core'); }
catch (e) { playwright = require('C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/node_modules/playwright-core'); }
const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe'].find(p => fs.existsSync(p));
const OUT = 'C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/_shots';

async function main() {
  const browser = await playwright.chromium.launch({ executablePath: CHROME, headless: true });
  const ctx = await browser.newContext({ viewport: { width: 900, height: 620 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  await page.goto('http://127.0.0.1:8899/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(800);
  await page.evaluate(() => { const sp = document.querySelector('.splash-overlay'); if (sp) sp.style.display = 'none'; });

  const diag = await page.evaluate(() => {
    // 强制进入战斗界面
    const gs = document.getElementById('game-screen');
    document.querySelectorAll('.screen').forEach(s => { if (s !== gs) s.style.display = 'none'; });
    gs.style.display = 'flex';
    // 填充假手牌 + 技能栏，重现遮挡场景
    const hand = document.getElementById('hand-area');
    if (hand) {
      hand.innerHTML = '';
      for (let i = 0; i < 5; i++) {
        const c = document.createElement('div');
        c.className = 'card';
        c.style.cssText = 'background:linear-gradient(180deg,#3a3a6a,#1e1e36);border:2px solid #7a7ad0;border-radius:8px;color:#fff;display:flex;align-items:center;justify-content:center;font-size:11px';
        c.textContent = '卡' + (i + 1);
        hand.appendChild(c);
      }
    }
    const sb = document.getElementById('skills-bar');
    if (sb) {
      sb.style.display = 'flex';
      sb.innerHTML = '';
      for (let i = 0; i < 4; i++) {
        const b = document.createElement('button');
        b.className = 'skill-btn';
        b.textContent = '技' + (i + 1);
        sb.appendChild(b);
      }
    }
    // 触发击杀 UI
    const S = window.__game || (window.__getState && window.__getState());
    if (S) { S.game = S.game || {}; S.game.myId = 'tester'; }
    window.__killFeed.reset();
    for (let i = 0; i < 3; i++) window.__killFeed.show({ killerId: 'tester', victimName: '僵尸' + (i + 1), victimIcon: '🧟' });

    function info(sel) {
      const el = document.querySelector(sel);
      if (!el) return null;
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return {
        zIndex: cs.zIndex, position: cs.position,
        offsetParent: el.offsetParent ? (el.offsetParent.id || el.offsetParent.className) : null,
        rect: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }
      };
    }
    const kf = document.getElementById('kill-feed');
    const kr = kf.getBoundingClientRect();
    const cx = Math.round(kr.x + kr.width / 2), cy = Math.round(kr.y + kr.height / 2);
    const topEl = document.elementFromPoint(cx, cy);
    return {
      gameScreen: info('#game-screen'),
      battleMain: info('.battle-main'),
      battleLeft: info('.battle-left'),
      killFeed: info('#kill-feed'),
      battleBottom: info('#battle-bottom'),
      handArea: info('#hand-area'),
      skillsBar: info('#skills-bar'),
      centerPoint: { x: cx, y: cy },
      elementAtKillCenter: topEl ? (topEl.id || topEl.className) : null,
      killFeedParent: kf.parentElement ? (kf.parentElement.id || kf.parentElement.className) : null
    };
  });
  console.log(JSON.stringify(diag, null, 2));
  await page.waitForTimeout(200);
  await page.screenshot({ path: OUT + '/diag_killfeed_before.png' });
  await browser.close();
}
main().catch(e => { console.error(e); process.exit(1); });
