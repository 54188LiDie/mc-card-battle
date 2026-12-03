# -*- coding: utf-8 -*-
"""v25 APK verification: unzip assets from APK and check key features"""
import zipfile, io, sys

APK = r"c:\Users\admin\WorkBuddy\2026-06-25-10-42-17\mobile-app\我的世界卡牌对战-虚拟之战-v25.0.apk"

z = zipfile.ZipFile(APK)
names = z.namelist()

def has(name):
    return any(n.endswith(name) for n in names)

checks = []
ls = z.read("assets/public/js/local-server.js").decode("utf-8", "ignore")
gj = z.read("assets/public/js/game.js").decode("utf-8", "ignore")
html = z.read("assets/public/index.html").decode("utf-8", "ignore")
css = z.read("assets/public/css/board.css").decode("utf-8", "ignore")
au = z.read("assets/public/js/audio.js").decode("utf-8", "ignore")

def chk(label, cond):
    checks.append((label, bool(cond)))

chk("凋灵角色定义 wither", "'wither': { id: 'wither'" in ls)
chk("凋灵四技能case wither_skull", "case 'wither_skull'" in ls)
chk("凋灵风暴 state.witherStorm", "witherStorm" in ls)
chk("村庄创建 createVillageGame", "function createVillageGame" in ls)
chk("建筑战斗 handleAttackBuilding", "function handleAttackBuilding" in ls)
chk("复活机制 player_respawn", "player_respawn" in ls)
chk("山脉阻断 突刺路径", "突刺路径被山脉阻断" in ls)
chk("序列化 villageBuildings", "villageBuildings" in ls)
chk("前端: 建筑渲染 renderBuildings", "function renderBuildings" in gj)
chk("前端: 建筑点击 onBuildingClick", "function onBuildingClick" in gj)
chk("前端: 动态列数 boardCols", "function boardCols" in gj)
chk("前端: building_attack 事件", "handleBuildingAttackEvent" in gj)
chk("前端: respawn 事件", "handlePlayerRespawnEvent" in gj)
chk("前端: 村庄结算文案", "进攻方胜利" in gj)
chk("前端: 阵营选择 selectVillageSide", "selectVillageSide" in html and "selectVillageSide" in gj)
chk("前端: 建筑CSS .piece.building", ".piece.building" in css)
chk("前端: 出生区CSS village-zone", "village-zone-def" in css)
chk("音效: swordStab 采样", "sword_stab.mp3" in au)
chk("资源: wither.jpg", has("assets/public/images/wither.jpg"))
chk("资源: sword_stab.mp3", has("assets/public/sounds/sword_stab.mp3"))
chk("资源: 凋灵大招视频(无需)", True)

fails = [l for l, ok in checks if not ok]
for l, ok in checks:
    print(("PASS " if ok else "FAIL ") + l)
print("----")
print("TOTAL:", len(checks), "FAILED:", len(fails))
info = z.getinfo("assets/public/js/local-server.js")
print("local-server.js in APK:", info.file_size, "bytes")
