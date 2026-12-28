# -*- coding: utf-8 -*-
"""v33.60 角色语音扩充：技能多句随机 + 卡牌/普攻/移动场景语音。
沿用 v33.58/59 音色配置；蝶二/蝶四/溺尸王 idle 保持视频原声不参与本脚本。
每条 (cid, kind, text, voice, rate, pitch)。"""
import os
import subprocess
import sys
import imageio_ffmpeg

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WWW = os.path.join(ROOT, 'mobile-app', 'www')
OUT = os.path.join(WWW, 'voice')
FF = imageio_ffmpeg.get_ffmpeg_exe()
os.makedirs(OUT, exist_ok=True)

# 音色配置（从 build_voice_assets.py 沿用：voice, rate, pitch）
V = {
 'steve':('zh-CN-YunxiNeural','+0%','-2Hz'),
 'golem_golden':('zh-CN-YunjianNeural','-12%','-12Hz'),
 'alex':('zh-CN-XiaoxiaoNeural','+0%','+0Hz'),
 'evoker':('zh-CN-YunyangNeural','-5%','+8Hz'),
 'piglin_priest':('zh-CN-YunjianNeural','-8%','-4Hz'),
 'blood_abyss':('zh-CN-YunjianNeural','-6%','-10Hz'),
 'a_camp':('zh-CN-YunxiNeural','+6%','-2Hz'),
 'wither':('zh-CN-YunjianNeural','-14%','-16Hz'),
 'entity303':('zh-CN-YunxiNeural','-10%','-18Hz'),
 'twilight_lich':('zh-CN-YunyangNeural','-10%','-6Hz'),
 'illusionist':('zh-CN-YunyangNeural','-4%','+10Hz'),
 'sha':('zh-CN-YunxiNeural','+8%','+2Hz'),
 'baizhou':('zh-CN-YunjianNeural','+4%','-4Hz'),
 'drowned_king':('zh-CN-YunjianNeural','-10%','-12Hz'),
 'ice_mage':('zh-CN-XiaoxiaoNeural','-8%','+4Hz'),
 'druid':('zh-CN-XiaoxiaoNeural','-6%','+2Hz'),
 'wanderer':('zh-CN-YunyangNeural','-6%','+0Hz'),
 'creeper':('zh-CN-YunxiNeural','-10%','+6Hz'),
 'zui_ye':('zh-CN-YunjianNeural','-6%','-6Hz'),
 'ender_dragon':('zh-CN-YunjianNeural','-16%','-18Hz'),
 'mr_colder':('zh-CN-YunxiNeural','-4%','-8Hz'),
 'villager_king':('zh-CN-YunyangNeural','-12%','-4Hz'),
 'puffer_joe':('zh-CN-XiaoyiNeural','+6%','+10Hz'),
 'mustard':('zh-CN-XiaoxiaoNeural','+4%','+8Hz'),
 'wither_storm_boss':('zh-CN-YunjianNeural','-16%','-20Hz'),
 'execution_dragon':('zh-CN-YunyangNeural','-12%','-10Hz'),
}

# 每角色 7 句：s1b / s2b / s3b / ultb / card / attack / move
LINES = {
 'steve': ['门板架稳，别想突破。','珍珠在手，瞬息之间。','矿车来了，让开！','这把剑，为胜利而挥！','方块之力，听我调遣。','正面硬刚，从不退缩。','跟上节奏，稳步推进。'],
 'golem_golden': ['金石不破，稳如泰山。','重拳落地，大地开裂。','这层护盾，为你而铸。','契约已成，守护到底！','以金为誓，绝不退让。','岩石之躯，无坚不摧。','步伐沉稳，寸土不让。'],
 'alex': ['弓已拉满，锁定目标。','箭矢如雨，铺天盖地。','近身一战，也绝不虚。','烟花绽放，胜负已定！','这一箭，改变战局。','瞄准，然后命中。','换位是门艺术。'],
 'evoker': ['尖牙破土，撕开防线。','恼鬼群起，铺天盖地。','图腾加身，力量暴涨。','唤魔之力，尽在此刻！','魔法，是最好的武器。','让法术替我开路。','退一步，寻找战机。'],
 'piglin_priest': ['金锭闪烁，祝福降临。','圣光加身，无惧黑暗。','瞬步之间，已到身后。','以金之名，荣耀加身！','金色的意志，护我前行。','挥杖，光芒四射。','踏着金光，向前推进。'],
 'blood_abyss': ['鲜血为引，力量沸腾。','血刃出鞘，寸草不生。','恶魔之眼，看穿一切。','血海翻涌，吞噬战场！','以血为祭，换取力量。','刀锋所向，血溅八方。','在血影中穿行。'],
 'a_camp': ['A营出击，所向披靡。','横扫一片，无人能挡。','标记目标，一击必杀。','为荣耀，全力一战！','营地战士，从不认输。','拳头，就是道理。','冲锋，永不止步。'],
 'wither': ['三头齐射，火力全开。','冲锋陷阵，势不可挡。','凋零之力，腐蚀万物。','风暴降临，万物凋零！','毁灭，是我的天性。','的头颅，同时瞄准。','在废墟上前行。'],
 'entity303': ['数据错误，正在修正。','速度，就是一切。','刀锋回旋，斩断程序。','格式化，开始执行。','异常，必须被清除。','代码空间，任我遨游。','闪烁，穿越障碍物。'],
 'twilight_lich': ['寒霜之杖，听我号令。','亡者军团，起来战斗。','瞬移之间，寒气逼人。','誓约之剑，裁决灵魂！','死亡，并非终点。','冰霜蔓延，冻结一切。','踏过霜雪，无声无息。'],
 'illusionist': ['分身出击，真假难辨。','幻箭穿心，无从防御。','灵魂反噬，加倍奉还。','幻境展开，你已入局。','眼见，未必为实。','在幻影中出手。','身影飘忽，难以捉摸。'],
 'sha': ['合金之刃，锋芒毕露。','回旋一踢，势大力沉。','刀舞成风，密不透风。','觉醒之力，突破极限！','连击，才是我的节奏。','一刀接一刀，毫不留情。','步伐轻盈，抢占先机。'],
 'baizhou': ['匕首翻飞，快如闪电。','鱼竿一甩，钩住你。','斩击连贯，一气呵成。','我的剑，从不失手！','白昼之下，无所遁形。','挥刃，斩断黑夜。','身影如风，来去自如。'],
 'drowned_king': ['三叉戟，沉睡的力量。','激流涌动，冲向敌阵。','深海形态，真正的我。','三叉狂欢，雷霆万钧！','大海，是我的领地。','长戟横扫，波浪翻涌。','随波逐流，寻找战机。'],
 'ice_mage': ['冰墙耸立，挡住去路。','冰块冲击，寒气四溢。','冰盾环绕，坚不可摧。','极寒降临，冻结战场！','寒冷，是最好的武器。','寒气随动作蔓延。','踏冰而行，如履平地。'],
 'druid': ['毒箭飞出，侵蚀敌人。','藤蔓生长，缠绕束缚。','精灵现身，并肩作战。','自然之力，听我号令！','万物有灵，皆为我用。','挥动法杖，唤醒生机。','与风同行，悄无声息。'],
 'wanderer': ['减速之箭，困住脚步。','斗篷展开，隐匿无形。','细雪飘落，寒意刺骨。','落霜之箭，贯穿一切！','风，会带我找到方向。','搭弓，引弦，释放。','游走战场，寻找角度。'],
 'creeper': ['分身出现，真假难辨。','潜行消失，无处可寻。','爆炸倒计时，快跑！','灵魂转换，重生归来。','嘶嘶声，是最后的警告。','悄悄靠近，然后……','匍匐前进，不被发现。'],
 'zui_ye': ['烈焰斩击，焚烧一切。','灰烬飘散，余火未熄。','幽火缠身，甩之不开。','崅炎铠甲，焚尽八荒！','醉意之中，剑意更浓。','拔剑，火焰随之而出。','醉步蹒跚，剑法却精准。'],
 'ender_dragon': ['末影吐息，腐蚀一切。','龙躯冲撞，无可阻挡。','振翅高飞，遮天蔽日。','咆哮吧，末日的风暴！','虚空，是我的领地。','利爪挥下，撕裂大地。','盘旋高空，俯视众生。'],
 'mr_colder': ['突刺向前，快如闪电。','剑盾在手，攻守兼备。','重锤落地，雷霆万钧。','赋能之刃，电光裁决！','冷，是我的扛起。','挥剑，寒光一闪。','移形换位，出其不意。'],
 'villager_king': ['王权之杖，裁决一切。','绿宝石雨，赐予恩泽。','王国传承，世代守护。','王国之力，回应召唤！','以国王之名，守护子民。','挥杖，颁发敕令。','巡视领地，寸步不离。'],
 'puffer_joe': ['弹跳起来，撞个正着。','毒浪翻涌，扩散开来。','毒刺竖起，碰我者伤。','巨大化，碾压一切！','别小看我，我很危险。','鼓起身体，向前一撞。','摇摆前进，毒刺随之晃动。'],
 'mustard': ['傀儡出拳，势大力沉。','重击落下，地动山摇。','钢铁之心，召回傀儡。','三傀儡合体，无人能挡！','听我号令，傀儡军团。','挥拳，傀儡跟随出击。','调整站位，指挥若定。'],
 'wither_storm_boss': ['风暴头颅，毁灭之光。','风暴之翼，遮天蔽日。','共生体，吞噬一切。','让世界，归于凋零！','毁灭，是唯一的归宿。','风暴之力，肆意蔓延。','在风暴中心，岿然不动。'],
 'execution_dragon': ['龙息喷涌，焚尽邪祟。','龙躯冲锋，无人可挡。','震荡波起，撕裂大地。','无名之地，审判开始！','执行者，从不犹豫。','利爪挥下，法则生效。','振翅之间，跨越战场。'],
}

KINDS = ['s1b','s2b','s3b','ultb','card','attack','move']

def run(cmd, desc):
    p = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, encoding='utf-8', errors='ignore')
    if p.returncode != 0:
        print('FAIL', desc, p.stdout[-500:]); return False
    return True

def normalize(src, dst):
    cmd = [FF, '-y', '-loglevel', 'error', '-i', src,
           '-af', 'silenceremove=start_periods=1:start_duration=0.05:start_threshold=-50dB:stop_periods=-1:stop_duration=0.25:stop_threshold=-50dB',
           '-ac', '1', '-b:a', '96k', dst]
    return run(cmd, 'normalize ' + os.path.basename(dst))

# v33.60 修订：同一角色多句台词用不同音色（音色池按性别轮换），避免一人一色听感单调。
POOL_MALE = ['zh-CN-YunxiNeural', 'zh-CN-YunjianNeural', 'zh-CN-YunyangNeural', 'zh-CN-YunxiaNeural']
POOL_FEMALE = ['zh-CN-XiaoxiaoNeural', 'zh-CN-XiaoyiNeural',
               'zh-CN-liaoning-XiaobeiNeural', 'zh-CN-shaanxi-XiaoniNeural']

def is_female(voice):
    return 'Xiao' in voice or 'xiaobei' in voice or 'xiaoni' in voice

total = 0
for cid, texts in LINES.items():
    main_voice, rate, pitch = V[cid]
    pool = POOL_FEMALE if is_female(main_voice) else POOL_MALE
    # 主音色置于首位保持角色基调，其余音色随后轮换
    pool = [main_voice] + [x for x in pool if x != main_voice]
    for i, (kind, text) in enumerate(zip(KINDS, texts)):
        voice = pool[i % len(pool)]  # 每句不同音色
        dst = os.path.join(OUT, cid + '_' + kind + '.mp3')
        if os.path.exists(dst) and os.path.getsize(dst) > 1000:
            continue
        tmp = dst + '.raw.mp3'
        cmd = [sys.executable, '-m', 'edge_tts', '--voice', voice, '--rate=' + rate, '--pitch=' + pitch,
               '--text', text, '--write-media', tmp]
        if run(cmd, 'tts ' + cid + '_' + kind + ' [' + voice.split('-')[-1] + ']') and normalize(tmp, dst):
            total += 1
            print('OK', os.path.basename(dst), text, voice)
        if os.path.exists(tmp): os.remove(tmp)

print('NEW', total, 'TOTAL', len([f for f in os.listdir(OUT) if f.endswith('.mp3')]))
