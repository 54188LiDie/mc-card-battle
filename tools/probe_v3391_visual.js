// v33.95 视觉验证：角色专属普攻特效（6族）+ 重击星爆 + Sans 柔化光柱，定格截图
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright-core');
const ROOT = path.resolve(__dirname, '..');
const BASE = process.env.TEST_BASE || 'http://127.0.0.1:8899';
const SHOT = path.join(ROOT, '_shots');

(async () => {
  const candidates = [
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe'
  ];
  const chromePath = candidates.find(p => fs.existsSync(p));
  if (!chromePath) { console.error('chrome not found'); process.exit(1); }
  if (!fs.existsSync(SHOT)) fs.mkdirSync(SHOT, { recursive: true });

  const browser = await chromium.launch({ headless: true, executablePath: chromePath });
  const page = await browser.newPage({ viewport: { width: 1000, height: 620 }, deviceScaleFactor: 1 });
  await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1400);
  await page.evaluate(() => { document.body.click(); const sp = document.querySelector('.splash-overlay'); if (sp) sp.style.display='none'; });

  // 直接注入定格的普攻/重击特效节点（animation-play-state:paused + 负 delay）到一张模拟棋盘背景上
  await page.evaluate(() => {
    const host = document.createElement('div');
    host.id = 'v3391-stage';
    host.style.cssText = 'position:fixed;inset:0;z-index:9999;background:' +
      'linear-gradient(135deg,#1a2a1f,#24303a 55%,#1a2230);display:block;';
    // 画简易棋盘格模拟场景
    let cells = '';
    for (let y = 0; y < 6; y++) for (let x = 0; x < 10; x++) {
      cells += '<div style="position:absolute;left:' + (60 + x*86) + 'px;top:' + (60 + y*86) +
        'px;width:84px;height:84px;background:rgba(255,255,255,' + (((x+y)%2)?0.03:0.07) +
        ');box-shadow:inset 0 0 0 1px rgba(255,255,255,.05)"></div>';
    }
    host.innerHTML = cells + '<div style="position:absolute;left:24px;top:20px;color:#cfe;font:700 16px sans-serif">' +
      'v33.95 角色专属普攻（6族）+ 重击星爆 · 贴合场景柔化预览</div>';
    document.body.appendChild(host);

    const fams = ['slash','flame','frost','void','holy','arcane'];
    const colors = ['#ffe9a8','#ff9a4a','#a8ecff','#c56bff','#ffe08a','#c8ff9d'];
    const glows = ['rgba(255,220,120,.7)','rgba(255,140,60,.7)','rgba(120,220,255,.7)','rgba(150,80,230,.7)','rgba(255,220,90,.7)','rgba(120,255,150,.7)'];
    fams.forEach((f, i) => {
      const cx = 175 + i * 133, cy = 250;
      // 刀光
      const arc = document.createElement('div');
      arc.className = 'vfx-atk-arc af-' + f;
      arc.style.cssText = 'position:absolute;left:' + cx + 'px;top:' + cy + 'px;--vc:' + colors[i] +
        ';--vg:' + glows[i] + ';--aang:20deg;--fxm:1;animation-play-state:paused;animation-delay:-0.14s;';
      host.appendChild(arc);
      // sigil
      const sig = document.createElement('div');
      sig.className = 'vfx-atk-sigil af-' + f;
      sig.textContent = ['⚔','♨','❄','✧','☀','✦'][i];
      sig.style.cssText = 'position:absolute;left:' + cx + 'px;top:' + (cy+34) + 'px;--vc:' + colors[i] +
        ';--vg:' + glows[i] + ';--fxm:1;animation-play-state:paused;animation-delay:-0.15s;';
      host.appendChild(sig);
    });
    // 重击星爆（crit）居中下方
    const cx = 500, cy = 440;
    ['vfx-heavy-lines hf-void','vfx-heavy-star hf-void is-crit','vfx-heavy-ring hf-void'].forEach((cls, i) => {
      const el = document.createElement('div');
      el.className = cls;
      el.style.cssText = 'position:absolute;left:' + cx + 'px;top:' + cy + 'px;--vc:#c56bff;' +
        ';--vg:rgba(150,80,230,.8);--fxm:1;--mrot:12deg;animation-play-state:paused;animation-delay:-0.16s;';
      host.appendChild(el);
    });
  });
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(SHOT, 'v3391_atk_heavy.png') });
  console.log('shot:', path.join(SHOT, 'v3391_atk_heavy.png'));
  await browser.close();
})();
