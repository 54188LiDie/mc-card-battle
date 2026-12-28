# -*- coding: utf-8 -*-
"""从 v34.20 验包脚本派生 v34.21 验包脚本：版本串替换 + v34.21 新断言。"""
import io, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src = io.open(os.path.join(ROOT, 'tools', 'verify_apk_v3420.py'), encoding='utf-8').read()

repls = [
    ('v34.20 APK 产物验证：地狱视角修复 / 点券全突破材料 / PVE武器护甲卡片全屏详情 / 全量防回退',
     'v34.21 APK 产物验证：时钟放大 / 火电磁点亮视野 / 全量防回退'),
    (r"D:/破晓之战S7执行者/outputs/v34.20/破晓之战S7执行者-v34.20.0.apk",
     r"D:/破晓之战S7执行者/outputs/v34.21/破晓之战S7执行者-v34.21.0.apk"),
    ("check('VER SW v1.3.233', 'mc-card-battle-v1.3.233' in sw)",
     "check('VER SW v1.3.235', 'mc-card-battle-v1.3.235' in sw)"),
    ("check('VER game?v=211', 'js/game.js?v=211' in idx)",
     "check('VER game?v=212', 'js/game.js?v=212' in idx)"),
    ("check('VER local-server?v=188', 'js/local-server.js?v=188' in idx)",
     "check('VER local-server?v=189 / battle-v3?v=46', 'js/local-server.js?v=189' in idx and 'css/battle-v3.css?v=46' in idx)"),
    ("check('VER 页脚 v34.20', 'v34.20 · 点击检查更新' in idx)",
     "check('VER 页脚 v34.21', 'v34.21 · 点击检查更新' in idx)"),
    ("print('APK v34.20 TOTAL", "print('APK v34.21 TOTAL"),
]
for a, b in repls:
    if a not in src:
        raise SystemExit('MISSING REPLACEMENT: ' + a[:100])
    src = src.replace(a, b)

extra = r'''
# --- v34.21 圆形时间标志放大（比血条大）+ 火/电磁点亮周围1格视野 ---
check('V3421-1 圆形时间标志放大（直径 > 血条，竖屏68px，血条避让）',
      re.search(r'\.daynight-indicator \{[\s\S]{0,160}--dn-size: clamp\(56px, 9vh, 76px\);', vcss) and
      re.search(r'\.daynight-indicator \{[\s\S]{0,160}--dn-r: calc\(var\(--dn-size\) / 2 - 4px\);', vcss) and
      re.search(r'@media \(orientation: portrait\) \{[\s\S]{0,160}\.daynight-indicator \{ --dn-size: 68px; \}', vcss) and
      re.search(r'\.dn-dot \{[\s\S]{0,120}width: 4px; height: 4px;', vcss) and
      re.search(r'\.dn-dot\.active \{[\s\S]{0,120}width: 7px; height: 7px;', vcss) and
      re.search(r'\.dn-clock-face \{[\s\S]{0,120}inset: 18%;', vcss) and
      '#game-screen .battle-top-left #self-slot { max-width: calc(100% - 98px); }' in vcss)
check('V3421-2 服务端：火/电磁击中地块与单位广播 vision_reveal',
      'function broadcastVisionReveal(room, x, y, element, attacker)' in ls and
      "event: 'vision_reveal', x: x, y: y, r: 1," in ls and
      'broadcastVisionReveal(room, x, y, element, attacker);' in ls and
      'broadcastVisionReveal(vrRoom, target.position.x, target.position.y, dmgElement, attacker);' in ls and
      "element === 'fire' || element === 'lightning'" in ls and
      "dmgElement === 'fire' || dmgElement === 'lightning'" in ls)
check('V3421-3 前端：点亮我方火/电磁视野并即时刷新显示',
      'function isCellRevealed(x, y)' in gj and
      'function revealVisionAround(x, y, r)' in gj and
      'if (event === \'vision_reveal\' && typeof d.x === \'number\' && typeof d.y === \'number\')' in gj and
      'if (_mineV && revealVisionAround(d.x, d.y, d.r || 1))' in gj and
      'isCellRevealed(p.position.x, p.position.y)' in gj and
      'isCellRevealed(x, y)' in gj and
      'vision_reveal: 1' in gj and
      'State.visionRevealed = {};' in gj)
'''

target = "passed = sum(1 for _, c in results if c)"
if target not in src:
    raise SystemExit('MISSING FOOTER')
src = src.replace(target, extra + '\n' + target)
out = os.path.join(ROOT, 'tools', 'verify_apk_v3421.py')
io.open(out, 'w', encoding='utf-8').write(src)
print('written', out)
