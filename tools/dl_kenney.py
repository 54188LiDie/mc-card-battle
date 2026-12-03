import urllib.request, os, zipfile, sys

os.makedirs(r'C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/tools/fx_assets', exist_ok=True)
zp = r'C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/tools/fx_assets/kenney_particle.zip'
url = 'https://kenney.nl/media/pages/assets/particle-pack/f8fe0f8cb8-1677578741/kenney_particle-pack.zip'
req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'})
try:
    with urllib.request.urlopen(req, timeout=300) as r, open(zp, 'wb') as f:
        total = 0
        while True:
            chunk = r.read(65536)
            if not chunk:
                break
            f.write(chunk)
            total += len(chunk)
    print('SIZE', total)
    z = zipfile.ZipFile(zp)
    names = [n for n in z.namelist() if n.lower().endswith('.png')]
    print('PNG_COUNT', len(names))
    for n in names:
        print(n)
except Exception as e:
    print('DL_ERR', e)
