/**
 * v32.23 白昼（战士）—— 专项测试
 *  1) 角色定义：战士/血35/攻7/甲3/距2，四技能 + 大招时停
 *  2) 合金匕首：同行/列4格直线贯穿，10伤+1剑气；斜向拒绝
 *  3) 鱼竿：5格内敌人拉到身前 + 5伤 + 1剑气
 *  4) 斩击：2格AOE 15伤 + 2剑气
 *  5) 时停大招：刷新一二技能CD + 消耗3格内剑气（每层3伤+10%易伤）+ 3回合4护甲（armor_boost）
 *  6) 前端：目标选择/高亮/图标/音效/大招视频/AI/快照/商店
 * 含源码断言 + 运行时断言（真实 UI 点击）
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
  rooms() { const out = []; window.LocalGameServer._lobby.rooms.forEach(r => { if (r.state && r.state.started) out.push(r); }); return out; },
  room(mode) { let f = null; window.__t.rooms().forEach(r => { if (!mode || r.state.mode === mode) f = r; }); return f; },
  me(room) { return room.state.players.find(p => !p.isAI); },
  foe(room) { return room.state.players.find(p => p.isAI && p.alive); },
  clearArea(room) { const st = room.state; for (let y=0;y<8;y++) for (let x=0;x<8;x++) st.board[y][x].passable = true; },
  resetAction(room) { room.state.actionUsed = { move:false, attack:false, card:false, charge:false }; }
};
window.__events = []; window.__errors = [];
window.__clearSpy = function() { window.__events = []; window.__errors = []; };
window.__installSpy = function() {
  if (window.__spyInstalled) return;
  window.__spyInstalled = true;
  const _orig = JSON.parse;
  JSON.parse = function(s, r) {
    const m = _orig.call(JSON, s, r);
    try {
      if (m && typeof m === 'object') {
        if (m.type === 'game_update' && m.data) {
          window.__events.push({ ev: m.data.event, d: m.data.data || m.data });
        } else if (m.type === 'error') {
          window.__errors.push(m.data && m.data.message);
        }
      }
    } catch (e) {}
    return m;
  };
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
    ['baizhou', 'sha', 'steve'].forEach(id => { if (!owned.includes(id)) owned.push(id); });
    localStorage.setItem('mc_characters', JSON.stringify(owned));
  });
  await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2000);
  await page.evaluate(HELPERS);
  await page.evaluate(() => { window.__installSpy(); });
};

async function makeGame(page, charId) {
  await page.evaluate(() => { window.selectMode('1v1', null); });
  await page.waitForTimeout(450);
  await page.evaluate(() => { window.selectMap('random', null); });
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    document.querySelectorAll('.modal-overlay-v2').forEach(el => el.remove());
    const cb = document.getElementById('clone-control-bar'); if (cb) cb.remove();
  });
  await page.waitForTimeout(200);
  await page.click('.character-card[data-char-id="' + (charId || 'baizhou') + '"]');
  await page.waitForTimeout(220);
  await page.evaluate(() => { window.confirmCharacter(); });
  await page.waitForTimeout(220);
  await page.evaluate(() => { window.startGame(true); });
  const ready = await waitFor(page, `(() => {
    const r = window.__t.room('1v1');
    return { done: !!r && r.state.players.length >= 2 && r.state.players.some(p => !p.isAI && p.characterId === '${charId || 'baizhou'}') };
  })()`, 25000, 500);
  await page.waitForTimeout(1000);
  await page.evaluate(() => { document.querySelectorAll('.modal-overlay-v2').forEach(el => el.remove()); });
  return ready.done;
}

const clickSkillByName = (page, name) => page.evaluate((n) => {
  const b = Array.from(document.querySelectorAll('#skills-bar .skill-btn, #ult-slot .skill-btn')).find(x => {
    const s = x.querySelector('.skill-name'); return s && s.textContent.trim() === n;
  });
  if (b) { b.click(); return true; } return false;
}, name);
const toastText = (page) => page.evaluate(() => { const t = document.getElementById('toast'); return t ? t.textContent : null; });
const actionMode = (page) => page.evaluate(() => window.__getState().actionMode);

(async () => {
  // ============ S. 源码断言 ============
  const lsrc = fs.readFileSync(ROOT + '/js/local-server.js', 'utf8');
  const gsrc = fs.readFileSync(ROOT + '/js/game.js', 'utf8');
  const isrc = fs.readFileSync(ROOT + '/index.html', 'utf8');
  const ssrc = fs.readFileSync(ROOT + '/sw.js', 'utf8');

  // v32.26 平衡：白昼攻击 7→6、充能攻击 10→9（血35/甲3/距2/epic/贴图不变）
  report('S1 角色定义：白昼（战士/血35/攻6/甲3/距2/epic/贴图）',
    lsrc.includes("'baizhou': { id: 'baizhou', name: '白昼', rarity: 'epic', icon: '🗡️', class: '战士', image: 'images/baizhou.jpg', hp: 35, maxHp: 35, attack: 6, chargedAttack: 9, attackRange: 2, moveRange: 2, armor: 3"));

  report('S2 四技能定义齐备（合金匕首/鱼竿/斩击/时停）',
    lsrc.includes("id: 'alloy_dagger', name: '合金匕首', cd: 3")
      && lsrc.includes("id: 'fishing_rod', name: '鱼竿', cd: 3")
      && lsrc.includes("id: 'slash_strike', name: '斩击', cd: 5")
      && lsrc.includes("id: 'time_stop', name: '时停', cd: 5"));

  report('S3 合金匕首：同行/列校验 + 直线贯穿 + 10伤+1剑气',
    /case 'alloy_dagger':[\s\S]{0,800}合金匕首只能向横竖/.test(lsrc)
      && /case 'alloy_dagger':[\s\S]{0,2500}u\.swordQi = \(u\.swordQi \|\| 0\) \+ 1;/.test(lsrc));

  report('S4 鱼竿：5格内拉到身前 + 5伤+1剑气',
    /case 'fishing_rod':[\s\S]{0,300}manhattanDistance\(player\.position, p\.position\) <= 5/.test(lsrc)
      && /case 'fishing_rod':[\s\S]{0,3000}t\.swordQi = \(t\.swordQi \|\| 0\) \+ 1;/.test(lsrc));

  report('S5 斩击：2格AOE 15伤+2剑气',
    /case 'slash_strike':[\s\S]{0,800}applyDamage\(t, 15, state, player\)/.test(lsrc)
      && /case 'slash_strike':[\s\S]{0,1200}t\.swordQi = \(t\.swordQi \|\| 0\) \+ 2;/.test(lsrc));

  report('S6 时停：刷新一二技能CD + 每层3伤+10%易伤 + 3回合4护甲',
    /case 'time_stop':[\s\S]{0,300}skillCooldowns\['alloy_dagger'\] = 0;/.test(lsrc)
      && /case 'time_stop':[\s\S]{0,400}skillCooldowns\['fishing_rod'\] = 0;/.test(lsrc)
      && /for \(let i = 0; i < stacks; i\+\+\) \{\s*[\s\S]{0,120}type: 'vulnerable', ampPct: 0\.1, duration: 2/.test(lsrc)
      && /type: 'armor_boost', amount: 4, duration: 3/.test(lsrc));

  report('S7 armor_boost：applyDamage 临时护甲加成 + 效果倒计时',
    /if \(e\.type === 'armor_boost' && e\.amount\) effArmor \+= e\.amount;/.test(lsrc)
      && /if \(e\.type === 'armor_boost'\) \{\s*[\s\S]{0,80}e\.duration--;/);

  report('S8 无友伤：合金匕首/鱼竿/斩击均排除队友',
    /case 'alloy_dagger':[\s\S]{0,1000}isSameTeam\(state, player, p\)/.test(lsrc)
      && /case 'fishing_rod':[\s\S]{0,400}isSameTeam\(state, player, p\)/.test(lsrc)
      && /case 'slash_strike':[\s\S]{0,400}isSameTeam\(state, player, p\)/.test(lsrc));

  report('S9 快照下发 swordQi（两处）',
    (lsrc.match(/swordQi: gp\.swordQi \|\| 0,/g) || []).length === 2);

  report('S10 AI：白昼入池 + 射程表 + case + 优先级',
    lsrc.includes("'illusionist', 'sha', 'baizhou', 'drowned_king', 'ice_mage', 'druid', 'wanderer', 'creeper', 'zui_ye', 'ender_dragon', 'mr_colder']")
      && lsrc.includes("'alloy_dagger': 4, 'fishing_rod': 0, 'slash_strike': 2, 'time_stop': 0")
      && /case 'alloy_dagger': \{[\s\S]{0,600}pickBestSkillTarget/.test(lsrc)
      && /case 'time_stop': \{[\s\S]{0,600}swordQi/.test(lsrc)
      && lsrc.includes("'slash_strike': 1, 'time_stop': 2, 'alloy_dagger': 2, 'fishing_rod': 3"));

  report('S11 商店条目：白昼（epic/250/战士）',
    lsrc.includes("{ id: 'baizhou', name: '白昼', rarity: 'epic', icon: '🗡️', price: 250"));

  report('S12 前端：目标选择/召唤物射程/图标名称/高亮',
    (gsrc.match(/'alloy_blade', 'round_kick', 'alloy_dagger'\]/g) || []).length === 1
      && gsrc.includes("'illusion_arrow: 3, soul_recoil: 3, alloy_blade: 3, alloy_dagger: 4'") === false
      && gsrc.includes('alloy_blade: 3, alloy_dagger: 4')
      && gsrc.includes("'alloy_dagger': '🗡️', 'fishing_rod': '🎣', 'slash_strike': '⚔️', 'time_stop': '⏱️'")
      && gsrc.includes("'alloy_dagger': '合金匕首', 'fishing_rod': '鱼竿', 'slash_strike': '斩击', 'time_stop': '时停'")
      && gsrc.includes('v32.23 白昼·合金匕首：高亮同行/列4格内敌人'));

  report('S13 前端：时停大招视频 + 多段音效 + 技能音效映射',
    gsrc.includes("playUltimateVideo('videos/baizhou_ult.mp4'")
      && /case 'time_stop': \{[\s\S]{0,600}AudioSystem\.play\('magicCast'\)/.test(gsrc)
      && /case 'alloy_dagger':\s*[\s\S]{0,200}AudioSystem\.play\('slash1'\)/.test(gsrc)
      && /case 'fishing_rod':\s*[\s\S]{0,200}AudioSystem\.play\('whooshFast'\)/.test(gsrc)
      && /case 'slash_strike':\s*[\s\S]{0,200}AudioSystem\.play\('slashHeavy'\)/.test(gsrc));

  report('S14 素材：贴图 + 大招视频有效',
    fs.existsSync(ROOT + '/images/baizhou.jpg')
      && fs.statSync(ROOT + '/images/baizhou.jpg').size > 10000
      && fs.existsSync(ROOT + '/videos/baizhou_ult.mp4')
      && fs.readFileSync(ROOT + '/videos/baizhou_ult.mp4').slice(4, 8).toString('ascii') === 'ftyp');

  report('S15 版本号已 bump（game/local-server 带版本号参数 + sw 缓存名）',
    /js\/game\.js\?v=\d+/.test(isrc) && /js\/local-server\.js\?v=\d+/.test(isrc)
      && /CACHE_NAME = 'mc-card-battle-v1\.\d+\.\d+'/.test(ssrc));

  // ============ 运行时 ============
  const browser = await playwright.chromium.launch({ headless: true, executablePath: chromePath });
  const page = await browser.newPage({ viewport: { width: 420, height: 900 } });
  const pageErrors = [];
  page.on('pageerror', e => pageErrors.push(String(e).slice(0, 200)));

  await boot(page);
  const g1 = await makeGame(page, 'baizhou');
  if (!g1) { console.log('FATAL: 开局失败'); await browser.close(); process.exit(1); }
  report('U1 白昼开局成功（1v1，我方为白昼）', true);

  // ---- R1 合金匕首：斜向不生效 + 同行列4格命中（10伤+1剑气） ----
  const r1 = await page.evaluate(() => {
    const r = window.__t.room('1v1'); const st = r.state; const T = window.LocalGameServer._test;
    window.__t.clearArea(r);
    const me = window.__t.me(r); const foe = window.__t.foe(r);
    me.position = { x: 3, y: 4 }; me.hp = 35; me.maxHp = 35; me.alive = true; me.skillCooldowns = {}; me.swordQi = 0;
    foe.position = { x: 4, y: 3 }; foe.hp = 40; foe.maxHp = 40; foe.armor = 0; foe.shield = 0; foe.effects = []; foe.alive = true; foe.swordQi = 0;
    st.currentPlayerIndex = st.players.indexOf(me);
    window.__t.resetAction(r);
    // 斜向 → 应不生效（无伤无剑气）
    T.handleUseSkill(r, me, { skillId: 'alloy_dagger', targetId: foe.id });
    const diagHp = foe.hp, diagQi = foe.swordQi || 0;
    // 同行4格 → 命中
    me.skillCooldowns = {};
    foe.position = { x: 7, y: 4 };
    window.__t.resetAction(r);
    T.handleUseSkill(r, me, { skillId: 'alloy_dagger', targetId: foe.id });
    return { diagHp, diagQi, foeHp: foe.hp, foeQi: foe.swordQi || 0 };
  });
  report('R1 合金匕首：斜向不生效；同行4格命中 -10血+1剑气',
    r1.diagHp === 40 && r1.diagQi === 0 && r1.foeHp === 30 && r1.foeQi === 1,
    JSON.stringify(r1));

  // ---- R2 鱼竿：5格内拉到身前 + 5伤+1剑气 ----
  const r2 = await page.evaluate(() => {
    const r = window.__t.room('1v1'); const T = window.LocalGameServer._test;
    const me = window.__t.me(r); const foe = window.__t.foe(r);
    me.position = { x: 3, y: 4 }; me.alive = true; me.skillCooldowns = {};
    foe.position = { x: 3, y: 0 }; foe.hp = 40; foe.maxHp = 40; foe.armor = 0; foe.shield = 0; foe.effects = []; foe.alive = true; foe.swordQi = 0;
    window.__t.resetAction(r);
    window.__clearSpy();
    T.handleUseSkill(r, me, { skillId: 'fishing_rod' });
    const dist = Math.abs(foe.position.x - me.position.x) + Math.abs(foe.position.y - me.position.y);
    return { dist, foeHp: foe.hp, foeQi: foe.swordQi || 0, errs: window.__errors.slice() };
  });
  report('R2 鱼竿：拉到身前(距离1) -5血+1剑气',
    r2.dist === 1 && r2.foeHp === 35 && r2.foeQi === 1, JSON.stringify(r2));

  // ---- R3 斩击：2格AOE 15伤+2剑气 ----
  const r3 = await page.evaluate(() => {
    const r = window.__t.room('1v1'); const T = window.LocalGameServer._test;
    const me = window.__t.me(r); const foe = window.__t.foe(r);
    me.position = { x: 3, y: 4 }; me.alive = true; me.skillCooldowns = {};
    foe.position = { x: 4, y: 5 }; foe.hp = 40; foe.maxHp = 40; foe.armor = 0; foe.shield = 0; foe.effects = []; foe.alive = true; foe.swordQi = 0;
    window.__t.resetAction(r);
    window.__clearSpy();
    T.handleUseSkill(r, me, { skillId: 'slash_strike' });
    return { foeHp: foe.hp, foeQi: foe.swordQi || 0, errs: window.__errors.slice() };
  });
  report('R3 斩击：2格AOE -15血+2剑气', r3.foeHp === 25 && r3.foeQi === 2, JSON.stringify(r3));

  // ---- R4 时停：刷新CD + 消耗剑气（每层3伤+10%易伤）+ 4甲3回合 ----
  const r4 = await page.evaluate(() => {
    const r = window.__t.room('1v1'); const st = r.state; const T = window.LocalGameServer._test;
    const me = window.__t.me(r); const foe = window.__t.foe(r);
    me.position = { x: 3, y: 4 }; me.alive = true; me.effects = [];
    me.skillCooldowns = { alloy_dagger: 3, fishing_rod: 3, slash_strike: 0 };
    foe.position = { x: 4, y: 4 }; foe.hp = 40; foe.maxHp = 40; foe.armor = 0; foe.shield = 0; foe.alive = true; foe.swordQi = 3; foe.effects = [];
    window.__t.resetAction(r);
    window.__clearSpy();
    T.handleUseSkill(r, me, { skillId: 'time_stop' });
    const vulns = (foe.effects || []).filter(e => e.type === 'vulnerable' && e.source === 'time_stop').length;
    const boost = (me.effects || []).find(e => e.type === 'armor_boost');
    // 验证易伤增伤：10伤 → 10*1.3=13
    const hpBefore = foe.hp;
    T.applyDamage(foe, 10, st, me);
    const ampDmg = hpBefore - foe.hp;
    // 验证 armor_boost 护甲：me 护甲 3+4=7 → 10伤只扣3
    const myHpBefore = me.hp;
    T.applyDamage(me, 10, st, foe);
    return {
      cdDagger: me.skillCooldowns.alloy_dagger, cdRod: me.skillCooldowns.fishing_rod,
      foeHp: foe.hp, foeQi: foe.swordQi || 0, vulns, boost: boost ? { amount: boost.amount, duration: boost.duration } : null,
      ampDmg, myLoss: myHpBefore - me.hp
    };
  });
  report('R4 时停：CD刷新+剑气消耗-9血+3层易伤+4甲(3回合)',
    r4.cdDagger === 0 && r4.cdRod === 0 && r4.foeHp === 18 && r4.foeQi === 0 && r4.vulns === 3
      && r4.boost && r4.boost.amount === 4 && r4.boost.duration === 3,
    JSON.stringify(r4));
  report('R5 易伤增伤 10→13 / 时停护甲减伤 10→3',
    r4.ampDmg === 13 && r4.myLoss === 3, JSON.stringify({ ampDmg: r4.ampDmg, myLoss: r4.myLoss }));

  // ---- U2 真实UI：点【合金匕首】→ 进选目标态 → 点敌人 → 确认释放 ----
  await page.evaluate(() => {
    const r = window.__t.room('1v1'); const st = r.state;
    const me = window.__t.me(r); const foe = window.__t.foe(r);
    window.__t.clearArea(r);
    me.position = { x: 2, y: 4 }; me.hp = 35; me.alive = true; me.skillCooldowns = {}; me.effects = [];
    foe.position = { x: 5, y: 4 }; foe.hp = 40; foe.maxHp = 40; foe.armor = 0; foe.shield = 0; foe.alive = true; foe.swordQi = 0; foe.effects = [];
    st.currentPlayerIndex = st.players.indexOf(me);
    window.__t.resetAction(r);
    const cs = window.__getState().game;
    cs.currentPlayerId = me.id; cs.myId = me.id;
    const cme = cs.players.find(p => p.id === me.id);
    if (cme) { cme.position = { x: 2, y: 4 }; cme.skillCooldowns = {}; }
    window.__clearSpy();
  });
  await page.waitForTimeout(500);
  const u2a = await clickSkillByName(page, '合金匕首');
  await page.waitForTimeout(400);
  const u2m = await actionMode(page);
  // 点敌方棋子
  const u2b = await page.evaluate(() => {
    const r = window.__t.room('1v1'); const foe = window.__t.foe(r);
    const piece = document.getElementById('piece-' + foe.id);
    if (piece) { piece.click(); return true; } return false;
  });
  await page.waitForTimeout(300);
  // 确认条
  const u2c = await page.evaluate(() => {
    const bar = document.getElementById('skill-confirm-bar');
    const btn = bar ? bar.querySelector('.confirm-btn, .skill-confirm-btn, button') : null;
    if (btn) { btn.click(); return true; }
    // 兜底：回车确认 / 直接点确认按钮 id
    const ok = document.getElementById('skill-confirm-ok');
    if (ok) { ok.click(); return true; }
    return false;
  });
  await page.waitForTimeout(700);
  const u2r = await page.evaluate(() => {
    const r = window.__t.room('1v1'); const foe = window.__t.foe(r);
    return { foeHp: foe.hp, foeQi: foe.swordQi || 0, errs: window.__errors.slice() };
  });
  report('U2 真实UI：合金匕首选目标→确认→-10血+1剑气',
    u2a && u2m === 'skill_target_piece' && u2b && u2c && u2r.foeHp === 30 && u2r.foeQi === 1,
    JSON.stringify({ u2a, u2m, u2b, u2c, r: u2r }));

  // ---- U3 真实UI：时停大招按钮可点且立即结算 ----
  await page.evaluate(() => {
    const r = window.__t.room('1v1'); const st = r.state;
    const me = window.__t.me(r); const foe = window.__t.foe(r);
    me.skillCooldowns = {}; me.effects = []; me.position = { x: 3, y: 4 };
    foe.position = { x: 4, y: 4 }; foe.swordQi = 2; foe.hp = 40; foe.effects = [];
    st.currentPlayerIndex = st.players.indexOf(me);
    window.__t.resetAction(r);
    const cs = window.__getState().game;
    cs.currentPlayerId = me.id; cs.myId = me.id;
    window.__clearSpy();
  });
  await page.waitForTimeout(500);
  const u3a = await clickSkillByName(page, '时停');
  await page.waitForTimeout(700);
  const u3r = await page.evaluate(() => {
    const r = window.__t.room('1v1');
    const me = window.__t.me(r); const foe = window.__t.foe(r);
    return { foeHp: foe.hp, foeQi: foe.swordQi || 0, cdDagger: me.skillCooldowns.alloy_dagger, boost: (me.effects || []).some(e => e.type === 'armor_boost') };
  });
  report('U3 真实UI：点【时停】→ 消耗2层剑气-6血 + 4甲 + CD刷新',
    u3a && u3r.foeHp === 34 && u3r.foeQi === 0 && u3r.cdDagger === 0 && u3r.boost,
    JSON.stringify({ u3a, r: u3r }));

  report('U4 无 JS 运行时报错', pageErrors.length === 0, pageErrors.slice(0, 3).join(' || ').slice(0, 200));

  const fails = results.filter(x => !x.ok);
  console.log('===== SUMMARY: ' + (results.length - fails.length) + '/' + results.length + ' PASS =====');
  if (fails.length) fails.forEach(f => console.log('  FAIL: ' + f.name));
  await browser.close();
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.error('FATAL', e); process.exit(1); });
