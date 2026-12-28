/* v33.63 特效精致化视觉验证：注入符文阵/光柱/符号/十字节点，检查 CSS 动画实际生效 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const CHROME = process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe';
const URL = 'http://127.0.0.1:8899/index.html';

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: CHROME, args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 900, height: 700 } });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto(URL, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(800);

  // 隐藏 splash
  await page.evaluate(() => {
    const s = document.querySelector('.splash-overlay');
    if (s) s.style.display = 'none';
    const game = document.getElementById('game-screen');
    if (game) game.style.display = 'block';
    let layer = document.getElementById('effects-layer');
    if (!layer) {
      layer = document.createElement('div');
      layer.id = 'effects-layer'; layer.className = 'effects-layer';
      (document.getElementById('game-screen') || document.body).appendChild(layer);
    }
  });

  // 注入四类特效节点，取游戏主题色
  const result = await page.evaluate(() => {
    const layer = document.getElementById('effects-layer');
    const mk = (cls, text, extra) => {
      const el = document.createElement('div');
      el.className = cls;
      el.style.left = '300px'; el.style.top = '300px';
      el.style.setProperty('--vc', '#ff4d6d');
      el.style.setProperty('--vg', 'rgba(255,50,90,.85)');
      if (text) el.textContent = text;
      if (extra) Object.keys(extra).forEach(k => el.style.setProperty(k, extra[k]));
      layer.appendChild(el);
      return el;
    };
    const rune = mk('vfx-rune is-ult', '⚔');
    const pillar = mk('vfx-pillar is-ult');
    const sigil = mk('vfx-sigil-rise', '⚔', { '--sx': '20px' });
    const cross = mk('vfx-hit-cross is-ult');

    const check = (el, name, pseudo) => {
      const cs = getComputedStyle(el, pseudo || null);
      return {
        name,
        animation: cs.animationName,
        duration: cs.animationDuration,
        size: el.getBoundingClientRect().width,
        color: cs.color
      };
    };
    // cross 的动画挂在 ::before / ::after 伪元素上
    return [check(rune, 'rune'), check(pillar, 'pillar'), check(sigil, 'sigil'),
            check(cross, 'cross-h', '::before'), check(cross, 'cross-v', '::after')];
  });

  await page.waitForTimeout(300);
  await page.screenshot({ path: '/tmp/vfx_refine.png' });

  let pass = 0, fail = 0;
  result.forEach(r => {
    const ok = r.animation && r.animation !== 'none' && r.size > 0;
    console.log((ok ? 'PASS ' : 'FAIL ') + r.name + ' | ' + JSON.stringify(r));
    ok ? pass++ : fail++;
  });
  if (errors.length) { console.log('PAGE ERRORS:', errors.slice(0, 3)); fail += errors.length; }
  console.log('特效视觉专项: ' + pass + '/' + (pass + fail));
  await browser.close();
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('E2E ERROR', e); process.exit(1); });
