import urllib.request, re, sys

UA = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/154.0.0.0'}

def fetch(url):
    req = urllib.request.Request(url, headers=UA)
    return urllib.request.urlopen(req, timeout=45).read().decode('utf-8', 'ignore')

for q in sys.argv[1:]:
    url = 'https://opengameart.org/art-search-advanced?keys=' + urllib.request.quote(q) + '&field_art_tags_tid_op=or&sort_by=count&sort_order=DESC'
    try:
        html = fetch(url)
    except Exception as e:
        print('=== Q:', q, 'ERR', e)
        continue
    rows = re.findall(r'<a href="(/content/[^"]+)">([^<]{3,80})</a>', html)
    seen = set()
    print('=== Q:', q)
    n = 0
    for href, title in rows:
        if href in seen:
            continue
        seen.add(href)
        n += 1
        print(' ', title.strip(), '>> https://opengameart.org' + href)
        if n >= 10:
            break
