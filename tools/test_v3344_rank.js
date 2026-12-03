/**
 * v33.44 PVP 排位赛专项：段位映射 / 积分结算 / 排位-休闲入口
 */
const fs = require('fs');
const path = require('path');
let playwright;
try { playwright = require('playwright-core'); }
catch (e) { playwright = require('C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/node_modules/playwright-core'); }
const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe'].find(p => fs.existsSync(p));
const BASE = process.env.TEST_BASE || 'http://127.0.0.1:8899';
let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS | ' + name); }
  else { fail++; console.log('FAIL | ' + name + '  ' + (detail !== undefined ? JSON.stringify(detail) : '')); }
}

(async () => {
  const browser = await playwright.chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
  const ctx = await browser.newContext({ viewport: { width: 420, height: 800 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(String(e)));
  await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  await page.evaluate(() => { try { localStorage.removeItem('mc_rank_v1'); } catch (e) {} });

  const dom = await page.evaluate(() => ({
    queueScreen: !!document.getElementById('pvp-queue-select'),
    rankBadge: !!document.getElementById('rank-badge'),
    rankedCard: Array.from(document.querySelectorAll('#pvp-queue-select .playmode-card'))
      .some(b => /排位赛/.test(b.textContent) && /selectPvpQueue\('ranked'\)/.test(b.getAttribute('onclick') || '')),
    casualCard: Array.from(document.querySelectorAll('#pvp-queue-select .playmode-card'))
      .some(b => /休闲模式/.test(b.textContent) && /selectPvpQueue\('casual'\)/.test(b.getAttribute('onclick') || '')),
    pvpEntry: Array.from(document.querySelectorAll('#playmode-select .playmode-card'))
      .some(b => /破晓对战/.test(b.textContent) && /showPvpQueueSelect/.test(b.getAttribute('onclick') || '')),
    hasRanked: typeof window.RANKED === 'object'
  }));
  report('D1 排位/休闲选择屏与入口接线', dom.queueScreen && dom.rankBadge && dom.rankedCard && dom.casualCard && dom.pvpEntry && dom.hasRanked, dom);

  const tiers = await page.evaluate(() => {
    const f = window.RANKED.rankInfo;
    return [0, 99, 100, 299, 300, 900, 1300, 4600, 4700].map(p => { const r = f(p); return [p, r.tier, r.star]; });
  });
  const expected = [[0,'木板',1],[99,'木板',1],[100,'木板',2],[299,'木板',3],[300,'原石',1],
                    [900,'粗铁',1],[1300,'黄金',1],[4600,'基岩',1],[4700,'基岩',2]];
  report('D2 段位阈值：每星100分/前11阶3~5星/基岩无限星',
    JSON.stringify(tiers) === JSON.stringify(expected), tiers);

  const settle = await page.evaluate(() => {
    localStorage.setItem('mc_rank_v1', JSON.stringify({ points: 100, wins: 0, losses: 0, rankedGames: 0, kills: 0 }));
    const win = window.RANKED.settle(true, 2);
    const lose = window.RANKED.settle(false, 0);
    return { winDelta: win.delta, winPoints: win.data.points, winWins: win.data.wins,
             loseDelta: lose.delta, losePoints: lose.data.points, loseLosses: lose.data.losses,
             games: lose.data.rankedGames, kills: lose.data.kills };
  });
  report('D3 胜利+90+20/杀、失败-60，积分持久化',
    settle.winDelta === 130 && settle.winPoints === 230 && settle.winWins === 1 &&
    settle.loseDelta === -60 && settle.losePoints === 170 && settle.loseLosses === 1 &&
    settle.games === 2 && settle.kills === 2, settle);

  await page.evaluate(() => {
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    document.getElementById('playmode-select').classList.add('active');
  });
  await page.click('#playmode-select .playmode-pvp');
  await page.waitForTimeout(200);
  const queueActive = await page.evaluate(() => document.getElementById('pvp-queue-select').classList.contains('active'));
  await page.click('#pvp-queue-select .playmode-pvp');
  await page.waitForTimeout(350);
  const modeActive = await page.evaluate(() => document.getElementById('mode-select').classList.contains('active'));
  report('D4 点PVP→选排位/休闲→进入模式选择', queueActive && modeActive, { queueActive, modeActive });

  // v33.45 排位加分判定回归：服务端 queueType 权威 + AI 补位局同样计分 + 休闲局不计分
  const settleFlow = await page.evaluate(() => {
    const S = window.__game;
    const KEY = 'mc_rank_v1';
    function reset() { localStorage.removeItem(KEY); S.game = { myId: 'me', players: [] }; S.pvpQueueType = 'casual'; }
    function payload(over, result) {
      return Object.assign({
        mode: '1v1', isAIMode: false, queueType: 'ranked',
        results: [result || { id: 'me', name: 'me', isWinner: true, kills: 2, isAI: false, gems: 0 }]
      }, over || {});
    }
    reset();
    window.__onGameOverForTest(payload({ isAIMode: true, queueType: 'ranked' }));
    const aiRanked = JSON.parse(localStorage.getItem(KEY) || 'null');
    reset();
    window.__onGameOverForTest(payload({ isAIMode: false, queueType: 'casual' }));
    const casual = JSON.parse(localStorage.getItem(KEY) || 'null');
    reset();
    window.__onGameOverForTest(payload({ isAIMode: false, queueType: 'ranked' },
      { id: 'me', name: 'me', isWinner: false, kills: 0, isAI: false, gems: 0 }));
    const lose = JSON.parse(localStorage.getItem(KEY) || 'null');
    return { aiRanked, casual, lose };
  });
  report('D5 排位加分判定：AI补位计分 / 休闲不计分 / 失败扣分',
    settleFlow.aiRanked && settleFlow.aiRanked.points === 130 && settleFlow.aiRanked.kills === 2 &&
    settleFlow.casual === null &&
    settleFlow.lose && settleFlow.lose.points === 0 && settleFlow.lose.losses === 1,
    settleFlow);

  const srcRank = {
    srv: fs.readFileSync(path.join(__dirname, '..', 'mobile-app', 'www', 'js', 'local-server.js'), 'utf8'),
    game: fs.readFileSync(path.join(__dirname, '..', 'mobile-app', 'www', 'js', 'game.js'), 'utf8')
  };
  report('D6 服务端下发 queueType + 前端按服务端值结算',
    srcRank.srv.includes("queueType: room.queueType || 'casual',") &&
    srcRank.game.includes("var settledQueueType = data.queueType || State.pvpQueueType || 'casual';"),
    { srv: srcRank.srv.includes("queueType: room.queueType || 'casual',"),
      game: srcRank.game.includes("var settledQueueType = data.queueType || State.pvpQueueType || 'casual';") });

  report('D7 无页面 JS 错误', errs.length === 0, errs.slice(0, 3));
  await browser.close();
  console.log('===== v33.44 排位专项: ' + pass + ' PASS / ' + fail + ' FAIL =====');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
