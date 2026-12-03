# -*- coding: utf-8 -*-
"""从 v33.31 产物验证脚本生成 v33.32 版本（含死亡结算/月牙剑气/斩击中心/剑型标记断言）"""
import io, os

ROOT = os.path.dirname(os.path.abspath(__file__))
APK_SRC = os.path.join(ROOT, 'verify_apk_v3331.py')
APK_DST = os.path.join(ROOT, 'verify_apk_v3332.py')
PC_SRC = os.path.join(ROOT, 'verify_pc_asar_v3331.js')
PC_DST = os.path.join(ROOT, 'verify_pc_asar_v3332.js')

COMMON = [
    ('v33.31', 'v33.32'),
    ('33.31.0', '33.32.0'),
    ('v1.3.143', 'v1.3.144'),
    ('mc-card-battle-v1.3.144', 'mc-card-battle-v1.3.144'),
    ('js/game.js?v=135', 'js/game.js?v=136'),
    ('js/local-server.js?v=121', 'js/local-server.js?v=122'),
    ('css/board.css?v=81', 'css/board.css?v=82'),
    ('game.js?v=135', 'game.js?v=136'),
    ('local-server.js?v=121', 'local-server.js?v=122'),
    ('board.css?v=81', 'board.css?v=82'),
    # 历史菱形标记断言随本次剑型改造同步
    ('polygon(50% 0, 100% 50%, 50% 100%, 0 50%)',
     'polygon(50% 0, 62% 14%, 62% 56%, 100% 68%'),
]

apk_extra = r'''
# --- v33.32 死亡结算修复 / Chara 月牙剑气 / 斩击锁中心 / 剑型标记 ---
check('V3332-D1 四处漏调路径补齐死亡结算',
      'if (p.alive && r && !r.missDeferred && (r.hpDamage || 0) > 0)' in ls and
      'if (jdTarget.alive && jdRes && !jdRes.missDeferred && (jdRes.hpDamage || 0) > 0)' in ls and
      'if (!smashResult.parried && smashTarget.alive && (smashResult.hpDamage || 0) > 0)' in ls)
check('V3332-D2 MISS异步补算结算 + checkDeath尾部全灭兜底',
      'if (dRoom) checkDeath(dRoom, state, d.target, d.attacker);' in ls and
      'if (room && !state._gameOver) checkGameOver(room);' in ls)
check('V3332-F1 真刀一段月牙剑气 + 禁止二次缩放白名单',
      'function createCharaCrescentQi(a, b, crit)' in gj and
      'createCharaCrescentQi(l2PieceCenter(d.ownerId) || a, b, false)' in gj and
      '#effects-layer > .chara-crescent-qi' in bcss and '@keyframes charaCrescentQi' in bcss)
check('V3332-F2 大招12段随机角度斩击中心锁定被禁锢目标',
      'center: { x: origin.x, y: origin.y }, targetId: opts.targetId || null' in ls and
      'targetId: victim.id,' in ls and
      'var ctr = (d.targetId && l2PieceCenter(d.targetId))' in gj)
check('V3332-F3 红白刀头顶剑型标记',
      'v33.32 Chara 红刀/白刀标记' in bcss and
      'clip-path: polygon(50% 0, 62% 14%, 62% 56%, 100% 68%' in bcss)
'''

pc_extra = r'''
// --- v33.32 死亡结算修复 / Chara 月牙剑气 / 斩击锁中心 / 剑型标记 ---
check('V3332-D1 四处漏调路径补齐死亡结算',
      ls.includes('if (p.alive && r && !r.missDeferred && (r.hpDamage || 0) > 0)') &&
      ls.includes('if (jdTarget.alive && jdRes && !jdRes.missDeferred && (jdRes.hpDamage || 0) > 0)') &&
      ls.includes('if (!smashResult.parried && smashTarget.alive && (smashResult.hpDamage || 0) > 0)'));
check('V3332-D2 MISS异步补算结算 + checkDeath尾部全灭兜底',
      ls.includes('if (dRoom) checkDeath(dRoom, state, d.target, d.attacker);') &&
      ls.includes('if (room && !state._gameOver) checkGameOver(room);'));
check('V3332-F1 真刀一段月牙剑气 + 禁止二次缩放白名单',
      gm.includes('function createCharaCrescentQi(a, b, crit)') &&
      gm.includes('createCharaCrescentQi(l2PieceCenter(d.ownerId) || a, b, false)') &&
      bcss.includes('#effects-layer > .chara-crescent-qi') && bcss.includes('@keyframes charaCrescentQi'));
check('V3332-F2 大招12段随机角度斩击中心锁定被禁锢目标',
      ls.includes('center: { x: origin.x, y: origin.y }, targetId: opts.targetId || null') &&
      ls.includes('targetId: victim.id,') &&
      gm.includes('var ctr = (d.targetId && l2PieceCenter(d.targetId))'));
check('V3332-F3 红白刀头顶剑型标记',
      bcss.includes('v33.32 Chara 红刀/白刀标记') &&
      bcss.includes('clip-path: polygon(50% 0, 62% 14%, 62% 56%, 100% 68%'));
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
