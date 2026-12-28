# -*- coding: utf-8 -*-
"""
构建 GitHub / Render 云端联机部署包：
  1. 复制 mobile-app/www/ 全量前端（html/css/js/图片/音乐/音效/视频/manifest/sw）
     -> cloud/www/
  2. 生成 cloud/package.json（仅运行依赖 ws，去掉 electron/electron-builder 等大件）
  3. 生成 cloud/render.yaml（Render 免费层配置）
  4. 生成 cloud/.gitignore（忽略本地数据/依赖）
用法：python tools/build_cloud_bundle.py
"""
import os, shutil, io, json

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'mobile-app', 'www')
CLOUD = os.path.join(ROOT, 'cloud')
DST = os.path.join(CLOUD, 'www')

def log(*a): print('[cloud]', *a)

# 1. 全量复制前端
if os.path.isdir(DST):
    shutil.rmtree(DST)
shutil.copytree(SRC, DST)
file_count = sum(len(fs) for _, _, fs in os.walk(DST))
size = sum(os.path.getsize(os.path.join(dp, f)) for dp, _, fs in os.walk(DST) for f in fs)
log('前端复制完成:', file_count, '个文件,', round(size / 1024 / 1024, 1), 'MB')

# 2. 云端 package.json
cloud_pkg = {
    "name": "poxzs-cloud",
    "version": "34.33.0",
    "description": "破晓之战S7执行者 - 云端联机服务",
    "main": "server.js",
    "private": True,
    "scripts": {"start": "node server.js"},
    "engines": {"node": ">=18.0.0"},
    "dependencies": {"ws": "^8.16.0"}
}
with io.open(os.path.join(CLOUD, 'package.json'), 'w', encoding='utf-8', newline='\n') as f:
    json.dump(cloud_pkg, f, ensure_ascii=False, indent=2)
    f.write('\n')
log('package.json 已生成')

# 3. render.yaml
render_yaml = """services:
  - type: web
    name: poxzs-s7-executor
    runtime: node
    plan: free
    region: singapore
    buildCommand: npm install
    startCommand: node server.js
    healthCheckPath: /api/health
    envVars:
      - key: NODE_ENV
        value: production
"""
with io.open(os.path.join(CLOUD, 'render.yaml'), 'w', encoding='utf-8', newline='\n') as f:
    f.write(render_yaml)
log('render.yaml 已生成')

# 4. .gitignore
with io.open(os.path.join(CLOUD, '.gitignore'), 'w', encoding='utf-8', newline='\n') as f:
    f.write('node_modules/\ndata/\n*.log\n')
log('.gitignore 已生成')
log('全部完成，cloud/ 可作为独立 Render 服务目录部署')
