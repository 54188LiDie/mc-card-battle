# -*- coding: utf-8 -*-
"""v33.58 角色语音资源构建：视频原声截取 + edge-tts AI 合成。"""
import os
import subprocess
import sys

import imageio_ffmpeg

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WWW = os.path.join(ROOT, 'mobile-app', 'www')
OUT = os.path.join(WWW, 'voice')
VIDEO = r'C:\Users\admin\Documents\Tencent Files\3587549421\nt_qq\nt_data\Video\2026-12\Ori\749e95ae4c9b6b758590d74fc654f8b6.mp4'
FF = imageio_ffmpeg.get_ffmpeg_exe()

os.makedirs(OUT, exist_ok=True)

# 原视频语音：蝶二/蝶四直接用原声，溺尸王开场语音也用原声。
CLIPS = [
    ('drowned_king', 'idle', 0.05, 9.95),
    ('lidie2', 's1', 10.45, 12.25),
    ('lidie2', 's2', 13.45, 15.05),
    ('lidie4', 'ult', 16.10, 17.95),
    ('lidie4', 's1', 19.20, 21.10),
]

# AI 合成语音：贴合每个角色背景故事；TV/香蕉猫/sans/chara 不做。
# (角色ID, 技能位, 台词, 音色, 语速, 音调)
TTS = [
    ('steve', 's1', '门板举起，正面硬扛！', 'zh-CN-YunxiNeural', '+0%', '-2Hz'),
    ('steve', 'ult', '战神之刃——横扫战场！', 'zh-CN-YunxiNeural', '+8%', '-4Hz'),
    ('golem_golden', 's1', '金石之躯，替你挡下这一击。', 'zh-CN-YunjianNeural', '-12%', '-12Hz'),
    ('golem_golden', 'ult', '金契傀儡，守护到底！', 'zh-CN-YunjianNeural', '-8%', '-12Hz'),
    ('alex', 's1', '弓弦已张，绝不落空。', 'zh-CN-XiaoxiaoNeural', '+0%', '+0Hz'),
    ('alex', 'ult', '烟花升空，胜利属于我们！', 'zh-CN-XiaoxiaoNeural', '+8%', '+2Hz'),
    ('evoker', 's1', '尖牙，从地底苏醒。', 'zh-CN-YunyangNeural', '-5%', '+8Hz'),
    ('evoker', 'ult', '恼鬼们，碾碎他们！', 'zh-CN-YunyangNeural', '+6%', '+10Hz'),
    ('piglin_priest', 's1', '金锭在低语，这是祝福。', 'zh-CN-YunjianNeural', '-8%', '-4Hz'),
    ('piglin_priest', 'ult', '以猪灵之名，赐下庇护！', 'zh-CN-YunjianNeural', '-2%', '-2Hz'),
    ('blood_abyss', 's1', '鲜血流淌，力量苏醒。', 'zh-CN-YunjianNeural', '-6%', '-10Hz'),
    ('blood_abyss', 'ult', '血袭突刺，贯穿一切！', 'zh-CN-YunjianNeural', '+10%', '-10Hz'),
    ('a_camp', 's1', 'A营在此，绝不后退。', 'zh-CN-YunxiNeural', '+6%', '-2Hz'),
    ('a_camp', 'ult', '这一拳，为荣耀而战！', 'zh-CN-YunxiNeural', '+12%', '-2Hz'),
    ('wither', 's1', '三颗头颅，同一种意志。', 'zh-CN-YunjianNeural', '-14%', '-16Hz'),
    ('wither', 'ult', '凋灵风暴，吞噬战场！', 'zh-CN-YunjianNeural', '-6%', '-16Hz'),
    ('entity303', 's1', '错误……正在被修正。', 'zh-CN-YunxiNeural', '-10%', '-18Hz'),
    ('entity303', 'ult', '格式化，开始。', 'zh-CN-YunxiNeural', '-4%', '-20Hz'),
    ('twilight_lich', 's1', '寒霜，听从王座。', 'zh-CN-YunyangNeural', '-10%', '-6Hz'),
    ('twilight_lich', 'ult', '誓约之剑，审判灵魂！', 'zh-CN-YunyangNeural', '-2%', '-6Hz'),
    ('illusionist', 's1', '你看见的，未必是真的。', 'zh-CN-YunyangNeural', '-4%', '+10Hz'),
    ('illusionist', 'ult', '幻术展开，真假由我定义。', 'zh-CN-YunyangNeural', '+2%', '+12Hz'),
    ('sha', 's1', '三连击，只是序章。', 'zh-CN-YunxiNeural', '+8%', '+2Hz'),
    ('sha', 'ult', '时间，静止。', 'zh-CN-YunxiNeural', '-6%', '+2Hz'),
    ('baizhou', 's1', '白昼之刃，斩破黑夜。', 'zh-CN-YunjianNeural', '+4%', '-4Hz'),
    ('baizhou', 'ult', '我的剑，从不落空！', 'zh-CN-YunjianNeural', '+10%', '-4Hz'),
    ('drowned_king', 's1', '三叉戟，随我沉浮。', 'zh-CN-YunjianNeural', '-10%', '-12Hz'),
    ('drowned_king', 'ult', '三叉戟狂欢，电贯全场！', 'zh-CN-YunjianNeural', '-2%', '-14Hz'),
    ('ice_mage', 's1', '冰霜，封住你的脚步。', 'zh-CN-XiaoxiaoNeural', '-8%', '+4Hz'),
    ('ice_mage', 'ult', '冰冰冰，冻结整个战场！', 'zh-CN-XiaoxiaoNeural', '+4%', '+6Hz'),
    ('druid', 's1', '树木与风，皆是我的耳目。', 'zh-CN-XiaoxiaoNeural', '-6%', '+2Hz'),
    ('druid', 'ult', '万物有灵，听我号令！', 'zh-CN-XiaoxiaoNeural', '+4%', '+4Hz'),
    ('wanderer', 's1', '风会指引我的箭。', 'zh-CN-YunyangNeural', '-6%', '+0Hz'),
    ('wanderer', 'ult', '落霜已至，无处可逃。', 'zh-CN-YunyangNeural', '-2%', '+0Hz'),
    ('creeper', 's1', '嘘……别站在我旁边。', 'zh-CN-YunxiNeural', '-10%', '+6Hz'),
    ('creeper', 'ult', '魂移，下一秒见。', 'zh-CN-YunxiNeural', '+4%', '+8Hz'),
    ('zui_ye', 's1', '醉里挑灯，剑气如虹。', 'zh-CN-YunjianNeural', '-6%', '-6Hz'),
    ('zui_ye', 'ult', '崅炎铠甲，焚尽八荒！', 'zh-CN-YunjianNeural', '+8%', '-8Hz'),
    ('ender_dragon', 's1', '虚空，在我的翼下颤抖。', 'zh-CN-YunjianNeural', '-16%', '-18Hz'),
    ('ender_dragon', 'ult', '咆哮吧，末日的风暴！', 'zh-CN-YunjianNeural', '-8%', '-18Hz'),
    ('mr_colder', 's1', '冷，不足以冻结我的意志。', 'zh-CN-YunxiNeural', '-4%', '-8Hz'),
    ('mr_colder', 'ult', '赋能盾剑，电光裁决！', 'zh-CN-YunxiNeural', '+8%', '-8Hz'),
    ('villager_king', 's1', '嗯……王国由我守护。', 'zh-CN-YunyangNeural', '-12%', '-4Hz'),
    ('villager_king', 'ult', '王国，回应我的召唤！', 'zh-CN-YunyangNeural', '-2%', '-4Hz'),
    ('puffer_joe', 's1', '别碰我的刺，很疼的。', 'zh-CN-XiaoyiNeural', '+6%', '+10Hz'),
    ('puffer_joe', 'ult', '巨大化，毒刺反弹！', 'zh-CN-XiaoyiNeural', '+12%', '+12Hz'),
    ('mustard', 's1', '傀儡们，听我号令。', 'zh-CN-XiaoxiaoNeural', '+4%', '+8Hz'),
    ('mustard', 'ult', '火、武装、黑曜石，合体！', 'zh-CN-XiaoxiaoNeural', '+10%', '+10Hz'),
    ('wither_storm_boss', 's1', '风暴之中，只有毁灭。', 'zh-CN-YunjianNeural', '-16%', '-20Hz'),
    ('wither_storm_boss', 'ult', '让这世界，归于凋零。', 'zh-CN-YunjianNeural', '-10%', '-20Hz'),
    ('execution_dragon', 's1', '法则，由执行者书写。', 'zh-CN-YunyangNeural', '-12%', '-10Hz'),
    ('execution_dragon', 'ult', '无名之地，审判开始。', 'zh-CN-YunyangNeural', '-4%', '-12Hz'),
    # ===== v33.59 二技能/三技能台词（26 角色 x 2 = 52 条）=====
    ('steve', 's2', '末影珍珠，闪！', 'zh-CN-YunxiNeural', '+4%', '-2Hz'),
    ('steve', 's3', '矿车突进，撞穿敌阵！', 'zh-CN-YunxiNeural', '+8%', '-2Hz'),
    ('golem_golden', 's2', '震地一踏，山崩地裂。', 'zh-CN-YunjianNeural', '-10%', '-14Hz'),
    ('golem_golden', 's3', '护盾展开，护我同伴。', 'zh-CN-YunjianNeural', '-12%', '-12Hz'),
    ('alex', 's2', '箭雨，覆盖全场！', 'zh-CN-XiaoxiaoNeural', '+6%', '+0Hz'),
    ('alex', 's3', '盾击，近身制敌！', 'zh-CN-XiaoxiaoNeural', '+2%', '+2Hz'),
    ('evoker', 's2', '恼鬼，去撕碎他们！', 'zh-CN-YunyangNeural', '+4%', '+12Hz'),
    ('evoker', 's3', '力量，灌注吾身。', 'zh-CN-YunyangNeural', '-2%', '+8Hz'),
    ('piglin_priest', 's2', '圣光环绕，护我周全。', 'zh-CN-YunjianNeural', '-6%', '-4Hz'),
    ('piglin_priest', 's3', '金光瞬步，取你性命！', 'zh-CN-YunjianNeural', '+4%', '-2Hz'),
    ('blood_abyss', 's2', '血刃，割裂虚空。', 'zh-CN-YunjianNeural', '+2%', '-10Hz'),
    ('blood_abyss', 's3', '恶魔之眼，洞察你的虚弱。', 'zh-CN-YunjianNeural', '-4%', '-12Hz'),
    ('a_camp', 's2', '横扫千军！', 'zh-CN-YunxiNeural', '+10%', '-2Hz'),
    ('a_camp', 's3', '刀锋印记，锁定目标。', 'zh-CN-YunxiNeural', '+6%', '-2Hz'),
    ('wither', 's2', '冲撞，碾碎一切。', 'zh-CN-YunjianNeural', '-8%', '-16Hz'),
    ('wither', 's3', '凋零之力，侵蚀生机。', 'zh-CN-YunjianNeural', '-12%', '-18Hz'),
    ('entity303', 's2', '疾风瞬移，错误已定位。', 'zh-CN-YunxiNeural', '-6%', '-18Hz'),
    ('entity303', 's3', '回旋之刃，切割数据。', 'zh-CN-YunxiNeural', '-8%', '-20Hz'),
    ('twilight_lich', 's2', '亡者之杖，唤醒逝者。', 'zh-CN-YunyangNeural', '-8%', '-6Hz'),
    ('twilight_lich', 's3', '瞬移之间，寒霜随行。', 'zh-CN-YunyangNeural', '-4%', '-8Hz'),
    ('illusionist', 's2', '幻箭，真假难辨。', 'zh-CN-YunyangNeural', '+2%', '+12Hz'),
    ('illusionist', 's3', '灵魂反噬，伤敌于无形。', 'zh-CN-YunyangNeural', '-6%', '+10Hz'),
    ('sha', 's2', '回旋踢，连环制敌！', 'zh-CN-YunxiNeural', '+10%', '+2Hz'),
    ('sha', 's3', '刃舞，斩尽八方！', 'zh-CN-YunxiNeural', '+12%', '+4Hz'),
    ('baizhou', 's2', '鱼竿甩出，钩住你！', 'zh-CN-YunjianNeural', '+6%', '-4Hz'),
    ('baizhou', 's3', '斩击，一气呵成！', 'zh-CN-YunjianNeural', '+8%', '-4Hz'),
    ('drowned_king', 's2', '激流，冲向敌阵！', 'zh-CN-YunjianNeural', '-4%', '-12Hz'),
    ('drowned_king', 's3', '沉没吧，化作深海之魂。', 'zh-CN-YunjianNeural', '-14%', '-16Hz'),
    ('ice_mage', 's2', '冰块冲击，冻结前方！', 'zh-CN-XiaoxiaoNeural', '+2%', '+4Hz'),
    ('ice_mage', 's3', '冰盾升起，坚不可摧。', 'zh-CN-XiaoxiaoNeural', '-4%', '+6Hz'),
    ('druid', 's2', '生长吧，藤蔓！', 'zh-CN-XiaoxiaoNeural', '+2%', '+2Hz'),
    ('druid', 's3', '精灵们，助我一战！', 'zh-CN-XiaoxiaoNeural', '+6%', '+4Hz'),
    ('wanderer', 's2', '斗篷展开，隐匿身形。', 'zh-CN-YunyangNeural', '-4%', '+0Hz'),
    ('wanderer', 's3', '细雪纷飞，寒意入骨。', 'zh-CN-YunyangNeural', '-8%', '+2Hz'),
    ('creeper', 's2', '嘶……消失。', 'zh-CN-YunxiNeural', '-12%', '+8Hz'),
    ('creeper', 's3', '要……爆……炸……了！', 'zh-CN-YunxiNeural', '-6%', '+10Hz'),
    ('zui_ye', 's2', '灰烬焚身，痛不欲生。', 'zh-CN-YunjianNeural', '-2%', '-6Hz'),
    ('zui_ye', 's3', '余火幽魂，缠身不息。', 'zh-CN-YunjianNeural', '-8%', '-8Hz'),
    ('ender_dragon', 's2', '龙躯冲撞，山石俱碎。', 'zh-CN-YunjianNeural', '-12%', '-18Hz'),
    ('ender_dragon', 's3', '振翅，卷起末日风暴。', 'zh-CN-YunjianNeural', '-10%', '-20Hz'),
    ('mr_colder', 's2', '剑盾格挡，纹丝不动。', 'zh-CN-YunxiNeural', '-6%', '-8Hz'),
    ('mr_colder', 's3', '重击落下，雷霆万钧！', 'zh-CN-YunxiNeural', '+6%', '-8Hz'),
    ('villager_king', 's2', '绿宝石，洒下恩泽。', 'zh-CN-YunyangNeural', '-8%', '-4Hz'),
    ('villager_king', 's3', '传承之力，代代守护。', 'zh-CN-YunyangNeural', '-10%', '-6Hz'),
    ('puffer_joe', 's2', '毒浪，扩散！', 'zh-CN-XiaoyiNeural', '+10%', '+12Hz'),
    ('puffer_joe', 's3', '毒刺竖起，反弹一切！', 'zh-CN-XiaoyiNeural', '+14%', '+14Hz'),
    ('mustard', 's2', '傀儡重击，砸碎一切！', 'zh-CN-XiaoxiaoNeural', '+8%', '+8Hz'),
    ('mustard', 's3', '钢铁之心，傀儡归来！', 'zh-CN-XiaoxiaoNeural', '+6%', '+10Hz'),
    ('wither_storm_boss', 's2', '风暴之翼，遮天蔽日。', 'zh-CN-YunjianNeural', '-12%', '-20Hz'),
    ('wither_storm_boss', 's3', '共生体，吞噬他们！', 'zh-CN-YunjianNeural', '-14%', '-22Hz'),
    ('execution_dragon', 's2', '龙息冲锋，无人可挡。', 'zh-CN-YunyangNeural', '-8%', '-10Hz'),
    ('execution_dragon', 's3', '震荡波起，撕裂大地。', 'zh-CN-YunyangNeural', '-10%', '-14Hz'),
]


def run(cmd, desc):
    p = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, encoding='utf-8', errors='ignore')
    if p.returncode != 0:
        print('FAIL', desc, p.stdout[-800:])
        return False
    return True


def normalize(src, dst):
    # 统一为单声道 96k mp3，去掉首尾静音但保留语气
    cmd = [FF, '-y', '-loglevel', 'error', '-i', src,
           '-af', 'silenceremove=start_periods=1:start_duration=0.05:start_threshold=-50dB:stop_periods=-1:stop_duration=0.25:stop_threshold=-50dB',
           '-ac', '1', '-b:a', '96k', dst]
    return run(cmd, 'normalize ' + os.path.basename(dst))


print('== 视频原声截取 ==')
for cid, kind, start, end in CLIPS:
    dst = os.path.join(OUT, cid + '_' + kind + '.mp3')
    if os.path.exists(dst) and os.path.getsize(dst) > 1000:
        print('SKIP', os.path.basename(dst)); continue
    tmp = dst + '.raw.m4a'
    cmd = [FF, '-y', '-loglevel', 'error', '-ss', str(start), '-i', VIDEO, '-t', str(end - start),
           '-vn', '-ac', '1', '-b:a', '96k', tmp]
    if run(cmd, 'clip ' + cid + '_' + kind) and normalize(tmp, dst):
        print('OK', os.path.basename(dst), os.path.getsize(dst))
    if os.path.exists(tmp):
        os.remove(tmp)

print('== AI 语音合成 ==')
for cid, kind, text, voice, rate, pitch in TTS:
    dst = os.path.join(OUT, cid + '_' + kind + '.mp3')
    if os.path.exists(dst) and os.path.getsize(dst) > 1000:
        print('SKIP', os.path.basename(dst)); continue
    tmp = dst + '.raw.mp3'
    cmd = [sys.executable, '-m', 'edge_tts', '--voice', voice, '--rate=' + rate, '--pitch=' + pitch,
           '--text', text, '--write-media', tmp]
    if run(cmd, 'tts ' + cid + '_' + kind) and normalize(tmp, dst):
        print('OK', os.path.basename(dst), os.path.getsize(dst), text)
    if os.path.exists(tmp):
        os.remove(tmp)

files = [f for f in os.listdir(OUT) if f.endswith('.mp3')]
print('TOTAL', len(files), 'MP3', sum(os.path.getsize(os.path.join(OUT, f)) for f in files))
