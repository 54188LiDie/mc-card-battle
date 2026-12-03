// v32.70 诊断探针：手机端触屏 末影龙「吞噬」全流程（真实 tap，不走 evaluate 直调）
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
  await new Promise(r => setTimeout(r, 900));

  const browser = await playwright.chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
  // 手机横屏（战斗界面会锁定横屏）
  const ctx = await browser.newContext({ viewport: { width: 860, height: 420 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errs.push('[console] ' + m.text()); });

  await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1800);

  const start = await page.evaluate(() => new Promise((resolve) => {
    const S = window.__game;
    window.__toasts = [];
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
  if (start.err) { console.log('ABORT'); await browser.close(); srv.kill(); return; }

  // 等开屏 splash（3.5s 自动消失）彻底退出，否则它 z-index 100000 会吞掉所有 tap
  await page.waitForFunction(() => {
    const s = document.getElementById('splash-overlay');
    if (!s) return true;
    const cs = getComputedStyle(s);
    return s.classList.contains('force-hidden') || cs.display === 'none' || parseFloat(cs.opacity) < 0.05;
  }, { timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(300);

  // 准备：服务端把敌人挪到龙旁边 1 格，并广播一次让客户端重绘（否则 DOM 还是旧坐标）
  const prep = await page.evaluate(() => new Promise(resolve => {
    const S = window.__game; const g = S.game;
    g.currentPlayerId = g.myId;
    const me = g.players.find(p => p.id === g.myId);
    me.skillCooldowns = {};
    const foe = g.players.find(p => p.id !== g.myId && p.alive);
    const lg = window.LocalGameServer;
    let moved = false;
    if (lg && lg._lobby && lg._lobby.rooms) {
      lg._lobby.rooms.forEach(room => {
        if (!room.state || !room.state.players) return;
        const m2 = room.state.players.find(p => p.id === me.id);
        const f2 = room.state.players.find(p => p.id === foe.id);
        if (m2 && f2) {
          f2.position = { x: m2.position.x + 1, y: m2.position.y };
          moved = true;
          try { lg._test.broadcastGameState(room, { event: 'sync' }); } catch (e) {}
        }
      });
    }
    setTimeout(() => {
      const foeNow = S.game.players.find(p => p.id === foe.id);
      const piece = document.getElementById('piece-' + foe.id);
      const r = piece ? piece.getBoundingClientRect() : null;
      const ultBtn = document.querySelector('#ult-slot .skill-btn');
      const ur = ultBtn ? ultBtn.getBoundingClientRect() : null;
      const cx = r ? Math.round(r.left + r.width / 2) : 0;
      const cy = r ? Math.round(r.top + r.height / 2) : 0;
      const topEl = r ? document.elementFromPoint(cx, cy) : null;
      resolve({
        meChar: me.characterId, myId: me.id, foeId: foe.id, moved,
        foePos: foeNow ? foeNow.position : null,
        dist: foeNow ? (Math.abs(foeNow.position.x - me.position.x) + Math.abs(foeNow.position.y - me.position.y)) : null,
        foeRect: r ? { x: cx, y: cy, w: Math.round(r.width), h: Math.round(r.height) } : null,
        topElAtFoe: topEl ? (topEl.id || topEl.className || topEl.tagName) : null,
        topElInPiece: topEl ? !!topEl.closest('.board-piece') : null,
        foeHasTargetable: piece ? piece.classList.contains('targetable') : null,
        ultBtn: ultBtn ? { id: ultBtn.dataset.skillId, rect: { x: Math.round(ur.left + ur.width / 2), y: Math.round(ur.top + ur.height / 2) }, visible: ur.width > 0 && ur.height > 0 } : null
      });
    }, 400);
  }));
  console.log('PREP:', JSON.stringify(prep, null, 1));

  // 1) 真实 tap 大招按钮
  if (prep.ultBtn) {
    await page.evaluate(() => { window.__toasts.length = 0; window.__outMsgs.length = 0; });
    await page.touchscreen.tap(prep.ultBtn.rect.x, prep.ultBtn.rect.y);
    await page.waitForTimeout(300);
    const s1 = await page.evaluate(() => ({
      actionMode: window.__game.actionMode, skillTargetId: window.__game.skillTargetId,
      toasts: window.__toasts.slice()
    }));
    console.log('TAP-ULT:', JSON.stringify(s1));
  }

  // 2) 真实 tap 敌人棋子
  if (prep.foeRect) {
    await page.evaluate(() => { window.__toasts.length = 0; window.__outMsgs.length = 0; });
    await page.touchscreen.tap(prep.foeRect.x, prep.foeRect.y);
    await page.waitForTimeout(600);
    const s2 = await page.evaluate(() => ({
      actionMode: window.__game.actionMode,
      pending: window.__game.pendingSkillTarget,
      toasts: window.__toasts.slice(),
      sent: (window.__outMsgs || []).map(m => m.type + ':' + (m.data && m.data.action ? (m.data.action + '/' + (m.data.skillId || '') + '->' + (m.data.targetId || '')) : ''))
    }));
    console.log('TAP-FOE:', JSON.stringify(s2, null, 1));
  }

  await page.waitForTimeout(800);
  const afterDevour = await page.evaluate(() => {
    const S = window.__game; const g = S.game;
    const me = g.players.find(p => p.id === g.myId);
    const foe = g.players.find(p => p.id !== g.myId && p.alive);
    return { meDevour: me.devour || null, foeDevouredBy: foe ? foe.devouredBy : null, toasts: window.__toasts.slice() };
  });
  console.log('AFTER-DEVOUR:', JSON.stringify(afterDevour));

  // 3) 强制进入吐出阶段：服务端把 turnsLeft 置 0 并 tick
  const spitReady = await page.evaluate(() => new Promise(resolve => {
    const S = window.__game;
    const lg = window.LocalGameServer;
    let roomRef = null;
    if (lg && lg._lobby && lg._lobby.rooms) {
      lg._lobby.rooms.forEach(room => {
        if (!roomRef && room.state && room.state.players) roomRef = room;
      });
    }
    if (!roomRef) { resolve({ err: 'no room' }); return; }
    const d = roomRef.state.players.find(p => p.devour);
    if (!d) { resolve({ err: 'no dragon devour on server' }); return; }
    // 让服务端轮到我的回合（吐出要在我方回合才能操作）
    const myIdx = roomRef.state.players.findIndex(p => p.id === S.game.myId);
    if (myIdx >= 0) roomRef.state.currentPlayerIndex = myIdx;
    d.devour.turnsLeft = 0;
    try { lg._test.tickDevour(roomRef, roomRef.state); } catch (e) { resolve({ err: 'tick fail: ' + e }); return; }
    setTimeout(() => {
      const me = S.game.players.find(p => p.id === S.game.myId);
      resolve({
        serverSpitPending: d.spitPending || null,
        clientSpitPending: me ? (me.spitPending || null) : null,
        currentPlayerId: S.game.currentPlayerId,
        myId: S.game.myId,
        actionMode: S.actionMode, skillTargetId: S.skillTargetId, spitTargeting: S.spitTargeting,
        toasts: window.__toasts.slice()
      });
    }, 600);
  }));
  console.log('SPIT-READY:', JSON.stringify(spitReady, null, 1));

  // 4) 真实 tap 2格内空地
  const tapInfo = await page.evaluate(() => {
    const S = window.__game; const g = S.game;
    const me = g.players.find(p => p.id === g.myId);
    const cells = [...document.querySelectorAll('.board-cell')];
    // 找 2 格内、没有棋子的空格
    let best = null;
    for (const c of cells) {
      const x = +c.dataset.x, y = +c.dataset.y;
      const d = Math.abs(x - me.position.x) + Math.abs(y - me.position.y);
      if (d < 1 || d > 2) continue;
      const occupied = g.players.some(p => p.alive && p.position.x === x && p.position.y === y);
      if (occupied) continue;
      const r = c.getBoundingClientRect();
      if (r.width < 2) continue;
      best = { x, y, cx: Math.round(r.left + r.width / 2), cy: Math.round(r.top + r.height / 2) };
      break;
    }
    if (!best) return { err: 'no free cell' };
    const topEl = document.elementFromPoint(best.cx, best.cy);
    return { cell: { x: best.x, y: best.y, cx: best.cx, cy: best.cy }, topEl: topEl ? (topEl.id || topEl.className || topEl.tagName) : null, inCell: topEl ? !!topEl.closest('.board-cell') : null };
  });
  console.log('TAP-CELL-INFO:', JSON.stringify(tapInfo));

  if (!tapInfo.err) {
    await page.evaluate(() => { window.__toasts.length = 0; window.__outMsgs.length = 0; });
    await page.touchscreen.tap(tapInfo.cell.cx, tapInfo.cell.cy);
    await page.waitForTimeout(700);
    const s4 = await page.evaluate(() => ({
      actionMode: window.__game.actionMode,
      toasts: window.__toasts.slice(),
      sent: (window.__outMsgs || []).map(m => m.type + ':' + (m.data && m.data.action ? (m.data.action + '/' + (m.data.skillId || '') + '->' + (m.data.targetX ?? '') + ',' + (m.data.targetY ?? '')) : ''))
    }));
    console.log('TAP-CELL-RESULT:', JSON.stringify(s4, null, 1));
  }

  console.log('PAGEERR:', JSON.stringify(errs.slice(0, 8)));
  await browser.close();
  srv.kill();
})().catch(e => { console.error('PROBE FAIL', e); process.exit(1); });
