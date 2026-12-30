'use strict';
import * as THREE from 'three';
import { TAU, clamp, lerp, smoothstep, fbm, hash2, mulberry32 } from './core.js';
import { WAYPOINTS } from './data.js';
import { toonMat, addOutline, createAnimeWater } from './toon.js';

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

export function getZone(x, z) {
  if (Math.hypot(x - VOID.x, z - VOID.z) < 34) return 5;
  if (Math.hypot(x - SNOW.x, z - SNOW.z) < 48) return 4;
  if (Math.hypot(x - CITY.x, z - CITY.z) < 28) return 1;
  if (Math.hypot(x - CRAG.x, z - CRAG.z) < 46) return 3;
  if (Math.hypot(x - ISLE.x, z - ISLE.z) < 28 || (z < -4 && z > -54 && x > -52 && x < 72)) return 2;
  return 0;
}

export function getHeight(x, z) {
  // nền thảo nguyên đồi cỏ uốn lượn mềm mại kiểu Genshin
  let h = 2.6 + (fbm(x * 0.015 + 10, z * 0.015 + 10, 5, 4) - 0.45) * 6.5;

  // Điểm spawn & Đài Thần Phong: đồi ngắm cảnh thoai thoải
  const ds = Math.hypot(x - STATUE.x, z - STATUE.z);
  if (ds < 22) h = lerp(3.4, h, smoothstep(8, 22, ds));
  const dSp = Math.hypot(x - 0, z - 44);
  if (dSp < 18) h = lerp(6.8, h, smoothstep(6, 18, dSp));

  // Hồ Ánh Sao lớn bao quanh Đảo Mộng và chân Thành Phong Lĩnh
  const dl1 = Math.hypot((x - 10) / 56, (z + 24) / 34);
  const dl2 = Math.hypot((x + 48) / 34, (z + 18) / 30);
  const lakeD = Math.min(dl1, dl2);
  if (lakeD < 1.18) h = lerp(-3.6, h, smoothstep(0.62, 1.18, lakeD));

  // Nền Thành Phong Lĩnh cao ráo trên đảo
  const dc = Math.hypot(x - CITY.x, z - CITY.z);
  if (dc < CITY.r + 7) h = lerp(CITY.h, h, smoothstep(CITY.r - 1.5, CITY.r + 7, dc));

  // Đảo Mộng giữa hồ
  const di = Math.hypot(x - ISLE.x, z - ISLE.z);
  if (di < ISLE.r + 6) h = lerp(ISLE.h, h, smoothstep(ISLE.r - 2.5, ISLE.r + 6, di));

  // Vách Đá Hoàng Kim (cao nguyên đá cam kiểu Liyue)
  const dcr = Math.hypot(x - CRAG.x, z - CRAG.z);
  if (dcr < CRAG.r + 16) {
    const plat = CRAG.h + Math.floor(fbm(x * 0.04, z * 0.04, 33, 2) * 3) * 1.4;
    h = lerp(plat, h, smoothstep(CRAG.r - 14, CRAG.r + 16, dcr));
  }

  // Đỉnh Băng Giá (núi tuyết cao phía Bắc)
  const dsn = Math.hypot(x - SNOW.x, z - SNOW.z);
  if (dsn < SNOW.r + 18) {
    const peak = SNOW.h * (1 - clamp(dsn / (SNOW.r + 12), 0, 1)) + 3.0 + (fbm(x * 0.05, z * 0.05, 71, 3) - 0.5) * 4.5;
    h = lerp(peak, h, smoothstep(SNOW.r - 12, SNOW.r + 18, dsn));
  }

  // Vực Hư Không (cao nguyên đấu trường Boss bằng phẳng)
  const dv = Math.hypot(x - VOID.x, z - VOID.z);
  if (dv < VOID.r + 16) h = lerp(VOID.h, h, smoothstep(VOID.r - 2, VOID.r + 16, dv));

  // Bờ biển / dãy núi nhấp nhô tự nhiên bao quanh thế giới mở (tránh tường ngang bằng phẳng!)
  const edge = Math.max(Math.abs(x), Math.abs(z));
  if (edge > 122) {
    const t = clamp((edge - 122) / 34, 0, 1);
    const peaks = 0.45 + fbm(x * 0.028 + 3, z * 0.028 + 7, 99, 3) * 1.35;
    h += t * t * 28 * peaks;
  }
  return h;
}

/* Kiểm tra cầu đá vòm lớn nối Thảo Nguyên -> Thành Phong Lĩnh */
export function getBridgeY(x, z) {
  const vx = BRIDGE_B.x - BRIDGE_A.x, vz = BRIDGE_B.z - BRIDGE_A.z;
  const len2 = vx * vx + vz * vz;
  const t = ((x - BRIDGE_A.x) * vx + (z - BRIDGE_A.z) * vz) / len2;
  if (t < -0.06 || t > 1.06) return -999;
  const px = BRIDGE_A.x + vx * t, pz = BRIDGE_A.z + vz * t;
  if (Math.hypot(x - px, z - pz) > 3.1) return -999;
  const tc = clamp(t, 0, 1);
  return lerp(getHeight(BRIDGE_A.x, BRIDGE_A.z), CITY.h, tc) + Math.sin(tc * Math.PI) * 1.4;
}

export function getWalkHeight(x, z) {
  return Math.max(getHeight(x, z), getBridgeY(x, z));
}

export function buildOpenWorld(scene, tex) {
  const rng = mulberry32(7777);
  const colliders = [];
  const windmills = [];
  const swayTrees = [];
  const waypoints = [];
  const windCurrents = [];
  const windOrbs = [];
  const chests = [];
  const gatherNodes = [];
  const cookingPots = [];
  const campGroups = {};
  const spawns = [];
  const npcs = [];
  const floatingPillars = [];
  const addCol = (x, z, r, h = 12) => colliders.push({ x, z, r, h });

  // 1) ĐỊA HÌNH ANIME 320x320 (tô màu tươi sáng kiểu Teyvat + vách đá strata vàng/trắng/tím)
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
    const zn = getZone(x, z), n = fbm(x * 0.05, z * 0.05, 19, 3);
    const slope = smoothstep(0.9, 0.68, ny);
    if (zn === 5) col.setRGB(0.32 + n * 0.08, 0.25 + n * 0.07, 0.42 + n * 0.1);
    else if (zn === 4 || (y > 14 && z < -45)) col.setRGB(0.88 + n * 0.1, 0.94 + n * 0.06, 1.0);
    else if (zn === 3) col.setRGB(0.84 + n * 0.1, 0.67 + n * 0.1, 0.36 + n * 0.08);
    else if (zn === 1) col.setRGB(0.82 + n * 0.08, 0.8 + n * 0.06, 0.72 + n * 0.06);
    else if (y < WATER_Y + 0.95) col.setRGB(0.92 + n * 0.06, 0.85 + n * 0.07, 0.64 + n * 0.06); // bãi cát vàng
    else col.setRGB(0.29 + n * 0.14, 0.69 + n * 0.14, 0.23 + n * 0.08); // cỏ xanh ngọc tươi rực kiểu Genshin!

    // sườn dốc -> vách đá phân lớp màu sáng
    if (slope > 0.02) {
      if (zn === 3) tmp.setRGB(0.76 + n * 0.12, 0.50 + n * 0.08, 0.28 + n * 0.06); // đá sa thạch vàng Liyue
      else if (zn === 4) tmp.setRGB(0.55 + n * 0.1, 0.64 + n * 0.1, 0.76 + n * 0.08);
      else if (zn === 5) tmp.setRGB(0.28 + n * 0.08, 0.24 + n * 0.06, 0.35 + n * 0.08);
      else tmp.setRGB(0.62 + n * 0.1, 0.61 + n * 0.09, 0.64 + n * 0.08);
      col.lerp(tmp, slope * 0.9);
    }
    colors[i * 3] = col.r; colors[i * 3 + 1] = col.g; colors[i * 3 + 2] = col.b;
  }
  tGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const terrain = new THREE.Mesh(tGeo, toonMat(0xffffff, { vertexColors: true, map: tex.grassDetail }));
  terrain.receiveShadow = true;
  scene.add(terrain);

  // 2) MẶT NƯỚC PHA LÊ ANIME (Voronoi Caustics + Bọt trắng bám sát bờ!)
  const water = createAnimeWater(WORLD_SIZE, WATER_Y, getHeight);
  scene.add(water);

  // 3) CẦU ĐÁ VÒM LỚN NỐI THẢO NGUYÊN -> THÀNH PHONG LĨNH
  const stoneW = toonMat(0xede8dc, { map: tex.cityStone });
  const roofTeal = toonMat(0x2f7f9e, { map: tex.roofTile });
  const roofCoral = toonMat(0xb84c45, { map: tex.roofTile });
  const woodM = toonMat(0x8c623d);
  const brLen = Math.hypot(BRIDGE_B.x - BRIDGE_A.x, BRIDGE_B.z - BRIDGE_A.z);
  const brAng = Math.atan2(BRIDGE_B.x - BRIDGE_A.x, BRIDGE_B.z - BRIDGE_A.z);
  const brSteps = 14;
  for (let i = 0; i <= brSteps; i++) {
    const t = i / brSteps;
    const bx = lerp(BRIDGE_A.x, BRIDGE_B.x, t), bz = lerp(BRIDGE_A.z, BRIDGE_B.z, t);
    const by = lerp(getHeight(BRIDGE_A.x, BRIDGE_A.z), CITY.h, t) + Math.sin(t * Math.PI) * 1.4;
    const segM = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.7, brLen / brSteps + 0.55), stoneW);
    segM.position.set(bx, by - 0.3, bz); segM.rotation.y = brAng; segM.castShadow = true; segM.receiveShadow = true; scene.add(segM);
    if (i % 2 === 0) {
      [-2.65, 2.65].forEach((side) => {
        const px = bx + Math.cos(brAng) * side, pz = bz - Math.sin(brAng) * side;
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.35, 0.5), stoneW);
        post.position.set(px, by + 0.65, pz); post.castShadow = true; scene.add(post);
        if (i % 4 === 0 && i > 0 && i < brSteps) {
          const pier = new THREE.Mesh(new THREE.BoxGeometry(1.1, by + 4.5, 1.1), stoneW);
          pier.position.set(px, (by - 4.5) / 2, pz); pier.castShadow = true; scene.add(pier);
        }
        if (i % 4 === 2) {
          const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), new THREE.MeshBasicMaterial({ color: 0xffe69c }));
          orb.position.set(px, by + 1.5, pz); scene.add(orb);
        }
      });
    }
  }

  // 4) THÀNH PHONG LĨNH (Windhaven City — tường thành trắng kem, đại thánh đường, 2 cối xay gió quay!)
  const cityPlaza = new THREE.Mesh(new THREE.CylinderGeometry(CITY.r - 1.5, CITY.r + 1.5, 1.4, 32), stoneW);
  cityPlaza.position.set(CITY.x, CITY.h - 0.62, CITY.z); cityPlaza.receiveShadow = true; scene.add(cityPlaza);
  // Tường thành vòng quanh (để hở cổng phía cầu!)
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU;
    const wx = CITY.x + Math.cos(a) * (CITY.r - 1.2), wz = CITY.z + Math.sin(a) * (CITY.r - 1.2);
    if (Math.hypot(wx - BRIDGE_B.x, wz - BRIDGE_B.z) < 7.5) continue;
    const wall = new THREE.Mesh(new THREE.BoxGeometry(8.5, 4.6, 1.6), stoneW);
    wall.position.set(wx, CITY.h + 2.1, wz); wall.rotation.y = -a + Math.PI / 2; wall.castShadow = true; wall.receiveShadow = true;
    scene.add(wall); addCol(wx, wz, 2.2, 6.2);
  }
  // Nhà kiểu Mondstadt + mái ngói xanh/đỏ
  const makeCityHouse = (hx, hz, rotY, w, h, d, roofMat) => {
    const g = new THREE.Group(); g.position.set(hx, CITY.h, hz); g.rotation.y = rotY;
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), toonMat(0xf7f2e8));
    body.position.y = h / 2; body.castShadow = true; body.receiveShadow = true; addOutline(body, 1.03, 0x3b3545); g.add(body);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.78, h * 0.75, 4), roofMat);
    roof.position.y = h + h * 0.36; roof.rotation.y = Math.PI / 4; roof.castShadow = true; addOutline(roof, 1.03, 0x263245); g.add(roof);
    const winM = new THREE.MeshBasicMaterial({ color: 0xffe49e });
    [-w * 0.25, w * 0.25].forEach((wx) => {
      const wn = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.15, 0.14), winM); wn.position.set(wx, h * 0.56, d / 2 + 0.05); g.add(wn);
    });
    scene.add(g); addCol(hx, hz, Math.max(w, d) * 0.48, h + 3);
  };
  makeCityHouse(CITY.x - 10, CITY.z + 5, 0.8, 7.2, 5.4, 5.4, roofTeal);
  makeCityHouse(CITY.x + 8, CITY.z + 8, -0.5, 6.8, 4.8, 5.2, roofCoral);
  makeCityHouse(CITY.x + 9, CITY.z - 8, -1.8, 7.0, 5.8, 5.6, roofTeal);
  makeCityHouse(CITY.x - 11, CITY.z - 9, 1.2, 6.5, 5.0, 5.0, roofCoral);

  // Đại Thánh Đường vươn cao (nhìn thấy từ khắp bản đồ!)
  const cathG = new THREE.Group(); cathG.position.set(CITY.x - 2, CITY.h, CITY.z - 15);
  const cBase = new THREE.Mesh(new THREE.CylinderGeometry(6.8, 7.6, 13, 8), stoneW);
  cBase.position.y = 6.5; cBase.castShadow = true; addOutline(cBase, 1.025, 0x353b4d); cathG.add(cBase);
  const spire = new THREE.Mesh(new THREE.ConeGeometry(7.2, 16, 8), roofTeal);
  spire.position.y = 20.5; spire.castShadow = true; addOutline(spire, 1.025, 0x203547); cathG.add(spire);
  const cStar = new THREE.Mesh(new THREE.OctahedronGeometry(1.1, 0), new THREE.MeshBasicMaterial({ color: 0xffe484 }));
  cStar.position.y = 29.5; cathG.add(cStar);
  scene.add(cathG); addCol(CITY.x - 2, CITY.z - 15, 7.2, 22);

  // 2 Cối Xay Gió quay liên tục
  const makeWindmill = (wx, wz, yaw) => {
    const g = new THREE.Group(); g.position.set(wx, CITY.h, wz); g.rotation.y = yaw;
    const tw = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 2.9, 13, 8), stoneW); tw.position.y = 6.5; tw.castShadow = true; addOutline(tw, 1.03, 0x3a323e); g.add(tw);
    const rf = new THREE.Mesh(new THREE.ConeGeometry(2.5, 3.2, 8), roofCoral); rf.position.y = 14.5; g.add(rf);
    const hub = new THREE.Group(); hub.position.set(0, 11.4, 2.25);
    for (let i = 0; i < 4; i++) {
      const arm = new THREE.Group(); arm.rotation.z = (i / 4) * TAU;
      const sail = new THREE.Mesh(new THREE.BoxGeometry(1.5, 6.2, 0.14), toonMat(0xfff5e0)); sail.position.y = 3.4; sail.castShadow = true; arm.add(sail);
      const beam = new THREE.Mesh(new THREE.BoxGeometry(0.24, 6.8, 0.24), woodM); beam.position.y = 3.2; arm.add(beam);
      hub.add(arm);
    }
    g.add(hub); scene.add(g); windmills.push(hub); addCol(wx, wz, 2.8, 14);
  };
  makeWindmill(CITY.x - 16, CITY.z - 2, 0.9);
  makeWindmill(CITY.x + 15, CITY.z + 2, -0.7);

  // 5) ĐÀI THẦN PHONG (Anemo Statue of the Seven — chữa lành cả đội & nâng max Stamina!)
  const stG = new THREE.Group(); stG.position.set(STATUE.x, getHeight(STATUE.x, STATUE.z), STATUE.z);
  const stBase = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 4.4, 0.7, 12), stoneW); stBase.position.y = 0.25; stBase.receiveShadow = true; stG.add(stBase);
  const stPed = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.8, 2.4, 8), stoneW); stPed.position.y = 1.6; stPed.castShadow = true; addOutline(stPed, 1.04, 0x2c4248); stG.add(stPed);
  const stCry = new THREE.Mesh(new THREE.OctahedronGeometry(1.05, 0), new THREE.MeshBasicMaterial({ color: 0x62ffe0 }));
  stCry.scale.set(0.75, 1.8, 0.75); stCry.position.y = 4.6; stG.add(stCry);
  const stHalo = new THREE.Mesh(new THREE.TorusGeometry(1.85, 0.12, 8, 32), new THREE.MeshBasicMaterial({ color: 0x9efce9 }));
  stHalo.position.y = 4.6; stG.add(stHalo);
  const stBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.72, 24, 12, 1, true), new THREE.MeshBasicMaterial({ color: 0x56f5d5, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
  stBeam.position.y = 12; stG.add(stBeam);
  scene.add(stG); addCol(STATUE.x, STATUE.z, 1.7, 6);

  // 6) ĐẢO MỘNG GIỮA HỒ ÁNH SAO (Whispering Isle)
  const iRing = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 7.8, 0.45, 20), stoneW);
  iRing.position.set(ISLE.x, getHeight(ISLE.x, ISLE.z) + 0.1, ISLE.z); iRing.receiveShadow = true; scene.add(iRing);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU, px = ISLE.x + Math.cos(a) * 6.2, pz = ISLE.z + Math.sin(a) * 6.2;
    const pil = new THREE.Mesh(new THREE.BoxGeometry(1.0, 4.6 + (i % 2) * 1.6, 1.0), stoneW);
    pil.position.set(px, getHeight(px, pz) + 2.2, pz); pil.castShadow = true; addOutline(pil, 1.04, 0x3b4859); scene.add(pil);
  }

  // 7) VÁCH ĐÁ HOÀNG KIM (Trụ đá sa thạch cao kiểu Liyue — có thể leo lên!)
  const sandMat = toonMat(0xcf8c4a);
  [[74, 58, 4.2, 22], [96, 54, 4.8, 28], [108, 78, 5.2, 32], [72, 84, 3.8, 19], [92, 86, 4.4, 24]].forEach(([px, pz, pr, ph]) => {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(pr * 0.78, pr * 1.15, ph, 7), sandMat);
    const by = getHeight(px, pz);
    p.position.set(px, by + ph * 0.42, pz); p.castShadow = true; p.receiveShadow = true; addOutline(p, 1.03, 0x52341c);
    scene.add(p); addCol(px, pz, pr * 0.92, ph * 0.85);
  });

  // 8) ĐỈNH BĂNG GIÁ (Cột tinh thể băng phát sáng trên núi tuyết)
  const iceMat = toonMat(0x9ce8ff, { em: 0x2a88c4, ei: 0.35 });
  [[-16, -86, 10], [-36, -96, 14], [-18, -108, 12], [-42, -82, 9]].forEach(([ix, iz, ih]) => {
    const c = new THREE.Mesh(new THREE.ConeGeometry(2.4, ih, 6), iceMat);
    c.position.set(ix, getHeight(ix, iz) + ih * 0.4, iz); c.rotation.set((rng() - 0.5) * 0.25, rng() * TAU, (rng() - 0.5) * 0.25);
    c.castShadow = true; scene.add(c); addCol(ix, iz, 2.0, ih);
  });

  // 9) VỰC HƯ KHÔNG (Đấu trường Cổ Long + Cột rune bay lơ lửng!)
  const obsMat = toonMat(0x3a2f4d);
  const vFloor = new THREE.Mesh(new THREE.CylinderGeometry(20, 22, 0.8, 32), obsMat);
  vFloor.position.set(VOID.x, VOID.h - 0.25, VOID.z); vFloor.receiveShadow = true; scene.add(vFloor);
  const vRing = new THREE.Mesh(new THREE.RingGeometry(11.5, 13.0, 48), new THREE.MeshBasicMaterial({ color: 0xc278ff, side: THREE.DoubleSide, transparent: true, opacity: 0.8 }));
  vRing.rotation.x = -Math.PI / 2; vRing.position.set(VOID.x, VOID.h + 0.2, VOID.z); scene.add(vRing);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU, px = VOID.x + Math.cos(a) * 21, pz = VOID.z + Math.sin(a) * 21;
    const pil = new THREE.Mesh(new THREE.BoxGeometry(2.2, 11 + (i % 2) * 3, 2.2), obsMat);
    pil.position.set(px, VOID.h + 8 + (i % 2) * 2.5, pz); addOutline(pil, 1.04, 0x160f24);
    scene.add(pil); floatingPillars.push({ mesh: pil, baseY: pil.position.y, phase: i * 0.9 });
  }

  // 10) 6 ĐIỂM DỊCH CHUYỂN (Teleport Waypoints)
  WAYPOINTS.forEach((wp) => {
    const y = wp.id === 'wp_city' ? CITY.h : getHeight(wp.x, wp.z);
    const g = new THREE.Group(); g.position.set(wp.x, y, wp.z);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.5, 0.35, 8), stoneW); base.position.y = 0.17; g.add(base);
    const pole = new THREE.Mesh(new THREE.OctahedronGeometry(0.68, 0), new THREE.MeshBasicMaterial({ color: wp.unlocked ? 0x62e8ff : 0xff5e66 }));
    pole.scale.set(0.6, 2.2, 0.6); pole.position.y = 2.0; addOutline(pole, 1.08, 0x1c283d); g.add(pole);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.08, 6, 24), new THREE.MeshBasicMaterial({ color: wp.unlocked ? 0x9cf7ff : 0xff8a8a, transparent: true, opacity: 0.72 }));
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.45; g.add(ring);
    scene.add(g);
    waypoints.push({ ...wp, y, mesh: g, crystal: pole, ring });
  });

  // 11) 190 CÂY ANIME BỒNG BỀNH KIỂU GHIBLI/GENSHIN (tán mây nhiều tầng tươi sáng + rung gió!)
  const trunkM = toonMat(0x7c573c);
  const meadowLeaves = [0x4cc458, 0x63d65f, 0x82e066, 0x3da85c].map((c) => toonMat(c));
  const cragLeaves = [0xf28d38, 0xf7b93c, 0xd95838, 0xe89c2e].map((c) => toonMat(c));
  const sakuraLeaf = toonMat(0xfcb3cc);
  const snowPine = toonMat(0xebf4ff);
  const darkPine = toonMat(0x3a6e66);
  const puffGeo = new THREE.IcosahedronGeometry(1.5, 1);

  for (let placed = 0, tries = 0; placed < 190 && tries++ < 3600;) {
    const x = (rng() - 0.5) * 265, z = (rng() - 0.5) * 265;
    const zn = getZone(x, z), y = getHeight(x, z);
    if (y < WATER_Y + 0.85 || zn === 1 || zn === 5) continue;
    if (Math.hypot(x - STATUE.x, z - STATUE.z) < 10 || Math.hypot(x - 0, z - 44) < 9) continue;
    if (Math.hypot(x - ISLE.x, z - ISLE.z) < 9 || getBridgeY(x, z) > -90) continue;
    if (WAYPOINTS.some((w) => Math.hypot(w.x - x, w.z - z) < 6.5)) continue;
    const g = new THREE.Group(); g.position.set(x, y - 0.25, z);
    const sc = 0.85 + rng() * 0.65; g.scale.setScalar(sc);
    const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.44, 4.4, 7), trunkM); tr.position.y = 2.1; tr.castShadow = true; g.add(tr);
    if (zn === 4) {
      for (let t = 0; t < 3; t++) {
        const cone = new THREE.Mesh(new THREE.ConeGeometry(2.3 - t * 0.55, 2.7, 7), t === 2 ? snowPine : darkPine);
        cone.position.y = 3.0 + t * 1.5; cone.castShadow = true; g.add(cone);
        if (t < 2) { const cap = new THREE.Mesh(new THREE.ConeGeometry(2.0 - t * 0.5, 0.9, 7), snowPine); cap.position.y = 3.8 + t * 1.5; g.add(cap); }
      }
    } else {
      const lm = zn === 3 ? cragLeaves[(rng() * cragLeaves.length) | 0] : (rng() < 0.09 ? sakuraLeaf : meadowLeaves[(rng() * meadowLeaves.length) | 0]);
      [[0, 4.6, 0, 1.35], [1.2, 4.0, 0.7, 0.92], [-1.1, 4.1, -0.6, 0.95], [0.2, 5.7, -0.3, 0.85]].forEach(([cx, cy, cz, cs]) => {
        const p = new THREE.Mesh(puffGeo, lm); p.position.set(cx, cy, cz); p.scale.set(cs * 1.15, cs * 0.85, cs * 1.08);
        p.castShadow = true; g.add(p);
      });
    }
    scene.add(g); addCol(x, z, 0.7 * sc, 5); swayTrees.push({ obj: g, phase: rng() * TAU }); placed++;
  }

  // 12) 2600 CỎ MỀM ANIME + 650 HOA DẠI RỰC RỠ (InstancedMesh -> Siêu nhẹ, cực đẹp!)
  const gBlade = new THREE.ConeGeometry(0.11, 0.62, 3); gBlade.translate(0, 0.28, 0);
  const grassInst = new THREE.InstancedMesh(gBlade, toonMat(0xffffff), 2600);
  const dm = new THREE.Object3D(), gc = new THREE.Color(); let gi = 0;
  for (let t = 0; t < 8000 && gi < 2600; t++) {
    const x = (rng() - 0.5) * 235, z = (rng() - 0.5) * 235;
    const zn = getZone(x, z), y = getHeight(x, z);
    if (zn === 1 || zn === 4 || zn === 5 || y < WATER_Y + 0.85 || getBridgeY(x, z) > -90) continue;
    dm.position.set(x, y, z); dm.rotation.set(0, rng() * TAU, (rng() - 0.5) * 0.3);
    const s = 0.75 + rng() * 0.95; dm.scale.set(s, s, s); dm.updateMatrix(); grassInst.setMatrixAt(gi, dm.matrix);
    if (zn === 3) gc.setRGB(0.86, 0.62 + rng() * 0.14, 0.22);
    else gc.setRGB(0.32 + rng() * 0.18, 0.74 + rng() * 0.16, 0.28);
    grassInst.setColorAt(gi, gc); gi++;
  }
  grassInst.count = gi; grassInst.instanceMatrix.needsUpdate = true; if (grassInst.instanceColor) grassInst.instanceColor.needsUpdate = true;
  grassInst.receiveShadow = true; scene.add(grassInst);

  const flGeo = new THREE.SphereGeometry(0.17, 6, 5);
  const flowerInst = new THREE.InstancedMesh(flGeo, new THREE.MeshBasicMaterial({ color: 0xffffff }), 650);
  const fCols = [0xfff275, 0xffffff, 0xff9ec2, 0x8ef0ff, 0xffb35c]; let fi = 0;
  for (let t = 0; t < 2400 && fi < 650; t++) {
    const x = (rng() - 0.5) * 210, z = (rng() - 0.5) * 210, zn = getZone(x, z), y = getHeight(x, z);
    if ((zn !== 0 && zn !== 2 && zn !== 3) || y < WATER_Y + 0.95) continue;
    dm.position.set(x, y + 0.22, z); dm.rotation.set(0, 0, 0); dm.scale.setScalar(0.8 + rng() * 0.7); dm.updateMatrix();
    flowerInst.setMatrixAt(fi, dm.matrix); flowerInst.setColorAt(fi, gc.setHex(fCols[(rng() * fCols.length) | 0])); fi++;
  }
  flowerInst.count = fi; flowerInst.instanceMatrix.needsUpdate = true; if (flowerInst.instanceColor) flowerInst.instanceColor.needsUpdate = true;
  scene.add(flowerInst);

  // 13) 10 DÒNG GIÓ NÂNG NGƯỜI (Wind Current Updrafts -> bay lên cực đã!)
  [
    [16, 22, 16], [-28, 12, 16], [28, -8, 14], [58, 30, 18], [76, 48, 22],
    [104, 64, 24], [-18, -56, 22], [-34, -74, 20], [64, -68, 22], [16, -24, 15],
  ].forEach(([cx, cz, h]) => {
    const y = Math.max(WATER_Y, getHeight(cx, cz));
    const g = new THREE.Group(); g.position.set(cx, y, cz);
    const rings = [];
    for (let i = 0; i < 4; i++) {
      const rm = new THREE.Mesh(new THREE.TorusGeometry(2.6 + i * 0.2, 0.1, 6, 28), new THREE.MeshBasicMaterial({ color: 0xb6fff0, transparent: true, opacity: 0.65 }));
      rm.rotation.x = Math.PI / 2; rm.position.y = (i / 4) * h; g.add(rm); rings.push(rm);
    }
    scene.add(g); windCurrents.push({ x: cx, z: cz, y, h, r: 3.6, rings });
  });

  // 14) 12 PHONG THẦN ĐỒNG (Wind Orbs bay cao chờ lượn Cánh Gió lấy!)
  [
    [16, 22, 12], [-58, -20, 16], [-48, -10, 13], [46, -26, 9], [28, -8, 12], [68, 42, 16],
    [84, 68, 20], [96, 54, 29], [-24, -92, 23], [-36, -96, 26], [64, -68, 20], [96, -92, 17],
  ].forEach(([ox, oz, oy]) => {
    const g = new THREE.Group(); g.position.set(ox, Math.max(oy, getHeight(ox, oz) + 2.8), oz);
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.65, 0), new THREE.MeshBasicMaterial({ color: 0x7effe0 }));
    const halo = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.08, 6, 20), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    g.add(core, halo); scene.add(g);
    windOrbs.push({ x: ox, y: g.position.y, z: oz, mesh: g, halo, taken: false });
  });

  // 15) 14 RƯƠNG KHO BÁU (4 rương bị phong ấn vòng đỏ bởi trại quái!)
  const makeChest = (cx, cz, rar, campId = null) => {
    const y = Math.hypot(cx - CITY.x, cz - CITY.z) < CITY.r - 2 ? CITY.h : getHeight(cx, cz);
    const g = new THREE.Group(); g.position.set(cx, y, cz);
    const colHex = rar === 3 ? 0xffd25a : rar === 2 ? 0x62d4ff : rar === 1 ? 0x9cf08e : 0xb88652;
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.78, 0.96), toonMat(0x8a5b32)); body.position.y = 0.39; body.castShadow = true; addOutline(body, 1.05, 0x261d14); g.add(body);
    const piv = new THREE.Group(); piv.position.set(0, 0.78, -0.48);
    const lid = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.42, 1.0), toonMat(colHex)); lid.position.set(0, 0.21, 0.48); lid.castShadow = true; piv.add(lid); g.add(piv);
    let seal = null;
    if (campId) {
      seal = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.14, 6, 24), new THREE.MeshBasicMaterial({ color: 0xff4652 }));
      seal.rotation.x = Math.PI / 2; seal.position.y = 0.75; g.add(seal);
    }
    scene.add(g);
    chests.push({ x: cx, y, z: cz, rar, campId, sealed: !!campId, open: false, openAnim: 0, mesh: g, lidPivot: piv, seal });
  };
  makeChest(-52, -24, 2); makeChest(46, -26, 2, 'camp_isle'); makeChest(22, 32, 0, 'camp_meadow');
  makeChest(-22, 26, 1); makeChest(36, 24, 1); makeChest(72, 62, 2, 'camp_crag'); makeChest(96, 76, 3);
  makeChest(-18, -76, 2, 'camp_snow'); makeChest(-34, -104, 3); makeChest(78, -76, 2);
  makeChest(110, -82, 3); makeChest(8, -2, 0); makeChest(-64, -36, 1); makeChest(56, 52, 1);

  // 16) 3 NỒI NẤU ĂN (Cooking Pots)
  [[CITY.x + 2, CITY.z + 2], [8, 22], [-20, -88]].forEach(([px, pz]) => {
    const y = Math.hypot(px - CITY.x, pz - CITY.z) < CITY.r - 2 ? CITY.h : getHeight(px, pz);
    const g = new THREE.Group(); g.position.set(px, y, pz);
    const pot = new THREE.Mesh(new THREE.SphereGeometry(0.75, 10, 8, 0, TAU, Math.PI * 0.42, Math.PI * 0.58), toonMat(0x464e64)); pot.position.y = 0.92; g.add(pot);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.09, 6, 14), toonMat(0x6c758c)); rim.rotation.x = Math.PI / 2; rim.position.y = 1.1; g.add(rim);
    const broth = new THREE.Mesh(new THREE.CircleGeometry(0.66, 12), new THREE.MeshBasicMaterial({ color: 0xffb852 })); broth.rotation.x = -Math.PI / 2; broth.position.y = 1.06; g.add(broth);
    [-0.95, 0.95].forEach((sx) => { const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 2.0, 5), woodM); leg.position.set(sx, 0.9, 0); leg.rotation.z = sx > 0 ? 0.36 : -0.36; g.add(leg); });
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.5, 5), woodM); bar.rotation.z = Math.PI / 2; bar.position.y = 1.8; g.add(bar);
    const fire = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.85, 6), new THREE.MeshBasicMaterial({ color: 0xff8032 })); fire.position.y = 0.35; g.add(fire);
    scene.add(g); cookingPots.push({ x: px, y, z: pz, mesh: g });
  });

  // 17) 36 ĐIỂM THU THẬP (Hoa Ngọt, Bạc Hà, Quả Hoàng Hôn, Quặng Pha Lê!)
  const gDefs = [
    { id: 'sweet_flower', col: 0xffe066 }, { id: 'mint', col: 0x62ffd0 },
    { id: 'sunset_fruit', col: 0xff8c52 }, { id: 'crystal_ore', col: 0x6ee4ff },
  ];
  for (let i = 0, tr = 0; i < 36 && tr++ < 900;) {
    const x = (rng() - 0.5) * 230, z = (rng() - 0.5) * 230, zn = getZone(x, z), y = getHeight(x, z);
    if (y < WATER_Y + 0.9 || zn === 1 || zn === 5) continue;
    const def = (zn === 3 || zn === 4) && rng() < 0.5 ? gDefs[3] : gDefs[(rng() * 3) | 0];
    const m = new THREE.Mesh(new THREE.OctahedronGeometry(def.id === 'crystal_ore' ? 0.52 : 0.34, 0), new THREE.MeshBasicMaterial({ color: def.col }));
    m.position.set(x, y + 0.55, z); scene.add(m);
    gatherNodes.push({ id: def.id, x, y, z, mesh: m, taken: false, respawn: 0 }); i++;
  }

  // 18) TRẠI QUÁI & BOSS CỔ LONG HƯ KHÔNG
  const addSp = (type, x, z, campId = null) => {
    const y = getHeight(x, z);
    if (y < WATER_Y + 0.2 && type !== 'slime_hydro') return;
    spawns.push({ type, x, z, campId });
    if (campId) campGroups[campId] = (campGroups[campId] || 0) + 1;
  };
  // Thảo Nguyên Gió
  addSp('slime_anemo', 18, 30, 'camp_meadow'); addSp('slime_anemo', 24, 34, 'camp_meadow'); addSp('slime_pyro', 22, 28, 'camp_meadow');
  addSp('hilichurl', -16, 28); addSp('hili_archer', -20, 32); addSp('slime_hydro', -6, 0); addSp('slime_hydro', 2, -6);
  // Đảo Mộng
  addSp('hilichurl', 42, -22, 'camp_isle'); addSp('hili_archer', 50, -28, 'camp_isle'); addSp('slime_hydro', 46, -18, 'camp_isle');
  // Vách Đá Hoàng Kim
  addSp('hilichurl', 68, 58, 'camp_crag'); addSp('mitachurl', 74, 62, 'camp_crag'); addSp('slime_electro', 66, 66, 'camp_crag');
  addSp('slime_electro', 86, 54); addSp('ruin_guard', 92, 74);
  // Đỉnh Băng Giá
  addSp('slime_cryo', -14, -74, 'camp_snow'); addSp('abyss_mage', -20, -78, 'camp_snow'); addSp('hili_archer', -24, -74, 'camp_snow');
  addSp('ruin_guard', -34, -98);
  // Boss Vực Hư Không!
  addSp('boss', VOID.x, VOID.z - 2);

  // 19) NPC Thành Phong Lĩnh (người hướng dẫn & đầu bếp!)
  npcs.push({ id: 'aria', name: 'Học Giả Aria', x: CITY.x - 2, z: CITY.z - 5, y: CITY.h });
  npcs.push({ id: 'chef', name: 'Đầu Bếp Lynn', x: CITY.x + 5, z: CITY.z + 2, y: CITY.h });

  // 20) Bản đồ nền & fog (bản đồ Genshin sáng sủa rõ từng vùng!)
  const mapRes = 256;
  const mapCanvas = document.createElement('canvas'); mapCanvas.width = mapRes; mapCanvas.height = mapRes;
  const mg = mapCanvas.getContext('2d');
  for (let py = 0; py < mapRes; py++) for (let px = 0; px < mapRes; px++) {
    const x = (px / mapRes) * WORLD_SIZE - WORLD_HALF, z = (py / mapRes) * WORLD_SIZE - WORLD_HALF;
    const h = getHeight(x, z), zn = getZone(x, z);
    let c = '#6fc76b';
    if (h < WATER_Y) c = '#359bd6';
    else if (zn === 1) c = '#e8e0cc';
    else if (zn === 5) c = '#5a4970';
    else if (zn === 4 || (h > 14 && z < -45)) c = '#e6f2fa';
    else if (zn === 3) c = '#dea962';
    else if (h < WATER_Y + 0.9) c = '#f0dfa6';
    mg.fillStyle = c; mg.fillRect(px, py, 1, 1);
  }
  const mapFog = document.createElement('canvas'); mapFog.width = mapRes; mapFog.height = mapRes;
  const mfg = mapFog.getContext('2d'); mfg.fillStyle = 'rgba(20,28,44,0.68)'; mfg.fillRect(0, 0, mapRes, mapRes);

  // 21) Hạt gió / bồ công anh / lá vàng / tuyết rơi theo vùng
  const pCount = 260;
  const pGeo = new THREE.BufferGeometry();
  const pPos = new Float32Array(pCount * 3), pCol = new Float32Array(pCount * 3);
  for (let i = 0; i < pCount; i++) {
    pPos[i * 3] = (rng() - 0.5) * 140; pPos[i * 3 + 1] = 2 + rng() * 18; pPos[i * 3 + 2] = (rng() - 0.5) * 140;
    pCol[i * 3] = 1; pCol[i * 3 + 1] = 1; pCol[i * 3 + 2] = 0.9;
  }
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
  const ambientPts = new THREE.Points(pGeo, new THREE.PointsMaterial({ size: 0.72, map: tex.glowMap, transparent: true, opacity: 0.85, depthWrite: false, vertexColors: true }));
  scene.add(ambientPts);

  return {
    terrain, water, grassInst, flowerInst, ambientPts, vRing, stCry: stCry, stHalo,
    colliders, windmills, swayTrees, waypoints, windCurrents, windOrbs, chests,
    gatherNodes, cookingPots, campGroups, spawns, npcs, floatingPillars,
    mapCanvas, mapFog, mapRes,
  };
}

export function revealArea(world, x, z, radiusM = 48) {
  const mr = world.mapRes, r = (radiusM / WORLD_SIZE) * mr;
  const cx = ((x + WORLD_HALF) / WORLD_SIZE) * mr, cz = ((z + WORLD_HALF) / WORLD_SIZE) * mr;
  const g = world.mapFog.getContext('2d');
  g.save(); g.globalCompositeOperation = 'destination-out';
  const gr = g.createRadialGradient(cx, cz, r * 0.45, cx, cz, r);
  gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.beginPath(); g.arc(cx, cz, r, 0, TAU); g.fill();
  g.restore();
}
