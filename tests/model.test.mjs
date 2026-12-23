// A model is published only if it opens in the app, gives away no name. Its weak points are written on the card.
import test from 'node:test';
import assert from 'node:assert/strict';
import { checkModel, card, warnings } from '../scripts/check-model.mjs';

// smallest ONNX file the app can read: one 1x1 convolution with 7 outputs
const varint = n => { const o = []; while (n > 127) { o.push(n & 127 | 128); n = Math.floor(n / 128); } o.push(n); return o; };
const num = (f, n) => Buffer.from([...varint(f * 8), ...varint(n)]), len = (f, v) => { const b = Buffer.from(v); return Buffer.concat([Buffer.from([...varint(f * 8 + 2), ...varint(b.length)]), b]); };
const io = (f, name) => len(f, len(1, name));
const onnx = (info, extra = []) => Buffer.concat([
  len(7, Buffer.concat([
    len(1, Buffer.concat([len(1, 'input'), len(1, 'w'), len(2, 'out'), len(4, 'Conv')])),
    len(5, Buffer.concat([num(1, 7), num(1, 3), num(1, 1), num(1, 1), num(2, 1), len(8, 'w'), len(9, Buffer.alloc(84))])),
    io(11, 'input'), io(12, 'out')])),
  ...[['imc_unet', JSON.stringify(info)], ...extra].map(([k, v]) => len(14, Buffer.concat([len(1, k), len(2, v)])))]);

const GOOD = { name: 'Sample 3 U-Net', status: 'recommended', network: 'U-Net', classes: ['Al2O3', 'Ni', 'Ni_side_IMC', 'Sn_rich_alloy', 'Cu6Sn5', 'Cu3Sn', 'Cu'], px_per_um: 10, n_train: 12, n_test: 4, test_error_um: 0.15, detector_error_um: 0.22 };
const errors = (change, extra, tag = 'model-sample3-v1') => checkModel(onnx({ ...GOOD, ...change }, extra), null, tag).errors.join(' | ');

test('a good model passes and its card gives layers and errors', () => {
  assert.equal(errors({}), '');
  const text = card(GOOD, 'model-sample3-v1', 'IMC_model_sample3_v1.onnx', 'abc'); assert.match(text, /0\.15 µm\*\* \(automatic detection: 0\.22 µm\)/); assert.match(text, /Cu6Sn5, Cu3Sn/); assert.doesNotMatch(text, /WARNING/);
});
test('names and private fields are refused', () => {
  assert.match(errors({ images: ['x'] }), /must not be published: images/); assert.match(errors({ name: 'from plate12_a.png' }), /image name/);
  assert.match(errors({}, [['notes', 'x']]), /extra metadata/);
});
test('settings the app needs are accepted, as numbers only', () => {
  assert.equal(errors({ multiple_of: 16, search_um: [null, 4, 3, 40, 12, 5] }), '');
  assert.match(errors({ search_um: ['plate 12', 4, 3, 40, 12, 5] }), /search_um/); assert.match(errors({ search_um: [4] }), /search_um/); assert.match(errors({ multiple_of: 'x' }), /multiple_of/);
});
test('a model that is not better, or not tested enough, can be published but its card says so', () => {
  const says = (change, text) => { assert.equal(errors(change), ''); assert.match(card({ ...GOOD, ...change }, 'model-sample3-v1', 'x.onnx', 'abc'), text); };
  assert.deepEqual(warnings(GOOD), []);
  says({ test_error_um: 0.3 }, /\[!WARNING\]\n> - It is not more accurate than the automatic detection \(0\.30 µm against 0\.22 µm\)/);
  says({ test_error_um: null }, /has not been measured/); says({ detector_error_um: undefined }, /not been compared/);
  says({ n_test: 2 }, /only 2 images/); says({ n_test: 0 }, /not tested on separate images/); says({ status: 'trial' }, /trial model/);
});
test('wrong tag or missing stack file is refused', () => {
  assert.match(errors({}, [], 'v0.6.0'), /not like/); assert.match(errors({ classes: ['a', 'b', 'c', 'd', 'e', 'f', 'g'] }), /imcstack file is missing/);
});
test('a model of another domain, or one that finds regions, says so on its card', () => {
  assert.equal(errors({ domain: 'soldering', task: 'layers', test_error_pct: null }), '');
  const crimp = { domain: 'crimp', task: 'regions', test_error_um: null, detector_error_um: null, search_um: null, test_error_pct: 2.5, detector_error_pct: 4 };
  const classes = ['background', 'terminal', 'strand', 'border', 'void', 'other', 'edge']; assert.equal(errors({ ...crimp, classes }, [], 'model-crimp-v1'), '');
  const text = card({ ...GOOD, ...crimp, classes }, 'model-crimp-v1', 'x.onnx', 'abc'); assert.match(text, /2\.50 %\*\* \(automatic detection: 4\.00 %\)/); assert.match(text, /Domain \| crimp/); assert.doesNotMatch(text, /WARNING|0\.5\.0|µm\*\*/);
  assert.match(card({ ...GOOD, ...crimp, classes, test_error_pct: 5 }, 'model-crimp-v1', 'x.onnx', 'abc'), /5\.00 % against 4\.00 %/);
  assert.match(errors({ ...crimp, classes, test_error_um: 0.2 }), /test_error_um must be null/);
  assert.match(errors({ domain: 'plate 12' }), /unknown domain/); assert.match(errors({ task: 'x' }), /unknown task/); assert.match(errors({ test_error_pct: 'plate 12' }), /test_error_pct/);
});
