'use strict';
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { TAU, clamp, lerp, lerpAngle, rand, pick, $, el } from './core.js';
import { ELEMENTS, HERO_DEFS, ZONES, WEAPON_POOL, ARTIFACT_SLOTS, ART_SETS, ART_SET_DEFS, ITEMS, COOK_RECIPES, ENEMY_DEFS, QUESTS, SHOP_ITEMS, WEATHER_MODES } from './data.js';
import { defaultWishState, grantHero } from './wish.js';
import { SFX } from './audio.js';
import { createAnimeTextures, createAnimeSky, bakeSkyEnv } from './toon.js';
import { SHARED_UNI, createAnimeGradingPass } from './shaders.js';
import { createChunkStreamer } from './chunks.js';
import { buildOpenWorld, getHeight, getWalkHeight, getZone, revealArea, STATUE, CITY, ISLE, CRAG, SNOW, VOID, WATER_Y } from './world.js';
import { createAnimeHero, animateAnimeHero, createNpcModel, createEnemyModel, animateEnemy, setModelTextures, makeHeroWeapon, makeGlider, addContactShadow } from './models.js';
import { preloadCoreAvatars, buildRealisticHeroInstance, animateRealisticHero, isRealisticMode, setRealisticMode, setCustomAvatarBlobUrl } from './avatars.js';
import {
  makeSlashMesh, makeMagicCircle, makeElementalProjectile, makeImpactSpikes,
  makeAnemoTornado, makePyroDomain, makePyroPhoenix,
  makeCryoLotus, makeLightningBolt, makeLightningArc, makeHydroSwordsGroup,
  makeGeoMeteor, makeGeoStele, makeDendroSanctuary, makeWindBlackhole, makeDashBurst,
  makeShockDome, makeSpikeField, makeElementColumn, makeGroundWave, makeStormCloud,
  makeHitSpark, makeTelegraphRing, makeIceCage, makeStunHalo,
  makeGuideCompanion, makeQuestGuidingBeam, makeQuestBeacon,
  makeHoverBlade, makeWeatherField, makeAbyssArenaVisual,
} from './vfx.js';
import { CAM, camKick, updateCamFx, applyCamPost, camTimeScale, skillCam } from './camfx.js';
import { resolveElementalReaction } from './combat.js';
import { createUI } from './ui.js';
import {
  CLOUD, loadMyAccountBundle, registerAccount, loginAccount, logoutAccount,
  scheduleCloudSave, flushCloudSave, updateMyWorldSettings, findPlayerForInvite,
  sendWorldInvite, fetchPendingInvites, respondWorldInvite, lookupWorldByCodeOrUid,
} from './cloud.js';
import { createCoopEngine } from './coop.js';
import { STORY_ACTS, SIDE_STORIES, defaultStoryState, getActiveStoryAct } from './story.js';
import {
  BUILD_PRESETS, CRAFTED_ACTIVE_SKILLS, CRAFTED_PASSIVE_SKILLS, WEAPON_RECIPES, ALCHEMY_RECIPES,
  rollArtifact, computeHeroDerived, calcPlayerPower, computeScaledEnemyStats, defaultSkillsState,
  hasSet4, getPassiveLevel, getSkillDef, getPassiveDef,
} from './craft.js';
import { WORLD_EVENTS, EVENT_MILESTONES, EVENT_SHOP, defaultEventsState } from './events.js';
import {
  ABYSS_FLOORS, ABYSS_STAR_MILESTONES, ABYSS_BLESSINGS, ACHIEVEMENTS,
  makeEndlessWaveDef, getBlessingDef, rollBlessingChoices, totalAbyssStars,
  defaultAbyssState, defaultAchievementsState,
} from './abyss.js';

const getHeroDef = (id) => HERO_DEFS.find((d) => d.id === id) || HERO_DEFS[0];
const mkWeaponInst = (wd, lvl = 1, refine = 1, uid = null) => ({
  ...wd,
  uid: uid || `wp_${Date.now().toString(36)}_${Math.floor(Math.random() * 99999)}`,
  lvl: lvl || 1,
  refine: refine || 1,
});
function disposeObj(obj) {
  if (!obj) return;
  obj.traverse?.((o) => {
    if (o.geometry?.dispose) o.geometry.dispose();
    if (Array.isArray(o.material)) o.material.forEach((m) => m?.dispose?.());
    else if (o.material?.dispose) o.material.dispose();
  });
}
function movePlayerSafe(dx, dz) {
  let nx = clamp(G.p.x + dx, -100000, 100000);
  let nz = clamp(G.p.z + dz, -100000, 100000);
  for (const c of world.colliders) {
    if (G.p.y >= c.h) continue;
    const ox = nx - c.x, oz = nz - c.z, d = Math.hypot(ox, oz), minD = c.r + 0.65;
    if (d < minD && d > 0.001) { nx = c.x + (ox / d) * minD; nz = c.z + (oz / d) * minD; }
  }
  G.p.x = nx; G.p.z = nz;
  const gy = getWalkHeight(nx, nz);
  if (G.p.grounded || G.p.y < gy) G.p.y = gy;
}

const G = {
  state: 'loading', t: 0, clockMode: 'day', clockTime: 0.25, quality: 'high', drs: true, bloomOn: true, showFps: false, guideOn: true,
  weather: 'clear', weatherT: 110, mountOn: false, introCharge: 100,
  ar: 1, arXp: 0, primo: 0, mora: 0, orbsTaken: 0,
  wish: defaultWishState(),
  maxStam: 100, stam: 100, atkBuffT: 0, critBuffT: 0, emBuffT: 0, counterBoostT: 0, shieldHp: 0, shieldColor: 0xf5c452, kills: 0,
  roster: [], party: [], activeIdx: 0, weapons: [], bag: {}, artBag: [],
  skills: defaultSkillsState(), events: defaultEventsState(),
  abyss: defaultAbyssState(), achievements: defaultAchievementsState(), abyssRun: null,
  dpsLog: [], dpsTotal: 0, dpsLastHitAt: 0,
  stats: { craftedCount: 0, parries: 0, reactions: 0, bossKills: 0, dvalosKills: 0, maxHit: 0, maxCombo: 0, finishers: 0 },
  power: { cp: 480, wl: 0, scaleLvlAdd: 0, hpMult: 1, atkMult: 1, rewardMult: 1 },
  qDone: {}, flags: {}, story: defaultStoryState(), boss: null, enemies: [], projs: [], parts: [], fx: [], texts: [],
  energyOrbs: [], burstFields: [], dendroCores: [], shards: [],
  combo: 0, comboT: 0, hitStop: 0, lockTarget: null, mouseLocked: false,
  p: {
    x: 0, y: 7, z: 44, vx: 0, vy: 0, vz: 0, yaw: Math.PI, grounded: true, gliding: false, climbing: false, swimming: false,
    plunging: false, atkAnim: 0, atkStyle: 'n1', qPoseT: 0, burstZoomT: 0, burstDimT: 0, spin: 0, atkCd: 0, invuln: 0, dashT: 0, comboStep: 0, comboT: 0,
    blocking: false, blockStartT: -9, stunT: 0, poise: 0, poiseDecayT: 0,
  },
  interact: null, shake: 0, zoneId: -1,
};

let renderer, scene, camera, composer, bloomPass, gradingPass, sky, sunLight, hemiLight, skillLight, fieldLight, strikeLight, tex, world, envTex, chunkStreamer, coop;
let footDustT = 0, activeLey = null, liveEvent = null, bossRespawnT = 0, storyPlaying = false, autoSaveT = 0, pendingInviteRow = null;
let guideCompanion = null, guideBeam = null, guideBeacon = null;
let hoverBladeMesh = null, weatherField = null, abyssArenaMesh = null, trainingDummy = null;
let weatherAuraT = 0, weatherBoltT = 0, blessingThunderCd = 0, blessingMeteorStep = 0;
const guideState = { x: 1.2, y: 8.8, z: 42.5, yaw: Math.PI, pulseT: 0, tipT: 0, sparkleT: 0, lastAct: 0 };
const guideProjVec = new THREE.Vector3();
let partPool = null, partSlots = [], partCursor = 0, perfFrame = 0, hudAccum = 0, drsScale = 1.0, drsAccumT = 0, drsFrames = 0, lastSceneDC = 0;
const partDummy = new THREE.Object3D(), partColor = new THREE.Color(), partUp = new THREE.Vector3(0, 1, 0), partVel = new THREE.Vector3();
const MAX_PARTS = 260;
const sunProjVec = new THREE.Vector3();
const heroMeshMap = new Map();
let npcMeshes = [];
let camYaw = 0.22, camPitch = 0.20, camDist = 9.2, camFocus = new THREE.Vector3(0, 8, 44);
const keys = {}, mouse = { down: false, holdT: 0, charged: false, orbit: false, lastX: 0, lastY: 0 }, joy = { x: 0, y: 0 };
let eHold = { active: false, t: 0 };

function ensureHeroMesh(id) {
  if (!heroMeshMap.has(id)) {
    const m = createAnimeHero(id);
    m.root.visible = false;
    scene.add(m.root);
    heroMeshMap.set(id, m);
    if (isRealisticMode()) {
      const placeholder = m;
      buildRealisticHeroInstance(id, makeHeroWeapon, makeGlider, addContactShadow)
        .then((gm) => {
          if (!isRealisticMode()) return;
          if (heroMeshMap.get(id) !== placeholder) return;
          gm.root.visible = placeholder.root.visible;
          gm.root.position.copy(placeholder.root.position);
          gm.root.rotation.copy(placeholder.root.rotation);
          scene.remove(placeholder.root);
          scene.add(gm.root);
          heroMeshMap.set(id, gm);
        })
        .catch((err) => console.warn('GLB fallback to anime:', id, err));
    }
  }
  return heroMeshMap.get(id);
}
function rebuildHeroMeshes() {
  const activeId = G.party[G.activeIdx]?.id;
  heroMeshMap.forEach((m) => scene.remove(m.root));
  heroMeshMap.clear();
  G.party.forEach((h) => ensureHeroMesh(h.id));
  if (activeId) {
    const m = ensureHeroMesh(activeId);
    m.root.visible = true;
    m.root.position.set(G.p.x, G.p.y, G.p.z);
    m.root.rotation.y = G.p.yaw;
  }
}
function activeMesh() { return ensureHeroMesh(G.party[G.activeIdx].id); }

function initParty() {
  // Khởi đầu từ HAI BÀN TAY TRẮNG: 0 Mora, 0 Nguyên Thạch, 0 vật phẩm, 0 vũ khí dự trữ — chỉ có Lữ Khách + Kiếm Cùn!
  G.weapons = [];
  G.bag = {};
  G.artBag = [];
  G.skills = defaultSkillsState();
  G.events = defaultEventsState();
  G.abyss = defaultAbyssState();
  G.achievements = defaultAchievementsState();
  G.abyssRun = null;
  G.mountOn = false;
  G.introCharge = 100;
  G.dpsLog = []; G.dpsTotal = 0; G.dpsLastHitAt = 0;
  G.stats = { craftedCount: 0, parries: 0, reactions: 0, bossKills: 0, dvalosKills: 0, maxHit: 0, maxCombo: 0, finishers: 0 };
  G.primo = 0; G.mora = 0; G.ar = 1; G.arXp = 0; G.orbsTaken = 0; G.maxStam = 100; G.stam = 100; G.kills = 0;
  G.atkBuffT = 0; G.critBuffT = 0; G.emBuffT = 0;
  G.qDone = {}; G.flags = {}; G.wish = defaultWishState(); G.story = defaultStoryState();
  const dull = mkWeaponInst(WEAPON_POOL.find((w) => w.id === 'w_dull_1'), 1, 1);
  const d = getHeroDef('traveler');
  G.roster = [{
    id: d.id, lvl: 1, hp: d.baseHp, maxHp: d.baseHp, atk: d.baseAtk, def: d.baseDef, crit: 0.12,
    energy: d.qCost, eCd: 0, qCd: 0, constel: 0, talents: { na: 1, e: 1, q: 1 }, weapon: dull, arts: {}, loadouts: [null, null, null],
  }];
  G.party = [...G.roster];
  G.activeIdx = 0;
  refreshPowerAndScaleWorld(false);
  G.roster.forEach((h) => { h.hp = h.maxHp; });
  heroMeshMap.forEach((m) => scene.remove(m.root)); heroMeshMap.clear();
  G.party.forEach((h) => ensureHeroMesh(h.id));
  activeMesh().root.visible = true;
}

function recalcHero(h) {
  const prevMax = h.maxHp || 1;
  const ratio = h.hp ? clamp(h.hp / prevMax, 0, 1) : 1;
  const st = computeHeroDerived(h, G);
  Object.assign(h, st);
  h.hp = Math.min(h.maxHp, Math.max(h.hp > 0 ? 1 : 0, Math.round(h.maxHp * ratio)));
}
function refreshPowerAndScaleWorld(notify = false) {
  G.roster.forEach(recalcHero);
  const prevWl = G.power?.wl ?? 0;
  G.power = calcPlayerPower(G);
  // Tự động cập nhật cấp độ & chỉ số quái đang sống trên bản đồ tỉ lệ thuận với Lực Chiến người chơi!
  (G.enemies || []).forEach((e) => {
    if (e.dead || e.eventId) return;
    const def = ENEMY_DEFS[e.type]; if (!def) return;
    const sc = computeScaledEnemyStats(def, G.power);
    const hpRatio = clamp(e.hp / (e.maxHp || 1), 0.05, 1);
    e.lvl = sc.lvl; e.maxHp = sc.maxHp; e.hp = Math.round(sc.maxHp * hpRatio);
    e.atk = sc.atk; e.moraReward = sc.mora; e.arReward = sc.ar;
    if (sc.maxShield > 0) {
      const shR = e.maxShield ? clamp(e.shield / e.maxShield, 0, 1) : 0;
      e.maxShield = sc.maxShield; e.shield = Math.round(sc.maxShield * shR);
    }
    const lvlEl = e.hpNode?.querySelector('.w-lvl');
    if (lvlEl) lvlEl.textContent = `C.${e.lvl}`;
  });
  if (notify && G.power.wl > prevWl) {
    UI.toast(`🌍 <b>Cấp Thế Giới tăng lên WL ${G.power.wl}!</b> Quái toàn bản đồ tự tăng +${G.power.scaleLvlAdd} cấp &amp; thưởng ×${G.power.rewardMult.toFixed(2)}!`, 'gold');
    SFX.play('wish4');
  }
}
const talMult = (h, k) => 1 + (((h.talents && h.talents[k]) || 1) - 1) * (k === 'q' ? 0.15 : k === 'e' ? 0.13 : 0.11);
const talCdMult = (h, k) => {
  const lv = (h.talents && h.talents[k]) || 1;
  return lv >= 15 ? 0.80 : lv >= 10 ? 0.86 : lv >= 6 ? 0.92 : 1.0;
};

function addArXp(n) {
  G.arXp += n;
  let lvUp = false;
  while (G.arXp >= 180 + G.ar * 60) {
    G.arXp -= 180 + G.ar * 60; G.ar++; G.primo += 160; lvUp = true;
    UI.toast(`Hạng Mạo Hiểm tăng lên <b>AR ${G.ar}</b>! +160 Nguyên Thạch`, 'gold');
    SFX.play('chest');
  }
  if (lvUp) refreshPowerAndScaleWorld(true);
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
  checkStoryProgress();
}

/* ----- Hệ Thống Tiến Trình Cốt Truyện 6 Chương Kịch Tính & Tuyển Đồng Đội ----- */
function recruitStoryHero(heroId) {
  if (!heroId || G.roster.some((h) => h.id === heroId)) return;
  const def = getHeroDef(heroId);
  const wDef = WEAPON_POOL.find((w) => w.star === 3 && w.type === def.wType) || WEAPON_POOL[0];
  const h = {
    id: def.id, lvl: 1, hp: def.baseHp, maxHp: def.baseHp, atk: def.baseAtk, def: def.baseDef, crit: 0.12,
    energy: def.qCost, eCd: 0, qCd: 0, constel: 0, talents: { na: 1, e: 1, q: 1 },
    weapon: mkWeaponInst(wDef, 1, 1), arts: {}, loadouts: [null, null, null],
  };
  recalcHero(h); h.hp = h.maxHp;
  G.roster.push(h);
  if (G.party.length < 4) G.party.push(h);
  refreshPowerAndScaleWorld(true);
  ensureHeroMesh(h.id);
  UI.buildPartyBar();
  UI.toast(`🌟 <b>${def.name} (${def.star}★)</b> đã gia nhập đội hình của bạn!`, 'gold');
  SFX.play('wish5');
}

function applyStoryRewards(rw) {
  if (!rw) return;
  if (rw.mora) G.mora += rw.mora;
  if (rw.primo) G.primo += rw.primo;
  if (rw.items) Object.entries(rw.items).forEach(([k, n]) => { G.bag[k] = (G.bag[k] || 0) + n; });
  if (rw.weaponId) {
    const wd = WEAPON_POOL.find((w) => w.id === rw.weaponId);
    if (wd) { G.weapons.push(mkWeaponInst(wd, 1, 1)); UI.toast(`Nhận vũ khí cốt truyện: <b>${wd.name} (${wd.star}★)</b>!`, 'gold'); }
  }
  if (rw.artReward) {
    const art = rollArtifact(rw.artReward.set || pick(ART_SETS), rw.artReward.slot || pick(ARTIFACT_SLOTS).id, rw.artReward.star || 4);
    G.artBag.unshift(art);
    UI.toast(`Nhận Thánh Di Vật: <b>${art.name} (${art.star}★)</b>!`, 'gold');
  }
  if (rw.recruitHero) recruitStoryHero(rw.recruitHero);
  if (rw.title) G.story.title = rw.title;
  if (rw.arXp) addArXp(rw.arXp);
}

function triggerActIntro(act) {
  if (!act || storyPlaying) return;
  if (!G.story.seen) G.story.seen = [];
  const key = `intro_${act.act}`;
  if (G.story.seen.includes(key)) return;
  G.story.seen.push(key);
  if (act.mood && G.clockMode === 'day' && act.mood !== 'void') G.clockMode = act.mood;
  storyPlaying = true;
  UI.playStoryScene(
    `${act.chapter} · ${act.title}`,
    act.introLines,
    () => {
      storyPlaying = false;
      UI.toast(`📖 <b>${act.chapter}: ${act.title}</b> — ${act.objective}`, 'gold');
      saveGame(true);
    },
    (choiceKey, choice) => {
      if (!G.story.choices) G.story.choices = {};
      if (choiceKey) G.story.choices[choiceKey] = choice.id;
      if (choice.path) {
        if (!G.story.path) G.story.path = { light: 0, freedom: 0, shadow: 0 };
        G.story.path[choice.path] = (G.story.path[choice.path] || 0) + 1;
      }
      if (choice.title) { G.story.title = choice.title; UI.toast(`Nhận danh hiệu mới: <b>${choice.title}</b>!`, 'gold'); }
      saveGame();
    }
  );
}

function checkStoryProgress() {
  if (!G.story) G.story = defaultStoryState();
  // Kiểm tra 2 truyền thuyết phụ
  SIDE_STORIES.forEach((ss) => {
    if (G.story.sideDone?.[ss.id]) return;
    if (ss.checkDone(G, world)) {
      if (!G.story.sideDone) G.story.sideDone = {};
      G.story.sideDone[ss.id] = true;
      applyStoryRewards(ss.rewards);
      UI.toast(`📜 Hoàn thành Truyền Thuyết Phụ: <b>${ss.name}</b> (+${ss.rewards.primo}★, +${ss.rewards.mora} Mora)!`, 'gold');
      SFX.play('chest'); saveGame(true);
    }
  });
  if (storyPlaying) return;
  const act = getActiveStoryAct(G.story);
  if (!act) return;
  if (act.checkDone(G, world)) {
    storyPlaying = true;
    const prevAct = act;
    G.story.act = prevAct.act + 1;
    if (prevAct.ambush) {
      prevAct.ambush.types.forEach((tp, idx) => {
        spawnEnemyInstance(tp, prevAct.ambush.x + idx * 3, prevAct.ambush.z + idx * 2);
      });
    }
    UI.playStoryScene(
      `HOÀN THÀNH ${prevAct.chapter} · ${prevAct.title}`,
      prevAct.completeLines,
      () => {
        storyPlaying = false;
        applyStoryRewards(prevAct.rewards);
        const rwTxt = [];
        if (prevAct.rewards?.primo) rwTxt.push(`+${prevAct.rewards.primo}★`);
        if (prevAct.rewards?.mora) rwTxt.push(`+${prevAct.rewards.mora} Mora`);
        UI.toast(`📖 Hoàn thành <b>${prevAct.title}</b> (${rwTxt.join(' · ')})!`, 'gold');
        SFX.play('chest');
        saveGame(true);
        const nextAct = getActiveStoryAct(G.story);
        if (nextAct) setTimeout(() => triggerActIntro(nextAct), 900);
      },
      (choiceKey, choice) => {
        if (!G.story.choices) G.story.choices = {};
        if (choiceKey) G.story.choices[choiceKey] = choice.id;
        if (choice.path) {
          if (!G.story.path) G.story.path = { light: 0, freedom: 0, shadow: 0 };
          G.story.path[choice.path] = (G.story.path[choice.path] || 0) + 1;
        }
        if (choice.title) { G.story.title = choice.title; UI.toast(`Nhận danh hiệu: <b>${choice.title}</b>!`, 'gold'); }
      }
    );
  }
}

function switchHero(idx) {
  if (G.p.stunT > 0 || idx === G.activeIdx || !G.party[idx] || G.party[idx].hp <= 0) return;
  G.p.blocking = false;
  activeMesh().root.visible = false;
  G.activeIdx = idx; G.p.comboStep = 0; G.p.comboT = 0;
  const ah = G.party[idx], def = getHeroDef(ah.id), elH = ELEMENTS[def.el].hex;
  const hm = activeMesh(); hm.root.visible = true;
  hm.root.position.set(G.p.x, G.p.y, G.p.z); hm.root.rotation.y = G.p.yaw;
  burst(G.p.x, G.p.y + 1.2, G.p.z, elH, 16, 4.5);
  SFX.play('switch');
  // XUẤT TRẬN LIÊN KÍCH (Intro Skill) khi đổi tướng lúc giao chiến & thanh Intro đầy 100%!
  const nearCombat = G.state === 'play' && G.enemies.some((e) => !e.dead && !e.dummy && (!G.abyssRun ? !e.abyssId : !!e.abyssId) && Math.hypot(e.x - G.p.x, e.z - G.p.z) < 18);
  if (nearCombat && (G.introCharge || 0) >= 100 && !G.mountOn) {
    G.introCharge = 0;
    G.p.invuln = Math.max(G.p.invuln, 0.45);
    G.p.qPoseT = 0.34;
    addDome(G.p.x, G.p.y, G.p.z, 7.6, elH, 0.56);
    addGroundWave(G.p.x, G.p.y, G.p.z, G.p.yaw, 9.2, elH, TAU, 0.6);
    burst(G.p.x, G.p.y + 1.3, G.p.z, elH, 26, 9);
    castLight('strike', elH, 15, G.p.x, G.p.y + 2.4, G.p.z, 30);
    camKick({ rumble: 0.36, fov: -3.2, radial: 0.06, flash: [elH, 0.22], bloom: 0.24 });
    SFX.play('intro');
    UI.showReaction(`✦ XUẤT TRẬN LIÊN KÍCH · ${def.name.toUpperCase()}!`, ELEMENTS[def.el].color);
    aoePlayer(G.p.x, G.p.z, 8.2, ah.atk * 2.2, def.el, 9, true);
  }
}

function swapPartySlot(slotIdx, heroId) {
  const h = G.roster.find((x) => x.id === heroId); if (!h) return;
  const oldIdx = G.party.findIndex((x) => x.id === heroId);
  if (oldIdx >= 0) {
    const tmp = G.party[slotIdx]; G.party[slotIdx] = h; G.party[oldIdx] = tmp;
  } else {
    if (G.party[slotIdx]) heroMeshMap.get(G.party[slotIdx].id)?.root && (heroMeshMap.get(G.party[slotIdx].id).root.visible = false);
    G.party[slotIdx] = h;
  }
  heroMeshMap.forEach((m) => (m.root.visible = false));
  activeMesh().root.visible = true;
  refreshPowerAndScaleWorld(true);
  UI.buildPartyBar(); UI.toast(`Đã xếp <b>${getHeroDef(heroId).name}</b> vào vị trí #${slotIdx + 1}!`, 'good');
  saveGame();
}

function levelUpHero(heroId) {
  const h = G.roster.find((x) => x.id === heroId); if (!h) return;
  const cost = 600 + h.lvl * 220;
  if (G.mora < cost || h.lvl >= 90) return;
  G.mora -= cost; h.lvl++; refreshPowerAndScaleWorld(true); h.hp = h.maxHp;
  UI.toast(`${getHeroDef(h.id).name} lên Cấp ${h.lvl}!`, 'good'); SFX.play('heal'); checkQuests(); saveGame();
}
function upgradeTalent(heroId, k) {
  const h = G.roster.find((x) => x.id === heroId); if (!h) return;
  if (!h.talents) h.talents = { na: 1, e: 1, q: 1 };
  const lv = h.talents[k] || 1;
  const cost = 700 + lv * 500;
  const bookNeed = lv >= 3 ? Math.floor((lv - 1) / 2) : 0;
  const coreNeed = lv >= 9 ? 1 : 0;
  if (G.mora < cost || (G.bag.talent_book || 0) < bookNeed || (G.bag.boss_core || 0) < coreNeed || lv >= 15) return;
  G.mora -= cost;
  if (bookNeed) G.bag.talent_book -= bookNeed;
  if (coreNeed) G.bag.boss_core -= coreNeed;
  h.talents[k] = lv + 1;
  refreshPowerAndScaleWorld(true);
  UI.toast(`Nâng Thiên phú ${k.toUpperCase()} lên <b>Cấp ${lv + 1}</b>!`, 'good'); SFX.play('heal'); checkQuests(); saveGame();
}
function equipWeapon(heroId, wp) {
  const h = G.roster.find((x) => x.id === heroId); if (!h || !wp || h.weapon === wp) return;
  if (h.weapon && !G.weapons.includes(h.weapon)) G.weapons.push(h.weapon);
  if (!G.weapons.includes(wp)) G.weapons.push(wp);
  h.weapon = wp; refreshPowerAndScaleWorld(true); SFX.play('ui'); checkQuests(); saveGame();
}
function enhanceWeapon(wp) {
  if (!wp) return;
  const lv = wp.lvl || 1;
  const cost = 500 + lv * 380, need = lv >= 4 ? 2 : 1;
  if (lv >= 10 || G.mora < cost) return;
  if ((G.bag.enhance_crystal || 0) >= need) G.bag.enhance_crystal -= need;
  else if ((G.bag.crystal_ore || 0) >= need) G.bag.crystal_ore -= need;
  else return;
  G.mora -= cost; wp.lvl = lv + 1;
  refreshPowerAndScaleWorld(true);
  UI.toast(`⚒ Cường hóa <b>${wp.name}</b> lên <b>Cấp ${wp.lvl}</b>!`, 'gold'); SFX.play('heal'); saveGame();
}
function refineWeapon(wp) {
  if (!wp) return;
  const ref = wp.refine || 1, cost = 1200 * ref, oreNeed = 2 * ref;
  if (ref >= 5 || G.mora < cost || (G.bag.crystal_ore || 0) < oreNeed) return;
  G.mora -= cost; G.bag.crystal_ore -= oreNeed; wp.refine = ref + 1;
  refreshPowerAndScaleWorld(true);
  UI.toast(`✨ Tinh luyện <b>${wp.name}</b> lên <b>R${wp.refine}</b>!`, 'gold'); SFX.play('wish4'); saveGame();
}
function craftWeapon(wpId) {
  const r = WEAPON_RECIPES.find((x) => x.wpId === wpId); if (!r) return;
  const wd = WEAPON_POOL.find((w) => w.id === wpId); if (!wd) return;
  if (G.mora < r.mora || !Object.entries(r.mats).every(([k, n]) => (G.bag[k] || 0) >= n)) return;
  G.mora -= r.mora;
  Object.entries(r.mats).forEach(([k, n]) => (G.bag[k] -= n));
  const crafted = mkWeaponInst(wd, 1, 1);
  G.weapons.unshift(crafted);
  G.stats.craftedCount = (G.stats.craftedCount || 0) + 1;
  UI.toast(`⚒ Rèn thành công <b>${crafted.name} (${crafted.star}★)</b>!`, 'gold'); SFX.play(crafted.star >= 5 ? 'wish5' : 'chest');
  checkQuests(); saveGame(true);
}
function craftArtifact(setName, slotId, star) {
  const is5 = star >= 5;
  const mora = is5 ? 3200 : 1200;
  if (G.mora < mora) return;
  if (is5) {
    if ((G.bag.abyss_shard || 0) < 2 || (G.bag.astral_ore || 0) < 3) return;
    G.bag.abyss_shard -= 2; G.bag.astral_ore -= 3;
  } else {
    if ((G.bag.crystal_ore || 0) < 3 || (G.bag.astral_ore || 0) < 1) return;
    G.bag.crystal_ore -= 3; G.bag.astral_ore -= 1;
  }
  G.mora -= mora;
  const art = rollArtifact(setName, slotId, is5 ? 5 : 4);
  G.artBag.unshift(art);
  G.stats.craftedCount = (G.stats.craftedCount || 0) + 1;
  UI.toast(`💎 Chế tạo thành công <b>${art.name} (${art.star}★)</b>!`, 'gold'); SFX.play(is5 ? 'wish5' : 'chest');
  checkQuests(); saveGame(true);
}
function equipArtifactFromBag(heroId, artUid) {
  const h = G.roster.find((x) => x.id === heroId); if (!h) return;
  const idx = G.artBag.findIndex((a) => a.uid === artUid); if (idx < 0) return;
  const art = G.artBag.splice(idx, 1)[0];
  const prev = h.arts[art.slot];
  if (prev) G.artBag.unshift(prev);
  h.arts[art.slot] = art;
  refreshPowerAndScaleWorld(true);
  UI.toast(`Đã trang bị <b>${art.name}</b> cho ${getHeroDef(h.id).name}!`, 'good'); SFX.play('ui');
  checkQuests(); saveGame();
}
function enhanceEquippedArtifact(heroId, slotId) {
  const h = G.roster.find((x) => x.id === heroId); if (!h || !h.arts?.[slotId]) return;
  const a = h.arts[slotId]; const enh = a.enh || 0;
  const cost = 450 + enh * 320;
  if (enh >= 20 || G.mora < cost || (G.bag.enhance_crystal || 0) < 1) return;
  G.mora -= cost; G.bag.enhance_crystal -= 1; a.enh = enh + 1;
  if (a.enh % 4 === 0 && a.subs?.length) {
    const sub = pick(a.subs);
    sub.val = Math.round(sub.val * 1.28 * 10) / 10;
  }
  refreshPowerAndScaleWorld(true);
  UI.toast(`💎 Cường hóa <b>${a.name}</b> lên <b>+${a.enh}</b>!`, 'gold'); SFX.play('heal');
  checkQuests(); saveGame();
}
function craftSkill(skillId) {
  const sk = getSkillDef(skillId) || getPassiveDef(skillId); if (!sk) return;
  if (G.skills.owned.includes(skillId)) return;
  if (G.mora < sk.mora || !Object.entries(sk.craftMats).every(([k, n]) => (G.bag[k] || 0) >= n)) return;
  G.mora -= sk.mora;
  Object.entries(sk.craftMats).forEach(([k, n]) => (G.bag[k] -= n));
  G.skills.owned.push(skillId);
  G.skills.levels[skillId] = 1;
  if (getSkillDef(skillId) && !G.skills.active) G.skills.active = skillId;
  if (getPassiveDef(skillId) && G.skills.passives.length < 2) G.skills.passives.push(skillId);
  G.stats.craftedCount = (G.stats.craftedCount || 0) + 1;
  refreshPowerAndScaleWorld(true);
  UI.toast(`✨ Chế tạo thành công kỹ năng <b>${sk.name}</b>!`, 'gold'); SFX.play(sk.star >= 5 ? 'wish5' : 'wish4');
  checkQuests(); saveGame(true);
}
function equipCraftedSkill(skillId) {
  if (!G.skills.owned.includes(skillId) || !getSkillDef(skillId)) return;
  G.skills.active = skillId;
  refreshPowerAndScaleWorld(true);
  UI.toast(`⚡ Đã gắn <b>${getSkillDef(skillId).name}</b> vào phím [V]!`, 'good'); SFX.play('ui'); saveGame();
}
function toggleCraftedPassive(pid) {
  if (!G.skills.owned.includes(pid) || !getPassiveDef(pid)) return;
  const idx = G.skills.passives.indexOf(pid);
  if (idx >= 0) G.skills.passives.splice(idx, 1);
  else {
    if (G.skills.passives.length >= 2) G.skills.passives.shift();
    G.skills.passives.push(pid);
  }
  refreshPowerAndScaleWorld(true);
  SFX.play('ui'); saveGame();
}
function upgradeCraftedSkill(skillId) {
  const sk = getSkillDef(skillId) || getPassiveDef(skillId); if (!sk || !G.skills.owned.includes(skillId)) return;
  const lv = G.skills.levels[skillId] || 1;
  const isAct = !!getSkillDef(skillId);
  const cost = (isAct ? 900 : 850) + lv * (isAct ? 650 : 550);
  const scNeed = lv >= 3 ? 1 : 0;
  if (lv >= 10 || G.mora < cost || (G.bag.skill_scroll || 0) < scNeed) return;
  G.mora -= cost; if (scNeed) G.bag.skill_scroll -= scNeed;
  G.skills.levels[skillId] = lv + 1;
  refreshPowerAndScaleWorld(true);
  UI.toast(`✨ Nâng <b>${sk.name}</b> lên <b>Cấp ${lv + 1}</b>!`, 'gold'); SFX.play('heal');
  checkQuests(); saveGame();
}
function craftAlchemy(itemId) {
  const r = ALCHEMY_RECIPES.find((x) => x.id === itemId); if (!r) return;
  if (G.mora < r.mora || !Object.entries(r.mats).every(([k, n]) => (G.bag[k] || 0) >= n)) return;
  G.mora -= r.mora; Object.entries(r.mats).forEach(([k, n]) => (G.bag[k] -= n));
  G.bag[itemId] = (G.bag[itemId] || 0) + 1;
  G.stats.craftedCount = (G.stats.craftedCount || 0) + 1;
  UI.toast(`🧪 Luyện thành công <b>${ITEMS[itemId].name}</b>!`, 'good'); SFX.play('cook');
  checkQuests(); saveGame();
}
function applyBuildPreset(heroId, presetId) {
  const h = G.roster.find((x) => x.id === heroId);
  const bp = BUILD_PRESETS.find((x) => x.id === presetId);
  if (!h || !bp) return;
  let swapped = 0;
  ARTIFACT_SLOTS.forEach((sl) => {
    const cur = h.arts[sl.id];
    const pool = G.artBag.filter((a) => a.slot === sl.id && a.set === bp.set).sort((a, b) => (b.star * 100 + (b.enh || 0)) - (a.star * 100 + (a.enh || 0)));
    if (pool.length && (!cur || cur.set !== bp.set || pool[0].star > cur.star)) {
      equipArtifactFromBag(heroId, pool[0].uid);
      swapped++;
    }
  });
  if (G.skills.owned.includes(bp.recSkill)) G.skills.active = bp.recSkill;
  const ownedPass = bp.recPassives.filter((p) => G.skills.owned.includes(p));
  if (ownedPass.length) G.skills.passives = ownedPass.slice(0, 2);
  refreshPowerAndScaleWorld(true);
  UI.toast(swapped > 0 ? `🎯 Đã áp dụng Lối Build <b>${bp.name}</b> (${swapped} Thánh Di Vật khớp bộ)!` : `🎯 Đã đồng bộ Lối Build <b>${bp.name}</b>! Chế thêm TDV bộ <b>${bp.set}</b> trong Lò Rèn [K] để đủ 4 món!`, 'gold');
  SFX.play('ui'); saveGame();
}
function saveBuildLoadout(heroId, idx) {
  const h = G.roster.find((x) => x.id === heroId); if (!h) return;
  if (!h.loadouts) h.loadouts = [null, null, null];
  const topSet = (h.activeSets || [])[0]?.name || 'Tùy biến';
  h.loadouts[idx] = {
    label: `${topSet} (${h.cp || 0} CP)`,
    wId: h.weapon?.id,
    artUids: Object.fromEntries(Object.entries(h.arts || {}).map(([sl, a]) => [sl, a?.uid]).filter(([, u]) => !!u)),
    activeSkill: G.skills.active,
    passives: [...(G.skills.passives || [])],
  };
  UI.toast(`💾 Đã lưu Loadout #${idx + 1} cho ${getHeroDef(h.id).name}!`, 'good'); SFX.play('ui'); saveGame();
}
function loadBuildLoadout(heroId, idx) {
  const h = G.roster.find((x) => x.id === heroId);
  const lo = h?.loadouts?.[idx]; if (!h || !lo) return;
  if (lo.wId) {
    const wp = G.weapons.find((w) => w.id === lo.wId);
    if (wp) h.weapon = wp;
  }
  Object.values(lo.artUids || {}).forEach((uid) => {
    if (G.artBag.some((a) => a.uid === uid)) equipArtifactFromBag(heroId, uid);
  });
  if (lo.activeSkill && G.skills.owned.includes(lo.activeSkill)) G.skills.active = lo.activeSkill;
  if (Array.isArray(lo.passives)) G.skills.passives = lo.passives.filter((p) => G.skills.owned.includes(p)).slice(0, 2);
  refreshPowerAndScaleWorld(true);
  UI.toast(`⚡ Đã nạp Loadout #${idx + 1} (${lo.label})!`, 'gold'); SFX.play('switch'); saveGame();
}
function buyShopItem(id) {
  const it = SHOP_ITEMS.find((x) => x.id === id); if (!it) return;
  if ((G.wish[it.cur] || 0) < it.cost) return;
  G.wish[it.cur] -= it.cost;
  if (it.give?.intertwined) G.wish.intertwined += it.give.intertwined;
  if (it.give?.acquaint) G.wish.acquaint += it.give.acquaint;
  if (it.give?.mora) G.mora += it.give.mora;
  if (it.heroId) { grantHero(G, it.heroId); G.party.forEach((h) => ensureHeroMesh(h.id)); refreshPowerAndScaleWorld(true); UI.buildPartyBar(); }
  if (it.wpId) G.weapons.push(mkWeaponInst(WEAPON_POOL.find((w) => w.id === it.wpId), 1, 1));
  UI.toast(`Đã đổi: <b>${it.name}</b>!`, 'gold'); SFX.play('chest'); saveGame();
}
function claimMail() {
  if (G.wish.mailClaimed) return;
  G.wish.mailClaimed = true; G.primo += 1600; G.wish.intertwined += 10;
  UI.toast('Nhận Thư Chào Mừng: <b>+1600 Nguyên Thạch & +10 Mối Duyên Vương Vấn</b>!', 'gold');
  SFX.play('wish5'); saveGame();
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
  G.bag[id]--; const h = G.party[G.activeIdx];
  if (d.heal) { h.hp = Math.min(h.maxHp, h.hp + h.maxHp * d.heal); UI.toast(`Hồi HP cho ${getHeroDef(h.id).name}!`, 'good'); }
  if (d.stam) G.stam = Math.min(G.maxStam, G.stam + d.stam);
  if (d.atkBuff) { G.atkBuffT = 30; UI.toast('+28% ATK toàn đội trong 30s!', 'rare'); }
  if (d.critBuff) { G.critBuffT = d.critBuff; refreshPowerAndScaleWorld(false); UI.toast('💥 +22% Tỷ Lệ Bạo & +35% ST Bạo trong 60s!', 'gold'); }
  if (d.emBuff) { G.emBuffT = d.emBuff; refreshPowerAndScaleWorld(false); UI.toast('⚡ +35% ST Phản Ứng & +120 EM trong 60s!', 'rare'); }
  if (d.shieldPct) { G.shieldHp = Math.max(G.shieldHp, h.maxHp * d.shieldPct); G.shieldColor = 0xffd866; UI.toast('🛡 Đan Dược Kim Cương: Bọc Khiên 42% HP!', 'gold'); }
  if (d.fullEnergy) { G.party.forEach((m) => (m.energy = getHeroDef(m.id).qCost)); UI.toast('⚡ Linh Dịch Nạp Nộ: Nạp đầy 100% Nộ Q toàn đội!', 'gold'); }
  SFX.play('heal'); saveGame();
}

function teleportTo(wpId) {
  const wp = world.waypoints.find((w) => w.id === wpId); if (!wp || !wp.unlocked) return;
  G.p.x = wp.x + 2.2; G.p.z = wp.z + 2.2; G.p.y = Math.max(getWalkHeight(G.p.x, G.p.z), wp.y);
  G.p.vx = G.p.vy = G.p.vz = 0; G.p.gliding = false; G.p.climbing = false; G.p.plunging = false;
  camFocus.set(G.p.x, G.p.y + 1.5, G.p.z); revealArea(world, G.p.x, G.p.z, 52);
  burst(G.p.x, G.p.y + 1.2, G.p.z, 0x7df7ff, 28, 6.5);
  UI.toast(`Đã dịch chuyển tới <b>${wp.name}</b>`, 'good'); SFX.play('teleport');
}

/* ----- VFX, Pool Tia Lửa Kéo Giãn 0-GC, Hạt Năng Lượng, Hạt Thảo & Mảnh Khiên Kết Tinh ----- */
const pGeo = new THREE.ConeGeometry(0.052, 0.78, 4);
function initParticlePool() {
  const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  partPool = new THREE.InstancedMesh(pGeo, mat, MAX_PARTS);
  partPool.frustumCulled = false;
  partSlots = [];
  partDummy.scale.setScalar(0); partDummy.updateMatrix();
  for (let i = 0; i < MAX_PARTS; i++) {
    partSlots.push({ active: false, x: 0, y: -999, z: 0, vx: 0, vy: 0, vz: 0, life: 0, max: 1 });
    partPool.setMatrixAt(i, partDummy.matrix);
    partPool.setColorAt(i, partColor.setHex(0xffffff));
  }
  partPool.instanceMatrix.needsUpdate = true;
  if (partPool.instanceColor) partPool.instanceColor.needsUpdate = true;
  scene.add(partPool);
}
function burst(x, y, z, colorHex, n = 14, spd = 5) {
  if (!partPool) return;
  const count = (G.quality === 'low' || G.quality === 'smooth') ? Math.max(3, Math.ceil(n * 0.55)) : n;
  partColor.setHex(colorHex);
  for (let i = 0; i < count; i++) {
    const slot = partSlots[partCursor];
    const idx = partCursor;
    partCursor = (partCursor + 1) % MAX_PARTS;
    const a = rand(0, TAU), sp = rand(0.3, 1) * spd, maxL = rand(0.35, 0.72);
    slot.active = true; slot.x = x; slot.y = y; slot.z = z;
    slot.vx = Math.cos(a) * sp; slot.vy = rand(1.5, spd); slot.vz = Math.sin(a) * sp;
    slot.life = maxL; slot.max = maxL;
    partPool.setColorAt(idx, partColor);
  }
  if (partPool.instanceColor) partPool.instanceColor.needsUpdate = true;
}
function addRing(x, y, z, maxR, dur, hex) {
  const m = new THREE.Mesh(new THREE.RingGeometry(0.7, 1.0, 32), new THREE.MeshBasicMaterial({ color: hex, side: THREE.DoubleSide, transparent: true, opacity: 0.9, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, y + 0.18, z); scene.add(m);
  G.fx.push({ mesh: m, maxR, t: 0, dur, kind: 'ring' });
}
function addSlashArc(x, y, z, yaw, innerR, outerR, dur, hex, tiltX = -Math.PI / 2, tiltZ = 0, arcSpan = 3.0) {
  const m = makeSlashMesh(innerR, outerR, hex, tiltX, yaw - Math.PI / 2 + tiltZ, arcSpan);
  m.position.set(x, y, z); scene.add(m);
  G.fx.push({ mesh: m, maxR: 1.28, t: 0, dur, kind: 'slash' });
}
function addSpikesFX(x, y, z, r, hex, dur = 0.62) {
  const g = makeImpactSpikes(x, y, z, r, hex, 8); scene.add(g);
  G.fx.push({ mesh: g, maxR: 1.25, t: 0, dur, kind: 'groupFade' });
}
function addLightningArcFX(x1, y1, z1, x2, y2, z2, hex, dur = 0.30) {
  const a = makeLightningArc(x1, y1, z1, x2, y2, z2, hex); scene.add(a);
  G.fx.push({ mesh: a, t: 0, dur, kind: 'groupFade' });
}
function triggerBurstFlash(elHex, heroName = '', skillName = '', elKey = 'anemo') {
  const hexStr = '#' + elHex.toString(16).padStart(6, '0');
  const bf = $('#burst-flash');
  if (bf) { bf.style.setProperty('--bfcol', hexStr + '88'); bf.classList.remove('show'); void bf.offsetWidth; bf.classList.add('show'); }
  const bc = $('#burst-cutin');
  if (bc && heroName) {
    bc.style.setProperty('--bcCol', hexStr);
    $('#bc-hero').textContent = heroName.toUpperCase();
    $('#bc-skill').textContent = skillName.toUpperCase();
    $('#bc-ico').innerHTML = `<svg class="ic"><use href="#i-${elKey}"/></svg>`;
    bc.classList.remove('hidden', 'show'); void bc.offsetWidth; bc.classList.add('show');
  }
}
function addMagicWave(x, y, z, r, dur, hex) {
  const m = makeMagicCircle(r, hex); m.position.set(x, y + 0.16, z); scene.add(m);
  G.fx.push({ mesh: m, maxR: 1.25, t: 0, dur, kind: 'magic' });
}
function addBoltFX(x, y, z, h, hex, dur = 0.36) {
  const b = makeLightningBolt(x, y, z, h, hex); scene.add(b);
  G.fx.push({ mesh: b, t: 0, dur, kind: 'groupFade' });
}
function addDashRing(x, y, z, yaw, hex) {
  const d = makeDashBurst(x, y, z, yaw, hex); scene.add(d);
  G.fx.push({ mesh: d, maxR: 2.3, t: 0, dur: 0.34, kind: 'groupRing' });
}
function addPillar(x, y, z, r, h, dur, hex) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.55, r, h, 16, 1, true), new THREE.MeshBasicMaterial({ color: hex, side: THREE.DoubleSide, transparent: true, opacity: 0.72, depthWrite: false }));
  m.position.set(x, y + h / 2, z); scene.add(m);
  G.fx.push({ mesh: m, t: 0, dur, kind: 'pillar' });
}
/* ----- Helper VFX nâng cao: vòm xung kích, cọc mọc từ đất, cột nguyên tố, sóng quét, đèn động & hẹn giờ ----- */
function addDome(x, y, z, r, hex, dur = 0.8) {
  const m = makeShockDome(r, hex); m.position.set(x, y, z); m.scale.setScalar(0.25); scene.add(m);
  G.fx.push({ mesh: m, t: 0, dur, kind: 'dome' });
}
function addSpikes(x, y, z, yaw, hex, opts, dur = 1.0) {
  const g = makeSpikeField(x, y, z, yaw, hex, opts); scene.add(g);
  g.children.forEach((c) => c.scale.set(1, 0.001, 1));
  G.fx.push({ mesh: g, t: 0, dur, kind: 'eruption' });
}
function addColumn(x, y, z, r, h, colA, colB, dur = 0.85) {
  const m = makeElementColumn(r, h, colA, colB); m.position.set(x, y, z); m.scale.set(1, 0.001, 1); scene.add(m);
  G.fx.push({ mesh: m, t: 0, dur, kind: 'column' });
}
function addGroundWave(x, y, z, yaw, range, hex, span = TAU, dur = 0.65) {
  const m = makeGroundWave(range, hex, span, yaw); m.position.set(x, y + 0.22, z); scene.add(m);
  G.fx.push({ mesh: m, t: 0, dur, kind: 'wave' });
}
function castLight(which, hex, intensity, x, y, z, dist = 26) {
  const L = which === 'field' ? fieldLight : strikeLight; if (!L) return;
  L.color.setHex(hex); L.intensity = intensity; L.distance = dist; L.position.set(x, y, z);
}
function after(sec, fn) { (G.delayed || (G.delayed = [])).push({ t: sec, fn }); }
function addHitSpark(x, y, z, hex, crit = false) {
  const sp = makeHitSpark(hex, crit); sp.position.set(x, y, z); sp.scale.setScalar(0.3); scene.add(sp);
  G.fx.push({ mesh: sp, t: 0, dur: crit ? 0.34 : 0.24, kind: 'hitSpark' });
}
function addTelegraph(x, y, z, r = 2.6, dur = 0.42) {
  const tg = makeTelegraphRing(r); tg.position.set(x, y + 0.14, z); scene.add(tg);
  G.fx.push({ mesh: tg, t: 0, dur, kind: 'telegraph' });
}

function spawnEnergyParticles(x, y, z, elType, count = 3) {
  const hex = ELEMENTS[elType].hex;
  for (let i = 0; i < count; i++) {
    const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), new THREE.MeshBasicMaterial({ color: hex }));
    m.position.set(x + rand(-1.2, 1.2), y + rand(0.6, 1.8), z + rand(-1.2, 1.2)); scene.add(m);
    G.energyOrbs.push({ mesh: m, x: m.position.x, y: m.position.y, z: m.position.z, el: elType, t: 0 });
  }
}
function spawnDendroCore(x, y, z, dmg) {
  const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 1), new THREE.MeshBasicMaterial({ color: 0x7be856 }));
  m.position.set(x + rand(-1, 1), y + 0.5, z + rand(-1, 1)); scene.add(m);
  G.dendroCores.push({ mesh: m, x: m.position.x, y: m.position.y, z: m.position.z, dmg, life: 1.6 });
}
function spawnShard(x, y, z, elType) {
  const hex = ELEMENTS[elType].hex;
  const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.38, 0), new THREE.MeshBasicMaterial({ color: hex }));
  m.position.set(x + rand(-1.4, 1.4), y + 0.65, z + rand(-1.4, 1.4)); scene.add(m);
  G.shards.push({ mesh: m, x: m.position.x, y: m.position.y, z: m.position.z, el: elType, life: 12 });
}
function addFloat(x, y, z, txt, color, cls = '') {
  const n = el('div', 'w-dmg ' + cls, txt); n.style.color = color;
  $('#world-ui').appendChild(n);
  G.texts.push({ x, y, z, vy: 2.2, life: 0.95, max: 0.95, node: n });
}

function lockMouse() {
  try {
    const cv = $('#gl');
    if (G.state === 'play' && document.pointerLockElement !== cv && cv.requestPointerLock) {
      const p = cv.requestPointerLock();
      if (p && p.catch) p.catch(() => {});
    }
  } catch { /* ignore sandbox lock restrictions */ }
}
function unlockMouse() {
  try { if (document.pointerLockElement) document.exitPointerLock(); } catch { /* ignore */ }
}
function updateLockUI() {
  const locked = document.pointerLockElement === $('#gl');
  G.mouseLocked = locked;
  const ret = $('#reticle'), lh = $('#lock-hint');
  if (ret) ret.classList.toggle('hidden', !(locked && G.state === 'play'));
  if (lh) {
    lh.classList.toggle('hidden', G.state !== 'play');
    lh.classList.toggle('free', !locked);
    lh.textContent = locked ? 'Đã khóa chuột · Ctrl Trái: Mở' : 'Chuột tự do · Ctrl Trái / Click: Khóa';
  }
}

function spawnEnemyInstance(type, x, z, chunkKey = null, leyId = null, eventId = null, abyssOpts = null) {
  const d = ENEMY_DEFS[type]; if (!d) return null;
  let sc = computeScaledEnemyStats(d, G.power);
  if (abyssOpts) {
    sc = {
      lvl: Math.min(130, d.lvl + (abyssOpts.lvlAdd || 0)),
      maxHp: Math.round(d.hp * (abyssOpts.hpMult || 1)),
      atk: Math.round(d.atk * (abyssOpts.atkMult || 1)),
      maxShield: d.shield ? Math.round(d.shield * Math.min(4.0, (abyssOpts.hpMult || 1) * 0.65)) : 0,
      mora: 0,
      ar: 0,
    };
  }
  const y = getHeight(x, z);
  const model = createEnemyModel(type, d.el);
  model.root.position.set(x, y, z); scene.add(model.root);
  const hpNode = el('div', 'w-hp', `<div class="w-aura"></div><div class="w-lvl">${d.dummy ? 'THỬ ST' : `C.${sc.lvl}`}</div><div class="wb"><i></i></div>` + (sc.maxShield ? '<div class="wsh"><i style="background:#7ce6ff"></i></div>' : ''));
  hpNode.style.display = 'none'; $('#world-ui').appendChild(hpNode);
  const e = {
    type, name: d.name, campId: null, chunkKey, leyId, eventId, abyssId: abyssOpts?.abyssId || null,
    dummy: !!d.dummy, x, y, z, vx: 0, vz: 0,
    hp: sc.maxHp, maxHp: sc.maxHp, atk: sc.atk, lvl: sc.lvl, r: d.r, el: d.el, aura: d.el || null, auraT: d.el ? 999 : 0,
    shield: sc.maxShield, maxShield: sc.maxShield, shieldEl: d.shieldEl || null, ranged: !!d.ranged,
    moraReward: sc.mora, arReward: sc.ar,
    phase: 1, atkSeq: 0, poise: 0, invulnT: 0, dashChargeT: 0, dashVx: 0, dashVz: 0,
    frozen: 0, defShred: 0, burning: 0, electroCharged: 0, dotT: 0, state: 'idle', cd: rand(1.0, 2.2), seed: rand(0, 10), dead: false, model, hpNode,
  };
  G.enemies.push(e);
  return e;
}
function spawnTrainingDummy() {
  if (trainingDummy && !trainingDummy.dead) return trainingDummy;
  trainingDummy = spawnEnemyInstance('training_dummy', 9.5, 35.5);
  return trainingDummy;
}
function despawnChunkEnemies(chunkKey) {
  for (let i = G.enemies.length - 1; i >= 0; i--) {
    const e = G.enemies[i];
    if (e.chunkKey === chunkKey && !e.leyId) {
      scene.remove(e.model.root); e.hpNode?.remove();
      if (e.iceCage) { scene.remove(e.iceCage); e.iceCage = null; }
      if (e.stunHalo) { scene.remove(e.stunHalo); e.stunHalo = null; }
      if (G.lockTarget === e) G.lockTarget = null;
      G.enemies.splice(i, 1);
    }
  }
}
function flashSkillLight(elHex, intensity = 5.5) {
  if (!skillLight) return;
  skillLight.color.setHex(elHex);
  skillLight.intensity = intensity;
  skillLight.position.set(G.p.x, G.p.y + 1.9, G.p.z);
}
function autoFaceNearest(range = 12) {
  let tgt = G.lockTarget && !G.lockTarget.dead ? G.lockTarget : null;
  if (!tgt) {
    let bestD = range;
    for (const e of G.enemies) {
      if (e.dead) continue;
      const d = Math.hypot(e.x - G.p.x, e.z - G.p.z);
      if (d < bestD) { bestD = d; tgt = e; }
    }
    if (coop?.isPvp()) {
      for (const rm of coop.getRemotes()) {
        const d = Math.hypot(rm.x - G.p.x, rm.z - G.p.z);
        if (d < bestD) { bestD = d; tgt = rm; }
      }
    }
  }
  if (tgt) G.p.yaw = Math.atan2(tgt.x - G.p.x, tgt.z - G.p.z);
}
function setBlocking(on) {
  if (!on) { G.p.blocking = false; return; }
  if (G.state !== 'play' || G.p.stunT > 0 || !G.p.grounded || G.p.gliding || G.p.swimming || G.p.climbing || G.stam < 5) return;
  if (!G.p.blocking) {
    G.p.blocking = true;
    G.p.blockStartT = G.t;
    eHold.active = false;
    mouse.down = false;
    mouse.charged = false;
    autoFaceNearest(12);
    SFX.play('ui');
  }
}
function applyPlayerStun(dur = 1.35, reason = 'BỊ CHOÁNG!') {
  G.p.stunT = Math.max(G.p.stunT, dur);
  G.p.blocking = false;
  G.p.gliding = false;
  G.p.climbing = false;
  G.p.plunging = false;
  G.p.poise = 0;
  G.p.atkAnim = 0;
  G.p.spin = 0;
  eHold.active = false;
  mouse.down = false;
  mouse.charged = false;
  skillCam('stun', G.party[G.activeIdx]?.id, 0xffe46b);
  SFX.play('stun');
  UI.showReaction(reason, '#ffe46b');
  addFloat(G.p.x, G.p.y + 2.45, G.p.z, '💫 CHOÁNG!', '#ffe46b', 'react');
  burst(G.p.x, G.p.y + 1.85, G.p.z, 0xffe46b, 18, 6.5);
}
function togglePvpMode() {
  if (CLOUD.isGuest) {
    UI.toast('Chỉ Chủ Thế Giới mới có thể bật/tắt Đấu Trường PvP!', 'rare');
    return;
  }
  coop?.setPvpMode(!coop.isPvp());
}
function toggleLockTarget() {
  if (G.lockTarget && !G.lockTarget.dead) { G.lockTarget = null; UI.toast('Đã tắt khóa mục tiêu', ''); return; }
  let best = null, bestD = 30;
  for (const e of G.enemies) {
    if (e.dead) continue;
    const d = Math.hypot(e.x - G.p.x, e.z - G.p.z);
    if (d < bestD) { bestD = d; best = e; }
  }
  if (best) { G.lockTarget = best; UI.toast(`Khóa mục tiêu: <b>${best.name}</b>`, 'good'); SFX.play('ui'); }
  else UI.toast('Không có quái trong tầm 30m', '');
}
function triggerLeyLine(ley) {
  if (ley.active || ley.done) return;
  ley.active = true; activeLey = ley;
  UI.toast(`Kích hoạt <b>Hoa Địa Mạch</b>! Hạ 3 quái để nhận kho báu!`, 'gold');
  SFX.play('react'); addRing(ley.x, ley.y + 0.3, ley.z, 8.5, 0.7, ley.isGold ? 0xffd65c : 0x5cc8ff);
  const pool = ley.isGold ? ['mitachurl', 'slime_pyro', 'hili_archer'] : ['abyss_mage', 'slime_cryo', 'hilichurl'];
  ley.rem = 3;
  pool.forEach((tp, idx) => {
    const a = (idx / 3) * TAU;
    const sx = ley.x + Math.cos(a) * 5.2, sz = ley.z + Math.sin(a) * 5.2;
    spawnEnemyInstance(tp, sx, sz, null, ley.id);
    burst(sx, getHeight(sx, sz) + 1.2, sz, ley.isGold ? 0xffd65c : 0x5cc8ff, 14, 5);
  });
}

/* ----- Spawning & Combat + All 10 Reactions ----- */
function spawnEnemies() {
  G.enemies.forEach((e) => {
    scene.remove(e.model.root); e.hpNode?.remove();
    if (e.iceCage) scene.remove(e.iceCage);
    if (e.stunHalo) scene.remove(e.stunHalo);
  });
  G.enemies = []; G.boss = null;
  world.spawns.forEach((sp) => {
    const d = ENEMY_DEFS[sp.type], sc = computeScaledEnemyStats(d, G.power), y = getHeight(sp.x, sp.z);
    const model = createEnemyModel(sp.type, d.el);
    model.root.position.set(sp.x, y, sp.z); scene.add(model.root);
    const hpNode = el('div', 'w-hp', `<div class="w-aura"></div><div class="w-lvl">C.${sc.lvl}</div><div class="wb"><i></i></div>` + (sc.maxShield ? '<div class="wsh"><i style="background:#7ce6ff"></i></div>' : ''));
    hpNode.style.display = 'none'; $('#world-ui').appendChild(hpNode);
    const e = {
      type: sp.type, name: d.name, campId: sp.campId, x: sp.x, y, z: sp.z, vx: 0, vz: 0,
      hp: sc.maxHp, maxHp: sc.maxHp, atk: sc.atk, lvl: sc.lvl, r: d.r, el: d.el, aura: d.el || null, auraT: d.el ? 999 : 0,
      shield: sc.maxShield, maxShield: sc.maxShield, shieldEl: d.shieldEl || null, ranged: !!d.ranged,
      moraReward: sc.mora, arReward: sc.ar,
      frozen: 0, defShred: 0, burning: 0, electroCharged: 0, dotT: 0, state: 'idle', cd: rand(1.0, 2.2), seed: rand(0, 10), dead: false, model, hpNode,
    };
    if (d.boss) G.boss = e;
    G.enemies.push(e);
  });
}

function damageEnemy(e, rawDmg, elType, kb = 4, sx = G.p.x, sz = G.p.z, heavy = false, allowReaction = true, opts = {}) {
  if (!e || e.dead || (e.invulnT || 0) > 0) return;
  if (G.abyssRun && !e.abyssId) return;
  if (!G.abyssRun && e.abyssId) return;
  const ah = G.party[G.activeIdx];
  const bless = G.abyssRun?.blessings || [];
  const inPyroField = G.burstFields.some((f) => f.kind === 'pyroField' && Math.hypot(G.p.x - f.x, G.p.z - f.z) < 9.5);
  const comboMult = 1 + Math.min(0.4, G.combo * 0.02);
  const cntMult = G.counterBoostT > 0 ? (bless.includes('bl_parry_god') ? 1.75 : hasSet4(ah, 'Truy Hồn Tốc Chiến') ? 1.65 : 1.45) : 1;
  const heavySetMult = (heavy && hasSet4(ah, 'Hồi Ức Bạo Kích')) ? 1.18 : 1;
  const wxElMult = (G.weather === 'storm' && elType === 'electro') ? 1.2 : (G.weather === 'snow' && elType === 'cryo') ? 1.2 : 1;
  const blMult = (bless.includes('bl_glass_cannon') ? 1.65 : 1)
    * ((bless.includes('bl_aegis_thorns') && G.shieldHp > 0) ? 1.45 : 1)
    * ((bless.includes('bl_frost_shatter') && (e.stunT > 0 || e.frozen > 0)) ? 1.55 : 1);
  const buff = (G.atkBuffT > 0 ? 1.28 : 1) * cntMult * (inPyroField ? 1.25 : 1) * comboMult * heavySetMult * wxElMult * blMult;
  const crit = opts.forceCrit ? true : (Math.random() < ah.crit);
  const critMult = crit ? (1 + (ah.critDmg || 0.75)) : 1;
  let dmg = rawDmg * buff * critMult * (e.defShred > 0 ? 1.4 : 1);
  G.combo++; G.comboT = 3.8;
  G.introCharge = Math.min(100, (G.introCharge || 0) + 4);
  if (G.combo > (G.stats.maxCombo || 0)) G.stats.maxCombo = G.combo;
  e.hitRecoil = 0.22;
  const isBossLike = e.type === 'boss' || e.type === 'event_overlord' || e.type === 'abyss_sovereign';
  const sparkHex = elType ? ELEMENTS[elType].hex : 0xfff0b0;
  addHitSpark(e.x + rand(-0.3, 0.3), e.y + (isBossLike ? 3.8 : 1.35), e.z + rand(-0.3, 0.3), sparkHex, crit);
  if (crit) {
    G.hitStop = Math.max(G.hitStop, 0.028); skillCam('crit', ah.id, sparkHex);
    if (getPassiveLevel(G, 'ps_crit_shock') > 0) addRing(e.x, e.y + 0.3, e.z, 3.6, 0.28, 0xff9466);
    if (bless.includes('bl_thunder_crit') && blessingThunderCd <= 0 && allowReaction) {
      blessingThunderCd = 0.8;
      addBoltFX(e.x, e.y, e.z, 20, 0xc48aff, 0.38);
      after(0.05, () => { if (!e.dead) damageEnemy(e, ah.atk * 1.65, 'electro', 2, e.x, e.z, false, false); });
    }
  }
  if (bless.includes('bl_meteor_combo') && allowReaction && G.combo > 0 && G.combo % 5 === 0 && blessingMeteorStep !== G.combo) {
    blessingMeteorStep = G.combo;
    addColumn(e.x, e.y, e.z, 1.8, 12, 0xff3c0a, 0xffe46b, 0.65);
    addDome(e.x, e.y, e.z, 4.8, 0xff8032, 0.45);
    after(0.08, () => aoePlayer(e.x, e.z, 5.2, ah.atk * 2.5, 'pyro', 7, true));
  }

  if (e.shield > 0) {
    const shMult = (elType === 'pyro' && e.shieldEl === 'cryo') ? 2.6 : (elType ? 1.25 : 0.4);
    e.shield = Math.max(0, e.shield - dmg * shMult);
    addFloat(e.x, e.y + 2.2, e.z, 'KHIÊN', '#8ae8ff');
    if (e.shield === 0) { UI.toast('Đã phá vỡ Khiên Nguyên Tố!', 'good'); burst(e.x, e.y + 1.4, e.z, 0x7ce6ff, 22, 6); }
    return;
  }
  // Nảy Mầm / Bung Tỏa khi Lôi hoặc Hỏa chạm Hạt Thảo!
  if (elType === 'electro' || elType === 'pyro') {
    G.dendroCores.forEach((c) => {
      if (Math.hypot(c.x - e.x, c.z - e.z) < 5.5) {
        c.life = -1;
        const label = elType === 'electro' ? 'NẢY MẦM!' : 'BUNG TỎA!';
        const col = elType === 'electro' ? '#9c78ff' : '#ff8c3a';
        UI.showReaction(label, col);
        addFloat(c.x, c.y + 1.5, c.z, label, col, 'react');
        burst(c.x, c.y + 0.6, c.z, elType === 'electro' ? 0xb878ff : 0xff7020, 26, 8);
        aoePlayer(c.x, c.z, elType === 'electro' ? 5.5 : 7.5, c.dmg * 1.6, 'dendro', 9);
      }
    });
  }

  const react = allowReaction ? resolveElementalReaction(e, elType, dmg, {
    em: ah.em || 0, reactMult: ah.reactMult || 1,
    aoeDamage: (ax, az, r, d, el2, k) => G.enemies.forEach((o) => { if (o !== e && !o.dead && Math.hypot(o.x - ax, o.z - az) < r) damageEnemy(o, d, el2, k, ax, az, false, false); }),
    aoeBurst: (ax, ay, az, hex, n, r) => { burst(ax, ay, az, hex, n, 7); addRing(ax, ay - 1, az, r, 0.45, hex); },
    spawnDendroCore, spawnShard,
    shake: (s) => (G.shake = Math.max(G.shake, s)),
  }) : { dmg: Math.round(dmg), reaction: null, color: elType ? ELEMENTS[elType].color : '#ffffff' };
  dmg = Math.round(react.dmg);
  // Ghi nhận DPS trực tiếp & kỷ lục Max Hit!
  G.dpsLog.push({ t: G.t, dmg });
  G.dpsLastHitAt = G.t;
  if (dmg > (G.stats.maxHit || 0)) G.stats.maxHit = dmg;
  e.hp -= dmg;
  if (e.dummy) {
    if (e.hp <= 1) { e.hp = e.maxHp; addFloat(e.x, e.y + 2.9, e.z, 'RESET MỘC NHÂN!', '#7ef7cc', 'react'); }
    if (heavy && !e.stunT) { e.stunT = 2.0; addFloat(e.x, e.y + 2.6, e.z, '💫 CÓ THỂ [X]!', '#ffe46b'); }
  }
  if (ah.lifesteal > 0 && ah.hp > 0 && ah.hp < ah.maxHp) {
    ah.hp = Math.min(ah.maxHp, ah.hp + Math.max(1, Math.round(dmg * ah.lifesteal)));
  }
  if (heavy && hasSet4(ah, 'Huyết Hỏa Hấp Huyết')) e.burning = Math.max(e.burning || 0, 3.0);
  const color = react.reaction ? react.color : (elType ? ELEMENTS[elType].color : '#ffffff');
  addFloat(e.x + rand(-0.4, 0.4), e.y + (isBossLike ? 5.5 : 2.1), e.z, `${dmg}`, color, crit ? 'crit' : '');
  if (react.reaction) {
    G.stats.reactions = (G.stats.reactions || 0) + 1;
    G.introCharge = Math.min(100, (G.introCharge || 0) + 18);
    addFloat(e.x, e.y + 2.8, e.z, react.reaction, react.color, 'react'); UI.showReaction(react.reaction, react.color); G.hitStop = Math.max(G.hitStop, 0.036);
  }
  const dx = e.x - sx, dz = e.z - sz, d = Math.hypot(dx, dz) || 1;
  if (!isBossLike && !e.dummy) { e.vx += (dx / d) * kb; e.vz += (dz / d) * kb; }
  if (heavy && e.hp > 0 && !e.dummy) {
    if (!isBossLike) {
      const wasStun = (e.stunT || 0) > 0.1;
      e.stunT = Math.max(e.stunT || 0, 1.35);
      e.windupT = 0;
      if (!wasStun) { addFloat(e.x, e.y + 2.55, e.z, '💫 CHOÁNG [X]!', '#ffe46b'); notifyEventProgress('stun'); }
    } else {
      e.poise = (e.poise || 0) + 34;
      if (e.poise >= 100) {
        e.poise = 0; e.stunT = 2.15; e.windupT = 0;
        UI.showReaction('PHÁ THẾ BOSS · [X] KẾT LIỄU!', '#ffe46b');
        addFloat(e.x, e.y + 5.8, e.z, '💫 PHÁ THẾ!', '#ffe46b', 'react');
        SFX.play('stun'); notifyEventProgress('stun');
      }
    }
  }
  SFX.play('hit');

  if (e.dummy) return;
  if (e.hp <= 0) {
    e.dead = true; scene.remove(e.model.root); e.hpNode?.remove();
    if (e.iceCage) { scene.remove(e.iceCage); disposeObj(e.iceCage); e.iceCage = null; }
    if (e.stunHalo) { scene.remove(e.stunHalo); disposeObj(e.stunHalo); e.stunHalo = null; }
    burst(e.x, e.y + 1.2, e.z, e.el ? ELEMENTS[e.el].hex : 0xffe082, 22, 6);
    if (G.lockTarget === e) G.lockTarget = null;
    if (e.abyssId) { onAbyssEnemyKilled(e); return; }
    const ed = ENEMY_DEFS[e.type];
    const treasLv = getPassiveLevel(G, 'ps_treasure');
    const treasMult = 1 + (treasLv > 0 ? (0.30 + (treasLv - 1) * 0.10) : 0);
    G.mora += Math.round((e.moraReward || ed.mora) * treasMult);
    G.kills++; addArXp(e.arReward || ed.ar);
    spawnEnergyParticles(e.x, e.y + 0.8, e.z, e.el || 'anemo', 2);
    if (ed.drops) ed.drops.forEach((it) => (G.bag[it] = (G.bag[it] || 0) + 1));
    const rareChance = (ed.boss ? 1.0 : ed.elite ? 0.38 : 0.08) + (G.power?.wl || 0) * 0.04 + (treasLv > 0 ? 0.12 : 0);
    if (Math.random() < rareChance) {
      const star = (ed.boss || (G.power?.wl || 0) >= 3 && Math.random() < 0.45) ? 5 : 4;
      const art = rollArtifact(pick(ART_SETS), pick(ARTIFACT_SLOTS).id, star);
      G.artBag.unshift(art);
      UI.toast(`💎 Quái rơi Thánh Di Vật: <b>${art.name} (${art.star}★)</b>!`, 'gold');
    }
    if (e.campId) {
      world.campGroups[e.campId] = Math.max(0, (world.campGroups[e.campId] || 1) - 1);
      if (world.campGroups[e.campId] === 0) {
        const ch = world.chests.find((c) => c.campId === e.campId);
        if (ch && ch.sealed) { ch.sealed = false; if (ch.seal) ch.seal.visible = false; UI.toast('Phong ấn Rương Báu đã mở!', 'gold'); SFX.play('orb'); }
      }
    }
    if (e.leyId && activeLey && e.leyId === activeLey.id) {
      activeLey.rem = Math.max(0, (activeLey.rem || 1) - 1);
      if (activeLey.rem === 0) {
        activeLey.done = true; activeLey.mesh.visible = false; G.flags[activeLey.id] = true;
        G.primo += 120; G.mora += Math.round(1600 * (G.power?.rewardMult || 1)); addArXp(120);
        G.bag.astral_ore = (G.bag.astral_ore || 0) + 2; G.bag.enhance_crystal = (G.bag.enhance_crystal || 0) + 2;
        burst(activeLey.x, activeLey.y + 1.8, activeLey.z, 0xffd65c, 36, 9);
        UI.toast('Hoàn tất <b>Hoa Địa Mạch</b>! +120★, +2 Quặng Tinh Tú &amp; +2 Tinh Thạch!', 'gold'); SFX.play('wish5');
        activeLey = null;
      }
    }
    if (e.type === 'boss') {
      G.flags.bossDead = true; G.stats.bossKills = (G.stats.bossKills || 0) + 1; G.stats.dvalosKills = (G.stats.dvalosKills || 0) + 1; G.primo += 640;
      bossRespawnT = 45;
      UI.toast('🐉 Hạ gục Cổ Long Dvalos! +640★, +Lõi Cổ Long &amp; TDV 5★ (Boss hồi sinh sau 45s)!', 'gold'); SFX.play('wish5');
    }
    if (e.type === 'event_overlord' || e.type === 'abyss_sovereign') {
      G.flags.overlordDead = true; G.stats.bossKills = (G.stats.bossKills || 0) + 1;
    }
    if (e.eventId) onEventEnemyKilled(e);
    checkQuests(); saveGame();
  }
}

function aoePlayer(x, z, r, dmg, elType, kb = 8, heavy = false) {
  G.enemies.forEach((e) => { if (!e.dead && Math.hypot(e.x - x, e.z - z) < r + e.r) damageEnemy(e, dmg, elType, kb, x, z, heavy); });
  if (coop?.isPvp()) {
    const col = elType ? ELEMENTS[elType].hex : 0xfff0b0;
    coop.getRemotes().forEach((rm) => {
      if (Math.hypot(rm.x - x, rm.z - z) < r + 0.95) {
        coop.sendPvpHit(rm.userId, Math.round(dmg * 0.55), elType, heavy, kb, x, z);
        addHitSpark(rm.x, rm.y + 1.35, rm.z, col, heavy);
      }
    });
  }
}
function fireProj(x, y, z, vx, vy, vz, dmg, elType, owner = 'p', life = 2.6, r = 0.28, isBow = false, isCharged = false, heavy = false, attackerEnemy = null) {
  const col = elType ? ELEMENTS[elType].hex : 0xfff0a0;
  const m = owner === 'p' ? makeElementalProjectile(col, isBow, isCharged) : new THREE.Mesh(new THREE.SphereGeometry(r, 8, 8), new THREE.MeshBasicMaterial({ color: col }));
  m.position.set(x, y, z);
  if (owner === 'p') m.lookAt(x + vx, y + vy, z + vz);
  scene.add(m);
  G.projs.push({ x, y, z, vx, vy, vz, dmg, el: elType, owner, life, mesh: m, heavy: !!heavy, attackerEnemy });
}

/* ----- Chuỗi Đánh Thường N1-N4, Trọng Kích (Hold LMB), Đáp Đất (LMB Trên Không!) ----- */
function triggerElectroRingProc() {
  const ring = G.burstFields.find((f) => f.kind === 'electroRing');
  if (!ring || ring.cd > 0) return;
  const tgt = G.enemies.find((e) => !e.dead && Math.hypot(e.x - G.p.x, e.z - G.p.z) < 16);
  if (!tgt) return;
  ring.cd = 0.48;
  damageEnemy(tgt, ring.dmg, 'electro', 3);
  addPillar(tgt.x, tgt.y, tgt.z, 0.45, 14, 0.22, 0xc48aff);
}

function normalAttack() {
  if (G.state !== 'play' || G.p.stunT > 0 || G.p.swimming || G.p.climbing) return;
  G.p.blocking = false; G.mountOn = false;
  const ah = G.party[G.activeIdx], def = getHeroDef(ah.id);
  if (!G.p.grounded && !G.p.swimming && G.p.y - getWalkHeight(G.p.x, G.p.z) > 2.2) {
    // Plunging Attack! (Đòn Đáp Đất!)
    G.p.gliding = false; G.p.plunging = true; G.p.vy = -34;
    UI.showReaction(def.plungeName.toUpperCase(), ELEMENTS[def.el].color);
    return;
  }
  if (G.p.atkCd > 0 || ah.hp <= 0) return;
  autoFaceNearest(12);
  if (G.p.comboT <= 0) G.p.comboStep = 0;
  const stepIdx = G.p.comboStep % def.combo.length;
  const mult = def.combo[stepIdx] * talMult(ah, 'na');
  const isFinal = stepIdx === def.combo.length - 1;
  G.p.comboStep++; G.p.comboT = 1.2;
  G.p.atkCd = def.wType === 'claymore' ? 0.44 : 0.26;
  G.p.atkAnim = 0.28;
  G.p.atkStyle = isFinal ? 'n4' : (stepIdx === 0 ? 'n1' : stepIdx === 1 ? 'n2' : 'n3');
  const fx = Math.sin(G.p.yaw), fz = Math.cos(G.p.yaw), elH = ELEMENTS[def.el].hex;
  const elInfuse = (def.wType === 'catalyst' || isFinal || (def.id === 'diemly' && ah.constel >= 6)) ? def.el : null;
  if (def.wType === 'bow' || def.wType === 'catalyst') {
    const sp = def.wType === 'bow' ? 36 : 26;
    fireProj(G.p.x + fx * 0.8, G.p.y + 1.4, G.p.z + fz * 0.8, fx * sp, 0.8, fz * sp, ah.atk * mult, elInfuse || def.el, 'p', 1.8, 0.3, def.wType === 'bow', isFinal, isFinal);
    addSlashArc(G.p.x + fx * 0.8, G.p.y + 1.35, G.p.z + fz * 0.8, G.p.yaw, 0.6, 2.2, 0.18, elH, -Math.PI / 2, 0, 2.2);
    SFX.play(def.el === 'geo' || def.el === 'dendro' ? 'anemo' : def.el);
  } else {
    const r = (def.wType === 'claymore' ? 5.2 : 4.2) * (isFinal ? 1.28 : 1);
    aoePlayer(G.p.x + fx * 1.6, G.p.z + fz * 1.6, r, ah.atk * mult, elInfuse, isFinal ? 10 : 5, isFinal);
    if (stepIdx === 0) {
      addSlashArc(G.p.x + fx * 1.0, G.p.y + 1.15, G.p.z + fz * 1.0, G.p.yaw, r * 0.30, r * 1.12, 0.40, elH, -Math.PI / 2, -0.45, 3.3);
    } else if (stepIdx === 1) {
      addSlashArc(G.p.x + fx * 1.0, G.p.y + 1.2, G.p.z + fz * 1.0, G.p.yaw, r * 0.28, r * 1.15, 0.42, elH, -Math.PI / 2 + 0.35, 0.55, 3.5);
      burst(G.p.x + fx * 2.2, G.p.y + 1.2, G.p.z + fz * 2.2, elH, 12, 6.5);
    } else if (!isFinal) {
      addSlashArc(G.p.x + fx * 1.2, G.p.y + 1.25, G.p.z + fz * 1.2, G.p.yaw, r * 0.25, r * 1.18, 0.44, elH, -Math.PI / 2 + 0.55, 0.65, 3.4);
      addSlashArc(G.p.x + fx * 1.2, G.p.y + 1.25, G.p.z + fz * 1.2, G.p.yaw, r * 0.25, r * 1.18, 0.44, 0xffffff, -Math.PI / 2 - 0.55, -0.65, 3.4);
      burst(G.p.x + fx * 2.6, G.p.y + 1.2, G.p.z + fz * 2.6, elH, 16, 8);
    } else {
      flashSkillLight(elH, 5.8); G.p.spin = 0.28;
      addSlashArc(G.p.x + fx * 1.2, G.p.y + 1.2, G.p.z + fz * 1.2, G.p.yaw, r * 0.22, r * 1.25, 0.48, elH, -Math.PI / 2, 0, 5.4);
      addMagicWave(G.p.x + fx * 1.8, G.p.y, G.p.z + fz * 1.8, r * 1.1, 0.72, elH);
      burst(G.p.x + fx * 2.0, G.p.y + 1.1, G.p.z + fz * 2.0, elH, 28, 9.5);
      castLight('strike', elH, 10, G.p.x + fx * 2.0, G.p.y + 1.8, G.p.z + fz * 2.0, 26);
      camKick({ rumble: 0.22, fov: -2.4, radial: 0.045, aberr: 0.007, flash: [elH, 0.14], bloom: 0.16 });
    }
    SFX.play('hit');
  }
  triggerElectroRingProc();
}

function chargedAttack() {
  if (G.state !== 'play' || G.p.stunT > 0 || G.p.swimming || G.p.climbing) return;
  G.p.blocking = false; G.mountOn = false;
  const ah = G.party[G.activeIdx], def = getHeroDef(ah.id);
  if (G.stam < 18 || ah.hp <= 0) return;
  autoFaceNearest(12); flashSkillLight(ELEMENTS[def.el].hex, 4.0);
  G.stam -= 18; G.p.atkCd = 0.52; G.p.atkAnim = 0.34; G.p.atkStyle = 'charged';
  const fx = Math.sin(G.p.yaw), fz = Math.cos(G.p.yaw), hex = ELEMENTS[def.el].hex;
  const dmg = ah.atk * 2.15 * talMult(ah, 'na');
  UI.showReaction(def.chargedName.toUpperCase(), ELEMENTS[def.el].color);
  castLight('strike', hex, 13, G.p.x + fx * 2.4, G.p.y + 2.0, G.p.z + fz * 2.4, 30);
  camKick({ rumble: 0.34, fov: 3.2, roll: 0.04, radial: 0.06, aberr: 0.011, flash: [hex, 0.20], tint: [hex, 0.12, 0.22], bloom: 0.24 });
  if (def.wType === 'bow') {
    fireProj(G.p.x + fx * 0.9, G.p.y + 1.5, G.p.z + fz * 0.9, fx * 44, 0.8, fz * 44, dmg * 1.25, def.el, 'p', 2.1, 0.45, true, true, true);
    addDashRing(G.p.x + fx * 1.2, G.p.y + 0.5, G.p.z + fz * 1.2, G.p.yaw, hex);
    SFX.play('cryo');
  } else if (def.wType === 'claymore') {
    G.p.spin = 0.65; aoePlayer(G.p.x, G.p.z, 6.6, dmg, def.el, 11, true);
    addSlashArc(G.p.x, G.p.y + 1.0, G.p.z, G.p.yaw, 1.8, 6.4, 0.42, hex, -Math.PI / 2, 0, 5.8);
    addSlashArc(G.p.x, G.p.y + 1.6, G.p.z, G.p.yaw + 1.5, 2.2, 5.8, 0.42, 0xffffff, -Math.PI / 2, 0, 5.2);
    addMagicWave(G.p.x, G.p.y, G.p.z, 6.8, 0.6, hex);
  } else if (def.wType === 'catalyst') {
    aoePlayer(G.p.x + fx * 4.5, G.p.z + fz * 4.5, 6.2, dmg, def.el, 9, true);
    addMagicWave(G.p.x + fx * 4.5, G.p.y, G.p.z + fz * 4.5, 6.4, 0.72, hex);
    addSpikesFX(G.p.x + fx * 4.5, G.p.y, G.p.z + fz * 4.5, 4.8, hex, 0.55);
    burst(G.p.x + fx * 4.5, G.p.y + 1.0, G.p.z + fz * 4.5, hex, 30, 10);
  } else {
    movePlayerSafe(fx * 2.6, fz * 2.6);
    aoePlayer(G.p.x, G.p.z, 5.4, dmg, def.el, 10, true);
    addSlashArc(G.p.x, G.p.y + 1.15, G.p.z, G.p.yaw, 1.4, 5.6, 0.34, hex, -Math.PI / 2, 0, 4.8);
    addSlashArc(G.p.x, G.p.y + 1.45, G.p.z, G.p.yaw + 1.1, 1.2, 4.8, 0.30, 0xffffff, -Math.PI / 2 + 0.35, 0.4, 3.6);
  }
  triggerElectroRingProc(); SFX.play('react');
}

/* ----- Kỹ Năng E: Nhấn Nhanh vs Giữ Lâu — 8 tướng, mỗi người một phong cách + ánh sáng + camera riêng! ----- */
function useSkillE(isHold = false) {
  if (G.state !== 'play' || G.p.stunT > 0 || G.p.swimming || G.p.climbing) return;
  G.p.blocking = false; G.mountOn = false;
  const ah = G.party[G.activeIdx], def = getHeroDef(ah.id), elH = ELEMENTS[def.el].hex;
  if (ah.eCd > 0 || ah.hp <= 0) return;
  autoFaceNearest(14); flashSkillLight(elH, 8.0);
  ah.eCd = (isHold ? def.eHoldCd : def.eCd) * (ah.eCdMult || 1) * talCdMult(ah, 'e');
  G.p.atkAnim = 0.28;
  const fx = Math.sin(G.p.yaw), fz = Math.cos(G.p.yaw), yaw = G.p.yaw;
  const px = G.p.x, py = G.p.y, pz = G.p.z;
  const gh = (x, z) => getHeight(x, z);
  const mult = (isHold ? 3.1 : 2.1) * talMult(ah, 'e');
  const sfxName = (def.el === 'geo' || def.el === 'dendro' || def.el === 'hydro') ? 'anemo' : def.el;
  SFX.play(sfxName);
  if (isHold) UI.showReaction(def.eHoldName.toUpperCase(), ELEMENTS[def.el].color);
  spawnEnergyParticles(px + fx * 2, py + 1.0, pz + fz * 2, def.el, def.eParticles || 3);
  skillCam('e', def.id, elH, isHold);
  castLight('strike', elH, isHold ? 14 : 9, px + fx * 2.5, py + 2.6, pz + fz * 2.5, 32);
  coop?.broadcastSkill('e', def.id, px, py, pz, yaw, isHold);

  if (def.id === 'traveler') {
    G.p.spin = isHold ? 0.85 : 0.45;
    G.enemies.forEach((e) => { if (!e.dead && Math.hypot(e.x - px, e.z - pz) < (isHold ? 13 : 9) && e.type !== 'boss') { e.x = lerp(e.x, px, isHold ? 0.68 : 0.42); e.z = lerp(e.z, pz, isHold ? 0.68 : 0.42); } });
    aoePlayer(px, pz, isHold ? 10.5 : 7.8, ah.atk * mult, 'anemo', isHold ? 14 : 9, isHold);
    addGroundWave(px, py, pz, yaw, isHold ? 11.5 : 8.5, elH, TAU, 0.72);
    addColumn(px, py, pz, isHold ? 3.0 : 2.0, isHold ? 15 : 9, 0x4fe8c0, 0xffffff, 0.9);
    addSlashArc(px, py + 1.1, pz, yaw, 2.0, isHold ? 9.5 : 6.8, 0.40, elH);
    addSlashArc(px, py + 1.5, pz, yaw + 2.2, 1.5, isHold ? 8.2 : 5.5, 0.44, 0xc2fff0, -Math.PI / 2, 0.4);
    if (isHold) addDome(px, py, pz, 10.5, elH, 0.85);
    burst(px, py + 1.2, pz, elH, isHold ? 44 : 26, 11);
  } else if (def.id === 'diemly') {
    const cnt = isHold ? 3 : 1;
    for (let i = 0; i < cnt; i++) {
      const dist = 2.4 + i * 2.2;
      aoePlayer(px + fx * dist, pz + fz * dist, isHold ? 6.8 : 6.0, ah.atk * (mult / (isHold ? 1.8 : 1)), 'pyro', 11, isHold);
      addSlashArc(px + fx * (dist * 0.6), py + 1.05, pz + fz * (dist * 0.6), yaw, 1.6, isHold ? 6.6 : 5.4, 0.40 + i * 0.08, 0xff7838);
    }
    addGroundWave(px, py, pz, yaw, isHold ? 12 : 9, 0xff6a2a, isHold ? 2.7 : 2.0, 0.62);
    addSpikes(px + fx * 1.5, py, pz + fz * 1.5, yaw, 0xff6a2a, { style: 'fire', layout: 'line', len: isHold ? 10 : 6.5, count: isHold ? 8 : 5 }, 1.0);
    if (isHold) for (let i = 0; i < 3; i++) { const cx = px + fx * (3.5 + i * 3.2), cz = pz + fz * (3.5 + i * 3.2); after(0.08 + i * 0.12, () => addColumn(cx, gh(cx, cz), cz, 1.7, 11, 0xff3c0a, 0xffe070, 0.95)); }
    burst(px + fx * 3, py + 1.0, pz + fz * 3, 0xffa838, 36, 10); G.shake = isHold ? 0.7 : 0.45;
  } else if (def.id === 'bangdao') {
    const n = isHold ? 3 : 2;
    addGroundWave(px, py, pz, yaw, 10, 0x82e0ff, isHold ? 2.5 : 1.7, 0.6);
    for (let i = -n; i <= n; i++) {
      const a = yaw + i * (isHold ? 0.14 : 0.17);
      fireProj(px, py + 1.5, pz, Math.sin(a) * (isHold ? 42 : 36), 0.9, Math.cos(a) * (isHold ? 42 : 36), ah.atk * (isHold ? 1.45 : 1.15) * talMult(ah, 'e'), 'cryo', 'p', 1.8, 0.34, true, isHold, isHold);
    }
    addSpikes(px + fx * 2, py, pz + fz * 2, yaw, 0x9fe8ff, { style: 'ice', layout: 'line', len: isHold ? 13 : 9, count: isHold ? 9 : 6 }, 1.05);
    if (isHold) {
      const tx = px + fx * 9, tz = pz + fz * 9, ty = gh(tx, tz);
      after(0.18, () => { addSpikes(tx, ty, tz, 0, 0x9fe8ff, { style: 'ice', layout: 'ring', radius: 4.5, count: 9 }, 1.05); addDome(tx, ty, tz, 6.8, 0x9fe8ff, 0.85); castLight('strike', 0xbff0ff, 14, tx, ty + 4, tz, 34); });
    }
  } else if (def.id === 'loivan') {
    const tgts = G.enemies.filter((e) => !e.dead && Math.hypot(e.x - px, e.z - pz) < 24).slice(0, isHold ? 6 : 3);
    tgts.forEach((t, idx) => {
      after(idx * 0.07, () => {
        damageEnemy(t, ah.atk * (isHold ? 2.4 : 2.0) * talMult(ah, 'e'), 'electro', 4, px, pz, isHold);
        addBoltFX(t.x, t.y, t.z, 26, elH, 0.62);
        addMagicWave(t.x, t.y, t.z, 4.6, 0.68, elH);
        addDome(t.x, t.y, t.z, 3.8, elH, 0.55);
        castLight('strike', 0xd6b0ff, 18, t.x, t.y + 5, t.z, 36);
        skillCam('strike', def.id, elH);
        if (idx > 0) addLightningArcFX(tgts[idx - 1].x, tgts[idx - 1].y + 1.2, tgts[idx - 1].z, t.x, t.y + 1.2, t.z, elH, 0.55);
        burst(t.x, t.y + 1.2, t.z, elH, 24, 8);
      });
    });
    if (coop?.isPvp()) {
      coop.getRemotes().filter((rm) => Math.hypot(rm.x - px, rm.z - pz) < 22).forEach((rm, idx) => {
        after(idx * 0.08, () => {
          coop.sendPvpHit(rm.userId, Math.round(ah.atk * (isHold ? 1.4 : 1.1) * talMult(ah, 'e')), 'electro', isHold, 7, px, pz);
          addBoltFX(rm.x, rm.y, rm.z, 26, elH, 0.62);
          addDome(rm.x, rm.y, rm.z, 3.8, elH, 0.55);
        });
      });
    }
    if (!tgts.length) { addBoltFX(px + fx * 6, py, pz + fz * 6, 26, elH, 0.62); addMagicWave(px + fx * 6, py, pz + fz * 6, 5.0, 0.68, elH); addDome(px + fx * 6, py, pz + fz * 6, 4.2, elH, 0.55); }
    if (isHold) addGroundWave(px, py, pz, yaw, 12, elH, TAU, 0.7);
  } else if (def.id === 'hailam') {
    if (isHold) {
      ah.hp = Math.min(ah.maxHp, ah.hp + ah.maxHp * 0.22);
      UI.toast('Màn Mưa Chữa Lành +22% HP!', 'good');
      aoePlayer(px, pz, 8.5, ah.atk * 1.9 * talMult(ah, 'e'), 'hydro', 5, true);
      addGroundWave(px, py, pz, yaw, 11, 0x45d8ff, TAU, 0.85);
      addDome(px, py, pz, 9.5, 0x45d8ff, 0.9);
      for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU, cx = px + Math.cos(a) * 5.6, cz = pz + Math.sin(a) * 5.6; after(i * 0.07, () => addColumn(cx, gh(cx, cz), cz, 1.2, 8.5, 0x1f8fff, 0xe6fdff, 0.85)); }
      burst(px, py + 4.0, pz, 0x7ce8ff, 36, 8);
    } else {
      aoePlayer(px + fx * 2.4, pz + fz * 2.4, 5.8, ah.atk * 2.2 * talMult(ah, 'e'), 'hydro', 8, false);
      addSlashArc(px + fx * 1.2, py + 1.1, pz + fz * 1.2, yaw, 1.5, 5.6, 0.42, 0x45d8ff);
      addGroundWave(px, py, pz, yaw, 9.5, 0x45d8ff, 2.6, 0.65);
      [3.6, 6.8].forEach((d, i) => { const cx = px + fx * d, cz = pz + fz * d; after(i * 0.1, () => addColumn(cx, gh(cx, cz), cz, 1.3, 7.5, 0x1f8fff, 0xe6fdff, 0.8)); });
    }
  } else if (def.id === 'nhamquan') {
    addGroundWave(px, py, pz, yaw, isHold ? 10 : 8, 0xf5c452, TAU, 0.7);
    if (isHold) {
      G.shieldHp = Math.max(G.shieldHp, ah.maxHp * 0.35); G.shieldColor = 0xf5c452;
      UI.toast('Khiên Ngọc Bảo Hộ kích hoạt!', 'gold');
      addMagicWave(px, py, pz, 6.8, 0.72, 0xf5c452);
      addSpikes(px, py, pz, 0, 0xd9a441, { style: 'geo', layout: 'ring', radius: 5.2, count: 9 }, 1.0);
      addDome(px, py, pz, 7.5, 0xf5c452, 0.85);
      aoePlayer(px, pz, 6.0, ah.atk * 1.5 * talMult(ah, 'e'), 'geo', 9, true);
    } else {
      const sx = px + fx * 3.5, sz = pz + fz * 3.5, sy = gh(sx, sz);
      const pil = makeGeoStele(); pil.position.set(sx, sy, sz); scene.add(pil);
      addMagicWave(sx, sy, sz, 6.2, 0.75, 0xf5c452);
      addSpikes(sx, sy, sz, 0, 0xd9a441, { style: 'geo', layout: 'ring', radius: 4.0, count: 8 }, 1.0);
      G.burstFields.push({ kind: 'geoPillar', mesh: pil, x: sx, y: sy, z: sz, life: 12, tick: 0.4, dmg: ah.atk * 0.85 * talMult(ah, 'e'), lightHex: 0xffcf5a, lightI: 4 });
      aoePlayer(sx, sz, 5.5, ah.atk * 1.8 * talMult(ah, 'e'), 'geo', 8, false);
    }
  } else if (def.id === 'thaomien') {
    aoePlayer(px, pz, isHold ? 11.5 : 7.8, ah.atk * mult, 'dendro', 4, isHold);
    addGroundWave(px, py, pz, yaw, isHold ? 12.5 : 9, 0x7be856, TAU, 0.78);
    addSpikes(px, py, pz, 0, 0x57c23a, { style: 'vine', layout: 'ring', radius: isHold ? 9 : 6, count: isHold ? 16 : 9 }, 1.15);
    if (isHold) { addSpikes(px, py, pz, 0, 0x57c23a, { style: 'vine', layout: 'ring', radius: 4.2, count: 8 }, 1.15); addDome(px, py, pz, 11.5, 0x8dff5a, 0.9); }
    burst(px, py + 1.1, pz, 0x7be856, 34, 9);
  } else if (def.id === 'phongvu') {
    if (isHold) {
      G.p.vy = 18.5; G.p.grounded = false; G.p.gliding = true;
      addDashRing(px, py, pz, yaw, 0x7ef7cc);
      addColumn(px, py, pz, 2.8, 15, 0x4fe8c0, 0xffffff, 1.0);
      addDome(px, py, pz, 9.5, 0x7ef7cc, 0.85);
      UI.toast('Dòng Gió nâng cao — Bung Cánh Gió!', 'good'); SFX.play('glide');
    } else addColumn(px, py, pz, 1.8, 8, 0x4fe8c0, 0xffffff, 0.8);
    aoePlayer(px, pz, 7.5, ah.atk * mult, 'anemo', 12, isHold);
    addGroundWave(px, py, pz, yaw, isHold ? 11 : 8.5, 0x7ef7cc, TAU, 0.7);
  }
}

/* ----- Kỹ Năng Nộ Q: Tồn tại ngoài sân — mỗi tướng 1 màn trình diễn điện ảnh riêng (ánh sáng + camera + hậu kỳ!) ----- */
function useSkillQ() {
  if (G.state !== 'play' || G.p.stunT > 0 || G.p.swimming || G.p.climbing) return;
  G.p.blocking = false; G.mountOn = false;
  const ah = G.party[G.activeIdx], def = getHeroDef(ah.id), elH = ELEMENTS[def.el].hex;
  if (ah.qCd > 0 || ah.energy < def.qCost || ah.hp <= 0) return;
  autoFaceNearest(18); flashSkillLight(elH, 15); G.hitStop = 0.056;
  G.p.qPoseT = 0.78; G.p.burstZoomT = 0.90; G.p.burstDimT = 1.05;
  triggerBurstFlash(elH, def.name, def.qName, def.el);
  skillCam('q', def.id, elH, false);
  ah.qCd = def.qCd * talCdMult(ah, 'q') * (G.abyssRun?.blessings?.includes('bl_cd_haste') ? 0.65 : 1);
  ah.energy = hasSet4(ah, 'Bóng Hình Phong Thần') ? Math.round(def.qCost * 0.25) : 0;
  G.p.invuln = 1.3; G.shake = 1.0;
  const fx = Math.sin(G.p.yaw), fz = Math.cos(G.p.yaw), yaw = G.p.yaw;
  const px = G.p.x, py = G.p.y, pz = G.p.z;
  const gh = (x, z) => getHeight(x, z);
  const qDmg = ah.atk * talMult(ah, 'q') * (ah.qDmgMult || 1);
  castLight('strike', elH, 24, px + fx * 2, py + 4, pz + fz * 2, 52);
  coop?.broadcastSkill('q', def.id, px, py, pz, yaw, false);
  SFX.play(def.el === 'geo' || def.el === 'dendro' || def.el === 'hydro' ? 'anemo' : def.el); SFX.play('react');
  UI.showReaction(def.qName.toUpperCase(), ELEMENTS[def.el].color);
  addMagicWave(px, py, pz, 11.5, 0.95, elH);
  addGroundWave(px, py, pz, yaw, 15, elH, TAU, 0.95);
  addDome(px, py, pz, 13, elH, 0.95);
  burst(px + fx * 3, py + 2.0, pz + fz * 3, elH, 50, 12);

  if (def.id === 'traveler') {
    const tor = makeAnemoTornado(elH);
    tor.position.set(px + fx * 6.0, py, pz + fz * 6.0); scene.add(tor);
    G.burstFields.push({ kind: 'tornado', mesh: tor, x: tor.position.x, y: py, z: tor.position.z, vx: fx * 4.2, vz: fz * 4.2, el: 'anemo', life: 7.0, tick: 0.4, dmg: qDmg * 1.1, lightHex: 0x6ef0c8, lightI: 9 });
  } else if (def.id === 'diemly') {
    aoePlayer(px + fx * 5, pz + fz * 5, 11.5, qDmg * 3.8, 'pyro', 12, true);
    const bird = makePyroPhoenix(); bird.position.set(px + fx * 2.5, py + 2.2, pz + fz * 2.5); bird.rotation.y = yaw; scene.add(bird);
    G.burstFields.push({ kind: 'phoenix', mesh: bird, x: px + fx * 2.5, y: py + 2.2, z: pz + fz * 2.5, vx: fx * 11, vz: fz * 11, life: 2.0, tick: 0.32, dmg: qDmg * 1.2, lightHex: 0xff8a30, lightI: 14 });
    const dom = makePyroDomain(9.5); dom.position.set(px, py, pz); scene.add(dom);
    G.burstFields.push({ kind: 'pyroField', mesh: dom, x: px, y: py, z: pz, life: 8.0, tick: 1.0, dmg: qDmg * 0.9, lightHex: 0xff6a2a, lightI: 8 });
    for (let i = 0; i < 6; i++) { const a = yaw - 1.5 + (i / 5) * 3.0, cx = px + Math.sin(a) * 8.2, cz = pz + Math.cos(a) * 8.2; after(i * 0.055, () => { addColumn(cx, gh(cx, cz), cz, 1.45, 10.5, 0xe82404, 0xffe46b, 1.25); castLight('strike', 0xff7a2a, 14, cx, gh(cx, cz) + 3, cz, 32); }); }
  } else if (def.id === 'bangdao') {
    const lot = makeCryoLotus(); lot.position.set(px + fx * 3, py + 4.1, pz + fz * 3); scene.add(lot);
    G.burstFields.push({ kind: 'cryoLotus', mesh: lot, x: lot.position.x, y: py, z: lot.position.z, life: 8.0, tick: 0.6, dmg: qDmg * 1.25, lightHex: 0x82e0ff, lightI: 9 });
    [[5, 8], [8.6, 11], [12.2, 14]].forEach(([r, c], i) => after(i * 0.16, () => { addSpikes(px, py, pz, 0, 0x9fe8ff, { style: 'ice', layout: 'ring', radius: r, count: c }, 1.3); castLight('strike', 0xbff0ff, 14, px, py + 4, pz, 40); }));
  } else if (def.id === 'loivan') {
    const rg = new THREE.Group();
    const t1 = new THREE.Mesh(new THREE.TorusGeometry(2.3, 0.14, 8, 36), new THREE.MeshBasicMaterial({ color: 0xc48aff, blending: THREE.AdditiveBlending }));
    const t2 = new THREE.Mesh(new THREE.TorusGeometry(2.8, 0.06, 6, 36), new THREE.MeshBasicMaterial({ color: 0xffffff, blending: THREE.AdditiveBlending }));
    t1.rotation.x = Math.PI / 2; t2.rotation.x = Math.PI / 2.2; rg.add(t1, t2); scene.add(rg);
    G.burstFields.push({ kind: 'electroRing', mesh: rg, life: 9.0, cd: 0, dmg: qDmg * 0.95 });
    const cloud = makeStormCloud(22); cloud.position.set(px + fx * 6, py + 7.2, pz + fz * 6); scene.add(cloud);
    G.burstFields.push({ kind: 'thunder', mesh: cloud, x: px, y: py, z: pz, life: 8.0, tick: 0.18, dmg: qDmg * 0.85, lightHex: 0xb47dff, lightI: 9 });
    for (let i = 0; i < 4; i++) { const a = yaw - 0.95 + (i / 3) * 1.9, bx = px + Math.sin(a) * 7.5, bz = pz + Math.cos(a) * 7.5; after(i * 0.09, () => { addBoltFX(bx, gh(bx, bz), bz, 15, 0xa855ff, 0.72); addDome(bx, gh(bx, bz), bz, 3.6, 0xb47dff, 0.55); skillCam('strike', def.id, elH); }); }
    aoePlayer(px, pz, 10, qDmg * 2.2, 'electro', 8, true);
  } else if (def.id === 'hailam') {
    const grp = makeHydroSwordsGroup(); scene.add(grp);
    G.burstFields.push({ kind: 'hydroSwords', mesh: grp, life: 9.0, tick: 1.0, dmg: qDmg * 1.25, lightHex: 0x45d8ff, lightI: 7 });
    [0, 0.28, 0.56].forEach((d, i) => after(d, () => addGroundWave(px, py, pz, yaw, 13 + i * 3, 0x45d8ff, TAU, 0.9)));
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, cx = px + Math.cos(a) * 8, cz = pz + Math.sin(a) * 8; after(0.12 + i * 0.06, () => addColumn(cx, gh(cx, cz), cz, 1.5, 11, 0x1f8fff, 0xe6fdff, 0.95)); }
  } else if (def.id === 'nhamquan') {
    const tx = px + fx * 6, tz = pz + fz * 6, ty = gh(tx, tz);
    const met = makeGeoMeteor(); met.position.set(tx, ty + 24, tz); scene.add(met);
    addMagicWave(tx, ty, tz, 11.5, 0.9, 0xf5c452);
    G.burstFields.push({ kind: 'meteor', mesh: met, x: tx, y: ty, z: tz, life: 0.85, dmg: qDmg * 5.2, lightHex: 0xffb838, lightI: 14 });
    if (ah.constel >= 2) { G.shieldHp = Math.max(G.shieldHp, ah.maxHp * 0.35); G.shieldColor = 0xf5c452; }
  } else if (def.id === 'thaomien') {
    const dom = makeDendroSanctuary(11.5); dom.position.set(px, py, pz); scene.add(dom);
    G.burstFields.push({ kind: 'dendroField', mesh: dom, x: px, y: py, z: pz, life: 9.0, tick: 1.1, dmg: qDmg * 1.1, lightHex: 0x8dff5a, lightI: 7 });
    [[5, 8], [9, 13]].forEach(([r, c], i) => after(0.1 + i * 0.25, () => addSpikes(px, py, pz, 0, 0x57c23a, { style: 'vine', layout: 'ring', radius: r, count: c }, 1.3)));
  } else if (def.id === 'phongvu') {
    const bh = makeWindBlackhole(); bh.position.set(px + fx * 6, py + 3.2, pz + fz * 6); scene.add(bh);
    G.burstFields.push({ kind: 'blackhole', mesh: bh, x: bh.position.x, y: py, z: bh.position.z, el: 'anemo', life: 7.0, tick: 0.5, dmg: qDmg * 1.0, lightHex: 0x54e0b8, lightI: 8 });
    addColumn(px + fx * 6, py, pz + fz * 6, 3.4, 16, 0x4fe8c0, 0xffffff, 1.1);
  }
}

function getDps() {
  const cutoff = G.t - 4.0;
  G.dpsLog = G.dpsLog.filter((x) => x.t >= cutoff);
  if (!G.dpsLog.length) return 0;
  const sum = G.dpsLog.reduce((a, b) => a + b.dmg, 0);
  const span = Math.max(1.0, Math.min(4.0, G.t - G.dpsLog[0].t + 0.35));
  return Math.round(sum / span);
}

/* ----- ĐÒN KẾT LIỄU TUYỆT KỸ [X] (EXECUTION FINISHER) ----- */
function getFinisherTarget() {
  let best = null, bestD = 12.5;
  for (const e of G.enemies) {
    if (e.dead || !((e.stunT || 0) > 0 || (e.frozen || 0) > 0)) continue;
    if (G.abyssRun ? !e.abyssId : !!e.abyssId) continue;
    const d = Math.hypot(e.x - G.p.x, e.z - G.p.z);
    if (d < bestD) { bestD = d; best = e; }
  }
  return best;
}
function triggerFinisher() {
  if (G.state !== 'play' || G.p.stunT > 0) return;
  const tgt = getFinisherTarget();
  if (!tgt) { UI.toast('Cần quái đang <b>Choáng</b> hoặc <b>Đóng Băng</b> trong tầm 12m để Kết Liễu [X]!', ''); return; }
  G.mountOn = false; G.p.blocking = false;
  const ah = G.party[G.activeIdx], def = getHeroDef(ah.id), elH = ELEMENTS[def.el].hex;
  const dirX = (G.p.x - tgt.x) / (Math.hypot(G.p.x - tgt.x, G.p.z - tgt.z) || 1);
  const dirZ = (G.p.z - tgt.z) / (Math.hypot(G.p.x - tgt.x, G.p.z - tgt.z) || 1);
  G.p.x = tgt.x + dirX * (tgt.r + 1.5);
  G.p.z = tgt.z + dirZ * (tgt.r + 1.5);
  G.p.y = getWalkHeight(G.p.x, G.p.z);
  G.p.yaw = Math.atan2(tgt.x - G.p.x, tgt.z - G.p.z);
  G.p.invuln = 0.95; G.p.qPoseT = 0.55; G.hitStop = 0.065;
  const king = G.abyssRun?.blessings?.includes('bl_finisher_king');
  const finDmg = ah.atk * (king ? 7.56 : 4.2);
  addSlashArc(tgt.x, tgt.y + 1.4, tgt.z, G.p.yaw, 1.2, 8.8, 0.48, 0xffe46b, -Math.PI / 2, 0.6, 5.8);
  addSlashArc(tgt.x, tgt.y + 1.5, tgt.z, G.p.yaw, 1.2, 8.8, 0.48, elH, -Math.PI / 2, -0.6, 5.8);
  addColumn(tgt.x, tgt.y, tgt.z, 2.2, 16, elH, 0xffe46b, 0.72);
  addDome(tgt.x, tgt.y, tgt.z, king ? 9.5 : 6.2, 0xffe46b, 0.62);
  burst(tgt.x, tgt.y + 1.6, tgt.z, 0xffe46b, 38, 12);
  castLight('strike', 0xffe46b, 26, tgt.x, tgt.y + 3.2, tgt.z, 42);
  camKick({ rumble: 1.05, fov: -7.5, roll: 0.08, radial: 0.16, aberr: 0.025, flash: [0xffe46b, 0.45], slow: [0.18, 0.28], bloom: 0.45 });
  SFX.play('finisher');
  UI.showReaction('⚡ KẾT LIỄU TUYỆT KỸ!', '#ffe066');
  G.stats.finishers = (G.stats.finishers || 0) + 1;
  G.introCharge = Math.min(100, (G.introCharge || 0) + 30);
  ah.hp = Math.min(ah.maxHp, ah.hp + ah.maxHp * 0.15);
  ah.energy = Math.min(def.qCost, ah.energy + 25);
  G.stam = Math.min(G.maxStam, G.stam + 35);
  if (king) {
    ah.eCd = 0;
    G.enemies.forEach((o) => {
      if (!o.dead && !o.dummy && (G.abyssRun ? !!o.abyssId : !o.abyssId) && Math.hypot(o.x - tgt.x, o.z - tgt.z) < 9.0) {
        damageEnemy(o, finDmg, def.el, 12, G.p.x, G.p.z, false, true, { forceCrit: true });
      }
    });
  } else {
    damageEnemy(tgt, finDmg, def.el, 12, G.p.x, G.p.z, false, true, { forceCrit: true });
  }
}

/* ----- NGỰ KIẾM TINH HÀ [Z] (ASTRAL HOVER-BLADE MOUNT) ----- */
function toggleMount() {
  if (G.state !== 'play' || G.p.stunT > 0) return;
  if (G.abyssRun && !G.mountOn) { UI.toast('Không thể Ngự Kiếm bên trong La Hoàn Thâm Cảnh!', 'rare'); return; }
  G.mountOn = !G.mountOn;
  G.p.blocking = false; G.p.gliding = false;
  if (hoverBladeMesh) hoverBladeMesh.visible = G.mountOn;
  SFX.play(G.mountOn ? 'mount' : 'ui');
  addRing(G.p.x, G.p.y + 0.25, G.p.z, 4.2, 0.45, 0x6ef7ff);
  burst(G.p.x, G.p.y + 0.6, G.p.z, 0x6ef7ff, 18, 6);
  UI.toast(G.mountOn ? '⚔ <b>Ngự Kiếm Tinh Hà</b>! Giữ Shift tăng tốc · Space phóng lên không!' : 'Đã thu hồi Tinh Kiếm Phi Hành.', G.mountOn ? 'gold' : '');
}

/* ----- HỆ THỐNG THỜI TIẾT ĐỘNG [Y] ----- */
function setWeather(mode) {
  const keysW = Object.keys(WEATHER_MODES);
  const next = mode && WEATHER_MODES[mode] ? mode : keysW[(keysW.indexOf(G.weather) + 1) % keysW.length];
  G.weather = next; G.weatherT = 120;
  refreshPowerAndScaleWorld(false);
  const info = WEATHER_MODES[next];
  UI.toast(`${info.icon} Thời tiết: <b>${info.name}</b> — ${info.buff}`, 'good');
  if (next === 'storm') SFX.play('thunder'); else SFX.play('ui');
}

function updateWeather(dt) {
  G.weatherT -= dt;
  if (G.weatherT <= 0 && !G.abyssRun) {
    const pool = ['clear', 'clear', 'rain', 'meteor', 'snow', 'storm'];
    G.weather = pick(pool); G.weatherT = 110;
    refreshPowerAndScaleWorld(false);
  }
  if (!weatherField) return;
  const w = G.weather;
  if (w === 'clear') { weatherField.visible = false; return; }
  weatherField.visible = true;
  const { count, meta, pos, mat } = weatherField.userData;
  const px = G.p.x, py = G.p.y, pz = G.p.z;
  let color = 0xaadfff, opacity = 0.55, vx = -2.2, vy = -26, len = 1.65;
  if (w === 'storm') { color = 0x8cc0ff; opacity = 0.72; vx = -7.5; vy = -34; len = 2.4; }
  else if (w === 'snow') { color = 0xf2fbff; opacity = 0.78; vx = -1.6; vy = -4.2; len = 0.24; }
  else if (w === 'meteor') { color = 0xffe49c; opacity = 0.85; vx = -12; vy = -16; len = 3.2; }
  mat.color.setHex(color); mat.opacity = opacity;
  for (let i = 0; i < count; i++) {
    const m = meta[i];
    const mult = w === 'meteor' ? (i < 42 ? 1.5 : 0) : m.spd;
    m.x += vx * mult * dt; m.y += vy * mult * dt;
    if (m.y < -2 || m.x < -34) {
      m.x = (Math.random() - 0.5) * 64 + (w === 'storm' ? 8 : 0);
      m.y = 18 + Math.random() * 14;
      m.z = (Math.random() - 0.5) * 64;
    }
    const base = i * 6;
    if (mult <= 0) { pos[base] = pos[base + 1] = pos[base + 2] = pos[base + 3] = pos[base + 4] = pos[base + 5] = -9999; continue; }
    const rx = px + m.x, ry = py + m.y, rz = pz + m.z;
    const dx = vx * 0.04 * len, dy = vy * 0.04 * len;
    pos[base] = rx; pos[base + 1] = ry; pos[base + 2] = rz;
    pos[base + 3] = rx - dx; pos[base + 4] = ry - dy; pos[base + 5] = rz;
  }
  weatherField.geometry.attributes.position.needsUpdate = true;

  if (G.state === 'play' && (w === 'rain' || w === 'storm')) {
    weatherAuraT -= dt;
    if (weatherAuraT <= 0) {
      weatherAuraT = 3.5;
      G.enemies.forEach((e) => {
        if (!e.dead && !e.dummy && Math.hypot(e.x - px, e.z - pz) < 28 && !e.aura) { e.aura = 'hydro'; e.auraT = 7; }
      });
    }
  }
  if (G.state === 'play' && w === 'storm') {
    weatherBoltT -= dt;
    if (weatherBoltT <= 0) {
      weatherBoltT = 5.5;
      SFX.play('thunder');
      const tg = G.enemies.find((e) => !e.dead && !e.dummy && (G.abyssRun ? !!e.abyssId : !e.abyssId) && Math.hypot(e.x - px, e.z - pz) < 26);
      if (tg) {
        addBoltFX(tg.x, tg.y, tg.z, 26, 0xc48aff, 0.55);
        damageEnemy(tg, (G.party[G.activeIdx]?.atk || 100) * 1.4, 'electro', 4, tg.x, tg.z, false, true);
      } else {
        addBoltFX(px + rand(-22, 22), py, pz + rand(-22, 22), 28, 0xb8d8ff, 0.45);
      }
    }
  }
}

/* ----- LA HOÀN THÂM CẢNH (12 TẦNG) & THÁP VÔ TẬN + PHƯỚC LÀNH ROGUELITE + THÀNH TỰU ----- */
function openBlessingDraft(title, sub, ownedIds, onPick, onCancel) {
  const modal = $('#blessing-modal'), tEl = $('#bl-title'), sEl = $('#bl-sub'), cardsEl = $('#bl-cards'), cancelBtn = $('#bl-cancel');
  if (!modal || !cardsEl) return onPick?.(ABYSS_BLESSINGS[0]);
  unlockMouse();
  const prevState = G.state; G.state = 'panel';
  tEl.textContent = title; sEl.textContent = sub;
  const choices = rollBlessingChoices(ownedIds, 3);
  cardsEl.innerHTML = choices.map((b) => `<button class="bl-card" style="--bc:${b.color}" data-bid="${b.id}">
    <span class="bl-tier">HẠNG ${b.tier}</span>
    <svg class="ic lg" style="color:${b.color}"><use href="#i-${b.icon}"/></svg>
    <b>${b.name}</b>
    <span>${b.desc}</span>
  </button>`).join('');
  modal.classList.remove('hidden');
  cardsEl.querySelectorAll('[data-bid]').forEach((btn) => {
    btn.onclick = () => {
      modal.classList.add('hidden');
      G.state = prevState === 'panel' ? 'play' : 'play';
      SFX.play('wish4');
      onPick?.(choices.find((c) => c.id === btn.dataset.bid));
    };
  });
  cancelBtn.onclick = () => {
    modal.classList.add('hidden');
    G.state = 'play';
    onCancel?.();
  };
}

function setOverworldEnemiesVisible(vis) {
  G.enemies.forEach((e) => { if (!e.dead && !e.abyssId) e.model.root.visible = vis; });
}

function cleanupAbyssVisuals() {
  if (abyssArenaMesh) { scene.remove(abyssArenaMesh); disposeObj(abyssArenaMesh); abyssArenaMesh = null; }
  for (let i = G.enemies.length - 1; i >= 0; i--) {
    const e = G.enemies[i];
    if (e.abyssId) {
      scene.remove(e.model.root); e.hpNode?.remove();
      if (e.iceCage) { scene.remove(e.iceCage); disposeObj(e.iceCage); }
      if (e.stunHalo) { scene.remove(e.stunHalo); disposeObj(e.stunHalo); }
      if (G.lockTarget === e) G.lockTarget = null;
      G.enemies.splice(i, 1);
    }
  }
  setOverworldEnemiesVisible(true);
}

function enterAbyssRun(runCfg, firstBlessing) {
  if (liveEvent) cancelLiveEvent();
  if (G.abyssRun) exitAbyss(false);
  G.mountOn = false; if (hoverBladeMesh) hoverBladeMesh.visible = false;
  const retPos = { x: G.p.x, y: G.p.y, z: G.p.z };
  const uid = `ab_${Date.now().toString(36)}`;
  const cx = VOID.x, cz = VOID.z, cy = getHeight(cx, cz);
  abyssArenaMesh = makeAbyssArenaVisual(28);
  abyssArenaMesh.position.set(cx, cy, cz);
  scene.add(abyssArenaMesh);
  setOverworldEnemiesVisible(false);
  G.abyssRun = {
    uid, mode: runCfg.mode, floor: runCfg.floor || 1, waveIdx: 0, waveNum: runCfg.waveNum || 1,
    cx, cz, cy, radius: 28, timer: runCfg.timeLimit, elapsed: 0, timeLimit: runCfg.timeLimit,
    def: runCfg.def, blessings: firstBlessing ? [firstBlessing.id] : [], rem: 0, retPos,
  };
  G.p.x = cx; G.p.z = cz + 14; G.p.y = getWalkHeight(G.p.x, G.p.z); G.p.vx = G.p.vy = G.p.vz = 0;
  G.p.yaw = Math.PI;
  G.roster.forEach((h) => { h.hp = h.maxHp; h.energy = getHeroDef(h.id).qCost; h.eCd = 0; h.qCd = 0; });
  refreshPowerAndScaleWorld(false);
  if (G.abyssRun.blessings.includes('bl_aegis_thorns')) {
    const ah = G.party[G.activeIdx]; G.shieldHp = Math.max(G.shieldHp, ah.maxHp * 0.6); G.shieldColor = 0xf5c452;
  }
  SFX.play('abyss');
  addDome(cx, cy, cz, 26, 0xc48aff, 1.0);
  spawnAbyssWave(G.abyssRun);
  lockMouse();
}

function spawnAbyssWave(run) {
  const types = run.mode === 'endless' ? run.def.enemies : (run.def.waves[run.waveIdx] || []);
  run.rem = types.length;
  const opts = { abyssId: run.uid, lvlAdd: run.def.lvlAdd, hpMult: run.def.hpMult, atkMult: run.def.atkMult };
  types.forEach((tp, idx) => {
    const a = (idx / Math.max(1, types.length)) * TAU - Math.PI / 2;
    const rr = types.length === 1 ? 0 : 9.5;
    const sx = run.cx + Math.cos(a) * rr, sz = run.cz + Math.sin(a) * rr - 3;
    spawnEnemyInstance(tp, sx, sz, null, null, null, opts);
    addColumn(sx, getHeight(sx, sz), sz, 1.6, 12, 0xc48aff, 0xffe46b, 0.9);
  });
  if (run.blessings.includes('bl_aegis_thorns')) {
    const ah = G.party[G.activeIdx]; G.shieldHp = Math.max(G.shieldHp, ah.maxHp * 0.6); G.shieldColor = 0xf5c452;
  }
  const title = run.mode === 'endless'
    ? `THÁP VÔ TẬN · ĐỢT ${run.waveNum}${run.def.isBossWave ? ' (BOSS!)' : ''}`
    : `TẦNG ${run.floor} · ĐỢT ${run.waveIdx + 1}/${run.def.waves.length}`;
  UI.showReaction(title, '#e09cff');
}

function startAbyssFloor(floorNum) {
  const def = ABYSS_FLOORS.find((f) => f.floor === floorNum);
  if (!def) return;
  UI.closePanel();
  openBlessingDraft(
    `La Hoàn Tầng ${def.floor}: ${def.name}`,
    `Chọn 1 Phước Lành trước khi bước vào trận (${def.subtitle})!`,
    [],
    (bl) => enterAbyssRun({ mode: 'floor', floor: def.floor, def, timeLimit: def.timeLimit }, bl)
  );
}

function startEndlessAbyss() {
  const def = makeEndlessWaveDef(1);
  UI.closePanel();
  openBlessingDraft(
    'Tháp Vô Tận · Khởi Đầu',
    'Mỗi đợt thắng được chọn thêm 1 Phước Lành (tối đa 6) để build bá đạo!',
    [],
    (bl) => enterAbyssRun({ mode: 'endless', waveNum: 1, def, timeLimit: def.timeLimit }, bl)
  );
}

function exitAbyss(restorePos = true, msg = '') {
  if (!G.abyssRun) return;
  const ret = G.abyssRun.retPos;
  cleanupAbyssVisuals();
  G.abyssRun = null;
  refreshPowerAndScaleWorld(false);
  if (restorePos && ret) {
    G.p.x = ret.x; G.p.z = ret.z; G.p.y = Math.max(getWalkHeight(ret.x, ret.z), ret.y);
    G.p.vx = G.p.vy = G.p.vz = 0;
  }
  if (msg) UI.toast(msg, 'rare');
}

function onAbyssEnemyKilled(e) {
  const run = G.abyssRun;
  if (!run || e.abyssId !== run.uid) return;
  run.rem = Math.max(0, run.rem - 1);
  if (run.rem > 0) return;

  if (run.mode === 'endless') {
    grantEventBundle(run.def.rewards, `Tháp Vô Tận Đợt ${run.waveNum}`);
    if (run.waveNum > (G.abyss.endlessBest || 0)) G.abyss.endlessBest = run.waveNum;
    G.party.forEach((h) => { if (h.hp > 0) h.hp = Math.min(h.maxHp, h.hp + h.maxHp * 0.35); });
    const nextWave = run.waveNum + 1;
    const nextDef = makeEndlessWaveDef(nextWave);
    saveGame(true);
    SFX.play('wish5');
    openBlessingDraft(
      `Thắng Đợt ${run.waveNum}! Tiếp Đợt ${nextWave}`,
      'Chọn thêm 1 Phước Lành cộng dồn (tối đa 6) cho đợt kế tiếp!',
      run.blessings,
      (bl) => {
        if (!G.abyssRun) return;
        G.abyssRun.waveNum = nextWave;
        G.abyssRun.def = nextDef;
        G.abyssRun.timer = nextDef.timeLimit;
        G.abyssRun.timeLimit = nextDef.timeLimit;
        if (bl && !G.abyssRun.blessings.includes(bl.id)) {
          if (G.abyssRun.blessings.length >= 6) G.abyssRun.blessings.shift();
          G.abyssRun.blessings.push(bl.id);
        }
        refreshPowerAndScaleWorld(false);
        spawnAbyssWave(G.abyssRun);
        lockMouse();
      },
      () => exitAbyss(true, `Đã dừng Tháp Vô Tận tại kỷ lục Đợt ${run.waveNum}!`)
    );
    return;
  }

  if (run.waveIdx + 1 < run.def.waves.length) {
    run.waveIdx++;
    after(0.9, () => { if (G.abyssRun && G.abyssRun.uid === run.uid) spawnAbyssWave(G.abyssRun); });
    return;
  }
  const elap = run.elapsed;
  const stars = elap <= run.def.time3 ? 3 : elap <= run.def.time2 ? 2 : 1;
  const prevStars = G.abyss.stars[run.floor] || 0;
  const firstClear = run.floor > (G.abyss.bestFloor || 0);
  if (run.floor > (G.abyss.bestFloor || 0)) G.abyss.bestFloor = run.floor;
  if (stars > prevStars) G.abyss.stars[run.floor] = stars;
  if (firstClear || prevStars === 0) grantEventBundle(run.def.firstRewards, `La Hoàn Tầng ${run.floor} (${'★'.repeat(stars)})`);
  else { G.mora += 1200; G.primo += 40; }
  const finishedFloor = run.floor;
  exitAbyss(true);
  SFX.play('wish5');
  saveGame(true);
  UI.toast(`🏆 Chinh phục <b>Tầng ${finishedFloor}</b> đạt <b>${'★'.repeat(stars)}</b> (${Math.round(elap)}s)!`, 'gold');
  UI.openPanel('abyss');
}

function updateAbyss(dt) {
  const run = G.abyssRun;
  if (!run) return;
  run.timer -= dt;
  run.elapsed += dt;
  if (Math.hypot(G.p.x - run.cx, G.p.z - run.cz) > run.radius - 0.6) {
    const dx = G.p.x - run.cx, dz = G.p.z - run.cz, d = Math.hypot(dx, dz) || 1;
    G.p.x = run.cx + (dx / d) * (run.radius - 0.9);
    G.p.z = run.cz + (dz / d) * (run.radius - 0.9);
  }
  if (run.blessings.includes('bl_energy_flood')) {
    G.party.forEach((m) => { m.energy = Math.min(getHeroDef(m.id).qCost, m.energy + 6 * dt); });
  }
  if (blessingThunderCd > 0) blessingThunderCd -= dt;
  if (run.timer <= 0) {
    exitAbyss(true, '⏰ Hết thời gian! Đã rời La Hoàn Thâm Cảnh.');
    UI.openPanel('abyss');
  }
}

function claimAbyssStarMilestone(need) {
  const m = ABYSS_STAR_MILESTONES.find((x) => x.need === need); if (!m) return;
  if (G.abyss.claimedStarMilestones?.[need] || totalAbyssStars(G.abyss) < need) return;
  if (!G.abyss.claimedStarMilestones) G.abyss.claimedStarMilestones = {};
  G.abyss.claimedStarMilestones[need] = true;
  grantEventBundle(m.rewards, m.name);
  SFX.play('wish5'); saveGame(true);
}

function claimAchievement(achId) {
  const a = ACHIEVEMENTS.find((x) => x.id === achId); if (!a) return;
  if (G.achievements.claimed?.[achId]) return;
  const pr = a.progress(G);
  if (pr.cur < pr.max) return;
  if (!G.achievements.claimed) G.achievements.claimed = {};
  G.achievements.claimed[achId] = true;
  G.primo += a.primo || 0; G.mora += a.mora || 0;
  if (a.title) { G.story.title = a.title; UI.toast(`🏅 Danh hiệu mới: <b>${a.title}</b>!`, 'gold'); }
  UI.toast(`🏆 Nhận thưởng Thành Tựu <b>${a.name}</b> (+${a.primo}★, +${a.mora} Mora)!`, 'gold');
  SFX.play('wish5'); saveGame(true);
}

/* ----- THI TRIỂN 8 KỸ NĂNG CHỦ ĐỘNG CHẾ TẠO (Phím V / #btn-v) VỚI VFX 3D RIÊNG BIỆT! ----- */
function useCraftedSkill() {
  if (G.state !== 'play' || G.p.stunT > 0 || G.p.swimming || G.p.climbing) return;
  G.mountOn = false;
  const skId = G.skills?.active;
  if (!skId) { UI.toast('Chưa gắn Kỹ Năng Chế Tạo [V]! Nhấn <b>[K]</b> mở Lò Rèn -> Chế Tạo Kỹ Năng!', 'rare'); return; }
  if ((G.skills.activeCd || 0) > 0) return;
  const ah = G.party[G.activeIdx]; if (!ah || ah.hp <= 0) return;
  const sk = getSkillDef(skId); if (!sk) return;
  G.p.blocking = false;
  autoFaceNearest(16);
  const lv = G.skills.levels?.[skId] || 1;
  G.skills.activeCd = sk.cd * (ah.eCdMult || 1);
  const elH = ELEMENTS[sk.el].hex;
  const dmg = ah.atk * (sk.baseMult + (lv - 1) * sk.perLv);
  const fx = Math.sin(G.p.yaw), fz = Math.cos(G.p.yaw), yaw = G.p.yaw;
  const px = G.p.x, py = G.p.y, pz = G.p.z;
  const gh = (x, z) => getHeight(x, z);
  G.p.atkAnim = 0.34; G.p.qPoseT = 0.42;
  flashSkillLight(elH, 12);
  castLight('strike', elH, 18, px + fx * 3, py + 3.2, pz + fz * 3, 42);
  skillCam('q', ah.id, elH, false);
  SFX.play(sk.el === 'geo' || sk.el === 'dendro' || sk.el === 'hydro' ? 'anemo' : sk.el);
  SFX.play('react');
  UI.showReaction(`✨ ${sk.name.toUpperCase()} (C.${lv})`, ELEMENTS[sk.el].color);
  coop?.broadcastSkill('e', ah.id, px, py, pz, yaw, true);

  if (skId === 'sk_pyro_meteor') {
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU + yaw, rr = i === 0 ? 4.2 : 7.5;
      const mx = px + Math.sin(a) * rr, mz = pz + Math.cos(a) * rr, my = gh(mx, mz);
      after(i * 0.08, () => {
        addColumn(mx, my, mz, 1.9, 13, 0xff320a, 0xffe46b, 0.95);
        addDome(mx, my, mz, 5.2, 0xff7028, 0.65);
        burst(mx, my + 1.2, mz, 0xffa838, 22, 10);
        aoePlayer(mx, mz, 5.8, dmg * 0.46, 'pyro', 10, true);
      });
    }
    addGroundWave(px, py, pz, yaw, 12, 0xff6a2a, TAU, 0.8);
  } else if (skId === 'sk_electro_cut') {
    movePlayerSafe(fx * 4.5, fz * 4.5);
    addSlashArc(G.p.x, G.p.y + 1.25, G.p.z, yaw, 1.6, 8.2, 0.42, 0xc48aff, -Math.PI / 2, 0.45, 5.2);
    addSlashArc(G.p.x, G.p.y + 1.35, G.p.z, yaw, 1.6, 8.2, 0.42, 0xffffff, -Math.PI / 2, -0.45, 5.2);
    addBoltFX(G.p.x, G.p.y, G.p.z, 24, 0xc48aff, 0.65);
    addDome(G.p.x, G.p.y, G.p.z, 8.8, 0xc48aff, 0.72);
    aoePlayer(G.p.x, G.p.z, 9.0, dmg, 'electro', 12, true);
  } else if (skId === 'sk_cryo_zero') {
    addSpikes(px, py, pz, 0, 0x82e0ff, { style: 'ice', layout: 'ring', radius: 6.5, count: 12 }, 1.25);
    addDome(px, py, pz, 9.8, 0x9fe8ff, 0.85);
    addGroundWave(px, py, pz, yaw, 11, 0x82e0ff, TAU, 0.8);
    aoePlayer(px, pz, 9.5, dmg, 'cryo', 8, true);
    G.enemies.forEach((e) => { if (!e.dead && Math.hypot(e.x - px, e.z - pz) < 9.5) e.frozen = Math.max(e.frozen || 0, 3.0); });
  } else if (skId === 'sk_geo_aegis') {
    G.shieldHp = Math.max(G.shieldHp, ah.maxHp * 0.45); G.shieldColor = 0xf5c452;
    addSpikes(px, py, pz, 0, 0xd9a441, { style: 'geo', layout: 'ring', radius: 6.2, count: 10 }, 1.15);
    addDome(px, py, pz, 9.5, 0xf5c452, 0.85);
    addGroundWave(px, py, pz, yaw, 11, 0xffdf7a, TAU, 0.8);
    aoePlayer(px, pz, 9.2, dmg, 'geo', 14, true);
    UI.toast('🛡 Thánh Khiên Phản Chấn: Bọc Khiên 45% HP!', 'gold');
  } else if (skId === 'sk_anemo_sing') {
    const cx = px + fx * 5.0, cz = pz + fz * 5.0, cy = gh(cx, cz);
    G.enemies.forEach((e) => { if (!e.dead && e.type !== 'boss' && e.type !== 'event_overlord' && Math.hypot(e.x - cx, e.z - cz) < 14) { e.x = lerp(e.x, cx, 0.78); e.z = lerp(e.z, cz, 0.78); } });
    addColumn(cx, cy, cz, 3.2, 17, 0x4fe8c0, 0xffffff, 1.05);
    addDome(cx, cy, cz, 10.5, 0x54e0b8, 0.85);
    addGroundWave(cx, cy, cz, yaw, 12, 0x7ef7cc, TAU, 0.82);
    aoePlayer(cx, cz, 10.0, dmg, 'anemo', 12, true);
  } else if (skId === 'sk_hydro_dragon') {
    G.party.forEach((m) => { if (m.hp > 0) m.hp = Math.min(m.maxHp, m.hp + m.maxHp * 0.26); });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU, cx = px + Math.cos(a) * 6.0, cz = pz + Math.sin(a) * 6.0;
      after(i * 0.06, () => addColumn(cx, gh(cx, cz), cz, 1.5, 11, 0x1f8fff, 0xe6fdff, 0.95));
    }
    addGroundWave(px, py, pz, yaw, 11.5, 0x45d8ff, TAU, 0.85);
    aoePlayer(px, pz, 9.8, dmg, 'hydro', 8, false);
    UI.toast('💧 Thủy Long Cuồng Nộ: Hồi +26% HP toàn đội!', 'good');
  } else if (skId === 'sk_dendro_cage') {
    addSpikes(px, py, pz, 0, 0x57c23a, { style: 'vine', layout: 'ring', radius: 6.5, count: 12 }, 1.25);
    addGroundWave(px, py, pz, yaw, 10.5, 0x7be856, TAU, 0.8);
    for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU; spawnDendroCore(px + Math.cos(a) * 4.2, py, pz + Math.sin(a) * 4.2, dmg * 0.65); }
    aoePlayer(px, pz, 9.2, dmg, 'dendro', 7, true);
  } else if (skId === 'sk_void_slash') {
    G.hitStop = 0.06;
    triggerBurstFlash(0xffd25a, getHeroDef(ah.id).name, sk.name, 'electro');
    addSlashArc(px + fx * 2, py + 1.35, pz + fz * 2, yaw, 1.5, 10.5, 0.52, 0xffd25a, -Math.PI / 2, 0.55, 5.6);
    addSlashArc(px + fx * 2, py + 1.35, pz + fz * 2, yaw, 1.5, 10.5, 0.52, 0xc48aff, -Math.PI / 2, -0.55, 5.6);
    addDome(px + fx * 2.5, py, pz + fz * 2.5, 12.5, 0xd89cff, 0.92);
    addGroundWave(px, py, pz, yaw, 14, 0xffe066, TAU, 0.92);
    addBoltFX(px + fx * 4.5, py, pz + fz * 4.5, 26, 0xffe066, 0.72);
    aoePlayer(px + fx * 2.5, pz + fz * 2.5, 11.8, dmg, 'electro', 16, true);
  }
}

/* ----- HỆ THỐNG SỰ KIỆN THẾ GIỚI 3D KIẾM ĐỒ (Phím T) ----- */
function cleanupLiveEventVisuals() {
  if (!liveEvent) return;
  if (liveEvent.ringMesh) { scene.remove(liveEvent.ringMesh); disposeObj(liveEvent.ringMesh); }
  (liveEvent.caches || []).forEach((c) => { if (c.mesh) { scene.remove(c.mesh); disposeObj(c.mesh); } });
  for (let i = G.enemies.length - 1; i >= 0; i--) {
    if (G.enemies[i].eventId === liveEvent.uid) {
      const e = G.enemies[i];
      scene.remove(e.model.root); e.hpNode?.remove();
      if (e.iceCage) { scene.remove(e.iceCage); disposeObj(e.iceCage); }
      if (e.stunHalo) { scene.remove(e.stunHalo); disposeObj(e.stunHalo); }
      G.enemies.splice(i, 1);
    }
  }
  liveEvent = null;
}

function grantEventBundle(rw, label) {
  if (!rw) return;
  if (rw.primo) G.primo += rw.primo;
  if (rw.mora) G.mora += Math.round(rw.mora * (G.power?.rewardMult || 1));
  if (rw.arXp) addArXp(rw.arXp);
  if (rw.intertwined) G.wish.intertwined += rw.intertwined;
  Object.entries(rw.items || {}).forEach(([k, n]) => (G.bag[k] = (G.bag[k] || 0) + n));
  if (rw.artStar) {
    const art = rollArtifact(pick(ART_SETS), pick(ARTIFACT_SLOTS).id, rw.artStar);
    G.artBag.unshift(art);
    UI.toast(`🌟 Thưởng Sự Kiện TDV ${art.star}★: <b>${art.name}</b>!`, 'gold');
  }
  if (label) UI.toast(`🏆 Hoàn thành <b>${label}</b>! Đã nhận trọn gói phần thưởng Sự Kiện!`, 'gold');
}

function finishLiveEvent(success, reason = '') {
  if (!liveEvent) return;
  const evDef = liveEvent.def;
  cleanupLiveEventVisuals();
  if (success) {
    G.events.completed = (G.events.completed || 0) + 1;
    grantEventBundle(evDef.rewards, evDef.name);
    SFX.play('wish5');
    burst(G.p.x, G.p.y + 1.8, G.p.z, 0xffe066, 44, 11);
    checkQuests(); saveGame(true);
  } else {
    UI.toast(`Sự kiện kết thúc: ${reason || 'Đã hủy'}.`, 'rare');
  }
}

function spawnEventWave(ev) {
  const types = ev.def.waves[ev.waveIdx] || [];
  ev.rem = types.length;
  types.forEach((tp, idx) => {
    const a = (idx / Math.max(1, types.length)) * TAU + rand(-0.3, 0.3);
    const sx = ev.cx + Math.cos(a) * 9.5, sz = ev.cz + Math.sin(a) * 9.5;
    spawnEnemyInstance(tp, sx, sz, null, null, ev.uid);
    addColumn(sx, getHeight(sx, sz), sz, 1.4, 10, 0xff7052, 0xffe46b, 0.8);
  });
  ev.bannerText = `⚔ Đấu Trường Luyện Ngục · Đợt ${ev.waveIdx + 1}/${ev.def.waves.length} (Còn ${ev.rem} quái)`;
  UI.showReaction(`ĐỢT ${ev.waveIdx + 1} / ${ev.def.waves.length}`, '#ff9468');
  SFX.play('react');
}

function startWorldEvent(evId) {
  if (liveEvent) { UI.toast('Đang có sự kiện diễn ra ngoài map!', 'rare'); return; }
  const def = WORLD_EVENTS.find((x) => x.id === evId); if (!def) return;
  const uid = `ev_${Date.now().toString(36)}`;
  const cx = G.p.x, cz = G.p.z, cy = getHeight(cx, cz);
  const ringMesh = makeMagicCircle(14.5, parseInt(def.color.slice(1), 16));
  ringMesh.position.set(cx, cy + 0.25, cz);
  scene.add(ringMesh);
  liveEvent = { uid, id: evId, def, cx, cz, ringMesh, waveIdx: 0, rem: 0, timer: def.duration || 0, score: 0, harvested: 0, caches: [], bannerText: def.name };
  addDome(cx, cy, cz, 14, parseInt(def.color.slice(1), 16), 0.9);
  SFX.play('wish4');

  if (evId === 'arena_waves') {
    spawnEventWave(liveEvent);
  } else if (evId === 'world_boss') {
    const fx = Math.sin(G.p.yaw), fz = Math.cos(G.p.yaw);
    const bx = cx + fx * 12, bz = cz + fz * 12;
    const boss = spawnEnemyInstance('event_overlord', bx, bz, null, null, uid);
    liveEvent.rem = 1;
    liveEvent.bannerText = `🐉 Săn Boss Đột Biến · ${boss.name} (Cấp ${boss.lvl})`;
    addColumn(bx, getHeight(bx, bz), bz, 3.0, 20, 0xc448ff, 0xffe066, 1.3);
    UI.showReaction('🐉 CHÚA TỂ HƯ KHÔNG ĐỘT BIẾN XUẤT HIỆN!', '#e08cff');
  } else if (evId === 'meteor_rush') {
    for (let i = 0; i < def.targetCount; i++) {
      const a = (i / def.targetCount) * TAU + rand(-0.2, 0.2), rr = rand(9, 22);
      const mx = cx + Math.cos(a) * rr, mz = cz + Math.sin(a) * rr, my = getHeight(mx, mz);
      const mesh = new THREE.Group();
      const cry = new THREE.Mesh(new THREE.OctahedronGeometry(0.75, 0), new THREE.MeshBasicMaterial({ color: 0x6ee8ff }));
      cry.position.y = 1.1;
      const halo = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.08, 6, 20), new THREE.MeshBasicMaterial({ color: 0xffe066 }));
      halo.rotation.x = Math.PI / 2; halo.position.y = 0.22;
      mesh.add(cry, halo); mesh.position.set(mx, my, mz); scene.add(mesh);
      liveEvent.caches.push({ x: mx, y: my, z: mz, mesh, taken: false });
      addColumn(mx, my, mz, 1.0, 12, 0x6ee8ff, 0xffffff, 0.9);
    }
    ['hilichurl', 'mitachurl', 'slime_electro'].forEach((tp, idx) => {
      const a = idx * 2.1; spawnEnemyInstance(tp, cx + Math.cos(a) * 14, cz + Math.sin(a) * 14, null, null, uid);
    });
    liveEvent.bannerText = `💎 Cơn Mưa Tinh Thạch · 0/${def.targetCount} · ${Math.ceil(liveEvent.timer)}s`;
    UI.toast('💎 Chạy lại gần 6 khối Sao Băng xanh để thu hoạch trước khi hết 60s!', 'gold');
  } else if (evId === 'parry_trial') {
    ['mitachurl', 'void_knight', 'hilichurl'].forEach((tp, idx) => {
      const a = (idx / 3) * TAU; spawnEnemyInstance(tp, cx + Math.cos(a) * 8.5, cz + Math.sin(a) * 8.5, null, null, uid);
    });
    liveEvent.bannerText = `🛡 Thử Thách Phản Đòn · Điểm 0/${def.targetScore} · ${Math.ceil(liveEvent.timer)}s`;
    UI.toast('🛡 Ghi đủ 4 điểm bằng Parry [R/RMB] (+2đ), Né Hoàn Hảo [Shift] (+1đ) hoặc làm Choáng quái (+1đ)!', 'gold');
  }
}

function onEventEnemyKilled(e) {
  if (!liveEvent || e.eventId !== liveEvent.uid) return;
  if (liveEvent.id === 'arena_waves') {
    liveEvent.rem = Math.max(0, liveEvent.rem - 1);
    if (liveEvent.rem === 0) {
      if (liveEvent.waveIdx + 1 < liveEvent.def.waves.length) {
        liveEvent.waveIdx++;
        after(1.0, () => { if (liveEvent && liveEvent.id === 'arena_waves') spawnEventWave(liveEvent); });
      } else finishLiveEvent(true);
    } else {
      liveEvent.bannerText = `⚔ Đấu Trường Luyện Ngục · Đợt ${liveEvent.waveIdx + 1}/${liveEvent.def.waves.length} (Còn ${liveEvent.rem} quái)`;
    }
  } else if (liveEvent.id === 'world_boss' && e.type === 'event_overlord') {
    finishLiveEvent(true);
  }
}

function notifyEventProgress(kind) {
  if (!liveEvent || liveEvent.id !== 'parry_trial') return;
  const pts = kind === 'parry' ? 2 : 1;
  liveEvent.score += pts;
  liveEvent.bannerText = `🛡 Thử Thách Phản Đòn · Điểm ${liveEvent.score}/${liveEvent.def.targetScore} · ${Math.ceil(liveEvent.timer)}s`;
  UI.toast(`🛡 +${pts} điểm Thử Thách Phản Đòn (${liveEvent.score}/${liveEvent.def.targetScore})!`, 'gold');
  if (liveEvent.score >= liveEvent.def.targetScore) finishLiveEvent(true);
}

function updateLiveEvent(dt) {
  if (!liveEvent) return;
  if (Math.hypot(G.p.x - liveEvent.cx, G.p.z - liveEvent.cz) > 75) {
    finishLiveEvent(false, 'Bạn đã rời khỏi khu vực Sự Kiện!');
    return;
  }
  if (liveEvent.ringMesh?.material?.uniforms?.uTime) liveEvent.ringMesh.material.uniforms.uTime.value = G.t;
  if (liveEvent.def.duration) {
    liveEvent.timer -= dt;
    if (liveEvent.id === 'meteor_rush') {
      liveEvent.caches.forEach((c) => {
        if (c.taken) return;
        c.mesh.rotation.y += dt * 2.5;
        if (Math.hypot(G.p.x - c.x, G.p.z - c.z) < 3.0) {
          c.taken = true; c.mesh.visible = false; liveEvent.harvested++;
          G.bag.astral_ore = (G.bag.astral_ore || 0) + 1; G.mora += 300;
          burst(c.x, c.y + 1.2, c.z, 0x6ee8ff, 22, 8); SFX.play('orb');
          UI.toast(`💎 Thu hoạch Sao Băng (${liveEvent.harvested}/${liveEvent.def.targetCount})! +1 Quặng Tinh Tú`, 'good');
        }
      });
      liveEvent.bannerText = `💎 Cơn Mưa Tinh Thạch · ${liveEvent.harvested}/${liveEvent.def.targetCount} · ${Math.max(0, Math.ceil(liveEvent.timer))}s`;
      if (liveEvent.harvested >= liveEvent.def.targetCount) { finishLiveEvent(true); return; }
    } else if (liveEvent.id === 'parry_trial') {
      liveEvent.bannerText = `🛡 Thử Thách Phản Đòn · Điểm ${liveEvent.score}/${liveEvent.def.targetScore} · ${Math.max(0, Math.ceil(liveEvent.timer))}s`;
    }
    if (liveEvent.timer <= 0) finishLiveEvent(false, 'Hết thời gian thử thách!');
  }
}

function cancelLiveEvent() { finishLiveEvent(false, 'Bạn đã hủy sự kiện'); }

function claimEventMilestone(mId) {
  const m = EVENT_MILESTONES.find((x) => x.id === mId); if (!m) return;
  if (G.events.claimedMilestones[mId] || (G.events.completed || 0) < m.need) return;
  G.events.claimedMilestones[mId] = true;
  grantEventBundle(m.rewards, m.name); SFX.play('wish5'); saveGame(true);
}

function buyEventShopItem(id) {
  const it = EVENT_SHOP.find((x) => x.id === id); if (!it) return;
  if ((G.bag.event_token || 0) < it.cost) return;
  G.bag.event_token -= it.cost;
  grantEventBundle(it.give, '');
  UI.toast(`🛒 Đã đổi thành công: <b>${it.name}</b>!`, 'gold'); SFX.play('chest'); saveGame(true);
}

/* ----- HỆ THỐNG BẠN ĐỒNG HÀNH DẪN ĐƯỜNG (TINH LINH LYRA) & TIA SÁNG DẪN ĐƯỜNG 3D ----- */
function getGuideTarget() {
  // 0) Ưu tiên tối thượng: La Hoàn Thâm Cảnh đang diễn ra!
  if (G.abyssRun) {
    const abEn = G.enemies.filter((e) => !e.dead && e.abyssId === G.abyssRun.uid)
      .sort((a, b) => Math.hypot(a.x - G.p.x, a.z - G.p.z) - Math.hypot(b.x - G.p.x, b.z - G.p.z));
    if (abEn.length) {
      return {
        x: abEn[0].x, z: abEn[0].z, label: abEn[0].name, color: 0xc48aff,
        tip: abEn[0].stunT > 0 ? 'Nhấn [X] ngay để tung KẾT LIỄU TUYỆT KỸ!' : `Hạ gục ${abEn[0].name} trước khi hết giờ La Hoàn!`,
      };
    }
  }
  // 1) Ưu tiên cao nhất: Sự Kiện Thế Giới 3D đang diễn ra!
  if (liveEvent) {
    if (liveEvent.id === 'meteor_rush') {
      const rem = (liveEvent.caches || []).filter((c) => !c.taken);
      if (rem.length) {
        rem.sort((a, b) => Math.hypot(a.x - G.p.x, a.z - G.p.z) - Math.hypot(b.x - G.p.x, b.z - G.p.z));
        return { x: rem[0].x, z: rem[0].z, label: 'Sao Băng Tinh Thạch', color: 0x6ee8ff, tip: 'Đi theo tia sáng xanh cùng Lyra để thu hoạch khối Sao Băng gần nhất!' };
      }
    }
    const evEn = G.enemies.filter((e) => !e.dead && e.eventId === liveEvent.uid)
      .sort((a, b) => Math.hypot(a.x - G.p.x, a.z - G.p.z) - Math.hypot(b.x - G.p.x, b.z - G.p.z));
    if (evEn.length) {
      return {
        x: evEn[0].x, z: evEn[0].z, label: evEn[0].name, color: 0xff8468,
        tip: liveEvent.id === 'parry_trial'
          ? 'Giữ Chuột Phải hoặc [R] đúng lúc quái vung đòn để Parry (+2 điểm)!'
          : `Đánh bại ${evEn[0].name} để hoàn thành Sự Kiện và nhận thưởng 5★!`,
      };
    }
    return { x: liveEvent.cx, z: liveEvent.cz, label: liveEvent.def.name, color: 0xff9468, tip: 'Quay lại tâm vòng sáng Sự Kiện!' };
  }

  // 2) Chương Cốt Truyện Sử Thi hiện tại (1 -> 18)
  const act = getActiveStoryAct(G.story);
  if (act && act.target) {
    let panelHint = null;
    if ([4, 5, 11, 13, 16].includes(act.act)) panelHint = 'craft';
    else if ([6, 12, 15, 17].includes(act.act)) panelHint = 'events';
    const hintKey = panelHint === 'craft' ? ' (nhấn [K] mở Lò Rèn hoặc [C] Build!)' : panelHint === 'events' ? ' (nhấn [T] mở Sự Kiện Thế Giới!)' : '';
    return {
      x: act.target.x, z: act.target.z, label: act.target.label, color: 0xffe066, panelHint,
      tip: `${act.objective}${hintKey}`,
    };
  }

  // 3) Nhiệm vụ khám phá thế giới còn lại
  const q = QUESTS.find((qq) => !G.qDone[qq.id]);
  if (q) {
    if (q.id === 'q_statue') return { x: STATUE.x, z: STATUE.z, label: 'Đài Thần Phong', color: 0x62ffe0, tip: q.desc };
    if (q.id === 'q_city') return { x: CITY.x, z: CITY.z, label: 'Thành Phong Lĩnh', color: 0xffe066, tip: q.desc };
    if (q.id === 'q_crag') return { x: CRAG.x, z: CRAG.z, label: 'Vách Đá Hoàng Kim', color: 0xffc864, tip: q.desc };
    if (q.id === 'q_snow') return { x: SNOW.x, z: SNOW.z, label: 'Đỉnh Băng Giá', color: 0x82e0ff, tip: q.desc };
    if (q.id === 'q_boss') return { x: VOID.x, z: VOID.z, label: 'Vực Hư Không · Boss', color: 0xd88cff, tip: q.desc };
    if (q.id === 'q_orbs') {
      const orb = (world?.windOrbs || []).filter((o) => !o.taken)
        .sort((a, b) => Math.hypot(a.x - G.p.x, a.z - G.p.z) - Math.hypot(b.x - G.p.x, b.z - G.p.z))[0];
      if (orb) return { x: orb.x, z: orb.z, label: 'Phong Thần Đồng gần nhất', color: 0x7effe0, tip: 'Nhấn Space ×2 trên không để bung Cánh Gió nhặt Phong Thần Đồng!' };
    }
  }
  return null;
}

function compassDirVi(dx, dz) {
  const a = Math.atan2(dx, -dz); // 0 = Bắc (-Z), PI/2 = Đông (+X)
  const dirs = ['Bắc', 'Đông Bắc', 'Đông', 'Đông Nam', 'Nam', 'Tây Nam', 'Tây', 'Tây Bắc'];
  const idx = ((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8;
  return dirs[idx];
}

function showLyraTip(text, dur = 5.5) {
  const elTip = $('#lyra-tip'), txtEl = $('#lt-txt');
  if (!elTip || !txtEl || !text) return;
  txtEl.textContent = text;
  elTip.classList.remove('hidden');
  guideState.tipT = dur;
}

function triggerQuestGuidePulse() {
  if (G.state !== 'play') return;
  G.guideOn = true;
  guideState.pulseT = 1.65;
  SFX.play('guide');
  const tgt = getGuideTarget();
  if (!tgt) {
    showLyraTip('Bạn đã hoàn thành toàn bộ mục tiêu hiện tại! Nhấn [T] mở Sự Kiện kiếm đồ hoặc [F2] tỷ thí PvP nhé!', 5.0);
    return;
  }
  const dx = tgt.x - G.p.x, dz = tgt.z - G.p.z, dist = Math.round(Math.hypot(dx, dz));
  const dir = compassDirVi(dx, dz);
  burst(guideState.x, guideState.y, guideState.z, tgt.color || 0xffe066, 18, 5.5);
  addRing(G.p.x, G.p.y + 0.15, G.p.z, 5.5, 0.55, tgt.color || 0xffe066);
  showLyraTip(`Đi theo Tia Sáng hướng ${dir} (${dist}m) tới ${tgt.label} — ${tgt.tip}`, 6.5);
}

function toggleQuestGuide() {
  G.guideOn = !G.guideOn;
  SFX.play('ui');
  if (G.guideOn) triggerQuestGuidePulse();
  else {
    $('#lyra-tip')?.classList.add('hidden');
    $('#quest-marker')?.classList.add('hidden');
    UI.toast('Đã tắt Tia Sáng & Bạn đồng hành Lyra (nhấn G để gọi lại bất cứ lúc nào).', '');
  }
}

function updateQuestGuide(dt) {
  const marker = $('#quest-marker'), tipEl = $('#lyra-tip');
  if (guideState.tipT > 0) {
    guideState.tipT -= dt;
    if (guideState.tipT <= 0 && tipEl) tipEl.classList.add('hidden');
  }
  if (guideState.pulseT > 0) guideState.pulseT = Math.max(0, guideState.pulseT - dt);

  if (G.state !== 'play' || !G.guideOn || !guideCompanion || !guideBeam || !guideBeacon) {
    if (guideCompanion) guideCompanion.visible = false;
    if (guideBeam) guideBeam.visible = false;
    if (guideBeacon) guideBeacon.visible = false;
    if (marker) marker.classList.add('hidden');
    return;
  }

  const tgt = getGuideTarget();
  const curActNum = G.story?.act || 1;
  if (tgt && guideState.lastAct !== curActNum && !storyPlaying) {
    guideState.lastAct = curActNum;
    const dist0 = Math.round(Math.hypot(tgt.x - G.p.x, tgt.z - G.p.z));
    showLyraTip(`Đi theo Lyra & Tia Sáng vàng (${dist0}m tới ${tgt.label})! Nhấn [G] bất cứ lúc nào để gọi sóng dẫn đường.`, 6.5);
  }

  // 1) Bạn đồng hành 3D Tinh Linh Sao · Lyra bay dẫn phía trước hoặc lượn cạnh vai người chơi!
  guideCompanion.visible = true;
  let desiredX, desiredZ, desiredY, desiredYaw;
  let dist = 0, dirX = Math.sin(G.p.yaw), dirZ = Math.cos(G.p.yaw);
  if (tgt) {
    const dx = tgt.x - G.p.x, dz = tgt.z - G.p.z;
    dist = Math.hypot(dx, dz);
    if (dist > 0.1) { dirX = dx / dist; dirZ = dz / dist; }
  }
  const leading = !!(tgt && dist > 4.5);
  if (leading) {
    const leadDist = Math.min(dist - 1.5, guideState.pulseT > 0 ? 6.2 : 3.8);
    const sideWobble = Math.sin(G.t * 2.1) * 0.72;
    desiredX = G.p.x + dirX * leadDist - dirZ * sideWobble;
    desiredZ = G.p.z + dirZ * leadDist + dirX * sideWobble;
    desiredY = Math.max(G.p.y + 1.5, getWalkHeight(desiredX, desiredZ) + 1.85) + Math.sin(G.t * 3.4) * 0.22;
    // Khi đã bay trước một đoạn, Lyra hơi ngoái lại nhìn người chơi mời gọi!
    desiredYaw = Math.sin(G.t * 0.9) > 0.45 ? Math.atan2(G.p.x - desiredX, G.p.z - desiredZ) : Math.atan2(dirX, dirZ);
  } else {
    const rx = Math.cos(G.p.yaw), rz = -Math.sin(G.p.yaw);
    desiredX = G.p.x + rx * 1.15 - Math.sin(G.p.yaw) * 0.35;
    desiredZ = G.p.z + rz * 1.15 - Math.cos(G.p.yaw) * 0.35;
    desiredY = G.p.y + 1.92 + Math.sin(G.t * 3.2) * 0.18;
    desiredYaw = G.p.yaw;
  }
  const gk = 1 - Math.exp(-dt * (guideState.pulseT > 0 ? 7.5 : 4.2));
  guideState.x = lerp(guideState.x, desiredX, gk);
  guideState.y = lerp(guideState.y, desiredY, gk);
  guideState.z = lerp(guideState.z, desiredZ, gk);
  guideState.yaw = lerpAngle(guideState.yaw, desiredYaw, dt * 6);
  guideCompanion.position.set(guideState.x, guideState.y, guideState.z);
  guideCompanion.rotation.y = guideState.yaw;

  const cu = guideCompanion.userData;
  if (cu) {
    const fl = Math.sin(G.t * 15) * 0.58;
    cu.wingL.rotation.y = -0.35 + fl;
    cu.wingR.rotation.y = 0.35 - fl;
    cu.halo.rotation.z = G.t * 2.4;
    cu.starCore.rotation.y = G.t * 3.5;
    cu.scarf.rotation.x = 0.5 + Math.sin(G.t * 6.2) * 0.22;
  }
  guideState.sparkleT -= dt;
  if (guideState.sparkleT <= 0) {
    guideState.sparkleT = guideState.pulseT > 0 ? 0.08 : 0.26;
    burst(guideState.x, guideState.y + 0.1, guideState.z, tgt?.color || 0xffe066, 1, 1.3);
  }

  // 2) Tia Sáng Dẫn Đường 3D uốn lượn theo địa hình về phía mục tiêu (0-GC in-place buffer update!)
  if (tgt && dist > 4.2) {
    guideBeam.visible = true;
    const segs = guideBeam.userData.segments;
    const posAttr = guideBeam.geometry.attributes.position;
    const len = Math.min(dist - 1.2, guideState.pulseT > 0 ? 32 : 24);
    const startOff = 1.65;
    const halfW = guideState.pulseT > 0 ? 0.44 : 0.30;
    const px0 = -dirZ, pz0 = dirX; // vector vuông góc ngang mặt đất
    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      const dAlong = startOff + u * Math.max(2, len - startOff);
      const sway = Math.sin(u * Math.PI) * Math.sin(G.t * 1.6 - u * 3.2) * 0.48;
      const cx = G.p.x + dirX * dAlong + px0 * sway;
      const cz = G.p.z + dirZ * dAlong + pz0 * sway;
      const cy = getWalkHeight(cx, cz) + 0.78 + Math.sin(u * Math.PI) * 0.62;
      const wScale = halfW * (0.65 + 0.45 * Math.sin(u * Math.PI));
      posAttr.setXYZ(i * 2,     cx - px0 * wScale, cy, cz - pz0 * wScale);
      posAttr.setXYZ(i * 2 + 1, cx + px0 * wScale, cy, cz + pz0 * wScale);
    }
    posAttr.needsUpdate = true;
    const bm = guideBeam.userData.mat;
    bm.uniforms.uTime.value = G.t;
    bm.uniforms.uPulse.value = clamp(guideState.pulseT / 1.65, 0, 1);
    bm.uniforms.uColorA.value.setHex(tgt.color || 0xffe066);
  } else {
    guideBeam.visible = false;
  }

  // 3) Cột Sáng Mục Tiêu 3D tại tọa độ đích
  if (tgt && dist > 3.5) {
    guideBeacon.visible = true;
    const by = getHeight(tgt.x, tgt.z);
    guideBeacon.position.set(tgt.x, by, tgt.z);
    const bu = guideBeacon.userData;
    bu.colMat.uniforms.uTime.value = G.t;
    bu.colMat.uniforms.uColor.value.setHex(tgt.color || 0xffe066);
    bu.diamond.rotation.y = G.t * 2.4;
    bu.diamond.position.y = 4.4 + Math.sin(G.t * 3.2) * 0.45;
    bu.ring.scale.setScalar(1 + Math.sin(G.t * 4) * 0.14);
  } else {
    guideBeacon.visible = false;
  }

  // 4) Ghim Mục Tiêu Nổi trên Màn Hình (#quest-marker) — tự bám mép màn hình nếu mục tiêu sau lưng!
  if (marker && tgt && dist > 3.2) {
    const ty = getHeight(tgt.x, tgt.z) + 4.4;
    guideProjVec.set(tgt.x, ty, tgt.z).project(camera);
    const behind = guideProjVec.z > 1;
    let sx = (guideProjVec.x * 0.5 + 0.5) * innerWidth;
    let sy = (-guideProjVec.y * 0.5 + 0.5) * innerHeight;
    if (behind) { sx = innerWidth - sx; sy = innerHeight - 152; }
    const padX = 76, padTop = 76, padBot = 148;
    const clamped = behind || sx < padX || sx > innerWidth - padX || sy < padTop || sy > innerHeight - padBot;
    sx = clamp(sx, padX, innerWidth - padX);
    sy = clamp(sy, padTop, innerHeight - padBot);
    marker.classList.remove('hidden');
    marker.classList.toggle('edge', clamped);
    marker.style.left = `${sx}px`;
    marker.style.top = `${sy}px`;
    const icoEl = marker.querySelector('.qm-ico');
    if (icoEl) icoEl.textContent = !clamped ? '◆' : sx <= padX + 2 ? '◀' : sx >= innerWidth - padX - 2 ? '▶' : sy <= padTop + 2 ? '▲' : '▼';
    const dEl = $('#qm-dist'), lEl = $('#qm-lbl');
    if (dEl) dEl.textContent = `${Math.round(dist)}m`;
    if (lEl) lEl.textContent = tgt.label;
  } else if (marker) {
    marker.classList.add('hidden');
  }
}

/* ----- World Interactions ----- */
function getNearestInteract() {
  const px = G.p.x, pz = G.p.z;
  if (Math.hypot(px - STATUE.x, pz - STATUE.z) < 5.5) return { label: 'Cộng hưởng Đài Thần Phong (Hồi máu & Nâng Thể Lực)', fn: interactStatue };
  for (const wp of world.waypoints) if (!wp.unlocked && Math.hypot(px - wp.x, pz - wp.z) < 5) return { label: `Mở Điểm Dịch Chuyển: ${wp.name}`, fn: () => unlockWaypoint(wp) };
  for (const ch of world.chests) if (!ch.open && Math.hypot(px - ch.x, pz - ch.z) < 4) return { label: ch.sealed ? 'Rương đang bị phong ấn! Hạ quái quanh đây.' : 'Mở Rương Kho Báu', fn: () => openChest(ch) };
  if (chunkStreamer) for (const l of chunkStreamer.leyLines) if (!l.done && !l.active && Math.hypot(px - l.x, pz - l.z) < 4.8) return { label: `Kích hoạt Hoa Địa Mạch (${l.isGold ? 'Mora & ★' : 'Kinh nghiệm & ★'})`, fn: () => triggerLeyLine(l) };
  for (const pt of world.cookingPots) if (Math.hypot(px - pt.x, pz - pt.z) < 3.6) return { label: 'Nấu ăn tại Nồi Nấu Ăn', fn: () => UI.openPanel('cook') };
  for (const gn of world.gatherNodes) if (!gn.taken && Math.hypot(px - gn.x, pz - gn.z) < 3.2) return { label: `Nhặt ${ITEMS[gn.id].name}`, fn: () => gatherItem(gn) };
  for (const n of world.npcs) if (Math.hypot(px - n.x, pz - n.z) < 4.5) return { label: `Trò chuyện với ${n.name}`, fn: () => talkNpc(n) };
  return null;
}
function interactStatue() {
  G.roster.forEach((h) => (h.hp = h.maxHp));
  if (!G.flags.statue) { G.flags.statue = true; revealArea(world, STATUE.x, STATUE.z, 95); G.primo += 160; addArXp(120); UI.toast('Đã thắp sáng bản đồ quanh Thảo Nguyên Gió! +160 Nguyên Thạch', 'gold'); }
  const extra = G.orbsTaken * 10;
  if (100 + extra > G.maxStam) { G.maxStam = 100 + extra; G.stam = G.maxStam; UI.toast(`Thể lực tối đa tăng lên ${G.maxStam}!`, 'gold'); }
  else UI.toast('Toàn bộ nhân vật đã hồi đầy HP!', 'good');
  burst(STATUE.x, getHeight(STATUE.x, STATUE.z) + 3, STATUE.z, 0x62ffe0, 28, 7); SFX.play('heal'); checkQuests(); saveGame();
}
function unlockWaypoint(wp) {
  wp.unlocked = true; wp.crystal.material.color.setHex(0x62e8ff); wp.ring.material.color.setHex(0x9cf7ff);
  revealArea(world, wp.x, wp.z, 72); G.primo += 50; addArXp(60);
  UI.toast(`Đã mở <b>${wp.name}</b>! +50 Nguyên Thạch`, 'good'); SFX.play('orb'); checkQuests(); saveGame();
}
function openChest(ch) {
  if (ch.sealed) return UI.toast('Hãy đánh bại quái canh giữ quanh rương trước!', 'rare');
  ch.open = true; if (ch.flagId) G.flags[ch.flagId] = true; const primo = [20, 40, 80, 160][ch.rar], mora = [300, 600, 1100, 2000][ch.rar];
  G.primo += primo; G.mora += mora; addArXp(35 + ch.rar * 20);
  if (ch.rar >= 1) {
    const sl = pick(ARTIFACT_SLOTS), set = pick(ART_SETS), star = Math.min(5, ch.rar + 2);
    const art = rollArtifact(set, sl.id, star);
    if (!G.party[G.activeIdx].arts[sl.id]) G.party[G.activeIdx].arts[sl.id] = art;
    else G.artBag.unshift(art);
    refreshPowerAndScaleWorld(true);
    UI.toast(`Mở rương! +${primo}★, +${mora} Mora & Thánh Di Vật ${star}★ (${art.set})!`, 'gold');
  } else UI.toast(`Mở rương! +${primo}★ & +${mora} Mora`, 'gold');
  burst(ch.x, ch.y + 1, ch.z, 0xffdf7a, 24, 6); SFX.play('chest'); checkQuests(); saveGame(true);
}
function gatherItem(gn) { gn.taken = true; gn.respawn = 60; gn.mesh.visible = false; G.bag[gn.id] = (G.bag[gn.id] || 0) + 1; UI.toast(`Thu thập <b>${ITEMS[gn.id].name}</b>`, 'good'); SFX.play('ui'); saveGame(); }
function talkNpc(n) {
  if (n.id === 'chef') UI.dialog('Đầu Bếp Lynn', 'Gió thổi thơm hương Gà Nướng Hoa Ngọt! Ngươi muốn nấu món nào?', [{ label: 'Mở Nồi Nấu Ăn', fn: () => { UI.closeDialog(); UI.openPanel('cook'); } }, { label: 'Tạm biệt' }]);
  else UI.dialog('Học Giả Aria', 'Khám phá Thành Phong Lĩnh, thu thập Phong Thần Đồng nâng Thể Lực, quay Cầu Nguyện F3 chiêu mộ Hải Lam & Nham Quân nhé!', [{ label: 'Mở Bản Đồ', fn: () => { UI.closeDialog(); UI.openPanel('map'); } }, { label: 'Cầu Nguyện (F3)', fn: () => { UI.closeDialog(); UI.openPanel('wish'); } }, { label: 'Tạm biệt' }]);
}

/* ----- Lưu & Tải Tiến Trình Cloud Theo Tài Khoản + Thế Giới Riêng ----- */
function buildSaveSnapshot() {
  return {
    v: 4,
    ar: G.ar, arXp: G.arXp, primo: G.primo, mora: G.mora, orbsTaken: G.orbsTaken, maxStam: G.maxStam,
    wish: G.wish, kills: G.kills, bag: G.bag, artBag: G.artBag, skills: G.skills, events: G.events,
    abyss: G.abyss, achievements: G.achievements, stats: G.stats,
    qDone: G.qDone, flags: G.flags, story: G.story,
    px: G.p.x, pz: G.p.z,
    wps: CLOUD.isGuest ? (CLOUD.myWorld?.world_state?.wps || world.waypoints.map((w) => w.unlocked)) : world.waypoints.map((w) => w.unlocked),
    orbs: CLOUD.isGuest ? (CLOUD.myWorld?.world_state?.orbs || []) : world.windOrbs.map((o) => o.taken),
    chests: CLOUD.isGuest ? (CLOUD.myWorld?.world_state?.chests || []) : world.chests.map((c) => c.open),
    seelies: CLOUD.isGuest ? (CLOUD.myWorld?.world_state?.seelies || []) : (world.seelies || []).map((s) => s.done),
    roster: G.roster.map((h) => ({
      id: h.id, lvl: h.lvl, constel: h.constel, talents: h.talents, arts: h.arts,
      loadouts: h.loadouts || [null, null, null],
      wId: h.weapon.id, wUid: h.weapon.uid || null, wLvl: h.weapon.lvl || 1, wRef: h.weapon.refine || 1,
    })),
    partyIds: G.party.map((h) => h.id),
    weapons: G.weapons,
  };
}

function buildWorldStateSnapshot() {
  return {
    wps: world.waypoints.map((w) => w.unlocked),
    orbs: world.windOrbs.map((o) => o.taken),
    chests: world.chests.map((c) => c.open),
    seelies: (world.seelies || []).map((s) => s.done),
    bossDead: !!G.flags.bossDead,
  };
}

function applyWorldStateToScene(ws) {
  const wps = ws?.wps || [false, false, false, false, false, false];
  world.waypoints.forEach((wp, i) => {
    const u = i === 0 ? true : !!wps[i];
    wp.unlocked = u;
    wp.crystal.material.color.setHex(u ? 0x62e8ff : 0xff5e66);
    wp.ring.material.color.setHex(u ? 0x9cf7ff : 0xff8a8a);
  });
  const orbs = ws?.orbs || [];
  world.windOrbs.forEach((o, i) => { o.taken = !!orbs[i]; o.mesh.visible = !o.taken; });
  const chests = ws?.chests || [];
  world.chests.forEach((c, i) => {
    const op = !!chests[i];
    c.open = op; c.openAnim = op ? 1 : 0;
    c.lidPivot.rotation.x = op ? -1.45 : 0;
    if (op) { c.sealed = false; if (c.seal) c.seal.visible = false; }
  });
  const seelies = ws?.seelies || [];
  (world.seelies || []).forEach((s, i) => {
    const dn = !!seelies[i];
    s.done = dn; s.guiding = false;
    s.mesh.visible = !dn; s.flame.visible = dn;
  });
}

function saveGame(immediate = false) {
  if (!CLOUD.user || !CLOUD.profile) return;
  const snap = buildSaveSnapshot();
  const ws = CLOUD.isGuest ? null : buildWorldStateSnapshot();
  const meta = {
    ar: G.ar,
    avatarHero: G.party[G.activeIdx]?.id || 'traveler',
    storyTitle: G.story?.title || 'Kẻ Ngoại Lai',
  };
  return scheduleCloudSave(snap, ws, meta, immediate);
}

function applyAccountData(bundle) {
  initParty();
  guideState.lastAct = 0;
  guideState.x = 1.2; guideState.y = 8.8; guideState.z = 42.5;
  const d = bundle?.saveData;
  const prof = bundle?.profile;
  const mw = bundle?.world;
  if (d && typeof d === 'object') {
    G.ar = d.ar || 1; G.arXp = d.arXp || 0;
    G.primo = d.primo ?? 0; G.mora = d.mora ?? 0;
    G.orbsTaken = d.orbsTaken || 0; G.maxStam = d.maxStam || 100; G.stam = G.maxStam;
    G.kills = d.kills || 0;
    G.bag = d.bag && typeof d.bag === 'object' ? { ...d.bag } : {};
    G.artBag = Array.isArray(d.artBag) ? d.artBag.map((a) => ({ ...a })) : [];
    G.skills = Object.assign(defaultSkillsState(), d.skills || {});
    G.events = Object.assign(defaultEventsState(), d.events || {});
    G.abyss = Object.assign(defaultAbyssState(), d.abyss || {});
    G.achievements = Object.assign(defaultAchievementsState(), d.achievements || {});
    G.stats = Object.assign({ craftedCount: 0, parries: 0, reactions: 0, bossKills: 0, dvalosKills: 0, maxHit: 0, maxCombo: 0, finishers: 0 }, d.stats || {});
    G.qDone = d.qDone || {}; G.flags = d.flags || {};
    G.wish = Object.assign(defaultWishState(), d.wish || {});
    G.story = Object.assign(defaultStoryState(prof?.display_name || 'Lữ Khách'), d.story || {});
    G.weapons = Array.isArray(d.weapons) ? d.weapons.map((w) => mkWeaponInst(w, w.lvl || 1, w.refine || 1, w.uid)) : [];
    if (Array.isArray(d.roster) && d.roster.length) {
      G.roster = d.roster.map((sr) => {
        const def = getHeroDef(sr.id);
        let wp = (sr.wUid && G.weapons.find((w) => w.uid === sr.wUid))
          || G.weapons.find((w) => w.id === sr.wId);
        if (wp) {
          wp.lvl = Math.max(wp.lvl || 1, sr.wLvl || 1);
          wp.refine = Math.max(wp.refine || 1, sr.wRef || 1);
        } else {
          const baseWp = WEAPON_POOL.find((w) => w.id === sr.wId)
            || WEAPON_POOL.find((w) => w.id === 'w_dull_1')
            || WEAPON_POOL.find((w) => w.type === def.wType);
          wp = mkWeaponInst(baseWp, sr.wLvl || 1, sr.wRef || 1, sr.wUid);
        }
        const h = {
          id: sr.id, lvl: sr.lvl || 1, hp: def.baseHp, maxHp: def.baseHp, atk: def.baseAtk, def: def.baseDef,
          crit: 0.12, energy: def.qCost, eCd: 0, qCd: 0, constel: sr.constel || 0,
          talents: sr.talents || { na: 1, e: 1, q: 1 }, weapon: wp,
          arts: sr.arts || {}, loadouts: sr.loadouts || [null, null, null],
        };
        return h;
      });
    }
    const pIds = Array.isArray(d.partyIds) && d.partyIds.length ? d.partyIds : G.roster.slice(0, 4).map((h) => h.id);
    G.party = pIds.map((id) => G.roster.find((h) => h.id === id)).filter(Boolean);
    if (!G.party.length) G.party = G.roster.slice(0, 1);
    G.activeIdx = 0;
    refreshPowerAndScaleWorld(false);
    G.roster.forEach((h) => { h.hp = h.maxHp; });
    heroMeshMap.forEach((m) => scene.remove(m.root)); heroMeshMap.clear();
    G.party.forEach((h) => ensureHeroMesh(h.id));
    activeMesh().root.visible = true;
    G.p.x = d.px ?? 0; G.p.z = d.pz ?? 44; G.p.y = getWalkHeight(G.p.x, G.p.z);
  } else {
    G.story = defaultStoryState(prof?.display_name || 'Lữ Khách');
    G.p.x = 0; G.p.z = 44; G.p.y = getWalkHeight(0, 44);
    refreshPowerAndScaleWorld(false);
  }
  applyWorldStateToScene(mw?.world_state || d);
  revealArea(world, G.p.x, G.p.z, 64);
  if (prof && mw) {
    const accEl = $('#title-acc');
    if (accEl) {
      accEl.classList.remove('hidden');
      accEl.innerHTML = `👤 <b>${prof.display_name}</b> · ID: <b>${prof.game_id}</b> · UID: <b>${prof.world_uid}</b> · Mã Thế Giới: <b style="color:#7ef7cc">${mw.invite_code}</b>`;
    }
  }
  coop?.startInviteListener(showIncomingInvite);
}

function showIncomingInvite(inv) {
  if (!inv || inv.status !== 'pending') return;
  pendingInviteRow = inv;
  const pop = $('#invite-popup'), txt = $('#inv-pop-txt');
  if (!pop || !txt) return;
  txt.innerHTML = `🌍 <b>${inv.host_name}</b> mời bạn tham gia Thế Giới của họ! (Mã: <b>${inv.invite_code}</b>)`;
  pop.classList.remove('hidden');
  SFX.play('orb');
}

function updateCoopBanner() {
  const b = $('#coop-banner'), txt = $('#coop-banner-txt'), btn = $('#btn-leave-world'), chat = $('#coop-chat'), pvpBtn = $('#btn-pvp-toggle');
  const members = coop ? coop.getMembers() : [];
  const pvpOn = !!coop?.isPvp();
  if (!b) return;
  if (pvpBtn) {
    const showPvpBtn = !CLOUD.isGuest && (members.length > 1 || pvpOn);
    pvpBtn.classList.toggle('hidden', !showPvpBtn);
    pvpBtn.classList.toggle('on', pvpOn);
    pvpBtn.textContent = pvpOn ? '⚔ PvP: ĐANG BẬT' : '⚔ Bật PvP';
  }
  const pvpBadge = pvpOn ? ' · ⚔ PvP ĐANG BẬT' : '';
  if (CLOUD.isGuest && CLOUD.activeWorld) {
    b.classList.remove('hidden'); btn.classList.remove('hidden');
    txt.textContent = `🌍 Đang ở ${CLOUD.activeWorld.world_name} · ${members.length} người online${pvpBadge}`;
    chat?.classList.remove('hidden');
  } else if (members.length > 1 || pvpOn) {
    b.classList.remove('hidden'); btn.classList.add('hidden');
    txt.textContent = pvpOn && members.length <= 1
      ? '⚔ Đấu Trường PvP ĐANG BẬT · Mời bạn bè (F2) vào tỷ thí!'
      : `🌍 Thế Giới của bạn · ${members.length} người đang Co-Op!${pvpBadge}`;
    if (members.length > 1) chat?.classList.remove('hidden'); else chat?.classList.add('hidden');
  } else {
    b.classList.add('hidden'); btn.classList.add('hidden');
    chat?.classList.add('hidden');
  }
}

async function joinFriendWorld(codeOrUid) {
  if (G.abyssRun) exitAbyss(true);
  await saveGame(true);
  const { world: hostWorld, host } = await lookupWorldByCodeOrUid(codeOrUid);
  if (hostWorld.owner_id === CLOUD.user?.id) {
    await returnHomeWorld();
    UI.toast('Đây là Thế Giới của chính bạn!', 'good');
    return;
  }
  CLOUD.activeWorld = hostWorld;
  CLOUD.isGuest = true;
  applyWorldStateToScene(hostWorld.world_state);
  G.p.x = 2; G.p.z = 38; G.p.y = getWalkHeight(2, 38);
  await coop.joinChannel(hostWorld.invite_code, false);
  updateCoopBanner();
  UI.toast(`Đã vào <b>${hostWorld.world_name}</b> (Chủ: ${host?.display_name || 'Bạn bè'})!`, 'gold');
  SFX.play('teleport');
}

async function returnHomeWorld() {
  if (!CLOUD.myWorld) return;
  if (G.abyssRun) exitAbyss(true);
  CLOUD.activeWorld = CLOUD.myWorld;
  CLOUD.isGuest = false;
  applyWorldStateToScene(CLOUD.myWorld.world_state);
  await coop.joinChannel(CLOUD.myWorld.invite_code, true);
  updateCoopBanner();
  UI.toast('Đã trở về <b>Thế Giới Riêng</b> của bạn!', 'good');
  SFX.play('teleport');
}

async function handleLogout() {
  if (G.abyssRun) exitAbyss(false);
  cleanupLiveEventVisuals();
  await saveGame(true);
  await coop?.leaveChannel();
  coop?.stopInviteListener();
  await logoutAccount();
  unlockMouse();
  G.state = 'auth'; G.mountOn = false; if (hoverBladeMesh) hoverBladeMesh.visible = false;
  G.p.blocking = false; G.p.stunT = 0; G.combo = 0; G.comboT = 0; G.counterBoostT = 0;
  ['#hud', '#title', '#coop-banner', '#coop-chat', '#guard-chip', '#stun-chip', '#combo-chip', '#dps-chip', '#intro-chip', '#finisher-chip', '#counter-chip', '#stam-wheel', '#lock-reticle', '#charge-ring', '#lock-hint', '#reticle', '#quest-marker', '#lyra-tip', '#event-banner', '#abyss-banner', '#bossbar', '#blessing-modal']
    .forEach((sel) => $(sel)?.classList.add('hidden'));
  $('#auth-screen').classList.remove('hidden');
  UI.toast('Đã đăng xuất khỏi tài khoản.', '');
}

async function enterMyWorld() {
  if (!CLOUD.user || !CLOUD.profile) {
    $('#auth-screen').classList.remove('hidden');
    return;
  }
  SFX.init(); SFX.resume(); SFX.play('ui');
  G.state = 'play';
  $('#title').classList.add('hidden');
  $('#auth-screen').classList.add('hidden');
  $('#hud').classList.remove('hidden');
  UI.buildPartyBar(); UI.showZone(getZone(G.p.x, G.p.z));
  updateLockUI();
  // Tham gia kênh Thế Giới riêng (hoặc link ?join=CODE nếu bạn bè gửi link!)
  const joinParam = new URLSearchParams(location.search).get('join');
  if (joinParam && CLOUD.myWorld && joinParam.toUpperCase() !== CLOUD.myWorld.invite_code.toUpperCase()) {
    try { await joinFriendWorld(joinParam); }
    catch (err) {
      UI.toast(err.message, 'rare');
      await coop.joinChannel(CLOUD.myWorld.invite_code, true);
    }
  } else if (CLOUD.myWorld) {
    await coop.joinChannel(CLOUD.myWorld.invite_code, true);
  }
  updateCoopBanner();
  // Mở cắt cảnh Cốt truyện Chương I ngay khi vào game lần đầu!
  const act = getActiveStoryAct(G.story);
  if (act && !(G.story.seen || []).includes(`intro_${act.act}`)) {
    setTimeout(() => triggerActIntro(act), 420);
  } else {
    lockMouse();
  }
}

function applyRenderScale() {
  const q = G.quality;
  const maxDpr = q === 'ultra' ? Math.min(devicePixelRatio || 1, 1.6) : q === 'high' ? Math.min(devicePixelRatio || 1, 1.15) : q === 'med' ? 1.0 : q === 'smooth' ? 0.9 : 0.8;
  const pr = Math.max(0.55, maxDpr * (G.drs ? drsScale : 1.0));
  renderer.setPixelRatio(pr);
  renderer.setSize(innerWidth, innerHeight, false);
  composer.setSize(innerWidth, innerHeight);
  // Half-resolution Bloom Pass -> giảm 4 lần số pixel làm mờ Bloom!
  bloomPass.setSize(Math.max(1, Math.floor(innerWidth * 0.5)), Math.max(1, Math.floor(innerHeight * 0.5)));
  if (gradingPass?.uniforms?.uTexel) {
    gradingPass.uniforms.uTexel.value.set(1 / Math.max(1, innerWidth * pr), 1 / Math.max(1, innerHeight * pr));
  }
}

function applyQuality() {
  const q = G.quality;
  if (!G.drs) drsScale = 1.0;
  applyRenderScale();
  // Tối ưu ShadowMap theo cấu hình (không vẽ bóng ở mức Siêu Mượt / Nhẹ; 512px ở Cân bằng; 1024px sắc nét ±38m ở Cao/Siêu nét)
  const useSh = q === 'ultra' || q === 'high' || q === 'med';
  renderer.shadowMap.enabled = useSh;
  if (useSh && sunLight) {
    const shSize = q === 'med' ? 512 : 1024;
    if (sunLight.shadow.mapSize.x !== shSize) {
      sunLight.shadow.mapSize.set(shSize, shSize);
      if (sunLight.shadow.map) { sunLight.shadow.map.dispose(); sunLight.shadow.map = null; }
    }
    renderer.shadowMap.needsUpdate = true;
  }
  bloomPass.enabled = G.bloomOn && q !== 'low';
  if (gradingPass?.uniforms?.uLowTap) {
    gradingPass.uniforms.uLowTap.value = (q === 'smooth' || q === 'med' || q === 'low') ? 1.0 : 0.0;
  }
  // Điều chỉnh mật độ thảm cỏ 3D thông minh theo cấu hình (nới bản lá nhẹ ở mật độ thấp để vẫn xanh mướt!)
  const grassCfg = {
    ultra:  [22000, 1.00],
    high:   [12000, 1.15],
    med:    [6000,  1.28],
    smooth: [3800,  1.38],
    low:    [0,     1.00],
  }[q] || [12000, 1.15];
  if (world.grassField?.setDensity) world.grassField.setDensity(grassCfg[0], grassCfg[1]);
  world.flowerInst.visible = q !== 'low' && q !== 'smooth';
}
function setClock(mode) { G.clockMode = mode; saveGame(); }

const UI = createUI({
  G, getWorld: () => world, getHeroDef, switchHero, swapPartySlot, teleportTo,
  levelUpHero, upgradeTalent, equipWeapon, buyShopItem, claimMail, cookItem, useFood,
  questProg, saveGame, applyQuality, setClock, recalcHero, refreshPowerAndScaleWorld,
  ensurePartyMeshes: () => G.party.forEach((h) => ensureHeroMesh(h.id)),
  getChunkStats: () => chunkStreamer ? chunkStreamer.getStats() : { totalLoaded: 25 },
  getLeyLines: () => chunkStreamer ? chunkStreamer.leyLines : [],
  getAvatarMode: isRealisticMode,
  setAvatarMode: (v) => { setRealisticMode(v); rebuildHeroMeshes(); },
  loadCustomGlb: (file) => {
    const url = URL.createObjectURL(file);
    setCustomAvatarBlobUrl(url);
    setRealisticMode(true);
    rebuildHeroMeshes();
  },
  onPausePlay: unlockMouse,
  onResumePlay: () => { updateLockUI(); lockMouse(); },
  logout: handleLogout,
  getCoopMembers: () => (coop ? coop.getMembers() : []),
  updateWorldSettings: updateMyWorldSettings,
  findPlayer: findPlayerForInvite,
  invitePlayer: sendWorldInvite,
  getPendingInvites: fetchPendingInvites,
  respondInvite: respondWorldInvite,
  joinFriendWorld,
  returnHomeWorld,
  kickCoopGuest: (uid) => coop?.kickGuest(uid),
  isPvpMode: () => !!coop?.isPvp(),
  togglePvpMode,
  craftWeapon, enhanceWeapon, refineWeapon, craftArtifact, equipArtifactFromBag, enhanceEquippedArtifact,
  craftSkill, equipCraftedSkill, toggleCraftedPassive, upgradeCraftedSkill, craftAlchemy,
  applyBuildPreset, saveBuildLoadout, loadBuildLoadout,
  startWorldEvent, cancelLiveEvent, claimEventMilestone, buyEventShopItem,
  getLiveEvent: () => liveEvent,
  getGuideTarget,
  startAbyssFloor, startEndlessAbyss, exitAbyss: () => exitAbyss(true, 'Đã rời La Hoàn Thâm Cảnh.'),
  claimAbyssStarMilestone, claimAchievement, getAbyssRun: () => G.abyssRun,
  setWeather, toggleMount, triggerFinisher, getFinisherTarget, getDps,
  replayStoryAct: (act) => {
    if (!act) return;
    UI.playStoryScene(`${act.chapter} · ${act.title}`, act.introLines, () => {});
  },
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
  SHARED_UNI.uTime.value = G.t;
  SHARED_UNI.uSunDir.value.copy(su.uSunDir.value);
  SHARED_UNI.uSunCol.value.copy(su.uSunCol.value);
  SHARED_UNI.uPlayerPos.value.set(G.p.x, G.p.y, G.p.z);
  wu.uSkyCol.value.copy(su.uMid.value); wu.uSunCol.value.copy(su.uSunCol.value);
  scene.fog.color.lerp(tC.setHex(zn === 5 ? 0x422d5a : sunset > 0.2 ? 0xf2c8a2 : night > 0.3 ? 0x223458 : ZONES[zn].fogHex), dt * 2.5);
  scene.fog.density = lerp(scene.fog.density, ZONES[zn].fogD * 0.56, dt * 2);
  wu.uFogCol.value.copy(scene.fog.color); wu.uFogD.value = scene.fog.density;
  if (world.grassField) {
    world.grassField.update(G.p.x, G.p.z);
    world.grassField.setFog(scene.fog.color, scene.fog.density);
    if (wu.uUseLive) {
      wu.uUseLive.value = 1.0;
      wu.uInfoTex.value = world.grassField.infoTex;
      const gc = world.grassField.getCenter();
      wu.uMapCenter.value.set(gc.x, gc.z);
      wu.uMapSpan.value = gc.span;
    }
  }
  world.water.position.x = G.p.x; world.water.position.z = G.p.z;
  if (skillLight && skillLight.intensity > 0.05) skillLight.intensity *= Math.exp(-dt * 4.5);
  if (fieldLight) fieldLight.intensity *= Math.exp(-dt * 6.0);
  if (strikeLight && strikeLight.intensity > 0.05) strikeLight.intensity *= Math.exp(-dt * 7.5);
  const dimK = G.p.burstDimT > 0 ? clamp(G.p.burstDimT / 0.45, 0, 1) * 0.52 : 0;
  sunLight.intensity = (zn === 5 ? 1.15 : lerp(1.72, 0.55, night)) * (1 - dimK); sunLight.color.copy(su.uSunCol.value);
  hemiLight.intensity = (zn === 5 ? 0.68 : lerp(1.05, 0.48, night)) * (1 - dimK * 0.65);
}

function handleJumpOrGlide() {
  if (G.state !== 'play' || G.p.stunT > 0) return;
  G.p.blocking = false;
  if (G.p.climbing) { G.p.climbing = false; G.p.vy = 10.5; G.p.grounded = false; SFX.play('jump'); return; }
  if (G.mountOn) {
    G.mountOn = false; if (hoverBladeMesh) hoverBladeMesh.visible = false;
    G.p.vy = 18.0; G.p.grounded = false; G.p.gliding = true;
    addRing(G.p.x, G.p.y + 0.2, G.p.z, 3.8, 0.42, 0x6ef7ff); SFX.play('glide');
    return;
  }
  if (G.p.grounded || G.p.swimming) { G.p.vy = 10.8; G.p.grounded = false; G.p.swimming = false; G.p.gliding = false; addRing(G.p.x, G.p.y, G.p.z, 2.5, 0.38, 0xe8ffef); burst(G.p.x, G.p.y + 0.15, G.p.z, 0xd8f7b8, 8, 4); SFX.play('jump'); }
  else if (!G.p.gliding && G.stam > 4) { G.p.gliding = true; G.p.vy = Math.max(-1.6, G.p.vy); addDashRing(G.p.x, G.p.y, G.p.z, G.p.yaw, ELEMENTS[getHeroDef(G.party[G.activeIdx].id).el].hex); burst(G.p.x, G.p.y + 1.0, G.p.z, 0xffffff, 14, 6); SFX.play('glide'); }
  else if (G.p.gliding) G.p.gliding = false;
}

function updatePlayer(dt) {
  const p = G.p;
  const ahCur = G.party[G.activeIdx];
  if (G.atkBuffT > 0) G.atkBuffT -= dt;
  if (G.critBuffT > 0) { G.critBuffT -= dt; if (G.critBuffT <= 0) refreshPowerAndScaleWorld(false); }
  if (G.emBuffT > 0) { G.emBuffT -= dt; if (G.emBuffT <= 0) refreshPowerAndScaleWorld(false); }
  if (G.counterBoostT > 0) G.counterBoostT -= dt;
  if (G.skills?.activeCd > 0) G.skills.activeCd = Math.max(0, G.skills.activeCd - dt);
  const enLv = getPassiveLevel(G, 'ps_energy_surge');
  if (enLv > 0 && ahCur) ahCur.energy = Math.min(getHeroDef(ahCur.id).qCost, ahCur.energy + (1.2 + (enLv - 1) * 0.35) * dt);
  if (bossRespawnT > 0 && !G.abyssRun) {
    bossRespawnT -= dt;
    if (bossRespawnT <= 0 && (!G.boss || G.boss.dead)) {
      G.boss = spawnEnemyInstance('boss', VOID.x, VOID.z - 2);
      UI.toast('🐉 <b>Cổ Long Dvalos</b> đã thức tỉnh trở lại tại Vực Hư Không (scale theo Cấp Thế Giới hiện tại)!', 'rare');
    }
  }
  if (!G.flags.far240 && Math.hypot(p.x, p.z) >= 240) { G.flags.far240 = true; checkStoryProgress(); }
  G.roster.forEach((h) => { if (h.eCd > 0) h.eCd -= dt; if (h.qCd > 0) h.qCd -= dt; });
  if (G.comboT > 0) { G.comboT -= dt; if (G.comboT <= 0) G.combo = 0; }
  if (p.atkCd > 0) p.atkCd -= dt; if (p.atkAnim > 0) p.atkAnim -= dt;
  if (p.qPoseT > 0) p.qPoseT -= dt; if (p.burstZoomT > 0) p.burstZoomT -= dt; if (p.burstDimT > 0) p.burstDimT -= dt;
  if (p.spin > 0) p.spin -= dt; if (p.invuln > 0) p.invuln -= dt;
  if (p.comboT > 0) p.comboT -= dt; if (p.dashT > 0) p.dashT -= dt;
  if (p.stunT > 0) { p.stunT = Math.max(0, p.stunT - dt); p.blocking = false; }
  if (p.poiseDecayT > 0) p.poiseDecayT -= dt; else p.poise = Math.max(0, p.poise - 35 * dt);
  if (p.blocking && (!p.grounded || p.gliding || p.swimming || p.climbing || G.stam <= 1)) p.blocking = false;
  const stunned = p.stunT > 0;
  const blocking = p.blocking && !stunned;

  // Charged Attack check (Hold LMB >= 0.34s!)
  if (mouse.down && G.state === 'play' && !stunned && !blocking) {
    mouse.holdT += dt;
    if (mouse.holdT >= 0.34 && !mouse.charged) { mouse.charged = true; chargedAttack(); }
  }
  // Hold E check (>= 0.30s -> auto-fire Hold E!)
  if (eHold.active && G.state === 'play' && !stunned) {
    eHold.t += dt;
    if (Math.random() < 0.35) burst(G.p.x + rand(-1.4, 1.4), G.p.y + 1.1, G.p.z + rand(-1.4, 1.4), ELEMENTS[getHeroDef(G.party[G.activeIdx].id).el].hex, 1, 2.5);
    if (eHold.t >= 0.30) { eHold.active = false; useSkillE(true); }
  }

  const fwd = stunned ? 0 : ((keys.w || keys.arrowup ? 1 : 0) - (keys.s || keys.arrowdown ? 1 : 0) - joy.y);
  const rgt = stunned ? 0 : ((keys.d || keys.arrowright ? 1 : 0) - (keys.a || keys.arrowleft ? 1 : 0) + joy.x);
  const fx = -Math.sin(camYaw), fz = -Math.cos(camYaw), rx = Math.cos(camYaw), rz = -Math.sin(camYaw);
  let mx = fx * fwd + rx * rgt, mz = fz * fwd + rz * rgt;
  const mLen = Math.hypot(mx, mz); if (mLen > 1) { mx /= mLen; mz /= mLen; }
  const moving = !stunned && mLen > 0.1;
  const sprinting = !!(keys.shift && moving && G.stam > 2 && !p.gliding && !blocking);

  let nearWall = false;
  if (moving && G.stam > 4 && !p.swimming && !p.plunging && !blocking) {
    if (getHeight(p.x + mx * 1.1, p.z + mz * 1.1) - p.y > 1.35) nearWall = true;
    for (const c of world.colliders) if (c.h > 8 && Math.hypot(p.x - c.x, p.z - c.z) < c.r + 1.05 && p.y < c.h) { nearWall = true; break; }
  }
  p.climbing = nearWall && fwd > 0.1;
  let inUpdraft = false;
  for (const wc of world.windCurrents) if (Math.hypot(p.x - wc.x, p.z - wc.z) < wc.r && p.y >= wc.y - 1 && p.y <= wc.y + wc.h) { inUpdraft = true; break; }

  if (p.climbing) {
    p.vy = 6.2; p.y += p.vy * dt; p.gliding = false; p.grounded = false;
    G.stam = Math.max(0, G.stam - 14 * dt); if (G.stam <= 0) p.climbing = false;
  } else if (G.mountOn) {
    const boost = !!(keys.shift && moving && G.stam > 2);
    const spM = ahCur?.speedMult || 1.0;
    const speed = (boost ? 34.0 : 24.0) * spM;
    p.vx = lerp(p.vx, mx * speed, clamp(dt * 8.5, 0, 1));
    p.vz = lerp(p.vz, mz * speed, clamp(dt * 8.5, 0, 1));
    p.x = clamp(p.x + p.vx * dt, -100000, 100000); p.z = clamp(p.z + p.vz * dt, -100000, 100000);
    for (const c of world.colliders) {
      if (p.y >= c.h) continue;
      const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz), minD = c.r + 0.7;
      if (d < minD && d > 0.001) { p.x = c.x + (dx / d) * minD; p.z = c.z + (dz / d) * minD; }
    }
    const groundY = Math.max(getWalkHeight(p.x, p.z), WATER_Y + 0.15);
    p.y = lerp(p.y, groundY + 0.78 + Math.sin(G.t * 4.5) * 0.12, clamp(dt * 12, 0, 1));
    p.vy = 0; p.grounded = true; p.gliding = false; p.swimming = false;
    if (boost) G.stam = Math.max(0, G.stam - 6 * dt);
    else G.stam = Math.min(G.maxStam, G.stam + 18 * dt);
    if (moving) {
      p.yaw = lerpAngle(p.yaw, Math.atan2(mx, mz), dt * 10);
      footDustT -= dt;
      if (footDustT <= 0) {
        footDustT = boost ? 0.06 : 0.13;
        burst(p.x - Math.sin(p.yaw) * 1.4, p.y - 0.15, p.z - Math.cos(p.yaw) * 1.4, boost ? 0xffe48c : 0x6ef7ff, 3, 2.5);
        if (boost) addDashRing(p.x - Math.sin(p.yaw) * 1.2, p.y - 0.1, p.z - Math.cos(p.yaw) * 1.2, p.yaw, 0x6ef7ff);
      }
    }
    if (hoverBladeMesh) {
      hoverBladeMesh.visible = true;
      hoverBladeMesh.position.set(p.x, p.y - 0.08, p.z);
      hoverBladeMesh.rotation.set(moving ? (boost ? 0.1 : 0.04) : 0, p.yaw, 0);
      if (hoverBladeMesh.userData.halo) hoverBladeMesh.userData.halo.rotation.z = G.t * 3.8;
      (hoverBladeMesh.userData.thrusters || []).forEach((th) => th.scale.set(1, boost ? 1.75 : 1.0, 1));
    }
  } else {
    if (hoverBladeMesh && hoverBladeMesh.visible) hoverBladeMesh.visible = false;
    const spM = ahCur?.speedMult || 1.0;
    const speed = stunned ? 0 : p.dashT > 0 ? 22 * spM : blocking ? 2.8 : p.gliding ? 11.5 * spM : sprinting ? 13.5 * spM : p.swimming ? 6.2 : 8.2 * spM;
    p.vx = lerp(p.vx, mx * speed, clamp(dt * (stunned ? 5 : p.gliding ? 4.5 : 11), 0, 1));
    p.vz = lerp(p.vz, mz * speed, clamp(dt * (stunned ? 5 : p.gliding ? 4.5 : 11), 0, 1));
    p.x = clamp(p.x + p.vx * dt, -100000, 100000); p.z = clamp(p.z + p.vz * dt, -100000, 100000);
    for (const c of world.colliders) {
      if (p.y >= c.h) continue;
      const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz), minD = c.r + 0.6;
      if (d < minD && d > 0.001) { p.x = c.x + (dx / d) * minD; p.z = c.z + (dz / d) * minD; }
    }
    if (inUpdraft && !p.grounded && !p.plunging) { p.gliding = true; p.vy = lerp(p.vy, 11.0, dt * 6); }
    else if (p.gliding) { p.vy = -2.2; G.stam = Math.max(0, G.stam - 6 * dt); if (G.stam <= 0) p.gliding = false; }
    else if (!p.plunging) p.vy -= 24.0 * dt;
    p.y += p.vy * dt;

    const groundY = getWalkHeight(p.x, p.z);
    if (groundY < WATER_Y - 0.55 && p.y <= WATER_Y - 0.35) {
      p.y = WATER_Y - 0.35; p.vy = 0; p.swimming = true; p.grounded = true; p.gliding = false; p.plunging = false;
      if (moving) { G.stam = Math.max(0, G.stam - 10 * dt); if (G.stam <= 0) { teleportTo('wp_meadow'); UI.toast('Hết thể lực khi bơi!', 'rare'); } }
    } else if (p.y <= groundY) {
      if (p.plunging) {
        p.plunging = false; const ah = G.party[G.activeIdx], def = getHeroDef(ah.id), pHex = ELEMENTS[def.el].hex;
        aoePlayer(p.x, p.z, 8.2, ah.atk * 2.8 * talMult(ah, 'na'), def.el, 13, true);
        addMagicWave(p.x, groundY + 0.15, p.z, 9.2, 0.72, pHex);
        addGroundWave(p.x, groundY, p.z, G.p.yaw, 10.8, pHex, TAU, 0.75);
        addDome(p.x, groundY, p.z, 9.0, pHex, 0.8);
        addSpikesFX(p.x, groundY, p.z, 6.2, pHex, 0.65);
        flashSkillLight(pHex, 7.5);
        castLight('strike', pHex, 20, p.x, groundY + 3.5, p.z, 40);
        camKick({ rumble: 0.95, fov: -6.5, radial: 0.15, aberr: 0.022, flash: [pHex, 0.45], tint: [pHex, 0.22, 0.35], slow: [0.35, 0.16], bloom: 0.48 });
        burst(p.x, groundY + 0.6, p.z, pHex, 42, 13); G.shake = 0.85; SFX.play('react');
      } else if (!p.grounded && p.vy < -6) {
        addRing(p.x, groundY + 0.08, p.z, 2.8, 0.36, 0xe8f5cf); burst(p.x, groundY + 0.15, p.z, 0xdff2b8, 10, 4.5);
      }
      p.y = groundY; p.vy = 0; p.grounded = true; p.gliding = false; p.swimming = false;
    } else { p.grounded = false; p.swimming = false; }
  }
  const curElHex = ELEMENTS[getHeroDef(G.party[G.activeIdx].id).el].hex;
  const stCostM = ahCur?.stamCostMult || 1.0;
  if (blocking) {
    G.stam = Math.max(0, G.stam - 4 * stCostM * dt);
  } else if (moving && p.grounded && !p.swimming) {
    footDustT -= dt;
    const znM = getZone(p.x, p.z);
    const stepCol = (znM === 4 || znM === 9) ? 0xecf8ff : (znM === 3 || znM === 7) ? 0xffbe54 : znM === 8 ? 0xffb8d8 : 0xb8f078;
    if (sprinting) {
      G.stam = Math.max(0, G.stam - 18 * stCostM * dt);
      if (footDustT <= 0) {
        footDustT = 0.11;
        burst(p.x, p.y + 0.18, p.z, stepCol, 4, 3.2);
        burst(p.x - Math.sin(p.yaw) * 0.45, p.y + 0.9, p.z - Math.cos(p.yaw) * 0.45, curElHex, 2, 2.0);
        if (Math.random() < 0.55) addDashRing(p.x - Math.sin(p.yaw) * 0.35, p.y, p.z - Math.cos(p.yaw) * 0.35, p.yaw, curElHex);
      }
    } else if (footDustT <= 0) {
      footDustT = 0.22; burst(p.x, p.y + 0.14, p.z, stepCol, 3, 2.0);
    }
  } else if (p.gliding) {
    footDustT -= dt;
    if (footDustT <= 0) {
      footDustT = 0.06;
      const rx = Math.cos(p.yaw) * 1.9, rz = -Math.sin(p.yaw) * 1.9;
      burst(p.x + rx, p.y + 1.45, p.z + rz, curElHex, 1, 0.8);
      burst(p.x - rx, p.y + 1.45, p.z - rz, 0xffffff, 1, 0.8);
    }
  } else if (!p.gliding && !p.climbing && !(p.swimming && moving)) G.stam = Math.min(G.maxStam, G.stam + 26 * dt);
  if (p.swimming && moving) { footDustT -= dt; if (footDustT <= 0) { footDustT = 0.22; addRing(p.x, WATER_Y + 0.06, p.z, 2.2, 0.55, 0xc8f4ff); } }
  if (moving && !blocking) p.yaw = lerpAngle(p.yaw, Math.atan2(mx, mz), dt * 12);

  world.windOrbs.forEach((o) => {
    if (!o.taken && Math.hypot(p.x - o.x, p.z - o.z) < 2.6 && Math.abs(p.y + 1.2 - o.y) < 2.8) {
      o.taken = true; o.mesh.visible = false; G.orbsTaken++; G.primo += 40; addArXp(50);
      burst(o.x, o.y, o.z, 0x7effe0, 26, 7); SFX.play('orb');
      UI.toast(`Nhận <b>Phong Thần Đồng</b> (${G.orbsTaken}/12)! +40 Nguyên Thạch`, 'gold'); checkQuests(); saveGame();
    }
  });
  world.waypoints.forEach((wp) => { if (!wp.unlocked && Math.hypot(p.x - wp.x, p.z - wp.z) < 4.5 && Math.abs(p.y - wp.y) < 5) unlockWaypoint(wp); });

  const hm = activeMesh();
  hm.root.position.set(p.x, p.y, p.z); hm.root.rotation.y = p.yaw;
  if (hm.shieldDome) { hm.shieldDome.visible = G.shieldHp > 0; hm.shieldDome.material.color.setHex(G.shieldColor); }
  const stObj = {
    moving, sprinting, gliding: p.gliding, climbing: p.climbing, swimming: p.swimming,
    atkAnim: p.atkAnim, atkStyle: p.atkStyle, plunging: p.plunging, qPoseT: p.qPoseT,
    eHoldActive: eHold.active, spin: p.spin, counterBoostT: G.counterBoostT,
    blocking, guardHeat: clamp(1 - G.stam / G.maxStam, 0, 1), stunned, mounting: G.mountOn,
  };
  if (hm.isGlb) animateRealisticHero(hm, G.t, dt, stObj);
  else animateAnimeHero(hm, G.t, stObj);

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
  revealArea(world, p.x, p.z, 34); G.interact = getNearestInteract();
}

function hurtPlayer(rawDmg, opts = {}) {
  if (G.p.invuln > 0) return;
  const { heavy = false, attackerEnemy = null, pvpFromId = null, pvpFromName = '', sx = G.p.x, sz = G.p.z, kb = 6 } = opts;
  const ah = G.party[G.activeIdx], def = getHeroDef(ah.id);
  const kdx = G.p.x - sx, kdz = G.p.z - sz, kd = Math.hypot(kdx, kdz) || 1;
  const push = (mult) => { if (kd > 0.01) { G.p.vx += (kdx / kd) * kb * mult; G.p.vz += (kdz / kd) * kb * mult; } };

  // 1) Kiểm tra Đỡ Đòn (Block) & Đỡ Hoàn Hảo (Perfect Parry <= 0.24s!)
  if (G.p.blocking && G.p.stunT <= 0) {
    if (G.t - G.p.blockStartT <= 0.24) {
      G.stats.parries = (G.stats.parries || 0) + 1;
      G.introCharge = Math.min(100, (G.introCharge || 0) + 35);
      notifyEventProgress('parry');
      const hasParryGod = !!G.abyssRun?.blessings?.includes('bl_parry_god');
      G.p.invuln = 0.65; G.counterBoostT = hasParryGod ? 6.0 : hasSet4(ah, 'Truy Hồn Tốc Chiến') ? 5.0 : 4.0;
      G.stam = Math.min(G.maxStam, G.stam + 22);
      ah.energy = Math.min(def.qCost, ah.energy + Math.round((hasParryGod ? def.qCost * 0.35 : 18) * (ah.er || 1)));
      if (hasParryGod) aoePlayer(G.p.x, G.p.z, 8.5, ah.atk * 3.8, def.el, 12, true);
      addHitSpark(G.p.x, G.p.y + 1.35, G.p.z, 0xffe46b, true);
      addDome(G.p.x, G.p.y, G.p.z, 5.2, 0xffe46b, 0.52);
      addGroundWave(G.p.x, G.p.y, G.p.z, G.p.yaw, 7.5, 0xffe46b, TAU, 0.5);
      castLight('strike', 0xffe46b, 22, G.p.x, G.p.y + 2.2, G.p.z, 32);
      burst(G.p.x, G.p.y + 1.35, G.p.z, 0xffe46b, 26, 9);
      skillCam('parry', ah.id, 0xffe46b); SFX.play('parry');
      UI.showReaction('PHẢN ĐÒN HOÀN HẢO! (PARRY)', '#ffe878');
      addFloat(G.p.x, G.p.y + 2.4, G.p.z, 'PARRY!', '#ffe878', 'react');
      if (hasSet4(ah, 'Thiên Nham Thiết Vệ')) {
        aoePlayer(G.p.x, G.p.z, 7.2, ah.atk * 1.9, 'geo', 10, true);
        addSpikes(G.p.x, G.p.y, G.p.z, 0, 0xf5c452, { style: 'geo', layout: 'ring', radius: 5.0, count: 8 }, 0.9);
      }
      const pbLv = getPassiveLevel(G, 'ps_parry_bolt');
      if (pbLv > 0) {
        ah.eCd = Math.max(0, ah.eCd - 2.0);
        if (attackerEnemy && !attackerEnemy.dead) {
          addBoltFX(attackerEnemy.x, attackerEnemy.y, attackerEnemy.z, 20, 0xffe46b, 0.5);
          damageEnemy(attackerEnemy, ah.atk * (1.6 + (pbLv - 1) * 0.28), 'electro', 6, G.p.x, G.p.z, true);
        }
      }
      if (attackerEnemy && !attackerEnemy.dead) {
        const isChargeBoss = attackerEnemy.dashChargeT > 0;
        attackerEnemy.dashChargeT = 0;
        attackerEnemy.poise = (attackerEnemy.poise || 0) + (isChargeBoss ? 65 : 28);
        attackerEnemy.stunT = Math.max(attackerEnemy.stunT || 0, isChargeBoss ? 2.4 : 1.85);
        attackerEnemy.windupT = 0;
        addFloat(attackerEnemy.x, attackerEnemy.y + 2.6, attackerEnemy.z, isChargeBoss ? '💫 PHÁ LAO · CHOÁNG!' : '💫 BỊ PARRY [X]!', '#ffe46b', 'react');
      }
      if (pvpFromId) coop?.sendPvpParried(pvpFromId, G.p.x, G.p.y, G.p.z);
      coop?.sendPvpGuardFx('parry', G.p.x, G.p.y, G.p.z);
      checkQuests();
      return;
    }
    const stamCost = Math.round((heavy ? 26 : 12) * (ah.stamCostMult || 1));
    G.stam = Math.max(0, G.stam - stamCost);
    if (G.stam <= 0) {
      // VỠ GIÁP (GUARD BREAK)!
      G.p.blocking = false;
      const brkDmg = Math.max(1, Math.round(rawDmg * 0.65));
      ah.hp = Math.max(0, ah.hp - brkDmg);
      push(1.1); G.p.invuln = 0.55;
      $('#hurt').style.opacity = 0.85; setTimeout(() => ($('#hurt').style.opacity = 0), 220);
      addFloat(G.p.x, G.p.y + 2.1, G.p.z, `-${brkDmg}`, '#ff4d64');
      skillCam('guardBreak', ah.id, 0xff4d64); SFX.play('guardBreak');
      burst(G.p.x, G.p.y + 1.35, G.p.z, 0xff5268, 28, 10);
      addDome(G.p.x, G.p.y, G.p.z, 4.6, 0xff5268, 0.52);
      coop?.sendPvpGuardFx('break', G.p.x, G.p.y, G.p.z);
      if (ah.hp > 0) applyPlayerStun(1.65, 'VỠ GIÁP · BỊ CHOÁNG!');
    } else {
      // ĐỠ ĐÒN THÀNH CÔNG — giảm 78% (hoặc 90% với Bộ Thiên Nham Thiết Vệ) sát thương & miễn nhiễm Choáng!
      const chipDmg = Math.max(1, Math.round(rawDmg * (1 - (ah.blockMitigation || 0.78))));
      let rem = chipDmg;
      if (G.shieldHp > 0) { const abs = Math.min(G.shieldHp, rem); G.shieldHp -= abs; rem -= abs; }
      if (rem > 0) ah.hp = Math.max(1, ah.hp - rem);
      push(0.4); G.p.invuln = 0.28;
      skillCam('block', ah.id, 0x7ce8ff); SFX.play('block');
      addHitSpark(G.p.x + Math.sin(G.p.yaw) * 0.72, G.p.y + 1.3, G.p.z + Math.cos(G.p.yaw) * 0.72, 0x7ce8ff, false);
      addFloat(G.p.x, G.p.y + 2.25, G.p.z, `🛡 ĐỠ (-${chipDmg})`, '#7ce8ff');
      coop?.sendPvpGuardFx('block', G.p.x, G.p.y, G.p.z);
      return;
    }
  } else {
    // 2) Không đỡ: Khiên nguyên tố hấp thụ trước, sau đó trừ HP & tích tụ điểm Choáng
    let dmg = Math.max(1, Math.round(rawDmg * (G.abyssRun?.blessings?.includes('bl_glass_cannon') ? 1.25 : 1.0)));
    if (G.shieldHp > 0) {
      const abs = Math.min(G.shieldHp, dmg); G.shieldHp -= abs; dmg -= abs;
      if (dmg <= 0) { addFloat(G.p.x, G.p.y + 2.2, G.p.z, 'CHẶN', '#ffe27a'); G.p.invuln = 0.35; return; }
    }
    ah.hp = Math.max(0, ah.hp - dmg); G.p.invuln = 0.6; G.shake = heavy ? 0.65 : 0.35;
    push(heavy ? 1.0 : 0.55);
    $('#hurt').style.opacity = heavy ? 0.82 : 0.65; setTimeout(() => ($('#hurt').style.opacity = 0), 190);
    addFloat(G.p.x, G.p.y + 2.1, G.p.z, `-${dmg}`, '#ff6b6b');
    if (ah.hp > 0) {
      G.p.poise += heavy ? 100 : 42; G.p.poiseDecayT = 3.5;
      if (heavy || G.p.poise >= 100) {
        applyPlayerStun(heavy ? 1.35 : 1.05, heavy ? 'TRÚNG ĐÒN NẶNG · CHOÁNG!' : 'MẤT THĂNG BẰNG · CHOÁNG!');
      }
    }
  }

  if (ah.hp <= 0) {
    if (pvpFromId) {
      coop?.sendPvpKo(pvpFromId, pvpFromName);
      ah.hp = ah.maxHp; G.p.invuln = 2.6; G.p.stunT = 0; G.p.poise = 0; G.p.blocking = false;
      burst(G.p.x, G.p.y + 1.2, G.p.z, 0xffd66e, 30, 8); SFX.play('heal');
      UI.toast(`⚔ Bạn bị <b>${pvpFromName}</b> hạ K.O. trong PvP! Đã hồi sinh tại chỗ!`, 'rare');
      return;
    }
    G.p.stunT = 0; G.p.poise = 0; G.p.blocking = false;
    const next = G.party.findIndex((m) => m.hp > 0);
    if (next >= 0) { switchHero(next); UI.toast(`${getHeroDef(G.party[G.activeIdx].id).name} vào sân thay!`, 'rare'); }
    else if (G.abyssRun) {
      G.roster.forEach((m) => (m.hp = m.maxHp));
      exitAbyss(true, '💀 Toàn đội đã gục ngã trong La Hoàn Thâm Cảnh! Đã hồi sinh tại điểm xuất phát.');
      UI.openPanel('abyss');
    } else { G.roster.forEach((m) => (m.hp = m.maxHp)); teleportTo('wp_meadow'); UI.toast('Đội hình được Đài Thần Phong cứu sống!', 'gold'); }
  }
}

function triggerDash() {
  if (G.state !== 'play' || G.p.stunT > 0 || G.stam < 14 || !G.p.grounded || G.p.gliding) return;
  G.p.blocking = false;
  const ah = G.party[G.activeIdx], def = getHeroDef(ah.id), elH = ELEMENTS[def.el].hex;
  // Kiểm tra Né Hoàn Hảo (Perfect Dodge) nếu đang có quái vung đòn hoặc đạn bay sát người!
  const threatEnemy = G.enemies.some((e) => !e.dead && e.windupT > 0 && Math.hypot(e.x - G.p.x, e.z - G.p.z) < 10.5);
  const threatProj = G.projs.some((pr) => pr.owner !== 'p' && Math.hypot(pr.x - G.p.x, pr.z - G.p.z) < 5.0);
  G.p.dashT = 0.26; G.p.invuln = 0.36; G.stam -= 14;
  addDashRing(G.p.x, G.p.y, G.p.z, G.p.yaw, elH);
  burst(G.p.x, G.p.y + 0.9, G.p.z, elH, 14, 6);
  if (threatEnemy || threatProj) {
    notifyEventProgress('dodge');
    G.introCharge = Math.min(100, (G.introCharge || 0) + 35);
    const hasParryGod = !!G.abyssRun?.blessings?.includes('bl_parry_god');
    G.p.invuln = 1.0; G.counterBoostT = hasParryGod ? 6.0 : hasSet4(ah, 'Truy Hồn Tốc Chiến') ? 5.0 : 3.5;
    G.stam = Math.min(G.maxStam, G.stam + 28);
    ah.energy = Math.min(def.qCost, ah.energy + Math.round((hasParryGod ? def.qCost * 0.35 : 16) * (ah.er || 1)));
    if (hasParryGod) aoePlayer(G.p.x, G.p.z, 8.5, ah.atk * 3.8, def.el, 12, true);
    const pbLv = getPassiveLevel(G, 'ps_parry_bolt');
    if (pbLv > 0) {
      ah.eCd = Math.max(0, ah.eCd - 2.0);
      aoePlayer(G.p.x, G.p.z, 6.5, ah.atk * (1.2 + (pbLv - 1) * 0.22), 'electro', 5, false);
    }
    addDome(G.p.x, G.p.y, G.p.z, 4.6, 0x9cf8ff, 0.52);
    addGroundWave(G.p.x, G.p.y, G.p.z, G.p.yaw, 7.0, 0x9cf8ff, TAU, 0.52);
    castLight('strike', 0xa8f8ff, 18, G.p.x, G.p.y + 2.2, G.p.z, 30);
    skillCam('dodge', ah.id, elH);
    UI.showReaction('NÉ HOÀN HẢO! +45% PHẢN KÍCH', '#9cf8ff');
    addFloat(G.p.x, G.p.y + 2.35, G.p.z, 'NÉ HOÀN HẢO!', '#9cf8ff', 'react');
    SFX.play('dodge');
  } else {
    SFX.play('dash');
  }
}

function updateEnemies(dt) {
  const px = G.p.x, pz = G.p.z;
  G.enemies.forEach((e, idx) => {
    if (e.dead) return;
    if (G.abyssRun && !e.abyssId) return;
    if (!G.abyssRun && e.abyssId) return;
    if (e.invulnT > 0) e.invulnT = Math.max(0, e.invulnT - dt);
    if (e.dummy) {
      if (e.hitRecoil > 0) e.hitRecoil = Math.max(0, e.hitRecoil - dt);
      if (e.stunT > 0) {
        e.stunT -= dt;
        if (!e.stunHalo) { e.stunHalo = makeStunHalo(); e.stunHalo.visible = true; scene.add(e.stunHalo); }
        e.stunHalo.position.set(e.x, e.y + 3.0, e.z); e.stunHalo.rotation.y += dt * 4.2;
        if (e.stunT <= 0 && e.stunHalo) { scene.remove(e.stunHalo); e.stunHalo = null; }
      }
      e.model.root.position.set(e.x, e.y, e.z);
      animateEnemy(e, G.t);
      return;
    }
    // Distance Culling: quái xa >52m chỉ cập nhật 1/6 số khung hình -> tiết kiệm CPU!
    const dist = Math.hypot(px - e.x, pz - e.z);
    if (dist > 52 && ((perfFrame + idx) % 6 !== 0)) return;
    if (e.hitRecoil > 0) e.hitRecoil = Math.max(0, e.hitRecoil - dt);
    if (e.burning > 0 || e.electroCharged > 0) {
      e.dotT -= dt;
      if (e.dotT <= 0) {
        e.dotT = 0.8;
        if (e.burning > 0) { e.burning -= 0.8; damageEnemy(e, 45, 'pyro', 0); burst(e.x, e.y + 1.2, e.z, 0xff7020, 6, 4); }
        if (e.electroCharged > 0) { e.electroCharged -= 0.8; damageEnemy(e, 55, 'electro', 0); burst(e.x, e.y + 1.2, e.z, 0xc48aff, 6, 4); }
      }
    }
    // Khối pha lê băng 3D đóng cứng kẻ địch khi bị ĐÓNG BĂNG!
    if (e.frozen > 0) {
      e.frozen -= dt;
      if (!e.iceCage) {
        e.iceCage = makeIceCage(Math.max(0.95, e.r * 1.15));
        e.iceCage.position.set(e.x, e.y, e.z);
        scene.add(e.iceCage);
      } else e.iceCage.position.set(e.x, e.y, e.z);
      if (e.frozen <= 0 && e.iceCage) {
        scene.remove(e.iceCage); e.iceCage = null;
        burst(e.x, e.y + 1.2, e.z, 0xa8ecff, 18, 7); SFX.play('cryo');
      }
      return;
    }
    // Quái bị CHOÁNG (từ Đòn Nặng hoặc bị người chơi Parry!)
    const isBossLike = e.type === 'boss' || e.type === 'event_overlord' || e.type === 'abyss_sovereign';
    if (e.stunT > 0) {
      e.stunT -= dt; e.windupT = 0; e.dashChargeT = 0;
      e.vx *= Math.exp(-dt * 6); e.vz *= Math.exp(-dt * 6);
      e.x += e.vx * dt; e.z += e.vz * dt; e.y = getHeight(e.x, e.z);
      e.model.root.position.set(e.x, e.y, e.z);
      e.model.root.rotation.z = Math.sin(G.t * 14) * 0.14;
      if (!e.stunHalo) { e.stunHalo = makeStunHalo(); e.stunHalo.visible = true; scene.add(e.stunHalo); }
      const hy = isBossLike ? 5.2 : e.type === 'ruin_guard' ? 3.8 : 2.25;
      e.stunHalo.position.set(e.x, e.y + hy, e.z);
      e.stunHalo.rotation.y += dt * 4.2;
      if (e.stunT <= 0) {
        e.model.root.rotation.z = 0;
        if (e.stunHalo) { scene.remove(e.stunHalo); e.stunHalo = null; }
      }
      return;
    }
    // Chuyển Giai Đoạn (Phase 2/3) cho Boss!
    if (isBossLike) {
      const hpR = e.hp / (e.maxHp || 1);
      const targetPhase = hpR <= 0.33 ? 3 : hpR <= 0.66 ? 2 : 1;
      if (targetPhase > (e.phase || 1)) {
        e.phase = targetPhase;
        e.invulnT = 0.85; e.windupT = 0; e.dashChargeT = 0; e.cd = 1.2;
        addDome(e.x, e.y, e.z, 12.5, targetPhase === 3 ? 0xff4060 : 0xc48aff, 0.9);
        addGroundWave(e.x, e.y, e.z, 0, 14, targetPhase === 3 ? 0xff4060 : 0xc48aff, TAU, 0.85);
        burst(e.x, e.y + 3.0, e.z, targetPhase === 3 ? 0xff4860 : 0xd088ff, 38, 11);
        camKick({ rumble: 0.9, fov: 6, radial: 0.12, flash: [targetPhase === 3 ? 0xff4060 : 0xc48aff, 0.35] });
        SFX.play('phase');
        UI.showReaction(targetPhase === 3 ? `🔥 ${e.name.toUpperCase()} · GIAI ĐOẠN 3 CUỒNG NỘ!` : `⚡ ${e.name.toUpperCase()} · GIAI ĐOẠN 2!`, targetPhase === 3 ? '#ff5872' : '#d898ff');
      }
    }
    if (e.defShred > 0) e.defShred -= dt;
    if (e.auraT > 0 && e.auraT < 900) { e.auraT -= dt; if (e.auraT <= 0) e.aura = null; }
    e.vx *= Math.exp(-dt * 6); e.vz *= Math.exp(-dt * 6);
    const snowSlow = G.weather === 'snow' ? 0.72 : 1.0;

    // Lao húc tốc độ cao của Boss (Pattern 2 — có thể Parry để Phá Thế!)
    if (e.dashChargeT > 0) {
      e.dashChargeT -= dt;
      e.x += e.dashVx * dt; e.z += e.dashVz * dt; e.y = getHeight(e.x, e.z);
      e.model.root.position.set(e.x, e.y, e.z);
      if (Math.hypot(px - e.x, pz - e.z) < e.r + 2.4 && G.state === 'play') {
        hurtPlayer(e.atk * 1.25, { heavy: true, attackerEnemy: e, sx: e.x, sz: e.z, kb: 12, elType: e.el });
        e.dashChargeT = 0;
      }
      animateEnemy(e, G.t);
      return;
    }

    if (dist < (isBossLike ? 52 : 22) && G.state === 'play') {
      e.state = 'chase'; e.cd -= dt;
      const dx = (px - e.x) / (dist || 1), dz = (pz - e.z) / (dist || 1);
      const isHeavyAtk = isBossLike || e.type === 'ruin_guard' || e.type === 'mitachurl' || e.type === 'abyss_mage' || e.type === 'void_knight';
      if (e.windupT > 0) {
        e.windupT -= dt;
        e.model.root.rotation.y = Math.atan2(dx, dz);
        if (e.windupT <= 0) {
          if (isBossLike) {
            const pat = e.curPat ?? 0;
            const col = e.el ? ELEMENTS[e.el].hex : 0xc278ff;
            if (pat === 0) {
              // Fan Orb Volley
              const cnt = e.phase >= 3 ? 7 : 5, spread = 0.24, baseA = Math.atan2(dx, dz);
              for (let i = 0; i < cnt; i++) {
                const a = baseA + (i - (cnt - 1) / 2) * spread;
                fireProj(e.x, e.y + 2.2, e.z, Math.sin(a) * 19, 0.5, Math.cos(a) * 19, e.atk * 0.9, e.el, 'e', 2.8, 0.42, false, false, false, e);
              }
            } else if (pat === 1) {
              // Void Meteor Rain (4-6 telegraphed strikes around player!)
              const cnt = e.phase >= 3 ? 6 : 4;
              for (let i = 0; i < cnt; i++) {
                const mx = px + rand(-6.5, 6.5), mz = pz + rand(-6.5, 6.5), my = getHeight(mx, mz);
                after(i * 0.22, () => {
                  addTelegraph(mx, my, mz, 3.8, 0.55);
                  after(0.55, () => {
                    if (e.dead) return;
                    addColumn(mx, my, mz, 1.9, 14, col, 0xffe066, 0.65);
                    if (Math.hypot(G.p.x - mx, G.p.z - mz) < 4.0) hurtPlayer(e.atk * 1.15, { heavy: true, attackerEnemy: e, sx: mx, sz: mz, kb: 9, elType: e.el });
                  });
                });
              }
            } else if (pat === 2) {
              // Parryable Charge Dash!
              e.dashChargeT = 0.65; e.dashVx = dx * 26; e.dashVz = dz * 26;
              addDashRing(e.x, e.y + 1.0, e.z, Math.atan2(dx, dz), 0xff4862);
            } else if (pat === 3) {
              // Shockwave Slam
              addDome(e.x, e.y, e.z, 9.2, col, 0.62);
              addGroundWave(e.x, e.y, e.z, 0, 10, col, TAU, 0.62);
              if (dist < 9.0) hurtPlayer(e.atk * 1.2, { heavy: true, attackerEnemy: e, sx: e.x, sz: e.z, kb: 12, elType: e.el });
            } else {
              // Radial Void Nova
              for (let i = 0; i < 8; i++) {
                const a = (i / 8) * TAU;
                fireProj(e.x, e.y + 2.0, e.z, Math.cos(a) * 16, 0.4, Math.sin(a) * 16, e.atk * 0.95, e.el, 'e', 2.8, 0.4, false, false, true, e);
              }
              addRing(e.x, e.y + 0.25, e.z, 10.5, 0.6, col);
            }
          } else if (e.type === 'ruin_guard' && (e.atkSeq % 2 === 1)) {
            for (let i = -1; i <= 1; i++) {
              const a = Math.atan2(dx, dz) + i * 0.22;
              fireProj(e.x, e.y + 2.4, e.z, Math.sin(a) * 17, 1.0, Math.cos(a) * 17, e.atk * 0.85, 'pyro', 'e', 2.8, 0.4, false, false, false, e);
            }
          } else if (e.type === 'abyss_mage') {
            addDome(e.x, e.y, e.z, 5.8, e.el ? ELEMENTS[e.el].hex : 0x7ce6ff, 0.52);
            if (dist < 6.0) hurtPlayer(e.atk, { heavy: true, attackerEnemy: e, sx: e.x, sz: e.z, kb: 8, elType: e.el });
            if (dist < 5.5) {
              const ba = Math.atan2(e.x - px, e.z - pz);
              e.x += Math.sin(ba) * 6.5; e.z += Math.cos(ba) * 6.5;
              burst(e.x, e.y + 1.2, e.z, 0x7ce6ff, 14, 5);
            }
          } else if (e.type === 'mitachurl') {
            addRing(e.x, e.y + 0.2, e.z, 5.2, 0.45, 0xff8c52);
            if (dist < 5.0) hurtPlayer(e.atk * 1.15, { heavy: true, attackerEnemy: e, sx: e.x, sz: e.z, kb: 10, elType: e.el });
          } else if (e.ranged) {
            fireProj(e.x, e.y + 1.8, e.z, dx * 19, 0.8, dz * 19, e.atk, e.el, 'e', 2.4, 0.36, false, false, isHeavyAtk, e);
          } else if (dist < e.r + 3.2) {
            hurtPlayer(e.atk, { heavy: isHeavyAtk, attackerEnemy: e, sx: e.x, sz: e.z, kb: isHeavyAtk ? 10 : 5, elType: e.el });
          }
        }
      } else {
        if (dist > (e.ranged ? 9 : e.r + 1.5)) { const spd = (isBossLike ? 5.6 : 4.2) * snowSlow; e.x += dx * spd * dt; e.z += dz * spd * dt; }
        e.model.root.rotation.y = Math.atan2(dx, dz);
        if (e.cd <= 0 && (e.ranged || isBossLike || dist < e.r + 3.8)) {
          e.atkSeq = (e.atkSeq || 0) + 1;
          if (isBossLike) {
            e.curPat = e.phase >= 2 ? (e.atkSeq % 5) : (e.atkSeq % 3);
            e.cd = e.phase >= 3 ? 1.8 : e.phase >= 2 ? 2.15 : 2.55;
            e.windupT = e.curPat === 2 ? 0.72 : 0.60;
            addTelegraph(e.curPat === 3 ? e.x : px, e.curPat === 3 ? e.y : G.p.y, e.curPat === 3 ? e.z : pz, e.curPat === 3 ? 9.0 : 5.4, e.windupT);
          } else if (e.type === 'void_knight' && (e.atkSeq % 2 === 0)) {
            // Dịch chuyển ra sau lưng người chơi tung đòn chém bóng tối!
            e.x = px - Math.sin(G.p.yaw) * 3.4; e.z = pz - Math.cos(G.p.yaw) * 3.4; e.y = getHeight(e.x, e.z);
            burst(e.x, e.y + 1.4, e.z, 0xc48aff, 16, 6);
            e.cd = 2.4; e.windupT = 0.62;
            addTelegraph(px, G.p.y, pz, 3.8, e.windupT);
          } else {
            e.cd = e.ranged ? 2.6 : 1.85;
            e.windupT = isHeavyAtk ? 0.56 : 0.42;
            addTelegraph(e.ranged ? e.x : px, e.ranged ? e.y : G.p.y, e.ranged ? e.z : pz, e.type === 'mitachurl' ? 5.0 : e.r + 1.9, e.windupT);
          }
        }
      }
    } else { e.state = 'idle'; e.windupT = 0; }
    e.x += e.vx * dt; e.z += e.vz * dt; e.y = getHeight(e.x, e.z);
    e.model.root.position.set(e.x, e.y, e.z);
    e.model.root.rotation.x = e.hitRecoil > 0 ? -Math.sin((e.hitRecoil / 0.22) * Math.PI) * 0.34 : (e.windupT > 0 ? -0.18 : 0);
    animateEnemy(e, G.t);
  });
}

const projVec = new THREE.Vector3();
function project(x, y, z) {
  projVec.set(x, y, z).project(camera);
  if (projVec.z > 1 || projVec.z < -1) return null;
  return { x: (projVec.x * 0.5 + 0.5) * innerWidth, y: (-projVec.y * 0.5 + 0.5) * innerHeight };
}

function updateFX(dt, dtReal = dt) {
  if (G.delayed && G.delayed.length) {
    const dStep = lerp(dt, dtReal, 0.68);
    for (let i = G.delayed.length - 1; i >= 0; i--) {
      const d = G.delayed[i]; d.t -= dStep;
      if (d.t <= 0) { G.delayed.splice(i, 1); try { d.fn(); } catch (err) { console.warn(err); } }
    }
  }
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
  if (world.waterfallMats) world.waterfallMats.forEach((wm) => (wm.uniforms.uTime.value = G.t));
  if (world.skyIslands) world.skyIslands.forEach((si, i) => (si.position.y = (i === 0 ? 72 : 82) + Math.sin(G.t * 0.4 + i) * 1.6));
  if (world.birds) world.birds.forEach((b) => {
    const a = b.ang + G.t * b.spd;
    const bx = b.cx + Math.cos(a) * b.r, bz = b.cz + Math.sin(a) * b.r;
    b.mesh.position.set(bx, b.by + Math.sin(G.t * 1.6 + b.phase) * 1.1, bz);
    b.mesh.rotation.y = -a;
    b.mesh.scale.y = 0.7 + Math.sin(G.t * 7.5 + b.phase) * 0.65;
  });
  // Tiên Linh dẫn đường (Seelies): lại gần sẽ bay dẫn tới Đài Tiên Linh nhận +60 Nguyên Thạch!
  if (world.seelies) world.seelies.forEach((s) => {
    if (s.done) { s.flame.rotation.y += dt * 2.5; return; }
    s.ring.rotation.x += dt * 2.4; s.ring.rotation.y += dt * 1.8;
    const dP = Math.hypot(G.p.x - s.x, G.p.z - s.z);
    if (!s.guiding && dP < 6.5 && G.state === 'play') {
      s.guiding = true; SFX.play('orb');
      UI.toast('<b>Tiên Linh</b> đang dẫn bạn về Đài Tiên Linh!', 'good');
    }
    if (s.guiding && dP < 14) {
      const dx = s.gx - s.x, dy = s.gy - s.y, dz = s.gz - s.z, dG = Math.hypot(dx, dy, dz);
      if (dG < 0.85) {
        s.done = true; s.mesh.visible = false; s.flame.visible = true;
        G.primo += 60; G.mora += 500; addArXp(50);
        addColumn(s.gx, s.gy - 1.8, s.gz, 1.4, 11, s.col, 0xffffff, 1.1);
        burst(s.gx, s.gy, s.gz, s.col, 32, 8); SFX.play('chest');
        UI.toast('Tiên Linh đã hồi quy! Nhận <b>+60★ Nguyên Thạch & +500 Mora</b>!', 'gold'); checkStoryProgress(); saveGame(true);
      } else {
        const sp = 5.4 * dt; s.x += (dx / dG) * sp; s.y += (dy / dG) * sp; s.z += (dz / dG) * sp;
      }
    }
    s.mesh.position.set(s.x, s.y + Math.sin(G.t * 3.2 + s.phase) * 0.32, s.z);
  });
  // Đàn bướm phát sáng (Distance Culling: chỉ animate bướm trong bán kính 46m quanh người chơi!)
  if (world.butterflies) world.butterflies.forEach((bf) => {
    const dxB = bf.cx - G.p.x, dzB = bf.cz - G.p.z;
    const near = (dxB * dxB + dzB * dzB) < 2116;
    bf.mesh.visible = near;
    if (!near) return;
    const a = G.t * bf.spd + bf.phase;
    bf.mesh.position.set(bf.cx + Math.cos(a) * bf.r, bf.cy + Math.sin(a * 2.3) * 0.65, bf.cz + Math.sin(a) * bf.r);
    bf.mesh.rotation.y = -a;
    const flap = Math.sin(G.t * 15 + bf.phase) * 0.85;
    bf.wL.rotation.y = flap; bf.wR.rotation.y = -flap;
  });
  // Cờ Hoàng Gia bay phấp phới trong gió trên cầu Thành Phong Lĩnh
  if (world.banners) world.banners.forEach((bn) => {
    bn.mesh.rotation.z = Math.sin(G.t * 3.2 + bn.phase) * 0.14;
    bn.mesh.rotation.x = Math.cos(G.t * 2.4 + bn.phase) * 0.08;
  });

  // Hạt Năng Lượng bay về nạp Q cho nhân vật hiện tại & cả đội!
  G.energyOrbs.forEach((o) => {
    o.t += dt;
    const dx = G.p.x - o.x, dy = G.p.y + 1.3 - o.y, dz = G.p.z - o.z, d = Math.hypot(dx, dy, dz) || 1;
    const sp = 7 + o.t * 18;
    o.x += (dx / d) * sp * dt; o.y += (dy / d) * sp * dt; o.z += (dz / d) * sp * dt;
    o.mesh.position.set(o.x, o.y, o.z); o.mesh.rotation.y += dt * 5;
    if (d < 1.2) {
      G.party.forEach((m, i) => {
        const match = getHeroDef(m.id).el === o.el;
        const baseGain = i === G.activeIdx ? (match ? 14 : 6) : (match ? 8 : 4);
        m.energy = Math.min(getHeroDef(m.id).qCost, m.energy + baseGain * (m.er || 1));
      });
      o.done = true;
    }
  });
  G.energyOrbs.filter((o) => o.done).forEach((o) => { scene.remove(o.mesh); disposeObj(o.mesh); });
  G.energyOrbs = G.energyOrbs.filter((o) => !o.done);

  // Hạt Thảo Sum Suê tự nổ & Mảnh Khiên Kết Tinh
  G.dendroCores.forEach((c) => {
    c.life -= dt; c.mesh.rotation.y += dt * 3;
    if (c.life <= 0) { aoePlayer(c.x, c.z, 5.2, c.dmg, 'dendro', 6); burst(c.x, c.y + 0.5, c.z, 0x7be856, 18, 6); scene.remove(c.mesh); disposeObj(c.mesh); }
  });
  G.dendroCores = G.dendroCores.filter((c) => c.life > 0);
  G.shards.forEach((s) => {
    s.life -= dt; s.mesh.rotation.y += dt * 2.5;
    if (Math.hypot(G.p.x - s.x, G.p.z - s.z) < 2.2) {
      G.shieldHp = Math.max(G.shieldHp, G.party[G.activeIdx].maxHp * 0.25); G.shieldColor = ELEMENTS[s.el].hex;
      UI.toast(`Nhặt Mảnh Kết Tinh ${ELEMENTS[s.el].name}! (+Khiên)`, 'good'); s.life = -1;
    }
    if (s.life <= 0) { scene.remove(s.mesh); disposeObj(s.mesh); }
  });
  G.shards = G.shards.filter((s) => s.life > 0);

  // Trường Kỹ Năng Nộ Q tồn tại ngoài sân (Quickswap!)
  G.burstFields.forEach((f) => {
    f.life -= dt;
    if (f.kind === 'tornado') {
      f.x += f.vx * dt; f.z += f.vz * dt; f.mesh.position.set(f.x, getHeight(f.x, f.z), f.z);
      f.mesh.userData.shells?.forEach((s, idx) => { s.material.uniforms.uTime.value = G.t; s.rotation.y += dt * (idx % 2 ? -5 : 4); });
      if (f.mesh.userData.darkCore) f.mesh.userData.darkCore.rotation.y -= dt * 3.2;
      if (f.mesh.userData.blades) f.mesh.userData.blades.rotation.y += dt * 7.5;
      if (f.mesh.userData.sigil) f.mesh.userData.sigil.material.uniforms.uTime.value = G.t;
      f.tick -= dt; if (f.tick <= 0) {
        f.tick = 0.45;
        G.enemies.forEach((e) => { if (!e.dead && Math.hypot(e.x - f.x, e.z - f.z) < 8.5) { if (f.el === 'anemo' && e.aura && e.aura !== 'anemo' && e.aura !== 'geo' && e.aura !== 'dendro') { f.el = e.aura; f.mesh.userData.setColor?.(ELEMENTS[f.el].hex); } if (e.type !== 'boss') { e.x = lerp(e.x, f.x, 0.35); e.z = lerp(e.z, f.z, 0.35); } damageEnemy(e, f.dmg, f.el, 3); } });
      }
    } else if (f.kind === 'phoenix') {
      f.x += f.vx * dt; f.z += f.vz * dt; f.mesh.position.set(f.x, getHeight(f.x, f.z) + 1.8, f.z);
      if (f.mesh.userData.wL) { const fl = Math.sin(G.t * 14) * 0.45; f.mesh.userData.wL.rotation.z = fl; f.mesh.userData.wR.rotation.z = -fl; }
      if (f.mesh.userData.flameMat) f.mesh.userData.flameMat.uniforms.uTime.value = G.t;
      burst(f.x, f.mesh.position.y, f.z, 0xffaa38, 4, 6);
      f.tick -= dt; if (f.tick <= 0) { f.tick = 0.3; aoePlayer(f.x, f.z, 6.5, f.dmg, 'pyro', 10); }
    } else if (f.kind === 'blackhole') {
      if (f.mesh.userData.r1) { f.mesh.userData.r1.rotation.z += dt * 7; f.mesh.userData.r2.rotation.y -= dt * 5; f.mesh.userData.r3 && (f.mesh.userData.r3.rotation.x += dt * 6); }
      f.tick -= dt; if (f.tick <= 0) {
        f.tick = 0.5;
        G.enemies.forEach((e) => { if (!e.dead && Math.hypot(e.x - f.x, e.z - f.z) < 12) { if (e.type !== 'boss') { e.x = lerp(e.x, f.x, 0.5); e.z = lerp(e.z, f.z, 0.5); } damageEnemy(e, f.dmg, f.el, 2); } });
      }
    } else if (f.kind === 'pyroField' || f.kind === 'dendroField' || f.kind === 'geoPillar') {
      if (f.mesh.userData?.sigil) f.mesh.userData.sigil.material.uniforms.uTime.value = G.t;
      if (f.mesh.userData?.wall) f.mesh.userData.wall.material.uniforms.uTime.value = G.t;
      f.tick -= dt; if (f.tick <= 0) {
        f.tick = f.kind === 'geoPillar' ? 1.5 : 1.0;
        const elT = f.kind === 'pyroField' ? 'pyro' : f.kind === 'dendroField' ? 'dendro' : 'geo';
        aoePlayer(f.x, f.z, f.kind === 'geoPillar' ? 6.5 : 10, f.dmg, elT, 3);
        addRing(f.x, f.y + 0.2, f.z, f.kind === 'geoPillar' ? 6.5 : 10, 0.45, ELEMENTS[elT].hex);
        if (f.kind === 'pyroField') {
          const a = rand(0, TAU), rr = rand(2, 8.5), cxp = f.x + Math.cos(a) * rr, czp = f.z + Math.sin(a) * rr, gy = getHeight(cxp, czp);
          addColumn(cxp, gy, czp, 1.5, 9.5, 0xff3c0a, 0xffe070, 0.9); castLight('strike', 0xff7a2a, 11, cxp, gy + 3, czp, 30); camKick({ rumble: 0.22 });
        } else if (f.kind === 'dendroField') {
          const a = rand(0, TAU), rr = rand(1.5, 8), cxp = f.x + Math.cos(a) * rr, czp = f.z + Math.sin(a) * rr;
          addSpikes(cxp, getHeight(cxp, czp), czp, 0, 0x57c23a, { style: 'vine', layout: 'ring', radius: 2.3, count: 5 }, 0.9);
        }
      }
    } else if (f.kind === 'cryoLotus') {
      if (f.mesh.userData?.tier1) { f.mesh.userData.tier1.rotation.y += dt * 2.4; f.mesh.userData.tier2.rotation.y -= dt * 3.6; f.mesh.userData.shards && (f.mesh.userData.shards.rotation.y += dt * 2.0); f.mesh.userData.sigil.material.uniforms.uTime.value = G.t; }
      else { f.mesh.rotation.y += dt * 3.5; f.mesh.rotation.z += dt * 1.4; }
      f.tick -= dt; if (f.tick <= 0) {
        f.tick = 0.65; aoePlayer(f.x, f.z, 10, f.dmg, 'cryo', 2); burst(f.x + rand(-5, 5), f.y + 5, f.z + rand(-5, 5), 0x82e0ff, 6, 4);
        const tgs = G.enemies.filter((e) => !e.dead && Math.hypot(e.x - f.x, e.z - f.z) < 13);
        const tg = tgs.length ? tgs[(Math.random() * tgs.length) | 0] : null;
        const sx = tg ? tg.x : f.x + rand(-8, 8), sz = tg ? tg.z : f.z + rand(-8, 8), sy = getHeight(sx, sz);
        addSpikes(sx, sy, sz, 0, 0x9fe8ff, { style: 'ice', layout: 'ring', radius: 2.4, count: 6 }, 0.85); castLight('strike', 0xbff0ff, 11, sx, sy + 3, sz, 28);
      }
    } else if (f.kind === 'electroRing') {
      if (f.cd > 0) f.cd -= dt;
      f.mesh.position.set(G.p.x, G.p.y + 1.2, G.p.z); f.mesh.rotation.y += dt * 3.5;
    } else if (f.kind === 'hydroSwords') {
      f.mesh.position.set(G.p.x, G.p.y, G.p.z); f.mesh.rotation.y += dt * 3.8;
      f.tick -= dt; if (f.tick <= 0) {
        f.tick = 1.0; const h = G.party[G.activeIdx]; h.hp = Math.min(h.maxHp, h.hp + h.maxHp * 0.04);
        aoePlayer(G.p.x, G.p.z, 5.5, f.dmg, 'hydro', 3);
        const tgs = G.enemies.filter((e) => !e.dead && Math.hypot(e.x - G.p.x, e.z - G.p.z) < 14);
        const tg = tgs.length ? tgs[(Math.random() * tgs.length) | 0] : null;
        const sx = tg ? tg.x : G.p.x + rand(-7, 7), sz = tg ? tg.z : G.p.z + rand(-7, 7);
        addColumn(sx, getHeight(sx, sz), sz, 1.5, 10, 0x1f8fff, 0xe6fdff, 0.9); addGroundWave(G.p.x, G.p.y, G.p.z, 0, 11, 0x45d8ff, TAU, 0.8);
      }
    } else if (f.kind === 'thunder') {
      const tfx = Math.sin(G.p.yaw), tfz = Math.cos(G.p.yaw);
      f.x = G.p.x; f.y = G.p.y; f.z = G.p.z; f.mesh.position.set(G.p.x + tfx * 6, G.p.y + 7.2, G.p.z + tfz * 6);
      f.mesh.material.uniforms.uTime.value = G.t; f.mesh.material.uniforms.uFlick.value *= Math.exp(-dt * 7);
      f.tick -= dt; if (f.tick <= 0) {
        f.tick = 0.16 + Math.random() * 0.12;
        const tgs = G.enemies.filter((e) => !e.dead && Math.hypot(e.x - f.x, e.z - f.z) < 17);
        const tg = tgs.length && Math.random() < 0.72 ? tgs[(Math.random() * tgs.length) | 0] : null;
        const a = G.p.yaw + rand(-1.25, 1.25), rr = rand(4.5, 11.5);
        const sx = tg ? tg.x : f.x + Math.sin(a) * rr, sz = tg ? tg.z : f.z + Math.cos(a) * rr, sy = getHeight(sx, sz);
        addBoltFX(sx, sy, sz, 15, 0xa855ff, 0.65); addDome(sx, sy, sz, 3.4, 0xb47dff, 0.55);
        aoePlayer(sx, sz, 4.4, f.dmg, 'electro', 5); castLight('strike', 0xd8b8ff, 20, sx, sy + 5, sz, 42);
        f.mesh.material.uniforms.uFlick.value = 1; camKick({ rumble: 0.2, flash: [0xe8d8ff, 0.13], aberr: 0.006 });
      }
    } else if (f.kind === 'meteor') {
      f.mesh.position.y = lerp(f.y + 2.5, f.y + 24, clamp(f.life / 0.85, 0, 1));
      if (f.life <= 0) {
        aoePlayer(f.x, f.z, 12.5, f.dmg, 'geo', 15, true);
        G.enemies.forEach((e) => { if (!e.dead && Math.hypot(e.x - f.x, e.z - f.z) < 12.5) e.frozen = 3.0; });
        addSpikesFX(f.x, f.y, f.z, 9.2, 0xf5c452, 0.85);
        burst(f.x, f.y + 1.2, f.z, 0xf5c452, 48, 14); addMagicWave(f.x, f.y + 0.2, f.z, 13.5, 0.9, 0xf5c452); G.shake = 1.4; SFX.play('react');
        // Khoảnh khắc va chạm: vòm xung kích + 2 vòng cọc đá + chớp sáng + camera slow-mo!
        addDome(f.x, f.y, f.z, 15, 0xffc65a, 1.0); addGroundWave(f.x, f.y, f.z, 0, 18, 0xffd67a, TAU, 1.0);
        addSpikes(f.x, f.y, f.z, 0, 0xd9a441, { style: 'geo', layout: 'ring', radius: 5.5, count: 10 }, 1.3);
        addSpikes(f.x, f.y, f.z, 0, 0xd9a441, { style: 'geo', layout: 'ring', radius: 10, count: 16 }, 1.3);
        castLight('strike', 0xffd27a, 34, f.x, f.y + 5, f.z, 60); skillCam('impact', 'nhamquan', 0xf5c452);
        triggerBurstFlash(0xf5c452);
      }
    }
    if (f.lightHex && f.life > 0 && fieldLight) {
      const lpY = f.kind === 'meteor' ? f.mesh.position.y : f.y;
      fieldLight.color.setHex(f.lightHex); fieldLight.distance = 30;
      fieldLight.position.set(f.x ?? G.p.x, (lpY ?? G.p.y) + 3.2, f.z ?? G.p.z);
      fieldLight.intensity = (f.lightI || 6) * (0.78 + 0.22 * Math.sin(G.t * 9)) * Math.min(1, f.life / 0.7);
    }
    if (f.life <= 0) { scene.remove(f.mesh); disposeObj(f.mesh); }
  });
  G.burstFields = G.burstFields.filter((f) => f.life > 0);

  G.projs.forEach((pr) => {
    pr.life -= dt; pr.x += pr.vx * dt; pr.y += pr.vy * dt; pr.z += pr.vz * dt;
    if (pr.owner === 'p') pr.vy -= 2.0 * dt;
    pr.mesh.position.set(pr.x, pr.y, pr.z);
    if (pr.owner === 'p') {
      for (const e of G.enemies) if (!e.dead && Math.hypot(e.x - pr.x, e.z - pr.z) < e.r + 0.9 && Math.abs(pr.y - (e.y + 1.4)) < 2.2) { damageEnemy(e, pr.dmg, pr.el, 4, pr.x, pr.z, pr.heavy); pr.life = -1; break; }
      if (pr.life > 0 && coop?.isPvp()) {
        for (const rm of coop.getRemotes()) {
          if (Math.hypot(rm.x - pr.x, rm.z - pr.z) < 1.25 && Math.abs(pr.y - (rm.y + 1.3)) < 2.2) {
            coop.sendPvpHit(rm.userId, Math.round(pr.dmg * 0.55), pr.el, pr.heavy, 7, pr.x, pr.z);
            addHitSpark(rm.x, rm.y + 1.35, rm.z, pr.el ? ELEMENTS[pr.el].hex : 0xfff0b0, pr.heavy);
            pr.life = -1; break;
          }
        }
      }
    } else if (Math.hypot(G.p.x - pr.x, G.p.z - pr.z) < 1.2 && Math.abs(pr.y - (G.p.y + 1.2)) < 2.0) {
      hurtPlayer(pr.dmg, { heavy: pr.heavy, attackerEnemy: pr.attackerEnemy, sx: pr.x, sz: pr.z, kb: pr.heavy ? 9 : 4, elType: pr.el });
      pr.life = -1;
    }
  });
  G.projs.filter((x) => x.life <= 0).forEach((x) => { scene.remove(x.mesh); disposeObj(x.mesh); });
  G.projs = G.projs.filter((x) => x.life > 0);

  // Cập nhật Pool hạt InstancedMesh (0-GC, 1 draw call duy nhất!)
  if (partPool) {
    let dirtyP = false;
    for (let i = 0; i < MAX_PARTS; i++) {
      const s = partSlots[i];
      if (!s.active) continue;
      dirtyP = true;
      s.life -= dt;
      if (s.life <= 0) {
        s.active = false;
        partDummy.position.set(0, -999, 0); partDummy.scale.setScalar(0); partDummy.updateMatrix();
        partPool.setMatrixAt(i, partDummy.matrix);
      } else {
        s.vy -= 11 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
        const sc = clamp(s.life / s.max, 0, 1);
        partDummy.position.set(s.x, s.y, s.z);
        partVel.set(s.vx, s.vy, s.vz);
        const spdL = partVel.length();
        if (spdL > 0.05) {
          partVel.divideScalar(spdL);
          partDummy.quaternion.setFromUnitVectors(partUp, partVel);
        }
        partDummy.scale.set(0.75 + sc * 0.45, sc * clamp(0.65 + spdL * 0.14, 0.65, 2.2), 0.75 + sc * 0.45);
        partDummy.updateMatrix();
        partPool.setMatrixAt(i, partDummy.matrix);
      }
    }
    if (dirtyP) partPool.instanceMatrix.needsUpdate = true;
  }
  G.fx.forEach((f) => {
    f.t += dt; const u = clamp(f.t / f.dur, 0, 1);
    if (f.kind === 'slash') {
      if (f.mesh.userData?.main) {
        if (f.mesh.userData.back) f.mesh.userData.back.material.opacity = (1 - u) * 0.78;
        f.mesh.userData.main.material.uniforms.uProg.value = u;
        f.mesh.userData.rim.material.opacity = (1 - u) * 0.92;
      } else f.mesh.material.uniforms.uProg.value = u;
      f.mesh.scale.setScalar(0.84 + u * 0.52);
    } else if (f.kind === 'magic') {
      f.mesh.material.uniforms.uTime.value = G.t;
      f.mesh.material.uniforms.uOpacity.value = 1 - u;
      f.mesh.scale.setScalar(0.55 + u * 0.7);
    } else if (f.kind === 'dome') {
      const e = 1 - Math.pow(1 - u, 3);
      f.mesh.scale.setScalar(0.25 + e * 0.95);
      f.mesh.material.uniforms.uProg.value = u; f.mesh.material.uniforms.uTime.value = G.t;
    } else if (f.kind === 'eruption') {
      f.mesh.children.forEach((c) => { const lu = clamp((f.t - c.userData.delay) / 0.16, 0, 1); c.scale.set(1, Math.max(0.001, 1 - Math.pow(1 - lu, 3)), 1); });
      const fade = u > 0.62 ? 1 - (u - 0.62) / 0.38 : 1;
      f.mesh.traverse((o) => {
        const m = o.material;
        if (!m) return;
        if (m.uniforms?.uTime) m.uniforms.uTime.value = G.t;
        if (m.userData && m.userData.baseOp !== undefined) {
          if (m.uniforms?.uOp) m.uniforms.uOp.value = m.userData.baseOp * fade;
          else m.opacity = m.userData.baseOp * fade;
        }
      });
    } else if (f.kind === 'column') {
      f.mesh.scale.set(1 + u * 0.35, Math.min(1, f.t / 0.14), 1 + u * 0.35);
      f.mesh.material.uniforms.uTime.value = G.t; f.mesh.material.uniforms.uProg.value = u;
    } else if (f.kind === 'wave') {
      f.mesh.material.uniforms.uProg.value = u; f.mesh.material.uniforms.uTime.value = G.t;
    } else if (f.kind === 'hitSpark') {
      const s = u < 0.25 ? 0.35 + (u / 0.25) * 1.15 : 1.5 - ((u - 0.25) / 0.75) * 0.45;
      f.mesh.scale.setScalar(s); f.mesh.rotation.z += dt * 4.5;
      f.mesh.traverse((o) => { if (o.material) o.material.opacity = 1 - u; });
    } else if (f.kind === 'telegraph') {
      if (f.mesh.userData?.fill) f.mesh.userData.fill.scale.setScalar(0.15 + u * 0.85);
      if (f.mesh.userData?.rim) f.mesh.userData.rim.material.opacity = 0.95 * (1 - u * 0.35);
    } else if (f.kind === 'groupFade') {
      f.mesh.traverse((o) => { if (o.material) o.material.opacity = (1 - u); });
    } else if (f.kind === 'groupRing') {
      f.mesh.scale.setScalar(0.6 + u * f.maxR);
      f.mesh.traverse((o) => { if (o.material) o.material.opacity = (1 - u) * 0.9; });
    } else if (f.kind === 'ring') { f.mesh.scale.setScalar(Math.max(0.2, f.maxR * u)); f.mesh.material.opacity = 1 - u; }
    else { f.mesh.material.opacity = (1 - u) * 0.72; f.mesh.scale.set(1 + u * 0.4, 1, 1 + u * 0.4); }
  });
  G.fx.filter((f) => f.t >= f.dur).forEach((f) => { scene.remove(f.mesh); f.mesh.traverse((o) => { if (o.geometry && o.geometry.dispose) o.geometry.dispose(); if (o.material && o.material.dispose) o.material.dispose(); }); });
  G.fx = G.fx.filter((f) => f.t < f.dur);

  if (perfFrame % 2 === 0 && world.ambientPts) {
    const dt2 = dt * 2;
    const zn = G.state === 'play' ? getZone(G.p.x, G.p.z) : 0;
    const ap = world.ambientPts.geometry.attributes.position, ac = world.ambientPts.geometry.attributes.color;
    for (let i = 0; i < ap.count; i++) {
      let x = ap.getX(i) + (zn === 4 ? Math.sin(G.t + i) * 1.4 : 2.2) * dt2;
      let y = ap.getY(i) + (zn === 4 ? -2.8 : zn === 5 ? 1.8 : -0.6) * dt2;
      let z = ap.getZ(i) + Math.cos(G.t * 0.8 + i) * 0.8 * dt2;
      if (y < 0.5 || y > 26 || Math.hypot(x - G.p.x, z - G.p.z) > 72) { x = G.p.x + rand(-65, 65); z = G.p.z + rand(-65, 65); y = zn === 5 ? rand(1, 14) : rand(6, 24); }
      ap.setXYZ(i, x, y, z);
      if (zn === 3) ac.setXYZ(i, 1, 0.75, 0.3); else if (zn === 4) ac.setXYZ(i, 0.94, 0.98, 1); else if (zn === 5) ac.setXYZ(i, 0.82, 0.5, 1); else ac.setXYZ(i, 1, 1, 0.88);
    }
    ap.needsUpdate = true; ac.needsUpdate = true;
  }

  G.texts.forEach((tx) => { tx.life -= dt; tx.y += tx.vy * dt; const s = project(tx.x, tx.y, tx.z); if (!s || tx.life <= 0) tx.node.style.display = 'none'; else { tx.node.style.display = ''; tx.node.style.left = `${s.x}px`; tx.node.style.top = `${s.y}px`; tx.node.style.opacity = clamp(tx.life * 2, 0, 1); } });
  G.texts.filter((tx) => tx.life <= 0).forEach((tx) => tx.node.remove());
  G.texts = G.texts.filter((tx) => tx.life > 0);
  G.enemies.forEach((e) => {
    const show = !e.dead && G.state === 'play' && (!G.abyssRun ? !e.abyssId : !!e.abyssId) && e.type !== 'boss' && e.type !== 'event_overlord' && e.type !== 'abyss_sovereign' && Math.hypot(e.x - G.p.x, e.z - G.p.z) < 34;
    if (!show) { e.hpNode.style.display = 'none'; return; }
    const s = project(e.x, e.y + (e.type === 'ruin_guard' ? 4.2 : 2.6), e.z);
    if (!s) { e.hpNode.style.display = 'none'; return; }
    e.hpNode.style.display = ''; e.hpNode.style.left = `${s.x}px`; e.hpNode.style.top = `${s.y}px`;
    e.hpNode.querySelector('.wb i').style.width = `${clamp(e.hp / e.maxHp, 0, 1) * 100}%`;
    e.hpNode.querySelector('.w-aura').textContent = e.aura ? ELEMENTS[e.aura].badge : '';
    const sh = e.hpNode.querySelector('.wsh i'); if (sh) sh.style.width = `${clamp(e.shield / e.maxShield, 0, 1) * 100}%`;
  });
  // Tâm khóa mục tiêu 3D xoay theo kẻ địch đang khóa (Tab)
  const lr = $('#lock-reticle');
  if (lr) {
    if (G.lockTarget && !G.lockTarget.dead && G.state === 'play') {
      const lp = project(G.lockTarget.x, G.lockTarget.y + (G.lockTarget.type === 'boss' ? 3.8 : 1.35), G.lockTarget.z);
      if (lp) { lr.classList.remove('hidden'); lr.style.left = `${lp.x}px`; lr.style.top = `${lp.y}px`; }
      else lr.classList.add('hidden');
    } else lr.classList.add('hidden');
  }
  // Vòng tụ lực tròn quanh tâm màn hình khi giữ E hoặc Trọng Kích LMB!
  const cr = $('#charge-ring'), ca = $('#charge-arc');
  if (cr && ca) {
    const frac = eHold.active ? clamp(eHold.t / 0.30, 0, 1) : (mouse.down && !mouse.charged && mouse.holdT > 0.08 ? clamp((mouse.holdT - 0.08) / 0.26, 0, 1) : 0);
    if (frac > 0.02 && G.state === 'play') {
      cr.classList.remove('hidden');
      ca.setAttribute('stroke-dashoffset', `${150.8 * (1 - frac)}`);
      ca.setAttribute('stroke', ELEMENTS[getHeroDef(G.party[G.activeIdx].id).el].color);
    } else cr.classList.add('hidden');
  }
}

function updateCamera(dt) {
  if (G.state === 'title' || G.state === 'auth') {
    const a = G.t * 0.08;
    camera.position.set(Math.sin(a) * 18 + 6, 17 + Math.sin(a * 0.6) * 1.8, 56 + Math.cos(a) * 8);
    camera.lookAt(-14, 6.5, -14); return;
  }
  const sh = (G.shake > 0.02 ? G.shake : 0) + CAM.rumble; if (G.shake > 0) G.shake *= Math.exp(-dt * 8);
  const k = 1 - Math.exp(-dt * 9);
  camFocus.x += (G.p.x - camFocus.x) * k; camFocus.y += (G.p.y + 1.8 - camFocus.y) * k; camFocus.z += (G.p.z - camFocus.z) * k;
  const effDist = Math.max(3.8, (G.p.burstZoomT > 0 ? lerp(camDist, Math.min(camDist, 6.2), Math.sin(clamp(G.p.burstZoomT / 0.85, 0, 1) * Math.PI)) : camDist) + CAM.dolly);
  const effPitch = clamp(camPitch + CAM.pitch, 0.05, 1.3), effYaw = camYaw + CAM.yaw;
  const cx = camFocus.x + Math.sin(effYaw) * Math.cos(effPitch) * effDist + rand(-sh, sh);
  const cz = camFocus.z + Math.cos(effYaw) * Math.cos(effPitch) * effDist + rand(-sh, sh);
  const cy = Math.max(getWalkHeight(cx, cz) + 1.2, camFocus.y + Math.sin(effPitch) * effDist + rand(-sh, sh) * 0.6);
  camera.position.set(cx, cy, cz); camera.lookAt(camFocus.x, camFocus.y + 0.5, camFocus.z);
  if (CAM.roll) camera.rotateZ(CAM.roll);
  if (sky) sky.position.copy(camera.position);
  // Subtle target lock-on bias
  if (G.lockTarget && !G.lockTarget.dead && G.state === 'play') {
    const desiredYaw = Math.atan2(G.p.x - G.lockTarget.x, G.p.z - G.lockTarget.z);
    camYaw = lerpAngle(camYaw, desiredYaw, dt * 3.8);
  }
  // Dynamic FOV kick on Q Burst / dash / glide / sprint!
  const targetFov = (G.p.burstZoomT > 0 ? 58 : G.p.dashT > 0 ? 59 : G.p.gliding ? 56 : (keys.shift && Math.hypot(G.p.vx, G.p.vz) > 9) ? 55 : 50) + CAM.fov;
  if (Math.abs(camera.fov - targetFov) > 0.05) { camera.fov = lerp(camera.fov, targetFov, dt * (Math.abs(CAM.fov) > 0.4 ? 16 : 6)); camera.updateProjectionMatrix(); }
  // Project sun for subtle golden screen-space lens flare!
  if (gradingPass && sky) {
    sunProjVec.copy(sky.material.uniforms.uSunDir.value).multiplyScalar(250).add(camera.position).project(camera);
    const inFront = sunProjVec.z > -1 && sunProjVec.z < 1;
    const vis = inFront && G.clockMode !== 'night' ? clamp(1.0 - Math.hypot(sunProjVec.x, sunProjVec.y) * 0.52, 0, 1) * 0.9 : 0;
    gradingPass.uniforms.uSunScreen.value.set(sunProjVec.x * 0.5 + 0.5, sunProjVec.y * 0.5 + 0.5);
    gradingPass.uniforms.uSunVis.value = lerp(gradingPass.uniforms.uSunVis.value, vis, dt * 6);
  }
  sunLight.position.set(camFocus.x + 48, 74, camFocus.z + 32); sunLight.target.position.set(camFocus.x, camFocus.y, camFocus.z); sunLight.target.updateMatrixWorld();
}

function initThree() {
  const cv = $('#gl');
  renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: false, powerPreference: 'high-performance' });
  renderer.setSize(innerWidth, innerHeight, false);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.04;
  scene = new THREE.Scene(); scene.fog = new THREE.FogExp2(0xc2e6fc, 0.0024);
  scene.onAfterRender = () => { lastSceneDC = renderer.info?.render?.calls ?? 0; };
  camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.4, 380);
  sky = createAnimeSky(); scene.add(sky);
  hemiLight = new THREE.HemisphereLight(0xc2e2ff, 0x7cb066, 1.05); scene.add(hemiLight);
  sunLight = new THREE.DirectionalLight(0xfff4d6, 1.72); sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(1024, 1024);
  const sc = sunLight.shadow.camera; sc.left = -38; sc.right = 38; sc.top = 38; sc.bottom = -38; sc.near = 2; sc.far = 140;
  sunLight.shadow.bias = -0.0005; scene.add(sunLight); scene.add(sunLight.target);
  $('#load-fill').style.width = '45%'; tex = createAnimeTextures(renderer.capabilities.getMaxAnisotropy());
  setModelTextures(tex);
  envTex = bakeSkyEnv(renderer, sky); scene.environment = envTex;
  world = buildOpenWorld(scene, tex);
  initParticlePool();
  guideCompanion = makeGuideCompanion(); guideCompanion.visible = false; scene.add(guideCompanion);
  guideBeam = makeQuestGuidingBeam(28); guideBeam.visible = false; scene.add(guideBeam);
  guideBeacon = makeQuestBeacon(); scene.add(guideBeacon);
  hoverBladeMesh = makeHoverBlade(); scene.add(hoverBladeMesh);
  weatherField = makeWeatherField(420); scene.add(weatherField);
  chunkStreamer = createChunkStreamer(scene, tex, world);
  skillLight = new THREE.PointLight(0x62ffe0, 0, 18); scene.add(skillLight);
  fieldLight = new THREE.PointLight(0xffffff, 0, 30); scene.add(fieldLight);
  strikeLight = new THREE.PointLight(0xffffff, 0, 40); scene.add(strikeLight);
  world.npcs.forEach((n) => { const m = createNpcModel(n.id); m.position.set(n.x, n.y, n.z); scene.add(m); npcMeshes.push(m); });
  initParty(); spawnEnemies(); spawnTrainingDummy(); revealArea(world, 0, 44, 52);
  preloadCoreAvatars();
  composer = new EffectComposer(renderer); composer.addPass(new RenderPass(scene, camera));
  bloomPass = new UnrealBloomPass(new THREE.Vector2(Math.max(1, Math.floor(innerWidth * 0.5)), Math.max(1, Math.floor(innerHeight * 0.5))), 0.18, 0.24, 0.99);
  composer.addPass(bloomPass);
  gradingPass = createAnimeGradingPass();
  composer.addPass(gradingPass);
  composer.addPass(new OutputPass()); applyQuality();
  addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); applyRenderScale(); });
}

function keyId(ev) {
  const c = ev.code;
  if (c === 'Space') return 'space'; if (c === 'ShiftLeft' || c === 'ShiftRight') return 'shift';
  if (c === 'Escape') return 'escape'; if (c === 'F2') return 'f2'; if (c === 'F3') return 'f3';
  if (c?.startsWith('Key')) return c.slice(3).toLowerCase();
  if (c?.startsWith('Digit')) return c.slice(5);
  return ev.key.toLowerCase();
}

function bindEvents() {
  const cv = $('#gl');
  document.addEventListener('pointerlockchange', updateLockUI);
  document.addEventListener('pointerlockerror', () => updateLockUI());
  addEventListener('keydown', (ev) => {
    // Không chặn phím khi người chơi đang gõ trong ô nhập đăng nhập / tìm bạn bè / chat Co-Op!
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
      if (ev.code === 'Escape') document.activeElement.blur();
      return;
    }
    // Ctrl Trái mở/khóa con trỏ chuột tâm màn hình!
    if (ev.code === 'ControlLeft' && !ev.repeat && !ev.shiftKey && !ev.altKey && !ev.metaKey && G.state === 'play') {
      ev.preventDefault();
      if (document.pointerLockElement === cv) unlockMouse();
      else lockMouse();
      return;
    }
    const k = keyId(ev);
    if (['space', 'f2', 'f3', 'tab', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) ev.preventDefault();
    if (ev.repeat) { keys[k] = true; return; }
    keys[k] = true; SFX.init(); SFX.resume();
    if (G.state === 'panel' || G.state === 'dialog') {
      if (k === 'escape' && $('#story-modal').classList.contains('hidden')) { UI.closePanel(); UI.closeDialog(); }
      else if (G.state === 'panel') {
        if (k === 'm') UI.togglePanel('map'); else if (k === 'c') UI.togglePanel('char');
        else if (k === 'l') UI.togglePanel('party'); else if (k === 'b') UI.togglePanel('bag');
        else if (k === 'j') UI.togglePanel('quest'); else if (k === 'k') UI.togglePanel('craft');
        else if (k === 't') UI.togglePanel('events'); else if (k === 'h') UI.togglePanel('abyss');
        else if (k === 'f2') UI.togglePanel('coop'); else if (k === 'f3') UI.togglePanel('wish');
      }
      return;
    }
    if (G.state !== 'play') return;
    if (k === 'space') handleJumpOrGlide();
    else if (k === 'tab') toggleLockTarget();
    else if (k === 'shift') triggerDash();
    else if (k === 'r') setBlocking(true);
    else if (k === 'e') { if (G.p.stunT <= 0) { eHold.active = true; eHold.t = 0; } }
    else if (k === 'q') useSkillQ();
    else if (k === 'v') useCraftedSkill();
    else if (k === 'x') triggerFinisher();
    else if (k === 'z') toggleMount();
    else if (k === 'y') setWeather();
    else if (k === 'g') triggerQuestGuidePulse();
    else if (k === '1' || k === '2' || k === '3' || k === '4') switchHero(+k - 1);
    else if (k === 'f') { if (G.interact) G.interact.fn(); else normalAttack(); }
    else if (k === 'm') UI.openPanel('map'); else if (k === 'c') UI.openPanel('char');
    else if (k === 'l') UI.openPanel('party'); else if (k === 'b') UI.openPanel('bag');
    else if (k === 'j') UI.openPanel('quest'); else if (k === 'k') UI.openPanel('craft');
    else if (k === 't') UI.openPanel('events'); else if (k === 'h') UI.openPanel('abyss');
    else if (k === 'f2') UI.openPanel('coop'); else if (k === 'f3') UI.openPanel('wish');
    else if (k === 'escape') UI.openPanel('pause');
  });
  addEventListener('keyup', (ev) => {
    const k = keyId(ev); keys[k] = false;
    if (k === 'r') setBlocking(false);
    if (k === 'e' && eHold.active) { eHold.active = false; if (G.state === 'play') useSkillE(false); }
  });
  addEventListener('blur', () => { setBlocking(false); mouse.down = false; mouse.orbit = false; eHold.active = false; });
  cv.addEventListener('mousedown', (ev) => {
    SFX.init(); SFX.resume(); if (G.state !== 'play') return;
    if (ev.button === 0) {
      if (document.pointerLockElement !== cv) {
        lockMouse();
      }
      mouse.down = true; mouse.holdT = 0; mouse.charged = false;
    }
    if (ev.button === 2) setBlocking(true);
    if (ev.button === 1) { mouse.orbit = true; mouse.lastX = ev.clientX; mouse.lastY = ev.clientY; }
  });
  addEventListener('mouseup', (ev) => {
    if (ev.button === 0) { if (mouse.down && !mouse.charged && G.state === 'play') normalAttack(); mouse.down = false; mouse.holdT = 0; mouse.charged = false; }
    if (ev.button === 2) setBlocking(false);
    if (ev.button === 1) mouse.orbit = false;
  });
  addEventListener('mousemove', (ev) => {
    if (G.state !== 'play') return;
    if (document.pointerLockElement === cv) {
      camYaw -= (ev.movementX || 0) * 0.0028;
      camPitch = clamp(camPitch + (ev.movementY || 0) * 0.0024, 0.08, 1.16);
    } else if (mouse.orbit) {
      camYaw -= (ev.clientX - mouse.lastX) * 0.007;
      camPitch = clamp(camPitch + (ev.clientY - mouse.lastY) * 0.005, 0.08, 1.16);
      mouse.lastX = ev.clientX; mouse.lastY = ev.clientY;
    }
  });
  cv.addEventListener('wheel', (ev) => { camDist = clamp(camDist + ev.deltaY * 0.015, 5.5, 26); }, { passive: true });
  cv.addEventListener('contextmenu', (ev) => ev.preventDefault());

  $('#btn-play').onclick = enterMyWorld;
  $('#btn-logout-title').onclick = handleLogout;
  $('#btn-help').onclick = () => UI.openPanel('help');
  $('#mini-wrap').onclick = () => UI.togglePanel('map');
  $('#account-chip').onclick = () => UI.togglePanel('coop');
  $('#btn-leave-world').onclick = returnHomeWorld;
  $('#btn-pvp-toggle').onclick = togglePvpMode;
  $('#btn-inv-accept').onclick = async () => {
    $('#invite-popup').classList.add('hidden');
    if (!pendingInviteRow) return;
    const inv = pendingInviteRow; pendingInviteRow = null;
    try { await respondWorldInvite(inv.id, 'accepted'); await joinFriendWorld(inv.invite_code); }
    catch (e) { UI.toast(e.message, 'rare'); }
  };
  $('#btn-inv-decline').onclick = async () => {
    $('#invite-popup').classList.add('hidden');
    if (!pendingInviteRow) return;
    const inv = pendingInviteRow; pendingInviteRow = null;
    try { await respondWorldInvite(inv.id, 'declined'); } catch { /* ignore */ }
  };
  $('#coop-chat-form').onsubmit = (ev) => {
    ev.preventDefault();
    const inp = $('#coop-chat-in');
    if (inp.value.trim()) { coop?.sendChat(inp.value); inp.value = ''; }
    inp.blur();
  };
  addEventListener('pagehide', () => { if (CLOUD.user) saveGame(true); });
  document.querySelectorAll('[data-panel]').forEach((b) => (b.onclick = () => UI.togglePanel(b.dataset.panel)));
  $('#btn-clock').onclick = () => { const modes = ['day', 'sunset', 'night', 'auto']; const next = modes[(modes.indexOf(G.clockMode) + 1) % modes.length]; setClock(next); UI.toast(`Thời gian: ${{ day: 'Ban ngày (10:00)', sunset: 'Hoàng hôn (17:30)', night: 'Ban đêm (22:00)', auto: 'Tự động' }[next]}`, 'good'); };
  $('#btn-mute').onclick = () => { SFX.init(); $('#btn-mute').innerHTML = `<svg class="ic sm"><use href="#i-${SFX.toggleMute() ? 'mute' : 'sound'}"/></svg>`; };
  $('#btn-atk').onclick = normalAttack;
  $('#btn-e').onclick = () => useSkillE(false);
  $('#btn-q').onclick = useSkillQ;
  const vBtn = $('#btn-v'); if (vBtn) vBtn.onclick = useCraftedSkill;
  const mBtn = $('#btn-mount'); if (mBtn) mBtn.onclick = toggleMount;
  const wBtn = $('#btn-weather'); if (wBtn) wBtn.onclick = () => setWeather();
  const fBtn = $('#finisher-chip'); if (fBtn) fBtn.onclick = triggerFinisher;
  const abEx = $('#ab-ban-exit'); if (abEx) abEx.onclick = () => exitAbyss(true, 'Đã rời La Hoàn Thâm Cảnh.');
  const pChip = $('#power-chip'); if (pChip) pChip.onclick = () => UI.openPanel('char');
  const evCancel = $('#ev-ban-cancel'); if (evCancel) evCancel.onclick = cancelLiveEvent;
  const gPulse = $('#btn-guide-pulse'); if (gPulse) gPulse.onclick = triggerQuestGuidePulse;
  const gTog = $('#btn-guide-toggle'); if (gTog) gTog.onclick = toggleQuestGuide;
  $('#btn-jmp').onclick = handleJumpOrGlide;
  $('#btn-spr').onclick = triggerDash;
  const blkEl = $('#btn-blk');
  if (blkEl) {
    blkEl.addEventListener('mousedown', (e) => { e.preventDefault(); SFX.init(); setBlocking(true); });
    blkEl.addEventListener('mouseup', () => setBlocking(false));
    blkEl.addEventListener('mouseleave', () => setBlocking(false));
    blkEl.addEventListener('touchstart', (e) => { e.preventDefault(); SFX.init(); setBlocking(true); }, { passive: false });
    blkEl.addEventListener('touchend', () => setBlocking(false));
    blkEl.addEventListener('touchcancel', () => setBlocking(false));
  }

  const joyEl = $('#joy'), stick = $('#stick'); let jid = null;
  const jm = (t) => { const r = joyEl.getBoundingClientRect(); let dx = t.clientX - (r.left + r.width / 2), dy = t.clientY - (r.top + r.height / 2); const d = Math.hypot(dx, dy), m = r.width / 2; if (d > m) { dx = (dx / d) * m; dy = (dy / d) * m; } joy.x = dx / m; joy.y = dy / m; stick.style.transform = `translate(${dx}px,${dy}px)`; };
  joyEl.addEventListener('touchstart', (e) => { e.preventDefault(); jid = e.changedTouches[0].identifier; jm(e.changedTouches[0]); }, { passive: false });
  joyEl.addEventListener('touchmove', (e) => { e.preventDefault(); for (const t of e.changedTouches) if (t.identifier === jid) jm(t); }, { passive: false });
  joyEl.addEventListener('touchend', () => { jid = null; joy.x = joy.y = 0; stick.style.transform = ''; });
  const tb = (id, fn) => { const b = $(id); if (b) b.addEventListener('touchstart', (e) => { e.preventDefault(); SFX.init(); if (G.state === 'play') fn(); }, { passive: false }); };
  tb('#tb-atk', normalAttack); tb('#tb-e', () => useSkillE(false)); tb('#tb-q', useSkillQ); tb('#tb-jmp', handleJumpOrGlide); tb('#tb-f', () => { if (G.interact) G.interact.fn(); });
  addEventListener('touchstart', function once() { $('#touch').classList.remove('hidden'); removeEventListener('touchstart', once); }, { passive: true });
}

let last = performance.now(), fpsA = 0, fpsC = 0, fpsT = 0;
function frame(now) {
  const raw = (now - last) / 1000, dt0 = Math.min(0.05, Math.max(0.001, raw)); last = now;
  perfFrame++;
  let dt = dt0;
  if (G.hitStop > 0) { G.hitStop -= dt0; dt = dt0 * 0.12; }
  dt *= camTimeScale(); updateCamFx(dt0);
  G.t += dt; fpsA += raw; fpsC++; fpsT += raw;
  // Độ phân giải động (DRS): tự hạ nhẹ khi FPS < 44 và tự khôi phục khi FPS > 56!
  drsAccumT += raw; drsFrames++;
  if (drsAccumT >= 1.2) {
    const curFps = drsFrames / drsAccumT;
    if (G.drs && G.state === 'play') {
      if (curFps < 44 && drsScale > 0.62) { drsScale = Math.max(0.62, +(drsScale - 0.10).toFixed(2)); applyRenderScale(); }
      else if (curFps > 56 && drsScale < 1.0) { drsScale = Math.min(1.0, +(drsScale + 0.06).toFixed(2)); applyRenderScale(); }
    }
    drsAccumT = 0; drsFrames = 0;
  }
  if (fpsT >= 0.45 && G.showFps) {
    const dc = lastSceneDC || renderer.info?.render?.calls || 0;
    $('#fps').textContent = `${Math.round(fpsC / fpsA)} FPS · ${dc} DC · ${Math.round(drsScale * 100)}%`;
    fpsA = fpsC = fpsT = 0;
  }
  if (G.state === 'play') {
    updatePlayer(dt); updateEnemies(dt); updateLiveEvent(dt); updateAbyss(dt);
    autoSaveT += dt0;
    if (autoSaveT >= 28 && CLOUD.user) { autoSaveT = 0; saveGame(); }
  }
  updateWeather(dt0);
  if (coop) coop.update(dt0, G.t);
  if (chunkStreamer) {
    // Giảm số chunk giữ trong RAM (25 chunk mặc định -> đủ vượt tầm sương mù, mượt & ít RAM!)
    const rad = G.quality === 'ultra' ? 3 : (G.quality === 'low' || G.quality === 'smooth') ? 1 : 2;
    chunkStreamer.update(G.p.x, G.p.z, G.t, rad, { flags: G.flags, spawnOuterEnemy: (tp, ex, ez, ck) => spawnEnemyInstance(tp, ex, ez, ck), despawnChunkEnemies });
  }
  updateSky(dt); updateFX(dt, dt0); updateCamera(dt0); updateQuestGuide(dt0);
  // Cập nhật ShadowMap ở 30Hz (mỗi 2 khung hình -> giảm 50% tải bóng GPU!)
  if (renderer.shadowMap.enabled && (perfFrame % 2 === 0)) renderer.shadowMap.needsUpdate = true;
  applyCamPost(gradingPass, bloomPass, 0.18);
  if (bloomPass.enabled) composer.render(); else renderer.render(scene, camera);
  // Throttle HUD xuống 20Hz để giải phóng CPU main-thread!
  hudAccum += dt0;
  if (hudAccum >= 0.05 && (G.state === 'play' || G.state === 'panel' || G.state === 'dialog')) {
    hudAccum = 0;
    UI.updateHUD(camYaw);
  }
  requestAnimationFrame(frame);
}

function initAuthUI() {
  let isReg = false, regMode = 'gmail';
  const tLogin = $('#atab-login'), tReg = $('#atab-reg'), rMode = $('#auth-reg-mode');
  const mGmail = $('#amode-gmail'), mGid = $('#amode-gid');
  const idLbl = $('#af-id-lbl'), idIn = $('#af-id'), nameWrap = $('#af-name-wrap'), nameIn = $('#af-name'), passIn = $('#af-pass');
  const errEl = $('#auth-err'), subBtn = $('#af-submit'), noteEl = $('#auth-fresh-note');

  const syncForm = () => {
    tLogin.classList.toggle('on', !isReg); tReg.classList.toggle('on', isReg);
    rMode.classList.toggle('hidden', !isReg);
    nameWrap.classList.toggle('hidden', !isReg);
    noteEl.classList.toggle('hidden', !isReg);
    errEl.classList.add('hidden');
    if (!isReg) {
      idLbl.textContent = 'Gmail hoặc ID riêng của game';
      idIn.type = 'text';
      idIn.placeholder = 'ví dụ: tenban@gmail.com hoặc kiet_wind';
      subBtn.textContent = 'Đăng nhập vào thế giới';
    } else {
      mGmail.classList.toggle('on', regMode === 'gmail');
      mGid.classList.toggle('on', regMode === 'game_id');
      if (regMode === 'gmail') {
        idLbl.textContent = 'Địa chỉ Gmail của bạn (@gmail.com)';
        idIn.type = 'email';
        idIn.placeholder = 'ví dụ: tenban@gmail.com';
      } else {
        idLbl.textContent = 'Tạo ID riêng của game (3–24 ký tự không dấu)';
        idIn.type = 'text';
        idIn.placeholder = 'ví dụ: kiet_wind_01';
      }
      subBtn.textContent = 'Tạo tài khoản & Thế giới riêng';
    }
  };
  tLogin.onclick = () => { isReg = false; syncForm(); };
  tReg.onclick = () => { isReg = true; syncForm(); };
  mGmail.onclick = () => { regMode = 'gmail'; syncForm(); };
  mGid.onclick = () => { regMode = 'game_id'; syncForm(); };
  syncForm();

  $('#auth-form').onsubmit = async (ev) => {
    ev.preventDefault();
    errEl.classList.add('hidden');
    subBtn.disabled = true;
    const prevTxt = subBtn.textContent;
    subBtn.textContent = isReg ? 'Đang khởi tạo Thế Giới riêng…' : 'Đang đăng nhập & tải tiến trình…';
    try {
      const bundle = isReg
        ? await registerAccount({ mode: regMode, identifier: idIn.value, password: passIn.value, displayName: nameIn.value })
        : await loginAccount({ identifier: idIn.value, password: passIn.value });
      applyAccountData(bundle);
      passIn.value = '';
      $('#auth-screen').classList.add('hidden');
      $('#title').classList.remove('hidden');
      G.state = 'title';
      UI.toast(isReg ? `Chào mừng <b>${bundle.profile.display_name}</b>! Thế Giới riêng (${bundle.world.invite_code}) đã sẵn sàng!` : `Đã khôi phục tiến trình của <b>${bundle.profile.display_name}</b>!`, 'gold');
    } catch (err) {
      errEl.textContent = err.message || 'Đăng nhập thất bại';
      errEl.classList.remove('hidden');
    } finally {
      subBtn.disabled = false;
      subBtn.textContent = prevTxt;
    }
  };
}

function initCoop() {
  coop = createCoopEngine({
    createRemoteMesh: (heroId) => {
      const m = createAnimeHero(heroId);
      scene.add(m.root);
      return m;
    },
    removeRemoteMesh: (m) => { if (m?.root) scene.remove(m.root); },
    animateRemoteMesh: (m, t, dt, st) => animateAnimeHero(m, t, st),
    worldUiRoot: () => $('#world-ui'),
    project,
    toast: (msg, cls) => UI.toast(msg, cls),
    getLocalState: () => {
      const ah = G.party[G.activeIdx];
      return {
        ar: G.ar,
        heroId: ah?.id || 'traveler',
        x: G.p.x, y: G.p.y, z: G.p.z, yaw: G.p.yaw,
        moving: Math.hypot(G.p.vx, G.p.vz) > 0.6,
        sprinting: !!keys.shift, gliding: G.p.gliding,
        atkAnim: G.p.atkAnim, qPoseT: G.p.qPoseT,
        blocking: G.p.blocking && G.p.stunT <= 0,
        stunned: G.p.stunT > 0,
        hp: ah?.hp || 0, maxHp: ah?.maxHp || 1000,
      };
    },
    onMembersChange: () => {
      updateCoopBanner();
      if (UI.getCurPanel?.() === 'coop') UI.renderPanel();
    },
    onPvpModeChange: (enabled, by) => {
      updateCoopBanner();
      if (UI.getCurPanel?.() === 'coop') UI.renderPanel();
      UI.showReaction(enabled ? '⚔ ĐẤU TRƯỜNG PvP ĐÃ BẬT!' : '🕊 ĐÃ TẮT CHẾ ĐỘ PvP', enabled ? '#ff6478' : '#8cf7e0');
      UI.toast(
        enabled
          ? `⚔ <b>${by || 'Chủ phòng'}</b> đã bật <b>Đấu Trường PvP</b>! Dùng <b>Chuột Phải / R</b> để Đỡ Đòn &amp; Parry!`
          : '🕊 Đã tắt chế độ PvP — trở về Co-Op hòa bình.',
        enabled ? 'rare' : 'good'
      );
      SFX.play(enabled ? 'react' : 'ui');
    },
    onIncomingPvpHit: (p) => {
      if (G.state !== 'play') return;
      hurtPlayer(p.dmg, { heavy: p.heavy, pvpFromId: p.fromId, pvpFromName: p.fromName, sx: p.sx, sz: p.sz, kb: p.kb, elType: p.elType });
    },
    onParriedByRival: (p) => {
      if (G.state !== 'play') return;
      applyPlayerStun(1.65, `BỊ ${String(p.byName || 'ĐỐI THỦ').toUpperCase()} PARRY · CHOÁNG!`);
    },
    onRemoteGuardFx: (p) => {
      const col = p.kind === 'parry' ? 0xffe46b : p.kind === 'break' ? 0xff5268 : 0x7ce8ff;
      addHitSpark(p.x, p.y + 1.35, p.z, col, p.kind !== 'block');
      if (p.kind === 'parry') { addDome(p.x, p.y, p.z, 4.6, 0xffe46b, 0.48); SFX.play('parry'); }
      else if (p.kind === 'break') { burst(p.x, p.y + 1.3, p.z, 0xff5268, 22, 9); SFX.play('guardBreak'); }
      else SFX.play('block');
    },
    onPvpKo: (p) => {
      UI.showReaction(`⚔ ${String(p.winnerName || 'Đấu sĩ').toUpperCase()} K.O. ${String(p.loserName || '').toUpperCase()}!`, '#ffe066');
      UI.toast(`🏆 <b>${p.winnerName}</b> hạ K.O. <b>${p.loserName}</b> trong đấu trường PvP!`, 'gold');
      SFX.play('wish5');
    },
    onRemoteSkill: (p) => {
      const def = getHeroDef(p.heroId), elH = ELEMENTS[def.el].hex;
      if (p.kind === 'q') {
        addDome(p.x, p.y, p.z, 11, elH, 0.9);
        addGroundWave(p.x, p.y, p.z, p.yaw, 13, elH, TAU, 0.9);
        burst(p.x, p.y + 1.8, p.z, elH, 32, 10);
      } else {
        addGroundWave(p.x, p.y, p.z, p.yaw, 8.5, elH, TAU, 0.65);
        burst(p.x, p.y + 1.2, p.z, elH, 18, 7);
      }
    },
    onRemoteHit: (p) => {
      const e = G.enemies[p.enemyIdx];
      if (e && !e.dead) addHitSpark(e.x, e.y + 1.3, e.z, p.elType ? ELEMENTS[p.elType].hex : 0xfff0b0, false);
    },
    onChat: (msg, all) => {
      const log = $('#coop-chat-log');
      if (!log) return;
      const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      log.innerHTML = all.slice(-12).map((c) => `<div class="cm"><b>${esc(c.from)}:</b> ${esc(c.text)}</div>`).join('');
      log.scrollTop = log.scrollHeight;
    },
    onKicked: async () => {
      UI.toast('Chủ thế giới đã kết thúc phiên Co-Op. Đang trở về Thế Giới của bạn…', 'rare');
      await returnHomeWorld();
    },
  });
}

try {
  initThree(); initCoop(); bindEvents(); initAuthUI();
  $('#load-fill').style.width = '100%';
  loadMyAccountBundle()
    .then((bundle) => {
      $('#loading').classList.add('hidden');
      if (bundle) {
        applyAccountData(bundle);
        $('#title').classList.remove('hidden');
        G.state = 'title';
      } else {
        $('#auth-screen').classList.remove('hidden');
        G.state = 'auth';
      }
      G.p.y = getWalkHeight(G.p.x, G.p.z);
      requestAnimationFrame(frame);
    })
    .catch((err) => {
      console.warn('Session check fallback:', err);
      $('#loading').classList.add('hidden');
      $('#auth-screen').classList.remove('hidden');
      G.state = 'auth';
      requestAnimationFrame(frame);
    });
} catch (err) {
  console.error(err);
  $('#loading').innerHTML = `<div class="title-box"><div class="logo-text" style="font-size:40px">LỖI WEBGL 3D</div><p>${String(err.message || err)}</p></div>`;
}
