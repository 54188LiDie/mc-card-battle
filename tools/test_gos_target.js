/**
 * v32.58 GOS 目标选择修复 + 兑换码 —— 回归测试
 *  1) 兑换码「GOS群星璀璨」→ 676767 绿宝石；重复/非法/空码拒绝
 *  2) 目标选择数据判定：敌人可打、队友不可打（GOS 无友伤）、超射程给明确原因
 *  3) 重绘丢失高亮后，点击敌人依然生效（旧 bug：className 覆盖 targetable 就点不动）
 *  4) 服务端 isSameTeam / halo 已纳入 pve（AOE 不再误伤队友）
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
const ROOT = path.resolve(__dirname, '..');

let pass = 0, fail = 0;
const fails = [];
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS | ' + name + (detail ? ' | ' + detail : '')); }
  else { fail++; fails.push(name); console.log('FAIL | ' + name + (detail ? ' | ' + detail : '')); }
}

async function waitBattle(page, ms) {
  const t0 = Date.now();
  while (Date.now() - t0 < (ms || 12000)) {
    const b = await page.evaluate(() => {
      if (typeof window.__pveBattleInfo !== 'function') return null;
      const x = window.__pveBattleInfo();
      return x.mode === 'pve' && x.players.length ? x : null;
    });
    if (b) return b;
    await page.waitForTimeout(150);
  }
  return null;
}

// 等玩家自己回合（PVE 里 AI 队友/怪物会先行动）
async function waitMyTurn(page, ms) {
  const t0 = Date.now();
  while (Date.now() - t0 < (ms || 20000)) {
    const ok = await page.evaluate(() => {
      const g = window.__game && window.__game.game;
      return !!(g && g.currentPlayerId === g.myId);
    });
    if (ok) return true;
    await page.waitForTimeout(200);
  }
  return false;
}

(async () => {
  /* ---------- 静态断言 ---------- */
  const srv = fs.readFileSync(path.join(ROOT, 'mobile-app/www/js/local-server.js'), 'utf8');
  const gameSrc = fs.readFileSync(path.join(ROOT, 'mobile-app/www/js/game.js'), 'utf8');
  const pveSrc = fs.readFileSync(path.join(ROOT, 'mobile-app/www/js/pve.js'), 'utf8');

  const sameTeamBlock = srv.slice(srv.indexOf('function isSameTeam'), srv.indexOf('function isSameTeam') + 500);
  report('S1 服务端 isSameTeam 已纳入 pve', /state\.mode === 'pve'/.test(sameTeamBlock),
    sameTeamBlock.replace(/\s+/g, ' ').slice(0, 120));
  report('S2 光环 halo 改用 isSameTeam（GOS 可奶队友）',
    /case 'halo':[\s\S]{0,400}isSameTeam\(state, player, target\)/.test(srv));
  report('S3 renderPieces 不再整体覆盖高亮类',
    gameSrc.includes('_hlKeep') && gameSrc.includes('targetable|highlight|skill-target'));
  report('S4 普攻判定改为数据驱动 checkAttackTarget',
    gameSrc.includes('function checkAttackTarget') && gameSrc.includes('const atkChk = checkAttackTarget(playerId)'));
  report('S5 重绘后自动补回目标高亮', gameSrc.includes('function scheduleTargetHighlightRefresh'));
  report('S6 兑换码已注册（676767 绿宝石）',
    pveSrc.includes("'GOS群星璀璨': { emeralds: 676767"));

  /* ---------- 浏览器 ---------- */
  const browser = await playwright.chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
  const ctx = await browser.newContext({ viewport: { width: 900, height: 480 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(String(e)));

  await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1500);

  await page.evaluate(() => {
    const sp = document.getElementById('splash-overlay');
    if (sp) sp.style.display = 'none';
    window.__gosSkipStory = true; window.PVE.resetSave();
    window.PVE.enter();
    window.PVE.closeModal();
  });
  await page.waitForTimeout(500);
  await page.evaluate(() => { window.PVE.closeModal(); });

  /* ---------- C：兑换码 ---------- */
  const ui = await page.evaluate(() => {
    window.PVE.openRedeem();
    return {
      modal: document.getElementById('pve-modal').style.display !== 'none',
      hasInput: !!document.getElementById('pve-redeem-input'),
      hasBtn: /兑换/.test((document.getElementById('pve-modal-body') || {}).textContent || '')
    };
  });
  report('C1 顶栏兑换入口可打开兑换弹窗', ui.modal && ui.hasInput && ui.hasBtn, JSON.stringify(ui));
  await page.evaluate(() => window.PVE.closeModal());

  const redeem = await page.evaluate(() => {
    const before = window.PVE.state().emeralds;
    const a = window.PVE.redeem('GOS 群星璀璨');        // 带空格写法
    const mid = window.PVE.state().emeralds;
    const b = window.PVE.redeem('gos群星璀璨');          // 重复兑换
    const c = window.PVE.redeem('完全没有这个码');
    const d = window.PVE.redeem('   ');
    const dia = window.PVE.state().diamonds;
    return { before, mid, dia, a, b, c, d, after: window.PVE.state().emeralds };
  });
  report('C2 兑换码「GOS群星璀璨」→ 绿宝石 +676767',
    redeem.a.ok === true && redeem.mid - redeem.before === 676767, (redeem.mid - redeem.before) + ' 绿宝石');
  report('C3 奖励后弹窗显示兑换成功', await page.evaluate(() => /兑换成功/.test((document.getElementById('pve-modal-body') || {}).textContent || '')));
  report('C4 同一码不能重复兑换',
    redeem.b.ok === false && redeem.b.reason === 'used', JSON.stringify(redeem.b));
  report('C5 非法兑换码被拒绝', redeem.c.ok === false && redeem.c.reason === 'invalid');
  report('C6 空兑换码被拒绝', redeem.d.ok === false && redeem.d.reason === 'empty');
  report('C7 兑换不影响钻石', redeem.dia === 0, 'dia=' + redeem.dia);
  await page.evaluate(() => window.PVE.closeModal());

  /* ---------- 进入 PVE 战斗 ---------- */
  await page.evaluate(() => window.PVE.closeModal());
  await page.evaluate(() => window.PVE.startStage('1-1'));
  const b = await waitBattle(page, 15000);
  report('B1 出战进入 PVE 棋盘战斗（2 人小队 + 6 只怪）',
    !!b && b.players.length === 8 && b.mode === 'pve',
    b ? ('mode=' + b.mode + ' 单位=' + b.players.length) : 'no battle');
  const myTurn = await waitMyTurn(page, 25000);
  report('B2 轮到玩家行动', myTurn);

  /* ---------- T：目标判定（数据层） ---------- */
  const chk = await page.evaluate(() => {
    const g = window.__game.game;
    const me = g.players.find(p => p.id === g.myId);
    const mate = g.players.find(p => p.id !== me.id && p.team === me.team && p.alive);
    const foe = g.players.find(p => p.team !== me.team && p.alive);
    const C = window.__targetChk;
    // 把敌人挪远 6 格，确保超出普攻射程（PVE 里怪物会主动贴上来）
    const farOld = { x: foe.position.x, y: foe.position.y };
    foe.position = { x: Math.min(7, me.position.x + 6), y: me.position.y };
    const far = C.attack(foe.id);
    foe.position = farOld;

    const foeOld = { x: foe.position.x, y: foe.position.y };
    foe.position = { x: me.position.x + 1, y: me.position.y };
    const near = C.attack(foe.id);
    foe.position = foeOld;

    let mateChk = null;
    if (mate) {
      const mateOld = { x: mate.position.x, y: mate.position.y };
      mate.position = { x: me.position.x - 1, y: me.position.y };
      mateChk = C.attack(mate.id);
      mate.position = mateOld;
    }
    return { range: me.attackRange, far, near, mateChk, hasMate: !!mate };
  });
  report('T1 射程内敌人 → 可攻击', chk.near && chk.near.ok === true, JSON.stringify(chk.near));
  report('T2 超出射程 → 拒绝并说明距离',
    chk.far && chk.far.ok === false && /距离 \d+ 格，超出普攻射程/.test(chk.far.reason), JSON.stringify(chk.far));
  report('T3 GOS 里队友不可被普攻指定（无友伤）',
    chk.hasMate && chk.mateChk && chk.mateChk.ok === false && /队友之间不会造成伤害/.test(chk.mateChk.reason),
    JSON.stringify(chk.mateChk));

  /* ---------- T4~T6：重绘丢失高亮后依然能点 ---------- */
  const setup = await page.evaluate(() => {
    const g = window.__game.game;
    const me = g.players.find(p => p.id === g.myId);
    const foe = g.players.find(p => p.team !== me.team && p.alive);
    window.__T = { foeId: foe.id, old: { x: foe.position.x, y: foe.position.y } };
    foe.position = { x: me.position.x + 1, y: me.position.y };
    if (typeof window.setActionMode === 'function') window.setActionMode('attack');
    return { mode: window.__game.actionMode, foeId: foe.id };
  });
  report('T4 点击「普攻」进入选目标模式', setup.mode === 'attack', 'mode=' + setup.mode);

  await page.waitForTimeout(120);
  const hl1 = await page.evaluate(() => document.querySelectorAll('.piece.targetable').length);
  report('T5 选目标时敌人被高亮', hl1 >= 1, 'targetable=' + hl1);

  // 模拟重绘：把高亮类全删掉（旧版 renderPieces 每次同步都会这样）
  await page.evaluate(() => {
    document.querySelectorAll('.piece.targetable').forEach(el => el.classList.remove('targetable'));
  });
  const hl2 = await page.evaluate(() => document.querySelectorAll('.piece.targetable').length);

  const clicked = await page.evaluate(() => {
    const el = document.getElementById('piece-' + window.__T.foeId);
    if (!el) return { err: 'no piece el' };
    el.click();
    return { mode: window.__game.actionMode, toast: (document.getElementById('toast') || {}).textContent || '' };
  });
  report('T6 高亮被抹掉后点击敌人仍然生效（不再"点了没反应"）',
    !clicked.err && clicked.mode !== 'attack' && !/请点击高亮/.test(clicked.toast),
    '删前=' + hl1 + ' 删后=' + hl2 + ' 点击后mode=' + clicked.mode + ' toast=' + clicked.toast);

  /* ---------- T7：点队友给明确提示 ---------- */
  const mateClick = await page.evaluate(() => {
    const g = window.__game.game;
    const me = g.players.find(p => p.id === g.myId);
    const mate = g.players.find(p => p.id !== me.id && p.team === me.team && p.alive);
    if (!mate) return { skip: true };
    const old = { x: mate.position.x, y: mate.position.y };
    mate.position = { x: me.position.x - 1, y: me.position.y };
    if (typeof window.setActionMode === 'function') window.setActionMode('attack');
    const el = document.getElementById('piece-' + mate.id);
    if (el) el.click();
    const out = { mode: window.__game.actionMode, toast: (document.getElementById('toast') || {}).textContent || '' };
    mate.position = old;
    return out;
  });
  report('T7 点队友时提示「队友之间不会造成伤害」且不发出攻击',
    !mateClick.skip && /队友之间不会造成伤害/.test(mateClick.toast) && mateClick.mode === 'attack',
    JSON.stringify(mateClick));

  report('Z1 无 JS 运行时错误', errs.length === 0, errs.slice(0, 2).join(' | '));

  await browser.close();
  console.log('');
  console.log('========== v32.58 目标选择/兑换码: ' + pass + '/' + (pass + fail) + ' ==========');
  if (fails.length) { console.log('失败项:'); fails.forEach(f => console.log('  - ' + f)); process.exit(1); }
})();
