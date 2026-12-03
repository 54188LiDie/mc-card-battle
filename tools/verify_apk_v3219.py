# -*- coding: utf-8 -*-
"""v32.19 APK 验证：终极进化支持 1v1/2v2/4人乱斗 + 装备每局限购一次；含 v32.18/v32.17/v32.16 回归"""
import zipfile, sys

APK = r'C:\Users\admin\WorkBuddy\2026-06-25-10-42-17\破晓之战S5虚拟之战赛季-v32.19.apk'
z = zipfile.ZipFile(APK)

def read(n):
    return z.read('assets/public/' + n).decode('utf-8', 'ignore')

gm = read('js/game.js')
ls = read('js/local-server.js')
sw = read('sw.js')
idx = read('index.html')
names = z.namelist()

results = []
def check(name, cond, detail=''):
    results.append((name, cond, detail))
    print(('PASS' if cond else 'FAIL') + ' | ' + name + (' | ' + detail if detail else ''))

# --- 版本号 ---
check('SW缓存bump v1.3.28', "mc-card-battle-v1.3.28" in sw)
check('index脚本版本 v=39/v=41', 'js/local-server.js?v=39' in idx and 'js/game.js?v=41' in idx)
check('APK版本命名 v32.19', 'v32.19' in APK)

# ===== v32.19 终极进化多模式 =====
check('A1 服务端 evoMode 读取', "const evoMode = isEvolution ? (room.evolutionMode || '1v1') : null;" in ls)
check('A2 三布局出生点(2v2/ffa)', "evoMode === '2v2'" in ls and "evoMode === 'ffa'" in ls)
check('A3 队伍分配(进化2v2:i<2?0:1)', "team: isVillage ? vTeam : (isEvolution ? (evoMode === '2v2' ? (i < 2 ? 0 : 1) : i)" in ls)
check('A4 state.evolutionMode', "evolutionMode: isEvolution ? (room.evolutionMode || '1v1') : null," in ls)
check('A5 createAIGame 读取 evolutionMode', "const evolutionMode = (mode === 'evolution') ? (data.evolutionMode || '1v1') : null;" in ls)
check('A6 aiCount 按子模式', "(mode === 'evolution' ? (evolutionMode === '1v1' ? 1 : 3) : 3)" in ls)
check('A7 room.evolutionMode 传递', "\n    evolutionMode,\n" in ls)
check('A8 game_start 带 evolutionMode', "evolutionMode: room.state.evolutionMode || null," in ls)
check('A9 isSameTeam 含进化2v2', "|| (state.mode === 'evolution' && state.evolutionMode === '2v2')) return a.team !== undefined && a.team === b.team;" in ls)
check('A10 胜负判定含进化2v2(x2)', ls.count("state.mode === '2v2' || (state.mode === 'evolution' && state.evolutionMode === '2v2')") >= 2)

# ===== v32.19 装备限购一次 =====
check('B1 装备 once 标记(4件)', "cost: 1, desc: '攻击力+3', once: true" in ls and "cost: 3, desc: '攻击力+7', once: true" in ls and "cost: 3, desc: '护甲+4', once: true" in ls and "cost: 5, desc: '护甲+6，且每回合获得10护盾', once: true" in ls)
check('B2 消耗品不限购', "cost: 1, desc: '获得一张末影珍珠卡牌' }" in ls and "cost: 2, desc: '获得一张TNT卡牌' }" in ls)
check('B3 限购校验', "if (item.once && player.evolutionBought.includes(data.itemId))" in ls and '每局只能购买一次' in ls)
check('B4 记录已购', "if (!player.evolutionBought.includes(data.itemId)) player.evolutionBought.push(data.itemId);" in ls)
check('B5 AI购物 respect once', "!owned.includes('diamond_armor')" in ls and "!owned.includes('iron_sword')" in ls)
check('B6 快照含 evolutionBought(2处)', ls.count("evolutionBought: gp.evolutionBought || [],") == 2 and "evolutionBought: []," in ls)
check('B7 测试钩子 isSameTeam', "isSameTeam: isSameTeam" in ls)

# ===== 前端 =====
check('G1 State.evolutionMode 默认', "evolutionMode: '1v1', // v32.19" in gm)
check('G2 selectMode 路由进化', "showScreen('evolution-mode-select'); // v32.19" in gm and gm.count("showScreen('evolution-mode-select'); // v32.19") == 2)
check('G3 selectEvolutionMode', "window.selectEvolutionMode = function" in gm)
check('G4 startGame/quickRestart 带 evolutionMode', gm.count("evolutionMode: State.selectedMode === 'evolution'") >= 2)
check('G5 onGameStart 存 evolutionMode', "evolutionMode: data.evolutionMode || null" in gm)
check('G6 feTeamMode + feSameTeam', "function feTeamMode()" in gm and "return m === '2v2' || (m === 'evolution' && State.game.evolutionMode === '2v2');" in gm)
check('G7 商店客户端 once + 已购买', "cost: 1, desc: '攻击力+3', once: true" in gm and '已购买' in gm and '该装备每局只能购买一次' in gm)
check('G8 feTeamMode 用于 isEnemy', "!(feTeamMode() && p.team ===" in gm)

check('H1 对局规模选择屏', 'id="evolution-mode-select"' in idx)
check('H2 三子模式入口', "selectEvolutionMode('1v1'" in idx and "selectEvolutionMode('2v2'" in idx and "selectEvolutionMode('ffa'" in idx)
check('H3 进化卡文案更新', 'v32.19新玩法' in idx)

# ===== v32.18 回归（刹技能选目标修复） =====
check('回归v3218: useSkill 目标棋子分支含合金弯刀/横踢', "skillId === 'alloy_blade' || skillId === 'round_kick' || (skillId === 'arrow_ult'" in gm)
check('回归v3218: 提示名', "skillId === 'alloy_blade' ? '合金弯刀'" in gm and "skillId === 'round_kick' ? '横踢打击'" in gm)

# ===== v32.17 回归（刹角色） =====
check('回归v3217: 刹角色定义', "id: 'sha', name: '刹', rarity: 'epic'" in ls and "class: '刺客'" in ls)
check('回归v3217: 觉醒自动触发', "target.characterId === 'sha' && (target.rage || 0) >= 1" in ls)
check('回归v3217: damageAmp 钩子', "damage = Math.max(1, Math.round(damage * (1 + attacker.damageAmp)));" in ls)
check('回归v3217: 三连击', "nextPlayer.shaAttacksLeft = 3;" in ls)
check('回归v3217: 连斩波次', "resolveBladeDanceWave(room, state, player, 1);" in ls)
check('回归v3217: 大招视频', "playUltimateVideo('videos/sha_awaken.mp4'" in gm)

# ===== v32.16 回归 =====
check('回归v3216: 金锭固定卡组', "['golden_apple', 'heal_potion_1', 'block', 'tnt', 'gold_ingot']" in ls)
check('回归v3216: 蓄力上限4层', '蓄力已达上限（4层）' in ls)
check('回归v3216: 蛛网首回合锁', "{ type: 'disable_skill', duration: 1, firstTurnLock: true }" in ls)
check('回归v3216: 末影飞雷神3次免疫', 'target.counterCharges > 3' in ls)
check('回归v3216: 召唤物可被技能攻击', 'function findUnitTarget(state, id, byPlayer)' in ls)

# ===== 更早版本关键回归 =====
check('回归v3215: 分身自动接管', 'function autoEnterCloneControlIfAny(ev) {' in gm)
check('回归: isAllySummon', 'function isAllySummon(state, player, summon) {' in ls)
check('回归: 兑换码', "'ld7891'" in ls and "'ld0925'" in ls and "'a营666'" in ls)
check('回归: BOSS排最后', 'isBossMode ? (i < 4 ? 0 : 1) : i' in ls)
check('回归: 资源贴图', 'assets/public/images/sha.jpg' in names and 'assets/public/videos/sha_awaken.mp4' in names)

fails = [r for r in results if not r[1]]
print('===== 结果: %d/%d PASS =====' % (len(results) - len(fails), len(results)))
sys.exit(1 if fails else 0)
