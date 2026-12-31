# -*- coding: utf-8 -*-
"""v1.0.1 GitHub Release 发布脚本（幂等）：
  1) 读取 git credential 中的 GitHub token
  2) 创建或复用 v1.0.1 Release
  3) 上传 player / author 双 APK（ASCII 文件名，避免中文被清洗重名）
  4) 更新 Release 正文并校验 releases/latest
"""
import io
import json
import os
import subprocess
import sys
import urllib.request
import urllib.error

REPO = '54188LiDie/mc-card-battle'
TAG = 'v1.0.1'
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ASSETS = [
    ('S7-v1.0.1-player.apk', os.path.join(ROOT, 'outputs', 'v1.0', '破晓之战S7执行者-v1.0.1-玩家版.apk')),
    ('S7-v1.0.1-author.apk', os.path.join(ROOT, 'outputs', 'v1.0', '破晓之战S7执行者-v1.0.1-作者工具版.apk')),
]
BODY = """## 破晓之战 S7 执行者 v1.0.1

### 自动更新链路修复
- 版本号递增至 1.0.1，修复 v1.0.0 客户端因版本号未变化而始终判定「已是最新版本」、无法触发自动更新的问题
- 更新检查增加国内镜像回退（gh-proxy → ghfast → GitHub 直连），热更镜像优先使用实测可用源
- 热更清单 version 1.0.1 / native 2，已安装 v1.0.0 玩家版可自动增量更新，无需重新下载整包

### 本次同步包含的功能与修复
- PVE 星域共鸣自定义抽取数量（支持百抽 / 千抽与批量聚合结果）
- 死灵骑士亡灵之刃地图显示，一技能范围改为 3 格
- Him 不死军团改为 AI 控制的真实角色（303 / 恐惧魔王 / 死灵骑士 / NULL 零值 随机助战）
- UI 舒适化：统一圆角、间距、字号、按钮与弹层，横屏矮屏节奏收紧
- 技能方向 bug 修复：纵向特效角度、斜向剑气 AOE、喷嚏炮方向与方向格高亮统一

### 安装包
- `S7-v1.0.1-player.apk`：玩家版，启动检测到新版本强制更新，不含作者兑换码生成工具
- `S7-v1.0.1-author.apk`：作者工具版，不启动强制更新，含写兑换码的作者工具
- 两版均为账号登录模式，安装后可直接在游戏内增量更新到后续版本
"""


def get_token():
    p = subprocess.run(['git', 'credential', 'fill'], input='protocol=https\nhost=github.com\n\n',
                       capture_output=True, text=True, check=True)
    for line in p.stdout.splitlines():
        if line.startswith('password='):
            return line[len('password='):].strip()
    raise RuntimeError('未找到 GitHub token')


TOKEN = get_token()
API = 'https://api.github.com/repos/' + REPO


def api(method, path, payload=None, file_path=None, content_type=None, retry=3):
    # Python urllib 在本机代理下会命中过期根证书，统一走 curl（与 deploy_pages.py 一致）
    url = API + path if path.startswith('/') else path
    cmd = ['curl', '-sS', '--max-time', '180', '-X', method,
           '-H', 'Authorization: Bearer ' + TOKEN,
           '-H', 'Accept: application/vnd.github+json',
           '-H', 'User-Agent: Poxiaozhan-Release']
    data = None
    if payload is not None:
        cmd += ['-H', 'Content-Type: application/json', '--data-binary', '@-']
        data = json.dumps(payload, ensure_ascii=False).encode('utf-8')
    elif file_path is not None:
        cmd += ['-H', 'Content-Type: ' + (content_type or 'application/octet-stream'),
                '--data-binary', '@' + file_path]
    cmd.append(url)
    last = None
    for i in range(retry):
        p = subprocess.run(cmd, input=data, capture_output=True)
        try:
            return json.loads(p.stdout.decode('utf-8')) if p.stdout.strip() else {}
        except Exception:
            last = RuntimeError('curl %s %s -> %s' % (method, path, (p.stderr or p.stdout).decode('utf-8', 'replace')[:400]))
        if i < retry - 1:
            import time
            time.sleep(2)
    raise last


def main():
    rel = api('GET', '/releases/tags/' + TAG)
    if rel is None or rel.get('message') == 'Not Found':
        rel = api('POST', '/releases', {'tag_name': TAG, 'name': TAG, 'body': BODY, 'draft': False, 'prerelease': False})
        print('created release', rel['id'], rel['tag_name'], flush=True)
    else:
        print('reuse release', rel['id'], rel['tag_name'], flush=True)
    rid = rel['id']
    existing = {a['name']: a['id'] for a in rel.get('assets', [])}
    for name, fpath in ASSETS:
        assert os.path.isfile(fpath), 'APK 不存在: ' + fpath
        if name in existing:
            api('DELETE', '/releases/assets/%d' % existing[name])
            print('deleted old asset', name, flush=True)
        up_url = 'https://uploads.github.com/repos/%s/releases/%d/assets?name=%s' % (REPO, rid, name)
        a = api('POST', up_url, file_path=fpath, content_type='application/vnd.android.package-archive')
        assert 'id' in a, '资产上传失败: ' + str(a)[:300]
        print('uploaded', a['name'], a['size'], flush=True)
    rel = api('PATCH', '/releases/' + str(rid), {'body': BODY, 'name': TAG})
    latest = api('GET', '/releases/latest')
    print('latest:', latest['tag_name'], [a['name'] for a in latest.get('assets', [])], flush=True)
    assert latest['tag_name'] == TAG, 'latest 不是 ' + TAG


if __name__ == '__main__':
    main()
