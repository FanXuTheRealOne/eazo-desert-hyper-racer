import * as THREE from 'three';
import {
  canExitSculptLab,
  detachSculptComponent,
  reassembleAllSculptComponents,
  reassembleSculptComponent,
  setSculptExplosion,
} from './sculpt-runtime.js';

export function createSculptLab({ camera, canvas, orbitTarget = new THREE.Vector3() }) {
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const dragPlane = new THREE.Plane();
  const dragHit = new THREE.Vector3();
  const dragOffset = new THREE.Vector3();
  const cameraDirection = new THREE.Vector3();
  const worldPosition = new THREE.Vector3();
  const spherical = new THREE.Spherical();
  const state = {
    active: false,
    car: null,
    runtime: null,
    selectedId: null,
    explosion: 0,
    dragging: false,
    orbiting: false,
    pointerStart: null,
  };

  function selectedRecord() {
    return state.selectedId ? state.runtime?.components.get(state.selectedId) : null;
  }

  function updatePointer(event) {
    const rect = canvas.getBoundingClientRect();
    pointer.x = ((event.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    pointer.y = -((event.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
  }

  function select(id) {
    const previous = selectedRecord();
    if (previous) previous.node.userData.sculptSelected = false;
    state.selectedId = state.runtime?.components.has(id) ? id : null;
    const next = selectedRecord();
    if (next) next.node.userData.sculptSelected = true;
    return state.selectedId;
  }

  function selectFromObject(object) {
    let current = object;
    while (current && current !== state.car?.parent) {
      for (const [id, record] of state.runtime?.components ?? []) {
        if (record.node === current) return select(id);
      }
      current = current.parent;
    }
    return select(null);
  }

  function enter(car) {
    const runtime = car?.userData?.sculptRuntime;
    if (!runtime) return false;
    state.active = true;
    state.car = car;
    state.runtime = runtime;
    state.selectedId = null;
    state.explosion = runtime.explosion ?? 0;
    state.dragging = false;
    state.orbiting = false;
    orbitTarget.set(0, 0.78, 0);
    return true;
  }

  function exit() {
    if (!state.active) return true;
    if (!canExitSculptLab(state.runtime)) return false;
    select(null);
    state.active = false;
    state.car = null;
    state.runtime = null;
    state.dragging = false;
    state.orbiting = false;
    return true;
  }

  function setExplosion(amount) {
    if (!state.runtime) return false;
    state.explosion = THREE.MathUtils.clamp(Number(amount) || 0, 0, 1);
    setSculptExplosion(state.runtime, state.explosion);
    return true;
  }

  function detachSelected() {
    return state.selectedId ? detachSculptComponent(state.runtime, state.selectedId) : false;
  }

  function hideSelected() {
    const record = selectedRecord();
    if (!record) return false;
    if (record.detachable && record.attached) detachSculptComponent(state.runtime, record.id);
    record.node.visible = false;
    return true;
  }

  function reassembleSelected() {
    const record = selectedRecord();
    if (!record) return false;
    record.node.visible = true;
    return reassembleSculptComponent(state.runtime, record.id);
  }

  function reassembleAll() {
    if (!state.runtime) return false;
    reassembleAllSculptComponents(state.runtime);
    state.explosion = 0;
    return true;
  }

  function pointerDown(event) {
    if (!state.active) return false;
    updatePointer(event);
    const intersections = raycaster.intersectObject(state.car, true);
    if (intersections.length > 0) {
      const id = selectFromObject(intersections[0].object);
      const record = id ? selectedRecord() : null;
      if (record?.detachable) {
        if (record.attached) detachSculptComponent(state.runtime, record.id);
        record.node.getWorldPosition(worldPosition);
        camera.getWorldDirection(cameraDirection);
        dragPlane.setFromNormalAndCoplanarPoint(cameraDirection, worldPosition);
        if (raycaster.ray.intersectPlane(dragPlane, dragHit)) dragOffset.copy(worldPosition).sub(dragHit);
        else dragOffset.set(0, 0, 0);
        state.dragging = true;
      }
    } else {
      select(null);
      state.orbiting = true;
    }
    state.pointerStart = { x: event.clientX, y: event.clientY };
    return true;
  }

  function pointerMove(event) {
    if (!state.active || !state.pointerStart) return false;
    const dx = event.clientX - state.pointerStart.x;
    const dy = event.clientY - state.pointerStart.y;
    state.pointerStart = { x: event.clientX, y: event.clientY };

    if (state.dragging) {
      updatePointer(event);
      const record = selectedRecord();
      if (record && raycaster.ray.intersectPlane(dragPlane, dragHit)) {
        const target = dragHit.add(dragOffset);
        record.node.position.copy(state.runtime.root.worldToLocal(target.clone()));
        record.node.updateMatrixWorld(true);
      }
      return true;
    }

    if (state.orbiting) {
      const offset = camera.position.clone().sub(orbitTarget);
      spherical.setFromVector3(offset);
      spherical.theta -= dx * 0.006;
      spherical.phi = THREE.MathUtils.clamp(spherical.phi + dy * 0.006, 0.25, Math.PI - 0.25);
      spherical.radius = THREE.MathUtils.clamp(spherical.radius, 4.8, 15);
      camera.position.copy(orbitTarget).add(new THREE.Vector3().setFromSpherical(spherical));
      camera.lookAt(orbitTarget);
      return true;
    }
    return false;
  }

  function pointerUp() {
    state.dragging = false;
    state.orbiting = false;
    state.pointerStart = null;
  }

  function zoom(deltaY) {
    if (!state.active) return false;
    const offset = camera.position.clone().sub(orbitTarget);
    const factor = Math.exp(THREE.MathUtils.clamp(deltaY, -300, 300) * 0.0012);
    offset.setLength(THREE.MathUtils.clamp(offset.length() * factor, 4.8, 15));
    camera.position.copy(orbitTarget).add(offset);
    camera.lookAt(orbitTarget);
    return true;
  }

  function update() {
    if (!state.active) return;
    camera.lookAt(orbitTarget);
  }

  function listParts() {
    if (!state.runtime) return [];
    return [...state.runtime.components.values()].map((record) => ({
      id: record.id,
      detachable: Boolean(record.detachable),
      safetyCritical: Boolean(record.safetyCritical),
      attached: Boolean(record.attached),
      visible: record.node.visible,
    }));
  }

  return {
    state,
    enter,
    exit,
    select,
    selectFromObject,
    setExplosion,
    detachSelected,
    hideSelected,
    reassembleSelected,
    reassembleAll,
    pointerDown,
    pointerMove,
    pointerUp,
    zoom,
    update,
    listParts,
  };
}
