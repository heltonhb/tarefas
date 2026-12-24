import * as THREE from 'three';
import { CityPlotTask } from '../types/tasks';
import { BLOCK_GAP, getGridWorldPosition, LOT_PITCH } from '../utils/taskCityMapper';
import {
  BUILDING_PALETTES,
  createAsphaltTexture,
  createBuildingFacadeTexture,
  createContactShadowTexture,
  createGrassTexture,
  createGravelTexture,
  createSignTexture,
} from './proceduralTextures';

export interface StormCloudController {
  group: THREE.Group;
  update: (elapsed: number, delta: number) => void;
}

export interface BuildingRiseEffect {
  group: THREE.Group;
  update: (progress: number) => void;
}

function hashSeed(str: string): number {
  let h = 5381;
  for (let i = 0; i < str.length; i++) {
    h = (h * 33) ^ str.charCodeAt(i);
  }
  return Math.abs(h);
}

export function disposeObject3D(root: THREE.Object3D) {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    const mat = mesh.material;
    if (Array.isArray(mat)) {
      mat.forEach((m) => {
        const std = m as THREE.MeshStandardMaterial;
        std.map?.dispose();
        std.dispose();
      });
    } else if (mat) {
      const std = mat as THREE.MeshStandardMaterial;
      std.map?.dispose();
      std.dispose();
    }
  });
}

export function createCityEnvironmentGroup(
  gridCols: number,
  gridRows: number,
  maxAnisotropy: number
): THREE.Group {
  const env = new THREE.Group();
  env.name = 'city-environment';

  const grassTex = createGrassTexture(maxAnisotropy);
  const asphaltTex = createAsphaltTexture(maxAnisotropy);

  // Extended parkland terrain fading into horizon fog (no boxed walls)
  const terrainGeo = new THREE.PlaneGeometry(280, 280);
  terrainGeo.rotateX(-Math.PI / 2);
  const terrainMat = new THREE.MeshStandardMaterial({
    map: grassTex,
    roughness: 0.94,
    metalness: 0.0,
  });
  const terrain = new THREE.Mesh(terrainGeo, terrainMat);
  terrain.position.y = 0;
  terrain.receiveShadow = true;
  env.add(terrain);

  const blockCols = Math.max(1, Math.ceil(gridCols / 2));
  const blockRows = Math.max(1, Math.ceil(gridRows / 2));
  const totalWidth = (gridCols - 1) * LOT_PITCH + (blockCols - 1) * BLOCK_GAP + LOT_PITCH + 5.6;
  const totalDepth = (gridRows - 1) * LOT_PITCH + (blockRows - 1) * BLOCK_GAP + LOT_PITCH + 5.6;

  // Paved city district asphalt base
  const roadPadGeo = new THREE.BoxGeometry(totalWidth, 0.04, totalDepth);
  const roadPadMat = new THREE.MeshStandardMaterial({
    map: asphaltTex,
    roughness: 0.88,
    metalness: 0.05,
  });
  const roadPad = new THREE.Mesh(roadPadGeo, roadPadMat);
  roadPad.position.y = 0.02;
  roadPad.receiveShadow = true;
  env.add(roadPad);

  // Raised concrete city blocks (2x2 lots per block)
  const sidewalkMat = new THREE.MeshStandardMaterial({
    color: '#cbd5e1',
    roughness: 0.82,
    metalness: 0.04,
  });

  const blockWidth = LOT_PITCH * 2 + 0.5;
  const blockDepth = LOT_PITCH * 2 + 0.5;
  const blockGeo = new THREE.BoxGeometry(blockWidth, 0.06, blockDepth);

  for (let br = 0; br < blockRows; br++) {
    for (let bc = 0; bc < blockCols; bc++) {
      const c0 = bc * 2;
      const r0 = br * 2;
      const p0 = getGridWorldPosition(c0, r0, gridCols, gridRows);
      const p1 = getGridWorldPosition(Math.min(c0 + 1, gridCols - 1), Math.min(r0 + 1, gridRows - 1), gridCols, gridRows);

      const centerX = (p0.x + p1.x) / 2;
      const centerZ = (p0.z + p1.z) / 2;

      const blockMesh = new THREE.Mesh(blockGeo, sidewalkMat);
      blockMesh.position.set(centerX, 0.045, centerZ);
      blockMesh.receiveShadow = true;
      env.add(blockMesh);
    }
  }

  // Avenue lane dashes between blocks
  const dashMat = new THREE.MeshStandardMaterial({
    color: '#f8fafc',
    roughness: 0.7,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const dashGeoX = new THREE.PlaneGeometry(1.1, 0.14);
  dashGeoX.rotateX(-Math.PI / 2);
  const dashGeoZ = new THREE.PlaneGeometry(0.14, 1.1);
  dashGeoZ.rotateX(-Math.PI / 2);

  for (let br = 0; br < blockRows - 1; br++) {
    const pTop = getGridWorldPosition(0, br * 2 + 1, gridCols, gridRows);
    const pBot = getGridWorldPosition(0, (br + 1) * 2, gridCols, gridRows);
    const laneZ = (pTop.z + pBot.z) / 2;
    for (let x = -totalWidth / 2 + 1.5; x < totalWidth / 2 - 1.5; x += 2.6) {
      const dash = new THREE.Mesh(dashGeoX, dashMat);
      dash.position.set(x, 0.046, laneZ);
      env.add(dash);
    }
  }

  for (let bc = 0; bc < blockCols - 1; bc++) {
    const pLeft = getGridWorldPosition(bc * 2 + 1, 0, gridCols, gridRows);
    const pRight = getGridWorldPosition((bc + 1) * 2, 0, gridCols, gridRows);
    const laneX = (pLeft.x + pRight.x) / 2;
    for (let z = -totalDepth / 2 + 1.5; z < totalDepth / 2 - 1.5; z += 2.6) {
      const dash = new THREE.Mesh(dashGeoZ, dashMat);
      dash.position.set(laneX, 0.046, z);
      env.add(dash);
    }
  }

  // Instanced perimeter park trees around the city district (3-part silhouettes via paired instanced meshes)
  const treePositions: Array<{ x: number; z: number; scale: number; tint: number }> = [];
  const margin = 3.6;
  const step = 4.6;
  const halfW = totalWidth / 2 + margin;
  const halfD = totalDepth / 2 + margin;

  for (let x = -halfW; x <= halfW; x += step) {
    treePositions.push({
      x: x + Math.sin(x * 1.7) * 0.9,
      z: -halfD - Math.abs(Math.cos(x)) * 2.2,
      scale: 0.85 + ((Math.abs(Math.round(x * 10)) % 30) / 100),
      tint: (Math.abs(Math.round(x * 7)) % 10) / 10,
    });
    treePositions.push({
      x: x + Math.cos(x * 1.3) * 0.9,
      z: halfD + Math.abs(Math.sin(x)) * 2.2,
      scale: 0.85 + ((Math.abs(Math.round(x * 13)) % 30) / 100),
      tint: (Math.abs(Math.round(x * 11)) % 10) / 10,
    });
  }
  for (let z = -halfD + step; z <= halfD - step; z += step) {
    treePositions.push({
      x: -halfW - Math.abs(Math.sin(z)) * 2.2,
      z: z + Math.cos(z * 1.4) * 0.8,
      scale: 0.85 + ((Math.abs(Math.round(z * 11)) % 30) / 100),
      tint: (Math.abs(Math.round(z * 5)) % 10) / 10,
    });
    treePositions.push({
      x: halfW + Math.abs(Math.cos(z)) * 2.2,
      z: z + Math.sin(z * 1.2) * 0.8,
      scale: 0.85 + ((Math.abs(Math.round(z * 17)) % 30) / 100),
      tint: (Math.abs(Math.round(z * 9)) % 10) / 10,
    });
  }

  if (treePositions.length > 0) {
    const trunkGeo = new THREE.CylinderGeometry(0.11, 0.16, 0.8, 7);
    trunkGeo.translate(0, 0.4, 0);
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#6b4f35', roughness: 0.92 });
    const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treePositions.length);
    trunkInst.castShadow = true;

    const crownLowGeo = new THREE.IcosahedronGeometry(0.68, 1);
    crownLowGeo.translate(0, 1.15, 0);
    const crownMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.82 });
    const crownLowInst = new THREE.InstancedMesh(crownLowGeo, crownMat, treePositions.length);
    crownLowInst.castShadow = true;

    const crownTopGeo = new THREE.IcosahedronGeometry(0.46, 1);
    crownTopGeo.translate(0.12, 1.72, -0.08);
    const crownTopInst = new THREE.InstancedMesh(crownTopGeo, crownMat, treePositions.length);
    crownTopInst.castShadow = true;

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    treePositions.forEach((tp, idx) => {
      dummy.position.set(tp.x, 0, tp.z);
      dummy.rotation.y = tp.tint * Math.PI * 2;
      dummy.scale.setScalar(tp.scale);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(idx, dummy.matrix);
      crownLowInst.setMatrixAt(idx, dummy.matrix);
      crownTopInst.setMatrixAt(idx, dummy.matrix);

      color.setHSL(0.28 + tp.tint * 0.05, 0.44, 0.36 + tp.tint * 0.12);
      crownLowInst.setColorAt(idx, color);
      color.offsetHSL(0.01, 0.03, 0.05);
      crownTopInst.setColorAt(idx, color);
    });

    trunkInst.instanceMatrix.needsUpdate = true;
    crownLowInst.instanceMatrix.needsUpdate = true;
    crownTopInst.instanceMatrix.needsUpdate = true;
    if (crownLowInst.instanceColor) crownLowInst.instanceColor.needsUpdate = true;
    if (crownTopInst.instanceColor) crownTopInst.instanceColor.needsUpdate = true;
    trunkInst.computeBoundingSphere();
    crownLowInst.computeBoundingSphere();
    crownTopInst.computeBoundingSphere();

    env.add(trunkInst, crownLowInst, crownTopInst);
  }

  return env;
}

export function createEmptyPlotGroup(
  plot: CityPlotTask,
  maxAnisotropy: number
): THREE.Group {
  const group = new THREE.Group();
  group.position.set(plot.worldX, 0.075, plot.worldZ);
  group.userData = { taskId: plot.task.id, kind: 'plot' };

  const gravelTex = createGravelTexture(maxAnisotropy);

  // 1. Concrete curb base
  const curbMat = new THREE.MeshStandardMaterial({
    color: plot.isOverdue ? '#94a3b8' : '#cbd5e1',
    roughness: 0.78,
    metalness: 0.05,
  });
  const curb = new THREE.Mesh(new THREE.BoxGeometry(4.3, 0.1, 4.3), curbMat);
  curb.position.y = 0.05;
  curb.receiveShadow = true;
  curb.castShadow = true;
  group.add(curb);

  // 2. Graded gravel/soil inner lot pad
  const padMat = new THREE.MeshStandardMaterial({
    map: gravelTex,
    color: plot.isOverdue ? '#8b7b70' : '#d6cab8',
    roughness: 0.95,
    metalness: 0.0,
  });
  const pad = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.06, 3.9), padMat);
  pad.position.y = 0.11;
  pad.receiveShadow = true;
  group.add(pad);

  // 3. Corner surveyor stakes + orange tape bands
  const stakeMat = new THREE.MeshStandardMaterial({ color: '#78563a', roughness: 0.9 });
  const tapeMat = new THREE.MeshStandardMaterial({
    color: plot.isOverdue ? '#ef4444' : '#f97316',
    roughness: 0.45,
  });
  const stakeGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.56, 6);
  const tapeGeo = new THREE.CylinderGeometry(0.058, 0.058, 0.11, 6);
  const corners = [
    [-1.82, -1.82],
    [1.82, -1.82],
    [-1.82, 1.82],
    [1.82, 1.82],
  ];
  corners.forEach(([cx, cz]) => {
    const stake = new THREE.Mesh(stakeGeo, stakeMat);
    stake.position.set(cx, 0.36, cz);
    stake.castShadow = true;
    const tape = new THREE.Mesh(tapeGeo, tapeMat);
    tape.position.set(cx, 0.52, cz);
    group.add(stake, tape);
  });

  // 4. Low timber boundary rails on rear edges
  const railGeo = new THREE.BoxGeometry(3.64, 0.06, 0.05);
  const railBack = new THREE.Mesh(railGeo, stakeMat);
  railBack.position.set(0, 0.34, -1.82);
  const railLeft = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.06, 3.64), stakeMat);
  railLeft.position.set(-1.82, 0.34, 0);
  group.add(railBack, railLeft);

  // 5. Foundation survey marker slab in center
  const markerMat = new THREE.MeshStandardMaterial({
    color: '#64748b',
    roughness: 0.4,
    metalness: 0.45,
  });
  const marker = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.08, 8), markerMat);
  marker.position.set(-0.5, 0.17, -0.45);
  group.add(marker);

  // 6. Task Signpost assembly (2 posts + framed dual-face sign board angled toward isometric view)
  const signAssembly = new THREE.Group();
  signAssembly.position.set(0.35, 0.14, 0.45);
  signAssembly.rotation.y = Math.PI / 4; // faces default isometric front-right camera

  const postMat = new THREE.MeshStandardMaterial({
    color: '#334155',
    roughness: 0.35,
    metalness: 0.72,
  });
  const postGeo = new THREE.CylinderGeometry(0.05, 0.05, 1.35, 8);
  const postL = new THREE.Mesh(postGeo, postMat);
  postL.position.set(-0.82, 0.675, 0);
  postL.castShadow = true;
  const postR = new THREE.Mesh(postGeo, postMat);
  postR.position.set(0.82, 0.675, 0);
  postR.castShadow = true;

  const signTex = createSignTexture(
    plot.task.title,
    plot.dueLabel,
    plot.isOverdue,
    maxAnisotropy
  );
  const frameMat = new THREE.MeshStandardMaterial({
    color: plot.isOverdue ? '#7f1d1d' : '#1e293b',
    roughness: 0.5,
    metalness: 0.35,
  });
  const faceMat = new THREE.MeshStandardMaterial({
    map: signTex,
    roughness: 0.55,
    metalness: 0.05,
  });

  const boardFrame = new THREE.Mesh(new THREE.BoxGeometry(2.34, 1.24, 0.1), frameMat);
  boardFrame.position.set(0, 1.15, 0);
  boardFrame.castShadow = true;

  const faceFront = new THREE.Mesh(new THREE.PlaneGeometry(2.22, 1.12), faceMat);
  faceFront.position.set(0, 1.15, 0.055);
  const faceBack = new THREE.Mesh(new THREE.PlaneGeometry(2.22, 1.12), faceMat);
  faceBack.position.set(0, 1.15, -0.055);
  faceBack.rotation.y = Math.PI;

  // Small protective roof lip above sign
  const signCap = new THREE.Mesh(new THREE.BoxGeometry(2.44, 0.07, 0.22), postMat);
  signCap.position.set(0, 1.8, 0);
  signCap.castShadow = true;

  signAssembly.add(postL, postR, boardFrame, faceFront, faceBack, signCap);
  group.add(signAssembly);

  // 7. Raycast proxy box (layer 1) for instant hover/click picking
  const proxy = new THREE.Mesh(
    new THREE.BoxGeometry(4.3, 2.4, 4.3),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  proxy.position.y = 1.2;
  proxy.layers.set(1);
  proxy.userData = { taskId: plot.task.id, kind: 'plot' };
  group.add(proxy);

  return group;
}

export function createStormCloudGroup(
  worldX: number,
  worldZ: number,
  seedKey: string
): StormCloudController {
  const group = new THREE.Group();
  group.position.set(worldX, 0.075, worldZ);
  const seed = hashSeed(seedKey);
  const phase = (seed % 100) * 0.0628;

  // Cloud cluster (7 overlapping puffs)
  const cloudCluster = new THREE.Group();
  cloudCluster.position.set(0, 3.65, 0);

  const cloudMat = new THREE.MeshStandardMaterial({
    color: '#334155',
    roughness: 0.92,
    metalness: 0.02,
    emissive: new THREE.Color('#1e293b'),
    emissiveIntensity: 0.15,
  });

  const puffSpecs = [
    [0, 0.18, 0, 0.85],
    [-0.78, 0.02, 0.15, 0.64],
    [0.8, 0.05, -0.1, 0.66],
    [-0.36, 0.42, -0.22, 0.6],
    [0.42, 0.36, 0.25, 0.58],
    [0.12, -0.05, 0.52, 0.52],
    [-0.22, -0.04, -0.5, 0.5],
  ];

  puffSpecs.forEach(([px, py, pz, rad]) => {
    const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(rad, 1), cloudMat);
    puff.position.set(px, py, pz);
    puff.scale.set(1.12, 0.8, 1.05);
    puff.castShadow = true;
    cloudCluster.add(puff);
  });
  group.add(cloudCluster);

  // Animated rain streaks (34 drops inside column)
  const dropCount = 34;
  const rainPositions = new Float32Array(dropCount * 6);
  const rainMeta: Array<{ x: number; z: number; y: number; speed: number; len: number }> = [];

  for (let i = 0; i < dropCount; i++) {
    const angle = ((seed + i * 47) % 360) * (Math.PI / 180);
    const radius = 0.2 + (((seed + i * 29) % 100) / 100) * 1.25;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    const y = 0.4 + (((i * 19 + seed) % 100) / 100) * 3.0;
    const speed = 3.8 + ((i % 5) * 0.45);
    const len = 0.32 + (i % 3) * 0.08;
    rainMeta.push({ x, z, y, speed, len });

    const idx = i * 6;
    rainPositions[idx] = x;
    rainPositions[idx + 1] = y;
    rainPositions[idx + 2] = z;
    rainPositions[idx + 3] = x - 0.04;
    rainPositions[idx + 4] = y - len;
    rainPositions[idx + 5] = z;
  }

  const rainGeo = new THREE.BufferGeometry();
  const rainAttr = new THREE.BufferAttribute(rainPositions, 3);
  rainGeo.setAttribute('position', rainAttr);

  const rainMat = new THREE.LineBasicMaterial({
    color: '#93c5fd',
    transparent: true,
    opacity: 0.72,
  });
  const rainLines = new THREE.LineSegments(rainGeo, rainMat);
  group.add(rainLines);

  // Jagged lightning bolts (2 distinct bolts that flicker intermittently)
  const boltMat = new THREE.MeshBasicMaterial({
    color: '#fef08a',
    transparent: true,
    opacity: 0,
  });

  const makeBoltGroup = (offsetX: number, offsetZ: number) => {
    const bolt = new THREE.Group();
    const pts = [
      new THREE.Vector3(offsetX, 3.25, offsetZ),
      new THREE.Vector3(offsetX + 0.22, 2.55, offsetZ + 0.08),
      new THREE.Vector3(offsetX - 0.14, 2.15, offsetZ - 0.05),
      new THREE.Vector3(offsetX + 0.18, 1.45, offsetZ + 0.04),
      new THREE.Vector3(offsetX - 0.06, 0.85, offsetZ),
    ];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const len = a.distanceTo(b);
      const seg = new THREE.Mesh(new THREE.BoxGeometry(0.065, len, 0.065), boltMat);
      seg.position.copy(a).lerp(b, 0.5);
      seg.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        b.clone().sub(a).normalize()
      );
      bolt.add(seg);
    }
    return bolt;
  };

  const boltA = makeBoltGroup(-0.35, 0.15);
  const boltB = makeBoltGroup(0.42, -0.18);
  group.add(boltA, boltB);

  const flashColorNormal = new THREE.Color('#1e293b');
  const flashColorStrike = new THREE.Color('#93c5fd');

  const update = (elapsed: number, delta: number) => {
    const t = elapsed + phase;

    // Gentle storm cloud hover & sway
    cloudCluster.position.y = 3.65 + Math.sin(t * 1.6) * 0.11;
    cloudCluster.rotation.y = Math.sin(t * 0.5) * 0.08;

    // Update falling rain streaks in-place
    const arr = rainAttr.array as Float32Array;
    for (let i = 0; i < dropCount; i++) {
      const m = rainMeta[i];
      m.y -= m.speed * delta;
      if (m.y < 0.35) {
        m.y = 3.35;
      }
      const idx = i * 6;
      arr[idx] = m.x;
      arr[idx + 1] = m.y;
      arr[idx + 2] = m.z;
      arr[idx + 3] = m.x - 0.04;
      arr[idx + 4] = m.y - m.len;
      arr[idx + 5] = m.z;
    }
    rainAttr.needsUpdate = true;

    // Intermittent lightning flash every ~2.4s
    const cycle = t % 2.6;
    const isFlash1 = cycle > 0.08 && cycle < 0.2;
    const isFlash2 = cycle > 0.26 && cycle < 0.34;
    const isSecondary = (t + 1.3) % 3.1 > 0.1 && (t + 1.3) % 3.1 < 0.21;

    if (isFlash1 || isFlash2) {
      boltA.visible = true;
      boltB.visible = false;
      boltMat.opacity = isFlash1 ? 0.96 : 0.78;
      cloudMat.emissive.copy(flashColorStrike);
      cloudMat.emissiveIntensity = 0.85;
    } else if (isSecondary) {
      boltA.visible = false;
      boltB.visible = true;
      boltMat.opacity = 0.9;
      cloudMat.emissive.copy(flashColorStrike);
      cloudMat.emissiveIntensity = 0.72;
    } else {
      boltA.visible = false;
      boltB.visible = false;
      boltMat.opacity = 0;
      cloudMat.emissive.copy(flashColorNormal);
      cloudMat.emissiveIntensity = 0.15;
    }
  };

  return { group, update };
}

export function createBuildingGroup(
  plot: CityPlotTask,
  maxAnisotropy: number
): THREE.Group {
  const group = new THREE.Group();
  group.position.set(plot.worldX, 0.075, plot.worldZ);
  group.userData = { taskId: plot.task.id, kind: 'building' };

  const palette = BUILDING_PALETTES[plot.paletteIndex % BUILDING_PALETTES.length];
  const seed = hashSeed(plot.task.id);
  const totalH = plot.buildingHeight;
  const tier = plot.buildingTier;

  // Ground contact shadow
  const shadowTex = createContactShadowTexture();
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(4.5, 4.5),
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.48,
    })
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.012;
  group.add(shadowPlane);

  // 1. Stone / concrete street plinth
  const plinthH = Math.min(0.65, totalH * 0.16);
  const plinthW = tier >= 3 ? 3.5 : 3.2;
  const plinthMat = new THREE.MeshStandardMaterial({
    color: '#94a3b8',
    roughness: 0.8,
    metalness: 0.08,
  });
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(plinthW, plinthH, plinthW), plinthMat);
  plinth.position.y = plinthH / 2;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  group.add(plinth);

  // 2. Glazed lobby entrance + metallic awning
  const lobbyMat = new THREE.MeshStandardMaterial({
    color: palette.windowLit,
    emissive: new THREE.Color(palette.windowLit),
    emissiveIntensity: 0.25,
    roughness: 0.14,
    metalness: 0.2,
  });
  const lobby = new THREE.Mesh(
    new THREE.BoxGeometry(1.15, plinthH * 0.72, 0.12),
    lobbyMat
  );
  lobby.position.set(0, plinthH * 0.36, plinthW / 2 + 0.02);

  const trimMat = new THREE.MeshStandardMaterial({
    color: palette.trim,
    roughness: 0.28,
    metalness: 0.75,
  });
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.09, 0.48), trimMat);
  canopy.position.set(0, plinthH * 0.78, plinthW / 2 + 0.2);
  canopy.castShadow = true;
  group.add(lobby, canopy);

  // 3. Main tower shaft with procedural window facade
  const mainRatio = tier === 1 ? 0.8 : tier === 2 ? 0.68 : 0.56;
  const mainH = (totalH - plinthH) * mainRatio;
  const mainW = plinthW - 0.36;
  const facadeTex = createBuildingFacadeTexture(palette, plot.buildingFloors, seed, maxAnisotropy);
  const facadeMat = new THREE.MeshStandardMaterial({
    map: facadeTex,
    roughness: 0.46,
    metalness: 0.2,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: palette.accent,
    roughness: 0.6,
    metalness: 0.22,
  });

  const mainShaft = new THREE.Mesh(
    new THREE.BoxGeometry(mainW, mainH, mainW),
    [facadeMat, facadeMat, accentMat, accentMat, facadeMat, facadeMat]
  );
  mainShaft.position.y = plinthH + mainH / 2;
  mainShaft.castShadow = true;
  mainShaft.receiveShadow = true;
  group.add(mainShaft);

  // 4. Corner vertical metallic pilasters
  const pilasterGeo = new THREE.BoxGeometry(0.16, mainH + 0.06, 0.16);
  const pilOffset = mainW / 2 - 0.04;
  [
    [-pilOffset, -pilOffset],
    [pilOffset, -pilOffset],
    [-pilOffset, pilOffset],
    [pilOffset, pilOffset],
  ].forEach(([px, pz]) => {
    const pil = new THREE.Mesh(pilasterGeo, trimMat);
    pil.position.set(px, plinthH + mainH / 2, pz);
    pil.castShadow = true;
    group.add(pil);
  });

  let currentTopY = plinthH + mainH;
  let currentWidth = mainW;

  // 5. Tier 2+: Upper architectural setback volume
  if (tier >= 2) {
    const upperH = Math.max(0.9, (totalH - plinthH) * (tier === 2 ? 0.32 : 0.28));
    const upperW = mainW * 0.76;
    const upperShaft = new THREE.Mesh(
      new THREE.BoxGeometry(upperW, upperH, upperW),
      [facadeMat, facadeMat, accentMat, accentMat, facadeMat, facadeMat]
    );
    upperShaft.position.y = currentTopY + upperH / 2;
    upperShaft.castShadow = true;
    upperShaft.receiveShadow = true;
    group.add(upperShaft);

    // Terrace parapet collar
    const collar = new THREE.Mesh(
      new THREE.BoxGeometry(mainW + 0.12, 0.12, mainW + 0.12),
      trimMat
    );
    collar.position.y = currentTopY + 0.06;
    group.add(collar);

    currentTopY += upperH;
    currentWidth = upperW;
  }

  // 6. Tier 3+: Crown tower + rooftop mechanical penthouse
  if (tier >= 3) {
    const crownH = Math.max(0.8, totalH - currentTopY - 0.5);
    const crownW = currentWidth * 0.72;
    const crown = new THREE.Mesh(
      new THREE.BoxGeometry(crownW, crownH, crownW),
      [facadeMat, facadeMat, accentMat, accentMat, facadeMat, facadeMat]
    );
    crown.position.y = currentTopY + crownH / 2;
    crown.castShadow = true;
    group.add(crown);
    currentTopY += crownH;
    currentWidth = crownW;
  }

  // 7. Rooftop cap, HVAC / garden planters, and Tier 4 spire
  const roofRim = new THREE.Mesh(
    new THREE.BoxGeometry(currentWidth + 0.14, 0.12, currentWidth + 0.14),
    trimMat
  );
  roofRim.position.y = currentTopY + 0.06;
  roofRim.castShadow = true;
  group.add(roofRim);

  const mechBox = new THREE.Mesh(
    new THREE.BoxGeometry(currentWidth * 0.44, 0.34, currentWidth * 0.44),
    plinthMat
  );
  mechBox.position.set(-currentWidth * 0.14, currentTopY + 0.25, -currentWidth * 0.1);
  mechBox.castShadow = true;
  group.add(mechBox);

  if (tier <= 2) {
    // Cozy rooftop greenery planter
    const planter = new THREE.Mesh(
      new THREE.BoxGeometry(currentWidth * 0.4, 0.18, currentWidth * 0.25),
      new THREE.MeshStandardMaterial({ color: '#4d7c0f', roughness: 0.85 })
    );
    planter.position.set(currentWidth * 0.18, currentTopY + 0.19, currentWidth * 0.2);
    group.add(planter);
  }

  if (tier >= 4) {
    // Landmark skyscraper spire with illuminated beacon tip
    const spireBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.26, 0.45, 8),
      trimMat
    );
    spireBase.position.y = currentTopY + 0.34;
    const spireNeedle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.08, 1.55, 8),
      new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.2, metalness: 0.9 })
    );
    spireNeedle.position.y = currentTopY + 1.15;
    const beacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.09, 10, 10),
      new THREE.MeshStandardMaterial({
        color: '#fbbf24',
        emissive: new THREE.Color('#f59e0b'),
        emissiveIntensity: 1.4,
        roughness: 0.2,
      })
    );
    beacon.position.y = currentTopY + 1.95;
    group.add(spireBase, spireNeedle, beacon);
  }

  // 8. Invisible raycast proxy box (layer 1)
  const proxy = new THREE.Mesh(
    new THREE.BoxGeometry(4.1, Math.max(2.6, totalH + 0.6), 4.1),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  proxy.position.y = Math.max(2.6, totalH + 0.6) / 2;
  proxy.layers.set(1);
  proxy.userData = { taskId: plot.task.id, kind: 'building' };
  group.add(proxy);

  return group;
}

export function createConstructionBurst(worldX: number, worldZ: number): BuildingRiseEffect {
  const group = new THREE.Group();
  group.position.set(worldX, 0.14, worldZ);

  const ringMat = new THREE.MeshBasicMaterial({
    color: '#f59e0b',
    transparent: true,
    opacity: 0.9,
    side: THREE.DoubleSide,
  });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.7, 1.05, 32), ringMat);
  ring.rotation.x = -Math.PI / 2;
  group.add(ring);

  const dustMat = new THREE.MeshStandardMaterial({
    color: '#fef3c7',
    transparent: true,
    opacity: 0.75,
    roughness: 0.95,
  });
  const puffs: THREE.Mesh[] = [];
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2;
    const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(0.28, 0), dustMat);
    puff.userData = { angle };
    puff.position.set(Math.cos(angle) * 0.9, 0.2, Math.sin(angle) * 0.9);
    puffs.push(puff);
    group.add(puff);
  }

  const update = (progress: number) => {
    const eased = 1 - Math.pow(1 - progress, 3);
    const scale = 0.8 + eased * 2.4;
    ring.scale.set(scale, scale, 1);
    ringMat.opacity = Math.max(0, (1 - progress) * 0.85);

    puffs.forEach((p) => {
      const angle = p.userData.angle as number;
      const dist = 0.8 + eased * 1.8;
      p.position.set(Math.cos(angle) * dist, 0.15 + eased * 1.1, Math.sin(angle) * dist);
      const s = 1 - progress * 0.65;
      p.scale.setScalar(Math.max(0.05, s));
    });
    dustMat.opacity = Math.max(0, (1 - progress) * 0.75);
  };

  return { group, update };
}
