'use strict';
import * as THREE from 'three';
import { ELEMENTS, HERO_DEFS } from './data.js';
import { toonMat, addOutline } from './toon.js';
import { TAU } from './core.js';

const skinMat = toonMat(0xffe0c4);
const eyeDark = new THREE.MeshBasicMaterial({ color: 0x1d1c2b });

/* ----- Cánh Gió (Wind Glider) phát sáng như Genshin Impact ----- */
function makeGlider(colorHex) {
  const g = new THREE.Group();
  const wMat = new THREE.MeshBasicMaterial({ color: colorHex, side: THREE.DoubleSide, transparent: true, opacity: 0.88 });
  const rimMat = new THREE.MeshBasicMaterial({ color: 0xfff8dc, side: THREE.DoubleSide });
  [-1, 1].forEach((side) => {
    const wg = new THREE.Group();
    wg.position.set(side * 0.16, 0, -0.1);
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.quadraticCurveTo(side * 1.15, 0.55, side * 1.95, 0.15);
    shape.quadraticCurveTo(side * 1.55, -0.55, side * 0.72, -0.82);
    shape.lineTo(0, -0.45);
    shape.closePath();
    const wing = new THREE.Mesh(new THREE.ShapeGeometry(shape), wMat);
    wing.rotation.x = -Math.PI * 0.42;
    const tip = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.06, 0.1), rimMat);
    tip.position.set(side * 0.9, 0.02, 0.06); tip.rotation.y = side * -0.12;
    wg.add(wing, tip);
    g.add(wg);
  });
  g.visible = false;
  return g;
}

/* ----- 4 Nhân Vật Anime Cel-Shaded (có Vision nguyên tố, tóc riêng biệt & Cánh Gió!) ----- */
export function createAnimeHero(heroId) {
  const def = HERO_DEFS.find((h) => h.id === heroId) || HERO_DEFS[0];
  const elHex = ELEMENTS[def.el].hex;
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);

  const outfitM = toonMat(def.outfit);
  const accM = toonMat(def.accent);
  const hairM = toonMat(def.hair);
  const bootM = toonMat(0x28293a);

  // Chân thon kiểu anime
  const legL = new THREE.Group(); legL.position.set(-0.16, 0.8, 0);
  const lMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.44, 5, 8), bootM); lMesh.position.y = -0.34; lMesh.castShadow = true; addOutline(lMesh, 1.07); legL.add(lMesh);
  body.add(legL);
  const legR = legL.clone(); legR.position.x = 0.16; body.add(legR);

  // Thân + tà áo bay nhẹ
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.24, 0.78, 10), outfitM);
  torso.position.y = 1.2; torso.castShadow = true; addOutline(torso, 1.06); body.add(torso);
  const sash = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.3, 0.14, 10), accM);
  sash.position.y = 0.92; body.add(sash);
  const skirt = new THREE.Mesh(new THREE.ConeGeometry(0.46, 0.56, 10, 1, true), accM);
  skirt.position.y = 0.72; skirt.material = toonMat(def.accent, { side: THREE.DoubleSide }); body.add(skirt);

  // Ngọc Vision nguyên tố phát sáng bên hông
  const vision = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), new THREE.MeshBasicMaterial({ color: elHex }));
  vision.position.set(0.32, 0.95, 0.18); body.add(vision);

  // Đầu + đôi mắt anime to + kiểu tóc riêng từng nhân vật
  const headG = new THREE.Group(); headG.position.set(0, 1.88, 0);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.31, 14, 12), skinMat); head.castShadow = true; addOutline(head, 1.06, 0x3b2c26); headG.add(head);
  [-0.1, 0.1].forEach((ex) => {
    const ew = new THREE.Mesh(new THREE.SphereGeometry(0.058, 6, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    ew.scale.set(0.95, 1.25, 0.45); ew.position.set(ex, 0.01, 0.27); headG.add(ew);
    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.042, 6, 6), new THREE.MeshBasicMaterial({ color: elHex }));
    iris.scale.set(0.9, 1.15, 0.45); iris.position.set(ex, 0.0, 0.295); headG.add(iris);
    const pup = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 6), eyeDark);
    pup.position.set(ex, 0.0, 0.31); headG.add(pup);
  });
  const hairTop = new THREE.Mesh(new THREE.SphereGeometry(0.34, 12, 10, 0, TAU, 0, Math.PI * 0.62), hairM);
  hairTop.position.y = 0.04; addOutline(hairTop, 1.05); headG.add(hairTop);
  // Tóc đặc trưng cho cả 8 nhân vật
  if (def.id === 'traveler') {
    const braid = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.9, 6), hairM); braid.position.set(0, -0.35, -0.28); braid.rotation.x = 0.3; headG.add(braid);
  } else if (def.id === 'diemly') {
    const pt = new THREE.Mesh(new THREE.ConeGeometry(0.18, 1.1, 7), hairM); pt.position.set(0, -0.1, -0.38); pt.rotation.x = 0.65; headG.add(pt);
  } else if (def.id === 'bangdao') {
    [-0.24, 0.24].forEach((sx) => { const bob = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.38, 4, 6), hairM); bob.position.set(sx, -0.15, -0.05); headG.add(bob); });
  } else if (def.id === 'hailam') {
    const flow = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.95, 0.16), hairM); flow.position.set(0, -0.35, -0.26); flow.rotation.x = 0.2; headG.add(flow);
    const fin = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.45, 4), accM); fin.position.set(0, 0.42, 0.08); headG.add(fin);
  } else if (def.id === 'nhamquan') {
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.14, 1.25, 6), hairM); spike.position.set(0, -0.45, -0.28); spike.rotation.x = 0.15; headG.add(spike);
    const crown = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.04, 6, 16), toonMat(0xffd25a)); crown.rotation.x = Math.PI / 2; crown.position.y = 0.24; headG.add(crown);
  } else if (def.id === 'thaomien') {
    const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.48, 5), toonMat(0x7be856)); leaf.position.set(0.18, 0.42, 0.05); leaf.rotation.z = -0.5; headG.add(leaf);
    [-0.26, 0.26].forEach((sx) => { const side = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.72, 6), hairM); side.position.set(sx, -0.22, -0.1); side.rotation.z = sx > 0 ? -0.28 : 0.28; headG.add(side); });
  } else if (def.id === 'phongvu') {
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 0.06, 14), toonMat(0x286e54)); brim.position.y = 0.24; headG.add(brim);
    const feather = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.55, 4), toonMat(0xffffff)); feather.position.set(0.34, 0.46, -0.05); feather.rotation.z = -0.65; headG.add(feather);
  } else {
    [-0.36, 0.36].forEach((sx) => { const tw = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.92, 6), hairM); tw.position.set(sx, -0.22, -0.12); tw.rotation.z = sx > 0 ? -0.35 : 0.35; headG.add(tw); });
  }
  body.add(headG);

  // Tay & Vũ khí đặc trưng theo loại (Kiếm / Đại Kiếm / Cung / Pháp Khí)
  const armL = new THREE.Group(); armL.position.set(-0.37, 1.48, 0);
  const aL = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.42, 4, 8), outfitM); aL.position.y = -0.26; addOutline(aL, 1.07); armL.add(aL); body.add(armL);
  const armR = armL.clone(); armR.position.x = 0.37; body.add(armR);

  let weapon = null, orb = null;
  if (def.wType === 'sword' || def.wType === 'claymore') {
    const big = def.wType === 'claymore';
    weapon = new THREE.Group(); weapon.position.set(0, -0.5, 0.14); weapon.rotation.x = Math.PI * 0.36;
    const bladeM = toonMat(big ? 0xffc88a : 0xdff6ff, { em: elHex, ei: 0.42 });
    const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.055, big ? 0.65 : 0.42, 6), toonMat(0x4a3326)); hilt.position.y = -0.1; weapon.add(hilt);
    const guard = new THREE.Mesh(new THREE.BoxGeometry(big ? 0.72 : 0.46, 0.12, 0.16), toonMat(0xf5cf6e)); guard.position.y = 0.18; addOutline(guard, 1.07); weapon.add(guard);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(big ? 0.28 : 0.14, big ? 1.85 : 1.32, 0.06), bladeM);
    blade.position.y = big ? 1.12 : 0.86; blade.castShadow = true; addOutline(blade, 1.06, 0x262438); weapon.add(blade);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(big ? 0.2 : 0.1, big ? 0.48 : 0.34, 4), bladeM);
    tip.position.y = big ? 2.26 : 1.66; tip.rotation.y = Math.PI / 4; tip.scale.set(1, 1, 0.38); addOutline(tip, 1.07, 0x262438); weapon.add(tip);
    armR.add(weapon);
  } else if (def.wType === 'bow') {
    weapon = new THREE.Group(); weapon.position.set(0, -0.45, 0.22);
    const arc = new THREE.Mesh(new THREE.TorusGeometry(0.65, 0.055, 6, 16, Math.PI * 1.1), toonMat(0x88d4ff, { em: elHex, ei: 0.28 }));
    arc.rotation.set(0, Math.PI / 2, -Math.PI * 0.55); addOutline(arc, 1.09); weapon.add(arc);
    armL.add(weapon);
  } else {
    orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), new THREE.MeshBasicMaterial({ color: elHex }));
    orb.position.set(0.62, 1.48, 0.35); addOutline(orb, 1.15, 0xffffff); body.add(orb);
  }

  // Khăn choàng / áo choàng sau lưng
  const cape = new THREE.Group(); cape.position.set(0, 1.54, -0.24);
  const cm = new THREE.Mesh(new THREE.BoxGeometry(0.58, 1.08, 0.05), toonMat(def.cape, { side: THREE.DoubleSide }));
  cm.position.y = -0.52; cape.add(cm); cape.rotation.x = 0.2; body.add(cape);

  // Cánh Gió (mở khi bấm Space lần 2 giữa không trung!)
  const glider = makeGlider(elHex);
  glider.position.set(0, 1.52, -0.25);
  body.add(glider);

  // Lá chắn Ngọc / Kết tinh
  const shieldDome = new THREE.Mesh(new THREE.SphereGeometry(1.38, 16, 12), new THREE.MeshBasicMaterial({ color: 0xf5c452, transparent: true, opacity: 0.24, side: THREE.DoubleSide, wireframe: true }));
  shieldDome.position.y = 1.15; shieldDome.visible = false; root.add(shieldDome);

  return { root, body, legL, legR, armL, armR, cape, weapon, orb, glider, vision, shieldDome };
}

export function animateAnimeHero(m, t, state) {
  if (!m) return;
  const { moving, sprinting, gliding, climbing, swimming, atkAnim, spin } = state;
  m.glider.visible = !!gliding;
  if (m.orb) { m.orb.position.y = 1.48 + Math.sin(t * 3.5) * 0.14; m.orb.rotation.y = t * 2.8; }
  m.vision.rotation.y = t * 2;
  if (gliding) {
    m.body.rotation.x = 0.52; m.body.rotation.y = 0;
    m.legL.rotation.x = 0.35; m.legR.rotation.x = 0.22;
    m.armL.rotation.z = 0.5; m.armR.rotation.z = -0.5;
    m.cape.rotation.x = 1.05 + Math.sin(t * 10) * 0.12;
  } else if (climbing) {
    const c = Math.sin(t * 10) * 0.55;
    m.body.rotation.x = 0.18; m.legL.rotation.x = c; m.legR.rotation.x = -c;
    m.armL.rotation.x = -1.8 + c * 0.5; m.armR.rotation.x = -1.8 - c * 0.5;
  } else if (swimming) {
    m.body.rotation.x = 1.15;
    const s = Math.sin(t * 8) * 0.6;
    m.legL.rotation.x = s; m.legR.rotation.x = -s;
    m.armL.rotation.x = -1.1 + s; m.armR.rotation.x = -1.1 - s;
  } else {
    const spd = sprinting ? 15 : 10, amp = sprinting ? 0.72 : 0.48;
    const sw = moving ? Math.sin(t * spd) * amp : 0;
    m.body.rotation.x = sprinting && moving ? 0.18 : 0;
    m.body.rotation.y = spin > 0 ? t * 24 : 0;
    m.body.position.y = moving ? Math.abs(Math.sin(t * spd)) * 0.08 : Math.sin(t * 2.6) * 0.03;
    m.legL.rotation.x = sw; m.legR.rotation.x = -sw;
    m.armL.rotation.z = 0; m.armR.rotation.z = 0;
    if (atkAnim > 0) { const u = 1 - atkAnim / 0.25; m.armR.rotation.x = -1.7 + u * 2.4; }
    else m.armR.rotation.x = -sw * 0.5;
    m.armL.rotation.x = sw * 0.45;
    m.cape.rotation.x = 0.2 + (moving ? (sprinting ? 0.65 : 0.35) : 0.05) + Math.sin(t * 5) * 0.08;
  }
}

/* ----- NPC ----- */
export function createNpcModel(id) {
  const col = id === 'chef' ? 0xf27d52 : 0x5c8ef2;
  const root = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.28, 1.0, 10), toonMat(col)); body.position.y = 0.9; body.castShadow = true; addOutline(body, 1.05); root.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 10), skinMat); head.position.y = 1.72; addOutline(head, 1.06); root.add(head);
  const hat = new THREE.Mesh(new THREE.ConeGeometry(0.38, 0.48, 8), toonMat(id === 'chef' ? 0xffffff : 0x2e4c80)); hat.position.y = 2.15; root.add(hat);
  return root;
}

/* ----- Quái Vật Cel-Shaded & Boss Cổ Long Hư Không Dvalos ----- */
export function createEnemyModel(type, el) {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const elHex = el ? ELEMENTS[el].hex : 0xa09cb0;
  const parts = { root, body, mats: [] };

  if (type.startsWith('slime_')) {
    const sm = toonMat(elHex, { em: elHex, ei: 0.25 }); parts.mats.push(sm);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.75, 16, 12, 0, TAU, 0, Math.PI * 0.72), sm);
    dome.position.y = 0.24; dome.castShadow = true; addOutline(dome, 1.06, 0x1f2838); body.add(dome);
    [-0.22, 0.22].forEach((ex) => { const eye = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 6), eyeDark); eye.position.set(ex, 0.56, 0.58); body.add(eye); });
  } else if (type === 'hilichurl' || type === 'hili_archer' || type === 'mitachurl') {
    const sc = type === 'mitachurl' ? 1.55 : 1.0; body.scale.setScalar(sc);
    const fur = toonMat(0x523f35); const mask = toonMat(0xf5efe0); parts.mats.push(fur);
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.28, 0.85, 8), fur); torso.position.y = 1.0; torso.castShadow = true; addOutline(torso, 1.06); body.add(torso);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), toonMat(0x28201e)); head.position.y = 1.65; body.add(head);
    const face = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.44, 0.14), mask); face.position.set(0, 1.66, 0.28); addOutline(face, 1.08); body.add(face);
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 0.04), new THREE.MeshBasicMaterial({ color: 0xff5a42 })); eye.position.set(0, 1.68, 0.36); body.add(eye);
    [-0.22, 0.22].forEach((hx) => { const horn = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.38, 5), mask); horn.position.set(hx, 1.98, 0.16); horn.rotation.z = hx > 0 ? -0.5 : 0.5; body.add(horn); });
    const w = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.35, 0.14), toonMat(type === 'hili_archer' ? 0xff7042 : 0x705642));
    w.position.set(0.46, 1.15, 0.28); w.rotation.x = 0.65; body.add(w);
  } else if (type === 'abyss_mage') {
    const robe = toonMat(0x366094); parts.mats.push(robe);
    const gown = new THREE.Mesh(new THREE.ConeGeometry(0.65, 1.65, 10), robe); gown.position.y = 1.2; gown.castShadow = true; addOutline(gown, 1.05); body.add(gown);
    const mask = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), toonMat(0xf5f5ff)); mask.position.y = 2.1; body.add(mask);
    const sh = new THREE.Mesh(new THREE.SphereGeometry(1.45, 14, 10), new THREE.MeshBasicMaterial({ color: 0x7ce6ff, transparent: true, opacity: 0.28, wireframe: true }));
    sh.position.y = 1.4; body.add(sh); parts.shieldMesh = sh;
  } else if (type === 'ruin_guard') {
    const brass = toonMat(0xb88f4c); parts.mats.push(brass);
    const core = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 0.85, 1.8, 8), brass); core.position.y = 2.1; core.castShadow = true; addOutline(core, 1.05); body.add(core);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffa638 })); eye.position.set(0, 2.25, 0.92); body.add(eye);
    [-1.25, 1.25].forEach((ax) => { const arm = new THREE.Mesh(new THREE.BoxGeometry(0.65, 1.9, 0.65), brass); arm.position.set(ax, 2.0, 0.15); arm.castShadow = true; addOutline(arm, 1.05); body.add(arm); });
  } else if (type === 'boss') {
    // Cổ Long Hư Không · Dvalos (Rồng cel-shaded khổng lồ sải cánh rộng!)
    const scaleM = toonMat(0x4c78c8, { em: 0x261e48, ei: 0.22 });
    const crystalM = new THREE.MeshBasicMaterial({ color: 0xc278ff });
    parts.mats.push(scaleM);
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(1.25, 3.8, 8, 12), scaleM);
    torso.rotation.x = Math.PI / 2; torso.position.y = 4.2; torso.castShadow = true; addOutline(torso, 1.04, 0x161c34); body.add(torso);
    const head = new THREE.Mesh(new THREE.ConeGeometry(1.05, 2.4, 7), scaleM);
    head.rotation.x = Math.PI / 2; head.position.set(0, 5.1, 3.2); head.castShadow = true; addOutline(head, 1.05); body.add(head);
    [-0.4, 0.4].forEach((ex) => { const e = new THREE.Mesh(new THREE.SphereGeometry(0.18, 6, 6), new THREE.MeshBasicMaterial({ color: 0x7df7ff })); e.position.set(ex, 5.3, 3.55); body.add(e); });
    const spike = new THREE.Mesh(new THREE.OctahedronGeometry(0.65, 0), crystalM); spike.position.set(0, 5.8, -0.5); body.add(spike);
    const wingG = (side) => {
      const wg = new THREE.Group(); wg.position.set(side * 1.15, 4.9, 0.2);
      const wm = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.16, 2.8), toonMat(0x6ec0f5, { em: 0x6c42b8, ei: 0.25 }));
      wm.position.x = side * 2.8; wm.castShadow = true; addOutline(wm, 1.03, 0x1a2648); wg.add(wm);
      return wg;
    };
    parts.wingL = wingG(-1); parts.wingR = wingG(1); body.add(parts.wingL, parts.wingR);
    parts.tail = new THREE.Mesh(new THREE.ConeGeometry(0.8, 3.4, 6), scaleM); parts.tail.rotation.x = -Math.PI / 2; parts.tail.position.set(0, 4.0, -3.5); body.add(parts.tail);
  }
  return parts;
}

export function animateEnemy(e, t) {
  const m = e.model; if (!m) return;
  if (e.frozen > 0) return;
  if (e.type.startsWith('slime_')) {
    const hop = Math.abs(Math.sin(t * 4.5 + e.seed));
    m.body.position.y = hop * 0.45;
    m.body.scale.set(1 - hop * 0.1, 0.88 + hop * 0.24, 1 - hop * 0.1);
  } else if (e.type === 'boss') {
    const fl = Math.sin(t * 3.8) * 0.42;
    if (m.wingL) { m.wingL.rotation.z = fl; m.wingR.rotation.z = -fl; }
    m.body.position.y = Math.sin(t * 2.0) * 0.75;
    if (m.tail) m.tail.rotation.y = Math.sin(t * 3.2) * 0.25;
  } else {
    m.body.position.y = e.state === 'chase' ? Math.abs(Math.sin(t * 9 + e.seed)) * 0.14 : Math.sin(t * 2.5 + e.seed) * 0.05;
  }
  if (m.shieldMesh) m.shieldMesh.visible = e.shield > 0;
}
