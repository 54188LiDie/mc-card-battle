# -*- coding: utf-8 -*-
"""从 verify_apk_v3401.py 派生 verify_apk_v3402.py：
精确替换版本字面量 + 追加 V3402 产物断言（PVE 变身继承养成增伤）。"""
import io

SRC = 'tools/verify_apk_v3401.py'
DST = 'tools/verify_apk_v3402.py'

with io.open(SRC, 'r', encoding='utf-8') as f:
    s = f.read()

# 精确替换（先长后短，避免子串误伤）
pairs = [
    ("outputs/v34.01/破晓之战S7执行者-v34.01.0.apk", "outputs/v34.02/破晓之战S7执行者-v34.02.0.apk"),
    ("check('VER SW v1.3.214', 'mc-card-battle-v1.3.214' in sw)", "check('VER SW v1.3.215', 'mc-card-battle-v1.3.215' in sw)"),
    ("check('VER local-server?v=175', 'js/local-server.js?v=175' in idx)", "check('VER local-server?v=176', 'js/local-server.js?v=176' in idx)"),
    ("check('VER 页脚 v34.01', 'v34.01 · 点击检查更新' in idx)", "check('VER 页脚 v34.02', 'v34.02 · 点击检查更新' in idx)"),
    ("print('APK v34.01 TOTAL %d | PASS %d | FAIL %d'", "print('APK v34.02 TOTAL %d | PASS %d | FAIL %d'"),
]
for a, b in pairs:
    assert a in s, 'missing pair: ' + a
    s = s.replace(a, b)

# 追加 V3402 产物断言块（插在 print 汇总行之前）
anchor = "passed = sum(1 for _, c in results if c)"
block = """# --- v34.02：PVE 李蝶一号变身继承初始形态养成增伤（普攻/技能/大招/血量） ---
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

"""
assert anchor in s, 'missing anchor'
s = s.replace(anchor, block + anchor, 1)

with io.open(DST, 'w', encoding='utf-8') as f:
    f.write(s)

print('generated ' + DST)
