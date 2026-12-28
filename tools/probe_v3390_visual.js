// v33.95 视觉验证：截图确认 BOSS 血条不遮挡地图 + 6 族漫画特效渲染
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright-core');
const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, '_shots');
const BASE = process.env.TEST_BASE || 'http://127.0.0.1:8899';

(async () => {
  if (!fs.existsSync(OUT)) fs.mkdirSync(OUT, { recursive: true });
  const candidates = [
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe'
  ];
  const chromePath = candidates.find(p => fs.existsSync(p));
  const browser = await chromium.launch({ headless: true, executablePath: chromePath });
  const page = await browser.newPage({ viewport: { width: 900, height: 520 } });
  await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1400);
  await page.evaluate(() => { document.body.click(); const sp = document.querySelector('.splash-overlay'); if (sp) sp.style.display='none'; });
  await page.waitForTimeout(300);

  // 构造一个可见的棋盘 + 棋子容器，用于观察特效与血条叠放
  await page.evaluate(() => {
    const gs = document.getElementById('game-screen');
    gs.classList.add('active');
    // 简易棋盘背景网格
    let board = document.getElementById('game-board');
    if (!board) return;
    board.style.width = '520px'; board.style.height = '400px';
    board.style.background = 'repeating-linear-gradient(0deg,#2a3a2a 0 40px,#223022 40px 80px),repeating-linear-gradient(90deg,#2a3a2a 0 40px,#223022 40px 80px)';
    board.style.opacity = '.55';
    const layer = document.getElementById('effects-layer');
    if (layer) { layer.style.width='520px'; layer.style.height='400px'; layer.style.left='0'; layer.style.top='0'; }
  });

  // 触发多路漫画特效（6 族）：直接注入 CSS 节点做纯视觉验证（不依赖真实棋子坐标）
  await page.evaluate(() => {
    // 隐藏其它活动屏，避免遮挡特效
    document.querySelectorAll('.screen.active').forEach(s => { if (s.id !== 'game-screen') s.style.display = 'none'; });
    const gs = document.getElementById('game-screen');
    if (gs) { gs.style.zIndex = '9999'; gs.style.background = '#0b0b16'; }
    const layer = document.getElementById('effects-layer');
    if (layer) { layer.style.zIndex = '9999'; layer.style.display = 'block'; layer.style.opacity = '1'; }
    const defs = [
      { fam:'slash', vc:'#ff4d6d', vg:'rgba(255,70,100,.9)' },
      { fam:'flame', vc:'#ff9a3c', vg:'rgba(255,140,50,.9)' },
      { fam:'frost', vc:'#a8ecff', vg:'rgba(130,225,255,.9)' },
      { fam:'void',  vc:'#b46bff', vg:'rgba(150,90,255,.9)' },
      { fam:'holy',  vc:'#ffd257', vg:'rgba(255,215,90,.9)' },
      { fam:'arcane',vc:'#5cff9d', vg:'rgba(80,255,150,.9)' }
    ];
    defs.forEach((d, i) => {
      const cx = 120 + (i % 3) * 220;
      const cy = 190 + Math.floor(i / 3) * 220;
      const mk = (cls) => {
        const el = document.createElement('div');
        el.className = cls + ' mf-' + d.fam + ' is-ult';
        el.style.left = cx + 'px'; el.style.top = cy + 'px';
        el.style.setProperty('--vc', d.vc); el.style.setProperty('--vg', d.vg);
        el.style.setProperty('--mrot', (i*17-40) + 'deg');
        el.style.setProperty('--fxm', '1');
        // 定格在动画峰值便于截图观察
        el.style.animationDelay = '-0.18s';
        el.style.animationPlayState = 'paused';
        layer.appendChild(el);
      };
      mk('vfx-manga-lines'); mk('vfx-manga-star'); mk('vfx-manga-ring');
    });
  });
  await page.waitForTimeout(140);
  await page.screenshot({ path: path.join(OUT, 'v3390_manga_fx.png') });

  // 渲染 BOSS 血条（锈铁守望者）并截图，验证顶部紧凑不遮地图
  await page.evaluate(() => {
    const players = [{ id:'b1', alive:true, team:1, characterId:'mob_boss_golem', name:'锈铁守望者', hp:8200, maxHp:10000, characterIcon:'🤖' }];
    window.PVE.syncBossBar(players);
  });
  await page.waitForTimeout(120);
  await page.screenshot({ path: path.join(OUT, 'v3390_boss_bar.png') });

  console.log('screenshots:', 'v3390_manga_fx.png', 'v3390_boss_bar.png');
  await browser.close();
})();
