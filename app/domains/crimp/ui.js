/* MicroStrata domain module: CRIMP, page part (results table, legend, files). Loaded in the page only, after detect.js.
 * h = helpers given by the app: { esc, sw, gr } (see domains/README.md). */
(function (IMC) {
'use strict';
function rows(r) { const c = r.crimp, mm = v => (v / 1e6).toFixed(4); return [['#ff2020', 'Void rate', c.voidPct.toFixed(2) + ' %', 'void / crimp cavity'], ['#00aaff', 'Compaction', c.compactPct.toFixed(1) + ' %', 'strands / crimp cavity'],
  ['#00aaff', 'Strands', String(c.nStrands), 'mean ' + Math.round(c.strandMeanUm2) + ' ± ' + Math.round(c.strandSdUm2) + ' µm²'], [null, 'Crimp cavity', mm(c.cavityUm2) + ' mm²', ''], [null, 'Strands area', mm(c.wireUm2) + ' mm²', ''], ['#ff2020', 'Void area', mm(c.voidUm2) + ' mm²', ''], ['#e0c860', 'Terminal', mm(c.termUm2) + ' mm²', '']]; }
IMC.registerDomain({ id: 'crimp', ui: {
  lines: false, blendAlpha: 1,
  hide: ['#tabs [data-tab=fix]', '#toolSeg [data-t=poly]', '#toolSeg [data-t=free]', '#toolSeg [data-t=brush]', '#edgeSeg', '#edgeSec'],
  table(r, h) { const R = rows(r); return { head: '<th>Crimp</th><th>Value</th><th></th>',
    body: R.map(([col, n, v, note]) => `<tr><td><span class="sw" style="background:${col || 'transparent'};${col ? '' : 'border-color:transparent'}"></span>${h.esc(n)}</td><td>${h.esc(v)}</td><td class="hint">${h.esc(note)}</td></tr>`).join(''),
    mini: R.slice(0, 3).map(([col, n, v]) => `<span style="white-space:nowrap"><span class="sw" style="background:${col}"></span>${h.esc(n)} <b>${h.esc(v)}</b></span>`).join(' · ') }; },
  legend(r, mode, h) { return mode === 'image' ? '<span class="lt">Crimp</span> Blend shows the void and strand masks'
    : mode === 'false' ? '<span class="lt">False colour</span>' + h.gr('linear-gradient(90deg,#30123b,#4686fb,#1ae4b6,#a2fc3c,#fabb39,#e4460a,#7a0403)', 'dark → bright (2–98 % of the image)') + h.sw('#ffffff', 'Void') + '<span class="hint"> · the void mask is saved as _void_mask.png</span>'
    : '<span class="lt">Crimp</span>' + h.sw('#ff2020', 'Void') + h.sw('#00aaff', 'Strands (neighbours in different colours)') + '<span class="hint"> · terminal and background: image</span>'; },
  csv(r) { let s = 'strand,area_um2\n'; r.crimp.strandAreas.forEach((a, i) => s += (i + 1) + ',' + a.toFixed(1) + '\n'); return { suffix: '_strands.csv', text: s }; },
  summary(r) { return rows(r).map(([, n, v, note]) => `${n}\t${v}${note ? '\t' + note : ''}\n`).join('') + 'Corrections: none (crimp profile)\n'; },
  images: [{ suffix: '_void_mask.png', view: 'voidmask' }],
  rows(r) { return rows(r).map(([, n, v]) => ({ layer: n, value: v })); } } });
})(IMC);
