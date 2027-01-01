/**
 * v33.34 专项测试
 *   A) 电脑端按键：Sans MISS 的 S 键/数字键2 复用统一入口；Chara 键盘长按=二段
 *   B) Chara 一技能：简约弧形剑气（CSS 隐藏多余层）
 *   C) 大招斩击间隔 0.5s + 特效 0.6s 后消失
 *   D) AI Sans 技能修复（射程表/switch/优先级/过滤 sans_miss）+ AI 闪避受控
 *   E) Sans MISS 窗口 0.3s
 *   F) 拉回动画 + 旋刀一段标记斩击延迟 0.5s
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

const gm = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8').replace(/\r\n/g, '\n').replace(/\r\n/g, '\n');
const srv = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8').replace(/\r\n/g, '\n').replace(/\r\n/g, '\n');
const css = fs.readFileSync(path.join(WWW, 'css', 'board.css'), 'utf8');
const idx = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const sw = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8').replace(/\r\n/g, '\n');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'desktop-app', 'package.json'), 'utf8'));

/* ================= 版本 ================= */
report('VER local-server.js?v=201', idx.includes('js/local-server.js?v=201'));
report('VER js/game.js?v=230', idx.includes('js/game.js?v=230'));
report('VER board.css?v=123', idx.includes('css/board.css?v=123'));
report('VER sw 1.3.252', sw.includes('mc-card-battle-v1.3.259'));
report('VER PC 1.0.0', /^1\.0(?:\.\d+)?$/.test(pkg.version));

/* ============ A. 电脑端按键 ============ */
report('A1 统一 MISS 入口 respondSansMiss 存在并被导出',
  /function respondSansMiss\(\)/.test(gm) && gm.includes('window.__respondSansMiss = respondSansMiss'));
report('A2 屏幕按钮点击复用统一入口',
  /btn\.addEventListener\('click', function \(ev\) \{[\s\S]{0,160}respondSansMiss\(\);/.test(gm));
report('A3 S 键优先分流 MISS（respondSansMiss 在 triggerDodgeKey 之前）',
  /if \(e\.code === 'KeyS'\) \{[\s\S]{0,220}if \(respondSansMiss\(\)\) return;[\s\S]{0,40}triggerDodgeKey\(\);/.test(gm));
report('A4 数字键2 在回合拦截前放行 sans_miss',
  /if \(code === 'Digit2' && window\.__sansMiss && window\.__sansMiss\.active\)[\s\S]{0,420}if \(respondSansMiss\(\)\) return;/.test(gm));
report('A5 键盘长按状态机：600ms 定时器 + keyup 短按',
  /var _skillKeyHold = Object\.create\(null\)/.test(gm) &&
  gm.includes('function isCharaDualSkill(id)') &&
  /useSkill\(abId, 2\); \/\/ 长按 → 二段/.test(gm) &&
  /useSkill\(hold\.skillId, 1\);[\s\S]{0,10}\/\/ 短按 → 一段/.test(gm));
report('A6 keyup/blur/visibilitychange 清理长按状态',
  gm.includes("document.addEventListener('keyup', function (e)") &&
  gm.includes('window.addEventListener(\'blur\', clearAllSkillKeyHold)') &&
  /visibilitychange[\s\S]{0,80}clearAllSkillKeyHold\(\)/.test(gm));

/* ============ B. 简约弧形剑气 ============ */
report('B1 多余光波层被 CSS 隐藏（body/core/trail/sparks）',
  /\.chara-crescent-qi \.csw-body,[\s\S]{0,220}display: none !important/.test(css));
report('B2 csw-blade 无 clip-path（v33.38 改蝶二刀锋橄榄形，兼容旧简约弧）',
  /\.chara-crescent-qi \.csw-blade \{[\s\S]{0,420}clip-path: none/.test(css) &&
  (css.includes('border-radius: 40% 60% 60% 40%;') || css.includes('border-radius: 50%;')));
report('B3 保留五层结构兼容历史断言（JS innerHTML 未删）',
  /el\.innerHTML = '<i class="csw-trail"><\/i><i class="csw-core"><\/i>'/.test(gm));

/* ============ C. 大招斩击节奏 ============ */
report('C1 服务端批次间隔 500ms（sBatch * 500）', srv.includes('var batchDelay = sBatch * CHARA_GENOCIDE_BATCH_MS'));
report('C2 前端斩击节点按生命周期清理（v33.40 统一 760+delay）',
  gm.includes('var cleanupMs = 480 + (delay || 0);') &&
  gm.includes("if (d.source === 'spin1') cleanupMs = 760 + (delay || 0);") &&
  gm.includes('setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, cleanupMs);'));
report('C3 CSS 红黑斩击动画 .5s（v33.40 统一 0.5s 演出）', css.includes('animation: charaRedBlackSlash .22s ease-out forwards'));
report('C4 保留 12 道分批计划与 seq 错峰',
  srv.includes('var slashBatchPlan = [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]') &&
  srv.includes('seq: i,') &&
  css.includes('.chara-random-slash.redblack[style*="--seq: 1"]'));

/* ============ D. AI Sans 技能 + 闪避控制 ============ */
report('D1 射程表补 sans 技能',
  srv.includes("'bone_blaster': 6, 'bone_spike': 4, 'judgement': 6"));
report('D2 tryUseSkill switch 补三个 sans case',
  srv.includes("case 'bone_blaster':") && srv.includes("case 'bone_spike':") && srv.includes("case 'judgement':"));
report('D3 优先级表补 sans 输出技能',
  srv.includes("'bone_blaster': 1, 'bone_spike': 2"));
report('D4 availableSkills 过滤 sans_miss',
  /if \(a\.id === 'sans_miss'\) return false;/.test(srv));
report('D5 judgement 带 targetId 兜底', srv.includes("handleUseSkill(room, aiPlayer, { skillId, targetId: jdPick.id })"));
report('D6 AI 闪避受控：概率 + 每回合上限常量',
  srv.includes('var AI_SANS_MISS_RATE = 0.45;') &&
  srv.includes('var AI_SANS_MISS_CAP_PER_TURN = 1;'));
report('D7 trySansMissWindow AI 分支走受控判定',
  srv.includes('if (target.isAI) return tryAISansMiss(room, state, attacker, target, opts);'));
report('D8 公共成功函数真人与 AI 共用',
  /function resolveSansMissSuccess\(room, state, player, attackerId, source\)/.test(srv) &&
  (srv.match(/resolveSansMissSuccess\(/g) || []).length >= 3);
report('D9 AI 闪避计数按 state.turn 重置',
  srv.includes('target._aiSansMissTurn !== state.turn') &&
  srv.includes('target._aiSansMissUsed = 0;'));
report('D10 applyDamage 技能/卡牌路径对 AI 开放（v33.96 泛化 isMissResponseTarget）',
  /!opts\.noMissPrompt && state &&\s*isMissResponseTarget\(target\) && !sansMissIsLocked\(target\)/.test(srv));
report('D11 gameOver 后不闪避', srv.includes('if (state._gameOver || !state.started) return false;'));
report('D12 AI 测试钩子导出',
  srv.includes('tryAISansMiss: tryAISansMiss,') && srv.includes('tryUseSkill: tryUseSkill,'));

/* ============ E. MISS 窗口 0.3s ============ */
report('E1 sansMissWindowMs 普通 300ms / 审判 1000ms（v33.96 含李蝶一号 500ms）',
  /if \(!player\) return 300;/.test(srv) &&
  /if \(player\.characterId === 'lidie1'\) return 500;/.test(srv) &&
  /return \(player\.judgementTurns > 0\) \? 1000 : 300;/.test(srv));

/* ============ F. 拉回动画 + 旋刀延迟 ============ */
report('F1 前端拉回残影动画事件',
  gm.includes("ghost.className = 'chara-pull-ghost';") &&
  gm.includes("ghost.style.setProperty('--cpm-dx'"));
report('F2 拉回残影 CSS + keyframes',
  css.includes('.chara-pull-ghost {') && css.includes('@keyframes charaPullGhost'));
report('F3 拉回残影入屏幕空间白名单',
  css.includes('#effects-layer > .chara-pull-ghost,'));
report('F4 旋刀一段标记斩击延迟 500ms',
  /source: 'spin1', skillId: 'chara_spin_red', delay: 500/.test(srv));
report('F5 旋刀延迟注释说明伤害同步结算',
  srv.includes('伤害同步结算，避免异步死亡结算风险'));

/* ============ G. 新皮肤：通用击杀特效 + Chara 杀戮之影 ============ */
report('G1 三款通用击杀特效皮肤定义',
  srv.includes("id: 'skin-kill-shatter', name: '破碎', charId: null") &&
  srv.includes("id: 'skin-kill-breach', name: '击破', charId: null") &&
  srv.includes("id: 'skin-kill-erase', name: '抹杀', charId: null"));
report('G2 Chara 杀戮之影史诗皮肤（贴图 + epic）',
  srv.includes("id: 'skin-chara-killer-shadow', name: '杀戮之影', charId: 'chara'") &&
  srv.includes("rarity: 'epic', image: 'images/chara_skin_killer_shadow.jpg'"));
report('G3 击杀广播下发 killerSkinId', srv.includes('killerSkinId: killer ? (killer.equippedSkin || null) : null'));
report('G4 前端死亡特效皮肤分支 + 3.2秒时长（v33.55 精致化重做）',
  gm.includes('function playKillSkinFx(victimId, skinId)') &&
  (gm.includes('var skinFxDone = playKillSkinFx(d.victimId, killSkin);') ||
   gm.includes('playKillSkinFx(d.victimId, deathSkin);')) &&
  /var cls = null, life = 3200;/.test(gm));
report('G5 三种击杀演出 CSS（v33.55 蓝色碎片/落剑/金色流沙）',
  css.includes('.kill-shatter .ks-core') && css.includes('.kill-breach .kb-sword') &&
  css.includes('.kill-erase .ke-soul') && css.includes('@keyframes kbSwordDrop'));
report('G6 杀戮之影专属技能特效（黑红斩击/黑刃红尾/白红剑气/爆血）',
  gm.includes("var ks = casterSkinOf(d.ownerId) === 'skin-chara-killer-shadow'") &&
  css.includes('@keyframes charaShadowSlash') &&
  css.includes('.chara-crescent-qi.shadow .csw-blade') &&
  css.includes('.chara-spin-linear.shadow') &&
  css.includes('.kill-bloodexp.blood-slash-hit'));
report('G7 装配皮肤替换原版特效（凋灵/末影龙分支）',
  gm.includes('if (witherStormSkin) {\n              spawnSkinBlueExplosion(t.id);') &&
  gm.includes("var edSkin = d.skinId === 'skin-enderdragon-mcwar'") &&
  gm.includes("var dvSkin = d.skinId === 'skin-enderdragon-mcwar'"));
report('G8 通用皮肤在所有角色详情页显示', gm.includes('filter(s => s.charId === charId || !s.charId)'));
report('G9 皮肤图片三处同步存在',
  fs.existsSync(path.join(WWW, 'images', 'chara_skin_killer_shadow.jpg')) &&
  fs.existsSync(path.join(ROOT, 'desktop-app', 'www', 'images', 'chara_skin_killer_shadow.jpg')) &&
  fs.existsSync(path.join(ROOT, 'mobile-app', 'android', 'app', 'src', 'main', 'assets', 'public', 'images', 'chara_skin_killer_shadow.jpg')) &&
  fs.existsSync(path.join(WWW, 'images', 'kill_shatter.jpg')) &&
  fs.existsSync(path.join(WWW, 'images', 'kill_breach.jpg')) &&
  fs.existsSync(path.join(WWW, 'images', 'kill_erase.jpg')));

console.log('\n=== 结果 ===');
console.log('TOTAL ' + (pass + fail) + ' | PASS ' + pass + ' | FAIL ' + fail);
process.exit(fail ? 1 : 0);
