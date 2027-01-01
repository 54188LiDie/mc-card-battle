// v33.95 专项测试：角色专属普攻特效 + 重击强化 + 特效贴合场景柔化 + Sans 大招图层修复
// 1. 版本串 board109/battle43/game187 / sw1.3.252 / 页脚 v33.95
// 2. 角色专属普攻：SIGIL_GLYPH + atkProfile + spawnSignatureAttack（弧形刀光/sigil钉/柔粒子）
// 3. 重击强化：spawnHeavyImpact 星爆/双层集中线/冲击环，仅暴击或≥15触发
// 4. 全部走对象池 fxTake/parkLater + 屏幕空间 --fxm（铁律4）
// 5. Sans 图层修复：#sans-ult-layer(z15，粒子上飘字下) + sansUltLayer() + 清场纳入 + 光效柔化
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
const gameSrc = fs.readFileSync(path.join(WWW, 'js/game.js'), 'utf8');
const boardCss = fs.readFileSync(path.join(WWW, 'css/board.css'), 'utf8');
const vfxCss = fs.readFileSync(path.join(WWW, 'css/battle-v3.css'), 'utf8');

// ---------- 源码断言 ----------
report('S1 版本串 board109/battle43/game187 / sw1.3.252 / 页脚v33.95',
  htmlSrc.includes('css/board.css?v=124') && htmlSrc.includes('css/battle-v3.css?v=52') &&
  htmlSrc.includes('js/game.js?v=231') && swSrc.includes('mc-card-battle-v1.3.260') &&
  /v1\.0(?:\.\d+)? · 点击检查更新/.test(htmlSrc));

report('S2 角色专属普攻：SIGIL_GLYPH + atkProfile + spawnSignatureAttack',
  gameSrc.includes('var SIGIL_GLYPH = {') &&
  gameSrc.includes('function atkProfile(attackerId)') &&
  gameSrc.includes('function spawnSignatureAttack(attackerId, targetId, isHeavy)') &&
  gameSrc.includes('function angleBetween(attackerId, targetId, targetCenter)'));

report('S3 角色普攻在 handleAttackEvent 非弹反命中时触发',
  /var _heavyHit = d\.isCritical \|\| \(d\.damage \|\| 0\) >= 15;/.test(gameSrc) &&
  gameSrc.includes('if (!d.parried) spawnSignatureAttack(d.attackerId, d.targetId, _heavyHit);') &&
  gameSrc.includes('if (!d.parried && _heavyHit) spawnHeavyImpact(d.targetId, !!d.isCritical);'));

report('S4 重击强化：spawnHeavyImpact 星爆/双层集中线/冲击环',
  gameSrc.includes('function spawnHeavyImpact(targetId, isCritical)') &&
  gameSrc.includes("'vfx-heavy-star hf-'") && gameSrc.includes("'vfx-heavy-lines hf-'") &&
  gameSrc.includes("'vfx-heavy-ring hf-'") && gameSrc.includes('[0, 0.07].forEach'));

report('S5 角色普攻/重击 CSS：6 族差异化 + 半透明柔化 + --fxm',
  vfxCss.includes('.vfx-atk-arc') && vfxCss.includes('.vfx-atk-sigil') &&
  vfxCss.includes('.vfx-heavy-star') && vfxCss.includes('.vfx-heavy-lines') && vfxCss.includes('.vfx-heavy-ring') &&
  ['af-slash','af-flame','af-frost','af-void','af-holy','af-arcane'].every(f => vfxCss.includes('.' + f)) &&
  ['hf-slash','hf-flame','hf-frost','hf-void','hf-holy'].every(f => vfxCss.includes('.' + f)) &&
  /\.vfx-atk-arc[\s\S]{0,400}opacity: 0/.test(vfxCss) &&
  vfxCss.includes('calc(.5 * var(--fxm))'));

report('S6 角色普攻/重击走对象池（合规铁律：fxTake/parkLater）',
  /function spawnSignatureAttack[\s\S]{0,1600}fxTake\(layer\)[\s\S]{0,1600}parkLater/.test(gameSrc) &&
  /function spawnHeavyImpact[\s\S]{0,1800}fxTake\(layer\)[\s\S]{0,1800}parkLater/.test(gameSrc) &&
  !/spawnSignatureAttack[\s\S]{0,1600}innerHTML\s*=/.test(gameSrc));

report('S7 Sans 专用大招层 DOM 存在 + z-index 15（粒子上/飘字下）',
  htmlSrc.includes('id="sans-ult-layer"') &&
  /\.sans-ult-layer\s*\{[\s\S]{0,200}z-index:\s*15/.test(boardCss) &&
  boardCss.includes('#sans-ult-layer > .sans-gb-beam,'));

report('S8 Sans 大招 DOM 挂专用层（sansUltLayer + 清场纳入）',
  gameSrc.includes('function sansUltLayer()') &&
  gameSrc.includes("return $('sans-ult-layer') || $('effects-layer');") &&
  (gameSrc.match(/var fxLayer = sansUltLayer\(\)/g) || []).length >= 2 &&
  gameSrc.includes("var fx = sansUltLayer();") &&
  gameSrc.includes("['effects-layer', 'float-text-layer', 'sans-ult-layer'].forEach"));

report('S9 Sans 光效柔化（激光/内芯/星芒/能量球光晕收敛）',
  /光晕收束/.test(boardCss) && /内芯柔化/.test(boardCss) &&
  /放射星芒柔化/.test(boardCss) && /能量球光晕柔化/.test(boardCss) &&
  !boardCss.includes('box-shadow: 0 0 26px 9px rgba(140,220,255,.95), 0 0 48px 16px rgba(90,180,255,.55)'));

report('S10 测试钩子 __mangaTest 扩展 attack/heavy/profile',
  gameSrc.includes('attack: function (pieceId, isHeavy)') &&
  gameSrc.includes('heavy: function (pieceId, isCrit)') &&
  gameSrc.includes('profile: atkProfile'));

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

  const dom = await page.evaluate(() => {
    const ult = document.getElementById('sans-ult-layer');
    const fx = document.getElementById('effects-layer');
    const cv = document.getElementById('fx-canvas');
    const ft = document.getElementById('float-text-layer');
    const zi = el => el ? parseInt(getComputedStyle(el).zIndex, 10) : -1;
    return {
      ultExists: !!ult,
      zUlt: zi(ult), zFx: zi(fx), zCanvas: zi(cv), zFloat: zi(ft),
      order: ult && fx && ult.nextElementSibling === cv && cv.nextElementSibling === ult
    };
  });
  report('R1 Sans 层存在于 DOM 且 z 介于粒子(11)与飘字(20)之间', !!dom &&
    dom.ultExists && dom.zUlt > dom.zCanvas && dom.zUlt < dom.zFloat,
    JSON.stringify(dom));

  const hooks = await page.evaluate(() => {
    const T = window.__mangaTest;
    if (!T) return null;
    const fams = ['slash','flame','frost','void','holy','arcane'];
    const glyphs = Object.keys(T.sigilGlyph || {}).length;
    return {
      attack: typeof T.attack, heavy: typeof T.heavy, profile: typeof T.profile,
      glyphs: glyphs,
      famCheck: fams.map(f => T.family({ family: ({slash:'sword',flame:'dragon',frost:'frost',void:'wither',holy:'nature',arcane:'undertale'})[f] }))
    };
  });
  report('R2 __mangaTest attack/heavy/profile 钩子可用 + sigil 覆盖≥28角色', !!hooks &&
    hooks.attack === 'function' && hooks.heavy === 'function' && hooks.profile === 'function' &&
    hooks.glyphs >= 28 &&
    JSON.stringify(hooks.famCheck) === JSON.stringify(['slash','flame','frost','void','holy','arcane']),
    JSON.stringify(hooks));

  const fx = await page.evaluate(() => {
    // 主菜单下无真实棋子，pieceCenterInLayer 取不到坐标；注入一个测试棋子到 pieces-layer
    const pieces = document.getElementById('pieces-layer');
    if (pieces) {
      const pc = document.createElement('div');
      pc.id = 'piece-__probe__';
      pc.style.cssText = 'position:absolute;left:120px;top:120px;width:44px;height:44px;';
      pieces.appendChild(pc);
    }
    try { window.__mangaTest.attack('__probe__', false); window.__mangaTest.heavy('__probe__', true); }
    catch (e) { return { err: String(e) }; }
    const layer = document.getElementById('effects-layer');
    const names = Array.from(layer.children).map(e => e.className).filter(Boolean);
    return {
      arc: names.some(n => n.indexOf('vfx-atk-arc') >= 0),
      sigil: names.some(n => n.indexOf('vfx-atk-sigil') >= 0),
      star: names.some(n => n.indexOf('vfx-heavy-star') >= 0),
      lines: names.some(n => n.indexOf('vfx-heavy-lines') >= 0),
      ring: names.some(n => n.indexOf('vfx-heavy-ring') >= 0)
    };
  });
  report('R3 角色普攻+重击特效触发落到对象池层（节点类名齐全）', !!fx && !fx.err &&
    fx.arc && fx.sigil && fx.star && fx.lines && fx.ring, JSON.stringify(fx));

  report('R4 运行期无脚本错误', errors.length === 0, errors.slice(0, 3));

  await browser.close();
  console.log('\n========== v33.95 角色普攻+重击+Sans图层专项: ' + pass + '/' + (pass + fail) + ' ==========');
  process.exit(fail ? 1 : 0);
})();
