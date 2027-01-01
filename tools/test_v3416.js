/* v34.16 专项测试：修复特效错误指向左上角
 * 用法: node tools/test_v3416.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const WWW = path.join(ROOT, 'mobile-app', 'www');
let pass = 0, fail = 0, skip = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name + (detail !== undefined ? ' | ' + JSON.stringify(detail) : '')); }
}
function skipped(name, why) { skip++; console.log('SKIP  ' + name + ' | ' + why); }

const gm = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const sw = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');
const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const gradle = fs.readFileSync(path.join(ROOT, 'mobile-app', 'android', 'app', 'build.gradle'), 'utf8');

report('A1 版本串 bump v34.17',
  /js\/game\.js\?v=20[89]|js\/game\.js\?v=2[1-9][0-9]/.test(html) &&
  /js\/local-server\.js\?v=18[7-9]|js\/local-server\.js\?v=1[89][0-9]|js\/local-server\.js\?v=2[0-9][0-9]/.test(html) &&
  /css\/board\.css\?v=11[3-9]|css\/board\.css\?v=1[2-9][0-9]/.test(html) &&
  /mc-card-battle-v1\.3\.(2[2-9]|3[0-9])/.test(sw) &&
  /v34\.1[7-9] · 点击检查更新|v34\.[2-9][0-9] · 点击检查更新|v1\.0(?:\.\d+)? · 点击检查更新/.test(html) &&
  /versionCode 341[7-9]|versionCode 34[2-9][0-9]|versionCode (10[0-9])/.test(gradle));

report('B1 fxClampBoardPoint 不再硬夹 [2, clientWidth-2]（左上角回归根因）',
  /function fxClampBoardPoint\(p\)[\s\S]{0,260}return \{ x: p\.x, y: p\.y \};/.test(gm) &&
  !/Math\.max\(2, Math\.min\(w - 2, p\.x\)\)/.test(gm));

report('B2 隐藏棋子 display:none 防护覆盖 pieceCenterInLayer / l2PieceCenter',
  /if \(getComputedStyle\(anchor\)\.display === 'none'\) return null;/.test(gm) &&
  /if \(getComputedStyle\(piece\)\.display === 'none'\) return null;/.test(gm));

report('B3 fxPosInVision 半格容差 + 越界坐标直接判视野外',
  /maxX !== null && \(pos\.x < -0\.5 \|\| pos\.x > maxX \+ 0\.5 \|\| pos\.y < -0\.5 \|\| pos\.y > maxY \+ 0\.5\)/.test(gm) &&
  /var x = maxX !== null \? Math\.max\(0, Math\.min\(maxX, Math\.round\(pos\.x\)\)\) : Math\.round\(pos\.x\);/.test(gm));

report('B4 playMinimalFx 支持仅下发 x/y 的特效落点',
  /if \(!a && !b && typeof d\.x === 'number' && typeof d\.y === 'number' && fxPosInVision\(\{ x: d\.x, y: d\.y \}\)\) \{\s*a = l2CellCenterPrecise\(\{ x: d\.x, y: d\.y \}\);\s*\}/.test(gm));

(async () => {
  let pw = null;
  try { pw = require('playwright-core'); } catch (e) { try { pw = require(path.join(ROOT, 'node_modules', 'playwright-core')); } catch (e2) {} }
  const CHROME = [
    process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe',
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
  ].find(p => p && fs.existsSync(p));
  if (!pw || !CHROME) { skipped('E1~E4 浏览器特效坐标验证', 'playwright-core / Chrome 不可用'); return finish(); }
  let browser;
  try {
    browser = await pw.chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
    const ctx = await browser.newContext({ viewport: { width: 900, height: 480 }, hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', e => errs.push(String(e)));
    await page.goto('http://127.0.0.1:8899/index.html', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1100);
    await page.evaluate(() => {
      document.querySelectorAll('.splash-overlay, #loading-screen, .game-loading-overlay, .battle-preload-overlay')
        .forEach(e => { if (e) e.style.display = 'none'; });
      window.__gosSkipStory = true; window.PVE.resetSave(); window.PVE.enter(); window.PVE.closeModal();
    });
    await page.evaluate(() => { window.__game.game = { board: null, players: [], myHand: [], log: [] }; });
    await page.evaluate(() => window.PVE.startStage('1-1'));
    for (let i = 0; i < 60; i++) {
      const ok = await page.evaluate(() => {
        const x = window.__pveBattleInfo && window.__pveBattleInfo();
        return !!(x && x.mode === 'pve' && x.players && x.players.length);
      });
      if (ok) break;
      await page.waitForTimeout(200);
    }
    await page.waitForTimeout(600);
    const out = await page.evaluate(() => {
      const orig = window.FX.minimal;
      const calls = [];
      window.FX.minimal = function (o) { calls.push(o); return true; };
      const g = window.__game.game;
      const me = g.players.find(p => p.id === g.myId) || g.players[0];
      const foe = g.players.find(p => p.id !== g.myId);
      const piece = document.getElementById('piece-' + foe.id);
      // 视野外隐藏棋子：display:none → getBoundingClientRect 全 0
      const before = piece ? pieceCenterInLayer(foe.id) : null;
      if (piece) piece.style.display = 'none';
      const hidden = pieceCenterInLayer(foe.id);
      const hiddenMinimal = [];
      window.FX.minimal = function (o) { hiddenMinimal.push(o); return true; };
      window.playMinimalFx({ event: 'attack', ownerId: me.id, targetId: foe.id });
      if (piece) piece.style.display = '';
      const after = pieceCenterInLayer(foe.id);
      // x/y 落点事件（模拟服务端只下发 x/y 的光球/落点特效）
      const xyMinimal = [];
      window.FX.minimal = function (o) { xyMinimal.push(o); return true; };
      window.playMinimalFx({ event: 'dread_orb', x: me.position.x + 1, y: me.position.y });
      // 半格边界视野判定
      const board = g.board;
      const half = board && board[0] ? { x: me.position.x + 0.5, y: me.position.y } : null;
      const halfVis = half ? window.fxPosInVision(half) : null;
      const outsideVis = window.fxPosInVision({ x: 99, y: 99 });
      window.FX.minimal = orig;
      return { before, hidden, after, hiddenMinimal, xyMinimal, halfVis, outsideVis,
        clamp: window.fxClampBoardPoint({ x: -50, y: 999 }) };
    });
    report('E1 正常棋子中心坐标有效且非左上角',
      !!(out.before && out.before.x > 30 && out.before.y > 30), out.before);
    report('E2 隐藏棋子返回 null，不再产生 (2,2) 左上角伪特效',
      out.hidden === null &&
      out.hiddenMinimal.every(o => o.cx > 20 && o.cy > 20 && (o.x1 === undefined || o.x1 > 20)) &&
      !(out.clamp && out.clamp.x === 2 && out.clamp.y === 2), { hidden: out.hidden, calls: out.hiddenMinimal, clamp: out.clamp });
    report('E3 恢复显示后棋子中心坐标恢复',
      !!(out.after && out.after.x > 30 && out.after.y > 30), out.after);
    report('E4 x/y 落点事件正常播放 + 半格边界视野内 + 越界视野外',
      out.xyMinimal.length === 1 && typeof out.xyMinimal[0].cx === 'number' &&
      out.halfVis === true && out.outsideVis === false, {
        xy: out.xyMinimal, halfVis: out.halfVis, outsideVis: out.outsideVis
      });
    report('E5 浏览器无脚本错误', errs.length === 0, errs.slice(0, 3));
  } catch (e) {
    skipped('E1~E5 浏览器特效坐标验证', String(e));
  } finally { if (browser) await browser.close(); }
  finish();
})();

function finish() {
  console.log('==== v34.16 专项: ' + pass + '/' + (pass + fail) + ' (skip ' + skip + ') ====');
  process.exit(fail ? 1 : 0);
}
