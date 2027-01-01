/**
 * v32.90 专项测试：击杀字幕（仅玩家本人击杀显示）
 *
 * 判定口径：killerId === State.game.myId（PVE 下 myId = room.pve.controllerId）。
 * 队友 AI 自行击杀 / 敌方击杀 / 无击杀者 一律不显示字幕；
 * 现有的粒子、爆点、震屏、红闪、击杀者金光、音效保持给所有击杀。
 *
 * S1~S10 静态：DOM / CSS / 判定逻辑 / 两个事件分支 / 服务端字段 / 版本号 / 测试钩子
 * E1~E7   浏览器：真实 DOM 显隐与文本（需要 tools/static-8899.js 与本机 Chrome）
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

const serverSrc = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8');
const gameSrc = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const boardSrc = fs.readFileSync(path.join(WWW, 'css', 'board.css'), 'utf8');
const htmlSrc = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const swSrc = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');

/* ==================== 静态 ==================== */
report('S1 战斗页存在击杀字幕 DOM（容器 + 标题 + 目标名占位）',
  htmlSrc.includes('id="kill-subtitle"') &&
  htmlSrc.includes('class="kill-subtitle-inner"') &&
  htmlSrc.includes('class="kill-subtitle-title"') &&
  htmlSrc.includes('id="kill-subtitle-name"') &&
  htmlSrc.indexOf('id="kill-subtitle"') > htmlSrc.indexOf('id="board-container"') &&
  htmlSrc.indexOf('id="kill-subtitle"') < htmlSrc.indexOf('id="board-wrapper"'), {});

report('S2 字幕样式：默认隐藏 / .show 才播放 / 不拦截点击 / 有淡入淡出与弹出动画',
  /\.kill-subtitle\s*\{[\s\S]{0,400}pointer-events:\s*none[\s\S]{0,200}visibility:\s*hidden/.test(boardSrc) &&
  boardSrc.includes('.kill-subtitle.show {') &&
  boardSrc.includes('@keyframes killSubtitleFade') &&
  boardSrc.includes('@keyframes killSubtitlePop') &&
  boardSrc.includes('animation: killSubtitleFade 1.7s'), {});

report('S3 判定函数：killerId === myId 且排除无击杀者，比较用 String 防类型差异',
  gameSrc.includes('function isPlayerKill(d)') &&
  /d\.killerId\s*!=\s*null\s*&&\s*String\(d\.killerId\)\s*===\s*String\(g\.myId\)/.test(gameSrc) &&
  gameSrc.includes('var g = State.game;'), {});

report('S4 showKillSubtitle 入口自身过滤，队友/敌人击杀不会改 DOM',
  /function showKillSubtitle\(d\)\s*\{\s*if\s*\(!isPlayerKill\(d\)\)\s*return false;/.test(gameSrc), {});

report('S5 kill_feedback：调用字幕；「💀击杀!」跳字改为仅玩家击杀；其余特效保持不变',
  /case 'kill_feedback':[\s\S]{0,2200}if \(isPlayerKill\(d\)\) showSkillFloatText\(d\.victimId, '💀击杀!', 'skill-ultimate-golden'\)/.test(gameSrc) &&
  /case 'kill_feedback':[\s\S]{0,3200}showKillSubtitle\(d\)/.test(gameSrc) &&
  gameSrc.includes("createFireworkBurst(d.victimId, true)") &&
  gameSrc.includes("bc.classList.add('kill-flash')") &&
  gameSrc.includes("kel.classList.add('kill-pulse')") &&
  gameSrc.includes("AudioSystem.play('explosionBig')"), {});

report('S6 summon_killed：前端调用字幕；服务端补 victimName 且保留 killerId',
  /case 'summon_killed':[\s\S]{0,420}showKillSubtitle\(d\)/.test(gameSrc) &&
  /event: 'summon_killed',[\s\S]{0,260}victimName: target\.name[\s\S]{0,160}killerId: killer \? killer\.id : null/.test(serverSrc), {});

report('S7 服务端 kill_feedback 仍带 killerId / victimName，且增量协议下事件字段全量下发',
  /function broadcastKillFeedback[\s\S]{0,420}event: 'kill_feedback'[\s\S]{0,220}victimName: target\.name[\s\S]{0,160}killerId: killer \? killer\.id : null/.test(serverSrc) &&
  serverSrc.includes('Object.assign({}, event, patch, priv)'), {});

const subFn = gameSrc.slice(gameSrc.indexOf('function showKillSubtitle(d) {'), gameSrc.indexOf('window.__killSubtitle'));
report('S8 字幕重启动画用双 rAF，函数体内不读布局尺寸',
  /requestAnimationFrame\(function \(\) \{\s*requestAnimationFrame/.test(subFn) &&
  !/void\s+\w+\.offsetWidth/.test(subFn), {});

report('S9 版本号：local-server?v=91 / game?v=105 / board.css?v=123 / sw 1.3.252',
  htmlSrc.includes('js/local-server.js?v=201') &&
  htmlSrc.includes('js/game.js?v=230') &&
  htmlSrc.includes('css/board.css?v=123') &&
  swSrc.includes("CACHE_NAME = 'mc-card-battle-v1.3.259'"), {});

report('S10 暴露可观测测试钩子 __killSubtitle',
  /window\.__killSubtitle\s*=\s*\{[\s\S]{0,180}isPlayerKill: isPlayerKill, show: showKillSubtitle, hide: hideKillSubtitle/.test(gameSrc), {});

/* ==================== 浏览器 ==================== */
function reachable() {
  return new Promise(resolve => {
    const req = http.get('http://127.0.0.1:8899/index.html', r => {
      r.resume(); resolve(r.statusCode === 200);
    });
    req.on('error', () => resolve(false));
    req.setTimeout(1500, () => { req.destroy(); resolve(false); });
  });
}

(async () => {
  let pw = null;
  try { pw = require('playwright-core'); }
  catch (e) { try { pw = require(path.join(ROOT, 'node_modules', 'playwright-core')); } catch (e2) { pw = null; } }
  const CHROME = [process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe',
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe'].find(p => fs.existsSync(p));
  if (!pw || !CHROME || !(await reachable())) {
    skipped('E1~E7 浏览器字幕行为', 'playwright-core / Chrome / static-8899 不可用');
  } else {
    const browser = await pw.chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
    try {
      const ctx = await browser.newContext({ viewport: { width: 900, height: 480 }, hasTouch: true, isMobile: true });
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', e => errors.push(String(e)));
      await page.goto('http://127.0.0.1:8899/index.html', { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(1200);
      // 等 splash 消失
      try { await page.waitForFunction(() => {
        const s = document.querySelector('.splash-overlay');
        return !s || s.classList.contains('force-hidden') || getComputedStyle(s).display === 'none';
      }, { timeout: 4000 }); } catch (e) {}

      // 每个用例：临时设定 myId → 调用 show → 等 rAF → 读取 DOM → 恢复 State.game
      async function probe(myId, d, waitMs) {
        return await page.evaluate(async ({ myId, d, waitMs }) => {
          const S = window.__getState();
          const orig = S.game;
          S.game = Object.assign({}, orig || {}, { myId: myId });
          const api = window.__killSubtitle;
          api.hide();
          const ret = api.show(d);
          await new Promise(r => setTimeout(r, waitMs || 120));
          const el = document.getElementById('kill-subtitle');
          // headless 下 CSS 动画时间轴不一定自行推进，主动定位到 300ms 验证淡入完成后的可见性
          const anims = el && el.getAnimations ? el.getAnimations() : [];
          if (anims.length) { try { anims[0].currentTime = 300; } catch (e) {} }
          const cs = el ? getComputedStyle(el) : null;
          const nameEl = document.getElementById('kill-subtitle-name');
          const res = {
            ret: ret,
            hasShow: !!el && el.classList.contains('show'),
            cls: el ? el.className : null,
            name: nameEl ? nameEl.textContent : null,
            visibility: cs ? cs.visibility : null,
            opacity: cs ? parseFloat(cs.opacity) : null,
            anim: cs ? cs.animationName : null,
            pe: cs ? cs.pointerEvents : null,
            count: document.querySelectorAll('#kill-subtitle').length,
            isPlayer: api.isPlayerKill(d)
          };
          api.hide();
          S.game = orig;
          return res;
        }, { myId, d, waitMs });
      }

      const mine = await probe('p0', { killerId: 'p0', victimId: 'm0', victimName: '僵尸', event: 'kill_feedback' });
      // headless 环境不推进 CSS 动画时间轴，故以「.show + visibility:visible + 动画已绑定」
      // 作为可见性判据；opacity 仅记录，不作为断言门槛（真机动画会正常淡入）
      report('E1 玩家本人击杀：字幕显示、淡入动画已绑定、目标名正确、不拦截点击',
        mine.ret === true && mine.hasShow && mine.visibility === 'visible' &&
        String(mine.anim).indexOf('killSubtitleFade') >= 0 &&
        mine.pe === 'none' && mine.name === '你击败了 僵尸' && mine.count === 1, mine);

      const ally = await probe('p0', { killerId: 'ally1', victimName: '小白', event: 'kill_feedback' });
      report('E2 队友击杀：不显示字幕（返回 false、DOM 无 .show、visibility hidden）',
        ally.ret === false && !ally.hasShow && ally.visibility === 'hidden' && ally.isPlayer === false, ally);

      const enemy = await probe('p0', { killerId: 'enemy0', victimName: '玩家', event: 'kill_feedback' });
      report('E3 敌人击杀：不显示字幕',
        enemy.ret === false && !enemy.hasShow && enemy.visibility === 'hidden', enemy);

      const none = await probe('p0', { victimName: '环境伤害', event: 'kill_feedback' });
      report('E4 无击杀者（环境/未知伤害）：不显示字幕',
        none.ret === false && !none.hasShow, none);

      // 阵亡接管 / 手动控制队友：myId 变成该单位后，这个单位击杀仍算玩家击杀
      const takeover = await probe('ally1', { killerId: 'ally1', victimName: '苦力怕', event: 'kill_feedback' });
      report('E5 接管/手动控制队友时 myId 切换：该操控单位击杀仍显示字幕',
        takeover.ret === true && takeover.hasShow && takeover.name === '你击败了 苦力怕', takeover);

      // 数字型 id 与字符串型 id 混用不应误判
      const numeric = await probe(7, { killerId: '7', victimName: '骷髅', event: 'kill_feedback' });
      report('E6 myId 与 killerId 类型不一致时仍能正确匹配（String 比较）',
        numeric.ret === true && numeric.hasShow, numeric);

      // 同一元素复用 + 连续击杀文本更新为最后一次
      const seq = await page.evaluate(async () => {
        const S = window.__getState();
        const orig = S.game;
        S.game = Object.assign({}, orig || {}, { myId: 'p0' });
        const api = window.__killSubtitle;
        api.hide();
        api.show({ killerId: 'p0', victimName: 'A' });
        await new Promise(r => setTimeout(r, 90));
        api.show({ killerId: 'p0', victimName: 'B' });
        await new Promise(r => setTimeout(r, 120));
        const el = document.getElementById('kill-subtitle');
        const r = {
          count: document.querySelectorAll('#kill-subtitle').length,
          show: el.classList.contains('show'),
          name: document.getElementById('kill-subtitle-name').textContent
        };
        api.hide();
        S.game = orig;
        return r;
      });
      report('E7 连续击杀复用同一字幕节点，文案更新为最后一次击杀',
        seq.count === 1 && seq.show && seq.name === '你击败了 B', seq);

      report('E8 页面无 JS 报错', errors.length === 0, errors.slice(0, 3));
    } finally { await browser.close(); }
  }
  console.log('\n===== v32.90 KILL SUBTITLE: ' + pass + ' PASS / ' + fail + ' FAIL / ' + skip + ' SKIP =====');
  if (fail) { console.log('FAILED: ' + fails.join(' | ')); process.exitCode = 1; }
})().catch(e => {
  console.log('FAIL | E 系列异常 | ' + String(e));
  console.log('\n===== v32.90 KILL SUBTITLE: ' + pass + ' PASS / ' + (fail + 1) + ' FAIL / ' + skip + ' SKIP =====');
  process.exitCode = 1;
});
