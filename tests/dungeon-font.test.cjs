'use strict';
// The heading typeface is cut down to the characters the headings use. A new heading with a new character must be cut in again:
//   python3 tools/words/fonts.py path/to/NotoSerifCJK-Black.ttc
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), zlib = require('node:zlib');
const ROOT = path.join(__dirname, '..'), FONT = 'assets/dungeon/fonts/noto-serif-tc-title-900.woff2', b = fs.readFileSync(path.join(ROOT, FONT));

/** The characters a WOFF2 file can draw: its cmap is the first known table and is never transformed. */
function covered(buf) {
  assert.equal(buf.toString('latin1', 0, 4), 'wOF2'); const count = buf.readUInt16BE(12), packed = buf.readUInt32BE(20); let p = 48;
  const num = () => { let v = 0; for (let i = 0; i < 5; i++) { const x = buf[p++]; v = v * 128 + (x & 127); if (!(x & 128)) return v; } throw new Error('bad length'); }, tables = [];
  for (let i = 0; i < count; i++) { const f = buf[p++], id = f & 63, t = f >> 6; let tag = id; if (id === 63) { tag = buf.toString('latin1', p, p + 4); p += 4; } const size = num(), glyphs = id === 10 || id === 11; tables.push({ tag, size: (glyphs ? t !== 3 : t !== 0) ? num() : size }); }
  const data = zlib.brotliDecompressSync(buf.subarray(p, p + packed)); let at = 0, cmap = null; for (const t of tables) { if (t.tag === 0) cmap = data.subarray(at, at + t.size); at += t.size; } assert.ok(cmap, 'the font has a character map');
  const out = new Set(); for (let i = 0, n = cmap.readUInt16BE(2); i < n; i++) {
    const s = cmap.subarray(cmap.readUInt32BE(4 + i * 8 + 4)), format = s.readUInt16BE(0);
    if (format === 12) for (let g = 0, k = s.readUInt32BE(12); g < k; g++) for (let c = s.readUInt32BE(16 + g * 12), e = s.readUInt32BE(20 + g * 12); c <= e; c++) out.add(c);
    if (format === 4) { const k = s.readUInt16BE(6) / 2; for (let g = 0; g < k; g++) { const e = s.readUInt16BE(14 + g * 2), c0 = s.readUInt16BE(16 + k * 2 + g * 2); for (let c = c0; c <= e && c < 0xffff; c++) out.add(c); } }
  } return out;
}
const has = covered(b), HEADS = [/<h[1-4][^>]*>(.*?)<\/h[1-4]>/gs, /<b[^>]*>(.*?)<\/b>/gs, /(?:name|zh|title|chapter|label|regionName|lootName)\s*:\s*[`'"]([^`'"]*)/g, /(?:banner|sheet|notice|toast)\(\s*[`'"]([^`'"]*)/g, /\?\s*'([^']*)'\s*:\s*'([^']*)'/g, /\['([^']*)'/g], missing = new Map(); let seen = 0;
for (const f of [...fs.readdirSync(ROOT).filter(f => /^dungeon-.*\.js$/.test(f) && !['dungeon-words.js', 'dungeon-models-data.js'].includes(f)), 'dungeon.html', 'privacy.html', 'support.html']) {
  const text = fs.readFileSync(path.join(ROOT, f), 'utf8'); for (const rx of HEADS) for (const m of text.matchAll(rx)) for (const g of m.slice(1)) for (const c of (g || '').match(/[\u3000-\u9fff\uff00-\uffef]/g) || []) { seen++; if (!has.has(c.codePointAt(0))) missing.set(c, f); }
}
assert.ok(seen > 2000 && has.size > 600, 'headings were found'); assert.deepEqual([...missing].map(([c, f]) => c + ' (' + f + ')'), [], 'run tools/words/fonts.py again');
const Words = require('../dungeon-words.js'), kk = covered(fs.readFileSync(path.join(ROOT, 'assets/dungeon/fonts/noto-sans-phonetic-500.woff2'))); for (const g of Words.GRADES) for (const w of g.words) for (const c of w.kk + '[]') assert.ok(kk.has(c.codePointAt(0)), `the phonetic face draws ${c} of ${w.word}`);
assert.ok(b.length < 260 * 1024, 'the heading typeface stays small'); assert.ok(fs.existsSync(path.join(ROOT, 'assets/dungeon/fonts/OFL-noto-serif-cjk.txt')), 'its licence travels with it');
console.log(`PASS font: ${has.size} characters cover every heading (${Math.round(b.length / 1024)} KB), ${kk.size} every phonetic spelling.`);
