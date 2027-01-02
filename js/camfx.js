'use strict';
import * as THREE from 'three';
import { clamp } from './core.js';

/* ===== HỆ CAMERA & ÁNH SÁNG ĐIỆN ẢNH CHO SKILL (rung, giật FOV, nghiêng, slow-motion, dolly, quay cảnh, hậu kỳ nhuộm màu!) ===== */
export const CAM = {
  rumble: 0, fov: 0, roll: 0, dolly: 0, pitch: 0, yaw: 0, yawVel: 0, yawT: 0,
  slowT: 0, slowScale: 1,
  tint: new THREE.Color(0xffffff), tintAmt: 0, tintHold: 0,
  aberr: 0, radial: 0, flash: 0, flashCol: new THREE.Color(0xffffff), dark: 0, bloom: 0,
};

export function camKick(o) {
  if (o.rumble) CAM.rumble = Math.max(CAM.rumble, o.rumble);
  if (o.fov) CAM.fov = o.fov;
  if (o.roll) CAM.roll = o.roll;
  if (o.dolly) CAM.dolly = o.dolly;
  if (o.pitch) CAM.pitch = o.pitch;
  if (o.yawVel) { CAM.yawVel = o.yawVel; CAM.yawT = o.yawT || 0.6; }
  if (o.slow) { CAM.slowScale = o.slow[0]; CAM.slowT = o.slow[1]; }
  if (o.tint) { CAM.tint.setHex(o.tint[0]); CAM.tintAmt = o.tint[1]; CAM.tintHold = o.tint[2] || 0.3; }
  if (o.aberr) CAM.aberr = Math.max(CAM.aberr, o.aberr);
  if (o.radial) CAM.radial = Math.max(CAM.radial, o.radial);
  if (o.flash) { CAM.flashCol.setHex(o.flash[0]); CAM.flash = Math.max(CAM.flash, o.flash[1]); }
  if (o.dark) CAM.dark = Math.max(CAM.dark, o.dark);
  if (o.bloom) CAM.bloom = Math.max(CAM.bloom, o.bloom);
}

export function updateCamFx(dt) {
  const d = (r) => Math.exp(-dt * r);
  CAM.rumble *= d(2.4); CAM.fov *= d(4.2); CAM.roll *= d(3.4); CAM.dolly *= d(2.6); CAM.pitch *= d(2.8);
  if (CAM.yawT > 0) { CAM.yaw += CAM.yawVel * dt; CAM.yawT -= dt; } else CAM.yaw *= d(2.4);
  if (CAM.slowT > 0) CAM.slowT -= dt;
  if (CAM.tintHold > 0) CAM.tintHold -= dt; else CAM.tintAmt *= d(3.2);
  CAM.aberr *= d(4.2); CAM.radial *= d(5.0); CAM.flash *= d(6.5); CAM.dark *= d(2.2); CAM.bloom *= d(3.0);
  if (CAM.rumble < 0.004) CAM.rumble = 0;
  if (Math.abs(CAM.fov) < 0.02) CAM.fov = 0;
  if (Math.abs(CAM.roll) < 0.0006) CAM.roll = 0;
}

export const camTimeScale = () => (CAM.slowT > 0 ? CAM.slowScale : 1);

export function applyCamPost(pass, bloomPass, baseBloom) {
  if (pass) {
    const u = pass.uniforms;
    u.uAberr.value = CAM.aberr; u.uRadial.value = CAM.radial;
    u.uTint.value.copy(CAM.tint); u.uTintAmt.value = CAM.tintAmt;
    u.uFlash.value = CAM.flash; u.uFlashCol.value.copy(CAM.flashCol); u.uDark.value = CAM.dark;
  }
  if (bloomPass) bloomPass.strength = baseBloom + CAM.bloom;
}

/* Hồ sơ camera riêng cho từng chiêu Nộ (Q) của 8 tướng */
const Q = {
  traveler: { rumble: 0.55, fov: 7, roll: 0.10, dolly: -1.0, radial: 0.11, aberr: 0.012, flash: [0xc9fff0, 0.35], tint: [0x50e8b8, 0.24, 0.55], yawVel: 0.9, yawT: 0.7, slow: [0.3, 0.30], dark: 0.14, bloom: 0.28 },
  diemly:   { rumble: 1.0, fov: -8, roll: -0.09, dolly: -1.5, radial: 0.16, aberr: 0.018, flash: [0xffa048, 0.48], tint: [0xff6a1e, 0.30, 0.65], slow: [0.22, 0.36], dark: 0.24, bloom: 0.38 },
  bangdao:  { rumble: 0.35, fov: 6, dolly: 2.4, pitch: -0.20, aberr: 0.022, radial: 0.06, flash: [0xd0f4ff, 0.42], tint: [0x5ad4ff, 0.30, 0.95], slow: [0.18, 0.45], dark: 0.18, bloom: 0.32 },
  loivan:   { rumble: 1.1, fov: 9, roll: 0.12, radial: 0.13, aberr: 0.03, flash: [0xe8d0ff, 0.68], tint: [0x9a50ff, 0.28, 0.85], slow: [0.24, 0.28], dark: 0.34, bloom: 0.46 },
  hailam:   { rumble: 0.5, fov: 5, dolly: 1.6, roll: -0.07, radial: 0.08, aberr: 0.012, flash: [0xc0f0ff, 0.38], tint: [0x38b8ff, 0.28, 0.75], yawVel: -0.7, yawT: 0.8, slow: [0.3, 0.25], bloom: 0.30 },
  nhamquan: { rumble: 0.45, fov: 8, dolly: 2.6, pitch: -0.26, aberr: 0.012, flash: [0xffe088, 0.38], tint: [0xf5b432, 0.26, 0.85], dark: 0.32, bloom: 0.32 },
  thaomien: { rumble: 0.3, fov: 4, dolly: -0.6, radial: 0.05, flash: [0xc8ff98, 0.32], tint: [0x6ee842, 0.24, 0.95], yawVel: 0.5, yawT: 0.9, bloom: 0.38 },
  phongvu:  { rumble: 0.5, fov: 8, roll: 0.18, radial: 0.2, aberr: 0.02, flash: [0xc0ffec, 0.38], tint: [0x44e8b8, 0.26, 0.6], yawVel: 2.2, yawT: 0.5, slow: [0.35, 0.22], bloom: 0.32 },
};

export function skillCam(kind, id, elHex, hold = false) {
  if (kind === 'q') camKick(Q[id] || Q.traveler);
  else if (kind === 'e') {
    camKick(hold
      ? { rumble: 0.42, fov: 5, radial: 0.06, aberr: 0.012, slow: [0.5, 0.12], bloom: 0.3, roll: id === 'phongvu' ? 0.08 : 0.03, flash: [elHex, 0.22], tint: [elHex, 0.16, 0.25] }
      : { rumble: 0.2, fov: 2.5, aberr: 0.006, bloom: 0.18, flash: [elHex, 0.12], tint: [elHex, 0.10, 0.2] });
  } else if (kind === 'impact') {
    camKick({ rumble: 1.7, fov: -10, radial: 0.22, aberr: 0.032, flash: [0xffe6a0, 1.0], slow: [0.14, 0.34], bloom: 0.85, dark: 0 });
  } else if (kind === 'strike') {
    camKick({ rumble: 0.22, flash: [0xe8d8ff, 0.14], aberr: 0.006 });
  } else if (kind === 'dodge') {
    camKick({ rumble: 0.26, fov: 6.5, roll: 0.075, radial: 0.14, aberr: 0.022, flash: [0xd2f8ff, 0.38], tint: [0x88ecff, 0.24, 0.42], slow: [0.20, 0.36], bloom: 0.36 });
  } else if (kind === 'crit') {
    camKick({ rumble: 0.14, fov: -1.2, aberr: 0.005 });
  } else if (kind === 'block') {
    camKick({ rumble: 0.24, fov: -2.2, aberr: 0.008, flash: [0x9cf4ff, 0.16] });
  } else if (kind === 'parry') {
    camKick({ rumble: 0.65, fov: -6.5, roll: 0.06, radial: 0.15, aberr: 0.024, flash: [0xffe88c, 0.44], tint: [0xffd866, 0.22, 0.38], slow: [0.18, 0.30], bloom: 0.42 });
  } else if (kind === 'stun') {
    camKick({ rumble: 0.85, fov: 6.0, roll: -0.11, radial: 0.12, aberr: 0.028, tint: [0xff4858, 0.26, 0.55], dark: 0.22 });
  } else if (kind === 'guardBreak') {
    camKick({ rumble: 1.25, fov: 8.5, roll: 0.14, radial: 0.18, aberr: 0.036, flash: [0xff5062, 0.45], tint: [0xff3248, 0.30, 0.65], slow: [0.22, 0.28], dark: 0.26 });
  }
}
