import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

// Every class in the stylesheet should be used somewhere in the app. Dead rules pile up in one big file,
// take names a new class wants (`.h3` was one), and make a change look riskier than it is.
const root = path.resolve(__dirname, '../..');
const DYNAMIC = [/^rk\d$/]; // built in code: `rk${n}` (Adoption heatmaps)

function files(dir: string, out: string[] = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) files(p, out);
    else if (/\.(tsx?|json|md)$/.test(e.name)) out.push(p);
  }
  return out;
}

describe('stylesheet', () => {
  it('has no rules for classes the app never uses', () => {
    const css = fs.readFileSync(path.join(root, 'src/app/tend.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/url\([^)]*\)/g, '');
    const classes = new Set([...css.matchAll(/(?<![\w-])\.([a-zA-Z][\w-]*)/g)].map((m) => m[1]));
    const used = new Set<string>();
    for (const f of files(path.join(root, 'src'))) {
      const s = fs.readFileSync(f, 'utf8');
      // Class names live in string literals (className="...", template strings, cls ? 'a' : 'b'); seed JSON and markdown count whole.
      const texts = /\.(json|md)$/.test(f) ? [s] : [...s.matchAll(/'([^'\n]*)'|"([^"\n]*)"|`([^`]*)`/g)].map((m) => m[1] ?? m[2] ?? m[3] ?? '');
      for (const t of texts) for (const w of t.match(/[a-zA-Z][\w-]*/g) ?? []) used.add(w);
    }
    const unused = [...classes].filter((c) => !used.has(c) && !DYNAMIC.some((r) => r.test(c))).sort();
    expect(unused).toEqual([]);
  });
});
