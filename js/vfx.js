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
  const fireM = new THREE.MeshBasicMaterial({ color: 0xff5a18, transparent: true, opacity: 0.94, side: THREE.DoubleSide, depthWrite: false });
  const rimM = new THREE.MeshBasicMaterial({ color: 0xffdc52, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false });
  const coreM = new THREE.MeshBasicMaterial({ color: 0xfff8c8 });
  const body = new THREE.Mesh(new THREE.ConeGeometry(1.35, 5.6, 10), coreM); body.rotation.x = Math.PI / 2; g.add(body);
  const wL = new THREE.Group(), wR = new THREE.Group();
  [-1, 1].forEach((s) => {
    const ws = new THREE.Shape();
    ws.moveTo(0, 0.5); ws.quadraticCurveTo(s * 3.2, 2.5, s * 6.4, 0.7);
    ws.quadraticCurveTo(s * 4.4, -0.7, s * 5.0, -1.9);
    ws.quadraticCurveTo(s * 2.5, -0.9, 0, -2.0);
    const wing = new THREE.Mesh(new THREE.ShapeGeometry(ws), fireM);
    const wGlow = new THREE.Mesh(new THREE.ShapeGeometry(ws), rimM); wGlow.scale.setScalar(1.08);
    wing.rotation.x = -Math.PI / 2; wGlow.rotation.x = -Math.PI / 2;
    (s < 0 ? wL : wR).add(wing, wGlow);
  });
  const tail = new THREE.Mesh(new THREE.ConeGeometry(1.6, 6.2, 8, 1, true), fireM);
  tail.rotation.x = -Math.PI / 2; tail.position.z = -4.2;
  g.add(wL, wR, tail);
  g.userData = { wL, wR };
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
