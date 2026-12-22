// Prepares the downloads in build/: the app, IMC_layer_studio_vX.Y.Z.html, and the folder of the sample pack, IMC_layer_studio_samples/.
// Usage: node scripts/package-release.mjs
// The sample pack has its own version, in the title of samples/README.md.
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, readdirSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..'), build = join(root, 'build'), pack = join(build, 'IMC_layer_studio_samples');
const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')), app = join(build, `IMC_layer_studio_v${version}.html`);
// Windows line ends and BOM, for Notepad
const writeText = (file, text) => writeFileSync(join(pack, file), '\ufeff' + text.replace(/\r?\n/g, '\r\n'));

rmSync(build, { recursive: true, force: true }); mkdirSync(pack, { recursive: true });
copyFileSync(join(root, 'dist', 'IMC_layer_studio_offline.html'), app);

const samplesText = readFileSync(join(root, 'samples', 'README.md'), 'utf8');
writeFileSync(join(build, 'samples_version'), /^# .*\b(v\d+)$/m.exec(samplesText)[1]);
writeText('LICENSE.txt', readFileSync(join(root, 'LICENSE'), 'utf8'));
writeText('README.txt', samplesText.replace(/^\[Download.*\n\n/m, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/[*`]/g, ''));
for (const f of readdirSync(join(root, 'samples'))) if (f !== 'README.md') copyFileSync(join(root, 'samples', f), join(pack, f));
console.log(app); console.log(pack);
