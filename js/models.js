'use strict';
import * as THREE from 'three';
import { ELEMENTS, HERO_DEFS } from './data.js';
import { toonMat, makeAnimeCharMat, makeAnimeEyeTex, addOutline } from './toon.js';
import { TAU } from './core.js';
import { makeGuardShield, makeStunHalo } from './vfx.js';

const skinMat = new THREE.MeshBasicMaterial({ color: 0xffdfbe });
const blushMat = new THREE.MeshBasicMaterial({ color: 0xf48b94, transparent: true, opacity: 0.42, side: THREE.DoubleSide, depthWrite: false });
const mouthMat = new THREE.MeshBasicMaterial({ color: 0xa45452, side: THREE.DoubleSide });
const eyeDark = new THREE.MeshBasicMaterial({ color: 0x1c1b2c });
let globalWingTex = null, globalShadowTex = null;
export function setModelTextures(tex) {
  globalWingTex = tex.wingTex || null;
  globalShadowTex = tex.shadowBlobTex || null;
}

export function addContactShadow(parent, radius = 0.72) {
  if (!globalShadowTex) return;
  const sm = new THREE.Mesh(
    new THREE.PlaneGeometry(radius * 2, radius * 2),
    new THREE.MeshBasicMaterial({ map: globalShadowTex, transparent: true, depthWrite: false, opacity: 0.85 })
  );
  sm.rotation.x = -Math.PI / 2; sm.position.y = 0.04;
  parent.add(sm);
}

export function makeHeroWeapon(def, elHex) {
  const goldM = makeAnimeCharMat(0xf5cc62, { r: 0.20, m: 0.92, env: 1.15, rim: 0xfff8d8, rimStr: 0.32 });
  const darkMetal = makeAnimeCharMat(0x28263a, { r: 0.34, m: 0.72, env: 0.65, rim: elHex, rimStr: 0.22 });
  const gemM = new THREE.MeshBasicMaterial({ color: elHex });
  if (def.wType === 'sword' || def.wType === 'claymore') {
    const big = def.wType === 'claymore';
    const w = new THREE.Group();
    const s = big ? 1.32 : 1.0;
    const bladeM = new THREE.MeshStandardMaterial({
      color: big ? 0xffe4b8 : 0xf2f8ff, metalness: 0.92, roughness: 0.14,
      envMapIntensity: 1.35, emissive: elHex, emissiveIntensity: 0.24,
    });
    // Wrapped tapered grip + faceted crystal pommel
    const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.026 * s, 0.032 * s, 0.38 * s, 10), darkMetal);
    hilt.position.y = -0.10 * s; w.add(hilt);
    const pommel = new THREE.Mesh(new THREE.OctahedronGeometry(0.055 * s, 0), goldM);
    pommel.position.y = -0.31 * s; pommel.scale.set(1, 1.3, 1); w.add(pommel);
    // Sculpted swept winged crossguard
    const gSh = new THREE.Shape();
    gSh.moveTo(-0.26 * s, 0.02 * s);
    gSh.quadraticCurveTo(-0.14 * s, 0.10 * s, 0, 0.08 * s);
    gSh.quadraticCurveTo(0.14 * s, 0.10 * s, 0.26 * s, 0.02 * s);
    gSh.quadraticCurveTo(0.16 * s, -0.05 * s, 0, -0.02 * s);
    gSh.quadraticCurveTo(-0.16 * s, -0.05 * s, -0.26 * s, 0.02 * s);
    const gGeo = new THREE.ExtrudeGeometry(gSh, { depth: 0.045 * s, bevelEnabled: true, bevelThickness: 0.014 * s, bevelSize: 0.012 * s, bevelSegments: 2 });
    gGeo.center();
    const guard = new THREE.Mesh(gGeo, goldM); guard.position.y = 0.11 * s; w.add(guard);
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.052 * s, 0), gemM);
    gem.position.set(0, 0.11 * s, 0); gem.scale.set(0.85, 1.2, 0.85); w.add(gem);
    // Sculpted Genshin fantasy blade (flared ricasso -> tapered diamond waist -> dramatic leaf point!)
    const bSh = new THREE.Shape();
    const bw = big ? 0.125 : 0.072, bl = big ? 1.52 : 1.32;
    bSh.moveTo(-bw * 0.85, 0);
    bSh.lineTo(-bw * 1.18, bl * 0.16);
    bSh.lineTo(-bw * 0.78, bl * 0.28);
    bSh.lineTo(-bw * 0.96, bl * 0.72);
    bSh.quadraticCurveTo(-bw * 0.52, bl * 0.90, 0, bl * 1.14);
    bSh.quadraticCurveTo(bw * 0.52, bl * 0.90, bw * 0.96, bl * 0.72);
    bSh.lineTo(bw * 0.78, bl * 0.28);
    bSh.lineTo(bw * 1.18, bl * 0.16);
    bSh.lineTo(bw * 0.85, 0);
    bSh.closePath();
    const bGeo = new THREE.ExtrudeGeometry(bSh, { depth: 0.022 * s, bevelEnabled: true, bevelThickness: 0.018 * s, bevelSize: 0.014 * s, bevelSegments: 2 });
    bGeo.translate(0, 0.13 * s, -0.011 * s);
    const blade = new THREE.Mesh(bGeo, bladeM); blade.castShadow = true; w.add(blade);
    // Glowing elemental fuller spine + sculpted luminous edge aura
    const fSh = new THREE.Shape();
    fSh.moveTo(-bw * 0.24, bl * 0.06); fSh.lineTo(0, bl * 0.92); fSh.lineTo(bw * 0.24, bl * 0.06); fSh.closePath();
    const fGeo = new THREE.ExtrudeGeometry(fSh, { depth: 0.068 * s, bevelEnabled: false });
    fGeo.translate(0, 0.13 * s, -0.034 * s);
    w.add(new THREE.Mesh(fGeo, gemM));
    const auraGeo = bGeo.clone();
    const bladeAura = new THREE.Mesh(auraGeo, new THREE.MeshBasicMaterial({ color: elHex, transparent: true, opacity: 0.34, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    bladeAura.scale.set(1.24, 1.04, 1.9);
    bladeAura.position.y = -0.02;
    w.add(bladeAura);
    w.userData.bladeAura = bladeAura;
    return w;
  } else if (def.wType === 'bow') {
    const w = new THREE.Group(); w.userData.isBow = true;
    const limbM = makeAnimeCharMat(0xbceaff, { m: 0.85, r: 0.16, env: 1.2, em: elHex, ei: 0.28 });
    // Sculpted recurve bow curve (upper + lower celestial wings!)
    const pts = [
      new THREE.Vector3(0, -0.78, -0.22),
      new THREE.Vector3(0, -0.52, 0.04),
      new THREE.Vector3(0, -0.18, 0.18),
      new THREE.Vector3(0, 0, 0.14),
      new THREE.Vector3(0, 0.18, 0.18),
      new THREE.Vector3(0, 0.52, 0.04),
      new THREE.Vector3(0, 0.78, -0.22),
    ];
    const bowCurve = new THREE.CatmullRomCurve3(pts);
    const arc = new THREE.Mesh(new THREE.TubeGeometry(bowCurve, 26, 0.036, 8, false), limbM);
    arc.castShadow = true; w.add(arc);
    // Golden accent ornaments at grip & limb tips
    [0, -0.52, 0.52].forEach((yy, idx) => {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(idx === 0 ? 0.055 : 0.044, 0.014, 6, 14), goldM);
      ring.rotation.x = Math.PI / 2; ring.position.set(0, yy, idx === 0 ? 0.14 : 0.04); w.add(ring);
    });
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.06, 0), gemM); gem.position.set(0, 0, 0.22); w.add(gem);
    const str = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 1.56, 5), new THREE.MeshBasicMaterial({ color: 0xe6fbff, transparent: true, opacity: 0.9 }));
    str.position.set(0, 0, -0.22); w.add(str);
    // Floating luminous nocked elemental arrow
    const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.034, 0.92, 5), new THREE.MeshBasicMaterial({ color: elHex, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending }));
    arrow.rotation.x = Math.PI / 2; arrow.position.set(0, 0, 0.26); w.add(arrow);
    w.userData.bladeAura = arrow;
    return w;
  }
  return null;
}

/* Tạo đầu anime thon cằm (egg-jaw chin taper thay vì quả cầu tròn xoe!) */
function makeAnimeHeadGeo() {
  const geo = new THREE.SphereGeometry(0.268, 26, 20);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    if (y < 0) {
      const k = Math.min(1, -y / 0.268);
      x *= 1.0 - k * 0.28; // narrower sculpted anime jaw!
      z *= 1.0 - k * 0.14;
      y -= k * 0.025;      // gentle cute chin point
    }
    pos.setXYZ(i, x * 0.96, y * 1.02, z * 0.95);
  }
  geo.computeVertexNormals();
  return geo;
}

/* Tạo lọn tóc cong thon mượt (TubeGeometry thu nhỏ dần về ngọn thay cho hình nón góc cạnh!) */
function makeHairLock(points, baseR, segs, mat, wideX = 1.0, flatZ = 1.0) {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  const geo = new THREE.TubeGeometry(curve, segs, 1.0, 7, false);
  const pos = geo.attributes.position;
  const center = new THREE.Vector3();
  const v = new THREE.Vector3();
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    curve.getPointAt(t, center);
    const r = baseR * Math.pow(1.0 - t * 0.88, 0.72);
    for (let j = 0; j <= 7; j++) {
      const idx = i * 8 + j;
      v.fromBufferAttribute(pos, idx).sub(center);
      v.x *= r * wideX; v.y *= r; v.z *= r * flatZ;
      v.add(center);
      pos.setXYZ(idx, v.x, v.y, v.z);
    }
  }
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, mat);
}

/* Tạo váy xếp ly lượn sóng mềm mại thay cho hình nón trơn */
function makePleatedSkirt(rTop, rBot, h, pleats, mat) {
  const segR = pleats * 4, segY = 5;
  const geo = new THREE.CylinderGeometry(rTop, rBot, h, segR, segY, true);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const t = 0.5 - y / h;
    const ang = Math.atan2(z, x);
    const amp = (0.015 + t * 0.048) * Math.sin(ang * pleats);
    const rad = Math.hypot(x, z) + amp;
    pos.setX(i, Math.cos(ang) * rad);
    pos.setZ(i, Math.sin(ang) * rad);
  }
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, mat);
}

/* ----- Cánh Gió lông vũ gradient phát sáng (Wind Glider) ----- */
export function makeGlider(colorHex) {
  const g = new THREE.Group();
  const wMat = new THREE.MeshBasicMaterial({
    color: colorHex, map: globalWingTex, side: THREE.DoubleSide, transparent: true, opacity: 0.94, depthWrite: false,
  });
  [-1, 1].forEach((side) => {
    const wg = new THREE.Group(); wg.position.set(side * 0.14, 0.08, -0.08);
    const wing = new THREE.Mesh(new THREE.PlaneGeometry(2.35, 1.35), wMat);
    wing.position.set(side * 1.15, 0.05, 0); wing.rotation.x = -Math.PI * 0.38; wing.scale.x = side;
    const clasp = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), new THREE.MeshBasicMaterial({ color: 0xffe696 }));
    clasp.position.set(side * 0.12, 0.12, 0.05);
    wg.add(wing, clasp); g.add(wg);
  });
  g.visible = false;
  return g;
}

/* ----- 8 Nhân Vật Anime Tạo Hình Mềm Mại (Lathe Torso + Tóc Lọn Cong + Mắt 128px + Kiếm Sắc Nét!) ----- */
export function createAnimeHero(heroId) {
  const def = HERO_DEFS.find((h) => h.id === heroId) || HERO_DEFS[0];
  const elHex = ELEMENTS[def.el].hex;
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);

  const outfitM = makeAnimeCharMat(def.outfit, { r: 0.62, m: 0.05, env: 0.08, rim: elHex, rimStr: 0.24 });
  const accM = makeAnimeCharMat(def.accent, { r: 0.56, m: 0.08, env: 0.1, rim: 0xfff5d8, rimStr: 0.22, side: THREE.DoubleSide });
  // 3-tone anime hair shader: warm sunlit glow + clean subtle shadow tint (no olive cast on blonde!)
  const hairSh = def.id === 'traveler' ? 0xb58654 : def.id === 'nhamquan' ? 0x6b5040 : 0x5c5280;
  const hairM = makeAnimeCharMat(def.hair, { r: 0.72, m: 0.0, env: 0.04, rim: 0xfff6dc, rimPow: 3.2, rimStr: 0.24, em: def.hair, ei: 0.22, shadow: hairSh, angelRing: true });
  const goldM = makeAnimeCharMat(0xf4c85b, { r: 0.24, m: 0.9, env: 0.95, rim: 0xffffff, rimStr: 0.25 });
  const bootM = makeAnimeCharMat(0x2c2838, { r: 0.52, m: 0.12, env: 0.18 });

  // Đôi chân thon tỷ lệ anime + giày cao cổ viền vàng
  const legL = new THREE.Group(); legL.position.set(-0.125, 0.86, 0);
  const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.082, 0.29, 6, 12), skinMat); thigh.position.y = -0.18; thigh.castShadow = true; legL.add(thigh);
  const boot = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.068, 0.45, 12), bootM); boot.position.y = -0.53; boot.castShadow = true; addOutline(boot, 1.035, 0x261d24); legL.add(boot);
  const foot = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, 0.19), bootM); foot.position.set(0, -0.74, 0.05); legL.add(foot);
  const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.092, 0.017, 6, 14), goldM); cuff.rotation.x = Math.PI / 2; cuff.position.y = -0.32; legL.add(cuff);
  body.add(legL);
  const legR = legL.clone(); legR.position.x = 0.125; body.add(legR);

  // Thân eo liền khối LatheGeometry (không còn bậc nối gây chấm trắng!)
  const torsoPts = [
    new THREE.Vector2(0.18, 0.86),
    new THREE.Vector2(0.165, 1.02),
    new THREE.Vector2(0.20, 1.22),
    new THREE.Vector2(0.235, 1.38),
    new THREE.Vector2(0.21, 1.50),
    new THREE.Vector2(0.11, 1.56),
  ];
  const torso = new THREE.Mesh(new THREE.LatheGeometry(torsoPts, 18), outfitM);
  torso.castShadow = true; addOutline(torso, 1.03, 0x2f2536); body.add(torso);

  // Cổ thanh thoát + viền cổ áo + đai lưng vàng + đá ngực
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.08, 0.18, 12), skinMat); neck.position.y = 1.60; body.add(neck);
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.135, 0.032, 8, 18), accM); collar.rotation.x = Math.PI / 2; collar.position.y = 1.52; body.add(collar);
  const brooch = new THREE.Mesh(new THREE.OctahedronGeometry(0.055, 0), new THREE.MeshBasicMaterial({ color: elHex })); brooch.position.set(0, 1.44, 0.21); body.add(brooch);
  const sash = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.034, 8, 20), goldM); sash.rotation.x = Math.PI / 2; sash.position.y = 0.96; body.add(sash);

  // Váy xếp ly 2 lớp lượn sóng + viền vàng gấu váy
  const skirt = makePleatedSkirt(0.19, 0.45, 0.56, 10, accM);
  skirt.position.y = 0.72; skirt.castShadow = true; body.add(skirt);
  const underSkirt = makePleatedSkirt(0.17, 0.37, 0.48, 8, outfitM);
  underSkirt.position.y = 0.76; body.add(underSkirt);
  const hem = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.015, 6, 28), goldM); hem.rotation.x = Math.PI / 2; hem.position.y = 0.46; body.add(hem);

  // Ngọc Vision phát sáng + khung vàng nhỏ bên hông
  const vision = new THREE.Mesh(new THREE.OctahedronGeometry(0.085, 0), new THREE.MeshBasicMaterial({ color: elHex }));
  vision.position.set(0.25, 0.97, 0.16); body.add(vision);
  const vRim = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.016, 6, 14), goldM); vRim.position.copy(vision.position); body.add(vRim);

  // Đầu anime thon cằm + Mắt vẽ 256px + Lông mày + Má hồng + Miệng cười + Tóc lọn cong mượt!
  const headG = new THREE.Group(); headG.position.set(0, 1.88, 0);
  const head = new THREE.Mesh(makeAnimeHeadGeo(), skinMat);
  head.castShadow = true; addOutline(head, 1.026, 0x4e352e); headG.add(head);

  const eyeTex = makeAnimeEyeTex(elHex);
  const eyeMat = new THREE.MeshBasicMaterial({ map: eyeTex, transparent: true, depthTest: true, side: THREE.DoubleSide });
  [-0.088, 0.088].forEach((ex) => {
    const ep = new THREE.Mesh(new THREE.PlaneGeometry(0.118, 0.122), eyeMat);
    ep.position.set(ex, -0.015, 0.258); ep.rotation.y = ex > 0 ? 0.24 : -0.24; headG.add(ep);
  });
  const browM = new THREE.MeshBasicMaterial({ color: 0x5c3c2e, side: THREE.DoubleSide });
  [-0.092, 0.092].forEach((bx) => {
    const br = new THREE.Mesh(new THREE.PlaneGeometry(0.085, 0.012), browM);
    br.position.set(bx, 0.068, 0.264); br.rotation.y = bx > 0 ? 0.22 : -0.22; br.rotation.z = bx > 0 ? -0.10 : 0.10; headG.add(br);
  });
  [-0.128, 0.128].forEach((bx) => {
    const bl = new THREE.Mesh(new THREE.CircleGeometry(0.032, 10), blushMat);
    bl.scale.set(1.45, 0.62, 1); bl.position.set(bx, -0.076, 0.248); bl.rotation.y = bx > 0 ? 0.34 : -0.34; headG.add(bl);
  });
  const noseDot = new THREE.Mesh(new THREE.CircleGeometry(0.008, 6), new THREE.MeshBasicMaterial({ color: 0xc9927a }));
  noseDot.position.set(0, -0.055, 0.254); headG.add(noseDot);
  const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.005, 6, 12, Math.PI * 0.8), mouthMat);
  mouth.position.set(0, -0.108, 0.242); mouth.rotation.z = Math.PI * 1.1; headG.add(mouth);

  // Vòm tóc mượt phủ kín sau gáy & đỉnh đầu (màu no nê, KHÔNG loé sáng bạc!)
  const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.284, 24, 18, 0, TAU, 0, Math.PI * 0.68), hairM);
  hairCap.position.set(0, 0.02, -0.02); hairCap.rotation.x = -0.38; headG.add(hairCap);
  const hairBack = new THREE.Mesh(new THREE.SphereGeometry(0.268, 20, 14), hairM);
  hairBack.scale.set(1.02, 0.96, 0.86); hairBack.position.set(0, -0.04, -0.09); headG.add(hairBack);

  // 5 dải tóc mái rộng dẹt mịn rủ cao vừa phải để lộ nhẹ lông mày & đôi mắt lấp lánh (gốc giấu gọn trong hairCap!)
  for (let i = -2; i <= 2; i++) {
    const x = i * 0.088;
    const tipY = i === 0 ? 0.098 : Math.abs(i) === 1 ? 0.118 : 0.092;
    headG.add(makeHairLock([
      [x * 0.65, 0.22, 0.10],
      [x * 0.96, 0.19, 0.232 - Math.abs(i) * 0.015],
      [x * 1.02, tipY, 0.266 - Math.abs(i) * 0.022],
    ], 0.056, 6, hairM, 1.35, 0.56));
  }
  // 2 lọn tóc mai dài ôm 2 bên má thanh thoát
  [-1, 1].forEach((side) => {
    headG.add(makeHairLock([
      [side * 0.215, 0.17, 0.09],
      [side * 0.258, -0.02, 0.11],
      [side * 0.22, -0.26, 0.10],
    ], 0.062, 7, hairM));
  });
  // Cọng tóc ngố ahoge cong đáng yêu trên đỉnh đầu
  headG.add(makeHairLock([[0, 0.28, 0.0], [0.05, 0.40, -0.03], [0.13, 0.36, -0.05]], 0.028, 5, hairM));

  // Kiểu tóc đặc trưng cho từng nhân vật trong 8 tướng
  if (def.id === 'traveler') {
    headG.add(makeHairLock([[0, 0.02, -0.27], [0, -0.34, -0.32], [0.02, -0.78, -0.28]], 0.095, 8, hairM));
    const clip = new THREE.Mesh(new THREE.OctahedronGeometry(0.055, 0), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    clip.position.set(0.21, 0.15, 0.15); headG.add(clip);
    const flower = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.018, 6, 6), new THREE.MeshBasicMaterial({ color: 0x7efce0 }));
    flower.position.set(0.21, 0.15, 0.15); headG.add(flower);
  } else if (def.id === 'diemly') {
    headG.add(makeHairLock([[0, 0.14, -0.27], [0, -0.10, -0.45], [0, -0.62, -0.52]], 0.13, 9, hairM));
    const bow = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.09, 0.07), goldM); bow.position.set(0, 0.18, -0.28); headG.add(bow);
  } else if (def.id === 'bangdao') {
    [-0.22, 0.22].forEach((sx) => headG.add(makeHairLock([[sx, 0.08, -0.06], [sx * 1.15, -0.18, -0.08], [sx * 0.92, -0.42, -0.04]], 0.085, 6, hairM)));
  } else if (def.id === 'hailam') {
    headG.add(makeHairLock([[0, 0.05, -0.27], [0, -0.32, -0.35], [0, -0.82, -0.30]], 0.14, 9, hairM));
    const fin = new THREE.Mesh(new THREE.OctahedronGeometry(0.085, 0), goldM); fin.position.set(0, 0.34, 0.06); headG.add(fin);
  } else if (def.id === 'nhamquan') {
    headG.add(makeHairLock([[0, 0.02, -0.26], [0, -0.42, -0.30], [0, -0.95, -0.26]], 0.095, 9, hairM));
    const crown = new THREE.Mesh(new THREE.TorusGeometry(0.275, 0.026, 6, 18), goldM); crown.rotation.x = Math.PI / 2; crown.position.y = 0.23; headG.add(crown);
  } else if (def.id === 'thaomien') {
    const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.36, 5), toonMat(0x7be856)); leaf.position.set(0.18, 0.36, 0.04); leaf.rotation.z = -0.5; headG.add(leaf);
    [-0.23, 0.23].forEach((sx) => headG.add(makeHairLock([[sx, 0.08, -0.08], [sx * 1.18, -0.22, -0.12], [sx * 1.0, -0.58, -0.06]], 0.08, 7, hairM)));
  } else if (def.id === 'phongvu') {
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.50, 0.50, 0.045, 20), toonMat(0x286e54)); brim.position.y = 0.24; headG.add(brim);
    const crownH = new THREE.Mesh(new THREE.ConeGeometry(0.27, 0.32, 16), toonMat(0x286e54)); crownH.position.y = 0.39; headG.add(crownH);
    const feather = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.52, 4), toonMat(0xffffff)); feather.position.set(0.28, 0.44, -0.04); feather.rotation.z = -0.65; headG.add(feather);
  } else {
    [-0.25, 0.25].forEach((sx) => headG.add(makeHairLock([[sx, 0.10, -0.08], [sx * 1.35, -0.18, -0.14], [sx * 1.18, -0.66, -0.10]], 0.085, 8, hairM)));
  }
  body.add(headG);

  // Tay nối sát vào vai (không còn khoảng hở hay scale âm làm ngược pháp tuyến!)
  const makeArm = (side) => {
    const ag = new THREE.Group(); ag.position.set(side * 0.245, 1.44, 0);
    const sh = new THREE.Mesh(new THREE.SphereGeometry(0.082, 10, 8), accM); sh.scale.set(1.05, 0.9, 1.0); ag.add(sh);
    const sl = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.38, 6, 10), outfitM); sl.position.set(side * 0.025, -0.22, 0); sl.rotation.z = side * 0.08; ag.add(sl);
    const sc = new THREE.Mesh(new THREE.TorusGeometry(0.064, 0.015, 6, 12), goldM); sc.rotation.x = Math.PI / 2; sc.position.set(side * 0.04, -0.40, 0); ag.add(sc);
    const hd = new THREE.Mesh(new THREE.SphereGeometry(0.056, 8, 8), skinMat); hd.position.set(side * 0.045, -0.47, 0); ag.add(hd);
    return ag;
  };
  const armL = makeArm(-1); body.add(armL);
  const armR = makeArm(1); body.add(armR);

  // Vũ khí kim loại sáng phản chiếu IBL — cầm đúng góc tự nhiên bên tay phải!
  let weapon = null, orb = null;
  if (def.wType === 'sword' || def.wType === 'claymore') {
    const big = def.wType === 'claymore';
    weapon = new THREE.Group();
    weapon.position.set(0.05, -0.47, 0.04);
    weapon.rotation.set(Math.PI * 0.56, 0.0, -0.44);
    const bladeM = new THREE.MeshStandardMaterial({ color: big ? 0xffd088 : 0xeef6ff, metalness: 0.92, roughness: 0.14, envMapIntensity: 1.2, emissive: elHex, emissiveIntensity: 0.16 });
    const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.034, big ? 0.56 : 0.34, 8), bootM); hilt.position.y = -0.08; weapon.add(hilt);
    const pommel = new THREE.Mesh(new THREE.OctahedronGeometry(0.048, 0), goldM); pommel.position.y = big ? -0.36 : -0.25; weapon.add(pommel);
    const guard = new THREE.Mesh(new THREE.BoxGeometry(big ? 0.56 : 0.34, 0.055, 0.075), goldM); guard.position.y = 0.10; weapon.add(guard);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(big ? 0.23 : 0.12, big ? 1.75 : 1.22, 0.052), bladeM); blade.position.y = big ? 0.98 : 0.72; blade.castShadow = true; weapon.add(blade);
    const fuller = new THREE.Mesh(new THREE.BoxGeometry(big ? 0.06 : 0.032, big ? 1.48 : 0.98, 0.06), new THREE.MeshBasicMaterial({ color: elHex })); fuller.position.y = big ? 0.98 : 0.72; weapon.add(fuller);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(big ? 0.162 : 0.086, big ? 0.42 : 0.30, 4), bladeM); tip.position.y = big ? 2.06 : 1.48; tip.rotation.y = Math.PI / 4; tip.scale.set(1, 1, 0.42); weapon.add(tip);
    armR.add(weapon);
  } else if (def.wType === 'bow') {
    weapon = new THREE.Group(); weapon.position.set(-0.04, -0.45, 0.18);
    const arc = new THREE.Mesh(new THREE.TorusGeometry(0.64, 0.045, 8, 20, Math.PI * 1.15), makeAnimeCharMat(0xa8e2ff, { m: 0.8, r: 0.2, env: 1.0, em: elHex, ei: 0.22 }));
    arc.rotation.set(0, Math.PI / 2, -Math.PI * 0.57); weapon.add(arc);
    const str = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 1.2, 4), new THREE.MeshBasicMaterial({ color: 0xfff8de })); str.position.set(0, 0, -0.15); weapon.add(str);
    armL.add(weapon);
  } else {
    orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), new THREE.MeshStandardMaterial({ color: elHex, emissive: elHex, emissiveIntensity: 0.75, roughness: 0.12, metalness: 0.75, envMapIntensity: 1.1 }));
    orb.position.set(0.56, 1.46, 0.32);
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.30, 0.02, 6, 18), goldM); orb.add(halo);
    body.add(orb);
  }

  // Khăn choàng lụa 2 đuôi mềm mại
  const cape = new THREE.Group(); cape.position.set(0, 1.50, -0.18);
  const cmShape = new THREE.Shape();
  cmShape.moveTo(-0.20, 0); cmShape.lineTo(0.20, 0); cmShape.quadraticCurveTo(0.35, -0.62, 0.26, -1.10);
  cmShape.lineTo(0, -0.90); cmShape.lineTo(-0.26, -1.10); cmShape.quadraticCurveTo(-0.35, -0.62, -0.20, 0);
  const cm = new THREE.Mesh(new THREE.ShapeGeometry(cmShape), makeAnimeCharMat(def.cape, { side: THREE.DoubleSide, env: 0.06, rim: elHex, rimStr: 0.2 }));
  cape.add(cm); cape.rotation.x = 0.20; body.add(cape);

  const glider = makeGlider(elHex); glider.position.set(0, 1.48, -0.22); body.add(glider);
  const shieldDome = new THREE.Mesh(new THREE.SphereGeometry(1.38, 16, 12), new THREE.MeshBasicMaterial({ color: 0xf5c452, transparent: true, opacity: 0.24, side: THREE.DoubleSide, wireframe: true }));
  shieldDome.position.y = 1.15; shieldDome.visible = false; root.add(shieldDome);
  const guardShield = makeGuardShield(elHex); root.add(guardShield);
  const stunHalo = makeStunHalo(); root.add(stunHalo);
  addContactShadow(root, 0.72);

  return { root, body, legL, legR, armL, armR, cape, weapon, orb, glider, vision, shieldDome, guardShield, stunHalo };
}

export function animateAnimeHero(m, t, state) {
  if (!m) return;
  const { moving, sprinting, gliding, climbing, swimming, atkAnim, spin, blocking, guardHeat = 0, stunned, mounting } = state;
  m.glider.visible = !!gliding;
  if (m.guardShield) {
    m.guardShield.visible = !!blocking && !stunned;
    if (m.guardShield.visible && m.guardShield.userData?.mat) {
      m.guardShield.userData.mat.uniforms.uTime.value = t;
      m.guardShield.userData.mat.uniforms.uHeat.value = guardHeat;
    }
  }
  if (m.stunHalo) {
    m.stunHalo.visible = !!stunned;
    if (stunned) { m.stunHalo.rotation.y = t * 5.2; m.stunHalo.position.y = 2.18 + Math.sin(t * 8) * 0.06; }
  }
  if (m.orb) { m.orb.position.y = 1.46 + Math.sin(t * 3.5) * 0.14; m.orb.rotation.y = t * 2.8; }
  m.vision.rotation.y = t * 2;
  if (stunned) {
    m.body.rotation.x = 0.22; m.body.rotation.z = Math.sin(t * 7.5) * 0.16;
    m.armL.rotation.x = 0.3; m.armR.rotation.x = 0.3;
    return;
  }
  if (mounting) {
    m.body.rotation.x = moving ? 0.22 : 0.06;
    m.body.rotation.y = -0.58;
    m.body.rotation.z = 0;
    m.body.position.y = 0.36 + Math.sin(t * 4.5) * 0.06;
    m.legL.rotation.x = -0.28; m.legR.rotation.x = 0.28;
    m.armL.rotation.x = -0.2; m.armL.rotation.z = 0.85;
    m.armR.rotation.x = 0.2; m.armR.rotation.z = -0.85;
    m.cape.rotation.x = 0.85 + Math.sin(t * 10) * 0.14;
    return;
  }
  m.body.rotation.z = 0;
  if (blocking) {
    m.body.rotation.x = 0.14; m.body.position.y = -0.05;
    m.armR.rotation.x = -1.25; m.armR.rotation.z = 0.45;
    m.armL.rotation.x = -1.15; m.armL.rotation.z = -0.35;
    return;
  }
  if (gliding) {
    m.body.rotation.x = 0.52; m.body.rotation.y = 0;
    m.legL.rotation.x = 0.35; m.legR.rotation.x = 0.22;
    m.armL.rotation.z = 0.48; m.armR.rotation.z = -0.48;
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
    m.body.position.y = moving ? Math.abs(Math.sin(t * spd)) * 0.08 : Math.sin(t * 2.6) * 0.025;
    m.legL.rotation.x = sw; m.legR.rotation.x = -sw;
    m.armL.rotation.z = 0.06; m.armR.rotation.z = -0.06;
    if (atkAnim > 0) { const u = 1 - atkAnim / 0.25; m.armR.rotation.x = -1.7 + u * 2.4; }
    else m.armR.rotation.x = -sw * 0.5;
    m.armL.rotation.x = sw * 0.45;
    m.cape.rotation.x = 0.20 + (moving ? (sprinting ? 0.62 : 0.32) : 0.05) + Math.sin(t * 4.5) * 0.06;
  }
}

export function createNpcModel(id) {
  const col = id === 'chef' ? 0xf27d52 : 0x5c8ef2;
  const root = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.24, 1.0, 12), makeAnimeCharMat(col)); body.position.y = 0.9; body.castShadow = true; root.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.27, 16, 14), skinMat); head.position.y = 1.72; addOutline(head, 1.03, 0x4b332c); root.add(head);
  const hat = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.46, 12), makeAnimeCharMat(id === 'chef' ? 0xffffff : 0x2e4c80)); hat.position.y = 2.15; root.add(hat);
  addContactShadow(root, 0.65);
  return root;
}

export function createEnemyModel(type, el) {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const elHex = el ? ELEMENTS[el].hex : 0xa09cb0;
  const parts = { root, body, mats: [] };
  if (type.startsWith('slime_')) {
    const sm = new THREE.MeshPhysicalMaterial({ color: elHex, roughness: 0.14, clearcoat: 1.0, clearcoatRoughness: 0.08, transparent: true, opacity: 0.86, envMapIntensity: 0.9, emissive: elHex, emissiveIntensity: 0.16 });
    parts.mats.push(sm);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.75, 18, 14, 0, TAU, 0, Math.PI * 0.72), sm);
    dome.position.y = 0.24; dome.castShadow = true; body.add(dome);
    const inner = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffff })); inner.position.y = 0.48; body.add(inner);
    [-0.22, 0.22].forEach((ex) => { const eye = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 6), eyeDark); eye.position.set(ex, 0.56, 0.58); body.add(eye); });
  } else if (type === 'hilichurl' || type === 'hili_archer' || type === 'mitachurl') {
    const sc = type === 'mitachurl' ? 1.55 : 1.0; body.scale.setScalar(sc);
    const fur = makeAnimeCharMat(0x523f35, { r: 0.82 }); const mask = makeAnimeCharMat(0xf5efe0, { r: 0.6 }); parts.mats.push(fur);
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.28, 0.85, 10), fur); torso.position.y = 1.0; torso.castShadow = true; addOutline(torso, 1.03); body.add(torso);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), makeAnimeCharMat(0x28201e)); head.position.y = 1.65; body.add(head);
    const face = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.44, 0.14), mask); face.position.set(0, 1.66, 0.28); body.add(face);
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 0.04), new THREE.MeshBasicMaterial({ color: 0xff5a42 })); eye.position.set(0, 1.68, 0.36); body.add(eye);
    [-0.22, 0.22].forEach((hx) => { const horn = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.38, 6), mask); horn.position.set(hx, 1.98, 0.16); horn.rotation.z = hx > 0 ? -0.5 : 0.5; body.add(horn); });
    const w = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.35, 0.14), makeAnimeCharMat(type === 'hili_archer' ? 0xff7042 : 0x705642));
    w.position.set(0.46, 1.15, 0.28); w.rotation.x = 0.65; body.add(w);
  } else if (type === 'abyss_mage') {
    const robe = makeAnimeCharMat(0x366094, { rim: 0x7ce6ff }); parts.mats.push(robe);
    const gown = new THREE.Mesh(new THREE.ConeGeometry(0.65, 1.65, 12), robe); gown.position.y = 1.2; gown.castShadow = true; body.add(gown);
    const mask = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), makeAnimeCharMat(0xf5f5ff)); mask.position.y = 2.1; body.add(mask);
    const sh = new THREE.Mesh(new THREE.SphereGeometry(1.45, 14, 10), new THREE.MeshBasicMaterial({ color: 0x7ce6ff, transparent: true, opacity: 0.28, wireframe: true })); sh.position.y = 1.4; body.add(sh); parts.shieldMesh = sh;
  } else if (type === 'ruin_guard') {
    const brass = new THREE.MeshStandardMaterial({ color: 0xc89a48, metalness: 0.86, roughness: 0.32, envMapIntensity: 0.95 }); parts.mats.push(brass);
    const core = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 0.85, 1.8, 10), brass); core.position.y = 2.1; core.castShadow = true; body.add(core);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), new THREE.MeshBasicMaterial({ color: 0xffa638 })); eye.position.set(0, 2.25, 0.92); body.add(eye);
    [-1.25, 1.25].forEach((ax) => { const arm = new THREE.Mesh(new THREE.BoxGeometry(0.65, 1.9, 0.65), brass); arm.position.set(ax, 2.0, 0.15); arm.castShadow = true; body.add(arm); });
  } else if (type === 'void_knight') {
    const armor = makeAnimeCharMat(0x281e3d, { m: 0.55, r: 0.34, rim: 0xc48aff, rimStr: 0.55 });
    const glow = new THREE.MeshBasicMaterial({ color: 0xc48aff }); parts.mats.push(armor);
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.36, 1.35, 8), armor); torso.position.y = 1.35; torso.castShadow = true; addOutline(torso, 1.03); body.add(torso);
    const head = new THREE.Mesh(new THREE.OctahedronGeometry(0.38, 1), armor); head.position.y = 2.25; body.add(head);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.10, 0.12), glow); visor.position.set(0, 2.25, 0.32); body.add(visor);
    [-0.36, 0.36].forEach((hx) => { const sp = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.65, 5), glow); sp.position.set(hx, 2.65, 0); sp.rotation.z = hx > 0 ? -0.42 : 0.42; body.add(sp); });
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.1, 0.08), glow); blade.position.set(0.68, 1.45, 0.45); blade.rotation.x = 0.55; body.add(blade);
  } else if (type === 'event_overlord') {
    const darkM = makeAnimeCharMat(0x2e1222, { m: 0.5, r: 0.32, em: 0x520e1c, ei: 0.25, rim: 0xff5a42, rimStr: 0.6 });
    const fireM = new THREE.MeshBasicMaterial({ color: 0xff6238 });
    const crownM = new THREE.MeshBasicMaterial({ color: 0xffe066 }); parts.mats.push(darkM);
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 0.85, 2.8, 10), darkM); torso.position.y = 2.6; torso.castShadow = true; body.add(torso);
    const head = new THREE.Mesh(new THREE.OctahedronGeometry(0.82, 1), darkM); head.position.y = 4.45; body.add(head);
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.22, 0.25), crownM); eye.position.set(0, 4.5, 0.68); body.add(eye);
    const halo = new THREE.Mesh(new THREE.TorusGeometry(1.85, 0.14, 6, 24), fireM); halo.position.set(0, 4.1, -0.8); body.add(halo); parts.halo = halo;
    [-1.45, 1.45].forEach((sx) => {
      const sh = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.8, 6), fireM); sh.position.set(sx, 3.6, 0); sh.rotation.z = sx > 0 ? -0.6 : 0.6; body.add(sh);
    });
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.6, 0.14), fireM); blade.position.set(1.55, 2.5, 0.8); blade.rotation.x = 0.5; body.add(blade);
  } else if (type === 'abyss_sovereign') {
    const obsidian = makeAnimeCharMat(0x1b1230, { m: 0.62, r: 0.24, em: 0x3b1260, ei: 0.35, rim: 0xd088ff, rimStr: 0.72 });
    const goldM = makeAnimeCharMat(0xf5cc62, { m: 0.9, r: 0.2, rim: 0xfff8d8 });
    const voidGlow = new THREE.MeshBasicMaterial({ color: 0xc48aff });
    parts.mats.push(obsidian);
    const robe = new THREE.Mesh(new THREE.ConeGeometry(1.15, 3.3, 10), obsidian); robe.position.y = 2.55; robe.castShadow = true; body.add(robe);
    const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 0.58, 1.45, 8), goldM); chest.position.y = 3.5; body.add(chest);
    const head = new THREE.Mesh(new THREE.OctahedronGeometry(0.66, 1), obsidian); head.position.y = 4.65; body.add(head);
    const mask = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.18, 0.2), voidGlow); mask.position.set(0, 4.68, 0.56); body.add(mask);
    const halo1 = new THREE.Mesh(new THREE.TorusGeometry(2.0, 0.11, 6, 32), goldM); halo1.position.set(0, 4.5, -0.75); body.add(halo1);
    const halo2 = new THREE.Mesh(new THREE.TorusGeometry(2.55, 0.08, 6, 32), voidGlow); halo2.position.set(0, 4.5, -0.82); body.add(halo2);
    parts.halo = halo1; parts.halo2 = halo2;
    const wg = (side) => {
      const grp = new THREE.Group(); grp.position.set(side * 0.9, 4.0, -0.4);
      const ws = new THREE.Shape(); ws.moveTo(0, 0); ws.lineTo(side * 3.4, 1.9); ws.quadraticCurveTo(side * 3.0, -0.8, side * 1.4, -1.6); ws.lineTo(0, -1.1);
      const wm = new THREE.Mesh(new THREE.ShapeGeometry(ws), makeAnimeCharMat(0x8844ff, { side: THREE.DoubleSide, em: 0x4c1888, ei: 0.45, rim: 0xffd866 }));
      wm.castShadow = true; grp.add(wm); return grp;
    };
    parts.wingL = wg(-1); parts.wingR = wg(1); body.add(parts.wingL, parts.wingR);
    const shardGrp = new THREE.Group(); shardGrp.position.y = 3.2;
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU;
      const sh = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), i % 2 ? goldM : voidGlow);
      sh.position.set(Math.cos(a) * 2.25, 0, Math.sin(a) * 2.25); sh.scale.set(0.7, 1.8, 0.7);
      shardGrp.add(sh);
    }
    body.add(shardGrp); parts.shards = shardGrp;
    const lance = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 4.6, 6), goldM);
    lance.position.set(1.45, 3.1, 0.65); lance.rotation.x = 0.45; body.add(lance);
  } else if (type === 'training_dummy') {
    const wood = makeAnimeCharMat(0xa67446, { r: 0.85 });
    const stone = makeAnimeCharMat(0x6e7588, { r: 0.9 });
    const goldM = makeAnimeCharMat(0xf5c452, { m: 0.85, r: 0.25 });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.15, 0.35, 12), stone); base.position.y = 0.18; base.receiveShadow = true; body.add(base);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 2.2, 8), wood); pole.position.y = 1.25; pole.castShadow = true; body.add(pole);
    const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.44, 0.95, 12), wood); chest.position.y = 1.48; chest.castShadow = true; addOutline(chest, 1.03); body.add(chest);
    const arms = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.16, 0.16), wood); arms.position.y = 1.72; body.add(arms);
    const tgtOuter = new THREE.Mesh(new THREE.CircleGeometry(0.38, 16), new THREE.MeshBasicMaterial({ color: 0xff5a52, side: THREE.DoubleSide }));
    tgtOuter.position.set(0, 1.48, 0.56); body.add(tgtOuter);
    const tgtInner = new THREE.Mesh(new THREE.CircleGeometry(0.18, 16), new THREE.MeshBasicMaterial({ color: 0xffe46b, side: THREE.DoubleSide }));
    tgtInner.position.set(0, 1.48, 0.58); body.add(tgtInner);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.34, 12, 10), goldM); head.position.y = 2.28; head.castShadow = true; body.add(head);
    const crown = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.05, 6, 18), new THREE.MeshBasicMaterial({ color: 0x62ffe0 }));
    crown.rotation.x = Math.PI / 2; crown.position.y = 2.66; body.add(crown);
    parts.dummyHead = head; parts.crown = crown;
  } else if (type === 'boss') {
    const scaleM = makeAnimeCharMat(0x4c78c8, { m: 0.38, r: 0.36, env: 0.65, em: 0x261e48, ei: 0.18, rim: 0x9ceaff, rimStr: 0.42 });
    const crystalM = new THREE.MeshBasicMaterial({ color: 0xc278ff }); parts.mats.push(scaleM);
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(1.25, 3.8, 8, 14), scaleM); torso.rotation.x = Math.PI / 2; torso.position.y = 4.2; torso.castShadow = true; body.add(torso);
    const head = new THREE.Mesh(new THREE.ConeGeometry(1.05, 2.4, 8), scaleM); head.rotation.x = Math.PI / 2; head.position.set(0, 5.1, 3.2); head.castShadow = true; body.add(head);
    [-0.4, 0.4].forEach((ex) => { const e = new THREE.Mesh(new THREE.SphereGeometry(0.18, 6, 6), new THREE.MeshBasicMaterial({ color: 0x7df7ff })); e.position.set(ex, 5.3, 3.55); body.add(e); });
    const spike = new THREE.Mesh(new THREE.OctahedronGeometry(0.65, 0), crystalM); spike.position.set(0, 5.8, -0.5); body.add(spike);
    const wingG = (side) => {
      const wg = new THREE.Group(); wg.position.set(side * 1.15, 4.9, 0.2);
      const ws = new THREE.Shape(); ws.moveTo(0, 0); ws.lineTo(side * 5.8, 1.4); ws.quadraticCurveTo(side * 4.2, -1.6, side * 1.8, -1.4); ws.lineTo(0, -1.8);
      const wm = new THREE.Mesh(new THREE.ShapeGeometry(ws), makeAnimeCharMat(0x52b8f5, { side: THREE.DoubleSide, em: 0x5c38b0, ei: 0.24, rim: 0xaef6ff }));
      wm.rotation.x = -Math.PI / 2; wm.castShadow = true; wg.add(wm); return wg;
    };
    parts.wingL = wingG(-1); parts.wingR = wingG(1); body.add(parts.wingL, parts.wingR);
    parts.tail = new THREE.Mesh(new THREE.ConeGeometry(0.8, 3.4, 7), scaleM); parts.tail.rotation.x = -Math.PI / 2; parts.tail.position.set(0, 4.0, -3.5); body.add(parts.tail);
  }
  addContactShadow(root, (type === 'boss' || type === 'event_overlord' || type === 'abyss_sovereign') ? 4.0 : type === 'ruin_guard' ? 1.8 : 0.95);
  return parts;
}

export function animateEnemy(e, t) {
  const m = e.model; if (!m || e.frozen > 0) return;
  if (e.type.startsWith('slime_')) { const hop = Math.abs(Math.sin(t * 4.5 + e.seed)); m.body.position.y = hop * 0.45; m.body.scale.set(1 - hop * 0.1, 0.88 + hop * 0.24, 1 - hop * 0.1); }
  else if (e.type === 'boss') { const fl = Math.sin(t * 3.8) * 0.42; if (m.wingL) { m.wingL.rotation.z = fl; m.wingR.rotation.z = -fl; } m.body.position.y = Math.sin(t * 2.0) * 0.75; if (m.tail) m.tail.rotation.y = Math.sin(t * 3.2) * 0.25; }
  else if (e.type === 'abyss_sovereign') {
    m.body.position.y = Math.sin(t * 2.2) * 0.6;
    if (m.halo) m.halo.rotation.z = t * 1.9;
    if (m.halo2) m.halo2.rotation.z = -t * 2.6;
    if (m.shards) m.shards.rotation.y = t * 2.2;
    const fl = Math.sin(t * 3.4) * 0.26;
    if (m.wingL) { m.wingL.rotation.y = fl; m.wingR.rotation.y = -fl; }
  } else if (e.type === 'training_dummy') {
    const wob = e.hitRecoil > 0 ? Math.sin(t * 34) * (e.hitRecoil / 0.22) * 0.28 : 0;
    m.body.rotation.z = wob;
    if (m.crown) m.crown.rotation.z = t * 2.4;
  } else if (e.type === 'event_overlord') { m.body.position.y = Math.sin(t * 2.4) * 0.45; if (m.halo) m.halo.rotation.z = t * 2.4; }
  else m.body.position.y = e.state === 'chase' ? Math.abs(Math.sin(t * 9 + e.seed)) * 0.14 : Math.sin(t * 2.5 + e.seed) * 0.05;
  if (m.shieldMesh) m.shieldMesh.visible = e.shield > 0;
}
