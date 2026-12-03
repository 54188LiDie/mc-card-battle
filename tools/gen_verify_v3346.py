# -*- coding: utf-8 -*-
"""从 v33.45 产物验证脚本生成 v33.46（结算即关房 / Chara跟随目标 / 程序化BGM）"""
import io, os

ROOT = os.path.dirname(os.path.abspath(__file__))
APK_SRC = os.path.join(ROOT, 'verify_apk_v3345.py')
APK_DST = os.path.join(ROOT, 'verify_apk_v3346.py')
PC_SRC = os.path.join(ROOT, 'verify_pc_asar_v3345.js')
PC_DST = os.path.join(ROOT, 'verify_pc_asar_v3346.js')

COMMON = [
    ('mc-card-battle-v1.3.157', 'mc-card-battle-v1.3.159'),
    ('js/game.js?v=149', 'js/game.js?v=156'),
    ('game.js?v=149', 'game.js?v=156'),
    ('js/local-server.js?v=135', 'js/local-server.js?v=142'),
    ('local-server.js?v=135', 'local-server.js?v=142'),
    ('js/pve.js?v=36', 'js/pve.js?v=41'),
    ('pve.js?v=36', 'pve.js?v=41'),
    ('js/audio.js?v=23', 'js/audio.js?v=24'),
    ('audio.js?v=23', 'audio.js?v=24'),
    ('css/board.css?v=93', 'css/board.css?v=96'),
    ('board.css?v=93', 'board.css?v=96'),
    ('33.45.0', '33.47.0'),
    ('v33.45', 'v33.46'),
]

apk_extra = r'''
# --- v33.46 结算即关房 / Chara跟随目标 / 程序化BGM ---
check('V3346-A 结算即关房 + 显式 close_room',
      'function closeGameRoom(room) {' in ls and
      "case 'close_room':" in ls and
      'function handleCloseRoom(ws, player, data) {' in ls and
      "send('close_room', { roomId: (State.game && State.game.roomId) || null })" in gj)
check('V3346-B Chara大招落点跟随触发时目标',
      'targetId: genMarkedTarget ? genMarkedTarget.id : null' in ls and
      'p.id === entry.targetId' in ls and
      'var fireX = victim && victim.position ? victim.position.x : entry.x;' in ls)
check('V3346-C 8首程序化BGM与场景接入',
      'const SYNTH_TRACKS = {' in audio and
      all((t + ':') in audio for t in ['pve_hub','pve_battle','silver_city','dungeon','ranked','victory','defeat','story']) and
      'renderSynthBgm(libItem.synth)' in audio and
      "AudioSystem.playBgm('pve_hub')" in gj and
      "State.pvpQueueType === 'ranked') AudioSystem.playBgm('ranked')" in gj)
check('V3346-D TV-壹贴图换为新素材',
      hashlib.md5(z.read('assets/public/images/tv_yi.jpg')).hexdigest() == '683b56a4fd86307586a09ff61343c7d9')
'''

pc_extra = r'''
// --- v33.46 结算即关房 / Chara跟随目标 / 程序化BGM ---
check('V3346-A 结算即关房 + 显式 close_room',
      ls.includes('function closeGameRoom(room) {') &&
      ls.includes("case 'close_room':") &&
      ls.includes('function handleCloseRoom(ws, player, data) {') &&
      gm.includes("send('close_room', { roomId: (State.game && State.game.roomId) || null })"));
check('V3346-B Chara大招落点跟随触发时目标',
      ls.includes('targetId: genMarkedTarget ? genMarkedTarget.id : null') &&
      ls.includes('p.id === entry.targetId') &&
      ls.includes('var fireX = victim && victim.position ? victim.position.x : entry.x;'));
check('V3346-C 8首程序化BGM与场景接入',
      audio.includes('const SYNTH_TRACKS = {') &&
      ['pve_hub','pve_battle','silver_city','dungeon','ranked','victory','defeat','story'].every(t => audio.includes(t + ': {')) &&
      audio.includes('renderSynthBgm(libItem.synth)') &&
      gm.includes("AudioSystem.playBgm('pve_hub')") &&
      gm.includes("State.pvpQueueType === 'ranked') AudioSystem.playBgm('ranked')"));
check('V3346-D TV-壹贴图换为新素材',
      require('crypto').createHash('md5').update(fs.readFileSync(path.join(tmp, 'www/images/tv_yi.jpg'))).digest('hex') === '683b56a4fd86307586a09ff61343c7d9');
'''

def gen(src, dst, extra, marker, repairs):
    with io.open(src, 'r', encoding='utf-8-sig') as f:
        s = f.read()
    for a, b in COMMON:
        s = s.replace(a, b)
    for a, b in repairs:
        s = s.replace(a, b)
    if marker not in s:
        raise SystemExit('marker not found in ' + src)
    s = s.replace(marker, extra + '\n' + marker, 1)
    with io.open(dst, 'w', encoding='utf-8', newline='\n') as f:
        f.write(s)
    print('generated ' + dst)

APK_REPAIRS = [
    ('import zipfile, sys, re', 'import zipfile, sys, re, hashlib'),
    ("\"playBgm('ch8_result'\" in pv", "\"var resultBgm = (st && (st.chapter === 8 || st.chapter === 9)) ? 'ch8_result' : 'victory';\" in pv"),
    ("'var deathSkin = d.victimSkinId || casterSkinOf(d.victimId);' in gj",
     "'var deathSkin = (isKillSkin ? myKillSkin : null) || d.victimSkinId || casterSkinOf(d.victimId);' in gj"),
]
PC_REPAIRS = [
    ("pv.includes(\"playBgm('ch8_result'\")", "pv.includes(\"var resultBgm = (st && (st.chapter === 8 || st.chapter === 9)) ? 'ch8_result' : 'victory';\")"),
    ("gm.includes('var deathSkin = d.victimSkinId || casterSkinOf(d.victimId);')",
     "gm.includes('var deathSkin = (isKillSkin ? myKillSkin : null) || d.victimSkinId || casterSkinOf(d.victimId);')"),
    ("pkg.productName === '破晓之战S7执行者'",
     "(pkg.productName === '破晓之战S7执行者' || (pkg.description || '').includes('破晓之战S7执行者'))"),
]

# v33.45 脚本已经过修复（死亡特效断言、productName），这里保留其修复结果
gen(APK_SRC, APK_DST, apk_extra, 'passed = sum(1 for _, c in results if c)', APK_REPAIRS)
gen(PC_SRC, PC_DST, pc_extra, 'const passed = results.filter(Boolean).length;', PC_REPAIRS)
