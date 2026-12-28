# -*- coding: utf-8 -*-
"""从 verify_apk_v3402.py 派生 verify_apk_v3403.py：
精确替换版本字面量 + 追加 V3403 产物断言（蝶一五雷杀/空明斩机制 + 武器条件增伤作用技能）。"""
import io

SRC = 'tools/verify_apk_v3402.py'
DST = 'tools/verify_apk_v3403.py'

with io.open(SRC, 'r', encoding='utf-8') as f:
    s = f.read()

# 精确替换版本字面量（先长后短，避免子串误伤）
pairs = [
    ("outputs/v34.02/破晓之战S7执行者-v34.02.0.apk", "outputs/v34.03/破晓之战S7执行者-v34.03.0.apk"),
    ("check('VER SW v1.3.215', 'mc-card-battle-v1.3.215' in sw)", "check('VER SW v1.3.216', 'mc-card-battle-v1.3.216' in sw)"),
    ("check('VER game?v=194', 'js/game.js?v=194' in idx)", "check('VER game?v=195', 'js/game.js?v=195' in idx)"),
    ("check('VER local-server?v=176', 'js/local-server.js?v=176' in idx)", "check('VER local-server?v=177', 'js/local-server.js?v=177' in idx)"),
    ("check('VER 页脚 v34.02', 'v34.02 · 点击检查更新' in idx)", "check('VER 页脚 v34.03', 'v34.03 · 点击检查更新' in idx)"),
    ("print('APK v34.02 TOTAL %d | PASS %d | FAIL %d'", "print('APK v34.03 TOTAL %d | PASS %d | FAIL %d'"),
    # v34.03 前端放行逻辑改为 _guardFree 形态判断，历史精确断言需兼容新写法
    ('''re.search(r"if \\(!isMyTurn && skillId !== 'sans_miss'( && skillId !== 'ld1_guard')?\\)", gj)''',
     '''re.search(r"if \\(!isMyTurn && skillId !== 'sans_miss' && (!_guardFree|skillId !== 'ld1_guard')\\)", gj)'''),
    ('''check('V3401-4 格挡前端跨回合放行（skillId !== ld1_guard）',
      "if (!isMyTurn && skillId !== 'sans_miss' && skillId !== 'ld1_guard')" in gj)''',
     '''check('V3401-4 格挡前端跨回合放行（_guardFree 形态判断）',
      "var _guardFree = skillId === 'ld1_guard' && _myL1Form === 'wudao'" in gj and
      "!isMyTurn && skillId !== 'sans_miss' && !_guardFree" in gj)'''),
]
for a, b in pairs:
    assert a in s, 'missing pair: ' + a
    s = s.replace(a, b)

# 追加 V3403 产物断言块（插在汇总行之前）
anchor = "passed = sum(1 for _, c in results if c)"
block = """# --- v34.03：蝶一五雷杀/空明斩机制 + 变身禁格挡 + 蛇刃继承 + 武器条件增伤作用技能 ---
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
      'opts.ld1FiveThunder && state && state.mode === \\'pve\\'' in ls and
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

"""
assert anchor in s, 'missing anchor'
s = s.replace(anchor, block + anchor, 1)

with io.open(DST, 'w', encoding='utf-8') as f:
    f.write(s)

print('generated ' + DST)
