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

// Strands made of the same metal as the terminal (copper wire in a copper terminal): colour cannot tell them apart, but each strand
// is outlined by its thin plating (tin, silver…). A strand = a piece of terminal-coloured metal closed by its plating line; the terminal
// is the piece that carries on beyond the neighbourhood of the cavity. Changes d.wire, d.voidM and d.cav; returns { lab, count } or null.
function platedStrands(d) {
  const { W, H, A, B, metal, cT, cS, cav, voidM, wire } = d, n = W * H, a1 = blur(A, W, H, 0.7), b1 = blur(B, W, H, 0.7);
  const mean = (v, m) => { let s = 0, c = 0; for (let i = 0; i < n; i++) if (m[i]) { s += v[i]; c++; } return c ? s / c : 0; };
  let ua = mean(a1, cS) - mean(a1, cT), ub = mean(b1, cS) - mean(b1, cT); const un = Math.hypot(ua, ub) || 1; ua /= un; ub /= un;
  // plating strength = shift from the local metal colour towards the plating colour (local mean: stitched tiles and uneven light)
  const cf = Float32Array.from(cT), S = 12, wm = blur(cf, W, H, S), local = v => { const t = new Float32Array(n); for (let i = 0; i < n; i++) t[i] = v[i] * cT[i]; const u = blur(t, W, H, S); for (let i = 0; i < n; i++) u[i] = wm[i] > 1e-3 ? u[i] / wm[i] : v[i]; return u; }, la = local(a1), lb = local(b1);
  const ps = new Float32Array(n); for (let i = 0; i < n; i++) if (metal[i]) ps[i] = ua * (a1[i] - la[i]) + ub * (b1[i] - lb[i]);
  const vals = []; for (let i = 0; i < n; i++) if (wire[i]) vals.push(ps[i]); if (vals.length < 100) return null;
  const t = otsuR(vals, 0, pctOf(Float32Array.from(vals), null, 0.99)), bare = m => { const o = new Uint8Array(n); for (let i = 0; i < n; i++) o[i] = m[i] && metal[i] && ps[i] < t ? 1 : 0; return o; };
  const pieces = (m, e) => { const c = ccLabel(mErode(m, W, H, e), W, H), dist = edt2(m, W, H, 0), r = new Float32Array(c.n + 1); for (let i = 0; i < n; i++) if (c.lab[i]) r[c.lab[i]] = Math.max(r[c.lab[i]], Math.sqrt(dist[i])); return { ...c, r }; };
  // strand radius: median inscribed radius (weighted by area, so that crumbs do not count) of the pieces already inside the cavity
  const p0 = pieces(bare(wire), 1.5), ord = [...Array(p0.n).keys()].map(k => k + 1).sort((p, q) => p0.r[p] - p0.r[q]); if (!ord.length) return null;
  let tot = 0, acc = 0, R = 3; for (const k of ord) tot += p0.sizes[k]; for (const k of ord) { acc += p0.sizes[k]; if (acc >= tot / 2) { R = p0.r[k]; break; } }
  if (R < 4) return null;
  const zone = mDilate(cav, W, H, 3 * R), bz = bare(zone), e = Math.max(1.5, 0.25 * R), pc = pieces(bz, e), rim = mErode(zone, W, H, 2), open = new Uint8Array(pc.n + 1);
  for (let i = 0; i < n; i++) if (pc.lab[i] && !rim[i]) open[pc.lab[i]] = 1; // reaches the edge of the zone = terminal
  const keep = new Int32Array(pc.n + 1); let count = 0; for (let k = 1; k <= pc.n; k++) if (!open[k] && pc.r[k] > 0.5 * R && pc.r[k] < 1.6 * R) keep[k] = ++count;
  // grow each strand back over the bare metal, then over its own plating (a plating line is a few pixels wide: thicker tin is not strand)
  let lab = new Int32Array(n); for (let i = 0; i < n; i++) lab[i] = keep[pc.lab[i]];
  const grow = (steps, ok, from = 0) => { for (let s = 0; s < steps; s++) { const nx = lab.slice(); for (let i = 0; i < n; i++) { if (lab[i] || !ok(i)) continue; const x = i % W, l = x > 0, r = x < W - 1, u = i >= W, v = i + W < n; // only labels > from grow
        const near = [l ? i - 1 : -1, r ? i + 1 : -1, u ? i - W : -1, v ? i + W : -1]; if (s & 1) near.push(l && u ? i - W - 1 : -1, r && u ? i - W + 1 : -1, l && v ? i + W - 1 : -1, r && v ? i + W + 1 : -1); // every other step also diagonally: rounder growth
        for (const q of near) if (q >= 0 && lab[q] > from) { nx[i] = lab[q]; break; } } lab = nx; } };
  grow(Math.ceil(e) + 1, i => bz[i]);
  // a strand whose plating is worn away in places is still joined to the terminal: cut the wider gaps too, and keep a piece only if
  // most of its outline (70 %) is plating, void or another strand
  for (const f2 of [0.4, 0.55, 0.7]) { const e2 = f2 * R, rest = new Uint8Array(n); for (let i = 0; i < n; i++) rest[i] = bz[i] && !lab[i] ? 1 : 0;
    const p2 = pieces(rest, e2), op = new Uint8Array(p2.n + 1), id = new Int32Array(p2.n + 1), from = count; for (let i = 0; i < n; i++) if (p2.lab[i] && !rim[i]) op[p2.lab[i]] = 1;
    for (let k = 1; k <= p2.n; k++) if (!op[k] && p2.r[k] > 0.6 * R && p2.r[k] < 1.6 * R) id[k] = ++count;
    if (count === from) continue; lab = lab.slice(); for (let i = 0; i < n; i++) if (id[p2.lab[i]]) lab[i] = id[p2.lab[i]];
    grow(Math.ceil(e2) + 1, i => rest[i], from);
    const edge = new Int32Array(count + 1), loose = new Int32Array(count + 1), ar = new Int32Array(count + 1), to = new Int32Array(count + 1);
    for (let i = 0; i < n; i++) { const k = lab[i]; if (k <= from) continue; ar[k]++; const x = i % W; for (const q of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i >= W ? i - W : -1, i + W < n ? i + W : -1]) if (q >= 0 && lab[q] !== k) { edge[k]++; if (rest[q] && !lab[q]) loose[k]++; } }
    let c2 = from; for (let k = from + 1; k <= count; k++) if (loose[k] < 0.3 * edge[k] && ar[k] > 0.4 * Math.PI * R * R && ar[k] < 2.5 * Math.PI * R * R) to[k] = ++c2;
    for (let i = 0; i < n; i++) if (lab[i] > from) lab[i] = to[lab[i]]; count = c2; }
  if (count < 2) return null;
  grow(3, i => metal[i] && !bz[i]);
  // dark specks (scratches, pits) wholly inside one strand belong to it; the other dark pixels of the cavity are void
  const dark = new Uint8Array(n); for (let i = 0; i < n; i++) dark[i] = zone[i] && !metal[i] && !lab[i] ? 1 : 0;
  const dk = ccLabel(dark, W, H), only = new Int32Array(dk.n + 1), inCav = new Uint8Array(dk.n + 1);
  for (let i = 0; i < n; i++) { const k = dk.lab[i]; if (!k) continue; if (voidM[i]) inCav[k] = 1; const x = i % W; for (const q of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i >= W ? i - W : -1, i + W < n ? i + W : -1]) { if (q < 0 || dark[q]) continue; const v = lab[q] || -1; only[k] = only[k] === 0 || only[k] === v ? v : -1; } }
  for (let i = 0; i < n; i++) { const k = dk.lab[i]; if (k && only[k] > 0) lab[i] = only[k]; wire[i] = lab[i] ? 1 : 0; voidM[i] = !lab[i] && voidM[i] ? 1 : 0; cav[i] = wire[i] || voidM[i] ? 1 : 0; }
  return { lab, count, edge: ps, t };
}

function analyseCrimp(src, pxum, opt) {
  opt = opt || {}; const f = Math.max(1, Math.round(Math.max(src.w, src.h) / 1300)), cp = f > 1 ? downsample(src, f) : { w: src.w, h: src.h, px: src.px }, W = cp.w, H = cp.h, n = W * H, PX = pxum / f;
  const { L, A, B } = labImage(cp.px), green = new Uint8Array(n);
  for (let i = 0; i < n; i++) { const c = cp.px[i], r = (c >> 16) & 255, g = (c >> 8) & 255, b = c & 255; green[i] = g > r + 40 && g > b + 40 ? 1 : 0; }
  const greenD = mDilate(green, W, H, 3), Ls = blur(L, W, H, 1), As = blur(A, W, H, 1.5), Bs = blur(B, W, H, 1.5);
  const lv = []; for (let i = 0; i < n; i += 3) if (!greenD[i]) lv.push(Ls[i]); const tL = (opt.tL > 0 ? opt.tL : otsuR(lv, 0, 100)) + (opt.dL || 0);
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
  // same metal for wire and terminal? then the wire found so far is mostly terminal-coloured
  let lab = null, ns = 0, nWT = 0, edge = null, tEdge = 0; for (let i = 0; i < n; i++) if (wire[i] && cT[i]) nWT++;
  const plated = nWT > 0.5 * nW ? platedStrands({ W, H, A, B, metal, cT, cS, cav, voidM, wire }) : null;
  if (plated) { lab = plated.lab; ns = plated.count; edge = plated.edge; tEdge = plated.t; nC = nV = nW = 0; for (let i = 0; i < n; i++) { if (cav[i]) nC++; if (voidM[i]) nV++; if (wire[i]) { nW++; term[i] = 0; } } }
  else {
  // strands: the borders between strands are thin bright, less coloured lines. Border strength = brightness up + colour (a*, b* toward the strand colour) down,
  // in units of the spread inside the wire; core = wire minus borders; seeds = peaks of the distance map of the core; flooding follows the border lines.
  // border strength = colour distance (L*, a*, b*) to the local mean colour of the strand around it (top-hat), so bright and dark borders both count and speckle is smoothed
  const Lf = blur(L, W, H, 1), Af = blur(A, W, H, 1), Bf = blur(B, W, H, 1), Rb = Math.max(2, 0.35 * rS), wf = Float32Array.from(wire), wb = blur(wf, W, H, Rb), wmean = a => { const t = new Float32Array(n); for (let i = 0; i < n; i++) t[i] = a[i] * wire[i]; const u = blur(t, W, H, Rb); for (let i = 0; i < n; i++) u[i] = wb[i] > 1e-3 ? u[i] / wb[i] : a[i]; return u; }, Lb = wmean(Lf), Ab = wmean(Af), Bb = wmean(Bf); // mean of the wire only
  const bs = new Float32Array(n); for (let i = 0; i < n; i++) if (wire[i]) bs[i] = Math.hypot(Lf[i] - Lb[i], 1.5 * (Af[i] - Ab[i]), 1.5 * (Bf[i] - Bb[i]));
  const bv = []; for (let i = 0; i < n; i += 2) if (wire[i]) bv.push(bs[i]); const bS = Float32Array.from(bv).sort(), tB = Math.max(otsuR(bv, 0, bS[Math.floor(0.995 * (bS.length - 1))]), bS[Math.floor(0.5 * (bS.length - 1))]); edge = bs; tEdge = tB;
  let core = new Uint8Array(n); for (let i = 0; i < n; i++) core[i] = wire[i] && bs[i] < tB ? 1 : 0; core = mOpen(core, W, H, 1);
  // seeds = every peak of the distance map of the core: on purpose too many, so that a border with gaps still has a seed on each side
  const dC = edt2(core, W, H, 0); for (let i = 0; i < n; i++) dC[i] = Math.sqrt(dC[i]); const rr = Math.max(2, pctOf(dC, core, 0.98)); // inscribed radius of a strand
  const pk = [], sp = Math.max(2, 0.4 * rr); for (let i = 0; i < n; i++) if (core[i] && dC[i] > 0.2 * rr) pk.push(i); pk.sort((p, q) => dC[q] - dC[p]);
  const taken = new Uint8Array(n), pts = []; for (const p of pk) { if (taken[p]) continue; pts.push(p); const x0 = p % W, y0 = (p - x0) / W, R2 = Math.ceil(sp); for (let y = Math.max(0, y0 - R2); y <= Math.min(H - 1, y0 + R2); y++) for (let x = Math.max(0, x0 - R2); x <= Math.min(W - 1, x0 + R2); x++) if ((x - x0) ** 2 + (y - y0) ** 2 <= sp * sp) taken[y * W + x] = 1; }
  lab = new Int32Array(n); const heap = []; const hpush = (p, k) => { heap.push([p, k]); let i = heap.length - 1; while (i > 0) { const j = (i - 1) >> 1; if (heap[j][0] <= heap[i][0]) break; [heap[i], heap[j]] = [heap[j], heap[i]]; i = j; } };
  const hpop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[i], heap[m]] = [heap[m], heap[i]]; i = m; } } return top; };
  const pr = i => bs[i]; pts.forEach((p, t) => { lab[p] = t + 1; hpush(pr(p), p); }); // the floods meet on the border lines
  while (heap.length) { const [, p] = hpop(), x = p % W, y = (p - x) / W, k = lab[p]; for (const q of [x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1, y > 0 ? p - W : -1, y < H - 1 ? p + W : -1]) if (q >= 0 && wire[q] && !lab[q]) { lab[q] = k; hpush(pr(q), q); } }
  { // join the pieces that no border line separates, weakest limit first: strength of a limit = median border strength along it (gaps in a real border do not matter)
    const m0 = pts.length, ar = new Float64Array(m0 + 1), bd = Array.from({ length: m0 + 1 }, () => new Map()), live = new Uint8Array(m0 + 1).fill(1), joins = []; // joins = [strength, a, b], the whole sequence
    for (let i = 0; i < n; i++) { const k = lab[i]; if (!k) continue; ar[k]++; const x = i % W; for (const q of [x < W - 1 ? i + 1 : -1, i + W < n ? i + W : -1]) { const o = q >= 0 ? lab[q] : 0; if (!o || o === k) continue; const v = Math.max(bs[i], bs[q]); if (!bd[k].has(o)) { const l = []; bd[k].set(o, l); bd[o].set(k, l); } bd[k].get(o).push(v); } }
    const med = l => { const t = l.slice().sort((p, q) => p - q); return t[t.length >> 1]; }, full = Math.PI * rr * rr, ar0 = ar.slice(), str = Array.from({ length: m0 + 1 }, () => new Map()); for (let k = 1; k <= m0; k++) for (const [o, l] of bd[k]) if (o > k) { const v = med(l); str[k].set(o, v); str[o].set(k, v); }
    for (;;) { let bv = Infinity, a = 0, b = 0; for (let k = 1; k <= m0; k++) if (live[k]) for (const [o, v] of str[k]) if (o > k) { const small = Math.min(ar[k], ar[o]) < 0.25 * full, w = small ? 0.3 * v : v; if (w < bv) { bv = w; a = k; b = o; } } // crumbs merge more easily
      if (!a) break; joins.push([bv, a, b]);
      live[b] = 0; ar[a] += ar[b]; for (const [o, l] of bd[b]) { bd[o].delete(b); str[o].delete(b); if (o === a) continue; const m = bd[a].has(o) ? bd[a].get(o).concat(l) : l, v = med(m); bd[a].set(o, m); bd[o].set(a, m); str[a].set(o, v); str[o].set(a, v); } bd[b].clear(); str[b].clear(); }
    // where to stop: the biggest jump in strength (from 'noise inside a strand' to 'real border'), looked for among 2 pieces or more, up to a generous count from the strand size
    let nW1 = 0; for (let k = 1; k <= m0; k++) if (live[k]) nW1 += ar[k]; const nE = nW1 / (1.15 * full), J = joins.length; let top = 0, stop = -1, jump = 1.1;
    // strands of one wire have about the same area: states where the pieces (crumbs aside) are regular come first, the others only count when there is none
    const now = ar0.slice(), regular = () => { const v = [...now].filter(a => a > 0).sort((p, q) => q - p); let all = 0, acc = 0, typ = v[0]; for (const a of v) all += a; for (const a of v) { acc += a; if (acc >= all / 2) { typ = a; break; } } const w = v.filter(a => a >= 0.3 * typ), m = w.reduce((p, q) => p + q, 0) / w.length; return w.length > 1 && Math.sqrt(w.reduce((p, q) => p + (q - m) ** 2, 0) / w.length) < 0.2 * m; };
    let reg = false; for (let t = 0; t < J; t++) { const left = m0 - t, v = joins[t][0]; if (top > 0 && left >= 2 && left <= 1.6 * nE && v / top > 1.05) { const e = regular(); if (e === reg ? v / top > jump : e) { reg = e; jump = v / top; stop = t; } } top = Math.max(top, v); now[joins[t][1]] += now[joins[t][2]]; now[joins[t][2]] = 0; }
    if (stop < 0) { stop = joins.findIndex(q => q[0] >= 0.7 * tB); if (stop < 0) stop = J; }
    const skip = new Set(), to = new Int32Array(m0 + 1).map((_, k) => k); for (let t = 0; t < stop; t++) to[joins[t][2]] = joins[t][1];
    // the strands of a wire have about the same area: what stays far below the median is a cut-off piece, joined across its weakest limit
    const root = k => { while (to[k] !== k) k = to[k]; return k; };
    for (;;) { const sum = new Map(); for (let i = 0; i < n; i++) if (lab[i]) { const k = root(lab[i]); sum.set(k, (sum.get(k) || 0) + 1); } const sz = [...sum.values()].sort((p, q) => p - q), m = sz[sz.length >> 1]; let lo = 0; for (const [k, v] of sum) if (v < 0.45 * m && !skip.has(k) && (!lo || v < sum.get(lo))) lo = k; if (!lo) break;
      const lim = new Map(); for (let i = 0; i < n; i++) { if (!lab[i]) continue; const k = root(lab[i]), x = i % W; for (const q of [x < W - 1 ? i + 1 : -1, i + W < n ? i + W : -1]) { if (q < 0 || !lab[q]) continue; const o = root(lab[q]); if (o === k || (o !== lo && k !== lo)) continue; const t = o === lo ? k : o; if (!lim.has(t)) lim.set(t, []); lim.get(t).push(Math.max(bs[i], bs[q])); } }
      let best = 0, bv = Infinity; for (const [o, l] of lim) { const v = med(l); if (l.length >= 3 && v < bv) { bv = v; best = o; } } if (best) to[lo] = best; else skip.add(lo); }
    const re = new Int32Array(m0 + 1); ns = 0; for (let i = 0; i < n; i++) if (lab[i]) { const k = root(lab[i]); if (!re[k]) re[k] = ++ns; lab[i] = re[k]; } }
  { // terminal-coloured metal stuck to the wall is terminal, not strand (strands bulged into the terminal at the cavity tips)
    const dT = edt2(term, W, H, 1), lim = (LIMF * rS) ** 2, ct = new Map(), ca = new Map(); for (let i = 0; i < n; i++) if (lab[i]) { ca.set(lab[i], (ca.get(lab[i]) || 0) + 1); if (cT[i]) ct.set(lab[i], (ct.get(lab[i]) || 0) + 1); }
    const bulge = k => (ct.get(k) || 0) < 0.4 * (ca.get(k) || 1); // a strand mostly of terminal colour is a real strand (copper-on-copper): leave it
    for (let i = 0; i < n; i++) if (wire[i] && cT[i] && dT[i] <= lim && bulge(lab[i])) { wire[i] = 0; lab[i] = 0; cav[i] = 0; nW--; nC--; }
    // crumbs cut off from their strand by that step: keep only the biggest piece of each strand
    const { lab: pl, n: pn, sizes: psz } = ccLabel(wire, W, H), best = new Map(); for (let i = 0; i < n; i++) if (pl[i]) { const k = lab[i], b = best.get(k); if (b === undefined || psz[pl[i]] > psz[b]) best.set(k, pl[i]); }
    for (let i = 0; i < n; i++) if (pl[i] && best.get(lab[i]) !== pl[i] && psz[pl[i]] < 0.15 * Math.PI * rS * rS) { wire[i] = 0; lab[i] = 0; cav[i] = 0; nW--; nC--; } }
  }
  { // the crimp is one region: pores of the terminal picked up around it are not voids of the crimp; ragged edge pixels of the wall are not strand
    const op = plated ? null : mOpen(cav, W, H, 3), keepC = new Uint8Array(n); for (let i = 0; i < n; i++) keepC[i] = cav[i] && (!op || op[i] || voidM[i]) ? 1 : 0;
    const one = largestCC(keepC, W, H); nC = nV = nW = 0; for (let i = 0; i < n; i++) { if (!one[i]) { cav[i] = 0; voidM[i] = 0; wire[i] = 0; lab[i] = 0; } else { nC++; if (voidM[i]) nV++; else nW++; } } }
  return measure({ grey: Ls, kind: 'crimp', plated: !!plated, W, H, f, PX, pxumOrig: pxum, cav, voidM, wire, term, metal, lab, edge, tEdge, b: [], thick: [], xUm: new Float64Array(0) });
}

// numbers strands 1..n, colours neighbours differently and computes every value shown, from the masks and the labels
function measure(r) {
  const { W, H, lab, cav, voidM, wire, term } = r, n = W * H, re = new Map(); for (let i = 0; i < n; i++) if (lab[i]) { let k = re.get(lab[i]); if (!k) re.set(lab[i], k = re.size + 1); lab[i] = k; }
  const ns = re.size, adj = Array.from({ length: ns + 1 }, () => new Set()), area = new Float64Array(ns + 1); let nC = 0, nV = 0, nW = 0, nT = 0;
  for (let i = 0; i < n; i++) { if (cav[i]) nC++; if (voidM[i]) nV++; if (wire[i]) nW++; if (term[i]) nT++; const k = lab[i]; if (!k) continue; area[k]++; const x = i % W; if (x < W - 1 && lab[i + 1] && lab[i + 1] !== k) { adj[k].add(lab[i + 1]); adj[lab[i + 1]].add(k); } if (i + W < n && lab[i + W] && lab[i + W] !== k) { adj[k].add(lab[i + W]); adj[lab[i + W]].add(k); } }
  const colour = new Int8Array(ns + 1).fill(-1), order = [...Array(ns).keys()].map(k => k + 1).sort((p, q) => adj[q].size - adj[p].size);
  for (const k of order) { const used = new Set([...adj[k]].map(j => colour[j])); let cc = 0; while (used.has(cc)) cc++; colour[k] = cc; }
  const um2 = (r.f / r.pxumOrig) ** 2, sAreas = []; for (let k = 1; k <= ns; k++) sAreas.push(area[k] * um2);
  return Object.assign(r, { colour, nStrands: ns, voidPct: nC ? 100 * nV / nC : 0, cavityUm2: nC * um2, voidUm2: nV * um2, wireUm2: nW * um2, strandAreas: sAreas, termUm2: nT * um2, relabel: re });
}

// Strands marked by hand (Pick strand tool). marks = [{ tool: 'strand', not: bool, xs, ys }] in image pixels, applied in order on a copy of the automatic result:
// a click on a strand confirms it; two marks in one cell split it; a stroke over several cells joins them; a click on metal that has no strand adds one; not = this is not a strand.
function applyMarks(base, marks) {
  const r = Object.assign({}, base); for (const k of ['lab', 'cav', 'voidM', 'wire', 'term']) r[k] = base[k].slice();
  const { W, H, f, lab, cav, voidM, wire, term, metal, edge, tEdge } = r, n = W * H, seeds = new Map(), did = { split: 0, joined: 0, added: 0, removed: 0, ignored: 0 };
  let next = base.nStrands; const ar = new Map(); for (let i = 0; i < n; i++) if (lab[i]) ar.set(lab[i], (ar.get(lab[i]) || 0) + 1);
  const srt = [...ar.values()].sort((p, q) => p - q), typ = srt.length ? srt[srt.length >> 1] : 200, R = Math.sqrt(typ / Math.PI);
  const nb = p => { const x = p % W; return [x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1, p >= W ? p - W : -1, p + W < n ? p + W : -1]; };
  const path = m => { const out = new Set(), P = m.xs.map((x, i) => [x / f, m.ys[i] / f]); P.forEach((q, i) => { const a = i ? P[i - 1] : q, N = Math.max(1, Math.ceil(2 * Math.hypot(q[0] - a[0], q[1] - a[1]))); for (let t = 0; t <= N; t++) { const x = Math.floor(a[0] + (q[0] - a[0]) * t / N), y = Math.floor(a[1] + (q[1] - a[1]) * t / N); if (x >= 0 && y >= 0 && x < W && y < H) out.add(y * W + x); } }); return [...out]; };
  for (const m of marks) { const pts = path(m), hits = new Map(); for (const p of pts) if (lab[p]) hits.set(lab[p], (hits.get(lab[p]) || 0) + 1);
    const all = [...hits.keys()], on = pts.length === 1 ? all : all.filter(k => hits.get(k) >= Math.max(3, 0.1 * pts.length)); // a stroke that only grazes a neighbour does not join it
    if (m.not) { if (!on.length) { did.ignored++; continue; } for (const k of on) { did.removed++; seeds.delete(k); for (let i = 0; i < n; i++) if (lab[i] === k) { lab[i] = 0; wire[i] = 0; cav[i] = 0; term[i] = 1; } } continue; }
    if (on.length > 1) { const k0 = on[0], set = new Set(on); for (let i = 0; i < n; i++) if (set.has(lab[i])) lab[i] = k0; on.forEach(k => seeds.delete(k)); seeds.set(k0, [pts]); did.joined++; continue; }
    if (on.length === 1) { const k = on[0], inside = pts.filter(p => lab[p] === k), sd = (seeds.get(k) || []).concat([inside]);
      if (sd.length === 1) { seeds.set(k, sd); continue; }
      // split: flood the cell from every mark, the floods meet on the strongest border line
      const own = new Int32Array(n), q = [], push = (c, p) => { let i = q.length; q.push([c, p]); while (i > 0) { const j = (i - 1) >> 1; if (q[j][0] <= q[i][0]) break; [q[i], q[j]] = [q[j], q[i]]; i = j; } }, pop = () => { const t = q[0], l = q.pop(); if (q.length) { q[0] = l; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= q.length) break; if (c + 1 < q.length && q[c + 1][0] < q[c][0]) c++; if (q[c][0] >= q[i][0]) break; [q[i], q[c]] = [q[c], q[i]]; i = c; } } return t; };
      const dist = new Float32Array(n).fill(Infinity), ids = sd.map((_, i) => i ? ++next : k); sd.forEach((ps, i) => { for (const p of ps) if (!own[p]) { own[p] = ids[i]; dist[p] = 0; push(0, p); } });
      const cost = p => 1 + 25 * Math.max(0, edge[p]) / (tEdge || 1) * (edge[p] > 0.6 * tEdge ? 1 : 0.02); // path length, crossing a border line is expensive
      while (q.length) { const [d, p] = pop(); if (d > dist[p]) continue; for (const o of nb(p)) if (o >= 0 && lab[o] === k) { const e = d + cost(o); if (e < dist[o]) { dist[o] = e; own[o] = own[p]; push(e, o); } } }
      for (let i = 0; i < n; i++) if (own[i]) lab[i] = own[i]; sd.forEach((ps, i) => seeds.set(ids[i], [ps])); did.split++; continue; }
    // no strand here: add one on the metal around the mark, closed by its border line, otherwise a disc of the usual strand size
    const c = pts[pts.length >> 1]; if (c === undefined || !metal[c] || lab[c]) { did.ignored++; continue; }
    const cx = c % W, cy = (c - cx) / W, near = rad => { const o = new Uint8Array(n); for (let y = Math.max(0, Math.floor(cy - rad)); y <= Math.min(H - 1, cy + rad); y++) for (let x = Math.max(0, Math.floor(cx - rad)); x <= Math.min(W - 1, cx + rad); x++) if ((x - cx) ** 2 + (y - cy) ** 2 <= rad * rad) o[y * W + x] = 1; return o; };
    const zone = near(2.2 * R), free = new Uint8Array(n); for (let i = 0; i < n; i++) free[i] = zone[i] && metal[i] && !lab[i] && !(edge[i] >= tEdge) ? 1 : 0;
    let got = null; for (const e of [0.15 * R, 0.3 * R, 0.45 * R, 0.6 * R]) { const { lab: cl, n: cn } = ccLabel(mErode(free, W, H, e), W, H); if (!cn) break; let b = 0, bd = Infinity; for (let i = 0; i < n; i++) if (cl[i]) { const d = ((i % W) - cx) ** 2 + (((i - i % W) / W) - cy) ** 2; if (d < bd) { bd = d; b = cl[i]; } } if (bd > (0.6 * R) ** 2) break;
      const g = mDilate(cl.map(v => v === b ? 1 : 0), W, H, e + 1.5); let a = 0; for (let i = 0; i < n; i++) { g[i] = g[i] && metal[i] && !lab[i] ? 1 : 0; a += g[i]; } if (a >= 0.35 * typ && a <= 1.5 * typ) { got = g; break; } }
    if (!got) { got = near(R); for (let i = 0; i < n; i++) got[i] = got[i] && metal[i] && !lab[i] ? 1 : 0; }
    const id = ++next; for (let i = 0; i < n; i++) if (got[i]) { lab[i] = id; wire[i] = 1; cav[i] = 1; term[i] = 0; voidM[i] = 0; } seeds.set(id, [pts]); did.added++; }
  measure(r); r.marked = seeds.size; r.markLog = did; return r;
}
// when the cavity does not come out closed, small shifts of the metal threshold are tried; the result then says so
function robust(work, pxum, opt) { let err = null; for (const d of [0, 3, -3, 6, -6]) { try { const r = analyseCrimp(work, pxum, d ? Object.assign({}, opt, { dL: d }) : opt); r.dL = d; return r; } catch (e) { if (!/cavity/.test(e.message)) throw e; err = err || e; } } throw err; }
// reasons to look at the strand count: strands of one wire have about the same area, and borders need a few pixels
function doubts(r) { const a = r.strandAreas, n = a.length; if (!n) return ['no strand found']; const o = [], m = a.reduce((p, q) => p + q, 0) / n, cv = n > 1 ? Math.sqrt(a.reduce((p, q) => p + (q - m) ** 2, 0) / (n - 1)) / m : 0;
  if (n === 1) o.push('only one strand found'); if (cv > 0.2) o.push('strand areas differ by ' + Math.round(100 * cv) + ' % (SD)'); if (Math.sqrt(m / Math.PI) * r.PX < 12) o.push('strands too small in the image'); return o; }
const cache = new WeakMap(); // the automatic result of each image, so that a new mark does not run the whole detection again
function analyseMarked(work, pxum, m) { const opt = m && m.opt, marks = (m && m.corr || []).filter(c => c && c.tool === 'strand' && Array.isArray(c.xs) && c.xs.length); let c = cache.get(work);
  if (!c || c.pxum !== pxum || c.opt !== opt) { c = { pxum, opt, base: robust(work, pxum, opt) }; cache.set(work, c); }
  return marks.length ? applyMarks(c.base, marks) : c.base; }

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
    crimp: { voidPct: r.voidPct, compactPct: r.cavityUm2 ? 100 * r.wireUm2 / r.cavityUm2 : 0, cavityUm2: r.cavityUm2, wireUm2: r.wireUm2, voidUm2: r.voidUm2, termUm2: r.termUm2, nStrands: r.nStrands, strandMeanUm2: mean, strandSdUm2: sd, strandAreas: a, marked: r.marked || 0, markLog: r.markLog || null, dL: r.dL || 0, doubts: r.marked && r.marked === n ? [] : doubts(r) } }; }
function pctS(v, q) { const s = new Float32Array(Math.ceil(v.length / 100)); for (let i = 0, j = 0; i < v.length && j < s.length; i += 100, j++) s[j] = v[i]; s.sort(); return s[Math.floor(q * (s.length - 1))]; }
function render(r, view, work) { // views: phase/blend = strand + void overlay, false = false colour (voids white), voidmask = export mask
  if (view === 'voidmask') return crimpMask(r);
  if (view === 'false') { const img = greyWindow(r.grey, r.W, r.H, pctS(r.grey, 0.02), pctS(r.grey, 0.98), false, 1); for (let i = 0; i < img.px.length; i++) if (r.voidM[i]) img.px[i] = 0xffffff; return img; }
  return crimpOverlay(r, work); }
IMC.registerDomain({ id: 'crimp', name: 'Crimp', note: 'Crimped terminal + wire: void rate, strands', detect: true, version: 1,
  stacks: [stackCrimp()], // the read-only profile shown in Set up for this domain
  analyse: analyseMarked, pack, render,
  api: { setLimF: v => { LIMF = v; }, analyseCrimp, applyMarks, analyseMarked, doubts, crimpOverlay, crimpMask, stackCrimp, CRIMP_COL } });
})(typeof IMC !== 'undefined' ? IMC : typeof self !== 'undefined' && self.IMC ? self.IMC : require('../../core.js'));
