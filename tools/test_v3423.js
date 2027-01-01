/* v34.23 专项测试：特效层视角对齐 / 时间界面与血条左部嵌合 / 角色3D特效 / 左侧黑色地块修复
 * 用法: node tools/test_v3423.js（需先启动 8899 静态服务器）
 */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const WWW = path.join(ROOT, 'mobile-app', 'www');
let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name + (detail !== undefined ? ' | ' + JSON.stringify(detail) : '')); }
}

const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const gm = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const fx = fs.readFileSync(path.join(WWW, 'js', 'fx-engine.js'), 'utf8');
const r3d = fs.readFileSync(path.join(WWW, 'js', 'role3d.js'), 'utf8');
const bcss = fs.readFileSync(path.join(WWW, 'css', 'board.css'), 'utf8');
const v3css = fs.readFileSync(path.join(WWW, 'css', 'battle-v3.css'), 'utf8');
const sw = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');
const gradle = fs.readFileSync(path.join(ROOT, 'mobile-app', 'android', 'app', 'build.gradle'), 'utf8');

/* ===================== A. 静态断言 ===================== */
report('A1 版本串 bump v34.23',
  /css\/board\.css\?v=(11[5-9]|1[23][0-9])/.test(html) &&
  /css\/battle-v3\.css\?v=[4-9][0-9]/.test(html) &&
  /js\/fx-engine\.js\?v=9/.test(html) &&
  /js\/role3d\.js\?v=1/.test(html) &&
  /js\/game\.js\?v=(21[4-9]|2[23][0-9])/.test(html) &&
  /mc-card-battle-v1\.3\.2(3[789]|4[0-9])|mc-card-battle-v1\.3\.25[0-9]/.test(sw) &&
  /v34\.(2[3456789]|3[0-9]) · 点击检查更新|v1\.0(?:\.\d+)? · 点击检查更新/.test(html) &&
  /versionCode 342[3456789]|versionCode 343[0-9]|versionCode (10[0-9])/.test(gradle) && /versionName "34\.(2[3456789]|3[0-9])"|versionName "1\.0(?:\.\d+)?"/.test(gradle));

report('A2 特效层视角对齐实现',
  /function syncFxLayersToCamera\(\)/.test(gm) &&
  /function scheduleFxCameraSync\(ms\)/.test(gm) &&
  /syncFxLayersToCamera\(\);/.test(gm) &&
  /window\.syncFxLayersToCamera = syncFxLayersToCamera;/.test(gm) &&
  /scheduleFxCameraSync\(animate === false \? 0 : 560\);/.test(gm) &&
  /syncCamera: syncCamera/.test(fx) &&
  /function syncCamera\(ratio, shiftX, shiftY, ox, oy\)/.test(fx));

report('A3 时间界面与血条左部嵌合实现',
  /--dn-size: clamp\(56px, 9vh, 76px\);[\s\S]{0,120}gap: 0;/.test(v3css) &&
  /margin-right: -12px;/.test(v3css) &&
  /padding-left: calc\(var\(--dn-size\) - 12px\);/.test(v3css) &&
  /#game-screen \.battle-top-left \{ --dn-size: 68px; \}/.test(v3css));

report('A4 角色 3D 特效实现',
  /global\.Role3DFX = \{/.test(r3d) &&
  /@keyframes r3dRingSpin/.test(bcss) &&
  /@keyframes r3dCorePulse/.test(bcss) &&
  /@keyframes r3dShardFly/.test(bcss) &&
  !/rotateX\(66deg\)/.test(bcss) &&
  /window\.Role3DFX\[_kind\]/.test(gm) &&
  /window\.Role3DFX\.clear\(\)/.test(gm));

report('A5 左侧黑色无效地块修复实现',
  /_isVillageMode = !!\((State\.game\.mode === 'village' \|\| State\.game\.village)\)/.test(gm) &&
  /c\.classList\.toggle\('village-zone-atk', _isVillageMode && cx <= 1\)/.test(gm) &&
  /\.board-cell\.village-zone-atk \{[\s\S]{0,140}box-shadow: inset 0 0 0 2px rgba\(90, 140, 220, 0\.35\);\s*\}/.test(bcss));

/* ===================== B. E2E 浏览器验证 ===================== */
const playwright = require('playwright-core');
const cands = [process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe'];
const chromePath = cands.find(p => fs.existsSync(p));

(async () => {
  const browser = await playwright.chromium.launch({ headless: true, executablePath: chromePath });
  const page = await browser.newPage({ viewport: { width: 1024, height: 768 } });
  const errs = [];
  page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.goto('http://127.0.0.1:8899/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(500);
  await page.evaluate(() => document.querySelectorAll('.splash-overlay').forEach(el => el.style.display = 'none'));

  const setup = () => {
    window.showScreen('game-screen');
    const S = window.__getState();
    S.visionRevealed = {};
    const board = Array.from({ length: 10 }, (_, y) =>
      Array.from({ length: 10 }, (_, x) => ({ id: 'plain', x, y, passable: true, effect: null })));
    S.game = {
      myId: 1, mode: 'pvp', players: [
        { id: 1, name: '我方', alive: true, team: 0, hp: 60, maxHp: 60, position: { x: 1, y: 1 }, effects: [], skillCooldowns: {} }
      ],
      board, turn: 1, currentPlayerId: 1, log: [], myHand: [],
      dayNight: { id: 'morning' }, weather: null, hellDuel: null,
      actionUsed: { move: false, attack: false, card: false, charge: false }
    };
    document.getElementById('self-slot').innerHTML =
      '<div class="player-panel"><div class="player-avatar-small">🧙</div>' +
      '<div class="player-info-mini"><span class="player-name-mini">我方</span>' +
      '<div class="player-hp-bar"><span class="player-hp-text">60/60</span></div></div></div>';
    S.zoomLevel = 1; S.panX = 0; S.panY = 0;
    window.applyZoom();
    window.renderBoard();
    window.syncFxLayersToCamera();
  };
  await page.evaluate(setup);
  await page.waitForTimeout(200);

  const cam = await page.evaluate(() => {
    const S = window.__getState();
    const cell = document.querySelector('.board-cell[data-x="2"][data-y="2"]');
    const bc = document.getElementById('board-container').getBoundingClientRect();
    const cr = cell.getBoundingClientRect();
    const p0 = { x: cr.left - bc.left + cr.width / 2, y: cr.top - bc.top + cr.height / 2 };
    const probes = [];
    ['effects-layer', 'float-text-layer', 'sans-ult-layer'].forEach(id => {
      const el = document.createElement('div');
      el.className = 'fx-align-probe';
      el.style.left = p0.x + 'px';
      el.style.top = p0.y + 'px';
      document.getElementById(id).appendChild(el);
      probes.push(el);
    });
    S.zoomLevel = 1.4; S.panX = 60; S.panY = 40;
    window.applyZoom();
    const cr1 = cell.getBoundingClientRect();
    const p1 = { x: cr1.left - bc.left + cr1.width / 2, y: cr1.top - bc.top + cr1.height / 2 };
    const got = probes.map(el => ({ x: parseFloat(el.style.left), y: parseFloat(el.style.top) }));
    probes.forEach(el => el.remove());
    return { p0, p1, got, z: S.zoomLevel };
  });
  report('B1 平移+缩放后三层特效与地图格中心对齐（误差<2px）',
    cam.got.every(g => Math.abs(g.x - cam.p1.x) < 2 && Math.abs(g.y - cam.p1.y) < 2 &&
      (Math.abs(g.x - cam.p0.x) > 5 || Math.abs(g.y - cam.p0.y) > 5)), cam);

  const cam2 = await page.evaluate(() => {
    const S = window.__getState();
    const cell = document.querySelector('.board-cell[data-x="2"][data-y="2"]');
    const bc = document.getElementById('board-container').getBoundingClientRect();
    const probe = document.createElement('div');
    const cr = cell.getBoundingClientRect();
    probe.style.left = (cr.left - bc.left + cr.width / 2) + 'px';
    probe.style.top = (cr.top - bc.top + cr.height / 2) + 'px';
    document.getElementById('effects-layer').appendChild(probe);
    S.panX -= 80; S.panY += 25;
    window.applyZoom();
    const cr2 = cell.getBoundingClientRect();
    const p2 = { x: cr2.left - bc.left + cr2.width / 2, y: cr2.top - bc.top + cr2.height / 2 };
    const got = { x: parseFloat(probe.style.left), y: parseFloat(probe.style.top) };
    probe.remove();
    return { p2, got };
  });
  report('B2 连续平移时已有特效同步跟随（误差<2px）',
    Math.abs(cam2.got.x - cam2.p2.x) < 2 && Math.abs(cam2.got.y - cam2.p2.y) < 2, cam2);

  const camFx = await page.evaluate(() => {
    window.FX.burst(300, 300, 'fire', 10);
    const before = window.FX.stats().active;
    window.FX.syncCamera(1.4, 60, 40, 512, 384);
    return { before, hasSync: typeof window.FX.syncCamera === 'function' };
  });
  report('B3 Canvas 粒子引擎支持视角同步', camFx.before > 0 && camFx.hasSync, camFx);

  const clock = await page.evaluate(() => {
    const el = document.getElementById('daynight-indicator');
    const self = document.getElementById('self-slot');
    const panel = self.querySelector('.player-panel');
    const r = el.getBoundingClientRect(), s = self.getBoundingClientRect(), p = panel.getBoundingClientRect();
    return {
      r: { w: r.width, h: r.height, left: r.left, right: r.right },
      s: { left: s.left, right: s.right, h: s.height },
      panel: { left: p.left, right: p.right, h: p.height },
      overlapX: r.right - p.left,
      padLeft: parseFloat(getComputedStyle(panel).paddingLeft)
    };
  });
  report('B4 时间界面与血条左部嵌合（重叠且直径大于血条、不遮挡内容）',
    clock.overlapX > 4 && clock.overlapX < 30 &&
    clock.r.w > clock.panel.h && clock.padLeft >= clock.r.w - clock.overlapX - 2, clock);

  const r3dRes = await page.evaluate(() => {
    window.__clearAllFxTimers();
    const ok = window.Role3DFX.ultimate(1, 'fire');
    const layer = document.getElementById('effects-layer');
    const roots = layer.querySelectorAll('.r3d-root').length;
    const rings = layer.querySelectorAll('.r3d-ring').length;
    const pillars = layer.querySelectorAll('.r3d-pillar').length;
    const shards = layer.querySelectorAll('.r3d-shard').length;
    const root = layer.querySelector('.r3d-root');
    const colorA = root ? root.style.getPropertyValue('--r3d-a') : '';
    const again = window.Role3DFX.ultimate(1, 'fire');
    window.__clearAllFxTimers();
    const after = layer.querySelectorAll('.r3d-root, .r3d-ring, .r3d-pillar, .r3d-shard').length;
    return { ok, roots, rings, pillars, shards, colorA, again, after };
  });
  report('C1 角色俯视 3D 特效（光环+棱晶核+晶体+节流+跨局清场）',
    r3dRes.ok && r3dRes.roots === 1 && r3dRes.rings === 2 && r3dRes.pillars === 1 &&
    r3dRes.shards === 8 && r3dRes.colorA === '#ffae4a' && !r3dRes.again && r3dRes.after === 0, r3dRes);

  const cells = await page.evaluate(() => {
    window.__setupV3423NonVillage = function () {
      window.showScreen('game-screen');
      const S = window.__getState();
      const board = Array.from({ length: 10 }, (_, y) =>
        Array.from({ length: 10 }, (_, x) => ({ id: 'plain', x, y, passable: true, effect: null })));
      S.game = {
        myId: 1, mode: 'pvp', players: [], board, turn: 1, currentPlayerId: 1, log: [], myHand: [],
        dayNight: { id: 'morning' }, weather: null, hellDuel: null,
        actionUsed: { move: false, attack: false, card: false, charge: false }
      };
      window.renderBoard();
    };
    window.__setupV3423NonVillage();
    const c0 = document.querySelector('.board-cell[data-x="0"][data-y="4"]');
    const c1 = document.querySelector('.board-cell[data-x="1"][data-y="4"]');
    const c2 = document.querySelector('.board-cell[data-x="2"][data-y="4"]');
    const noZone = !c0.classList.contains('village-zone-atk') && !c1.classList.contains('village-zone-atk');
    const sameBg = getComputedStyle(c0).backgroundImage === getComputedStyle(c2).backgroundImage;
    window.__getState().game.mode = 'village';
    window.__getState().game.village = { buildings: [] };
    window.__getState().game.defenderSpawnX = 7;
    window.renderBoard();
    const vc0 = document.querySelector('.board-cell[data-x="0"][data-y="4"]');
    const vc7 = document.querySelector('.board-cell[data-x="7"][data-y="4"]');
    return {
      noZone, sameBg,
      villageAtk: vc0.classList.contains('village-zone-atk'),
      villageDef: vc7.classList.contains('village-zone-def'),
      villageBg: getComputedStyle(vc0).backgroundImage === getComputedStyle(c2).backgroundImage
    };
  });
  report('D1 非村庄模式左侧恢复正常地块；村庄模式仅保留内边框标识',
    cells.noZone && cells.sameBg && cells.villageAtk && cells.villageDef && cells.villageBg, cells);

  // 竖屏再验一次时间界面嵌合
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(200);
  const clockP = await page.evaluate(() => {
    const el = document.getElementById('daynight-indicator');
    const panel = document.querySelector('#self-slot .player-panel');
    const r = el.getBoundingClientRect(), p = panel.getBoundingClientRect();
    return { r: r.width, h: r.height, panelH: p.height, overlapX: r.right - p.left };
  });
  report('B5 竖屏时间界面与血条左部嵌合',
    clockP.r >= 64 && clockP.r > clockP.panelH && clockP.overlapX > 4 && clockP.overlapX < 30, clockP);

  report('E1 无前端运行时异常', errs.length === 0, errs);
  console.log(`\n结果：${pass} PASS / ${fail} FAIL`);
  await browser.close();
  process.exit(fail === 0 ? 0 : 1);
})();
