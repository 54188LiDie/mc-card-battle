# -*- coding: utf-8 -*-
"""从 v3388 验包脚本派生 v3389 APK / PC 验包脚本。"""
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent

REPL = [
    ('v33.88', 'v33.89'),
    ('33.88.0', '33.89.0'),
    ('3388', '3389'),
    ('1.3.201', '1.3.202'),
    ('js/local-server.js?v=168', 'js/local-server.js?v=169'),
    ('local-server.js?v=168', 'local-server.js?v=169'),
    ('asar_v3388_', 'asar_v3389_'),
]

BLOCK = """
# --- v33.89：卡牌数值随角色属性成长 + 法师卡牌+30% + PVP兑换码按钮(产物) ---
check('V3389-1 卡牌伤害/护盾缩放函数入包(产物)',
      'function scaleCardDamage(base, player)' in ls and 'function scaleCardShield(base, player)' in ls and
      'CARD_ATK_DMG_SCALE = 0.05' in ls and 'CARD_ARMOR_SHIELD_SCALE = 0.10' in ls)
check('V3389-2 法师卡牌伤害额外+30%入包(产物)',
      'CARD_MAGE_DMG_BONUS = 0.30' in ls and 'function cardClassIsMage(player)' in ls and
      "mul *= (1 + CARD_MAGE_DMG_BONUS)" in ls and "class === '法师'" in ls)
check('V3389-3 治疗类卡牌按最大生命额外回复入包(产物)',
      'CARD_HEAL_PCT = { golden_apple: 0.05, heal_potion_1: 0.10, heal_potion_2: 0.20 }' in ls and
      'ENCHANTED_APPLE_HEAL_PCT = 0.10' in ls and 'cardHealBonus(target, card.id)' in ls)
check('V3389-4 伤害/护盾卡结算已接入缩放(产物)',
      'scaleCardDamage(card.value, player) * amplify' in ls and
      'scaleCardShield(card.value || 100, player)' in ls and
      'scaleCardShield(15, player)' in ls)
check('V3389-5 PVP中心兑换码按钮入包(产物)',
      'onclick="showRedeemCode()"' in idx and 'PVP 兑换码' in idx)
"""


def gen(src_name: str, dst_name: str):
    s = (ROOT / src_name).read_text(encoding='utf-8')
    for a, b in REPL:
        s = s.replace(a, b)
    marker = 'passed = sum(1 for _, c in results if c)'
    if marker not in s:
        raise RuntimeError(src_name + ' marker missing')
    s = s.replace(marker, BLOCK + '\n' + marker, 1)
    (ROOT / dst_name).write_text(s, encoding='utf-8')
    print('generated', dst_name)


gen('verify_apk_v3388.py', 'verify_apk_v3389.py')
gen('verify_pc_v3388.py', 'verify_pc_v3389.py')
