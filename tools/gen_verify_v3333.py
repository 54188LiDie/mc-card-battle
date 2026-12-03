# -*- coding: utf-8 -*-
"""从 v33.32 产物验证脚本生成 v33.33 版本（含五处特效重做断言）"""
import io, os

ROOT = os.path.dirname(os.path.abspath(__file__))
APK_SRC = os.path.join(ROOT, 'verify_apk_v3332.py')
APK_DST = os.path.join(ROOT, 'verify_apk_v3333.py')
PC_SRC = os.path.join(ROOT, 'verify_pc_asar_v3332.js')
PC_DST = os.path.join(ROOT, 'verify_pc_asar_v3333.js')

COMMON = [
    ('v33.32', 'v33.33'),
    ('V3332', 'V3333'),
    ('33.32.0', '33.33.0'),
    ('v1.3.144', 'v1.3.145'),
    ('mc-card-battle-v1.3.144', 'mc-card-battle-v1.3.145'),
    ('js/game.js?v=136', 'js/game.js?v=137'),
    ('js/local-server.js?v=122', 'js/local-server.js?v=123'),
    ('css/board.css?v=82', 'css/board.css?v=83'),
    ('game.js?v=136', 'game.js?v=137'),
    ('local-server.js?v=122', 'local-server.js?v=123'),
    ('board.css?v=82', 'board.css?v=83'),
    # v33.32 的历史断言引用了旧月牙 keyframes（本版已替换为光波），同步更新
    ("'@keyframes charaCrescentQi' in bcss", "'@keyframes charaSwordWave' in bcss"),
    ('.includes(\'@keyframes charaCrescentQi\')', '.includes(\'@keyframes charaSwordWave\')'),
    # 保护历史注释断言：源码里的 v33.32 注释是当时的实现标记，不能随版本替换改动
    ("'v33.33 Chara 红刀/白刀标记' in bcss", "'v33.32 Chara 红刀/白刀标记' in bcss"),
    ("bcss.includes('v33.33 Chara 红刀/白刀标记')", "bcss.includes('v33.32 Chara 红刀/白刀标记')"),
]

apk_extra = r'''
# --- v33.33 五处特效重做 ---
check('V3333-A 真刀一段飞行剑气光波（核心/月牙刃/拖尾）',
      'function createCharaCrescentQi(a, b, crit)' in gj and
      '@keyframes charaSwordWave' in bcss and
      '.chara-crescent-qi .csw-core' in bcss and
      '@keyframes cswCorePulse' in bcss)
check('V3333-B 真刀二段锐利直线闪现 + 残影',
      "'chara-qi-beam stage2 chara-dash-flash'" in gj and
      '@keyframes charaDashFlash' in bcss and '@keyframes charaDashGhost' in bcss)
check('V3333-C 二技能一段锐利直线斩 + 曼哈顿距离2',
      'hitIds: spinHitIds' in ls and
      'Math.abs(t.position.x - player.position.x) + Math.abs(t.position.y - player.position.y) > 2' in ls and
      "'chara-spin-linear'" in gj and '@keyframes charaSpinLinear' in bcss)
check('V3333-D 二技能二段红白旋球 + 拖尾',
      "orb.className = 'chara-spin-orb'" in gj and
      'repeating-conic-gradient' in bcss and '@keyframes charaSpinOrb' in bcss)
check('V3333-E 大招红黑渐变斩击 + seq 错峰',
      "'white' : 'redblack'" in gj and
      '@keyframes charaRedBlackSlash' in bcss and
      '#080808' in bcss and 'seq: i,' in ls)
check('V3333-F 屏幕空间白名单 + 低配降级',
      all(('#effects-layer > .' + k) in bcss for k in
          ['chara-dash-flash','chara-dash-ghost','chara-spin-linear','chara-spin-trail','chara-spin-orb']) and
      '@media (prefers-reduced-motion: reduce)' in bcss)
'''

pc_extra = r'''
// --- v33.33 五处特效重做 ---
check('V3333-A 真刀一段飞行剑气光波（核心/月牙刃/拖尾）',
      gm.includes('function createCharaCrescentQi(a, b, crit)') &&
      bcss.includes('@keyframes charaSwordWave') &&
      bcss.includes('.chara-crescent-qi .csw-core') &&
      bcss.includes('@keyframes cswCorePulse'));
check('V3333-B 真刀二段锐利直线闪现 + 残影',
      gm.includes("'chara-qi-beam stage2 chara-dash-flash'") &&
      bcss.includes('@keyframes charaDashFlash') && bcss.includes('@keyframes charaDashGhost'));
check('V3333-C 二技能一段锐利直线斩 + 曼哈顿距离2',
      ls.includes('hitIds: spinHitIds') &&
      ls.includes('Math.abs(t.position.x - player.position.x) + Math.abs(t.position.y - player.position.y) > 2') &&
      gm.includes("'chara-spin-linear'") && bcss.includes('@keyframes charaSpinLinear'));
check('V3333-D 二技能二段红白旋球 + 拖尾',
      gm.includes("orb.className = 'chara-spin-orb'") &&
      bcss.includes('repeating-conic-gradient') && bcss.includes('@keyframes charaSpinOrb'));
check('V3333-E 大招红黑渐变斩击 + seq 错峰',
      gm.includes("'white' : 'redblack'") &&
      bcss.includes('@keyframes charaRedBlackSlash') && bcss.includes('#080808') && ls.includes('seq: i,'));
check('V3333-F 屏幕空间白名单 + 低配降级',
      ['chara-dash-flash','chara-dash-ghost','chara-spin-linear','chara-spin-trail','chara-spin-orb']
        .every(function (k) { return bcss.includes('#effects-layer > .' + k); }) &&
      bcss.includes('@media (prefers-reduced-motion: reduce)'));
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
