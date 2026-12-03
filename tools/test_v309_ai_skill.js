// v30.9 headless 实测：AI多使用技能（技能阶段上移至普攻/卡牌之前）
// 观察通道：JSON.parse 间谍（离线 FakeWebSocket 消息全部经 JSON.parse）
// 运行前置：python -m http.server 8899 --bind 127.0.0.1 (cwd = mobile-app/www)
const pw = require('C:/Users/admin/.workbuddy/binaries/node/workspace/node_modules/playwright-core');

const CHROME = 'C:/Users/admin/.agent-browser/browsers/chrome-154.0.8037.57/chrome.exe';
const BASE = 'http://127.0.0.1:8899/index.html';
const results = [];
function report(name, pass, detail) {
  results.push({ name, pass, detail });
  console.log((pass ? 'PASS' : 'FAIL') + ' | ' + name + (detail ? ' | ' + detail : ''));
}

async function startMatch(page) {
  await page.evaluate(() => {
    localStorage.setItem('mc_characters', JSON.stringify(['steve', 'alex', 'golem_golden', 'evoker', 'piglin_priest', 'blood_abyss', 'a_camp', 'wither', 'entity303']));
  });
  await page.reload({ waitUntil: 'load' });
  await page.waitForTimeout(2500);
  await page.evaluate(() => { window.selectMode('1v1', null); });
  await page.waitForTimeout(400);
  await page.evaluate(() => { window.selectMap('random', null); });
  await page.waitForTimeout(400);
  await page.click('.character-card[data-char-id="wither"]');
  await page.waitForTimeout(300);
  await page.evaluate(() => { window.confirmCharacter(); });
  await page.waitForTimeout(250);
  // 挂 JSON.parse 间谍（在 startGame 前，捕获 game_start + 所有 game_state）
  await page.evaluate(() => {
    if (!window.__spyInstalled) {
      window.__spyInstalled = true;
      window.__events = [];   // {ev, pid, sid}
      window.__logs = [];     // 新日志行
      window.__myId = null;
      window.__aiChar = null;
      const _orig = JSON.parse;
      JSON.parse = function (s, r) {
        const m = _orig.call(JSON, s, r);
        try {
          if (m && typeof m === 'object' && m.type && m.data) {
            if (m.type === 'game_start') {
              window.__events.push({ ev: 'game_start' });
              const ai = (m.data.players || []).find(p => p.isAI);
              window.__aiChar = ai && ai.character ? ai.character.id : null;
              const me = (m.data.players || []).find(p => !p.isAI);
              window.__myId = me ? me.id : null;
            }
            if (m.type === 'game_update' && m.data) {
              // 实际结构：{type:'game_update', event:'xxx', data:{...}}
              const d = m.data.data || {};
              if (m.data.event === 'skill_used') {
                window.__events.push({ ev: 'skill_used', pid: d.playerId, sid: d.skillId });
              }
              if (Array.isArray(d.players) && d.players.length) {
                const ai = d.players.find(p => p.isAI);
                if (ai) window.__aiChar = ai.characterId || (ai.character && ai.character.id) || window.__aiChar;
                const me = d.players.find(p => !p.isAI);
                if (me) window.__myId = me.id;
              }
              if (Array.isArray(d.log)) {
                d.log.slice(-5).forEach(l => { if (l && l.message) window.__logs.push(l.message); });
                if (window.__logs.length > 800) window.__logs.splice(0, window.__logs.length - 800);
              }
            }
          }
        } catch (e) { /* ignore */ }
        return m;
      };
    } else {
      window.__events = [];
      window.__logs = [];
    }
  });
  await page.evaluate(() => { window.startGame(true); });
  await page.waitForSelector('#skills-bar .skill-btn, #ult-slot .skill-btn', { timeout: 15000 });
  // 玩家每2.5秒结束回合
  await page.evaluate(() => {
    if (window.__endTimer) clearInterval(window.__endTimer);
    window.__endTimer = setInterval(() => { try { window.endTurn(); } catch (e) {} }, 2500);
  });
  await page.waitForTimeout(75000);
  await page.evaluate(() => { if (window.__endTimer) clearInterval(window.__endTimer); });
  return await page.evaluate(() => ({
    aiChar: window.__aiChar,
    myId: window.__myId,
    events: window.__events,
    logs: window.__logs.slice(-120)
  }));
}

(async () => {
  const browser = await pw.chromium.launch({
    executablePath: CHROME, headless: true,
    args: ['--no-sandbox', '--disable-gpu', '--window-size=430,932']
  });
  const ctx = await browser.newContext({ viewport: { width: 430, height: 932 } });
  const page = await ctx.newPage();
  const pageErrors = [];
  page.on('pageerror', e => pageErrors.push(String(e)));

  await page.goto(BASE, { waitUntil: 'load', timeout: 15000 });

  // ===== 两局聚合 =====
  let allAiSkills = [], allLogs = [], aiChars = [];
  for (let g = 0; g < 2; g++) {
    try {
      const r = await startMatch(page);
      aiChars.push(r.aiChar);
      const aiSkills = r.events.filter(e => e.ev === 'skill_used' && e.pid !== r.myId);
      allAiSkills = allAiSkills.concat(aiSkills);
      allLogs = allLogs.concat(r.logs);
      console.log('-- 局' + (g + 1) + '：AI角色=' + r.aiChar + '，AI技能事件=' + aiSkills.length + ' (' + aiSkills.map(s => s.sid).join(',') + ')');
    } catch (e) {
      report('对局' + (g + 1) + '流程', false, e.message.slice(0, 120));
    }
  }

  const skillSet = Array.from(new Set(allAiSkills.map(s => s.sid)));
  report('① 两局均正常开局', aiChars.length >= 1 && aiChars.every(c => !!c), 'AI角色=' + aiChars.join(','));
  report('② AI释放技能≥4次(两局合计)', allAiSkills.length >= 4, '合计=' + allAiSkills.length + '，技能=' + skillSet.join(','));
  report('③ 技能多样性≥2种', skillSet.length >= 2, skillSet.join(','));
  const skillLogLines = allLogs.filter(l => /发动【|【横扫】|【凋灵之首】|【冲撞】|【血镰】|【瞬身刀】|尖牙|恼鬼|开启【|代码空间|乱流/.test(l));
  report('④ 日志佐证技能使用', skillLogLines.length >= 3, '样例：' + skillLogLines.slice(0, 4).join(' | ').slice(0, 200));
  report('⑤ 无页面报错', pageErrors.length === 0, pageErrors.slice(0, 2).join(' | ').slice(0, 150));

  await browser.close();
  const fails = results.filter(r => !r.pass).length;
  console.log('\n==== v30.9 AI技能测试: ' + (results.length - fails) + '/' + results.length + ' 通过 ====');
  process.exit(fails > 0 ? 1 : 0);
})().catch(e => { console.error('FATAL', e); process.exit(1); });
