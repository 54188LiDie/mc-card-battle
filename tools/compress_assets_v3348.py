# -*- coding: utf-8 -*-
"""
v33.48 资源轻量化：压视频(长边720p/码率上限1.8M) + BGM(96kbps)。
- 先备份原文件到 tools/_assets_original_v3348/（可一键还原）
- 保持文件名/时长/编码格式(h264+aac / mp3)不变，前端无需改动
- 不动图片（tv_yi.jpg 等有 hash 校验）、不动 sounds/ 音效
用法：python tools/compress_assets_v3348.py
"""
import os, sys, shutil, subprocess
import imageio_ffmpeg

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FF = imageio_ffmpeg.get_ffmpeg_exe()
WWW = os.path.join(ROOT, 'mobile-app', 'www')
VIDEO_DIR = os.path.join(WWW, 'videos')
MUSIC_DIR = os.path.join(WWW, 'music')
BACKUP = os.path.join(ROOT, 'tools', '_assets_original_v3348')


def size_mb(p):
    return os.path.getsize(p) / 1024 / 1024


def backup(rel, src):
    dst = os.path.join(BACKUP, rel)
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    if not os.path.exists(dst):
        shutil.copy2(src, dst)
        return True
    return False


def run(args):
    p = subprocess.run(args, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    if p.returncode != 0:
        raise RuntimeError(p.stderr.decode('utf-8', 'ignore')[-500:])
    return p


def compress_video(src, dst):
    # 宽缩到 1280(横屏)或按比例，H.264 CRF26，码率上限 2M，音频 copy 保真，faststart
    # 注意：不要用 force_original_aspect_ratio=decrease，部分源文件会报 -22 编码失败
    args = [FF, '-y', '-i', src,
            '-vf', 'scale=1280:-2',
            '-c:v', 'libx264', '-preset', 'fast', '-crf', '26',
            '-maxrate', '2000k', '-bufsize', '4000k',
            '-pix_fmt', 'yuv420p', '-movflags', '+faststart',
            '-c:a', 'copy', '-map_metadata', '-1', dst]
    run(args)


def compress_music(src, dst):
    # BGM 统一 96kbps，保留 44.1kHz 立体声
    run([FF, '-y', '-i', src, '-codec:a', 'libmp3lame', '-b:a', '96k',
         '-ar', '44100', '-map_metadata', '-1', dst])


def main():
    os.makedirs(BACKUP, exist_ok=True)
    total_before = total_after = 0
    jobs = []

    print('=== 压缩视频 ===')
    for name in sorted(os.listdir(VIDEO_DIR)):
        if not name.lower().endswith('.mp4'):
            continue
        src = os.path.join(VIDEO_DIR, name)
        backup(os.path.join('videos', name), src)
        tmp = src + '.tmp.mp4'
        before = size_mb(src)
        try:
            compress_video(src, tmp)
            after = size_mb(tmp)
            if after >= before:
                print('  %-24s %.2f MB -> %.2f MB (跳过,无收益)' % (name, before, after))
                os.remove(tmp)
                continue
            os.replace(tmp, src)
            print('  %-24s %.2f MB -> %.2f MB (-%.0f%%)' % (name, before, after, (1 - after / before) * 100))
            total_before += before; total_after += after
        except Exception as e:
            print('  %-24s 失败: %s' % (name, e))
            if os.path.exists(tmp):
                os.remove(tmp)

    print('=== 压缩 BGM ===')
    for name in sorted(os.listdir(MUSIC_DIR)):
        if not name.lower().endswith('.mp3'):
            continue
        src = os.path.join(MUSIC_DIR, name)
        backup(os.path.join('music', name), src)
        tmp = src + '.tmp.mp3'
        before = size_mb(src)
        try:
            compress_music(src, tmp)
            after = size_mb(tmp)
            if after >= before:
                print('  %-24s %.2f MB -> %.2f MB (跳过,无收益)' % (name, before, after))
                os.remove(tmp)
                continue
            os.replace(tmp, src)
            print('  %-24s %.2f MB -> %.2f MB (-%.0f%%)' % (name, before, after, (1 - after / before) * 100))
            total_before += before; total_after += after
        except Exception as e:
            print('  %-24s 失败: %s' % (name, e))
            if os.path.exists(tmp):
                os.remove(tmp)

    print()
    print('压缩前: %.2f MB' % total_before)
    print('压缩后: %.2f MB' % total_after)
    print('节省:   %.2f MB (-%.0f%%)' % (total_before - total_after, (1 - total_after / total_before) * 100 if total_before else 0))
    print('原文件备份在: %s' % BACKUP)
    print('如需还原: python tools/restore_assets_v3348.py')


if __name__ == '__main__':
    main()
