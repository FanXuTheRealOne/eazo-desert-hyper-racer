import assert from 'node:assert/strict';
import test from 'node:test';

test('racer runtime is inert until startRacer is called', async () => {
  const previousDocument = globalThis.document;
  delete globalThis.document;

  try {
    const runtime = await import('../src/features/racer/runtime/main.js');
    assert.equal(typeof runtime.startRacer, 'function');
  } finally {
    if (previousDocument) globalThis.document = previousDocument;
  }
});
