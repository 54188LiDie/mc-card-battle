/**
 * v32.2 验证（headless playwright / 离线 LocalGameServer）
 * 覆盖：
 *  A. 凋灵风暴吞噬地图成长：回血70 / +7攻击 / +3护甲 / +5%伤害减免（可叠加）
 *  B. damageReduction 百分比减伤在 applyDamage 中结算（护甲之后，最低1）
 *  C. 三阶段所有技能CD-1（一阶段不生效）
 *  D. BOSS挑战联机匹配：4真人 → 4猎人+BOSS；不足4人 force_start → AI补齐
 *  E. 保卫村庄联机匹配：按所选阵营分配 3攻3守，AI补齐 + 攻守交替排序
 *  F. 前端入口：boss「真人对战/AI队友」选择弹窗；village 对手弹窗含真人对战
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

const SPY = `(() => {
  if (window.__spyInstalled) return;
  window.__spyInstalled = true;
  window.__events = [];
  window.__errors = [];
  const _orig = JSON.parse;
  JSON.parse = function (s, r) {
    const m = _orig.call(JSON, s, r);
    try {
      if (m && typeof m === 'object') {
        if (m.type === 'game_update' && m.data) {
          const d = m.data.data || {};
          const ev = m.data.event;
          if (ev === 'boss_absorb_buff') window.__events.push({ ev, bossId: d.bossId, heal: d.heal, attack: d.attack, armor: d.armor, dr: d.damageReduction, hp: d.hp, maxHp: d.maxHp });
          else if (ev === 'tile_absorbed') window.__events.push({ ev, tile: d.tile });
        }
        if (m.type === 'error') window.__errors.push(m.data && m.data.message);
      }
    } catch (e) {}
    return m;
  };
})();`;

const HELPERS = `
window.__t = {
  rooms() {
    const lobby = window.LocalGameServer._lobby;
    const out = [];
    lobby.rooms.forEach(r => { if (r.state && r.state.started) out.push(r); });
    return out;
  },
  room(mode) {
    let found = null;
    window.__t.rooms().forEach(r => { if (!mode || r.state.mode === mode) found = r; });
    return found;
  },
  mkPlayer() { return window.LocalGameServer.createWebSocket(); },
  sendRaw(ws, type, data) { ws.send(JSON.stringify({ type: type, data: data })); }
};
`;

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

const boot = async (page) => {
  await page.goto(BASE + '/index.html?v=23', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2000);
  await page.evaluate(() => {
    let owned = [];
    try { owned = JSON.parse(localStorage.getItem('mc_characters') || '[]'); } catch (e) {}
    ['lidie4', 'a_camp', 'entity303', 'evoker'].forEach(id => { if (!owned.includes(id)) owned.push(id); });
    localStorage.setItem('mc_characters', JSON.stringify(owned));
  });
  await page.goto(BASE + '/index.html?v=23', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2200);
  await page.evaluate(SPY);
  await page.evaluate(HELPERS);
};

(async () => {
  const browser = await playwright.chromium.launch({ headless: true, executablePath: chromePath });
  const page = await browser.newPage({ viewport: { width: 420, height: 900 } });
  page.on('pageerror', e => console.log('PAGE_ERROR:', String(e).slice(0, 200)));

  // ============================================================
  // F1/F2. 前端入口：BOSS 模式选择弹窗 + AI队友弹窗
  // ============================================================
  await boot(page);

  await page.evaluate(() => { window.selectMode('boss', null); });
  await page.waitForTimeout(450);
  await page.evaluate(() => { window.selectMap('random', null); });
  await page.waitForTimeout(350);
  await page.click('.character-card[data-char-id="steve"]');
  await page.waitForTimeout(250);
  await page.evaluate(() => { window.confirmCharacter(); });
  await page.waitForTimeout(350);

  const bossModal = await page.evaluate(() => ({
    modal: !!document.getElementById('boss-mode-modal'),
    online: !!document.getElementById('boss-mode-online'),
    ai: !!document.getElementById('boss-mode-ai')
  }));
  report('F1 BOSS选人后弹出「真人对战 / AI队友」选择', bossModal.modal && bossModal.online && bossModal.ai, JSON.stringify(bossModal));

  // 点「AI队友」→ 应进入队友选择弹窗
  await page.evaluate(() => { const b = document.getElementById('boss-mode-ai'); if (b) b.click(); });
  await page.waitForTimeout(400);
  const teamModal = await page.evaluate(() => ({
    teamModal: !!document.getElementById('boss-team-modal'),
    choiceGone: !document.getElementById('boss-mode-modal')
  }));
  report('F2 点AI队友 → 进入组建小队弹窗（选择弹窗关闭）', teamModal.teamModal && teamModal.choiceGone, JSON.stringify(teamModal));

  // 选3名AI队友并开始
  const started = await page.evaluate(() => {
    const defs = window.CHARACTER_DEFINITIONS || {};
    const cands = Object.keys(defs).filter(id => defs[id].rarity !== 'boss' && id !== 'steve');
    const picks = cands.slice(0, 3);
    // 直接写 State.bossAITeam 再点开始
    const st = window.__getState();
    st.bossAITeam = picks;
    const btn = document.getElementById('boss-team-start');
    if (btn) btn.click();
    return picks;
  });
  await page.waitForTimeout(300);
  const ready = await waitFor(page, `(() => {
    const r = window.__t.room('boss');
    return { done: !!r && r.state.players.length === 5 };
  })()`, 20000, 400);
  report('F3 AI队友开局：5名参战者（4猎人+凋灵风暴）', ready.done, 'picks=' + JSON.stringify(started));

  // ============================================================
  // A. 吞噬增益
  // ============================================================
  const absorb = await page.evaluate(() => {
    const room = window.__t.room('boss');
    const st = room.state;
    const boss = st.players.find(p => p.isBoss);
    st.bossPhase = 3;
    boss.bossPhase = 3;
    st.bossTurnCount = 2; // 下一次 +1 = 3 → 触发吞噬
    const before = { maxHp: boss.maxHp, hp: boss.hp, attack: boss.attack, armor: boss.armor, dr: boss.damageReduction || 0, tiles: st.absorbedTiles.length };
    window.LocalGameServer._test.processBossTick(room, st, boss);
    const mid = { maxHp: boss.maxHp, hp: boss.hp, attack: boss.attack, armor: boss.armor, dr: boss.damageReduction || 0, tiles: st.absorbedTiles.length };
    // 再吞噬一次（累计验证）
    st.bossTurnCount = 5; // +1 = 6 → 触发
    window.LocalGameServer._test.processBossTick(room, st, boss);
    const after2 = { maxHp: boss.maxHp, hp: boss.hp, attack: boss.attack, armor: boss.armor, dr: boss.damageReduction || 0, tiles: st.absorbedTiles.length };
    return { before, mid, after2 };
  });

  report('A1 吞噬一块：血量上限+70 / 当前血+70',
    absorb.mid.maxHp === absorb.before.maxHp + 70 && absorb.mid.hp === absorb.before.hp + 70,
    JSON.stringify(absorb));
  report('A2 吞噬一块：攻击+7 / 护甲+3',
    absorb.mid.attack === absorb.before.attack + 7 && absorb.mid.armor === absorb.before.armor + 3,
    'atk ' + absorb.before.attack + '→' + absorb.mid.attack + ', armor ' + absorb.before.armor + '→' + absorb.mid.armor);
  report('A3 吞噬一块：伤害减免+5%（0.05）',
    Math.abs(absorb.mid.dr - 0.05) < 1e-9,
    'dr ' + absorb.before.dr + '→' + absorb.mid.dr);
  report('A4 吞噬第二块：成长可叠加（+140血上限 / 减伤10%）',
    absorb.after2.maxHp === absorb.before.maxHp + 140 && Math.abs(absorb.after2.dr - 0.10) < 1e-9 && absorb.after2.tiles === absorb.before.tiles + 2,
    JSON.stringify(absorb.after2));

  const buffEv = await waitFor(page, `(() => {
    const n = window.__events.filter(e => e.ev === 'boss_absorb_buff').length;
    return { done: n >= 2, n };
  })()`, 5000, 150);
  report('A5 广播 boss_absorb_buff 事件（客户端跳字/提示）', buffEv.n >= 2, 'count=' + buffEv.n);

  // ============================================================
  // B. damageReduction 减伤结算
  // ============================================================
  const drTest = await page.evaluate(() => {
    const room = window.__t.room('boss');
    const st = room.state;
    const boss = st.players.find(p => p.isBoss);
    boss.armor = 0;
    boss.damageReduction = 0.5;
    boss.hp = boss.maxHp;
    const before = boss.hp;
    const r = window.LocalGameServer._test.applyDamage(boss, 20, st, st.players.find(p => !p.isBoss), {});
    const r2 = window.LocalGameServer._test.applyDamage(boss, 1, st, st.players.find(p => !p.isBoss), {});
    return { hpDamage: r.hpDamage, hpDamage1: r2.hpDamage, before };
  });
  report('B1 减伤50%：20点伤害 → 10点', drTest.hpDamage === 10, JSON.stringify(drTest));
  report('B2 减伤后仍保留最低1点伤害', drTest.hpDamage1 === 1, 'hpDamage=' + drTest.hpDamage1);

  // ============================================================
  // C. 三阶段技能CD-1
  // ============================================================
  const cdTest = await page.evaluate(() => {
    const room = window.__t.room('boss');
    const st = room.state;
    const boss = st.players.find(p => p.isBoss);
    const hunter = st.players.find(p => !p.isBoss);
    hunter.alive = true; hunter.hp = hunter.maxHp;
    hunter.position = { x: boss.position.x + 1, y: boss.position.y };
    const out = {};

    // 一阶段：风暴之首 cd 基准 3
    st.bossPhase = 1; boss.bossPhase = 1; boss.skillCooldowns = {};
    window.LocalGameServer._test.handleUseSkill(room, boss, { skillId: 'storm_skull' });
    out.p1_skull = boss.skillCooldowns['storm_skull'];

    // 三阶段：所有技能 cd-1
    st.bossPhase = 3; boss.bossPhase = 3; boss.skillCooldowns = {};
    window.LocalGameServer._test.handleUseSkill(room, boss, { skillId: 'storm_skull' });
    out.p3_skull = boss.skillCooldowns['storm_skull'];
    window.LocalGameServer._test.handleUseSkill(room, boss, { skillId: 'storm_ray' });
    out.p3_ray = boss.skillCooldowns['storm_ray'];
    return out;
  });
  report('C1 一阶段：风暴之首 CD=3（不减）', cdTest.p1_skull === 3, JSON.stringify(cdTest));
  report('C2 三阶段：风暴之首 CD 3→2', cdTest.p3_skull === 2, 'cd=' + cdTest.p3_skull);
  report('C3 三阶段：大招风暴射线 CD 5→4', cdTest.p3_ray === 4, 'cd=' + cdTest.p3_ray);

  // ============================================================
  // D. BOSS 联机匹配（4真人）
  // ============================================================
  await boot(page);
  await page.evaluate(() => {
    window.__socks = [];
    for (let i = 0; i < 4; i++) window.__socks.push(window.__t.mkPlayer());
  });
  await page.evaluate(() => {
    window.__socks.forEach((ws, i) => {
      window.__t.sendRaw(ws, 'matchmaking', {
        mode: 'boss',
        character: ['steve', 'alex', 'evoker', 'lidie4'][i],
        mapId: 'random'
      });
    });
  });
  const bossRoomReady = await waitFor(page, `(() => {
    const r = window.__t.room('boss');
    return { done: !!r && r.state.players.length === 5 };
  })()`, 15000, 400);
  const bossRoomInfo = await page.evaluate(() => {
    const r = window.__t.room('boss');
    if (!r) return null;
    const ps = r.state.players;
    const boss = ps.find(p => p.isBoss);
    return {
      mode: r.state.mode,
      isAI: r.isAI,
      total: ps.length,
      realHunters: ps.filter(p => !p.isBoss && !p.isAI).length,
      aiHunters: ps.filter(p => !p.isBoss && p.isAI).length,
      bossLast: !!ps[ps.length - 1].isBoss,
      bossIsAI: boss.isAI,
      bossHp: boss.hp,
      bossPos: boss.position,
      teamHunters: ps.filter(p => !p.isBoss).every(p => p.team === 0),
      teamBoss: boss.team
    };
  });
  report('D1 4真人匹配 → 5人参战（4猎人+BOSS）', bossRoomReady.done && bossRoomInfo && bossRoomInfo.total === 5, JSON.stringify(bossRoomInfo));
  report('D2 4名猎人全部为真人，无AI补齐', !!bossRoomInfo && bossRoomInfo.realHunters === 4 && bossRoomInfo.aiHunters === 0, bossRoomInfo && ('real=' + bossRoomInfo.realHunters + ' ai=' + bossRoomInfo.aiHunters));
  report('D3 凋灵风暴恒为AI且排在末位（出生点在地图中央附近）', !!bossRoomInfo && bossRoomInfo.bossIsAI === true && bossRoomInfo.bossLast &&
    (Math.abs(bossRoomInfo.bossPos.x - 3) + Math.abs(bossRoomInfo.bossPos.y - 3)) <= 3,
    bossRoomInfo && JSON.stringify(bossRoomInfo.bossPos));
  report('D4 阵营：猎人team0 / BOSS team1', !!bossRoomInfo && bossRoomInfo.teamHunters === true && bossRoomInfo.teamBoss === 1, bossRoomInfo && ('bossTeam=' + bossRoomInfo.teamBoss));

  // ============================================================
  // D5. 不足4人 force_start → AI补齐
  // ============================================================
  await boot(page);
  await page.evaluate(() => {
    window.__socks = [window.__t.mkPlayer(), window.__t.mkPlayer()];
    window.__socks[0].__isLeader = true;
  });
  await page.evaluate(() => {
    window.__socks.forEach((ws, i) => {
      window.__t.sendRaw(ws, 'matchmaking', { mode: 'boss', character: i === 0 ? 'steve' : 'alex', mapId: 'random' });
    });
  });
  await page.waitForTimeout(700);
  await page.evaluate(() => { window.__t.sendRaw(window.__socks[0], 'force_start', { mode: 'boss' }); });
  const bossFill = await waitFor(page, `(() => {
    const r = window.__t.room('boss');
    return { done: !!r && r.state.players.length === 5 };
  })()`, 15000, 400);
  const bossFillInfo = await page.evaluate(() => {
    const r = window.__t.room('boss');
    if (!r) return null;
    return {
      real: r.state.players.filter(p => !p.isBoss && !p.isAI).length,
      ai: r.state.players.filter(p => !p.isBoss && p.isAI).length,
      boss: !!r.state.players.find(p => p.isBoss)
    };
  });
  report('D5 2真人 force_start → 猎人2真人+2AI补齐，BOSS就位',
    bossFill.done && bossFillInfo && bossFillInfo.real === 2 && bossFillInfo.ai === 2 && bossFillInfo.boss === true,
    JSON.stringify(bossFillInfo));

  // ============================================================
  // E. 村庄联机匹配（1攻1守 force_start）
  // ============================================================
  await boot(page);
  await page.evaluate(() => {
    window.__atk = window.__t.mkPlayer();
    window.__def = window.__t.mkPlayer();
    window.__t.sendRaw(window.__atk, 'matchmaking', { mode: 'village', character: 'steve', side: 'attack' });
    window.__t.sendRaw(window.__def, 'matchmaking', { mode: 'village', character: 'alex', side: 'defend' });
  });
  await page.waitForTimeout(800);
  await page.evaluate(() => { window.__t.sendRaw(window.__atk, 'force_start', { mode: 'village' }); });
  const vilReady = await waitFor(page, `(() => {
    const r = window.__t.room('village');
    return { done: !!r && r.state.players.length === 6 };
  })()`, 15000, 400);
  const vilInfo = await page.evaluate(() => {
    const r = window.__t.room('village');
    if (!r) return null;
    const ps = r.state.players;
    const reals = ps.filter(p => !p.isAI);
    const atk = ps.filter(p => p.team === 0);
    const def = ps.filter(p => p.team === 1);
    const posKeys = ps.map(p => p.position.x + ',' + p.position.y);
    return {
      mapId: r.mapId,
      total: ps.length,
      atk: atk.length,
      def: def.length,
      reals: reals.length,
      realTeams: reals.map(p => p.name + ':t' + p.team + '@' + p.position.x + ',' + p.position.y),
      atkInZone: atk.every(p => p.position.x === 0),
      defInZone: def.every(p => p.position.x === 7),
      overlap: posKeys.length !== new Set(posKeys).size,
      interleaved: ps.map(p => p.team).join(''),
      buildings: r.state.village && r.state.village.buildings.map(b => b.id).join(',')
    };
  });
  report('E1 村庄匹配：6人参战（3攻3守）', vilReady.done && vilInfo && vilInfo.total === 6 && vilInfo.atk === 3 && vilInfo.def === 3, JSON.stringify(vilInfo));
  report('E2 真人按所选阵营落位（攻team0/守team1）', !!vilInfo && vilInfo.reals === 2 &&
    vilInfo.realTeams.some(s => s.indexOf(':t0@0,') !== -1) && vilInfo.realTeams.some(s => s.indexOf(':t1@7,') !== -1),
    vilInfo && JSON.stringify(vilInfo.realTeams));
  report('E3 攻方在x0出生区 / 守方在x7出生区 / 无格子重叠', !!vilInfo && vilInfo.atkInZone && vilInfo.defInZone && !vilInfo.overlap, vilInfo && JSON.stringify({ atk: vilInfo.atkInZone, def: vilInfo.defInZone, overlap: vilInfo.overlap }));
  report('E4 回合顺序攻守交替（3攻3守交错）', !!vilInfo && vilInfo.interleaved === '010101', vilInfo && vilInfo.interleaved);
  report('E5 村庄建筑与地图正确', !!vilInfo && vilInfo.mapId === 'village' && vilInfo.buildings === 'b_tower1,b_tower2,b_core', vilInfo && (vilInfo.mapId + '/' + vilInfo.buildings));

  // ============================================================
  // F4. 村庄对手弹窗包含「真人对战」
  // ============================================================
  await boot(page);
  await page.evaluate(() => { window.selectMode('village', null); });
  await page.waitForTimeout(450);
  await page.evaluate(() => { window.selectVillageSide('attack', null); });
  await page.waitForTimeout(400);
  await page.click('.character-card[data-char-id="steve"]');
  await page.waitForTimeout(250);
  await page.evaluate(() => { window.confirmCharacter(); });
  await page.waitForTimeout(350);
  const vilOpp = await page.evaluate(() => {
    const m = document.getElementById('opponent-modal');
    return { modal: !!m, html: m ? m.innerHTML.indexOf('真人对战') !== -1 : false, ai: m ? m.innerHTML.indexOf('AI 对战') !== -1 : false };
  });
  report('F4 村庄对手弹窗含「真人对战」（此前被隐藏）', vilOpp.modal && vilOpp.html && vilOpp.ai, JSON.stringify(vilOpp));

  // ============================================================
  await browser.close();
  const pass = results.filter(r => r.ok).length;
  console.log('\nSUMMARY: ' + pass + '/' + results.length + ' PASS');
  if (pass !== results.length) {
    console.log('FAILED: ' + results.filter(r => !r.ok).map(r => r.name).join(' | '));
    process.exit(1);
  }
})().catch(e => { console.error('FATAL', e); process.exit(1); });
