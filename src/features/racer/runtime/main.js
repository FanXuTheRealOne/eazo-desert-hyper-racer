import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { createRacecar, updateRacecarVisual } from './vehicle.js';
import { VEHICLE_LABELS, VEHICLE_VARIANTS, resolveVehicleVariant } from './vehicle-variants.js';
import { createSculptLab } from './sculpt-lab.js';
import { canExitSculptLab } from './sculpt-runtime.js';
import { RaceWorld } from './world.js';

let started = false;

const UI_COPY = {
  en: {
    active: 'ACTIVE', assembled: 'ASSEMBLED', autopilot: 'AUTOPILOT', braking: 'BRAKING',
    cruise: 'CRUISE', exploded: 'EXPLODED', free: 'FREE', inspection: 'MODEL INSPECTION',
    lab: 'LAB', locked: 'LOCKED', manual: 'MANUAL DRIVE', noPart: 'NO PART SELECTED',
    partsRemoved: 'PARTS REMOVED', ready: 'READY', return: 'RETURN', safety: 'SAFETY',
  },
  zh: {
    active: '运行', assembled: '已组装', autopilot: '自动巡航', braking: '制动',
    cruise: '巡航', exploded: '已展开', free: '已脱离', inspection: '模型检视',
    lab: '实验室', locked: '已锁定', manual: '手动驾驶', noPart: '未选择零件',
    partsRemoved: '零件已拆下', ready: '就绪', return: '返回', safety: '安全件',
  },
};

function uiCopy(key) {
  const locale = document.documentElement.lang.startsWith('zh') ? 'zh' : 'en';
  return UI_COPY[locale][key];
}

export function startRacer() {
if (started) return;
started = true;
try {

const canvas = document.querySelector('#race-canvas');
if (!canvas) throw new Error('Racer canvas is not mounted');
function getViewportSize() {
  return {
    width: Math.max(1, canvas.clientWidth || window.innerWidth),
    height: Math.max(1, canvas.clientHeight || window.innerHeight),
  };
}
const initialViewport = getViewportSize();
const query = new URLSearchParams(window.location.search);
const testMode = query.get('test') === '1';
const requestedStudio = query.get('studio') === '1';
const requestedLab = query.get('lab') === '1';
const requestedVehicle = resolveVehicleVariant(query);
const requestedView = query.get('view') || (requestedVehicle === 'toyota8' ? 'reference' : 'side');

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance',
  alpha: false,
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.8));
renderer.setSize(initialViewport.width, initialViewport.height, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xb8a88f, 68, 285);

const pmrem = new THREE.PMREMGenerator(renderer);
const roomEnvironment = new RoomEnvironment();
scene.environment = pmrem.fromScene(roomEnvironment, 0.04).texture;
scene.environmentIntensity = 0.58;
roomEnvironment.dispose();
pmrem.dispose();

const camera = new THREE.PerspectiveCamera(48, initialViewport.width / initialViewport.height, 0.05, 900);
camera.position.set(0, 2.7, 8.3);

const orthoCamera = new THREE.OrthographicCamera(-4.5, 4.5, 2.5, -2.5, 0.05, 100);
const studioViews = ['reference', 'side', 'front', 'rear', 'top'];
let studioViewIndex = Math.max(0, studioViews.indexOf(requestedView));

const ambient = new THREE.HemisphereLight(0xc9dfe8, 0x6b493b, 1.34);
scene.add(ambient);

const keyLight = new THREE.DirectionalLight(0xffddb2, 3.05);
keyLight.position.set(-14, 18, -9);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
keyLight.shadow.camera.left = -16;
keyLight.shadow.camera.right = 16;
keyLight.shadow.camera.top = 16;
keyLight.shadow.camera.bottom = -16;
keyLight.shadow.camera.near = 1;
keyLight.shadow.camera.far = 52;
keyLight.shadow.bias = -0.0002;
scene.add(keyLight);

const rimLight = new THREE.DirectionalLight(0xaec5ca, 0.46);
rimLight.position.set(9, 8, 14);
scene.add(rimLight);

const warmLight = new THREE.DirectionalLight(0xe99a65, 0.62);
warmLight.position.set(-12, 5, 18);
scene.add(warmLight);

const world = new RaceWorld(scene);
let car = null;

const studioFloor = new THREE.Mesh(
  new THREE.PlaneGeometry(40, 40),
  new THREE.ShadowMaterial({ color: 0x31332e, opacity: 0.20 }),
);
studioFloor.rotation.x = -Math.PI / 2;
studioFloor.position.y = -0.012;
studioFloor.receiveShadow = true;
studioFloor.visible = false;
scene.add(studioFloor);

const renderPass = new RenderPass(scene, camera);
const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(initialViewport.width, initialViewport.height),
  0.18,
  0.62,
  0.83,
);
const outputPass = new OutputPass();
const composer = new EffectComposer(renderer);
composer.addPass(renderPass);
composer.addPass(bloomPass);
composer.addPass(outputPass);

const cameraModes = [
  { name: 'CHASE // 01', position: new THREE.Vector3(0, 2.55, 7.8), target: new THREE.Vector3(0, 0.66, -1.15), fov: 45 },
  { name: 'TRACKSIDE // 02', position: new THREE.Vector3(-9.1, 1.82, 1.55), target: new THREE.Vector3(0, 0.68, -0.15), fov: 39 },
  { name: 'FRONT // 03', position: new THREE.Vector3(0.35, 1.18, -8.8), target: new THREE.Vector3(0, 0.62, -0.35), fov: 43 },
  { name: 'AERIAL // 04', position: new THREE.Vector3(0, 10.8, 6.8), target: new THREE.Vector3(0, 0.18, -0.15), fov: 46 },
];
const state = {
  mode: 'running',
  timeSec: 0,
  speed: testMode ? 0 : 74,
  maxSpeed: 118,
  targetSpeed: 98,
  distance: 0,
  x: 0,
  heading: 0,
  throttle: 0,
  brake: 0,
  steerInput: 0,
  steerAngle: 0,
  wheelSpin: 0,
  grounded: true,
  autopilot: !testMode,
  inspecting: requestedStudio,
  cameraIndex: 0,
  vehicleVariant: requestedVehicle,
  modeBeforeSculpt: 'running',
  eBrake: false,
  suspension: { fl: 0, fr: 0, rl: 0, rr: 0 },
  effects: { roadStreak: 0, motionBlur: 0, dust: 0, shake: 0 },
};

const keys = new Set();
const lookTarget = new THREE.Vector3(0, 0.6, 0);
let cameraSnap = true;
let lastFrameTime = performance.now();
let pausedByVisibility = false;
let savedFog = scene.fog;

const ui = {
  loading: document.querySelector('#loading'),
  speed: document.querySelector('#speed-value'),
  speedFill: document.querySelector('#speed-fill'),
  gear: document.querySelector('#gear-value'),
  camera: document.querySelector('#camera-label'),
  distance: document.querySelector('#distance-label'),
  driveState: document.querySelector('#drive-state'),
  autoButton: document.querySelector('#auto-btn'),
  cameraButton: document.querySelector('#camera-btn'),
  vehicleButton: document.querySelector('#vehicle-btn'),
  inspectButton: document.querySelector('#inspect-btn'),
  sculptButton: document.querySelector('#sculpt-btn'),
  fullscreenButton: document.querySelector('#fullscreen-btn'),
  sculptPanel: document.querySelector('#sculpt-panel'),
  sculptStatus: document.querySelector('#sculpt-status'),
  explodeRange: document.querySelector('#explode-range'),
  explodeValue: document.querySelector('#explode-value'),
  partTree: document.querySelector('#part-tree'),
  selectedPart: document.querySelector('#selected-part'),
  detachPart: document.querySelector('#detach-part'),
  hidePart: document.querySelector('#hide-part'),
  reassemblePart: document.querySelector('#reassemble-part'),
  reassembleAll: document.querySelector('#reassemble-all'),
};

const sculptOrbitTarget = new THREE.Vector3(0, 0.78, 0);
const sculptLab = createSculptLab({ camera, canvas, orbitTarget: sculptOrbitTarget });

function spawnCar(variant) {
  if (sculptLab.state.active) leaveSculptLab(true);
  if (car) scene.remove(car);
  car = createRacecar(renderer, variant);
  scene.add(car);
  car.position.x = state.inspecting ? 0 : state.x;
  car.rotation.y = state.inspecting ? 0 : state.heading;
  cameraSnap = true;
  renderPass.camera = state.inspecting ? orthoCamera : camera;
}

function cycleVehicleVariant() {
  if (sculptLab.state.active) leaveSculptLab(true);
  const currentIndex = VEHICLE_VARIANTS.indexOf(state.vehicleVariant);
  const nextIndex = (currentIndex + 1) % VEHICLE_VARIANTS.length;
  state.vehicleVariant = VEHICLE_VARIANTS[nextIndex];
  spawnCar(state.vehicleVariant);
  if (state.inspecting) configureStudioCamera();
  renderFrame(0);
}

function userHasDrivingInput() {
  return keys.has('ArrowUp') || keys.has('KeyW') || keys.has('ArrowDown') || keys.has('KeyS')
    || keys.has('ArrowLeft') || keys.has('KeyA') || keys.has('ArrowRight') || keys.has('KeyD')
    || keys.has('Space');
}

function getManualInput() {
  const throttle = keys.has('ArrowUp') || keys.has('KeyW') ? 1 : 0;
  const brake = keys.has('ArrowDown') || keys.has('KeyS') ? 1 : 0;
  const left = keys.has('ArrowLeft') || keys.has('KeyA') ? 1 : 0;
  const right = keys.has('ArrowRight') || keys.has('KeyD') ? 1 : 0;
  return { throttle, brake, steer: right - left };
}

function updatePhysics(delta) {
  if (state.mode === 'paused' || state.inspecting) return;

  state.timeSec += delta;
  let input = getManualInput();
  state.eBrake = keys.has('Space');

  if (state.autopilot) {
    const error = state.targetSpeed - state.speed;
    const laneWander = Math.sin(state.timeSec * 0.24) * 0.035 + Math.sin(state.timeSec * 0.071) * 0.018;
    const laneCentering = -state.x * 0.105 + state.heading * 0.36;
    input = {
      throttle: THREE.MathUtils.clamp(error * 0.055, 0.12, 1),
      brake: error < -2 ? THREE.MathUtils.clamp(-error * 0.05, 0, 0.38) : 0,
      steer: THREE.MathUtils.clamp(laneWander + laneCentering, -0.16, 0.16),
    };
  }

  state.throttle = THREE.MathUtils.lerp(state.throttle, input.throttle, 1 - Math.exp(-delta * 9));
  state.brake = THREE.MathUtils.lerp(state.brake, Math.max(input.brake, state.eBrake ? 1 : 0), 1 - Math.exp(-delta * 12));
  state.steerInput = input.steer;
  state.steerAngle = THREE.MathUtils.lerp(state.steerAngle, input.steer * 0.46, 1 - Math.exp(-delta * 7.5));

  const drag = 0.62 + 0.00145 * state.speed * state.speed;
  const motor = state.throttle * (34 - state.speed * 0.075);
  const brakeForce = state.brake * (state.eBrake ? 72 : 48);
  state.speed += (motor - drag - brakeForce) * delta;
  state.speed = THREE.MathUtils.clamp(state.speed, 0, state.maxSpeed);

  const speedRatio = state.speed / state.maxSpeed;
  const steerAuthority = THREE.MathUtils.smoothstep(state.speed, 1, 32);
  state.x += state.steerAngle * state.speed * delta * 0.17 * steerAuthority;
  const trackLimit = 5.62;
  if (Math.abs(state.x) > trackLimit) {
    state.x = THREE.MathUtils.clamp(state.x, -trackLimit, trackLimit);
    state.speed = Math.max(0, state.speed - 18 * delta);
  }
  state.heading = THREE.MathUtils.lerp(state.heading, -state.steerAngle * 0.25 * speedRatio, 1 - Math.exp(-delta * 5));
  state.distance += state.speed * delta;
  state.wheelSpin -= state.speed / 0.48 * delta;
  if (Math.abs(state.wheelSpin) > Math.PI * 1000) state.wheelSpin %= Math.PI * 2;

  const roll = state.steerAngle * speedRatio * 0.025;
  const pitch = state.brake * 0.018 - state.throttle * 0.008;
  state.suspension.fl = -roll + pitch;
  state.suspension.fr = roll + pitch;
  state.suspension.rl = -roll - pitch * 0.45;
  state.suspension.rr = roll - pitch * 0.45;
  state.effects.roadStreak = THREE.MathUtils.smoothstep(speedRatio, 0.26, 0.92);
  state.effects.motionBlur = THREE.MathUtils.smoothstep(speedRatio, 0.52, 1) * 0.42;
  state.effects.dust = THREE.MathUtils.smoothstep(speedRatio, 0.2, 0.84) * 0.58;
  state.effects.shake = THREE.MathUtils.smoothstep(speedRatio, 0.58, 1) * 0.14;
}

function updateGameplayCamera(delta) {
  const mode = cameraModes[state.cameraIndex];
  const speedRatio = state.speed / state.maxSpeed;
  const desiredPosition = mode.position.clone().applyQuaternion(car.quaternion).add(car.position);
  const desiredTarget = mode.target.clone().applyQuaternion(car.quaternion).add(car.position);
  const shake = state.effects.shake;
  desiredPosition.x += Math.sin(state.timeSec * 47) * shake;
  desiredPosition.y += Math.sin(state.timeSec * 59 + 1.7) * shake * 0.55;
  desiredPosition.z += Math.sin(state.timeSec * 41 + 0.4) * shake * 0.28;

  if (cameraSnap) {
    camera.position.copy(desiredPosition);
    lookTarget.copy(desiredTarget);
    cameraSnap = false;
  } else {
    camera.position.lerp(desiredPosition, 1 - Math.exp(-delta * 4.8));
    lookTarget.lerp(desiredTarget, 1 - Math.exp(-delta * 6.2));
  }
  camera.lookAt(lookTarget);
  camera.fov = THREE.MathUtils.lerp(camera.fov, mode.fov + speedRatio * 12, 1 - Math.exp(-delta * 3.2));
  camera.updateProjectionMatrix();
  renderPass.camera = camera;
}

function configureStudioCamera(view = studioViews[studioViewIndex]) {
  const { width, height } = getViewportSize();
  const aspect = Math.max(0.5, width / height);
  if (view === 'reference') {
    camera.aspect = aspect;
    camera.fov = 35;
    camera.position.set(-6.8, 2.28, -7.7);
    camera.lookAt(0, 0.7, -0.1);
    camera.updateProjectionMatrix();
    renderPass.camera = camera;
    return;
  }
  const horizontalSpan = view === 'front' || view === 'rear' ? 4.35 : 8.85;
  orthoCamera.left = -horizontalSpan / 2;
  orthoCamera.right = horizontalSpan / 2;
  orthoCamera.top = horizontalSpan / aspect / 2;
  orthoCamera.bottom = -horizontalSpan / aspect / 2;
  orthoCamera.near = 0.05;
  orthoCamera.far = 100;
  orthoCamera.up.set(0, 1, 0);

  if (view === 'side') {
    orthoCamera.position.set(-12, 0.88, 0);
    orthoCamera.lookAt(0, 0.78, 0);
  } else if (view === 'front') {
    orthoCamera.position.set(0, 0.90, -12);
    orthoCamera.lookAt(0, 0.76, 0);
  } else if (view === 'rear') {
    orthoCamera.position.set(0, 0.90, 12);
    orthoCamera.lookAt(0, 0.76, 0);
  } else {
    orthoCamera.up.set(1, 0, 0);
    orthoCamera.position.set(0, 12, 0);
    orthoCamera.lookAt(0, 0.58, 0);
  }
  orthoCamera.updateProjectionMatrix();
  renderPass.camera = orthoCamera;
}

function applyLookDevLighting(mode = 'drive') {
  const presets = {
    drive: { ambient: 1.34, key: 3.05, rim: 0.46, warm: 0.62, exposure: 0.88, environment: 0.58 },
    neutral: { ambient: 1.15, key: 2.4, rim: 0.72, warm: 0.28, exposure: 0.92, environment: 0.74 },
    grazing: { ambient: 0.48, key: 4.1, rim: 1.1, warm: 0.12, exposure: 0.82, environment: 0.46 },
    reference: { ambient: 1.48, key: 3.2, rim: 0.62, warm: 0.38, exposure: 0.94, environment: 0.82 },
  };
  const preset = presets[mode] ?? presets.drive;
  ambient.intensity = preset.ambient;
  keyLight.intensity = preset.key;
  rimLight.intensity = preset.rim;
  warmLight.intensity = preset.warm;
  renderer.toneMappingExposure = preset.exposure;
  scene.environmentIntensity = preset.environment;
}

function setInspecting(enabled, forcedView) {
  state.inspecting = enabled;
  document.body.classList.toggle('inspecting', enabled);
  world.setVisible(!enabled);
  studioFloor.visible = enabled;
  car.position.x = enabled ? 0 : state.x;
  car.rotation.y = enabled ? 0 : state.heading;
  scene.background = enabled ? new THREE.Color(0xe9ebe6) : null;
  scene.fog = enabled ? null : savedFog;
  bloomPass.strength = enabled ? 0.035 : 0.31;
  applyLookDevLighting(enabled ? 'reference' : 'drive');
  if (forcedView && studioViews.includes(forcedView)) studioViewIndex = studioViews.indexOf(forcedView);
  if (enabled) configureStudioCamera(); else cameraSnap = true;
  updateUI();
}

function getTranslatedPartLabels() {
  try {
    return JSON.parse(ui.partTree.dataset.partLabels || '{}');
  } catch {
    return {};
  }
}

function refreshSculptUI() {
  const active = sculptLab.state.active;
  canvas.dataset.controlId = active ? 'sculpt-part-select' : 'race-drive-surface';
  ui.sculptPanel.hidden = !active;
  document.body.classList.toggle('sculpting', active);
  ui.sculptButton.disabled = state.vehicleVariant !== 'toyota8';
  ui.sculptButton.querySelector('small').textContent = active ? uiCopy('return') : uiCopy('lab');
  if (!active) return;

  const parts = sculptLab.listParts().filter((part) => part.detachable);
  const partLabels = getTranslatedPartLabels();
  ui.partTree.replaceChildren(...parts.map((part) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.partId = part.id;
    button.dataset.controlId = 'sculpt-part-select';
    button.setAttribute('role', 'treeitem');
    button.classList.toggle('is-selected', part.id === sculptLab.state.selectedId);
    button.classList.toggle('is-detached', !part.attached || !part.visible);
    const name = document.createElement('span');
    name.textContent = partLabels[part.id] ?? part.id.replaceAll('-', ' ').toUpperCase();
    const status = document.createElement('small');
    status.textContent = part.safetyCritical ? uiCopy('safety') : part.attached ? uiCopy('locked') : uiCopy('free');
    button.append(name, status);
    return button;
  }));

  const selected = sculptLab.state.selectedId;
  ui.selectedPart.textContent = selected
    ? partLabels[selected] ?? selected.replaceAll('-', ' ').toUpperCase()
    : uiCopy('noPart');
  ui.explodeRange.value = String(Math.round(sculptLab.state.explosion * 100));
  ui.explodeValue.textContent = `${String(Math.round(sculptLab.state.explosion * 100)).padStart(3, '0')}%`;
  const ready = canExitSculptLab(sculptLab.state.runtime);
  ui.sculptStatus.textContent = ready
    ? (sculptLab.state.explosion > 0 ? uiCopy('exploded') : uiCopy('assembled'))
    : uiCopy('partsRemoved');
  ui.detachPart.disabled = !selected;
  ui.hidePart.disabled = !selected;
  ui.reassemblePart.disabled = !selected;
}

function enterSculptLab() {
  if (state.vehicleVariant !== 'toyota8' || !sculptLab.enter(car)) return false;
  state.modeBeforeSculpt = state.mode;
  state.mode = 'paused';
  setInspecting(true, 'reference');
  camera.position.set(-6.8, 2.28, -7.7);
  camera.lookAt(sculptOrbitTarget);
  renderPass.camera = camera;
  applyLookDevLighting('neutral');
  refreshSculptUI();
  return true;
}

function leaveSculptLab(autoReassemble = false) {
  if (!sculptLab.state.active) return true;
  if (autoReassemble) sculptLab.reassembleAll();
  if (!sculptLab.exit()) return false;
  state.mode = state.modeBeforeSculpt;
  setInspecting(false);
  refreshSculptUI();
  return true;
}

function toggleSculptLab() {
  if (sculptLab.state.active) leaveSculptLab(true);
  else enterSculptLab();
  renderFrame(0);
}

function cycleCamera() {
  if (sculptLab.state.active) return;
  if (state.inspecting) {
    studioViewIndex = (studioViewIndex + 1) % studioViews.length;
    configureStudioCamera();
  } else {
    state.cameraIndex = (state.cameraIndex + 1) % cameraModes.length;
    cameraSnap = true;
  }
  updateUI();
}

function resetSimulation() {
  state.speed = testMode ? 0 : 74;
  state.distance = 0;
  state.x = 0;
  state.heading = 0;
  state.throttle = 0;
  state.brake = 0;
  state.steerInput = 0;
  state.steerAngle = 0;
  state.wheelSpin = 0;
  state.timeSec = 0;
  state.eBrake = false;
  keys.clear();
  cameraSnap = true;
}

function toggleAutopilot() {
  state.autopilot = !state.autopilot;
  if (state.autopilot) state.targetSpeed = Math.max(84, state.speed);
  updateUI();
}

async function toggleFullscreen() {
  try {
    if (!document.fullscreenElement) await document.documentElement.requestFullscreen();
    else await document.exitFullscreen();
  } catch (error) {
    console.warn('Fullscreen request was rejected:', error);
  }
}

function updateUI() {
  const kph = Math.round(state.speed * 3.6);
  ui.speed.textContent = String(kph).padStart(3, '0');
  ui.speedFill.style.width = `${Math.min(100, state.speed / state.maxSpeed * 100)}%`;
  ui.gear.textContent = state.brake > 0.2
    ? `REGEN // ${uiCopy('braking')}`
    : state.speed > 1 ? `E-DRIVE // ${uiCopy('active')}` : `E-DRIVE // ${uiCopy('ready')}`;
  ui.camera.textContent = state.inspecting
    ? `${studioViews[studioViewIndex] === 'reference' ? 'MATCH' : 'ORTHO'} // ${studioViews[studioViewIndex].toUpperCase()}`
    : cameraModes[state.cameraIndex].name;
  ui.distance.textContent = `${(state.distance / 1000).toFixed(1).padStart(5, '0')} KM`;
  const status = state.autopilot ? uiCopy('autopilot') : uiCopy('manual');
  ui.driveState.querySelector('span').textContent = state.inspecting ? uiCopy('inspection') : status;
  ui.driveState.classList.toggle('manual', !state.autopilot);
  ui.autoButton.querySelector('small').textContent = state.autopilot ? uiCopy('active') : uiCopy('cruise');
  ui.vehicleButton.querySelector('small').textContent = VEHICLE_LABELS[state.vehicleVariant];
  ui.inspectButton.querySelector('small').textContent = state.inspecting ? uiCopy('return') : 'MODEL';
  ui.sculptButton.disabled = state.vehicleVariant !== 'toyota8';
}

function renderFrame(delta = 0) {
  const speedRatio = state.speed / state.maxSpeed;
  updateRacecarVisual(car, state, state.timeSec, delta);
  if (sculptLab.state.active) {
    car.position.x = 0;
    car.rotation.y = 0;
    renderPass.camera = camera;
    sculptLab.update(delta);
  } else if (!state.inspecting) {
    world.update(state.distance, state.speed, speedRatio, delta, state.x);
    updateGameplayCamera(delta);
  } else {
    car.position.x = 0;
    car.rotation.y = 0;
    configureStudioCamera();
  }
  bloomPass.strength = state.inspecting ? 0.025 : state.cameraIndex === 2 ? 0.01 : 0.07 + speedRatio * 0.08;
  bloomPass.radius = 0.42 + speedRatio * 0.20;
  if (!state.inspecting) renderer.toneMappingExposure = state.cameraIndex === 2 ? 0.62 : 0.88;
  composer.render();
  updateUI();
}

function animate(now) {
  requestAnimationFrame(animate);
  const delta = Math.min(0.05, Math.max(0, (now - lastFrameTime) / 1000));
  lastFrameTime = now;
  if (!testMode && !pausedByVisibility) updatePhysics(delta);
  renderFrame(delta);
}

function onResize() {
  const { width, height } = getViewportSize();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.8));
  renderer.setSize(width, height, false);
  composer.setSize(width, height);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  configureStudioCamera();
}

window.addEventListener('resize', onResize);
new ResizeObserver(onResize).observe(canvas);
window.addEventListener('keydown', (event) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) event.preventDefault();
  if (!event.repeat) {
    if (event.code === 'KeyC') cycleCamera();
    if (event.code === 'KeyB') toggleSculptLab();
    if (event.code === 'KeyR' || event.code === 'Enter') {
      if (sculptLab.state.active) {
        sculptLab.reassembleAll();
        refreshSculptUI();
      } else resetSimulation();
    }
    if (event.code === 'Escape' && sculptLab.state.active) leaveSculptLab(true);
    if (event.code === 'KeyF') toggleFullscreen();
    if (event.code === 'KeyV') {
      if (sculptLab.state.active) leaveSculptLab(true);
      else setInspecting(!state.inspecting);
    }
    if (event.code === 'KeyX') cycleVehicleVariant();
    if (event.code === 'KeyP') state.mode = state.mode === 'paused' ? 'running' : 'paused';
  }
  keys.add(event.code);
  if (userHasDrivingInput()) state.autopilot = false;
});
window.addEventListener('keyup', (event) => keys.delete(event.code));
window.addEventListener('blur', () => keys.clear());
document.addEventListener('visibilitychange', () => {
  pausedByVisibility = document.hidden;
  lastFrameTime = performance.now();
});
document.addEventListener('fullscreenchange', onResize);
window.addEventListener('racer-locale-changed', () => {
  refreshSculptUI();
  updateUI();
});

ui.autoButton.addEventListener('click', toggleAutopilot);
ui.cameraButton.addEventListener('click', cycleCamera);
ui.vehicleButton.addEventListener('click', cycleVehicleVariant);
ui.inspectButton.addEventListener('click', () => {
  if (sculptLab.state.active) leaveSculptLab(true);
  else setInspecting(!state.inspecting);
});
ui.sculptButton.addEventListener('click', toggleSculptLab);
ui.fullscreenButton.addEventListener('click', toggleFullscreen);
ui.explodeRange.addEventListener('input', () => {
  sculptLab.setExplosion(Number(ui.explodeRange.value) / 100);
  refreshSculptUI();
});
ui.partTree.addEventListener('click', (event) => {
  const button = event.target.closest('[data-part-id]');
  if (!button) return;
  sculptLab.select(button.dataset.partId);
  refreshSculptUI();
});
ui.detachPart.addEventListener('click', () => {
  sculptLab.detachSelected();
  refreshSculptUI();
});
ui.hidePart.addEventListener('click', () => {
  sculptLab.hideSelected();
  refreshSculptUI();
});
ui.reassemblePart.addEventListener('click', () => {
  sculptLab.reassembleSelected();
  refreshSculptUI();
});
ui.reassembleAll.addEventListener('click', () => {
  sculptLab.reassembleAll();
  refreshSculptUI();
});

let pointerStart = null;
canvas.addEventListener('pointerdown', (event) => {
  if (sculptLab.state.active) {
    sculptLab.pointerDown(event);
    refreshSculptUI();
    canvas.setPointerCapture(event.pointerId);
    return;
  }
  pointerStart = { x: event.clientX, y: event.clientY };
  canvas.setPointerCapture(event.pointerId);
});
canvas.addEventListener('pointermove', (event) => {
  if (sculptLab.state.active) {
    sculptLab.pointerMove(event);
    return;
  }
  if (!pointerStart || state.inspecting) return;
  const dx = event.clientX - pointerStart.x;
  const dy = event.clientY - pointerStart.y;
  state.autopilot = false;
  state.steerInput = THREE.MathUtils.clamp(dx / 120, -1, 1);
  if (state.steerInput < -0.12) keys.add('ArrowLeft'); else keys.delete('ArrowLeft');
  if (state.steerInput > 0.12) keys.add('ArrowRight'); else keys.delete('ArrowRight');
  if (dy < -18) keys.add('ArrowUp'); else keys.delete('ArrowUp');
  if (dy > 22) keys.add('ArrowDown'); else keys.delete('ArrowDown');
});
function releasePointer(event) {
  if (sculptLab.state.active) sculptLab.pointerUp();
  if (pointerStart && canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
  if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
  pointerStart = null;
  for (const code of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']) keys.delete(code);
}
canvas.addEventListener('pointerup', releasePointer);
canvas.addEventListener('pointercancel', releasePointer);
canvas.addEventListener('wheel', (event) => {
  if (!sculptLab.state.active) return;
  event.preventDefault();
  sculptLab.zoom(event.deltaY);
}, { passive: false });

window.advanceTime = (milliseconds) => {
  const steps = Math.max(1, Math.round(milliseconds / (1000 / 60)));
  for (let i = 0; i < steps; i += 1) updatePhysics(1 / 60);
  renderFrame(1 / 60);
};

window.render_game_to_text = () => JSON.stringify({
  mode: sculptLab.state.active ? 'sculpt-lab' : state.inspecting ? 'inspection' : state.mode,
  vehicleVariant: state.vehicleVariant,
  timeSec: Number(state.timeSec.toFixed(3)),
  coordinateSystem: '+X right, +Y up, -Z vehicle forward; meters; vehicle stays near origin while endless world advances by distanceM',
  vehicle: {
    position: { x: Number(state.x.toFixed(3)), y: 0, z: Number((-state.distance).toFixed(3)) },
    headingDeg: Number(THREE.MathUtils.radToDeg(state.heading).toFixed(2)),
    speedKph: Number((state.speed * 3.6).toFixed(1)),
    distanceM: Number(state.distance.toFixed(2)),
    grounded: state.grounded,
    autopilot: state.autopilot,
    throttle: Number(state.throttle.toFixed(3)),
    brake: Number(state.brake.toFixed(3)),
    steerInput: Number(state.steerInput.toFixed(3)),
    steerAngleDeg: Number(THREE.MathUtils.radToDeg(state.steerAngle).toFixed(2)),
    wheelSpinRad: Number(state.wheelSpin.toFixed(3)),
    suspension: Object.fromEntries(Object.entries(state.suspension).map(([key, value]) => [key, Number(value.toFixed(4))])),
  },
  camera: {
    index: state.cameraIndex,
    mode: state.inspecting
      ? `${studioViews[studioViewIndex] === 'reference' ? 'match' : 'ortho'}-${studioViews[studioViewIndex]}`
      : cameraModes[state.cameraIndex].name.toLowerCase().split(' // ')[0],
    fov: Number(camera.fov.toFixed(1)),
  },
  effects: Object.fromEntries(Object.entries(state.effects).map(([key, value]) => [key, Number(value.toFixed(3))])),
  sculptLab: {
    active: sculptLab.state.active,
    selectedPart: sculptLab.state.selectedId,
    explosion: Number(sculptLab.state.explosion.toFixed(3)),
    attachmentReady: sculptLab.state.runtime ? canExitSculptLab(sculptLab.state.runtime) : true,
    detachableParts: car.userData.sculptRuntime
      ? [...car.userData.sculptRuntime.components.values()].filter((record) => record.detachable).length
      : 0,
    triangleCount: car.userData.sculptMetrics?.triangles ?? 0,
    meshCount: car.userData.sculptMetrics?.meshCount ?? 0,
  },
  ui: {
    fullscreen: Boolean(document.fullscreenElement),
    canvasCssPx: [canvas.clientWidth, canvas.clientHeight],
    canvasBufferPx: [canvas.width, canvas.height],
  },
});

window.setStudioView = (view) => {
  if (sculptLab.state.active) leaveSculptLab(true);
  setInspecting(true, view);
  renderFrame(0);
};
window.enterSculptLab = enterSculptLab;
window.leaveSculptLab = () => leaveSculptLab(true);
window.setSculptExplosion = (amount) => {
  sculptLab.setExplosion(amount);
  refreshSculptUI();
  renderFrame(0);
};
window.resetRace = resetSimulation;

spawnCar(state.vehicleVariant);
setInspecting(requestedStudio, requestedView);
if (requestedLab && state.vehicleVariant === 'toyota8') enterSculptLab();
refreshSculptUI();
updateUI();
renderFrame(0);
requestAnimationFrame(animate);

requestAnimationFrame(() => {
  window.__SOL_READY__ = true;
  window.setTimeout(() => ui.loading.classList.add('is-hidden'), testMode ? 40 : 520);
});
} catch (error) {
  started = false;
  throw error;
}
}
