"""ARPAbet (CMUdict) -> KK phonetics the way Taiwanese textbooks print them.

`best(word, variants, known)` picks one CMUdict variant and tidies it towards KK habits; anything a rule
cannot know (which of two readings fits our gloss) is settled by hand in kk-fixes.txt.
"""
import re

V = {'AA': 'ɑ', 'AE': 'æ', 'AH': 'ʌ', 'AO': 'ɔ', 'AW': 'aʊ', 'AY': 'aɪ', 'EH': 'ɛ', 'ER': 'ɝ', 'EY': 'e',
     'UN': 'ʌ', 'IH': 'ɪ', 'IY': 'i', 'OW': 'o', 'OY': 'ɔɪ', 'UH': 'ʊ', 'UW': 'u'}
C = {'B': 'b', 'CH': 'tʃ', 'D': 'd', 'DH': 'ð', 'F': 'f', 'G': 'g', 'HH': 'h', 'JH': 'dʒ', 'K': 'k', 'L': 'l',
     'M': 'm', 'N': 'n', 'NG': 'ŋ', 'P': 'p', 'R': 'r', 'S': 's', 'SH': 'ʃ', 'T': 't', 'TH': 'θ', 'V': 'v',
     'W': 'w', 'Y': 'j', 'Z': 'z', 'ZH': 'ʒ'}
ONSETS = set('''P B T D K G F V TH DH S Z SH CH JH M N L R W Y HH
P-L P-R B-L B-R T-R D-R K-L K-R G-L G-R F-L F-R TH-R SH-R T-W D-W K-W G-W S-W TH-W
S-P S-T S-K S-M S-N S-L S-F S-P-L S-P-R S-T-R S-K-R S-K-W S-K-L
P-Y B-Y K-Y G-Y M-Y F-Y V-Y HH-Y S-P-Y S-K-Y N-Y L-Y T-Y D-Y HH-W'''.split())
SYL_L = {'P', 'B', 'T', 'D', 'K', 'G', 'F', 'V', 'S', 'Z', 'M', 'N', 'TH'}
SYL_N = {'T', 'D', 'S', 'Z'}
AE_R = re.compile(r'arr|character|charity|paragraph|parad|parach|parall|parab|paral|parasi|apparat|appari|apparent|'
                  r'carav|caric|clari|guarant|solidar|barbar|baron|tariff|maritime|disparag|comparis|compariti|carous')


def split(arpa):
    out = []
    for p in arpa.split():
        out.append([re.sub(r'\d', '', p), int(p[-1]) if p[-1].isdigit() else None])
    return out


def tidy(word, ph):
    """KK spelling habits, on the phoneme list."""
    out = []
    n = len(ph)
    # fire [faɪr], hour [aʊr]
    if n >= 2 and ph[-1] == ['ER', 0] and ((ph[-2][0] == 'AY' and word.endswith('ire')) or (ph[-2][0] == 'AW' and word.endswith('our'))):
        ph = ph[:-1] + [['R', None]]
        n = len(ph)
    if word.startswith('wh') and ph[0][0] == 'W':
        ph = [['HH', None]] + ph
        n += 1
    i = 0
    while i < n:
        b, s = ph[i]
        nx = ph[i + 1][0] if i + 1 < n else None
        if b == 'ER' and s != 1 and nx in V:            # camera [ˈkæmərə]
            out += [['AH', 0], ['R', None]]
        elif b == 'AH' and s == 0 and nx == 'W' and i + 2 < n and ph[i + 2][0] in V and re.search(r'u[aeio]', word):
            out.append(['UH', 0]); i += 2; continue      # usual [ˈjuʒʊəl]
        elif b == 'UW' and s == 0 and nx in V:
            out.append(['UH', 0])
        elif b == 'UW' and nx == 'R':                    # poor [pʊr]
            out.append(['UH', s])
        elif b == 'IY' and nx == 'R':                    # hero [ˈhɪro]
            out.append(['IH', s])
        elif b == 'EH' and nx == 'R' and AE_R.search(word):
            out.append(['AE', s])
        elif b == 'AA' and s and re.search(r'aw|au(?!nt)', word) and nx != 'R' and not re.search(r'laugh', word):
            out.append(['AO', s])
        else:
            out.append([b, s])
        i += 1
    ph = out
    # weak endings KK writes with [ɪ]
    ends = [(r'(et|it|ate|ute|ot)$', ['AH', 'T']), (r'(ed|id)$', ['AH', 'D']), (r'(ist|est)$', ['AH', 'S', 'T']), (r'(age|ege|edge)$', ['AH', 'JH']),
            (r'(ice|ise|ace|ess|is)$', ['AH', 'S']), (r'(ain|in|ine)$', ['AH', 'N']), (r'(ive)$', ['AH', 'V'])]
    base = [p[0] for p in ph]
    for rx, tail in ends:
        if re.search(rx, word) and base[-len(tail):] == tail and ph[-len(tail)][1] == 0:
            if tail == ['AH', 'N'] and base[-3] in ('T', 'D', 'S', 'Z') and not word.endswith('captain'):
                break                                    # mountain [ˈmaʊntn̩]
            if word.endswith('ot'):
                break
            ph[-len(tail)][0] = 'IH'
            break
    # weak openings: be- de- re- pre- e- with [ɪ]
    m = re.match(r'(be|de|re|pre)', word)
    if m and len(ph) > 2:
        q = ph[len(m.group(1)) - 1]
        if (q[0] == 'AH' and q[1] == 0) or (q[0] == 'IY' and q[1] in (0, 2)):
            q[0], q[1] = 'IH', 0
    if re.match(r'(ad|acc)', word) and ph[0] in (['AE', 0], ['AE', 2]) and sum(1 for p in ph if p[1] is not None) > 1:
        nextv = next((p for p in ph[1:] if p[1] is not None), None)
        if nextv and nextv[1] == 1:
            ph[0] = ['AH', 0]                            # advice [ədˈvaɪs]
    if re.match(r'(un(?!til|i|a)|um|up(?!on))', word) and ph[0][0] == 'AH' and ph[0][1] != 1:
        ph[0][0] = 'UN'                                  # unhappy [ʌnˈhæpɪ]
    if word[-1] == 'y' and ph[-1][0] == 'IY' and ph[-1][1] == 2:
        ph[-1][1] = 0                                    # library [ˈlaɪˌbrɛrɪ]
    ones = [p for p in ph if p[1] == 1]
    if len(ones) > 1 and sum(1 for p in ph if p[1] is not None) > 2:
        for p in ones[:-1]:
            p[1] = 2                                     # engineer [ˌɛndʒəˈnɪr]
    if word[0] == 'e' and ph[0] == ['AH', 0]:
        ph[0][0] = 'IH'
    if re.match(r'e[nm]', word) and ph[0][0] == 'EH' and ph[0][1] in (0, 2) and ph[1][0] in ('N', 'M'):
        first = next((k for k, p in enumerate(ph) if p[1] == 1), 0)
        if sum(1 for p in ph[:first] if p[1] is not None) == 1:
            ph[0] = ['IH', 0]
    if re.search(r'ical(ly)?$', word):
        for k in range(len(ph) - 3, 0, -1):
            if ph[k] == ['AH', 0] and ph[k + 1][0] == 'K':
                ph[k][0] = 'IH'; break
    if re.search(r'[ie]ty$', word) and ph[-1][0] == 'IY' and ph[-2][0] == 'T':
        ph[-1][1] = 0
        if ph[-3][0] == 'IH' and ph[-3][1] == 0:
            ph[-3][0] = 'AH'
    return ph


def render(word, ph, compound=False):
    base = [p[0] for p in ph]
    stress = [p[1] for p in ph]
    vow = [i for i, b in enumerate(base) if b in V]
    starts = []
    for n, i in enumerate(vow):
        if n == 0:
            starts.append(0); continue
        lo = vow[n - 1] + 1
        cons = base[lo:i]
        at = i
        for k in range(len(cons) + 1):
            tail = cons[k:]
            if not tail or '-'.join(tail) in ONSETS:
                at = lo + k; break
        if n == 1 and re.match(r'(dis|mis)[aeioulmwh]', word) and base[2] == 'S':
            at = 3                                       # dislike [dɪsˈlaɪk]
        if compound and n == compound[0]:
            at = compound[1]
        starts.append(at)
    first = next((n for n, i in enumerate(vow) if stress[i] == 1), 0)
    marks = {}
    if len(vow) > 1:
        for n, i in enumerate(vow):
            if stress[i] == 1:
                marks[starts[n]] = 'ˈ'
            elif stress[i] == 2:
                if n == first - 1 or (n == first + 1 and not compound):
                    continue                             # KK leaves a neighbour unmarked
                marks[starts[n]] = 'ˌ'
    out, skip, last = '', -1, len(base) - 1
    for i, b in enumerate(base):
        if i == skip:
            continue
        if i in marks:
            out += marks[i]
        if b in V:
            if b == 'AH' and stress[i] == 0:
                nx = base[i + 1] if i < last else None
                pv = base[i - 1] if i else None
                pp = base[i - 2] if i > 1 else None
                after = base[i + 2] if i + 2 <= last else None
                closed = after not in V
                if nx == 'L' and pv in SYL_L and closed and i + 1 not in marks and not word.endswith('ful') and 'fully' not in word:
                    out += 'l̩'; skip = i + 1; continue
                if nx == 'N' and pv in SYL_N and closed and i + 1 not in marks:
                    strong = (pp in V and stress[i - 2] in (1, 2)) or pp in ('R', 'L') or (pp == 'N' and pv == 'T' and i + 1 == last) or (pp == 'B' and pv == 'S')
                    if strong:
                        out += 'n̩'; skip = i + 1; continue
                out += 'ə'
            elif b == 'ER' and not stress[i]:
                out += 'ɚ'
            elif b == 'IY' and stress[i] == 0:
                out += 'ɪ'
            else:
                out += V[b]
        else:
            out += C[b]
    return out


def compound_of(word, ph, cmu, known):
    """airport = air + port: keep the second stress and break the syllable there."""
    for k in range(3, len(word) - 2):
        a, b = word[:k], word[k:]
        if a in known and b in known and a in cmu and b in cmu:
            for x in cmu[a]:
                pa = [p[0] for p in split(x)]
                if [p[0] for p in ph[:len(pa)]] == pa and any(p[1] for p in ph[len(pa):]):
                    return a, b, len(pa)
    return None


def score(word, ph):
    """Lower is closer to what a KK dictionary prints."""
    s = 0.0
    base = [p[0] for p in ph]
    if ph[0][0] == 'HH' and base[1:2] == ['W']:
        s -= 1
    for i, (b, st) in enumerate(ph):
        nx = base[i + 1] if i + 1 < len(ph) else None
        if b == 'IH' and st == 0:
            s -= .2
        if b in ('AA', 'AO') and st:
            au = re.search(r'a[uw]|al[kl]|oss|ost|oft|off|ough|ong|cloth', word)
            if nx != 'R' and ((b == 'AO') != bool(au)):
                s += .5
        if b == 'EH' and nx == 'R' and re.search(r'arr', word):
            s += .4
        if b == 'IY' and nx == 'R':
            s += .3
    s += 2 * max(0, sum(1 for p in ph if p[1] == 1) - 1)
    s -= .11 * len(ph)          # full forms over clipped ones: center, not cen'er
    return s


def best(word, variants, cmu, known):
    scored = []
    for order, x in enumerate(variants):
        ph = split(x)
        scored.append((score(word, ph) + order * .25, order, ph))
    ph = min(scored)[2]
    comp = compound_of(word, ph, cmu, known)
    if not comp:
        return render(word, tidy(word, [p[:] for p in ph]))
    a, b, cut = comp
    one, two = tidy(a, [p[:] for p in ph[:cut]]), tidy(b, [p[:] for p in ph[cut:]])
    return render(word, one + two, (sum(1 for p in one if p[0] in V), len(one)))
