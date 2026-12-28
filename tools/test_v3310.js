/**
 * v33.10 专项：第二幕《村民王国》沉浸式过场 CG 嵌入剧情
 *   V  版本 bump / 资源落地
 *   C  CG 时间线：15 镜头 / 5 幕，与第八章 5 关一一对应
 *   P  剧情接线：首次进关播分幕 CG → 原对话 → BOSS CG → 战斗
 *   U  回看入口：章节完整版 / 每关单幕 / 通关结算
 * 用法: node tools/test_v3310.js
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const WWW = path.join(ROOT, 'mobile-app', 'www');

let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name + '  ' + JSON.stringify(detail === undefined ? null : detail)); }
}

const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const sw = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');
const pve = fs.readFileSync(path.join(WWW, 'js', 'pve.js'), 'utf8');
const cg = fs.readFileSync(path.join(WWW, 'js', 'story-cg.js'), 'utf8');
const cgCss = fs.readFileSync(path.join(WWW, 'css', 'story-cg.css'), 'utf8');
const pveCss = fs.readFileSync(path.join(WWW, 'css', 'pve.css'), 'utf8');
const pkg = fs.readFileSync(path.join(ROOT, 'desktop-app', 'package.json'), 'utf8');

/* ================= V 版本与资源 ================= */
report('V1 index 引入 CG 样式与脚本',
  html.includes('css/story-cg.css?v=1') && html.includes('js/story-cg.js?v=2'),
  { css: html.includes('css/story-cg.css?v=1'), js: html.includes('js/story-cg.js?v=2') });
report('V2 版本 bump（pve32 / pve.css28 / sw1.3.247 / PC34.33.0）',
  html.includes('pve.js?v=60') && html.includes('css/pve.css?v=43') &&
  sw.includes('mc-card-battle-v1.3.247') && pkg.includes('"version": "34.33.0"'));
report('V3 SW 预缓存 CG 资源',
  sw.includes('/public/js/story-cg.js') && sw.includes('/public/css/story-cg.css'));
const arts = ['01_gate_descent.jpg', '02_moat_standoff.jpg', '03_ironleg_testimony.jpg',
  '04_throne_ledger.jpg', '05_crown_collapse.jpg'];
report('V4 五张 CG 插画已入游戏资源目录',
  arts.every(a => {
    const p = path.join(WWW, 'images', 'cg8', a);
    return fs.existsSync(p) && fs.statSync(p).size > 100000;
  }) && cg.includes("var ART = 'images/cg8/'"));
report('V5 结算原声音乐已就位',
  fs.existsSync(path.join(WWW, 'music', 'bgm_ch8_result.mp3')) &&
  cg.includes("playBgm('ch8_result'"));
report('V6 CG 播放器对外 API',
  ['SHOTS:', 'ACT_INFO:', 'play: play', 'cancel: cancel', 'isPlaying:', 'currentAct:']
    .every(k => cg.includes(k)) && /global\.StoryCG\s*=/.test(cg));
report('V7 播放器样式独立作用域',
  cgCss.includes('#story-cg-root') && cgCss.includes('.cg-hud') &&
  cgCss.includes('@media(max-height:420px)') && !/^\s*body\s*\{/m.test(cgCss));

/* ================= C 时间线数据 ================= */
// 直接取源码中的纯字面量 SHOTS 做运行时断言
const shotsSrc = cg.slice(cg.indexOf('var SHOTS = ['), cg.indexOf('var ACT_INFO'));
let SHOTS = null;
try { SHOTS = eval(shotsSrc.replace(/^var SHOTS\s*=\s*/, '').replace(/;\s*$/, '')); } catch (e) {}
report('C1 SHOTS 可解析且共 15 镜头', !!SHOTS && SHOTS.length === 15,
  { parsed: !!SHOTS, n: SHOTS && SHOTS.length });
const counts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
if (SHOTS) SHOTS.forEach(s => { counts[s.act] = (counts[s.act] || 0) + 1; });
report('C2 每幕 3 镜头，恰好 5 幕',
  [1, 2, 3, 4, 5].every(a => counts[a] === 3), counts);
report('C3 每镜头都有图片/时长/字幕',
  !!SHOTS && SHOTS.every(s => arts.includes(s.img) && s.dur >= 9000 &&
    Array.isArray(s.lines) && s.lines.length >= 2 && s.lines.every(l => typeof l.text === 'string')));
report('C4 分幕过滤生效（play 按 act 筛选）',
  cg.includes("var shots = SHOTS.filter(function (s) { return !act || s.act === act; });"));
report('C5 幕一/幕五章节卡与终章字幕完整',
  !!SHOTS && SHOTS[0].chapter.act === '幕一' &&
  SHOTS.some(s => s.act === 5 && s.chapter && s.chapter.act === '幕五') &&
  SHOTS[14].lines.some(l => l.text.indexOf('我有名字了') >= 0));
report('C6 五幕 outro 文案齐备',
  [1, 2, 3, 4, 5].every(a => cg.includes(String(a) + ': { name:') && cg.includes('fin: \'幕' + ['一', '二', '三', '四', '五'][a - 1])) &&
  cg.includes("fin: '第二幕 · 终'"));
report('C7 完整版与片段版均可播放 / 暂停 / 跳过 / 结束',
  ['cg-btn-play', 'cg-btn-mute', 'cg-btn-skip', 'cg-btn-close', 'cg-next', 'cg-again']
    .every(id => cg.includes("id=\"" + id + "\"")) &&
  cg.includes('function togglePause()') && cg.includes('function skipShot()') &&
  cg.includes('function finishAndClose()'));
report('C8 打字机与快速跳过不串场',
  cg.includes('function clearSubs()') && cg.includes('clearInterval(t.id)') &&
  cg.includes('clearTimeout(t.id)') && cg.includes("cc.classList.remove('cg-show')"));

/* ================= P 剧情接线 ================= */
report('P1 存档记录已看 CG（按关卡）',
  pve.includes('seenCinematic: {}') && pve.includes("function cg8Key(stageId) { return 'cg8_' + stageId; }") &&
  pve.includes('s.seenCinematic[key] = true'));
report('P2 首次进入第八章关卡先播对应幕 CG',
  pve.includes('if (st.chapter === 8) playStageCg(st.id, false, afterCg);') &&
  pve.includes('runDialogue(st.pre, afterDialog);'));
report('P3 幕一首次播放带片头，其余直接入戏',
  pve.includes('st.no === 1 && !s.seenCinematic.cg8_intro') &&
  pve.includes('window.StoryCG.play({ act: st.no, intro: showIntro'));
report('P4 测试开关 __gosSkipStory 直通战斗',
  pve.includes('if (window.__gosSkipStory) { afterDialog(); return; }'));
report('P5 CG 结束才继续对话 → BOSS CG → 战斗',
  pve.indexOf('playStageCg(st.id, false, afterCg)') < pve.indexOf('function onBattleEnd(') &&
  pve.includes('if (st.cg && !window.__gosSkipStory) showBossCg(st.cg, beginBattle);'));
report('P6 对外导出回看 API',
  ['playStageCg: playStageCg', 'playChapterCg: playChapterCg', 'replayStageCg:',
    'replayChapterCg:', 'cg8Key: cg8Key'].every(k => pve.includes(k)));
report('P7 第八章关卡数据仍为 8-1..8-5 且顺序对应五幕',
  ['8-1', '8-2', '8-3', '8-4', '8-5'].every((id, i) =>
    pve.includes("id: '" + id + "', chapter: 8, no: " + (i + 1))));

/* ================= U 回看入口 ================= */
report('U1 章节页完整 CG 入口',
  pve.includes("if (ch.id === 8) html += '<div class=\"pve-chapter-cg\">") &&
  pve.includes('PVE.playChapterCg()') && pveCss.includes('.pve-cg-btn'));
report('U2 每关单幕 CG 按钮',
  pve.includes("st.chapter === 8 ? '<button class=\"pve-mini-btn pve-cg-mini\"") &&
  pve.includes('PVE.replayStageCg(') && pveCss.includes('.pve-cg-mini'));
report('U3 通关结算回看入口（保留结算 BGM）',
  pve.includes('PVE.replayChapterCg()') && pve.includes("playChapterCg(null, 'ch8_result')") &&
  cg.includes("bgmEnd === 'ch8_result'"));
report('U4 强制回看不消耗首播标记',
  pve.includes('if (!force && s.seenCinematic[key]) { finish(); return; }') &&
  pve.includes('playStageCg(stageId, true)'));

console.log('==== v33.10 专项: ' + pass + '/' + (pass + fail) + ' ====');
console.log('TOTAL ' + (pass + fail) + ' | PASS ' + pass + ' | FAIL ' + fail);
process.exit(fail ? 1 : 0);
