import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  DESERT_PALETTE,
  createDesertLayers,
  createDuneGeometry,
} from '../src/features/racer/runtime/desert.js';

test('desert palette keeps the approved rust, shadow, sky, and graphite roles', () => {
  assert.equal(DESERT_PALETTE.duneSun, 0xd96635);
  assert.equal(DESERT_PALETTE.duneShadow, 0x443b49);
  assert.equal(DESERT_PALETTE.skyTop, 0x79b4d2);
  assert.equal(DESERT_PALETTE.road, 0x2e302e);
});

test('dune geometry is deterministic, wide, and vertically shaped', () => {
  const options = { side: -1, length: 80, innerX: 10, outerX: 44, height: 12, rows: 7, columns: 15 };
  const first = createDuneGeometry(421, options);
  const second = createDuneGeometry(421, options);
  const firstPositions = [...first.getAttribute('position').array];
  const secondPositions = [...second.getAttribute('position').array];
  assert.deepEqual(firstPositions, secondPositions);

  const bounds = new THREE.Box3().setFromBufferAttribute(first.getAttribute('position'));
  const size = bounds.getSize(new THREE.Vector3());
  assert.ok(size.x >= 30, `dune width ${size.x.toFixed(2)}`);
  assert.ok(size.z >= 75, `dune length ${size.z.toFixed(2)}`);
  assert.ok(size.y >= 7, `dune height ${size.y.toFixed(2)}`);
  assert.ok(first.groups.some((group) => group.materialIndex === 0));
  assert.ok(first.groups.some((group) => group.materialIndex === 1));
  assert.equal(first.groups[0].materialIndex, 1, 'left inner dune face should use the shadow material');
  const right = createDuneGeometry(421, { ...options, side: 1 });
  assert.equal(right.groups[0].materialIndex, 0, 'right inner dune face should use the sun material');

  const positions = first.getAttribute('position');
  const edgeHeights = [];
  for (let row = 0; row < options.rows; row += 1) {
    edgeHeights.push(positions.getY(row * options.columns));
    edgeHeights.push(positions.getY(row * options.columns + options.columns - 1));
  }
  assert.ok(Math.max(...edgeHeights) < 0.5, 'segment edges must taper to the sand plain');
});

test('desert layers expose named left and right fields for world recycling', () => {
  const materials = {
    duneSun: new THREE.MeshBasicMaterial(),
    duneShadow: new THREE.MeshBasicMaterial(),
    sand: new THREE.MeshBasicMaterial(),
    vegetation: new THREE.MeshBasicMaterial(),
  };
  const layers = createDesertLayers(materials, { segmentLength: 80, segmentCount: 4 });

  assert.equal(layers.name, 'DesertTerrain');
  assert.equal(layers.getObjectByName('DuneFieldLeft').children.length, 4);
  assert.equal(layers.getObjectByName('DuneFieldRight').children.length, 4);
  assert.ok(layers.getObjectByName('DesertVegetation').children.length > 0);
});

test('race world composes the named desert horizon, dune fields, and dust', async () => {
  const gradient = { addColorStop() {} };
  const context = new Proxy({
    createRadialGradient: () => gradient,
  }, {
    get(target, property) {
      if (!(property in target)) target[property] = () => {};
      return target[property];
    },
    set(target, property, value) {
      target[property] = value;
      return true;
    },
  });
  globalThis.document = {
    createElement: () => ({ width: 0, height: 0, getContext: () => context }),
    createElementNS: () => ({
      addEventListener() {},
      removeEventListener() {},
      set src(value) { this.currentSrc = value; },
    }),
  };

  const { RaceWorld } = await import('../src/features/racer/runtime/world.js');
  const scene = new THREE.Scene();
  const world = new RaceWorld(scene);

  assert.ok(scene.getObjectByName('DesertHorizon'));
  assert.ok(scene.getObjectByName('DuneFieldLeft'));
  assert.ok(scene.getObjectByName('DuneFieldRight'));
  assert.ok(scene.getObjectByName('DesertDust'));
  world.horizon.userData.loaded = true;
  world.setVisible(true);
  assert.equal(world.horizon.visible, true);
  assert.equal(world.horizon.material.transparent, false);
  assert.equal(world.horizon.material.toneMapped, false);
  assert.ok(world.horizon.renderOrder < 0);
  assert.equal(world.materials.duneSun.side, THREE.DoubleSide);
  assert.equal(world.materials.duneShadow.side, THREE.DoubleSide);
});
