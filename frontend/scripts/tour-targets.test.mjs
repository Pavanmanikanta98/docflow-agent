import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const root = join(import.meta.dirname, '..');
const pages = JSON.parse(readFileSync(join(root, 'lib/tour.json'), 'utf8'));
const source = ['app', 'components']
  .flatMap((dir) =>
    readdirSync(join(root, dir), { recursive: true })
      .filter((name) => name.endsWith('.tsx'))
      .map((name) => readFileSync(join(root, dir, name), 'utf8')),
  )
  .join('\n');

for (const [page, steps] of Object.entries(pages)) {
  for (const { target } of steps) {
    test(`${page} tour: "${target}" exists on a page`, () => {
      const marked = [`data-tour="${target}"`, `tour: '${target}'`, `? '${target}'`];
      assert.ok(marked.some((mark) => source.includes(mark)), `no element is marked ${target}`);
    });
  }
}
