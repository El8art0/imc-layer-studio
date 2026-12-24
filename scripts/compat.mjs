// Backward compatibility: every published version from 0.2.0 makes real work, and the app in dist/ must open all of it.
// Usage: npm run compat                        (needs Chrome, and the git tags)
//        npm run compat -- --keep <folder>     (also keeps the files made by each old version)
//        npm run compat -- --app <file.html>   (tests another build of the app)
// The old versions come from their git tag, so a new release is covered as soon as it is published.
import { chromium } from 'playwright-core';
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { basename, dirname, join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const arg = name => { const i = process.argv.indexOf(name); return i < 0 ? null : process.argv[i + 1]; };
const git = (...a) => execFileSync('git', a, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26 });
const IMC = createRequire(import.meta.url)('../app/core.js');
const appFile = arg('--app') || join(root, 'dist', 'MicroStrata_offline.html');
const IMAGE = join(root, 'samples', 'reflow_10.png'), NAME = 'reflow_10.png', AGED = join(root, 'samples', 'sample3_aged_150d_125C.jpg');
const STACK = 'Compatibility stack', NOTE = 'compat note', CONDITION = 'compat condition';
const tags = git('tag', '--list', 'v*', '--sort=v:refname').split('\n').filter(t => /^v\d+\.\d+\.\d+$/.test(t) && t !== 'v0.1.0');
if (!tags.includes('v0.3.0') || !tags.includes('v0.4.0')) throw new Error('Git tags are missing: run "git fetch --tags" first');
// The version being prepared is checked against its own work too, so that a problem shows before it is published, not after.
// 0.6.0 and 0.6.1 were never released, so they have no tag: these commits hold them.
const UNTAGGED = { 'v0.6.0': 'cd79c5a980c893b28810d9e913878bd0fd397b44', 'v0.6.1': '800c0fa58c2ee9ad38f3a35d5c78bf42e1e279a3' };
const ref = tag => tags.tagged.has(tag) ? `refs/tags/${tag}` : UNTAGGED[tag];
tags.tagged = new Set(tags); for (const t of Object.keys(UNTAGGED)) if (!tags.includes(t)) tags.push(t);
const next = 'v' + JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version; if (!tags.includes(next)) tags.push(next);

// The file had another name up to 0.6.1
const offline = tag => 'dist/' + git('ls-tree', '--name-only', ref(tag), 'dist/').split('\n').map(f => f.replace('dist/', '')).find(f => /_offline\.html$/.test(f));

const pages = { '/new': readFileSync(appFile, 'utf8') };   // same origin, so the browser storage is shared as in real use
const server = createServer((q, s) => { s.setHeader('content-type', 'text/html; charset=utf-8'); s.end(pages[q.url] || ''); });
await new Promise(r => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch({ channel: 'chrome' });

// Each version is tested on its own, with its own report
function report() {
  const lines = [], r = { lines, failed: 0, log: t => lines.push(t) };
  r.check = (what, ok, detail = '') => { if (!ok) r.failed++; r.log(`  ${ok ? 'ok  ' : 'FAIL'} ${what}${ok ? '' : ' ' + detail}`); };
  r.same = (what, got, want) => r.check(what, isDeepStrictEqual(got, want), `\n       expected ${JSON.stringify(want)}\n       got      ${JSON.stringify(got)}`);
  r.step = async (title, f) => { r.log(' ' + title); try { await f(); } catch (e) { r.check('step completed', false, String(e.message).split('\n')[0]); } };
  return r;
}

// ---- driving the app. The main folder is a folder in the browser's private file system.
async function newContext() {
  const c = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  await c.route('**/*', r => r.request().url().startsWith(url) ? r.continue() : r.abort());
  await c.addInitScript(() => { window.showDirectoryPicker = async () => (await navigator.storage.getDirectory()).getDirectoryHandle('main', { create: true }); });
  return c;
}
async function start(context, path, r) {
  const p = await context.newPage(); p.setDefaultTimeout(30000);
  p.on('pageerror', e => r.check('no error in the page', false, e.message));
  p.on('dialog', d => d.accept());
  await p.goto(url + path, { waitUntil: 'load' }); return p;
}
// Since 0.6.1 Compile is a full screen of its own, which hides the side panel: go back to Analyse before another tab
const tab = async (p, t) => { if (t !== 'comp' && await p.locator('#modeSeg [data-m=an]:not(.on)').count()) await p.click('#modeSeg [data-m=an]'); await p.click(`#tabs [data-tab=${t}]`); };
const measured = async p => { await p.waitForFunction(() => /\d\.\d\d/.test(document.querySelector('#rt').innerText) && /Done/.test(document.querySelector('#stState').textContent)); await p.waitForTimeout(1200); };
// "weak N %" (since 0.6.0) and "thin" (since 0.6.2) are warnings next to the layer name, not values: the thicknesses themselves must be equal
const values = p => p.$$eval('#rt tbody tr', rows => rows.map(r => r.innerText.replace(/\s+/g, ' ').replace(/ weak \d+ %/, '').replace(/ thin\b/, '').trim()));
// Since 0.6.2 the app asks for the domain when images are opened
const openImage = async (p, image = IMAGE) => { await p.setInputFiles('#fileIn', image); if (await p.locator('#domModal').count()) await p.click('#domBtns [data-d=soldering]'); await measured(p); };
const stackName = p => p.$eval('#stackSel', s => s.selectedOptions[0].textContent);
const stored = (p, key) => p.evaluate(k => JSON.parse(localStorage.getItem(k)), key);
async function work(p, has) { // what the user sees of the work on the open image
  return { values: await values(p), stack: await stackName(p), corrections: /(\d+|no) correction/.exec(await p.innerText('#resMeta'))[1],
    annotations: await p.textContent('#annCount'), condition: await p.inputValue('#cond'), validated: await p.isChecked('#reviewed'),
    ...(has.condition ? { test: await p.$$eval('#tcType, [data-tc=reflow] [data-k]', e => e.map(x => x.value)), sample: await p.inputValue('#sample') } : {}),
    ...(has.sn ? { sn: await p.inputValue('#sn') } : {}),
    ...(has.domain ? { domain: await p.inputValue('#domSel') } : {}), ...(has.pre ? { pre: [await p.isChecked('#preOn'), await p.inputValue('#preBright')] } : {}),
    ...(has.note ? { note: await p.inputValue('[data-k=note]') } : {}) };
}
async function download(p, button, dir) { // since 0.6.0, exports go to exports/ in the main folder when there is one
  const wait = p.waitForEvent('download').catch(() => null); await p.click(button);
  const saved = p.waitForFunction(() => /^Saved in .*\/exports\/(.+)$/.exec(document.querySelector('#toast')?.textContent || '')?.[1]).then(h => h.jsonValue()).catch(() => null);
  const d = await Promise.race([wait, saved]);
  if (typeof d === 'string') { await p.evaluate(() => { document.querySelector('#toast').textContent = ''; }); const path = join(dir, d); writeFileSync(path, Buffer.from((await readMain(p))['exports/' + d], 'base64')); return path; }
  const path = join(dir, d.suggestedFilename()); await d.saveAs(path); return path;
}
async function addStack(p, file) { await tab(p, 'setup'); await p.setInputFiles('#stackIn', file); await p.waitForSelector('#edSave', { state: 'visible' }); await p.click('#edSave'); await p.waitForTimeout(300); }
const readMain = async p => { for (let i = 0; ; i++) try { return await readMainOnce(p); } catch (e) { if (i === 4 || !/NotReadable|NotFound/.test(e.message)) throw e; await p.waitForTimeout(500); } }; // the app may be writing a file
const readMainOnce = p => p.evaluate(async () => {
  const out = {}, walk = async (d, n) => { for await (const [k, h] of d.entries()) if (h.kind === 'directory') await walk(h, n + k + '/'); else { const b = new Uint8Array(await (await h.getFile()).arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); out[n + k] = btoa(s); } };
  await walk(await (await navigator.storage.getDirectory()).getDirectoryHandle('main'), ''); return out;
});
const writeMain = (p, files) => p.evaluate(async files => {
  const main = await (await navigator.storage.getDirectory()).getDirectoryHandle('main', { create: true });
  for (const [path, data] of Object.entries(files)) { const parts = path.split('/'); let d = main; for (const x of parts.slice(0, -1)) d = await d.getDirectoryHandle(x, { create: true });
    const w = await (await d.getFileHandle(parts.at(-1), { create: true })).createWritable(); await w.write(Uint8Array.from(atob(data), c => c.charCodeAt(0))); await w.close(); }
}, files);
async function openFromLibrary(p, name = NAME) { await tab(p, 'lib'); await p.locator('.lib', { hasText: name }).locator('[data-a=open]').click(); await measured(p); }

// ---- 1. an old version makes the work
async function makeWork(p, dir) {
  const has = { library: await p.locator('#tab-lib').count() > 0, compile: await p.locator('#tab-comp').count() > 0, condition: await p.locator('#tcType').count() > 0, note: await p.locator('[data-k=note]').count() > 0, sn: await p.locator('#sn').count() > 0,
    domain: await p.locator('#domSel').count() > 0, pre: await p.locator('#preOn').count() > 0 };
  const stackFile = join(dir, 'to_import.imcstack'), s = IMC.stackReflow(); s.name = STACK; writeFileSync(stackFile, IMC.stackToText(s)); await addStack(p, stackFile);
  if (has.library) { await tab(p, 'lib'); await p.click('#libChoose'); }
  await openImage(p);
  if (has.pre) { await tab(p, 'setup'); await p.check('#preOn'); await p.locator('#preBright').fill('10'); await p.waitForTimeout(1500); await measured(p); }
  await tab(p, 'view'); await p.locator('#lineW').fill('3');
  const box = await p.locator('#stage').boundingBox(), at = (x, y) => [box.x + box.width * x, box.y + box.height * y];
  await tab(p, 'fix'); await p.locator('#pickLines input').first().check(); await p.click('#toolSeg [data-t=poly]');
  for (const x of [.3, .4, .5]) { await p.mouse.click(...at(x, .6)); await p.waitForTimeout(350); }
  await p.keyboard.press('Enter'); await p.waitForTimeout(300); await p.click('#asDrawnBtn'); await p.waitForTimeout(500); await measured(p);
  if (await p.locator('#brushR').count()) { await p.locator('#brushR').fill('3'); await p.click('#toolSeg [data-t=brush]'); await p.mouse.move(...at(.6, .6)); await p.mouse.down(); await p.mouse.move(...at(.7, .6), { steps: 5 }); await p.mouse.up(); await p.waitForTimeout(500); await measured(p); }
  if (await p.locator('#autoContBtn').count()) { // a line that turns back
    await p.click('#toolSeg [data-t=free]'); await p.mouse.move(...at(.1, .68)); await p.mouse.down(); for (const q of [[.2, .62], [.16, .59], [.26, .62], [.28, .68]]) await p.mouse.move(...at(...q), { steps: 5 }); await p.mouse.up();
    await p.click('#asDrawnBtn'); await p.waitForTimeout(500); await measured(p); }
  await p.click('#annBtn'); await p.click('#annSeg [data-t=a-bar]'); await p.mouse.click(...at(.7, .8));
  if (has.condition) { await tab(p, 'setup'); await p.selectOption('#tcType', 'reflow'); await p.fill('[data-k=n]', '10'); await p.fill('[data-k=peak]', '260'); await p.locator('[data-k=peak]').blur(); if (has.note) { await p.fill('[data-k=note]', NOTE); await p.locator('[data-k=note]').blur(); } await tab(p, has.sn ? 'setup' : 'save'); await p.fill('#sample', 'sample A'); await p.locator('#sample').blur(); if (has.sn) { await p.fill('#sn', '2'); await p.locator('#sn').blur(); } }
  await tab(p, 'save'); await p.fill('#cond', CONDITION); await p.locator('#cond').blur(); await p.check('#reviewed');
  if (has.compile) { await tab(p, 'comp'); await p.waitForSelector('.cps'); await p.fill('#cp_title', NOTE); await p.click('#cpAllOpen'); await p.waitForTimeout(400);
    await p.fill('.cps [data-f=label]', 'R10'); await p.fill('.cps [data-f=x]', '10'); await p.fill('.cps [data-f=notes]', NOTE); await p.locator('.cps [data-f=notes]').blur(); }
  await p.waitForTimeout(2000);
  const files = {}; await tab(p, 'save');
  files.stack = await download(p, '#saveStack', dir); files.settings = await download(p, '#saveSet', dir); files.training = await download(p, '#trainBtn', dir);
  files.annotations = await download(p, '#annSave', dir);
  if (has.library) { files.work = await download(p, '#wkExport', dir); await p.click('#saveAll'); await p.waitForTimeout(3000); }
  return { has, files, before: await work(p, has), main: has.library ? await readMain(p) : null };
}

// ---- 2. the app in dist/ opens it
async function openWork(tag, old, r) {
  const { has, files, before } = old, { same, check } = r;
  const fresh = async f => { const c = await newContext(); try { await f(await start(c, 'new', r)); } finally { await c.close(); } };
  const sliceKept = async p => { await tab(p, 'comp'); await p.waitForSelector('.cps'); same('slice of the series', await p.evaluate(() => ['on', 'label', 'x', 'notes'].map(f => { const e = document.querySelector(`.cps [data-f=${f}]`); return f === 'on' ? e.checked : e.value; })), [true, 'R10', '10', NOTE]); };

  await r.step(`${tag}: same browser, after the update`, async () => {
    const p = await start(old.context, 'new', r);
    same('chosen stack', await stackName(p), STACK); same('line width', await p.inputValue('#lineW'), '3');
    if (has.library) { await openFromLibrary(p); same('work restored from the library', await work(p, has), before); }
    if (has.compile) { await sliceKept(p); same('report title', await p.inputValue('#cp_title'), NOTE); }
  });
  if (has.library) {
    await r.step(`${tag}: new browser, old main folder`, () => fresh(async p => {
      await writeMain(p, old.main); await tab(p, 'lib'); await p.click('#libChoose'); await p.waitForSelector('.lib');
      await openFromLibrary(p); same('work restored from the folder', await work(p, has), before); if (has.compile) await sliceKept(p);
      await p.waitForTimeout(1500); const now = await readMain(p), images = o => [...new Set(Object.keys(o).map(k => /^(library\/)?reflow_10[^/]*(?=\/)/.exec(k)?.[0]).filter(Boolean))].sort(); // in library/ since 0.6.1, at the root before
      check('the version made an image folder', images(old.main).length === 1); same('no second folder for the image', images(now), images(old.main));
      same('no old file removed', Object.keys(old.main).filter(k => !(k in now)), []);
    }));
    await r.step(`${tag}: new browser, old main folder, image opened from the PC`, () => fresh(async p => {
      await writeMain(p, old.main); await tab(p, 'lib'); await p.click('#libChoose'); await p.waitForSelector('.lib');
      await openImage(p); same('work of the folder restored, not overwritten', await work(p, has), before);
    }));
    await r.step(`${tag}: new browser, old .imcwork file`, () => fresh(async p => {
      await p.setInputFiles('#wkIn', files.work); await p.waitForTimeout(800);
      await openImage(p); same('work restored from the file', await work(p, has), before);
    }));
  }
  await r.step(`${tag}: new browser, old exported files`, () => fresh(async p => {
    await addStack(p, files.stack); same('stack file', await stackName(p), STACK);
    await tab(p, 'save'); await p.setInputFiles('#setIn', files.settings); await p.waitForTimeout(500);
    const want = JSON.parse(readFileSync(files.settings, 'utf8')).params, got = await stored(p, 'imc.params'); same('settings file', Object.fromEntries(Object.keys(want).map(k => [k, got[k]])), want);
    await openImage(p); await p.setInputFiles('#annIn', files.annotations); await p.waitForTimeout(400);
    same('annotation file', await p.textContent('#annCount'), before.annotations);
    const map = join(dirname(files.training), 'labels.png'); writeFileSync(map, execFileSync('unzip', ['-p', files.training, 'labels/*.png'], { maxBuffer: 1 << 26 }));
    await p.locator('#cmSnap').setChecked(false); await p.setInputFiles('#cmIn', map); await p.waitForTimeout(500); await measured(p);
    const num = v => v.map(x => +/(\d+\.\d+)/.exec(x)[1]), a = num(await values(p)), b = num(before.values);
    check('training class map gives the same thicknesses (0.05 µm)', a.length === b.length && a.every((x, i) => Math.abs(x - b[i]) <= 0.05), `${a} instead of ${b}`);
  }));
  await r.step(`${tag}: new browser, old training zip from another person`, () => fresh(async p => {
    await tab(p, 'lib'); await p.click('#libChoose'); await p.waitForTimeout(500); // since 0.6.2 the library lists the main folder only
    await p.setInputFiles('#contribIn', files.training); await openFromLibrary(p, /reflow_10(_[0-9a-f]{8})?\.png/); const now = await work(p, {});
    const num = v => v.map(x => +/(\d+\.\d+)/.exec(x)[1]), a = num(now.values), b = num(before.values);
    check('same thicknesses (0.05 µm)', a.length === b.length && a.every((x, i) => Math.abs(x - b[i]) <= 0.05), `${a} instead of ${b}`);
    same('condition', now.condition, before.condition); same('not validated yet', now.validated, false);
  }));
}

// ---- 3. work measured with a built-in stack keeps that stack, whatever the default becomes
async function builtInStack(tag, r, stack, image, dir) {
  const c = await newContext(), id = p => p.inputValue('#stackSel');
  try {
    const p = await start(c, tag, r); if (!await p.locator('#tab-lib').count()) return;
    await tab(p, 'lib'); await p.click('#libChoose'); await tab(p, 'setup'); await p.selectOption('#stackSel', stack); await openImage(p, image);
    const before = { id: await id(p), values: await values(p) }; await p.waitForTimeout(2000);
    const zip = await p.locator('#trainBtn').count() ? (await tab(p, 'save'), await download(p, '#trainBtn', dir)) : null; await p.close();
    const q = await start(c, 'new', r); await openFromLibrary(q, basename(image)); r.same('same stack and values', { id: await id(q), values: await values(q) }, before);
    if (zip) { // the training zip, opened by another person
      const c2 = await newContext(); try {
        const t = await start(c2, 'new', r); await tab(t, 'lib'); await t.click('#libChoose'); await t.waitForTimeout(500);
        await t.setInputFiles('#contribIn', zip); await openFromLibrary(t, new RegExp(basename(image).replace(/\.\w+$/, ''))); const num = v => v.map(x => +/(\d+\.\d+)/.exec(x)[1]), a = num(await values(t)), b = num(before.values);
        r.check('training zip: same thicknesses (0.05 µm)', a.length === b.length && a.every((x, i) => Math.abs(x - b[i]) <= 0.05), `${a} instead of ${b}, stack ${await id(t)}`);
      } finally { await c2.close(); } }
  } finally { await c.close(); }
}

const keep = arg('--keep'), folder = keep || mkdtempSync(join(tmpdir(), 'imc-compat-'));
async function testVersion(tag) {
  const r = report(), dir = join(folder, tag); mkdirSync(dir, { recursive: true });
  pages['/' + tag] = tag === next ? readFileSync(appFile, 'utf8') : git('show', `${ref(tag)}:${offline(tag)}`);
  const context = await newContext();
  await r.step(`${tag}: making work with this version`, async () => {
    const page = await start(context, tag, r), old = await makeWork(page, dir); await page.close(); old.context = context;
    if (keep && old.main) for (const [k, v] of Object.entries(old.main)) { const f = join(dir, 'main_folder', k); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, Buffer.from(v, 'base64')); }
    await openWork(tag, old, r);
  });
  await r.step(`${tag}: built-in reflow stack`, () => builtInStack(tag, r, 'reflow', IMAGE, dir));
  await r.step(`${tag}: built-in sample 3 stack`, () => builtInStack(tag, r, 'builtin-sample3', AGED, dir));
  await context.close(); console.log(r.lines.join('\n')); return r.failed;
}
let failed = 0;
try { // three versions at a time
  const todo = [...tags]; await Promise.all([1, 2, 3].map(async () => { while (todo.length) { const n = await testVersion(todo.shift()); failed += n; } }));
} finally { await browser.close(); server.close(); if (!keep) rmSync(folder, { recursive: true, force: true }); }
console.log(failed ? `${failed} check(s) failed: this version does not open everything made by the earlier ones.` : `Work made by ${tags.join(', ')} opens correctly.`);
process.exit(failed ? 1 : 0);
