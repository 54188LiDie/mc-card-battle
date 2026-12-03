# -*- coding: utf-8 -*-
# v32.42 更新双端 verify 脚本：版本断言 + 罪烨 S19/S20
import io, re, sys, os

ROOT = os.path.normpath(os.path.join(os.path.dirname(__file__), '..'))

def load(rel):
    p = os.path.join(ROOT, rel)
    s = io.open(p, encoding='utf-8', newline='').read()
    nl = '\r\n' if s.count('\r\n') > s.count('\n') * 0.5 else '\n'
    return p, s, nl

def save(p, s):
    io.open(p, 'w', encoding='utf-8', newline='').write(s)

# ---------- APK (python) ----------
p, s, nl = load('tools/verify_apk_v3238.py')
s = s.replace("C('S12 版本参数', 'local-server.js?v=61' in html, 'game.js?v=63' in html, 'board.css?v=51' in html)",
              "C('S12 版本参数', 'local-server.js?v=62' in html, 'game.js?v=64' in html, 'board.css?v=52' in html)")
m = re.search(r"C\('S18[\s\S]*?for n in names\)\)", s)
if not m:
    print('S18 anchor not found'); sys.exit(1)
add = nl.join([
"C('S19 罪烨：定义/技能/被动/虚影/火盾/大招', \"'zui_ye': { id: 'zui_ye', name: '罪烨'\" in server,",
"  \"case 'flame_slash': {\" in server, \"case 'ash_burn': {\" in server,",
"  \"case 'ember_ghost': {\" in server, \"case 'jun_yan_armor': {\" in server,",
"  'function zuiyeApplyBurn' in server, 'function zuiyeOnFireHit' in server,",
"  'zuiye_phantom' in server, 'zuiyeFireShield' in server, \"'wanderer', 'creeper', 'zui_ye']\" in server)",
"C('S20 罪烨前端+CSS+贴图', \"skillId === 'flame_slash'\" in game, \"case 'jun_yan_armor':\" in game,",
"  'zuiye-phantom' in board, 'zuiye-ult-aura' in board, 'zuiye-flame-cell' in board,",
"  any(n.endswith('images/zuiye.jpg') for n in names))",
])
s = s[:m.end()] + nl + add + s[m.end():]
save(p, s)
print('apk verify updated')

# ---------- PC (js) ----------
p2, s2, nl2 = load('tools/verify_pc_asar_v3238.js')
s2 = s2.replace("version === '32.41.0'", "version === '32.42.0'")
s2 = s2.replace("html.includes('local-server.js?v=61') && html.includes('game.js?v=63') && html.includes('board.css?v=51')",
                "html.includes('local-server.js?v=62') && html.includes('game.js?v=64') && html.includes('board.css?v=52')")
m2 = re.search(r"C\('S18[^\n]*\);", s2)
if not m2:
    print('S18 js anchor not found'); sys.exit(1)
zy = "'zui_ye': { id: 'zui_ye', name: '罪烨'"
add2 = nl2.join([
"C('S19 罪烨：定义/技能/被动/虚影/火盾/大招', server.includes(\"" + zy + "\") && server.includes(\"case 'flame_slash': {\") && server.includes(\"case 'ash_burn': {\") && server.includes(\"case 'ember_ghost': {\") && server.includes(\"case 'jun_yan_armor': {\") && server.includes('function zuiyeApplyBurn') && server.includes('zuiye_phantom') && server.includes(\"'wanderer', 'creeper', 'zui_ye']\"));",
"C('S20 罪烨前端+CSS+贴图', game.includes(\"skillId === 'flame_slash'\") && game.includes(\"case 'jun_yan_armor':\") && board.includes('zuiye-phantom') && board.includes('zuiye-ult-aura') && board.includes('zuiye-flame-cell') && /zuiye\\.jpg/.test(server));",
])
s2 = s2[:m2.end()] + nl2 + add2 + s2[m2.end():]
save(p2, s2)
print('pc verify updated')
