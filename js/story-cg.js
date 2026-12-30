/* ============================================================
   v33.10 第二幕《村民王国》沉浸式过场 CG（游戏内嵌版）
   由 outputs/story-ch8-cg/村民王国-过场CG.html 移植：
   15 镜头 / 5 幕，与第八章 5 个关卡一一对应。
   对外：window.StoryCG.play({ act, intro, onDone }) / cancel() / isPlaying()
   ============================================================ */
(function (global) {
  'use strict';

  var ART = 'images/cg8/';
  var SHOTS = [
    /* ===== 幕一 · 星门降临（8-1） ===== */
    { act: 1, img: '01_gate_descent.jpg', dur: 9000, move: 'cg-kb-in', grade: 'cold', particle: 'ash',
      chapter: { act: '幕一', ttl: '星门 · 浮空群岛', ln: '门的另一边，是一双又一双饥饿的眼睛。' },
      lines: [
        { at: 400, narr: true, text: '星门吞下最后一寸记忆，把你吐在一片漂浮的碎岛上。' },
        { at: 2600, narr: true, text: '脚下是虚空之海。远处，一座石头村庄正在燃烧。' }
      ] },
    { act: 1, img: '01_gate_descent.jpg', dur: 10000, move: 'cg-kb-left', grade: 'cold', particle: 'ash',
      lines: [
        { at: 300, who: '村民·阿麦', color: 'villager', text: '外乡人！求你救救我们——掠夺者又来了，他们抢走了我们的粮食！' },
        { at: 4200, who: '史蒂夫', color: 'steve', text: '别慌。我挡住他们。' }
      ] },
    { act: 1, img: '01_gate_descent.jpg', dur: 10000, move: 'cg-kb-in', grade: 'warm', particle: 'ember', shake: true,
      lines: [
        { at: 400, narr: true, text: '你握紧剑。冲来的身影却瘦骨嶙峋，护甲是拼凑的破铁皮——' },
        { at: 3200, narr: true, text: '这不像掠夺者，倒像一群逃难的饥民。' },
        { at: 5600, narr: true, text: '最后一名倒下。他手里攥着的不是金币，是一块发霉的面包。' }
      ] },

    /* ===== 幕二 · 环城水渠（8-2） ===== */
    { act: 2, img: '02_moat_standoff.jpg', dur: 9500, move: 'cg-kb-right', grade: 'cold', particle: 'mist',
      chapter: { act: '幕二', ttl: '环城水渠', ln: '渠的两岸，站着的都是村民。' },
      lines: [
        { at: 400, narr: true, text: '环城水渠把村庄割成一座孤岛。' },
        { at: 2600, narr: true, text: '对岸的掠夺者没有攻城——他们在捡村民丢弃的菜叶。' }
      ] },
    { act: 2, img: '02_moat_standoff.jpg', dur: 10000, move: 'cg-kb-in', grade: 'cold', particle: 'mist',
      lines: [
        { at: 400, who: '掠夺者', color: 'raider', text: '把粮食还给我们！那本来就是我们的田里长出来的！' },
        { at: 3800, who: '贵族卫兵', color: 'noble', text: '大胆！敢在贵族的城门前喧哗——射箭！' },
        { at: 6600, who: '史蒂夫', color: 'steve', text: '等等……这两边，好像都是村民。' }
      ] },
    { act: 2, img: '02_moat_standoff.jpg', dur: 10000, move: 'cg-kb-out', grade: 'gold', particle: 'dust', flash: true,
      lines: [
        { at: 400, narr: true, text: '渠边捡到一张皱巴巴的告示：' },
        { at: 2200, narr: true, text: '「即日起，无户籍者不得耕种公田。违者驱逐。」落款是国王的金印。' },
        { at: 5200, who: '史蒂夫', color: 'steve', text: '无户籍者……他们不是外来的敌人，是被赶出去的人。' },
        { at: 7800, beat: true, text: '你第一次怀疑：你究竟在帮谁。' }
      ] },

    /* ===== 幕三 · 证词（8-3） ===== */
    { act: 3, img: '03_ironleg_testimony.jpg', dur: 9500, move: 'cg-kb-in', grade: 'cold', particle: 'dust',
      chapter: { act: '幕三', ttl: '俘虏的证词', ln: '一条木腿，和半张烧焦的户籍册。' },
      lines: [
        { at: 400, narr: true, text: '你抓住掠夺者的头领。他没有反抗，只是掀开裤腿——' },
        { at: 2800, narr: true, text: '那是一条木制的假腿。' },
        { at: 4600, who: '头领·老铁', color: 'raider', text: '要杀就杀。但你能不能……先听我把话说完。' }
      ] },
    { act: 3, img: '03_ironleg_testimony.jpg', dur: 11000, move: 'cg-kb-left', grade: 'cold', particle: 'dust',
      lines: [
        { at: 400, who: '老铁', color: 'raider', text: '我们本来也是这里的村民。三年前收成不好，交不起贵族的"保护税"，' },
        { at: 3200, who: '老铁', color: 'raider', text: '就被划成"无户籍者"，赶出了城。' },
        { at: 5800, who: '老铁', color: 'raider', text: '城外没有田，没有屋。孩子饿死了七个。' }
      ] },
    { act: 3, img: '03_ironleg_testimony.jpg', dur: 10000, move: 'cg-kb-in', grade: 'warm', particle: 'ember', shake: true,
      lines: [
        { at: 400, who: '老铁', color: 'raider', text: '你说，我们是掠夺者，还是……被抢光的人？' },
        { at: 3200, who: '史蒂夫', color: 'steve', text: '……我误会了。' },
        { at: 5400, narr: true, text: '半张烧焦的户籍册上，一整村的名字只剩下贵族圈改的红叉。' },
        { at: 7800, beat: true, text: '这不是正邪之战——是一场穷人打穷人的战争。' }
      ] },

    /* ===== 幕四 · 真相（8-4） ===== */
    { act: 4, img: '04_throne_ledger.jpg', dur: 9500, move: 'cg-kb-in', grade: 'gold', particle: 'dust',
      chapter: { act: '幕四', ttl: '王座厅的真相', ln: '每一块地砖，都曾是穷人家的地板。' },
      lines: [
        { at: 400, narr: true, text: '王座厅金碧辉煌。地砖是从穷人家收来的，吊灯是他们祖传的铜器熔的。' },
        { at: 3400, who: '大管家·金钮扣', color: 'noble', text: '外乡人，你被利用了。那些"掠夺者"是暴民——' }
      ] },
    { act: 4, img: '04_throne_ledger.jpg', dur: 10000, move: 'cg-kb-right', grade: 'gold', particle: 'dust',
      lines: [
        { at: 400, who: '金钮扣', color: 'noble', text: '贵族仁慈，才一直容忍他们活到今天。' },
        { at: 3000, who: '老铁', color: 'raider', text: '仁慈？我孩子的户籍，就是你们"仁慈"地划掉的！' },
        { at: 6000, who: '金钮扣', color: 'noble', text: '（笑）没有我们，你们连饿死的资格都没有。秩序，是需要代价的。' }
      ] },
    { act: 4, img: '04_throne_ledger.jpg', dur: 10000, move: 'cg-kb-out', grade: 'gold', particle: 'ember', flash: true,
      lines: [
        { at: 400, who: '史蒂夫', color: 'steve', text: '秩序的代价，凭什么总是穷人付？' },
        { at: 3400, narr: true, text: '大管家倒下，留下一本账册：能干活的，标价；不能的，划掉。' },
        { at: 6400, who: '史蒂夫', color: 'steve', text: '他们不是数字。' },
        { at: 8200, narr: true, text: '王座厅深处，传来金冠国王缓慢的掌声。' }
      ] },

    /* ===== 幕五 · 金冠崩塌（8-5） ===== */
    { act: 5, img: '05_crown_collapse.jpg', dur: 9500, move: 'cg-kb-in', grade: 'gold', particle: 'motes',
      chapter: { act: '幕五', ttl: '破碎王座 · 贪婪的化身', ln: '王冠里，藏着所有被吞掉的名字。' },
      lines: [
        { at: 400, narr: true, text: '国王坐在骨头与黄金雕成的王座上，摘下王冠——' },
        { at: 2800, narr: true, text: '露出一颗空荡荡的、被掏空了的头颅。' },
        { at: 5200, who: '国王·金冠', color: 'king', text: '你以为我是坏人？不。我只是这个世界的规矩本身。' }
      ] },
    { act: 5, img: '05_crown_collapse.jpg', dur: 11000, move: 'cg-kb-left', grade: 'gold', particle: 'motes',
      lines: [
        { at: 400, who: '金冠', color: 'king', text: '有人生来坐王座，有人生来种地。这不是残酷，这是——秩序。' },
        { at: 3600, who: '老铁', color: 'raider', text: '我们不要施舍。我们只要回本来就该属于我们的名字。' },
        { at: 6800, who: '史蒂夫', color: 'steve', text: '那就把王座砸了，让每个人把自己的名字，重新写回去。' }
      ] },
    { act: 5, img: '05_crown_collapse.jpg', dur: 12000, move: 'cg-kb-in', grade: 'gold', particle: 'names', shake: true, flash: true,
      lines: [
        { at: 400, narr: true, text: '王冠裂开，露出里面密密麻麻、被吞掉的名字。' },
        { at: 3000, narr: true, text: '王座崩塌。名字像光一样飞出来，落回每一个村民身上。' },
        { at: 5800, who: '老铁', color: 'raider', text: '……我有名字了。我叫铁柱。' },
        { at: 8400, who: '史蒂夫', color: 'steve', text: '记住它。这一次，谁也划不掉。' }
      ] }
  ];

  var ACT_INFO = {
    1: { name: '星门 · 浮空群岛', fin: '幕一 · 星门降临', verse: '你以为你在拯救村民。<br>直到你看见那个倒下的人手里，攥着的是<b>一块发霉的面包</b>。' },
    2: { name: '环城水渠', fin: '幕二 · 环城水渠', verse: '渠的两岸，站着的都是村民。<br>被赶出去的人，和把人赶出去的人。' },
    3: { name: '俘虏的证词', fin: '幕三 · 一条木腿', verse: '「我们是掠夺者，还是……<b>被抢光的人</b>？」<br>这不是正邪之战——是一场穷人打穷人的战争。' },
    4: { name: '王座厅的真相', fin: '幕四 · 王座厅', verse: '地砖是穷人的地板，吊灯是穷人的铜器。<br>秩序的代价，<b>凭什么总是穷人付</b>？' },
    5: { name: '破碎王座', fin: '幕五 · 金冠崩塌', verse: '王冠里，藏着所有被吞掉的名字。<br><b>记住它。这一次，谁也划不掉。</b>' }
  };
  var FULL_OUTRO = {
    fin: '第二幕 · 终',
    verse: '你终于懂了：<br>真正该被推翻的，从来不是穷人手里的面包，<br>而是那本<b>决定谁配活着的账</b>。',
    seal: '王冠会碎<br>名字长在人心里'
  };

  var CTX = null; // 当前播放实例

  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  }); }

  /* ---------------- 播放器 ---------------- */
  function play(opts) {
    opts = opts || {};
    if (CTX) cancel();
    var act = opts.act ? parseInt(opts.act, 10) : 0;
    var shots = SHOTS.filter(function (s) { return !act || s.act === act; });
    if (!shots.length) { if (opts.onDone) opts.onDone(); return; }

    var full = !act;
    var showIntro = opts.intro === undefined ? full : !!opts.intro;
    var info = full ? null : (ACT_INFO[act] || ACT_INFO[1]);
    var outro = full ? FULL_OUTRO : { fin: info.fin, verse: info.verse, seal: '' };

    var root = document.createElement('div');
    root.id = 'story-cg-root';
    root.setAttribute('data-act', act ? String(act) : 'full');
    root.innerHTML =
      '<div class="cg-stage">' +
        '<div class="cg-frame" id="cg-frame"><img id="cg-img-a"><img id="cg-img-b"></div>' +
        '<div class="cg-grade" id="cg-grade"></div>' +
        '<canvas class="cg-fx" id="cg-fx"></canvas>' +
        '<div class="cg-flash" id="cg-flash"></div>' +
      '</div>' +
      '<div class="cg-chapter" id="cg-chapter">' +
        '<div class="cg-act" id="cg-chapter-act">幕一</div>' +
        '<div class="cg-ttl" id="cg-chapter-ttl"></div>' +
        '<div class="cg-rule"></div>' +
        '<div class="cg-ln" id="cg-chapter-ln"></div>' +
      '</div>' +
      '<div class="cg-subs" id="cg-subs"></div>' +
      '<div class="cg-pause" id="cg-pause"><div>⏸ 暂停</div></div>' +
      '<div class="cg-hud" id="cg-hud">' +
        '<div class="cg-title">✒ ' + (full ? '村民王国 · 完整过场' : '村民王国 · ' + esc(info.name)) + '</div>' +
        '<div class="cg-progress" id="cg-progress"></div>' +
        '<div class="cg-time" id="cg-time">00:00</div>' +
        '<button type="button" id="cg-btn-play">⏸ 暂停</button>' +
        '<button type="button" id="cg-btn-mute">🔊 声音</button>' +
        '<button type="button" id="cg-btn-skip">跳过 ⏭</button>' +
        '<button type="button" id="cg-btn-close" class="cg-close">结束 ✕</button>' +
      '</div>' +
      '<div class="cg-fadeblack" id="cg-fadeblack"></div>' +
      (showIntro ?
        '<div class="cg-intro" id="cg-intro">' +
          '<div class="cg-kick">ACT II · CINEMATIC</div>' +
          '<h1>村民王国</h1><div class="cg-en">The Kingdom of Villagers</div>' +
          '<div class="cg-rule"></div>' +
          '<div class="cg-desc">星门把你吐在了一座燃烧的村庄。<br>你以为你在拯救村民——直到你走近那些「掠夺者」，<br>看见他们手里攥着的，<em>不是金币，是一块发霉的面包</em>。</div>' +
          '<button type="button" class="cg-start" id="cg-start">▶ 开始播放</button>' +
          '<div class="cg-hint">点击画面跳过当前镜头 · 空格暂停 · 右上角可结束</div>' +
        '</div>' : '') +
      '<div class="cg-outro" id="cg-outro">' +
        '<div class="cg-fin" id="cg-outro-fin"></div>' +
        '<div class="cg-verse" id="cg-outro-verse"></div>' +
        (outro.seal ? '<div class="cg-seal">' + outro.seal + '</div>' : '') +
        '<div class="cg-actions">' +
          '<button type="button" class="cg-next" id="cg-next">继续 ▶</button>' +
          '<button type="button" class="cg-again" id="cg-again">↻ 重新播放</button>' +
        '</div>' +
        '<div class="cg-hint" style="font-size:12px;color:#7d715d;margin-top:22px">破晓之战 S7 · 执行者 · 第二幕 · 李蝶大聪明</div>' +
      '</div>';
    document.body.appendChild(root);

    var C = {
      root: root, shots: shots, act: act, full: full, outro: outro,
      onDone: opts.onDone || null, done: false,
      bgmEnd: opts.bgmEnd || 'menu',
      cur: 0, front: $('cg-img-a'), back: $('cg-img-b'),
      running: false, paused: false, muted: false, shotStart: 0,
      // v33.31 性能：拆分粒子循环/UI 循环两个 rAF 句柄（旧版共用 raf 只能取消其一），
      // 并缓存「时间秒数 / 进度段宽度」避免每帧重复拼接字符串与写 DOM。
      timer: null, raf: null, rafFx: null, rafUi: null,
      _lastSec: -1, _segW: [], dispose: null,
      lineTimers: [], actx: null,
      particles: [], pType: 'ash', bgmPrev: null
    };
    CTX = C;

    var cv = $('cg-fx'), cx = cv.getContext('2d');
    function resize() { cv.width = root.clientWidth || window.innerWidth; cv.height = root.clientHeight || window.innerHeight; }
    resize();
    C.onResize = resize;
    window.addEventListener('resize', resize);

    function initAudio() {
      if (!C.actx) {
        try { C.actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {}
      }
      if (C.actx && C.actx.state === 'suspended') { try { C.actx.resume(); } catch (e) {} }
    }
    function tone(freq, dur, type, gain) {
      if (!C.actx || C.muted) return;
      try {
        var o = C.actx.createOscillator(), g = C.actx.createGain();
        o.type = type || 'sine'; o.frequency.setValueAtTime(freq, C.actx.currentTime);
        g.gain.setValueAtTime(0, C.actx.currentTime);
        g.gain.linearRampToValueAtTime(gain || 0.06, C.actx.currentTime + 0.03);
        g.gain.exponentialRampToValueAtTime(0.0001, C.actx.currentTime + dur);
        o.connect(g); g.connect(C.actx.destination); o.start(); o.stop(C.actx.currentTime + dur + 0.05);
      } catch (e) {}
    }
    function sfx(kind) {
      if (kind === 'hit') { tone(90, .4, 'sawtooth', .12); tone(55, .6, 'sine', .1); }
      else if (kind === 'flash') { tone(320, .25, 'triangle', .05); tone(160, .4, 'sine', .05); }
      else if (kind === 'beat') { tone(220, .6, 'sine', .05); tone(110, .9, 'sine', .04); }
    }
    function bgmStart() {
      try {
        if (window.AudioSystem && window.AudioSystem.playBgm) window.AudioSystem.playBgm('ch8_result', { volume: 0.42, fade: 0.6 });
      } catch (e) {}
    }
    function bgmStop() {
      try {
        if (window.AudioSystem && window.AudioSystem.playBgm) window.AudioSystem.playBgm(C.bgmEnd, { volume: C.bgmEnd === 'ch8_result' ? 0.55 : 0.45, fade: 0.8 });
      } catch (e) {}
    }

    // v33.31 GC 优化：颜色字符串前缀预生成，避免 drawFx 每帧为每粒子拼接 'rgba(...)'。
    var _colorPrefix = {
      '232,196,106': 'rgba(232,196,106,',
      '224,110,50': 'rgba(224,110,50,',
      '200,190,170': 'rgba(200,190,170,'
    };
    function newP() {
      var w = cv.width, h = cv.height, t = C.pType;
      var c = t === 'names' || t === 'motes' ? '232,196,106' : t === 'ember' ? '224,110,50' : '200,190,170';
      return {
        x: Math.random() * w, y: Math.random() * h,
        vx: (Math.random() - .5) * (t === 'names' ? .6 : .4),
        vy: -(0.2 + Math.random() * (t === 'ash' ? .9 : .6)),
        r: t === 'names' ? 1.5 + Math.random() * 2 : .8 + Math.random() * 2.2,
        a: Math.random(), life: Math.random() * Math.PI * 2,
        c: c, cp: _colorPrefix[c]           // cp = rgba 前缀，drawFx 只拼 alpha 尾
      };
    }
    function spawnParticles(type) {
      C.pType = type || 'ash'; C.particles = [];
      C._shadowOn = (C.pType === 'names' || C.pType === 'motes');
      var n = C.pType === 'names' ? 70 : C.pType === 'motes' ? 55 : 44;
      for (var i = 0; i < n; i++) C.particles.push(newP());
    }
    function drawFx() {
      cx.clearRect(0, 0, cv.width, cv.height);
      if (!C.particles.length) return;
      for (var i = 0; i < C.particles.length; i++) {
        var p = C.particles[i];
        p.x += p.vx; p.y += p.vy; p.life += .03;
        if (p.y < -10 || p.x < -10 || p.x > cv.width + 10) { C.particles[i] = newP(); continue; }
        var al = (Math.round((.25 + .45 * Math.abs(Math.sin(p.life))) * 100) / 100);
        cx.beginPath(); cx.arc(p.x, p.y, p.r, 0, 7);
        cx.fillStyle = p.cp + al + ')';
        if (C._shadowOn) { cx.shadowBlur = 12; cx.shadowColor = p.cp + '.8)'; }
        cx.fill(); cx.shadowBlur = 0;
      }
    }
    function fxLoop() {
      if (!CTX || CTX !== C) return;
      if (C.running && !C.paused) drawFx();
      C.rafFx = requestAnimationFrame(fxLoop);
    }
    function clearSubs() {
      var box = $('cg-subs'); if (box) box.innerHTML = '';
      C.lineTimers.forEach(function (t) {
        try { if (t.type === 'int') clearInterval(t.id); else clearTimeout(t.id); } catch (e) {}
      });
      C.lineTimers = [];
    }
    function typeSub(el, text) {
      el.textContent = '';
      var caret = document.createElement('span'); caret.className = 'cg-caret'; el.appendChild(caret);
      var i = 0, speed = Math.max(24, Math.min(55, 1100 / text.length));
      var t = setInterval(function () {
        if (i >= text.length) { clearInterval(t); if (caret.parentNode) caret.parentNode.removeChild(caret); return; }
        caret.insertAdjacentText('beforebegin', text.charAt(i++));
      }, speed);
      C.lineTimers.push({ type: 'int', id: t });
    }
    function addSub(l) {
      var box = $('cg-subs'); if (!box) return;
      var d = document.createElement('div');
      d.className = 'cg-sub' + (l.narr ? ' cg-narr' : '') + (l.beat ? ' cg-beat' : '');
      if (l.who) {
        var nm = document.createElement('span');
        nm.className = 'cg-name ' + (l.color || 'misc'); nm.textContent = l.who; d.appendChild(nm);
      }
      box.appendChild(d);
      if (l.beat) { d.textContent = l.text; d.classList.add('cg-show'); sfx('beat'); }
      else typeSub(d, l.text || '');
      requestAnimationFrame(function () { d.classList.add('cg-show'); });
    }
    function scheduleShotLines(s, passed) {
      s.lines.forEach(function (l) {
        if (l.at <= (passed || 0)) return;
        var t = setTimeout(function () {
          if (!C.running || C.paused || CTX !== C) return;
          addSub(l);
        }, l.at - (passed || 0));
        C.lineTimers.push({ type: 'timeout', id: t });
      });
    }
    function playShot(idx) {
      if (CTX !== C) return;
      var s = C.shots[idx];
      if (!s) { finish(); return; }
      C.cur = idx; clearSubs();
      var next = C.back, prev = C.front;
      next.className = ''; next.src = ART + s.img;
      next.style.setProperty('--dur', s.dur + 'ms');
      void next.offsetWidth;
      next.classList.add('cg-on', s.move);
      prev.classList.remove('cg-on');
      C.front = next; C.back = prev;
      var grade = $('cg-grade');
      if (grade) grade.className = 'cg-grade' + (s.grade ? ' ' + s.grade : '');
      spawnParticles(s.particle);
      var cc = $('cg-chapter');
      if (s.chapter && cc) {
        $('cg-chapter-act').textContent = s.chapter.act;
        $('cg-chapter-ttl').textContent = s.chapter.ttl;
        $('cg-chapter-ln').textContent = s.chapter.ln;
        cc.classList.add('cg-show');
        var cht = setTimeout(function () { if (cc) cc.classList.remove('cg-show'); }, 2600);
        C.lineTimers.push({ type: 'timeout', id: cht });
        tone(196, 1.2, 'sine', .05);
      } else if (cc) cc.classList.remove('cg-show');
      if (s.shake) {
        var f = $('cg-frame');
        var st = setTimeout(function () {
          if (!f || CTX !== C) return;
          f.classList.add('cg-shake');
          var st2 = setTimeout(function () { if (f) f.classList.remove('cg-shake'); }, 520);
          C.lineTimers.push({ type: 'timeout', id: st2 });
          sfx('hit');
        }, 1500);
        C.lineTimers.push({ type: 'timeout', id: st });
      }
      if (s.flash) {
        var fl = $('cg-flash');
        var ft = setTimeout(function () {
          if (!fl || CTX !== C) return;
          fl.classList.add('go');
          var ft2 = setTimeout(function () { if (fl) fl.classList.remove('go'); }, 650);
          C.lineTimers.push({ type: 'timeout', id: ft2 });
          sfx('flash');
        }, s.dur * .55);
        C.lineTimers.push({ type: 'timeout', id: ft });
      }
      scheduleShotLines(s, 0);
      C.shotStart = performance.now();
      clearTimeout(C.timer);
      C.timer = setTimeout(function () { if (C.running && !C.paused && CTX === C) playShot(idx + 1); }, s.dur);
    }
    function loop(now) {
      if (CTX !== C) return;
      if (C.running && !C.paused) {
        var before = 0;
        for (var i = 0; i < C.cur; i++) before += C.shots[i].dur;
        var elapsed = before + (now - C.shotStart);
        var frac = Math.min(1, (now - C.shotStart) / C.shots[C.cur].dur);
        var segs = $('cg-progress').children;
        for (var j = 0; j < segs.length; j++) {
          var w = j < C.cur ? '100%' : (j === C.cur ? Math.round(frac * 100) + '%' : '0%');
          if (C._segW[j] !== w) { segs[j].firstElementChild.style.width = w; C._segW[j] = w; }
        }
        var sec = Math.floor(elapsed / 1000);
        if (sec !== C._lastSec) {
          $('cg-time').textContent = pad2(Math.floor(sec / 60)) + ':' + pad2(sec % 60);
          C._lastSec = sec;
        }
      }
      C.rafUi = requestAnimationFrame(loop);
    }
    // v33.31：两条 rAF 链分离，统一启停（旧版共用 C.raf 只能取消其一）。
    function startLoops() {
      if (!C.rafFx) C.rafFx = requestAnimationFrame(fxLoop);
      if (!C.rafUi) C.rafUi = requestAnimationFrame(loop);
    }
    function stopLoops() {
      if (C.rafFx) { try { cancelAnimationFrame(C.rafFx); } catch (e) {} C.rafFx = null; }
      if (C.rafUi) { try { cancelAnimationFrame(C.rafUi); } catch (e) {} C.rafUi = null; }
    }
    function start() {
      if (C.running || CTX !== C) return;
      initAudio(); bgmStart();
      var intro = $('cg-intro'); if (intro) intro.classList.add('cg-hide');
      $('cg-fadeblack').classList.remove('clear');
      setTimeout(function () { if (CTX === C) $('cg-fadeblack').classList.add('clear'); }, 50);
      C.running = true; C.paused = false;
      $('cg-btn-play').textContent = '⏸ 暂停';
      startLoops();
      setTimeout(function () { if (CTX === C) playShot(0); }, 700);
    }
    function togglePause() {
      if (!C.running || CTX !== C) return;
      C.paused = !C.paused;
      $('cg-btn-play').textContent = C.paused ? '▶ 继续' : '⏸ 暂停';
      $('cg-pause').classList.toggle('cg-show', C.paused);
      if (C.paused) {
        // 只冻结镜头计时与尚未触发的字幕，已开始的打字机继续打完（避免字幕残缺）
        clearTimeout(C.timer);
        C.lineTimers = C.lineTimers.filter(function (t) {
          if (t.type === 'int') return true;
          try { clearTimeout(t.id); } catch (e) {}
          return false;
        });
        try { if (window.AudioSystem && window.AudioSystem.toggleBgm) window.AudioSystem.toggleBgm(false); } catch (e) {}
      } else {
        var s = C.shots[C.cur], passed = performance.now() - C.shotStart;
        C.timer = setTimeout(function () { if (C.running && !C.paused && CTX === C) playShot(C.cur + 1); }, s.dur - passed);
        C.shotStart = performance.now() - passed;
        try { if (window.AudioSystem && window.AudioSystem.toggleBgm) window.AudioSystem.toggleBgm(true); } catch (e) {}
      }
    }
    function pad2(n) { return n < 10 ? '0' + n : String(n); }
    function finish() {
      if (CTX !== C || C.done) return;
      C.running = false; clearTimeout(C.timer); clearSubs();
      stopLoops(); // v33.31：片尾卡期间停止两条 rAF，避免每帧空转耗电（replay 会重启）
      var cc = $('cg-chapter'); if (cc) cc.classList.remove('cg-show');
      $('cg-outro-fin').textContent = C.outro.fin;
      $('cg-outro-verse').innerHTML = C.outro.verse;
      $('cg-outro').classList.add('cg-show');
      // 片尾卡仍在播 CG 音乐，点「继续/结束」再切回菜单曲
    }
    function finishAndClose() {
      if (CTX !== C || C.done) return;
      C.done = true; bgmStop();
      var cb = C.onDone; C.onDone = null;
      C.dispose(); // v33.31：与 cancel 共用统一清理（含 keydown，修复正常关闭泄漏）
      if (cb) { try { cb(); } catch (e) {} }
    }
    function skipShot() {
      if (!C.running || CTX !== C) return;
      if (C.paused) togglePause();
      playShot(C.cur + 1);
    }
    function replay() {
      if (CTX !== C) return;
      $('cg-outro').classList.remove('cg-show');
      C.running = true; C.paused = false; C.cur = 0;
      $('cg-btn-play').textContent = '⏸ 暂停';
      startLoops(); // v33.31：finish 停掉的两条循环在此重启
      bgmStart();
      playShot(0);
    }

    // 事件
    var segBox = $('cg-progress');
    C.shots.forEach(function () {
      var seg = document.createElement('div'); seg.className = 'cg-seg'; seg.innerHTML = '<i></i>'; segBox.appendChild(seg);
    });
    if (showIntro) $('cg-start').addEventListener('click', start);
    $('cg-btn-play').addEventListener('click', function (e) { e.stopPropagation(); togglePause(); });
    $('cg-btn-mute').addEventListener('click', function (e) {
      e.stopPropagation(); C.muted = !C.muted;
      try { if (window.AudioSystem && window.AudioSystem.toggleBgm) window.AudioSystem.setBgmVolume(C.muted ? 0 : 0.42); } catch (err) {}
      e.currentTarget.textContent = C.muted ? '🔇 静音' : '🔊 声音';
    });
    $('cg-btn-skip').addEventListener('click', function (e) { e.stopPropagation(); skipShot(); });
    $('cg-btn-close').addEventListener('click', function (e) { e.stopPropagation(); finishAndClose(); });
    $('cg-next').addEventListener('click', function (e) { e.stopPropagation(); finishAndClose(); });
    $('cg-again').addEventListener('click', function (e) { e.stopPropagation(); replay(); });
    $('cg-frame').addEventListener('click', function () { if (C.running) skipShot(); });
    C.onKey = function (e) {
      if (CTX !== C) return;
      if (e.code === 'Space') { e.preventDefault(); if (!C.running) { if ($('cg-intro')) start(); } else togglePause(); }
      else if (e.code === 'ArrowRight') skipShot();
      else if (e.code === 'Escape') finishAndClose();
    };
    window.addEventListener('keydown', C.onKey);
    // v33.31 统一清理：正常关闭(finishAndClose) 与 强制取消(cancel) 共用，
    // 修复旧版「正常关闭只移除 resize、漏掉 keydown → 每次关闭泄漏整棵 CG 实例」。
    C._extraCleanup = function () { window.removeEventListener('keydown', C.onKey); };
    C.dispose = function () {
      stopLoops();
      try { cancelAnimationFrame(C.raf); } catch (e) {} // 兼容旧 rAF 句柄
      clearTimeout(C.timer);
      clearSubs();
      window.removeEventListener('resize', C.onResize);
      if (C._extraCleanup) C._extraCleanup();
      if (C.actx) { try { C.actx.close(); } catch (e) {} C.actx = null; } // 关闭 AudioContext，避免线程资源泄漏
      if (C.root.parentNode) C.root.parentNode.removeChild(C.root);
      C.particles = []; C.lineTimers = [];
      if (CTX === C) CTX = null;
    };
    if (!showIntro) start();
    return C;
  }

  function cancel() {
    if (!CTX) return;
    var C = CTX;
    try { if (window.AudioSystem && window.AudioSystem.playBgm) window.AudioSystem.playBgm(C.bgmEnd, { volume: C.bgmEnd === 'ch8_result' ? 0.55 : 0.45, fade: 0.5 }); } catch (e) {}
    var cb = C.onDone; C.onDone = null;
    C.done = true;
    if (typeof C.dispose === 'function') C.dispose();
    else {
      // 兜底：兼容任何未走到新 dispose 的实例
      try { cancelAnimationFrame(C.raf); } catch (e) {}
      clearTimeout(C.timer);
      window.removeEventListener('resize', C.onResize);
      if (C._extraCleanup) C._extraCleanup();
      if (C.root.parentNode) C.root.parentNode.removeChild(C.root);
      CTX = null;
    }
    if (cb) { try { cb(); } catch (e) {} }
  }

  global.StoryCG = {
    SHOTS: SHOTS,
    ACT_INFO: ACT_INFO,
    play: play,
    cancel: cancel,
    isPlaying: function () { return !!CTX; },
    currentAct: function () { return CTX ? CTX.act : 0; }
  };
})(window);
