# -*- coding: utf-8 -*-
"""
v1.0 双 APK 构建脚本：
  1) 同步权威源码 mobile-app/www 到五端
  2) 生成 Android 两个 flavor 的资产覆盖：
     - player：从 points.js 物理剔除作者兑换码生成工具（不残留生成 UI / 生成函数），并设置 build-mode=player
     - author：保留完整作者兑换码生成工具，并设置 build-mode=author
  3) 以 assemblePlayerDebug / assembleAuthorDebug 分别构建
  4) 复制产物到 outputs/v1.0/（及 D:\破晓之战S7执行者\outputs\v1.0\ 若存在）
"""
import io
import os
import re
import shutil
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ANDROID = os.path.join(ROOT, 'mobile-app', 'android')
APP = os.path.join(ANDROID, 'app')
WWW = os.path.join(ROOT, 'mobile-app', 'www')
JAVA_HOME = os.path.join(ROOT, 'tools', 'jdk17', 'jdk-17.0.2')
OUT = os.path.join(ROOT, 'outputs', 'v1.0.4')


def run(cmd, cwd=None, env=None):
    print('RUN:', ' '.join(cmd), flush=True)
    r = subprocess.run(cmd, cwd=cwd or ROOT, env=env)
    if r.returncode != 0:
        raise RuntimeError('命令失败 (exit %d): %s' % (r.returncode, ' '.join(cmd)))


def read(rel):
    with io.open(os.path.join(WWW, rel), encoding='utf-8') as f:
        return f.read()


def write_overlay(flavor, rel, text):
    dst = os.path.join(APP, 'src', flavor, 'assets', 'public', rel)
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    with io.open(dst, 'w', encoding='utf-8', newline='\n') as f:
        f.write(text)
    return dst


def strip_author_generator(src):
    """物理移除玩家安装包内的作者兑换码生成工具（保留核销所需的 authorMacOf）。"""
    s = src
    old_fn = """  function authorCode(orderId, points) {
    if (!authorUnlocked) return { ok: false, error: '请先验证作者权限' };
    var id = String(orderId || '').trim().toUpperCase().replace(/\\s+/g, '');
    var n = parseInt(points, 10);
    if (!/^PZ[A-Z0-9]+$/.test(id)) return { ok: false, error: '订单号格式不正确（应形如 PZ...）' };
    if (!n || n <= 0 || n > 1000000) return { ok: false, error: '点券数需为 1 - 1000000 的整数' };
    // v33.92：作者签发的码用 AUTHOR 摘要，玩家端无需本地订单即可核销
    var code = 'PD-' + id + '-' + n + '-' + authorMacOf(id, n);
    return { ok: true, id: id, points: n, code: code, author: true };
  }"""
    assert old_fn in s, 'authorCode 函数未匹配'
    s = s.replace(old_fn, "  function authorCode() { return { ok: false, error: '玩家安装包不含作者工具' }; }")

    tab = """        (HAS_AUTHOR_TOOL ? '<button class="pts-tab' + (tab === 'author' ? ' on' : '') + '" onclick="PointsUI.setTab(\\'author\\')">作者工具</button>' : '') +"""
    assert tab in s, '作者工具 tab 未匹配'
    s = s.replace(tab, "        '' +")

    start = s.index('    function renderAuthor(d) {')
    end = s.index('    function doAdult() {', start)
    s = s[:start] + "    function renderAuthor(d) { return ''; }\n\n" + s[end:]

    start = s.index('    function doGenerateAuthorCode() {')
    end = s.index('    function selectPkg(id) {', start)
    s = s[:start] + """    function doGenerateAuthorCode() { setMsg('玩家安装包不含作者工具'); }
    function fillAuthorOrder() {}
""" + s[end:]

    assert '生成兑换码' not in s, '玩家版仍残留生成兑换码字样'
    assert 'doGenerateAuthorCode()">生成' not in s
    return s


def add_build_meta(html, mode):
    tag = '<meta name="build-mode" content="%s">' % mode
    if '<head>' in html:
        return html.replace('<head>', '<head>\n  ' + tag, 1)
    return html.replace('<html', '<html data-build-mode="%s"' % mode, 1)


def main():
    run(['node', os.path.join('tools', 'sync_v1_0.js')])

    html = read('index.html')
    points = read('js/points.js')
    player_points = strip_author_generator(points)

    write_overlay('player', 'index.html', add_build_meta(html, 'player'))
    write_overlay('player', 'js/points.js', player_points)
    write_overlay('author', 'index.html', add_build_meta(html, 'author'))
    write_overlay('author', 'js/points.js', points)

    env = os.environ.copy()
    env['JAVA_HOME'] = JAVA_HOME
    env['PATH'] = os.path.join(JAVA_HOME, 'bin') + os.pathsep + env.get('PATH', '')
    gradle = os.path.join(ANDROID, 'gradlew.bat' if os.name == 'nt' else 'gradlew')
    run([gradle, 'assemblePlayerDebug', 'assembleAuthorDebug', '--no-daemon'], cwd=ANDROID, env=env)

    sources = {
        'player': os.path.join(APP, 'build', 'outputs', 'apk', 'player', 'debug', 'app-player-debug.apk'),
        'author': os.path.join(APP, 'build', 'outputs', 'apk', 'author', 'debug', 'app-author-debug.apk')
    }
    names = {
        'player': '破晓之战S7执行者-v1.0.4-玩家版.apk',
        'author': '破晓之战S7执行者-v1.0.4-作者工具版.apk'
    }
    os.makedirs(OUT, exist_ok=True)
    targets = [OUT]
    alt = r'D:\破晓之战S7执行者\outputs\v1.0.4'
    if os.path.isdir(os.path.dirname(alt)):
        os.makedirs(alt, exist_ok=True)
        targets.append(alt)
    for flavor, src in sources.items():
        assert os.path.isfile(src), 'APK 未生成: ' + src
        for d in targets:
            dst = os.path.join(d, names[flavor])
            shutil.copy2(src, dst)
            print('交付：%s (%d 字节)' % (dst, os.path.getsize(dst)), flush=True)


if __name__ == '__main__':
    main()
