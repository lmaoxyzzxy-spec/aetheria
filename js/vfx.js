'use strict';
import * as THREE from 'three';
import { TAU } from './core.js';

const _noiseChunk = `
float vHash(vec2 p){ p=fract(p*vec2(127.1,311.7)); p+=dot(p,p+34.23); return fract(p.x*p.y); }
float vNoise(vec2 p){ vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.0-2.0*f); return mix(mix(vHash(i),vHash(i+vec2(1,0)),u.x),mix(vHash(i+vec2(0,1)),vHash(i+vec2(1,1)),u.x),u.y); }
float vFbm(vec2 p){ float v=0.0, a=0.5; for(int i=0;i<3;i++){ v+=a*vNoise(p); p*=2.06; a*=0.5; } return v; }
float vRidge(vec2 p){ float v=0.0, a=0.55; for(int i=0;i<3;i++){ v+=a*(1.0-abs(vNoise(p)*2.0-1.0)); p*=2.12; a*=0.5; } return v; }
`;

/* Helper: Tạo đa giác tia sét GÓC CẠNH sắc lẹm (KHÔNG dùng CatmullRomCurve3 làm cong mềm như ống nhựa!) */
function makeAngularPolyline(pts, rStart, rEnd, colorHex, opacity = 1.0, additive = false) {
  const g = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({
    color: colorHex,
    transparent: opacity < 0.999 || additive,
    opacity,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    depthWrite: false,
  });
  const up = new THREE.Vector3(0, 1, 0);
  const dir = new THREE.Vector3();
  const mid = new THREE.Vector3();
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    dir.subVectors(b, a);
    const len = dir.length();
    if (len < 0.001) continue;
    const t0 = i / (pts.length - 1), t1 = (i + 1) / (pts.length - 1);
    const r0 = rStart + (rEnd - rStart) * t0;
    const r1 = rStart + (rEnd - rStart) * t1;
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, len * 1.04, 5, 1), mat);
    mid.addVectors(a, b).multiplyScalar(0.5);
    seg.position.copy(mid);
    seg.quaternion.setFromUnitVectors(up, dir.normalize());
    g.add(seg);
  }
  return g;
}

/* Helper: Shader tinh thể / nham thạch / lửa cel-shaded đa diện (dFdx/dFdy cạnh sắc lẹm — HẾT CẢM GIÁC NHỰA!) */
function makeFacetedSkillMat(style, hex) {
  const baseC = new THREE.Color(hex);
  const mode = style === 'geo' ? 1 : style === 'fire' ? 2 : style === 'vine' ? 3 : 0; // 0 = ice crystal
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: mode !== 2,
    side: THREE.DoubleSide,
    uniforms: {
      uCol: { value: baseC },
      uOp: { value: mode === 2 ? 0.95 : 0.96 },
      uMode: { value: mode },
      uTime: { value: 0 },
    },
    vertexShader: `
      varying vec3 vWP; varying vec3 vLP; varying vec3 vV;
      void main() {
        vLP = position;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWP = wp.xyz;
        vec4 mv = viewMatrix * wp;
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform vec3 uCol; uniform float uOp, uMode, uTime;
      varying vec3 vWP; varying vec3 vLP; varying vec3 vV;
      ${_noiseChunk}
      void main() {
        // Tính pháp tuyến mặt cắt sắc lẹm từ đạo hàm không gian -> từng cạnh tinh thể/đá sắc như dao!
        vec3 fN = normalize(cross(dFdx(vWP), dFdy(vWP)));
        vec3 V = normalize(cameraPosition - vWP);
        vec3 L = normalize(vec3(0.45, 0.78, 0.42));
        float ndl = dot(fN, L);
        float ndv = abs(dot(fN, V));
        float fres = pow(1.0 - ndv, 2.4);
        vec3 H = normalize(L + V);
        float spec = pow(max(dot(fN, H), 0.0), 36.0);
        // Đường viền tối kiểu nét mực anime ở cạnh ngoài giúp khối nổi bật sắc nét giữa ban ngày!
        float inkEdge = smoothstep(0.24, 0.08, ndv);

        if (uMode < 0.5) {
          // BĂNG PHA LÊ ĐA DIỆN (lõi lam sapphire sâu -> thân xanh băng -> đỉnh trắng chói -> viền mực lam đậm)
          float band = step(0.18, ndl) * 0.5 + step(0.58, ndl) * 0.5;
          vec3 deepIce = vec3(0.06, 0.24, 0.56);
          vec3 midIce  = mix(vec3(0.28, 0.76, 1.0), uCol, 0.55);
          vec3 litIce  = vec3(0.84, 0.97, 1.0);
          vec3 col = mix(deepIce, mix(midIce, litIce, step(0.65, band)), 0.35 + band * 0.65);
          float crack = step(0.80, vRidge(vLP.xy * 2.8 + vLP.z * 2.2));
          col += vec3(0.85, 0.98, 1.0) * (spec * 1.65 + fres * 0.75 + crack * 0.65);
          col = mix(col, vec3(0.05, 0.14, 0.34), inkEdge * 0.55);
          gl_FragColor = vec4(col, clamp((0.78 + fres * 0.22) * uOp, 0.0, 0.96));
        } else if (uMode < 1.5) {
          // ĐÁ NHAM THẠCH LÝ NGUYỆT (hắc diện thạch tối khắc mạch vàng phát sáng sắc nét!)
          float band = step(0.12, ndl) * 0.55 + step(0.55, ndl) * 0.45;
          vec3 darkRock = vec3(0.13, 0.10, 0.09);
          vec3 midRock  = vec3(0.32, 0.25, 0.18);
          vec3 col = mix(darkRock, midRock, band);
          // Mạch chữ cổ & vết nứt vàng rực rẽ nhánh sắc nét
          float vein = step(0.76, vRidge(vec2(vLP.x * 2.2 + vLP.z * 2.2, vLP.y * 1.6)));
          float ringRun = step(0.86, abs(sin(vLP.y * 5.5)));
          float goldMask = clamp(vein + ringRun * 0.65 + fres * 0.55, 0.0, 1.0);
          col = mix(col, vec3(1.0, 0.80, 0.28) * 1.45, step(0.48, goldMask));
          col += vec3(1.0, 0.95, 0.72) * spec * 0.9;
          col = mix(col, vec3(0.05, 0.03, 0.02), inkEdge * 0.65);
          gl_FragColor = vec4(col, uOp);
        } else if (uMode < 2.5) {
          // LƯỠI LỬA CEL-SHADED ANIME (3 tầng màu tách bậc sắc nét + viền đỏ thẫm — KHÔNG MỜ NHỰA!)
          float fl = vRidge(vec2(vLP.x * 2.4 + vLP.z * 2.4, vLP.y * 1.4 - uTime * 4.0));
          float hGrad = clamp(1.0 - vLP.y * 0.18, 0.0, 1.0);
          float v = fl * 0.7 + hGrad * 0.55;
          if (v < 0.34) discard;
          vec3 cDark = vec3(0.58, 0.04, 0.02);
          vec3 cRed  = vec3(0.98, 0.20, 0.03);
          vec3 cGold = vec3(1.00, 0.68, 0.12);
          vec3 cCore = vec3(1.00, 0.97, 0.78);
          vec3 col = cDark;
          col = mix(col, cRed,  step(0.42, v));
          col = mix(col, cGold, step(0.66, v));
          col = mix(col, cCore, step(0.86, v));
          col = mix(col, vec3(0.32, 0.02, 0.02), inkEdge * 0.6);
          gl_FragColor = vec4(col * 1.25, uOp);
        } else {
          // DÂY LEO THẢO NGỌC (xanh rừng thẫm + gân lá phát sáng ngọc lục bảo sắc nét)
          float band = step(0.15, ndl) * 0.6 + step(0.55, ndl) * 0.4;
          vec3 col = mix(vec3(0.06, 0.26, 0.10), vec3(0.24, 0.74, 0.22), band);
          float vein = step(0.74, vRidge(vec2(vLP.x * 3.0 + vLP.z * 3.0, vLP.y * 2.0)));
          col = mix(col, vec3(0.72, 1.0, 0.38) * 1.35, vein);
          col += vec3(0.85, 1.0, 0.6) * fres * 0.45;
          col = mix(col, vec3(0.03, 0.12, 0.04), inkEdge * 0.55);
          gl_FragColor = vec4(col, uOp);
        }
      }
    `,
  });
  mat.userData.baseOp = mode === 2 ? 0.95 : 0.96;
  return mat;
}

/* ===== 1. NHÁT CHÉM ANIME CEL-SHADED SẮC LẸM (Viền mực tối tương phản + dải màu cắt bậc + lưỡi kiếm trắng chói!) ===== */
export function makeSlashMesh(innerR, outerR, hex, tiltX = -Math.PI / 2, tiltZ = 0, arcSpan = 3.2) {
  const half = arcSpan * 0.5;
  const g = new THREE.Group();
  const baseC = new THREE.Color(hex);
  const darkC = baseC.clone().multiplyScalar(0.22);

  // Lớp nền nét mực tương phản tối (NormalBlending -> tách hẳn nhát chém khỏi cỏ nắng chói!)
  const backGeo = new THREE.RingGeometry(innerR * 0.94, outerR * 1.04, 48, 2, -half, arcSpan);
  const backMat = new THREE.MeshBasicMaterial({
    color: darkC,
    transparent: true, opacity: 0.76, side: THREE.DoubleSide, depthWrite: false,
  });
  const back = new THREE.Mesh(backGeo, backMat);

  // Lớp lưỡi chém cel-shaded phân tầng sắc nét (Demon Slayer / Genshin style!)
  const geo = new THREE.RingGeometry(innerR, outerR, 52, 3, -half, arcSpan);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: {
      uColor: { value: baseC },
      uDark: { value: darkC },
      uProg: { value: 0.0 },
    },
    vertexShader: `varying vec2 vUv; varying vec3 vP; void main(){ vUv=uv; vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `
      uniform vec3 uColor, uDark; uniform float uProg; varying vec2 vUv; varying vec3 vP;
      ${_noiseChunk}
      void main() {
        float ang = (atan(vP.y, vP.x) + ${half.toFixed(3)}) / ${arcSpan.toFixed(3)};
        float rad = clamp((length(vP.xy) - ${innerR.toFixed(2)}) / ${Math.max(0.05, outerR - innerR).toFixed(2)}, 0.0, 1.0);
        // Đầu & đuôi nhát chém vót nhọn như lưỡi liềm
        float taper = smoothstep(0.0, 0.22, ang) * smoothstep(1.0, 0.72, ang);
        float cutTrail = smoothstep(uProg * 0.85, uProg * 0.85 + 0.14, ang);
        // Vệt cắt tốc độ sắc cạnh (hard-stepped, KHÔNG mờ bệt!)
        float streak = vRidge(vec2(ang * 14.0 - uProg * 10.0, rad * 4.5));
        float shape = (rad * 0.72 + streak * 0.55) * taper * cutTrail;
        if (shape < 0.22) discard;
        // 3 tầng cel rõ ràng: viền tối -> màu nguyên tố rực -> lưỡi trắng sáng chói
        vec3 col = uDark;
        col = mix(col, uColor * 1.35, step(0.30, shape));
        col = mix(col, mix(uColor, vec3(1.0, 1.0, 0.96), 0.72) * 1.45, step(0.58, shape));
        float razor = smoothstep(0.84, 0.96, rad) * taper * cutTrail;
        col = mix(col, vec3(1.0, 1.0, 1.0) * 1.8, step(0.35, razor));
        float alpha = (1.0 - uProg * 0.82) * step(0.22, shape);
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.96));
      }
    `,
  });
  const main = new THREE.Mesh(geo, mat);

  // Sợi tia sáng sắc mảnh chạy dọc mép ngoài lưỡi kiếm
  const rimGeo = new THREE.RingGeometry(outerR * 0.965, outerR * 1.04, 48, 1, -half * 0.92, arcSpan * 0.92);
  const rimMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.96, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
  const rim = new THREE.Mesh(rimGeo, rimMat);

  g.add(back, main, rim);
  g.rotation.x = tiltX;
  g.rotation.z = tiltZ;
  g.userData = { back, main, rim };
  return g;
}

/* ===== 2. VÒNG MA PHÁP NGUYÊN TỐ SẮC LẸM (Nền mực tương phản + Hoa văn hình học Genshin nét 1px!) ===== */
export function makeMagicCircle(radius, hex) {
  const geo = new THREE.PlaneGeometry(radius * 2, radius * 2, 1, 1);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uColor: { value: new THREE.Color(hex) }, uTime: { value: 0 }, uOpacity: { value: 0.96 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv*2.0-1.0; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `
      uniform vec3 uColor; uniform float uTime, uOpacity; varying vec2 vUv;
      float sdHexStar(vec2 p, float r) {
        float a = atan(p.y, p.x);
        float d1 = abs(length(p) * cos(mod(a + 0.5236, 1.0472) - 0.5236) - r);
        float d2 = abs(length(p) * cos(mod(a + 1.0472, 1.0472) - 0.5236) - r);
        return min(d1, d2);
      }
      void main() {
        float r = length(vUv);
        if (r > 1.01) discard;
        float ang = atan(vUv.y, vUv.x);
        float a1 = ang + uTime * 0.65;
        float a2 = ang - uTime * 0.95;
        vec2 p1 = vec2(cos(a1), sin(a1)) * r;
        vec2 p2 = vec2(cos(a2), sin(a2)) * r;
        // Nét đường viền sắc lẹm (0.014 thay vì 0.048 bị nhòe!)
        float rOut = smoothstep(0.016, 0.004, abs(r - 0.96)) + smoothstep(0.012, 0.003, abs(r - 0.89));
        float rMid = smoothstep(0.014, 0.003, abs(r - 0.68)) + smoothstep(0.010, 0.003, abs(r - 0.36));
        // 2 ngôi sao 6 cánh hình học chuẩn xác (không dùng sóng sin uốn nhão!)
        float star1 = smoothstep(0.018, 0.005, sdHexStar(p1, 0.64));
        float star2 = smoothstep(0.014, 0.004, sdHexStar(p2, 0.44));
        // Vạch khắc ký tự cổ sắc cạnh
        float runes = step(0.45, sin(a2 * 24.0)) * smoothstep(0.045, 0.025, abs(r - 0.785));
        float spokes = smoothstep(0.012, 0.004, abs(sin(a1 * 4.0)) * r) * step(0.36, r) * step(r, 0.89);
        float line = clamp(rOut + rMid * 0.9 + star1 + star2 * 0.85 + runes * 0.8 + spokes * 0.55, 0.0, 1.0);
        // Viền bóng tối mảnh bao quanh nét sáng -> cực kỳ sắc nét trên bãi cỏ nắng!
        float shadowRing = smoothstep(0.05, 0.01, abs(r - 0.92)) * 0.32 + smoothstep(0.045, 0.01, sdHexStar(p1, 0.64)) * 0.35;
        float alpha = clamp(line + shadowRing, 0.0, 1.0) * uOpacity;
        if (alpha < 0.03) discard;
        vec3 darkInk = uColor * 0.16;
        vec3 bright = mix(uColor * 1.45, vec3(1.0, 1.0, 0.98), smoothstep(0.55, 0.95, line) * 0.78);
        vec3 col = mix(darkInk, bright, smoothstep(0.15, 0.55, line));
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  return new THREE.Mesh(geo, mat);
}

/* ===== 3. ĐẠN MŨI TÊN PHA LÊ & TINH CẦU PHÁP SƯ SẮC NÉT ===== */
export function makeElementalProjectile(elHex, isBow, isCharged = false) {
  const g = new THREE.Group();
  const sc = isCharged ? 1.5 : 1.0;
  if (isBow) {
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.024 * sc, 0.038 * sc, 1.75 * sc, 5), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    shaft.rotation.x = Math.PI / 2;
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.13 * sc, 0.62 * sc, 4), makeFacetedSkillMat('ice', elHex));
    head.rotation.x = Math.PI / 2; head.position.z = 0.92 * sc;
    const trail = new THREE.Mesh(new THREE.ConeGeometry(0.15 * sc, 2.2 * sc, 5, 1, true), new THREE.MeshBasicMaterial({ color: elHex, transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false }));
    trail.rotation.x = -Math.PI / 2; trail.position.z = -0.82 * sc;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.22 * sc, 0.022 * sc, 5, 16), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    g.add(shaft, head, trail, ring);
    if (isCharged) {
      const r2 = new THREE.Mesh(new THREE.TorusGeometry(0.40 * sc, 0.024 * sc, 5, 16), new THREE.MeshBasicMaterial({ color: elHex }));
      r2.position.z = -0.35; g.add(r2);
    }
  } else {
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.22 * sc, 0), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    const shell = new THREE.Mesh(new THREE.OctahedronGeometry(0.38 * sc, 0), makeFacetedSkillMat('ice', elHex));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.48 * sc, 0.026 * sc, 5, 16), new THREE.MeshBasicMaterial({ color: elHex }));
    ring.rotation.x = Math.PI / 2;
    g.add(core, shell, ring);
  }
  return g;
}

/* ===== 4. VỤ NỔ ĐÁP ĐẤT TINH THỂ ĐA DIỆN SẮC NÉT ===== */
export function makeImpactSpikes(x, y, z, radius, hex, count = 10) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const shardM = makeFacetedSkillMat('ice', hex);
  const coreM = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false });
  for (let i = 0; i < count; i++) {
    const a = (i / count) * TAU + (i % 2) * 0.14;
    const h = 3.2 + (i % 3) * 1.3;
    const geo = new THREE.ConeGeometry(0.32 + (i % 2) * 0.14, h, 4);
    geo.translate(0, h / 2, 0);
    const sp = new THREE.Mesh(geo, i % 3 === 0 ? coreM : shardM);
    sp.position.set(Math.cos(a) * radius * 0.42, 0, Math.sin(a) * radius * 0.42);
    sp.rotation.set(Math.sin(a) * 0.58, -a, -Math.cos(a) * 0.58);
    g.add(sp);
  }
  return g;
}

/* ===== 5. LỐC XOÁY GIÓ DẢI KIẾM SẮC CẠNH (Bỏ khối trụ nhựa mờ — thay bằng dải gió cel-shaded sắc như dao!) ===== */
export function makeAnemoTornado(hex = 0x54e0b8) {
  const g = new THREE.Group();
  const makeShell = (rTop, rBot, h, spd, op) => {
    const geo = new THREE.CylinderGeometry(rTop, rBot, h, 36, 12, true);
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uColor: { value: new THREE.Color(hex) }, uTime: { value: 0 }, uSpd: { value: spd }, uOp: { value: op } },
      vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader: `
        uniform vec3 uColor; uniform float uTime, uSpd, uOp; varying vec2 vUv;
        ${_noiseChunk}
        void main() {
          float sw = vUv.x * 5.0 + vUv.y * 3.4 - uTime * uSpd;
          // Dải gió xoắn ốc cắt sắc nét kiểu anime (hard-stepped ribbons, KHÔNG mờ bông gòn!)
          float rib = abs(sin(sw * 3.14159));
          float n = vRidge(vec2(sw * 1.4, vUv.y * 4.0 - uTime * 2.4));
          float cut = rib * 0.62 + n * 0.55;
          float fade = smoothstep(0.0, 0.14, vUv.y) * smoothstep(1.0, 0.72, vUv.y);
          float mask = step(0.56, cut) * fade;
          if (mask < 0.05) discard;
          vec3 darkC = uColor * 0.24;
          vec3 midC  = uColor * 1.35;
          vec3 hotC  = vec3(0.96, 1.0, 0.98) * 1.45;
          vec3 col = mix(darkC, midC, step(0.64, cut));
          col = mix(col, hotC, step(0.84, cut));
          gl_FragColor = vec4(col, mask * uOp);
        }
      `,
    });
    const m = new THREE.Mesh(geo, mat);
    m.position.y = h / 2;
    return m;
  };
  const s1 = makeShell(4.0, 0.95, 10.8, 3.0, 0.92);
  const s2 = makeShell(2.7, 0.58, 9.0, -3.8, 0.88);
  const s3 = makeShell(1.65, 0.28, 7.6, 4.8, 0.85);
  const s4 = makeShell(4.8, 1.5, 4.2, -2.2, 0.72);
  // Lõi xoáy mảnh sắc nét thay cho hình trụ đặc mờ
  const darkCoreMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(0.35), transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false, wireframe: true });
  const darkCore = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 0.25, 8.6, 10, 4, true), darkCoreMat);
  darkCore.position.y = 4.3;
  const sigil = makeMagicCircle(5.0, hex); sigil.position.y = 0.22;
  const blades = new THREE.Group();
  const blMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false });
  const blDark = new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(0.3), transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    const rad = 1.65 + (i % 3) * 0.82;
    const b = new THREE.Mesh(new THREE.RingGeometry(rad, rad + 0.26, 20, 1, 0, 1.75), i % 2 === 0 ? blMat : blDark);
    b.position.y = 1.2 + i * 1.1; b.rotation.x = Math.PI / 2 + (i % 2 ? 0.32 : -0.32); b.rotation.z = a;
    blades.add(b);
  }
  g.add(darkCore, s1, s2, s3, s4, blades, sigil);
  g.userData = {
    shells: [s1, s2, s3, s4], blades, sigil, darkCore,
    setColor(cHex) {
      [s1, s2, s3, s4, sigil].forEach((m) => m.material.uniforms.uColor.value.setHex(cHex));
      darkCore.material.color.setHex(cHex).multiplyScalar(0.35);
      blDark.color.setHex(cHex).multiplyScalar(0.3);
    },
  };
  return g;
}

/* ===== 6. PHƯỢNG HOÀNG NỘ HỎA & VÒNG ĐẤT CHÁY CEL-SHADED ===== */
export function makePyroDomain(radius = 9.8) {
  const g = new THREE.Group();
  const sigil = makeMagicCircle(radius, 0xff5a18); sigil.position.y = 0.22;
  const wallGeo = new THREE.CylinderGeometry(radius, radius * 1.02, 3.6, 40, 1, true);
  const wallMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uTime: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `
      uniform float uTime; varying vec2 vUv;
      ${_noiseChunk}
      void main() {
        float fl = vRidge(vec2(vUv.x * 16.0, vUv.y * 3.0 - uTime * 4.4));
        float h = (1.0 - vUv.y) * 0.62 + fl * 0.68;
        if (h < 0.56) discard;
        vec3 col = mix(vec3(0.55, 0.04, 0.02), vec3(1.0, 0.26, 0.04), step(0.64, h));
        col = mix(col, vec3(1.0, 0.86, 0.34), step(0.84, h));
        gl_FragColor = vec4(col * 1.3, 0.86 * smoothstep(1.0, 0.15, vUv.y));
      }
    `,
  });
  const wall = new THREE.Mesh(wallGeo, wallMat); wall.position.y = 1.8;
  const innerWall = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.56, radius * 0.6, 1.8, 28, 1, true), wallMat); innerWall.position.y = 0.9;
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
        float fl = vRidge(vec2(vUv.x * 5.5 - uTime * 4.2, vUv.y * 4.5 + uTime * 2.5));
        float c = clamp(fl * 0.82 + (1.0 - vUv.x) * 0.38, 0.0, 1.0);
        if (c < 0.24) discard;
        vec3 col = vec3(0.58, 0.04, 0.02);
        col = mix(col, vec3(1.0, 0.28, 0.04), step(0.36, c));
        col = mix(col, vec3(1.0, 0.72, 0.14), step(0.62, c));
        col = mix(col, vec3(1.0, 0.98, 0.76), step(0.84, c));
        gl_FragColor = vec4(col * 1.3, 0.96);
      }
    `,
  });
  const glowM = new THREE.MeshBasicMaterial({ color: 0xffd24a, transparent: true, opacity: 0.82, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false });
  const crestM = new THREE.MeshBasicMaterial({ color: 0xfff8d0 });
  const torso = new THREE.Mesh(new THREE.ConeGeometry(0.68, 4.6, 8), flameMat); torso.rotation.x = Math.PI / 2; g.add(torso);
  const core = new THREE.Mesh(new THREE.ConeGeometry(0.34, 4.0, 6), crestM); core.rotation.x = Math.PI / 2; core.position.z = 0.28; g.add(core);
  const crest = new THREE.Mesh(new THREE.ConeGeometry(0.22, 1.8, 4), glowM); crest.position.set(0, 0.65, 1.65); crest.rotation.x = -0.65; g.add(crest);
  const wL = new THREE.Group(), wR = new THREE.Group();
  [-1, 1].forEach((s) => {
    const wg = s < 0 ? wL : wR;
    for (let f = 0; f < 5; f++) {
      const len = 6.4 - f * 0.72, wid = 0.88 - f * 0.09;
      const sh = new THREE.Shape();
      sh.moveTo(0, 0); sh.quadraticCurveTo(s * len * 0.55, wid * 0.75, s * len, -f * 0.24);
      sh.quadraticCurveTo(s * len * 0.48, -wid * 0.4, 0, -wid * 0.45);
      const plume = new THREE.Mesh(new THREE.ShapeGeometry(sh), f % 2 === 0 ? flameMat : glowM);
      plume.rotation.x = -Math.PI / 2 + 0.14;
      plume.rotation.z = s * (-0.08 - f * 0.16);
      plume.position.set(0, 0.15 - f * 0.04, 0.8 - f * 0.42);
      wg.add(plume);
    }
  });
  for (let i = -1; i <= 1; i++) {
    const ts = new THREE.Shape();
    ts.moveTo(-0.30, 0); ts.quadraticCurveTo(i * 0.6, -2.8, i * 1.15, -6.6); ts.quadraticCurveTo(i * 0.2, -3.2, 0.30, 0);
    const tail = new THREE.Mesh(new THREE.ShapeGeometry(ts), i === 0 ? flameMat : glowM);
    tail.rotation.x = -Math.PI / 2; tail.position.set(i * 0.3, 0.1, -1.6);
    g.add(tail);
  }
  g.add(wL, wR);
  g.userData = { wL, wR, flameMat };
  return g;
}

/* ===== 7. ĐÀI SEN BĂNG PHA LÊ ĐA DIỆN 3 TẦNG (Cánh sen điêu khắc Extrude + Shader khúc xạ pha lê — HẾT NHỰA!) ===== */
export function makeCryoLotus() {
  const g = new THREE.Group();
  const petalMat = makeFacetedSkillMat('ice', 0x6cd8ff);
  const rimMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false });
  // Điêu khắc cánh sen pha lê nhọn 2 tầng vát góc kim cương
  const pSh = new THREE.Shape();
  pSh.moveTo(0, 0); pSh.lineTo(-0.56, 0.85); pSh.lineTo(-0.38, 2.0); pSh.lineTo(0, 3.15);
  pSh.lineTo(0.38, 2.0); pSh.lineTo(0.56, 0.85); pSh.closePath();
  const pGeo1 = new THREE.ExtrudeGeometry(pSh, { depth: 0.12, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.06, bevelSegments: 1 });
  pGeo1.translate(0, 0, -0.06);
  const pGeo2 = pGeo1.clone(); pGeo2.scale(0.68, 0.68, 0.85);

  const tier1 = new THREE.Group(), tier2 = new THREE.Group(), shards = new THREE.Group();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    const h1 = new THREE.Group(); h1.rotation.y = -a;
    const p1 = new THREE.Mesh(pGeo1, petalMat);
    p1.position.set(0, 0.1, 0.65); p1.rotation.x = 0.72;
    h1.add(p1); tier1.add(h1);

    const a2 = a + Math.PI / 6;
    const h2 = new THREE.Group(); h2.rotation.y = -a2;
    const p2 = new THREE.Mesh(pGeo2, petalMat);
    p2.position.set(0, 0.5, 0.35); p2.rotation.x = 0.36;
    h2.add(p2); tier2.add(h2);

    // Mảnh pha lê lục giác vót nhọn xoay quanh Đài Sen
    const s = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), petalMat);
    s.scale.set(0.55, 1.9, 0.55);
    s.position.set(Math.cos(a) * 4.4, 0.2 + (i % 3) * 1.1, Math.sin(a) * 4.4);
    shards.add(s);
  }
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.72, 0), rimMat);
  core.scale.set(0.75, 1.65, 0.75); core.position.y = 1.25;
  const halo = new THREE.Mesh(new THREE.TorusGeometry(2.4, 0.045, 5, 36), rimMat);
  halo.rotation.x = Math.PI / 2; halo.position.y = 1.1;
  const sigil = makeMagicCircle(10.0, 0x7ce2ff); sigil.position.y = -3.95;
  g.add(tier1, tier2, shards, core, halo, sigil);
  g.userData = { tier1, tier2, shards, sigil };
  return g;
}

/* ===== 8. TIA SÉT GÓC CẠNH SẮC LẸM KIỂU RAIDEN (Góc gãy thẳng sắc cạnh + lõi trắng chói + viền tím đậm — BỎ ỐNG CONG!) ===== */
export function makeLightningBolt(x, y, z, height = 18, hex = 0x9c4aff) {
  const g = new THREE.Group();
  const main = [];
  const segs = 11;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const jit = (i === 0 || i === segs) ? 0 : (1.2 + Math.sin(t * Math.PI) * 1.8);
    main.push(new THREE.Vector3(
      x + (Math.random() - 0.5) * jit * 2.0,
      y + t * height,
      z + (Math.random() - 0.5) * jit * 2.0
    ));
  }
  const deepViolet = new THREE.Color(hex).multiplyScalar(0.35).getHex();
  // Lõi trắng sắc như kim + viền tím điện + hào quang tím đen tương phản ban ngày!
  g.add(
    makeAngularPolyline(main, 0.065, 0.095, 0xffffff, 1.0, false),
    makeAngularPolyline(main, 0.14, 0.20, hex, 0.92, false),
    makeAngularPolyline(main, 0.26, 0.34, deepViolet, 0.52, false),
  );
  // 7 nhánh sét gãy góc vót nhọn xé ngang không trung!
  [2, 3, 4, 5, 6, 8, 9].forEach((idx) => {
    const start = main[idx];
    const ang = Math.random() * TAU;
    const reach = 2.6 + Math.random() * 3.8;
    const p1 = start.clone().add(new THREE.Vector3(Math.cos(ang) * reach * 0.48, -1.4 - Math.random() * 1.2, Math.sin(ang) * reach * 0.48));
    const p2 = p1.clone().add(new THREE.Vector3(Math.cos(ang + (Math.random() - 0.5) * 0.9) * reach * 0.55, -1.8 - Math.random() * 1.5, Math.sin(ang + (Math.random() - 0.5) * 0.9) * reach * 0.55));
    g.add(makeAngularPolyline([start, p1, p2], 0.045, 0.008, 0xffffff, 0.98, false));
    g.add(makeAngularPolyline([start, p1, p2], 0.10, 0.02, hex, 0.85, false));
  });
  // Điểm chớp điện hình chữ thập ngay nơi sét chạm đất
  const impactStar = makeHitSpark(hex, true);
  impactStar.position.set(x, y + 0.65, z);
  g.add(impactStar);
  return g;
}

export function makeLightningArc(x1, y1, z1, x2, y2, z2, hex = 0xc48aff) {
  const g = new THREE.Group();
  const pts = [];
  for (let i = 0; i <= 7; i++) {
    const t = i / 7, jit = (i === 0 || i === 7) ? 0 : 0.95;
    pts.push(new THREE.Vector3(
      x1 + (x2 - x1) * t + (Math.random() - 0.5) * jit,
      y1 + (y2 - y1) * t + (Math.random() - 0.5) * jit,
      z1 + (z2 - z1) * t + (Math.random() - 0.5) * jit
    ));
  }
  g.add(
    makeAngularPolyline(pts, 0.045, 0.045, 0xffffff, 1.0, false),
    makeAngularPolyline(pts, 0.11, 0.11, hex, 0.82, false),
  );
  return g;
}

/* ===== 9. THỦY KIẾM PHA LÊ, THIÊN THẠCH NHAM MẠCH VÀNG, TRỤ ĐÁ LÝ NGUYỆT & HỐ ĐEN GIÓ ===== */
export function makeHydroSwordsGroup() {
  const g = new THREE.Group();
  const bladeS = new THREE.Shape();
  bladeS.moveTo(0, -0.95); bladeS.lineTo(0.24, -0.1); bladeS.lineTo(0.14, 0.95); bladeS.lineTo(0, 1.65);
  bladeS.lineTo(-0.14, 0.95); bladeS.lineTo(-0.24, -0.1); bladeS.closePath();
  const bGeo = new THREE.ExtrudeGeometry(bladeS, { depth: 0.04, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.025, bevelSegments: 1 });
  bGeo.translate(0, 0, -0.02);
  const bMat = makeFacetedSkillMat('ice', 0x26b4ff);
  const cMat = new THREE.MeshBasicMaterial({ color: 0xe8fdff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
  for (let i = 0; i < 4; i++) {
    const sg = new THREE.Group(); const a = (i / 4) * TAU;
    sg.position.set(Math.cos(a) * 2.55, 1.35, Math.sin(a) * 2.55); sg.rotation.y = -a + Math.PI / 2;
    const outer = new THREE.Mesh(bGeo, bMat);
    const inner = new THREE.Mesh(bGeo, cMat); inner.scale.set(0.45, 0.92, 1.4);
    sg.add(outer, inner); g.add(sg);
  }
  const ring = new THREE.Mesh(new THREE.TorusGeometry(2.55, 0.035, 5, 36), new THREE.MeshBasicMaterial({ color: 0x7be6ff, transparent: true, opacity: 0.78 }));
  ring.rotation.x = Math.PI / 2; ring.position.y = 1.35; g.add(ring);
  return g;
}

export function makeGeoMeteor() {
  const g = new THREE.Group();
  const core = new THREE.Mesh(new THREE.DodecahedronGeometry(3.6, 1), makeFacetedSkillMat('geo', 0xf5c452));
  const aura = new THREE.Mesh(new THREE.ConeGeometry(4.6, 15.0, 12, 1, true), new THREE.MeshBasicMaterial({ color: 0xffa828, transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false }));
  aura.position.y = 6.2; aura.rotation.x = Math.PI;
  const r1 = new THREE.Mesh(new THREE.TorusGeometry(4.6, 0.11, 6, 36), new THREE.MeshBasicMaterial({ color: 0xffe49c }));
  r1.rotation.x = Math.PI / 2;
  g.add(core, aura, r1);
  return g;
}

export function makeGeoStele() {
  const g = new THREE.Group();
  const rockM = makeFacetedSkillMat('geo', 0xf5c452);
  // Trụ đá Lý Nguyệt vát 8 cạnh có chân đế & đỉnh kim tự tháp khắc mạch vàng!
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.92, 4.8, 4), rockM);
  body.position.y = 2.4; body.rotation.y = Math.PI / 4; g.add(body);
  const cap = new THREE.Mesh(new THREE.OctahedronGeometry(0.78, 0), new THREE.MeshBasicMaterial({ color: 0xffe88c }));
  cap.scale.set(0.85, 1.4, 0.85); cap.position.y = 5.45; g.add(cap);
  [1.3, 3.1, 4.5].forEach((y, idx) => {
    const r = new THREE.Mesh(new THREE.TorusGeometry(1.05 - idx * 0.1, 0.055, 4, 4), new THREE.MeshBasicMaterial({ color: 0xffdf7a }));
    r.rotation.x = Math.PI / 2; r.rotation.z = Math.PI / 4; r.position.y = y; g.add(r);
  });
  return g;
}

export function makeDendroSanctuary(radius = 11.5) {
  const g = new THREE.Group();
  const sigil = makeMagicCircle(radius, 0x62e848); sigil.position.y = 0.22;
  const ribM = new THREE.MeshBasicMaterial({ color: 0xaaff78, transparent: true, opacity: 0.72 });
  const dome = makeShockDome(radius, 0x62e848);
  dome.material.uniforms.uProg.value = 0.32;
  const halo = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.09, 5, 48), ribM); halo.rotation.x = Math.PI / 2; halo.position.y = 0.35;
  const innerDome = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.55, 0.06, 5, 36), ribM); innerDome.rotation.x = Math.PI / 2; innerDome.position.y = 4.2;
  g.add(sigil, dome, halo, innerDome);
  g.userData = { sigil };
  return g;
}

export function makeWindBlackhole() {
  const g = new THREE.Group();
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(1.15, 1), new THREE.MeshBasicMaterial({ color: 0x04161a }));
  const r1 = new THREE.Mesh(new THREE.TorusGeometry(2.4, 0.12, 6, 36), new THREE.MeshBasicMaterial({ color: 0x54e0b8 }));
  const r2 = new THREE.Mesh(new THREE.TorusGeometry(3.5, 0.08, 6, 36), new THREE.MeshBasicMaterial({ color: 0xaaffec, transparent: true, opacity: 0.85 }));
  const r3 = new THREE.Mesh(new THREE.TorusGeometry(4.5, 0.05, 5, 36), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7 }));
  r2.rotation.x = Math.PI / 2.2; r3.rotation.y = Math.PI / 3;
  g.add(core, r1, r2, r3);
  g.userData = { r1, r2, r3 };
  return g;
}

export function makeDashBurst(x, y, z, yaw, hex) {
  const g = new THREE.Group();
  g.position.set(x, y + 1.0, z); g.rotation.y = yaw;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.045, 5, 28), new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: 0.92, depthWrite: false }));
  const r2 = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.028, 5, 24), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }));
  r2.position.z = -0.35;
  g.add(ring, r2);
  return g;
}

/* ================================================================
   VFX SKILL SẮC NÉT: vòm xung kích lưới tinh thể, cụm tinh thể/đá/lửa đa mảnh,
   cột nguyên tố cel-shaded, sóng quét sắc cạnh & vòm mây bão sét!
   ================================================================ */

/* Vòm xung kích Fresnel sắc nét (lưới lục giác tinh thể + mép sáng trắng mảnh — KHÔNG mờ nhựa!) */
export function makeShockDome(radius, hex) {
  const geo = new THREE.SphereGeometry(radius, 36, 20, 0, TAU, 0, Math.PI * 0.5);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uColor: { value: new THREE.Color(hex) }, uProg: { value: 0 }, uTime: { value: 0 } },
    vertexShader: `varying vec3 vN; varying vec3 vV; varying vec3 vP;
      void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); vP = position; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `
      uniform vec3 uColor; uniform float uProg, uTime; varying vec3 vN; varying vec3 vV; varying vec3 vP;
      ${_noiseChunk}
      void main() {
        float ndv = abs(dot(normalize(vN), normalize(vV)));
        float fres = pow(1.0 - ndv, 3.0);
        // Đường lưới năng lượng & vệt nứt sắc lẹm chạy dọc vòm xung kích!
        float rimBand = smoothstep(0.45, 0.88, fres);
        float ridge = step(0.76, vRidge(vP.xz * 0.55 + vP.y * 0.7 - uTime * 2.2));
        float rings = smoothstep(0.08, 0.01, abs(fract(vP.y * 0.35 - uTime * 1.4) - 0.5));
        float mask = clamp(rimBand * 1.15 + ridge * 0.55 + rings * 0.35, 0.0, 1.0) * (1.0 - uProg);
        if (mask < 0.04) discard;
        vec3 col = mix(uColor * 0.25, uColor * 1.45, smoothstep(0.15, 0.65, mask));
        col = mix(col, vec3(1.0, 1.0, 0.98) * 1.5, smoothstep(0.68, 0.95, fres + ridge * 0.4));
        gl_FragColor = vec4(col, clamp(mask * 0.88, 0.0, 0.92));
      }
    `,
  });
  return new THREE.Mesh(geo, mat);
}

/* Cụm tinh thể băng / trụ đá mạch vàng / dây leo / lưỡi lửa đa mảnh mọc vọt (HẾT HÌNH NÓN NHỰA!) */
export function makeSpikeField(x, y, z, yaw, hex, opts = {}) {
  const { style = 'ice', layout = 'line', len = 8, radius = 4, count = 6 } = opts;
  const cfg = {
    ice:  { h: [3.2, 5.8], r: [0.42, 0.78], sides: 6 },
    geo:  { h: [2.8, 5.2], r: [0.58, 0.94], sides: 4 },
    vine: { h: [2.6, 4.8], r: [0.24, 0.46], sides: 5 },
    fire: { h: [3.0, 5.6], r: [0.52, 0.92], sides: 5 },
  }[style] || { h: [3, 5], r: [0.45, 0.8], sides: 5 };

  const g = new THREE.Group();
  g.position.set(x, y, z); g.rotation.y = yaw;
  const mainMat = makeFacetedSkillMat(style, hex);
  const edgeMat = new THREE.MeshBasicMaterial({
    color: style === 'geo' ? 0xffe47a : style === 'fire' ? 0xfff2a0 : style === 'vine' ? 0xd2ff80 : 0xffffff,
    transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false,
  });
  edgeMat.userData.baseOp = 0.9;

  // Tạo 1 mũi tinh thể vát khối 2 đoạn sắc nét (thân lăng trụ góc cạnh + đỉnh vót nhọn lệch tâm!)
  const makeShardGeo = (rad, ht, sides) => {
    const geo = new THREE.CylinderGeometry(rad * 0.04, rad, ht, sides, 2);
    geo.translate(0, ht / 2, 0);
    const pos = geo.attributes.position;
    for (let k = 0; k < pos.count; k++) {
      const py = pos.getY(k);
      const frac = py / ht;
      // Nở nhẹ ở 1/3 thân rồi vót cực nhọn lên đỉnh như pha lê thật (không phải hình nón thẳng đều!)
      const bulge = frac < 0.35 ? (1.0 + frac * 0.45) : (1.16 * (1.0 - (frac - 0.35) / 0.65));
      pos.setX(k, pos.getX(k) * Math.max(0.02, bulge));
      pos.setZ(k, pos.getZ(k) * Math.max(0.02, bulge));
    }
    geo.computeVertexNormals();
    return geo;
  };

  for (let i = 0; i < count; i++) {
    const t = count > 1 ? i / (count - 1) : 0;
    let px, pz, delay;
    if (layout === 'ring') {
      const a = (i / count) * TAU + (Math.random() - 0.5) * 0.18;
      px = Math.cos(a) * radius; pz = Math.sin(a) * radius; delay = (i / count) * 0.18;
    } else {
      px = (Math.random() - 0.5) * 2.2; pz = 1.4 + t * len; delay = t * 0.24;
    }
    const h = cfg.h[0] + Math.random() * (cfg.h[1] - cfg.h[0]);
    const r = cfg.r[0] + Math.random() * (cfg.r[1] - cfg.r[0]);

    // Mỗi điểm mọc là 1 CỤM 3 mảnh tinh thể lệch góc (1 trụ chính + 2 mảnh nhọn chĩa hai bên!)
    const cluster = new THREE.Group();
    cluster.position.set(px, 0, pz);
    cluster.userData.delay = delay;

    const mainShard = new THREE.Mesh(makeShardGeo(r, h, cfg.sides), mainMat);
    mainShard.rotation.set((Math.random() - 0.5) * 0.34, Math.random() * TAU, (Math.random() - 0.5) * 0.34);
    cluster.add(mainShard);

    // 2 mảnh phụ nhỏ sắc bén chĩa lệch góc tạo cụm pha lê/đá tự nhiên
    for (let s = 0; s < 2; s++) {
      const sa = Math.random() * TAU;
      const sh = h * (0.42 + Math.random() * 0.24);
      const sr = r * 0.58;
      const sub = new THREE.Mesh(makeShardGeo(sr, sh, cfg.sides), mainMat);
      sub.position.set(Math.cos(sa) * r * 0.55, 0, Math.sin(sa) * r * 0.55);
      sub.rotation.set(Math.sin(sa) * 0.52, sa, -Math.cos(sa) * 0.52);
      cluster.add(sub);
    }

    // Sợi gân sáng mảnh chọc lên theo trục chính
    const glGeo = new THREE.ConeGeometry(r * 0.18, h * 0.96, 4); glGeo.translate(0, h * 0.48, 0);
    const gleam = new THREE.Mesh(glGeo, edgeMat);
    gleam.rotation.copy(mainShard.rotation);
    cluster.add(gleam);

    g.add(cluster);
  }
  return g;
}

/* Cột nguyên tố bốc cao CEL-SHADED SẮC LẸM (tách tầng màu anime + viền tương phản tối — KHÔNG mờ nhòa!) */
export function makeElementColumn(r, h, colA, colB) {
  const geo = new THREE.CylinderGeometry(r * 0.34, r * 0.96, h, 30, 14, true); geo.translate(0, h / 2, 0);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uA: { value: new THREE.Color(colA) }, uB: { value: new THREE.Color(colB) }, uTime: { value: 0 }, uProg: { value: 0 } },
    vertexShader: `
      uniform float uTime;
      varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      void main(){
        vUv = uv;
        vec3 p = position;
        float sway = sin(uv.y * 5.6 - uTime * 8.2) * 0.22 * uv.y;
        p.x += sway; p.z += cos(uv.y * 4.8 - uTime * 7.2) * 0.22 * uv.y;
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
        float twist = vUv.x * 7.5 + vUv.y * 2.8;
        float fl1 = vRidge(vec2(twist + uTime * 1.6, vUv.y * 3.6 - uTime * 5.8));
        float fl2 = vRidge(vec2(twist * 1.9 - uTime * 1.2, vUv.y * 6.4 - uTime * 7.4));
        float flame = fl1 * 0.62 + fl2 * 0.48;
        float edge = pow(abs(dot(normalize(vN), normalize(vV))), 0.65);
        float v = (flame + (1.0 - vUv.y) * 0.34) * smoothstep(1.0, 0.06, vUv.y) * smoothstep(0.0, 0.10, vUv.y) * edge;
        float fadeT = 1.0 - smoothstep(0.58, 1.0, uProg);
        float cut = v * fadeT;
        if (cut < 0.24) discard;
        // 3 tầng cel anime tách biệt sắc nét: viền tối -> màu nguyên tố đậm -> lõi rực chói!
        vec3 darkC = uA * 0.32;
        vec3 midC  = uA * 1.38;
        vec3 hotC  = mix(uB * 1.35, vec3(1.0, 1.0, 0.96), 0.48);
        vec3 col = mix(darkC, midC, step(0.32, cut));
        col = mix(col, hotC, step(0.60, cut));
        gl_FragColor = vec4(col, clamp(0.92 * fadeT, 0.0, 0.95));
      }
    `,
  });
  return new THREE.Mesh(geo, mat);
}

/* Sóng quét mặt đất SẮC LẸM (mép sóng trắng mỏng cắt nét + đuôi khía răng cưa cel + viền mực tương phản!) */
export function makeGroundWave(range, hex, span = TAU, yaw = 0) {
  const inner = 0.4;
  const geo = new THREE.RingGeometry(inner, range, 60, 1, -span / 2, span);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uColor: { value: new THREE.Color(hex) }, uProg: { value: 0 }, uTime: { value: 0 } },
    vertexShader: `varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform vec3 uColor; uniform float uProg, uTime; varying vec3 vP;
      ${_noiseChunk}
      void main() {
        float rad = clamp((length(vP.xy) - ${inner.toFixed(2)}) / ${(range - inner).toFixed(2)}, 0.0, 1.0);
        float ang = atan(vP.y, vP.x);
        float jagged = (vNoise(vec2(ang * 14.0, uProg * 6.0)) - 0.5) * 0.06;
        float rJ = rad + jagged;
        // Mép xung kích cực sắc (mỏng 0.032 thay vì nhòe 0.10!)
        float front = smoothstep(0.032, 0.006, abs(rJ - uProg));
        float secRing = smoothstep(0.020, 0.005, abs(rJ - (uProg - 0.09))) * step(0.09, uProg);
        float trail = smoothstep(uProg, uProg - 0.24, rJ) * step(rJ, uProg) * step(0.45, vRidge(vec2(ang * 10.0, (rJ - uProg) * 14.0)));
        float mask = clamp(front * 1.2 + secRing * 0.85 + trail * 0.65, 0.0, 1.0) * (1.0 - uProg * 0.55);
        if (mask < 0.06) discard;
        vec3 darkC = uColor * 0.22;
        vec3 col = mix(darkC, uColor * 1.45, smoothstep(0.18, 0.55, mask));
        col = mix(col, vec3(1.0, 1.0, 0.98) * 1.6, smoothstep(0.55, 0.95, front));
        gl_FragColor = vec4(col, clamp(mask * 0.94, 0.0, 0.96));
      }
    `,
  });
  const m = new THREE.Mesh(geo, mat);
  m.rotation.x = -Math.PI / 2; m.rotation.z = yaw - Math.PI / 2;
  return m;
}

/* Mây bão sét tím vòm thấp u ám sắc nét (Thiên Lôi Phán Quyết) */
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
        float cr = vRidge(vP.xz * 0.36 - vec2(uTime * 0.75, uTime * 0.3));
        float dens = smoothstep(0.24, 0.70, n * 0.7 + cr * 0.45) * (1.0 - smoothstep(0.55, 1.0, r));
        vec3 dark = vec3(0.06, 0.03, 0.16);
        vec3 lit = vec3(0.58, 0.28, 1.00);
        float boltVeins = step(0.76, cr) * (0.35 + uFlick * 1.4);
        vec3 col = mix(dark, lit, step(0.52, n) * 0.55) + vec3(0.92, 0.84, 1.0) * boltVeins;
        gl_FragColor = vec4(col, clamp(dens * 0.94, 0.0, 0.94));
      }
    `,
  });
  return new THREE.Mesh(geo, mat);
}

/* Tia va chạm ngôi sao anime 4 cánh sắc lẹm + vệt chéo tốc độ! */
export function makeHitSpark(hex, crit = false) {
  const g = new THREE.Group();
  const s = crit ? 1.55 : 1.0;
  const darkM = new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(0.28), transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false });
  const colM = new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: 0.98, side: THREE.DoubleSide, depthWrite: false });
  const wM = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 1.0, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false });
  const starSh = (l, w) => {
    const sh = new THREE.Shape();
    sh.moveTo(0, l); sh.lineTo(w, w); sh.lineTo(l, 0); sh.lineTo(w, -w);
    sh.lineTo(0, -l); sh.lineTo(-w, -w); sh.lineTo(-l, 0); sh.lineTo(-w, w);
    sh.closePath();
    return new THREE.ShapeGeometry(sh);
  };
  const back = new THREE.Mesh(starSh(1.75 * s, 0.14 * s), darkM);
  const outer = new THREE.Mesh(starSh(1.55 * s, 0.095 * s), colM);
  const inner = new THREE.Mesh(starSh(1.05 * s, 0.055 * s), wM);
  const diag = new THREE.Mesh(starSh(1.15 * s, 0.05 * s), colM); diag.rotation.z = Math.PI / 4;
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.52 * s, 0.62 * s, 24), colM);
  g.add(back, outer, inner, diag, ring);
  g.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
  return g;
}

/* Vòng cảnh báo đỏ sắc nét dưới đất khi quái sắp tung đòn (báo hiệu Né Hoàn Hảo!) */
export function makeTelegraphRing(radius = 2.6) {
  const g = new THREE.Group();
  const rim = new THREE.Mesh(
    new THREE.RingGeometry(radius * 0.90, radius, 36),
    new THREE.MeshBasicMaterial({ color: 0xff2640, transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthWrite: false })
  );
  rim.rotation.x = -Math.PI / 2;
  const fill = new THREE.Mesh(
    new THREE.CircleGeometry(radius * 0.90, 32),
    new THREE.MeshBasicMaterial({ color: 0xff1e38, transparent: true, opacity: 0.26, side: THREE.DoubleSide, depthWrite: false })
  );
  fill.rotation.x = -Math.PI / 2; fill.scale.setScalar(0.15);
  g.add(rim, fill);
  g.userData = { rim, fill };
  return g;
}

/* Khối pha lê băng 3D đa diện khúc xạ đóng cứng kẻ địch bị ĐÓNG BĂNG! */
export function makeIceCage(radius = 1.15) {
  const g = new THREE.Group();
  const m = makeFacetedSkillMat('ice', 0x7ce6ff);
  const main = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.65, radius * 1.18, radius * 2.35, 6), m);
  main.position.y = radius * 1.15;
  const top = new THREE.Mesh(new THREE.ConeGeometry(radius * 0.65, radius * 0.95, 6), m);
  top.position.y = radius * 2.8;
  g.add(main, top);
  return g;
}

/* Khiên Đỡ năng lượng lục giác sắc nét trước ngực khi giữ Chuột Phải / phím R (Block & Perfect Parry!) */
export function makeGuardShield(hex = 0x62f0ff) {
  const g = new THREE.Group();
  const hexGeo = new THREE.CircleGeometry(0.92, 6);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uColor: { value: new THREE.Color(hex) }, uTime: { value: 0 }, uHeat: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform vec3 uColor; uniform float uTime, uHeat; varying vec2 vUv;
      void main() {
        float r = length(vUv);
        float a = atan(vUv.y, vUv.x);
        float hexR = r * cos(mod(a + 0.5236, 1.0472) - 0.5236);
        if (hexR > 0.87) discard;
        // Viền lục giác kép sắc lẹm + lưới tổ ong năng lượng ở tâm
        float outerRim = smoothstep(0.06, 0.015, abs(hexR - 0.82));
        float innerRim = smoothstep(0.04, 0.01, abs(hexR - 0.66));
        float grid = step(0.86, abs(sin(vUv.x * 16.0 + uTime * 1.4))) + step(0.86, abs(sin(vUv.y * 16.0 - uTime * 1.1)));
        float sweep = smoothstep(0.14, 0.0, abs(vUv.y - sin(uTime * 3.2) * 0.65));
        vec3 tint = mix(uColor, vec3(1.0, 0.25, 0.22), clamp(uHeat, 0.0, 1.0));
        vec3 col = mix(tint * 0.28, tint * 1.45, clamp(outerRim + innerRim * 0.8 + sweep * 0.5 + grid * 0.35, 0.0, 1.0));
        col = mix(col, vec3(1.0, 1.0, 0.98) * 1.5, smoothstep(0.65, 0.95, outerRim + sweep * 0.4));
        float alpha = clamp(0.24 + outerRim * 0.88 + innerRim * 0.62 + grid * 0.18 + sweep * 0.3, 0.0, 0.95);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  const plate = new THREE.Mesh(hexGeo, mat);
  const rim = new THREE.Mesh(new THREE.RingGeometry(0.86, 0.94, 6), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.92, side: THREE.DoubleSide, depthWrite: false }));
  g.add(plate, rim);
  g.position.set(0, 1.28, 0.78);
  g.visible = false;
  g.userData = { mat, rim };
  return g;
}

/* Vòng 3 ngôi sao vàng xoay tròn trên đầu khi nhân vật / quái / đối thủ PvP bị CHOÁNG (Stun)! */
export function makeStunHalo() {
  const g = new THREE.Group();
  const starSh = new THREE.Shape();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    const rad = i % 2 === 0 ? 0.18 : 0.065;
    if (i === 0) starSh.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
    else starSh.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
  }
  starSh.closePath();
  const sGeo = new THREE.ShapeGeometry(starSh);
  const sMat = new THREE.MeshBasicMaterial({ color: 0xffe44d, side: THREE.DoubleSide });
  const rMat = new THREE.MeshBasicMaterial({ color: 0xfff6b8, transparent: true, opacity: 0.78, side: THREE.DoubleSide, depthWrite: false });
  const orbit = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.47, 24), rMat);
  orbit.rotation.x = -Math.PI / 2;
  g.add(orbit);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU;
    const st = new THREE.Mesh(sGeo, sMat);
    st.position.set(Math.cos(a) * 0.45, 0.04, Math.sin(a) * 0.45);
    g.add(st);
  }
  g.position.y = 2.18;
  g.visible = false;
  return g;
}

/* ===== BẠN ĐỒNG HÀNH DẪN ĐƯỜNG 3D (TINH LINH SAO · LYRA), TIA SÁNG DẪN ĐƯỜNG & CỘT SÁNG MỤC TIÊU ===== */
export function makeGuideCompanion() {
  const g = new THREE.Group();
  const body = new THREE.Group();
  g.add(body);

  // Thân áo choàng tinh linh hình giọt sao phát sáng vàng-ngọc (sắc nét anime, không nhựa!)
  const cloakMat = new THREE.MeshToonMaterial({ color: 0xfff3d4, emissive: 0x524018, emissiveIntensity: 0.35 });
  const trimMat = new THREE.MeshBasicMaterial({ color: 0x6ef8e2 });
  const goldMat = new THREE.MeshBasicMaterial({ color: 0xffe066 });
  const cloak = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.44, 10), cloakMat);
  cloak.position.y = 0.04;
  const hem = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.022, 6, 16), trimMat);
  hem.rotation.x = Math.PI / 2; hem.position.y = -0.16;

  // Đầu tròn nhỏ nhắn + mái tóc xanh-vàng + đôi mắt anime phát sáng + vương miện hào quang!
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.175, 14, 12), new THREE.MeshToonMaterial({ color: 0xffe9dc }));
  head.position.y = 0.36;
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.19, 14, 12, 0, TAU, 0, Math.PI * 0.62), new THREE.MeshToonMaterial({ color: 0x8ef2ff, emissive: 0x226878, emissiveIntensity: 0.32 }));
  hair.position.set(0, 0.39, -0.02); hair.rotation.x = -0.32;
  const eyeM = new THREE.MeshBasicMaterial({ color: 0x1e2c52 });
  const eyeHi = new THREE.MeshBasicMaterial({ color: 0xffffff });
  [-0.062, 0.062].forEach((ex) => {
    const e = new THREE.Mesh(new THREE.CircleGeometry(0.032, 10), eyeM);
    e.position.set(ex, 0.36, 0.168); e.rotation.y = ex > 0 ? 0.25 : -0.25;
    const h = new THREE.Mesh(new THREE.CircleGeometry(0.011, 6), eyeHi);
    h.position.set(ex + 0.008, 0.372, 0.172);
    body.add(e, h);
  });
  // Vòng hào quang sao vàng lơ lửng trên đầu Lyra
  const halo = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.018, 6, 20), goldMat);
  halo.rotation.x = Math.PI / 2; halo.position.y = 0.64;
  const starCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.065, 0), goldMat);
  starCore.position.set(0, 0.64, 0.16);

  // Đôi cánh tinh linh pha lê vỗ nhịp nhàng
  const wSh = new THREE.Shape();
  wSh.moveTo(0, 0); wSh.lineTo(0.36, 0.22); wSh.lineTo(0.46, 0.02); wSh.lineTo(0.24, -0.18); wSh.closePath();
  const wGeo = new THREE.ShapeGeometry(wSh);
  const wMat = new THREE.MeshBasicMaterial({ color: 0x8ef8ff, transparent: true, opacity: 0.78, side: THREE.DoubleSide, depthWrite: false });
  const wingL = new THREE.Group(); wingL.position.set(-0.08, 0.18, -0.12);
  const wMeshL = new THREE.Mesh(wGeo, wMat); wMeshL.scale.x = -1; wingL.add(wMeshL);
  const wingR = new THREE.Group(); wingR.position.set(0.08, 0.18, -0.12);
  wingR.add(new THREE.Mesh(wGeo, wMat));

  // Dải khăn sao bay phía sau + vòng bụi sao nhỏ
  const scarf = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.42), new THREE.MeshBasicMaterial({ color: 0xffe47a, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }));
  scarf.position.set(0, 0.08, -0.22); scarf.rotation.x = 0.55;

  body.add(cloak, hem, head, hair, halo, starCore, wingL, wingR, scarf);
  g.userData = { body, wingL, wingR, halo, starCore, scarf };
  return g;
}

/* Tia sáng dẫn đường 3D dạng dải lụa năng lượng có mũi tên chảy sáng về mục tiêu nhiệm vụ! */
export function makeQuestGuidingBeam(segments = 28) {
  const verts = (segments + 1) * 2;
  const pos = new Float32Array(verts * 3);
  const uvs = new Float32Array(verts * 2);
  const indices = [];
  for (let i = 0; i <= segments; i++) {
    const u = i / segments;
    uvs[i * 4 + 0] = u; uvs[i * 4 + 1] = 0;
    uvs[i * 4 + 2] = u; uvs[i * 4 + 3] = 1;
    if (i < segments) {
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      indices.push(a, b, c, b, d, c);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);

  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uPulse: { value: 0 },
      uColorA: { value: new THREE.Color(0xffe066) },
      uColorB: { value: new THREE.Color(0x62f7e8) },
    },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform float uTime, uPulse; uniform vec3 uColorA, uColorB; varying vec2 vUv;
      void main() {
        float edge = abs(vUv.y - 0.5) * 2.0;
        float core = smoothstep(1.0, 0.15, edge);
        float rim = smoothstep(0.96, 0.72, edge) * smoothstep(0.45, 0.78, edge);
        // Mũi tên dẫn đường >>> trượt liên tục từ người chơi hướng về mục tiêu!
        float chev = fract(vUv.x * 9.0 - uTime * 2.4 + abs(vUv.y - 0.5) * 1.15);
        float arrow = smoothstep(0.26, 0.06, abs(chev - 0.5));
        float wave = 0.65 + 0.35 * sin(vUv.x * 16.0 - uTime * 5.0);
        float ends = smoothstep(0.0, 0.08, vUv.x) * smoothstep(1.0, 0.80, vUv.x);
        // Sóng xung kích vàng sáng rực chạy dọc tia sáng khi người chơi bấm [G]!
        float pulsePos = 1.0 - clamp(uPulse, 0.0, 1.0);
        float pulseGlow = uPulse > 0.01 ? smoothstep(0.22, 0.0, abs(vUv.x - pulsePos)) * 1.4 : 0.0;
        vec3 base = mix(uColorA, uColorB, clamp(vUv.x * 0.7 + edge * 0.4, 0.0, 1.0));
        vec3 col = mix(base * 0.65, vec3(1.0, 0.99, 0.90) * 1.35, clamp(arrow * 0.75 + pulseGlow + rim * 0.45, 0.0, 1.0));
        float alpha = ends * clamp(core * (0.28 + arrow * 0.62 + pulseGlow * 0.8) * wave + rim * 0.35, 0.0, 0.92);
        if (alpha < 0.03) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.userData = { segments, mat };
  return mesh;
}

/* Cột sáng & Ngôi sao dẫn đường 3D đánh dấu điểm đến nhiệm vụ ở xa! */
export function makeQuestBeacon() {
  const g = new THREE.Group();
  const colMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color(0xffe066) } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform float uTime; uniform vec3 uColor; varying vec2 vUv;
      void main() {
        float bands = 0.65 + 0.35 * sin(vUv.y * 22.0 - uTime * 5.2);
        float fade = smoothstep(0.0, 0.08, vUv.y) * smoothstep(1.0, 0.15, vUv.y);
        vec3 col = mix(uColor, vec3(1.0, 0.99, 0.92), smoothstep(0.5, 0.95, bands) * 0.5);
        gl_FragColor = vec4(col * 1.25, fade * bands * 0.42);
      }
    `,
  });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.95, 34, 12, 1, true), colMat);
  beam.position.y = 17;
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.1, 1.45, 24), new THREE.MeshBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.25;
  const diamond = new THREE.Mesh(new THREE.OctahedronGeometry(0.62, 0), new THREE.MeshBasicMaterial({ color: 0xffe878 }));
  diamond.position.y = 4.5;
  g.add(beam, ring, diamond);
  g.userData = { colMat, ring, diamond };
  g.visible = false;
  return g;
}

/* Tinh Kiếm Phi Hành (Astral Hover-Blade) 3D — cưỡi lướt trên mặt đất & mặt hồ! */
export function makeHoverBlade() {
  const g = new THREE.Group();
  const bladeMat = new THREE.MeshStandardMaterial({
    color: 0xdff8ff, metalness: 0.9, roughness: 0.12,
    emissive: 0x45d8ff, emissiveIntensity: 0.65,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xf5cc62, metalness: 0.92, roughness: 0.18,
    emissive: 0xb07c18, emissiveIntensity: 0.35,
  });
  const coreMat = new THREE.MeshBasicMaterial({ color: 0xffe880, blending: THREE.AdditiveBlending });
  const sh = new THREE.Shape();
  sh.moveTo(0, 1.85);
  sh.lineTo(0.46, 0.85);
  sh.lineTo(0.36, -1.05);
  sh.lineTo(0.58, -1.35);
  sh.lineTo(0, -1.6);
  sh.lineTo(-0.58, -1.35);
  sh.lineTo(-0.36, -1.05);
  sh.lineTo(-0.46, 0.85);
  sh.closePath();
  const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.08, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.03, bevelSegments: 2 });
  geo.rotateX(Math.PI / 2);
  geo.translate(0, 0.06, 0);
  const deck = new THREE.Mesh(geo, bladeMat);
  const spine = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 2.75), coreMat);
  spine.position.set(0, 0.05, 0.1);
  const guard = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.10, 0.22), goldMat);
  guard.position.set(0, 0.07, -1.05);
  const halo = new THREE.Mesh(
    new THREE.RingGeometry(0.85, 1.12, 28),
    new THREE.MeshBasicMaterial({ color: 0x72f7ff, side: THREE.DoubleSide, transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  halo.rotation.x = -Math.PI / 2; halo.position.y = -0.18;
  const thrusters = [];
  [-0.28, 0.28].forEach((tx) => {
    const th = new THREE.Mesh(new THREE.ConeGeometry(0.16, 1.15, 8), new THREE.MeshBasicMaterial({ color: 0x6ef7ff, transparent: true, opacity: 0.78, blending: THREE.AdditiveBlending, depthWrite: false }));
    th.rotation.x = -Math.PI / 2;
    th.position.set(tx, 0.02, -1.95);
    g.add(th); thrusters.push(th);
  });
  g.add(deck, spine, guard, halo);
  g.userData = { halo, thrusters, coreMat };
  g.visible = false;
  return g;
}

/* Hệ hạt Thời Tiết Động Pooled 0-GC (Mưa, Bão Sấm, Sao Băng, Bão Tuyết) — 1 draw call! */
export function makeWeatherField(count = 420) {
  const pos = new Float32Array(count * 2 * 3);
  const meta = [];
  for (let i = 0; i < count; i++) {
    meta.push({
      x: (Math.random() - 0.5) * 64,
      y: Math.random() * 28,
      z: (Math.random() - 0.5) * 64,
      spd: 0.8 + Math.random() * 0.65,
    });
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.LineBasicMaterial({
    color: 0xaadfff, transparent: true, opacity: 0.55,
    depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const lines = new THREE.LineSegments(geo, mat);
  lines.frustumCulled = false;
  lines.visible = false;
  lines.userData = { count, meta, pos, mat };
  return lines;
}

/* Đấu Trường La Hoàn Thâm Cảnh 3D — 8 trụ cổ thạch Hư Không & vòng ranh giới phát sáng! */
export function makeAbyssArenaVisual(radius = 28) {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(radius - 0.9, radius + 0.5, 48),
    new THREE.MeshBasicMaterial({ color: 0xc48aff, side: THREE.DoubleSide, transparent: true, opacity: 0.82, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.28;
  const wall = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, 6.5, 48, 1, true),
    new THREE.MeshBasicMaterial({ color: 0x7a38ff, side: THREE.DoubleSide, transparent: true, opacity: 0.14, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  wall.position.y = 3.25;
  const obMat = new THREE.MeshStandardMaterial({ color: 0x1e1532, metalness: 0.5, roughness: 0.35, emissive: 0x421878, emissiveIntensity: 0.35 });
  const orbMat = new THREE.MeshBasicMaterial({ color: 0xffe066 });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    const ox = Math.cos(a) * (radius + 0.6), oz = Math.sin(a) * (radius + 0.6);
    const ob = new THREE.Mesh(new THREE.BoxGeometry(1.15, 7.2, 1.15), obMat);
    ob.position.set(ox, 3.6, oz); ob.rotation.y = -a;
    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), orbMat);
    orb.position.set(ox, 8.2, oz);
    g.add(ob, orb);
  }
  g.add(ring, wall);
  return g;
}
