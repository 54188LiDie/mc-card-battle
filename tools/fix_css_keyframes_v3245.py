# -*- coding: utf-8 -*-
"""修复 style.css / mobile.css 中被误删 @keyframes 头造成的 '}{' 残块：
把 '}{' 替换为 '}\n@keyframes <最近出现的animation名>'，恢复合法 CSS。"""
import re, io, sys

def fix(path):
    with io.open(path, 'r', encoding='utf-8') as f:
        text = f.read()
    out = []
    last_name = None
    i = 0
    n = len(text)
    changed = 0
    while i < n:
        if text[i] == '}' and i + 1 < n and text[i+1] == '{':
            # 向前找最近的 animation: NAME
            head = text[:i]
            m = None
            for m in re.finditer(r'animation(?:-name)?\s*:\s*([A-Za-z_][\w-]*)', head):
                pass
            name = m.group(1) if m else 'unknownKF'
            out.append('}\n\n@keyframes ' + name + ' ')
            i += 2
            changed += 1
        else:
            out.append(text[i])
            i += 1
    new = ''.join(out)
    # 行660式内联残块: '...; }{ 0% {...} }{' 已被上面处理为 @keyframes
    if new != text:
        with io.open(path, 'w', encoding='utf-8', newline='') as f:
            f.write(new)
    # 校验括号平衡
    bal = 0
    min_bal = 0
    for ch in new:
        if ch == '{': bal += 1
        elif ch == '}': bal -= 1
        min_bal = min(min_bal, bal)
    print(path, 'repaired=', changed, 'brace_balance=', bal, 'min=', min_bal)
    return bal == 0 and min_bal == 0

ok1 = fix(r'C:\Users\admin\WorkBuddy\2026-06-25-10-42-17\mobile-app\www\css\style.css')
ok2 = fix(r'C:\Users\admin\WorkBuddy\2026-06-25-10-42-17\mobile-app\www\css\mobile.css')
ok3 = fix(r'C:\Users\admin\WorkBuddy\2026-06-25-10-42-17\mobile-app\www\css\mobile-v2.css')
sys.exit(0 if (ok1 and ok2 and ok3) else 1)
