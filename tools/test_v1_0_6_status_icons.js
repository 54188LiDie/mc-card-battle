/**
 * test_v1_0_6_status_icons.js —— v1.0.6 专项测试：删除画圈 UI + 左侧手绘状态图标 + 规则页图标图鉴
 *   S1~S4 源码断言：手绘图标库、左侧名册图标、隐藏旧 UI、规则页图鉴与玩法简介
 *   E 真实浏览器断言（需先启 node tools/static-8899.js）
 * 运行：node tools/test_v1_0_6_status_icons.js
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const W = p => fs.readFileSync(path.join(ROOT, 'mobile-app', 'www', p), 'utf8');
const gameJs = W('js/game.js');
const boardCss = W('css/board.css');
const battleCss = W('css/battle-v3.css');
const mobileV2Css = W('css/mobile-v2.css');
const html = W('index.html');

let pass = 0, fail = 0;
const fails = [];
function ok(cond, label) {
  if (cond) { pass++; console.log('  PASS ' + label); }
  else { fail++; fails.push(label); console.log('  FAIL ' + label); }
}

console.log('== S1 手绘状态图标库（纯笔画，无文字） ==');
ok(gameJs.includes('var STATUS_ICON_ART = {'), 'S1.1 STATUS_ICON_ART 图标库存在');
ok(gameJs.includes('var STATUS_ICON_LEGEND = ['), 'S1.2 STATUS_ICON_LEGEND 图鉴数据存在');
ok(/function handIconSvg\(key\)/.test(gameJs), 'S1.3 handIconSvg 渲染函数存在');
ok(gameJs.includes('<g class="hfi-a">') && gameJs.includes('<g class="hfi-b"'), 'S1.4 双层复描手绘笔触');
ok(!/<text[\s>]/.test(gameJs.slice(gameJs.indexOf('var STATUS_ICON_ART = {'), gameJs.indexOf('var NEGATIVE_STATUS = ['))), 'S1.5 图标 SVG 内不含 <text> 文字');
ok(/function chipIconKey\(chip\)/.test(gameJs) && /function buildHspStatusIcons\(p\)/.test(gameJs), 'S1.6 状态芯片→图标键映射与角标提取');
ok(gameJs.includes("if ((p.shield || 0) > 0) list.push({ k: 'shield'"), 'S1.7 护盾以手绘图标 + 角标呈现');

console.log('== S2 左侧名册显示手绘图标（无状态文字） ==');
ok(/function renderHpSidePanel\(\)/.test(gameJs) && gameJs.includes("'<div class=\"hsp-fx\"></div>'"), 'S2.1 名册行包含图标容器 .hsp-fx');
ok(gameJs.includes("row.innerHTML = '<div class=\"hsp-ava\">🌫️</div><div class=\"hsp-info\"><div class=\"hsp-name\">???</div><div class=\"hsp-hpline\"><div class=\"hsp-hp-fill\" style=\"width:100%\"></div></div><div class=\"hsp-text\">隐藏中</div></div>';"), 'S2.2 视野外敌人隐藏态保留');
ok(!gameJs.includes("' 🛡️' + p.shield"), 'S2.3 名册血量文本不再拼接护盾文字');
ok(/function updateHspStatusFx\(row, p\)/.test(gameJs) && /function hspIconsHtml\(list\)/.test(gameJs), 'S2.4 图标增量更新函数存在');
ok(/row\._hspFxSig = null;/.test(gameJs) && /if \(row\._hspFxSig === res\.sig\) return;/.test(gameJs), 'S2.5 图标签名缓存，仅变化时写 DOM');
ok(/var _hsp = \$\('hp-side-panel'\);\s*\n\s*if \(_hsp\) _hsp\.style\.display = \(id === 'game-screen'\) \? '' : 'none';/.test(gameJs), 'S2.6 左侧名册仅在对局界面显示');
ok(/\.hsp-fx \{/.test(boardCss) && /\.hfi \{/.test(boardCss) && /\.hfx-n \{/.test(boardCss), 'S2.7 图标与角标样式存在');

console.log('== S3 删除画圈的两处 UI ==');
ok(/#game-screen \.battle-top-left #self-slot,[\s\S]{0,120}#game-screen \.battle-left \{ display: none !important; \}/.test(battleCss), 'S3.1 顶部自机卡与左侧文字状态栏已隐藏');
ok(html.includes('id="self-slot"') && html.includes('id="players-bar"'), 'S3.2 兼容历史断言：容器节点保留（仅视觉隐藏）');

console.log('== S4 规则页图标图鉴与玩法简介 ==');
ok(html.includes('id="rules-icon-legend"'), 'S4.1 规则页含图标图鉴容器');
ok(html.includes('🖼️ 局内界面速览') && html.includes('🎨 状态图标图鉴'), 'S4.2 玩法简介新增界面速览与图鉴章节');
ok(html.includes('onclick="showStatusLegend()"'), 'S4.3 主界面新增「状态图标图鉴」直达入口');
ok(/window\.showRules = function\(\)[\s\S]{0,200}renderStatusIconLegend\(\);/.test(gameJs), 'S4.4 showRules 绘制图鉴');
ok(/window\.showStatusLegend = function\(\)/.test(gameJs) && gameJs.includes("el.scrollIntoView({ block: 'start', behavior: 'smooth' })"), 'S4.5 showStatusLegend 滚动到图鉴');
ok(/#rules-icon-legend \{[\s\S]{0,300}\.ril-grid \{/.test(mobileV2Css), 'S4.6 图鉴网格样式存在');

console.log('== E 真实浏览器验证 ==');
(async () => {
  let pw = null;
  try { pw = require('playwright-core'); } catch (e) { pw = null; }
  const CHROME = [process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe',
    'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(p => p && fs.existsSync(p));
  let reachable = false;
  try { reachable = (await fetch('http://127.0.0.1:8899/index.html')).ok; } catch (e) {}
  if (!pw || !CHROME || !reachable) {
    ok(false, 'E0 静态服务器 / playwright-core / Chrome 可用');
  } else {
    ok(true, 'E0 静态服务器 / playwright-core / Chrome 可用');
    const browser = await pw.chromium.launch({ headless: true, executablePath: CHROME });
    try {
      const ctx = await browser.newContext({ viewport: { width: 1024, height: 590 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
      const page = await ctx.newPage();
      const errs = [];
      page.on('pageerror', e => errs.push(String(e)));
      await page.goto('http://127.0.0.1:8899/index.html', { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(1200);
      await page.evaluate(() => {
        window.__gosSkipStory = true;
        window.PVE.resetSave(); window.PVE.enter(); window.PVE.closeModal();
        const s = document.querySelector('.splash-overlay'); if (s) s.style.display = 'none';
        const l = document.getElementById('loading-screen'); if (l) l.style.display = 'none';
      });
      await page.evaluate(() => { window.__game.game = { board: null, players: [], myHand: [], log: [] }; });
      await page.evaluate(() => window.PVE.startStage('1-1'));
      for (let i = 0; i < 60; i++) {
        const okBattle = await page.evaluate(() => {
          const x = window.__pveBattleInfo && window.__pveBattleInfo();
          return !!(x && x.mode === 'pve' && x.players && x.players.length);
        });
        if (okBattle) break;
        await page.waitForTimeout(200);
      }
      await page.waitForTimeout(400);
      await page.evaluate(() => {
        document.querySelectorAll('.redeem-overlay, .modal-overlay, .pve-modal').forEach(e => { e.style.display = 'none'; });
        const g = window.__game.game;
        g.players.forEach((p, i) => {
          if (i > 0) {
            p.effects = (p.effects || []).concat([
              { type: 'demon_mark', duration: 3 }, { type: 'guardian_mark', duration: 2 },
              { type: 'burn', duration: 3 }, { type: 'wither', stacks: 3, duration: 3 },
              { type: 'poison', duration: 2 }, { type: 'bleed', stacks: 2, duration: 2 }
            ]);
            p.shield = 15;
          }
        });
        if (window.__uiRenderChain) window.__uiRenderChain();
      });
      await page.waitForTimeout(250);

      const battle = await page.evaluate(() => {
        const ss = document.getElementById('self-slot');
        const bl = document.querySelector('#game-screen .battle-left');
        const hsp = document.getElementById('hp-side-panel');
        const fx = Array.from(hsp ? hsp.querySelectorAll('.hfx') : []);
        const svg = Array.from(hsp ? hsp.querySelectorAll('.hfx svg.hfi') : []);
        return {
          selfHidden: ss ? getComputedStyle(ss).display === 'none' : true,
          leftHidden: bl ? getComputedStyle(bl).display === 'none' : true,
          rows: hsp ? hsp.querySelectorAll('.hsp-row').length : 0,
          fxCount: fx.length,
          svgCount: svg.length,
          svgTextCount: svg.reduce((n, s) => n + s.querySelectorAll('text').length, 0),
          keys: fx.map(e => e.dataset.k),
          badges: fx.map(e => e.querySelector('.hfx-n') ? e.querySelector('.hfx-n').textContent : ''),
          hspText: Array.from(hsp ? hsp.querySelectorAll('.hsp-text') : []).map(e => e.textContent)
        };
      });
      ok(battle.selfHidden && battle.leftHidden, 'E1 顶部自机卡与左侧文字状态栏已隐藏');
      ok(battle.rows >= 4 && battle.fxCount >= 7 && battle.svgCount === battle.fxCount, 'E2 左侧名册显示手绘状态图标', { rows: battle.rows, fx: battle.fxCount });
      ok(battle.svgTextCount === 0 && battle.hspText.every(t => !t.includes('🛡')), 'E3 状态图标不含文字、血量文本不拼护盾文字');
      ok(battle.keys.includes('burn') && battle.keys.includes('wither') && battle.keys.includes('shield') && battle.badges.includes('15'), 'E4 状态图标键与护盾角标正确', battle.keys.slice(0, 10));

      await page.evaluate(() => window.showRules());
      await page.waitForTimeout(250);
      const rules = await page.evaluate(() => ({
        active: document.getElementById('rules-screen').classList.contains('active'),
        hspHidden: document.getElementById('hp-side-panel').style.display === 'none',
        items: document.querySelectorAll('#rules-icon-legend .ril-item').length,
        bad: document.querySelectorAll('#rules-icon-legend .ril-bad').length,
        good: document.querySelectorAll('#rules-icon-legend .ril-good').length,
        svg: document.querySelectorAll('#rules-icon-legend svg.hfi').length,
        title: document.getElementById('rules-screen').innerText.includes('🎨 状态图标图鉴')
      }));
      ok(rules.active && rules.hspHidden && rules.title, 'E5 进入规则页且左侧名册不遮挡页面');
      ok(rules.items >= 60 && rules.bad >= 20 && rules.good >= 20 && rules.svg === rules.items, 'E6 图鉴覆盖全部图标并区分负面/增益', { items: rules.items, bad: rules.bad, good: rules.good });

      await page.evaluate(() => window.showStatusLegend());
      await page.waitForTimeout(120);
      ok(await page.evaluate(() => document.getElementById('rules-screen').classList.contains('active')), 'E7 主界面「状态图标图鉴」入口直达规则页');
      ok(errs.length === 0, 'E8 无前端运行时异常', errs.slice(0, 2));
    } finally {
      await browser.close();
    }
  }
  console.log('\n==== v1.0.6 状态图标专项：' + pass + ' PASS / ' + fail + ' FAIL ====');
  fails.forEach(f => console.log('FAILED: ' + f));
  process.exit(fail === 0 ? 0 : 1);
})();
