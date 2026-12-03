/**
 * v32.57 GOS 群星璀璨 —— 关卡战斗（复用 PVP 棋盘）端到端测试
 * 验证：出战进入真实棋盘战斗 / 怪物数值与阵营 / 玩家正常摸牌 / 击杀结算 / 失败路径
 */
const fs = require('fs');

let playwright;
try { playwright = require('playwright-core'); }
catch (e) { playwright = require('C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/node_modules/playwright-core'); }

const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe'].find(p => fs.existsSync(p));
const BASE = process.env.TEST_BASE || 'http://127.0.0.1:8899';

let pass = 0, fail = 0;
const fails = [];
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS | ' + name + (detail ? ' | ' + detail : '')); }
  else { fail++; fails.push(name); console.log('FAIL | ' + name + (detail ? ' | ' + detail : '')); }
}

async function waitBattle(page, ms, prevRoom) {
  const t0 = Date.now();
  while (Date.now() - t0 < (ms || 8000)) {
    const b = await page.evaluate(() => {
      if (typeof window.__pveBattleInfo !== 'function') return null;
      const x = window.__pveBattleInfo();
      return x.mode === 'pve' && x.players.length ? x : null;
    });
    if (b && b.players.length) return b;
    await page.waitForTimeout(150);
  }
  return null;
}

async function currentRoomId(page) {
  return page.evaluate(() => ((window.__game && window.__game.game) || {}).roomId || 0);
}

// 清掉上一局残留的前端状态，避免 waitBattle 读到旧对局
async function resetStaleGame(page) {
  await page.evaluate(() => {
    if (window.__game) window.__game.game = { board: null, players: [], myHand: [], log: [] };
  });
}

// 把当前 PVE 房间取出来（测试钩子）
const ROOM_JS = `(() => {
  const rooms = window.LocalGameServer && window.LocalGameServer._lobby && window.LocalGameServer._lobby.rooms;
  if (!rooms) return null;
  let room = null;
  rooms.forEach(r => { if (r && r.state && r.state.mode === 'pve' && !r.state._gameOver) room = r; });
  return room;
})()`;

(async () => {
  const browser = await playwright.chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
  const ctx = await browser.newContext({ viewport: { width: 900, height: 480 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(String(e)));

  await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1500);

  // 全新存档 → 进入 GOS
  await page.evaluate(() => {
    window.__gosSkipStory = true; window.PVE.resetSave();
    window.PVE.enter();
    window.PVE.closeModal();
  });
  await page.waitForTimeout(400);

  /* ---------- K1~K5：出战 ---------- */
  await resetStaleGame(page);
  await page.evaluate(() => window.PVE.startStage('1-1'));
  const b = await waitBattle(page, 12000);
  report('K1 出战成功进入 PVP 棋盘战斗', !!b, b ? ('mode=' + b.mode + ' 单位=' + b.players.length) : 'timeout');
  if (b) {
    const allies = b.players.filter(p => p.team === 0);
    const foes = b.players.filter(p => p.team === 1);
    report('K2 阵营划分：小队 team0 / 怪物 team1', allies.length >= 1 && foes.length === 6,
      allies.length + ' 人 vs ' + foes.length + ' 怪');
    const z = foes.filter(p => p.characterId === 'mob_zombie');
    const s = foes.filter(p => p.characterId === 'mob_skeleton');
    report('K3 僵尸×4（血68 攻7 距离1）', z.length === 4 && z.every(p => p.maxHp === 68 && p.attack === 7 && p.attackRange === 1),
      z.length + ' 只 ' + (z[0] ? (z[0].maxHp + '/' + z[0].attack + '/' + z[0].attackRange) : ''));
    report('K4 骷髅×2（血41 攻9 距离3）', s.length === 2 && s.every(p => p.maxHp === 41 && p.attack === 9 && p.attackRange === 3),
      s.length + ' 只 ' + (s[0] ? (s[0].maxHp + '/' + s[0].attack + '/' + s[0].attackRange) : ''));
    report('K5 玩家操控小队首位且有手牌', b.myId === allies[0].id && b.myHand > 0, 'myHand=' + b.myHand);
    report('K6 怪物无手牌（只走位/攻击，不打牌）', foes.every(p => (p.handCount || 0) === 0));
    report('K7 棋盘战斗界面处于激活状态', b.screenActive === true);
    report('K8 玩家先手', b.players[0].id === b.myId, 'turn=' + b.turn);
  } else {
    ['K2', 'K3', 'K4', 'K5', 'K6', 'K7', 'K8'].forEach(k => report(k + '（依赖开局）', false, 'skip'));
  }

  /* ---------- K9：真实结束回合，引擎推进到 AI ---------- */
  const advanced = await page.evaluate(async () => {
    const g = window.__game && window.__game.game;
    if (!g) return { err: 'no state' };
    const before = g.currentPlayerId;
    const btn = document.getElementById('end-turn-btn');
    if (btn) btn.click();
    await new Promise(r => setTimeout(r, 1400));
    return { before, after: (window.__game.game || {}).currentPlayerId };
  }).catch(e => ({ err: String(e) }));
  report('K9 结束回合后轮转给其他单位（AI 接管）',
    !advanced.err && advanced.after && advanced.after !== advanced.before, JSON.stringify(advanced));

  /* ---------- K10：击破全部怪物 → 自动结算 ---------- */
  const before = await page.evaluate(() => {
    const s = window.PVE.state();
    return { em: s.emeralds, dia: s.diamonds };
  });
  const killed = await page.evaluate((js) => {
    const room = eval(js);
    if (!room) return { ok: false, err: 'no room' };
    room.state.players.forEach(p => { if (p.team === 1) { p.hp = 0; p.alive = false; } });
    window.LocalGameServer._test.checkGameOver(room);
    return { ok: true, winner: room.state.winner };
  }, ROOM_JS);
  report('K10 怪物全灭判定胜利', killed.ok && killed.winner === 'players', JSON.stringify(killed));

  await page.waitForTimeout(1800);
  const after = await page.evaluate(() => {
    const s = window.PVE.state();
    const m = document.getElementById('pve-modal');
    const body = document.getElementById('pve-modal-body');
    return {
      em: s.emeralds, dia: s.diamonds, cleared: !!s.cleared['1-1'],
      modalShown: m ? getComputedStyle(m).display !== 'none' : false,
      text: body ? body.textContent.replace(/\s+/g, ' ') : ''
    };
  });
  report('K11 战斗结束自动弹出 GOS 结算面板', after.modalShown && /通关/.test(after.text), after.text.slice(0, 80));
  report('K12 首通奖励到账：绿宝石 +50 / 钻石 +10',
    after.em - before.em === 50 && after.dia - before.dia === 10,
    (after.em - before.em) + '绿 / ' + (after.dia - before.dia) + '钻');
  report('K13 关卡通关记录写入存档', after.cleared === true);

  /* ---------- K14：返回星门 ---------- */
  const back = await page.evaluate(() => {
    window.PVE.leaveBattle();
    return {
      gos: document.getElementById('gos-home').classList.contains('active'),
      game: document.getElementById('game-screen').classList.contains('active')
    };
  });
  await page.waitForTimeout(300);
  report('K14 返回星门（gos-home 激活 / 战斗界面关闭）', back.gos && !back.game, JSON.stringify(back));

  /* ---------- K15~K16：失败路径 ---------- */
  await resetStaleGame(page);
  await page.evaluate(() => window.PVE.startStage('1-1'));
  const b2 = await waitBattle(page, 12000);
  report('K15 可再次出战（重复挑战）', !!b2, b2 ? 'units=' + b2.players.length : 'timeout');

  const lose = await page.evaluate((js) => {
    const room = eval(js);
    if (!room) return { ok: false, err: 'no room' };
    room.state.players.forEach(p => { if (p.team === 0) { p.hp = 0; p.alive = false; } });
    window.LocalGameServer._test.checkGameOver(room);
    return { ok: true, winner: room.state.winner };
  }, ROOM_JS);
  await page.waitForTimeout(1800);
  const loseUi = await page.evaluate(() => {
    const m = document.getElementById('pve-modal');
    const body = document.getElementById('pve-modal-body');
    return {
      shown: m ? getComputedStyle(m).display !== 'none' : false,
      text: body ? body.textContent.replace(/\s+/g, ' ') : ''
    };
  });
  report('K16 小队全灭 → 失败结算（无奖励、可再来）',
    lose.ok && lose.winner === 'enemies' && loseUi.shown && /全灭/.test(loseUi.text) && /再次挑战/.test(loseUi.text),
    JSON.stringify(lose.winner) + ' | ' + loseUi.text.slice(0, 60));

  const noErr = errs.filter(e => !/favicon|AudioContext|NotAllowedError/i.test(e));
  report('K17 全程无 JS 报错', noErr.length === 0, noErr.slice(0, 2).join(' | '));

  await browser.close();
  console.log('\n===== GOS BATTLE: ' + pass + ' PASS / ' + fail + ' FAIL =====');
  if (fails.length) console.log('FAILED: ' + fails.join(', '));
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('FATAL', e); process.exit(1); });
