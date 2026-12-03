# -*- coding: utf-8 -*-
"""从 v33.36 产物验证脚本生成 v33.37 版本（大招未命中/击杀减CD + 死亡特效皮肤）"""
import io, os

ROOT = os.path.dirname(os.path.abspath(__file__))
APK_SRC = os.path.join(ROOT, 'verify_apk_v3336.py')
APK_DST = os.path.join(ROOT, 'verify_apk_v3337.py')
PC_SRC = os.path.join(ROOT, 'verify_pc_asar_v3336.js')
PC_DST = os.path.join(ROOT, 'verify_pc_asar_v3337.js')

# 只替换版本字面量，历史注释里的 'v33.36 xxx' 不含这些精确串，不会被误伤
COMMON = [
    ('mc-card-battle-v1.3.148', 'mc-card-battle-v1.3.149'),
    ('js/game.js?v=140', 'js/game.js?v=141'),
    ('game.js?v=140', 'game.js?v=141'),
    ('js/local-server.js?v=126', 'js/local-server.js?v=127'),
    ('local-server.js?v=126', 'local-server.js?v=127'),
    ('board.css?v=86', 'board.css?v=87'),
    ('33.36.0', '33.37.0'),
    ('outputs' + os.sep + 'v33.36', 'outputs' + os.sep + 'v33.37'),
]

apk_extra = r'''
# --- v33.37 大招未命中/击杀减CD + 死亡特效皮肤 ---
check('V3337-A 大招未命中/击杀目标减3回合CD',
      'function charaGenocideCdReduce(room, state, owner, reason)' in ls and
      "owner.skillCooldowns['chara_genocide'] = Math.max(0, cur - 3);" in ls and
      "charaGenocideCdReduce(room, state, owner, '未命中')" in ls and
      "charaGenocideCdReduce(room, state, owner, '击杀目标')" in ls and
      "event: 'chara_genocide_cd_reduce', ownerId: owner.id, reason: reason" in ls)
check('V3337-B 死亡特效皮肤：死亡方触发+保留击杀视觉音效+置顶',
      'victimSkinId: target.equippedSkin || null' in ls and
      'var deathSkin = d.victimSkinId || casterSkinOf(d.victimId);' in gj and
      "createFireworkBurst(d.victimId, true);" in gj and
      "AudioSystem.play('hit2');" in gj and
      "var layer = $('game-screen') || $('effects-layer');" in gj and
      'State._deathSkinVictims[String(victimId)] = true;' in gj and
      'z-index: 79;' in bcss)
check('V3337-C 皮肤改名死亡特效 + 三款 fx 文案',
      "fx: '死亡特效：棋子碎成蓝色粒子，3秒后消散'" in ls and
      "fx: '死亡特效：天降巨剑插地，3秒后消散'" in ls and
      "fx: '死亡特效：棋子化作金色粒子飘走，3秒后消散'" in ls and
      "#game-screen > .kill-shatter, #game-screen > .kill-breach," in bcss)
'''

pc_extra = r'''
// --- v33.37 大招未命中/击杀减CD + 死亡特效皮肤 ---
check('V3337-A 大招未命中/击杀目标减3回合CD',
      ls.includes('function charaGenocideCdReduce(room, state, owner, reason)') &&
      ls.includes("owner.skillCooldowns['chara_genocide'] = Math.max(0, cur - 3);") &&
      ls.includes("charaGenocideCdReduce(room, state, owner, '未命中')") &&
      ls.includes("charaGenocideCdReduce(room, state, owner, '击杀目标')") &&
      ls.includes("event: 'chara_genocide_cd_reduce', ownerId: owner.id, reason: reason"));
check('V3337-B 死亡特效皮肤：死亡方触发+保留击杀视觉音效+置顶',
      ls.includes('victimSkinId: target.equippedSkin || null') &&
      gm.includes('var deathSkin = d.victimSkinId || casterSkinOf(d.victimId);') &&
      gm.includes("createFireworkBurst(d.victimId, true);") &&
      gm.includes("AudioSystem.play('hit2');") &&
      gm.includes("var layer = $('game-screen') || $('effects-layer');") &&
      gm.includes('State._deathSkinVictims[String(victimId)] = true;') &&
      bcss.includes('z-index: 79;'));
check('V3337-C 皮肤改名死亡特效 + 三款 fx 文案',
      ls.includes("fx: '死亡特效：棋子碎成蓝色粒子，3秒后消散'") &&
      ls.includes("fx: '死亡特效：天降巨剑插地，3秒后消散'") &&
      ls.includes("fx: '死亡特效：棋子化作金色粒子飘走，3秒后消散'") &&
      bcss.includes("#game-screen > .kill-shatter, #game-screen > .kill-breach,"));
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
