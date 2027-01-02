'use strict';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { HERO_DEFS, ELEMENTS } from './data.js';

const loader = new GLTFLoader();
const gltfCache = new Map();
let customModelUrl = null;
let useRealisticMode = true;

export const AVATAR_MAP = {
  traveler: './assets/Michelle.glb',
  diemly:   './assets/Soldier.glb',
  bangdao:  './assets/readyplayer.me.glb',
  loivan:   './assets/Soldier.glb',
  hailam:   './assets/readyplayer.me.glb',
  nhamquan: './assets/Soldier.glb',
  thaomien: './assets/Michelle.glb',
  phongvu:  './assets/readyplayer.me.glb',
};

export function isRealisticMode() { return useRealisticMode; }
export function setRealisticMode(v) { useRealisticMode = !!v; }
export function setCustomAvatarBlobUrl(url) { customModelUrl = url; }

function loadGltfOnce(url) {
  if (gltfCache.has(url)) return gltfCache.get(url);
  const p = new Promise((resolve, reject) => loader.load(url, resolve, undefined, reject));
  gltfCache.set(url, p);
  return p;
}

export function preloadCoreAvatars() {
  return Promise.allSettled([
    loadGltfOnce('./assets/Michelle.glb'),
    loadGltfOnce('./assets/Soldier.glb'),
    loadGltfOnce('./assets/readyplayer.me.glb'),
  ]);
}

function findBone(root, patterns) {
  let found = null;
  root.traverse((obj) => {
    if (found || !obj.name) return;
    const n = obj.name.toLowerCase().replace(/^mixamorig:?/, '');
    if (patterns.some((p) => n === p)) found = obj;
  });
  return found;
}

function captureRest(bone) {
  return bone ? { bone, q: bone.quaternion.clone() } : null;
}

const _p0 = new THREE.Vector3(), _p1 = new THREE.Vector3();
const _curDir = new THREE.Vector3(), _desDir = new THREE.Vector3();
const _mQ = new THREE.Quaternion(), _dW = new THREE.Quaternion();
const _pW = new THREE.Quaternion(), _cW = new THREE.Quaternion();

/* Xoay xương theo HƯỚNG THẾ GIỚI (chuẩn 100% cho MỌI model .glb T-pose/A-pose/Mixamo/ReadyPlayerMe!) */
function aimBone(rec, childBone, rootObj, tx, ty, tz) {
  if (!rec || !childBone || !rec.bone.parent) return;
  rec.bone.quaternion.copy(rec.q);
  rec.bone.updateWorldMatrix(true, true);
  _p0.setFromMatrixPosition(rec.bone.matrixWorld);
  _p1.setFromMatrixPosition(childBone.matrixWorld);
  _curDir.subVectors(_p1, _p0);
  if (_curDir.lengthSq() < 1e-8) return;
  _curDir.normalize();
  rootObj.getWorldQuaternion(_mQ);
  _desDir.set(tx, ty, tz).normalize().applyQuaternion(_mQ);
  _dW.setFromUnitVectors(_curDir, _desDir);
  rec.bone.parent.getWorldQuaternion(_pW);
  rec.bone.getWorldQuaternion(_cW);
  rec.bone.quaternion.copy(_pW.invert().multiply(_dW).multiply(_cW));
}

function enhancePbrMaterials(modelRoot, elHex, heroId, url) {
  const isSoldier = /soldier/i.test(url || '');
  const tint = new THREE.Color(elHex);
  modelRoot.traverse((obj) => {
    if (!obj.isMesh) return;
    obj.castShadow = true;
    obj.receiveShadow = true;
    obj.frustumCulled = false;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    mats.forEach((m) => {
      if (!m) return;
      const mn = (m.name || '').toLowerCase();
      if (/visor|eye/.test(mn)) {
        m.envMapIntensity = 1.25;
        if (mn.includes('visor')) { m.emissive = tint.clone().multiplyScalar(0.32); m.emissiveIntensity = 0.72; }
      } else if (/ch03_body/.test(mn)) {
        // Michelle.glb exports metallicFactor=0.5 which turns skin dark! Restore warm natural PBR skin/fabric!
        m.metalness = 0.0;
        m.metalnessMap = null;
        m.roughness = 0.62;
        m.envMapIntensity = 0.55;
        if (m.map) { m.emissiveMap = m.map; m.emissive = new THREE.Color(0xffffff); m.emissiveIntensity = 0.28; }
      } else if (/skin|head|face|teeth/.test(mn)) {
        m.metalness = 0.0;
        m.envMapIntensity = 0.45;
        if (m.roughness !== undefined) m.roughness = Math.max(0.48, m.roughness);
        if (m.map) { m.emissiveMap = m.map; m.emissive = new THREE.Color(0xffffff); m.emissiveIntensity = 0.16; }
      } else if (/hair|beard/.test(mn)) {
        m.envMapIntensity = 0.32;
      } else if (isSoldier && m.color && mn.includes('body')) {
        if (heroId === 'loivan') m.color.lerp(new THREE.Color(0x9a78d8), 0.34);
        else if (heroId === 'nhamquan') m.color.lerp(new THREE.Color(0xd8b45c), 0.32);
        else if (heroId === 'diemly') m.color.lerp(new THREE.Color(0xd86c52), 0.25);
        m.envMapIntensity = 0.90;
        if (m.map) { m.emissiveMap = m.map; m.emissive = new THREE.Color(0xffffff); m.emissiveIntensity = 0.14; }
      } else {
        m.envMapIntensity = 0.52;
        if (m.map) { m.emissiveMap = m.map; m.emissive = new THREE.Color(0xffffff); m.emissiveIntensity = 0.14; }
      }
      if (m.map) m.map.anisotropy = 4;
      m.needsUpdate = true;
    });
  });
}

function measureScale(model, url, heroId) {
  // Known exact normalized heights for bundled verified GLB models (avoids Mixamo pre-skin Box3 giant bug!)
  if (/Soldier\.glb/i.test(url)) return heroId === 'nhamquan' ? 1.08 : 1.04;
  if (/Michelle\.glb/i.test(url)) return 1.06;
  if (/readyplayer\.me\.glb/i.test(url)) return 0.96;
  // Fallback for user-uploaded custom .glb: measure skeleton height from head to foot!
  model.updateMatrixWorld(true);
  const head = findBone(model, ['headtop_end', 'head']);
  const foot = findBone(model, ['leftfoot', 'rightfoot', 'lefttoebase']);
  if (head && foot) {
    const hY = new THREE.Vector3().setFromMatrixPosition(head.matrixWorld).y;
    const fY = new THREE.Vector3().setFromMatrixPosition(foot.matrixWorld).y;
    const span = Math.abs(hY - fY);
    if (span > 0.2 && span < 200) return 1.66 / span;
  }
  const box = new THREE.Box3().setFromObject(model);
  const sz = box.getSize(new THREE.Vector3()).y;
  return sz > 0.2 ? 1.82 / sz : 1.0;
}

export async function buildRealisticHeroInstance(heroId, makeWeaponFn, makeGliderFn, addShadowFn) {
  const def = HERO_DEFS.find((h) => h.id === heroId) || HERO_DEFS[0];
  const elHex = ELEMENTS[def.el].hex;
  const url = customModelUrl || AVATAR_MAP[heroId] || './assets/Michelle.glb';
  const gltf = await loadGltfOnce(url);

  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const model = SkeletonUtils.clone(gltf.scene);
  const sc = measureScale(model, url, heroId);
  model.scale.setScalar(sc);

  const isSoldier = /Soldier\.glb/i.test(url);
  if (isSoldier) model.rotation.y = Math.PI;
  model.position.y = 0;

  enhancePbrMaterials(model, elHex, heroId, url);
  body.add(model);
  root.updateMatrixWorld(true);

  // Fine-ground feet cleanly at y = 0 using actual foot bone world position!
  const footBone = findBone(model, ['lefttoebase', 'righttoebase', 'leftfoot', 'rightfoot']);
  if (footBone) {
    const fy = new THREE.Vector3().setFromMatrixPosition(footBone.matrixWorld).y;
    model.position.y -= Math.max(-0.2, Math.min(0.4, fy - 0.04));
  }

  const bones = {
    spine: captureRest(findBone(model, ['spine1', 'spine'])),
    spine2: findBone(model, ['spine2', 'chest']),
    head: captureRest(findBone(model, ['head'])),
    neck: findBone(model, ['neck']),
    armL: captureRest(findBone(model, ['leftarm', 'leftupperarm'])),
    armR: captureRest(findBone(model, ['rightarm', 'rightupperarm'])),
    foreL: captureRest(findBone(model, ['leftforearm', 'leftlowerarm'])),
    foreR: captureRest(findBone(model, ['rightforearm', 'rightlowerarm'])),
    legL: captureRest(findBone(model, ['leftupleg', 'leftthigh'])),
    legR: captureRest(findBone(model, ['rightupleg', 'rightthigh'])),
    kneeL: captureRest(findBone(model, ['leftleg', 'leftshin'])),
    kneeR: captureRest(findBone(model, ['rightleg', 'rightshin'])),
    footL: findBone(model, ['leftfoot']),
    footR: findBone(model, ['rightfoot']),
    handR: findBone(model, ['righthand']),
    handL: findBone(model, ['lefthand']),
  };

  let mixer = null, actions = {}, curAction = null;
  const hasLocomotionClips = (gltf.animations || []).some((a) => /^(idle|walk|run)$/i.test(a.name));
  if (hasLocomotionClips && gltf.animations?.length) {
    mixer = new THREE.AnimationMixer(model);
    gltf.animations.forEach((clip) => {
      const k = clip.name.toLowerCase();
      if (['idle', 'walk', 'run'].includes(k)) actions[k] = mixer.clipAction(clip);
    });
    if (actions.idle) { actions.idle.play(); curAction = actions.idle; }
  }

  const weapon = makeWeaponFn ? makeWeaponFn(def, elHex) : null;
  if (weapon) root.add(weapon);
  const orb = def.wType === 'catalyst' ? new THREE.Mesh(
    new THREE.OctahedronGeometry(0.18, 0),
    new THREE.MeshStandardMaterial({ color: elHex, emissive: elHex, emissiveIntensity: 0.85, roughness: 0.14, metalness: 0.8 })
  ) : null;
  if (orb) { orb.position.set(0.58, 1.44, 0.24); body.add(orb); }

  const vision = new THREE.Mesh(new THREE.OctahedronGeometry(0.075, 0), new THREE.MeshBasicMaterial({ color: elHex }));
  vision.position.set(0.24, 1.02, -0.16);
  body.add(vision);

  const glider = makeGliderFn ? makeGliderFn(elHex) : new THREE.Group();
  glider.position.set(0, 1.44, -0.22);
  body.add(glider);

  const shieldDome = new THREE.Mesh(
    new THREE.SphereGeometry(1.38, 16, 12),
    new THREE.MeshBasicMaterial({ color: 0xf5c452, transparent: true, opacity: 0.24, side: THREE.DoubleSide, wireframe: true })
  );
  shieldDome.position.y = 1.1; shieldDome.visible = false;
  root.add(shieldDome);

  if (addShadowFn) addShadowFn(root, 0.68);

  return {
    isGlb: true,
    isSoldier,
    root, body, model, bones, mixer, actions, curAction,
    weapon, orb, glider, vision, shieldDome,
    tempV: new THREE.Vector3(),
  };
}

export function animateRealisticHero(m, t, dt, state) {
  if (!m || !m.isGlb) return;
  const { moving, sprinting, gliding, climbing, swimming, atkAnim, spin } = state;
  m.glider.visible = !!gliding;
  if (m.orb) { m.orb.position.y = 1.44 + Math.sin(t * 3.5) * 0.12; m.orb.rotation.y = t * 2.8; }
  m.vision.rotation.y = t * 2;
  m.body.rotation.y = spin > 0 ? t * 24 : 0;

  if (m.mixer && m.actions.idle) {
    // Native mocap animations (Soldier.glb!)
    const want = (!moving || gliding || swimming) ? m.actions.idle : (sprinting ? (m.actions.run || m.actions.walk) : (m.actions.walk || m.actions.run));
    if (want && want !== m.curAction) {
      if (m.curAction) m.curAction.fadeOut(0.18);
      want.reset().fadeIn(0.18).play();
      m.curAction = want;
    }
    m.mixer.update(dt);
    m.body.rotation.x = gliding ? 0.48 : swimming ? 1.08 : (sprinting && moving ? 0.08 : 0);
    m.body.position.y = 0;
  } else {
    // Universal world-space limb aiming (works for Michelle.glb, readyplayer.me.glb & ANY custom .glb!)
    const b = m.bones;
    const spd = sprinting ? 13 : 9, amp = sprinting ? 0.62 : 0.36;
    const sw = moving ? Math.sin(t * spd) * amp : 0;
    const breath = Math.sin(t * 2.2) * 0.02;

    if (gliding) {
      m.body.rotation.x = 0.50;
      aimBone(b.armL, b.foreL?.bone, m.root, 0.94, 0.14, -0.12);
      aimBone(b.foreL, b.handL, m.root, 0.96, 0.18, 0.08);
      aimBone(b.armR, b.foreR?.bone, m.root, -0.94, 0.14, -0.12);
      aimBone(b.foreR, b.handR, m.root, -0.96, 0.18, 0.08);
      aimBone(b.legL, b.kneeL?.bone, m.root, 0.08, -0.94, -0.22);
      aimBone(b.legR, b.kneeR?.bone, m.root, -0.08, -0.92, -0.34);
    } else if (climbing) {
      const c = Math.sin(t * 9) * 0.38;
      m.body.rotation.x = 0.14;
      aimBone(b.armL, b.foreL?.bone, m.root, 0.25, 0.92 + c * 0.2, 0.28);
      aimBone(b.armR, b.foreR?.bone, m.root, -0.25, 0.92 - c * 0.2, 0.28);
      aimBone(b.legL, b.kneeL?.bone, m.root, 0.08, -0.78, c * 0.55);
      aimBone(b.legR, b.kneeR?.bone, m.root, -0.08, -0.78, -c * 0.55);
    } else if (swimming) {
      m.body.rotation.x = 1.08;
      const s = Math.sin(t * 7) * 0.55;
      aimBone(b.armL, b.foreL?.bone, m.root, 0.38, 0.35 + s * 0.3, 0.78);
      aimBone(b.armR, b.foreR?.bone, m.root, -0.38, 0.35 - s * 0.3, 0.78);
      aimBone(b.legL, b.kneeL?.bone, m.root, 0.08, -0.92, s * 0.35);
      aimBone(b.legR, b.kneeR?.bone, m.root, -0.08, -0.92, -s * 0.35);
    } else {
      m.body.rotation.x = sprinting && moving ? 0.12 : 0;
      m.body.position.y = moving ? Math.abs(Math.sin(t * spd)) * 0.045 : 0;
      if (b.spine) b.spine.bone.quaternion.copy(b.spine.q).multiply(_dW.setFromAxisAngle(_p0.set(1, 0, 0), breath));
      // NOTE: character faces +Z in root space -> left side is +X, right side is -X!
      // Arms hang relaxed straight down at the sides (±0.18 X, -0.96 Y)!
      aimBone(b.armL, b.foreL?.bone, m.root, 0.20, -0.96, moving ? sw * 0.62 : 0.05);
      aimBone(b.foreL, b.handL, m.root, 0.14, -0.92, moving ? 0.26 + sw * 0.55 : 0.16);
      if (atkAnim > 0) {
        const u = 1 - atkAnim / 0.25;
        const slashY = 0.72 - u * 1.45;
        aimBone(b.armR, b.foreR?.bone, m.root, -0.28 + u * 0.45, slashY, 0.85);
        aimBone(b.foreR, b.handR, m.root, -0.18 + u * 0.35, slashY * 0.8, 0.92);
      } else {
        aimBone(b.armR, b.foreR?.bone, m.root, -0.20, -0.96, moving ? -sw * 0.62 : 0.05);
        aimBone(b.foreR, b.handR, m.root, -0.14, -0.92, moving ? 0.26 - sw * 0.55 : 0.16);
      }
      // Legs stride cleanly forward/backward with natural knee bend!
      aimBone(b.legL, b.kneeL?.bone, m.root, 0.06, -0.96, moving ? -sw * 0.85 : 0.0);
      aimBone(b.kneeL, b.footL, m.root, 0.04, -0.96, moving ? Math.min(0.0, -sw * 0.9 - 0.18) : 0.0);
      aimBone(b.legR, b.kneeR?.bone, m.root, -0.06, -0.96, moving ? sw * 0.85 : 0.0);
      aimBone(b.kneeR, b.footR, m.root, -0.04, -0.96, moving ? Math.min(0.0, sw * 0.9 - 0.18) : 0.0);
    }
  }

  // Anchor weapon cleanly right inside the character's hand bone in root space!
  if (m.weapon && (m.bones.handR || m.bones.handL)) {
    const isBow = m.weapon.userData?.isBow;
    const hb = isBow ? (m.bones.handL || m.bones.handR) : (m.bones.handR || m.bones.handL);
    if (hb) {
      m.root.updateMatrixWorld(true);
      hb.getWorldPosition(m.tempV);
      m.root.worldToLocal(m.tempV);
      m.weapon.position.copy(m.tempV);
      if (isBow) {
        m.weapon.position.z += 0.10;
        m.weapon.rotation.set(0.0, 0.0, 0.0);
      } else if (atkAnim > 0) {
        const u = 1 - atkAnim / 0.25;
        m.weapon.rotation.set(0.25 + u * 1.45, -0.25 + u * 0.75, -0.20);
      } else {
        m.weapon.rotation.set(Math.PI * 0.56, 0.0, -0.28);
      }
    }
  }
}
