import test from 'node:test';
import assert from 'node:assert/strict';
import { pages } from '../scripts/build-wiki.mjs';

test('wiki: every chapter of the methods has a page, in the menu, and links between pages exist', () => {
  const all = pages(), maths = Object.keys(all).filter(p => /^Maths-\d+-/.test(p));   // pages() throws on a broken link
  assert.ok(maths.length >= 11);
  for (const p of [...maths, 'Measurement-methods']) assert.ok(all._Sidebar.includes(`](${p})`), `${p} is missing in docs/wiki/_Sidebar.md`);
});
