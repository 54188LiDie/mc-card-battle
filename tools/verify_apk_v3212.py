# -*- coding: utf-8 -*-
"""v32.12 APK 验证：召唤分身不再自动弹出控制栏（提示+点击进入）+ 分身事件归属校验；含 v32.10/32.9~32.2 回归"""
import zipfile, sys, re

APK = r'C:\Users\admin\WorkBuddy\2026-06-25-10-42-17\破晓之战S5虚拟之战赛季-v32.12.apk'
z = zipfile.ZipFile(APK)

def read(n):
    return z.read('assets/public/' + n).decode('utf-8', 'ignore')

gm = read('js/game.js')
ls = read('js/local-server.js')
sw = read('sw.js')
idx = read('index.html')
css = read('css/board.css')
sty = read('css/style.css')

results = []
def check(name, cond, detail=''):
    results.append((name, cond, detail))
    print(('PASS' if cond else 'FAIL') + ' | ' + name + (' | ' + detail if detail else ''))

# --- 版本号 ---
check('SW缓存bump v1.3.21', "mc-card-battle-v1.3.21" in sw)
check('index脚本版本v=34', 'js/local-server.js?v=34' in idx and 'js/game.js?v=34' in idx)
check('board.css版本v=37', 'css/board.css?v=37' in idx)

# ===== v32.12 召唤不再自动弹控制栏 =====
check('V1 JS 召唤后不再自动进入操控(改为提示+点击分身)', '不再自动弹出控制栏' in gm and '分身已就位——点击分身即可进入操控' in gm)
check('V2 JS 分身可操控提示接入渲染(clone-enterable)', 'clone-enterable' in gm and 'clone-enter-hint' in gm)
check('V3 CSS 可操控提示样式(脉冲光圈+标签)', '.clone-enter-hint' in css and '.illusion-clone-unit.clone-enterable' in css and 'cloneEnterRing' in css)
check('V4 JS 分身事件归属校验(clone_controlled 刷新)', '仅当事件来自我当前操控的那个分身时才刷新' in gm)
check('V5 JS 重复 clone_merged 死代码已清理', gm.count("case 'clone_merged':") == 1)
check('V6 JS 进/出操控刷新棋子(提示即时消失/恢复)', '进入操控后隐藏分身' in gm and '退出操控后恢复分身' in gm)

# ===== v32.11 面板生命周期 + UI 优化 =====
check('M1 JS 消耗性技能用后自动关闭(位移/斩杀)', '位移属消耗性技能' in gm and '斩杀属消耗性技能' in gm)
check('M2 JS 控制一段用后关闭并提示接二段', '已发动【控制】；如需接二段斩杀' in gm)
check('M3 JS 点本体=退出分身操控(不再误发攻击)', '点击自己（本体）= 退出分身操控' in gm)
check('M4 JS 本体操作前退出(useSkill/setActionMode/onCardClick)', '释放本体技能前先退出分身操控' in gm and '切换本体行动模式前先退出分身操控' in gm and '出牌（本体行动）前先退出分身操控' in gm)
check('M5 JS sendCloneAction 守卫(分身没了/非我回合自动退出)', '分身已不可操控' in gm)
check('M6 JS 合体事件 clone_merged 处理(此前面板会残留)', "case 'clone_merged':" in gm and '分身已与本体合体' in gm)
check('M7 CSS 技能按钮双列网格', 'grid-template-columns: repeat(2, minmax(0, 1fr))' in css)
check('M8 CSS 血量条/CD角标/提示行样式', '.ccb-hpbar' in css and '.ccb-cd' in css and '.ccb-tip' in css)
check('M9 JS 面板含血条/CD角标/提示行/退出按钮', "hpbar.className = 'ccb-hpbar'" in gm and "badge.className = 'ccb-cd'" in gm and "tip.className = 'ccb-tip'" in gm and "exitBtn.textContent = '✕退出'" in gm)

# ===== v32.10 分身操控条改版（不遮挡视野） =====
check('N1 CSS 贴右下角(right+bottom 定位, 脱离棋盘中央)', 'env(safe-area-inset-right, 0px)' in css and 'env(safe-area-inset-bottom, 0px)' in css and 'bottom: calc(92px' in css)
check('N2 CSS 半透明 + 背景模糊', 'backdrop-filter: blur(7px)' in css and 'rgba(20, 20, 40, 0.72)' in css)
check('N3 CSS 宽度受限(不再整行横条)', 'width: min(58vw, 206px)' in css)
check('N4 CSS 收起态样式 #clone-control-bar.collapsed', '#clone-control-bar.collapsed' in css)
check('N5 CSS 结构类 ccb-head/title/meta/skills/btn', all(k in css for k in ['.ccb-head', '.ccb-title', '.ccb-meta', '.ccb-skills', '.ccb-btn']))
check('N6 CSS 窄屏(<380px)进一步压缩', '@media (max-width: 380px)' in css)
check('N7 JS 可收起(折叠状态 + 类切换 + 箭头)', "bar.classList.add('collapsed')" in gm and 'State.cloneBarCollapsed = !State.cloneBarCollapsed;' in gm and "capBtn.textContent = collapsed ? '▸' : '▾';" in gm)
check('N8 JS 收起时隐藏技能按钮行', 'if (isMyTurn && !collapsed) {' in gm)
check('N9 JS 分身阵亡/非我方回合自动清理控制条', '分身阵亡/消失或已非我方回合' in gm and "s.type === 'illusion_clone'" in gm)
check('N10 JS 旧居中定位已移除(left:50% + bottom:120px)', 'left:50%;transform:translateX(-50%);bottom:120px;z-index:960' not in gm)

# ===== v32.9 修复（回归） =====
_oc = gm[gm.index('function onCellClick(x, y)'):]
_oc = _oc[:_oc.index('function onPieceClick')]
check('A1 onCellClick 地块白名单含 illusion_clone', "State.skillTargetId === 'illusion_clone'" in _oc)
check('A2 onCellClick 仍含既有地块技能(dragon_breath/blink_teleport)', "State.skillTargetId === 'dragon_breath'" in _oc and "State.skillTargetId === 'blink_teleport'" in _oc)
check('B1 skillIcons 含幻术师四技能', "'illusion_clone': '🎭'" in gm and "'illusion_arrow': '🏹'" in gm and "'soul_recoil': '💨'" in gm and "'illusion_space': '🌌'" in gm)
check('B2 skillNames 含幻术师四技能', "'illusion_clone': '幻术分身'" in gm and "'illusion_arrow': '幻术之箭'" in gm and "'soul_recoil': '回魂'" in gm and "'illusion_space': '幻术空间'" in gm)
check('C1 onPieceClick 单体技能守卫含 illusion_arrow/soul_recoil', "'illusion_arrow', 'soul_recoil'" in gm)
check('D1 特效 switch 含 illusion_clone', "case 'illusion_clone':" in gm)
check('D2 特效 switch 含 illusion_space', "case 'illusion_space':" in gm)
check('D3 特效 switch 含 illusion_arrow/soul_recoil', "case 'illusion_arrow':" in gm and "case 'soul_recoil':" in gm)

# ===== v32.8 幻术师（回归主体） =====
check('D1b 幻术师定义 攻5/血35/距3/甲2', re.search(r"'illusionist': \{ id: 'illusionist', name: '幻术师'.*?hp: 35, maxHp: 35, attack: 5.*?attackRange: 3.*?armor: 2", ls, re.S) is not None)
check('D2b 四技能 id+CD', re.search(r"id: 'illusion_clone', name: '幻术分身', cd: 3", ls) and re.search(r"id: 'illusion_arrow', name: '幻术之箭', cd: 2", ls) and re.search(r"id: 'soul_recoil', name: '回魂', cd: 2", ls) and re.search(r"id: 'illusion_space', name: '幻术空间', cd: 5", ls))
check('D3b 商店上架 幻术师(刺客)', re.search(r"price: 250.{0,80}class: '刺客'", ls) is not None)
check('D4b AI 池含 illusionist', "'illusionist'" in ls.split('AI_CHAR_POOL = [')[1][:400])
check('E1 handleCloneSkill 定义', 'function handleCloneSkill(room, player, data) {' in ls)
check('E2 分身技能CD白名单', "['merge_back', 'swap_pos', 'clone_stun', 'clone_blink']" in ls)
check('E3 二段斩杀线 7%', 'target.maxHp * 0.07' in ls)
check('E4 复制分身3大回合到期', 'state.turn - s.bornTurn >= 3' in ls)
check('E5 丝线伤害 dealThreadDamage', 'function dealThreadDamage(' in ls and '丝线扯伤' in ls)
check('E6 幻术空间免死 effect + 免死分支', "{ type: 'illusion_space', duration: 3, deathSaveUsed: false" in ls and "e.type === 'illusion_space' && !e.deathSaveUsed" in ls)
check('E7 恼鬼 CD 改为 3', re.search(r"id: 'vexes', name: '恼鬼', cd: 3", ls) is not None)
check('E8 召唤物每小回合行动(两处调用)', 'processSummonsAtTurnStart(room, state, endingPlayer)' in ls and 'processSummonsAtTurnStart(room, state, nextPlayer)' in ls)
check('F1 主渲染循环调 renderCloneThreads', 'renderCloneThreads();' in gm and 'function renderCloneThreads()' in gm)
check('F2 本体紫色 space-master', "'space-master' : ''" in gm)
check('F3 分身蓝色 clone-space-on', "spaceOn ? ' clone-space-on' : ''" in gm)
check('F4 分身控制条 clone-control-bar', "bar.id = 'clone-control-bar'" in gm)
check('F5 长按复制弹窗 showCloneCopyModal', 'function showCloneCopyModal()' in gm and "ability.id === 'illusion_clone' ? showCloneCopyModal : null" in gm)
check('F6 v32.12：召唤事件只提示不自动进操控(clone_summoned 无 enterCloneControl 调用)', "case 'clone_summoned':" in gm and 'enterCloneControl(d.summonId)' not in gm)
check('F7 僵尸手动控制已移除(无 zombieControlId)', 'zombieControlId' not in gm)
check('G1 CSS 丝线层+流动动画', '#clone-thread-layer' in css and 'cloneThreadFlow' in css)
check('G2 CSS 本体/分身粒子特效', 'spaceMasterOrbit' in css and 'cloneSpaceJump' in css)

# ===== v32.7 回归 =====
check('回归v327: killedLawEnergies 已声明', 'const killedLawEnergies = [];' in ls)
check('回归v327: 龙无敌按场上法能判定', "return (state.summons || []).some(s => s.type === 'law_energy' && s.hp > 0);" in ls and "target.characterId !== 'execution_dragon') return false" in ls)
check('回归v327: 变身龙技能前端注册', "State.skillTargetId === 'dragon_breath'" in gm and "skillId === 'dragon_charge'" in gm)
check('回归v327: AI 出牌6秒', "return (player && player.isAI) ? 6000 : TURN_TIME_LIMIT;" in ls)
check('回归v327: 村庄自选AI队友', 'aiAllies' in ls and 'function showVillageTeamModal()' in gm)
check('回归v327: 召唤体智能化 collectEnemyTargets', 'const collectEnemyTargets = (out) => {' in ls)
check('回归v327: boss立即开始二次确认', "modal.id = 'force-start-modal';" in gm and '确认开局（' in gm)

# ===== v32.6 回归 =====
check('回归v326: 普攻高亮白名单含 zombie/law_energy', "s.type !== 'zombie'" in gm and "s.type !== 'law_energy'" in gm)
check('回归v326: 结算按 realPlayers.length===1', 'const isSoloHumanGame = realPlayers.length === 1;' in ls)
check('回归v326: 阵亡观战 spectateAfterDeath', 'window.spectateAfterDeath = function() {' in gm)
check('回归v326: 棋盘签名 computeBoardSignature', 'function computeBoardSignature(' in ls)
check('回归v326: 跳字层上限40', 'layer.childElementCount >= 40' in gm)

# ===== v32.5 / v32.4 回归 =====
check('回归v325: isAllySummon helper', 'function isAllySummon(state, player, summon) {' in ls)
check('回归v325: AI 召唤物过滤用 isAllySummon(>=4处)', ls.count('isAllySummon(state, aiPlayer, s)') >= 4)
check('回归v325: 作弊码 终焉之力', 'function applyDragonForceCheat(room, player) {' in ls and "'终焉之力'" in ls)
check('回归v324: 巫妖王定义', re.search(r"'twilight_lich': \{ id: 'twilight_lich'.*?hp: 60, maxHp: 60, attack: 3.*?attackRange: 2.*?armor: 4", ls, re.S) is not None)
check('回归v324: 服务端 handleControlZombie 保留', 'function handleControlZombie(room, player, data) {' in ls)
check('回归v324: 召唤物快照 moveUsed/attackUsed/moveRange', 'moveUsed: !!s.moveUsed' in ls and 'attackUsed: !!s.attackUsed' in ls)
check('回归v324: 僵尸贴图', 'images/zombie.jpg' in gm)

# ===== v32.3 / v32.2 回归 =====
check('回归v323: 执行之龙两阶段(400/17/15)', "phaseStats = { hp: 400, attack: 17, armor: 15" in ls)
check('回归v323: 无名之地(CD7)', re.search(r"id: 'nameless_domain', name: '无名之地', cd: 7", ls) is not None)
check('回归v323: 李蝶4号', re.search(r"id: 'lidie4'.*?hp: 44, maxHp: 44, attack: 5", ls, re.S) is not None)
check('回归v322: 兑换码', "'ld7891'" in ls and "'ld0925'" in ls and "'ld05'" in ls and "'a营666'" in ls)

# --- 资源 ---
check('资源: 贴图 illusionist.jpg 打包', 'assets/public/images/illusionist.jpg' in z.namelist())
check('资源: 贴图 illusion_clone.jpg 打包', 'assets/public/images/illusion_clone.jpg' in z.namelist())
check('资源: 贴图 zombie.jpg 打包', 'assets/public/images/zombie.jpg' in z.namelist())

fails = [r for r in results if not r[1]]
print('===== 结果: %d/%d PASS =====' % (len(results) - len(fails), len(results)))
sys.exit(1 if fails else 0)
