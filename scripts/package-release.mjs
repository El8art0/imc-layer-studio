// Prepares the folders of the two downloads: build/IMC_layer_studio/ (the app) and build/IMC_layer_studio_samples/ (the sample pack).
// Usage: node scripts/package-release.mjs   then   (cd build && zip -r IMC_layer_studio_vX.Y.Z.zip IMC_layer_studio)
// The sample pack has its own version, in the title of samples/README.md.
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, readdirSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'build', 'IMC_layer_studio'), pack = join(root, 'build', 'IMC_layer_studio_samples');
const IMC = createRequire(import.meta.url)('../app/core.js');
const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
// Windows line ends and BOM, for Notepad
const writeText = (path, text, folder = out) => writeFileSync(join(folder, path), '\ufeff' + text.replace(/\r?\n/g, '\r\n'));

for (const d of [out, pack]) { rmSync(d, { recursive: true, force: true }); mkdirSync(d, { recursive: true }); }
copyFileSync(join(root, 'dist', 'IMC_layer_studio_offline.html'), join(out, 'IMC_layer_studio_offline.html'));
writeText('README.txt', readFileSync(join(root, 'release', 'README.txt'), 'utf8').replace('@VERSION@', version));
for (const d of [out, pack]) writeText('LICENSE.txt', readFileSync(join(root, 'LICENSE'), 'utf8'), d);
const samplesText = readFileSync(join(root, 'samples', 'README.md'), 'utf8');
writeFileSync(join(root, 'build', 'samples_version'), /^# .*\b(v\d+)$/m.exec(samplesText)[1]);
for (const f of readdirSync(join(root, 'samples')))
  if (f === 'README.md') writeText('README.txt', samplesText.replace(/^\[Download.*\n\n/m, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/[*`]/g, ''), pack);
  else copyFileSync(join(root, 'samples', f), join(pack, f));

const keep = {
  images: 'Choose this folder with "Choose main folder..." in the Library tab. Each image then gets its own folder here.',
  series: 'Table of all open images: IMC_series.csv',
  stacks: 'Layer stacks (.imcstack). Load them with "Import file..." in 1 Set up. Same format as the Fiji panel.',
  training: 'Training data: ..._training.zip'
};
for (const [dir, text] of Object.entries(keep)) { mkdirSync(join(out, 'exports', dir), { recursive: true }); writeText(`exports/${dir}/README.txt`, text + '\n'); }
writeFileSync(join(out, 'exports/stacks/reflow_series.imcstack'), IMC.stackToText(IMC.stackReflow()));
writeFileSync(join(out, 'exports/stacks/7_layers_general_methods.imcstack'), IMC.stackToText(IMC.stackSample3Generic()));
console.log(out); console.log(pack);
