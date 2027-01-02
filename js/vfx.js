'use strict';
import * as THREE from 'three';
import { TAU } from './core.js';

const _noiseChunk = `
float vHash(vec2 p){ p=fract(p*vec2(127.1,311.7)); p+=dot(p,p+34.23); return fract(p.x*p.y); }
float vNoise(vec2 p){ vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.0-2.0*f); return mix(mix(vHash(i),vHash(i+vec2(1,0)),u.x),mix(vHash(i+vec2(0,1)),vHash(i+vec2(1,1)),u.x),u.y); }
float vFbm(vec2 p){ float v=0.0, a=0.5; for(int i=0;i<3;i++){ v+=a*vNoise(p); p*=2.06; a*=0.5; } return v; }
`;

/* ===== 1. SLASH ARC CRESCENT (Nền màu đậm NormalBlending + lưỡi trắng AdditiveBlending — nổi bần bật giữa ban ngày!) ===== */
export function makeSlashMesh(innerR, outerR, hex, tiltX = -Math.PI / 2, tiltZ = 0, arcSpan = 3.2) {
  const half = arcSpan * 0.5;
  const g = new THREE.Group();
  // Saturated cel-shaded backing crescent (high contrast even on bright sunlit grass!)
  const backGeo = new THREE.RingGeometry(innerR * 0.92, outerR * 1.06, 44, 2, -half, arcSpan);
  const backMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(hex).multiplyScalar(0.88),
    transparent: true, opacity: 0.78, side: THREE.DoubleSide, depthWrite: false,
  });
  const back = new THREE.Mesh(backGeo, backMat);
  // Glowing white-hot procedural energy streak blade on top!
  const geo = new THREE.RingGeometry(innerR, outerR, 44, 3, -half, arcSpan);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: {
      uColor: { value: new THREE.Color(hex) },
      uProg: { value: 0.0 },
    },
    vertexShader: `varying vec2 vUv; varying vec3 vP; void main(){ vUv=uv; vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `
      uniform vec3 uColor; uniform float uProg; varying vec2 vUv; varying vec3 vP;
      ${_noiseChunk}
      void main() {
        float ang = (atan(vP.y, vP.x) + ${half.toFixed(3)}) / ${arcSpan.toFixed(3)};
        float rad = clamp((length(vP.xy) - ${innerR.toFixed(2)}) / ${Math.max(0.05, outerR - innerR).toFixed(2)}, 0.0, 1.0);
        float tipFade = smoothstep(0.0, 0.14, ang) * smoothstep(1.0, 0.86, ang);
        float streak = vFbm(vec2(ang * 10.0 - uProg * 8.0, rad * 5.0));
        float bladeEdge = smoothstep(0.55, 0.95, rad);
        float alpha = (0.55 + streak * 0.65) * tipFade * (1.0 - uProg * 0.78);
        vec3 col = mix(uColor * 1.45, vec3(1.0, 1.0, 0.96), bladeEdge * 0.92);
        gl_FragColor = vec4(col * 1.5, clamp(alpha, 0.0, 1.0));
      }
    `,
  });
  const main = new THREE.Mesh(geo, mat);
  const rimGeo = new THREE.RingGeometry(outerR * 0.92, outerR * 1.18, 40, 1, -half * 0.94, arcSpan * 0.94);
  const rimMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.92, side: THREE.DoubleSide, depthWrite: false });
  const rim = new THREE.Mesh(rimGeo, rimMat);
  g.add(back, main, rim);
  g.rotation.x = tiltX;
  g.rotation.z = tiltZ;
  g.userData = { back, main, rim };
  return g;
}

/* ===== 2. VÒNG MA PHÁP NGUYÊN TỐ (Rotating Sacred Elemental Mandala!) ===== */
export function makeMagicCircle(radius, hex) {
  const geo = new THREE.PlaneGeometry(radius * 2, radius * 2, 1, 1);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { uColor: { value: new THREE.Color(hex) }, uTime: { value: 0 }, uOpacity: { value: 0.95 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv*2.0-1.0; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `
      uniform vec3 uColor; uniform float uTime, uOpacity; varying vec2 vUv;
      void main() {
        float r = length(vUv);
        if (r > 1.02) discard;
        float a = atan(vUv.y, vUv.x) + uTime * 0.75;
        float a2 = atan(vUv.y, vUv.x) - uTime * 1.15;
        float outerRing = smoothstep(0.04, 0.0, abs(r - 0.94)) + smoothstep(0.02, 0.0, abs(r - 0.87));
        float midRing = smoothstep(0.032, 0.0, abs(r - 0.66));
        float innerRing = smoothstep(0.028, 0.0, abs(r - 0.36));
        float star1 = smoothstep(0.048, 0.0, abs(r - (0.62 + sin(a * 6.0) * 0.19)));
        float star2 = smoothstep(0.038, 0.0, abs(r - (0.48 + cos(a2 * 8.0) * 0.14)));
        float ticks = step(0.35, sin(a2 * 30.0)) * smoothstep(0.06, 0.0, abs(r - 0.78));
        float glow = exp(-r * 2.4) * 0.42;
        float mask = clamp(outerRing + midRing * 0.8 + innerRing * 0.75 + star1 * 0.9 + star2 * 0.75 + ticks * 0.65 + glow, 0.0, 1.0);
        vec3 col = mix(uColor * 1.4, vec3(1.0), smoothstep(0.7, 1.0, mask) * 0.6);
        gl_FragColor = vec4(col, mask * uOpacity);
      }
    `,
  });
  return new THREE.Mesh(geo, mat);
}

/* ===== 3. ĐẠN MŨI TÊN ÁNH SÁNG & TINH CẦU PHÁP SƯ (Sculpted Glowing Projectiles!) ===== */
export function makeElementalProjectile(elHex, isBow, isCharged = false) {
  const g = new THREE.Group();
  const sc = isCharged ? 1.55 : 1.0;
  if (isBow) {
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.03 * sc, 0.05 * sc, 1.55 * sc, 6), new THREE.MeshBasicMaterial({ color: 0xffffff, blending: THREE.AdditiveBlending }));
    shaft.rotation.x = Math.PI / 2;
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.16 * sc, 0.55 * sc, 4), new THREE.MeshBasicMaterial({ color: elHex, blending: THREE.AdditiveBlending }));
    head.rotation.x = Math.PI / 2; head.position.z = 0.82 * sc;
    const trail = new THREE.Mesh(new THREE.ConeGeometry(0.22 * sc, 1.9 * sc, 8, 1, true), new THREE.MeshBasicMaterial({ color: elHex, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false }));
    trail.rotation.x = -Math.PI / 2; trail.position.z = -0.75 * sc;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.24 * sc, 0.03 * sc, 5, 16), new THREE.MeshBasicMaterial({ color: 0xffffff, blending: THREE.AdditiveBlending }));
    g.add(shaft, head, trail, ring);
    if (isCharged) {
      const r2 = new THREE.Mesh(new THREE.TorusGeometry(0.42 * sc, 0.035 * sc, 6, 18), new THREE.MeshBasicMaterial({ color: elHex, blending: THREE.AdditiveBlending }));
      r2.position.z = -0.3; g.add(r2);
    }
  } else {
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.26 * sc, 1), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    const halo = new THREE.Mesh(new THREE.SphereGeometry(0.42 * sc, 12, 10), new THREE.MeshBasicMaterial({ color: elHex, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.48 * sc, 0.04 * sc, 6, 18), new THREE.MeshBasicMaterial({ color: elHex, blending: THREE.AdditiveBlending }));
    ring.rotation.x = Math.PI / 2;
    g.add(core, halo, ring);
  }
  return g;
}

/* ===== 4. VỤ NỔ ĐÁP ĐẤT / CỌC TINH THỂ XUNG KÍCH (Radial Impact Spikes!) ===== */
export function makeImpactSpikes(x, y, z, radius, hex, count = 8) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const mOuter = new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false });
  const mCore = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.88, blending: THREE.AdditiveBlending, depthWrite: false });
  for (let i = 0; i < count; i++) {
    const a = (i / count) * TAU;
    const sp = new THREE.Mesh(new THREE.ConeGeometry(0.42, 3.8 + (i % 2) * 1.4, 4), i % 2 ? mOuter : mCore);
    sp.position.set(Math.cos(a) * radius * 0.45, 1.3, Math.sin(a) * radius * 0.45);
    sp.rotation.set(Math.sin(a) * 0.55, -a, -Math.cos(a) * 0.55);
    g.add(sp);
  }
  return g;
}

/* ===== 5. LỐC XOÁY GIÓ 4 LỚP + LƯỠI KIẾM GIÓ XOAY QUANH! ===== */
export function makeAnemoTornado(hex = 0x54e0b8) {
  const g = new THREE.Group();
  const makeShell = (rTop, rBot, h, spd, op) => {
    const geo = new THREE.CylinderGeometry(rTop, rBot, h, 32, 12, true);
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      uniforms: { uColor: { value: new THREE.Color(hex) }, uTime: { value: 0 }, uSpd: { value: spd }, uOp: { value: op } },
      vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader: `
        uniform vec3 uColor; uniform float uTime, uSpd, uOp; varying vec2 vUv;
        ${_noiseChunk}
        void main() {
          float sw = vUv.x * 7.0 + vUv.y * 2.8 - uTime * uSpd;
          float n = vFbm(vec2(sw, vUv.y * 4.5 - uTime * 2.2));
          float band = smoothstep(0.30, 0.78, n);
          float fade = smoothstep(0.0, 0.18, vUv.y) * smoothstep(1.0, 0.70, vUv.y);
          vec3 col = mix(uColor * 1.3, vec3(0.96, 1.0, 0.98), smoothstep(0.60, 0.95, n) * 0.55);
          gl_FragColor = vec4(col * 1.2, band * fade * uOp);
        }
      `,
    });
    const m = new THREE.Mesh(geo, mat);
    m.position.y = h / 2;
    return m;
  };
  const s1 = makeShell(4.2, 1.0, 10.5, 2.8, 0.56);
  const s2 = makeShell(2.9, 0.65, 8.8, -3.6, 0.52);
  const s3 = makeShell(1.8, 0.3, 7.2, 4.6, 0.44);
  const s4 = makeShell(5.0, 1.6, 4.2, -2.0, 0.38);
  // Subtle saturated inner-core spiral ribbon (NormalBlending so it stays vivid cyan-teal in bright daylight!)
  const darkCoreMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(0.65), transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false, wireframe: false });
  const darkCore = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 0.55, 8.8, 18, 1, true), darkCoreMat);
  darkCore.position.y = 4.4;
  const sigil = makeMagicCircle(4.8, hex); sigil.position.y = 0.22;
  const blades = new THREE.Group();
  const blMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    const b = new THREE.Mesh(new THREE.RingGeometry(1.6 + (i % 3) * 0.7, 2.15 + (i % 3) * 0.7, 16, 1, 0, 1.6), blMat);
    b.position.y = 1.6 + i * 1.25; b.rotation.x = Math.PI / 2 + (i % 2 ? 0.3 : -0.3); b.rotation.z = a;
    blades.add(b);
  }
  g.add(darkCore, s1, s2, s3, s4, blades, sigil);
  g.userData = { shells: [s1, s2, s3, s4], blades, sigil, darkCore, setColor(cHex) { [s1, s2, s3, s4, sigil].forEach((m) => m.material.uniforms.uColor.value.setHex(cHex)); darkCore.material.color.setHex(cHex).multiplyScalar(0.65); } };
  return g;
}

/* ===== 6. PHƯỢNG HOÀNG NỘ HỎA & VÒNG ĐẤT CHÁY (Molten Cathedral + Flapping Phoenix!) ===== */
export function makePyroDomain(radius = 9.8) {
  const g = new THREE.Group();
  const sigil = makeMagicCircle(radius, 0xff5a22); sigil.position.y = 0.22;
  const wallGeo = new THREE.CylinderGeometry(radius, radius * 1.03, 3.8, 36, 1, true);
  const wallMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `
      uniform float uTime; varying vec2 vUv;
      ${_noiseChunk}
      void main() {
        float fl = vFbm(vec2(vUv.x * 16.0, vUv.y * 3.2 - uTime * 4.2));
        float h = smoothstep(1.0, 0.04, vUv.y) * smoothstep(0.24, 0.72, fl + (1.0 - vUv.y) * 0.48);
        vec3 col = mix(vec3(1.0, 0.18, 0.02), vec3(1.0, 0.92, 0.42), smoothstep(0.3, 0.88, h));
        gl_FragColor = vec4(col * 1.45, h * 0.68);
      }
    `,
  });
  const wall = new THREE.Mesh(wallGeo, wallMat); wall.position.y = 1.9;
  const innerWall = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.55, radius * 0.6, 2.0, 28, 1, true), wallMat); innerWall.position.y = 1.0;
  g.add(sigil, wall, innerWall);
  g.userData = { sigil, wall };
  return g;
}

export function makePyroPhoenix() {
  const g = new THREE.Group();
  const flameMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uTime: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform float uTime; varying vec2 vUv;
      ${_noiseChunk}
      void main() {
        float fl = vFbm(vec2(vUv.x * 5.0 - uTime * 3.8, vUv.y * 4.0 + uTime * 2.2));
        vec3 deep = vec3(0.92, 0.14, 0.02);
        vec3 mid  = vec3(1.00, 0.48, 0.06);
        vec3 gold = vec3(1.00, 0.94, 0.56);
        float c = clamp(fl * 0.85 + (1.0 - vUv.x) * 0.35, 0.0, 1.0);
        vec3 col = mix(deep, mix(mid, gold, smoothstep(0.45, 0.92, c)), smoothstep(0.15, 0.72, c));
        float a = smoothstep(0.08, 0.42, fl + 0.38);
        gl_FragColor = vec4(col * 1.25, a * 0.95);
      }
    `,
  });
  const glowM = new THREE.MeshBasicMaterial({ color: 0xffd24a, transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false });
  const crestM = new THREE.MeshBasicMaterial({ color: 0xfff6c2 });
  // Sleek sculpted bird torso + soaring neck/head crest
  const torso = new THREE.Mesh(new THREE.ConeGeometry(0.75, 4.6, 10), flameMat); torso.rotation.x = Math.PI / 2; g.add(torso);
  const core = new THREE.Mesh(new THREE.ConeGeometry(0.42, 4.0, 8), crestM); core.rotation.x = Math.PI / 2; core.position.z = 0.25; g.add(core);
  const crest = new THREE.Mesh(new THREE.ConeGeometry(0.26, 1.7, 5), glowM); crest.position.set(0, 0.65, 1.6); crest.rotation.x = -0.65; g.add(crest);
  // Multi-feathered swept anime flame wings!
  const wL = new THREE.Group(), wR = new THREE.Group();
  [-1, 1].forEach((s) => {
    const wg = s < 0 ? wL : wR;
    for (let f = 0; f < 5; f++) {
      const len = 6.2 - f * 0.75, wid = 0.95 - f * 0.1;
      const sh = new THREE.Shape();
      sh.moveTo(0, 0); sh.quadraticCurveTo(s * len * 0.55, wid * 0.8, s * len, -f * 0.25);
      sh.quadraticCurveTo(s * len * 0.48, -wid * 0.45, 0, -wid * 0.5);
      const plume = new THREE.Mesh(new THREE.ShapeGeometry(sh), f % 2 === 0 ? flameMat : glowM);
      plume.rotation.x = -Math.PI / 2 + 0.14;
      plume.rotation.z = s * (-0.08 - f * 0.16);
      plume.position.set(0, 0.15 - f * 0.04, 0.8 - f * 0.42);
      wg.add(plume);
    }
  });
  // 3 flowing blazing tail streamers
  for (let i = -1; i <= 1; i++) {
    const ts = new THREE.Shape();
    ts.moveTo(-0.35, 0); ts.quadraticCurveTo(i * 0.6, -2.8, i * 1.1, -6.4); ts.quadraticCurveTo(i * 0.2, -3.2, 0.35, 0);
    const tail = new THREE.Mesh(new THREE.ShapeGeometry(ts), i === 0 ? flameMat : glowM);
    tail.rotation.x = -Math.PI / 2; tail.position.set(i * 0.32, 0.1, -1.6);
    g.add(tail);
  }
  g.add(wL, wR);
  g.userData = { wL, wR, flameMat };
  return g;
}

/* ===== 7. ĐÀI SEN BĂNG 3 TẦNG + MẢNH PHA LÊ BAY QUANH ===== */
export function makeCryoLotus() {
  const g = new THREE.Group();
  const petalM = new THREE.MeshStandardMaterial({ color: 0xa6ecff, emissive: 0x42b4f5, emissiveIntensity: 1.0, roughness: 0.06, metalness: 0.6, transparent: true, opacity: 0.88 });
  const tier1 = new THREE.Group(), tier2 = new THREE.Group(), shards = new THREE.Group();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    const p1 = new THREE.Mesh(new THREE.ConeGeometry(0.7, 2.9, 4), petalM);
    p1.position.set(Math.cos(a) * 1.55, 0.3, Math.sin(a) * 1.55); p1.rotation.set(Math.cos(a) * 0.7, -a, Math.sin(a) * 0.7); tier1.add(p1);
    const a2 = a + Math.PI / 6;
    const p2 = new THREE.Mesh(new THREE.ConeGeometry(0.45, 2.0, 4), petalM);
    p2.position.set(Math.cos(a2) * 0.9, 1.0, Math.sin(a2) * 0.9); p2.rotation.set(Math.cos(a2) * 0.35, -a2, Math.sin(a2) * 0.35); tier2.add(p2);
    const s = new THREE.Mesh(new THREE.OctahedronGeometry(0.35, 0), new THREE.MeshBasicMaterial({ color: 0xdff8ff, blending: THREE.AdditiveBlending }));
    s.position.set(Math.cos(a) * 4.2, 0.2 + (i % 3) * 1.1, Math.sin(a) * 4.2); shards.add(s);
  }
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.85, 0), new THREE.MeshBasicMaterial({ color: 0xffffff })); core.position.y = 0.9;
  const sigil = makeMagicCircle(10.0, 0x82e0ff); sigil.position.y = -3.95;
  g.add(tier1, tier2, shards, core, sigil);
  g.userData = { tier1, tier2, shards, sigil };
  return g;
}

/* ===== 8. TIA SÉT PHÂN NHÁNH 3D SẮC NÉT (Razor-sharp Raiden white core + vivid electric violet forks!) ===== */
export function makeLightningBolt(x, y, z, height = 24, hex = 0x9c4aff) {
  const g = new THREE.Group();
  const makeSeg = (pts, r, col, op, add = false) => {
    const curve = new THREE.CatmullRomCurve3(pts);
    return new THREE.Mesh(new THREE.TubeGeometry(curve, 14, r, 5, false), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, depthWrite: false }));
  };
  const main = [];
  for (let i = 0; i <= 10; i++) {
    const t = i / 10, jit = (i === 0 || i === 10) ? 0 : 2.1;
    main.push(new THREE.Vector3(x + (Math.random() - 0.5) * jit, y + t * height, z + (Math.random() - 0.5) * jit));
  }
  // Crisp razor core + electric inner rim + soft glowing outer aura (zero boxy thick stripes!)
  g.add(
    makeSeg(main, 0.12, 0xffffff, 1.0, false),
    makeSeg(main, 0.30, hex, 0.92, false),
    makeSeg(main, 0.72, hex, 0.28, true),
  );
  // 5 sharp zig-zag branching forks cracking across the sky!
  [2, 3, 5, 6, 8].forEach((idx) => {
    const start = main[idx];
    const dirX = (Math.random() - 0.5) * 6.5, dirZ = (Math.random() - 0.5) * 6.5;
    const mid = start.clone().add(new THREE.Vector3(dirX * 0.5 + (Math.random() - 0.5) * 1.6, -2.2, dirZ * 0.5 + (Math.random() - 0.5) * 1.6));
    const end = start.clone().add(new THREE.Vector3(dirX, -5.0, dirZ));
    g.add(makeSeg([start, mid, end], 0.06, 0xffffff, 0.96, false));
    g.add(makeSeg([start, mid, end], 0.15, hex, 0.72, false));
  });
  return g;
}

export function makeLightningArc(x1, y1, z1, x2, y2, z2, hex = 0xc48aff) {
  const g = new THREE.Group();
  const pts = [];
  for (let i = 0; i <= 6; i++) {
    const t = i / 6, jit = (i === 0 || i === 6) ? 0 : 0.85;
    pts.push(new THREE.Vector3(x1 + (x2 - x1) * t + (Math.random() - 0.5) * jit, y1 + (y2 - y1) * t + (Math.random() - 0.5) * jit, z1 + (z2 - z1) * t + (Math.random() - 0.5) * jit));
  }
  const c = new THREE.CatmullRomCurve3(pts);
  g.add(new THREE.Mesh(new THREE.TubeGeometry(c, 10, 0.08, 5, false), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false })));
  g.add(new THREE.Mesh(new THREE.TubeGeometry(c, 10, 0.24, 5, false), new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: 0.65, blending: THREE.AdditiveBlending, depthWrite: false })));
  return g;
}

/* ===== 9. THỦY KIẾM, THIÊN THẠCH, THÁNH ĐƯỜNG THẢO & HỐ ĐEN GIÓ ===== */
export function makeHydroSwordsGroup() {
  const g = new THREE.Group();
  const bladeS = new THREE.Shape();
  bladeS.moveTo(0, -1.0); bladeS.quadraticCurveTo(0.32, 0, 0.06, 1.5); bladeS.quadraticCurveTo(-0.20, 0.35, 0, -1.0);
  const bGeo = new THREE.ShapeGeometry(bladeS);
  const bMat = new THREE.MeshBasicMaterial({ color: 0x45d8ff, side: THREE.DoubleSide, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false });
  const cMat = new THREE.MeshBasicMaterial({ color: 0xe6fbff, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
  for (let i = 0; i < 4; i++) {
    const sg = new THREE.Group(); const a = (i / 4) * TAU;
    sg.position.set(Math.cos(a) * 2.55, 1.35, Math.sin(a) * 2.55); sg.rotation.y = -a + Math.PI / 2;
    const outer = new THREE.Mesh(bGeo, bMat); outer.scale.set(1.35, 1.15, 1);
    const inner = new THREE.Mesh(bGeo, cMat); inner.scale.set(0.55, 0.96, 1);
    sg.add(outer, inner); g.add(sg);
  }
  const ring = new THREE.Mesh(new THREE.TorusGeometry(2.55, 0.05, 6, 36), new THREE.MeshBasicMaterial({ color: 0x7be6ff, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending }));
  ring.rotation.x = Math.PI / 2; ring.position.y = 1.35; g.add(ring);
  return g;
}

export function makeGeoMeteor() {
  const g = new THREE.Group();
  const core = new THREE.Mesh(new THREE.DodecahedronGeometry(3.6, 2), new THREE.MeshStandardMaterial({ color: 0x422a14, emissive: 0xffa824, emissiveIntensity: 1.55, roughness: 0.42, metalness: 0.4 }));
  const aura = new THREE.Mesh(new THREE.ConeGeometry(4.8, 16.0, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0xffb838, transparent: true, opacity: 0.46, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false }));
  aura.position.y = 6.2; aura.rotation.x = Math.PI;
  const r1 = new THREE.Mesh(new THREE.TorusGeometry(4.5, 0.16, 8, 36), new THREE.MeshBasicMaterial({ color: 0xffe49c, blending: THREE.AdditiveBlending }));
  r1.rotation.x = Math.PI / 2;
  g.add(core, aura, r1);
  return g;
}

export function makeGeoStele() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.15, 4.8, 1.15), new THREE.MeshStandardMaterial({ color: 0xc9963e, emissive: 0x9c5e10, emissiveIntensity: 0.45, metalness: 0.65, roughness: 0.28 }));
  body.position.y = 2.4; g.add(body);
  const cap = new THREE.Mesh(new THREE.OctahedronGeometry(0.95, 0), new THREE.MeshBasicMaterial({ color: 0xffe280, blending: THREE.AdditiveBlending }));
  cap.position.y = 5.4; g.add(cap);
  [1.4, 3.2].forEach((y) => {
    const r = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.08, 6, 4), new THREE.MeshBasicMaterial({ color: 0xffdf7a, blending: THREE.AdditiveBlending }));
    r.rotation.x = Math.PI / 2; r.rotation.z = Math.PI / 4; r.position.y = y; g.add(r);
  });
  return g;
}

export function makeDendroSanctuary(radius = 11.5) {
  const g = new THREE.Group();
  const sigil = makeMagicCircle(radius, 0x7be856); sigil.position.y = 0.22;
  const ribM = new THREE.MeshBasicMaterial({ color: 0xaaff78, transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(radius, 24, 14, 0, TAU, 0, Math.PI * 0.48), new THREE.MeshBasicMaterial({ color: 0x7be856, transparent: true, opacity: 0.16, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
  const halo = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.14, 6, 48), ribM); halo.rotation.x = Math.PI / 2; halo.position.y = 0.35;
  const innerDome = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.55, 0.08, 6, 36), ribM); innerDome.rotation.x = Math.PI / 2; innerDome.position.y = 4.2;
  g.add(sigil, dome, halo, innerDome);
  g.userData = { sigil };
  return g;
}

export function makeWindBlackhole() {
  const g = new THREE.Group();
  const core = new THREE.Mesh(new THREE.SphereGeometry(1.2, 18, 14), new THREE.MeshBasicMaterial({ color: 0x051c1d }));
  const r1 = new THREE.Mesh(new THREE.TorusGeometry(2.4, 0.2, 8, 36), new THREE.MeshBasicMaterial({ color: 0x54e0b8, blending: THREE.AdditiveBlending }));
  const r2 = new THREE.Mesh(new THREE.TorusGeometry(3.4, 0.14, 8, 36), new THREE.MeshBasicMaterial({ color: 0xaaffec, transparent: true, opacity: 0.78, blending: THREE.AdditiveBlending }));
  const r3 = new THREE.Mesh(new THREE.TorusGeometry(4.4, 0.08, 6, 36), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending }));
  r2.rotation.x = Math.PI / 2.2; r3.rotation.y = Math.PI / 3;
  g.add(core, r1, r2, r3);
  g.userData = { r1, r2, r3 };
  return g;
}

export function makeDashBurst(x, y, z, yaw, hex) {
  const g = new THREE.Group();
  g.position.set(x, y + 1.0, z); g.rotation.y = yaw;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.08, 6, 24), new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: 0.88, blending: THREE.AdditiveBlending, depthWrite: false }));
  const r2 = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.05, 6, 20), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
  r2.position.z = -0.35;
  g.add(ring, r2);
  return g;
}

/* ================================================================
   ĐỢT MỞ RỘNG VFX SKILL: vòm xung kích, cọc mọc từ đất (băng/đá/dây leo/lửa),
   cột nguyên tố (lửa/nước/gió), sóng quét mặt đất & mây bão sét!
   ================================================================ */

/* Vòm xung kích Fresnel nở ra (mọi chiêu Nộ đều có!) */
export function makeShockDome(radius, hex) {
  const geo = new THREE.SphereGeometry(radius, 36, 22, 0, TAU, 0, Math.PI * 0.5);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { uColor: { value: new THREE.Color(hex) }, uProg: { value: 0 }, uTime: { value: 0 } },
    vertexShader: `varying vec3 vN; varying vec3 vV; varying vec3 vP;
      void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); vP = position; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `
      uniform vec3 uColor; uniform float uProg, uTime; varying vec3 vN; varying vec3 vV; varying vec3 vP;
      ${_noiseChunk}
      void main() {
        float fres = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.2);
        float n = vFbm(vP.xz * 0.45 + vP.y * 0.6 - uTime * 1.6);
        float band = smoothstep(0.35, 0.82, n);
        float a = (fres * 1.2 + band * 0.24) * (1.0 - uProg);
        vec3 col = mix(uColor * 1.4, vec3(1.0), fres * 0.6);
        gl_FragColor = vec4(col * 1.3, clamp(a, 0.0, 1.0));
      }
    `,
  });
  return new THREE.Mesh(geo, mat);
}

/* Cọc/tinh thể/dây leo/lửa mọc vọt từ đất theo hàng hoặc vòng tròn */
export function makeSpikeField(x, y, z, yaw, hex, opts = {}) {
  const { style = 'ice', layout = 'line', len = 8, radius = 4, count = 6 } = opts;
  const cfg = {
    ice:  { col: hex, core: 0xffffff, h: [3.4, 6.0], r: [0.5, 0.95], sides: 5, op: 0.94, add: false },
    geo:  { col: 0xd9a441, core: 0xfff0b0, h: [3.0, 5.4], r: [0.75, 1.15], sides: 4, op: 0.96, add: false },
    vine: { col: 0x57c23a, core: 0xd8ffaa, h: [2.6, 5.0], r: [0.3, 0.6], sides: 6, op: 0.96, add: false },
    fire: { col: 0xff5a14, core: 0xffe27a, h: [3.2, 6.0], r: [0.6, 1.1], sides: 6, op: 0.92, add: true },
  }[style] || { col: hex, core: 0xffffff, h: [3, 5], r: [0.5, 0.9], sides: 5, op: 0.92, add: false };

  const g = new THREE.Group();
  g.position.set(x, y, z); g.rotation.y = yaw;
  const outerM = new THREE.MeshBasicMaterial({ color: cfg.col, transparent: true, opacity: cfg.op, side: THREE.DoubleSide, depthWrite: false, blending: cfg.add ? THREE.AdditiveBlending : THREE.NormalBlending });
  const coreM = new THREE.MeshBasicMaterial({ color: cfg.core, transparent: true, opacity: 0.82, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
  outerM.userData.baseOp = cfg.op; coreM.userData.baseOp = 0.82;
  for (let i = 0; i < count; i++) {
    const t = count > 1 ? i / (count - 1) : 0;
    let px, pz, delay;
    if (layout === 'ring') {
      const a = (i / count) * TAU + Math.random() * 0.25;
      px = Math.cos(a) * radius; pz = Math.sin(a) * radius; delay = (i / count) * 0.22;
    } else {
      px = (Math.random() - 0.5) * 2.4; pz = 1.4 + t * len; delay = t * 0.28;
    }
    const h = cfg.h[0] + Math.random() * (cfg.h[1] - cfg.h[0]);
    const r = cfg.r[0] + Math.random() * (cfg.r[1] - cfg.r[0]);
    const geo = new THREE.ConeGeometry(r, h, cfg.sides); geo.translate(0, h / 2, 0);
    const sp = new THREE.Mesh(geo, outerM);
    sp.position.set(px, 0, pz);
    sp.rotation.set((Math.random() - 0.5) * 0.42, Math.random() * TAU, (Math.random() - 0.5) * 0.42);
    const cgeo = new THREE.ConeGeometry(r * 0.52, h * 0.92, cfg.sides); cgeo.translate(0, h * 0.46, 0);
    sp.add(new THREE.Mesh(cgeo, coreM));
    sp.userData.delay = delay;
    g.add(sp);
  }
  return g;
}

/* Cột nguyên tố bốc cao (lửa / thủy trụ / gió) — xoắn ốc fBM sắc lửa + mềm viền Fresnel không bị khối ống cứng! */
export function makeElementColumn(r, h, colA, colB) {
  const geo = new THREE.CylinderGeometry(r * 0.36, r * 0.95, h, 28, 12, true); geo.translate(0, h / 2, 0);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uA: { value: new THREE.Color(colA) }, uB: { value: new THREE.Color(colB) }, uTime: { value: 0 }, uProg: { value: 0 } },
    vertexShader: `
      uniform float uTime;
      varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      void main(){
        vUv = uv;
        vec3 p = position;
        float sway = sin(uv.y * 5.2 - uTime * 7.5) * 0.24 * uv.y;
        p.x += sway; p.z += cos(uv.y * 4.5 - uTime * 6.8) * 0.24 * uv.y;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform vec3 uA, uB; uniform float uTime, uProg;
      varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      ${_noiseChunk}
      void main() {
        float twist = vUv.x * 8.0 + vUv.y * 2.6;
        float fl1 = vFbm(vec2(twist + uTime * 1.4, vUv.y * 3.8 - uTime * 5.4));
        float fl2 = vFbm(vec2(twist * 1.8 - uTime * 1.1, vUv.y * 6.2 - uTime * 7.0));
        float flame = fl1 * 0.65 + fl2 * 0.45;
        float edge = pow(abs(dot(normalize(vN), normalize(vV))), 0.72);
        float tipFade = smoothstep(1.0, 0.08, vUv.y);
        float baseFade = smoothstep(0.0, 0.12, vUv.y);
        float mask = smoothstep(0.42, 0.78, flame + (1.0 - vUv.y) * 0.26) * tipFade * baseFade * edge;
        float fadeT = 1.0 - smoothstep(0.55, 1.0, uProg);
        vec3 col = mix(uA * 1.25, uB * 1.4, smoothstep(0.22, 0.82, mask + fl2 * 0.35));
        gl_FragColor = vec4(col * 1.25, clamp(mask * 1.15 * fadeT, 0.0, 0.94));
      }
    `,
  });
  return new THREE.Mesh(geo, mat);
}

/* Sóng quét mặt đất (quạt hoặc vòng tròn đầy đủ) */
export function makeGroundWave(range, hex, span = TAU, yaw = 0) {
  const inner = 0.4;
  const geo = new THREE.RingGeometry(inner, range, 56, 1, -span / 2, span);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { uColor: { value: new THREE.Color(hex) }, uProg: { value: 0 }, uTime: { value: 0 } },
    vertexShader: `varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform vec3 uColor; uniform float uProg, uTime; varying vec3 vP;
      void main() {
        float rad = clamp((length(vP.xy) - ${inner.toFixed(2)}) / ${(range - inner).toFixed(2)}, 0.0, 1.0);
        float front = smoothstep(0.10, 0.0, abs(rad - uProg));
        float trail = smoothstep(uProg + 0.02, uProg - 0.36, rad) * (0.5 + 0.5 * sin((rad - uProg) * 30.0 - uTime * 8.0));
        float a = (front * 1.2 + trail * 0.5) * (1.0 - uProg * 0.6);
        vec3 col = mix(uColor * 1.5, vec3(1.0), front * 0.7);
        gl_FragColor = vec4(col * 1.3, clamp(a, 0.0, 1.0));
      }
    `,
  });
  const m = new THREE.Mesh(geo, mat);
  m.rotation.x = -Math.PI / 2; m.rotation.z = yaw - Math.PI / 2;
  return m;
}

/* Mây bão sét tím vòm thấp u ám phía trên đấu trường (Thiên Lôi Phán Quyết) */
export function makeStormCloud(radius) {
  const geo = new THREE.SphereGeometry(radius, 40, 14, 0, TAU, 0, Math.PI * 0.34);
  geo.scale(1, 0.24, 1);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uTime: { value: 0 }, uFlick: { value: 0 } },
    vertexShader: `varying vec2 vUv; varying vec3 vP; void main(){ vUv = (position.xz / ${radius.toFixed(1)}); vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform float uTime, uFlick; varying vec2 vUv; varying vec3 vP;
      ${_noiseChunk}
      void main() {
        float r = length(vUv);
        float n = vFbm(vP.xz * 0.16 + vec2(uTime * 0.55, -uTime * 0.35));
        float n2 = vFbm(vP.xz * 0.34 - vec2(uTime * 0.75, uTime * 0.3));
        float dens = smoothstep(0.24, 0.72, n * 0.7 + n2 * 0.55) * (1.0 - smoothstep(0.55, 1.0, r));
        vec3 dark = vec3(0.09, 0.04, 0.22);
        vec3 lit = vec3(0.62, 0.34, 1.00);
        vec3 col = mix(dark, lit, n2 * 0.72) + vec3(0.88, 0.75, 1.0) * uFlick * (0.45 + n);
        gl_FragColor = vec4(col, clamp(dens * 0.94, 0.0, 0.94));
      }
    `,
  });
  return new THREE.Mesh(geo, mat);
}

/* Tia va chạm ngôi sao anime 4 cánh sắc nét ngay điểm trúng đòn! */
export function makeHitSpark(hex, crit = false) {
  const g = new THREE.Group();
  const s = crit ? 1.55 : 1.0;
  const colM = new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: 0.96, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false });
  const wM = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 1.0, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false });
  const starSh = (l, w) => {
    const sh = new THREE.Shape();
    sh.moveTo(0, l); sh.lineTo(w, w); sh.lineTo(l, 0); sh.lineTo(w, -w);
    sh.lineTo(0, -l); sh.lineTo(-w, -w); sh.lineTo(-l, 0); sh.lineTo(-w, w);
    sh.closePath();
    return new THREE.ShapeGeometry(sh);
  };
  const outer = new THREE.Mesh(starSh(1.55 * s, 0.14 * s), colM);
  const inner = new THREE.Mesh(starSh(0.95 * s, 0.09 * s), wM);
  const diag = new THREE.Mesh(starSh(1.1 * s, 0.08 * s), colM); diag.rotation.z = Math.PI / 4;
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.45 * s, 0.62 * s, 20), colM);
  g.add(outer, inner, diag, ring);
  g.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
  return g;
}

/* Vòng cảnh báo đỏ dưới đất khi quái sắp tung đòn (báo hiệu Né Hoàn Hảo!) */
export function makeTelegraphRing(radius = 2.6) {
  const g = new THREE.Group();
  const rim = new THREE.Mesh(
    new THREE.RingGeometry(radius * 0.84, radius, 32),
    new THREE.MeshBasicMaterial({ color: 0xff3048, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false })
  );
  rim.rotation.x = -Math.PI / 2;
  const fill = new THREE.Mesh(
    new THREE.CircleGeometry(radius * 0.84, 28),
    new THREE.MeshBasicMaterial({ color: 0xff2842, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false })
  );
  fill.rotation.x = -Math.PI / 2; fill.scale.setScalar(0.15);
  g.add(rim, fill);
  g.userData = { rim, fill };
  return g;
}

/* Khối pha lê băng 3D đóng cứng kẻ địch bị ĐÓNG BĂNG! */
export function makeIceCage(radius = 1.15) {
  const g = new THREE.Group();
  const m = new THREE.MeshStandardMaterial({
    color: 0xbef2ff, emissive: 0x3eb8ff, emissiveIntensity: 0.45,
    roughness: 0.08, metalness: 0.35, transparent: true, opacity: 0.68, flatShading: true,
  });
  const main = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.72, radius * 1.18, radius * 2.4, 6), m);
  main.position.y = radius * 1.15;
  const top = new THREE.Mesh(new THREE.ConeGeometry(radius * 0.72, radius * 0.85, 6), m);
  top.position.y = radius * 2.75;
  g.add(main, top);
  return g;
}
