// Prepares the pages of the GitHub wiki: the user guide (docs/wiki/) and the measurement methods with their maths (docs/methods/).
// Usage: node scripts/build-wiki.mjs <folder>          (writes the pages; stops if a link between pages is broken)
import { readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..'), guide = join(root, 'docs/wiki'), methods = join(root, 'docs/methods');
const md = dir => readdirSync(dir).filter(f => f.endsWith('.md')).sort(), read = (dir, f) => readFileSync(join(dir, f), 'utf8');

// 03-dynamic-programming.md → Maths-3-Dynamic-programming; README.md → Measurement-methods
export const pageOf = f => f === 'README.md' ? 'Measurement-methods' : f.replace(/^0?(\d+)-(.)(.*)\.md$/, (_, n, a, b) => `Maths-${n}-${a.toUpperCase()}${b}`);

export function pages() {
  const out = Object.fromEntries(md(guide).map(f => [f.slice(0, -3), read(guide, f)])), files = md(methods), chapters = files.filter(f => f !== 'README.md');
  for (const f of files) {
    let t = read(methods, f).replace(/\]\((README|\d\d-[\w-]+)\.md(#[^)]*)?\)/g, (_, n, a = '') => `](${pageOf(n + '.md')}${a})`);
    t = t.replace(/\[(\d\d-[\w-]+)\.md\]/g, (_, n) => `[${pageOf(n + '.md').replace(/^Maths-/, '').replace(/-/g, ' ')}]`);
    const i = chapters.indexOf(f), link = (g, s) => g ? `[${s}](${pageOf(g)})` : '';
    if (i >= 0) t = t.trimEnd() + '\n\n---\n' + [link(chapters[i - 1], '← Previous'), '[All the methods](Measurement-methods)', link(chapters[i + 1], 'Next →')].filter(Boolean).join(' · ') + '\n';
    out[pageOf(f)] = t;
  }
  for (const [name, t] of Object.entries(out)) for (const [, l] of t.matchAll(/\]\(([^)\s:]+)\)/g)) {
    const p = l.split('#')[0]; if (p && !out[p]) throw new Error(`${name}: link to a page that does not exist: ${l}`);
  }
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dir = process.argv[2]; if (!dir) throw new Error('Usage: node scripts/build-wiki.mjs <folder>');
  const all = pages(); mkdirSync(dir, { recursive: true });
  for (const [name, t] of Object.entries(all)) writeFileSync(join(dir, name + '.md'), t);
  console.log(`${Object.keys(all).length} pages in ${dir}`);
}
