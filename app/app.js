/* IMC layer studio – user interface. Detection runs in worker.js (core.js); images never leave the browser. */
{
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const f2 = v => (v == null || isNaN(v)) ? '–' : v.toFixed(2);
const BCOL = ['#ff0000', '#ffff00', '#ff8c00', '#ff00ff', '#00ffff', '#00c800'];
const LINE_PAL = ['#ff0000', '#ffff00', '#ff8c00', '#ff00ff', '#00ffff', '#00c800', '#3c8cff', '#ffffff', '#ffafaf', '#96ff96'];
const hex6 = n => '#' + (n & 0xffffff).toString(16).padStart(6, '0');

// ------------------------------------------------------------------ worker
let worker, reqId = 0; const pending = new Map();
const OFFLINE = !!document.getElementById('workerSrc');
async function startWorker() {
  if (OFFLINE) { worker = new Worker(URL.createObjectURL(new Blob([document.getElementById('workerSrc').textContent], { type: 'text/javascript' }))); }
  else try {
    const [c, w] = await Promise.all([fetch('core.js').then(r => r.text()), fetch('worker.js').then(r => r.text())]);
    worker = new Worker(URL.createObjectURL(new Blob([c + '\n' + w.replace("importScripts('core.js');", '')], { type: 'text/javascript' })));
  } catch (e) { worker = new Worker('worker.js'); }
  worker.onmessage = e => { const p = pending.get(e.data.id); if (p) { pending.delete(e.data.id); e.data.ok ? p.res(e.data) : p.rej(new Error(e.data.error)); } };
}
const workerReady = startWorker();
async function call(msg, tr) { await workerReady; return new Promise((res, rej) => { const id = ++reqId; pending.set(id, { res, rej }); worker.postMessage(Object.assign({ id }, msg), tr || []); }); }

// ------------------------------------------------------------------ state
const LS = { get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } } };
const st = {
  imgs: [], cur: -1, stacks: [], stackId: LS.get('imc.stackId', 'builtin-sample3'),
  params: Object.assign(IMC.defaultParams(), LS.get('imc.params', {})),
  view: Object.assign({ mode: 'image', lineW: 1, show: {}, nums: true, B: 100, C: 100, S: 100, fc: [150, 178, 176, 212], eLo: 140, eHi: 152, eSig: 2, eBands: false }, LS.get('imc.view', {})),
  barUm: 7.5, pxTyped: 0, removeGreen: true, tool: 'pan', pick: 0, draft: null, z: 1, ox: 0, oy: 0, viewCanvas: null, viewKey: '', db: null, uid: null, dl: null
};
st.view.mode = 'image';
for (const k of ['tCu', 'tNiB', 'tIMC', 'tVoid', 'tDark']) if (st.params[k] === null) st.params[k] = NaN;
const cur = () => st.imgs[st.cur];
const stack = () => st.stacks.find(s => s.id === st.stackId) || st.stacks[0];
const isCustom = () => !stack().builtin;
const saveView = () => LS.set('imc.view', st.view);
const saveParams = () => LS.set('imc.params', st.params);

// ------------------------------------------------------------------ stacks
function loadStacks() {
  const local = LS.get('imc.stacks', {});
  st.stacks = [IMC.stackSample3()];
  const ref = IMC.stackReflow(); st.stacks.push(local[ref.id] ? fromText(local[ref.id], ref.id) : ref); st.stacks[1].ready = true;
  for (const id of Object.keys(local)) if (id !== ref.id) { const s = fromText(local[id], id); if (s) st.stacks.push(s); }
  if (!st.stacks.some(s => s.id === st.stackId)) st.stackId = 'builtin-sample3';
}
function fromText(t, id) { try { const s = IMC.parseStack(t); s.id = id; return s; } catch (e) { return null; } }
async function persistStack(s, del) {
  const local = LS.get('imc.stacks', {}); if (del) delete local[s.id]; else local[s.id] = IMC.stackToText(s); LS.set('imc.stacks', local);
  if (st.db && st.uid) { try { const d = st.db.doc('data/users/' + st.uid + '/lists/stacks/' + s.id); if (del) await d.delete(); else await d.set({ text: IMC.stackToText(s) }); } catch (e) { toast('Saved in this browser only (' + e.message + ')'); } }
}
async function connectStore() {
  try {
    if (!window.claude || !window.claude.use) return;
    const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]); if (!db || !user) return;
    const uid = await user.id(); if (!uid) return; st.db = db; st.uid = uid;
    const snap = await db.collection('data/users/' + uid + '/lists/stacks').get(); if (snap.metadata && snap.metadata.fromCache && !snap.docs.length) return;
    let changed = false;
    for (const d of snap.docs) { const s = fromText(d.data().text, d.id); if (!s) continue; if (d.id === 'reflow') s.ready = true;
      const i = st.stacks.findIndex(x => x.id === d.id); if (i >= 0) st.stacks[i] = s; else st.stacks.push(s); changed = true; }
    if (changed) { if (!st.stacks.some(s => s.id === st.stackId)) st.stackId = 'builtin-sample3'; renderStackSel(); }
  } catch (e) { /* stays in this browser */ }
}
async function connectDownloads() { if (OFFLINE) { st.dl = { save: async o => { const u = URL.createObjectURL(o.data instanceof Blob ? o.data : new Blob([o.data])), a = document.createElement('a'); a.href = u; a.download = o.filename; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); } }; $('dlNote').textContent = ''; return; } try { if (window.claude && window.claude.use) st.dl = await window.claude.use('downloads'); } catch (e) { st.dl = null; } $('dlNote').textContent = st.dl ? '' : 'Downloads are not available in this view: use the Copy buttons, or open the page on claude.ai.'; }
function renderStackSel() {
  $('stackSel').innerHTML = st.stacks.map(s => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('');
  $('stackSel').value = st.stackId; stackChanged(false);
}
function stackChanged(run) {
  const s = stack(); LS.set('imc.stackId', st.stackId);
  const man = s.builtin ? [] : s.lines.map((l, k) => l.cue === 'MANUAL' ? IMC.lineName(s, k) : null).filter(Boolean);
  $('stackInfo').innerHTML = esc(IMC.stackSummary(s)) + (s.description ? '<br>' + esc(s.description) : '') + (man.length ? `<br><span class="est">To trace by hand in Fix lines: ${esc(man.join(', '))}.</span>` : '');
  $('stDel').disabled = !!(s.builtin || s.ready); $('stEdit').textContent = s.builtin ? 'Edit a copy…' : 'Edit…';
  for (const id of ['sampleSec', 'advSec', 'fcSec', 'normRow']) $(id).style.display = s.builtin ? '' : 'none';
  st.pick = 0; renderLineLists(); renderPresets();
  if (run) { const im = cur(); if (im) { im.corr = []; analyse(im); } }
}
function lineNames() { if (!isCustom()) { const r = cur() && cur().res; return IMC.BOUNDARY_NAMES.map((n, k) => ({ k, n, c: BCOL[k], hide: k === 5 && r && r.kind === 'builtin' && !r.aged })); }
  const s = stack(); return s.lines.map((l, k) => ({ k, n: IMC.lineName(s, k), c: LINE_PAL[k % LINE_PAL.length], hand: l.cue === 'MANUAL' })); }
function renderLineLists() {
  const L = lineNames();
  $('showLines').innerHTML = L.filter(l => !l.hide).map(l => `<label><input type="checkbox" data-k="${l.k}" ${st.view.show[l.k] === false ? '' : 'checked'}><span class="dot" style="background:${l.c}"></span>${esc(l.n)}</label>`).join('');
  $('pickLines').innerHTML = L.filter(l => !l.hide).map(l => `<label><input type="radio" name="pick" data-k="${l.k}" ${st.pick === l.k ? 'checked' : ''}><span class="dot" style="background:${l.c}"></span>${esc(l.n)}${l.hand ? ' <span class="byhand">by hand</span>' : ''}</label>`).join('');
}
function renderPresets() {
  $('presets').innerHTML = isCustom() ? '<button data-p="line">Around the selected line</button><button data-p="back">Back to image</button>'
    : '<button data-p="0">Cu6Sn5 / Sn</button><button data-p="1">Ni / IMC</button><button data-p="2">Cu3Sn / Cu6Sn5</button><button data-p="back">Back to image</button>';
}

// ------------------------------------------------------------------ stack templates (New…)
const tL = (name, colour, minUm, maxUm) => ({ name, colour, minUm, maxUm });
const tN = (cue, o) => Object.assign({ cue, smooth: 1, rough: false, even: 0, anchor: false }, o || {});
const TEMPLATES = [
  { key: 'blank', title: 'Empty stack', note: 'Two outer layers and one measured layer, to build your own.', tested: null, make: () => IMC.stackBlank() },
  { key: 'reflow', title: 'Solder on Ni-plated Cu (reflow series)', note: 'Solder / IMC / Ni / Cu. Same settings as the ready-made Reflow series stack.', tested: 'Tested on the reflow 1–10 images.', make: () => { const s = IMC.stackReflow(); delete s.id; s.name = 'Solder on Ni-plated Cu (copy)'; return s; } },
  { key: 'sacCu', title: 'SAC solder on Cu, as reflowed', note: 'Solder / Cu6Sn5 / Cu. Cu3Sn too thin to see, counted in Cu6Sn5.', tested: 'Not tested on a real image.',
    make: () => ({ name: 'SAC on Cu, as reflowed', description: 'Template: SAC solder on bare Cu after reflow. Thickness limits are typical starting values, not measurements.',
      layers: [tL('Solder', '#d8d8d8', 0, 0), tL('Cu6Sn5', '#ffdc00', 0.3, 8), tL('Cu', '#a85a2a', 0, 0)], lines: [tN('GREY_RANGE', { smooth: 2, rough: true }), tN('COPPER', { smooth: 0.5, anchor: true })] }) },
  { key: 'sacCuAged', title: 'SAC solder on Cu, aged', note: 'Solder / Cu6Sn5 / Cu3Sn / Cu. The dark Cu3Sn band grows on the copper with ageing.', tested: 'Tried on the Cu side of aged sample 3 only: Cu6Sn5 5.4 µm (reference 4.3), Cu3Sn 1.5 µm (1.3). Adjust and check.',
    make: () => ({ name: 'SAC on Cu, aged', description: 'Template: SAC solder on bare Cu after thermal ageing. Thickness limits are typical starting values, not measurements.',
      layers: [tL('Solder', '#d8d8d8', 0, 0), tL('Cu6Sn5', '#ffdc00', 0.5, 10), tL('Cu3Sn', '#00a000', 0.2, 4), tL('Cu', '#a85a2a', 0, 0)], lines: [tN('GREY_RANGE', { smooth: 2, rough: true }), tN('STEP_DARKER'), tN('COPPER', { smooth: 0.5, anchor: true })] }) },
  { key: 'enig', title: 'Solder on ENIG (Ni(P) / Au)', note: 'Solder / (Cu,Ni)6Sn5 / P-rich Ni3P / Ni(P) / Cu. The gold dissolves in the solder. The thin P-rich layer is traced by hand.', tested: 'Not tested on a real image.',
    make: () => ({ name: 'Solder on ENIG', description: 'Template: solder on electroless Ni(P) + immersion Au over Cu. The P-rich layer is usually below 1 µm: trace it by hand. Thickness limits are typical starting values, not measurements.',
      layers: [tL('Solder', '#d8d8d8', 0, 0), tL('(Cu,Ni)6Sn5', '#ff3c3c', 0.3, 6), tL('P-rich Ni3P', '#c800ff', 0.05, 1.5), tL('Ni(P)', '#00aaff', 2, 8), tL('Cu', '#a85a2a', 0, 0)],
      lines: [tN('GREY_RANGE', { smooth: 2, rough: true }), tN('MANUAL'), tN('STEP_BRIGHTER', { smooth: 1.5 }), tN('COPPER', { smooth: 0.5, anchor: true })] }) },
  { key: 'backside', title: 'Die backside metallisation Ti / Ni / Ag, soldered', note: 'Si die / Ti / Ni / Ni3Sn4 / Solder. Ti (about 0.1 µm) is below optical resolution and is traced by hand; Ag dissolves in the solder.', tested: 'Not tested on a real image.',
    make: () => ({ name: 'Die backside Ti / Ni / Ag, soldered', description: 'Template: Si die with Ti/Ni/Ag backside metallisation soldered. Thickness limits are typical starting values, not measurements.',
      layers: [tL('Si die', '#5a5f6e', 0, 0), tL('Ti', '#9b9b9b', 0.05, 0.5), tL('Ni', '#00aaff', 0.2, 3), tL('Ni3Sn4', '#ff3c3c', 0.2, 5), tL('Solder', '#d8d8d8', 0, 0)],
      lines: [tN('MANUAL'), tN('STEP_BRIGHTER', { anchor: true, smooth: 1.5 }), tN('DARK_LINE', { smooth: 0.8 }), tN('GREY_RANGE', { smooth: 2, rough: true })] }) },
  { key: 'sample3', title: 'Al2O3 / Ni / IMC / Sn / Cu6Sn5 / Cu3Sn / Cu (general methods)', note: 'Sample-3 layers with the general methods, to adapt to a similar joint. For sample 3 itself the built-in stack is more accurate.', tested: 'Tested on sample 3: Ni about 0.8 µm too thick.', make: () => IMC.stackSample3Generic() },
];
function openTemplates() {
  $('tplList').innerHTML = TEMPLATES.map((t, i) => `<button class="tpl" data-i="${i}"><b>${esc(t.title)}</b><span>${esc(t.note)}</span>${t.tested ? `<span class="${/^Not/.test(t.tested) ? 'est' : 'hint'}">${esc(t.tested)}</span>` : ''}</button>`).join('');
  $('tplModal').classList.add('on'); }
$('tplList').onclick = e => { const b = e.target.closest('.tpl'); if (!b) return; const s = TEMPLATES[+b.dataset.i].make(); delete s.builtin; delete s.ready; delete s.id; $('tplModal').classList.remove('on'); openEditor(s, true); };
$('tplCancel').onclick = () => $('tplModal').classList.remove('on');
// ------------------------------------------------------------------ stack editor
let ed = null;
function openEditor(s, isNew) {
  ed = { s: JSON.parse(JSON.stringify(s)), isNew, sel: 0 }; delete ed.s.builtin; delete ed.s.ready;
  $('edTitle').textContent = isNew ? 'New layer stack' : 'Edit layer stack'; $('edName').value = ed.s.name; $('edDesc').value = ed.s.description || ''; $('edErr').textContent = '';
  renderEditor(); $('edModal').classList.add('on'); $('edName').focus();
}
function renderEditor() {
  const s = ed.s; IMC.syncLines(s); const n = s.layers.length; const a = IMC.anchorOf(s);
  $('edLayers').tBodies[0].innerHTML = s.layers.map((l, i) => { const outer = i === 0 || i === n - 1;
    return `<tr class="${i === ed.sel ? 'sel' : ''}" data-i="${i}"><td>${i + 1}</td><td><input type="text" data-f="name" value="${esc(l.name)}"></td><td><input type="color" data-f="colour" value="${esc(l.colour)}"></td>` +
      (outer ? '<td colspan="2" class="hint">not measured</td>' : `<td><input type="number" data-f="minUm" step="0.1" min="0" value="${l.minUm}"></td><td><input type="number" data-f="maxUm" step="0.1" min="0" value="${l.maxUm}"></td>`) + '</tr>'; }).join('');
  $('edLines').tBodies[0].innerHTML = s.lines.map((l, k) => `<tr data-k="${k}"><td>${esc(IMC.lineName(s, k))}</td><td><select data-f="cue">${Object.keys(IMC.CUES).map(c => `<option value="${c}" ${c === l.cue ? 'selected' : ''}>${esc(IMC.CUES[c][0])}</option>`).join('')}</select></td>` +
    `<td><input type="number" data-f="smooth" step="0.1" min="0.01" value="${l.smooth}"></td><td><input type="checkbox" data-f="rough" ${l.rough ? 'checked' : ''}></td><td><input type="number" data-f="even" step="0.1" min="0" value="${l.even}"></td><td><input type="radio" name="anc" data-f="anchor" ${k === a ? 'checked' : ''}></td></tr>`).join('');
  const c = s.lines[Math.min(ed.sel, s.lines.length - 1)]; $('edHelp').textContent = c ? IMC.CUES[c.cue][0] + ': ' + IMC.CUES[c.cue][1] : '';
}
function edInput(e) {
  const t = e.target, f = t.dataset.f; if (!f) return; const tr = t.closest('tr');
  if (tr.dataset.i != null) { const l = ed.s.layers[+tr.dataset.i]; if (f === 'name') { l.name = t.value.replace(/\|/g, '/'); $('edLines').querySelectorAll('tr').forEach((r, k) => { if (k > 0 && ed.s.lines[k - 1]) r.cells[0].textContent = IMC.lineName(ed.s, k - 1); }); } else if (f === 'colour') l.colour = t.value; else l[f] = parseFloat(t.value) || 0; }
  else { const l = ed.s.lines[+tr.dataset.k]; if (f === 'cue') { l.cue = t.value; $('edHelp').textContent = IMC.CUES[l.cue][0] + ': ' + IMC.CUES[l.cue][1]; } else if (f === 'rough') l.rough = t.checked; else if (f === 'anchor') ed.s.lines.forEach((x, k) => x.anchor = k === +tr.dataset.k); else l[f] = parseFloat(t.value) || 0; }
}
function edMove(d) { const s = ed.s, i = ed.sel, j = i + d; if (j < 0 || j >= s.layers.length) return; [s.layers[i], s.layers[j]] = [s.layers[j], s.layers[i]]; ed.sel = j; renderEditor(); }
async function edSave() {
  ed.s.name = $('edName').value.trim(); ed.s.description = $('edDesc').value.trim();
  let err = IMC.stackProblems(ed.s); if (!err && st.stacks.some(x => x.name.toLowerCase() === ed.s.name.toLowerCase() && x.id !== ed.s.id)) err = `Another stack is already called '${ed.s.name}'.`;
  if (err) { $('edErr').textContent = err; return; }
  if (!ed.s.id || ed.isNew) ed.s.id = 'u' + Date.now().toString(36);
  const s = ed.s; if (s.id === 'reflow') s.ready = true;
  const i = st.stacks.findIndex(x => x.id === s.id); if (i >= 0) st.stacks[i] = s; else st.stacks.push(s);
  await persistStack(s); st.stackId = s.id; $('edModal').classList.remove('on'); renderStackSel(); stackChanged(true); toast('Stack saved');
}

// ------------------------------------------------------------------ images
async function openFiles(files) {
  for (const f of files) {
    if (!f.type.startsWith('image/') && !/\.(imcwork|json)$/i.test(f.name)) continue;
    if (/\.(imcwork|json)$/i.test(f.name)) { wkImport(f); continue; }
    let bmp; try { bmp = await createImageBitmap(f); } catch (e) { toast(f.name + ': this browser cannot read the format (use PNG or JPG)'); continue; }
    const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(bmp, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height).data, px = new Int32Array(c.width * c.height);
    for (let i = 0; i < px.length; i++) px[i] = (d[4 * i] << 16) | (d[4 * i + 1] << 8) | d[4 * i + 2];
    const im = { key: 'i' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: f.name, w: c.width, h: c.height, src: c, work: c, rot: 0, corr: [], res: null, stackId: st.stackId, barUm: st.barUm, pxTyped: st.pxTyped, ann: [], measures: [], err: '' };
    await call({ op: 'load', key: im.key, w: im.w, h: im.h, buf: px.buffer }, [px.buffer]);
    im.sha1 = await sha1Of(await f.arrayBuffer()); im.file = f;
    { const t = document.createElement('canvas'), k = 160 / Math.max(c.width, c.height); t.width = Math.round(c.width * k); t.height = Math.round(c.height * k); t.getContext('2d').drawImage(c, 0, 0, t.width, t.height); im.thumb = t.toDataURL('image/jpeg', 0.7); }
    if (!(await imgGet(im.sha1))) imgPut(im.sha1, f.name, f.type, f);
    const prev = await wkGet(im.sha1); if (prev) { await wkApply(im, prev); im.wasKnown = prev.savedAt; toast(`${f.name}: recognised, restoring ${wkSummary(prev)}`); }
    im.restored = true;
    st.imgs.push(im); renderThumbs(); select(st.imgs.length - 1); analyse(im);
  }
}
function select(i) { if (typeof annCommit === 'function') { annCommit(); ann.sel = -1; } st.cur = i; const im = cur(); st.draft = null; st.viewKey = ''; st.viewCanvas = null; $('empty').style.display = im ? 'none' : '';
  if (im && im.stackId !== st.stackId && st.stacks.some(s => s.id === im.stackId)) { st.stackId = im.stackId; $('stackSel').value = st.stackId; stackChanged(false); }
  $('rot').value = im ? im.rot : 0; $('rotOut').textContent = (im ? im.rot : 0).toFixed(2) + '°';
  if (im) { $('barUm').value = im.barUm; $('pxTyped').value = im.pxTyped > 0 ? im.pxTyped : ''; $('reviewed').checked = !!im.reviewed; $('cond').value = im.cond || ''; }
  fit(); renderThumbs(); refreshView(); updateAll(); if (typeof wkStatus === 'function') { wkStatus(); annUi(); } }
function renderThumbs() {
  $('thumbs').innerHTML = st.imgs.map((im, i) => `<button class="thumb ${i === st.cur ? 'on' : ''}" data-i="${i}"><canvas width="112" height="84" data-t="${i}"></canvas><span><span class="n">${esc(im.name)}</span><br><span class="s">${im.busy ? 'detecting…' : im.err ? 'error' : im.res ? thumbLine(im) : 'waiting'}</span></span></button>`).join('');
  $('thumbs').querySelectorAll('canvas').forEach(c => { const im = st.imgs[+c.dataset.t]; const x = c.getContext('2d'); const s = Math.max(112 / im.w, 84 / im.h); x.drawImage(im.src, (112 - im.w * s) / 2, (84 - im.h * s) / 2, im.w * s, im.h * s); });
}
function thumbLine(im) { const rows = resultRows(im); const r = rows.find(r => /Cu6Sn5/.test(r.name)) || rows.find(r => /IMC/.test(r.name) && !/total|Ni-side/i.test(r.name)) || rows[0]; return r ? `${r.name.replace(/^\d\S*\s+/, '')} ${f2(r.st[0])} µm` : ''; }

// ------------------------------------------------------------------ detection
let timer = null;
function schedule() { clearTimeout(timer); timer = setTimeout(() => { const im = cur(); if (im) analyse(im); }, 300); }
async function analyse(im) {
  if (im.busy) { im.again = true; return; }
  im.busy = true; im.again = false; im.err = ''; setState('Detecting ' + im.name + '…', true); renderThumbs();
  const s = stack(); im.stackId = s.id;
  try {
    const out = await call({ op: 'analyse', key: im.key, rot: im.rot, pxTyped: im.pxTyped, barUm: im.barUm, removeGreen: st.removeGreen, wantWork: im.rot !== 0 && im.work === im.src,
      params: s.builtin ? st.params : null, stack: s.builtin ? null : { name: s.name, layers: s.layers, lines: s.lines }, corr: im.corr });
    if (out.work) { if (im.rot === 0) im.work = im.src; else im.work = toCanvas(out.work.w, out.work.h, new Int32Array(out.work.buf)); }
    im.res = out.res; im.stackSnap = JSON.parse(JSON.stringify(s));
  } catch (e) { im.err = e.message; im.res = null; }
  im.busy = false; setState(im.err ? im.err : 'Done', false, !!im.err); renderThumbs();
  if (im === cur()) { st.viewKey = ''; await refreshView(); updateAll(); }
  updateSeries();
  if (!im.err) wkSave(im);
  if (im.again) analyse(im);
}
function toCanvas(w, h, px) { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); const d = x.createImageData(w, h);
  for (let i = 0; i < px.length; i++) { const v = px[i]; d.data[4 * i] = (v >> 16) & 255; d.data[4 * i + 1] = (v >> 8) & 255; d.data[4 * i + 2] = v & 255; d.data[4 * i + 3] = 255; } x.putImageData(d, 0, 0); return c; }
function setState(t, busy, err) { const e = $('stState'); e.textContent = t; e.className = busy ? 'busy' : ''; if (err) e.style.color = '#ff8a8a'; else e.style.color = ''; }

// ------------------------------------------------------------------ views
async function refreshView() {
  const im = cur(); const m = st.view.mode;
  document.querySelectorAll('#viewSeg button').forEach(b => b.classList.toggle('on', b.dataset.v === m));
  if (!im || !im.res || m === 'image') { st.viewCanvas = null; draw(); return; }
  const v = m === 'blend' ? 'phase' : m, key = im.key + v + im.res.W + JSON.stringify(v === 'edges' ? [st.view.eLo, st.view.eHi, st.view.eSig, st.view.eBands] : v === 'false' ? st.view.fc : 0) + (im.resStamp = im.res);
  try { const o = await call({ op: 'render', key: im.key, view: v, lo: st.view.eLo, hi: st.view.eHi, bands: st.view.eBands, sigma: st.view.eSig, fc: st.view.fc });
    st.viewCanvas = toCanvas(o.w, o.h, new Int32Array(o.buf)); st.viewKey = key; } catch (e) { st.viewCanvas = null; }
  draw();
}
let viewTimer = null; const refreshSoon = () => { clearTimeout(viewTimer); viewTimer = setTimeout(refreshView, 120); };

// ------------------------------------------------------------------ drawing
const base = $('base'), ov = $('ov'), stage = $('stage');
function fit() { const im = cur(); if (!im) return; const w = stage.clientWidth, h = stage.clientHeight, iw = im.work.width, ih = im.work.height; st.z = Math.min(w / iw, h / ih) * 0.98; st.ox = (w - iw * st.z) / 2; st.oy = (h - ih * st.z) / 2; }
function draw() {
  const dpr = window.devicePixelRatio || 1, w = stage.clientWidth, h = stage.clientHeight;
  for (const c of [base, ov]) { if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); } }
  const b = base.getContext('2d'), o = ov.getContext('2d'); b.setTransform(1, 0, 0, 1, 0, 0); b.clearRect(0, 0, base.width, base.height); o.setTransform(1, 0, 0, 1, 0, 0); o.clearRect(0, 0, ov.width, ov.height);
  base.style.filter = `brightness(${st.view.B}%) contrast(${st.view.C}%) saturate(${st.view.S}%)`;
  const im = cur(); $('stZoom').textContent = im ? Math.round(st.z * 100) + ' %' : '–'; if (!im) return;
  const iw = im.work.width, ih = im.work.height;
  b.setTransform(dpr * st.z, 0, 0, dpr * st.z, dpr * st.ox, dpr * st.oy); b.imageSmoothingEnabled = st.z < 1;
  const m = st.view.mode;
  if (st.viewCanvas && m !== 'image' && m !== 'blend') b.drawImage(st.viewCanvas, 0, 0, iw, ih);
  else { b.drawImage(im.work, 0, 0); if (m === 'blend' && st.viewCanvas) { b.globalAlpha = 0.5; b.drawImage(st.viewCanvas, 0, 0, iw, ih); b.globalAlpha = 1; } }
  o.setTransform(dpr, 0, 0, dpr, 0, 0); drawLines(o, im, st.z, st.ox, st.oy, st.view.lineW <= 0 ? 1 : st.view.lineW, true);
  drawAnn(o, im, st.z, st.ox, st.oy); drawAnnSel(o, im);
  drawDraft(o);
}
function drawLines(o, im, z, ox, oy, lw, screen) {
  const r = im.res; if (!r) return; const f = r.f, W = r.W, step = Math.max(1, Math.floor(0.7 / (z * f)));
  const L = lineNames(); o.lineJoin = 'round';
  for (const l of L) { const k = l.k; if (l.hide || st.view.show[k] === false || !r.b[k]) continue;
    const yb = r.b[k], ph = r.placeholder ? r.placeholder[k] : null; o.strokeStyle = l.c; o.lineWidth = lw;
    let x = 0; while (x < W) { const p = ph ? ph[x] : 0; let x2 = x; while (x2 < W && (ph ? ph[x2] : 0) === p) x2++;
      o.setLineDash(p ? [8 * lw / (screen ? 1 : 0.5), 6 * lw / (screen ? 1 : 0.5)] : []); o.beginPath();
      for (let i = x; i <= Math.min(W - 1, x2); i += step) { const X = (i + 0.5) * f * z + ox, Y = (yb[i] + 0.5) * f * z + oy; i === x ? o.moveTo(X, Y) : o.lineTo(X, Y); }
      o.stroke(); x = x2; } }
  o.setLineDash([]);
  if (st.view.nums) { const x = Math.floor(W * 0.93), fs = screen ? 14 : Math.max(24, Math.round(im.work.width / 70)); o.font = `700 ${fs}px Archivo, sans-serif`; o.fillStyle = '#ffeb3b'; o.strokeStyle = 'rgba(0,0,0,.6)'; o.lineWidth = 3;
    const ys = layerMids(r, x); ys.forEach(([y, lab], i) => { const X = (x + 0.5) * f * z + ox + (i % 2) * fs, Y = y * f * z + oy + fs / 3; o.strokeText(lab, X, Y); o.fillText(lab, X, Y); }); }
}
function layerMids(r, x) {
  if (r.kind === 'builtin') { const b = r.b; const out = [[b[0][x] / 2, '1'], [(b[0][x] + b[1][x]) / 2, '2'], [(b[1][x] + b[2][x]) / 2, '3'], [(b[2][x] + b[3][x]) / 2, '4'], [(b[3][x] + b[5][x]) / 2, '5']];
    if (r.aged && b[4][x] - b[5][x] > 0.8 * r.PX) out.push([(b[5][x] + b[4][x]) / 2, '6']); out.push([b[4][x] + 3 * r.PX, '7']); return out; }
  const nl = r.b.length, out = []; for (let i = 0; i <= nl; i++) { const y0 = i === 0 ? Math.max(0, r.b[0][x] - 3 * r.PX) : r.b[i - 1][x], y1 = i === nl ? Math.min(r.H, r.b[nl - 1][x] + 2 * r.PX) : r.b[i][x]; if (i > 0 && i < nl && y1 - y0 < 0.8 * r.PX) continue; out.push([(y0 + y1) / 2, String(i + 1)]); } return out;
}
function drawDraft(o) {
  const d = st.draft, im = cur(); if (im) for (const m of im.measures) { line(o, m.x1, m.y1, m.x2, m.y2, '#ffffff', [4, 3]); const X = m.x2 * st.z + st.ox + 6, Y = m.y2 * st.z + st.oy; o.font = '600 12px Archivo'; o.fillStyle = '#fff'; o.fillText(f2(m.len) + ' µm', X, Y); }
  if (!d || !d.pts.length) return;
  o.strokeStyle = d.kind === 'measure' ? '#ffffff' : '#00e5ff'; o.lineWidth = 2; o.setLineDash(d.kind === 'measure' ? [4, 3] : []); o.beginPath();
  d.pts.forEach((p, i) => { const X = p[0] * st.z + st.ox, Y = p[1] * st.z + st.oy; i ? o.lineTo(X, Y) : o.moveTo(X, Y); }); if (d.hover && !d.done) o.lineTo(d.hover[0] * st.z + st.ox, d.hover[1] * st.z + st.oy); o.stroke(); o.setLineDash([]);
  if (d.kind === 'poly') { o.fillStyle = '#00e5ff'; d.pts.forEach(p => { o.fillRect(p[0] * st.z + st.ox - 3, p[1] * st.z + st.oy - 3, 6, 6); }); }
}
function line(o, x1, y1, x2, y2, c, dash) { o.strokeStyle = c; o.lineWidth = 1.5; o.setLineDash(dash || []); o.beginPath(); o.moveTo(x1 * st.z + st.ox, y1 * st.z + st.oy); o.lineTo(x2 * st.z + st.ox, y2 * st.z + st.oy); o.stroke(); o.setLineDash([]); }

// ------------------------------------------------------------------ pointer
let drag = null, space = false;
const toImg = e => { const r = ov.getBoundingClientRect(); return [(e.clientX - r.left - st.ox) / st.z, (e.clientY - r.top - st.oy) / st.z]; };
ov.addEventListener('pointerdown', e => {
  const im = cur(); if (!im) return; ov.setPointerCapture(e.pointerId); const p = toImg(e);
  if (st.tool === 'pan' || space || e.button === 1) { drag = { pan: true, x: e.clientX, y: e.clientY, ox: st.ox, oy: st.oy }; return; }
  if (isAnnTool()) { annDown(im, p); return; }
  if (st.tool === 'poly') { if (!st.draft || st.draft.done || st.draft.kind !== 'poly') st.draft = { kind: 'poly', pts: [] }; st.draft.pts.push(p); draftChanged(); }
  else if (st.tool === 'free') { st.draft = { kind: 'free', pts: [p] }; drag = { free: true }; }
  else if (st.tool === 'measure') { st.draft = { kind: 'measure', pts: [p, p] }; drag = { meas: true }; }
  draw();
});
ov.addEventListener('pointermove', e => {
  const im = cur(); if (!im) return; const p = toImg(e); $('stPos').textContent = im.res ? `x ${(p[0] / (im.res.pxumOrig || 1)).toFixed(1)} µm · y ${(p[1] / (im.res.pxumOrig || 1)).toFixed(1)} µm` : `x ${Math.round(p[0])} · y ${Math.round(p[1])} px`;
  if (!drag && ann.drag && annMoveTo(im, p)) return;
  if (drag && drag.pan) { st.ox = drag.ox + e.clientX - drag.x; st.oy = drag.oy + e.clientY - drag.y; draw(); }
  else if (drag && drag.free) { const l = st.draft.pts[st.draft.pts.length - 1]; if (Math.hypot(p[0] - l[0], p[1] - l[1]) * st.z > 3) { st.draft.pts.push(p); draw(); } }
  else if (drag && drag.meas) { st.draft.pts[1] = p; draw(); }
  else if (st.draft && st.draft.kind === 'poly' && !st.draft.done) { st.draft.hover = p; draw(); }
});
ov.addEventListener('pointerup', () => {
  if (ann.drag) { annUp(cur()); }
  if (drag && drag.free) { st.draft.done = st.draft.pts.length > 1; draftChanged(); }
  if (drag && drag.meas) { addMeasure(st.draft.pts); st.draft = null; }
  drag = null; draw();
});
ov.addEventListener('dblclick', e => { if (st.tool === 'a-select') { const im = cur(), h = im && annHit(im, toImg(e)); if (h && annList(im)[h.i].t === 'text') { ann.drag = null; annEdit(im, h.i); } return; } if (st.draft && st.draft.kind === 'poly') { finishPoly(); e.preventDefault(); } });
ov.addEventListener('wheel', e => { e.preventDefault(); const r = ov.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top, k = Math.exp(-e.deltaY * 0.0015), z = Math.max(0.03, Math.min(16, st.z * k));
  st.ox = mx - (mx - st.ox) * z / st.z; st.oy = my - (my - st.oy) * z / st.z; st.z = z; draw(); }, { passive: false });
function finishPoly() { const d = st.draft; if (!d) return; const pts = d.pts.filter((p, i) => i === 0 || Math.hypot(p[0] - d.pts[i - 1][0], p[1] - d.pts[i - 1][1]) > 0.5); d.pts = pts; d.done = pts.length > 1; d.hover = null; draftChanged(); draw(); }
function draftChanged() { const ok = !!(st.draft && st.draft.done && st.draft.kind !== 'measure'); $('snapBtn').disabled = !ok; $('asDrawnBtn').disabled = !ok; $('cancelDraw').disabled = !st.draft;
  showHint(st.draft && !st.draft.done && st.draft.kind === 'poly' ? 'Click to add points · double-click or Enter to finish · Esc to cancel' : ok ? 'Line ready: choose Snap to the edge or Use my line as drawn (Fix lines tab).' : ''); }
function showHint(t) { $('hint').textContent = t; $('hint').style.display = t ? 'block' : 'none'; }
function useDraft(guided) { const im = cur(), d = st.draft; if (!im || !d || !d.done) return;
  im.corr.push({ boundary: st.pick, xs: d.pts.map(p => p[0]), ys: d.pts.map(p => p[1]), guided }); st.draft = null; draftChanged(); renderCorr(); analyse(im); }
window.addEventListener('keydown', e => {
  if (e.target.closest && e.target.closest('textarea,input[type=text],input[type=number],input:not([type])')) return;
  const ctl = e.target.closest && e.target.closest('input,select,button');
  if (e.key === 'Escape') { if ($('edModal').classList.contains('on')) { $('edModal').classList.remove('on'); return; } if ($('helpModal').classList.contains('on')) { $('helpModal').classList.remove('on'); return; } if ($('tplModal').classList.contains('on')) { $('tplModal').classList.remove('on'); return; } st.draft = null; draftChanged(); draw(); }
  if (e.key === 'Enter' && st.draft && st.draft.kind === 'poly') finishPoly();
  if (e.key === ' ' && !ctl) { space = true; stage.className = 'pan'; e.preventDefault(); }
  if ((e.ctrlKey || e.metaKey) && e.key === 'z') { if (isAnnTool()) annUndoFn(); else $('undoBtn').click(); e.preventDefault(); }
  if ((e.key === 'Delete' || e.key === 'Backspace') && isAnnTool() && ann.sel >= 0) { annDelete(); e.preventDefault(); }
});
window.addEventListener('keyup', e => { if (e.key === ' ') { space = false; stage.className = st.tool === 'pan' ? 'pan' : 'draw'; } });
const ro = new ResizeObserver(() => draw()); ro.observe(stage);

// ------------------------------------------------------------------ measure / spot check
function autoAt(im, x, y) {
  const r = im.res; if (!r) return null; const f = r.f, xr = Math.max(0, Math.min(r.W - 1, Math.round(x / f))), yr = y / f;
  if (r.kind === 'builtin') { const ord = r.aged ? [0, 1, 2, 3, 5, 4] : [0, 1, 2, 3, 4], names = r.aged ? ['Ni', 'Ni-side IMC', 'Sn alloy', 'Cu6Sn5', 'Cu3Sn'] : ['Ni', 'Ni-side IMC', 'Sn alloy', 'Cu-Sn IMC'];
    for (let k = 0; k + 1 < ord.length; k++) if (yr >= r.b[ord[k]][xr] && yr < r.b[ord[k + 1]][xr]) return { layer: names[k], um: (r.b[ord[k + 1]][xr] - r.b[ord[k]][xr]) / r.PX }; return null; }
  const s = im.stackSnap; for (let k = 0; k + 1 < r.b.length; k++) if (yr >= r.b[k][xr] && yr < r.b[k + 1][xr]) return { layer: s.layers[k + 1].name, um: (r.b[k + 1][xr] - r.b[k][xr]) / r.PX }; return null;
}
function addMeasure(pts) { const im = cur(); if (!im || !im.res) return; const [a, b] = pts; const len = Math.hypot(b[0] - a[0], b[1] - a[1]) / im.res.pxumOrig; if (len <= 0.02) return;
  const au = autoAt(im, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); im.measures.push({ x1: a[0], y1: a[1], x2: b[0], y2: b[1], len, auto: au }); renderMeasures(); }
function renderMeasures() { const im = cur(), ms = im ? im.measures : []; if (im && typeof wkSave === 'function') wkSave(im);
  $('meas').tBodies[0].innerHTML = ms.length ? '<tr><th style="text-align:left">Layer</th><th>You</th><th>Auto</th><th>Diff</th></tr>' + ms.map(m => `<tr><td>${esc(m.auto ? m.auto.layer : 'outside')}</td><td>${f2(m.len)}</td><td>${m.auto ? f2(m.auto.um) : '–'}</td><td>${m.auto ? (m.auto.um - m.len >= 0 ? '+' : '') + f2(m.auto.um - m.len) : '–'}</td></tr>`).join('') +
    (ms.filter(m => m.auto).length > 1 ? `<tr><td><b>Mean</b></td><td></td><td></td><td><b>${f2(ms.filter(m => m.auto).reduce((s, m) => s + m.auto.um - m.len, 0) / ms.filter(m => m.auto).length)}</b></td></tr>` : '') : ''; }

// ------------------------------------------------------------------ results
function resultRows(im) {
  const r = im && im.res; if (!r) return [];
  const S = v => IMC.stats(v);
  if (r.kind === 'builtin') { const pc = { 0: 1, 1: 2, 2: 3, 5: 6, 6: 8, 3: r.aged ? -1 : 6 }; const order = r.aged ? [0, 1, 2, 5, 6, 3, 4] : [0, 1, 2, 3, 4];
    const nm = ['2  Ni', '3  Ni-side IMC', '4  Sn-rich alloy', r.aged ? '5+6  Cu-Sn IMC total' : '5  Cu-Sn IMC', 'Total Al2O3 – Cu', '5  Cu6Sn5', '6  Cu3Sn'];
    return order.map(L => ({ name: nm[L], col: pc[L] >= 0 && pc[L] != null ? hex6(IMC.PHASE_COL[pc[L]]) : null, st: S(r.thick[L]), v: r.thick[L], key: ['Ni', 'Ni_side_IMC', 'Sn_alloy', 'CuSn_IMC_total', 'total', 'Cu6Sn5', 'Cu3Sn'][L], est: false })); }
  const s = im.stackSnap, nL = s.layers.length, out = [];
  const est = i => [i - 1, i].some(k => k >= 0 && k < r.b.length && r.placeholder[k].some(v => v));
  for (let i = 1; i < nL - 1; i++) out.push({ name: (i + 1) + '  ' + s.layers[i].name, col: s.layers[i].colour, st: S(r.thick[i]), v: r.thick[i], key: s.layers[i].name.replace(/[^A-Za-z0-9]+/g, '_'), est: est(i) });
  if (nL > 3) { const t = new Float64Array(r.W); for (let x = 0; x < r.W; x++) t[x] = (r.b[nL - 2][x] - r.b[0][x]) / r.PX; out.push({ name: 'Total ' + s.layers[1].name + ' – ' + s.layers[nL - 2].name, col: null, st: S(t), v: t, key: 'total', est: false }); }
  return out;
}
function updateAll() {
  const im = cur(), r = im && im.res;
  $('resName').textContent = im ? im.name : 'No image yet'; $('resStack').textContent = im && im.stackSnap ? short(im.stackSnap.name) : '';
  $('resMeta').innerHTML = !im ? 'Open a micrograph to start.' : im.err ? `<span class="est">${esc(im.err)}</span>` : !r ? 'Detecting…' :
    esc([r.kind === 'builtin' ? (r.aged ? 'Aged' : 'As-made (T0)') : null, f2(r.pxumOrig) + ' px/µm', im.rot ? 'turned ' + im.rot.toFixed(2) + '°' : null, im.corr.length ? im.corr.length + ' correction' + (im.corr.length > 1 ? 's' : '') : 'no corrections'].filter(Boolean).join(' · '));
  $('rt').tBodies[0].innerHTML = resultRows(im).map(x => `<tr><td><span class="sw" style="background:${x.col || 'transparent'};${x.col ? '' : 'border-color:transparent'}"></span>${esc(x.name)}${x.est ? ' <span class="est">≈ trace line</span>' : ''}</td><td class="${x.est ? 'est' : ''}">${x.est ? '≈ ' : ''}${f2(x.st[0])} ± ${f2(x.st[1])}</td><td>${f2(x.st[2])}</td></tr>`).join('');
  $('scaleInfo').textContent = r ? `${f2(r.pxumOrig)} px/µm ${im.pxTyped > 0 ? '(typed)' : '(read from the ' + im.barUm + ' µm bar)'}` : '–';
  renderLineLists(); renderCorr(); renderMeasures(); drawCharts(); draw();
}
const short = n => { const i = n.indexOf(':'); const s = i > 0 ? n.slice(0, i) : n; return s.length > 30 ? s.slice(0, 29) + '…' : s; };
function renderCorr() { const im = cur(), L = lineNames(), c = im ? im.corr : [];
  $('corrCount').textContent = c.length ? c.length + ' correction' + (c.length > 1 ? 's' : '') : 'No corrections';
  const px = im && im.res ? im.res.pxumOrig : 1;
  $('corrList').innerHTML = c.map(k => `<li>${esc((L[k.boundary] || {}).n || '?')} · ${k.guided ? 'snapped' : 'as drawn'} · x ${(Math.min(...k.xs) / px).toFixed(1)}–${(Math.max(...k.xs) / px).toFixed(1)} µm</li>`).join(''); }
function drawCharts() {
  const im = cur(), rows = resultRows(im).filter(x => !/total/i.test(x.name) && x.st[2] < 15), svg = $('prof'), w = svg.clientWidth || 340, h = 190;
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  if (!rows.length) { svg.innerHTML = ''; $('bars').innerHTML = ''; return; }
  const r = im.res, xs = r.kind === 'builtin' ? r.xUm : r.xUm, n = xs.length, xmax = xs[n - 1] || 1; let ymax = 1; rows.forEach(x => ymax = Math.max(ymax, x.st[4] * 1.15)); ymax = Math.ceil(ymax);
  const X = v => 34 + v / xmax * (w - 44), Y = v => h - 22 - v / ymax * (h - 34), step = Math.max(1, Math.floor(n / 500));
  let g = ''; for (let t = 0; t <= ymax; t += ymax > 6 ? 2 : 1) g += `<line x1="34" x2="${w - 10}" y1="${Y(t)}" y2="${Y(t)}" stroke="currentColor" opacity=".12"/><text x="28" y="${Y(t) + 4}" text-anchor="end">${t}</text>`;
  g += `<text x="${w - 10}" y="${h - 6}" text-anchor="end">µm along the interface (0–${Math.round(xmax)})</text>`;
  rows.forEach(x => { const col = x.col && x.col !== '#d8d8d8' ? x.col : '#888'; let d = ''; for (let i = 0; i < n; i += step) d += (i ? 'L' : 'M') + X(xs[i]).toFixed(1) + ' ' + Y(Math.max(0, Math.min(ymax, x.v[i]))).toFixed(1);
    g += `<path d="${d}" fill="none" stroke="${col}" stroke-width="1.4"/>`; });
  rows.forEach((x, i) => { g += `<text x="${40 + i * 92}" y="12" style="fill:${x.col || '#888'};font-weight:700">${esc(x.name.replace(/^\S+\s+/, ''))}</text>`; });
  svg.innerHTML = g;
  $('bars').innerHTML = resultRows(im).map(x => { const top = Math.max(0.5, x.st[4] * 1.2), a = x.st[3] / top * 100, b = x.st[4] / top * 100, m = x.st[2] / top * 100;
    return `<div class="b"><span>${esc(x.name.replace(/^\S+\s+/, ''))}</span><span class="tr"><span class="rg" style="left:${a}%;width:${Math.max(0.5, b - a)}%;background:${x.col || '#999'}"></span><span class="md" style="left:${m}%"></span></span><span>${f2(x.st[3])}–${f2(x.st[4])}</span></div>`; }).join('');
}
function updateSeries() {
  const cols = []; st.imgs.forEach(im => resultRows(im).forEach(r => { const n = r.name.replace(/^\S+\s+/, ''); if (!cols.includes(n)) cols.push(n); }));
  $('seriesTable').tHead.innerHTML = `<tr><th>Image</th><th>Stack</th>${cols.map(c => `<th>${esc(c)}</th>`).join('')}<th>Corr.</th></tr>`;
  $('seriesTable').tBodies[0].innerHTML = st.imgs.map((im, i) => { const rr = resultRows(im); return `<tr data-i="${i}"><td>${esc(im.name)}</td><td>${im.stackSnap ? esc(short(im.stackSnap.name)) : '–'}</td>${cols.map(c => { const r = rr.find(x => x.name.replace(/^\S+\s+/, '') === c); return `<td class="${r && r.est ? 'est' : ''}">${r ? f2(r.st[0]) : ''}</td>`; }).join('')}<td>${im.corr.length}</td></tr>`; }).join('');
}
function seriesCsv() { const t = $('seriesTable'); const rows = [...t.rows].map(r => [...r.cells].map(c => { const v = c.textContent; return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(',')); return rows.join('\n') + '\n'; }

// ------------------------------------------------------------------ exports
async function saveFile(name, blob) {
  if (!st.dl) { toast('Downloads are not available in this view'); return false; }
  try { await st.dl.save({ filename: name, data: blob }); return true; } catch (e) { toast('Not saved: ' + (e.message || e)); return false; }
}
const baseName = im => im.name.replace(/\.[A-Za-z0-9]+$/, '').replace(/[^A-Za-z0-9_\-]+/g, '_');
function thicknessCsv(im) {
  const r = im.res, rows = resultRows(im); let s;
  if (r.kind === 'builtin') { s = 'x_um,' + rows.map(x => x.key + '_um').join(',') + '\n'; for (let i = 0; i < r.xUm.length; i++) s += r.xUm[i].toFixed(3) + ',' + rows.map(x => x.v[i].toFixed(3)).join(',') + '\n'; return s; }
  const step = Math.max(1, Math.round(st.params.stepUm * r.PX)), sn = im.stackSnap; s = 'x_um,' + rows.map(x => x.key + '_um').join(',') + ',' + r.b.map((_, k) => 'y_' + IMC.lineName(sn, k).replace(/[^A-Za-z0-9]+/g, '_') + '_px').join(',') + '\n';
  for (let x = 0; x < r.W; x += step) s += (x / r.PX).toFixed(3) + ',' + rows.map(q => q.v[x].toFixed(3)).join(',') + ',' + r.b.map(b => b[x]).join(',') + '\n'; return s;
}
function summaryText(im) { const r = im.res, rows = resultRows(im); let s = `IMC layer studio – ${im.name}\nStack: ${im.stackSnap.name}\nScale ${f2(r.pxumOrig)} px/µm, field ${(r.W * r.f / r.pxumOrig).toFixed(1)} µm, rotation ${im.rot.toFixed(2)}°\n`;
  if (r.kind === 'builtin') s += `Cu side: ${r.aged ? 'aged, Cu3Sn + Cu6Sn5 separated' : 'single Cu-Sn layer (T0)'} (Cu3Sn contrast ${r.cu3snContrast.toFixed(1)} grey)\n`;
  s += 'Layer\tmean\tSD\tmedian\tP10\tP90\n'; rows.forEach(x => s += `${x.name.replace(/\s+/g, ' ')}${x.est ? ' (estimate: hand line not drawn everywhere)' : ''}\t${f2(x.st[0])}\t${f2(x.st[1])}\t${f2(x.st[2])}\t${f2(x.st[3])}\t${f2(x.st[4])}\n`);
  s += `Corrections: ${im.corr.length}\n`; return s; }
async function annotatedBlob(im) { const c = document.createElement('canvas'); c.width = im.work.width; c.height = im.work.height; const o = c.getContext('2d'); o.drawImage(im.work, 0, 0);
  drawLines(o, im, 1, 0, 0, Math.max(2, Math.round(im.res.PX * im.res.f / 10)), false); const sel = ann.sel; ann.sel = -1; drawAnn(o, im, 1, 0, 0); ann.sel = sel; return new Promise(r => c.toBlob(r, 'image/png')); }
async function viewBlob(im, view) { const o = await call({ op: 'render', key: im.key, view, lo: st.view.eLo, hi: st.view.eHi, bands: st.view.eBands, sigma: st.view.eSig, fc: st.view.fc });
  const c = toCanvas(o.w, o.h, new Int32Array(o.buf)); let out = c; if (o.w !== im.work.width) { out = document.createElement('canvas'); out.width = im.work.width; out.height = im.work.height; const x = out.getContext('2d'); x.imageSmoothingEnabled = false; x.drawImage(c, 0, 0, out.width, out.height); }
  return new Promise(r => out.toBlob(r, 'image/png')); }
function settingsObj() { return { app: 'IMC layer studio', stack: stack().name, params: st.params, view: st.view, barUm: st.barUm, pxTyped: st.pxTyped, removeGreen: st.removeGreen, rotation: cur() ? cur().rot : 0 }; }
async function resultFiles(im, heavy) {
  const b = baseName(im), F = [], add = (path, data) => F.push({ path, data });
  add('results/' + b + '_thickness.csv', thicknessCsv(im)); add('results/' + b + '_summary.txt', summaryText(im));
  if (im.measures.length) add('results/' + b + '_spot_check.csv', 'layer,manual_um,auto_um,diff_um\n' + im.measures.map(m => [m.auto ? m.auto.layer : 'outside', m.len.toFixed(3), m.auto ? m.auto.um.toFixed(3) : '', m.auto ? (m.auto.um - m.len).toFixed(3) : ''].join(',')).join('\n') + '\n');
  add('stacks/' + b + '_stack.imcstack', IMC.stackToText(im.stackSnap));
  add('annotations_settings/' + b + '_settings.json', JSON.stringify(settingsObj(), null, 1)); add('annotations_settings/' + b + '_annotations.json', JSON.stringify({ image: im.name, annotations: annList(im) }, null, 1));
  add('annotations_settings/' + b + '_corrections.json', JSON.stringify(im.corr));
  if (heavy) { add('results/' + b + '_annotated.png', await annotatedBlob(im)); add('results/' + b + '_phase_map.png', await viewBlob(im, 'phase')); if (im.res.kind === 'builtin') add('results/' + b + '_false_colour.png', await viewBlob(im, 'false')); }
  return F;
}
async function saveAll() { const im = cur(); if (!im || !im.res) return;
  if (LIB.dir && im.sha1 && await dirOk(true)) { setState('Writing to the folder…', true); const ok = await folderSave(im, Object.assign(wkRecord(im), { thumb: im.thumb }), true); setState('Done'); if (ok) { toast('Saved in ' + LIB.dirName + '/' + folderName(im.name, im.sha1)); return; } }
  if (!window.JSZip) { toast('Zip library not loaded'); return; } setState('Preparing zip…', true);
  const z = new JSZip(), b = baseName(im); for (const f of await resultFiles(im, true)) z.file(f.path, f.data); if (im.sha1) z.file('work.json', JSON.stringify(wkRecord(im), null, 1));
  const blob = await z.generateAsync({ type: 'blob' }); setState('Done'); await saveFile(b + '_IMC_results.zip', blob); }
// 8-bit greyscale PNG for label maps (the U-Net scripts read one channel)
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc(b) { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
async function greyPng(w, h, data) {
  const raw = new Uint8Array((w + 1) * h); for (let y = 0; y < h; y++) { raw[y * (w + 1)] = 0; raw.set(data.subarray(y * w, y * w + w), y * (w + 1) + 1); }
  const z = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
  const chunk = (type, d) => { const b = new Uint8Array(12 + d.length), v = new DataView(b.buffer); v.setUint32(0, d.length); b.set([...type].map(c => c.charCodeAt(0)), 4); b.set(d, 8); v.setUint32(8 + d.length, crc(b.subarray(4, 8 + d.length))); return b; };
  const ih = new Uint8Array(13), v = new DataView(ih.buffer); v.setUint32(0, w); v.setUint32(4, h); ih[8] = 8; ih[9] = 0;
  return new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', z), chunk('IEND', new Uint8Array(0))], { type: 'image/png' });
}
async function trainingZip() { const im = cur(); if (!im || !im.res) return; if (!window.JSZip) { toast('Zip library not loaded'); return; } setState('Preparing training data…', true);
  const id = baseName(im), z = new JSZip(), lab = await call({ op: 'labels', key: im.key }), labels = new Uint8Array(lab.buf), w = lab.w, h = lab.h;
  z.file('images/' + id + '.png', await new Promise(r => im.work.toBlob(r, 'image/png'))); z.file('labels/' + id + '.png', await greyPng(w, h, labels));
  z.file('previews/' + id + '.png', await viewBlob(im, 'phase'));
  const r = im.res, sn = im.stackSnap, builtin = r.kind === 'builtin', ord = builtin ? [0, 1, 2, 3, 5, 4] : r.b.map((_, k) => k);
  const names = builtin ? ['Al2O3_Ni', 'Ni_IMC', 'IMC_alloy', 'alloy_Cu6Sn5', 'Cu6Sn5_Cu3Sn', 'CuSn_Cu'] : r.b.map((_, k) => IMC.lineName(sn, k).replace(/[^A-Za-z0-9]+/g, '_'));
  let csv = 'x_px,' + names.join(',') + '\n'; for (let x = 0; x < r.W; x++) csv += ((x + 0.5) * r.f).toFixed(1) + ',' + ord.map(k => ((r.b[k][x] + 0.5) * r.f).toFixed(1)).join(',') + '\n'; z.file('boundaries/' + id + '.csv', csv);
  const classes = builtin ? ['Al2O3', 'Ni', 'Ni-side IMC', 'Sn-rich alloy', 'Cu6Sn5', 'Cu3Sn', 'Cu'] : sn.layers.map(l => l.name), now = new Date(), date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const cond = $('cond').value.trim() || (builtin ? (r.aged ? 'aged' : 'T0') : ''), rev = $('reviewed').checked;
  z.file('meta/' + id + '.json', JSON.stringify({ id, stack: sn.name, condition: cond, source_image: im.name, px_per_um: r.pxumOrig, rotation_deg: im.rot, width: w, height: h, aged_mode: builtin ? r.aged : undefined, corrections: im.corr.length, reviewed: rev, panel_version: 'web 1.0', exported: date, classes: Object.fromEntries(classes.map((c, i) => [i, c])) }, null, 2));
  z.file('meta/' + id + '.imcstack', IMC.stackToText(sn));
  z.file('index.csv', 'id,condition,source_image,px_per_um,rotation_deg,width,height,stack,corrections,reviewed,exported\n' + [id, cond, im.name, r.pxumOrig.toFixed(4), im.rot.toFixed(3), w, h, sn.name, im.corr.length, rev, date].map(v => /[",]/.test(String(v)) ? '"' + String(v).replace(/"/g, '""') + '"' : v).join(',') + '\n');
  const blob = await z.generateAsync({ type: 'blob' }); setState('Done'); await saveFile(id + '_training.zip', blob); }
async function copyText(t) { try { await navigator.clipboard.writeText(t); toast('Copied'); } catch (e) { toast('Copy refused by the browser'); } }

// ------------------------------------------------------------------ class map import
async function importClassMap(file) {
  const im = cur(); if (!im || !im.res) return; let bmp; try { bmp = await createImageBitmap(file); } catch (e) { toast('Cannot read this file (use PNG)'); return; }
  const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(bmp, 0, 0); const d = x.getImageData(0, 0, c.width, c.height).data, mw = c.width, mh = c.height;
  const builtin = im.res.kind === 'builtin', nb = builtin ? 6 : im.res.b.length, sx = im.work.width / mw, sy = im.work.height / mh, step = Math.max(1, Math.floor(mw / 400)), n = Math.floor((mw - 1) / step) + 1, snap = $('cmSnap').checked; let added = 0;
  for (let k = 0; k < nb; k++) { if (builtin && k === 4 && !im.res.aged) continue; const xs = [], ys = [];
    for (let i = 0; i < n; i++) { const xx = Math.min(mw - 1, i * step); let cnt = 0; for (let y = 0; y < mh; y++) if (d[4 * (y * mw + xx)] <= k) cnt++; xs.push((xx + 0.5) * sx); ys.push(cnt * sy); }
    const ym = ys.map((_, i) => { const w = ys.slice(Math.max(0, i - 2), Math.min(n, i + 3)).sort((a, b) => a - b); return w[w.length >> 1]; });
    im.corr.push({ boundary: builtin ? (k === 4 ? 5 : k === 5 ? 4 : k) : k, xs, ys: ym, guided: snap }); added++; }
  toast(added + ' lines imported as corrections'); analyse(im);
}

// ------------------------------------------------------------------ advanced sliders (built-in detector)
const ADV = [
  ['Yellow line: Ni / IMC', [['niBias', 'Move line (− down, + up)', -4, 4, 0.1], ['smNi', 'Smoothness', 0.1, 8, 0.05], ['niPrior', 'Keep Ni even', 0, 4, 0.05]]],
  ['Orange line: IMC / alloy', [['tIMC', 'Grey limit', 150, 200, 1, true], ['smImc', 'Smoothness', 0.1, 5, 0.05], ['niImcMaxUm', 'Max IMC depth µm', 0.5, 6, 0.1]]],
  ['Purple line: top of Cu6Sn5', [['hp6', 'Pull line down', 0, 3, 0.01], ['sm6', 'Smoothness', 0.1, 5, 0.05], ['imc6MaxUm', 'Max Cu6Sn5 µm', 1, 15, 0.1]]],
  ['Copper side', [['tCu', 'Copper colour R−B', -10, 60, 0.1, true], ['sm', 'Smoothness', 0.05, 3, 0.01], ['hp', 'Prefer first edge', 0, 6, 0.01], ['cap', 'Edge strength cap', 2, 30, 0.1], ['dk', 'Dark-phase weight', 0, 1.5, 0.01], ['imcMaxUm', 'Max Cu-Sn µm', 1, 8, 0.1]]],
  ['Red line and alloy', [['cerOffset', 'Ceramic → Ni rise', 10, 80, 1], ['tVoid', 'Void / dark phase', 40, 160, 1, true], ['tDark', 'Dark phase / Sn', 120, 210, 1, true], ['stepUm', 'Report step µm', 0.07, 2, 0.01]]]];
const ADV_DEF = { tIMC: 175, tCu: 12, tVoid: 100, tDark: 170 };
function renderAdv() {
  $('adv').innerHTML = ADV.map(([t, list]) => `<h3 style="margin:12px 0 4px;font-size:13px">${esc(t)}</h3>` + list.map(([k, n, a, b, s, auto]) => { const v = st.params[k], vv = isNaN(v) ? ADV_DEF[k] : v;
    return `<div class="sl"><span>${esc(n)}${auto ? ` <label style="display:inline-flex;gap:3px;font-size:12px"><input type="checkbox" data-auto="${k}" ${isNaN(v) ? 'checked' : ''}>auto</label>` : ''}</span><input type="range" data-p="${k}" min="${a}" max="${b}" step="${s}" value="${vv}"><output>${isNaN(v) ? 'auto' : +(+vv).toFixed(2)}</output></div>`; }).join('')).join('');
}

// ------------------------------------------------------------------ wiring
function toast(t) { const e = $('toast'); e.textContent = t; e.style.display = 'block'; clearTimeout(toast.t); toast.t = setTimeout(() => e.style.display = 'none', 3200); }
const bindRange = (id, fn) => { const e = $(id); e.addEventListener('input', () => { const o = e.nextElementSibling; if (o && o.tagName === 'OUTPUT') o.textContent = e.value; fn(+e.value); }); };
$('openBtn').onclick = $('openBtn2').onclick = () => $('fileIn').click();
$('fileIn').onchange = e => { openFiles([...e.target.files]); e.target.value = ''; };
for (const t of [document.body]) { t.addEventListener('dragover', e => { e.preventDefault(); }); t.addEventListener('drop', e => { e.preventDefault(); if (e.dataTransfer.files.length) openFiles([...e.dataTransfer.files]); }); }
$('thumbs').onclick = e => { const b = e.target.closest('.thumb'); if (b) select(+b.dataset.i); };
$('seriesTable').onclick = e => { const r = e.target.closest('tr[data-i]'); if (r) select(+r.dataset.i); };
$('helpBtn').onclick = () => $('helpModal').classList.add('on'); $('helpClose').onclick = () => $('helpModal').classList.remove('on');
$('tabs').onclick = e => { const b = e.target.closest('button'); if (!b) return; document.querySelectorAll('#tabs button').forEach(x => x.classList.toggle('on', x === b)); document.querySelectorAll('.tab').forEach(t => t.classList.toggle('on', t.id === 'tab-' + b.dataset.tab)); if (b.dataset.tab === 'save') { drawCharts(); updateSeries(); } if (b.dataset.tab === 'lib') renderLibrary(); };
$('viewSeg').onclick = e => { const b = e.target.closest('button'); if (!b) return; st.view.mode = b.dataset.v; refreshView(); };
$('toolSeg').onclick = e => { const b = e.target.closest('button'); if (!b) return; annCommit(); ann.sel = -1; document.querySelectorAll('#annSeg button').forEach(x => x.classList.remove('on')); st.tool = b.dataset.t; document.querySelectorAll('#toolSeg button').forEach(x => x.classList.toggle('on', x === b)); stage.className = st.tool === 'pan' ? 'pan' : 'draw';
  if (st.tool !== 'pan' && st.tool !== 'measure') { document.querySelector('#tabs [data-tab=fix]').click(); } st.draft = null; draftChanged(); draw(); };
$('fitBtn').onclick = () => { fit(); draw(); }; $('oneBtn').onclick = () => { const w = stage.clientWidth, h = stage.clientHeight, im = cur(); if (!im) return; const cx = (w / 2 - st.ox) / st.z, cy = (h / 2 - st.oy) / st.z; st.z = 1; st.ox = w / 2 - cx; st.oy = h / 2 - cy; draw(); };
$('stackSel').onchange = e => { st.stackId = e.target.value; stackChanged(true); };
$('stNew').onclick = openTemplates;
$('stEdit').onclick = () => { const s = stack(); if (s.builtin) { const c = IMC.stackSample3Generic(); openEditor(c, true); } else openEditor(s, false); };
$('stDup').onclick = () => { const s = stack(), c = s.builtin ? IMC.stackSample3Generic() : JSON.parse(JSON.stringify(s)); if (!s.builtin) c.name = 'Copy of ' + s.name; openEditor(c, true); };
$('stDel').onclick = async () => { const s = stack(); if (s.builtin || s.ready) return; if ($('stDel').dataset.arm !== s.id) { $('stDel').dataset.arm = s.id; $('stDel').textContent = 'Click again to delete'; setTimeout(() => { $('stDel').dataset.arm = ''; $('stDel').textContent = 'Delete'; }, 3000); return; }
  $('stDel').dataset.arm = ''; $('stDel').textContent = 'Delete'; st.stacks = st.stacks.filter(x => x !== s); await persistStack(s, true); st.stackId = 'builtin-sample3'; renderStackSel(); stackChanged(true); toast('Stack deleted'); };
$('stImp').onclick = () => $('stackIn').click();
$('stackIn').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { const s = IMC.parseStack(await f.text()); if (s.builtin) { toast('That file describes the built-in stack'); return; } openEditor(s, true); } catch (err) { toast('Cannot read: ' + err.message); } };
$('edLayers').addEventListener('input', edInput); $('edLines').addEventListener('input', edInput); $('edLines').addEventListener('change', edInput);
$('edLayers').addEventListener('click', e => { const tr = e.target.closest('tr[data-i]'); if (tr) { ed.sel = +tr.dataset.i; [...$('edLayers').tBodies[0].rows].forEach((r, i) => r.classList.toggle('sel', i === ed.sel)); } });
$('edLines').addEventListener('focusin', e => { const tr = e.target.closest('tr[data-k]'); if (tr) { const l = ed.s.lines[+tr.dataset.k]; $('edHelp').textContent = IMC.CUES[l.cue][0] + ': ' + IMC.CUES[l.cue][1]; } });
$('edAdd').onclick = () => { const s = ed.s, i = Math.max(0, Math.min(ed.sel, s.layers.length - 2)); s.layers.splice(i + 1, 0, { name: 'New layer', colour: LINE_PAL[(s.layers.length + 2) % LINE_PAL.length], minUm: 0.2, maxUm: 10 }); s.lines.splice(i + 1, 0, { cue: 'REGION_BRIGHTER', smooth: 1, rough: false, even: 0, anchor: false }); ed.sel = i + 1; renderEditor(); };
$('edRem').onclick = () => { const s = ed.s; if (s.layers.length <= 2) return; s.layers.splice(ed.sel, 1); s.lines.splice(Math.min(ed.sel, s.lines.length - 1), 1); ed.sel = Math.min(ed.sel, s.layers.length - 1); renderEditor(); };
$('edUp').onclick = () => edMove(-1); $('edDown').onclick = () => edMove(1);
$('edCancel').onclick = () => $('edModal').classList.remove('on'); $('edSave').onclick = edSave;
$('edExport').onclick = () => { ed.s.name = $('edName').value.trim() || ed.s.name; saveFile(ed.s.name.replace(/[^A-Za-z0-9_\- ]+/g, '_').trim().replace(/ /g, '_') + '.imcstack', new Blob([IMC.stackToText(ed.s)], { type: 'text/plain' })); };
$('barUm').onchange = e => { st.barUm = +e.target.value || 7.5; for (const im of st.imgs) { im.barUm = st.barUm; if (im.res) analyse(im); } };
$('pxTyped').onchange = e => { st.pxTyped = +e.target.value || 0; for (const im of st.imgs) { im.pxTyped = st.pxTyped; if (im.res) analyse(im); } };
$('mode').value = st.params.mode; $('mode').onchange = e => { st.params.mode = +e.target.value; saveParams(); schedule(); };
$('removeGreen').onchange = e => { st.removeGreen = e.target.checked; schedule(); };
$('normalise').checked = st.params.normalise; $('normalise').onchange = e => { st.params.normalise = e.target.checked; saveParams(); schedule(); };
bindRange('rot', v => { const im = cur(); if (!im) return; im.rot = v; $('rotOut').textContent = v.toFixed(2) + '°'; im.corr = []; schedule(); });
$('autoLevel').onclick = () => { const im = cur(); if (!im || !im.res) return; const r = im.res, line = r.kind === 'builtin' ? r.b[4] : r.b[IMC.anchorOf(im.stackSnap)], n = line.length; let sx = 0, sy = 0, sxx = 0, sxy = 0;
  for (let x = 0; x < n; x++) { sx += x; sy += line[x]; sxx += x * x; sxy += x * line[x]; } const tilt = Math.atan((n * sxy - sx * sy) / (n * sxx - sx * sx)) * 180 / Math.PI;
  im.rot = Math.max(-5, Math.min(5, +(im.rot + tilt).toFixed(2))); $('rot').value = im.rot; $('rotOut').textContent = im.rot.toFixed(2) + '°'; im.corr = []; analyse(im); };
$('resetRot').onclick = () => { const im = cur(); if (!im) return; im.rot = 0; $('rot').value = 0; $('rotOut').textContent = '0.00°'; im.corr = []; analyse(im); };
$('adv').addEventListener('input', e => { const k = e.target.dataset.p; if (k) { st.params[k] = +e.target.value; e.target.nextElementSibling.textContent = +(+e.target.value).toFixed(2); const a = $('adv').querySelector(`[data-auto="${k}"]`); if (a) a.checked = false; saveParams(); schedule(); } });
$('adv').addEventListener('change', e => { const k = e.target.dataset.auto; if (k) { st.params[k] = e.target.checked ? NaN : +$('adv').querySelector(`[data-p="${k}"]`).value; renderAdv(); saveParams(); schedule(); } });
$('advReset').onclick = () => { st.params = IMC.defaultParams(); saveParams(); renderAdv(); $('mode').value = 0; schedule(); };
$('runAll').onclick = () => { for (const im of st.imgs) analyse(im); };
$('showLines').onchange = e => { const k = e.target.dataset.k; if (k != null) { st.view.show[k] = e.target.checked; saveView(); draw(); } };
$('pickLines').onchange = e => { const k = e.target.dataset.k; if (k != null) st.pick = +k; };
bindRange('lineW', v => { st.view.lineW = v; saveView(); draw(); }); $('nums').onchange = e => { st.view.nums = e.target.checked; saveView(); draw(); };
for (const [id, k] of [['vB', 'B'], ['vC', 'C'], ['vS', 'S']]) bindRange(id, v => { st.view[k] = v; saveView(); draw(); });
$('vReset').onclick = () => { for (const [id, k] of [['vB', 'B'], ['vC', 'C'], ['vS', 'S']]) { st.view[k] = 100; $(id).value = 100; $(id).nextElementSibling.textContent = 100; } saveView(); draw(); };
for (let i = 0; i < 4; i++) bindRange('fc' + i, v => { st.view.fc[i] = v; saveView(); refreshSoon(); });
bindRange('eLo', v => { st.view.eLo = v; refreshSoon(); }); bindRange('eHi', v => { st.view.eHi = v; refreshSoon(); }); bindRange('eSig', v => { st.view.eSig = v; refreshSoon(); });
$('eBands').onchange = e => { st.view.eBands = e.target.checked; refreshSoon(); };
$('presets').onclick = async e => { const b = e.target.closest('button'); if (!b) return; const p = b.dataset.p, im = cur(); if (p === 'back') { st.view.mode = 'image'; refreshView(); return; } if (!im || !im.res) return;
  let win, pick, label;
  if (p === 'line') { win = (await call({ op: 'window', key: im.key, k: st.pick })).win; pick = st.pick; label = 'the grey around ' + lineNames()[pick].n; }
  else { const w = +p; win = (await call({ op: 'window', key: im.key, which: w })).win; pick = [3, 1, 5][w]; label = ['Cu6Sn5 / Sn', 'Ni / IMC', 'Cu3Sn / Cu6Sn5'][w]; }
  st.view.eLo = +win[0].toFixed(1); st.view.eHi = +win[1].toFixed(1); $('eLo').value = st.view.eLo; $('eHi').value = st.view.eHi; $('eLo').nextElementSibling.textContent = st.view.eLo; $('eHi').nextElementSibling.textContent = st.view.eHi;
  st.pick = pick; renderLineLists(); $('edgeInfo').textContent = `Showing ${label} (grey ${Math.round(win[0])}–${Math.round(win[1])}). Line '${lineNames()[pick].n}' selected: trace it, then Snap.`;
  st.view.mode = 'edges'; refreshView(); };
$('snapBtn').onclick = () => useDraft(true); $('asDrawnBtn').onclick = () => useDraft(false); $('cancelDraw').onclick = () => { st.draft = null; draftChanged(); draw(); };
$('undoBtn').onclick = () => { const im = cur(); if (im && im.corr.length) { im.corr.pop(); analyse(im); renderCorr(); } };
$('clearBtn').onclick = () => { const im = cur(); if (im && im.corr.length) { im.corr = []; analyse(im); renderCorr(); } };
$('measClear').onclick = () => { const im = cur(); if (im) { im.measures = []; renderMeasures(); draw(); } };
$('cmBtn').onclick = () => $('cmIn').click(); $('cmIn').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) importClassMap(f); };
$('saveAll').onclick = saveAll;
$('saveCsv').onclick = () => { const im = cur(); if (im && im.res) saveFile(baseName(im) + '_thickness.csv', new Blob([thicknessCsv(im)], { type: 'text/csv' })); };
$('savePng').onclick = async () => { const im = cur(); if (im && im.res) saveFile(baseName(im) + '_annotated.png', await annotatedBlob(im)); };
$('copyRes').onclick = () => { const im = cur(); if (im && im.res) copyText(summaryText(im)); };
$('saveStack').onclick = () => { const s = stack(); saveFile(s.name.replace(/[^A-Za-z0-9_\- ]+/g, '_').trim().replace(/ /g, '_') + '.imcstack', new Blob([IMC.stackToText(s)], { type: 'text/plain' })); };
$('saveSet').onclick = () => saveFile('IMC_settings.json', new Blob([JSON.stringify(settingsObj(), null, 1)], { type: 'application/json' }));
$('loadSet').onclick = () => $('setIn').click();
$('setIn').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { const o = JSON.parse(await f.text()); if (o.params) { st.params = Object.assign(IMC.defaultParams(), o.params); for (const k of ['tCu', 'tNiB', 'tIMC', 'tVoid', 'tDark']) if (st.params[k] === null) st.params[k] = NaN; saveParams(); renderAdv(); $('mode').value = st.params.mode; }
  if (o.view) { Object.assign(st.view, o.view); saveView(); } if (o.barUm) { st.barUm = o.barUm; $('barUm').value = o.barUm; } st.pxTyped = o.pxTyped || 0; $('pxTyped').value = st.pxTyped || '';
  const s = st.stacks.find(x => x.name === o.stack); if (s) { st.stackId = s.id; $('stackSel').value = s.id; stackChanged(false); } const im = cur(); if (im && o.rotation != null) { im.rot = o.rotation; $('rot').value = im.rot; } schedule(); toast('Settings loaded'); } catch (err) { toast('Cannot read settings'); } };
$('seriesCsv').onclick = () => saveFile('IMC_series.csv', new Blob([seriesCsv()], { type: 'text/csv' })); $('seriesCopy').onclick = () => copyText(seriesCsv());
$('trainBtn').onclick = trainingZip;
window.addEventListener('claude:export', e => { try { const rows = resultRows(cur()).map(x => ({ Layer: x.name, 'Mean (µm)': f2(x.st[0]), 'SD (µm)': f2(x.st[1]), Median: f2(x.st[2]) })); e.detail.setRows('#rt', rows); } catch (err) { } });

// ------------------------------------------------------------------ annotation layer (text, shapes, scale bar) – separate from the measured lines
const ann = { sel: -1, drag: null, editing: -1, show: true, col: LS.get('imc.annCol', '#ffeb3b'), w: LS.get('imc.annW', 3), size: LS.get('imc.annSize', 32), barUm: LS.get('imc.annBarUm', 10) };
const annList = im => im.ann || (im.ann = []);
const annScale = im => Math.max(1, im.work.width / 1000);
const isAnnTool = () => st.tool.startsWith('a-');
function annPush(im) { (im.annHist || (im.annHist = [])).push(JSON.stringify(annList(im))); if (im.annHist.length > 100) im.annHist.shift(); }
function annPxum(im) { return im.res ? im.res.pxumOrig : 0; }
function annBox(a, o) {
  if (a.t === 'text') { o.font = `700 ${a.size}px Archivo, sans-serif`; const w = o.measureText(a.text || ' ').width; return [a.x1, a.y1, a.x1 + w, a.y1 + a.size * 1.15]; }
  if (a.t === 'bar') { const L = a.um * a.pxum; return [a.x1, a.y1 - a.size * 1.3, a.x1 + L, a.y1 + a.w]; }
  return [Math.min(a.x1, a.x2), Math.min(a.y1, a.y2), Math.max(a.x1, a.x2), Math.max(a.y1, a.y2)];
}
function drawAnn(o, im, z, ox, oy) {
  const list = annList(im); if (!ann.show || !list.length) return;
  o.save();
  list.forEach((a, i) => {
    const X = x => x * z + ox, Y = y => y * z + oy, lw = Math.max(1, a.w * z);
    o.strokeStyle = a.col; o.fillStyle = a.col; o.lineWidth = lw; o.lineCap = 'round'; o.lineJoin = 'round'; o.setLineDash([]);
    if (a.t === 'line' || a.t === 'arrow') { o.beginPath(); o.moveTo(X(a.x1), Y(a.y1)); o.lineTo(X(a.x2), Y(a.y2)); o.stroke();
      if (a.t === 'arrow') { const ang = Math.atan2(a.y2 - a.y1, a.x2 - a.x1), hl = Math.max(10, a.w * 4.5) * z; o.beginPath(); o.moveTo(X(a.x2), Y(a.y2));
        o.lineTo(X(a.x2) - hl * Math.cos(ang - 0.45), Y(a.y2) - hl * Math.sin(ang - 0.45)); o.lineTo(X(a.x2) - hl * Math.cos(ang + 0.45), Y(a.y2) - hl * Math.sin(ang + 0.45)); o.closePath(); o.fill(); } }
    else if (a.t === 'rect') { const [x1, y1, x2, y2] = annBox(a); o.strokeRect(X(x1), Y(y1), (x2 - x1) * z, (y2 - y1) * z); }
    else if (a.t === 'ellipse') { const [x1, y1, x2, y2] = annBox(a); o.beginPath(); o.ellipse(X((x1 + x2) / 2), Y((y1 + y2) / 2), Math.max(0.5, (x2 - x1) / 2 * z), Math.max(0.5, (y2 - y1) / 2 * z), 0, 0, 2 * Math.PI); o.stroke(); }
    else if (a.t === 'text' && i !== ann.editing) { o.font = `700 ${a.size * z}px Archivo, sans-serif`; o.textBaseline = 'top'; o.lineWidth = Math.max(1, a.size * z / 7); o.strokeStyle = 'rgba(0,0,0,.55)'; o.strokeText(a.text, X(a.x1), Y(a.y1)); o.fillText(a.text, X(a.x1), Y(a.y1)); o.textBaseline = 'alphabetic'; }
    else if (a.t === 'bar') { const L = a.um * a.pxum; o.fillRect(X(a.x1), Y(a.y1), L * z, Math.max(1, a.w * z)); o.font = `700 ${a.size * z}px Archivo, sans-serif`; o.textAlign = 'center'; o.textBaseline = 'bottom';
      const lab = `${a.um} µm`; o.lineWidth = Math.max(1, a.size * z / 7); o.strokeStyle = 'rgba(0,0,0,.55)'; o.strokeText(lab, X(a.x1 + L / 2), Y(a.y1) - 4 * z); o.fillText(lab, X(a.x1 + L / 2), Y(a.y1) - 4 * z); o.textAlign = 'start'; o.textBaseline = 'alphabetic'; }
  });
  o.restore();
}
function drawAnnSel(o, im) {
  const a = annList(im)[ann.sel]; if (!a || !ann.show) return; const [x1, y1, x2, y2] = annBox(a, o), X = x => x * st.z + st.ox, Y = y => y * st.z + st.oy;
  o.save(); o.strokeStyle = '#00e5ff'; o.lineWidth = 1; o.setLineDash([4, 3]); o.strokeRect(X(x1) - 4, Y(y1) - 4, (x2 - x1) * st.z + 8, (y2 - y1) * st.z + 8); o.setLineDash([]);
  o.fillStyle = '#00e5ff'; for (const [hx, hy] of annHandles(a)) o.fillRect(X(hx) - 5, Y(hy) - 5, 10, 10); o.restore();
}
function annHandles(a) { if (a.t === 'text') return []; if (a.t === 'bar') return [[a.x1 + a.um * a.pxum, a.y1 + a.w / 2]]; return [[a.x1, a.y1], [a.x2, a.y2]]; }
function annHit(im, p) {
  const list = annList(im), tol = 7 / st.z, o = ov.getContext('2d');
  const a0 = list[ann.sel]; if (a0) { const h = annHandles(a0); for (let k = 0; k < h.length; k++) if (Math.hypot(p[0] - h[k][0], p[1] - h[k][1]) < tol * 1.4) return { i: ann.sel, h: k }; }
  for (let i = list.length - 1; i >= 0; i--) { const a = list[i];
    if (a.t === 'line' || a.t === 'arrow') { const dx = a.x2 - a.x1, dy = a.y2 - a.y1, L = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((p[0] - a.x1) * dx + (p[1] - a.y1) * dy) / L));
      if (Math.hypot(p[0] - a.x1 - t * dx, p[1] - a.y1 - t * dy) < tol + a.w / 2) return { i, h: -1 }; continue; }
    const [x1, y1, x2, y2] = annBox(a, o); if (p[0] >= x1 - tol && p[0] <= x2 + tol && p[1] >= y1 - tol && p[1] <= y2 + tol) return { i, h: -1 }; }
  return null;
}
function annDown(im, p) {
  const t = st.tool.slice(2);
  if (t === 'select') { const h = annHit(im, p); ann.sel = h ? h.i : -1; if (h) { annPush(im); ann.drag = { i: h.i, h: h.h, p0: p, a0: JSON.parse(JSON.stringify(annList(im)[h.i])), moved: false }; } annUi(); draw(); return; }
  if (t === 'text') { const h = annHit(im, p); if (h && annList(im)[h.i].t === 'text') { ann.sel = h.i; annEdit(im, h.i); return; } annEditNew(im, p); return; }
  const s = annScale(im);
  if (t === 'bar') { const px = annPxum(im); if (!px) { toast('The scale is needed: wait for the detection to finish'); return; } annPush(im);
    annList(im).push({ t: 'bar', x1: p[0], y1: p[1], um: ann.barUm, pxum: px, w: ann.w * s * 1.5, size: ann.size * s * 0.7, col: ann.col }); ann.sel = annList(im).length - 1; annUi(); draw(); return; }
  annPush(im); annList(im).push({ t, x1: p[0], y1: p[1], x2: p[0], y2: p[1], w: ann.w * s, col: ann.col }); ann.sel = annList(im).length - 1; ann.drag = { i: ann.sel, h: 1, p0: p, create: true };
}
function annMoveTo(im, p) {
  const d = ann.drag; if (!d) return false; const a = annList(im)[d.i]; if (!a) return false;
  if (d.h === -1) { const dx = p[0] - d.p0[0], dy = p[1] - d.p0[1]; a.x1 = d.a0.x1 + dx; a.y1 = d.a0.y1 + dy; if (a.x2 != null) { a.x2 = d.a0.x2 + dx; a.y2 = d.a0.y2 + dy; } }
  else if (a.t === 'bar') { a.um = Math.max(0.1, +((p[0] - a.x1) / a.pxum).toFixed(p[0] - a.x1 > 20 * a.pxum ? 0 : 1)); }
  else if (d.h === 0) { a.x1 = p[0]; a.y1 = p[1]; } else { a.x2 = p[0]; a.y2 = p[1]; }
  d.moved = true; draw(); return true;
}
function annUp(im) {
  const d = ann.drag; ann.drag = null; if (!d) return; const list = annList(im), a = list[d.i];
  if (d.create && a && Math.hypot(a.x2 - a.x1, a.y2 - a.y1) * st.z < 4) { list.splice(d.i, 1); im.annHist.pop(); ann.sel = -1; }
  else if (!d.create && !d.moved) im.annHist.pop();
  annUi(); draw();
}
const annInput = () => $('annText');
function annEditNew(im, p) { annPush(im); annList(im).push({ t: 'text', x1: p[0], y1: p[1], text: '', size: ann.size * annScale(im), col: ann.col }); annEdit(im, annList(im).length - 1, true); }
function annEdit(im, i, isNew) {
  const a = annList(im)[i], e = annInput(); if (!isNew) annPush(im); ann.editing = i; ann.sel = i; ann.editNew = !!isNew;
  e.value = a.text; e.style.display = 'block'; e.style.left = (a.x1 * st.z + st.ox) + 'px'; e.style.top = (a.y1 * st.z + st.oy) + 'px';
  e.style.font = `700 ${Math.max(12, a.size * st.z)}px Archivo, sans-serif`; e.style.color = a.col; draw(); setTimeout(() => e.focus(), 0);
}
function annCommit(cancel) {
  const im = cur(), e = annInput(); if (ann.editing < 0 || !im) { e.style.display = 'none'; return; } const i = ann.editing, a = annList(im)[i]; ann.editing = -1; e.style.display = 'none';
  if (a) { if (cancel && ann.editNew) { annList(im).splice(i, 1); im.annHist.pop(); ann.sel = -1; } else if (!cancel) { a.text = e.value.trim(); if (!a.text) { annList(im).splice(i, 1); ann.sel = -1; } } }
  annUi(); draw();
}
function annUi() {
  const im = cur(); if (im) wkSave(im);
  const a = im ? annList(im)[ann.sel] : null; $('annDel').disabled = !a; $('annUndo').disabled = !(im && im.annHist && im.annHist.length); $('annClear').disabled = !(im && annList(im).length);
  $('annCount').textContent = im && annList(im).length ? annList(im).length + ' item' + (annList(im).length > 1 ? 's' : '') : '';
  if (a) { $('annCol').value = a.col; const s = annScale(im); if (a.w != null) $('annW').value = String(Math.round(a.t === 'bar' ? a.w / s / 1.5 : a.w / s)); if (a.size != null) $('annSize').value = String(Math.round(a.size / s / (a.t === 'bar' ? 0.7 : 1))); if (a.t === 'bar') $('annBarUm').value = a.um; }
}
function annSetProp(k, v) {
  ann[k] = v; LS.set('imc.ann' + k[0].toUpperCase() + k.slice(1), v); const im = cur(); if (!im) return; const a = annList(im)[ann.sel]; if (!a) return; annPush(im); const s = annScale(im);
  if (k === 'col') a.col = v; else if (k === 'w' && a.w != null) a.w = v * s * (a.t === 'bar' ? 1.5 : 1); else if (k === 'size' && a.size != null) a.size = v * s * (a.t === 'bar' ? 0.7 : 1); else if (k === 'barUm' && a.t === 'bar') a.um = v; else im.annHist.pop();
  if (ann.editing === ann.sel) { annInput().style.color = a.col; }
  annUi(); draw();
}
function annDelete() { const im = cur(); if (!im || ann.sel < 0) return; annPush(im); annList(im).splice(ann.sel, 1); ann.sel = -1; annUi(); draw(); }
function annUndoFn() { const im = cur(); if (!im || !im.annHist || !im.annHist.length) return; annCommit(true); im.ann = JSON.parse(im.annHist.pop()); ann.sel = -1; annUi(); draw(); }
function setAnnTool(t) {
  annCommit(); st.tool = t; document.querySelectorAll('#annSeg button').forEach(x => x.classList.toggle('on', x.dataset.t === t)); document.querySelectorAll('#toolSeg button').forEach(x => x.classList.remove('on'));
  stage.className = t === 'a-select' ? 'sel' : 'draw'; st.draft = null; draftChanged();
  showHint({ 'a-select': 'Click an item to select it, drag to move, drag a square handle to resize · Delete removes it · double-click a text to edit', 'a-text': 'Click where the text goes, type, then Enter', 'a-bar': 'Click where the scale bar starts (its length is set in the bar)' }[t] || 'Drag on the image to draw'); setTimeout(() => showHint(''), 4000);
}
$('annBtn').onclick = () => { const on = $('annBar').classList.toggle('on'); $('annBtn').classList.toggle('on', on); if (on) setAnnTool('a-select'); else { annCommit(); $('toolSeg').querySelector('[data-t=pan]').click(); } };
$('annSeg').onclick = e => { const b = e.target.closest('button'); if (b) setAnnTool(b.dataset.t); };
$('annCol').value = ann.col; $('annW').value = String(ann.w); $('annSize').value = String(ann.size); $('annBarUm').value = ann.barUm; $('annShow').checked = true;
$('annCol').oninput = e => annSetProp('col', e.target.value);
$('annW').onchange = e => annSetProp('w', +e.target.value); $('annSize').onchange = e => annSetProp('size', +e.target.value);
$('annBarUm').onchange = e => { const v = +e.target.value; if (v > 0) annSetProp('barUm', v); };
$('annDel').onclick = annDelete; $('annUndo').onclick = annUndoFn;
$('annClear').onclick = () => { const im = cur(); if (!im || !annList(im).length) return; if ($('annClear').dataset.arm !== '1') { $('annClear').dataset.arm = '1'; $('annClear').textContent = 'Click again'; setTimeout(() => { $('annClear').dataset.arm = ''; $('annClear').textContent = 'Clear all'; }, 3000); return; }
  $('annClear').dataset.arm = ''; $('annClear').textContent = 'Clear all'; annPush(im); im.ann = []; ann.sel = -1; annUi(); draw(); };
$('annShow').onchange = e => { ann.show = e.target.checked; draw(); };
annInput().addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); annCommit(); } else if (e.key === 'Escape') { e.preventDefault(); annCommit(true); } e.stopPropagation(); });
annInput().addEventListener('blur', () => annCommit());
async function annImport(file) { const im = cur(); if (!im) return; try { const o = JSON.parse(await file.text()); const list = Array.isArray(o) ? o : o.annotations; if (!Array.isArray(list)) throw 0; annPush(im); im.ann = list.filter(a => a && a.t); annUi(); draw(); toast(im.ann.length + ' annotations loaded'); } catch (e) { toast('Cannot read this annotation file'); } }
$('annLoad').onclick = () => $('annIn').click(); $('annIn').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) annImport(f); };
$('annSave').onclick = () => { const im = cur(); if (im) saveFile(baseName(im) + '_annotations.json', new Blob([JSON.stringify({ image: im.name, annotations: annList(im) }, null, 1)], { type: 'application/json' })); };

// ------------------------------------------------------------------ saved work: each image is recognised by the SHA-1 of its file
const WK = { db: null, mem: new Map(), timers: new Map() };
function idbOpen() { return new Promise(res => { try { const r = indexedDB.open('imc-layer-studio', 2); r.onupgradeneeded = () => { const d = r.result; for (const [n, k] of [['work', 'sha1'], ['img', 'sha1'], ['meta', null]]) if (!d.objectStoreNames.contains(n)) d.createObjectStore(n, k ? { keyPath: k } : undefined); }; r.onsuccess = () => res(r.result); r.onerror = () => res(null); } catch (e) { res(null); } }); }
const wkReady = idbOpen().then(d => { WK.db = d; });
async function wkGet(sha1) { await wkReady; if (!WK.db) return WK.mem.get(sha1) || null; return new Promise(res => { try { const q = WK.db.transaction('work').objectStore('work').get(sha1); q.onsuccess = () => res(q.result || null); q.onerror = () => res(null); } catch (e) { res(null); } }); }
async function wkPut(rec) { await wkReady; WK.mem.set(rec.sha1, rec); if (!WK.db) return; return new Promise(res => { try { const t = WK.db.transaction('work', 'readwrite'); t.objectStore('work').put(rec); t.oncomplete = res; t.onerror = res; } catch (e) { res(); } }); }
async function wkDel(sha1) { await wkReady; WK.mem.delete(sha1); if (!WK.db) return; return new Promise(res => { try { const t = WK.db.transaction('work', 'readwrite'); t.objectStore('work').delete(sha1); t.oncomplete = res; t.onerror = res; } catch (e) { res(); } }); }
async function wkAll() { await wkReady; if (!WK.db) return [...WK.mem.values()]; return new Promise(res => { try { const q = WK.db.transaction('work').objectStore('work').getAll(); q.onsuccess = () => res(q.result || []); q.onerror = () => res([]); } catch (e) { res([]); } }); }
async function sha1Of(buf) {
  try { if (crypto && crypto.subtle) { const h = new Uint8Array(await crypto.subtle.digest('SHA-1', buf)); return [...h].map(b => b.toString(16).padStart(2, '0')).join(''); } } catch (e) { }
  // fallback when Web Crypto is unavailable: same SHA-1, in plain JS
  const b = new Uint8Array(buf), l = b.length, n = ((l + 8 >> 6) + 1) << 4, w = new Int32Array(n); for (let i = 0; i < l; i++) w[i >> 2] |= b[i] << (24 - (i & 3) * 8);
  w[l >> 2] |= 0x80 << (24 - (l & 3) * 8); w[n - 1] = l * 8; w[n - 2] = Math.floor(l / 0x20000000);
  let h0 = 0x67452301, h1 = 0xefcdab89 | 0, h2 = 0x98badcfe | 0, h3 = 0x10325476, h4 = 0xc3d2e1f0 | 0; const W = new Int32Array(80), rl = (x, c) => (x << c) | (x >>> (32 - c));
  for (let i = 0; i < n; i += 16) { for (let t = 0; t < 80; t++) W[t] = t < 16 ? w[i + t] : rl(W[t - 3] ^ W[t - 8] ^ W[t - 14] ^ W[t - 16], 1);
    let a = h0, bb = h1, c = h2, d = h3, e = h4; for (let t = 0; t < 80; t++) { const f = t < 20 ? (bb & c) | (~bb & d) : t < 40 ? bb ^ c ^ d : t < 60 ? (bb & c) | (bb & d) | (c & d) : bb ^ c ^ d, k = t < 20 ? 0x5a827999 : t < 40 ? 0x6ed9eba1 : t < 60 ? 0x8f1bbcdc | 0 : 0xca62c1d6 | 0;
      const tmp = (rl(a, 5) + f + e + k + W[t]) | 0; e = d; d = c; c = rl(bb, 30); bb = a; a = tmp; }
    h0 = (h0 + a) | 0; h1 = (h1 + bb) | 0; h2 = (h2 + c) | 0; h3 = (h3 + d) | 0; h4 = (h4 + e) | 0; }
  return [h0, h1, h2, h3, h4].map(x => (x >>> 0).toString(16).padStart(8, '0')).join('');
}
function wkRecord(im) {
  const s = im.stackSnap || stack(), rows = resultRows(im);
  return { sha1: im.sha1, app: 'IMC layer studio', version: 1, name: im.name, w: im.w, h: im.h, savedAt: new Date().toISOString(),
    rot: im.rot, barUm: im.barUm, pxTyped: im.pxTyped, removeGreen: st.removeGreen, stackId: s.id, stackName: s.name, stackText: s.builtin ? null : IMC.stackToText(s),
    params: s.builtin ? st.params : null, corr: im.corr, ann: im.ann || [], measures: im.measures.map(m => ({ x1: m.x1, y1: m.y1, x2: m.x2, y2: m.y2, len: m.len, auto: m.auto })),
    cond: im.cond || '', reviewed: !!im.reviewed,
    results: im.res ? { pxum: im.res.pxumOrig, aged: im.res.kind === 'builtin' ? im.res.aged : undefined, rows: rows.map(r => ({ layer: r.name.replace(/\s+/g, ' '), mean: +r.st[0].toFixed(3), sd: +r.st[1].toFixed(3), median: +r.st[2].toFixed(3), p10: +r.st[3].toFixed(3), p90: +r.st[4].toFixed(3), estimate: r.est })) } : null };
}
function wkSave(im) { if (!im || !im.sha1 || !im.restored) return; clearTimeout(WK.timers.get(im.sha1)); WK.timers.set(im.sha1, setTimeout(async () => { im.saved = wkRecord(im); im.saved.thumb = im.thumb; await wkPut(im.saved); await folderSave(im, im.saved, false); if (im === cur()) wkStatus(); if ($('tab-lib').classList.contains('on')) renderLibrary(); }, 800)); }
function fmtDate(iso) { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleString([], { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }); }
function wkSummary(r) { const p = []; if (r.corr && r.corr.length) p.push(r.corr.length + ' line correction' + (r.corr.length > 1 ? 's' : '')); if (r.ann && r.ann.length) p.push(r.ann.length + ' annotation' + (r.ann.length > 1 ? 's' : ''));
  if (r.measures && r.measures.length) p.push(r.measures.length + ' spot check' + (r.measures.length > 1 ? 's' : '')); if (r.rot) p.push('turned ' + (+r.rot).toFixed(2) + '°'); if (r.pxTyped > 0) p.push('scale ' + r.pxTyped + ' px/µm typed');
  p.push('stack ' + short(r.stackName || '')); return p.join(', '); }
// apply a saved record to an open image (before its detection runs)
async function wkApply(im, r) {
  im.rot = +r.rot || 0; im.corr = Array.isArray(r.corr) ? r.corr : []; im.ann = Array.isArray(r.ann) ? r.ann : []; im.measures = Array.isArray(r.measures) ? r.measures : [];
  if (r.barUm > 0) im.barUm = r.barUm; im.pxTyped = r.pxTyped > 0 ? r.pxTyped : 0; im.cond = r.cond || ''; im.reviewed = !!r.reviewed; im.annHist = [];
  let s = st.stacks.find(x => x.id === r.stackId);
  if (!s && r.stackText) { s = fromText(r.stackText, r.stackId || 'u' + Date.now().toString(36)); if (s) { if (st.stacks.some(x => x.name.toLowerCase() === s.name.toLowerCase())) s.name += ' (restored)'; st.stacks.push(s); await persistStack(s); renderStackSel(); } }
  if (s) im.stackId = s.id;
  if (s && s.builtin && r.params) { st.params = Object.assign(IMC.defaultParams(), r.params); for (const k of ['tCu', 'tNiB', 'tIMC', 'tVoid', 'tDark']) if (st.params[k] === null) st.params[k] = NaN; saveParams(); renderAdv(); $('mode').value = st.params.mode; $('normalise').checked = st.params.normalise; }
  im.saved = r;
}
async function wkStatus() {
  const im = cur(), e = $('wkInfo'); if (!im) { e.textContent = 'Open an image: its work is saved in this browser and comes back when you open the same file again.'; return; }
  const r = im.saved; e.innerHTML = `<b>${esc(im.name)}</b> · SHA-1 <code>${esc((im.sha1 || '…').slice(0, 12))}</code><br>` + (im.wasKnown ? `Recognised: work of ${esc(fmtDate(im.wasKnown))} restored.<br>` : '') +
    (r ? `Saved ${esc(fmtDate(r.savedAt))}: ${esc(wkSummary(r))}.` : 'Nothing saved yet.');
  const all = await wkAll(); $('wkCount').textContent = all.length ? `${all.length} image${all.length > 1 ? 's' : ''} saved in this browser.` : '';
}
async function wkExport(all) {
  const list = all ? await wkAll() : (cur() && cur().sha1 ? [wkRecord(cur())] : []); if (!list.length) { toast('Nothing saved yet'); return; }
  const d = new Date(), stamp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  saveFile(all ? `IMC_saved_work_${stamp}.imcwork` : baseName(cur()) + '.imcwork', new Blob([JSON.stringify({ app: 'IMC layer studio', kind: 'saved work', version: 1, exported: d.toISOString(), items: list }, null, 1)], { type: 'application/json' }));
}
async function wkImport(file) {
  let o; try { o = JSON.parse(await file.text()); } catch (e) { toast('Cannot read this file'); return; }
  const items = Array.isArray(o.items) ? o.items : o.sha1 ? [o] : null; if (!items) { toast('This is not a saved-work file'); return; }
  let n = 0, kept = 0, applied = 0;
  for (const r of items) { if (!r || !/^[0-9a-f]{40}$/.test(r.sha1 || '')) continue; const old = await wkGet(r.sha1);
    if (old && old.savedAt > r.savedAt) { kept++; continue; } await wkPut(r); n++;
    for (const im of st.imgs) if (im.sha1 === r.sha1) { await wkApply(im, r); im.wasKnown = r.savedAt; analyse(im); applied++; } }
  toast(`${n} image${n !== 1 ? 's' : ''} imported${kept ? `, ${kept} kept (newer here)` : ''}${applied ? `, ${applied} open image${applied > 1 ? 's' : ''} updated` : ''}`); wkStatus();
}
$('wkExport').onclick = () => wkExport(false); $('wkExportAll').onclick = () => wkExport(true);
$('wkImport').onclick = () => $('wkIn').click(); $('wkIn').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) wkImport(f); };
$('wkForget').onclick = async () => { const im = cur(); if (!im || !im.sha1) return; const b = $('wkForget'); if (b.dataset.arm !== '1') { b.dataset.arm = '1'; b.textContent = 'Click again to forget'; setTimeout(() => { b.dataset.arm = ''; b.textContent = 'Forget this image'; }, 3000); return; }
  b.dataset.arm = ''; b.textContent = 'Forget this image'; clearTimeout(WK.timers.get(im.sha1)); await wkDel(im.sha1); im.saved = null; im.wasKnown = null; im.restored = false; toast('Saved work removed for this image (the open view is unchanged until you close the page)'); wkStatus(); };
$('reviewed').onchange = e => { const im = cur(); if (im) { im.reviewed = e.target.checked; wkSave(im); } };
$('cond').onchange = e => { const im = cur(); if (im) { im.cond = e.target.value.trim(); wkSave(im); } };

// ------------------------------------------------------------------ library: every processed image, in this browser and (optionally) in a folder on the PC
const LIB = { dir: null, dirName: '', canFolder: typeof window.showDirectoryPicker === 'function' };
async function idbReq(store, mode, fn) { await wkReady; if (!WK.db) return null; return new Promise(res => { try { const t = WK.db.transaction(store, mode), q = fn(t.objectStore(store)); t.oncomplete = () => res(q ? q.result : null); t.onerror = () => res(null); t.onabort = () => res(null); } catch (e) { res(null); } }); }
const imgPut = (sha1, name, type, blob) => idbReq('img', 'readwrite', s => s.put({ sha1, name, type, blob }));
const imgGet = sha1 => idbReq('img', 'readonly', s => s.get(sha1));
const metaPut = (k, v) => idbReq('meta', 'readwrite', s => s.put(v, k));
const metaGet = k => idbReq('meta', 'readonly', s => s.get(k));
function folderName(name, sha1) { return name.replace(/\.[A-Za-z0-9]+$/, '').replace(/[^A-Za-z0-9_\-]+/g, '_').slice(0, 60) + '_' + sha1.slice(0, 8); }
async function dirOk(ask) { const d = LIB.dir; if (!d) return false; try { const o = { mode: 'readwrite' }; if (await d.queryPermission(o) === 'granted') return true; if (ask && await d.requestPermission(o) === 'granted') return true; } catch (e) { } return false; }
async function writeFile(dir, path, data) { const parts = path.split('/'); let d = dir; for (const p of parts.slice(0, -1)) d = await d.getDirectoryHandle(p, { create: true });
  const fh = await d.getFileHandle(parts[parts.length - 1], { create: true }), w = await fh.createWritable(); await w.write(data); await w.close(); }
async function readFile(dir, path) { const parts = path.split('/'); let d = dir; for (const p of parts.slice(0, -1)) d = await d.getDirectoryHandle(p); return (await d.getFileHandle(parts[parts.length - 1])).getFile(); }
async function imgDir(im, create) { return LIB.dir.getDirectoryHandle(folderName(im.name, im.sha1), { create }); }
// light files written at every save; heavy images only with "Save everything"
async function folderSave(im, rec, heavy) {
  if (!LIB.dir || !(await dirOk(false))) return false;
  try { const d = await imgDir(im, true), b = baseName(im);
    try { await d.getDirectoryHandle('image').then(x => x.getFileHandle(im.name)); } catch (e) { const blob = im.file || (await imgGet(im.sha1) || {}).blob; if (blob) await writeFile(d, 'image/' + im.name, blob); }
    await writeFile(d, 'work.json', JSON.stringify(rec, null, 1));
    if (im.res) for (const f of await resultFiles(im, heavy)) await writeFile(d, f.path, f.data);
    return true; } catch (e) { toast('Folder not written: ' + (e.message || e)); return false; }
}
async function chooseFolder() {
  if (!LIB.canFolder) { toast('This view cannot write to a folder: use the offline file in Chrome or Edge'); return; }
  try { LIB.dir = await window.showDirectoryPicker({ id: 'imc-studio', mode: 'readwrite' }); } catch (e) { if (e && e.name !== 'AbortError') toast('Folder access refused here: use the offline file in Chrome or Edge'); return; }
  LIB.dirName = LIB.dir.name; await metaPut('dir', LIB.dir); toast('Main folder: ' + LIB.dirName);
  for (const im of st.imgs) if (im.res && im.sha1) await folderSave(im, wkRecord(im), false);
  renderLibrary();
}
async function scanFolder() {
  const out = []; if (!LIB.dir || !(await dirOk(false))) return out;
  try { for await (const [n, h] of LIB.dir.entries()) { if (h.kind !== 'directory') continue; try { const r = JSON.parse(await (await (await h.getFileHandle('work.json')).getFile()).text()); if (r && r.sha1) { r._folder = n; out.push(r); } } catch (e) { } } } catch (e) { }
  return out;
}
async function libItems() {
  const map = new Map(); for (const r of await wkAll()) map.set(r.sha1, Object.assign({ _browser: true }, r));
  for (const r of await scanFolder()) { const o = map.get(r.sha1); if (!o || r.savedAt > o.savedAt) map.set(r.sha1, Object.assign({ _browser: !!o }, r)); else o._folder = r._folder; }
  return [...map.values()].sort((a, b) => (b.savedAt || '').localeCompare(a.savedAt || ''));
}
let libCache = [];
async function renderLibrary() {
  const box = $('libList'); if (!box) return;
  $('libFolder').textContent = LIB.dir ? `Main folder: ${LIB.dirName}${await dirOk(false) ? '' : ' (click "Reconnect folder" to allow access again)'}` : LIB.canFolder ? 'No main folder yet: the work is kept in this browser only.' : 'Folders are not available in this view (they work in the offline file with Chrome or Edge). The work is kept in this browser; use Export to keep a copy.';
  $('libReconnect').style.display = LIB.dir && !(await dirOk(false)) ? '' : 'none'; $('libChoose').style.display = LIB.canFolder ? '' : 'none'; $('libChoose').textContent = LIB.dir ? 'Change main folder…' : 'Choose main folder…';
  const q = ($('libSearch').value || '').toLowerCase(); libCache = await libItems();
  const list = libCache.filter(r => !q || (r.name + ' ' + (r.stackName || '') + ' ' + (r.cond || '')).toLowerCase().includes(q));
  $('libCount').textContent = `${libCache.length} processed image${libCache.length !== 1 ? 's' : ''}`;
  box.innerHTML = list.length ? list.map(r => { const rows = (r.results && r.results.rows || []).filter(x => !/total/i.test(x.layer)).slice(0, 3); const open = st.imgs.some(im => im.sha1 === r.sha1);
    return `<div class="lib" data-s="${esc(r.sha1)}">${r.thumb ? `<img src="${esc(r.thumb)}" alt="">` : '<span class="ph"></span>'}<div><b>${esc(r.name)}</b>${open ? ' <span class="tag">open</span>' : ''}<br><span class="hint">${esc(fmtDate(r.savedAt))} · ${esc(short(r.stackName || ''))}${r.cond ? ' · ' + esc(r.cond) : ''}</span><br>` +
      `<span class="vals">${rows.map(x => `${esc(x.layer.replace(/^\S+\s+/, ''))} ${x.estimate ? '≈' : ''}${(+x.mean).toFixed(2)}`).join(' · ')}</span><br><span class="hint">${esc(wkSummary(r))}${r._folder ? ' · folder ' + esc(r._folder) : ''}${r._browser ? '' : ' · folder only'}</span></div>` +
      `<div class="col"><button class="pri" data-a="open">${open ? 'Show' : 'Open'}</button><button data-a="exp">Export</button></div></div>`; }).join('') : '<p class="hint">No processed image yet. Open a micrograph: its work is saved here automatically.</p>';
}
async function libOpen(sha1) {
  const i = st.imgs.findIndex(im => im.sha1 === sha1); if (i >= 0) { select(i); return; }
  const r = libCache.find(x => x.sha1 === sha1); let blob = null, name = r ? r.name : 'image';
  const g = await imgGet(sha1); if (g && g.blob) { blob = g.blob; name = g.name || name; }
  if (!blob && r && r._folder && LIB.dir && await dirOk(true)) { try { blob = await readFile(await LIB.dir.getDirectoryHandle(r._folder), 'image/' + r.name); } catch (e) { } }
  if (!blob) { toast('The image file is not stored here: open ' + name + ' from your PC, its work will be restored'); $('fileIn').click(); return; }
  if (r && !(await wkGet(sha1))) await wkPut(Object.assign({}, r, { _folder: undefined, _browser: undefined }));
  await openFiles([new File([blob], name, { type: blob.type || g && g.type || 'image/png' })]);
}
$('libList').onclick = async e => { const b = e.target.closest('button'), row = e.target.closest('.lib'); if (!b || !row) return; const s = row.dataset.s;
  if (b.dataset.a === 'open') libOpen(s); else { const r = libCache.find(x => x.sha1 === s); if (r) { const c = Object.assign({}, r); delete c._folder; delete c._browser; saveFile(folderName(r.name, r.sha1) + '.imcwork', new Blob([JSON.stringify({ app: 'IMC layer studio', kind: 'saved work', version: 1, items: [c] }, null, 1)], { type: 'application/json' })); } } };
$('libSearch').oninput = () => renderLibrary();
$('libChoose').onclick = chooseFolder;
$('libReconnect').onclick = async () => { if (await dirOk(true)) { toast('Folder connected'); for (const im of st.imgs) if (im.res && im.sha1) await folderSave(im, wkRecord(im), false); } renderLibrary(); };
$('libExportAll').onclick = () => wkExport(true); $('libImport').onclick = () => $('wkIn').click();
metaGet('dir').then(d => { if (d && d.kind === 'directory') { LIB.dir = d; LIB.dirName = d.name; } renderLibrary(); });

// ------------------------------------------------------------------ start
for (const [id, k] of [['vB', 'B'], ['vC', 'C'], ['vS', 'S']]) { $(id).value = st.view[k]; $(id).nextElementSibling.textContent = st.view[k]; }
$('lineW').value = st.view.lineW; $('lineWOut').textContent = st.view.lineW; $('nums').checked = st.view.nums;
for (let i = 0; i < 4; i++) { $('fc' + i).value = st.view.fc[i]; $('fc' + i).nextElementSibling.textContent = st.view.fc[i]; }
loadStacks(); renderStackSel(); renderAdv(); updateAll(); connectStore(); connectDownloads();
}
