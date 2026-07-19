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

const { createRacecar, updateRacecarVisual } = await import('../src/features/racer/runtime/vehicle.js');

const renderer = {
  capabilities: {
    getMaxAnisotropy: () => 8,
  },
};

test('toyota8 exposes the approved macro sculpt hierarchy', () => {
  const car = createRacecar(renderer, 'toyota8');
  assert.equal(car.name, 'toyota8-root');
  const runtime = car.userData.sculptRuntime;
  assert.ok(runtime, 'missing sculpt runtime');
  for (const id of [
    'chassis',
    'front-aero',
    'cockpit',
    'body-shell',
    'running-gear',
    'rear-aero',
  ]) {
    assert.ok(runtime.nodes[id], `missing ${id}`);
  }
});

test('toyota8 blockout has long-low prototype proportions', () => {
  const car = createRacecar(renderer, 'toyota8');
  const bounds = new THREE.Box3().setFromObject(car);
  const size = bounds.getSize(new THREE.Vector3());

  assert.ok(size.x >= 3.9 && size.x <= 4.3, `width ${size.x.toFixed(2)}`);
  assert.ok(size.z >= 8.1 && size.z <= 8.8, `length ${size.z.toFixed(2)}`);
  assert.ok(size.y >= 1.65 && size.y <= 2.2, `height ${size.y.toFixed(2)}`);
  assert.ok(size.z / size.y >= 4.0, `length/height ${(size.z / size.y).toFixed(2)}`);
});

test('toyota8 carries the reference-defining GR010 silhouette and negative-space parts', () => {
  const car = createRacecar(renderer, 'toyota8');
  const names = new Set();
  car.traverse((object) => {
    if (object.name) names.add(object.name);
  });

  for (const name of [
    'nose-deck',
    'front-fender-left',
    'front-fender-right',
    'wheel-arch-front-left',
    'wheel-arch-front-right',
    'headlight-signature-left',
    'headlight-signature-right',
    'cockpit-canopy',
    'sidepod-shoulder-left',
    'sidepod-shoulder-right',
    'side-tunnel-left',
    'side-tunnel-right',
    'rear-fender-left',
    'rear-fender-right',
    'dorsal-fin',
    'rear-wing',
  ]) {
    assert.ok(names.has(name), `missing ${name}`);
  }
});

test('toyota8 separates the low nose, wheel crowns, and canopy peak', () => {
  const car = createRacecar(renderer, 'toyota8');
  car.updateMatrixWorld(true);
  const boundsFor = (name) => new THREE.Box3().setFromObject(car.getObjectByName(name));
  const nose = boundsFor('nose-deck');
  const fender = boundsFor('front-fender-left');
  const canopy = boundsFor('cockpit-canopy');

  assert.ok(nose.max.y < fender.max.y, `nose ${nose.max.y.toFixed(2)} should sit below fender ${fender.max.y.toFixed(2)}`);
  assert.ok(fender.max.y < canopy.max.y, `fender ${fender.max.y.toFixed(2)} should sit below canopy ${canopy.max.y.toFixed(2)}`);
  assert.ok(nose.min.z < -4.0, `nose should reach the front splitter, got ${nose.min.z.toFixed(2)}`);
});

test('toyota8 exposes four symmetric driving wheel pivots', () => {
  const car = createRacecar(renderer, 'toyota8');
  const wheels = car.userData.wheels;
  assert.equal(wheels.length, 4);
  assert.equal(car.userData.frontWheels.length, 2);
  assert.equal(car.userData.rearWheels.length, 2);
  assert.equal(wheels[0].position.x, -wheels[1].position.x);
  assert.equal(wheels[2].position.x, -wheels[3].position.x);
  assert.equal(wheels[0].position.z, wheels[1].position.z);
  assert.equal(wheels[2].position.z, wheels[3].position.z);
  for (const wheel of wheels) {
    assert.ok(wheel.userData.spinGroup, `missing spin group for ${wheel.name}`);
    assert.equal(typeof wheel.userData.baseY, 'number');
  }
});

test('toyota8 preserves shared driving, steering, wheel-spin, and suspension animation', () => {
  const car = createRacecar(renderer, 'toyota8');
  updateRacecarVisual(car, {
    speed: 62,
    maxSpeed: 118,
    steerAngle: 0.24,
    x: 1.1,
    heading: -0.08,
    wheelSpin: 2.4,
    brake: 0.35,
    throttle: 0.7,
  }, 1.2, 1 / 60);
  assert.equal(car.position.x, 1.1);
  assert.equal(car.rotation.y, -0.08);
  for (const wheel of car.userData.wheels) assert.equal(wheel.userData.spinGroup.rotation.x, 2.4);
  for (const wheel of car.userData.frontWheels) assert.notEqual(wheel.rotation.y, 0);
  assert.notEqual(car.userData.frontWheels[0].position.y, car.userData.frontWheels[0].userData.baseY);
});

test('detachable assemblies have sockets, colliders, and attachment parents', () => {
  const car = createRacecar(renderer, 'toyota8');
  const runtime = car.userData.sculptRuntime;
  for (const id of [
    'nose-shell',
    'front-left-fender',
    'front-right-fender',
    'canopy',
    'engine-cover',
    'rear-wing',
    'front-left-wheel',
    'front-right-wheel',
    'rear-left-wheel',
    'rear-right-wheel',
  ]) {
    const part = runtime.components.get(id);
    assert.ok(part, `missing ${id}`);
    assert.ok(part.parent, `missing parent for ${id}`);
    assert.ok(part.socket, `missing socket for ${id}`);
    assert.ok(part.collider, `missing collider for ${id}`);
    assert.equal(part.detachable, true, `${id} should detach`);
    assert.equal(part.node.parent, part.parent, `${id} should start attached`);
  }
});

test('detachable panels own their local livery and mechanical children', () => {
  const car = createRacecar(renderer, 'toyota8');
  const runtime = car.userData.sculptRuntime;
  assert.ok(runtime.nodes['nose-shell'].getObjectByName('nose-number-8'));
  assert.ok(runtime.nodes['front-left-fender'].getObjectByName('front-white-shoulder-left'));
  assert.ok(runtime.nodes['rear-wing'].getObjectByName('rear-wing-flap'));
  assert.ok(runtime.nodes['canopy'].getObjectByName('windshield-banner'));
  for (const id of ['roof-intake', 'engine-cover', 'dorsal-fin', 'rear-diffuser', 'rear-wing']) {
    assert.ok(
      runtime.nodes[id].children.some((child) => child.name === id),
      `${id} pivot should own its namesake mesh`,
    );
  }
});

test('toyota8 registers the complete playable exterior and cockpit assembly set', () => {
  const car = createRacecar(renderer, 'toyota8');
  const runtime = car.userData.sculptRuntime;
  for (const id of [
    'splitter', 'left-headlight', 'right-headlight',
    'roof-intake', 'driver-seat', 'steering-wheel',
    'left-sidepod', 'right-sidepod', 'rear-left-fender', 'rear-right-fender', 'dorsal-fin',
    'rear-diffuser', 'rear-wing',
  ]) {
    assert.ok(runtime.components.has(id), `missing playable assembly ${id}`);
  }
});

test('identity-defining aero channels and blades exist as geometry', () => {
  const car = createRacecar(renderer, 'toyota8');
  for (const name of [
    'nose-channel-left', 'nose-channel-right',
    'headlight-blade-left', 'headlight-blade-right',
    'sidepod-duct-left', 'sidepod-duct-right',
    'diffuser-tunnel-1', 'diffuser-tunnel-2', 'diffuser-tunnel-3', 'diffuser-tunnel-4',
  ]) {
    const object = car.getObjectByName(name);
    assert.ok(object?.isMesh, `missing geometric feature ${name}`);
  }
});

test('premium materials use independent physical channels and panel-owned decals', () => {
  const car = createRacecar(renderer, 'toyota8');
  const materials = car.userData.materials;
  for (const key of [
    'redClearcoat', 'whiteComposite', 'carbon', 'machinedMetal',
    'rubber', 'canopyGlass', 'brakeSteel', 'lightLens', 'glow',
  ]) {
    assert.ok(materials[key], `missing material ${key}`);
  }
  assert.ok(materials.redClearcoat.clearcoat >= 0.9);
  assert.ok(materials.redClearcoat.metalness >= 0.2);
  assert.ok(materials.redClearcoat.map);
  assert.ok(materials.redClearcoat.roughnessMap);
  assert.ok(materials.redClearcoat.normalMap);
  assert.notEqual(materials.redClearcoat.map, materials.redClearcoat.roughnessMap);
  assert.notEqual(materials.redClearcoat.map, materials.redClearcoat.normalMap);
  assert.ok(materials.carbon.map);
  assert.ok(materials.carbon.roughnessMap);
  assert.ok(materials.carbon.normalMap);
  assert.notEqual(materials.carbon.map, materials.carbon.normalMap);

  const frontLeft = car.userData.sculptRuntime.nodes['front-left-fender'];
  assert.ok(frontLeft.getObjectByName('denso-left'), 'DENSO decal should travel with the fender');
});

test('close inspection exposes panel, fastener, tire, and brake surface detail', () => {
  const car = createRacecar(renderer, 'toyota8');
  for (const name of [
    'nose-panel-gap-left', 'nose-panel-gap-right',
    'front-splitter-fasteners', 'front-grille-cells',
    'front-left-wheel-tread', 'front-left-wheel-brake-drills',
    'rear-right-wheel-tread', 'rear-right-wheel-brake-drills',
  ]) {
    const object = car.getObjectByName(name);
    assert.ok(object, `missing close-up detail ${name}`);
  }
  assert.equal(car.getObjectByName('front-splitter-fasteners').isInstancedMesh, true);
  assert.equal(car.getObjectByName('front-left-wheel-tread').isInstancedMesh, true);
});

test('toyota8 stays inside the close-inspection geometry and draw-call budgets', () => {
  const car = createRacecar(renderer, 'toyota8');
  const metrics = car.userData.sculptMetrics;
  assert.ok(metrics, 'missing sculpt metrics');
  assert.ok(metrics.triangles <= 220000, `triangle budget exceeded: ${metrics.triangles}`);
  assert.ok(metrics.meshCount <= 120, `draw-call proxy exceeded: ${metrics.meshCount}`);
  assert.ok(metrics.detachableParts >= 20, `detachable coverage too low: ${metrics.detachableParts}`);
});

test('each running-gear corner exposes independently detachable brake and suspension modules', () => {
  const car = createRacecar(renderer, 'toyota8');
  const runtime = car.userData.sculptRuntime;
  for (const corner of ['front-left', 'front-right', 'rear-left', 'rear-right']) {
    for (const system of ['brake', 'suspension']) {
      const id = `${corner}-${system}`;
      const record = runtime.components.get(id);
      assert.ok(record, `missing ${id}`);
      assert.equal(record.detachable, true);
      assert.ok(record.socket, `missing ${id} socket`);
      assert.ok(record.collider, `missing ${id} collider`);
      assert.ok(record.node.children.length >= 2, `${id} lacks mechanical detail`);
    }
  }
});
