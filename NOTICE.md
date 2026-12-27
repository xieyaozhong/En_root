# Data Notice

EnRoot application code is covered by the repository's MIT License unless otherwise noted.

Vocabulary data is loaded at runtime from:

- Dataset: 完整 TOEIC 單字庫 (English–Traditional Chinese)
- Author / publisher: kknono668
- Source: https://huggingface.co/datasets/kknono668/toeic-vocab-tw
- License: Creative Commons Attribution-ShareAlike 4.0 International (CC BY-SA 4.0)
- License URL: https://creativecommons.org/licenses/by-sa/4.0/

The vocabulary dataset is not relicensed under MIT. Its original CC BY-SA 4.0 terms continue to apply.

TOEIC is a registered trademark of Educational Testing Service (ETS). EnRoot is an independent learning project and is not affiliated with, endorsed by, or sponsored by ETS.

## Advanced exam vocabulary

Additional TOEFL / GRE / SAT / GMAT / IELTS vocabulary is loaded at runtime from:

- Project: wordtyper-vocabularies
- Repository: https://github.com/grhliu/wordtyper-vocabularies
- Data basis: ECDICT-derived exam vocabulary lists
- License: MIT License (repository license)

These lists remain attributed to their upstream project and sources.

## Root atlas

Root / prefix / suffix data is loaded at runtime from `WithEnglishWeCan/generated-english-roots-list` (1,061 entries). Upstream repository states MIT licensing. Existing EnRoot Chinese root glosses remain locally curated overrides.

## Chinese root translations

Traditional Chinese root glosses combine locally curated root explanations, exam-vocabulary bilingual glosses, and Simplified-to-Traditional character conversion based on OpenCC STCharacters data. OpenCC is licensed under Apache-2.0.


## Word Relic card notes

Word Relic card stories are short educational etymology summaries written for this project. They are intended as memory aids, not as a substitute for a historical dictionary. Where a popular etymology is disputed, the card text avoids presenting the folklore as established fact.

## Fonts

Word Relic bundles subsets of four typefaces, each under the SIL Open Font License 1.1 (license texts in `assets/dungeon/fonts`):

- Cinzel — Copyright 2020 The Cinzel Project Authors (https://github.com/NDISCOVER/Cinzel)
- JetBrains Mono — Copyright 2020 The JetBrains Mono Project Authors (https://github.com/JetBrains/JetBrainsMono)
- Noto Serif CJK TC Black, cut down to the characters of the game's headings by `tools/words/fonts.py` — Copyright 2017-2023 Adobe (http://www.adobe.com/) (https://github.com/notofonts/noto-cjk)
- Noto Sans Medium, cut down to the phonetic symbols by the same tool — Copyright 2022 The Noto Project Authors (https://github.com/notofonts/latin-greek-cyrillic)

## Word Relic word list

The words of the game (`tools/words/*.txt`, `dungeon-words.js`) were chosen for it and their Chinese meanings were written for it; no TOEIC or exam list above is part of the game. Grades follow common Taiwanese junior-high, senior-high and advanced usage.

The KK pronunciations are derived from the CMU Pronouncing Dictionary (https://github.com/cmusphinx/cmudict):

```
Copyright (C) 1993-2015 Carnegie Mellon University. All rights reserved.

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions
are met:

1. Redistributions of source code must retain the above copyright
   notice, this list of conditions and the following disclaimer.
   The contents of this file are deemed to be source code.

2. Redistributions in binary form must reproduce the above copyright
   notice, this list of conditions and the following disclaimer in
   the documentation and/or other materials provided with the
   distribution.

This work was supported in part by funding from the Defense Advanced
Research Projects Agency, the Office of Naval Research and the National
Science Foundation of the United States of America, and by member
companies of the Carnegie Mellon Sphinx Speech Consortium. We acknowledge
the contributions of many volunteers to the expansion and improvement of
this dictionary.

THIS SOFTWARE IS PROVIDED BY CARNEGIE MELLON UNIVERSITY ``AS IS'' AND
ANY EXPRESSED OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO,
THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR
PURPOSE ARE DISCLAIMED.  IN NO EVENT SHALL CARNEGIE MELLON UNIVERSITY
NOR ITS EMPLOYEES BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL,
SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT
LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE,
DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY
THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
(INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
```

The order in which new words appear follows word frequencies consulted in ECDICT (https://github.com/skywind3000/ECDICT, MIT License); none of its text is included.

Everything the game bundles is listed again in `assets/dungeon/licenses.txt`, which its About page shows.

The About page also names the CC BY-SA 4.0 TOEIC dataset used by the EnRoot practice site, even though the dungeon word list itself is written for this game.
