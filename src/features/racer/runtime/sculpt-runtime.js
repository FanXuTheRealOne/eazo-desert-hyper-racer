import * as THREE from 'three';

export function createSculptRuntime(root) {
  const runtime = {
    root,
    components: new Map(),
    nodes: {},
    meshes: {},
    sockets: {},
    colliders: {},
    destructionGroups: {},
    explosion: 0,
  };
  root.userData.sculptRuntime = runtime;
  return runtime;
}

export function registerSculptComponent(runtime, definition) {
  const parent = definition.parent ?? definition.node.parent ?? runtime.root;
  const direction = new THREE.Vector3(...(definition.explosionDirection ?? [0, 1, 0]));
  if (direction.lengthSq() === 0) direction.set(0, 1, 0);
  direction.normalize();

  const record = {
    ...definition,
    parent,
    assembledPosition: definition.node.position.clone(),
    assembledQuaternion: definition.node.quaternion.clone(),
    assembledScale: definition.node.scale.clone(),
    direction,
    attached: true,
    hidden: false,
  };

  definition.node.userData.sculptId = definition.id;
  runtime.components.set(definition.id, record);
  runtime.nodes[definition.id] = definition.node;
  if (definition.socket) runtime.sockets[definition.id] = definition.socket;
  if (definition.collider) runtime.colliders[definition.id] = definition.collider;
  if (definition.destructionGroup) {
    runtime.destructionGroups[definition.destructionGroup] ??= [];
    runtime.destructionGroups[definition.destructionGroup].push(definition.id);
  }
  return record;
}

export function setSculptExplosion(runtime, amount) {
  runtime.explosion = THREE.MathUtils.clamp(amount, 0, 1);
  for (const record of runtime.components.values()) {
    if (!record.attached) continue;
    record.node.position
      .copy(record.assembledPosition)
      .addScaledVector(record.direction, (record.explosionDistance ?? 1) * runtime.explosion);
  }
}

export function detachSculptComponent(runtime, id) {
  const record = runtime.components.get(id);
  if (!record?.detachable || !record.attached) return false;
  record.node.updateWorldMatrix(true, false);
  runtime.root.attach(record.node);
  record.attached = false;
  return true;
}

export function reassembleSculptComponent(runtime, id) {
  const record = runtime.components.get(id);
  if (!record) return false;
  record.parent.add(record.node);
  record.node.position.copy(record.assembledPosition);
  record.node.quaternion.copy(record.assembledQuaternion);
  record.node.scale.copy(record.assembledScale);
  record.node.visible = true;
  record.attached = true;
  record.hidden = false;
  return true;
}

export function reassembleAllSculptComponents(runtime) {
  for (const id of runtime.components.keys()) reassembleSculptComponent(runtime, id);
  setSculptExplosion(runtime, 0);
}

export function canExitSculptLab(runtime) {
  return [...runtime.components.values()]
    .every((record) => !record.safetyCritical || record.attached);
}
