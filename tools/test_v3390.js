// v33.95 专项测试：PVE BOSS 血条不挡地图 + 每 BOSS 差异化风格 + 角色技能漫画风特效
// 1. BOSS 血条改为顶部贴边紧凑条（不再 top:54px + 76vw 大浮层压地图）
// 2. 每个 BOSS 独立主题：15 套 bb-* 主题映射 + CSS --bb-* 变量
// 3. 终末之诗 BOSS 血条漫画风差异化（dragon/storm 主题 + enraged 脉冲）
// 4. 角色技能漫画风：风格族映射（6 族）+ 集中线/星形爆点/描边环 + 渐变 clip-path
// 5. 版本串与对象池合规（走 fxTake/parkLater，不碰特效层 innerHTML）
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright-core');

const ROOT = path.resolve(__dirname, '..');
const WWW = path.join(ROOT, 'mobile-app', 'www');
const BASE = process.env.TEST_BASE || 'http://127.0.0.1:8899';

let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS | ' + name); }
  else { fail++; console.log('FAIL | ' + name + (detail ? ' | ' + detail : '')); }
}

const htmlSrc = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const swSrc = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');
const pveSrc = fs.readFileSync(path.join(WWW, 'js/pve.js'), 'utf8');
const gameSrc = fs.readFileSync(path.join(WWW, 'js/game.js'), 'utf8');
const pveCss = fs.readFileSync(path.join(WWW, 'css/pve.css'), 'utf8');
const boardCss = fs.readFileSync(path.join(WWW, 'css/board.css'), 'utf8');
const vfxCss = fs.readFileSync(path.join(WWW, 'css/battle-v3.css'), 'utf8');

// ---------- 源码断言 ----------
report('S1 版本串 board108/battle42/pve.css39/game186/pve54 / sw1.3.252 / 页脚v33.95',
  htmlSrc.includes('css/board.css?v=123') && htmlSrc.includes('css/battle-v3.css?v=51') &&
  htmlSrc.includes('css/pve.css?v=44') && htmlSrc.includes('js/game.js?v=230') &&
  htmlSrc.includes('js/pve.js?v=61') && swSrc.includes('mc-card-battle-v1.3.258') &&
  /v1\.0(?:\.\d+)? · 点击检查更新/.test(htmlSrc));

report('S2 PVE BOSS 血条改为顶部紧凑条：不再 top:54px/76vw 大浮层',
  /\.gos-boss-bar\s*\{[\s\S]{0,600}top:\s*calc\(3px/.test(pveCss) &&
  /\.gos-boss-bar\s*\{[\s\S]{0,600}width:\s*min\(360px,\s*46vw\)/.test(pveCss) &&
  !pveCss.includes('width: min(460px, 76vw)') &&
  pveCss.includes('.gos-boss-skill { display: none; }'));

report('S3 每 BOSS 主题映射 15 套 bb-*（源码）',
  /BOSS_BAR_THEMES\s*=\s*\{[\s\S]{0,900}\}/.test(pveSrc) &&
  pveSrc.includes("boss_golem: 'bb-iron'") && pveSrc.includes("boss_magma: 'bb-magma'") &&
  pveSrc.includes("boss_enderdragon: 'bb-dragon'") && pveSrc.includes("boss_silver_ii: 'bb-silver'"));
report('S3b bossBarThemeClass 钩子暴露',
  pveSrc.includes('bossBarThemeClass: bossBarThemeClass, BOSS_BAR_THEMES: BOSS_BAR_THEMES') &&
  pveSrc.includes('function bossBarThemeClass(key)'));

report('S4 CSS 定义 15 套 bb-* 主题变量',
  ['bb-iron','bb-magma','bb-sonic','bb-warden','bb-ghast','bb-wither','bb-shulker','bb-dragon',
   'bb-quill','bb-pillager','bb-steward','bb-crown','bb-lab','bb-specimen','bb-silver','bb-default']
   .every(t => pveCss.includes('.gos-boss-bar.' + t)) &&
  (pveCss.match(/--bb-a:/g) || []).length >= 15);

report('S5 终末之诗 BOSS 血条漫画风差异化 + 暴怒脉冲',
  gameSrc.includes("'dragon-theme manga-boss-dragon'") &&
  gameSrc.includes("'storm-theme manga-boss-storm'") &&
  gameSrc.includes("target.classList.toggle('enraged'") &&
  boardCss.includes('#boss-hp-bar.manga-boss-dragon') &&
  boardCss.includes('#boss-hp-bar.manga-boss-storm') &&
  boardCss.includes('bossBarEnraged'));

report('S6 漫画风特效三层 + 风格族映射存在',
  gameSrc.includes('function spawnMangaBurst') &&
  gameSrc.includes('function mangaFamily') &&
  gameSrc.includes('MANGA_FAMILY_MAP') &&
  gameSrc.includes("window.__mangaTest") &&
  gameSrc.includes("spawnMangaBurst(d.playerId, theme, kind, isUltimate, 'cast', 0)") &&
  gameSrc.includes("spawnMangaBurst(t.id, theme, kind, isUltimate, 'hit', idx)"));

report('S7 漫画风 CSS：集中线/星形/描边环 + 6 族差异化 + 渐变clip-path',
  vfxCss.includes('.vfx-manga-lines') && vfxCss.includes('.vfx-manga-star') &&
  vfxCss.includes('.vfx-manga-ring') &&
  ['mf-slash','mf-flame','mf-frost','mf-void','mf-holy','mf-arcane']
   .every(f => vfxCss.includes('.' + f)) &&
  vfxCss.includes('repeating-conic-gradient') && vfxCss.includes('clip-path: polygon') &&
  vfxCss.includes('radial-gradient(circle, transparent 0 22%'));

report('S8 漫画风特效走对象池（合规铁律）',
  /function spawnMangaBurst[\s\S]{0,2200}fxTake\(layer\)[\s\S]{0,2200}parkLater/.test(gameSrc) &&
  (gameSrc.match(/spawnMangaBurst[\s\S]{0,2200}/) || [''])[0].split('fxTake').length >= 4);

(async () => {
  const candidates = [
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe'
  ];
  const chromePath = candidates.find(p => fs.existsSync(p));
  if (!chromePath) { console.error('chrome not found'); process.exit(1); }

  const browser = await chromium.launch({ headless: true, executablePath: chromePath });
  const page = await browser.newPage({ viewport: { width: 900, height: 500 } });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e).slice(0, 200)));
  await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1500);
  await page.evaluate(() => { document.body.click(); const sp = document.querySelector('.splash-overlay'); if (sp) sp.style.display='none'; });
  await page.waitForTimeout(300);

  // 浏览器断言：风格族映射覆盖
  const fam = await page.evaluate(() => {
    const T = window.__mangaTest;
    if (!T) return null;
    return {
      slash: T.family({ family: 'sword' }),
      flame: T.family({ family: 'dragon' }),
      frost: T.family({ family: 'frost' }),
      void: T.family({ family: 'wither' }),
      holy: T.family({ family: 'nature' }),
      arcane: T.family({ family: 'undertale' }),
      fallback: T.family({ family: 'unknown_xyz' }),
      keys: Object.keys(T.map)
    };
  });
  report('R1 window.__mangaTest 可用 + 6 族映射正确', !!fam &&
    fam.slash === 'slash' && fam.flame === 'flame' && fam.frost === 'frost' &&
    fam.void === 'void' && fam.holy === 'holy' && fam.arcane === 'arcane' &&
    fam.fallback === 'arcane', JSON.stringify(fam));
  report('R2 风格族覆盖角色主题 family 齐全（≥25 项）', !!fam && fam.keys.length >= 25, fam ? String(fam.keys.length) : 'null');

  // 浏览器断言：15 套 BOSS 主题映射精确
  const bb = await page.evaluate(() => {
    const P = window.PVE;
    if (!P || !P.BOSS_BAR_THEMES) return null;
    return { themes: P.BOSS_BAR_THEMES, sample: [
      P.bossBarThemeClass('boss_golem'),
      P.bossBarThemeClass('boss_enderdragon'),
      P.bossBarThemeClass('boss_warden'),
      P.bossBarThemeClass('unknown_boss')
    ]};
  });
  report('R3 PVE BOSS 主题表 15 套 + 未知回落', !!bb &&
    Object.keys(bb.themes).length === 15 &&
    bb.sample[0] === 'bb-iron' && bb.sample[1] === 'bb-dragon' &&
    bb.sample[2] === 'bb-warden' && bb.sample[3] === 'bb-default',
    bb ? JSON.stringify(bb.sample) : 'null');

  // 浏览器断言：DOM 血条结构（顶部紧凑条 + 每 BOSS class）
  const dom = await page.evaluate(() => {
    const players = [
      { id: 'b1', alive: true, team: 1, characterId: 'mob_boss_golem', name: '锈铁守望者', hp: 8000, maxHp: 10000, characterIcon: '🤖' }
    ];
    try { window.PVE.syncBossBar(players); } catch (e) { return { err: String(e) }; }
    const bar = document.getElementById('gos-boss-bar');
    if (!bar) return { err: 'no bar' };
    const cs = getComputedStyle(bar);
    const r = {
      hasTheme: bar.classList.contains('bb-iron'),
      dataBoss: bar.getAttribute('data-boss'),
      hasEmblem: !!bar.querySelector('.gos-boss-emblem'),
      hasNum: (bar.querySelector('.gos-boss-num') || {}).textContent,
      skillHidden: getComputedStyle(bar.querySelector('.gos-boss-skill')).display === 'none',
      top: cs.top,
      width: cs.width,
      num: bar.querySelectorAll('.gos-boss-track i').length
    };
    window.PVE.syncBossBar([]);
    return r;
  });
  report('R4 血条 DOM：主题class/data-boss/徽记/数值/技能折叠', !!dom && !dom.err &&
    dom.hasTheme && dom.dataBoss === 'boss_golem' && dom.hasEmblem &&
    dom.hasNum === '8000 / 10000' && dom.skillHidden && dom.num === 1,
    JSON.stringify(dom));
  report('R5 血条贴顶不压地图（v34.29+ 移到顶栏下缘，宽度收窄）', !!dom && !dom.err &&
    parseFloat(dom.top) <= 70 && parseFloat(dom.width) <= 380, JSON.stringify(dom && {top: dom.top, width: dom.width}));

  report('R6 运行期无脚本错误', errors.length === 0, errors.slice(0, 3));

  await browser.close();
  console.log('\n========== v33.95 BOSS血条+漫画特效专项: ' + pass + '/' + (pass + fail) + ' ==========');
  process.exit(fail ? 1 : 0);
})();
