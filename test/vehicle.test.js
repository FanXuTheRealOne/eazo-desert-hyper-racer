import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

const context = new Proxy({}, {
  get(target, property) {
    if (property === 'measureText') return () => ({ width: 0 });
    if (!(property in target)) target[property] = () => {};
    return target[property];
  },
  set(target, property, value) {
    target[property] = value;
    return true;
  },
});

globalThis.document = {
  createElement(tagName) {
    assert.equal(tagName, 'canvas');
    return {
      width: 0,
      height: 0,
      getContext: () => context,
    };
  },
};

const { createRacecar } = await import('../src/features/racer/runtime/vehicle.js');

const renderer = {
  capabilities: {
    getMaxAnisotropy: () => 8,
  },
};

test('endurance50 exposes the reference car silhouette components', () => {
  const car = createRacecar(renderer, 'endurance50');
  const names = new Set();
  car.traverse((object) => {
    if (object.name) names.add(object.name);
  });

  for (const name of [
    'centerNose',
    'frontFenderLeft',
    'frontFenderRight',
    'cockpitCanopy',
    'sidepodLeft',
    'sidepodRight',
    'rearFenderLeft',
    'rearFenderRight',
    'sharkFin',
    'rearWing',
  ]) {
    assert.ok(names.has(name), `missing ${name}`);
  }
});

test('endurance50 keeps low, wide prototype proportions and symmetric wheels', () => {
  const car = createRacecar(renderer, 'endurance50');
  const bounds = new THREE.Box3().setFromObject(car);
  const size = bounds.getSize(new THREE.Vector3());

  assert.ok(size.x >= 3.85 && size.x <= 4.25, `width ${size.x.toFixed(2)}`);
  assert.ok(size.z >= 8.25 && size.z <= 8.80, `length ${size.z.toFixed(2)}`);
  assert.ok(size.y >= 1.65 && size.y <= 2.10, `height ${size.y.toFixed(2)}`);

  const wheels = car.userData.wheels;
  assert.equal(wheels.length, 4);
  assert.equal(wheels[0].position.x, -wheels[1].position.x);
  assert.equal(wheels[2].position.x, -wheels[3].position.x);
  assert.equal(wheels[0].position.z, wheels[1].position.z);
  assert.equal(wheels[2].position.z, wheels[3].position.z);
  assert.ok(wheels[2].position.z - wheels[0].position.z >= 4.9);
});
