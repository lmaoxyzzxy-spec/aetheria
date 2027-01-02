'use strict';
import * as THREE from 'three';
import { fbm, hash2, clamp, TAU } from './core.js';

let cachedRamp = null;
export function getToonRamp() {
  if (cachedRamp) return cachedRamp;
  // 5-band Genshin cel ramp: cool blue-violet shadow -> crisp clean mid -> warm sunlit highlight
  const data = new Uint8Array([
    102, 114, 156, 255,
    132, 146, 184, 255,
    196, 206, 224, 255,
    240, 242, 245, 255,
    255, 254, 246, 255,
  ]);
  const tex = new THREE.DataTexture(data, 5, 1, THREE.RGBAFormat);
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
    alphaTest: opts.alphaTest ?? 0,
    vertexColors: opts.vertexColors ?? false,
  });
}

/* ===== CUSTOM ANIME RIM SHADER (Sáng viền nhân vật & ánh vòng thiên thần trên tóc như Genshin!) ===== */
export function makeAnimeCharMat(color, opts = {}) {
  const metal = opts.m ?? 0.04;
  const m = new THREE.MeshStandardMaterial({
    color,
    roughness: opts.r ?? 0.62,
    metalness: metal,
    envMapIntensity: opts.env ?? (metal > 0.5 ? 0.95 : 0.08),
    map: opts.map || null,
    emissive: opts.em ?? 0x000000,
    emissiveIntensity: opts.ei ?? 0,
    side: opts.side ?? THREE.FrontSide,
  });
  const rimCol = new THREE.Color(opts.rim ?? 0xfff4d2);
  const rimPow = opts.rimPow ?? 3.4;
  const rimStr = opts.rimStr ?? 0.22;
  const shadowTint = new THREE.Color(opts.shadow ?? 0x616fa0);
  const angelRing = opts.angelRing ? 1.0 : 0.0;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uRimCol = { value: rimCol };
    sh.uniforms.uRimPow = { value: rimPow };
    sh.uniforms.uRimStr = { value: rimStr };
    sh.uniforms.uShTint = { value: shadowTint };
    sh.uniforms.uAngel = { value: angelRing };
    sh.fragmentShader = `uniform vec3 uRimCol; uniform float uRimPow; uniform float uRimStr; uniform vec3 uShTint; uniform float uAngel;\n` + sh.fragmentShader;
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <dithering_fragment>',
      `
      vec3 vN = normalize(normal);
      vec3 vV = normalize(vViewPosition);
      float ndv = max(dot(vN, vV), 0.0);
      float rim = pow(1.0 - ndv, uRimPow);
      float lum = dot(gl_FragColor.rgb, vec3(0.299, 0.587, 0.114));
      gl_FragColor.rgb = mix(gl_FragColor.rgb * mix(uShTint, vec3(1.0), smoothstep(0.12, 0.52, lum)), gl_FragColor.rgb, 0.72);
      if (uAngel > 0.5) {
        float band = smoothstep(0.22, 0.36, vN.y) * smoothstep(0.68, 0.44, vN.y) * smoothstep(0.15, 0.65, ndv);
        gl_FragColor.rgb += mix(gl_FragColor.rgb, vec3(1.0, 0.98, 0.9), 0.65) * band * 0.26;
      }
      gl_FragColor.rgb += uRimCol * rim * uRimStr;
      #include <dithering_fragment>`
    );
  };
  return m;
}

const outlineMats = new Map();
export function getOutlineMat(hex = 0x262238) {
  if (outlineMats.has(hex)) return outlineMats.get(hex);
  const m = new THREE.MeshBasicMaterial({ color: hex, side: THREE.BackSide });
  outlineMats.set(hex, m);
  return m;
}
export function addOutline(mesh, scale = 1.04, hex = 0x2c243a) {
  const om = new THREE.Mesh(mesh.geometry, getOutlineMat(hex));
  om.scale.setScalar(scale);
  om.castShadow = false;
  om.receiveShadow = false;
  mesh.add(om);
  return om;
}

function makeCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }

/* Sobel Height -> Tangent-Space Normal Map */
function heightToNormal(hData, w, h, strength = 2.6) {
  const [cv, g] = makeCanvas(w, h);
  const im = g.createImageData(w, h), d = im.data;
  const at = (x, y) => hData[((y + h) % h) * w + ((x + w) % w)];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = (at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1) - (at(x - 1, y - 1) + 2 * at(x - 1, y) + at(x - 1, y + 1))) * strength;
    const dy = (at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1) - (at(x - 1, y - 1) + 2 * at(x, y - 1) + at(x + 1, y - 1))) * strength;
    const inv = 1 / Math.hypot(-dx, -dy, 1);
    const i = (y * w + x) * 4;
    d[i] = Math.floor((-dx * inv * 0.5 + 0.5) * 255);
    d[i + 1] = Math.floor((-dy * inv * 0.5 + 0.5) * 255);
    d[i + 2] = Math.floor((inv * 0.5 + 0.5) * 255);
    d[i + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  return cv;
}

function toRepeatTex(cv, rx, ry, srgb = true, aniso = 8) {
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = Math.min(8, aniso || 4);
  return t;
}

/* ===== TOÀN BỘ TEXTURE VẼ TAY PHONG CÁCH GENSHIN IMPACT ===== */
export function createAnimeTextures(maxAniso = 8) {
  // 1) Painted sunlit meadow grass micro-detail + Normal map!
  const [gC, gg] = makeCanvas(256, 256);
  const gH = new Float32Array(256 * 256);
  gg.fillStyle = '#d4e8b4'; gg.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
    const nx = x / 256, ny = y / 256;
    const n1 = fbm(Math.cos(nx * TAU) * 1.8 + 4, Math.sin(ny * TAU) * 1.8 + 4, 11, 4);
    const n2 = fbm(Math.sin(nx * TAU) * 4.2 + 9, Math.cos(ny * TAU) * 4.2 + 9, 27, 2);
    gH[y * 256 + x] = clamp(n1 * 0.6 + n2 * 0.4, 0, 1);
  }
  const gi = gg.getImageData(0, 0, 256, 256);
  for (let i = 0; i < 256 * 256; i++) {
    const v = 0.78 + gH[i] * 0.34;
    gi.data[i * 4] = clamp(244 * v, 0, 255);
    gi.data[i * 4 + 1] = clamp(252 * v, 0, 255);
    gi.data[i * 4 + 2] = clamp(232 * v, 0, 255);
    gi.data[i * 4 + 3] = 255;
  }
  gg.putImageData(gi, 0, 0);
  // Crisp painted painterly blade strokes + subtle wildflowers
  for (let i = 0; i < 620; i++) {
    const x = hash2(i, 1, 14) * 256, y = hash2(i, 2, 14) * 256, h = 5 + hash2(i, 3, 14) * 9;
    const lean = (hash2(i, 4, 14) - 0.5) * 6;
    gg.strokeStyle = i % 3 === 0 ? 'rgba(255,255,205,.38)' : 'rgba(62,126,56,.34)';
    gg.lineWidth = 1.4;
    gg.beginPath(); gg.moveTo(x, y); gg.lineTo(x + lean, y - h); gg.stroke();
  }
  const grassDetail = toRepeatTex(gC, 76, 76, true, maxAniso);
  const grassNormal = toRepeatTex(heightToNormal(gH, 256, 256, 1.3), 76, 76, false, maxAniso);

  // 2) Tán lá cây vẽ kiểu Ghibli dày mịn, viền cụm bông mây rỗng thoáng & tâm đổ bóng 3D!
  const [lfC, lfg] = makeCanvas(256, 256);
  lfg.clearRect(0, 0, 256, 256);
  for (let i = 0; i < 128; i++) {
    const cluster = i % 6;
    const ca = (cluster / 6) * TAU + 0.2, cr = cluster === 0 ? 14 : 60;
    const cx = 128 + Math.cos(ca) * cr, cy = 128 + Math.sin(ca) * cr;
    const a = hash2(i, 1, 61) * TAU, r = Math.sqrt(hash2(i, 2, 61)) * 46;
    const lx = cx + Math.cos(a) * r, ly = cy + Math.sin(a) * r;
    const s = 16 + hash2(i, 3, 61) * 18;
    const distC = Math.hypot(lx - 128, ly - 128) / 114;
    // Soft bright sunlit crown/outer rim + lush darker inner cluster core
    const topLit = clamp((1 - ly / 248) * 0.56 + distC * 0.26 + (hash2(i, 6, 61) - 0.5) * 0.22, 0, 1);
    const rv = Math.floor(110 + topLit * 142);
    const gv = Math.floor(136 + topLit * 116);
    const bv = Math.floor(118 + topLit * 96);
    lfg.save(); lfg.translate(lx, ly); lfg.rotate(hash2(i, 5, 61) * TAU);
    lfg.fillStyle = `rgb(${rv},${gv},${bv})`;
    lfg.beginPath();
    lfg.moveTo(-s, 0);
    lfg.quadraticCurveTo(0, -s * 0.80, s, 0);
    lfg.quadraticCurveTo(0, s * 0.80, -s, 0);
    lfg.closePath(); lfg.fill();
    lfg.strokeStyle = topLit > 0.56 ? 'rgba(255,255,220,.32)' : 'rgba(22,42,30,.22)';
    lfg.lineWidth = 1.1;
    lfg.beginPath(); lfg.moveTo(-s * 0.65, 0); lfg.lineTo(s * 0.65, 0); lfg.stroke();
    lfg.restore();
  }
  const leafMap = new THREE.CanvasTexture(lfC);
  leafMap.colorSpace = THREE.SRGBColorSpace; leafMap.anisotropy = Math.min(8, maxAniso);

  // 3) Cành thông phủ nhiều lớp kim sắc nét (alpha-cutout với độ sâu sáng-tối)
  const [pnC, png] = makeCanvas(256, 256);
  png.clearRect(0, 0, 256, 256);
  for (let i = 0; i < 200; i++) {
    const t = i / 200, y = 242 - t * 222;
    const tier = Math.sin(t * Math.PI * 5) * 0.2 + 0.88;
    const span = (1 - t * 0.74) * 112 * tier, side = i % 2 ? 1 : -1;
    const sh = 0.45 + t * 0.55;
    png.strokeStyle = `rgb(${Math.floor(110 * sh)},${Math.floor(175 * sh)},${Math.floor(132 * sh)})`;
    png.lineWidth = 6 + (1 - t) * 4.5; png.lineCap = 'round';
    png.beginPath(); png.moveTo(128, y); png.quadraticCurveTo(128 + side * span * 0.55, y - 10, 128 + side * span, y + 14); png.stroke();
  }
  const pineMap = new THREE.CanvasTexture(pnC); pineMap.colorSpace = THREE.SRGBColorSpace;

  // 4) Bụi cỏ 3D vẽ cụm mảnh mềm mại (14 ngọn mảnh cong tự nhiên!)
  const [gbC, gbg] = makeCanvas(128, 128);
  gbg.clearRect(0, 0, 128, 128);
  for (let i = 0; i < 14; i++) {
    const bx = 14 + i * 7.6 + (hash2(i, 1, 88) - 0.5) * 6;
    const h = 46 + hash2(i, 2, 88) * 64, bend = (hash2(i, 3, 88) - 0.5) * 32;
    const grad = gbg.createLinearGradient(bx, 128, bx + bend, 128 - h);
    grad.addColorStop(0, '#448238'); grad.addColorStop(0.55, '#76c44c'); grad.addColorStop(1, '#d8f58e');
    gbg.fillStyle = grad;
    gbg.beginPath(); gbg.moveTo(bx - 3.4, 128);
    gbg.quadraticCurveTo(bx + bend * 0.38 - 1.8, 128 - h * 0.56, bx + bend, 128 - h);
    gbg.quadraticCurveTo(bx + bend * 0.38 + 1.8, 128 - h * 0.56, bx + 3.4, 128);
    gbg.closePath(); gbg.fill();
  }
  const grassCard = new THREE.CanvasTexture(gbC); grassCard.colorSpace = THREE.SRGBColorSpace;

  // 5) Đá lát trắng kem Thành Phong Lĩnh + Normal map
  const [cC, cg] = makeCanvas(256, 256);
  const cH = new Float32Array(256 * 256);
  cg.fillStyle = '#c4bfb0'; cg.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 8; row++) {
    const off = (row % 2) * 20;
    for (let col = -1; col < 8; col++) {
      const x = col * 42 + off + 2, y = row * 32 + 2, n = hash2(col + 12, row + 4, 9);
      cg.fillStyle = `hsl(38,18%,${82 + n * 11}%)`;
      cg.beginPath(); cg.roundRect(x, y, 38, 28, 5); cg.fill();
      cg.fillStyle = 'rgba(255,255,255,.38)'; cg.fillRect(x + 3, y + 2, 32, 3);
      for (let py = Math.max(0, y); py < Math.min(256, y + 28); py++) for (let px = Math.max(0, x); px < Math.min(256, x + 38); px++) {
        const e = Math.min(px - x, x + 38 - px, py - y, y + 28 - py) / 5;
        cH[py * 256 + px] = 0.25 + clamp(e, 0, 1) * 0.7;
      }
    }
  }
  const cityStone = toRepeatTex(cC, 6, 6, true, maxAniso);
  const cityNormal = toRepeatTex(heightToNormal(cH, 256, 256, 2.2), 6, 6, false, maxAniso);

  // 6) Ngói vảy cá Mondstadt + Normal map
  const [rC, rg] = makeCanvas(256, 256);
  const rH = new Float32Array(256 * 256);
  rg.fillStyle = '#c4d0e0'; rg.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 8; row++) {
    const off = (row % 2) * 16;
    for (let col = -1; col < 9; col++) {
      const x = col * 32 + off, y = row * 32, n = hash2(col + 5, row, 31);
      rg.fillStyle = `rgb(${215 + n * 35},${222 + n * 28},${230 + n * 24})`;
      rg.beginPath(); rg.roundRect(x + 2, y + 1, 28, 29, [2, 2, 12, 12]); rg.fill();
      rg.strokeStyle = 'rgba(34,50,82,.26)'; rg.lineWidth = 2; rg.stroke();
      for (let py = Math.max(0, y); py < Math.min(256, y + 30); py++) for (let px = Math.max(0, x + 2); px < Math.min(256, x + 30); px++) {
        rH[py * 256 + px] = (py - y) / 30 * 0.8 + n * 0.15;
      }
    }
  }
  const roofTile = toRepeatTex(rC, 2, 2, true, maxAniso);
  const roofNormal = toRepeatTex(heightToNormal(rH, 256, 256, 3.0), 2, 2, false, maxAniso);

  // 7) Tường nhà wattle-and-daub sáng kiểu châu Âu anime
  const [wC, wg] = makeCanvas(256, 256);
  wg.fillStyle = '#f8f2e4'; wg.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 600; i++) { wg.fillStyle = `rgba(210,192,162,${0.08 + hash2(i, 1, 2) * 0.08})`; wg.fillRect(hash2(i, 2, 2) * 256, hash2(i, 3, 2) * 256, 6, 4); }
  wg.fillStyle = '#6c4932';
  wg.fillRect(0, 0, 256, 16); wg.fillRect(0, 240, 256, 16); wg.fillRect(0, 0, 16, 256); wg.fillRect(240, 0, 16, 256);
  wg.fillRect(120, 0, 16, 256); wg.fillRect(0, 120, 256, 14);
  // Diagonal Tudor beams
  wg.strokeStyle = '#6c4932'; wg.lineWidth = 10;
  wg.beginPath(); wg.moveTo(16, 128); wg.lineTo(120, 16); wg.moveTo(240, 128); wg.lineTo(136, 16); wg.stroke();
  const wallTex = toRepeatTex(wC, 1, 1, true, maxAniso);

  // 8) Vỏ cây có rãnh dọc mượt ấm hơn + Normal map nhẹ
  const [bC, bg] = makeCanvas(128, 256);
  const bH = new Float32Array(128 * 256);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 128; x++) bH[y * 128 + x] = fbm(x / 10, y / 46, 91, 4);
  const bi = bg.createImageData(128, 256);
  for (let i = 0; i < 128 * 256; i++) {
    const v = bH[i];
    bi.data[i * 4] = 104 + v * 58; bi.data[i * 4 + 1] = 74 + v * 42; bi.data[i * 4 + 2] = 52 + v * 28; bi.data[i * 4 + 3] = 255;
  }
  bg.putImageData(bi, 0, 0);
  const barkMap = toRepeatTex(bC, 2, 1, true, maxAniso);
  const barkNormal = toRepeatTex(heightToNormal(bH, 128, 256, 2.0), 2, 1, false, maxAniso);

  // 9) Soft glow particle texture
  const [glC, glg] = makeCanvas(64, 64);
  const ggr = glg.createRadialGradient(32, 32, 0, 32, 32, 31);
  ggr.addColorStop(0, 'rgba(255,255,255,1)'); ggr.addColorStop(0.32, 'rgba(255,250,225,.78)'); ggr.addColorStop(1, 'rgba(255,250,220,0)');
  glg.fillStyle = ggr; glg.fillRect(0, 0, 64, 64);
  const glowMap = new THREE.CanvasTexture(glC);

  // 10) Lông vũ Cánh Gió phát sáng (alpha gradient wing texture)
  const [wgC, wgg] = makeCanvas(256, 128);
  wgg.clearRect(0, 0, 256, 128);
  for (let i = 0; i < 14; i++) {
    const ang = -0.35 + (i / 13) * 1.15;
    wgg.save(); wgg.translate(16, 48); wgg.rotate(ang);
    const gr = wgg.createLinearGradient(0, 0, 210 - i * 8, 0);
    gr.addColorStop(0, 'rgba(255,255,255,.95)'); gr.addColorStop(0.55, 'rgba(220,248,255,.88)'); gr.addColorStop(1, 'rgba(255,255,255,.0)');
    wgg.fillStyle = gr;
    wgg.beginPath(); wgg.moveTo(0, -6); wgg.quadraticCurveTo(100, -14, 218 - i * 9, 0); wgg.quadraticCurveTo(100, 12, 0, 8); wgg.closePath(); wgg.fill();
    wgg.restore();
  }
  const wingTex = new THREE.CanvasTexture(wgC); wingTex.colorSpace = THREE.SRGBColorSpace;

  // 11) Bóng tiếp đất mềm mại (Contact Shadow Blob) & cánh hoa bay tinh tế!
  const [shC, shg] = makeCanvas(64, 64);
  const sgr = shg.createRadialGradient(32, 32, 4, 32, 32, 30);
  sgr.addColorStop(0, 'rgba(24,38,56,0.48)'); sgr.addColorStop(0.55, 'rgba(28,44,64,0.22)'); sgr.addColorStop(1, 'rgba(28,44,64,0.0)');
  shg.fillStyle = sgr; shg.fillRect(0, 0, 64, 64);
  const shadowBlobTex = new THREE.CanvasTexture(shC);

  const [ptC, ptg] = makeCanvas(64, 64);
  ptg.clearRect(0, 0, 64, 64);
  ptg.fillStyle = '#ffffff';
  ptg.beginPath(); ptg.moveTo(10, 32); ptg.quadraticCurveTo(32, 12, 54, 32); ptg.quadraticCurveTo(32, 52, 10, 32); ptg.fill();
  const petalTex = new THREE.CanvasTexture(ptC); petalTex.colorSpace = THREE.SRGBColorSpace;

  return { grassDetail, grassNormal, leafMap, pineMap, grassCard, cityStone, cityNormal, roofTile, roofNormal, wallTex, barkMap, barkNormal, glowMap, wingTex, shadowBlobTex, petalTex };
}

/* Tạo mắt Anime 256×256 sắc nét kiểu Genshin với sao lấp lánh & mống mắt sâu! */
const eyeCache = new Map();
export function makeAnimeEyeTex(colorHex) {
  if (eyeCache.has(colorHex)) return eyeCache.get(colorHex);
  const [c, g] = makeCanvas(256, 256);
  g.clearRect(0, 0, 256, 256);
  // Crisp soft-edged sclera
  g.fillStyle = '#fffaf5';
  g.beginPath(); g.ellipse(128, 138, 96, 84, 0, 0, TAU); g.fill();
  // Slight warm upper-eyelid shadow on sclera
  const sg = g.createLinearGradient(128, 54, 128, 138);
  sg.addColorStop(0, 'rgba(130,115,145,.32)'); sg.addColorStop(1, 'rgba(130,115,145,0)');
  g.fillStyle = sg; g.beginPath(); g.ellipse(128, 138, 96, 84, 0, 0, TAU); g.fill();
  // Deep jewel iris gradient
  const hex = '#' + colorHex.toString(16).padStart(6, '0');
  const darkCol = new THREE.Color(colorHex).multiplyScalar(0.24);
  const lightCol = new THREE.Color(colorHex).lerp(new THREE.Color(0xfffde6), 0.68);
  const ig = g.createLinearGradient(128, 54, 128, 214);
  ig.addColorStop(0, '#' + darkCol.getHexString());
  ig.addColorStop(0.46, hex);
  ig.addColorStop(1, '#' + lightCol.getHexString());
  g.fillStyle = ig; g.beginPath(); g.ellipse(128, 136, 70, 78, 0, 0, TAU); g.fill();
  // Crisp iris outline & glowing lower crescent
  g.strokeStyle = '#' + darkCol.getHexString(); g.lineWidth = 6;
  g.beginPath(); g.ellipse(128, 136, 70, 78, 0, 0, TAU); g.stroke();
  g.strokeStyle = 'rgba(255,255,240,.82)'; g.lineWidth = 10; g.lineCap = 'round';
  g.beginPath(); g.arc(128, 148, 46, Math.PI * 0.14, Math.PI * 0.86); g.stroke();
  // Pupil + tiny 4-point star sparkle
  g.fillStyle = '#14101f'; g.beginPath(); g.ellipse(128, 132, 26, 35, 0, 0, TAU); g.fill();
  g.fillStyle = '#ffffff';
  g.beginPath(); g.ellipse(90, 96, 23, 21, -0.32, 0, TAU); g.fill();
  g.beginPath(); g.arc(162, 174, 12, 0, TAU); g.fill();
  g.fillStyle = 'rgba(255,250,210,.9)';
  g.beginPath(); g.moveTo(156, 94); g.lineTo(161, 107); g.lineTo(174, 112); g.lineTo(161, 117); g.lineTo(156, 130); g.lineTo(151, 117); g.lineTo(138, 112); g.lineTo(151, 107); g.closePath(); g.fill();
  // Thick sculpted upper lash + dainty side wing
  g.strokeStyle = '#241822'; g.lineWidth = 26; g.lineCap = 'round';
  g.beginPath(); g.arc(128, 148, 96, Math.PI * 1.10, Math.PI * 1.90); g.stroke();
  g.strokeStyle = 'rgba(58,38,44,.42)'; g.lineWidth = 7;
  g.beginPath(); g.arc(128, 136, 86, Math.PI * 0.28, Math.PI * 0.72); g.stroke();
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4;
  eyeCache.set(colorHex, tx);
  return tx;
}

/* Bake PMREM Sky Environment Map cho phản chiếu kim loại/kiếm/nước sắc nét! */
export function bakeSkyEnv(renderer, skyMesh) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.add(new THREE.Mesh(skyMesh.geometry, skyMesh.material));
  const rt = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  return rt.texture;
}

/* ===== BẦU TRỜI ANIME SIÊU RỰC RỠ KIỂU GENSHIN (Azure + Đám Mây Cumulus Tầng + Mặt Trời + Sao) ===== */
export function createAnimeSky() {
  const geo = new THREE.SphereGeometry(320, 36, 24);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: {
      uTop: { value: new THREE.Color(0x0d54d4) },
      uMid: { value: new THREE.Color(0x3b9ff8) },
      uHor: { value: new THREE.Color(0xc2ecff) },
      uSunDir: { value: new THREE.Vector3(0.45, 0.54, -0.71).normalize() },
      uSunCol: { value: new THREE.Color(0xfff5d4) },
      uCloudTop: { value: new THREE.Color(0xffffff) },
      uCloudBot: { value: new THREE.Color(0x88b6ea) },
      uStars: { value: 0.0 },
      uTime: { value: 0.0 },
    },
    vertexShader: `varying vec3 vDir; void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform vec3 uTop, uMid, uHor, uSunDir, uSunCol, uCloudTop, uCloudBot;
      uniform float uStars, uTime;
      varying vec3 vDir;
      float h21(vec2 p) { p = fract(p * vec2(127.1, 311.7)); p += dot(p, p + 34.23); return fract(p.x * p.y); }
      float vn(vec2 p) { vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), u.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), u.x), u.y); }
      float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a * vn(p); p *= 2.04; a *= 0.5; } return v; }
      float h3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      void main() {
        vec3 d = normalize(vDir);
        float h = clamp(d.y, 0.0, 1.0);
        vec3 col = mix(uHor, uMid, smoothstep(0.0, 0.25, h));
        col = mix(col, uTop, smoothstep(0.2, 0.78, h));
        vec3 sun = normalize(uSunDir);
        float sd = max(dot(d, sun), 0.0);
        col += uSunCol * pow(sd, 7.0) * 0.36;
        col += uSunCol * pow(sd, 120.0) * 0.65;
        col += uSunCol * smoothstep(0.9968, 0.9992, sd) * 1.6;
        // 2 tầng mây Cumulus vẽ anime sắc nét (sáng viền vàng kem trên + bóng xanh tím dưới!)
        if (d.y > 0.015) {
          vec2 cuv1 = d.xz / (d.y + 0.17) * 0.96 + vec2(uTime * 0.011, uTime * 0.005);
          float cl1 = fbm(cuv1);
          float clSh = fbm(cuv1 + sun.xz * 0.11);
          float edge1 = smoothstep(0.39, 0.48, cl1) * smoothstep(0.015, 0.12, d.y);
          float lit1 = smoothstep(0.18, 0.60, cl1 - clSh * 0.52 + 0.46);
          float silverLining = smoothstep(0.38, 0.54, cl1) * (1.0 - smoothstep(0.54, 0.66, cl1)) * pow(sd, 2.0);
          vec3 cc1 = mix(uCloudBot, uCloudTop + uSunCol * 0.28 * pow(sd, 2.6), lit1) + uSunCol * silverLining * 0.42;
          col = mix(col, cc1, edge1 * 0.97);
          // mây sợi mỏng tầng cao kiểu Makoto Shinkai
          vec2 cuv2 = d.xz / (d.y + 0.42) * 2.1 - vec2(uTime * 0.006, 0.0);
          float wispy = smoothstep(0.54, 0.78, fbm(cuv2)) * smoothstep(0.14, 0.48, d.y);
          col = mix(col, mix(uCloudTop, uSunCol, 0.25 * pow(sd, 2.0)), wispy * 0.36);
        }
        if (uStars > 0.01 && h > 0.05) {
          float mw = exp(-pow(d.x * 0.72 + d.z * 0.48 - 0.1, 2.0) * 9.0);
          col += vec3(0.22, 0.32, 0.62) * mw * uStars * smoothstep(0.05, 0.45, h);
          vec3 g = floor(d * 200.0); float r = h3(g);
          if (r > 0.9964) { float tw = 0.6 + 0.4 * sin(uTime * 3.0 + r * 300.0); col += vec3(0.94, 0.97, 1.0) * uStars * tw * smoothstep(0.06, 0.3, h) * 1.5; }
        }
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  return new THREE.Mesh(geo, mat);
}

/* ===== SHADER NƯỚC ANIME PHA LÊ (Độ sâu + Caustics + Phản chiếu trời + Bọt trắng quanh bờ!) ===== */
export function createAnimeWater(worldSize, waterY, getHeight) {
  const res = 128, depthData = new Uint8Array(res * res * 4), half = worldSize / 2;
  for (let py = 0; py < res; py++) for (let px = 0; px < res; px++) {
    const x = (px / (res - 1)) * worldSize - half, z = (py / (res - 1)) * worldSize - half;
    const d = clamp((waterY - getHeight(x, z)) / 4.4, 0, 1), i = (py * res + px) * 4;
    depthData[i] = depthData[i + 1] = depthData[i + 2] = Math.floor(d * 255); depthData[i + 3] = 255;
  }
  const depthTex = new THREE.DataTexture(depthData, res, res, THREE.RGBAFormat);
  depthTex.minFilter = THREE.LinearFilter; depthTex.magFilter = THREE.LinearFilter; depthTex.needsUpdate = true;

  const geo = new THREE.PlaneGeometry(worldSize * 3.0, worldSize * 3.0, 1, 1); geo.rotateX(-Math.PI / 2);
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    uniforms: {
      uTime: { value: 0 }, uDepth: { value: depthTex }, uWorldSize: { value: worldSize },
      uInfoTex: { value: depthTex }, uMapCenter: { value: new THREE.Vector2(0, 44) }, uMapSpan: { value: 128.0 }, uUseLive: { value: 0.0 },
      uSunDir: { value: new THREE.Vector3(0.45, 0.52, -0.72).normalize() },
      uSkyCol: { value: new THREE.Color(0x47a4f7) }, uSunCol: { value: new THREE.Color(0xfff6d4) },
      uFogCol: { value: new THREE.Color(0xbce4ff) }, uFogD: { value: 0.0024 },
    },
    vertexShader: `varying vec3 vWP; void main() { vec4 wp = modelMatrix * vec4(position, 1.0); vWP = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }`,
    fragmentShader: `
      uniform float uTime, uWorldSize, uFogD, uMapSpan, uUseLive;
      uniform vec2 uMapCenter;
      uniform sampler2D uDepth, uInfoTex;
      uniform vec3 uSunDir, uSkyCol, uSunCol, uFogCol;
      varying vec3 vWP;
      float wave(vec2 p) { return sin(p.x * 0.52 + uTime * 1.55) * cos(p.y * 0.46 - uTime * 1.25) + sin(p.x * 1.15 - p.y * 0.92 + uTime * 2.15) * 0.48; }
      void main() {
        vec2 liveUv = (vWP.xz - uMapCenter + uMapSpan * 0.5) / uMapSpan;
        float depth = 0.65;
        if (uUseLive > 0.5 && liveUv.x >= 0.0 && liveUv.x <= 1.0 && liveUv.y >= 0.0 && liveUv.y <= 1.0) {
          depth = texture2D(uInfoTex, liveUv).a;
        } else {
          vec2 uv = (vWP.xz + uWorldSize * 0.5) / uWorldSize;
          if (uv.x >= 0.0 && uv.x <= 1.0 && uv.y >= 0.0 && uv.y <= 1.0) depth = texture2D(uDepth, uv).r;
        }
        vec3 shallow = vec3(0.18, 0.84, 0.92);
        vec3 midCol = vec3(0.08, 0.58, 0.82);
        vec3 deep = vec3(0.04, 0.28, 0.62);
        vec3 base = mix(shallow, midCol, smoothstep(0.05, 0.35, depth));
        base = mix(base, deep, smoothstep(0.32, 0.85, depth));
        // Lưới sáng Voronoi-feel sắc nét kiểu Genshin
        float c1 = sin(vWP.x * 0.92 + sin(vWP.z * 0.55 + uTime * 1.1) * 1.5 + uTime * 1.3);
        float c2 = cos(vWP.z * 0.88 + cos(vWP.x * 0.52 - uTime * 0.95) * 1.5 - uTime * 1.1);
        float caust = pow(clamp(c1 * c2 * 0.5 + 0.5, 0.0, 1.0), 4.0) * 1.5;
        base += vec3(0.42, 0.78, 0.88) * caust * (1.0 - depth * 0.55) * 0.6;
        vec3 N = normalize(vec3(wave(vWP.xz + vec2(0.18, 0)) - wave(vWP.xz), 3.0, wave(vWP.xz + vec2(0, 0.18)) - wave(vWP.xz)));
        vec3 V = normalize(cameraPosition - vWP);
        float fres = pow(1.0 - max(dot(N, V), 0.0), 2.8);
        vec3 col = mix(base, uSkyCol * 1.08, clamp(fres * 0.58, 0.0, 0.56));
        vec3 H = normalize(normalize(uSunDir) + V);
        float glint = smoothstep(0.95, 0.99, max(dot(N, H), 0.0));
        col += uSunCol * glint * 1.65;
        // 2 vòng bọt trắng anime gợn bám quanh bờ đảo/đá!
        float foamEdge = 1.0 - smoothstep(0.02, 0.12, depth);
        float foamRing = smoothstep(0.5, 0.82, sin(depth * 62.0 - uTime * 2.8 + wave(vWP.xz * 0.45) * 1.6)) * (1.0 - smoothstep(0.0, 0.28, depth));
        float foam = clamp(foamEdge * 0.92 + foamRing * 0.62, 0.0, 1.0);
        col = mix(col, vec3(0.98, 1.0, 1.0), foam * 0.92);
        float dist = length(cameraPosition - vWP);
        float fogF = 1.0 - exp(-pow(dist * uFogD, 2.0));
        col = mix(col, uFogCol, clamp(fogF, 0.0, 1.0));
        gl_FragColor = vec4(col, max(mix(0.68, 0.95, smoothstep(0.0, 0.35, depth)), foam * 0.92));
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat); mesh.position.y = waterY;
  return mesh;
}

/* Shader thác nước chảy cuộn dọc tự nhiên bằng fBM (KHÔNG còn sọc zíc zắc chữ W!) */
export function makeWaterfallMat() {
  return new THREE.ShaderMaterial({
    transparent: true, side: THREE.DoubleSide, depthWrite: false,
    uniforms: { uTime: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform float uTime; varying vec2 vUv;
      float wHash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
      float wNoise(vec2 p){ vec2 i=floor(p),f=fract(p); vec2 u=f*f*(3.0-2.0*f); return mix(mix(wHash(i),wHash(i+vec2(1,0)),u.x),mix(wHash(i+vec2(0,1)),wHash(i+vec2(1,1)),u.x),u.y); }
      void main() {
        float n1 = wNoise(vec2(vUv.x * 11.0, vUv.y * 3.4 + uTime * 2.2));
        float n2 = wNoise(vec2(vUv.x * 22.0 + 3.1, vUv.y * 6.0 + uTime * 3.8));
        float ribbons = smoothstep(0.36, 0.78, n1 * 0.65 + n2 * 0.35);
        float splashBot = smoothstep(0.24, 0.0, vUv.y);
        float crestTop = smoothstep(0.84, 1.0, vUv.y);
        float foam = clamp(ribbons * 0.72 + splashBot * 0.92 + crestTop * 0.55, 0.0, 1.0);
        vec3 col = mix(vec3(0.22, 0.70, 0.94), vec3(0.95, 0.99, 1.0), foam);
        float side = smoothstep(0.0, 0.22, vUv.x) * smoothstep(1.0, 0.78, vUv.x);
        float topFade = smoothstep(1.0, 0.88, vUv.y);
        gl_FragColor = vec4(col, side * topFade * (0.58 + foam * 0.38));
      }
    `,
  });
}
