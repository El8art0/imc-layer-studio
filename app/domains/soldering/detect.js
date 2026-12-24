/* MicroStrata domain module: SOLDERING (solder joints, IMC layers). Detection part.
 * The detection engine itself (built-in sample-3 detector + configurable layer stacks + contours + U-Net) is still in core.js.
 * This module adds the stack "Reflow series: grain contour", the default for the reflows:
 *  - the IMC/Ni line is smoothed in the image, so it no longer leaves the dark contact line in humps;
 *  - the solder/IMC line is the outline of the IMC region (grey of the IMC, connected to the Ni), so it can turn back under a grain
 *    or along a hole instead of making a vertical wall. */
(function (IMC) {
'use strict';
const T = IMC.tools, LO = 0.35, RO_UM = 0.25;   // RO_UM: necks and specks thinner than twice this are not IMC (also removes the grey halo of black holes)
function grainStack() { const s = IMC.stackReflow(); s.id = 'soldering-reflow-grain'; s.name = 'Reflow series: grain contour'; s.replaces = 'reflow';   // the default for the reflows since 0.6.2
  s.description = 'Solder / IMC / Ni / Cu, as Reflow series, but the solder/IMC line follows the outline of the IMC grains and may turn back.';
  s.lines[0].contour = 'grain'; Object.assign(s.lines[1], { smooth: 4, abs: true }); return s; }
// Sample 3 with the steady Cu6Sn5 / Sn line (audit F3): same built-in detector, the line half-way between its two possible positions.
// Only the aged mode changes; as-made (T0) images give the same lines.
function agedStack() { const s = IMC.stackSample3(); s.id = 'soldering-aged-steady'; s.name = 'Sample 3, steady Cu6Sn5 line'; s.edge = { steady: true }; s.replaces = 'builtin-sample3';
  s.description = 'As Sample 3; on aged joints the top of Cu6Sn5 is drawn half-way between its two possible positions, and both values are given.'; return s; }
// Grey limits of the layer under line k, from two levels: the layer just above the line below (0.3 to 0.5 µm, so that a thin layer does not
// learn the solder as GREY_RANGE does) and the solder (bright class beyond the search band). hi = half-way, where a blurred edge really is.
function greyLimits(r, k) {
  const W = r.W, H = r.H, px = r.PX, G = r.grey, bot = r.b[k + 1], a = [], s = [], d0 = Math.round(0.3 * px), d1 = Math.max(d0 + 1, Math.round(0.5 * px)), f0 = Math.ceil(r.cfg.layers[k + 1].maxUm * px), f1 = f0 + Math.round(3 * px);
  for (let x = 0; x < W; x += 2) { for (let d = d0; d <= d1; d++) if (bot[x] - d >= 0) a.push(G[(bot[x] - d) * W + x]); for (let d = f0; d < f1; d += 2) if (bot[x] - d >= 0) s.push(G[(bot[x] - d) * W + x]); }
  if (a.length < 50 || s.length < 50 || !(H > 0)) return null;
  const q = (v, p) => v[Math.floor(p * (v.length - 1))], A = Float64Array.from(a).sort(), S = Float64Array.from(s).sort(), layer = q(A, 0.5), solder = q(S, 0.7), step = solder - layer;
  if (!(step > 3)) return null;   // layer and solder too alike (or the line below is misplaced): no contour
  return { layer, solder, lo: layer - LO * step, hi: layer + 0.5 * step }; }
// Outline of the layer under line k: pixels in its grey range, opened, connected to the line below. corr: hand corrections of the lines (kept as drawn).
function grainContour(r, k, corr) {
  const W = r.W, H = r.H, px = r.PX, G = r.grey, top = r.b[k], bot = r.b[k + 1], g = greyLimits(r, k); if (!g || !bot || !T.traceTop) return null;
  const band = Math.ceil(r.cfg.layers[k + 1].maxUm * px), near = Math.round(0.4 * px), hand = new Uint8Array(W);
  for (const c of corr || []) if (c.boundary === k && c.xs && c.xs.length > 1) for (let x = Math.max(0, Math.ceil(Math.min(...c.xs))), e = Math.min(W - 1, Math.floor(Math.max(...c.xs))); x <= e; x++) hand[x] = 1;
  let y0 = H, y1 = 0; for (let x = 0; x < W; x++) { y0 = Math.min(y0, bot[x] - band, top[x]); y1 = Math.max(y1, bot[x] + 2); } y0 = Math.max(0, y0 - 1); y1 = Math.min(H - 1, y1);
  const h = y1 - y0 + 1, M = new Uint8Array(W * h), In = new Uint8Array(W * h), q = [];
  for (let x = 0; x < W; x++) for (let y = y0; y <= y1; y++) { const v = G[y * W + x], d = bot[x] - y, i = (y - y0) * W + x;   // the dark contact line itself (d < near) belongs to the layer
    M[i] = d <= 0 || (hand[x] ? y >= top[x] : (d < near && v <= g.hi) || (d < band && v >= g.lo && v <= g.hi)) ? 1 : 0; }
  const O = T.mOpen(M, W, h, RO_UM * px);
  for (let x = 0; x < W; x++) for (let y = y0; y <= y1; y++) { const i = (y - y0) * W + x; if (hand[x]) O[i] = M[i]; if (y >= bot[x]) { In[i] = 1; q.push(i); } }
  while (q.length) { const i = q.pop(), x = i % W; for (const j of [i - W, i + W, x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1]) if (j >= 0 && j < W * h && !In[j] && O[j]) { In[j] = 1; q.push(j); } }
  let cut = 0, nh = 0; for (let x = 0; x < W; x++) { if (hand[x]) { nh++; continue; } const y = Math.max(0, bot[x] - band + 1 - y0); if (In[y * W + x]) cut++; } if (cut > 0.1 * (W - nh)) return null; // hand-drawn columns may go beyond the maximum thickness (Core, test24)   // runs to the maximum thickness: the layer was not told from the solder
  return T.traceTop(In, W, h, y0);
}
// Called by worker.js after the line detection; the contours are applied before the ones drawn by the user.
function autoContours(r, corr) { const k = r.cfg.lines.findIndex(l => l.contour === 'grain'); if (k < 0) return []; const pts = grainContour(r, k, corr); if (!pts) { r.noContour = k; return []; }
  const w = r.weak && r.weak[k]; r.grain = { k, g: greyLimits(r, k), lineWeak: w ? w.reduce((a, b) => a + b, 0) / w.length : 0 };
  // The contour replaces the whole line. applyContours joins it to the line at the nearest points, so the line must first be on the contour: otherwise
  // pieces of a line lying far off at the picture borders stay in the result (up to +0.6 µm on thin IMC).
  const y = r.b[k], top = new Float64Array(r.W).fill(Infinity); for (const p of pts) { const x = Math.min(r.W - 1, Math.max(0, Math.floor(p[0]))); if (p[1] < top[x]) top[x] = p[1]; }
  for (let x = 1; x < r.W; x++) if (top[x] === Infinity) top[x] = top[x - 1];
  for (let x = r.W - 2; x >= 0; x--) if (top[x] === Infinity) top[x] = top[x + 1];   // the traced points start and end one or two columns inside the picture
  for (let x = 0; x < r.W; x++) y[x] = Math.round(top[x] - 0.5);
  return [{ boundary: k, contour: true, auto: true, xs: pts.map(p => p[0]), ys: pts.map(p => p[1]) }]; }
// Weak columns of the grain contour, rated on its top edge: grey step across it (0.25 to 1 µm on each side) against the solder/layer step, times the
// share of the 0.5 µm above that is not a dark particle; weak where its ±0.5 µm mean is below 0.35. If the line found before the contour is weak over
// more than half the width, as happens when the layer is thin, the contour rests on doubtful grey limits and is weak everywhere.
function contourWeak(r) { const { k, g, lineWeak } = r.grain, W = r.W, G = r.grey, y = r.b[k], bot = r.b[k + 1], a0 = Math.round(0.25 * r.PX), a1 = Math.round(r.PX), h = Math.round(0.5 * r.PX), raw = new Float64Array(W), out = new Uint8Array(W);
  if (lineWeak > 0.5 || !g) return out.fill(1);
  for (let x = 0; x < W; x++) { let a = 0, na = 0, b = 0, nb = 0, dark = 0;
    for (let d = a0; d <= a1; d++) { if (y[x] - d >= 0) { a += G[(y[x] - d) * W + x]; na++; } if (y[x] + d < bot[x] - 2) { b += G[(y[x] + d) * W + x]; nb++; } }
    for (let d = 1; d <= h; d++) if (y[x] - d >= 0 && G[(y[x] - d) * W + x] < g.lo) dark++;
    raw[x] = na ? Math.max(0, Math.min(1, (a / na - (nb > 3 ? b / nb : g.layer)) / (g.solder - g.layer))) * (1 - dark / h) : 0; }
  for (let x = 0; x < W; x++) { let s = 0, n = 0; for (let i = Math.max(0, x - h); i <= Math.min(W - 1, x + h); i++) { s += raw[i]; n++; } out[x] = s / n < 0.35 ? 1 : 0; }
  return out; }
// Called by worker.js last. Contour found: its weak columns (r.ratedCont tells the app that this contour is rated). No contour: the thickness of the
// layer has no value. Columns where the user drew the line count as drawn in both cases.
function finish(r, corr) { const drawn = b => { const d = new Uint8Array(r.W); for (const c of corr || []) if (c.boundary === b && c.xs && c.xs.length > 1) for (let x = Math.max(0, Math.floor(Math.min(...c.xs))), e = Math.min(r.W - 1, Math.ceil(Math.max(...c.xs))); x <= e; x++) d[x] = 1; return d; };
  if (!r.weak) r.weak = [];
  if (r.grain) { const k = r.grain.k, d = drawn(k); r.weak[k] = contourWeak(r).map((v, x) => d[x] ? 0 : v); r.ratedCont = k; return; }
  const k = r.noContour; if (k == null) return; const top = drawn(k);
  r.weak[k] = top.map(v => 1 - v); r.weak[k + 1] = drawn(k + 1).map(v => 1 - v);   // the line below may be misplaced too: its layer keeps a value, marked weak
  r.thick[k + 1] = Float64Array.from(r.thick[k + 1], (v, x) => top[x] ? v : NaN); }
IMC.registerDomain({ id: 'soldering', name: 'Soldering', note: 'Solder joints, IMC layers (sample 3, reflow, your stacks)', detect: true, version: 2,
  stacks: [grainStack(), agedStack()],   // in addition to the stacks of core.js (Sample 3, Reflow, the user's own stacks)
  analyse: null,            // null = core.js engine (IMC.analyse / IMC.analyseStack), called by worker.js as before
  autoContours, finish, api: { grainStack, agedStack, grainContour, greyLimits },
  lines: true });           // layer lines, Fix tab, contours, training export
})(typeof IMC !== 'undefined' ? IMC : typeof self !== 'undefined' && self.IMC ? self.IMC : require('../../core.js'));
