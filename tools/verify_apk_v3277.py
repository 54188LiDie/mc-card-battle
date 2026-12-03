# -*- coding: utf-8 -*-
"""v32.77 双端发版：APK(assets/public) 内容校验

覆盖 v32.72~v32.77 的全部源码改动，路径精确匹配 assets/public/，
避免 cordova 插件目录下同名 index.html 误命中。
"""
import os
import sys
import zipfile

ROOT = os.path.normpath(os.path.join(os.path.dirname(__file__), '..'))
APK = os.path.join(ROOT, '破晓之战S6-v32.82.0.apk')

passed, failed = 0, 0


def check(label, cond, extra=''):
    global passed, failed
    if cond:
        passed += 1
        print('PASS | ' + label + ((' | ' + extra) if extra else ''))
    else:
        failed += 1
        print('FAIL | ' + label + ((' | ' + extra) if extra else ''))


check('A1 APK 存在且体积合理', os.path.exists(APK) and os.path.getsize(APK) > 25 * 1024 * 1024,
      '%.2f MB' % (os.path.getsize(APK) / 1048576.0) if os.path.exists(APK) else 'missing')
if not os.path.exists(APK):
    sys.exit(1)

z = zipfile.ZipFile(APK)
names = z.namelist()
PREFIX = 'assets/public/'


def read(rel):
    p = PREFIX + rel
    if p not in names:
        return ''
    return z.read(p).decode('utf-8', 'ignore')


def has(rel):
    return (PREFIX + rel) in names


html = read('index.html')
sw = read('sw.js')
check('A2 精确路径 assets/public/index.html 已打进包', len(html) > 10000, '%d chars' % len(html))
check('A3 资源版本引用 v32.82',
      all(s in html for s in ['js/local-server.js?v=84', 'js/game.js?v=95', 'js/pve.js?v=16',
                              'css/board.css?v=59', 'css/mobile-v2.css?v=20',
                              'css/battle-v3.css?v=17', 'css/pve.css?v=16']))
check('A4 SW 缓存名 1.3.91', "CACHE_NAME = 'mc-card-battle-v1.3.91'" in sw)
_ls = read('js/local-server.js')
_gm = read('js/game.js')
_bd = read('css/board.css')
check('A6 v32.82 罪烨新皮肤在包内（定义/贴图/手机版禁自动镜头）',
      "skin-zuiye-netherlord" in _ls and "price: 1200" in _ls and
      has('images/zuiye_nether_lord.jpg') and
      'function isTouchViewport()' in _gm and
      'if (isTouchViewport()) return;' in _gm,
      'skin jpg=%s' % has('images/zuiye_nether_lord.jpg'))
check('A5 v32.81 潜能满级代码在包内（潜能表/血影分身/角色页展示）',
      'const POTENTIAL_MAX_EFFECTS = {' in _ls and "type: 'blood_clone'" in _ls and
      'function potMax(' in _ls and "s.type === 'blood_clone'" in _gm and
      'POTENTIAL_MAX_EFFECTS' in read('js/pve.js') and '.piece.blood-clone-unit' in _bd,
      'ls=%d chars' % len(_ls))

# v32.72 抽卡视频修复 + 资源
pve = read('js/pve.js')
check('B1 抽卡视频 className 修复在包内', "className = 'pve-gacha-video'" in pve)
check('B2 抽卡前置视频文件在包内',
      has('videos/gacha_normal10.mp4') and has('videos/gacha_source.mp4'))

# v32.73 PVE 等级 / 突破 / 材料副本
check('B3 PVE 角色与武器升级函数在包内',
      all(s in pve for s in ['levelUpRole', 'breakthroughRole', 'levelUpWeapon', 'breakthroughWeapon']))
check('B4 第五章材料副本在包内', '秘境试炼' in pve)

# v32.74 伤害跳字 / dock / 10000 伤害 / 力量药水
ls = read('js/local-server.js')
game = read('js/game.js')
check('B5 天机屠龙炮 10000 伤害', '10000' in ls)
check('B6 右侧卡牌效果 dock 日志在包内', 'cib-fxlog' in game)
check('B7 末影龙未选方向自动吐出', 'spitPending' in ls and 'auto' in ls.lower())

# v32.75 村民国王
check('B8 村民国王角色与技能在包内',
      all(s in ls for s in ['villager_king', 'royal_scepter', 'heritage', 'kingdomTrigger']))
check('B9 村民国王贴图在包内', has('images/villager_king.jpg'))

# v32.76 史蒂夫贴图遮挡
board = read('css/board.css')
check('B10 史蒂夫贴图伪元素已禁用',
      '.piece-body.piece-img::before' in board and 'content: none !important' in board)

# v32.77 平板触屏选角
mv2 = read('css/mobile-v2.css')
check('B11 平板 coarse pointer 媒体查询在包内',
      '(any-pointer: coarse)' in mv2 and '(pointer: coarse)' in mv2)
check('B12 平板 3/4 列角色网格在包内',
      'repeat(3, minmax(0, 1fr))' in mv2 and 'repeat(4, minmax(0, 1fr))' in mv2)

print('----')
print('APK TOTAL %d | PASS %d | FAIL %d' % (passed + failed, passed, failed))
sys.exit(1 if failed else 0)
