/* ============================================================================
 * fx-engine.js — v33.00 程序化 Canvas 粒子引擎
 * ----------------------------------------------------------------------------
 * 目标：用「单一 Canvas + requestAnimationFrame + 对象池」替换旧的
 *   - 雪碧图逐帧特效（images/fx/slash_*.png / tornado_sheet.png，setInterval 逐帧重绘）
 *   - DOM 粒子（每个粒子一个 <div> + CSS 动画 + setTimeout 回收）
 * 全部粒子程序化绘制（径向渐变发光圆 / 弧线刀光 / 螺旋），零图片素材依赖，
 * 显著减少 DOM 节点与重排重绘，从根本上避免连招/多目标技能卡顿。
 *
 * 坐标：相对 #board-container 的 CSS 像素（与 getBoardRect() 一致）。
 * 暴露：window.FX
 * ========================================================================== */
(function (global) {
  'use strict';

  var canvas = null, ctx = null;
  var cssW = 0, cssH = 0, dpr = 1;
  var running = false, lastTs = 0;
  var scale = 1;                       // 受 --fxz/--fxm 影响的全局缩放
  var PARTICLE_CAP = 260;              // 同屏粒子硬上限（超出丢弃新粒子）
  var pool = [];                       // 空闲粒子对象池
  var live = [];                       // 活跃粒子
  var glowCache = Object.create(null); // 颜色 -> 预渲染发光圆 canvas

  // 各属性粒子 RGB（用于预渲染发光贴图）
  var COLORS = {
    fire: '255,124,32', ice: '120,212,255', thunder: '255,241,120',
    heal: '122,255,154', physical: '232,232,240', poison: '182,255,74',
    wither: '168,74,214', blood: '220,40,40', nature: '111,220,90',
    spark: '200,240,255', classic: '245,248,255', purple: '196,120,255',
    blue: '120,196,255', fireSlash: '255,168,64', gold: '255,214,90'
  };

  function hexRGB(rgb) { return rgb; }

  function glowSprite(rgb) {
    if (glowCache[rgb]) return glowCache[rgb];
    var c = document.createElement('canvas');
    c.width = c.height = 64;
    var g = c.getContext('2d');
    var grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.28, 'rgba(' + rgb + ',1)');
    grd.addColorStop(0.62, 'rgba(' + rgb + ',0.55)');
    grd.addColorStop(1, 'rgba(' + rgb + ',0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 64, 64);
    glowCache[rgb] = c;
    return c;
  }

  // v33.02 角色专属染色：type='char' 时返回当前施法者角色的 RGB（由 setTint 注入）
  var charTint = null;
  function setTint(rgb) { charTint = rgb || null; }
  function colorOf(type) {
    if (type === 'char') return charTint || COLORS.physical;
    return COLORS[type] || COLORS.physical;
  }

  function take() {
    return pool.length ? pool.pop() : {};
  }

  function give(p) {
    if (pool.length < PARTICLE_CAP) pool.push(p);
  }

  // v33.31 修复对象池死代码：spawn 改为「从池取对象并加入活跃列表」后返回，
  // 由调用方直接填充字段（下方 6 处 emit 不再 new 对象字面量）。take() 自此真正生效，
  // warmup 预热的 120 个对象得以复用，连招/多目标技能不再每粒子触发 GC 分配。
  // 超出上限时把取出的对象还回池并返回 null，调用方需判空。
  function spawn() {
    var p = take() || {};
    if (live.length >= PARTICLE_CAP) { give(p); return null; }
    p.age = 0;
    live.push(p);
    return p;
  }

  function rand(a, b) { return a + Math.random() * (b - a); }

  /* ---------- 尺寸 / DPR ---------- */
  function resize() {
    if (!canvas) return;
    var bc = document.getElementById('board-container');
    if (!bc) return;
    var rect = bc.getBoundingClientRect();
    cssW = rect.width; cssH = rect.height;
    dpr = Math.min(global.devicePixelRatio || 1, 1.5); // 上限 1.5，平衡清晰度与填充率
    var pw = Math.max(1, Math.round(cssW * dpr));
    var ph = Math.max(1, Math.round(cssH * dpr));
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
      canvas.style.width = cssW + 'px';
      canvas.style.height = cssH + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }

  // v33.00 尺寸自愈：boot 时棋盘可能尚未布局（canvas=1×1），每次发射前校准一次。
  // 只在尺寸变化时读写 canvas，开销极低，保证任何调用时机都能正确渲染。
  function ensureSize() {
    var bc = document.getElementById('board-container');
    if (!bc || !canvas) return;
    var w = bc.clientWidth, h = bc.clientHeight;
    if (!w || !h) return;
    if (Math.abs(w - cssW) > 1 || Math.abs(h - cssH) > 1) resize();
  }

  function boot() {
    if (canvas) return true;
    canvas = document.getElementById('fx-canvas');
    if (!canvas || !canvas.getContext) return false;
    ctx = canvas.getContext('2d');
    resize();
    // boot 时棋盘可能尚未布局完（尺寸为0），下一帧再校准一次
    global.requestAnimationFrame(function () { global.requestAnimationFrame(resize); });
    global.addEventListener('resize', resize);
    return true;
  }

  /* ---------- rAF 主循环：无活跃粒子即停，省电 ---------- */
  function loop(ts) {
    var dt = lastTs ? (ts - lastTs) / 1000 : 0.016;
    lastTs = ts;
    if (dt > 0.05) dt = 0.05;
    ctx.clearRect(0, 0, cssW, cssH);
    ctx.globalCompositeOperation = 'lighter';

    var i = 0;
    while (i < live.length) {
      var p = live[i];
      p.age += dt;
      if (p.age >= p.life) {
        live.splice(i, 1);
        give(p);
        continue;
      }
      updateParticle(p, dt);
      drawParticle(p);
      i++;
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;

    if (live.length) {
      global.requestAnimationFrame(loop);
    } else {
      running = false; lastTs = 0;
    }
  }

  function kick() {
    if (!running && live.length) {
      running = true; lastTs = 0;
      global.requestAnimationFrame(loop);
    }
  }

  function updateParticle(p, dt) {
    if (p.kind === 'spiral') {
      p.ang += p.spin * dt;
      p.rad += p.radV * dt;
      p.y += p.rise * dt;
      return;
    }
    if (p.kind === 'arc') {
      // 刀光火花：沿弧线运动
      p.ang += p.angV * dt;
      p.x = p.cx + Math.cos(p.ang) * p.rad;
      p.y = p.cy + Math.sin(p.ang) * p.rad * 0.42;
      return;
    }
    // dot / streak
    p.vy += (p.gravity || 0) * dt;
    var dragF = Math.max(0, 1 - (p.drag || 0) * dt);
    p.vx *= dragF; p.vy *= dragF;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }

  function drawParticle(p) {
    var t = p.age / p.life;                 // 0..1
    var alpha = p.alpha0 !== undefined
      ? p.alpha0 * (1 - t * t)
      : (1 - t);
    if (alpha <= 0) return;
    ctx.globalAlpha = alpha;

    if (p.kind === 'blade') {
      // 刀光主刃：多层描边模拟发光，两层弧线
      var steps = 12;
      var a0 = p.a0, a1 = p.a0 + (p.a1 - p.a0) * Math.min(1, t * 2.2);
      var lw = Math.max(1, p.width * (1 - t));
      var img = glowSprite(p.rgb);
      ctx.save();
      ctx.translate(p.cx, p.cy);
      ctx.rotate(p.rot || 0);
      ctx.globalCompositeOperation = 'lighter';
      // 用发光贴图沿线铺一列圆点形成刀弧
      for (var s = 0; s <= steps; s++) {
        var a = a0 + (a1 - a0) * (s / steps);
        var px = Math.cos(a) * p.rad;
        var py = Math.sin(a) * p.rad * 0.5;
        var sz = lw * 2.6;
        ctx.drawImage(img, px - sz / 2, py - sz / 2, sz, sz);
      }
      ctx.restore();
      return;
    }

    var sprite = glowSprite(p.rgb);
    var size = p.size * (p.shrink ? (1 - t * 0.7) : 1) * scale;
    ctx.drawImage(sprite, p.x - size / 2, p.y - size / 2, size, size);
  }

  /* ================= 对外 API ================= */

  // 放射爆发：fire/ice/heal/physical/poison/wither/blood/nature/spark...
  function burst(x, y, type, count, opts) {
    if (!boot()) return;
    ensureSize();
    opts = opts || {};
    count = Math.max(1, Math.round(count * scale));
    var rgb = colorOf(type);
    var speed = (opts.speed || 130) * scale;
    var spread = opts.spread === undefined ? Math.PI * 2 : opts.spread;
    var baseAng = opts.angle || 0;
    var gravity = opts.gravity === undefined ? (type === 'fire' ? -30 : 60) : opts.gravity;
    for (var i = 0; i < count; i++) {
      var ang = (spread >= Math.PI * 2)
        ? (Math.PI * 2 * i / count + rand(-0.25, 0.25))
        : (baseAng + rand(-spread / 2, spread / 2));
      var sp = speed * rand(0.55, 1.25);
      var p = spawn(); if (!p) continue;
      p.kind = 'dot'; p.x = x; p.y = y; p.rgb = rgb;
      p.vx = Math.cos(ang) * sp; p.vy = Math.sin(ang) * sp;
      p.gravity = gravity; p.drag = 2.2;
      p.size = rand(12, 24) * (opts.sizeMul || 1);
      p.life = rand(0.42, 0.78); p.shrink = true;
      p.alpha0 = opts.alpha === undefined ? 1 : opts.alpha;
    }
    kick();
  }

  // 斩击刀光：沿弧线铺发光点形成月牙刀刃 + 少量火花
  function slash(x, y, colorType, opts) {
    if (!boot()) return;
    ensureSize();
    opts = opts || {};
    var rgb = colorOf(colorType || 'classic');
    var rot = (opts.rotate || 0) * Math.PI / 180;
    var rad = (opts.radius || 44) * scale;
    // 主刀弧
    var bp = spawn();
    if (bp) {
      bp.kind = 'blade'; bp.cx = x; bp.cy = y; bp.rgb = rgb; bp.rot = rot;
      bp.rad = rad; bp.a0 = Math.PI * 1.08; bp.a1 = Math.PI * 1.92;
      bp.width = (opts.width || 9) * scale; bp.life = 0.34; bp.alpha0 = 1;
    }
    // 火花
    var n = Math.round(10 * scale);
    for (var i = 0; i < n; i++) {
      var a = Math.PI * 1.05 + Math.PI * 0.9 * (i / n);
      var ca = Math.cos(a), sa = Math.sin(a);
      var rx = ca * rad, ry = sa * rad * 0.5;
      var cr = Math.cos(rot), sr = Math.sin(rot);
      var p = spawn(); if (!p) continue;
      p.kind = 'dot';
      p.x = x + rx * cr - ry * sr; p.y = y + rx * sr + ry * cr;
      p.rgb = rgb; p.vx = ca * rand(60, 130) * scale; p.vy = sa * rand(40, 90) * scale;
      p.gravity = 20; p.drag = 2.5; p.size = rand(8, 16); p.life = rand(0.3, 0.52);
      p.shrink = true; p.alpha0 = 0.9;
    }
    kick();
  }

  // 龙卷：绕中心螺旋上升的粒子
  function tornado(x, y, opts) {
    if (!boot()) return;
    ensureSize();
    opts = opts || {};
    var rgb = colorOf(opts.hex || 'wither');
    var n = Math.round(22 * scale);
    for (var i = 0; i < n; i++) {
      var p = spawn(); if (!p) continue;
      p.kind = 'spiral'; p.cx = x; p.cy = y;
      p.x = x; p.y = y - rand(-10, 30) * scale;
      p.ang = rand(0, Math.PI * 2);
      p.rad = rand(6, 34) * scale;
      p.radV = rand(-14, 10) * scale;
      p.spin = rand(7, 12) * (opts.reverse ? -1 : 1);
      p.rise = rand(-90, -45) * scale;
      p.rgb = rgb; p.size = rand(12, 22); p.life = rand(0.6, 1.05);
      p.shrink = true; p.alpha0 = 0.85;
    }
    kick();
  }

  // 光束：两点之间的一串粒子
  function beam(x1, y1, x2, y2, type, opts) {
    if (!boot()) return;
    ensureSize();
    opts = opts || {};
    var rgb = colorOf(type || 'physical');
    var dx = x2 - x1, dy = y2 - y1;
    var len = Math.sqrt(dx * dx + dy * dy) || 1;
    var ux = dx / len, uy = dy / len;
    var n = Math.round(Math.min(30, Math.max(8, len / 12)) * scale);
    for (var i = 0; i < n; i++) {
      var t = i / n;
      var p = spawn(); if (!p) continue;
      p.kind = 'dot'; p.x = x1 + dx * t; p.y = y1 + dy * t; p.rgb = rgb;
      p.vx = ux * rand(10, 40) + rand(-14, 14);
      p.vy = uy * rand(10, 40) + rand(-14, 14);
      p.gravity = 0; p.drag = 3; p.size = rand(9, 16);
      p.life = rand(0.24, 0.42); p.shrink = true; p.alpha0 = 0.85;
    }
    kick();
  }

  // 冲击环：半径扩张的一圈粒子
  function ring(x, y, type, opts) {
    if (!boot()) return;
    ensureSize();
    opts = opts || {};
    var rgb = colorOf(type || 'physical');
    var n = Math.round(20 * scale);
    var sp = (opts.speed || 170) * scale;
    for (var i = 0; i < n; i++) {
      var a = Math.PI * 2 * i / n;
      var p = spawn(); if (!p) continue;
      p.kind = 'dot'; p.x = x; p.y = y; p.rgb = rgb;
      p.vx = Math.cos(a) * sp; p.vy = Math.sin(a) * sp * 0.6;
      p.gravity = 0; p.drag = 3.4; p.size = rand(12, 20);
      p.life = rand(0.38, 0.55); p.shrink = true; p.alpha0 = 0.9;
    }
    kick();
  }

  // v33.31：上限与 zoomLevel 上限(2.5)对齐，避免放大棋盘时 Canvas 粒子倍率卡在 1.6 与 CSS --fxz 脱节
  function setScale(s) { scale = Math.max(0.4, Math.min(2.5, s || 1)); }
  function clear() {
    live.length = 0;
    if (ctx) ctx.clearRect(0, 0, cssW, cssH);
    running = false; lastTs = 0;
  }
  // v33.10 预热：进局前在空闲时段提前生成全部发光贴图 + 填充对象池，
  // 避免首次 burst/slash 时才创建 canvas 与对象造成掉帧
  function warmup() {
    if (!canvas) boot();
    Object.keys(COLORS).forEach(function (k) { glowSprite(COLORS[k]); });
    while (pool.length < 120) pool.push({});
    if (ctx) ctx.clearRect(0, 0, cssW, cssH);
    return stats();
  }

  function stats() {
    return {
      active: live.length, pooled: pool.length, cap: PARTICLE_CAP,
      running: running, canvas: !!canvas, colors: Object.keys(glowCache).length
    };
  }

  global.FX = {
    init: boot, resize: resize, setScale: setScale, clear: clear, warmup: warmup,
    burst: burst, slash: slash, tornado: tornado, beam: beam, ring: ring,
    setTint: setTint, stats: stats, colors: COLORS
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = global.FX;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(typeof window !== 'undefined' ? window : globalThis);
