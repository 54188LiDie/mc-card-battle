/**
 * v32.47 键位设置：自定义按键 位置(拖拽)/大小(旋转/缩放) + 3套模板随时切换
 * - 对局中点右上角 ⌨️ 进入编辑模式：全屏透明捕获层接管指针，
 *   点选任意可自定义按键 → 拖动改位置，面板滑杆改大小/旋转
 * - 3套模板：面板上 方案1/2/3 —— 单击=切换到该方案并应用；长按600ms=把当前布局存入该方案
 * - 存 localStorage('pkzs_keybind_slots_v1')：{active:1, slots:{1:{},2:{},3:{}}}
 * - 技能按钮带 data-skill-id（game.js renderSkillBar 注入），按键重建后 applyAll() 自动恢复
 * - 变换组合：translate(屏幕系) rotate scale + 原有CSS变换(技能扇形rotate)，互不破坏
 */
(function () {
  'use strict';

  var STORE_KEY = 'pkzs_keybind_slots_v1';
  var SEL = '#action-buttons .action-btn, #action-buttons .mc-btn, #btn-attack, #end-turn-btn, #skills-bar .skill-btn';

  var store = loadStore();
  var editing = false;
  var overlay = null, panel = null;
  var selectedEl = null, selectedKey = null;
  var drag = null; // {key, el, sx, sy, dx0, dy0}
  var baseCache = typeof WeakMap !== 'undefined' ? new WeakMap() : null;
  var slotPressTimer = null;

  function loadStore() {
    try {
      var s = JSON.parse(localStorage.getItem(STORE_KEY) || '');
      if (s && s.slots) {
        s.active = [1, 2, 3].indexOf(s.active) !== -1 ? s.active : 1;
        [1, 2, 3].forEach(function (i) { if (!s.slots[i]) s.slots[i] = {}; });
        return s;
      }
    } catch (e) {}
    return { active: 1, slots: { 1: {}, 2: {}, 3: {} } };
  }
  function saveStore() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(store)); } catch (e) {}
  }
  // 当前生效方案（store.slots[store.active] 的引用）
  function layout() { return store.slots[store.active]; }

  function keyOf(el) {
    if (!el) return null;
    if (el.id) return 'id:' + el.id;
    if (el.dataset && el.dataset.skillId) return 'skill:' + el.dataset.skillId;
    // 兜底：技能栏内按位置（无 skillId 的旧渲染）
    var bar = document.getElementById('skills-bar');
    if (bar && bar.contains(el)) {
      var btns = bar.querySelectorAll('.skill-btn');
      for (var i = 0; i < btns.length; i++) if (btns[i] === el) return 'skill:idx' + i;
    }
    return null;
  }

  // 读取元素"原生"CSS变换（不含我们注入的 inline），缓存备用
  function baseTransform(el) {
    if (!baseCache) return '';
    if (baseCache.has(el)) return baseCache.get(el);
    var prev = el.style.transform || '';
    el.style.transform = '';
    var computed = getComputedStyle(el).transform;
    var base = (computed && computed !== 'none') ? computed : '';
    el.style.transform = prev;
    baseCache.set(el, base);
    return base;
  }
  function invalidateBase(el) { if (baseCache) baseCache.delete(el); }

  function cfgOf(key) {
    var c = layout()[key];
    if (!c) return null;
    return { dx: +c.dx || 0, dy: +c.dy || 0, s: (+c.s || 1), r: (+c.r || 0) };
  }

  function composeTransform(cfg, base) {
    var t = 'translate(' + cfg.dx + 'px,' + cfg.dy + 'px) rotate(' + cfg.r + 'deg) scale(' + cfg.s + ')';
    return base ? (t + ' ' + base) : t;
  }

  // 对全部可自定义按键应用布局（按键重建/开局/切换方案后调用）
  function applyAll() {
    var els = document.querySelectorAll(SEL);
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      var key = keyOf(el);
      if (!key) continue;
      el.setAttribute('data-kb', key);
      var cfg = cfgOf(key);
      if (cfg) {
        el.style.transform = composeTransform(cfg, baseTransform(el));
      } else if (el.style.transform) {
        el.style.transform = '';
        invalidateBase(el);
      }
    }
    refreshSlotUi();
  }

  function applyToSelected() {
    if (!selectedEl || !selectedKey) return;
    var cfg = cfgOf(selectedKey) || { dx: 0, dy: 0, s: 1, r: 0 };
    selectedEl.style.transform = composeTransform(cfg, baseTransform(selectedEl));
  }

  function updateKey(key, patch) {
    var cur = Object.assign({ dx: 0, dy: 0, s: 1, r: 0 }, layout()[key] || {});
    Object.assign(cur, patch);
    layout()[key] = cur;
    saveStore();
  }

  function setSelected(el) {
    if (selectedEl) selectedEl.classList.remove('kb-selected');
    selectedEl = el || null;
    selectedKey = el ? keyOf(el) : null;
    if (selectedEl) {
      selectedEl.classList.add('kb-selected');
      var cfg = cfgOf(selectedKey) || { dx: 0, dy: 0, s: 1, r: 0 };
      setSlider('kb-s-slider', cfg.s); setSlider('kb-r-slider', cfg.r);
      var label = document.getElementById('kb-edit-name');
      if (label) {
        var nameEl = selectedEl.querySelector('.action-label, .skill-name, .btn-text');
        label.textContent = (nameEl ? nameEl.textContent.trim() : '') || selectedKey;
      }
    }
  }

  function setSlider(id, v) { var s = document.getElementById(id); if (s) s.value = v; }

  function refreshSlotUi() {
    [1, 2, 3].forEach(function (i) {
      var b = document.getElementById('kb-slot-' + i);
      if (!b) return;
      var count = Object.keys(store.slots[i] || {}).length;
      b.classList.toggle('kb-slot-active', store.active === i);
      b.classList.toggle('kb-slot-empty', count === 0);
      var t = b.querySelector('.kb-slot-tag');
      if (t) t.textContent = count > 0 ? ('·' + count + '键') : '·空';
    });
    var cur = document.getElementById('kb-slot-cur');
    if (cur) cur.textContent = '方案' + store.active;
  }

  // ===== 编辑模式 =====
  function ensureDom() {
    if (overlay) return;
    overlay = document.createElement('div');
    overlay.id = 'kb-edit-overlay';
    overlay.innerHTML = `
      <div id="kb-edit-panel">
        <div class="kb-edit-title">⌨️ 键位编辑 <span id="kb-edit-name">未选中</span></div>
        <div class="kb-edit-hint">点选按键拖动调位置 · 滑杆调大小/旋转 · 单击方案=切换 · 长按方案=存入</div>
        <div class="kb-edit-row"><span>大小</span><input type="range" id="kb-s-slider" min="0.6" max="1.6" step="0.05" value="1"><span id="kb-s-val">1.00</span></div>
        <div class="kb-edit-row"><span>旋转</span><input type="range" id="kb-r-slider" min="-30" max="30" step="1" value="0"><span id="kb-r-val">0°</span></div>
        <div class="kb-edit-slots">
          <button id="kb-slot-1">方案1 <span class="kb-slot-tag"></span></button>
          <button id="kb-slot-2">方案2 <span class="kb-slot-tag"></span></button>
          <button id="kb-slot-3">方案3 <span class="kb-slot-tag"></span></button>
        </div>
        <div class="kb-edit-btns">
          <button id="kb-reset-one">复位此键</button>
          <button id="kb-reset-all">全部复位</button>
          <button id="kb-edit-done">完成</button>
        </div>
      </div>`;
    document.body.appendChild(overlay);
    panel = document.getElementById('kb-edit-panel');

    var sS = document.getElementById('kb-s-slider');
    var rS = document.getElementById('kb-r-slider');
    sS.addEventListener('input', function () {
      document.getElementById('kb-s-val').textContent = (+sS.value).toFixed(2);
      if (!selectedKey) return;
      updateKey(selectedKey, { s: +sS.value });
      applyToSelected();
    });
    rS.addEventListener('input', function () {
      document.getElementById('kb-r-val').textContent = rS.value + '°';
      if (!selectedKey) return;
      updateKey(selectedKey, { r: +rS.value });
      applyToSelected();
    });

    // 方案槽：单击=切换；长按600ms=保存当前编辑中的布局到该槽
    [1, 2, 3].forEach(function (i) {
      var b = document.getElementById('kb-slot-' + i);
      b.addEventListener('pointerdown', function (e) {
        e.stopPropagation();
        slotPressTimer = setTimeout(function () {
          slotPressTimer = null;
          store.slots[i] = JSON.parse(JSON.stringify(layout())); // 当前方案内容存入槽 i（含刚拖的改动）
          saveStore(); refreshSlotUi();
          b.classList.add('kb-slot-saved');
          setTimeout(function () { b.classList.remove('kb-slot-saved'); }, 500);
          var hint = document.getElementById('kb-edit-name');
          if (hint) { hint.textContent = '已存入方案' + i; }
        }, 600);
      });
      function cancelPress() { if (slotPressTimer) { clearTimeout(slotPressTimer); slotPressTimer = null; } }
      b.addEventListener('pointerup', function (e) {
        e.stopPropagation();
        if (slotPressTimer) { // 短按=切换到方案 i
          cancelPress();
          store.active = i;
          saveStore();
          baseCache = typeof WeakMap !== 'undefined' ? new WeakMap() : null;
          applyAll();
          setSelected(null);
        }
      });
      b.addEventListener('pointercancel', cancelPress);
      b.addEventListener('pointerleave', cancelPress);
    });

    document.getElementById('kb-reset-one').addEventListener('click', function () {
      if (!selectedKey) return;
      delete layout()[selectedKey]; saveStore();
      if (selectedEl) { selectedEl.style.transform = ''; invalidateBase(selectedEl); }
      setSelected(selectedEl); // 刷新滑杆
    });
    document.getElementById('kb-reset-all').addEventListener('click', function () {
      store.slots[store.active] = {}; saveStore();
      baseCache = typeof WeakMap !== 'undefined' ? new WeakMap() : null;
      applyAll(); setSelected(null);
    });
    document.getElementById('kb-edit-done').addEventListener('click', function () { toggle(false); });

    overlay.addEventListener('pointerdown', function (e) {
      if (panel.contains(e.target)) return;
      // 命中测试：临时隐藏覆盖层（含面板），elementFromPoint 才能取到下面的按键
      var prevVis = overlay.style.visibility;
      overlay.style.visibility = 'hidden';
      var el = document.elementFromPoint(e.clientX, e.clientY);
      overlay.style.visibility = prevVis;
      el = el && (el.closest ? el.closest('[data-kb]') : null);
      if (!el) { setSelected(null); return; }
      setSelected(el);
      var cfg = cfgOf(selectedKey) || { dx: 0, dy: 0, s: 1, r: 0 };
      drag = { key: selectedKey, el: el, sx: e.clientX, sy: e.clientY, dx0: cfg.dx, dy0: cfg.dy };
      try { overlay.setPointerCapture(e.pointerId); } catch (err) {}
      e.preventDefault();
    });
    overlay.addEventListener('pointermove', function (e) {
      if (!drag) return;
      var dx = Math.round(drag.dx0 + (e.clientX - drag.sx));
      var dy = Math.round(drag.dy0 + (e.clientY - drag.sy));
      updateKey(drag.key, { dx: dx, dy: dy });
      drag.el.style.transform = composeTransform(cfgOf(drag.key), baseTransform(drag.el));
      e.preventDefault();
    });
    function endDrag() { drag = null; }
    overlay.addEventListener('pointerup', endDrag);
    overlay.addEventListener('pointercancel', endDrag);
  }

  function toggle(force) {
    var want = (force === undefined) ? !editing : !!force;
    if (want === editing) return;
    editing = want;
    if (editing) {
      ensureDom();
      applyAll(); // 确保所有按键已带 data-kb 并应用当前方案
      overlay.style.display = 'block';
      document.body.classList.add('kb-editing');
      setSelected(null);
    } else {
      if (overlay) overlay.style.display = 'none';
      document.body.classList.remove('kb-editing');
      setSelected(null);
      saveStore();
    }
  }

  function resetAll() { store.slots[store.active] = {}; saveStore(); applyAll(); }
  function setSlot(i) {
    if ([1, 2, 3].indexOf(i) === -1) return;
    store.active = i; saveStore();
    baseCache = typeof WeakMap !== 'undefined' ? new WeakMap() : null;
    applyAll();
  }

  window.Keybinds = {
    toggle: toggle,
    applyAll: applyAll,
    resetAll: resetAll,
    setSlot: setSlot,
    isActive: function () { return editing; }
  };

  // 初始应用（静态按钮在页面加载后即存在）
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { applyAll(); });
  } else {
    applyAll();
  }
})();
