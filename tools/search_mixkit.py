import urllib.request, re, sys, json

UA = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/154.0.0.0 Safari/537.36'}

def fetch(url):
    req = urllib.request.Request(url, headers=UA)
    return urllib.request.urlopen(req, timeout=45).read().decode('utf-8', 'ignore')

for q in sys.argv[1:]:
    url = 'https://mixkit.co/free-stock-video/?q=' + urllib.request.quote(q)
    try:
        html = fetch(url)
    except Exception as e:
        print('Q', q, 'ERR', e)
        continue
    items = re.findall(r'(https://assets\.mixkit\.co/videos/(?:preview|active_storage)/[^"\'\s]+?\.mp4)', html)
    titles = re.findall(r'class="[^"]*item[^"]*"[^>]*>.*?<h2[^>]*>([^<]+)</h2>', html, re.S)
    seen = []
    for it in items:
        base = it.split('?')[0]
        if base not in seen:
            seen.append(base)
    print('=== Q:', q, 'results:', len(seen))
    for s in seen[:10]:
        # 从URL推断标题
        name = s.rsplit('/', 1)[-1].replace('.mp4', '')
        print(' -', name)
        print('   ', s)
    if not seen:
        print('   BODY_SAMPLE:', re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', html))[:400])
