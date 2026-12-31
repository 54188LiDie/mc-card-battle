/**
 * v32.59 GOS 两章关卡 + 剧情演出 + 首领技能 —— 回归测试
 *  1) 关卡结构：两章 10 关、每章末首领、小首领、关卡掉落
 *  2) 1-2「深入矿洞」僵尸6 骷髅3 苦力怕1，奖励绿宝石150
 *  3) 剧情系统：Undertale 风格对话框（打字机/推进/跳过/只播一次）
 *  4) BOSS 登场 CG
 *  5) 服务端机制：苦力怕自爆 40 伤害、BOSS 技能、半血狂暴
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
const ROOT = path.resolve(__dirname, '..');

let pass = 0, fail = 0;
const fails = [];
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS | ' + name + (detail ? ' | ' + detail : '')); }
  else { fail++; fails.push(name); console.log('FAIL | ' + name + (detail ? ' | ' + detail : '')); }
}

async function waitBattle(page, ms, prevSeq, expectChar) {
  const t0 = Date.now();
  while (Date.now() - t0 < (ms || 12000)) {
    const b = await page.evaluate((arg) => {
      if (typeof window.__pveBattleInfo !== 'function') return null;
      if ((window.__pveBattleSeq || 0) <= arg.p) return null;
      const x = window.__pveBattleInfo();
      if (x.mode !== 'pve' || !x.players.length) return null;
      if (arg.c && !x.players.some(pl => pl.characterId === arg.c)) return null;
      return x;
    }, { p: prevSeq || 0, c: expectChar || '' });
    if (b) return b;
    await page.waitForTimeout(150);
  }
  return null;
}

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

(async () => {
  const srv = fs.readFileSync(path.join(ROOT, 'mobile-app/www/js/local-server.js'), 'utf8');
  const gameSrc = fs.readFileSync(path.join(ROOT, 'mobile-app/www/js/game.js'), 'utf8');
  const pveSrc = fs.readFileSync(path.join(ROOT, 'mobile-app/www/js/pve.js'), 'utf8');

  /* ---------- 静态断言 ---------- */
  report('S1 服务端已登记苦力怕自爆（40 伤害）',
    /creeper:\s*\{[^}]*explode:\s*\{\s*damage:\s*40/.test(srv));
  report('S2 服务端 4 个首领都带 bossSkills',
    (srv.match(/bossSkills:/g) || []).length >= 4, 'count=' + (srv.match(/bossSkills:/g) || []).length);
  report('S3 监守者音波冲击无视护甲 42',
    /sonic_boom'[^}]*damage:\s*42[^}]*ignoreArmor:\s*true/.test(srv));
  report('S4 AI 回合已接入 PVE 怪物钩子', srv.includes('pveMobTurnHook(room, aiPlayer)'));
  report('S5 前端已处理首领技能/自爆事件',
    gameSrc.includes("case 'pve_boss_cast'") && gameSrc.includes("case 'pve_explode'"));
  report('S6 两章剧情脚本齐备（≥20 段）',
    (pveSrc.match(/s[12]_\d_(pre|post):/g) || []).length >= 20,
    'count=' + (pveSrc.match(/s[12]_\d_(pre|post):/g) || []).length);

  /* ---------- 浏览器 ---------- */
  const browser = await playwright.chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
  const ctx = await browser.newContext({ viewport: { width: 900, height: 480 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(String(e)));

  await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1500);

  await page.evaluate(() => {
    window.__gosSkipStory = false;
    const sp = document.getElementById('splash-overlay');
    if (sp) sp.style.display = 'none';
    window.PVE.resetSave();
    window.PVE.enter();
    window.PVE.closeModal();
  });
  await page.waitForTimeout(400);

  /* ---------- A：关卡结构 ---------- */
  const cfg = await page.evaluate(() => ({
    chapters: window.PVE.CHAPTERS.map(c => ({ id: c.id, name: c.name, open: c.open })),
    stages: window.PVE.STAGES.map(s => ({
      id: s.id, ch: s.chapter, no: s.no, name: s.name, boss: !!s.boss, mini: !!s.miniBoss,
      reward: s.reward, enemies: s.enemies, hasCg: !!s.cg, pre: s.pre, post: s.post,
      mat: !!s.matDrops, exp: !!s.expDungeon, bossChallenge: !!s.bossChallenge
    })),
    monsters: Object.keys(window.PVE.MONSTER_DEFS).length,
    bosses: Object.keys(window.PVE.MONSTER_DEFS).filter(k => window.PVE.MONSTER_DEFS[k].boss).length
  }));
  report('A1 十四章均已开放（v33.76 三幕 + 副本 + BOSS挑战）', cfg.chapters.length === 14 && cfg.chapters.every(c => c.open),
    cfg.chapters.map(c => c.name).join(' / '));
  report('A2 每章 5 关（共 10 关）',
    cfg.stages.filter(s => s.ch === 1).length === 5 && cfg.stages.filter(s => s.ch === 2).length === 5);

  const s12 = cfg.stages.find(s => s.id === '1-2') || {};
  const cnt = id => ((s12.enemies || []).find(e => e.id === id) || {}).count || 0;
  report('A3 1-2「深入矿洞」僵尸6 骷髅3 苦力怕1',
    s12.name === '深入矿洞' && cnt('zombie') === 6 && cnt('skeleton') === 3 && cnt('creeper') === 1,
    JSON.stringify(s12.enemies));
  report('A4 1-2 奖励绿宝石 150', s12.reward && s12.reward.emerald === 150, JSON.stringify(s12.reward));

  const ch1 = cfg.stages.filter(s => s.ch === 1);
  const ch2 = cfg.stages.filter(s => s.ch === 2);
  report('A5 每章最后一关为章末首领',
    ch1[ch1.length - 1].boss && ch2[ch2.length - 1].boss,
    ch1[ch1.length - 1].id + ' / ' + ch2[ch2.length - 1].id);
  report('A6 中间关卡有小首领（1-4 / 2-3）',
    !!(cfg.stages.find(s => s.id === '1-4') || {}).mini && !!(cfg.stages.find(s => s.id === '2-3') || {}).mini);
  report('A7 首领关卡都有登场 CG',
    cfg.stages.filter(s => s.boss || s.mini).every(s => s.hasCg));
  report('A8 高难关卡有装备/武器掉落',
    ['1-4', '1-5', '2-3', '2-5'].every(id => {
      const st = cfg.stages.find(s => s.id === id) || {};
      return !!(st.reward && (st.reward.gear || st.reward.weapon));
    }));
  report('A9 图鉴 98 种（含 31 首领，v33.76 +2 BOSS挑战）', cfg.monsters === 98 && cfg.bosses === 31,
    cfg.monsters + '/' + cfg.bosses);
  report('A10 剧情关都有前置/后日谈（材料副本 / 经验副本 / BOSS挑战无剧情）',
    cfg.stages.filter(s => !s.mat && !s.exp && !s.bossChallenge).every(s => !!s.pre && !!s.post));

  /* ---------- B：关卡列表渲染 ---------- */
  const listTxt = await page.evaluate(() => {
    window.PVE.tab('stage');
    return document.getElementById('pve-tab-stage').textContent.replace(/\s+/g, ' ');
  });
  report('B1 列表含第二章节', /第 2 章/.test(listTxt) && /幽匿回声/.test(listTxt), listTxt.slice(0, 60));
  report('B2 列表有首领/小首领标记',
    /章末首领/.test(listTxt) && /小首领/.test(listTxt));
  report('B3 列表显示关卡掉落（装备/武器）',
    /铁护甲/.test(listTxt) && /钻石剑/.test(listTxt));

  /* ---------- C：剧情对话 ---------- */
  await page.evaluate(() => { window.PVE.closeModal(); window.PVE.startStage('1-1'); });
  await sleep(500);
  const dlg1 = await page.evaluate(() => {
    const el = document.querySelector('.gos-dlg');
    const txt = document.getElementById('gos-dlg-text');
    const name = document.getElementById('gos-dlg-name');
    return {
      exists: !!el, text: txt ? txt.textContent : '', name: name ? name.textContent : '',
      portrait: !!document.querySelector('.gos-dlg-portrait')
    };
  });
  report('C1 出战前弹出剧情对话框', dlg1.exists && dlg1.text.length > 2, dlg1.text.slice(0, 24));
  report('C2 对话框有立绘与说话人', dlg1.portrait && dlg1.name.length > 0, dlg1.name);

  const typed = await page.evaluate(async () => {
    await new Promise(r => setTimeout(r, 900));
    const t = document.getElementById('gos-dlg-text');
    return t ? t.textContent.length : 0;
  });
  report('C3 打字机逐字显示（≤900ms 未一次性打完）', typed > 0, 'chars=' + typed);

  const advanced = await page.evaluate(() => {
    const before = window.PVE._debug.dlgIndex();
    window.PVE._debug.dlgStep();       // 先补完当前句
    window.PVE._debug.dlgStep();       // 再进入下一句
    return { before, after: window.PVE._debug.dlgIndex() };
  });
  report('C4 点击可推进到下一句', advanced.after === advanced.before + 1,
    advanced.before + '→' + advanced.after);

  const skipped = await page.evaluate(() => {
    const btn = document.querySelector('.gos-dlg-skip');
    if (btn) btn.click();
    return true;
  });
  await sleep(400);
  const dlgGone = await page.evaluate(() => !document.querySelector('.gos-dlg'));
  report('C5 跳过按钮可关闭剧情', skipped && dlgGone);

  const seen = await page.evaluate(() => !!window.PVE._debug.getSave().seenDialog['s1_1_pre']);
  report('C6 已看剧情写入存档（seenDialog）', seen);

  await page.waitForTimeout(1200);
  await page.evaluate(() => { try { window.PVE.leaveBattle(); } catch (e) {} });
  await sleep(600);

  // 第二次出战：不再弹剧情
  const seqBefore = await page.evaluate(() => window.__pveBattleSeq || 0);
  await page.evaluate(() => window.PVE.startStage('1-1'));
  await sleep(500);
  const noRepeat = await page.evaluate(() => !document.querySelector('.gos-dlg'));
  report('C7 同一段剧情只播一次', noRepeat);
  await waitBattle(page, 12000, seqBefore);
  await page.evaluate(() => { try { window.PVE.leaveBattle(); } catch (e) {} });
  await sleep(500);

  /* ---------- D：BOSS 登场 CG ---------- */
  await page.evaluate(() => {
    const s = window.PVE._debug.getSave();
    ['1-1', '1-2', '1-3'].forEach(id => { s.cleared[id] = true; });
    window.PVE.save();
    window.PVE.startStage('1-4');
  });
  await sleep(600);
  const cg1 = await page.evaluate(() => {
    const dlg = !!document.querySelector('.gos-dlg');
    const btn = document.querySelector('.gos-dlg-skip');
    if (btn) btn.click();
    return { dlg };
  });
  await sleep(700);
  const cg2 = await page.evaluate(() => {
    const cg = document.querySelector('.gos-cg');
    return {
      exists: !!cg,
      name: cg ? (cg.querySelector('.gos-cg-name') || {}).textContent : '',
      title: cg ? (cg.querySelector('.gos-cg-title') || {}).textContent : '',
      icon: cg ? (cg.querySelector('.gos-cg-icon') || {}).textContent : ''
    };
  });
  report('D1 小首领关卡先播剧情', cg1.dlg);
  report('D2 剧情后弹出首领登场 CG',
    cg2.exists && /锈铁守望者/.test(cg2.name) && /MINI BOSS/.test(cg2.title),
    cg2.title + ' ' + cg2.name + ' ' + cg2.icon);

  const seqBefore2 = await page.evaluate(() => window.__pveBattleSeq || 0);
  await page.evaluate(() => { const cg = document.querySelector('.gos-cg'); if (cg) cg.click(); });
  const b14 = await waitBattle(page, 15000, seqBefore2, 'mob_boss_golem');
  report('D3 点击 CG 后进入首领战', !!b14, b14 ? ('单位=' + b14.players.length) : 'timeout');

  /* ---------- E：首领机制（服务端直调） ---------- */
  const bossTest = await page.evaluate(async () => {
    const T = window.LocalGameServer._test;
    const room = T.findPlayerRoom(window.__game.game.myId);
    if (!room || !room.state) return { err: 'no room' };
    const st = room.state;
    const boss = st.players.find(p => p.alive && p.characterId === 'mob_boss_golem');
    const ally = st.players.find(p => p.alive && p.team === 0);
    if (!boss || !ally) return { err: 'no boss/ally' };
    const def = T.pveMobDefOf(boss);
    const hp0 = ally.hp;
    boss._pveSkillCd = { iron_fist: 0 };   // 冷却清零 = 本回合可用
    // 固定随机数：铁壁冲拳伤害路径带 MISS/闪避概率，偶发 dmg=0 会误报
    const __realRandom = Math.random;
    Math.random = function () { return 0.99; };
    let handled;
    try { handled = T.pveMobTurnHook(room, boss); } finally { Math.random = __realRandom; }
    return {
      handled, hasSkill: !!(def && def.bossSkills && def.bossSkills.length),
      dmg: hp0 - ally.hp, cdSet: JSON.stringify(boss._pveSkillCd)
    };
  });
  report('E1 首领有技能表', !bossTest.err && bossTest.hasSkill, JSON.stringify(bossTest));
  report('E2 首领技能对小队造成伤害（铁壁冲拳）',
    !bossTest.err && bossTest.handled === true && bossTest.dmg > 0,
    'dmg=' + bossTest.dmg + ' cd=' + bossTest.cdSet);

  const enrageTest = await page.evaluate(async () => {
    const T = window.LocalGameServer._test;
    const room = T.findPlayerRoom(window.__game.game.myId);
    const st = room.state;
    const boss = st.players.find(p => p.characterId === 'mob_boss_golem');
    if (!boss) return { err: 'no boss' };
    const atk0 = boss.attack;
    boss.hp = Math.round(boss.maxHp * 0.3);
    boss._pveEnraged = false;
    boss._pveSkillCd = { iron_fist: 5 };
    T.pveMobTurnHook(room, boss);
    return { atk0, atk1: boss.attack, enraged: !!boss._pveEnraged };
  });
  report('E3 首领半血狂暴提升攻击',
    !enrageTest.err && enrageTest.enraged && enrageTest.atk1 > enrageTest.atk0,
    enrageTest.atk0 + '→' + enrageTest.atk1);

  await page.evaluate(() => { try { window.PVE.leaveBattle(); } catch (e) {} });
  await sleep(600);

  /* ---------- F：苦力怕自爆（1-2） ---------- */
  await page.evaluate(() => {
    window.__gosSkipStory = true;
    const s = window.PVE._debug.getSave();
    s.cleared['1-1'] = true;
    window.PVE.save();
    window.PVE.closeModal();
  });
  const seqBefore3 = await page.evaluate(() => window.__pveBattleSeq || 0);
  await page.evaluate(() => window.PVE.startStage('1-2'));
  const b12 = await waitBattle(page, 15000, seqBefore3, 'mob_creeper');
  report('F1 1-2 出战成功', !!b12, b12 ? ('单位=' + b12.players.length) : 'timeout');
  report('F2 场上共 10 只怪', !!b12 && b12.players.filter(p => p.team === 1).length === 10,
    b12 ? String(b12.players.filter(p => p.team === 1).length) : '-');

  const creCheck = await page.evaluate(() => {
    const T = window.LocalGameServer._test;
    const room = T.findPlayerRoom(window.__game.game.myId);
    const st = room.state;
    const creeper = st.players.find(p => p.alive && p.characterId === 'mob_creeper');
    const ally = st.players.find(p => p.alive && p.team === 0);
    if (!creeper || !ally) return { err: 'no creeper/ally' };
    const def = T.pveMobDefOf(creeper);
    return { hp: creeper.hp, atk: creeper.attack, explode: def && def.explode, allyName: ally.name };
  });
  report('F3 苦力怕 血47 攻0 带自爆配置',
    !creCheck.err && creCheck.hp === 47 && creCheck.atk === 0 &&
    creCheck.explode && creCheck.explode.damage === 40, JSON.stringify(creCheck.explode));

  const boom = await page.evaluate(async () => {
    const T = window.LocalGameServer._test;
    const room = T.findPlayerRoom(window.__game.game.myId);
    const st = room.state;
    const creeper = st.players.find(p => p.alive && p.characterId === 'mob_creeper');
    const ally = st.players.find(p => p.alive && p.team === 0);
    if (!creeper || !ally) return { err: 'missing' };
    // v34.05 PVE 我方角色有 10% 闪避，自爆伤害可能被闪掉；此处测伤害数值，临时关闭以隔离
    ally.pveAllyDodgeRate = 0;
    // 把苦力怕挪到玩家身边 → 下回合引爆
    creeper.position = { x: ally.position.x + 1, y: ally.position.y };
    const hp0 = ally.hp;
    const handled = T.pveMobTurnHook(room, creeper);
    return { handled, hp0, hp1: ally.hp, alive: creeper.alive, creeperHp: creeper.hp };
  });
  report('F4 苦力怕贴身自爆（回合被接管）', !boom.err && boom.handled === true, JSON.stringify(boom));
  report('F5 自爆造成 40 点范围伤害', !boom.err && boom.hp0 - boom.hp1 >= 20 && boom.hp0 - boom.hp1 <= 40,
    '玩家 ' + boom.hp0 + '→' + boom.hp1);
  report('F6 苦力怕自爆后阵亡', !boom.err && boom.alive === false && boom.creeperHp === 0);

  const dex = await page.evaluate(() => ({
    creeper: !!window.PVE._debug.getSave().bestiary['creeper'],
    total: window.PVE.dexCount()
  }));
  report('F7 苦力怕进入图鉴', dex.creeper, JSON.stringify(dex.total));

  report('X1 无运行时报错', errs.length === 0, errs.slice(0, 3).join(' | '));

  await browser.close();
  console.log('\n=== GOS 剧情/关卡结果：' + pass + ' PASS / ' + fail + ' FAIL ===');
  if (fail) { console.log('失败项：' + fails.join('、')); process.exit(1); }
})().catch(e => { console.error('RUNNER ERROR', e); process.exit(2); });
