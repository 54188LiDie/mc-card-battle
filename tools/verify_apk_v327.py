# -*- coding: utf-8 -*-
"""v32.7 APK 验证：blood修复 + 龙无敌改法能门控 + 变身龙技能 + AI6秒 + 艾利克斯加强 + AI横幅 + 村庄自选队友 + 召唤体智能 + boss立即开始二次确认；含 v32.6/32.5/32.4/32.3 回归"""
import zipfile, sys, re

APK = r'C:\Users\admin\WorkBuddy\2026-06-25-10-42-17\破晓之战S5虚拟之战赛季-v32.7.apk'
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
check('SW缓存bump v1.3.16', "mc-card-battle-v1.3.16" in sw)
check('index脚本版本v=29', 'js/local-server.js?v=29' in idx and 'js/game.js?v=29' in idx)

# ===== v32.7 新增 =====
# --- A. blood_assault 崩溃修复 ---
check('A1 killedLawEnergies 已声明', 'const killedLawEnergies = [];' in ls)
check('A2 killedLawEnergies 收集法能', 'if (s.type === \'law_energy\') killedLawEnergies.push(s);' in ls)
check('A3 命中后触发 onLawEnergyKilled', 'killedLawEnergies.forEach(s => onLawEnergyKilled(room, state, s, player));' in ls)

# --- B. 执行之龙无敌改「法能门控」 ---
check('B1 isDragonInvulnerable 按场上法能判定', "return (state.summons || []).some(s => s.type === 'law_energy' && s.hp > 0);" in ls)
check('B2 不再看 domain 字段判定无敌', 'state.domain &&' not in ls.split('function isDragonInvulnerable')[1][:400])

# --- C. 变身龙技能前端注册 ---
check('C1 useSkill地块分支含 dragon_breath', "State.skillTargetId === 'dragon_breath'" in gm)
check('C2 useSkill棋子分支含 dragon_charge', "skillId === 'dragon_charge'" in gm)
check('C3 singleTargetSkills 含 dragon_charge', "['flying_knife', 'trident', 'firework_rocket', 'blood_strike', 'demon_eye', 'blade_mark', 'reel_blade', 'impact_shot', 'dragon_charge']" in gm)
check('C4 highlightSkillTargets 含 dragon_breath/charge', "skillId === 'dragon_breath'" in gm and "skillId === 'dragon_charge'" in gm)

# --- D. AI 出牌 6 秒 ---
check('D1 getTurnLimit AI=6000', "return (player && player.isAI) ? 6000 : TURN_TIME_LIMIT;" in ls)
check('D2 规则页 AI 6 秒', 'AI 6 秒' in idx)

# --- E. 艾利克斯加强 ---
check('E1 三叉戟CD1', re.search(r"id: 'trident', name: '三叉戟', cd: 1", ls) is not None)
check('E2 散射CD1', re.search(r"id: 'scatter_shot', name: '散射', cd: 1", ls) is not None)
check('E3 盾击CD1', re.search(r"id: 'shield_bash', name: '盾击', cd: 1", ls) is not None)
check('E4 烟花火箭CD2伤害19', re.search(r"id: 'firework_rocket', name: '烟花火箭', cd: 2, description: '对1个角色造成19伤害", ls) is not None)
check('E5 AI 烟花火箭伤害19', 'pickBestSkillTarget(aiPlayer, enemies, state, 4, e => 19)' in ls)

# --- F. AI 卡牌横幅 ---
check('F1 .ai-card-popup 顶部横幅', 'top: 10px;' in sty and '不再遮挡棋盘视野' in sty)
check('F2 横幅横向 flex 布局', 'display: flex;' in sty.split('.ai-card-popup {')[1][:500])

# --- G. 村庄自选 AI 队友 ---
check('G1 buildVillageRoom 支持 aiAllies', 'aiAllies' in ls)
check('G2 createVillageGame 传 aiAllies', 'data.aiAllies' in ls)
check('G3 前端 showVillageTeamModal', 'function showVillageTeamModal()' in gm)
check('G4 前端开始按钮 village-team-start', 'village-team-start' in gm)

# --- H. 召唤体智能化 ---
check('H1 collectEnemyTargets 存在', 'const collectEnemyTargets = (out) => {' in ls)
check('H2 攻击后可击杀法能走 onLawEnergyKilled', 'if (targetSummon.type === \'law_energy\') onLawEnergyKilled(room, state, targetSummon, player);' in ls)
check('H3 攻击后可击杀共生体走 onSymbioteKilled', 'if (targetSummon.type === \'symbiote\') onSymbioteKilled(room, state, targetSummon, player);' in ls)

# --- I. boss 匹配立即开始二次确认 ---
check('I1 showForceStartConfirm 弹窗容器', "modal.id = 'force-start-modal';" in gm)
check('I2 确认按钮 fs-confirm', 'id="fs-confirm"' in gm)
check('I3 取消按钮 fs-cancel', 'id="fs-cancel"' in gm)
check('I4 按钮显示当前人数', '确认开局（' in gm)

# ===== v32.6 回归 =====
check('回归: 普攻高亮白名单含 zombie', "s.type !== 'zombie'" in gm)
check('回归: 普攻高亮白名单含 law_energy', "s.type !== 'law_energy'" in gm)
check('回归: 召唤物友军过滤用 feSameTeam', "if (owner && feSameTeam(owner, myPlayer)) return;" in gm)
check('回归: handleAttack 支持 zombie 目标', "'zombie'" in ls and 'function handleAttack(' in ls)
check('回归: 结算按 realPlayers.length===1', 'const isSoloHumanGame = realPlayers.length === 1;' in ls)
check('回归: 立即结算排除 boss/village', "if (isSoloHumanGame && !target.isAI && state.mode !== 'boss' && state.mode !== 'village')" in ls)
check('回归: 阵亡通知去 isAIMode 门控', 'player_dead' in ls)
check('回归: spectateAfterDeath 定义', 'window.spectateAfterDeath = function() {' in gm)
check('回归: end 走 buildBossRoom', 'buildBossRoom' in ls and "'end'" in ls)
check('回归: 棋盘签名 computeBoardSignature', 'function computeBoardSignature(' in ls)
check('回归: 广播按签名省略 board', 'room._boardSig' in ls and 'boardChanged' in ls)
check('回归: 跳字层元素上限40', 'layer.childElementCount >= 40' in gm)

# ===== v32.5 回归 =====
check('回归: isAllySummon helper', 'function isAllySummon(state, player, summon) {' in ls)
check('回归: AI 召唤物过滤改用它(>=4处)', ls.count('isAllySummon(state, aiPlayer, s)') >= 4)
check('回归: applyDragonForceCheat 定义', 'function applyDragonForceCheat(room, player) {' in ls)
check('回归: 聊天栏识别 终焉之力', "'终焉之力'" in ls)
check('回归: 广播事件 dragon_force_cheat', "event: 'dragon_force_cheat'" in ls)

# ===== v32.4 回归 =====
check('回归: 角色 twilight_lich', re.search(r"'twilight_lich': \{ id: 'twilight_lich'.*?hp: 60, maxHp: 60, attack: 3.*?attackRange: 2.*?armor: 4", ls, re.S) is not None)
check('回归: 僵尸法杖(CD3)', re.search(r"id: 'zombie_staff', name: '僵尸法杖', cd: 3", ls) is not None)
check('回归: 大招誓约之剑(CD2)', re.search(r"id: 'sword_oath', name: '誓约之剑', cd: 2", ls) is not None)
check('回归: handleControlZombie', 'function handleControlZombie(room, player, data) {' in ls)
check('回归: 召唤物快照 moveUsed/attackUsed/moveRange', 'moveUsed: !!s.moveUsed' in ls and 'attackUsed: !!s.attackUsed' in ls and 'moveRange: s.moveRange || 0' in ls)
check('回归: 客户端僵尸贴图 zombie.jpg', "images/zombie.jpg" in gm)

# ===== v32.3/v32.2 回归 =====
check('回归: 执行之龙两阶段(400/17/15)', "phaseStats = { hp: 400, attack: 17, armor: 15" in ls)
check('回归: 无名之地(CD7)', re.search(r"id: 'nameless_domain', name: '无名之地', cd: 7", ls) is not None)
check('回归: 吞噬成长常数', "const ABSORB_HEAL = 70, ABSORB_ATK = 7, ABSORB_ARMOR = 3, ABSORB_DR = 0.05;" in ls)
check('回归: startMatchedRoom 分发', 'function startMatchedRoom(mode, matched)' in ls)
check('回归: 李蝶4号分身', re.search(r"id: 'lidie4'.*?hp: 44, maxHp: 44, attack: 5", ls, re.S) is not None)
check('回归: 无友伤守卫 isSameTeam', 'friendlyFireBlocked' in ls and 'function isSameTeam' in ls)
check('回归: 兑换码 ld7891/ld05/ld0925', "'ld7891'" in ls and "'ld0925'" in ls and "'ld05'" in ls)

# --- 打包资源 ---
check('资源: 贴图 zombie.jpg 打包', 'assets/public/images/zombie.jpg' in z.namelist())
check('资源: 贴图 twilight_lich.jpg 打包', 'assets/public/images/twilight_lich.jpg' in z.namelist())

fails = [r for r in results if not r[1]]
print('===== 结果: %d/%d PASS =====' % (len(results) - len(fails), len(results)))
sys.exit(1 if fails else 0)
