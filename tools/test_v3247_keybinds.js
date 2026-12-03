/**
 * v32.47 键位设置 + 性能优化 —— 真实 UI 验证
 * 覆盖：编辑器开关/拖拽移动/缩放/旋转/持久化/方案槽切换/技能栏重建恢复/性能CSS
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

const HELPERS = `
window.__t = {
  room() { let f = null; window.LocalGameServer._lobby.rooms.forEach(r => { if (r.state && r.state.started && r.state.mode === '1v1') f = r; }); return f; },
  me(room) { return room.state.players.find(p => !p.isAI); }
};
`;

async function waitFor(page, expr, timeoutMs, intervalMs) {
  const deadline = Date.now() + timeoutMs; let last = null;
  while (Date.now() < deadline) {
    last = await page.evaluate(expr);
    if (last && last.done) return last;
    await page.waitForTimeout(intervalMs || 350);
  }
  return Object.assign({}, last, { done: false, timeout: true });
}

(async () => {
  const browser = await playwright.chromium.launch({
    executablePath: chromePath,
    args: ['--no-sandbox', '--disable-web-security']
  });
  const ctx = await browser.newContext({ viewport: { width: 850, height: 400 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  page.on('pageerror', e => report('P0 页面无JS错误', false, String(e)));

  // —— 开局 ——
  await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1600);
  await page.evaluate(() => {
    localStorage.removeItem('pkzs_keybind_slots_v1');
    let owned = [];
    try { owned = JSON.parse(localStorage.getItem('mc_characters') || '[]'); } catch (e) {}
    if (!owned.includes('sha')) owned.push('sha');
    localStorage.setItem('mc_characters', JSON.stringify(owned));
  });
  await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2000);
  await page.evaluate(HELPERS);

  await page.evaluate(() => { window.selectMode('1v1', null); });
  await page.waitForTimeout(450);
  await page.evaluate(() => { window.selectMap('random', null); });
  await page.waitForTimeout(300);
  await page.evaluate(() => { document.querySelectorAll('.modal-overlay-v2').forEach(el => el.remove()); });
  await page.waitForTimeout(200);
  await page.click('.character-card[data-char-id="sha"]');
  await page.waitForTimeout(200);
  await page.evaluate(() => { window.confirmCharacter(); });
  await page.waitForTimeout(200);
  await page.evaluate(() => { window.startGame(true); });
  const ready = await waitFor(page, `(() => {
    const r = window.__t.room();
    return { done: !!r && r.state.started };
  })()`, 25000, 500);
  report('S1 开局成功', !!ready.done);
  await page.waitForTimeout(1500);
  await page.evaluate(() => { document.querySelectorAll('.modal-overlay-v2').forEach(el => el.remove()); });

  // S2 编辑器开关
  await page.evaluate(() => { window.Keybinds.toggle(); });
  await page.waitForTimeout(300);
  let st = await page.evaluate(() => ({
    active: window.Keybinds.isActive(),
    overlayVisible: document.getElementById('kb-edit-overlay') && document.getElementById('kb-edit-overlay').style.display === 'block',
    bodyCls: document.body.classList.contains('kb-editing'),
    kbCount: document.querySelectorAll('[data-kb]').length
  }));
  report('S2 编辑器打开+按键标记(data-kb≥5)', st.active && st.overlayVisible && st.bodyCls && st.kbCount >= 5, JSON.stringify(st));

  // S3 拖拽移动普攻按钮
  const rect = await page.evaluate(() => {
    const r = document.getElementById('btn-attack').getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  await page.mouse.move(rect.x, rect.y);
  await page.mouse.down();
  await page.mouse.move(rect.x - 60, rect.y - 30, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(200);
  let t1 = await page.evaluate(() => {
    const tr = document.getElementById('btn-attack').style.transform;
    const saved = JSON.parse(localStorage.getItem('pkzs_keybind_slots_v1') || '{}');
    const k = saved.slots && saved.slots[saved.active] && saved.slots[saved.active]['id:btn-attack'];
    return { tr, saved: k, sel: document.getElementById('btn-attack').classList.contains('kb-selected') };
  });
  report('S3 拖拽移动+选中+自动保存', /translate\(-60px,\s*-30px\)/.test(t1.tr) && t1.sel && t1.saved && t1.saved.dx === -60 && t1.saved.dy === -30, JSON.stringify(t1));

  // S4 缩放+旋转滑杆
  await page.evaluate(() => {
    const s = document.getElementById('kb-s-slider');
    s.value = '1.3'; s.dispatchEvent(new Event('input'));
    const r = document.getElementById('kb-r-slider');
    r.value = '-12'; r.dispatchEvent(new Event('input'));
  });
  await page.waitForTimeout(150);
  let t2 = await page.evaluate(() => document.getElementById('btn-attack').style.transform);
  report('S4 缩放1.3/旋转-12°应用', t2.includes('scale(1.3)') && t2.includes('rotate(-12deg)'), t2);

  // S5 关闭编辑器后按钮恢复可点击、变换保留
  await page.evaluate(() => { window.Keybinds.toggle(false); });
  await page.waitForTimeout(200);
  let t3 = await page.evaluate(() => ({
    editing: window.Keybinds.isActive(),
    tr: document.getElementById('btn-attack').style.transform,
    btnClickable: getComputedStyle(document.getElementById('btn-attack')).pointerEvents !== 'none'
  }));
  report('S5 退出编辑器：布局保留+按钮可点', !t3.editing && t3.tr.includes('scale(1.3)') && t3.btnClickable, JSON.stringify(t3));

  // S6 方案槽：切换方案2=空布局（复位），切回方案1=恢复
  await page.evaluate(() => { window.Keybinds.toggle(); });
  await page.waitForTimeout(150);
  await page.evaluate(() => { window.Keybinds.setSlot(2); });
  await page.waitForTimeout(200);
  const empty = await page.evaluate(() => document.getElementById('btn-attack').style.transform || '(none)');
  await page.evaluate(() => { window.Keybinds.setSlot(1); });
  await page.waitForTimeout(200);
  const back = await page.evaluate(() => document.getElementById('btn-attack').style.transform);
  await page.evaluate(() => { window.Keybinds.toggle(false); });
  report('S6 方案槽切换：方案2复位/方案1恢复', (empty === '(none)' || empty === '') && back.includes('scale(1.3)'), 'empty=' + empty + ' back=' + back);

  // S7 技能栏重建后布局恢复（普攻按钮不在技能栏，用技能按钮测：先给技能1设布局，触发 renderSkillBar 重建）
  const sk = await page.evaluate(() => {
    const btn = document.querySelector('#skills-bar .skill-btn[data-skill-id]');
    if (!btn) return { err: 'no skill btn' };
    const id = btn.dataset.skillId;
    window.Keybinds.toggle();
    const r = btn.getBoundingClientRect();
    return { id, cx: r.left + r.width / 2, cy: r.top + r.height / 2 };
  });
  let s7ok = false, s7detail = sk.err || '';
  if (!sk.err) {
    await page.mouse.move(sk.cx, sk.cy);
    await page.mouse.down();
    await page.mouse.move(sk.cx + 10, sk.cy - 20, { steps: 6 });
    await page.mouse.up();
    await page.evaluate(() => { window.Keybinds.toggle(false); });
    // 模拟技能栏重建后 inline 丢失 → applyAll 按 skillId 恢复
    await page.evaluate((skillId) => {
      const b = document.querySelector('#skills-bar .skill-btn[data-skill-id="' + skillId + '"]');
      if (b) b.style.transform = ''; // 模拟重建后 inline 丢失
      window.Keybinds.applyAll();
    }, sk.id);
    const s7 = await page.evaluate((skillId) => {
      const b = document.querySelector('#skills-bar .skill-btn[data-skill-id="' + skillId + '"]');
      return b ? b.style.transform : '(gone)';
    }, sk.id);
    s7ok = s7.includes('translate(10px, -20px)');
    s7detail = s7;
  }
  report('S7 技能按钮布局按 skillId 恢复', s7ok, s7detail);

  // S8 性能CSS
  const perf = await page.evaluate(() => {
    const cs = (sel, prop) => { const el = document.querySelector(sel); return el ? getComputedStyle(el)[prop] : null; };
    return {
      wrapperWC: cs('#board-wrapper', 'willChange'),
      piecesTz: cs('.pieces-layer', 'transform'),
      pieceTz: cs('.piece', 'transform'),
      cellContain: cs('.board-cell', 'contain')
    };
  });
  report('S8 性能优化CSS生效', perf.wrapperWC === 'transform' && (perf.piecesTz || '').includes('matrix') && (perf.pieceTz || '').includes('matrix') && perf.cellContain !== 'none', JSON.stringify(perf));

  // S9 长按方案槽=存入（方案3）
  await page.evaluate(() => { window.Keybinds.toggle(); });
  await page.waitForTimeout(150);
  const slot3 = await page.evaluate(() => new Promise((resolve) => {
    const b = document.getElementById('kb-slot-3');
    b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    setTimeout(() => {
      const saved = JSON.parse(localStorage.getItem('pkzs_keybind_slots_v1') || '{}');
      resolve({ saved: !!(saved.slots && saved.slots[3] && saved.slots[3]['id:btn-attack']) });
      b.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
    }, 800);
  }));
  await page.evaluate(() => { window.Keybinds.toggle(false); });
  report('S9 长按方案3=存入当前布局', slot3.saved, JSON.stringify(slot3));

  const pass = results.filter(r => r.ok).length;
  console.log('RESULT: ' + pass + '/' + results.length);
  await browser.close();
  process.exit(pass === results.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
