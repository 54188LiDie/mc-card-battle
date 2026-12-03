# -*- coding: utf-8 -*-
"""v32.21 APK 验证：新增免费音效库（普攻挥砍/射击、命中打击感、护盾弹开、格挡、TNT爆炸、天机屠龙炮、技能专属音效）"""
import zipfile, sys

APK = r'C:\Users\admin\WorkBuddy\2026-06-25-10-42-17\破晓之战S5虚拟之战赛季-v32.21.apk'
z = zipfile.ZipFile(APK)

def read(n):
    return z.read('assets/public/' + n).decode('utf-8', 'ignore')

gm = read('js/game.js')
au = read('js/audio.js')
sw = read('sw.js')
idx = read('index.html')
names = z.namelist()

results = []
def check(name, cond, detail=''):
    results.append((name, cond, detail))
    print(('PASS' if cond else 'FAIL') + ' | ' + name + (' | ' + detail if detail else ''))

# --- 版本号 ---
check('版本: SW缓存bump v1.3.30', 'mc-card-battle-v1.3.30' in sw)
check('版本: index 脚本 v=19/v=41/v=43',
      'js/audio.js?v=19' in idx and 'js/local-server.js?v=41' in idx and 'js/game.js?v=43' in idx)
check('版本: APK命名 v32.21', 'v32.21' in APK)

# ===== 音效资源 =====
NEW_SOUNDS = ['slash1','slash2','slash3','slash_heavy','arrow_shot','arrow_hit',
              'hit1','hit2','hit3','deflect','clang','block','metal_hit',
              'explosion_sfx','explosion_big','explosion_epic',
              'cannon_shot','cannon_beam','cannon_impact',
              'magic1','magic2','magic3','magic_cast','whoosh_fast','impact_big']
mp3_in_apk = [n for n in names if n.startswith('assets/public/sounds/') and n.endswith('.mp3')]
check('资源1: APK 内含 28 个 mp3（3 旧 + 25 新）', len(mp3_in_apk) == 28, 'count=%d' % len(mp3_in_apk))
missing = [s for s in NEW_SOUNDS if ('assets/public/sounds/%s.mp3' % s) not in names]
check('资源2: 25 个新音效全部打进 APK', not missing, 'missing=%s' % (missing or 'none'))
small = [n for n in mp3_in_apk if z.getinfo(n).file_size < 2000]
check('资源3: 所有 mp3 体积有效(>2KB)', not small, 'small=%s' % (small or 'none'))
# 关键音效体积合理
check('资源4: explosion_sfx 体积合理(>100KB 有量感)',
      z.getinfo('assets/public/sounds/explosion_sfx.mp3').file_size > 100_000)

# ===== audio.js 音频系统 =====
lib_block = au[au.find('const SAMPLE_LIB = {'):au.find('// 懒加载')]
lib_files = [s for s in NEW_SOUNDS if ("sounds/%s.mp3" % s) in lib_block]
check('音频1: SAMPLE_LIB 含全部 25 个新音效文件', len(lib_files) == 25, 'found=%d' % len(lib_files))
check('音频2: 导出 playAny / preload', 'playAny, preload' in au)
check('音频3: 采样未就绪合成兜底 SYNTH_FALLBACK',
      'const SYNTH_FALLBACK = {' in au and 'if (fb && sounds[fb]) sounds[fb]();' in au)
check('音频4: play(name, volume) 采样库优先 + 音量参数',
      'function play(name, volume)' in au and 'if (SAMPLE_LIB[name]) {' in au)
check('音频5: 预加载 preload() 接入 init',
      'function preload() {' in au and 'setTimeout(function() { try { preload(); } catch (e) {} }, 60);' in au)
check('音频6: playAny 随机变体', 'function playAny(names, volume)' in au)
check('音频7: 新增 coin 合成音效', 'coin: () => {' in au)

# ===== 普攻音效 =====
check('普攻1: handleAttackEvent 挥砍随机变体',
      "AudioSystem.playAny(d.isCritical ? ['slashHeavy', 'slash1'] : ['slash1', 'slash2', 'slash3']);" in gm)
check('普攻2: 命中打击感叠层 hit1/2/3', "AudioSystem.playAny(['hit1', 'hit2', 'hit3']" in gm)
check('普攻3: 召唤物攻击也走挥砍变体',
      gm.count("AudioSystem.playAny(d.isCritical ? ['slashHeavy', 'slash1'] : ['slash1', 'slash2', 'slash3']);") >= 2)
check('普攻4: 建筑攻击用挥砍变体',
      "AudioSystem.playAny(['slash1', 'slash2', 'slash3']);" in gm)

# ===== 护盾弹开 / 格挡 =====
check('护盾1: 攻击带护盾目标 → deflect(武器被弹开)',
      'd.shieldAbsorb > 0' in gm and "AudioSystem.play('deflect');" in gm)
check('护盾2: 卡牌被护盾吸收 → deflect',
      'effect.shieldAbsorb > 0' in gm and '武器被弹开音效' in gm)
check('格挡1: handleAttackBlockedEvent → block 音效',
      "function handleAttackBlockedEvent(d) {" in gm and "AudioSystem.play('block');" in gm)
check('格挡2: 弹反 → clang/deflect + 刺入',
      "AudioSystem.playAny(['clang', 'deflect']);" in gm)

# ===== TNT / 天机屠龙炮 =====
check('TNT1: TNT + TNT矿车 → explosionSfx',
      "card.id === 'tnt' || card.id === 'tnt_minecart'" in gm and "AudioSystem.play('explosionSfx');" in gm)
check('TNT2: TNT矿车叠矿车音效', "AudioSystem.play('minecart', 0.5);" in gm)
check('炮1: 天机屠龙炮 发射 cannonShot',
      "card.id === 'tianji_dragon_cannon'" in gm and "AudioSystem.play('cannonShot');" in gm)
check('炮2: 天机屠龙炮 光束+命中序列',
      "AudioSystem.play('cannonBeam');" in gm and "AudioSystem.play('cannonImpact');" in gm)

# ===== 技能专属音效 =====
check('技能1: 技能音效 switch 覆盖刹四技能',
      "case 'alloy_blade':" in gm and "case 'round_kick':" in gm and "case 'blade_dance':" in gm and "case 'awaken':" in gm)
check('技能2: 合金弯刀 → slashHeavy + clang',
      "case 'alloy_blade': AudioSystem.play('slashHeavy'); AudioSystem.play('clang'); break;" in gm)
check('技能3: 连斩 → slash1 + slash3',
      "case 'blade_dance': AudioSystem.play('slash1'); AudioSystem.play('slash3'); break;" in gm)
check('技能4: 觉醒 → impactBig + explosionEpic',
      "case 'awaken': AudioSystem.play('impactBig'); AudioSystem.play('explosionEpic'); break;" in gm)
check('技能5: 幻术师四技能有独立音效',
      "case 'illusion_clone':" in gm and "case 'illusion_arrow':" in gm and "case 'soul_recoil':" in gm and "case 'illusion_space':" in gm)
check('技能6: BOSS 技能音效（风暴/巨龙）',
      "case 'storm_ray':" in gm and "case 'dragon_breath':" in gm and "case 'nameless_domain':" in gm)
check('技能7: 技能音效映射数量 >= 60', gm.count("case '") > 60)

# ===== 既有回归 =====
check('回归: hurt/swordStab/spikeTrap 采样保留',
      'hurt: ' in lib_block and 'swordStab: ' in lib_block and 'spikeTrap: ' in lib_block)
check('回归: 受伤音效仍在普攻时播放', "AudioSystem.play('hurt');" in gm)
check('回归v3220: 蓄力上限4层', 'const CHARGE_MAX_LEVEL = 4;' in read('js/local-server.js'))
check('回归v3220: 连斩即时结算', 'player.bladeDanceTurns = 1;' in read('js/local-server.js'))
check('回归v3220: 觉醒每层+5血', 'target.hp = rageUsed * 5;' in read('js/local-server.js'))
check('回归v3216: 终极进化模式', 'const EVOLUTION_SHOP_ITEMS' in read('js/local-server.js'))
check('回归: 幻术师资源', 'assets/public/images/illusionist.jpg' in names)
check('回归: sha 贴图 + 觉醒视频', 'assets/public/images/sha.jpg' in names and 'assets/public/videos/sha_awaken.mp4' in names)

fails = [r for r in results if not r[1]]
print('===== 结果: %d/%d PASS =====' % (len(results) - len(fails), len(results)))
sys.exit(1 if fails else 0)
