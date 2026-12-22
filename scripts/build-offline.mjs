// Assemble app/ en un seul fichier HTML qui marche sans internet : dist/IMC_layer_studio_offline.html
// Usage : node scripts/build-offline.mjs          (écrit le fichier)
//         node scripts/build-offline.mjs --check  (échoue si le fichier n'est pas à jour)
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = p => readFileSync(join(root, p), 'utf8');
const out = join(root, 'dist', 'IMC_layer_studio_offline.html');

function replaceOnce(text, from, to) {
  if (text.split(from).length !== 2) throw new Error(`Attendu exactement une fois dans index.html : ${from}`);
  return text.replace(from, () => to);
}

const core = read('app/core.js'), app = read('app/app.js'), jszip = read('vendor/jszip-3.10.1.min.js');
const worker = replaceOnce(read('app/worker.js'), "importScripts('core.js');", '');
for (const [name, src] of Object.entries({ core, app, worker, jszip }))
  if (/<\/script/i.test(src)) throw new Error(`${name} contient </script : impossible de l'intégrer tel quel`);

let html = read('app/index.html');
html = replaceOnce(html, '<title>IMC layer studio</title>', '<title>IMC layer studio (offline)</title>');
html = replaceOnce(html, '<script src="https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js"></script>',
  `<script type="text/plain" id="workerSrc">${core}\n${worker}</script>\n<script>${jszip}</script>`);
html = replaceOnce(html, '<script src="core.js"></script>', `<script>${core}</script>`);
html = replaceOnce(html, '<script src="app.js"></script>', `<script>${app}</script>`);

if (process.argv.includes('--check')) {
  if (!existsSync(out) || readFileSync(out, 'utf8') !== html) {
    console.error('dist/ n\'est pas à jour : lancer « npm run build » et ajouter le résultat au commit.');
    process.exit(1);
  }
  console.log('dist/ est à jour.');
} else {
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, html);
  console.log(`${out} (${Math.round(html.length / 1024)} Ko)`);
}
