#!/usr/bin/env python3
"""Store pictures: the real game, eight moments, every size the stores ask for.

  python3 tools/store/shots.py OUT [iphone ipad play tablet] [battle boss ...]

Needs Chrome, Playwright, Pillow and the two Noto CJK faces. Nothing in a picture is painted over: a headline stands above it.
"""
import functools, http.server, os, pathlib, sys, threading, time
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = pathlib.Path(__file__).resolve().parents[2]
SERIF = os.environ.get('TITLE_FONT', '/usr/share/fonts/opentype/noto/NotoSerifCJK-Black.ttc')
SANS = os.environ.get('TEXT_FONT', '/usr/share/fonts/opentype/noto/NotoSansCJK-Medium.ttc')
TC = 3

#            picture        page width, sharpness, headline room, margin, headline size, small size
SIZES = {'iphone': ((1320, 2868), 393, 3.0, 560, 70, 124, 50), 'ipad': ((2064, 2752), 880, 2.1, 470, 108, 134, 56),
         'play': ((1080, 1920), 393, 2.5, 344, 48, 84, 36), 'tablet': ((1440, 2560), 660, 2.0, 440, 60, 112, 48)}
SCENES = [('battle', {}, ('拼出來的字，', '都是武器'), '邊閃邊拼，每個單字都是一擊', 'room-0b', (70, 150, 110)),
          ('boss', {}, ('十八位首領，', '各有絕招'), '拼破架勢，一擊處決', 'room-2a', (190, 80, 60)),
          ('recall', {}, ('熟了的字，', '就藏起字母'), '看著中文默寫，才真的記得住', 'room-3a', (80, 120, 220)),
          ('book', {}, ('五千單字，', '國中到進階'), '附 KK 音標與發音，快忘的字會再出現', 'hall', (120, 90, 210)),
          ('boon', {}, ('八個字根，', '五十六種祝福'), '一邊變強，一邊看懂單字怎麼組成', 'room-1a', (190, 90, 170)),
          ('hall', {}, ('從星燈大廳', '出發'), '複習、觀星、挑戰首領，都在這裡', 'hall', (110, 90, 230)),
          ('guest', {}, ('路上遇見的人，', '會來等你'), '每人每天，送你一個字', 'room-1b', (200, 120, 200)),
          ('stars', {}, ('每走一趟，', '都變得更強'), '點亮星盤，下次出發就有用', 'room-3b', (90, 110, 220))]

# A short picture leaves less floor: the same moment, standing a little lower.
TWEAKS = {('play', 'battle'): {'dy': -20, 'at': {'a': [.13, .45], 'b': [.17, .86], 'c': [.88, .84], 'd': [.75, .55], 'e': [.6, .99]}},
          ('play', 'boss'): {'off': [-84, 262], 'king': [152, 116]}, ('play', 'recall'): {'dy': 60, 'at': {'a': [.16, .84], 'b': [.86, .92], 'c': [.74, .55]}}}


def serve():
    class H(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    s = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(H, directory=str(ROOT)))
    threading.Thread(target=s.serve_forever, daemon=True).start()
    return s.server_address[1]


def capture(pw, port, scene, opt, w, h, dpr, out):
    import json
    br = pw.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), args=['--no-sandbox', '--mute-audio'])
    ctx = br.new_context(viewport={'width': w, 'height': h}, device_scale_factor=dpr, has_touch=True, is_mobile=True, locale='zh-TW')
    pg = ctx.new_page()
    pref = {'quality': 'high', 'casts': 300, 'difficulty': 'standard', 'seen': {k: 1 for k in ('prologue', 'first', 'hall', 'patrons')}, 'met': {k: 1 for k in ('merchant', 'smith', 'healer', 'cartographer', 'ferryman', 'lantern', 'echo', 'sentinel', 'lumina')}, 'beaten': {'thorn': 71, 'spore': 84, 'witch': 92}}
    ctx.add_init_script("if(!localStorage.getItem('enroot_dungeon_play_v2')){localStorage.setItem('enroot_dungeon_play_v2',%s);localStorage.setItem('enroot_dungeon_meta_v1',%s)}" % (json.dumps(json.dumps(pref)), json.dumps(json.dumps(META))))
    pg.goto(f'http://127.0.0.1:{port}/dungeon.html?debug=1&live=soft&edition=full&touch=1')
    pg.wait_for_function("document.body.dataset.mode==='title'", timeout=60000)
    pg.evaluate("WordRelic.memory.grade=0")
    pg.evaluate((ROOT / 'tools/store/stage.js').read_text('utf8'))
    pg.evaluate("document.querySelector('#title .main').click()"); time.sleep(1)
    pg.evaluate("async([k,o])=>{await STAGE.scenes[k](o)}", [scene, opt]); time.sleep(1.1)
    pg.screenshot(path=out); br.close()


META = {'version': 1, 'stardust': 64, 'runs': 14, 'awarded': [], 'levels': {'vigor': 4, 'ward': 2, 'moss': 3, 'breath': 1, 'stride': 1, 'intuition': 2, 'cadence': 2, 'ember': 2, 'favor': 1, 'dice': 2, 'purse': 1}, 'best': {'nodes': 23, 'perfect': 96, 'combo': 41}}


def backdrop(size, room, tint):
    W, H = size
    im = Image.open(ROOT / f'assets/dungeon/models/{room}.webp').convert('RGB')
    s = max(W / im.width, H / im.height) * 1.12
    im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
    x, y = (im.width - W) // 2, (im.height - H) // 2
    im = im.crop((x, y, x + W, y + H)).filter(ImageFilter.GaussianBlur(W / 190))
    im = Image.blend(im, Image.new('RGB', size, tuple(c // 3 for c in tint)), .34)
    shade = Image.linear_gradient('L').resize(size)                                    # black at the top, white at the bottom
    dark = Image.new('RGB', size, (9, 9, 26))
    return Image.composite(dark, im, shade.point(lambda v: int(96 + v * .5)))


def fit(text, face, size, width, index=TC):
    while size > 20:
        f = ImageFont.truetype(face, size, index=index)
        if f.getlength(text) <= width: return f
        size -= 2
    return f


def compose(shot, name, lines, small, room, tint, out):
    (W, H), _, _, head, pad, big, little = SIZES[name]
    im = backdrop((W, H), room, tint).convert('RGBA')
    pic = Image.open(shot).convert('RGB'); w = W - pad * 2; pic = pic.resize((w, round(pic.height * w / pic.width)), Image.LANCZOS)
    x, y, r, k = pad, head, round(W * .042), 3
    mask = Image.new('L', (pic.width * k, pic.height * k), 0); ImageDraw.Draw(mask).rounded_rectangle((0, 0, pic.width * k - 1, pic.height * k - 1), radius=r * k, fill=255); mask = mask.resize(pic.size, Image.LANCZOS)
    sh = Image.new('RGBA', im.size, (0, 0, 0, 0)); sh.paste((3, 3, 14, 235), (x, y + round(W * .012)), mask); im.alpha_composite(sh.filter(ImageFilter.GaussianBlur(W * .022)))
    rim = Image.new('L', im.size, 0); b = max(3, round(W * .0034)); g = ImageDraw.Draw(rim); g.rounded_rectangle((x - b, y - b, x + pic.width + b - 1, y + pic.height + b - 1), radius=r + b, fill=255); im.paste((236, 204, 140), (0, 0), rim); im.paste(pic, (x, y), mask)
    room_ = W - pad * 2; one = ''.join(lines); wide = W / H > .6 or len(one) <= 7
    rows = [one] if wide else list(lines); f = fit(max(rows, key=len), SERIF, big if len(rows) > 1 else round(big * 1.02), room_); s = fit(small, SANS, little, room_)
    lh = round(f.size * 1.22); total = lh * len(rows) + round(s.size * 1.9); ty = (head - total) // 2 + round(f.size * .06)
    lay = Image.new('L', im.size, 0); g = ImageDraw.Draw(lay)
    for i, t in enumerate(rows): g.text((W / 2, ty + i * lh), t, font=f, fill=255, anchor='ma')
    halo = Image.new('RGBA', im.size, (0, 0, 0, 0)); halo.paste((8, 6, 30, 255), (0, 0), lay); halo = halo.filter(ImageFilter.GaussianBlur(f.size * .12)); im.alpha_composite(halo); im.alpha_composite(halo)
    top, bottom = ty, ty + lh * len(rows); grad = Image.new('RGB', (1, H)); grad.putdata([tuple(round(a * (1 - q) + b_ * q) for a, b_ in zip((255, 255, 255), (255, 216, 140))) for q in (min(1, max(0, (v - top) / max(1, bottom - top))) for v in range(H))]); im.paste(grad.resize((W, H)), (0, 0), lay)
    g = ImageDraw.Draw(im); g.text((W / 2, ty + lh * len(rows) + round(s.size * .55)), small, font=s, fill=(222, 228, 248), anchor='ma')
    im.convert('RGB').save(out, quality=93, subsampling=0)


if __name__ == '__main__':
    from playwright.sync_api import sync_playwright
    out = pathlib.Path(sys.argv[1]); names = [a for a in sys.argv[2:] if a in SIZES] or list(SIZES); only = [a for a in sys.argv[2:] if a not in SIZES]
    port = serve(); raw = out / 'raw'; raw.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as pw:
        for name in names:
            (W, H), css, dpr, head, pad, *_ = SIZES[name]; h = round((H - head - pad) / ((W - pad * 2) / css)); (out / name).mkdir(exist_ok=True)
            for i, (scene, opt, lines, small, room, tint) in enumerate(SCENES, 1):
                if only and scene not in only: continue
                shot = raw / f'{name}-{scene}.png'; capture(pw, port, scene, {**opt, **TWEAKS.get((name, scene), {})}, css, h, dpr, str(shot)); compose(shot, name, lines, small, room, tint, out / name / f'{i}-{scene}.jpg'); print(name, scene, (css, h), flush=True)
