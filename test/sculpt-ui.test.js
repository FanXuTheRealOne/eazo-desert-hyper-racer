import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);

test('Sculpt Lab markup exposes explode, part, detach, hide, and reassembly controls', async () => {
  const html = await readFile(new URL('src/components/racer/racer-app.tsx', root), 'utf8');
  for (const id of [
    'sculpt-btn', 'sculpt-panel', 'explode-range', 'part-tree',
    'detach-part', 'hide-part', 'reassemble-part', 'reassemble-all',
  ]) {
    assert.match(html, new RegExp(`id=["']${id}["']`), `missing #${id}`);
  }
});

test('main coordinates the B-key lab mode and exports lab state in text telemetry', async () => {
  const source = await readFile(new URL('src/features/racer/runtime/main.js', root), 'utf8');
  assert.match(source, /createSculptLab/);
  assert.match(source, /event\.code === 'KeyB'/);
  assert.match(source, /sculptLab:/);
  assert.match(source, /attachmentReady/);
  assert.doesNotMatch(source, /PCFSoftShadowMap/, 'deprecated shadow mode should not pollute the console');
});

test('Sculpt Lab has a dedicated responsive visual layer', async () => {
  const css = await readFile(new URL('src/app/globals.css', root), 'utf8');
  assert.match(css, /\.sculpt-panel/);
  assert.match(css, /body\.sculpting/);
  assert.match(css, /\.part-tree/);
});

test('README documents Toyota 8 driving and Sculpt Lab entry points', async () => {
  const readme = await readFile(new URL('README.md', root), 'utf8');
  assert.match(readme, /Toyota 8/);
  assert.match(readme, /`B`.*Sculpt Lab/);
  assert.match(readme, /vehicle=toyota8&lab=1/);
});
