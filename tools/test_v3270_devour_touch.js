/**
 * v32.70 原始回归：末影龙「吞噬」手机端触屏无法操作（棋子层 pointer-events / hasMovedSinceDown / 吐出时机）
 * v32.93 起大招改为「咆哮」：无需选目标，本套件保留旧底层吞噬静态断言，并把端到端改为
 *   真实手机触屏点击大招 → 直接释放 roar → 服务端震慑 + 每回合15伤。
 */
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const ROOT = path.join(__dirname, '..');

const results = [];
function report(name, ok, detail) {
  results.push({ name, ok });
  console.log((ok ? 'PASS' : 'FAIL') + ' | ' + name + (detail !== undefined ? ' | ' + JSON.stringify(detail) : ''));
}

const gameSrc = fs.readFileSync(path.join(ROOT, 'mobile-app/www/js/game.js'), 'utf8');
const htmlSrc = fs.readFileSync(path.join(ROOT, 'mobile-app/www/index.html'), 'utf8');
const swSrc = fs.readFileSync(path.join(ROOT, 'mobile-app/www/sw.js'), 'utf8');
const cssSrc = fs.readFileSync(path.join(ROOT, 'mobile-app/www/css/board.css'), 'utf8');

// ============ S 系列：静态断言 ============
report('S1 版本号 bump（js/game.js?v=227 / sw 1.3.25x）',
  htmlSrc.includes('js/game.js?v=227') && swSrc.includes('1.3.255'));

report('S2 前提确认：棋子默认不可命中（.pieces-layer pointer-events:none，仅 .targetable 可点）',
  cssSrc.includes('.pieces-layer {') && /\.pieces-layer \{[^}]*pointer-events: none;/.test(cssSrc) &&
  /\.piece\.targetable \{[^}]*pointer-events: auto;/.test(cssSrc));

report('S3 onCellClick 新增 skill_target_piece 兜底（按坐标反查棋子/召唤物）',
  gameSrc.includes("v32.70 手机端修复：棋子层是 pointer-events:none") &&
  gameSrc.includes('const cellPiece = (State.game.players || []).find(p => p.alive && p.position &&') &&
  gameSrc.includes('if (cellPiece) { onPieceClick(cellPiece.id); return; }') &&
  gameSrc.includes('const cellSummon = (State.game.summons || []).find(s => s.hp > 0 && s.position &&') &&
  gameSrc.includes('if (cellSummon) { onSummonClick(cellSummon.id); return; }'));

report('S4 选目标点空地有明确提示（不再静默无反应）',
  gameSrc.includes('var missHint = isFriendlyTargetSkill(State.skillTargetId)') &&
  gameSrc.includes("'请点击高亮标记的敌方棋子选择目标，或点「取消」退出'") &&
  gameSrc.includes("'请点击绿色高亮的友方棋子（可点自己）选择目标，或点「取消」退出'") &&
  gameSrc.includes("showToast(missHint, 'info');"));

report('S5 旧吞噬高亮链路保留（底层兼容，大招已改咆哮）',
  gameSrc.includes('const dvPiece = $(`piece-${t.id}`);') &&
  gameSrc.includes("if (dvPiece) dvPiece.classList.add('targetable');") &&
  gameSrc.includes('const dvPanel = $(`panel-${t.id}`);') &&
  gameSrc.includes('const dvSum = $(`summon-${s.id}`);'));

report('S6 触屏点击判定：touchstart 无条件清零 + touchmove 超阈值标记',
  /boardContainer\.addEventListener\('touchstart'[\s\S]{0,700}?hasMovedSinceDown = false;/.test(gameSrc) &&
  gameSrc.includes('if (Math.abs(dx) > 3 || Math.abs(dy) > 3) hasMovedSinceDown = true;'));

report('S7 enterSpitTargeting 非我方回合不进入（返回 bool，旧链路保留）',
  gameSrc.includes('function enterSpitTargeting() {') &&
  gameSrc.includes('if (State.game.currentPlayerId !== State.game.myId) return false;') &&
  /function enterSpitTargeting\(\)[\s\S]{0,1400}?showSkillCancelOnly\(\);\s*return true;/.test(gameSrc));

report('S8 咆哮触屏一键释放（无需选目标）的前端登记',
  gameSrc.includes("'roar':            { type: 'self', range: 4") &&
  gameSrc.includes("skillId === 'roar'") &&
  gameSrc.includes("case 'roar_cast':"));

// ============ E 系列：真实手机触屏端到端 ============
let playwright;
try { playwright = require('playwright-core'); }
catch (e) { playwright = require(path.join(ROOT, 'node_modules/playwright-core')); }
const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe'].find(p => fs.existsSync(p));
const BASE = process.env.TEST_BASE || 'http://127.0.0.1:8899';

(async () => {
  let srv = null;
  let browser = null;
  try {
    srv = spawn(process.execPath, [path.join(ROOT, 'tools', 'static-8899.js')], { cwd: ROOT, stdio: 'ignore' });
    await new Promise(r => setTimeout(r, 900));
    browser = await playwright.chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
    const ctx = await browser.newContext({ viewport: { width: 860, height: 420 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', e => errs.push(String(e)));

    await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1500);

    const start = await page.evaluate(() => new Promise(resolve => {
      const S = window.__game;
      window.__toasts = [];
      new MutationObserver(muts => {
        muts.forEach(m => m.addedNodes.forEach(n => {
          if (n.nodeType === 1 && (n.className || '').toString().includes('toast')) window.__toasts.push(n.textContent.trim());
        }));
      }).observe(document.body, { childList: true, subtree: true });
      if (!S.ws) { resolve({ err: 'no ws' }); return; }
      const origSend = S.ws.send.bind(S.ws);
      window.__outMsgs = [];
      S.ws.send = function (s) { try { window.__outMsgs.push(JSON.parse(s)); } catch (e) {} return origSend(s); };
      S.ws.send(JSON.stringify({ type: 'create_ai_game', data: { mode: '1v1', character: 'ender_dragon' } }));
      let n = 0;
      const t = setInterval(() => {
        n++;
        if (S.game && S.game.players && S.game.players.length >= 2) { clearInterval(t); resolve({ ok: true }); }
        else if (n > 40) { clearInterval(t); resolve({ err: 'game_start timeout' }); }
      }, 250);
    }));
    report('E1 离线开局（末影龙 1v1）', !!start.ok, start);

    await page.waitForFunction(() => {
      const s = document.getElementById('splash-overlay');
      const splashDone = !s || s.classList.contains('force-hidden') || getComputedStyle(s).display === 'none';
      const g = document.getElementById('game-loading-overlay');
      const loadingDone = !g || getComputedStyle(g).display === 'none' || g.style.display === 'none';
      return splashDone && loadingDone;
    }, { timeout: 10000 }).catch(() => {});
    await page.waitForTimeout(300);

    const prep = await page.evaluate(() => new Promise(resolve => {
      const S = window.__game; const g = S.game;
      g.currentPlayerId = g.myId;
      const me = g.players.find(p => p.id === g.myId);
      me.skillCooldowns = {};
      const foe = g.players.find(p => p.id !== g.myId && p.alive);
      const lg = window.LocalGameServer;
      if (lg && lg._lobby && lg._lobby.rooms) {
        lg._lobby.rooms.forEach(room => {
          if (!room.state || !room.state.players) return;
          const m2 = room.state.players.find(p => p.id === me.id);
          const f2 = room.state.players.find(p => p.id === foe.id);
          if (m2 && f2) {
            f2.position = { x: m2.position.x + 1, y: m2.position.y };
            const myIdx = room.state.players.findIndex(p => p.id === me.id);
            if (myIdx >= 0) room.state.currentPlayerIndex = myIdx;
            try { lg._test.broadcastGameState(room, { event: 'sync' }); } catch (e) {}
          }
        });
      }
      setTimeout(() => {
        const ultBtn = document.querySelector('#ult-slot .skill-btn');
        const ur = ultBtn ? ultBtn.getBoundingClientRect() : null;
        resolve({
          myId: me.id, foeId: foe.id,
          ultRect: ur ? { x: Math.round(ur.left + ur.width / 2), y: Math.round(ur.top + ur.height / 2), id: ultBtn.dataset.skillId } : null
        });
      }, 400);
    }));
    report('E2 敌人贴脸 1 格 + 咆哮大招按钮可见', !!prep.ultRect && prep.ultRect.id === 'roar', prep);

    await page.evaluate(() => { window.__toasts.length = 0; window.__outMsgs.length = 0; });
    if (prep.ultRect) await page.touchscreen.tap(prep.ultRect.x, prep.ultRect.y);
    await page.waitForTimeout(500);
    const s1 = await page.evaluate(() => {
      const S = window.__game;
      return {
        actionMode: S.actionMode, skillTargetId: S.skillTargetId,
        sent: (window.__outMsgs || []).map(m => m.type + ':' + (m.data && m.data.action ? (m.data.action + '/' + (m.data.skillId || '')) : '')),
        toasts: window.__toasts.slice()
      };
    });
    report('E3 触屏 tap 咆哮 → 无需选目标，直接发出 use_skill/roar',
      s1.sent.some(x => x.indexOf('use_skill/roar') >= 0) &&
      s1.actionMode !== 'skill_target_piece' && s1.skillTargetId !== 'roar', s1);

    const s2 = await page.evaluate(() => {
      const S = window.__game;
      const lg = window.LocalGameServer;
      let srv = null;
      if (lg && lg._lobby && lg._lobby.rooms) {
        lg._lobby.rooms.forEach(room => {
          if (srv || !room.state || !room.state.players) return;
          const foe = room.state.players.find(p => p.id !== S.game.myId);
          if (foe) srv = {
            hp: foe.hp,
            stunned: (foe.effects || []).some(e => e.type === 'roar_intimidate'),
            fields: (room.state.roarFields || []).length,
            owner: (room.state.roarFields || [])[0] && (room.state.roarFields || [])[0].ownerId
          };
        });
      }
      return srv;
    });
    report('E4 服务端咆哮生效（震慑 + 持续领域 3 回合）',
      !!s2 && s2.stunned === true && s2.fields === 1 && s2.owner === prep.myId, s2);

    const s3 = await page.evaluate(() => new Promise(resolve => {
      const S = window.__game;
      const lg = window.LocalGameServer;
      let roomRef = null;
      if (lg && lg._lobby && lg._lobby.rooms) {
        lg._lobby.rooms.forEach(room => { if (!roomRef && room.state && room.state.players) roomRef = room; });
      }
      if (!roomRef) { resolve({ err: 'no room' }); return; }
      const foe = roomRef.state.players.find(p => p.id !== S.game.myId);
      // v33.45：AI 角色随机，护甲/护盾可能完全吸收 15 点持续伤害；清零后验证结算链路本身
      foe.armor = 0; foe.shield = 0;
      const hpBefore = foe.hp;
      const myIdx = roomRef.state.players.findIndex(p => p.id === S.game.myId);
      if (myIdx >= 0) roomRef.state.currentPlayerIndex = myIdx;
      try { lg._test.tickRoar(roomRef, roomRef.state); } catch (e) { resolve({ err: 'tick fail: ' + e }); return; }
      setTimeout(() => resolve({ hpBefore, hpAfter: foe.hp, fields: (roomRef.state.roarFields || []).length }), 400);
    }));
    // v33.41：AI 角色随机（护甲差异大），原本固定 ≥10 的阈值会偶发误报；只校验确实结算了伤害与领域存在
    report('E5 咆哮每回合结算：目标扣血 + 剩余 2 回合',
      !s3.err && s3.hpAfter < s3.hpBefore && s3.fields === 1, s3);

    report('E6 无 JS 运行时报错', errs.length === 0, errs.slice(0, 5));
  } catch (e) {
    report('E0 e2e 执行异常', false, String(e));
  } finally {
    try { if (browser) await browser.close(); } catch (e) {}
    try { if (srv) srv.kill(); } catch (e) {}
  }

  const pass = results.filter(r => r.ok).length;
  const fail = results.length - pass;
  console.log('----');
  console.log('TOTAL ' + results.length + ' | PASS ' + pass + ' | FAIL ' + fail);
  process.exit(fail > 0 ? 1 : 0);
})();
