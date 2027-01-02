'use strict';
import * as THREE from 'three';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { clamp, TAU } from './core.js';

/* Shared real-time uniforms synced every frame across terrain, foliage & grass! */
export const SHARED_UNI = {
  uTime: { value: 0 },
  uSunDir: { value: new THREE.Vector3(0.45, 0.54, -0.71).normalize() },
  uSunCol: { value: new THREE.Color(0xfff2cf) },
  uShadowTint: { value: new THREE.Color(0x5d79b0) },
  uCloudScale: { value: 0.0115 },
  uCloudSpeed: { value: new THREE.Vector2(0.014, 0.008) },
  uPlayerPos: { value: new THREE.Vector3(0, 7, 44) },
};

/* ===== 1. GENSHIN / BOTW TERRAIN SHADER (Triplanar Strata + Rolling Cloud Shadows + Cool Shadows) ===== */
export function createGenshinTerrainMat(tex) {
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: tex.grassDetail,
    normalMap: tex.grassNormal,
    normalScale: new THREE.Vector2(0.32, 0.32),
    roughness: 0.96,
    metalness: 0.0,
    envMapIntensity: 0.06,
  });

  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = SHARED_UNI.uTime;
    sh.uniforms.uSunDir = SHARED_UNI.uSunDir;
    sh.uniforms.uShadowTint = SHARED_UNI.uShadowTint;
    sh.uniforms.uCloudScale = SHARED_UNI.uCloudScale;
    sh.uniforms.uCloudSpeed = SHARED_UNI.uCloudSpeed;

    sh.vertexShader =
      `varying vec3 vWPos;\nvarying vec3 vWNrm;\n` +
      sh.vertexShader.replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
         vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
         vWNrm = normalize(mat3(modelMatrix) * objectNormal);`
      );

    sh.fragmentShader =
      `uniform float uTime, uCloudScale;\nuniform vec3 uSunDir, uShadowTint;\nuniform vec2 uCloudSpeed;\nvarying vec3 vWPos;\nvarying vec3 vWNrm;\n` +
      `float shHash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }\n` +
      `float shNoise(vec2 p){ vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.0-2.0*f); return mix(mix(shHash(i),shHash(i+vec2(1,0)),u.x), mix(shHash(i+vec2(0,1)),shHash(i+vec2(1,1)),u.x), u.y); }\n` +
      `float shFbm(vec2 p){ float v=0.0, a=0.5; for(int i=0;i<3;i++){ v+=a*shNoise(p); p*=2.05; a*=0.5; } return v; }\n` +
      sh.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
         // Macro painterly meadow patches so hills glow with sunlit gold-lime & cool emerald waves!
         float macro = shFbm(vWPos.xz * 0.028);
         float detail = shFbm(vWPos.xz * 0.16);
         float upness = smoothstep(0.62, 0.90, vWNrm.y);
         // Grass sunlit golden variation on flat sunlit meadows
         vec3 meadowWarm = vec3(1.14, 1.12, 0.78);
         vec3 meadowCool = vec3(0.76, 0.96, 0.86);
         diffuseColor.rgb *= mix(vec3(1.0), mix(meadowCool, meadowWarm, smoothstep(0.28, 0.74, macro)), upness * 0.72);
         // Crisp horizontal cliff strata & painterly rock grain on slopes (zero muddy stretched grey!)
         float cliffMask = 1.0 - smoothstep(0.66, 0.88, vWNrm.y);
         if (cliffMask > 0.02) {
           float strata = sin(vWPos.y * 1.45 + shFbm(vWPos.xz * 0.06) * 4.5) * 0.5 + 0.5;
           float rockCrack = smoothstep(0.35, 0.72, shFbm(vec2(vWPos.x + vWPos.z, vWPos.y * 2.1) * 0.24));
           float band = mix(0.78, 1.14, strata) * mix(0.84, 1.08, rockCrack);
           diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(band * 1.02, band * 0.98, band * 0.92), cliffMask * 0.82);
         }
         diffuseColor.rgb *= mix(0.92, 1.06, detail);`
      ).replace(
        '#include <dithering_fragment>',
        `
         // Rolling animated anime cloud shadows sweeping across meadows & mountains!
         float cUv = shFbm(vWPos.xz * uCloudScale + uCloudSpeed * uTime);
         float cloudShade = smoothstep(0.42, 0.66, cUv);
         gl_FragColor.rgb *= mix(vec3(1.0), mix(vec3(0.72, 0.80, 0.96), vec3(1.0), 0.15), cloudShade * 0.55);
         // Soft dreamy aerial perspective haze tinting distant hills cerulean-aqua
         float camDist = length(vWPos - cameraPosition);
         float heightGlow = smoothstep(2.0, 26.0, vWPos.y) * 0.28;
         float aerial = smoothstep(55.0, 250.0, camDist);
         gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.68, 0.86, 0.98) + vec3(0.08, 0.06, 0.02) * heightGlow, aerial * 0.52);
         #include <dithering_fragment>`
      );
  };
  return mat;
}

/* ===== 2. DENSE 24,000-BLADE WIND-SWAYING GHIBLI GRASS SEA (1 DRAW CALL, WRAPS INFINITELY AROUND PLAYER!) ===== */
export function createWindGrassField(scene, worldSize, waterY, getHeight, getZone, onRoad, cityInfo) {
  const res = 256;
  const data = new Uint8Array(res * res * 4);
  const half = worldSize / 2;
  let minH = 999, maxH = -999;
  const rawH = new Float32Array(res * res);

  for (let py = 0; py < res; py++) for (let px = 0; px < res; px++) {
    const x = (px / (res - 1)) * worldSize - half;
    const z = (py / (res - 1)) * worldSize - half;
    const h = getHeight(x, z);
    rawH[py * res + px] = h;
    if (h < minH) minH = h;
    if (h > maxH) maxH = h;
  }
  const span = Math.max(0.001, maxH - minH);

  for (let py = 0; py < res; py++) for (let px = 0; px < res; px++) {
    const x = (px / (res - 1)) * worldSize - half;
    const z = (py / (res - 1)) * worldSize - half;
    const h = rawH[py * res + px];
    const zn = getZone(x, z);
    const inCity = Math.hypot(x - cityInfo.x, z - cityInfo.z) < cityInfo.r + 3;
    // Estimate slope to avoid awkward floating grass on vertical cliffs
    const hx = rawH[py * res + Math.min(res - 1, px + 1)] - rawH[py * res + Math.max(0, px - 1)];
    const hz = rawH[Math.min(res - 1, py + 1) * res + px] - rawH[Math.max(0, py - 1) * res + px];
    const slope = Math.hypot(hx, hz) / (2 * worldSize / res);

    const ok = h > waterY + 0.72 && !inCity && !onRoad(x, z) && zn !== 1 && zn !== 4 && zn !== 5 && slope < 0.78;
    const i = (py * res + px) * 4;
    // R = normalized terrain height, G = biome tint (0=meadow emerald, 1=crag gold), B = grass density mask, A = 255
    data[i] = Math.floor(clamp((h - minH) / span, 0, 1) * 255);
    data[i + 1] = zn === 3 ? 255 : (zn === 2 ? 70 : 0);
    data[i + 2] = ok ? 255 : 0;
    data[i + 3] = 255;
  }
  const infoTex = new THREE.DataTexture(data, res, res, THREE.RGBAFormat);
  infoTex.minFilter = THREE.LinearFilter;
  infoTex.magFilter = THREE.LinearFilter;
  infoTex.wrapS = infoTex.wrapT = THREE.ClampToEdgeWrapping;
  infoTex.needsUpdate = true;

  // Build 1 lush 3-segment curved tapering grass blade (7 verts, 5 tris)
  const baseGeo = new THREE.BufferGeometry();
  const verts = new Float32Array([
    -0.082, 0.00, 0.00,   0.082, 0.00, 0.00,
    -0.064, 0.28, 0.02,   0.064, 0.28, 0.02,
    -0.038, 0.56, 0.05,   0.038, 0.56, 0.05,
     0.000, 0.82, 0.11,
  ]);
  const vH = new Float32Array([0, 0, 0.34, 0.34, 0.68, 0.68, 1.0]);
  const idx = [0, 1, 2, 1, 3, 2, 2, 3, 4, 3, 5, 4, 4, 5, 6];
  baseGeo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  baseGeo.setAttribute('aBladeH', new THREE.BufferAttribute(vH, 1));
  baseGeo.setIndex(idx);

  const COUNT = 26000;
  const PATCH = 78.0;
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = baseGeo.index;
  geo.attributes.position = baseGeo.attributes.position;
  geo.attributes.aBladeH = baseGeo.attributes.aBladeH;
  geo.instanceCount = COUNT;

  const offXZ = new Float32Array(COUNT * 2);
  const randAttr = new Float32Array(COUNT * 3); // yaw, heightScale, phase
  for (let i = 0; i < COUNT; i++) {
    offXZ[i * 2] = Math.random() * PATCH;
    offXZ[i * 2 + 1] = Math.random() * PATCH;
    randAttr[i * 3] = Math.random() * TAU;
    randAttr[i * 3 + 1] = 0.56 + Math.pow(Math.random(), 0.7) * 0.62;
    randAttr[i * 3 + 2] = Math.random() * 100.0;
  }
  geo.setAttribute('aOff', new THREE.InstancedBufferAttribute(offXZ, 2));
  geo.setAttribute('aRand', new THREE.InstancedBufferAttribute(randAttr, 3));

  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      uTime: SHARED_UNI.uTime,
      uSunDir: SHARED_UNI.uSunDir,
      uSunCol: SHARED_UNI.uSunCol,
      uPlayerPos: SHARED_UNI.uPlayerPos,
      uInfoTex: { value: infoTex },
      uWorldSize: { value: worldSize },
      uMinH: { value: minH },
      uSpanH: { value: span },
      uPatch: { value: PATCH },
      uCloudScale: SHARED_UNI.uCloudScale,
      uCloudSpeed: SHARED_UNI.uCloudSpeed,
      uFogCol: { value: new THREE.Color(0xc4e7ff) },
      uFogD: { value: 0.0026 },
    },
    vertexShader: `
      attribute float aBladeH;
      attribute vec2 aOff;
      attribute vec3 aRand;
      uniform float uTime, uWorldSize, uMinH, uSpanH, uPatch, uCloudScale;
      uniform vec3 uPlayerPos;
      uniform vec2 uCloudSpeed;
      uniform sampler2D uInfoTex;
      varying float vH, vBiome, vTint, vDist, vCloud;
      varying vec3 vWP;

      float gHash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float gNoise(vec2 p){ vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.0-2.0*f); return mix(mix(gHash(i),gHash(i+vec2(1,0)),u.x), mix(gHash(i+vec2(0,1)),gHash(i+vec2(1,1)),u.x), u.y); }

      void main() {
        // Infinite torus-wrapping carpet centered right on the player!
        vec2 halfP = vec2(uPatch * 0.5);
        vec2 wpXZ = mod(aOff - uPlayerPos.xz + halfP, uPatch) - halfP + uPlayerPos.xz;
        // Deterministic pseudo-random jitter from wrapped grid cell so blades don't visibly teleport
        vec2 mapUv = (wpXZ + uWorldSize * 0.5) / uWorldSize;
        vec4 info = texture2D(uInfoTex, clamp(mapUv, 0.0, 1.0));
        float distP = length(wpXZ - uPlayerPos.xz);
        float edgeFade = 1.0 - smoothstep(uPatch * 0.34, uPatch * 0.49, distP);
        float mask = step(0.45, info.b) * edgeFade;
        float wy = uMinH + info.r * uSpanH - 0.04;

        float yaw = aRand.x;
        float hScale = aRand.y * mask * (0.82 + 0.38 * sin(wpXZ.x * 0.14 + wpXZ.y * 0.12));
        float c = cos(yaw), s = sin(yaw);
        vec3 lp = vec3(position.x * c - position.z * s, position.y * hScale, position.x * s + position.z * c);

        // Sweeping Ghibli wind gust waves across the valley!
        float gust = sin(wpXZ.x * 0.11 + wpXZ.y * 0.08 + uTime * 2.1 + aRand.z * 0.02) * 0.5 + 0.5;
        float flutter = sin(uTime * 3.8 + aRand.z + wpXZ.x * 0.9) * 0.12;
        float bend = (gust * 0.42 + 0.10 + flutter) * (aBladeH * aBladeH) * mask;
        lp.x += bend * 0.85;
        lp.z += bend * 0.55;
        lp.y -= bend * 0.22;

        // Interactive push-away when player walks through the grass!
        vec2 toP = wpXZ - uPlayerPos.xz;
        float pd = length(toP);
        if (pd < 1.85 && pd > 0.001 && mask > 0.01) {
          float push = (1.0 - smoothstep(0.0, 1.85, pd)) * aBladeH * 0.72;
          lp.xz += (toP / pd) * push;
          lp.y -= push * 0.32;
        }

        vec3 wp = vec3(wpXZ.x, wy, wpXZ.y) + lp;
        vWP = wp;
        vH = aBladeH;
        vBiome = info.g;
        vTint = gNoise(wpXZ * 0.045);
        vCloud = smoothstep(0.42, 0.66, gNoise(wpXZ * uCloudScale + uCloudSpeed * uTime));
        vDist = length(wp - cameraPosition);
        gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uSunDir, uSunCol, uFogCol;
      uniform float uFogD;
      varying float vH, vBiome, vTint, vDist, vCloud;
      varying vec3 vWP;

      void main() {
        // Velvety emerald-teal shadow roots -> vibrant spring meadow mid -> lush lime sunlit tips!
        vec3 mRoot = vec3(0.06, 0.24, 0.11);
        vec3 mMid  = vec3(0.16, 0.50, 0.16);
        vec3 mTip  = vec3(0.52, 0.78, 0.23);

        vec3 cRoot = vec3(0.36, 0.22, 0.08);
        vec3 cMid  = vec3(0.72, 0.50, 0.15);
        vec3 cTip  = vec3(0.96, 0.80, 0.30);

        vec3 gCol = mix(mRoot, mMid, smoothstep(0.0, 0.52, vH));
        gCol = mix(gCol, mTip, smoothstep(0.45, 1.0, vH));
        // Sunlit warm golden clearings patch variation
        gCol = mix(gCol, gCol * vec3(1.14, 1.08, 0.74), vTint * 0.42);

        vec3 aCol = mix(cRoot, cMid, smoothstep(0.0, 0.52, vH));
        aCol = mix(aCol, cTip, smoothstep(0.45, 1.0, vH));

        vec3 col = mix(gCol, aCol, smoothstep(0.2, 0.9, vBiome));

        // Subtle subsurface sunlit rim shimmer looking toward the sun!
        vec3 V = normalize(cameraPosition - vWP);
        float sss = pow(max(dot(V, -normalize(uSunDir)), 0.0), 3.0) * vH;
        col += uSunCol * sss * 0.18;

        // Match terrain rolling cloud shadows seamlessly!
        col *= mix(vec3(1.0), vec3(0.68, 0.78, 0.96), vCloud * 0.52);

        // Distance aerial fog
        float fogF = 1.0 - exp(-pow(vDist * uFogD, 2.0));
        col = mix(col, uFogCol, clamp(fogF, 0.0, 1.0));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false; // Wrapping grass follows camera infinitely!
  mesh.receiveShadow = false;
  scene.add(mesh);

  return {
    mesh,
    setFog(col, density) { mat.uniforms.uFogCol.value.copy(col); mat.uniforms.uFogD.value = density; },
    setVisible(v) { mesh.visible = v; },
  };
}

/* ===== 3. GHIBLI / GENSHIN TREE FOLIAGE SHADER (Outward Normals + Backlit SSS + Wind Ripple!) ===== */
export function createGhibliFoliageMat(texMap, tintHex, opts = {}) {
  const m = new THREE.MeshStandardMaterial({
    color: tintHex,
    map: texMap,
    alphaTest: opts.alphaTest ?? 0.38,
    side: THREE.DoubleSide,
    roughness: 0.92,
    metalness: 0.0,
    envMapIntensity: 0.08,
  });
  const sssCol = new THREE.Color(opts.sss ?? 0xe8ff8a);
  const shCol = new THREE.Color(opts.shadow ?? 0x426e68);
  const swayAmp = opts.sway ?? 0.14;

  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = SHARED_UNI.uTime;
    sh.uniforms.uSunDir = SHARED_UNI.uSunDir;
    sh.uniforms.uSssCol = { value: sssCol };
    sh.uniforms.uShCol = { value: shCol };
    sh.uniforms.uSway = { value: swayAmp };
    sh.uniforms.uCloudScale = SHARED_UNI.uCloudScale;
    sh.uniforms.uCloudSpeed = SHARED_UNI.uCloudSpeed;

    sh.vertexShader =
      `uniform float uTime, uSway;\nvarying vec3 vWP;\nvarying float vCardTop;\n` +
      sh.vertexShader
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
           vec4 wTmp = modelMatrix * vec4(transformed, 1.0);
           float breeze = sin(uTime * 1.9 + wTmp.x * 0.45 + wTmp.z * 0.35 + transformed.y * 0.8);
           transformed.x += breeze * uSway * (0.4 + uv.y * 0.6);
           transformed.z += cos(uTime * 1.4 + wTmp.z * 0.4) * uSway * 0.5;
           vCardTop = uv.y;`
        )
        .replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>
           vWP = (modelMatrix * vec4(transformed, 1.0)).xyz;`
        );

    sh.fragmentShader =
      `uniform float uTime, uCloudScale;\nuniform vec3 uSunDir, uSssCol, uShCol;\nuniform vec2 uCloudSpeed;\nvarying vec3 vWP;\nvarying float vCardTop;\n` +
      `float fHash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }\n` +
      `float fNoise(vec2 p){ vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.0-2.0*f); return mix(mix(fHash(i),fHash(i+vec2(1,0)),u.x), mix(fHash(i+vec2(0,1)),fHash(i+vec2(1,1)),u.x), u.y); }\n` +
      sh.fragmentShader.replace(
        '#include <dithering_fragment>',
        `
         // Warm sunlit top crown vs cool dreamy teal lower canopy shade
         vec3 V = normalize(cameraPosition - vWP);
         float sunWrap = clamp(vCardTop * 0.72 + 0.28, 0.0, 1.0);
         gl_FragColor.rgb = mix(gl_FragColor.rgb * uShCol * 1.38, gl_FragColor.rgb * 1.18, smoothstep(0.18, 0.86, sunWrap));
         // Subsurface backlit sun translucency glowing softly through leaf edges!
         float sss = pow(max(dot(V, -normalize(uSunDir)), 0.0), 2.5) * smoothstep(0.25, 1.0, vCardTop);
         gl_FragColor.rgb += uSssCol * sss * 0.26;
         float clSh = smoothstep(0.42, 0.66, fNoise(vWP.xz * uCloudScale + uCloudSpeed * uTime));
         gl_FragColor.rgb *= mix(vec3(1.0), vec3(0.76, 0.84, 0.98), clSh * 0.35);
         #include <dithering_fragment>`
      );
  };
  return m;
}

/* ===== 4. POST-PROCESSING COLOR GRADING PASS (Anime Vibrance + Warm/Cool Split-Tone + Sun Sheen!) ===== */
export function createAnimeGradingPass() {
  return new ShaderPass({
    uniforms: {
      tDiffuse: { value: null },
      uSat: { value: 1.18 },
      uContrast: { value: 1.06 },
      uVignette: { value: 0.20 },
    },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform sampler2D tDiffuse;
      uniform float uSat, uContrast, uVignette;
      varying vec2 vUv;
      void main() {
        vec3 col = texture2D(tDiffuse, vUv).rgb;
        // Smooth filmic contrast boost without crushing HDR sun highlights
        vec3 base = max(col, vec3(0.0));
        col = mix(base, pow(base + 0.0001, vec3(uContrast)), 0.85);
        // Dreamy Genshin split-toning: whisper of cool azure in shadows, warm cream in highlights
        float lum = dot(col, vec3(0.299, 0.587, 0.114));
        col += mix(vec3(-0.012, 0.005, 0.026), vec3(0.024, 0.015, -0.010), smoothstep(0.16, 0.82, lum)) * 0.6;
        // Vibrance/saturation lift
        col = mix(vec3(lum), col, uSat);
        // Soft cinematic edge vignette
        vec2 uvC = vUv * 2.0 - 1.0;
        float vig = 1.0 - smoothstep(0.72, 1.62, dot(uvC, uvC)) * uVignette;
        gl_FragColor = vec4(max(col * vig, vec3(0.0)), 1.0);
      }
    `,
  });
}
