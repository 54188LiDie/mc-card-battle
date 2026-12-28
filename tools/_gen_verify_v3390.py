# -*- coding: utf-8 -*-
"""从 v3389 验包脚本派生 v3390 APK / PC 验包脚本（手动同步 .py 版本串 + 追加 v33.90 断言）。"""
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent

# v33.90 bump 不处理 .py，这里手动同步所有版本字面量
REPL = [
    ('v33.89', 'v33.90'),
    ('33.89.0', '33.90.0'),
    ('3389', '3390'),
    ('1.3.202', '1.3.203'),
    ('css/board.css?v=107', 'css/board.css?v=108'),
    ('board.css?v=107', 'board.css?v=108'),
    ('css/battle-v3.css?v=41', 'css/battle-v3.css?v=42'),
    ('battle-v3.css?v=41', 'battle-v3.css?v=42'),
    ('css/pve.css?v=38', 'css/pve.css?v=39'),
    ('pve.css?v=38', 'pve.css?v=39'),
    ('js/game.js?v=185', 'js/game.js?v=186'),
    ('game.js?v=185', 'game.js?v=186'),
    ('js/pve.js?v=53', 'js/pve.js?v=54'),
    ('pve.js?v=53', 'pve.js?v=54'),
    ('asar_v3389_', 'asar_v3390_'),
]

BLOCK = """
# --- v33.90：BOSS血条不挡地图+每BOSS差异化 + 角色技能漫画风(产物) ---
check('V3390-1 PVE BOSS 血条改顶部紧凑条(产物)',
      '.gos-boss-bar {' in pcss and 'width: min(360px, 46vw)' in pcss and
      'min(460px, 76vw)' not in pcss and '.gos-boss-skill { display: none; }' in pcss)
check('V3390-2 每BOSS 15套差异化主题映射+CSS(产物)',
      'BOSS_BAR_THEMES = {' in pv and "boss_golem: 'bb-iron'" in pv and
      "boss_enderdragon: 'bb-dragon'" in pv and "boss_silver_ii: 'bb-silver'" in pv and
      '.gos-boss-bar.bb-iron' in pcss and '.gos-boss-bar.bb-crown' in pcss and
      '.gos-boss-bar.bb-silver' in pcss)
check('V3390-3 终末之诗BOSS血条漫画风+暴怒脉冲(产物)',
      'manga-boss-dragon' in gj and 'manga-boss-storm' in gj and
      "target.classList.toggle('enraged'" in gj and
      '#boss-hp-bar.manga-boss-dragon' in bcss and 'bossBarEnraged' in bcss)
check('V3390-4 角色技能漫画风三层特效入包(产物)',
      'function spawnMangaBurst' in gj and 'function mangaFamily' in gj and
      'MANGA_FAMILY_MAP' in gj and
      "spawnMangaBurst(t.id, theme, kind, isUltimate, 'hit', idx)" in gj)
check('V3390-5 漫画风CSS：6族差异化+集中线+星形clip-path(产物)',
      '.vfx-manga-lines' in vcss and '.vfx-manga-star' in vcss and '.vfx-manga-ring' in vcss and
      all(('.mf-' + f) in vcss for f in ['slash','flame','frost','void','holy','arcane']) and
      'repeating-conic-gradient' in vcss and 'clip-path: polygon' in vcss)
check('V3390-6 漫画风特效走对象池fxTake/parkLater(产物)',
      gj.count('fxTake(') > 0 and gj.count('parkLater(') > 0 and
      'window.__mangaTest' in gj)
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


gen('verify_apk_v3389.py', 'verify_apk_v3390.py')
gen('verify_pc_v3389.py', 'verify_pc_v3390.py')
