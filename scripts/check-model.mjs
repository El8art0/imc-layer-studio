// Checks a U-Net model before it is published, and writes its card (the text of the release page).
// Usage: node scripts/check-model.mjs <folder> <tag> [out folder]     tag: model-<stack>-vN, such as model-sample3-v1
// The folder holds one .onnx file, and the .imcstack file of its layers unless it uses the built-in sample 3 stack.
import { readFileSync, readdirSync, writeFileSync, copyFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const IMC = createRequire(import.meta.url)('../app/core.js');
const SAMPLE3 = ['Al2O3', 'Ni', 'Ni_side_IMC', 'Sn_rich_alloy', 'Cu6Sn5', 'Cu3Sn', 'Cu'];
// Everything a published model may say about itself. Anything else is refused, so that no image or sample name gets out.
const ALLOWED = ['format', 'name', 'status', 'network', 'classes', 'px_per_um', 'multiple_of', 'search_um', 'stack', 'n_train', 'n_test', 'test_error_um', 'detector_error_um', 'created', 'licence',
  'domain', 'task', 'test_error_pct', 'detector_error_pct'];
const DOMAINS = ['soldering', 'crimp', 'pcb', 'adhesive', 'underfill', 'dbc', 'amb', 'custom'];
// A "layers" model finds the lines between layers, with errors in µm. A "regions" model colours areas, such as the strands of a crimp, with errors in %.
const regions = info => info.task === 'regions';

export function checkModel(bytes, stackText, tag) {
  const errors = [], need = (ok, text) => { if (!ok) errors.push(text); }, norm = s => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');
  need(/^model-[a-z0-9]+(-[a-z0-9]+)*-v[1-9]\d*$/.test(tag), `the tag "${tag}" is not like model-sample3-v1`);
  let model; try { model = IMC.parseOnnx(new Uint8Array(bytes)); } catch (e) { return { errors: [...errors, 'the app cannot read this model: ' + e.message] }; }
  const extra = Object.keys(model.meta).filter(k => k !== 'imc_unet'); need(!extra.length, 'extra metadata in the file: ' + extra.join(', '));
  let info = null; try { info = JSON.parse(model.meta.imc_unet); } catch { /* reported below */ }
  if (!info || typeof info !== 'object') return { errors: [...errors, 'the model does not describe itself (imc_unet metadata)'] };
  const unknown = Object.keys(info).filter(k => !ALLOWED.includes(k)); need(!unknown.length, 'fields that must not be published: ' + unknown.join(', '));
  const hit = Buffer.from(bytes).toString('latin1').match(/[\w-]{3,}\.(png|jpe?g|tiff?|bmp)\b|[A-Z]:\\\w{2,}|\/(home|Users|mnt)\/\w{2,}/i); need(!hit, `an image name or a folder is written in the file: ${hit && hit[0]}`);
  const classes = Array.isArray(info.classes) ? info.classes : []; need(classes.length === model.nOut, `${classes.length} class names for ${model.nOut} classes`);
  need(info.domain == null || DOMAINS.includes(info.domain), `unknown domain: ${info.domain}`); need(info.task == null || info.task === 'layers' || info.task === 'regions', `unknown task: ${info.task}`);
  for (const k of ['test_error_pct', 'detector_error_pct']) need(info[k] == null || (number(info[k]) && info[k] >= 0 && info[k] <= 100), `${k} must be a number from 0 to 100, or null`);
  if (regions(info)) { need(!stackText, 'a "regions" model has no .imcstack file'); for (const k of ['search_um', 'test_error_um', 'detector_error_um']) need(info[k] == null, `${k} must be null for a "regions" model`); }
  else if (stackText) { const layers = IMC.parseStack(stackText).layers; need(layers.length === classes.length && layers.every((l, i) => norm(l.name) === norm(classes[i])), 'the layers of the .imcstack file are not the classes of the model'); }
  else need(classes.length === 7 && SAMPLE3.every((c, i) => norm(c) === norm(classes[i])), 'the .imcstack file is missing (only the sample 3 stack is built in)');
  const s = info.search_um; need(s == null || (Array.isArray(s) && s.length === model.nOut - 1 && s.every(x => x === null || number(x))), 'search_um must be a list with one number or null per boundary');
  need(info.multiple_of == null || Number.isInteger(info.multiple_of), 'multiple_of must be a whole number');
  need(+info.px_per_um > 0, 'the scale (px_per_um) is missing'); need(+info.n_train > 0, 'the number of training images (n_train) is missing');
  return { errors, info, model };
}

const number = x => typeof x === 'number' && isFinite(x);
// Accuracy never blocks a model: Nicolas decides. Every weak point is written on the card instead.
export function warnings(info) {
  const pct = regions(info), e = pct ? info.test_error_pct : info.test_error_um, d = pct ? info.detector_error_pct : info.detector_error_um, unit = pct ? '%' : 'µm', n = +info.n_test || 0, w = [];
  if (info.status === 'trial') w.push('This is a trial model.');
  if (!number(e)) w.push('Its error has not been measured on images it has never seen.');
  else if (!number(d)) w.push('It has not been compared with the automatic detection.');
  else if (e >= d) w.push(`It is not more accurate than the automatic detection (${e.toFixed(2)} ${unit} against ${d.toFixed(2)} ${unit}).`);
  if (n < 3) w.push(n ? `It was tested on only ${n} image${n === 1 ? '' : 's'}.` : 'It was not tested on separate images.');
  return w;
}

export function card(info, tag, file, sha256, stackFile) {
  const pct = regions(info), err = x => number(x) ? x.toFixed(2) + (pct ? ' %' : ' µm') : 'not measured', weak = warnings(info);
  const needs = pct ? `, in a version that has the ${info.domain || 'matching'} domain` : ' 0.5.0 or later';
  return `A U-Net model for [IMC layer studio](https://github.com/El8art0/imc-layer-studio/releases/latest)${needs}. This is not a new version of the app.
${weak.length ? '\n> [!WARNING]\n' + weak.map(x => '> - ' + x).join('\n') + '\n' : ''}
| | |
|---|---|
${info.domain ? `| Domain | ${info.domain} |\n` : ''}| ${pct ? 'Regions' : 'Layers, top to bottom'} | ${info.classes.join(', ')} |
| Error on images it has never seen | **${err(pct ? info.test_error_pct : info.test_error_um)}** (automatic detection: ${err(pct ? info.detector_error_pct : info.detector_error_um)}) |
| Images | ${info.n_train} for training, ${+info.n_test || 0} for the test |
| Scale | ${info.px_per_um} px/µm (the app resizes your image by itself) |${info.network ? `\n| Network | ${info.network} |` : ''}

**Use it**: under **Assets**, download \`${file}\`${stackFile ? ` and \`${stackFile}\` (import it as a layer stack in **1 Set up**)` : ''}. Put the model in the \`models\` folder of your main folder, or load it in **1 Set up** with **Detection method: U-Net model**. See [U-Net detection](https://github.com/El8art0/imc-layer-studio/wiki/U-Net-detection).

Check every ${pct ? 'region' : 'line'}: your images may give a different error.

SHA-256 of the model: \`${sha256}\`
`;
}

if (process.argv[1] && process.argv[1].endsWith('check-model.mjs')) {
  const [folder, tag, out] = process.argv.slice(2); if (!folder || !tag) { console.error('Usage: node scripts/check-model.mjs <folder> <tag> [out folder]'); process.exit(2); }
  const files = readdirSync(folder), onnx = files.filter(f => f.endsWith('.onnx')), stacks = files.filter(f => f.endsWith('.imcstack'));
  if (onnx.length !== 1 || stacks.length > 1) { console.error('The folder must hold one .onnx file and at most one .imcstack file.'); process.exit(1); }
  const bytes = readFileSync(join(folder, onnx[0])), { errors, info } = checkModel(bytes, stacks[0] && readFileSync(join(folder, stacks[0]), 'utf8'), tag);
  if (errors.length) { console.error('This model cannot be published:\n- ' + errors.join('\n- ')); process.exit(1); }
  const base = 'IMC_' + tag.replace(/-/g, '_'), stackFile = stacks[0] && base + '.imcstack', text = card(info, tag, base + '.onnx', createHash('sha256').update(bytes).digest('hex'), stackFile);
  if (out) { mkdirSync(out, { recursive: true }); copyFileSync(join(folder, onnx[0]), join(out, base + '.onnx')); if (stackFile) copyFileSync(join(folder, stacks[0]), join(out, stackFile)); writeFileSync(join(out, 'card.md'), text); }
  console.log(text);
}
