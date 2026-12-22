import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { reflowImage, PX, BAR_UM, TRUE_UM } from './synthetic.mjs';

const IMC = createRequire(import.meta.url)('../app/core.js');
const near = (got, want, tol, what) => assert.ok(Math.abs(got - want) <= tol, `${what}: ${got}, expected ${want} ± ${tol}`);
const layerMean = (r, i) => IMC.stats(r.thick[i])[0];

test('statistics: mean, SD, median, min, max', () => {
  const [m, sd, med, , , min, max] = IMC.stats([4, 1, 3, 2, 5]);
  assert.equal(m, 3); near(sd, Math.SQRT2, 1e-9, 'SD'); assert.equal(med, 3); assert.equal(min, 1); assert.equal(max, 5);
});

test('scale read from the green bar', () => {
  near(IMC.scaleBar(reflowImage(), BAR_UM), PX, 0.03 * PX, 'px/µm');
});

test('without a green bar the scale is NaN (typed by hand)', () => {
  assert.ok(Number.isNaN(IMC.scaleBar(reflowImage({ bar: false }), BAR_UM)));
});

test('reflow stack: finds the known thicknesses', () => {
  const r = IMC.analyseStack(reflowImage(), IMC.stackReflow(), PX, true, []);
  near(layerMean(r, 1), TRUE_UM.imc, 0.2, 'IMC (µm)');
  near(layerMean(r, 2), TRUE_UM.ni, 0.2, 'Ni (µm)');
});

test('reflow stack: a thicker IMC gives a larger value', () => {
  const r = IMC.analyseStack(reflowImage({ imc: 5 }), IMC.stackReflow(), PX, true, []);
  near(layerMean(r, 1), 5, 0.3, 'IMC (µm)');
});

test('lines stay in order and never cross', () => {
  const r = IMC.analyseStack(reflowImage(), IMC.stackReflow(), PX, true, []);
  for (let k = 1; k < r.b.length; k++) for (let x = 0; x < r.W; x++) assert.ok(r.b[k][x] >= r.b[k - 1][x], `line ${k}, x=${x}`);
});

test('.imcstack file: written and read back unchanged', () => {
  for (const s of [IMC.stackReflow(), IMC.stackSample3Generic()]) {
    const text = IMC.stackToText(s), back = IMC.parseStack(text);
    assert.equal(IMC.stackToText(back), text);
    assert.deepEqual(back.layers, s.layers);
    assert.equal(IMC.stackProblems(back), null);
  }
});
