/* MicroStrata (was IMC layer studio) – user interface. Detection runs in worker.js (core.js); images never leave the browser. */
{
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const f2 = v => (v == null || isNaN(v)) ? '–' : v.toFixed(2);
const BCOL = ['#ff0000', '#ffff00', '#ff8c00', '#ff00ff', '#00ffff', '#00c800'];
const LINE_PAL = ['#ff0000', '#ffff00', '#ff8c00', '#ff00ff', '#00ffff', '#00c800', '#3c8cff', '#ffffff', '#ffafaf', '#96ff96'];
const hex6 = n => '#' + (n & 0xffffff).toString(16).padStart(6, '0');

// ------------------------------------------------------------------ worker
let worker, WORKER_URL = 'worker.js', reqId = 0; const pending = new Map();
const OFFLINE = !!document.getElementById('workerSrc');
async function startWorker() {
  if (OFFLINE) { WORKER_URL = URL.createObjectURL(new Blob([document.getElementById('workerSrc').textContent], { type: 'text/javascript' })); worker = new Worker(WORKER_URL); }
  else try {
    const [c, w] = await Promise.all([fetch('core.js').then(r => r.text()), fetch('worker.js').then(r => r.text())]);
    WORKER_URL = URL.createObjectURL(new Blob([c + '\n' + w.replace("importScripts('core.js');", '')], { type: 'text/javascript' })); worker = new Worker(WORKER_URL);
  } catch (e) { worker = new Worker('worker.js'); }
  worker.onmessage = e => { const p = pending.get(e.data.id); if (p) { pending.delete(e.data.id); e.data.ok ? p.res(e.data) : p.rej(new Error(e.data.error)); } };
}
const workerReady = startWorker();
async function call(msg, tr) { await workerReady; return new Promise((res, rej) => { const id = ++reqId; pending.set(id, { res, rej }); worker.postMessage(Object.assign({ id }, msg), tr || []); }); }

// ------------------------------------------------------------------ state
const META_V = n => (document.querySelector(`meta[name="${n}"]`) || {}).content || '', APP_VERSION = META_V('imc-version') || 'dev', APP_DATE = META_V('imc-release-date'), APP_NAME = META_V('app-name') || 'MicroStrata'; // the name shown to people: change it only in index.html <meta name="app-name">. Saved files keep app: 'IMC layer studio' so older versions still read them.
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
  const ref = IMC.stackReflow(); st.stacks.push(local[ref.id] ? fromText(local[ref.id], ref.id) : ref); st.stacks[1].ready = true; for (const d of IMC.domainOrder) for (const x of IMC.domains[d].stacks || []) st.stacks.push(Object.assign({ domain: d }, x)); // stacks of the domain modules: read-only, never stored
  for (const id of Object.keys(local)) if (id !== ref.id) { const s = fromText(local[id], id); if (s) st.stacks.push(s); }
  // a module stack may replace an older one as the default: listed before it, and taken once instead of it for new images. Saved work keeps its own stack.
  for (let s of st.stacks.filter(x => x.replaces)) { st.stacks.splice(st.stacks.indexOf(s), 1);
    const own = st.stacks.findIndex(x => x.id === s.id); if (own >= 0) s = Object.assign(st.stacks.splice(own, 1)[0], { replaces: s.replaces, domain: s.domain }); s.ready = true;   // edited by the user (Edit…)
    const i = st.stacks.findIndex(x => x.id === s.replaces); st.stacks.splice(i < 0 ? 1 : i, 0, s);
    if (!LS.get('imc.replaced.' + s.id, false)) { if (st.stackId === s.replaces) st.stackId = s.id; if (LS.get('imc.stackSolder', '') === s.replaces) LS.set('imc.stackSolder', s.id); LS.set('imc.replaced.' + s.id, true); } }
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
  $('stackSel').innerHTML = st.stacks.map(s => `<option value="${esc(s.id)}">${esc(s.name)}${st.stacks.some(x => x.replaces === s.id) ? ' (earlier method)' : ''}</option>`).join('');
  $('stackSel').value = st.stackId; stackChanged(false);
}
function stackChanged(run) {
  const s = stack(); LS.set('imc.stackId', st.stackId);
  const man = s.builtin ? [] : s.lines.map((l, k) => l.cue === 'MANUAL' ? IMC.lineName(s, k) : null).filter(Boolean);
  $('stackInfo').innerHTML = esc(IMC.stackSummary(s)) + (s.description ? '<br>' + esc(s.description) : '') + (man.length ? `<br><span class="est">To trace by hand in Fix lines: ${esc(man.join(', '))}.</span>` : '');
  $('stDel').disabled = !!(s.builtin || s.ready); $('stEdit').textContent = s.builtin ? 'Edit a copy…' : 'Edit…';
  for (const id of ['sampleSec', 'advSec', 'fcSec', 'normRow']) $(id).style.display = s.builtin ? '' : 'none';
  st.pick = 0; renderLineLists(); renderPresets(); if (typeof trainStateUi === 'function' && $('valStack')) trainStateUi(); if (typeof unetUi === 'function' && $('detMethod')) unetUi();
  if (run) { const im = cur(); if (im) { im.corr = []; im.unetCorr = null; if (UN.method === 'unet' && unetOk(s)) im.wantUnet = true; analyse(im); } if (typeof unetUi === 'function' && $('detMethod')) unetUi(); }
}
// Edge-search options (0.6.2 test, off by default): colour = a* step next to the grey; dark = no reward on pores + weak stretches bridged smoothly.
st.edge = Object.assign({ colour: false, dark: false, fc: false }, LS.get('imc.edge', {}));
function edgeUi() { $('edgeCol').checked = !!st.edge.colour; $('edgeDark').checked = !!st.edge.dark; $('edgeFc').checked = !!st.edge.fc; document.querySelectorAll('#edgeSeg button').forEach(b => b.classList.toggle('on', !!st.edge[b.dataset.e])); }
function edgeSet(e) { st.edge = { colour: !!e.colour, dark: !!e.dark, fc: !!e.fc }; LS.set('imc.edge', st.edge); edgeUi(); schedule(); }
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
  { key: 'reflow', title: 'Solder on Ni-plated Cu (reflow series)', note: 'Solder / IMC / Ni / Cu. Same settings as the ready-made Reflow series stack.', tested: 'Tested on the reflow 1–10 images.', make: () => { const s = IMC.domains.soldering.api.grainStack(); delete s.id; delete s.replaces; s.name = 'Solder on Ni-plated Cu (copy)'; return s; } },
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
    `<td><input type="number" data-f="smooth" step="0.1" min="0.01" value="${l.smooth}"></td><td><input type="checkbox" data-f="rough" ${l.rough ? 'checked' : ''}></td><td><input type="checkbox" data-f="abs" title="Smooth the line itself, not the layer thickness: on a faint edge it stops copying the bumps of the line below" ${l.abs ? 'checked' : ''}></td><td><input type="number" data-f="even" step="0.1" min="0" value="${l.even}"></td><td><input type="radio" name="anc" data-f="anchor" ${k === a ? 'checked' : ''}></td></tr>`).join('');
  const c = s.lines[Math.min(ed.sel, s.lines.length - 1)]; $('edHelp').textContent = c ? IMC.CUES[c.cue][0] + ': ' + IMC.CUES[c.cue][1] : '';
}
function edInput(e) {
  const t = e.target, f = t.dataset.f; if (!f) return; const tr = t.closest('tr');
  if (tr.dataset.i != null) { const l = ed.s.layers[+tr.dataset.i]; if (f === 'name') { l.name = t.value.replace(/\|/g, '/'); $('edLines').querySelectorAll('tr').forEach((r, k) => { if (k > 0 && ed.s.lines[k - 1]) r.cells[0].textContent = IMC.lineName(ed.s, k - 1); }); } else if (f === 'colour') l.colour = t.value; else l[f] = parseFloat(t.value) || 0; }
  else { const l = ed.s.lines[+tr.dataset.k]; if (f === 'cue') { l.cue = t.value; $('edHelp').textContent = IMC.CUES[l.cue][0] + ': ' + IMC.CUES[l.cue][1]; } else if (f === 'rough') l.rough = t.checked; else if (f === 'abs') l.abs = t.checked; else if (f === 'anchor') ed.s.lines.forEach((x, k) => x.anchor = k === +tr.dataset.k); else l[f] = parseFloat(t.value) || 0; }
}
function edMove(d) { const s = ed.s, i = ed.sel, j = i + d; if (j < 0 || j >= s.layers.length) return; [s.layers[i], s.layers[j]] = [s.layers[j], s.layers[i]]; ed.sel = j; renderEditor(); }
async function edSave() {
  ed.s.name = $('edName').value.trim(); ed.s.description = $('edDesc').value.trim();
  let err = IMC.stackProblems(ed.s); if (!err && st.stacks.some(x => x.name.toLowerCase() === ed.s.name.toLowerCase() && x.id !== ed.s.id)) err = `Another stack is already called '${ed.s.name}'.`;
  if (err) { $('edErr').textContent = err; return; }
  if (!ed.s.id || ed.isNew) ed.s.id = 'u' + Date.now().toString(36);
  const s = ed.s; if (s.id === 'reflow') s.ready = true;
  const i = st.stacks.findIndex(x => x.id === s.id); if (i >= 0) st.stacks[i] = s; else st.stacks.push(s);
  await persistStack(s); st.stackId = s.id; $('edModal').classList.remove('on'); renderStackSel(); if (cur()) cur().stackChosen = true; stackChanged(true); toast('Stack saved');
}

// ------------------------------------------------------------------ images
// ------------------------------------------------------------------ domain (0.6.2): asked when files are opened; adapts the right panel
// the list comes from the domain modules (domains/<id>/detect.js + ui.js, registered in IMC.domains)
const DOMAINS = Object.fromEntries(IMC.domainOrder.map(d => [d, IMC.domains[d].name])), DETECT = d => !!(IMC.domains[d] && IMC.domains[d].detect);
const DOM_NOTE = Object.fromEntries(IMC.domainOrder.map(d => [d, IMC.domains[d].note || ''])), DUI = d => (IMC.domains[d] && IMC.domains[d].ui) || {};
{ const css = IMC.domainOrder.map(d => (DUI(d).hide || []).map(q => `body.dom-${d} ${q}`).join(',')).filter(Boolean).map(x => x + '{display:none!important}').join('\n'); const el = document.createElement('style'); el.textContent = css; document.head.appendChild(el); }
const recDomain = r => (r && r.domain && DOMAINS[r.domain]) ? r.domain : r && /^Crimp/.test(r.stackName || '') ? 'crimp' : 'soldering'; // older work has no domain: soldering
$('domBtns').innerHTML = Object.entries(DOMAINS).map(([k, v]) => `<button data-d="${k}"><b>${v.toUpperCase()}</b><span>${DOM_NOTE[k] || 'No automatic detection yet: view, annotate'}</span></button>`).join('');
$('domSel').innerHTML = Object.entries(DOMAINS).map(([k, v]) => `<option value="${k}">${v}${DETECT(k) ? '' : ' (no detection yet)'}</option>`).join('');
$('domSel').onchange = e => { const im = cur(); if (!im) return; im.domain = e.target.value; LS.set('imc.domain', im.domain);
  if (DETECT(im.domain)) { im.err = ''; const id = domainStack(im.domain, st.stackId); if (id !== st.stackId) { st.stackId = id; $('stackSel').value = id; } im.stackChosen = true; domainUi(); stackChanged(true); analyse(im); }
  else { im.res = null; im.err = `${DOMAINS[im.domain]}: no automatic detection yet. You can view, zoom and annotate this image; say what to measure and it will be added.`; domainUi(); st.viewKey = ''; refreshView(); updateAll(); wkSave(im); } renderThumbs(); };
function askDomain(n) { return new Promise(res => { const m = $('domModal'), last = LS.get('imc.domain', 'soldering');
  $('domText').textContent = `${n} image${n > 1 ? 's' : ''} to open. Choose the domain: the right panel is adapted to it. Images already processed keep their own domain.`;
  m.querySelectorAll('#domBtns button').forEach(b => { b.classList.toggle('last', b.dataset.d === last); b.onclick = () => { m.classList.remove('on'); LS.set('imc.domain', b.dataset.d); res(b.dataset.d); }; });
  $('domCancel').onclick = () => { m.classList.remove('on'); res(null); }; m.classList.add('on'); setTimeout(() => { const b = m.querySelector('#domBtns button.last'); if (b) b.focus(); }, 30); }); }
const stackDom = id => { const s = st.stacks.find(x => x.id === id); return (s && s.domain) || 'soldering'; }, isCrimpStack = id => stackDom(id) !== 'soldering';
function domainStack(d, id) { // a stack that fits the domain: a module's own profile, or for soldering the image's / last solder stack
  if (d !== 'soldering') return stackDom(id) === d ? id : (st.stacks.find(s => s.domain === d) || {}).id || id;
  if (stackDom(id) !== 'soldering' || !st.stacks.some(s => s.id === id)) { const l = LS.get('imc.stackSolder', 'builtin-sample3'); return st.stacks.some(s => s.id === l && stackDom(l) === 'soldering') ? l : 'builtin-sample3'; } return id; }
function domainUi() { const im = cur(), d = im ? im.domain || 'soldering' : null; $('domSel').value = d || LS.get('imc.domain', 'soldering'); $('domSel').disabled = !im; $('stackSec').hidden = !!d && !DETECT(d); $('domNote').textContent = d ? (DOM_NOTE[d] || 'No automatic detection for this domain yet.') : ''; if (im && !im.busy) setState(im.err || (im.res ? 'Done' : ''), false, !!im.err && DETECT(d)); for (const k of IMC.domainOrder) document.body.classList.toggle('dom-' + k, d === k); document.body.classList.toggle('dom-none', !!d && !DETECT(d));
  const sel = $('stackSel'); if (sel) for (const o of sel.options) o.hidden = !!d && stackDom(o.value) !== d; }
async function openFiles(files, noAsk) {
  const nImg = [...files].filter(f => f.type.startsWith('image/') && !/\.(imcwork|json)$/i.test(f.name)).length; let dom = null;
  if (nImg && !noAsk) { dom = await askDomain(nImg); if (!dom) return; }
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
    im.hadImg = !!(await imgGet(im.sha1)); if (!im.hadImg) imgPut(im.sha1, f.name, f.type, f);
    let prev = await wkGet(im.sha1); { const fr = await folderRec(im.sha1); if (fr && (!prev || fr.savedAt > prev.savedAt)) { if (prev && !sameWork(prev, fr)) im.setAside = prev; prev = fr; } } if (prev) { im.openRec = JSON.parse(JSON.stringify(prev)); await wkApply(im, prev); im.wasKnown = prev.savedAt; toast(`${f.name}: recognised, restoring ${wkSummary(prev)}`); }
    im.domain = prev ? recDomain(prev) : (dom || 'soldering'); if (DETECT(im.domain)) im.stackId = domainStack(im.domain, im.stackId);
    im.restored = true; im.openSig = closeSig(im); await folderMeet(im); if (UN.method === 'unet' && !im.unetCorr && unetOk(stack())) im.wantUnet = true;
    st.imgs.push(im); renderThumbs(); select(st.imgs.length - 1); if (DETECT(im.domain)) analyse(im); else { im.err = `${DOMAINS[im.domain]}: no automatic detection yet. You can view, zoom and annotate this image; say what to measure and it will be added.`; setState(im.err, false); updateAll(); }
  }
}
function select(i) { if (typeof annCommit === 'function') { annCommit(); ann.sel = -1; } st.pend = []; st.cur = i; const im = cur(); st.draft = null; st.viewKey = ''; st.viewCanvas = null; $('empty').style.display = im ? 'none' : '';
  if (im && im.stackId !== st.stackId && st.stacks.some(s => s.id === im.stackId)) { st.stackId = im.stackId; $('stackSel').value = st.stackId; stackChanged(false); } domainUi();
  $('rot').value = im ? im.rot : 0; $('rotOut').textContent = (im ? im.rot : 0).toFixed(2) + '°';
  if (typeof preUi === 'function') preUi(); if (im) { $('barUm').value = im.barUm; $('pxTyped').value = im.pxTyped > 0 ? im.pxTyped : ''; $('reviewed').checked = !!im.reviewed; { const lay = (im.domain || 'soldering') === 'soldering'; $('reviewed').disabled = !lay && !im.reviewed; $('reviewed').title = lay ? '' : 'Training for this domain needs hand-corrected region masks (coming): Validated is off for now'; } $('cond').value = im.cond || ''; $('sample').value = im.sample || ''; $('sn').value = im.sn || ''; sidUi(); trainStateUi(); } if (typeof tcUi === 'function') tcUi();
  fit(); renderThumbs(); refreshView(); updateAll(); if (typeof wkStatus === 'function') { wkStatus(); annUi(); unetUi(); } }
function renderThumbs() {
  $('thumbs').innerHTML = st.imgs.map((im, i) => `<button class="thumb ${i === st.cur ? 'on' : ''}" data-i="${i}" draggable="true" title="Drag to change the order (used by Compile)"><span class="tx" data-x="${i}" role="button" title="Close this image (its work stays in the Library)" aria-label="Close ${esc(im.name)}">✕</span><canvas width="112" height="84" data-t="${i}"></canvas><span><span class="n">${esc(im.name)}</span><br><span class="s">${im.busy ? 'detecting…' : im.err ? 'error' : im.res ? thumbLine(im) : 'waiting'}</span></span></button>`).join('');
  $('thumbs').querySelectorAll('canvas').forEach(c => { const im = st.imgs[+c.dataset.t]; const x = c.getContext('2d'); const s = Math.max(112 / im.w, 84 / im.h); x.drawImage(im.src, (112 - im.w * s) / 2, (84 - im.h * s) / 2, im.w * s, im.h * s); });
}
function thumbLine(im) { const rows = resultRows(im); const r = rows.find(r => /Cu6Sn5/.test(r.name)) || rows.find(r => /IMC/.test(r.name) && !/total|Ni-side/i.test(r.name)) || rows[0]; const v = r ? `${r.name.replace(/^\d\S*\s+/, '')} ${f2(r.st[0])} µm` : ''; const t = sid(im); return t ? esc(t) + (v ? ' · ' + v : '') : v; }

// ------------------------------------------------------------------ detection
let timer = null;
function schedule() { clearTimeout(timer); timer = setTimeout(() => { const im = cur(); if (im) analyse(im); }, 300); }
async function analyse(im) {
  if (!DETECT(im.domain || 'soldering')) return;
  if (im.busy) { im.again = true; return; }
  im.busy = true; im.again = false; im.err = ''; setState('Detecting ' + im.name + '…', true); renderThumbs();
  const s = stack(); im.stackId = s.id;
  try {
    const out = await call({ op: 'analyse', key: im.key, rot: im.rot, pxTyped: im.pxTyped, barUm: im.barUm, removeGreen: st.removeGreen, pre: im.pre || null, wantWork: im.rot !== 0 && im.work === im.src,
      params: s.builtin ? Object.assign({}, st.params, { edge: s.edge || st.edge }) : null, domain: im.domain || 'soldering', stack: s.builtin ? null : { name: s.name, layers: s.layers, lines: s.lines, edge: st.edge, crimp: !!s.crimp }, corr: (im.unetCorr || []).concat(im.corr) });
    if (out.work) { if (im.rot === 0) im.work = im.src; else im.work = toCanvas(out.work.w, out.work.h, new Int32Array(out.work.buf)); }
    im.res = out.res; im.stackSnap = JSON.parse(JSON.stringify(s));
    im.preCanvas = null; if (IMC.preActive(im.pre) && st.preShow) { const pv = await call({ op: 'prePreview', key: im.key }); im.preCanvas = toCanvas(pv.w, pv.h, new Int32Array(pv.buf)); }
  } catch (e) { im.err = e.message; im.res = null; }
  im.busy = false; setState(im.err ? im.err : 'Done', false, !!im.err); renderThumbs();
  if (im === cur()) { st.viewKey = ''; await refreshView(); updateAll(); }
  updateSeries();
  if (!im.err) wkSave(im);
  if (im.wantUnet && !im.err) { im.wantUnet = false; runUnet(im); }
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
// Colour legend band under the image (0.6.1): follows the view, the stack and the shown lines. Display only.
const TURBO_CSS = 'linear-gradient(90deg,#30123b,#4686fb,#1ae4b6,#a2fc3c,#fabb39,#e4460a,#7a0403)';
function legendHtml() { const im = cur(), m = st.view.mode, r = im && im.res; if (!r) return '';
  const sw = (c, t) => `<span class="lg"><span class="sw" style="background:${c}"></span>${esc(t)}</span>`, ln = (c, t) => `<span class="lg"><span class="ln" style="background:${c}"></span>${esc(t)}</span>`, gr = (g, t) => `<span class="lg"><span class="gr" style="background:${g}"></span>${esc(t)}</span>`, hx = v => '#' + (v >>> 0).toString(16).padStart(6, '0').slice(-6), f0 = v => Math.round(v);
  const lines = '<span class="lt">Lines</span>' + lineNames().filter(l => !l.hide && st.view.show[l.k] !== false).map(l => ln(l.c, l.n)).join('');
  if (r.domain && DUI(r.domain).legend) return DUI(r.domain).legend(r, m, { esc, sw, gr });
  const custom = r.kind !== 'builtin', s = custom ? stack() : null;
  if (m === 'image') return lines;
  if (m === 'phase' || m === 'blend') { const ph = custom ? s.layers.map(L => sw(L.colour, L.name)).join('') : [0, 1, 2, 3, 4, 5, 6, 8, 7].map(i => (i === 8 && !r.aged) ? '' : sw(hx(IMC.PHASE_COL[i]), IMC.PHASE_NAMES[i])).join(''); return '<span class="lt">Layers</span>' + ph + (m === 'blend' ? ' ' + lines : ''); }
  if (m === 'false') { if (custom) return '<span class="lt">False colour</span>' + gr(TURBO_CSS, 'dark → bright grey (2–98 % of the image)') + ' ' + lines;
    const fc = st.view.fc; return '<span class="lt">False colour</span>' + gr('linear-gradient(90deg,#00ffff,#ff00ff)', `Ni / Ni-side IMC: grey ${f0(fc[0])}–${f0(fc[1])}`) + gr(TURBO_CSS, `Sn / Cu-Sn IMC: grey ${f0(fc[2])}–${f0(fc[3])}`) + sw('#3c3c3c', `pores (grey < ${f0(fc[2] - 26)})`) + sw('#261623', 'Al2O3') + sw('#a85a2a', 'Cu') + ' ' + lines; }
  if (m === 'edges') return '<span class="lt">Edges</span>' + sw('#2a2a2a', `darker than ${f0(st.view.eLo)}`) + gr(st.view.eBands ? 'linear-gradient(90deg,#30123b 0 14%,#4686fb 14% 28%,#1ae4b6 28% 43%,#a2fc3c 43% 57%,#fabb39 57% 71%,#e4460a 71% 86%,#7a0403 86%)' : TURBO_CSS, `grey ${f0(st.view.eLo)}–${f0(st.view.eHi)}`) + sw('#e0e0e0', `brighter than ${f0(st.view.eHi)}`) + (custom ? '' : sw('#1a1020', 'Al2O3') + sw('#8a4a22', 'Cu')) + ' ' + lines;
  return lines; }
let legendLast = null; function legendUi() { const h = legendHtml(); if (h !== legendLast) { legendLast = h; $('legend').innerHTML = h; } }
// ---- tools declared by a domain module (ui.tools): marks drawn on the image, kept in im.corr as { tool, not, xs, ys } and given to the module's analyse()
const domTool = t => { for (const d of IMC.domainOrder) for (const x of DUI(d).tools || []) if ('x-' + x.t === t) return x; return null; };
for (const d of IMC.domainOrder) for (const x of DUI(d).tools || []) { const b = document.createElement('button'); b.dataset.t = 'x-' + x.t; b.dataset.dom = d; b.textContent = x.label; b.title = x.title || ''; b.hidden = true; $('toolSeg').appendChild(b); }
function domToolsUi() { const im = cur(), d = im ? im.domain || 'soldering' : ''; for (const b of document.querySelectorAll('#toolSeg [data-dom]')) { b.hidden = b.dataset.dom !== d; if (b.hidden && st.tool === b.dataset.t) { st.tool = 'pan'; b.classList.remove('on'); $('toolSeg').querySelector('[data-t=pan]').classList.add('on'); stage.className = 'pan'; st.draft = null; showHint(''); } } }
const scr = m => [m.xs.map(x => x * st.z + st.ox), m.ys.map(y => y * st.z + st.oy)];
function drawMarks(o, im) { const U = DUI(im.domain || 'soldering'); if (!U.drawMark) return; const l = im.corr.filter(c => c.tool); if (st.draft && st.draft.kind === 'pick') l.push(st.draft.mark); for (const m of l) { const [X, Y] = scr(m); U.drawMark(o, m, X, Y); } }
function pickDown(im, p, e) { const near = im.corr.findIndex(c => c.tool && c.xs.some((x, i) => Math.hypot(x - p[0], c.ys[i] - p[1]) * st.z < 8)); if (near >= 0) { im.corr.splice(near, 1); renderCorr(); analyse(im); return; } // a click on a mark removes it
  st.draft = { kind: 'pick', pts: [], mark: { tool: st.tool.slice(2), not: e.shiftKey || e.button === 2, xs: [p[0]], ys: [p[1]] } }; drag = { pick: true }; }
function pickEnd(im) { const m = st.draft && st.draft.mark; st.draft = null; if (!im || !m) return; const len = m.xs.reduce((a, x, i) => i ? a + Math.hypot(x - m.xs[i - 1], m.ys[i] - m.ys[i - 1]) : 0, 0); if (m.not || len * st.z < 6) { m.xs = m.xs.slice(0, 1); m.ys = m.ys.slice(0, 1); }
  m.xs = m.xs.map(v => +v.toFixed(1)); m.ys = m.ys.map(v => +v.toFixed(1)); im.corr.push(m); renderCorr(); analyse(im); }
function draw() { legendUi(); domToolsUi();
  const dpr = window.devicePixelRatio || 1, w = stage.clientWidth, h = stage.clientHeight;
  for (const c of [base, ov]) { if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); } }
  const b = base.getContext('2d'), o = ov.getContext('2d'); b.setTransform(1, 0, 0, 1, 0, 0); b.clearRect(0, 0, base.width, base.height); o.setTransform(1, 0, 0, 1, 0, 0); o.clearRect(0, 0, ov.width, ov.height);
  base.style.filter = `brightness(${st.view.B}%) contrast(${st.view.C}%) saturate(${st.view.S}%)`;
  const im = cur(); $('stZoom').textContent = im ? Math.round(st.z * 100) + ' %' : '–'; if (!im) return;
  const iw = im.work.width, ih = im.work.height;
  b.setTransform(dpr * st.z, 0, 0, dpr * st.z, dpr * st.ox, dpr * st.oy); b.imageSmoothingEnabled = st.z < 1;
  const m = st.view.mode;
  if (st.viewCanvas && m !== 'image' && m !== 'blend') b.drawImage(st.viewCanvas, 0, 0, iw, ih);
  else { b.drawImage(st.preShow && im.preCanvas && IMC.preActive(im.pre) ? im.preCanvas : im.work, 0, 0); if (m === 'blend' && st.viewCanvas) { b.globalAlpha = im.res && im.res.domain && DUI(im.res.domain).blendAlpha != null ? DUI(im.res.domain).blendAlpha : 0.5; b.drawImage(st.viewCanvas, 0, 0, iw, ih); b.globalAlpha = 1; } }
  o.setTransform(dpr, 0, 0, dpr, 0, 0); drawLines(o, im, st.z, st.ox, st.oy, st.view.lineW <= 0 ? 1 : st.view.lineW, true);
  drawAnn(o, im, st.z, st.ox, st.oy); drawAnnSel(o, im);
  drawMarks(o, im); drawDraft(o);
}
function drawLines(o, im, z, ox, oy, lw, screen) {
  const r = im.res; if (!r || (r.domain && DUI(r.domain).lines === false)) return; const f = r.f, W = r.W, step = Math.max(1, Math.floor(0.7 / (z * f)));
  const L = lineNames(); o.lineJoin = 'round';
  for (const l of L) { const k = l.k; if (l.hide || st.view.show[k] === false || !r.b[k]) continue;
    const yb = r.b[k], ph = r.placeholder ? r.placeholder[k] : null, wk = screen && st.view.weak ? weakOf(r, k) : null, seg = i => (ph && ph[i]) ? 2 : 0; o.lineWidth = lw;
    if (wk) { o.save(); o.strokeStyle = l.c; o.globalAlpha = 0.28; o.lineWidth = Math.max(7, 5 * lw); o.lineCap = 'butt'; o.setLineDash([]); let x = 0; // weak stretches: soft band behind the solid line (screen only, View > Show weak edges)
      while (x < W) { if (!wk[x]) { x++; continue; } let x2 = x; while (x2 < W && wk[x2]) x2++; o.beginPath(); for (let i = x; i < x2; i += step) { const X = (i + 0.5) * f * z + ox, Y = (yb[i] + 0.5) * f * z + oy; i === x ? o.moveTo(X, Y) : o.lineTo(X, Y); } o.stroke(); x = x2; } o.restore(); }
    o.strokeStyle = l.c;
    if (r.cont && r.cont[k]) { const C = r.cont[k]; o.beginPath(); for (let i = 0; i < C.length; i += 2) { const X = (C[i] + 0.5) * f * z + ox, Y = (C[i + 1] + 0.5) * f * z + oy; i ? o.lineTo(X, Y) : o.moveTo(X, Y); } o.stroke(); continue; }
    let x = 0; while (x < W) { const p = seg(x); let x2 = x; while (x2 < W && seg(x2) === p) x2++; const u = lw / (screen ? 1 : 0.5);
      o.setLineDash(p === 2 ? [8 * u, 6 * u] : []); o.beginPath();
      for (let i = x; i <= Math.min(W - 1, x2); i += step) { const X = (i + 0.5) * f * z + ox, Y = (yb[i] + 0.5) * f * z + oy; i === x ? o.moveTo(X, Y) : o.lineTo(X, Y); }
      o.stroke(); x = x2; } }
  o.setLineDash([]);
  if ($('showOutImg') && $('showOutImg').checked && st.outRows && r.xUm && r.xUm.length > 1) { // outliers: the layer itself is shaded in red at those positions
    const step = Math.max(1, Math.round((r.xUm[1] - r.xUm[0]) * r.PX)); o.save(); o.fillStyle = '#ff1744'; o.globalAlpha = 0.45;
    st.outRows.forEach(row => { if (!row.nOut || !row.bnd) return; const [t, bt] = row.bnd, A = r.b[t], B = r.b[bt]; if (!A || !B) return;
      for (let i = 0; i < row.isOut.length; i++) { if (!row.isOut[i]) continue; let e = i; while (e + 1 < row.isOut.length && row.isOut[e + 1]) e++; // one shape per stretch, so the layer stays visible under an even shade
        const x0 = Math.min(W - 1, i * step), x1 = Math.max(x0 + 1 / (f * z), Math.min(W, (e + 1) * step)), X = x => x * f * z + ox, at = (L, x) => L[Math.min(W - 1, Math.floor(x))] * f * z + oy; o.beginPath(); o.moveTo(X(x0), at(A, x0));
        for (let x = x0 + step; x < x1; x += step) o.lineTo(X(x), at(A, x)); o.lineTo(X(x1), at(A, x1)); o.lineTo(X(x1), at(B, x1)); for (let x = x1 - step; x > x0; x -= step) o.lineTo(X(x), at(B, x)); o.lineTo(X(x0), at(B, x0)); o.closePath(); o.fill(); i = e; } });
    o.restore(); }
  if (st.view.nums) { const x = Math.floor(W * 0.93), fs = screen ? 14 : Math.max(24, Math.round(im.work.width / 70)); o.font = `700 ${fs}px Archivo, sans-serif`; o.fillStyle = '#ffeb3b'; o.strokeStyle = 'rgba(0,0,0,.6)'; o.lineWidth = 3;
    const ys = layerMids(r, x); ys.forEach(([y, lab], i) => { const X = (x + 0.5) * f * z + ox + (i % 2) * fs, Y = y * f * z + oy + fs / 3; o.strokeText(lab, X, Y); o.fillText(lab, X, Y); }); }
}
// weak edge: columns where the line has no clear edge (only GREY_RANGE lines are rated); a contour on that line overrides it, unless the domain module rated it (r.ratedCont)
function weakOf(r, k) { if (!r || !r.weak || !r.weak[k] || (r.cont && r.cont[k] && r.ratedCont !== k)) return null; const w = r.weak[k]; for (let i = 0; i < w.length; i++) if (w[i]) return w; return null; }
const weakRated = (r, k) => !!(r && r.weak && r.weak[k] && !(r.cont && r.cont[k] && r.ratedCont !== k)); // the line had a weak-edge test (a contour turns it off, unless the domain module rated it)
function weakRow(r, i) { const a = weakOf(r, i - 1), b = weakOf(r, i); if (!a && !b) return null; const m = new Uint8Array(r.W); for (let x = 0; x < r.W; x++) m[x] = (a && a[x]) || (b && b[x]) ? 1 : 0; return m; }
function layerMids(r, x) {
  if (r.kind === 'builtin') { const b = r.b; const out = [[b[0][x] / 2, '1'], [(b[0][x] + b[1][x]) / 2, '2'], [(b[1][x] + b[2][x]) / 2, '3'], [(b[2][x] + b[3][x]) / 2, '4'], [(b[3][x] + b[5][x]) / 2, '5']];
    if (r.aged && b[4][x] - b[5][x] > 0.8 * r.PX) out.push([(b[5][x] + b[4][x]) / 2, '6']); out.push([b[4][x] + 3 * r.PX, '7']); return out; }
  const nl = r.b.length, out = []; for (let i = 0; i <= nl; i++) { const y0 = i === 0 ? Math.max(0, r.b[0][x] - 3 * r.PX) : r.b[i - 1][x], y1 = i === nl ? Math.min(r.H, r.b[nl - 1][x] + 2 * r.PX) : r.b[i][x]; if (i > 0 && i < nl && y1 - y0 < 0.8 * r.PX) continue; out.push([(y0 + y1) / 2, String(i + 1)]); } return out;
}
function drawDraft(o) {
  const d = st.draft, im = cur(); if (im) for (const m of im.measures) { line(o, m.x1, m.y1, m.x2, m.y2, '#ffffff', [4, 3]); const X = m.x2 * st.z + st.ox + 6, Y = m.y2 * st.z + st.oy; o.font = '600 12px Archivo'; o.fillStyle = '#fff'; o.fillText(f2(m.len) + ' µm', X, Y); }
  for (const q of st.pend || []) { o.strokeStyle = '#00e5ff'; o.lineWidth = 2; o.setLineDash([]); o.beginPath(); q.pts.forEach((p, i) => { const X = p[0] * st.z + st.ox, Y = p[1] * st.z + st.oy; i ? o.lineTo(X, Y) : o.moveTo(X, Y); }); o.stroke(); }
  if (!d || !d.pts.length) return;
  o.strokeStyle = d.kind === 'measure' ? '#ffffff' : '#00e5ff'; o.lineWidth = 2; o.setLineDash(d.kind === 'measure' ? [4, 3] : []); o.beginPath();
  d.pts.forEach((p, i) => { const X = p[0] * st.z + st.ox, Y = p[1] * st.z + st.oy; i ? o.lineTo(X, Y) : o.moveTo(X, Y); }); if (d.hover && !d.done) o.lineTo(d.hover[0] * st.z + st.ox, d.hover[1] * st.z + st.oy); o.stroke(); o.setLineDash([]);
  if (d.kind === 'poly') { o.fillStyle = '#00e5ff'; d.pts.forEach(p => { o.fillRect(p[0] * st.z + st.ox - 3, p[1] * st.z + st.oy - 3, 6, 6); }); }
}
// Shape brush: pull the chosen line towards the pointer (cosine falloff) or smooth it locally; one stroke = one as-drawn correction.
let BR = null;
function brushTo(im, p) { // small steps from the last position, so that a fast drag leaves no gap
  if (!BR) return; const q = BR.last || p, n = Math.max(1, Math.ceil(Math.abs(p[0] - q[0]) / (BR.R / 4))); for (let i = 1; i <= n; i++) brushMove(im, [q[0] + (p[0] - q[0]) * i / n, q[1] + (p[1] - q[1]) * i / n]); BR.last = p; }
function brushStart(im, p, shift) { const r = im && im.res; if (!r || !r.b[st.pick]) { toast('Choose the line to shape in 3 Fix first'); return false; }
  const f = r.f, yb = r.b[st.pick], n = r.W, xs = new Float64Array(n), ys = new Float64Array(n); for (let i = 0; i < n; i++) { xs[i] = (i + 0.5) * f; ys[i] = (yb[i] + 0.5) * f; }
  const um = r.pxumOrig || 1, R = Math.max(1.5, (+$('brushR').value || 1) * um), mode = shift || (document.querySelector('input[name=brushMode]:checked') || {}).value === 'smooth' ? 'smooth' : 'pull';
  BR = { k: st.pick, xs, ys, R, mode, f, lo: Infinity, hi: -Infinity }; st.draft = { kind: 'brush', pts: [] }; return true; }
function brushMove(im, p) { if (!BR) return; const { xs, ys, R, f } = BR, n = xs.length, i0 = Math.max(0, Math.floor((p[0] - R) / f)), i1 = Math.min(n - 1, Math.ceil((p[0] + R) / f));
  if (BR.mode === 'pull') { for (let i = i0; i <= i1; i++) { const d = Math.abs(xs[i] - p[0]); if (d >= R) continue; const w = 0.5 * (1 + Math.cos(Math.PI * d / R)); ys[i] += (p[1] - ys[i]) * Math.min(1, w * 1.2); } }
  else { const h = Math.max(1, Math.round(R / 3 / f)), src = ys.slice(Math.max(0, i0 - h), Math.min(n, i1 + h + 1)), o = Math.max(0, i0 - h);
    for (let i = i0; i <= i1; i++) { const d = Math.abs(xs[i] - p[0]); if (d >= R) continue; let sm = 0, c = 0; for (let j = Math.max(0, i - h); j <= Math.min(n - 1, i + h); j++) { sm += src[j - o]; c++; } const w = 0.5 * (1 + Math.cos(Math.PI * d / R)); ys[i] += (sm / c - ys[i]) * w * 0.6; } }
  BR.lo = Math.min(BR.lo, i0); BR.hi = Math.max(BR.hi, i1);
  const a = Math.max(0, BR.lo - 1), b = Math.min(n - 1, BR.hi + 1), pts = []; for (let i = a; i <= b; i++) pts.push([xs[i], ys[i]]); st.draft.pts = pts; }
function brushEnd(im) { if (!BR || !im) { BR = null; return; } const { xs, ys, k } = BR, n = xs.length;
  if (BR.hi >= BR.lo) { const a = Math.max(0, BR.lo - 1), b = Math.min(n - 1, BR.hi + 1), cx = [], cy = []; for (let i = a; i <= b; i++) { cx.push(+xs[i].toFixed(2)); cy.push(+ys[i].toFixed(2)); }
    if (cx.length > 1) { im.corr.push({ boundary: k, xs: cx, ys: cy, guided: false, brush: BR.mode }); renderCorr(); analyse(im); } }
  BR = null; st.draft = null; }
function line(o, x1, y1, x2, y2, c, dash) { o.strokeStyle = c; o.lineWidth = 1.5; o.setLineDash(dash || []); o.beginPath(); o.moveTo(x1 * st.z + st.ox, y1 * st.z + st.oy); o.lineTo(x2 * st.z + st.ox, y2 * st.z + st.oy); o.stroke(); o.setLineDash([]); }

// ------------------------------------------------------------------ pointer
let drag = null, space = false;
const toImg = e => { const r = ov.getBoundingClientRect(); return [(e.clientX - r.left - st.ox) / st.z, (e.clientY - r.top - st.oy) / st.z]; };
ov.addEventListener('pointerdown', e => {
  const im = cur(); if (!im) return; ov.setPointerCapture(e.pointerId); const p = toImg(e);
  if (st.tool === 'pan' || space || e.button === 1) { drag = { pan: true, x: e.clientX, y: e.clientY, ox: st.ox, oy: st.oy }; return; }
  if (isAnnTool()) { annDown(im, p); return; }
  if (st.tool.startsWith('x-')) { pickDown(im, p, e); draw(); return; }
  if (st.tool === 'poly') { if (!st.draft || st.draft.done || st.draft.kind !== 'poly') st.draft = { kind: 'poly', pts: [] }; st.draft.pts.push(p); draftChanged(); }
  else if (st.tool === 'free') { st.draft = { kind: 'free', pts: [p] }; drag = { free: true }; }
  else if (st.tool === 'measure') { st.draft = { kind: 'measure', pts: [p, p] }; drag = { meas: true }; }
  else if (st.tool === 'brush') { if (brushStart(im, p, e.shiftKey)) { drag = { brush: true }; brushTo(im, p); } }
  draw();
});
ov.addEventListener('pointermove', e => {
  const im = cur(); if (!im) return; const p = toImg(e); $('stPos').textContent = im.res ? `x ${(p[0] / (im.res.pxumOrig || 1)).toFixed(1)} µm · y ${(p[1] / (im.res.pxumOrig || 1)).toFixed(1)} µm` : `x ${Math.round(p[0])} · y ${Math.round(p[1])} px`;
  if (!drag && ann.drag && annMoveTo(im, p)) return;
  if (drag && drag.pan) { st.ox = drag.ox + e.clientX - drag.x; st.oy = drag.oy + e.clientY - drag.y; draw(); }
  else if (drag && drag.free) { const l = st.draft.pts[st.draft.pts.length - 1]; if (Math.hypot(p[0] - l[0], p[1] - l[1]) * st.z > 3) { st.draft.pts.push(p); draw(); } }
  else if (drag && drag.meas) { st.draft.pts[1] = p; draw(); }
  else if (drag && drag.pick) { const k = st.draft.mark, l = k.xs.length - 1; if (Math.hypot(p[0] - k.xs[l], p[1] - k.ys[l]) * st.z > 3) { k.xs.push(p[0]); k.ys.push(p[1]); draw(); } }
  else if (drag && drag.brush) { brushTo(im, p); draw(); }
  else if (st.draft && st.draft.kind === 'poly' && !st.draft.done) { st.draft.hover = p; draw(); }
});
ov.addEventListener('pointerup', () => {
  if (ann.drag) { annUp(cur()); }
  if (drag && drag.free) { st.draft.done = st.draft.pts.length > 1; draftChanged(); }
  if (drag && drag.meas) { addMeasure(st.draft.pts); st.draft = null; }
  if (drag && drag.brush) brushEnd(cur());
  if (drag && drag.pick) pickEnd(cur());
  drag = null; draw();
});
ov.addEventListener('contextmenu', e => { if (st.tool.startsWith('x-')) e.preventDefault(); });
ov.addEventListener('dblclick', e => { if (st.tool === 'a-select') { const im = cur(), h = im && annHit(im, toImg(e)); if (h && annList(im)[h.i].t === 'text') { ann.drag = null; annEdit(im, h.i); } return; } if (st.draft && st.draft.kind === 'poly') { finishPoly(); e.preventDefault(); } });
ov.addEventListener('wheel', e => { e.preventDefault(); const r = ov.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top, k = Math.exp(-e.deltaY * 0.0015), z = Math.max(0.03, Math.min(16, st.z * k));
  st.ox = mx - (mx - st.ox) * z / st.z; st.oy = my - (my - st.oy) * z / st.z; st.z = z; draw(); }, { passive: false });
function finishPoly() { const d = st.draft; if (!d) return; const pts = d.pts.filter((p, i) => i === 0 || Math.hypot(p[0] - d.pts[i - 1][0], p[1] - d.pts[i - 1][1]) > 0.5); d.pts = pts; d.done = pts.length > 1; d.hover = null; draftChanged(); draw(); }
function draftChanged() { if (!st.pend) st.pend = [];
  if (st.draft && st.draft.done && (st.draft.kind === 'free' || st.draft.kind === 'poly')) { st.pend.push({ pts: st.draft.pts, k: st.pick }); st.draft = null; }
  const n = st.pend.length, ok = n > 0; $('snapBtn').disabled = !ok; $('asDrawnBtn').disabled = !ok; $('cancelDraw').disabled = !ok && !st.draft; $('undoStroke').disabled = !ok;
  $('snapBtn').textContent = 'Snap to the edge' + (n > 1 ? ` (${n} strokes)` : ''); $('asDrawnBtn').textContent = 'Use as drawn' + (n > 1 ? ` (${n} strokes)` : '');
  showHint(st.draft && !st.draft.done && st.draft.kind === 'poly' ? 'Click to add points · double-click or Enter to finish · Esc to cancel' : ok ? `${n} stroke${n > 1 ? 's' : ''} ready: draw more (you can move and zoom in between), then Snap to the edge or Use as drawn (3 Fix).` : ''); }
function showHint(t) { $('hint').textContent = t; $('hint').style.display = t ? 'block' : 'none'; }
function turnsBack(pts) { let dir = 0; for (let i = 1; i < pts.length; i++) { const dx = pts[i][0] - pts[0][0]; if (Math.abs(dx) > 3) { dir = Math.sign(dx); break; } } if (!dir) return false; let ext = pts[0][0]; for (const p of pts) { if ((p[0] - ext) * dir > 0) ext = p[0]; else if ((ext - p[0]) * dir > 2) return true; } return false; }
function useDraft(guided) { const im = cur(); if (!im || !st.pend || !st.pend.length) return; let nc = 0;
  for (const d of st.pend) { const contour = turnsBack(d.pts); if (contour) nc++; im.corr.push(Object.assign({ boundary: d.k, xs: d.pts.map(p => p[0]), ys: d.pts.map(p => p[1]), guided }, contour ? { contour: true } : {})); }
  if (nc) toast(nc + ' stroke' + (nc > 1 ? 's turn' : ' turns') + ' back: kept as contour (undercut).'); st.pend = []; st.draft = null; draftChanged(); renderCorr(); analyse(im); }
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
const THIN_UM = 0.8; // optical measurement of thinner layers is indicative only (ASTM B487)
const GRAIN_THIN_UM = 1.2; // layer under a grain-contour line: after contour-borders (test22) synthetic sections give -0.07 to +0.18 µm error at 1.2 µm; synthetic pictures only, no hand trace of a thin IMC
function resultRows(im) {
  const r = im && im.res; if (!r || r.domain) return []; // domain modules give their own table
  const S = v => IMC.stats(v.every(Number.isFinite) ? v : Array.from(v).filter(Number.isFinite)); // columns without a value do not count
  if (r.kind === 'builtin') { const pc = { 0: 1, 1: 2, 2: 3, 5: 6, 6: 8, 3: r.aged ? -1 : 6 }; const order = r.aged ? [0, 1, 2, 5, 6, 3, 4] : [0, 1, 2, 3, 4];
    const nm = ['2  Ni', '3  Ni-side IMC', '4  Sn-rich alloy', r.aged ? '5+6  Cu-Sn IMC total' : '5  Cu-Sn IMC', 'Total Al2O3 – Cu', '5  Cu6Sn5', '6  Cu3Sn'];
    const wk = weakOf(r, 3), step = r.xUm.length > 1 ? Math.max(1, Math.round((r.xUm[1] - r.xUm[0]) * r.PX)) : 1;
    return order.map(L => { const o = { bnd: [[0, 1], [1, 2], [2, 3], r.aged ? null : [3, 4], null, [3, 5], [5, 4]][L], name: nm[L], col: pc[L] >= 0 && pc[L] != null ? hex6(IMC.PHASE_COL[pc[L]]) : null, st: S(r.thick[L]), v: r.thick[L], key: ['Ni', 'Ni_side_IMC', 'Sn_alloy', 'CuSn_IMC_total', 'total', 'Cu6Sn5', 'Cu3Sn'][L], est: false };
      if (wk && (L === 2 || L === 3 || L === 5)) { const v = r.thick[L], keep = [], m = v.length; let nw = 0; for (let i = 0; i < m; i++) { if (wk[Math.min(r.W - 1, i * step)]) nw++; else if (Number.isFinite(v[i])) keep.push(v[i]); } o.weakPct = 100 * nw / m; o.stStrong = keep.length ? S(keep) : null; } else if (!wk && weakRated(r, 3) && (L === 2 || L === 3 || L === 5)) o.weakPct = 0; if (L === 5 && r.range5 && !(r.cont && r.cont[3])) o.range = r.range5; return o; }); }
  const s = im.stackSnap, nL = s.layers.length, out = [];
  const est = i => [i - 1, i].some(k => k >= 0 && k < r.b.length && r.placeholder[k].some(v => v));
  for (let i = 1; i < nL - 1; i++) { const wm = weakRow(r, i), o = { thin: s.lines[i - 1] && s.lines[i - 1].contour === 'grain' ? GRAIN_THIN_UM : THIN_UM, bnd: [i - 1, i], name: (i + 1) + '  ' + s.layers[i].name, col: s.layers[i].colour, st: S(r.thick[i]), v: r.thick[i], key: s.layers[i].name.replace(/[^A-Za-z0-9]+/g, '_'), est: est(i) };
    if (wm) { const keep = Array.from(r.thick[i]).filter((t, x) => !wm[x] && Number.isFinite(t)), nw = wm.reduce((p, q) => p + q, 0); o.weakPct = 100 * nw / r.W; o.stStrong = keep.length ? S(keep) : null; } else if (weakRated(r, i - 1) || weakRated(r, i)) o.weakPct = 0; out.push(o); }
  if (nL > 3) { const t = new Float64Array(r.W); for (let x = 0; x < r.W; x++) { let sm = 0; for (let i = 1; i < nL - 1; i++) sm += r.thick[i][x]; t[x] = sm; } out.push({ name: 'Total ' + s.layers[1].name + ' – ' + s.layers[nL - 2].name, col: null, st: S(t), v: t, key: 'total', est: false }); }
  return out;
}
// ---- outliers (box-plot rule, 1.5 × IQR) and live box plot
function quart(v) { const a = Array.from(v).filter(Number.isFinite).sort((p, q) => p - q), n = a.length; if (!n) return null; const q = t => { const i = t * (n - 1), l = Math.floor(i), h = Math.ceil(i); return a[l] + (a[h] - a[l]) * (i - l); };
  const q1 = q(0.25), q3 = q(0.75), iqr = q3 - q1, lo = q1 - 1.5 * iqr, hi = q3 + 1.5 * iqr, inl = a.filter(x => x >= lo && x <= hi); return { q1, med: q(0.5), q3, lo, hi, wl: inl[0], wh: inl[inl.length - 1], min: a[0], max: a[n - 1], n }; }
const csvNum = v => Number.isFinite(v) ? v.toFixed(3) : ''; // no value: empty cell
const hasVal = x => Number.isFinite(x.st[0]);
function outlierRows(im) { return resultRows(im).map(x => { const Q = quart(x.v); const isOut = Q ? Array.from(x.v, t => Number.isFinite(t) && (t < Q.lo || t > Q.hi)) : []; const nOut = isOut.filter(Boolean).length;
  return Object.assign({}, x, { Q, isOut, nOut, pctOut: Q ? 100 * nOut / Q.n : 0, stIn: nOut ? IMC.stats(Array.from(x.v).filter((t, i) => !isOut[i] && Number.isFinite(t))) : x.st }); }); }
function drawBox(rows) { const c = $('boxPlot'), win = $('boxWin'); if (!c) return; const show = !win.hidden; if (!show) return;
  if (!rows.length) { c.style.height = '0px'; $('boxNote').textContent = 'no results'; return; }
  const same = $('boxSame').checked, dpr = devicePixelRatio || 1, Wc = Math.max(200, c.parentNode.clientWidth - 16), rh = 22, axis = same ? 18 : 0, Hc = rows.length * rh + 4 + axis;
  c.width = Wc * dpr; c.height = Hc * dpr; c.style.height = Hc + 'px'; const o = c.getContext('2d'); o.scale(dpr, dpr);
  const dark = true, ink = dark ? '#ddd' : '#222'; o.font = '11px Archivo, sans-serif'; o.textBaseline = 'middle';
  const nm = r => r.name.replace(/\s+/g, ' '), tot = r => /total/i.test(r.name);
  let lab = 0, vw = 0; rows.forEach(r => { lab = Math.max(lab, o.measureText(nm(r)).width); if (r.Q) vw = Math.max(vw, o.measureText(f2(r.Q.min)).width, o.measureText(f2(r.Q.max)).width); });
  lab = Math.min(lab, Wc * 0.4); const x0 = 2 + lab + 8 + vw + 6, x1 = Wc - vw - 6;
  let gLo = Infinity, gHi = -Infinity; if (same) rows.forEach(r => { if (r.Q && !tot(r)) { gLo = Math.min(gLo, r.Q.min); gHi = Math.max(gHi, r.Q.max); } }); if (same) { gLo = Math.min(0, gLo); if (!(gHi > gLo)) gHi = gLo + 1; }
  $('boxNote').textContent = same ? 'one µm scale for all layers (totals: own scale)' : 'each row has its own scale (min … max)';
  rows.forEach((r, i) => { const y = 2 + i * rh + rh / 2, Q = r.Q; o.fillStyle = ink; o.textAlign = 'left'; let t = nm(r); while (t.length > 3 && o.measureText(t).width > lab) t = t.slice(0, -2); if (t !== nm(r)) t += '…'; o.fillText(t, 2, y); if (!Q) return;
    const own = !same || tot(r), lo = own ? Math.min(Q.min, Q.q1 - 0.1) : gLo, hi = own ? Math.max(Q.max, Q.q3 + 0.1) : gHi, X = v => x0 + (v - lo) / (hi - lo) * (x1 - x0), col = r.col || ink;
    o.strokeStyle = ink; o.lineWidth = 1; o.beginPath(); o.moveTo(X(Q.wl), y); o.lineTo(X(Q.q1), y); o.moveTo(X(Q.q3), y); o.lineTo(X(Q.wh), y); o.moveTo(X(Q.wl), y - 4); o.lineTo(X(Q.wl), y + 4); o.moveTo(X(Q.wh), y - 4); o.lineTo(X(Q.wh), y + 4); o.stroke();
    o.fillStyle = col; o.globalAlpha = 0.45; o.fillRect(X(Q.q1), y - 7, Math.max(1, X(Q.q3) - X(Q.q1)), 14); o.globalAlpha = 1; o.strokeRect(X(Q.q1), y - 7, Math.max(1, X(Q.q3) - X(Q.q1)), 14);
    o.lineWidth = 2; o.beginPath(); o.moveTo(X(Q.med), y - 7); o.lineTo(X(Q.med), y + 7); o.stroke(); o.lineWidth = 1;
    o.fillStyle = '#e53935'; Array.from(r.v).forEach((t2, j) => { if (r.isOut[j] && j % 2 === 0) o.fillRect(X(t2) - 1, y - 1, 2, 2); });
    o.fillStyle = ink; o.textAlign = 'right'; o.fillText(f2(Q.min), x0 - 4, y); o.textAlign = 'left'; o.fillText(f2(Q.max), x1 + 4, y); });
  if (same) { const y = 4 + rows.length * rh, X = v => x0 + (v - gLo) / (gHi - gLo) * (x1 - x0), st2 = [0.5, 1, 2, 5, 10, 20].find(s2 => (gHi - gLo) / s2 <= 8) || 50; o.strokeStyle = ink; o.fillStyle = ink; o.textAlign = 'center'; o.beginPath(); o.moveTo(x0, y); o.lineTo(x1, y); o.stroke();
    for (let v = Math.ceil(gLo / st2) * st2; v <= gHi + 1e-9; v += st2) { o.beginPath(); o.moveTo(X(v), y); o.lineTo(X(v), y + 3); o.stroke(); o.fillText(String(+v.toFixed(2)), X(v), y + 10); } o.textAlign = 'right'; o.fillText('µm', Wc - 2, y + 10); o.textAlign = 'left'; }
}
// floating box-plot window: movable, resizable, remembers place and size, live (redrawn by updateAll)
const BOXW = { k: 'imc.boxWin' };
function boxWinPlace() { const w = $('boxWin'), g = LS.get(BOXW.k, null), vw = innerWidth, vh = innerHeight; const W = Math.min(vw - 20, g && g.w || 460), H = Math.min(vh - 20, g && g.h || ((st.outRows || []).length * 22 + 110));
  const x = g ? g.x : Math.max(10, vw - 390 - W - 30), y = g ? g.y : Math.max(60, vh - H - 60); w.style.width = W + 'px'; w.style.height = H + 'px'; w.style.left = Math.max(0, Math.min(vw - 80, x)) + 'px'; w.style.top = Math.max(0, Math.min(vh - 40, y)) + 'px'; }
function boxWinSave() { const w = $('boxWin'); if (w.hidden) return; const b = w.getBoundingClientRect(); LS.set(BOXW.k, { x: Math.round(b.left), y: Math.round(b.top), w: Math.round(b.width), h: Math.round(b.height) }); }
function boxWinShow(on) { const w = $('boxWin'); w.hidden = !on; $('showBox').classList.toggle('on', on); LS.set('imc.box2', on); if (on) { boxWinPlace(); drawBox(st.outRows || []); } }
(() => { const w = $('boxWin'), h = $('boxHead'); let d = null;
  h.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; const b = w.getBoundingClientRect(); d = { dx: e.clientX - b.left, dy: e.clientY - b.top }; h.setPointerCapture(e.pointerId); });
  h.addEventListener('pointermove', e => { if (!d) return; w.style.left = Math.max(0, Math.min(innerWidth - 80, e.clientX - d.dx)) + 'px'; w.style.top = Math.max(0, Math.min(innerHeight - 40, e.clientY - d.dy)) + 'px'; });
  h.addEventListener('pointerup', () => { if (d) { d = null; boxWinSave(); } });
  let raf = 0; new ResizeObserver(() => { if (w.hidden) return; cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { drawBox(st.outRows || []); boxWinSave(); }); }).observe(w);
  $('boxClose').onclick = () => boxWinShow(false); $('boxSame').checked = LS.get('imc.boxSame', false); $('boxSame').onchange = () => { LS.set('imc.boxSame', $('boxSame').checked); drawBox(st.outRows || []); };
  addEventListener('resize', () => { if (!w.hidden) boxWinPlace(); }); })();
function updateAll() {
  const im = cur(), r = im && im.res;
  $('resName').textContent = im ? im.name : 'No image yet'; $('resStack').textContent = im ? (DOMAINS[im.domain || 'soldering'] + (im.stackSnap ? ' · ' + short(im.stackSnap.name) : '')) : '';
  $('resMeta').innerHTML = !im ? 'Open a micrograph to start.' : im.err ? `<span class="est">${esc(im.err)}</span>` : !r ? 'Detecting…' :
    esc([r.kind === 'builtin' ? (r.aged ? 'Aged' : 'As-made (T0)') : null, f2(r.pxumOrig) + ' px/µm', im.rot ? 'turned ' + im.rot.toFixed(2) + '°' : null, im.corr.length ? im.corr.length + ' correction' + (im.corr.length > 1 ? 's' : '') : 'no corrections'].filter(Boolean).join(' · ')) + (r.beyond && r.beyond.some(Boolean) ? ` <span class="est">· hand line kept as drawn outside the layer's min–max thickness (${r.beyond.map((n, k) => n ? esc((im.stackSnap && im.stackSnap.layers && im.stackSnap.layers[k + 1] ? im.stackSnap.layers[k].name + ' / ' + im.stackSnap.layers[k + 1].name : 'line ' + (k + 1))) : '').filter(Boolean).join(', ')}): check the stack's limits</span>` : '') + (r.stopped && r.stopped.some(Boolean) ? ` <span class="est">· hand line stopped at the next line (${r.stopped.map((n, k) => n ? esc(im.stackSnap && im.stackSnap.layers && im.stackSnap.layers[k + 1] ? im.stackSnap.layers[k].name + ' / ' + im.stackSnap.layers[k + 1].name : 'line ' + (k + 1)) : '').filter(Boolean).join(', ')}): a line cannot pass its neighbour</span>` : '');
  const OR = im && r ? outlierRows(im) : [], ex = !!(im && im.exclOut); st.outRows = OR;
  const DT = r && r.domain && DUI(r.domain).table ? DUI(r.domain).table(r, { esc }) : null;
  { const hc = DT ? DT.head : '<th>Layer</th><th>Mean ± SD (µm)</th><th>Median</th>'; if ($('rt').tHead.rows[0].innerHTML !== hc) $('rt').tHead.rows[0].innerHTML = hc; }
  $('rt').tBodies[0].innerHTML = OR.map(x => { const S2 = ex ? x.stIn : x.st; return `<tr><td><span class="sw" style="background:${x.col || 'transparent'};${x.col ? '' : 'border-color:transparent'}"></span>${esc(x.name)}${x.est ? ' <span class="est">≈ trace line</span>' : ''}${x.st[2] < (x.thin || THIN_UM) ? ` <span class="est" title="Median below ${x.thin || THIN_UM} µm: ${(x.thin || THIN_UM) > THIN_UM ? 'the grain-contour method is checked only from this thickness up (up to +0.63 µm error on thinner test sections)' : 'near the limit of optical microscopy (about 0.8 µm, ASTM B487)'}. Treat as indicative.">thin</span>` : ''}${!hasVal(x) ? ' <span class="est" title="The detection could not tell this layer from its neighbour. Draw the line by hand (Fix), or check the scale and the stack.">not found: no value</span>' : x.weakPct >= 1 ? ` <span class="est" title="The line has no clear edge over ${x.weakPct.toFixed(0)} % of the width (View › Show weak edges marks it): the thickness there is a guess. Value on the clear part only: ${x.stStrong ? f2(x.stStrong[0]) + ' ± ' + f2(x.stStrong[1]) + ' µm' : '–'}">weak ${x.weakPct.toFixed(0)} %</span>` : ''}${x.nOut && ex ? ` <span class="hint" title="Outside 1.5 × IQR of the box plot">without ${x.pctOut.toFixed(0)} % outliers</span>` : ''}${x.range ? `<br><span class="hint" title="The top of this layer has two possible positions where it looks like the solder. The line is drawn half-way; these are the means for the lower and the upper position. Correct the line by hand where you can see the edge.">between ${f2(x.range[0])} and ${f2(x.range[1])} µm</span>` : ''}</td><td class="${x.est ? 'est' : ''}" title="${(c => c ? `Mean ${f2(c.mean)} µm, 95 % interval ± ${f2(c.half)} µm within this field (about ${Math.round(c.nEff)} independent values out of ${c.n}). ± after the mean is the SD of the profile.` : '')(IMC.meanCI(x.v))}">${x.est ? '≈ ' : ''}${f2(S2[0])} ± ${f2(S2[1])}${x.nOut && ex ? `<br><span class="hint">all: ${f2(x.st[0])}</span>` : ''}</td><td>${f2(S2[2])}</td></tr>`; }).join('');
  if (DT) { $('rt').tBodies[0].innerHTML = DT.body; $('rtMini').innerHTML = DT.mini || ''; }
  drawBox(OR); $('exclOut').checked = ex; { const WR = OR.filter(x => hasVal(x) && x.weakPct >= 1 && !/total/i.test(x.name)); $('exclNote').innerHTML = [ex && OR.some(x => x.nOut) ? 'Outliers excluded.' : '', WR.length ? 'Weak edge = no clear edge, the line is a guess there (View › Show weak edges). On clear edges only: ' + WR.map(x => `${esc(x.name.replace(/^\S+\s+/, ''))} <b>${x.stStrong ? f2(x.stStrong[0]) : '–'}</b>`).join(', ') + ' µm' : ''].filter(Boolean).join(' '); }
  $('rtMini').innerHTML = OR.filter(x => !/total/i.test(x.name)).map(x => { const S2 = ex ? x.stIn : x.st; return `<span style="white-space:nowrap"><span class="sw" style="background:${x.col || 'transparent'}"></span>${esc(x.name.replace(/^\S+\s+/, ''))} <b>${x.est ? '≈' : ''}${f2(S2[0])}</b></span>`; }).join(' · ');
  $('closeImg').hidden = !im; $('showBox').hidden = !im; $('rtFold').hidden = !im; folderUi();
  $('scaleInfo').textContent = r ? `${f2(r.pxumOrig)} px/µm ${im.pxTyped > 0 ? '(typed)' : '(read from the ' + im.barUm + ' µm bar)'}${IMC.preActive(im.pre) ? ' · pre-filters on' : ''}` : '–';
  renderLineLists(); renderCorr(); renderMeasures(); drawCharts(); draw();
}
const short = n => { const i = n.indexOf(':'); const s = i > 0 ? n.slice(0, i) : n; return s.length > 30 ? s.slice(0, 29) + '…' : s; };
function renderCorr() { const im = cur(), L = lineNames(), c = im ? im.corr : [];
  $('corrCount').textContent = c.length ? c.length + ' correction' + (c.length > 1 ? 's' : '') : 'No corrections';
  const px = im && im.res ? im.res.pxumOrig : 1;
  $('corrList').innerHTML = c.map(k => `<li>${esc(k.tool ? (k.not ? 'not a ' : '') + k.tool : (L[k.boundary] || {}).n || '?')} · ${k.contour ? (k.auto ? 'contour found' : k.guided ? 'contour, snapped' : 'contour') : k.guided ? 'snapped' : k.brush === 'pull' ? 'shaped' : k.brush === 'smooth' ? 'smoothed' : 'as drawn'} · x ${(Math.min(...k.xs) / px).toFixed(1)}–${(Math.max(...k.xs) / px).toFixed(1)} µm</li>`).join(''); }
function drawCharts() {
  const im = cur(), rows = resultRows(im).filter(x => !/total/i.test(x.name) && x.st[2] < 15), svg = $('prof'), w = svg.clientWidth || 340, h = 190;
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  if (!rows.length) { svg.innerHTML = ''; $('bars').innerHTML = ''; return; }
  const r = im.res, xs = r.kind === 'builtin' ? r.xUm : r.xUm, n = xs.length, xmax = xs[n - 1] || 1; let ymax = 1; rows.forEach(x => ymax = Math.max(ymax, x.st[4] * 1.15)); ymax = Math.ceil(ymax);
  const X = v => 34 + v / xmax * (w - 44), Y = v => h - 22 - v / ymax * (h - 34), step = Math.max(1, Math.floor(n / 500));
  let g = ''; for (let t = 0; t <= ymax; t += ymax > 6 ? 2 : 1) g += `<line x1="34" x2="${w - 10}" y1="${Y(t)}" y2="${Y(t)}" stroke="currentColor" opacity=".12"/><text x="28" y="${Y(t) + 4}" text-anchor="end">${t}</text>`;
  g += `<text x="${w - 10}" y="${h - 6}" text-anchor="end">µm along the interface (0–${Math.round(xmax)})</text>`;
  rows.forEach(x => { const col = x.col && x.col !== '#d8d8d8' ? x.col : '#888'; let d = ''; let pen = false; for (let i = 0; i < n; i += step) { if (!Number.isFinite(x.v[i])) { pen = false; continue; } d += (pen ? 'L' : 'M') + X(xs[i]).toFixed(1) + ' ' + Y(Math.max(0, Math.min(ymax, x.v[i]))).toFixed(1); pen = true; }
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
// Working folder (0.6.0): exports go to <main folder>/exports/ and Open starts in the main folder. Browsers cannot reach the html's own
// folder by themselves, so the app asks once to pick it (its path is shown) and keeps it as the main folder.
const HTML_DIR = (() => { if (location.protocol !== 'file:') return ''; const p = decodeURIComponent(location.pathname), win = /^\/[A-Za-z]:/.test(p); return (win ? p.slice(1).replace(/\//g, '\\') : p).replace(/[\\/][^\\/]*$/, ''); })();
// an export never replaces an earlier one: name.csv, then name_2.csv… (the same content again keeps its name)
async function freeExport(name, blob) { const m = /^(.*?)(\.[A-Za-z0-9]+)?$/.exec(name), hex = async b => sha1Of(await b.arrayBuffer()), h = await hex(blob);
  for (let i = 1; ; i++) { const n = i === 1 ? name : `${m[1]}_${i}${m[2] || ''}`; let f; try { f = await readFile(LIB.dir, 'exports/' + n); } catch (e) { return n; } if (f.size === blob.size && await hex(f) === h) return n; } }
async function saveFile(name, blob) {
  if (LIB.dir && (await dirOk(false) || await dirOk(true))) { try { const b = blob instanceof Blob ? blob : new Blob([blob]); name = await freeExport(name, b); await writeFile(LIB.dir, 'exports/' + name, b); toast(`Saved in ${LIB.dirName}/exports/${name}`); folderUi(); return true; } catch (e) { toast('Folder not written, downloading instead: ' + (e.message || e)); } }
  if (!st.dl) { toast('Downloads are not available in this view'); return false; }
  try { await st.dl.save({ filename: name, data: blob }); return true; } catch (e) { toast('Not saved: ' + (e.message || e)); return false; }
}
const baseName = im => im.name.replace(/\.[A-Za-z0-9]+$/, '').replace(/[^A-Za-z0-9_\-]+/g, '_');
function thicknessCsv(im) {
  const r = im.res, rows = resultRows(im); let s;
  if (r.domain && DUI(r.domain).csv) return DUI(r.domain).csv(r).text;
  if (r.kind === 'builtin') { s = 'x_um,' + rows.map(x => x.key + '_um').join(',') + '\n'; for (let i = 0; i < r.xUm.length; i++) s += r.xUm[i].toFixed(3) + ',' + rows.map(x => csvNum(x.v[i])).join(',') + '\n'; return s; }
  const step = Math.max(1, Math.round(st.params.stepUm * r.PX)), sn = im.stackSnap; s = 'x_um,' + rows.map(x => x.key + '_um').join(',') + ',' + r.b.map((_, k) => 'y_' + IMC.lineName(sn, k).replace(/[^A-Za-z0-9]+/g, '_') + '_px').join(',') + '\n';
  for (let x = 0; x < r.W; x += step) s += (x / r.PX).toFixed(3) + ',' + rows.map(q => csvNum(q.v[x])).join(',') + ',' + r.b.map(b => b[x]).join(',') + '\n'; return s;
}
function summaryText(im) { const r = im.res, rows = resultRows(im); let s = `${APP_NAME} – ${im.name}\nStack: ${im.stackSnap.name}\n${IMC.preActive(im.pre) ? 'Pre-filters before detection: ' + preText(im.pre) + '\n' : ''}Scale ${f2(r.pxumOrig)} px/µm, field ${(r.W * r.f / r.pxumOrig).toFixed(1)} µm, rotation ${im.rot.toFixed(2)}°\n`;
  if (im.tc && im.tc.type) s += `Test condition: ${tcSummary(im.tc)}\n`; else if (im.cond) s += `Condition: ${im.cond}\n`; if (im.sample || im.sn) s += `Sample: ${sid(im)}\n`;
  if (r.domain && DUI(r.domain).summary) return s + `Domain: ${DOMAINS[r.domain]}\n` + DUI(r.domain).summary(r);
  if (r.kind === 'builtin') s += `Cu side: ${r.aged ? 'aged, Cu3Sn + Cu6Sn5 separated' : 'single Cu-Sn layer (T0)'} (Cu3Sn contrast ${r.cu3snContrast.toFixed(1)} grey)\n`;
  s += 'Layer\tmean\tSD\tmedian\tP10\tP90\t95 % interval of the mean (this field)\teffective n\n'; rows.forEach(x => { const c = IMC.meanCI(x.v); s += `${x.name.replace(/\s+/g, ' ')}${x.est ? ' (estimate: hand line not drawn everywhere)' : ''}${x.st[2] < (x.thin || THIN_UM) ? ' (thin: below ' + (x.thin || THIN_UM) + ' µm, value indicative)' : ''}\t${f2(x.st[0])}\t${f2(x.st[1])}\t${f2(x.st[2])}\t${f2(x.st[3])}\t${f2(x.st[4])}\t${c ? '± ' + f2(c.half) : ''}\t${c ? Math.round(c.nEff) : ''}\n`; });
  s += 'The interval covers this field of view only; differences between fields or specimens are not included.\n';
  const OR = outlierRows(im).filter(x => x.nOut); if (OR.length) { s += `Outliers (beyond 1.5 × IQR)${im.exclOut ? ', excluded in the app' : ''}:\n`; OR.forEach(x => s += `${x.name.replace(/\s+/g, ' ')}\t${x.pctOut.toFixed(1)} % of positions\tmean without ${f2(x.stIn[0])} ± ${f2(x.stIn[1])}\tmedian without ${f2(x.stIn[2])}\n`); }
  const NV = rows.filter(x => !hasVal(x)); if (NV.length) s += 'No value (layer not told from its neighbour, draw the line by hand): ' + NV.map(x => x.name.replace(/\s+/g, ' ')).join(', ') + '\n';
  const WR = rows.filter(x => hasVal(x) && x.weakPct >= 1); if (WR.length) { s += 'Weak edges (no clear edge; thickness there is a guess):\n'; WR.forEach(x => s += `${x.name.replace(/\s+/g, ' ')}\t${x.weakPct.toFixed(1)} % of positions\tmean on clear edges only ${x.stStrong ? f2(x.stStrong[0]) + ' ± ' + f2(x.stStrong[1]) : '–'}\tmedian ${x.stStrong ? f2(x.stStrong[2]) : '–'}\n`); }
  rows.filter(x => x.range).forEach(x => s += `${x.name.replace(/\s+/g, ' ')}: two possible positions of the upper line, mean between ${f2(x.range[0])} and ${f2(x.range[1])} µm (line drawn half-way)\n`);
  if (im.res && im.res.cont && im.res.cont.some(Boolean)) s += 'Contours: some lines turn back (undercuts); thickness = total height of the layer in each column.\n';
  s += `Corrections: ${im.corr.length}\n`; return s; }
async function annotatedBlob(im) { const c = document.createElement('canvas'); c.width = im.work.width; c.height = im.work.height; const o = c.getContext('2d'); o.drawImage(im.work, 0, 0);
  drawLines(o, im, 1, 0, 0, Math.max(2, Math.round(im.res.PX * im.res.f / 10)), false); const sel = ann.sel; ann.sel = -1; drawAnn(o, im, 1, 0, 0); ann.sel = sel; return new Promise(r => c.toBlob(r, 'image/png')); }
async function viewBlob(im, view) { const o = await call({ op: 'render', key: im.key, view, lo: st.view.eLo, hi: st.view.eHi, bands: st.view.eBands, sigma: st.view.eSig, fc: st.view.fc });
  const c = toCanvas(o.w, o.h, new Int32Array(o.buf)); let out = c; if (o.w !== im.work.width) { out = document.createElement('canvas'); out.width = im.work.width; out.height = im.work.height; const x = out.getContext('2d'); x.imageSmoothingEnabled = false; x.drawImage(c, 0, 0, out.width, out.height); }
  return new Promise(r => out.toBlob(r, 'image/png')); }
function settingsObj() { return { app: 'IMC layer studio', stack: stack().name, params: st.params, view: st.view, barUm: st.barUm, pxTyped: st.pxTyped, removeGreen: st.removeGreen, rotation: cur() ? cur().rot : 0 }; }
async function resultFiles(im, heavy) {
  const b = baseName(im), F = [], add = (path, data) => F.push({ path, data });
  add('results/' + b + (im.res.domain && DUI(im.res.domain).csv ? DUI(im.res.domain).csv(im.res).suffix : '_thickness.csv'), thicknessCsv(im)); add('results/' + b + '_summary.txt', summaryText(im)); add('results/' + b + '_condition.json', JSON.stringify({ format: 1, image: im.name, sha1: im.sha1 || null, condition: im.cond || '', test_condition: im.tc || null, sample: im.sample || '' }, null, 1));
  if (im.measures.length) add('results/' + b + '_spot_check.csv', 'layer,manual_um,auto_um,diff_um\n' + im.measures.map(m => [m.auto ? m.auto.layer : 'outside', m.len.toFixed(3), m.auto ? m.auto.um.toFixed(3) : '', m.auto ? (m.auto.um - m.len).toFixed(3) : ''].join(',')).join('\n') + '\n');
  add('stacks/' + b + '_stack.imcstack', IMC.stackToText(im.stackSnap));
  add('annotations_settings/' + b + '_settings.json', JSON.stringify(settingsObj(), null, 1)); add('annotations_settings/' + b + '_annotations.json', JSON.stringify({ image: im.name, annotations: annList(im) }, null, 1));
  add('annotations_settings/' + b + '_corrections.json', JSON.stringify(im.corr));
  if (heavy) { add('results/' + b + '_annotated.png', await annotatedBlob(im)); add('results/' + b + '_phase_map.png', await viewBlob(im, 'phase')); if (im.res.kind === 'builtin') add('results/' + b + '_false_colour.png', await viewBlob(im, 'false')); if (im.res.domain) for (const x of DUI(im.res.domain).images || []) add('results/' + b + x.suffix, await viewBlob(im, x.view)); }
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
const TRAIN_HEAD = 'id,condition,source_image,px_per_um,rotation_deg,width,height,stack,corrections,reviewed,exported\n';
function trainId(im) { return baseName(im) + (im.sha1 ? '_' + im.sha1.slice(0, 8) : ''); }
async function trainingAdd(z, im) {
  const id = trainId(im), lab = await call({ op: 'labels', key: im.key }), labels = new Uint8Array(lab.buf), w = lab.w, h = lab.h;
  await z.file('images/' + id + '.png', await new Promise(r => im.work.toBlob(r, 'image/png'))); await z.file('labels/' + id + '.png', await greyPng(w, h, labels));
  await z.file('previews/' + id + '.png', await viewBlob(im, 'phase'));
  const r = im.res, sn = im.stackSnap, builtin = r.kind === 'builtin', ord = builtin ? [0, 1, 2, 3, 5, 4] : r.b.map((_, k) => k);
  const names = builtin ? ['Al2O3_Ni', 'Ni_IMC', 'IMC_alloy', 'alloy_Cu6Sn5', 'Cu6Sn5_Cu3Sn', 'CuSn_Cu'] : r.b.map((_, k) => IMC.lineName(sn, k).replace(/[^A-Za-z0-9]+/g, '_'));
  const bcsv = rr => { let c = 'x_px,' + names.join(',') + '\n'; for (let x = 0; x < rr.W; x++) c += ((x + 0.5) * rr.f).toFixed(1) + ',' + ord.map(k => ((rr.b[k][x] + 0.5) * rr.f).toFixed(1)).join(',') + '\n'; return c; };
  await z.file('boundaries/' + id + '.csv', bcsv(r));
  const polyOf = (rr, k) => { const f = rr.f || 1; if (rr.cont && rr.cont[k]) { const C = rr.cont[k], o = []; for (let i = 0; i < C.length; i += 2) if (C[i] >= 0 && C[i] < rr.W) o.push([+((C[i] + 0.5) * f).toFixed(2), +((C[i + 1] + 0.5) * f).toFixed(2)]); return o; } return Array.from(rr.b[k], (y, x) => [+((x + 0.5) * f).toFixed(2), +((y + 0.5) * f).toFixed(2)]); };
  let autoRes = null;
  try { const s0 = sn, a = await call({ op: 'analyse', key: im.key, rot: im.rot, pxTyped: im.pxTyped, barUm: im.barUm, removeGreen: st.removeGreen, pre: im.pre || null, noStore: true, params: s0.builtin ? Object.assign({}, st.params, { edge: s0.edge || st.edge }) : null, stack: s0.builtin ? null : { name: s0.name, layers: s0.layers, lines: s0.lines }, corr: [] }); await z.file('boundaries/' + id + '_auto.csv', bcsv(a.res)); autoRes = a.res; } catch (e) { }
  await z.file('contours/' + id + '.json', JSON.stringify({ format: 1, id, coords: 'work image pixels, x right, y down; one polyline per boundary, top to bottom; a polyline may turn back (undercut)', boundaries: ord.map((k, j) => ({ name: names[j], final: polyOf(r, k), auto: autoRes ? polyOf(autoRes, k) : null, contour: !!(r.cont && r.cont[k]) })) }));
  const classes = builtin ? ['Al2O3', 'Ni', 'Ni-side IMC', 'Sn-rich alloy', 'Cu6Sn5', 'Cu3Sn', 'Cu'] : sn.layers.map(l => l.name), now = new Date(), date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const cond = (im.cond || '').trim() || (builtin ? (r.aged ? 'aged' : 'T0') : ''), rev = !!im.reviewed; if (rev && !im.validatedAt) im.validatedAt = now.toISOString();
  await z.file('meta/' + id + '.json', JSON.stringify({ format: 3, id, domain: im.domain || 'soldering', task: 'layers', sha1: im.sha1 || null, stack: sn.name, condition: cond, test_condition: im.tc || undefined, sample: sid(im), sample_name: (im.sample || '').trim() || undefined, sn: im.sn || undefined, source_image: im.name, px_per_um: r.pxumOrig, rotation_deg: im.rot, width: w, height: h, aged_mode: builtin ? r.aged : undefined, corrections: im.corr.length, unet_model: im.unetCorr ? im.unetModel || 'U-Net' : undefined, reviewed: rev, validated_at: rev ? im.validatedAt : null, contributor: im.contributor || undefined, panel_version: 'web ' + APP_VERSION, exported: date, classes: Object.fromEntries(classes.map((c, i) => [i, c])) }, null, 2));
  await z.file('meta/' + id + '.imcstack', IMC.stackToText(sn));
  return [id, cond, im.name, r.pxumOrig.toFixed(4), im.rot.toFixed(3), w, h, sn.name, im.corr.length, rev, date].map(v => /[",]/.test(String(v)) ? '"' + String(v).replace(/"/g, '""') + '"' : v).join(',') + '\n';
}
async function trainingZip() { const im = cur(); if (!im || !im.res) return; if (!window.JSZip) { toast('Zip library not loaded'); return; } setState('Preparing training data…', true);
  im.cond = $('cond').value.trim(); im.sample = $('sample').value.trim(); im.sn = $('sn').value.trim(); im.reviewed = $('reviewed').checked; const z = new JSZip(), row = await trainingAdd(z, im); z.file('index.csv', TRAIN_HEAD + row); const id = baseName(im);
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
$('openBtn').onclick = $('openBtn2').onclick = async () => {
  if (window.showOpenFilePicker && LIB.dir) { try { const hs = await window.showOpenFilePicker({ id: 'imc-open', startIn: LIB.dir, multiple: true, types: [{ description: 'Micrographs', accept: { 'image/*': ['.png', '.jpg', '.jpeg', '.tif', '.tiff', '.bmp', '.webp'] } }, { description: 'Saved work', accept: { 'application/json': ['.imcwork', '.json'] } }] });
    openFiles(await Promise.all(hs.map(h => h.getFile()))); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
  $('fileIn').click(); };
$('fileIn').onchange = e => { openFiles([...e.target.files]); e.target.value = ''; };
for (const t of [document.body]) { t.addEventListener('dragover', e => { e.preventDefault(); }); t.addEventListener('drop', e => { e.preventDefault(); if (e.dataTransfer.files.length) openFiles([...e.dataTransfer.files]); }); }
$('thumbs').onclick = e => { const x = e.target.closest('.tx'); if (x) { e.stopPropagation(); const i = +x.dataset.x; if (i !== st.cur) select(i); closeImage(); return; } const b = e.target.closest('.thumb'); if (b) select(+b.dataset.i); };
$('seriesTable').onclick = e => { const r = e.target.closest('tr[data-i]'); if (r) select(+r.dataset.i); };
$('helpBtn').onclick = () => $('helpModal').classList.add('on'); $('helpClose').onclick = () => $('helpModal').classList.remove('on');
$('tabs').onclick = e => { const b = e.target.closest('button'); if (!b) return; document.querySelectorAll('#tabs button').forEach(x => x.classList.toggle('on', x === b)); document.querySelectorAll('.tab').forEach(t => t.classList.toggle('on', t.id === 'tab-' + b.dataset.tab)); if (b.dataset.tab === 'save') { drawCharts(); updateSeries(); } if (b.dataset.tab === 'lib') renderLibrary(); if (b.dataset.tab === 'comp') { if (typeof setMode === 'function') setMode('comp'); else renderCompile(); } };
$('viewSeg').onclick = e => { const b = e.target.closest('button'); if (!b) return; st.view.mode = b.dataset.v; refreshView(); };
$('toolSeg').onclick = e => { const b = e.target.closest('button'); if (!b) return; annCommit(); ann.sel = -1; document.querySelectorAll('#annSeg button').forEach(x => x.classList.remove('on')); st.tool = b.dataset.t; document.querySelectorAll('#toolSeg button').forEach(x => x.classList.toggle('on', x === b)); stage.className = st.tool === 'pan' ? 'pan' : 'draw';
  const xt = domTool(st.tool); if (xt && xt.view) { const v = document.querySelector('#viewSeg [data-v=' + xt.view + ']'); if (v && st.view.mode !== xt.view) v.click(); }
  if (st.tool !== 'pan' && st.tool !== 'measure' && !xt) { document.querySelector('#tabs [data-tab=fix]').click(); } st.draft = null; draftChanged(); if (xt) showHint(xt.hint || ''); draw(); };
$('fitBtn').onclick = () => { fit(); draw(); }; $('oneBtn').onclick = () => { const w = stage.clientWidth, h = stage.clientHeight, im = cur(); if (!im) return; const cx = (w / 2 - st.ox) / st.z, cy = (h / 2 - st.oy) / st.z; st.z = 1; st.ox = w / 2 - cx; st.oy = h / 2 - cy; draw(); };
$('stackSel').onchange = e => { st.stackId = e.target.value; if (!isCrimpStack(st.stackId)) LS.set('imc.stackSolder', st.stackId); const im = cur(); if (im) im.stackChosen = true; stackChanged(true); };
$('stNew').onclick = openTemplates;
$('stEdit').onclick = () => { const s = stack(); if (s.builtin) { const c = IMC.stackSample3Generic(); openEditor(c, true); } else openEditor(s, false); };
$('stDup').onclick = () => { const s = stack(), c = s.builtin ? IMC.stackSample3Generic() : JSON.parse(JSON.stringify(s)); delete c.replaces; if (!s.builtin) c.name = 'Copy of ' + s.name; openEditor(c, true); };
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
// scale: the current image only; 'Apply to all open' copies it. The bar length is kept as the default for the next image; a typed px/µm is not.
$('barUm').onchange = e => { const im = cur(); st.barUm = +e.target.value || 7.5; if (!im) return; im.barUm = st.barUm; if (im.res || im.err) analyse(im); };
$('pxTyped').onchange = e => { const im = cur(); if (!im) return; im.pxTyped = +e.target.value || 0; if (im.res || im.err) analyse(im); };
$('scaleAll').onclick = () => { const im = cur(); if (!im) return; let n = 0; for (const o of st.imgs) if (o !== im) { o.barUm = im.barUm; o.pxTyped = im.pxTyped; n++; if (o.res || o.err) analyse(o); } toast(n ? `Scale of this image applied to ${n} other open image${n > 1 ? 's' : ''}` : 'No other open image'); };
$('mode').value = st.params.mode; $('mode').onchange = e => { st.params.mode = +e.target.value; saveParams(); schedule(); };
$('removeGreen').onchange = e => { st.removeGreen = e.target.checked; schedule(); };
$('normalise').checked = st.params.normalise; $('normalise').onchange = e => { st.params.normalise = e.target.checked; saveParams(); schedule(); };
bindRange('rot', v => { const im = cur(); if (!im) return; im.rot = v; $('rotOut').textContent = v.toFixed(2) + '°'; im.corr = []; im.unetCorr = null; schedule(); });
$('autoLevel').onclick = () => { const im = cur(); if (!im || !im.res) return; const r = im.res, line = r.kind === 'builtin' ? r.b[4] : r.b[IMC.anchorOf(im.stackSnap)], n = line.length; let sx = 0, sy = 0, sxx = 0, sxy = 0;
  for (let x = 0; x < n; x++) { sx += x; sy += line[x]; sxx += x * x; sxy += x * line[x]; } const tilt = Math.atan((n * sxy - sx * sy) / (n * sxx - sx * sx)) * 180 / Math.PI;
  im.rot = Math.max(-5, Math.min(5, +(im.rot + tilt).toFixed(2))); $('rot').value = im.rot; $('rotOut').textContent = im.rot.toFixed(2) + '°'; im.corr = []; im.unetCorr = null; analyse(im); };
$('resetRot').onclick = () => { const im = cur(); if (!im) return; im.rot = 0; $('rot').value = 0; $('rotOut').textContent = '0.00°'; im.corr = []; im.unetCorr = null; analyse(im); };
$('adv').addEventListener('input', e => { const k = e.target.dataset.p; if (k) { st.params[k] = +e.target.value; e.target.nextElementSibling.textContent = +(+e.target.value).toFixed(2); const a = $('adv').querySelector(`[data-auto="${k}"]`); if (a) a.checked = false; saveParams(); schedule(); } });
$('adv').addEventListener('change', e => { const k = e.target.dataset.auto; if (k) { st.params[k] = e.target.checked ? NaN : +$('adv').querySelector(`[data-p="${k}"]`).value; renderAdv(); saveParams(); schedule(); } });
// ---- pre-filters before detection (test10, per image, saved in work.json as "pre")
const PRE0 = { on: false, bright: 0, contrast: 0, gamma: 1, sat: 1, clahe: 0, sharpen: 0, flat: 0, auto: false, wb: false, denoise: 0 };
function preText(p) { if (!IMC.preActive(p)) return ''; const t = []; if (p.denoise) t.push('median ' + (p.denoise > 1 ? '5×5' : '3×3')); if (p.flat > 0) t.push('uneven lighting ' + p.flat + ' µm'); if (p.wb) t.push('white balance'); if (p.auto) t.push('auto levels');
  if (p.bright) t.push('brightness ' + p.bright); if (p.contrast) t.push('contrast ' + p.contrast); if (p.gamma && p.gamma !== 1) t.push('gamma ' + p.gamma); if (p.sat != null && p.sat !== 1) t.push('saturation ' + p.sat); if (p.clahe > 0) t.push('CLAHE ' + p.clahe); if (p.sharpen > 0) t.push('sharpen ' + p.sharpen); return t.join(', '); }
const PRE_SL = [['preBright', 'bright', v => String(v)], ['preContrast', 'contrast', v => String(v)], ['preGamma', 'gamma', v => (+v).toFixed(2)], ['preSat', 'sat', v => (+v).toFixed(2)], ['preClahe', 'clahe', v => +v ? String(v) : 'off'], ['preSharpen', 'sharpen', v => +v ? String(v) : 'off'], ['preFlat', 'flat', v => +v ? v + ' µm' : 'off']];
function preUi() { const im = cur(), p = Object.assign({}, PRE0, im && im.pre || {}); $('preOn').checked = !!p.on; $('preBox').style.opacity = p.on ? '' : '.55';
  for (const [id, k, fm] of PRE_SL) { $(id).value = p[k]; $(id + 'Out').textContent = fm(p[k]); } $('preAuto').checked = !!p.auto; $('preWb').checked = !!p.wb; $('preDenoise').value = String(p.denoise || 0); $('preShow').checked = !!st.preShow; }
let preTimer = 0;
function preSet(ch) { const im = cur(); if (!im) return; im.pre = Object.assign({}, PRE0, im.pre || {}, ch); if (!im.pre.on && JSON.stringify(Object.assign({}, im.pre, { on: false })) === JSON.stringify(PRE0)) im.pre = null; preUi(); clearTimeout(preTimer); preTimer = setTimeout(() => { if (im.res || im.err) analyse(im); }, 250); }
for (const [id, k, fm] of PRE_SL) $(id).oninput = e => { $(id + 'Out').textContent = fm(e.target.value); preSet({ [k]: +e.target.value, on: true }); };
$('preOn').onchange = e => preSet({ on: e.target.checked }); $('preAuto').onchange = e => preSet({ auto: e.target.checked, on: true }); $('preWb').onchange = e => preSet({ wb: e.target.checked, on: true });
$('preDenoise').onchange = e => preSet({ denoise: +e.target.value, on: true });
$('preShow').onchange = async e => { st.preShow = e.target.checked; const im = cur(); if (im && st.preShow && IMC.preActive(im.pre) && !im.preCanvas && im.res) { try { const pv = await call({ op: 'prePreview', key: im.key }); im.preCanvas = toCanvas(pv.w, pv.h, new Int32Array(pv.buf)); } catch (er) { } } draw(); };
$('preReset').onclick = () => { const im = cur(); if (!im) return; im.pre = null; preUi(); analyse(im); };
$('preCopy').onclick = () => { const im = cur(); if (!im) return; let n = 0; for (const o of st.imgs) if (o !== im && (o.domain || 'soldering') === (im.domain || 'soldering')) { o.pre = im.pre ? Object.assign({}, im.pre) : null; o.preCanvas = null; n++; if (o.res || o.err) analyse(o); } toast(n ? `Pre-filters copied to ${n} image${n > 1 ? 's' : ''}` : 'No other open image of this domain'); };
edgeUi(); $('edgeCol').onchange = $('edgeDark').onchange = $('edgeFc').onchange = () => edgeSet({ colour: $('edgeCol').checked, dark: $('edgeDark').checked, fc: $('edgeFc').checked });
$('edgeSeg').onclick = e => { const b = e.target.closest('button'); if (!b) return; const k = b.dataset.e; edgeSet(Object.assign({}, st.edge, { [k]: !st.edge[k] })); };
$('advReset').onclick = () => { st.params = IMC.defaultParams(); saveParams(); renderAdv(); $('mode').value = 0; schedule(); };
$('runAll').onclick = () => { for (const im of st.imgs) analyse(im); };
$('showLines').onchange = e => { const k = e.target.dataset.k; if (k != null) { st.view.show[k] = e.target.checked; saveView(); draw(); } };
$('pickLines').onchange = e => { const k = e.target.dataset.k; if (k != null) st.pick = +k; };
bindRange('brushR', v => { $('brushR').nextElementSibling.textContent = v; });
bindRange('lineW', v => { st.view.lineW = v; saveView(); draw(); }); $('nums').onchange = e => { st.view.nums = e.target.checked; saveView(); draw(); }; $('weakShow').onchange = e => { st.view.weak = e.target.checked; saveView(); draw(); };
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
$('exclOut').onchange = e => { const im = cur(); if (!im) return; im.exclOut = e.target.checked; updateAll(); wkSave(im); };
$('showBox').onclick = () => boxWinShow($('boxWin').hidden); $('showOutImg').onchange = () => draw(); if (LS.get('imc.box2', false)) setTimeout(() => boxWinShow(true), 0);
$('rtFold').onclick = () => { const f = !$('res').classList.contains('fold'); $('res').classList.toggle('fold', f); LS.set('imc.rtFold', f); $('rtFold').textContent = f ? 'Table' : 'Fold'; $('rtFold').classList.toggle('on', f); }; if (LS.get('imc.rtFold', false)) $('rtFold').click();
$('autoContBtn').onclick = async () => { const im = cur(); if (!im || !im.res) return; setState('Finding the contour…', true); try { const r = await call({ op: 'autoContour', key: im.key, k: st.pick }); if (!r.pts) { setState('Done'); toast('No contour found: the two layers are too alike in grey here'); return; } im.corr.push({ boundary: st.pick, xs: r.pts.map(p => +p[0].toFixed(2)), ys: r.pts.map(p => +p[1].toFixed(2)), guided: false, contour: true, auto: true }); renderCorr(); analyse(im); } catch (e) { setState('Done'); toast(e.message); } };
$('snapBtn').onclick = () => useDraft(true); $('asDrawnBtn').onclick = () => useDraft(false); $('cancelDraw').onclick = () => { st.draft = null; st.pend = []; draftChanged(); draw(); }; $('undoStroke').onclick = () => { (st.pend || []).pop(); draftChanged(); draw(); };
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
  return { sha1: im.sha1, app: 'IMC layer studio', version: 2, appVersion: APP_VERSION, name: im.name, w: im.w, h: im.h, savedAt: new Date().toISOString(),
    rot: im.rot, barUm: im.barUm, pxTyped: im.pxTyped, pre: im.pre || null, removeGreen: st.removeGreen, domain: im.domain || 'soldering', stackId: s.id, stackName: s.name, stackText: s.builtin ? null : IMC.stackToText(s),
    params: s.builtin ? st.params : null, corr: im.corr, ann: im.ann || [], measures: im.measures.map(m => ({ x1: m.x1, y1: m.y1, x2: m.x2, y2: m.y2, len: m.len, auto: m.auto })),
    cond: im.cond || '', tc: im.tc || null, sample: im.sample || '', sn: im.sn || '', reviewed: !!im.reviewed, validatedAt: im.validatedAt || null, toCheck: !!im.toCheck, exclOut: !!im.exclOut, stackChosen: !!im.stackChosen, contributor: im.contributor || null, slice: im.slice || null, unetCorr: im.unetCorr || null, unetModel: im.unetModel || null,
    results: im.res ? { pxum: im.res.pxumOrig, aged: im.res.kind === 'builtin' ? im.res.aged : undefined, rows: rows.filter(hasVal).map(r => ({ layer: r.name.replace(/\s+/g, ' '), mean: +r.st[0].toFixed(3), sd: +r.st[1].toFixed(3), median: +r.st[2].toFixed(3), p10: +r.st[3].toFixed(3), p90: +r.st[4].toFixed(3), estimate: r.est, weakPct: r.weakPct != null ? +r.weakPct.toFixed(1) : undefined, range: r.range ? r.range.map(v => +v.toFixed(3)) : undefined })) } : null };
}
function wkSave(im) { if (!im || !im.sha1 || !im.restored) return; clearTimeout(WK.timers.get(im.sha1)); WK.timers.set(im.sha1, setTimeout(async () => { im.saved = wkRecord(im); im.saved.thumb = im.thumb; await wkPut(im.saved); await folderSave(im, im.saved, false); await trainingSync(im); if (im === cur()) wkStatus(); if ($('tab-lib').classList.contains('on')) renderLibrary(); }, 800)); }
function fmtDate(iso) { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleString([], { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }); }
function wkSummary(r) { const p = []; if (r.corr && r.corr.length) p.push(r.corr.length + ' line correction' + (r.corr.length > 1 ? 's' : '')); if (r.ann && r.ann.length) p.push(r.ann.length + ' annotation' + (r.ann.length > 1 ? 's' : ''));
  if (r.measures && r.measures.length) p.push(r.measures.length + ' spot check' + (r.measures.length > 1 ? 's' : '')); if (r.rot) p.push('turned ' + (+r.rot).toFixed(2) + '°'); if (r.pxTyped > 0) p.push('scale ' + r.pxTyped + ' px/µm typed');
  p.push('stack ' + short(r.stackName || '')); return p.join(', '); }
// apply a saved record to an open image (before its detection runs)
async function wkApply(im, r) {
  im.pre = r.pre && typeof r.pre === 'object' ? r.pre : null; im.preCanvas = null;
  im.rot = +r.rot || 0; im.corr = Array.isArray(r.corr) ? r.corr : []; im.ann = Array.isArray(r.ann) ? r.ann : []; im.measures = Array.isArray(r.measures) ? r.measures : [];
  if (r.barUm > 0) im.barUm = r.barUm; im.pxTyped = r.pxTyped > 0 ? r.pxTyped : 0; im.cond = r.cond || ''; im.tc = r.tc || null; im.reviewed = !!r.reviewed; im.wasReviewed = im.reviewed; im.sample = r.sample || ''; im.sn = r.sn || ''; im.validatedAt = r.validatedAt || null; im.toCheck = !!r.toCheck; im.exclOut = !!r.exclOut; im.stackChosen = !!(r.stackChosen || r.reviewed); im.contributor = r.contributor || null; im.annHist = [];
  let s = st.stacks.find(x => x.id === r.stackId);
  if (!s && r.stackText) { s = fromText(r.stackText, r.stackId || 'u' + Date.now().toString(36)); if (s) { if (st.stacks.some(x => x.name.toLowerCase() === s.name.toLowerCase())) s.name += ' (restored)'; st.stacks.push(s); await persistStack(s); renderStackSel(); } }
  if (s) im.stackId = s.id;
  if (s && s.builtin && r.params) { st.params = Object.assign(IMC.defaultParams(), r.params); for (const k of ['tCu', 'tNiB', 'tIMC', 'tVoid', 'tDark']) if (st.params[k] === null) st.params[k] = NaN; saveParams(); renderAdv(); $('mode').value = st.params.mode; $('normalise').checked = st.params.normalise; }
  im.slice = r.slice || null; im.unetCorr = r.unetCorr || null; im.unetModel = r.unetModel || null; im.saved = r;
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
    if (LIB.dir && await dirOk(true)) { try { await recToFolder(r); } catch (e) { await folderPendAdd(r.sha1); } } // the Library lists the folder (release check, test10)
    for (const im of st.imgs) if (im.sha1 === r.sha1) { await wkApply(im, r); im.wasKnown = r.savedAt; analyse(im); applied++; } }
  toast(`${n} image${n !== 1 ? 's' : ''} imported${kept ? `, ${kept} kept (newer here)` : ''}${applied ? `, ${applied} open image${applied > 1 ? 's' : ''} updated` : ''}${n && !LIB.dir ? ' (kept in this browser only: choose a main folder in Library to keep them)' : ''}`); wkStatus(); renderLibrary();
}
$('wkExport').onclick = () => wkExport(false); $('wkExportAll').onclick = () => wkExport(true);
$('wkImport').onclick = () => $('wkIn').click(); $('wkIn').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) wkImport(f); };
$('wkForget').onclick = async () => { const im = cur(); if (!im || !im.sha1) return; const b = $('wkForget'); if (b.dataset.arm !== '1') { b.dataset.arm = '1'; b.textContent = 'Click again to forget'; setTimeout(() => { b.dataset.arm = ''; b.textContent = 'Forget this image'; }, 3000); return; }
  b.dataset.arm = ''; b.textContent = 'Forget this image'; clearTimeout(WK.timers.get(im.sha1)); await wkDel(im.sha1); await idbReq('img', 'readwrite', s => s.delete(im.sha1)); im.saved = null; im.wasKnown = null; im.restored = false; toast(LIB.dir ? 'Saved work removed from this browser; the image folder on your PC is kept' : 'Saved work removed for this image (the open view is unchanged until you close the page)'); wkStatus(); };
$('reviewed').onchange = e => { const im = cur(); if (im && e.target.checked && (im.domain || 'soldering') !== 'soldering') { e.target.checked = false; toast('Validated is off for this domain until region masks can be corrected by hand'); return; } if (im) { if (e.target.checked && !im.stackChosen) { const sn = stack().name; if (!confirm(`Validate with the layer stack "${sn}"?\n\nThe training data will use these layers. If this image needs another stack, press Cancel and choose it in 1 Set up first.`)) { e.target.checked = false; return; } } if (e.target.checked) im.stackChosen = true; im.reviewed = e.target.checked; if (im.reviewed) { im.validatedAt = new Date().toISOString(); im.toCheck = false; } wkSave(im); trainStateUi(); } };
function sid(r) { const a = (r.sample || '').trim(), n = (r.sn || '').trim(); return a && n ? a + '_' + n : a || (n ? 'SN ' + n : ''); }
function sidUi() { const t = sid({ sample: $('sample').value, sn: $('sn').value }); $('sidShow').textContent = t || 'SAMPLE_SN'; }
$('sample').oninput = $('sn').oninput = sidUi;
$('sample').onchange = $('sn').onchange = () => { const im = cur(); if (im) { im.sample = $('sample').value.trim(); im.sn = $('sn').value.trim(); wkSave(im); renderThumbs(); } sidUi(); };
$('cpClosed').checked = !!LS.get('imc.cpClosed', false); $('cpClosed').onchange = e => { LS.set('imc.cpClosed', e.target.checked); renderCompile(); };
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
// Image folders (0.6.1): new ones go in <main folder>/library/; folders made by 0.5–0.6.0 at the root are still found and used where they are.
const LIB_SUB = 'library', LIB_RESERVED = new Set(['library', 'exports', 'training', 'models', 'compilations', 'earlier_work', 'deleted']);
async function* imgFolders() { // yields [name, handle, parent, path]
  try { const L = await LIB.dir.getDirectoryHandle(LIB_SUB); for await (const [n, h] of L.entries()) if (h.kind === 'directory') yield [n, h, L, LIB_SUB + '/' + n]; } catch (e) { }
  for await (const [n, h] of LIB.dir.entries()) if (h.kind === 'directory' && !LIB_RESERVED.has(n)) yield [n, h, LIB.dir, n]; }
async function findEntry(sha1) { const tail = '_' + sha1.slice(0, 8); try { for await (const e of imgFolders()) if (e[0].endsWith(tail)) return e; } catch (e) { } return null; }
async function findDir(sha1, name, create) { const e = await findEntry(sha1); if (e) return e[1]; return (await LIB.dir.getDirectoryHandle(LIB_SUB, { create })).getDirectoryHandle(folderName(name, sha1), { create }); }
async function imgDir(im, create) { return findDir(im.sha1, im.name, create); }
// light files written at every save; heavy images only with "Save everything"
// Work already in the main folder is never lost: an image without work in this browser takes it over, otherwise the replaced record is copied to earlier_work/ first.
async function folderRec(sha1) { if (!LIB.dir || !(await dirOk(false))) return null; const tail = '_' + sha1.slice(0, 8);
  try { const e = await findEntry(sha1); if (e) { const r = JSON.parse(await (await readFile(e[1], 'work.json')).text()); return r && r.sha1 === sha1 ? r : null; } } catch (e) { } return null; }
function sameWork(a, b) { const f = r => JSON.stringify(['rot', 'pxTyped', 'pre', 'stackId', 'corr', 'ann', 'measures', 'cond', 'tc', 'sample', 'sn', 'reviewed', 'slice'].map(k => { const v = r[k]; return v == null || v === '' || v === 0 || v === false || (Array.isArray(v) && !v.length) ? null : v; })); return f(a) === f(b); }
// first contact of an open image with the current main folder, before anything is written there
function folderMeet(im, adopt) { if (!LIB.dir || !im.sha1) return Promise.resolve(); if (im.meet && im.meet.dir === LIB.dir) return im.meet.p;
  const dir = LIB.dir, m = { dir }; m.p = (async () => { if (!(await dirOk(false))) { if (im.meet === m) im.meet = null; return; }
    let mine = false; for (const h of im.mine || []) { try { if (h === dir || (h.isSameEntry && await h.isSameEntry(dir))) mine = true; } catch (e) { } }
    im.hadFolder = mine ? false : await folderExists(im); if (im.hadFolder === false && !mine) (im.mine = im.mine || []).push(dir);
    if (mine) return; const keep = []; if (im.setAside) { keep.push(im.setAside); im.setAside = null; }
    const fr = im.hadFolder ? await folderRec(im.sha1) : null;
    if (fr && !(im.saved && im.saved.savedAt === fr.savedAt)) {
      if (adopt && !im.openRec && !im.busy && closeSig(im) === im.openSig) { clearTimeout(WK.timers.get(im.sha1)); im.openRec = JSON.parse(JSON.stringify(fr)); await wkApply(im, fr); im.wasKnown = fr.savedAt; im.openSig = closeSig(im); toast(`${im.name}: work found in the main folder, restoring ${wkSummary(fr)}`); if (im === cur()) select(st.cur); await analyse(im); }
      else if (!sameWork(fr, wkRecord(im))) { keep.push(fr); if (!im.openRec) im.openRec = JSON.parse(JSON.stringify(fr)); } }
    if (keep.length) { const d = await findDir(im.sha1, im.name, true); for (const k of keep) await writeFile(d, 'earlier_work/work_' + String(k.savedAt || 'unknown').replace(/[^0-9TZ]+/g, '-') + '.json', JSON.stringify(k, null, 1)); toast(`${im.name}: other work was already in this folder, a copy is kept in earlier_work`); }
  })(); im.meet = m; return m.p; }
async function folderSaveAll() { for (const im of st.imgs) if (im.res && im.sha1) { await folderMeet(im, true); await folderSave(im, wkRecord(im), false); } }
async function folderSave(im, rec, heavy) {
  if (!LIB.dir) return false; if (!(await dirOk(false))) { if (im && im.sha1) await folderPendAdd(im.sha1); folderUi(); return false; }
  try { await folderMeet(im); const d = await imgDir(im, true), b = baseName(im);
    let has = false; try { for await (const _ of (await d.getDirectoryHandle('image')).keys()) { has = true; break; } } catch (e) { } if (!has) { const blob = im.file || (await imgGet(im.sha1) || {}).blob; if (blob) await writeFile(d, 'image/' + im.name, blob); }
    await writeFile(d, 'work.json', JSON.stringify(rec, null, 1));
    if (im.res) for (const f of await resultFiles(im, heavy)) await writeFile(d, f.path, f.data);
    await markInFolder(rec); return true; } catch (e) { toast('Folder not written: ' + (e.message || e)); return false; }
}
// Stable entry point (kept from 0.5.1 on): another page script can give the app a main folder, e.g. one served by a home server.
// handle needs: name, entries(), getDirectoryHandle(n,{create}), getFileHandle(n,{create}), keys() on subfolders,
// queryPermission(), requestPermission(); file handles: getFile(), createWritable() → write(), close(). Not stored in the browser.
window.imcUseFolder = async (handle, name) => { LIB.canFolder = true; LIB.dir = handle; LIB.dirName = name || handle.name || 'main folder'; LIB.external = true;
  await folderSaveAll(); renderLibrary(); if (typeof unetUi === 'function') unetUi(); return true; };
async function chooseFolder() {
  if (!LIB.canFolder) { toast('This view cannot write to a folder: use the offline file in Chrome or Edge'); return; }
  try { LIB.dir = await window.showDirectoryPicker({ id: 'imc-studio', mode: 'readwrite' }); } catch (e) { if (e && e.name !== 'AbortError') toast('Folder access refused here: use the offline file in Chrome or Edge'); return; }
  LIB.dirName = LIB.dir.name; await metaPut('dir', LIB.dir); toast('Working folder: ' + LIB.dirName); folderUi();
  await folderReconnect();
}
async function scanFolder() {
  const out = []; if (!LIB.dir || !(await dirOk(false))) return out;
  try { for await (const [n, h, , path] of imgFolders()) { try { const r = JSON.parse(await (await (await h.getFileHandle('work.json')).getFile()).text()); if (r && r.sha1) { r._folder = path; out.push(r); } } catch (e) { } } } catch (e) { }
  return out;
}
async function libItems() {
  // 0.6.2: the Library lists the main folder only; the browser memory is a short-lived buffer, emptied at the next opening
  // without a usable folder (none chosen, or a browser without folder access) the browser records are listed instead, so imported work stays visible
  const src = LIB.dir && LIB.canFolder ? await scanFolder() : (await wkAll()).map(r => Object.assign({ _browser: true }, r));
  const map = new Map(); for (const r of src) { const o = map.get(r.sha1); if (!o || (r.savedAt || '') > (o.savedAt || '')) map.set(r.sha1, r); }
  return [...map.values()].sort((a, b) => (b.savedAt || '').localeCompare(a.savedAt || ''));
}
let libCache = [];
async function renderLibrary() {
  const box = $('libList'); if (!box) return;
  $('libFolder').textContent = LIB.dir ? `Main folder: ${LIB.dirName}${await dirOk(false) ? '' : ' (click "Reconnect folder" to allow access again)'}` : LIB.canFolder ? 'No main folder yet: the list below is the work kept in this browser only. Choose a main folder to keep it; the Library then lists that folder.' : 'Folders are not available in this view (they work in the offline file with Chrome or Edge). The work is kept in this browser; use Export to keep a copy.';
  $('libReconnect').style.display = LIB.dir && !(await dirOk(false)) ? '' : 'none'; $('libChoose').style.display = LIB.canFolder ? '' : 'none'; $('libChoose').textContent = LIB.dir ? 'Change main folder…' : 'Choose main folder…';
  const q = ($('libSearch').value || '').toLowerCase(); libCache = await libItems();
  const list = libCache.filter(r => !q || (r.name + ' ' + (r.stackName || '') + ' ' + (r.cond || '') + ' ' + sid(r) + (r.toCheck ? ' to check' : '') + (r.reviewed ? ' validated' : '')).toLowerCase().includes(q));
  $('libCount').textContent = `${libCache.length} processed image${libCache.length !== 1 ? 's' : ''}`;
  box.innerHTML = list.length ? list.map(r => { const rows = (r.results && r.results.rows || []).filter(x => !/total/i.test(x.layer)).slice(0, 3); const open = st.imgs.some(im => im.sha1 === r.sha1);
    return `<div class="lib" data-s="${esc(r.sha1)}">${r.thumb ? `<img src="${esc(r.thumb)}" alt="">` : '<span class="ph"></span>'}<div><b>${esc(r.name)}</b>${open ? ' <span class="tag">open</span>' : ''}${r.reviewed ? ' <span class="tag" style="background:#2c7a3a">validated</span>' : ''}${r.toCheck ? ` <span class="tag" style="background:#b07a00" title="From ${esc(r.contributor || 'a contributor')}">to check</span>` : ''}<br><span class="hint">${esc(fmtDate(r.savedAt))} · ${esc(short(r.stackName || ''))}${r.cond ? ' · ' + esc(r.cond) : ''}</span><br>` +
      `<span class="vals">${rows.map(x => `${esc(x.layer.replace(/^\S+\s+/, ''))} ${x.estimate ? '≈' : ''}${(+x.mean).toFixed(2)}`).join(' · ')}</span><br><span class="hint">${esc(wkSummary(r))}${r._folder ? ' · folder ' + esc(r._folder) : ''}</span></div>` +
      `<div class="col"><button class="pri" data-a="open">${open ? 'Show' : 'Open'}</button><button data-a="exp">Export</button></div></div>`; }).join('') : (LIB.dir ? '<p class="hint">No processed image in this folder yet. Open a micrograph: its work is written here automatically.</p>' : '<p class="hint">Choose a main folder: the Library shows the work stored in it.</p>');
}
async function libOpen(sha1) {
  const i = st.imgs.findIndex(im => im.sha1 === sha1); if (i >= 0) { select(i); return; }
  const r = libCache.find(x => x.sha1 === sha1); let blob = null, name = r ? r.name : 'image';
  const g = await imgGet(sha1); if (g && g.blob) { blob = g.blob; name = g.name || name; }
  if (!blob && r && r._folder && LIB.dir && await dirOk(true)) { try { let fd = LIB.dir; for (const part of r._folder.split('/')) fd = await fd.getDirectoryHandle(part); const idir = await fd.getDirectoryHandle('image'); for await (const [n, h] of idir.entries()) if (h.kind === 'file') { blob = await h.getFile(); name = n; break; } } catch (e) { } }
  if (!blob) { toast('The image file is not stored here: open ' + name + ' from your PC, its work will be restored'); $('fileIn').click(); return; }
  if (r && !(await wkGet(sha1))) await wkPut(Object.assign({}, r, { _folder: undefined, _browser: undefined }));
  await openFiles([new File([blob], name, { type: blob.type || g && g.type || 'image/png' })], true);
}
$('libList').onclick = async e => { const b = e.target.closest('button'), row = e.target.closest('.lib'); if (!b || !row) return; const s = row.dataset.s;
  if (b.dataset.a === 'open') libOpen(s); else { const r = libCache.find(x => x.sha1 === s); if (r) { const c = Object.assign({}, r); delete c._folder; delete c._browser; saveFile(folderName(r.name, r.sha1) + '.imcwork', new Blob([JSON.stringify({ app: 'IMC layer studio', kind: 'saved work', version: 1, items: [c] }, null, 1)], { type: 'application/json' })); } } };
$('libSearch').oninput = () => renderLibrary();
$('libChoose').onclick = chooseFolder;
$('libReconnect').onclick = folderReconnect; $('folderRe').onclick = () => LIB.dir ? folderReconnect() : chooseFolder();
$('libExportAll').onclick = () => wkExport(true); $('libImport').onclick = () => $('wkIn').click();
metaGet('dir').then(async d => { if (d && d.kind === 'directory' && !LIB.external) { LIB.dir = d; LIB.dirName = d.name; } if (!LIB.external) await browserCheck().catch(() => { }); renderLibrary(); folderUi(); });
// Main-folder access (0.6.0): browsers withdraw it when the page is reopened. While it is missing, a warning sits under the image name with a
// Reconnect button, and every image saved meanwhile is listed in meta 'folderPending' (sha1s); on reconnect they are all written.
async function folderPendAdd(sha1) { const l = (await metaGet('folderPending')) || []; if (!l.includes(sha1)) { l.push(sha1); await metaPut('folderPending', l); } }
async function folderUi() { const w = $('folderWarn'); if (!w) return;
  if (!LIB.dir && LIB.canFolder && OFFLINE) { w.classList.add('info'); $('folderWarnT').textContent = `Working folder not set: exports go to Downloads. Pick the folder of this html${HTML_DIR ? ` (${HTML_DIR})` : ''} once; exports and images will then use it.${/[\\/](Downloads|Desktop|Documents)$/i.test(HTML_DIR) ? ' The browser refuses Downloads, Desktop and Documents themselves: move this html to a folder of its own first.' : ''}`; $('folderRe').textContent = 'Choose folder…'; w.hidden = false; return; }
  w.classList.remove('info'); $('folderRe').textContent = 'Reconnect folder'; if (!LIB.dir || await dirOk(false)) { w.hidden = true; return; }
  const n = ((await metaGet('folderPending')) || []).length; $('folderWarnT').textContent = `Not written to the main folder "${LIB.dirName}": the browser asks for access again after the page is reopened.${n ? ` ${n} image${n > 1 ? 's' : ''} waiting.` : ''} Work is kept in this browser meanwhile.`; w.hidden = false; }
async function recToFolder(rec) { // write a browser record (and its image when the folder has none) to the main folder; false when the folder already has it, same or newer
  const sha1 = rec.sha1, fr = await folderRec(sha1); if (fr && (fr.savedAt || '') >= (rec.savedAt || '')) { await markInFolder(rec); return false; } const d = await findDir(sha1, rec.name, true);
  if (fr) await writeFile(d, 'earlier_work/work_' + String(fr.savedAt || 'unknown').replace(/[^0-9TZ]+/g, '-') + '.json', JSON.stringify(fr, null, 1));
  let has = false; try { for await (const _ of (await d.getDirectoryHandle('image')).keys()) { has = true; break; } } catch (e) { } if (!has) { const ib = await imgGet(sha1); if (ib && ib.blob) await writeFile(d, 'image/' + (ib.name || rec.name), ib.blob); }
  const c = Object.assign({}, rec); delete c._folder; delete c._browser; await writeFile(d, 'work.json', JSON.stringify(c, null, 1)); await markInFolder(rec); return true; }
async function markInFolder(rec) { if (!rec || !rec.sha1 || LIB.external) return; const m = (await metaGet('inFolder')) || {}; m[rec.sha1] = rec.savedAt || ''; await metaPut('inFolder', m); } // what the folder already holds, to check at the next opening without folder access
// 0.6.2: at opening, work found only in the browser (folder access lost, no folder yet,
// older versions) is never dropped silently: write it to the folder or export it first. The folder link (meta 'dir') is kept.
async function browserEmpty() { await wkReady; WK.mem.clear(); if (WK.db) for (const n of ['work', 'img']) await idbReq(n, 'readwrite', s => s.clear()); await metaPut('folderPending', []); await metaPut('inFolder', {}); }
async function browserOnlyRecs() { const all = (await wkAll()).filter(r => r && r.sha1), out = [], ok = await dirOk(false);
  // only a readable folder can prove the work is there (work.json same or newer AND an image file); without access nothing is emptied (checked again on reconnect)
  if (ok) for (const r of all) { const fr = await folderRec(r.sha1); let img = false; if (fr) try { const d = await findDir(r.sha1, r.name, false); for await (const _ of (await d.getDirectoryHandle('image')).keys()) { img = true; break; } } catch (e) { }
    if (!fr || (fr.savedAt || '') < (r.savedAt || '') || !img) out.push(r); } else out.push(...all); return { all, out, ok }; }
async function browserCheck() { if (st.imgs.length) return; const { all, out, ok } = await browserOnlyRecs(); if (!all.length) return;
  if (LIB.dir && !ok) return; // folder chosen but no access yet: keep everything, the check runs again when the folder is reconnected
  if (!out.length) { await browserEmpty(); return; } // the folder holds every analysis and its image
  const n = out.length || all.length;
  $('brText').innerHTML = `${n} analys${n > 1 ? 'es are' : 'is is'} stored in this browser${ok ? ' and not (or in an older state) in the main folder' : LIB.dir ? `; the main folder "${esc(LIB.dirName)}" needs your permission again to check them` : ' and no main folder is chosen yet'}: ${out.concat(out.length ? [] : all).slice(0, 6).map(r => esc(r.name)).join(', ')}${n > 6 ? '…' : ''}.<br><br>The app now keeps work in folders only and empties the browser memory at opening. Choose what to do with these first. Export keeps the work (lines, settings, results) but not the images: open them again from your PC to restore it.`;
  $('brWrite').textContent = LIB.dir ? 'Write to the folder, then empty' : 'Choose a folder, write, then empty'; $('brWrite').hidden = !LIB.canFolder;
  $('brModal').classList.add('on'); }
{ const close = () => $('brModal').classList.remove('on');
  $('brKeep').onclick = () => { close(); toast('Kept in the browser for now; asked again at the next opening'); };
  $('brDel').onclick = async () => { if ($('brDel').dataset.arm !== '1') { $('brDel').dataset.arm = '1'; $('brDel').textContent = 'Click again to delete'; return; } $('brDel').dataset.arm = ''; $('brDel').textContent = 'Delete it'; close(); await browserEmpty(); renderLibrary(); folderUi(); toast('Browser memory emptied'); };
  $('brExp').onclick = async () => { const all = (await wkAll()).map(r => { const c = Object.assign({}, r); delete c._folder; delete c._browser; return c; });
    const okSave = await saveFile('browser_work_' + new Date().toISOString().slice(0, 10) + '.imcwork', new Blob([JSON.stringify({ app: 'IMC layer studio', kind: 'saved work', version: 1, items: all }, null, 1)], { type: 'application/json' }));
    if (okSave === false) { toast('Export not saved: nothing emptied'); return; } close(); await browserEmpty(); renderLibrary(); folderUi(); toast(all.length + ' analyses exported (Library › Import brings them back), browser emptied'); };
  $('brWrite').onclick = async () => { close(); if (!LIB.dir) { await chooseFolder(); if (!LIB.dir) { toast('No folder chosen: nothing emptied'); return; } }
    if (!(await dirOk(true))) { toast('Folder access refused: nothing emptied'); return; } setState('Writing to the main folder…', true); let n = 0, bad = 0;
    for (const r of await wkAll()) { try { if (await recToFolder(r)) n++; } catch (e) { bad++; } }
    if (bad) { setState(`${bad} not written: browser kept`, false, true); return; } await browserEmpty(); setState(`${n} written to ${LIB.dirName}, browser emptied`, false); renderLibrary(); folderUi(); }; }
async function folderReconnect() { if (!LIB.dir) return; if (!(await dirOk(true))) { toast('Folder access refused'); folderUi(); return; }
  setState('Writing to the main folder…', true); await folderSaveAll(); let n = 0;
  for (const sha1 of (await metaGet('folderPending')) || []) { if (st.imgs.some(im => im.sha1 === sha1)) { n++; continue; } const rec = await wkGet(sha1); if (!rec) continue;
    try { if (await recToFolder(rec)) n++; } catch (e) { toast('Folder not written: ' + (e.message || e)); } }
  await metaPut('folderPending', []); setState(`Main folder connected, ${n} image${n !== 1 ? 's' : ''} written`, false); toast('Folder connected'); await browserCheck().catch(() => { }); folderUi(); renderLibrary(); }

// ------------------------------------------------------------------ compile mode: a series report across processed images (one slice per image)
const CP = Object.assign({ title: 'IMC growth series', xName: 'Number of reflows', xUnit: '', layer: '', order: 'list', summary: '', discussion: '', conclusion: '' }, LS.get('imc.compile', {}));
const saveCP = () => LS.set('imc.compile', CP);
const layerKey = n => n.replace(/^[0-9+]+\s+/, '').replace(/\s+/g, ' ').trim();
let cpItems = [];
async function cpSetSlice(sha1, patch) {
  const r = cpItems.find(x => x.sha1 === sha1); if (!r) return; r.slice = Object.assign({ on: false, label: '', x: '', notes: '' }, r.slice, patch);
  { const l0 = tcLevel(r.tc), pre = { label: l0 ? l0[3] : '', x: l0 ? l0[0] : '', notes: [r.tc ? tcSummary(r.tc) : r.cond || '', sid(r)].filter(Boolean).join(', ') }; for (const k of ['label', 'x', 'notes']) if ((r.slice[k] === '' || r.slice[k] == null) && !(k in patch)) r.slice[k] = pre[k]; }
  const im = st.imgs.find(x => x.sha1 === sha1); if (im) { im.slice = r.slice; if (im.saved) im.saved.slice = r.slice; }
  const rec = await wkGet(sha1); if (rec) { rec.slice = r.slice; await wkPut(rec); if (LIB.dir && rec._folder !== undefined) { } }
  if (im) wkSave(im); else if (LIB.dir && await dirOk(false)) { try { const d = await findDir(sha1, r.name, true); const c = Object.assign({}, rec || r); delete c._folder; delete c._browser; c.slice = r.slice; await writeFile(d, 'work.json', JSON.stringify(c, null, 1)); } catch (e) { } }
  cpChart();
}
async function renderCompile() {
  for (const k of ['title', 'xName', 'xUnit', 'summary', 'discussion', 'conclusion']) if (document.activeElement !== $('cp_' + k)) $('cp_' + k).value = CP[k];
  { const all = await libItems(), open = st.imgs.map(im => all.find(x => x.sha1 === im.sha1)).filter(Boolean); cpItems = $('cpClosed').checked ? open.concat(all.filter(r => !open.includes(r))) : open;
    const nc = all.length - open.length; $('cpOnly').textContent = $('cpClosed').checked ? '' : `Only the open images are shown${nc > 0 ? ` (${nc} closed image${nc > 1 ? 's' : ''} in the Library)` : ''}. Open more from the Library, or tick the box above.`; }
  for (const im of st.imgs) { const r = cpItems.find(x => x.sha1 === im.sha1); if (r && im.slice) r.slice = im.slice; }
  const layers = []; cpItems.forEach(r => (r.results && r.results.rows || []).forEach(x => { const k = layerKey(x.layer); if (!/total/i.test(k) && !layers.includes(k)) layers.push(k); }));
  if (!CP.layer || !layers.includes(CP.layer)) CP.layer = layers.find(k => /IMC|Cu6Sn5/.test(k) && !/total|Ni-side/i.test(k)) || layers[0] || '';
  $('cp_layer').innerHTML = layers.map(k => `<option ${k === CP.layer ? 'selected' : ''}>${esc(k)}</option>`).join('');
  const lv = cpItems.map(r => tcLevel(r.tc)).filter(l => l && l[1]); if (lv.length && (!CP.xName || CP.xName === 'Number of reflows') && !cpItems.some(r => r.slice && r.slice.x !== '' && r.slice.x != null)) { CP.xName = lv[0][1]; CP.xUnit = lv[0][2] || ''; saveCP(); for (const k of ['xName', 'xUnit']) $('cp_' + k).value = CP[k]; }
  $('cpList').innerHTML = cpItems.length ? cpItems.map(r => { const l0 = tcLevel(r.tc), s = Object.assign({ label: l0 ? l0[3] : '', x: l0 ? l0[0] : '', notes: [r.tc ? tcSummary(r.tc) : r.cond || '', sid(r)].filter(Boolean).join(', ') }, Object.fromEntries(Object.entries(r.slice || {}).filter(([, v]) => v !== '' && v != null)));
    return `<div class="cps" data-s="${esc(r.sha1)}"><label class="ck"><input type="checkbox" data-f="on" ${s.on ? 'checked' : ''}><b>${esc(r.name)}</b></label>${st.imgs.some(im => im.sha1 === r.sha1) ? '<button class="mv" data-mv="-1" title="Move up (also in the image list)">↑</button><button class="mv" data-mv="1" title="Move down">↓</button>' : ''}<span class="hint">${esc(short(r.stackName || ''))}${(r.tc ? tcSummary(r.tc) : r.cond) ? ' · ' + esc(r.tc ? tcSummary(r.tc) : r.cond) : ''}${sid(r) ? ' · ' + esc(sid(r)) : ''}</span>
      <div class="grid3"><label class="hint">Label<input type="text" data-f="label" value="${esc(s.label || '')}" placeholder="e.g. R10"></label><label class="hint">Value (${esc(CP.xName || 'x')})<input type="number" step="any" data-f="x" value="${esc(s.x ?? '')}"></label></div>
      <label class="hint">Context for this slice (sample, condition, remarks)<textarea data-f="notes" rows="2">${esc(s.notes || '')}</textarea></label></div>`; }).join('') : '<p class="hint">No processed image yet.</p>';
  cpChart();
}
function cpSlices() { return cpItems.filter(r => r.slice && r.slice.on).map(r => Object.assign({}, r, { xv: r.slice.x === '' || r.slice.x == null ? NaN : +r.slice.x })).sort((a, b) => CP.order === 'value' ? (isNaN(a.xv) ? 1e99 : a.xv) - (isNaN(b.xv) ? 1e99 : b.xv) : 0); }
function rowOf(r, k) { return (r.results && r.results.rows || []).find(x => layerKey(x.layer) === k); }
function fitAll(xs, ys) {
  const out = [], lin = (X, Y) => { const n = X.length, mx = X.reduce((a, b) => a + b, 0) / n, my = Y.reduce((a, b) => a + b, 0) / n; let sxy = 0, sxx = 0; for (let i = 0; i < n; i++) { sxy += (X[i] - mx) * (Y[i] - my); sxx += (X[i] - mx) ** 2; } const b = sxx ? sxy / sxx : 0; return [my - b * mx, b]; };
  const r2 = f => { const my = ys.reduce((a, b) => a + b, 0) / ys.length; let ss = 0, st2 = 0; ys.forEach((y, i) => { ss += (y - f(xs[i])) ** 2; st2 += (y - my) ** 2; }); return st2 ? 1 - ss / st2 : NaN; };
  if (xs.length < 3) return out;
  { const [a, b] = lin(xs, ys); out.push({ name: 'Linear', eq: `y = ${a.toFixed(3)} + ${b.toFixed(4)}·x`, f: x => a + b * x, r2: r2(x => a + b * x) }); }
  if (xs.every(x => x >= 0)) { const [a, b] = lin(xs.map(Math.sqrt), ys); out.push({ name: 'Square root (diffusion)', eq: `y = ${a.toFixed(3)} + ${b.toFixed(4)}·√x`, f: x => a + b * Math.sqrt(x), r2: r2(x => a + b * Math.sqrt(x)) }); }
  if (xs.every(x => x > 0) && ys.every(y => y > 0)) { const [la, n] = lin(xs.map(Math.log), ys.map(Math.log)), a = Math.exp(la); out.push({ name: 'Power law', eq: `y = ${a.toFixed(3)}·x^${n.toFixed(3)}`, f: x => a * x ** n, r2: r2(x => a * x ** n), n }); }
  return out;
}
function svgTrend(sl, k, w, h, withFits) {
  const pts = sl.map(r => ({ x: r.xv, r: rowOf(r, k) })).filter(p => !isNaN(p.x) && p.r).sort((p, q) => p.x - q.x); if (!pts.length) return '<p class="hint">Enter a value for each selected slice to draw the trend.</p>';
  const xmax = Math.max(...pts.map(p => p.x)) * 1.08 || 1, ymax = Math.ceil(Math.max(...pts.map(p => p.r.mean + p.r.sd)) * 1.15 * 2) / 2 || 1;
  const X = v => 46 + v / xmax * (w - 60), Y = v => h - 34 - v / ymax * (h - 50); let g = '';
  for (let t = 0; t <= ymax + 1e-9; t += ymax > 8 ? 2 : ymax > 3 ? 1 : 0.5) g += `<line x1="46" x2="${w - 14}" y1="${Y(t)}" y2="${Y(t)}" stroke="#000" opacity=".1"/><text x="40" y="${Y(t) + 4}" text-anchor="end">${t}</text>`;
  const fits = withFits ? fitAll(pts.map(p => p.x), pts.map(p => p.r.mean)) : [], cols = ['#0b4f8a', '#c1121f', '#2c7a3a'];
  fits.forEach((f, i) => { let d = ''; for (let j = 0; j <= 60; j++) { const x = xmax * j / 60; if (f.name === 'Power law' && x === 0) continue; d += (d ? 'L' : 'M') + X(x).toFixed(1) + ' ' + Y(Math.max(0, Math.min(ymax, f.f(x)))).toFixed(1); } g += `<path d="${d}" fill="none" stroke="${cols[i]}" stroke-width="1.5" stroke-dasharray="5 3"/><text x="${w - 16}" y="${18 + i * (w > 400 ? 21 : 15)}" text-anchor="end" fill="${cols[i]}">${esc(f.name)} R² ${f.r2.toFixed(2)}</text>`; });
  pts.forEach(p => { g += `<line x1="${X(p.x)}" x2="${X(p.x)}" y1="${Y(p.r.mean - p.r.sd)}" y2="${Y(p.r.mean + p.r.sd)}" stroke="#333"/><line x1="${X(p.x) - 4}" x2="${X(p.x) + 4}" y1="${Y(p.r.p10)}" y2="${Y(p.r.p10)}" stroke="#999"/><line x1="${X(p.x) - 4}" x2="${X(p.x) + 4}" y1="${Y(p.r.p90)}" y2="${Y(p.r.p90)}" stroke="#999"/><circle cx="${X(p.x)}" cy="${Y(p.r.mean)}" r="4.5" fill="#c8542a"/>`; });
  g += `<text x="${(w + 46) / 2}" y="${h - 6}" text-anchor="middle">${esc(CP.xName)}${CP.xUnit ? ' (' + esc(CP.xUnit) + ')' : ''}</text><text x="12" y="${h / 2}" transform="rotate(-90 12 ${h / 2})" text-anchor="middle">${esc(k)} (µm)</text>`;
  pts.forEach(p => g += `<text x="${X(p.x)}" y="${h - 20}" text-anchor="middle">${p.x}</text>`);
  return `<svg viewBox="0 0 ${w} ${h}" width="100%" style="max-width:${w}px;font:${w > 400 ? 17 : 12}px sans-serif">${g}</svg>`;
}
function cpChart() { const sl = cpSlices(); $('cpCount').textContent = `${sl.length} slice${sl.length !== 1 ? 's' : ''} selected`; const big = !!$('tab-comp').closest('#compPage'); $('cpChart').innerHTML = sl.length ? svgTrend(sl, CP.layer, big ? 560 : 360, big ? 340 : 220, true) : ''; }
function cpCsv(sl) { const layers = []; sl.forEach(r => (r.results && r.results.rows || []).forEach(x => { const k = layerKey(x.layer); if (!layers.includes(k)) layers.push(k); }));
  const q = v => /[",\n]/.test(String(v)) ? '"' + String(v).replace(/"/g, '""') + '"' : v;
  let s = ['label', CP.xName + (CP.xUnit ? ' (' + CP.xUnit + ')' : ''), 'image', 'sha1', 'stack', 'px_per_um', 'corrections', ...layers.flatMap(k => [k + ' mean', k + ' SD', k + ' median', k + ' P10', k + ' P90', k + ' weak edge %']), 'context', 'condition', 'condition_type', 'sample'].map(q).join(',') + '\n';
  sl.forEach(r => { s += [r.slice.label, isNaN(r.xv) ? '' : r.xv, r.name, r.sha1, r.stackName, r.results ? (+r.results.pxum).toFixed(3) : '', (r.corr || []).length, ...layers.flatMap(k => { const x = rowOf(r, k); return x ? [x.mean, x.sd, x.median, x.p10, x.p90, x.weakPct != null ? x.weakPct : ''] : ['', '', '', '', '', '']; }), r.slice.notes, r.tc ? tcSummary(r.tc) : r.cond || '', r.tc ? r.tc.type : '', sid(r)].map(q).join(',') + '\n'; }); return s; }
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function ensureOpen(r) { let im = st.imgs.find(x => x.sha1 === r.sha1); if (!im) { await libOpen(r.sha1); im = st.imgs.find(x => x.sha1 === r.sha1); } if (!im) return null;
  for (let t = 0; t < 300 && (im.busy || !im.res); t++) await sleep(200); return im.res ? im : null; }
async function annotatedJpeg(im, maxW) { const c = document.createElement('canvas'); c.width = im.work.width; c.height = im.work.height; const o = c.getContext('2d'); o.drawImage(im.work, 0, 0);
  drawLines(o, im, 1, 0, 0, Math.max(2, Math.round(im.res.PX * im.res.f / 10)), false); const sel = ann.sel; ann.sel = -1; drawAnn(o, im, 1, 0, 0); ann.sel = sel;
  const k = Math.min(1, maxW / c.width), d = document.createElement('canvas'); d.width = Math.round(c.width * k); d.height = Math.round(c.height * k); d.getContext('2d').drawImage(c, 0, 0, d.width, d.height); return d.toDataURL('image/jpeg', 0.82); }
function svgProfile(im, k) { const rr = resultRows(im).find(x => layerKey(x.name) === k); if (!rr) return ''; const xs = im.res.xUm, n = xs.length, xmax = xs[n - 1] || 1, ymax = Math.ceil(Math.max(1, rr.st[4] * 1.4)), w = 520, h = 120, step = Math.max(1, Math.floor(n / 400));
  let d = ''; for (let i = 0; i < n; i += step) d += (i ? 'L' : 'M') + (36 + xs[i] / xmax * (w - 46)).toFixed(1) + ' ' + (h - 18 - Math.min(ymax, rr.v[i]) / ymax * (h - 28)).toFixed(1);
  return `<svg viewBox="0 0 ${w} ${h}" width="100%" style="max-width:${w}px;font:11px sans-serif"><line x1="36" x2="${w - 10}" y1="${h - 18}" y2="${h - 18}" stroke="#999"/><text x="30" y="${h - 14}" text-anchor="end">0</text><text x="30" y="14" text-anchor="end">${ymax}</text><path d="${d}" fill="none" stroke="#c8542a" stroke-width="1.2"/><text x="${w - 10}" y="${h - 4}" text-anchor="end">µm along the interface (0–${Math.round(xmax)})</text></svg>`; }
// ---- report charts (drawn on canvas, same figures as the reflow compilation report) and Word / HTML writers
const PAL = ['#1f5fa8', '#e07b00', '#2c9a4a', '#9b3fb5', '#c1121f', '#6b6b6b'];
function chartCanvas(w, h, xr, yr, xl, yl, ticksX) {
  const S = 2, c = document.createElement('canvas'); c.width = w * S; c.height = h * S; const o = c.getContext('2d'); o.scale(S, S); o.fillStyle = '#fff'; o.fillRect(0, 0, w, h);
  const L = 62, R = 18, T = 30, B = 50, X = v => L + (v - xr[0]) / (xr[1] - xr[0] || 1) * (w - L - R), Y = v => h - B - (v - yr[0]) / (yr[1] - yr[0] || 1) * (h - T - B);
  o.font = '13px Arial'; o.fillStyle = '#222'; o.strokeStyle = '#ddd'; o.lineWidth = 1;
  const span = yr[1] - yr[0], st = span > 16 ? 4 : span > 8 ? 2 : span > 3 ? 1 : span > 1.2 ? 0.5 : 0.2;
  o.textAlign = 'right'; for (let t = Math.ceil(yr[0] / st) * st; t <= yr[1] + 1e-9; t += st) { o.beginPath(); o.moveTo(L, Y(t)); o.lineTo(w - R, Y(t)); o.stroke(); o.fillText(+t.toFixed(2), L - 6, Y(t) + 4); }
  o.textAlign = 'center'; (ticksX || []).forEach(t => o.fillText(t[1], X(t[0]), h - B + 18));
  o.strokeStyle = '#333'; o.beginPath(); o.moveTo(L, T - 6); o.lineTo(L, h - B); o.lineTo(w - R, h - B); o.stroke();
  o.font = '14px Arial'; o.fillText(xl, (L + w - R) / 2, h - 10); o.save(); o.translate(16, (T + h - B) / 2); o.rotate(-Math.PI / 2); o.fillText(yl, 0, 0); o.restore();
  return { c, o, X, Y, L, R, T, B, w, h };
}
const done = ch => ({ url: ch.c.toDataURL('image/png'), w: ch.w, h: ch.h });
function legend(ch, items) { let x = ch.L + 8; ch.o.font = '12px Arial'; ch.o.textAlign = 'left'; items.forEach(([lab, col, kind]) => { ch.o.fillStyle = col; ch.o.strokeStyle = col; if (kind === 'line') { ch.o.setLineDash([6, 3]); ch.o.beginPath(); ch.o.moveTo(x, 14); ch.o.lineTo(x + 18, 14); ch.o.stroke(); ch.o.setLineDash([]); } else if (kind === 'band') { ch.o.globalAlpha = .25; ch.o.fillRect(x, 8, 18, 12); ch.o.globalAlpha = 1; } else { ch.o.beginPath(); ch.o.arc(x + 9, 14, 5, 0, 7); ch.o.fill(); }
  ch.o.fillStyle = '#222'; ch.o.fillText(lab, x + 24, 18); x += 30 + ch.o.measureText(lab).width + 14; }); }
const pct = (a, q) => { const i = q * (a.length - 1), lo = Math.floor(i), hi = Math.ceil(i); return a[lo] + (a[hi] - a[lo]) * (i - lo); };
function distOf(v) { const a = Float64Array.from(v).filter(x => isFinite(x)).sort(); let m = 0; for (const x of a) m += x; return { mean: m / a.length, p5: pct(a, .05), p10: pct(a, .1), p25: pct(a, .25), p50: pct(a, .5), p75: pct(a, .75), p90: pct(a, .9), p95: pct(a, .95), max: a[a.length - 1], sd: Math.sqrt(a.reduce((s, x) => s + (x - m / a.length) ** 2, 0) / a.length) }; }
function figTrend(S, k, fits, xl) { // Figure: mean ± SD, median, P10–P90 band, fits
  const P = S.filter(s => s.d[k] && !isNaN(s.xv)).sort((p, q) => p.xv - q.xv); /* by X value, not list order (release check) */ if (!P.length) return null; const xmax = Math.max(...P.map(s => s.xv)), ymax = Math.max(...P.map(s => Math.max(s.d[k].p90, s.d[k].mean + s.d[k].sd))) * 1.12;
  const ch = chartCanvas(900, 440, [0, xmax * 1.06 || 1], [0, ymax], xl, k + ' thickness (µm)', P.map(s => [s.xv, String(s.xv)])), o = ch.o;
  o.fillStyle = 'rgba(31,95,168,.15)'; o.beginPath(); P.forEach((s, i) => (i ? o.lineTo : o.moveTo).call(o, ch.X(s.xv), ch.Y(s.d[k].p90))); P.slice().reverse().forEach(s => o.lineTo(ch.X(s.xv), ch.Y(s.d[k].p10))); o.closePath(); o.fill();
  const fc = ['#c1121f', '#2c9a4a', '#9b3fb5']; fits.forEach((f, i) => { o.strokeStyle = fc[i]; o.lineWidth = 1.6; o.setLineDash([7, 4]); o.beginPath(); let m = false; for (let j = 0; j <= 100; j++) { const x = xmax * 1.03 * j / 100; if (f.n != null && x <= 0) continue; const y = f.f(x); if (!isFinite(y)) continue; m ? o.lineTo(ch.X(x), ch.Y(Math.max(0, Math.min(ymax, y)))) : o.moveTo(ch.X(x), ch.Y(Math.max(0, Math.min(ymax, y)))); m = true; } o.stroke(); o.setLineDash([]); });
  P.forEach(s => { const d = s.d[k], x = ch.X(s.xv); o.strokeStyle = '#1f5fa8'; o.lineWidth = 1.5; o.beginPath(); o.moveTo(x, ch.Y(d.mean - d.sd)); o.lineTo(x, ch.Y(d.mean + d.sd)); o.moveTo(x - 6, ch.Y(d.mean - d.sd)); o.lineTo(x + 6, ch.Y(d.mean - d.sd)); o.moveTo(x - 6, ch.Y(d.mean + d.sd)); o.lineTo(x + 6, ch.Y(d.mean + d.sd)); o.stroke();
    o.fillStyle = '#1f5fa8'; o.beginPath(); o.arc(x, ch.Y(d.mean), 5.5, 0, 7); o.fill(); o.fillStyle = '#e07b00'; o.fillRect(x - 5, ch.Y(d.p50) - 1.5, 10, 3); });
  legend(ch, [['Mean ± 1 SD', '#1f5fa8'], ['Median', '#e07b00'], ['P10–P90', '#1f5fa8', 'band'], ...fits.map((f, i) => [`${f.name} (R² ${f.r2.toFixed(2)})`, fc[i], 'line'])]); return done(ch);
}
function figBox(S, k, xl) { // Figure: box P25–P75, median, whiskers P5–P95, diamond mean
  const P = S.filter(s => s.d[k]); if (!P.length) return null; const ymax = Math.max(...P.map(s => s.d[k].p95)) * 1.12, n = P.length;
  const ch = chartCanvas(900, 400, [0, n + 1], [0, ymax], xl, k + ' thickness (µm)', P.map((s, i) => [i + 1, s.lab])), o = ch.o;
  P.forEach((s, i) => { const d = s.d[k], x = ch.X(i + 1), bw = Math.min(60, (ch.w - ch.L - ch.R) / (n + 1) * 0.5); o.strokeStyle = '#333'; o.lineWidth = 1.2; o.beginPath(); o.moveTo(x, ch.Y(d.p5)); o.lineTo(x, ch.Y(d.p25)); o.moveTo(x, ch.Y(d.p75)); o.lineTo(x, ch.Y(d.p95)); o.moveTo(x - bw / 4, ch.Y(d.p5)); o.lineTo(x + bw / 4, ch.Y(d.p5)); o.moveTo(x - bw / 4, ch.Y(d.p95)); o.lineTo(x + bw / 4, ch.Y(d.p95)); o.stroke();
    o.fillStyle = 'rgba(31,95,168,.3)'; o.fillRect(x - bw / 2, ch.Y(d.p75), bw, ch.Y(d.p25) - ch.Y(d.p75)); o.strokeRect(x - bw / 2, ch.Y(d.p75), bw, ch.Y(d.p25) - ch.Y(d.p75)); o.strokeStyle = '#e07b00'; o.lineWidth = 2.5; o.beginPath(); o.moveTo(x - bw / 2, ch.Y(d.p50)); o.lineTo(x + bw / 2, ch.Y(d.p50)); o.stroke();
    o.fillStyle = '#c1121f'; o.beginPath(); const y = ch.Y(d.mean); o.moveTo(x, y - 6); o.lineTo(x + 6, y); o.lineTo(x, y + 6); o.lineTo(x - 6, y); o.closePath(); o.fill(); });
  legend(ch, [['P25–P75', '#1f5fa8', 'band'], ['Median', '#e07b00'], ['Mean', '#c1121f']]); return done(ch);
}
function figMean(S, k, xl, col) { const P = S.filter(s => s.d[k] && !isNaN(s.xv)).sort((p, q) => p.xv - q.xv); /* by X value, not list order (release check) */ if (!P.length) return null; const xmax = Math.max(...P.map(s => s.xv)), ymax = Math.max(...P.map(s => s.d[k].mean + s.d[k].sd)) * 1.2;
  const ch = chartCanvas(900, 340, [0, xmax * 1.06 || 1], [0, ymax], xl, k + ' thickness (µm)', P.map(s => [s.xv, String(s.xv)])), o = ch.o; o.strokeStyle = col; o.fillStyle = col; o.lineWidth = 1.5;
  o.beginPath(); P.forEach((s, i) => (i ? o.lineTo : o.moveTo).call(o, ch.X(s.xv), ch.Y(s.d[k].mean))); o.stroke();
  P.forEach(s => { const d = s.d[k], x = ch.X(s.xv); o.beginPath(); o.moveTo(x, ch.Y(d.mean - d.sd)); o.lineTo(x, ch.Y(d.mean + d.sd)); o.stroke(); o.beginPath(); o.arc(x, ch.Y(d.mean), 5.5, 0, 7); if (d.weak >= 50) { o.save(); o.fillStyle = '#fff'; o.fill(); o.restore(); o.stroke(); } else o.fill(); }); // hollow = weak edge over half the width or more
  legend(ch, [['Mean ± 1 SD', col]]); return done(ch); }
function figProfiles(S, layers) { // one panel per slice, all measured layers along the interface
  const n = S.length, ph = 150, w = 900, h = 40 + n * ph, c = document.createElement('canvas'); c.width = w * 2; c.height = h * 2; const o = c.getContext('2d'); o.scale(2, 2); o.fillStyle = '#fff'; o.fillRect(0, 0, w, h);
  const ymax = Math.max(1, ...S.flatMap(s => layers.filter(k => s.d[k]).map(k => s.d[k].p95))) * 1.15;
  o.font = '12px Arial'; let lx = 70; layers.forEach((k, i) => { o.fillStyle = PAL[i % PAL.length]; o.fillRect(lx, 12, 18, 3); o.fillStyle = '#222'; o.fillText(k, lx + 24, 17); lx += 40 + o.measureText(k).width; });
  S.forEach((s, j) => { const y0 = 30 + j * ph, X = (v, xm) => 62 + v / xm * (w - 80), Y = v => y0 + ph - 24 - Math.min(ymax, v) / ymax * (ph - 34);
    o.strokeStyle = '#ccc'; o.beginPath(); o.moveTo(62, Y(0)); o.lineTo(w - 18, Y(0)); o.moveTo(62, Y(ymax)); o.lineTo(62, Y(0)); o.stroke(); o.fillStyle = '#222'; o.textAlign = 'right'; o.fillText('0', 56, Y(0) + 4); o.fillText(ymax.toFixed(0) + ' µm', 56, Y(ymax) + 8); o.textAlign = 'left'; o.font = 'bold 12px Arial'; o.fillText(s.lab, 70, y0 + 6); o.font = '12px Arial';
    layers.forEach((k, i) => { const v = s.v[k]; if (!v) return; const xm = s.xUm[s.xUm.length - 1] || 1, step = Math.max(1, Math.floor(v.length / 900)); o.strokeStyle = PAL[i % PAL.length]; o.lineWidth = 1; o.beginPath(); for (let q = 0; q < v.length; q += step) (q ? o.lineTo : o.moveTo).call(o, X(s.xUm[q], xm), Y(v[q])); o.stroke(); });
    o.fillStyle = '#666'; o.textAlign = 'right'; o.fillText(`${Math.round(s.xUm[s.xUm.length - 1])} µm along the interface`, w - 18, y0 + ph - 8); o.textAlign = 'left'; });
  return { url: c.toDataURL('image/png'), w, h };
}
function cropBand(im, srcCanvas) { const r = im.res, f = r.f; let lo = 1e9, hi = -1e9; r.b.forEach(b => { for (let x = 0; x < b.length; x++) { if (b[x] < lo) lo = b[x]; if (b[x] > hi) hi = b[x]; } });
  const H = im.work.height, m = Math.max(4 * r.PX, (hi - lo) * 0.35) * f, y0 = Math.max(0, Math.floor(lo * f - m)), y1 = Math.min(H, Math.ceil(hi * f + m)), k = Math.min(1, 1600 / im.work.width);
  const d = document.createElement('canvas'); d.width = Math.round(im.work.width * k); d.height = Math.round((y1 - y0) * k); d.getContext('2d').drawImage(srcCanvas, 0, y0, im.work.width, y1 - y0, 0, 0, d.width, d.height); return { url: d.toDataURL('image/jpeg', 0.85), w: d.width, h: d.height }; }
function rawThumb(im) { const k = Math.min(1, 700 / im.w), d = document.createElement('canvas'); d.width = Math.round(im.w * k); d.height = Math.round(im.h * k); d.getContext('2d').drawImage(im.src, 0, 0, d.width, d.height); return { url: d.toDataURL('image/jpeg', 0.82), w: d.width, h: d.height }; }
function gridFig(items, cols) { const cw = 600, ims = items.map(x => x.img), ch = Math.round(cw * ims[0].h / ims[0].w), rows = Math.ceil(items.length / cols), c = document.createElement('canvas'); c.width = cols * cw; c.height = rows * (ch + 34); const o = c.getContext('2d'); o.fillStyle = '#fff'; o.fillRect(0, 0, c.width, c.height);
  return Promise.all(ims.map(m => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = m.url; }))).then(I => { I.forEach((img, n) => { const x = (n % cols) * cw, y = Math.floor(n / cols) * (ch + 34); o.drawImage(img, x + 4, y + 30, cw - 8, ch - 4); o.fillStyle = '#111'; o.font = 'bold 22px Arial'; o.fillText(items[n].lab, x + 8, y + 24); }); return { url: c.toDataURL('image/jpeg', 0.85), w: c.width, h: c.height }; }); }
async function falseCrop(im) { const o = await call({ op: 'render', key: im.key, view: 'false', lo: st.view.eLo, hi: st.view.eHi, bands: st.view.eBands, sigma: st.view.eSig, fc: st.view.fc }); const c = toCanvas(o.w, o.h, new Int32Array(o.buf)), big = document.createElement('canvas'); big.width = im.work.width; big.height = im.work.height; big.getContext('2d').drawImage(c, 0, 0, big.width, big.height); return cropBand(im, big); }
function annotatedCanvas(im) { const c = document.createElement('canvas'); c.width = im.work.width; c.height = im.work.height; const o = c.getContext('2d'); o.drawImage(im.work, 0, 0); drawLines(o, im, 1, 0, 0, Math.max(2, Math.round(im.res.PX * im.res.f / 10)), false); const sel = ann.sel; ann.sel = -1; drawAnn(o, im, 1, 0, 0); ann.sel = sel; return c; }
// ---- the report model is a list of blocks rendered both to HTML and to Word
function toHtml(title, blocks) { const B = blocks.map(b => b.h1 ? `<h2>${esc(b.h1)}</h2>` : b.h2 ? `<h3>${esc(b.h2)}</h3>` : b.p != null ? `<p class="${b.you ? 'you' + (b.empty ? ' empty' : '') : b.meta ? 'meta' : ''}">${esc(b.p).replace(/\n/g, '<br>')}</p>`
  : b.table ? `<table><tr>${b.table[0].map(c => `<th>${esc(c)}</th>`).join('')}</tr>${b.table.slice(1).map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</table>` : b.img ? `<figure><img src="${b.img.url}" alt=""><figcaption>${esc(b.cap || '')}</figcaption></figure>` : '').join('\n');
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><style>body{font:15px/1.5 Calibri,Arial,sans-serif;color:#111;max-width:980px;margin:0 auto;padding:28px 24px}h1{font-size:28px;margin:0 0 4px}h2{font-size:20px;border-bottom:2px solid #111;padding-bottom:3px;margin-top:30px}h3{font-size:16px;margin:18px 0 6px}table{border-collapse:collapse;width:100%;font-size:13px;margin:6px 0 12px}th,td{border:1px solid #ccc;padding:4px 7px;text-align:left}th{background:#eef2f7}figure{margin:12px 0;break-inside:avoid}figure img{width:100%;border:1px solid #ddd}figcaption{font-size:13px;color:#444;font-style:italic}.meta{color:#555;font-size:13px}.you{border:1px dashed #999;padding:8px 10px}.you.empty{color:#999;font-style:italic}</style></head><body><h1>${esc(title)}</h1>\n${B}</body></html>`; }
const xe = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
async function toDocx(title, blocks) {
  const z = new JSZip(), media = []; let body = '';
  const run = (t, o = {}) => String(t).split('\n').map((line, i) => `${i ? '<w:r><w:br/></w:r>' : ''}<w:r><w:rPr>${o.b ? '<w:b/>' : ''}${o.i ? '<w:i/>' : ''}${o.color ? `<w:color w:val="${o.color}"/>` : ''}${o.sz ? `<w:sz w:val="${o.sz}"/>` : ''}</w:rPr><w:t xml:space="preserve">${xe(line)}</w:t></w:r>`).join('');
  const para = (t, style, o) => `<w:p>${style ? `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>` : ''}${run(t, o)}</w:p>`;
  body += para(title, 'Title');
  for (const b of blocks) {
    if (b.h1) body += para(b.h1, 'Heading1'); else if (b.h2) body += para(b.h2, 'Heading2');
    else if (b.p != null) body += b.you ? `<w:p><w:pPr><w:pBdr><w:top w:val="dashed" w:sz="4" w:space="4" w:color="999999"/><w:left w:val="dashed" w:sz="4" w:space="4" w:color="999999"/><w:bottom w:val="dashed" w:sz="4" w:space="4" w:color="999999"/><w:right w:val="dashed" w:sz="4" w:space="4" w:color="999999"/></w:pBdr></w:pPr>${run(b.p, b.empty ? { i: true, color: '888888' } : {})}</w:p>` : para(b.p, null, b.meta ? { sz: 18, color: '555555' } : {});
    else if (b.table) { const n = b.table[0].length, cw = Math.floor(9600 / n); body += `<w:tbl><w:tblPr><w:tblStyle w:val="TableGrid"/><w:tblW w:w="5000" w:type="pct"/></w:tblPr><w:tblGrid>${b.table[0].map(() => `<w:gridCol w:w="${cw}"/>`).join('')}</w:tblGrid>` +
      b.table.map((r, i) => `<w:tr>${r.map(c => `<w:tc><w:tcPr><w:tcW w:w="${cw}" w:type="dxa"/>${i ? '' : '<w:shd w:val="clear" w:color="auto" w:fill="EEF2F7"/>'}</w:tcPr><w:p><w:pPr><w:spacing w:after="0"/></w:pPr>${run(c, { b: !i, sz: 18 })}</w:p></w:tc>`).join('')}</w:tr>`).join('') + '</w:tbl>' + para('', null); }
    else if (b.img) { const id = media.length + 1, ext = b.img.url.startsWith('data:image/png') ? 'png' : 'jpeg'; media.push({ id, ext, data: b.img.url.split(',')[1] }); const cx = Math.round(16.5 * 360000), cy = Math.round(cx * b.img.h / b.img.w);
      body += `<w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:drawing><wp:inline><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${id}" name="Figure ${id}"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${id}" name="img${id}.${ext}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rImg${id}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;
      if (b.cap) body += para(b.cap, 'Caption'); }
  }
  z.file('[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpeg" ContentType="image/jpeg"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>`);
  z.file('_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`);
  z.file('word/_rels/document.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rSty" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>${media.map(m => `<Relationship Id="rImg${m.id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/img${m.id}.${m.ext}"/>`).join('')}</Relationships>`);
  media.forEach(m => z.file(`word/media/img${m.id}.${m.ext}`, m.data, { base64: true }));
  const sty = (id, name, rpr, ppr, extra) => `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/>${extra || ''}<w:pPr>${ppr || ''}</w:pPr><w:rPr>${rpr}</w:rPr></w:style>`;
  z.file('word/styles.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/><w:sz w:val="21"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="264" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>${sty('Title', 'Title', '<w:b/><w:sz w:val="40"/>', '<w:spacing w:after="240"/>')}${sty('Heading1', 'heading 1', '<w:b/><w:sz w:val="30"/><w:color w:val="1F3864"/>', '<w:keepNext/><w:spacing w:before="360" w:after="120"/><w:outlineLvl w:val="0"/>', '<w:uiPriority w:val="9"/><w:qFormat/>')}${sty('Heading2', 'heading 2', '<w:b/><w:sz w:val="25"/><w:color w:val="2F5496"/>', '<w:keepNext/><w:spacing w:before="240" w:after="80"/><w:outlineLvl w:val="1"/>', '<w:uiPriority w:val="9"/><w:qFormat/>')}${sty('Caption', 'caption', '<w:i/><w:sz w:val="18"/><w:color w:val="444444"/>', '<w:spacing w:after="200"/>')}
<w:style w:type="table" w:styleId="TableGrid"><w:name w:val="Table Grid"/><w:tblPr><w:tblBorders><w:top w:val="single" w:sz="4" w:color="BBBBBB"/><w:left w:val="single" w:sz="4" w:color="BBBBBB"/><w:bottom w:val="single" w:sz="4" w:color="BBBBBB"/><w:right w:val="single" w:sz="4" w:color="BBBBBB"/><w:insideH w:val="single" w:sz="4" w:color="BBBBBB"/><w:insideV w:val="single" w:sz="4" w:color="BBBBBB"/></w:tblBorders><w:tblCellMar><w:left w:w="80" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style></w:styles>`);
  z.file('word/document.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr></w:body></w:document>`);
  return z.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
}
async function generateReport(preview) {
  const sl = cpSlices(); if (!sl.length) { if (preview) cpPrevShow('<p style="font:15px sans-serif;padding:30px">Tick at least one image to see the preview.</p>'); else toast('Tick at least one image'); return; } const k = CP.layer; setState('Building the report…', true);
  const S = []; for (const r of sl) { setState(`Preparing ${r.name}…`, true); const im = await ensureOpen(r); if (!im) { toast(r.name + ': image not available, skipped'); continue; }
    const rows = resultRows(im).filter(hasVal), d = {}, v = {}; rows.forEach(x => { const q = layerKey(x.name); d[q] = distOf(x.v); d[q].est = x.est; d[q].weak = x.weakPct >= 1 ? x.weakPct : 0; v[q] = x.v; });
    const ann = annotatedCanvas(im); S.push({ r, im, xv: r.xv, lab: r.slice.label || r.name.replace(/\.[^.]+$/, ''), d, v, xUm: im.res.kind === 'builtin' ? im.res.xUm : Array.from({ length: im.res.W }, (_, i) => i / im.res.PX), raw: rawThumb(im), band: cropBand(im, ann), fc: await falseCrop(im) }); }
  if (!S.length) { setState('Done'); return; }
  const layers = []; S.forEach(s => Object.keys(s.d).forEach(q => { if (!/total/i.test(q) && !layers.includes(q)) layers.push(q); }));
  const xl = CP.xName + (CP.xUnit ? ' (' + CP.xUnit + ')' : ''), P = S.filter(s => s.d[k] && !isNaN(s.xv)).sort((p, q) => p.xv - q.xv), fits = fitAll(P.map(s => s.xv), P.map(s => s.d[k].mean)), best = fits.slice().sort((a, b) => b.r2 - a.r2)[0], pw = fits.find(f => f.n != null);
  const now = new Date(), date = now.toLocaleDateString([], { day: 'numeric', month: 'long', year: 'numeric' }), f2_ = x => x.toFixed(2);
  const B = []; let fig = 0; const F = (img, cap) => { if (img) B.push({ img, cap: `Figure ${++fig} – ${cap}` }); };
  B.push({ p: `${date} · ${S.length} slices · generated by ${APP_NAME} (offline) from the processed images and the context entered.`, meta: true });
  B.push({ h1: '1. Summary' });
  B.push({ p: P.length >= 2 ? `${k} goes from ${f2_(P[0].d[k].mean)} µm (${P[0].lab}) to ${f2_(P[P.length - 1].d[k].mean)} µm (${P[P.length - 1].lab}) over ${P.length} slices.` + (P.length < S.length ? ` No ${k} value for: ${S.filter(q => !P.includes(q)).map(q => q.lab).join(', ')}.` : '') + (best ? ` Best of the three fits: ${best.name.toLowerCase()}, ${best.eq} (R² ${best.r2.toFixed(2)}).` : '') + (pw ? ` Power-law exponent n = ${pw.n.toFixed(2)} (n ≈ 0.5 diffusion-controlled, n < 0.5 decelerating, n ≈ 1 reaction-controlled).` : '') : 'Enter a value for at least two slices to describe the trend.' });
  B.push(CP.summary ? { p: CP.summary, you: true } : { p: 'Author summary: to be written.', you: true, empty: true });
  B.push({ h1: '2. Specimens and images' });
  B.push({ table: [['Slice', xl, 'Image', 'SHA-1', 'Scale (px/µm)', 'Rotation', 'Corrections', 'Context'], ...S.map(s => [s.lab, isNaN(s.xv) ? '' : String(s.xv), s.r.name, s.r.sha1.slice(0, 12), f2_(s.im.res.pxumOrig) + (s.im.pxTyped > 0 ? ' (typed)' : ''), s.im.rot.toFixed(2) + '°', String(s.im.corr.length), s.r.slice.notes || ''])] });
  F(await gridFig(S.map(s => ({ img: s.raw, lab: s.lab })), S.length > 4 ? 3 : 2), `The ${S.length} micrographs as received (reduced size).`);
  B.push({ h1: '3. Method (summary)' });
  B.push({ p: 'Optical cross-sections analysed in ' + APP_NAME + '. Each image is levelled (rotation, black corners cropped; the scale is kept from the original bar), the scale is read from the green scale bar unless typed, and every boundary is traced at each pixel column by dynamic programming. Thickness = vertical distance between consecutive boundaries over the full width; statistics: mean, standard deviation, median and percentiles of the per-column values. Values marked ≈ include a line drawn by hand on part of the width only.' });
  S.map(s => s.im.stackSnap).filter((v, i, a) => a.findIndex(x => x.name === v.name) === i).forEach(sn => B.push({ p: sn.builtin ? `${sn.name}: built-in sample-3 detector (flat-field grey and CIE b*, aged / as-made mode from the Cu3Sn contrast).` : `${sn.name}: ${sn.lines.map((l, i) => `${IMC.lineName(sn, i)} – ${IMC.CUES[l.cue][0].toLowerCase()}${l.anchor ? ' (start line)' : ''}`).join('; ')}. Allowed thickness: ${sn.layers.slice(1, -1).map(x => `${x.name} ${x.minUm}–${x.maxUm} µm`).join(', ')}.` }));
  B.push({ h1: '4. Results' }); B.push({ h2: `4.1 Statistics per ${CP.xName.toLowerCase() || 'slice'}` });
  const others = layers.filter(q => q !== k);
  B.push({ table: [['Slice', `${k} mean ± SD (µm)`, `${k} median`, `${k} P10 – P90`, `${k} max`, ...others.map(q => `${q} mean ± SD`)], ...S.map(s => { const d = s.d[k]; return [s.lab, d ? `${d.est ? '≈ ' : ''}${f2_(d.mean)} ± ${f2_(d.sd)}${d.weak ? ` (weak edge ${d.weak.toFixed(0)} %)` : ''}` : '', d ? f2_(d.p50) : '', d ? `${f2_(d.p10)} – ${f2_(d.p90)}` : '', d ? f2_(d.max) : '', ...others.map(q => s.d[q] ? `${s.d[q].est ? '≈ ' : ''}${f2_(s.d[q].mean)} ± ${f2_(s.d[q].sd)}${s.d[q].weak ? ` (weak ${s.d[q].weak.toFixed(0)} %)` : ''}` : '')]; })] });
  if (S.some(s => Object.values(s.d).some(d => d.weak))) B.push({ p: 'Weak edge: share of the width where the line has no clear edge in the picture; the thickness there is a guess.' });
  B.push({ table: [['Statistic', ...S.map(s => s.lab)], ...[['mean', 'mean'], ['SD', 'sd'], ['median', 'p50'], ['P10', 'p10'], ['P90', 'p90'], ['max', 'max']].map(([n, f]) => [`${k} ${n} (µm)`, ...S.map(s => s.d[k] ? f2_(s.d[k][f]) : '')])] });
  B.push({ h2: '4.2 Interfaces with detected boundaries' });
  for (const s of S) F(s.band, `${s.lab}${isNaN(s.xv) ? '' : ` (${CP.xName.toLowerCase()} ${s.xv}${CP.xUnit ? ' ' + CP.xUnit : ''})`}: levelled interface with the traced boundaries and annotations.${s.r.slice.notes ? ' ' + s.r.slice.notes : ''}`);
  for (const s of S) F(s.fc, `${s.lab}: same field in the false-colour check view.`);
  B.push({ h2: `4.3 ${k} versus ${CP.xName.toLowerCase()}` });
  F(figTrend(S, k, fits, xl), `Mean ${k} thickness (± 1 SD along the interface), median and P10–P90 band versus ${CP.xName.toLowerCase()}, with linear, √x and power-law fits.`);
  if (fits.length) B.push({ table: [['Fit', 'Equation', 'R²'], ...fits.map(f => [f.name, f.eq, f.r2.toFixed(3)])] }); else B.push({ p: 'Fits need at least three slices with a value.', meta: true });
  B.push({ h2: '4.4 Thickness distribution' });
  F(figBox(S, k, CP.xName || 'Slice'), `Distribution of ${k} thickness along the interface for each slice (box: P25–P75, line: median, whiskers: P5–P95, diamond: mean).`);
  others.forEach((q, i) => { B.push({ h2: `4.${5 + i} ${q}` }); F(figMean(S, q, xl, PAL[(i + 1) % PAL.length]), `Mean ${q} thickness (± 1 SD) versus ${CP.xName.toLowerCase()}.${S.some(z => z.d[q] && z.d[q].weak >= 50) ? ' Hollow point: weak edge on half of the width or more.' : ''}`); });
  B.push({ h2: `4.${5 + others.length} Thickness profiles` });
  F(figProfiles(S, layers), `${layers.join(', ')} thickness profiles along the interface, one value per pixel column.`);
  B.push({ h1: '5. Discussion' }); B.push(CP.discussion ? { p: CP.discussion, you: true } : { p: 'To be written by the author (growth kinetics, morphology, barrier layer, uncertainty, comparison with literature).', you: true, empty: true });
  B.push({ h1: '6. Conclusion' }); B.push(CP.conclusion ? { p: CP.conclusion, you: true } : { p: 'To be written by the author.', you: true, empty: true });
  B.push({ h1: 'Annex – Data files' }); B.push({ p: 'series.csv: compiled values per slice. compilation.json: the slices and their context. Each slice is identified by the SHA-1 of its image file: reopen the image in ' + APP_NAME + ' to see all its lines, corrections and annotations.' });
  if (preview) { const keep = []; for (let i = 0; i < B.length; i++) { const b = B[i]; if (b.you) continue; if (b.h1) { let j = i + 1, any = false; for (; j < B.length && !B[j].h1; j++) if (!B[j].you) any = true; if (!any) { i = j - 1; continue; } } keep.push(b); }
    setState('Done'); cpPrevShow(toHtml(CP.title, keep)); return; }
  setState('Writing the report…', true);
  const html = toHtml(CP.title, B), docx = await toDocx(CP.title, B), d = now, stamp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  let base = (CP.title.replace(/[^A-Za-z0-9_\- ]+/g, '').trim().replace(/ +/g, '_') || 'series') + '_' + stamp;
  const sl2 = S.map(s => Object.assign({}, s.r, { results: { pxum: s.im.res.pxumOrig, rows: resultRows(s.im).filter(hasVal).map(x => ({ layer: x.name.replace(/\s+/g, ' '), mean: x.st[0], sd: x.st[1], median: x.st[2], p10: x.st[3], p90: x.st[4], estimate: x.est, weakPct: x.weakPct != null ? +x.weakPct.toFixed(1) : undefined })) } }));
  const csv = cpCsv(sl2), cfg = JSON.stringify({ app: 'IMC layer studio', kind: 'compilation', settings: CP, slices: S.map(s => ({ sha1: s.r.sha1, name: s.r.name, slice: s.r.slice, condition: s.r.cond || '', test_condition: s.r.tc || null, sample: s.r.sample || '', sn: s.r.sn || '' })) }, null, 1);
  if (LIB.dir && await dirOk(true)) { try { const comp = await LIB.dir.getDirectoryHandle('compilations', { create: true }); let nb = base;
    for (let i = 2; i < 100; i++) { try { await comp.getDirectoryHandle(nb); nb = base + '_' + i; } catch (e) { break; } } base = nb; const dd = await comp.getDirectoryHandle(base, { create: true });
    await writeFile(dd, base + '.docx', docx); await writeFile(dd, base + '.html', html); await writeFile(dd, 'series.csv', csv); await writeFile(dd, 'compilation.json', cfg); setState('Done'); toast(`Report saved in ${LIB.dirName}/compilations/${base}`); return; } catch (e) { toast('Folder not written: ' + (e.message || e)); } }
  const z = new JSZip(); z.file(base + '.docx', docx); z.file(base + '.html', html); z.file('series.csv', csv); z.file('compilation.json', cfg); const blob = await z.generateAsync({ type: 'blob' }); setState('Done'); await saveFile(base + '_report.zip', blob);
}
$('cpList').addEventListener('change', e => { const f = e.target.dataset.f, row = e.target.closest('.cps'); if (!f || !row) return; cpSetSlice(row.dataset.s, { [f]: f === 'on' ? e.target.checked : e.target.value }); });
for (const k of ['title', 'xName', 'xUnit', 'summary', 'discussion', 'conclusion']) $('cp_' + k).addEventListener('input', e => { CP[k] = e.target.value; saveCP(); if (k === 'xName' || k === 'xUnit') cpChart(); });
$('cp_xName').addEventListener('change', () => renderCompile());
$('cp_layer').onchange = e => { CP.layer = e.target.value; saveCP(); cpChart(); };
$('cp_order').value = CP.order || 'list'; $('cp_order').onchange = e => { CP.order = e.target.value; saveCP(); cpChart(); };
// Reorder the open images (0.6.2): drag in the image list, or ↑ ↓ in Compile. Compile lists open images in this order.
function moveImg(from, to) { if (from === to || from < 0 || to < 0 || from >= st.imgs.length || to >= st.imgs.length) return; const curIm = st.imgs[st.cur], [im] = st.imgs.splice(from, 1); st.imgs.splice(to, 0, im); st.cur = st.imgs.indexOf(curIm); renderThumbs(); if (!$('tab-comp').closest('#compPage') && !$('tab-comp').classList.contains('on')) return; renderCompile(); }
$('cpList').addEventListener('click', e => { const b = e.target.closest('.mv'), row = e.target.closest('.cps'); if (!b || !row) return; const i = st.imgs.findIndex(im => im.sha1 === row.dataset.s); moveImg(i, i + +b.dataset.mv); });
{ let dragI = -1; const T = $('thumbs'), clr = () => T.querySelectorAll('.dropA,.dropB').forEach(t => t.classList.remove('dropA', 'dropB'));
  T.addEventListener('dragstart', e => { const b = e.target.closest('.thumb'); if (!b) return; dragI = +b.dataset.i; b.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', 'imc-thumb'); } catch (x) { } });
  T.addEventListener('dragend', () => { dragI = -1; clr(); T.querySelectorAll('.dragging').forEach(t => t.classList.remove('dragging')); });
  T.addEventListener('dragover', e => { if (dragI < 0) return; const b = e.target.closest('.thumb'); if (!b) return; e.preventDefault(); e.stopPropagation(); clr(); const r = b.getBoundingClientRect(); b.classList.add(e.clientY < r.top + r.height / 2 ? 'dropA' : 'dropB'); });
  T.addEventListener('drop', e => { if (dragI < 0) return; const b = e.target.closest('.thumb'); e.preventDefault(); e.stopPropagation(); clr(); if (!b) return; const r = b.getBoundingClientRect(); let to = +b.dataset.i + (e.clientY < r.top + r.height / 2 ? 0 : 1); if (to > dragI) to--; moveImg(dragI, to); dragI = -1; }); }
$('cpAllOpen').onclick = async () => { for (const im of st.imgs) if (im.sha1) await cpSetSlice(im.sha1, { on: true }); renderCompile(); };
$('cpGen').onclick = () => generateReport();
// Report preview (0.6.1). Writes nothing; same blocks as the Word file minus your own text.
const CPV = { stale: true, busy: false };
function cpPrevShow(html) { const f = $('cpPrevFrame'), y = f.contentWindow ? f.contentWindow.scrollY || 0 : 0;
  const css = '<style>html{background:#5b5e63}body{background:#fff;width:210mm;max-width:none;box-sizing:border-box;min-height:297mm;margin:18px auto!important;padding:20mm 18mm!important;box-shadow:0 2px 14px rgba(0,0,0,.45);background-image:repeating-linear-gradient(to bottom,transparent 0,transparent calc(297mm - 1px),#c9ccd1 calc(297mm - 1px),#c9ccd1 297mm)}img{max-width:100%}</style>';
  f.onload = () => { try { f.contentWindow.scrollTo(0, y); } catch (e) { } }; f.srcdoc = html.replace('</head>', css + '</head>'); CPV.stale = false; cpPrevUi(); }
function cpPrevUi() { $('cpPrevState').textContent = CPV.busy ? 'Updating…' : CPV.stale ? 'Out of date: click Update preview.' : 'Up to date.'; $('cpPrevState').classList.toggle('warn', CPV.stale && !CPV.busy); }
async function cpPrevUpdate() { if (CPV.busy) return; CPV.busy = true; cpPrevUi(); try { await generateReport(true); } finally { CPV.busy = false; cpPrevUi(); } }
function cpPrevStale() { if (!$('cpPrev').hidden) { CPV.stale = true; cpPrevUi(); } }
$('cpPrevBtn').onclick = () => { $('cpPrev').hidden = false; cpPrevUpdate(); }; $('cpPrevUpd').onclick = cpPrevUpdate; $('cpPrevClose').onclick = () => { $('cpPrev').hidden = true; };
$('tab-comp').addEventListener('input', cpPrevStale); $('tab-comp').addEventListener('change', cpPrevStale);
$('cpCsv').onclick = () => { const sl = cpSlices(); if (!sl.length) { toast('Tick at least one image'); return; } saveFile('series.csv', new Blob([cpCsv(sl)], { type: 'text/csv' })); };

// ------------------------------------------------------------------ U-Net detection (model trained outside the app with the training kit, run here on the CPU)
const KIT_CLASSES = ['Al2O3', 'Ni', 'Ni_side_IMC', 'Sn_rich_alloy', 'Cu6Sn5', 'Cu3Sn', 'Cu'];
const UN = { model: null, pool: [], method: LS.get('imc.method', 'auto') };
const normName = n => String(n).toLowerCase().replace(/[^a-z0-9]+/g, '');
async function unetPool() {
  if (UN.pool.length) return UN.pool; const n = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1));
  for (let i = 0; i < n; i++) { const w = new Worker(WORKER_URL), q = new Map(); let rid = 0; w.onmessage = e => { const p = q.get(e.data.id); if (p) { q.delete(e.data.id); e.data.ok ? p.res(e.data) : p.rej(new Error(e.data.error)); } };
    const pc = (msg, tr) => new Promise((res, rej) => { const id = ++rid; q.set(id, { res, rej }); w.postMessage(Object.assign({ id }, msg), tr || []); });
    await pc({ op: 'unetModel', buf: UN.model.bytes.slice(0) }); UN.pool.push({ w, call: pc, busy: false }); }
  return UN.pool;
}
function dropPool() { UN.pool.forEach(p => p.w.terminate()); UN.pool = []; }
async function unetLoadFile(file) {
  let bytes, classes = null, name = file.name;
  try {
    if (/\.zip$/i.test(file.name)) { const z = await JSZip.loadAsync(file); const on = Object.keys(z.files).find(n => /\.onnx$/i.test(n)); if (!on) throw new Error('no .onnx file in this zip'); bytes = new Uint8Array(await z.file(on).async('arraybuffer'));
      const y = Object.keys(z.files).find(n => /bioimageio\.ya?ml$|rdf\.ya?ml$/i.test(n)); if (y) { const t = await z.file(y).async('string'), m = t.match(/id:\s*probabilities[\s\S]*?channel_names:\s*\n((?:\s*-\s*.+\n)+)/); if (m) classes = m[1].split('\n').map(l => l.replace(/^\s*-\s*/, '').trim()).filter(Boolean); const nm = t.match(/^name:\s*(.+)$/m); if (nm) name = nm[1].trim(); } }
    else bytes = new Uint8Array(await file.arrayBuffer());
    const m = IMC.parseOnnx(bytes); let info = null; try { info = m.meta && m.meta.imc_unet ? JSON.parse(m.meta.imc_unet) : null; } catch (e) { }
    if (info && Array.isArray(info.classes) && info.classes.length) classes = info.classes.map(String); if (info && info.name) name = String(info.name);
    if (!classes) classes = m.nOut === 7 ? KIT_CLASSES.slice() : Array.from({ length: m.nOut }, (_, i) => 'class ' + i);
    if (classes.length !== m.nOut) classes = classes.slice(0, m.nOut);
    UN.model = { name, file: file.name, bytes, classes, nOut: m.nOut, info, loadedAt: new Date().toISOString(), size: bytes.length }; dropPool();
    await metaPut('unetModel', UN.model); toast('U-Net model loaded: ' + name); unetUi(); return true;
  } catch (e) { toast('Cannot use this model: ' + (e.message || e)); return false; }
}
function unetCheck(s) { // null if the model fits the stack, else the reason
  if (!UN.model) return 'No U-Net model loaded.'; const c = UN.model.classes.map(normName);
  if (s.builtin) return UN.model.nOut === 7 && KIT_CLASSES.every((k, i) => c[i] === normName(k)) ? null : `The model has ${UN.model.nOut} classes (${UN.model.classes.join(', ')}); the sample-3 stack needs the 7 classes ${KIT_CLASSES.join(', ')}.`;
  if (UN.model.nOut !== s.layers.length) return `The model has ${UN.model.nOut} classes (${UN.model.classes.join(', ')}) but the stack '${s.name}' has ${s.layers.length} layers.`;
  const bad = s.layers.filter((l, i) => normName(l.name) !== c[i]); return bad.length ? `warn:Layer names differ from the model classes (${UN.model.classes.join(', ')}); the layers are matched by order.` : null;
}
function unetOk(s) { if (!UN.model) return false; const c = unetCheckAll(s); return !c || c.startsWith('warn:'); }
function unetCheckAll(s) { const r = unetCheck(s), i = UN.model && UN.model.info; if (r && !r.startsWith('warn:')) return r; const w = [];
  if (r) w.push(r.slice(5)); if (i && i.status === 'trial') w.push('Trial model: check every line before you trust it.'); return w.length ? 'warn:' + w.join(' ') : null; }
function unetUi() {
  if (UN.method === 'unet' && LIB.dir) unetFolderUi();
  const m = UN.model, s = stack(), chk = m ? unetCheckAll(s) : null, inf = (m && m.info) || {};
  $('detMethod').value = UN.method; $('unetBox').style.display = UN.method === 'unet' ? '' : 'none';
  $('unetInfo').innerHTML = m ? `<b>${esc(m.name)}</b>${inf.status ? ` <span class="tag">${esc(String(inf.status))}</span>` : ''} · ${(m.size / 1e6).toFixed(1)} MB${inf.network ? ' · ' + esc(String(inf.network)) : ''}${inf.n_train ? ` · trained on ${inf.n_train} images` : ''}${'test_error_um' in inf ? ` · test error ${inf.test_error_um != null ? (+inf.test_error_um).toFixed(2) + ' µm' : 'not measured'} (detector ${inf.detector_error_um != null ? (+inf.detector_error_um).toFixed(2) + ' µm' : 'not measured'})` : ''} · ${m.nOut} classes: ${esc(m.classes.join(', '))}<br>${chk && !chk.startsWith('warn:') ? `<span class="est">${esc(chk)}</span>` : chk ? `<span class="est">${esc(chk.slice(5))}</span>` : 'Matches the current stack.'}` : 'No model yet: load the .onnx file (or the DeepImageJ .zip) exported by the training kit.';
  $('unetRun').disabled = !m || (chk && !chk.startsWith('warn:')) || !cur(); const im = cur(); $('unetState').textContent = im && im.unetCorr ? `U-Net lines in use on this image (${esc(im.unetModel || 'model')}${im.unetSec ? `, ${im.unetSec} s` : ''}). Your corrections are applied on top.` : '';
}
async function runUnet(im) {
  if (!UN.model) { toast('Load a U-Net model first'); return; } const s = stack(), chk = unetCheckAll(s); if (chk && !chk.startsWith('warn:')) { toast(chk); return; }
  for (let t = 0; t < 300 && (im.busy || !im.res); t++) await sleep(200); if (!im.res) { toast('Detection must run first (scale needed)'); return; }
  const inf = UN.model.info || {}, U = +inf.px_per_um > 0 ? +inf.px_per_um : 10, t0 = performance.now(), px = im.res.pxumOrig, sc = U / px, W = Math.max(16, Math.round(im.work.width * sc)), H = Math.max(16, Math.round(im.work.height * sc));
  setState('U-Net: preparing…', true);
  const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(im.work, 0, 0, W, H);
  const d = x.getImageData(0, 0, W, H).data, img = new Float32Array(W * H * 3);
  for (let ch = 0; ch < 3; ch++) { const hist = new Float64Array(256); for (let i = 0; i < W * H; i++) hist[d[4 * i + ch]]++; const q = p => { const tgt = p * (W * H - 1); let cum = 0; for (let v = 0; v < 256; v++) { if (cum + hist[v] > tgt) return v; cum += hist[v]; } return 255; };
    const lo = q(0.01), hi = q(0.998), k = 1 / Math.max(hi - lo, 1e-6); for (let i = 0; i < W * H; i++) img[3 * i + ch] = (d[4 * i + ch] - lo) * k; }
  const tile = 512, ov = 64, step = tile - 2 * ov, nc = UN.model.nOut, P = new Float32Array(nc * H * W), wsum = new Float32Array(H * W), jobs = [];
  for (let y0 = 0; y0 < Math.max(1, H - 2 * ov); y0 += step) for (let x0 = 0; x0 < Math.max(1, W - 2 * ov); x0 += step) { const y1 = Math.min(H, y0 + tile), x1 = Math.min(W, x0 + tile); jobs.push([Math.max(0, y1 - tile), Math.max(0, x1 - tile), y1, x1]); }
  const pool = await unetPool(); let doneN = 0;
  await new Promise((resolve, reject) => { let next = 0, active = 0;
    const launch = () => { while (active < pool.length && next < jobs.length) { const [ya, xa, y1, x1] = jobs[next++], th = y1 - ya, tw = x1 - xa, sub = new Float32Array(th * tw * 3);
        for (let y = 0; y < th; y++) sub.set(img.subarray(((ya + y) * W + xa) * 3, ((ya + y) * W + x1) * 3), y * tw * 3);
        const wk = pool.find(p => !p.busy); wk.busy = true; active++;
        wk.call({ op: 'unetTile', buf: sub.buffer, w: tw, h: th }, [sub.buffer]).then(r => { const p = new Float32Array(r.buf);
          for (let y = 0; y < th; y++) { const wy = Math.min(y + 1, th - y, ov); for (let xx = 0; xx < tw; xx++) { const wt = wy * Math.min(xx + 1, tw - xx, ov), gi = (ya + y) * W + xa + xx; wsum[gi] += wt; for (let k = 0; k < nc; k++) P[k * H * W + gi] += p[(k * th + y) * tw + xx] * wt; } }
          wk.busy = false; active--; doneN++; setState(`U-Net: ${Math.round(doneN / jobs.length * 100)} %`, true); if (doneN === jobs.length) resolve(); else launch(); }, e => { wk.busy = false; reject(e); }); } };
    launch(); }).catch(e => { toast('U-Net failed: ' + e.message); });
  if (doneN !== jobs.length) { setState('U-Net failed', false, true); return; }
  try {
  for (let k = 0; k < nc; k++) for (let i = 0; i < H * W; i++) P[k * H * W + i] /= Math.max(wsum[i], 1e-6);
  setState('U-Net: tracing lines…', true);
  let maxUm = s.builtin ? [0, 12, 12, 45, 12, 12] : s.layers.map(l => Math.max(2, (l.maxUm || 10) * 1.5));
  if (Array.isArray(inf.search_um) && inf.search_um.length >= nc - 1) maxUm = inf.search_um.map((v, k) => v == null || !(+v > 0) ? (k ? maxUm[k] : 0) : +v);
  const UL = await call({ op: 'unetLines', buf: P.buffer, nc, h: H, w: W, u: U, maxUm }, [P.buffer]), L = UL.lines; const uc = [], stepX = Math.max(1, Math.round(sc * 2));
  L.forEach((ln, k) => { let b = k; if (s.builtin) { if (k === 4 && !im.res.aged) return; b = k === 4 ? 5 : k === 5 ? 4 : k; }
    const xs = [], ys = []; for (let xq = 0; xq < W; xq += 1) { xs.push((xq + 0.5) / sc); ys.push(ln[xq] / sc); } uc.push({ boundary: b, xs, ys, guided: false, unet: true }); });
  for (const c of UL.contours || []) { let b = c.k; if (s.builtin) { if (c.k === 4 && !im.res.aged) continue; b = c.k === 4 ? 5 : c.k === 5 ? 4 : c.k; } uc.push({ boundary: b, xs: c.pts.map(p => +(p[0] / sc).toFixed(2)), ys: c.pts.map(p => +(p[1] / sc).toFixed(2)), guided: false, unet: true, contour: true }); }
  im.unetCorr = uc; im.unetModel = UN.model.name; im.unetSec = Math.round((performance.now() - t0) / 1000); setState(`U-Net done in ${im.unetSec} s`); analyse(im); unetUi();
  } catch (e) { setState('U-Net failed: ' + e.message, false, true); }
}
// ---- training folder in the main folder (agreed layout: training/images, labels, previews, boundaries, meta)
function dirAdapter(dir) { return { file: (path, data) => writeFile(dir, path, data) }; }
async function trainDir(ask) { if (!LIB.dir || !(await dirOk(!!ask))) return null; try { return await LIB.dir.getDirectoryHandle('training', { create: true }); } catch (e) { return null; } }
async function trainingSync(im) { // called after each save: validated → (re)write; unticked → meta says reviewed false
  if (!im || !im.res || im.err || !LIB.dir) return; if (!im.reviewed && !im.wasReviewed) return; const t = await trainDir(false); if (!t) return;
  try {
    if (im.reviewed) { await trainingAdd(dirAdapter(t), im); im.wasReviewed = true; im.trainWritten = new Date().toISOString(); }
    else { const id = trainId(im); try { const md = await t.getDirectoryHandle('meta'), fh = await md.getFileHandle(id + '.json'), j = JSON.parse(await (await fh.getFile()).text()); j.reviewed = false; j.validated_at = null; j.unvalidated_at = new Date().toISOString(); await writeFile(t, 'meta/' + id + '.json', JSON.stringify(j, null, 2)); } catch (e) { } im.wasReviewed = false; im.trainWritten = null; }
  } catch (e) { toast('Could not write training/: ' + e.message); }
  if (im === cur()) trainStateUi();
}
function trainStateUi() { const im = cur(), e = $('trainState'); if ($('valStack')) $('valStack').textContent = im ? short(stack().name) : '–'; if (!e) return; if (!im) { e.textContent = ''; return; }
  e.innerHTML = im.toCheck ? `<span class="est">From ${esc(im.contributor || 'a contributor')}: check every line, then tick Validated.</span>` : !im.reviewed ? 'Not validated: not used for training.' : LIB.dir ? (im.trainWritten ? `Written to ${esc(LIB.dirName || 'main folder')}/training/ as ${esc(trainId(im))}.` : `Will be written to ${esc(LIB.dirName || 'main folder')}/training/.`) : 'Validated. Choose a main folder in Library to write it to training/ automatically, or use the zip.'; }
async function writeValidatedFolder(items) { const t = await trainDir(true); if (!t) return false; let idx = TRAIN_HEAD, n = 0;
  for (const r of items) { setState(`training/: ${r.name}…`, true); const im = await ensureOpen(r); if (!im) continue; im.reviewed = true; idx += await trainingAdd(dirAdapter(t), im); im.wasReviewed = true; im.trainWritten = new Date().toISOString(); n++; }
  await writeFile(t, 'index.csv', idx); setState('Done'); toast(`${n} validated image${n > 1 ? 's' : ''} written to ${LIB.dirName}/training/`); return true; }
// ---- models/ folder in the main folder
async function folderModels() { if (!LIB.dir || !(await dirOk(false))) return []; try { const d = await LIB.dir.getDirectoryHandle('models'), out = []; for await (const [n, h] of d.entries()) if (h.kind === 'file' && /\.(onnx|zip)$/i.test(n)) out.push({ n, h }); return out.sort((a, b) => a.n.localeCompare(b.n)); } catch (e) { return []; } }
async function unetFolderUi() { const L = await folderModels(), row = $('unetFolderRow'); UN.folderModels = L; row.style.display = L.length ? '' : 'none';
  $('unetModels').innerHTML = L.map((m, i) => `<option value="${i}" ${UN.model && UN.model.file === m.n ? 'selected' : ''}>${esc('models/' + m.n)}</option>`).join(''); }
// ---- contributor zip → library, "to check", never validated
async function importContrib(file) {
  let z; try { z = await JSZip.loadAsync(file); } catch (e) { toast('Not a zip file'); return; }
  const metas = Object.keys(z.files).filter(n => /(^|\/)meta\/[^/]+\.json$/i.test(n)); if (!metas.length) { toast('No meta/*.json in this zip: is it a "Training data" zip?'); return; }
  let added = 0, known = 0; const who = file.name.replace(/\.zip$/i, '');
  for (const mp of metas) {
    const root = mp.replace(/meta\/[^/]+$/i, ''); let meta; try { meta = JSON.parse(await z.file(mp).async('string')); } catch (e) { continue; }
    const id = meta.id || mp.split('/').pop().replace(/\.json$/i, ''), ip = z.file(root + 'images/' + id + '.png'); if (!ip) continue;
    setState(`Importing ${id}…`, true); const buf = await ip.async('arraybuffer'), sha1 = await sha1Of(buf), name = id + '.png';
    if (await wkGet(sha1)) { known++; continue; }
    const blob = new Blob([buf], { type: 'image/png' }), bmp = await createImageBitmap(blob), w = bmp.width, h = bmp.height;
    const t = document.createElement('canvas'), k = 160 / Math.max(w, h); t.width = Math.round(w * k); t.height = Math.round(h * k); t.getContext('2d').drawImage(bmp, 0, 0, t.width, t.height);
    let stackId = null, stackText = null; const bi = st.stacks.find(x => x.builtin && x.name === meta.stack);
    if (bi || meta.aged_mode !== undefined) stackId = (bi || st.stacks.find(x => x.id === 'builtin-sample3')).id;
    else { const same = st.stacks.find(x => x.name === meta.stack); const sf = z.file(root + 'meta/' + id + '.imcstack'); if (same) stackId = same.id; else if (sf) { stackText = await sf.async('string'); stackId = 'c' + sha1.slice(0, 10); } }
    const builtin = !!(stackId && st.stacks.find(x => x.id === stackId && x.builtin)), corr = [], bf = z.file(root + 'boundaries/' + id + '.csv'), kf = z.file(root + 'contours/' + id + '.json');
    let contours = []; if (kf) try { contours = JSON.parse(await kf.async('string')).boundaries || []; } catch (e) { }
    if (bf) { const rows = (await bf.async('string')).trim().split(/\r?\n/), nl = rows[0].split(',').length - 1, step = Math.max(1, Math.round(rows.length / 600)), ord = [0, 1, 2, 3, 5, 4];
      for (let j = 0; j < nl; j++) { const xs = [], ys = []; for (let i = 1; i < rows.length; i += step) { const c = rows[i].split(','); const x = +c[0], y = +c[j + 1]; if (isFinite(x) && isFinite(y)) { xs.push(x); ys.push(y); } }
        const C = contours[j] && contours[j].contour ? contours[j].final : null; // a line that turns back is only complete in contours/ (format 3)
        if (C && C.length > 1) corr.push({ boundary: builtin ? (ord[j] ?? j) : j, xs: C.map(q => q[0]), ys: C.map(q => q[1]), guided: false, contour: true, imported: true });
        else if (xs.length > 1) corr.push({ boundary: builtin ? (ord[j] ?? j) : j, xs, ys, guided: false, imported: true }); } }
    const rec = { sha1, app: 'IMC layer studio', version: 2, appVersion: APP_VERSION, name, w, h, savedAt: new Date().toISOString(), rot: 0, barUm: 7.5, pxTyped: +meta.px_per_um > 0 ? +meta.px_per_um : 0, stackId, stackName: meta.stack || '', stackText,
      params: null, corr, ann: [], measures: [], cond: meta.condition || '', tc: meta.test_condition || null, sample: meta.sample_name != null ? meta.sample_name : meta.sample || '', sn: meta.sn || '', reviewed: false, validatedAt: null, toCheck: true, contributor: who, slice: null, unetCorr: null, unetModel: null, results: null, thumb: t.toDataURL('image/jpeg', 0.7) };
    await imgPut(sha1, name, 'image/png', new File([blob], name, { type: 'image/png' })); await wkPut(rec); added++;
    if (LIB.dir && await dirOk(true)) { try { await recToFolder(rec); } catch (e) { await folderPendAdd(rec.sha1); } }
  }
  setState('Done'); toast(`${added} image${added === 1 ? '' : 's'} added as "to check"` + (known ? `, ${known} already in the library` : '') + (added && !LIB.dir ? ' (kept in this browser only: choose a main folder in Library to keep them)' : '')); renderLibrary();
}
async function exportValidated() {
  const items = (await libItems()).filter(r => r.reviewed); if (!items.length) { toast('No validated image yet: tick "Validated" in 4 Results'); return; }
  if (LIB.dir && await writeValidatedFolder(items)) return;
  setState('Training data…', true); const z = new JSZip(); let idx = TRAIN_HEAD, n = 0;
  for (const r of items) { setState(`Training data: ${r.name}…`, true); const im = await ensureOpen(r); if (!im) continue; im.reviewed = true; idx += await trainingAdd(z, im); n++; }
  z.file('index.csv', idx); const blob = await z.generateAsync({ type: 'blob' }); setState('Done');
  const d = new Date(), stamp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  if (LIB.dir && await dirOk(true)) { try { const t = await LIB.dir.getDirectoryHandle('training', { create: true }); await writeFile(t, `validated_${stamp}.zip`, blob); toast(`${n} validated images saved in ${LIB.dirName}/training/validated_${stamp}.zip`); return; } catch (e) { } }
  await saveFile(`IMC_training_validated_${stamp}.zip`, blob); toast(`${n} validated images exported`);
}
$('detMethod').onchange = e => { UN.method = e.target.value; LS.set('imc.method', UN.method); unetUi(); const im = cur(); if (!im) return; if (UN.method === 'unet') { if (!im.unetCorr && UN.model) runUnet(im); } else if (im.unetCorr) { im.unetCorr = null; analyse(im); } };
$('unetLoad').onclick = () => $('unetIn').click(); $('unetIn').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (f && await unetLoadFile(f) && UN.method === 'unet' && cur() && unetOk(stack())) runUnet(cur()); };
$('unetRun').onclick = () => { const im = cur(); if (im) runUnet(im); };
$('libTrain').onclick = exportValidated;
$('libContrib').onclick = () => $('contribIn').click(); $('contribIn').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) importContrib(f); };
$('unetUse').onclick = async () => { const m = (UN.folderModels || [])[+$('unetModels').value]; if (!m) return; const f = await m.h.getFile(); if (await unetLoadFile(f) && UN.method === 'unet' && cur() && unetOk(stack())) { const im = cur(); im.unetCorr = null; runUnet(im); } };
metaGet('unetModel').then(m => { if (m && m.bytes) UN.model = m; unetUi(); });

// ------------------------------------------------------------------ test condition
const TC_KEYS = { T0: ['note'], aged: ['temp', 'dur', 'durUnit', 'note'], cycling: ['tmin', 'tmax', 'cycles', 'dwell', 'ramp', 'note'], reflow: ['n', 'peak', 'note'], other: ['text', 'note'] };
function tcSummary(tc) { if (!tc || !tc.type) return ''; const b = tcBase(tc); return tc.note ? (b ? b + ' — ' : '') + tc.note : b; }
function tcBase(tc) { const v = k => tc[k] !== '' && tc[k] != null;
  if (tc.type === 'T0') return 'T0';
  if (tc.type === 'aged') return 'aged' + (v('dur') ? ` ${tc.dur} ${tc.durUnit === 'd' ? 'd' : 'h'}` : '') + (v('temp') ? ` at ${tc.temp} °C` : '');
  if (tc.type === 'cycling') return 'thermal cycling' + (v('tmin') || v('tmax') ? ` ${v('tmin') ? tc.tmin : '?'}/${v('tmax') ? tc.tmax : '?'} °C` : '') + (v('cycles') ? `, ${tc.cycles} cycles` : '') + (v('dwell') ? `, dwell ${tc.dwell} min` : '') + (v('ramp') ? `, ${tc.ramp} K/min` : '');
  if (tc.type === 'reflow') return (v('n') ? `${tc.n} reflow${+tc.n === 1 ? '' : 's'}` : 'reflow') + (v('peak') ? `, peak ${tc.peak} °C` : '');
  return tc.text || 'other'; }
function tcLevel(tc) { // the level that usually varies in a series: [value, axis name, unit, short label]
  if (!tc || !tc.type) return null; const n = k => tc[k] === '' || tc[k] == null ? NaN : +tc[k];
  if (tc.type === 'T0') return [0, null, null, 'T0'];
  if (tc.type === 'aged') { const d = n('dur'); return isNaN(d) ? null : [d, 'Ageing time' + (isNaN(n('temp')) ? '' : ` at ${tc.temp} °C`), tc.durUnit === 'd' ? 'days' : 'h', `${d} ${tc.durUnit === 'd' ? 'd' : 'h'}`]; }
  if (tc.type === 'cycling') { const c = n('cycles'); return isNaN(c) ? null : [c, 'Number of thermal cycles', 'cycles', `${c} cyc`]; }
  if (tc.type === 'reflow') { const r = n('n'); return isNaN(r) ? null : [r, 'Number of reflows', '', 'R' + r]; }
  return null; }
function tcUi() { const im = cur(), tc = (im && im.tc) || { type: '' }; $('tcType').value = tc.type || ''; $('tcType').disabled = !im;
  document.querySelectorAll('.tcf [data-tc]').forEach(l => { l.style.display = l.dataset.tc === tc.type || (l.dataset.tc === 'all' && tc.type) ? '' : 'none'; const i = l.querySelector('[data-k]'); });
  document.querySelectorAll('.tcf [data-k]').forEach(i => { const k = i.dataset.k; i.value = tc[k] ?? (k === 'durUnit' ? 'h' : ''); i.disabled = !im; });
  const r = im && im.res, warn = r && r.kind === 'builtin' && tc.type && (tc.type === 'T0' ? r.aged : (tc.type === 'aged' || tc.type === 'cycling') ? !r.aged : false);
  $('tcInfo').innerHTML = warn ? `<span class="est">The detector found this image ${r.aged ? 'aged (Cu3Sn + Cu6Sn5)' : 'as made (one Cu-Sn layer)'}. If that is wrong, set "Sample" below; this field does not change the detection.</span>` : 'Saved with the image; used in Library, training data and Compile. It never changes the measurements.'; }
function tcChanged() { const im = cur(); if (!im) return; const type = $('tcType').value, tc = { type };
  for (const k of TC_KEYS[type] || []) { const i = document.querySelector(`.tcf [data-k="${k}"]`); tc[k] = i.type === 'number' ? (i.value === '' ? '' : +i.value) : i.value; }
  if (type === 'aged' && !tc.durUnit) tc.durUnit = 'h'; const old = tcSummary(im.tc); im.tc = type ? tc : null;
  if (!im.cond || im.cond === old) { im.cond = tcSummary(im.tc); $('cond').value = im.cond; } tcUi(); wkSave(im); }
$('tcType').onchange = tcChanged; document.querySelectorAll('.tcf [data-k]').forEach(i => i.addEventListener('change', tcChanged));

// ------------------------------------------------------------------ start
{ const v = APP_VERSION, d = APP_DATE, dd = d ? new Date(d + 'T12:00:00') : null;
  $('appVer').textContent = (v ? 'v' + v.replace(/-test(\d+)$/, ' test $1') : '') + (dd && !isNaN(dd) ? ' · ' + dd.toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' }) : ''); }
for (const [id, k] of [['vB', 'B'], ['vC', 'C'], ['vS', 'S']]) { $(id).value = st.view[k]; $(id).nextElementSibling.textContent = st.view[k]; }
$('lineW').value = st.view.lineW; $('lineWOut').textContent = st.view.lineW; $('nums').checked = st.view.nums; $('weakShow').checked = !!st.view.weak;
for (let i = 0; i < 4; i++) { $('fc' + i).value = st.view.fc[i]; $('fc' + i).nextElementSibling.textContent = st.view.fc[i]; }
loadStacks(); renderStackSel(); renderAdv(); updateAll(); connectStore(); connectDownloads();
// ------------------------------------------------------------------ close an image (0.6.0): asks Save and close / Close without saving / Cancel
// "Without saving" puts back the saved work the image had when it was opened (the app saves as you go); an image opened for the first time then leaves no saved work.
async function folderExists(im) { if (!LIB.dir || !(await dirOk(false))) return null; try { return !!(await findEntry(im.sha1)); } catch (e) { return null; } }
function closeSig(im) { const r = wkRecord(im); for (const k of ['savedAt', 'results', 'appVersion', 'unetCorr', 'unetModel', 'thumb', 'validatedAt']) delete r[k]; return JSON.stringify(r); }
function closeInfo(im) { const pend = (st.pend || []).length + (st.draft && st.draft.pts && st.draft.pts.length > 1 && st.draft.kind !== 'measure' ? 1 : 0); return { pend, changed: closeSig(im) !== im.openSig }; }
async function closeImage() { const im = cur(); if (!im) return; if (typeof annCommit === 'function') annCommit();
  const { pend, changed } = closeInfo(im); if (!changed && !pend) return doClose(im, 'save');
  const p = []; if (changed) p.push(im.openRec ? `This image has changes since you opened it (its work is saved as you go).` : 'This image was opened for the first time here and has work on it.');
  if (pend) p.push(`${pend} stroke${pend > 1 ? 's are' : ' is'} drawn but not applied: closing drops ${pend > 1 ? 'them' : 'it'} in both cases. Press Cancel, then Snap or Use as drawn, to keep ${pend > 1 ? 'them' : 'it'}.`);
  p.push(im.openRec ? `<b>Save and close</b> keeps everything; the image stays in the Library. <b>Close without saving</b> puts back the work saved before you opened it (${esc(fmtDate(im.openRec.savedAt))}); nothing older is deleted.` : `<b>Save and close</b> keeps it in the Library. <b>Close without saving</b> leaves no saved work for this image.`);
  $('clText').innerHTML = p.join('<br><br>'); $('clSave').disabled = false; $('closeModal').classList.add('on'); $('clSave').focus(); }
async function doClose(im, mode) { $('closeModal').classList.remove('on'); setState('Closing ' + im.name + '…', true);
  clearTimeout(WK.timers.get(im.sha1)); WK.timers.delete(im.sha1); while (im.busy) await new Promise(r => setTimeout(r, 100));
  try {
    if (mode === 'save') { if (im.res && !im.err) { const rec = wkRecord(im); rec.thumb = im.thumb; im.saved = rec; await wkPut(rec); await folderSave(im, rec, false); await trainingSync(im); } }
    else if (im.openRec) { const wasRev = !!(im.wasReviewed || im.reviewed); await wkApply(im, JSON.parse(JSON.stringify(im.openRec))); im.wasReviewed = wasRev || im.reviewed; im.wantUnet = false;
      await analyse(im); clearTimeout(WK.timers.get(im.sha1)); const rec = JSON.parse(JSON.stringify(im.openRec)); im.saved = rec; await wkPut(rec); await folderSave(im, rec, false); await trainingSync(im); }
    else { if (im.reviewed || im.wasReviewed) { im.reviewed = false; im.wasReviewed = true; await trainingSync(im); }
      await wkDel(im.sha1); if (!im.hadImg) await idbReq('img', 'readwrite', s2 => s2.delete(im.sha1));
      if (im.hadFolder === false && LIB.dir && await dirOk(false)) { try { const e = await findEntry(im.sha1); if (e) await e[2].removeEntry(e[0], { recursive: true }); } catch (e) { } } }
  } catch (e) { toast('Close: ' + (e.message || e)); }
  clearTimeout(WK.timers.get(im.sha1)); const i = st.imgs.indexOf(im); if (i >= 0) st.imgs.splice(i, 1); try { await call({ op: 'drop', key: im.key }); } catch (e) { }
  st.pend = []; st.draft = null; select(st.imgs.length ? Math.min(i, st.imgs.length - 1) : -1); updateSeries(); setState('Closed ' + im.name, false);
  toast(mode === 'save' ? `${im.name} closed, its work is in the Library` : im.openRec ? `${im.name} closed, work put back as it was when opened` : `${im.name} closed, nothing saved`);
  if ($('tab-lib').classList.contains('on')) renderLibrary(); }
$('closeImg').onclick = closeImage; $('clCancel').onclick = () => $('closeModal').classList.remove('on');
$('clSave').onclick = () => { const im = cur(); if (im) doClose(im, 'save'); }; $('clDiscard').onclick = () => { const im = cur(); if (im) doClose(im, 'discard'); };
$('closeModal').addEventListener('keydown', e => { if (e.key === 'Escape') $('closeModal').classList.remove('on'); });

// Check for updates (0.6.1, on click only): asks the public GitHub repo for its releases; nothing about the user's work is sent.
const vNum = v => String(v || '').replace(/^v/, '').replace(/-test\d+$/, '').split('.').map(n => parseInt(n, 10) || 0), vCmp = (a, b) => { const x = vNum(a), y = vNum(b); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0); return 0; };
$('updBtn').onclick = async () => { const b = $('updBtn'); b.disabled = true; b.textContent = 'Checking…';
  try { let r; try { r = await fetch('https://api.github.com/repositories/1507761559/releases?per_page=50', { headers: { Accept: 'application/vnd.github+json' } }); if (!r.ok) throw 0; } catch (e) { r = await fetch('https://api.github.com/repos/El8art0/microstrata/releases?per_page=50', { headers: { Accept: 'application/vnd.github+json' } }); } if (!r.ok) throw new Error('GitHub answered ' + r.status); // repository id first (survives a rename), name as fallback
    const L = (await r.json()).filter(x => !x.draft && !x.prerelease), apps = L.filter(x => /^v?\d+\.\d+\.\d+$/.test(x.tag_name)).sort((p, q) => vCmp(q.tag_name, p.tag_name)), models = L.filter(x => /^model-/.test(x.tag_name)).sort((p, q) => (q.published_at || '').localeCompare(p.published_at || ''));
    const a = apps[0], m = models[0], cmp = a ? vCmp(a.tag_name, APP_VERSION) : 0, isTest = /-test\d+$/.test(APP_VERSION);
    const appLine = !a ? 'No app release found.' : cmp > 0 ? `<b>New app version ${esc(a.tag_name)}</b> (${esc(fmtDate(a.published_at))}): <a href="${esc(a.html_url)}" target="_blank" rel="noopener">download</a>.` : cmp === 0 && isTest ? `You use a test build of ${esc(a.tag_name)}, which is now published: <a href="${esc(a.html_url)}" target="_blank" rel="noopener">download the release</a>.` : `The app is up to date (latest release ${esc(a.tag_name)}).`;
    const modLine = m ? `Latest published model: <a href="${esc(m.html_url)}" target="_blank" rel="noopener">${esc(m.name || m.tag_name)}</a> (${esc(fmtDate(m.published_at))})${UN && UN.model && UN.model.name ? `; in use here: ${esc(UN.model.name)}` : ''}.` : 'No published model yet.';
    $('updText').innerHTML = appLine + '<br><br>' + modLine; $('updModal').classList.add('on');
  } catch (e) { toast('Could not reach GitHub: ' + (e.message || e)); }
  b.disabled = false; b.textContent = 'Check for updates'; };
$('updClose').onclick = () => $('updModal').classList.remove('on'); $('modelsLink').onclick = e => { e.preventDefault(); $('updBtn').click(); };
// ------------------------------------------------------------------ full-page Library (0.6.1)
const LP = Object.assign({ sort: 'saved', dir: -1, cols: null, group: '' }, LS.get('imc.lp', {})); LP.sel = new Set(); let lpRows = [];
const lpKey = n => String(n || '').replace(/^\S*\d\S*\s+/, '').trim(); // "5+6  Cu-Sn IMC total" -> "Cu-Sn IMC total"
const lpCond = r => r.tc && r.tc.type ? tcSummary(r.tc) : (r.cond || ''), lpType = r => r.tc && r.tc.type ? r.tc.type : '-';
const lpVal = (r, L) => { const x = (r.results && r.results.rows || []).find(q => lpKey(q.layer) === L); return x ? +x.mean : NaN; };
function lpSaveCfg() { LS.set('imc.lp', { sort: LP.sort, dir: LP.dir, cols: LP.cols, group: LP.group }); }
// Compile has its own full screen (0.6.1): the same #tab-comp node moves into #compPage and back, ids unchanged.
function setMode(m) { const lib = m === 'lib', comp = m === 'comp', tc = $('tab-comp'); $('app').classList.toggle('libmode', lib); $('app').classList.toggle('compmode', comp); $('libPage').hidden = !lib; $('compPage').hidden = !comp; $('modeSeg').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.m === m));
  if (comp) { if (tc.parentNode !== $('compPage')) $('compPage').appendChild(tc); tc.classList.add('on'); renderCompile(); }
  else if (tc.parentNode === $('compPage')) { document.querySelector('aside.side').appendChild(tc); tc.classList.toggle('on', !!document.querySelector('#tabs button.on[data-tab=comp]')); }
  if (lib) lpLoad(); else if (!comp) { dispatchEvent(new Event('resize')); draw(); } }
$('modeSeg').onclick = e => { const b = e.target.closest('button'); if (b) setMode(b.dataset.m); }; $('libFull').onclick = () => setMode('lib');
async function lpLoad() { $('lpInfo').textContent = 'Reading…'; libCache = await libItems(); $('libN').textContent = libCache.length ? `(${libCache.length})` : '';
  const stacks = [...new Set(libCache.map(r => r.stackName || ''))].filter(Boolean).sort(), sv = $('lpStack').value; $('lpStack').innerHTML = '<option value="">All</option>' + stacks.map(n => `<option>${esc(n)}</option>`).join(''); $('lpStack').value = stacks.includes(sv) ? sv : ''; { const dv = $('lpDom').value, ds = [...new Set(libCache.map(recDomain))]; $('lpDom').innerHTML = '<option value="">All</option>' + Object.keys(DOMAINS).filter(k => ds.includes(k)).map(k => `<option value="${k}">${DOMAINS[k]}</option>`).join(''); $('lpDom').value = ds.includes(dv) ? dv : ''; }
  const freq = new Map(); libCache.forEach(r => (r.results && r.results.rows || []).forEach(x => { const k = lpKey(x.layer); freq.set(k, (freq.get(k) || 0) + 1); }));
  const all = [...freq.keys()].sort((a, b) => freq.get(b) - freq.get(a)); if (!LP.cols) LP.cols = all.filter(k => !/total/i.test(k)).slice(0, 4);
  $('lpColList').innerHTML = all.length ? all.map(k => `<label><input type="checkbox" value="${esc(k)}" ${LP.cols.includes(k) ? 'checked' : ''}> ${esc(k)} <span class="hint">(${freq.get(k)})</span></label>`).join('') : '<span class="hint">No results yet</span>';
  $('lpGroup').value = LP.group || ''; lpRender(); }
function lpFilter() { const q = $('lpQ').value.trim().toLowerCase(), dm = $('lpDom').value, stk = $('lpStack').value, cd = $('lpCond').value, sa = $('lpStat').value;
  return libCache.filter(r => { if (dm && recDomain(r) !== dm) return false; if (stk && r.stackName !== stk) return false; if (cd && lpType(r) !== cd) return false;
    if (sa === 'val' && !r.reviewed) return false; if (sa === 'notval' && r.reviewed) return false; if (sa === 'check' && !r.toCheck) return false; if (sa === 'open' && !st.imgs.some(im => im.sha1 === r.sha1)) return false;
    return !q || [r.name, sid(r), lpCond(r), DOMAINS[recDomain(r)], r.stackName, r.cond, r.contributor && r.contributor.name].join(' ').toLowerCase().includes(q); }); }
function lpSortVal(r, k) { if (k === 'name') return (r.name || '').toLowerCase(); if (k === 'sample') return sid(r).toLowerCase().replace(/\d+/g, d => d.padStart(6, '0')); if (k === 'cond') return lpCond(r).toLowerCase(); if (k === 'stack') return (r.stackName || '').toLowerCase(); if (k === 'domain') return DOMAINS[recDomain(r)];
  if (k === 'saved') return r.savedAt || ''; if (k === 'status') return (r.reviewed ? 2 : 0) + (r.toCheck ? 1 : 0); if (k.startsWith('L:')) { const v = lpVal(r, k.slice(2)); return Number.isFinite(v) ? v : -Infinity; } return ''; }
function lpGroupKey(r) { const g = LP.group; if (g === 'sample') return r.sample || '(no sample)'; if (g === 'piece') return sid(r) || '(no sample)'; if (g === 'cond') return lpCond(r) || '(condition not set)'; if (g === 'stack') return r.stackName || '(no stack)'; if (g === 'domain') return DOMAINS[recDomain(r)]; if (g === 'month') return (r.savedAt || '').slice(0, 7) || '(no date)'; return ''; }
function lpRender() {
  const cols = LP.cols || [], rows = lpFilter(), k = LP.sort, d = LP.dir; rows.sort((a, b) => { const x = lpSortVal(a, k), y = lpSortVal(b, k); return (x < y ? -1 : x > y ? 1 : 0) * d; }); lpRows = rows;
  const th = (key, label, num) => `<th data-k="${key}" class="${num ? 'num ' : ''}${k === key ? 'on' : ''}">${label}${k === key ? (d > 0 ? ' ▲' : ' ▼') : ''}</th>`;
  $('lpT').tHead.innerHTML = `<tr><th><input type="checkbox" id="lpAll"></th><th></th>${th('name', 'Image')}${th('sample', 'Sample')}${th('cond', 'Condition')}${th('domain', 'Domain')}${th('stack', 'Stack')}${th('saved', 'Saved')}${th('status', 'Status')}${cols.map(c => th('L:' + c, esc(c) + ' µm', true)).join('')}</tr>`;
  const row = r => { const open = st.imgs.some(im => im.sha1 === r.sha1); return `<tr class="lr ${LP.sel.has(r.sha1) ? 'sel' : ''}" data-s="${esc(r.sha1)}"><td><input type="checkbox" ${LP.sel.has(r.sha1) ? 'checked' : ''}></td><td>${r.thumb ? `<img loading="lazy" src="${esc(r.thumb)}" alt="">` : ''}</td>` +
    `<td class="nm" title="${esc(r.name)}${r._folder ? ' · ' + esc(r._folder) : ''}">${esc(r.name)}</td><td>${esc(sid(r))}</td><td>${esc(lpCond(r))}</td><td>${esc(DOMAINS[recDomain(r)])}</td><td>${esc(DETECT(recDomain(r)) ? short(r.stackName || '') : '')}</td><td style="white-space:nowrap">${esc(fmtDate(r.savedAt))}</td>` +
    `<td>${open ? '<span class="tag">open</span>' : ''}${r.reviewed ? '<span class="tag" style="background:#2c7a3a">validated</span>' : ''}${r.toCheck ? '<span class="tag" style="background:#b07800">to check</span>' : ''}</td>` +
    cols.map(c => { const v = lpVal(r, c); return `<td class="num">${Number.isFinite(v) ? v.toFixed(2) : ''}</td>`; }).join('') + '</tr>'; };
  let html = ''; if (LP.group) { const G = new Map(); rows.forEach(r => { const g = lpGroupKey(r); if (!G.has(g)) G.set(g, []); G.get(g).push(r); });
    for (const [g, L] of [...G.entries()].sort((a, b) => a[0].localeCompare(b[0]))) { const mean = c => { const v = L.map(r => lpVal(r, c)).filter(Number.isFinite); return v.length ? (v.reduce((p, q) => p + q, 0) / v.length).toFixed(2) + (v.length > 1 ? ` <span class="hint">±${Math.sqrt(v.reduce((p, q) => p + (q - v.reduce((a, b) => a + b, 0) / v.length) ** 2, 0) / (v.length - 1)).toFixed(2)}</span>` : '') : ''; };
      html += `<tr class="grp"><td></td><td colspan="7">${esc(g)} <span class="hint">· ${L.length} image${L.length > 1 ? 's' : ''}</span></td><td class="hint">mean</td>${cols.map(c => `<td class="num">${mean(c)}</td>`).join('')}</tr>` + L.map(row).join(''); } }
  else html = rows.map(row).join('');
  $('lpT').tBodies[0].innerHTML = html || `<tr><td colspan="${9 + cols.length}" class="hint" style="padding:16px">${libCache.length ? 'No image matches these filters.' : 'No processed image yet. Open a micrograph: its work is saved here automatically.'}</td></tr>`;
  const ns = [...LP.sel].filter(s => libCache.some(r => r.sha1 === s)).length; $('lpInfo').textContent = `${rows.length} of ${libCache.length} analyses shown${ns ? ` · ${ns} selected` : ''}${LIB.dir ? ` · main folder: ${LIB.dirName}` : ' · kept in this browser (no main folder)'}. Click a row to select, double-click to open; click a column title to sort.`;
  $('lpOpen').disabled = $('lpExp').disabled = $('lpDel').disabled = !ns; const all = $('lpAll'); if (all) all.checked = rows.length > 0 && rows.every(r => LP.sel.has(r.sha1)); }
$('lpT').addEventListener('click', e => { const h = e.target.closest('th[data-k]'); if (h) { const key = h.dataset.k; if (LP.sort === key) LP.dir = -LP.dir; else { LP.sort = key; LP.dir = key === 'saved' || key.startsWith('L:') ? -1 : 1; } lpSaveCfg(); lpRender(); return; }
  { const tr = e.target.closest('tr.lr'); if (tr && e.detail === 2 && !e.target.closest('input,button,a')) { setMode('an'); libOpen(tr.dataset.s); return; } } // double click opens: the first click re-renders the row, so no dblclick event arrives
  if (e.target.id === 'lpAll') { const on = e.target.checked; lpRows.forEach(r => on ? LP.sel.add(r.sha1) : LP.sel.delete(r.sha1)); lpRender(); return; }
  const tr = e.target.closest('tr.lr'); if (!tr) return; const s = tr.dataset.s; LP.sel.has(s) ? LP.sel.delete(s) : LP.sel.add(s); lpRender(); });
// double click is handled in the click listener (e.detail === 2)
['lpQ', 'lpDom', 'lpStack', 'lpCond', 'lpStat'].forEach(id => $(id).addEventListener(id === 'lpQ' ? 'input' : 'change', lpRender));
$('lpGroup').onchange = () => { LP.group = $('lpGroup').value; lpSaveCfg(); lpRender(); };
$('lpColList').onchange = () => { LP.cols = [...$('lpColList').querySelectorAll('input:checked')].map(i => i.value); lpSaveCfg(); lpRender(); };
$('lpRef').onclick = lpLoad;
// Delete (0.6.1): removes the analyses from this browser; in the main folder their folders go to deleted/ (move them back to restore).
// training/ is not touched: a validated image stays in the training data until it is unvalidated.
async function copyDir(src, dst) { for await (const [n, h] of src.entries()) { if (h.kind === 'directory') await copyDir(h, await dst.getDirectoryHandle(n, { create: true })); else { const fh = await dst.getFileHandle(n, { create: true }), w = await fh.createWritable(); await w.write(await h.getFile()); await w.close(); } } }
$('lpDel').onclick = async () => { const L = libCache.filter(r => LP.sel.has(r.sha1)); if (!L.length) return; const fo = LIB.dir && await dirOk(true), nf = L.filter(r => r._folder).length;
  if (!confirm(`Delete ${L.length} analys${L.length > 1 ? 'es' : 'is'} from the Library?\n\n` + `• The saved work and stored image are removed from this browser.\n` + (nf ? (fo ? `• ${nf} folder${nf > 1 ? 's are' : ' is'} moved to "deleted" in the main folder: move ${nf > 1 ? 'them' : 'it'} back to restore.\n` : `• ${nf} folder${nf > 1 ? 's' : ''} in the main folder ${nf > 1 ? 'are' : 'is'} not reachable now and stay${nf > 1 ? '' : 's'} as ${nf > 1 ? 'they are' : 'it is'}.\n`) : '') + (L.some(r => r.reviewed) ? '• Validated images stay in training/ until you unvalidate them.\n' : '') + `\nOpen images among them are closed without saving.`)) return;
  let nOk = 0, nBin = 0, nGone = 0; setState('Deleting…', true);
  for (const r of L) { try {
    const im = st.imgs.find(x => x.sha1 === r.sha1); if (im) { clearTimeout(WK.timers.get(im.sha1)); const i = st.imgs.indexOf(im); st.imgs.splice(i, 1); try { await call({ op: 'drop', key: im.key }); } catch (e) { } }
    clearTimeout(WK.timers.get(r.sha1)); await wkDel(r.sha1); await idbReq('img', 'readwrite', s2 => s2.delete(r.sha1));
    if (fo) { const e = await findEntry(r.sha1); if (e) { const bin = await LIB.dir.getDirectoryHandle('deleted', { create: true }); let moved = false;
      if (typeof e[1].move === 'function') { try { let nm = e[0]; try { await bin.getDirectoryHandle(nm); nm += '_' + Date.now().toString(36); } catch (x) { } await e[1].move(bin, nm); moved = true; } catch (x) { } }
      if (!moved) { let nm = e[0]; try { await bin.getDirectoryHandle(nm); nm += '_' + Date.now().toString(36); } catch (x) { } await copyDir(e[1], await bin.getDirectoryHandle(nm, { create: true })); await e[2].removeEntry(e[0], { recursive: true }); } nBin++; } }
    const l = (await metaGet('folderPending')) || []; if (l.includes(r.sha1)) await metaPut('folderPending', l.filter(x => x !== r.sha1));
    LP.sel.delete(r.sha1); nOk++; } catch (e) { toast(r.name + ': ' + (e.message || e)); } }
  select(st.imgs.length ? Math.min(st.cur, st.imgs.length - 1) : -1); renderThumbs(); updateSeries();
  setState(`${nOk} deleted${nBin ? `, ${nBin} folder${nBin > 1 ? 's' : ''} moved to deleted/` : ''}`, false); await lpLoad(); renderLibrary(); };
$('lpOpen').onclick = async () => { const L = [...LP.sel].filter(s => libCache.some(r => r.sha1 === s)); if (L.length > 12 && !confirm(`Open ${L.length} images? Each one is detected again, which takes a while.`)) return; setMode('an'); for (const s of L) await libOpen(s); };
$('lpExp').onclick = () => { const items = libCache.filter(r => LP.sel.has(r.sha1)).map(r => { const c = Object.assign({}, r); delete c._folder; delete c._browser; return c; }); if (!items.length) return; const d = new Date();
  saveFile(`IMC_saved_work_${items.length}_images_${d.toISOString().slice(0, 10)}.imcwork`, new Blob([JSON.stringify({ app: 'IMC layer studio', kind: 'saved work', version: 1, exported: d.toISOString(), items }, null, 1)], { type: 'application/json' })); };
$('lpCsv').onclick = () => { const cols = LP.cols || [], q = v => { const t = String(v == null ? '' : v); return /[",\n;]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
  let s = ['image', 'sample', 'sn', 'condition', 'stack', 'saved', 'validated', 'to_check', 'sha1', ...cols.map(c => c.replace(/[^A-Za-z0-9]+/g, '_') + '_um')].join(',') + '\n';
  lpRows.forEach(r => { s += [r.name, r.sample || '', r.sn || '', lpCond(r), r.stackName || '', r.savedAt || '', r.reviewed ? 1 : 0, r.toCheck ? 1 : 0, r.sha1, ...cols.map(c => { const v = lpVal(r, c); return Number.isFinite(v) ? v.toFixed(3) : ''; })].map(q).join(',') + '\n'; });
  saveFile(`IMC_library_${new Date().toISOString().slice(0, 10)}.csv`, new Blob([s], { type: 'text/csv' })); };
libItems().then(L => { $('libN').textContent = L.length ? `(${L.length})` : ''; });

// Side panel width (0.6.1): wider by default on large screens, and a drag handle on its left edge (remembered).
(() => { const g = $('sideGrip'), R = document.documentElement, apply = w => { if (w) R.style.setProperty('--sideW', w + 'px'); else R.style.removeProperty('--sideW'); dispatchEvent(new Event('resize')); };
  const w0 = LS.get('imc.sideW', 0); if (w0) apply(Math.min(w0, innerWidth - 480)); let d = false;
  g.addEventListener('pointerdown', e => { d = true; g.classList.add('on'); g.setPointerCapture(e.pointerId); e.preventDefault(); });
  g.addEventListener('pointermove', e => { if (!d) return; const w = Math.round(Math.max(320, Math.min(innerWidth - 480, innerWidth - e.clientX))); R.style.setProperty('--sideW', w + 'px'); });
  g.addEventListener('pointerup', () => { if (!d) return; d = false; g.classList.remove('on'); const w = parseInt(getComputedStyle(R).getPropertyValue('--sideW')) || 0; LS.set('imc.sideW', w); apply(w); });
  g.addEventListener('dblclick', () => { LS.set('imc.sideW', 0); apply(0); }); })();
}
tcUi(); // no condition fields before an image is open
