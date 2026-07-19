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
