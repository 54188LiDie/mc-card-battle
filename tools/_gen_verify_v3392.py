# 从 v3391 验包脚本派生 v3392（精确替换版本串，避免误伤 CSS 注释里的 v33.91 字面量）
from pathlib import Path

ROOT = Path(__file__).resolve().parent

# 精确替换：只动真正的版本串与产物路径，保留 board.css 注释里的 'v33.91 光晕收束' 等历史字面量
REPL = [
    ('v33.91.0.apk', 'v33.92.0.apk'),
    ('v33.91.0.exe', 'v33.92.0.exe'),
    ('outputs/v33.91/', 'outputs/v33.92/'),
    ('check(\'VER 页脚 v33.91\', \'v33.91 · 点击检查更新\' in idx)',
     'check(\'VER 页脚 v33.92\', \'v33.92 · 点击检查更新\' in idx)'),
    ('check(\'VER SW v1.3.204\', \'mc-card-battle-v1.3.204\' in sw)',
     'check(\'VER SW v1.3.205\', \'mc-card-battle-v1.3.205\' in sw)'),
    ('js/points.js?v=4', 'js/points.js?v=5'),
    ('33.91.0', '33.92.0'),
    ('APK v33.91 TOTAL', 'APK v33.92 TOTAL'),
    ('PC v33.91 TOTAL', 'PC v33.92 TOTAL'),
    ('asar_v3391_', 'asar_v3392_'),
]

BLOCK = """
# --- v33.92：作者兑换码跨存档核销修复(产物) ---
check('V3392-1 authorMacOf/双通道/claimedCodes 入包(产物)',
      'function authorMacOf' in pts and "MAC_SECRET + '|AUTHOR|'" in pts and
      'claimedCodes' in pts and 'var isAuthorCode =' in pts and 'var isOrderCode =' in pts)
check('V3392-2 points.js?v=5 版本串(产物)', 'js/points.js?v=5' in idx)
"""


def gen(src_name, dst_name, pts_var, gen_read):
    s = (ROOT / src_name).read_text(encoding='utf-8')
    for a, b in REPL:
        s = s.replace(a, b)
    # 注入 v33.92 断言；需要 pts/gen 源码变量，验包脚本中已有 pts（points.js 源码）
    # gen_points_code 脚本未打包进 apk/asar，源码级断言放到专项测试，产物仅验 points.js 与版本串
    marker = 'passed = sum(1 for _, c in results if c)'
    if marker not in s:
        raise RuntimeError(src_name + ' marker missing')
    s = s.replace(marker, BLOCK + '\n' + marker, 1)
    (ROOT / dst_name).write_text(s, encoding='utf-8')
    print('generated', dst_name)


gen('verify_apk_v3391.py', 'verify_apk_v3392.py', 'pts', False)
gen('verify_pc_v3391.py', 'verify_pc_v3392.py', 'pts', False)
