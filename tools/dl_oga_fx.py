import urllib.request, os, zipfile

UA = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/154.0.0.0'}
BASE = r'C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/tools/fx_assets'
os.makedirs(BASE, exist_ok=True)

FILES = {
    'weapon_slash_everything.zip': 'https://opengameart.org/sites/default/files/Everything_0.zip',
    'slash_collection.zip': 'https://opengameart.org/sites/default/files/Slash%20Effect%20Collection.zip',
    'spell_animations.zip': 'https://opengameart.org/sites/default/files/spell_animations.zip',
    'particlefx2.zip': 'https://opengameart.org/sites/default/files/para_CC0_particlefx-2.zip',
    'tornado-sheet_48x64.png': 'https://opengameart.org/sites/default/files/tornado-sheet_48x64.png',
}

for name, url in FILES.items():
    dst = os.path.join(BASE, name)
    if os.path.exists(dst) and os.path.getsize(dst) > 1000:
        print('SKIP', name)
        continue
    try:
        req = urllib.request.Request(url, headers=UA)
        data = urllib.request.urlopen(req, timeout=180).read()
        open(dst, 'wb').write(data)
        print('OK', name, len(data))
    except Exception as e:
        print('ERR', name, e)

# 解包zip并打印png清单
for name in list(FILES):
    if not name.endswith('.zip'):
        continue
    dst = os.path.join(BASE, name)
    if not os.path.exists(dst) or os.path.getsize(dst) < 1000:
        continue
    try:
        z = zipfile.ZipFile(dst)
        outdir = os.path.join(BASE, name.replace('.zip', '_x'))
        z.extractall(outdir)
        pngs = []
        for root, _, fs in os.walk(outdir):
            for f in fs:
                if f.lower().endswith(('.png', '.gif')):
                    pngs.append(os.path.relpath(os.path.join(root, f), outdir))
        print('---', name, len(pngs), 'images')
        for p in pngs[:60]:
            print('   ', p)
    except Exception as e:
        print('UNZIP_ERR', name, e)
