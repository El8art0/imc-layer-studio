import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { reflowImage, PX, BAR_UM, TRUE_UM } from './synthetic.mjs';

const IMC = createRequire(import.meta.url)('../app/core.js');
const near = (got, want, tol, what) => assert.ok(Math.abs(got - want) <= tol, `${what} : ${got}, attendu ${want} ± ${tol}`);
const layerMean = (r, i) => IMC.stats(r.thick[i])[0];

test('statistiques : moyenne, écart type, médiane, min, max', () => {
  const [m, sd, med, , , min, max] = IMC.stats([4, 1, 3, 2, 5]);
  assert.equal(m, 3); near(sd, Math.SQRT2, 1e-9, 'écart type'); assert.equal(med, 3); assert.equal(min, 1); assert.equal(max, 5);
});

test('échelle lue sur la barre verte', () => {
  near(IMC.scaleBar(reflowImage(), BAR_UM), PX, 0.03 * PX, 'px/µm');
});

test('sans barre verte, l\'échelle est NaN (à saisir à la main)', () => {
  assert.ok(Number.isNaN(IMC.scaleBar(reflowImage({ bar: false }), BAR_UM)));
});

test('pile reflow : retrouve les épaisseurs connues', () => {
  const r = IMC.analyseStack(reflowImage(), IMC.stackReflow(), PX, true, []);
  near(layerMean(r, 1), TRUE_UM.imc, 0.2, 'IMC (µm)');
  near(layerMean(r, 2), TRUE_UM.ni, 0.2, 'Ni (µm)');
});

test('pile reflow : une IMC plus épaisse donne une mesure plus grande', () => {
  const r = IMC.analyseStack(reflowImage({ imc: 5 }), IMC.stackReflow(), PX, true, []);
  near(layerMean(r, 1), 5, 0.3, 'IMC (µm)');
});

test('les lignes restent dans l\'ordre, sans croisement', () => {
  const r = IMC.analyseStack(reflowImage(), IMC.stackReflow(), PX, true, []);
  for (let k = 1; k < r.b.length; k++) for (let x = 0; x < r.W; x++) assert.ok(r.b[k][x] >= r.b[k - 1][x], `ligne ${k}, x=${x}`);
});

test('fichier .imcstack : écriture puis relecture à l\'identique', () => {
  for (const s of [IMC.stackReflow(), IMC.stackSample3Generic()]) {
    const text = IMC.stackToText(s), back = IMC.parseStack(text);
    assert.equal(IMC.stackToText(back), text);
    assert.deepEqual(back.layers, s.layers);
    assert.equal(IMC.stackProblems(back), null);
  }
});
