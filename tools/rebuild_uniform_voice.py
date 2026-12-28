# -*- coding: utf-8 -*-
"""v33.64 统一角色音色重建：
- 同一个角色的全部台词使用同一个主音色 + 同一组 rate/pitch（听起来是同一个人）。
- 不同角色使用各自不同的音色参数组合（V 表已保证 (voice, rate, pitch) 唯一）。
- 用户视频原声（蝶二/蝶四/溺尸王 idle）不参与，原样保留。
- 强制覆盖所有 AI 合成语音，替换掉 v33.60 的「同角色多音色轮换」版本。
用法: python tools/rebuild_uniform_voice.py
"""
import os, sys, ast, subprocess, tempfile
import imageio_ffmpeg

TMPDIR = tempfile.gettempdir()
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'mobile-app', 'www', 'voice')
FF = imageio_ffmpeg.get_ffmpeg_exe()

# 用户视频原声：绝不重建
KEEP = {
    'drowned_king_idle.mp3',
    'lidie2_s1.mp3', 'lidie2_s1b.mp3', 'lidie2_s2.mp3', 'lidie2_s2b.mp3',
    'lidie2_s3.mp3', 'lidie2_ult.mp3',
    'lidie4_s1.mp3', 'lidie4_s1b.mp3', 'lidie4_s2.mp3',
    'lidie4_s3.mp3', 'lidie4_ult.mp3', 'lidie4_kill.mp3',
}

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

# (cid, kind) -> 文本。s1/s2/s3/ult 用 TTS 原句，其余用 LINES 原句。
texts = {}
for cid, kind, text, voice, rate, pitch in TTS:
    texts[(cid, kind)] = text
for cid, lines in LINES.items():
    for kind, text in zip(KINDS, lines):
        texts[(cid, kind)] = text

# 每个角色唯一音色参数：优先 V，否则取 TTS 表该角色首条。
# v33.64 不再按句轮换；rate/pitch 也统一取 V 表，保证同角色听感一致。
voice_cfg = {}
for cid, (voice, rate, pitch) in V.items():
    voice_cfg[cid] = (voice, rate, pitch)
for cid, kind, text, voice, rate, pitch in TTS:
    voice_cfg.setdefault(cid, (voice, rate, pitch))

ORDER = ['s1', 's2', 's3', 'ult', 's1b', 's2b', 's3b', 'ultb', 'card', 'attack', 'move', 'idle']
from collections import defaultdict
bycid = defaultdict(list)
for (cid, kind), text in texts.items():
    if cid in KEEP or (cid + '_' + kind + '.mp3') in KEEP:
        continue
    bycid[cid].append((kind, text))

def run(cmd, desc):
    p = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                       text=True, encoding='utf-8', errors='ignore')
    if p.returncode != 0:
        print('FAIL', desc, p.stdout[-400:], flush=True)
        return False
    return True

def normalize(src, dst):
    cmd = [FF, '-y', '-loglevel', 'error', '-i', src,
           '-af', 'silenceremove=start_periods=1:start_duration=0.05:start_threshold=-50dB:'
                  'stop_periods=-1:stop_duration=0.25:stop_threshold=-50dB',
           '-ac', '1', '-b:a', '96k', dst]
    return run(cmd, 'normalize ' + os.path.basename(dst))

total = 0
ok = 0
for cid, items in sorted(bycid.items()):
    items.sort(key=lambda x: ORDER.index(x[0]) if x[0] in ORDER else 99)
    voice, rate, pitch = voice_cfg.get(cid, ('zh-CN-YunxiNeural', '+0%', '+0Hz'))
    for kind, text in items:
        dstf = cid + '_' + kind + '.mp3'
        dst = os.path.join(OUT, dstf)
        tmp = os.path.join(TMPDIR, 'wbuni_' + dstf.replace('.mp3', '') + '.raw.mp3')
        cmd = [sys.executable, '-m', 'edge_tts', '--voice', voice,
               '--rate=' + rate, '--pitch=' + pitch,
               '--text', text, '--write-media', tmp]
        total += 1
        good = run(cmd, 'tts ' + dstf) and normalize(tmp, dst)
        if good:
            ok += 1
            print('OK', dstf, voice, rate, pitch, flush=True)
        try:
            if os.path.exists(tmp):
                os.remove(tmp)
        except OSError:
            pass

files = [f for f in os.listdir(OUT) if f.endswith('.mp3')]
print('DONE', ok, '/', total, 'TOTAL', len(files), flush=True)
