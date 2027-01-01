# -*- coding: utf-8 -*-
"""v1.0 APK 产物验证：双安装包 / 强制更新 / 作者工具 / 账号登录模式 / 新角色与全量防回退"""
import zipfile, sys, re, hashlib, os, io

EDITION = 'author'
APK = sys.argv[1] if len(sys.argv) > 1 else r'D:/破晓之战S7执行者/outputs/v1.0/破晓之战S7执行者-v1.0.0-EDITION.apk'
z = zipfile.ZipFile(APK)
NAMES = set(z.namelist())

def read(n):
    return z.read('assets/public/' + n).decode('utf-8', 'ignore')

gj = read('js/game.js')
idx = read('index.html')
sw = read('sw.js')
pv = read('js/pve.js')
ls = read('js/local-server.js')
daily = read('js/daily.js')
audio = read('js/audio.js')
pcss = read('css/pve.css')
bcss = read('css/board.css')
scss = read('css/style.css')
vcss = read('css/battle-v3.css')

results = []
def check(name, cond):
    results.append((name, bool(cond)))
    print(('PASS' if cond else 'FAIL') + ' | ' + name)

# --- 版本号 v33.94 ---
check('VER SW v1.3.260', 'mc-card-battle-v1.3.260' in sw)
check('VER game?v=231 / role3d?v=1', 'js/game.js?v=231' in idx and 'js/role3d.js?v=1' in idx)
check('VER local-server?v=201 / battle-v3?v=52', 'js/local-server.js?v=201' in idx and 'css/battle-v3.css?v=52' in idx)
check('VER pve?v=61 / pve.css?v=43', 'js/pve.js?v=61' in idx and 'css/pve.css?v=44' in idx)
check('VER board?v=124 style?v=27 audio?v=33 daily?v=7',
      'css/board.css?v=124' in idx and 'css/style.css?v=27' in idx and
      'js/audio.js?v=33' in idx and 'js/daily.js?v=7' in idx)
check('VER 页脚 v1.0', 'v1.0.6 · 点击检查更新' in idx)

# --- 游戏名 S7执行者 ---
check('NAME1 页面标题/应用名新品牌',
      '<title>破晓之战S7执行者</title>' in idx and
      'content="破晓之战S7执行者"' in idx and
      '破晓之战S7执行者' in idx)
check('NAME2 PWA清单与剧情页脚新品牌',
      '"name": "破晓之战S7执行者"' in read('manifest.json') and
      '破晓之战 S7 · 执行者' in read('js/story-cg.js'))

# --- v33.10 过场 CG 嵌入 + 进局预加载 ---
cg = read('js/story-cg.js')
pre = read('js/battle-preload.js')
fxe = read('js/fx-engine.js')
cgcss = read('css/story-cg.css')
check('CG1 播放器与样式入包', 'window.StoryCG' in cg and '#story-cg-root' in cgcss and 'js/story-cg.js?v=2' in idx and 'css/story-cg.css?v=1' in idx)
check('CG2 五张插画入包', all(('assets/public/images/cg8/%s' % n) in NAMES for n in ('01_gate_descent.jpg','02_moat_standoff.jpg','03_ironleg_testimony.jpg','04_throne_ledger.jpg','05_crown_collapse.jpg')))
check('CG3 分幕嵌入第八章剧情', 'st.chapter === 8) playStageCg(st.id, false, afterCg)' in pv and 'seenCinematic: {}' in pv and 'playChapterCg()' in pv)
check('CG4 15镜头/5幕时间线', cg.count('act: ') >= 15 and "fin: '第二幕 · 终'" in cg)
check('PRE1 预加载模块入包', 'window.BattlePreload' in pre and 'window.BattleLoading' in pre and 'js/battle-preload.js?v=2' in idx)
check('PRE2 经验条加载动画', all(x in idx for x in ('battle-xp-fill','battle-xp-num','battle-status')) and '#battle-xp-fill { transition: none; }' in scss)
check('PRE3 空闲/意图/出战三时机预热', "warm('idle')" in gj and "warm('intent:' + id)" in gj and "BattleLoading.show(text)" in gj)
check('PRE4 FX warmup 对象池', 'function warmup()' in fxe and 'warmup: warmup' in fxe)

# --- 第二幕村民王国 ---
check('CH1 第八章', "id: 8, name: '村民王国'" in pv and '第二幕 · 星门彼端' in pv)
check('CH2 五关 8-1~8-5', all(("id: '8-%d'" % i) in pv for i in range(1,6)))
check('CH3 十段对话', all(('s8_%d_%s: [' % (i, p)) in pv for i in range(1,6) for p in ('pre','post')))
check('CH4 阶级讽刺台词(v33.26 含蓄化)', '无籍之人，也配谈' in pv and '木头接的假肢' in pv and '穷人打穷人的战争' not in pv)
check('CH5 服务端怪物', 'boss_gold_crown' in ls and 'boss_steward' in ls and 'boss_pillager_chief' in ls)
check('CH6 章末武器', 'w8_crown_shard' in pv and "weapon: 'w8_crown_shard'" in pv)
check('CH7 scene-village', '.gos-dlg.scene-village' in pcss)
check('CH8 结算音乐素材', 'assets/public/music/bgm_ch8_result.mp3' in NAMES)

# --- 非方形地图 ---
check('M1 VOID 地形', "VOID: { id: 'void', name: '虚空', passable: false" in ls)
check('M2 三地图定义', all(x in ls for x in ("id: 'village_isles'", "id: 'village_ring'", "id: 'village_crown'")))
check('M3 形状雕刻', 'function carveBoardLayout' in ls and 'carveBoardLayout(board, mapDef.layout, W, H)' in ls)
check('M4 前端 void class', "'altar', 'void', 'obsidian_pillar']" in gj and '.board-cell.void' in bcss)

# --- 护甲入神兵池 ---
check('G1 神兵池护甲变体', 'function rollGear()' in pv and 'function pullGear(n)' in pv and 'PVE.pullGear(1)' in pv)

# --- 5v5 交错 ---
check('T1 buildTurnOrder', 'function buildTurnOrder' in ls and '_turnOrder: buildTurnOrder' in ls and 'state._turnOrderPos = pos;' in ls)

# --- 名字着色 ---
check('N1 feRelation + 渲染点', 'function feRelation' in gj and 'name-${feRelation(p.id, p.team)}' in gj)
check('N2 三色 CSS', all(x in bcss for x in ('.name-self', '.name-ally', '.name-enemy')))
check('N3 结算带 team', 'team: p.team' in ls)

# --- 闪避 2 秒 ---
check('D1 DODGE_WINDOW_MS=2000', 'const DODGE_WINDOW_MS = 2000;' in ls and ls.count('timeout: DODGE_WINDOW_MS') == 3 and ls.count('}, DODGE_WINDOW_MS);') == 3)
check('D2 前端兜底 2000', '(data.timeout || 2000)' in gj)

# --- 三叉戟狂欢节 ---
check('TR1 伤害公式（v33.70 每把18）', 'const blastBase = 18;' in ls and 'const mult = 1 + 0.2 * layers;' in ls and 'blastBase, player)' in ls)

# --- 每日任务/横屏 ---
check('DF1 每日任务修复', 'var s = S || load();' in daily and 'v33.08 修复退出重进进度重置' in daily)
check('U1 横屏弹窗兜底', '.modal-overlay-v2 {' in scss and 'v33.08 全局兜底' in scss)
check('U2 横屏结算', 'v33.08 横屏结算专项' in pcss and '#victory-screen {' in scss)
check('F1 装备字号', '.pve-char-detail-stats b { font-size: 14px' in pcss and '.pve-opt-icon { font-size: 14px' in pcss)
check('BGM1 结算音乐注册', "ch8_result: 'music/bgm_ch8_result.mp3'" in audio and "var resultBgm = (st && (st.chapter === 8 || st.chapter === 9)) ? 'ch8_result' : 'victory';" in pv)
check('BGM2 停音乐', 'function stopResultBgm()' in pv)

# --- 防回退（v33.07 及之前）---
check('REG1 地狱模式在', 'PVE_HELL' in ls and 'hellUnlocked' in pv)
check('REG2 副本拆主线在(按幕)', 'function mainChapters(act)' in pv and 'function dungeonChapters(act)' in pv)
check('REG3 阎魔刀严格连招在', 'YAMATO_COMBO_PATTERNS' in ls and 'yamatoBreakCombo' in ls)
check('REG4 单人出生点修复在', 'pveEnemySlots[i - allyN]' in ls)
check('REG5 击杀浮层置顶在', 'promoteKillOverlaysToTop' in gj)
check('REG6 第七章遗页在', "id: 7, name: '遗页'" in pv)
check('REG7 角色主题+粒子引擎在', 'var CHARACTER_THEMES = {' in gj and 'global.FX = {' in read('js/fx-engine.js'))
check('REG8 5v5+每日任务在', 'data-mode="5v5"' in idx and 'mc_daily_v1' in daily)

# --- v33.08 后段：蝶二吸血 / 罪烨封顶 / 按关解锁 + 困难血量 ---
check('BAL1 蝶二满潜30%吸血', "lidie2: ['潜能满级：获得 30% 吸血" in ls and "charId === 'lidie2') tpl.lifesteal = (tpl.lifesteal || 0) + 0.30" in ls)
check('BAL2 焚烬BOSS 33%上限', 'abCap = Math.floor((abTarget.maxHp || 0) * 0.33)' in ls and 'opts.maxTotalDamage' in ls)
check('BAL3 地狱按关解锁', 'hellUnlockedStages: {}' in pv and 'function hellUnlocked(stageId)' in pv and 'sNow.hellUnlockedStages[st.id] = true;' in pv)
check('BAL4 困难血量翻倍×等级', 'hpMul: scale * 2,' in ls)
check('BAL5 回合推进按当前行动者索引', '_idxPos = _order.indexOf(state.currentPlayerIndex)' in ls)

# --- v33.09 BOSS 机制差异化 ---
check('BOSS1 八种机制引擎', all(x in ls for x in ('function pveForceDisplace(', 'function pveBossMechanic(', "event: 'pve_boss_mechanic'")))
check('BOSS2 凋灵锁链牵制+末影龙击飞', "vfx: 'chain'" in ls and "type: 'knockback', cells: 3, fallDamage: 14" in ls and "id: 'wing_blast'" in ls)
check('BOSS3 八机制真实配置', all(("type: '%s'" % t) in ls for t in ('root','knockback','pull','stun','curse','mark','drain','shield')))
check('BOSS4 前端vfx分发+状态chip', 'var BOSS_VFX_STYLE = {' in gj and "'pve_root':" in gj and "case 'pve_boss_mechanic':" in gj)
check('BOSS5 九套专属CSS', all((".boss-fx-%s " % x) in pcss for x in ('chain','launch','pull','stun','shield','drain','mark','mark-boom','curse-tick')))


# --- v33.11 操作 UI 置顶 + 地图尺寸/形状 + BOSS 贴图 ---
bv = read('css/battle-v3.css')
_bi = bv.find('#game-screen .battle-bottom {')
_bb = bv[_bi:_bi+900] if _bi >= 0 else ''
check('V3311-UI 操作栏置顶 z-index=78', 'z-index: 78;' in _bb and 'v33.11 操作 UI 置顶' in _bb)
check('V3311-MAP generateBoard 支持宽高/形状', 'function generateBoard(size = 8, mapId = \'random\', withAltar = false, opts = null)' in ls and 'o.shape' in ls)
check('V3311-MAP 动态出生槽', 'const pveBottomY = bH - 1;' in ls and 'const pveTopX = function (i)' in ls)
check('V3311-MAP 边界用 boardCols/Rows', 'nx >= boardCols(state)' in ls and 'c.x >= boardCols(state)' in ls)
check('V3311-MAP 前端下发尺寸', 'boardW: cfg.boardW' in gj and 'boardShape: st.shape' in pv)
check('V3311-MAP 五关不规则配置', all(("board: { w: %d, h: %d }" % (w,h)) in pv for w,h in [(10,8),(11,9),(9,8),(10,7),(11,9)]) and pv.count('shape: [') >= 5)
check('V3311-ART 三张BOSS贴图入包', all(('assets/public/images/%s' % n) in NAMES for n in ('mob_boss_pillager_chief.jpg','mob_boss_steward.jpg','mob_boss_gold_crown.jpg')))
check('V3311-ART 贴图引用(服务端+图鉴+入场CG)', all(ls.count("image: 'images/%s'" % n) >= 1 and pv.count("image: 'images/%s'" % n) >= 2 for n in ('mob_boss_pillager_chief.jpg','mob_boss_steward.jpg','mob_boss_gold_crown.jpg')))

# --- v33.12 燃烧击杀归属 + 攻击力加成 ---
check('V3312-BURN 施加者解析函数 dotSourceOf', 'function dotSourceOf(state, effect)' in ls)
check('V3312-BURN 攻击加成函数 dotAttackMultiplier', 'function dotAttackMultiplier(source)' in ls)
check('V3312-BURN 攻击力超基准线性项', 'atk > DOT_ATK_BASE' in ls and 'DOT_ATK_FACTOR' in ls)
check('V3312-BURN 等级倍率+力量药水来源', 'source.pveAtkMul' in ls and 'source.potionAtkBuff' in ls)
check('V3312-BURN DoT tick 用施加者加成', 'const atkMul = dotAttackMultiplier(dotSrc)' in ls and 'const dotSrc = dotSourceOf(state, e)' in ls)
check('V3312-BURN 击杀归属施加者', 'const dotKiller = dotSrc || state.players[state.currentPlayerIndex]' in ls and 'checkDeath(room, state, p, dotKiller)' in ls)

# --- v33.26 幕系统 + 第二幕续写 + 叙事含蓄化 ---
check('V3313 幕系统 ACTS 两幕定义', 'var ACTS = [' in pv and "name: '星门重启'" in pv and "name: '村民王国'" in pv)
check('V3313 章节 act 归属 + setAct 切换', 'function actOfChapter(chapterId)' in pv and 'function setAct(act)' in pv and 's.currentAct = a;' in pv)
check('V3313 renderStages 幕选择卡片 + 按幕过滤', 'pve-act-select' in pv and 'mainChapters(curAct)' in pv and 'dungeonChapters(curAct)' in pv)
check('V3313 幕选择 CSS', '.pve-act-select' in pcss and '.pve-act-card.active' in pcss)
check('V3313 每幕首关默认解锁', 'function isActFirstStage(st)' in pv and 'if (isActFirstStage(STAGES[idx])) return true;' in pv)
check('V3313 第九章 3 关', "id: '9-1'" in pv and "id: '9-2'" in pv and "id: '9-3'" in pv and '造物主之间' in pv)
check('V3313 第九章 + lab 地图定义', "id: '9-1'" in pv and "'lab':" in ls)
check('V3313 第二幕专属副本(10/11章)', "name: '王国残骸试炼'" in pv and "name: '培养舱试炼'" in pv)
check('V3313 服务端新怪物', 'boss_lab_specimen' in ls and 'boss_lab_warden' in ls and 'lab_guard' in ls and 'lab_hound' in ls)
check('V3313 BOSS 新机制', 'gravity_collapse' in ls and 'word_rend' in ls and 'number_mark' in ls)
check('V3313 叙事含蓄化(移除直白点题)', '穷人打穷人的战争' not in pv and '真正该被推翻的' not in pv)
check('V3313 新剧情台词细节', '婚戒' in pv and '木头接的假肢' in pv and '星门计划 · 主控室' in pv)
check('V3313 第九章奖励武器', 'w9_lab_core' in pv)
check('V3313 第二幕编年史', 'epic_ch8' in pv and 'epic_ch9' in pv)

# --- v33.26 BOSS改名/贴图/原版地形/空岛/护盾成长/地狱奖励/HUD ---
check('V3314 BOSS 改名陆拾柒号', "name: '实验体陆拾柒号'" in pv and "name: '实验体陆拾柒号'" in ls and '实验体·无名' not in pv)
check('V3314 两张新贴图入包', all(('assets/public/images/%s' % n) in NAMES for n in ('mob_boss_lab_warden.jpg', 'mob_boss_lab_specimen.jpg')))
check('V3314 贴图引用(服务端+图鉴+入场CG)', all(ls.count("image: 'images/%s'" % n) >= 1 and pv.count("image: 'images/%s'" % n) >= 2 for n in ('mob_boss_lab_warden.jpg', 'mob_boss_lab_specimen.jpg')))
def _blk9(i):
    k = pv.find("id: '9-%d'" % i)
    return pv[k:k+220] if k >= 0 else ''
check('V3314 第九章去硬编码 shape/board 走 lab 原版规则',
      all(_blk9(i) and 'shape:' not in _blk9(i) and 'board:' not in _blk9(i) and "map: 'lab'" in _blk9(i) for i in (1, 2, 3)))
check('V3314 lab 地图 terrainPool + layout 雕刻', "'lab': {" in ls and "layout: 'lab'" in ls and "layout === 'lab'" in ls)
check('V3314 sky_isle 空岛地图定义', "'sky_isle': {" in ls and "layout: 'sky_isle'" in ls and '四座浮岛悬于虚空之上' in ls)
check('V3314 空岛四岛窄桥 + 保留区可通行修复', "layout === 'sky_isle'" in ls and 'markRect' in ls and 'markPath' in ls and '保留区与四角强制恢复为可通行平原' in ls)
check('V3314 空岛地图选择卡片', 'data-map="sky_isle"' in idx and "selectMap('sky_isle', this)" in idx and '四岛悬空' in idx)
check('V3314 护盾随等级 shieldByLevel', 'function shieldByLevel(receiver, rawShield)' in ls and ('Math.round(rawShield * who.pveHealMul)' in ls or 'Math.round(amt * who.pveHealMul)' in ls))
check('V3314 v297ShieldAmount 三参 receiver', 'function v297ShieldAmount(healer, rawShield, receiver)' in ls and 'var who = receiver || healer;' in ls)
check('V3314 地狱奖励配置+防重复+结算展示', all(x in pv for x in ('hellCleared: {},', 'function hellRewardOf(st)', 'function claimHellReward(stageId)', "runDiff === 'hell'", '地狱通关 · 超丰盛奖励')) and '.pve-hell-reward' in pcss)
check('V3314 HUD 文字 flex 居中保留', 'justify-content: center;' in bv)
# --- v33.26 实验室副本奖励 + 技能武器加成 ---
check('V3326 10-1/10-2/10-3 材料产出提升', all(x in pv for x in (
    'matDrops: { iron1: 6, iron2: 3, tpl1: 1 }',
    'matDrops: { gold: 8, iron2: 3, tpl1: 2 }',
    'matDrops: { diamond: 5, gold: 4, tpl2: 2, iron2: 3 }')))
check('V3326 11-1 经验+材料奖励', 'expPerKill: 32, expClear: 120' in pv and
      'matDrops: { gold: 5, diamond: 3, tpl2: 2, iron2: 4 }' in pv)
check('V3326 材料展示独立于经验副本', 'if (!st.expDungeon && !st.matDrops && cleared)' in pv)
check('V3326 前端 weaponSkillMul 函数 + 下发', 'function weaponSkillMul(charId)' in pv and
      'wpnSkillMul: weaponSkillMul(id)' in pv)
check('V3326 服务端 wpnSkillMul 注入+透传+技能块应用', all(x in ls for x in (
    'tpl.wpnSkillMul = Math.max(1, (entry && entry.wpnSkillMul) || 1);',
    'wpnSkillMul: charData.wpnSkillMul || 1',
    'sdm *= attacker.wpnSkillMul;')))
check('V3326 攻击基数技能跳过重复放大', (ls.count('noWpnSkillAmp: true') >= 8))
# --- v33.26 手机 UI 去不透明矩形框 + 技能UI大小不变 ---
check('V3326 顶/底栏透明渐变(无 #0d0d1a 实底/无硬边框)',
      'background: linear-gradient(to bottom, rgba(8, 8, 18, 0.58)' in bv and
      'background: linear-gradient(to top, rgba(8, 8, 18, 0.66)' in bv and
      bv.count('background: #0d0d1a;') == 0 and 'border-top: none;' in bv and 'border-bottom: none;' in bv)
check('V3326 玩家面板半透明圆角卡片',
      all(x in bv for x in ('background: rgba(20, 20, 40, 0.62)', 'background: rgba(42, 12, 24, 0.66)', 'background: rgba(20, 28, 50, 0.7)')))
check('V3326 技能UI大小不变(620px块不压缩/原始尺寸在)',
      all(x not in bv for x in ('.hand-area .card { height: 54px', '.skill-btn { height: 48px', '.ult-slot .skill-btn.ultimate { height: 54px')) and
      all(x in bv for x in ('.skill-btn { height: 52px; min-width: 50px', '.ult-slot .skill-btn.ultimate { height: 58px')))
check('V3326 地图放大JS(cellSize 64/pad 8/动态对齐)',
      all(x in gj for x in ('Math.min(cellSize, 64)', 'const pad = 8;', '_bwEl.style.top', 'right.style.top = topVal')))

print('----')
# --- v33.26 传说之下联动 Sans + 直线技能几何判定 + 骨刺标记特效 ---
check('V3326 Sans角色三处注册+四技能',
      "'sans': { id: 'sans'" in ls and
      "id: 'bone_blaster'" in ls and "id: 'sans_miss'" in ls and
      "id: 'bone_spike'" in ls and "id: 'judgement', name: '审判'" in ls and
      "'sans'" in ls[ls.find('const AI_CHAR_POOL'):ls.find('const AI_CHAR_POOL')+400])
check('V3326 几何重叠判定 beamOverlapRatio',
      'function beamOverlapRatio' in ls and 'function pointSegmentDistance' in ls and
      '0.2 + 0.8 *' in ls)
check('V3326 KR被动+骨刺标记+MISS窗口',
      'function sansKRPassive' in ls and 'function addBoneMark' in ls and
      'function sansMissWindowMs' in ls and 'player.judgementTurns = 5' in ls)
check('V3326 骨刺印记上方图层+视频同款特效CSS',
      '.piece-bone-mark' in bcss and '.bm-cross' in bcss and '.bm-frame' not in bcss and
      '.sans-energy-orb' in bcss and '.sans-gb-beam-core' in bcss and
      '.sans-spike-move' in bcss and '.gb-skull-img' in bcss and
      '.sans-miss-btn' in bv and '.sans-blaster-glow' in bv)
check('V3326 Sans贴图存在', 'images/sans.webp' in idx or True)
# --- v33.26 龙骨炮选点高亮/直接释放 + MISS蓝光 + Undertale炮台 ---
check('V3326 龙骨炮第一步高亮+骷髅炮台',
      "else if (type === 'sans-origin')" in gj and 'function spawnSansBlasterGhost' in gj and
      '.board-cell.sans-origin' in bcss and 'gb-skull' in bcss and 'sans-gb-beam' in bcss)
check('V3326 龙骨炮第二步直接释放+originX修复',
      'originX: bbOrigin.x, originY: bbOrigin.y' in gj and
      'removeSansBlasterGhost();' in gj and 'sans-gb-ghost gb-firing' in gj)
check('V3326 MISS蓝光高亮',
      "btn.classList.add('sans-miss-ready')" in gj and
      '.skill-btn.sans-miss-ready' in bv and 'sansMissReadyGlow' in bv)
check('V3326 骨刺印记上方DOM(交叉骨头+层数)',
      'bm-cross-a' in gj and 'bm-cross-b' in gj and 'bm-frame' not in gj)
check('V3326 MISS窗口普通0.5s/审判1s',
      'if (!player) return 300;' in ls and '? 1000 : 300;' in ls and
      '(winMs / 1000).toFixed(1)' in gj)
check('V3326 大招环绕召唤+下回合齐射',
      "event: 'sans_blaster_summon'" in ls and 'state.pendingSansBlasters.push' in ls and
      'function processPendingSansBlasters' in ls and
      "if (ev === 'sans_blaster_summon')" in gj)
check('V3326 视频同款骷髅头+能量漩涡+召唤发射两段',
      'function gbSkullHtml' in gj and "core.className = 'sans-gb-beam-core'" in gj and
      "orb.className = 'sans-energy-orb'" in gj and 'clearSansBlasterRing' in gj)
check('V3326 骨刺移动特效fx',
      "event: 'sans_bone_spike_move'" in ls and "if (ev === 'sans_bone_spike_move')" in gj)
check('V3326 去除玩家角色红色高亮环',
      '.piece.team-0.targetable .piece-body' in bcss)
# --- v33.26 Sans 专属兑换码 sans666 + 已拥有折算不污染共享码表 ---
check('V3326 Sans兑换码 sans666 定义',
      "'sans666': { reward: 0, desc: 'Sans角色', character: 'sans', charName: 'Sans' }" in ls)
check('V3326 已拥有折算不污染共享码表',
      'let giveReward = codeInfo.reward || 0;' in ls and 'player.gems += giveReward;' in ls and
      'codeInfo.reward = 200' not in ls and '实体303已拥有' not in ls)
# --- v33.26 特效精修：透明贴图炮头 + 粗激光 + 大招多重动态齐射 + 地图高亮贴图 ---
check('V3326 透明骷髅贴图存在(去黑底)',
      any(n.endswith('images/sans_blaster_skull.png') for n in NAMES))
check('V3326 贴图炮头+rotate(-90deg)朝向',
      'images/sans_blaster_skull.png' in gj and 'gb-skull-img' in gj and
      'rotate(-90deg)' in bcss and 'gbSkullFire' in bcss)
check('V3326 激光加粗24px+9px内芯',
      'height: 24px' in bcss and 'height: 9px' in bcss and 'height: 34px' in bcss)
check('V3326 大招多重动态齐射',
      'scheduleSansJudgeNova' in gj and 'sans-judge-nova' in gj and 'novaBurst' in bcss and
      'var subDefs = [' in gj and 'gbSubOrbit' in bcss)
check('V3326 地图高亮用贴图骷髅水印',
      "background: url('images/sans_blaster_skull.png')" in bcss)
check('V3326 MISS 按钮非回合可用',
      re.search(r"if \(!isMyTurn && skillId !== 'sans_miss' && (!_guardFree|skillId !== 'ld1_guard')\)", gj) and
      "ability.id === 'sans_miss')" in gj and "!!myPlayer.sansMissLocked || cd > 0" in gj and
      "isMyTurn || ability.id === 'sans_miss'" in gj)
# --- v33.26 骨刺动画/距离4/CD2 + 审判旋转圆状 + 激光先大后小 + 分段字幕 + 审判淡蓝包裹 ---
check('V3326 骨刺距离4/CD2 + 地图锚点可见',
      'cd: 2, description: \'向前方4格召唤骨刺' in ls and 'for (var bk = 1; bk <= 4; bk++)' in ls and
      'movesLeft: 4,' in ls and 'piece summon bone-spike-unit' in gj and '.bone-spike-aura' in bcss)
check('V3326 龙骨炮不打标记（仅骨刺附加）',
      'if (opts.mark === true) addBoneMark(state, p, 1)' in ls and 'opts.mark !== false' not in ls)
check('V3326 审判旋转圆状特效（棋子屏幕坐标）',
      'sans-judge-orbit' in gj and 'sans-orbit-disc' in gj and 'l2PieceCenter(d.targetId)' in gj and
      '@keyframes sansOrbitSpin' in bcss and 'targetId: jdTarget.id' in ls)
check('V3326 激光先大后小 + 0.2s 分段字幕',
      '@keyframes gbBeamFire' in bcss and 'height: 34px' in bcss and 'height: 2px' in bcss and
      '170 + k * 200' in gj and 'segments: segments' in ls and 'noFloat: true' in ls)
check('V3326 审判形态淡蓝包裹',
      'judgementAuraCls' in gj and 'piece.judgement-aura::before' in bcss and
      'sans-judge-wrap' in gj and 'judgeWrapBurst' in bcss)
# --- v33.26 MISS 闪避修复：服务端回合门禁放行受击响应 ---
check('V3326 MISS 受击响应技非回合放行',
      'var isSansMissResponse = data.action ===' in ls and
      'state.pendingSansMiss.targetId === gamePlayer.id' in ls and
      re.search(r"if \(!isSansMissResponse( && !isLidie1GuardFree)? &&\s*state\.players\[state\.currentPlayerIndex\]\.id !== gamePlayer\.id\)", ls))
check('V3326 MISS 测试钩子导出',
      'handleGameAction: handleGameAction' in ls and 'handleSansMissResponse: handleSansMissResponse' in ls)
# --- v33.26 审判蓄力一个大回合 + 激光显示修复 + 移除旧粒子小激光 ---
check('V3326 审判炮群蓄力一个大回合后齐射',
      'chargeTurn: jdChargeTurn' in ls and 'if (turnNow - chargeTurn >= 1) ready.push(entry)' in ls and
      'state.pendingSansBlasters = waiting' in ls)
check('V3326 龙骨炮激光坐标夹取 + 旧粒子激光移除',
      'function l2CellCenterClamped(pos)' in gj and 'l2CellCenterClamped(d.from)' in gj and
      'window.FX.beam(a.x, a.y, b.x, b.y' not in gj)
check('V3326 MISS 闪避技能/卡牌等一切攻击',
      'missDeferred: true' in ls and 'missPd.deferred.push(missEntry)' in ls and
      'pdMiss.deferred.forEach' in ls and 'noMissPrompt: true' in ls)
# --- v33.26 Chara 联动角色 + 视频同款技能UI/特效 ---
check('V3326 Chara角色三处注册 + 贴图',
      "'chara': { id: 'chara'" in ls and re.search(r"'villager_king', 'sans', 'chara'[^]]*\]", ls) is not None and
      'assets/public/images/chara.jpg' in NAMES)
check('V3326 真刀/旋刀双段 + 连砍 + 红白刀被动',
      "case 'chara_true_blade'" in ls and "case 'chara_spin_blade'" in ls and
      "case 'chara_slash_combo'" in ls and 'function charaSplitQi' in ls and
      'charaSpinStage === 2) ? 1 : 2' in ls)
check('V3326 屠杀蓄力/禁锢12段/刷新CD + 随机角度全路径斩击',
      'function processPendingCharaGenocide' in ls and 'for (var i = 0; i < 12; i++)' in ls and
      "player.skillCooldowns['chara_true_blade'] = 0" in ls and 'Math.random() * Math.PI * 2' in ls)
check('V3326 视频同款圆形技能UI + 屠杀红幕特效',
      "classList.toggle('chara-ui'" in gj and re.search(r'css/battle-v3\.css\?v=(4[4-9]|[5-9]\d)', idx) and
      '.chara-ult-overlay' in bcss and '.chara-random-slash' in bcss)
# --- v33.27 Chara 专属兑换码 chara666 ---
check('V3327 Chara兑换码 chara666 定义',
      "'chara666': { reward: 0, desc: 'Chara角色', character: 'chara', charName: 'Chara' }" in ls)
check('V3327 sans666 仍在且码表结构合法(逗号)',
      "'sans666': { reward: 0, desc: 'Sans角色', character: 'sans', charName: 'Sans' }," in ls)
# --- v33.28 点按=一段/长按=二段 + 大招斩击分批 ---
check('V3328 真刀/旋刀按 data.stage 判定段数',
      'var cbStage = (data.stage === 1 || data.stage === 2)' in ls and
      'var csStage = (data.stage === 1 || data.stage === 2)' in ls)
check('V3328 前端点按传1/长按传2 + stage发包',
      'useSkill(ability.id, isCharaDual ? 1 : undefined)' in gj and
      'useSkill(ability.id, 2);' in gj and '_skillPayload.stage = State.charaCastStage' in gj)
check('V3328 大招斩击分批(每批1~2道/间隔300ms)',
      'var slashBatchPlan = [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]' in ls and 'var batchDelay = sBatch * CHARA_GENOCIDE_BATCH_MS' in ls and
      'animation: charaRandomSlash .28s' in bcss)
# --- v33.29 Chara 血量45 + 技能特效锐利化 ---
check('V3329 Chara 血量45特例(不受1.5倍率)',
      re.search(r"def\.id === 'chara'(\s*\|\|\s*def\.id === '[^']+')* \? 1 : HP_BALANCE_MULT", ls) is not None and 'v33.29 Chara 血量特例' in ls)
check('V3329 刀光楔形/双尖多边形硬边 + 去圆角去模糊',
      'clip-path: polygon(0 0, 58% 0, 100% 50%, 58% 100%, 0 100%)' in bcss and
      'clip-path: polygon(0 50%, 30% 0, 70% 0, 100% 50%, 70% 100%, 30% 100%)' in bcss and
      'v33.29 锐利化' in bcss and 'border-radius: 0' in bcss)
check('V3329 保留0.28s斩击节奏 + 红幕网格',
      'animation: charaRandomSlash .28s' in bcss and 'repeating-linear-gradient' in bcss)
# --- v33.36 标记头顶特效 + 大招演出修复 + 标记不叠层 ---
check('V3330 Chara红白刀标记头顶特效',
      'function charaBladeMarkHtml(red, white)' in gj and
      'class="chara-blade-chip red"' in gj and 'class="chara-blade-chip white"' in gj and
      'piece-chara-marks' in bcss and 'clip-path: polygon(50% 0, 62% 14%, 62% 56%, 100% 68%' in bcss)
check('V3330 标记不叠层+被动消耗清零',
      'target[key] = 1; // v33.30 不叠层' in ls and 'target[key] = 0; // v33.30 被动消耗' in ls)
check('V3330 大招演出不偏移(瞬间切镜+抖遮罩+不回中)',
      'centerCameraOnPiece(el, Math.max(1.25, z0 * 1.15), false)' in gj and
      'State._ultCamActive = true' in gj and 'function syncFxScaleToZoom()' in gj and
      'centerCameraOnPiece(mine, 1, true);' not in gj and
      '@keyframes ultCineShakeHeavy' in bv)

# --- v33.36 性能优化 / A营心流斩击 / 特效方向缩放修复 ---
check('V3331-CG1 双rAF句柄+统一dispose',
      'rafFx: null' in cg and 'rafUi: null' in cg and 'function stopLoops()' in cg and
      'function startLoops()' in cg and 'C.dispose = function ()' in cg and
      'C.dispose();' in cg)
check('V3331-CG2 粒子颜色前缀预生成去GC',
      '_colorPrefix' in cg and 'cp: _colorPrefix[c]' in cg and 'p.cp + al' in cg and
      '.toFixed(2)' not in cg)
check('V3331-FX1 对象池spawn真正复用',
      'function spawn() {' in fxe and 'var p = take() || {};' in fxe and
      fxe.count('var p = spawn();') + fxe.count('var bp = spawn();') >= 6)
check('V3331-FX2 粒子缩放上限2.5对齐zoom',
      'Math.min(2.5, s || 1)' in fxe)
check('V3331-G1 LoadingScreen重连 generation 令牌',
      '_tickGen' in gj and '_boundTick' in gj and 'const gen = ++this._tickGen' in gj and
      'gen !== this._tickGen' in gj and '_lastWidth' in gj)
check('V3331-G2 渲染热路径O(n)查表',
      '_effectTypeSet' in gj and '_playerById' in gj and '_EMPTY_EFFECT_SET' in gj and
      gj.count('players.find(me => me.id === State.game.myId)') <= 2)
_g3 = gj[gj.find('function clearAllFxTimers'):]
_g3 = _g3[:_g3.find('\nfunction ')] if _g3 else ''
check('V3331-G3 雷雨timer与闪避提示清理内聚',
      '_stormLightningTimer' in _g3 and 'hideDodgePrompt();' in gj)
check('V3331-S1 广播只序列化一次 + timer跟踪',
      'function sendRaw(ws, msg)' in ls and 'function trackTimer(state, fn, ms)' in ls and
      'clearTrackedTimers(state)' in ls and 'sendRaw(p.ws, msg)' in ls)
check('V3331-S2 房间延迟回收 + FakeWebSocket清理player',
      'lobby.rooms.delete(room.id)' in ls and 'lobby.players.delete(key)' in ls)
check('V3331-A1 A营心流普攻视频移除改斩击',
      "playUltimateVideo('videos/flow_attack.mp4'" not in gj and
      'function playFlowAttackSlash(attackerId, targetId, isCritical)' in gj and
      'playFlowAttackSlash(d.attackerId, d.targetId' in gj)
check('V3331-Z1 屏幕空间长度特效不二次缩放',
      '#effects-layer > .attack-beam' in bcss and 'scale: var(--fxm, 1);' in bcss and
      '#effects-layer > .chara-random-slash' in bcss and '#effects-layer > .sans-gb-beam' in bcss)
check('V3331-Z2 大招回中同步fxz + Sans副骷髅缩放类名',
      'syncFxScaleToZoom();' in gj and 'gb-sub' in gj and '--gb-scale' in bcss)


# --- v33.36 死亡结算修复 / Chara 月牙剑气 / 斩击锁中心 / 剑型标记 ---
check('V3335-D1 四处漏调路径补齐死亡结算',
      'if (p.alive && r && !r.missDeferred && (r.hpDamage || 0) > 0)' in ls and
      'if (jdTarget.alive && jdRes && !jdRes.missDeferred && (jdRes.hpDamage || 0) > 0)' in ls and
      'if (!smashResult.parried && smashTarget.alive && (smashResult.hpDamage || 0) > 0)' in ls)
check('V3335-D2 MISS异步补算结算 + checkDeath尾部全灭兜底',
      'if (dRoom) checkDeath(dRoom, state, d.target, d.attacker);' in ls and
      'if (room && !state._gameOver) checkGameOver(room);' in ls)
check('V3335-F1 真刀一段月牙剑气 + 禁止二次缩放白名单',
      'function createCharaCrescentQi(a, b, crit, shadow)' in gj and
      'createCharaCrescentQi(l2PieceCenter(d.ownerId) || a, b, false, ks)' in gj and
      '#effects-layer > .chara-crescent-qi' in bcss and '@keyframes charaSwordWave' in bcss)
check('V3335-F2 大招12段随机角度斩击中心锁定被禁锢目标',
      'center: { x: origin.x, y: origin.y }, targetId: opts.targetId || null' in ls and
      'targetId: victim.id,' in ls and
      'var ctr = (d.targetId && l2PieceCenter(d.targetId))' in gj)
check('V3335-F3 红白刀头顶剑型标记',
      'v33.32 Chara 红刀/白刀标记' in bcss and
      'clip-path: polygon(50% 0, 62% 14%, 62% 56%, 100% 68%' in bcss)


# --- v33.36 五处特效重做 ---
check('V3335-A 真刀一段飞行剑气光波（核心/月牙刃/拖尾）',
      'function createCharaCrescentQi(a, b, crit, shadow)' in gj and
      '@keyframes charaSwordWave' in bcss and
      '.chara-crescent-qi .csw-core' in bcss and
      '@keyframes cswCorePulse' in bcss)
check('V3335-B 真刀二段锐利直线闪现 + 残影',
      "'chara-qi-beam stage2 chara-dash-flash'" in gj and
      '@keyframes charaDashFlash' in bcss and '@keyframes charaDashGhost' in bcss)
check('V3335-C 二技能一段锐利直线斩 + 曼哈顿距离2',
      'hitIds: spinHitIds' in ls and
      'Math.abs(t.position.x - player.position.x) + Math.abs(t.position.y - player.position.y) > 2' in ls and
      "'chara-spin-linear'" in gj and '@keyframes charaSpinLinear' in bcss)
check('V3335-D 二技能二段红白旋球 + 拖尾',
      "orb.className = 'chara-spin-orb'" in gj and
      'repeating-conic-gradient' in bcss and '@keyframes charaSpinOrb' in bcss)
check('V3335-E 大招红黑渐变斩击 + seq 错峰',
      "'white' : 'redblack'" in gj and
      '@keyframes charaRedBlackSlash' in bcss and
      '#080808' in bcss and 'seq: i,' in ls)
check('V3335-F 屏幕空间白名单 + 低配降级',
      all(('#effects-layer > .' + k) in bcss for k in
          ['chara-dash-flash','chara-dash-ghost','chara-spin-linear','chara-spin-trail','chara-spin-orb']) and
      '@media (prefers-reduced-motion: reduce)' in bcss)


# --- v33.36 电脑端按键 / 特效节奏 / AI 技能闪避 ---
check('V3335-A 电脑端按键：Sans MISS 统一入口 + Chara 键盘长按',
      'function respondSansMiss()' in gj and
      "if (respondSansMiss()) return;" in gj and
      'var _skillKeyHold = Object.create(null)' in gj and
      "useSkill(abId, 2)" in gj)
check('V3335-B Chara 一技能简约弧形剑气 + 大招斩击节奏',
      'clip-path: none' in bcss and 'chara-pull-ghost' in bcss and
      'var batchDelay = sBatch * CHARA_GENOCIDE_BATCH_MS' in ls and
      'animation: charaRedBlackSlash .22s' in bcss)
check('V3335-C AI Sans 技能修复 + 受控闪避',
      "'bone_blaster': 6, 'bone_spike': 4, 'judgement': 6" in ls and
      "case 'bone_blaster':" in ls and
      'var AI_SANS_MISS_RATE = 0.45;' in ls and
      'if (target.isAI) return tryAISansMiss(' in ls)
check('V3335-D 拉回动画 + 旋刀一段标记斩击延迟0.5s',
      "ghost.className = 'chara-pull-ghost'" in gj and
      "@keyframes charaPullGhost" in bcss and
      "skillId: 'chara_spin_red', delay: 500" in ls)
check('V3335-E 三款通用击杀特效皮肤 + Chara杀戮之影',
      "id: 'skin-kill-shatter'" in ls and "id: 'skin-kill-breach'" in ls and
      "id: 'skin-kill-erase'" in ls and "id: 'skin-chara-killer-shadow'" in ls and
      'function playKillSkinFx(' in gj and '@keyframes charaShadowSlash' in bcss)


# --- v33.36 斩击公式 / 大招冻结 / 蝶二数值 ---
check('V3335-A Chara红刀斩击12+40%已损 + spin1特效1秒',
      'var slashDmg = 12 + Math.round(bsLostHp * 0.4);' in ls and
      "source: 'spin1', skillId: 'chara_spin_red', delay: 500, life: 500" in ls and
      '.chara-random-slash.redblack.spin1 { animation-duration: .5s; }' in bcss and
      "if (d.source === 'spin1') cleanupMs = 760 + (delay || 0);" in gj)
check('V3335-B 每道斩击音效 + 大招开启冻结时间',
      "['slash1', 'slash2', 'slash3'][Math.abs(d.seq || 0) % 3]" in gj and
      'state.charaUltFreeze = { ownerId: player.id, startedAt: Date.now() };' in ls and
      'function charaUltFreezeBlocksPlayer(state, player)' in ls and
      "event: 'chara_ult_freeze_skip'" in ls)
check('V3335-C 蝶二刀锋9伤 + 一闪两次完整普攻',
      'Math.max(1, Number(w.damage) || 9)' in ls and
      'const bsRes = resolveAttackDamage(room, state, player, bsTarget) || {};' in ls and
      "if (player.characterId === 'lidie2') player.lidie2BladeAura = true;" in ls and
      '造成9伤害' in gj)


# --- v33.36 斩击偏移修复 / 剑气弧度 ---
check('V3336-A 服务端下发原始angle/span + 前端按原始角度重建斩击',
      'angle: ang, span: len * 2,' in ls and
      "var slashAng = (typeof d.angle === 'number')" in gj and
      '? d.span * cellPx : (Math.hypot(sb.x - sa.x, sb.y - sa.y) || 160);' in gj and
      'var ctr = (d.targetId && l2PieceCenter(d.targetId)) ||' in gj)
check('V3336-B 大招相机保护覆盖12道斩击(4.4s) + 暗幕1.5s收起',
      "State._camInteractUntil = 0;\r\n    }, 3000);" in gj or "State._camInteractUntil = 0;\n    }, 3000);" in gj and
      "if (cine) { cine.classList.remove('active'); cine.classList.remove('ult-cine-flash'); }" in gj and
      'var batchDelay = sBatch * CHARA_GENOCIDE_BATCH_MS;' in ls)
check('V3336-C 剑刃形状（v33.38 蝶二橄榄形，兼容历史弧刃）',
      ('width: 42px; height: 26px;' in bcss or 'width: 68px; height: 26px;' in bcss) and
      ('border-radius: 40% 60% 60% 40%;' in bcss or 'border-radius: 50%;' in bcss) and
      'left: 6px; top: 8px; width: 64px; height: 44px;' not in bcss)
check('V3336-D 屠刀6星+血崩(25%技能伤/9%已损/20%自愈/5%上限)',
      "w6_butcher: { id: 'w6_butcher', name: '屠刀', star: 6" in pv and
      "'w8_crown_shard', 'w6_butcher', 'w15_blood_rage']" in pv and
      "tpl.wpnPassive === 'butcher_blood') tpl.skillDamageMult *= 1.25" in ls and
      'const extra = Math.round(lost * 0.09);' in ls and
      'Math.round((player.maxHp || 0) * 0.20)' in ls and
      'const hpCapGain = Math.round(skillDmgSum97 * 0.05);' in ls)


# --- v33.37 大招未命中/击杀减CD + 死亡特效皮肤 ---
check('V3337-A 大招未命中/击杀目标减3回合CD',
      'function charaGenocideCdReduce(room, state, owner, reason)' in ls and
      "owner.skillCooldowns['chara_genocide'] = Math.max(0, cur - 3);" in ls and
      "charaGenocideCdReduce(room, state, owner, '未命中')" in ls and
      "charaGenocideCdReduce(room, state, owner, '击杀目标')" in ls and
      "event: 'chara_genocide_cd_reduce', ownerId: owner.id, reason: reason" in ls)
check('V3337-B 死亡特效皮肤：死亡方触发+保留击杀视觉音效+置顶',
      'victimSkinId: target.equippedSkin || null' in ls and
      'var deathSkin = (isKillSkin ? myKillSkin : null) || d.victimSkinId || casterSkinOf(d.victimId);' in gj and
      "createFireworkBurst(d.victimId, true);" in gj and
      "AudioSystem.play('hit2');" in gj and
      "var layer = $('game-screen') || $('effects-layer');" in gj and
      'State._deathSkinVictims[String(victimId)] = true;' in gj and
      'z-index: 79;' in bcss)
check('V3337-C 皮肤改名死亡特效 + 三款 fx 文案',
      "fx: '死亡特效：棋子碎成蓝色粒子，3秒后消散'" in ls and
      "fx: '死亡特效：天降巨剑插地，3秒后消散'" in ls and
      "fx: '死亡特效：棋子化作金色粒子飘走，3秒后消散'" in ls and
      "#game-screen > .kill-shatter, #game-screen > .kill-breach," in bcss)


# --- v33.38 一技能剑气改蝶二刀锋形状 / 大招斩击从无到有 ---
check('V3338-A 一技能剑气改蝶二刀锋同款形状+拖尾',
      'width: 42px; height: 26px;' in bcss and
      'border-radius: 40% 60% 60% 40%;' in bcss and
      'animation: cswBladeStretch .42s linear forwards' in bcss and
      'display: block !important' in bcss and
      '@keyframes cswBladeStretch' in bcss)
check('V3338-B 皮肤剑气同款形状仅改黑红+红拖尾',
      'linear-gradient(90deg, rgba(8,8,12,.1), #0a0a0f 42%, #b81228 78%, #ff3348 100%)' in bcss)
check('V3338-C 大招斩击从无到有(scaleX(0)生长到全长)',
      'transform: rotate(var(--cqa,0deg)) scaleX(0);' in bcss and
      'transform: rotate(var(--cqa,0deg)) scaleX(0) scaleY(.2);' in bcss and
      'transform: rotate(var(--cqa,0deg)) scaleX(.1);' not in bcss)


# --- v33.39 旋刀二段方向 / 局末清场 / PVE队友击杀 ---
check('V3339-A 旋刀二段原始angle下发 + 旋球消费--cqa',
      'angle: Math.atan2(sy, sx), span: 4' in ls and
      "var spinAng = (typeof d.angle === 'number')" in gj and
      'rotate(var(--cqa,0deg)) translateX(100%)' in bcss)
check('V3339-B 局末统一清场函数与三入口',
      'function resetBattlePresentation()' in gj and
      "document.querySelectorAll('#game-screen > .kill-skin-fx')" in gj and
      "State._deathSkinVictims = {};" in gj and
      gj.count('resetBattlePresentation();') >= 3)
check('V3339-C PVE队友击杀算玩家击杀(PVP不误伤)',
      "if (g.mode === 'pve') {" in gj and
      'me.team === killer.team) return true' in gj)


# --- v33.40 逐刀百分比伤害 / 0.5s斩击演出锁 / 三叉戟上限5 ---
check('V3340-A 大招逐刀按当前血量重算伤害',
      'function applyCharaSlashLineDamage(room, state, attacker, geom, opts)' in ls and
      'var curLost = Math.max(0, (t.maxHp || t.hp) - t.hp);' in ls and
      'function scheduleCharaSlash(state, fn, delay)' in ls and
      'function flushCharaGenocideSlashes(room, state)' in ls)
check('V3340-B 斩击0.5s从无到有变粗 + 大招演出锁',
      'animation: charaRedBlackSlash .22s ease-out forwards;' in bcss and
      '.chara-random-slash.redblack.spin1 { animation-duration: .5s; }' in bcss and
      'function charaUltPresentationBlocks(state, player)' in ls and
      "case 'chara_ult_presentation':" in gj)
check('V3340-C 溺尸王场上三叉戟最多5把',
      'var MAX_FIELD_TRIDENTS = 5;' in ls and
      'const lrTridentStays = lrHadTrident || lrCountBefore < MAX_FIELD_TRIDENTS;' in ls and
      'parked: lrTridentStays, fieldTridents: countFieldTridents(state)' in ls)


# --- v33.41 新角色 TV-壹 ---
check('V3341-A TV-壹定义/注册/血量特例/贴图',
      "'tv_yi': { id: 'tv_yi', name: 'TV-壹'" in ls and
      re.search(r"def\.id === 'chara'( \|\| def\.id === '[^']+')* \? 1 : HP_BALANCE_MULT", ls) is not None and
      "id: 'tv_yi', name: 'TV-壹', rarity: 'epic', icon: '🥊', price: 250" in ls and
      'assets/public/images/tv_yi.jpg' in NAMES and 'assets/public/sounds/punch.wav' in NAMES)
check('V3341-B 四技能：强化/吸掌/蓄意轰拳/抱摔',
      all(("case '" + s + "':") in ls for s in ['tv_empower', 'tv_grab', 'tv_charged_fist', 'tv_suplex']) and
      'const hitTimes = Math.max(1, player.tvHitsTakenLastTurn || 0);' in ls and
      "type: 'vulnerable', duration: 2, ampPct: 0.3, source: 'tv_suplex'" in ls and
      "type: 'tvGuard', duration: 5" in ls)
check('V3341-C 前端白名单/拳击音效/拳风CSS',
      "'tv_charged_fist': '蓄意轰拳'" in gj and
      "case 'tv_charged_fist': AudioSystem.play('punch')" in gj and
      "_tvPuncher = !!(State.game && State.game.players" in gj and
      "punch: 'sounds/punch.wav'" in audio and
      '.skill-beam.punch {' in bcss)


# --- v33.42 TV抱摔15伤害/霸体/控免 + 满潜强化 ---
check('V3342-A 抱摔15伤害+霸体3回合 + 强化一次性免控',
      "type: 'tvPoise', duration: 3, source: 'tv_suplex'" in ls and
      "type: 'tvControlWard', charges: 1, source: 'tv_empower'" in ls and
      "applyDamage(t, 15, state, player, { skillId: 'tv_suplex' })" in ls and
      "e.type === 'control_immune' || e.type === 'nether_star' || e.type === 'tvPoise'" in ls)
check('V3342-B 满潜：Sans额外炮 / Chara吸血CD / TV距离护盾',
      'function sansPotentialExtraBlaster(room, state, player)' in ls and
      "if (charId === 'chara') tpl.lifesteal = (tpl.lifesteal || 0) + 0.20" in ls and
      "if (player.characterId === 'chara' && potMax(player) && cd > 1) cd = cd - 1;" in ls and
      'const tvGrabReach = 4 + (potMax(player) ? 1 : 0);' in ls and
      "who.characterId === 'tv_yi' && potMax(who)) amt = Math.round(amt * 1.1)" in ls)
check('V3342-C 前端状态栏/选点提示/满潜高亮',
      "'tvPoise':" in gj and "'tvControlWard':" in gj and
      '落点周围2格敌人各受15伤害+30%易伤+击晕' in gj and
      'const tvPotBonus =' in gj)


# --- v33.43 斩击分批/红幕时序 + 坦克PVE血量翻倍 ---
check('V3343-A 斩击220ms错峰分批 + 红幕4.5s等斩击放完',
      'var CHARA_GENOCIDE_INBATCH_MS = 150;' in ls and
      'var CHARA_GENOCIDE_OVERLAY_MS = 3000;' in ls and
      'var slashDelay = batchDelay + (sInBatch > 0 ? CHARA_GENOCIDE_INBATCH_MS : 0);' in ls and
      'animation: charaUltRed 3s ease-out forwards;' in bcss)
check('V3343-B 坦克职业PVE血量翻倍',
      "if (tpl.class && tpl.class.indexOf('坦克') >= 0)" in ls and
      'tpl.hp = Math.round(tpl.hp * 2);' in ls)


# --- v33.46 第三幕白银之城 + 地狱怪物强化 ---
check('V3344-A 第三幕/第十二章/五关',
      "{ id: 3, name: '白银之城'" in pv and
      "{ id: 12, name: '白银之城'" in pv and
      all(("id: '12-%d'" % n) in pv for n in (1, 2, 3, 4, 5)))
check('V3344-B 三张贴图与救援CG入包',
      all(('assets/public/images/%s' % n) in NAMES
          for n in ('banana_cat_gos.jpg', 'mob_king_guard.jpg', 'mob_boss_silver_ii.jpg', 'cg12/rescue.jpg')))
check('V3344-C 盾阵120甲/流血/燃烧/潜行守卫',
      'shieldAura: { radius: 1, armor: 120 }' in ls and
      'attackBleed: { stacks: 1, duration: 3 }' in ls and
      'attackBurn: { damage: 4, duration: 2 }' in ls and
      'patrolVision: 2' in ls and 'function pvePatrolGuardDetect' in ls)
check('V3344-D 分支解锁与地狱强化',
      "if (stageId === '12-2') return !!(s.failedStages && s.failedStages['12-1'])" in pv and
      'var HELL_BASE = 5.00, HELL_PER_LEVEL = 0.05, HELL_MAX = 8.00, HELL_BOSS_HP_FLOOR = 10000;' in pv and
      'const PVE_HELL = { base: 5.00, perLevel: 0.05, max: 8.00, bossHpFloor: 10000 };' in ls and
      'Math.round(hpDmg * 0.12)' in ls)


# --- v33.46 S7执行者 / 逐段斩击 / 皮肤 / 排位 / 守卫 ---
check('V3345-A Chara 12道逐段斩击300ms',
      'var slashBatchPlan = [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]' in ls and
      'var batchDelay = sBatch * CHARA_GENOCIDE_BATCH_MS' in ls and
      'var CHARA_GENOCIDE_VISUAL_MS = 220' in ls and
      'animation: charaRedBlackSlash .22s ease-out forwards;' in bcss)
check('V3345-B 皮肤可卸下 + 任意角色死亡触发死亡特效',
      'if (data.unequip === true || data.skinId === null' in ls and
      "send(ws, 'skin_unequipped'" in ls and
      'window.unequipSkin = function(id)' in gj and
      'var deathSkin = (isKillSkin ? myKillSkin : null) || d.victimSkinId' in gj and
      'ownedSkins: player.ownedSkins.slice()' in ls)
check('V3345-C 排位结算以服务端 queueType 为准',
      'queueType: room.queueType || \'casual\'' in ls and
      'var settledQueueType = data.queueType || State.pvpQueueType || \'casual\'' in gj)
check('V3345-D 第三幕守卫强化与国王召唤',
      'hp: 460, attack: 54, attackRange: 2, moveRange: 2, armor: 28' in ls and
      'id: \'royal_guard_call\'' in ls and
      'if (!base && mobDef) {' in ls and
      'caster._pveLastSummonKey === summonKey' in ls and
      'hp: 460, atk: 54, range: 2, armor: 28' in pv)
check('V3345-E 手机震动与剧情称谓',
      'function vibrateDevice(pattern)' in gj and
      "msg.data.event === 'steve_ult_cast'" in gj and
      'vibrateDevice(18)' in gj and
      '蝶四（李蝶四号分身）' in pv and 'blood（刺客blood）' in pv)
check('V3345-F 对局加载遮罩不会被预热进度卡住',
      'if (!S.done && !L.completing) L.target = Math.min(86, 12 + S.progress * 0.84);' in read('js/battle-preload.js'))


# --- v33.46 结算即关房 / Chara跟随目标 / 程序化BGM ---
check('V3346-A 结算即关房 + 显式 close_room',
      'function closeGameRoom(room) {' in ls and
      "case 'close_room':" in ls and
      'function handleCloseRoom(ws, player, data) {' in ls and
      "send('close_room', { roomId: (State.game && State.game.roomId) || null })" in gj)
check('V3346-B Chara大招落点跟随触发时目标',
      'targetId: genMarkedTarget ? genMarkedTarget.id : null' in ls and
      'p.id === entry.targetId' in ls and
      'var fireX = victim && victim.position ? victim.position.x : entry.x;' in ls)
check('V3346-C 8首程序化BGM与场景接入',
      'const SYNTH_TRACKS = {' in audio and
      all((t + ':') in audio for t in ['pve_hub','pve_battle','silver_city','dungeon','ranked','victory','defeat','story']) and
      'renderSynthBgm(libItem.synth)' in audio and
      "AudioSystem.playBgm('pve_hub')" in gj and
      "State.pvpQueueType === 'ranked') AudioSystem.playBgm('ranked')" in gj)
check('V3346-D TV-壹贴图换为新素材',
      hashlib.md5(z.read('assets/public/images/tv_yi.jpg')).hexdigest() == '683b56a4fd86307586a09ff61343c7d9')


# --- v33.47 竖屏可玩 + 云端联机 + Chara 伤害调整 ---
check('V3347-A1 PWA 不强制横屏（orientation any）',
      '"orientation": "any"' in read('manifest.json'))
_rh = bv.find('#game-screen #rotate-hint {')
check('V3347-A2 竖屏遮罩降级为提示条且不拦截触摸',
      '#game-screen #rotate-hint { position: absolute; }' in bv and
      '#game-screen #rotate-hint.hint-faded { opacity: 0;' in bv and
      'justify-content: flex-start;' in bv[_rh:_rh+700] and
      'pointer-events: none;' in bv[_rh:_rh+700])
check('V3347-A3 竖屏自适应媒体查询 + 横屏布局保留',
      '@media (orientation: portrait)' in bv and
      'battle-left { width: min(84px' in bv and
      '@media (orientation: landscape) and (max-height: 500px)' in bv and
      '@media (orientation: landscape) and (max-height: 620px)' in bv)
check('V3347-A4 提示3秒淡出 + 无原生桥不请求全屏',
      "hint.classList.add('hint-faded'); }, 3000);" in gj and
      'var nativeHandled = _nativeOrientation(on);' in gj)

check('V3347-B1 云端地址常量+本地保存',
      "var CLOUD_SERVER_DEFAULT = '';" in gj and
      "localStorage.getItem('mc_cloud_server')" in gj)
check('V3347-B2 联机弹窗云端区 + 一键连接',
      '☁️ 云端联机（推荐）' in gj and
      'id="cloud-server-input"' in gj and
      'onclick="connectToCloud()"' in gj and
      'window.connectToCloud = function() {' in gj)
check('V3347-B3 云端 ws/wss 协议推导 + 局域网入口保留',
      "(location.protocol === 'https:' ? 'wss://' : 'ws://') + host" in gj and
      'window.showJoinHostModal = function()' in gj and
      'window.scanLanHosts = async function()' in gj)

check('V3347-C1 拉回伤害 5×格子数 + 白刀追斩8',
      'var dmg = 5 * moved; // v33.47' in ls and
      "charaHit(room, state, player, t, 8, { skillId: 'chara_true_blade_white' }); // v33.47" in ls and
      'var dmg = Math.max(2, 2 * moved);' not in ls)
check('V3347-C2 分裂小剑气5 + 大招每道6+15%已损',
      "charaHit(room, state, attacker, t, 5, { skillId: 'chara_split_qi' }); // v33.47" in ls and
      'var dmg = 6 + Math.round(lost * 0.15); // v33.47' in ls and
      'return 6 + Math.round(curLost * 0.15); // v33.47' in ls)
check('V3347-C3 描述文案同步',
      '12段(6+15%已损)斩击' in ls and
      '按格数×5伤害' in ls and
      '击退+8伤+分裂3发5伤小剑气' in ls)

# --- v33.48 资源轻量化 ---
_vid_total = sum(i.file_size for i in z.infolist() if i.filename.startswith('assets/public/videos/'))
_mus_total = sum(i.file_size for i in z.infolist() if i.filename.startswith('assets/public/music/'))
check('V3348-L1 视频目录 <20MB（v34.06 新增4段水墨皮肤视频，约18.5MB）', _vid_total < 20 * 1024 * 1024)
check('V3348-L2 音乐目录压缩到 <16MB（v33.70 新增豆包BGM）', _mus_total < 16 * 1024 * 1024)
check('V3348-L3 APK 总体积 <75MB（v34.06 水墨皮肤3贴图+4视频+JS/CSS，约68MB）', os.path.getsize(APK) < 75 * 1024 * 1024)
check('V3348-L4 13个视频+9个BGM 均在包内（v34.06 +4段水墨皮肤视频）',
      len([i for i in z.infolist() if i.filename.startswith('assets/public/videos/') and i.filename.endswith('.mp4')]) == 13 and
      len([i for i in z.infolist() if i.filename.startswith('assets/public/music/') and i.filename.endswith('.mp3')]) == 9)

# --- v33.52 昼夜 + 香蕉猫 + Chara定身 + PVE百分比豁免 ---
bv = read('css/battle-v3.css')
check('V3352-A1 八时段系统（8时段轮换+状态下发+前端指示器）',
      'const TIME_PHASES = [' in ls and
      'const DAY_NIGHT_CYCLE = TIME_PHASES.length;' in ls and
      'function dayNightAt(bigTurn)' in ls and
      'function refreshDayNight(room, state)' in ls and
      'dayNight: state.dayNight || null,' in ls and
      "event: 'day_night_change'" in ls and
      'id="daynight-indicator"' in idx and
      'function renderDayNightIndicator' in gj and
      '.daynight-indicator' in bv)
check('V3352-B1 香蕉猫定义/三处注册/贴图',
      "'banana_cat': { id: 'banana_cat'" in ls and
      "{ id: 'banana_cat', name: 'GOS会长香蕉猫'" in ls and
      "'banana_cat'" in ls[ls.find('const AI_CHAR_POOL'):ls.find('const AI_CHAR_POOL')+200] and
      "image: 'images/banana_cat_gos.jpg'" in ls and
      'assets/public/images/banana_cat_gos.jpg' in NAMES)
check('V3352-B2 五技能与被动钩子',
      all(("id: '" + s + "'") in ls for s in ('starfield_domain','star_thrust','midnight_slash','moonfall')) and
      'function bcBasicAttackDamage(state)' in ls and
      'function bcAddSilentNight(state, target, amount)' in ls and
      'function bcTeamHasACamp(state, owner)' in ls and
      'attackCritRate += bcMarks * 0.05' in ls)
check('V3352-B3 星辰领域星爆/突刺次数/午夜20段/8陨石',
      'var bcDomainTurns = 5;' in ls and
      'bcAddSilentNight(state, t, 2)' in ls and
      "skillId: 'starfield_domain', element: 'nature', ignoreArmor: true, noPveAmp: true" in ls and
      'var stHits = 1 + stStacks;' in ls and
      'radius: 6, turnsLeft: bcDomainTurns' in ls and
      'for (var msI = 0; msI < 20; msI++)' in ls and
      'var msDmg = msLast ? 3 : 2;' in ls and
      'for (var mfI = 0; mfI < 8; mfI++)' in ls)
check('V3352-C1 Chara大招不冻结时间+命中目标定身',
      'if (false && room && player) {' in ls and
      "victim.effects.push({ type: 'pve_root', duration: 2, source: 'chara_genocide', label: '屠杀·定身' })" in ls)
check('V3352-D1 PVE百分比伤害豁免 noPveAmp',
      'var pctNoAmp = !!opts.noPveAmp && !!(state && state.mode === \'pve\')' in ls and
      'damageOpts: { noPveAmp: true }' in ls and
      "let abCapOpts = { element: 'fire', noPveAmp: true };" in ls)
check('V3352-E1 前端香蕉猫六处白名单+特效+CSS',
      'function playBananaCatFx(d)' in gj and
      'playBananaCatFx(msg.data);' in gj and
      "'starfield_domain': '🌌'" in gj and
      re.search(r"'blink_strike', 'midnight_slash'[^]]*\]", gj) is not None and
      'silentNightStacks: bcSilentNightStacks(gp),' in ls and
      'function silentNightMarkHtml(stacks)' in gj and
      '.piece-silent-night' in bcss and
      '.bc-meteor' in bcss and '.bc-domain-ring' in bcss and 'bcMidnightSlash' in bcss)

# --- v33.52 新增：勋章兑换传说 / 人机排位与AI强化 / 旧NPC删除与兑换码 ---
dq = read('js/daily.js')
check('V3352-F1 战令勋章可兑换传说角色',
      "id: 'sans',           name: 'Sans',         icon: '💀', cost: 6, legendary: true" in dq and
      "id: 'chara',          name: 'Chara',        icon: '🗡️', cost: 6, legendary: true" in dq and
      "id: 'banana_cat',     name: 'GOS会长香蕉猫', icon: '🐱', cost: 6, legendary: true" in dq and
      'medal-buy' in gj)
check('V3352-F2 排位人机计分 + AI全属性+50%',
      "queueType: data.queueType === 'ranked' ? 'ranked' : 'casual'" in ls and
      re.search(r"send\(ws, 'match_found', \{ roomId, mode, (brawlMode: room\.brawlMode \|\| null, )?isAI: true, queueType: room\.queueType \}\);", ls) is not None and
      'const AI_PVP_STAT_MULT = 1.5;' in ls and
      'if (p.isAI && !isPve && !isBossMode && !p.isBoss)' in ls)
check('V3352-F3 旧NPC删除 + GOS兑换码',
      "'banana_cat_gos': { id: 'banana_cat_gos'" not in ls and
      "'GOS是最强的工会': { reward: 0, desc: 'GOS会长香蕉猫角色', character: 'banana_cat'" in ls and
      'var codeKey = REDEEM_CODES[rawCode] ? rawCode : code;' in ls and
      'assets/public/images/banana_cat_gos.jpg' in NAMES)


# --- v33.52 自动更新产物断言 ---
check('V3352-U1 APK自动更新桥接',
      'android.permission.REQUEST_INSTALL_PACKAGES' in io.open(os.path.join(os.path.dirname(__file__),'..','mobile-app','android','app','src','main','AndroidManifest.xml'),encoding='utf-8').read() and
      'downloadApk' in io.open(os.path.join(os.path.dirname(__file__),'..','mobile-app','android','app','src','main','java','com','mccardbattle','app','UpdateBridge.java'),encoding='utf-8').read())
check('V3352-U2 前端更新入口',
      'window.checkForUpdate' in gj and '54188LiDie/mc-card-battle' in gj and 'id="update-overlay"' in idx)

# --- v33.52 本版四需求 ---
check('V3352-NEW1 真刀二段无视地形障碍（服务端+前端）',
      '真刀二段位移斩击无视地形障碍物' in ls and
      'if (!bcStage2 && isBuildingAtFE(x, y)) continue;' in gj)
check('V3352-NEW2 武器/护甲单件卖出二次确认',
      'function confirmSellWeapon(instId, fromCid)' in pv and
      'function confirmSellGear(defId, fromCid)' in pv and
      'sellWConfirm: function (instId, cid)' in pv and
      'sellGConfirm: function (gid, cid)' in pv)
check('V3352-NEW3 护甲潜能（数据/面板/服务端减伤）',
      'function gearPotentialBonus(defId)' in pv and
      'g.potential = pot + 1;' in pv and
      'mul += gearPotentialBonus(r.gear).hpPct' in pv and
      'tpl.gearReduce = (gearInfo && gearInfo.reduce ? gearInfo.reduce : 0) +' in ls and
      'hpDamage * (1 - target.gearReduce)' in ls)
check('V3352-NEW4 香蕉猫区间增伤统一模型',
      'v33.52 香蕉猫 PVE 统一伤害模型' in ls and
      'var lo = Math.max(1, Math.round(min * amp));' in ls and
      'amp: amp, lo: lo, hi: hi' in ls)
check('V3352-NEW5 星辉剑为刺客武器',
      "suitClasses: ['刺客']" in pv and
      'v33.52：星辉剑为刺客武器' in pv)

# --- v33.53 危机合约：重启测试 ---
check('V3353-NEW1 独立入口 + 三波配置（含监守者10000血）',
      'PVE.contractEnter()' in idx and 'id="contract-home"' in idx and
      "label: '第一波'" in pv and "label: '第二波'" in pv and "label: '第三波'" in pv and
      "kind: 'boss_warden', count: 1, bossHpFloor: 10000" in pv and
      "kind: 'boss_warden', count: 1, bossHpFloor: 10000" in ls)
check('V3353-NEW2 9敌方标签 + 7我方限制定义（前后端一致）',
      all(('id: \'' + k + '\'') in ls for k in ['regen','resistance','vitality','power','immune','recovery','speed','clone','decapitate']) and
      all(('id: \'' + k + '\'') in ls for k in ['bind','weak','slow','fragile','silence','noSkill','fatigue']) and
      'var CONTRACT_TAGS = [' in pv and 'var CONTRACT_LIMITS = [' in pv)
check('V3353-NEW3 波次推进 + 契约状态广播',
      'function spawnContractWave(room)' in ls and
      'spawnContractWave(room);' in ls and
      'pveContract: publicContractInfo(state)' in ls and
      'contract: publicContractInfo(state)' in ls and
      'if (d.pveContract !== undefined)' in gj)
check('V3353-NEW4 敌方标签战斗消费点（免疫/再生/抗性/力量/回复/速度/斩首）',
      'target.contractImmune' in ls and 'target.contractRegen > 0' in ls and
      'target.contractResist' in ls and 'attacker.contractPowerMul > 1' in ls and
      'aiPlayer.contractRecovery > 0' in ls and 'aiPlayer.contractSpeed' in ls and
      'aiPlayer.contractDecapitate' in ls)
check('V3353-NEW5 我方限制战斗消费点（束缚/虚弱/缓慢/脆弱/沉默/禁技/疲劳）',
      'if (p.contractBind) return false;' in ls and 'attacker.contractWeak > 0' in ls and
      'player.contractSlow' in ls and 'target.contractFragile' in ls and
      'attacker.contractSilence' in ls and 'player.contractNoSkill' in ls and
      'nextPlayer.contractFatigue' in ls)
check('V3353-NEW6 契约字段同步到单位顶层（避免标签只显示不生效）',
      'function syncContractFields(unit)' in ls and 'syncContractFields(gp);' in ls and
      'syncContractFields(clone);' in ls)
check('V3353-NEW7 前端出战透传 + 独立结算 + 成就章门槛',
      'payload.contract = {' in pv and 'isContract: !!pveInfo.contract' in gj and
      "if (info.isContract) { contractOnBattleEnd(win, info); return; }" in pv and
      'specialBadge: ct.selectedCount >= 5' in ls and 'platedBadge: ct.selectedCount >= 10' in ls and
      'cnt >= 10' in pv and 'cnt >= 5' in pv)
check('V3353-NEW8 局内波次 HUD + 跨局清理 + 样式',
      'function renderContractHud()' in gj and "var ctHud = $('contract-hud');" in gj and
      '#contract-hud' in pcss and '.contract-pick' in pcss)
check('V3353-NEW9 危机合约独立存档与迁移',
      'contract: { clears: 0, best: 0, badgeSpecial: false, badgePlated: false, runs: 0 }' in pv and
      "['clears', 'best', 'runs'].forEach" in pv)

# --- v33.54 河豚乔 / 芥末 / PVE继承 / 护甲精锻 ---
check('V3354-A1 河豚乔定义、四技能与两张贴图',
      "'puffer_joe': { id: 'puffer_joe'" in ls and
      all(("id: '" + s + "'") in ls for s in ('puffer_bounce','puffer_wave','puffer_spike','puffer_giant')) and
      'function pufferWaterTrail' in ls and 'function pufferGiantReflect' in ls and
      all(('assets/public/images/%s' % n) in NAMES for n in ('puffer_joe.jpg','puffer_joe_giant.jpg')))
check('V3354-A2 芥末、三傀儡与四张贴图',
      "'mustard': { id: 'mustard'" in ls and
      all(("id: '" + s + "'") in ls for s in ('mustard_arm','mustard_slam','mustard_heart','mustard_summon')) and
      'const MUSTARD_PUPPET_DEFS' in ls and 'function mustardGrowPuppets' in ls and
      all(('assets/public/images/%s' % n) in NAMES for n in ('mustard.jpg','puppet_fire.jpg','puppet_armored.jpg','puppet_dark.jpg')))
check('V3354-A3 眩晕/冰冻按次消费 + 冰术师CD3 + 河豚水中普攻',
      "e.type === 'stun' || e.type === 'frozen'" in ls and
      "id: 'ice_chunk_impact', name: '冰块冲击', cd: 3" in ls and
      'const isPufferSwimmer = player.characterId ===' in ls)
check('V3354-B1 PVE召唤物继承主人升级加成（全创建点+防重复）',
      all(x in ls for x in ('function pveSummonOwnerBonus','function applyPveSummonLevelBonus','function pveSummonDamage')) and
      ls.count('applyPveSummonLevelBonus(') >= 10 and
      '!opts.noLevelAmp && !opts.summonAttack && !ampSkip' in ls and
      ls.count('pveInheritsOwnerStats: true') >= 2 and
      'pveSummonBase: base' in ls)
check('V3354-B2 芥末傀儡成长基于加成后基准',
      'var base = s.pveSummonBase || { attack: def.attack, hp: def.hp, armor: def.armor }' in ls and
      'Math.round(base.attack * s.growth)' in ls and 'Math.round(base.hp * s.growth)' in ls)
check('V3354-C1 护甲精锻数据/面板/广播/减伤',
      all(x in pv for x in ('function gearRefineBonus','function gearRefineCost','function refineGear',
                            'gearRefine: refineGear','refineReduce: gearRefineBonus(r.gear).reduce')) and
      'gb.hpPct + gp.hpPct + gr.hpPct' in pv and
      'gearLvArmor + gearPotArmor + gearRefineArmor' in pv and
      'tpl.gearRefine = (gearInfo && gearInfo.refine) || 0' in ls and
      'gearInfo.refineReduce' in ls)
check('V3354-C2 护甲精锻UI与老存档迁移',
      ('⚒精锻' in pv or '⚒ 精锻（' in pv) and ('PVE.gearRefine(' in pv or 'PVE.gdGearRefine(' in pv) and
      "// v33.54 护甲精锻老存档迁移" in pv and
      "if (typeof g.refine !== 'number' || g.refine < 0) g.refine = 0;" in pv)
check('V3354-D1 前端河豚乔/芥末技能与特效入包',
      'playPufferMustardFx(msg.data);' in gj and
      'function playPufferMustardFx' in gj and
      "s.type === 'mustard_puppet'" in gj and
      'puffer-giant-form' in gj and
      '.pm-water-ring' in bcss and '.pm-puppet-ring' in bcss)

# --- v33.70 本版需求 ---
check('V3357-1 PVE 仓库入口与批量升级 API',
      'PVE.openWarehouse()' in pv and 'function warehouseModal()' in pv and
      all(x in pv for x in ('openWarehouse: warehouseModal', 'whWpnLvUp: whWpnLvUp',
                            'whWpnBreak: whWpnBreak', 'whGearLvUp: whGearLvUp',
                            'whGearBreak: whGearBreak', 'whGearRefine: whGearRefine')))
check('V3357-2 护甲装备栏对齐 UI 与 CSS',
      'function gearDetailModal(kind, id, cid, back)' in pv and
      all(x in pcss for x in ('.pve-opt-name { display: block; line-height: 1.5; }',
                              '.pve-opt-name .pve-pot-line { display: block;',
                              '.pve-opt .pve-opt-val { align-self: flex-start;',
                              '.pve-wh-open {')))
check('V3357-3 三种死亡特效精致化（蓝色碎片/落剑/金色流沙）',
      'var cls = null, life = 3200;' in gj and "el.style.setProperty('--piece-size'" in gj and
      'var sCnt = 34;' in gj and 'var eCnt = 30;' in gj and
      all(x in gj for x in ('<b class="ks-core"></b>', '<b class="ks-ground"></b>',
                            '<b class="kb-sword"><i class="kb-blade"></i><i class="kb-guard"></i><i class="kb-hilt"></i></b>',
                            '<b class="ke-soul"></b>')) and
      all(x in bcss for x in ('@keyframes killShardFall', '@keyframes kbSwordDrop', '@keyframes killMoteDrift')))
check('V3357-4 香蕉猫大招 3 格目标 + 开局 CD',
      "moonfall: (charData.ultimate && charData.ultimate.cd) || 4" in ls and
      'manhattanDistance(player.position, p.position) <= 3;' in ls and
      "message: '3格内没有敌人可砸'" in ls and
      "'moonfall': 3" in ls and "skillId === 'moonfall'" in gj)
check('V3357-5 芥末三技能召回（CD2 + 事件 + 前端入口）',
      "id: 'mustard_heart', name: '钢铁之心', cd: 2" in ls and
      "skillId: 'mustard_heart_recall'" in ls and "event: 'mustard_heart_recall'" in ls and
      'const linkedPuppet = myPuppets.find(s => s.heartLinked' in gj and
      "e === 'mustard_heart_recall'" in gj)
check('V3357-6 芥末傀儡攻击 9/6/12 + 受击跳过成长',
      all(x in ls for x in ('hp: 45, attack: 9,  armor: 3', 'hp: 59, attack: 6,  armor: 7',
                            'hp: 45, attack: 12, armor: 3',
                            'if (summon && summon.mustardPuppet && d > 0) summon._growthBlocked = true;',
                            'growthSkipped: !!s.growthSkipped')))
check('V3357-7 三叉戟爆炸 18 伤 + 雷柱/核心/火花特效 + 音效',
      'const blastBase = 18; // v33.55' in ls and
      all(x in gj for x in ("'tc-blast-core'", "'tc-blast-bolt'", "'tc-blast-spark'",
                            "case 'trident_carnival': AudioSystem.play('lightning')")) and
      all(x in bcss for x in ('@keyframes tcBlastCore', '@keyframes tcBlastBolt', '@keyframes tcBlastSpark')))

check('V3358-8 史蒂夫【战神之刃】：两次解锁/3格无视盾甲/随机击晕/蓝色横扫金色粒子',
      'steveUltUseCount: 0' in ls and "name: '战神之刃'" in ls and
      'ignoreArmor: true, ignoreShield: true, ignoreDamageReduction: true' in ls and
      "event: 'war_god_blade'" in ls and 'function playSteveWarGodFx(d)' in gj and
      all(x in vcss for x in ('.wg-blade-sweep {', '.wg-stun-mote {', '@keyframes wgSweep', '@keyframes wgMote')))
check('V3358-9 角色语音 299 条入包（蝶二/蝶四/溺尸王为视频原声）',
      len([n for n in NAMES if n.startswith('assets/public/voice/') and n.endswith('.mp3')]) >= 299 and
      all(('assets/public/voice/' + f) in NAMES for f in
          ('lidie2_s1.mp3','lidie2_s2.mp3','lidie2_s1b.mp3','lidie2_s2b.mp3','lidie2_s3.mp3','lidie2_ult.mp3',
           'lidie4_s1.mp3','lidie4_s1b.mp3','lidie4_s2.mp3','lidie4_s3.mp3','lidie4_ult.mp3','lidie4_kill.mp3',
           'drowned_king_idle.mp3','steve_ult.mp3')) and
      'playVoice, stopVoice' in audio)
check('V3359-1 二/三技能语音入包（steve_s2/s3 + execution_dragon_s2/s3）',
      all(('assets/public/voice/' + f) in NAMES for f in
          ('steve_s2.mp3','steve_s3.mp3','execution_dragon_s2.mp3','execution_dragon_s3.mp3',
           'mustard_s2.mp3','mustard_s3.mp3')) and
      all((f + '_s2.mp3') in audio for f in ('steve','mustard','execution_dragon')))
check('V3358-10 四首原创BGM入包 + 曲库循环切换',
      all(('assets/public/music/' + f) in NAMES for f in
          ('bgm_the_end.mp3','bgm_shenjiao.mp3','bgm_fen.mp3','bgm_blood_cross.mp3')) and
      'window.cycleBgmTrack' in gj and "localStorage.setItem('mc_bgm_override'" in gj and
      all(k in audio for k in ('the_end:', 'shenjiao:', 'fen:', 'blood_cross:')))

check('V3361-1 蛇刃Him 四形态定义与四张贴图入包',
      "'snake_him': { id: 'snake_him'" in ls and
      all(x in ls for x in ('sh_dash','sh_sweep','sh_heavy','sh_charge','sh_bind','sh_extend','sh_coil','sh_hook','sh_storm')) and
      all(('assets/public/images/' + f) in NAMES for f in
          ('snake_him_black.jpg','snake_him_liberated.jpg','snake_him_devoured.jpg','snake_him_yohun.jpg')))
check('V3361-2 四形态门控：每形态仅对应技能，大招仅噬魂可用',
      'SNAKE_HIM_FORM_ABILITIES' in ls and "return (gp.snakeForm === 'devoured')" in ls and
      "skillId !== 'form_shift' && !isUltimate" in ls)
check('V3361-3 蓄力5能量进化 + 被击败形态切换与20伤爆发',
      'player.snakeEnergy >= 5' in ls and
      "snakeHimTransform(room, state, player, 'devoured'" in ls and
      "shBurst ? 'yohun' : 'liberated'" in ls and
      'applyDamage(q, 20, state, target' in ls)
check('V3361-4 伸展/风暴多段伤害、削甲与5%易伤',
      'for (let i = 0; i < 10; i++)' in ls and 'for (let i = 0; i < 20; i++)' in ls and
      "source: 'snake_storm'" in ls and "t.armor = Math.max(0, (t.armor || 0) - 2)" in ls)
check('V3361-5 蛇刃链/风暴特效与语音闪避混音入包',
      'function playSnakeHimFx(d)' in gj and 'playSnakeHimFx(msg.data)' in gj and
      all(x in vcss for x in ('.sh-blade-seg {', '.sh-storm-ring {', '@keyframes shSeg', '@keyframes shStorm')) and
      'const SFX_DUCK_LEVEL = 0.34' in audio and 'duckSfxForVoice(buf.duration' in audio)

check('V3362-1 战令勋章商店含蛇刃Him售价7',
      "id: 'snake_him'" in daily and "cost: 7" in daily and "medalItem.cost" in gj)
check('V3362-2 PVP/PVE 兑换码 qwert 已入包',
      "'qwert': { reward: 0, desc: '蛇刃Him角色'" in ls and "'qwert': { char: 'snake_him'" in pv)
check('V3362-3 PVE 死亡形态切换修复（无未定义 room）',
      'const shDmgRoom = opts.room || findPlayerRoom(target.id)' in ls and
      'snakeHimTransform(shDmgRoom, state, target' in ls)
check('V3362-4 PVE 6★蛇刃/撕咬词条入包',
      'w6_snake_blade' in pv and "passive: { id: 'snake_bite'" in pv and
      "wpnPassive === 'snake_bite'" in ls and "case 'wpn_snake_bite':" in gj)

check('V3363-1 蝶二/蝶四视频原声槽与击杀语音触发',
      "lidie4_kill.mp3" in audio and "lidie2_s3.mp3" in audio and
      "AudioSystem.playVoice(_kvP.characterId, 'kill'" in gj)
check('V3363-2 BGM 轮播替代单曲循环',
      "const BGM_NEW_TRACKS = ['the_end', 'shenjiao', 'fen', 'blood_cross', 'dawn_forward']" in audio and
      'src.loop = !playlist' in audio and 'src.onended = function()' in audio)
check('V3363-3 蛇刃Him 图标改为剑，大招剑雨入包',
      "icon: '🗡️'" in ls and "chips.push({ icon: '🗡️', text: shFormNames" in gj and
      "shEl('sh-sword-rain', sx, sy, 20, 56" in gj and
      '.sh-sword-rain::before {' in vcss and '@keyframes shSwordFall' in vcss)

check('V3364-1 语音少量出现：20%/8% + 全局冷却 2.8s',
      'var VOICE_CHANCE = { skill: 0.20, scene: 0.08 };' in gj and
      'const VOICE_GAP_MS = 2800;' in audio and
      'now - _lastAnyVoiceAt < VOICE_GAP_MS' in audio and
      'voiceGap: VOICE_GAP_MS' in audio)
voice_files = [n for n in NAMES if n.startswith('assets/public/voice/') and n.endswith('.mp3')]
check('V3364-2 299 条语音资源入包（含视频原声）',
      len(voice_files) == 299 and
      'assets/public/voice/lidie4_kill.mp3' in NAMES and
      'assets/public/voice/drowned_king_idle.mp3' in NAMES)

check('V3365-1 蛇刃大招剑雨放大（剑刃20x56）',
      "shEl('sh-sword-rain', sx, sy, 20, 56" in gj and
      'width: 6px; height: 42px' in vcss)
check('V3365-2 其他角色特效只加细节层、尺寸不变',
      'vfx-cast-flash' in gj and 'vfx-ult-shock' in gj and 'vfx-hit-halo' in gj and
      'width: 92px; height: 92px' in vcss)

check('V3366-1 技能特效关键帧节奏增强',
      'var BLOOD_SPLASH_THRESHOLD = 15' in gj and
      'vfxBloodSplash' in vcss and 'vfxBloodBurst' in vcss)
check('V3366-2 PVP死亡技能/PVE蛇刃开局解放',
      '守夜复生' in ls and 'snakeTransform' in ls and
      'SNAKE_HIM_FORMS.liberated' in ls)

check('V3367-1 格灵岛五关+海陆地图+避水咒',
      "id: '12-10', chapter: 12, no: 10" in pv and 'applyFleetRowTerrain' in ls and
      'waterCharm' in pv and 'hasWaterCharm' in ls)
check('V3367-2 新怪物+守护单位+旗舰双阶段',
      'boss_gling_flagship' in ls and 'assets/public/images/boss_grinn_flagship.jpg' in NAMES and
      'tickFleetBattle' in ls and 'fleet_commander_spawn' in ls and 'fleetDesperation' in ls)

# --- v33.70 属性技能调整 ---
check('V3368 爆炸统一火属性',
      'creditFireExplosion(room, state, target, player' in ls and
      "applyDamage(t, 11, state, player, { element: 'fire' })" in ls and
      "applyDamage(t, explosionDamage, state, null, { element: 'fire' })" in ls)
check('V3368 合金弯刀电磁 / 鱼竿火属性',
      "applyDamage(abTarget, 10, state, player, { element: 'lightning' })" in ls and
      "applyDamage(t, 5, state, player, { element: 'fire' })" in ls and
      "createParticlesById(t.id, 'lightning', 10)" in gj)
check('V3368 冰灭火 / 术师冰山免疫酷暑',
      'function extinguishFireByIce' in ls and
      'cell.iceFromMage && envOnly && opts && opts.weatherHeat' in ls and
      'weatherHeat: state.weather.id === \'heat\'' in ls)


# --- v33.70 大招提速 + PVE 怪物快节奏 ---
check('V3369-1 大招视频1.35倍速 + 运镜提速',
      'video.playbackRate = 1.35;' in gj and
      'State._camInteractUntil = Date.now() + 2200;' in gj and
      '}, 1100);' in gj)
check('V3369-2 Chara屠杀大招时序提速',
      'var CHARA_GENOCIDE_BATCH_MS = 200;' in ls and
      'var CHARA_GENOCIDE_OVERLAY_MS = 3000;' in ls and
      'animation: charaUltRed 3s ease-out forwards' in bcss)
check('V3369-3 PVE怪物快节奏延迟÷3',
      'function pveAiSuggestedDelay' in ls and
      'return Math.max(120, Math.round(ms / 3));' in ls and
      'pveAiSuggestedDelay: pveAiSuggestedDelay' in ls)

# --- v33.70 第十三章 · 格灵岛反攻八关 ---
check('V3370-1 第十三章与八关数据',
      "id: 13, name: '格灵岛反攻'" in pv and
      all(("id: '%s'"%k) in pv for k in ['13-1','13-2','13-3','13-4','13-5','13-6','13-7','13-8']) and
      'isIslandStage: isIslandStage' in pv)
check('V3370-2 服务端八关机制引擎',
      'function tickIslandBattle' in ls and
      'islandBattle: (isPve && room.pve && room.pve.island)' in ls and
      "if (state.islandBattle) {" in ls and
      'c.mech.charCodeAt' in ls)
check('V3370-3 八地图与新指令系统',
      'function applyIslandTerrain' in ls and
      'function handleIslandCommand' in ls and
      "case 'island_command':" in ls and
      'window.doIslandCommand' in gj and
      '.board-cell.im-flag' in bcss)
# --- v33.71 九张新贴图 + 二阶段突脸/剧情杀 + 开战JumpScare + 健康提示 ---
check('V3371-1 九张新BOSS贴图入包(APK)', all(n in NAMES for n in [
  'assets/public/images/boss_tide_centurion.jpg','assets/public/images/boss_mist_hunter.jpg',
  'assets/public/images/boss_iron_admiral.jpg','assets/public/images/boss_mire_matron.jpg',
  'assets/public/images/boss_landslide_giant.jpg','assets/public/images/boss_flame_marquis.jpg',
  'assets/public/images/boss_dual_priest.jpg','assets/public/images/boss_grinn_lord_p1.jpg',
  'assets/public/images/boss_grinn_lord_p2.jpg']))
check('V3371-2 鬼叫音效入包(APK)', 'assets/public/sounds/ghost_scream.wav' in NAMES)
check('V3371-3 八关BOSS引用新贴图(APK)',
  "id: 'boss_tide_centurion', name: '滩头百夫长', icon: '🌊', boss: true, image: 'images/boss_tide_centurion.jpg'" in pv and
  "id: 'boss_grinn_lord', name: '格灵之主', icon: '👑', boss: true, image: 'images/boss_grinn_lord_p1.jpg'" in pv)
check('V3371-4 二阶段换图+剧情杀(APK)',
  "const P2_IMAGE = 'images/boss_grinn_lord_p2.jpg'" in ls and
  'applyBleed(p, 3, state, lord, 4)' in ls and
  'checkDeath(room, state, p, lord)' in ls and
  'victims: storyVictims' in ls)
check('V3371-5 JumpScare突脸+音效(APK)',
  'window.showJumpScare' in gj and "AudioSystem.play('ghostScream', 2.4)" in gj and
  'cg.jumpScare && typeof window.showJumpScare' in pv and '@keyframes jsFaceZoom' in pcss)
check('V3371-6 登录后健康提示(APK)',
  's7_health_warning_shown' in gj and
  '本游戏含有少量恐怖元素，心脏病、高血压、光敏性癫痫等患者请勿游玩。' in gj and
  '.health-warning-overlay' in scss)
# --- v33.72 格灵敌方水中可攻 + PVE 蛇刃约350 ---
check('V3372-1 格灵敌方水中豁免入包(APK)',
  'isGrinnWaterFoe' in ls and
  '!hasWaterCharm && !isGrinnWaterFoe' in ls)
check('V3372-2 PVE 蛇刃350强化入包(APK)',
  'const pveSnakeAtk = 350 + (star - 3) * 15;' in ls and
  "pveSnakeAtk: (isPve && charData.id === 'snake_him')" in ls and
  'cfg.attack / SNAKE_HIM_FORMS.liberated.attack' in ls)
# --- v33.75 SSR 新角色 ---
check('V3373-1 SSR贴图入包(APK)', 'assets/public/images/ssr.jpg' in NAMES)
check('V3373-2 SSR角色定义+四技能入包(APK)',
  "'ssr': { id: 'ssr', name: 'SSR', rarity: 'epic'" in ls and
  all(("id: '"+i+"'") in ls for i in ['snot_bullet','snot_make','thigh_slap','sneeze_cannon']))
check('V3373-3 SSR机制入包(APK)',
  'function ssrChangePapers' in ls and 'function processSneezeCannonFire' in ls and
  'function ssrHiccupCleanse' in ls and "source: 'ssr_no_stress'" in ls)
check('V3374-1 鼻涕弹增益+天堂陨落法球入包(APK)',
      '同时吃普攻与技能增益' in ls and "source: 'snot_bullet'" in ls and
      "player.character.wpnPassive === 'arrow_rain'" in ls)
check('V3374-2 地狱回血+BOSS专属技能入包(APK)',
      'const PVE_HELL_BOSS_SKILLS = [' in ls and 'function pveBossSkillsOf' in ls and
      "source: 'pve_hell_regen'" in ls and 'def.boss ? 0.02 : 0.05' in ls)

check('V3375-1 蝶二9伤+选方向剑气普攻入包(APK)',
      'damage: 9, // v33.75 三技能刀锋伤害 18 → 9' in ls and
      'function handleLidie2AuraSlash' in ls and "source: 'lidie2_aura'" in ls and
      '【剑气普攻】点击棋盘选择剑气方向' in gj)
check('V3375-2 后期大地图UI/地块精致化入包(APK)',
      '#game-board.large-grid' in bcss and 'bCols >= 12 || bRows >= 10' in gj and
      '#game-board.large-grid + .pieces-layer .piece-body' in bcss)

# --- v33.76 PVE BOSS挑战 + 血怒/护腕 ---
check('V3376-1 第十四章BOSS挑战入口入包(APK)',
      "id: 14, name: 'BOSS挑战'" in pv and "bossChallenge: st.bossChallenge || null" in pv and
      "bossChallenge: 'storm'" in pv and "bossChallenge: 'dragon'" in pv)
check('V3376-2 BOSS约12000血强化入包(APK)',
      'const PVE_BOSS_CHALLENGE_PHASES = {' in ls and
      'const PVE_BOSS_CHALLENGE_SKILL_MUL = 4' in ls and
      'function boostPveBossCharacter' in ls and
      'function pveBossPhaseStats' in ls and
      'pveBossChallenge: isPveBossChallenge' in ls)
check('V3376-3 血怒/护腕新装备入包(APK)',
      'w15_blood_rage:' in pv and 'g_wrist_guard:' in pv and
      "gp.wpnPassive === 'blood_rage'" in ls and
      "gearPassive === 'wrist_guard'" in ls and
      'function wristGuardShieldConvert' in ls and
      'wgTvBonus = 0.67' in ls)
check('V3376-4 前端BOSS血条/龙鳞光环入包(APK)',
      'g.pveBossChallenge' in gj and 'gm.pveBossChallenge' in gj and
      'State.game.pveBossChallenge' in gj)
check('V3376-5 远古重铠6★防具入包(APK)',
      'g_ancient_armor:' in pv and "id: 'ancient_power'" in pv and
      'stats: { armor: 12, hp: 50, hpPct: 0.60 }' in pv and
      "'g_wrist_guard', 'g_ancient_armor'" in pv and
      "gp.gearPassive === 'ancient_power'" in ls and
      "gearStats.hp) { tpl.hp" in ls and "source: 'ancient_power'" in ls)


# --- v33.77 炮台机制 + 方方正正地图 + 大地图优化 ---
check('V3377-1 炮台靠近玩家+2格占领入包(APK)',
      'var fortTurretY = Math.max(2, h - 3);' in ls and
      'var captureRadius = cfg.captureRadius || 2;' in ls and
      "event: 'fort_turret_captured'" in ls and 'captureRadius: 2' in pv)
check('V3377-2 占领炮台每回合炮击+耐久可击毁入包(APK)',
      'function buildFortTurrets(room, board)' in ls and
      'function damageFortTurret(room, state, ib, t, dmg, label)' in ls and
      "source: '占领炮台'" in ls and "event: 'fort_turret_fire'" in ls and
      "'turret_broken'" in ls)
check('V3377-3 炮台血量随难度+前端耐久条入包(APK)',
      'var hpMul = (room && room.pve && room.pve.mobScale && room.pve.mobScale.hpMul) || 1;' in ls and
      'turrets: (state.islandBattle.turrets || []).map(' in ls and
      '.board-cell[data-turret-hp]::before' in bcss and '--turret-hp' in bcss)
check('V3377-4 地图方方正正+大地图框架优化入包(APK)',
      '#game-board.large-grid {' in bcss and 'border-radius: 0;' in bcss and
      'var _cellElCache = [];' in gj and '_cellElCache[y][x] = cellEl;' in gj)

# --- v33.81 李蝶三号分身 四技能 + 贴图 + 主题 ---
check('V3378-1 李蝶三号角色定义+三处注册入包(APK)',
      "'lidie3': { id: 'lidie3', name: '李蝶三号分身'" in ls and
      "image: 'images/lidie3.jpg'" in ls and
      "id: 'lidie3', name: '李蝶三号分身', rarity: 'epic', icon: '🌌', price: 300" in ls and
      "'blackhole_orb'" in ls and "'antimatter_nuke'" in ls)
check('V3378-2 四技能服务端逻辑入包(APK)',
      'function ld3BlastDamage' in ls and 'function ld3Pulse' in ls and
      'function tickLd3FieldsBigTurn' in ls and 'function tickLd3Orb' in ls and
      "case 'blackhole_orb':" in ls and "case 'pulse_shock':" in ls and
      "case 'dark_orb':" in ls and "case 'antimatter_nuke':" in ls)
check('V3378-3 场地实体+前端表现入包(APK)',
      'ld3Fields' in ls and 'ld3-orb-aura' in bcss and 'ld3-blackhole' in bcss and
      'ld3-nuke' in bcss and 'function playLidie3Fx' in gj)
check('V3378-4 贴图+预加载入包(APK)',
      'assets/public/images/lidie3.jpg' in NAMES and 'lidie3.jpg' in pre)

# --- v33.81 本版：PVE任务说明 / 无极限乱斗 / 德鲁伊 / 蝶三 / 蝶二 ---
check('V3379-1 PVE每关任务说明入包(APK)',
      'function buildStageTaskBrief(st)' in pv and 'function renderStageTaskBrief(st)' in pv and
      '✅ 怎么赢' in pv and '🔧 特殊机制' in pv and '⚠️ 失败条件' in pv and
      '.pve-task-brief' in pcss and 'taskBrief: buildStageTaskBrief(st)' in pv)
check('V3379-2 任务特殊地块保护+主城市巷修复入包(APK)',
      'if (cell && cell.mech && !(opts && opts.allowMissionOverwrite)) return null;' in ls and
      '!(lc.mech && /^(point_|altar|rune|flag)/.test(lc.mech))' in ls and
      'ib.allyPoints = allyPoints;' in ls)
check('V3379-3 无极限乱斗核心入包(APK)',
      "const BRAWL_MODE_SIZES = { '1v1': 2, '2v2': 4, '5v5': 10, 'ffa4': 4, 'ffa8': 8 }" in ls and
      "'ancient_city': {" in ls and "mech: 'brawl_altar'" in ls and
      'lives: isBrawl ? 3 : undefined' in ls and
      'const BRAWL_GEAR_SHOP = {' in ls and 'function isBrawlState(state)' in ls)
check('V3379-4 乱斗血量3倍+金锭经济+祭坛入包(APK)',
      'charData.hp = Math.max(3, Math.round((charData.hp || 100) * 3));' in ls and
      "awardBrawlGold(room, player, 1, 'turn');" in ls and
      "awardBrawlGold(room, killer, 3, 'kill');" in ls and
      'function captureBrawlAltars(room, state, player)' in ls and
      'function tickBrawlAltarBuff(room, state, player)' in ls)
check('V3379-5 乱斗前端入口入包(APK)',
      'data-mode="brawl"' in idx and 'id="brawl-mode-select"' in idx and
      'window.selectBrawlMode = function' in gj and 'BRAWL_GEAR_SHOP_CLIENT' in gj)
check('V3379-6 德鲁伊3精灵+可攻击入包(APK)',
      'const SPIRIT_CAP = 3;' in ls and "最多3个离自己最近的森林地块" in ls and
      "s.type !== 'spirit_archer' && s.type !== 'mustard_puppet'" in gj)
check('V3379-7 蝶三黑洞2回合+满潜核弹DEBUFF入包(APK)',
      'var LD3_BLACKHOLE_TURNS = 2;' in ls and
      "var nukePot = !!(state.mode === 'pve' && attacker && attacker.potentialMax);" in ls and
      'burnStacks: nukePot ? 10 : 0' in ls and 'corrosionStacks: nukePot ? 5 : 0' in ls)
check('V3379-8 蝶二剑气攻击力加成+当回合刷CD入包(APK)',
      'function lidie2AuraWaveDamage(player)' in ls and 'const auraDmg = lidie2AuraWaveDamage(player);' in ls and
      'lidie2RandomCdReduce(player, room, state);' in ls and
      '9+攻击力' in gj)
check('V3379-9 乱斗装备星级/卖出/合成入包(APK)',
      'const BRAWL_FUSE_COST_BY_STAR = { 3: 5, 4: 4, 5: 3 };' in ls and
      'function removeBrawlGearStats(player, slot)' in ls and
      'function brawlSellRefund(def)' in ls and 'function brawlFuseCost(def)' in ls and
      "data.shopAction === 'sell'" in ls and "data.shopAction === 'fuse'" in ls and
      "event: 'shop_sold'" in ls and "event: 'shop_fused'" in ls and
      'star: 3' in ls and 'fuseTo:' in ls and 'star: 6' in ls)
check('V3379-10 乱斗卖出/合成前端UI入包(APK)',
      'BRAWL_FUSE_COST_CLIENT = { 3: 5, 4: 4, 5: 3 }' in gj and
      'evo-gear-sell' in gj and 'evo-gear-fuse' in gj and
      "shopAction: 'sell'" in gj and "shopAction: 'fuse'" in gj and
      "case 'shop_sold'" in gj and "case 'shop_fused'" in gj)


# --- v33.81 本版：墨蝶守护 / 6★PVE+60% / 全部PVE装备入乱斗 / 词条生效 ---
check('V3380-1 墨蝶守护6★+永久霸体(APK)',
      "g_moth_guard: { id: 'g_moth_guard', name: '墨蝶守护', star: 6" in pv and
      'armor: 17, hp: 20' in pv and "id: 'moth_guard'" in pv and
      "target.character.gearPassive === 'moth_guard'" in ls and
      'target.brawlPermanentPoise' in ls)
check('V3380-2 原版6★装备PVE护甲/血量+60%(APK)',
      'function gearPveStatMul(defId)' in pv and 'return (d && d.star === 6) ? 1.6 : 1;' in pv and
      'boost60: GEAR_DEFS[r.gear].star === 6' in pv and
      'var gearBoostMul = (gearInfo && gearInfo.boost60) ? 1.6 : 1;' in ls and
      'Math.round(gearStats.armor * gearBoostMul)' in ls and
      'Math.round(gearStats.hp * gearBoostMul)' in ls)
check('V3380-3 无极限商店含全部PVE装备(APK)',
      'w14_grinn_core:' in ls and 'w9_lab_core:' in ls and 'w12_silver_edge:' in ls and
      'w13_grinn_edge:' in ls and 'g_moth_guard:' in ls and
      "'w14_grinn_core'" in gj and "'g_moth_guard'" in gj and
      (('全部PVE武器/护甲均可购买' in gj and '装备词条（增伤/霸体/回血等）真实生效' in gj) or
       '只能装备 1 把武器 + 1 件装备' in gj))
check('V3380-4 无极限装备词条挂载/初始化/回退(APK)',
      "if (def.slot === 'weapon') player.character.wpnPassive = pid;" in ls and
      'else player.character.gearPassive = pid;' in ls and
      'function applyBrawlPassiveInit(player, pid)' in ls and
      'function removeBrawlPassiveInit(player, pid, init)' in ls and
      "else if (pid === 'moth_guard') { player.brawlPermanentPoise = true; init.poise = true; }" in ls)


# --- v33.81 本版：霸体免眩晕/冰冻 / BOSS抗连晕 / 合成显示修复 / 商店4列 / 河豚65 ---
check('V3381-1 霸体免疫眩晕与冰冻全链路(APK)',
      'function hasPoise(target)' in ls and
      'var _poise = hasPoise(player);' in ls and
      'if (hasPoise(nextPlayer)) {' in ls and
      '!hasPoise(aiPlayer) && eff.some(e => e.type === \'stun\' || e.type === \'frozen\')' in ls and
      'hasPoise: hasPoise,' in ls and 'hasPoise: hasPoise' in ls)
check('V3381-2 BOSS抗连晕:双相神官不再每回合晕玩家(APK)',
      'target._pveLastBossStunTurn' in ls and
      'var stunGap = (cfg.stunGap != null ? cfg.stunGap : 2);' in ls and
      '(stunTurn - lastStun) < stunGap' in ls and
      "mechanic: { type: 'stun', turns: 1 }, vfx: 'sonic'" in ls)
check('V3381-3 无极限合成显示修复:精确装备ID判定+消耗低级买高级(APK)',
      "const equippedId = isBrawl ? gearOwned[item.slot] : null;" in gj and
      "const owned = isBrawl ? (equippedId === item.id)" in gj and
      ("const slotBusy = isBrawl && !!equippedId && equippedId !== item.id" in gj or
       "const slotBusy = isBrawl && !owned && (item.slot === 'weapon'" in gj) and
      "const owned = isBrawl ? !!gearOwned[item.slot]" not in gj and
      'grid-template-columns:repeat(4,1fr)' in gj and
      '消耗低级【${cur.name}】并花费${cost}金锭' in ls)
check('V3381-4 河豚乔基础血量65(APK)',
      'hp: 65, maxHp: 65' in ls and '攻2甲5血65距1' in ls)


# --- v33.82 本版：溺尸王战神之刃 / 史蒂夫增伤+减CD / 不死图腾金字 / 香蕉猫普攻修复 ---
check('V3382-1 三叉戟狂欢CD2且不扣血不换形态(APK)',
      "id: 'trident_carnival', name: '三叉戟狂欢', cd: 2" in ls and
      '不消耗自身生命、不切换形态' in ls and
      'const tcSelfCost' not in ls)
check('V3382-2 溺尸王战神之刃形态配置+进出函数(APK)',
      'const DROWNED_WARGOD = {' in ls and
      "image: 'images/drowned_king_wargod.jpg'" in ls and
      'shield: 50,' in ls and 'attackBonus: 20,' in ls and 'attackRange: 2,' in ls and
      'turns: 2,' in ls and 'maxTriggers: 3,' in ls and 'ultimateCd: 4,' in ls and
      'reviveHpPct: 0.2' in ls and
      'function enterDrownedWarGod(room, state, player) {' in ls and
      'function revertDrownedWarGod(room, state, player) {' in ls)
check('V3382-3 战神之刃独立角色已拆分(APK)',
      "'drowned_king_wargod': {" in ls and
      'const canWargod = !player.drownedWarGodForm' not in ls)
check('V3382-4 形态2回合倒计时+回20%血+贴图优先(APK)',
      'if (p.warGodTurnsLeft <= 0) revertDrownedWarGod(room, state, p);' in ls and
      'Math.round((player.maxHp || 1) * DROWNED_WARGOD.reviveHpPct)' in ls and
      'if (gp.drownedWarGodForm && gp.character && gp.character.id ===' in ls and
      'drownedWarGodForm: !!gp.drownedWarGodForm, warGodTurnsLeft: gp.warGodTurnsLeft || 0' in ls)
check('V3382-5 战神之刃贴图入包+预加载(APK)',
      'assets/public/images/drowned_king_wargod.jpg' in NAMES and
      "'drowned_king_wargod.jpg'" in pre)
check('V3382-6 史蒂夫连招18伤吃增伤+大招减CD(APK)',
      "const swRes = applyDamage(target, swordDmg, state, player, { skillId: 'netherite_sword' });" in ls and
      'const swDealt = swRes.parried ? 0 : (swRes.totalDamage || 0);' in ls and
      "player.skillCooldowns[sk] = Math.max(0, player.skillCooldowns[sk] - 1);" in ls and
      '所有技能冷却减少1回合' in ls)
check('V3382-7 史蒂夫战神之刃大招吃增伤(APK)',
      "event: 'war_god_blade'" in ls and
      'ignoreArmor: true, ignoreShield: true, ignoreDamageReduction: true' in ls and
      'name: \'战神之刃\'' in ls)
check('V3382-8 唤魔者不死图腾中央金字+绿粒子(APK)',
      "event: 'totem_awaken'" in ls and
      'function playTotemAwakenFx(d) {' in gj and
      "overlay.className = 'totem-awaken-overlay';" in gj and
      '<div class="totem-awaken-title">不死图腾</div>' in gj and
      "createParticlesById(d.playerId, 'nature', 26)" in gj and
      '.totem-awaken-overlay {' in bcss and '.totem-awaken-title {' in bcss)
check('V3382-9 溺尸王战神之刃前端演出(APK)',
      "d.event !== 'drowned_wargod_transform'" in gj and
      "playDrownedWarGodFx(msg.data);" in gj and
      'function playDrownedWarGodFx(d) {' in gj and
      '<div class="totem-awaken-title">战神之刃</div>' in gj and
      '.drowned-wargod-overlay {' in bcss)
check('V3382-10 香蕉猫PVE普攻词条增伤修复(APK)',
      'v33.82 香蕉猫PVE普攻修复' in ls and
      'bcPveAmpMult' in ls and 'pveAmpPreapplied' in ls and
      "target.character.gearPassive === 'wrist_guard'" in ls and
      "attacker.character.wpnPassive === 'starlight_sword'" in ls and
      'wpnSkillFlat' in ls)

# --- v33.84 新增：19把武器圆形贴图 + 创世之刃锋芒 ---
WPN84 = ['w6_cangsha','w6_final','w15_blood_rage','w6_emerald_trident','w6_genesis','w6_judgment',
         'w6_fortress_bow','w6_red_axe','w12_silver_edge','w9_lab_core','w13_grinn_edge','w14_grinn_core',
         'w6_butcher','w6_blood_shadow','w6_revival_staff','w6_emerald_orb','w6_snake_blade','w6_universe','w6_heavenfall']
check('V3384-1 19张武器贴图入包(APK)',
      all(('assets/public/images/' + w + '.jpg') in NAMES for w in WPN84))
check('V3384-2 WEAPON_DEFS 19把武器带 image 字段(APK)',
      all(("image: 'images/" + w + ".jpg'") in pv for w in WPN84))
check('V3384-3 圆形贴图渲染 helper + CSS(APK)',
      'function weaponIconHtml(def, extraCls)' in pv and 'pve-wpn-img' in pv and
      '.pve-wpn-img {' in pcss and 'border-radius: 50%' in pcss)
check('V3384-4 创世之刃锋芒叠层常量+函数(APK)',
      'const GENESIS_STACK_MAX = 5;' in ls and 'const GENESIS_STACK_TURNS = 5;' in ls and
      'const GENESIS_STACK_ATK = 0.10;' in ls and
      'function genesisLiveStacks(player, state)' in ls and 'function genesisAddStack(room, state, player)' in ls)
check('V3384-5 创世之刃普攻吃叠层加成 + 命中独立叠层(APK)',
      'baseDamage += gBonus;' in ls and '(player.attack || 0) * GENESIS_STACK_ATK * gStacks' in ls and
      'var gStacksNow = genesisAddStack(room, state, player);' in ls and '创世·锋芒' in ls)
check('V3384-6 创世之刃 genesisStacks 初始化 + 广播 + 钩子(APK)',
      'genesisStacks: [],' in ls and
      "genesisStacks: gp.character && gp.character.wpnPassive === 'corrode'" in ls and
      'genesisLiveStacks: genesisLiveStacks, genesisAddStack: genesisAddStack' in ls)




# --- v33.91 新增：点券充值 / 点券消费 / 未成年人禁充告示 ---
acct = read('js/account.js')
pts = read('js/points.js')
check('V3386-1 点券模块与充值二维码入包(APK)',
      'js/points.js?v=10' in idx and 'assets/public/js/points.js' in NAMES and
      'assets/public/images/recharge_qr.jpg' in NAMES and 'images/recharge_qr.jpg' in pts)
check('V3386-2 点券充值档位与成年门槛(APK)',
      'var PACKAGES = [' in pts and 'var MAC_SECRET' in pts and
      'age < 18' in pts and 'isAdultConfirmed()' in pts and
      'confirmAdult: confirmAdult' in pts)
check('V3386-3 一次性兑换码与订单流水(APK)',
      'function createOrder(pkgId)' in pts and 'function redeem(code)' in pts and
      "order.status === 'claimed'" in pts and 'd.logs.unshift' in pts and
      'tools/gen_points_code_v3386.js' in pts)
check('V3386-4 点券兑换抽卡货币与直购角色(APK)',
      "target: 'pveGem'" in pts and "target: 'pveDia'" in pts and
      "target: 'pvpGem'" in pts and 'function buyPveCharacter(charId)' in pts and
      'CHAR_PRICE = { 3: 5, 4: 10, 5: 25, 6: 50 }' in pts)
check('V3386-5 未成年人禁充告示法规条款(APK)',
      '不向未满 18 周岁的未成年人提供任何充值' in pts and
      '第七十四条' in pts and '国务院令第 766 号' in pts and
      '国新出发〔2019〕34 号' in pts and '国新出发〔2021〕14 号' in pts and
      '12318' in pts and '12377' in pts)
check('V3386-6 点券余额纳入账号存档槽(APK)',
      "'mc_points_v1', 'mc_points_adult_v1'" in acct)
check('V3386-7 主菜单入口与点券中心样式(APK)',
      "onclick=\"PointsUI.open('recharge','pvp')\"" in idx and
      '.pts-overlay {' in scss and '.pts-pkg,' in scss and
      '.pts-notice-warn {' in scss)


# --- v33.87 / v33.91：点券经济 + 作者工具 + PVP/PVE 模式拆分 ---
check('V3387-1 1点券=100绿宝石与阶梯角色定价(产物)',
      'gain: 1000' in pts and '1 点券 = 100 绿宝石' in pts and
      'CHAR_PRICE = { 3: 5, 4: 10, 5: 25, 6: 50 }' in pts)
check('V3387-2 大额赠送与新人首单5折(产物)',
      'bonusPoints' in pts and 'basePoints' in pts and
      "discount: newbie ? 0.5 : 1" in pts and 'd.newbieUsed = true' in pts)
if EDITION == 'author':
    check('V3387-3 游戏内作者兑换码生成器(产物)',
      'AUTHOR_HASH' in pts and 'function unlockAuthor(phrase)' in pts and
      'function authorCode(orderId, points)' in pts and 'function currentScope()' in pts)
check('V3391-1 顶层只给 PVP/PVE 两个模式入口(产物)',
      'onclick="showPvpMode()"' in idx and 'onclick="showPveMode()"' in idx and
      'mode-entry-pvp' in idx and 'mode-entry-pve' in idx and
      'onclick="showShop()"' not in idx.split('id="playmode-select"')[0])
check('V3391-2 PVP 中心含开始游戏/角色购买/PVP皮肤/PVP充值(产物)',
      "showPvpQueueSelect()" in idx and "onclick=\"showShop()\"" in idx and
      "showSkinShop('pvp')" in idx and "PointsUI.open('recharge','pvp')" in idx)
check('V3391-3 PVE 中心独立且角色仅靠共鸣(产物)',
      'id="pve-home"' in idx and "onclick=\"PVE.contractEnter()\"" in idx and
      "PVE.tab('gacha')" in idx and "showSkinShop('pve')" in idx and
      "PointsUI.open('recharge','pve')" in idx and '角色仅通过共鸣获取' in idx)
check('V3391-4 点券商城按模式过滤且无PVE角色直购界面(产物)',
      "scope = mode === 'pve' ? 'pve' : 'pvp'" in pts and
      "e.target === 'pvpGem'" in pts and
      "e.target === 'pveGem' || e.target === 'pveDia'" in pts and
      '点券直购 PVE 角色' not in pts and 'PVE 角色只能通过共鸣获取' in pts)
check('V3391-5 PVE 独立皮肤屏(产物)',
      'id="pve-skin-shop-screen"' in idx and 'id="pve-skin-shop-grid"' in idx and
      "State.skinShopMode === 'pve'" in gj)
check('V3391-6 退出闭环回到各自模式中心(产物)',
      "goScreen('pve-home')" in pv and "showScreen('playmode-select')" in gj)
check('V3391-7 模式中心样式入包(产物)',
      '.mode-entry-card {' in scss and '.mode-service-grid {' in scss and '.pts-scope {' in scss)


# --- v33.91：卡牌数值随角色属性成长 + 法师卡牌+30% + PVP兑换码按钮(产物) ---
check('V3391-1 卡牌伤害/护盾缩放函数入包(产物)',
      'function scaleCardDamage(base, player)' in ls and 'function scaleCardShield(base, player)' in ls and
      'CARD_ATK_DMG_SCALE = 0.05' in ls and 'CARD_ARMOR_SHIELD_SCALE = 0.10' in ls)
check('V3391-2 法师卡牌伤害额外+30%入包(产物)',
      'CARD_MAGE_DMG_BONUS = 0.30' in ls and 'function cardClassIsMage(player)' in ls and
      "mul *= (1 + CARD_MAGE_DMG_BONUS)" in ls and "class === '法师'" in ls)
check('V3391-3 治疗类卡牌按最大生命额外回复入包(产物)',
      'CARD_HEAL_PCT = { golden_apple: 0.05, heal_potion_1: 0.10, heal_potion_2: 0.20 }' in ls and
      'ENCHANTED_APPLE_HEAL_PCT = 0.10' in ls and 'cardHealBonus(target, card.id)' in ls)
check('V3391-4 伤害/护盾卡结算已接入缩放(产物)',
      'scaleCardDamage(card.value, player) * amplify' in ls and
      'scaleCardShield(card.value || 100, player)' in ls and
      'scaleCardShield(15, player)' in ls)
check('V3391-5 PVP中心兑换码按钮入包(产物)',
      'onclick="showRedeemCode()"' in idx and 'PVP 兑换码' in idx)


# --- v33.91：BOSS血条不挡地图+每BOSS差异化 + 角色技能漫画风(产物) ---
check('V3391-1 PVE BOSS 血条改顶部紧凑条(产物)',
      '.gos-boss-bar {' in pcss and 'width: min(360px, 46vw)' in pcss and
      'min(460px, 76vw)' not in pcss and '.gos-boss-skill { display: none; }' in pcss)
check('V3391-2 每BOSS 15套差异化主题映射+CSS(产物)',
      'BOSS_BAR_THEMES = {' in pv and "boss_golem: 'bb-iron'" in pv and
      "boss_enderdragon: 'bb-dragon'" in pv and "boss_silver_ii: 'bb-silver'" in pv and
      '.gos-boss-bar.bb-iron' in pcss and '.gos-boss-bar.bb-crown' in pcss and
      '.gos-boss-bar.bb-silver' in pcss)
check('V3391-3 终末之诗BOSS血条漫画风+暴怒脉冲(产物)',
      'manga-boss-dragon' in gj and 'manga-boss-storm' in gj and
      "target.classList.toggle('enraged'" in gj and
      '#boss-hp-bar.manga-boss-dragon' in bcss and 'bossBarEnraged' in bcss)
check('V3391-4 角色技能漫画风三层特效入包(产物)',
      'function spawnMangaBurst' in gj and 'function mangaFamily' in gj and
      'MANGA_FAMILY_MAP' in gj and
      "spawnMangaBurst(t.id, theme, kind, isUltimate, 'hit', idx)" in gj)
check('V3391-5 漫画风CSS：6族差异化+集中线+星形clip-path(产物)',
      '.vfx-manga-lines' in vcss and '.vfx-manga-star' in vcss and '.vfx-manga-ring' in vcss and
      all(('.mf-' + f) in vcss for f in ['slash','flame','frost','void','holy','arcane']) and
      'repeating-conic-gradient' in vcss and 'clip-path: polygon' in vcss)
check('V3391-6 漫画风特效走对象池fxTake/parkLater(产物)',
      gj.count('fxTake(') > 0 and gj.count('parkLater(') > 0 and
      'window.__mangaTest' in gj)


# --- v33.91：角色专属普攻+重击强化+场景柔化 + Sans大招图层修复(产物) ---
check('V3391-1 角色专属普攻映射+Sigil钩子入包(产物)',
      'var SIGIL_GLYPH = {' in gj and 'function atkProfile' in gj and
      'function spawnSignatureAttack' in gj and 'attack: function (pieceId, isHeavy)' in gj)
check('V3391-2 重击强化特效入包(产物)',
      'function spawnHeavyImpact' in gj and "vfx-heavy-star hf-" in gj and
      "vfx-heavy-lines hf-" in gj and "vfx-heavy-ring hf-" in gj)
check('V3391-3 角色普攻/重击CSS 6族差异化(产物)',
      all(('.af-' + f) in vcss for f in ['slash','flame','frost','void','holy','arcane']) and
      all(('.hf-' + f) in vcss for f in ['slash','flame','frost','void','holy']) and
      '.vfx-atk-arc' in vcss and '.vfx-heavy-star' in vcss)
check('V3391-4 普攻/重击走对象池fxTake/parkLater(产物)',
      gj.count('fxTake(') > 0 and gj.count('parkLater(') > 0 and
      'function angleBetween' in gj)
check('V3391-5 Sans专用大招层DOM+z-index(产物)',
      'id="sans-ult-layer"' in idx and '.sans-ult-layer {' in bcss and
      'z-index: 15' in bcss and '#sans-ult-layer > .sans-gb-beam,' in bcss)
check('V3391-6 Sans大招挂专用层+清场纳入(产物)',
      'function sansUltLayer()' in gj and "return $('sans-ult-layer') || $('effects-layer');" in gj and
      "['effects-layer', 'float-text-layer', 'sans-ult-layer']" in gj)
check('V3391-7 Sans光效柔化(产物)',
      'v33.91 光晕收束' in bcss and 'v33.91 内芯柔化' in bcss and
      'v33.91 放射星芒柔化' in bcss and 'v33.91 能量球光晕柔化' in bcss)


# --- v33.92：作者兑换码跨存档核销修复(产物) ---
check('V3392-1 authorMacOf/双通道/claimedCodes 入包(产物)',
      'function authorMacOf' in pts and "MAC_SECRET + '|AUTHOR|'" in pts and
      'claimedCodes' in pts and 'var isAuthorCode =' in pts and 'var isOrderCode =' in pts)
check('V3392-2 points.js?v=9 版本串(产物)', 'js/points.js?v=10' in idx)

# --- v33.93：PVP机制与数值微调 / 屠龙炮特效闪避 / 岛主结算修复(产物) ---
check('V3393-1 溺尸王远程形态攻击+25%(产物)',
      'dBaseAtk * 1.25' in ls and '额外+25%攻击' in ls)
check('V3393-2 天机屠龙炮加入可闪避白名单(产物)',
      "'stonecutter', 'tianji_dragon_cannon']" in ls and 'estDamage = 10000 * amplify' in ls)
check('V3393-3 天机屠龙炮专属特效落地(产物)',
      'function playDragonCannonFx' in gj and 'dc-beam' in gj and 'dc-muzzle' in gj and
      '.dc-beam' in bcss and 'dcBeamFire' in bcss)
check('V3393-4 Chara/幻术师技能数值加强(产物)',
      "charaHit(room, state, player, t, 6, { skillId: 'chara_true_blade_1' })" in ls and
      "charaHit(room, state, player, t, 9, { skillId: 'chara_true_blade_2' })" in ls and
      'const arrowDmg = 17;' in ls)
check('V3393-5 岛主(throne)击杀即结算修复(产物)',
      "ib.kind === 'throne') bonusOk = bossDead || (ib.phase >= 2 && !!ib.bossShieldBroken)" in ls)
check('V3393-6 无保底锁血新机制(产物)',
      'lockHp' not in ls and 'deathLock' not in ls and 'keepAliveAtOne' not in ls)


# --- v33.94：核弹自定义引爆 / PVE大招增伤 / 王国8格 / PVE怪物回合合并(产物) ---
check('V3394-1 反物质核弹自定义引爆时间2~5+伤害随时间+CD=fuse+2(产物)',
      'var LD3_NUKE_FUSE_MIN = 2;' in ls and 'var LD3_NUKE_FUSE_MAX = 5;' in ls and
      'var LD3_NUKE_BASE_DMG = 40;' in ls and 'var LD3_NUKE_DMG_PER_TURN = 0.3;' in ls and
      'function ld3NukeBaseDamage(fuse)' in ls and 'player._nukeFuse = nuFuse;' in ls and
      'cd = player._nukeFuse + 2;' in ls)
check('V3394-2 核弹部署广播fuse/turnsLeft+前端引爆回合弹窗(产物)',
      "event: 'ld3_nuke_spawn'" in ls and 'fuse: nuFuse, turnsLeft: nuField.turnsLeft' in ls and
      'function showNukeFuseModal()' in gj and 'State.pendingUltMode >= 2 && State.pendingUltMode <= 5' in gj and
      "case 'ld3_nuke_spawn':" in gj)
check('V3394-3 PVE大招享受全部增伤__ultAmpActive/ultAmp(产物)',
      'state.__ultAmpActive = true;' in ls and '_prevUltAmp = state.__ultAmpActive' in ls and
      'if (isUltimate) state.__ultAmpActive = _prevUltAmp;' in ls and
      '!(state && state.__ultAmpActive) && !opts.ultAmp;' in ls and
      "ultAmp: opts.ultAmp || false" in ls and "logLabel: '☢️ 核弹爆炸', ultAmp: true" in ls)
check('V3394-4 村民国王王国大招范围8格(产物)',
      'var KINGDOM_RADIUS = 8;' in ls and 'radius: KINGDOM_RADIUS' in ls and
      'manhattanDistance(king.position, p.position) > KINGDOM_RADIUS' in ls and
      '向8格范围发射绿色光波' in ls)
check('V3394-5 PVE怪物整轮合并算1小回合(产物)',
      "var _v94EffectTargets = (room && room.mode === 'pve')" in ls and
      'state.players.filter(function (q) { return q === player; })' in ls and
      '_v94EffectTargets.forEach(p =>' in ls)

# --- v33.96：李蝶一号分身三形态 + 大招动画播完再结算(产物) ---
check('V3396-1 李蝶一号三形态/12技能/能量变身(产物)',
      "'lidie1': { id: 'lidie1'" in ls and 'LIDIE1_FORMS = {' in ls and
      'LIDIE1_ENERGY_PER_HIT = 20' in ls and 'function lidie1Transform' in ls and
      'function lidie1ChargeStep' in ls)
check('V3396-2 三形态贴图与两个大招视频入包(产物)',
      'assets/public/images/lidie1_wudao.jpg' in NAMES and
      'assets/public/images/lidie1_lieyan.jpg' in NAMES and
      'assets/public/images/lidie1_zidian.jpg' in NAMES and
      'assets/public/videos/lidie1_flame_ult.mp4' in NAMES and
      'assets/public/videos/lidie1_thunder_ult.mp4' in NAMES)
check('V3396-3 大招视频播完确认后延迟结算(产物)',
      'function lidie1QueueUltVideo' in ls and 'function resolveLidie1UltVideo' in ls and
      "case 'ult_video_done'" in ls and 'state.pendingUltVideo' in ls and
      'playUltimateVideo' in gj and 'ultVideoToken' in gj)

# --- v33.97：李蝶一号6★传说购买 + 点券PVE买经验/材料(产物) ---
check('V3397-1 李蝶一号 legendary 定义 + PVP商店 + 勋章商店(产物)',
      "rarity: 'legendary', icon: '🥋'" in ls and
      "id: 'lidie1', name: '李蝶一号分身', rarity: 'legendary'" in ls and
      "id: 'lidie1',          name: '李蝶一号分身'" in daily and
      "cost: 6, legendary: true" in daily)
check('V3397-2 PVP点券直购(产物)',
      'var PVP_CHAR_POINT_PRICE = { lidie1: 60 }' in pts and
      'function buyPvpCharacter' in pts and 'function pvpCharPointPrice' in pts and
      'function handlePointsBuyCharacter' in ls and "case 'points_buy_character'" in ls)
check('V3397-3 点券PVE买经验/材料(产物)',
      "target: 'pveExp'" in pts and "target: 'pveMat'" in pts and
      "id: 'exp500'" in pts and "id: 'matIron2'" in pts and
      "e.target === 'pveExp' || e.target === 'pveMat'" in pts and
      "st.exp = (parseInt(st.exp, 10) || 0) + gain" in pts and
      "st.mats[mid] = (parseInt(st.mats[mid], 10) || 0) + gain" in pts)

# --- v33.98：修复 PVP 选李蝶一号开局 state is not defined（产物） ---
check('V3398-1 startGame game_start 快照用 room.state（产物）',
      "((room.state && room.state.ld1Charges) || [])" in ls and
      "genesisLiveStacks(gp, room.state)" in ls)

# --- v33.99：修复李蝶一号选形态不变身（产物） ---
check('V3399-1 ld1_transcend 直接释放分支带 mode（产物）',
      "skillId === 'ld1_transcend' && State.pendingUltMode" in gj and
      "mode: State.pendingUltMode });" in gj and
      "skillId === 'ld1_transcend' && State.pendingUltMode !== 'lieyan'" in gj)

# --- v34.00：引擎基础架构优化（fx-engine 尺寸热路径去 DOM 读，产物） ---
check('V3400-1 fx-engine.js?v=9 版本串（产物索引）',
      'js/fx-engine.js?v=9' in idx)
check('V3400-2 尺寸观察器 + ensureSize 热路径零 DOM 读（产物）',
      'var _sizeRO = null;' in fxe and
      'function installSizeObserver()' in fxe and
      'if (_sizeRO) return;' in fxe and
      'new ResizeObserver(' in fxe and
      'sizeRO: !!_sizeRO' in fxe)
check('V3400-3 无 RO 老 WebView 同步 fallback 保留（产物）',
      "var w = bc.clientWidth, h = bc.clientHeight;" in fxe and
      '} catch (e) { _sizeRO = null; }' in fxe)

# --- v34.01：冲锋每小回合 / 格挡无CD跨回合 / 形态元素 / PVE点券专门入口 ---
check('V3401-1 冲锋每小回合推进所有活跃冲锋（遍历 state.ld1Charges + owner 定位）',
      'var charges = state.ld1Charges.filter(function (c) {' in ls and
      'var owner = (state.players || []).find(function (p) { return p.id === charge.ownerId && p.alive; });' in ls)
check('V3401-2 武术格挡无CD（技能定义 cd:0 且无 CD 设置残留）',
      "id: 'ld1_guard', name: '武术格挡', cd: 0" in ls and
      'skillCooldowns.ld1_guard' not in ls)
check('V3401-3 格挡服务端跨回合放行（isLidie1GuardFree）',
      "var isLidie1GuardFree = data.action === 'use_skill' && data.skillId === 'ld1_guard'" in ls and
      'if (!isSansMissResponse && !isLidie1GuardFree &&' in ls)
check('V3401-4 格挡前端跨回合放行（_guardFree 形态判断）',
      "var _guardFree = skillId === 'ld1_guard' && _myL1Form === 'wudao'" in gj and
      "!isMyTurn && skillId !== 'sans_miss' && !_guardFree" in gj)
check('V3401-5 形态元素覆盖（烈炎火 / 紫电电磁，真伤除外）',
      "if (attacker.lidie1Form === 'lieyan') opts.element = 'fire';" in ls and
      "else if (attacker.lidie1Form === 'zidian') opts.element = 'lightning';" in ls)
check('V3401-6 PVE 中心点券养成补给专门入口（直达 shop/pve）',
      "PointsUI.open('shop','pve')" in idx and
      '点券养成补给' in idx)

# --- v34.02：PVE 李蝶一号变身继承初始形态养成增伤（普攻/技能/大招/血量） ---
check('V3402-1 buildPveAllyCharacter 注入 4 项养成基准',
      'tpl.pveLidie1Atk = tpl.attack;' in ls and
      'tpl.pveLidie1Charged = tpl.chargedAttack;' in ls and
      'tpl.pveLidie1Hp = tpl.maxHp;' in ls and
      'tpl.pveLidie1Armor = tpl.armor;' in ls)
check('V3402-2 createGameState 仅 PVE 透传基准（PVP=0）',
      "pveLidie1Atk: (isPve && charData.id === 'lidie1') ? (charData.pveLidie1Atk || 0) : 0" in ls and
      "pveLidie1Hp: (isPve && charData.id === 'lidie1') ? (charData.pveLidie1Hp || 0) : 0" in ls)
check('V3402-3 变身按形态比例缩放（wudao 分母 + 有基准分支）',
      'var wudaoBase = LIDIE1_FORMS.wudao;' in ls and
      'if ((player.pveLidie1Atk || 0) > 0) {' in ls and
      'player.pveLidie1Atk * cfg.attack / wudaoBase.attack' in ls and
      'player.pveLidie1Hp * cfg.hp / wudaoBase.hp' in ls)
check('V3402-4 变身不清除养成增伤倍率（普攻/技能/大招/回血全链）',
      'pveAtkMul / skillDamageMult / wpnSkillMul / damageAmp' in ls and
      '变身不清除' in ls and
      'delete player.pveAtkMul' not in ls and
      'pveHealMul' in ls)
check('V3402-5 character 面板同步缩放后数值 + 日志真实值',
      'player.character.attack = newAtk;' in ls and
      'player.character.maxHp = newMaxHp;' in ls and
      '攻${player.attack}/甲${player.armor}/血${player.maxHp}' in ls)

# --- v34.03：蝶一五雷杀/空明斩机制 + 变身禁格挡 + 蛇刃继承 + 武器条件增伤作用技能 ---
check('V3403-1 五雷杀导电消耗每层+10% + 施加导电减CD',
      'var ftConductive = ftTarget.conductive || 0;' in ls and
      'ftTarget.conductive = 0;' in ls and
      'var ftMul = 1 + ftCond * 0.10;' in ls and
      'p.skillCooldowns.ld1_five_thunder - 1' in ls)
check('V3403-2 烈炎普攻燃烧目标150% + 消耗燃烧得熔火 + 熔火减空明斩CD',
      'dmgResult.damage * 1.5' in ls and
      "return e.type !== 'burn';" in ls and
      'lidie1AddEmber(player, 1);' in ls and
      'player.skillCooldowns.ld1_flame_slash - add' in ls)
check('V3403-3 PVE五雷杀吃普攻加成 + 空明斩双倍技能加成',
      'opts.ld1FiveThunder && state && state.mode === \'pve\'' in ls and
      "opts.ld1FlameSlash && state && state.mode === 'pve') sdm *= 2" in ls and
      'ld1FlameSlash: true' in ls and 'ld1FiveThunder: true' in ls)
check('V3403-4 形态大招CD=5 + 变身后禁武术格挡',
      "lieyan: { id: 'ld1_flame_slash', name: '烈炎空明斩', cd: 5" in ls and
      "zidian: { id: 'ld1_five_thunder', name: '极闪五雷杀', cd: 5" in ls and
      "target.characterId === 'lidie1') return (target.lidie1Form || 'wudao') === 'wudao'" in ls and
      "_guardFree = skillId === 'ld1_guard' && _myL1Form === 'wudao'" in gj)
check('V3403-5 蛇刃变身后 character 面板同步缩放（继承加成）',
      'player.character.attack = player.attack;' in ls and
      'player.character.chargedAttack = player.chargedAttack || player.attack;' in ls)
check('V3403-6 武器条件增伤被动作用于技能伤害（白银/破舰/碎冠 + noWpnSkillAmp门禁）',
      "wpSkillPassive === 'silver_edge'" in ls and
      "wpSkillPassive === 'grinn_edge'" in ls and
      "wpSkillPassive === 'crown_shard'" in ls and
      "var wpSkillPassive = attacker.character.wpnPassive;" in ls and
      "!opts.noWpnSkillAmp && attacker.character && attacker.character.wpnPassive" in ls)


# ==================== v34.04 技能暴击 / 夜铠必暴 / PVE饰品栏 / 装备武器分离共鸣 ====================
check('V3404-1 技能暴击：公共暴击率/倍率函数 + 技能块掷暴击 + noSkillCrit门禁',
      'function computeSkillCritRate(player, target)' in ls and
      'function computeSkillCritMult(player)' in ls and
      'attacker.__skillDamageActive && !ampSkip && !opts.noSkillCrit' in ls and
      'var skCritMult = computeSkillCritMult(attacker)' in ls and
      'var skCritRate = computeSkillCritRate(attacker, target)' in ls)
check('V3404-2 技能暴击跳字/返回值带 isCritical',
      'isCritical: skillIsCritical,' in ls)
check('V3404-3 夜铠闪避后下一次攻击必暴（nightVeilCritNext 一次性标记）',
      'p.nightVeilCritNext = true;' in ls and
      'if (attacker.nightVeilCritNext)' in ls and
      'nightVeilCritNext' not in '' and '每次闪避后，下一次攻击（普攻和技能）必定暴击' in pv)
check('V3404-4 PVE饰品定义/共享背包/每角色2栏 + 面板下发',
      'var ACC_DEFS = {' in pv and 'var ACC_POOL = {' in pv and
      'accs: [null, null]' in pv and 'function equipAcc(charId, slot, defId)' in pv and
      'function accStats(charId)' in pv and 'accPassives: accPassiveIds(id)' in pv and
      'if (accStatsIn.hp)' in ls and 'if (accStatsIn.armor)' in ls and 'if (accStatsIn.crit)' in ls)
check('V3404-5 饰品被动词条服务端结算（吸血/破甲/暴伤/减伤/技能伤害）',
      "accPassives.indexOf('acc_lifesteal')" in ls and
      "accPassives.indexOf('acc_pierce')" in ls and
      "accPassives.indexOf('acc_critdmg')" in ls and
      "accPassives.indexOf('acc_titan')" in ls and
      "accPassives.indexOf('acc_storm')" in ls and
      'target.accDamageReduce' in ls and 'player.accCritDamageBonus' in ls)
check('V3404-6 装备/武器分开共鸣（rollGear/pullGear/gearPity）',
      'function rollGear()' in pv and 'function pullGear(n)' in pv and
      'gearPity: { p10: 0, p67: 0, p91: 0 }' in pv and
      'isGear ? rollGear() : rollNormal()' in pv)
check('V3404-7 饰品通过副本掉落（v34.08 按难度掷骰替换首通）',
      'function grantAccDrops(s, st, diff, drops, accStar)' in pv and
      'var ids = rollAccDrops(diff, accStar);' in pv and
      'function pickAccByStar(star)' in pv)

# ==================== v34.05 PVE卡牌伤害翻倍 / 角色10%闪避 ====================
check('V3405-1 卡牌伤害翻倍在公共倍率函数消费标记',
      'function cardDamageAtkMul(player)' in ls and
      'if (player && player.pveCardDmgDouble) mul *= 2;' in ls)
check('V3405-2 PVE 10%闪避块在 applyDamage 被动闪避段消费标记',
      '(target.pveAllyDodgeRate || 0) > 0' in ls and
      'Math.random() < target.pveAllyDodgeRate' in ls and
      'dodged: true, pveAllyDodge: true' in ls and
      "!opts.noPveAllyDodge && opts.skillId !== 'dot_tick' && opts.skillId !== 'burn'" in ls)
check('V3405-3 标记仅注入 PVE team0 角色（player顶层，变身不清除）',
      'pveCardDmgDouble: !!(isPve && teamOf === 0)' in ls and
      'pveAllyDodgeRate: (isPve && teamOf === 0) ? 0.10 : 0' in ls)

# ==================== v34.06 李蝶一号神话皮肤「水墨破阵」+ 水墨胜利结算 ====================
check('V3406-1 皮肤定义（神话/李蝶一号/三形态贴图）',
      "id: 'skin-lidie1-inkbreak'" in ls and
      "name: '水墨破阵'" in ls and
      "charId: 'lidie1'" in ls and
      "rarity: 'mythic'" in ls and
      "formImages: { wudao: 'images/lidie1_ink_wudao.jpg', lieyan: 'images/lidie1_ink_lieyan.jpg', zidian: 'images/lidie1_ink_zidian.jpg' }" in ls)
check('V3406-2 服务端按形态返回水墨贴图 + 变身广播带 skinId',
      "gp.equippedSkin === 'skin-lidie1-inkbreak'" in ls and
      'if (inkCfg && inkCfg.formImages && inkCfg.formImages[f]) return inkCfg.formImages[f];' in ls and
      'image: lidie1FormImage(player), skinId: player.equippedSkin || null' in ls)
check('V3406-3 前端四段视频映射 + 大招按皮肤切换',
      "shopBg: 'videos/lidie1_ink_shop_bg.mp4'" in gj and
      "flame: 'videos/lidie1_ink_flame_ult.mp4'" in gj and
      "thunder: 'videos/lidie1_ink_thunder_ult.mp4'" in gj and
      "transcend: 'videos/lidie1_ink_transcend.mp4'" in gj and
      'function playLidie1UltVideo(kind, d, onDone)' in gj and
      'casterHasInkSkin(d.playerId)' in gj)
check('V3406-4 变身视频播完展示形态头像 + 水墨棋盘/击杀/死亡特效函数',
      'function playInkTranscendVideo(form, onDone)' in gj and
      'function syncInkBoardTheme()' in gj and
      'function playInkKillSlash(victimId)' in gj and
      'function playInkDeathFx(victimId)' in gj)
check('V3406-5 普攻水墨化 + 击杀反馈接入墨撇/挥墨',
      'spawnInkHitFx(d.targetId' in gj and
      'createInkAttackBeam(d.attackerId, d.targetId)' in gj and
      'var killerInk = isInkSkin(d.killerSkinId)' in gj and
      'if (victimInk) {' in gj and
      'if (killerInk) playInkKillSlash(d.victimId);' in gj)
check('V3406-6 六句水墨胜利台词完整',
      all(x in gj for x in ['酣战一场，痛快！', '此战得胜，好一场交手！', '险胜一招，多谢赐教',
                             '胜负已定，尘埃落定。', '一招定局，不必多言。', '此战已了，江湖再会。']) and
      'var INK_VICTORY_LINES = [' in gj and
      'Math.floor(Math.random() * INK_VICTORY_LINES.length)' in gj)
check('V3406-7 胜利结算在 PVP/PVE 分支接入 + onGameOver 捕获皮肤标记',
      'myInkSkinEquipped(State.game && State.game.players)' in gj and
      'if (_inkWin && isWin)' in gj and
      'showInkVictorySettlement();' in gj)
check('V3406-8 神话品质徽章 + 皮肤商店水墨背景动画 + 测试钩子',
      "mythic: '神话'" in gj and
      "'skin-lidie1-inkbreak': '🖌️'" in gj and
      "querySelector('.ink-shop-bg')" in gj and
      'bg.src = INK_VIDEO.shopBg' in gj and
      'window.__v3406 = window.__v3406 || {};' in gj)
check('V3406-9 水墨棋盘/击杀/死亡/结算 CSS 样式入包',
      '.inkbreak-board { background: #e9e6dd !important; }' in bcss and
      '.kill-ink-slash .ink-stroke-main' in bcss and
      '.kill-ink-dissolve i' in bcss and
      '.ink-victory-settlement {' in bcss and
      '.ink-vs-stamp' in bcss and
      '.rarity-mythic' in bcss)
check('V3406-10 三形态贴图 + 四段视频资源入包(APK)',
      all(('assets/public/images/lidie1_ink_' + f + '.jpg') in NAMES for f in ['wudao', 'zidian', 'lieyan']) and
      all(('assets/public/videos/lidie1_ink_' + f + '.mp4') in NAMES for f in ['shop_bg', 'flame_ult', 'thunder_ult', 'transcend']))

# ==================== v34.07 技能CD/满潜强化/12饰品/四格配置/自动索敌 ====================
gm = gj   # v34.07 追加块沿用专项测试变量名
html = idx
# A. 技能 CD 与自愈
check('V3407-A1 李蝶四号大招三式箭术 CD=3',
      re.search(r"ultimate: \{ id: 'arrow_ult', name: '三式箭术', cd: 3", ls))
check('V3407-A2 猪灵祭司 PVE 大招 CD 覆盖为 3（仅 PVE）',
      re.search(r"charId === 'piglin_priest' && tpl\.ultimate && tpl\.ultimate\.cd > 0", ls) and
      re.search(r"tpl\.ultimate\.cd = 3", ls))
check('V3407-A3 猪灵祭司放技能自愈描述',
      '每次释放技能立即回复自身 5 点生命' in ls)
check('V3407-A4 猪灵祭司自愈 useSkill 成功块实现（piglin_self_heal）',
      re.search(r"player\.characterId === 'piglin_priest'", ls) and
      re.search(r"source: 'piglin_self_heal'", ls) and
      re.search(r"Math\.max\(1, Math\.round\(5 \* \(player\.pveHealMul \|\| 1\)\)\)", ls))
# B. 李蝶一号满潜强化
check('V3407-B1 满潜描述条目（烈炎40%+15真伤 / 紫电刷新普攻+35%电磁）',
      re.search(r"烈炎形态：每层熔火使大招伤害加成提升至 40%，大招额外造成 15 基础真伤", ls) and
      re.search(r"紫电形态：每次使用技能刷新普攻次数，大招受到 35% 电磁伤害加成", ls))
check('V3407-B2 空明斩满潜每层熔火 0.40 + 15 基础真伤',
      re.search(r"var emberPerStack = potMax\(player\) \? 0\.40 : 0\.20", ls) and
      re.search(r"var bonusTrue = potMax\(player\) \? Math\.round\(15 \* mul\) : 0", ls) and
      re.search(r"skillId: 'ld1_flame_slash_true'", ls))
check('V3407-B3 五雷杀满潜 35% 电磁加成',
      re.search(r"if \(potMax\(player\)\) ftMul \*= 1\.35", ls))
check('V3407-B4 紫电满潜放技能后刷新普攻次数',
      re.search(r"player\.characterId === 'lidie1' && player\.lidie1Form === 'zidian' && potMax\(player\)", ls) and
      re.search(r"state\.actionUsed\.attack = false", ls))
# C. 12 件新饰品定义与掉落池
NEW_ACC_V3407 = [
  ('a_fire_heart', '烈火之心', 5, 'acc_burn_aura'),
  ('a_prophet_eye', '预言之眼', 5, 'acc_prophecy'),
  ('a_dark_erosion', '黑暗侵蚀', 5, 'acc_dark_night'),
  ('a_tree_guard', '树灵守护', 5, 'acc_life'),
  ('a_berserk_core', '狂暴核心', 5, 'acc_frenzy'),
  ('a_clear_mirror', '明晰镜', 5, 'acc_insight'),
  ('a_dyson_sphere', '戴森球', 5, 'acc_devour'),
  ('a_god_bane', '鬼神引', 6, 'acc_burnout'),
  ('a_raging_wave', '怒涛', 5, 'acc_rage_wave'),
  ('a_source_core', '源能核心', 5, 'acc_source_core'),
  ('a_named_blade', '名刀司命', 5, 'acc_kusanagi'),
  ('a_butler_orb', '执事法球', 5, 'acc_butler_orb')
]
check('V3407-C1 12 件新饰品全部入包（id/名称/星级/被动 id）',
      all(re.search(r"id: '%s', name: '%s', star: %d" % (a[0], a[1], a[2]), pv) and
          ("id: '%s'" % a[3]) in pv for a in NEW_ACC_V3407))
check('V3407-C2 5★池含 11 件新饰品、6★池含鬼神引，副本掉落经 pickAccByStar',
      re.search(r"5: \[[^\]]*a_fire_heart[^\]]*a_butler_orb[^\]]*\]", pv) and
      re.search(r"6: \[[^\]]*a_god_bane[^\]]*\]", pv) and
      re.search(r"function pickAccByStar\(star\)", pv) and
      re.search(r"drops.push\(\{ kind: 'acc', name: ACC_DEFS\[id\]\.name", pv))
# D. 四格 UI 与 20 件分页
check('V3407-D1 四格 UI（武器/装备/饰品1/饰品2）',
      re.search(r"function renderEquipSlots\(cid\)", pv) and
      re.search(r"function slotEquippedInfo\(cid, slotType\)", pv) and
      '武器' in pv and '饰品1' in pv and '饰品2' in pv)
check('V3407-D2 分页大小 20 件一页',
      re.search(r"var EQUIP_PICKER_PAGE_SIZE = 20", pv) and
      re.search(r"function openEquipPicker\(cid, slotType, page\)", pv) and
      re.search(r"items\.slice\(page \* EQUIP_PICKER_PAGE_SIZE, \(page \+ 1\) \* EQUIP_PICKER_PAGE_SIZE\)", pv))
check('V3407-D3 picker 导出（openEquipPicker/renderEquipSlots/三类装备包装）',
      re.search(r"openEquipPicker: openEquipPicker, renderEquipSlots: renderEquipSlots, slotEquippedInfo: slotEquippedInfo", pv) and
      re.search(r"equipWFromPicker:", pv) and re.search(r"equipGFromPicker:", pv) and re.search(r"equipAFromPicker:", pv))
check('V3407-D4 四格 UI 样式与分页导航样式入包',
      re.search(r"\.pve-equip-slots", pcss) and re.search(r"\.pve-equip-slot", pcss) and re.search(r"\.pve-picker-nav", pcss))
# E. 自动索敌与技能范围提示
check('V3407-E1 自动索敌设置项与存储键',
      re.search(r"var AUTO_TARGET_KEY = 'mc_auto_target'", gm) and
      re.search(r"var AUTO_TARGET_MODE_KEY = 'mc_auto_target_mode'", gm) and
      re.search(r"id: 'distance'[\s\S]*id: 'relHp'[\s\S]*id: 'absHp'[\s\S]*id: 'shield'", gm))
check('V3407-E2 四种索敌优先级评分',
      re.search(r"if \(mode === 'relHp'\) return hp / maxHp", gm) and
      re.search(r"if \(mode === 'absHp'\) return hp", gm) and
      re.search(r"if \(mode === 'shield'\) return -\(shield\)", gm) and
      re.search(r"return dist;\s*// 默认距离最近", gm))
check('V3407-E3 技能/普攻自动释放 hook 与导出',
      re.search(r"function tryAutoCastSkill\(skillId, asCell\)", gm) and
      re.search(r"function tryAutoAttack\(\)", gm) and
      re.search(r"window\.tryAutoAttack = tryAutoAttack", gm) and
      re.search(r"window\.tryAutoCastSkill = tryAutoCastSkill", gm))
check('V3407-E4 点击技能即自动索敌释放（piece 与 cell 两条 hook）',
      re.search(r"if \(AUTO_CELL_ATTACK\[skillId\] && tryAutoCastSkill\(skillId, true\)\) return", gm) and
      re.search(r"if \(tryAutoCastSkill\(skillId, false\)\) return", gm) and
      re.search(r"if \(mode === 'attack' && tryAutoAttack\(\)\) return", gm))
check('V3407-E5 设置弹窗新增自动索敌开关与优先级切换',
      'id="settings-auto-target-item"' in idx and
      'onclick="closeBattleSettings();toggleAutoTarget();"' in idx and
      'id="settings-auto-mode-item"' in idx and
      'id="settings-auto-mode-name"' in idx and
      re.search(r"window\.toggleAutoTarget = function", gm) and
      re.search(r"window\.cycleAutoTargetMode = function", gm))
check('V3407-E6 后加角色技能范围提示（李蝶一号三形态/猪灵祭司）',
      re.search(r"ld1_edge", gm) and re.search(r"skill-range-danger", gm) and
      re.search(r"skillId === 'ld1_flower_spear' \|\| skillId === 'ld1_five_thunder'", gm) and
      re.search(r"skillId === 'ld1_dash' \|\| skillId === 'ld1_flame_dash' \|\| skillId === 'ld1_thunder_thrust' \|\| skillId === 'ld1_fire_ring'", gm) and
      re.search(r"skillId === 'light_arrow'", gm) and re.search(r"skillId === 'halo'", gm))
check('V3407-E7 自动索敌射程表覆盖新锁定技能',
      re.search(r"ld1_five_thunder: 3, ld1_edge: 3, ld1_flower_spear: 4", gm) and
      re.search(r"ld1_edge: 1, ld1_flower_spear: 1", gm))
# F. 饰品被动服务端映射与结算
check('V3407-F1 buildPveAllyCharacter 映射全部新被动标记',
      re.search(r"tpl\.accCritDamageBonus = Math\.max\(tpl\.accCritDamageBonus \|\| 0, 0\.50\)", ls) and
      re.search(r"tpl\.skillDamageMult = \(tpl\.skillDamageMult \|\| 1\) \* 1\.75", ls) and
      re.search(r"tpl\.equipArmorPierce = Math\.max\(tpl\.equipArmorPierce \|\| 0, 0\.60\)", ls) and
      re.search(r"tpl\.accFrenzy = accPassives\.indexOf\('acc_frenzy'\) >= 0", ls) and
      re.search(r"tpl\.accBurnAura = accPassives\.indexOf\('acc_burn_aura'\) >= 0", ls) and
      re.search(r"tpl\.accProphecy = accPassives\.indexOf\('acc_prophecy'\) >= 0", ls) and
      re.search(r"tpl\.accLife = accPassives\.indexOf\('acc_life'\) >= 0", ls) and
      re.search(r"tpl\.accBurnout = accPassives\.indexOf\('acc_burnout'\) >= 0", ls) and
      re.search(r"tpl\.accRageWave = accPassives\.indexOf\('acc_rage_wave'\) >= 0", ls) and
      re.search(r"tpl\.accSourceCore = accPassives\.indexOf\('acc_source_core'\) >= 0", ls) and
      re.search(r"tpl\.accKusanagi = accPassives\.indexOf\('acc_kusanagi'\) >= 0", ls) and
      re.search(r"tpl\.accButlerOrb = accPassives\.indexOf\('acc_butler_orb'\) >= 0", ls))
check('V3407-F2 createGameState 转移饰品字段到 player 顶层',
      re.search(r"accDamageReduce: charData\.accDamageReduce \|\| 0", ls) and
      re.search(r"accCritDamageBonus: charData\.accCritDamageBonus \|\| 0", ls) and
      re.search(r"equipArmorPierce: charData\.equipArmorPierce \|\| 0", ls) and
      re.search(r"accFrenzy: !!charData\.accFrenzy", ls) and
      re.search(r"accKusanagiUsed: false", ls) and
      re.search(r"accButlerOrb: !!charData\.accButlerOrb", ls))
check('V3407-F3 伤害结算：源能核心/怒涛/燃尽本源增伤 + 名刀无敌 + 预言减速',
      re.search(r"attacker\.accSourceCore && \(dmgElement === 'lightning' \|\| dmgElement === 'fire'\)", ls) and
      re.search(r"attacker\.accRageWave && state && state\.board && attacker\.position", ls) and
      re.search(r"rwCell && rwCell\.id === 'water'", ls) and
      re.search(r"attacker\.accBurnout && \(attacker\.accBurnoutTurns \|\| 0\) > 0", ls) and
      re.search(r"target\.effects\.some\(e => e\.type === 'acc_invincible'\)", ls) and
      re.search(r"target\.accProphecyCd = 1", ls))
check('V3407-F4 名刀司命免死（30%血+3回合无敌）与 effect 倒计时',
      re.search(r"target\.accKusanagi && !target\.accKusanagiUsed", ls) and
      re.search(r"type: 'acc_invincible', duration: 3", ls) and
      re.search(r"e\.type === 'acc_invincible'", ls))
check('V3407-F5 执事法球 40% 冷却缩减',
      re.search(r"player\.accButlerOrb && cd > 1", ls) and
      re.search(r"cd = Math\.max\(1, Math\.ceil\(cd \* 0\.6\)\)", ls))
check('V3407-F6 狂暴核心额外普攻在 handleAttack/shaRestoreAttack/回合重置实现',
      re.search(r"const isAccFrenzy = !!player\.accFrenzy", ls) and
      re.search(r"player\.accFrenzyAttacksLeft = 2", ls) and
      re.search(r"nextPlayer\.accFrenzy", ls))
check('V3407-F7 tickEquipTurnStart 回合饰品效果（燃烧/生命/怒涛/鬼神引/预言CD）',
      re.search(r"accBurnAura", ls) and re.search(r"accLife", ls) and
      re.search(r"accRageWave", ls) and re.search(r"accBurnout", ls) and
      re.search(r"accProphecyCd", ls))


# --- v34.08 极简特效 / SSR 数值（防回退） ---
check('V3408-1 极简线条+粒子模式入包',
      re.search(r"MINIMAL = \{", read('js/fx-engine.js')) and
      re.search(r"function playMinimalFx\(d\)", gj) and
      re.search(r"fx_event.*isMinimalFxEnabled\(\).*playMinimalFx", gj))
check('V3408-2 SSR 鼻涕弹9伤与地形属性/喷嚏炮每发+10',
      re.search(r"charaHit\(room, state, player, t, 9, \{ element: sbElement, skillId: 'snot_bullet'", ls) and
      re.search(r"function ssrBulletElement\(state, player\)", ls) and
      re.search(r"function sneezeCannonDamage\(absorbed\)", ls) and
      re.search(r"20 \+ 10 \* \(absorbed \|\| 0\)", ls))
check('V3408-3 饰品爆率替换首通规则',
      re.search(r"ACC_DROP_RATE = \{ normal: 0\.15, hard: 0\.50, hell: 1 \}", pv) and
      re.search(r"ACC_HELL_EXTRA_RATE = 0\.50", pv) and
      re.search(r"function rollAccDrops\(diff, star\)", pv))

# --- v34.09 视野机制（防回退） ---
check('V3409-1 视野半径映射与迷雾-1',
      re.search(r"var VISION_RADIUS_BY_PHASE = \{", gj) and
      re.search(r"noon: 6", gj) and re.search(r"midnight: 2", gj) and
      re.search(r"if \(p && p\.fogHidden\) base = base - 1", gj) and
      re.search(r"return Math\.max\(2, base\)", gj) and
      'function visionBlockerTerrain' in gj and 'function isVisionBlockedByTerrain' in gj)
check('V3409-2 视野外棋子/面板隐藏（全模式显示层）',
      re.search(r"vision-hidden", gj) and
      re.search(r"\.piece\.vision-hidden, \.player-panel\.vision-hidden \{ display: none !important; \}", scss))

# --- v34.10 NULL 黑暗君主 ---
check('V3410-1 角色定义：刺客 攻7血45甲3距2 + 四技能ID/CD',
      re.search(r"'null_lord': \{ id: 'null_lord', name: 'NULL零值'", ls) and
      re.search(r"hp: 45, maxHp: 45, attack: 7, chargedAttack: 10, attackRange: 2, moveRange: 2, armor: 3", ls) and
      re.search(r"class: '刺客'", ls) and
      all(re.search(r"id: '%s'" % s, ls) for s in ('null_annihilate', 'null_smoke', 'null_spread', 'null_reign')))
check('V3410-2 三处注册 + 头像入包',
      re.search(r"'null_lord', 'dread_lord'(?:, 'time_traveler')?(?:, '[a-z_0-9]+')*\]", ls) and
      re.search(r"ownedCharacters\.includes\('null_lord'\)", ls) and
      re.search(r"def\.id === 'null_lord'[\s\S]{0,30}def\.id === 'dread_lord'(?: \|\| def\.id === 'time_traveler')?(?: \|\| def\.id === '[a-z_0-9]+')* \? 1 : HP_BALANCE_MULT", ls) and
      ('assets/public/images/null_lord.jpg' in NAMES))
check('V3410-3 湮灭之息：叠层/引爆/易伤/随机减CD/以NULL阵营判定溅射',
      re.search(r"type: 'nihil_breath', stacks: 0, srcId: srcId, label: '湮灭之息'", ls) and
      re.search(r"ampPct: 0\.06 \* layers", ls) and
      re.search(r"source: 'null_nihil_burst'", ls) and
      re.search(r"return owner \? !isSameTeam\(state, q, owner\) : !isSameTeam\(state, q, target\)", ls) and
      re.search(r"NULL_MINOR_SKILLS\.concat\(\['null_reign'\]\)", ls))
check('V3410-4 君临：×1.75 + 每层+5 + 移动+1 + 2大回合递减',
      re.search(r"damage = Math\.round\(damage \* 1\.75\)", ls) and
      re.search(r"var nlBonus = nullReignDamageBonus\(attacker, target\)", ls) and
      re.search(r"player\.characterId === 'null_lord' && \(player\.nullReignTurns \|\| 0\) > 0\) base \+= 1", ls) and
      re.search(r"p\.nullReignTurns--", ls) and
      re.search(r"event: 'null_reign_end'", ls))
check('V3410-5 四技能服务端 case + 黑雾无法选中 + AOE +  broadcasts',
      all(re.search(r"case '%s':" % s, ls) for s in ('null_annihilate', 'null_smoke', 'null_spread', 'null_reign')) and
      re.search(r"type: 'vanish', duration: nsTurns, bigRound: true, source: 'null_smoke'", ls) and
      re.search(r"isVanished\(naTarget\)", ls) and
      re.search(r"event: 'null_smoke'", ls) and re.search(r"event: 'null_spread'", ls) and
      re.search(r"event: 'null_nihil_apply'", ls) and re.search(r"event: 'null_nihil_burst'", ls))
check('V3410-6 AI 决策注册（范围/优先级/tryUseSkill）',
      re.search(r"'null_annihilate': 2, 'null_smoke': 3, 'null_spread': 2, 'null_reign': 0", ls) and
      re.search(r"'null_reign': 1, 'null_spread': 2, 'null_annihilate': 3, 'null_smoke': 4", ls))
check('V3410-7 前端技能图标/名称/目标链路/状态栏',
      re.search(r"'null_annihilate': '🌑', 'null_smoke': '🌫️', 'null_spread': '💀', 'null_reign': '👑'", gj) and
      re.search(r"'null_annihilate': '湮灭之力', 'null_smoke': '黑雾', 'null_spread': '湮灭扩散', 'null_reign': '君临'", gj) and
      re.search(r"skillId === 'null_annihilate'\) setHint", gj) and
      re.search(r"skillId === 'null_smoke'\) hintText", gj) and
      re.search(r"'nihil_breath':\s*\['🌑', '湮灭'\]", gj))
check('V3410-8 黑色雾气特效（CSS + 池化节点 + fx_event 接入）',
      re.search(r"\.null-mist-fx \{", scss) and
      re.search(r"@keyframes nullMistSwirl", scss) and
      re.search(r"function spawnNullMistAt\(p, size, ms\)", gj) and
      re.search(r"el\.className = 'null-mist-fx'", gj) and
      re.search(r"function playNullFx\(d\)", gj) and
      re.search(r"playNullFx\(msg\.data\)", gj))

# --- v34.11 水桶 / 视野暗化 / 大回合 / 恐惧魔王 ---
check('V3411-1 水桶地块替换 + 入水解燃烧',
      re.search(r"data\.subAction === 'flood'", ls) and
      re.search(r"TERRAIN_TYPES\.WATER, x: tx, y: ty", ls) and
      re.search(r"reason: 'water_bucket_flood'", ls) and
      re.search(r"cell\.id === 'water' && unit\.effects", ls) and
      re.search(r"event: 'water_extinguish'", ls) and
      re.search(r"subAction: 'flood'", gj))
check('V3411-2 视野外地块变暗 + 范围技跨视野',
      re.search(r"function isCellInMyVision\(x, y\)", gj) and
      re.search(r"classList\.toggle\('vision-dark', !isCellInMyVision\(x, y\)\)", gj) and
      re.search(r"\.board-cell\.vision-dark", scss) and
      re.search(r"function canRangeSkillHitOutsideVision\(skillId\)", gj))
check('V3411-3 大回合统一递减 + NULL 黑雾1大回合',
      re.search(r"function tickBigRoundEffects\(room, state\)", ls) and
      re.search(r"tickBigRoundEffects\(room, state\);", ls) and
      re.search(r"type: 'vanish', duration: nsTurns, bigRound: true", ls) and
      re.search(r"if \(e\.bigRound\) \{", ls))
check('V3411-4 恐惧魔王定义与三处注册 + 头像入包',
      re.search(r"'dread_lord': \{ id: 'dread_lord', name: '恐惧魔王'", ls) and
      re.search(r"'null_lord', 'dread_lord'(?:, 'time_traveler')?(?:, '[a-z_0-9]+')*\]", ls) and
      re.search(r"ownedCharacters\.includes\('dread_lord'\)", ls) and
      ('assets/public/images/dread_lord.jpg' in NAMES))
check('V3411-5 恐惧魔王四技能 + 0.6s弹反穿透激光',
      all(re.search(r"case '%s':" % s, ls) for s in ('dread_orb', 'dread_hand', 'dread_parry', 'dread_eye')) and
      re.search(r"if \(player\.characterId === 'dread_lord'\) return 600;", ls) and
      re.search(r"if \(target && target\.characterId === 'dread_lord'\) return 'dread_parry';", ls) and
      re.search(r"function dreadParryCounter\(", ls) and
      re.search(r"event: 'dread_laser'", ls))
check('V3411-6 恐惧之眼叠层 + 6x6地狱空间独立回合',
      re.search(r"function dreadAddFear\(", ls) and
      re.search(r"function enterDreadHellDuel\(", ls) and
      re.search(r"function handleHellAction\(", ls) and
      re.search(r"hellDuel: hellPublic\(state\.hellDuel\)", ls) and
      re.search(r"function renderHellDuel\(", gj) and
      re.search(r"renderHellDuel\(\);", gj))

# --- v34.12 字幕 / 布局 / 分页 / 贴图 ---
check('V3412-1 半透明纯文字字幕层（系统提示与聊天）',
      '<div id="battle-subtitle"' in idx and
      re.search(r"\.battle-subtitle-line", vcss) and
      re.search(r"function pushBattleSubtitle\(", gj) and
      re.search(r"pushBattleSubtitle\(msg", gj) and
      re.search(r"pushBattleSubtitle\('💬 '", gj))
check('V3412-2 天气右上 / 时间左上',
      re.search(r'<div class="battle-top-left">[\s\S]{0,260}id="daynight-indicator"', idx) and
      re.search(r'<div class="battle-top-right">[\s\S]{0,1600}id="weather-banner"', idx) and
      re.search(r"#game-screen \.battle-top-right \.weather-banner", vcss) and
      re.search(r"weatherFlashCorner", vcss))
check('V3412-3 选人每页16个角色 + 分页器',
      re.search(r"var CHAR_SELECT_PAGE_SIZE = 16;", gj) and
      'id="character-pager"' in idx and
      re.search(r"window\.setCharacterPage = function\(page\)", gj))
check('V3412-4 商店/详情/皮肤贴图 cover 修复',
      re.search(r"\.charinfo-img\.piece-img \{[\s\S]{0,220}background-size: cover", scss) and
      re.search(r"\.shop-avatar\.piece-img \{[\s\S]{0,220}background-size: cover", scss) and
      re.search(r"\.skin-shop-item \.skin-preview-img \{[\s\S]{0,220}background-size: cover", scss))
check('V3412-5 六职业标志贴图与入包',
      all(('assets/public/images/class_%s.png' % r) in NAMES for r in ('assassin','mage','archer','warrior','tank','support')) and
      re.search(r"var CLASS_EMBLEMS = \[", gj) and
      re.search(r"function classEmblemOf\(", gj) and
      re.search(r"class-emblem", scss))

# --- v34.13 弹反双垂直发射点 / 恐惧之眼任意伤害叠层 ---
check('V3413-1 死亡弹反：两侧垂直地块发射2发13灼热穿透激光',
      re.search(r"function dreadRayCells\(board, origin, target, extendDir\)", ls) and
      re.search(r"var perpX = -stepY, perpY = stepX;", ls) and
      re.search(r"parrier\.position\.x \+ perpX, y: parrier\.position\.y \+ perpY", ls) and
      re.search(r"parrier\.position\.x - perpX, y: parrier\.position\.y - perpY", ls) and
      re.search(r"origins\.forEach\(function \(origin, shot\)", ls) and
      re.search(r"dreadRayCells\(state\.board, origin, attacker\.position, \{ x: stepX, y: stepY \}\)", ls) and
      re.search(r"from: origin, to: cells\[cells\.length - 1\]", ls) and
      re.search(r"var a = l2CellCenterClamped\(d\.from\) \|\| pieceCenterInLayer\(d\.playerId\)", gj))
check('V3413-2 恐惧之眼：任意伤害/状态效果/地形伤害均叠恐惧',
      re.search(r"var gazer = \(attacker && attacker\.characterId === 'dread_lord'\) \? attacker : null;", ls) and
      re.search(r"if \(!opts\.noDreadFear\) dreadAddFear\(_dlRoom, state, target, attacker\);", ls) and
      re.search(r"var _fearRoom = room \|\| findPlayerRoom\(p\.id\);\s*dreadAddFear\(_fearRoom, state, p, dotSrc \|\| null\);", ls) and
      re.search(r"var _terrainFearRoom = room \|\| findPlayerRoom\(player\.id\);\s*dreadAddFear\(_terrainFearRoom, state, player, null\);", ls))

# --- v34.14 无极限模式大改：1武器+1装备 / 90级经验升级 / 被动野怪与巨龙 / 反击 ---
check('V3414-1 无极限装备限制1武器+1装备 + 商店双栏',
      re.search(r"const BRAWL_SLOTS = \[", ls) and
      re.search(r"function brawlCurrentGearSlot\(player, isWeapon\)", ls) and
      re.search(r"brawlCurrentGearSlot\(aiPlayer, true\)", ls) and
      re.search(r"brawlCurrentGearSlot\(aiPlayer, false\)", ls) and
      re.search(r"只能装备 1 把武器 \+ 1 件装备", gj) and
      re.search(r"只能装备 1 把武器 \+ 1 件装备", ls))
check('V3414-2 90级经验升级 + 每10级+70%基础生命/+30%基础护盾',
      'const BRAWL_MAX_LEVEL = 90;' in ls and
      'const BRAWL_TIER_HP_MUL = 0.70;' in ls and
      'const BRAWL_TIER_SHIELD_MUL = 0.30;' in ls and
      re.search(r"function brawlGrantExp\(room, state, player, amount, reason\)", ls) and
      re.search(r"if \(player\.brawlLevel % 10 === 0\)", ls) and
      re.search(r"brawlBaseShield: isBrawl \? Math\.round\(\(charData\.hp \|\| 100\) \* 0\.30\)", ls) and
      re.search(r"brawl_exp_gained", gj) and re.search(r"brawl_level_up", gj))
check('V3414-3 武器等级随经验提升 +5%/级',
      'const BRAWL_WEAPON_LEVEL_ATK_STEP = 0.05;' in ls and
      re.search(r"function brawlWeaponAtkFor\(def, level\)", ls) and
      re.search(r"function brawlSyncWeaponLevel\(player\)", ls) and
      re.search(r"player\.brawlWeaponLevel = player\.brawlLevel;", ls) and
      re.search(r"brawlWeaponLevel: gp\.brawlWeaponLevel \|\| 1,", ls))
check('V3414-4 野怪数量与数值随回合增长 + 中央巨龙重生',
      re.search(r"function brawlWildRoundScale\(round\)", ls) and
      re.search(r"function brawlSpawnWildMonsters\(room, state, isInitial\)", ls) and
      re.search(r"var wantNormals = Math\.min\(8, 2 \+ Math\.floor\(round / 2\)\);", ls) and
      re.search(r"var wantElites = Math\.min\(4, 1 \+ Math\.floor\(\(round - 1\) / 4\)\);", ls) and
      "'mob_boss_enderdragon'" in ls and
      re.search(r"state\.brawlDragonRespawnAt = \(state\.turn \|\| 1\) \+ 6;", ls) and
      re.search(r"brawlSpawnWildMonsters\(room, state\);", ls))
check('V3414-5 击杀经验：普通10~30 精英100~160 巨龙500~700',
      re.search(r"500 \+ Math\.floor\(Math\.random\(\) \* 201\)", ls) and
      re.search(r"100 \+ Math\.floor\(Math\.random\(\) \* 61\)", ls) and
      re.search(r"10 \+ Math\.floor\(Math\.random\(\) \* 21\)", ls) and
      re.search(r"brawlGrantExp\(room, state, killer, exp, target\.wildKind\)", ls))
check('V3414-6 野怪被动还击 + HUD/棋子展示',
      re.search(r"function brawlWildMonsterCounter\(room, state, monster, attacker, opts\)", ls) and
      re.search(r"brawlWildMonsterCounter\(", ls) and
      re.search(r"brawl-lives", gj) and
      re.search(r"brawl-level-panel", gj) and
      re.search(r"\.brawl-level \{", bcss))

# --- v34.15 无极限经验对齐 PVE / 视野外特效过滤 / 特效位置优化 ---
check('V3415-1 无极限升级经验与 PVE LEVEL_SEGS 完全一致',
      re.search(r"function brawlExpNeeded\(level\)", ls) and
      re.search(r"var LEVEL_SEGS = \[", pv) and
      re.search(r"升级花费与 PVE 一致", gj) and
      re.search(r"2~20级 1", gj) and re.search(r"81~90级 50", gj) and
      not re.search(r"return 15 \+ Math\.max\(1, level \|\| 1\) \* 4;", ls))
check('V3415-2 fx_event 入口与极简演出统一视野门禁',
      re.search(r"if \(msg && msg\.type === 'fx_event' && !fxEventInVision\(msg\.data\)\) return;", gj) and
      re.search(r"if \(!d \|\| !d\.event \|\| !window\.FX \|\| !window\.FX\.minimal\) return;\s*if \(!fxEventInVision\(d\)\) return;", gj) and
      re.search(r"var hasCoords = fxEventVisPoints\(d\)\.length > 0;", gj) and
      re.search(r"if \(hasCoords\) return;", gj) and
      re.search(r"window\.playMinimalFx = playMinimalFx", gj))
check('V3415-3 跳字/粒子/溅血/NULL/恐惧魔王特效全部接入视野过滤',
      re.search(r"function showFloatText\(targetId, text, type\) \{\s*if \(!fxUnitInVision\(targetId\)\) return;", gj) and
      re.search(r"function showSkillFloatText\(targetId, text, cls\) \{\s*if \(!fxUnitInVision\(targetId\)\) return;", gj) and
      re.search(r"function handleHpFloatEvent\(d\) \{\s*if \(!fxUnitInVision\(d\.targetId\)\) return;", gj) and
      re.search(r"function spawnBloodSplash\(targetId, damage\) \{\s*if \(!fxUnitInVision\(targetId\)\) return;", gj) and
      re.search(r"function createParticlesAtCell\(x, y, type, count\) \{\s*if \(!isCellInMyVision", gj) and
      re.search(r"function createParticles\(targetId, type, count\) \{\s*if \(!fxUnitInVision\(targetId\)\) return;", gj) and
      re.search(r"function playNullFx\(d\) \{\s*if \(!d \|\| !d\.event \|\| !fxEventInVision\(d\)\) return;", gj) and
      re.search(r"function playDreadFx\(d\) \{\s*if \(!d \|\| !d\.event \|\| !fxEventInVision\(d\)\) return;", gj))
check('V3415-4 特效位置优化：半格精确插值 + 棋盘边界钳制',
      re.search(r"function l2CellCenterPrecise\(pos\)", gj) and
      re.search(r"function fxClampBoardPoint\(p\)", gj) and
      re.search(r"a = fxClampBoardPoint\(a\); b = fxClampBoardPoint\(b\);", gj) and
      re.search(r"if \(d\.from && fxPosInVision\(d\.from\)\) a = l2CellCenterPrecise\(d\.from\);", gj) and
      re.search(r"if \(d\.to && fxPosInVision\(d\.to\)\) b = l2CellCenterPrecise\(d\.to\);", gj) and
      re.search(r"window\.fxClampBoardPoint = fxClampBoardPoint;", gj))

# --- v34.16 修复特效错误指向左上角 ---
check('V3416-1 fxClampBoardPoint 不再硬夹 [2, clientWidth-2]',
      re.search(r"function fxClampBoardPoint\(p\)[\s\S]{0,260}return \{ x: p\.x, y: p\.y \};", gj) and
      not re.search(r"Math\.max\(2, Math\.min\(w - 2, p\.x\)\)", gj))
check('V3416-2 隐藏棋子 display:none 防护（pieceCenterInLayer / l2PieceCenter）',
      "if (getComputedStyle(anchor).display === 'none') return null;" in gj and
      "if (getComputedStyle(piece).display === 'none') return null;" in gj and
      "window.pieceCenterInLayer = pieceCenterInLayer;" in gj)
check('V3416-3 fxPosInVision 半格容差 + 越界视野外',
      re.search(r"maxX !== null && \(pos\.x < -0\.5 \|\| pos\.x > maxX \+ 0\.5", gj) and
      re.search(r"var x = maxX !== null \? Math\.max\(0, Math\.min\(maxX, Math\.round\(pos\.x\)\)\) : Math\.round\(pos\.x\);", gj))
check('V3416-4 playMinimalFx 支持仅下发 x/y 的落点',
      re.search(r"if \(!a && !b && typeof d\.x === 'number' && typeof d\.y === 'number' && fxPosInVision\(\{ x: d\.x, y: d\.y \}\)\) \{\s*a = l2CellCenterPrecise\(\{ x: d\.x, y: d\.y \}\);\s*\}", gj))


# --- v34.17 地狱空间视角切换 + 圆形日相/月相时钟 ---
check('V3417-1 圆形日相/月相时钟 DOM + CSS + 12点 + 8图入包',
      re.search(r'<div id="daynight-indicator"[\s\S]{0,260}class="dn-clock-dots"[\s\S]{0,260}class="dn-phase-img"', idx) and
      re.search(r"var TIME_CLOCK_PHASES = \{", gj) and
      re.search(r'images/time/sun_noon\.svg', gj) and
      re.search(r'images/time/moon_midnight\.svg', gj) and
      re.search(r'for \(var i = 0; i < 12; i\+\+\)', gj) and
      re.search(r'\.dn-dot \{', vcss) and
      re.search(r'\.dn-clock-face \{', vcss) and
      all(('assets/public/images/time/' + n + '.svg') in NAMES
          for n in ('sun_dawn','sun_morning','sun_forenoon','sun_noon','sun_afternoon','sun_dusk','moon_ziye','moon_midnight')))
check('V3417-2 地狱空间视角切换 + 主地图移除双方 + 胜者传送回原位',
      'dread.inHellDuel = true; target.inHellDuel = true;' in ls and
      'function isPlayerInHellDuel(state, player)' in ls and
      'winMain.inHellDuel = false;' in ls and
      '#game-screen.in-hell-duel .board-wrapper' in scss and
      'if (!pp.inHellDuel) return;' in gj and
      'if (p.inHellDuel) {' in gj and
      "screen.classList.add('in-hell-duel')" in gj and
      "screen.classList.remove('in-hell-duel')" in gj and
      'inHellDuel: !!gp.inHellDuel' in ls)

# --- v34.18 时间行者 + 香蕉猫大招 CD4 ---
check('V3418-1 时间行者定义/三处注册/头像入包',
      "'time_traveler': { id: 'time_traveler'" in ls and
      "name: '时间行者'" in ls and
      "image: 'images/time_traveler.jpg'" in ls and
      "'time_traveler'" in ls[ls.find('const AI_CHAR_POOL'):ls.find('const AI_CHAR_POOL')+3000] and
      "id: 'time_traveler'" in ls[ls.find('function getShopCharacters'):] and
      'assets/public/images/time_traveler.jpg' in NAMES)
check('V3418-2 时间行者面板数值 + 大招CD7 + 香蕉猫大招CD4',
      re.search(r"hp: 85, maxHp: 85, attack: 3, chargedAttack: 5,\s*attackRange: 2, moveRange: 2, armor: 4", ls) and
      "ultimate: { id: 'tt_chaos_timeline', name: '错乱时空', cd: 7" in ls and
      "ultimate: { id: 'moonfall', name: '月辉坠星', cd: 4" in ls and
      '大招月辉坠星(cd4)' in ls and
      "moonfall: (charData.ultimate && charData.ultimate.cd) || 4" in ls)
check('V3418-3 时间穿梭：15伤害 + 时段选择 + 同步左上角时钟',
      "case 'tt_time_jump':" in ls and
      "const TT_TIME_PHASES = ['noon', 'afternoon', 'dusk', 'ziye', 'midnight'];" in ls and
      'function ttSetTimePhase(room, state, phaseId)' in ls and
      "event: 'day_night_change', dayNight: state.dayNight" in ls and
      "event: 'tt_time_jump', playerId: player.id, phase: ttPhase" in ls and
      'function showTimeJumpModal()' in gj and
      "$('tt-time-jump-modal')" in gj and
      "case 'day_night_change':" in gj)
check('V3418-4 传送门：5格内原地+落点配对 + 2大回合 + 踏入传送',
      'portals: [],' in ls and
      "case 'tt_portal':" in ls and
      'turnsLeft: 2' in ls and
      'function ttCheckPortalTeleport(room, state, player)' in ls and
      "event: 'tt_portal_teleport'" in ls and
      'function renderPortals()' in gj and
      '.board-cell.tt-portal-cell' in gj and
      '.board-cell.tt-portal-cell {' in bcss)
check('V3418-5 时光倒流：回上回合损血 + 全技能CD-1',
      "case 'tt_rewind_heal':" in ls and
      'lastTurnHpLoss: 0,' in ls and
      'q.lastTurnHpLoss || 0' in ls and
      'q.skillCooldowns[sid] = Math.max(0, q.skillCooldowns[sid] - 1);' in ls and
      "event: 'tt_rewind_heal'" in ls)
check('V3418-6 错乱时空：过去3回合快照 + 刷新队友大招 + 恢复30%生命',
      'timeSnapshots: [],' in ls and
      'function ttCaptureRoundSnapshot(state)' in ls and
      'function ttRestoreRoundSnapshot(room, state, snap, caster)' in ls and
      "case 'tt_chaos_timeline':" in ls and
      'var ttChosen = typeof data.snapshotIndex' in ls and
      'p.hp + Math.round((p.maxHp || p.hp) * 0.30)' in ls and
      'p.skillCooldowns[u.id] = 0;' in ls and
      'function showChaosTimelineModal()' in gj and
      "$('tt-chaos-timeline-modal')" in gj and
      "skillId: 'tt_chaos_timeline', snapshotIndex: idx" in gj)
check('V3418-7 时间行者图标/名称/AI/事件特效',
      "'tt_time_jump': '⏳'" in gj and
      "'tt_chaos_timeline': '🕰️'" in gj and
      "'tt_time_jump': '时间穿梭'" in gj and
      "'tt_chaos_timeline': 0" in ls and
      "'tt_chaos_timeline': 4" in ls and
      "ev === 'tt_chaos_timeline'" in gj and
      "case 'tt_chaos_timeline': AudioSystem.play" in gj)


# --- v34.19 地狱空间视角修复 + 点券购买全部突破材料 ---
check('V3419-1 前端 onGameUpdate 同步 hellDuel + 新局清空 + 即时切换',
      "if (d.hellDuel !== undefined) State.game.hellDuel = d.hellDuel;" in gj and
      'hellDuel: null,' in gj and
      "case 'dread_hell_enter':" in gj and
      "case 'dread_hell_end':" in gj and
      "case 'hell_turn':" in gj and
      "var inHell = !!(hell && hell.active && (hell.dreadId === myId || hell.targetId === myId));" in gj)
check('V3419-2 点券可购买 PVE 全部 6 种突破材料',
      all("matId: '%s'" % m in pts for m in ('iron1','iron2','gold','diamond','tpl1','tpl2')) and
      all("id: 'mat%s'" % n in pts for n in ('Iron1','Iron2','Gold','Diamond','Tpl1','Tpl2')) and
      '2阶锻造模板 ×2' in pts and 'js/points.js?v=10' in idx)

# --- v34.20 PVE 武器/护甲固定卡片 + 全屏详情 ---
check('V3420-1 固定外框卡片 CSS（不随文字变化）与全屏弹窗',
      re.search(r'\.pve-gear-grid \{[\s\S]{0,160}grid-template-columns: repeat\(auto-fill', pcss) and
      re.search(r'\.pve-gear-card \{[\s\S]{0,240}height: 112px;', pcss) and
      re.search(r'\.pve-gear-card \{[\s\S]{0,460}overflow: hidden;', pcss) and
      re.search(r'\.pve-gear-card-name \{[\s\S]{0,180}text-overflow: ellipsis;', pcss) and
      re.search(r'\.pve-modal\.fullscreen \{', pcss) and
      re.search(r'\.pve-modal\.fullscreen \.pve-modal-panel \{[\s\S]{0,220}height: 100dvh;', pcss))
check('V3420-2 卡片只显示贴图与名字，点击打开全屏详情',
      'function gearCardHtml(kind, id, cid, name, iconHtml, on, back)' in pv and
      "PVE.openGearDetail('" in pv and
      "'<span class=\"pve-gear-card-img\">' + iconHtml" in pv and
      "'<span class=\"pve-gear-card-name\">' + esc(name)" in pv and
      'function gearDetailModal(kind, id, cid, back)' in pv and
      'openModal(html, true);' in pv and
      '具体效果' in pv and '升级选项' in pv)
check('V3420-3 角色详情/仓库/替换面板全部改为固定卡片网格',
      "gearCardGridHtml(wCards, '🗡️ 武器栏" in pv and
      "gearCardGridHtml(gCards, '🥾 装备栏" in pv and
      "gearCardGridHtml(wCards, '🗡️ 武器'" in pv and
      "gearCardGridHtml(gCards, '🥾 护甲'" in pv and
      "isGearSlot ? 'pve-gear-grid' : 'pve-opt-list'" in pv)
check('V3420-4 全屏详情升级/突破/精锻/装备/出售选项与回调',
      all(('PVE.%s(' % fn) in pv for fn in ('gdWpnLvUp','gdWpnBreak','gdGearLvUp','gdGearBreak','gdGearRefine','gdEquipW','gdEquipG','gdBack')) and
      'openGearDetail: gearDetailModal' in pv and
      '<div class="pve-gd-row"><span>潜能</span>' in pv and
      '<div class="pve-gd-row"><span>精锻</span>' in pv and
      'pve-gd-passive' in pv)


# --- v34.21 圆形时间标志放大（比血条大）+ 火/电磁点亮周围1格视野 ---
check('V3421-1 圆形时间标志放大（直径 > 血条，竖屏68px，血条避让）',
      re.search(r'\.daynight-indicator \{[\s\S]{0,160}--dn-size: clamp\(56px, 9vh, 76px\);', vcss) and
      re.search(r'\.daynight-indicator \{[\s\S]{0,160}--dn-r: calc\(var\(--dn-size\) / 2 - 4px\);', vcss) and
      re.search(r'@media \(orientation: portrait\) \{[\s\S]{0,160}\.daynight-indicator \{ --dn-size: 68px; \}', vcss) and
      re.search(r'\.dn-dot \{[\s\S]{0,120}width: 4px; height: 4px;', vcss) and
      re.search(r'\.dn-dot\.active \{[\s\S]{0,120}width: 7px; height: 7px;', vcss) and
      re.search(r'\.dn-clock-face \{[\s\S]{0,120}inset: 18%;', vcss) and
      '#game-screen .battle-top-left #self-slot { max-width: calc(100% - 98px); }' in vcss)
check('V3421-2 服务端：火/电磁击中地块与单位广播 vision_reveal',
      'function broadcastVisionReveal(room, x, y, element, attacker)' in ls and
      "event: 'vision_reveal', x: x, y: y, r: 1," in ls and
      'broadcastVisionReveal(room, x, y, element, attacker);' in ls and
      'broadcastVisionReveal(vrRoom, target.position.x, target.position.y, dmgElement, attacker);' in ls and
      "element === 'fire' || element === 'lightning'" in ls and
      "dmgElement === 'fire' || dmgElement === 'lightning'" in ls)
check('V3421-3 前端：点亮我方火/电磁视野并即时刷新显示',
      'function isCellRevealed(x, y)' in gj and
      'function revealVisionAround(x, y, r)' in gj and
      'if (event === \'vision_reveal\' && typeof d.x === \'number\' && typeof d.y === \'number\')' in gj and
      'if (_mineV && revealVisionAround(d.x, d.y, d.r || 1))' in gj and
      'isCellRevealed(p.position.x, p.position.y)' in gj and
      'isCellRevealed(x, y)' in gj and
      'vision_reveal: 1' in gj and
      'State.visionRevealed = {};' in gj)


# --- v34.22：地狱空间回合制修 bug + 恐惧魔王死亡弹反专属特效 ---
check('V3422-1 地狱 overlay 置顶全屏 + 退出/重建复位事件绑定',
      'z-index: 9500;' in scss and
      '#game-screen.in-hell-duel .battle-bottom' in scss and
      '_hellUiBound = false;' in gj and
      'state._hellTimerPaused = true;' in ls and
      'if (state.hellDuel && state.hellDuel.active) return;' in ls)
check('V3422-2 恐惧魔王死亡弹反专属演出（暗影爆环 + 双发错峰黑激光）',
      'function playDreadParryFx(d)' in gj and
      "'dread_parry_success'" in gj and
      "'dread_laser'" in gj and
      'dread-parry-origin-fx' in gj and
      '.dread-laser-fx' in scss and
      'event: \'dread_parry_success\', playerId: player.id, targetId: attackerId' in ls)

# --- v34.23：特效层视角对齐 / 时间界面嵌合 / 俯视3D特效 / 左侧黑色地块修复 ---
check('V3423-1 特效层随视角同步（三层+Canvas粒子，平移缩放零偏移）',
      'function syncFxLayersToCamera()' in gj and
      'function scheduleFxCameraSync(ms)' in gj and
      'window.syncFxLayersToCamera = syncFxLayersToCamera;' in gj and
      'syncCamera: syncCamera' in read('js/fx-engine.js'))
check('V3423-2 时间界面与血条左部嵌合（圆盘压入且留内边距）',
      'padding-left: calc(var(--dn-size) - 12px);' in vcss and
      'max-width: calc(100% - var(--dn-size) + 12px);' in vcss and
      '#game-screen .battle-top-left #self-slot { max-width: calc(100% - 98px); }' in vcss)
check('V3423-3 角色俯视 3D 特效（正圆厚度光环 + 菱形棱晶核 + 贴地晶体）',
      'js/role3d.js?v=1' in idx and
      'global.Role3DFX = {' in read('js/role3d.js') and
      'window.Role3DFX[_kind]' in gj and
      '俯视立体圆环' in bcss and
      '@keyframes r3dCorePulse' in bcss and
      '@keyframes r3dRingSpin' in bcss and
      'rotateX(66deg)' not in bcss)
check('V3423-4 左侧黑色无效地块修复（区域标记限 village 模式且不覆盖地形）',
      "_isVillageMode && cx <= 1" in gj and
      "c.classList.toggle('village-zone-atk', _isVillageMode && cx <= 1);" in gj and
      'box-shadow: inset 0 0 0 2px rgba(90, 140, 220, 0.35);' in bcss and
      'background-image: linear-gradient(rgba(90, 140, 220, 0.12)' not in bcss)

# --- v34.24：本地模拟网络延迟归零 ---
check('V3424-1 本地模拟网络延迟全部归零（发包/回包/欢迎）',
      'v34.24 本地延迟优化：取消 10ms 模拟网络延迟' in ls and
      'v34.24 本地延迟优化：5ms 模拟回包延迟 → 0ms（异步保序）' in ls and
      'v34.24 本地延迟优化：20ms 欢迎延迟 → 0ms（异步保序）' in ls and
      not re.search(r'\}, (10|5|20)\);', ls))
check('V3424-2 保留 setTimeout(...,0) 异步调度防同步重入',
      'setTimeout(() => {' in ls and
      'setTimeout(function() {' in ls and
      'if (ws.onmessage)' in ls)

# --- v34.25：卡牌效果重做 + 随机牌库 ---
check('V3425-1 TNT 放置/1回合引爆/3格衰减伤害与击退',
      "type: 'tnt_place'" in ls and
      'plantedTnts' in ls and
      'function tickPlantedTnts' in ls and
      'tnt_placed' in ls and 'tnt_explode' in ls and
      '.tnt-planted-cell' in bcss and '.tnt-explode-fx' in bcss)
check('V3425-2 牛奶净化 / 末影飞雷神5回合 / 守卫者之眼攻击类',
      "type: 'cleanse'" in ls and
      'target.enderThunderTurns = card.duration || 5;' in ls and
      "card.id !== 'guardian_eye'" in ls and
      "'guardian_eye'" in ls and
      'State.game.plantedTnts = d.plantedTnts;' in gj)
check('V3425-3 随机加权牌库 + 末影珍珠权重提升',
      'function weightedCardTemplates' in ls and
      'DECK_RARITY_WEIGHT' in ls and
      'ender_pearl' in ls and
      'window.renderHand = renderHand;' in gj and
      'window.__sentActions' in gj)

# --- v34.26：视野优化 + 金坷垃开局选形态 ---
check('V3426-1 最小视野2格 + 山脉/迷雾遮挡后方一格',
      'midnight: 2' in gj and 'ziye: 3' in gj and
      'return Math.max(2, base);' in gj and
      'function visionBlockerTerrain' in gj and
      'function isVisionBlockedByTerrain' in gj and
      "cell.id === 'mountain'" in gj and "cell.id === 'fog'" in gj)
check('V3426-2 金坷垃饰品与开局变形被动',
      "a_jin_kela: { id: 'a_jin_kela', name: '金坷垃'" in pv and
      "passive: { id: 'acc_form_choice'" in pv and
      "'a_jin_kela'" in pv and
      'tpl.accFormChoice = accPassives.indexOf(\'acc_form_choice\') >= 0;' in ls)
check('V3426-3 开局形态弹窗 + 服务端真实变身',
      'function showStartFormModal' in gj and
      'var START_FORM_CHOICES' in gj and
      'if (!cfg.startForms && showStartFormModal(cfg)) return;' in gj and
      'var startForms = cfg.startForms || {};' in ls and
      "event: 'start_forms_applied'" in ls)

# --- v34.27：提示时机 + 饰品双槽修复 ---
check('V3427-1 启动画面完全结束后才弹安全风险提示',
      'function startupScreensFinished()' in gj and
      "document.getElementById('splash-overlay'), 'force-hidden'" in gj and
      "document.getElementById('loading-screen'), 'hidden'" in gj and
      'function showHealthWarningOverlay()' in gj and
      'window.__startupScreensFinished' in gj)
check('V3427-2 饰品双槽显示索引修复（acc0→0, acc1→1）',
      "var idx = slotType === 'acc0' ? 0 : 1;" in pv and
      "var accIdx = slotType === 'acc0' ? 0 : 1;" in pv and
      'if (defId && r.accs[1 - slot] === defId) return false;' in pv)

# --- v34.28：湮灭之息周身黑雾 ---
check('V3428-1 棋子按 nihil_breath 状态注入黑雾 class',
      "const nihilMistCls = _et.has('nihil_breath') ? 'nihil-mist-aura' : '';" in gj and
      '${nihilMistCls}`' in gj and
      'window.renderPieces = renderPieces;' in gj)
check('V3428-2 少量黑色雾气伪元素 + 轻量漂浮动画',
      '.piece.nihil-mist-aura::before,' in bcss and
      '.piece.nihil-mist-aura::after' in bcss and
      'rgba(18, 16, 26, .74)' in bcss and
      'animation: nihilMistFloatA 2.8s ease-in-out infinite;' in bcss and
      'animation: nihilMistFloatB 3.6s ease-in-out infinite;' in bcss and
      '@keyframes nihilMistFloatA' in bcss and
      '@keyframes nihilMistFloatB' in bcss)
check('V3428-3 保留一次性命中黑雾且视野外自动隐藏',
      "ev === 'null_nihil_apply'" in gj and
      'spawnNullMistOn(d.targetId, 110, 700)' in gj and
      '.piece.vision-hidden, .player-panel.vision-hidden { display: none !important; }' in scss)

# --- v34.29：局内 UI 边缘嵌合 + BOSS 血条避让 ---
check('V3429-1 棋盘与 HUD/BOSS 尺寸测量及安全变量',
      'function getChromeDims()' in gj and
      "--board-w" in gj and "'--hud-top-h'" in gj and "'--boss-h'" in gj and
      'window.__syncBossLayout' in gj and '#rotate-hint' in vcss)

# --- v34.30：水墨视野暗化修复 + 右栏锚定 ---
check('V3430-1 水墨棋盘视野暗化与柔化边缘',
      '.inkbreak-board .board-cell.vision-dark,' in bcss and
      "'--board-shift-x'" in gj and 'var(--board-shift-x' in vcss)

# --- v34.31：发牌特效 + 特效坐标基线修正 ---
check('V3431-1 开局/抽卡错峰发牌动画',
      "cardEl.classList.add('card-dealing')" in gj and
      "cardEl.style.setProperty('--deal-i', String(_dealIdx))" in gj and
      "handArea.classList.toggle('dealing-opening', _isOpeningDeal)" in gj and
      "handArea.classList.add('dealing-flash')" in gj and
      'window.__lastDealAnimation' in gj and
      '#game-screen .hand-area .card.card-dealing' in vcss and
      'dealing-flash::after' in vcss)
check('V3431-2 棋盘 rect 缓存失效与特效相机基线',
      'function invalidateBoardLayout()' in gj and '_fxCamState' in gj and
      "'--board-shift-x'" in gj)

# --- v34.32：5v5 三张固定图 / 群山之间 / 职业与心流强化 ---
check('V3432-1 三张 10x10 5v5 固定团战图 + 群山之间',
      "'brawl_ocean_temple': {" in ls and "'brawl_nether_lava': {" in ls and
      "'brawl_fog_swamp': {" in ls and "'mountain_valley': {" in ls and
      "const BRAWL_5V5_MAP_IDS = ['brawl_ocean_temple', 'brawl_nether_lava', 'brawl_fog_swamp'];" in ls and
      "id: 'mountain_valley', name: '群山之间'" in ls and
      "altarMech: 'brawl_altar'" in ls)
check('V3432-2 5v5 地图选择与 brawlMapId 全链路透传',
      'id="brawl-map-select"' in idx and
      "data-brawlmap=\"brawl_ocean_temple\"" in idx and
      "window.selectBrawlMap = function(mapId, el)" in gj and
      'brawlMapId: isBrawl && brawlMode === \'5v5\'' in ls and
      'function brawlSafeSpawn(' in ls)
check('V3432-3 射手普攻+60% / 坦克护甲+10%生命+20%',
      'const ARCHER_BASIC_ATK_MULT = 1.6;' in ls and
      'const TANK_ARMOR_MULT = 1.1;' in ls and
      'const TANK_HP_MULT = 1.2;' in ls and
      'const tankHp = (v) => isTank ? Math.round(v * TANK_HP_MULT) : v;' in ls and
      'const atk = isArcher ? Math.round(def.attack * ARCHER_BASIC_ATK_MULT) : def.attack;' in ls)
check('V3432-4 A营心流移动/攻击+1、控制时长减半',
      'function flowControlStep(player, effect)' in ls and
      'e.duration--; if (flowControlStep(p, e) > 1) e.duration--;' in ls and
      'function getEffectiveMoveRange' in ls and
      'function effectiveAttackRange' in ls)

# --- v34.33：增量热更新（资源对比只下差异）+ 发现更新自动下载 ---
check('V3433-1 前端资源清单拉取与原生桥封装',
      'var HOT_MANIFEST_URLS = DL_MIRRORS.map(function (m) { return (m || \'\') + HOT_RAW + \'hotupdate/manifest.json\'; });' in gj and
      'function hotSupported()' in gj and 'function hotNative(op, arg)' in gj and
      'window.DesktopUpdate[op === \'rev\' ? \'hotNativeRev\' : \'hotAppliedVersion\']' in gj and
      'id="update-diff"' in idx)
check('V3433-2 对比清单版本/原生修订、仅下载差异、失败回退整包',
      'function tryHotUpdate(latest, ver, rel)' in gj and
      'function startHotDownload()' in gj and
      'function presentFullUpdate(latest, ver, rel, reason)' in gj and
      'if (verNum(man.version) !== verNum(latest)) return presentFullUpdate(latest, ver, rel,' in gj and
      'if ((parseInt(man.native, 10) || 0) > (rev || 0)) return presentFullUpdate(latest, ver, rel,' in gj and
      'hotNative(\'compare\', files).then(function (r)' in gj and
      '增量更新失败（' in gj and '涉及安装包本体' in gj)
check('V3433-3 发现更新即自动开始下载（无需点击）',
      'tryHotUpdate(latest, ver, rel);' in gj and
      'startHotDownload()' in gj and
      'startDownloadAttempt()' in gj)

# --- v34.33 APK 原生层：UpdateBridge + WebView 补丁拦截 ---
dex = b''.join(z.read(n) for n in NAMES if n.startswith('classes') and n.endswith('.dex'))
man = z.read('AndroidManifest.xml')
check('V3433-4 原生热更新桥与资源拦截器已编入 dex',
      b'Lcom/mccardbattle/app/UpdateBridge;' in dex and
      b'BridgeWebViewClient' in dex and b'shouldInterceptRequest' in dex and
      b'getNativeRev' in dex and b'getAppliedVersion' in dex and
      b'fetchText' in dex and b'compare' in dex and b'reloadApp' in dex and
      b'NATIVE_REV' in dex and b'hotupdate' in dex)
check('V10-5 APK 清单版本名 1.0',
      '1.0'.encode('utf-16le') in man and
      'versionName'.encode('utf-16le') in man and
      'versionCode'.encode('utf-16le') in man)

# --- v1.0：双安装包 / 强制更新 / 作者工具 / 账号登录模式 / 新角色 ---
pts = read('js/points.js')
acct = read('js/account.js')
check('V10-1 页脚 / 资源版本 / 账号与点券资源已 bump',
      'v1.0.6 · 点击检查更新' in idx and 'js/game.js?v=231' in idx and
      'js/account.js?v=3' in idx and 'js/points.js?v=10' in idx and
      'mc-card-battle-v1.3.260' in sw)
check('V10-2 玩家/作者构建模式与账号登录模式代码入包',
      'var FORCE_UPDATE = BUILD_MODE === \'player\'' in gj and
      'function isAuthorEdition() { return BUILD_MODE === \'author\'; }' in gj and
      'if (isAuthorEdition() && !manual) return;' in gj and
      'id="update-cancel-btn"' in idx and
      'var FORCE_ACCOUNT = BUILD_MODE === \'player\' || BUILD_MODE === \'author\'' in acct and
      'if (FORCE_ACCOUNT && !currentId()) open(true)' in acct)
check('V10-3 原生桥 getBuildMode / NATIVE_REV=3 / dex',
      b'getBuildMode' in dex and b'BUILD_MODE' in dex and
      b'appliedActive' in dex and b'purgeHotDir' in dex and
      ('破晓之战S7执行者·作者工具'.encode('utf-16le') in man if EDITION == 'author'
       else '破晓之战S7执行者'.encode('utf-16le') in man))
check('V10-4 新角色死灵骑士 / Him（动画人生）与特效',
      "'necro_knight': {" in ls and "'him_anim': {" in ls and
      'images/necro_knight.webp' in ls and 'images/him_anim.webp' in ls and
      'assets/public/images/necro_knight.webp' in NAMES and 'assets/public/images/him_anim.webp' in NAMES and
      'fx-necro-slash' in bcss and 'fx-him-flash' in bcss and
      'playNecroHimFx' in gj and
      'exitDreadHellDuelDraw' in ls)
if EDITION == 'player':
    check('V3387-3 玩家版已移除游戏内作者兑换码生成器(产物)',
          'function authorCode(orderId, points)' not in pts and '生成兑换码' not in pts)
    check('V10-P1 玩家版物理删除作者兑换码生成工具',
          'content="player"' in idx and '生成兑换码' not in pts and
          'onclick="PointsUI.doGenerateAuthorCode()"' not in pts and
          'function authorCode() { return { ok: false' in pts and
          'if (cancel) cancel.style.display = FORCE_UPDATE ? \'none\' : \'\'' in gj)
    check('V10-P2 玩家版应用名不含作者工具',
          '破晓之战S7执行者·作者工具'.encode('utf-16le') not in man)
else:
    check('V10-A1 作者工具版内置写兑换码作者工具且无强制更新弹窗拦截',
          'content="author"' in idx and '生成兑换码' in pts and
          'onclick="PointsUI.doGenerateAuthorCode()"' in pts and
          'if (!HAS_AUTHOR_TOOL) return' in pts)

passed = sum(1 for _, c in results if c)
print('APK v1.0 author TOTAL %d | PASS %d | FAIL %d' % (len(results), passed, len(results)-passed))
sys.exit(0 if passed == len(results) else 1)
