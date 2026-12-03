/**
 * v32.21 音效系统 —— 专项测试
 *  1) 新增免费采样音效库（Mixkit，25 个 mp3）：普攻挥砍/射击、命中打击感、护盾弹开、格挡、
 *     TNT 爆炸、天机屠龙炮、技能法术等
 *  2) 普攻：随机挥砍变体 + 命中冲击叠层（打击感）
 *  3) 技能：63 个技能全部映射到不重复/尽量不同的音效
 *  4) 攻击带护盾目标 → 武器被弹开音效；搭方块格挡 → 格挡音效
 *  5) TNT / TNT矿车 → 爆炸音效；天机屠龙炮 → 炮击序列
 *  含源码断言 + 运行时断言（真实事件路径 + AudioSystem.play 间谍）
 */
const fs = require('fs');
const path = require('path');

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
const WWW = 'C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/mobile-app/www';

const results = [];
function report(name, ok, detail) {
  results.push({ name, ok });
  console.log((ok ? 'PASS' : 'FAIL') + ' | ' + name + (detail ? ' | ' + detail : ''));
}

// ================= 源码断言 =================
const audioSrc = fs.readFileSync(path.join(WWW, 'js/audio.js'), 'utf8');
const gameSrc = fs.readFileSync(path.join(WWW, 'js/game.js'), 'utf8');
const serverSrc = fs.readFileSync(path.join(WWW, 'js/local-server.js'), 'utf8');

// 采样库键
const libBlock = audioSrc.slice(audioSrc.indexOf('const SAMPLE_LIB = {'), audioSrc.indexOf('// 懒加载'));
const libKeys = [...libBlock.matchAll(/^\s{4}([a-zA-Z_][a-zA-Z0-9_]*):/gm)].map(m => m[1]);
report('S1 采样库 SAMPLE_LIB 至少 25 个新音效', libKeys.length >= 28,
  'count=' + libKeys.length + ' keys=' + libKeys.slice(0, 6).join(',') + '...');

const _retBlock = audioSrc.slice(-1500); // 文件尾部即为导出对象
report('S2 audio.js 导出 playAny / preload',
  _retBlock.includes('playAny') && _retBlock.includes('preload'));

report('S3 采样未就绪有合成兜底 SYNTH_FALLBACK',
  audioSrc.includes('const SYNTH_FALLBACK = {') && audioSrc.includes('if (fb && sounds[fb]) sounds[fb]();'));

report('S4 play() 支持采样库优先 + 音量参数',
  audioSrc.includes('if (SAMPLE_LIB[name]) {') && /function play\(name, volume\)/.test(audioSrc));

report('S5 后台预加载 preload() 已接入 init',
  /function preload\(\) \{/.test(audioSrc) && audioSrc.includes('setTimeout(function() { try { preload(); } catch (e) {} }, 60);'));

// 所有 lib 键都有对应 mp3 文件
const soundsDir = path.join(WWW, 'sounds');
const soundFiles = fs.readdirSync(soundsDir).filter(f => f.endsWith('.mp3'));
const libFiles = libKeys.map(k => libBlock.match(new RegExp(k + ":\\s*'([^']+)'"))[1].replace('sounds/', ''));
const missingFiles = libFiles.filter(f => !soundFiles.includes(f));
report('S6 采样库每个音效都有对应 mp3 文件', missingFiles.length === 0,
  'files=' + soundFiles.length + ' missing=' + (missingFiles.join(',') || 'none'));

// 技能音效覆盖：63 个技能都不落到 default
const skillIds = new Set();
for (const m of serverSrc.matchAll(/\{ id: '([a-z0-9_]+)', name: '[^']+', cd: \d+/g)) skillIds.add(m[1]);
const sw = gameSrc.slice(gameSrc.indexOf('// === 播放音效'), gameSrc.indexOf('// === 释放者特效 ==='));
const covered = new Set([...sw.matchAll(/case '([a-z0-9_]+)':/g)].map(m => m[1]));
const uncovered = [...skillIds].filter(x => !covered.has(x));
report('S7 全部 ' + skillIds.size + ' 个技能均有专属技能音效（无 default 落空）',
  uncovered.length === 0, 'uncovered=' + (uncovered.join(',') || 'none'));

report('S8 普攻含护盾弹开(deflect) + 挥砍变体 + 命中打击感',
  gameSrc.includes("AudioSystem.playAny(['clashDEFLECT_PLACEHOLDER'])") === false &&
  /d\.shieldAbsorb > 0\) \{[\s\S]{0,400}AudioSystem\.play\('deflect'\)/.test(gameSrc) &&
  gameSrc.includes("AudioSystem.playAny(d.isCritical ? ['slashHeavy', 'slash1'] : ['slash1', 'slash2', 'slash3']);") &&
  /playAny\(\['hit1', 'hit2', 'hit3'\]/.test(gameSrc));

report('S9 格挡事件用 block 音效',
  /function handleAttackBlockedEvent\(d\) \{[\s\S]{0,200}AudioSystem\.play\('block'\)/.test(gameSrc));

report('S10 TNT / TNT矿车 卡牌使用爆炸音效',
  /card\.id === 'tnt' \|\| card\.id === 'tnt_minecart'[\s\S]{0,200}AudioSystem\.play\('explosionSfx'\)/.test(gameSrc));

report('S11 天机屠龙炮使用炮击序列（发射/光束/轰击）',
  /tianji_dragon_cannon'\) \{[\s\S]{0,400}cannonShot[\s\S]{0,300}cannonBeam[\s\S]{0,300}cannonImpact/.test(gameSrc));

report('S12 普攻/命中随机变体调用 >= 10 处', (gameSrc.match(/AudioSystem\.playAny\(/g) || []).length >= 10,
  'count=' + (gameSrc.match(/AudioSystem\.playAny\(/g) || []).length);

// ================= 运行时 =================
const HELPERS = `
window.__sfx = [];
window.__installSfxSpy = function() {
  if (window.__sfxSpyInstalled) return;
  window.__sfxSpyInstalled = true;
  const _p = AudioSystem.play, _pa = AudioSystem.playAny;
  AudioSystem.play = function(n, v) { try { window.__sfx.push(n); } catch(e){} return _p.apply(this, arguments); };
  AudioSystem.playAny = function(arr, v) {
    try { window.__sfx.push('ANY:' + (arr||[]).join('|')); } catch(e){}
    return _pa.apply(this, arguments);
  };
};
window.__t = {
  rooms() { const out = []; window.LocalGameServer._lobby.rooms.forEach(r => { if (r.state && r.state.started) out.push(r); }); return out; },
  room(mode) { let f = null; window.__t.rooms().forEach(r => { if (!mode || r.state.mode === mode) f = r; }); return f; },
  me(room) { return room.state.players.find(p => !p.isAI); },
  foe(room) { return room.state.players.find(p => p.isAI && p.alive); },
  clearArea(room) { const st = room.state; for (let y=0;y<8;y++) for (let x=0;x<8;x++) st.board[y][x].passable = true; },
  resetAction(room) { room.state.actionUsed = { move:false, attack:false, card:false, charge:false }; },
  noDodge(p) { p.hand = (p.hand||[]).filter(c => c.id !== 'dodge' && c.id !== 'perfect_dodge'); p.dodgesUsedThisTurn = 99; }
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
  await page.waitForTimeout(1500);
  await page.evaluate(() => {
    let owned = [];
    try { owned = JSON.parse(localStorage.getItem('mc_characters') || '[]'); } catch (e) {}
    ['sha', 'steve'].forEach(id => { if (!owned.includes(id)) owned.push(id); });
    localStorage.setItem('mc_characters', JSON.stringify(owned));
  });
  await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1800);
  await page.evaluate(HELPERS);
  await page.evaluate(() => { window.__installSfxSpy(); });
};

async function makeGame(page, charId) {
  await page.evaluate(() => { window.selectMode('1v1', null); });
  await page.waitForTimeout(400);
  await page.evaluate(() => { window.selectMap('random', null); });
  await page.waitForTimeout(280);
  await page.evaluate(() => {
    document.querySelectorAll('.modal-overlay-v2').forEach(el => el.remove());
    const cb = document.getElementById('clone-control-bar'); if (cb) cb.remove();
  });
  await page.waitForTimeout(180);
  await page.click('.character-card[data-char-id="' + charId + '"]');
  await page.waitForTimeout(200);
  await page.evaluate(() => { window.confirmCharacter(); });
  await page.waitForTimeout(200);
  await page.evaluate(() => { window.startGame(true); });
  const ready = await waitFor(page, `(() => {
    const r = window.__t.room('1v1');
    return { done: !!r && r.state.players.length >= 2 && r.state.players.some(p => !p.isAI && p.characterId === '${charId}') };
  })()`, 25000, 500);
  await page.waitForTimeout(800);
  await page.evaluate(() => { document.querySelectorAll('.modal-overlay-v2').forEach(el => el.remove()); });
  return ready.done;
}

(async () => {
  const browser = await playwright.chromium.launch({ headless: true, executablePath: chromePath });
  const page = await browser.newPage({ viewport: { width: 420, height: 900 } });
  const pageErrors = [];
  page.on('pageerror', e => pageErrors.push(String(e).slice(0, 200)));

  await boot(page);

  // ---- U0 AudioSystem 暴露与采样库 ----
  const u0 = await page.evaluate(() => ({
    play: typeof AudioSystem.play, playAny: typeof AudioSystem.playAny, preload: typeof AudioSystem.preload
  }));
  report('U0 AudioSystem 暴露 play/playAny/preload',
    u0.play === 'function' && u0.playAny === 'function' && u0.preload === 'function', JSON.stringify(u0));

  const built = await makeGame(page, 'steve');
  report('U0b 建局成功（steve 1v1）', built, 'built=' + built);
  await page.waitForTimeout(400);

  // ---- U1 普攻：挥砍变体 + 命中打击感 ----
  const u1 = await page.evaluate(async () => {
    const r = window.__t.room('1v1'); const me = window.__t.me(r); const foe = window.__t.foe(r);
    const T = window.LocalGameServer._test;
    window.__t.clearArea(r); window.__t.noDodge(foe);
    me.position = { x: 3, y: 4 }; foe.position = { x: 4, y: 4 };
    foe.hp = 200; foe.maxHp = 200; foe.armor = 0; foe.shield = 0; foe.alive = true;
    me.alive = true; me.attack = 5;
    window.__t.resetAction(r);
    window.__sfx = [];
    T.handleAttack(r, me, { targetId: foe.id });
    await new Promise(res => setTimeout(res, 500));
    return { sfx: window.__sfx.slice(), foeHp: foe.hp };
  });
  const u1has = (k) => u1.sfx.some(s => s.startsWith(k) || (s.startsWith('ANY:') && s.includes(k)));
  report('U1 普攻：播放挥砍(slash*) + 命中(hit*) + 受伤',
    (u1has('ANY:slash') || u1has('slash')) && u1has('ANY:hit') && u1.sfx.includes('hurt'),
    JSON.stringify(u1.sfx));

  // ---- U2 攻击带护盾目标 → 武器被弹开(deflect) ----
  const u2 = await page.evaluate(async () => {
    const r = window.__t.room('1v1'); const me = window.__t.me(r); const foe = window.__t.foe(r);
    const T = window.LocalGameServer._test;
    window.__t.clearArea(r); window.__t.noDodge(foe);
    me.position = { x: 3, y: 4 }; foe.position = { x: 4, y: 4 };
    foe.hp = 200; foe.maxHp = 200; foe.armor = 0; foe.alive = true;
    foe.shield = 100;   // 有护盾 → 武器被弹开
    me.alive = true; window.__t.resetAction(r);
    window.__sfx = [];
    T.handleAttack(r, me, { targetId: foe.id });
    await new Promise(res => setTimeout(res, 500));
    return { sfx: window.__sfx.slice(), shield: foe.shield };
  });
  report('U2 ★攻击有护盾目标 → 播放 deflect(武器被弹开)',
    u2.sfx.includes('deflect'), JSON.stringify(u2));

  // ---- U3 搭方块格挡 → block 音效 ----
  const u3 = await page.evaluate(async () => {
    const r = window.__t.room('1v1'); const me = window.__t.me(r); const foe = window.__t.foe(r);
    const T = window.LocalGameServer._test;
    window.__t.clearArea(r); window.__t.noDodge(foe);
    me.position = { x: 3, y: 4 }; foe.position = { x: 4, y: 4 };
    foe.hp = 200; foe.maxHp = 200; foe.shield = 0; foe.alive = true;
    foe.blockCharges = 1;  // 搭方块护盾 → 格挡
    me.alive = true; window.__t.resetAction(r);
    window.__sfx = [];
    T.handleAttack(r, me, { targetId: foe.id });
    await new Promise(res => setTimeout(res, 500));
    return { sfx: window.__sfx.slice() };
  });
  report('U3 ★搭方块格挡 → 播放 block 音效',
    u3.sfx.includes('block'), JSON.stringify(u3.sfx));

  // ---- U4 TNT 卡牌 → 爆炸音效 ----
  const u4 = await page.evaluate(async () => {
    const r = window.__t.room('1v1'); const me = window.__t.me(r); const foe = window.__t.foe(r);
    window.__t.clearArea(r); window.__t.noDodge(foe);
    me.position = { x: 3, y: 4 }; foe.position = { x: 4, y: 4 };
    foe.hp = 200; foe.maxHp = 200; foe.armor = 0; foe.shield = 0; foe.alive = true;
    me.alive = true; window.__t.resetAction(r);
    const card = { uid: 'test_tnt_1', id: 'tnt', name: 'TNT', type: 'damage', value: 10, range: 3, rarity: 'common' };
    me.hand.push(card);
    window.__sfx = [];
    window.send('game_action', { action: 'use_card', cardUid: 'test_tnt_1', targetId: foe.id });
    await new Promise(res => setTimeout(res, 700));
    return { sfx: window.__sfx.slice() };
  });
  report('U4 ★TNT 卡牌 → 播放 explosionSfx 爆炸音效',
    u4.sfx.includes('explosionSfx'), JSON.stringify(u4.sfx));

  // ---- U5 技能（史蒂夫大招·下界合金剑）→ impactBig 专属音效 ----
  const u5 = await page.evaluate(async () => {
    const r = window.__t.room('1v1'); const me = window.__t.me(r); const foe = window.__t.foe(r);
    window.__t.clearArea(r); window.__t.noDodge(foe);
    me.position = { x: 3, y: 4 }; foe.position = { x: 4, y: 4 };
    foe.hp = 200; foe.maxHp = 200; foe.armor = 0; foe.shield = 0; foe.alive = true;
    me.alive = true; me.skillCooldowns = {}; window.__t.resetAction(r);
    window.__sfx = [];
    window.send('game_action', { action: 'use_skill', skillId: 'netherite_sword' });
    await new Promise(res => setTimeout(res, 700));
    return { sfx: window.__sfx.slice(), foeHp: foe.hp };
  });
  report('U5 ★技能（下界合金剑大招）→ 播放 impactBig 专属技能音效',
    u5.sfx.includes('impactBig'), JSON.stringify(u5.sfx));

  // ---- U6 天机屠龙炮 → 炮击序列（秒杀会结束对局，故放最后） ----
  const u6 = await page.evaluate(async () => {
    const r = window.__t.room('1v1'); const me = window.__t.me(r); const foe = window.__t.foe(r);
    window.__t.clearArea(r); window.__t.noDodge(foe);
    me.position = { x: 3, y: 4 }; foe.position = { x: 4, y: 4 };
    foe.hp = 200; foe.maxHp = 200; foe.armor = 0; foe.shield = 0; foe.alive = true;
    me.alive = true; window.__t.resetAction(r);
    const card = { uid: 'test_cannon_1', id: 'tianji_dragon_cannon', name: '天基屠龙炮', type: 'instakill', range: 3, rarity: 'legendary' };
    me.hand.push(card);
    window.__sfx = [];
    window.send('game_action', { action: 'use_card', cardUid: 'test_cannon_1', targetId: foe.id });
    await new Promise(res => setTimeout(res, 900));
    return { sfx: window.__sfx.slice() };
  });
  report('U6 ★天机屠龙炮 → 播放 cannonShot 炮击音效',
    u6.sfx.includes('cannonShot'), JSON.stringify(u6.sfx));

  // ---- U7 采样文件可 HTTP 加载 ----
  const u7 = await page.evaluate(async () => {
    const names = ['slash1', 'hit1', 'deflect', 'block', 'explosion_sfx', 'cannon_shot', 'magic1'];
    const out = {};
    for (const n of names) {
      try {
        const res = await fetch('sounds/' + n + '.mp3');
        const buf = await res.arrayBuffer();
        out[n] = { status: res.status, type: (res.headers.get('content-type') || ''), bytes: buf.byteLength };
      } catch (e) { out[n] = { error: String(e).slice(0, 40) }; }
    }
    return out;
  });
  const u7ok = Object.values(u7).every(v => v.status === 200 && v.bytes > 2000);
  report('U7 采样 mp3 可通过 HTTP 加载（200 + 非空）', u7ok,
    JSON.stringify(Object.entries(u7).map(([k, v]) => k + ':' + (v.bytes || v.error))).slice(0, 220));

  report('U8 无 JS 运行时报错', pageErrors.length === 0, pageErrors.slice(0, 3).join(' || ').slice(0, 200));

  const fails = results.filter(x => !x.ok);
  console.log('===== SUMMARY: ' + (results.length - fails.length) + '/' + results.length + ' PASS =====');
  if (fails.length) fails.forEach(f => console.log('  FAIL: ' + f.name));
  await browser.close();
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.error('FATAL', e); process.exit(1); });
