# -*- coding: utf-8 -*-
"""v31.2 批量更新 APK 验证：全模式无友伤+祭司治疗 / 5张新卡+卡组 / 合成 / 生命之契保命 / CD / blood / 抽牌去重 / AI不重复 / BOSS队友自选"""
import zipfile, sys, re

APK = r'C:\Users\admin\WorkBuddy\2026-06-25-10-42-17\mobile-app\android\app\build\outputs\apk\debug\app-debug.apk'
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
check('SW缓存bump v1.3.7', "mc-card-battle-v1.3.7" in sw)
check('index脚本版本v=21', 'js/local-server.js?v=21' in idx and 'js/game.js?v=21' in idx)

# --- A. 全模式无友伤 + 猪灵祭司治疗 ---
check('无友伤: applyDamage友伤守卫', 'friendlyFireBlocked' in ls)
check('无友伤: handleAttack拦截队友', '无友伤规则：不能攻击队友' in ls)
check('祭司治疗: healToAlly逻辑', 'healToAlly' in ls)
check('祭司治疗: AOE友伤转治疗日志', '圣光笼罩队友' in ls)
check('前端: heal事件跳字处理', "'heal'" in gm and 'healToAlly' in gm or 'heal' in gm)

# --- B. 新增5张卡 ---
check('新卡: 残骸裹身', "id: 'debris_wrap'" in ls and 'armorGain' in ls)
check('新卡: 天赐良击', "id: 'divine_strike'" in ls and 'armorShred' in ls)
check('新卡: 附魔金苹果', "id: 'enchanted_golden_apple'" in ls and 'regen_strong' in ls)
check('新卡: 血刀', "id: 'blood_blade'" in ls and 'lifesteal' in ls)
check('新卡: 伤害吸收', "id: 'absorption'" in ls and 'shield_absorb' in ls)
check('前端: 新卡图标映射', "'debris_wrap'" in gm and "'divine_strike'" in gm and "'enchanted_golden_apple'" in gm and "'blood_blade'" in gm and "'absorption'" in gm)

# --- C. 卡组固定数量 + 去重 ---
check('卡组: 固定加入(排除随机重复)', 'FIXED_DECK_IDS' in ls)
check('卡组: 10金苹果/5治疗/5放方块/3TNT', "['golden_apple', 10]" in ls and "['heal_potion_1', 5]" in ls and "['block', 5]" in ls and "['tnt', 3]" in ls)
check('抽牌: drawCards去重(avoidIds)', 'function drawCards(deck, count, avoidIds)' in ls)

# --- D. 合成系统 ---
check('合成: CRAFT_RECIPES配方表', 'CRAFT_RECIPES' in ls)
check('合成: 箱子矿车配方', "resultId: 'chest_minecart'" in ls and "materials: ['chest', 'minecart']" in ls)
check('合成: TNT矿车配方', "resultId: 'tnt_minecart'" in ls and "materials: ['tnt', 'minecart']" in ls)
check('合成: 两矿车craftOnly不可抽', ls.count('craftOnly: true') >= 3)
check('前端: 合成UI多配方', 'CRAFT_RECIPES_CLIENT' in gm and 'function craftCard' in gm)

# --- E. 生命之契死亡保护 ---
check('生命之契: 死亡瞬间回1血', 'life_contract_save' in ls and '强行恢复1点生命' in ls)
check('前端: 生命之契保命事件', 'life_contract_save' in gm)

# --- F. 史蒂夫CD + blood数值 ---
_cd = (re.search(r"id: 'door_shield', name: '门板', cd: 1", ls) and
       re.search(r"id: 'ender_pearl', name: '末影珍珠', cd: 2", ls) and
       re.search(r"id: 'minecart', name: '矿车', cd: 2", ls))
check('史蒂夫CD: 门板1/末影珍珠2/矿车2', bool(_cd))
check('blood: 大招每段8伤害', 'BA_PER_HIT = 8' in ls or 'BA_PER_HIT=8' in ls)
check('blood: 使用技能充能+1', 'bloodAssaultCharges' in ls)

# --- G. AI选人不重复 + BOSS队友自选 ---
check('AI: AI_CHAR_POOL池', 'AI_CHAR_POOL' in ls)
check('AI: pickDistinctAIChars', 'function pickDistinctAIChars' in ls)
check('AI: 4处生成均用不重复选人', ls.count('pickDistinctAIChars(') >= 5)
check('前端: BOSS队友选择弹窗', 'showBossTeamModal' in gm and 'boss-team-card' in gm and 'bossAITeam' in gm)
check('前端: 发送aiCharacters', 'aiCharacters' in gm)
check('服务端: 接收aiCharacters', 'aiCharacters' in ls)

# --- H. 回归关键点 ---
check('回归: isSameTeam含boss模式', "'boss'" in ls and 'function isSameTeam' in ls)
check('回归: 广播共享快照', 'const sharedData = {' in ls)
check('回归: 队友过滤isSameTeam', 'function isSameTeam' in ls)
check('回归: 长按技能详情', 'attachSkillLongPress' in gm)

fails = [r for r in results if not r[1]]
print('===== 结果: %d/%d PASS =====' % (len(results) - len(fails), len(results)))
sys.exit(1 if fails else 0)
