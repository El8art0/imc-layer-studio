// Combines app/ into one HTML file that works without internet: dist/MicroStrata_offline.html
// The modules of app/domains/ are joined in the order of app/domains/index.json: detect.js for the page and the worker, ui.js for the page only.
// Usage: node scripts/build-offline.mjs          (writes the file)
//        node scripts/build-offline.mjs --check  (fails if the file is out of date)
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = p => readFileSync(join(root, p), 'utf8');
const out = join(root, 'dist', 'MicroStrata_offline.html');

function replaceOnce(text, from, to) {
  if (text.split(from).length !== 2) throw new Error(`Expected exactly once in the source: ${from}`);
  return text.replace(from, () => to);
}

const core = read('app/core.js'), app = read('app/app.js'), jszip = read('vendor/jszip-3.10.1.min.js');
const { order } = JSON.parse(read('app/domains/index.json')), join1 = file => order.map(d => `app/domains/${d}/${file}`).filter(p => existsSync(join(root, p))).map(p => `// ---- ${p}\n${read(p)}`).join('\n');
const detect = join1('detect.js'), ui = join1('ui.js');
const worker = replaceOnce(replaceOnce(read('app/worker.js'), "importScripts('core.js');", ''), "importScripts('domains.bundle.js');", '');
for (const [name, src] of Object.entries({ core, app, worker, jszip, detect, ui }))
  if (/<\/script/i.test(src)) throw new Error(`${name} contains </script: it cannot be inlined as is`);

let html = read('app/index.html');
// The font is inside the file, so that opening the app contacts no server.
html = replaceOnce(html, '../vendor/archivo-latin-wdth-normal.woff2', 'data:font/woff2;base64,' + readFileSync(join(root, 'vendor/archivo-latin-wdth-normal.woff2')).toString('base64'));
// The app is released as this single file, so the license goes inside it.
html = replaceOnce(html, '<head>', `<head>\n<!--\nMicroStrata - https://github.com/El8art0/microstrata\n\n${read('LICENSE').trim()}\n\nFont Archivo: Copyright 2020 The Archivo Project Authors (https://github.com/Omnibus-Type/Archivo), SIL Open Font License 1.1, https://openfontlicense.org\n-->`);
html = replaceOnce(html, '<title>MicroStrata</title>', '<title>MicroStrata (offline)</title>');
html = replaceOnce(html, '<script src="https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js"></script>',
  `<script type="text/plain" id="workerSrc">${core}\n${detect}\n${worker}</script>\n<script>${jszip}</script>`);
html = replaceOnce(html, '<script src="core.js"></script>', `<script>${core}</script>`);
html = replaceOnce(html, '<script src="domains.bundle.js"></script>', `<script>${detect}</script>`);
html = replaceOnce(html, '<script src="domains.ui.js"></script>', `<script>${ui}</script>`);
html = replaceOnce(html, '<script src="app.js"></script>', `<script>${app}</script>`);

if (process.argv.includes('--check')) {
  // The version and date shown in the app are those of package.json and CHANGELOG.md
  const { version } = JSON.parse(read('package.json')), meta = n => (html.match(new RegExp(`<meta name="${n}" content="([^"]*)">`)) || [])[1];
  const date = (read('CHANGELOG.md').match(new RegExp(`^## \\[${version.replaceAll('.', '\\.')}\\] - (\\S+)`, 'm')) || [])[1];
  if (meta('imc-version') !== version || !date || meta('imc-release-date') !== date) {
    console.error(`app/index.html says ${meta('imc-version')}, ${meta('imc-release-date')} but package.json and CHANGELOG.md say ${version}, ${date}.`);
    process.exit(1);
  }
  if (!existsSync(out) || readFileSync(out, 'utf8') !== html) {
    console.error('dist/ is out of date: run "npm run build" and commit the result.');
    process.exit(1);
  }
  console.log('dist/ is up to date.');
} else {
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, html);
  console.log(`${out} (${Math.round(html.length / 1024)} KB)`);
}
