// Prepares the folder for the release zip: build/IMC_layer_studio/
// Usage: node scripts/package-release.mjs   then   (cd build && zip -r IMC_layer_studio.zip IMC_layer_studio)
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, readdirSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'build', 'IMC_layer_studio');
const IMC = createRequire(import.meta.url)('../app/core.js');
const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
// Windows line ends and BOM, for Notepad
const writeText = (path, text) => writeFileSync(join(out, path), '\ufeff' + text.replace(/\r?\n/g, '\r\n'));

rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, 'samples'), { recursive: true });
copyFileSync(join(root, 'dist', 'IMC_layer_studio_offline.html'), join(out, 'IMC_layer_studio_offline.html'));
writeText('README.txt', readFileSync(join(root, 'release', 'README.txt'), 'utf8').replace('@VERSION@', version));
writeText('LICENSE.txt', readFileSync(join(root, 'LICENSE'), 'utf8'));
for (const f of readdirSync(join(root, 'samples')))
  if (f === 'README.md') writeText('samples/README.txt', readFileSync(join(root, 'samples', f), 'utf8').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/[*`]/g, ''));
  else copyFileSync(join(root, 'samples', f), join(out, 'samples', f));

const keep = {
  results: 'Results per image: ..._IMC_results.zip, ..._thickness.csv, ..._annotated.png',
  series: 'Table of all open images: IMC_series.csv',
  stacks: 'Layer stacks (.imcstack). Load them with "Import file..." in 1 Set up. Same format as the Fiji panel.',
  annotations_settings: 'Annotation layers (..._annotations.json) and settings (IMC_settings.json)',
  training: 'Training data: ..._training.zip'
};
for (const [dir, text] of Object.entries(keep)) { mkdirSync(join(out, 'exports', dir), { recursive: true }); writeText(`exports/${dir}/README.txt`, text + '\n'); }
writeFileSync(join(out, 'exports/stacks/reflow_series.imcstack'), IMC.stackToText(IMC.stackReflow()));
writeFileSync(join(out, 'exports/stacks/7_layers_general_methods.imcstack'), IMC.stackToText(IMC.stackSample3Generic()));
console.log(out);
