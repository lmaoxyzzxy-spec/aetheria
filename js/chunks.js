'use strict';
import * as THREE from 'three';
import { TAU, fbm, hash2, mulberry32, smoothstep } from './core.js';
import { createGhibliFoliageMat } from './shaders.js';
import { getHeight, getZone, WATER_Y } from './world.js';

export const CHUNK_SIZE = 64;
const CORE_HALF = 160; // Core terrain covers [-160, 160] => chunks cx,cz in [0..4]

export function worldToChunk(x, z) {
  return [Math.floor((x + CORE_HALF) / CHUNK_SIZE), Math.floor((z + CORE_HALF) / CHUNK_SIZE)];
}
function isCoreChunk(cx, cz) {
  return cx >= 0 && cx < 5 && cz >= 0 && cz < 5;
}
function chunkSeed(cx, cz) {
  return (((cx + 5000) * 73856093) ^ ((cz + 5000) * 19349663) ^ 0x5bd1e995) >>> 0;
}

export function createChunkStreamer(scene, tex, world) {
  const active = new Map(); // "cx,cz" -> chunk object
  const treeCardGeo = new THREE.PlaneGeometry(4.4, 4.4);
  const sharedTrunkGeo = new THREE.CylinderGeometry(0.18, 0.36, 4.4, 7); sharedTrunkGeo.translate(0, 2.2, 0);
  const sharedOreGeo = new THREE.OctahedronGeometry(0.48, 0);
  const sharedFlwGeo = new THREE.OctahedronGeometry(0.32, 0);
  const sharedOreMat = new THREE.MeshBasicMaterial({ color: 0x6ee4ff });
  const sharedFlwMat = new THREE.MeshBasicMaterial({ color: 0xffe066 });
  const sharedChestBodyGeo = new THREE.BoxGeometry(1.45, 0.78, 0.96);
  const sharedChestLidGeo = new THREE.BoxGeometry(1.5, 0.42, 1.0);
  const sharedArchPGeo = new THREE.BoxGeometry(0.95, 5.2, 0.95);
  const sharedArchTGeo = new THREE.BoxGeometry(6.0, 0.9, 1.25);
  const sharedCryGeo = new THREE.OctahedronGeometry(0.65, 0);
  const instObj = new THREE.Object3D();
  const trunkMat = new THREE.MeshStandardMaterial({
    map: tex.barkMap, normalMap: tex.barkNormal, normalScale: new THREE.Vector2(0.38, 0.38),
    roughness: 0.94, envMapIntensity: 0.06,
  });
  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0xd8d2c4, map: tex.cityStone, normalMap: tex.cityNormal, normalScale: new THREE.Vector2(0.5, 0.5),
    roughness: 0.86, envMapIntensity: 0.08,
  });
  const leafMeadow = [0x46b848, 0x3ba856, 0x62c946].map((c) => createGhibliFoliageMat(tex.leafMap, c, { sss: 0xe6ff88, shadow: 0x3b6e68, sway: 0.12 }));
  const leafMeadowLit = [0x8ee654, 0x7cd84c].map((c) => createGhibliFoliageMat(tex.leafMap, c, { sss: 0xfff89e, shadow: 0x588a5a, sway: 0.15 }));
  const leafAutumn = [0xe8862e, 0xf2a832, 0xd4582a].map((c) => createGhibliFoliageMat(tex.leafMap, c, { sss: 0xffe482, shadow: 0x8a4836, sway: 0.13 }));
  const leafAutumnLit = [0xffc448, 0xff9e38].map((c) => createGhibliFoliageMat(tex.leafMap, c, { sss: 0xfff0aa, shadow: 0xb06636, sway: 0.16 }));
  const leafSakura = createGhibliFoliageMat(tex.leafMap, 0xf4a8c6, { sss: 0xffe6f2, shadow: 0x8c6282, sway: 0.15 });
  const leafSakuraLit = createGhibliFoliageMat(tex.leafMap, 0xffd2e4, { sss: 0xffffff, shadow: 0xa87696, sway: 0.17 });
  const pineMat = createGhibliFoliageMat(tex.pineMap, 0x2f7560, { sss: 0x9ef0b8, shadow: 0x244c54, sway: 0.08 });
  const snowPineMat = createGhibliFoliageMat(tex.pineMap, 0xe8f4ff, { sss: 0xffffff, shadow: 0x8cb0d4, sway: 0.06 });
  const woodM = new THREE.MeshStandardMaterial({ map: tex.barkMap, roughness: 0.88 });
  const chestGoldM = new THREE.MeshStandardMaterial({ color: 0xffd25a, metalness: 0.55, roughness: 0.3 });
  const runeGlowM = new THREE.MeshBasicMaterial({ color: 0x7effec });
  const leyBlueM = new THREE.MeshBasicMaterial({ color: 0x5cc8ff });
  const leyGoldM = new THREE.MeshBasicMaterial({ color: 0xffcf54 });

  const leyLines = []; // active streamed Ley Line blossom events
  const runes = [];    // floating rotating rune crystals inside chunks

  const leafMatsMap = {
    mShade: leafMeadow[0], mLit: leafMeadowLit[0],
    aShade: leafAutumn[0], aLit: leafAutumnLit[0],
    sShade: leafSakura, sLit: leafSakuraLit,
    pine: pineMat, sPine: snowPineMat,
  };
  let frameTick = 0;

  function collectOuterTree(buckets, x, y, z, zn, sc, rng) {
    const baseY = y - 0.25;
    if (zn === 9) {
      instObj.position.set(x, baseY, z); instObj.rotation.set(0, rng() * TAU, 0); instObj.scale.set(sc * 0.95, sc * 1.4, sc * 0.95); instObj.updateMatrix();
      buckets.trunks.push(instObj.matrix.clone());
      for (let t = 0; t < 4; t++) {
        const ty = baseY + (2.4 + t * 1.4) * sc, ts = (1.42 - t * 0.24) * sc;
        const kArr = t >= 2 ? buckets.sPine : buckets.pine;
        for (let k = 0; k < 2; k++) {
          instObj.position.set(x, ty, z); instObj.rotation.set(0, (k / 2) * Math.PI + t * 0.6, 0); instObj.scale.setScalar(ts); instObj.updateMatrix();
          kArr.push(instObj.matrix.clone());
        }
      }
    } else {
      const leanX = (rng() - 0.5) * 0.28, leanZ = (rng() - 0.5) * 0.28;
      instObj.position.set(x, baseY, z); instObj.rotation.set(leanZ, rng() * TAU, -leanX); instObj.scale.setScalar(sc); instObj.updateMatrix();
      buckets.trunks.push(instObj.matrix.clone());
      const isSak = zn === 8 || (zn === 6 && rng() < 0.12);
      const shArr = zn === 7 ? buckets.aShade : isSak ? buckets.sShade : buckets.mShade;
      const ltArr = zn === 7 ? buckets.aLit : isSak ? buckets.sLit : buckets.mLit;
      [[leanX * 1.2, 4.2, leanZ * 1.2, 1.28, false], [1.45, 3.85, 0.65, 0.96, false], [-1.35, 3.95, -0.7, 0.98, false], [0.25, 5.45, 0.1, 1.06, true]].forEach(([cx, cy, cz, cs, lit]) => {
        const arr = lit ? ltArr : shArr;
        for (let k = 0; k < 2; k++) {
          instObj.position.set(x + cx * sc, baseY + cy * sc, z + cz * sc);
          instObj.rotation.set((rng() - 0.5) * 0.5, (k / 2) * Math.PI + rng() * 0.8, (rng() - 0.5) * 0.35);
          instObj.scale.setScalar(cs * sc); instObj.updateMatrix();
          arr.push(instObj.matrix.clone());
        }
      });
    }
    return { x, z, r: 0.68 * sc, h: 5.0 * sc };
  }

  function buildChunk(cx, cz, ctx) {
    const key = `${cx},${cz}`;
    const rng = mulberry32(chunkSeed(cx, cz));
    const minX = -CORE_HALF + cx * CHUNK_SIZE;
    const minZ = -CORE_HALF + cz * CHUNK_SIZE;
    const centerX = minX + CHUNK_SIZE * 0.5;
    const centerZ = minZ + CHUNK_SIZE * 0.5;

    const group = new THREE.Group();
    const disposables = [];
    const chunkCols = [];
    const chunkChests = [];
    const chunkNodes = [];
    const chunkRunes = [];
    const chunkLeys = [];

    // 1) Seamless 16×16 terrain mesh (exact height match along chunk borders!)
    const seg = 16;
    const tGeo = new THREE.PlaneGeometry(CHUNK_SIZE, CHUNK_SIZE, seg, seg);
    tGeo.rotateX(-Math.PI / 2);
    tGeo.translate(centerX, 0, centerZ);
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
      if (zn === 9 || y > 16) col.setRGB(0.90 + n * 0.08, 0.95 + n * 0.05, 1.0);
      else if (zn === 7) col.setRGB(0.84 + n * 0.1, 0.64 + n * 0.1, 0.30 + n * 0.08);
      else if (zn === 8) col.setRGB(0.46 + n * 0.14, 0.68 + n * 0.12, 0.42 + n * 0.1);
      else if (y < WATER_Y + 0.95) col.setRGB(0.94 + n * 0.05, 0.86 + n * 0.06, 0.60 + n * 0.06);
      else col.setRGB(0.28 + n * 0.16, 0.66 + n * 0.16, 0.22 + n * 0.08);
      if (slope > 0.02) {
        const band = Math.sin(y * 2.1 + n * 3.0) * 0.08 + 0.96;
        if (zn === 7) tmp.setRGB((0.76 + n * 0.1) * band, (0.48 + n * 0.08) * band, (0.26 + n * 0.06) * band);
        else if (zn === 9) tmp.setRGB((0.52 + n * 0.08) * band, (0.62 + n * 0.08) * band, (0.76 + n * 0.08) * band);
        else tmp.setRGB((0.58 + n * 0.1) * band, (0.56 + n * 0.09) * band, (0.58 + n * 0.08) * band);
        col.lerp(tmp, slope * 0.92);
      }
      colors[i * 3] = col.r; colors[i * 3 + 1] = col.g; colors[i * 3 + 2] = col.b;
    }
    tGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const mesh = new THREE.Mesh(tGeo, world.terrainMat);
    mesh.receiveShadow = true;
    group.add(mesh);
    disposables.push(tGeo);

    // 2) Trees batched into InstancedMesh per chunk (~80 meshes -> ~3 draw calls!)
    const buckets = { trunks: [], mShade: [], mLit: [], aShade: [], aLit: [], sShade: [], sLit: [], pine: [], sPine: [] };
    const treeCount = 4 + ((rng() * 4) | 0);
    for (let i = 0; i < treeCount; i++) {
      const tx = minX + 6 + rng() * (CHUNK_SIZE - 12);
      const tz = minZ + 6 + rng() * (CHUNK_SIZE - 12);
      const ty = getHeight(tx, tz);
      if (ty < WATER_Y + 1.0) continue;
      const zn = getZone(tx, tz);
      chunkCols.push(collectOuterTree(buckets, tx, ty, tz, zn, 0.85 + rng() * 0.65, rng));
    }
    const pushInst = (geo, mat, arr) => {
      if (!arr.length) return;
      const im = new THREE.InstancedMesh(geo, mat, arr.length);
      for (let i = 0; i < arr.length; i++) im.setMatrixAt(i, arr[i]);
      im.instanceMatrix.needsUpdate = true;
      group.add(im);
    };
    pushInst(sharedTrunkGeo, trunkMat, buckets.trunks);
    Object.keys(leafMatsMap).forEach((k) => pushInst(treeCardGeo, leafMatsMap[k], buckets[k]));

    // 3) Mossy rocks & rare glowing Ancient Rune Arch landmark (shared geos!)
    if (rng() < 0.34) {
      const rx = centerX + (rng() - 0.5) * 20, rz = centerZ + (rng() - 0.5) * 20, ry = getHeight(rx, rz);
      if (ry > WATER_Y + 1.2) {
        const arch = new THREE.Group(); arch.position.set(rx, ry, rz); arch.rotation.y = rng() * TAU;
        [-2.2, 2.2].forEach((sx) => {
          const p = new THREE.Mesh(sharedArchPGeo, stoneMat);
          p.position.set(sx, 2.5, 0); arch.add(p);
        });
        const top = new THREE.Mesh(sharedArchTGeo, stoneMat); top.position.y = 5.3; arch.add(top);
        const cry = new THREE.Mesh(sharedCryGeo, runeGlowM); cry.position.y = 2.8; arch.add(cry);
        group.add(arch);
        chunkCols.push({ x: rx, z: rz, r: 1.0, h: 6.0 });
        chunkRunes.push(cry);
        runes.push(cry);
      }
    }

    // 4) Gatherable crystal/flower nodes (shared geos & mats -> zero GC!)
    for (let i = 0; i < 2; i++) {
      const gx = minX + 10 + rng() * (CHUNK_SIZE - 20), gz = minZ + 10 + rng() * (CHUNK_SIZE - 20), gy = getHeight(gx, gz);
      if (gy < WATER_Y + 0.95) continue;
      const isOre = rng() < 0.5;
      const gm = new THREE.Mesh(isOre ? sharedOreGeo : sharedFlwGeo, isOre ? sharedOreMat : sharedFlwMat);
      gm.position.set(gx, gy + 0.55, gz); group.add(gm);
      const gn = { id: isOre ? 'crystal_ore' : 'sweet_flower', x: gx, y: gy, z: gz, mesh: gm, taken: false, respawn: 0, chunkKey: key };
      world.gatherNodes.push(gn); chunkNodes.push(gn);
    }

    // 5) Rare Treasure Chest in outer frontier chunks (persisted via G.flags!)
    if (rng() < 0.28) {
      const chx = centerX + (rng() - 0.5) * 24, chz = centerZ + (rng() - 0.5) * 24, chy = getHeight(chx, chz);
      const cid = `ch_${key}`;
      if (chy > WATER_Y + 1.2 && !ctx.flags?.[cid]) {
        const cg = new THREE.Group(); cg.position.set(chx, chy, chz);
        const body = new THREE.Mesh(sharedChestBodyGeo, woodM); body.position.y = 0.39; cg.add(body);
        const piv = new THREE.Group(); piv.position.set(0, 0.78, -0.48);
        const lid = new THREE.Mesh(sharedChestLidGeo, chestGoldM); lid.position.set(0, 0.21, 0.48); piv.add(lid); cg.add(piv);
        group.add(cg);
        const ch = { x: chx, y: chy, z: chz, rar: rng() < 0.35 ? 3 : 2, campId: null, sealed: false, open: false, openAnim: 0, mesh: cg, lidPivot: piv, seal: null, flagId: cid, chunkKey: key };
        world.chests.push(ch); chunkChests.push(ch);
      }
    }

    // 6) Ley Line Blossom (Hoa Địa Mạch!) — interactive wave-battle encounter!
    if (rng() < 0.22) {
      const lx = centerX + (rng() - 0.5) * 18, lz = centerZ + (rng() - 0.5) * 18, ly = getHeight(lx, lz);
      const lid = `ley_${key}`;
      if (ly > WATER_Y + 1.4 && !ctx.flags?.[lid]) {
        const isGold = rng() < 0.5;
        const lg = new THREE.Group(); lg.position.set(lx, ly + 1.6, lz);
        const orbGeo = new THREE.OctahedronGeometry(0.95, 1);
        const ringGeo = new THREE.TorusGeometry(1.65, 0.08, 6, 28);
        const beamGeo = new THREE.CylinderGeometry(0.14, 0.65, 22, 10, 1, true);
        const beamMat = new THREE.MeshBasicMaterial({ color: isGold ? 0xffd65c : 0x62d4ff, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
        const orb = new THREE.Mesh(orbGeo, isGold ? leyGoldM : leyBlueM); lg.add(orb);
        const ring = new THREE.Mesh(ringGeo, isGold ? leyGoldM : leyBlueM);
        ring.rotation.x = Math.PI / 2; lg.add(ring);
        const beam = new THREE.Mesh(beamGeo, beamMat);
        beam.position.y = 10; lg.add(beam);
        disposables.push(orbGeo, ringGeo, beamGeo, beamMat);
        group.add(lg);
        const ley = { id: lid, x: lx, y: ly, z: lz, isGold, mesh: lg, orb, ring, active: false, done: false, chunkKey: key };
        leyLines.push(ley); chunkLeys.push(ley);
      }
    }

    // 7) Occasional patrolling enemy spawned via callback
    if (ctx.spawnOuterEnemy && rng() < 0.52) {
      const ex = centerX + (rng() - 0.5) * 30, ez = centerZ + (rng() - 0.5) * 30, ey = getHeight(ex, ez);
      if (ey > WATER_Y + 1.1) {
        const pool = getZone(ex, ez) === 9 ? ['slime_cryo', 'hili_archer', 'abyss_mage'] : ['slime_anemo', 'slime_pyro', 'hilichurl', 'slime_electro'];
        ctx.spawnOuterEnemy(pool[(rng() * pool.length) | 0], ex, ez, key);
      }
    }

    chunkCols.forEach((c) => world.colliders.push(c));
    scene.add(group);
    active.set(key, { key, cx, cz, group, disposables, chunkCols, chunkChests, chunkNodes, chunkRunes, chunkLeys });
  }

  function unloadChunk(ch, ctx) {
    scene.remove(ch.group);
    ch.disposables.forEach((d) => d.dispose?.());
    // Remove colliders, chests, gatherNodes, leyLines, runes & chunk enemies cleanly
    const colSet = new Set(ch.chunkCols);
    for (let i = world.colliders.length - 1; i >= 0; i--) if (colSet.has(world.colliders[i])) world.colliders.splice(i, 1);
    const chSet = new Set(ch.chunkChests);
    for (let i = world.chests.length - 1; i >= 0; i--) if (chSet.has(world.chests[i])) world.chests.splice(i, 1);
    const gnSet = new Set(ch.chunkNodes);
    for (let i = world.gatherNodes.length - 1; i >= 0; i--) if (gnSet.has(world.gatherNodes[i])) world.gatherNodes.splice(i, 1);
    const rnSet = new Set(ch.chunkRunes);
    for (let i = runes.length - 1; i >= 0; i--) if (rnSet.has(runes[i])) runes.splice(i, 1);
    const lSet = new Set(ch.chunkLeys);
    for (let i = leyLines.length - 1; i >= 0; i--) if (lSet.has(leyLines[i])) leyLines.splice(i, 1);
    if (ctx.despawnChunkEnemies) ctx.despawnChunkEnemies(ch.key);
    active.delete(ch.key);
  }

  return {
    leyLines,
    getStats() {
      return { streamed: active.size, totalLoaded: active.size + 25, radius: 3 };
    },
    update(px, pz, t, radius, ctx) {
      frameTick++;
      const [pcx, pcz] = worldToChunk(px, pz);
      // Time-sliced chunk streaming: tối đa 1 chunk mới mỗi 2 khung hình -> KHÔNG khựng khi đi xa!
      if (frameTick % 2 === 0) {
        let best = null, bestD2 = Infinity;
        for (let dz = -radius; dz <= radius; dz++) {
          for (let dx = -radius; dx <= radius; dx++) {
            const cx = pcx + dx, cz = pcz + dz;
            const key = `${cx},${cz}`;
            if (!isCoreChunk(cx, cz) && !active.has(key)) {
              const d2 = dx * dx + dz * dz;
              if (d2 < bestD2) { bestD2 = d2; best = { cx, cz }; }
            }
          }
        }
        if (best) buildChunk(best.cx, best.cz, ctx);
        for (const ch of [...active.values()]) {
          if (Math.abs(ch.cx - pcx) > radius + 1 || Math.abs(ch.cz - pcz) > radius + 1) {
            unloadChunk(ch, ctx);
            break;
          }
        }
      }
      // Animate floating rune crystals & Ley Line blossoms
      for (let i = 0; i < runes.length; i++) { runes[i].rotation.y = t * 1.4 + i; runes[i].position.y = 2.8 + Math.sin(t * 2.2 + i) * 0.35; }
      for (let i = 0; i < leyLines.length; i++) {
        const l = leyLines[i];
        if (!l.done) { l.orb.rotation.y = t * 1.8; l.ring.rotation.z = -t * 1.4; l.mesh.position.y = l.y + 1.65 + Math.sin(t * 2.6 + i) * 0.3; }
      }
      void hash2;
    },
  };
}
