import urllib.request, re, sys

UA = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/154.0.0.0'}

def fetch(url, timeout=45):
    req = urllib.request.Request(url, headers=UA)
    return urllib.request.urlopen(req, timeout=timeout).read().decode('utf-8', 'ignore')

for slug in sys.argv[1:]:
    url = 'https://opengameart.org/content/' + slug
    try:
        html = fetch(url)
    except Exception as e:
        print('=== ', slug, 'ERR', e)
        continue
    title = re.search(r'<title>([^<]+)</title>', html)
    print('=== ', slug, '|', title.group(1) if title else '?')
    files = re.findall(r'href="(https://opengameart\.org/sites/default/files/[^"]+)"', html)
    files = [f for f in files if not f.endswith('.css')]
    for f in dict.fromkeys(files):
        print('  FILE: ' + f.replace('&amp;', '&'))
    lic = re.findall(r'(CC0|CC-BY(?:-SA|-NC)?(?:\s?[\d.]+)?|GPL\s?[\d.]+|OGA-BY)', html)
    if lic:
        print('  LICENSE:', sorted(set(lic)))
    # 预览图
    prev = re.findall(r'<img src="([^"]*(?:files|styles)[^"]*preview[^"]*)"', html)
    for p in prev[:3]:
        print('  PREV:', p)
