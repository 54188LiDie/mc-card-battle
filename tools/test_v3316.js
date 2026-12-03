/**
 * v33.16 专项测试
 *  需求：手机战斗界面 UI 不要挡住地图，尽量扩大地图显示大小
 *  1) 静态：cellSize 上限放宽、pad 收紧、board-wrapper/左右栏动态对齐 HUD、底栏横排媒体查询
 *  2) 运行时（e2e）：真实战斗态下测量多视口棋盘占比 + 遮挡检测
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const WWW = path.join(ROOT, 'mobile-app', 'www');
let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name + '  ' + (detail !== undefined ? JSON.stringify(detail) : '')); }
}

const gameSrc = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const bvCss = fs.readFileSync(path.join(WWW, 'css', 'battle-v3.css'), 'utf8');

/* ================= 静态：尺寸与遮挡修复 ================= */
report('MAP1 cellSize 上限放宽到 64',
  gameSrc.includes('Math.min(cellSize, 64)'));
report('MAP2 地图呼吸空间 pad 收紧到 8',
  /const pad = 8;/.test(gameSrc));
report('MAP3 board-wrapper 按实测 HUD 高度动态对齐 top/bottom',
  gameSrc.includes('_bwEl.style.top') && gameSrc.includes('_bwEl.style.bottom') &&
  gameSrc.includes('dims.th') && gameSrc.includes('dims.bh'));
report('MAP4 左右信息栏 top 动态对齐顶栏（修复顶栏遮挡面板）',
  gameSrc.includes('right.style.top = topVal') && gameSrc.includes('left.style.top = topVal'));
report('MAP5 手机横屏地图最大化媒体查询（≤620px）',
  /@media \(orientation: landscape\) and \(max-height: 620px\)/.test(bvCss));
report('MAP6 底栏操作按钮横排（flex-direction: row）',
  /max-height: 620px\)[\s\S]*?\.action-buttons \{ flex-direction: row/.test(bvCss));
report('MAP7 技能 UI 尺寸保持不变（620px 块不再压缩技能/手牌）',
  !/\.hand-area \.card \{ height: 54px/.test(bvCss) &&
  !/\.skill-btn \{ height: 48px/.test(bvCss) &&
  !/\.ult-slot \.skill-btn\.ultimate \{ height: 54px/.test(bvCss) &&
  bvCss.includes('.skill-btn { height: 52px; min-width: 50px') &&
  bvCss.includes('.ult-slot .skill-btn.ultimate { height: 58px'));
report('MAP9 血条文字 flex 居中仍在（v33.14 约定）',
  /#game-screen \.player-hp-text \{[\s\S]*?display: flex;/.test(bvCss));
report('MAP10 语法：game.js 无 isMobile 硬编码回归',
  !gameSrc.includes('const isMobile = window.innerWidth < 768'));

/* ============ 新需求：去掉不透明矩形框，让屏幕中间留最大空间给地图 ============ */
report('G1 顶栏不透明实底已去除（透明渐变、无硬边框/阴影）',
  /#game-screen \.battle-top \{[\s\S]*?background: linear-gradient\(to bottom/.test(bvCss) &&
  !/#game-screen \.battle-top \{[\s\S]{0,500}background: #0d0d1a/.test(bvCss) &&
  /#game-screen \.battle-top \{[\s\S]{0,600}border-bottom: none/.test(bvCss) &&
  /#game-screen \.battle-top \{[\s\S]{0,600}box-shadow: none/.test(bvCss));
report('G2 底栏不透明实底已去除（透明渐变、无硬边框/阴影）',
  /#game-screen \.battle-bottom \{[\s\S]*?background: linear-gradient\(to top/.test(bvCss) &&
  !/#game-screen \.battle-bottom \{[\s\S]{0,600}background: #0d0d1a/.test(bvCss) &&
  /#game-screen \.battle-bottom \{[\s\S]{0,600}border-top: none/.test(bvCss) &&
  /#game-screen \.battle-bottom \{[\s\S]{0,600}box-shadow: none/.test(bvCss));
report('G3 玩家面板改半透明圆角卡片（通用/自己/Boss 均无实底）',
  /#game-screen \.player-panel \{[\s\S]*?background: rgba\(20, 20, 40, 0\.62\)/.test(bvCss) &&
  /#game-screen \.boss-slot \.player-panel \{[\s\S]*?background: rgba\(42, 12, 24, 0\.66\)/.test(bvCss) &&
  /#game-screen \.self-slot \.player-panel \{[\s\S]*?background: rgba\(20, 28, 50, 0\.7\)/.test(bvCss));
report('G4 回合信息胶囊改半透明（非不透明块）',
  /#game-screen \.battle-top-center \.turn-info \{[\s\S]*?background: rgba\(16, 16, 32, 0\.66\)/.test(bvCss));
report('G5 血条文字 flex 居中保留（透明化不引入新偏移）',
  /#game-screen \.player-hp-text \{[\s\S]*?display: flex;[\s\S]*?align-items: center;[\s\S]*?justify-content: center;/.test(bvCss));

/* ================= 运行时 e2e ================= */
let pw = null;
try { pw = require('playwright-core'); } catch (e) { try { pw = require(path.join(ROOT, 'node_modules', 'playwright-core')); } catch (e2) { pw = null; } }
const CHROME = [process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(p => p && fs.existsSync(p));

async function reachable() {
  try { const r = await fetch('http://127.0.0.1:8899/index.html'); return r.ok; } catch (e) { return false; }
}

const PROBE = `(() => {
  const pick = sel => { const el = document.querySelector(sel); if (!el) return null; const b = el.getBoundingClientRect(); const cs = getComputedStyle(el); return { w:+b.width.toFixed(1), h:+b.height.toFixed(1), oh: el.offsetHeight, top:+b.top.toFixed(1), bottom:+b.bottom.toFixed(1), left:+b.left.toFixed(1), right:+b.right.toFixed(1), bg: cs.backgroundColor, bgImg: cs.backgroundImage, mask: cs.maskImage || cs.webkitMaskImage || 'none', blur: cs.backdropFilter || cs.webkitBackdropFilter || 'none' }; };
  return { W: innerWidth, H: innerHeight, top: pick('#game-screen .battle-top'), bot: pick('#game-screen .battle-bottom'),
    left: pick('#game-screen .battle-left'), right: pick('#game-screen .battle-right'), board: pick('#game-board'),
    skill: pick('#game-screen .skill-btn:not(.ultimate)'), ult: pick('#game-screen .ult-slot .skill-btn.ultimate') };
})()`;

(async () => {
  if (!pw || !CHROME || !(await reachable())) {
    report('RT0 e2e 跳过（playwright/Chrome/静态服务器不可用）', true);
  } else {
    const browser = await pw.chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
    try {
      const VPS = [
        { w: 860, h: 420, minPct: 60 },
        { w: 640, h: 360, minPct: 52 },
        { w: 960, h: 540, minPct: 60 }
      ];
      for (const vp of VPS) {
        const ctx = await browser.newContext({ viewport: { width: vp.w, height: vp.h }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
        const page = await ctx.newPage();
        await page.goto('http://127.0.0.1:8899/index.html', { waitUntil: 'domcontentloaded' });
        await page.waitForTimeout(1200);
        await page.evaluate(() => { window.__gosSkipStory = true; window.PVE.resetSave(); window.PVE.enter(); window.PVE.closeModal(); });
        await page.waitForTimeout(300);
        await page.evaluate(() => { window.__game.game = { board: null, players: [], myHand: [], log: [] }; });
        await page.evaluate(() => window.PVE.startStage('1-1'));
        for (let i = 0; i < 60; i++) {
          const ok = await page.evaluate(() => { const x = window.__pveBattleInfo && window.__pveBattleInfo(); return !!(x && x.mode === 'pve' && x.players && x.players.length); });
          if (ok) break;
          await page.waitForTimeout(200);
        }
        await page.waitForTimeout(700);
        const r = await page.evaluate(PROBE);
        const tag = vp.w + 'x' + vp.h;
        const pct = r.board ? (r.board.h / r.H * 100) : 0;
        report('RT ' + tag + ' 棋盘占屏高 ≥' + vp.minPct + '%', pct >= vp.minPct, { pct: pct.toFixed(1) });
        // 遮挡检测：棋盘底边不超过底栏顶边；棋盘顶边不低于顶栏底边
        const noBottomCover = r.board && r.bot && r.board.bottom <= r.bot.top + 1;
        const noTopCover = r.board && r.top && r.board.top >= r.top.bottom - 1;
        report('RT ' + tag + ' 棋盘不被底栏/顶栏遮挡', noBottomCover && noTopCover,
          { boardTop: r.board && r.board.top, topBottom: r.top && r.top.bottom, boardBottom: r.board && r.board.bottom, botTop: r.bot && r.bot.top });
        // 左右栏 top 位于顶栏之下
        report('RT ' + tag + ' 左右栏不被顶栏遮挡',
          r.left && r.right && r.top && r.left.top >= r.top.bottom - 1 && r.right.top >= r.top.bottom - 1,
          { leftTop: r.left && r.left.top, rightTop: r.right && r.right.top, topBottom: r.top && r.top.bottom });
        // 技能 UI 尺寸不变（≤500px 视口：skill-btn=52px / ultimate=58px）
        if (vp.h <= 500) {
          report('RT ' + tag + ' 技能按钮尺寸不变（52px/58px，offsetHeight 排除旋转包围盒）',
            r.skill && r.ult && Math.abs(r.skill.oh - 52) <= 1 && Math.abs(r.ult.oh - 58) <= 1,
            { skillH: r.skill && r.skill.oh, ultH: r.ult && r.ult.oh });
        }
        // HUD 透明渐变：背景为 linear-gradient、无 mask、无 blur（首个视口断言一次即可）
        if (tag === '860x420') {
          report('RT HUD 顶栏透明渐变无实底框',
            r.top && r.top.bgImg && r.top.bgImg.indexOf('linear-gradient') >= 0 &&
            r.top.mask === 'none' && (r.top.blur === 'none' || r.top.blur === ''),
            { bg: r.top && r.top.bg, bgImg: r.top && r.top.bgImg, mask: r.top && r.top.mask, blur: r.top && r.top.blur });
          report('RT HUD 底栏透明渐变无实底框',
            r.bot && r.bot.bgImg && r.bot.bgImg.indexOf('linear-gradient') >= 0 &&
            r.bot.mask === 'none' && (r.bot.blur === 'none' || r.bot.blur === ''),
            { bg: r.bot && r.bot.bg, bgImg: r.bot && r.bot.bgImg, mask: r.bot && r.bot.mask, blur: r.bot && r.bot.blur });
        }
        await ctx.close();
      }
    } finally { await browser.close().catch(() => {}); }
  }

  console.log('\n===== v33.16 结果 =====');
  console.log('PASS ' + pass + ' / FAIL ' + fail + ' / TOTAL ' + (pass + fail));
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
