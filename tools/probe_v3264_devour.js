// v32.64 诊断探针：末影龙大招「吞噬」无法使用 —— 走真实前端链路复现
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

let playwright;
try { playwright = require('playwright-core'); }
catch (e) { playwright = require('C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/node_modules/playwright-core'); }

const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe'].find(p => fs.existsSync(p));
const BASE = 'http://127.0.0.1:8899';

(async () => {
  const srv = spawn(process.execPath, [path.join(__dirname, 'static-8899.js')], { stdio: 'ignore' });
  await new Promise(r => setTimeout(r, 800));

  const browser = await playwright.chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
  const ctx = await browser.newContext({ viewport: { width: 420, height: 860 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errs.push('[console] ' + m.text()); });

  await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1800);

  // 1) 开一局离线 1v1（末影龙），包装 ws.send + toast DOM 观察
  const start = await page.evaluate(() => new Promise((resolve) => {
    const S = window.__game;
    window.__toasts = [];
    const toastBox = document.createElement('div');
    toastBox.id = '__toast_watch';
    document.body.appendChild(toastBox);
    // 观察 toast 容器变化（showToast 往 body 加 .toast 节点）
    const mo = new MutationObserver(muts => {
      muts.forEach(m => m.addedNodes.forEach(n => {
        if (n.nodeType === 1 && (n.className || '').toString().includes('toast')) window.__toasts.push(n.textContent.trim());
      }));
    });
    mo.observe(document.body, { childList: true, subtree: true });

    if (!S.ws) { resolve({ err: 'no ws' }); return; }
    const origSend = S.ws.send.bind(S.ws);
    window.__outMsgs = [];
    S.ws.send = function (s) { try { window.__outMsgs.push(JSON.parse(s)); } catch (e) {} return origSend(s); };
    S.ws.send(JSON.stringify({ type: 'create_ai_game', data: { mode: '1v1', character: 'ender_dragon' } }));
    let n = 0;
    const t = setInterval(() => {
      n++;
      if (S.game && S.game.players && S.game.players.length >= 2) { clearInterval(t); resolve({ ok: true }); }
      else if (n > 40) { clearInterval(t); resolve({ err: 'game_start timeout', toasts: window.__toasts }); }
    }, 250);
  }));
  console.log('START:', JSON.stringify(start));

  // 2) 技能栏 + useSkill('devour') + 点敌人
  const step2 = await page.evaluate(() => {
    const S = window.__game;
    const g = S.game;
    g.currentPlayerId = g.myId;
    const me = g.players.find(p => p.id === g.myId);
    me.skillCooldowns = {};
    const out = { charId: me.characterId, ult: me.characterUltimate ? me.characterUltimate.id : null, abil: (me.characterAbilities || []).map(a => a.id) };
    const ultBtn = document.querySelector('#ult-slot .skill-btn');
    out.ultBtnSkillId = ultBtn ? ultBtn.dataset.skillId : null;
    out.ultBtnHtml = ultBtn ? ultBtn.textContent.trim().replace(/\s+/g, ' ') : null;
    window.__toasts.length = 0;
    const r = window.__useSkill('devour');
    out.useSkillRet = String(r);
    out.actionMode = S.actionMode;
    out.skillTargetId = S.skillTargetId;
    out.toastsAfterUse = window.__toasts.slice();
    out.hint = (document.querySelector('#action-hint') || document.querySelector('.action-hint') || {}).textContent || '';
    out.dangerCells = document.querySelectorAll('.cell-danger, [class*="danger"]').length;
    const foe = g.players.find(p => p.id !== g.myId && p.alive);
    out.foeId = foe ? foe.id : null;
    out.dist = foe ? (Math.abs(foe.position.x - me.position.x) + Math.abs(foe.position.y - me.position.y)) : null;
    out.foeIsBoss = foe ? !!foe.isBoss : null;
    window.__toasts.length = 0;
    window.__outMsgs.length = 0;
    // 服务端把敌人传送到我身边 1 格（模拟真实贴脸场景）
    const lg = window.LocalGameServer;
    const rooms = lg && lg._lobby ? lg._lobby.rooms : null;
    let moved = false;
    if (rooms && typeof rooms.forEach === 'function') {
      rooms.forEach(room => {
        if (!room.state || !room.state.players) return;
        const m2 = room.state.players.find(p => p.id === me.id);
        const f2 = room.state.players.find(p => p.id === foe.id);
        if (m2 && f2) {
          f2.position = { x: m2.position.x + 1, y: m2.position.y };
          moved = true;
        }
      });
    }
    // 客户端 State 同步（v32.64 客户端射程校验读客户端坐标）
    foe.position = { x: me.position.x + 1, y: me.position.y };
    moved = true;
    out.serverTeleported = moved;
    const r2 = window.__onPieceClick(foe.id);
    out.clickRet = String(r2);
    out.toastsAfterClick = window.__toasts.slice();
    out.outMsgs = window.__outMsgs.map(m => m.type + ':' + (m.data && m.data.action ? m.data.action + ':' + (m.data.skillId || '') + '->' + (m.data.targetId || m.data.targetX || '') : ''));
    out.pending = S.pendingSkillTarget;
    out.actionModeAfter = S.actionMode;
    return out;
  });
  console.log('STEP2:', JSON.stringify(step2, null, 1));

  await page.waitForTimeout(1200);
  const step3 = await page.evaluate(() => {
    const S = window.__game;
    const g = S.game;
    const me = g.players.find(p => p.id === g.myId);
    const foe = g.players.find(p => p.id !== g.myId && p.alive);
    return {
      meDevour: me.devour || null,
      foeDevouredBy: foe ? (foe.devouredBy || null) : null,
      mePos: me.position, foePos: foe ? foe.position : null,
      myCd: me.skillCooldowns,
      toasts: window.__toasts.slice(),
      actionMode: S.actionMode
    };
  });
  console.log('STEP3:', JSON.stringify(step3, null, 1));
  console.log('PAGEERR:', JSON.stringify(errs.slice(0, 8)));

  await browser.close();
  srv.kill();
})().catch(e => { console.error('PROBE FAIL', e); process.exit(1); });
