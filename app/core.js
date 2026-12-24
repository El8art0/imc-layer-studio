/* IMC layer detection, JavaScript port of the Fiji IMC Layer Panel 1.7 (IMCCore + StackEngine + StackConfig).
 * Images are {w, h, px} with px an Int32Array of 0xRRGGBB values. Runs in a Web Worker or in Node. */
(function (root) {
'use strict';
const BIG = 1e12;

// ------------------------------------------------------------------ small helpers
const clamp01 = t => t < 0 ? 0 : (t > 1 ? 1 : t);
const clampI = (v, lo, hi) => v < lo ? lo : (v > hi ? hi : v);
const jround = v => Math.floor(v + 0.5);            // Java Math.round
const trunc = v => (v < 0 ? Math.ceil(v) : Math.floor(v));
function median(v) { const s = Float64Array.from(v); s.sort(); return s[s.length >> 1]; }
function mean(v) { let s = 0; for (const a of v) s += a; return s / v.length; }
function mad(v) { const m = median(v); return 1.4826 * median(Array.from(v, a => Math.abs(a - m))); }
function stats(v) { // mean, sd, median, p10, p90, min, max
  const s = Float64Array.from(v); s.sort(); const n = s.length; if (!n) return [NaN, NaN, NaN, NaN, NaN, NaN, NaN];
  let m = 0; for (const a of v) m += a; m /= n; let q = 0; for (const a of v) q += (a - m) * (a - m);
  return [m, Math.sqrt(q / n), s[n >> 1], s[trunc(0.1 * n)], s[Math.min(n - 1, trunc(0.9 * n))], s[0], s[n - 1]];
}
// Mean with a 95 % interval that accounts for neighbouring columns being correlated. Integrated autocorrelation time
// tau = 1 + 2 * sum_{k>=1} rho_k, summed up to the first negative rho_k (lags <= n/3); n_eff = n / tau; half-width = t(0.975, n_eff - 1) * SD / sqrt(n_eff).
// (AR(1) from rho_1 alone is far too pessimistic on smooth profiles.) Within one field of view only.
function meanCI(v) { const a = Array.from(v).filter(Number.isFinite), n = a.length; if (n < 3) return null; let m = 0; for (const x of a) m += x; m /= n; let q = 0; for (const x of a) q += (x - m) ** 2;
  const sd = Math.sqrt(q / (n - 1)); let tau = 1; if (q > 0) for (let k = 1; k <= Math.floor(n / 3); k++) { let c = 0; for (let i = k; i < n; i++) c += (a[i] - m) * (a[i - k] - m); const r = c / q; if (r <= 0) break; tau += 2 * r; }
  const ne = Math.max(2, Math.min(n, n / tau)), df = ne - 1, t = 1.96 + 2.37 / df + 2.8 / (df * df);
  return { mean: m, half: t * sd / Math.sqrt(ne), nEff: ne, n, tau }; }
function medFilt(v, k) { const n = v.length, h = k >> 1, o = new Int32Array(n);
  for (let i = 0; i < n; i++) { const a = Math.max(0, i - h), b = Math.min(n - 1, i + h); const s = Array.prototype.slice.call(v, a, b + 1).sort((p, q) => p - q); o[i] = s[s.length >> 1]; } return o; }
function medFiltD(v, k) { const n = v.length, h = k >> 1, o = new Float64Array(n);
  for (let i = 0; i < n; i++) { const a = Math.max(0, i - h), b = Math.min(n - 1, i + h); const s = Float64Array.from(v.subarray ? v.subarray(a, b + 1) : v.slice(a, b + 1)); s.sort(); o[i] = s[s.length >> 1]; } return o; }
function boxMean(v, k) { const n = v.length, h = k >> 1, o = new Int32Array(n);
  for (let i = 0; i < n; i++) { const a = Math.max(0, i - h), b = Math.min(n - 1, i + h); let s = 0; for (let j = a; j <= b; j++) s += v[j]; o[i] = jround(s / (b - a + 1)); } return o; }
function otsu(v) {
  if (!v.length) return 0; let mn = Infinity, mx = -Infinity; for (const a of v) { if (a < mn) mn = a; if (a > mx) mx = a; }
  const nb = 256, wb = (mx - mn) / nb; if (wb === 0) return mn; const hs = new Float64Array(nb);
  for (const a of v) hs[Math.min(nb - 1, trunc((a - mn) / wb))]++;
  const tot = v.length; let sum = 0; for (let i = 0; i < nb; i++) sum += i * hs[i];
  let sB = 0, wB = 0, best = -1, bi = 0;
  for (let i = 0; i < nb; i++) { wB += hs[i]; if (wB === 0) continue; const wF = tot - wB; if (wF === 0) break;
    sB += i * hs[i]; const mB = sB / wB, mF = (sum - sB) / wF, bc = wB * wF * (mB - mF) * (mB - mF); if (bc > best) { best = bc; bi = i; } }
  return mn + (bi + 1) * wb;
}
function otsu3(v) {
  if (!v.length) return [80, 170]; let mn = Infinity, mx = -Infinity; for (const a of v) { if (a < mn) mn = a; if (a > mx) mx = a; }
  const nb = 128, wb = (mx - mn) / nb; const hs = new Float64Array(nb); for (const a of v) hs[Math.min(nb - 1, trunc((a - mn) / wb))]++;
  const P = new Float64Array(nb + 1), S = new Float64Array(nb + 1); for (let i = 0; i < nb; i++) { P[i + 1] = P[i] + hs[i]; S[i + 1] = S[i] + i * hs[i]; }
  let best = -1, t1 = 0, t2 = 0;
  for (let a = 1; a < nb - 1; a++) for (let b = a + 1; b < nb; b++) { let bc = 0, w;
    w = P[a]; if (w > 0) bc += S[a] * S[a] / w; w = P[b] - P[a]; if (w > 0) bc += (S[b] - S[a]) ** 2 / w; w = P[nb] - P[b]; if (w > 0) bc += (S[nb] - S[b]) ** 2 / w;
    if (bc > best) { best = bc; t1 = a; t2 = b; } }
  return [mn + t1 * wb, mn + t2 * wb];
}
/** Gaussian blur (edge pixels extended), like ImageJ GaussianBlur with accuracy 0.002. */
function blur(a, W, H, s) {
  if (s < 0.05) return Float32Array.from(a);
  const r = Math.ceil(s * Math.sqrt(-2 * Math.log(0.002))) + 1, k = new Float32Array(2 * r + 1); let ks = 0;
  for (let i = -r; i <= r; i++) { k[i + r] = Math.exp(-i * i / (2 * s * s)); ks += k[i + r]; } for (let i = 0; i < k.length; i++) k[i] /= ks;
  const t = new Float32Array(W * H), o = new Float32Array(W * H);
  for (let y = 0; y < H; y++) { const row = y * W; for (let x = 0; x < W; x++) { let v = 0; for (let i = -r; i <= r; i++) { const xx = x + i < 0 ? 0 : (x + i >= W ? W - 1 : x + i); v += k[i + r] * a[row + xx]; } t[row + x] = v; } }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let v = 0; for (let i = -r; i <= r; i++) { const yy = y + i < 0 ? 0 : (y + i >= H ? H - 1 : y + i); v += k[i + r] * t[yy * W + x]; } o[y * W + x] = v; }
  return o;
}
function colAvg(a, W, H, w) {   // horizontal running mean over w columns (clipped at the edges)
  const o = new Float32Array(W * H), h = w >> 1, c = new Float64Array(W + 1);
  for (let y = 0; y < H; y++) { const row = y * W; c[0] = 0; for (let x = 0; x < W; x++) c[x + 1] = c[x] + a[row + x];
    for (let x = 0; x < W; x++) { const x0 = Math.max(0, x - h), x1 = Math.min(W - 1, x + h); o[row + x] = (c[x1 + 1] - c[x0]) / (x1 - x0 + 1); } }
  return o;
}
function boxF(a, W, H, r) {   // square running mean, radius r
  const t = new Float32Array(W * H), o = new Float32Array(W * H), c = new Float64Array(Math.max(W, H) + 1);
  for (let y = 0; y < H; y++) { const row = y * W; c[0] = 0; for (let x = 0; x < W; x++) c[x + 1] = c[x] + a[row + x];
    for (let x = 0; x < W; x++) { const x0 = Math.max(0, x - r), x1 = Math.min(W - 1, x + r); t[row + x] = (c[x1 + 1] - c[x0]) / (x1 - x0 + 1); } }
  for (let x = 0; x < W; x++) { c[0] = 0; for (let y = 0; y < H; y++) c[y + 1] = c[y] + t[y * W + x];
    for (let y = 0; y < H; y++) { const y0 = Math.max(0, y - r), y1 = Math.min(H - 1, y + r); o[y * W + x] = (c[y1 + 1] - c[y0]) / (y1 - y0 + 1); } }
  return o;
}
function turbo(t) {
  const r = 0.13572138 + t * (4.61539260 + t * (-42.66032258 + t * (132.13108234 + t * (-152.94239396 + t * 59.28637943))));
  const g = 0.09140261 + t * (2.19418839 + t * (4.84296658 + t * (-14.18503333 + t * (4.27729857 + t * 2.82956604))));
  const b = 0.10667330 + t * (12.64194608 + t * (-60.58204836 + t * (110.36276771 + t * (-89.90310912 + t * 27.34824973))));
  return rgb(clamp01(r), clamp01(g), clamp01(b));
}
const rgb = (r, g, b) => (trunc(255 * r) << 16) | (trunc(255 * g) << 8) | trunc(255 * b);
function yAt(xv, yv, x) {
  for (let i = 0; i < xv.length - 1; i++) { const lo = Math.min(xv[i], xv[i + 1]), hi = Math.max(xv[i], xv[i + 1]);
    if (x >= lo && x <= hi) { if (xv[i + 1] === xv[i]) return yv[i]; return yv[i] + (yv[i + 1] - yv[i]) * (x - xv[i]) / (xv[i + 1] - xv[i]); } }
  return NaN;
}

/** Minimum-cost left-to-right path, y in [lo[x], hi[x]), |dy| <= maxStep per column, penalty sm*dy^2. */
function dpBand(W, H, lo, hi, maxStep, sm, cost) {
  let minLo = Infinity, maxHi = -Infinity;
  for (let x = 0; x < W; x++) { lo[x] = Math.max(0, lo[x]); hi[x] = Math.min(H, Math.max(hi[x], lo[x] + 1)); if (lo[x] < minLo) minLo = lo[x]; if (hi[x] > maxHi) maxHi = hi[x]; }
  const nb = maxHi - minLo; let prev = new Float64Array(nb).fill(BIG), cur = new Float64Array(nb); const back = new Int16Array(W * nb);
  for (let y = lo[0]; y < hi[0]; y++) prev[y - minLo] = cost(0, y);
  for (let x = 1; x < W; x++) {
    cur.fill(BIG); let gMin = BIG, gArg = 0; for (let jj = 0; jj < nb; jj++) if (prev[jj] < gMin) { gMin = prev[jj]; gArg = jj; }
    for (let y = lo[x]; y < hi[x]; y++) {
      const j = y - minLo; let best = BIG, bj = j;
      for (let d = -maxStep; d <= maxStep; d++) { const jj = j + d; if (jj < 0 || jj >= nb) continue; const v = prev[jj] + sm * d * d; if (v < best) { best = v; bj = jj; } }
      if (best >= BIG) { best = gMin + 50; bj = gArg; }
      cur[j] = cost(x, y) + best; back[x * nb + j] = bj;
    }
    const t = prev; prev = cur; cur = t;
  }
  const path = new Int32Array(W); let best = BIG, bj = 0; for (let j = 0; j < nb; j++) if (prev[j] < best) { best = prev[j]; bj = j; }
  path[W - 1] = bj; for (let x = W - 1; x > 0; x--) path[x - 1] = back[x * nb + path[x]];
  for (let x = 0; x < W; x++) path[x] += minLo;
  return path;
}

// ------------------------------------------------------------------ image preparation
function scaleBar(img, um) {
  const w = img.w, h = img.h, px = img.px, x1 = trunc(0.25 * w), y1 = trunc(0.2 * h);
  const g = new Uint8Array(x1 * y1), rowCount = new Int32Array(y1);
  for (let y = 0; y < y1; y++) for (let x = 0; x < x1; x++) { const c = px[y * w + x], R = (c >> 16) & 255, G = (c >> 8) & 255, B = c & 255; if (G - Math.max(R, B) > 50) { g[y * x1 + x] = 1; rowCount[y]++; } }
  let row = 0; for (let y = 0; y < y1; y++) if (rowCount[y] > rowCount[row]) row = y;
  if (rowCount[row] < 10) return NaN;
  const half = Math.max(6, trunc(h / 80)), cap = new Uint8Array(x1);
  for (let x = 0; x < x1; x++) { let n = 0; for (let y = Math.max(0, row - half); y < Math.min(y1, row + half); y++) if (g[y * x1 + x]) n++; cap[x] = n >= half ? 1 : 0; }
  let l0 = -1, l1 = -1, r0 = -1, r1 = -1;
  for (let x = 0; x < x1; x++) if (cap[x]) { if (l0 < 0) l0 = x; if (l1 < 0 || x === l1 + 1) l1 = x; }
  for (let x = x1 - 1; x >= 0; x--) if (cap[x]) { if (r1 < 0) r1 = x; if (r0 < 0 || x === r0 - 1) r0 = x; }
  if (l0 < 0 || r1 <= l1) { let first = -1, last = -1; for (let x = 0; x < x1; x++) if (g[row * x1 + x]) { if (first < 0) first = x; last = x; } return (last - first + 1) * 0.978 / um; }
  const outer = r1 - l0 + 1; return (outer - jround(0.025 * outer)) / um;
}
function inpaintGreen(img) {
  const w = img.w, h = img.h, px = img.px; let d = new Uint8Array(w * h), cnt = 0;
  for (let i = 0; i < w * h; i++) { const c = px[i], R = (c >> 16) & 255, G = (c >> 8) & 255, B = c & 255; if (G - Math.max(R, B) > 50) { cnt++;
    const x = i % w, y = (i - x) / w; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < w && yy < h) d[yy * w + xx] = 1; } } }
  if (!cnt) return;
  let list = []; for (let i = 0; i < w * h; i++) if (d[i]) list.push(i);
  for (let it = 0; it < 60 && list.length; it++) {
    const nd = Uint8Array.from(d), keep = [];
    for (const i of list) { const x = i % w, y = (i - x) / w; let sr = 0, sg = 0, sb = 0, n = 0;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= w || yy >= h || d[yy * w + xx]) continue; const c = px[yy * w + xx]; sr += (c >> 16) & 255; sg += (c >> 8) & 255; sb += c & 255; n++; }
      if (n >= 3) { px[i] = (trunc(sr / n) << 16) | (trunc(sg / n) << 8) | trunc(sb / n); nd[i] = 0; } else keep.push(i); }
    d = nd; list = keep;
  }
}
const REF_CER = [81, 88, 101], REF_SN = [190, 211, 224];
function normaliseLevels(img) {
  const w = img.w, h = img.h, px = img.px, a = [0, 0, 0], b = [0, 0, 0];
  for (let c = 0; c < 3; c++) { const sh = 16 - 8 * c, cer = [], al = [];
    for (let y = trunc(0.10 * h); y < trunc(0.16 * h); y++) for (let x = trunc(0.25 * w); x < w; x += 2) cer.push((px[y * w + x] >> sh) & 255);
    for (let y = trunc(0.35 * h); y < trunc(0.65 * h); y += 2) for (let x = 0; x < w; x += 2) al.push((px[y * w + x] >> sh) & 255);
    const cm = median(cer); al.sort((p, q) => p - q); const sn = al[trunc(0.95 * al.length)];
    a[c] = (REF_SN[c] - REF_CER[c]) / Math.max(1, sn - cm); b[c] = REF_CER[c] - cm * a[c]; }
  for (let i = 0; i < w * h; i++) { const v = px[i]; let o = 0; for (let c = 0; c < 3; c++) { const sh = 16 - 8 * c; const t = ((v >> sh) & 255) * a[c] + b[c]; o |= jround(Math.max(0, Math.min(255, t))) << sh; } px[i] = o; }
}
function labA(px) {   // CIE a* (D65), same conversion as labB
  const n = px.length, o = new Float32Array(n), lin = new Float64Array(256);
  for (let i = 0; i < 256; i++) { const v = i / 255; lin[i] = 100 * (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)); }
  const f = t => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
  for (let i = 0; i < n; i++) { const c = px[i], r = lin[(c >> 16) & 255], g = lin[(c >> 8) & 255], b = lin[c & 255];
    const X = 0.4124 * r + 0.3576 * g + 0.1805 * b, Y = 0.2126 * r + 0.7152 * g + 0.0722 * b; o[i] = 500 * (f(X / 95.047) - f(Y / 100)); }
  return o;
}
function labB(px) {   // CIE b* (D65), as ImageJ ColorSpaceConverter.RGBToLab
  const n = px.length, o = new Float32Array(n), lin = new Float64Array(256);
  for (let i = 0; i < 256; i++) { const v = i / 255; lin[i] = 100 * (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)); }
  const f = t => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
  for (let i = 0; i < n; i++) { const c = px[i], r = lin[(c >> 16) & 255], g = lin[(c >> 8) & 255], b = lin[c & 255];
    const Y = 0.2126 * r + 0.7152 * g + 0.0722 * b, Z = 0.0193 * r + 0.1192 * g + 0.9505 * b; o[i] = 200 * (f(Y / 100) - f(Z / 108.89)); }
  return o;
}
function downsample(img, f) {
  const W = trunc(img.w / f), H = trunc(img.h / f), o = new Int32Array(W * H), n = f * f;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let r = 0, g = 0, b = 0;
    for (let dy = 0; dy < f; dy++) for (let dx = 0; dx < f; dx++) { const c = img.px[(y * f + dy) * img.w + x * f + dx]; r += (c >> 16) & 255; g += (c >> 8) & 255; b += c & 255; }
    o[y * W + x] = (jround(r / n) << 16) | (jround(g / n) << 8) | jround(b / n); }
  return { w: W, h: H, px: o };
}
/** Rotate (bilinear, + = removes a clockwise tilt) and crop to the area with image on every side. */
function rotateCrop(img, deg) {
  const w = img.w, h = img.h; if (Math.abs(deg) < 1e-6) return { w, h, px: Int32Array.from(img.px) };
  const ar = deg * Math.PI / 180, ca = Math.cos(ar), sa = Math.sin(ar), xc = (w - 1) / 2, yc = (h - 1) / 2, t = Math.abs(ar);
  let dx = Math.ceil(w / 2 * (1 - Math.cos(t)) + h / 2 * Math.sin(t)) + 2, dy = Math.ceil(h / 2 * (1 - Math.cos(t)) + w / 2 * Math.sin(t)) + 2;
  if (2 * dx >= w - 10 || 2 * dy >= h - 10) { dx = 0; dy = 0; }
  const W = w - 2 * dx, H = h - 2 * dy, o = new Int32Array(W * H), p = img.px;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const X = x + dx - xc, Y = y + dy - yc, xs = X * ca - Y * sa + xc, ys = X * sa + Y * ca + yc;
    if (xs < 0 || ys < 0 || xs > w - 1 || ys > h - 1) { o[y * W + x] = 0; continue; }
    const x0 = Math.min(w - 2, Math.floor(xs)), y0 = Math.min(h - 2, Math.floor(ys)), fx = xs - x0, fy = ys - y0;
    const c00 = p[y0 * w + x0], c10 = p[y0 * w + x0 + 1], c01 = p[(y0 + 1) * w + x0], c11 = p[(y0 + 1) * w + x0 + 1]; let v = 0;
    for (let sh = 16; sh >= 0; sh -= 8) { const a = ((c00 >> sh) & 255) * (1 - fx) + ((c10 >> sh) & 255) * fx, b = ((c01 >> sh) & 255) * (1 - fx) + ((c11 >> sh) & 255) * fx; v |= jround(a * (1 - fy) + b * fy) << sh; }
    o[y * W + x] = v;
  }
  return { w: W, h: H, px: o };
}

// ------------------------------------------------------------------ built-in sample-3 detector (IMCCore)
const BOUNDARY_NAMES = ['Al2O3 / Ni', 'Ni / IMC', 'IMC / alloy', 'alloy / Cu6Sn5', 'Cu-Sn IMC / Cu', 'Cu6Sn5 / Cu3Sn'];
const LAYER_NAMES = ['2 Ni', '3 IMC Ni side', '4 Sn-rich alloy', '5+6 Cu-Sn IMC total', 'Total Al2O3-Cu', '5 Cu6Sn5', '6 Cu3Sn'];
const PHASE_COL = [0x231626, 0x00aaff, 0xc800ff, 0xff3c3c, 0x737373, 0x000000, 0xffdc00, 0xa85a2a, 0x00a000];
const PHASE_NAMES = ['1 Al2O3', '2 Ni', '3 IMC Ni side', '4 Sn-rich', '4 dark phase', '4 void/pull-out', '5 Cu6Sn5 (T0: Cu-Sn IMC)', '7 Cu', '6 Cu3Sn'];
function defaultParams() {
  return { pxum: 0, barUm: 7.5, targetPx: 15, tCu: NaN, cerOffset: 35, tNiB: NaN, tIMC: NaN, tVoid: NaN, tDark: NaN,
    hp: 1.2, cap: 8, dk: 0.7, sm: 0.6, imcMaxUm: 2.8, niImcMaxUm: 2.8, stepUm: 0.2, mode: 0, imc6MaxUm: 8, hp6: 0.2,
    niBiasT0: 1.0, niBiasAged: -1.0, niBias: 0, sm6: 1.0, smImc: 1.5, smNi: 3.0, niPrior: 1.0, niMaxUm: 3.5, removeGreen: true, normalise: true };
}
function cuEdge(A, W, H, x, t) { let y = H - 1 - jround(0.08 * H); while (y > 0.5 * H && !(A[y * W + x] < t && A[(y - 1) * W + x] < t && A[(y - 2) * W + x] < t)) y--; return y + 1; }

function analyse(src, p, corr) {
  const r = { W: 0, H: 0, f: 1, b: [], aged: false };
  let cp = { w: src.w, h: src.h, px: Int32Array.from(src.px) };
  const pxum = p.pxum > 0 ? p.pxum : scaleBar(cp, p.barUm); r.pxumOrig = pxum;
  if (!(pxum > 0)) throw new Error('Scale bar not found: type the px/µm value.');
  if (p.removeGreen) inpaintGreen(cp);
  const f = Math.max(1, jround(pxum / p.targetPx)); if (f > 1) cp = downsample(cp, f);
  const bstar = labB(cp.px), EO = p.edge || {}, astar = EO.colour || EO.steady ? labA(cp.px) : null;
  if (p.normalise) normaliseLevels(cp);
  r.f = f; r.PX = pxum / f; const W = cp.w, H = cp.h; r.W = W; r.H = H; const PX = r.PX; r.work = cp;
  const n = W * H, gray = new Float32Array(n), RB = new Float32Array(n);
  for (let i = 0; i < n; i++) { const c = cp.px[i], R = (c >> 16) & 255, G = (c >> 8) & 255, B = c & 255; gray[i] = (R + G + B) / 3; RB[i] = R - B; }
  const RBs = blur(RB, W, H, 1.9), RBc = colAvg(RBs, W, H, 11); const RB12 = r.RB12 = blur(RB, W, H, 1.2);
  let yc0 = new Int32Array(W); for (let x = 0; x < W; x++) yc0[x] = cuEdge(RBc, W, H, x, 12); yc0 = medFilt(yc0, 5);
  let tCu = p.tCu;
  if (isNaN(tCu)) { const v = []; for (let x = 0; x < W; x += 3) for (let y = Math.max(0, yc0[x] - 40); y < Math.min(H, yc0[x] + 40); y++) v.push(RBc[y * W + x]); tCu = otsu(v); }
  r.tCu = tCu; for (let x = 0; x < W; x++) yc0[x] = cuEdge(RBc, W, H, x, tCu); yc0 = medFilt(yc0, 5);
  let gain = new Float64Array(W);
  for (let x = 0; x < W; x++) { const v = []; for (let y = yc0[x] + 20; y < Math.min(H, yc0[x] + 150); y++) v.push(gray[y * W + x]); gain[x] = v.length ? median(v) : 1; }
  gain = medFiltD(gain, 51); const gm = median(gain);
  const flat = new Float32Array(n); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) flat[y * W + x] = gray[y * W + x] * gm / gain[x];
  const FL = r.FL = colAvg(blur(flat, W, H, 1.9), W, H, 11), F12 = r.F12 = blur(flat, W, H, 1.2);
  const BS = r.BS = colAvg(blur(bstar, W, H, 1.9), W, H, 11), B12 = r.B12 = blur(bstar, W, H, 1.2);
  const cv = []; for (let y = trunc(0.10 * H); y < trunc(0.16 * H); y++) for (let x = trunc(0.25 * W); x < W; x += 2) cv.push(FL[y * W + x]);
  r.cer = median(cv);
  let ya = new Int32Array(W);
  for (let x = 0; x < W; x++) { ya[x] = trunc(0.45 * H); for (let y = trunc(0.12 * H); y < trunc(0.45 * H); y++) if (FL[y * W + x] > r.cer + p.cerOffset) { ya[x] = y; break; } }
  ya = medFilt(ya, 15);
  const lo = new Int32Array(W), hi = new Int32Array(W);
  const rc = 8; for (let x = 0; x < W; x++) { lo[x] = yc0[x] - rc; hi[x] = yc0[x] + rc + 1; }
  const yc = dpBand(W, H, lo, hi, 2, p.sm, (x, y) => { if (y < 2 || y > H - 3) return 1e6;
    const d = Math.max(0, RB12[(y + 1) * W + x] - RB12[(y - 1) * W + x]); const near = Math.abs(RB12[y * W + x] - tCu) < 12 ? 1 : 0; return -d - 0.5 * near; });
  const loC = jround(0.3 * PX), hiC = jround(p.imcMaxUm * PX);
  for (let x = 0; x < W; x++) { lo[x] = yc[x] - hiC; hi[x] = yc[x] - loC; }
  let yt = dpBand(W, H, lo, hi, 2, p.sm, (x, y) => { if (y < 3 || y > H - 3) return 1e6;
    const dg = F12[(y - 2) * W + x] - F12[(y + 2) * W + x]; const e = Math.min(Math.max(dg, -p.dk * dg), p.cap); return -e + p.hp * (yc[x] - y) / PX; });
  yt = medFilt(yt, 3);
  const dd = new Float64Array(W);
  for (let x = 0; x < W; x++) { let lo1 = 0, hi1 = 0, n1 = 0, n2 = 0;
    for (let y = yt[x] + 1; y < yc[x] - 1; y++) { lo1 += F12[y * W + x]; n1++; }
    for (let y = Math.max(0, yt[x] - trunc(1.5 * PX)); y < yt[x] - trunc(0.3 * PX); y++) { hi1 += F12[y * W + x]; n2++; }
    dd[x] = (n1 > 0 && n2 > 0) ? hi1 / n2 - lo1 / n1 : 0; }
  r.cu3snContrast = median(dd);
  r.aged = p.mode === 2 || (p.mode === 0 && r.cu3snContrast > 12);
  let y3 = Int32Array.from(yt);
  if (r.aged) {
    const lo6 = jround(0.5 * PX), hi6 = jround(p.imc6MaxUm * PX);
    const y3s = boxMean(y3, 2 * jround(1.5 * PX) + 1);
    for (let x = 0; x < W; x++) { lo[x] = y3s[x] - hi6; hi[x] = Math.max(y3s[x], y3[x]) - lo6; }
    const y3F = y3;
    yt = dpBand(W, H, lo, hi, 1, Math.max(p.sm, p.sm6), (x, y) => { if (y < 3 || y > H - 3) return 1e6;
      const dg = F12[(y - 2) * W + x] - F12[(y + 2) * W + x]; const e = Math.min(Math.max(dg, -p.dk * dg), p.cap); return -e + p.hp6 * (y3F[x] - y) / PX; });
    yt = medFilt(yt, 3);
    if (EO.steady) { // audit F3: with one pull the weak Cu6Sn5 / Sn line can jump between two positions; take both (weak and strong pull, colour edge) and their middle
      const at = k => edgeOptions({ colour: true }, yt, lo, hi, F12, flat, astar, W, H, PX, p, y3F, k * p.hp6), up = at(0.5), dn = at(1.5);
      r.span3 = [up, dn]; yt = Int32Array.from(up, (v, x) => jround((v + dn[x]) / 2)); }
    else if (EO.colour || EO.dark || EO.fc) yt = edgeOptions(EO, yt, lo, hi, F12, flat, astar, W, H, PX, p, y3F);
  } else { y3 = Int32Array.from(yc); if (EO.colour || EO.dark || EO.fc) { const lo0 = new Int32Array(W), hi0 = new Int32Array(W); for (let x = 0; x < W; x++) { lo0[x] = yc[x] - hiC; hi0[x] = yc[x] - loC; } yt = edgeOptions(EO, yt, lo0, hi0, F12, flat, astar, W, H, PX, p, yc, p.hp); } }
  const ba = [], ga = [];
  for (let x = 0; x < W; x += 3) for (let y = ya[x] + 4; y < Math.min(H, ya[x] + trunc(4 * PX)); y++) if (FL[y * W + x] > 140) { ba.push(BS[y * W + x]); ga.push(FL[y * W + x]); }
  if (isNaN(p.tNiB)) { const t0 = otsu(ba); let su = 0, sl = 0, nu = 0, nl = 0; for (const v of ba) { if (v >= t0) { su += v; nu++; } else { sl += v; nl++; } }
    r.tNiB = (nu > 0 && nl > 0) ? (su / nu + sl / nl) / 2 + (r.aged ? p.niBiasAged : p.niBiasT0) + p.niBias : t0; } else r.tNiB = p.tNiB;
  const g2 = []; for (let i = 0; i < ba.length; i++) if (ba[i] < r.tNiB && ga[i] > 150) g2.push(ga[i]);
  r.tIMC = isNaN(p.tIMC) ? otsu(g2) : p.tIMC;
  const im = g2.filter(g => g < r.tIMC); r.imcMean = im.length ? mean(im) : r.tIMC - 8;
  const isNi = (x, y) => { if (y >= H) return false; const i = y * W + x; return BS[i] >= r.tNiB && FL[i] > 140; };
  const isIMC = (x, y) => { if (y >= H) return false; const i = y * W + x, g = FL[i]; return BS[i] < r.tNiB && g > 150 && g < r.tIMC; };
  let yn = new Int32Array(W), yi = new Int32Array(W); const maxK = trunc(6 * PX);
  for (let x = 0; x < W; x++) { const c = ya[x]; let st = -1; for (let k = 0; k < 16 && st < 0; k++) if (isNi(x, c + k)) st = k; if (st < 0) st = 6;
    let last = st, gap = 0; for (let k = st; k < maxK; k++) { if (isNi(x, c + k)) { last = k; gap = 0; } else if (++gap > 3) break; }
    yn[x] = c + last + 1; let lastI = last; gap = 0;
    for (let k = last + 1; k < maxK; k++) { if (isIMC(x, c + k)) { lastI = k; gap = 0; } else if (++gap > 3) break; }
    yi[x] = c + lastI + 1; }
  yn = medFilt(yn, 21); yi = medFilt(yi, 21); yn = boxMean(yn, 2 * jround(1.5 * PX) + 1);
  const minNi = jround(0.8 * PX), maxNi = Math.max(minNi + 3, jround(p.niMaxUm * PX));
  const off = new Float64Array(W); for (let x = 0; x < W; x++) off[x] = Math.max(minNi, Math.min(maxNi, yn[x] - ya[x]));
  const d0 = median(off);
  for (let x = 0; x < W; x++) { lo[x] = minNi; hi[x] = maxNi + 1; }
  const dN = dpBand(W, maxNi + 1, lo, hi, 1, Math.max(p.sm, p.smNi), (x, d) => { const y = ya[x] + d; if (y < 2 || y > H - 3) return 1e6;
    const e = B12[(y - 2) * W + x] - B12[(y + 2) * W + x]; return -Math.max(0, Math.min(e, 6)) + p.niPrior * Math.abs(d - d0) / PX; });
  for (let x = 0; x < W; x++) yn[x] = ya[x] + dN[x];
  let noImc = new Int32Array(W);
  for (let x = 0; x < W; x++) { let s = 0; for (let k = 0; k < 3; k++) s += F12[Math.min(H - 1, yn[x] + k) * W + x]; noImc[x] = Math.abs(s / 3 - r.imcMean) > 12 ? 1 : 0; }
  noImc = medFilt(noImc, 2 * jround(0.75 * PX) + 1);
  const hiN = Math.max(2, jround(p.niImcMaxUm * PX));
  for (let x = 0; x < W; x++) { lo[x] = 0; hi[x] = hiN + 1; }
  const dI = dpBand(W, hiN + 1, lo, hi, 1, Math.max(p.sm, p.smImc), (x, d) => { const y = yn[x] + d; if (y < 3 || y > H - 3) return 1e6;
    const dg = F12[(y + 2) * W + x] - F12[(y - 2) * W + x]; const e = Math.min(Math.max(dg, 0.7 * -dg), 8); return -e + (noImc[x] === 1 ? 12.0 : 1.2) * d / PX; });
  for (let x = 0; x < W; x++) yi[x] = yn[x] + dI[x];
  yi = medFilt(yi, 5);
  r.b = [ya, yn, yi, yt, yc, y3];
  if (corr) for (const c of corr) applyCorrection(r, c);
  for (let x = 0; x < W; x++) { const b = r.b;
    if (b[1][x] <= b[0][x]) b[1][x] = b[0][x] + 1; if (b[2][x] < b[1][x]) b[2][x] = b[1][x]; if (b[3][x] <= b[2][x]) b[3][x] = b[2][x] + 1; if (b[4][x] <= b[3][x]) b[4][x] = b[3][x] + 1;
    if (!r.aged) b[5][x] = b[4][x]; if (b[5][x] > b[4][x]) b[5][x] = b[4][x]; if (b[5][x] < b[3][x]) b[5][x] = b[3][x]; }
  const av = []; for (let x = 0; x < W; x += 3) for (let y = r.b[2][x] + 5; y < r.b[3][x] - 5; y += 2) av.push(FL[y * W + x]);
  const t3 = otsu3(av); r.tVoid = isNaN(p.tVoid) ? t3[0] : p.tVoid; r.tDark = isNaN(p.tDark) ? t3[1] : p.tDark;
  r.weak = []; r.weak[3] = lineWeak(r.FL, r.b[3], W, H, PX, r.tVoid, corr, 3, f);
  if (r.span3) spanResult(r, corr);
  computeThickness(r, p);
  return r;
}
// The two positions of the Cu6Sn5 / Sn line (edge option "steady"): columns where they are more than 0.5 µm apart are weak (the image does not
// decide), and the mean thickness is given for both. Hand-corrected columns count as drawn.
function spanResult(r, corr) {
  const W = r.W, [up, dn] = r.span3, y = r.b[3], hand = new Uint8Array(W); let a = 0, b = 0;
  for (const c of corr || []) if (c.boundary === 3 && c.xs && c.xs.length > 1) for (let x = Math.max(0, Math.floor(Math.min(...c.xs) / r.f)), e = Math.min(W - 1, Math.ceil(Math.max(...c.xs) / r.f)); x <= e; x++) hand[x] = 1;
  for (let x = 0; x < W; x++) { const u = hand[x] ? y[x] : Math.min(up[x], y[x]), d = hand[x] ? y[x] : Math.max(dn[x], y[x]);
    if (Math.abs(d - u) > 0.5 * r.PX) r.weak[3][x] = 1; a += r.b[5][x] - Math.min(d, r.b[5][x]); b += r.b[5][x] - u; }
  r.range5 = [a / W / r.PX, b / W / r.PX];
}

// 0.6.2 experiment, options off by default.
// colour: adds the a* (red-green) step to the grey step, sign and scale learned from the first line.
// dark: pores (darkest grey class) give no edge reward; on weak stretches the line follows a smooth curve through the clear stretches instead of the shape of the line below.
function edgeOptions(EO, y0, lo, hi, F12, flat, astar, W, H, PX, p, y3F, hpw) { if (hpw == null) hpw = p.hp6;
  let A12 = null, sa = 0, ca = 1;
  if (EO.colour && astar) { A12 = blur(astar, W, H, 1.2); const d = [], all = [];
    for (let x = 0; x < W; x += 2) { const y = y0[x]; if (y < 4 || y > H - 5) continue; const v = A12[(y - 2) * W + x] - A12[(y + 2) * W + x]; d.push(v); for (let yy = lo[x]; yy < hi[x]; yy += 2) if (yy > 2 && yy < H - 3) all.push(Math.abs(A12[(yy - 2) * W + x] - A12[(yy + 2) * W + x])); }
    sa = median(d) < 0 ? -1 : 1; ca = Math.max(0.3, Float64Array.from(all).sort()[trunc(0.9 * (all.length - 1))] || 1); }
  let tv = -1; if (EO.dark) { const v = []; for (let x = 0; x < W; x += 3) for (let y = Math.max(0, y0[x] - trunc(6 * PX)); y < y0[x] - 2; y += 2) v.push(F12[y * W + x]); tv = otsu3(v)[0]; }
  const hD = Math.max(1, jround(0.3 * PX));
  const darkNear = (x, y) => { for (let d = -hD; d <= hD; d++) { const yy = y + d; if (yy >= 0 && yy < H && F12[yy * W + x] < tv) return true; } return false; };
  const edgeE = (x, y) => { const dg = F12[(y - 2) * W + x] - F12[(y + 2) * W + x]; let e = Math.min(Math.max(dg, -p.dk * dg), p.cap);
    if (EO.dark && darkNear(x, y)) e = 0;
    if (A12) { const da = sa * (A12[(y - 2) * W + x] - A12[(y + 2) * W + x]) / ca; e += (EO.colourW || 0.6) * p.cap * Math.max(-0.3, Math.min(1, da)); }
    return e; };
  let yt = dpBand(W, H, lo, hi, 1, Math.max(p.sm, p.sm6), (x, y) => { if (y < 3 || y > H - 3) return 1e6; return -edgeE(x, y) + hpw * (y3F[x] - y) / PX; });
  yt = medFilt(yt, 3);
  if (EO.dark) { const wk = lineWeak(F12, yt, W, H, PX, tv, null, 3, 1), xs = [], ys = [];
    for (let x = 0; x < W; x++) if (!wk[x]) { xs.push(x); ys.push(yt[x]); }
    if (xs.length > W * 0.15) { const sm = new Float64Array(W); let j = 0;
      for (let x = 0; x < W; x++) { while (j < xs.length - 2 && xs[j + 1] < x) j++; const a = xs[j], b = xs[Math.min(j + 1, xs.length - 1)]; sm[x] = x <= a ? ys[j] : x >= b ? ys[Math.min(j + 1, xs.length - 1)] : ys[j] + (ys[j + 1] - ys[j]) * (x - a) / (b - a); }
      const ss = boxMean(Int32Array.from(sm, Math.round), 2 * jround(3 * PX) + 1), wP = EO.weakPull || 3;
      yt = dpBand(W, H, lo, hi, 1, Math.max(p.sm, p.sm6), (x, y) => { if (y < 3 || y > H - 3) return 1e6; return -edgeE(x, y) + (wk[x] ? wP * p.cap * Math.abs(y - ss[x]) / PX : hpw * (y3F[x] - y) / PX); });
      yt = medFilt(yt, 3); } }
  if (EO.fc) yt = fcPass(yt, lo, hi, F12, W, H, PX, p, y3F, hpw);
  return yt;
}
// Second pass with the false-colour windows (0.6.2): the grey window of the layer
// below the line (between it and the next line) and of the layer above are learned from the first line, as the false-colour view does; each pixel
// is then classed by the nearer window, pores (far below both) are left out, and the line is placed where the classes change, over ±1 µm.
function fcPass(y0, lo, hi, F12, W, H, PX, p, yB, hpw) {
  const m = Math.max(1, jround(0.15 * PX)), d2 = jround(2 * PX), A = [], B = [];
  for (let x = 0; x < W; x += 2) { for (let y = y0[x] + m; y < Math.min(H, yB[x] - m); y++) A.push(F12[y * W + x]); for (let y = Math.max(0, y0[x] - d2); y < y0[x] - m; y++) B.push(F12[y * W + x]); }
  if (A.length < 50 || B.length < 50) return y0;
  const ma = median(A), sa = mad(A), Bb = B.filter(v => v > ma), mb = median(Bb.length > 20 ? Bb : B), sb = mad(Bb.length > 20 ? Bb : B), t = (ma * sb + mb * sa) / Math.max(1e-6, sa + sb), pore = Math.min(ma, mb) - 3 * Math.max(sa, 4);
  const up = mb > ma, win = jround(1.0 * PX), cls = y => { const g = F12[y]; return g < pore ? 0 : ((g > t) === up ? 1 : -1); }; // +1 = upper layer, -1 = lower layer, 0 = pore
  const yt = dpBand(W, H, lo, hi, 1, Math.max(p.sm, p.sm6), (x, y) => { if (y < 3 || y > H - 3) return 1e6; let wrong = 0;
    for (let d = 1; d <= win; d++) { const ya = y - d, yb = y + d - 1; if (ya >= 0 && cls(ya * W + x) === -1) wrong++; if (yb < H && cls(yb * W + x) === 1) wrong++; }
    return wrong / PX + 0.2 * hpw * (yB[x] - y) / PX; });
  return medFilt(yt, 3);
}
// Weak stretches of a line found by grey steps (built-in detector): little grey difference across the line, or the wrong sign, or a dark spot (pore, below the void threshold) on it.
// raw = (step across the line / median step) × (1 − dark share within ±0.5 µm); weak where its ±0.5 µm average is below 0.35. Hand-corrected columns are never weak.
function lineWeak(G, yb, W, H, px, darkThr, corr, k, f) {
  const a0 = Math.max(1, jround(0.25 * px)), a1 = Math.max(a0 + 2, jround(1.0 * px)), h = Math.max(2, jround(0.5 * px)), c = new Float64Array(W), dk = new Float64Array(W);
  for (let x = 0; x < W; x++) { const y = yb[x]; let sa = 0, sb = 0, n = 0; for (let d = a0; d <= a1; d++) { sa += G[clampI(y - d, 0, H - 1) * W + x]; sb += G[clampI(y + d, 0, H - 1) * W + x]; n++; } c[x] = (sb - sa) / n;
    let nd = 0; for (let d = -h; d <= h; d++) if (G[clampI(y + d, 0, H - 1) * W + x] < darkThr) nd++; dk[x] = nd / (2 * h + 1); }
  const md = Float64Array.from(c).sort()[W >> 1], sg = md < 0 ? -1 : 1, med = Math.max(1e-6, Math.abs(md)), raw = new Float64Array(W); for (let x = 0; x < W; x++) raw[x] = Math.max(0, Math.min(1, sg * c[x] / med)) * (1 - dk[x]); // the step must have the usual sign
  const cs = new Float64Array(W + 1), wk = new Uint8Array(W); for (let x = 0; x < W; x++) cs[x + 1] = cs[x] + raw[x];
  for (let x = 0; x < W; x++) { const l = Math.max(0, x - h), r2 = Math.min(W, x + h + 1); wk[x] = (cs[r2] - cs[l]) / (r2 - l) < 0.35 ? 1 : 0; }
  if (corr) for (const q of corr) if (q.boundary === k && q.xs && q.xs.length > 1) { const x0 = Math.max(0, Math.floor(Math.min(...q.xs) / f)), x1 = Math.min(W - 1, Math.ceil(Math.max(...q.xs) / f)); for (let x = x0; x <= x1; x++) wk[x] = 0; }
  return wk;
}
function computeThickness(r, p) {
  const step = Math.max(1, jround(p.stepUm * r.PX)), m = trunc((r.W - 1) / step) + 1;
  r.thick = Array.from({ length: 7 }, () => new Float64Array(m)); r.xUm = new Float64Array(m); let vf = 0, df = 0;
  for (let i = 0; i < m; i++) { const x = i * step; r.xUm[i] = x / r.PX;
    for (let L = 0; L < 4; L++) r.thick[L][i] = (r.b[L + 1][x] - r.b[L][x]) / r.PX;
    r.thick[4][i] = (r.b[4][x] - r.b[0][x]) / r.PX; r.thick[5][i] = (r.b[5][x] - r.b[3][x]) / r.PX; r.thick[6][i] = (r.b[4][x] - r.b[5][x]) / r.PX;
    let nv = 0, nd = 0, tot = 0; for (let y = r.b[2][x]; y < r.b[3][x]; y++) { const v = r.FL[y * r.W + x]; if (v < r.tVoid) nv++; else if (v < r.tDark) nd++; tot++; }
    if (tot > 0) { vf += nv / tot; df += nd / tot; } }
  r.voidFrac = vf / m; r.darkFrac = df / m;
}
function applyCorrection(r, c) {
  const W = r.W, f = r.f, yb = r.b[c.boundary]; if (!yb) return;
  const xs = c.xs.map(v => v / f), ys = c.ys.map(v => v / f);
  const a = Math.max(0, Math.ceil(Math.min(...xs))), b = Math.min(W - 1, Math.floor(Math.max(...xs))); if (b <= a) return;
  const nseg = b - a + 1, guide = new Int32Array(nseg);
  for (let x = a; x <= b; x++) { const y = yAt(xs, ys, x); guide[x - a] = isNaN(y) ? yb[x] : jround(y); }
  if (!c.guided) { for (let x = a; x <= b; x++) yb[x] = guide[x - a]; return; }
  const rr = Math.max(2, jround(0.4 * r.PX)), lo = new Int32Array(nseg), hi = new Int32Array(nseg);
  for (let i = 0; i < nseg; i++) { lo[i] = guide[i] - rr; hi[i] = guide[i] + rr + 1; }
  const H = r.H, F = r.F12, B = r.B12, RBq = r.RB12;
  const path = dpBand(nseg, H, lo, hi, 2, 0.6, (i, y) => { const x = i + a; if (y < 3 || y > H - 3) return 1e6; let e;
    switch (c.boundary) {
      case 0: e = Math.max(0, F[(y + 2) * W + x] - F[(y - 2) * W + x]); break;
      case 1: e = Math.max(0, Math.min(6, B[(y - 2) * W + x] - B[(y + 2) * W + x])) * 3; break;
      case 4: e = Math.max(0, RBq[(y + 1) * W + x] - RBq[(y - 1) * W + x]); break;
      case 5: e = Math.max(0, F[(y - 2) * W + x] - F[(y + 2) * W + x]); break;
      default: e = Math.abs(F[(y + 2) * W + x] - F[(y - 2) * W + x]);
    } return -Math.min(e, 25); });
  for (let i = 0; i < nseg; i++) yb[i + a] = path[i];
}
function phaseMap(r) {
  const o = new Int32Array(r.W * r.H);
  for (let x = 0; x < r.W; x++) for (let y = 0; y < r.H; y++) { let k;
    if (y < r.b[0][x]) k = 0; else if (y < r.b[1][x]) k = 1; else if (y < r.b[2][x]) k = 2;
    else if (y < r.b[3][x]) { const v = r.FL[y * r.W + x]; k = v < r.tVoid ? 5 : (v < r.tDark ? 4 : 3); }
    else if (y < r.b[5][x]) k = 6; else if (y < r.b[4][x]) k = 8; else k = 7;
    o[y * r.W + x] = PHASE_COL[k]; }
  return { w: r.W, h: r.H, px: o };
}
function falseColour(r, lo1, hi1, lo2, hi2) {
  const o = new Int32Array(r.W * r.H);
  for (let x = 0; x < r.W; x++) for (let y = 0; y < r.H; y++) { const g = r.F12[y * r.W + x]; let c;
    if (y < r.b[0][x] - 3) c = 0x261623; else if (y >= r.b[4][x]) c = 0xa85a2a;
    else if (y < r.b[2][x] + 8) { const t = clamp01((g - lo1) / (hi1 - lo1)); c = rgb(t, 1 - t, 1); }
    else if (g < lo2 - 26) c = 0x3c3c3c; else c = turbo(clamp01((g - lo2) / (hi2 - lo2)));
    o[y * r.W + x] = c; }
  return { w: r.W, h: r.H, px: o };
}
function traceColour(r, lo, hi, bands, sigma) {
  const o = new Int32Array(r.W * r.H), w = Math.max(0.5, hi - lo), G = sigma > 0.05 ? blur(r.F12, r.W, r.H, sigma) : r.F12;
  for (let x = 0; x < r.W; x++) for (let y = 0; y < r.H; y++) { const g = G[y * r.W + x]; let c;
    if (y < r.b[0][x] - 3) c = 0x1a1020; else if (y >= r.b[4][x] + 3) c = 0x8a4a22;
    else if (g < lo) { const v = trunc(Math.max(0, Math.min(90, 90 * g / Math.max(1, lo)))); c = (v << 16) | (v << 8) | v; }
    else if (g > hi) { const v = trunc(Math.min(255, 215 + (g - hi) * 2)); c = (v << 16) | (v << 8) | v; }
    else { let t = (g - lo) / w; if (bands) t = (Math.min(7, Math.floor(t * 8)) + 0.5) / 8; c = turbo(t); }
    o[y * r.W + x] = c; }
  return { w: r.W, h: r.H, px: o };
}
function traceWindow(r, which) {
  const a = [], b = [], d2 = jround(2 * r.PX), m = Math.max(1, jround(0.15 * r.PX));
  for (let x = 0; x < r.W; x += 2) { let A, Bb;
    if (which === 0) { A = [r.b[3][x] + m, r.b[5][x] - m]; Bb = [r.b[3][x] - d2, r.b[3][x] - m]; }
    else if (which === 1) { A = [r.b[0][x] + m, r.b[1][x] - m]; Bb = [r.b[1][x], r.b[2][x]]; }
    else { A = [r.b[5][x] + m, r.b[4][x] - m]; Bb = [r.b[3][x] + m, r.b[5][x] - m]; }
    for (let y = Math.max(0, A[0]); y < Math.min(r.H, A[1]); y++) a.push(r.F12[y * r.W + x]);
    for (let y = Math.max(0, Bb[0]); y < Math.min(r.H, Bb[1]); y++) b.push(r.F12[y * r.W + x]); }
  if (a.length < 20 || b.length < 20) return [140, 152];
  let bv = b; if (which === 0) { const ma = median(a); const br = b.filter(v => v > ma); if (br.length > 20) bv = br; }
  const ma = median(a), mb = median(bv), sa = mad(a), sb = mad(bv);
  let lo = Math.min(ma, mb) - 1.5 * (ma < mb ? sa : sb), hi = Math.max(ma, mb) + 1.5 * (ma < mb ? sb : sa);
  if (hi - lo < 4) { const c = (hi + lo) / 2; lo = c - 2; hi = c + 2; } return [lo, hi];
}
/** Class map at original resolution: 0 Al2O3, 1 Ni, 2 Ni-side IMC, 3 Sn alloy, 4 Cu6Sn5, 5 Cu3Sn, 6 Cu. */
function labelMap(r, w, h) {
  const o = new Uint8Array(w * h), f = r.f, ord = [0, 1, 2, 3, 5, 4], cls = [1, 2, 3, 4, 5, 6];
  for (let x = 0; x < w; x++) { const xw = Math.min(r.W - 1, (x + 0.5) / f - 0.5), x0 = Math.max(0, Math.floor(xw)), x1 = Math.min(r.W - 1, x0 + 1), t = Math.max(0, xw - x0);
    const yb = ord.map(k => ((1 - t) * r.b[k][x0] + t * r.b[k][x1] + 0.5) * f);
    for (let y = 0; y < h; y++) { let c = 0; for (let k = 0; k < 6; k++) if (y + 0.5 >= yb[k]) c = cls[k]; o[y * w + x] = c; } }
  return o;
}

// ------------------------------------------------------------------ layer stacks (StackConfig)
const CUES = {
  COPPER: ['Copper colour starts (layer below is copper)', 'Region of copper-coloured pixels (red minus blue), threshold found automatically. Very reliable.'],
  COPPER_ABOVE: ['Copper colour ends (layer above is copper)', 'Same as above, copper on the upper side.'],
  REGION_BRIGHTER: ['Change of grey: brighter below', 'Pixels are split into a darker and a brighter class (automatic threshold in the search band); the line separates them.'],
  REGION_DARKER: ['Change of grey: darker below', 'As above, the lower layer is the darker one.'],
  GREY_RANGE: ['End of the grey range of the layer already found', 'Learns the grey range of the layer next to the line already found, and stops where that range ends. Good for an IMC against solder with dark particles.'],
  STEP_BRIGHTER: ['Sharp edge: brighter below', 'Strongest grey step from dark (above) to bright (below).'],
  STEP_DARKER: ['Sharp edge: darker below', 'Strongest grey step from bright (above) to dark (below).'],
  DARK_LINE: ['Thin dark line', 'A thin line darker than both sides (e.g. the IMC/Ni contact).'],
  YELLOW_ABOVE: ['Colour edge: yellower above', 'Yellowness ((R+G)/2 - B) drops below the line (e.g. Ni over its IMC).'],
  YELLOW_BELOW: ['Colour edge: yellower below', 'Yellowness rises below the line.'],
  MANUAL: ['Trace by hand (no automatic detection)', 'Placed at the typical thickness as a placeholder. You must draw it in Fix lines; the results flag it until you do.']
};
const L = (name, colour, minUm, maxUm) => ({ name, colour, minUm, maxUm });
const N = (cue, o) => Object.assign({ cue, smooth: 1, rough: false, even: 0, anchor: false }, o || {});
function stackSample3() { return { id: 'builtin-sample3', builtin: true, name: 'Sample 3: Al2O3 / Ni / IMC / Sn alloy / Cu6Sn5 / Cu3Sn / Cu', description: 'Built-in detector tuned on sample 3 (as-made and aged 150 d at 125 °C).',
  layers: [L('Al2O3', '#231626', 0, 0), L('Ni', '#00aaff', 0.5, 5), L('Ni-side IMC', '#c800ff', 0, 3), L('Sn alloy', '#ff3c3c', 5, 60), L('Cu6Sn5', '#ffdc00', 0, 10), L('Cu3Sn', '#00a000', 0, 4), L('Cu', '#a85a2a', 0, 0)], lines: [] }; }
function stackReflow() { return { id: 'reflow', name: 'Reflow series: solder / IMC / Ni / Cu', description: 'Sn solder on Ni-plated Cu (reflow 1-10 images). Same methods as the reflow v2 report.',
  layers: [L('Solder', '#d8d8d8', 0, 0), L('IMC', '#ff3c3c', 0.2, 11), L('Ni', '#00aaff', 2.3, 6.7), L('Cu', '#a85a2a', 0, 0)],
  lines: [N('GREY_RANGE', { smooth: 2, rough: true }), N('DARK_LINE', { smooth: 0.6, even: 0.6 }), N('COPPER', { smooth: 0.5, anchor: true })] }; }
function stackSample3Generic() { return { name: 'Al2O3 / Ni / IMC / Sn / Cu6Sn5 / Cu3Sn / Cu (general methods)', description: 'Example of a 7-layer stack with the general methods; the built-in detector is more accurate on sample 3.',
  layers: [L('Al2O3', '#231626', 0, 0), L('Ni', '#00aaff', 0.8, 4), L('Ni-side IMC', '#c800ff', 0, 2.5), L('Sn alloy', '#ff3c3c', 10, 45), L('Cu6Sn5', '#ffdc00', 0.5, 9), L('Cu3Sn', '#00a000', 0.3, 3), L('Cu', '#a85a2a', 0, 0)],
  lines: [N('STEP_BRIGHTER'), N('YELLOW_ABOVE', { smooth: 2, even: 1 }), N('STEP_BRIGHTER', { smooth: 1.5 }), N('MANUAL'), N('STEP_DARKER'), N('COPPER', { smooth: 0.5, anchor: true })] }; }
function stackBlank() { return { name: 'New stack', description: '', layers: [L('Top layer', '#d8d8d8', 0, 0), L('Layer 1', '#ff3c3c', 0.2, 10), L('Bottom layer', '#a85a2a', 0, 0)],
  lines: [N('REGION_DARKER'), N('COPPER', { anchor: true })] }; }
function syncLines(s) { while (s.lines.length < s.layers.length - 1) s.lines.push(N('REGION_BRIGHTER')); s.lines.length = Math.max(0, s.layers.length - 1); }
function lineName(s, k) { return s.layers[k].name + ' / ' + s.layers[k + 1].name; }
function anchorOf(s) { let k = s.lines.findIndex(l => l.anchor); if (k >= 0) return k;
  k = s.lines.findIndex(l => l.cue === 'COPPER' || l.cue === 'COPPER_ABOVE'); if (k >= 0) return k;
  k = s.lines.findIndex(l => l.cue !== 'MANUAL' && l.cue !== 'GREY_RANGE'); return k >= 0 ? k : 0; }
function stackProblems(s) {
  if (s.builtin) return null; if (!s.name || !s.name.trim()) return 'Give the stack a name.'; if (s.layers.length < 2) return 'A stack needs at least two layers.';
  const a = anchorOf(s), c = s.lines[a].cue;
  if (c === 'MANUAL' || c === 'GREY_RANGE') return `The starting line ('${lineName(s, a)}') must be found automatically and cannot use 'grey range of the layer already found'.`;
  for (let i = 1; i < s.layers.length - 1; i++) { const l = s.layers[i]; if (!(l.maxUm > l.minUm)) return `Layer '${l.name}': max thickness must be larger than min.`; }
  return null;
}
function stackSummary(s) { if (s.builtin) return 'Built-in detector: 7 layers, aged / as-made detected automatically.';
  const m = s.lines.filter(l => l.cue === 'MANUAL').length, n = s.lines.length;
  return `${s.layers.length} layers · ${n - m} line${n - m === 1 ? '' : 's'} found automatically` + (m ? ` · ${m} to trace by hand` : ''); }
const fx2 = v => (Math.round(v * 100) / 100).toFixed(2);
function stackToText(s) {
  let b = "# IMC Layer Panel stack. Layers top to bottom; each 'line' sits between the layer before and after it.\n# layer = name | colour | min thickness um | max thickness um   (first and last layer are not measured)\n# line  = method | smoothness | rough (true/false) | keep thickness even | start here (true/false) | optional: image (smooth the line in the image, not its thickness) | optional: grain (the line follows the outline of the layer)\n# methods: " + Object.keys(CUES).join(' ') + ' \n';
  b += 'name = ' + s.name + '\n'; if (s.description) b += 'description = ' + s.description.replace(/\n/g, ' ') + '\n'; if (s.builtin) b += 'builtin = true\n';
  s.layers.forEach((l, i) => { b += `layer = ${l.name} | ${l.colour.toLowerCase()} | ${fx2(l.minUm)} | ${fx2(l.maxUm)}\n`;
    if (i < s.lines.length) { const n = s.lines[i]; b += `line = ${n.cue} | ${fx2(n.smooth)} | ${n.rough} | ${fx2(n.even)} | ${n.anchor}${n.abs || n.contour ? ' | ' + (n.abs ? 'image' : '') : ''}${n.contour ? ' | ' + n.contour : ''}\n`; } });
  return b;
}
function parseStack(text) {
  const s = { name: 'New stack', description: '', layers: [], lines: [] };
  for (const raw of text.split(/\r?\n/)) { const t = raw.trim(); if (!t || t[0] === '#') continue; const eq = t.indexOf('='); if (eq < 0) continue;
    const k = t.slice(0, eq).trim().toLowerCase(), v = t.slice(eq + 1).trim(), f = v.split('|').map(x => x.trim()); const num = x => parseFloat(String(x).replace(',', '.'));
    if (k === 'name') s.name = v; else if (k === 'description') s.description = v; else if (k === 'builtin') s.builtin = v === 'true';
    else if (k === 'layer') s.layers.push(L(f[0], /^#[0-9a-f]{6}$/i.test(f[1] || '') ? f[1] : '#888888', f.length > 2 ? num(f[2]) : 0, f.length > 3 ? num(f[3]) : 10));
    else if (k === 'line') { const cue = (f[0] || '').toUpperCase(); if (!CUES[cue]) throw new Error('Unknown method: ' + f[0]);
      s.lines.push(N(cue, { smooth: f[1] ? num(f[1]) : 1, rough: f[2] === 'true', even: f[3] ? num(f[3]) : 0, anchor: f[4] === 'true', abs: f[5] === 'image' })); if (f[6] === 'grain') s.lines[s.lines.length - 1].contour = 'grain'; } }
  if (s.layers.length < 2) throw new Error('No layers found in this file.');
  syncLines(s); return s;
}

// ------------------------------------------------------------------ general detector (StackEngine)
const GR = { d1: 0.15, d2: 1.0, plo: 0.05, phi: 0.9, wid: 0.25, farp: 0.75 };
function range(a, b) { if (b < a) b = a; const r = new Int32Array(b - a + 1); for (let i = 0; i < r.length; i++) r[i] = a + i; return r; }
function analyseStack(src, cfg, pxum, removeGreen, corr) {
  const cp = { w: src.w, h: src.h, px: Int32Array.from(src.px) }; if (removeGreen) inpaintGreen(cp);
  const W = cp.w, H = cp.h, n = W * H; let G = new Float32Array(n), RB = new Float32Array(n), Y = new Float32Array(n);
  for (let i = 0; i < n; i++) { const c = cp.px[i], r = (c >> 16) & 255, g = (c >> 8) & 255, b = c & 255; G[i] = (r + g + b) / 3; RB[i] = r - b; Y[i] = (r + g) / 2 - b; }
  const rad = Math.max(1, jround(pxum / 15)); G = boxF(G, W, H, rad); RB = boxF(RB, W, H, rad + 1); Y = boxF(Y, W, H, rad + 1);
  const EO = cfg.edge || {}, AS = EO.colour ? boxF(labA(cp.px), W, H, rad + 1) : null;
  const nl = cfg.lines.length, R = { W, H, PX: pxum, cfg, grey: G, b: new Array(nl), placeholder: Array.from({ length: nl }, () => new Uint8Array(W)), lineAuto: [], lineTh: new Array(nl).fill(NaN) };
  const a = anchorOf(cfg); let tCu = NaN;
  if (cfg.lines.some(l => l.cue === 'COPPER' || l.cue === 'COPPER_ABOVE')) { const v = []; for (let y = 0; y < H; y += 4) for (let x = 0; x < W; x += 4) v.push(RB[y * W + x]); tCu = otsu(v); }
  const order = [a]; for (let k = a + 1; k < nl; k++) order.push(k); for (let k = a - 1; k >= 0; k--) order.push(k);
  for (const k of order) {
    const ln = cfg.lines[k]; let ref, offs, down, between;
    if (k === a) { ref = new Int32Array(W); offs = range(1, H - 1); down = true; between = -1; }
    else if (k > a) { ref = R.b[k - 1]; const Ly = cfg.layers[k]; offs = range(Math.floor(Ly.minUm * pxum), Math.ceil(Ly.maxUm * pxum)); down = true; between = k; }
    else { ref = R.b[k + 1]; const Ly = cfg.layers[k + 1]; offs = range(-Math.ceil(Ly.maxUm * pxum), -Math.floor(Ly.minUm * pxum)); down = false; between = k + 1; }
    const T = offs.length, cost = new Float64Array(T * W);   // cost[t*W+x]
    R.lineAuto[k] = ln.cue !== 'MANUAL';
    if (ln.cue === 'MANUAL') {
      const Ly = between >= 0 ? cfg.layers[between] : null; const typ = Ly ? (down ? 1 : -1) * 0.5 * (Ly.minUm + Ly.maxUm) * pxum : H / 2;
      let t0 = 0; for (let i = 1; i < T; i++) if (Math.abs(offs[i] - typ) < Math.abs(offs[t0] - typ)) t0 = i;
      for (let t = 0; t < T; t++) for (let x = 0; x < W; x++) cost[t * W + x] = Math.abs(t - t0) * 0.01;
      R.placeholder[k].fill(1);
    } else fillCost(cost, ln.cue, ref, offs, down, G, RB, Y, W, H, pxum, tCu, R, k);
    if (corr) for (const c of corr) if (c.boundary === k) corrStack(cost, c, ref, offs, W, H, pxum, R.placeholder[k]);
    let t = dpStack(cost, T, W, ln, pxum, ref);
    if (ln.even > 0 && k !== a && ln.cue !== 'MANUAL') {
      const tt = Int32Array.from(t).sort(), med = tt[tt.length >> 1];
      for (let i = 0; i < T; i++) { const pen = ln.even * Math.abs(i - med) / pxum; for (let x = 0; x < W; x++) if (cost[i * W + x] < BIG / 2) cost[i * W + x] += pen; }
      t = dpStack(cost, T, W, ln, pxum, ref);
    }
    const y = new Int32Array(W); for (let x = 0; x < W; x++) y[x] = clampI(ref[x] + offs[t[x]], 0, H); R.b[k] = y;
    if (ln.cue === 'GREY_RANGE' && k !== a && (EO.colour || EO.dark)) t = stackEdgeOptions(EO, R, k, cost, t, ref, offs, G, AS, W, H, pxum, ln);
    if (ln.cue === 'GREY_RANGE' && k !== a) { const cf = edgeConf(R, k, ln.cue, cost, t, ref, offs, G, W, H, pxum); R.conf = R.conf || []; R.weak = R.weak || []; R.conf[k] = cf.conf; R.weak[k] = cf.weak;
      if (corr) for (const c of corr) if (c.boundary === k && c.xs && c.xs.length > 1) { const x0 = Math.max(0, Math.floor(Math.min(...c.xs))), x1 = Math.min(W - 1, Math.ceil(Math.max(...c.xs))); for (let x = x0; x <= x1; x++) cf.weak[x] = 0; } }
    if (corr) keepDrawn(R, k, corr, W, H, pxum); // a line drawn 'as drawn' stays where it was drawn, even beyond the layer's min/max thickness (the search range)

  }
  if (corr) stopAtNeighbours(R, corr, W); // an 'as drawn' line may go beyond min/max but never past the next line
  const nL = cfg.layers.length; R.thick = []; R.xUm = new Float64Array(W); for (let x = 0; x < W; x++) R.xUm[x] = x / pxum;
  for (let i = 0; i < nL; i++) { const t = new Float64Array(W); for (let x = 0; x < W; x++) t[x] = (i === 0 || i === nL - 1) ? NaN : (R.b[i][x] - R.b[i - 1][x]) / pxum; R.thick.push(t); }
  return R;
}

// 0.6.2 experiment for stack lines found by GREY_RANGE (options off by default). colour: a* step added to the cost, sign and scale learned
// from the first line. dark: on weak columns the line is pulled to a smooth curve through the clear columns (image space), so it no longer copies the line it hangs from.
function stackEdgeOptions(EO, R, k, cost, t, ref, offs, G, AS, W, H, px, ln) {
  const T = offs.length, c2 = Float64Array.from(cost), yOf = (x, tt) => clampI(ref[x] + offs[tt], 0, H - 1);
  if (EO.colour && AS) { const h = Math.max(1, jround(0.15 * px)), d = [], all = [];
    for (let x = 0; x < W; x += 2) { const y = yOf(x, t[x]); d.push(AS[clampI(y + h, 0, H - 1) * W + x] - AS[clampI(y - h, 0, H - 1) * W + x]); for (let u = 0; u < T; u += 2) { const yy = yOf(x, u); all.push(Math.abs(AS[clampI(yy + h, 0, H - 1) * W + x] - AS[clampI(yy - h, 0, H - 1) * W + x])); } }
    const sg = median(d) < 0 ? -1 : 1, sc = Math.max(0.3, Float64Array.from(all).sort()[trunc(0.9 * (all.length - 1))] || 1), wc = EO.colourW || 0.6;
    for (let u = 0; u < T; u++) for (let x = 0; x < W; x++) { const i = u * W + x; if (c2[i] >= BIG / 2) continue; const yy = yOf(x, u); const da = sg * (AS[clampI(yy + h, 0, H - 1) * W + x] - AS[clampI(yy - h, 0, H - 1) * W + x]) / sc; c2[i] -= wc * Math.max(-0.3, Math.min(1, da)); } }
  let tt = dpStack(c2, T, W, ln, px, ref);
  if (EO.dark) { const y = new Int32Array(W); for (let x = 0; x < W; x++) y[x] = yOf(x, tt[x]); R.b[k] = y;
    const cf = edgeConf(R, k, ln.cue, c2, tt, ref, offs, G, W, H, px), xs = [], ys = []; for (let x = 0; x < W; x++) if (!cf.weak[x]) { xs.push(x); ys.push(y[x]); }
    if (xs.length > W * 0.15) { const sm = new Float64Array(W); let j = 0;
      for (let x = 0; x < W; x++) { while (j < xs.length - 2 && xs[j + 1] < x) j++; const a = xs[j], b = xs[Math.min(j + 1, xs.length - 1)]; sm[x] = x <= a ? ys[j] : x >= b ? ys[Math.min(j + 1, xs.length - 1)] : ys[j] + (ys[j + 1] - ys[j]) * (x - a) / (b - a); }
      const ss = boxMean(Int32Array.from(sm, Math.round), 2 * jround(3 * px) + 1), wP = EO.weakPull || 1.5;
      for (let u = 0; u < T; u++) for (let x = 0; x < W; x++) if (cf.weak[x]) { const i = u * W + x; if (c2[i] < BIG / 2) c2[i] += wP * Math.abs(yOf(x, u) - ss[x]) / px; }
      tt = dpStack(c2, T, W, ln, px, ref); } }
  const y = new Int32Array(W); for (let x = 0; x < W; x++) y[x] = yOf(x, tt[x]); R.b[k] = y; return tt;
}
function fillCost(cost, cue, ref, offs, down, G, RB, Y, W, H, px, tCu, R, k) {
  const T = offs.length;
  if (cue === 'COPPER' || cue === 'COPPER_ABOVE' || cue === 'REGION_BRIGHTER' || cue === 'REGION_DARKER') {
    const useRB = cue.startsWith('COPPER'), ch = useRB ? RB : G; let thr;
    if (useRB) thr = tCu; else { const v = [], sx = Math.max(1, Math.ceil(T * W / 200000)); for (let x = 0; x < W; x += sx) for (let t = 0; t < T; t++) v.push(ch[clampI(ref[x] + offs[t], 0, H - 1) * W + x]); thr = otsu(v); }
    R.lineTh[k] = thr; const lowerHigh = cue === 'COPPER' || cue === 'REGION_BRIGHTER', win = jround(2.5 * px), cs = new Float64Array(T + 1);
    for (let x = 0; x < W; x++) { cs[0] = 0;
      for (let t = 0; t < T; t++) { const hi = ch[clampI(ref[x] + offs[t], 0, H - 1) * W + x] > thr; cs[t + 1] = cs[t] + ((hi === lowerHigh) ? 1 : 0); }
      for (let t = 0; t < T; t++) { const a0 = Math.max(0, t - win), b1 = Math.min(T, t + win); const above = cs[t] - cs[a0], below = (b1 - t) - (cs[b1] - cs[t]); cost[t * W + x] = (above + below) / px; } }
  } else if (cue === 'GREY_RANGE') {
    const d1 = Math.max(1, jround(GR.d1 * px)), d2 = Math.max(d1 + 3, jround(GR.d2 * px)), sg = down ? 1 : -1, v = [];
    for (let x = 0; x < W; x++) for (let d = d1; d < d2; d++) v.push(G[clampI(ref[x] + sg * d, 0, H - 1) * W + x]);
    const s = Float64Array.from(v).sort(), nn = s.length; let lo = s[trunc(GR.plo * (nn - 1))], hi = s[trunc(GR.phi * (nn - 1))]; const wd = hi - lo; lo -= GR.wid * wd; hi += GR.wid * wd;
    let D = 0; for (const o of offs) D = Math.max(D, Math.abs(o)); D++;
    { const f1 = D - 1, f2 = f1 + jround(2 * px), fv = []; for (let x = 0; x < W; x += 2) for (let d = f1; d < f2; d++) fv.push(G[clampI(ref[x] + sg * d, 0, H - 1) * W + x]);
      const fs = Float64Array.from(fv).sort(), med = s[nn >> 1], far = fs[trunc(GR.farp * (fs.length - 1))]; if (far > med) hi = Math.max(hi, 0.5 * (med + far)); else lo = Math.min(lo, 0.5 * (med + far)); }
    R.gr = R.gr || []; R.gr[k] = { lo, hi, sg }; R.lineTh[k] = hi; const win = jround(2 * px), maxDark = jround(1.0 * px), csK = new Float64Array(D + 1);
    for (let x = 0; x < W; x++) { let inRun = true; csK[0] = 0;
      for (let d = 0; d < D; d++) { const g = G[clampI(ref[x] + sg * d, 0, H - 1) * W + x]; let inn = g >= lo && g <= hi;
        if (inRun && g < lo && d < maxDark) inn = true; else if (d > 0) inRun = false; csK[d + 1] = csK[d] + (inn ? 1 : 0); }
      for (let t = 0; t < T; t++) { let d = Math.abs(offs[t]); if (d >= D) d = D - 1; cost[t * W + x] = ((d - csK[d]) + 0.5 * (csK[Math.min(D, d + win)] - csK[d])) / px; } }
  } else if (cue === 'STEP_BRIGHTER' || cue === 'STEP_DARKER' || cue === 'YELLOW_ABOVE' || cue === 'YELLOW_BELOW') {
    const ch = cue.startsWith('STEP') ? G : Y, h = Math.max(1, jround(0.1 * px)), sign = (cue === 'STEP_BRIGHTER' || cue === 'YELLOW_BELOW') ? 1 : -1, all = [], sx = Math.max(1, Math.ceil(T * W / 100000));
    for (let x = 0; x < W; x++) for (let t = 0; t < T; t++) { const yy = clampI(ref[x] + offs[t], 0, H - 1); const gr = sign * (ch[clampI(yy + h - 1, 0, H - 1) * W + x] - ch[clampI(yy - h, 0, H - 1) * W + x]); cost[t * W + x] = gr; if (x % sx === 0) all.push(Math.abs(gr)); }
    const s = Float64Array.from(all).sort(), cap = Math.max(1, s[trunc(0.97 * (s.length - 1))]);
    for (let i = 0; i < T * W; i++) cost[i] = -Math.max(-0.2, Math.min(cost[i], cap)) / cap;
  } else if (cue === 'DARK_LINE') {
    const h2 = Math.max(2, jround(0.2 * px));
    for (let x = 0; x < W; x++) { let mu = 0, sd = 0;
      for (let t = 0; t < T; t++) { const yy = clampI(ref[x] + offs[t], 0, H - 1); const l = G[yy * W + x] - 0.5 * (G[clampI(yy - h2, 0, H - 1) * W + x] + G[clampI(yy + h2, 0, H - 1) * W + x]); cost[t * W + x] = l; mu += l; }
      mu /= T; for (let t = 0; t < T; t++) sd += (cost[t * W + x] - mu) ** 2; sd = Math.sqrt(sd / T) + 1e-3; for (let t = 0; t < T; t++) cost[t * W + x] = (cost[t * W + x] - mu) / sd; }
  }
}
function stopAtNeighbours(R, corr, W) {
  const B = R.b, n = B.length;
  for (const c of corr) { const k = c.boundary; if (c.guided || !c.xs || c.xs.length < 2 || !B[k]) continue; let st = 0;
    for (let x = Math.max(0, Math.ceil(Math.min(...c.xs))), x1 = Math.min(W - 1, Math.floor(Math.max(...c.xs))); x <= x1; x++) { let y = B[k][x];
      if (k > 0 && B[k - 1] && y < B[k - 1][x]) y = B[k - 1][x]; if (k + 1 < n && B[k + 1] && y > B[k + 1][x]) y = B[k + 1][x]; if (y !== B[k][x]) { st++; B[k][x] = y; } }
    if (st) { R.stopped = R.stopped || []; R.stopped[k] = (R.stopped[k] || 0) + st; } }
}
function keepDrawn(R, k, corr, W, H, px) {
  let out = 0; const y = R.b[k];
  for (const c of corr) { if (c.boundary !== k || c.guided || !c.xs || c.xs.length < 2) continue; const n = c.xs.length, idx = [...Array(n).keys()].sort((p, q) => c.xs[p] - c.xs[q]), xs = idx.map(i => c.xs[i]), ys = idx.map(i => c.ys[i]);
    let j = 0; for (let x = Math.max(0, Math.ceil(xs[0])), x1 = Math.min(W - 1, Math.floor(xs[n - 1])); x <= x1; x++) { while (j < n - 2 && xs[j + 1] < x) j++; const f = xs[j + 1] === xs[j] ? 0 : (x - xs[j]) / (xs[j + 1] - xs[j]), yc = clampI(jround(ys[j] + f * (ys[j + 1] - ys[j])), 0, H);
      if (Math.abs(y[x] - yc) > Math.max(1, 0.2 * px)) out++; y[x] = yc; } }
  if (out) { R.beyond = R.beyond || []; R.beyond[k] = out; }
}
function corrStack(cost, c, ref, offs, W, H, px, placeholder) {
  const n = c.xs.length; if (n < 2) return; const idx = [...Array(n).keys()].sort((p, q) => c.xs[p] - c.xs[q]); const xs = idx.map(i => c.xs[i]), ys = idx.map(i => c.ys[i]);
  const x0 = Math.max(0, Math.ceil(xs[0])), x1 = Math.min(W - 1, Math.floor(xs[n - 1])), tol = c.guided ? Math.max(1, jround(0.4 * px)) : 0, T = offs.length; let j = 0;
  for (let x = x0; x <= x1; x++) { while (j < n - 2 && xs[j + 1] < x) j++; const f = xs[j + 1] === xs[j] ? 0 : (x - xs[j]) / (xs[j + 1] - xs[j]), yc = ys[j] + f * (ys[j + 1] - ys[j]);
    let best = 0, bd = Infinity; for (let t = 0; t < T; t++) { const d = Math.abs(ref[x] + offs[t] - yc); if (d < bd) { bd = d; best = t; } }
    for (let t = 0; t < T; t++) { const d = Math.abs(ref[x] + offs[t] - yc); if (c.guided ? (d > tol && t !== best) : t !== best) cost[t * W + x] = BIG; else if (!c.guided) cost[t * W + x] = 0; }
    placeholder[x] = 0; }
}
// Edge confidence per column, 0 (no edge, the line is a guess) … 1 (clean edge); weak = below 0.35 after ±0.5 µm smoothing.
// GREY_RANGE: share of layer-grey pixels inside the layer (last 1 µm) + share of other pixels in the 1 µm beyond, minus 1.
// Other cues: how much the chosen height beats heights ≥ 0.5 µm away in the cost (fixed scale per cue).
function edgeConf(R, k, cue, cost, t, ref, offs, G, W, H, px) {
  const raw = new Float64Array(W), w = Math.max(3, jround(px)), T = offs.length;
  if (cue === 'GREY_RANGE' && R.gr && R.gr[k]) { const { lo, hi, sg } = R.gr[k];
    for (let x = 0; x < W; x++) { const y0 = ref[x] + offs[t[x]]; let a1 = 0, n1 = 0, a2 = 0, n2 = 0;
      for (let i = 1; i <= w; i++) { const yi = y0 - sg * i; if (sg * (yi - ref[x]) <= 0) break; const g = G[clampI(yi, 0, H - 1) * W + x]; n1++; if (g >= lo && g <= hi) a1++; }
      for (let i = 0; i < w; i++) { const g = G[clampI(y0 + sg * i, 0, H - 1) * W + x]; n2++; if (!(g >= lo && g <= hi)) a2++; }
      raw[x] = Math.max(0, (n1 ? a1 / n1 : 1) + a2 / n2 - 1); } }
  else { const dd = Math.max(2, jround(0.5 * px)), m = new Float64Array(W);
    for (let x = 0; x < W; x++) { const c0 = cost[t[x] * W + x]; let mm = Infinity; for (let u = 0; u < T; u++) if (Math.abs(u - t[x]) >= dd && cost[u * W + x] < mm) mm = cost[u * W + x]; m[x] = mm === Infinity ? 1 : mm - c0; }
    const q = cue === 'DARK_LINE' ? 1.5 : 0.5; for (let x = 0; x < W; x++) raw[x] = Math.max(0, Math.min(1, m[x] / q)); } // absolute scales: z-score for DARK_LINE, normalised step, µm of wrong pixels
  const hw = Math.max(2, jround(0.5 * px)), cs = new Float64Array(W + 1), conf = new Float32Array(W), weak = new Uint8Array(W); for (let x = 0; x < W; x++) cs[x + 1] = cs[x] + raw[x];
  for (let x = 0; x < W; x++) { const a0 = Math.max(0, x - hw), b0 = Math.min(W, x + hw + 1); conf[x] = (cs[b0] - cs[a0]) / (b0 - a0); weak[x] = conf[x] < 0.35 ? 1 : 0; }
  return { conf, weak };
}
function dpStack(cost, T, W, ln, px, ref) {
  const unit = 15 / px, back = new Int32Array(W * T); let acc = new Float64Array(T);
  for (let t = 0; t < T; t++) acc[t] = cost[t * W];
  if (ln.abs && ref) { // smoothness on the line's own height (image space), not on the layer thickness: a weak edge no longer copies the reference line's bumps
    const lam = Math.max(0.01, ln.smooth) * 0.3 * unit, sm = Math.max(0.01, ln.smooth) * 0.3, f = new Float64Array(T), b = new Float64Array(T), fi = new Int32Array(T), bi = new Int32Array(T), nacc = new Float64Array(T);
    for (let x = 1; x < W; x++) { const d = ref[x] - ref[x - 1];
      if (ln.rough) { // g(s) = min_u acc[u] + lam·|s − u|, read at s = t + d (same height in the image)
        let cm = Infinity, ci = 0; for (let t = 0; t < T; t++) { const m = acc[t] - lam * t; if (m < cm) { cm = m; ci = t; } f[t] = cm + lam * t; fi[t] = ci; }
        cm = Infinity; ci = T - 1; for (let t = T - 1; t >= 0; t--) { const m = acc[t] + lam * t; if (m < cm) { cm = m; ci = t; } b[t] = cm - lam * t; bi[t] = ci; }
        for (let t = 0; t < T; t++) { const s2 = t + d; let v, bt;
          if (s2 < 0) { v = b[0] - lam * s2; bt = bi[0]; } else if (s2 >= T) { v = f[T - 1] + lam * (s2 - T + 1); bt = fi[T - 1]; }
          else if (f[s2] <= b[s2]) { v = f[s2]; bt = fi[s2]; } else { v = b[s2]; bt = bi[s2]; }
          nacc[t] = v + cost[t * W + x]; back[x * T + t] = bt; } }
      else { const M = Math.max(2, jround(px / 10));
        for (let t = 0; t < T; t++) { let best = Infinity, bt = t; for (let s2 = -M; s2 <= M; s2++) { const u = t + d + s2; if (u < 0 || u >= T) continue; const v = acc[u] + sm * (s2 * unit) ** 2; if (v < best) { best = v; bt = u; } }
          if (best === Infinity) for (let u = 0; u < T; u++) { const v = acc[u] + sm * ((t + d - u) * unit) ** 2; if (v < best) { best = v; bt = u; } }
          nacc[t] = best + cost[t * W + x]; back[x * T + t] = bt; } }
      acc.set(nacc); }
  } else if (ln.rough) {
    const lam = Math.max(0.01, ln.smooth) * 0.3 * unit, f = new Float64Array(T), b = new Float64Array(T), fi = new Int32Array(T), bi = new Int32Array(T);
    for (let x = 1; x < W; x++) { let cm = Infinity, ci = 0;
      for (let t = 0; t < T; t++) { const m = acc[t] - lam * t; if (m < cm) { cm = m; ci = t; } f[t] = cm + lam * t; fi[t] = ci; }
      cm = Infinity; ci = T - 1; for (let t = T - 1; t >= 0; t--) { const m = acc[t] + lam * t; if (m < cm) { cm = m; ci = t; } b[t] = cm - lam * t; bi[t] = ci; }
      for (let t = 0; t < T; t++) { const uf = f[t] <= b[t]; back[x * T + t] = uf ? fi[t] : bi[t]; acc[t] = (uf ? f[t] : b[t]) + cost[t * W + x]; } }
  } else {
    const M = Math.max(2, jround(px / 10)), sm = Math.max(0.01, ln.smooth) * 0.3, pen = new Float64Array(M + 1); for (let s = 0; s <= M; s++) pen[s] = sm * (s * unit) ** 2;
    let nacc = new Float64Array(T);
    for (let x = 1; x < W; x++) { for (let t = 0; t < T; t++) { let best = Infinity, bt = t;
        for (let s = -M; s <= M; s++) { const u = t + s; if (u < 0 || u >= T) continue; const v = acc[u] + pen[s < 0 ? -s : s]; if (v < best) { best = v; bt = u; } }
        nacc[t] = best + cost[t * W + x]; back[x * T + t] = bt; }
      const tmp = acc; acc = nacc; nacc = tmp; }
  }
  const t = new Int32Array(W); let bi = 0; for (let i = 1; i < T; i++) if (acc[i] < acc[bi]) bi = i; t[W - 1] = bi;
  for (let x = W - 1; x > 0; x--) t[x - 1] = back[x * T + t[x]]; return t;
}
const hexInt = h => parseInt(h.slice(1), 16);
function phaseMapStack(r) { const o = new Int32Array(r.W * r.H), cols = r.cfg.layers.map(l => hexInt(l.colour)), nl = r.b.length;
  for (let x = 0; x < r.W; x++) for (let y = 0; y < r.H; y++) { let k = 0; while (k < nl && y >= r.b[k][x]) k++; o[y * r.W + x] = cols[k]; } return { w: r.W, h: r.H, px: o }; }
function greyWindow(grey, W, H, lo, hi, bands, sigma) {
  const g = sigma > 0.3 ? blur(grey, W, H, sigma) : grey, o = new Int32Array(W * H);
  for (let i = 0; i < o.length; i++) { const v = g[i];
    if (v < lo) { const q = trunc(Math.max(0, Math.min(255, 30 + 0.4 * v))); o[i] = (q << 16) | (q << 8) | q; }
    else if (v > hi) { const q = trunc(Math.max(0, Math.min(255, 150 + 0.4 * v))); o[i] = (q << 16) | (q << 8) | q; }
    else { let t = (v - lo) / Math.max(1e-6, hi - lo); if (bands) t = Math.min(7, Math.floor(t * 8)) / 7; o[i] = turbo(t); } }
  return { w: W, h: H, px: o };
}
function windowAround(r, k) { const d = Math.max(2, jround(r.PX)), v = [];
  for (let x = 0; x < r.W; x += 2) for (let o = -d; o <= d; o++) v.push(r.grey[clampI(r.b[k][x] + o, 0, r.H - 1) * r.W + x]);
  const s = Float64Array.from(v).sort(); return [s[trunc(0.05 * (s.length - 1))], s[trunc(0.95 * (s.length - 1))]]; }

// ----------------------------------------------------------------------------- U-Net: minimal ONNX reader + CPU inference (Conv, ConvTranspose, MaxPool, Relu, Concat, Softmax)
function pbRead(buf) { // protobuf wire reader -> list of [field, wiretype, value]
  const u = buf, out = []; let p = 0; const n = u.length;
  const vint = () => { let r = 0, s = 1, b; do { b = u[p++]; r += (b & 127) * s; s *= 128; } while (b & 128); return r; };
  while (p < n) { const key = vint(), f = Math.floor(key / 8), wt = key & 7;
    if (wt === 0) out.push([f, 0, vint()]); else if (wt === 2) { const l = vint(); out.push([f, 2, u.subarray(p, p + l)]); p += l; }
    else if (wt === 5) { out.push([f, 5, u.subarray(p, p + 4)]); p += 4; } else if (wt === 1) { out.push([f, 1, u.subarray(p, p + 8)]); p += 8; } else throw new Error('Unsupported ONNX encoding'); }
  return out;
}
const pbStr = b => new TextDecoder().decode(b);
function pbInts(fields, f) { const r = []; for (const [k, wt, v] of fields) if (k === f) { if (wt === 0) r.push(v); else { const q = pbRead2varints(v); r.push(...q); } } return r; }
function pbRead2varints(u) { const r = []; let p = 0; while (p < u.length) { let x = 0, s = 1, b; do { b = u[p++]; x += (b & 127) * s; s *= 128; } while (b & 128); r.push(x); } return r; }
function parseOnnx(bytes) {
  const u = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes), top = pbRead(u), g = top.find(x => x[0] === 7); if (!g) throw new Error('Not an ONNX model');
  const G = pbRead(g[2]), init = {}, nodes = [], meta = {};
  for (const [k, , v] of top) if (k === 14) { const m = pbRead(v); const key = m.find(x => x[0] === 1), val = m.find(x => x[0] === 2); if (key && val) meta[pbStr(key[2])] = pbStr(val[2]); }
  for (const [k, , v] of G) {
    if (k === 5) { const t = pbRead(v); const name = pbStr(t.find(x => x[0] === 8)[2]), dims = pbInts(t, 1), dt = (t.find(x => x[0] === 2) || [0, 0, 1])[2], raw = t.find(x => x[0] === 9);
      if (dt !== 1) throw new Error('Only float32 weights are supported'); let data;
      if (raw) { const b = raw[2]; data = new Float32Array(b.byteLength / 4); new Uint8Array(data.buffer).set(b); }
      else { const fd = t.filter(x => x[0] === 4); const parts = []; for (const [, wt, vv] of fd) { if (wt === 2) { const a = new Float32Array(vv.byteLength / 4); new Uint8Array(a.buffer).set(vv); parts.push(...a); } else parts.push(new Float32Array(new Uint8Array(vv).buffer)[0]); } data = Float32Array.from(parts); }
      init[name] = { dims, data }; }
    else if (k === 1) { const nd = pbRead(v), attrs = {};
      for (const [kk, , vv] of nd) if (kk === 5) { const a = pbRead(vv), an = pbStr(a.find(x => x[0] === 1)[2]), ints = pbInts(a, 8), iv = a.find(x => x[0] === 3);
        attrs[an] = ints.length ? ints : iv ? iv[2] : null; }
      nodes.push({ op: pbStr(nd.find(x => x[0] === 4)[2]), inputs: nd.filter(x => x[0] === 1).map(x => pbStr(x[2])), outputs: nd.filter(x => x[0] === 2).map(x => pbStr(x[2])), attrs }); }
  }
  const inName = (G.filter(x => x[0] === 11).map(x => pbStr(pbRead(x[2]).find(y => y[0] === 1)[2])).find(n => !init[n])) || 'input';
  const outName = pbStr(pbRead(G.find(x => x[0] === 12)[2]).find(y => y[0] === 1)[2]);
  const ok = new Set(['Conv', 'ConvTranspose', 'MaxPool', 'Relu', 'Concat', 'Softmax']); for (const n of nodes) if (!ok.has(n.op)) throw new Error('Unsupported layer in the model: ' + n.op);
  let nOut = 0; for (const n of nodes) if (n.op === 'Conv' && init[n.inputs[1]]) nOut = init[n.inputs[1]].dims[0];
  return { init, nodes, inName, outName, nOut, meta };
}
// tensors are {c,h,w,d:Float32Array} (one image)
function opConv(x, W, B, pad) { if (W.dims[2] === 3 && W.dims[3] === 3 && pad === 1) return opConv3(x, W, B); return opConvG(x, W, B, pad); }
function opConv3(x, W, B) { // 3x3, pad 1: padded input, 4 output channels per pass
  const [co, ci] = W.dims, w = W.data, H = x.h, Wd = x.w, P = Wd + 2, PP = (H + 2) * P, pin = new Float32Array(ci * PP), plane = H * Wd, o = new Float32Array(co * plane);
  for (let c = 0; c < ci; c++) for (let y = 0; y < H; y++) pin.set(x.d.subarray(c * plane + y * Wd, c * plane + y * Wd + Wd), c * PP + (y + 1) * P + 1);
  for (let oc = 0; oc < co; oc += 4) { const n = Math.min(4, co - oc);
    for (let j = 0; j < n; j++) o.fill(B ? B.data[oc + j] : 0, (oc + j) * plane, (oc + j + 1) * plane);
    const O0 = oc * plane, O1 = O0 + plane, O2 = O1 + plane, O3 = O2 + plane;
    for (let ic = 0; ic < ci; ic++) {
      const k = j => ((oc + Math.min(j, n - 1)) * ci + ic) * 9, k0 = k(0), k1 = k(1), k2 = k(2), k3 = k(3), m1 = n > 1 ? 1 : 0, m2 = n > 2 ? 1 : 0, m3 = n > 3 ? 1 : 0;
      const a0 = w[k0], a1 = w[k0 + 1], a2 = w[k0 + 2], a3 = w[k0 + 3], a4 = w[k0 + 4], a5 = w[k0 + 5], a6 = w[k0 + 6], a7 = w[k0 + 7], a8 = w[k0 + 8];
      const b0 = w[k1] * m1, b1 = w[k1 + 1] * m1, b2 = w[k1 + 2] * m1, b3 = w[k1 + 3] * m1, b4 = w[k1 + 4] * m1, b5 = w[k1 + 5] * m1, b6 = w[k1 + 6] * m1, b7 = w[k1 + 7] * m1, b8 = w[k1 + 8] * m1;
      const c0 = w[k2] * m2, c1 = w[k2 + 1] * m2, c2 = w[k2 + 2] * m2, c3 = w[k2 + 3] * m2, c4 = w[k2 + 4] * m2, c5 = w[k2 + 5] * m2, c6 = w[k2 + 6] * m2, c7 = w[k2 + 7] * m2, c8 = w[k2 + 8] * m2;
      const d0 = w[k3] * m3, d1 = w[k3 + 1] * m3, d2 = w[k3 + 2] * m3, d3 = w[k3 + 3] * m3, d4 = w[k3 + 4] * m3, d5 = w[k3 + 5] * m3, d6 = w[k3 + 6] * m3, d7 = w[k3 + 7] * m3, d8 = w[k3 + 8] * m3;
      const ib = ic * PP;
      for (let y = 0; y < H; y++) { let r0 = ib + y * P, r1 = r0 + P, r2 = r1 + P; const ob = y * Wd;
        let p0 = pin[r0], p1 = pin[r0 + 1], q0 = pin[r1], q1 = pin[r1 + 1], s0 = pin[r2], s1 = pin[r2 + 1];
        for (let xx = 0; xx < Wd; xx++) { const p2 = pin[r0 + xx + 2], q2 = pin[r1 + xx + 2], s2 = pin[r2 + xx + 2], i = ob + xx;
          o[O0 + i] += a0 * p0 + a1 * p1 + a2 * p2 + a3 * q0 + a4 * q1 + a5 * q2 + a6 * s0 + a7 * s1 + a8 * s2;
          if (m1) { o[O1 + i] += b0 * p0 + b1 * p1 + b2 * p2 + b3 * q0 + b4 * q1 + b5 * q2 + b6 * s0 + b7 * s1 + b8 * s2;
            if (m2) { o[O2 + i] += c0 * p0 + c1 * p1 + c2 * p2 + c3 * q0 + c4 * q1 + c5 * q2 + c6 * s0 + c7 * s1 + c8 * s2;
              if (m3) o[O3 + i] += d0 * p0 + d1 * p1 + d2 * p2 + d3 * q0 + d4 * q1 + d5 * q2 + d6 * s0 + d7 * s1 + d8 * s2; } }
          p0 = p1; p1 = p2; q0 = q1; q1 = q2; s0 = s1; s1 = s2; } } } }
  return { c: co, h: H, w: Wd, d: o }; }
function opConvG(x, W, B, pad) { const [co, ci, kh, kw] = W.dims, w = W.data, H = x.h, Wd = x.w, oh = H + 2 * pad - kh + 1, ow = Wd + 2 * pad - kw + 1, o = new Float32Array(co * oh * ow), plane = oh * ow;
  for (let oc = 0; oc < co; oc++) { const ob = oc * plane, b = B ? B.data[oc] : 0; o.fill(b, ob, ob + plane);
    for (let ic = 0; ic < ci; ic++) { const ib = ic * H * Wd;
      for (let ky = 0; ky < kh; ky++) for (let kx = 0; kx < kw; kx++) { const wv = w[((oc * ci + ic) * kh + ky) * kw + kx]; if (wv === 0) continue; const dx = kx - pad, x0 = Math.max(0, -dx), x1 = Math.min(ow, Wd - dx);
        for (let y = 0; y < oh; y++) { const iy = y + ky - pad; if (iy < 0 || iy >= H) continue; const ir = ib + iy * Wd + dx, orow = ob + y * ow; for (let xx = x0; xx < x1; xx++) o[orow + xx] += wv * x.d[ir + xx]; } } } }
  return { c: co, h: oh, w: ow, d: o }; }
function opConvT2(x, W, B) { const [ci, co] = W.dims, w = W.data, H = x.h, Wd = x.w, oh = 2 * H, ow = 2 * Wd, o = new Float32Array(co * oh * ow);
  for (let oc = 0; oc < co; oc++) { const ob = oc * oh * ow; o.fill(B ? B.data[oc] : 0, ob, ob + oh * ow);
    for (let ic = 0; ic < ci; ic++) { const ib = ic * H * Wd; for (let ky = 0; ky < 2; ky++) for (let kx = 0; kx < 2; kx++) { const wv = w[((ic * co + oc) * 2 + ky) * 2 + kx];
      for (let y = 0; y < H; y++) { const orow = ob + (2 * y + ky) * ow + kx, ir = ib + y * Wd; for (let xx = 0; xx < Wd; xx++) o[orow + 2 * xx] += wv * x.d[ir + xx]; } } } }
  return { c: co, h: oh, w: ow, d: o }; }
function opPool(x) { const oh = x.h >> 1, ow = x.w >> 1, o = new Float32Array(x.c * oh * ow);
  for (let c = 0; c < x.c; c++) for (let y = 0; y < oh; y++) for (let xx = 0; xx < ow; xx++) { const i = c * x.h * x.w + 2 * y * x.w + 2 * xx; o[(c * oh + y) * ow + xx] = Math.max(x.d[i], x.d[i + 1], x.d[i + x.w], x.d[i + x.w + 1]); }
  return { c: x.c, h: oh, w: ow, d: o }; }
function unetRun(model, x) { // x: {c:3,h,w,d} normalised, h and w multiples of 16
  const T = { [model.inName]: x }, I = model.init;
  for (const n of model.nodes) { const a = T[n.inputs[0]]; let r;
    if (n.op === 'Conv') r = opConv(a, I[n.inputs[1]], I[n.inputs[2]], (n.attrs.pads || [0])[0]);
    else if (n.op === 'ConvTranspose') r = opConvT2(a, I[n.inputs[1]], I[n.inputs[2]]);
    else if (n.op === 'MaxPool') r = opPool(a);
    else if (n.op === 'Relu') { const d = a.d; for (let i = 0; i < d.length; i++) if (d[i] < 0) d[i] = 0; r = a; }
    else if (n.op === 'Concat') { const parts = n.inputs.map(k => T[k]), c = parts.reduce((s, p) => s + p.c, 0), d = new Float32Array(c * a.h * a.w); let off = 0; for (const p of parts) { d.set(p.d, off); off += p.d.length; } r = { c, h: a.h, w: a.w, d }; }
    else if (n.op === 'Softmax') { const pl = a.h * a.w, d = a.d; for (let i = 0; i < pl; i++) { let m = -Infinity; for (let c = 0; c < a.c; c++) m = Math.max(m, d[c * pl + i]); let s = 0; for (let c = 0; c < a.c; c++) { const e = Math.exp(d[c * pl + i] - m); d[c * pl + i] = e; s += e; } for (let c = 0; c < a.c; c++) d[c * pl + i] /= s; } r = a; }
    T[n.outputs[0]] = r;
    for (const k of n.inputs) if (T[k] && k !== n.outputs[0] && !model.nodes.some(m => m !== n && m.inputs.includes(k) && model.nodes.indexOf(m) > model.nodes.indexOf(n))) delete T[k]; }
  return T[model.outName];
}
// tile of an RGB image (Float32 HWC normalised, full image) -> probabilities for that tile; reflect padding to multiples of 16
function unetTile(model, img, W, H, x0, y0, tw, th) {
  const ph = Math.ceil(th / 16) * 16, pw = Math.ceil(tw / 16) * 16, d = new Float32Array(3 * ph * pw), refl = (v, n) => v < n ? v : 2 * n - 2 - v;
  for (let y = 0; y < ph; y++) { const sy = y0 + refl(y, th); for (let x = 0; x < pw; x++) { const sx = x0 + refl(x, tw), s = (sy * W + sx) * 3; for (let c = 0; c < 3; c++) d[(c * ph + y) * pw + x] = img[s + c]; } }
  const p = unetRun(model, { c: 3, h: ph, w: pw, d }), out = new Float32Array(p.c * th * tw);
  for (let c = 0; c < p.c; c++) for (let y = 0; y < th; y++) out.set(p.d.subarray((c * ph + y) * pw, (c * ph + y) * pw + tw), (c * th + y) * tw);
  return { c: p.c, out };
}
// probabilities (nc,H,W) -> nc-1 ordered continuous lines (port of the kit's lines_from_probs, sizes in px at 10 px/um)
function unetLines(P, nc, H, W, u, maxUm) {
  const cum = new Float32Array(H * W), lines = []; let lo = new Float64Array(W).fill(1);
  for (let k = 0; k < nc - 1; k++) {
    for (let i = 0; i < H * W; i++) cum[i] = (k ? cum[i] : 0) + P[k * H * W + i];
    const hi = new Float64Array(W); for (let x = 0; x < W; x++) hi[x] = k === 0 ? H - 1 : Math.min(H - 1, lo[x] + (maxUm ? maxUm[k] : 12) * u);
    const y0 = new Float64Array(W), cost = new Float32Array(H * W);
    for (let x = 0; x < W; x++) { const a = Math.floor(lo[x]), b = Math.min(H, Math.floor(hi[x])); if (b <= a + 1) { y0[x] = a; continue; }
      let tot = 0; for (let y = a; y < b; y++) tot += 2 * cum[y * W + x] - 1; let c = 0, best = -Infinity, by = a;
      for (let y = a; y <= b; y++) { const v = c - (tot - c); if (v > best) { best = v; by = y; } cost[Math.min(H - 1, y) * W + x] = -v; if (y < b) c += 2 * cum[y * W + x] - 1; } y0[x] = by; }
    let mx = 1e-6; for (let i = 0; i < cost.length; i++) mx = Math.max(mx, Math.abs(cost[i])); for (let i = 0; i < cost.length; i++) cost[i] *= 50 / mx;
    const lo2 = new Float64Array(W), hi2 = new Float64Array(W); for (let x = 0; x < W; x++) { lo2[x] = Math.max(lo[x], y0[x] - 30); hi2[x] = Math.min(hi[x] + 1, y0[x] + 30); }
    const y = unetDp(cost, H, W, lo2, hi2, 8, 2); lines.push(y); lo = Float64Array.from(y);
  }
  return lines;
}
function unetDp(cost, H, W, lo, hi, sm, step) { const INF = 1e18; let prev = new Float64Array(H).fill(INF); for (let y = Math.floor(lo[0]); y < Math.floor(hi[0]); y++) prev[y] = cost[y * W];
  const back = new Int32Array(W * H);
  for (let x = 1; x < W; x++) { const cur = new Float64Array(H).fill(INF), a = Math.floor(lo[x]), b = Math.max(a + 1, Math.floor(hi[x]));
    for (let y = a; y < b && y < H; y++) { let best = INF, bi = y; for (let d = -step; d <= step; d++) { const yp = y - d; if (yp < 0 || yp >= H) continue; const v = prev[yp] + sm * d * d; if (v < best) { best = v; bi = yp; } } cur[y] = best + cost[y * W + x]; back[x * H + y] = bi; }
    let any = false; for (let y = a; y < b && y < H; y++) if (cur[y] < INF) { any = true; break; }
    if (!any) { let m = 0; for (let y = 1; y < H; y++) if (prev[y] < prev[m]) m = y; for (let y = a; y < b && y < H; y++) { cur[y] = prev[m] + cost[y * W + x]; back[x * H + y] = m; } }
    prev = cur; }
  const p = new Float64Array(W); let m = 0; for (let y = 1; y < H; y++) if (prev[y] < prev[m]) m = y; p[W - 1] = m; for (let x = W - 1; x > 0; x--) p[x - 1] = back[x * H + p[x]]; return p; }

// ---- contour lines (0.6): a boundary may turn back (undercuts). Polylines in result coords (x = column index, y = row).
function polyCross(P, x) { const ys = []; for (let i = 0; i < P.length - 1; i++) { const x0 = P[i][0], x1 = P[i + 1][0]; if ((x0 <= x && x1 > x) || (x1 <= x && x0 > x)) { const y0 = P[i][1], y1 = P[i + 1][1]; ys.push(y0 + (x - x0) * (y1 - y0) / (x1 - x0)); } } return ys.sort((a, b) => a - b); }
function basePoly(yb, W) { const P = [[-1, yb[0]]]; for (let x = 0; x < W; x++) P.push([x, yb[x]]); P.push([W, yb[W - 1]]); return P; }
function snapContour(pts, work, f, pxw) { // pts in work coords; move each point along the path normal to the strongest grey step within ±0.4 µm (DP, smooth)
  const w = work.w, h = work.h, px = work.px, g = (x, y) => { x = Math.max(0, Math.min(w - 1, x)); y = Math.max(0, Math.min(h - 1, y)); const x0 = Math.floor(x), y0 = Math.floor(y), x1 = Math.min(w - 1, x0 + 1), y1 = Math.min(h - 1, y0 + 1), tx = x - x0, ty = y - y0;
    const v = q => { const c = px[q]; return ((c >> 16) & 255) + ((c >> 8) & 255) + (c & 255); }; return (1 - ty) * ((1 - tx) * v(y0 * w + x0) + tx * v(y0 * w + x1)) + ty * ((1 - tx) * v(y1 * w + x0) + tx * v(y1 * w + x1)); };
  const R = []; for (let i = 0; i < pts.length - 1; i++) { const [ax, ay] = pts[i], [bx, by] = pts[i + 1], L = Math.hypot(bx - ax, by - ay), n = Math.max(1, Math.ceil(L)); for (let j = 0; j < n; j++) R.push([ax + (bx - ax) * j / n, ay + (by - ay) * j / n]); } R.push(pts[pts.length - 1]);
  const N = R.length, T = Math.max(1, Math.round(0.4 * pxw)), S = 2 * T + 1; if (N < 3) return pts;
  const nrm = R.map((p, i) => { const a = R[Math.max(0, i - 2)], b = R[Math.min(N - 1, i + 2)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [-dy / l, dx / l]; });
  const cost = new Float64Array(N * S); for (let i = 0; i < N; i++) for (let t = 0; t < S; t++) { const o = t - T, x = R[i][0] + nrm[i][0] * o, y = R[i][1] + nrm[i][1] * o; cost[i * S + t] = -Math.abs(g(x + nrm[i][0], y + nrm[i][1]) - g(x - nrm[i][0], y - nrm[i][1])) + 0.5 * Math.abs(o) ; }
  const acc = new Float64Array(S), back = new Int32Array(N * S); for (let t = 0; t < S; t++) acc[t] = cost[t];
  for (let i = 1; i < N; i++) { const nx = new Float64Array(S); for (let t = 0; t < S; t++) { let best = Infinity, bi = t; for (let d = -1; d <= 1; d++) { const u = t + d; if (u < 0 || u >= S) continue; const v = acc[u] + 6 * Math.abs(d); if (v < best) { best = v; bi = u; } } nx[t] = best + cost[i * S + t]; back[i * S + t] = bi; } acc.set(nx); }
  let t = T; { let b = Infinity; for (let u = 0; u < S; u++) if (acc[u] < b) { b = acc[u]; t = u; } } const out = new Array(N);
  for (let i = N - 1; i >= 0; i--) { const o = (i === 0 || i === N - 1) ? 0 : t - T; out[i] = [R[i][0] + nrm[i][0] * o, R[i][1] + nrm[i][1] * o]; t = back[i * S + t] || t; }
  return out.filter((p, i) => i % 2 === 0 || i === N - 1);
}
function applyContours(r, cs, isStack, work) { // cs: corrections with contour:true; updates r.cont, r.b (top crossing), r.thick
  if (!cs || !cs.length) return; const f = isStack ? 1 : r.f, W = r.W, nb = r.b.length; r.cont = new Array(nb).fill(null);
  for (const c of cs) { const k = c.boundary; if (k == null || !r.b[k] || !c.xs || c.xs.length < 2) continue;
    let pts = c.xs.map((x, i) => [x, c.ys[i]]); if (c.guided && work) pts = snapContour(pts, work, f, r.pxumOrig || r.PX * f);
    const Q = pts.map(p => [p[0] / f - 0.5, p[1] / f - 0.5]), P = r.cont[k] || basePoly(r.b[k], W);
    const near = q => { let bi = 0, bd = Infinity; for (let i = 0; i < P.length; i++) { const d = (P[i][0] - q[0]) ** 2 + (P[i][1] - q[1]) ** 2; if (d < bd) { bd = d; bi = i; } } return bi; };
    let iA = near(Q[0]), iB = near(Q[Q.length - 1]), seg = Q; if (iA > iB) { [iA, iB] = [iB, iA]; seg = Q.slice().reverse(); }
    r.cont[k] = P.slice(0, iA).concat(seg, P.slice(iB + 1)); }
  const ord = isStack ? r.b.map((_, k) => k) : [0, 1, 2, 3, 5, 4], polys = ord.map(k => r.cont[k] || basePoly(r.b[k], W));
  for (let k = 0; k < nb; k++) if (r.cont[k]) for (let x = 0; x < W; x++) { const ys = polyCross(r.cont[k], x); if (ys.length) r.b[k][x] = Math.round(ys[0]); }
  const colT = x => { const ev = []; polys.forEach((P, j) => { for (const y of polyCross(P, x)) ev.push([y, j]); }); ev.sort((a, b) => a[0] - b[0]); const par = new Uint8Array(polys.length), t = new Float64Array(polys.length + 1); let c = 0, prev = null;
    for (const [y, j] of ev) { if (prev !== null && c >= 0) t[c] += y - prev; par[j] ^= 1; c += par[j] ? 1 : -1; prev = y; } return t; };
  if (isStack) { const nL = r.thick.length; for (let x = 0; x < W; x++) { const t = colT(x); for (let i = 1; i < nL - 1; i++) r.thick[i][x] = t[i] / r.PX; } }
  else { const m = r.xUm.length; for (let i = 0; i < m; i++) { const x = Math.min(W - 1, Math.round(r.xUm[i] * r.PX)), t = colT(x);
      r.thick[0][i] = t[1] / r.PX; r.thick[1][i] = t[2] / r.PX; r.thick[2][i] = t[3] / r.PX; r.thick[3][i] = (t[4] + t[5]) / r.PX; r.thick[4][i] = (t[1] + t[2] + t[3] + t[4] + t[5]) / r.PX; r.thick[5][i] = t[4] / r.PX; r.thick[6][i] = t[5] / r.PX; } }
  r.contOrd = ord;
}
function traceTop(In, W, h, yTop) { // upper outline of a binary region (rows yTop..), left border to right border; work coords at f = 1
  // trace the upper outline (Moore neighbour, clockwise) from the left border to the right border
  const at = (x, y) => x >= 0 && x < W && y >= 0 && y < h && In[y * W + x]; let sy = 0; while (sy < h && !at(0, sy)) sy++; if (sy >= h) return null;
  const N8 = [[-1, 0], [-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1]]; let cx = 0, cy = sy, bx = 0, by = sy - 1; const pts = [[0, sy]];
  for (let it = 0; it < 4 * W * h && cx < W - 1; it++) { let s0 = N8.findIndex(v => v[0] === bx - cx && v[1] === by - cy); if (s0 < 0) s0 = 2; let found = false, pbx = bx, pby = by;
    for (let s2 = 1; s2 <= 8; s2++) { const dd = (s0 + s2) % 8, nx = cx + N8[dd][0], ny = cy + N8[dd][1]; if (at(nx, ny)) { bx = pbx; by = pby; cx = nx; cy = ny; found = true; break; } pbx = nx; pby = ny; }
    if (!found) break; pts.push([cx, cy]); }
  if (cx < W - 1) return null;
  const sm = pts.map((p, i) => { let sx = 0, sy2 = 0, n = 0; for (let j = Math.max(0, i - 2); j <= Math.min(pts.length - 1, i + 2); j++) { sx += pts[j][0]; sy2 += pts[j][1]; n++; } return [sx / n, sy2 / n]; });
  const out = []; for (let i = 0; i < sm.length; i++) if (i % 2 === 0 || i === sm.length - 1) out.push([sm[i][0] + 0.5, sm[i][1] + yTop + 0.5]);
  return out;
}
function unetContours(P, nc, H, W, lines, u) { // contours where the U-Net region of the lower layers turns back; P at u px/µm; returns [{k, pts}] in that grid
  const out = [], band = Math.round(6 * u);
  for (let k = 0; k < lines.length; k++) { const ln = lines[k]; let yTop = H, yBot = 0; for (let x = 0; x < W; x++) { yTop = Math.min(yTop, Math.floor(ln[x]) - band); yBot = Math.max(yBot, Math.ceil(ln[x]) + 2); } yTop = Math.max(0, yTop); yBot = Math.min(H - 1, yBot);
    const h = yBot - yTop + 1, M = new Uint8Array(W * h), In = new Uint8Array(W * h), q = [];
    for (let y = yTop; y <= yBot; y++) for (let x = 0; x < W; x++) { let cum = 0; for (let c = 0; c <= k; c++) cum += P[c * H * W + y * W + x]; const i = (y - yTop) * W + x; if (y >= ln[x] + 1) { In[i] = 1; q.push(i); } else if (cum < 0.5) M[i] = 1; }
    while (q.length) { const i = q.pop(), x = i % W; for (const j of [i - W, i + W, x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1]) if (j >= 0 && j < W * h && !In[j] && M[j]) { In[j] = 1; q.push(j); } }
    const pts = traceTop(In, W, h, yTop); if (!pts) continue; const C = pts.map(p => [p[0] - 0.5, p[1] - 0.5]); let back = 0; for (let x = 0; x < W && back < 3; x++) if (polyCross(C.concat([[W, C[C.length - 1][1]]]), x).length > 1) back++;
    if (back >= 3) out.push({ k, pts }); }
  return out;
}
function autoContour(r, k) { // stack result: lower layer of line k rising into the upper one (undercuts, columns). Returns pts in work coords or null.
  const W = r.W, H = r.H, G = r.grey, yb = r.b[k], px = r.PX, Lb = r.cfg.layers[k + 1], band = Math.ceil(Math.min(Lb.maxUm || 10, 15) * px), d = Math.max(2, Math.round(0.6 * px));
  const sA = [], sB = []; for (let x = 0; x < W; x += 2) { const y = yb[x]; for (let t = d; t < 2 * d; t++) { if (y - t >= 0) sA.push(G[(y - t) * W + x]); if (y + t < H) sB.push(G[(y + t) * W + x]); } }
  const ms = v => { const m = v.reduce((a, b) => a + b, 0) / v.length; return [m, Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / v.length) + 1]; }, [mA, sdA] = ms(sA), [mB, sdB] = ms(sB);
  if (Math.abs(mA - mB) < 1.5 * Math.min(sdA, sdB)) return null;
  let yTop = H, yBot = 0; for (let x = 0; x < W; x++) { yTop = Math.min(yTop, yb[x] - band); yBot = Math.max(yBot, yb[x] + 2); } yTop = Math.max(0, yTop); yBot = Math.min(H - 1, yBot);
  const h = yBot - yTop + 1, U = new Uint8Array(W * h), likeB = v => Math.abs(v - mB) < 2.5 * sdB && Math.abs(v - mB) * sdA < Math.abs(v - mA) * sdB;
  for (let x = 0; x < W; x++) for (let y = yTop; y <= yBot; y++) { const i = (y - yTop) * W + x; if (y >= yb[x]) U[i] = 2; else if (y >= yb[x] - band && likeB(G[y * W + x])) U[i] = 1; }
  // opening (square of side 2·ro+1, ro ≈ 0.2 µm) on candidates: drops specks and thin necks, then keep what is connected to the layer
  const ro = Math.max(1, Math.round(0.2 * px)), S = new Int32Array((W + 1) * (h + 1));
  for (let y = 0; y < h; y++) { let row = 0; for (let x = 0; x < W; x++) { row += U[y * W + x] ? 1 : 0; S[(y + 1) * (W + 1) + x + 1] = S[y * (W + 1) + x + 1] + row; } }
  const box = (Sa, x0, y0, x1, y1) => Sa[(y1 + 1) * (W + 1) + x1 + 1] - Sa[y0 * (W + 1) + x1 + 1] - Sa[(y1 + 1) * (W + 1) + x0] + Sa[y0 * (W + 1) + x0];
  const er = new Uint8Array(W * h); for (let y = ro; y < h - ro; y++) for (let x = ro; x < W - ro; x++) { const i = y * W + x; if (U[i] === 1 && box(S, x - ro, y - ro, x + ro, y + ro) === (2 * ro + 1) ** 2) er[i] = 1; }
  const E = new Int32Array((W + 1) * (h + 1)); for (let y = 0; y < h; y++) { let row = 0; for (let x = 0; x < W; x++) { row += er[y * W + x]; E[(y + 1) * (W + 1) + x + 1] = E[y * (W + 1) + x + 1] + row; } }
  const C = new Uint8Array(W * h); for (let y = 0; y < h; y++) for (let x = 0; x < W; x++) { const i = y * W + x; if (U[i] === 1 && box(E, Math.max(0, x - ro), Math.max(0, y - ro), Math.min(W - 1, x + ro), Math.min(h - 1, y + ro)) > 0) C[i] = 1; }
  const In = new Uint8Array(W * h), q = []; for (let i = 0; i < W * h; i++) if (U[i] === 2) { In[i] = 1; q.push(i); }
  while (q.length) { const i = q.pop(), x = i % W; for (const j of [i - W, i + W, x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1]) if (j >= 0 && j < W * h && !In[j] && C[j]) { In[j] = 1; q.push(j); } }
  return traceTop(In, W, h, yTop);
}
function contourLabels(r, isStack, w, h) { // label map at work resolution when contours exist
  const f = isStack ? 1 : r.f, W = r.W, ord = r.contOrd, polys = ord.map(k => r.cont[k] || basePoly(r.b[k], W)), o = new Uint8Array(w * h);
  for (let X = 0; X < w; X++) { const xr = (X + 0.5) / f - 0.5, ev = []; polys.forEach((P, j) => { for (const y of polyCross(P, xr)) ev.push([(y + 0.5) * f, j]); }); ev.sort((a, b) => a[0] - b[0]);
    const par = new Uint8Array(polys.length); let c = 0, e = 0; for (let Y = 0; Y < h; Y++) { while (e < ev.length && Y + (isStack ? 0 : 0.5) >= ev[e][0] - (isStack ? 0.5 : 0)) { const j = ev[e][1]; par[j] ^= 1; c += par[j] ? 1 : -1; e++; } o[Y * w + X] = Math.max(0, c); } }
  return o;
}

// ------------------------------------------------------------------ image toolbox shared by the domain modules (domains/<id>/detect.js use IMC.tools)
// Terminal (barrel) and strands are told apart by colour (2-means on CIE a*, b* of the metal); the terminal is the class on the outer rim of the part.
// Cavity = what the terminal encloses (strands touching the wall are opened away first); voids = non-metal inside the cavity; strands = watershed of the metal inside.
function edt2(mask, W, H, target) { // squared distance to the nearest pixel where mask === target (Felzenszwalb & Huttenlocher)
  const INF = 1e20, d = new Float64Array(W * H), f = new Float64Array(Math.max(W, H)), z = new Float64Array(Math.max(W, H) + 1), v = new Int32Array(Math.max(W, H)), out = new Float64Array(Math.max(W, H));
  for (let i = 0; i < W * H; i++) d[i] = (mask[i] ? 1 : 0) === target ? 0 : INF;
  const pass = (n, get, set) => { for (let q = 0; q < n; q++) f[q] = get(q); let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
    for (let q = 1; q < n; q++) { let s; while (true) { s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]); if (s <= z[k]) { k--; if (k < 0) { k = 0; break; } } else break; } k++; v[k] = q; z[k] = s; z[k + 1] = INF; }
    k = 0; for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; out[q] = (q - v[k]) * (q - v[k]) + f[v[k]]; } for (let q = 0; q < n; q++) set(q, out[q]); };
  for (let x = 0; x < W; x++) pass(H, y => d[y * W + x], (y, val) => { d[y * W + x] = val; });
  for (let y = 0; y < H; y++) pass(W, x => d[y * W + x], (x, val) => { d[y * W + x] = val; });
  return d;
}
function mErode(m, W, H, r) { const d = edt2(m, W, H, 0), o = new Uint8Array(W * H), r2 = r * r; for (let i = 0; i < o.length; i++) o[i] = m[i] && d[i] > r2 ? 1 : 0; return o; }
function mDilate(m, W, H, r) { const d = edt2(m, W, H, 1), o = new Uint8Array(W * H), r2 = r * r; for (let i = 0; i < o.length; i++) o[i] = m[i] || d[i] <= r2 ? 1 : 0; return o; }
const mOpen = (m, W, H, r) => mDilate(mErode(m, W, H, r), W, H, r), mClose = (m, W, H, r) => mErode(mDilate(m, W, H, r), W, H, r);
function ccLabel(m, W, H) { const lab = new Int32Array(W * H), st = new Int32Array(W * H), sizes = [0]; let n = 0;
  for (let i = 0; i < W * H; i++) if (m[i] && !lab[i]) { n++; let sp = 0, c = 0; st[sp++] = i; lab[i] = n;
    while (sp) { const p = st[--sp]; c++; const x = p % W, y = (p - x) / W;
      if (x > 0 && m[p - 1] && !lab[p - 1]) { lab[p - 1] = n; st[sp++] = p - 1; } if (x < W - 1 && m[p + 1] && !lab[p + 1]) { lab[p + 1] = n; st[sp++] = p + 1; }
      if (y > 0 && m[p - W] && !lab[p - W]) { lab[p - W] = n; st[sp++] = p - W; } if (y < H - 1 && m[p + W] && !lab[p + W]) { lab[p + W] = n; st[sp++] = p + W; } } sizes.push(c); }
  return { lab, n, sizes }; }
function largestCC(m, W, H) { const { lab, n, sizes } = ccLabel(m, W, H), o = new Uint8Array(W * H); if (!n) return o; let b = 1; for (let k = 2; k <= n; k++) if (sizes[k] > sizes[b]) b = k; for (let i = 0; i < o.length; i++) o[i] = lab[i] === b ? 1 : 0; return o; }
function fillHoles(m, W, H) { const out = new Uint8Array(W * H).fill(1), st = new Int32Array(W * H); let sp = 0; const push = p => { if (!m[p] && out[p]) { out[p] = 0; st[sp++] = p; } };
  for (let x = 0; x < W; x++) { push(x); push((H - 1) * W + x); } for (let y = 0; y < H; y++) { push(y * W); push(y * W + W - 1); }
  while (sp) { const p = st[--sp], x = p % W, y = (p - x) / W; if (x > 0) push(p - 1); if (x < W - 1) push(p + 1); if (y > 0) push(p - W); if (y < H - 1) push(p + W); } return out; }
function pctOf(arr, mask, q) { const v = []; for (let i = 0; i < arr.length; i++) if (!mask || mask[i]) v.push(arr[i]); if (!v.length) return 0; const s = Float64Array.from(v).sort(); return s[Math.min(s.length - 1, Math.max(0, Math.floor(q * (s.length - 1))))]; }
function otsuR(vals, lo, hi) { const nb = 256, h = new Float64Array(nb); let n = 0; for (const v of vals) { const b = Math.max(0, Math.min(nb - 1, Math.floor((v - lo) / (hi - lo) * nb))); h[b]++; n++; }
  let sum = 0; for (let i = 0; i < nb; i++) sum += i * h[i]; let wB = 0, sB = 0, best = 0, bt = 0; for (let i = 0; i < nb; i++) { wB += h[i]; if (!wB) continue; const wF = n - wB; if (!wF) break; sB += i * h[i]; const mB = sB / wB, mF = (sum - sB) / wF, v = wB * wF * (mB - mF) ** 2; if (v > best) { best = v; bt = i; } }
  return lo + (bt + 1) / nb * (hi - lo); }
function labImage(px) { const n = px.length, L = new Float32Array(n), A = new Float32Array(n), B = new Float32Array(n), lin = new Float64Array(256);
  for (let i = 0; i < 256; i++) { const v = i / 255; lin[i] = v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); } const f = t => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
  for (let i = 0; i < n; i++) { const c = px[i], r = lin[(c >> 16) & 255], g = lin[(c >> 8) & 255], b = lin[c & 255];
    const fx = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047), fy = f(0.2126 * r + 0.7152 * g + 0.0722 * b), fz = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883);
    L[i] = 116 * fy - 16; A[i] = 500 * (fx - fy); B[i] = 200 * (fy - fz); } return { L, A, B }; }

function scaleBarAnyCorner(img, um) { // green bar in the top-left corner (usual) or top-right corner (crimp images)
  const v = scaleBar(img, um); if (v > 0) return v; const w = img.w, hTop = Math.ceil(0.2 * img.h), o = new Int32Array(w * img.h);
  for (let y = 0; y < hTop; y++) for (let x = 0; x < w; x++) o[y * w + x] = img.px[y * w + (w - 1 - x)];
  return scaleBar({ w, h: img.h, px: o }, um); }

// ------------------------------------------------------------------ optional pre-filters before detection (0.6.2)
// o = { on, denoise (0|1|2: median 3x3 / 5x5), flat (µm, 0 = off: uneven lighting removed by dividing by a wide blur), wb (grey-world white balance), auto (stretch P0.5–P99.5),
//       bright (-100..100), contrast (-100..100), gamma (0.3..3), sat (0..3), clahe (0 = off, else clip limit), sharpen (0..3) }. Green scale-bar pixels are never changed.
// Order: denoise, flat, white balance, auto levels, brightness/contrast/gamma, saturation, CLAHE, sharpen. Geometry never changes, so lines and corrections stay valid.
function preActive(o) { return !!(o && o.on && (o.denoise || o.flat > 0 || o.wb || o.auto || o.bright || o.contrast || (o.gamma && o.gamma !== 1) || (o.sat != null && o.sat !== 1) || o.clahe > 0 || o.sharpen > 0)); }
function preFilter(img, o, pxum) {
  const W = img.w, H = img.h, n = W * H, src = img.px; if (!preActive(o)) return img;
  const R = new Float32Array(n), G = new Float32Array(n), B = new Float32Array(n), keep = new Uint8Array(n);
  for (let i = 0; i < n; i++) { const c = src[i], r = (c >> 16) & 255, g = (c >> 8) & 255, b = c & 255; R[i] = r; G[i] = g; B[i] = b; if (g - Math.max(r, b) > 50) keep[i] = 1; }
  const ch = [R, G, B], lum = i => 0.299 * R[i] + 0.587 * G[i] + 0.114 * B[i];
  if (o.denoise) { const h = o.denoise > 1 ? 2 : 1, win = new Float32Array((2 * h + 1) ** 2);
    for (const C of ch) { const c0 = Float32Array.from(C); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let k = 0; for (let dy = -h; dy <= h; dy++) { const yy = clampI(y + dy, 0, H - 1); for (let dx = -h; dx <= h; dx++) win[k++] = c0[yy * W + clampI(x + dx, 0, W - 1)]; } win.sort(); C[y * W + x] = win[k >> 1]; } } }
  if (o.flat > 0) { // background = wide Gaussian of the luminance, computed on a reduced copy; each pixel is divided by it (gain kept at the global mean)
    const f = Math.max(1, Math.round(Math.min(W, H) / 200)), w2 = Math.ceil(W / f), h2 = Math.ceil(H / f), sm = new Float32Array(w2 * h2), cnt = new Float32Array(w2 * h2);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const j = Math.floor(y / f) * w2 + Math.floor(x / f); sm[j] += lum(y * W + x); cnt[j]++; } for (let j = 0; j < sm.length; j++) sm[j] /= cnt[j];
    const bg = blur(sm, w2, h2, Math.max(1, o.flat * (pxum > 0 ? pxum : 10) / f)); let mu = 0; for (const v of bg) mu += v; mu /= bg.length;
    for (let y = 0; y < H; y++) { const fy = Math.min(h2 - 1, Math.max(0, (y + 0.5) / f - 0.5)), y0 = Math.floor(fy), y1 = Math.min(h2 - 1, y0 + 1), ty = fy - y0;
      for (let x = 0; x < W; x++) { const fx = Math.min(w2 - 1, Math.max(0, (x + 0.5) / f - 0.5)), x0 = Math.floor(fx), x1 = Math.min(w2 - 1, x0 + 1), tx = fx - x0;
        const v = (1 - ty) * ((1 - tx) * bg[y0 * w2 + x0] + tx * bg[y0 * w2 + x1]) + ty * ((1 - tx) * bg[y1 * w2 + x0] + tx * bg[y1 * w2 + x1]), k = mu / Math.max(1, v), i = y * W + x; R[i] *= k; G[i] *= k; B[i] *= k; } } }
  if (o.wb) { const m = [0, 0, 0]; let c = 0; for (let i = 0; i < n; i += 3) if (!keep[i]) { m[0] += R[i]; m[1] += G[i]; m[2] += B[i]; c++; } const g = (m[0] + m[1] + m[2]) / 3;
    ch.forEach((C, k) => { const a = m[k] > 0 ? g / m[k] : 1; for (let i = 0; i < n; i++) C[i] *= a; }); }
  if (o.auto) { const v = []; for (let i = 0; i < n; i += 4) if (!keep[i]) v.push(lum(i)); const s = Float32Array.from(v).sort(), lo = s[Math.floor(0.005 * (s.length - 1))], hi = s[Math.floor(0.995 * (s.length - 1))], a = 255 / Math.max(1, hi - lo);
    for (const C of ch) for (let i = 0; i < n; i++) C[i] = (C[i] - lo) * a; }
  const br = (o.bright || 0) * 1.28, ct = 1 + (o.contrast || 0) / 100, ga = o.gamma > 0 ? o.gamma : 1;
  if (br || ct !== 1 || ga !== 1) for (const C of ch) for (let i = 0; i < n; i++) { let v = (C[i] - 128) * ct + 128 + br; if (ga !== 1) v = 255 * Math.pow(clamp01(v / 255), 1 / ga); C[i] = v; }
  if (o.sat != null && o.sat !== 1) { const s2 = Math.max(0, o.sat); for (let i = 0; i < n; i++) { const Y = lum(i); R[i] = Y + s2 * (R[i] - Y); G[i] = Y + s2 * (G[i] - Y); B[i] = Y + s2 * (B[i] - Y); } }
  if (o.clahe > 0) { // contrast-limited adaptive histogram equalisation of the luminance, 8 × 8 tiles, bilinear between tiles; RGB scaled by L'/L to keep the hue
    const L = new Float32Array(n); for (let i = 0; i < n; i++) L[i] = clampI(Math.round(lum(i)), 0, 255);
    const nt = 8, tw = W / nt, th = H / nt, maps = []; for (let ty = 0; ty < nt; ty++) for (let tx = 0; tx < nt; tx++) { const hs = new Float64Array(256); let c = 0;
      for (let y = Math.floor(ty * th); y < Math.floor((ty + 1) * th); y++) for (let x = Math.floor(tx * tw); x < Math.floor((tx + 1) * tw); x++) { hs[L[y * W + x]]++; c++; }
      const lim = Math.max(1, o.clahe * c / 256); let ex = 0; for (let v = 0; v < 256; v++) if (hs[v] > lim) { ex += hs[v] - lim; hs[v] = lim; } for (let v = 0; v < 256; v++) hs[v] += ex / 256;
      const m = new Float32Array(256); let cum = 0; for (let v = 0; v < 256; v++) { cum += hs[v]; m[v] = 255 * cum / Math.max(1, c); } maps.push(m); }
    for (let y = 0; y < H; y++) { const fy = Math.min(nt - 1, Math.max(0, (y + 0.5) / th - 0.5)), y0 = Math.floor(fy), y1 = Math.min(nt - 1, y0 + 1), wy = fy - y0;
      for (let x = 0; x < W; x++) { const fx = Math.min(nt - 1, Math.max(0, (x + 0.5) / tw - 0.5)), x0 = Math.floor(fx), x1 = Math.min(nt - 1, x0 + 1), wx = fx - x0, i = y * W + x, l = L[i];
        const v = (1 - wy) * ((1 - wx) * maps[y0 * nt + x0][l] + wx * maps[y0 * nt + x1][l]) + wy * ((1 - wx) * maps[y1 * nt + x0][l] + wx * maps[y1 * nt + x1][l]), k = v / Math.max(1, lum(i)); R[i] *= k; G[i] *= k; B[i] *= k; } } }
  if (o.sharpen > 0) for (const C of ch) { const b = blur(C, W, H, 1); for (let i = 0; i < n; i++) C[i] += o.sharpen * (C[i] - b[i]); }
  const out = new Int32Array(n); for (let i = 0; i < n; i++) out[i] = keep[i] ? src[i] : (clampI(Math.round(R[i]), 0, 255) << 16) | (clampI(Math.round(G[i]), 0, 255) << 8) | clampI(Math.round(B[i]), 0, 255);
  return { w: W, h: H, px: out };
}

// ------------------------------------------------------------------ domain registry (MicroStrata 0.6.2): one module per domain, see domains/README.md
const domains = {}, domainOrder = [];
function registerDomain(def) { if (!def || !def.id) throw new Error('registerDomain: id missing'); if (!domains[def.id]) domainOrder.push(def.id); domains[def.id] = Object.assign(domains[def.id] || {}, def); return domains[def.id]; }
const tools = { traceTop, preFilter, edt2, mErode, mDilate, mOpen, mClose, ccLabel, largestCC, fillHoles, pctOf, otsuR, labImage, downsample, blur, scaleBar, scaleBarAnyCorner, greyWindow, turbo };
const api = { meanCI, domains, domainOrder, registerDomain, tools, scaleBarAnyCorner, preFilter, preActive, BOUNDARY_NAMES, LAYER_NAMES, PHASE_COL, PHASE_NAMES, CUES, GR, defaultParams, analyse, analyseStack, scaleBar, rotateCrop, inpaintGreen, stats, median, otsu,
  phaseMap, falseColour, traceColour, traceWindow, labelMap, phaseMapStack, greyWindow, windowAround, turbo, blur,
  stackSample3, stackReflow, stackSample3Generic, stackBlank, syncLines, lineName, anchorOf, stackProblems, stackSummary, stackToText, parseStack, parseOnnx, unetRun, unetTile, unetLines, applyContours, contourLabels, polyCross, autoContour, unetContours };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.IMC = api;
})(typeof self !== 'undefined' ? self : this);
