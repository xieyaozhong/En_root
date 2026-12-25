'use strict';
// What a visitor's browser needs: every file is there, versioned together, served from this site, and every handle the scripts pull exists.
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const ROOT = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(ROOT, f), 'utf8'), has = f => fs.existsSync(path.join(ROOT, f));
const html = read('dungeon.html'), css = read('dungeon-play.css'), play = read('dungeon-play.js');

const refs = [...html.matchAll(/(?:src|href)="([^"#]+)"/g)].map(m => m[1]); assert.ok(refs.length > 15); for (const ref of refs) { assert.ok(!/^(https?:)?\/\//.test(ref), 'nothing is fetched from another host: ' + ref); assert.ok(has(ref.split('?')[0]), ref + ' exists'); }
for (const [, url] of css.matchAll(/url\(["']?([^"')]+)["']?\)/g)) if (!url.startsWith('data:')) assert.ok(has(url.split('?')[0]), 'style asset ' + url + ' exists');
const versions = new Set(refs.filter(r => /^dungeon-.*\.(js|css)/.test(r)).map(r => r.split('?v=')[1])); assert.equal(versions.size, 1, 'scripts and styles change together: ' + [...versions]); assert.ok([...versions][0]);

const order = refs.filter(r => r.endsWith('.js') || r.includes('.js?')).map(r => r.split('?')[0]), before = (a, b) => assert.ok(order.indexOf(a) >= 0 && order.indexOf(a) < order.indexOf(b), `${a} loads before ${b}`);
for (const f of order.filter(f => f !== 'dungeon-play.js')) before(f, 'dungeon-play.js'); before('dungeon-story.js', 'dungeon-engine.js'); before('dungeon-boons.js', 'dungeon-engine.js'); before('dungeon-battle.js', 'dungeon-foes.js'); before('dungeon-battle.js', 'dungeon-lords.js'); before('dungeon-models-data.js', 'dungeon-models.js');
const shipped = fs.readdirSync(ROOT).filter(f => /^dungeon-.*\.(js|css)$/.test(f)); for (const f of shipped) assert.ok(refs.some(r => r.startsWith(f)), f + ' is used by the page');
for (const f of order) new vm.Script(read(f), { filename: f });

const ids = new Set([...html.matchAll(/id="([^"]+)"/g)].map(m => m[1])); for (const [, id] of play.matchAll(/\$\('([A-Za-z]+)'\)/g)) assert.ok(ids.has(id) || play.includes(`id="${id}"`), '#' + id + ' exists'); for (const [, id] of play.matchAll(/\b(?:txt|hide|css|put)\('([A-Za-z]+)'/g)) assert.ok(ids.has(id), '#' + id + ' exists');
assert.match(html, /<html lang="zh-Hant" data-edition="web">/); assert.match(html, /user-scalable=no/); assert.match(html, /<noscript>/); assert.ok(play.includes("navigator.locks"), 'two tabs cannot play the same save');

// The help page must not promise keys that the game ignores.
for (const [text, code] of [['衝刺', "k === ' '"], ['換', "'Tab'"], ['流派', "'Shift'"]]) assert.ok(play.includes(text) && play.includes(code), text);
console.log(`PASS page: ${refs.length} local files, one version (${[...versions][0]}), ${ids.size} handles.`);
