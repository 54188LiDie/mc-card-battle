# -*- coding: utf-8 -*-
"""破晓之战S7执行者 宣传片合成（30s / 横屏4:3 1024x768 / 配乐 / 中文注释）
素材：_promo_shots 现场实机截图 + mobile-app/www/videos 大招动画 + music 配乐
"""
import os, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FF = r'C:/Users/admin/.workbuddy/binaries/python/versions/3.13.12/Lib/site-packages/imageio_ffmpeg/binaries/ffmpeg-win-x86_64-v9.0.2.exe'
SHOTS = os.path.join(ROOT, '_promo_shots')
VIDEOS = os.path.join(ROOT, 'mobile-app', 'www', 'videos')
MUSIC = os.path.join(ROOT, 'mobile-app', 'www', 'music')
OUT = os.path.join(ROOT, 'outputs', 'promo_v1')
os.makedirs(OUT, exist_ok=True)

FONT = r'C\:/Windows/Fonts/msyhbd.ttc'
W, H = 1024, 768

def p(*a):
    return os.path.join(*a)

def run(cmd):
    r = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    if r.returncode != 0:
        print('FFMPEG ERROR:')
        print(r.stderr.decode('utf-8', 'ignore')[-1500:])
        sys.exit(1)
    return r

def text_filter(lines):
    """lines: list of (text, size, color, y, box)"""
    fs = []
    for text, size, color, y, box in lines:
        f = "drawtext=fontfile='%s':text='%s':fontsize=%d:fontcolor=%s:x=(w-text_w)/2:y=%s" % (FONT, text, size, color, y)
        if box:
            f += ':box=1:boxcolor=black@0.55:boxborderw=14'
        fs.append(f)
    return ','.join(fs)

def img_clip(name, dur, texts, zoom=True):
    """图片片段：Ken Burns 缓慢缩放 + 文字"""
    src = p(SHOTS, name)
    vf = []
    if zoom:
        vf.append('scale=%d:%d:force_original_aspect_ratio=increase,crop=%d:%d,zoompan=z=min(zoom+0.0006\\,1.10):d=1:s=%dx%d:fps=30' % (W, H, W, H, W, H))
    else:
        vf.append('scale=%d:%d:force_original_aspect_ratio=increase,crop=%d:%d' % (W, H, W, H))
    if texts:
        vf.append(text_filter(texts))
    out = p(OUT, name.replace('.png', '.mp4'))
    cmd = [FF, '-hide_banner', '-loglevel', 'error', '-loop', '1', '-framerate', '30', '-t', str(dur), '-i', src,
           '-vf', ','.join(vf), '-r', '30', '-c:v', 'libx264', '-preset', 'medium', '-crf', '20',
           '-pix_fmt', 'yuv420p', '-an', '-y', out]
    run(cmd)
    return out

def video_clip(name, dur, texts, start=0):
    """视频片段：模糊背景填充到 4:3 + 文字"""
    src = p(VIDEOS, name)
    # 模糊背景铺满 + 原视频等比居中叠加
    vfstr = ('[0:v]scale=%d:%d:force_original_aspect_ratio=increase,crop=%d:%d,split[bg][fg];'
             '[bg]gblur=sigma=18,eq=brightness=-0.12[bgb];'
             '[bgb][fg]overlay=(W-w)/2:(H-h)/2[base]' % (W, H, W, H))
    if texts:
        vfstr += ';' + '[base]' + text_filter(texts) + '[out]'
        maplabel = '[out]'
    else:
        maplabel = '[base]'
    out = p(OUT, name.replace('.mp4', '_clip.mp4'))
    cmd = [FF, '-hide_banner', '-loglevel', 'error', '-ss', str(start), '-t', str(dur), '-i', src,
           '-filter_complex', vfstr, '-map', maplabel,
           '-r', '30', '-c:v', 'libx264', '-preset', 'medium', '-crf', '20',
           '-pix_fmt', 'yuv420p', '-an', '-y', out]
    run(cmd)
    return out

TITLE = [('破晓之战 S7 · 执行者', 64, 'white', 'h-160', True), ('群星璀璨 · 策略对战手游', 34, '#ffd76a', 'h-84', True)]
clips = []

# 1. 主菜单 0-4s
clips.append(img_clip('01_mainmenu.png', 4.0, TITLE))
# 2. 模式选择 4-7s
clips.append(img_clip('02_mode.png', 3.0, [('PVP / PVE 双模式', 56, 'white', 'h-150', True),
                                          ('实时对战 · 剧情远征', 32, '#8ad8ff', 'h-80', True)]))
# 3. PVE主页 7-11s
clips.append(img_clip('03_pve_home.png', 4.0, [('星门远征 · 三幕剧情', 52, 'white', 'h-150', True),
                                               ('探索群星 · 揭开真相', 30, '#ffd76a', 'h-82', True)]))
# 4. 水墨空明斩大招 11-15s
clips.append(video_clip('lidie1_ink_flame_ult.mp4', 4.0, [('神话皮肤 · 水墨破阵', 56, 'white', 'h-150', True),
                                                         ('烈炎形态 · 烈焰空明斩', 30, '#ff9a5a', 'h-82', True)]))
# 5. 战斗棋盘 15-19s
clips.append(img_clip('09_battle.png', 4.0, [('策略布阵 · 回合博弈', 54, 'white', 'h-150', True),
                                             ('位置 · 技能 · 卡组', 30, '#8ad8ff', 'h-82', True)]))
# 6. 五雷杀大招 19-22s
clips.append(video_clip('lidie1_ink_thunder_ult.mp4', 3.0, [('紫电形态 · 五雷杀', 56, 'white', 'h-150', True),
                                                           ('雷鸣万钧 · 一击制敌', 30, '#b98cff', 'h-82', True)], start=1.5))
# 7. 抽卡高光 22-25s
clips.append(img_clip('05_pull_cine.png', 3.0, [('十连召唤 · 群星璀璨', 54, 'white', 'h-150', True),
                                               ('传说角色 · 强力装备', 30, '#ffd76a', 'h-82', True)]))
# 8. 紫电大招 25-28s
clips.append(video_clip('lidie1_thunder_ult.mp4', 2.8, [('觉醒形态 · 极致特效', 54, 'white', 'h-150', True),
                                                       ('李蝶一号 · 紫电觉醒', 30, '#b98cff', 'h-82', True)], start=0))
# 9. 战斗行动 28-30.5s
clips.append(img_clip('10_battle_action.png', 2.5, [('破晓之战 · 现在开战', 58, 'white', 'h-150', True),
                                                    ('S7 执行者 · 群星璀璨', 30, '#ffd76a', 'h-82', True)]))

# 拼接
concat = p(OUT, 'concat.txt')
with open(concat, 'w', encoding='utf-8') as f:
    for c in clips:
        f.write("file '%s'\n" % c.replace('\\', '/'))

merged = p(OUT, '_merged.mp4')
run([FF, '-hide_banner', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', concat,
     '-c', 'copy', '-y', merged])

# 配乐：bgm_dawn_forward 截取 30s + 淡入淡出
bgm = p(MUSIC, 'bgm_dawn_forward.mp3')
final = p(OUT, '破晓之战S7执行者-宣传片-v1.mp4')
run([FF, '-hide_banner', '-loglevel', 'error', '-i', merged, '-i', bgm,
     '-filter_complex', '[1:a]atrim=0:31,asetpts=PTS-STARTPTS,afade=t=in:st=0:d=1.5,afade=t=out:st=27:d=3[a]',
     '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-shortest',
     '-y', final])
print('FINAL:', final)
print('size:', os.path.getsize(final))
