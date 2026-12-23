/* MicroStrata domain module: CRIMP, page part (results table, legend, files). Loaded in the page only, after detect.js.
 * h = helpers given by the app: { esc, sw, gr } (see domains/README.md). */
(function (IMC) {
'use strict';
const log = l => [l.split && l.split + ' split', l.joined && l.joined + ' joined', l.added && l.added + ' added', l.removed && l.removed + ' removed', l.ignored && l.ignored + ' without effect (not on metal)'].filter(Boolean).join(', ') || 'strands confirmed, none changed';
function rows(r) { const c = r.crimp, mm = v => (v / 1e6).toFixed(4); return (c.dL ? [['#ff9800', 'Void to check', 'threshold ' + (c.dL > 0 ? '+' : '') + c.dL, 'the cavity did not come out closed with the automatic brightness threshold: check the void mask']] : []).concat((c.doubts || []).length ? [['#ff9800', 'Strands to check', String(c.nStrands), c.doubts.join(', ') + ': compare with the image, correct with Pick strand']] : []).concat(r.pxumOrig > 10 ? [['#ff9800', 'Scale to check', r.pxumOrig.toFixed(2) + ' px/µm', 'too fine for a crimp: type the bar length (e.g. 1000 µm) in Set up. Areas are wrong until then; void rate and strand count are not affected']] : []).concat([['#ff2020', 'Void rate', c.voidPct.toFixed(2) + ' %', 'void / crimp cavity'], ['#00aaff', 'Fill ratio', c.compactPct.toFixed(1) + ' %', 'strands / crimp cavity'],
  ['#00aaff', 'Strands', String(c.nStrands), 'mean ' + Math.round(c.strandMeanUm2) + ' ± ' + Math.round(c.strandSdUm2) + ' µm²'], ...(c.markLog ? [['#ffffff', 'Marked by hand', c.marked + ' of ' + c.nStrands, log(c.markLog)]] : []), [null, 'Crimp cavity', mm(c.cavityUm2) + ' mm²', ''], [null, 'Strands area', mm(c.wireUm2) + ' mm²', ''], ['#ff2020', 'Void area', mm(c.voidUm2) + ' mm²', ''], ['#e0c860', 'Terminal', mm(c.termUm2) + ' mm²', '']]); }
IMC.registerDomain({ id: 'crimp', ui: {
  lines: false, blendAlpha: 1,
  tools: [{ t: 'strand', label: 'Pick strand', view: 'blend', title: 'Mark strands by hand to check or correct the count',
    hint: 'Click = this is one strand · two clicks in one cell = split it · drag over several cells = join them · Shift+click = not a strand · click a mark again = remove it · Ctrl+Z = undo' }],
  drawMark(o, m, X, Y, draft) { // X, Y = screen coordinates of the points of the mark
    o.save(); o.lineCap = o.lineJoin = 'round'; for (const [c, w] of [['#000000', 6], [m.not ? '#ff4040' : '#ffffff', 3]]) { o.strokeStyle = o.fillStyle = c; o.lineWidth = w;
      if (m.not) { o.beginPath(); o.moveTo(X[0] - 6, Y[0] - 6); o.lineTo(X[0] + 6, Y[0] + 6); o.moveTo(X[0] + 6, Y[0] - 6); o.lineTo(X[0] - 6, Y[0] + 6); o.stroke(); continue; }
      if (X.length > 1) { o.beginPath(); X.forEach((x, i) => i ? o.lineTo(x, Y[i]) : o.moveTo(x, Y[i])); o.stroke(); } o.beginPath(); o.arc(X[0], Y[0], w + 1, 0, 7); o.fill(); } o.restore(); },
  hide: ['#tabs [data-tab=fix]', '#toolSeg [data-t=poly]', '#toolSeg [data-t=free]', '#toolSeg [data-t=brush]', '#edgeSeg', '#edgeSec'],
  table(r, h) { const R = rows(r); return { head: '<th>Crimp</th><th>Value</th><th></th>',
    body: R.map(([col, n, v, note]) => `<tr><td><span class="sw" style="background:${col || 'transparent'};${col ? '' : 'border-color:transparent'}"></span>${h.esc(n)}</td><td>${h.esc(v)}</td><td class="hint">${h.esc(note)}</td></tr>`).join(''),
    mini: R.slice(0, 3 + R.findIndex(q => q[1] === 'Void rate')).map(([col, n, v]) => `<span style="white-space:nowrap"><span class="sw" style="background:${col}"></span>${h.esc(n)} <b>${h.esc(v)}</b></span>`).join(' · ') }; },
  legend(r, mode, h) { return mode === 'image' ? '<span class="lt">Crimp</span> Blend shows the void and strand masks'
    : mode === 'false' ? '<span class="lt">False colour</span>' + h.gr('linear-gradient(90deg,#30123b,#4686fb,#1ae4b6,#a2fc3c,#fabb39,#e4460a,#7a0403)', 'dark → bright (2–98 % of the image)') + h.sw('#ffffff', 'Void') + '<span class="hint"> · the void mask is saved as _void_mask.png</span>'
    : '<span class="lt">Crimp</span>' + h.sw('#ff2020', 'Void') + h.sw('#00aaff', 'Strands (neighbours in different colours)') + '<span class="hint"> · terminal and background: image</span>'; },
  csv(r) { let s = 'strand,area_um2\n'; r.crimp.strandAreas.forEach((a, i) => s += (i + 1) + ',' + a.toFixed(1) + '\n'); return { suffix: '_strands.csv', text: s }; },
  summary(r) { return rows(r).map(([, n, v, note]) => `${n}\t${v}${note ? '\t' + note : ''}\n`).join(''); },
  images: [{ suffix: '_void_mask.png', view: 'voidmask' }],
  rows(r) { return rows(r).map(([, n, v]) => ({ layer: n, value: v })); } } });
})(IMC);
