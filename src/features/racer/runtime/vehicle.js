import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createToyota8Racecar } from './toyota8.js';

const TAU = Math.PI * 2;

function loftGeometry(stations, radialSegments = 20) {
  const vertices = [];
  const indices = [];

  for (const s of stations) {
    for (let i = 0; i < radialSegments; i += 1) {
      const angle = (i / radialSegments) * TAU;
      const c = Math.cos(angle);
      const sn = Math.sin(angle);
      const sideBias = 1 - 0.08 * Math.max(0, -sn);
      vertices.push(
        s.x + c * s.w * sideBias,
        s.y + sn * s.h,
        s.z,
      );
    }
  }

  for (let ring = 0; ring < stations.length - 1; ring += 1) {
    for (let i = 0; i < radialSegments; i += 1) {
      const next = (i + 1) % radialSegments;
      const a = ring * radialSegments + i;
      const b = ring * radialSegments + next;
      const c = (ring + 1) * radialSegments + next;
      const d = (ring + 1) * radialSegments + i;
      indices.push(a, b, d, b, c, d);
    }
  }

  const firstCenter = vertices.length / 3;
  vertices.push(stations[0].x, stations[0].y, stations[0].z);
  const lastCenter = vertices.length / 3;
  const last = stations[stations.length - 1];
  vertices.push(last.x, last.y, last.z);

  for (let i = 0; i < radialSegments; i += 1) {
    const next = (i + 1) % radialSegments;
    indices.push(firstCenter, next, i);
    const offset = (stations.length - 1) * radialSegments;
    indices.push(lastCenter, offset + i, offset + next);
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

  const n = points.length;
  for (const [a, b, c] of triangles) {
    indices.push(c, b, a);
    indices.push(n + a, n + b, n + c);
  }
  for (let i = 0; i < n; i += 1) {
    const next = (i + 1) % n;
    indices.push(i, next, n + i, next, n + next, n + i);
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
  const n = points.length;
  for (const [a, b, c] of triangles) {
    indices.push(c, b, a);
    indices.push(n + a, n + b, n + c);
  }
  for (let i = 0; i < n; i += 1) {
    const next = (i + 1) % n;
    indices.push(i, n + i, next, next, n + i, n + next);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function makeBeam(start, end, radius, material, radialSegments = 8) {
  const a = new THREE.Vector3(...start);
  const b = new THREE.Vector3(...end);
  const direction = new THREE.Vector3().subVectors(b, a);
  const length = direction.length();
  const geometry = new THREE.CylinderGeometry(radius, radius * 1.08, length, radialSegments, 1, false);
  const beam = new THREE.Mesh(geometry, material);
  beam.position.copy(a).add(b).multiplyScalar(0.5);
  beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
  return beam;
}

function makeCanvasTexture(kind = 'logo') {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = kind === 'logo' ? 300 : 128;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  if (kind === 'logo') {
    ctx.strokeStyle = '#171b17';
    ctx.fillStyle = '#171b17';
    ctx.lineWidth = 18;
    ctx.beginPath();
    ctx.roundRect(152, 20, 208, 174, 34);
    ctx.stroke();
    ctx.font = '900 142px Arial Black, Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('H', 256, 113);
    ctx.font = '900 58px Arial Black, Arial';
    ctx.fillText('HONDA', 256, 254);
  } else if (kind === 'hmark') {
    ctx.strokeStyle = '#1a1d18';
    ctx.fillStyle = '#1a1d18';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.roundRect(154, 8, 204, 112, 28);
    ctx.stroke();
    ctx.font = '900 94px Arial Black, Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('H', 256, 65);
  } else {
    ctx.fillStyle = '#d8e2d8';
    ctx.font = '800 58px Arial Black, Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('HONDA', 256, 64);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function makeEnduranceTexture(kind = 'number') {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = ['banner', 'sponsor', 'fin'].includes(kind) ? 180 : 512;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  if (kind === 'number') {
    ctx.fillStyle = '#f8f4e8';
    ctx.beginPath();
    ctx.arc(256, 256, 218, 0, TAU);
    ctx.fill();
    ctx.lineWidth = 15;
    ctx.strokeStyle = '#b4972b';
    ctx.stroke();
    ctx.fillStyle = '#cb1714';
    ctx.font = '900 236px Arial Black, Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('50', 256, 280);
  } else if (kind === 'sideNumber') {
    ctx.fillStyle = '#f8f6ef';
    ctx.fillRect(42, 48, 428, 416);
    ctx.fillStyle = '#c91413';
    ctx.fillRect(42, 48, 428, 54);
    ctx.fillStyle = '#c91413';
    ctx.font = '900 240px Arial Black, Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('50', 256, 286);
    ctx.fillStyle = '#151515';
    ctx.font = '800 38px Arial Black, Arial';
    ctx.fillText('HYPERCAR', 256, 430);
  } else if (kind === 'banner') {
    ctx.fillStyle = '#f0ca22';
    ctx.beginPath();
    ctx.roundRect(10, 16, 492, 144, 18);
    ctx.fill();
    ctx.fillStyle = '#16110b';
    ctx.font = '900 82px Arial Black, Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('FERRARI', 256, 90);
  } else if (kind === 'sponsor') {
    ctx.fillStyle = '#17447d';
    ctx.fillRect(8, 12, 496, 156);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 68px Arial Black, Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('ADLER', 256, 74);
    ctx.font = '800 29px Arial Black, Arial';
    ctx.fillText('PELZER GROUP', 256, 126);
  } else if (kind === 'shield') {
    ctx.fillStyle = '#f4ca22';
    ctx.beginPath();
    ctx.moveTo(108, 64);
    ctx.lineTo(404, 64);
    ctx.lineTo(374, 356);
    ctx.quadraticCurveTo(256, 476, 138, 356);
    ctx.closePath();
    ctx.fill();
    ctx.lineWidth = 18;
    ctx.strokeStyle = '#121212';
    ctx.stroke();
    ctx.fillStyle = '#111111';
    ctx.font = '900 150px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('SF', 256, 245);
  } else if (kind === 'fin') {
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 44px Arial Black, Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('ADLER  •  499P', 256, 90);
  } else {
    ctx.fillStyle = '#fff8d7';
    ctx.font = '900 92px Arial Black, Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('ENDURANCE', 256, 256);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function makeCarbonTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 96;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#101312';
  ctx.fillRect(0, 0, 96, 96);
  ctx.lineWidth = 8;
  for (let i = -96; i < 192; i += 18) {
    ctx.strokeStyle = 'rgba(76,84,80,.24)';
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i - 96, 96);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(0,0,0,.42)';
    ctx.beginPath();
    ctx.moveTo(i + 8, 0);
    ctx.lineTo(i - 88, 96);
    ctx.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(4, 4);
  return texture;
}

function makeHexTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#040606';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = '#2f3835';
  ctx.lineWidth = 4;
  const r = 15;
  for (let row = -1; row < 6; row += 1) {
    for (let col = -1; col < 6; col += 1) {
      const cx = col * 3 * r + (row % 2 ? 1.5 * r : 0);
      const cy = row * 26;
      ctx.beginPath();
      for (let i = 0; i < 6; i += 1) {
        const a = i * Math.PI / 3;
        const x = cx + Math.cos(a) * r;
        const y = cy + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.stroke();
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2.2, 2.2);
  return texture;
}

function makeWheel(radius, width, materials, isRear) {
  const root = new THREE.Group();
  const spin = new THREE.Group();
  root.add(spin);

  const tire = new THREE.Mesh(
    new THREE.TorusGeometry(radius * 0.78, radius * 0.22, 14, 40),
    materials.tire,
  );
  tire.geometry.rotateY(Math.PI / 2);
  spin.add(tire);

  const treadGeometry = new THREE.BoxGeometry(width * 0.98, radius * 0.024, radius * 0.14);
  const tread = new THREE.InstancedMesh(treadGeometry, materials.tread, 30);
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion();
  const position = new THREE.Vector3();
  const scale = new THREE.Vector3(1, 1, 1);
  for (let i = 0; i < 30; i += 1) {
    const a = i / 30 * TAU;
    position.set(0, Math.cos(a) * radius * 0.98, Math.sin(a) * radius * 0.98);
    quaternion.setFromAxisAngle(new THREE.Vector3(1, 0, 0), a);
    matrix.compose(position, quaternion, scale);
    tread.setMatrixAt(i, matrix);
  }
  tread.castShadow = true;
  spin.add(tread);

  const rim = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.57, radius * 0.57, width * 1.03, 28),
    materials.rim,
  );
  rim.geometry.rotateZ(Math.PI / 2);
  spin.add(rim);

  const brake = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.43, radius * 0.43, width * 1.06, 32),
    materials.brake,
  );
  brake.geometry.rotateZ(Math.PI / 2);
  spin.add(brake);

  for (let i = 0; i < 7; i += 1) {
    const spoke = new THREE.Mesh(
      new THREE.BoxGeometry(width * 1.12, radius * 0.10, radius * 0.72),
      materials.rimDark,
    );
    spoke.rotation.x = (i / 7) * TAU;
    spin.add(spoke);
  }

  const hub = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.14, radius * 0.14, width * 1.18, 20), materials.acid);
  hub.geometry.rotateZ(Math.PI / 2);
  spin.add(hub);

  for (const side of [-1, 1]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.59, 0.018, 8, 40), materials.glow);
    ring.geometry.rotateY(Math.PI / 2);
    ring.position.x = side * width * 0.53;
    ring.scale.setScalar(isRear ? 1.02 : 0.96);
    spin.add(ring);
  }

  root.userData.spinGroup = spin;
  return root;
}

function makeTopDecal(texture, width, height, x, y, z, rotationZ = 0) {
  const material = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -5,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
  mesh.position.set(x, y, z);
  mesh.rotation.x = -Math.PI / 2;
  mesh.rotation.z = rotationZ;
  return mesh;
}

function makeSideDecal(texture, width, height, x, y, z, side) {
  const material = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -5,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
  mesh.position.set(x, y, z);
  mesh.rotation.y = side * Math.PI / 2;
  return mesh;
}

function addTailFin(body, side, materials, logoTexture) {
  const shape = new THREE.Shape();
  shape.moveTo(1.72, 0.43);
  shape.bezierCurveTo(2.02, 0.62, 2.14, 1.02, 2.43, 1.33);
  shape.lineTo(3.30, 1.72);
  shape.lineTo(3.93, 1.58);
  shape.lineTo(3.72, 0.44);
  shape.lineTo(3.18, 0.27);
  shape.lineTo(2.18, 0.29);
  shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: 0.14,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.04,
    bevelSegments: 3,
    curveSegments: 10,
  });
  geometry.rotateY(-Math.PI / 2);
  const fin = new THREE.Mesh(geometry, materials.acid);
  fin.position.x = side * 1.55;
  fin.scale.x = side;
  body.add(fin);

  const insetShape = new THREE.Shape();
  insetShape.moveTo(2.20, 0.47);
  insetShape.lineTo(2.52, 1.18);
  insetShape.lineTo(3.30, 1.50);
  insetShape.lineTo(3.58, 0.52);
  insetShape.lineTo(3.05, 0.36);
  insetShape.closePath();
  const insetGeometry = new THREE.ExtrudeGeometry(insetShape, {
    depth: 0.155,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.018,
    bevelSegments: 2,
  });
  insetGeometry.rotateY(-Math.PI / 2);
  const inset = new THREE.Mesh(insetGeometry, materials.carbon);
  inset.position.x = side * 1.558;
  inset.scale.set(side, 0.76, 0.88);
  inset.position.y = 0.10;
  body.add(inset);

  const decal = makeSideDecal(logoTexture, 1.16, 0.78, side * 1.715, 0.92, 3.02, side);
  decal.rotation.z = side > 0 ? -0.09 : 0.09;
  body.add(decal);

  const shieldPoints = side > 0
    ? [[0.92, 0.38], [1.13, 0.30], [1.58, 0.43], [1.68, 1.43], [1.48, 1.63], [1.18, 1.22]]
    : [[-0.92, 0.38], [-1.13, 0.30], [-1.58, 0.43], [-1.68, 1.43], [-1.48, 1.63], [-1.18, 1.22]];
  const shield = new THREE.Mesh(depthPrismGeometry(shieldPoints, 2.70, 3.58), materials.acid);
  body.add(shield);

  const rearMarkMaterial = new THREE.MeshBasicMaterial({
    map: logoTexture,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -5,
  });
  const rearMark = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.52), rearMarkMaterial);
  rearMark.scale.set(0.76, 0.76, 0.76);
  rearMark.position.set(side * 1.18, 0.98, 3.586);
  body.add(rearMark);
}

function addAeroBlade(body, side, materials) {
  const points = side > 0
    ? [[0.38, -3.58], [0.82, -3.88], [1.66, -3.91], [1.40, -3.36], [1.65, -2.77], [1.20, -2.68], [0.78, -3.12]]
    : [[-0.38, -3.58], [-0.82, -3.88], [-1.66, -3.91], [-1.40, -3.36], [-1.65, -2.77], [-1.20, -2.68], [-0.78, -3.12]];
  const wing = new THREE.Mesh(prismGeometry(points, 0.20, 0.34), materials.carbon);
  body.add(wing);

  const bladePoints = side > 0
    ? [[0.62, -3.92], [1.77, -4.0], [1.42, -3.70], [0.55, -3.57]]
    : [[-0.62, -3.92], [-1.77, -4.0], [-1.42, -3.70], [-0.55, -3.57]];
  const blade = new THREE.Mesh(prismGeometry(bladePoints, 0.29, 0.35), materials.gunmetal);
  body.add(blade);

  const openingPoints = side > 0
    ? [[0.94, -3.57], [1.34, -3.70], [1.20, -3.34], [1.47, -2.92], [1.16, -2.88], [0.87, -3.19]]
    : [[-0.94, -3.57], [-1.34, -3.70], [-1.20, -3.34], [-1.47, -2.92], [-1.16, -2.88], [-0.87, -3.19]];
  const opening = new THREE.Mesh(prismGeometry(openingPoints, 0.345, 0.358), materials.void);
  body.add(opening);
}

function addIntake(body, side, materials) {
  const shape = new THREE.Shape();
  shape.moveTo(-0.42, -0.16);
  shape.quadraticCurveTo(0, -0.30, 0.42, -0.16);
  shape.lineTo(0.34, 0.16);
  shape.quadraticCurveTo(0, 0.28, -0.34, 0.16);
  shape.closePath();
  const geometry = new THREE.ShapeGeometry(shape, 12);
  const intake = new THREE.Mesh(geometry, materials.grille);
  intake.position.set(side * 1.12, 0.86, -1.15);
  intake.rotation.x = -Math.PI / 2;
  intake.rotation.z = side * 0.12;
  intake.scale.set(0.72, 0.62, 1);
  body.add(intake);
}

function addSuspension(visualRoot, body, wheelRoots, materials) {
  const wheelData = [
    { key: 'fl', x: -1.20, z: -2.72, y: 0.45 },
    { key: 'fr', x: 1.20, z: -2.72, y: 0.45 },
    { key: 'rl', x: -1.07, z: 2.88, y: 0.50 },
    { key: 'rr', x: 1.07, z: 2.88, y: 0.50 },
  ];

  for (const data of wheelData) {
    const side = Math.sign(data.x);
    const front = data.z < 0;
    const radius = front ? 0.45 : 0.51;
    const width = front ? 0.44 : 0.53;
    const root = makeWheel(radius, width, materials, !front);
    root.position.set(data.x, data.y, data.z);
    root.userData.key = data.key;
    root.userData.baseY = data.y;
    root.userData.radius = radius;
    wheelRoots.push(root);
    visualRoot.add(root);

    const outX = data.x - side * width * 0.16;
    const innerX = side * (front ? 0.50 : 0.42);
    const fore = front ? 0.34 : 0.40;
    const arms = [
      [[innerX, 0.40, data.z - fore], [outX, data.y - 0.10, data.z]],
      [[innerX, 0.40, data.z + fore], [outX, data.y - 0.10, data.z]],
      [[innerX, 0.82, data.z], [outX, data.y + 0.15, data.z]],
      [[side * 0.62, 0.66, data.z + (front ? 0.48 : -0.50)], [outX, data.y + 0.12, data.z]],
    ];
    for (const [a, b] of arms) body.add(makeBeam(a, b, front ? 0.042 : 0.052, materials.suspension));

    const cyanLink = makeBeam(
      [side * (front ? 0.66 : 0.55), 0.58, data.z],
      [outX, data.y + 0.04, data.z],
      0.018,
      materials.glow,
      6,
    );
    body.add(cyanLink);
  }
}

function createHyperRacecar(renderer) {
  const carbonTexture = makeCarbonTexture();
  const hexTexture = makeHexTexture();
  const logoTexture = makeCanvasTexture('logo');
  const hTexture = makeCanvasTexture('hmark');
  const wordTexture = makeCanvasTexture('word');
  for (const texture of [carbonTexture, hexTexture, logoTexture, hTexture, wordTexture]) {
    texture.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 8);
  }

  const materials = {
    acid: new THREE.MeshPhysicalMaterial({
      color: 0x91bd1f,
      metalness: 0.28,
      roughness: 0.19,
      clearcoat: 1,
      clearcoatRoughness: 0.07,
    }),
    acidDark: new THREE.MeshPhysicalMaterial({
      color: 0x617f12,
      metalness: 0.36,
      roughness: 0.24,
      clearcoat: 0.8,
    }),
    carbon: new THREE.MeshPhysicalMaterial({
      color: 0x111413,
      map: carbonTexture,
      metalness: 0.62,
      roughness: 0.30,
      clearcoat: 0.46,
    }),
    void: new THREE.MeshStandardMaterial({ color: 0x030505, roughness: 0.86 }),
    gunmetal: new THREE.MeshPhysicalMaterial({
      color: 0x1f2523,
      metalness: 0.64,
      roughness: 0.29,
      clearcoat: 0.52,
    }),
    silver: new THREE.MeshPhysicalMaterial({
      color: 0x3f4744,
      metalness: 0.78,
      roughness: 0.27,
      clearcoat: 0.6,
    }),
    glass: new THREE.MeshPhysicalMaterial({
      color: 0x236773,
      metalness: 0.10,
      roughness: 0.11,
      transmission: 0.28,
      thickness: 0.32,
      ior: 1.42,
      transparent: true,
      opacity: 0.70,
      clearcoat: 1,
      clearcoatRoughness: 0.03,
      side: THREE.DoubleSide,
    }),
    glassFrame: new THREE.MeshPhysicalMaterial({ color: 0x111716, metalness: 0.82, roughness: 0.16 }),
    tire: new THREE.MeshStandardMaterial({ color: 0x090a09, roughness: 0.92, metalness: 0.02 }),
    tread: new THREE.MeshStandardMaterial({ color: 0x050605, roughness: 0.98 }),
    rim: new THREE.MeshStandardMaterial({ color: 0x252a28, metalness: 0.95, roughness: 0.18 }),
    rimDark: new THREE.MeshStandardMaterial({ color: 0x080a09, metalness: 0.86, roughness: 0.26 }),
    brake: new THREE.MeshStandardMaterial({ color: 0x68706b, metalness: 0.92, roughness: 0.28 }),
    suspension: new THREE.MeshStandardMaterial({ color: 0x111514, metalness: 0.86, roughness: 0.25 }),
    glow: new THREE.MeshBasicMaterial({ color: 0x68edf0, toneMapped: false }),
    redGlow: new THREE.MeshBasicMaterial({ color: 0xff3525, toneMapped: false }),
    grille: new THREE.MeshStandardMaterial({ color: 0x080b0a, map: hexTexture, roughness: 0.72, metalness: 0.36 }),
  };

  const root = new THREE.Group();
  root.name = 'HondaY2KHyperRacer';
  const visualRoot = new THREE.Group();
  const body = new THREE.Group();
  visualRoot.add(body);
  root.add(visualRoot);

  const bellyStations = [
    { z: -3.94, x: 0, y: 0.29, w: 0.08, h: 0.04 },
    { z: -3.54, x: 0, y: 0.35, w: 0.18, h: 0.12 },
    { z: -2.68, x: 0, y: 0.42, w: 0.44, h: 0.20 },
    { z: -1.62, x: 0, y: 0.49, w: 0.61, h: 0.28 },
    { z: -0.35, x: 0, y: 0.56, w: 0.69, h: 0.36 },
    { z: 0.78, x: 0, y: 0.53, w: 0.59, h: 0.34 },
    { z: 1.82, x: 0, y: 0.43, w: 0.25, h: 0.25 },
    { z: 2.86, x: 0, y: 0.34, w: 0.14, h: 0.16 },
    { z: 3.64, x: 0, y: 0.29, w: 0.13, h: 0.06 },
  ];
  body.add(new THREE.Mesh(loftGeometry(bellyStations, 24), materials.carbon));

  const spineStations = [
    { z: -3.62, x: 0, y: 0.48, w: 0.12, h: 0.06 },
    { z: -3.12, x: 0, y: 0.54, w: 0.16, h: 0.13 },
    { z: -2.24, x: 0, y: 0.62, w: 0.44, h: 0.20 },
    { z: -1.26, x: 0, y: 0.75, w: 0.61, h: 0.30 },
    { z: -0.28, x: 0, y: 0.79, w: 0.65, h: 0.34 },
    { z: 0.72, x: 0, y: 0.72, w: 0.56, h: 0.29 },
    { z: 1.56, x: 0, y: 0.58, w: 0.27, h: 0.20 },
    { z: 2.48, x: 0, y: 0.46, w: 0.12, h: 0.12 },
    { z: 3.30, x: 0, y: 0.38, w: 0.10, h: 0.04 },
  ];
  body.add(new THREE.Mesh(loftGeometry(spineStations, 24), materials.gunmetal));

  for (const side of [-1, 1]) {
    const sideStations = [
      { z: -3.76, x: side * 0.72, y: 0.43, w: 0.06, h: 0.035 },
      { z: -3.37, x: side * 1.06, y: 0.50, w: 0.23, h: 0.12 },
      { z: -2.74, x: side * 1.24, y: 0.61, w: 0.32, h: 0.19 },
      { z: -1.86, x: side * 1.29, y: 0.76, w: 0.34, h: 0.27 },
      { z: -0.78, x: side * 1.31, y: 0.84, w: 0.35, h: 0.33 },
      { z: 0.46, x: side * 1.34, y: 0.82, w: 0.34, h: 0.30 },
      { z: 1.58, x: side * 1.39, y: 0.71, w: 0.31, h: 0.24 },
      { z: 2.50, x: side * 1.46, y: 0.64, w: 0.24, h: 0.18 },
      { z: 3.34, x: side * 1.52, y: 0.55, w: 0.12, h: 0.10 },
      { z: 3.76, x: side * 1.55, y: 0.48, w: 0.035, h: 0.025 },
    ];
    body.add(new THREE.Mesh(loftGeometry(sideStations, 22), materials.acid));

    const undercutStations = sideStations.map((s, index) => ({
      ...s,
      x: s.x * 0.91,
      y: s.y - 0.24,
      w: s.w * 0.72,
      h: Math.max(0.025, s.h * 0.54),
      z: s.z + (index < 2 ? 0.06 : 0),
    }));
    body.add(new THREE.Mesh(loftGeometry(undercutStations, 18), materials.carbon));

    addTailFin(body, side, materials, logoTexture);
    addAeroBlade(body, side, materials);
    addIntake(body, side, materials);

    const topLogo = makeTopDecal(hTexture, 0.72, 0.46, side * 1.33, 1.145, -1.30, side * 0.10);
    body.add(topLogo);

    const shoulder = new THREE.Mesh(
      new RoundedBoxGeometry(0.58, 0.18, 0.82, 4, 0.12),
      materials.acidDark,
    );
    shoulder.position.set(side * 1.18, 0.78, -2.57);
    shoulder.rotation.y = side * 0.12;
    body.add(shoulder);
  }

  const canopy = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24, 0, TAU, 0, Math.PI / 2), materials.glass);
  canopy.scale.set(0.59, 0.68, 1.26);
  canopy.position.set(0, 0.90, -0.22);
  body.add(canopy);

  const canopyFrame = new THREE.Mesh(new THREE.TorusGeometry(0.96, 0.06, 8, 48, Math.PI), materials.glassFrame);
  canopyFrame.scale.set(0.72, 1, 1.35);
  canopyFrame.rotation.x = Math.PI / 2;
  canopyFrame.rotation.z = Math.PI / 2;
  canopyFrame.position.set(0, 0.89, -0.20);
  body.add(canopyFrame);

  const cockpitFloor = new THREE.Mesh(new RoundedBoxGeometry(1.04, 0.20, 1.80, 4, 0.18), materials.void);
  cockpitFloor.position.set(0, 0.76, -0.10);
  body.add(cockpitFloor);

  const seat = new THREE.Mesh(new RoundedBoxGeometry(0.52, 0.66, 0.72, 5, 0.16), materials.carbon);
  seat.position.set(0, 0.95, 0.18);
  seat.rotation.x = -0.14;
  body.add(seat);

  const headrest = new THREE.Mesh(new THREE.SphereGeometry(0.24, 24, 16), materials.void);
  headrest.scale.set(0.92, 1.18, 0.82);
  headrest.position.set(0, 1.20, 0.30);
  body.add(headrest);

  const collarPointsLeft = [[-0.68, -1.36], [-0.15, -1.64], [-0.05, -1.02], [-0.52, -0.72]];
  const collarPointsRight = collarPointsLeft.map(([x, z]) => [-x, z]);
  body.add(new THREE.Mesh(prismGeometry(collarPointsLeft, 0.88, 1.04), materials.silver));
  body.add(new THREE.Mesh(prismGeometry(collarPointsRight, 0.88, 1.04), materials.silver));

  const centerNose = new THREE.Mesh(
    loftGeometry([
      { z: -3.95, x: 0, y: 0.39, w: 0.05, h: 0.025 },
      { z: -3.30, x: 0, y: 0.47, w: 0.28, h: 0.11 },
      { z: -2.56, x: 0, y: 0.59, w: 0.42, h: 0.18 },
      { z: -1.78, x: 0, y: 0.71, w: 0.36, h: 0.18 },
    ], 18),
    materials.gunmetal,
  );
  body.add(centerNose);

  const frontGrille = new THREE.Mesh(new THREE.CircleGeometry(0.34, 6), materials.grille);
  frontGrille.scale.set(0.90, 1.24, 1);
  frontGrille.position.set(0, 0.53, -3.40);
  body.add(frontGrille);

  const rearGrille = new THREE.Mesh(new THREE.CircleGeometry(0.39, 6), materials.grille);
  rearGrille.scale.set(1.18, 0.82, 1);
  rearGrille.position.set(0, 0.56, 2.86);
  rearGrille.rotation.y = Math.PI;
  body.add(rearGrille);

  const rearWord = new THREE.Mesh(
    new THREE.PlaneGeometry(0.67, 0.17),
    new THREE.MeshBasicMaterial({ map: wordTexture, transparent: true, depthWrite: false }),
  );
  rearWord.position.set(0, 0.58, 2.872);
  body.add(rearWord);

  const rearSpine = makeBeam([0, 0.27, 2.14], [0, 0.82, 3.37], 0.036, materials.glow, 6);
  body.add(rearSpine);
  const noseSpine = makeBeam([0, 0.44, -3.64], [0, 0.84, -1.56], 0.022, materials.glow, 6);
  body.add(noseSpine);

  const frontLights = [];
  for (const side of [-1, 1]) {
    const light = makeBeam([side * 0.18, 0.56, -3.48], [side * 0.51, 0.69, -2.74], 0.025, materials.glow, 6);
    body.add(light);
    frontLights.push(light);
    const rearLight = makeBeam([side * 0.26, 0.45, 2.56], [side * 0.54, 0.40, 3.06], 0.028, materials.redGlow, 6);
    body.add(rearLight);
  }

  const rearDiffuserPoints = [[-1.16, 3.23], [-0.62, 2.73], [0.62, 2.73], [1.16, 3.23], [0.76, 3.76], [-0.76, 3.76]];
  body.add(new THREE.Mesh(prismGeometry(rearDiffuserPoints, 0.18, 0.28), materials.carbon));
  for (const side of [-1, 1]) {
    const vanePoints = side > 0
      ? [[0.36, 3.25], [0.92, 3.74], [0.72, 3.80], [0.23, 3.41]]
      : [[-0.36, 3.25], [-0.92, 3.74], [-0.72, 3.80], [-0.23, 3.41]];
    body.add(new THREE.Mesh(prismGeometry(vanePoints, 0.24, 0.38), materials.gunmetal));
  }

  const wheelRoots = [];
  addSuspension(visualRoot, body, wheelRoots, materials);

  body.add(makeSideDecal(hTexture, 0.42, 0.24, 1.681, 0.49, -3.16, 1));
  body.add(makeSideDecal(hTexture, 0.42, 0.24, -1.681, 0.49, -3.16, -1));

  body.traverse((object) => {
    if (object.isMesh) {
      object.castShadow = true;
      object.receiveShadow = true;
    }
  });
  for (const wheel of wheelRoots) {
    wheel.traverse((object) => {
      if (object.isMesh) {
        object.castShadow = true;
        object.receiveShadow = true;
      }
    });
  }

  root.userData.visualRoot = visualRoot;
  root.userData.body = body;
  root.userData.wheels = wheelRoots;
  root.userData.frontWheels = wheelRoots.filter((wheel) => wheel.position.z < 0);
  root.userData.rearWheels = wheelRoots.filter((wheel) => wheel.position.z > 0);
  root.userData.materials = materials;
  root.userData.frontLights = frontLights;
  return root;
}

function createEnduranceRacecar(renderer) {
  const carbonTexture = makeCarbonTexture();
  const hexTexture = makeHexTexture();
  const numberTexture = makeEnduranceTexture('number');
  const sideNumberTexture = makeEnduranceTexture('sideNumber');
  const bannerTexture = makeEnduranceTexture('banner');
  const sponsorTexture = makeEnduranceTexture('sponsor');
  const shieldTexture = makeEnduranceTexture('shield');
  const finTexture = makeEnduranceTexture('fin');
  for (const texture of [
    carbonTexture,
    hexTexture,
    numberTexture,
    sideNumberTexture,
    bannerTexture,
    sponsorTexture,
    shieldTexture,
    finTexture,
  ]) {
    texture.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 8);
  }

  const materials = {
    acid: new THREE.MeshPhysicalMaterial({
      color: 0xe0b91c,
      metalness: 0.22,
      roughness: 0.20,
      clearcoat: 1,
      clearcoatRoughness: 0.06,
    }),
    red: new THREE.MeshPhysicalMaterial({
      color: 0xa40808,
      metalness: 0.06,
      roughness: 0.31,
      clearcoat: 0.64,
      clearcoatRoughness: 0.13,
    }),
    yellow: new THREE.MeshPhysicalMaterial({
      color: 0xd5a70b,
      metalness: 0.05,
      roughness: 0.30,
      clearcoat: 0.62,
      clearcoatRoughness: 0.14,
    }),
    carbon: new THREE.MeshPhysicalMaterial({
      color: 0x090908,
      map: carbonTexture,
      metalness: 0.58,
      roughness: 0.31,
      clearcoat: 0.45,
    }),
    void: new THREE.MeshStandardMaterial({ color: 0x020202, roughness: 0.88 }),
    gunmetal: new THREE.MeshPhysicalMaterial({
      color: 0x1a1b1a,
      metalness: 0.72,
      roughness: 0.24,
      clearcoat: 0.48,
    }),
    silver: new THREE.MeshPhysicalMaterial({ color: 0x4a4e4e, metalness: 0.74, roughness: 0.28 }),
    glass: new THREE.MeshPhysicalMaterial({
      color: 0x050708,
      metalness: 0.0,
      roughness: 0.16,
      transmission: 0.02,
      thickness: 0.20,
      ior: 1.48,
      transparent: true,
      opacity: 0.86,
      clearcoat: 0.72,
      clearcoatRoughness: 0.08,
      side: THREE.DoubleSide,
    }),
    glassFrame: new THREE.MeshPhysicalMaterial({ color: 0x070707, metalness: 0.82, roughness: 0.14 }),
    tire: new THREE.MeshStandardMaterial({ color: 0x070707, roughness: 0.93, metalness: 0.02 }),
    tread: new THREE.MeshStandardMaterial({ color: 0x030303, roughness: 0.98 }),
    rim: new THREE.MeshStandardMaterial({ color: 0x111214, metalness: 0.94, roughness: 0.17 }),
    rimDark: new THREE.MeshStandardMaterial({ color: 0x020202, metalness: 0.84, roughness: 0.26 }),
    brake: new THREE.MeshStandardMaterial({ color: 0x626765, metalness: 0.88, roughness: 0.30 }),
    suspension: new THREE.MeshStandardMaterial({ color: 0x10100f, metalness: 0.84, roughness: 0.25 }),
    glow: new THREE.MeshBasicMaterial({ color: 0xb9f6ff, toneMapped: false }),
    redGlow: new THREE.MeshBasicMaterial({ color: 0xff2517, toneMapped: false }),
    grille: new THREE.MeshStandardMaterial({ color: 0x050505, map: hexTexture, roughness: 0.78, metalness: 0.28 }),
    headlight: new THREE.MeshStandardMaterial({
      color: 0xb5e6f4,
      emissive: 0x5fbad6,
      emissiveIntensity: 1.45,
      roughness: 0.22,
      metalness: 0.18,
      toneMapped: false,
    }),
    white: new THREE.MeshPhysicalMaterial({
      color: 0xf4f1e9,
      metalness: 0.12,
      roughness: 0.24,
      clearcoat: 0.9,
    }),
  };

  const root = new THREE.Group();
  root.name = 'Endurance50Prototype';
  const visualRoot = new THREE.Group();
  const body = new THREE.Group();
  visualRoot.add(body);
  root.add(visualRoot);

  const addPart = (mesh, name) => {
    mesh.name = name;
    body.add(mesh);
    return mesh;
  };

  addPart(new THREE.Mesh(
    prismGeometry([
      [-0.40, -4.30], [0.40, -4.30], [1.58, -4.05], [1.93, -3.55],
      [1.78, -1.55], [1.90, -0.62], [1.82, 2.92], [1.48, 3.95],
      [0.58, 4.26], [-0.58, 4.26], [-1.48, 3.95], [-1.82, 2.92],
      [-1.90, -0.62], [-1.78, -1.55], [-1.93, -3.55], [-1.58, -4.05],
    ], 0.14, 0.22),
    materials.carbon,
  ), 'carbonFloor');

  addPart(new THREE.Mesh(
    loftGeometry([
      { z: -4.24, x: 0, y: 0.29, w: 0.16, h: 0.04 },
      { z: -3.72, x: 0, y: 0.36, w: 0.38, h: 0.11 },
      { z: -2.86, x: 0, y: 0.44, w: 0.61, h: 0.19 },
      { z: -1.86, x: 0, y: 0.54, w: 0.79, h: 0.25 },
      { z: -0.86, x: 0, y: 0.62, w: 0.82, h: 0.30 },
      { z: 0.32, x: 0, y: 0.61, w: 0.76, h: 0.30 },
      { z: 1.34, x: 0, y: 0.54, w: 0.66, h: 0.23 },
      { z: 2.20, x: 0, y: 0.43, w: 0.52, h: 0.15 },
      { z: 3.38, x: 0, y: 0.34, w: 0.39, h: 0.09 },
      { z: 4.12, x: 0, y: 0.28, w: 0.24, h: 0.04 },
    ], 32),
    materials.red,
  ), 'centerNose');

  const stripeSections = [
    { z: -3.76, y: 0.47, w: 0.42, d: 0.92, pitch: -0.12 },
    { z: -2.82, y: 0.64, w: 0.48, d: 1.04, pitch: -0.18 },
    { z: -1.78, y: 0.82, w: 0.43, d: 1.06, pitch: -0.12 },
  ];
  stripeSections.forEach((section, index) => {
    const stripe = new THREE.Mesh(
      new RoundedBoxGeometry(section.w, 0.035, section.d, 3, 0.02),
      materials.yellow,
    );
    stripe.position.set(0, section.y, section.z);
    stripe.rotation.x = section.pitch;
    addPart(stripe, `centerStripe${index + 1}`);
  });

  const splitter = new THREE.Mesh(new RoundedBoxGeometry(4.02, 0.10, 0.72, 4, 0.08), materials.carbon);
  splitter.position.set(0, 0.17, -4.08);
  splitter.rotation.x = -0.025;
  addPart(splitter, 'frontSplitter');

  const rearDiffuser = new THREE.Mesh(new RoundedBoxGeometry(3.20, 0.17, 1.08, 3, 0.07), materials.carbon);
  rearDiffuser.position.set(0, 0.22, 3.70);
  rearDiffuser.rotation.x = 0.11;
  addPart(rearDiffuser, 'rearDiffuser');

  for (const x of [-1.04, -0.52, 0, 0.52, 1.04]) {
    const vane = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.28, 1.02), materials.gunmetal);
    vane.position.set(x, 0.26, 3.72);
    vane.rotation.x = 0.12;
    addPart(vane, `diffuserVane${x}`);
  }

  addPart(new THREE.Mesh(
    loftGeometry([
      { z: -1.46, x: 0, y: 0.68, w: 0.78, h: 0.16 },
      { z: -0.86, x: 0, y: 0.82, w: 0.74, h: 0.26 },
      { z: 0.18, x: 0, y: 0.83, w: 0.70, h: 0.31 },
      { z: 1.06, x: 0, y: 0.69, w: 0.62, h: 0.20 },
      { z: 1.58, x: 0, y: 0.56, w: 0.51, h: 0.11 },
    ], 28),
    materials.red,
  ), 'cockpitBody');

  const canopy = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24, 0, TAU, 0, Math.PI / 2), materials.glass);
  canopy.scale.set(0.66, 0.58, 1.28);
  canopy.position.set(0, 0.84, -0.28);
  addPart(canopy, 'cockpitCanopy');

  const canopySpine = new THREE.Mesh(new RoundedBoxGeometry(0.16, 0.085, 2.48, 4, 0.04), materials.glassFrame);
  canopySpine.position.set(0, 1.20, -0.18);
  canopySpine.rotation.x = -0.035;
  addPart(canopySpine, 'canopySpine');

  for (const side of [-1, 1]) {
    addPart(
      makeBeam([side * 0.54, 0.91, -1.10], [side * 0.42, 1.25, -0.73], 0.025, materials.glassFrame, 7),
      `windshieldPillar${side}`,
    );
  }

  const roof = new THREE.Mesh(new RoundedBoxGeometry(0.58, 0.15, 0.86, 4, 0.07), materials.yellow);
  roof.position.set(0, 1.30, 0.38);
  roof.rotation.x = 0.06;
  addPart(roof, 'yellowRoof');

  const roofIntake = new THREE.Mesh(new RoundedBoxGeometry(0.38, 0.18, 0.42, 3, 0.06), materials.void);
  roofIntake.position.set(0, 1.44, 0.48);
  addPart(roofIntake, 'roofIntake');

  for (const side of [-1, 1]) {
    const sideName = side < 0 ? 'Left' : 'Right';

    const fender = new THREE.Mesh(
      loftGeometry([
        { z: -3.78, x: side * 1.12, y: 0.39, w: 0.22, h: 0.08 },
        { z: -3.30, x: side * 1.32, y: 0.51, w: 0.27, h: 0.22 },
        { z: -2.68, x: side * 1.43, y: 0.59, w: 0.28, h: 0.34 },
        { z: -2.18, x: side * 1.43, y: 0.60, w: 0.28, h: 0.34 },
        { z: -1.58, x: side * 1.28, y: 0.49, w: 0.26, h: 0.20 },
        { z: -1.20, x: side * 1.04, y: 0.42, w: 0.18, h: 0.10 },
      ], 24),
      materials.red,
    );
    addPart(fender, `frontFender${sideName}`);

    const rearFender = new THREE.Mesh(
      loftGeometry([
        { z: 1.22, x: side * 1.08, y: 0.42, w: 0.22, h: 0.12 },
        { z: 1.70, x: side * 1.31, y: 0.51, w: 0.28, h: 0.24 },
        { z: 2.28, x: side * 1.43, y: 0.58, w: 0.30, h: 0.34 },
        { z: 2.82, x: side * 1.42, y: 0.57, w: 0.30, h: 0.33 },
        { z: 3.36, x: side * 1.27, y: 0.47, w: 0.26, h: 0.20 },
        { z: 3.76, x: side * 1.00, y: 0.38, w: 0.20, h: 0.10 },
      ], 24),
      materials.red,
    );
    addPart(rearFender, `rearFender${sideName}`);

    const sidepod = new THREE.Mesh(
      loftGeometry([
        { z: -1.38, x: side * 1.14, y: 0.40, w: 0.20, h: 0.12 },
        { z: -0.92, x: side * 1.40, y: 0.47, w: 0.34, h: 0.20 },
        { z: 0.20, x: side * 1.48, y: 0.49, w: 0.36, h: 0.23 },
        { z: 1.18, x: side * 1.40, y: 0.45, w: 0.31, h: 0.18 },
        { z: 1.62, x: side * 1.16, y: 0.39, w: 0.19, h: 0.10 },
      ], 20),
      materials.red,
    );
    addPart(sidepod, `sidepod${sideName}`);

    const sideSill = new THREE.Mesh(new RoundedBoxGeometry(0.22, 0.16, 3.18, 3, 0.05), materials.carbon);
    sideSill.position.set(side * 1.75, 0.25, 0.08);
    addPart(sideSill, `carbonSill${sideName}`);

    const intake = new THREE.Mesh(new RoundedBoxGeometry(0.13, 0.42, 0.86, 4, 0.10), materials.grille);
    intake.position.set(side * 1.64, 0.53, -0.72);
    intake.rotation.y = side * 0.05;
    addPart(intake, `sideIntake${sideName}`);

    const yellowBand = new THREE.Mesh(new RoundedBoxGeometry(0.07, 0.38, 1.38, 3, 0.035), materials.yellow);
    yellowBand.position.set(side * 1.72, 0.58, 0.18);
    yellowBand.rotation.x = -0.02;
    addPart(yellowBand, `yellowSideBand${sideName}`);

    const frontDuct = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 16), materials.void);
    frontDuct.scale.set(0.28, 0.075, 0.50);
    frontDuct.position.set(side * 0.92, 0.75, -2.92);
    frontDuct.rotation.z = side * 0.05;
    addPart(frontDuct, `frontDuct${sideName}`);

    const mirror = new THREE.Mesh(new RoundedBoxGeometry(0.16, 0.07, 0.34, 3, 0.04), materials.yellow);
    mirror.position.set(side * 1.33, 1.02, -1.10);
    mirror.rotation.y = side * 0.42;
    addPart(mirror, `mirror${sideName}`);
    addPart(makeBeam([side * 0.91, 0.86, -0.94], [side * 1.28, 0.99, -1.07], 0.018, materials.gunmetal, 6), `mirrorStem${sideName}`);

    const headlight = new THREE.Mesh(new RoundedBoxGeometry(0.54, 0.045, 0.16, 4, 0.02), materials.headlight);
    headlight.position.set(side * 1.18, 0.61, -3.64);
    headlight.rotation.y = side * -0.16;
    headlight.rotation.x = -0.10;
    addPart(headlight, `headlight${sideName}`);

    const sideNumber = makeSideDecal(sideNumberTexture, 0.72, 0.72, side * 1.84, 0.62, 0.45, side);
    sideNumber.rotation.z = side > 0 ? -0.015 : 0.015;
    addPart(sideNumber, `sideNumber${sideName}`);
    addPart(makeSideDecal(shieldTexture, 0.34, 0.42, side * 1.76, 0.86, -0.30, side), `shield${sideName}`);
    addPart(makeTopDecal(sponsorTexture, 0.72, 0.25, side * 1.14, 0.78, -3.34, 0), `frontSponsor${sideName}`);

    const endPlate = new THREE.Mesh(new RoundedBoxGeometry(0.075, 0.76, 0.40, 2, 0.025), materials.gunmetal);
    endPlate.position.set(side * 1.57, 1.43, 3.30);
    endPlate.rotation.z = side * -0.10;
    addPart(endPlate, `wingEndplate${sideName}`);
  }

  const noseNumber = makeTopDecal(numberTexture, 1.02, 1.02, 0, 0.84, -2.62, 0);
  noseNumber.rotation.x = -1.23;
  noseNumber.rotation.z = Math.PI;
  addPart(noseNumber, 'noseNumber');
  addPart(makeTopDecal(bannerTexture, 1.10, 0.34, 0, 1.285, -0.82, 0), 'windshieldBanner');

  const finShape = new THREE.Shape();
  finShape.moveTo(1.02, 0.69);
  finShape.lineTo(1.40, 1.02);
  finShape.lineTo(2.16, 1.48);
  finShape.lineTo(3.02, 1.40);
  finShape.lineTo(3.20, 0.72);
  finShape.lineTo(1.38, 0.60);
  finShape.closePath();
  const finGeometry = new THREE.ExtrudeGeometry(finShape, {
    depth: 0.09,
    bevelEnabled: true,
    bevelThickness: 0.018,
    bevelSize: 0.018,
    bevelSegments: 2,
  });
  finGeometry.rotateY(-Math.PI / 2);
  const rearFin = new THREE.Mesh(finGeometry, materials.gunmetal);
  rearFin.position.x = 0.045;
  addPart(rearFin, 'sharkFin');

  const finMark = makeSideDecal(finTexture, 1.18, 0.34, 0.064, 1.22, 2.25, 1);
  addPart(finMark, 'finMark');

  const wingMain = new THREE.Mesh(new RoundedBoxGeometry(3.28, 0.11, 0.52, 4, 0.05), materials.gunmetal);
  wingMain.position.set(0, 1.56, 3.28);
  wingMain.rotation.x = -0.09;
  addPart(wingMain, 'rearWing');

  const wingFlap = new THREE.Mesh(new RoundedBoxGeometry(2.98, 0.075, 0.38, 3, 0.03), materials.carbon);
  wingFlap.position.set(0, 1.73, 3.42);
  wingFlap.rotation.x = -0.17;
  addPart(wingFlap, 'rearWingFlap');

  const wingStripe = new THREE.Mesh(new RoundedBoxGeometry(2.86, 0.018, 0.08, 2, 0.008), materials.yellow);
  wingStripe.position.set(0, 1.785, 3.24);
  wingStripe.rotation.x = -0.09;
  addPart(wingStripe, 'rearWingStripe');

  for (const side of [-1, 1]) {
    addPart(makeBeam([side * 1.18, 0.62, 3.00], [side * 1.20, 1.50, 3.27], 0.045, materials.gunmetal), `wingSupport${side}`);
    addPart(makeBeam([side * 0.58, 0.42, 3.55], [side * 1.28, 0.42, 3.72], 0.026, materials.redGlow, 6), `tailLight${side}`);
  }

  const wheelRoots = [];
  const wheelData = [
    { key: 'fl', x: -1.58, z: -2.50, y: 0.49, front: true },
    { key: 'fr', x: 1.58, z: -2.50, y: 0.49, front: true },
    { key: 'rl', x: -1.56, z: 2.60, y: 0.52, front: false },
    { key: 'rr', x: 1.56, z: 2.60, y: 0.52, front: false },
  ];

  for (const data of wheelData) {
    const side = Math.sign(data.x);
    const radius = data.front ? 0.50 : 0.55;
    const width = data.front ? 0.45 : 0.53;
    const wheel = makeWheel(radius, width, materials, !data.front);
    wheel.position.set(data.x, data.y, data.z);
    wheel.userData.key = data.key;
    wheel.userData.baseY = data.y;
    wheel.userData.radius = radius;
    wheelRoots.push(wheel);
    visualRoot.add(wheel);

    const innerX = side * (data.front ? 0.72 : 0.70);
    const outX = data.x - side * width * 0.14;
    body.add(makeBeam([innerX, 0.46, data.z - 0.28], [outX, data.y - 0.08, data.z], 0.04, materials.suspension));
    body.add(makeBeam([innerX, 0.70, data.z + 0.25], [outX, data.y + 0.12, data.z], 0.034, materials.suspension));
  }

  body.traverse((object) => {
    if (object.isMesh) {
      object.castShadow = true;
      object.receiveShadow = true;
    }
  });
  for (const wheel of wheelRoots) {
    wheel.traverse((object) => {
      if (object.isMesh) {
        object.castShadow = true;
        object.receiveShadow = true;
      }
    });
  }

  root.userData.visualRoot = visualRoot;
  root.userData.body = body;
  root.userData.wheels = wheelRoots;
  root.userData.frontWheels = wheelRoots.filter((wheel) => wheel.position.z < 0);
  root.userData.rearWheels = wheelRoots.filter((wheel) => wheel.position.z > 0);
  root.userData.materials = materials;
  root.userData.frontLights = body.children.filter((object) => object.name.startsWith('headlight'));
  return root;
}

export function createRacecar(renderer, variant = 'hyper') {
  if (variant === 'endurance50') return createEnduranceRacecar(renderer);
  if (variant === 'toyota8') return createToyota8Racecar(renderer);
  return createHyperRacecar(renderer);
}

export function updateRacecarVisual(car, state, elapsed, delta) {
  const speedRatio = THREE.MathUtils.clamp(state.speed / state.maxSpeed, 0, 1);
  const steer = state.steerAngle;
  const body = car.userData.body;
  const visualRoot = car.userData.visualRoot;

  car.position.x = state.x;
  car.rotation.y = state.heading;
  visualRoot.position.y = Math.sin(elapsed * 18) * 0.006 * speedRatio;
  body.rotation.z = THREE.MathUtils.lerp(body.rotation.z, -steer * speedRatio * 0.15, 1 - Math.exp(-delta * 7));
  const pitchTarget = state.brake * -0.035 + state.throttle * 0.014;
  body.rotation.x = THREE.MathUtils.lerp(body.rotation.x, pitchTarget, 1 - Math.exp(-delta * 8));

  for (const wheel of car.userData.wheels) {
    wheel.userData.spinGroup.rotation.x = state.wheelSpin;
    if (wheel.position.z < 0) wheel.rotation.y = -steer * 0.78;
    const left = wheel.position.x < 0;
    const sideCompression = (left ? 1 : -1) * steer * speedRatio * 0.022;
    const axleCompression = wheel.position.z < 0 ? state.brake * 0.018 : -state.throttle * 0.008;
    wheel.position.y = wheel.userData.baseY - sideCompression - axleCompression;
  }

  const glowPulse = 0.84 + Math.sin(elapsed * 7) * 0.12 + speedRatio * 0.35;
  car.userData.materials.glow.color.setRGB(0.34 * glowPulse, 0.92 * glowPulse, 0.95 * glowPulse);
}
