import * as THREE from 'three';

export const DESERT_PALETTE = Object.freeze({
  duneSun: 0xd96635,
  duneWarm: 0xb9482f,
  duneShadow: 0x443b49,
  sand: 0xc29a68,
  sandPale: 0xd4b783,
  skyTop: 0x79b4d2,
  skyHorizon: 0xd2c6ad,
  road: 0x2e302e,
  shoulder: 0x8d7458,
  marking: 0xe4ded1,
  metal: 0x4a4b47,
  amber: 0xb8753d,
  vegetation: 0x403b32,
});

function mulberry32(seed) {
  return function random() {
    let t = seed += 0x6D2B79F5;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

export function createDuneGeometry(seed, options = {}) {
  const {
    side = 1,
    length = 80,
    innerX = 10,
    outerX = 44,
    height = 12,
    rows = 9,
    columns = 19,
  } = options;
  const random = mulberry32(seed);
  const phase = random() * Math.PI * 2;
  const secondaryPhase = random() * Math.PI * 2;
  const vertices = [];
  const indices = [];
  const groups = [];

  for (let row = 0; row < rows; row += 1) {
    const across = row / (rows - 1);
    const x = side * (innerX + across * (outerX - innerX));
    const ridge = Math.pow(Math.sin(across * Math.PI), 1.18);
    const slipFace = across > 0.58 ? 1 - (across - 0.58) * 0.34 : 1;
    for (let column = 0; column < columns; column += 1) {
      const along = column / (columns - 1);
      const z = (along - 0.5) * length;
      const edgeFade = Math.sin(along * Math.PI);
      const longWave = 0.76
        + Math.sin(along * Math.PI * 2.2 + phase) * 0.17
        + Math.sin(along * Math.PI * 5.1 + secondaryPhase) * 0.07;
      const granular = (random() - 0.5) * height * 0.018 * ridge;
      const y = -0.18 + ridge * slipFace * height * longWave * edgeFade + granular * edgeFade;
      vertices.push(x, y, z);
    }
  }

  for (let row = 0; row < rows - 1; row += 1) {
    for (let column = 0; column < columns - 1; column += 1) {
      const a = row * columns + column;
      const b = a + 1;
      const d = (row + 1) * columns + column;
      const c = d + 1;
      const start = indices.length;
      indices.push(a, b, d, b, c, d);
      const innerFace = row < Math.floor(rows * 0.58);
      const materialIndex = innerFace
        ? (side < 0 ? 1 : 0)
        : (side < 0 ? 0 : 1);
      groups.push({ start, count: 6, materialIndex });
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setIndex(indices);
  for (const group of groups) geometry.addGroup(group.start, group.count, group.materialIndex);
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

function createShrub(material, scale, side, z) {
  const shrub = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.06, 0.72, 5), material);
  trunk.position.y = 0.34;
  trunk.rotation.z = side * 0.12;
  shrub.add(trunk);

  for (let i = 0; i < 4; i += 1) {
    const branch = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.025, 0.48, 5), material);
    branch.position.set((i - 1.5) * 0.11, 0.58 + (i % 2) * 0.08, 0);
    branch.rotation.z = (i - 1.5) * 0.34;
    shrub.add(branch);
  }
  shrub.position.set(side * (12 + (Math.abs(z) % 7)), -0.04, z);
  shrub.scale.setScalar(scale);
  return shrub;
}

export function createDesertLayers(materials, options = {}) {
  const { segmentLength = 80, segmentCount = 10 } = options;
  const root = new THREE.Group();
  root.name = 'DesertTerrain';
  const left = new THREE.Group();
  left.name = 'DuneFieldLeft';
  const right = new THREE.Group();
  right.name = 'DuneFieldRight';
  const vegetation = new THREE.Group();
  vegetation.name = 'DesertVegetation';
  const plains = new THREE.Group();
  plains.name = 'DesertSandPlains';

  for (let index = 0; index < segmentCount; index += 1) {
    const z = -index * segmentLength;
    for (const side of [-1, 1]) {
      const field = side < 0 ? left : right;
      const dune = new THREE.Mesh(
        createDuneGeometry(700 + index * 37 + (side > 0 ? 13 : 0), {
          side,
          length: segmentLength,
          innerX: 10.4,
          outerX: 48,
          height: 9.5 + (index % 3) * 2.2,
        }),
        [materials.duneSun, materials.duneShadow],
      );
      dune.name = `${side < 0 ? 'Left' : 'Right'}Dune${index}`;
      dune.position.z = z;
      dune.receiveShadow = true;
      dune.castShadow = true;
      field.add(dune);

      const plain = new THREE.Mesh(new THREE.PlaneGeometry(8, segmentLength), materials.sand);
      plain.rotation.x = -Math.PI / 2;
      plain.position.set(side * 10.2, -0.04, z);
      plain.receiveShadow = true;
      plains.add(plain);

      if (index % 2 === 0) {
        vegetation.add(createShrub(materials.vegetation, 0.8 + (index % 3) * 0.22, side, z + 9));
        vegetation.add(createShrub(materials.vegetation, 0.45 + (index % 2) * 0.18, side, z - 18));
      }
    }
  }

  root.add(plains, left, right, vegetation);
  root.userData.segmentLength = segmentLength;
  root.userData.segmentCount = segmentCount;
  return root;
}
