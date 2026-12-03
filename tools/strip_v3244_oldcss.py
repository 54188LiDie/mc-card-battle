# -*- coding: utf-8 -*-
# v32.44：删除旧版战斗 UI 样式（用户要求先删旧UI防止显示bug）
# 括号感知：在任意深度（含 @media 内）移除选择器命中的规则块；多选择器规则只剥离命中的项。
import io, sys

TARGETS = [
    '.game-top-bar', '.turn-info', '.current-turn-name', '.turn-timer', '.game-actions',
    '.players-bar', '.player-panel', '.player-avatar-small', '.player-info-mini', '.player-name-mini',
    '.player-hp-bar', '.player-hp-fill', '.player-hp-text', '.player-shield-bar', '.player-shield-fill',
    '.player-shield-text', '.charge-indicator',
    '.board-container', '.board-wrapper',
    '.hand-area', '.action-buttons', '.action-btn', '.action-icon', '.action-label',
    '.skills-bar', '.skill-btn', '.skill-icon', '.skill-name', '.skill-cd',
    '.skill-confirm-bar', '.battle-log', '.log-header', '.log-content', '.close-log', '.log-entry',
    '.chat-bar', '.chat-input', '.chat-send-btn', '.action-hint', '.zoom-controls', '.zoom-btn',
]

import re as _re

def item_matches(item):
    item = item.strip()
    # 剥离 CSS 注释后再比对（注释常写在规则上方，会被 head 一并带入）
    item = _re.sub(r'/\*.*?\*/', ' ', item, flags=_re.S).strip()
    item = ' '.join(item.split())  # 归一空白
    # 取最后一个空格后的片段（如 "/* 玩家信息栏 */ .players-bar" -> ".players-bar"）
    if ' ' in item:
        item = item.split(' ')[-1]
    if not item:
        return False
    for t in TARGETS:
        if item == t:
            return True
        if item.startswith(t) and len(item) > len(t) and item[len(t)] in '.: >~+[#,':
            return True
    return False

def selector_hits(sel):
    parts = [p for p in sel.split(',')]
    hit = [p for p in parts if item_matches(p)]
    keep = [p for p in parts if not item_matches(p)]
    return hit, keep

def strip_css(src, fname):
    nl = '\r\n' if src.count('\r\n') > (src.count('\n') - src.count('\r\n')) else '\n'
    out = []
    i = 0
    n = len(src)
    removed = 0
    while i < n:
        # 找下一条规则的开始（下一个 '{'）
        b = src.find('{', i)
        if b == -1:
            out.append(src[i:]); break
        head = src[i:b]
        # 找匹配的 '}'
        depth = 1
        j = b + 1
        while j < n and depth:
            if src[j] == '{': depth += 1
            elif src[j] == '}': depth -= 1
            j += 1
        body = src[b+1:j-1]
        sel = head.rstrip()
        # 取 head 中最后一个规则开始位置之后的选择器文本（前面的 output 已写 i..sel_start）
        # head 可能含前一条规则的结尾'}'与空白，取最后一段
        sel_start = max(head.rfind('}'), head.rfind(';'))
        sel_text = head[sel_start+1:] if sel_start != -1 else head
        sel_clean = sel_text.strip()
        # 剥离注释后判断 @规则（注释在 @media 前会误判为普通规则）
        sel_bare = _re.sub(r'/\*.*?\*/', ' ', sel_clean, flags=_re.S).strip()
        if sel_bare.startswith('@media') or sel_bare.startswith('@supports') or sel_bare.startswith('@keyframes') or sel_bare.startswith('@-'):
            # 整块保留（内部的规则由递归处理——此处手动递归 body）
            pre = src[i:sel_start+1] if sel_start != -1 else src[i:i]  # '@media ... {' 前的部分
            out.append(pre)
            out.append(sel_text if sel_start != -1 else '')
            # 递归处理 body
            inner = strip_css(body, fname)[0]
            out.append('{')
            if inner:
                out.append(inner)
            out.append('}')
            # 保留块后的空白（'}' 后到 j 的空白属于 next head 处理）
            i = j
            continue
        hit, keep = selector_hits(sel_clean) if sel_clean else ([], [])
        if not sel_clean or (not hit):
            out.append(src[i:j])
            i = j
            continue
        # 有命中：写 head 中 sel_start 之前的部分
        out.append(src[i:sel_start+1] if sel_start != -1 else '')
        if keep:
            out.append(', '.join(p.strip() for p in keep))
            out.append('{')
            out.append(body)
            out.append('}')
            removed += 0
            print('%s: partial strip -> %s' % (fname, ' | '.join(hit)))
        else:
            removed += 1
            # 吞掉块后紧跟的换行，避免空行堆积
            k = j
            while k < n and src[k] in '\r\n':
                k += 1
            j = k
            print('%s: removed -> %s' % (fname, sel_clean.replace(nl, ' ')[:70]))
        i = j
    return ''.join(out), removed

def remove_media_block(src, marker, fname):
    # 删除整个 @media ... { ... } 块（按 marker 前缀匹配）
    idx = src.find(marker)
    if idx == -1:
        print('%s: media block not found: %s' % (fname, marker[:50])); return src
    b = src.find('{', idx)
    depth = 1; j = b + 1
    while j < len(src) and depth:
        if src[j] == '{': depth += 1
        elif src[j] == '}': depth -= 1
        j += 1
    k = j
    while k < len(src) and src[k] in '\r\n':
        k += 1
    print('%s: removed media block (%d bytes)' % (fname, k - idx))
    return src[:idx] + src[k:]

for path in ['mobile-app/www/css/style.css', 'mobile-app/www/css/mobile.css']:
    s = io.open(path, encoding='utf-8', newline='').read()
    before = len(s)
    s, _ = strip_css(s, path.split('/')[-1])
    if path.endswith('mobile.css'):
        s = remove_media_block(s, '@media (max-width: 900px) and (orientation: landscape) and (max-height: 500px)', 'mobile.css')
    io.open(path, 'w', encoding='utf-8', newline='').write(s)
    # 括号平衡检查
    print('%s: %d -> %d bytes, braces balance: %d' % (path, before, len(s), s.count('{') - s.count('}')))
print('done')
