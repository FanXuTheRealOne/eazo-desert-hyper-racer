import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createSculptRuntime, registerSculptComponent } from '../src/features/racer/runtime/sculpt-runtime.js';
import { createSculptLab } from '../src/features/racer/runtime/sculpt-lab.js';

function makeToyotaCarFixture() {
  const car = new THREE.Group();
  const parent = new THREE.Group();
  const wheel = new THREE.Group();
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1));
  car.add(parent);
  parent.add(wheel);
  wheel.add(mesh);
  const runtime = createSculptRuntime(car);
  registerSculptComponent(runtime, {
    id: 'front-left-wheel',
    node: wheel,
    parent,
    explosionDirection: [-1, 0, 0],
    explosionDistance: 1.5,
    detachable: true,
    safetyCritical: true,
    collider: { type: 'box' },
  });
  return { car, wheel, mesh };
}

function makeLabFixture() {
  return {
    camera: new THREE.PerspectiveCamera(45, 4 / 3, 0.1, 100),
    canvas: {
      addEventListener() {},
      removeEventListener() {},
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }),
    },
    orbitTarget: new THREE.Vector3(),
  };
}

test('lab enters only for sculpt-enabled cars and requires safety reassembly before exit', () => {
  const lab = createSculptLab(makeLabFixture());
  const { car } = makeToyotaCarFixture();
  assert.equal(lab.enter(new THREE.Group()), false);
  assert.equal(lab.enter(car), true);
  lab.select('front-left-wheel');
  assert.equal(lab.detachSelected(), true);
  assert.equal(lab.exit(), false);
  lab.reassembleAll();
  assert.equal(lab.exit(), true);
});

test('lab resolves mesh selection to the nearest registered component', () => {
  const lab = createSculptLab(makeLabFixture());
  const { car, mesh } = makeToyotaCarFixture();
  lab.enter(car);
  assert.equal(lab.selectFromObject(mesh), 'front-left-wheel');
  assert.equal(lab.state.selectedId, 'front-left-wheel');
});

test('lab exposes deterministic explode, hide, detach, and exact reassembly controls', () => {
  const lab = createSculptLab(makeLabFixture());
  const { car, wheel } = makeToyotaCarFixture();
  const original = wheel.position.clone();
  lab.enter(car);
  lab.select('front-left-wheel');
  lab.setExplosion(0.5);
  assert.equal(lab.state.explosion, 0.5);
  assert.notDeepEqual(wheel.position.toArray(), original.toArray());
  assert.equal(lab.hideSelected(), true);
  assert.equal(wheel.visible, false);
  assert.equal(lab.reassembleSelected(), true);
  assert.equal(wheel.visible, true);
  assert.deepEqual(wheel.position.toArray(), original.toArray());
});
