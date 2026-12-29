// v33.82 PC asar 验证：溺尸王战神之刃形态 / 史蒂夫连招大招吃增伤+减CD / 不死图腾中央金字 / 香蕉猫PVE普攻词条修复 + 全量防回退
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

const ROOT = 'C:\\Users\\admin\\WorkBuddy\\2026-06-25-10-42-17';
const ASAR = path.join(ROOT, 'desktop-app', 'dist', 'win-unpacked', 'resources', 'app.asar');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'asar3313-'));
execSync(`npx --yes @electron/asar extract "${ASAR}" "${tmp}"`, { stdio: 'pipe' });

const results = [];
function check(name, cond) { results.push(!!cond); console.log((cond ? 'PASS' : 'FAIL') + ' | ' + name); }
const read = n => fs.readFileSync(path.join(tmp, n), 'utf8');
const exists = n => fs.existsSync(path.join(tmp, n));

const gm = read('www/js/game.js');
const idx = read('www/index.html');
const sw = read('www/sw.js');
const pv = read('www/js/pve.js');
const ls = read('www/js/local-server.js');
const daily = read('www/js/daily.js');
const audio = read('www/js/audio.js');
const bcss = read('www/css/board.css');
const pcss = read('www/css/pve.css');
const scss = read('www/css/style.css');
const vcss = read('www/css/battle-v3.css');
const pkg = JSON.parse(read('package.json'));

// 版本
check('VER package.json 34.15.0', pkg.version === '34.15.0');
check('VER SW v1.3.248', sw.includes('mc-card-battle-v1.3.248'));
check('VER 全部资源 query',
  idx.includes('game.js?v=202') && idx.includes('local-server.js?v=195') &&
  idx.includes('pve.js?v=60') && idx.includes('pve.css?v=43') &&
  idx.includes('board.css?v=118') && idx.includes('battle-v3.css?v=50') && idx.includes('style.css?v=13') &&
  idx.includes('audio.js?v=32') && idx.includes('daily.js?v=5'));

// v33.10 过场 CG + 进局预加载
const cg = read('www/js/story-cg.js');
check('NAME 游戏名 S7执行者',
  idx.includes('<title>破晓之战S7执行者</title>') &&
  ((pkg.productName === '破晓之战S7执行者' || (pkg.description || '').includes('破晓之战S7执行者')) || (pkg.description || '').includes('破晓之战S7执行者')) &&
  read('www/manifest.json').includes('"name": "破晓之战S7执行者"') &&
  cg.includes('破晓之战 S7 · 执行者'));
const pre = read('www/js/battle-preload.js');
const fxe = read('www/js/fx-engine.js');
const cgcss = read('www/css/story-cg.css');
check('CG1 播放器与样式入包', cg.includes('window.StoryCG') && cgcss.includes('#story-cg-root') && idx.includes('js/story-cg.js?v=2') && idx.includes('css/story-cg.css?v=1'));
check('CG2 五张插画入包', ['01_gate_descent.jpg','02_moat_standoff.jpg','03_ironleg_testimony.jpg','04_throne_ledger.jpg','05_crown_collapse.jpg'].every(n => exists('www/images/cg8/' + n)));
check('CG3 分幕嵌入剧情 + 回看入口', pv.includes('st.chapter === 8) playStageCg(st.id, false, afterCg)') && pv.includes('seenCinematic: {}') && pv.includes('PVE.replayChapterCg()'));
check('CG4 15镜头/5幕', cg.includes("fin: '第二幕 · 终'") && (cg.match(/act: /g) || []).length >= 15);
check('PRE1 预加载模块入包', pre.includes('window.BattlePreload') && pre.includes('window.BattleLoading') && idx.includes('js/battle-preload.js?v=2'));
check('PRE2 经验条加载动画', ['battle-xp-fill','battle-xp-num','battle-status'].every(x => idx.includes(x)) && scss.includes('#battle-xp-fill { transition: none; }'));
check('PRE3 三时机预热 + 开局冲满', gm.includes("warm('idle')") && gm.includes("warm('intent:' + id)") && gm.includes('BattleLoading.complete()'));
check('PRE4 FX warmup', fxe.includes('function warmup()') && fxe.includes('warmup: warmup'));

// 第二幕
check('CH1 第八章村民王国', pv.includes("id: 8, name: '村民王国'") && pv.includes('第二幕 · 星门彼端'));
check('CH2 8-1~8-5', ['8-1','8-2','8-3','8-4','8-5'].every(id => pv.includes("id: '" + id + "'")));
check('CH3 十段对话', ['s8_1_pre','s8_5_post'].every(k => pv.includes(k + ': [')) && pv.includes('s8_3_post: ['));
check('CH4 BOSS与章末武器', ls.includes('boss_gold_crown') && pv.includes('w8_crown_shard'));
check('CH5 结算音乐素材', exists('www/music/bgm_ch8_result.mp3') && audio.includes("ch8_result: 'music/bgm_ch8_result.mp3'") && pv.includes("var resultBgm = (st && (st.chapter === 8 || st.chapter === 9)) ? 'ch8_result' : 'victory';"));

// 自然地图 / 护甲 / 5v5 / 名字 / 闪避 / 三叉戟
check('MAP VOID + 三布局', ls.includes("VOID: { id: 'void', name: '虚空', passable: false") &&
  ['isles','ring','crown'].every(x => ls.includes("layout: '" + x + "'")) && bcss.includes('.board-cell.void'));
check('GACHA 护甲入神兵池', pv.includes('if (!pityWeapon && Math.random() < 0.25') && pv.includes('独立神兵池 · 武器+护甲'));
check('TURN 5v5交错 + 当前行动者索引推进', ls.includes('function buildTurnOrder') &&
  ls.includes('_turnOrder: buildTurnOrder') && ls.includes('_idxPos = _order.indexOf(state.currentPlayerIndex)'));
check('NAME 三色关系', gm.includes('function feRelation') && bcss.includes('.name-self') && bcss.includes('.name-ally') && bcss.includes('.name-enemy'));
check('DODGE 2秒', ls.includes('const DODGE_WINDOW_MS = 2000;') && gm.includes('(data.timeout || 2000)'));
check('TRIDENT 新公式（v33.70 每把18）', ls.includes('const blastBase = 18;') && ls.includes('const mult = 1 + 0.2 * layers;'));

// 后段三项
check('BAL 蝶二满潜30%吸血', ls.includes("lidie2: ['潜能满级：获得 30% 吸血") && ls.includes("charId === 'lidie2') tpl.lifesteal = (tpl.lifesteal || 0) + 0.30"));
check('BAL 焚烬BOSS 33%上限', ls.includes('abCap = Math.floor((abTarget.maxHp || 0) * 0.33)') && ls.includes('opts.maxTotalDamage'));
check('BAL 地狱按关解锁 + 困难血量翻倍', pv.includes('hellUnlockedStages: {}') &&
  pv.includes('function hellUnlocked(stageId)') && pv.includes('sNow.hellUnlockedStages[st.id] = true;') && ls.includes('hpMul: scale * 2,'));

// UI / 每日任务 / 防回退
check('UI 横屏弹窗+结算+装备字号', scss.includes('.modal-overlay-v2 {') &&
  pcss.includes('v33.08 横屏结算专项') && pcss.includes('.pve-char-detail-stats b { font-size: 14px'));
check('DAILY 持久化修复', daily.includes('var s = S || load();') && daily.includes('mc_daily_v1'));
check('REG v33.07 防回退', pv.includes("id: 7, name: '遗页'") && ls.includes('PVE_HELL') &&
  pv.includes('function mainChapters(act)') && gm.includes('promoteKillOverlaysToTop'));

// v33.09 BOSS 机制差异化
check('BOSS1 八种机制引擎', gm.includes('function pveForceDisplace(') === false && ls.includes('function pveBossMechanic(') && ls.includes("event: 'pve_boss_mechanic'"));
check('BOSS2 凋灵牵制 + 末影龙击飞/牵引', ls.includes("vfx: 'chain'") && ls.includes("type: 'knockback', cells: 3, fallDamage: 14") && ls.includes("id: 'wing_blast'"));
check('BOSS3 前端vfx分发+事件', gm.includes('var BOSS_VFX_STYLE = {') && gm.includes("case 'pve_boss_mechanic':") && gm.includes("'pve_root':"));
check('BOSS4 九套CSS', ['chain','launch','pull','stun','shield','drain','mark','mark-boom','curse-tick'].every(x => pcss.includes('.boss-fx-' + x + ' ')));


// v33.11 UI 置顶 + 地图尺寸/形状 + BOSS 贴图
const bv = read('www/css/battle-v3.css');
check('V3311-UI 操作栏置顶 z-index=78', /#game-screen \.battle-bottom \{[^}]*?z-index:\s*78/.test(bv));
check('V3311-MAP generateBoard 宽高/形状', ls.includes("function generateBoard(size = 8, mapId = 'random', withAltar = false, opts = null)") && ls.includes('o.shape'));
check('V3311-MAP 动态出生槽 + 边界动态', ls.includes('const pveBottomY = bH - 1;') && ls.includes('const pveTopX = function (i)') && ls.includes('nx >= boardCols(state)'));
check('V3311-MAP 前端下发 + 五关配置', gm.includes('boardW: cfg.boardW') && pv.includes('boardShape: st.shape') &&
  [[10,8],[11,9],[9,8],[10,7],[11,9]].every(x => pv.includes('board: { w: ' + x[0] + ', h: ' + x[1] + ' }')) && (pv.match(/shape: \[.*\]/g) || []).length >= 5);
check('V3311-ART 三张BOSS贴图入包', ['mob_boss_pillager_chief.jpg','mob_boss_steward.jpg','mob_boss_gold_crown.jpg'].every(n => exists('www/images/' + n)));
check('V3311-ART 贴图引用', ['mob_boss_pillager_chief.jpg','mob_boss_steward.jpg','mob_boss_gold_crown.jpg'].every(n =>
  ls.includes("image: 'images/" + n + "'") && (pv.match(new RegExp("image: 'images/" + n.replace('.','\\.') + "'",'g')) || []).length >= 2));

// v33.12 燃烧击杀归属 + 攻击力加成
check('V3312-BURN 施加者解析 + 攻击加成函数', ls.includes('function dotSourceOf(state, effect)') && ls.includes('function dotAttackMultiplier(source)'));
check('V3312-BURN 攻击力线性项 + 等级/药水', ls.includes('atk > DOT_ATK_BASE') && ls.includes('source.pveAtkMul') && ls.includes('source.potionAtkBuff'));
check('V3312-BURN DoT tick 施加者加成', ls.includes('const atkMul = dotAttackMultiplier(dotSrc)') && ls.includes('const dotSrc = dotSourceOf(state, e)'));
check('V3312-BURN 击杀归属施加者', ls.includes('const dotKiller = dotSrc || state.players[state.currentPlayerIndex]') && ls.includes('checkDeath(room, state, p, dotKiller)'));

// v33.26 幕系统 + 第二幕续写 + 叙事含蓄化
check('V3313 ACTS 两幕 + setAct', pv.includes('var ACTS = [') && pv.includes('function setAct(act)') && pv.includes('s.currentAct = a;'));
check('V3313 幕选择卡片 + 按幕过滤', pv.includes('pve-act-select') && pv.includes('mainChapters(curAct)') && pv.includes('dungeonChapters(curAct)'));
check('V3313 幕选择 CSS', pcss.includes('.pve-act-select') && pcss.includes('.pve-act-card.active'));
check('V3313 每幕首关默认解锁', pv.includes('function isActFirstStage(st)') && pv.includes('if (isActFirstStage(STAGES[idx])) return true;'));
check('V3313 第九章 3 关 + lab 地图定义', pv.includes("id: '9-1'") && pv.includes("id: '9-2'") && pv.includes("id: '9-3'") && pv.includes('造物主之间') && ls.includes("'lab': {"));
check('V3313 第二幕专属副本(10/11章)', pv.includes("name: '王国残骸试炼'") && pv.includes("name: '培养舱试炼'"));
check('V3313 服务端新怪物 + 机制', ls.includes('boss_lab_specimen') && ls.includes('boss_lab_warden') && ls.includes('lab_guard') && ls.includes('lab_hound') && ls.includes('gravity_collapse') && ls.includes('word_rend'));
check('V3313 lab 地图 + 叙事含蓄化', ls.includes("'lab': {") && !pv.includes('穷人打穷人的战争') && !pv.includes('真正该被推翻的'));
check('V3313 新剧情细节 + 武器 + 编年史', pv.includes('婚戒') && pv.includes('木头接的假肢') && pv.includes('星门计划 · 主控室') && pv.includes('w9_lab_core') && pv.includes('epic_ch9'));

// v33.26 BOSS改名/贴图/原版地形/空岛/护盾成长/地狱奖励/HUD
check('V3314 BOSS 改名陆拾柒号', pv.includes("name: '实验体陆拾柒号'") && pv.includes("goal: '击败实验体陆拾柒号'") && !pv.includes('实验体·无名'));
check('V3314 两张新贴图入包', ['mob_boss_lab_warden.jpg','mob_boss_lab_specimen.jpg'].every(n => exists('www/images/' + n)));
check('V3314 贴图引用(服务端+图鉴+入场CG)', ['mob_boss_lab_warden.jpg','mob_boss_lab_specimen.jpg'].every(n =>
  ls.includes("image: 'images/" + n + "'") && (pv.match(new RegExp("image: 'images/" + n.replace('.','\\.') + "'",'g')) || []).length >= 2));
const blk9 = i => { const k = pv.indexOf("id: '9-" + i + "'"); return k < 0 ? '' : pv.slice(k, k + 220); };
check('V3314 第九章去硬编码 shape/board 走 lab 原版规则',
  [1,2,3].every(i => blk9(i) && !blk9(i).includes('shape:') && !blk9(i).includes('board:') && blk9(i).includes("map: 'lab'")));
check('V3314 lab 地图 terrainPool + layout 雕刻', ls.includes("'lab': {") && ls.includes("layout: 'lab'") && ls.includes("layout === 'lab'"));
check('V3314 sky_isle 空岛地图定义', ls.includes("'sky_isle': {") && ls.includes("layout: 'sky_isle'") && ls.includes('四座浮岛悬于虚空之上'));
check('V3314 空岛四岛窄桥 + 保留区可通行修复', ls.includes("layout === 'sky_isle'") && ls.includes('markRect') && ls.includes('markPath') && ls.includes('保留区与四角强制恢复为可通行平原'));
check('V3314 空岛地图选择卡片', idx.includes('data-map="sky_isle"') && idx.includes("selectMap('sky_isle', this)") && idx.includes('四岛悬空'));
check('V3314 护盾随等级 shieldByLevel', ls.includes('function shieldByLevel(receiver, rawShield)') && (ls.includes('Math.round(rawShield * who.pveHealMul)') || ls.includes('Math.round(amt * who.pveHealMul)')));
check('V3314 v297ShieldAmount 三参 receiver', ls.includes('function v297ShieldAmount(healer, rawShield, receiver)') && ls.includes('var who = receiver || healer;'));
check('V3314 地狱奖励配置+防重复+结算展示', ['hellCleared: {},','function hellRewardOf(st)','function claimHellReward(stageId)',"runDiff === 'hell'",'地狱通关 · 超丰盛奖励'].every(x => pv.includes(x)) && pcss.includes('.pve-hell-reward'));
check('V3314 HUD 文字 flex 居中保留', bv.includes('justify-content: center;'));
// v33.26 实验室副本奖励 + 技能武器加成
check('V3326 10-1/10-2/10-3 材料产出提升', ['matDrops: { iron1: 6, iron2: 3, tpl1: 1 }',
  'matDrops: { gold: 8, iron2: 3, tpl1: 2 }', 'matDrops: { diamond: 5, gold: 4, tpl2: 2, iron2: 3 }'].every(x => pv.includes(x)));
check('V3326 11-1 经验+材料奖励', pv.includes('expPerKill: 32, expClear: 120') &&
  pv.includes('matDrops: { gold: 5, diamond: 3, tpl2: 2, iron2: 4 }'));
check('V3326 材料展示独立于经验副本', pv.includes('if (!st.expDungeon && !st.matDrops && cleared)'));
check('V3326 前端 weaponSkillMul 函数 + 下发', pv.includes('function weaponSkillMul(charId)') &&
  pv.includes('wpnSkillMul: weaponSkillMul(id)'));
check('V3326 服务端 wpnSkillMul 注入+透传+技能块应用', ['tpl.wpnSkillMul = Math.max(1, (entry && entry.wpnSkillMul) || 1);',
  'wpnSkillMul: charData.wpnSkillMul || 1', 'sdm *= attacker.wpnSkillMul;'].every(x => ls.includes(x)));
check('V3326 攻击基数技能跳过重复放大', (ls.match(/noWpnSkillAmp: true/g) || []).length >= 8);
// v33.26 手机 UI 去不透明矩形框 + 技能UI大小不变
check('V3326 顶/底栏透明渐变(无 #0d0d1a 实底/无硬边框)',
  bv.includes('background: linear-gradient(to bottom, rgba(8, 8, 18, 0.58)') &&
  bv.includes('background: linear-gradient(to top, rgba(8, 8, 18, 0.66)') &&
  !bv.includes('background: #0d0d1a;') && bv.includes('border-top: none;') && bv.includes('border-bottom: none;'));
check('V3326 玩家面板半透明圆角卡片',
  ['background: rgba(20, 20, 40, 0.62)','background: rgba(42, 12, 24, 0.66)','background: rgba(20, 28, 50, 0.7)'].every(x => bv.includes(x)));
check('V3326 技能UI大小不变(620px块不压缩/原始尺寸在)',
  ['.hand-area .card { height: 54px','.skill-btn { height: 48px','.ult-slot .skill-btn.ultimate { height: 54px'].every(x => !bv.includes(x)) &&
  ['.skill-btn { height: 52px; min-width: 50px','.ult-slot .skill-btn.ultimate { height: 58px'].every(x => bv.includes(x)));
check('V3326 地图放大JS(cellSize 64/pad 8/动态对齐)',
  ['Math.min(cellSize, 64)','const pad = 8;','_bwEl.style.top','right.style.top = topVal'].every(x => gm.includes(x)));

console.log('----');
// v33.26 传说之下联动 Sans + 直线技能几何判定 + 骨刺标记特效
check('V3326 Sans角色三处注册+四技能',
  ls.includes("'sans': { id: 'sans'") && ls.includes("id: 'bone_blaster'") &&
  ls.includes("id: 'sans_miss'") && ls.includes("id: 'bone_spike'") &&
  ls.includes("id: 'judgement', name: '审判'"));
check('V3326 几何重叠判定 beamOverlapRatio',
  ls.includes('function beamOverlapRatio') && ls.includes('function pointSegmentDistance') && ls.includes('0.2 + 0.8 *'));
check('V3326 KR被动+骨刺标记+MISS窗口',
  ls.includes('function sansKRPassive') && ls.includes('function addBoneMark') &&
  ls.includes('function sansMissWindowMs') && ls.includes('player.judgementTurns = 5'));
check('V3326 骨刺印记上方图层+视频同款特效CSS',
  bcss.includes('.piece-bone-mark') && bcss.includes('.bm-cross') && !bcss.includes('.bm-frame') &&
  bcss.includes('.sans-energy-orb') && bcss.includes('.sans-gb-beam-core') &&
  bcss.includes('.sans-spike-move') && bcss.includes('.gb-skull-img') &&
  bv.includes('.sans-miss-btn') && bv.includes('.sans-blaster-glow'));
// v33.26 龙骨炮选点高亮/直接释放 + MISS蓝光 + Undertale炮台
check('V3326 龙骨炮第一步高亮+骷髅炮台',
  gm.includes("else if (type === 'sans-origin')") && gm.includes('function spawnSansBlasterGhost') &&
  bcss.includes('.board-cell.sans-origin') && bcss.includes('gb-skull') && bcss.includes('sans-gb-beam'));
check('V3326 龙骨炮第二步直接释放+originX修复',
  gm.includes('originX: bbOrigin.x, originY: bbOrigin.y') &&
  gm.includes('removeSansBlasterGhost();') && gm.includes('sans-gb-ghost gb-firing'));
check('V3326 MISS蓝光高亮',
  gm.includes("btn.classList.add('sans-miss-ready')") &&
  bv.includes('.skill-btn.sans-miss-ready') && bv.includes('sansMissReadyGlow'));
check('V3326 骨刺印记上方DOM(交叉骨头+层数)',
  gm.includes('bm-cross-a') && gm.includes('bm-cross-b') && !gm.includes('bm-frame'));
check('V3326 MISS窗口普通0.5s/审判1s',
  ls.includes('if (!player) return 300;') && ls.includes('? 1000 : 300;') &&
  gm.includes('(winMs / 1000).toFixed(1)'));
check('V3326 大招环绕召唤+下回合齐射',
  ls.includes("event: 'sans_blaster_summon'") && ls.includes('state.pendingSansBlasters.push') &&
  ls.includes('function processPendingSansBlasters') &&
  gm.includes("if (ev === 'sans_blaster_summon')"));
check('V3326 视频同款骷髅头+能量漩涡+召唤发射两段',
  gm.includes('function gbSkullHtml') && gm.includes("core.className = 'sans-gb-beam-core'") &&
  gm.includes("orb.className = 'sans-energy-orb'") && gm.includes('clearSansBlasterRing'));
check('V3326 骨刺移动特效fx',
  ls.includes("event: 'sans_bone_spike_move'") && gm.includes("if (ev === 'sans_bone_spike_move')"));
check('V3326 去除玩家角色红色高亮环',
  bcss.includes('.piece.team-0.targetable .piece-body'));
// v33.26 Sans 专属兑换码 sans666 + 已拥有折算不污染共享码表
check('V3326 Sans兑换码 sans666 定义',
  ls.includes("'sans666': { reward: 0, desc: 'Sans角色', character: 'sans', charName: 'Sans' }"));
check('V3326 已拥有折算不污染共享码表',
  ls.includes('let giveReward = codeInfo.reward || 0;') && ls.includes('player.gems += giveReward;') &&
  !ls.includes('codeInfo.reward = 200') && !ls.includes('实体303已拥有'));
// v33.26 特效精修：透明贴图炮头 + 粗激光 + 大招多重动态齐射 + 地图高亮贴图
check('V3326 透明骷髅贴图存在(去黑底)',
  exists('www/images/sans_blaster_skull.png'));
check('V3326 贴图炮头+rotate(-90deg)朝向',
  gm.includes('images/sans_blaster_skull.png') && gm.includes('gb-skull-img') &&
  bcss.includes('rotate(-90deg)') && bcss.includes('gbSkullFire'));
check('V3326 激光加粗24px+9px内芯',
  bcss.includes('height: 24px') && bcss.includes('height: 9px') && bcss.includes('height: 34px'));
check('V3326 大招多重动态齐射',
  gm.includes('scheduleSansJudgeNova') && gm.includes('sans-judge-nova') && bcss.includes('novaBurst') &&
  gm.includes('var subDefs = [') && bcss.includes('gbSubOrbit'));
check('V3326 地图高亮用贴图骷髅水印',
  bcss.includes("background: url('images/sans_blaster_skull.png')"));
check('V3326 MISS 按钮非回合可用',
  gm.includes("if (!isMyTurn && skillId !== 'sans_miss')") &&
  gm.includes("ability.id === 'sans_miss')") && gm.includes("!!myPlayer.sansMissLocked || cd > 0") &&
  gm.includes("isMyTurn || ability.id === 'sans_miss'"));
// --- v33.26 ---
check('V3326 骨刺距离4/CD2 + 地图锚点',
      ls.includes("cd: 2, description: '向前方4格召唤骨刺") && ls.includes('for (var bk = 1; bk <= 4; bk++)') &&
      gm.includes('piece summon bone-spike-unit') && bcss.includes('.bone-spike-aura'));
check('V3326 龙骨炮不打标记', ls.includes('if (opts.mark === true) addBoneMark') && !ls.includes('opts.mark !== false'));
check('V3326 审判旋转圆状 + 棋子屏幕坐标',
      gm.includes('sans-judge-orbit') && gm.includes('l2PieceCenter(d.targetId)') &&
      bcss.includes('@keyframes sansOrbitSpin') && ls.includes('targetId: jdTarget.id'));
check('V3326 激光先大后小 + 分段字幕',
      bcss.includes('@keyframes gbBeamFire') && bcss.includes('height: 34px') &&
      gm.includes('170 + k * 200') && ls.includes('segments: segments'));
check('V3326 审判淡蓝包裹', gm.includes('judgementAuraCls') && bcss.includes('piece.judgement-aura::before') && gm.includes('sans-judge-wrap'));
// --- v33.26 MISS 闪避修复 ---
check('V3326 MISS 受击响应技非回合放行',
      ls.includes('var isSansMissResponse = data.action ===') &&
      ls.includes('state.pendingSansMiss.targetId === gamePlayer.id') &&
      ls.includes('if (!isSansMissResponse && state.players[state.currentPlayerIndex].id !== gamePlayer.id)'));
check('V3326 MISS 测试钩子导出',
      ls.includes('handleGameAction: handleGameAction') && ls.includes('handleSansMissResponse: handleSansMissResponse'));
// --- v33.26 ---
check('V3326 审判炮群蓄力一个大回合后齐射',
      ls.includes('chargeTurn: jdChargeTurn') && ls.includes('if (turnNow - chargeTurn >= 1) ready.push(entry)') &&
      ls.includes('state.pendingSansBlasters = waiting'));
check('V3326 龙骨炮激光坐标夹取 + 旧粒子激光移除',
      gm.includes('function l2CellCenterClamped(pos)') && gm.includes('l2CellCenterClamped(d.from)') &&
      !gm.includes('window.FX.beam(a.x, a.y, b.x, b.y'));
check('V3326 MISS 闪避技能/卡牌等一切攻击',
      ls.includes('missDeferred: true') && ls.includes('missPd.deferred.push(missEntry)') &&
      ls.includes('pdMiss.deferred.forEach') && ls.includes('noMissPrompt: true'));
// --- v33.26 ---
check('V3326 Chara角色三处注册 + 贴图',
      ls.includes("'chara': { id: 'chara'") &&
      ls.includes("'chara'", ls.indexOf('const AI_CHAR_POOL')) &&
      exists('www/images/chara.jpg'));
check('V3326 真刀/旋刀双段 + 连砍 + 红白刀被动',
      ls.includes("case 'chara_true_blade'") && ls.includes("case 'chara_spin_blade'") &&
      ls.includes("case 'chara_slash_combo'") && ls.includes('function charaSplitQi') &&
      ls.includes('charaSpinStage === 2) ? 1 : 2'));
check('V3326 屠杀蓄力/禁锢12段/刷新CD + 随机角度全路径斩击',
      ls.includes('function processPendingCharaGenocide') && ls.includes('for (var i = 0; i < 12; i++)') &&
      ls.includes("player.skillCooldowns['chara_true_blade'] = 0") && ls.includes('Math.random() * Math.PI * 2'));
check('V3326 视频同款圆形技能UI + 屠杀红幕特效',
      gm.includes("classList.toggle('chara-ui'") && idx.includes('css/battle-v3.css?v=50') &&
      bcss.includes('.chara-ult-overlay') && bcss.includes('.chara-random-slash'));
// --- v33.27 Chara 专属兑换码 chara666 ---
check('V3327 Chara兑换码 chara666 定义',
      ls.includes("'chara666': { reward: 0, desc: 'Chara角色', character: 'chara', charName: 'Chara' }"));
check('V3327 sans666 仍在且码表结构合法(逗号)',
      ls.includes("'sans666': { reward: 0, desc: 'Sans角色', character: 'sans', charName: 'Sans' },"));
// --- v33.28 点按=一段/长按=二段 + 大招斩击分批 ---
check('V3328 真刀/旋刀按 data.stage 判定段数',
      ls.includes('var cbStage = (data.stage === 1 || data.stage === 2)') &&
      ls.includes('var csStage = (data.stage === 1 || data.stage === 2)'));
check('V3328 前端点按传1/长按传2 + stage发包',
      gm.includes('useSkill(ability.id, isCharaDual ? 1 : undefined)') &&
      gm.includes('useSkill(ability.id, 2);') && gm.includes('_skillPayload.stage = State.charaCastStage'));
check('V3328 大招斩击分批(每批1~2道/间隔300ms)',
      ls.includes('var slashBatchPlan = [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]') &&
      ls.includes('var batchDelay = sBatch * CHARA_GENOCIDE_BATCH_MS') && bcss.includes('animation: charaRandomSlash .28s'));
// --- v33.29 Chara 血量45 + 技能特效锐利化 ---
check('V3329 Chara 血量45特例(不受1.5倍率)',
      /def\.id === 'chara'(\s*\|\|\s*def\.id === '[^']+')* \? 1 : HP_BALANCE_MULT/.test(ls) && ls.includes('v33.29 Chara 血量特例'));
check('V3329 刀光楔形/双尖多边形硬边 + 去圆角去模糊',
      bcss.includes('clip-path: polygon(0 0, 58% 0, 100% 50%, 58% 100%, 0 100%)') &&
      bcss.includes('clip-path: polygon(0 50%, 30% 0, 70% 0, 100% 50%, 70% 100%, 30% 100%)') &&
      bcss.includes('v33.29 锐利化') && bcss.includes('border-radius: 0'));
check('V3329 保留0.28s斩击节奏 + 红幕网格',
      bcss.includes('animation: charaRandomSlash .28s') && bcss.includes('repeating-linear-gradient'));
// --- v33.36 标记头顶特效 + 大招演出修复 + 标记不叠层 ---
check('V3330 Chara红白刀标记头顶特效',
      gm.includes('function charaBladeMarkHtml(red, white)') &&
      gm.includes('class="chara-blade-chip red"') && gm.includes('class="chara-blade-chip white"') &&
      bcss.includes('piece-chara-marks') && bcss.includes('clip-path: polygon(50% 0, 62% 14%, 62% 56%, 100% 68%'));
check('V3330 标记不叠层+被动消耗清零',
      ls.includes('target[key] = 1; // v33.30 不叠层') && ls.includes('target[key] = 0; // v33.30 被动消耗'));
check('V3330 大招演出不偏移(瞬间切镜+抖遮罩+不回中)',
      gm.includes('centerCameraOnPiece(el, Math.max(1.25, z0 * 1.15), false)') &&
      gm.includes('State._ultCamActive = true') && gm.includes('function syncFxScaleToZoom()') &&
      !gm.includes('centerCameraOnPiece(mine, 1, true);') &&
      bv.includes('@keyframes ultCineShakeHeavy'));

// --- v33.36 性能优化 / A营心流斩击 / 特效方向缩放修复 ---
check('V3331-CG1 双rAF句柄+统一dispose',
      cg.includes('rafFx: null') && cg.includes('rafUi: null') &&
      cg.includes('function stopLoops()') && cg.includes('function startLoops()') &&
      cg.includes('C.dispose = function ()') && cg.includes('C.dispose();'));
check('V3331-CG2 粒子颜色前缀预生成去GC',
      cg.includes('_colorPrefix') && cg.includes('cp: _colorPrefix[c]') &&
      cg.includes('p.cp + al') && !cg.includes('.toFixed(2)'));
check('V3331-FX1 对象池spawn真正复用',
      fxe.includes('function spawn() {') && fxe.includes('var p = take() || {};') &&
      (fxe.match(/var p = spawn\(\);/g) || []).length + (fxe.match(/var bp = spawn\(\);/g) || []).length >= 6);
check('V3331-FX2 粒子缩放上限2.5对齐zoom', fxe.includes('Math.min(2.5, s || 1)'));
check('V3331-G1 LoadingScreen重连 generation 令牌',
      gm.includes('_tickGen') && gm.includes('_boundTick') &&
      gm.includes('const gen = ++this._tickGen') && gm.includes('gen !== this._tickGen') &&
      gm.includes('_lastWidth'));
check('V3331-G2 渲染热路径O(n)查表',
      gm.includes('_effectTypeSet') && gm.includes('_playerById') &&
      gm.includes('_EMPTY_EFFECT_SET') &&
      (gm.match(/players\.find\(me => me\.id === State\.game\.myId\)/g) || []).length <= 2);
const _g3i = gm.indexOf('function clearAllFxTimers');
const _g3b = _g3i < 0 ? '' : gm.slice(_g3i, gm.indexOf('\nfunction ', _g3i + 1));
check('V3331-G3 雷雨timer与闪避提示清理内聚',
      _g3b.includes('_stormLightningTimer') && gm.includes('hideDodgePrompt();'));
check('V3331-S1 广播只序列化一次 + timer跟踪',
      ls.includes('function sendRaw(ws, msg)') && ls.includes('function trackTimer(state, fn, ms)') &&
      ls.includes('clearTrackedTimers(state)') && ls.includes('sendRaw(p.ws, msg)'));
check('V3331-S2 房间延迟回收 + FakeWebSocket清理player',
      ls.includes('lobby.rooms.delete(room.id)') && ls.includes('lobby.players.delete(key)'));
check('V3331-A1 A营心流普攻视频移除改斩击',
      !gm.includes("playUltimateVideo('videos/flow_attack.mp4'") &&
      gm.includes('function playFlowAttackSlash(attackerId, targetId, isCritical)') &&
      gm.includes('playFlowAttackSlash(d.attackerId, d.targetId'));
check('V3331-Z1 屏幕空间长度特效不二次缩放',
      bcss.includes('#effects-layer > .attack-beam') && bcss.includes('scale: var(--fxm, 1);') &&
      bcss.includes('#effects-layer > .chara-random-slash') && bcss.includes('#effects-layer > .sans-gb-beam'));
check('V3331-Z2 大招回中同步fxz + Sans副骷髅缩放类名',
      gm.includes('syncFxScaleToZoom();') && gm.includes('gb-sub') && bcss.includes('--gb-scale'));


// --- v33.36 死亡结算修复 / Chara 月牙剑气 / 斩击锁中心 / 剑型标记 ---
check('V3335-D1 四处漏调路径补齐死亡结算',
      ls.includes('if (p.alive && r && !r.missDeferred && (r.hpDamage || 0) > 0)') &&
      ls.includes('if (jdTarget.alive && jdRes && !jdRes.missDeferred && (jdRes.hpDamage || 0) > 0)') &&
      ls.includes('if (!smashResult.parried && smashTarget.alive && (smashResult.hpDamage || 0) > 0)'));
check('V3335-D2 MISS异步补算结算 + checkDeath尾部全灭兜底',
      ls.includes('if (dRoom) checkDeath(dRoom, state, d.target, d.attacker);') &&
      ls.includes('if (room && !state._gameOver) checkGameOver(room);'));
check('V3335-F1 真刀一段月牙剑气 + 禁止二次缩放白名单',
      gm.includes('function createCharaCrescentQi(a, b, crit, shadow)') &&
      gm.includes('createCharaCrescentQi(l2PieceCenter(d.ownerId) || a, b, false, ks)') &&
      bcss.includes('#effects-layer > .chara-crescent-qi') && bcss.includes('@keyframes charaSwordWave'));
check('V3335-F2 大招12段随机角度斩击中心锁定被禁锢目标',
      ls.includes('center: { x: origin.x, y: origin.y }, targetId: opts.targetId || null') &&
      ls.includes('targetId: victim.id,') &&
      gm.includes('var ctr = (d.targetId && l2PieceCenter(d.targetId))'));
check('V3335-F3 红白刀头顶剑型标记',
      bcss.includes('v33.32 Chara 红刀/白刀标记') &&
      bcss.includes('clip-path: polygon(50% 0, 62% 14%, 62% 56%, 100% 68%'));


// --- v33.36 五处特效重做 ---
check('V3335-A 真刀一段飞行剑气光波（核心/月牙刃/拖尾）',
      gm.includes('function createCharaCrescentQi(a, b, crit, shadow)') &&
      bcss.includes('@keyframes charaSwordWave') &&
      bcss.includes('.chara-crescent-qi .csw-core') &&
      bcss.includes('@keyframes cswCorePulse'));
check('V3335-B 真刀二段锐利直线闪现 + 残影',
      gm.includes("'chara-qi-beam stage2 chara-dash-flash'") &&
      bcss.includes('@keyframes charaDashFlash') && bcss.includes('@keyframes charaDashGhost'));
check('V3335-C 二技能一段锐利直线斩 + 曼哈顿距离2',
      ls.includes('hitIds: spinHitIds') &&
      ls.includes('Math.abs(t.position.x - player.position.x) + Math.abs(t.position.y - player.position.y) > 2') &&
      gm.includes("'chara-spin-linear'") && bcss.includes('@keyframes charaSpinLinear'));
check('V3335-D 二技能二段红白旋球 + 拖尾',
      gm.includes("orb.className = 'chara-spin-orb'") &&
      bcss.includes('repeating-conic-gradient') && bcss.includes('@keyframes charaSpinOrb'));
check('V3335-E 大招红黑渐变斩击 + seq 错峰',
      gm.includes("'white' : 'redblack'") &&
      bcss.includes('@keyframes charaRedBlackSlash') && bcss.includes('#080808') && ls.includes('seq: i,'));
check('V3335-F 屏幕空间白名单 + 低配降级',
      ['chara-dash-flash','chara-dash-ghost','chara-spin-linear','chara-spin-trail','chara-spin-orb']
        .every(function (k) { return bcss.includes('#effects-layer > .' + k); }) &&
      bcss.includes('@media (prefers-reduced-motion: reduce)'));


// --- v33.36 电脑端按键 / 特效节奏 / AI 技能闪避 ---
check('V3335-A 电脑端按键：Sans MISS 统一入口 + Chara 键盘长按',
      gm.includes('function respondSansMiss()') &&
      gm.includes('if (respondSansMiss()) return;') &&
      gm.includes('var _skillKeyHold = Object.create(null)') &&
      gm.includes('useSkill(abId, 2)'));
check('V3335-B Chara 一技能简约弧形剑气 + 大招斩击节奏',
      bcss.includes('clip-path: none') && bcss.includes('chara-pull-ghost') &&
      ls.includes('var batchDelay = sBatch * CHARA_GENOCIDE_BATCH_MS') &&
      bcss.includes('animation: charaRedBlackSlash .22s'));
check('V3335-C AI Sans 技能修复 + 受控闪避',
      ls.includes("'bone_blaster': 6, 'bone_spike': 4, 'judgement': 6") &&
      ls.includes("case 'bone_blaster':") &&
      ls.includes('var AI_SANS_MISS_RATE = 0.45;') &&
      ls.includes('if (target.isAI) return tryAISansMiss('));
check('V3335-D 拉回动画 + 旋刀一段标记斩击延迟0.5s',
      gm.includes("ghost.className = 'chara-pull-ghost'") &&
      bcss.includes('@keyframes charaPullGhost') &&
      ls.includes("skillId: 'chara_spin_red', delay: 500"));
check('V3335-E 三款通用击杀特效皮肤 + Chara杀戮之影',
      ls.includes("id: 'skin-kill-shatter'") && ls.includes("id: 'skin-kill-breach'") &&
      ls.includes("id: 'skin-kill-erase'") && ls.includes("id: 'skin-chara-killer-shadow'") &&
      gm.includes('function playKillSkinFx(') && bcss.includes('@keyframes charaShadowSlash'));


// --- v33.36 斩击公式 / 大招冻结 / 蝶二数值 ---
check('V3335-A Chara红刀斩击12+40%已损 + spin1特效1秒',
      ls.includes('var slashDmg = 12 + Math.round(bsLostHp * 0.4);') &&
      ls.includes("source: 'spin1', skillId: 'chara_spin_red', delay: 500, life: 500") &&
      bcss.includes('.chara-random-slash.redblack.spin1 { animation-duration: .5s; }') &&
      gm.includes("if (d.source === 'spin1') cleanupMs = 760 + (delay || 0);"));
check('V3335-B 每道斩击音效 + 大招开启冻结时间',
      gm.includes("['slash1', 'slash2', 'slash3'][Math.abs(d.seq || 0) % 3]") &&
      ls.includes('state.charaUltFreeze = { ownerId: player.id, startedAt: Date.now() };') &&
      ls.includes('function charaUltFreezeBlocksPlayer(state, player)') &&
      ls.includes("event: 'chara_ult_freeze_skip'"));
check('V3335-C 蝶二刀锋9伤 + 一闪两次完整普攻',
      ls.includes('Math.max(1, Number(w.damage) || 9)') &&
      ls.includes('const bsRes = resolveAttackDamage(room, state, player, bsTarget) || {};') &&
      ls.includes("if (player.characterId === 'lidie2') player.lidie2BladeAura = true;") &&
      gm.includes('造成9伤害'));


// --- v33.36 斩击偏移修复 / 剑气弧度 ---
check('V3336-A 服务端下发原始angle/span + 前端按原始角度重建斩击',
      ls.includes('angle: ang, span: len * 2,') &&
      gm.includes("var slashAng = (typeof d.angle === 'number')") &&
      gm.includes('? d.span * cellPx : (Math.hypot(sb.x - sa.x, sb.y - sa.y) || 160);') &&
      gm.includes('var ctr = (d.targetId && l2PieceCenter(d.targetId)) ||'));
check('V3336-B 大招相机保护覆盖12道斩击(4.4s) + 暗幕1.5s收起',
      (gm.includes("State._camInteractUntil = 0;\r\n    }, 3000);") || gm.includes("State._camInteractUntil = 0;\n    }, 3000);")) &&
      gm.includes("if (cine) { cine.classList.remove('active'); cine.classList.remove('ult-cine-flash'); }") &&
      ls.includes('var batchDelay = sBatch * CHARA_GENOCIDE_BATCH_MS;'));
check('V3336-C 剑刃形状（v33.38 蝶二橄榄形，兼容历史弧刃）',
      (bcss.includes('width: 42px; height: 26px;') || bcss.includes('width: 68px; height: 26px;')) &&
      (bcss.includes('border-radius: 40% 60% 60% 40%;') || bcss.includes('border-radius: 50%;')) &&
      !bcss.includes('left: 6px; top: 8px; width: 64px; height: 44px;'));
check('V3336-D 屠刀6星+血崩(25%技能伤/9%已损/20%自愈/5%上限)',
      pv.includes("w6_butcher: { id: 'w6_butcher', name: '屠刀', star: 6") &&
      pv.includes("'w8_crown_shard', 'w6_butcher', 'w15_blood_rage']") &&
      ls.includes("tpl.wpnPassive === 'butcher_blood') tpl.skillDamageMult *= 1.25") &&
      ls.includes('const extra = Math.round(lost * 0.09);') &&
      ls.includes('Math.round((player.maxHp || 0) * 0.20)') &&
      ls.includes('const hpCapGain = Math.round(skillDmgSum97 * 0.05);'));


// --- v33.37 大招未命中/击杀减CD + 死亡特效皮肤 ---
check('V3337-A 大招未命中/击杀目标减3回合CD',
      ls.includes('function charaGenocideCdReduce(room, state, owner, reason)') &&
      ls.includes("owner.skillCooldowns['chara_genocide'] = Math.max(0, cur - 3);") &&
      ls.includes("charaGenocideCdReduce(room, state, owner, '未命中')") &&
      ls.includes("charaGenocideCdReduce(room, state, owner, '击杀目标')") &&
      ls.includes("event: 'chara_genocide_cd_reduce', ownerId: owner.id, reason: reason"));
check('V3337-B 死亡特效皮肤：死亡方触发+保留击杀视觉音效+置顶',
      ls.includes('victimSkinId: target.equippedSkin || null') &&
      gm.includes('var deathSkin = (isKillSkin ? myKillSkin : null) || d.victimSkinId || casterSkinOf(d.victimId);') &&
      gm.includes("createFireworkBurst(d.victimId, true);") &&
      gm.includes("AudioSystem.play('hit2');") &&
      gm.includes("var layer = $('game-screen') || $('effects-layer');") &&
      gm.includes('State._deathSkinVictims[String(victimId)] = true;') &&
      bcss.includes('z-index: 79;'));
check('V3337-C 皮肤改名死亡特效 + 三款 fx 文案',
      ls.includes("fx: '死亡特效：棋子碎成蓝色粒子，3秒后消散'") &&
      ls.includes("fx: '死亡特效：天降巨剑插地，3秒后消散'") &&
      ls.includes("fx: '死亡特效：棋子化作金色粒子飘走，3秒后消散'") &&
      bcss.includes("#game-screen > .kill-shatter, #game-screen > .kill-breach,"));


// --- v33.38 一技能剑气改蝶二刀锋形状 / 大招斩击从无到有 ---
check('V3338-A 一技能剑气改蝶二刀锋同款形状+拖尾',
      bcss.includes('width: 42px; height: 26px;') &&
      bcss.includes('border-radius: 40% 60% 60% 40%;') &&
      bcss.includes('animation: cswBladeStretch .42s linear forwards') &&
      bcss.includes('display: block !important') &&
      bcss.includes('@keyframes cswBladeStretch'));
check('V3338-B 皮肤剑气同款形状仅改黑红+红拖尾',
      bcss.includes('linear-gradient(90deg, rgba(8,8,12,.1), #0a0a0f 42%, #b81228 78%, #ff3348 100%)'));
check('V3338-C 大招斩击从无到有(scaleX(0)生长到全长)',
      bcss.includes('transform: rotate(var(--cqa,0deg)) scaleX(0);') &&
      bcss.includes('transform: rotate(var(--cqa,0deg)) scaleX(0) scaleY(.2);') &&
      !bcss.includes('transform: rotate(var(--cqa,0deg)) scaleX(.1);'));


// --- v33.39 旋刀二段方向 / 局末清场 / PVE队友击杀 ---
check('V3339-A 旋刀二段原始angle下发 + 旋球消费--cqa',
      ls.includes('angle: Math.atan2(sy, sx), span: 4') &&
      gm.includes("var spinAng = (typeof d.angle === 'number')") &&
      bcss.includes('rotate(var(--cqa,0deg)) translateX(100%)'));
check('V3339-B 局末统一清场函数与三入口',
      gm.includes('function resetBattlePresentation()') &&
      gm.includes("document.querySelectorAll('#game-screen > .kill-skin-fx')") &&
      gm.includes('State._deathSkinVictims = {};') &&
      (gm.match(/resetBattlePresentation\(\);/g) || []).length >= 3);
check('V3339-C PVE队友击杀算玩家击杀(PVP不误伤)',
      gm.includes("if (g.mode === 'pve') {") &&
      gm.includes('me.team === killer.team) return true'));


// --- v33.40 逐刀百分比伤害 / 0.5s斩击演出锁 / 三叉戟上限5 ---
check('V3340-A 大招逐刀按当前血量重算伤害',
      ls.includes('function applyCharaSlashLineDamage(room, state, attacker, geom, opts)') &&
      ls.includes('var curLost = Math.max(0, (t.maxHp || t.hp) - t.hp);') &&
      ls.includes('function scheduleCharaSlash(state, fn, delay)') &&
      ls.includes('function flushCharaGenocideSlashes(room, state)'));
check('V3340-B 斩击0.5s从无到有变粗 + 大招演出锁',
      bcss.includes('animation: charaRedBlackSlash .22s ease-out forwards;') &&
      bcss.includes('.chara-random-slash.redblack.spin1 { animation-duration: .5s; }') &&
      ls.includes('function charaUltPresentationBlocks(state, player)') &&
      gm.includes("case 'chara_ult_presentation':"));
check('V3340-C 溺尸王场上三叉戟最多5把',
      ls.includes('var MAX_FIELD_TRIDENTS = 5;') &&
      ls.includes('const lrTridentStays = lrHadTrident || lrCountBefore < MAX_FIELD_TRIDENTS;') &&
      ls.includes('parked: lrTridentStays, fieldTridents: countFieldTridents(state)'));


// --- v33.41 新角色 TV-壹 ---
check('V3341-A TV-壹定义/注册/血量特例/贴图',
      ls.includes("'tv_yi': { id: 'tv_yi', name: 'TV-壹'") &&
      /def\.id === 'chara'( \|\| def\.id === '[^']+')* \? 1 : HP_BALANCE_MULT/.test(ls) &&
      ls.includes("id: 'tv_yi', name: 'TV-壹', rarity: 'epic', icon: '🥊', price: 250") &&
      exists('www/images/tv_yi.jpg') && exists('www/sounds/punch.wav'));
check('V3341-B 四技能：强化/吸掌/蓄意轰拳/抱摔',
      ['tv_empower', 'tv_grab', 'tv_charged_fist', 'tv_suplex'].every(s => ls.includes("case '" + s + "':")) &&
      ls.includes('const hitTimes = Math.max(1, player.tvHitsTakenLastTurn || 0);') &&
      ls.includes("type: 'vulnerable', duration: 2, ampPct: 0.3, source: 'tv_suplex'") &&
      ls.includes("type: 'tvGuard', duration: 5"));
check('V3341-C 前端白名单/拳击音效/拳风CSS',
      gm.includes("'tv_charged_fist': '蓄意轰拳'") &&
      gm.includes("case 'tv_charged_fist': AudioSystem.play('punch')") &&
      gm.includes("_tvPuncher = !!(State.game && State.game.players") &&
      audio.includes("punch: 'sounds/punch.wav'") &&
      bcss.includes('.skill-beam.punch {'));


// --- v33.42 TV抱摔15伤害/霸体/控免 + 满潜强化 ---
check('V3342-A 抱摔15伤害+霸体3回合 + 强化一次性免控',
      ls.includes("type: 'tvPoise', duration: 3, source: 'tv_suplex'") &&
      ls.includes("type: 'tvControlWard', charges: 1, source: 'tv_empower'") &&
      ls.includes("applyDamage(t, 15, state, player, { skillId: 'tv_suplex' })") &&
      ls.includes("e.type === 'control_immune' || e.type === 'nether_star' || e.type === 'tvPoise'"));
check('V3342-B 满潜：Sans额外炮 / Chara吸血CD / TV距离护盾',
      ls.includes('function sansPotentialExtraBlaster(room, state, player)') &&
      ls.includes("if (charId === 'chara') tpl.lifesteal = (tpl.lifesteal || 0) + 0.20") &&
      ls.includes("if (player.characterId === 'chara' && potMax(player) && cd > 1) cd = cd - 1;") &&
      ls.includes('const tvGrabReach = 4 + (potMax(player) ? 1 : 0);') &&
      ls.includes("who.characterId === 'tv_yi' && potMax(who)) amt = Math.round(amt * 1.1)"));
check('V3342-C 前端状态栏/选点提示/满潜高亮',
      gm.includes("'tvPoise':") && gm.includes("'tvControlWard':") &&
      gm.includes('落点周围2格敌人各受15伤害+30%易伤+击晕') &&
      gm.includes('const tvPotBonus ='));


// --- v33.43 斩击分批/红幕时序 + 坦克PVE血量翻倍 ---
check('V3343-A 斩击220ms错峰分批 + 红幕4.5s等斩击放完',
      ls.includes('var CHARA_GENOCIDE_INBATCH_MS = 150;') &&
      ls.includes('var CHARA_GENOCIDE_OVERLAY_MS = 3000;') &&
      ls.includes('var slashDelay = batchDelay + (sInBatch > 0 ? CHARA_GENOCIDE_INBATCH_MS : 0);') &&
      bcss.includes('animation: charaUltRed 3s ease-out forwards;'));
check('V3343-B 坦克职业PVE血量翻倍',
      ls.includes("if (tpl.class && tpl.class.indexOf('坦克') >= 0)") &&
      ls.includes('tpl.hp = Math.round(tpl.hp * 2);'));


// --- v33.46 第三幕白银之城 + 地狱怪物强化 ---
check('V3344-A 第三幕/第十二章/五关',
      pv.includes("{ id: 3, name: '白银之城'") &&
      pv.includes("{ id: 12, name: '白银之城'") &&
      [1, 2, 3, 4, 5].every(function (n) { return pv.includes("id: '12-" + n + "'"); }));
check('V3344-B 三张贴图与救援CG入包',
      ['banana_cat_gos.jpg', 'mob_king_guard.jpg', 'mob_boss_silver_ii.jpg']
        .every(function (n) { return exists('www/images/' + n); }) &&
      exists('www/images/cg12/rescue.jpg'));
check('V3344-C 盾阵120甲/流血/燃烧/潜行守卫',
      ls.includes('shieldAura: { radius: 1, armor: 120 }') &&
      ls.includes('attackBleed: { stacks: 1, duration: 3 }') &&
      ls.includes('attackBurn: { damage: 4, duration: 2 }') &&
      ls.includes('patrolVision: 2') && ls.includes('function pvePatrolGuardDetect'));
check('V3344-D 分支解锁与地狱强化',
      pv.includes("if (stageId === '12-2') return !!(s.failedStages && s.failedStages['12-1'])") &&
      pv.includes('var HELL_BASE = 5.00, HELL_PER_LEVEL = 0.05, HELL_MAX = 8.00, HELL_BOSS_HP_FLOOR = 10000;') &&
      ls.includes('const PVE_HELL = { base: 5.00, perLevel: 0.05, max: 8.00, bossHpFloor: 10000 };') &&
      ls.includes('Math.round(hpDmg * 0.12)'));


// --- v33.46 S7执行者 / 逐段斩击 / 皮肤 / 排位 / 守卫 ---
const bp = read('www/js/battle-preload.js');
check('V3345-A Chara 12道逐段斩击300ms',
      ls.includes('var slashBatchPlan = [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]') &&
      ls.includes('var batchDelay = sBatch * CHARA_GENOCIDE_BATCH_MS') &&
      ls.includes('var CHARA_GENOCIDE_VISUAL_MS = 220') &&
      bcss.includes('animation: charaRedBlackSlash .22s ease-out forwards;'));
check('V3345-B 皮肤可卸下 + 任意角色死亡触发死亡特效',
      ls.includes("if (data.unequip === true || data.skinId === null") &&
      ls.includes("send(ws, 'skin_unequipped'") &&
      gm.includes('window.unequipSkin = function(id)') &&
      gm.includes('var deathSkin = (isKillSkin ? myKillSkin : null) || d.victimSkinId') &&
      ls.includes('ownedSkins: player.ownedSkins.slice()'));
check('V3345-C 排位结算以服务端 queueType 为准',
      ls.includes("queueType: room.queueType || 'casual'") &&
      gm.includes("var settledQueueType = data.queueType || State.pvpQueueType || 'casual'"));
check('V3345-D 第三幕守卫强化与国王召唤',
      ls.includes('hp: 460, attack: 54, attackRange: 2, moveRange: 2, armor: 28') &&
      ls.includes("id: 'royal_guard_call'") &&
      ls.includes('if (!base && mobDef) {') &&
      ls.includes('caster._pveLastSummonKey === summonKey') &&
      pv.includes('hp: 460, atk: 54, range: 2, armor: 28'));
check('V3345-E 手机震动与剧情称谓',
      gm.includes('function vibrateDevice(pattern)') &&
      gm.includes("msg.data.event === 'steve_ult_cast'") &&
      gm.includes('vibrateDevice(18)') &&
      pv.includes('蝶四（李蝶四号分身）') && pv.includes('blood（刺客blood）'));
check('V3345-F 对局加载遮罩不会被预热进度卡住',
      bp.includes('if (!S.done && !L.completing) L.target = Math.min(86, 12 + S.progress * 0.84);'));


// --- v33.46 结算即关房 / Chara跟随目标 / 程序化BGM ---
check('V3346-A 结算即关房 + 显式 close_room',
      ls.includes('function closeGameRoom(room) {') &&
      ls.includes("case 'close_room':") &&
      ls.includes('function handleCloseRoom(ws, player, data) {') &&
      gm.includes("send('close_room', { roomId: (State.game && State.game.roomId) || null })"));
check('V3346-B Chara大招落点跟随触发时目标',
      ls.includes('targetId: genMarkedTarget ? genMarkedTarget.id : null') &&
      ls.includes('p.id === entry.targetId') &&
      ls.includes('var fireX = victim && victim.position ? victim.position.x : entry.x;'));
check('V3346-C 8首程序化BGM与场景接入',
      audio.includes('const SYNTH_TRACKS = {') &&
      ['pve_hub','pve_battle','silver_city','dungeon','ranked','victory','defeat','story'].every(t => audio.includes(t + ': {')) &&
      audio.includes('renderSynthBgm(libItem.synth)') &&
      gm.includes("AudioSystem.playBgm('pve_hub')") &&
      gm.includes("State.pvpQueueType === 'ranked') AudioSystem.playBgm('ranked')"));
check('V3346-D TV-壹贴图换为新素材',
      require('crypto').createHash('md5').update(fs.readFileSync(path.join(tmp, 'www/images/tv_yi.jpg'))).digest('hex') === '683b56a4fd86307586a09ff61343c7d9');


// --- v33.47 竖屏可玩 + 云端联机 + Chara 伤害调整 ---
const manifest = JSON.parse(read('www/manifest.json'));
check('V3347-A1 PWA 不强制横屏（orientation any）', manifest.orientation === 'any');
const _rh = bv.indexOf('#game-screen #rotate-hint {');
check('V3347-A2 竖屏遮罩降级为提示条且不拦截触摸',
      bv.includes('#game-screen #rotate-hint { position: absolute; }') &&
      bv.includes('#game-screen #rotate-hint.hint-faded { opacity: 0;') &&
      bv.slice(_rh, _rh + 700).includes('justify-content: flex-start;') &&
      bv.slice(_rh, _rh + 700).includes('pointer-events: none;'));
check('V3347-A3 竖屏自适应媒体查询 + 横屏布局保留',
      bv.includes('@media (orientation: portrait)') &&
      bv.includes('battle-left { width: min(84px') &&
      bv.includes('@media (orientation: landscape) and (max-height: 500px)') &&
      bv.includes('@media (orientation: landscape) and (max-height: 620px)'));
check('V3347-A4 提示3秒淡出 + 无原生桥不请求全屏',
      gm.includes("hint.classList.add('hint-faded'); }, 3000);") &&
      gm.includes('var nativeHandled = _nativeOrientation(on);'));
check('V3347-B1 云端地址常量+本地保存',
      gm.includes("var CLOUD_SERVER_DEFAULT = '';") &&
      gm.includes("localStorage.getItem('mc_cloud_server')"));
check('V3347-B2 联机弹窗云端区 + 一键连接',
      gm.includes('☁️ 云端联机（推荐）') &&
      gm.includes('id="cloud-server-input"') &&
      gm.includes('onclick="connectToCloud()"') &&
      gm.includes('window.connectToCloud = function() {'));
check('V3347-B3 云端 ws/wss 协议推导 + 局域网入口保留',
      gm.includes("(location.protocol === 'https:' ? 'wss://' : 'ws://') + host") &&
      gm.includes('window.showJoinHostModal = function()') &&
      gm.includes('window.scanLanHosts = async function()'));
check('V3347-C1 拉回伤害 5×格子数 + 白刀追斩8',
      ls.includes('var dmg = 5 * moved; // v33.47') &&
      ls.includes("charaHit(room, state, player, t, 8, { skillId: 'chara_true_blade_white' }); // v33.47") &&
      !ls.includes('var dmg = Math.max(2, 2 * moved);'));
check('V3347-C2 分裂小剑气5 + 大招每道6+15%已损',
      ls.includes("charaHit(room, state, attacker, t, 5, { skillId: 'chara_split_qi' }); // v33.47") &&
      ls.includes('var dmg = 6 + Math.round(lost * 0.15); // v33.47') &&
      ls.includes('return 6 + Math.round(curLost * 0.15); // v33.47'));
check('V3347-C3 描述文案同步',
      ls.includes('12段(6+15%已损)斩击') &&
      ls.includes('按格数×5伤害') &&
      ls.includes('击退+8伤+分裂3发5伤小剑气'));

// --- v33.48 资源轻量化 ---
const vidDir = path.join(tmp, 'www/videos');
const musDir = path.join(tmp, 'www/music');
const dirSize = d => fs.readdirSync(d).reduce((s, f) => s + fs.statSync(path.join(d, f)).size, 0);
check('V3348-L1 视频目录 <7MB（原21MB）', dirSize(vidDir) < 7 * 1024 * 1024);
check('V3348-L2 音乐目录 <16MB（v33.70 新增豆包BGM）', dirSize(musDir) < 16 * 1024 * 1024);
check('V3348-L3 7视频+9BGM 均在包内',
      fs.readdirSync(vidDir).filter(f => f.endsWith('.mp4')).length === 7 &&
      fs.readdirSync(musDir).filter(f => f.endsWith('.mp3')).length === 9);

// --- v33.52 昼夜 + 香蕉猫 + Chara定身 + PVE百分比豁免 ---
check('V3352-A1 八时段系统（8时段轮换+状态下发+前端指示器）',
      ls.includes('const TIME_PHASES = [') && ls.includes('const DAY_NIGHT_CYCLE = TIME_PHASES.length;') &&
      ls.includes('function dayNightAt(bigTurn)') &&
      ls.includes('function refreshDayNight(room, state)') && ls.includes('dayNight: state.dayNight || null,') &&
      ls.includes("event: 'day_night_change'") && idx.includes('id="daynight-indicator"') &&
      gm.includes('function renderDayNightIndicator') && bv.includes('.daynight-indicator'));
check('V3352-B1 香蕉猫定义/三处注册/贴图',
      ls.includes("'banana_cat': { id: 'banana_cat'") && ls.includes("{ id: 'banana_cat', name: 'GOS会长香蕉猫'") &&
      ls.includes("'banana_cat'", ls.indexOf('const AI_CHAR_POOL')) &&
      ls.includes("image: 'images/banana_cat_gos.jpg'") && exists('www/images/banana_cat_gos.jpg'));
check('V3352-B2 五技能与被动钩子',
      ['starfield_domain','star_thrust','midnight_slash','moonfall'].every(s => ls.includes("id: '" + s + "'")) &&
      ls.includes('function bcBasicAttackDamage(state)') && ls.includes('function bcAddSilentNight(state, target, amount)') &&
      ls.includes('function bcTeamHasACamp(state, owner)') && ls.includes('attackCritRate += bcMarks * 0.05'));
check('V3352-B3 星辰领域星爆/突刺次数/午夜20段/8陨石',
      ls.includes('var bcDomainTurns = 5;') && ls.includes('bcAddSilentNight(state, t, 2)') &&
      ls.includes("skillId: 'starfield_domain', element: 'nature', ignoreArmor: true, noPveAmp: true") &&
      ls.includes('var stHits = 1 + stStacks;') && ls.includes('radius: 6, turnsLeft: bcDomainTurns') &&
      ls.includes('for (var msI = 0; msI < 20; msI++)') && ls.includes('var msDmg = msLast ? 3 : 2;') &&
      ls.includes('for (var mfI = 0; mfI < 8; mfI++)'));
check('V3352-C1 Chara大招不冻结时间+命中目标定身',
      ls.includes('if (false && room && player) {') &&
      ls.includes("victim.effects.push({ type: 'pve_root', duration: 2, source: 'chara_genocide', label: '屠杀·定身' })"));
check('V3352-D1 PVE百分比伤害豁免 noPveAmp',
      ls.includes("var pctNoAmp = !!opts.noPveAmp && !!(state && state.mode === 'pve');") &&
      ls.includes('damageOpts: { noPveAmp: true }') &&
      ls.includes("let abCapOpts = { element: 'fire', noPveAmp: true };"));
check('V3352-E1 前端香蕉猫六处白名单+特效+CSS',
      gm.includes('function playBananaCatFx(d)') && gm.includes('playBananaCatFx(msg.data);') &&
      gm.includes("'starfield_domain': '🌌'") && gm.includes("'blink_strike', 'midnight_slash'") &&
      ls.includes('silentNightStacks: bcSilentNightStacks(gp),') && gm.includes('function silentNightMarkHtml(stacks)') &&
      bcss.includes('.piece-silent-night') && bcss.includes('.bc-meteor') && bcss.includes('.bc-domain-ring') && bcss.includes('bcMidnightSlash'));

// --- v33.52 新增：勋章兑换传说 / 人机排位与AI强化 / 旧NPC删除与兑换码 ---
check('V3352-F1 战令勋章可兑换传说角色',
      daily.includes("id: 'sans',           name: 'Sans',         icon: '💀', cost: 6, legendary: true") &&
      daily.includes("id: 'chara',          name: 'Chara',        icon: '🗡️', cost: 6, legendary: true") &&
      daily.includes("id: 'banana_cat',     name: 'GOS会长香蕉猫', icon: '🐱', cost: 6, legendary: true") &&
      gm.includes('medal-buy'));
check('V3352-F2 排位人机计分 + AI全属性+50%',
      ls.includes("queueType: data.queueType === 'ranked' ? 'ranked' : 'casual'") &&
      /send\(ws, 'match_found', \{ roomId, mode, (brawlMode: room\.brawlMode \|\| null, )?isAI: true, queueType: room\.queueType \}\);/.test(ls) &&
      ls.includes('const AI_PVP_STAT_MULT = 1.5;') &&
      ls.includes('if (p.isAI && !isPve && !isBossMode && !p.isBoss)'));
check('V3352-F3 旧NPC删除 + GOS兑换码',
      !ls.includes("'banana_cat_gos': { id: 'banana_cat_gos'") &&
      ls.includes("'GOS是最强的工会': { reward: 0, desc: 'GOS会长香蕉猫角色', character: 'banana_cat'") &&
      ls.includes('var codeKey = REDEEM_CODES[rawCode] ? rawCode : code;') &&
      exists('www/images/banana_cat_gos.jpg'));


// --- v33.52 自动更新 ---
check('V3352-U1 PC更新IPC',
      fs.readFileSync(path.join(ROOT,'desktop-app','preload.js'),'utf8').includes("exposeInMainWorld('DesktopUpdate'") &&
      fs.readFileSync(path.join(ROOT,'desktop-app','main.js'),'utf8').includes("ipcMain.handle('update:download'"));
check('V3352-U2 前端更新入口',
      gm.includes('window.checkForUpdate') && idx.includes('id="update-overlay"'));

// --- v33.52 本版四需求 ---
check('V3352-NEW1 真刀二段无视地形障碍（服务端+前端）',
      ls.includes('真刀二段位移斩击无视地形障碍物') &&
      gm.includes('if (!bcStage2 && isBuildingAtFE(x, y)) continue;'));
check('V3352-NEW2 武器/护甲单件卖出二次确认',
      pv.includes('function confirmSellWeapon(instId, fromCid)') &&
      pv.includes('function confirmSellGear(defId, fromCid)') &&
      pv.includes('sellWConfirm: function (instId, cid)') &&
      pv.includes('sellGConfirm: function (gid, cid)'));
check('V3352-NEW3 护甲潜能（数据/面板/服务端减伤）',
      pv.includes('function gearPotentialBonus(defId)') &&
      pv.includes('g.potential = pot + 1;') &&
      pv.includes('mul += gearPotentialBonus(r.gear).hpPct') &&
      ls.includes('tpl.gearReduce = (gearInfo && gearInfo.reduce ? gearInfo.reduce : 0) +') &&
      ls.includes('hpDamage * (1 - target.gearReduce)'));
check('V3352-NEW4 香蕉猫区间增伤统一模型',
      ls.includes('v33.52 香蕉猫 PVE 统一伤害模型') &&
      ls.includes('var lo = Math.max(1, Math.round(min * amp));') &&
      ls.includes('amp: amp, lo: lo, hi: hi'));
check('V3352-NEW5 星辉剑为刺客武器',
      pv.includes("suitClasses: ['刺客']") &&
      pv.includes('v33.52：星辉剑为刺客武器'));

// --- v33.53 危机合约：重启测试 ---
check('V3353-NEW1 独立入口 + 三波配置（含监守者10000血）',
      idx.includes('PVE.contractEnter()') && idx.includes('id="contract-home"') &&
      pv.includes("label: '第一波'") && pv.includes("label: '第二波'") && pv.includes("label: '第三波'") &&
      pv.includes("kind: 'boss_warden', count: 1, bossHpFloor: 10000") &&
      ls.includes("kind: 'boss_warden', count: 1, bossHpFloor: 10000"));
check('V3353-NEW2 9敌方标签 + 7我方限制定义',
      ['regen','resistance','vitality','power','immune','recovery','speed','clone','decapitate']
        .every(k => ls.includes("id: '" + k + "'")) &&
      ['bind','weak','slow','fragile','silence','noSkill','fatigue']
        .every(k => ls.includes("id: '" + k + "'")) &&
      pv.includes('var CONTRACT_TAGS = [') && pv.includes('var CONTRACT_LIMITS = ['));
check('V3353-NEW3 波次推进 + 契约状态广播',
      ls.includes('function spawnContractWave(room)') && ls.includes('spawnContractWave(room);') &&
      ls.includes('pveContract: publicContractInfo(state)') &&
      ls.includes('contract: publicContractInfo(state)') &&
      gm.includes('if (d.pveContract !== undefined)'));
check('V3353-NEW4 敌方标签战斗消费点',
      ls.includes('target.contractImmune') && ls.includes('target.contractRegen > 0') &&
      ls.includes('target.contractResist') && ls.includes('attacker.contractPowerMul > 1') &&
      ls.includes('aiPlayer.contractRecovery > 0') && ls.includes('aiPlayer.contractSpeed') &&
      ls.includes('aiPlayer.contractDecapitate'));
check('V3353-NEW5 我方限制战斗消费点',
      ls.includes('if (p.contractBind) return false;') && ls.includes('attacker.contractWeak > 0') &&
      ls.includes('player.contractSlow') && ls.includes('target.contractFragile') &&
      ls.includes('attacker.contractSilence') && ls.includes('player.contractNoSkill') &&
      ls.includes('nextPlayer.contractFatigue'));
check('V3353-NEW6 契约字段同步到单位顶层',
      ls.includes('function syncContractFields(unit)') && ls.includes('syncContractFields(gp);') &&
      ls.includes('syncContractFields(clone);'));
check('V3353-NEW7 前端透传 + 独立结算 + 成就章门槛',
      pv.includes('payload.contract = {') && gm.includes('isContract: !!pveInfo.contract') &&
      pv.includes('if (info.isContract) { contractOnBattleEnd(win, info); return; }') &&
      ls.includes('specialBadge: ct.selectedCount >= 5') && ls.includes('platedBadge: ct.selectedCount >= 10') &&
      pv.includes('cnt >= 10') && pv.includes('cnt >= 5'));
check('V3353-NEW8 局内波次 HUD + 跨局清理 + 样式',
      gm.includes('function renderContractHud()') && gm.includes("var ctHud = $('contract-hud');") &&
      pcss.includes('#contract-hud') && pcss.includes('.contract-pick'));
check('V3353-NEW9 危机合约独立存档与迁移',
      pv.includes('contract: { clears: 0, best: 0, badgeSpecial: false, badgePlated: false, runs: 0 }') &&
      pv.includes("['clears', 'best', 'runs'].forEach"));

// --- v33.70 本版需求 ---
check('V3357-1 PVE 仓库入口与批量升级 API',
      pv.includes('PVE.openWarehouse()') && pv.includes('function warehouseModal()') &&
      ['openWarehouse: warehouseModal', 'whWpnLvUp: whWpnLvUp', 'whWpnBreak: whWpnBreak',
       'whGearLvUp: whGearLvUp', 'whGearBreak: whGearBreak', 'whGearRefine: whGearRefine']
        .every(x => pv.includes(x)));
check('V3357-2 护甲装备栏对齐 UI 与 CSS',
      pv.includes('v33.55：潜能/精锻/被动说明移入 pve-opt-name 内') &&
      ['.pve-opt-name { display: block; line-height: 1.5; }',
       '.pve-opt-name .pve-pot-line { display: block;',
       '.pve-opt .pve-opt-val { align-self: flex-start;', '.pve-wh-open {']
        .every(x => pcss.includes(x)));
check('V3357-3 三种死亡特效精致化（蓝色碎片/落剑/金色流沙）',
      gm.includes('var cls = null, life = 3200;') && gm.includes("el.style.setProperty('--piece-size'") &&
      gm.includes('var sCnt = 34;') && gm.includes('var eCnt = 30;') &&
      ['<b class="ks-core"></b>', '<b class="ks-ground"></b>',
       '<b class="kb-sword"><i class="kb-blade"></i><i class="kb-guard"></i><i class="kb-hilt"></i></b>',
       '<b class="ke-soul"></b>'].every(x => gm.includes(x)) &&
      ['@keyframes killShardFall', '@keyframes kbSwordDrop', '@keyframes killMoteDrift']
        .every(x => bcss.includes(x)));
check('V3357-4 香蕉猫大招 3 格目标 + 开局 CD',
      ls.includes("moonfall: (charData.ultimate && charData.ultimate.cd) || 7") &&
      ls.includes('manhattanDistance(player.position, p.position) <= 3;') &&
      ls.includes("message: '3格内没有敌人可砸'") && ls.includes("'moonfall': 3") &&
      gm.includes("skillId === 'moonfall'"));
check('V3357-5 芥末三技能召回（CD2 + 事件 + 前端入口）',
      ls.includes("id: 'mustard_heart', name: '钢铁之心', cd: 2") &&
      ls.includes("skillId: 'mustard_heart_recall'") && ls.includes("event: 'mustard_heart_recall'") &&
      gm.includes('const linkedPuppet = myPuppets.find(s => s.heartLinked') &&
      gm.includes("e === 'mustard_heart_recall'"));
check('V3357-6 芥末傀儡攻击 9/6/12 + 受击跳过成长',
      ['hp: 45, attack: 9,  armor: 3', 'hp: 59, attack: 6,  armor: 7',
       'hp: 45, attack: 12, armor: 3',
       'if (summon && summon.mustardPuppet && d > 0) summon._growthBlocked = true;',
       'growthSkipped: !!s.growthSkipped'].every(x => ls.includes(x)));
check('V3357-7 三叉戟爆炸 18 伤 + 雷柱/核心/火花特效 + 音效',
      ls.includes('const blastBase = 18; // v33.55') &&
      ["'tc-blast-core'", "'tc-blast-bolt'", "'tc-blast-spark'",
       "case 'trident_carnival': AudioSystem.play('lightning')"].every(x => gm.includes(x)) &&
      ['@keyframes tcBlastCore', '@keyframes tcBlastBolt', '@keyframes tcBlastSpark']
        .every(x => bcss.includes(x)));

check('V3358-8 史蒂夫【战神之刃】：两次解锁/3格无视盾甲/随机击晕/蓝色横扫金色粒子',
      ls.includes('steveUltUseCount: 0') && ls.includes("name: '战神之刃'") &&
      ls.includes('ignoreArmor: true, ignoreShield: true, ignoreDamageReduction: true') &&
      ls.includes("event: 'war_god_blade'") && gm.includes('function playSteveWarGodFx(d)') &&
      ['.wg-blade-sweep {', '.wg-stun-mote {', '@keyframes wgSweep', '@keyframes wgMote'].every(x => vcss.includes(x)));
check('V3358-9 角色语音 299 条入包（蝶二/蝶四/溺尸王为视频原声）',
      ['lidie2_s1.mp3','lidie2_s2.mp3','lidie2_s1b.mp3','lidie2_s2b.mp3','lidie2_s3.mp3','lidie2_ult.mp3',
       'lidie4_s1.mp3','lidie4_s1b.mp3','lidie4_s2.mp3','lidie4_s3.mp3','lidie4_ult.mp3','lidie4_kill.mp3',
       'drowned_king_idle.mp3','steve_ult.mp3']
        .every(f => exists('www/voice/' + f)) &&
      fs.readdirSync(path.join(tmp, 'www/voice')).filter(f => f.endsWith('.mp3')).length >= 299 &&
      audio.includes('playVoice, stopVoice'));
check('V3359-1 二/三技能语音入包（steve_s2/s3 + execution_dragon_s2/s3）',
      ['steve_s2.mp3','steve_s3.mp3','execution_dragon_s2.mp3','execution_dragon_s3.mp3',
       'mustard_s2.mp3','mustard_s3.mp3'].every(f => exists('www/voice/' + f)) &&
      ['steve','mustard','execution_dragon'].every(c => (audio.includes(c + ':') && audio.includes(c + '_s2.mp3'))));
check('V3358-10 四首原创BGM入包 + 曲库循环切换',
      ['bgm_the_end.mp3','bgm_shenjiao.mp3','bgm_fen.mp3','bgm_blood_cross.mp3']
        .every(f => exists('www/music/' + f)) &&
      gm.includes('window.cycleBgmTrack') && gm.includes("localStorage.setItem('mc_bgm_override'") &&
      ['the_end:', 'shenjiao:', 'fen:', 'blood_cross:'].every(k => audio.includes(k)));

check('V3361-1 蛇刃Him 四形态定义与四张贴图入包',
      ls.includes("'snake_him': { id: 'snake_him'") &&
      ['sh_dash','sh_sweep','sh_heavy','sh_charge','sh_bind','sh_extend','sh_coil','sh_hook','sh_storm']
        .every(x => ls.includes(x)) &&
      ['snake_him_black.jpg','snake_him_liberated.jpg','snake_him_devoured.jpg','snake_him_yohun.jpg']
        .every(f => exists('www/images/' + f)));
check('V3361-2 四形态门控：每形态仅对应技能，大招仅噬魂可用',
      ls.includes('SNAKE_HIM_FORM_ABILITIES') && ls.includes("return (gp.snakeForm === 'devoured')") &&
      ls.includes("skillId !== 'form_shift' && !isUltimate"));
check('V3361-3 蓄力5能量进化 + 被击败形态切换与20伤爆发',
      ls.includes('player.snakeEnergy >= 5') && ls.includes("snakeHimTransform(room, state, player, 'devoured'") &&
      ls.includes("shBurst ? 'yohun' : 'liberated'") && ls.includes('applyDamage(q, 20, state, target'));
check('V3361-4 伸展/风暴多段伤害、削甲与5%易伤',
      ls.includes('for (let i = 0; i < 10; i++)') && ls.includes('for (let i = 0; i < 20; i++)') &&
      ls.includes("source: 'snake_storm'") && ls.includes("t.armor = Math.max(0, (t.armor || 0) - 2)"));
check('V3361-5 蛇刃链/风暴特效与语音闪避混音入包',
      gm.includes('function playSnakeHimFx(d)') && gm.includes('playSnakeHimFx(msg.data)') &&
      ['.sh-blade-seg {', '.sh-storm-ring {', '@keyframes shSeg', '@keyframes shStorm'].every(x => vcss.includes(x)) &&
      audio.includes('const SFX_DUCK_LEVEL = 0.34') && audio.includes('duckSfxForVoice(buf.duration'));

check('V3362-1 战令勋章商店含蛇刃Him售价7',
      daily.includes("id: 'snake_him'") && daily.includes('cost: 7') && gm.includes('medalItem.cost'));
check('V3362-2 PVP/PVE 兑换码 qwert 已入包',
      ls.includes("'qwert': { reward: 0, desc: '蛇刃Him角色'") && pv.includes("'qwert': { char: 'snake_him'"));
check('V3362-3 PVE 死亡形态切换修复（无未定义 room）',
      ls.includes('const shDmgRoom = opts.room || findPlayerRoom(target.id)') &&
      ls.includes('snakeHimTransform(shDmgRoom, state, target'));
check('V3362-4 PVE 6★蛇刃/撕咬词条入包',
      pv.includes('w6_snake_blade') && pv.includes("passive: { id: 'snake_bite'") &&
      ls.includes("wpnPassive === 'snake_bite'") && gm.includes("case 'wpn_snake_bite':"));

check('V3363-1 蝶二/蝶四视频原声槽与击杀语音触发',
      audio.includes('lidie4_kill.mp3') && audio.includes('lidie2_s3.mp3') &&
      gm.includes("AudioSystem.playVoice(_kvP.characterId, 'kill'"));
check('V3363-2 BGM 轮播替代单曲循环',
      audio.includes("const BGM_NEW_TRACKS = ['the_end', 'shenjiao', 'fen', 'blood_cross', 'dawn_forward']") &&
      audio.includes('src.loop = !playlist') && audio.includes('src.onended = function()'));
check('V3363-3 蛇刃Him 图标改为剑，大招剑雨入包',
      ls.includes("icon: '🗡️'") && gm.includes("chips.push({ icon: '🗡️', text: shFormNames") &&
      gm.includes("shEl('sh-sword-rain', sx, sy, 20, 56") &&
      vcss.includes('.sh-sword-rain::before {') && vcss.includes('@keyframes shSwordFall'));

check('V3364-1 语音少量出现：20%/8% + 全局冷却 2.8s',
      gm.includes('var VOICE_CHANCE = { skill: 0.20, scene: 0.08 };') &&
      audio.includes('const VOICE_GAP_MS = 2800;') &&
      audio.includes('now - _lastAnyVoiceAt < VOICE_GAP_MS'));
const voices64 = fs.readdirSync(path.join(tmp, 'www', 'voice')).filter(f => f.endsWith('.mp3'));
check('V3364-2 299 条语音资源入包（含视频原声）',
      voices64.length === 299 && fs.existsSync(path.join(tmp, 'www', 'voice', 'lidie4_kill.mp3')));

check('V3365-1 蛇刃大招剑雨放大（剑刃20x56）',
      gm.includes("shEl('sh-sword-rain', sx, sy, 20, 56") &&
      vcss.includes('width: 6px; height: 42px'));
check('V3365-2 其他角色特效只加细节层、尺寸不变',
      gm.includes('vfx-cast-flash') && gm.includes('vfx-ult-shock') && gm.includes('vfx-hit-halo') &&
      vcss.includes('width: 92px; height: 92px'));

check('V3366-1 技能特效关键帧节奏增强',
      gm.includes('var BLOOD_SPLASH_THRESHOLD = 15') &&
      vcss.includes('vfxBloodSplash') && vcss.includes('vfxBloodBurst'));
check('V3366-2 PVP死亡技能/PVE蛇刃开局解放',
      ls.includes('守夜复生') && ls.includes('snakeTransform') &&
      ls.includes('SNAKE_HIM_FORMS.liberated'));

check('V3367-1 格灵岛五关+海陆地图+避水咒',
      pv.includes("id: '12-10', chapter: 12, no: 10") && pv.includes('waterCharm') &&
      ls.includes('applyFleetRowTerrain') && ls.includes('hasWaterCharm'));
check('V3367-2 新怪物+守护单位+旗舰双阶段',
      ls.includes('boss_gling_flagship') && fs.existsSync(path.join(tmp,'www','images','boss_grinn_flagship.jpg')) &&
      ls.includes('tickFleetBattle') && ls.includes('fleet_commander_spawn') && ls.includes('fleetDesperation'));

// v33.70 属性技能调整
check('V3368 爆炸统一火属性',
  ls.includes("applyDamage(t, explosionDamage, state, null, { element: 'fire' })") &&
  ls.includes("creditFireExplosion(room, state, target, player"));
check('V3368 合金弯刀电磁 / 鱼竿火属性',
  ls.includes("applyDamage(abTarget, 10, state, player, { element: 'lightning' })") &&
  ls.includes("applyDamage(t, 5, state, player, { element: 'fire' })"));
check('V3368 冰灭火 / 术师冰山免疫酷暑',
  ls.includes('function extinguishFireByIce') &&
  ls.includes('cell.iceFromMage && envOnly && opts && opts.weatherHeat'));


// v33.70 大招提速 + PVE 怪物快节奏
check('V3369-1 大招视频1.35倍速 + 运镜提速',
  gm.includes('video.playbackRate = 1.35;') &&
  gm.includes('State._camInteractUntil = Date.now() + 2200;'));
check('V3369-2 Chara屠杀大招时序提速',
  ls.includes('var CHARA_GENOCIDE_BATCH_MS = 200;') &&
  ls.includes('var CHARA_GENOCIDE_OVERLAY_MS = 3000;'));
check('V3369-3 PVE怪物快节奏延迟÷3',
  ls.includes('function pveAiSuggestedDelay') &&
  ls.includes('return Math.max(120, Math.round(ms / 3));'));

// v33.70 第十三章 · 格灵岛反攻八关
check('V3370-1 第十三章与八关数据',
  pv.includes("id: 13, name: '格灵岛反攻'") &&
  ['13-1','13-2','13-3','13-4','13-5','13-6','13-7','13-8'].every(function(k){return pv.includes("id: '"+k+"'");}));
check('V3370-2 服务端八关机制引擎',
  ls.includes('function tickIslandBattle') &&
  ls.includes('islandBattle: (isPve && room.pve && room.pve.island)') &&
  ls.includes('c.mech.charCodeAt'));
check('V3370-3 八地图与新指令系统',
  ls.includes('function applyIslandTerrain') &&
  ls.includes('function handleIslandCommand') &&
  ls.includes("case 'island_command':") &&
  gm.includes('window.doIslandCommand'));
// --- v33.71 九张新贴图 + 二阶段突脸/剧情杀 + 开战JumpScare + 健康提示 ---
check('V3371-1 九张新BOSS贴图入包(PC)', [
  'www/images/boss_tide_centurion.jpg','www/images/boss_mist_hunter.jpg',
  'www/images/boss_iron_admiral.jpg','www/images/boss_mire_matron.jpg',
  'www/images/boss_landslide_giant.jpg','www/images/boss_flame_marquis.jpg',
  'www/images/boss_dual_priest.jpg','www/images/boss_grinn_lord_p1.jpg',
  'www/images/boss_grinn_lord_p2.jpg'].every(exists));
check('V3371-2 鬼叫音效入包(PC)', exists('www/sounds/ghost_scream.wav'));
check('V3371-3 八关BOSS引用新贴图(PC)',
  pv.includes("id: 'boss_tide_centurion', name: '滩头百夫长', icon: '🌊', boss: true, image: 'images/boss_tide_centurion.jpg'") &&
  pv.includes("id: 'boss_grinn_lord', name: '格灵之主', icon: '👑', boss: true, image: 'images/boss_grinn_lord_p1.jpg'"));
check('V3371-4 二阶段换图+剧情杀(PC)',
  ls.includes("const P2_IMAGE = 'images/boss_grinn_lord_p2.jpg'") &&
  ls.includes('applyBleed(p, 3, state, lord, 4)') &&
  ls.includes('checkDeath(room, state, p, lord)') && ls.includes('victims: storyVictims'));
check('V3371-5 JumpScare突脸+音效(PC)',
  gm.includes('window.showJumpScare') && gm.includes("AudioSystem.play('ghostScream', 2.4)") &&
  pv.includes('cg.jumpScare && typeof window.showJumpScare') && pcss.includes('@keyframes jsFaceZoom'));
check('V3371-6 登录后健康提示(PC)',
  gm.includes('s7_health_warning_shown') &&
  gm.includes('本游戏含有少量恐怖元素，心脏病、高血压、光敏性癫痫等患者请勿游玩。') &&
  scss.includes('.health-warning-overlay'));
// --- v33.72 格灵敌方水中可攻 + PVE 蛇刃约350 ---
check('V3372-1 格灵敌方水中豁免入包(PC)',
  ls.includes('isGrinnWaterFoe') &&
  /player\.team === 1 &&\s*\(state\.fleetBattle \|\| state\.islandBattle\)/.test(ls) &&
  ls.includes('!hasWaterCharm && !isGrinnWaterFoe'));
check('V3372-2 PVE 蛇刃350强化入包(PC)',
  ls.includes('const pveSnakeAtk = 350 + (star - 3) * 15;') &&
  ls.includes('pveSnakeAtk: (isPve && charData.id === \'snake_him\')') &&
  /player\.pveSnakeAtk > 0[\s\S]{0,240}cfg\.attack \/ SNAKE_HIM_FORMS\.liberated\.attack/.test(ls));
// --- v33.75 SSR 新角色 ---
check('V3373-1 SSR贴图入包(PC)', exists('www/images/ssr.jpg'));
check('V3373-2 SSR角色定义+四技能入包(PC)',
  ls.includes("'ssr': { id: 'ssr', name: 'SSR', rarity: 'epic'") &&
  ['snot_bullet','snot_make','thigh_slap','sneeze_cannon'].every(function(id){return ls.includes("id: '"+id+"'");}));
check('V3373-3 SSR机制入包(PC)',
  ls.includes('function ssrChangePapers') && ls.includes('function processSneezeCannonFire') &&
  ls.includes('function ssrHiccupCleanse') && ls.includes("source: 'ssr_no_stress'"));
check('V3374-1 鼻涕弹增益+天堂陨落法球入包(PC)',
  ls.includes('同时吃普攻与技能增益') && ls.includes("source: 'snot_bullet'") &&
  ls.includes("player.character.wpnPassive === 'arrow_rain'"));
check('V3374-2 地狱回血+BOSS专属技能入包(PC)',
  ls.includes('const PVE_HELL_BOSS_SKILLS = [') && ls.includes('function pveBossSkillsOf') &&
  ls.includes("source: 'pve_hell_regen'") && ls.includes('def.boss ? 0.02 : 0.05'));
check('V3375-1 蝶二9伤+选方向剑气普攻入包(PC)',
  ls.includes('damage: 9, // v33.75 三技能刀锋伤害 18 → 9') &&
  ls.includes('function handleLidie2AuraSlash') && ls.includes("source: 'lidie2_aura'") &&
  gm.includes('【剑气普攻】点击棋盘选择剑气方向'));
check('V3375-2 后期大地图UI/地块精致化入包(PC)',
  bcss.includes('#game-board.large-grid') && gm.includes('bCols >= 12 || bRows >= 10') &&
  bcss.includes('#game-board.large-grid + .pieces-layer .piece-body'));
// --- v33.76 PVE BOSS挑战 + 血怒/护腕 ---
check('V3376-1 第十四章BOSS挑战入口入包(PC)',
  pv.includes("id: 14, name: 'BOSS挑战'") && pv.includes("bossChallenge: st.bossChallenge || null") &&
  pv.includes("bossChallenge: 'storm'") && pv.includes("bossChallenge: 'dragon'"));
check('V3376-2 BOSS约12000血强化入包(PC)',
  ls.includes('const PVE_BOSS_CHALLENGE_PHASES = {') &&
  ls.includes('const PVE_BOSS_CHALLENGE_SKILL_MUL = 4') &&
  ls.includes('function boostPveBossCharacter') &&
  ls.includes('function pveBossPhaseStats') &&
  ls.includes('pveBossChallenge: isPveBossChallenge'));
check('V3376-3 血怒/护腕新装备入包(PC)',
  pv.includes('w15_blood_rage:') && pv.includes('g_wrist_guard:') &&
  ls.includes("gp.wpnPassive === 'blood_rage'") &&
  ls.includes("gearPassive === 'wrist_guard'") &&
  ls.includes('function wristGuardShieldConvert') &&
  ls.includes('wgTvBonus = 0.67'));
check('V3376-4 前端BOSS血条/龙鳞光环入包(PC)',
  gm.includes('g.pveBossChallenge') && gm.includes('gm.pveBossChallenge') &&
  gm.includes('State.game.pveBossChallenge'));
check('V3376-5 远古重铠6★防具入包(PC)',
  pv.includes('g_ancient_armor:') && pv.includes("id: 'ancient_power'") &&
  pv.includes('stats: { armor: 12, hp: 50, hpPct: 0.60 }') &&
  pv.includes("'g_wrist_guard', 'g_ancient_armor'") &&
  ls.includes("gp.gearPassive === 'ancient_power'") &&
  ls.includes("gearStats.hp) { tpl.hp") && ls.includes("source: 'ancient_power'"));


// --- v33.77 炮台机制 + 方方正正地图 + 大地图优化 ---
check('V3377-1 炮台靠近玩家+2格占领入包(PC)',
  ls.includes('var fortTurretY = Math.max(2, h - 3);') &&
  ls.includes('var captureRadius = cfg.captureRadius || 2;') &&
  ls.includes("event: 'fort_turret_captured'") && pv.includes('captureRadius: 2'));
check('V3377-2 占领炮台每回合炮击+耐久可击毁入包(PC)',
  ls.includes('function buildFortTurrets(room, board)') &&
  ls.includes('function damageFortTurret(room, state, ib, t, dmg, label)') &&
  ls.includes("source: '占领炮台'") && ls.includes("event: 'fort_turret_fire'") &&
  ls.includes("'turret_broken'"));
check('V3377-3 炮台血量随难度+前端耐久条入包(PC)',
  ls.includes('var hpMul = (room && room.pve && room.pve.mobScale && room.pve.mobScale.hpMul) || 1;') &&
  ls.includes('turrets: (state.islandBattle.turrets || []).map(') &&
  bcss.includes('.board-cell[data-turret-hp]::before') && bcss.includes('--turret-hp'));
check('V3377-4 地图方方正正+大地图框架优化入包(PC)',
  bcss.includes('#game-board.large-grid {') && bcss.includes('border-radius: 0;') &&
  gm.includes('var _cellElCache = [];') && gm.includes('_cellElCache[y][x] = cellEl;'));

// --- v33.78 李蝶三号分身 四技能 + 贴图 + 主题 ---
check('V3378-1 李蝶三号角色定义+三处注册入包(PC)',
  ls.includes("'lidie3': { id: 'lidie3', name: '李蝶三号分身'") &&
  ls.includes("image: 'images/lidie3.jpg'") &&
  ls.includes("id: 'lidie3', name: '李蝶三号分身', rarity: 'epic', icon: '🌌', price: 300") &&
  ls.includes("'blackhole_orb'") && ls.includes("'antimatter_nuke'"));
check('V3378-2 四技能服务端逻辑入包(PC)',
  ls.includes('function ld3BlastDamage') && ls.includes('function ld3Pulse') &&
  ls.includes('function tickLd3FieldsBigTurn') && ls.includes('function tickLd3Orb') &&
  ls.includes("case 'blackhole_orb':") && ls.includes("case 'pulse_shock':") &&
  ls.includes("case 'dark_orb':") && ls.includes("case 'antimatter_nuke':"));
check('V3378-3 场地实体+前端表现入包(PC)',
  ls.includes('ld3Fields') && bcss.includes('ld3-orb-aura') && bcss.includes('ld3-blackhole') &&
  bcss.includes('ld3-nuke') && gm.includes('function playLidie3Fx'));
check('V3378-4 贴图+预加载入包(PC)',
  fs.existsSync(path.join(tmp, 'www', 'images', 'lidie3.jpg')) &&
  read('www/js/battle-preload.js').includes('lidie3.jpg'));

// --- v33.81 本版新增：PVE任务说明 / 乱斗 / 德鲁伊 / 蝶三 / 蝶二 / 装备星级卖出合成 ---
check('V3379-1 PVE每关任务说明入包(PC)',
  pv.includes('function buildStageTaskBrief(st)') && pv.includes('function renderStageTaskBrief(st)') &&
  pv.includes('✅ 怎么赢') && pv.includes('🔧 特殊机制') && pv.includes('⚠️ 失败条件') &&
  pcss.includes('.pve-task-brief') && pv.includes('taskBrief: buildStageTaskBrief(st)'));
check('V3379-2 任务特殊地块保护+主城市巷修复入包(PC)',
  ls.includes('if (cell && cell.mech && !(opts && opts.allowMissionOverwrite)) return null;') &&
  ls.includes('!(lc.mech && /^(point_|altar|rune|flag)/.test(lc.mech))') &&
  ls.includes('ib.allyPoints = allyPoints;'));
check('V3379-3 无极限乱斗核心入包(PC)',
  ls.includes("const BRAWL_MODE_SIZES = { '1v1': 2, '2v2': 4, '5v5': 10, 'ffa4': 4, 'ffa8': 8 }") &&
  ls.includes("'ancient_city': {") && ls.includes("mech: 'brawl_altar'") &&
  ls.includes('lives: isBrawl ? 3 : undefined') && ls.includes('const BRAWL_GEAR_SHOP = {') &&
  ls.includes('function isBrawlState(state)'));
check('V3379-4 乱斗血量3倍+金锭经济+祭坛入包(PC)',
  ls.includes('charData.hp = Math.max(3, Math.round((charData.hp || 100) * 3));') &&
  ls.includes("awardBrawlGold(room, player, 1, 'turn');") &&
  ls.includes("awardBrawlGold(room, killer, 3, 'kill');") &&
  ls.includes('function captureBrawlAltars(room, state, player)') &&
  ls.includes('function tickBrawlAltarBuff(room, state, player)'));
check('V3379-5 乱斗前端入口入包(PC)',
  idx.includes('data-mode="brawl"') && idx.includes('id="brawl-mode-select"') &&
  gm.includes('window.selectBrawlMode = function') && gm.includes('BRAWL_GEAR_SHOP_CLIENT'));
check('V3379-6 德鲁伊3精灵+可攻击入包(PC)',
  ls.includes('const SPIRIT_CAP = 3;') && ls.includes('最多3个离自己最近的森林地块') &&
  gm.includes("s.type !== 'spirit_archer' && s.type !== 'mustard_puppet'"));
check('V3379-7 蝶三黑洞2回合+满潜核弹DEBUFF入包(PC)',
  ls.includes('var LD3_BLACKHOLE_TURNS = 2;') &&
  ls.includes("var nukePot = !!(state.mode === 'pve' && attacker && attacker.potentialMax);") &&
  ls.includes('burnStacks: nukePot ? 10 : 0') && ls.includes('corrosionStacks: nukePot ? 5 : 0'));
check('V3379-8 蝶二剑气攻击力加成+当回合刷CD入包(PC)',
  ls.includes('function lidie2AuraWaveDamage(player)') && ls.includes('const auraDmg = lidie2AuraWaveDamage(player);') &&
  ls.includes('lidie2RandomCdReduce(player, room, state);') && gm.includes('9+攻击力'));
check('V3379-9 乱斗装备星级/卖出/合成入包(PC)',
  ls.includes('const BRAWL_FUSE_COST_BY_STAR = { 3: 5, 4: 4, 5: 3 };') &&
  ls.includes('function removeBrawlGearStats(player, slot)') &&
  ls.includes('function brawlSellRefund(def)') && ls.includes('function brawlFuseCost(def)') &&
  ls.includes("data.shopAction === 'sell'") && ls.includes("data.shopAction === 'fuse'") &&
  ls.includes("event: 'shop_sold'") && ls.includes("event: 'shop_fused'") &&
  ls.includes('star: 3') && ls.includes('fuseTo:') && ls.includes('star: 6'));
check('V3379-10 乱斗卖出/合成前端UI入包(PC)',
  gm.includes('BRAWL_FUSE_COST_CLIENT = { 3: 5, 4: 4, 5: 3 }') &&
  gm.includes('evo-gear-sell') && gm.includes('evo-gear-fuse') &&
  gm.includes("shopAction: 'sell'") && gm.includes("shopAction: 'fuse'") &&
  gm.includes("case 'shop_sold'") && gm.includes("case 'shop_fused'"));


// --- v33.81 本版：墨蝶守护 / 6★PVE+60% / 全部PVE装备入乱斗 / 词条生效 ---
check('V3380-1 墨蝶守护6★+永久霸体(PC)',
  pv.includes("g_moth_guard: { id: 'g_moth_guard', name: '墨蝶守护', star: 6") &&
  pv.includes('armor: 17, hp: 20') && pv.includes("id: 'moth_guard'") &&
  ls.includes("target.character.gearPassive === 'moth_guard'") &&
  ls.includes('target.brawlPermanentPoise'));
check('V3380-2 原版6★装备PVE护甲/血量+60%(PC)',
  pv.includes('function gearPveStatMul(defId)') && pv.includes('return (d && d.star === 6) ? 1.6 : 1;') &&
  pv.includes('boost60: GEAR_DEFS[r.gear].star === 6') &&
  ls.includes('var gearBoostMul = (gearInfo && gearInfo.boost60) ? 1.6 : 1;') &&
  ls.includes('Math.round(gearStats.armor * gearBoostMul)') &&
  ls.includes('Math.round(gearStats.hp * gearBoostMul)'));
check('V3380-3 无极限商店含全部PVE装备(PC)',
  ls.includes('w14_grinn_core:') && ls.includes('w9_lab_core:') && ls.includes('w12_silver_edge:') &&
  ls.includes('w13_grinn_edge:') && ls.includes('g_moth_guard:') &&
  gm.includes("'w14_grinn_core'") && gm.includes("'g_moth_guard'") &&
  gm.includes('全部PVE武器/护甲均可购买') && gm.includes('装备词条（增伤/霸体/回血等）真实生效'));
check('V3380-4 无极限装备词条挂载/初始化/回退(PC)',
  ls.includes("if (def.slot === 'weapon') player.character.wpnPassive = pid;") &&
  ls.includes('else player.character.gearPassive = pid;') &&
  ls.includes('function applyBrawlPassiveInit(player, pid)') &&
  ls.includes('function removeBrawlPassiveInit(player, pid, init)') &&
  ls.includes("else if (pid === 'moth_guard') { player.brawlPermanentPoise = true; init.poise = true; }"));


// --- v33.81 本版：霸体免眩晕/冰冻 / BOSS抗连晕 / 合成显示修复 / 商店4列 / 河豚65 ---
check('V3381-1 霸体免疫眩晕与冰冻全链路(PC)',
  ls.includes('function hasPoise(target)') &&
  ls.includes('var _poise = hasPoise(player);') &&
  ls.includes('if (hasPoise(nextPlayer)) {') &&
  ls.includes("!hasPoise(aiPlayer) && eff.some(e => e.type === 'stun' || e.type === 'frozen')") &&
  ls.includes('hasPoise: hasPoise,'));
check('V3381-2 BOSS抗连晕:双相神官不再每回合晕玩家(PC)',
  ls.includes('target._pveLastBossStunTurn') &&
  ls.includes('var stunGap = (cfg.stunGap != null ? cfg.stunGap : 2);') &&
  ls.includes('(stunTurn - lastStun) < stunGap') &&
  ls.includes("mechanic: { type: 'stun', turns: 1 }, vfx: 'sonic'"));
check('V3381-3 无极限合成显示修复:精确装备ID判定+消耗低级买高级(PC)',
  gm.includes("const equippedId = isBrawl ? gearOwned[item.slot] : null;") &&
  gm.includes("const owned = isBrawl ? (equippedId === item.id)") &&
  gm.includes("const slotBusy = isBrawl && !!equippedId && equippedId !== item.id") &&
  !gm.includes("const owned = isBrawl ? !!gearOwned[item.slot]") &&
  gm.includes('grid-template-columns:repeat(4,1fr)') &&
  ls.includes('消耗低级【${cur.name}】并花费${cost}金锭'));
check('V3381-4 河豚乔基础血量65(PC)',
  ls.includes('hp: 65, maxHp: 65') && ls.includes('攻2甲5血65距1'));

// --- v33.82 本版：溺尸王战神之刃 / 史蒂夫增伤+减CD / 不死图腾金字 / 香蕉猫普攻修复 ---
check('V3382-1 三叉戟狂欢CD2+自伤25%最大生命(PC)',
  ls.includes("id: 'trident_carnival', name: '三叉戟狂欢', cd: 2") &&
  ls.includes('const tcSelfCost = Math.max(1, Math.round((player.maxHp || player.hp || 1) * 0.25));') &&
  ls.includes("event: 'trident_carnival_cost'") &&
  ls.includes('（25%最大生命）'));
check('V3382-2 溺尸王战神之刃形态配置+进出函数(PC)',
  ls.includes('const DROWNED_WARGOD = {') &&
  ls.includes("image: 'images/drowned_king_wargod.jpg'") &&
  ls.includes('shield: 50,') && ls.includes('attackBonus: 20,') && ls.includes('attackRange: 2,') &&
  ls.includes('turns: 2,') && ls.includes('maxTriggers: 3,') && ls.includes('ultimateCd: 4,') &&
  ls.includes('reviveHpPct: 0.2') &&
  ls.includes('function enterDrownedWarGod(room, state, player) {') &&
  ls.includes('function revertDrownedWarGod(room, state, player) {'));
check('V3382-3 自伤致死化身免死+checkDeath兜底(PC)',
  ls.includes('const canWargod = !player.drownedWarGodForm') &&
  ls.includes('target.warGodPending && !target.drownedWarGodForm') &&
  ls.includes('if (enterDrownedWarGod(room, state, target)) return;') &&
  ls.includes('warGodTriggered: 0, drownedWarGodForm: false, warGodTurnsLeft: 0'));
check('V3382-4 形态2回合倒计时+回20%血+贴图优先(PC)',
  ls.includes('if (p.warGodTurnsLeft <= 0) revertDrownedWarGod(room, state, p);') &&
  ls.includes('Math.round((player.maxHp || 1) * DROWNED_WARGOD.reviveHpPct)') &&
  ls.includes('if (gp.drownedWarGodForm && gp.character && gp.character.id ===') &&
  ls.includes('drownedWarGodForm: !!gp.drownedWarGodForm, warGodTurnsLeft: gp.warGodTurnsLeft || 0'));
check('V3382-5 战神之刃贴图入包+预加载(PC)',
  exists('www/images/drowned_king_wargod.jpg') &&
  read('www/js/battle-preload.js').includes("'drowned_king_wargod.jpg'"));
check('V3382-6 史蒂夫连招18伤吃增伤+大招减CD(PC)',
  ls.includes("const swRes = applyDamage(target, swordDmg, state, player, { skillId: 'netherite_sword' });") &&
  ls.includes('const swDealt = swRes.parried ? 0 : (swRes.totalDamage || 0);') &&
  ls.includes('player.skillCooldowns[sk] = Math.max(0, player.skillCooldowns[sk] - 1);') &&
  ls.includes('所有技能冷却减少1回合'));
check('V3382-7 史蒂夫战神之刃大招吃增伤(PC)',
  ls.includes("event: 'war_god_blade'") &&
  ls.includes('ignoreArmor: true, ignoreShield: true, ignoreDamageReduction: true') &&
  ls.includes("name: '战神之刃'"));
check('V3382-8 唤魔者不死图腾中央金字+绿粒子(PC)',
  ls.includes("event: 'totem_awaken'") &&
  gm.includes('function playTotemAwakenFx(d) {') &&
  gm.includes("overlay.className = 'totem-awaken-overlay';") &&
  gm.includes('<div class="totem-awaken-title">不死图腾</div>') &&
  gm.includes("createParticlesById(d.playerId, 'nature', 26)") &&
  bcss.includes('.totem-awaken-overlay {') && bcss.includes('.totem-awaken-title {'));
check('V3382-9 溺尸王战神之刃前端演出(PC)',
  gm.includes("d.event !== 'drowned_wargod_transform'") &&
  gm.includes('playDrownedWarGodFx(msg.data);') &&
  gm.includes('function playDrownedWarGodFx(d) {') &&
  gm.includes('<div class="totem-awaken-title">战神之刃</div>') &&
  bcss.includes('.drowned-wargod-overlay {'));
check('V3382-10 香蕉猫PVE普攻词条增伤修复(PC)',
  ls.includes('v33.82 香蕉猫PVE普攻修复') &&
  ls.includes('bcPveAmpMult') && ls.includes('pveAmpPreapplied') &&
  ls.includes("target.character.gearPassive === 'wrist_guard'") &&
  ls.includes("attacker.character.wpnPassive === 'starlight_sword'") &&
  ls.includes('wpnSkillFlat'));

const passed = results.filter(Boolean).length;
console.log(`PC v33.82 TOTAL ${results.length} | PASS ${passed} | FAIL ${results.length - passed}`);
process.exit(passed === results.length ? 0 : 1);
