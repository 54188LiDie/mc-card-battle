# -*- coding: utf-8 -*-
"""从 v34.33 验包脚本派生 v1.0 玩家版 / 作者工具版验包脚本：版本串替换 + v1.0 双 APK 断言。"""
import io, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
base = io.open(os.path.join(ROOT, 'tools', 'verify_apk_v3433.py'), encoding='utf-8').read()

repls = [
    ('"""v34.33 APK 产物验证：UI边缘嵌合 / 水墨视野 / 发牌特效 / 5v5三图与群山之间 / 职业与心流强化 / 增量热更新 / 全量防回退"""',
     '"""v1.0 APK 产物验证：双安装包 / 强制更新 / 作者工具 / 账号登录模式 / 新角色与全量防回退"""'),
    (r"APK = r'D:/破晓之战S7执行者/outputs/v34.33/破晓之战S7执行者-v34.33.0.apk'",
     "APK = sys.argv[1] if len(sys.argv) > 1 else r'D:/破晓之战S7执行者/outputs/v1.0/破晓之战S7执行者-v1.0.0-EDITION.apk'"),
    ("'mc-card-battle-v1.3.247'", "'mc-card-battle-v1.3.249'"),
    ("check('VER SW v1.3.247'", "check('VER SW v1.3.249'"),
    ("'js/game.js?v=222'", "'js/game.js?v=224'"),
    ("check('VER game?v=222 / role3d?v=1'", "check('VER game?v=224 / role3d?v=1'"),
    ("'js/local-server.js?v=194'", "'js/local-server.js?v=195'"),
    ("check('VER local-server?v=194 / battle-v3?v=50'", "check('VER local-server?v=195 / battle-v3?v=50'"),
    ("'js/points.js?v=8'", "'js/points.js?v=9'"),
    ("V3392-2 points.js?v=8 版本串", "V3392-2 points.js?v=9 版本串"),
    ("'js/audio.js?v=31'", "'js/audio.js?v=32'"),
    ("'css/board.css?v=117'", "'css/board.css?v=118'"),
    ("check('VER board?v=117 style?v=27 audio?v=31 daily?v=5'", "check('VER board?v=118 style?v=27 audio?v=32 daily?v=5'"),
    ("'v34.33 · 点击检查更新'", "'v1.0 · 点击检查更新'"),
    ("check('VER 页脚 v34.33'", "check('VER 页脚 v1.0'"),
    ("check('V3433-5 APK 清单版本名 34.33'", "check('V10-5 APK 清单版本名 1.0'"),
    ("'34.33'.encode('utf-16le')", "'1.0'.encode('utf-16le')"),
    ("print('APK v34.33 TOTAL %d | PASS %d | FAIL %d' % (len(results), passed, len(results)-passed))",
     "print('APK v1.0 __EDITION__ TOTAL %d | PASS %d | FAIL %d' % (len(results), passed, len(results)-passed))"),
]
for a, b in repls:
    if a not in base:
        raise SystemExit('MISSING REPLACEMENT: ' + a[:140])
    base = base.replace(a, b)

# v34.34 三叉戟狂欢不再自伤/化身；v1.0 新角色追加 AI 池与 HP 特例链
base = base.replace(
    """check('V3382-1 三叉戟狂欢CD2+自伤25%最大生命(APK)',
      "id: 'trident_carnival', name: '三叉戟狂欢', cd: 2" in ls and
      'const tcSelfCost = Math.max(1, Math.round((player.maxHp || player.hp || 1) * 0.25));' in ls and
      "event: 'trident_carnival_cost'" in ls and
      '（25%最大生命）' in ls)""",
    """check('V3382-1 三叉戟狂欢CD2且不扣血不换形态(APK)',
      "id: 'trident_carnival', name: '三叉戟狂欢', cd: 2" in ls and
      '不消耗自身生命、不切换形态' in ls and
      'const tcSelfCost' not in ls)""")
base = base.replace(
    """check('V3382-3 自伤致死化身免死+checkDeath兜底(APK)',
      'const canWargod = !player.drownedWarGodForm' in ls and
      'target.warGodPending && !target.drownedWarGodForm' in ls and
      'if (enterDrownedWarGod(room, state, target)) return;' in ls and
      'warGodTriggered: 0, drownedWarGodForm: false, warGodTurnsLeft: 0' in ls)""",
    """check('V3382-3 战神之刃独立角色已拆分(APK)',
      "'drowned_king_wargod': {" in ls and
      'const canWargod = !player.drownedWarGodForm' not in ls)""")
base = base.replace(
    r"'null_lord', 'dread_lord'(?:, 'time_traveler')?\]",
    r"'null_lord', 'dread_lord'(?:, 'time_traveler')?(?:, '[a-z_0-9]+')*\]")
base = base.replace(
    r"(?: \|\| def\.id === 'time_traveler')? \? 1 : HP_BALANCE_MULT",
    r"(?: \|\| def\.id === 'time_traveler')?(?: \|\| def\.id === '[a-z_0-9]+')* \? 1 : HP_BALANCE_MULT")

base = base.replace(
    """check('V3387-3 游戏内作者兑换码生成器(产物)',
      'AUTHOR_HASH' in pts and 'function unlockAuthor(phrase)' in pts and
      'function authorCode(orderId, points)' in pts and 'function currentScope()' in pts)""",
    """if EDITION == 'author':
    check('V3387-3 游戏内作者兑换码生成器(产物)',
      'AUTHOR_HASH' in pts and 'function unlockAuthor(phrase)' in pts and
      'function authorCode(orderId, points)' in pts and 'function currentScope()' in pts)""")

extra = r'''
# --- v1.0：双安装包 / 强制更新 / 作者工具 / 账号登录模式 / 新角色 ---
pts = read('js/points.js')
acct = read('js/account.js')
check('V10-1 页脚 / 资源版本 / 账号与点券资源已 bump',
      'v1.0 · 点击检查更新' in idx and 'js/game.js?v=224' in idx and
      'js/account.js?v=3' in idx and 'js/points.js?v=9' in idx and
      'mc-card-battle-v1.3.249' in sw)
check('V10-2 玩家/作者构建模式与账号登录模式代码入包',
      'var FORCE_UPDATE = BUILD_MODE === \'player\'' in gj and
      'function isAuthorEdition() { return BUILD_MODE === \'author\'; }' in gj and
      'if (isAuthorEdition() && !manual) return;' in gj and
      'id="update-cancel-btn"' in idx and
      'var FORCE_ACCOUNT = BUILD_MODE === \'player\' || BUILD_MODE === \'author\'' in acct and
      'if (FORCE_ACCOUNT && !currentId()) open(true)' in acct)
check('V10-3 原生桥 getBuildMode / NATIVE_REV=2 / dex',
      b'getBuildMode' in dex and b'BUILD_MODE' in dex and
      ('破晓之战S7执行者·作者工具'.encode('utf-16le') in man if EDITION == 'author'
       else '破晓之战S7执行者'.encode('utf-16le') in man))
check('V10-4 新角色死灵骑士 / Him（动画人生）与特效',
      "'necro_knight': {" in ls and "'him_anim': {" in ls and
      'images/necro_knight.webp' in ls and 'images/him_anim.webp' in ls and
      'assets/public/images/necro_knight.webp' in NAMES and 'assets/public/images/him_anim.webp' in NAMES and
      'fx-necro-slash' in bcss and 'fx-him-flash' in bcss and
      'playNecroHimFx' in gj and
      'exitDreadHellDuelDraw' in ls)
if EDITION == 'player':
    check('V3387-3 玩家版已移除游戏内作者兑换码生成器(产物)',
          'function authorCode(orderId, points)' not in pts and '生成兑换码' not in pts)
    check('V10-P1 玩家版物理删除作者兑换码生成工具',
          'content="player"' in idx and '生成兑换码' not in pts and
          'onclick="PointsUI.doGenerateAuthorCode()"' not in pts and
          'function authorCode() { return { ok: false' in pts and
          'if (cancel) cancel.style.display = FORCE_UPDATE ? \'none\' : \'\'' in gj)
    check('V10-P2 玩家版应用名不含作者工具',
          '破晓之战S7执行者·作者工具'.encode('utf-16le') not in man)
else:
    check('V10-A1 作者工具版内置写兑换码作者工具且无强制更新弹窗拦截',
          'content="author"' in idx and '生成兑换码' in pts and
          'onclick="PointsUI.doGenerateAuthorCode()"' in pts and
          'if (!HAS_AUTHOR_TOOL) return' in pts)
'''

marker = '\npassed = sum('
assert marker in base
for edition in ('player', 'author'):
    src = base.replace('__EDITION__', edition)
    src = src.replace('APK = sys.argv[1]', "EDITION = '%s'\nAPK = sys.argv[1]" % edition, 1)
    src = src.replace(marker, extra + marker, 1)
    out = os.path.join(ROOT, 'tools', 'verify_apk_v1_0_%s.py' % edition)
    io.open(out, 'w', encoding='utf-8').write(src)
    print('generated', out)
