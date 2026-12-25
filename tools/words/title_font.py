#!/usr/bin/env python3
"""Cuts the heading typeface down to the characters the game's headings use.

  python3 tools/words/title_font.py path/to/NotoSerifCJK-Black.ttc

Noto Serif CJK is under the SIL Open Font License 1.1 (assets/dungeon/fonts/OFL-noto-serif-cjk.txt).
tests/dungeon-font.test.cjs says so when a new heading needs a character that is missing here.
"""
import pathlib, re, subprocess, sys
ROOT = pathlib.Path(__file__).resolve().parents[2]


def chars():
    out = set('符文地牢ＷＲ「」『』・、，。！？：；—…（）＋－0123456789／％')
    for f in sorted(ROOT.glob('dungeon-*.js')) + [ROOT / 'dungeon.html']:
        if f.name in ('dungeon-words.js', 'dungeon-models-data.js'):
            continue
        t = f.read_text('utf8')
        for rx in (r'<h[1-4][^>]*>(.*?)</h[1-4]>', r'<b[^>]*>(.*?)</b>', r"(?:name|zh|title|chapter|label|regionName|lootName)\s*:\s*[`'\"]([^`'\"]*)", r"(?:banner|sheet|notice|toast)\(\s*[`'\"]([^`'\"]*)", r"\?\s*'([^']*)'\s*:\s*'([^']*)'", r"\['([^']*)'"):
            for m in re.finditer(rx, t, re.S):
                for g in m.groups():
                    out |= set(re.findall(r'[\u3000-\u9fff\uff00-\uffef]', g or ''))
    return out


if __name__ == '__main__':
    src = sys.argv[1]
    text = ''.join(sorted(chars()))
    dst = ROOT / 'assets/dungeon/fonts/noto-serif-tc-title-900.woff2'
    from fontTools.ttLib import TTCollection
    n = next((i for i, f in enumerate(TTCollection(src).fonts) if 'TC' in str(f['name'].getDebugName(4)) and 'Black' in str(f['name'].getDebugName(4))), 0) if src.endswith('.ttc') else 0
    subprocess.run([sys.executable, '-m', 'fontTools.subset', src, f'--font-number={n}', '--text=' + text, '--flavor=woff2', '--layout-features=', '--no-hinting', '--desubroutinize', f'--output-file={dst}'], check=True)
    print(len(text), 'characters', dst.stat().st_size // 1024, 'KB')
