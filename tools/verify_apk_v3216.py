# -*- coding: utf-8 -*-
"""v32.16 APK 验证：召唤物可被技能攻击/蓄力叠层/蛛网黑曜石首回合/末影飞雷神3次免疫/杀+红石/终极进化+局内商店；含 v32.15 回归"""
import zipfile, sys, re

APK = r'C:\Users\admin\WorkBuddy\2026-06-25-10-42-17\破晓之战S5虚拟之战赛季-v32.16.apk'
z = zipfile.ZipFile(APK)

def read(n):
    return z.read('assets/public/' + n).decode('utf-8', 'ignore')

gm = read('js/game.js')
ls = read('js/local-server.js')
sw = read('sw.js')
idx = read('index.html')

results = []
def check(name, cond, detail=''):
    results.append((name, cond, detail))
    print(('PASS' if cond else 'FAIL') + ' | ' + name + (' | ' + detail if detail else ''))

# --- 版本号 ---
check('SW缓存bump v1.3.25', "mc-card-battle-v1.3.25" in sw)
check('index脚本版本 v=36/v=38', 'js/local-server.js?v=36' in idx and 'js/game.js?v=38' in idx)

# ===== v32.16 卡组 =====
check('C1 金锭卡模板', "id: 'gold_ingot', name: '金锭'" in ls)
check('C2 杀+5/红石+5', "[['kill', 5], ['redstone', 5]]" in ls)
check('C3 终极进化15金锭固定注入', 'if (isEvolution) {' in ls and 'i < 15' in ls)
check('C4 金锭不进随机池', "['golden_apple', 'heal_potion_1', 'block', 'tnt', 'gold_ingot']" in ls)
check('C5 金锭使用+1/非进化消散', "player.gold = (player.gold || 0) + 1" in ls and "state.mode !== 'evolution'" in ls)

# ===== v32.16 蓄力叠层 =====
check('D1 基础暴击10%/倍率1.5', 'critRate = 0.10, critMult = 1.5' in ls)
check('D2 蓄力上限4层', '蓄力已达上限（4层）' in ls)
check('D3 每回合1次蓄力', '本回合已蓄力过' in ls)
check('D4 普攻公式 +20%/层', 'let attackCritRate = 0.10 + 0.2 * (player.chargeLevel || 0);' in ls and 'baseDamage = Math.round(baseDamage * (1 + 0.2 * player.chargeLevel));' in ls)
check('D5 前端蓄力按钮4层封顶', '(myPlayer.chargeLevel || 0) >= 4' in gm)

# ===== v32.16 蛛网/黑曜石首回合 + 末影飞雷神 =====
check('E1 蛛网firstTurnLock', "{ type: 'disable_skill', duration: 1, firstTurnLock: true }" in ls)
check('E2 黑曜石firstTurnLock', "{ type: 'obsidian_lock', duration: 1, firstTurnLock: true }" in ls)
check('E3 tick守卫x2', ls.count('firstTurnLock && p !== player') == 2)
check('E4 末影飞雷神3次免疫', 'target.counterCharges > 3' in ls and '已承受3次伤害，免疫本次' in ls)
check('E5 旧普攻拦截已移除', '被攻击2次后闪避下一次攻击' not in ls)

# ===== v32.16 召唤物可被技能攻击 =====
check('F1 findUnitTarget', 'function findUnitTarget(state, id, byPlayer)' in ls)
check('F2 checkDeath召唤物钩子', 'if (target && target.__isSummonUnit)' in ls)
check('F3 技能接入(>=14处)', ls.count('findUnitTarget(state, ') >= 14)
check('F4 前端召唤物技能目标表', 'SKILL_SUMMON_RANGES' in gm and "State.actionMode === 'skill_target_piece'" in gm)

# ===== v32.16 终极进化 =====
check('G1 商店表+升级表', 'const EVOLUTION_SHOP_ITEMS' in ls and 'const EVOLUTION_UPGRADES' in ls)
check('G2 升级5金锭/10级封顶', 'EVOLUTION_UPGRADE_COST = 5' in ls and 'EVOLUTION_MAX_LEVEL = 10' in ls)
check('G3 复活2次', 'isEvolution ? 2 :' in ls)
check('G4 1v1式布局', "(mode === '1v1' || mode === 'evolution') ? 1 :" in ls)
check('G5 handleShopBuy+AI购物', 'function handleShopBuy(room, player, data) {' in ls and 'function aiEvolutionShop' in ls)
check('G6 shop_buy路由', "case 'shop_buy':" in ls)
check('G7 快照含gold/evolLevel', ls.count('hasDiamondArmor') >= 2 and 'skillDamageMult' in ls)
check('G8 技能伤害+50%钩子', '__skillDamageActive' in ls and 'skillDamageMult' in ls)
check('G9 前端商店UI', 'window.openEvolutionShop' in gm and 'EVOLUTION_SHOP_ITEMS_CLIENT' in gm)
check('G10 模式入口+商店按钮', 'data-mode="evolution"' in idx and 'id="btn-shop"' in idx)
check('G11 模式名', "'evolution': '终极进化'" in gm)
check('G12 战绩列表', "key:'evolution'" in gm or "key: 'evolution'" in gm)

# ===== v32.15 回归 =====
check('回归v3215: autoEnterCloneControlIfAny', 'function autoEnterCloneControlIfAny(ev) {' in gm)
check('回归v3215: turn_change自动接管', 'autoEnterCloneControlIfAny(d);' in gm)
check('回归v3215: 独立控制栏已删除', "bar.id = 'clone-control-bar'" not in gm)

# ===== 更早版本关键回归 =====
check('回归: isAllySummon', 'function isAllySummon(state, player, summon) {' in ls)
check('回归: 兑换码', "'ld7891'" in ls and "'ld0925'" in ls and "'a营666'" in ls)
check('回归: BOSS排最后', 'isBossMode ? (i < 4 ? 0 : 1) : i' in ls)
check('回归: 资源贴图', 'assets/public/images/illusionist.jpg' in z.namelist() and 'assets/public/images/zombie.jpg' in z.namelist())

fails = [r for r in results if not r[1]]
print('===== 结果: %d/%d PASS =====' % (len(results) - len(fails), len(results)))
sys.exit(1 if fails else 0)
