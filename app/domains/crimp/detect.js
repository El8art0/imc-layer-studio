/* MicroStrata domain module: CRIMP (crimped terminal + wire cross-sections). Detection part: runs in the worker (and in Node for tests).
 * Void rate + void mask, each strand detected with a multi-colour mask so neighbours differ.
 * Uses only IMC.tools (shared image toolbox) and registers itself with IMC.registerDomain. See domains/README.md. */
(function (IMC) {
'use strict';
const { edt2, mErode, mDilate, mOpen, mClose, ccLabel, largestCC, fillHoles, pctOf, otsuR, labImage, downsample, blur, scaleBarAnyCorner, greyWindow } = IMC.tools;
let LIMF = 0.6; // share of the strand radius: terminal-coloured pixels this close to the terminal leave the cavity
const L = (name, colour, minUm, maxUm) => ({ name, colour, minUm, maxUm });
function stackCrimp() { return { id: 'builtin-crimp', crimp: true, ready: true, name: 'Crimp: terminal + crimped wire (void rate, strands)', description: 'Cross-section of a crimped terminal: the terminal encloses the wire strands. Measures the void rate inside the crimp, the strand count and areas. Scale bar: type its length in Set up (e.g. 500 or 1000 µm).',
  layers: [L('Background', '#202020', 0, 0), L('Terminal', '#e0c860', 0, 0), L('Strands', '#00aaff', 0, 0), L('Void', '#ff2020', 0, 0)], lines: [] }; }

function analyseCrimp(src, pxum, opt) {
  opt = opt || {}; const f = Math.max(1, Math.round(Math.max(src.w, src.h) / 1300)), cp = f > 1 ? downsample(src, f) : { w: src.w, h: src.h, px: src.px }, W = cp.w, H = cp.h, n = W * H, PX = pxum / f;
  const { L, A, B } = labImage(cp.px), green = new Uint8Array(n);
  for (let i = 0; i < n; i++) { const c = cp.px[i], r = (c >> 16) & 255, g = (c >> 8) & 255, b = c & 255; green[i] = g > r + 40 && g > b + 40 ? 1 : 0; }
  const greenD = mDilate(green, W, H, 3), Ls = blur(L, W, H, 1), As = blur(A, W, H, 1.5), Bs = blur(B, W, H, 1.5);
  const lv = []; for (let i = 0; i < n; i += 3) if (!greenD[i]) lv.push(Ls[i]); const tL = opt.tL > 0 ? opt.tL : otsuR(lv, 0, 100);
  let metal = new Uint8Array(n); for (let i = 0; i < n; i++) metal[i] = Ls[i] > tL && !greenD[i] ? 1 : 0;
  const body = largestCC(mClose(metal, W, H, 2), W, H), bodyF = fillHoles(body, W, H); for (let i = 0; i < n; i++) metal[i] &= bodyF[i];
  // 2-means on (a*, b*) of the metal, scaled by their spread
  const idx = []; for (let i = 0; i < n; i++) if (metal[i]) idx.push(i); if (idx.length < 100) throw new Error('No metal part found: check the image.');
  let ma = 0, mb = 0; for (const i of idx) { ma += As[i]; mb += Bs[i]; } ma /= idx.length; mb /= idx.length; let sa = 0, sb = 0; for (const i of idx) { sa += (As[i] - ma) ** 2; sb += (Bs[i] - mb) ** 2; } sa = Math.sqrt(sa / idx.length) + 1e-6; sb = Math.sqrt(sb / idx.length) + 1e-6;
  const pa = q => pctOf(Float32Array.from(idx, i => As[i]), null, q) / sa, pb = q => pctOf(Float32Array.from(idx, i => Bs[i]), null, q) / sb;
  let c = [[pa(0.05), pb(0.05)], [pa(0.95), pb(0.95)]]; const cls = new Int8Array(n).fill(-1);
  for (let it = 0; it < 15; it++) { const s = [[0, 0, 0], [0, 0, 0]];
    for (const i of idx) { const a = As[i] / sa, b = Bs[i] / sb, d0 = (a - c[0][0]) ** 2 + (b - c[0][1]) ** 2, d1 = (a - c[1][0]) ** 2 + (b - c[1][1]) ** 2, k = d1 < d0 ? 1 : 0; cls[i] = k; s[k][0] += a; s[k][1] += b; s[k][2]++; }
    c = s.map((v, k) => v[2] ? [v[0] / v[2], v[1] / v[2]] : c[k]); }
  const bodyE = mErode(bodyF, W, H, 6), score = [0, 0]; for (let i = 0; i < n; i++) if (bodyF[i] && !bodyE[i] && cls[i] >= 0) score[cls[i]]++;
  const jt = score[1] > score[0] ? 1 : 0, cT = new Uint8Array(n), cS = new Uint8Array(n); for (let i = 0; i < n; i++) { cT[i] = cls[i] === jt ? 1 : 0; cS[i] = cls[i] === 1 - jt ? 1 : 0; }
  const term = largestCC(mOpen(cT, W, H, 2), W, H);
  // strand size, then open the terminal so strands that touch the wall (same colour) do not close the cavity
  const dS = edt2(cS, W, H, 0); let rS = 3; { const v = []; for (let i = 0; i < n; i++) if (dS[i] > 0) v.push(Math.sqrt(dS[i])); if (v.length) rS = Math.max(3, pctOf(Float32Array.from(v), null, 0.995)); }
  const tc = mClose(term, W, H, 12); for (let i = 0; i < n; i++) tc[i] |= term[i];
  let rs = Math.round(1.3 * rS), tm = tc; const nT = tc.reduce((a, b) => a + b, 0);
  while (rs > 2) { const op = largestCC(mOpen(tc, W, H, rs), W, H); if (op.reduce((a, b) => a + b, 0) > 0.85 * nT) { tm = op; break; } rs = Math.floor(rs / 2); }
  const tmF = fillHoles(tm, W, H); let cav = new Uint8Array(n); for (let i = 0; i < n; i++) cav[i] = tmF[i] && !tm[i] ? 1 : 0; cav = largestCC(cav, W, H);
  if (!cav.some(Boolean)) throw new Error('No closed crimp cavity found: the terminal does not enclose the strands.');
  const cavD = mDilate(cav, W, H, 6); for (let i = 0; i < n; i++) if (cavD[i] && (!term[i] || cS[i])) cav[i] = 1;
  const cf = fillHoles(cav, W, H); for (let i = 0; i < n; i++) cav[i] = cf[i] && cavD[i] && !(term[i] && !cav[i]) ? 1 : 0; cav = fillHoles(cav, W, H);
  { // narrow dark ends of the cavity (between the folds of the terminal): non-metal enclosed by the closed terminal and touching the cavity
    const tcF = fillHoles(tc, W, H), near = mDilate(cav, W, H, Math.max(4, 0.8 * rS)), add = new Uint8Array(n); for (let i = 0; i < n; i++) add[i] = tcF[i] && !term[i] && !metal[i] && near[i] && !cav[i] ? 1 : 0;
    const { lab: al, n: an } = ccLabel(add, W, H), touch = new Uint8Array(an + 1);
    for (let i = 0; i < n; i++) if (al[i]) { const x = i % W; if ((x > 0 && cav[i - 1]) || (x < W - 1 && cav[i + 1]) || (i >= W && cav[i - W]) || (i + W < n && cav[i + W])) touch[al[i]] = 1; }
    for (let i = 0; i < n; i++) if (al[i] && touch[al[i]]) cav[i] = 1; }
  const voidM = new Uint8Array(n), wire = new Uint8Array(n); let nC = 0, nV = 0, nW = 0; for (let i = 0; i < n; i++) if (cav[i]) { nC++; if (metal[i]) { wire[i] = 1; nW++; } else { voidM[i] = 1; nV++; } }
  // strands: the borders between strands are thin bright, less coloured lines. Border strength = brightness up + colour (a*, b* toward the strand colour) down,
  // in units of the spread inside the wire; core = wire minus borders; seeds = peaks of the distance map of the core; flooding follows the border lines.
  // border strength = colour distance (L*, a*, b*) to the local mean colour of the strand around it (top-hat), so bright and dark borders both count and speckle is smoothed
  const Lf = blur(L, W, H, 1), Af = blur(A, W, H, 1), Bf = blur(B, W, H, 1), Rb = Math.max(2, 0.35 * rS), wf = Float32Array.from(wire), wb = blur(wf, W, H, Rb), wmean = a => { const t = new Float32Array(n); for (let i = 0; i < n; i++) t[i] = a[i] * wire[i]; const u = blur(t, W, H, Rb); for (let i = 0; i < n; i++) u[i] = wb[i] > 1e-3 ? u[i] / wb[i] : a[i]; return u; }, Lb = wmean(Lf), Ab = wmean(Af), Bb = wmean(Bf); // mean of the wire only
  const bs = new Float32Array(n); for (let i = 0; i < n; i++) if (wire[i]) bs[i] = Math.hypot(Lf[i] - Lb[i], 1.5 * (Af[i] - Ab[i]), 1.5 * (Bf[i] - Bb[i]));
  const bv = []; for (let i = 0; i < n; i += 2) if (wire[i]) bv.push(bs[i]); const bS = Float32Array.from(bv).sort(), tB = Math.max(otsuR(bv, 0, bS[Math.floor(0.995 * (bS.length - 1))]), bS[Math.floor(0.5 * (bS.length - 1))]);
  let core = new Uint8Array(n); for (let i = 0; i < n; i++) core[i] = wire[i] && bs[i] < tB ? 1 : 0; core = mOpen(core, W, H, 1);
  // seeds = pieces of the core once thin bridges (faint borders) are cut; each strand floods its own area, borders are reached last
  const dC0 = edt2(core, W, H, 0); for (let i = 0; i < n; i++) dC0[i] = Math.sqrt(dC0[i]); const rr = Math.max(2, pctOf(dC0, core, 0.98)); // inscribed radius of a strand
  const sd = mErode(mClose(core, W, H, 1), W, H, Math.max(1.5, 0.3 * rr)), { lab: sl, n: nsl, sizes: ss } = ccLabel(sd, W, H), amin = 0.05 * Math.PI * rr * rr, keep = new Int32Array(nsl + 1); let nk = 0;
  for (let k = 1; k <= nsl; k++) if (ss[k] >= amin) keep[k] = ++nk;
  { // a seed much bigger than the others holds several strands whose border is faint: erode it more until it splits (dC = inscribed distance)
    const ar = []; for (let k = 1; k <= nsl; k++) if (keep[k]) ar.push(ss[k]); ar.sort((p, q) => p - q); const med = Math.min(ar.length ? ar[ar.length >> 1] : Infinity, Math.PI * (0.7 * rr) ** 2);
    for (let k = 1; k <= nsl; k++) { if (!keep[k] || ss[k] < 1.6 * med) continue; let best = null;
      for (const f2 of [0.5, 0.65, 0.8]) { const sub = new Uint8Array(n); for (let i = 0; i < n; i++) sub[i] = sl[i] === k && dC0[i] > f2 * rr ? 1 : 0;
        const c2 = ccLabel(sub, W, H), big = []; for (let j = 1; j <= c2.n; j++) if (c2.sizes[j] >= 0.3 * amin) big.push(j); if (big.length >= 2 && (!best || big.length > best.big.length)) best = { l2: c2.lab, n2: c2.n, big }; }
      if (!best) continue; const map = new Int32Array(best.n2 + 1); best.big.forEach((j, t) => map[j] = t === 0 ? keep[k] : ++nk);
      for (let i = 0; i < n; i++) if (sl[i] === k) sl[i] = 0; for (let i = 0; i < n; i++) if (best.l2[i] && map[best.l2[i]]) sl[i] = -map[best.l2[i]]; } }
  const dC = dC0;
  const seeds = new Array(nk).fill(0); const lab = new Int32Array(n), heap = []; const hpush = (p, k) => { heap.push([p, k]); let i = heap.length - 1; while (i > 0) { const j = (i - 1) >> 1; if (heap[j][0] <= heap[i][0]) break; [heap[i], heap[j]] = [heap[j], heap[i]]; i = j; } };
  const hpop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[i], heap[m]] = [heap[m], heap[i]]; i = m; } } return top; };
  const pr = i => core[i] ? -dC[i] : 1000 + bs[i];
  for (let i = 0; i < n; i++) if (!wire[i] || !sl[i]) continue; else { const k = sl[i] < 0 ? -sl[i] : keep[sl[i]]; if (k) { lab[i] = k; hpush(pr(i), i); } }
  while (heap.length) { const [, p] = hpop(), x = p % W, y = (p - x) / W, k = lab[p]; for (const q of [x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1, y > 0 ? p - W : -1, y < H - 1 ? p + W : -1]) if (q >= 0 && wire[q] && !lab[q]) { lab[q] = k; hpush(pr(q), q); } }
  { // merge watershed pieces much smaller than a strand into the neighbour they share the longest border with
    const m0 = seeds.length; for (let pass = 0; pass < 3; pass++) { const ar = new Float64Array(m0 + 1), bd = new Map(); for (let i = 0; i < n; i++) { const k = lab[i]; if (!k) continue; ar[k]++;
        const x = i % W; for (const q of [x < W - 1 ? i + 1 : -1, i + W < n ? i + W : -1]) if (q >= 0 && lab[q] && lab[q] !== k) { const a1 = Math.min(k, lab[q]), b1 = Math.max(k, lab[q]), key = a1 * 65536 + b1; bd.set(key, (bd.get(key) || 0) + 1); } }
      const live = [...ar].filter((v, k) => k && v > 0).sort((p, q) => p - q); if (!live.length) break; const med = live[live.length >> 1], to = new Int32Array(m0 + 1).map((_, k) => k); let any = false;
      for (let k = 1; k <= m0; k++) { if (!ar[k] || ar[k] >= 0.45 * med) continue; let best = 0, bl = 0; for (const [key, len] of bd) { const a1 = Math.floor(key / 65536), b1 = key % 65536; const o = a1 === k ? b1 : b1 === k ? a1 : 0; if (o && len > bl && ar[o] >= ar[k] && to[o] === o) { bl = len; best = o; } } if (best) { to[k] = best; any = true; } }
      if (!any) break; for (let i = 0; i < n; i++) if (lab[i]) lab[i] = to[lab[i]]; }
    const re = new Int32Array(m0 + 1); let c2 = 0; for (let i = 0; i < n; i++) { const k = lab[i]; if (!k) continue; if (!re[k]) re[k] = ++c2; lab[i] = re[k]; } seeds.length = c2; }
  { // terminal-coloured metal stuck to the wall is terminal, not strand (strands bulged into the terminal at the cavity tips)
    const dT = edt2(term, W, H, 1), lim = (LIMF * rS) ** 2, ct = new Map(), ca = new Map(); for (let i = 0; i < n; i++) if (lab[i]) { ca.set(lab[i], (ca.get(lab[i]) || 0) + 1); if (cT[i]) ct.set(lab[i], (ct.get(lab[i]) || 0) + 1); }
    const bulge = k => (ct.get(k) || 0) < 0.4 * (ca.get(k) || 1); // a strand mostly of terminal colour is a real strand (copper-on-copper): leave it
    for (let i = 0; i < n; i++) if (wire[i] && cT[i] && dT[i] <= lim && bulge(lab[i])) { wire[i] = 0; lab[i] = 0; cav[i] = 0; nW--; nC--; }
    // crumbs cut off from their strand by that step: keep only the biggest piece of each strand
    const { lab: pl, n: pn, sizes: psz } = ccLabel(wire, W, H), best = new Map(); for (let i = 0; i < n; i++) if (pl[i]) { const k = lab[i], b = best.get(k); if (b === undefined || psz[pl[i]] > psz[b]) best.set(k, pl[i]); }
    for (let i = 0; i < n; i++) if (pl[i] && best.get(lab[i]) !== pl[i] && psz[pl[i]] < 0.15 * Math.PI * rS * rS) { wire[i] = 0; lab[i] = 0; cav[i] = 0; nW--; nC--; } }
  const ns = seeds.length, adj = Array.from({ length: ns + 1 }, () => new Set()), area = new Float64Array(ns + 1);
  for (let i = 0; i < n; i++) { const k = lab[i]; if (!k) continue; area[k]++; const x = i % W; if (x < W - 1 && lab[i + 1] && lab[i + 1] !== k) { adj[k].add(lab[i + 1]); adj[lab[i + 1]].add(k); } if (i + W < n && lab[i + W] && lab[i + W] !== k) { adj[k].add(lab[i + W]); adj[lab[i + W]].add(k); } }
  const colour = new Int8Array(ns + 1).fill(-1), order = [...Array(ns).keys()].map(k => k + 1).sort((p, q) => adj[q].size - adj[p].size);
  for (const k of order) { const used = new Set([...adj[k]].map(j => colour[j])); let cc = 0; while (used.has(cc)) cc++; colour[k] = cc; }
  const um2 = (f / pxum) ** 2, sAreas = []; for (let k = 1; k <= ns; k++) sAreas.push(area[k] * um2);
  return { grey: Ls, kind: 'crimp', W, H, f, PX, pxumOrig: pxum, cav, voidM, wire, term, lab, colour, nStrands: ns, voidPct: nC ? 100 * nV / nC : 0, cavityUm2: nC * um2, voidUm2: nV * um2, wireUm2: nW * um2, strandAreas: sAreas,
    termUm2: term.reduce((a, b) => a + b, 0) * um2, b: [], thick: [], xUm: new Float64Array(0) };
}

const CRIMP_COL = [0x00aaff, 0xffc800, 0xa05aff, 0x00dc78, 0xff78c8, 0xc8c8c8];
function crimpOverlay(r, src, mode) { // ARGB-free Int32 image at work resolution (r.W × r.H): voids red, strands in alternating colours (mode 'strands') or one colour
  const o = new Int32Array(r.W * r.H), cp = r.f > 1 ? downsample(src, r.f) : src;
  for (let i = 0; i < o.length; i++) { let c = cp.px[i] & 0xffffff;
    if (r.voidM[i]) c = 0xff2020; else if (r.lab[i]) { const k = mode === 'one' ? 0x00aaff : CRIMP_COL[r.colour[r.lab[i]] % CRIMP_COL.length]; c = mix(c, k, 0.62); }
    o[i] = c; } return { w: r.W, h: r.H, px: o }; }
function crimpMask(r) { const o = new Int32Array(r.W * r.H); for (let i = 0; i < o.length; i++) o[i] = r.voidM[i] ? 0xffffff : r.cav[i] ? 0x606060 : 0; return { w: r.W, h: r.H, px: o }; } // void white, rest of the crimp grey, outside black
function mix(c, k, t) { const r = ((c >> 16) & 255) * (1 - t) + ((k >> 16) & 255) * t, g = ((c >> 8) & 255) * (1 - t) + ((k >> 8) & 255) * t, b = (c & 255) * (1 - t) + (k & 255) * t; return (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b); }

function pack(r) { const a = r.strandAreas, n = a.length, mean = n ? a.reduce((p, q) => p + q, 0) / n : 0, sd = n > 1 ? Math.sqrt(a.reduce((p, q) => p + (q - mean) ** 2, 0) / (n - 1)) : 0;
  return { kind: 'crimp', W: r.W, H: r.H, f: r.f, PX: r.PX, pxumOrig: r.pxumOrig, b: [], placeholder: [], thick: [], xUm: [], cont: null, weak: null,
    crimp: { voidPct: r.voidPct, compactPct: r.cavityUm2 ? 100 * r.wireUm2 / r.cavityUm2 : 0, cavityUm2: r.cavityUm2, wireUm2: r.wireUm2, voidUm2: r.voidUm2, termUm2: r.termUm2, nStrands: r.nStrands, strandMeanUm2: mean, strandSdUm2: sd, strandAreas: a } }; }
function pctS(v, q) { const s = new Float32Array(Math.ceil(v.length / 100)); for (let i = 0, j = 0; i < v.length && j < s.length; i += 100, j++) s[j] = v[i]; s.sort(); return s[Math.floor(q * (s.length - 1))]; }
function render(r, view, work) { // views: phase/blend = strand + void overlay, false = false colour (voids white), voidmask = export mask
  if (view === 'voidmask') return crimpMask(r);
  if (view === 'false') { const img = greyWindow(r.grey, r.W, r.H, pctS(r.grey, 0.02), pctS(r.grey, 0.98), false, 1); for (let i = 0; i < img.px.length; i++) if (r.voidM[i]) img.px[i] = 0xffffff; return img; }
  return crimpOverlay(r, work); }
IMC.registerDomain({ id: 'crimp', name: 'Crimp', note: 'Crimped terminal + wire: void rate, strands', detect: true, version: 1,
  stacks: [stackCrimp()], // the read-only profile shown in Set up for this domain
  analyse: (work, pxum, m) => analyseCrimp(work, pxum, m && m.opt), pack, render,
  api: { setLimF: v => { LIMF = v; }, analyseCrimp, crimpOverlay, crimpMask, stackCrimp, CRIMP_COL } });
})(typeof IMC !== 'undefined' ? IMC : typeof self !== 'undefined' && self.IMC ? self.IMC : require('../../core.js'));
