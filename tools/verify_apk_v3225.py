# -*- coding: utf-8 -*-
"""v32.25 单挑 AI 索敌优化 APK 内容验证：zipfile 解 APK 内 assets 做关键点断言
覆盖：BFS 真实步数 / 主目标粘性 / 有效伤害折算 / 斩杀判定 / 破盾优先 / 蓄力改步数 / 次目标兜底 + 全量回归
"""
import zipfile, re, sys, os

APK = r'C:\Users\admin\WorkBuddy\2026-06-25-10-42-17\mobile-app\android\app\build\outputs\apk\debug\app-debug.apk'
if not os.path.exists(APK):
    APK = r'C:\Users\admin\WorkBuddy\2026-06-25-10-42-17\破晓之战S5虚拟之战赛季-v32.25.apk'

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
report('V01 版本号 index (local-server?v=45 / game?v=46)',
       'js/local-server.js?v=45' in idx and 'js/game.js?v=46' in idx)
report('V02 Service Worker v1.3.34', "CACHE_NAME = 'mc-card-battle-v1.3.34'" in sw)

# ============ 1. BFS 真实步数 ============
report('V03 buildPathDistanceFn 存在并注释不可达=99',
       'function buildPathDistanceFn(board, initList, state)' in ls and '不可达 = 99' in ls)
report('V04 主目标按 BFS 步数而非纯曼哈顿',
       'let nearestEnemy = pickPrimaryTarget(state, aiPlayer, enemies) || enemies[0];' in ls
       and 'let minDist = _pathDistFn(nearestEnemy.position.x, nearestEnemy.position.y);' in ls)
report('V05 双距离：nearestDistM（打不打得着）/ minDist（要走几步）',
       'let nearestDistM = manhattanDistance(aiPlayer.position, nearestEnemy.position);' in ls
       and 'let nearestPathDist = minDist + nearestDistM;' in ls)

# ============ 2. 主目标粘性 / 换目标 ============
report('V06 pickPrimaryTarget 带粘性（_aiFocusId / _aiFocusStep）',
       'function pickPrimaryTarget(state, aiPlayer, enemies)' in ls
       and 'aiPlayer._aiFocusId = best ? best.id : null;' in ls
       and 'aiPlayer._aiFocusStep' in ls)
report('V07 主目标在迷雾时改打范围内可见敌人',
       'const visibleEnemyInRange = enemies.find(e =>' in ls
       and 'const meleeTarget = (!enemyInFog && nearestDistM <= aiPlayer.attackRange) ? nearestEnemy : visibleEnemyInRange;' in ls)
report('V08 主目标被围死时改追可达次目标',
       'if (!bestMove && enemies.length > 1)' in ls
       and 'const altMove = findPathStep(state.board, aiPlayer, alt.position, state);' in ls)

# ============ 3. 有效伤害折算 ============
report('V09 estimateEffectiveHpDamage（护甲固定减伤 + 护盾折算）',
       'function estimateEffectiveHpDamage(rawDmg, target)' in ls
       and 'const real = Math.max(1, rawDmg - Math.min(arm, Math.max(0, rawDmg - 1)));' in ls
       and 'return Math.max(0, real - (target.shield || 0));' in ls)
report('V10 技能选目标改用有效伤害评分',
       'const est = raw > 0 ? estimateEffectiveHpDamage(raw, e) : 0;' in ls
       and 'if (raw > 0 && est === 0) score -= 300;' in ls)
report('V11 卡牌选目标改用有效伤害判斩杀',
       'const estEff = estimateEffectiveHpDamage(est, e);' in ls
       and 'if (estEff >= e.hp) score += 1000;' in ls)

# ============ 4. 斩杀 / 破盾 ============
report('V12 斩杀判定改为按实际伤害（killableNow）',
       'const killableNow = enemies.find(e =>' in ls
       and 'handleAttack(room, aiPlayer, { targetId: killableNow.id });' in ls
       and 'estimateEffectiveHpDamage(aiPlayer.attack, e) >= e.hp' in ls)
report('V13 厚盾时先破盾（0.48 段，shieldBreakers）',
       '0.48 v32.25 单挑' in ls
       and "const shieldBreakers = ['alloy_blade', 'netherite_sword', 'sweep', 'slash_strike', 'blade_dance'];" in ls)

# ============ 5. 蓄力 / 钩子 ============
report('V14 蓄力改用真实步数（隔墙不白蓄）',
       'minDist > aiPlayer.moveRange && minDist <= aiPlayer.moveRange + aiPlayer.attackRange' in ls)
report('V15 _test 暴露 v32.25 索敌钩子',
       'buildPathDistanceFn: buildPathDistanceFn' in ls
       and 'pickPrimaryTarget: pickPrimaryTarget' in ls
       and 'estimateEffectiveHpDamage: estimateEffectiveHpDamage' in ls
       and 'pickBestSkillTarget: pickBestSkillTarget' in ls)

# ============ 回归 ============
report('V16 回归：金锭发放 grantEvolutionTurnGold',
       'function grantEvolutionTurnGold(room, state, player, silent)' in ls
       and 'i < 20' in ls)
report('V17 回归：白昼 swordQi + potionSkillMult',
       'swordQi' in ls and 'potionSkillMult' in ls)
report('V18 回归：巫妖王 hp57 / 护盾10',
       B(re.search(r"'twilight_lich': \{[\s\S]{0,260}hp: 57, maxHp: 57", ls))
       and 'const LICH_SHIELD_AMOUNT = 10;' in ls)
report('V19 回归：刹 三技能 + 觉醒视频',
       "id: 'alloy_blade'" in ls and "id: 'blade_dance'" in ls and 'sha_awaken.mp4' in gs)
report('V20 回归：BGM + 音效采样',
       'BGM_LIB' in au and 'SAMPLE_LIB' in au)
report('V21 回归：AI 寻路 findPathStep / findWanderMove',
       'function findPathStep' in ls and 'function findWanderMove' in ls)
report('V22 回归：蓄力上限 4 + 进化商店限购',
       'const CHARGE_MAX_LEVEL = 4;' in ls and 'EVOLUTION_SHOP_ITEMS' in ls)
report('V23 回归：剑气常显 + 时停易伤2大回合',
       "text: '剑气' + p.swordQi" in gs and '持续2个大回合' in ls)
report('V24 回归：贴图与视频资源',
       P + 'images/baizhou.jpg' in z.namelist()
       and z.read(P + 'images/baizhou.jpg')[:3] == b'\xff\xd8\xff'
       and z.read(P + 'videos/baizhou_ult.mp4')[4:8] == b'ftyp'
       and P + 'images/sha.jpg' in z.namelist())

n = len(results)
print('===== APK VERIFY v32.25: %d/%d PASS =====' % (sum(results), n))
sys.exit(0 if all(results) else 1)
