'use strict';
import * as THREE from 'three';
import { TAU, clamp, lerp, smoothstep, fbm, mulberry32 } from './core.js';
import { WAYPOINTS } from './data.js';
import { toonMat, addOutline, createAnimeWater, makeWaterfallMat } from './toon.js';
import { createGenshinTerrainMat, createWindGrassField, createGhibliFoliageMat } from './shaders.js';

export const WORLD_SIZE = 320;
export const WORLD_HALF = WORLD_SIZE / 2;
export const WATER_Y = 0.0;

export const STATUE = { x: 2, z: 12 };
export const CITY = { x: -58, z: -20, r: 23, h: 6.2 };
export const ISLE = { x: 46, z: -26, r: 15, h: 3.0 };
export const CRAG = { x: 84, z: 68, r: 42, h: 10.5 };
export const SNOW = { x: -24, z: -92, r: 44, h: 17.5 };
export const VOID = { x: 96, z: -92, r: 26, h: 11.5 };
export const BRIDGE_A = { x: -18, z: 6 };
export const BRIDGE_B = { x: -42, z: -10 };

export function getOuterBiome(x, z) {
  const b = fbm(x * 0.0028 + 41.2, z * 0.0028 - 17.8, 123, 3);
  const t = fbm(x * 0.0024 - 9.4, z * 0.0024 + 31.6, 211, 2);
  if (t > 0.72) return 9; // Glacial snow peaks
  if (t < 0.26) return 10; // Turquoise archipelago
  if (b > 0.66) return 7; // Golden autumn forest
  if (b < 0.32) return 8; // Sakura valley
  return 6; // Endless emerald meadow
}

export function getZone(x, z) {
  if (Math.hypot(x - VOID.x, z - VOID.z) < 34) return 5;
  if (Math.hypot(x - SNOW.x, z - SNOW.z) < 48) return 4;
  if (Math.hypot(x - CITY.x, z - CITY.z) < 28) return 1;
  if (Math.hypot(x - CRAG.x, z - CRAG.z) < 46) return 3;
  if (Math.hypot(x - ISLE.x, z - ISLE.z) < 28 || (z < -4 && z > -54 && x > -52 && x < 72)) return 2;
  if (Math.max(Math.abs(x), Math.abs(z)) > 165) return getOuterBiome(x, z);
  return 0;
}

function getOuterHeight(x, z) {
  const warpX = x + fbm(x * 0.006, z * 0.006, 81, 2) * 28;
  const warpZ = z + fbm(x * 0.006 + 7, z * 0.006 + 3, 97, 2) * 28;
  const b = getOuterBiome(x, z);
  const base = fbm(warpX * 0.009, warpZ * 0.009, 55, 4);
  const ridge = Math.abs(fbm(x * 0.014, z * 0.014, 73, 3) - 0.5) * 2.0;
  if (b === 10) return -3.2 + base * 8.6; // Turquoise archipelago islands
  if (b === 9) return 3.2 + base * 22.0 + ridge * 9.0; // Dramatic snow peaks
  if (b === 7) return 1.8 + Math.floor(base * 4.0) * 1.8 + fbm(x * 0.025, z * 0.025, 19, 2) * 2.8; // Terraced gold crag
  if (b === 8) return 1.6 + base * 10.5; // Dreamy sakura hills
  return 1.2 + base * 11.5; // Rolling emerald plains + gentle streams
}

export function getHeight(x, z) {
  const edge = Math.max(Math.abs(x), Math.abs(z));
  const outerW = smoothstep(126, 160, edge);
  if (outerW >= 0.999) return getOuterHeight(x, z);

  let h = 2.6 + (fbm(x * 0.015 + 10, z * 0.015 + 10, 5, 4) - 0.45) * 6.5;
  const ds = Math.hypot(x - STATUE.x, z - STATUE.z);
  if (ds < 22) h = lerp(3.4, h, smoothstep(8, 22, ds));
  const dSp = Math.hypot(x - 0, z - 44);
  if (dSp < 18) h = lerp(6.8, h, smoothstep(6, 18, dSp));

  const dl1 = Math.hypot((x - 10) / 56, (z + 24) / 34);
  const dl2 = Math.hypot((x + 48) / 34, (z + 18) / 30);
  const lakeD = Math.min(dl1, dl2);
  if (lakeD < 1.18) h = lerp(-3.6, h, smoothstep(0.62, 1.18, lakeD));

  const dc = Math.hypot(x - CITY.x, z - CITY.z);
  if (dc < CITY.r + 7) h = lerp(CITY.h, h, smoothstep(CITY.r - 1.5, CITY.r + 7, dc));
  const di = Math.hypot(x - ISLE.x, z - ISLE.z);
  if (di < ISLE.r + 6) h = lerp(ISLE.h, h, smoothstep(ISLE.r - 2.5, ISLE.r + 6, di));

  const dcr = Math.hypot(x - CRAG.x, z - CRAG.z);
  if (dcr < CRAG.r + 16) {
    const plat = CRAG.h + Math.floor(fbm(x * 0.04, z * 0.04, 33, 2) * 3) * 1.4;
    h = lerp(plat, h, smoothstep(CRAG.r - 14, CRAG.r + 16, dcr));
  }
  const dsn = Math.hypot(x - SNOW.x, z - SNOW.z);
  if (dsn < SNOW.r + 18) {
    const peak = SNOW.h * (1 - clamp(dsn / (SNOW.r + 12), 0, 1)) + 3.0 + (fbm(x * 0.05, z * 0.05, 71, 3) - 0.5) * 4.5;
    h = lerp(peak, h, smoothstep(SNOW.r - 12, SNOW.r + 18, dsn));
  }
  const dv = Math.hypot(x - VOID.x, z - VOID.z);
  if (dv < VOID.r + 16) h = lerp(VOID.h, h, smoothstep(VOID.r - 2, VOID.r + 16, dv));

  return outerW > 0 ? lerp(h, getOuterHeight(x, z), outerW) : h;
}

export function getBridgeY(x, z) {
  const vx = BRIDGE_B.x - BRIDGE_A.x, vz = BRIDGE_B.z - BRIDGE_A.z, len2 = vx * vx + vz * vz;
  const t = ((x - BRIDGE_A.x) * vx + (z - BRIDGE_A.z) * vz) / len2;
  if (t < -0.06 || t > 1.06) return -999;
  const px = BRIDGE_A.x + vx * t, pz = BRIDGE_A.z + vz * t;
  if (Math.hypot(x - px, z - pz) > 3.1) return -999;
  const tc = clamp(t, 0, 1);
  return lerp(getHeight(BRIDGE_A.x, BRIDGE_A.z), CITY.h, tc) + Math.sin(tc * Math.PI) * 1.4;
}
export function getWalkHeight(x, z) { return Math.max(getHeight(x, z), getBridgeY(x, z)); }

export function onRoad(x, z) {
  const seg = (ax, az, bx, bz, w) => {
    const vx = bx - ax, vz = bz - az, l2 = vx * vx + vz * vz;
    const t = clamp(((x - ax) * vx + (z - az) * vz) / l2, 0, 1);
    return Math.hypot(x - (ax + vx * t), z - (az + vz * t)) < w;
  };
  return seg(0, 44, STATUE.x, STATUE.z, 2.4) || seg(STATUE.x, STATUE.z, BRIDGE_A.x, BRIDGE_A.z, 2.3) || seg(STATUE.x, STATUE.z, 48, 38, 2.1);
}

export function buildOpenWorld(scene, tex) {
  const rng = mulberry32(7777);
  const colliders = [], windmills = [], swayTrees = [], waypoints = [], windCurrents = [], windOrbs = [];
  const chests = [], gatherNodes = [], cookingPots = [], campGroups = {}, spawns = [], npcs = [], floatingPillars = [];
  const skyIslands = [], waterfallMats = [], godRays = [], birds = [], seelies = [], butterflies = [], banners = [], lanternMats = [];
  const addCol = (x, z, r, h = 12) => colliders.push({ x, z, r, h });

  // 1) ĐỊA HÌNH 320×320 VỚI NORMAL MAP CỎ VẼ TAY + VÁCH ĐÁ PHÂN LỚP STRATA!
  const seg = 160;
  const tGeo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, seg, seg);
  tGeo.rotateX(-Math.PI / 2);
  const pos = tGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setY(i, getHeight(pos.getX(i), pos.getZ(i)));
  tGeo.computeVertexNormals();
  const nrm = tGeo.attributes.normal;
  const colors = new Float32Array(pos.count * 3);
  const col = new THREE.Color(), tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), ny = nrm.getY(i);
    const zn = getZone(x, z), n = fbm(x * 0.055, z * 0.055, 19, 3);
    const slope = smoothstep(0.91, 0.68, ny);
    if (zn === 5) col.setRGB(0.28 + n * 0.08, 0.22 + n * 0.07, 0.39 + n * 0.1);
    else if (zn === 4 || (y > 14 && z < -45)) col.setRGB(0.90 + n * 0.08, 0.95 + n * 0.05, 1.0);
    else if (zn === 3) col.setRGB(0.84 + n * 0.1, 0.64 + n * 0.1, 0.30 + n * 0.08);
    else if (zn === 1) col.setRGB(0.82 + n * 0.08, 0.79 + n * 0.06, 0.72 + n * 0.06);
    else if (y < WATER_Y + 0.92) col.setRGB(0.94 + n * 0.05, 0.86 + n * 0.06, 0.60 + n * 0.06);
    else if (onRoad(x, z)) col.setRGB(0.86 + n * 0.08, 0.76 + n * 0.07, 0.56 + n * 0.06);
    else col.setRGB(0.28 + n * 0.16, 0.66 + n * 0.16, 0.22 + n * 0.08);
    if (slope > 0.02) {
      // Vách đá ngang strata đặc trưng Genshin/Zelda!
      const band = Math.sin(y * 2.1 + n * 3.0) * 0.08 + 0.96;
      if (zn === 3) tmp.setRGB((0.76 + n * 0.1) * band, (0.48 + n * 0.08) * band, (0.26 + n * 0.06) * band);
      else if (zn === 4) tmp.setRGB((0.52 + n * 0.08) * band, (0.62 + n * 0.08) * band, (0.76 + n * 0.08) * band);
      else if (zn === 5) tmp.setRGB((0.26 + n * 0.07) * band, (0.21 + n * 0.06) * band, (0.34 + n * 0.07) * band);
      else tmp.setRGB((0.60 + n * 0.1) * band, (0.58 + n * 0.09) * band, (0.60 + n * 0.08) * band);
      col.lerp(tmp, slope * 0.94);
    }
    colors[i * 3] = col.r; colors[i * 3 + 1] = col.g; colors[i * 3 + 2] = col.b;
  }
  tGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const terrainMat = createGenshinTerrainMat(tex);
  const terrain = new THREE.Mesh(tGeo, terrainMat);
  terrain.receiveShadow = true; scene.add(terrain);

  // 2) MẶT NƯỚC PHA LÊ + THÁC NƯỚC CHẢY TỪ NÚI TUYẾT VÀO HỒ ÁNH SAO!
  const water = createAnimeWater(WORLD_SIZE, WATER_Y, getHeight); scene.add(water);
  const wfMat = makeWaterfallMat(); waterfallMats.push(wfMat);
  const wf = new THREE.Mesh(new THREE.PlaneGeometry(8.5, 19), wfMat);
  wf.position.set(-16, 7.6, -54); wf.rotation.x = -0.18; wf.rotation.y = 0.28; scene.add(wf);
  const mist = new THREE.Mesh(new THREE.RingGeometry(1.5, 6.2, 24), new THREE.MeshBasicMaterial({ color: 0xf4fcff, side: THREE.DoubleSide, transparent: true, opacity: 0.55, depthWrite: false }));
  mist.rotation.x = -Math.PI / 2; mist.position.set(-14.2, WATER_Y + 0.16, -49.2); scene.add(mist);

  // 3) VẬT LIỆU KIẾN TRÚC PHONG LĨNH (Tudor timber walls + scalloped roof tiles + normal maps!)
  const stoneW = new THREE.MeshStandardMaterial({ color: 0xf2ece0, map: tex.cityStone, normalMap: tex.cityNormal, normalScale: new THREE.Vector2(0.65, 0.65), roughness: 0.85, metalness: 0.04 });
  const roofTeal = new THREE.MeshStandardMaterial({ color: 0x2d86a8, map: tex.roofTile, normalMap: tex.roofNormal, normalScale: new THREE.Vector2(0.95, 0.95), roughness: 0.62, metalness: 0.1 });
  const roofCoral = new THREE.MeshStandardMaterial({ color: 0xc24c44, map: tex.roofTile, normalMap: tex.roofNormal, normalScale: new THREE.Vector2(0.95, 0.95), roughness: 0.64, metalness: 0.08 });
  const wallTudor = new THREE.MeshStandardMaterial({ map: tex.wallTex, roughness: 0.88, metalness: 0.02 });
  const woodM = new THREE.MeshStandardMaterial({ map: tex.barkMap, normalMap: tex.barkNormal, roughness: 0.88 });
  const goldM = new THREE.MeshStandardMaterial({ color: 0xf5cf6e, metalness: 0.88, roughness: 0.24 });

  // Cầu đá vòm lớn
  const brLen = Math.hypot(BRIDGE_B.x - BRIDGE_A.x, BRIDGE_B.z - BRIDGE_A.z);
  const brAng = Math.atan2(BRIDGE_B.x - BRIDGE_A.x, BRIDGE_B.z - BRIDGE_A.z);
  for (let i = 0; i <= 14; i++) {
    const t = i / 14;
    const bx = lerp(BRIDGE_A.x, BRIDGE_B.x, t), bz = lerp(BRIDGE_A.z, BRIDGE_B.z, t);
    const by = lerp(getHeight(BRIDGE_A.x, BRIDGE_A.z), CITY.h, t) + Math.sin(t * Math.PI) * 1.4;
    const segM = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.72, brLen / 14 + 0.55), stoneW);
    segM.position.set(bx, by - 0.3, bz); segM.rotation.y = brAng; segM.castShadow = true; segM.receiveShadow = true; scene.add(segM);
    if (i % 2 === 0) {
      [-2.65, 2.65].forEach((side) => {
        const px = bx + Math.cos(brAng) * side, pz = bz - Math.sin(brAng) * side;
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.38, 0.5), stoneW); post.position.set(px, by + 0.66, pz); post.castShadow = true; scene.add(post);
        if (i % 4 === 0 && i > 0 && i < 14) { const pier = new THREE.Mesh(new THREE.BoxGeometry(1.15, by + 4.5, 1.15), stoneW); pier.position.set(px, (by - 4.5) / 2, pz); pier.castShadow = true; scene.add(pier); }
        if (i % 4 === 2) {
          const lm = new THREE.MeshBasicMaterial({ color: 0xffe49c });
          lanternMats.push(lm);
          const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), lm); orb.position.set(px, by + 1.56, pz); scene.add(orb);
        }
        if (i % 6 === 0 && i > 0 && i < 14) {
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 3.4, 6), woodM); pole.position.set(px, by + 2.4, pz); scene.add(pole);
          const bGeo = new THREE.PlaneGeometry(0.95, 2.2, 2, 6);
          const bMat = new THREE.MeshStandardMaterial({ color: side > 0 ? 0x2b9c8c : 0xd6a43e, side: THREE.DoubleSide, roughness: 0.72 });
          const ban = new THREE.Mesh(bGeo, bMat); ban.position.set(px, by + 2.7, pz); ban.rotation.y = brAng + Math.PI / 2;
          scene.add(ban); banners.push({ mesh: ban, phase: i * 0.9 + side });
        }
      });
    }
  }

  // 4) THÀNH PHONG LĨNH (nhà Tudor, Đại Thánh Đường, 2 Cối Xay Gió!)
  const cityPlaza = new THREE.Mesh(new THREE.CylinderGeometry(CITY.r - 1.5, CITY.r + 1.5, 1.4, 36), stoneW);
  cityPlaza.position.set(CITY.x, CITY.h - 0.62, CITY.z); cityPlaza.receiveShadow = true; scene.add(cityPlaza);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU, wx = CITY.x + Math.cos(a) * (CITY.r - 1.2), wz = CITY.z + Math.sin(a) * (CITY.r - 1.2);
    if (Math.hypot(wx - BRIDGE_B.x, wz - BRIDGE_B.z) < 7.5) continue;
    const wall = new THREE.Mesh(new THREE.BoxGeometry(8.5, 4.6, 1.6), stoneW);
    wall.position.set(wx, CITY.h + 2.1, wz); wall.rotation.y = -a + Math.PI / 2; wall.castShadow = true; wall.receiveShadow = true;
    // Battlements
    [-3, -1, 1, 3].forEach((bx) => { const m = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.9, 1.75), stoneW); m.position.set(bx, 2.7, 0); wall.add(m); });
    scene.add(wall); addCol(wx, wz, 2.2, 6.2);
  }
  const makeCityHouse = (hx, hz, rotY, w, h, d, roofMat) => {
    const g = new THREE.Group(); g.position.set(hx, CITY.h, hz); g.rotation.y = rotY;
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallTudor); body.position.y = h / 2; body.castShadow = true; body.receiveShadow = true; g.add(body);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.82, h * 0.78, 4), roofMat);
    roof.position.y = h + h * 0.36; roof.rotation.y = Math.PI / 4; roof.castShadow = true; g.add(roof);
    const winM = new THREE.MeshStandardMaterial({ color: 0xffe49e, emissive: 0xffa638, emissiveIntensity: 0.75 });
    [-w * 0.25, w * 0.25].forEach((wx) => { const wn = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.25, 0.16), winM); wn.position.set(wx, h * 0.56, d / 2 + 0.05); g.add(wn); });
    scene.add(g); addCol(hx, hz, Math.max(w, d) * 0.48, h + 3);
  };
  makeCityHouse(CITY.x - 10, CITY.z + 5, 0.8, 7.2, 5.4, 5.4, roofTeal);
  makeCityHouse(CITY.x + 8, CITY.z + 8, -0.5, 6.8, 4.8, 5.2, roofCoral);
  makeCityHouse(CITY.x + 9, CITY.z - 8, -1.8, 7.0, 5.8, 5.6, roofTeal);
  makeCityHouse(CITY.x - 11, CITY.z - 9, 1.2, 6.5, 5.0, 5.0, roofCoral);

  const cathG = new THREE.Group(); cathG.position.set(CITY.x - 2, CITY.h, CITY.z - 15);
  const cBase = new THREE.Mesh(new THREE.CylinderGeometry(6.8, 7.8, 13.5, 8), stoneW); cBase.position.y = 6.75; cBase.castShadow = true; cathG.add(cBase);
  const spire = new THREE.Mesh(new THREE.ConeGeometry(7.5, 16.5, 8), roofTeal); spire.position.y = 21; spire.castShadow = true; cathG.add(spire);
  const cTrim = new THREE.Mesh(new THREE.TorusGeometry(7.0, 0.3, 8, 20), goldM); cTrim.rotation.x = Math.PI / 2; cTrim.position.y = 13.5; cathG.add(cTrim);
  const cStar = new THREE.Mesh(new THREE.OctahedronGeometry(1.15, 0), goldM); cStar.position.y = 30.2; cathG.add(cStar);
  scene.add(cathG); addCol(CITY.x - 2, CITY.z - 15, 7.2, 22);

  const makeWindmill = (wx, wz, yaw) => {
    const g = new THREE.Group(); g.position.set(wx, CITY.h, wz); g.rotation.y = yaw;
    const tw = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 2.9, 13, 8), stoneW); tw.position.y = 6.5; tw.castShadow = true; g.add(tw);
    const rf = new THREE.Mesh(new THREE.ConeGeometry(2.6, 3.2, 8), roofCoral); rf.position.y = 14.5; g.add(rf);
    const hub = new THREE.Group(); hub.position.set(0, 11.4, 2.25);
    for (let i = 0; i < 4; i++) {
      const arm = new THREE.Group(); arm.rotation.z = (i / 4) * TAU;
      const sail = new THREE.Mesh(new THREE.BoxGeometry(1.5, 6.2, 0.14), toonMat(0xfff5e0)); sail.position.y = 3.4; sail.castShadow = true; arm.add(sail);
      const beam = new THREE.Mesh(new THREE.BoxGeometry(0.24, 6.8, 0.24), woodM); beam.position.y = 3.2; arm.add(beam);
      hub.add(arm);
    }
    g.add(hub); scene.add(g); windmills.push(hub); addCol(wx, wz, 2.8, 14);
  };
  makeWindmill(CITY.x - 16, CITY.z - 2, 0.9); makeWindmill(CITY.x + 15, CITY.z + 2, -0.7);

  // 5) ĐÀI THẦN PHONG
  const stG = new THREE.Group(); stG.position.set(STATUE.x, getHeight(STATUE.x, STATUE.z), STATUE.z);
  const stBase = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 4.6, 0.72, 16), stoneW); stBase.position.y = 0.25; stBase.receiveShadow = true; stG.add(stBase);
  const stPed = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.9, 2.5, 8), stoneW); stPed.position.y = 1.65; stPed.castShadow = true; addOutline(stPed, 1.03, 0x2c4248); stG.add(stPed);
  const stCry = new THREE.Mesh(new THREE.OctahedronGeometry(1.05, 0), new THREE.MeshBasicMaterial({ color: 0x62ffe0 })); stCry.scale.set(0.75, 1.8, 0.75); stCry.position.y = 4.6; stG.add(stCry);
  const stHalo = new THREE.Mesh(new THREE.TorusGeometry(1.9, 0.12, 8, 32), new THREE.MeshBasicMaterial({ color: 0xa6ffec })); stHalo.position.y = 4.6; stG.add(stHalo);
  const stBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.72, 26, 12, 1, true), new THREE.MeshBasicMaterial({ color: 0x56f5d5, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })); stBeam.position.y = 13; stG.add(stBeam);
  scene.add(stG); addCol(STATUE.x, STATUE.z, 1.7, 6);

  // 6) ĐẢO MỘNG, VÁCH ĐÁ HOÀNG KIM, ĐỈNH BĂNG, VỰC HƯ KHÔNG & ĐẢO BAY CELESTIA!
  const iRing = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 7.8, 0.45, 20), stoneW); iRing.position.set(ISLE.x, getHeight(ISLE.x, ISLE.z) + 0.1, ISLE.z); iRing.receiveShadow = true; scene.add(iRing);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU, px = ISLE.x + Math.cos(a) * 6.2, pz = ISLE.z + Math.sin(a) * 6.2; const pil = new THREE.Mesh(new THREE.BoxGeometry(1.0, 4.8 + (i % 2) * 1.6, 1.0), stoneW); pil.position.set(px, getHeight(px, pz) + 2.3, pz); pil.castShadow = true; scene.add(pil); }
  const sandMat = new THREE.MeshStandardMaterial({ color: 0xd48e48, normalMap: tex.barkNormal, roughness: 0.88 });
  [[74, 58, 4.2, 22], [96, 54, 4.8, 28], [108, 78, 5.2, 32], [72, 84, 3.8, 19], [92, 86, 4.4, 24]].forEach(([px, pz, pr, ph]) => { const p = new THREE.Mesh(new THREE.CylinderGeometry(pr * 0.78, pr * 1.18, ph, 7), sandMat); p.position.set(px, getHeight(px, pz) + ph * 0.42, pz); p.castShadow = true; p.receiveShadow = true; scene.add(p); addCol(px, pz, pr * 0.92, ph * 0.85); });
  const iceMat = new THREE.MeshStandardMaterial({ color: 0x9ce8ff, emissive: 0x2a88c4, emissiveIntensity: 0.35, roughness: 0.18, metalness: 0.45 });
  [[-16, -86, 10], [-36, -96, 14], [-18, -108, 12], [-42, -82, 9]].forEach(([ix, iz, ih]) => { const c = new THREE.Mesh(new THREE.ConeGeometry(2.4, ih, 6), iceMat); c.position.set(ix, getHeight(ix, iz) + ih * 0.4, iz); c.rotation.set((rng() - 0.5) * 0.25, rng() * TAU, (rng() - 0.5) * 0.25); c.castShadow = true; scene.add(c); addCol(ix, iz, 2.0, ih); });

  const obsMat = new THREE.MeshStandardMaterial({ color: 0x3b2f52, normalMap: tex.cityNormal, roughness: 0.82, metalness: 0.22 });
  const vFloor = new THREE.Mesh(new THREE.CylinderGeometry(20, 22, 0.8, 32), obsMat); vFloor.position.set(VOID.x, VOID.h - 0.25, VOID.z); vFloor.receiveShadow = true; scene.add(vFloor);
  const vRing = new THREE.Mesh(new THREE.RingGeometry(11.5, 13.0, 48), new THREE.MeshBasicMaterial({ color: 0xc278ff, side: THREE.DoubleSide, transparent: true, opacity: 0.8 })); vRing.rotation.x = -Math.PI / 2; vRing.position.set(VOID.x, VOID.h + 0.2, VOID.z); scene.add(vRing);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, px = VOID.x + Math.cos(a) * 21, pz = VOID.z + Math.sin(a) * 21; const pil = new THREE.Mesh(new THREE.BoxGeometry(2.2, 11 + (i % 2) * 3, 2.2), obsMat); pil.position.set(px, VOID.h + 8 + (i % 2) * 2.5, pz); scene.add(pil); floatingPillars.push({ mesh: pil, baseY: pil.position.y, phase: i * 0.9 }); }

  // Đảo bay xa trên mây (Celestia vibe!)
  [[-120, 72, -165, 1.0], [110, 82, -180, 0.72]].forEach(([sx, sy, sz, sc]) => {
    const ig = new THREE.Group(); ig.position.set(sx, sy, sz); ig.scale.setScalar(sc);
    const base = new THREE.Mesh(new THREE.ConeGeometry(16, 22, 7), stoneW); base.rotation.x = Math.PI; ig.add(base);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(16, 15, 2, 7), toonMat(0x7be078)); top.position.y = 11.5; ig.add(top);
    const tow = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 3.6, 24, 6), stoneW); tow.position.y = 22; ig.add(tow);
    scene.add(ig); skyIslands.push(ig);
  });

  // 7) 6 ĐIỂM DỊCH CHUYỂN
  WAYPOINTS.forEach((wp) => {
    const y = wp.id === 'wp_city' ? CITY.h : getHeight(wp.x, wp.z);
    const g = new THREE.Group(); g.position.set(wp.x, y, wp.z);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.5, 0.35, 8), stoneW); base.position.y = 0.17; g.add(base);
    const pole = new THREE.Mesh(new THREE.OctahedronGeometry(0.68, 0), new THREE.MeshBasicMaterial({ color: wp.unlocked ? 0x62e8ff : 0xff5e66 })); pole.scale.set(0.6, 2.2, 0.6); pole.position.y = 2.0; addOutline(pole, 1.06, 0x1c283d); g.add(pole);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.08, 6, 24), new THREE.MeshBasicMaterial({ color: wp.unlocked ? 0x9cf7ff : 0xff8a8a, transparent: true, opacity: 0.72 })); ring.rotation.x = Math.PI / 2; ring.position.y = 0.45; g.add(ring);
    scene.add(g); waypoints.push({ ...wp, y, mesh: g, crystal: pole, ring });
  });

  // 8) 200 CÂY GHIBLI/GENSHIN GỘP THÀNH INSTANCEDMESH (~3.000 draw calls -> CHỈ ~10 DRAW CALLS, GIỮ NGUYÊN ĐẸP 100%!)
  const trunkM = new THREE.MeshStandardMaterial({ map: tex.barkMap, normalMap: tex.barkNormal, normalScale: new THREE.Vector2(0.38, 0.38), roughness: 0.94, envMapIntensity: 0.06 });
  const leafBuckets = {
    mShade: { mat: createGhibliFoliageMat(tex.leafMap, 0x48b84c, { sss: 0xe6ff88, shadow: 0x3b6e68, sway: 0.12 }), mats: [], cols: [] },
    mLit:   { mat: createGhibliFoliageMat(tex.leafMap, 0x8ce254, { sss: 0xfff89e, shadow: 0x588a5a, sway: 0.15 }), mats: [], cols: [] },
    cShade: { mat: createGhibliFoliageMat(tex.leafMap, 0xe8862e, { sss: 0xffe482, shadow: 0x8a4836, sway: 0.13 }), mats: [], cols: [] },
    cLit:   { mat: createGhibliFoliageMat(tex.leafMap, 0xffbe42, { sss: 0xfff0aa, shadow: 0xb06636, sway: 0.16 }), mats: [], cols: [] },
    sShade: { mat: createGhibliFoliageMat(tex.leafMap, 0xf4a8c6, { sss: 0xffe6f2, shadow: 0x8c6282, sway: 0.15 }), mats: [], cols: [] },
    sLit:   { mat: createGhibliFoliageMat(tex.leafMap, 0xffd2e4, { sss: 0xffffff, shadow: 0xa87696, sway: 0.17 }), mats: [], cols: [] },
    pine:   { mat: createGhibliFoliageMat(tex.pineMap, 0x2f7560, { sss: 0x9ef0b8, shadow: 0x244c54, sway: 0.08 }), mats: [], cols: [] },
    sPine:  { mat: createGhibliFoliageMat(tex.pineMap, 0xe8f4ff, { sss: 0xffffff, shadow: 0x8cb0d4, sway: 0.06 }), mats: [], cols: [] },
  };
  const cardGeo = new THREE.PlaneGeometry(4.4, 4.4);
  const trunkGeo = new THREE.CylinderGeometry(0.18, 0.36, 4.4, 7); trunkGeo.translate(0, 2.2, 0);
  const branchGeo = new THREE.CylinderGeometry(0.08, 0.15, 1.85, 5); branchGeo.translate(0, 0.92, 0);
  const trunkMats = [], branchMats = [];
  const tObj = new THREE.Object3D(), cObj = new THREE.Object3D(), tmpM = new THREE.Matrix4(), tmpC = new THREE.Color();
  const mVars = [0xffffff, 0xebf8e4, 0xd8f2e8, 0xf6fce0];
  const cVars = [0xffffff, 0xffdfa8, 0xf6c298];

  for (let placed = 0, tries = 0; placed < 200 && tries++ < 3800;) {
    const x = (rng() - 0.5) * 265, z = (rng() - 0.5) * 265, zn = getZone(x, z), y = getHeight(x, z);
    if (y < WATER_Y + 0.85 || zn === 1 || zn === 5) continue;
    if (Math.hypot(x - STATUE.x, z - STATUE.z) < 10 || Math.hypot(x - 0, z - 44) < 9 || Math.hypot(x - ISLE.x, z - ISLE.z) < 9 || getBridgeY(x, z) > -90) continue;
    if (WAYPOINTS.some((w) => Math.hypot(w.x - x, w.z - z) < 6.5)) continue;
    const sc = 0.85 + rng() * 0.72;
    const baseY = y - 0.25;
    if (zn === 4) {
      tObj.position.set(x, baseY, z); tObj.rotation.set(0, rng() * TAU, 0); tObj.scale.set(sc * 0.95, sc * 1.45, sc * 0.95); tObj.updateMatrix();
      trunkMats.push(tObj.matrix.clone());
      for (let t = 0; t < 4; t++) {
        const ty = baseY + (2.4 + t * 1.4) * sc, ts = (1.46 - t * 0.24) * sc;
        const bk = t >= 2 ? leafBuckets.sPine : leafBuckets.pine;
        for (let k = 0; k < 2; k++) {
          cObj.position.set(x, ty, z); cObj.rotation.set(0, (k / 2) * Math.PI + t * 0.6, 0); cObj.scale.setScalar(ts); cObj.updateMatrix();
          bk.mats.push(cObj.matrix.clone()); bk.cols.push(0xffffff);
        }
      }
    } else {
      const leanX = (rng() - 0.5) * 0.28, leanZ = (rng() - 0.5) * 0.28;
      tObj.position.set(x, baseY, z); tObj.rotation.set(leanZ, rng() * TAU, -leanX); tObj.scale.setScalar(sc); tObj.updateMatrix();
      trunkMats.push(tObj.matrix.clone());
      [[-0.65, 0.45], [0.65, -0.45]].forEach(([bx, bz]) => {
        cObj.position.set(x, baseY + 2.35 * sc, z); cObj.rotation.set(bz, 0, -bx); cObj.scale.setScalar(sc); cObj.updateMatrix();
        branchMats.push(cObj.matrix.clone());
      });
      const isSak = zn !== 3 && rng() < 0.16;
      const shBk = zn === 3 ? leafBuckets.cShade : isSak ? leafBuckets.sShade : leafBuckets.mShade;
      const ltBk = zn === 3 ? leafBuckets.cLit : isSak ? leafBuckets.sLit : leafBuckets.mLit;
      const tintV = zn === 3 ? cVars[(rng() * cVars.length) | 0] : isSak ? 0xffffff : mVars[(rng() * mVars.length) | 0];
      [[leanX * 1.4, 4.3, leanZ * 1.4, 1.32, false], [1.45, 3.9, 0.68, 1.0, false], [-1.4, 4.0, -0.74, 1.02, false], [-0.4, 5.4, 0.58, 1.08, true], [0.62, 5.85, -0.32, 1.0, true]].forEach(([cx, cy, cz, cs, isLit]) => {
        const bk = isLit ? ltBk : shBk;
        for (let k = 0; k < 2; k++) {
          cObj.position.set(x + cx * sc, baseY + cy * sc, z + cz * sc);
          cObj.rotation.set((rng() - 0.5) * 0.58 + (k === 1 ? 0.25 : 0), (k / 2) * Math.PI + rng() * 0.9, (rng() - 0.5) * 0.42);
          cObj.scale.setScalar(cs * sc); cObj.updateMatrix();
          bk.mats.push(cObj.matrix.clone()); bk.cols.push(tintV);
        }
      });
    }
    addCol(x, z, 0.7 * sc, 5); placed++;
  }
  const addInstBatch = (geo, mat, mats, cols = null, castSh = false) => {
    if (!mats.length) return null;
    const im = new THREE.InstancedMesh(geo, mat, mats.length);
    for (let i = 0; i < mats.length; i++) {
      im.setMatrixAt(i, mats[i]);
      if (cols) im.setColorAt(i, tmpC.setHex(cols[i]));
    }
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    im.castShadow = castSh; im.receiveShadow = false;
    scene.add(im);
    return im;
  };
  addInstBatch(trunkGeo, trunkM, trunkMats, null, true);
  addInstBatch(branchGeo, trunkM, branchMats, null, false);
  Object.values(leafBuckets).forEach((bk) => addInstBatch(cardGeo, bk.mat, bk.mats, bk.cols, false));
  void tmpM;

  // 9) BIỂN CỎ GIÓ 26.000 LÁ CONG 3D (1 DRAW CALL, BAO PHỦ VÔ TẬN QUANH NGƯỜI CHƠI!) + 780 HOA DẠI!
  const grassField = createWindGrassField(scene, WORLD_SIZE, WATER_Y, getHeight, getZone, onRoad, CITY);
  const grassInst = { get visible() { return grassField.mesh.visible; }, set visible(v) { grassField.setVisible(v); } };
  const dm = new THREE.Object3D(), gc = new THREE.Color();

  // Đàn chim trắng bay lượn trên bầu trời Hồ Ánh Sao & Thành Phong Lĩnh
  const birdGeo = new THREE.BufferGeometry();
  birdGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0.3, -0.85, 0.16, -0.25, 0, 0, -0.1, 0, 0, 0.3, 0, 0, -0.1, 0.85, 0.16, -0.25]), 3));
  const birdMat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
  for (let i = 0; i < 14; i++) {
    const bm = new THREE.Mesh(birdGeo, birdMat);
    const r = 24 + rng() * 55, ang = rng() * TAU, by = 22 + rng() * 20, spd = 0.08 + rng() * 0.08;
    scene.add(bm); birds.push({ mesh: bm, cx: -12, cz: -14, r, ang, by, spd, phase: rng() * TAU });
  }

  const flGeo = new THREE.ConeGeometry(0.22, 0.14, 5);
  const flowerInst = new THREE.InstancedMesh(flGeo, new THREE.MeshBasicMaterial({ color: 0xffffff }), 820);
  const fCols = [0xfff480, 0xffffff, 0xffa6c8, 0x8ef2ff, 0xffbc62]; let fi = 0;
  for (let t = 0; t < 2800 && fi < 820; t++) {
    const x = (rng() - 0.5) * 210, z = (rng() - 0.5) * 210, zn = getZone(x, z), y = getHeight(x, z);
    if ((zn !== 0 && zn !== 2 && zn !== 3) || y < WATER_Y + 0.95 || onRoad(x, z)) continue;
    dm.position.set(x, y + 0.36, z); dm.rotation.set(Math.PI, rng() * TAU, 0); dm.scale.setScalar(0.75 + rng() * 0.65); dm.updateMatrix();
    flowerInst.setMatrixAt(fi, dm.matrix); flowerInst.setColorAt(fi, gc.setHex(fCols[(rng() * fCols.length) | 0])); fi++;
  }
  flowerInst.count = fi; flowerInst.instanceMatrix.needsUpdate = true; if (flowerInst.instanceColor) flowerInst.instanceColor.needsUpdate = true;
  scene.add(flowerInst);

  // 10) TIA NẮNG VÀNG MỀM MẠI (Soft Radial God-Rays!)
  const makeRayMat = () => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { uColor: { value: new THREE.Color(0xfff0c0) }, uOpacity: { value: 0.08 } },
    vertexShader: `varying vec2 vUv; varying vec3 vN, vV; void main() { vUv = uv; vec4 wp = modelMatrix * vec4(position, 1.0); vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - wp.xyz); gl_Position = projectionMatrix * viewMatrix * wp; }`,
    fragmentShader: `uniform vec3 uColor; uniform float uOpacity; varying vec2 vUv; varying vec3 vN, vV; void main() { float e = pow(abs(dot(normalize(vN), normalize(vV))), 2.5); float v = smoothstep(0.0, 0.3, vUv.y) * smoothstep(1.0, 0.2, vUv.y); gl_FragColor = vec4(uColor, e * v * uOpacity); }`,
  });
  [[6, 12, 12], [-44, -14, 15], [52, -20, 12]].forEach(([rx, rz, rw]) => {
    const c = new THREE.Mesh(new THREE.ConeGeometry(rw, 58, 22, 1, true), makeRayMat());
    c.position.set(rx, 28, rz); c.rotation.z = -0.34; c.rotation.x = 0.2; scene.add(c); godRays.push(c);
  });

  // 11) Dòng gió, Phong Thần Đồng, Rương, Nồi nấu ăn (kiềng gỗ!), Thu thập, Quái & NPC
  [[16, 22, 16], [-28, 12, 16], [28, -8, 14], [58, 30, 18], [76, 48, 22], [104, 64, 24], [-18, -56, 22], [-34, -74, 20], [64, -68, 22], [16, -24, 15]].forEach(([cx, cz, h]) => {
    const y = Math.max(WATER_Y, getHeight(cx, cz)), g = new THREE.Group(); g.position.set(cx, y, cz);
    const rings = []; for (let i = 0; i < 4; i++) { const rm = new THREE.Mesh(new THREE.TorusGeometry(2.6 + i * 0.2, 0.052, 6, 32), new THREE.MeshBasicMaterial({ color: 0xc2fff2, transparent: true, opacity: 0.28, depthWrite: false, blending: THREE.AdditiveBlending })); rm.rotation.x = Math.PI / 2; rm.position.y = (i / 4) * h; g.add(rm); rings.push(rm); }
    scene.add(g); windCurrents.push({ x: cx, z: cz, y, h, r: 3.6, rings });
  });
  [[16, 22, 12], [-58, -20, 16], [-48, -10, 13], [46, -26, 9], [28, -8, 12], [68, 42, 16], [84, 68, 20], [96, 54, 29], [-24, -92, 23], [-36, -96, 26], [64, -68, 20], [96, -92, 17]].forEach(([ox, oz, oy]) => {
    const g = new THREE.Group(); g.position.set(ox, Math.max(oy, getHeight(ox, oz) + 2.8), oz);
    g.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.65, 0), new THREE.MeshBasicMaterial({ color: 0x7effe0 })));
    const halo = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.08, 6, 20), new THREE.MeshBasicMaterial({ color: 0xffffff })); g.add(halo);
    scene.add(g); windOrbs.push({ x: ox, y: g.position.y, z: oz, mesh: g, halo, taken: false });
  });
  const makeChest = (cx, cz, rar, campId = null) => {
    const y = Math.hypot(cx - CITY.x, cz - CITY.z) < CITY.r - 2 ? CITY.h : getHeight(cx, cz), g = new THREE.Group(); g.position.set(cx, y, cz);
    const colHex = rar === 3 ? 0xffd25a : rar === 2 ? 0x62d4ff : rar === 1 ? 0x9cf08e : 0xb88652;
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.78, 0.96), woodM); body.position.y = 0.39; body.castShadow = true; g.add(body);
    const piv = new THREE.Group(); piv.position.set(0, 0.78, -0.48);
    const lid = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.42, 1.0), new THREE.MeshStandardMaterial({ color: colHex, metalness: 0.45, roughness: 0.35 })); lid.position.set(0, 0.21, 0.48); lid.castShadow = true; piv.add(lid); g.add(piv);
    let seal = null; if (campId) { seal = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.14, 6, 24), new THREE.MeshBasicMaterial({ color: 0xff4652 })); seal.rotation.x = Math.PI / 2; seal.position.y = 0.75; g.add(seal); }
    scene.add(g); chests.push({ x: cx, y, z: cz, rar, campId, sealed: !!campId, open: false, openAnim: 0, mesh: g, lidPivot: piv, seal });
  };
  makeChest(-52, -24, 2); makeChest(46, -26, 2, 'camp_isle'); makeChest(22, 32, 0, 'camp_meadow'); makeChest(-22, 26, 1); makeChest(36, 24, 1); makeChest(72, 62, 2, 'camp_crag'); makeChest(96, 76, 3);
  makeChest(-18, -76, 2, 'camp_snow'); makeChest(-34, -104, 3); makeChest(78, -76, 2); makeChest(110, -82, 3); makeChest(8, -2, 0); makeChest(-64, -36, 1); makeChest(56, 52, 1);

  [[CITY.x + 2, CITY.z + 2], [8, 22], [-20, -88]].forEach(([px, pz]) => {
    const y = Math.hypot(px - CITY.x, pz - CITY.z) < CITY.r - 2 ? CITY.h : getHeight(px, pz), g = new THREE.Group(); g.position.set(px, y, pz);
    const pot = new THREE.Mesh(new THREE.SphereGeometry(0.75, 10, 8, 0, TAU, Math.PI * 0.42, Math.PI * 0.58), toonMat(0x464e64)); pot.position.y = 0.92; g.add(pot);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.09, 6, 14), toonMat(0x6c758c)); rim.rotation.x = Math.PI / 2; rim.position.y = 1.1; g.add(rim);
    const broth = new THREE.Mesh(new THREE.CircleGeometry(0.66, 12), new THREE.MeshBasicMaterial({ color: 0xffb852 })); broth.rotation.x = -Math.PI / 2; broth.position.y = 1.06; g.add(broth);
    [-0.95, 0.95].forEach((sx) => { const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 2.0, 5), woodM); leg.position.set(sx, 0.9, 0); leg.rotation.z = sx > 0 ? 0.36 : -0.36; g.add(leg); });
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.5, 5), woodM); bar.rotation.z = Math.PI / 2; bar.position.y = 1.8; g.add(bar);
    g.add(Object.assign(new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.85, 6), new THREE.MeshBasicMaterial({ color: 0xff8032 })), {}));
    g.children[g.children.length - 1].position.y = 0.35;
    scene.add(g); cookingPots.push({ x: px, y, z: pz, mesh: g });
  });

  const gDefs = [{ id: 'sweet_flower', col: 0xffe066 }, { id: 'mint', col: 0x62ffd0 }, { id: 'sunset_fruit', col: 0xff8c52 }, { id: 'crystal_ore', col: 0x6ee4ff }];
  for (let i = 0, tr = 0; i < 36 && tr++ < 900;) {
    const x = (rng() - 0.5) * 230, z = (rng() - 0.5) * 230, zn = getZone(x, z), y = getHeight(x, z);
    if (y < WATER_Y + 0.9 || zn === 1 || zn === 5) continue;
    const def = (zn === 3 || zn === 4) && rng() < 0.5 ? gDefs[3] : gDefs[(rng() * 3) | 0];
    const m = new THREE.Mesh(new THREE.OctahedronGeometry(def.id === 'crystal_ore' ? 0.52 : 0.34, 0), new THREE.MeshBasicMaterial({ color: def.col }));
    m.position.set(x, y + 0.55, z); scene.add(m); gatherNodes.push({ id: def.id, x, y, z, mesh: m, taken: false, respawn: 0 }); i++;
  }

  const addSp = (type, x, z, campId = null) => { if (getHeight(x, z) < WATER_Y + 0.2 && type !== 'slime_hydro') return; spawns.push({ type, x, z, campId }); if (campId) campGroups[campId] = (campGroups[campId] || 0) + 1; };
  addSp('slime_anemo', 18, 30, 'camp_meadow'); addSp('slime_anemo', 24, 34, 'camp_meadow'); addSp('slime_pyro', 22, 28, 'camp_meadow');
  addSp('hilichurl', -16, 28); addSp('hili_archer', -20, 32); addSp('slime_hydro', -6, 0); addSp('slime_hydro', 2, -6);
  addSp('hilichurl', 42, -22, 'camp_isle'); addSp('hili_archer', 50, -28, 'camp_isle'); addSp('slime_hydro', 46, -18, 'camp_isle');
  addSp('hilichurl', 68, 58, 'camp_crag'); addSp('mitachurl', 74, 62, 'camp_crag'); addSp('slime_electro', 66, 66, 'camp_crag'); addSp('slime_electro', 86, 54); addSp('ruin_guard', 92, 74);
  addSp('slime_cryo', -14, -74, 'camp_snow'); addSp('abyss_mage', -20, -78, 'camp_snow'); addSp('hili_archer', -24, -74, 'camp_snow'); addSp('ruin_guard', -34, -98);
  addSp('boss', VOID.x, VOID.z - 2);

  npcs.push({ id: 'aria', name: 'Học Giả Aria', x: CITY.x - 2, z: CITY.z - 5, y: CITY.h });
  npcs.push({ id: 'chef', name: 'Đầu Bếp Lynn', x: CITY.x + 5, z: CITY.z + 2, y: CITY.h });

  const mapRes = 256, mapCanvas = document.createElement('canvas'); mapCanvas.width = mapRes; mapCanvas.height = mapRes;
  const mg = mapCanvas.getContext('2d');
  for (let py = 0; py < mapRes; py++) for (let px = 0; px < mapRes; px++) {
    const x = (px / mapRes) * WORLD_SIZE - WORLD_HALF, z = (py / mapRes) * WORLD_SIZE - WORLD_HALF, h = getHeight(x, z), zn = getZone(x, z);
    let c = '#6fc76b';
    if (h < WATER_Y) c = '#359bd6'; else if (zn === 1) c = '#e8e0cc'; else if (zn === 5) c = '#5a4970';
    else if (zn === 4 || (h > 14 && z < -45)) c = '#e6f2fa'; else if (zn === 3) c = '#dea962'; else if (h < WATER_Y + 0.9) c = '#f0dfa6';
    mg.fillStyle = c; mg.fillRect(px, py, 1, 1);
  }
  const mapFog = document.createElement('canvas'); mapFog.width = mapRes; mapFog.height = mapRes;
  const mfg = mapFog.getContext('2d'); mfg.fillStyle = 'rgba(20,28,44,0.68)'; mfg.fillRect(0, 0, mapRes, mapRes);

  const pCount = 260, pGeo = new THREE.BufferGeometry(), pPos = new Float32Array(pCount * 3), pCol = new Float32Array(pCount * 3);
  for (let i = 0; i < pCount; i++) { pPos[i * 3] = (rng() - 0.5) * 140; pPos[i * 3 + 1] = 2 + rng() * 18; pPos[i * 3 + 2] = (rng() - 0.5) * 140; pCol[i * 3] = 1; pCol[i * 3 + 1] = 0.96; pCol[i * 3 + 2] = 0.85; }
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3)); pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
  const ambientPts = new THREE.Points(pGeo, new THREE.PointsMaterial({ size: 0.28, map: tex.petalTex, transparent: true, opacity: 0.62, depthWrite: false, vertexColors: true }));
  scene.add(ambientPts);

  // 12) TIÊN LINH DẪN ĐƯỜNG (Seelies) & ĐÀI TIÊN LINH — đặc sản khám phá thế giới mở kiểu Genshin!
  [
    { id: 'seelie_1', sx: 7, sz: 31, gx: 4, gz: 18, col: 0x6efce8 },
    { id: 'seelie_2', sx: -12, sz: 20, gx: -20, gz: 10, col: 0x74e8ff },
    { id: 'seelie_3', sx: 28, sz: 22, gx: 38, gz: 14, col: 0xffe07a },
    { id: 'seelie_4', sx: 36, sz: -18, gx: 46, gz: -22, col: 0x6efce8 },
    { id: 'seelie_5', sx: -46, sz: -14, gx: -54, gz: -18, col: 0x74e8ff },
  ].forEach((sd, idx) => {
    const sy = getHeight(sd.sx, sd.sz) + 1.85, gy = getHeight(sd.gx, sd.gz);
    // Đài Tiên Linh bằng đá cổ
    const court = new THREE.Group(); court.position.set(sd.gx, gy, sd.gz);
    const cBase = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.95, 1.35, 8), stoneW); cBase.position.y = 0.68; court.add(cBase);
    const cCup = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.12, 6, 16), stoneW); cCup.rotation.x = Math.PI / 2; cCup.position.y = 1.4; court.add(cCup);
    const cFlame = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), new THREE.MeshBasicMaterial({ color: sd.col, transparent: true, opacity: 0.9 }));
    cFlame.position.y = 1.85; cFlame.visible = false; court.add(cFlame);
    scene.add(court);
    // Tiên Linh phát sáng bay lượn với 2 dải hào quang xoay quanh
    const sg = new THREE.Group(); sg.position.set(sd.sx, sy, sd.sz);
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    const halo = new THREE.Mesh(new THREE.SphereGeometry(0.54, 12, 10), new THREE.MeshBasicMaterial({ color: sd.col, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.64, 0.045, 6, 20), new THREE.MeshBasicMaterial({ color: sd.col, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending }));
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.24, 1.15, 7), new THREE.MeshBasicMaterial({ color: sd.col, transparent: true, opacity: 0.62, blending: THREE.AdditiveBlending, depthWrite: false }));
    tail.position.y = -0.68; tail.rotation.x = Math.PI;
    sg.add(body, halo, ring, tail); scene.add(sg);
    seelies.push({ id: sd.id, x: sd.sx, y: sy, z: sd.sz, gx: sd.gx, gy: gy + 1.9, gz: sd.gz, col: sd.col, mesh: sg, ring, flame: cFlame, guiding: false, done: false, phase: idx * 1.3 });
  });

  // 13) 32 BƯỚM PHÁT SÁNG & ĐOM ĐÓM BAY RẬP RỜN TRÊN THẢO NGUYÊN!
  const bfCols = [0xfff08a, 0x8ef8ff, 0xffb2d8, 0xb8ff98, 0xd8b4ff];
  for (let i = 0; i < 32; i++) {
    const bx = (rng() - 0.5) * 90, bz = 44 + (rng() - 0.5) * 90, by = Math.max(WATER_Y + 1.2, getHeight(bx, bz) + 1.2 + rng() * 2.2);
    const colH = bfCols[i % bfCols.length];
    const bMat = new THREE.MeshBasicMaterial({ color: colH, side: THREE.DoubleSide, transparent: true, opacity: 0.92 });
    const bg = new THREE.Group(); bg.position.set(bx, by, bz);
    const wGeo = new THREE.CircleGeometry(0.18, 5);
    const wL = new THREE.Mesh(wGeo, bMat); wL.position.x = -0.14;
    const wR = new THREE.Mesh(wGeo, bMat); wR.position.x = 0.14;
    bg.add(wL, wR); scene.add(bg);
    butterflies.push({ mesh: bg, wL, wR, cx: bx, cy: by, cz: bz, r: 2.2 + rng() * 4.0, spd: 0.6 + rng() * 0.9, phase: rng() * TAU });
  }

  // 14) DÃY NÚI MỜ CHÂN TRỜI TẠO CHIỀU SÂU HÙNG VĨ!
  const mtMat = new THREE.MeshBasicMaterial({ color: 0x7ab4e0, transparent: true, opacity: 0.42, fog: true });
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * TAU, mr = 240 + (i % 3) * 32, mh = 55 + (i % 4) * 26, mw = 48 + (i % 3) * 18;
    const pk = new THREE.Mesh(new THREE.ConeGeometry(mw, mh, 5), mtMat);
    pk.position.set(Math.cos(a) * mr, mh * 0.32 - 8, Math.sin(a) * mr);
    pk.rotation.y = i * 1.1; scene.add(pk);
  }

  return {
    terrain, terrainMat, water, grassInst, grassField, flowerInst, ambientPts, vRing, stCry, stHalo,
    colliders, windmills, swayTrees, waypoints, windCurrents, windOrbs, chests,
    gatherNodes, cookingPots, campGroups, spawns, npcs, floatingPillars,
    skyIslands, waterfallMats, godRays, birds, seelies, butterflies, banners, lanternMats, mapCanvas, mapFog, mapRes,
  };
}

export function revealArea(world, x, z, radiusM = 48) {
  const mr = world.mapRes, r = (radiusM / WORLD_SIZE) * mr;
  const cx = ((x + WORLD_HALF) / WORLD_SIZE) * mr, cz = ((z + WORLD_HALF) / WORLD_SIZE) * mr;
  const g = world.mapFog.getContext('2d');
  g.save(); g.globalCompositeOperation = 'destination-out';
  const gr = g.createRadialGradient(cx, cz, r * 0.45, cx, cz, r);
  gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.beginPath(); g.arc(cx, cz, r, 0, TAU); g.fill(); g.restore();
}
