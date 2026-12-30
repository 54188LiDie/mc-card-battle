/**
 * v32.91 专项测试：手机版特效/字幕缩小 + 技能/普攻/卡牌特效朝向修复
 *
 * A：手机端特效与击杀字幕过大。用 --fxm 设备倍率乘进独立 scale（与 --fxz 棋盘缩放相乘），
 *    触屏媒体查询下调到 .72，字幕单独收字号/字距/宽度；PC（pointer:fine）保持原尺寸。
 * B：普攻/技能/大招光束、刀光、AI 卡牌线此前 JS 写了 inline transform: rotate(角度)，
 *    但同名关键帧里 transform: scaleX(...) 优先级更高，整段旋转被覆盖 → 永远水平显示。
 *    统一改用 --fxang 变量写进关键帧，并在光束目标端加箭头；玩家出牌也补方向连线。
 *
 * S1~S10 静态：倍率 / 字幕 / 关键帧 / 变量 / 卡牌连线 / 版本 / 对象池
 * E1~E6    浏览器：手机与桌面倍率、字幕字号对比、真实 transform 矩阵旋转、无 JS 报错
 */
const fs = require('fs');
const path = require('path');
const http = require('http');
const ROOT = path.join(__dirname, '..');
const WWW = path.join(ROOT, 'mobile-app', 'www');

let pass = 0, fail = 0, skip = 0;
const fails = [];
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS | ' + name); }
  else { fail++; fails.push(name); console.log('FAIL | ' + name + ' | ' + JSON.stringify(detail === undefined ? null : detail)); }
}
function skipped(name, why) { skip++; console.log('SKIP | ' + name + ' | ' + why); }

const gameSrc = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const boardSrc = fs.readFileSync(path.join(WWW, 'css', 'board.css'), 'utf8');
const styleSrc = fs.readFileSync(path.join(WWW, 'css', 'style.css'), 'utf8');
const mobileSrc = fs.readFileSync(path.join(WWW, 'css', 'mobile-v2.css'), 'utf8');
const htmlSrc = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const swSrc = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');

/* ==================== 静态 ==================== */
report('S1 :root 默认 --fxm=1；触屏媒体查询降为 .72，条件与 mobile-v2.css 一致',
  /:root \{ --fxm: 1; \}/.test(boardSrc) &&
  /@media \(max-width: 768px\),[\s\S]{0,260}:root \{ --fxm: \.72; \}/.test(boardSrc) &&
  /\(min-width: 769px\) and \(any-pointer: coarse\)/.test(boardSrc) &&
  /\(min-width: 769px\) and \(any-pointer: coarse\)/.test(mobileSrc), {});

report('S2 特效尺寸 = 棋盘缩放 × 设备倍率，applyZoom 仍只下发 --fxz',
  /scale: calc\(var\(--fxz, 1\) \* var\(--fxm, 1\)\)/.test(boardSrc) &&
  !/scale: var\(--fxz, 1\);/.test(boardSrc) &&
  /bc\.style\.setProperty\('--fxz', fz\)/.test(gameSrc), {});

report('S3 手机端击杀字幕缩小，桌面端保持原字号',
  /\.kill-subtitle-title \{\s*font-size: clamp\(15px, 3\.2vh, 26px\);/.test(boardSrc) &&
  /\.kill-subtitle-detail \{[\s\S]{0,200}font-size: clamp\(10px, 1\.5vh, 13px\);/.test(boardSrc) &&
  /max-width: 68vw;/.test(boardSrc) &&
  /\.kill-subtitle-title \{\s*font-size: clamp\(26px, 5\.2vh, 48px\);/.test(boardSrc), {});

report('S4 四组方向型关键帧全部带 rotate(var(--fxang))，不再裸 scaleX 覆盖旋转',
  /:root \{ --fxang: 0deg; \}/.test(boardSrc) &&
  ['beamFlash', 'skillBeamFlash', 'ultimatePurpleBeam', 'slashAnim'].every(function (k) {
    const i = boardSrc.indexOf('@keyframes ' + k + ' {');
    if (i < 0) return false;
    const body = boardSrc.slice(i, boardSrc.indexOf('}', i) + 1);
    return /rotate\(var\(--fxang, 0deg\)\)/.test(body);
  }) &&
  !/transform: scaleX\(0\);/.test(boardSrc), {});

report('S5 game.js 方向型特效改用 --fxang，且不再写内联 rotate',
  (gameSrc.match(/setProperty\('--fxang', /g) || []).length >= 6 &&
  !/beam\.style\.transform = [`']rotate\(/.test(gameSrc) &&
  !/slash\.style\.transform = [`']rotate\(/.test(gameSrc), {});

report('S6 AI 卡牌线消除 @keyframes beamFlash 同名覆盖，朝向改由 --fxang',
  /@keyframes aiCardBeamPulse/.test(styleSrc) && !/@keyframes beamFlash/.test(styleSrc) &&
  /animation: aiCardBeamPulse/.test(styleSrc) &&
  /\.ai-card-beam \{[\s\S]{0,220}transform: rotate\(var\(--fxang, 0deg\)\)/.test(styleSrc), {});

report('S7 玩家出牌补「出牌者 → 目标」方向连线',
  /showCardUseEffect\(d\.targetId \|\| d\.playerId, card, d\.playerId\)/.test(gameSrc) &&
  /function showCardUseEffect\(targetId, card, attackerId\)/.test(gameSrc) &&
  /createAICardBeam\(attackerId, targetId, '#ffd257'\)/.test(gameSrc), {});

report('S8 光束目标端箭头 + 攻击线非对称渐变，方向可读',
  /\.attack-beam::after, \.skill-beam::after \{/.test(boardSrc) &&
  /border-left: 8px solid/.test(boardSrc) &&
  /background: linear-gradient\(90deg, rgba\(255,102,0,0\) 0%, #ff6600 30%, #ffcc66 78%, #fff4c4 100%\)/.test(boardSrc), {});

report('S9 版本号：board.css?v=118 / style.css?v=13 / js/game.js?v=225 / sw 1.3.252 / local-server?v=91',
  htmlSrc.includes('css/board.css?v=118') && htmlSrc.includes('css/style.css?v=27') &&
  htmlSrc.includes('js/game.js?v=225') && htmlSrc.includes('js/local-server.js?v=196') &&
  swSrc.includes("CACHE_NAME = 'mc-card-battle-v1.3.252'"), {});

report('S10 对象池复用时清空内联样式，--fxang 不会残留上一次角度',
  /function fxTake\(layer\)[\s\S]{0,700}el\.style\.cssText = '';/.test(gameSrc), {});

/* ==================== 浏览器 ==================== */
function reachable() {
  return new Promise(resolve => {
    const req = http.get('http://127.0.0.1:8899/index.html', r => { r.resume(); resolve(r.statusCode === 200); });
    req.on('error', () => resolve(false));
    req.setTimeout(1500, () => { req.destroy(); resolve(false); });
  });
}

async function probeCtx(browser, opts) {
  const ctx = await browser.newContext(opts);
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(String(e)));
  await page.goto('http://127.0.0.1:8899/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  const data = await page.evaluate(() => {
    const cs = getComputedStyle(document.documentElement);
    const fxm = parseFloat(cs.getPropertyValue('--fxm')) || 1;
    const eff = document.getElementById('effects-layer');
    const p = document.createElement('div');
    p.className = 'particle';
    p.style.cssText = 'position:absolute;left:10px;top:10px;';
    eff.appendChild(p);
    const scaleVal = getComputedStyle(p).scale;
    const w = p.getBoundingClientRect().width;
    p.remove();
    const title = document.querySelector('.kill-subtitle-title');
    const detail = document.querySelector('.kill-subtitle-detail');
    return {
      fxm: fxm, scaleVal: scaleVal, particleW: w,
      titleFs: title ? parseFloat(getComputedStyle(title).fontSize) : 0,
      detailFs: detail ? parseFloat(getComputedStyle(detail).fontSize) : 0
    };
  });
  return { ctx: ctx, page: page, errs: errs, data: data };
}

(async () => {
  let pw = null;
  try { pw = require('playwright-core'); }
  catch (e) { try { pw = require(path.join(ROOT, 'node_modules', 'playwright-core')); } catch (e2) { pw = null; } }
  const CHROME = [process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe',
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe'].find(p => fs.existsSync(p));
  if (!pw || !CHROME || !(await reachable())) {
    skipped('E1~E6 浏览器倍率/字幕/朝向验证', 'playwright-core / Chrome / static-8899 不可用');
  } else {
    const browser = await pw.chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
    try {
      const mob = await probeCtx(browser, { viewport: { width: 900, height: 480 }, hasTouch: true, isMobile: true });
      const pc = await probeCtx(browser, { viewport: { width: 1280, height: 800 } });

      report('E1 手机端 --fxm=.72 且特效层 scale 同步；桌面端保持 1',
        Math.abs(mob.data.fxm - 0.72) < 0.001 && Math.abs(pc.data.fxm - 1) < 0.001 &&
        parseFloat(mob.data.scaleVal) < 1 && Math.abs(parseFloat(pc.data.scaleVal) - 1) < 0.001,
        { mob: mob.data, pc: pc.data });

      report('E2 手机端字幕标题与详情字号明显小于桌面端',
        mob.data.titleFs > 0 && pc.data.titleFs > 0 &&
        mob.data.titleFs <= pc.data.titleFs * 0.6 &&
        mob.data.detailFs < pc.data.detailFs,
        { mobTitle: mob.data.titleFs, pcTitle: pc.data.titleFs,
          mobDetail: mob.data.detailFs, pcDetail: pc.data.detailFs });

      // 真实 transform 矩阵：动画 forwards 结束后应保留 rotate(--fxang) 的分量
      const rot = await mob.page.evaluate(async () => {
        function make(cls, ang, waitMs) {
          return new Promise(resolve => {
            const el = document.createElement('div');
            el.className = cls;
            el.style.cssText = 'position:absolute;left:0;top:0;width:100px;height:4px;';
            el.style.setProperty('--fxang', ang);
            document.body.appendChild(el);
            setTimeout(() => {
              const t = getComputedStyle(el).transform;
              const m = t.match(/matrix\(([^)]+)\)/);
              el.remove();
              resolve(m ? m[1].split(',').map(Number) : null);
            }, waitMs);
          });
        }
        return {
          atk90: await make('attack-beam', '90deg', 520),
          atk0: await make('attack-beam', '0deg', 520),
          skill90: await make('skill-beam damage', '90deg', 720),
          slash90: await make('sword-slash', '90deg', 460),
          slash0: await make('sword-slash', '0deg', 460),
          card90: await make('ai-card-beam', '90deg', 60)
        };
      });
      const is90 = m => !!m && Math.abs(m[0]) < 0.15 && Math.abs(m[1] - 1) < 0.15;
      const is0 = m => !!m && Math.abs(m[0] - 1) < 0.15 && Math.abs(m[1]) < 0.15;
      report('E3 普攻光束 90° 时 transform 矩阵含旋转，0° 时为水平',
        is90(rot.atk90) && is0(rot.atk0), rot);
      report('E4 技能光束 / 普攻刀光 / 卡牌连线均随 --fxang 旋转',
        is90(rot.skill90) && is90(rot.card90) &&
        // 刀光关键帧自带 scale(1.5)+rotate(20deg) 挥砍摆动，用 90° 与 0° 的
        // 矩阵符号差验证「朝向被叠加进去」而不是被关键帧覆盖
        !!rot.slash90 && !!rot.slash0 &&
        rot.slash90[0] < -0.2 && rot.slash0[0] > 0.5, rot);

      report('E5 手机视口下特效坐标仍按真实格子 rect 换算',
        !/var cx = x \* \(cellSize \+ 1\) \+ cellSize \/ 2;/.test(gameSrc) &&
        (gameSrc.match(/var _fc = fxCellCenter\(x, y\);/g) || []).length === 5, {});

      report('E6 手机端与桌面端页面均无 JS 报错',
        mob.errs.length === 0 && pc.errs.length === 0,
        mob.errs.concat(pc.errs).slice(0, 3));

      await mob.ctx.close();
      await pc.ctx.close();
    } finally { await browser.close(); }
  }
  console.log('\n===== v32.91 mobile/fx: ' + pass + ' PASS / ' + fail + ' FAIL / ' + skip + ' SKIP =====');
  if (fail) { console.log('FAILED: ' + fails.join(' | ')); process.exitCode = 1; }
})().catch(e => {
  console.log('FAIL | E 系列异常 | ' + String(e));
  console.log('\n===== v32.91 mobile/fx: ' + pass + ' PASS / ' + (fail + 1) + ' FAIL / ' + skip + ' SKIP =====');
  process.exitCode = 1;
});
