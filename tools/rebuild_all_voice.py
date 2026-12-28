# -*- coding: utf-8 -*-
"""v33.60 统一重建所有 AI 角色语音：同角色每句用不同音色（性别音色池轮换）。
视频原声 5 条（drowned_king_idle / lidie2_s1,s2 / lidie4_ult,s1）保留不动。
数据源：build_voice_assets.py 的 TTS 表 + build_voice_multi.py 的 V/LINES/KINDS。"""
import os, sys, ast, subprocess, tempfile
import imageio_ffmpeg
TMPDIR = tempfile.gettempdir()  # 临时文件放系统 temp，避免 voice 目录累计删除触发安全阈值

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'mobile-app', 'www', 'voice')
FF = imageio_ffmpeg.get_ffmpeg_exe()
KEEP = {'drowned_king_idle.mp3', 'lidie2_s1.mp3', 'lidie2_s2.mp3', 'lidie4_ult.mp3', 'lidie4_s1.mp3'}

def assign(path, name):
    tree = ast.parse(open(path, encoding='utf-8').read())
    for node in tree.body:
        if isinstance(node, ast.Assign):
            for t in node.targets:
                if isinstance(t, ast.Name) and t.id == name:
                    return ast.literal_eval(node.value)
    return None

P1 = os.path.join(ROOT, 'tools', 'build_voice_assets.py')
P2 = os.path.join(ROOT, 'tools', 'build_voice_multi.py')
TTS = assign(P1, 'TTS') or []
V = assign(P2, 'V') or {}
LINES = assign(P2, 'LINES') or {}
KINDS = assign(P2, 'KINDS') or ['s1b', 's2b', 's3b', 'ultb', 'card', 'attack', 'move']

# 合并所有台词： (cid, kind) -> (text, rate, pitch)
all_lines = {}
for cid, kind, text, voice, rate, pitch in TTS:
    all_lines[(cid, kind)] = (text, rate, pitch)
for cid, texts in LINES.items():
    base = V.get(cid)
    rate, pitch = (base[1], base[2]) if base else ('+0%', '+0Hz')
    for kind, text in zip(KINDS, texts):
        all_lines[(cid, kind)] = (text, rate, pitch)

# 音色池
POOL_MALE = ['zh-CN-YunxiNeural', 'zh-CN-YunjianNeural', 'zh-CN-YunyangNeural', 'zh-CN-YunxiaNeural']
POOL_FEMALE = ['zh-CN-XiaoxiaoNeural', 'zh-CN-XiaoyiNeural',
               'zh-CN-liaoning-XiaobeiNeural', 'zh-CN-shaanxi-XiaoniNeural']
def is_female(v):
    return 'Xiao' in v or 'xiaobei' in v or 'xiaoni' in v

# 主音色：优先取 multi 的 V，否则取 TTS 表该角色第一条
main_voice = {}
for cid, (v, r, p) in V.items():
    main_voice[cid] = v
for cid, kind, text, voice, rate, pitch in TTS:
    main_voice.setdefault(cid, voice)

# 排序顺序：s1,s2,s3,ult 在前，其次 s1b/s2b/s3b/ultb/card/attack/move
ORDER = ['s1', 's2', 's3', 'ult', 's1b', 's2b', 's3b', 'ultb', 'card', 'attack', 'move', 'idle']
from collections import defaultdict
bycid = defaultdict(list)
for (cid, kind), (text, rate, pitch) in all_lines.items():
    bycid[cid].append((kind, text, rate, pitch))

def run(cmd, desc):
    p = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, encoding='utf-8', errors='ignore')
    if p.returncode != 0:
        print('FAIL', desc, p.stdout[-400:], flush=True)
        return False
    return True

def normalize(src, dst):
    cmd = [FF, '-y', '-loglevel', 'error', '-i', src,
           '-af', 'silenceremove=start_periods=1:start_duration=0.05:start_threshold=-50dB:stop_periods=-1:stop_duration=0.25:stop_threshold=-50dB',
           '-ac', '1', '-b:a', '96k', dst]
    return run(cmd, 'normalize ' + os.path.basename(dst))

new = 0
for cid, items in bycid.items():
    items.sort(key=lambda x: ORDER.index(x[0]) if x[0] in ORDER else 99)
    main = main_voice.get(cid, POOL_MALE[0])
    pool = POOL_FEMALE if is_female(main) else POOL_MALE
    pool = [main] + [x for x in pool if x != main]
    for i, (kind, text, rate, pitch) in enumerate(items):
        dstf = cid + '_' + kind + '.mp3'
        if dstf in KEEP:
            continue
        dst = os.path.join(OUT, dstf)
        if os.path.exists(dst) and os.path.getsize(dst) > 1000:
            continue
        voice = pool[i % len(pool)]
        tmp = os.path.join(TMPDIR, 'wbvoice_' + dstf.replace('.mp3', '') + '.raw.mp3')
        cmd = [sys.executable, '-m', 'edge_tts', '--voice', voice, '--rate=' + rate, '--pitch=' + pitch,
               '--text', text, '--write-media', tmp]
        if run(cmd, 'tts ' + dstf) and normalize(tmp, dst):
            new += 1
            print('OK', dstf, voice, text, flush=True)
        try:
            if os.path.exists(tmp): os.remove(tmp)
        except OSError:
            pass

files = [f for f in os.listdir(OUT) if f.endswith('.mp3')]
print('NEW', new, 'TOTAL', len(files), flush=True)
