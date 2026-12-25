#!/usr/bin/env python3
"""App icons, splash and store graphics, drawn from the game's own models.

  cd tools/forge && ./build.sh && cd ../store && python3 art.py icons        # writes into app/ and assets/app
  python3 art.py feature out.png                                             # Google Play feature graphic, 1024x500
"""
import math, os, pathlib, struct, subprocess, sys
import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont
HERE = pathlib.Path(__file__).resolve().parent; ROOT = HERE.parents[1]
FORGE = os.environ.get('FORGE_WORK', str(ROOT / 'tools/forge/build')) + '/forge'
FONT = os.environ.get('TITLE_FONT', '/usr/share/fonts/opentype/noto/NotoSerifCJK-Black.ttc'); TC = 3


def model(name, size, ppu, yaw, cx, cy, clip=0, t=.1):
    out = '/tmp/art.raw'
    subprocess.run([FORGE, 'portrait', name, str(size), str(ppu), str(yaw), str(cx), str(cy), str(clip), str(t), out], check=True, stderr=subprocess.DEVNULL)
    with open(out, 'rb') as f:
        w, h, _ = struct.unpack('3i', f.read(12)); return Image.fromarray(np.frombuffer(f.read(w * h * 4), np.uint8).reshape(h, w, 4), 'RGBA')


def glow(im, x, y, r, col, a):
    """Adds light: a soft disc, screened over the picture."""
    W, H = im.size; s = 4; w, h = W // s, H // s
    yy, xx = np.mgrid[0:h, 0:w]; d = np.hypot(xx - x / s, yy - y / s) / (r / s)
    k = np.clip(1 - d, 0, 1) ** 2 * a
    lay = Image.fromarray((np.dstack([k * c for c in col])).clip(0, 255).astype(np.uint8), 'RGB').resize((W, H), Image.BICUBIC)
    return ImageChops.screen(im.convert('RGB'), lay)


def night(W, H, cx, cy, rays=18, inner=(112, 82, 196), mid=(48, 34, 112), outer=(15, 11, 42)):
    s = 2; w, h = W // s, H // s; yy, xx = np.mgrid[0:h, 0:w]; dx, dy = xx - cx / s, yy - cy / s; d = np.hypot(dx, dy) / (max(W, H) / s * .74); a = np.arctan2(dy, dx)
    k = np.clip(d, 0, 1)[..., None]; col = np.where(k < .5, np.array(inner) * (1 - k * 2) + np.array(mid) * k * 2, np.array(mid) * (2 - k * 2) + np.array(outer) * (k * 2 - 1))
    ray = (np.sin(a * rays) > 0) * np.clip(1 - d * 1.05, 0, 1) * 17; col = col + ray[..., None]
    im = Image.fromarray(col.clip(0, 255).astype(np.uint8), 'RGB').resize((W, H), Image.BICUBIC)
    rng = np.random.default_rng(7); g = ImageDraw.Draw(im)
    for _ in range(int(W * H / 9000)):
        x, y, r = rng.integers(0, W), rng.integers(0, H), rng.choice([1, 1, 2, 3]); c = int(rng.integers(120, 235)); g.polygon([(x, y - r * 2), (x + r * .6, y), (x, y + r * 2), (x - r * .6, y)], fill=(c, c, 255)); g.polygon([(x - r * 2, y), (x, y - r * .6), (x + r * 2, y), (x, y + r * .6)], fill=(c, c, 255))
    return im


def star(g, x, y, R, r, n, fill, rot=0):
    g.polygon([(x + math.sin(rot + i * math.pi / n) * (R if i % 2 == 0 else r), y - math.cos(rot + i * math.pi / n) * (R if i % 2 == 0 else r)) for i in range(n * 2)], fill=fill)


def seal(size, cx, cy, R, alpha=150):
    """The gold ring of eight winds from the hall's floor."""
    k = 2; lay = Image.new('RGBA', (size[0] * k, size[1] * k), (0, 0, 0, 0)); g = ImageDraw.Draw(lay); c = (255, 214, 130, alpha); X, Y, R = cx * k, cy * k, R * k
    for r, w in ((R, R * .022), (R * .90, R * .009)): g.ellipse([X - r, Y - r, X + r, Y + r], outline=c, width=max(2, int(w)))
    for i in range(48):
        a = i * math.pi / 24; g.line([X + math.sin(a) * R * .92, Y - math.cos(a) * R * .92, X + math.sin(a) * R * .97, Y - math.cos(a) * R * .97], fill=c, width=max(2, int(R * .008)))
    for i in range(8):
        a = i * math.pi / 4; star(g, X + math.sin(a) * R, Y - math.cos(a) * R, R * .075, R * .028, 4, c, a)
    return lay.resize(size, Image.LANCZOS)


def hero(px, ppu, cx, cy, yaw=20, clip=0, t=.1, name='player', up=2):
    a = model(name, px // up, ppu / up, yaw, cx, cy, clip, t); return a.resize((px, px), Image.NEAREST)


def shadowed(im, spr, at, col=(10, 6, 34), blur=16, off=(0, 14)):
    a = spr.split()[3]; sh = Image.new('RGBA', spr.size, col + (0,)); sh.putalpha(a.point(lambda v: int(v * .7))); pad = Image.new('RGBA', im.size, (0, 0, 0, 0)); pad.paste(sh, (at[0] + off[0], at[1] + off[1]), sh); pad = pad.filter(ImageFilter.GaussianBlur(blur))
    im = im.convert('RGBA'); im.alpha_composite(pad); lay = Image.new('RGBA', im.size, (0, 0, 0, 0)); lay.paste(spr, at, spr); im.alpha_composite(lay); return im


def glyph(S=1024):
    """The one-colour icon Android tints with the wallpaper: the staff's star inside the ring."""
    k = 2; im = Image.new('L', (S * k, S * k), 0); g = ImageDraw.Draw(im); c = S * k / 2; R = S * k * .215
    g.ellipse([c - R, c - R, c + R, c + R], outline=255, width=int(R * .075))
    for i in range(4):
        a = i * math.pi / 2; x, y = c + math.sin(a) * R, c - math.cos(a) * R; g.ellipse([x - R * .17, y - R * .17, x + R * .17, y + R * .17], fill=0); star(g, x, y, R * .17, R * .07, 4, 255, a)
    star(g, c, c, R * .74, R * .24, 4, 255); star(g, c, c, R * .20, R * .20, 2, 0); im = im.resize((S, S), Image.LANCZOS); out = Image.new('RGBA', (S, S), (255, 255, 255, 0)); out.putalpha(im); return out


def icon(S=1024, back=True, front=True, scale=1.0, drop=0):
    im = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    if back:
        im = night(S, S, S * .60, S * .36); im = im.convert('RGBA'); im.alpha_composite(seal((S, S), S * .5, S * .5, S * .40)); im = glow(im, S * STAFF[0], S * STAFF[1], S * .60, (110, 190, 255), .62).convert('RGBA')
    if front:
        n = int(S * scale); n -= n % 2; spr = hero(n, 17.4 * n / 1024, 8.5, 70.5, 20, 0, .1); at = ((S - n) // 2, (S - n) // 2 + int(S * drop))
        im = shadowed(im, spr, at, blur=int(S * .02))
        if back:
            keep = im.copy(); x, y = STAFF; im = glow(im, S * x, S * y, S * .17, (150, 240, 255), .62).convert('RGBA'); im.putalpha(keep.split()[3])
    return im
STAFF = (.676, .466)


def save(im, path, size=None, rgb=False, **kw):
    path = pathlib.Path(path); path.parent.mkdir(parents=True, exist_ok=True); im = im.resize(size if isinstance(size, tuple) else (size, size), Image.LANCZOS) if size else im; (im.convert('RGB') if rgb else im).save(path, **kw)


def icons():
    full = icon(); A = ROOT / 'assets/app'; save(full, A / 'icon-512.png', 512, True); save(full, A / 'icon-192.png', 192, True); save(full, A / 'apple-touch-icon.png', 180, True)
    # maskable: everything that matters inside the middle four fifths
    m = icon(1024, True, False).convert('RGBA'); m.alpha_composite(icon(1024, False, True, .82, .092)); save(m, A / 'icon-maskable-512.png', 512, True)
    app = ROOT / 'app'
    if (app / 'ios').exists():
        save(full, app / 'ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png', None, True)
        sp = splash(2732); [save(sp, app / f'ios/App/App/Assets.xcassets/Splash.imageset/splash-2732x2732{s}.png', None, True) for s in ('', '-1', '-2')]
    if (app / 'android').exists():
        R = app / 'android/app/src/main/res'; bg = icon(1024, True, False); fg = icon(1024, False, True, .60, .062); mono = glyph()   # a launcher shows the middle two thirds, cut to its own shape
        for d, k in (('mdpi', 1), ('hdpi', 1.5), ('xhdpi', 2), ('xxhdpi', 3), ('xxxhdpi', 4)):
            save(full, R / f'mipmap-{d}/ic_launcher.png', int(48 * k), True); n = int(48 * k); r = full.resize((n, n), Image.LANCZOS).convert('RGBA'); mask = Image.new('L', (n * 4, n * 4), 0); ImageDraw.Draw(mask).ellipse([0, 0, n * 4 - 1, n * 4 - 1], fill=255); r.putalpha(mask.resize((n, n), Image.LANCZOS)); save(r, R / f'mipmap-{d}/ic_launcher_round.png')
            n = int(108 * k); save(fg, R / f'mipmap-{d}/ic_launcher_foreground.png', n); save(bg, R / f'mipmap-{d}/ic_launcher_background.png', n, True); save(mono, R / f'mipmap-{d}/ic_launcher_monochrome.png', n)
    print('icons written')


def splash(S):
    im = Image.new('RGBA', (S, S), (10, 11, 24, 255)); im.alpha_composite(seal((S, S), S // 2, S // 2, S * .085, 210)); g = ImageDraw.Draw(im); star(g, S / 2, S / 2, S * .058, S * .021, 8, (255, 232, 170, 255)); return im


def words(im, text, x, y, size, fill=(255, 255, 255), anchor='la', shade=(38, 20, 78), dy=.07, face=None, grad=None):
    f = ImageFont.truetype(face or FONT, size, index=0 if face else TC); lay = Image.new('RGBA', im.size, (0, 0, 0, 0)); g = ImageDraw.Draw(lay)
    g.text((x, y + size * dy), text, font=f, fill=shade + (255,), anchor=anchor, stroke_width=max(2, size // 26), stroke_fill=shade + (255,)); im = im.convert('RGBA'); im.alpha_composite(lay.filter(ImageFilter.GaussianBlur(size / 60)))
    lay = Image.new('L', im.size, 0); ImageDraw.Draw(lay).text((x, y), text, font=f, fill=255, anchor=anchor); box = lay.getbbox() or (0, 0, 1, 1)
    col = Image.new('RGB', im.size, fill)
    if grad:
        h = max(1, box[3] - box[1]); arr = np.zeros((im.size[1], 1, 3), np.float32)
        for i in range(im.size[1]):
            q = min(1, max(0, (i - box[1]) / h)); arr[i, 0] = np.array(fill) * (1 - q) + np.array(grad) * q
        col = Image.fromarray(arr.astype(np.uint8), 'RGB').resize(im.size)
    im.paste(col, (0, 0), lay); return im


def feature(out):
    W, H = 1024, 500; hall = Image.open(ROOT / 'assets/dungeon/models/hall.webp').convert('RGB').resize((1240, 930), Image.LANCZOS).crop((108, 96, 1132, 596)); im = Image.blend(hall, night(W, H, 760, 220), .34)
    dark = np.zeros((H, W), np.float32); dark[:] = np.clip(1.15 - np.arange(W) / 620, 0, .92); im.paste((9, 8, 30), (0, 0), Image.fromarray((dark * 255).astype(np.uint8), 'L'))
    im = glow(im, 780, 200, 420, (120, 200, 255), .32).convert('RGBA'); im = shadowed(im, hero(560, 8.6, 4, 52, 16, 3, .45), (500, -26), blur=14); im = glow(im, 872, 74, 130, (150, 240, 255), .7).convert('RGBA')
    im = words(im, '符文地牢', 56, 128, 104, (255, 255, 255), grad=(255, 214, 130)); im = words(im, 'WORD RELIC', 62, 92, 27, (255, 224, 160), face=str(CINZEL) if CINZEL else None, shade=(20, 12, 50)); im = words(im, '拼出來的字，都是武器', 62, 288, 34, (232, 236, 252), shade=(20, 12, 50)); save(im, out, None, True); print(out)
CINZEL = None
try:
    from fontTools.ttLib import TTFont
    p = pathlib.Path('/tmp/cinzel.ttf'); f = TTFont(ROOT / 'assets/dungeon/fonts/cinzel-latin-700-normal.woff2'); f.flavor = None; f.save(p); CINZEL = p
except Exception:
    pass

if __name__ == '__main__':
    if sys.argv[1] == 'icons': icons()
    elif sys.argv[1] == 'icon': save(icon(), sys.argv[2])
    else: feature(sys.argv[2])
