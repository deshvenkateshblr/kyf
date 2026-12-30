#!/usr/bin/env python3
"""Make guides/img/<page>.png (1200x630), the picture shown when a guide is shared.
Reads the text from each built page, so run `node admin/build-guides.mjs` first. Needs Playwright."""
import base64, glob, html, os, re
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
logo = base64.b64encode(open(os.path.join(ROOT, 'css/kyf_logo.png'), 'rb').read()).decode()
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={'width': 1200, 'height': 630})
    for path in sorted(glob.glob(os.path.join(ROOT, 'guides/*.html'))):
        s = open(path, encoding='utf-8').read()
        m = re.search(r'name="kyf-card" content="([^"]*)" data-hook="([^"]*)" data-door="([^"]*)" data-accent="([^"]*)" data-image="([^"]*)"', s)
        card, hook, door, accent, image = [html.unescape(x) for x in m.groups()]
        e = html.escape
        pg.set_content(f"""<!doctype html><meta charset=utf-8><style>
*{{margin:0;box-sizing:border-box}}body{{width:1200px;height:630px;background:#f4f6f1;position:relative;overflow:hidden;font-family:Georgia,'DejaVu Serif',serif;color:#182620}}
.side{{position:absolute;left:0;top:0;bottom:0;width:22px;background:{accent}}}
.k{{position:absolute;left:84px;top:66px;font:700 26px Arial,sans-serif;letter-spacing:.14em;text-transform:uppercase;color:{accent}}}
.m{{position:absolute;left:84px;right:84px;top:140px}}h1{{font-size:62px;line-height:1.15}}p{{margin-top:34px;font:34px/1.4 Arial,'DejaVu Sans',sans-serif;color:#3d4a44}}
img{{position:absolute;left:84px;bottom:46px;height:92px}}.u{{position:absolute;right:70px;bottom:66px;font:600 28px Arial,sans-serif;color:#3d4a44}}
</style><div class=side></div><div class=k>{e(door)}</div><div class=m><h1>{e(hook)}</h1><p>{e(card)}</p></div>
<img src="data:image/png;base64,{logo}"><div class=u>vividnova.com/kyf</div>""")
        pg.wait_for_timeout(150)
        pg.screenshot(path=os.path.join(ROOT, 'guides/img', image + '.png'))
        print('card', image)
    b.close()
