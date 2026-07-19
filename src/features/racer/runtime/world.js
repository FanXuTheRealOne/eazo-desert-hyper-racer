import * as THREE from 'three';
import { DESERT_PALETTE, createDesertLayers } from './desert.js';

function mulberry32(seed) {
  return function random() {
    let t = seed += 0x6D2B79F5;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

function createSky() {
  const geometry = new THREE.SphereGeometry(420, 40, 22);
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      topColor: { value: new THREE.Color(DESERT_PALETTE.skyTop) },
      horizonColor: { value: new THREE.Color(DESERT_PALETTE.skyHorizon) },
      bottomColor: { value: new THREE.Color(0xa47b58) },
      offset: { value: 0.03 },
      exponent: { value: 0.78 },
    },
    vertexShader: `
      varying vec3 vPosition;
      void main() {
        vPosition = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vPosition;
      uniform vec3 topColor;
      uniform vec3 horizonColor;
      uniform vec3 bottomColor;
      uniform float offset;
      uniform float exponent;
      void main() {
        float h = normalize(vPosition).y + offset;
        float upper = pow(max(h, 0.0), exponent);
        float lower = smoothstep(-0.34, 0.03, h);
        vec3 lowMix = mix(bottomColor, horizonColor, lower);
        gl_FragColor = vec4(mix(lowMix, topColor, upper), 1.0);
      }
    `,
  });
  const sky = new THREE.Mesh(geometry, material);
  sky.name = 'DesertSky';
  return sky;
}

function createHorizon() {
  const material = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    side: THREE.BackSide,
    transparent: false,
    depthWrite: true,
    fog: false,
    toneMapped: false,
  });
  const horizon = new THREE.Mesh(new THREE.SphereGeometry(392, 64, 32), material);
  horizon.name = 'DesertHorizon';
  horizon.scale.y = 0.72;
  horizon.rotation.y = Math.PI;
  horizon.renderOrder = -100;
  horizon.visible = false;
  horizon.userData.loaded = false;
  horizon.userData.worldVisible = true;

  const loader = new THREE.TextureLoader();
  loader.load(
    '/assets/desert-horizon.png',
    (texture) => {
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.wrapS = THREE.MirroredRepeatWrapping;
      texture.repeat.x = 2;
      material.map = texture;
      material.needsUpdate = true;
      horizon.userData.loaded = true;
      horizon.visible = horizon.userData.worldVisible;
    },
    undefined,
    () => {
      horizon.userData.loaded = false;
      horizon.visible = false;
    },
  );
  return horizon;
}

function makeSunTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(128, 128, 8, 128, 128, 128);
  gradient.addColorStop(0, 'rgba(255,249,220,.94)');
  gradient.addColorStop(0.22, 'rgba(255,218,145,.62)');
  gradient.addColorStop(0.58, 'rgba(221,142,76,.14)');
  gradient.addColorStop(1, 'rgba(210,120,54,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 256, 256);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function makeRoadSegment(index, materials, segmentLength) {
  const segment = new THREE.Group();
  segment.name = `RoadSegment${index}`;

  const road = new THREE.Mesh(new THREE.PlaneGeometry(14, segmentLength), materials.road);
  road.rotation.x = -Math.PI / 2;
  road.receiveShadow = true;
  segment.add(road);

  for (const side of [-1, 1]) {
    const shoulder = new THREE.Mesh(new THREE.PlaneGeometry(4.0, segmentLength), materials.shoulder);
    shoulder.rotation.x = -Math.PI / 2;
    shoulder.position.set(side * 9.0, -0.015, 0);
    shoulder.receiveShadow = true;
    segment.add(shoulder);

    const rumble = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.035, segmentLength), materials.reflector);
    rumble.position.set(side * 6.92, 0.02, 0);
    segment.add(rumble);

    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.12, segmentLength), materials.rail);
    rail.position.set(side * 8.1, 0.45, 0);
    rail.castShadow = true;
    segment.add(rail);
  }

  for (const laneX of [-4.55, -2.28, 0, 2.28, 4.55]) {
    for (let dash = 0; dash < 5; dash += 1) {
      const marker = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.018, 3.2), materials.lane);
      marker.position.set(laneX, 0.018, -segmentLength / 2 + 4 + dash * 8.4);
      segment.add(marker);
    }
  }

  for (let p = 0; p < 4; p += 1) {
    const localZ = -segmentLength / 2 + 4 + p * 10;
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.82, 0.09), materials.rail);
      post.position.set(side * 8.1, 0.38, localZ);
      segment.add(post);
      const reflector = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.13, 0.34), materials.reflector);
      reflector.position.set(side * 8.04, 0.57, localZ);
      segment.add(reflector);
    }
  }

  if (index % 5 === 0) {
    for (const side of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 4.2, 0.18), materials.pylon);
      leg.position.set(side * 11.0, 2.1, -4);
      leg.rotation.z = side * -0.075;
      segment.add(leg);
    }
    const overhead = new THREE.Mesh(new THREE.BoxGeometry(21.6, 0.16, 0.18), materials.pylon);
    overhead.position.set(0, 4.15, -4);
    segment.add(overhead);
  }

  return segment;
}

export class RaceWorld {
  constructor(scene) {
    this.root = new THREE.Group();
    this.root.name = 'EndlessDesertRaceway';
    scene.add(this.root);

    this.materials = {
      road: new THREE.MeshStandardMaterial({ color: DESERT_PALETTE.road, roughness: 0.88, metalness: 0.08 }),
      shoulder: new THREE.MeshStandardMaterial({ color: DESERT_PALETTE.shoulder, roughness: 1, metalness: 0 }),
      lane: new THREE.MeshBasicMaterial({ color: DESERT_PALETTE.marking }),
      reflector: new THREE.MeshBasicMaterial({ color: DESERT_PALETTE.amber, toneMapped: false }),
      rail: new THREE.MeshStandardMaterial({ color: DESERT_PALETTE.metal, roughness: 0.54, metalness: 0.66 }),
      pylon: new THREE.MeshStandardMaterial({ color: 0x30312f, roughness: 0.48, metalness: 0.70 }),
      duneSun: new THREE.MeshStandardMaterial({ color: DESERT_PALETTE.duneSun, roughness: 0.98, flatShading: true, side: THREE.DoubleSide }),
      duneShadow: new THREE.MeshStandardMaterial({ color: DESERT_PALETTE.duneShadow, roughness: 1, flatShading: true, side: THREE.DoubleSide }),
      sand: new THREE.MeshStandardMaterial({ color: DESERT_PALETTE.sand, roughness: 1 }),
      vegetation: new THREE.MeshStandardMaterial({ color: DESERT_PALETTE.vegetation, roughness: 1 }),
    };

    this.sky = createSky();
    scene.add(this.sky);
    this.horizon = createHorizon();
    scene.add(this.horizon);

    this.sun = new THREE.Sprite(new THREE.SpriteMaterial({
      map: makeSunTexture(),
      color: 0xffd9a4,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    }));
    this.sun.name = 'DesertSun';
    this.sun.scale.set(28, 28, 1);
    this.sun.position.set(-92, 54, -190);
    scene.add(this.sun);

    this.segmentLength = 40;
    this.segmentCount = 18;
    this.totalLength = this.segmentLength * this.segmentCount;
    this.segments = [];
    for (let i = 0; i < this.segmentCount; i += 1) {
      const segment = makeRoadSegment(i, this.materials, this.segmentLength);
      this.segments.push(segment);
      this.root.add(segment);
    }

    this.terrain = createDesertLayers(this.materials, { segmentLength: 80, segmentCount: 10 });
    this.root.add(this.terrain);
    this.terrainMovers = [];
    for (const groupName of ['DuneFieldLeft', 'DuneFieldRight', 'DesertSandPlains', 'DesertVegetation']) {
      const group = this.terrain.getObjectByName(groupName);
      for (const object of group.children) {
        object.userData.baseZ = object.position.z;
        this.terrainMovers.push(object);
      }
    }
    this.terrainLength = 800;

    this.speedLines = this.createSpeedLines();
    scene.add(this.speedLines);
    this.dust = this.createDust();
    scene.add(this.dust);
  }

  createSpeedLines() {
    this.lineCount = 110;
    this.lineState = [];
    const positions = new Float32Array(this.lineCount * 6);
    const random = mulberry32(90210);
    for (let i = 0; i < this.lineCount; i += 1) {
      this.lineState.push({
        x: (random() - 0.5) * 24,
        y: 0.08 + random() * 3.4,
        z: -130 + random() * 150,
        speed: 0.82 + random() * 0.52,
        length: 1 + random() * 4,
      });
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const lines = new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({
      color: 0xe8d7b9,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    }));
    lines.name = 'DesertSpeedLines';
    return lines;
  }

  createDust() {
    this.dustCount = 70;
    this.dustState = [];
    const positions = new Float32Array(this.dustCount * 3);
    const random = mulberry32(4417);
    for (let i = 0; i < this.dustCount; i += 1) {
      const point = {
        x: (random() - 0.5) * 5.4,
        y: 0.04 + random() * 0.36,
        z: 1.8 + random() * 12,
        speed: 0.36 + random() * 0.76,
      };
      this.dustState.push(point);
      positions[i * 3] = point.x;
      positions[i * 3 + 1] = point.y;
      positions[i * 3 + 2] = point.z;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const dust = new THREE.Points(geometry, new THREE.PointsMaterial({
      color: 0xd3aa75,
      size: 0.10,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.NormalBlending,
      sizeAttenuation: true,
    }));
    dust.name = 'DesertDust';
    return dust;
  }

  update(distance, speed, speedRatio, delta, carX) {
    const scroll = distance % this.totalLength;
    for (let i = 0; i < this.segments.length; i += 1) {
      let z = 40 - i * this.segmentLength + scroll;
      while (z > 70) z -= this.totalLength;
      this.segments[i].position.z = z;
    }

    const terrainScroll = distance % this.terrainLength;
    for (const object of this.terrainMovers) {
      let z = object.userData.baseZ + terrainScroll;
      while (z > 100) z -= this.terrainLength;
      object.position.z = z;
    }

    const linePositions = this.speedLines.geometry.attributes.position.array;
    for (let i = 0; i < this.lineCount; i += 1) {
      const line = this.lineState[i];
      line.z += speed * delta * line.speed * 1.46;
      if (line.z > 24) line.z = -140 - Math.random() * 30;
      const length = line.length * (0.3 + speedRatio * 1.7);
      linePositions[i * 6] = line.x + carX * 0.08;
      linePositions[i * 6 + 1] = line.y;
      linePositions[i * 6 + 2] = line.z;
      linePositions[i * 6 + 3] = line.x + carX * 0.08;
      linePositions[i * 6 + 4] = line.y;
      linePositions[i * 6 + 5] = line.z + length;
    }
    this.speedLines.geometry.attributes.position.needsUpdate = true;
    this.speedLines.material.opacity = THREE.MathUtils.smoothstep(speedRatio, 0.42, 0.96) * 0.22;

    const dustPositions = this.dust.geometry.attributes.position.array;
    for (let i = 0; i < this.dustCount; i += 1) {
      const point = this.dustState[i];
      point.z += speed * delta * point.speed * 0.30;
      point.y += delta * 0.055;
      if (point.z > 18) {
        point.z = 2.5 + Math.random() * 2;
        point.x = carX + (Math.random() - 0.5) * 4.8;
        point.y = 0.04 + Math.random() * 0.14;
      }
      dustPositions[i * 3] = point.x;
      dustPositions[i * 3 + 1] = point.y;
      dustPositions[i * 3 + 2] = point.z;
    }
    this.dust.geometry.attributes.position.needsUpdate = true;
    this.dust.material.opacity = THREE.MathUtils.smoothstep(speedRatio, 0.18, 0.88) * 0.24;
  }

  setVisible(visible) {
    this.root.visible = visible;
    this.sky.visible = visible;
    this.horizon.userData.worldVisible = visible;
    this.horizon.visible = visible && this.horizon.userData.loaded;
    this.sun.visible = visible;
    this.speedLines.visible = visible;
    this.dust.visible = visible;
  }
}
