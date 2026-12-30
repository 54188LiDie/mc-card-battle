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
  // v34.00 尺寸热路径优化：board-container 尺寸改由 ResizeObserver 异步回写 canvas，
  // emit 热路径（burst/slash/tornado/beam/ring）不再逐次读 clientWidth/clientHeight
  // （强制同步布局）。无 RO 的老 WebView 退回同步读，行为与历史一致。
  var _sizeRO = null;
  var running = false, lastTs = 0;
  var scale = 1;                       // 受 --fxz/--fxm 影响的全局缩放
  var PARTICLE_CAP = 260;              // 同屏粒子硬上限（超出丢弃新粒子）
  // v33.95 特效轻量化档位：把"极简表现"的旋钮收进一个对象，单点可调、可回滚。
  // 机制服务于节奏——粒子是打击反馈，不是视觉主角； Reduced 数量/尺寸/时长/透明度，
  // 让角色始终清晰可见，同时用生命周期色阶渐变维持"动态感"（不靠堆数量）。
  var FX_LITE = {
    emission: 0.55,    // 所有 emit 的粒子数系数（burst/slash/tornado/beam/ring 统一乘）
    size: 0.72,        // 粒子尺寸系数
    life: 0.68,        // 生命周期系数（更短促）
    alpha: 0.72,       // 透明度系数（更通透，不盖角色）
    dpr: 1.25,         // DPR 上限（降填充率，原 1.5）
    bladeSteps: 8,     // 刀光弧线分段（原 12）
    colorPhase: true,  // 生命周期内色阶渐变（动态颜色变化）
    phaseSteps: 4      // 预渲染色阶档数（缓存复用，零每帧分配）
  };

  // v34.08 极简线条+粒子统一模式：所有角色特效收敛到「一条极简线条 + 一簇粒子」，
  // 复用现有 Canvas 引擎/对象池/色阶缓存，零新增 DOM 节点、零新增定时器。
  // minimal 系数在 FX_LITE 基础上再收敛，保证任何角色连招都保持同一套极简表现。
  var MINIMAL = {
    enabled: true,     // 默认开启极简模式（减少卡顿）；设置里可关，关后回落原角色专属 DOM 特效
    lines: 1,          // 每次演出线条数（1 条极简划痕）
    particles: 8,      // 每次演出粒子数（极简簇）
    lineLife: 0.24,    // 线条寿命（短促）
    lineWidth: 3       // 线条宽度（细）
  };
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

  // v33.95 动态色阶：按生命周期进度 t 把颜色向"亮白"插值，实现"颜色变化"的动态感。
  // 预渲染成 phaseSteps 档缓存（key=rgb|档位），drawParticle 只做查表，零每帧 canvas 创建。
  function phaseSprite(rgb, t) {
    if (!FX_LITE.colorPhase) return glowSprite(rgb);
    var steps = FX_LITE.phaseSteps;
    var idx = Math.min(steps - 1, Math.max(0, Math.floor(t * steps)));
    var key = rgb + '|' + idx;
    if (glowCache[key]) return glowCache[key];
    var c = document.createElement('canvas');
    c.width = c.height = 64;
    var g = c.getContext('2d');
    var grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    // 越接近生命末期越偏亮白，模拟能量消散；混合系数 0→0.55
    var mix = (idx / Math.max(1, steps - 1)) * 0.55;
    var parts = rgb.split(',').map(function (v) {
      return Math.round(parseInt(v, 10) + (255 - parseInt(v, 10)) * mix);
    }).join(',');
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.28, 'rgba(' + parts + ',1)');
    grd.addColorStop(0.62, 'rgba(' + parts + ',0.55)');
    grd.addColorStop(1, 'rgba(' + parts + ',0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 64, 64);
    glowCache[key] = c;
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
    dpr = Math.min(global.devicePixelRatio || 1, FX_LITE.dpr); // v33.95 上限 1.25，降填充率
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

  // v34.00 尺寸热路径：RO 就绪后尺寸由 resize() 异步维护，emit 前直接返回，零 DOM 读。
  // 仅在 RO 不可用的老 WebView 上退回逐次同步读（历史行为），保证任何调用时机都能正确渲染。
  function ensureSize() {
    if (!canvas) return;
    if (_sizeRO) return;              // RO 已接管尺寸 → 热路径不碰 DOM
    var bc = document.getElementById('board-container');
    if (!bc) return;
    var w = bc.clientWidth, h = bc.clientHeight;
    if (!w || !h) return;
    if (Math.abs(w - cssW) > 1 || Math.abs(h - cssH) > 1) resize();
  }

  // v34.00 尺寸观察器：board-container 尺寸变化（旋转/布局切换/首帧布局完成）时异步回写，
  // 取代 emit 热路径里的逐次同步读。回调去抖动，只在真实尺寸变化时写 canvas。
  function installSizeObserver() {
    if (_sizeRO) return;
    if (typeof ResizeObserver === 'undefined') return;
    var bc = document.getElementById('board-container');
    if (!bc) return;
    try {
      _sizeRO = new ResizeObserver(function () {
        var w = bc.clientWidth, h = bc.clientHeight;
        if (!w || !h) return;
        if (Math.abs(w - cssW) > 1 || Math.abs(h - cssH) > 1) resize();
      });
      _sizeRO.observe(bc);
    } catch (e) { _sizeRO = null; }   // 老环境不支持 → 保持同步 fallback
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
    installSizeObserver();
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
      // 刀光主刃：多层描边模拟发光，两层弧线（v33.95 分段 12→8，减少 drawImage）
      var steps = FX_LITE.bladeSteps;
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

    var sprite = phaseSprite(p.rgb, t); // v33.95 生命周期色阶渐变
    var size = p.size * (p.shrink ? (1 - t * 0.7) : 1) * scale;
    ctx.drawImage(sprite, p.x - size / 2, p.y - size / 2, size, size);
  }

  /* ================= 对外 API ================= */

  // 放射爆发：fire/ice/heal/physical/poison/wither/blood/nature/spark...
  function burst(x, y, type, count, opts) {
    if (!boot()) return;
    ensureSize();
    opts = opts || {};
    count = Math.max(1, Math.round(count * scale * FX_LITE.emission)); // v33.95 发射数系数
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
      p.size = rand(12, 24) * (opts.sizeMul || 1) * FX_LITE.size;
      p.life = rand(0.42, 0.78) * FX_LITE.life; p.shrink = true;
      p.alpha0 = (opts.alpha === undefined ? 1 : opts.alpha) * FX_LITE.alpha;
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
    var n = Math.max(2, Math.round(10 * scale * FX_LITE.emission));
    for (var i = 0; i < n; i++) {
      var a = Math.PI * 1.05 + Math.PI * 0.9 * (i / n);
      var ca = Math.cos(a), sa = Math.sin(a);
      var rx = ca * rad, ry = sa * rad * 0.5;
      var cr = Math.cos(rot), sr = Math.sin(rot);
      var p = spawn(); if (!p) continue;
      p.kind = 'dot';
      p.x = x + rx * cr - ry * sr; p.y = y + rx * sr + ry * cr;
      p.rgb = rgb; p.vx = ca * rand(60, 130) * scale; p.vy = sa * rand(40, 90) * scale;
      p.gravity = 20; p.drag = 2.5; p.size = rand(8, 16) * FX_LITE.size; p.life = rand(0.3, 0.52) * FX_LITE.life;
      p.shrink = true; p.alpha0 = 0.9 * FX_LITE.alpha;
    }
    kick();
  }

  // 龙卷：绕中心螺旋上升的粒子
  function tornado(x, y, opts) {
    if (!boot()) return;
    ensureSize();
    opts = opts || {};
    var rgb = colorOf(opts.hex || 'wither');
    var n = Math.max(4, Math.round(22 * scale * FX_LITE.emission));
    for (var i = 0; i < n; i++) {
      var p = spawn(); if (!p) continue;
      p.kind = 'spiral'; p.cx = x; p.cy = y;
      p.x = x; p.y = y - rand(-10, 30) * scale;
      p.ang = rand(0, Math.PI * 2);
      p.rad = rand(6, 34) * scale;
      p.radV = rand(-14, 10) * scale;
      p.spin = rand(7, 12) * (opts.reverse ? -1 : 1);
      p.rise = rand(-90, -45) * scale;
      p.rgb = rgb; p.size = rand(12, 22) * FX_LITE.size; p.life = rand(0.6, 1.05) * FX_LITE.life;
      p.shrink = true; p.alpha0 = 0.85 * FX_LITE.alpha;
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
    var n = Math.max(3, Math.round(Math.min(30, Math.max(8, len / 12)) * scale * FX_LITE.emission));
    for (var i = 0; i < n; i++) {
      var t = i / n;
      var p = spawn(); if (!p) continue;
      p.kind = 'dot'; p.x = x1 + dx * t; p.y = y1 + dy * t; p.rgb = rgb;
      p.vx = ux * rand(10, 40) + rand(-14, 14);
      p.vy = uy * rand(10, 40) + rand(-14, 14);
      p.gravity = 0; p.drag = 3; p.size = rand(9, 16) * FX_LITE.size;
      p.life = rand(0.24, 0.42) * FX_LITE.life; p.shrink = true; p.alpha0 = 0.85 * FX_LITE.alpha;
    }
    kick();
  }

  // 冲击环：半径扩张的一圈粒子
  function ring(x, y, type, opts) {
    if (!boot()) return;
    ensureSize();
    opts = opts || {};
    var rgb = colorOf(type || 'physical');
    var n = Math.max(4, Math.round(20 * scale * FX_LITE.emission));
    var sp = (opts.speed || 170) * scale;
    for (var i = 0; i < n; i++) {
      var a = Math.PI * 2 * i / n;
      var p = spawn(); if (!p) continue;
      p.kind = 'dot'; p.x = x; p.y = y; p.rgb = rgb;
      p.vx = Math.cos(a) * sp; p.vy = Math.sin(a) * sp * 0.6;
      p.gravity = 0; p.drag = 3.4; p.size = rand(12, 20) * FX_LITE.size;
      p.life = rand(0.38, 0.55) * FX_LITE.life; p.shrink = true; p.alpha0 = 0.9 * FX_LITE.alpha;
    }
    kick();
  }

  // v34.08 极简线条：沿两点方向铺一列细小粒子形成一条「划痕线」，不新增 DOM / 不新增 kind。
  // 复用 dot 粒子 + 对象池，寿命短、数量少，表现极简且开销恒定。
  function lineStroke(x1, y1, x2, y2, type, opts) {
    if (!boot()) return;
    ensureSize();
    opts = opts || {};
    var rgb = colorOf(type || 'classic');
    var dx = x2 - x1, dy = y2 - y1;
    var len = Math.sqrt(dx * dx + dy * dy) || 1;
    var ux = dx / len, uy = dy / len;
    var n = Math.max(3, Math.round(Math.min(14, Math.max(6, len / 14)) * scale));
    for (var i = 0; i < n; i++) {
      var t = i / Math.max(1, n - 1);
      var p = spawn(); if (!p) continue;
      p.kind = 'dot'; p.x = x1 + dx * t; p.y = y1 + dy * t; p.rgb = rgb;
      p.vx = ux * 6; p.vy = uy * 6; p.gravity = 0; p.drag = 0;
      p.size = MINIMAL.lineWidth * scale; p.life = MINIMAL.lineLife * FX_LITE.life;
      p.shrink = false; p.alpha0 = 0.92 * FX_LITE.alpha;
    }
    kick();
  }

  // v34.08 统一极简演出：一条极简线条 + 一簇粒子。所有角色特效走同一入口，表现一致、开销恒定。
  // opts: { x1,y1,x2,y2, type, cx, cy, count } —— 有起止点则画划痕线，否则仅在中心放粒子簇。
  function minimal(opts) {
    if (!MINIMAL.enabled) return false;
    if (!boot()) return false;
    opts = opts || {};
    var type = opts.type || 'classic';
    var cx = opts.cx, cy = opts.cy;
    if (typeof opts.x1 === 'number' && typeof opts.x2 === 'number') {
      lineStroke(opts.x1, opts.y1, opts.x2, opts.y2, type, opts);
      if (typeof cx !== 'number') cx = (opts.x1 + opts.x2) / 2;
      if (typeof cy !== 'number') cy = (opts.y1 + opts.y2) / 2;
    }
    if (typeof cx === 'number' && typeof cy === 'number') {
      burst(cx, cy, type, MINIMAL.particles, { sizeMul: 0.7 });
    }
    return true;
  }

  function setMinimal(on) { MINIMAL.enabled = !!on; return MINIMAL.enabled; }
  function isMinimal() { return MINIMAL.enabled; }

  // v33.31：上限与 zoomLevel 上限(2.5)对齐，避免放大棋盘时 Canvas 粒子倍率卡在 1.6 与 CSS --fxz 脱节
  function setScale(s) { scale = Math.max(0.4, Math.min(2.5, s || 1)); }
  // v34.23 视角同步：棋盘平移/缩放时把活跃 Canvas 粒子一并映射到新视角，
  // 保证 Canvas 粒子与 DOM 特效同样锚定在地图坐标上。
  function syncCamera(ratio, shiftX, shiftY, ox, oy) {
    if (!live.length) return;
    var r = ratio || 1, dx = shiftX || 0, dy = shiftY || 0;
    var cx = ox || 0, cy = oy || 0;
    if (Math.abs(r - 1) < 0.0005 && Math.abs(dx) < 0.25 && Math.abs(dy) < 0.25) return;
    for (var i = 0; i < live.length; i++) {
      var p = live[i];
      if (p.kind === 'blade' || p.kind === 'spiral') {
        p.cx = cx + (p.cx - cx) * r + dx;
        p.cy = cy + (p.cy - cy) * r + dy;
        if (p.rad) p.rad *= r;
        if (p.width) p.width *= r;
      } else {
        p.x = cx + (p.x - cx) * r + dx;
        p.y = cy + (p.y - cy) * r + dy;
        if (p.vx) p.vx *= r;
        if (p.vy) p.vy *= r;
        if (p.gravity) p.gravity *= r;
      }
    }
  }
  function clear() {
    live.length = 0;
    if (ctx) ctx.clearRect(0, 0, cssW, cssH);
    running = false; lastTs = 0;
  }
  // v33.10 预热：进局前在空闲时段提前生成全部发光贴图 + 填充对象池，
  // 避免首次 burst/slash 时才创建 canvas 与对象造成掉帧
  function warmup() {
    if (!canvas) boot();
    Object.keys(COLORS).forEach(function (k) {
      glowSprite(COLORS[k]);
      if (FX_LITE.colorPhase) {
        for (var s = 0; s < FX_LITE.phaseSteps; s++) phaseSprite(COLORS[k], s / Math.max(1, FX_LITE.phaseSteps - 1));
      }
    });
    while (pool.length < 120) pool.push({});
    if (ctx) ctx.clearRect(0, 0, cssW, cssH);
    return stats();
  }

  function stats() {
    return {
      active: live.length, pooled: pool.length, cap: PARTICLE_CAP,
      running: running, canvas: !!canvas, colors: Object.keys(glowCache).length,
      sizeRO: !!_sizeRO,  // v34.00 测试钩子：尺寸观察器是否接管热路径
      lite: FX_LITE, // v33.95 测试钩子：暴露轻量化档位供断言
      minimal: MINIMAL // v34.08 测试钩子：暴露极简线条+粒子档位供断言
    };
  }

  global.FX = {
    init: boot, resize: resize, setScale: setScale, syncCamera: syncCamera, clear: clear, warmup: warmup,
    burst: burst, slash: slash, tornado: tornado, beam: beam, ring: ring,
    minimal: minimal, lineStroke: lineStroke, setMinimal: setMinimal, isMinimal: isMinimal,
    setTint: setTint, stats: stats, colors: COLORS, lite: FX_LITE, minimalCfg: MINIMAL
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = global.FX;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(typeof window !== 'undefined' ? window : globalThis);
