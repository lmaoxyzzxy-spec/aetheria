'use strict';
import * as THREE from 'three';
import { TAU } from './core.js';

const _noiseChunk = `
float vHash(vec2 p){ p=fract(p*vec2(127.1,311.7)); p+=dot(p,p+34.23); return fract(p.x*p.y); }
float vNoise(vec2 p){ vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.0-2.0*f); return mix(mix(vHash(i),vHash(i+vec2(1,0)),u.x),mix(vHash(i+vec2(0,1)),vHash(i+vec2(1,1)),u.x),u.y); }
float vFbm(vec2 p){ float v=0.0, a=0.5; for(int i=0;i<3;i++){ v+=a*vNoise(p); p*=2.06; a*=0.5; } return v; }
`;

/* ===== 1. SLASH ARC CRESCENT SHADER (Vệt chém phát sáng rực rỡ kiểu Genshin!) ===== */
export function makeSlashMesh(innerR, outerR, hex, tiltX = -Math.PI / 2, tiltZ = 0) {
  const geo = new THREE.RingGeometry(innerR, outerR, 36, 2, -1.38, 2.76);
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
        float ang = (atan(vP.y, vP.x) + 1.38) / 2.76; // 0..1 along blade arc
        float rad = clamp((length(vP.xy) - ${innerR.toFixed(2)}) / ${(outerR - innerR).toFixed(2)}, 0.0, 1.0);
        float streak = vFbm(vec2(ang * 8.0 - uProg * 6.0, rad * 5.0));
        float lead = smoothstep(uProg - 0.65, uProg + 0.08, ang) * smoothstep(uProg + 0.25, uProg - 0.02, ang);
        float edge = sin(rad * 3.14159);
        float alpha = (lead * 0.9 + edge * streak * (1.0 - uProg) * 0.85) * edge * (1.0 - uProg * 0.92);
        vec3 col = mix(uColor * 1.4, vec3(1.0, 1.0, 0.96), smoothstep(0.55, 0.95, rad) * 0.78 + lead * 0.35);
        gl_FragColor = vec4(col * 1.35, clamp(alpha, 0.0, 1.0));
      }
    `,
  });
  const m = new THREE.Mesh(geo, mat);
  m.rotation.x = tiltX;
  m.rotation.z = tiltZ;
  return m;
}

/* ===== 2. VÒNG MA PHÁP NGUYÊN TỐ (Magic Rune Mandala projected on ground!) ===== */
export function makeMagicCircle(radius, hex) {
  const geo = new THREE.PlaneGeometry(radius * 2, radius * 2, 1, 1);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { uColor: { value: new THREE.Color(hex) }, uTime: { value: 0 }, uOpacity: { value: 0.9 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv*2.0-1.0; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `
      uniform vec3 uColor; uniform float uTime, uOpacity; varying vec2 vUv;
      void main() {
        float r = length(vUv);
        if (r > 1.02) discard;
        float a = atan(vUv.y, vUv.x) + uTime * 0.65;
        float a2 = atan(vUv.y, vUv.x) - uTime * 0.9;
        float outerRing = smoothstep(0.045, 0.0, abs(r - 0.93));
        float midRing = smoothstep(0.035, 0.0, abs(r - 0.68));
        float innerRing = smoothstep(0.03, 0.0, abs(r - 0.38));
        // 8-point elemental star petals + rotating ticks
        float star = smoothstep(0.055, 0.0, abs(r - (0.62 + sin(a * 8.0) * 0.16)));
        float ticks = step(0.45, sin(a2 * 24.0)) * smoothstep(0.07, 0.0, abs(r - 0.80));
        float glow = exp(-r * 2.2) * 0.36;
        float mask = clamp(outerRing + midRing * 0.8 + innerRing * 0.7 + star * 0.85 + ticks * 0.6 + glow, 0.0, 1.0);
        vec3 col = mix(uColor * 1.35, vec3(1.0), smoothstep(0.75, 1.0, mask) * 0.55);
        gl_FragColor = vec4(col, mask * uOpacity);
      }
    `,
  });
  return new THREE.Mesh(geo, mat);
}

/* ===== 3. LỐC XOÁY GIÓ ĐA LỚP (3 counter-rotating glowing wind ribbons — NO wireframe!) ===== */
export function makeAnemoTornado(hex = 0x54e0b8) {
  const g = new THREE.Group();
  const makeShell = (rTop, rBot, h, spd) => {
    const geo = new THREE.CylinderGeometry(rTop, rBot, h, 28, 12, true);
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      uniforms: { uColor: { value: new THREE.Color(hex) }, uTime: { value: 0 }, uSpd: { value: spd } },
      vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader: `
        uniform vec3 uColor; uniform float uTime, uSpd; varying vec2 vUv;
        ${_noiseChunk}
        void main() {
          float sw = vUv.x * 6.0 + vUv.y * 2.5 - uTime * uSpd;
          float n = vFbm(vec2(sw, vUv.y * 4.0 - uTime * 1.8));
          float band = smoothstep(0.32, 0.76, n);
          float fade = smoothstep(0.0, 0.2, vUv.y) * smoothstep(1.0, 0.72, vUv.y);
          vec3 col = mix(uColor * 1.25, vec3(0.95, 1.0, 0.98), smoothstep(0.62, 0.95, n) * 0.52);
          gl_FragColor = vec4(col * 1.15, band * fade * 0.54);
        }
      `,
    });
    const m = new THREE.Mesh(geo, mat);
    m.position.y = h / 2;
    return m;
  };
  const s1 = makeShell(3.6, 0.9, 9.2, 2.8);
  const s2 = makeShell(2.5, 0.55, 7.6, -3.5);
  const s3 = makeShell(1.4, 0.25, 6.2, 4.4);
  const sigil = makeMagicCircle(4.0, hex);
  sigil.position.y = 0.22;
  g.add(s1, s2, s3, sigil);
  g.userData = { shells: [s1, s2, s3], sigil, setColor(cHex) { [s1, s2, s3, sigil].forEach((m) => m.material.uniforms.uColor.value.setHex(cHex)); } };
  return g;
}

/* ===== 4. PHƯỢNG HOÀNG NỘ HỎA & VÒNG ĐẤT CHÁY (Molten Fire Shader!) ===== */
export function makePyroDomain(radius = 9.5) {
  const g = new THREE.Group();
  const sigil = makeMagicCircle(radius, 0xff5a22);
  sigil.position.y = 0.22;
  const wallGeo = new THREE.CylinderGeometry(radius, radius * 1.03, 3.2, 32, 1, true);
  const wallMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `
      uniform float uTime; varying vec2 vUv;
      ${_noiseChunk}
      void main() {
        float fl = vFbm(vec2(vUv.x * 14.0, vUv.y * 3.0 - uTime * 3.6));
        float h = smoothstep(1.0, 0.05, vUv.y) * smoothstep(0.28, 0.72, fl + (1.0 - vUv.y) * 0.45);
        vec3 col = mix(vec3(1.0, 0.22, 0.04), vec3(1.0, 0.88, 0.35), smoothstep(0.3, 0.9, h));
        gl_FragColor = vec4(col * 1.35, h * 0.62);
      }
    `,
  });
  const wall = new THREE.Mesh(wallGeo, wallMat);
  wall.position.y = 1.6;
  g.add(sigil, wall);
  g.userData = { sigil, wall };
  return g;
}

export function makePyroPhoenix() {
  const g = new THREE.Group();
  const fireM = new THREE.MeshBasicMaterial({ color: 0xffaa38, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false });
  const coreM = new THREE.MeshBasicMaterial({ color: 0xfff5c0, blending: THREE.AdditiveBlending });
  const body = new THREE.Mesh(new THREE.ConeGeometry(1.1, 4.2, 8), coreM); body.rotation.x = Math.PI / 2; g.add(body);
  [-1, 1].forEach((s) => {
    const ws = new THREE.Shape(); ws.moveTo(0, 0); ws.quadraticCurveTo(s * 2.5, 1.4, s * 4.8, 0.2); ws.quadraticCurveTo(s * 2.8, -1.2, 0, -1.4);
    const wing = new THREE.Mesh(new THREE.ShapeGeometry(ws), fireM); wing.rotation.x = -Math.PI / 2; g.add(wing);
  });
  return g;
}

/* ===== 5. ĐÀI SEN BĂNG VĨNH HẰNG (12 cánh pha lê xoay 2 tầng + tuyết phát sáng!) ===== */
export function makeCryoLotus() {
  const g = new THREE.Group();
  const petalM = new THREE.MeshStandardMaterial({ color: 0xa6ecff, emissive: 0x42b4f5, emissiveIntensity: 0.9, roughness: 0.08, metalness: 0.6, transparent: true, opacity: 0.85 });
  const tier1 = new THREE.Group(), tier2 = new THREE.Group();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    const p1 = new THREE.Mesh(new THREE.ConeGeometry(0.65, 2.5, 4), petalM);
    p1.position.set(Math.cos(a) * 1.4, 0.3, Math.sin(a) * 1.4);
    p1.rotation.set(Math.cos(a) * 0.65, -a, Math.sin(a) * 0.65);
    tier1.add(p1);
    const a2 = a + Math.PI / 6;
    const p2 = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.75, 4), petalM);
    p2.position.set(Math.cos(a2) * 0.85, 0.9, Math.sin(a2) * 0.85);
    p2.rotation.set(Math.cos(a2) * 0.32, -a2, Math.sin(a2) * 0.32);
    tier2.add(p2);
  }
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.7, 0), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  core.position.y = 0.85;
  const sigil = makeMagicCircle(9.5, 0x82e0ff); sigil.position.y = -3.95;
  g.add(tier1, tier2, core, sigil);
  g.userData = { tier1, tier2, sigil };
  return g;
}

/* ===== 6. TIA SÉT PHÂN NHÁNH 3D (Branching White-Core + Violet Halo!) ===== */
export function makeLightningBolt(x, y, z, height = 18, hex = 0xc48aff) {
  const g = new THREE.Group();
  const makeSeg = (pts, r, col, op) => {
    const curve = new THREE.CatmullRomCurve3(pts);
    return new THREE.Mesh(new THREE.TubeGeometry(curve, 10, r, 5, false), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false }));
  };
  const main = [];
  for (let i = 0; i <= 7; i++) {
    const t = i / 7;
    const jit = (i === 0 || i === 7) ? 0 : 1.35;
    main.push(new THREE.Vector3(x + (Math.random() - 0.5) * jit, y + t * height, z + (Math.random() - 0.5) * jit));
  }
  g.add(makeSeg(main, 0.14, 0xffffff, 1.0));
  g.add(makeSeg(main, 0.44, hex, 0.65));
  // 2 branching side arcs
  [2, 4].forEach((idx) => {
    const start = main[idx];
    const br = [start, start.clone().add(new THREE.Vector3((Math.random() - 0.5) * 4, -2.5, (Math.random() - 0.5) * 4)), start.clone().add(new THREE.Vector3((Math.random() - 0.5) * 6, -5.0, (Math.random() - 0.5) * 6))];
    g.add(makeSeg(br, 0.10, hex, 0.75));
  });
  return g;
}

/* ===== 7. THỦY KIẾM LƯỢN SÓNG (Sculpted glowing curved hydro blades!) ===== */
export function makeHydroSwordsGroup() {
  const g = new THREE.Group();
  const bladeS = new THREE.Shape();
  bladeS.moveTo(0, -1.0); bladeS.quadraticCurveTo(0.28, 0, 0.06, 1.35); bladeS.quadraticCurveTo(-0.18, 0.35, 0, -1.0);
  const bGeo = new THREE.ShapeGeometry(bladeS);
  const bMat = new THREE.MeshBasicMaterial({ color: 0x45d8ff, side: THREE.DoubleSide, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false });
  const cMat = new THREE.MeshBasicMaterial({ color: 0xe6fbff, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
  for (let i = 0; i < 4; i++) {
    const sg = new THREE.Group();
    const a = (i / 4) * TAU;
    sg.position.set(Math.cos(a) * 2.55, 1.35, Math.sin(a) * 2.55);
    sg.rotation.y = -a + Math.PI / 2;
    const outer = new THREE.Mesh(bGeo, bMat); outer.scale.set(1.3, 1.08, 1);
    const inner = new THREE.Mesh(bGeo, cMat); inner.scale.set(0.55, 0.92, 1);
    sg.add(outer, inner); g.add(sg);
  }
  return g;
}

/* ===== 8. THIÊN THẠCH HOÀNG KIM (Molten Cracked Comet + Atmospheric Fire Trail!) ===== */
export function makeGeoMeteor() {
  const g = new THREE.Group();
  const core = new THREE.Mesh(new THREE.DodecahedronGeometry(3.4, 2), new THREE.MeshStandardMaterial({ color: 0x48321c, emissive: 0xffa824, emissiveIntensity: 1.45, roughness: 0.45, metalness: 0.35 }));
  const aura = new THREE.Mesh(new THREE.ConeGeometry(4.4, 14.5, 18, 1, true), new THREE.MeshBasicMaterial({ color: 0xffb838, transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false }));
  aura.position.y = 5.8; aura.rotation.x = Math.PI;
  const ring = makeMagicCircle(5.4, 0xf5c452); ring.rotation.x = 0; ring.position.y = 0;
  g.add(core, aura, ring);
  return g;
}

/* ===== 9. THÁNH ĐƯỜNG HOA SEN THẢO NGUYÊN ===== */
export function makeDendroSanctuary(radius = 11.5) {
  const g = new THREE.Group();
  const sigil = makeMagicCircle(radius, 0x7be856); sigil.position.y = 0.22;
  const ribM = new THREE.MeshBasicMaterial({ color: 0x9eff72, transparent: true, opacity: 0.38, blending: THREE.AdditiveBlending, wireframe: false });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(radius, 20, 12, 0, TAU, 0, Math.PI * 0.48), new THREE.MeshBasicMaterial({ color: 0x7be856, transparent: true, opacity: 0.14, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
  const halo = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.12, 6, 48), ribM); halo.rotation.x = Math.PI / 2; halo.position.y = 0.35;
  g.add(sigil, dome, halo);
  g.userData = { sigil };
  return g;
}

/* ===== 10. HỐ ĐEN GIÓ (Phong Vũ Q) ===== */
export function makeWindBlackhole() {
  const g = new THREE.Group();
  const core = new THREE.Mesh(new THREE.SphereGeometry(1.15, 18, 14), new THREE.MeshBasicMaterial({ color: 0x061b1c }));
  const r1 = new THREE.Mesh(new THREE.TorusGeometry(2.3, 0.18, 8, 36), new THREE.MeshBasicMaterial({ color: 0x54e0b8, blending: THREE.AdditiveBlending }));
  const r2 = new THREE.Mesh(new THREE.TorusGeometry(3.2, 0.12, 8, 36), new THREE.MeshBasicMaterial({ color: 0xaaffec, transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending }));
  r2.rotation.x = Math.PI / 2.2;
  g.add(core, r1, r2);
  g.userData = { r1, r2 };
  return g;
}

/* ===== 11. VÒNG TÀN ẢNH DASH / GLIDE TRAIL RIBBON ===== */
export function makeDashBurst(x, y, z, yaw, hex) {
  const g = new THREE.Group();
  g.position.set(x, y + 1.0, z);
  g.rotation.y = yaw;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.08, 6, 24), new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
  g.add(ring);
  return g;
}
