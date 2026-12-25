'use strict';
// The word list: every word once, short Taiwanese meanings, KK phonetics, and nothing a store or a parent would object to.
const assert = require('node:assert/strict'), Words = require('../dungeon-words.js'), Lexicon = require('../dungeon-lexicon.js');
const [junior, senior, advanced] = Words.GRADES; assert.deepEqual(Words.GRADES.map(g => g.name), ['國中', '高中', '進階']);
assert.ok(junior.words.length >= 1500 && senior.words.length >= 2000 && advanced.words.length >= 1600, 'enough to learn from');
const seen = new Set(), KK = /^[ˈˌæɑʌɔɛɝɚəeiɪoʊuabdfghjklmnŋprsʃtθðvwzʒ\u0329]+$/u;
for (const g of Words.GRADES) for (const w of g.words) {
  assert.match(w.word, /^[a-z]{3,14}$/); assert.ok(!seen.has(w.word), w.word + ' appears once'); seen.add(w.word);
  assert.ok(w.zh.length >= 1 && w.zh.length <= 8, w.word + ' ' + w.zh); assert.match(w.kk, KK, w.word + ' [' + w.kk + ']'); assert.ok((w.kk.match(/ˈ/g) || []).length <= 2, w.word + ' has one main stress');
  const syllables = (w.kk.replace(/aʊ|aɪ|ɔɪ/g, 'a').match(/[æɑʌɔɛɝɚəeiɪoʊua]|\u0329/gu) || []).length; if (syllables > 1) assert.ok(/ˈ/.test(w.kk), w.word + ' [' + w.kk + '] marks its stress'); else assert.ok(!/[ˈˌ]/.test(w.kk), w.word + ' is one syllable');
}
assert.equal(seen.size, Words.size);
for (const [word, kk] of Object.entries({ apple: 'ˈæpl̩', people: 'ˈpipl̩', information: 'ˌɪnfɚˈmeʃən', believe: 'bɪˈliv', village: 'ˈvɪlɪdʒ', camera: 'ˈkæmərə', airport: 'ˈɛrˌpɔrt', ability: 'əˈbɪlətɪ', usual: 'ˈjuʒʊəl', mountain: 'ˈmaʊntn̩', whale: 'hwel', record: 'ˈrɛkɚd', present: 'ˈprɛzn̩t', dislike: 'dɪsˈlaɪk', unhappy: 'ʌnˈhæpɪ', homework: 'ˈhomˌwɝk' })) assert.equal(Words.get(word).kk, kk, word);
// Mainland spellings and words that slipped through a converter have no place here.
for (const g of Words.GRADES) for (const w of g.words) assert.ok(!/视频|軟件|視頻|信息|質量|打印|默認|屏幕|優化|智能|網絡|服務器|酸奶|出租車|自行車|土豆|西紅柿|菠蘿|衛生間/.test(w.zh), w.word + ' ' + w.zh);
for (const w of ['murder', 'suicide', 'rape', 'sex', 'naked', 'drug', 'massacre', 'heathen']) assert.ok(!seen.has(w), w);
// Keys on a phone: never rude, never a dead end; a remembered word always has four keys and the false ones are really false.
let decoys = 0; for (const word of seen) {
  const parts = Lexicon.chunks(word); assert.equal(parts.join(''), word); assert.ok(Lexicon.solvable(word, parts), word); assert.ok(!parts.some(Lexicon.rude), word + ' ' + parts);
  const keys = Lexicon.puzzle(word); assert.equal(keys.length, 4, word); assert.equal(new Set(keys).size, 4, word); for (const k of new Set(parts)) assert.ok(keys.includes(k), word); for (const k of keys) if (!parts.includes(k)) { decoys++; assert.ok(!word.includes(k) && !Lexicon.rude(k), word + ' ' + k); }
}
// Every grade can fill a battlefield at every length, commonest words first.
for (const g of [0, 1, 2]) { const p = Lexicon.pools([], g); assert.ok(p.every(l => new Set(l.map(w => w.word[0])).size >= 12), 'grade ' + g); assert.ok(p.flat().every(w => w.grade === g)); } assert.equal(Lexicon.pools([], 0, 200).flat().length, 200); assert.ok(junior.words.slice(0, 40).some(w => w.word === 'time')); assert.ok(Lexicon.pools([{ word: 'Phoenix', zh: '鳳凰' }], 0).flat().some(w => w.word === 'phoenix' && w.card && w.kk));
console.log(`PASS words: ${seen.size} words (${Words.GRADES.map(g => g.name + ' ' + g.words.length).join('、')}), KK for all, ${decoys} false keys checked.`);
