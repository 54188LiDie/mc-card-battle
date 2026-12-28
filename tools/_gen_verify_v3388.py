# -*- coding: utf-8 -*-
"""从 v3386 验包脚本派生 v3388 APK / PC 验包脚本。"""
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent

REPL = [
    ('v33.86', 'v33.88'),
    ('33.86.0', '33.88.0'),
    ('1.3.198', '1.3.201'),
    ('css/style.css?v=15', 'css/style.css?v=18'),
    ('js/game.js?v=184', 'js/game.js?v=185'),
    ('js/pve.js?v=52', 'js/pve.js?v=53'),
    ('css/pve.css?v=37', 'css/pve.css?v=38'),
    ('js/points.js?v=1', 'js/points.js?v=4'),
    ('asar_v3386_', 'asar_v3388_'),
    ("CHAR_PRICE = { 3: 150, 4: 250, 5: 450, 6: 800 }",
     "CHAR_PRICE = { 3: 5, 4: 10, 5: 25, 6: 50 }"),
    ('onclick=\\"PointsUI.open(\'recharge\')\\"',
     'onclick=\\"PointsUI.open(\'recharge\',\'pvp\')\\"'),
]

BLOCK = """
# --- v33.87 / v33.88：点券经济 + 作者工具 + PVP/PVE 模式拆分 ---
check('V3387-1 1点券=100绿宝石与阶梯角色定价(产物)',
      'gain: 1000' in pts and '1 点券 = 100 绿宝石' in pts and
      'CHAR_PRICE = { 3: 5, 4: 10, 5: 25, 6: 50 }' in pts)
check('V3387-2 大额赠送与新人首单5折(产物)',
      'bonusPoints' in pts and 'basePoints' in pts and
      "discount: newbie ? 0.5 : 1" in pts and 'd.newbieUsed = true' in pts)
check('V3387-3 游戏内作者兑换码生成器(产物)',
      'AUTHOR_HASH' in pts and 'function unlockAuthor(phrase)' in pts and
      'function authorCode(orderId, points)' in pts and 'function currentScope()' in pts)
check('V3388-1 顶层只给 PVP/PVE 两个模式入口(产物)',
      'onclick="showPvpMode()"' in idx and 'onclick="showPveMode()"' in idx and
      'mode-entry-pvp' in idx and 'mode-entry-pve' in idx and
      'onclick="showShop()"' not in idx.split('id="playmode-select"')[0])
check('V3388-2 PVP 中心含开始游戏/角色购买/PVP皮肤/PVP充值(产物)',
      "showPvpQueueSelect()" in idx and "onclick=\\"showShop()\\"" in idx and
      "showSkinShop('pvp')" in idx and "PointsUI.open('recharge','pvp')" in idx)
check('V3388-3 PVE 中心独立且角色仅靠共鸣(产物)',
      'id="pve-home"' in idx and "onclick=\\"PVE.contractEnter()\\"" in idx and
      "PVE.tab('gacha')" in idx and "showSkinShop('pve')" in idx and
      "PointsUI.open('recharge','pve')" in idx and '角色仅通过共鸣获取' in idx)
check('V3388-4 点券商城按模式过滤且无PVE角色直购界面(产物)',
      "scope = mode === 'pve' ? 'pve' : 'pvp'" in pts and
      "e.target === 'pvpGem'" in pts and
      "e.target === 'pveGem' || e.target === 'pveDia'" in pts and
      '点券直购 PVE 角色' not in pts and 'PVE 角色只能通过共鸣获取' in pts)
check('V3388-5 PVE 独立皮肤屏(产物)',
      'id="pve-skin-shop-screen"' in idx and 'id="pve-skin-shop-grid"' in idx and
      "State.skinShopMode === 'pve'" in gj)
check('V3388-6 退出闭环回到各自模式中心(产物)',
      "goScreen('pve-home')" in pv and "showScreen('playmode-select')" in gj)
check('V3388-7 模式中心样式入包(产物)',
      '.mode-entry-card {' in scss and '.mode-service-grid {' in scss and '.pts-scope {' in scss)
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


gen('verify_apk_v3386.py', 'verify_apk_v3388.py')
gen('verify_pc_v3386.py', 'verify_pc_v3388.py')
