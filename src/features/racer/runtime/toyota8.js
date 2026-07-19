import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createSculptRuntime, registerSculptComponent } from './sculpt-runtime.js';

const TAU = Math.PI * 2;
const PROCEDURAL_TEXTURES = new Map();
const TEXT_TEXTURES = new Map();
let MATERIAL_CACHE = null;

function loftGeometry(stations, radialSegments = 32) {
  const vertices = [];
  const indices = [];

  for (const station of stations) {
    for (let index = 0; index < radialSegments; index += 1) {
      const angle = index / radialSegments * TAU;
      const x = Math.cos(angle) * station.width;
      const y = Math.sin(angle) * station.height;
      const lowerBias = y < 0 ? (station.lowerBias ?? 0.58) : 1;
      vertices.push(station.x + x, station.y + y * lowerBias, station.z);
    }
  }

  for (let ring = 0; ring < stations.length - 1; ring += 1) {
    for (let index = 0; index < radialSegments; index += 1) {
      const next = (index + 1) % radialSegments;
      const a = ring * radialSegments + index;
      const b = ring * radialSegments + next;
      const c = (ring + 1) * radialSegments + next;
      const d = (ring + 1) * radialSegments + index;
      indices.push(a, b, d, b, c, d);
    }
  }

  const firstCenter = vertices.length / 3;
  const first = stations[0];
  vertices.push(first.x, first.y, first.z);
  const lastCenter = vertices.length / 3;
  const last = stations.at(-1);
  vertices.push(last.x, last.y, last.z);
  for (let index = 0; index < radialSegments; index += 1) {
    const next = (index + 1) % radialSegments;
    indices.push(firstCenter, next, index);
    const offset = (stations.length - 1) * radialSegments;
    indices.push(lastCenter, offset + index, offset + next);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

function prismGeometry(points, yBottom, yTop) {
  const shapePoints = points.map(([x, z]) => new THREE.Vector2(x, z));
  const triangles = THREE.ShapeUtils.triangulateShape(shapePoints, []);
  const vertices = [];
  const indices = [];
  for (const [x, z] of points) vertices.push(x, yBottom, z);
  for (const [x, z] of points) vertices.push(x, yTop, z);
  const count = points.length;
  for (const [a, b, c] of triangles) indices.push(c, b, a, count + a, count + b, count + c);
  for (let index = 0; index < count; index += 1) {
    const next = (index + 1) % count;
    indices.push(index, next, count + index, next, count + next, count + index);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function depthPrismGeometry(points, zFront, zBack) {
  const shapePoints = points.map(([x, y]) => new THREE.Vector2(x, y));
  const triangles = THREE.ShapeUtils.triangulateShape(shapePoints, []);
  const vertices = [];
  const indices = [];
  for (const [x, y] of points) vertices.push(x, y, zFront);
  for (const [x, y] of points) vertices.push(x, y, zBack);
  const count = points.length;
  for (const [a, b, c] of triangles) indices.push(c, b, a, count + a, count + b, count + c);
  for (let index = 0; index < count; index += 1) {
    const next = (index + 1) % count;
    indices.push(index, count + index, next, next, count + index, count + next);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function proceduralTexture(id, size, pixel, { color = false, repeat = [1, 1] } = {}) {
  if (PROCEDURAL_TEXTURES.has(id)) return PROCEDURAL_TEXTURES.get(id);
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const offset = (y * size + x) * 4;
      const [red, green, blue, alpha = 255] = pixel(x, y, size);
      data[offset] = red;
      data[offset + 1] = green;
      data[offset + 2] = blue;
      data[offset + 3] = alpha;
    }
  }
  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  texture.name = id;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(...repeat);
  texture.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  texture.needsUpdate = true;
  PROCEDURAL_TEXTURES.set(id, texture);
  return texture;
}

function textureNoise(x, y) {
  const value = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
  return value - Math.floor(value);
}

function createMaterials() {
  if (MATERIAL_CACHE) return MATERIAL_CACHE;
  const paintAlbedo = proceduralTexture('toyota-red-albedo', 512, (x, y) => {
    const low = Math.sin(x * 0.018) * 5 + Math.cos(y * 0.022) * 4;
    const grain = (textureNoise(x, y) - 0.5) * 7;
    const level = Math.round(232 + low + grain);
    return [level, level, level, 255];
  }, { color: true, repeat: [1.8, 3.2] });
  const paintRoughness = proceduralTexture('toyota-red-roughness', 512, (x, y) => {
    const grain = textureNoise(x * 3, y * 3);
    const level = Math.round(104 + grain * 40 + Math.sin((x + y) * 0.03) * 8);
    return [level, level, level, 255];
  }, { repeat: [3, 5] });
  const paintNormal = proceduralTexture('toyota-red-orange-peel-normal', 512, (x, y) => {
    const nx = Math.round(128 + (textureNoise(x, y) - 0.5) * 20);
    const ny = Math.round(128 + (textureNoise(x + 91, y + 47) - 0.5) * 20);
    return [nx, ny, 252, 255];
  }, { repeat: [5, 8] });
  const paintAo = proceduralTexture('toyota-red-ao', 256, (x, y) => {
    const level = Math.round(226 + textureNoise(x, y) * 29);
    return [level, level, level, 255];
  }, { repeat: [2, 4] });
  const carbonAlbedo = proceduralTexture('toyota-carbon-albedo', 256, (x, y) => {
    const warp = (x + Math.floor(y / 4)) % 16 < 8;
    const weft = (y + Math.floor(x / 4)) % 16 < 8;
    const level = warp === weft ? 82 : 46;
    return [level, level + 3, level + 5, 255];
  }, { color: true, repeat: [7, 12] });
  const carbonRoughness = proceduralTexture('toyota-carbon-roughness', 256, (x, y) => {
    const weave = ((x % 12) < 6) === ((y % 12) < 6);
    const level = weave ? 92 : 142;
    return [level, level, level, 255];
  }, { repeat: [7, 12] });
  const carbonNormal = proceduralTexture('toyota-carbon-normal', 256, (x, y) => {
    const diagonal = ((x + y) % 12) - 6;
    return [128 + diagonal * 2, 128 - diagonal * 2, 248, 255];
  }, { repeat: [7, 12] });
  const metalRoughness = proceduralTexture('toyota-metal-radial-roughness', 256, (x, y, size) => {
    const dx = x - size / 2;
    const dy = y - size / 2;
    const angle = Math.atan2(dy, dx);
    const level = Math.round(86 + (Math.sin(angle * 96) * 0.5 + 0.5) * 58);
    return [level, level, level, 255];
  }, { repeat: [2, 2] });
  const rubberNormal = proceduralTexture('toyota-rubber-normal', 256, (x, y) => {
    const rib = Math.sin((x + y * 0.14) * 0.42) * 7;
    return [128 + rib, 128 - rib, 250, 255];
  }, { repeat: [5, 2] });

  const materials = {
    redClearcoat: new THREE.MeshPhysicalMaterial({
      color: 0xb10814,
      map: paintAlbedo,
      metalness: 0.28,
      roughness: 0.2,
      roughnessMap: paintRoughness,
      normalMap: paintNormal,
      normalScale: new THREE.Vector2(0.14, 0.14),
      aoMap: paintAo,
      aoMapIntensity: 0.3,
      clearcoat: 1,
      clearcoatRoughness: 0.08,
      envMapIntensity: 1.45,
    }),
    redDark: new THREE.MeshPhysicalMaterial({
      color: 0x65030a,
      metalness: 0.18,
      roughness: 0.28,
      clearcoat: 0.82,
      clearcoatRoughness: 0.12,
    }),
    whiteComposite: new THREE.MeshPhysicalMaterial({
      color: 0xf4f3ef,
      metalness: 0.04,
      roughness: 0.28,
      clearcoat: 0.88,
      clearcoatRoughness: 0.14,
    }),
    carbon: new THREE.MeshPhysicalMaterial({
      color: 0x34383a,
      map: carbonAlbedo,
      metalness: 0.48,
      roughness: 0.3,
      roughnessMap: carbonRoughness,
      normalMap: carbonNormal,
      normalScale: new THREE.Vector2(0.34, 0.34),
      clearcoat: 0.5,
      clearcoatRoughness: 0.24,
    }),
    void: new THREE.MeshStandardMaterial({ color: 0x020303, metalness: 0.08, roughness: 0.9 }),
    canopyGlass: new THREE.MeshPhysicalMaterial({
      color: 0x0b1115,
      metalness: 0.02,
      roughness: 0.1,
      transmission: 0.12,
      thickness: 0.24,
      transparent: true,
      opacity: 0.9,
      clearcoat: 1,
      clearcoatRoughness: 0.05,
      side: THREE.DoubleSide,
    }),
    alloy: new THREE.MeshStandardMaterial({ color: 0x31373c, metalness: 0.96, roughness: 0.22, roughnessMap: metalRoughness }),
    alloyBright: new THREE.MeshStandardMaterial({ color: 0x9ba1a4, metalness: 0.95, roughness: 0.2, roughnessMap: metalRoughness }),
    rubber: new THREE.MeshStandardMaterial({
      color: 0x08090a, metalness: 0, roughness: 0.94,
      normalMap: rubberNormal, normalScale: new THREE.Vector2(0.24, 0.24),
    }),
    brake: new THREE.MeshStandardMaterial({ color: 0x70777a, metalness: 0.94, roughness: 0.36, roughnessMap: metalRoughness }),
    caliper: new THREE.MeshStandardMaterial({ color: 0xd2b400, metalness: 0.45, roughness: 0.32 }),
    glow: new THREE.MeshStandardMaterial({
      color: 0xc8f5ff,
      emissive: 0xa4ebff,
      emissiveIntensity: 2.7,
      metalness: 0.04,
      roughness: 0.12,
      toneMapped: false,
    }),
    redGlow: new THREE.MeshBasicMaterial({ color: 0xff2a21, toneMapped: false }),
    tireMark: new THREE.MeshBasicMaterial({ color: 0xdde5e7, toneMapped: false }),
    tireBlue: new THREE.MeshBasicMaterial({ color: 0x1688ce, toneMapped: false }),
  };
  materials.machinedMetal = materials.alloyBright;
  materials.brakeSteel = materials.brake;
  materials.lightLens = new THREE.MeshPhysicalMaterial({
    color: 0xc9f4ff,
    emissive: 0x83dfff,
    emissiveIntensity: 1.6,
    metalness: 0.05,
    roughness: 0.08,
    transmission: 0.16,
    transparent: true,
    opacity: 0.92,
    clearcoat: 1,
    clearcoatRoughness: 0.04,
  });
  MATERIAL_CACHE = materials;
  return MATERIAL_CACHE;
}

function addMesh(group, geometry, material, name, position = [0, 0, 0], scale = [1, 1, 1]) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name;
  mesh.position.set(...position);
  mesh.scale.set(...scale);
  group.add(mesh);
  return mesh;
}

function curveTube(group, points, radius, material, name) {
  const curve = new THREE.CatmullRomCurve3(points.map((point) => new THREE.Vector3(...point)));
  return addMesh(group, new THREE.TubeGeometry(curve, 28, radius, 7, false), material, name);
}

function beamBetween(group, start, end, radius, material, name) {
  const a = new THREE.Vector3(...start);
  const b = new THREE.Vector3(...end);
  const direction = b.clone().sub(a);
  const beam = addMesh(group, new THREE.CylinderGeometry(radius, radius, direction.length(), 10), material, name);
  beam.position.copy(a).add(b).multiplyScalar(0.5);
  beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
  return beam;
}

function createTextTexture(label, foreground = '#ffffff', background = 'rgba(0,0,0,0)') {
  const cacheKey = `${label}|${foreground}|${background}`;
  if (TEXT_TEXTURES.has(cacheKey)) return TEXT_TEXTURES.get(cacheKey);
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const context = canvas.getContext('2d');
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = background;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = foreground;
  context.font = '900 102px Arial Black, Arial, sans-serif';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(label, canvas.width / 2, canvas.height / 2 + 4);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  TEXT_TEXTURES.set(cacheKey, texture);
  return texture;
}

function addSideDecal(group, label, width, height, x, y, z, side, options = {}) {
  const texture = createTextTexture(label, options.foreground, options.background);
  const material = new THREE.MeshBasicMaterial({ map: texture, transparent: true, side: THREE.DoubleSide, depthWrite: false });
  const decal = addMesh(group, new THREE.PlaneGeometry(width, height), material, options.name ?? `decal-${label}-${side}`, [x, y, z]);
  decal.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
  decal.renderOrder = 5;
  return decal;
}

function addTopDecal(group, label, width, height, x, y, z, options = {}) {
  const texture = createTextTexture(label, options.foreground, options.background);
  const material = new THREE.MeshBasicMaterial({ map: texture, transparent: true, side: THREE.DoubleSide, depthWrite: false });
  const decal = addMesh(group, new THREE.PlaneGeometry(width, height), material, options.name ?? `decal-${label}-top`, [x, y, z]);
  decal.rotation.x = -Math.PI / 2;
  decal.renderOrder = 5;
  return decal;
}

function createWheel(radius, width, materials, name) {
  const root = new THREE.Group();
  root.name = name;
  const spin = new THREE.Group();
  spin.name = `${name}-spin`;
  root.add(spin);

  const tire = addMesh(spin, new THREE.CylinderGeometry(radius, radius, width, 56, 2), materials.rubber, `${name}-tire`);
  tire.geometry.rotateZ(Math.PI / 2);

  const rotor = addMesh(spin, new THREE.CylinderGeometry(radius * 0.43, radius * 0.43, width * 1.08, 48), materials.brake, `${name}-brake`);
  rotor.geometry.rotateZ(Math.PI / 2);

  const brakeAssembly = new THREE.Group();
  brakeAssembly.name = `${name}-brake-module`;
  root.add(brakeAssembly);
  brakeAssembly.attach(rotor);

  const rimGeometries = [];
  for (const face of [-1, 1]) {
    const faceX = face * width * 0.515;
    const rimGeometry = new THREE.TorusGeometry(radius * 0.61, radius * 0.055, 10, 48);
    rimGeometry.rotateY(Math.PI / 2);
    rimGeometry.translate(faceX, 0, 0);
    rimGeometries.push(rimGeometry);
  }
  const hubGeometry = new THREE.CylinderGeometry(radius * 0.12, radius * 0.12, width * 1.12, 24);
  hubGeometry.rotateZ(Math.PI / 2);
  rimGeometries.push(hubGeometry);
  addMesh(spin, mergeGeometries(rimGeometries), materials.alloyBright, `${name}-rim-and-hub`);

  const spokeGeometry = new THREE.BoxGeometry(width * 1.08, radius * 0.055, radius * 0.72);
  const spokes = new THREE.InstancedMesh(spokeGeometry, materials.alloy, 10);
  spokes.name = `${name}-spokes`;
  const spokeMatrix = new THREE.Matrix4();
  for (let index = 0; index < 10; index += 1) {
    spokeMatrix.makeRotationX(index / 10 * TAU);
    spokes.setMatrixAt(index, spokeMatrix);
  }
  spokes.instanceMatrix.needsUpdate = true;
  spin.add(spokes);
  addMesh(brakeAssembly, new RoundedBoxGeometry(width * 1.13, radius * 0.19, radius * 0.12, 2, 0.025), materials.caliper, `${name}-caliper`, [0, 0.03, radius * 0.28]);

  const treadGeometry = new THREE.BoxGeometry(width * 1.015, radius * 0.045, radius * 0.17);
  const tread = new THREE.InstancedMesh(treadGeometry, materials.rubber, 36);
  tread.name = `${name}-tread`;
  const treadMatrix = new THREE.Matrix4();
  const treadQuaternion = new THREE.Quaternion();
  for (let index = 0; index < 36; index += 1) {
    const angle = index / 36 * TAU;
    treadQuaternion.setFromEuler(new THREE.Euler(angle, 0, 0));
    treadMatrix.compose(
      new THREE.Vector3(0, Math.cos(angle) * (radius + 0.012), Math.sin(angle) * (radius + 0.012)),
      treadQuaternion,
      new THREE.Vector3(1, 1, 1),
    );
    tread.setMatrixAt(index, treadMatrix);
  }
  tread.instanceMatrix.needsUpdate = true;
  spin.add(tread);

  const drillGeometry = new THREE.CylinderGeometry(radius * 0.018, radius * 0.018, width * 1.09, 8);
  drillGeometry.rotateZ(Math.PI / 2);
  const drills = new THREE.InstancedMesh(drillGeometry, materials.void, 18);
  drills.name = `${name}-brake-drills`;
  const drillMatrix = new THREE.Matrix4();
  for (let index = 0; index < 18; index += 1) {
    const angle = index / 18 * TAU;
    drillMatrix.makeTranslation(0, Math.cos(angle) * radius * 0.33, Math.sin(angle) * radius * 0.33);
    drills.setMatrixAt(index, drillMatrix);
  }
  drills.instanceMatrix.needsUpdate = true;
  brakeAssembly.add(drills);

  root.userData.spinGroup = spin;
  root.userData.brakeAssembly = brakeAssembly;
  return root;
}

function createSuspensionModule(parent, data, materials, id) {
  const group = new THREE.Group();
  group.name = id;
  parent.add(group);
  const side = Math.sign(data.x);
  const innerX = side * (data.z < 0 ? 0.7 : 0.74);
  const outerX = data.x - side * data.width * 0.34;
  const links = [
    [[innerX, 0.36, data.z - 0.3], [outerX, data.y - 0.18, data.z - 0.12]],
    [[innerX, 0.36, data.z + 0.3], [outerX, data.y - 0.18, data.z + 0.12]],
    [[innerX, 0.73, data.z - 0.24], [outerX, data.y + 0.16, data.z - 0.08]],
    [[innerX, 0.73, data.z + 0.24], [outerX, data.y + 0.16, data.z + 0.08]],
    [[innerX, 0.42, data.z], [side * 0.94, 0.92, data.z + (data.z < 0 ? 0.18 : -0.18)]],
  ];
  const geometry = new THREE.CylinderGeometry(0.035, 0.035, 1, 10);
  const linksMesh = new THREE.InstancedMesh(geometry, materials.machinedMetal, links.length);
  linksMesh.name = `${id}-links`;
  const matrix = new THREE.Matrix4();
  const midpoint = new THREE.Vector3();
  const direction = new THREE.Vector3();
  const quaternion = new THREE.Quaternion();
  for (let index = 0; index < links.length; index += 1) {
    const start = new THREE.Vector3(...links[index][0]);
    const end = new THREE.Vector3(...links[index][1]);
    midpoint.copy(start).add(end).multiplyScalar(0.5);
    direction.copy(end).sub(start);
    quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.clone().normalize());
    matrix.compose(midpoint, quaternion, new THREE.Vector3(1, direction.length(), 1));
    linksMesh.setMatrixAt(index, matrix);
  }
  linksMesh.instanceMatrix.needsUpdate = true;
  group.add(linksMesh);
  const hardpoint = new THREE.Object3D();
  hardpoint.name = `${id}-hardpoint`;
  hardpoint.position.set(innerX, 0.54, data.z);
  group.add(hardpoint);
  return group;
}

function addWheelArch(group, side, z, radius, materials, axle) {
  const sideName = side < 0 ? 'left' : 'right';
  const arch = addMesh(
    group,
    new THREE.TorusGeometry(radius, 0.055, 10, 64),
    materials.void,
    `wheel-arch-${axle}-${sideName}`,
    [side * 1.925, radius, z],
  );
  arch.rotation.y = Math.PI / 2;
  return arch;
}

function registerMacro(runtime, parent, id, explosionDirection, collider) {
  const group = new THREE.Group();
  group.name = id;
  parent.add(group);
  registerSculptComponent(runtime, {
    id,
    node: group,
    parent,
    explosionDirection,
    explosionDistance: 0.7,
    detachable: false,
    safetyCritical: id === 'chassis',
    collider,
    destructionGroup: id,
  });
  return group;
}

function registerExistingPart(runtime, parent, definition) {
  const pivot = new THREE.Group();
  pivot.name = definition.id;
  pivot.position.fromArray(definition.anchor ?? [0, 0, 0]);
  parent.add(pivot);
  parent.updateWorldMatrix(true, true);
  pivot.updateWorldMatrix(true, false);

  for (const name of definition.children) {
    const child = parent.getObjectByName(name);
    if (child && child !== pivot) pivot.attach(child);
  }

  const socket = new THREE.Object3D();
  socket.name = `${definition.id}-socket`;
  socket.position.copy(pivot.position);
  socket.quaternion.copy(pivot.quaternion);
  parent.add(socket);

  registerSculptComponent(runtime, {
    id: definition.id,
    node: pivot,
    parent,
    socket,
    explosionDirection: definition.explosionDirection,
    explosionDistance: definition.explosionDistance ?? 1.15,
    detachable: true,
    safetyCritical: definition.safetyCritical ?? false,
    collider: definition.collider,
    destructionGroup: definition.destructionGroup ?? definition.id,
  });
  runtime.meshes[definition.id] = pivot;
  return pivot;
}

function registerPlayableAssemblies(runtime, macros) {
  const { frontAero, cockpit, bodyShell, rearAero } = macros;
  const definitions = [
    {
      id: 'nose-shell', parent: frontAero, anchor: [0, 0.48, -2.72], explosionDirection: [0, 0.16, -1],
      children: [
        'nose-deck', 'nose-number-8', 'nose-toyota-mark', 'front-center-grille', 'front-white-lip',
        'nose-channel-left', 'nose-channel-right', 'nose-panel-gap-left', 'nose-panel-gap-right',
        'front-grille-cells',
      ],
      collider: { type: 'box', scale: [2.1, 0.54, 2.9] },
    },
    {
      id: 'splitter', parent: frontAero, anchor: [0, 0.16, -4.03], explosionDirection: [0, -0.18, -1],
      children: ['front-splitter', 'front-splitter-fasteners'], collider: { type: 'box', scale: [4.08, 0.1, 0.64] },
    },
    ...[-1, 1].flatMap((side) => {
      const sideName = side < 0 ? 'left' : 'right';
      return [
        {
          id: `front-${sideName}-fender`, parent: frontAero, anchor: [side * 1.46, 0.62, -2.55],
          explosionDirection: [side, 0.18, -0.12],
          children: [
            `front-fender-${sideName}`, `front-white-shoulder-${sideName}`,
            `wheel-arch-front-${sideName}`, `denso-${sideName}`,
          ],
          collider: { type: 'capsule', radius: 0.62, length: 2.45 },
        },
        {
          id: `${sideName}-headlight`, parent: frontAero, anchor: [side * 1.36, 0.57, -3.66],
          explosionDirection: [side, 0.14, -0.62], explosionDistance: 0.72,
          children: [
            `headlight-housing-${sideName}`, `headlight-signature-${sideName}`,
            `headlight-lower-${sideName}`, `headlight-blade-${sideName}`,
          ],
          collider: { type: 'box', scale: [0.92, 0.24, 0.68] },
        },
      ];
    }),
    {
      id: 'canopy', parent: cockpit, anchor: [0, 0.9, -0.28], explosionDirection: [0, 1, -0.1],
      children: ['cockpit-canopy', 'canopy-spine', 'windshield-banner'],
      collider: { type: 'ellipsoid', scale: [1.45, 0.72, 2.7] }, safetyCritical: true,
    },
    {
      id: 'roof-intake', parent: cockpit, anchor: [0, 1.49, 0.42], explosionDirection: [0, 1, 0.2],
      children: ['roof-intake-shell', 'roof-intake'], collider: { type: 'box', scale: [0.56, 0.28, 0.74] },
    },
    {
      id: 'driver-seat', parent: cockpit, anchor: [0, 0.74, 0.08], explosionDirection: [0, 0.8, 0.35],
      children: ['driver-seat-shell', 'driver-headrest'], collider: { type: 'box', scale: [0.54, 0.86, 0.8] },
    },
    {
      id: 'steering-wheel', parent: cockpit, anchor: [0, 0.87, -0.88], explosionDirection: [0, 0.35, -1],
      children: ['steering-rim', 'steering-hub'], collider: { type: 'cylinder', radius: 0.22, length: 0.12 },
    },
    ...[-1, 1].flatMap((side) => {
      const sideName = side < 0 ? 'left' : 'right';
      return [
        {
          id: `${sideName}-sidepod`, parent: bodyShell, anchor: [side * 1.43, 0.54, 0.15],
          explosionDirection: [side, 0.12, 0],
          children: [
            `sidepod-shoulder-${sideName}`, `side-tunnel-${sideName}`, `side-intake-${sideName}`, `sidepod-duct-${sideName}`,
            `mirror-${sideName}`, `mirror-stem-${sideName}`, `side-number-${sideName}`,
            `fujitsu-${sideName}`, `hy-${sideName}`,
          ],
          collider: { type: 'box', scale: [0.92, 0.76, 3.2] },
        },
        {
          id: `rear-${sideName}-fender`, parent: bodyShell, anchor: [side * 1.47, 0.62, 2.58],
          explosionDirection: [side, 0.18, 0.12],
          children: [`rear-fender-${sideName}`, `wheel-arch-rear-${sideName}`, `denso-rear-${sideName}`, `wec-${sideName}`],
          collider: { type: 'capsule', radius: 0.64, length: 2.5 },
        },
      ];
    }),
    {
      id: 'engine-cover', parent: bodyShell, anchor: [0, 0.76, 2.08], explosionDirection: [0, 0.75, 0.35],
      children: ['engine-cover'], collider: { type: 'box', scale: [1.56, 0.82, 3.0] },
    },
    {
      id: 'dorsal-fin', parent: bodyShell, anchor: [0, 1.08, 2.1], explosionDirection: [0, 0.25, 1],
      children: ['dorsal-fin', 'fin-toyota-mark'], collider: { type: 'box', scale: [0.12, 1.12, 2.7] },
    },
    {
      id: 'rear-diffuser', parent: rearAero, anchor: [0, 0.18, 3.52], explosionDirection: [0, -0.22, 1],
      children: [
        'rear-diffuser', 'diffuser-vane--1.08', 'diffuser-vane--0.54', 'diffuser-vane-0',
        'diffuser-vane-0.54', 'diffuser-vane-1.08',
        'diffuser-tunnel-1', 'diffuser-tunnel-2', 'diffuser-tunnel-3', 'diffuser-tunnel-4',
      ],
      collider: { type: 'box', scale: [3.84, 0.32, 1.18] },
    },
    {
      id: 'rear-wing', parent: rearAero, anchor: [0, 1.58, 3.56], explosionDirection: [0, 0.55, 1],
      children: [
        'rear-wing', 'rear-wing-flap', 'rear-wing-pylon-left', 'rear-wing-pylon-right',
        'rear-wing-endplate-left', 'rear-wing-endplate-right', 'wing-toyota-right',
      ],
      collider: { type: 'box', scale: [3.96, 0.82, 0.8] }, safetyCritical: true,
    },
  ];

  for (const definition of definitions) registerExistingPart(runtime, definition.parent, definition);
}

function buildMacroBody(body, runningGear, runtime, materials) {
  const chassis = registerMacro(runtime, body, 'chassis', [0, -0.4, 0], { type: 'box', scale: [1.8, 0.8, 5.7] });
  const frontAero = registerMacro(runtime, body, 'front-aero', [0, 0.1, -1], { type: 'box', scale: [4.1, 0.9, 2.6] });
  const cockpit = registerMacro(runtime, body, 'cockpit', [0, 1, -0.2], { type: 'box', scale: [1.5, 1.1, 2.8] });
  const bodyShell = registerMacro(runtime, body, 'body-shell', [0, 0.35, 0.6], { type: 'compound', scale: [3.95, 1.3, 4.8] });
  const gear = registerMacro(runtime, runningGear, 'running-gear', [0, -0.1, 0], { type: 'compound', scale: [4.0, 1.2, 5.3] });
  const rearAero = registerMacro(runtime, body, 'rear-aero', [0, 0.4, 1], { type: 'box', scale: [4.0, 1.5, 1.8] });

  addMesh(chassis, loftGeometry([
    { x: 0, y: 0.42, z: -3.0, width: 0.48, height: 0.18 },
    { x: 0, y: 0.46, z: -1.75, width: 0.78, height: 0.28 },
    { x: 0, y: 0.48, z: 0.35, width: 0.88, height: 0.34 },
    { x: 0, y: 0.44, z: 2.95, width: 0.66, height: 0.24 },
  ]), materials.carbon, 'carbon-monocoque');
  addMesh(chassis, prismGeometry([
    [-0.42, -4.3], [0.42, -4.3], [1.98, -4.02], [2.05, -3.65], [1.91, 3.82],
    [1.42, 4.05], [-1.42, 4.05], [-1.91, 3.82], [-2.05, -3.65], [-1.98, -4.02],
  ], 0.1, 0.17), materials.carbon, 'floor-plank');

  addMesh(frontAero, loftGeometry([
    { x: 0, y: 0.31, z: -4.24, width: 0.2, height: 0.045 },
    { x: 0, y: 0.37, z: -3.93, width: 0.62, height: 0.09 },
    { x: 0, y: 0.46, z: -3.42, width: 0.98, height: 0.14 },
    { x: 0, y: 0.54, z: -2.78, width: 1.02, height: 0.18 },
    { x: 0, y: 0.6, z: -2.02, width: 0.86, height: 0.2 },
    { x: 0, y: 0.61, z: -1.38, width: 0.72, height: 0.18 },
  ]), materials.redClearcoat, 'nose-deck');
  addMesh(frontAero, new RoundedBoxGeometry(4.08, 0.09, 0.62, 4, 0.07), materials.carbon, 'front-splitter', [0, 0.16, -4.03]).rotation.x = -0.025;
  addMesh(frontAero, new RoundedBoxGeometry(1.38, 0.28, 0.1, 4, 0.04), materials.void, 'front-center-grille', [0, 0.31, -4.23]);
  addMesh(frontAero, new RoundedBoxGeometry(1.72, 0.055, 0.13, 3, 0.025), materials.whiteComposite, 'front-white-lip', [0, 0.49, -4.18]);
  const splitterFasteners = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.022, 0.022, 0.018, 10),
    materials.machinedMetal,
    12,
  );
  splitterFasteners.name = 'front-splitter-fasteners';
  const fastenerMatrix = new THREE.Matrix4();
  for (let index = 0; index < 12; index += 1) {
    fastenerMatrix.makeTranslation(-1.72 + index * (3.44 / 11), 0.216, -4.02);
    splitterFasteners.setMatrixAt(index, fastenerMatrix);
  }
  splitterFasteners.instanceMatrix.needsUpdate = true;
  frontAero.add(splitterFasteners);

  const grilleCells = new THREE.InstancedMesh(
    new RoundedBoxGeometry(0.075, 0.15, 0.025, 1, 0.012),
    materials.carbon,
    13,
  );
  grilleCells.name = 'front-grille-cells';
  const grilleMatrix = new THREE.Matrix4();
  for (let index = 0; index < 13; index += 1) {
    grilleMatrix.makeTranslation(-0.56 + index * (1.12 / 12), 0.31 + (index % 2 ? 0.035 : -0.035), -4.288);
    grilleCells.setMatrixAt(index, grilleMatrix);
  }
  grilleCells.instanceMatrix.needsUpdate = true;
  frontAero.add(grilleCells);

  for (const side of [-1, 1]) {
    const sideName = side < 0 ? 'left' : 'right';
    curveTube(frontAero, [
      [side * 0.34, 0.43, -3.88],
      [side * 0.55, 0.54, -3.25],
      [side * 0.66, 0.66, -2.52],
      [side * 0.62, 0.71, -1.56],
    ], 0.035, materials.void, `nose-channel-${sideName}`);
    curveTube(frontAero, [
      [side * 0.72, 0.48, -3.72],
      [side * 0.9, 0.61, -3.06],
      [side * 0.84, 0.77, -2.14],
      [side * 0.7, 0.75, -1.5],
    ], 0.012, materials.void, `nose-panel-gap-${sideName}`);
  }

  for (const side of [-1, 1]) {
    const sideName = side < 0 ? 'left' : 'right';
    addMesh(frontAero, loftGeometry([
      { x: side * 1.03, y: 0.39, z: -3.9, width: 0.16, height: 0.06 },
      { x: side * 1.3, y: 0.5, z: -3.55, width: 0.26, height: 0.16 },
      { x: side * 1.46, y: 0.63, z: -3.08, width: 0.36, height: 0.31 },
      { x: side * 1.5, y: 0.68, z: -2.56, width: 0.42, height: 0.39 },
      { x: side * 1.45, y: 0.65, z: -2.08, width: 0.38, height: 0.35 },
      { x: side * 1.27, y: 0.53, z: -1.56, width: 0.27, height: 0.18 },
      { x: side * 1.02, y: 0.45, z: -1.28, width: 0.16, height: 0.08 },
    ]), materials.redClearcoat, `front-fender-${sideName}`);

    const housingPoints = [
      [side * 0.86, 0.55, -3.9],
      [side * 1.2, 0.58, -3.78],
      [side * 1.56, 0.62, -3.58],
      [side * 1.74, 0.59, -3.36],
    ];
    curveTube(frontAero, housingPoints, 0.09, materials.void, `headlight-housing-${sideName}`);
    curveTube(frontAero, housingPoints.map(([x, y, z]) => [x, y + 0.014, z - 0.008]), 0.026, materials.glow, `headlight-signature-${sideName}`);
    curveTube(frontAero, [
      [side * 0.9, 0.59, -3.9],
      [side * 1.24, 0.62, -3.78],
      [side * 1.58, 0.65, -3.57],
    ], 0.014, materials.whiteComposite, `headlight-blade-${sideName}`);
    curveTube(frontAero, [
      [side * 0.86, 0.49, -3.88],
      [side * 1.24, 0.5, -3.75],
      [side * 1.62, 0.52, -3.54],
    ], 0.018, materials.glow, `headlight-lower-${sideName}`);

    addMesh(frontAero, prismGeometry(side < 0 ? [
      [-1.7, -3.52], [-0.75, -3.78], [-0.68, -2.12], [-1.22, -1.58], [-1.5, -2.08],
    ] : [
      [1.7, -3.52], [0.75, -3.78], [0.68, -2.12], [1.22, -1.58], [1.5, -2.08],
    ], 0.79, 0.825), materials.whiteComposite, `front-white-shoulder-${sideName}`);
    addSideDecal(frontAero, 'DENSO', 0.58, 0.18, side * 1.93, 0.84, -2.94, side, {
      name: `denso-${sideName}`,
      foreground: '#ffffff',
    });
    addWheelArch(frontAero, side, -2.55, 0.585, materials, 'front');
  }

  addTopDecal(frontAero, '8', 0.64, 0.72, 0, 0.745, -2.72, { name: 'nose-number-8' });
  addTopDecal(frontAero, 'TOYOTA', 0.78, 0.26, 0, 0.62, -3.5, { name: 'nose-toyota-mark' });

  addMesh(cockpit, loftGeometry([
    { x: 0, y: 0.66, z: -1.5, width: 0.64, height: 0.12 },
    { x: 0, y: 0.8, z: -1.02, width: 0.76, height: 0.24 },
    { x: 0, y: 0.88, z: -0.18, width: 0.74, height: 0.31 },
    { x: 0, y: 0.8, z: 0.72, width: 0.62, height: 0.22 },
    { x: 0, y: 0.68, z: 1.3, width: 0.48, height: 0.1 },
  ]), materials.whiteComposite, 'cockpit-fairing');
  addMesh(cockpit, new THREE.SphereGeometry(1, 48, 24, 0, TAU, 0, Math.PI / 2), materials.canopyGlass, 'cockpit-canopy', [0, 0.9, -0.28], [0.7, 0.59, 1.34]);
  addMesh(cockpit, new RoundedBoxGeometry(0.12, 0.07, 2.34, 3, 0.03), materials.carbon, 'canopy-spine', [0, 1.36, -0.18]).rotation.x = -0.045;
  addMesh(cockpit, new RoundedBoxGeometry(0.54, 0.17, 0.72, 3, 0.07), materials.whiteComposite, 'roof-intake-shell', [0, 1.49, 0.42]);
  addMesh(cockpit, new RoundedBoxGeometry(0.28, 0.1, 0.36, 3, 0.04), materials.void, 'roof-intake', [0, 1.59, 0.48]);
  addTopDecal(cockpit, 'TOYOTA HYBRID', 1.0, 0.22, 0, 1.35, -0.97, { name: 'windshield-banner' });
  const seat = addMesh(cockpit, new RoundedBoxGeometry(0.48, 0.72, 0.62, 4, 0.1), materials.carbon, 'driver-seat-shell', [0, 0.69, 0.08]);
  seat.rotation.x = -0.18;
  addMesh(cockpit, new RoundedBoxGeometry(0.36, 0.32, 0.22, 3, 0.07), materials.carbon, 'driver-headrest', [0, 1.08, 0.28]).rotation.x = -0.18;
  const steeringRim = addMesh(cockpit, new THREE.TorusGeometry(0.2, 0.025, 8, 28), materials.carbon, 'steering-rim', [0, 0.87, -0.88]);
  steeringRim.rotation.x = -0.28;
  addMesh(cockpit, new RoundedBoxGeometry(0.22, 0.12, 0.08, 2, 0.025), materials.alloy, 'steering-hub', [0, 0.87, -0.86]).rotation.x = -0.28;

  for (const side of [-1, 1]) {
    const sideName = side < 0 ? 'left' : 'right';
    addMesh(bodyShell, loftGeometry([
      { x: side * 1.03, y: 0.43, z: -1.48, width: 0.17, height: 0.08 },
      { x: side * 1.27, y: 0.54, z: -1.08, width: 0.29, height: 0.18 },
      { x: side * 1.42, y: 0.62, z: -0.48, width: 0.37, height: 0.28 },
      { x: side * 1.48, y: 0.64, z: 0.28, width: 0.39, height: 0.3 },
      { x: side * 1.42, y: 0.59, z: 1.03, width: 0.34, height: 0.23 },
      { x: side * 1.18, y: 0.48, z: 1.58, width: 0.22, height: 0.12 },
    ]), materials.redClearcoat, `sidepod-shoulder-${sideName}`);

    addMesh(bodyShell, loftGeometry([
      { x: side * 1.18, y: 0.29, z: -1.32, width: 0.11, height: 0.06 },
      { x: side * 1.47, y: 0.31, z: -0.84, width: 0.22, height: 0.1 },
      { x: side * 1.57, y: 0.32, z: 0.18, width: 0.24, height: 0.11 },
      { x: side * 1.48, y: 0.31, z: 1.18, width: 0.2, height: 0.09 },
      { x: side * 1.22, y: 0.29, z: 1.62, width: 0.1, height: 0.05 },
    ]), materials.void, `side-tunnel-${sideName}`);
    addMesh(bodyShell, new RoundedBoxGeometry(0.13, 0.46, 0.74, 4, 0.08), materials.void, `side-intake-${sideName}`, [side * 1.73, 0.58, -0.92]).rotation.y = side * 0.04;
    const sidepodDuct = addMesh(
      bodyShell,
      new THREE.TorusGeometry(0.24, 0.055, 8, 28, Math.PI * 1.18),
      materials.carbon,
      `sidepod-duct-${sideName}`,
      [side * 1.79, 0.66, -0.86],
      [1, 1.25, 1],
    );
    sidepodDuct.rotation.y = Math.PI / 2;
    sidepodDuct.rotation.x = side * 0.08;

    addMesh(bodyShell, loftGeometry([
      { x: side * 1.04, y: 0.43, z: 1.22, width: 0.18, height: 0.08 },
      { x: side * 1.3, y: 0.54, z: 1.68, width: 0.28, height: 0.19 },
      { x: side * 1.47, y: 0.65, z: 2.2, width: 0.37, height: 0.33 },
      { x: side * 1.5, y: 0.68, z: 2.62, width: 0.4, height: 0.39 },
      { x: side * 1.45, y: 0.63, z: 3.04, width: 0.36, height: 0.32 },
      { x: side * 1.26, y: 0.51, z: 3.45, width: 0.26, height: 0.17 },
      { x: side * 1.02, y: 0.4, z: 3.72, width: 0.15, height: 0.07 },
    ]), materials.redClearcoat, `rear-fender-${sideName}`);
    addWheelArch(bodyShell, side, 2.58, 0.605, materials, 'rear');

    beamBetween(bodyShell, [side * 0.88, 0.86, -0.92], [side * 1.34, 1.0, -1.12], 0.018, materials.carbon, `mirror-stem-${sideName}`);
    addMesh(bodyShell, new RoundedBoxGeometry(0.19, 0.08, 0.34, 3, 0.04), materials.whiteComposite, `mirror-${sideName}`, [side * 1.42, 1.04, -1.18]).rotation.y = side * 0.34;

    addSideDecal(bodyShell, '8', 0.66, 0.58, side * 1.895, 0.66, -0.02, side, { name: `side-number-${sideName}`, background: '#bd0714' });
    addSideDecal(bodyShell, 'DENSO', 0.92, 0.3, side * 1.89, 0.82, 2.55, side, { name: `denso-rear-${sideName}`, foreground: '#ffffff' });
    addSideDecal(bodyShell, 'WEC', 0.58, 0.26, side * 1.895, 0.48, 2.08, side, { name: `wec-${sideName}`, foreground: '#ffffff' });
    addSideDecal(bodyShell, 'FUJITSU', 0.76, 0.22, side * 1.88, 0.46, 0.86, side, { name: `fujitsu-${sideName}`, foreground: '#ffffff' });
    addSideDecal(bodyShell, 'HY', 0.34, 0.28, side * 1.87, 0.86, 0.38, side, { name: `hy-${sideName}`, foreground: '#ffffff', background: '#d20916' });
  }

  addMesh(bodyShell, loftGeometry([
    { x: 0, y: 0.7, z: 0.64, width: 0.54, height: 0.14 },
    { x: 0, y: 0.84, z: 1.26, width: 0.72, height: 0.31 },
    { x: 0, y: 0.82, z: 2.08, width: 0.76, height: 0.34 },
    { x: 0, y: 0.69, z: 2.88, width: 0.62, height: 0.23 },
    { x: 0, y: 0.53, z: 3.55, width: 0.4, height: 0.1 },
  ]), materials.redClearcoat, 'engine-cover');
  addMesh(bodyShell, depthPrismGeometry([
    [-0.045, 0.72], [-0.045, 1.46], [0.045, 1.82], [0.045, 0.72],
  ], 0.72, 3.3), materials.redClearcoat, 'dorsal-fin');
  addSideDecal(bodyShell, 'TOYOTA', 0.9, 0.28, 0.052, 1.44, 2.23, 1, { name: 'fin-toyota-mark', foreground: '#ffffff' });

  addMesh(rearAero, prismGeometry([
    [-1.76, 2.95], [1.76, 2.95], [1.92, 4.08], [0.86, 3.84], [-0.86, 3.84], [-1.92, 4.08],
  ], 0.1, 0.23), materials.carbon, 'rear-diffuser');
  for (const x of [-1.08, -0.54, 0, 0.54, 1.08]) {
    addMesh(rearAero, new THREE.BoxGeometry(0.035, 0.26, 1.0), materials.carbon, `diffuser-vane-${x}`, [x, 0.25, 3.58]).rotation.x = 0.1;
  }
  [-0.9, -0.3, 0.3, 0.9].forEach((x, index) => {
    const tunnel = addMesh(
      rearAero,
      new RoundedBoxGeometry(0.42, 0.16, 1.3, 2, 0.045),
      materials.void,
      `diffuser-tunnel-${index + 1}`,
      [x, 0.18, 3.52],
    );
    tunnel.rotation.x = -0.12;
  });
  for (const side of [-1, 1]) {
    const sideName = side < 0 ? 'left' : 'right';
    beamBetween(rearAero, [side * 1.16, 0.62, 3.18], [side * 1.2, 1.47, 3.47], 0.045, materials.carbon, `rear-wing-pylon-${sideName}`);
    addMesh(rearAero, new RoundedBoxGeometry(0.09, 0.74, 0.46, 2, 0.025), materials.redClearcoat, `rear-wing-endplate-${sideName}`, [side * 1.94, 1.51, 3.56]);
    curveTube(rearAero, [
      [side * 0.56, 0.43, 3.63],
      [side * 0.96, 0.45, 3.72],
      [side * 1.36, 0.45, 3.65],
    ], 0.025, materials.redGlow, `tail-light-${sideName}`);
  }
  addMesh(rearAero, new RoundedBoxGeometry(3.88, 0.13, 0.62, 4, 0.05), materials.carbon, 'rear-wing', [0, 1.56, 3.55]).rotation.x = -0.08;
  addMesh(rearAero, new RoundedBoxGeometry(3.48, 0.07, 0.38, 3, 0.03), materials.redDark, 'rear-wing-flap', [0, 1.72, 3.69]).rotation.x = -0.15;
  addSideDecal(rearAero, 'TOYOTA', 0.5, 0.22, 1.995, 1.6, 3.55, 1, { name: 'wing-toyota-right' });

  return { chassis, frontAero, cockpit, bodyShell, gear, rearAero };
}

export function measureToyota8(car) {
  let triangles = 0;
  let meshCount = 0;
  car.traverse((object) => {
    if (!object.isMesh) return;
    meshCount += 1;
    const index = object.geometry.index;
    const trianglesPerGeometry = index
      ? index.count / 3
      : object.geometry.getAttribute('position').count / 3;
    triangles += trianglesPerGeometry * (object.isInstancedMesh ? object.count : 1);
  });
  const metrics = {
    triangles: Math.round(triangles),
    meshCount,
    drawCallsTarget: 120,
    detachableParts: [...car.userData.sculptRuntime.components.values()].filter((record) => record.detachable).length,
  };
  car.userData.sculptMetrics = metrics;
  return metrics;
}

export function createToyota8Racecar() {
  const root = new THREE.Group();
  root.name = 'toyota8-root';
  const visualRoot = new THREE.Group();
  visualRoot.name = 'toyota8-visual-root';
  root.add(visualRoot);

  const body = new THREE.Group();
  body.name = 'toyota8-body';
  const runningGear = new THREE.Group();
  runningGear.name = 'toyota8-running-gear-root';
  visualRoot.add(body, runningGear);

  const materials = createMaterials();
  const runtime = createSculptRuntime(root);
  const macros = buildMacroBody(body, runningGear, runtime, materials);
  registerPlayableAssemblies(runtime, macros);

  const wheelData = [
    { key: 'fl', x: -1.72, y: 0.58, z: -2.55, radius: 0.56, width: 0.38 },
    { key: 'fr', x: 1.72, y: 0.58, z: -2.55, radius: 0.56, width: 0.38 },
    { key: 'rl', x: -1.72, y: 0.59, z: 2.58, radius: 0.58, width: 0.42 },
    { key: 'rr', x: 1.72, y: 0.59, z: 2.58, radius: 0.58, width: 0.42 },
  ];
  const wheels = wheelData.map((data) => {
    const sideName = data.x < 0 ? 'left' : 'right';
    const axleName = data.z < 0 ? 'front' : 'rear';
    const id = `${axleName}-${sideName}-wheel`;
    const wheel = createWheel(data.radius, data.width, materials, id);
    wheel.position.set(data.x, data.y, data.z);
    wheel.userData.key = data.key;
    wheel.userData.baseY = data.y;
    wheel.userData.radius = data.radius;
    runtime.nodes['running-gear'].add(wheel);
    wheel.name = id;
    const socket = new THREE.Object3D();
    socket.name = `${id}-socket`;
    socket.position.copy(wheel.position);
    runtime.nodes['running-gear'].add(socket);
    registerSculptComponent(runtime, {
      id,
      node: wheel,
      parent: runtime.nodes['running-gear'],
      socket,
      explosionDirection: [Math.sign(data.x), 0.08, 0],
      explosionDistance: 1.82,
      detachable: true,
      safetyCritical: true,
      collider: { type: 'cylinder', radius: data.radius, length: data.width },
      destructionGroup: `${axleName}-${sideName}-corner`,
    });
    runtime.meshes[id] = wheel;

    const brakeId = `${axleName}-${sideName}-brake`;
    const brakeSocket = new THREE.Object3D();
    brakeSocket.name = `${brakeId}-socket`;
    wheel.add(brakeSocket);
    registerSculptComponent(runtime, {
      id: brakeId,
      node: wheel.userData.brakeAssembly,
      parent: wheel,
      socket: brakeSocket,
      explosionDirection: [Math.sign(data.x), 0.12, 0.08],
      explosionDistance: 0.7,
      detachable: true,
      safetyCritical: true,
      collider: { type: 'cylinder', radius: data.radius * 0.46, length: data.width * 1.1 },
      destructionGroup: `${axleName}-${sideName}-corner`,
    });
    runtime.meshes[brakeId] = wheel.userData.brakeAssembly;

    const suspensionId = `${axleName}-${sideName}-suspension`;
    const suspension = createSuspensionModule(runtime.nodes['running-gear'], data, materials, suspensionId);
    const suspensionSocket = new THREE.Object3D();
    suspensionSocket.name = `${suspensionId}-socket`;
    runtime.nodes['running-gear'].add(suspensionSocket);
    registerSculptComponent(runtime, {
      id: suspensionId,
      node: suspension,
      parent: runtime.nodes['running-gear'],
      socket: suspensionSocket,
      explosionDirection: [Math.sign(data.x) * 0.7, 0.35, data.z < 0 ? -0.25 : 0.25],
      explosionDistance: 1.05,
      detachable: true,
      safetyCritical: true,
      collider: { type: 'box', scale: [1.1, 0.72, 0.82] },
      destructionGroup: `${axleName}-${sideName}-corner`,
    });
    runtime.meshes[suspensionId] = suspension;
    return wheel;
  });

  root.traverse((object) => {
    if (!object.isMesh) return;
    object.castShadow = true;
    object.receiveShadow = true;
  });

  root.userData.visualRoot = visualRoot;
  root.userData.body = body;
  root.userData.wheels = wheels;
  root.userData.frontWheels = wheels.filter((wheel) => wheel.position.z < 0);
  root.userData.rearWheels = wheels.filter((wheel) => wheel.position.z > 0);
  root.userData.materials = materials;
  root.userData.frontLights = [
    body.getObjectByName('headlight-signature-left'),
    body.getObjectByName('headlight-signature-right'),
  ];
  measureToyota8(root);
  return root;
}
