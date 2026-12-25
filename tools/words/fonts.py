#!/usr/bin/env python3
"""Cuts two typefaces down to what the game writes with them: the headings, and the phonetic symbols.

  python3 tools/words/fonts.py path/to/NotoSerifCJK-Black.ttc path/to/NotoSans[wdth,wght].ttf

Leave the second one out to redo the headings only. Both are under the SIL Open Font License 1.1; the licences lie next to the
results in assets/dungeon/fonts. tests/dungeon-font.test.cjs says so when a character is missing.
"""
import pathlib, re, subprocess, sys, tempfile
ROOT = pathlib.Path(__file__).resolve().parents[2]


def chars():
    out = set('符文地牢ＷＲ「」『』・、，。！？：；—…（）＋－0123456789／％')
    for f in sorted(ROOT.glob('dungeon-*.js')) + [ROOT / 'dungeon.html', ROOT / 'privacy.html', ROOT / 'support.html']:
        if f.name in ('dungeon-words.js', 'dungeon-models-data.js'):
            continue
        t = f.read_text('utf8')
        for rx in (r'<h[1-4][^>]*>(.*?)</h[1-4]>', r'<b[^>]*>(.*?)</b>', r"(?:name|zh|title|chapter|label|regionName|lootName)\s*:\s*[`'\"]([^`'\"]*)", r"(?:banner|sheet|notice|toast)\(\s*[`'\"]([^`'\"]*)", r"\?\s*'([^']*)'\s*:\s*'([^']*)'", r"\['([^']*)'"):
            for m in re.finditer(rx, t, re.S):
                for g in m.groups():
                    out |= set(re.findall(r'[\u3000-\u9fff\uff00-\uffef]', g or ''))
    return out


def cut(src, dst, text, *more):
    subprocess.run([sys.executable, '-m', 'fontTools.subset', str(src), '--text=' + text, '--flavor=woff2', '--no-hinting', *more, f'--output-file={dst}'], check=True)
    print(dst.name, len(text), 'characters', max(1, dst.stat().st_size // 1024), 'KB')


def phonetic(src):
    from fontTools.ttLib import TTFont
    from fontTools.varLib.instancer import instantiateVariableFont
    text = ''.join(sorted(set(re.sub(r'\s', '', ''.join(re.findall(r" ([^ ,`]+)(?=[,`])", (ROOT / 'dungeon-words.js').read_text('utf8'))))) | set('[]abcdefghijklmnopqrstuvwxyzæðθŋɑɔəɚɛɝɪʃʊʌʒˈˌḷṇṃ')))
    text = ''.join(c for c in text if not '\u3000' <= c <= '\uffef')
    f = instantiateVariableFont(TTFont(src), {'wght': 500, 'wdth': 100}); tmp = pathlib.Path(tempfile.mkdtemp()) / 'phonetic.ttf'; f.save(tmp)
    cut(tmp, ROOT / 'assets/dungeon/fonts/noto-sans-phonetic-500.woff2', text, '--layout-features=kern')


if __name__ == '__main__':
    src = sys.argv[1]
    text = ''.join(sorted(chars()))
    dst = ROOT / 'assets/dungeon/fonts/noto-serif-tc-title-900.woff2'
    from fontTools.ttLib import TTCollection
    n = next((i for i, f in enumerate(TTCollection(src).fonts) if 'TC' in str(f['name'].getDebugName(4)) and 'Black' in str(f['name'].getDebugName(4))), 0) if src.endswith('.ttc') else 0
    cut(src, dst, text, f'--font-number={n}', '--layout-features=', '--desubroutinize')
    if len(sys.argv) > 2:
        phonetic(sys.argv[2])
