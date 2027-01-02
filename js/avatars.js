'use strict';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm';
import { HERO_DEFS, ELEMENTS } from './data.js';
import { makeGuardShield, makeStunHalo } from './vfx.js';

const binaryCache = new Map(); // url -> Promise<ArrayBuffer>
let customModelUrl = null;
let useRealisticMode = true;

// Official Pixiv VRM1.0 anime heroine (allowRedistribution: true, commercialUsage: corporation, creditNotation: unnecessary!)
const DEFAULT_VRM = './assets/hero_vrm1.vrm';
export const AVATAR_MAP = {
  traveler: DEFAULT_VRM,
  diemly:   DEFAULT_VRM,
  bangdao:  DEFAULT_VRM,
  loivan:   DEFAULT_VRM,
  hailam:   DEFAULT_VRM,
  nhamquan: DEFAULT_VRM,
  thaomien: DEFAULT_VRM,
  phongvu:  DEFAULT_VRM,
};

export function isRealisticMode() { return useRealisticMode; }
export function setRealisticMode(v) { useRealisticMode = !!v; }
export function setCustomAvatarBlobUrl(url) { customModelUrl = url; }

function fetchBufferOnce(url) {
  if (binaryCache.has(url)) return binaryCache.get(url);
  const p = fetch(url).then((r) => {
    if (!r.ok) throw new Error(`HTTP ${r.status} ${url}`);
    return r.arrayBuffer();
  });
  binaryCache.set(url, p);
  return p;
}

export function preloadCoreAvatars() {
  return fetchBufferOnce(DEFAULT_VRM).catch(() => {});
}

function makeVrmLoader() {
  const l = new GLTFLoader();
  l.register((parser) => new VRMLoaderPlugin(parser));
  return l;
}

/* Nhuộm sắc nét tóc & trang phục đặc trưng từng tướng cho MToon/VRM mà KHÔNG phá shader hay outline! */
const VRM_PALETTES = {
  traveler: { hair: [1.88, 1.62, 0.78], top: 0xeaf8f2, bot: 0x2c6e66, shoe: 0x3b4d5a },
  diemly:   { hair: [1.68, 0.28, 0.22], top: 0x8c1f28, bot: 0x24161c, shoe: 0x6b1a22 },
  bangdao:  { hair: [0.46, 1.32, 1.92], top: 0x4b94d8, bot: 0x1c2b4e, shoe: 0x2d4870 },
  loivan:   { hair: [0.76, 0.34, 1.78], top: 0x56328a, bot: 0x1d1636, shoe: 0x38205c },
  hailam:   { hair: [0.36, 1.18, 1.90], top: 0x2b74c8, bot: 0x142c54, shoe: 0x1e4c80 },
  nhamquan: { hair: [0.95, 0.64, 0.28], top: 0x3b2f24, bot: 0xc2933a, shoe: 0x2e2319 },
  thaomien: { hair: [1.45, 1.85, 1.25], top: 0x4ca848, bot: 0x244c2e, shoe: 0x346b38 },
  phongvu:  { hair: [0.34, 1.35, 1.18], top: 0x288c72, bot: 0x19423a, shoe: 0x2c5c50 },
};

function tintVrmHero(vrmScene, def, elHex, isDefaultVrm) {
  const pal = VRM_PALETTES[def.id] || VRM_PALETTES.traveler;
  const topCol = new THREE.Color(pal.top);
  const botCol = new THREE.Color(pal.bot);
  const shoeCol = new THREE.Color(pal.shoe);
  const elCol = new THREE.Color(elHex);

  vrmScene.traverse((obj) => {
    if (!obj.isMesh) return;
    obj.castShadow = true;
    obj.receiveShadow = true;
    obj.frustumCulled = false;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    mats.forEach((m) => {
      if (!m || !m.color) return;
      const mn = (m.name || '').toLowerCase();
      if (isDefaultVrm) {
        const setShade = (col, mul = 0.68) => { if (m.shadeColorFactor && m.shadeColorFactor.copy) m.shadeColorFactor.copy(col).multiplyScalar(mul); };
        if (/eyeiris/.test(mn)) { m.color.lerp(elCol, 0.58); setShade(elCol, 0.6); }
        else if (/hair/.test(mn)) {
          m.color.setRGB(pal.hair[0], pal.hair[1], pal.hair[2]);
          setShade(m.color, 0.62);
        } else if (/tops/.test(mn)) {
          m.color.copy(topCol); setShade(topCol, 0.65);
        } else if (/bottoms/.test(mn)) {
          m.color.copy(botCol); setShade(botCol, 0.62);
        } else if (/shoes/.test(mn)) {
          m.color.copy(shoeCol); setShade(shoeCol, 0.62);
        }
      }
      if (m.map) m.map.anisotropy = 4;
      m.needsUpdate = true;
    });
  });
}

export async function buildRealisticHeroInstance(heroId, makeWeaponFn, makeGliderFn, addShadowFn) {
  const def = HERO_DEFS.find((h) => h.id === heroId) || HERO_DEFS[0];
  const elHex = ELEMENTS[def.el].hex;
  const url = customModelUrl || AVATAR_MAP[heroId] || DEFAULT_VRM;
  const isDefaultVrm = /hero_vrm1\.vrm/i.test(url);

  const buf = await fetchBufferOnce(url);
  const loader = makeVrmLoader();
  const gltf = await new Promise((resolve, reject) => {
    loader.parse(buf.slice(0), './assets/', resolve, reject);
  });

  const vrm = gltf.userData?.vrm || null;
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  let model = gltf.scene;
  if (vrm) {
    VRMUtils.rotateVRM0(vrm); // leaves VRM1 facing +Z cleanly, enables SpringBone + VRMC_node_constraint!
    model = vrm.scene;
  }
  model.scale.setScalar(isDefaultVrm ? 1.08 : 1.05);
  model.position.y = 0;

  tintVrmHero(model, def, elHex, isDefaultVrm);
  body.add(model);
  if (vrm) vrm.update(0);
  root.updateMatrixWorld(true);

  const weapon = makeWeaponFn ? makeWeaponFn(def, elHex) : null;
  if (weapon) root.add(weapon);
  let orb = null;
  if (def.wType === 'catalyst') {
    // Twin counter-rotating golden astrolabe gyro-rings + glowing crystal catalyst!
    orb = new THREE.Group();
    const core = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.19, 0),
      new THREE.MeshStandardMaterial({ color: elHex, emissive: elHex, emissiveIntensity: 1.35, roughness: 0.1, metalness: 0.85 })
    );
    const r1 = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.022, 6, 24), new THREE.MeshBasicMaterial({ color: 0xffe48c }));
    const r2 = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.016, 6, 20), new THREE.MeshBasicMaterial({ color: elHex, transparent: true, opacity: 0.9 }));
    r2.rotation.x = Math.PI / 2;
    orb.add(core, r1, r2);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const sh = new THREE.Mesh(new THREE.OctahedronGeometry(0.055, 0), new THREE.MeshBasicMaterial({ color: 0xffffff }));
      sh.position.set(Math.cos(a) * 0.40, 0, Math.sin(a) * 0.40);
      orb.add(sh);
    }
    orb.userData = { r1, r2 };
    orb.position.set(0.62, 1.46, 0.24);
    body.add(orb);
  }

  // Subtle glowing elemental Vision crystal + golden halo + burst feet-aura ring!
  const vision = new THREE.Group();
  vision.add(
    new THREE.Mesh(new THREE.OctahedronGeometry(0.09, 0), new THREE.MeshBasicMaterial({ color: elHex })),
    new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.016, 6, 16), new THREE.MeshBasicMaterial({ color: 0xffe696 }))
  );
  vision.position.set(0.28, 1.02, -0.22);
  body.add(vision);

  const heroAura = new THREE.Mesh(
    new THREE.RingGeometry(0.55, 0.92, 32),
    new THREE.MeshBasicMaterial({ color: elHex, transparent: true, opacity: 0.0, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  heroAura.rotation.x = -Math.PI / 2; heroAura.position.y = 0.07;
  root.add(heroAura);

  const glider = makeGliderFn ? makeGliderFn(elHex) : new THREE.Group();
  glider.position.set(0, 1.46, -0.22);
  body.add(glider);

  const shieldDome = new THREE.Mesh(
    new THREE.SphereGeometry(1.38, 20, 14),
    new THREE.MeshBasicMaterial({ color: 0xf5c452, transparent: true, opacity: 0.22, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  shieldDome.position.y = 1.1; shieldDome.visible = false;
  root.add(shieldDome);

  const guardShield = makeGuardShield(elHex);
  root.add(guardShield);
  const stunHalo = makeStunHalo();
  root.add(stunHalo);

  if (addShadowFn) addShadowFn(root, 0.68);

  return {
    isGlb: true,
    isVrm: !!vrm,
    vrm,
    root, body, model,
    weapon, orb, glider, vision, heroAura, shieldDome, guardShield, stunHalo,
    blinkTimer: 1.5 + Math.random() * 2.5,
    tempV: new THREE.Vector3(),
  };
}

export function animateRealisticHero(m, t, dt, state) {
  if (!m || !m.isGlb) return;
  const { moving, sprinting, gliding, climbing, swimming, atkAnim, atkStyle, plunging, qPoseT, eHoldActive, spin, blocking, guardHeat = 0, stunned, mounting = false } = state;
  m.glider.visible = !!gliding;
  if (m.guardShield) {
    m.guardShield.visible = !!blocking && !stunned;
    if (m.guardShield.visible && m.guardShield.userData?.mat) {
      m.guardShield.userData.mat.uniforms.uTime.value = t;
      m.guardShield.userData.mat.uniforms.uHeat.value = guardHeat;
      m.guardShield.scale.setScalar(0.96 + Math.sin(t * 10) * 0.04);
    }
  }
  if (m.stunHalo) {
    m.stunHalo.visible = !!stunned;
    if (stunned) { m.stunHalo.rotation.y = t * 5.2; m.stunHalo.position.y = 2.15 + Math.sin(t * 8) * 0.06; }
  }
  if (m.orb) {
    m.orb.position.y = 1.46 + Math.sin(t * 3.6) * 0.14;
    m.orb.rotation.y = t * 2.6;
    if (m.orb.userData?.r1) { m.orb.userData.r1.rotation.x = t * 3.2; m.orb.userData.r2.rotation.z = -t * 4.0; }
  }
  if (m.heroAura) {
    const activeGlow = (qPoseT > 0 || eHoldActive || state.counterBoostT > 0) ? 0.78 : (atkAnim > 0 ? 0.42 : 0.0);
    m.heroAura.material.opacity += (activeGlow - m.heroAura.material.opacity) * Math.min(1, dt * 10);
    m.heroAura.scale.setScalar(0.95 + Math.sin(t * 7) * 0.12 + (qPoseT > 0 ? 0.45 : 0));
    m.heroAura.rotation.z = t * 2.2;
  }
  // Pulse elemental weapon glow sleeve during combat / skills!
  if (m.weapon?.userData?.bladeAura) {
    const glow = (qPoseT > 0 || atkAnim > 0 || eHoldActive || spin > 0) ? 0.88 : 0.28 + Math.sin(t * 4.5) * 0.12;
    m.weapon.userData.bladeAura.material.opacity = glow;
  }
  m.vision.rotation.y = t * 2;
  m.body.rotation.y = spin > 0 ? t * 22 : 0;

  const vrm = m.vrm;
  if (vrm?.humanoid) {
    const nb = (n) => vrm.humanoid.getNormalizedBoneNode(n);
    const armL = nb('leftUpperArm'), armR = nb('rightUpperArm');
    const foreL = nb('leftLowerArm'), foreR = nb('rightLowerArm');
    const legL = nb('leftUpperLeg'), legR = nb('rightUpperLeg');
    const kneeL = nb('leftLowerLeg'), kneeR = nb('rightLowerLeg');
    const spine = nb('spine'), chest = nb('chest'), head = nb('head');

    const spd = sprinting ? 14 : 9.5, amp = sprinting ? 0.72 : 0.40;
    const sw = moving ? Math.sin(t * spd) * amp : 0;
    const breath = Math.sin(t * 2.2) * 0.025;

    m.body.rotation.z = 0;
    if (stunned) {
      // Tư thế choáng váng lảo đảo sau khi trúng đòn nặng hoặc vỡ giáp!
      const sway = Math.sin(t * 7.5);
      m.body.rotation.x = 0.24; m.body.rotation.z = sway * 0.14; m.body.position.y = -0.04;
      if (spine) spine.rotation.set(0.28, sway * 0.18, sway * 0.12);
      if (head) head.rotation.set(0.32, Math.sin(t * 6) * 0.35, sway * 0.22);
      if (armL) armL.rotation.set(0.35, 0, -1.05);
      if (armR) armR.rotation.set(0.35, 0, 1.05);
      if (legL) legL.rotation.set(-0.18, 0, -0.06);
      if (legR) legR.rotation.set(0.18, 0, 0.06);
    } else if (blocking) {
      // Tư thế thủ kiếm/khiên chắn ngang ngực chuẩn chiến đấu!
      m.body.rotation.x = 0.14; m.body.rotation.z = 0; m.body.position.y = -0.06;
      if (spine) spine.rotation.set(0.12, -0.35, 0);
      if (chest) chest.rotation.set(0.08, -0.25, 0);
      if (head) head.rotation.set(-0.08, 0.35, 0);
      if (armR) armR.rotation.set(-1.18, 0.85, 0.55);
      if (foreR) foreR.rotation.set(0, -1.15, 0);
      if (armL) armL.rotation.set(-1.05, -0.65, -0.65);
      if (foreL) foreL.rotation.set(0, 0.95, 0);
      if (legL) legL.rotation.set(-0.34, 0, -0.08);
      if (kneeL) kneeL.rotation.set(0.45, 0, 0);
      if (legR) legR.rotation.set(0.28, 0, 0.08);
      if (kneeR) kneeR.rotation.set(0.35, 0, 0);
    } else if (mounting) {
      // Heroic Astral Hover-Blade surfing stance!
      m.body.rotation.x = moving ? 0.18 : 0.04; m.body.rotation.y = -0.58; m.body.rotation.z = 0; m.body.position.y = 0.28 + Math.sin(t * 4.5) * 0.05;
      if (spine) spine.rotation.set(0.08, 0.42, 0);
      if (head) head.rotation.set(-0.04, 0.18, 0);
      if (armL) armL.rotation.set(0.15, 0, -0.58);
      if (armR) armR.rotation.set(-0.15, 0, 0.58);
      if (legL) legL.rotation.set(-0.26, 0, -0.14);
      if (legR) legR.rotation.set(0.28, 0, 0.14);
      if (kneeL) kneeL.rotation.set(0.32, 0, 0);
      if (kneeR) kneeR.rotation.set(0.26, 0, 0);
    } else if (gliding) {
      m.body.rotation.z = 0;
      m.body.rotation.x = 0.50; m.body.position.y = 0;
      if (armL) armL.rotation.set(0.15, 0, -0.15);
      if (armR) armR.rotation.set(0.15, 0, 0.15);
      if (foreL) foreL.rotation.set(0, -0.1, 0);
      if (foreR) foreR.rotation.set(0, 0.1, 0);
      if (legL) legL.rotation.set(0.28, 0, -0.05);
      if (legR) legR.rotation.set(0.16, 0, 0.05);
      if (kneeL) kneeL.rotation.set(0.35, 0, 0);
      if (kneeR) kneeR.rotation.set(0.22, 0, 0);
    } else if (plunging) {
      // Dramatic meteoric diving slam stance!
      m.body.rotation.x = 0.42; m.body.position.y = 0;
      if (armR) armR.rotation.set(-2.35, 0, 0.35);
      if (armL) armL.rotation.set(-2.15, 0, -0.45);
      if (legL) legL.rotation.set(-0.35, 0, 0);
      if (legR) legR.rotation.set(0.32, 0, 0);
      if (kneeL) kneeL.rotation.set(0.65, 0, 0);
    } else if (qPoseT > 0) {
      // Heroic Genshin Elemental Burst skyward invocation pose!
      m.body.rotation.x = -0.12; m.body.position.y = Math.sin(qPoseT * 6) * 0.06 + 0.08;
      if (spine) spine.rotation.set(-0.18, 0.25, 0);
      if (chest) chest.rotation.set(-0.15, 0.25, 0);
      if (head) head.rotation.set(-0.16, -0.18, 0);
      if (armR) armR.rotation.set(-2.45, -0.2, 0.38);
      if (foreR) foreR.rotation.set(0, -0.2, 0);
      if (armL) armL.rotation.set(-0.6, 0.35, -0.95);
      if (legL) legL.rotation.set(-0.22, 0, -0.08);
      if (legR) legR.rotation.set(0.24, 0, 0.08);
    } else if (eHoldActive) {
      // Dramatic charging stance pulling elemental power inward!
      m.body.rotation.x = 0.12;
      if (spine) spine.rotation.set(0.14, -0.35, 0);
      if (armR) armR.rotation.set(-1.15, 0.4, 0.72);
      if (armL) armL.rotation.set(-1.25, -0.45, -0.68);
      if (foreR) foreR.rotation.set(0, -0.6, 0);
      if (foreL) foreL.rotation.set(0, 0.6, 0);
    } else if (climbing) {
      const c = Math.sin(t * 9.5) * 0.42;
      m.body.rotation.x = 0.12;
      if (armL) armL.rotation.set(-1.35 + c, 0, -0.4);
      if (armR) armR.rotation.set(-1.35 - c, 0, 0.4);
      if (legL) legL.rotation.set(-c * 0.8, 0, 0);
      if (legR) legR.rotation.set(c * 0.8, 0, 0);
    } else if (swimming) {
      m.body.rotation.x = 1.08;
      const s = Math.sin(t * 7.5) * 0.55;
      if (armL) armL.rotation.set(-1.1 + s, 0, -0.35);
      if (armR) armR.rotation.set(-1.1 - s, 0, 0.35);
      if (legL) legL.rotation.set(s * 0.5, 0, 0);
      if (legR) legR.rotation.set(-s * 0.5, 0, 0);
    } else if (atkAnim > 0) {
      // Choreographed multi-phase combo stances (N1, N2, N3, N4, Charged!)
      const u = Math.min(1, Math.max(0, 1 - atkAnim / 0.28));
      const eOut = 1 - Math.pow(1 - u, 3);
      if (atkStyle === 'n1') {
        m.body.rotation.x = 0.18; m.body.position.y = 0;
        if (spine) spine.rotation.set(0.1, -0.55 + eOut * 1.15, 0);
        if (armR) armR.rotation.set(-1.15 + eOut * 0.35, -0.9 + eOut * 1.85, 0.85);
        if (armL) armL.rotation.set(0.45, 0, -1.1);
        if (legL) legL.rotation.set(-0.35, 0, 0); if (legR) legR.rotation.set(0.32, 0, 0);
      } else if (atkStyle === 'n2') {
        m.body.rotation.x = 0.14;
        if (spine) spine.rotation.set(0.08, 0.65 - eOut * 1.35, 0);
        if (armR) armR.rotation.set(-0.35 - eOut * 1.25, 0.95 - eOut * 1.95, 0.72);
        if (armL) armL.rotation.set(-0.3, 0, -1.15);
        if (legR) legR.rotation.set(-0.38, 0, 0); if (legL) legL.rotation.set(0.35, 0, 0);
      } else if (atkStyle === 'n3') {
        m.body.rotation.x = 0.34;
        if (spine) spine.rotation.set(0.2, 0.25, 0);
        if (armR) armR.rotation.set(-1.55, 0, 0.12);
        if (foreR) foreR.rotation.set(0, -0.05, 0);
        if (armL) armL.rotation.set(0.55, 0, -1.0);
        if (legL) legL.rotation.set(-0.55, 0, 0); if (legR) legR.rotation.set(0.52, 0, 0);
      } else if (atkStyle === 'charged') {
        m.body.rotation.x = 0.16;
        if (armR) armR.rotation.set(-1.45, 0.0, 0.35);
        if (armL) armL.rotation.set(-1.35, 0.0, -0.35);
        if (spine) spine.rotation.set(0.14, 0, 0);
      } else {
        // N4 dramatic leaping overhead slam!
        m.body.rotation.x = 0.22; m.body.position.y = Math.sin(u * Math.PI) * 0.42;
        if (spine) spine.rotation.set(-0.22 + eOut * 0.6, 0, 0);
        if (armR) armR.rotation.set(-2.35 + eOut * 2.45, 0, 0.25);
        if (armL) armL.rotation.set(-1.85 + eOut * 1.9, 0, -0.45);
      }
    } else {
      m.body.rotation.z = 0;
      m.body.rotation.x = sprinting && moving ? 0.16 : 0;
      m.body.position.y = moving ? Math.abs(Math.sin(t * spd)) * 0.05 : 0;
      if (spine) spine.rotation.set(breath + (moving ? 0.05 : 0), 0, 0);
      if (chest) chest.rotation.set(breath * 0.6, Math.sin(t * 1.1) * 0.03, 0);
      if (head) head.rotation.set(-breath * 0.5, Math.sin(t * 0.8) * 0.05, 0);
      if (armL) armL.rotation.set(moving ? -sw * 0.72 : 0.04, 0, -1.26);
      if (foreL) foreL.rotation.set(0, moving ? 0.28 + Math.max(0, sw * 0.4) : 0.18, 0);
      if (armR) armR.rotation.set(moving ? sw * 0.72 : 0.04, 0, 1.26);
      if (foreR) foreR.rotation.set(0, moving ? -0.28 - Math.max(0, -sw * 0.4) : -0.18, 0);
      if (legL) legL.rotation.set(moving ? -sw * 0.88 : 0, 0, -0.02);
      if (kneeL) kneeL.rotation.set(moving ? Math.max(0, sw * 0.95 + 0.12) : 0, 0, 0);
      if (legR) legR.rotation.set(moving ? sw * 0.88 : 0, 0, 0.02);
      if (kneeR) kneeR.rotation.set(moving ? Math.max(0, -sw * 0.95 + 0.12) : 0, 0, 0);
    }

    if (vrm.expressionManager) {
      m.blinkTimer -= dt;
      let blink = 0;
      if (m.blinkTimer <= 0.12 && m.blinkTimer > 0) blink = Math.sin((m.blinkTimer / 0.12) * Math.PI);
      else if (m.blinkTimer <= 0) m.blinkTimer = 2.6 + Math.random() * 3.0;
      vrm.expressionManager.setValue('blink', stunned ? 0.85 : blink);
      vrm.expressionManager.setValue('happy', (qPoseT > 0 || blocking || stunned) ? 0.0 : 0.28);
    }
    vrm.update(dt);

    if (m.weapon) {
      const isBow = m.weapon.userData?.isBow;
      const hb = vrm.humanoid.getRawBoneNode(isBow ? 'leftHand' : 'rightHand');
      if (hb) {
        // Chỉ cập nhật chuỗi ma trận của riêng xương bàn tay thay vì duyệt lại toàn bộ cây xương VRM!
        hb.updateWorldMatrix(true, false);
        hb.getWorldPosition(m.tempV);
        m.root.worldToLocal(m.tempV);
        m.weapon.position.copy(m.tempV);
        if (isBow) { m.weapon.position.z += 0.08; m.weapon.rotation.set(0, 0, 0); }
        else if (blocking) m.weapon.rotation.set(0.25, 0.4, 1.25);
        else if (plunging) m.weapon.rotation.set(Math.PI, 0, 0);
        else if (qPoseT > 0) m.weapon.rotation.set(0.05, 0, 0.1);
        else if (atkAnim > 0) {
          const u = 1 - atkAnim / 0.28;
          if (atkStyle === 'n1') m.weapon.rotation.set(1.25, -1.0 + u * 2.1, -0.5);
          else if (atkStyle === 'n2') m.weapon.rotation.set(1.0 - u * 0.5, 1.0 - u * 2.0, 0.5);
          else if (atkStyle === 'n3') m.weapon.rotation.set(1.52, 0, 0);
          else if (atkStyle === 'charged') m.weapon.rotation.set(Math.PI * 0.5, 0, -0.2);
          else m.weapon.rotation.set(0.2 + u * 1.9, 0, 0);
        } else m.weapon.rotation.set(Math.PI * 0.54, 0, -0.28);
      }
    }
  }
}
