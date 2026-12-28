# -*- coding: utf-8 -*-
"""v34.32 5v5 固定 10x10 三图 + PVP 群山之间 布局设计与几何校验"""
from collections import deque, Counter

CH = {
    '.': 'plain', 'M': 'mountain', 'W': 'water', 'L': 'lava',
    'F': 'forest', 'S': 'sand', 'G': 'fog', 'P': 'poison', 'A': 'altar'
}


def rot180(half):
    return list(half) + [r[::-1] for r in reversed(half)]


def mirror_y(half):
    return list(half) + list(reversed(half))


def neighbors(ms, x, y):
    return [(x + dx, y + dy) for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)) if (x + dx, y + dy) in ms]


def check(name, rows, spawns, sym='rot180'):
    w, h = len(rows[0]), len(rows)
    for i, r in enumerate(rows):
        assert len(r) == w, '%s row %d length %d != %d: %s' % (name, i, len(r), w, r)
    assert all(c in CH for r in rows for c in r), name + ' unknown char'
    if sym == 'rot180':
        for y in range(h):
            for x in range(w):
                assert rows[y][x] == rows[h - 1 - y][w - 1 - x], '%s rot180 mismatch at (%d,%d)' % (name, x, y)
    elif sym == 'mirror_y':
        for y in range(h // 2):
            assert rows[y] == rows[h - 1 - y], '%s mirror_y mismatch row %d' % (name, y)
    print('\n=== %s (%dx%d) ===' % (name, w, h))
    for y, r in enumerate(rows):
        print('  %d  %s' % (y, r))
    for (x, y) in spawns:
        c = rows[y][x]
        assert c in ('.', 'S', 'F', 'A'), '%s spawn (%d,%d) is %s' % (name, x, y, c)
    passable = lambda x, y: rows[y][x] != 'M'
    start = spawns[0]
    seen = {start}
    q = deque([start])
    while q:
        x, y = q.popleft()
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            nx, ny = x + dx, y + dy
            if 0 <= nx < w and 0 <= ny < h and passable(nx, ny) and (nx, ny) not in seen:
                seen.add((nx, ny))
                q.append((nx, ny))
    total = sum(1 for y in range(h) for x in range(w) if passable(x, y))
    assert len(seen) == total, '%s disconnected: reachable %d of %d' % (name, len(seen), total)
    cnt = Counter(c for r in rows for c in r)
    print('  地形: ' + ', '.join('%s=%d' % (CH[k], v) for k, v in sorted(cnt.items())))
    ms = set((x, y) for y in range(h) for x in range(w) if rows[y][x] == 'M')
    adj = sum(1 for (x, y) in ms for dx, dy in ((1, 0), (0, 1)) if (x + dx, y + dy) in ms)
    isolated = sum(1 for p in ms if not neighbors(ms, *p))
    comps = []
    left = set(ms)
    while left:
        s = left.pop()
        comp = {s}
        qq = deque([s])
        while qq:
            p = qq.popleft()
            for q2 in neighbors(ms, *p):
                if q2 in left:
                    left.remove(q2)
                    comp.add(q2)
                    qq.append(q2)
        comps.append(len(comp))
    print('  山脉格=%d 相连边=%d 孤立=%d 连通块=%s' % (len(ms), adj, isolated, sorted(comps, reverse=True)))
    altars = [(x, y) for y in range(h) for x in range(w) if rows[y][x] == 'A']
    print('  祭坛=%d %s' % (len(altars), altars))
    print('  连通性 OK (%d/%d 可通行格可达)' % (len(seen), total))
    return rows


SPAWN_5V5 = [(2, 9), (3, 9), (5, 9), (6, 9), (8, 9),
             (2, 0), (3, 0), (5, 0), (6, 0), (8, 0)]

# ===== 海洋神殿 =====
OCEAN_HALF = [
    '..S....S..',  # y0 出生滩头
    'MAM...MS..',  # y1 侧翼礁台祭坛(1,1) 三面石柱，仅南北两路
    'WWS.A.SWW.',  # y2 水渠 + 沙台直架 + 中轴祭坛(4,2)
    'WWSMSMMSWW',  # y3 神殿北门(4,3) + 石柱墙
    '.WSMA.MSW.',  # y4 内殿主祭坛(4,4)
]

# ===== 下界岩浆 =====
NETHER_HALF = [
    '..S..S....',  # y0 出生黑曜石台
    '.A..LL..S.',  # y1 桥头祭坛(1,1) + 中央岩浆裂谷
    'LSL...LLSL',  # y2 长桥起始 + 熔岩沟
    'LSLMSMMLSL',  # y3 长桥 + 熔炉北门(4,3)
    'LALMALMLSL',  # y4 桥中祭坛(1,4) + 熔炉主祭坛(4,4)
]

# ===== 迷雾沼泽 =====
SWAMP_HALF = [
    '..F..F....',  # y0 出生林缘（(1,0) 为枯木堡唯一门）
    'MAMMG.MMM.',  # y1 枯木环堡祭坛(1,1) 三面山 + 雾
    'G.MMP.P...',  # y2 堡墙延续 + 毒沼外缘
    'F..M..M.G.',  # y3 枯木隘口 + 雾带伏击
    '.GAPAP.G..',  # y4 侧祭坛(2,4) + 中央毒沼主祭坛(4,4)
]

# ===== PVP 群山之间 (8x8, 上下镜像)：连绵山脉 + 草地峡谷 + 错位隘口 =====
MOUNTAIN_HALF = [
    '..F..F..',
    '.MM..MM.',
    '..MMMM..',
    'M...M..M',
]

for name, rows, spawns, sym in [
    ('brawl_ocean_temple', rot180(OCEAN_HALF), SPAWN_5V5, 'rot180'),
    ('brawl_nether_lava', rot180(NETHER_HALF), SPAWN_5V5, 'rot180'),
    ('brawl_fog_swamp', rot180(SWAMP_HALF), SPAWN_5V5, 'rot180'),
    ('mountain_valley', mirror_y(MOUNTAIN_HALF),
     [(0, 7), (7, 0), (0, 0), (7, 7), (1, 7), (6, 0), (2, 7), (4, 7), (6, 7), (3, 6), (4, 1)], 'mirror_y'),
]:
    check(name, rows, spawns, sym)
