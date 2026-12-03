# -*- coding: utf-8 -*-
"""v32.43 修复流浪者技能目标错误：细雪/焚烬错走「选棋子」流程导致服务端收不到坐标"""
import io, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def load(rel):
    p = os.path.join(ROOT, rel)
    s = io.open(p, encoding='utf-8', newline='').read()
    crlf = s.count('\r\n')
    lf = s.count('\n') - crlf
    nl = '\r\n' if crlf > lf else '\n'
    return p, s, nl


def rep1(s, old, new, tag, nl):
    """支持 CRLF / LF 双变体匹配"""
    if old in s:
        n = s.count(old)
        if n != 1:
            print('ANCHOR FAIL [%s] count=%d' % (tag, n)); sys.exit(1)
        return s.replace(old, new, 1)
    oldn = old.replace('\n', nl)
    newn = new.replace('\n', nl)
    n = s.count(oldn)
    if n != 1:
        print('ANCHOR FAIL [%s] count=%d (nl=%r)' % (tag, n, nl)); sys.exit(1)
    return s.replace(oldn, newn, 1)


# ============ game.js ============
p, s, nl = load('mobile-app/www/js/game.js')
orig = s

# 1) 把细雪/焚烬加进「选择地块」技能分支（服务端只认 targetX/targetY）
s = rep1(s,
    "|| skillId === 'flame_slash' || (skillId === 'arrow_ult' && State.pendingUltMode === 'explosion')",
    "|| skillId === 'flame_slash' || skillId === 'fine_snow' || skillId === 'ash_burn' || (skillId === 'arrow_ult' && State.pendingUltMode === 'explosion')",
    'game:cell分支加入细雪焚烬', nl)

# 2) 补提示文案
s = rep1(s,
    "      else if (skillId === 'poison_arrow') hintText = '🏹【毒箭】点击敌人（4格内，15自然伤害+中毒每回合1血持续5回合）';",
    "      else if (skillId === 'fine_snow') hintText = '🌨️【细雪】点击4格内的敌人（10点冰属性伤害+减速3回合）';\n"
    "      else if (skillId === 'ash_burn') hintText = '⚔️【焚烬】点击3格内的敌人（突进斩击4+20%已损血量的灼热伤害，随后返回原位）';\n"
    "      else if (skillId === 'poison_arrow') hintText = '🏹【毒箭】点击敌人（4格内，15自然伤害+中毒每回合1血持续5回合）';",
    'game:hint文案', nl)

# 3) 从「选棋子」分支移除细雪/焚烬
s = rep1(s,
    "skillId === 'alloy_dagger' || skillId === 'fine_snow' || skillId === 'ash_burn' || (skillId === 'arrow_ult' && State.pendingUltMode === 'flash')",
    "skillId === 'alloy_dagger' || (skillId === 'arrow_ult' && State.pendingUltMode === 'flash')",
    'game:移除piece分支细雪焚烬', nl)

if s != orig:
    io.open(p, 'w', encoding='utf-8', newline='').write(s)
    print('game.js patched')
else:
    print('game.js NO CHANGE'); sys.exit(1)

# ============ local-server.js ============
p, s, nl = load('mobile-app/www/js/local-server.js')
orig = s

# 4) 细雪：targetId 兜底解析坐标
s = rep1(s,
    "      const fsX = data.targetX, fsY = data.targetY;\n"
    "      if (fsX === undefined || fsY === undefined) { send(ws, 'error', { message: '请选择细雪目标' }); return; }",
    "      let fsX = data.targetX, fsY = data.targetY;\n"
    "      // v32.43 修复：前端按棋子选择时只带 targetId，这里兜底解析成坐标\n"
    "      if ((fsX === undefined || fsY === undefined) && data.targetId !== undefined) {\n"
    "        const fsById = state.players.find(q => q.alive && String(q.id) === String(data.targetId));\n"
    "        if (fsById && fsById.position) { fsX = fsById.position.x; fsY = fsById.position.y; }\n"
    "      }\n"
    "      if (fsX === undefined || fsY === undefined) { send(ws, 'error', { message: '请选择细雪目标' }); return; }",
    'server:细雪targetId兜底', nl)

# 5) 焚烬：targetId 兜底解析坐标
s = rep1(s,
    "      const abX = data.targetX, abY = data.targetY;\n"
    "      if (abX === undefined || abY === undefined) { send(ws, 'error', { message: '请选择焚烬目标' }); return; }",
    "      let abX = data.targetX, abY = data.targetY;\n"
    "      // v32.43 修复：同上，兼容只传 targetId 的调用\n"
    "      if ((abX === undefined || abY === undefined) && data.targetId !== undefined) {\n"
    "        const abById = state.players.find(q => q.alive && String(q.id) === String(data.targetId));\n"
    "        if (abById && abById.position) { abX = abById.position.x; abY = abById.position.y; }\n"
    "      }\n"
    "      if (abX === undefined || abY === undefined) { send(ws, 'error', { message: '请选择焚烬目标' }); return; }",
    'server:焚烬targetId兜底', nl)

if s != orig:
    io.open(p, 'w', encoding='utf-8', newline='').write(s)
    print('local-server.js patched')
else:
    print('local-server.js NO CHANGE'); sys.exit(1)
