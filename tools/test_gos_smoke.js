/**
 * v32.56 GOS 群星璀璨 —— 冒烟测试
 * 覆盖：命名 / 双货币 / 上线十连 / 共鸣与本源共鸣 / 矿洞关卡 / 距离机制 / 图鉴 / 通关奖励
 */
const fs = require('fs');
const path = require('path');

let playwright;
try { playwright = require('playwright-core'); }
catch (e) { playwright = require('C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/node_modules/playwright-core'); }

const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe'].find(p => fs.existsSync(p));
const BASE = process.env.TEST_BASE || 'http://127.0.0.1:8899';

let pass = 0, fail = 0;
const fails = [];
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS | ' + name + (detail ? ' | ' + detail : '')); }
  else { fail++; fails.push(name); console.log('FAIL | ' + name + (detail ? ' | ' + detail : '')); }
}

(async () => {
  const browser = await playwright.chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
  const ctx = await browser.newContext({ viewport: { width: 420, height: 860 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(String(e)));

  await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1500);

  /* ---------- S：结构 ---------- */
  const src = await page.evaluate(() => ({
    hasPVE: typeof window.PVE === 'object',
    hasGOS: typeof window.GOS === 'object',
    title: window.PVE ? window.PVE.TITLE : '',
    tabs: Array.from(document.querySelectorAll('.pve-nav button')).map(b => b.getAttribute('data-tab')),
    screens: ['playmode-select', 'gos-home', 'pve-modal', 'game-screen'].map(id => !!document.getElementById(id)),
    cost: window.PVE ? [window.PVE.GEM_COST, window.PVE.DIA_COST] : [],
    stages: window.PVE ? window.PVE.STAGES.map(s => ({ id: s.id, name: s.name, goal: s.goal, reward: s.reward, enemies: s.enemies })) : [],
    chapters: window.PVE ? window.PVE.CHAPTERS.map(c => c.name) : [],
    monsters: window.PVE ? Object.keys(window.PVE.MONSTER_DEFS) : []
  }));
  report('S1 PVE/GOS 已挂载', src.hasPVE && src.hasGOS);
  report('S2 玩法标题 = GOS 群星璀璨', src.title === 'GOS 群星璀璨', src.title);
  report('S3 五个标签页（含图鉴）', JSON.stringify(src.tabs) === '["stage","team","char","dex","gacha"]', src.tabs.join(','));
  report('S4 屏幕 DOM 齐全（gos-home）', src.screens.every(Boolean), JSON.stringify(src.screens));
  report('S5 共鸣消耗 绿宝石10 / 钻石10', src.cost[0] === 10 && src.cost[1] === 10, src.cost.join('/'));

  const st = src.stages[0] || {};
  report('S6 第一章名为「初入世界」', src.chapters[0] === '初入世界', src.chapters.join(','));
  report('S7 第一个关卡为「矿洞」且通关条件=击败所有敌人',
    st.name === '矿洞' && st.goal === '击败所有敌人', st.name + '/' + st.goal);
  report('S8 矿洞奖励 绿宝石50 + 钻石10',
    st.reward && st.reward.emerald === 50 && st.reward.diamond === 10, JSON.stringify(st.reward));
  const zGrp = (st.enemies || []).find(e => e.id === 'zombie') || {};
  const sGrp = (st.enemies || []).find(e => e.id === 'skeleton') || {};
  report('S9 敌人 僵尸×4 + 骷髅×2', zGrp.count === 4 && sGrp.count === 2, JSON.stringify(st.enemies));

  const md = await page.evaluate(() => ({
    z: window.PVE.MONSTER_DEFS.zombie, s: window.PVE.MONSTER_DEFS.skeleton
  }));
  report('S10 僵尸 攻7 距离1 血68', md.z.atk === 7 && md.z.range === 1 && md.z.hp === 68, JSON.stringify(md.z && [md.z.atk, md.z.range, md.z.hp]));
  report('S11 骷髅 攻9 距离3 血41', md.s.atk === 9 && md.s.range === 3 && md.s.hp === 41, JSON.stringify(md.s && [md.s.atk, md.s.range, md.s.hp]));

  /* ---------- W：上线礼包 ---------- */
  await page.evaluate(() => { window.__gosSkipStory = true; window.PVE.resetSave(); window.PVE.enter(); });
  await page.waitForTimeout(700);

  const init = await page.evaluate(() => ({
    save: window.PVE.state(),
    homeActive: document.getElementById('gos-home').classList.contains('active'),
    giftModal: (document.getElementById('pve-modal') || {}).style.display,
    giftTitle: (document.querySelector('.pve-gift-title') || {}).textContent || ''
  }));
  report('W1 进入 GOS 主界面', init.homeActive);
  report('W2 新存档货币为 0/0、赠送十连待领取',
    init.save.emeralds === 0 && init.save.diamonds === 0 && init.save.giftTen === 1,
    init.save.emeralds + '/' + init.save.diamonds + '/gift=' + init.save.giftTen);
  report('W3 上线好礼弹窗自动弹出', init.giftModal === 'flex' && /上线好礼/.test(init.giftTitle), init.giftTitle);

  await page.evaluate(() => window.PVE.claimGiftTen());
  await page.waitForTimeout(400);
  const gift = await page.evaluate(() => ({
    save: window.PVE.state(),
    cards: document.querySelectorAll('#pve-modal-body .pve-pull-card').length,
    title: (document.querySelector('#pve-modal-body .pve-pull-title') || {}).textContent || '',
    kind: (document.querySelector('#pve-modal-body .pve-pull-kind') || {}).textContent || '',
    roster: Object.keys(window.PVE.state().roster).length,
    best: Array.from(document.querySelectorAll('#pve-modal-body .pve-pull-star')).map(e => parseInt(e.textContent, 10)).sort((a, b) => b - a)[0]
  }));
  report('W4 领取后获得 10 连共鸣结果', gift.cards === 10, 'cards=' + gift.cards);
  report('W5 十连必出四星以上', gift.best >= 4, 'best=' + gift.best);
  report('W6 giftTen 已消耗', gift.save.giftTen === 0, 'gift=' + gift.save.giftTen);
  report('W7 结果弹窗标注「十连共鸣」', /十连共鸣/.test(gift.kind) || /上线好礼/.test(gift.title), gift.kind + '|' + gift.title);

  /* ---------- P：共鸣货币 ---------- */
  await page.evaluate(() => window.PVE.closeModal());
  const noGem = await page.evaluate(() => {
    const r = window.PVE.pull('normal', 1);
    return { ok: r.ok, err: r.err, need: r.need };
  });
  report('P1 绿宝石不足时无法共鸣', noGem.ok === false && noGem.need === 10, JSON.stringify(noGem));

  const gemPull = await page.evaluate(() => {
    const s = window.PVE.state(); s.emeralds = 25; window.PVE.save();
    const r = window.PVE.pull('normal', 1);
    return { ok: r.ok, left: window.PVE.state().emeralds, n: r.results ? r.results.length : 0 };
  });
  report('P2 10 绿宝石共鸣一次，扣费正确', gemPull.ok && gemPull.left === 15 && gemPull.n === 1, JSON.stringify(gemPull));

  const tenGem = await page.evaluate(() => {
    const s = window.PVE.state(); s.emeralds = 100; window.PVE.save();
    const r = window.PVE.pull('normal', 10);
    return { ok: r.ok, left: window.PVE.state().emeralds, best: r.results.map(x => x.star).sort((a, b) => b - a)[0] };
  });
  report('P3 十连共鸣消耗 100 绿宝石且必出四星（满锻武器重复可折算≤2绿宝石）', tenGem.ok && tenGem.left >= 0 && tenGem.left <= 2 && tenGem.best >= 4, JSON.stringify(tenGem));

  const srcPull = await page.evaluate(() => {
    const s = window.PVE.state(); s.diamonds = 30; window.PVE.save();
    const before = window.PVE.state().diamonds;
    const r = window.PVE.pull('source', 1);
    const x = r.results[0];
    return { ok: r.ok, before: before, after: window.PVE.state().diamonds, conv: x.converted || 0, kind: x.kind, star: x.star };
  });
  // v32.87 重复角色改为给经验，不再回退钻石
  report('P4 钻石 10 本源共鸣，扣费正确', srcPull.ok && srcPull.after === srcPull.before - 10,
    JSON.stringify(srcPull));
  report('P5 本源共鸣必出 4 星及以上「角色」', srcPull.kind === 'char' && srcPull.star >= 4, srcPull.kind + '/' + srcPull.star);

  const srcMany = await page.evaluate(() => {
    const s = window.PVE.state(); s.diamonds = 1000; window.PVE.save();
    const bad = [];
    for (let i = 0; i < 40; i++) {
      const r = window.PVE.pull('source', 1);
      const x = r.results[0];
      if (x.kind !== 'char' || x.star < 4) bad.push(x.kind + x.star);
    }
    return bad;
  });
  report('P6 40 次本源共鸣全部为 4★+ 角色', srcMany.length === 0, srcMany.slice(0, 5).join(','));

  /* ---------- D：图鉴 ---------- */
  const dex0 = await page.evaluate(() => {
    window.__gosSkipStory = true; window.PVE.resetSave();
    return window.PVE.dexCount();
  });
  report('D1 新存档图鉴为空（v33.44 第三幕扩至 48 种）', dex0.got === 0 && dex0.total === 48, JSON.stringify(dex0));

  await page.evaluate(() => { window.PVE.enter(); window.PVE.closeModal(); });
  await page.waitForTimeout(300);

  /* ---------- B：进入关卡战斗（复用 PVP 棋盘战斗） ---------- */
  await page.evaluate(() => { window.PVE.startStage('1-1'); });
  let battle = null;
  for (let i = 0; i < 50; i++) {
    await page.waitForTimeout(150);
    battle = await page.evaluate(() => {
      if (typeof window.__pveBattleInfo !== 'function') return null;
      const b = window.__pveBattleInfo();
      if (b.mode !== 'pve' || !b.players.length) return null;
      const z = b.players.filter(p => p.characterId === 'mob_zombie');
      const s = b.players.filter(p => p.characterId === 'mob_skeleton');
      return {
        mode: b.mode,
        screen: b.screenActive,
        total: b.players.length,
        allies: b.players.filter(p => p.team === 0).length,
        enemies: b.players.filter(p => p.team === 1).length,
        zCount: z.length, sCount: s.length,
        zHp: z[0] && z[0].maxHp, zAtk: z[0] && z[0].attack, zRange: z[0] && z[0].attackRange,
        sHp: s[0] && s[0].maxHp, sAtk: s[0] && s[0].attack, sRange: s[0] && s[0].attackRange,
        enemyNoHand: b.players.filter(p => p.team === 1).every(p => (p.handCount || 0) === 0),
        myHand: b.myHand,
        myTeam: (b.players.find(p => p.id === b.myId) || {}).team
      };
    });
    if (battle) break;
  }
  report('B1 出战进入 PVP 棋盘战斗（game-screen）', !!battle && battle.screen, battle && battle.mode);
  report('B2 我方 2 人（人 + AI 队友）对怪 6 只', !!battle && battle.allies === 2 && battle.enemies === 6,
    battle && (battle.allies + ' vs ' + battle.enemies));
  report('B3 敌人 = 僵尸4 + 骷髅2（图鉴数值落地）',
    !!battle && battle.zCount === 4 && battle.sCount === 2 &&
    battle.zHp === 68 && battle.zAtk === 7 && battle.zRange === 1 &&
    battle.sHp === 41 && battle.sAtk === 9 && battle.sRange === 3,
    battle && [battle.zHp, battle.zAtk, battle.zRange, '/', battle.sHp, battle.sAtk, battle.sRange].join(' '));
  report('B4 玩家操控小队成员，怪物是敌方阵营',
    !!battle && battle.myTeam === 0 && battle.mode === 'pve', battle && ('team' + battle.myTeam));
  report('B5 玩家照常摸牌，怪物无手牌（不打牌）',
    !!battle && battle.myHand > 0 && battle.enemyNoHand, battle && (battle.myHand + ' / ' + battle.enemyNoHand));

  const dex1 = await page.evaluate(() => window.PVE.dexCount());
  report('D2 遭遇后图鉴自动收录 2 种怪物', dex1.got === 2, JSON.stringify(dex1));

  // 退出战斗回到 GOS
  await page.evaluate(() => { if (window.returnToMenu) window.returnToMenu(); });
  await page.waitForTimeout(400);

  // 图鉴界面渲染
  const dexUi = await page.evaluate(() => {
    window.PVE.enter();
    window.PVE.closeModal();
    window.PVE.tab('dex');
    return {
      active: document.getElementById('pve-tab-dex').classList.contains('active'),
      cards: document.querySelectorAll('#pve-tab-dex .pve-dex-card').length,
      locked: document.querySelectorAll('#pve-tab-dex .pve-dex-card.locked').length,
      names: Array.from(document.querySelectorAll('#pve-tab-dex .pve-dex-name')).map(e => e.textContent)
    };
  });
  report('D3 局外图鉴页可查看（48 张卡 / 2 张已解锁，v33.44 +7）', dexUi.active && dexUi.cards === 48 && dexUi.locked === 46,
    dexUi.names.join(','));

  const dexUrl = await page.evaluate(() => {
    window.PVE.openDex('skeleton');
    const t = (document.querySelector('#pve-modal-body .pve-modal-title') || {}).textContent || '';
    window.PVE.closeModal();
    return t;
  });
  report('D4 图鉴详情弹窗显示骷髅', /骷髅/.test(dexUrl), dexUrl);

  /* ---------- R：通关奖励 ---------- */
  const before = await page.evaluate(() => {
    // 关掉可能残留的上线礼包弹窗（它会覆盖结算面板）
    const s = window.PVE.state();
    s.giftTen = 0;
    window.PVE.save();
    window.PVE.closeModal();
    return { em: s.emeralds, dia: s.diamonds, cleared: !!s.cleared['1-1'] };
  });
  await page.evaluate(() => window.PVE.onBattleEnd(true, { stageId: '1-1', damage: 120, kills: 6 }));
  await page.waitForTimeout(300);
  const after = await page.evaluate(() => {
    const s = window.PVE.state();
    const body = document.querySelector('#pve-modal-body');
    return {
      em: s.emeralds, dia: s.diamonds, cleared: !!s.cleared['1-1'],
      text: body ? body.textContent.replace(/\s+/g, ' ') : ''
    };
  });
  report('R1 通关后绿宝石 +50 / 钻石 +10', after.em - before.em === 50 && after.dia - before.dia === 10,
    (after.em - before.em) + '绿 / ' + (after.dia - before.dia) + '钻');
  report('R2 通关记录已写入', after.cleared === true);
  report('R3 结算面板显示通关与奖励', /通关/.test(after.text) && /绿宝石 \+50/.test(after.text) && /钻石 \+10/.test(after.text),
    after.text.slice(0, 90));

  const twice = await page.evaluate(() => {
    window.PVE.closeModal();
    const r = window.PVE.claimStageReward('1-1');
    return r;
  });
  report('R4 同一关奖励不可重复领取', twice.ok === false, JSON.stringify(twice));

  /* ---------- U：界面渲染 ---------- */
  const ui = await page.evaluate(() => {
    window.PVE.leaveBattle();
    window.__gosSkipStory = true; window.PVE.resetSave();      // 回到未通关状态，检查奖励标签而非「已领取」
    window.PVE.tab('stage');
    const stageTxt = document.getElementById('pve-tab-stage').textContent.replace(/\s+/g, ' ');
    window.PVE.tab('gacha');
    const gachaTxt = document.getElementById('pve-tab-gacha').textContent.replace(/\s+/g, ' ');
    const wallet = document.getElementById('pve-emeralds').textContent + '/' + document.getElementById('pve-diamonds').textContent;
    return { stageTxt, gachaTxt, wallet };
  });
  report('U1 关卡列表显示矿洞/通关条件/双货币奖励',
    /矿洞/.test(ui.stageTxt) && /击败所有敌人/.test(ui.stageTxt) && /绿宝石 50/.test(ui.stageTxt), ui.stageTxt.slice(0, 80));
  report('U2 共鸣页含「共鸣」与「本源共鸣」两块',
    /共鸣/.test(ui.gachaTxt) && /本源共鸣/.test(ui.gachaTxt) && /必出 4★ 及以上角色/.test(ui.gachaTxt), ui.gachaTxt.slice(0, 60));
  report('U3 顶栏钱包显示两种货币', /^\d+\/\d+$/.test(ui.wallet), ui.wallet);

  report('X1 无运行时报错', errs.length === 0, errs.slice(0, 3).join(' | '));

  await browser.close();
  console.log('\n=== GOS 冒烟结果：' + pass + ' PASS / ' + fail + ' FAIL ===');
  if (fail) { console.log('失败项：' + fails.join('、')); process.exit(1); }
})().catch(e => { console.error('RUNNER ERROR', e); process.exit(2); });
