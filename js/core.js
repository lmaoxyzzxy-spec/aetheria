'use strict';
export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };
export const angDiff = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
export const lerpAngle = (a, b, t) => a + angDiff(a, b) * clamp(t, 0, 1);
export const rand = (a = 0, b = 1) => a + Math.random() * (b - a);
export const randi = (a, b) => Math.floor(rand(a, b + 1));
export const pick = (arr) => arr[(Math.random() * arr.length) | 0];
export const $ = (sel, root = document) => root.querySelector(sel);
export const el = (tag, cls = '', html = '') => { const n = document.createElement(tag); if (cls) n.className = cls; if (html) n.innerHTML = html; return n; };
export const ico = (id, cls = '') => `<svg class="ic ${cls}"><use href="#i-${id}"/></svg>`;

export function hash2(x, y, seed = 1) {
  let h = Math.imul(Math.floor(x) | 0, 374761393) + Math.imul(Math.floor(y) | 0, 668265263) + Math.imul(seed | 0, 1442695041);
  h = (h ^ (h >>> 13)) >>> 0;
  h = Math.imul(h, 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export function vnoise(x, y, seed = 1) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  return lerp(lerp(hash2(xi, yi, seed), hash2(xi + 1, yi, seed), u), lerp(hash2(xi, yi + 1, seed), hash2(xi + 1, yi + 1, seed), u), v);
}
export function fbm(x, y, seed = 1, oct = 4) {
  let val = 0, amp = 0.5, freq = 1, norm = 0;
  for (let i = 0; i < oct; i++) { val += vnoise(x * freq, y * freq, seed + i * 17) * amp; norm += amp; amp *= 0.5; freq *= 2.02; }
  return val / norm;
}
export function mulberry32(a) {
  return function () { let t = (a += 0x6d2b79f5); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function sampleWind(x, z, t) {
  const s = Math.sin(x * 0.04 + t * 0.8) + Math.cos(z * 0.035 - t * 0.6);
  return { x: 1.8 + s * 1.1, z: 0.7 + Math.sin(t * 0.5 + x * 0.02) * 0.9 };
}
