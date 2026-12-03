# -*- coding: utf-8 -*-
"""v32.24 修正 APK 内容验证：zipfile 解 APK 内 assets 做关键点断言
覆盖：终极进化每回合+1金锭 / 金锭牌15→20 / 白昼力量药水技伤+50% / 剑气层数显示 /
      时停易伤2大回合 / 巫妖王血57护盾10 + 全量回归
"""
import zipfile, re, sys, os

APK = r'C:\Users\admin\WorkBuddy\2026-06-25-10-42-17\mobile-app\android\app\build\outputs\apk\debug\app-debug.apk'
if not os.path.exists(APK):
    APK = r'C:\Users\admin\WorkBuddy\2026-06-25-10-42-17\破晓之战S5虚拟之战赛季-v32.24.apk'

results = []
def report(name, ok, detail=''):
    results.append(ok)
    print(('PASS' if ok else 'FAIL') + ' | ' + name + ((' | ' + detail) if detail else ''))

z = zipfile.ZipFile(APK)
P = 'assets/public/'
def rd(p):
    return z.read(P + p).decode('utf-8', 'ignore')

idx = rd('index.html')
sw = rd('sw.js')
ls = rd('js/local-server.js')
gs = rd('js/game.js')
au = rd('js/audio.js')

def B(x):
    return bool(x)

# ============ 版本 ============
report('V01 版本号 index (game?v=46 / local-server?v=44)',
       'js/game.js?v=46' in idx and 'js/local-server.js?v=44' in idx)
report('V02 Service Worker v1.3.33', "CACHE_NAME = 'mc-card-battle-v1.3.33'" in sw)

# ============ 1. 终极进化每回合 +1 金锭 ============
report('V03 金锭发放函数 grantEvolutionTurnGold（仅 evolution 模式）',
       'function grantEvolutionTurnGold(room, state, player, silent)' in ls
       and "state.mode !== 'evolution'" in ls)
report('V04 回合开始自动 +1 金锭',
       B(re.search(r'v32\.24 终极进化：每回合开始时自动获得1枚金锭[\s\S]{0,160}grantEvolutionTurnGold\(room, state, nextPlayer, false\)', ls)))
report('V05 开局先手 +1 金锭（startGame 静默发放）',
       B(re.search(r'room\.state = createGameState\(room\)[\s\S]{0,800}grantEvolutionTurnGold\(room, room\.state, firstPlayer, true\)', ls)))
report('V06 额外回合（生命之契）+1 金锭',
       B(re.search(r'额外回合同样自动\+1金锭[\s\S]{0,160}grantEvolutionTurnGold\(room, state, endingPlayer, false\)', ls)))
report('V07 金锭事件广播 gold_gained(turn_start)',
       "source: 'turn_start'" in ls)

# ============ 2. 金锭牌 15 → 20 ============
report('V08 金锭牌注入 20 张（原 15）',
       B(re.search(r'if \(isEvolution\) \{[\s\S]{0,400}for \(let i = 0; i < 20; i\+\+\)', ls))
       and 'i < 20' in ls)
report('V09 金锭卡定义仍在（+1金锭）',
       "id: 'gold_ingot', name: '金锭'" in ls and 'player.gold = (player.gold || 0) + 1;' in ls)

# ============ 3. 白昼力量药水增强技能伤害 ============
report('V10 力量药水：白昼额外 +50% 技能伤害',
       B(re.search(r"else if \(card\.id === 'strength_potion'\)[\s\S]{0,600}target\.characterId === 'baizhou'[\s\S]{0,240}target\.potionSkillMult = \(target\.potionSkillMult \|\| 1\) \* 1\.5;", ls)))
report('V11 applyDamage：技能伤害 = 升级倍率 × 药水倍率',
       B(re.search(r'attacker\.__skillDamageActive\) \{[\s\S]{0,260}let sdm = attacker\.skillDamageMult \|\| 1;[\s\S]{0,180}sdm \*= \(attacker\.potionSkillMult \|\| 1\);', ls)))
report('V12 potionSkillMult 初始化 + 快照 2 处',
       'potionSkillMult: 1,' in ls and ls.count('potionSkillMult: gp.potionSkillMult || 1,') == 2)

# ============ 4. 剑气层数显示 ============
report('V13 前端状态栏常显剑气层数',
       B(re.search(r"if \(\(p\.swordQi \|\| 0\) > 0\) \{\s*chips\.push\(\{ icon: '⚡', text: '剑气' \+ p\.swordQi", gs)))
report('V14 前端时停清空剑气提示',
       "showSkillFloatText(t.id, '⚡剑气清空', 'skill-damage')" in gs)

# ============ 5. 时停易伤 2 个大回合 ============
report('V15 大回合计数 turnProgress（初始化 + 轮转+1）',
       'turnProgress: 0,' in ls
       and 'state.turnProgress = (typeof state.turnProgress === \'number\') ? state.turnProgress + 1 : 1;' in ls)
report('V16 时停易伤标记 source/lastTickTurn',
       "type: 'vulnerable', ampPct: 0.1, duration: 2, source: 'time_stop', lastTickTurn: state.turnProgress" in ls)
report('V17 时停易伤按大回合递减（同轮不扣）',
       "e.source === 'time_stop' && state.turnProgress !== undefined" in ls
       and 'if (state.turnProgress !== e.lastTickTurn) {\r\n            e.lastTickTurn = state.turnProgress;\r\n            e.duration--;' in ls
       and '// 同一大回合内不递减' in ls)
report('V18 技能描述同步「2个大回合」',
       '持续2个大回合' in ls)

# ============ 6. 巫妖王 血57 / 护盾10 ============
report('V19 巫妖王角色定义 hp/maxHp 57',
       B(re.search(r"'twilight_lich': \{[\s\S]{0,260}hp: 57, maxHp: 57", ls)))
report('V20 护盾法杖 10 点（常量 + 描述）',
       'const LICH_SHIELD_AMOUNT = 10;' in ls
       and "id: 'shield_staff', name: '护盾法杖', cd: 2, description: '为2格内所有友军（含自己）各施加10点护盾'" in ls)
report('V21 巫妖王商店条目 hp57 + 护盾10',
       'name: \'暮色巫妖王\', rarity: \'epic\', icon: \'👑\', price: 250' in ls
       and '护盾法杖(2格全体友军各+10盾)' in ls)
report('V22 帮助文档同步（57血 / 10护盾）',
       '攻 3 / 血 57 / 防 4' in idx and '各施加 <b>10</b> 点护盾' in idx)

# ============ 全量回归 ============
report('V23 回归：白昼四技能 + 时停',
       "id: 'alloy_dagger', name: '合金匕首', cd: 3" in ls
       and "id: 'fishing_rod', name: '鱼竿', cd: 3" in ls
       and "id: 'slash_strike', name: '斩击', cd: 5" in ls
       and "id: 'time_stop', name: '时停'" in ls)
report('V24 回归：刹角色与觉醒视频', "'sha': { id: 'sha', name: '刹'" in ls and 'sha_awaken.mp4' in gs)
report('V25 回归：BGM 系统', 'BGM_LIB' in au and 'bgm_battle' in au)
report('V26 回归：AI 寻路 findPathStep / findWanderMove',
       'function findPathStep' in ls and 'function findWanderMove' in ls)
report('V27 回归：蓄力上限 4', 'const CHARGE_MAX_LEVEL = 4;' in ls)
report('V28 回归：终极进化商店 + 限购',
       'EVOLUTION_SHOP_ITEMS' in ls and 'evolutionBought' in ls)
report('V29 回归：音效采样库', 'SAMPLE_LIB' in au)
report('V30 回归：白昼贴图 + 大招视频已打包',
       P + 'images/baizhou.jpg' in z.namelist()
       and z.read(P + 'images/baizhou.jpg')[:3] == b'\xff\xd8\xff'
       and z.read(P + 'videos/baizhou_ult.mp4')[4:8] == b'ftyp')
report('V31 回归：巫妖王贴图', P + 'images/twilight_lich.jpg' in z.namelist())

n = len(results)
print('===== APK VERIFY: %d/%d PASS =====' % (sum(results), n))
sys.exit(0 if all(results) else 1)
