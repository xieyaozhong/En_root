#!/usr/bin/env python3
"""The cloud's rehearsal: opens the compiled app in a simulator, lets it play by itself and photographs it.

  python3 look/look.py drive                    adds drive.js to the built copy in www/ (before `cap sync`)
  python3 look/look.py watch LOG OUT -- CMD...  follows LOG; at every "LOOK mark NAME" runs CMD with {} replaced by OUT/NAME.png
  python3 look/look.py show FOLDER              prints small copies of the pictures into the log, as text
"""
import base64, io, pathlib, re, subprocess, sys, time

HERE = pathlib.Path(__file__).resolve().parent


def drive():
    www = HERE.parent / 'www'
    (www / 'look.js').write_text((HERE / 'drive.js').read_text('utf8'), 'utf8')
    page = www / 'index.html'
    t = page.read_text('utf8')
    page.write_text(t.replace('</body>', '<script defer src="look.js"></script>\n</body>'), 'utf8')


def watch(log, out, cmd, limit=240):
    out = pathlib.Path(out)
    out.mkdir(parents=True, exist_ok=True)
    seen, start, lines = set(), time.time(), 0
    while time.time() - start < limit and 'end' not in seen:
        time.sleep(.5)
        text = pathlib.Path(log).read_text('utf8', 'replace') if pathlib.Path(log).exists() else ''
        found = re.findall(r'LOOK ((\w+) .*)', text)
        for whole, kind in found[lines:]:
            print('LOOK', whole.strip()[:1500], flush=True)
            if kind == 'mark':
                name = re.sub(r'[^a-z]', '', whole.split(' ', 1)[1].split('"')[1] if '"' in whole else whole)
                seen.add(name)
                time.sleep(2.2)
                subprocess.run([a.replace('{}', str(out / f'{name}.png')) for a in cmd])
        lines = len(found)
    return 0 if 'end' in seen else 1


def show(folder):
    from PIL import Image
    for f in sorted(pathlib.Path(folder).glob('*.png')):
        im = Image.open(f).convert('RGB')
        im.thumbnail((900, 900))
        b = io.BytesIO()
        im.save(b, 'JPEG', quality=62)
        t = base64.b64encode(b.getvalue()).decode()
        print(f'PICTURE {f.stem} {len(t)}')
        for i in range(0, len(t), 4000):
            print('PIC:' + t[i:i + 4000])


if __name__ == '__main__':
    a = sys.argv
    if a[1] == 'drive':
        drive()
    elif a[1] == 'watch':
        sys.exit(watch(a[2], a[3], a[a.index('--') + 1:]))
    else:
        show(a[2])
