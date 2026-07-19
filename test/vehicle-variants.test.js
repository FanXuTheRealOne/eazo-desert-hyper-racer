import test from 'node:test';
import assert from 'node:assert/strict';

const variantsModule = await import('../src/features/racer/runtime/vehicle-variants.js').catch(() => ({}));

test('vehicle variants include Toyota 8 with a stable label', () => {
  assert.deepEqual(variantsModule.VEHICLE_VARIANTS, ['hyper', 'endurance50', 'toyota8']);
  assert.equal(variantsModule.VEHICLE_LABELS.toyota8, 'T8');
});

test('vehicle query resolution accepts known variants and rejects unknown values', () => {
  assert.equal(typeof variantsModule.resolveVehicleVariant, 'function');
  const known = new URLSearchParams('vehicle=toyota8');
  const unknown = new URLSearchParams('vehicle=unknown');
  assert.equal(variantsModule.resolveVehicleVariant(known), 'toyota8');
  assert.equal(variantsModule.resolveVehicleVariant(unknown), 'hyper');
});
