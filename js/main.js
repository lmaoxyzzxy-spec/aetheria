'use strict';
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { TAU, clamp, lerp, lerpAngle, rand, pick, $, el } from './core.js';
import { ELEMENTS, HERO_DEFS, ZONES, WEAPON_POOL, ARTIFACT_SLOTS, ART_SETS, ITEMS, COOK_RECIPES, ENEMY_DEFS, QUESTS } from './data.js';
import { SFX } from './audio.js';
import { createAnimeTextures, createAnimeSky } from './toon.js';
import { buildOpenWorld, getHeight, getWalkHeight, getZone, revealArea, STATUE, CITY, VOID, WATER_Y } from './world.js';
import { createAnimeHero, animateAnimeHero, createNpcModel, createEnemyModel, animateEnemy } from './models.js';
import { resolveElementalReaction } from './combat.js';
import { createUI } from './ui.js';

const G = {
  state: 'loading', t: 0, clockMode: 'day', clockTime: 0.25, quality: 'high', showFps: false,
  ar: 1, arXp: 0, primo: 1600, mora: 1500, orbsTaken: 0, pity4: 0, pity5: 0, totalWishes: 0,
  maxStam: 100, stam: 100, atkBuffT: 0, kills: 0,
  party: [], activeIdx: 0, weapons: [], bag: { sweet_flower: 4, mint: 3, sunset_fruit: 2, roast_fowl: 2 },
  qDone: {}, flags: {}, boss: null, enemies: [], projs: [], parts: [], fx: [], texts: [],
  p: { x: 0, y: 7, z: 44, vx: 0, vy: 0, vz: 0, yaw: Math.PI, grounded: true, gliding: false, climbing: false, swimming: false, atkAnim: 0, spin: 0, atkCd: 0, invuln: 0 },
  interact: null, shake: 0, zoneId: -1,
};

let renderer, scene, camera, composer, bloomPass, sky, sunLight, hemiLight, tex, world;
let heroMeshes = [], npcMeshes = [];
let camYaw = 0.0, camPitch = 0.34, camDist = 11.5, camFocus = new THREE.Vector3(0, 8, 44);
const keys = {}, mouse = { down: false, orbit: false, lastX: 0, lastY: 0 }, joy = { x: 0, y: 0 };

function initParty() {
  G.weapons = [
    { ...WEAPON_POOL.find((w) => w.id === 'w_iron_3') },
    { ...WEAPON_POOL.find((w) => w.id === 'w_old_clay_3') },
    { ...WEAPON_POOL.find((w) => w.id === 'w_hunter_3') },
    { ...WEAPON_POOL.find((w) => w.id === 'w_app_3') },
  ];
  G.party = HERO_DEFS.map((d, i) => ({
    id: d.id, lvl: 1, hp: d.baseHp, maxHp: d.baseHp, atk: d.baseAtk, def: d.baseDef, crit: 0.12,
    energy: d.qCost, eCd: 0, qCd: 0, constel: 0, weapon: G.weapons[i], arts: {},
  }));
  G.party.forEach(recalcHero);
  heroMeshes.forEach((m) => scene.remove(m.root));
  heroMeshes = HERO_DEFS.map((d) => { const m = createAnimeHero(d.id); m.root.visible = false; scene.add(m.root); return m; });
  heroMeshes[0].root.visible = true;
}

function recalcHero(h) {
  const def = HERO_DEFS.find((d) => d.id === h.id);
  const lvScale = 1 + (h.lvl - 1) * 0.14 + (h.constel || 0) * 0.12;
  let aHp = 0, aAtk = 0, aCrit = 0;
  Object.values(h.arts || {}).forEach((a) => {
    if (a.stat === 'hp') aHp += a.val;
    if (a.stat === 'atk') aAtk += a.val;
    if (a.stat === 'crit') aCrit += a.val / 100;
  });
  h.maxHp = Math.round(def.baseHp * lvScale + aHp);
  h.atk = Math.round(def.baseAtk * lvScale + (h.weapon ? h.weapon.atk : 0) + aAtk);
  h.def = Math.round(def.baseDef * lvScale);
  h.crit = clamp(0.12 + (h.weapon ? h.weapon.crit : 0) + aCrit, 0.05, 0.85);
  h.hp = Math.min(h.hp, h.maxHp);
}

function addArXp(n) {
  G.arXp += n;
  while (G.arXp >= 180 + G.ar * 60) {
    G.arXp -= 180 + G.ar * 60; G.ar++; G.primo += 160;
    UI.toast(`Hạng Mạo Hiểm tăng lên <b>AR ${G.ar}</b>! +160 Nguyên Thạch`, 'gold');
    SFX.play('chest');
  }
  checkQuests();
}

function questProg(id) {
  if (id === 'q_statue') return G.flags.statue ? 1 : 0;
  if (id === 'q_city') return world.waypoints.find((w) => w.id === 'wp_city')?.unlocked ? 1 : 0;
  if (id === 'q_orbs') return Math.min(5, G.orbsTaken);
  if (id === 'q_camps') return Math.min(8, G.kills);
  if (id === 'q_crag') return world.waypoints.find((w) => w.id === 'wp_crag')?.unlocked ? 1 : 0;
  if (id === 'q_snow') return world.waypoints.find((w) => w.id === 'wp_snow')?.unlocked ? 1 : 0;
  if (id === 'q_boss') return G.flags.bossDead ? 1 : 0;
  return 0;
}
function checkQuests() {
  QUESTS.forEach((q) => {
    if (G.qDone[q.id]) return;
    if (questProg(q.id) >= q.goal) {
      G.qDone[q.id] = true; G.primo += q.primo; G.mora += q.mora;
      UI.toast(`Hoàn thành: <b>${q.name}</b> (+${q.primo}★, +${q.mora} Mora)`, 'gold');
      SFX.play('chest'); addArXp(q.ar); saveGame();
    }
  });
}

function switchHero(idx) {
  if (idx === G.activeIdx || !G.party[idx] || G.party[idx].hp <= 0) return;
  heroMeshes[G.activeIdx].root.visible = false;
  G.activeIdx = idx;
  const hm = heroMeshes[idx]; hm.root.visible = true;
  hm.root.position.set(G.p.x, G.p.y, G.p.z); hm.root.rotation.y = G.p.yaw;
  burst(G.p.x, G.p.y + 1.2, G.p.z, ELEMENTS[HERO_DEFS[idx].el].hex, 16, 4.5);
  SFX.play('switch');
}

function levelUpHero(idx) {
  const h = G.party[idx], cost = 600 + h.lvl * 220;
  if (G.mora < cost || h.lvl >= 60) return;
  G.mora -= cost; h.lvl++; recalcHero(h); h.hp = h.maxHp;
  UI.toast(`${HERO_DEFS[idx].name} lên Cấp ${h.lvl}!`, 'good'); SFX.play('heal'); saveGame();
}
function equipWeapon(idx, wp) {
  const h = G.party[idx]; h.weapon = wp; recalcHero(h); SFX.play('ui'); saveGame();
}
function cookItem(id) {
  const r = COOK_RECIPES.find((x) => x.id === id); if (!r) return;
  if (!Object.entries(r.mats).every(([k, n]) => (G.bag[k] || 0) >= n)) return;
  Object.entries(r.mats).forEach(([k, n]) => (G.bag[k] -= n));
  G.bag[id] = (G.bag[id] || 0) + 1;
  UI.toast(`Nấu thành công <b>${ITEMS[id].name}</b>!`, 'good'); SFX.play('cook'); saveGame();
}
function useFood(id) {
  const d = ITEMS[id]; if (!d || !d.food || !(G.bag[id] > 0)) return;
  G.bag[id]--;
  const h = G.party[G.activeIdx];
  if (d.heal) { h.hp = Math.min(h.maxHp, h.hp + h.maxHp * d.heal); UI.toast(`Hồi HP cho ${HERO_DEFS[G.activeIdx].name}!`, 'good'); }
  if (d.stam) G.stam = Math.min(G.maxStam, G.stam + d.stam);
  if (d.atkBuff) { G.atkBuffT = 30; UI.toast('+28% ATK toàn đội trong 30s!', 'rare'); }
  SFX.play('heal'); saveGame();
}

function doWish(count) {
  const cost = count * 160; if (G.primo < cost) return null;
  G.primo -= cost; const out = [];
  for (let i = 0; i < count; i++) {
    G.totalWishes++; G.pity4++; G.pity5++;
    let star = 3;
    if (G.pity5 >= 30 || Math.random() < 0.04) { star = 5; G.pity5 = 0; G.pity4 = 0; }
    else if (G.pity4 >= 10 || Math.random() < 0.16) { star = 4; G.pity4 = 0; }
    if (star === 5 && Math.random() < 0.45) {
      const idx = (Math.random() * 4) | 0; G.party[idx].constel++; recalcHero(G.party[idx]);
      out.push({ star: 5, name: `${HERO_DEFS[idx].name} (C${G.party[idx].constel})`, kind: 'Cung Mệnh Nhân Vật', icon: HERO_DEFS[idx].el });
    } else {
      const pool = WEAPON_POOL.filter((w) => w.star === star);
      const w = { ...pick(pool) }; G.weapons.push(w);
      out.push({ star, name: w.name, kind: `Vũ khí ${star}★`, icon: w.type });
    }
  }
  saveGame(); return out;
}

function teleportTo(wpId) {
  const wp = world.waypoints.find((w) => w.id === wpId); if (!wp || !wp.unlocked) return;
  G.p.x = wp.x + 2.2; G.p.z = wp.z + 2.2; G.p.y = Math.max(getWalkHeight(G.p.x, G.p.z), wp.y);
  G.p.vx = G.p.vy = G.p.vz = 0; G.p.gliding = false; G.p.climbing = false;
  camFocus.set(G.p.x, G.p.y + 1.5, G.p.z);
  revealArea(world, G.p.x, G.p.z, 52);
  burst(G.p.x, G.p.y + 1.2, G.p.z, 0x7df7ff, 28, 6.5);
  UI.toast(`Đã dịch chuyển tới <b>${wp.name}</b>`, 'good'); SFX.play('teleport');
}

/* ----- VFX & World Damage Numbers ----- */
const pGeo = new THREE.OctahedronGeometry(0.18, 0);
function burst(x, y, z, colorHex, n = 14, spd = 5) {
  for (let i = 0; i < n && G.parts.length < 180; i++) {
    const m = new THREE.Mesh(pGeo, new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 1 }));
    m.position.set(x, y, z); scene.add(m);
    const a = rand(0, TAU), sp = rand(0.3, 1) * spd;
    G.parts.push({ mesh: m, vx: Math.cos(a) * sp, vy: rand(1.5, spd), vz: Math.sin(a) * sp, life: rand(0.35, 0.72), max: 0.72 });
  }
}
function addRing(x, y, z, maxR, dur, hex) {
  const m = new THREE.Mesh(new THREE.RingGeometry(0.7, 1.0, 32), new THREE.MeshBasicMaterial({ color: hex, side: THREE.DoubleSide, transparent: true, opacity: 0.9, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, y + 0.18, z); scene.add(m);
  G.fx.push({ mesh: m, maxR, t: 0, dur, kind: 'ring' });
}
function addPillar(x, y, z, r, h, dur, hex) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.6, r, h, 16, 1, true), new THREE.MeshBasicMaterial({ color: hex, side: THREE.DoubleSide, transparent: true, opacity: 0.75, depthWrite: false }));
  m.position.set(x, y + h / 2, z); scene.add(m);
  G.fx.push({ mesh: m, t: 0, dur, kind: 'pillar' });
}
function addFloat(x, y, z, txt, color, cls = '') {
  const n = el('div', 'w-dmg ' + cls, txt); n.style.color = color;
  $('#world-ui').appendChild(n);
  G.texts.push({ x, y, z, vy: 2.2, life: 0.95, max: 0.95, node: n });
}

/* ----- Spawning & Combat + Elemental Reactions ----- */
function spawnEnemies() {
  G.enemies.forEach((e) => { scene.remove(e.model.root); e.hpNode?.remove(); });
  G.enemies = []; G.boss = null;
  world.spawns.forEach((sp) => {
    const d = ENEMY_DEFS[sp.type];
    const y = getHeight(sp.x, sp.z);
    const model = createEnemyModel(sp.type, d.el);
    model.root.position.set(sp.x, y, sp.z); scene.add(model.root);
    const hpNode = el('div', 'w-hp', `<div class="w-aura"></div><div class="w-lvl">C.${d.lvl}</div><div class="wb"><i></i></div>` + (d.shield ? '<div class="wsh"><i style="background:#7ce6ff"></i></div>' : ''));
    hpNode.style.display = 'none'; $('#world-ui').appendChild(hpNode);
    const e = {
      type: sp.type, name: d.name, campId: sp.campId, x: sp.x, y, z: sp.z, hx: sp.x, hz: sp.z, vx: 0, vz: 0,
      hp: d.hp, maxHp: d.hp, atk: d.atk, lvl: d.lvl, r: d.r, el: d.el, aura: d.el || null, auraT: d.el ? 999 : 0,
      shield: d.shield || 0, maxShield: d.shield || 0, shieldEl: d.shieldEl || null, ranged: !!d.ranged,
      frozen: 0, defShred: 0, state: 'idle', cd: rand(1.0, 2.2), seed: rand(0, 10), dead: false, model, hpNode,
    };
    if (d.boss) G.boss = e;
    G.enemies.push(e);
  });
}

function damageEnemy(e, rawDmg, elType, kb = 4, sx = G.p.x, sz = G.p.z) {
  if (!e || e.dead) return;
  const ah = G.party[G.activeIdx];
  const buff = G.atkBuffT > 0 ? 1.28 : 1;
  const crit = Math.random() < ah.crit;
  let dmg = rawDmg * buff * (crit ? 1.75 : 1) * (e.defShred > 0 ? 1.35 : 1);

  if (e.shield > 0) {
    const shMult = (elType === 'pyro' && e.shieldEl === 'cryo') ? 2.5 : (elType ? 1.2 : 0.4);
    e.shield = Math.max(0, e.shield - dmg * shMult);
    addFloat(e.x, e.y + 2.2, e.z, 'KHIÊN', '#8ae8ff');
    if (e.shield === 0) { UI.toast('Đã phá vỡ Khiên Nguyên Tố!', 'good'); burst(e.x, e.y + 1.4, e.z, 0x7ce6ff, 22, 6); }
    return;
  }

  const react = resolveElementalReaction(e, elType, dmg, {
    aoeDamage: (ax, az, r, d, el2, k) => G.enemies.forEach((o) => { if (o !== e && !o.dead && Math.hypot(o.x - ax, o.z - az) < r) damageEnemy(o, d, el2, k, ax, az); }),
    aoeBurst: (ax, ay, az, hex, n, r) => { burst(ax, ay, az, hex, n, 7); addRing(ax, ay - 1, az, r, 0.45, hex); },
    shake: (s) => (G.shake = Math.max(G.shake, s)),
  });
  dmg = react.dmg;
  e.hp -= dmg;
  const color = react.reaction ? react.color : (elType ? ELEMENTS[elType].color : '#ffffff');
  addFloat(e.x + rand(-0.4, 0.4), e.y + (e.type === 'boss' ? 5.5 : 2.1), e.z, `${dmg}`, color, crit ? 'crit' : '');
  if (react.reaction) { addFloat(e.x, e.y + 2.8, e.z, react.reaction, react.color, 'react'); UI.showReaction(react.reaction, react.color); }
  const dx = e.x - sx, dz = e.z - sz, d = Math.hypot(dx, dz) || 1;
  if (e.type !== 'boss') { e.vx += (dx / d) * kb; e.vz += (dz / d) * kb; }
  G.party.forEach((m, i) => (m.energy = Math.min(HERO_DEFS[i].qCost, m.energy + (i === G.activeIdx ? 7 : 3))));
  SFX.play('hit');

  if (e.hp <= 0) {
    e.dead = true; scene.remove(e.model.root); e.hpNode?.remove();
    burst(e.x, e.y + 1.2, e.z, e.el ? ELEMENTS[e.el].hex : 0xffe082, 22, 6);
    const ed = ENEMY_DEFS[e.type]; G.mora += ed.mora; G.kills++; addArXp(ed.ar);
    if (ed.drops) ed.drops.forEach((it) => (G.bag[it] = (G.bag[it] || 0) + 1));
    if (e.campId) {
      world.campGroups[e.campId] = Math.max(0, (world.campGroups[e.campId] || 1) - 1);
      if (world.campGroups[e.campId] === 0) {
        const ch = world.chests.find((c) => c.campId === e.campId);
        if (ch && ch.sealed) { ch.sealed = false; if (ch.seal) ch.seal.visible = false; UI.toast('Phong ấn Rương Báu đã mở!', 'gold'); SFX.play('orb'); }
      }
    }
    if (e.type === 'boss') {
      G.flags.bossDead = true; G.primo += 640; UI.toast('Hạ gục Cổ Long Dvalos! +640 Nguyên Thạch', 'gold'); SFX.play('wish5');
    }
    checkQuests(); saveGame();
  }
}

function aoePlayer(x, z, r, dmg, elType, kb = 8) {
  G.enemies.forEach((e) => { if (!e.dead && Math.hypot(e.x - x, e.z - z) < r + e.r) damageEnemy(e, dmg, elType, kb, x, z); });
}

function fireProj(x, y, z, vx, vy, vz, dmg, elType, owner = 'p', life = 2.6) {
  const col = elType ? ELEMENTS[elType].hex : 0xfff0a0;
  const m = new THREE.Mesh(new THREE.SphereGeometry(owner === 'p' ? 0.28 : 0.36, 8, 8), new THREE.MeshBasicMaterial({ color: col }));
  m.position.set(x, y, z); scene.add(m);
  G.projs.push({ x, y, z, vx, vy, vz, dmg, el: elType, owner, life, mesh: m });
}

function playerAttack() {
  const ah = G.party[G.activeIdx], def = HERO_DEFS[G.activeIdx];
  if (G.p.atkCd > 0 || ah.hp <= 0) return;
  G.p.atkCd = def.wType === 'claymore' ? 0.56 : 0.32;
  G.p.atkAnim = 0.25;
  const fx = Math.sin(G.p.yaw), fz = Math.cos(G.p.yaw);
  if (def.wType === 'bow' || def.wType === 'catalyst') {
    const sp = def.wType === 'bow' ? 32 : 24;
    const tEl = def.wType === 'catalyst' ? def.el : (Math.random() < 0.35 ? def.el : null);
    fireProj(G.p.x + fx * 0.8, G.p.y + 1.4, G.p.z + fz * 0.8, fx * sp, 1.2, fz * sp, ah.atk * 1.05, tEl, 'p', 1.8);
    SFX.play(def.el);
  } else {
    const r = def.wType === 'claymore' ? 4.8 : 3.8;
    aoePlayer(G.p.x + fx * 1.6, G.p.z + fz * 1.6, r, ah.atk * (def.wType === 'claymore' ? 1.35 : 1.0), null, 6);
    addRing(G.p.x + fx * 1.5, G.p.y + 0.8, G.p.z + fz * 1.5, r * 0.72, 0.2, ELEMENTS[def.el].hex);
    SFX.play('hit');
  }
}

function useSkillE() {
  const ah = G.party[G.activeIdx], def = HERO_DEFS[G.activeIdx], elH = ELEMENTS[def.el].hex;
  if (ah.eCd > 0 || ah.hp <= 0) return;
  ah.eCd = def.eCd; G.p.atkAnim = 0.25;
  const fx = Math.sin(G.p.yaw), fz = Math.cos(G.p.yaw);
  SFX.play(def.el);
  if (def.el === 'anemo') {
    G.p.spin = 0.5;
    G.enemies.forEach((e) => { const d = Math.hypot(e.x - G.p.x, e.z - G.p.z); if (d < 9.5 && e.type !== 'boss') { e.x = lerp(e.x, G.p.x, 0.45); e.z = lerp(e.z, G.p.z, 0.45); } });
    aoePlayer(G.p.x, G.p.z, 8.2, ah.atk * 2.1, 'anemo', 9);
    addRing(G.p.x, G.p.y + 0.4, G.p.z, 8.4, 0.5, elH); burst(G.p.x, G.p.y + 1.2, G.p.z, elH, 26, 8);
  } else if (def.el === 'pyro') {
    aoePlayer(G.p.x + fx * 2.8, G.p.z + fz * 2.8, 6.4, ah.atk * 2.4, 'pyro', 12);
    const arc = new THREE.Mesh(new THREE.RingGeometry(1.8, 5.2, 24, 1, -1.25, 2.5), new THREE.MeshBasicMaterial({ color: 0xff7838, side: THREE.DoubleSide, transparent: true, opacity: 0.92, depthWrite: false, blending: THREE.AdditiveBlending }));
    arc.rotation.x = -Math.PI / 2; arc.rotation.z = G.p.yaw - Math.PI / 2; arc.position.set(G.p.x + fx * 1.4, G.p.y + 1.05, G.p.z + fz * 1.4); scene.add(arc);
    G.fx.push({ mesh: arc, maxR: 1.45, t: 0, dur: 0.34, kind: 'ring' });
    addRing(G.p.x + fx * 2.8, G.p.y + 0.25, G.p.z + fz * 2.8, 6.6, 0.45, elH);
    burst(G.p.x + fx * 2.8, G.p.y + 1.0, G.p.z + fz * 2.8, 0xff9a38, 28, 9); G.shake = 0.5;
  } else if (def.el === 'cryo') {
    for (let i = -2; i <= 2; i++) {
      const a = G.p.yaw + i * 0.16;
      fireProj(G.p.x, G.p.y + 1.5, G.p.z, Math.sin(a) * 34, 1.5, Math.cos(a) * 34, ah.atk * 1.15, 'cryo', 'p', 1.6);
    }
  } else {
    const targets = G.enemies.filter((e) => !e.dead && Math.hypot(e.x - G.p.x, e.z - G.p.z) < 22).slice(0, 3);
    targets.forEach((t) => { damageEnemy(t, ah.atk * 2.0, 'electro', 4); addPillar(t.x, t.y, t.z, 0.9, 18, 0.35, elH); burst(t.x, t.y + 1.2, t.z, elH, 16, 6); });
    if (!targets.length) addPillar(G.p.x + fx * 6, G.p.y, G.p.z + fz * 6, 0.9, 16, 0.35, elH);
  }
}

function useSkillQ() {
  const ah = G.party[G.activeIdx], def = HERO_DEFS[G.activeIdx], elH = ELEMENTS[def.el].hex;
  if (ah.qCd > 0 || ah.energy < def.qCost || ah.hp <= 0) return;
  ah.qCd = def.qCd; ah.energy = 0; G.shake = 0.85;
  const fx = Math.sin(G.p.yaw), fz = Math.cos(G.p.yaw);
  SFX.play(def.el); SFX.play('react');
  UI.showReaction(def.qName.toUpperCase(), ELEMENTS[def.el].color);
  addRing(G.p.x, G.p.y + 0.3, G.p.z, 12, 0.8, elH);
  addPillar(G.p.x + fx * 5, G.p.y, G.p.z + fz * 5, 3.6, 22, 0.9, elH);
  aoePlayer(G.p.x + fx * 4, G.p.z + fz * 4, 12.5, ah.atk * 4.4, def.el, 13);
  burst(G.p.x + fx * 4, G.p.y + 2.5, G.p.z + fz * 4, elH, 42, 11);
}

/* ----- Tương tác Thế giới mở (Statue, Waypoints, Chests, Cooking, Gather, NPC) ----- */
function getNearestInteract() {
  const px = G.p.x, pz = G.p.z;
  if (Math.hypot(px - STATUE.x, pz - STATUE.z) < 5.5) return { label: 'Cộng hưởng Đài Thần Phong (Hồi máu & Nâng Thể Lực)', fn: interactStatue };
  for (const wp of world.waypoints) if (!wp.unlocked && Math.hypot(px - wp.x, pz - wp.z) < 5) return { label: `Mở Điểm Dịch Chuyển: ${wp.name}`, fn: () => unlockWaypoint(wp) };
  for (const ch of world.chests) if (!ch.open && Math.hypot(px - ch.x, pz - ch.z) < 4) return { label: ch.sealed ? 'Rương đang bị phong ấn! Hạ quái quanh đây.' : 'Mở Rương Kho Báu', fn: () => openChest(ch) };
  for (const pt of world.cookingPots) if (Math.hypot(px - pt.x, pz - pt.z) < 3.6) return { label: 'Nấu ăn tại Nồi Nấu Ăn', fn: () => UI.openPanel('cook') };
  for (const gn of world.gatherNodes) if (!gn.taken && Math.hypot(px - gn.x, pz - gn.z) < 3.2) return { label: `Nhặt ${ITEMS[gn.id].name}`, fn: () => gatherItem(gn) };
  for (const n of world.npcs) if (Math.hypot(px - n.x, pz - n.z) < 4.5) return { label: `Trò chuyện với ${n.name}`, fn: () => talkNpc(n) };
  return null;
}
function interactStatue() {
  G.party.forEach((h) => (h.hp = h.maxHp));
  if (!G.flags.statue) { G.flags.statue = true; revealArea(world, STATUE.x, STATUE.z, 95); G.primo += 160; addArXp(120); UI.toast('Đã thắp sáng bản đồ quanh Thảo Nguyên Gió! +160 Nguyên Thạch', 'gold'); }
  const extra = G.orbsTaken * 10;
  if (100 + extra > G.maxStam) { G.maxStam = 100 + extra; G.stam = G.maxStam; UI.toast(`Hiến tế Phong Thần Đồng! Thể lực tối đa tăng lên ${G.maxStam}!`, 'gold'); }
  else UI.toast('Đội hình đã được hồi đầy HP!', 'good');
  burst(STATUE.x, getHeight(STATUE.x, STATUE.z) + 3, STATUE.z, 0x62ffe0, 28, 7); SFX.play('heal'); checkQuests(); saveGame();
}
function unlockWaypoint(wp) {
  wp.unlocked = true; wp.crystal.material.color.setHex(0x62e8ff); wp.ring.material.color.setHex(0x9cf7ff);
  revealArea(world, wp.x, wp.z, 72); G.primo += 50; addArXp(60);
  UI.toast(`Đã mở <b>${wp.name}</b>! +50 Nguyên Thạch`, 'good'); SFX.play('orb'); checkQuests(); saveGame();
}
function openChest(ch) {
  if (ch.sealed) { UI.toast('Hãy đánh bại quái canh giữ quanh rương trước!', 'rare'); return; }
  ch.open = true;
  const primo = [20, 40, 80, 160][ch.rar], mora = [300, 600, 1100, 2000][ch.rar];
  G.primo += primo; G.mora += mora; addArXp(35 + ch.rar * 20);
  // Tặng ngẫu nhiên 1 Thánh Di Vật!
  if (ch.rar >= 1) {
    const sl = pick(ARTIFACT_SLOTS), set = pick(ART_SETS), star = Math.min(5, ch.rar + 2);
    const val = sl.stat === 'hp' ? star * 140 : sl.stat === 'atk' ? star * 18 : sl.stat === 'crit' ? star * 3 : star * 16;
    G.party[G.activeIdx].arts[sl.id] = { name: `${set} · ${sl.name}`, set, star, stat: sl.stat, val };
    recalcHero(G.party[G.activeIdx]);
    UI.toast(`Mở rương! +${primo}★, +${mora} Mora &amp; Thánh Di Vật ${star}★!`, 'gold');
  } else UI.toast(`Mở rương! +${primo}★ &amp; +${mora} Mora`, 'gold');
  burst(ch.x, ch.y + 1, ch.z, 0xffdf7a, 24, 6); SFX.play('chest'); saveGame();
}
function gatherItem(gn) {
  gn.taken = true; gn.respawn = 60; gn.mesh.visible = false;
  G.bag[gn.id] = (G.bag[gn.id] || 0) + 1;
  UI.toast(`Thu thập <b>${ITEMS[gn.id].name}</b>`, 'good'); SFX.play('ui');
}
function talkNpc(n) {
  if (n.id === 'chef') {
    UI.dialog('Đầu Bếp Lynn', 'Gió thổi thơm hương Gà Nướng Hoa Ngọt! Ngươi muốn nấu món nào trước khi vượt Đỉnh Băng Giá?', [
      { label: 'Mở Nồi Nấu Ăn', fn: () => { UI.closeDialog(); UI.openPanel('cook'); } },
      { label: 'Tạm biệt' },
    ]);
  } else {
    UI.dialog('Học Giả Aria', 'Chào mừng tới Thành Phong Lĩnh! Hãy thu thập Phong Thần Đồng nâng Thể Lực, mở 6 Điểm Dịch Chuyển và tiêu diệt Cổ Long Hư Không tại Vực Đông Bắc nhé!', [
      { label: 'Tặng ta chút lời khuyên', fn: () => UI.toast('Mẹo: Nhảy vào Dòng Gió rồi ấn Space×2 để bay cao qua vách đá!', 'good') },
      { label: 'Mở Bản Đồ Thế Giới', fn: () => { UI.closeDialog(); UI.openPanel('map'); } },
      { label: 'Tạm biệt' },
    ]);
  }
}

/* ----- Save / Load ----- */
function saveGame() {
  try {
    localStorage.setItem('aetheria_save_v1', JSON.stringify({
      ar: G.ar, arXp: G.arXp, primo: G.primo, mora: G.mora, orbsTaken: G.orbsTaken, maxStam: G.maxStam,
      pity4: G.pity4, pity5: G.pity5, totalWishes: G.totalWishes, kills: G.kills, bag: G.bag, qDone: G.qDone, flags: G.flags,
      px: G.p.x, pz: G.p.z, wps: world.waypoints.map((w) => w.unlocked),
      orbs: world.windOrbs.map((o) => o.taken), chests: world.chests.map((c) => c.open),
      party: G.party.map((h) => ({ id: h.id, lvl: h.lvl, constel: h.constel, arts: h.arts, wId: h.weapon.id })),
      weapons: G.weapons,
    }));
  } catch { /* ignore */ }
}
const hasSave = () => { try { return !!localStorage.getItem('aetheria_save_v1'); } catch { return false; } };
function loadGame() {
  try {
    const d = JSON.parse(localStorage.getItem('aetheria_save_v1')); if (!d) return false;
    Object.assign(G, { ar: d.ar || 1, arXp: d.arXp || 0, primo: d.primo ?? 1600, mora: d.mora ?? 1500, orbsTaken: d.orbsTaken || 0, maxStam: d.maxStam || 100, pity4: d.pity4 || 0, pity5: d.pity5 || 0, totalWishes: d.totalWishes || 0, kills: d.kills || 0, bag: d.bag || G.bag, qDone: d.qDone || {}, flags: d.flags || {} });
    if (d.weapons?.length) G.weapons = d.weapons;
    if (d.party?.length === 4) d.party.forEach((sp, i) => {
      G.party[i].lvl = sp.lvl || 1; G.party[i].constel = sp.constel || 0; G.party[i].arts = sp.arts || {};
      const wf = G.weapons.find((w) => w.id === sp.wId); if (wf) G.party[i].weapon = wf;
      recalcHero(G.party[i]); G.party[i].hp = G.party[i].maxHp;
    });
    d.wps?.forEach((u, i) => { if (world.waypoints[i]) { world.waypoints[i].unlocked = !!u; world.waypoints[i].crystal.material.color.setHex(u ? 0x62e8ff : 0xff5e66); } });
    d.orbs?.forEach((t, i) => { if (world.windOrbs[i] && t) { world.windOrbs[i].taken = true; world.windOrbs[i].mesh.visible = false; } });
    d.chests?.forEach((o, i) => { if (world.chests[i] && o) { world.chests[i].open = true; world.chests[i].sealed = false; world.chests[i].lidPivot.rotation.x = -1.45; if (world.chests[i].seal) world.chests[i].seal.visible = false; } });
    G.p.x = d.px ?? 0; G.p.z = d.pz ?? 44; G.p.y = getWalkHeight(G.p.x, G.p.z);
    revealArea(world, G.p.x, G.p.z, 72);
    return true;
  } catch { return false; }
}

/* ----- Quality & Time-of-Day ----- */
function applyQuality() {
  const q = G.quality;
  renderer.setPixelRatio(q === 'ultra' ? Math.min(devicePixelRatio || 1, 2) : q === 'high' ? 1.35 : 1);
  renderer.setSize(innerWidth, innerHeight, false);
  composer.setSize(innerWidth, innerHeight); bloomPass.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = q !== 'low';
  bloomPass.enabled = q === 'ultra' || q === 'high';
  world.grassInst.visible = q !== 'low';
  world.flowerInst.visible = q !== 'low';
}
function setClock(mode) { G.clockMode = mode; saveGame(); }

const UI = createUI({
  G, getWorld: () => world, switchHero, teleportTo, doWish, levelUpHero, equipWeapon, cookItem, useFood, questProg, saveGame, applyQuality, setClock,
});

function updateSky(dt) {
  if (G.clockMode === 'auto') G.clockTime = (G.clockTime + dt * 0.008) % 1;
  const f = G.clockMode === 'day' ? 0.25 : G.clockMode === 'sunset' ? 0.56 : G.clockMode === 'night' ? 0.85 : G.clockTime;
  const su = sky.material.uniforms, wu = world.water.material.uniforms;
  const night = f > 0.68 ? clamp((f - 0.68) * 5, 0, 1) : f < 0.08 ? 1 - f * 12 : 0;
  const sunset = Math.max(0, 1 - Math.abs(f - 0.56) * 8);
  const zn = G.state === 'play' ? getZone(G.p.x, G.p.z) : 0;

  let top = 0x1664d6, mid = 0x4ca8f5, hor = 0xcde9ff, sunC = 0xfff6d8, cTop = 0xffffff, cBot = 0xa2caf2;
  if (zn === 5) { top = 0x1b1230; mid = 0x3a2452; hor = 0x664074; sunC = 0xd8a8ff; cTop = 0x8e6fb0; cBot = 0x322248; }
  else if (sunset > 0.1) { top = 0x3b589c; mid = 0xd98070; hor = 0xffcfa0; sunC = 0xffb866; cTop = 0xffdfbf; cBot = 0xa87a98; }
  else if (night > 0.2) { top = 0x0b1533; mid = 0x1a2e5c; hor = 0x324b78; sunC = 0xc8deff; cTop = 0x3c5280; cBot = 0x182442; }
  const tC = new THREE.Color();
  su.uTop.value.lerp(tC.setHex(top), dt * 2.5); su.uMid.value.lerp(tC.setHex(mid), dt * 2.5); su.uHor.value.lerp(tC.setHex(hor), dt * 2.5);
  su.uSunCol.value.lerp(tC.setHex(sunC), dt * 2.5); su.uCloudTop.value.lerp(tC.setHex(cTop), dt * 2.5); su.uCloudBot.value.lerp(tC.setHex(cBot), dt * 2.5);
  su.uStars.value = lerp(su.uStars.value, zn === 5 ? 0.65 : night, dt * 2.5);
  su.uTime.value = G.t; wu.uTime.value = G.t;
  wu.uSkyCol.value.copy(su.uMid.value); wu.uSunCol.value.copy(su.uSunCol.value);
  scene.fog.color.lerp(tC.setHex(zn === 5 ? 0x422d5a : sunset > 0.2 ? 0xf2c8a2 : night > 0.3 ? 0x223458 : ZONES[zn].fogHex), dt * 2.5);
  scene.fog.density = lerp(scene.fog.density, ZONES[zn].fogD * 0.72, dt * 2);
  wu.uFogCol.value.copy(scene.fog.color); wu.uFogD.value = scene.fog.density;
  sunLight.intensity = zn === 5 ? 1.1 : lerp(1.95, 0.55, night);
  sunLight.color.copy(su.uSunCol.value);
  hemiLight.intensity = zn === 5 ? 0.72 : lerp(1.1, 0.5, night);
}

/* ----- Di chuyển (Chạy / Nhảy / Cánh Gió / Leo vách đá / Bơi!) ----- */
function handleJumpOrGlide() {
  if (G.p.climbing) { G.p.climbing = false; G.p.vy = 10.5; G.p.grounded = false; SFX.play('jump'); return; }
  if (G.p.grounded || G.p.swimming) {
    G.p.vy = 10.8; G.p.grounded = false; G.p.swimming = false; G.p.gliding = false; SFX.play('jump');
  } else if (!G.p.gliding && G.stam > 4) {
    G.p.gliding = true; G.p.vy = Math.max(-1.6, G.p.vy); SFX.play('glide');
  } else if (G.p.gliding) {
    G.p.gliding = false;
  }
}

function updatePlayer(dt) {
  const p = G.p;
  if (G.atkBuffT > 0) G.atkBuffT -= dt;
  G.party.forEach((h) => { if (h.eCd > 0) h.eCd -= dt; if (h.qCd > 0) h.qCd -= dt; });
  if (p.atkCd > 0) p.atkCd -= dt; if (p.atkAnim > 0) p.atkAnim -= dt;
  if (p.spin > 0) p.spin -= dt; if (p.invuln > 0) p.invuln -= dt;

  const fwd = (keys.w || keys.arrowup ? 1 : 0) - (keys.s || keys.arrowdown ? 1 : 0) - joy.y;
  const rgt = (keys.d || keys.arrowright ? 1 : 0) - (keys.a || keys.arrowleft ? 1 : 0) + joy.x;
  const fx = -Math.sin(camYaw), fz = -Math.cos(camYaw), rx = Math.cos(camYaw), rz = -Math.sin(camYaw);
  let mx = fx * fwd + rx * rgt, mz = fz * fwd + rz * rgt;
  const mLen = Math.hypot(mx, mz); if (mLen > 1) { mx /= mLen; mz /= mLen; }
  const moving = mLen > 0.1;
  const sprinting = !!(keys.shift && moving && G.stam > 2 && !p.gliding);

  // Kiểm tra leo vách đá / trụ đá cao!
  let nearWall = false;
  if (moving && G.stam > 4 && !p.swimming) {
    const aheadH = getHeight(p.x + mx * 1.1, p.z + mz * 1.1);
    if (aheadH - p.y > 1.35) nearWall = true;
    for (const c of world.colliders) {
      if (c.h > 8 && Math.hypot(p.x - c.x, p.z - c.z) < c.r + 1.05 && p.y < c.h) { nearWall = true; break; }
    }
  }
  p.climbing = nearWall && fwd > 0.1;

  // Dòng gió updraft nâng Cánh Gió!
  let inUpdraft = false;
  for (const wc of world.windCurrents) {
    if (Math.hypot(p.x - wc.x, p.z - wc.z) < wc.r && p.y >= wc.y - 1 && p.y <= wc.y + wc.h) { inUpdraft = true; break; }
  }

  if (p.climbing) {
    p.vy = 6.2; p.y += p.vy * dt; p.gliding = false; p.grounded = false;
    G.stam = Math.max(0, G.stam - 14 * dt);
    if (G.stam <= 0) p.climbing = false;
  } else {
    const speed = p.gliding ? 11.5 : sprinting ? 13.5 : p.swimming ? 6.2 : 8.2;
    p.vx = lerp(p.vx, mx * speed, clamp(dt * (p.gliding ? 4.5 : 11), 0, 1));
    p.vz = lerp(p.vz, mz * speed, clamp(dt * (p.gliding ? 4.5 : 11), 0, 1));
    p.x = clamp(p.x + p.vx * dt, -142, 142);
    p.z = clamp(p.z + p.vz * dt, -142, 142);
    // Đẩy khỏi collider nếu không leo
    for (const c of world.colliders) {
      if (p.y >= c.h) continue;
      const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz), minD = c.r + 0.6;
      if (d < minD && d > 0.001) { p.x = c.x + (dx / d) * minD; p.z = c.z + (dz / d) * minD; }
    }
    if (inUpdraft && !p.grounded) { p.gliding = true; p.vy = lerp(p.vy, 11.0, dt * 6); }
    else if (p.gliding) { p.vy = -2.2; G.stam = Math.max(0, G.stam - 6 * dt); if (G.stam <= 0) p.gliding = false; }
    else p.vy -= 24.0 * dt;
    p.y += p.vy * dt;

    const groundY = getWalkHeight(p.x, p.z);
    if (groundY < WATER_Y - 0.55 && p.y <= WATER_Y - 0.35) {
      p.y = WATER_Y - 0.35; p.vy = 0; p.swimming = true; p.grounded = true; p.gliding = false;
      if (moving) { G.stam = Math.max(0, G.stam - 10 * dt); if (G.stam <= 0) { teleportTo('wp_meadow'); UI.toast('Hết thể lực khi bơi! Đã trở về điểm an toàn.', 'rare'); } }
    } else if (p.y <= groundY) {
      p.y = groundY; p.vy = 0; p.grounded = true; p.gliding = false; p.swimming = false;
    } else { p.grounded = false; p.swimming = false; }
  }

  if (sprinting && moving) G.stam = Math.max(0, G.stam - 18 * dt);
  else if (!p.gliding && !p.climbing && !(p.swimming && moving)) G.stam = Math.min(G.maxStam, G.stam + 26 * dt);
  if (moving) p.yaw = lerpAngle(p.yaw, Math.atan2(mx, mz), dt * 12);

  // Thu thập Phong Thần Đồng tự động khi bay / chạm!
  world.windOrbs.forEach((o) => {
    if (o.taken) return;
    if (Math.hypot(p.x - o.x, p.z - o.z) < 2.6 && Math.abs(p.y + 1.2 - o.y) < 2.8) {
      o.taken = true; o.mesh.visible = false; G.orbsTaken++; G.primo += 40; addArXp(50);
      burst(o.x, o.y, o.z, 0x7effe0, 26, 7); SFX.play('orb');
      UI.toast(`Nhận <b>Phong Thần Đồng</b> (${G.orbsTaken}/12)! +40 Nguyên Thạch`, 'gold');
      checkQuests(); saveGame();
    }
  });

  // Auto-open Waypoint check
  world.waypoints.forEach((wp) => { if (!wp.unlocked && Math.hypot(p.x - wp.x, p.z - wp.z) < 4.5 && Math.abs(p.y - wp.y) < 5) unlockWaypoint(wp); });

  const hm = heroMeshes[G.activeIdx];
  hm.root.position.set(p.x, p.y, p.z); hm.root.rotation.y = p.yaw;
  animateAnimeHero(hm, G.t, { moving, sprinting, gliding: p.gliding, climbing: p.climbing, swimming: p.swimming, atkAnim: p.atkAnim, spin: p.spin });

  if (mouse.down && G.state === 'play') playerAttack();

  // Floating Stamina Wheel beside hero
  const sw = $('#stam-wheel');
  if (G.stam < G.maxStam - 0.5) {
    const sp = project(p.x + 1.15, p.y + 1.65, p.z);
    if (sp) {
      sw.classList.remove('hidden'); sw.style.left = `${sp.x}px`; sw.style.top = `${sp.y}px`;
      const frac = clamp(G.stam / G.maxStam, 0, 1);
      $('#stam-arc').setAttribute('stroke-dashoffset', `${150.8 * (1 - frac)}`);
      $('#stam-arc').setAttribute('stroke', frac < 0.25 ? '#ff6a52' : '#a6f268');
    } else sw.classList.add('hidden');
  } else sw.classList.add('hidden');

  const zn = getZone(p.x, p.z);
  if (zn !== G.zoneId) { G.zoneId = zn; UI.showZone(zn); }
  SFX.music(G.boss && !G.boss.dead && Math.hypot(p.x - G.boss.x, p.z - G.boss.z) < 52 ? 'boss' : ZONES[zn].music);
  revealArea(world, p.x, p.z, 34);
  G.interact = getNearestInteract();
}

function updateEnemies(dt) {
  const px = G.p.x, pz = G.p.z, ah = G.party[G.activeIdx];
  G.enemies.forEach((e) => {
    if (e.dead) return;
    if (e.frozen > 0) { e.frozen -= dt; return; }
    if (e.defShred > 0) e.defShred -= dt;
    if (e.auraT > 0 && e.auraT < 900) { e.auraT -= dt; if (e.auraT <= 0) e.aura = null; }
    const dist = Math.hypot(px - e.x, pz - e.z);
    e.vx *= Math.exp(-dt * 6); e.vz *= Math.exp(-dt * 6);
    if (dist < (e.type === 'boss' ? 48 : 22) && G.state === 'play') {
      e.state = 'chase'; e.cd -= dt;
      const dx = (px - e.x) / (dist || 1), dz = (pz - e.z) / (dist || 1);
      if (dist > (e.ranged ? 9 : e.r + 1.5)) {
        const spd = e.type === 'boss' ? 5.2 : 4.2;
        e.x += dx * spd * dt; e.z += dz * spd * dt;
      }
      e.model.root.rotation.y = Math.atan2(dx, dz);
      if (e.cd <= 0) {
        e.cd = e.type === 'boss' ? 2.4 : e.ranged ? 2.6 : 1.75;
        if (e.ranged || e.type === 'boss') {
          fireProj(e.x, e.y + 1.8, e.z, dx * 18, 0.8, dz * 18, e.atk, e.el, 'e', 2.4);
          if (e.type === 'boss') addRing(px, G.p.y, pz, 6.5, 0.85, 0xc278ff);
        } else if (dist < e.r + 2.8 && G.p.invuln <= 0) {
          ah.hp = Math.max(0, ah.hp - e.atk); G.p.invuln = 0.6; G.shake = 0.35;
          $('#hurt').style.opacity = 0.7; setTimeout(() => ($('#hurt').style.opacity = 0), 180);
          addFloat(px, G.p.y + 2.1, pz, `-${e.atk}`, '#ff6b6b');
          if (ah.hp <= 0) {
            const next = G.party.findIndex((m) => m.hp > 0);
            if (next >= 0) { switchHero(next); UI.toast(`${HERO_DEFS[G.activeIdx].name} vào sân thay!`, 'rare'); }
            else { G.party.forEach((m) => (m.hp = m.maxHp)); teleportTo('wp_meadow'); UI.toast('Đội hình được Đài Thần Phong cứu sống!', 'gold'); }
          }
        }
      }
    } else e.state = 'idle';
    e.x += e.vx * dt; e.z += e.vz * dt; e.y = getHeight(e.x, e.z);
    e.model.root.position.set(e.x, e.y, e.z);
    animateEnemy(e, G.t);
  });
}

const projVec = new THREE.Vector3();
function project(x, y, z) {
  projVec.set(x, y, z).project(camera);
  if (projVec.z > 1 || projVec.z < -1) return null;
  return { x: (projVec.x * 0.5 + 0.5) * innerWidth, y: (-projVec.y * 0.5 + 0.5) * innerHeight };
}

function updateFX(dt) {
  world.windmills.forEach((w) => (w.rotation.z -= dt * 0.45));
  world.stCry.rotation.y += dt * 0.8; world.stHalo.rotation.y -= dt * 0.6;
  world.vRing.rotation.z += dt * 0.25;
  world.floatingPillars.forEach((fp) => (fp.mesh.position.y = fp.baseY + Math.sin(G.t * 1.1 + fp.phase) * 1.3));
  world.waypoints.forEach((wp) => { wp.crystal.rotation.y += dt * 1.4; });
  world.windOrbs.forEach((o) => { if (!o.taken) { o.mesh.rotation.y += dt * 1.6; o.halo.rotation.x += dt * 2.2; o.mesh.position.y = o.y + Math.sin(G.t * 2.6 + o.x) * 0.45; } });
  world.windCurrents.forEach((wc) => wc.rings.forEach((r, i) => { r.position.y = ((G.t * 5.2 + i * (wc.h / 4)) % wc.h); r.rotation.z += dt * 2; }));
  world.chests.forEach((c) => { if (c.open && c.openAnim < 1) { c.openAnim = Math.min(1, c.openAnim + dt * 3); c.lidPivot.rotation.x = -1.45 * c.openAnim; } });
  world.gatherNodes.forEach((gn) => { if (gn.taken) { gn.respawn -= dt; if (gn.respawn <= 0) { gn.taken = false; gn.mesh.visible = true; } } else gn.mesh.rotation.y += dt * 1.8; });
  world.swayTrees.forEach((tr) => (tr.obj.rotation.z = Math.sin(G.t * 1.2 + tr.phase) * 0.022));

  // Projectiles
  G.projs.forEach((pr) => {
    pr.life -= dt; pr.x += pr.vx * dt; pr.y += pr.vy * dt; pr.z += pr.vz * dt;
    if (pr.owner === 'p') pr.vy -= 2.2 * dt;
    pr.mesh.position.set(pr.x, pr.y, pr.z);
    if (pr.owner === 'p') {
      for (const e of G.enemies) if (!e.dead && Math.hypot(e.x - pr.x, e.z - pr.z) < e.r + 0.9 && Math.abs(pr.y - (e.y + 1.4)) < 2.2) { damageEnemy(e, pr.dmg, pr.el, 4, pr.x, pr.z); pr.life = -1; break; }
    } else if (Math.hypot(G.p.x - pr.x, G.p.z - pr.z) < 1.2 && Math.abs(pr.y - (G.p.y + 1.2)) < 2.0 && G.p.invuln <= 0) {
      const ah = G.party[G.activeIdx]; ah.hp = Math.max(0, ah.hp - pr.dmg); G.p.invuln = 0.6; pr.life = -1;
      addFloat(G.p.x, G.p.y + 2, G.p.z, `-${pr.dmg}`, '#ff6b6b');
    }
  });
  G.projs.filter((x) => x.life <= 0).forEach((x) => scene.remove(x.mesh));
  G.projs = G.projs.filter((x) => x.life > 0);

  // Particles & FX rings/pillars
  G.parts.forEach((q) => { q.life -= dt; q.vy -= 11 * dt; q.mesh.position.x += q.vx * dt; q.mesh.position.y += q.vy * dt; q.mesh.position.z += q.vz * dt; q.mesh.material.opacity = clamp(q.life / q.max, 0, 1); });
  G.parts.filter((q) => q.life <= 0).forEach((q) => { scene.remove(q.mesh); q.mesh.material.dispose(); });
  G.parts = G.parts.filter((q) => q.life > 0);
  G.fx.forEach((f) => { f.t += dt; const u = clamp(f.t / f.dur, 0, 1); if (f.kind === 'ring') { f.mesh.scale.setScalar(Math.max(0.2, f.maxR * u)); f.mesh.material.opacity = 1 - u; } else { f.mesh.material.opacity = (1 - u) * 0.72; f.mesh.scale.set(1 + u * 0.4, 1, 1 + u * 0.4); } });
  G.fx.filter((f) => f.t >= f.dur).forEach((f) => { scene.remove(f.mesh); f.mesh.material.dispose(); });
  G.fx = G.fx.filter((f) => f.t < f.dur);

  // Regional floating dandelions / golden autumn leaves / snow / void embers
  const zn = G.state === 'play' ? getZone(G.p.x, G.p.z) : 0;
  const ap = world.ambientPts.geometry.attributes.position, ac = world.ambientPts.geometry.attributes.color;
  for (let i = 0; i < ap.count; i++) {
    let x = ap.getX(i) + (zn === 4 ? Math.sin(G.t + i) * 1.4 : 2.2) * dt;
    let y = ap.getY(i) + (zn === 4 ? -2.8 : zn === 5 ? 1.8 : -0.6) * dt;
    let z = ap.getZ(i) + Math.cos(G.t * 0.8 + i) * 0.8 * dt;
    if (y < 0.5 || y > 26 || Math.hypot(x - G.p.x, z - G.p.z) > 72) {
      x = G.p.x + rand(-65, 65); z = G.p.z + rand(-65, 65); y = zn === 5 ? rand(1, 14) : rand(6, 24);
    }
    ap.setXYZ(i, x, y, z);
    if (zn === 3) ac.setXYZ(i, 1, 0.75, 0.3);
    else if (zn === 4) ac.setXYZ(i, 0.94, 0.98, 1);
    else if (zn === 5) ac.setXYZ(i, 0.82, 0.5, 1);
    else ac.setXYZ(i, 1, 1, 0.88);
  }
  ap.needsUpdate = true; ac.needsUpdate = true;

  // World-projected damage numbers & enemy HP/Aura bars
  G.texts.forEach((tx) => { tx.life -= dt; tx.y += tx.vy * dt; const s = project(tx.x, tx.y, tx.z); if (!s || tx.life <= 0) tx.node.style.display = 'none'; else { tx.node.style.display = ''; tx.node.style.left = `${s.x}px`; tx.node.style.top = `${s.y}px`; tx.node.style.opacity = clamp(tx.life * 2, 0, 1); } });
  G.texts.filter((tx) => tx.life <= 0).forEach((tx) => tx.node.remove());
  G.texts = G.texts.filter((tx) => tx.life > 0);
  G.enemies.forEach((e) => {
    const show = !e.dead && G.state === 'play' && e.type !== 'boss' && Math.hypot(e.x - G.p.x, e.z - G.p.z) < 34;
    if (!show) { e.hpNode.style.display = 'none'; return; }
    const s = project(e.x, e.y + (e.type === 'ruin_guard' ? 4.2 : 2.6), e.z);
    if (!s) { e.hpNode.style.display = 'none'; return; }
    e.hpNode.style.display = ''; e.hpNode.style.left = `${s.x}px`; e.hpNode.style.top = `${s.y}px`;
    e.hpNode.querySelector('.wb i').style.width = `${clamp(e.hp / e.maxHp, 0, 1) * 100}%`;
    e.hpNode.querySelector('.w-aura').textContent = e.aura ? ELEMENTS[e.aura].badge : '';
    const sh = e.hpNode.querySelector('.wsh i'); if (sh) sh.style.width = `${clamp(e.shield / e.maxShield, 0, 1) * 100}%`;
  });
}

function updateCamera(dt) {
  if (G.state === 'title') {
    const a = G.t * 0.08;
    // Breathtaking Genshin-style opening vista panning across Statue, Lake, Windhaven Castle & Dragonspine peak!
    camera.position.set(Math.sin(a) * 18 + 6, 17 + Math.sin(a * 0.6) * 1.8, 56 + Math.cos(a) * 8);
    camera.lookAt(-14, 6.5, -14);
    return;
  }
  const sh = G.shake > 0.02 ? G.shake : 0; if (G.shake > 0) G.shake *= Math.exp(-dt * 8);
  const k = 1 - Math.exp(-dt * 9);
  camFocus.x += (G.p.x - camFocus.x) * k; camFocus.y += (G.p.y + 1.8 - camFocus.y) * k; camFocus.z += (G.p.z - camFocus.z) * k;
  const cx = camFocus.x + Math.sin(camYaw) * Math.cos(camPitch) * camDist + rand(-sh, sh);
  const cz = camFocus.z + Math.cos(camYaw) * Math.cos(camPitch) * camDist + rand(-sh, sh);
  const cy = Math.max(getWalkHeight(cx, cz) + 1.2, camFocus.y + Math.sin(camPitch) * camDist);
  camera.position.set(cx, cy, cz);
  camera.lookAt(camFocus.x, camFocus.y + 0.5, camFocus.z);
  sunLight.position.set(camFocus.x + 48, 74, camFocus.z + 32);
  sunLight.target.position.set(camFocus.x, camFocus.y, camFocus.z); sunLight.target.updateMatrixWorld();
}

function initThree() {
  const cv = $('#gl');
  renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance' });
  renderer.setSize(innerWidth, innerHeight, false);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.08;

  scene = new THREE.Scene(); scene.fog = new THREE.FogExp2(0xc6e4fa, 0.0042);
  camera = new THREE.PerspectiveCamera(52, innerWidth / innerHeight, 0.4, 520);
  sky = createAnimeSky(); scene.add(sky);

  hemiLight = new THREE.HemisphereLight(0xaad8ff, 0x76b868, 1.1); scene.add(hemiLight);
  sunLight = new THREE.DirectionalLight(0xfff6d8, 1.95); sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  const sc = sunLight.shadow.camera; sc.left = -58; sc.right = 58; sc.top = 58; sc.bottom = -58; sc.near = 2; sc.far = 160;
  sunLight.shadow.bias = -0.0005; scene.add(sunLight); scene.add(sunLight.target);

  $('#load-fill').style.width = '45%';
  tex = createAnimeTextures();
  $('#load-step').textContent = 'ĐANG XÂY THÀNH PHONG LĨNH, HỒ ÁNH SAO & NÚI TUYẾT…';
  world = buildOpenWorld(scene, tex);
  world.npcs.forEach((n) => { const m = createNpcModel(n.id); m.position.set(n.x, n.y, n.z); scene.add(m); npcMeshes.push(m); });
  initParty(); spawnEnemies();
  revealArea(world, 0, 44, 52);

  composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  bloomPass = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.28, 0.42, 0.92);
  composer.addPass(bloomPass); composer.addPass(new OutputPass());
  applyQuality();

  addEventListener('resize', () => {
    renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
    composer.setSize(innerWidth, innerHeight); bloomPass.setSize(innerWidth, innerHeight);
  });
}

function keyId(ev) {
  const c = ev.code;
  if (c === 'Space') return 'space'; if (c === 'ShiftLeft' || c === 'ShiftRight') return 'shift';
  if (c === 'Escape') return 'escape'; if (c === 'F3') return 'f3';
  if (c?.startsWith('Key')) return c.slice(3).toLowerCase();
  if (c?.startsWith('Digit')) return c.slice(5);
  return ev.key.toLowerCase();
}

function bindEvents() {
  const cv = $('#gl');
  addEventListener('keydown', (ev) => {
    const k = keyId(ev);
    if (['space', 'f3', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) ev.preventDefault();
    if (ev.repeat) { keys[k] = true; return; }
    keys[k] = true; SFX.init(); SFX.resume();
    if (G.state === 'panel' || G.state === 'dialog') {
      if (k === 'escape') { UI.closePanel(); UI.closeDialog(); }
      else if (k === 'm') UI.togglePanel('map'); else if (k === 'c') UI.togglePanel('char');
      else if (k === 'b') UI.togglePanel('bag'); else if (k === 'j') UI.togglePanel('quest');
      else if (k === 'f3') UI.togglePanel('wish');
      return;
    }
    if (G.state !== 'play') return;
    if (k === 'space') handleJumpOrGlide();
    else if (k === 'e') useSkillE(); else if (k === 'q') useSkillQ();
    else if (k === '1' || k === '2' || k === '3' || k === '4') switchHero(+k - 1);
    else if (k === 'f') { if (G.interact) G.interact.fn(); else playerAttack(); }
    else if (k === 'm') UI.openPanel('map'); else if (k === 'c') UI.openPanel('char');
    else if (k === 'b') UI.openPanel('bag'); else if (k === 'j') UI.openPanel('quest');
    else if (k === 'f3') UI.openPanel('wish'); else if (k === 'escape') UI.openPanel('pause');
  });
  addEventListener('keyup', (ev) => (keys[keyId(ev)] = false));
  cv.addEventListener('mousedown', (ev) => { SFX.init(); SFX.resume(); if (G.state !== 'play') return; if (ev.button === 0) mouse.down = true; if (ev.button === 2 || ev.button === 1) { mouse.orbit = true; mouse.lastX = ev.clientX; mouse.lastY = ev.clientY; } });
  addEventListener('mouseup', (ev) => { if (ev.button === 0) mouse.down = false; if (ev.button === 2 || ev.button === 1) mouse.orbit = false; });
  cv.addEventListener('mousemove', (ev) => { if (!mouse.orbit) return; camYaw -= (ev.clientX - mouse.lastX) * 0.007; camPitch = clamp(camPitch + (ev.clientY - mouse.lastY) * 0.005, 0.14, 1.15); mouse.lastX = ev.clientX; mouse.lastY = ev.clientY; });
  cv.addEventListener('wheel', (ev) => { camDist = clamp(camDist + ev.deltaY * 0.015, 6, 26); }, { passive: true });
  cv.addEventListener('contextmenu', (ev) => ev.preventDefault());

  $('#btn-play').onclick = () => { SFX.init(); SFX.resume(); SFX.play('ui'); G.state = 'play'; $('#title').classList.add('hidden'); $('#hud').classList.remove('hidden'); UI.buildPartyBar(); UI.showZone(0); UI.toast('Chào mừng tới <b>Aetheria</b>! Tới Đài Thần Phong phía trước hoặc bấm <b>F3</b> Cầu Nguyện!', 'gold'); };
  $('#btn-continue').onclick = () => { SFX.init(); SFX.resume(); if (loadGame()) { G.state = 'play'; $('#title').classList.add('hidden'); $('#hud').classList.remove('hidden'); UI.buildPartyBar(); } };
  $('#btn-help').onclick = () => UI.openPanel('help');
  $('#mini-wrap').onclick = () => UI.togglePanel('map');
  document.querySelectorAll('[data-panel]').forEach((b) => (b.onclick = () => UI.togglePanel(b.dataset.panel)));
  $('#btn-clock').onclick = () => { const modes = ['day', 'sunset', 'night', 'auto']; const next = modes[(modes.indexOf(G.clockMode) + 1) % modes.length]; setClock(next); UI.toast(`Thời gian: ${{ day: 'Ban ngày (10:00)', sunset: 'Hoàng hôn (17:30)', night: 'Ban đêm (22:00)', auto: 'Tự động' }[next]}`, 'good'); };
  $('#btn-mute').onclick = () => { SFX.init(); $('#btn-mute').innerHTML = `<svg class="ic sm"><use href="#i-${SFX.toggleMute() ? 'mute' : 'sound'}"/></svg>`; };
  $('#btn-atk').onclick = playerAttack; $('#btn-e').onclick = useSkillE; $('#btn-q').onclick = useSkillQ; $('#btn-jmp').onclick = handleJumpOrGlide;

  // Touch controls
  const joyEl = $('#joy'), stick = $('#stick'); let jid = null;
  const jm = (t) => { const r = joyEl.getBoundingClientRect(); let dx = t.clientX - (r.left + r.width / 2), dy = t.clientY - (r.top + r.height / 2); const d = Math.hypot(dx, dy), m = r.width / 2; if (d > m) { dx = (dx / d) * m; dy = (dy / d) * m; } joy.x = dx / m; joy.y = dy / m; stick.style.transform = `translate(${dx}px,${dy}px)`; };
  joyEl.addEventListener('touchstart', (e) => { e.preventDefault(); jid = e.changedTouches[0].identifier; jm(e.changedTouches[0]); }, { passive: false });
  joyEl.addEventListener('touchmove', (e) => { e.preventDefault(); for (const t of e.changedTouches) if (t.identifier === jid) jm(t); }, { passive: false });
  joyEl.addEventListener('touchend', () => { jid = null; joy.x = joy.y = 0; stick.style.transform = ''; });
  const tb = (id, fn) => { const b = $(id); if (b) b.addEventListener('touchstart', (e) => { e.preventDefault(); SFX.init(); if (G.state === 'play') fn(); }, { passive: false }); };
  tb('#tb-atk', playerAttack); tb('#tb-e', useSkillE); tb('#tb-q', useSkillQ); tb('#tb-jmp', handleJumpOrGlide); tb('#tb-f', () => { if (G.interact) G.interact.fn(); });
  addEventListener('touchstart', function once() { $('#touch').classList.remove('hidden'); removeEventListener('touchstart', once); }, { passive: true });
}

let last = performance.now(), fpsA = 0, fpsC = 0, fpsT = 0;
function frame(now) {
  const raw = (now - last) / 1000, dt = Math.min(0.05, Math.max(0.001, raw)); last = now;
  G.t += dt; fpsA += raw; fpsC++; fpsT += raw;
  if (fpsT >= 0.45 && G.showFps) { $('#fps').textContent = `${Math.round(fpsC / fpsA)} FPS`; fpsA = fpsC = fpsT = 0; }
  if (G.state === 'play') { updatePlayer(dt); updateEnemies(dt); }
  updateSky(dt); updateFX(dt); updateCamera(dt);
  if (bloomPass.enabled) composer.render(); else renderer.render(scene, camera);
  if (G.state === 'play' || G.state === 'panel' || G.state === 'dialog') UI.updateHUD(camYaw);
  requestAnimationFrame(frame);
}

try {
  initThree(); bindEvents();
  $('#load-fill').style.width = '100%';
  setTimeout(() => {
    $('#loading').classList.add('hidden'); $('#title').classList.remove('hidden');
    if (hasSave()) $('#btn-continue').style.display = '';
    G.state = 'title'; G.p.y = getWalkHeight(G.p.x, G.p.z);
    requestAnimationFrame(frame);
  }, 180);
} catch (err) {
  console.error(err);
  $('#loading').innerHTML = `<div class="title-box"><div class="logo-text" style="font-size:40px">LỖI WEBGL 3D</div><p>${String(err.message || err)}</p></div>`;
}
