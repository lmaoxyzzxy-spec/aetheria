'use strict';
import * as THREE from 'three';
import { fbm, hash2, clamp, TAU } from './core.js';

let cachedRamp = null;
export function getToonRamp() {
  if (cachedRamp) return cachedRamp;
  // 4-band soft-step anime gradient (cool mid-shadow -> warm bright cel light!)
  const data = new Uint8Array([
    118, 124, 152, 255, // cool shadow terminator
    176, 184, 206, 255, // soft shadow fill
    232, 234, 238, 255, // clean midtone
    255, 255, 250, 255, // crisp bright highlight
  ]);
  const tex = new THREE.DataTexture(data, 4, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  cachedRamp = tex;
  return tex;
}

export function toonMat(color, opts = {}) {
  return new THREE.MeshToonMaterial({
    color,
    gradientMap: getToonRamp(),
    map: opts.map || null,
    emissive: opts.em ?? 0x000000,
    emissiveIntensity: opts.ei ?? 0,
    side: opts.side ?? THREE.FrontSide,
    transparent: opts.transparent ?? false,
    opacity: opts.opacity ?? 1,
    vertexColors: opts.vertexColors ?? false,
  });
}

/* Viền anime Inverted-Hull (màu chàm/nâu sẫm mềm thay vì đen tuyệt đối!) */
const outlineMats = new Map();
export function getOutlineMat(hex = 0x262035) {
  if (outlineMats.has(hex)) return outlineMats.get(hex);
  const m = new THREE.MeshBasicMaterial({ color: hex, side: THREE.BackSide });
  outlineMats.set(hex, m);
  return m;
}
export function addOutline(mesh, scale = 1.055, hex = 0x262035) {
  const om = new THREE.Mesh(mesh.geometry, getOutlineMat(hex));
  om.scale.setScalar(scale);
  om.castShadow = false;
  om.receiveShadow = false;
  mesh.add(om);
  return om;
}

function makeCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }

/* Painterly anime textures (cỏ mềm, đá thành phố, mái ngói, gỗ ấm) */
export function createAnimeTextures() {
  // 1) Painterly terrain micro-detail (sáng mịn kiểu Genshin/Ghibli)
  const [gC, gg] = makeCanvas(256, 256);
  const gi = gg.createImageData(256, 256);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
    const nx = x / 256, ny = y / 256;
    const n1 = fbm(Math.cos(nx * TAU) * 1.6 + 4, Math.sin(ny * TAU) * 1.6 + 4, 11, 3);
    const n2 = fbm(Math.sin(nx * TAU) * 3.4 + 7, Math.cos(ny * TAU) * 3.4 + 7, 23, 2);
    const v = 0.84 + (n1 * 0.65 + n2 * 0.35 - 0.5) * 0.24;
    const i = (y * 256 + x) * 4;
    gi.data[i] = clamp(255 * v, 0, 255);
    gi.data[i + 1] = clamp(255 * (v + 0.02), 0, 255);
    gi.data[i + 2] = clamp(255 * (v - 0.02), 0, 255);
    gi.data[i + 3] = 255;
  }
  gg.putImageData(gi, 0, 0);
  const grassDetail = new THREE.CanvasTexture(gC);
  grassDetail.wrapS = grassDetail.wrapT = THREE.RepeatWrapping;
  grassDetail.repeat.set(36, 36);
  grassDetail.colorSpace = THREE.SRGBColorSpace;

  // 2) Đá lát trắng kem Thành Phong Lĩnh
  const [cC, cg] = makeCanvas(256, 256);
  cg.fillStyle = '#c8c4b8'; cg.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 8; row++) {
    const off = (row % 2) * 20;
    for (let col = -1; col < 8; col++) {
      const x = col * 42 + off + 2, y = row * 32 + 2, n = hash2(col + 12, row + 4, 9);
      cg.fillStyle = `hsl(38,18%,${80 + n * 12}%)`;
      cg.beginPath(); cg.roundRect(x, y, 38, 28, 5); cg.fill();
      cg.fillStyle = 'rgba(255,255,255,.35)'; cg.fillRect(x + 3, y + 2, 32, 3);
    }
  }
  const cityStone = new THREE.CanvasTexture(cC);
  cityStone.wrapS = cityStone.wrapT = THREE.RepeatWrapping;
  cityStone.repeat.set(4, 4);
  cityStone.colorSpace = THREE.SRGBColorSpace;

  // 3) Ngói xanh ngọc / đỏ san hô kiểu Mondstadt
  const [rC, rg] = makeCanvas(256, 256);
  rg.fillStyle = '#cfd8e4'; rg.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 8; row++) {
    const off = (row % 2) * 16;
    for (let col = -1; col < 9; col++) {
      const x = col * 32 + off, y = row * 32, n = hash2(col + 5, row, 31);
      rg.fillStyle = `rgb(${215 + n * 35},${220 + n * 30},${228 + n * 24})`;
      rg.beginPath(); rg.roundRect(x + 2, y + 1, 28, 29, [2, 2, 12, 12]); rg.fill();
      rg.strokeStyle = 'rgba(38,54,84,.28)'; rg.lineWidth = 2; rg.stroke();
    }
  }
  const roofTile = new THREE.CanvasTexture(rC);
  roofTile.wrapS = roofTile.wrapT = THREE.RepeatWrapping;
  roofTile.repeat.set(2, 2);
  roofTile.colorSpace = THREE.SRGBColorSpace;

  // 4) Soft glow particle texture
  const [glC, glg] = makeCanvas(64, 64);
  const ggr = glg.createRadialGradient(32, 32, 0, 32, 32, 31);
  ggr.addColorStop(0, 'rgba(255,255,255,1)');
  ggr.addColorStop(0.35, 'rgba(255,250,225,.75)');
  ggr.addColorStop(1, 'rgba(255,250,220,0)');
  glg.fillStyle = ggr; glg.fillRect(0, 0, 64, 64);
  const glowMap = new THREE.CanvasTexture(glC);

  return { grassDetail, cityStone, roofTile, glowMap };
}

/* ===== BẦU TRỜI ANIME GIỐNG GENSHIN (Azure Zenith + Mây Cumulus bồng bềnh + Sao đêm) ===== */
export function createAnimeSky() {
  const geo = new THREE.SphereGeometry(420, 40, 24);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTop: { value: new THREE.Color(0x2878d8) },
      uMid: { value: new THREE.Color(0x6db9f2) },
      uHor: { value: new THREE.Color(0xdcf1ff) },
      uSunDir: { value: new THREE.Vector3(0.45, 0.56, -0.68).normalize() },
      uSunCol: { value: new THREE.Color(0xfff5d1) },
      uCloudTop: { value: new THREE.Color(0xffffff) },
      uCloudBot: { value: new THREE.Color(0xb2d2f0) },
      uStars: { value: 0.0 },
      uTime: { value: 0.0 },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: `
      uniform vec3 uTop, uMid, uHor, uSunDir, uSunCol, uCloudTop, uCloudBot;
      uniform float uStars, uTime;
      varying vec3 vDir;
      float h21(vec2 p) { p = fract(p * vec2(127.1, 311.7)); p += dot(p, p + 34.23); return fract(p.x * p.y); }
      float vn(vec2 p) {
        vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(h21(i), h21(i + vec2(1, 0)), u.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), u.x), u.y);
      }
      float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { v += a * vn(p); p *= 2.05; a *= 0.5; } return v; }
      float h3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      void main() {
        vec3 d = normalize(vDir);
        float h = clamp(d.y, 0.0, 1.0);
        vec3 col = mix(uHor, uMid, smoothstep(0.0, 0.28, h));
        col = mix(col, uTop, smoothstep(0.24, 0.82, h));
        // Mặt trời / trăng anime + quầng sáng mềm
        vec3 sun = normalize(uSunDir);
        float sd = max(dot(d, sun), 0.0);
        col += uSunCol * pow(sd, 9.0) * 0.32;
        col += uSunCol * smoothstep(0.9965, 0.999, sd) * 1.45;
        // Mây bồng bềnh vẽ sắc nét kiểu Anime (Cel-shaded cumulus!)
        if (d.y > 0.02) {
          vec2 cuv = d.xz / (d.y + 0.24) * 1.1 + vec2(uTime * 0.008, uTime * 0.003);
          float cl = fbm(cuv);
          float cl2 = fbm(cuv + vec2(0.09, 0.09) * sun.xz);
          float edge = smoothstep(0.42, 0.50, cl) * smoothstep(0.02, 0.14, d.y);
          float lit = smoothstep(0.28, 0.65, cl - cl2 * 0.4 + 0.44);
          vec3 ccol = mix(uCloudBot, uCloudTop + uSunCol * 0.22 * pow(sd, 3.0), lit);
          col = mix(col, ccol, edge * 0.94);
        }
        // Dải sao & chòm sao ban đêm
        if (uStars > 0.01 && h > 0.06) {
          float mw = exp(-pow(d.x * 0.75 + d.z * 0.45 - 0.1, 2.0) * 10.0);
          col += vec3(0.2, 0.28, 0.54) * mw * uStars * smoothstep(0.05, 0.45, h);
          vec3 g = floor(d * 195.0);
          float r = h3(g);
          if (r > 0.9965) {
            float tw = 0.65 + 0.35 * sin(uTime * 3.0 + r * 300.0);
            col += vec3(0.92, 0.96, 1.0) * uStars * tw * smoothstep(0.06, 0.3, h) * 1.4;
          }
        }
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  return new THREE.Mesh(geo, mat);
}

/* ===== SHADER NƯỚC ANIME PHA LÊ (Turquoise + Caustics + Bọt trắng bám sát bờ!) ===== */
export function createAnimeWater(worldSize, waterY, getHeight) {
  const res = 128;
  const depthData = new Uint8Array(res * res * 4);
  const half = worldSize / 2;
  for (let py = 0; py < res; py++) for (let px = 0; px < res; px++) {
    const x = (px / (res - 1)) * worldSize - half;
    const z = (py / (res - 1)) * worldSize - half;
    const d = clamp((waterY - getHeight(x, z)) / 4.2, 0, 1);
    const i = (py * res + px) * 4;
    depthData[i] = depthData[i + 1] = depthData[i + 2] = Math.floor(d * 255);
    depthData[i + 3] = 255;
  }
  const depthTex = new THREE.DataTexture(depthData, res, res, THREE.RGBAFormat);
  depthTex.minFilter = THREE.LinearFilter;
  depthTex.magFilter = THREE.LinearFilter;
  depthTex.needsUpdate = true;

  const geo = new THREE.PlaneGeometry(worldSize, worldSize, 1, 1);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    uniforms: {
      uTime: { value: 0 },
      uDepth: { value: depthTex },
      uWorldSize: { value: worldSize },
      uSunDir: { value: new THREE.Vector3(0.45, 0.56, -0.68).normalize() },
      uSkyCol: { value: new THREE.Color(0x6db9f2) },
      uSunCol: { value: new THREE.Color(0xfff6d4) },
      uFogCol: { value: new THREE.Color(0xc6e4fa) },
      uFogD: { value: 0.0042 },
    },
    vertexShader: `
      varying vec3 vWP;
      void main() { vec4 wp = modelMatrix * vec4(position, 1.0); vWP = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }
    `,
    fragmentShader: `
      uniform float uTime, uWorldSize, uFogD;
      uniform sampler2D uDepth;
      uniform vec3 uSunDir, uSkyCol, uSunCol, uFogCol;
      varying vec3 vWP;
      float wave(vec2 p) {
        return sin(p.x * 0.55 + uTime * 1.6) * cos(p.y * 0.48 - uTime * 1.3)
             + sin(p.x * 1.1 - p.y * 0.9 + uTime * 2.1) * 0.45;
      }
      void main() {
        vec2 uv = (vWP.xz + uWorldSize * 0.5) / uWorldSize;
        float depth = texture2D(uDepth, uv).r;
        // màu ngọc lam trong vắt ở nông -> xanh biển đậm ở sâu
        vec3 shallow = vec3(0.24, 0.80, 0.88);
        vec3 deep = vec3(0.08, 0.36, 0.66);
        vec3 base = mix(shallow, deep, smoothstep(0.05, 0.72, depth));
        // lưới sáng caustic kiểu anime
        float c1 = sin(vWP.x * 0.85 + sin(vWP.z * 0.5 + uTime) * 1.4 + uTime * 1.2);
        float c2 = cos(vWP.z * 0.82 + cos(vWP.x * 0.48 - uTime * 0.9) * 1.4 - uTime * 1.0);
        float caust = smoothstep(0.62, 0.94, c1 * c2 * 0.5 + 0.5);
        base += vec3(0.32, 0.58, 0.66) * caust * (1.0 - depth * 0.65) * 0.45;
        // phản chiếu trời Fresnel mềm
        vec3 N = normalize(vec3(wave(vWP.xz + vec2(0.2, 0)) - wave(vWP.xz), 3.4, wave(vWP.xz + vec2(0, 0.2)) - wave(vWP.xz)));
        vec3 V = normalize(cameraPosition - vWP);
        float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);
        vec3 col = mix(base, uSkyCol * 1.04, clamp(fres * 0.55, 0.0, 0.52));
        // tia nắng kim cương trên sóng
        vec3 H = normalize(normalize(uSunDir) + V);
        float glint = smoothstep(0.96, 0.992, max(dot(N, H), 0.0));
        col += uSunCol * glint * 1.25;
        // bọt trắng anime gợn bám quanh bờ đảo, cầu và vách đá!
        float foamEdge = 1.0 - smoothstep(0.02, 0.14, depth);
        float foamRing = smoothstep(0.45, 0.75, sin(depth * 55.0 - uTime * 2.6 + wave(vWP.xz * 0.5) * 1.5)) * (1.0 - smoothstep(0.0, 0.24, depth));
        float foam = clamp(foamEdge * 0.88 + foamRing * 0.55, 0.0, 1.0);
        col = mix(col, vec3(0.96, 0.99, 1.0), foam * 0.88);
        // sương mù khí quyển
        float dist = length(cameraPosition - vWP);
        float fogF = 1.0 - exp(-pow(dist * uFogD, 2.0));
        col = mix(col, uFogCol, clamp(fogF, 0.0, 1.0));
        float alpha = mix(0.66, 0.94, smoothstep(0.0, 0.35, depth));
        alpha = max(alpha, foam * 0.88);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = waterY;
  return mesh;
}
