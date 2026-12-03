// v32.64 诊断探针：GOS 队友 AI 是否主动向敌人移动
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

  await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1800);

  // 直接开一局 PVE：玩家(steve) + 队友(alex AI) vs 6 只僵尸
  const start = await page.evaluate(() => new Promise((resolve) => {
    const S = window.__game;
    if (!S.ws) { resolve({ err: 'no ws' }); return; }
    S.ws.send(JSON.stringify({
      type: 'create_ai_game',
      data: {
        mode: 'pve',
        pve: {
          stageId: '1-1', stageName: '矿洞',
          team: [{ id: 'steve', star: 4 }, { id: 'alex', star: 4 }],
          enemies: [{ kind: 'zombie' }, { kind: 'zombie' }, { kind: 'zombie' }, { kind: 'zombie' }, { kind: 'skeleton' }, { kind: 'skeleton' }]
        }
      }
    }));
    let n = 0;
    const t = setInterval(() => {
      n++;
      if (S.game && S.game.players && S.game.players.length >= 8) { clearInterval(t); resolve({ ok: true }); }
      else if (n > 40) { clearInterval(t); resolve({ err: 'timeout' }); }
    }, 250);
  }));
  console.log('START:', JSON.stringify(start));

  // 观察队友（team0 且非 myId）行为 40 秒：位置变化 / 是否攻击 / 是否移动
  const trace = [];
  for (let i = 0; i < 13; i++) {
    await page.waitForTimeout(3000);
    // 轮到自己就立刻结束回合，把时间让给队友 AI
    await page.evaluate(() => {
      const g = window.__game.game;
      if (g.currentPlayerId === g.myId) {
        const btn = document.getElementById('end-turn-btn');
        if (btn) btn.click();
      }
    });
    const snap = await page.evaluate(() => {
      const g = window.__game.game;
      const me = g.players.find(p => p.id === g.myId);
      const ally = g.players.find(p => p.team === 0 && p.id !== g.myId && p.alive);
      const foes = g.players.filter(p => p.team === 1 && p.alive);
      const cp = g.currentPlayerId;
      return {
        turn: g.turn, cur: cp === (me && me.id) ? 'me' : (ally && cp === ally.id) ? 'ally' : 'mob/' + cp,
        allyPos: ally ? ally.position : null, allyAlive: !!ally,
        allyHp: ally ? ally.hp : null,
        mePos: me ? me.position : null,
        nearestFoe: ally && foes.length ? Math.min(...foes.map(f => Math.abs(f.position.x - ally.position.x) + Math.abs(f.position.y - ally.position.y))) : null,
        foesAlive: foes.length,
        myHp: me ? me.hp : null
      };
    });
    trace.push(snap);
    console.log('T' + i, JSON.stringify(snap));
    // 游戏结束就停
    if (snap.foesAlive === 0 || snap.allyAlive === false) break;
  }

  // 结论：队友是否移动过
  const moved = trace.filter((s, i) => i > 0 && s.allyPos && trace[i - 1].allyPos &&
    (s.allyPos.x !== trace[i - 1].allyPos.x || s.allyPos.y !== trace[i - 1].allyPos.y)).length;
  console.log('ALLY_MOVED_SAMPLES:', moved, '/', trace.length - 1);
  console.log('PAGEERR:', JSON.stringify(errs.slice(0, 6)));

  await browser.close();
  srv.kill();
})().catch(e => { console.error('PROBE FAIL', e); process.exit(1); });
