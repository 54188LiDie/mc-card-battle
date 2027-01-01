# -*- coding: utf-8 -*-
"""v1.0.6 GitHub Release 发布脚本（幂等）：
  1) 读取 git credential 中的 GitHub token
  2) 创建或复用 v1.0.6 Release
  3) 上传 player / author 双 APK（ASCII 文件名，避免中文被清洗重名）
  4) 更新 Release 正文并校验 releases/latest
"""
import json
import os
import subprocess

REPO = '54188LiDie/mc-card-battle'
TAG = 'v1.0.6'
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ASSETS = [
    ('S7-v1.0.6-player.apk', os.path.join(ROOT, 'outputs', 'v1.0.6', '破晓之战S7执行者-v1.0.6-玩家版.apk')),
    ('S7-v1.0.6-author.apk', os.path.join(ROOT, 'outputs', 'v1.0.6', '破晓之战S7执行者-v1.0.6-作者工具版.apk')),
]
BODY = """## 破晓之战 S7 执行者 v1.0.6

### 界面改版：状态图标化 + 简化战斗信息栏
- **删除两处遮挡/冗余 UI**：顶部左侧自机状态卡（`#self-slot`）与左侧带文字的状态面板（`#players-bar`），把棋盘两侧空间还给战场。
- **角色状态移入左侧名册，全部改为手绘图标（无文字）**：73 枚 24×24 纯笔画手绘涂鸦图标（双层复描质感），覆盖负面 31 种 / 增益 42 种状态；红橙色代表负面、绿色代表增益，图标右下角小数字表示层数、剩余回合或护盾值。图标按签名增量更新，不增加每帧 DOM 开销。
- **主界面新增「状态图标图鉴」直达入口**，并更新「游戏规则」玩法简介（新增「局内界面速览」与「状态图标图鉴」章节，逐一说明每种图标代表的效果）。左侧名册仅在对局界面显示，不再遮挡主菜单/规则页。

### 同时包含（v1.0.2 ~ v1.0.5 全部内容）
- **v1.0.5**：修复增量热更新「下载成功但从不生效」（Capacitor Bridge 时机 + 入口 `/` 映射 + 过期补丁清理，NATIVE_REV 3）。
- **v1.0.4 局内卡顿 / 延迟优化**：渲染链帧级缓存 + 值变才写 DOM，去掉 3 处 `backdrop-filter`；AI 续接延迟压缩。实测单次 `renderBoard` 4.47ms → 0.72~1.3ms（约 -77%）。
- **v1.0.3**：左侧血条状态栏、队友共享视野、新角色薇薇安、猪灵祭司加强。
- **v1.0.2**：新年限定活动、血眼 Herobrine / 掠夺者之王、MISS 结算误耗普攻修复。

### 安装包与热更新
- `S7-v1.0.6-player.apk`：玩家版，启动检测到新版本强制更新
- `S7-v1.0.6-author.apk`：作者工具版，不启动强制更新，含作者工具
- 热更清单 version 1.0.6 / native 3；已装 v1.0.5 的玩家版可增量下载 6 个变更文件（约 1.6MB），旧原生包（rev ≤ 2）自动改走整包更新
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
    # Python urllib 在本机代理下会命中过期根证书，统一走 curl（与 release_v1_0_1.py 一致）
    url = API + path if path.startswith('/') else path
    cmd = ['curl', '-sS', '--max-time', '600', '-X', method,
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
            time.sleep(3)
    raise last


def main():
    rel = api('GET', '/releases/tags/' + TAG)
    if rel is None or rel.get('message') == 'Not Found':
        rel = api('POST', '/releases', {'tag_name': TAG, 'name': '破晓之战S7执行者 v1.0.5', 'body': BODY, 'draft': False, 'prerelease': False})
        print('created release', rel.get('id'), rel.get('tag_name'), rel.get('message', ''), flush=True)
        if 'id' not in rel:
            raise SystemExit('创建 Release 失败: ' + str(rel)[:400])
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
    rel = api('PATCH', '/releases/' + str(rid), {'body': BODY, 'name': '破晓之战S7执行者 v1.0.5'})
    latest = api('GET', '/releases/latest')
    print('latest:', latest.get('tag_name'), [a['name'] for a in latest.get('assets', [])], flush=True)
    assert latest.get('tag_name') == TAG, 'latest 不是 ' + TAG


if __name__ == '__main__':
    main()
