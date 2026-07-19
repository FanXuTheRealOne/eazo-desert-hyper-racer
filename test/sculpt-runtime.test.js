import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

const runtimeModule = await import('../src/features/racer/runtime/sculpt-runtime.js').catch(() => ({}));
const {
  createSculptRuntime,
  registerSculptComponent,
  setSculptExplosion,
  detachSculptComponent,
  reassembleSculptComponent,
  reassembleAllSculptComponents,
  canExitSculptLab,
} = runtimeModule;

test('sculpt runtime exposes the action-ready component API', () => {
  for (const name of [
    'createSculptRuntime',
    'registerSculptComponent',
    'setSculptExplosion',
    'detachSculptComponent',
    'reassembleSculptComponent',
    'reassembleAllSculptComponents',
    'canExitSculptLab',
  ]) {
    assert.equal(typeof runtimeModule[name], 'function', `missing ${name}`);
  }
});

test('explosion is deterministic and reassembly restores the exact local transform', () => {
  const root = new THREE.Group();
  const parent = new THREE.Group();
  const panel = new THREE.Group();
  root.add(parent);
  parent.add(panel);
  panel.position.set(1, 2, 3);
  panel.rotation.set(0.1, 0.2, 0.3);

  const runtime = createSculptRuntime(root);
  const record = registerSculptComponent(runtime, {
    id: 'nose-shell',
    node: panel,
    parent,
    explosionDirection: [0, 0.25, -1],
    explosionDistance: 2,
    detachable: true,
    safetyCritical: false,
    collider: { type: 'box' },
    destructionGroup: 'front-aero',
  });
  const assembledQuaternion = panel.quaternion.toArray();

  assert.equal(runtime.nodes['nose-shell'], panel);
  assert.equal(runtime.colliders['nose-shell'].type, 'box');
  assert.deepEqual(runtime.destructionGroups['front-aero'], ['nose-shell']);
  assert.equal(record.attached, true);

  setSculptExplosion(runtime, 1);
  const firstExplodedPosition = panel.position.toArray();
  assert.notDeepEqual(firstExplodedPosition, [1, 2, 3]);
  setSculptExplosion(runtime, 1);
  assert.deepEqual(panel.position.toArray(), firstExplodedPosition);

  reassembleSculptComponent(runtime, 'nose-shell');
  assert.deepEqual(panel.position.toArray(), [1, 2, 3]);
  assert.deepEqual(panel.quaternion.toArray(), assembledQuaternion);
  assert.equal(record.attached, true);
});

test('detachment preserves world transform and safety parts block lab exit until reassembled', () => {
  const root = new THREE.Group();
  const parent = new THREE.Group();
  const wheel = new THREE.Group();
  root.add(parent);
  parent.add(wheel);
  parent.position.set(0.4, 0.2, -0.7);
  parent.rotation.y = 0.35;
  wheel.position.set(-1.8, 0.58, -2.55);

  const runtime = createSculptRuntime(root);
  const record = registerSculptComponent(runtime, {
    id: 'front-left-wheel',
    node: wheel,
    parent,
    explosionDirection: [-1, 0.08, 0],
    explosionDistance: 1.8,
    detachable: true,
    safetyCritical: true,
  });
  root.updateMatrixWorld(true);
  const worldBefore = wheel.getWorldPosition(new THREE.Vector3()).toArray();

  assert.equal(detachSculptComponent(runtime, 'front-left-wheel'), true);
  root.updateMatrixWorld(true);
  assert.deepEqual(wheel.getWorldPosition(new THREE.Vector3()).toArray(), worldBefore);
  assert.equal(wheel.parent, root);
  assert.equal(record.attached, false);
  assert.equal(canExitSculptLab(runtime), false);

  reassembleAllSculptComponents(runtime);
  assert.equal(wheel.parent, parent);
  assert.deepEqual(wheel.position.toArray(), [-1.8, 0.58, -2.55]);
  assert.equal(record.attached, true);
  assert.equal(runtime.explosion, 0);
  assert.equal(canExitSculptLab(runtime), true);
});

test('non-detachable and unknown parts reject detachment without changing hierarchy', () => {
  const root = new THREE.Group();
  const core = new THREE.Group();
  root.add(core);
  const runtime = createSculptRuntime(root);
  registerSculptComponent(runtime, {
    id: 'monocoque',
    node: core,
    parent: root,
    detachable: false,
    safetyCritical: true,
  });

  assert.equal(detachSculptComponent(runtime, 'monocoque'), false);
  assert.equal(detachSculptComponent(runtime, 'missing'), false);
  assert.equal(core.parent, root);
  assert.equal(canExitSculptLab(runtime), true);
});
