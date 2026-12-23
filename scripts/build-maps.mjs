// Draws the two maps in docs/images/: app_map.svg (the app and its development) and code_map.svg (the source files).
// Usage: node scripts/build-maps.mjs          (writes the files)
//        node scripts/build-maps.mjs --check  (fails if they are out of date)
// At each release: update STEPS and HISTORY below, then run it again.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));

// ---- what the app map says. State: 'done' (available) or 'dev' (in development)
const STEPS = {
  image: ['Image', ['PNG or JPG, stays', 'on your PC'], 'done'],
  setup: ['1  Set up', ['domain, stack, scale,', 'levelling, U-Net model'], 'done'],
  view: ['2  View', ['phases, false colour,', 'edges'], 'done'],
  fix: ['3  Fix lines', ['redraw or shape a', 'line, check by hand'], 'done'],
  save: ['4  Save', ['thicknesses, series', 'table, CSV, PNG, zip'], 'done'],
  stacks: ['Stack editor', ['your layers, or an', 'example to start from'], 'done'],
  notes: ['Annotations', ['text, arrows, shapes,', 'scale bar'], 'done'],
  training: ['Training data', ['validated images,', 'to train a U-Net'], 'done'],
  library: ['Library', ['one folder per image,', 'sort, group, reopen'], 'done'],
  compile: ['Compile', ['several images, with', 'the condition of each'], 'done'],
  report: ['Report', ['charts and growth', 'across the series'], 'done']
};
const HISTORY = [
  ['Web app', 'v0.1.0', ['from our Fiji', '(ImageJ) panel'], 'done'],
  ['Annotations', 'v0.2.0', ['sample images,', 'first release zip'], 'done'],
  ['Library', 'v0.3.0', ['saved work, one', 'folder per image'], 'done'],
  ['Compile', 'v0.4.0', ['a report from', 'several images'], 'done'],
  ['U-Net', 'v0.5.0', ['your own model,', 'validated images'], 'done'],
  ['Contours', 'v0.6.0', ['undercuts, Shape', 'tool, outliers'], 'done'],
  ['Full screens', 'v0.6.1', ['library table,', 'Compile, SN'], 'done'],
  ['Domains', 'v0.6.2', ['crimp, new name', 'MicroStrata'], 'done']
];
const latest = HISTORY.filter(h => h[3] === 'done').at(-1)[1];
if (latest !== 'v' + version) throw new Error(`HISTORY ends at ${latest} but package.json says ${version}: update scripts/build-maps.mjs`);

// ---- drawing helpers
const BG = '#141518', PANEL = '#1d1f24', TEXT = '#ffffff', SOFT = '#c9ccd2', LINE = '#8b9099';
const STATE = { done: ['#4cc26e', 'Available'], dev: ['#f0c419', 'In development'] };
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const text = (x, y, s, o = {}) => `<text x="${x}" y="${y}" font-size="${o.size || 17}" fill="${o.fill || SOFT}"${o.bold ? ' font-weight="700"' : ''}${o.anchor ? ` text-anchor="${o.anchor}"` : ''}${o.mono ? ` font-family="Consolas, 'SF Mono', Menlo, monospace"` : ''}>${esc(s)}</text>`;
const rect = (x, y, w, h, o = {}) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${o.r ?? 10}" fill="${o.fill || PANEL}"${o.stroke ? ` stroke="${o.stroke}" stroke-width="${o.sw || 2}"` : ''}${o.dash ? ' stroke-dasharray="8 6"' : ''}/>`;
const arrow = (d, o = {}) => `<path d="${d}" fill="none" stroke="${LINE}" stroke-width="2.5" marker-end="url(#a)"${o.both ? ' marker-start="url(#a)"' : ''}/>`;
const page = (w, h, label, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(label)}">
<defs><marker id="a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10z" fill="${LINE}"/></marker></defs>
<g font-family="Archivo, 'Segoe UI', Helvetica, Arial, sans-serif">
${rect(0, 0, w, h, { fill: BG, r: 18 })}
${body.join('\n')}
</g>
</svg>
`;

function appMap() {
  const W = 200, H = 104, X = i => 30 + i * 235, out = [];
  const box = (x, y, [title, lines, state]) => out.push(rect(x, y, W, H, { stroke: STATE[state][0], dash: state === 'dev' }),
    text(x + 16, y + 34, title, { size: 21, bold: true, fill: TEXT }), ...lines.map((l, i) => text(x + 16, y + 62 + i * 22, l, { size: 16.5 })));
  const A = 84, B = 236, C = 388, mid = W / 2;
  out.push(text(30, 48, 'The app', { size: 27, bold: true, fill: TEXT }));
  box(X(1), A, STEPS.stacks); box(X(2), A, STEPS.notes); box(X(4), A, STEPS.training);
  ['image', 'setup', 'view', 'fix', 'save'].forEach((k, i) => { box(X(i), B, STEPS[k]); if (i) out.push(arrow(`M${X(i - 1) + W + 3} ${B + H / 2} H${X(i) - 4}`)); });
  box(X(4), C, STEPS.library); box(X(3), C, STEPS.compile); box(X(2), C, STEPS.report);
  for (const i of [1, 2]) out.push(arrow(`M${X(i) + mid} ${A + H + 3} V${B - 4}`));
  out.push(arrow(`M${X(4) + mid} ${B + H + 3} V${C - 4}`), arrow(`M${X(4) + mid} ${B - 3} V${A + H + 4}`));
  for (const i of [4, 3]) out.push(arrow(`M${X(i) - 3} ${C + H / 2} H${X(i - 1) + W + 4}`));
  const used = [...Object.values(STEPS), ...HISTORY].map(s => s.at(-1));
  Object.entries(STATE).filter(([k]) => used.includes(k)).map(([, v]) => v).forEach(([c, label], i) => out.push(rect(32, C + 20 + i * 38, 34, 22, { stroke: c, dash: i === 1, r: 5 }), text(80, C + 37 + i * 38, label, { size: 18, fill: TEXT })));
  // development
  const D = 592, X2 = i => 30 + i * Math.min(235, 1170 / HISTORY.length);
  out.push(`<path d="M30 530 H1170" stroke="#34373e" stroke-width="2"/>`, text(30, D - 14, 'Its development', { size: 27, bold: true, fill: TEXT }));
  HISTORY.forEach(([name, ver, lines, state], i) => { const x = X2(i) + 12, y = D + 34, c = STATE[state][0];
    if (i) out.push(`<path d="M${X2(i - 1) + 24} ${y} H${x - 12}" stroke="${c}" stroke-width="4"${state === 'dev' ? ' stroke-dasharray="8 6"' : ''}/>`);
    out.push(`<circle cx="${x}" cy="${y}" r="11" fill="${state === 'dev' ? BG : c}" stroke="${c}" stroke-width="4"/>`,
      text(X2(i), y + 44, name, { size: 21, bold: true, fill: TEXT }), text(X2(i), y + 69, ver, { size: 17, bold: true, fill: c }), ...lines.map((l, j) => text(X2(i), y + 95 + j * 22, l, { size: 16.5 }))); });
  return page(1200, 774, `Map of MicroStrata ${version}: from image to series report, and version history`, out);
}

function codeMap() {
  const out = [], PAGE = '#3aa9e8', WORK = '#b67be0', KEEP = '#e07a4f', TOOL = '#8b9099';
  const zone = (x, y, w, h, title, c) => out.push(rect(x, y, w, h, { stroke: c, fill: BG, r: 14 }), text(x + 18, y + 32, title, { size: 20, bold: true, fill: c }));
  const file = (x, y, w, h, name, lines) => out.push(rect(x, y, w, h), text(x + 14, y + 28, name, { size: 18, bold: true, fill: TEXT, mono: true }), ...lines.map((l, i) => text(x + 14, y + 52 + i * 21, l, { size: 16 })));
  const part = (x, y, w, name, line, h = 66) => out.push(rect(x, y, w, h, { fill: '#2a2d34', r: 7 }), text(x + 12, y + 27, name, { size: 17, bold: true, fill: TEXT }), text(x + 12, y + 50, line, { size: 15.5 }));
  out.push(text(30, 48, 'The code', { size: 27, bold: true, fill: TEXT }), text(1170, 48, `v${version}, files in app/`, { anchor: 'end', size: 18 }));

  // page
  zone(30, 74, 590, 526, 'The page: what you see and click', PAGE);
  file(48, 122, 268, 66, 'index.html', ['tabs, buttons and styles']); file(334, 122, 268, 66, 'domains/', ['a module for each domain']);
  out.push(rect(48, 202, 554, 382), text(62, 230, 'app.js', { size: 18, bold: true, fill: TEXT, mono: true }), text(136, 230, 'the interface', { size: 16 }));
  [['Images', 'open, decode, SHA-1'], ['Layer stacks', 'choose, edit, import'], ['Detection', 'automatic or U-Net'], ['Fix lines', 'corrections, spot checks'],
    ['Views and drawing', 'image, maps, lines, zoom'], ['Annotations', 'a separate layer'], ['Results and exports', 'tables, files, training data'], ['Saved work and library', 'save, recognise, reopen'], ['Compile', 'choose the slices, fit the trend, write the Word and HTML report']]
    .forEach(([n, l], i) => part(62 + (i % 2) * 268, 246 + (i >> 1) * 66, i === 8 ? 526 : 258, n, l, 58));

  // worker
  zone(810, 74, 360, 526, 'The worker: calculates', WORK);
  file(828, 122, 324, 88, 'worker.js', ['receives requests, keeps the', 'pixels and the last result']);
  out.push(arrow('M990 213 V228'));
  out.push(rect(828, 232, 324, 352), text(842, 260, 'core.js', { size: 18, bold: true, fill: TEXT, mono: true }), text(926, 260, 'the measurement', { size: 16 }));
  [['Image preparation', 'scale bar, levelling, smoothing'], ['Built-in detector', 'analyse(): sample 3 stack'], ['General detector', 'analyseStack(): your stacks'], ['Map images', 'phases, false colour, edges'], ['U-Net engine', 'unetRun(): runs an .onnx model']]
    .forEach(([n, l], i) => part(842, 272 + i * 62, 296, n, l, 57));

  // messages
  out.push(text(715, 268, 'pixels, stack,', { anchor: 'middle' }), text(715, 290, 'scale, corrections', { anchor: 'middle' }), arrow('M624 308 H805'));
  out.push(arrow('M806 372 H625'), text(715, 400, 'lines, thicknesses,', { anchor: 'middle' }), text(715, 422, 'map images', { anchor: 'middle' }));

  // storage
  out.push(arrow('M325 604 V646', { both: true }), text(342, 631, 'save and restore'));
  zone(30, 650, 1140, 162, 'Where the data stays: in your browser and on your PC', KEEP);
  [['localStorage', ['your stacks, display', 'and detection settings']], ['IndexedDB', ['saved work, images', 'and the U-Net model']], ['Main folder', ['images, reports, models', 'and training data']], ['Downloads', ['zip, CSV, PNG,', '.imcstack, .imcwork']]]
    .forEach(([n, l], i) => { const x = 48 + i * 279; out.push(rect(x, 698, 267, 98), text(x + 14, 726, n, { size: 18, bold: true, fill: TEXT }), ...l.map((s, j) => text(x + 14, 751 + j * 21, s, { size: 16 }))); });

  // build
  zone(30, 836, 1140, 142, 'From the source to the download', TOOL);
  [['app/ + vendor/', ['source files and JSZip'], 246], ['build-offline.mjs', ['puts all in one file'], 246], ['dist/', ['one offline HTML file'], 246], ['package-release.mjs', ['app file, sample pack'], 258]]
    .reduce((x, [n, l, w], i) => { file(x, 884, w, 74, n, l); if (i) out.push(arrow(`M${x - 33} 921 H${x - 4}`)); return x + w + 36; }, 48);
  return page(1200, 1002, `Map of the code of MicroStrata ${version}: page, worker, storage and build`, out);
}

let stale = false;
for (const [name, svg] of [['app_map.svg', appMap()], ['code_map.svg', codeMap()]]) {
  const path = join(root, 'docs', 'images', name);
  if (!process.argv.includes('--check')) { writeFileSync(path, svg); console.log(path); }
  else if (!existsSync(path) || readFileSync(path, 'utf8') !== svg) { console.error(`docs/images/${name} is out of date: run "npm run maps" and commit the result.`); stale = true; }
}
if (stale) process.exit(1);
