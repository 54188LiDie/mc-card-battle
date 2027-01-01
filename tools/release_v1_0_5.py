# -*- coding: utf-8 -*-
"""v1.0.5 GitHub Release 发布脚本（幂等）：
  1) 读取 git credential 中的 GitHub token
  2) 创建或复用 v1.0.4 Release
  3) 上传 player / author 双 APK（ASCII 文件名，避免中文被清洗重名）
  4) 更新 Release 正文并校验 releases/latest
"""
import json
import os
import subprocess

REPO = '54188LiDie/mc-card-battle'
TAG = 'v1.0.5'
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ASSETS = [
    ('S7-v1.0.5-player.apk', os.path.join(ROOT, 'outputs', 'v1.0.5', '破晓之战S7执行者-v1.0.5-玩家版.apk')),
    ('S7-v1.0.5-author.apk', os.path.join(ROOT, 'outputs', 'v1.0.5', '破晓之战S7执行者-v1.0.5-作者工具版.apk')),
]
BODY = """## 破晓之战 S7 执行者 v1.0.5

### 修复：增量热更新下载成功但实际没生效（新角色/新内容看不到）
- **根因 1**：Android 原生层把「补丁资源拦截器」装在 `super.load()` 之前，但 Capacitor 的 Bridge 是在 `super.load()` 内部才创建的，此时 `getBridge()` 恒为 `null`，`setWebViewClient` 抛 NPE 被 catch 吞掉 → 拦截器从未装上。热更文件能下载、校验、写生效记录，但 WebView 每次仍从安装包内置资源加载，重启后还是老版本，界面却显示已更新，也不会再提示更新。
- **根因 2**：WebView 入口地址是 `https://localhost/`（路径 `/`），拦截器没有把它映射到 `index.html`，补丁版首页无法命中（即使拦截器装上也会漏掉首页）。
- **根因 3**：升级安装包后旧补丁目录不会被清理，过期补丁文件可能重新遮蔽新包内置资源。
- 修复：`MainActivity.load()` 改为先 `super.load()` 建好 Bridge 再换装带补丁拦截的 `BridgeWebViewClient`，并停掉默认首屏加载按同一入口地址重载一次；拦截器把 `/` 映射到 `index.html`；新增「补丁版本高于当前 APK 版本才生效」规则（`appliedActive`），升级 APK 后旧补丁自动失效并清理补丁目录。
- 原生修订号 `NATIVE_REV` 2 → 3（`UpdateBridge.java` / `desktop-app/hot-update.js` / `hotupdate/native.rev` 三处一致）。**已装 v1.0.0 ~ v1.0.4 的旧包这次会被判定为「涉及安装包本体」，自动改走完整安装包下载**（一次性，之后恢复增量热更）。

### 同时包含（v1.0.2 ~ v1.0.4 全部内容）
- **v1.0.4 局内卡顿 / 延迟优化**：渲染链全链路改为帧级缓存 + 值变才写 DOM，去掉 3 处 `backdrop-filter`；服务端 AI 续接延迟 900/700/600/500ms → 600/450/400/350ms。实测单次 `renderBoard` 4.47ms → 0.72~1.3ms（约 -77%）。
- **v1.0.3**：左侧血条状态栏、棋子血条居中、队友共享视野、新角色薇薇安、猪灵祭司加强。
- **v1.0.2**：新年限定活动（2026-12-31 ~ 2027-02-15）、血眼 Herobrine / 掠夺者之王、MISS 结算误耗普攻修复。

### 安装包
- `S7-v1.0.5-player.apk`：玩家版，启动检测到新版本强制更新，不含作者兑换码生成工具
- `S7-v1.0.5-author.apk`：作者工具版，不启动强制更新，含写兑换码的作者工具
- 本次 JS/CSS 资源未改动（仅 `index.html` 页脚与 `sw.js` 缓存版本），热更清单 version 1.0.5 / native 3 已随 main 推送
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
