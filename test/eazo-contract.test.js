import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const root = new URL('../', import.meta.url);

test('mobile shell declares dynamic viewport height and every safe-area edge', async () => {
  const css = await readFile(new URL('src/app/globals.css', root), 'utf8');
  assert.match(css, /100dvh/);
  for (const edge of ['top', 'right', 'bottom', 'left']) {
    assert.match(css, new RegExp(`env\\(safe-area-inset-${edge}\\)`));
  }
});

test('every mapped Eazo control has a literal implementation marker', async () => {
  const interactionMap = JSON.parse(await readFile(new URL('design/interaction-map.json', root), 'utf8'));
  const sources = await Promise.all([
    'src/components/racer/racer-app.tsx',
    'src/components/racer/locale-control.tsx',
    'src/components/racer/bgm-control.tsx',
    'src/components/errors/error-fallback-page.tsx',
    'src/components/errors/not-found-page.tsx',
    'src/components/i18n/language-switcher.tsx',
    'src/features/racer/runtime/main.js',
  ].map((path) => readFile(new URL(path, root), 'utf8')));
  const combined = sources.join('\n');

  for (const control of interactionMap.controls) {
    assert.match(combined, new RegExp(`['\"]${control.id}['\"]`), `missing ${control.id}`);
  }
});

test('Eazo provider and bilingual racer copy remain wired', async () => {
  const layout = await readFile(new URL('src/app/layout.tsx', root), 'utf8');
  const english = JSON.parse(await readFile(new URL('src/i18n/locales/en-US.json', root), 'utf8'));
  const chinese = JSON.parse(await readFile(new URL('src/i18n/locales/zh-CN.json', root), 'utf8'));
  assert.match(layout, /EazoProvider/);
  assert.equal(typeof english.racer.title, 'string');
  assert.equal(typeof chinese.racer.title, 'string');
});

test('canvas, keyboard driving, and semantic part selection remain mapped', async () => {
  const interactionMap = JSON.parse(await readFile(new URL('design/interaction-map.json', root), 'utf8'));
  const controls = new Map(interactionMap.controls.map((control) => [control.id, control]));

  assert.match(controls.get('race-drive-surface')?.action ?? '', /keyboard.*pointer/i);
  assert.equal(controls.get('sculpt-part-select')?.feature_id, 'sculpt-lab');
  const runtime = await readFile(new URL('src/features/racer/runtime/main.js', root), 'utf8');
  assert.match(runtime, /canvas\.dataset\.controlId\s*=\s*active\s*\?/);
});

test('Sculpt Lab exposes complete Chinese copy for every semantic part', async () => {
  const chinese = JSON.parse(await readFile(new URL('src/i18n/locales/zh-CN.json', root), 'utf8'));
  const runtime = await readFile(new URL('src/features/racer/runtime/main.js', root), 'utf8');

  assert.equal(typeof chinese.racer.sculptAssembly, 'string');
  assert.equal(typeof chinese.racer.sculptLabTitle, 'string');
  assert.equal(typeof chinese.racer.sculptToyotaOnly, 'string');
  assert.equal(Object.keys(chinese.racer.parts).length, 30);
  assert.match(runtime, /data-control-id.*sculpt-part-select|dataset\.controlId\s*=\s*['"]sculpt-part-select['"]/);
});

test('runtime startup failures propagate to the recoverable error boundary', async () => {
  const loader = await readFile(new URL('src/components/racer/racer-runtime-loader.tsx', root), 'utf8');
  const runtime = await readFile(new URL('src/features/racer/runtime/main.js', root), 'utf8');

  assert.match(loader, /if \(error\) throw error/);
  assert.match(loader, /runtimeError/);
  assert.doesNotMatch(loader, /has-error/);
  assert.match(runtime, /catch \(error\)[\s\S]*started = false;[\s\S]*throw error;/);
});
