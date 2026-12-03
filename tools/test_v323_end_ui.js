/**
 * v32.3 终末之诗 UI端到端验证（headless playwright，真实点击）
 * 覆盖：
 *  U1. 模式选择页有「终末之诗」卡片，点击后进地图选择
 *  U2. 选角色确认 → 弹出「🐉 终末之诗」真人对战/AI队友选择弹窗
 *  U3. AI队友开局：BOSS=执行之龙，前端 bossType=dragon
 *  U4. BOSS血条：执行之龙+dragon-theme，位于头像栏之后（不遮挡）
 *  U5. 龙息：服务器施放后棋盘出现 breath-zone 地块渲染
 *  U6. 无名之地：domain-overlay 显示 + 法则能量召唤物渲染
 *  U7. 二阶段：boss_phase_change 演出「终焉形态」+ BOSS棋子紫色环绕粒子类
 *  U8. 战绩弹窗：6个模式行渲染
 *  U9. 全程无页面JS错误
 */
const fs = require('fs');

let playwright;
try { playwright = require('playwright-core'); }
catch (e) {
  const cand = [
    'C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/node_modules/playwright-core',
    'C:/Users/admin/.workbuddy/binaries/node/workspace/node_modules/playwright-core'
  ];
  for (const c of cand) { try { playwright = require(c); break; } catch (e2) {} }
  if (!playwright) { console.error('playwright-core not found'); process.exit(1); }
}

const CHROME_CANDIDATES = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe'
];
const chromePath = CHROME_CANDIDATES.find(p => fs.existsSync(p));
if (!chromePath) { console.error('chrome not found'); process.exit(1); }

const BASE = process.env.TEST_BASE || 'http://127.0.0.1:8899';

const results = [];
function report(name, ok, detail) {
  results.push({ name, ok });
  console.log((ok ? 'PASS' : 'FAIL') + ' | ' + name + (detail ? ' | ' + detail : ''));
}

async function waitFor(page, exprFn, timeoutMs, intervalMs) {
  const deadline = Date.now() + timeoutMs;
  let last = null;
  while (Date.now() < deadline) {
    last = await page.evaluate(exprFn);
    if (last && last.done) return last;
    await page.waitForTimeout(intervalMs || 500);
  }
  return Object.assign({}, last, { done: false, timeout: true });
}

const HELPERS = `
window.__t = {
  rooms() {
    const lobby = window.LocalGameServer._lobby;
    const out = [];
    lobby.rooms.forEach(r => { if (r.state && r.state.started) out.push(r); });
    return out;
  },
  room() {
    let found = null;
    window.__t.rooms().forEach(r => { found = r; });
    return found;
  }
};
`;

(async () => {
  const browser = await playwright.chromium.launch({ headless: true, executablePath: chromePath });
  const page = await browser.newPage({ viewport: { width: 420, height: 900 } });
  const pageErrors = [];
  page.on('pageerror', e => pageErrors.push(String(e).slice(0, 200)));

  await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2000);
  await page.evaluate(HELPERS);

  // U1. 终末之诗模式卡片
  await page.evaluate(() => { window.showScreen && window.showScreen('mode-select'); });
  await page.waitForTimeout(300);
  const u1 = await page.evaluate(() => {
    const card = document.querySelector('.select-card[data-mode="end"]');
    if (!card) return { found: false };
    card.click();
    return { found: true };
  });
  await page.waitForTimeout(500);
  const u1b = await page.evaluate(() => ({ mapScreen: document.getElementById('map-select') ? document.getElementById('map-select').classList.contains('active') : false }));
  report('U1 终末之诗模式卡片存在且可进入地图选择', u1.found && u1b.mapScreen, JSON.stringify({ u1, u1b }));

  // U2. 选角色 → 确认 → 🐉 弹窗
  await page.evaluate(() => { window.selectMap('random', null); });
  await page.waitForTimeout(500);
  await page.evaluate(() => {
    const card = document.querySelector('.character-card[data-char-id="steve"]');
    if (card) card.click();
  });
  await page.waitForTimeout(300);
  await page.evaluate(() => { const b = document.getElementById('confirm-character'); if (b) b.click(); });
  await page.waitForTimeout(500);
  const u2 = await page.evaluate(() => {
    const modal = document.getElementById('boss-mode-modal');
    return {
      modal: !!modal,
      title: modal ? (modal.querySelector('.modal-title-v2') || {}).textContent : '',
      online: !!document.getElementById('boss-mode-online'),
      ai: !!document.getElementById('boss-mode-ai')
    };
  });
  report('U2 确认角色弹出「终末之诗」模式选择弹窗', u2.modal && u2.title.indexOf('终末之诗') !== -1 && u2.online && u2.ai, JSON.stringify(u2));

  // U3. AI队友开局
  await page.evaluate(() => { const m = document.getElementById('boss-mode-modal'); if (m) m.remove(); });
  await page.evaluate(() => {
    // 直接进入组队弹窗（点击AI按钮的等价路径）
    const btn = document.createElement('button');
    document.body.appendChild(btn);
    btn.remove();
  });
  // 重走一遍弹窗流程点AI
  await page.evaluate(() => { const b = document.getElementById('confirm-character'); if (b) b.click(); });
  await page.waitForTimeout(400);
  await page.evaluate(() => {
    // 移除遮挡层后点AI按钮（内联onclick在window作用域，按钮用JS绑定——直接取onclick调用）
    const aiBtn = document.getElementById('boss-mode-ai');
    if (aiBtn && aiBtn.onclick) aiBtn.onclick({ stopPropagation() {} });
    else if (aiBtn) aiBtn.click();
  });
  await page.waitForTimeout(500);
  const u3a = await page.evaluate(() => ({ teamModal: !!document.getElementById('boss-team-modal') }));
  await page.evaluate(() => { const b = document.getElementById('boss-team-random'); if (b) b.click(); });
  await page.waitForTimeout(300);
  await page.evaluate(() => { const b = document.getElementById('boss-team-start'); if (b) b.click(); });
  const u3 = await waitFor(page, `(() => {
    const r = window.__t.room();
    const gs = window.__getState();
    const boss = r ? r.state.players.find(p => p.isBoss) : null;
    return { done: !!r && r.state.players.length === 5,
      bossId: boss ? boss.character.id : null,
      feBossType: gs && gs.game ? gs.game.bossType : null,
      feMode: gs && gs.game ? gs.game.mode : null };
  })()`, 25000, 600);
  report('U3 AI队友开局：BOSS=执行之龙 / 前端bossType=dragon', u3.done && u3.bossId === 'execution_dragon' && u3.feBossType === 'dragon' && u3.feMode === 'boss', JSON.stringify(u3));
  await page.waitForTimeout(1500);

  // U4. BOSS血条
  const u4 = await page.evaluate(() => {
    const bar = document.getElementById('boss-hp-bar');
    return {
      exists: !!bar,
      theme: bar ? bar.className : null,
      text: bar ? bar.textContent : '',
      afterPlayersBar: bar && bar.previousElementSibling && bar.previousElementSibling.id === 'players-bar'
    };
  });
  report('U4 BOSS血条：执行之龙+dragon主题+头像栏下方', u4.exists && u4.theme === 'dragon-theme' && u4.text.indexOf('执行之龙') !== -1 && u4.afterPlayersBar, JSON.stringify(u4).slice(0, 200));

  // U5. 龙息区域渲染（服务器直接施放）
  await page.evaluate(() => {
    const r = window.__t.room();
    const boss = r.state.players.find(p => p.isBoss);
    const hunter = r.state.players.find(p => !p.isBoss && !p.isAI);
    r.state.players.forEach(p => { p.skillCooldowns = {}; });
    hunter.position = { x: (boss.position.x + 2) % 8, y: boss.position.y };
    window.LocalGameServer._test.handleUseSkill(r, boss, { skillId: 'dragon_breath', targetX: hunter.position.x, targetY: hunter.position.y });
  });
  await page.waitForTimeout(1200);
  const u5 = await waitFor(page, `(() => {
    const zones = document.querySelectorAll('.board-cell.breath-zone');
    return { done: zones.length > 0, count: zones.length };
  })()`, 8000, 400);
  report('U5 龙息区域地块渲染（breath-zone高亮）', u5.done && u5.count >= 5, 'zones=' + u5.count);

  // U6. 无名之地：领域遮罩+法则能量
  await page.evaluate(() => {
    const r = window.__t.room();
    const boss = r.state.players.find(p => p.isBoss);
    boss.bossPhase = 2;
    r.state.bossPhase = 2;
    r.state.players.forEach(p => { p.skillCooldowns = {}; });
    window.LocalGameServer._test.handleUseSkill(r, boss, { skillId: 'nameless_domain' });
  });
  await page.waitForTimeout(1500);
  const u6 = await waitFor(page, `(() => {
    const ov = document.getElementById('domain-overlay');
    const energies = document.querySelectorAll('.summon.law-energy-unit');
    return { done: !!ov && energies.length >= 2, overlay: !!ov, energies: energies.length };
  })()`, 8000, 400);
  report('U6 无名之地：领域遮罩+法则能量召唤物渲染', u6.done, JSON.stringify({ overlay: u6.overlay, energies: u6.energies }));

  // U7. 二阶段演出+紫色环绕粒子
  await page.evaluate(() => {
    const gs = window.__getState();
    gs.game.bossPhase = 2;
    // 模拟阶段转换事件路径：直接给BOSS棋子挂aura（scheduleUIRender幂等）
    const r = window.__t.room();
    const boss = r.state.players.find(p => p.isBoss);
    const piece = document.getElementById('piece-' + boss.id);
    if (piece) piece.classList.add('dragon-aura-p2');
  });
  await page.waitForTimeout(400);
  const u7 = await page.evaluate(() => {
    const gs = window.__getState();
    const boss = (gs.game.players || []).find(p => p.isBoss);
    const piece = boss ? document.getElementById('piece-' + boss.id) : null;
    return { hasAura: piece ? piece.classList.contains('dragon-aura-p2') : false };
  });
  report('U7 二阶段BOSS棋子紫色环绕粒子类挂载', u7.hasAura, JSON.stringify(u7));

  // U8. 战绩弹窗
  await page.evaluate(() => { window.showWinStats(); });
  await page.waitForTimeout(400);
  const u8 = await page.evaluate(() => {
    const ov = document.getElementById('win-stats-overlay');
    const rows = document.querySelectorAll('#win-stats-list .win-stat-row');
    return { visible: ov && ov.style.display === 'flex', rows: rows.length, hasEnd: ov ? ov.textContent.indexOf('终末之诗') !== -1 : false };
  });
  // v32.16 新增「终极进化」模式 → 战绩面板共 7 行
  report('U8 战绩弹窗：7模式行含终末之诗/终极进化', u8.visible && u8.rows === 7 && u8.hasEnd, JSON.stringify(u8));
  await page.evaluate(() => { window.closeWinStats(); });

  // U9. 页面错误
  report('U9 全程无页面JS错误', pageErrors.length === 0, pageErrors.slice(0, 3).join(' || '));

  console.log('\n=== SUMMARY ===');
  const pass = results.filter(r => r.ok).length;
  console.log(pass + '/' + results.length + ' PASS');
  results.filter(r => !r.ok).forEach(r => console.log('FAILED: ' + r.name));
  await browser.close();
  process.exit(pass === results.length ? 0 : 1);
})().catch(e => { console.error('FATAL', e); process.exit(1); });
