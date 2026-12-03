# -*- coding: utf-8 -*-
"""v32.43b 修复落霜领域自伤/伤友军问题"""
import io, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
p = os.path.join(ROOT, 'mobile-app/www/js/local-server.js')
s = io.open(p, encoding='utf-8', newline='').read()
crlf = s.count('\r\n'); lf = s.count('\n') - crlf
nl = '\r\n' if crlf > lf else '\n'
orig = s


def rep1(s, old, new, tag):
    for o, n in ((old, new), (old.replace('\n', nl), new.replace('\n', nl))):
        c = s.count(o)
        if c == 1:
            return s.replace(o, n, 1)
    print('ANCHOR FAIL [%s] count=%d' % (tag, s.count(old.replace('\n', nl)))); sys.exit(1)


s = rep1(s,
    "function frostZoneStrike(room, state, zone, caster) {\n"
    "  state.players.forEach(p => {\n"
    "    if (p.alive && manhattanDistance({ x: zone.x, y: zone.y }, p.position) <= 2) {\n"
    "      const res = applyDamage(p, 15, state, caster || null, { element: 'ice' });\n"
    "      if (!res.parried && !res.domainBlocked && caster) caster.damageDealt += res.totalDamage;\n"
    "      addLog(state, `❄️ ${p.name} 困在【落霜】中，受到${res.totalDamage || 0}点冰属性伤害`);\n"
    "      if (p.alive) applySlowUnit(room, state, p, 2, '【落霜】');\n"
    "      checkDeath(room, state, p, caster || null);\n"
    "    }\n"
    "  });\n"
    "  (state.summons || []).forEach(s => {\n"
    "    if (isTargetableSummon(s) && manhattanDistance({ x: zone.x, y: zone.y }, s.position) <= 2) {\n"
    "      applySummonDamage(room, state, s, 15, caster || null, {});\n"
    "      addLog(state, `❄️ 召唤物 ${s.name || ''} 被【落霜】冰箭命中`);\n"
    "    }\n"
    "  });\n"
    "}",
    "function frostZoneStrike(room, state, zone, caster) {\n"
    "  // v32.43 修复：落霜领域此前对范围内所有角色（含施法者本人与队友）生效，\n"
    "  // 判定敌我用 judge（施法者即使阵亡也保留队伍归属），伤害归属仍用存活施法者\n"
    "  const judge = caster || null;\n"
    "  const attacker = (caster && caster.alive) ? caster : null;\n"
    "  state.players.forEach(p => {\n"
    "    if (!p.alive) return;\n"
    "    if (judge && (p === judge || String(p.id) === String(judge.id) || isSameTeam(state, p, judge))) return;\n"
    "    if (manhattanDistance({ x: zone.x, y: zone.y }, p.position) <= 2) {\n"
    "      const res = applyDamage(p, 15, state, attacker, { element: 'ice' });\n"
    "      if (!res.parried && !res.domainBlocked && attacker) attacker.damageDealt += res.totalDamage;\n"
    "      addLog(state, `❄️ ${p.name} 困在【落霜】中，受到${res.totalDamage || 0}点冰属性伤害`);\n"
    "      if (p.alive) applySlowUnit(room, state, p, 2, '【落霜】');\n"
    "      checkDeath(room, state, p, attacker);\n"
    "    }\n"
    "  });\n"
    "  (state.summons || []).forEach(s => {\n"
    "    if (!isTargetableSummon(s)) return;\n"
    "    if (judge) {\n"
    "      const sOwner = (s.ownerId !== undefined) ? state.players.find(q => String(q.id) === String(s.ownerId)) : null;\n"
    "      if (String(s.ownerId) === String(judge.id)) return;\n"
    "      if (sOwner && isSameTeam(state, sOwner, judge)) return;\n"
    "    }\n"
    "    if (manhattanDistance({ x: zone.x, y: zone.y }, s.position) <= 2) {\n"
    "      applySummonDamage(room, state, s, 15, attacker, {});\n"
    "      addLog(state, `❄️ 召唤物 ${s.name || ''} 被【落霜】冰箭命中`);\n"
    "    }\n"
    "  });\n"
    "}",
    'server:落霜敌我过滤')

# tickFrostZones：即使施法者阵亡也把归属传下去（仅用于敌我判定）
s = rep1(s,
    "      const caster = zone.casterId ? state.players.find(q => q.id === zone.casterId) : null;\n"
    "      frostZoneStrike(room, state, zone, caster && caster.alive ? caster : null);",
    "      const caster = zone.casterId ? state.players.find(q => q.id === zone.casterId) : null;\n"
    "      frostZoneStrike(room, state, zone, caster);",
    'server:落霜tick保留归属')

if s == orig:
    print('NO CHANGE'); sys.exit(1)
io.open(p, 'w', encoding='utf-8', newline='').write(s)
print('frostZoneStrike patched')
