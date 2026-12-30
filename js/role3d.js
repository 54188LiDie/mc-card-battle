/* ============================================================================
 * role3d.js — v34.23 角色 3D 特效系统
 * ----------------------------------------------------------------------------
 * 在角色棋子处按俯视图构建立体光环、地面棱晶核与贴地旋转晶体碎片
 * （同心厚度阴影 + 菱形切面 + 平铺放射，无侧视竖立光柱），零图片素材、零外部库，
 * 兼容 Android WebView / Electron / PWA。
 * 坐标沿用 pieceCenterInLayer（相对 effects-layer），由 game.js 的
 * syncFxLayersToCamera 在视角平移/缩放时统一同步，始终与地图层对齐。
 * 节点走对象池 + _parkTimer，跨局由 clearAllFxTimers / fxClearPools 回收。
 * ========================================================================== */
(function (global) {
  'use strict';

  var PALETTE = {
    fire:     ['#ffae4a', '#ff4a16', '#ffe8a8'],
    ice:      ['#c8f4ff', '#4ab8ff', '#ffffff'],
    thunder:  ['#fff59a', '#ffd23e', '#fffde8'],
    nature:   ['#b6ff8a', '#32c858', '#eaffc0'],
    poison:   ['#d0ff6e', '#7bc41e', '#f0ffc0'],
    wither:   ['#d9a0ff', '#7a30c8', '#f4dcff'],
    blood:    ['#ff7676', '#c01616', '#ffd6d6'],
    gold:     ['#ffe89a', '#f5b73c', '#fffbe0'],
    physical: ['#dce8ff', '#7aa0d8', '#ffffff'],
    classic:  ['#e8f0ff', '#8fb4e8', '#ffffff']
  };
  var CAP = 48;
  var active = 0;
  var pools = Object.create(null);
  var lastAt = Object.create(null);

  function getLayer() { return document.getElementById('effects-layer'); }
  function palette(type) { return PALETTE[type] || PALETTE.classic; }

  function take(cls) {
    var arr = pools[cls];
    var el = arr && arr.length ? arr.pop() : document.createElement('div');
    el.className = cls;
    el.style.cssText = '';
    el._parkTimer = null;
    var layer = getLayer();
    if (layer) layer.appendChild(el);
    active++;
    return el;
  }
  function park(el, ms) {
    if (!el) return;
    var cls = el.className;
    if (el._parkTimer) clearTimeout(el._parkTimer);
    el._parkTimer = setTimeout(function () {
      el._parkTimer = null;
      if (el.parentNode) el.parentNode.removeChild(el);
      active = Math.max(0, active - 1);
      if (!pools[cls]) pools[cls] = [];
      if (pools[cls].length < CAP) pools[cls].push(el);
    }, ms || 900);
  }

  function emit(kind, p, type) {
    var c = palette(type);
    var big = kind === 'ultimate';
    var cast = kind === 'cast';
    var dur = big ? 1080 : (cast ? 820 : 700);
    var size = big ? 1.45 : (cast ? 1.15 : 1);
    // 所有节点直接以 effects-layer 为定位基准（pieceCenterInLayer 同坐标系），
    // 避免 preserve-3d / 独立 scale 下包含块穿透导致特效落到左上角
    var root = take('r3d-root');
    place(root, p);
    root.style.setProperty('--r3d-a', c[0]);
    root.style.setProperty('--r3d-b', c[1]);
    root.style.setProperty('--r3d-c', c[2]);
    root.style.setProperty('--r3d-s', String(size));
    park(root, dur + 40);

    // 1) 俯视立体光环（正圆 + 厚度投影，旋转扩散）
    var ring = take('r3d-ring');
    place(ring, p);
    ring.style.setProperty('--r3d-delay', '0ms');
    park(ring, dur);
    if (big || cast) {
      var ring2 = take('r3d-ring r3d-ring-outer');
      place(ring2, p);
      ring2.style.setProperty('--r3d-delay', '110ms');
      park(ring2, dur);
    }

    // 2) 俯视地面棱晶核（菱形四切面 + 厚度投影，贴地脉冲）
    var pillar = take('r3d-pillar');
    place(pillar, p);
    pillar.style.setProperty('--r3d-delay', '40ms');
    park(pillar, dur);

    // 3) 俯视贴地晶体碎片（沿地面向四周平铺抛射）
    var n = big ? 8 : (cast ? 5 : 4);
    for (var i = 0; i < n; i++) {
      var shard = take('r3d-shard');
      place(shard, p);
      shard.style.setProperty('--r3d-i', String(i));
      shard.style.setProperty('--r3d-n', String(n));
      shard.style.setProperty('--r3d-delay', (i * 28) + 'ms');
      park(shard, dur);
    }
    return true;
  }
  function place(el, p) {
    el.style.left = p.x + 'px';
    el.style.top = p.y + 'px';
  }

  function trigger(id, kind, type) {
    if (!id) return false;
    var layer = getLayer();
    if (!layer || !global.pieceCenterInLayer) return false;
    var now = Date.now();
    var key = id + '|' + kind;
    if (lastAt[key] && now - lastAt[key] < 180) return false;
    lastAt[key] = now;
    var p = global.pieceCenterInLayer(id);
    if (!p) return false;
    return emit(kind, p, type);
  }

  function clear() {
    var layer = getLayer();
    if (layer) {
      var nodes = layer.querySelectorAll('.r3d-root, .r3d-ring, .r3d-pillar, .r3d-shard');
      for (var i = 0; i < nodes.length; i++) {
        var el = nodes[i];
        if (el._parkTimer) { clearTimeout(el._parkTimer); el._parkTimer = null; }
        if (el.parentNode) el.parentNode.removeChild(el);
      }
    }
    pools = Object.create(null);
    lastAt = Object.create(null);
    active = 0;
  }

  global.Role3DFX = {
    hit: function (id, type) { return trigger(id, 'hit', type); },
    cast: function (id, type) { return trigger(id, 'cast', type); },
    ultimate: function (id, type) { return trigger(id, 'ultimate', type); },
    clear: clear,
    active: function () { return active; },
    palette: palette
  };
})(window);
