# -*- coding: utf-8 -*-
# v32.44：verify 脚本升级（横屏UI重构断言）+ 版本对齐
import io

# ---- APK verify (python) ----
p = 'tools/verify_apk_v3238.py'
s = io.open(p, encoding='utf-8', newline='').read()
nl = '\r\n' if s.count('\r\n') > (s.count('\n') - s.count('\r\n')) else '\n'
old = "C('S12 版本参数', 'local-server.js?v=63' in html, 'game.js?v=65' in html, 'board.css?v=53' in html)"
assert old in s, 'apk S12 anchor'
s = s.replace(old, "C('S12 版本参数', 'local-server.js?v=63' in html, 'game.js?v=66' in html, 'board.css?v=53' in html, 'css/battle-v3.css?v=1' in html)", 1)
# 在最后一条 C(...) 后追加 S21/S22
idx = s.rindex("C('")
line_end = s.index(nl, idx) + len(nl)
add = nl.join([
    "C('S21 横屏UI：新结构（self-slot/boss-slot/ult-slot/卡牌信息/旋转提示）', 'id=\"self-slot\"' in html, 'id=\"boss-slot\"' in html, 'id=\"ult-slot\"' in html, 'id=\"card-info-dock\"' in html, 'id=\"rotate-hint\"' in html, 'battle-top' in html, 'battle-bottom' in html)",
    "C('S22 横屏UI：battle-v3.css 样式（网格布局/玩家面板/技能按钮/竖屏提示）', '.battle-main' in battle, '.player-panel' in battle, '.skill-btn' in battle, '#rotate-hint' in battle, '.hand-area' in battle, 'skill-btn.stance-active' in battle)",
]) 
# battle 变量是否存在
if "board = " not in s and "battle" not in s.split('S21')[0]:
    pass
s = s[:line_end] + add + s[line_end:]
# 确保有 battle（board.css 内容）变量：查现有变量名
io.open(p, 'w', encoding='utf-8', newline='').write(s)
print('apk verify updated')

# ---- PC verify (node) ----
p2 = 'tools/verify_pc_asar_v3238.js'
s2 = io.open(p2, encoding='utf-8', newline='').read()
s2 = s2.replace("version === '32.43.0'", "version === '32.44.0'", 1)
old2 = "C('S12 版本参数', html.includes('local-server.js?v=63') && html.includes('game.js?v=65') && html.includes('board.css?v=53'));"
assert old2 in s2, 'pc S12 anchor'
s2 = s2.replace(old2, "C('S12 版本参数', html.includes('local-server.js?v=63') && html.includes('game.js?v=66') && html.includes('board.css?v=53') && html.includes('css/battle-v3.css?v=1'));", 1)
i2 = s2.rindex("C('")
e2 = s2.index(nl2 if (nl2 := ('\r\n' if '\r\n' in s2 else '\n')) else '\n', i2) + 1
nl2 = '\r\n' if '\r\n' in s2 else '\n'
add2 = nl2.join([
    "C('S21 横屏UI：新结构（self-slot/boss-slot/ult-slot/卡牌信息/旋转提示）', html.includes('id=\"self-slot\"') && html.includes('id=\"boss-slot\"') && html.includes('id=\"ult-slot\"') && html.includes('id=\"card-info-dock\"') && html.includes('id=\"rotate-hint\"'));",
    "C('S22 横屏UI：battle-v3.css 样式（网格布局/玩家面板/技能按钮/竖屏提示）', battleCss.includes('.battle-main') && battleCss.includes('.player-panel') && battleCss.includes('#rotate-hint') && battleCss.includes('skill-btn.stance-active'));",
])
s2 = s2[:e2] + add2 + s2[e2:]
io.open(p2, 'w', encoding='utf-8', newline='').write(s2)
print('pc verify updated')
