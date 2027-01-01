# -*- coding: utf-8 -*-
"""v1.0.4 GitHub Release 发布脚本（幂等）：
  1) 读取 git credential 中的 GitHub token
  2) 创建或复用 v1.0.4 Release
  3) 上传 player / author 双 APK（ASCII 文件名，避免中文被清洗重名）
  4) 更新 Release 正文并校验 releases/latest
"""
import json
import os
import subprocess

REPO = '54188LiDie/mc-card-battle'
TAG = 'v1.0.4'
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ASSETS = [
    ('S7-v1.0.4-player.apk', os.path.join(ROOT, 'outputs', 'v1.0.4', '破晓之战S7执行者-v1.0.4-玩家版.apk')),
    ('S7-v1.0.4-author.apk', os.path.join(ROOT, 'outputs', 'v1.0.4', '破晓之战S7执行者-v1.0.4-作者工具版.apk')),
]
BODY = """## 破晓之战 S7 执行者 v1.0.4

> 覆盖 v1.0.1 之后全部更新：**v1.0.4 局内卡顿/延迟优化** + v1.0.3 血条侧栏与队友共享视野 + v1.0.2 新年活动与双限定角色。

### v1.0.4 局内卡顿 / 操作延迟优化（本次重点）
- 渲染链重构：视野判定改为帧级缓存（观察点、逐格可见性、视线遮挡在一条渲染链内只算一次），棋盘、棋子、左侧状态栏、技能栏、回合信息、手牌全部改为「值变了才写 DOM」
- 去掉 3 处 `backdrop-filter`（左侧血条行、卡牌信息栏、手牌区），改为深色半透明底，减少手机端每帧重算模糊
- 服务端 AI 节奏压缩：AI 连续行动等待 900/700/600/500ms → 600/450/400/350ms（PVE 怪物按 ÷3 规则约 200/150/133/120ms），自动结束回合 750/1000/500ms → 500/700/350ms
- 实测（14 单位 8×8 棋盘，桌面 headless Chrome）：单次 `renderBoard` **4.47ms → 0.72~1.3ms（约 -77%）**；稳态下每帧 `querySelector` 122→0、`appendChild` 20→0、`removeAttribute` 64→0、强制同步布局读取 0

### v1.0.3 界面与视野
- 左侧新增**血条状态栏**：友方在前敌方在后、视野外敌人打码、死亡置灰、当前行动者金框、低血橙色脉冲、护盾灰段叠加
- 棋子血条 / 护盾条水平居中
- **队友共享视野**：同队存活角色的视野合并计算，PVE 队友不再各自摸黑
- 新角色**薇薇安**（含专属立绘），猪灵祭司加强
- 修复双 APK 中 player/author flavor 的版本号覆盖问题

### v1.0.2 内容（自 v1.0.1 起累积）
- 新年限定活动（2026-12-31 ~ 2027-02-15）：PVP / PVE 任务页签，奖励战令勋章、绿宝石、6 星限定饰品「新年夜」
- 限定角色：血眼 Herobrine、掠夺者之王
- 战场 UI：血条靠左、棋子名字与等级随棋子缩放完整显示
- 修复 MISS / 格挡 / 弹反结算误消耗普攻行动（技能被闪避后普攻按钮置灰）

### 安装包
- `S7-v1.0.4-player.apk`：玩家版，启动检测到新版本强制更新，不含作者兑换码生成工具
- `S7-v1.0.4-author.apk`：作者工具版，不启动强制更新，含写兑换码的作者工具
- 两版均为账号登录模式；已装 v1.0.0 ~ v1.0.3 的玩家版可在游戏内增量热更新，无需重下整包（热更清单 version 1.0.4 / native 2 已随 main 推送）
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
        rel = api('POST', '/releases', {'tag_name': TAG, 'name': '破晓之战S7执行者 v1.0.4', 'body': BODY, 'draft': False, 'prerelease': False})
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
    rel = api('PATCH', '/releases/' + str(rid), {'body': BODY, 'name': '破晓之战S7执行者 v1.0.4'})
    latest = api('GET', '/releases/latest')
    print('latest:', latest.get('tag_name'), [a['name'] for a in latest.get('assets', [])], flush=True)
    assert latest.get('tag_name') == TAG, 'latest 不是 ' + TAG


if __name__ == '__main__':
    main()
