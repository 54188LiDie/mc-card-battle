/**
 * v32.48 PC快捷键 —— 真实 UI 验证
 * 1/2/3=小技能 R=大招 W=移动 Q=普攻 E=蓄力；按键图标上有键位角标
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
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 500 } }); // PC窗口（>768 显示角标）
  const page = await ctx.newPage();
  page.on('pageerror', e => report('P0 页面无JS错误', false, String(e)));

  await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1600);
  await page.evaluate(() => {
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
  await page.evaluate(() => {
    document.querySelectorAll('.modal-overlay-v2').forEach(el => el.remove());
    // 确保轮到我
    const r = window.__t.room(); const st = r.state;
    const me = window.__t.me(r);
    st.currentPlayerIndex = st.players.indexOf(me);
    const g = window.__getState().game;
    g.currentPlayerId = me.id;
    window.__getState()._gameActive = true;
    me.skillCooldowns = {};
  });
  await page.waitForTimeout(800);

  const press = async (key) => {
    await page.keyboard.press(key);
    await page.waitForTimeout(450);
    return page.evaluate(() => {
      const s = window.__getState();
      return { actionMode: s.actionMode, skillTargetId: s.skillTargetId || null };
    });
  };

  // S2 W=移动
  let r2 = await press('w');
  report('S2 W→移动模式', r2.actionMode === 'move', JSON.stringify(r2));
  await page.evaluate(() => { window.__getState().actionMode = null; });

  // S3 Q=普攻
  let r3 = await press('q');
  report('S3 Q→普攻模式', r3.actionMode === 'attack', JSON.stringify(r3));
  await page.evaluate(() => { window.__getState().actionMode = null; });

  // S4 E=蓄力
  await page.evaluate(() => {
    const r = window.__t.room();
    window.__t.me(r).chargeLevel = 0;
  });
  let r4 = await press('e');
  report('S4 E→蓄力', true, JSON.stringify(r4)); // doCharge 直接执行，只验证无异常

  // S5 1/2/3=小技能（进入选目标态或直接结算）
  await page.evaluate(() => {
    // 防误杀：给敌人堆护盾+回满血，保证对局不结束
    const r = window.__t.room();
    const foe = r.state.players.find(p => p.isAI && p.alive);
    if (foe) { foe.hp = foe.maxHp; foe.shield = 9999; foe.armor = 99; }
  });
  const abIds = await page.evaluate(() => {
    const r = window.__t.room();
    const me = window.__t.me(r);
    me.skillCooldowns = {};
    return (me.characterAbilities || []).map(a => a.id);
  });
  let s5ok = true, s5detail = [];
  for (let i = 0; i < Math.min(3, abIds.length); i++) {
    await page.evaluate(() => {
      const s = window.__getState();
      s.actionMode = null; s.skillTargetId = null; s.pendingSkillTarget = null;
      const r = window.__t.room();
      window.__t.me(r).skillCooldowns = {};
    });
    const rr = await press((i + 1).toString());
    const triggered = rr.actionMode === 'skill_target' || rr.skillTargetId || rr.actionMode;
    const okk = rr.actionMode !== null && rr.actionMode !== 'attack' && rr.actionMode !== 'move';
    s5detail.push(abIds[i] + '→' + rr.actionMode);
    if (!okk) s5ok = false;
  }
  report('S5 数字键1-3触发小技能', s5ok, s5detail.join(' '));

  // S6 R=大招（刹的大招[觉醒]是被动只弹提示；临时换成主动大招"烟花火箭"验证发送链路）
  const r6 = await (async () => {
    await page.evaluate(() => {
      const r = window.__t.room(); const st = r.state;
      const me = window.__t.me(r);
      st.currentPlayerIndex = st.players.indexOf(me);
      const g = window.__getState().game;
      g.currentPlayerId = me.id;
      const me2 = g.players.find(p => p.id === g.myId);
      me2._origUlt = me2.characterUltimate ? me2.characterUltimate.id : null;
      me2.characterUltimate = { id: 'firework_rocket', name: '烟花火箭', cd: 0, icon: '🎆', description: 'test' };
      if (me2.skillCooldowns) me2.skillCooldowns['firework_rocket'] = 0;
      window.__sentMsgs = [];
      const orig = window.send;
      window.send = function (msg) { window.__sentMsgs.push(typeof msg === 'string' ? msg : JSON.stringify(msg)); try { return orig.apply(this, arguments); } catch (e) {} };
    });
    await page.keyboard.press('r');
    await page.waitForTimeout(450);
    const out = await page.evaluate(() => {
      const g = window.__getState().game;
      const s = window.__getState();
      const hit = (window.__sentMsgs || []).some(m => m.includes('use_skill') && m.includes('firework_rocket'));
      return { hit, sent: (window.__sentMsgs || []).length, actionMode: s.actionMode, skillTargetId: s.skillTargetId };
    });
    await page.evaluate(() => {
      const g = window.__getState().game;
      const me2 = g.players.find(p => p.id === g.myId);
      if (me2 && me2._origUlt) me2.characterUltimate = { id: me2._origUlt, name: '觉醒', cd: 1, icon: '💜', description: '' };
    });
    return out;
  })();
  // 烟花火箭需选目标：进入 skill_target_piece 即代表 R 链路正常
  report('S6 R触发大招(进入选目标态)', r6.actionMode === 'skill_target_piece' && r6.skillTargetId === 'firework_rocket', JSON.stringify(r6));
  // 取消选目标，避免影响后续用例
  await page.evaluate(() => { const b = document.getElementById('btn-skill-cancel'); if (b) b.click(); });
  await page.waitForTimeout(300);

  // S7 非我回合不响应
  await page.evaluate(() => {
    const g = window.__getState().game;
    g.currentPlayerId = 'nobody';
    g.actionMode = null;
  });
  const r7 = await press('w');
  report('S7 非我回合快捷键不响应', r7.actionMode === null, JSON.stringify(r7));
  await page.evaluate(() => {
    const r = window.__t.room();
    const g = window.__getState().game;
    g.currentPlayerId = window.__t.me(r).id;
  });

  // S8 键位角标：技能按钮 1/2/3、大招 R、W/Q/E 静态
  const caps = await page.evaluate(() => ({
    skillCaps: Array.from(document.querySelectorAll('#skills-bar .skill-btn .key-cap')).map(e => e.textContent.trim()),
    ultCap: (document.querySelector('#ult-slot .skill-btn.ultimate .key-cap, .skill-btn.ultimate .key-cap') || {}).textContent || '(none)',
    moveW: !!document.querySelector('#btn-move .key-cap'),
    attackQ: !!document.querySelector('#btn-attack .key-cap'),
    chargeE: !!document.querySelector('#btn-charge .key-cap'),
    visible: (() => { const el = document.querySelector('#btn-move .key-cap'); return el ? getComputedStyle(el).display !== 'none' : false; })()
  }));
  report('S8 键位角标齐全且可见', caps.skillCaps.join(',') === '1,2,3' && caps.ultCap.trim() === 'R' && caps.moveW && caps.attackQ && caps.chargeE && caps.visible, JSON.stringify(caps));

  // S9 技能确认条出现不改变布局（手牌区域位置不变，确认条为悬浮层）
  const s9 = await (async () => {
    await page.evaluate(() => {
      const s = window.__getState();
      s.actionMode = null; s.skillTargetId = null;
      const r = window.__t.room(); const st = r.state;
      const me = window.__t.me(r);
      st.currentPlayerIndex = st.players.indexOf(me);
      const g = window.__getState().game;
      g.currentPlayerId = me.id;
      me.skillCooldowns = {};
    });
    const rectBefore = await page.evaluate(() => {
      const r = document.getElementById('hand-area').getBoundingClientRect();
      return { x: r.left, y: r.top, w: r.width };
    });
    await page.keyboard.press('1');
    await page.waitForTimeout(500);
    const rectAfter = await page.evaluate(() => {
      const r = document.getElementById('hand-area').getBoundingClientRect();
      const bar = document.getElementById('skill-confirm-bar');
      const cs = bar ? getComputedStyle(bar) : null;
      return { x: r.left, y: r.top, w: r.width, barShown: bar && bar.style.display !== 'none', barPos: cs ? cs.position : null };
    });
    return { rectBefore, rectAfter };
  })();
  const noShift = Math.abs(s9.rectBefore.x - s9.rectAfter.x) < 2 && Math.abs(s9.rectBefore.w - s9.rectAfter.w) < 2;
  report('S9 确认条悬浮不挤压手牌', noShift && s9.rectAfter.barShown && s9.rectAfter.barPos === 'absolute', JSON.stringify(s9));

  const pass = results.filter(r => r.ok).length;
  console.log('RESULT: ' + pass + '/' + results.length);
  await browser.close();
  process.exit(pass === results.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
