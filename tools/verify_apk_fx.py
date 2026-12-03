# v29.5 特效替换 APK 内验证：zipfile 解包 assets 做关键点检查
import zipfile, os, sys

APK = r'C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/mobile-app/android/app/build/outputs/apk/debug/app-debug.apk'

def main():
    z = zipfile.ZipFile(APK)
    names = z.namelist()
    def read(n):
        return z.read('assets/public/' + n).decode('utf-8', 'ignore')
    ls = read('js/local-server.js')
    gj = read('js/game.js')
    css = read('css/board.css')
    fx = [n for n in names if n.startswith('assets/public/images/fx/')]

    checks = [
        ('fx素材目录: 48张全部打进APK', len(fx) == 48),
        ('fx: 20张刀光雪碧图', sum(1 for n in fx if '/slash_' in n) == 20),
        ('fx: tornado_sheet存在', any('tornado_sheet' in n for n in fx)),
        ('fx: 3张血溅雪碧图', sum(1 for n in fx if '/blood_hit_' in n) == 3),
        ('fx: 24张Kenney粒子', sum(1 for n in fx if n.endswith(('_a.png', '_b.png', '_c.png')) and '/slash_' not in n and '/blood_hit_' not in n) == 24),
        ('GJ: PARTICLE_SPRITES映射', 'PARTICLE_SPRITES' in gj and "fire: ['fire_a.png'" in gj),
        ('GJ: createParticles注入背景图', 'images/fx/' in gj and 'backgroundImage' in gj),
        ('GJ: SPRITE_FX播放器', 'SPRITE_FX' in gj and 'function playSpriteFx' in gj),
        ('GJ: 血镰接刀光', gj.count("playSpriteFx(t.id, 'slash_fire')") >= 2),
        ('GJ: 腥风蓝刀光', "playSpriteFx(t.id, 'slash_blue')" in gj),
        ('GJ: 回刀紫刀光', "playSpriteFx(rbT.id, 'slash_purple')" in gj),
        ('GJ: 横扫白刀光', "playSpriteFx(t.id, 'slash_classic')" in gj),
        ('GJ: 凋灵系龙卷x4', gj.count("playSpriteFx(t.id, 'tornado', { cls: 'tint-wither'") == 4),
        ('GJ: 普攻血溅', "playSpriteFx(d.targetId, 'blood_hit')" in gj),
        ('GJ: 乱流tornado内联帧宽', '--turb-fw:${cellSize}px' in gj),
        ('CSS: .sprite-fx样式', '.sprite-fx' in css and 'flip-x' in css),
        ('CSS: .turbulence-fx帧循环', 'turbFrameLoop' in css and 'tornado_sheet.png' in css),
        ('CSS: tint-wither染色', 'tint-wither' in css),
        ('CSS: 粒子精灵样式', 'particle.ice { filter: hue-rotate' in css),
        ('基线: 303双形态仍在', 'formAbilitiesForPlayer' in ls),
        ('基线: 闪响应机制仍在', 'DODGE_LIMIT_PER_TURN' in ls),
        ('基线: 村庄系统仍在', 'villageBuildings' in ls),
        ('基线: 手牌上限7仍在', '7 - ' in ls),
    ]
    ok = True
    for name, passed in checks:
        print(('PASS ' if passed else 'FAIL ') + name)
        ok = ok and passed
    print('FX_COUNT_DETAIL:', len(fx))
    print('ALL_OK' if ok else 'HAS_FAIL')

if __name__ == '__main__':
    main()
