# -*- coding: utf-8 -*-
"""从 v33.37 产物验证脚本生成 v33.38 版本（一技能剑气改蝶二刀锋形状 + 大招斩击从无到有）"""
import io, os

ROOT = os.path.dirname(os.path.abspath(__file__))
APK_SRC = os.path.join(ROOT, 'verify_apk_v3337.py')
APK_DST = os.path.join(ROOT, 'verify_apk_v3338.py')
PC_SRC = os.path.join(ROOT, 'verify_pc_asar_v3337.js')
PC_DST = os.path.join(ROOT, 'verify_pc_asar_v3338.js')

# 只替换版本字面量，历史注释里的 'v33.37 xxx' 不含这些精确串，不会被误伤
COMMON = [
    ('mc-card-battle-v1.3.149', 'mc-card-battle-v1.3.150'),
    ('js/game.js?v=141', 'js/game.js?v=142'),
    ('game.js?v=141', 'game.js?v=142'),
    ('js/local-server.js?v=127', 'js/local-server.js?v=128'),
    ('local-server.js?v=127', 'local-server.js?v=128'),
    ('board.css?v=87', 'board.css?v=88'),
    ('33.37.0', '33.38.0'),
    ('outputs' + os.sep + 'v33.37', 'outputs' + os.sep + 'v33.38'),
]

apk_extra = r'''
# --- v33.38 一技能剑气改蝶二刀锋形状 / 大招斩击从无到有 ---
check('V3338-A 一技能剑气改蝶二刀锋同款形状+拖尾',
      'width: 42px; height: 26px;' in bcss and
      'border-radius: 40% 60% 60% 40%;' in bcss and
      'animation: cswBladeStretch .42s linear forwards' in bcss and
      'display: block !important' in bcss and
      '@keyframes cswBladeStretch' in bcss)
check('V3338-B 皮肤剑气同款形状仅改黑红+红拖尾',
      'linear-gradient(90deg, rgba(8,8,12,.1), #0a0a0f 42%, #b81228 78%, #ff3348 100%)' in bcss)
check('V3338-C 大招斩击从无到有(scaleX(0)生长到全长)',
      'transform: rotate(var(--cqa,0deg)) scaleX(0);' in bcss and
      'transform: rotate(var(--cqa,0deg)) scaleX(0) scaleY(.2);' in bcss and
      'transform: rotate(var(--cqa,0deg)) scaleX(.1);' not in bcss)
'''

pc_extra = r'''
// --- v33.38 一技能剑气改蝶二刀锋形状 / 大招斩击从无到有 ---
check('V3338-A 一技能剑气改蝶二刀锋同款形状+拖尾',
      bcss.includes('width: 42px; height: 26px;') &&
      bcss.includes('border-radius: 40% 60% 60% 40%;') &&
      bcss.includes('animation: cswBladeStretch .42s linear forwards') &&
      bcss.includes('display: block !important') &&
      bcss.includes('@keyframes cswBladeStretch'));
check('V3338-B 皮肤剑气同款形状仅改黑红+红拖尾',
      bcss.includes('linear-gradient(90deg, rgba(8,8,12,.1), #0a0a0f 42%, #b81228 78%, #ff3348 100%)'));
check('V3338-C 大招斩击从无到有(scaleX(0)生长到全长)',
      bcss.includes('transform: rotate(var(--cqa,0deg)) scaleX(0);') &&
      bcss.includes('transform: rotate(var(--cqa,0deg)) scaleX(0) scaleY(.2);') &&
      !bcss.includes('transform: rotate(var(--cqa,0deg)) scaleX(.1);'));
'''


def gen(src, dst, extra, marker):
    with io.open(src, 'r', encoding='utf-8') as f:
        s = f.read()
    for a, b in COMMON:
        s = s.replace(a, b)
    if marker not in s:
        raise SystemExit('marker not found in ' + src)
    s = s.replace(marker, extra + '\n' + marker, 1)
    with io.open(dst, 'w', encoding='utf-8', newline='\n') as f:
        f.write(s)
    print('generated ' + dst)


gen(APK_SRC, APK_DST, apk_extra, 'passed = sum(1 for _, c in results if c)')
gen(PC_SRC, PC_DST, pc_extra, 'const passed = results.filter(Boolean).length;')
