# -*- coding: utf-8 -*-
"""从 v3390 验包脚本派生 v3391 APK / PC 验包脚本（手动同步 .py 版本串 + 追加 v33.91 断言）。"""
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent

# v33.91 bump 不处理 .py，这里手动同步所有版本字面量
REPL = [
    ('v33.90', 'v33.91'),
    ('33.90.0', '33.91.0'),
    ('3390', '3391'),
    ('1.3.203', '1.3.204'),
    ('css/board.css?v=108', 'css/board.css?v=109'),
    ('board.css?v=108', 'board.css?v=109'),
    ('css/battle-v3.css?v=42', 'css/battle-v3.css?v=43'),
    ('battle-v3.css?v=42', 'battle-v3.css?v=43'),
    ('js/game.js?v=186', 'js/game.js?v=187'),
    ('game.js?v=186', 'game.js?v=187'),
    ('asar_v3390_', 'asar_v3391_'),
]

BLOCK = """
# --- v33.91：角色专属普攻+重击强化+场景柔化 + Sans大招图层修复(产物) ---
check('V3391-1 角色专属普攻映射+Sigil钩子入包(产物)',
      'var SIGIL_GLYPH = {' in gj and 'function atkProfile' in gj and
      'function spawnSignatureAttack' in gj and 'attack: function (pieceId, isHeavy)' in gj)
check('V3391-2 重击强化特效入包(产物)',
      'function spawnHeavyImpact' in gj and "vfx-heavy-star hf-" in gj and
      "vfx-heavy-lines hf-" in gj and "vfx-heavy-ring hf-" in gj)
check('V3391-3 角色普攻/重击CSS 6族差异化(产物)',
      all(('.af-' + f) in vcss for f in ['slash','flame','frost','void','holy','arcane']) and
      all(('.hf-' + f) in vcss for f in ['slash','flame','frost','void','holy']) and
      '.vfx-atk-arc' in vcss and '.vfx-heavy-star' in vcss)
check('V3391-4 普攻/重击走对象池fxTake/parkLater(产物)',
      gj.count('fxTake(') > 0 and gj.count('parkLater(') > 0 and
      'function angleBetween' in gj)
check('V3391-5 Sans专用大招层DOM+z-index(产物)',
      'id=\"sans-ult-layer\"' in idx and '.sans-ult-layer {' in bcss and
      'z-index: 15' in bcss and '#sans-ult-layer > .sans-gb-beam,' in bcss)
check('V3391-6 Sans大招挂专用层+清场纳入(产物)',
      'function sansUltLayer()' in gj and "return $('sans-ult-layer') || $('effects-layer');" in gj and
      "['effects-layer', 'float-text-layer', 'sans-ult-layer']" in gj)
check('V3391-7 Sans光效柔化(产物)',
      'v33.91 光晕收束' in bcss and 'v33.91 内芯柔化' in bcss and
      'v33.91 放射星芒柔化' in bcss and 'v33.91 能量球光晕柔化' in bcss)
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


gen('verify_apk_v3390.py', 'verify_apk_v3391.py')
gen('verify_pc_v3390.py', 'verify_pc_v3391.py')
