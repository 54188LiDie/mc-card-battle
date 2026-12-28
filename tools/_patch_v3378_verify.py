import io

# ---------- APK verifier ----------
p = 'tools/verify_apk_v3378.py'
s = io.open(p, encoding='utf-8').read()
s = s.replace('v33.77 APK', 'v33.78 APK')
s = s.replace('破晓之战S7执行者-v33.77.0.apk', '破晓之战S7执行者-v33.78.0.apk')
s = s.replace(r'outputs\v33.77', r'outputs\v33.78')
s = s.replace("check('VER SW v1.3.189', 'mc-card-battle-v1.3.189' in sw)",
              "check('VER SW v1.3.190', 'mc-card-battle-v1.3.190' in sw)")
s = s.replace("check('VER game?v=177', 'js/game.js?v=177' in idx)",
              "check('VER game?v=178', 'js/game.js?v=178' in idx)")
s = s.replace("check('VER local-server?v=160', 'js/local-server.js?v=160' in idx)",
              "check('VER local-server?v=161', 'js/local-server.js?v=161' in idx)")
s = s.replace("check('VER board?v=102 style?v=11 audio?v=24 daily?v=3',",
              "check('VER board?v=103 style?v=12 audio?v=31 daily?v=4',")
s = s.replace("'css/board.css?v=102' in idx and 'css/style.css?v=12' in idx and",
              "'css/board.css?v=103' in idx and 'css/style.css?v=12' in idx and")
s = s.replace("check('VER 页脚 v33.77', 'v33.77 · 点击检查更新' in idx)",
              "check('VER 页脚 v33.78', 'v33.78 · 点击检查更新' in idx)")
s = s.replace("print('APK v33.77 TOTAL", "print('APK v33.78 TOTAL")

apk_new = (
    "# --- v33.78 李蝶三号分身 四技能 + 贴图 + 主题 ---\n"
    "check('V3378-1 李蝶三号角色定义+三处注册入包(APK)',\n"
    "      \"'lidie3': { id: 'lidie3', name: '李蝶三号分身'\" in ls and\n"
    "      \"image: 'images/lidie3.jpg'\" in ls and\n"
    "      \"id: 'lidie3', name: '李蝶三号分身', rarity: 'epic', icon: '🌌', price: 300\" in ls and\n"
    "      \"'blackhole_orb'\" in ls and \"'antimatter_nuke'\" in ls)\n"
    "check('V3378-2 四技能服务端逻辑入包(APK)',\n"
    "      'function ld3BlastDamage' in ls and 'function ld3Pulse' in ls and\n"
    "      'function tickLd3FieldsBigTurn' in ls and 'function tickLd3Orb' in ls and\n"
    "      \"case 'blackhole_orb':\" in ls and \"case 'pulse_shock':\" in ls and\n"
    "      \"case 'dark_orb':\" in ls and \"case 'antimatter_nuke':\" in ls)\n"
    "check('V3378-3 场地实体+前端表现入包(APK)',\n"
    "      'ld3Fields' in ls and 'ld3-orb-aura' in bcss and 'ld3-blackhole' in bcss and\n"
    "      'ld3-nuke' in bcss and 'function playLidie3Fx' in gj)\n"
    "check('V3378-4 贴图+预加载入包(APK)',\n"
    "      'assets/public/images/lidie3.jpg' in NAMES and 'lidie3.jpg' in pre)\n"
    "\n"
)
s = s.replace('passed = sum(1 for _, c in results if c)', apk_new + 'passed = sum(1 for _, c in results if c)')
io.open(p, 'w', encoding='utf-8').write(s)
print('APK verifier updated')

# ---------- PC verifier ----------
p = 'tools/verify_pc_asar_v3378.js'
s = io.open(p, encoding='utf-8').read()
s = s.replace('v33.77 PC', 'v33.78 PC')
s = s.replace('PC v33.77 TOTAL', 'PC v33.78 TOTAL')

pc_new = (
    "// --- v33.78 李蝶三号分身 四技能 + 贴图 + 主题 ---\n"
    "check('V3378-1 李蝶三号角色定义+三处注册入包(PC)',\n"
    "  ls.includes(\"'lidie3': { id: 'lidie3', name: '李蝶三号分身'\") &&\n"
    "  ls.includes(\"image: 'images/lidie3.jpg'\") &&\n"
    "  ls.includes(\"id: 'lidie3', name: '李蝶三号分身', rarity: 'epic', icon: '🌌', price: 300\") &&\n"
    "  ls.includes(\"'blackhole_orb'\") && ls.includes(\"'antimatter_nuke'\"));\n"
    "check('V3378-2 四技能服务端逻辑入包(PC)',\n"
    "  ls.includes('function ld3BlastDamage') && ls.includes('function ld3Pulse') &&\n"
    "  ls.includes('function tickLd3FieldsBigTurn') && ls.includes('function tickLd3Orb') &&\n"
    "  ls.includes(\"case 'blackhole_orb':\") && ls.includes(\"case 'pulse_shock':\") &&\n"
    "  ls.includes(\"case 'dark_orb':\") && ls.includes(\"case 'antimatter_nuke':\"));\n"
    "check('V3378-3 场地实体+前端表现入包(PC)',\n"
    "  ls.includes('ld3Fields') && bcss.includes('ld3-orb-aura') && bcss.includes('ld3-blackhole') &&\n"
    "  bcss.includes('ld3-nuke') && gm.includes('function playLidie3Fx'));\n"
    "check('V3378-4 贴图+预加载入包(PC)',\n"
    "  fs.existsSync(path.join(tmp, 'www', 'images', 'lidie3.jpg')) &&\n"
    "  read('www/js/battle-preload.js').includes('lidie3.jpg'));\n"
    "\n"
)
s = s.replace('const passed = results.filter(Boolean).length;', pc_new + 'const passed = results.filter(Boolean).length;')
io.open(p, 'w', encoding='utf-8').write(s)
print('PC verifier updated')
