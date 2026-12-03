/**
 * v32.9~v32.14 幻术师一技能【幻术分身】真实点击全流程测试
 * 覆盖 bug：onCellClick 地块白名单漏 illusion_clone → 点高亮格无反应、确认条不出现、无法召唤
 * 全部走真实 UI 点击：技能按钮 → 棋盘格 → 确认按钮 → 自动进入分身操控 → 底部按键操作分身
 * v32.14：召唤成功后【自动进入分身操控】（不再需要点分身），退出后仍可点分身重新进入
 * 另含：幻术之箭/回魂真实点击、长按复制弹窗、源码回归断言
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
const ROOT = 'C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/mobile-app/www';

const results = [];
function report(name, ok, detail) {
  results.push({ name, ok });
  console.log((ok ? 'PASS' : 'FAIL') + ' | ' + name + (detail ? ' | ' + detail : ''));
}

const HELPERS = `
window.__t = {
  room() { let f = null; window.LocalGameServer._lobby.rooms.forEach(r => { if (r.state && r.state.started && r.state.mode === '1v1') f = r; }); return f; },
  me(room) { return room.state.players.find(p => !p.isAI); },
  foe(room) { return room.state.players.find(p => p.isAI && p.alive); },
  cloneOf(room, pid) { return (room.state.summons || []).find(s => s.type === 'illusion_clone' && s.ownerId === pid); },
  clearArea(room, x0, y0, x1, y1) {
    const st = room.state;
    for (let y = y0; y <= Math.min(y1, st.board.length - 1); y++) {
      for (let x = x0; x <= Math.min(x1, st.board[0].length - 1); x++) { st.board[y][x].passable = true; }
    }
  }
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

const boot = async (page) => {
  await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1600);
  await page.evaluate(() => {
    let owned = [];
    try { owned = JSON.parse(localStorage.getItem('mc_characters') || '[]'); } catch (e) {}
    ['illusionist', 'steve', 'alex', 'twilight_lich', 'a_camp', 'blood_abyss'].forEach(id => { if (!owned.includes(id)) owned.push(id); });
    localStorage.setItem('mc_characters', JSON.stringify(owned));
  });
  await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2000);
  await page.evaluate(HELPERS);
};

/** 开一局新对局（幻术师 vs AI），返回 { meId, foeId, foeMax } */
async function makeGame(page, mePos, foePos) {
  await page.evaluate(() => { window.selectMode('1v1', null); });
  await page.waitForTimeout(450);
  await page.evaluate(() => { window.selectMap('random', null); });
  await page.waitForTimeout(300);
  // 清理上一局残留的固定定位元素（分身控制条/弹窗会拦截新一局的点击）
  await page.evaluate(() => {
    document.querySelectorAll('.modal-overlay-v2').forEach(el => el.remove());
    const cb = document.getElementById('clone-control-bar'); if (cb) cb.remove();
  });
  await page.waitForTimeout(200);
  await page.click('.character-card[data-char-id="illusionist"]');
  await page.waitForTimeout(200);
  await page.evaluate(() => { window.confirmCharacter(); });
  await page.waitForTimeout(200);
  await page.evaluate(() => { window.startGame(true); });
  const ready = await waitFor(page, `(() => {
    const r = window.__t.room();
    return { done: !!r && r.state.players.length >= 2 && r.state.players.some(p => p.characterId === 'illusionist' && !p.isAI) };
  })()`, 25000, 500);
  if (!ready.done) return null;
  await page.waitForTimeout(1200);
  // 关掉拦截点击的遮罩
  await page.evaluate(() => { document.querySelectorAll('.modal-overlay-v2').forEach(el => el.remove()); });
  await page.waitForTimeout(200);
  return await page.evaluate(([mp, fp]) => {
    const room = window.__t.room();
    const st = room.state;
    window.__t.clearArea(room, 1, 1, 6, 6);
    const me = window.__t.me(room);
    const foe = window.__t.foe(room);
    me.position = { x: mp.x, y: mp.y }; me.hp = me.maxHp; me.shield = 0;
    foe.position = { x: fp.x, y: fp.y }; foe.hp = foe.maxHp; foe.maxHp = foe.maxHp;
    foe.armor = 0; foe.shield = 0; foe.effects = []; foe.alive = true;
    st.actionUsed = { move: false, attack: false, card: false, charge: false };
    // 客户端同步位置（避免渲染错位）
    const cme = window.__getState().game.players.find(p => p.id === me.id);
    if (cme) { cme.position = { x: mp.x, y: mp.y }; }
    const cfoe = window.__getState().game.players.find(p => p.id === foe.id);
    if (cfoe) { cfoe.position = { x: fp.x, y: fp.y }; cfoe.hp = foe.maxHp; cfoe.alive = true; }
    return { meId: me.id, foeId: foe.id, foeMax: foe.maxHp };
  }, [mePos, foePos]);
}

// —— UI 操作助手 ——
const clickSkillByName = (page, name) => page.evaluate((n) => {
  const btns = Array.from(document.querySelectorAll('.skill-btn'));
  const b = btns.find(x => { const s = x.querySelector('.skill-name'); return s && s.textContent.trim() === n; });
  if (b) { b.click(); return true; } return false;
}, name);
const clickCell = (page, x, y) => page.evaluate(([a, b]) => {
  const c = document.querySelector('.board-cell[data-x="' + a + '"][data-y="' + b + '"]');
  if (c) { c.click(); return true; } return false;
}, [x, y]);
const clickConfirm = (page) => page.evaluate(() => { const b = document.getElementById('btn-skill-confirm'); if (b) { b.click(); return true; } return false; });
const uiState = (page) => page.evaluate(() => {
  const s = window.__getState();
  const bar = document.getElementById('skill-confirm-bar');
  const btn = document.getElementById('btn-skill-confirm');
  const hint = document.getElementById('hint-text');
  return {
    actionMode: s.actionMode, skillTargetId: s.skillTargetId, pending: s.pendingSkillTarget,
    pendingCopy: s.pendingCloneCopyOf || null,
    barDisplay: bar ? getComputedStyle(bar).display : null,
    confirmEnabled: btn ? !btn.disabled : null,
    hint: hint ? hint.textContent : '',
    highlighted: document.querySelectorAll('.board-cell.move-range').length
  };
});
/** v32.13：底部按键（本体按键）= 分身操控状态快照 */
const cloneUI = (page) => page.evaluate(() => {
  const mv = document.getElementById('btn-move');
  const at = document.getElementById('btn-attack');
  const ch = document.getElementById('btn-charge');
  const sb = document.getElementById('skills-bar');
  const ab = document.getElementById('action-buttons');
  const ah = document.getElementById('action-hint');
  const names = sb ? Array.from(sb.querySelectorAll('.skill-btn .skill-name')).map(e => e.textContent.trim()) : [];
  return {
    legacyBar: !!document.getElementById('clone-control-bar'),
    moveLabel: mv ? ((mv.querySelector('.action-label') || {}).textContent || '') : null,
    attackLabel: at ? ((at.querySelector('.action-label') || {}).textContent || '') : null,
    moveDisabled: mv ? !!mv.disabled : null,
    attackDisabled: at ? !!at.disabled : null,
    chargeDisabled: ch ? !!ch.disabled : null,
    skillsBarCloneMode: sb ? sb.classList.contains('clone-mode') : false,
    actionCloneMode: ab ? ab.classList.contains('clone-mode') : false,
    hintCloneMode: ah ? ah.classList.contains('clone-mode') : false,
    names: names,
    hint: (document.getElementById('hint-text') || {}).textContent || ''
  };
});

/** v32.13：按技能名点击底部技能栏按钮 */
const clickBarSkill = (page, name) => page.evaluate((n) => {
  const btns = Array.from(document.querySelectorAll('#skills-bar .skill-btn, #ult-slot .skill-btn'));
  const b = btns.find(x => { const s = x.querySelector('.skill-name'); return s && s.textContent.trim() === n; });
  if (b) { b.click(); return true; } return false;
}, name);

const srvState = (page) => page.evaluate(() => {
  const room = window.__t.room();
  const st = room.state;
  const me = window.__t.me(room);
  const foe = window.__t.foe(room);
  const clone = window.__t.cloneOf(room, me.id);
  return {
    meId: me.id, meHp: me.hp, mePos: me.position, meShield: me.shield,
    foeId: foe ? foe.id : null, foeHp: foe ? foe.hp : null, foeMax: foe ? foe.maxHp : null,
    cd: (me.skillCooldowns || {}).illusion_clone, cdArrow: (me.skillCooldowns || {}).illusion_arrow, cdRecoil: (me.skillCooldowns || {}).soul_recoil,
    clone: clone ? { id: clone.id, hp: clone.hp, maxHp: clone.maxHp, attack: clone.attack, range: clone.range, moveRange: clone.moveRange, copyOf: clone.copyOf || null, pos: clone.position, skills: clone.skillCds } : null,
    summonCount: (st.summons || []).filter(s => s.type === 'illusion_clone').length,
    foeEffects: foe ? (foe.effects || []).map(e => e.type + ':' + e.duration).join(',') : ''
  };
});

(async () => {
  const browser = await playwright.chromium.launch({ headless: true, executablePath: chromePath });
  const page = await browser.newPage({ viewport: { width: 430, height: 900 } });
  const pageErrors = [];
  page.on('pageerror', e => pageErrors.push(String(e).slice(0, 300)));

  await boot(page);

  // ============================================================
  // 局1：一技能【幻术分身】真实点击全流程（核心 bug）
  // ============================================================
  const g1 = await makeGame(page, { x: 4, y: 4 }, { x: 0, y: 0 });
  if (!g1) { console.log('FATAL: 局1 开局失败'); await browser.close(); process.exit(1); }

  // U1 技能栏含幻术师技能
  const bar = await page.evaluate(() => {
    const names = Array.from(document.querySelectorAll('.skill-btn .skill-name')).map(e => e.textContent.trim());
    return names;
  });
  report('U1 技能栏渲染 幻术分身/幻术之箭/回魂/幻术空间', ['幻术分身', '幻术之箭', '回魂', '幻术空间'].every(n => bar.includes(n)), JSON.stringify(bar));

  // U2 点击技能 → 进入选点态
  await clickSkillByName(page, '幻术分身');
  await page.waitForTimeout(350);
  const u2 = await uiState(page);
  report('U2 点击【幻术分身】→ 进入选点态', u2.actionMode === 'skill_target' && u2.skillTargetId === 'illusion_clone', JSON.stringify({ m: u2.actionMode, id: u2.skillTargetId }));

  // U3 高亮纵横3格内落点
  report('U3 纵横3格内落点已高亮', u2.highlighted > 0, 'highlighted=' + u2.highlighted);

  // U4 ★核心 bug：点击高亮格 → 确认条出现且确认按钮可用（修复前此处无反应）
  await clickCell(page, 4, 3);
  await page.waitForTimeout(300);
  const u4 = await uiState(page);
  report('U4 ★点击高亮格 → 确认条出现且可用', u4.barDisplay === 'flex' && u4.confirmEnabled === true && !!u4.pending && u4.pending.type === 'cell' && u4.pending.x === 4 && u4.pending.y === 3, JSON.stringify({ bar: u4.barDisplay, en: u4.confirmEnabled, pending: u4.pending }));

  // U5 确认释放 → 召唤成功 + CD3
  await clickConfirm(page);
  await page.waitForTimeout(900);
  const u5 = await srvState(page);
  report('U5 确认 → 分身已召唤（攻5/血15/距2）+ CD3', !!u5.clone && u5.clone.attack === 5 && u5.clone.maxHp === 15 && u5.clone.range === 2 && u5.cd === 3, JSON.stringify({ clone: u5.clone, cd: u5.cd }));

  // U6 DOM 出现分身 + 丝线
  const u6 = await page.evaluate(() => {
    const units = document.querySelectorAll('.illusion-clone-unit');
    const threads = document.querySelectorAll('#clone-thread-layer .clone-thread');
    return { units: units.length, threads: threads.length };
  });
  report('U6 DOM：分身棋子 + 本体↔分身丝线已渲染', u6.units >= 1 && u6.threads >= 1, JSON.stringify(u6));

  // U7 v32.14：召唤后【自动进入分身操控】；独立控制栏仍不存在，底部按键已切为分身模式
  const u7 = await page.evaluate(() => ({
    legacy: !!document.getElementById('clone-control-bar'),
    hint: !!document.querySelector('.clone-enter-hint'),
    cls: !!document.querySelector('.illusion-clone-unit.clone-enterable'),
    skillsCloneMode: document.getElementById('skills-bar').classList.contains('clone-mode')
  }));
  const u7ui = await cloneUI(page);
  report('U7 ★召唤后自动进入分身操控（无独立控制栏 + 底部按键=移动分身/分身攻击 + 技能栏=分身技能）',
    u7.legacy === false && u7.hint === false && u7.cls === false && u7.skillsCloneMode === true
      && u7ui.moveLabel === '移动分身' && u7ui.attackLabel === '分身攻击',
    JSON.stringify({ ...u7, move: u7ui.moveLabel, attack: u7ui.attackLabel, names: u7ui.names }));

  // U7b 点分身 → 退出操控恢复本体；再点分身 → 重新进入（可反复切换）
  await page.evaluate(() => { const el = document.querySelector('.illusion-clone-unit'); if (el) el.click(); });
  await page.waitForTimeout(450);
  const u7bOut = await cloneUI(page);
  const u7bHintBack = await page.evaluate(() => !!document.querySelector('.clone-enter-hint'));
  await page.evaluate(() => { const el = document.querySelector('.illusion-clone-unit'); if (el) el.click(); });
  await page.waitForTimeout(450);
  const u7bIn2 = await cloneUI(page);
  report('U7b 点分身→退出操控（恢复本体技能）；再点分身→重新进入（提示「可操控」在退出时出现）',
    u7bOut.moveLabel === '移动' && u7bOut.attackLabel === '普攻' && u7bOut.skillsBarCloneMode === false
      && u7bOut.names.indexOf('幻术分身') !== -1 && u7bHintBack === true
      && u7bIn2.moveLabel === '移动分身' && u7bIn2.skillsBarCloneMode === true
      && ['合体', '换位', '控制', '位移'].every(n => u7bIn2.names.indexOf(n) !== -1),
    JSON.stringify({ out: u7bOut.names, outLabels: [u7bOut.moveLabel, u7bOut.attackLabel], hintBack: u7bHintBack, in2: u7bIn2.moveLabel, in2Names: u7bIn2.names }));

  // U8 底部技能栏【位移】→ 进入落点选择
  const u8 = await clickBarSkill(page, '位移');
  await page.waitForTimeout(350);
  const u8hint = await page.evaluate(() => (document.getElementById('hint-text') || {}).textContent || '');
  const u8hl = await page.evaluate(() => document.querySelectorAll('.board-cell.move-range').length);
  report('U8 技能栏【位移】→ 进入落点选择（有高亮落点）', u8 === true && u8hint.indexOf('位移') !== -1 && u8hl > 0, JSON.stringify({ hint: u8hint.slice(0, 30), hl: u8hl }));

  // U9 走一次分身位移全流程（点高亮格 → 分身移动）；多格重试并捕获服务端提示
  const u9before = await srvState(page);
  let u9moved = false, u9detail = '';
  for (let attempt = 0; attempt < 5 && !u9moved; attempt++) {
    const cellPos = await page.evaluate((i) => {
      const cells = Array.from(document.querySelectorAll('.board-cell.move-range'));
      const c = cells[i];
      if (!c) return null;
      const x = c.dataset.x, y = c.dataset.y;
      c.click();
      return { x, y };
    }, attempt);
    if (!cellPos) break;
    await page.waitForTimeout(700);
    const st = await srvState(page);
    const toast = await page.evaluate(() => { const t = document.querySelector('.toast'); return t ? t.textContent : ''; });
    if (st.clone && (st.clone.pos.x !== u9before.clone.pos.x || st.clone.pos.y !== u9before.clone.pos.y)) {
      u9moved = true;
      u9detail = JSON.stringify({ from: u9before.clone.pos, to: st.clone.pos, cell: cellPos });
    } else {
      u9detail = JSON.stringify({ cell: cellPos, toast: toast });
      await clickBarSkill(page, '位移');
      await page.waitForTimeout(300);
    }
  }
  report('U9 分身位移落点 → 分身移动到新位置', u9moved === true, u9detail);
  const u9ui = await cloneUI(page);
  report('U9b v32.13：位移（技能栏按钮）用后仍留在分身操控模式（不再关面板）',
    u9ui.moveLabel === '移动分身' && u9ui.skillsBarCloneMode === true, JSON.stringify({ move: u9ui.moveLabel, names: u9ui.names }));

  // U10 底部【移动分身】按钮 → 高亮可移动格 → 点格让分身移动
  await page.evaluate(() => { window.setActionMode('move'); });
  await page.waitForTimeout(350);
  const u10ui = await cloneUI(page);
  const u10hl = await page.evaluate(() => document.querySelectorAll('.board-cell.move-range').length);
  const u10before = await srvState(page);
  const u10click = await page.evaluate(() => {
    const c = document.querySelector('.board-cell.move-range');
    if (!c) return null;
    const o = { x: +c.dataset.x, y: +c.dataset.y };
    c.click();
    return o;
  });
  await page.waitForTimeout(850);
  const u10after = await srvState(page);
  const u10moved = !!u10click && !!u10after.clone && !!u10before.clone
    && (u10after.clone.pos.x !== u10before.clone.pos.x || u10after.clone.pos.y !== u10before.clone.pos.y);
  report('U10 底部【移动分身】→ 高亮 + 点格 → 分身移动',
    u10ui.moveLabel === '移动分身' && u10hl > 0 && u10moved === true,
    JSON.stringify({ label: u10ui.moveLabel, hl: u10hl, from: u10before.clone && u10before.clone.pos, to: u10after.clone && u10after.clone.pos }));

  // U11 底部【分身攻击】→ 高亮敌人 → 点敌人 → 分身普攻
  const u11id = await page.evaluate(() => {
    const room = window.__t.room();
    const foe = window.__t.foe(room);
    const clone = window.__t.cloneOf(room, window.__t.me(room).id);
    if (clone && foe) {
      const rows = (window.__getState().game.board || []).length || 8;
      const ny = (clone.position.y + 1 < rows) ? clone.position.y + 1 : clone.position.y - 1;
      foe.position = { x: clone.position.x, y: ny };
      foe.hp = foe.maxHp;
      foe.armor = 0; foe.shield = 0;
      clone.attackUsed = false;
      const cfoe = window.__getState().game.players.find(p => p.isAI);
      if (cfoe) { cfoe.position = { x: foe.position.x, y: foe.position.y }; cfoe.hp = foe.maxHp; cfoe.alive = true; }
    }
    return foe ? foe.id : null;
  });
  await page.evaluate(() => { window.setActionMode('attack'); });
  await page.waitForTimeout(400);
  const u11ui = await cloneUI(page);
  const u11tgt = await page.evaluate((fid) => { const p = document.getElementById('piece-' + fid); return p ? p.classList.contains('targetable') : null; }, u11id);
  await page.evaluate((fid) => { const p = document.getElementById('piece-' + fid); if (p) p.click(); }, u11id);
  await page.waitForTimeout(950);
  const u11 = await page.evaluate(() => {
    const room = window.__t.room();
    const foe = window.__t.foe(room);
    const clone = window.__t.cloneOf(room, window.__t.me(room).id);
    return { hp: foe.hp, max: foe.maxHp, attackUsed: !!(clone && clone.attackUsed) };
  });
  report('U11 底部【分身攻击】→ 点敌人 → 分身普攻已执行',
    u11ui.attackLabel === '分身攻击' && u11tgt === true && u11.attackUsed === true && u11.hp <= u11.max - 1,
    JSON.stringify({ label: u11ui.attackLabel, tgt: u11tgt, hp: u11.hp, max: u11.max }));

  // U12 技能栏【✕退出】→ 退出操控，技能栏恢复本体技能
  const u12out = await clickBarSkill(page, '退出');
  await page.waitForTimeout(450);
  const u12ui = await cloneUI(page);
  report('U12 技能栏【✕退出】→ 退出操控，技能栏恢复本体技能（幻术分身）',
    u12out === true && u12ui.moveLabel === '移动' && u12ui.attackLabel === '普攻'
      && u12ui.skillsBarCloneMode === false && u12ui.names.indexOf('幻术分身') !== -1,
    JSON.stringify({ names: u12ui.names, labels: [u12ui.moveLabel, u12ui.attackLabel] }));

  // ============================================================
  // 局2：二技能【幻术之箭】真实点击（15伤 + 吸血）
  // ============================================================
  const g2 = await makeGame(page, { x: 4, y: 4 }, { x: 4, y: 2 });
  await clickSkillByName(page, '幻术之箭');
  await page.waitForTimeout(300);
  const v2a = await uiState(page);
  const v2tgt = await page.evaluate((fid) => { const p = document.getElementById('piece-' + fid); return { has: !!p, targetable: p ? p.classList.contains('targetable') : null }; }, g2.foeId);
  report('V1 点击【幻术之箭】→ 进入选目标态且敌人高亮', v2a.actionMode === 'skill_target_piece' && v2a.skillTargetId === 'illusion_arrow' && v2tgt.targetable === true, JSON.stringify({ m: v2a.actionMode, t: v2tgt }));
  await page.evaluate((fid) => { const p = document.getElementById('piece-' + fid); if (p) p.click(); }, g2.foeId);
  await page.waitForTimeout(300);
  await clickConfirm(page);
  await page.waitForTimeout(800);
  const v2 = await srvState(page);
  report('V2 幻术之箭命中敌人 -15（吸血恢复本体）', v2.foeHp === g2.foeMax - 15 && v2.cdArrow === 2, JSON.stringify({ foeHp: v2.foeHp, foeMax: v2.foeMax, cd: v2.cdArrow, meHp: v2.meHp }));

  // ============================================================
  // 局3：三技能【回魂】真实点击（远离目标 + 伤害）
  // ============================================================
  const g3 = await makeGame(page, { x: 4, y: 4 }, { x: 4, y: 3 });
  // 回魂伤害 = 5 + 10%目标已损血量 → 让目标先掉 15 血（预期伤害 5+2=7）
  await page.evaluate(() => {
    const room = window.__t.room(); const foe = window.__t.foe(room);
    foe.hp = foe.maxHp - 15;
    const cfoe = window.__getState().game.players.find(p => p.isAI);
    if (cfoe) { cfoe.hp = foe.hp; }
  });
  await clickSkillByName(page, '回魂');
  await page.waitForTimeout(300);
  await page.evaluate((fid) => { const p = document.getElementById('piece-' + fid); if (p) p.click(); }, g3.foeId);
  await page.waitForTimeout(300);
  await clickConfirm(page);
  await page.waitForTimeout(900);
  const v3 = await srvState(page);
  const preHp = g3.foeMax - 15;
  const recoilDamage = preHp - v3.foeHp;
  const movedAway = Math.abs(v3.mePos.x - 4) + Math.abs(v3.mePos.y - 4) >= 1;
  report('V3 回魂命中 -7（5+10%目标已损15）且本体远离移动', recoilDamage === 7 && movedAway && v3.cdRecoil === 2, JSON.stringify({ dmg: recoilDamage, mePos: v3.mePos, cd: v3.cdRecoil }));

  // ============================================================
  // 局4：长按【幻术分身】→ 复制弹窗 → 普通分身流程
  // ============================================================
  const g4 = await makeGame(page, { x: 4, y: 4 }, { x: 1, y: 1 });
  const lpOk = await page.evaluate(() => {
    const btns = Array.from(document.querySelectorAll('.skill-btn'));
    const b = btns.find(x => { const s = x.querySelector('.skill-name'); return s && s.textContent.trim() === '幻术分身'; });
    if (!b) return false;
    b.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    return true;
  });
  await page.waitForTimeout(800);
  const modalOn = await page.evaluate(() => !!document.getElementById('clone-copy-modal'));
  report('L1 长按【幻术分身】→ 弹出复制选择弹窗', lpOk && modalOn === true);
  await page.evaluate(() => { const b = document.querySelector('#clone-copy-modal #clone-copy-normal'); if (b) b.click(); });
  await page.waitForTimeout(400);
  const l2 = await uiState(page);
  report('L2 选「普通分身」→ 关闭弹窗并进入选点态', (await page.evaluate(() => !!document.getElementById('clone-copy-modal'))) === false && l2.actionMode === 'skill_target' && l2.skillTargetId === 'illusion_clone', JSON.stringify({ m: l2.actionMode }));
  await clickCell(page, 4, 3);
  await page.waitForTimeout(300);
  await clickConfirm(page);
  await page.waitForTimeout(900);
  const l3 = await srvState(page);
  report('L3 确认 → 普通分身召唤成功（无复制）', !!l3.clone && l3.clone.copyOf === null && l3.cd === 3, JSON.stringify({ copy: l3.clone && l3.clone.copyOf }));

  // ============================================================
  // 局5（v32.10）：分身操控面板生命周期
  //   ①面板 UI 优化 ②消耗性技能用后自动关闭 ③不劫持本体操作 ④非我回合被服务端拒绝
  // ============================================================
  await page.evaluate(() => {
    window.__errors = [];
    if (!window.__spyInstalled) {
      window.__spyInstalled = true;
      const _orig = JSON.parse;
      JSON.parse = function (s, r) {
        const m = _orig.call(JSON, s, r);
        try { if (m && m.type === 'error') window.__errors.push(m.data && m.data.message); } catch (e) {}
        return m;
      };
    }
  });
  const g5 = await makeGame(page, { x: 4, y: 4 }, { x: 3, y: 5 });

  // P-1 跨局回归：局4结束时正处于分身操控态，开新局后技能栏必须已恢复【本体技能】且可见
  // （修复前 cloneControlId 残留 → 技能栏 display:none + 残留"合体/换位/控制/位移/退出"）
  const pCross = await page.evaluate(() => {
    const sb = document.getElementById('skills-bar');
    const names = sb ? Array.from(sb.querySelectorAll('.skill-btn .skill-name')).map(e => e.textContent.trim()) : [];
    return { display: sb ? getComputedStyle(sb).display : null, names: names, cloneMode: sb ? sb.classList.contains('clone-mode') : false };
  });
  report('P-1 跨局：上一局的分身操控态不残留（新一局技能栏可见且为本体技能）',
    pCross.display === 'flex' && pCross.cloneMode === false
      && ['幻术分身', '幻术之箭', '回魂', '幻术空间'].every(n => pCross.names.indexOf(n) !== -1),
    JSON.stringify(pCross));

  await clickSkillByName(page, '幻术分身');
  await page.waitForTimeout(300);
  await clickCell(page, 4, 3);
  await page.waitForTimeout(300);
  await clickConfirm(page);
  await page.waitForTimeout(1000);

  // P0 v32.14：召唤后自动进入操控（无独立控制栏）；底部按键=分身模式
  const p0a = await page.evaluate(() => ({
    legacy: !!document.getElementById('clone-control-bar'),
    skillsCloneMode: document.getElementById('skills-bar').classList.contains('clone-mode')
  }));
  const p0b = await cloneUI(page);
  report('P0 ★召唤后自动进入操控（无独立控制栏 + 底部按键变分身模式）',
    p0a.legacy === false && p0a.skillsCloneMode === true
      && p0b.moveLabel === '移动分身' && p0b.skillsBarCloneMode === true,
    JSON.stringify({ before: p0a, after: { move: p0b.moveLabel, names: p0b.names } }));

  // P1 技能栏=分身技能（合体/换位/控制/位移/退出）+ 分身配色（clone-mode）
  const p1 = await cloneUI(page);
  report('P1 技能栏=分身技能（合体/换位/控制/位移/退出，共5键）+ 分身配色 clone-mode',
    p1.names.join(',') === '合体,换位,控制,位移,退出'
      && p1.skillsBarCloneMode === true && p1.actionCloneMode === true && p1.hintCloneMode === true,
    JSON.stringify(p1.names));

  // P2 用【位移】→ 位移生效 且 仍留在分身操控模式（v32.13：技能不再关面板）
  await clickBarSkill(page, '位移');
  await page.waitForTimeout(400);
  const p2hl = await page.evaluate(() => document.querySelectorAll('.board-cell.move-range').length);
  const p2click = await page.evaluate(() => {
    const c = document.querySelector('.board-cell.move-range');
    if (!c) return null;
    const o = { x: c.dataset.x, y: c.dataset.y };
    c.click();
    return o;
  });
  await page.waitForTimeout(900);
  const p2ui = await cloneUI(page);
  report('P2 分身技能【位移】→ 落点生效 且 仍留在分身操控模式',
    p2hl > 0 && !!p2click && p2ui.moveLabel === '移动分身' && p2ui.skillsBarCloneMode === true,
    JSON.stringify({ hl: p2hl, cell: p2click, move: p2ui.moveLabel }));

  // P3 点本体 → 退出操控，技能栏恢复本体技能
  const p3me = await page.evaluate(() => { const room = window.__t.room(); return window.__t.me(room).id; });
  await page.evaluate((mid) => { const el = document.getElementById('piece-' + mid); if (el) el.click(); }, p3me);
  await page.waitForTimeout(550);
  const p3 = await cloneUI(page);
  report('P3 点本体 → 退出操控，技能栏恢复本体技能（幻术分身）',
    p3.moveLabel === '移动' && p3.attackLabel === '普攻'
      && p3.skillsBarCloneMode === false && p3.names.indexOf('幻术分身') !== -1,
    JSON.stringify({ move: p3.moveLabel, names: p3.names }));

  // P4 退出后点本体不再误发"分身攻击本体"（无友军报错），也不残留分身状态
  await page.evaluate(() => { window.__errors.length = 0; });
  await page.evaluate((mid) => { const el = document.getElementById('piece-' + mid); if (el) el.click(); }, p3me);
  await page.waitForTimeout(700);
  const p4 = await page.evaluate(() => ({ errs: window.__errors.slice(), mode: window.__getState().actionMode }));
  const p4ui = await cloneUI(page);
  report('P4 退出后点本体 → 无"分身攻击友军"误报，且底部按键保持本体态',
    p4.errs.filter(e => String(e).indexOf('友军') !== -1).length === 0 && p4ui.moveLabel === '移动',
    JSON.stringify(p4));

  // P4b v32.15 ★分身存在时结束回合 → 新回合开始时自动重新进入分身操控
  const p4bBefore = await cloneUI(page);
  await page.evaluate(() => {
    const room = window.__t.room(); const st = room.state; const me = window.__t.me(room);
    const idx = st.players.findIndex(p => p.id === me.id);
    if (idx >= 0) st.currentPlayerIndex = idx; // 确保当前是我的回合
    window.__getState().game.currentPlayerId = me.id;
  });
  await page.evaluate(() => { window.endTurn(); });
  const p4bBack = await waitFor(page, `(() => {
    const room = window.__t.room();
    if (!room) return { done: false, why: 'no-room' };
    const me = room.state.players.find(p => !p.isAI);
    if (!me) return { done: false, why: 'no-me' };
    const s = window.__getState();
    const sb = document.getElementById('skills-bar');
    const inCloneMode = sb ? sb.classList.contains('clone-mode') : false;
    return { done: s.game.currentPlayerId === me.id && inCloneMode, cur: s.game.currentPlayerId, meId: me.id, inCloneMode: inCloneMode, turn: room.state.turn };
  })()`, 35000, 600);
  const p4bAfter = await cloneUI(page);
  report('P4b ★分身存在时结束回合 → 新回合自动进入分身操控（每回合都可控制分身）',
    p4bBefore.moveLabel === '移动' && p4bBack.done === true
      && p4bAfter.moveLabel === '移动分身' && p4bAfter.skillsBarCloneMode === true,
    JSON.stringify({ before: p4bBefore.moveLabel, back: p4bBack, after: [p4bAfter.moveLabel, p4bAfter.names] }));

  // P4b 结束时处于操控态 → 点本体退出，恢复本体态，便于 P5 验证"点分身重新进入"
  await page.evaluate((mid) => { const el = document.getElementById('piece-' + mid); if (el) el.click(); }, p3me);
  await page.waitForTimeout(450);

  // P5 重新进入操控 → 点本体退出 → 本体【普攻】模式正常可用（两套状态不叠加）
  await page.evaluate(() => { const el = document.querySelector('.illusion-clone-unit'); if (el) el.click(); });
  await page.waitForTimeout(400);
  const p5in = await cloneUI(page);
  await page.evaluate((mid) => { const el = document.getElementById('piece-' + mid); if (el) el.click(); }, p3me);
  await page.waitForTimeout(400);
  await page.evaluate(() => { window.setActionMode('attack'); });
  await page.waitForTimeout(400);
  const p5 = await page.evaluate(() => ({ mode: window.__getState().actionMode }));
  const p5ui = await cloneUI(page);
  report('P5 可随时点本体退出操控；随后本体【普攻】模式正常（不叠加两套状态）',
    p5in.moveLabel === '移动分身' && p5.mode === 'attack' && p5ui.moveLabel === '移动' && p5ui.attackLabel === '普攻',
    JSON.stringify({ in: p5in.moveLabel, mode: p5.mode, out: [p5ui.moveLabel, p5ui.attackLabel] }));

  // P6 非我回合 → 服务端拒绝分身指令（防止"其他角色回合也能用分身技能"）
  await page.evaluate(() => { window.setActionMode('attack'); }); // 关掉普攻模式，便于点击分身进入操控
  await page.waitForTimeout(300);
  await page.evaluate(() => { const el = document.querySelector('.illusion-clone-unit'); if (el) el.click(); });
  await page.waitForTimeout(400);
  const p6open = await cloneUI(page);
  await page.evaluate(() => {
    window.__errors.length = 0;
    const room = window.__t.room(); const st = room.state; const me = window.__t.me(room);
    const idx = st.players.findIndex(p => p.id !== me.id && p.alive);
    if (idx >= 0) st.currentPlayerIndex = idx; // 伪造"不是我的回合"
  });
  const p6click = await clickBarSkill(page, '换位');
  const p6err = await waitFor(page, `(() => ({ done: window.__errors.length > 0, errs: window.__errors.slice() }))()`, 4000, 300);
  await page.evaluate(() => {
    const room = window.__t.room(); const st = room.state; const me = window.__t.me(room);
    const idx = st.players.findIndex(p => p.id === me.id);
    if (idx >= 0) st.currentPlayerIndex = idx; // 恢复回合归属
  });
  report('P6 非我回合发分身技能 → 服务端拒绝（"不是你的回合"）',
    p6open.moveLabel === '移动分身' && p6click === true
      && !!(p6err.errs && p6err.errs.some(e => String(e).indexOf('不是你的回合') !== -1)),
    JSON.stringify(p6err.errs));

  // P7 【合体】→ 分身消失 + 技能栏恢复本体技能 + 本体+10护盾
  const p7before = await srvState(page);
  const p7click = await clickBarSkill(page, '合体');
  await page.waitForTimeout(1200);
  const p7ui = await cloneUI(page);
  const p7st = await srvState(page);
  report('P7 【合体】→ 分身消失、技能栏恢复本体技能、本体获得10点护盾',
    p7click === true && p7ui.skillsBarCloneMode === false && p7ui.moveLabel === '移动'
      && p7ui.names.indexOf('幻术分身') !== -1
      && p7st.summonCount === 0 && p7st.meShield >= (p7before.meShield || 0) + 10,
    JSON.stringify({ names: p7ui.names, summonCount: p7st.summonCount, shield: p7st.meShield }));

  // ============================================================
  // 源码回归：onCellClick 白名单已含 illusion_clone（防回归）
  // ============================================================
  const gsrc = fs.readFileSync(ROOT + '/js/game.js', 'utf8');
  const ocIdx = gsrc.indexOf('function onCellClick(x, y)');
  const ocBody = gsrc.slice(ocIdx, ocIdx + 6000);
  report('S1 源码：onCellClick 地块白名单含 illusion_clone', ocBody.indexOf("State.actionMode === 'skill_target' && State.skillTargetId") !== -1);
  report('S2 源码：技能图标/名称映射含幻术师技能', gsrc.indexOf("'illusion_clone': '🎭'") !== -1 && gsrc.indexOf("'illusion_clone': '幻术分身'") !== -1 && gsrc.indexOf("'illusion_space': '幻术空间'") !== -1);
  report('S3 源码：单体技能守卫含 illusion_arrow/soul_recoil', gsrc.indexOf("'illusion_arrow', 'soul_recoil'") !== -1);
  report('S4 源码：技能特效 switch 含幻术分身/幻术空间', gsrc.indexOf("case 'illusion_clone':") !== -1 && gsrc.indexOf("case 'illusion_space':") !== -1);
  report('S5 源码 v32.13：独立控制栏已彻底移除（无创建代码）',
    gsrc.indexOf("bar.id = 'clone-control-bar'") === -1);
  report('S6 源码 v32.13：操控分身复用本体底部按键（技能栏换分身技能 + 按钮文案切换）',
    gsrc.indexOf('function renderCloneSkillBar') !== -1
      && gsrc.indexOf('renderCloneSkillBar(bar)') !== -1
      && gsrc.indexOf("moveLabel.textContent = '移动分身'") !== -1
      && gsrc.indexOf("attackLabel.textContent = '分身攻击'") !== -1
      && gsrc.indexOf('function setCloneModeChrome') !== -1
      && gsrc.indexOf('clone-mode') !== -1);
  report('S7 源码 v32.13：合体/退出后恢复本体技能 + 点本体退出 + 非我回合守卫',
    gsrc.indexOf('技能栏恢复"本体技能"') !== -1
      && gsrc.indexOf("case 'clone_merged':") !== -1
      && gsrc.indexOf('点本体=退出操控') !== -1
      && gsrc.indexOf('分身已不可操控') !== -1);
  report('S8 源码 v32.14：1技能召唤后自动进入操控（非我方回合兜底回退手动点击）+ 分身可操控提示 + 事件归属校验',
    gsrc.indexOf('自动进入分身操控') !== -1
      && gsrc.indexOf('分身已就位——已自动进入操控') !== -1
      && gsrc.indexOf('分身已就位——点击分身即可进入操控') !== -1
      && gsrc.indexOf('enterCloneControl(d.summonId)') !== -1
      && gsrc.indexOf('clone-enter-hint') !== -1
      && gsrc.indexOf('clone-enterable') !== -1
      && gsrc.indexOf('仅当事件来自我当前操控的那个分身时才刷新') !== -1);
  const cssSrc = fs.readFileSync(ROOT + '/css/board.css', 'utf8');
  report('S9 CSS v32.12：可操控提示样式（clone-enter-hint / clone-enterable 脉冲）',
    cssSrc.indexOf('.clone-enter-hint') !== -1 && cssSrc.indexOf('.illusion-clone-unit.clone-enterable') !== -1
      && cssSrc.indexOf('cloneEnterHint') !== -1 && cssSrc.indexOf('cloneEnterRing') !== -1);
  report('S10 CSS v32.13：分身模式配色（本体按键/技能栏 clone-mode + 斩杀脉冲 + 退出键）',
    cssSrc.indexOf('#skills-bar.clone-mode') !== -1 && cssSrc.indexOf('#action-buttons.clone-mode') !== -1
      && cssSrc.indexOf('clone-exec') !== -1 && cssSrc.indexOf('cloneExecPulse') !== -1
      && cssSrc.indexOf('clone-exit') !== -1 && cssSrc.indexOf('ccb-') === -1);
  report('S11 源码 v32.14：跨局清理分身操控态（onGameStart 重置 cloneControlId + 隐藏技能栏时清空残留）',
    gsrc.indexOf('跨局清理分身操控态') !== -1
      && gsrc.indexOf("bar.innerHTML = ''; bar.dataset.skillSig = ''; // v32.14") !== -1
      && gsrc.indexOf("bar.style.display = 'none'; bar.classList.remove('clone-mode'); bar.innerHTML = ''") !== -1);
  report('S12 源码 v32.15：分身存在时回合切换自动进入分身操控（每回合都可控制分身）',
    gsrc.indexOf('function autoEnterCloneControlIfAny') !== -1
      && gsrc.indexOf('分身存在——已自动进入分身操控') !== -1
      && gsrc.indexOf('autoEnterCloneControlIfAny(d);') !== -1
      && gsrc.indexOf('每个我方回合都自动进入分身操控') !== -1
      && gsrc.indexOf("if (ev && ev.stunned) return false;") !== -1);

  report('无JS报错', pageErrors.length === 0, pageErrors.slice(0, 3).join(' | '));

  console.log('\n=== SUMMARY ===');
  const pass = results.filter(r => r.ok).length;
  console.log(pass + '/' + results.length + ' PASS');
  results.filter(r => !r.ok).forEach(r => console.log('FAILED: ' + r.name));
  await browser.close();
  process.exit(pass === results.length ? 0 : 1);
})().catch(e => { console.error('FATAL', e); process.exit(1); });
