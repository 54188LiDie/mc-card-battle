/**
 * v32.17 验证（headless playwright / 离线 LocalGameServer）：新角色「刹」（刺客）
 *  A. 源码断言：角色定义/三技能+觉醒/三连击/怒气/连斩回合结算/AI接入/前端UI与特效
 *  B. 运行时：三连击3次普攻+怒气、觉醒自动触发(回血+攻+全伤害增伤)、合金弯刀破盾、横踢击退削甲、连斩AOE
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
  resetAction(room) { const st = room.state; st.actionUsed = { move: false, attack: false, card: false, charge: false }; }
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

async function waitFor(page, exprFn, timeoutMs, intervalMs) {
  const deadline = Date.now() + timeoutMs; let last = null;
  while (Date.now() < deadline) {
    last = await page.evaluate(exprFn);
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
    ['steve', 'alex', 'illusionist', 'blood_abyss', 'a_camp', 'sha'].forEach(id => { if (!owned.includes(id)) owned.push(id); });
    localStorage.setItem('mc_characters', JSON.stringify(owned));
  });
  await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2200);
  await page.evaluate(HELPERS);
};

async function makeGame(page, mode, charId) {
  await page.evaluate((m) => { window.selectMode(m, null); }, mode);
  await page.waitForTimeout(450);
  await page.evaluate(() => { window.selectMap('random', null); });
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    document.querySelectorAll('.modal-overlay-v2').forEach(el => el.remove());
    const shop = document.getElementById('evolution-shop-modal'); if (shop) shop.remove();
  });
  await page.waitForTimeout(200);
  await page.click('.character-card[data-char-id="' + (charId || 'sha') + '"]');
  await page.waitForTimeout(220);
  await page.evaluate(() => { window.confirmCharacter(); });
  await page.waitForTimeout(220);
  await page.evaluate(() => { window.startGame(true); });
  const ready = await waitFor(page, `((m, c) => {
    const r = window.__t.room(m);
    return { done: !!r && r.state.players.length >= 2 && r.state.players.some(p => !p.isAI && p.characterId === c) };
  })('${mode}', '${charId || 'sha'}')`, 25000, 500);
  await page.evaluate(() => { window.__installSpy(); window.__clearSpy(); });
  return ready.done;
}

(async () => {
  // ============ S. 源码断言 ============
  const lsrc = fs.readFileSync(ROOT + '/js/local-server.js', 'utf8');
  const gsrc = fs.readFileSync(ROOT + '/js/game.js', 'utf8');

  report('S1 角色定义：刹(刺客/血22/攻5/甲5/距3/贴图)',
    /'sha': \{ id: 'sha', name: '刹', rarity: 'epic', icon: '🥷', class: '刺客', image: 'images\/sha\.jpg', hp: 22, maxHp: 22, attack: 5.*?armor: 5/s.test(lsrc));

  report('S2 三技能+大招定义',
    lsrc.includes("{ id: 'alloy_blade', name: '合金弯刀', cd: 3")
      && lsrc.includes("{ id: 'round_kick', name: '横踢打击', cd: 2")
      && lsrc.includes("{ id: 'blade_dance', name: '连斩', cd: 3")
      && /ultimate: \{ id: 'awaken', name: '觉醒', cd: 1/.test(lsrc));

  report('S3 三连击：handleAttack分支+每回合重置',
    lsrc.includes('本回合3次普攻已用完')
      && lsrc.includes('nextPlayer.shaAttacksLeft = 3;')
      && lsrc.includes('tickBladeDancePerTurn(room, state, nextPlayer);')
      && lsrc.includes('function shaRestoreAttack'));

  report('S4 觉醒：applyDamage自动触发+全伤害增伤钩子',
    lsrc.includes("target.characterId === 'sha' && (target.rage || 0) >= 1")
      && lsrc.includes('if (rageUsed > 10) target.damageAmp = (target.damageAmp || 0) + 0.2;')
      && lsrc.includes('if (damage > 0 && attacker && (attacker.damageAmp || 0) > 0)'));

  report('S5 怒气：普攻命中+1+快照',
    lsrc.includes('player.rage = (player.rage || 0) + 1;')
      && (lsrc.split('rage: gp.rage || 0').length - 1) === 2
      && lsrc.includes('shaAttacksLeft: gp.characterId'));

  report('S6 连斩：波次结算+回合钩子+可指定召唤物',
    lsrc.includes('function resolveBladeDanceWave(room, state, player, waveNo)')
      && lsrc.includes('function tickBladeDancePerTurn(room, state, player)')
      && lsrc.includes("tickBladeDancePerTurn(room, state, nextPlayer);")
      && lsrc.includes("{ type: 'corrosion', duration: 3, source: 'blade_dance' }"));

  report('S7 横踢：击退+armor_shred 50% 3回合',
    lsrc.includes("rkTarget.effects.push({ type: 'armor_shred', pct: 0.5, duration: 3 });")
      && lsrc.includes('knockbackPlayer(room, state, rkTarget, rkLand, 1)'));

  report('S8 AI接入：池+tryUseSkill三case+范围表',
    lsrc.includes("'twilight_lich', 'illusionist', 'sha', 'baizhou', 'drowned_king', 'ice_mage', 'druid', 'wanderer', 'creeper', 'zui_ye', 'ender_dragon', 'mr_colder']")
      && lsrc.includes("case 'alloy_blade': {")
      && lsrc.includes("'alloy_blade': 3, 'round_kick': 3, 'blade_dance': 2, 'awaken': 0")
      && lsrc.includes('sha: sha') === false);

  report('S9 商店+技能手动禁用',
    lsrc.includes("{ id: 'sha', name: '刹', rarity: 'epic', icon: '🥷', price: 250")
      && lsrc.includes('【觉醒】为被动大招，被击败时自动触发'));

  report('S10 前端：图标/名称/目标白名单/紫斩/觉醒视频/怒气/普攻×3',
    gsrc.includes("'alloy_blade': '🔪', 'round_kick': '🦵', 'blade_dance': '⚔️', 'awaken': '💜'")
      && gsrc.includes("'alloy_blade': '合金弯刀', 'round_kick': '横踢打击', 'blade_dance': '连斩', 'awaken': '觉醒'")
      && gsrc.includes("'alloy_blade', 'round_kick', 'alloy_dagger']")
      && gsrc.includes('alloy_blade: 3')
      && gsrc.includes("playUltimateVideo('videos/sha_awaken.mp4'")
      && gsrc.includes("playSpriteFx(t.id, 'slash_purple')")
      && gsrc.includes("chargeEl.textContent = '💜' + p.rage;")
      && gsrc.includes("attackLabel.textContent = shaLeft >= 3 ? '普攻×3' : ('普攻×' + Math.max(0, shaLeft));")
      && gsrc.includes("case 'blade_dance_wave':"));

  // ============ 运行时 ============
  const browser = await playwright.chromium.launch({ headless: true, executablePath: chromePath });
  const page = await browser.newPage({ viewport: { width: 420, height: 900 } });
  const pageErrors = [];
  page.on('pageerror', e => pageErrors.push(String(e).slice(0, 200)));

  await boot(page);

  // ---- R1 刹建局 ----
  const r1 = await makeGame(page, '1v1', 'sha');
  const r1b = await page.evaluate(() => {
    const r = window.__t.room('1v1');
    const me = window.__t.me(r);
    return { charId: me.characterId, hp: me.maxHp, attack: me.attack, armor: me.armor, range: me.attackRange, rage: me.rage || 0, shaLeft: me.shaAttacksLeft };
  });
  report('R1 刹建局（1v1选刹：血22/攻5/甲5/距3/怒气0）',
    r1 && r1b.charId === 'sha' && r1b.hp === 22 && r1b.attack === 5 && r1b.armor === 5 && r1b.range === 3 && r1b.rage === 0,
    JSON.stringify(r1b));

  // ---- R2 三连击：同回合3次普攻+怒气3，第4次被拒 ----
  const r2 = await page.evaluate(() => {
    const r = window.__t.room('1v1');
    const me = window.__t.me(r);
    const foe = window.__t.foe(r);
    foe.position = { x: me.position.x + 1, y: me.position.y };
    foe.hp = 100; foe.maxHp = 100; foe.shield = 0; foe.effects = []; foe.armor = 0; foe.blockCharges = 0; foe.doorShieldActive = false; foe.dodgeCharges = 0;
    const T = window.LocalGameServer._test;
    const losses = [];
    for (let i = 0; i < 3; i++) {
      window.__t.resetAction(r);
      foe.hp = 100;
      const hpBefore = foe.hp;
      T.handleAttack(r, me, { targetId: foe.id });
      losses.push(hpBefore - foe.hp);
    }
    return { losses, rage: me.rage || 0, shaLeft: me.shaAttacksLeft };
  });
  await page.waitForTimeout(400);
  const r2b = await page.evaluate(() => {
    const r = window.__t.room('1v1');
    const me = window.__t.me(r);
    const foe = window.__t.foe(r);
    window.__clearSpy();
    window.__t.resetAction(r);
    window.LocalGameServer._test.handleAttack(r, me, { targetId: foe.id });
    return { rage: me.rage || 0 };
  });
  await page.waitForTimeout(500); // FakeWebSocket异步，等error送达
  const r2c = await page.evaluate(() => window.__errors.slice());
  report('R2 三连击：3次普攻命中+怒气3+第4次被拒',
    r2.losses.every(l => l === 5 || l === 8) && r2.rage === 3 && r2.shaLeft === 0
      && r2c.some(e => /3次普攻已用完/.test(e)) && r2b.rage === 3,
    JSON.stringify({ losses: r2.losses, rage: r2.rage, shaLeft: r2.shaLeft, errs: r2c }));

  // ---- R3 觉醒：怒气消耗复活+攻击成长+>10增伤+0怒真死（v32.20：每层5血/每次+10上限/无上限） ----
  const r3 = await page.evaluate(() => {
    const r = window.__t.room('1v1');
    const me = window.__t.me(r);
    const foe = window.__t.foe(r);
    const T = window.LocalGameServer._test;
    const out = {};
    // 场景1：怒气5 → 复活25血(5*5)、血量上限20→30、攻+5
    me.rage = 5; me.attack = 5; me.hp = 20; me.maxHp = 20; me.damageAmp = 0;
    const res1 = T.applyDamage(me, 999, r.state, foe);
    out.s1 = { triggered: !!res1.awakenTriggered, hp: me.hp, maxHp: me.maxHp, attack: me.attack, rage: me.rage, damageAmp: me.damageAmp || 0 };
    // 场景2：怒气12 → 复活60血(12*5，无上限不封顶)、上限30→40、攻+12、增伤20%
    // v32.29：觉醒改为冷却1回合，这里模拟"过了一个回合"（CD 归零）再触发
    me.skillCooldowns = {};
    me.rage = 12; me.attack = 5; me.hp = 20;
    const res2 = T.applyDamage(me, 999, r.state, foe);
    out.s2 = { triggered: !!res2.awakenTriggered, hp: me.hp, maxHp: me.maxHp, attack: me.attack, damageAmp: me.damageAmp || 0 };
    // 场景3：怒气0 → 真死
    me.skillCooldowns = {};
    me.rage = 0; me.attack = 5; me.hp = 20; me.damageAmp = 0;
    const res3 = T.applyDamage(me, 999, r.state, foe);
    out.s3 = { triggered: !!res3.awakenTriggered, hp: me.hp };
    return out;
  });
  report('R3 觉醒：怒5→25血/上限30/攻+5；怒12→60血(无上限)/上限40/增伤20%；怒0→真死',
    r3.s1.triggered && r3.s1.hp === 25 && r3.s1.maxHp === 30 && r3.s1.attack === 10 && r3.s1.rage === 0 && r3.s1.damageAmp === 0
      && r3.s2.triggered && r3.s2.hp === 60 && r3.s2.maxHp === 40 && r3.s2.attack === 17 && r3.s2.damageAmp === 0.2
      && !r3.s3.triggered && r3.s3.hp === 0,
    JSON.stringify(r3));

  // 复活刹（后续测试需要存活）
  await page.evaluate(() => {
    const r = window.__t.room('1v1');
    const me = window.__t.me(r);
    me.alive = true; me.hp = 20; me.maxHp = 20; me.rage = 0; me.attack = 5; me.damageAmp = 0;
    me.shaAttacksLeft = 3;
    me.skillCooldowns = {};
  });

  // ---- R4 合金弯刀：破盾20+10伤害 ----
  const r4 = await page.evaluate(() => {
    const r = window.__t.room('1v1');
    const me = window.__t.me(r);
    const foe = window.__t.foe(r);
    const T = window.LocalGameServer._test;
    foe.position = { x: me.position.x + 2, y: me.position.y };
    foe.shield = 20; foe.hp = 100; foe.effects = []; foe.armor = 0; foe.blockCharges = 0; foe.doorShieldActive = false; foe.dodgeCharges = 0;
    window.__clearSpy();
    T.handleUseSkill(r, me, { skillId: 'alloy_blade', targetId: foe.id });
    return { shield: foe.shield, hp: foe.hp, myPos: me.position };
  });
  await page.waitForTimeout(400);
  report('R4 合金弯刀：消耗20护盾+10伤害（盾不减免）', r4.shield === 0 && r4.hp === 90, JSON.stringify(r4));

  // ---- R5 横踢打击：位移贴脸+击退1格+削甲 ----
  const r5 = await page.evaluate(() => {
    const r = window.__t.room('1v1');
    const me = window.__t.me(r);
    const foe = window.__t.foe(r);
    const T = window.LocalGameServer._test;
    // 铺设通行地形（排除随机地图山地/水域干扰）
    for (let x = 0; x < 8; x++) { r.state.board[4][x].passable = true; r.state.board[3][x].passable = true; r.state.board[5][x].passable = true; }
    me.position = { x: 2, y: 4 }; foe.position = { x: 4, y: 4 };
    foe.effects = []; foe.armor = 4; foe.shield = 0;
    me.skillCooldowns = {};
    T.handleUseSkill(r, me, { skillId: 'round_kick', targetId: foe.id });
    const shred = (foe.effects || []).find(e => e.type === 'armor_shred');
    const distAfter = Math.abs(me.position.x - foe.position.x) + Math.abs(me.position.y - foe.position.y);
    return { myPos: me.position, foePos: foe.position, distAfter, shred, foeArmorShredVal: foe.armor };
  });
  report('R5 横踢打击：位移到目标前+击退1格+armor_shred(50%/3回合)',
    r5.myPos.x === 3 && r5.foePos.x === 5 && r5.shred && r5.shred.pct === 0.5 && r5.shred.duration === 3,
    JSON.stringify(r5));

  // ---- R6 连斩：施放即刻两波20伤（v32.20）+下回合tick再两波共40伤+护甲-4层 ----
  const r6 = await page.evaluate(() => {
    const r = window.__t.room('1v1');
    const me = window.__t.me(r);
    const foe = window.__t.foe(r);
    const T = window.LocalGameServer._test;
    for (let x = 0; x < 8; x++) { r.state.board[4][x].passable = true; r.state.board[3][x].passable = true; r.state.board[5][x].passable = true; }
    me.position = { x: 3, y: 4 }; foe.position = { x: 4, y: 4 };
    foe.hp = 100; foe.effects = []; foe.armor = 0; foe.shield = 0;
    me.skillCooldowns = {};
    T.handleUseSkill(r, me, { skillId: 'blade_dance' });
    const turnsAfterCast = me.bladeDanceTurns;                                  // 1（首轮已即时发动）
    const lossAfterCast = 100 - foe.hp;                                         // 20（两波）
    const corrAfterCast = (foe.effects || []).filter(e => e.type === 'corrosion' && e.source === 'blade_dance').length; // 2
    T.tickBladeDancePerTurn(r, r.state, me);                                    // 下回合开始 → 再两波
    const lossTotal = 100 - foe.hp;                                             // 40
    const corrTotal = (foe.effects || []).filter(e => e.type === 'corrosion' && e.source === 'blade_dance').length;     // 4
    return { turnsAfterCast, lossAfterCast, corrAfterCast, lossTotal, corrTotal, turnsAfterTick: me.bladeDanceTurns };
  });
  report('R6 连斩：施放即时两波20伤/护甲-2层 + 下回合tick再两波共40伤/-4层（共2回合）',
    r6.turnsAfterCast === 1 && r6.lossAfterCast === 20 && r6.corrAfterCast === 2
      && r6.lossTotal === 40 && r6.corrTotal === 4 && r6.turnsAfterTick === 0,
    JSON.stringify(r6));

  // ---- R7 觉醒手动使用被拒 ----
  const r7 = await page.evaluate(() => {
    const r = window.__t.room('1v1');
    const me = window.__t.me(r);
    window.__clearSpy();
    window.LocalGameServer._test.handleUseSkill(r, me, { skillId: 'awaken' });
    return null;
  });
  await page.waitForTimeout(400);
  const r7b = await page.evaluate(() => window.__errors.slice());
  report('R7 觉醒手动使用被拒（被动自动触发）', r7b.some(e => /觉醒.*被动|自动触发/.test(e)), JSON.stringify(r7b));

  // ---- R8 非刹角色仍受单次普攻限制（回归） ----
  const r8g = await makeGame(page, '1v1', 'steve');
  const r8 = await page.evaluate(() => {
    const r = window.__t.room('1v1');
    const me = window.__t.me(r);
    const foe = window.__t.foe(r);
    const T = window.LocalGameServer._test;
    foe.position = { x: me.position.x + 1, y: me.position.y };
    foe.hp = 100; foe.shield = 0; foe.effects = []; foe.armor = 0; foe.blockCharges = 0; foe.doorShieldActive = false; foe.dodgeCharges = 0;
    window.__clearSpy();
    window.__t.resetAction(r);
    T.handleAttack(r, me, { targetId: foe.id });
    // 第二次应被拒（actionUsed.attack 已由第一次攻击置位）
    T.handleAttack(r, me, { targetId: foe.id });
    return { charId: me.characterId, shaLeft: me.shaAttacksLeft === undefined ? 'undef' : me.shaAttacksLeft };
  });
  await page.waitForTimeout(500); // FakeWebSocket异步，等error送达
  const r8b = await page.evaluate(() => window.__errors.slice());
  report('R8 回归：非刹角色第二次普攻被拒（本回合已攻击过）',
    r8g && r8.charId === 'steve' && r8.shaLeft === 'undef' && r8b.some(e => /已攻击过/.test(e)),
    JSON.stringify({ r8, errs: r8b }));

  await browser.close();

  const pass = results.filter(r => r.ok).length;
  console.log(`\n===== SUMMARY: ${pass}/${results.length} PASS =====`);
  if (pageErrors.length) console.log('PAGE ERRORS:\n' + pageErrors.slice(0, 10).join('\n'));
  process.exit(pass === results.length ? 0 : 1);
})().catch(e => { console.error('FATAL', e); process.exit(1); });
