#!/usr/bin/env node
/* Gathers 《符文地牢》 out of the site into a folder of its own.
 *
 *   node tools/build.mjs app     app/www      the phone app: first land free, one purchase opens the rest
 *   node tools/build.mjs judge   app/www      a contest APK: the phone shell, everything open, nothing to buy
 *   node tools/build.mjs full    dist/full    a paid download (itch.io, a desktop wrapper): everything open
 *
 * Nothing is minified or rewritten: the same files the site runs, minus the site, plus the bridge to the phone.
 */
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..'), edition = process.argv[2] || 'app', phone = edition === 'app' || edition === 'judge', out = resolve(root, process.argv[3] || (phone ? 'app/www' : 'dist/' + edition));
if (!['app', 'judge', 'full'].includes(edition)) { console.error('usage: node tools/build.mjs app|judge|full [folder]'); process.exit(1); }
const PLUGINS = ['App', 'Haptics', 'NativePurchases', 'Preferences', 'SplashScreen', 'TextToSpeech'];

let html = readFileSync(join(root, 'dungeon.html'), 'utf8');
const version = (html.match(/\?v=([\w-]+)/) || [])[1] || 'dev', files = [...html.matchAll(/(?:src|href)="([^"#?]+)(?:\?[^"]*)?"/g)].map(m => m[1]).filter(f => /\.(js|css|svg|woff2|webmanifest|png)$/.test(f));
rmSync(out, { recursive: true, force: true }); mkdirSync(out, { recursive: true });
const copy = f => { mkdirSync(dirname(join(out, f)), { recursive: true }); cpSync(join(root, f), join(out, f), { recursive: true }); };
for (const f of new Set(files)) if (!/webmanifest$|^assets\/app\//.test(f)) copy(f);
copy('assets/dungeon');

// One page, its own edition, no site around it, and no cache to outwit.
html = html.replace(/data-edition="web"/, `data-edition="${edition}"`).replace(/\?v=[\w-]+/g, '').replace(/^.*(?:rel="manifest"|rel="apple-touch-icon"|dungeon-offline\.js).*\n/gm, '');
if (phone) {
  const core = [join(root, 'app/node_modules/@capacitor/core/dist/capacitor.js'), join(root, 'node_modules/@capacitor/core/dist/capacitor.js')].find(existsSync);
  if (!core) { console.error('Run `npm ci` in app/ first: @capacitor/core is missing.'); process.exit(1); }
  cpSync(core, join(out, 'capacitor.js')); writeFileSync(join(out, 'app-bridge.js'), `/* Names the native parts the game may use; see dungeon-edition.js. */\nfor (const name of ${JSON.stringify(PLUGINS)}) if (window.Capacitor && !window.Capacitor.Plugins[name]) window.Capacitor.registerPlugin(name);\n`);
  html = html.replace('<script defer src="cards-data.js">', '<script defer src="capacitor.js"></script><script defer src="app-bridge.js"></script>\n<script defer src="cards-data.js">');
}
if (edition === 'full') { // opened by a double click, a page may read pictures from its folder but not typefaces, which go into the style sheet, nor models, which get a second copy as scripts
  html = html.replace(/^.*rel="preload".*\n/gm, ''); const css = join(out, 'dungeon-play.css');
  const live = join(out, 'assets/dungeon/live'); for (const f of readdirSync(live).filter(f => f.endsWith('.bin'))) { const id = f.slice(0, -4); writeFileSync(join(live, id + '.js'), `DungeonLive.put(${JSON.stringify(id)},"${readFileSync(join(live, f)).toString('base64')}");\n`); }
  writeFileSync(css, readFileSync(css, 'utf8').replace(/url\((assets\/dungeon\/fonts\/[\w-]+\.woff2)\)/g, (_, f) => `url(data:font/woff2;base64,${readFileSync(join(out, f)).toString('base64')})`));
}
writeFileSync(join(out, 'index.html'), html);

let n = 0, bytes = 0; (function walk(d) { for (const f of readdirSync(d)) { const p = join(d, f), s = statSync(p); if (s.isDirectory()) walk(p); else { n++; bytes += s.size; } } })(out);
if (/https?:\/\/(?!www\.w3\.org)/.test(html) || html.includes('?v=')) { console.error('The page still points somewhere else.'); process.exit(1); }
console.log(`${edition} ${version}: ${n} files, ${(bytes / 1e6).toFixed(1)} MB in ${out}`);
