// Prépare le dossier du zip de release : build/IMC_layer_studio/
// Usage : node scripts/package-release.mjs   puis   (cd build && zip -r IMC_layer_studio.zip IMC_layer_studio)
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, readdirSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'build', 'IMC_layer_studio');
const IMC = createRequire(import.meta.url)('../app/core.js');
const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
// Fins de ligne Windows et BOM, pour le Bloc-notes
const writeText = (path, text) => writeFileSync(join(out, path), '\ufeff' + text.replace(/\r?\n/g, '\r\n'));

rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, 'samples'), { recursive: true });
copyFileSync(join(root, 'dist', 'IMC_layer_studio_offline.html'), join(out, 'IMC_layer_studio_offline.html'));
writeText('LISEZ-MOI.txt', readFileSync(join(root, 'release', 'LISEZ-MOI.txt'), 'utf8').replace('@VERSION@', version));
writeText('LICENSE.txt', readFileSync(join(root, 'LICENSE'), 'utf8'));
for (const f of readdirSync(join(root, 'samples')))
  if (f === 'README.md') writeText('samples/LISEZ-MOI.txt', readFileSync(join(root, 'samples', f), 'utf8').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/[*`]/g, ''));
  else copyFileSync(join(root, 'samples', f), join(out, 'samples', f));

const keep = {
  results: 'Résultats par image : ..._IMC_results.zip, ..._thickness.csv, ..._annotated.png',
  series: 'Tableau de toutes les images ouvertes : IMC_series.csv',
  stacks: 'Piles de couches (.imcstack), à charger avec « Import file... » dans 1 Set up. Même format que le panneau Fiji.',
  annotations_settings: 'Calques d\'annotations (..._annotations.json) et réglages (IMC_settings.json)',
  training: 'Données d\'entraînement : ..._training.zip'
};
for (const [dir, text] of Object.entries(keep)) { mkdirSync(join(out, 'exports', dir), { recursive: true }); writeText(`exports/${dir}/LISEZ-MOI.txt`, text + '\n'); }
writeFileSync(join(out, 'exports/stacks/reflow_series.imcstack'), IMC.stackToText(IMC.stackReflow()));
writeFileSync(join(out, 'exports/stacks/7_layers_general_methods.imcstack'), IMC.stackToText(IMC.stackSample3Generic()));
console.log(out);
