/**
 * v32.51 AI 垃圾话（聊天框挑衅）专项测试
 *  S 系列：源码断言
 *  U 系列：运行时（headless Chrome + 真实本地服务器）
 */
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const playwright = require('C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/node_modules/playwright-core');

const CHROME_CANDIDATES = [
  process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe'
];
const chromePath = CHROME_CANDIDATES.find(p => fs.existsSync(p));
if (!chromePath) { console.error('chrome not found'); process.exit(1); }

const ROOT = path.resolve(__dirname, '..');
const WWW = path.join(ROOT, 'mobile-app', 'www');
const BASE = process.env.TEST_BASE || 'http://127.0.0.1:8899';

const results = [];
function report(name, ok, detail) {
  results.push({ name, ok });
  console.log((ok ? 'PASS' : 'FAIL') + ' | ' + name + (detail ? ' | ' + detail : ''));
}

const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const swSrc = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');
const gameSrc = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const serverSrc = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8');
const cssSrc = fs.readFileSync(path.join(WWW, 'css', 'battle-v3.css'), 'utf8');

// ================= 静态 =================
report('S1 版本号 bump（local-server?v=68 / game?v=84 / battle-v3?v=10 / sw 1.3.167）',
  html.includes('js/local-server.js?v=144') && html.includes('js/game.js?v=158') &&
  html.includes('css/battle-v3.css?v=33') && swSrc.includes("CACHE_NAME = 'mc-card-battle-v1.3.167'"));

report('S2 服务端台词池 AI_TAUNT_LINES（通用池 10 场景 + 角色专属池）',
  serverSrc.includes('var AI_TAUNT_LINES = {') &&
  ['start', 'attack', 'hurt', 'lowhp', 'dodge', 'kill', 'dominate', 'timeout', 'end_win', 'end_lose']
    .every(k => serverSrc.includes(k + ': [')) &&
  serverSrc.includes('character: {') &&
  ['zui_ye', 'ice_mage', 'drowned_king', 'druid', 'wanderer', 'creeper', 'illusionist', 'sha']
    .every(c => serverSrc.includes(c + ': {')),
  '场景数=' + ['start', 'hurt', 'lowhp', 'dodge', 'kill', 'dominate', 'timeout', 'end_win', 'end_lose']
    .filter(k => serverSrc.includes(k + ': [')).length);

report('S3 aiTaunt 函数：try/catch 全包 + 节流 + 每回合上限 + 单局总量上限',
  serverSrc.includes('function aiTaunt(room, ai, scene, opts)') &&
  serverSrc.includes('AI_TAUNT_LAST_AT') && serverSrc.includes('_aiTauntTurn') &&
  serverSrc.includes('state._aiTauntCount') &&
  serverSrc.includes("broadcast(room, 'chat', { playerId: ai.id, name: ai.name, text: text, isAI: true, scene: scene })"));

report('S4 pickAiTauntLine：角色专属优先 + 最近说过的不重复',
  serverSrc.includes('function pickAiTauntLine(aiPlayer, scene)') &&
  serverSrc.includes('AI_TAUNT_LOG') &&
  serverSrc.includes('AI_TAUNT_LINES.character[cid]'));

report('S5 五类触发点接入（开局 / 回合开始 / 击杀 / 被打 / 闪避 / 超时 / 结算）',
  serverSrc.includes("aiTaunt(room, ap, 'start'") &&
  serverSrc.includes("aiTaunt(room, nextPlayer, 'lowhp'") &&
  serverSrc.includes("aiTaunt(room, killer, 'kill'") &&
  serverSrc.includes("aiTaunt(tkRoom, target, 'lowhp'") &&
  serverSrc.includes("aiTaunt(room, attacker, 'dodge'") &&
  serverSrc.includes("aiTaunt(room, impatientAi, 'timeout'") &&
  serverSrc.includes("aiTaunt(room, ap, humanAlive ? 'end_win' : 'end_lose'"),
  '起点数=' + (serverSrc.match(/aiTaunt\(/g) || []).length);

report('S6 BOSS 不说话 + 召唤物不说话（isBoss 过滤）',
  serverSrc.includes("pp.isAI && !pp.isBoss") && serverSrc.includes('!target.isBoss'));

report('S7 前端聊天列表 appendChatMessage + AI 红色气泡 + 💬按钮闪烁',
  gameSrc.includes('function appendChatMessage(data)') &&
  gameSrc.includes("case 'chat':") && gameSrc.includes('appendChatMessage(msg.data)') &&
  cssSrc.includes('.chat-msg.ai') && cssSrc.includes('chatRing') &&
  gameSrc.includes("chatBtn.classList.add('chat-ring')"));

report('S8 HTML 聊天面板含消息列表 + 输入行',
  html.includes('id="chat-messages"') && html.includes('chat-input-row') &&
  cssSrc.includes('#game-screen .chat-messages'));

report('S9 自己发的消息立即入列表（不用等服务端回广播）',
  gameSrc.includes('appendChatMessage({ playerId: State.game && State.game.myId'));

report('S10 _test 钩子导出 aiTaunt/pickAiTauntLine/AI_TAUNT_LINES',
  serverSrc.includes('aiTaunt: aiTaunt,') && serverSrc.includes('pickAiTauntLine: pickAiTauntLine,') &&
  serverSrc.includes('AI_TAUNT_LINES: AI_TAUNT_LINES,'));

// ================= 运行时 =================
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
  const srv = spawn(process.execPath, [path.join(ROOT, 'tools', 'static-8899.js')], { cwd: ROOT, stdio: 'ignore' });
  await new Promise(r => setTimeout(r, 1500));

  const browser = await playwright.chromium.launch({
    executablePath: chromePath,
    args: ['--no-sandbox', '--disable-web-security']
  });
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 700 } });
  const page = await ctx.newPage();
  const pageErrs = [];
  page.on('pageerror', e => pageErrs.push(String(e)));

  // 收集前端收到的 chat 消息
  await page.addInitScript(() => {
    window.__chats = [];
    const origAdd = window.addEventListener;
    window.__patchChat = function () {
      const orig = window.handleMessage;
    };
  });

  await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1600);
  await page.evaluate(() => {
    let owned = [];
    try { owned = JSON.parse(localStorage.getItem('mc_characters') || '[]'); } catch (e) {}
    ['steve', 'sha', 'zui_ye', 'ice_mage'].forEach(id => { if (!owned.includes(id)) owned.push(id); });
    localStorage.setItem('mc_characters', JSON.stringify(owned));
  });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1800);

  // 挂 chat 采集器（劫持 appendChatMessage，用稳定包装入口的思路：直接包裹 window 上的）
  await page.evaluate(() => {
    window.__chats = [];
    const orig = window.appendChatMessage;
    window.appendChatMessage = function (d) {
      try { window.__chats.push({ name: d && d.name, text: d && d.text, isAI: !!d.isAI }); } catch (e) {}
      return orig.apply(this, arguments);
    };
    window.__t = {
      T() { return window.LocalGameServer._test; },
      room(mode) {
        let f = null;
        window.LocalGameServer._lobby.rooms.forEach(r => { if (r.state && (!mode || r.state.mode === mode)) f = r; });
        return f;
      },
      me(room) { return room.state.players.find(p => !p.isAI); },
      foe(room) { return room.state.players.find(p => p.isAI); }
    };
  });

  // ---------- U1 纯函数：台词池可用 ----------
  const u1 = await page.evaluate(() => {
    const T = window.__t.T();
    const lines = T.AI_TAUNT_LINES;
    const scenes = Object.keys(lines.common);
    const picks = [];
    const fakeAi = { id: 99, isAI: true, name: '测试AI', characterId: 'zui_ye' };
    for (let i = 0; i < 12; i++) picks.push(T.pickAiTauntLine(fakeAi, 'attack'));
    const zuiyeOnly = picks.every(l => {
      const pool = lines.character.zui_ye.attack.concat(lines.common.attack);
      return pool.indexOf(l) >= 0;
    });
    return { scenes: scenes.length, picks: picks.length, zuiyeOnly, sample: picks.slice(0, 3) };
  });
  report('U1 台词池：通用 10 场景 + pickAiTauntLine 取词合法',
    u1.scenes >= 10 && u1.picks === 12 && u1.zuiyeOnly, JSON.stringify(u1));

  // ---------- U2 角色专属优先：罪烨说罪烨的词 ----------
  const u2 = await page.evaluate(() => {
    const T = window.__t.T();
    const own = T.AI_TAUNT_LINES.character.zui_ye.start;
    const uniq = {};
    for (let i = 0; i < 8; i++) uniq[T.pickAiTauntLine({ isAI: true, characterId: 'zui_ye' }, 'start')] = 1;
    const allOwn = Object.keys(uniq).every(l => own.indexOf(l) >= 0 ||
      T.AI_TAUNT_LINES.common.start.indexOf(l) >= 0);
    const hasOwn = Object.keys(uniq).some(l => own.indexOf(l) >= 0);
    return { keys: Object.keys(uniq).length, allOwn, hasOwn };
  });
  report('U2 罪烨优先说角色专属台词', u2.allOwn && u2.hasOwn, JSON.stringify(u2));

  // ---------- U3 aiTaunt 真的会广播 chat 消息 ----------
  const u3 = await page.evaluate(() => {
    const T = window.__t.T();
    const room = window.__t.room() || { state: null };
    // 构造最小房间
    const fakeRoom = {
      state: { started: true, _gameOver: false, turn: 3, turnProgress: 1, log: [],
        players: [{ id: 501, name: 'AI小紫', isAI: true, characterId: 'ice_mage' }] },
      players: []
    };
    let broadcasted = null;
    // 通过 _test 调 aiTaunt，并用假 room.players 捕获 broadcast
    const sent = [];
    fakeRoom.players = [{ id: 777, isAI: false, ws: { readyState: 1, send() {} } }];
    const txt = T.aiTaunt(fakeRoom, fakeRoom.state.players[0], 'attack', { force: true });
    return { txt: txt || null, logHas: (fakeRoom.state.log || []).some(l => (l.message || '').indexOf('💬') === 0) };
  });
  report('U3 aiTaunt 返回台词 + 写入战斗日志（💬 前缀）', !!u3.txt && u3.logHas, JSON.stringify(u3));

  // ---------- U4 节流：连续两次（非 force）只留一条 ----------
  const u4 = await page.evaluate(() => {
    const T = window.__t.T();
    const mk = () => ({
      state: { started: true, _gameOver: false, turn: 9, turnProgress: 2, log: [],
        players: [{ id: 502, name: 'AI节流', isAI: true, characterId: 'sha' }] },
      players: []
    });
    const r1 = mk(); const a1 = T.aiTaunt(r1, r1.state.players[0], 'hurt', { force: true });
    const r2 = mk();
    // 复用同一 ai 对象（_aiTauntTurn 记录在 ai 上，但 AI_TAUNT_LAST_AT 是模块级）
    const a2 = T.aiTaunt(r2, r1.state.players[0], 'hurt', {});
    return { first: !!a1, second: a2 };
  });
  report('U4 节流：间隔不足时第二次不说话', u4.first && !u4.second, JSON.stringify(u4));

  // ---------- U5 force 可以突破节流 ----------
  const u5 = await page.evaluate(() => {
    const T = window.__t.T();
    const r = { state: { started: true, _gameOver: false, turn: 11, turnProgress: 3, log: [],
      players: [{ id: 503, name: 'AI强制', isAI: true, characterId: 'creeper' }] }, players: [] };
    const a = T.aiTaunt(r, r.state.players[0], 'kill', { force: true });
    return { ok: !!a, text: a };
  });
  report('U5 force=true 可突破节流（击杀场景）', u5.ok, JSON.stringify(u5));

  // ---------- U6 BOSS 不说话 ----------
  const u6 = await page.evaluate(() => {
    const T = window.__t.T();
    const r = { state: { started: true, _gameOver: false, turn: 12, turnProgress: 3, log: [],
      players: [{ id: 504, name: '凋灵风暴', isAI: true, isBoss: true, characterId: 'wither_storm_boss' }] }, players: [] };
    const a = T.aiTaunt(r, r.state.players[0], 'attack', { force: true });
    return { silent: !a };
  });
  report('U6 BOSS 保持沉默', u6.silent, JSON.stringify(u6));

  // ---------- U7 开局读真实对局：AI 会主动开口 ----------
  await page.evaluate(() => { window.selectMode('1v1', null); });
  await page.waitForTimeout(400);
  await page.evaluate(() => { window.selectMap('random', null); });
  await page.waitForTimeout(300);
  await page.evaluate(() => { document.querySelectorAll('.modal-overlay-v2').forEach(el => el.remove()); });
  await page.waitForTimeout(200);
  await page.click('.character-card[data-char-id="sha"]');
  await page.waitForTimeout(260);
  await page.evaluate(() => { window.confirmCharacter(); });
  await page.waitForTimeout(220);
  await page.evaluate(() => {
    // 清干净聊天列表，便于只统计本局
    const box = document.getElementById('chat-messages');
    if (box) box.innerHTML = '';
    window.__chats = [];
    window.startGame(true);
  });
  const ready = await waitFor(page, `(() => { const r = window.__t.room('1v1'); return { done: !!r && r.state.started }; })()`, 25000, 500);
  report('U7 开局成功', !!ready.done);
  // 开局台词是 1.8s 后，等足
  await page.waitForTimeout(4200);
  // 说明：case 'chat' 调用的是 game.js 闭包内的 appendChatMessage，
  // 包装 window.appendChatMessage 拦不到，因此统一以 DOM + 服务端日志为准。
  const u7 = await page.evaluate(() => {
    const r = window.__t.room('1v1');
    const box = document.getElementById('chat-messages');
    const aiRows = box ? Array.from(box.querySelectorAll('.chat-msg.ai')) : [];
    const logLines = (r.state.log || []).filter(l => (l.message || '').indexOf('💬') === 0).length;
    return {
      aiRows: aiRows.length, logLines,
      sample: aiRows.slice(0, 2).map(el => el.textContent.slice(0, 46))
    };
  });
  report('U7 开局 AI 主动发聊天挑衅（聊天框渲染 + 日志记录）',
    u7.aiRows >= 1 && u7.logLines >= 1, JSON.stringify(u7));

  // ---------- U8 聊天面板真实渲染出 AI 气泡 ----------
  await page.evaluate(() => { if (window.toggleChat) window.toggleChat(); });
  await page.waitForTimeout(400);
  const u8 = await page.evaluate(() => {
    const box = document.getElementById('chat-messages');
    const aiRows = box ? box.querySelectorAll('.chat-msg.ai') : [];
    const bar = document.getElementById('chat-bar');
    return {
      barOpen: !!(bar && bar.classList.contains('open')),
      rows: box ? box.children.length : 0,
      aiRows: aiRows.length,
      firstText: aiRows[0] ? aiRows[0].textContent.slice(0, 40) : null
    };
  });
  report('U8 聊天面板渲染 AI 红色气泡（.chat-msg.ai）',
    u8.barOpen && u8.aiRows >= 1, JSON.stringify(u8));

  // ---------- U9 💬按钮闪烁提示 ----------
  const u9 = await page.evaluate(async () => {
    const T = window.__t.T();
    const room = window.__t.room('1v1');
    const ai = window.__t.foe(room);
    const box = document.getElementById('chat-messages');
    const before = box ? box.children.length : 0;
    // 复位频控状态：AI 本回合已说过话（U7 的开局台词），否则会话被"每回合 1 条"挡住
    ai._aiTauntTurn = null;
    room.state._aiTauntCount = 0;
    if (T.__resetAiTauntThrottle) T.__resetAiTauntThrottle();
    // 直接走真实广播路径：服务端 aiTaunt → broadcast(room,'chat') → 前端 appendChatMessage
    const txt = T.aiTaunt(room, ai, 'attack', { force: true });
    await new Promise(r => setTimeout(r, 250));
    const btn = document.getElementById('chat-toggle-btn');
    // v32.53：💬 收进 ⚙️ 设置弹窗后，闪烁 fallback 到设置键/聊天项
    const settingsBtn = document.getElementById('battle-settings-btn') || document.getElementById('settings-chat-item');
    const ringEl = (btn && btn.classList.contains('chat-ring')) ? btn : ((settingsBtn && settingsBtn.classList.contains('chat-ring')) ? settingsBtn : null);
    const after = box ? box.children.length : 0;
    return {
      said: !!txt, ring: !!ringEl,
      rows: after, grew: after > before
    };
  });
  report('U9 服务端 aiTaunt 走真实链路 → 前端气泡 + 💬按钮闪烁（v32.53 起 ⚙️ 也算）',
    u9.said && u9.ring && u9.grew, JSON.stringify(u9));

  // ---------- U10 对局不受影响（AI 说话不影响回合推进） ----------
  const u10 = await page.evaluate(() => {
    const s = window.__getState();
    const r = window.__t.room('1v1');
    return { active: s._gameActive, started: r.state.started, players: r.state.players.length, turn: r.state.turn };
  });
  report('U10 AI 说话不影响对局状态', u10.active && u10.started && u10.players === 2, JSON.stringify(u10));

  report('U11 无页面JS错误', pageErrs.length === 0, pageErrs.slice(0, 3).join(' ; '));

  await browser.close();
  srv.kill();

  const pass = results.filter(r => r.ok).length;
  console.log('\n========== v32.51 AI 垃圾话: ' + pass + '/' + results.length + ' ==========');
  if (pass !== results.length) {
    console.log('失败项: ' + results.filter(r => !r.ok).map(r => r.name).join(' / '));
    process.exit(1);
  }
})().catch(e => { console.error('FATAL', e); process.exit(1); });
