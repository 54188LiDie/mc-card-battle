/* ============================================================
   v33.10 对局预加载 + 加载动画（复用 Minecraft 经验条）
   - 主菜单空闲 / 选角 / 出战前提前分片预热：粒子引擎、音频采样、
     角色贴图、棋盘单元样式、字体
   - 进局等待期间显示分段经验条，进度来自真实预热任务
   - 对外：window.BattlePreload / window.BattleLoading
   ============================================================ */
(function (global) {
  'use strict';

  var S = { started: false, done: false, progress: 0, stage: '待机', reason: '' };
  var waiters = [];

  // 战斗高频贴图（不预载全部 56 张，避免首屏流量与解码压力）
  var CORE_IMGS = [
    'steve.png', 'alex.jpg', 'golem.jpg', 'creeper.jpg', 'zombie.jpg',
    'wither.jpg', 'ender_dragon.jpg', 'villager_king.jpg', 'ch7_entry_cg.jpg',
    'lidie2.jpg', 'lidie3.jpg', 'zuiye.jpg', 'drowned_king.jpg', 'drowned_king_wargod.jpg', 'entity303_form1.jpg',
    'boss_storm_p1.jpg', 'splash-logo.png'
  ];

  function delay(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  function notify() {
    if (!S.done) return;
    var ws = waiters.slice(); waiters = [];
    ws.forEach(function (cb) { try { cb(); } catch (e) {} });
  }

  function warm(reason) {
    if (S.started) return S;
    S.started = true; S.reason = reason || 'auto';
    var tasks = [
      { name: '初始化粒子引擎', from: 0, to: 18, run: warmFx },
      { name: '加载战斗音效', from: 18, to: 36, run: warmAudio },
      { name: '预载角色与地图贴图', from: 36, to: 78, run: warmImages },
      { name: '预热棋盘单元', from: 78, to: 92, run: warmBoard },
      { name: '校准游戏字体', from: 92, to: 100, run: warmFonts }
    ];
    var i = 0;
    function next() {
      if (i >= tasks.length) {
        S.done = true; S.progress = 100; S.stage = '战场已就绪';
        notify(); return;
      }
      var t = tasks[i++];
      S.stage = t.name;
      S.progress = t.from;
      function report(frac) {
        S.progress = Math.min(t.to - 0.5, t.from + (t.to - t.from) * Math.max(0, Math.min(1, frac)));
      }
      var out;
      try { out = t.run(report); } catch (e) { out = null; }
      Promise.resolve(out).catch(function () {}).then(function () {
        S.progress = t.to;
        setTimeout(next, 16); // 让出主线程，避免预热本身造成菜单卡顿
      });
    }
    setTimeout(next, 0);
    return S;
  }

  function warmFx() {
    try { if (global.FX && global.FX.warmup) global.FX.warmup(); } catch (e) {}
    return delay(20);
  }
  function warmAudio() {
    try { if (global.AudioSystem) { global.AudioSystem.init(); global.AudioSystem.preload(); } } catch (e) {}
    return delay(20);
  }
  function warmImages(report) {
    var list = CORE_IMGS.slice();
    // 当前队伍的角色贴图优先预载（PVE 4 人 / PVP 自选角色）
    try {
      var ids = [];
      if (global.PVE && global.PVE.teamChars) ids = (global.PVE.teamChars() || []).filter(Boolean);
      var st = global.__getState && global.__getState();
      if (st && st.selectedCharacter) ids.push(st.selectedCharacter);
      ids.forEach(function (id) {
        var img = global.PVE && global.PVE.charImgOf ? global.PVE.charImgOf(id) :
          (global.characterImgOf ? global.characterImgOf(id) : null);
        if (img && img.indexOf('images/') === 0) list.push(img.slice(7));
      });
    } catch (e) {}
    list = list.filter(function (v, i) { return !!v && list.indexOf(v) === i; });
    var n = 0;
    return Promise.all(list.map(function (src) {
      return new Promise(function (res) {
        var im = new Image();
        var done = function () { n++; report(n / list.length); res(); };
        im.onload = done; im.onerror = done;
        im.src = 'images/' + src;
      });
    }));
  }
  function warmBoard() {
    var box = document.createElement('div');
    box.style.cssText = 'position:absolute;left:-9999px;top:0;visibility:hidden;pointer-events:none;display:grid;grid-template-columns:repeat(11,40px)';
    for (var i = 0; i < 99; i++) {
      var c = document.createElement('div');
      c.className = 'board-cell plain';
      c.style.width = c.style.height = '40px';
      box.appendChild(c);
    }
    document.body.appendChild(box);
    return delay(140).then(function () { if (box.parentNode) box.parentNode.removeChild(box); });
  }
  function warmFonts() {
    if (!document.fonts || !document.fonts.ready) return Promise.resolve();
    return Promise.race([document.fonts.ready, delay(900)]);
  }

  function state() { return { started: S.started, done: S.done, progress: S.progress, stage: S.stage, reason: S.reason }; }
  function whenReady(cb) { if (S.done) { try { cb(); } catch (e) {} } else waiters.push(cb); }

  /* ---------------- 进局加载动画：分段经验条 ---------------- */
  var L = { progress: 0, target: 0, raf: 0, completing: false, showAt: 0 };
  function el(id) { return document.getElementById(id); }
  function paint() {
    var fill = el('battle-xp-fill');
    if (fill) fill.style.width = L.progress.toFixed(1) + '%';
    var num = el('battle-xp-num');
    if (num) num.textContent = String(Math.min(30, Math.floor(L.progress / 100 * 30)));
    var status = el('battle-status');
    if (status) status.textContent = S.done ? '战场已就绪，正在同步…' : S.stage;
  }
  function tick() {
    if (!el('game-loading-overlay') || el('game-loading-overlay').style.display === 'none') { L.raf = 0; return; }
    // v33.45：对局已开始（complete）后不能再被预热进度把目标拉回 86，否则加载遮罩永远不消失
    if (!S.done && !L.completing) L.target = Math.min(86, 12 + S.progress * 0.84);
    var step = L.completing ? Math.max(2.4, (L.target - L.progress) * 0.18) : Math.max(0.35, (L.target - L.progress) * 0.09);
    if (L.progress < L.target) L.progress = Math.min(L.target, L.progress + step);
    paint();
    if (L.completing && L.progress >= 99.4) {
      setTimeout(hide, 180);
      L.raf = 0; return;
    }
    L.raf = requestAnimationFrame(tick);
  }
  function show(text) {
    warm('battle');
    var overlay = el('game-loading-overlay');
    if (!overlay) return;
    overlay.style.display = 'flex';
    var txt = el('game-loading-text');
    if (txt && text) txt.textContent = text;
    L.completing = false; L.progress = 0; L.showAt = Date.now();
    L.target = S.done ? 86 : 12;
    paint();
    if (!L.raf) L.raf = requestAnimationFrame(tick);
  }
  function complete() {
    L.completing = true; L.target = 100;
    if (!L.raf) L.raf = requestAnimationFrame(tick);
  }
  function hide() {
    var overlay = el('game-loading-overlay');
    if (overlay) overlay.style.display = 'none';
    if (L.raf) { try { cancelAnimationFrame(L.raf); } catch (e) {} L.raf = 0; }
    L.progress = 0; L.target = 0; L.completing = false;
  }

  global.BattlePreload = { warm: warm, state: state, whenReady: whenReady, CORE_IMGS: CORE_IMGS };
  global.BattleLoading = { show: show, complete: complete, hide: hide, state: function () { return { progress: L.progress, target: L.target, completing: L.completing }; } };
})(window);
