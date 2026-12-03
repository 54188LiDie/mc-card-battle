# -*- coding: utf-8 -*-
"""v28.0 实体303 APK 验证：APK内 assets 关键字符串 + 资源文件检查"""
import zipfile, sys

APK = r"C:\Users\admin\WorkBuddy\2026-06-25-10-42-17\mobile-app\android\app\build\outputs\apk\debug\app-debug.apk"

CHECKS = [
    # (描述, 文件, 关键字符串/存在性)
    ("303角色定义", "assets/public/js/local-server.js", "entity303"),
    ("303商店条目", "assets/public/js/local-server.js", "name: '实体303'"),
    ("流血被动函数", "assets/public/js/local-server.js", "applyBleedBy303"),
    ("侵蚀被动函数", "assets/public/js/local-server.js", "applyCorrosionBy303"),
    ("形态过滤函数", "assets/public/js/local-server.js", "formAbilitiesForPlayer"),
    ("血镰技能", "assets/public/js/local-server.js", "case 'blood_scythe'"),
    ("腥风技能", "assets/public/js/local-server.js", "case 'gale_dash'"),
    ("回刀技能", "assets/public/js/local-server.js", "case 'reel_blade'"),
    ("瞬身刀技能", "assets/public/js/local-server.js", "case 'flash_blade'"),
    ("乱流技能", "assets/public/js/local-server.js", "case 'turbulence'"),
    ("代码空间技能", "assets/public/js/local-server.js", "case 'code_space'"),
    ("形态切换大招", "assets/public/js/local-server.js", "case 'form_shift'"),
    ("乱流tick", "assets/public/js/local-server.js", "tickTurbulences"),
    ("代码空间tick", "assets/public/js/local-server.js", "tickCodeSpace"),
    ("AI角色池含303", "assets/public/js/local-server.js", "'a_camp', 'wither', 'entity303'"),
    ("流血tick", "assets/public/js/local-server.js", "type === 'bleed'"),
    ("侵蚀tick", "assets/public/js/local-server.js", "type === 'corrosion'"),
    ("血镰tick", "assets/public/js/local-server.js", "type === 'scythe_mark'"),
    ("前端选人303", "assets/public/js/game.js", "images/entity303_form1.jpg"),
    ("前端乱流渲染", "assets/public/js/game.js", "renderTurbulences"),
    ("前端代码空间渲染", "assets/public/js/game.js", "renderCodeSpace"),
    ("前端形态贴图切换", "assets/public/js/game.js", "dataset.charImg"),
    ("前端形态切换动画", "assets/public/js/game.js", "case 'form_shift'"),
    ("CSS乱流特效", "assets/public/css/board.css", "turbulence-fx"),
    ("CSS代码空间", "assets/public/css/board.css", "code-space-zone"),
    ("形态1贴图存在", "assets/public/images/entity303_form1.jpg", None),
    ("形态2贴图存在", "assets/public/images/entity303_form2.jpg", None),
]

fails = 0
with zipfile.ZipFile(APK) as z:
    names = set(z.namelist())
    for desc, fname, needle in CHECKS:
        if needle is None:
            ok = fname in names
        else:
            try:
                data = z.read(fname).decode("utf-8", "ignore")
                ok = needle in data
            except KeyError:
                ok = False
        print(("PASS" if ok else "FAIL") + " | " + desc)
        if not ok:
            fails += 1
    # 基线抽查
    for base in ["assets/public/js/local-server.js", "assets/public/js/game.js", "assets/public/index.html", "assets/public/images/wither.jpg"]:
        ok = base in names
        print(("PASS" if ok else "FAIL") + " | 基线:" + base)
        if not ok:
            fails += 1

print("\n%d checks, %d FAIL" % (len(CHECKS) + 4, fails))
sys.exit(1 if fails else 0)
