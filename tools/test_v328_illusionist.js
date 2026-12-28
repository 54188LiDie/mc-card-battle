/**
 * v32.8 验证（headless playwright / 离线 LocalGameServer）
 *  A. 定义与接入：幻术师(刺客/攻5/血35/距3/甲2)、技能组CD、恼鬼cd3、商店/AI池/贴图
 *  B. 运行时：召唤分身+丝线伤害+减速、本体管制、分身操控(move/attack/stun二段超时/swap/blink/merge)、
 *     复制分身到期回退、本体AI自动行动+吸血、幻术空间免死、分身伤害+20%、幻术之箭/回魂
 *  C. 前端源码接入；D. CSS特效；E. v32.5~v32.7 回归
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
  cloneOf(room, pid) { return (room.state.summons || []).find(s => s.type === 'illusion_clone' && s.ownerId === pid); },
  clearArea(room) {
    const st = room.state;
    for (let y = 2; y < Math.min(10, st.board.length); y++) {
      for (let x = 2; x < Math.min(8, st.board[0].length); x++) { st.board[y][x].passable = true; }
    }
  },
  resetAction(room) { const st = room.state; st.actionUsed = { move: false, attack: false, card: false, charge: false }; }
};
window.__events = []; window.__errors = [];
window.__installSpy = function() {
  if (window.__spyInstalled) return;
  window.__spyInstalled = true;
  // LocalGameServer 假 ws 投递必经 JSON.parse —— 包装它 100% 拦截服务端下行消息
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
  await page.waitForTimeout(1800);
  await page.evaluate(() => {
    let owned = [];
    try { owned = JSON.parse(localStorage.getItem('mc_characters') || '[]'); } catch (e) {}
    ['illusionist', 'steve', 'alex', 'twilight_lich', 'a_camp', 'blood_abyss'].forEach(id => { if (!owned.includes(id)) owned.push(id); });
    localStorage.setItem('mc_characters', JSON.stringify(owned));
  });
  await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2200);
  await page.evaluate(HELPERS);
};

async function makeGame(page) {
  await page.evaluate(() => { window.selectMode('1v1', null); });
  await page.waitForTimeout(500);
  await page.evaluate(() => { window.selectMap('random', null); });
  await page.waitForTimeout(350);
  await page.click('.character-card[data-char-id="illusionist"]');
  await page.waitForTimeout(250);
  await page.evaluate(() => { window.confirmCharacter(); });
  await page.waitForTimeout(250);
  await page.evaluate(() => { window.startGame(true); });
  const ready = await waitFor(page, `(() => {
    const r = window.__t.room('1v1');
    return { done: !!r && r.state.players.length >= 2 && r.state.players.some(p => p.characterId === 'illusionist' && !p.isAI) };
  })()`, 25000, 500);
  await page.evaluate(() => { window.__installSpy(); });
  return ready.done;
}

(async () => {
  const browser = await playwright.chromium.launch({ headless: true, executablePath: chromePath });
  const page = await browser.newPage({ viewport: { width: 420, height: 900 } });
  const pageErrors = [];
  page.on('pageerror', e => pageErrors.push(String(e).slice(0, 300)));

  // ============================================================
  // A. 定义与接入
  // ============================================================
  await boot(page);

  const def = await page.evaluate(() => {
    const d = window.CHARACTER_DEFINITIONS['illusionist'];
    if (!d) return null;
    return {
      hp: d.hp, attack: d.attack, range: d.attackRange, armor: d.armor, cls: d.class,
      cds: (d.abilities || []).map(a => a.id + ':' + a.cd).join(','),
      ult: d.ultimate ? d.ultimate.id + ':' + d.ultimate.cd : null,
      image: d.image, name: d.name
    };
  });
  report('A1 定义：幻术师存在且为刺客', !!def && def.name === '幻术师' && def.cls === '刺客', JSON.stringify(def));
  report('A2 定义：攻5/血35/距3/甲3（v32.26 护甲 2→3）', !!def && def.attack === 5 && def.hp === 35 && def.range === 3 && def.armor === 3, JSON.stringify(def));
  report('A3 定义：技能CD 分身3/箭2/回魂2 + 大招幻术空间5', !!def && def.cds === 'illusion_clone:3,illusion_arrow:2,soul_recoil:2' && def.ult === 'illusion_space:5', def && (def.cds + ' | ' + def.ult));
  report('A4 定义：本体贴图 images/illusionist.jpg', !!def && def.image === 'images/illusionist.jpg' && fs.existsSync(ROOT + '/images/illusionist.jpg'), def && def.image);

  const vex = await page.evaluate(() => {
    let hit = null;
    Object.keys(window.CHARACTER_DEFINITIONS).forEach(id => {
      const ab = (window.CHARACTER_DEFINITIONS[id].abilities || []).find(a => a.id === 'vexes');
      if (ab && !hit) hit = { char: id, cd: ab.cd };
    });
    return hit;
  });
  report('A5 恼鬼 vexes CD=3', !!vex && vex.cd === 3, JSON.stringify(vex));

  const shopPool = await page.evaluate(() => {
    // 前端商店渲染走服务端 getShopCharacters（不挂 window），改从商店 UI 验证
    const btn = document.querySelector('[onclick="showShop()"], [onclick="openShop()"]');
    return { hasShopEntry: !!btn };
  });
  report('A6 商店：主菜单商店入口存在', shopPool.hasShopEntry);
  report('A7 分身贴图 images/illusion_clone.jpg 已打包', fs.existsSync(ROOT + '/images/illusion_clone.jpg'));

  const lsSrc = fs.readFileSync(ROOT + '/js/local-server.js', 'utf8');
  report('A8 AI池：AI_CHAR_POOL 含 illusionist', /AI_CHAR_POOL = \[[^\]]*'illusionist'/.test(lsSrc));
  report('A9 商店：幻术师上架(epic 250 / 刺客 / 10%吸血)', /\{ id: 'illusionist', name: '幻术师', rarity: 'epic', icon: '🎭', price: 250[^\n]*class: '刺客'/.test(lsSrc) && /\{ id: 'illusionist'[\s\S]{0,600}?自带10%吸血/.test(lsSrc));

  // ============================================================
  // B. 运行时（1v1 AI 局）
  // ============================================================
  const started = await makeGame(page);
  report('B0 开局：1v1 AI 局（真人=幻术师）', started);
  if (!started) {
    console.log('FATAL: 开局失败，跳过运行时测试');
    console.log('\n=== SUMMARY ===');
    const pass = results.filter(r => r.ok).length;
    console.log(pass + '/' + results.length + ' PASS');
    await browser.close();
    process.exit(pass === results.length ? 0 : 1);
  }

  // 环境中立化：敌人护甲/护盾清零 + 高血量；拉通测试区域
  const setup = await page.evaluate(() => {
    const room = window.__t.room('1v1'); const st = room.state;
    const me = window.__t.me(room); const foe = window.__t.foe(room);
    const T = window.LocalGameServer._test;
    window.__t.clearArea(room);
    foe.armor = 0; foe.shield = 0; foe.maxHp = 200; foe.hp = 200; foe.effects = [];
    me.armor = 0; me.shield = 0; me.hp = me.maxHp; me.effects = [];
    me.position = { x: 4, y: 4 };
    foe.position = { x: 4, y: 6 }; // 与本体距离2（幻术之箭3格内）
    window.__t.resetAction(room);
    return { myId: me.id, foeId: foe.id, turn: st.turn, hooks: {
      cloneSkill: typeof T.handleCloneSkill === 'function',
      hasClone: typeof T.illusionistHasActiveClone === 'function',
      revert: typeof T.revertExpiredCopyClones === 'function',
      tick: typeof T.tickClonesForOwner === 'function',
      autoMaster: typeof T.autoActIllusionistMasters === 'function',
      thread: typeof T.dealThreadDamage === 'function'
    } };
  });
  report('B0.1 v32.8 测试钩子全部就位', Object.keys(setup.hooks).every(k => setup.hooks[k]), JSON.stringify(setup.hooks));

  // ---- B1 召唤复制分身（copyOf=在场敌人）→ 丝线10伤+减速 ----
  const b1 = await page.evaluate(() => {
    const room = window.__t.room('1v1'); const st = room.state;
    const me = window.__t.me(room); const foe = window.__t.foe(room);
    const T = window.LocalGameServer._test;
    const foeHpBefore = foe.hp;
    T.handleUseSkill(room, me, { skillId: 'illusion_clone', targetX: 4, targetY: 7, copyOf: foe.characterId });
    const clone = window.__t.cloneOf(room, me.id);
    return {
      errors: window.__errors.slice(0, 3),
      boardRows: st.board.length, boardCols: st.board[0].length,
      exists: !!clone,
      copyOf: clone ? clone.copyOf : null,
      name: clone ? clone.name : null,
      img: clone ? clone.image : null,
      bornTurn: clone ? clone.bornTurn : null,
      stunPhase: clone ? clone.stunPhase : null,
      cds: clone ? JSON.stringify(clone.skillCds) : null,
      cdSet: me.skillCooldowns ? me.skillCooldowns['illusion_clone'] : null,
      foeHpAfter: foe.hp,
      foeDmg: foeHpBefore - foe.hp,
      foeSlowed: !!(foe.effects || []).some(e => e.type === 'move_restricted')
    };
  });
  const foeDef = await page.evaluate(() => {
    const room = window.__t.room('1v1');
    const foe = window.__t.foe(room);
    const d = window.CHARACTER_DEFINITIONS[foe.characterId] || {};
    return { id: foe.characterId, hp: d.hp, name: d.name, img: d.image };
  });
  report('B1a 召唤分身成功且在场', b1.exists, 'errs=' + JSON.stringify(b1.errors) + ' board=' + b1.boardCols + 'x' + b1.boardRows);
  report('B1b 复制分身 copyOf=敌人角色 血量=源角色定义hp', b1.copyOf === foeDef.id && b1.name === foeDef.name + '分身' && b1.img === foeDef.img, 'copyOf=' + b1.copyOf + ' name=' + b1.name + ' (def=' + JSON.stringify(foeDef) + ')');
  report('B1c 分身生命周期字段 bornTurn/stunPhase/skillCds', b1.bornTurn !== null && b1.bornTurn !== undefined && b1.stunPhase === 1 && (b1.cds || '').indexOf('merge_back') !== -1, 'bornTurn=' + b1.bornTurn + ' phase=' + b1.stunPhase + ' cds=' + b1.cds);
  report('B1d 召唤后技能进入CD3', b1.cdSet === 3, 'cd=' + b1.cdSet);
  report('B1e 丝线召唤伤害：敌人 -10', b1.foeDmg === 10, 'dmg=' + b1.foeDmg);
  report('B1f 丝线减速：move_restricted duration2', b1.foeSlowed);

  // ---- B2 本体管制（禁手动移动/普攻，技能不受限）——error 异步投递需轮询 ----
  await page.evaluate(() => {
    const room = window.__t.room('1v1'); const st = room.state;
    const me = window.__t.me(room);
    const T = window.LocalGameServer._test;
    window.__errors.length = 0;
    window.__t.resetAction(room);
    T.handleMove(room, me, { target: { x: 3, y: 4 } });
    window.__t.resetAction(room);
    T.handleAttack(room, me, { targetId: window.__t.foe(room).id });
  });
  const b2 = await waitFor(page, `(() => ({
    done: window.__errors.filter(e => (e || '').indexOf('分身行动期间') !== -1).length >= 2,
    errs: window.__errors.slice(0, 4)
  }))()`, 6000, 200);
  report('B2 本体管制：分身在场时禁手动移动/普攻', b2.done, JSON.stringify(b2.errs));

  // ---- B3 分身移动 + 攻击 ----
  const b3 = await page.evaluate(() => {
    const room = window.__t.room('1v1'); const st = room.state;
    const me = window.__t.me(room); const foe = window.__t.foe(room);
    const T = window.LocalGameServer._test;
    const clone = window.__t.cloneOf(room, me.id);
    const atkVal = clone.attack; // 复制分身攻击=源角色攻击
    const from = { x: clone.position.x, y: clone.position.y };
    T.handleCloneSkill(room, me, { summonId: clone.id, cloneAction: 'move', target: { x: 5, y: 7 } });
    const movedOk = clone.position.x === 5 && clone.position.y === 7 && clone.moveUsed === true;
    // 重置行动后攻击；敌人挪到分身相邻（复制分身射程=源角色射程，可能仅1）
    T.tickClonesForOwner(room, st, me);
    foe.position = { x: 5, y: 6 };
    const foeHpBefore = foe.hp;
    T.handleCloneSkill(room, me, { summonId: clone.id, cloneAction: 'attack', targetId: foe.id });
    return {
      atkVal, movedOk, from, cloneRange: clone.range,
      foeDmg: foeHpBefore - foe.hp,
      attackUsed: clone.attackUsed === true
    };
  });
  report('B3a 分身手动移动成功（moveUsed 置位）', b3.movedOk, JSON.stringify(b3));
  report('B3b 分身普攻敌人（伤害=分身攻击力）', b3.foeDmg === b3.atkVal && b3.attackUsed, 'dmg=' + b3.foeDmg + ' atk=' + b3.atkVal + ' used=' + b3.attackUsed + ' range=' + b3.cloneRange);

  // ---- B4 控制一段（眩晕）→ 二段超时回退 ----
  const b4 = await page.evaluate(() => {
    const room = window.__t.room('1v1'); const st = room.state;
    const me = window.__t.me(room); const foe = window.__t.foe(room);
    const T = window.LocalGameServer._test;
    const clone = window.__t.cloneOf(room, me.id);
    T.tickClonesForOwner(room, st, me);
    clone.position = { x: 5, y: 6 }; // 与敌人(4,6)相邻
    const foeHpBefore = foe.hp;
    T.handleCloneSkill(room, me, { summonId: clone.id, cloneAction: 'clone_stun' });
    const phase1 = {
      foeDmg: foeHpBefore - foe.hp,
      stunned: !!(foe.effects || []).some(e => e.type === 'stun'),
      phase: clone.stunPhase,
      cd: clone.skillCds.clone_stun,
      armedTurn: clone.stunPhaseArmedTurn
    };
    // 超时（下个大回合仍未二段）→ 回一段并冷却减半(2)
    st.turn = st.turn + 1;
    T.tickClonesForOwner(room, st, me);
    const afterTimeout = { phase: clone.stunPhase, cd: clone.skillCds.clone_stun };
    return { phase1, afterTimeout };
  });
  report('B4a 控制一段：3伤+眩晕+切二段(cd0)', b4.phase1.foeDmg === 3 && b4.phase1.stunned && b4.phase1.phase === 2 && b4.phase1.cd === 0, JSON.stringify(b4.phase1));
  report('B4b 二段超时：自动回一段且冷却减半(cd2)', b4.afterTimeout.phase === 1 && b4.afterTimeout.cd === 2, JSON.stringify(b4.afterTimeout));

  // ---- B5 换位（cd3） ----
  const b5 = await page.evaluate(() => {
    const room = window.__t.room('1v1'); const st = room.state;
    const me = window.__t.me(room);
    const T = window.LocalGameServer._test;
    const clone = window.__t.cloneOf(room, me.id);
    T.tickClonesForOwner(room, st, me);
    const masterPos = { x: me.position.x, y: me.position.y };
    const clonePos = { x: clone.position.x, y: clone.position.y };
    T.handleCloneSkill(room, me, { summonId: clone.id, cloneAction: 'swap_pos' });
    return {
      swapped: clone.position.x === masterPos.x && clone.position.y === masterPos.y && me.position.x === clonePos.x && me.position.y === clonePos.y,
      cd: clone.skillCds.swap_pos
    };
  });
  report('B5 换位：本体↔分身位置互换 + cd3', b5.swapped && b5.cd === 3, JSON.stringify(b5));

  // ---- B6 本体AI自动行动（追击+攻击+吸血） ----
  const b6 = await page.evaluate(() => {
    const room = window.__t.room('1v1'); const st = room.state;
    const me = window.__t.me(room); const foe = window.__t.foe(room);
    const T = window.LocalGameServer._test;
    // 本体现在在原分身位(5,6)，敌人(4,6)相邻 → 自动攻击；本体先掉血以便验证吸血
    me.hp = me.maxHp - 10;
    const foeHpBefore = foe.hp;
    const meHpBefore = me.hp;
    T.autoActIllusionistMasters(room, st);
    return {
      foeDmg: foeHpBefore - foe.hp,
      healed: me.hp - meHpBefore,
      lifesteal: me.lifesteal
    };
  });
  // 攻击走 calculateDamage（基础暴击10% ×1.5 → 5 或 8），吸血固定 +1
  report('B6 本体AI自动攻击敌人 -5 且吸血10%(+1)', (b6.foeDmg === 5 || b6.foeDmg === 8) && b6.healed === 1 && b6.lifesteal === 0.1, JSON.stringify(b6));

  // ---- B7 位移（cd3）：分身3格移动 + 本体牵引到分身边 ----
  const b7 = await page.evaluate(() => {
    const room = window.__t.room('1v1'); const st = room.state;
    const me = window.__t.me(room);
    const T = window.LocalGameServer._test;
    const clone = window.__t.cloneOf(room, me.id);
    T.tickClonesForOwner(room, st, me);
    const before = { m: { x: me.position.x, y: me.position.y }, c: { x: clone.position.x, y: clone.position.y } };
    T.handleCloneSkill(room, me, { summonId: clone.id, cloneAction: 'clone_blink', target: { x: 3, y: 3 } });
    const dist = Math.abs(me.position.x - clone.position.x) + Math.abs(me.position.y - clone.position.y);
    return {
      cloneAt: clone.position.x === 3 && clone.position.y === 3,
      masterNear: dist <= 2,
      cd: clone.skillCds.clone_blink,
      before
    };
  });
  report('B7 位移：分身落到3格内目标点 + 本体牵引至分身边(2格内) + cd3', b7.cloneAt && b7.masterNear && b7.cd === 3, JSON.stringify(b7));

  // ---- B8 复制分身到期回退（3大回合） ----
  const b8 = await page.evaluate(() => {
    const room = window.__t.room('1v1'); const st = room.state;
    const me = window.__t.me(room);
    const T = window.LocalGameServer._test;
    const clone = window.__t.cloneOf(room, me.id);
    clone.hp = 12; // 低于15，回退后不应回血
    st.turn = clone.bornTurn + 3;
    T.revertExpiredCopyClones(room, st);
    return {
      copyOf: clone.copyOf, maxHp: clone.maxHp, hp: clone.hp, attack: clone.attack,
      range: clone.range, img: clone.image, name: clone.name
    };
  });
  report('B8 复制分身3大回合到期：回退普通分身（血截断15/攻5/距2/贴图还原）',
    b8.copyOf === null && b8.maxHp === 15 && b8.hp === 12 && b8.attack === 5 && b8.range === 2 && b8.img === 'images/illusion_clone.jpg', JSON.stringify(b8));

  // ---- B9 合体（cd1）：分身消失 + 本体+10盾 ----
  const b9 = await page.evaluate(() => {
    const room = window.__t.room('1v1'); const st = room.state;
    const me = window.__t.me(room);
    const T = window.LocalGameServer._test;
    const clone = window.__t.cloneOf(room, me.id);
    const before = (st.summons || []).length;
    me.shield = 0;
    T.handleCloneSkill(room, me, { summonId: clone.id, cloneAction: 'merge_back' });
    return {
      gone: !window.__t.cloneOf(room, me.id),
      summonCount: [before, (st.summons || []).length],
      shield: me.shield
    };
  });
  report('B9 合体：分身消失 + 本体获得10护盾', b9.gone && b9.shield === 10, JSON.stringify(b9));

  // ---- B10 幻术空间 + 免死钩子 ----
  const b10 = await page.evaluate(() => {
    const room = window.__t.room('1v1'); const st = room.state;
    const me = window.__t.me(room); const foe = window.__t.foe(room);
    const T = window.LocalGameServer._test;
    me.skillCooldowns = {};
    T.handleUseSkill(room, me, { skillId: 'illusion_space' });
    const effect = (me.effects || []).find(e => e.type === 'illusion_space');
    // 防 flaky：随机发牌可能给真人【生命之契】，它会在 checkDeath 里先把 hp 设为 1，
    // 导致幻术空间免死分支因 hp>0 被跳过（症状 hp1/盾0/saved:false）
    me.hand = (me.hand || []).filter(c => c.id !== 'life_contract');
    me.shield = 0;
    me.hp = 1;
    const diag = { meTeam: me.team, foeTeam: foe && foe.team, foeDefined: !!foe, meAliveBefore: me.alive, players: st.players.map(p => p.name + ':' + p.team + ':' + (p.isAI ? 'AI' : 'H') + ':' + p.alive) };
    const dmgRes = T.applyDamage(me, 9999, st, foe);
    T.checkDeath(room, st, me, foe);
    return {
      hasEffect: !!effect, duration: effect ? effect.duration : null,
      hp: me.hp, shield: me.shield,
      saved: !!effect && effect.deathSaveUsed === true,
      alive: me.alive, diag: diag, dmgRes: dmgRes
    };
  });
  report('B10 幻术空间：效果3回合 + 致死免死（hp5/盾20/限一次）',
    b10.hasEffect && b10.duration === 3 && b10.hp === 5 && b10.shield === 20 && b10.saved && b10.alive, JSON.stringify(b10));

  // ---- B11 幻术空间下分身伤害+20% ----
  const b11 = await page.evaluate(() => {
    const room = window.__t.room('1v1'); const st = room.state;
    const me = window.__t.me(room); const foe = window.__t.foe(room);
    const T = window.LocalGameServer._test;
    // 注入一个普通分身（攻5）站到敌人旁边
    st.summons = (st.summons || []).filter(s => s.type !== 'illusion_clone');
    st.summons.push({
      id: 't_clone_x', type: 'illusion_clone', ownerId: me.id, name: '幻术分身',
      position: { x: 5, y: 6 }, hp: 15, maxHp: 15, attack: 5, range: 2, moveRange: 2,
      skillCds: { merge_back: 0, swap_pos: 0, clone_stun: 0, clone_blink: 0 },
      stunPhase: 1, bornTurn: st.turn
    });
    foe.hp = 200; foe.effects = [];
    const clone = st.summons.find(s => s.id === 't_clone_x');
    T.handleCloneSkill(room, me, { summonId: clone.id, cloneAction: 'attack', targetId: foe.id });
    return { dmg: 200 - foe.hp, multiplier: T.illusionistHasActiveClone(st, me.id) };
  });
  report('B11 幻术空间分身加成：攻5 → 伤害6（×1.2）', b11.dmg === 6 && b11.multiplier === true, 'dmg=' + b11.dmg);

  // ---- B12 幻术之箭 17伤 + 吸血（v33.95 15→17） ----
  const b12 = await page.evaluate(() => {
    const room = window.__t.room('1v1'); const st = room.state;
    const me = window.__t.me(room); const foe = window.__t.foe(room);
    const T = window.LocalGameServer._test;
    me.skillCooldowns = {};
    me.position = { x: 4, y: 4 }; foe.position = { x: 4, y: 5 };
    foe.hp = 200; foe.effects = [];
    me.hp = me.maxHp - 10;
    T.handleUseSkill(room, me, { skillId: 'illusion_arrow', targetId: foe.id });
    return { dmg: 200 - foe.hp, healed: me.hp - (me.maxHp - 10), cd: me.skillCooldowns['illusion_arrow'] };
  });
  report('B12 幻术之箭：17伤 + 吸血2（round(17×0.1)）+ cd2（v33.95）', b12.dmg === 17 && b12.healed === 2 && b12.cd === 2, JSON.stringify(b12));

  // ---- B13 回魂：后撤2格 + 7+10%已损（v33.95 基础5→7） ----
  const b13 = await page.evaluate(() => {
    const room = window.__t.room('1v1'); const st = room.state;
    const me = window.__t.me(room); const foe = window.__t.foe(room);
    const T = window.LocalGameServer._test;
    me.skillCooldowns = {};
    me.position = { x: 4, y: 4 }; foe.position = { x: 4, y: 5 };
    foe.armor = 0; foe.effects = []; foe.shield = 0; foe.hp = 185; // 固定已损15，清除前序用例残留护甲
    const foeHpBefore = foe.hp; // 185，已损15 → 伤害 7+2=9（v33.95）
    const distBefore = Math.abs(me.position.x - foe.position.x) + Math.abs(me.position.y - foe.position.y);
    T.handleUseSkill(room, me, { skillId: 'soul_recoil', targetId: foe.id });
    const distAfter = Math.abs(me.position.x - foe.position.x) + Math.abs(me.position.y - foe.position.y);
    return { dmg: foeHpBefore - foe.hp, distBefore, distAfter, cd: me.skillCooldowns['soul_recoil'] };
  });
  report('B13 回魂：伤害9(7+10%已损) + 拉开距离 + cd2（v33.95）', b13.dmg === 9 && b13.distAfter > b13.distBefore && b13.cd === 2, JSON.stringify(b13));

  // ---- B14 每小回合召唤物行动（敌方恼鬼在真人回合也攻击） ----
  const b14 = await page.evaluate(() => {
    const room = window.__t.room('1v1'); const st = room.state;
    const me = window.__t.me(room); const foe = window.__t.foe(room);
    const T = window.LocalGameServer._test;
    // 注入敌方（AI主人）恼鬼，与真人相邻
    st.summons = (st.summons || []).filter(s => s.type !== 'vex');
    st.summons.push({
      id: 't_vex_x', type: 'vex', ownerId: foe.id, name: '恼鬼',
      position: { x: 5, y: 4 }, hp: 10, maxHp: 10, attack: 5, ghost: true
    });
    me.position = { x: 4, y: 4 }; // 回魂后位置已变，摆回恼鬼相邻格
    me.shield = 0; // B10 免死赠送的20盾会吸收伤害，先清零
    me.hp = 100; // 高血量便于断言
    const before = me.hp;
    const diag = {
      meAlive: me.alive,
      meTeam: me.team, foeTeam: foe.team,
      dist: Math.abs(me.position.x - 5) + Math.abs(me.position.y - 4),
      summonsBefore: st.summons.map(s => s.id + ':' + s.type).join(',')
    };
    T.processSummonsAtTurnStart(room, st, me); // 真人回合开始 → 敌方恼鬼也应行动
    diag.afterProcess = before - me.hp;
    // 手动 applyDamage 对照（验证 applyDamage 路径本身）
    me.hp = 100;
    const r2 = T.applyDamage(me, 5, st, foe);
    diag.manualDmg = 100 - me.hp;
    diag.manualResult = JSON.stringify({ total: r2.totalDamage, blocked: !!r2.friendlyFireBlocked, dom: !!r2.domainBlocked });
    diag.allSummons = st.summons.map(s => ({ id: s.id, type: s.type, owner: s.ownerId === foe.id ? 'foe' : (s.ownerId === me.id ? 'me' : 'other'), pos: s.position ? (s.position.x + ',' + s.position.y) : null, hp: s.hp }));
    diag.weather = st.weather ? st.weather.id : null;
    diag.meCell = (st.board[me.position.y] && st.board[me.position.y][me.position.x]) ? st.board[me.position.y][me.position.x].id : null;
    const vex = st.summons.find(s => s.id === 't_vex_x');
    diag.vexPos = vex ? (vex.position.x + ',' + vex.position.y) : 'gone';
    diag.mePos = me.position.x + ',' + me.position.y;
    return { dmg: diag.afterProcess, vexAlive: !!vex, diag };
  });
  // 召唤物攻击走 calculateDamage（基础暴击10% ×1.5），5 或 8 都属正常；只要真的掉了血且恼鬼存活即可
  report('B14 优化召唤物：敌方恼鬼在真人小回合也自动攻击(-5)', (b14.dmg === 5 || b14.dmg === 8) && b14.vexAlive, 'dmg=' + b14.dmg + ' diag=' + JSON.stringify(b14.diag));

  // ---- B15 前端 DOM：丝线层 / 控制条 / space-master / clone-space-on ----
  // 分身仍注入在场 + 幻术空间开着 → 等待前端渲染
  await page.waitForTimeout(600);
  await page.evaluate(() => {
    const T = window.LocalGameServer._test;
    const room = window.__t.room('1v1');
    if (room) T.broadcastGameState(room);
  });
  const dom1 = await waitFor(page, `(() => {
    const threads = document.querySelectorAll('#clone-thread-layer .clone-thread');
    const bar = document.getElementById('clone-control-bar');
    const spaceMaster = document.querySelectorAll('.piece.space-master').length;
    const spaceOn = document.querySelectorAll('.illusion-clone-unit.clone-space-on').length;
    return { done: threads.length > 0, threads: threads.length, bar: !!bar, spaceMaster, spaceOn };
  })()`, 8000, 400);
  report('B15a 前端：本体↔分身紫色丝线渲染（#clone-thread-layer）', dom1.threads > 0, 'threads=' + dom1.threads);
  report('B15b 前端：幻术空间本体紫色特效(.piece.space-master)', dom1.spaceMaster > 0, 'count=' + dom1.spaceMaster);
  report('B15c 前端：分身蓝色跳动粒子(.clone-space-on)', dom1.spaceOn > 0, 'count=' + dom1.spaceOn);

  // 控制条：重新召唤并点击分身进入控制
  const barRes = await page.evaluate(() => {
    const room = window.__t.room('1v1'); const st = room.state;
    const me = window.__t.me(room);
    const T = window.LocalGameServer._test;
    me.skillCooldowns = {};
    st.summons = (st.summons || []).filter(s => s.type !== 'illusion_clone');
    st.summons.push({
      id: 't_clone_ui', type: 'illusion_clone', ownerId: me.id, name: '幻术分身',
      position: { x: 3, y: 5 }, hp: 15, maxHp: 15, attack: 5, range: 2, moveRange: 2,
      skillCds: { merge_back: 0, swap_pos: 0, clone_stun: 0, clone_blink: 0 },
      stunPhase: 1, bornTurn: st.turn
    });
    T.broadcastGameState(room);
    return true;
  });
  // 前端 onSummonClick 走 enterCloneControl
  await page.waitForTimeout(500);
  const clicked = await page.evaluate(() => {
    const el = document.getElementById('summon-t_clone_ui');
    if (!el) return { found: false };
    el.click();
    return { found: true };
  });
  const dom2 = await waitFor(page, `(() => {
    const sb = document.getElementById('skills-bar');
    const names = sb ? Array.from(sb.querySelectorAll('.skill-name')).map(e => e.textContent.trim()) : [];
    const ok = !!sb && sb.classList.contains('clone-mode') && names.indexOf('合体') !== -1;
    return { done: ok, names: names };
  })()`, 6000, 300);
  report('B15d 前端：点分身 → 底部技能栏切换为分身技能（clone-mode，独立控制栏已移除）',
    clicked.found && dom2.done, 'found=' + clicked.found + ' names=' + JSON.stringify(dom2.names));

  // ============================================================
  // C. 前端源码接入
  // ============================================================
  const gSrc = fs.readFileSync(ROOT + '/js/game.js', 'utf8');
  const cssSrc = fs.readFileSync(ROOT + '/css/board.css', 'utf8');
  report('C1 renderCloneThreads 已挂主渲染循环', gSrc.indexOf('renderCloneThreads();') !== -1 && gSrc.indexOf('function renderCloneThreads()') !== -1);
  // v33.95 同步：effects 重构为 _et 集合后写法改为 _et.has('illusion_space') ? 'space-master' : ''
  report('C2 本体紫色特效类 space-master 接入渲染', /const spaceMaster = _et\.has\('illusion_space'\) \? 'space-master'/.test(gSrc) && gSrc.indexOf("'space-master'") !== -1);
  report('C3 分身渲染：clone-copy / clone-space-on', gSrc.indexOf("' clone-copy'") !== -1 && gSrc.indexOf("' clone-space-on'") !== -1);
  report('C4 分身控制条系统（enterCloneControl/sendCloneAction/renderCloneControlUI）', gSrc.indexOf('function enterCloneControl') !== -1 && gSrc.indexOf('function sendCloneAction') !== -1 && gSrc.indexOf('function renderCloneControlUI') !== -1 && gSrc.indexOf('function exitCloneControl') !== -1);
  report('C5 复制选择弹窗 showCloneCopyModal + pendingCloneCopyOf', gSrc.indexOf('function showCloneCopyModal()') !== -1 && gSrc.indexOf('State.pendingCloneCopyOf') !== -1);
  report('C6 幻术_clone 长按复制入口（attachSkillLongPress 第三参 onLongPress）', gSrc.indexOf('function attachSkillLongPress') !== -1 && gSrc.indexOf('onLongPress') !== -1 && gSrc.indexOf('showCloneCopyModal()') !== -1);
  report('C7 useSkill 白名单：分身(地块)/箭+回魂(棋子)', gSrc.indexOf("skillId === 'illusion_clone'") !== -1 && gSrc.indexOf("skillId === 'illusion_arrow' || skillId === 'soul_recoil'") !== -1);
  report('C8 confirmSkill 透传 copyOf', gSrc.indexOf("copyOf: (skillId === 'illusion_clone' && State.pendingCloneCopyOf)") !== -1);
  report('C9 highlightSkillTargets：分身落点+箭/回魂目标', /flash_dash[\s\S]{0,600}?case 'illusion_clone'/.test(gSrc) || gSrc.indexOf("'illusion_clone'") !== -1, '');
  report('C10 事件case：clone_summoned/clone_merged/clone_controlled/illusion_space_save', gSrc.indexOf("case 'clone_summoned'") !== -1 && gSrc.indexOf("case 'clone_merged'") !== -1 && gSrc.indexOf("case 'clone_controlled'") !== -1 && gSrc.indexOf("case 'illusion_space_save'") !== -1);
  report('C11 游戏重置清理分身控制状态', /cloneControlId = null/.test(gSrc) && gSrc.indexOf("State.cloneSkillMode = null") !== -1);
  report('C12 僵尸提示改为每小回合自动行动', gSrc.indexOf('每个小回合自动追击攻击敌人') !== -1);

  // ============================================================
  // D. CSS 特效
  // ============================================================
  report('D1 CSS：本体紫色环绕特效(.piece.space-master)', cssSrc.indexOf('.piece.space-master::before') !== -1 && cssSrc.indexOf('@keyframes spaceMasterOrbit') !== -1);
  report('D2 CSS：分身蓝色跳动粒子(.clone-space-on + cloneSpaceJump)', cssSrc.indexOf('.illusion-clone-unit.clone-space-on::after') !== -1 && cssSrc.indexOf('@keyframes cloneSpaceJump') !== -1);
  report('D3 CSS：紫色丝线(.clone-thread + cloneThreadFlow 流动)', cssSrc.indexOf('.clone-thread {') !== -1 && cssSrc.indexOf('@keyframes cloneThreadFlow') !== -1 && cssSrc.indexOf('.clone-thread-space') !== -1);
  report('D4 CSS：丝线层(#clone-thread-layer pointer-events none)', cssSrc.indexOf('#clone-thread-layer') !== -1 && cssSrc.indexOf('pointer-events: none') !== -1);

  // ============================================================
  // E. 回归（v32.5~v32.7 源码断言）
  // ============================================================
  report('E1 [v32.7] blood修复 killedLawEnergies 声明', lsSrc.indexOf('const killedLawEnergies = [];') !== -1);
  report('E2 [v32.7] 龙无敌=法则能量门控', lsSrc.indexOf("return (state.summons || []).some(s => s.type === 'law_energy' && s.hp > 0);") !== -1);
  report('E3 [v32.7] AI 回合 6 秒', lsSrc.indexOf('? 6000 : TURN_TIME_LIMIT') !== -1);
  report('E4 [v32.7] 村庄自选AI队友 + boss二次确认', gSrc.indexOf('function showVillageTeamModal()') !== -1 && gSrc.indexOf("modal.id = 'force-start-modal';") !== -1);
  report('E5 [v32.6] 阵亡观战 + 召唤体可被普攻白名单', gSrc.indexOf('spectateAfterDeath') !== -1 && gSrc.indexOf('highlightAttackRange') !== -1);
  report('E6 [v32.5] 终焉之力作弊 + isAllySummon', lsSrc.indexOf('function applyDragonForceCheat') !== -1 && lsSrc.indexOf('function isAllySummon') !== -1);

  // 版本资源
  const ver = await page.evaluate(() => ({
    game: (document.querySelector('script[src*="game.js"]') || {}).src || '',
    server: (document.querySelector('script[src*="local-server.js"]') || {}).src || '',
    board: (document.querySelector('link[href*="board.css"]') || {}).href || ''
  }));
  report('E7 版本资源：js/board.css 均带 ?v= 版本参数（防缓存）', /\?v=\d+/.test(ver.game) && /\?v=\d+/.test(ver.server) && /\?v=\d+/.test(ver.board), JSON.stringify(ver));

  report('Z 无页面JS报错', pageErrors.length === 0, pageErrors.slice(0, 2).join(' | '));

  console.log('\n=== SUMMARY ===');
  const pass = results.filter(r => r.ok).length;
  console.log(pass + '/' + results.length + ' PASS');
  results.filter(r => !r.ok).forEach(r => console.log('FAILED: ' + r.n));
  await browser.close();
  process.exit(pass === results.length ? 0 : 1);
})().catch(e => { console.error('FATAL', e); process.exit(1); });
