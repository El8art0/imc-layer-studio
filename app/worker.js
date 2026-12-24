/* Detection worker: keeps the images and the last result of each, runs the detection and renders the map views. */
importScripts('core.js');
importScripts('domains.bundle.js'); // the domain modules (domains/<id>/detect.js), joined by build_domains.py
const store = {};
function pack(r, isStack) {
  if (r.domainId && IMC.domains[r.domainId] && IMC.domains[r.domainId].pack) return Object.assign({ domain: r.domainId }, IMC.domains[r.domainId].pack(r)); // a domain module result
  const cont = r.cont ? r.cont.map(P => P ? Float32Array.from(P.flat()) : null) : null;
  if (isStack) return { kind: 'stack', W: r.W, H: r.H, f: 1, PX: r.PX, pxumOrig: r.PX, b: r.b, placeholder: r.placeholder, thick: r.thick, xUm: r.xUm, lineTh: r.lineTh, cont, weak: r.weak || null, ratedCont: r.ratedCont == null ? null : r.ratedCont, conf: r.conf || null, beyond: r.beyond || null };
  return { kind: 'builtin', W: r.W, H: r.H, f: r.f, PX: r.PX, pxumOrig: r.pxumOrig, b: r.b, aged: r.aged, thick: r.thick, xUm: r.xUm, tCu: r.tCu, cer: r.cer, tNiB: r.tNiB, tIMC: r.tIMC,
    tVoid: r.tVoid, tDark: r.tDark, voidFrac: r.voidFrac, darkFrac: r.darkFrac, cu3snContrast: r.cu3snContrast, cont, weak: r.weak || null, range5: r.range5 || null };
}
onmessage = e => {
  const m = e.data, id = m.id;
  try {
    if (m.op === 'load') { store[m.key] = { src: { w: m.w, h: m.h, px: new Int32Array(m.buf) }, rot: 0, work: null, res: null, srcPx: {} }; postMessage({ id, ok: true }); return; }
    if (m.op === 'unetModel') { self.unetModel = IMC.parseOnnx(new Uint8Array(m.buf)); postMessage({ id, ok: true, nOut: self.unetModel.nOut }); return; }
    if (m.op === 'unetTile') { if (!self.unetModel) throw new Error('No U-Net model loaded'); const r = IMC.unetTile(self.unetModel, new Float32Array(m.buf), m.w, m.h, 0, 0, m.w, m.h); postMessage({ id, ok: true, c: r.c, buf: r.out.buffer }, [r.out.buffer]); return; }
    if (m.op === 'unetLines') { const P = new Float32Array(m.buf), lines = IMC.unetLines(P, m.nc, m.h, m.w, m.u, m.maxUm); let contours = []; try { contours = IMC.unetContours(P, m.nc, m.h, m.w, lines, m.u); } catch (e) { } postMessage({ id, ok: true, lines: lines.map(l => Array.from(l)), contours }); return; }
    const s = store[m.key]; if (!s) throw new Error('Image not loaded');
    if (m.op === 'drop') { delete store[m.key]; postMessage({ id, ok: true }); return; }
    if (m.op === 'analyse') {
      let workOut = null;
      if (!s.work || s.rot !== m.rot) { s.work = IMC.rotateCrop(s.src, m.rot); s.rot = m.rot; const c = Int32Array.from(s.work.px); workOut = { w: s.work.w, h: s.work.h, buf: c.buffer }; }
      else if (m.wantWork) { const c = Int32Array.from(s.work.px); workOut = { w: s.work.w, h: s.work.h, buf: c.buffer }; }
      let px = m.pxTyped > 0 ? m.pxTyped : (s.srcPx[m.barUm] ?? (s.srcPx[m.barUm] = IMC.scaleBarAnyCorner(s.src, m.barUm)));
      if (!(px > 0)) throw new Error('Scale bar not found: type the px/µm value in Set up.');
      const preKey = IMC.preActive(m.pre) ? JSON.stringify(m.pre) + '@' + px : ''; // optional pre-filters (test10): detection reads the filtered copy, the picture shown and exported stays the original
      if (workOut || s.preKey !== preKey || !s.det) { s.det = preKey ? IMC.preFilter(s.work, m.pre, px) : s.work; s.preKey = preKey; }
      const det = s.det;
      let r, isStack = !!m.stack;
      // contours go last; a later correction of the same line must then follow its contour, otherwise it would have no effect
      const cc = [], ct = [], withContour = new Set();
      for (const c of m.corr || []) { if (c.contour) withContour.add(c.boundary); (withContour.has(c.boundary) ? ct : cc).push(c); }
      const DM = IMC.domains[m.domain || (isStack && m.stack.crimp ? 'crimp' : 'soldering')];
      if (DM && DM.analyse) { r = DM.analyse(det, px, m); r.domainId = DM.id; r.isStack = false; if (m.noStore) { postMessage({ id, ok: true, res: pack(r) }); return; } s.res = r; const out = pack(r), tr = workOut ? [workOut.buf] : []; postMessage({ id, ok: true, res: out, work: workOut }, tr); return; }
      if (isStack) r = IMC.analyseStack(det, m.stack, px, m.removeGreen, cc);
      else { const p = Object.assign(IMC.defaultParams(), m.params, { pxum: px }); r = IMC.analyse(det, p, cc); }
      const ac = isStack && DM && DM.autoContours ? DM.autoContours(r, cc) : []; // contours found by the domain module, before the user's (Soldering thread patch)
      if (ac.length || ct.length) IMC.applyContours(r, ac.concat(ct), isStack, det);
      if (isStack && DM && DM.finish) DM.finish(r, m.corr); // the module's last word on the values (no contour found: no value)
      r.isStack = isStack; if (m.noStore) { postMessage({ id, ok: true, res: pack(r, isStack) }); return; } s.res = r;
      const out = pack(r, isStack), tr = workOut ? [workOut.buf] : [];
      postMessage({ id, ok: true, res: out, work: workOut }, tr); return;
    }
    if (m.op === 'prePreview') { const d = s.det || s.work; if (!d) throw new Error('Not detected yet'); const c = Int32Array.from(d.px); postMessage({ id, ok: true, w: d.w, h: d.h, buf: c.buffer }, [c.buffer]); return; }
    if (m.op === 'render') {
      const r = s.res; if (!r) throw new Error('No result'); let img;
      if (r.domainId && IMC.domains[r.domainId].render) img = IMC.domains[r.domainId].render(r, m.view, s.work, m);
      else if (m.view === 'phase' && r.cont && r.cont.some(Boolean)) { // follow the contour lines (folds, pockets), not one band per column (0.6.2, Nicolas)
        const w = s.work.w, h = s.work.h, lab = IMC.contourLabels(r, r.isStack, w, h), o = new Int32Array(w * h);
        const cols = r.isStack ? r.cfg.layers.map(l => parseInt(String(l.colour).replace('#', ''), 16) | 0) : [0, 1, 2, 3, 6, 8, 7].map(i => IMC.PHASE_COL[i]);
        for (let i = 0; i < o.length; i++) o[i] = cols[Math.min(cols.length - 1, lab[i])]; img = { w, h, px: o };
      } else if (r.isStack) {
        if (m.view === 'phase') img = IMC.phaseMapStack(r);
        else if (m.view === 'edges') img = IMC.greyWindow(r.grey, r.W, r.H, m.lo, m.hi, m.bands, m.sigma);
        else img = IMC.greyWindow(r.grey, r.W, r.H, pct(r.grey, 0.02), pct(r.grey, 0.98), false, 1);
      } else {
        if (m.view === 'phase') img = IMC.phaseMap(r);
        else if (m.view === 'edges') img = IMC.traceColour(r, m.lo, m.hi, m.bands, m.sigma / r.f);
        else img = IMC.falseColour(r, m.fc[0], m.fc[1], m.fc[2], m.fc[3]);
      }
      const c = Int32Array.from(img.px); postMessage({ id, ok: true, w: img.w, h: img.h, buf: c.buffer }, [c.buffer]); return;
    }
    if (m.op === 'autoContour') { const r = s.res; if (r && r.domainId) throw new Error('This domain has no layer lines'); if (!r || !r.isStack || !r.grey) throw new Error('Automatic contours work with layer stacks for now (not the built-in sample-3 detector)'); const pts = IMC.autoContour(r, m.k); postMessage({ id, ok: true, pts }); return; }
    if ((m.op === 'window' || m.op === 'labels') && s.res && s.res.domainId) throw new Error('Not available for this domain');
    if (m.op === 'window') { const r = s.res; postMessage({ id, ok: true, win: r.isStack ? IMC.windowAround(r, m.k) : IMC.traceWindow(r, m.which) }); return; }
    if (m.op === 'labels') {
      const r = s.res, w = s.work.w, h = s.work.h; let lab;
      if (r.cont) lab = IMC.contourLabels(r, r.isStack, w, h);
      else if (r.isStack) { lab = new Uint8Array(w * h); for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) { let c = 0; while (c < r.b.length && y >= r.b[c][x]) c++; lab[y * w + x] = c; } }
      else lab = IMC.labelMap(r, w, h);
      postMessage({ id, ok: true, w, h, buf: lab.buffer }, [lab.buffer]); return;
    }
    throw new Error('Unknown op ' + m.op);
  } catch (err) { postMessage({ id, ok: false, error: String(err && err.message || err) }); }
};
function pct(v, q) { const s = new Float32Array(Math.ceil(v.length / 100)); for (let i = 0, j = 0; i < v.length && j < s.length; i += 100, j++) s[j] = v[i]; s.sort(); return s[Math.floor(q * (s.length - 1))]; }
