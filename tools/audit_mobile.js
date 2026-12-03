/**
 * 手机端操作/布局审计（v32.71）
 * 真实触屏上下文遍历主要界面，检查：
 *   A. 控制台错误 / 未捕获异常
 *   B. 横向溢出（元素跑出视口 / 被裁切）
 *   C. 触控目标过小（< 30px 高或宽）
 *   D. 战斗界面专项（顶栏/手牌/操作按钮是否可达、是否互相遮挡）
 * 输出 _mobile_audit.json + _shots/mobile/*.png
 */
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const ROOT = path.join(__dirname, '..');
let playwright;
try { playwright = require('playwright-core'); } catch (e) { playwright = require(path.join(ROOT, 'node_modules/playwright-core')); }
const CHROME = [process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe'].find(p => fs.existsSync(p));
const BASE = process.env.TEST_BASE || 'http://127.0.0.1:8899';
const SHOTS = path.join(ROOT, '_shots', 'mobile');
fs.mkdirSync(SHOTS, { recursive: true });

const VIEWPORTS = [
  { name: 'portrait-360x640', width: 360, height: 640, battle: true },
  { name: 'portrait-412x915', width: 412, height: 915, battle: true },
  { name: 'landscape-640x360', width: 640, height: 360, battle: true },
  { name: 'landscape-860x420', width: 860, height: 420, battle: true },
];

const CHECK = `(() => {
  const W = window.innerWidth, H = window.innerHeight;
  const active = [...document.querySelectorAll('.screen')].filter(s => {
    const cs = getComputedStyle(s); const r = s.getBoundingClientRect();
    return cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0;
  });
  const visible = el => {
    if (!el) return false;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };
  const label = el => ((el.id ? '#' + el.id : el.tagName.toLowerCase()) +
    (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\\s+/).slice(0, 2).join('.') : '') +
    ' "' + (el.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 14) + '"');
  const overflow = [], small = [];
  const roots = active.length ? active : [document.body];
  roots.forEach(root => {
    root.querySelectorAll('*').forEach(el => {
      if (!visible(el)) return;
      const r = el.getBoundingClientRect();
      if (r.height < 2) return;
      if (r.right > W + 1.5 || r.left < -1.5) {
        overflow.push({ el: label(el), left: Math.round(r.left), right: Math.round(r.right), W });
      }
    });
  });
  document.querySelectorAll('button, [onclick], .action-card, .pve-tab, .screen-back, .skill-btn, .card, .pve-stage').forEach(el => {
    if (!visible(el)) return;
    const r = el.getBoundingClientRect();
    if (r.bottom < 0 || r.top > H) return;
    if (r.height < 30 || r.width < 30) small.push({ el: label(el), w: Math.round(r.width), h: Math.round(r.height) });
  });
  const clipped = [...document.querySelectorAll('.screen')].filter(s => {
    const cs = getComputedStyle(s);
    return visible(s) && cs.overflowY === 'hidden' && s.scrollHeight > s.clientHeight + 4;
  }).map(s => ({ el: s.id, scrollH: s.scrollHeight, client: s.clientHeight }));
  return {
    screens: active.map(s => s.id), W, H,
    overflow: overflow.slice(0, 10), small: small.slice(0, 12),
    clipped,
    docOverflow: document.documentElement.scrollWidth > W + 1 ? { scrollW: document.documentElement.scrollWidth, W } : null
  };
})()`;

(async () => {
  let srv = null, browser = null;
  const out = { viewports: [], consoleErrors: [] };
  try {
    srv = spawn(process.execPath, [path.join(ROOT, 'tools', 'static-8899.js')], { cwd: ROOT, stdio: 'ignore' });
    await new Promise(r => setTimeout(r, 800));
    browser = await playwright.chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
    for (const vp of VIEWPORTS) {
      const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
      const page = await ctx.newPage();
      const vpOut = { name: vp.name, steps: [] };
      page.on('pageerror', e => out.consoleErrors.push(vp.name + ' | pageerror: ' + String(e)));
      page.on('console', m => { if (m.type() === 'error' && !/WebSocket|\[WS\]/.test(m.text())) out.consoleErrors.push(vp.name + ' | ' + m.text().slice(0, 200)); });
      await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => {
        const s = document.getElementById('splash-overlay');
        return !s || s.classList.contains('force-hidden') || getComputedStyle(s).display === 'none';
      }, { timeout: 12000 }).catch(() => {});
      await page.waitForTimeout(400);

      const step = async (name, fn) => {
        try { if (fn) await page.evaluate(fn); } catch (e) { vpOut.steps.push({ name, error: String(e).slice(0, 140) }); return; }
        await page.waitForTimeout(350);
        const r = await page.evaluate(CHECK);
        vpOut.steps.push(Object.assign({ name }, r));
        if ((r.overflow && r.overflow.length) || (r.small && r.small.length) || (r.clipped && r.clipped.length)) {
          await page.screenshot({ path: path.join(SHOTS, vp.name + '-' + name + '.png') }).catch(() => {});
        }
      };

      await step('main-menu');
      await step('playmode-select', () => showPlayModeSelect());
      await step('gos-stage', () => PVE.enter());
      await step('gos-team', () => PVE.tab('team'));
      await step('gos-char', () => PVE.tab('char'));
      await step('gos-dex', () => PVE.tab('dex'));
      await step('gos-gacha', () => PVE.tab('gacha'));
      await step('shop', () => { showScreen('main-menu'); showShop(); });
      await step('skin-shop', () => { showScreen('main-menu'); showSkinShop(); });
      await step('rules', () => { showScreen('main-menu'); showRules(); });
      await step('mode-select', () => { showScreen('main-menu'); showModeSelect(); });
      await step('char-select', () => {
        showScreen('main-menu'); showModeSelect();
        const c = document.querySelector('.select-card[data-mode="1v1"]'); if (c) c.click();
        if (typeof confirmMode === 'function') confirmMode();
      });

      // 战斗界面
      if (vp.battle) {
        try { await page.evaluate(() => {
          const S = window.__game;
          S.ws.send(JSON.stringify({ type: 'create_ai_game', data: { mode: '1v1', character: 'ender_dragon' } }));
        }); } catch (e) { vpOut.steps.push({ name: 'battle-start', error: String(e).slice(0, 120) }); }
        await page.waitForTimeout(2200);
        await page.evaluate(() => { const s = document.getElementById('splash-overlay'); if (s) s.style.display = 'none'; });
        await page.waitForTimeout(300);
        const r = await page.evaluate(CHECK);
        const extra = await page.evaluate(() => {
          const pick = sel => { const el = document.querySelector(sel); if (!el) return null; const b = el.getBoundingClientRect(); const cs = getComputedStyle(el); return { w: Math.round(b.width), h: Math.round(b.height), top: Math.round(b.top), left: Math.round(b.left), display: cs.display }; };
          return {
            top: pick('.battle-top'), bottom: pick('.battle-bottom'),
            hand: pick('#hand-container') || pick('.hand'), board: pick('#board-container'),
            btnMove: pick('#btn-move'), btnEnd: pick('#end-turn-btn'), selfSlot: pick('#self-slot')
          };
        });
        vpOut.steps.push(Object.assign({ name: 'battle' }, r, { battle: extra }));
        await page.screenshot({ path: path.join(SHOTS, vp.name + '-battle.png') }).catch(() => {});
      }
      await ctx.close();
      out.viewports.push(vpOut);
      console.log('done ' + vp.name);
    }
  } catch (e) {
    out.fatal = String((e && e.stack) || e);
    console.log('FATAL ' + out.fatal);
  } finally {
    if (browser) await browser.close().catch(() => {});
    if (srv) srv.kill();
  }
  fs.writeFileSync(path.join(ROOT, '_mobile_audit.json'), JSON.stringify(out, null, 1));

  console.log('\n===== 摘要 =====');
  out.viewports.forEach(vp => {
    vp.steps.forEach(s => {
      const flags = [];
      if (s.error) flags.push('ERR ' + s.error);
      if (s.docOverflow) flags.push('docScrollW=' + s.docOverflow.scrollW + '>' + s.docOverflow.W);
      if (s.overflow && s.overflow.length) flags.push('溢出×' + s.overflow.length + ' ' + s.overflow.slice(0, 3).map(o => o.el + '(' + o.left + '~' + o.right + ')').join(' , '));
      if (s.small && s.small.length) flags.push('小目标×' + s.small.length + ' ' + s.small.slice(0, 3).map(o => o.el + '(' + o.w + 'x' + o.h + ')').join(' , '));
      if (s.clipped && s.clipped.length) flags.push('纵向裁切 ' + JSON.stringify(s.clipped));
      if (flags.length) console.log(vp.name + ' / ' + s.name + ' -> ' + flags.join(' | '));
      if (s.battle) console.log('   battle layout ' + JSON.stringify(s.battle));
    });
  });
  console.log('consoleErrors: ' + out.consoleErrors.length);
  out.consoleErrors.slice(0, 10).forEach(e => console.log('  ' + e));
})();
