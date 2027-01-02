'use strict';
import { ELEMENTS, HERO_DEFS, ZONES, ITEMS, COOK_RECIPES, ARTIFACT_SLOTS, ART_SETS, ART_SET_DEFS, QUESTS, WEAPON_POOL, SHOP_ITEMS, WEATHER_MODES } from './data.js';
import { BANNERS, executeWish } from './wish.js';
import { $, el, ico, clamp, TAU } from './core.js';
import { WORLD_SIZE, WORLD_HALF, STATUE, CITY, ISLE, CRAG, SNOW, VOID, getHeight, getZone, WATER_Y } from './world.js';
import { SFX } from './audio.js';
import { CLOUD } from './cloud.js';
import { STORY_SAGAS, STORY_ACTS, SIDE_STORIES, getActiveStoryAct, getStoryAlignmentLabel } from './story.js';
import {
  BUILD_PRESETS, CRAFTED_ACTIVE_SKILLS, CRAFTED_PASSIVE_SKILLS, WEAPON_RECIPES, ALCHEMY_RECIPES,
  artifactMainVal, weaponAtkVal, weaponCritVal, getSkillDef, getPassiveDef, computePartyResonances,
} from './craft.js';
import { WORLD_EVENTS, EVENT_MILESTONES, EVENT_SHOP } from './events.js';
import { ABYSS_FLOORS, ABYSS_STAR_MILESTONES, ACHIEVEMENTS, totalAbyssStars, getBlessingDef } from './abyss.js';

export function createUI(api) {
  const { G, getWorld, getHeroDef, switchHero, swapPartySlot, teleportTo, levelUpHero, upgradeTalent, equipWeapon, buyShopItem, claimMail, cookItem, useFood, questProg, saveGame, applyQuality, setClock, recalcHero } = api;
  const $panel = $('#panel'), $dlg = $('#dialog');
  let curPanel = null, charTab = 'stats', bagTab = 'items', craftTab = 'wp', evTab = 'live', abyssTab = 'floors', questTab = 'story', curHeroId = 'traveler';
  let artCraftSet = ART_SETS[0], artCraftSlot = ARTIFACT_SLOTS[0].id;
  let wishTab = 'char1', histPage = 0, revealTimer = null;
  let lastMiniAt = 0, lastTrackerHtml = '', lastAccTxt = '', lastCoordTxt = '', lastHeroName = '';

  function toast(html, cls = '') {
    const t = el('div', 'toast ' + cls, html);
    $('#toasts').appendChild(t);
    setTimeout(() => t.remove(), 3800);
  }
  function showZone(zId) {
    const z = ZONES[zId] || ZONES[0];
    $('#zone-chip').textContent = z.name;
    $('#zb-title').textContent = z.name; $('#zb-sub').textContent = z.sub;
    const b = $('#zone-banner'); b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
  }
  function showReaction(txt, color) {
    const r = $('#react-banner'); r.textContent = txt; r.style.color = color;
    r.classList.remove('show'); void r.offsetWidth; r.classList.add('show');
  }

  function buildPartyBar() {
    const bar = $('#party-bar'); bar.innerHTML = '';
    G.party.forEach((h, i) => {
      if (!h) return;
      const def = getHeroDef(h.id), eCol = ELEMENTS[def.el].color;
      const slot = el('div', 'p-slot' + (i === G.activeIdx ? ' active' : ''),
        `<div class="p-burst hidden" id="pb-${i}">${ico(def.el, 'sm')}</div>` +
        `<div class="p-info"><span class="p-nm">${def.name}</span><div class="p-hp"><i id="php-${i}"></i></div></div>` +
        `<div class="p-av">${ico(def.el, 'sm')}<span class="p-key" style="position:absolute;bottom:-5px;right:-2px;background:#141a28;padding:0 4px;border-radius:99px;border:1px solid ${eCol}">${i + 1}</span></div>`);
      slot.style.setProperty('--ec', eCol);
      slot.onclick = () => { if (G.state === 'play') switchHero(i); };
      bar.appendChild(slot);
    });
  }

  function updateHUD(camYaw) {
    if (!G.party.length) return;
    const ah = G.party[G.activeIdx], def = getHeroDef(ah.id), elD = ELEMENTS[def.el];
    $('#ar-val').textContent = G.ar;
    $('#ar-fill').style.width = `${clamp(G.arXp / (180 + G.ar * 60), 0, 1) * 100}%`;
    const cpEl = $('#cp-val'), wlEl = $('#wl-val');
    if (cpEl) cpEl.textContent = `${G.power?.cp || 480}`;
    if (wlEl) wlEl.textContent = `WL ${G.power?.wl || 0} · Quái +${G.power?.scaleLvlAdd || 0} Cấp`;
    $('#val-primo').textContent = G.primo;
    $('#val-mora').textContent = G.mora;
    $('#val-orbs').textContent = `${G.orbsTaken}/${getWorld().windOrbs.length}`;
    const shTxt = G.shieldHp > 0 ? ` · 🛡${Math.ceil(G.shieldHp)}` : '';
    const hNameTxt = `Cấp ${ah.lvl} · ${def.name} (${elD.name})${shTxt}`;
    if (hNameTxt !== lastHeroName) { lastHeroName = hNameTxt; $('#hero-name').textContent = hNameTxt; }
    $('#hero-hp').style.width = `${clamp(ah.hp / ah.maxHp, 0, 1) * 100}%`;
    $('#hero-sh').style.width = `${clamp(G.shieldHp / ah.maxHp, 0, 1) * 100}%`;
    $('#hero-hp-txt').textContent = `${Math.ceil(ah.hp)} / ${Math.ceil(ah.maxHp)}`;

    $('#ico-e').innerHTML = `<use href="#i-${def.el}"/>`;
    $('#ico-q').innerHTML = `<use href="#i-${def.el}"/>`;
    const btnQ = $('#btn-q'); btnQ.style.setProperty('--qcol', elD.color);
    const eMax = Math.max(def.eCd, def.eHoldCd);
    const eCd = Math.max(0, ah.eCd), qCd = Math.max(0, ah.qCd);
    $('#cd-e').style.height = `${clamp(eCd / eMax, 0, 1) * 100}%`;
    $('#txt-e').textContent = eCd > 0 ? eCd.toFixed(1) : '';
    const qReady = qCd <= 0 && ah.energy >= def.qCost;
    btnQ.classList.toggle('ready', qReady);
    $('#cd-q').style.height = qReady ? '0%' : `${clamp(1 - ah.energy / def.qCost, 0, 1) * 100}%`;
    $('#txt-q').textContent = qCd > 0 ? qCd.toFixed(1) : '';
    const btnV = $('#btn-v');
    if (btnV) {
      const skId = G.skills?.active;
      const skDef = skId ? getSkillDef(skId) : null;
      const vCd = Math.max(0, G.skills?.activeCd || 0);
      btnV.classList.toggle('empty', !skDef);
      btnV.classList.toggle('ready', !!(skDef && vCd <= 0));
      $('#ico-v').innerHTML = `<use href="#i-${skDef ? skDef.el : 'forge'}"/>`;
      $('#cd-v').style.height = skDef ? `${clamp(vCd / skDef.cd, 0, 1) * 100}%` : '0%';
      $('#txt-v').textContent = vCd > 0 ? vCd.toFixed(1) : '';
    }
    const evBan = $('#event-banner'), evTxt = $('#ev-ban-txt');
    if (evBan && evTxt) {
      const ev = api.getLiveEvent?.();
      if (ev && G.state === 'play') {
        evBan.classList.remove('hidden');
        evTxt.textContent = ev.bannerText;
      } else evBan.classList.add('hidden');
    }

    const slots = document.querySelectorAll('.p-slot');
    G.party.forEach((h, i) => {
      const s = slots[i]; if (!s || !h) return;
      s.classList.toggle('active', i === G.activeIdx);
      const hpBar = $(`#php-${i}`); if (hpBar) hpBar.style.width = `${clamp(h.hp / h.maxHp, 0, 1) * 100}%`;
      const b = $(`#pb-${i}`); if (b) b.classList.toggle('hidden', !(h.energy >= getHeroDef(h.id).qCost && h.qCd <= 0 && h.hp > 0));
    });

    const pr = $('#prompt');
    if (G.state === 'play' && G.interact) { pr.classList.remove('hidden'); $('#prompt-txt').textContent = G.interact.label; }
    else pr.classList.add('hidden');

    const bb = $('#bossbar');
    const activeBoss = (G.enemies || []).find((e) => !e.dead && (!G.abyssRun ? !e.abyssId : !!e.abyssId) && (e.type === 'boss' || e.type === 'event_overlord' || e.type === 'abyss_sovereign') && Math.hypot(G.p.x - e.x, G.p.z - e.z) < 58);
    if (activeBoss) {
      bb.classList.remove('hidden');
      $('#bname-txt').textContent = activeBoss.name.toUpperCase();
      $('#boss-hp').style.width = `${clamp(activeBoss.hp / activeBoss.maxHp, 0, 1) * 100}%`;
      const bpEl = $('#boss-poise');
      if (bpEl) bpEl.style.width = `${activeBoss.stunT > 0 ? 100 : clamp(activeBoss.poise || 0, 0, 100)}%`;
      $('#boss-auras').textContent = activeBoss.aura ? ELEMENTS[activeBoss.aura].badge : '';
      const phLbl = activeBoss.stunT > 0 ? '💫 CHOÁNG [X]!' : `Giai đoạn ${activeBoss.phase || 1}/3${activeBoss.phase >= 3 ? ' CUỒNG NỘ' : ''}`;
      $('#boss-sub').textContent = `Cấp ${activeBoss.lvl} · ${phLbl} · ${Math.ceil(activeBoss.hp)} / ${Math.ceil(activeBoss.maxHp)}`;
    } else bb.classList.add('hidden');

    // Live DPS & Peak Hit, Finisher Prompt, Intro Ready, Weather, Resonances, Mount, Abyss Banner
    const dpsChip = $('#dps-chip');
    if (dpsChip) {
      const showDps = G.state === 'play' && (G.t - (G.dpsLastHitAt || -99) < 4.5);
      dpsChip.classList.toggle('hidden', !showDps);
      if (showDps) {
        const dv = $('#dps-val'), mv = $('#maxhit-val');
        if (dv) dv.textContent = (api.getDps?.() || 0).toLocaleString('vi-VN');
        if (mv) mv.textContent = (G.stats?.maxHit || 0).toLocaleString('vi-VN');
      }
    }
    const finChip = $('#finisher-chip');
    if (finChip) finChip.classList.toggle('hidden', !(G.state === 'play' && api.getFinisherTarget?.()));
    const introChip = $('#intro-chip');
    if (introChip) {
      const nearMob = G.state === 'play' && G.enemies.some((e) => !e.dead && !e.dummy && (!G.abyssRun ? !e.abyssId : !!e.abyssId) && Math.hypot(e.x - G.p.x, e.z - G.p.z) < 18);
      introChip.classList.toggle('hidden', !(nearMob && (G.introCharge || 0) >= 100 && G.party.length > 1));
    }
    const wxChip = $('#weather-chip');
    if (wxChip) {
      const wi = WEATHER_MODES[G.weather] || WEATHER_MODES.clear;
      wxChip.textContent = `${wi.icon} ${wi.name}`;
    }
    const resoChip = $('#reso-chip');
    if (resoChip) {
      const resos = computePartyResonances(G);
      if (resos.length) {
        resoChip.classList.remove('hidden');
        resoChip.textContent = `✦ ${resos.map((r) => r.name.replace(' Cộng Hưởng', '')).join(' · ')}`;
        resoChip.title = resos.map((r) => `${r.name}: ${r.desc}`).join('\n');
      } else resoChip.classList.add('hidden');
    }
    const mBtn = $('#btn-mount');
    if (mBtn) mBtn.classList.toggle('on', !!G.mountOn);
    const abBan = $('#abyss-banner');
    if (abBan) {
      const run = api.getAbyssRun?.();
      if (run && G.state === 'play') {
        abBan.classList.remove('hidden');
        const mm = Math.floor(Math.max(0, run.timer) / 60), ss = Math.floor(Math.max(0, run.timer) % 60).toString().padStart(2, '0');
        const stNow = run.mode === 'floor' ? (run.elapsed <= run.def.time3 ? '★★★' : run.elapsed <= run.def.time2 ? '★★' : '★') : `Kỷ lục: ${G.abyss?.endlessBest || 0}`;
        const abTxt = $('#ab-ban-txt'), abBl = $('#ab-ban-bless');
        if (abTxt) abTxt.textContent = run.mode === 'endless' ? `🌀 Tháp Vô Tận Đợt ${run.waveNum} · ${stNow} · ${mm}:${ss}` : `🌀 La Hoàn Tầng ${run.floor} · Đợt ${run.waveIdx + 1}/${run.def.waves.length} · ${stNow} · ${mm}:${ss}`;
        if (abBl) abBl.textContent = (run.blessings || []).map((bid) => getBlessingDef(bid)?.name || '').filter(Boolean).join(' · ');
      } else abBan.classList.add('hidden');
    }

    const act = getActiveStoryAct(G.story);
    let trHtml = '';
    if (act) {
      const distM = Math.round(Math.hypot(G.p.x - act.target.x, G.p.z - act.target.z));
      const progLine = act.progressText ? `<div style="color:#ffd878;font-size:10.5px;margin-top:2px">✦ ${act.progressText(G, getWorld())}</div>` : '';
      trHtml = `<div class="tq">📖 ${act.chapter} (${act.act}/18): ${act.title}</div><div>${act.objective}</div>${progLine}<div style="color:#8cf7e0;font-weight:700;margin-top:2px">📍 ${act.target.label} · cách ${distM}m</div>`;
    } else {
      const q = QUESTS.find((qq) => !G.qDone[qq.id]);
      if (q) trHtml = `<div class="tq">${q.name}</div><div>${questProg(q.id)}/${q.goal} · ${q.hint}</div>`;
      else trHtml = `<div class="tq ok">🏆 Đã hoàn thành toàn bộ 18 Chương Sử Thi!</div><div>Chinh phục WL 9, Sự Kiện [T] &amp; Đấu Trường PvP (F2).</div>`;
    }
    if (trHtml !== lastTrackerHtml) { lastTrackerHtml = trHtml; $('#tracker').innerHTML = trHtml; }
    const ac = $('#account-chip');
    if (ac && CLOUD.profile) {
      const st = CLOUD.saving ? '☁ Đang lưu…' : '☁ Đã lưu Cloud';
      const role = CLOUD.isGuest ? `Khách tại ${CLOUD.activeWorld?.world_name || 'Thế Giới bạn'}` : `UID ${CLOUD.profile.world_uid} · Mã ${CLOUD.profile.invite_code}`;
      const acTxt = `${role} · ${st}`;
      if (acTxt !== lastAccTxt) { lastAccTxt = acTxt; ac.textContent = acTxt; }
    }
    const cs = api.getChunkStats ? api.getChunkStats() : { totalLoaded: 25 };
    const cc = $('#coord-chip');
    const ccTxt = `${Math.round(G.p.x)}m, ${Math.round(G.p.z)}m · ${cs.totalLoaded} chunk`;
    if (cc && ccTxt !== lastCoordTxt) { lastCoordTxt = ccTxt; cc.textContent = ccTxt; }
    const cmb = $('#combo-chip');
    if (cmb) {
      if (G.combo >= 2 && G.comboT > 0) {
        cmb.classList.remove('hidden');
        const [rk, rcol] = G.combo >= 30 ? ['SSS', '#ff6492'] : G.combo >= 20 ? ['SS', '#ff9642'] : G.combo >= 12 ? ['S', '#ffe066'] : G.combo >= 7 ? ['A', '#9c8cff'] : G.combo >= 4 ? ['B', '#6ee8ff'] : ['C', '#9cf5a4'];
        const rkEl = $('#combo-rank'); if (rkEl) { rkEl.textContent = rk; rkEl.style.color = rcol; }
        cmb.querySelector('b').textContent = `×${G.combo}`;
        cmb.querySelector('span').textContent = `COMBO · +${Math.min(40, G.combo * 2)}% ST`;
      } else cmb.classList.add('hidden');
    }
    const cnt = $('#counter-chip');
    if (cnt) cnt.classList.toggle('hidden', !(G.counterBoostT > 0 && G.state === 'play'));
    const grd = $('#guard-chip'), blkBtn = $('#btn-blk');
    if (grd) grd.classList.toggle('hidden', !(G.p.blocking && G.p.stunT <= 0 && G.state === 'play'));
    if (blkBtn) blkBtn.classList.toggle('on', !!(G.p.blocking && G.p.stunT <= 0));
    const stn = $('#stun-chip'), stnSec = $('#stun-sec');
    if (stn) {
      const showSt = G.p.stunT > 0 && G.state === 'play';
      stn.classList.toggle('hidden', !showSt);
      if (showSt && stnSec) stnSec.textContent = `${G.p.stunT.toFixed(1)}s`;
    }
    const gt = api.getGuideTarget?.();
    document.querySelectorAll('#tr-tools button[data-panel]').forEach((b) => {
      b.classList.toggle('hint-pulse', !!(G.guideOn && gt?.panelHint && b.dataset.panel === gt.panelHint));
    });
    const gTog = $('#btn-guide-toggle');
    if (gTog) {
      gTog.classList.toggle('on', !!G.guideOn);
      gTog.textContent = G.guideOn ? '🧭 Đang bật' : '🧭 Đã tắt';
    }
    drawMinimap(camYaw);
  }

  function drawMinimap(camYaw) {
    const now = performance.now();
    if (now - lastMiniAt < 100) { $('#mini-arrow').style.transform = `translate(-50%,-60%) rotate(${-G.p.yaw + Math.PI}rad)`; return; }
    lastMiniAt = now;
    const wld = getWorld(); if (!wld) return;
    const cv = $('#mini'), g = cv.getContext('2d'), w = cv.width, h = cv.height;
    g.clearRect(0, 0, w, h);
    const scale = 1.45, spanM = WORLD_SIZE / (wld.mapRes * scale / w);
    const outside = Math.max(Math.abs(G.p.x), Math.abs(G.p.z)) > 118;
    if (outside) {
      // Live infinite minimap rendering procedural biomes beyond the core map!
      const step = 4, cells = w / step;
      for (let py = 0; py < cells; py++) for (let px = 0; px < cells; px++) {
        const wx = G.p.x + ((px + 0.5) / cells - 0.5) * spanM;
        const wz = G.p.z + ((py + 0.5) / cells - 0.5) * spanM;
        const hh = getHeight(wx, wz), zn = getZone(wx, wz);
        let c = '#6fc76b';
        if (hh < WATER_Y) c = '#359bd6';
        else if (zn === 9 || zn === 4 || hh > 16) c = '#e6f2fa';
        else if (zn === 7 || zn === 3) c = '#dea962';
        else if (zn === 8) c = '#f2b8cf';
        else if (hh < WATER_Y + 0.95) c = '#f0dfa6';
        g.fillStyle = c; g.fillRect(px * step, py * step, step, step);
      }
    } else {
      const cx = ((G.p.x + WORLD_HALF) / WORLD_SIZE) * wld.mapRes, cz = ((G.p.z + WORLD_HALF) / WORLD_SIZE) * wld.mapRes, view = w / scale;
      g.drawImage(wld.mapCanvas, cx - view / 2, cz - view / 2, view, view, 0, 0, w, h);
      g.drawImage(wld.mapFog, cx - view / 2, cz - view / 2, view, view, 0, 0, w, h);
    }
    const toPx = (wx, wz) => [((wx - G.p.x) / WORLD_SIZE) * wld.mapRes * scale + w / 2, ((wz - G.p.z) / WORLD_SIZE) * wld.mapRes * scale + h / 2];
    wld.waypoints.forEach((wp) => { const [px, py] = toPx(wp.x, wp.z); if (Math.hypot(px - w / 2, py - h / 2) > w * 0.48) return; g.fillStyle = wp.unlocked ? '#62f0ff' : '#ff6b6b'; g.beginPath(); g.arc(px, py, 4.2, 0, TAU); g.fill(); });
    wld.windOrbs.forEach((o) => { if (o.taken) return; const [px, py] = toPx(o.x, o.z); if (Math.hypot(px - w / 2, py - h / 2) > w * 0.48) return; g.fillStyle = '#92ffe8'; g.beginPath(); g.moveTo(px, py - 4); g.lineTo(px + 3, py); g.lineTo(px, py + 4); g.lineTo(px - 3, py); g.closePath(); g.fill(); });
    (api.getLeyLines ? api.getLeyLines() : []).forEach((l) => { if (l.done) return; const [px, py] = toPx(l.x, l.z); if (Math.hypot(px - w / 2, py - h / 2) > w * 0.48) return; g.fillStyle = l.isGold ? '#ffd65c' : '#5cc8ff'; g.beginPath(); g.arc(px, py, 4.5, 0, TAU); g.fill(); });
    (wld.seelies || []).forEach((s) => { if (s.done) return; const [px, py] = toPx(s.x, s.z); if (Math.hypot(px - w / 2, py - h / 2) > w * 0.48) return; g.fillStyle = '#6efce8'; g.beginPath(); g.arc(px, py, 3.6, 0, TAU); g.fill(); });
    const [sx, sy] = toPx(STATUE.x, STATUE.z); if (Math.hypot(sx - w / 2, sy - h / 2) < w * 0.48) { g.strokeStyle = '#62ffe0'; g.lineWidth = 2; g.beginPath(); g.arc(sx, sy, 6, 0, TAU); g.stroke(); }
    // Tia sáng dẫn đường & ghim kim cương vàng mục tiêu nhiệm vụ ngay trên Minimap!
    const gt = api.getGuideTarget?.();
    if (gt && G.guideOn) {
      const [gx0, gy0] = toPx(gt.x, gt.z);
      const dx = gx0 - w / 2, dy = gy0 - h / 2, d = Math.hypot(dx, dy);
      const maxR = w * 0.44;
      const gx = d > maxR ? w / 2 + (dx / d) * maxR : gx0;
      const gy = d > maxR ? h / 2 + (dy / d) * maxR : gy0;
      g.save();
      g.strokeStyle = 'rgba(255,224,102,0.85)'; g.lineWidth = 2.2; g.setLineDash([4, 4]);
      g.beginPath(); g.moveTo(w / 2, h / 2); g.lineTo(gx, gy); g.stroke();
      g.setLineDash([]);
      g.fillStyle = '#ffe066'; g.strokeStyle = '#141c2c'; g.lineWidth = 1.6;
      g.beginPath(); g.moveTo(gx, gy - 6); g.lineTo(gx + 5, gy); g.lineTo(gx, gy + 6); g.lineTo(gx - 5, gy); g.closePath();
      g.fill(); g.stroke();
      g.restore();
    }
    $('#mini-arrow').style.transform = `translate(-50%,-60%) rotate(${-G.p.yaw + Math.PI}rad)`;
    void camYaw;
  }

  function dialog(name, text, choices = []) {
    G.state = 'dialog'; if (api.onPausePlay) api.onPausePlay(); $('#d-name').textContent = name; $('#d-text').textContent = text;
    const box = $('#d-choices'); box.innerHTML = '';
    choices.forEach((c) => { const b = el('button', '', c.label); b.onclick = () => { SFX.play('ui'); if (c.fn) c.fn(); else closeDialog(); }; box.appendChild(b); });
    $dlg.classList.remove('hidden');
  }
  function closeDialog() { $dlg.classList.add('hidden'); if (G.state === 'dialog') { G.state = 'play'; if (api.onResumePlay) api.onResumePlay(); } }
  function openPanel(name) {
    if (G.state === 'dialog') closeDialog();
    if (name === 'char' && !G.roster.some((h) => h.id === curHeroId)) curHeroId = G.party[G.activeIdx].id;
    curPanel = name; G.state = 'panel'; if (api.onPausePlay) api.onPausePlay(); $panel.classList.remove('hidden'); SFX.play('ui'); renderPanel();
  }
  function closePanel() { curPanel = null; $panel.classList.add('hidden'); if (G.state === 'panel') { G.state = 'play'; if (api.onResumePlay) api.onResumePlay(); } }
  function togglePanel(name) { if (curPanel === name) closePanel(); else openPanel(name); }
  const head = (icon, title) => `<h2><span style="display:flex;align-items:center;gap:10px">${ico(icon)}${title}</span><button class="close" data-close="1">${ico('close', 'sm')}</button></h2>`;

  function renderPanel() {
    if (curPanel === 'char') renderChar();
    else if (curPanel === 'party') renderPartySetup();
    else if (curPanel === 'bag') renderBag();
    else if (curPanel === 'quest') renderQuest();
    else if (curPanel === 'map') renderMap();
    else if (curPanel === 'wish') renderWish();
    else if (curPanel === 'cook') renderCook();
    else if (curPanel === 'craft') renderCraft();
    else if (curPanel === 'events') renderEvents();
    else if (curPanel === 'abyss') renderAbyss();
    else if (curPanel === 'coop') renderCoop();
    else if (curPanel === 'pause') renderPause();
    else if (curPanel === 'help') renderHelp();
    const cb = $panel.querySelector('[data-close]'); if (cb) cb.onclick = closePanel;
  }

  /* ----- Thiết lập Đội Hình 4 / 8 Nhân Vật (Phím L) ----- */
  function renderPartySetup() {
    const activeIds = G.party.map((h) => h.id);
    const curHtml = G.party.map((h, slotIdx) => {
      const def = getHeroDef(h.id), elD = ELEMENTS[def.el];
      return `<div class="item-card" style="border-color:${elD.color}"><b style="color:${elD.color}">Vị trí ${slotIdx + 1}: ${def.name} (${def.star}★)</b><div style="font-size:11.5px;color:#d6e0f5">${elD.name} · Cấp ${h.lvl} · C${h.constel}</div></div>`;
    }).join('');
    const rosterHtml = G.roster.map((h) => {
      const def = getHeroDef(h.id), elD = ELEMENTS[def.el], inIdx = activeIds.indexOf(h.id);
      return `<div class="item-card" style="border-color:${inIdx >= 0 ? '#ffe07a' : elD.color}">
        <b style="color:${elD.color}">${ico(def.el, 'sm')} ${def.name} (${def.star}★)</b>
        <div style="font-size:11px;color:#cfd9f0">Cấp ${h.lvl} · C${h.constel} · ${def.title}</div>
        <div style="display:flex;gap:4px;flex-wrap:wrap;margin-top:4px">${[0, 1, 2, 3].map((s) => `<button class="btn-gold" style="padding:4px 8px;font-size:11px" data-sw="${h.id}:${s}" ${inIdx === s ? 'disabled' : ''}>Vào #${s + 1}</button>`).join('')}</div>
      </div>`;
    }).join('');
    const resos = computePartyResonances(G);
    const resoHtml = resos.length
      ? resos.map((r) => `<span class="build-pill" style="border-color:${r.color};color:${r.color}">✦ ${r.name}: ${r.desc}</span>`).join(' ')
      : '<span style="font-size:11.5px;color:#aebcd6">Xếp 2 tướng cùng hệ hoặc 4 tướng 4 hệ khác nhau để kích hoạt Cộng Hưởng Đội Hình!</span>';
    $panel.innerHTML = `<div class="win">${head('team', `Thiết Lập Đội Hình (${G.roster.length}/8 Nhân vật đã mở)`)}
      <div style="font-size:12px;color:var(--gold2);margin-bottom:6px">Đội hình đang xuất trận (phím 1–4):</div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px">${resoHtml}</div>
      <div class="item-grid" style="margin-bottom:14px">${curHtml}</div>
      <div style="font-size:12px;color:#b8e6ff;margin-bottom:8px">Hoàn thành Cốt Truyện (Chương I–III) để chiêu mộ Diễm Ly, Băng Dao, Lôi Vân &amp; quay Cầu Nguyện F3 để mở thêm Hải Lam 5★, Nham Quân 5★, Thảo Miên 4★, Phong Vũ 4★!</div>
      <div class="item-grid">${rosterHtml}</div></div>`;
    $panel.querySelectorAll('[data-sw]').forEach((b) => (b.onclick = () => {
      const [id, sl] = b.dataset.sw.split(':'); swapPartySlot(+sl, id); renderPartySetup();
    }));
  }

  /* ----- Nhân Vật, Lối Build, Thiên Phú 1–15, Vũ Khí, Thánh Di Vật & Kỹ Năng Chế Tạo (Phím C) ----- */
  function renderChar() {
    const h = G.roster.find((x) => x.id === curHeroId) || G.party[G.activeIdx];
    const def = getHeroDef(h.id), elD = ELEMENTS[def.el];
    if (!h.talents) h.talents = { na: 1, e: 1, q: 1 };
    if (!h.loadouts) h.loadouts = [null, null, null];
    const tabs = G.roster.map((rh) => { const rd = getHeroDef(rh.id); return `<button data-hc="${rh.id}" class="${rh.id === h.id ? 'on' : ''}">${ico(rd.el, 'sm')}${rd.name}</button>`; }).join('');
    const subTabs = `<div class="tabs">
      <button data-ct="stats" class="${charTab === 'stats' ? 'on' : ''}">Thuộc tính &amp; Build</button>
      <button data-ct="tal" class="${charTab === 'tal' ? 'on' : ''}">Nâng Kỹ Năng (1–15)</button>
      <button data-ct="cskill" class="${charTab === 'cskill' ? 'on' : ''}">Kỹ Năng Chế [V]</button>
      <button data-ct="wp" class="${charTab === 'wp' ? 'on' : ''}">Vũ Khí</button>
      <button data-ct="art" class="${charTab === 'art' ? 'on' : ''}">Thánh Di Vật (5 Ô)</button>
      <button data-ct="con" class="${charTab === 'con' ? 'on' : ''}">Cung Mệnh (${h.constel}/6)</button></div>`;
    let body = '';
    if (charTab === 'stats') {
      const cost = 600 + h.lvl * 220;
      const setBadges = (h.activeSets || []).length
        ? h.activeSets.map((s) => `<span class="build-pill" style="border-color:${ART_SET_DEFS[s.name]?.color || '#ffe066'};color:${ART_SET_DEFS[s.name]?.color || '#ffe066'}">✦ ${s.name} (${s.count}/4)</span>`).join(' ')
        : '<span style="font-size:11.5px;color:#9eb0d0">Chưa kích hoạt Bộ 2/4 món — mở Lò Rèn [K] chế Thánh Di Vật theo Bộ!</span>';
      const loadoutHtml = [0, 1, 2].map((idx) => {
        const lo = h.loadouts[idx];
        return `<div style="display:flex;align-items:center;justify-content:space-between;gap:6px;padding:5px 8px;border-radius:8px;background:rgba(255,255,255,.05);font-size:11.5px">
          <span><b>Loadout #${idx + 1}:</b> ${lo ? lo.label : 'Trống'}</span>
          <div style="display:flex;gap:4px">
            <button class="btn-gold" style="padding:3px 8px;font-size:10.5px" data-losave="${idx}">Lưu</button>
            ${lo ? `<button class="btn-gold" style="padding:3px 8px;font-size:10.5px;background:#8cf7e0;color:#05241c" data-loload="${idx}">Nạp</button>` : ''}
          </div>
        </div>`;
      }).join('');
      const presetHtml = BUILD_PRESETS.map((bp) => `<div class="item-card" style="border-color:${bp.color}">
        <b style="color:${bp.color}">${bp.name}</b>
        <div style="font-size:11px;color:#dce6f8">${bp.desc}</div>
        <div style="font-size:10.5px;color:#ffd878">Bộ TDV: <b>${bp.set}</b> · Kỹ năng: ${getSkillDef(bp.recSkill)?.name || '—'}</div>
        <button class="btn-gold" style="padding:4px 9px;font-size:11px;margin-top:3px" data-applybuild="${bp.id}">Tự Trang Bị Lối Build</button>
      </div>`).join('');
      body = `<div class="char-grid">
        <div class="char-card" style="border-color:${elD.color}">
          <div style="font-size:23px;font-family:var(--f-display);color:${elD.color};font-weight:700">${def.name} · ${'★'.repeat(def.star)}</div>
          <div style="font-size:12px;color:#cdd6ec;margin-bottom:8px">Cấp ${h.lvl} · Lực Chiến: <b style="color:#ffe47a">${h.cp || 480} CP</b> · C${h.constel}</div>
          <div class="stat-row"><span>HP Tối đa</span><b>${Math.ceil(h.maxHp)}</b></div>
          <div class="stat-row"><span>Tấn công (ATK)</span><b>${Math.round(h.atk)}</b></div>
          <div class="stat-row"><span>Phòng ngự (DEF)</span><b>${Math.round(h.def)}</b></div>
          <div class="stat-row"><span>Bạo kích / ST Bạo</span><b>${Math.round(h.crit * 100)}% / +${Math.round((h.critDmg || 0.65) * 100)}%</b></div>
          <div class="stat-row"><span>Tinh Thông (EM) / Nạp (ER)</span><b>${h.em || 0} / ${Math.round((h.er || 1) * 100)}%</b></div>
          <div class="stat-row"><span>Hút Máu / Đỡ Giảm ST</span><b>${Math.round((h.lifesteal || 0) * 100)}% / ${Math.round((h.blockMitigation || 0.78) * 100)}%</b></div>
          <div class="stat-row"><span>Vũ khí</span><b>${h.weapon.name} (${h.weapon.star}★ · C.${h.weapon.lvl || 1} · R${h.weapon.refine || 1})</b></div>
          <div style="margin-top:8px;display:flex;gap:6px;flex-wrap:wrap">${setBadges}</div>
          <div style="margin-top:10px;display:flex;gap:7px;flex-wrap:wrap">
            <button class="btn-gold" id="btn-lvlup" ${G.mora < cost || h.lvl >= 90 ? 'disabled' : ''}>Tăng cấp (${cost} Mora)</button>
            <button class="btn-gold" id="btn-goparty">Đổi đội (L)</button>
            <button class="btn-gold" id="btn-gocraft" style="background:#ffbc6b">⚒ Mở Lò Rèn (K)</button>
          </div>
        </div>
        <div class="char-card" style="display:flex;flex-direction:column;gap:8px">
          <div style="font-weight:700;color:var(--gold2)">💾 Lưu / Chuyển Nhanh Bộ Đồ (Build Loadouts)</div>
          ${loadoutHtml}
          <div style="font-weight:700;color:#8cf7e0;margin-top:4px">🌍 Quy Luật Sức Mạnh Thế Giới (Scale Quái)</div>
          <div style="font-size:11.5px;color:#dce6f8;line-height:1.5">
            Tổng Lực Chiến đội: <b style="color:#ffe47a">${G.power?.cp || 480} CP</b> · Cấp Thế Giới: <b style="color:#7ef7cc">WL ${G.power?.wl || 0}</b><br>
            Quái trong map của bạn đang tự tăng <b style="color:#ff9482">+${G.power?.scaleLvlAdd || 0} cấp</b> (HP ×${(G.power?.hpMult || 1).toFixed(2)}, Thưởng Mora ×${(G.power?.rewardMult || 1).toFixed(2)}) tỉ lệ thuận với sức mạnh của bạn!
          </div>
        </div>
      </div>
      <div style="font-size:12.5px;font-weight:700;color:var(--gold2);margin:12px 0 7px">🎯 6 LỐI BUILD ĐỒ CHUYÊN SÂU (KÍCH HOẠT TỪ BỘ THÁNH DI VẬT + KỸ NĂNG CHẾ TẠO)</div>
      <div class="item-grid">${presetHtml}</div>`;
    } else if (charTab === 'tal') {
      const tDefs = [
        { k: 'na', name: `Đánh thường / Trọng kích · ${def.chargedName}`, step: 11 },
        { k: 'e', name: `Kỹ năng Nguyên tố [E] · ${def.eTapName} / ${def.eHoldName}`, step: 13 },
        { k: 'q', name: `Kỹ năng Nộ [Q] · ${def.qName}`, step: 15 },
      ];
      const books = G.bag.talent_book || 0, cores = G.bag.boss_core || 0;
      body = `<div style="font-size:12px;color:#b8e6ff;margin-bottom:10px">Sách Thiên Phú đang có: <b style="color:#9cf7a4">${books}</b> · Lõi Cổ Long: <b style="color:#ff7098">${cores}</b> · Đạt mốc <b>Cấp 6 / 10 / 15</b> giảm hồi chiêu kỹ năng!</div>` +
        tDefs.map((t) => {
          const lv = h.talents[t.k] || 1;
          const moraCost = 700 + lv * 500;
          const bookNeed = lv >= 3 ? Math.floor((lv - 1) / 2) : 0;
          const coreNeed = lv >= 9 ? 1 : 0;
          const ok = G.mora >= moraCost && books >= bookNeed && cores >= coreNeed && lv < 15;
          const cdBonus = lv >= 15 ? ' · CD -20%' : lv >= 10 ? ' · CD -14%' : lv >= 6 ? ' · CD -8%' : '';
          const matTxt = [moraCost + ' Mora', bookNeed ? `${bookNeed} Sách TP` : '', coreNeed ? `${coreNeed} Lõi Boss` : ''].filter(Boolean).join(' + ');
          return `<div class="talent-row"><div><b style="color:var(--gold2)">${t.name}</b><div style="font-size:11.5px;color:#b8e6ff">Cấp ${lv}/15 · ST +${(lv - 1) * t.step}%${cdBonus}</div><div style="font-size:10.5px;color:#cfd9f0">Cần: ${matTxt}</div></div><button class="btn-gold" data-tup="${t.k}" ${ok ? '' : 'disabled'}>${lv >= 15 ? 'Tối đa' : 'Nâng Cấp'}</button></div>`;
        }).join('');
    } else if (charTab === 'cskill') {
      const owned = G.skills?.owned || [], lvs = G.skills?.levels || {};
      const actOwned = CRAFTED_ACTIVE_SKILLS.filter((s) => owned.includes(s.id));
      const pasOwned = CRAFTED_PASSIVE_SKILLS.filter((p) => owned.includes(p.id));
      const actHtml = actOwned.length ? actOwned.map((s) => {
        const lv = lvs[s.id] || 1, eq = G.skills.active === s.id;
        const mCost = 900 + lv * 650, scNeed = lv >= 3 ? 1 : 0;
        const canUp = G.mora >= mCost && (G.bag.skill_scroll || 0) >= scNeed && lv < 10;
        return `<div class="item-card" style="border-color:${eq ? '#ffe066' : ELEMENTS[s.el].color}">
          <b style="color:${ELEMENTS[s.el].color}">${ico(s.el, 'sm')} ${s.name} (C.${lv}/10)</b>
          <div style="font-size:11px;color:#dce6f8">${s.desc}</div>
          <div style="font-size:10.5px;color:#ffd878">Hệ số: ${Math.round((s.baseMult + (lv - 1) * s.perLv) * 100)}% ATK · CD ${s.cd}s</div>
          <div style="display:flex;gap:5px;margin-top:4px;flex-wrap:wrap">
            <button class="btn-gold" style="padding:4px 9px;font-size:11px" data-eqsk="${s.id}" ${eq ? 'disabled' : ''}>${eq ? 'Đang gắn [V]' : 'Gắn vào [V]'}</button>
            <button class="btn-gold" style="padding:4px 9px;font-size:11px;background:#8cf7e0;color:#05241c" data-upsk="${s.id}" ${canUp ? '' : 'disabled'}>${lv >= 10 ? 'MAX' : `Nâng (${mCost}M${scNeed ? '+1 Bí Kíp' : ''})`}</button>
          </div>
        </div>`;
      }).join('') : '<div style="font-size:12px;color:#b8c8e8">Bạn chưa chế tạo Kỹ Năng Chủ Động [V] nào! Mở <b>Lò Rèn [K] -> Chế Tạo Kỹ Năng</b> để tự tạo chiêu thức mới!</div>';
      const pasHtml = pasOwned.length ? pasOwned.map((p) => {
        const lv = lvs[p.id] || 1, eq = (G.skills.passives || []).includes(p.id);
        const mCost = 850 + lv * 550, scNeed = lv >= 3 ? 1 : 0;
        const canUp = G.mora >= mCost && (G.bag.skill_scroll || 0) >= scNeed && lv < 10;
        return `<div class="item-card" style="border-color:${eq ? '#ffe066' : p.color}">
          <b style="color:${p.color}">✦ ${p.name} (C.${lv}/10)</b>
          <div style="font-size:11px;color:#dce6f8">${p.desc(lv)}</div>
          <div style="display:flex;gap:5px;margin-top:4px;flex-wrap:wrap">
            <button class="btn-gold" style="padding:4px 9px;font-size:11px" data-togpas="${p.id}">${eq ? 'Tháo Nội Tại' : 'Gắn Nội Tại'}</button>
            <button class="btn-gold" style="padding:4px 9px;font-size:11px;background:#8cf7e0;color:#05241c" data-upsk="${p.id}" ${canUp ? '' : 'disabled'}>${lv >= 10 ? 'MAX' : `Nâng (${mCost}M${scNeed ? '+1 Bí Kíp' : ''})`}</button>
          </div>
        </div>`;
      }).join('') : '<div style="font-size:12px;color:#b8c8e8">Chưa có Kỹ Năng Nội Tại nào — hãy chế tạo trong <b>Lò Rèn [K]</b>!</div>';
      body = `<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;flex-wrap:wrap;gap:8px">
        <span style="font-size:12px;color:#ffe48c">Ô Chủ Động [V]: <b>${getSkillDef(G.skills?.active)?.name || 'Chưa gắn'}</b> · Nội Tại (${(G.skills?.passives || []).length}/2)</span>
        <button class="btn-gold" id="btn-gocraft-sk" style="padding:5px 11px;font-size:11.5px">✨ Tới Lò Chế Kỹ Năng [K]</button>
      </div>
      <div style="font-size:12px;font-weight:700;color:#9cf7ff;margin-bottom:6px">KỸ NĂNG CHỦ ĐỘNG [V] ĐÃ SỞ HỮU</div>
      <div class="item-grid" style="margin-bottom:12px">${actHtml}</div>
      <div style="font-size:12px;font-weight:700;color:#ffd878;margin-bottom:6px">KỸ NĂNG NỘI TẠI ĐÃ SỞ HỮU (TỐI ĐA 2 Ô)</div>
      <div class="item-grid">${pasHtml}</div>`;
    } else if (charTab === 'con') {
      body = `<div class="constel-list">${def.constels.map((c, idx) => `<div class="c-node ${h.constel >= idx + 1 ? 'on' : ''}"><b style="color:var(--gold2)">C${idx + 1} ${h.constel >= idx + 1 ? '✓' : '🔒'}</b><div>${c}</div></div>`).join('')}</div>`;
    } else if (charTab === 'wp') {
      const avail = G.weapons.filter((w) => w.type === def.wType);
      const list = avail.includes(h.weapon) ? avail : [h.weapon, ...avail].filter(Boolean);
      const enhC = G.bag.enhance_crystal || 0, ores = G.bag.crystal_ore || 0;
      body = `<div style="font-size:12px;color:#b8e6ff;margin-bottom:8px">Tinh Thạch Cường Hóa: <b>${enhC}</b> · Tinh Thể Quặng: <b>${ores}</b> · Cường hóa &amp; Tinh Luyện vũ khí để tăng mạnh Lực Chiến!</div>
      <div class="item-grid">${list.map((w, idx) => {
        const wLv = w.lvl || 1, wRef = w.refine || 1;
        const eMora = 500 + wLv * 380, eMat = wLv >= 4 ? 2 : 1;
        const canEnh = G.mora >= eMora && (enhC >= eMat || ores >= eMat) && wLv < 10;
        const rMora = 1200 * wRef, rOre = 2 * wRef;
        const canRef = G.mora >= rMora && ores >= rOre && wRef < 5;
        return `<div class="item-card" style="border-color:${w.star === 5 ? '#ffd45a' : w.star === 4 ? '#c48aff' : '#7a9ec8'}">
          <b style="color:${w.star === 5 ? '#ffd45a' : w.star === 4 ? '#d4a0ff' : '#9cc8ff'}">${w.name} (${w.star}★ · C.${wLv} · R${wRef})</b>
          <div>+${weaponAtkVal(w)} ATK · +${Math.round(weaponCritVal(w) * 100)}% Crit</div>
          <div style="color:#bdc7dc;font-size:11px">${w.desc}</div>
          <div style="display:flex;gap:5px;flex-wrap:wrap;margin-top:4px">
            <button class="btn-gold" style="padding:4px 9px;font-size:11px" data-wp="${idx}" ${h.weapon === w ? 'disabled' : ''}>${h.weapon === w ? 'Đang dùng' : 'Trang bị'}</button>
            <button class="btn-gold" style="padding:4px 8px;font-size:10.5px;background:#8cf7e0;color:#05241c" data-wpenh="${idx}" ${canEnh ? '' : 'disabled'}>${wLv >= 10 ? 'C.MAX' : `Cường hóa (${eMora}M)`}</button>
            <button class="btn-gold" style="padding:4px 8px;font-size:10.5px;background:#ffd878;color:#241804" data-wpref="${idx}" ${canRef ? '' : 'disabled'}>${wRef >= 5 ? 'R5 MAX' : `Tinh luyện R${wRef + 1}`}</button>
          </div>
        </div>`;
      }).join('')}</div>`;
    } else {
      const enhC = G.bag.enhance_crystal || 0;
      const setLine = (h.activeSets || []).map((s) => `<span class="build-pill" style="border-color:${ART_SET_DEFS[s.name]?.color || '#ffe066'};color:${ART_SET_DEFS[s.name]?.color || '#ffe066'}">${s.name} (${s.count}/4): ${s.count >= 4 ? ART_SET_DEFS[s.name]?.p4 : ART_SET_DEFS[s.name]?.p2}</span>`).join(' ');
      const fmtStat = (st, v) => `+${v}${['crit', 'critDmg', 'er'].includes(st) ? '%' : ''} ${st.toUpperCase()}`;
      const bagArts = G.artBag || [];
      const bagHtml = bagArts.length ? bagArts.slice(0, 24).map((a) => {
        const rc = a.star === 5 ? '#ffd45a' : a.star === 4 ? '#c48aff' : '#7cc4ff';
        const subStr = (a.subs || []).map((s) => fmtStat(s.stat, s.val)).join(' · ');
        return `<div class="item-card" style="border-color:${rc}">
          <b style="color:${rc}">${a.name} (${a.star}★ +${a.enh || 0})</b>
          <div style="font-size:11px;color:#fff">Chính: ${fmtStat(a.stat, artifactMainVal(a))}</div>
          <div style="font-size:10px;color:#b8d0f2">${subStr || 'Không dòng phụ'}</div>
          <button class="btn-gold" style="padding:4px 9px;font-size:11px;margin-top:3px" data-eqart="${a.uid}">Trang bị cho ${def.name}</button>
        </div>`;
      }).join('') : '<div style="font-size:12px;color:#9eb0d0">Kho Thánh Di Vật trống — mở rương, đánh Sự Kiện [T] hoặc chế tạo trong Lò Rèn [K]!</div>';
      body = `<div style="margin-bottom:8px;display:flex;gap:6px;flex-wrap:wrap;align-items:center">
        <span style="font-size:12px;color:#b8e6ff">Tinh Thạch Cường Hóa: <b>${enhC}</b></span>
        ${setLine}
      </div>
      <div class="art-grid" style="grid-template-columns:repeat(auto-fit,minmax(160px,1fr))">${ARTIFACT_SLOTS.map((sl) => {
        const a = h.arts[sl.id], rc = a ? (a.star === 5 ? '#ffd45a' : a.star === 4 ? '#c48aff' : '#7cc4ff') : '#5d667e';
        const eMora = a ? 450 + (a.enh || 0) * 320 : 0;
        const canEnh = a && (a.enh || 0) < 20 && G.mora >= eMora && enhC >= 1;
        const subTxt = a?.subs?.length ? `<div style="font-size:10px;color:#bfd4f8;margin-top:2px">${a.subs.map((s) => fmtStat(s.stat, s.val)).join(', ')}</div>` : '';
        return `<div class="art-box" style="--rc:${rc}">${ico(sl.icon, 'sm')}<b>${a ? `${a.name} (+${a.enh || 0})` : sl.name + ' (Trống)'}</b>${a ? `<div style="font-size:11px">${a.set} · ${a.star}★<br><b>${fmtStat(a.stat, artifactMainVal(a))}</b></div>${subTxt}<button class="btn-gold" style="padding:3px 8px;font-size:10.5px;margin-top:5px" data-enhslot="${sl.id}" ${canEnh ? '' : 'disabled'}>${(a.enh || 0) >= 20 ? '+20 MAX' : `Cường hóa (${eMora}M+1 TT)`}</button>` : '<span style="font-size:11px;opacity:.75">Rèn tại [K] hoặc săn Sự Kiện [T]</span>'}</div>`;
      }).join('')}</div>
      <div style="font-size:12px;font-weight:700;color:var(--gold2);margin:12px 0 6px">🎒 KHO THÁNH DI VẬT (${bagArts.length} món)</div>
      <div class="item-grid">${bagHtml}</div>`;
    }
    $panel.innerHTML = `<div class="win">${head('hero', 'Nhân Vật, Lối Build, Nâng Kỹ Năng & Trang Bị')}<div class="tabs">${tabs}</div>${subTabs}${body}</div>`;
    $panel.querySelectorAll('[data-hc]').forEach((b) => (b.onclick = () => { curHeroId = b.dataset.hc; renderChar(); }));
    $panel.querySelectorAll('[data-ct]').forEach((b) => (b.onclick = () => { charTab = b.dataset.ct; renderChar(); }));
    const up = $('#btn-lvlup'); if (up) up.onclick = () => { levelUpHero(h.id); renderChar(); };
    const gp = $('#btn-goparty'); if (gp) gp.onclick = () => openPanel('party');
    const gc = $('#btn-gocraft'); if (gc) gc.onclick = () => { craftTab = 'art'; openPanel('craft'); };
    const gcs = $('#btn-gocraft-sk'); if (gcs) gcs.onclick = () => { craftTab = 'skill'; openPanel('craft'); };
    $panel.querySelectorAll('[data-tup]').forEach((b) => (b.onclick = () => { upgradeTalent(h.id, b.dataset.tup); renderChar(); }));
    $panel.querySelectorAll('[data-applybuild]').forEach((b) => (b.onclick = () => { api.applyBuildPreset?.(h.id, b.dataset.applybuild); renderChar(); }));
    $panel.querySelectorAll('[data-losave]').forEach((b) => (b.onclick = () => { api.saveBuildLoadout?.(h.id, +b.dataset.losave); renderChar(); }));
    $panel.querySelectorAll('[data-loload]').forEach((b) => (b.onclick = () => { api.loadBuildLoadout?.(h.id, +b.dataset.loload); renderChar(); }));
    $panel.querySelectorAll('[data-eqsk]').forEach((b) => (b.onclick = () => { api.equipCraftedSkill?.(b.dataset.eqsk); renderChar(); }));
    $panel.querySelectorAll('[data-togpas]').forEach((b) => (b.onclick = () => { api.toggleCraftedPassive?.(b.dataset.togpas); renderChar(); }));
    $panel.querySelectorAll('[data-upsk]').forEach((b) => (b.onclick = () => { api.upgradeCraftedSkill?.(b.dataset.upsk); renderChar(); }));
    $panel.querySelectorAll('[data-wp]').forEach((b) => (b.onclick = () => {
      const avail = G.weapons.filter((w) => w.type === def.wType);
      const list = avail.includes(h.weapon) ? avail : [h.weapon, ...avail].filter(Boolean);
      equipWeapon(h.id, list[+b.dataset.wp]); renderChar();
    }));
    $panel.querySelectorAll('[data-wpenh]').forEach((b) => (b.onclick = () => {
      const avail = G.weapons.filter((w) => w.type === def.wType);
      const list = avail.includes(h.weapon) ? avail : [h.weapon, ...avail].filter(Boolean);
      api.enhanceWeapon?.(list[+b.dataset.wpenh]); renderChar();
    }));
    $panel.querySelectorAll('[data-wpref]').forEach((b) => (b.onclick = () => {
      const avail = G.weapons.filter((w) => w.type === def.wType);
      const list = avail.includes(h.weapon) ? avail : [h.weapon, ...avail].filter(Boolean);
      api.refineWeapon?.(list[+b.dataset.wpref]); renderChar();
    }));
    $panel.querySelectorAll('[data-enhslot]').forEach((b) => (b.onclick = () => { api.enhanceEquippedArtifact?.(h.id, b.dataset.enhslot); renderChar(); }));
    $panel.querySelectorAll('[data-eqart]').forEach((b) => (b.onclick = () => { api.equipArtifactFromBag?.(h.id, b.dataset.eqart); renderChar(); }));
  }

  /* ----- Lò Rèn, Craft Đồ, Chế Tạo Thánh Di Vật, Chế Tạo Kỹ Năng & Luyện Đan (Phím K) ----- */
  function renderCraft() {
    const matsLine = ['crystal_ore', 'astral_ore', 'abyss_shard', 'boss_core', 'enhance_crystal', 'skill_scroll', 'talent_book']
      .map((k) => `<span style="color:${ITEMS[k].color}"><b>${ITEMS[k].name}:</b> ${G.bag[k] || 0}</span>`).join(' · ');
    const tabs = `<div class="tabs">
      <button data-kr="wp" class="${craftTab === 'wp' ? 'on' : ''}">⚒ Rèn Vũ Khí (3★–5★)</button>
      <button data-kr="art" class="${craftTab === 'art' ? 'on' : ''}">💎 Chế Thánh Di Vật</button>
      <button data-kr="skill" class="${craftTab === 'skill' ? 'on' : ''}">✨ Craft Kỹ Năng [V] &amp; Nội Tại</button>
      <button data-kr="alch" class="${craftTab === 'alch' ? 'on' : ''}">🧪 Luyện Đan Chiến Đấu</button>
    </div>`;
    let body = '';
    if (craftTab === 'wp') {
      body = `<div class="item-grid">${WEAPON_RECIPES.map((r) => {
        const w = WEAPON_POOL.find((x) => x.id === r.wpId); if (!w) return '';
        const okMats = Object.entries(r.mats).every(([k, n]) => (G.bag[k] || 0) >= n);
        const ok = okMats && G.mora >= r.mora;
        const mStr = Object.entries(r.mats).map(([k, n]) => `${ITEMS[k]?.name || k} ${G.bag[k] || 0}/${n}`).join(' · ');
        const col = w.star === 5 ? '#ffd45a' : w.star === 4 ? '#c48aff' : '#8ec6ff';
        return `<div class="item-card" style="border-color:${col}">
          <b style="color:${col}">${w.name} (${w.star}★ · ${w.type.toUpperCase()})</b>
          <div style="font-size:11.5px;color:#fff">+${w.atk} ATK · +${Math.round(w.crit * 100)}% Crit</div>
          <div style="font-size:10.5px;color:#cfd9f0">${w.desc}</div>
          <div style="font-size:10.5px;color:${ok ? '#90f7ab' : '#ffa4a4'}">${r.mora} Mora · ${mStr}</div>
          <button class="btn-gold" style="margin-top:4px" data-craftwp="${r.wpId}" ${ok ? '' : 'disabled'}>⚒ Rèn Vũ Khí</button>
        </div>`;
      }).join('')}</div>`;
    } else if (craftTab === 'art') {
      const setBtns = ART_SETS.map((s) => `<button class="wish-tab ${artCraftSet === s ? 'on' : ''}" style="border-color:${ART_SET_DEFS[s].color}" data-acset="${s}">${s}</button>`).join('');
      const slotBtns = ARTIFACT_SLOTS.map((sl) => `<button class="wish-tab ${artCraftSlot === sl.id ? 'on' : ''}" data-acslot="${sl.id}">${sl.name}</button>`).join('');
      const sd = ART_SET_DEFS[artCraftSet];
      const ok4 = G.mora >= 1200 && (G.bag.crystal_ore || 0) >= 3 && (G.bag.astral_ore || 0) >= 1;
      const ok5 = G.mora >= 3200 && (G.bag.abyss_shard || 0) >= 2 && (G.bag.astral_ore || 0) >= 3;
      body = `<div class="char-card" style="margin-bottom:10px">
        <div style="font-weight:700;color:var(--gold2);margin-bottom:6px">1. Chọn Bộ Thánh Di Vật (6 Lối Build):</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px">${setBtns}</div>
        <div style="font-size:12px;color:${sd.color};padding:6px 10px;border-radius:9px;background:rgba(0,0,0,.32);margin-bottom:10px">
          <b>${artCraftSet}</b> · 2 món: ${sd.p2} · 4 món: <b>${sd.p4}</b>
        </div>
        <div style="font-weight:700;color:var(--gold2);margin-bottom:6px">2. Chọn Ô Trang Bị:</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px">${slotBtns}</div>
        <div style="display:flex;gap:10px;flex-wrap:wrap">
          <button class="btn-gold" id="btn-craft-art4" ${ok4 ? '' : 'disabled'}>💎 Chế Thánh Di Vật 4★ (1200 Mora + 3 Quặng + 1 Quặng Tinh Tú)</button>
          <button class="btn-gold" id="btn-craft-art5" style="background:linear-gradient(180deg,#ffe47a,#d48c20)" ${ok5 ? '' : 'disabled'}>🌟 Chế Thánh Di Vật 5★ (3200 Mora + 3 Quặng Tinh Tú + 2 Mảnh Vực Sâu)</button>
        </div>
      </div>`;
    } else if (craftTab === 'skill') {
      const owned = G.skills?.owned || [], lvs = G.skills?.levels || {};
      const actCards = CRAFTED_ACTIVE_SKILLS.map((s) => {
        const has = owned.includes(s.id), lv = lvs[s.id] || 1, eq = G.skills?.active === s.id;
        const ok = !has && G.mora >= s.mora && Object.entries(s.craftMats).every(([k, n]) => (G.bag[k] || 0) >= n);
        const upMora = 900 + lv * 650, upSc = lv >= 3 ? 1 : 0;
        const canUp = has && lv < 10 && G.mora >= upMora && (G.bag.skill_scroll || 0) >= upSc;
        const mStr = Object.entries(s.craftMats).map(([k, n]) => `${ITEMS[k]?.name || k} ${G.bag[k] || 0}/${n}`).join(' · ');
        const col = ELEMENTS[s.el].color;
        return `<div class="item-card" style="border-color:${has ? '#ffe066' : col}">
          <b style="color:${col}">${ico(s.el, 'sm')} ${s.name} (${s.star}★${has ? ` · C.${lv}` : ''})</b>
          <div style="font-size:11px;color:#dce6f8">${s.desc}</div>
          <div style="font-size:10.5px;color:${has ? '#9cf7ab' : ok ? '#9cf7ab' : '#ffa4a4'}">${has ? `Đã học · Nâng tiếp: ${upMora}M${upSc ? ' + 1 Bí Kíp' : ''}` : `${s.mora} Mora · ${mStr}`}</div>
          <div style="display:flex;gap:5px;margin-top:4px;flex-wrap:wrap">
            ${!has ? `<button class="btn-gold" data-crsk="${s.id}" ${ok ? '' : 'disabled'}>✨ Chế Tạo Kỹ Năng</button>` : `<button class="btn-gold" data-eqsk2="${s.id}" ${eq ? 'disabled' : ''}>${eq ? 'Đang dùng [V]' : 'Gắn phím [V]'}</button><button class="btn-gold" style="background:#8cf7e0;color:#05241c" data-upsk2="${s.id}" ${canUp ? '' : 'disabled'}>${lv >= 10 ? 'MAX' : `Nâng C.${lv + 1}`}</button>`}
          </div>
        </div>`;
      }).join('');
      const pasCards = CRAFTED_PASSIVE_SKILLS.map((p) => {
        const has = owned.includes(p.id), lv = lvs[p.id] || 1, eq = (G.skills?.passives || []).includes(p.id);
        const ok = !has && G.mora >= p.mora && Object.entries(p.craftMats).every(([k, n]) => (G.bag[k] || 0) >= n);
        const upMora = 850 + lv * 550, upSc = lv >= 3 ? 1 : 0;
        const canUp = has && lv < 10 && G.mora >= upMora && (G.bag.skill_scroll || 0) >= upSc;
        const mStr = Object.entries(p.craftMats).map(([k, n]) => `${ITEMS[k]?.name || k} ${G.bag[k] || 0}/${n}`).join(' · ');
        return `<div class="item-card" style="border-color:${has ? '#ffe066' : p.color}">
          <b style="color:${p.color}">✦ ${p.name} (${p.star}★${has ? ` · C.${lv}` : ''})</b>
          <div style="font-size:11px;color:#dce6f8">${p.desc(lv)}</div>
          <div style="font-size:10.5px;color:${has ? '#9cf7ab' : ok ? '#9cf7ab' : '#ffa4a4'}">${has ? `Đã học · Nâng tiếp: ${upMora}M${upSc ? ' + 1 Bí Kíp' : ''}` : `${p.mora} Mora · ${mStr}`}</div>
          <div style="display:flex;gap:5px;margin-top:4px;flex-wrap:wrap">
            ${!has ? `<button class="btn-gold" data-crsk="${p.id}" ${ok ? '' : 'disabled'}>✨ Chế Tạo Nội Tại</button>` : `<button class="btn-gold" data-togpas2="${p.id}">${eq ? 'Tháo' : 'Gắn Nội Tại'}</button><button class="btn-gold" style="background:#8cf7e0;color:#05241c" data-upsk2="${p.id}" ${canUp ? '' : 'disabled'}>${lv >= 10 ? 'MAX' : `Nâng C.${lv + 1}`}</button>`}
          </div>
        </div>`;
      }).join('');
      body = `<div style="font-size:12px;font-weight:700;color:#9cf7ff;margin-bottom:6px">⚡ 8 KỸ NĂNG CHỦ ĐỘNG CHẾ TẠO (PHÍM V)</div>
        <div class="item-grid" style="margin-bottom:12px">${actCards}</div>
        <div style="font-size:12px;font-weight:700;color:#ffd878;margin-bottom:6px">🛡 6 KỸ NĂNG NỘI TẠI CHẾ TẠO (TRANG BỊ 2 Ô)</div>
        <div class="item-grid">${pasCards}</div>`;
    } else {
      body = `<div class="item-grid">${ALCHEMY_RECIPES.map((r) => {
        const it = ITEMS[r.id];
        const ok = G.mora >= r.mora && Object.entries(r.mats).every(([k, n]) => (G.bag[k] || 0) >= n);
        const mStr = Object.entries(r.mats).map(([k, n]) => `${ITEMS[k]?.name || k} ${G.bag[k] || 0}/${n}`).join(' · ');
        return `<div class="item-card" style="border-color:${it.color}">
          <b style="color:${it.color}">🧪 ${it.name} (Đang có: ${G.bag[r.id] || 0})</b>
          <div style="font-size:11.5px;color:#dce6f8">${it.desc}</div>
          <div style="font-size:10.5px;color:${ok ? '#90f7ab' : '#ffa4a4'}">${r.mora} Mora · ${mStr}</div>
          <button class="btn-gold" style="margin-top:4px" data-alch="${r.id}" ${ok ? '' : 'disabled'}>🧪 Luyện Ngay</button>
        </div>`;
      }).join('')}</div>`;
    }
    $panel.innerHTML = `<div class="win">${head('forge', 'Lò Rèn, Chế Tạo Đồ & Chế Tạo Kỹ Năng (K)')}
      <div class="wish-cur" style="font-size:11.5px;margin-bottom:10px">${matsLine} · <b style="color:#ffe082">Mora: ${G.mora}</b></div>
      ${tabs}${body}</div>`;
    $panel.querySelectorAll('[data-kr]').forEach((b) => (b.onclick = () => { craftTab = b.dataset.kr; renderCraft(); }));
    $panel.querySelectorAll('[data-craftwp]').forEach((b) => (b.onclick = () => { api.craftWeapon?.(b.dataset.craftwp); renderCraft(); }));
    $panel.querySelectorAll('[data-acset]').forEach((b) => (b.onclick = () => { artCraftSet = b.dataset.acset; renderCraft(); }));
    $panel.querySelectorAll('[data-acslot]').forEach((b) => (b.onclick = () => { artCraftSlot = b.dataset.acslot; renderCraft(); }));
    const a4 = $('#btn-craft-art4'); if (a4) a4.onclick = () => { api.craftArtifact?.(artCraftSet, artCraftSlot, 4); renderCraft(); };
    const a5 = $('#btn-craft-art5'); if (a5) a5.onclick = () => { api.craftArtifact?.(artCraftSet, artCraftSlot, 5); renderCraft(); };
    $panel.querySelectorAll('[data-crsk]').forEach((b) => (b.onclick = () => { api.craftSkill?.(b.dataset.crsk); renderCraft(); }));
    $panel.querySelectorAll('[data-eqsk2]').forEach((b) => (b.onclick = () => { api.equipCraftedSkill?.(b.dataset.eqsk2); renderCraft(); }));
    $panel.querySelectorAll('[data-togpas2]').forEach((b) => (b.onclick = () => { api.toggleCraftedPassive?.(b.dataset.togpas2); renderCraft(); }));
    $panel.querySelectorAll('[data-upsk2]').forEach((b) => (b.onclick = () => { api.upgradeCraftedSkill?.(b.dataset.upsk2); renderCraft(); }));
    $panel.querySelectorAll('[data-alch]').forEach((b) => (b.onclick = () => { api.craftAlchemy?.(b.dataset.alch); renderCraft(); }));
  }

  /* ----- Sự Kiện Thế Giới 3D Kiếm Đồ, Mốc Thưởng & Cửa Hàng Xu Sự Kiện (Phím T) ----- */
  function renderEvents() {
    const tokens = G.bag.event_token || 0, doneCnt = G.events?.completed || 0;
    const liveEv = api.getLiveEvent?.();
    const tabs = `<div class="tabs">
      <button data-et="live" class="${evTab === 'live' ? 'on' : ''}">⚔ Sự Kiện Thế Giới 3D (4)</button>
      <button data-et="mile" class="${evTab === 'mile' ? 'on' : ''}">🏆 Mốc Thưởng (${doneCnt})</button>
      <button data-et="shop" class="${evTab === 'shop' ? 'on' : ''}">🛒 Cửa Hàng Sự Kiện (${tokens} Xu)</button>
    </div>`;
    let body = '';
    if (evTab === 'live') {
      body = `<div class="item-grid">${WORLD_EVENTS.map((ev) => `<div class="ev-card" style="--ec:${ev.color}">
        <span class="ev-badge">${ev.badge}</span>
        <b style="color:#fff;font-size:15px">${ev.name}</b>
        <div style="font-size:11.5px;color:#dce6f8;line-height:1.5">${ev.desc}</div>
        <div style="font-size:11px;color:#ffe48c">🎁 ${ev.rewardsTxt}</div>
        <button class="btn-gold" style="margin-top:4px" data-startev="${ev.id}" ${liveEv ? 'disabled' : ''}>${liveEv ? (liveEv.id === ev.id ? 'Đang diễn ra ngoài map!' : 'Đang có sự kiện khác') : '🚀 Khởi Động Sự Kiện Ngay'}</button>
      </div>`).join('')}</div>`;
    } else if (evTab === 'mile') {
      body = EVENT_MILESTONES.map((m) => {
        const claimed = !!G.events?.claimedMilestones?.[m.id];
        const ready = doneCnt >= m.need && !claimed;
        const rw = [`${m.rewards.primo}★`, `${m.rewards.mora} Mora`];
        if (m.rewards.artStar) rw.push(`TDV ${m.rewards.artStar}★`);
        Object.entries(m.rewards.items || {}).forEach(([k, n]) => rw.push(`${ITEMS[k]?.name || k} ×${n}`));
        return `<div class="talent-row"><div><b style="color:var(--gold2)">${m.name}</b><div style="font-size:11px;color:#9cf7ff">Tiến độ: ${Math.min(doneCnt, m.need)}/${m.need} · Thưởng: ${rw.join(' · ')}</div></div><button class="btn-gold" data-claimm="${m.id}" ${ready ? '' : 'disabled'}>${claimed ? 'Đã nhận ✓' : ready ? 'Nhận Thưởng!' : 'Chưa đủ'}</button></div>`;
      }).join('');
    } else {
      body = `<div class="item-grid">${EVENT_SHOP.map((it) => `<div class="item-card" style="border-color:#ff9c54">
        <b style="color:#ffe082">${it.name}</b>
        <div style="font-size:11px;color:#dce6f8">${it.desc}</div>
        <button class="btn-gold" style="margin-top:4px" data-evbuy="${it.id}" ${tokens < it.cost ? 'disabled' : ''}>Đổi (${it.cost} Xu Sự Kiện)</button>
      </div>`).join('')}</div>`;
    }
    $panel.innerHTML = `<div class="win">${head('event', 'Sự Kiện Thế Giới Kiếm Đồ & Cửa Hàng Sự Kiện (T)')}
      <div class="wish-cur" style="margin-bottom:10px">
        <span><b style="color:#ff9c54">🎟 Xu Sự Kiện:</b> ${tokens}</span>
        <span><b style="color:#7ef7cc">🏆 Sự Kiện đã hoàn thành:</b> ${doneCnt}</span>
        <span><b style="color:#ffe47a">⚔ Scale Quái:</b> WL ${G.power?.wl || 0} (${G.power?.cp || 480} CP)</span>
      </div>${tabs}${body}</div>`;
    $panel.querySelectorAll('[data-et]').forEach((b) => (b.onclick = () => { evTab = b.dataset.et; renderEvents(); }));
    $panel.querySelectorAll('[data-startev]').forEach((b) => (b.onclick = () => { closePanel(); api.startWorldEvent?.(b.dataset.startev); }));
    $panel.querySelectorAll('[data-claimm]').forEach((b) => (b.onclick = () => { api.claimEventMilestone?.(b.dataset.claimm); renderEvents(); }));
    $panel.querySelectorAll('[data-evbuy]').forEach((b) => (b.onclick = () => { api.buyEventShopItem?.(b.dataset.evbuy); renderEvents(); }));
  }

  /* ----- Hệ Thống Cầu Nguyện Chuẩn Genshin Impact (F3) ----- */
  function renderWish() {
    const ws = G.wish;
    const tabs = BANNERS.map((b) => `<button class="wish-tab ${wishTab === b.id ? 'on' : ''}" data-wt="${b.id}">${b.name}</button>`).join('') +
      `<button class="wish-tab ${wishTab === 'shop' ? 'on' : ''}" data-wt="shop">Đổi Tinh Huy</button>` +
      `<button class="wish-tab ${wishTab === 'hist' ? 'on' : ''}" data-wt="hist">Lịch sử</button>` +
      `<button class="wish-tab ${wishTab === 'rates' ? 'on' : ''}" data-wt="rates">Chi tiết</button>`;

    const curBar = `<div class="wish-cur">
      <div style="display:flex;gap:12px;flex-wrap:wrap">
        <span><b style="color:#ff94c4">◆ Mối Duyên Vương Vấn:</b> ${ws.intertwined}</span>
        <span><b style="color:#8cd8ff">◆ Mối Duyên Tương Ngộ:</b> ${ws.acquaint}</span>
        <span><b style="color:#a8ecff">★ Nguyên Thạch:</b> ${G.primo}</span>
        <span><b style="color:#ffd86b">✦ Tinh Huy:</b> ${ws.starglitter}</span>
        <span><b style="color:#cdd8ff">✧ Tinh Trần:</b> ${ws.stardust}</span>
      </div>
      ${!ws.mailClaimed ? `<button class="btn-gold" id="btn-mail">🎁 Nhận quà +1600★</button>` : ''}
    </div>`;

    let body = '';
    if (wishTab === 'shop') {
      body = `<div class="item-grid" style="margin-top:12px">${SHOP_ITEMS.map((it) => {
        const have = ws[it.cur] || 0;
        const cNm = it.cur === 'starglitter' ? 'Tinh Huy' : 'Tinh Trần';
        return `<div class="item-card"><b style="color:${it.cur === 'starglitter' ? '#ffd86b' : '#b8ccff'}">${it.name}</b><div style="font-size:11.5px;color:#d6e0f5">${it.desc}</div><button class="btn-gold" data-buy="${it.id}" ${have < it.cost ? 'disabled' : ''}>Đổi (${it.cost} ${cNm})</button></div>`;
      }).join('')}</div>`;
    } else if (wishTab === 'hist') {
      const per = 10, maxP = Math.max(0, Math.ceil(ws.history.length / per) - 1);
      histPage = clamp(histPage, 0, maxP);
      const rows = ws.history.slice(histPage * per, histPage * per + per);
      body = `<table class="wish-hist"><thead><tr><th>Thời gian</th><th>Banner</th><th>Vật phẩm</th><th>Loại</th><th>Độ hiếm</th><th>Pity 5★</th></tr></thead><tbody>` +
        (rows.length ? rows.map((r) => `<tr><td>${r.ts}</td><td>${r.banner}</td><td style="color:${r.star === 5 ? '#ffd45a' : r.star === 4 ? '#d4a0ff' : '#9cc8ff'};font-weight:700">${r.name}</td><td>${r.kind}</td><td>${'★'.repeat(r.star)}</td><td>#${r.pity}</td></tr>`).join('') : '<tr><td colspan="6" style="text-align:center;opacity:.6">Chưa có lịch sử quay nào.</td></tr>') +
        `</tbody></table><div class="wish-btns"><button class="wish-tab" id="hp-prev" ${histPage <= 0 ? 'disabled' : ''}>‹ Trang trước</button><span>Trang ${histPage + 1}/${maxP + 1}</span><button class="wish-tab" id="hp-next" ${histPage >= maxP ? 'disabled' : ''}>Trang sau ›</button></div>`;
    } else if (wishTab === 'rates') {
      body = `<div class="char-card" style="margin-top:12px;font-size:12.5px;line-height:1.75">
        <b style="color:var(--gold2);font-size:15px">Quy tắc tỷ lệ chuẩn Genshin Impact:</b><br>
        • <b>Banner Nhân Vật (Sự Kiện I &amp; II dùng chung Pity):</b> Tỷ lệ 5★ gốc <b>0.6%</b>, Soft Pity bắt đầu từ lượt <b>74</b> (+6%/lượt), Hard Pity chắc chắn 5★ tại lượt <b>90</b>.<br>
        • <b>Cơ chế 50/50 &amp; Bảo hiểm:</b> Lần đầu rơi 5★ có 50% ra nhân vật UP; nếu lệch 50/50, lần 5★ tiếp theo <b>100% chắc chắn UP!</b><br>
        • <b>Banner Vũ Khí (Định Quỹ Thần Binh):</b> Tỷ lệ 5★ gốc <b>0.7%</b>, Soft Pity từ lượt <b>63</b> (+7%/lượt), Hard Pity <b>80</b>. Chọn vũ khí mục tiêu: lệch 1 lần nhận <b>1 Điểm Định Quỹ → lần 5★ kế tiếp 100% đúng vũ khí!</b><br>
        • <b>Tỷ lệ 4★:</b> Gốc <b>5.1%</b> (Banner Vũ khí 6.0%), đảm bảo 4★ mỗi <b>10 lượt</b> (cơ chế 50/50 UP).<br>
        • <b>Tinh Huy / Tinh Trần:</b> 3★ rơi +15 Tinh Trần; 4★ trùng rơi +2 Tinh Huy (C6: +5); 5★ trùng rơi +10 Tinh Huy (C6: +25).
      </div>`;
    } else {
      const b = BANNERS.find((x) => x.id === wishTab) || BANNERS[0];
      const st = ws.pity[b.group];
      const fateLabel = b.fate === 'intertwined' ? 'Mối Duyên Vương Vấn' : 'Mối Duyên Tương Ngộ';
      const pathHtml = b.group === 'weapon' ? `<div class="wish-path"><span>⚔ <b>Định Quỹ:</b> ${WEAPON_POOL.find((w) => w.id === st.pathTarget)?.name} — Điểm: <b style="color:${st.pathPts >= 1 ? '#8df7a2' : '#ffd86b'}">${st.pathPts}/1 ${st.pathPts >= 1 ? '(CHẮC CHẮN RA!)' : ''}</b></span>
        <div style="display:flex;gap:6px">${b.featured5.map((wid) => `<button class="btn-gold" style="padding:4px 10px;font-size:11px" data-pt="${wid}" ${st.pathTarget === wid ? 'disabled' : ''}>${WEAPON_POOL.find((w) => w.id === wid)?.name}</button>`).join('')}</div></div>` : '';
      body = `<div class="wish-poster" style="background:${b.bg}">
        <div>
          <div style="font-size:11.5px;font-weight:700;letter-spacing:.18em;color:#fff7d6;text-transform:uppercase">${b.fate === 'intertwined' ? 'SỰ KIỆN GIỚI HẠN' : 'BANNER TIÊU CHUẨN'}</div>
          <h3>${b.name}</h3>
          <div style="font-size:13.5px;color:#fff;margin-bottom:10px">${b.sub}</div>
          <div style="font-size:12px;color:#f4f8ff">${b.featured4 ? '4★ Tăng tỷ lệ: ' + b.featured4.map((id) => HERO_DEFS.find((h) => h.id === id)?.name || WEAPON_POOL.find((w) => w.id === id)?.name).join(' · ') : 'Tích lũy 5★ nhân vật & vũ khí vĩnh viễn.'}</div>
        </div>
        <div class="wish-meta">
          <div><b style="color:var(--gold2)">Pity 5★:</b> ${st.p5} / ${b.hard5} ${st.p5 >= b.soft5 - 1 ? '<b style="color:#ff9494">(SOFT PITY!)</b>' : ''}</div>
          <div><b style="color:#d4a0ff">Pity 4★:</b> ${st.p4} / ${b.hard4}</div>
          <div><b style="color:#9cf7ab">Bảo hiểm 5★:</b> ${b.group === 'standard' ? '—' : (st.g5 ? '<b style="color:#ffe27a">100% RA UP!</b>' : (b.group === 'weapon' ? '75/25' : '50/50'))}</div>
          <div><b style="color:#98e8ff">Dùng:</b> ${fateLabel}</div>
          <div><b>Tổng đã quay:</b> ${ws.total}</div>
        </div>
      </div>${pathHtml}
      <div class="wish-btns">
        <button class="big" id="w-x1">Cầu Nguyện ×1</button>
        <button class="big primary" id="w-x10">Cầu Nguyện ×10</button>
      </div>`;
    }

    $panel.innerHTML = `<div class="win">${head('wish', 'Cầu Nguyện Tinh Tú')}<div class="wish-tabs">${tabs}</div>${curBar}${body}</div>`;
    $panel.querySelectorAll('[data-wt]').forEach((b) => (b.onclick = () => { wishTab = b.dataset.wt; renderWish(); }));
    const ml = $('#btn-mail'); if (ml) ml.onclick = () => { claimMail(); renderWish(); };
    $panel.querySelectorAll('[data-buy]').forEach((b) => (b.onclick = () => { buyShopItem(b.dataset.buy); renderWish(); }));
    $panel.querySelectorAll('[data-pt]').forEach((b) => (b.onclick = () => { G.wish.pity.weapon.pathTarget = b.dataset.pt; G.wish.pity.weapon.pathPts = 0; saveGame(); renderWish(); }));
    const hpP = $('#hp-prev'); if (hpP) hpP.onclick = () => { histPage--; renderWish(); };
    const hpN = $('#hp-next'); if (hpN) hpN.onclick = () => { histPage++; renderWish(); };
    const doPull = (n) => {
      const out = executeWish(G, wishTab, n);
      if (out.error) return toast(out.error, 'rare');
      api.ensurePartyMeshes?.();
      api.refreshPowerAndScaleWorld ? api.refreshPowerAndScaleWorld(true) : G.roster.forEach(recalcHero);
      saveGame(true); buildPartyBar();
      showWishReveal(out.results);
    };
    const b1 = $('#w-x1'); if (b1) b1.onclick = () => doPull(1);
    const b10 = $('#w-x10'); if (b10) b10.onclick = () => doPull(10);
  }

  /* ----- Hoạt Ảnh Sao Băng -> Reveal Từng Thẻ -> Bảng Tổng Kết (có nút Bỏ qua!) ----- */
  function showWishReveal(results) {
    closePanel();
    if (revealTimer) clearTimeout(revealTimer);
    const maxStar = Math.max(...results.map((r) => r.star));
    const fx = $('#wish-fx'), streak = $('#wish-star-streak'), splash = $('#wish-splash'), box = $('#wish-results'), cl = $('#wish-close'), sk = $('#wish-skip');
    streak.style.setProperty('--wcol', maxStar === 5 ? '#ffd45a' : maxStar === 4 ? '#c68aff' : '#70c8ff');
    streak.style.animation = 'none'; void streak.offsetWidth; streak.style.animation = 'meteor 1.45s cubic-bezier(.22,.61,.36,1) forwards';
    streak.classList.remove('hidden'); splash.classList.add('hidden'); box.classList.add('hidden'); cl.classList.add('hidden'); sk.classList.remove('hidden');
    fx.classList.remove('hidden');
    SFX.play(maxStar === 5 ? 'wish5' : maxStar === 4 ? 'wish4' : 'wish3');

    const showGrid = () => {
      if (revealTimer) clearTimeout(revealTimer);
      streak.classList.add('hidden'); splash.classList.add('hidden'); sk.classList.add('hidden');
      const sorted = [...results].sort((a, b) => b.star - a.star);
      box.innerHTML = sorted.map((r, i) => `<div class="w-card" style="--wc:${r.star === 5 ? '#ffd45a' : r.star === 4 ? '#c68aff' : '#7ac8ff'};animation-delay:${i * 0.04}s">${ico(r.icon || 'star', 'lg')}<b>${'★'.repeat(r.star)}</b><span>${r.name}</span><span style="opacity:.78;font-size:10px">${r.kind}</span>${r.badge ? `<div class="w-badge">${r.badge}</div>` : ''}</div>`).join('');
      box.classList.remove('hidden'); cl.classList.remove('hidden');
    };
    sk.onclick = showGrid;
    cl.onclick = () => { fx.classList.add('hidden'); openPanel('wish'); };

    let step = 0;
    const showNext = () => {
      if (step >= results.length || results.length === 1 && results[0].star === 3) return showGrid();
      const r = results[step++];
      // Chỉ hiện màn splash từng thẻ cho 4★/5★ (hoặc lượt ×1) để tiết kiệm thời gian nhưng vẫn y hệt Genshin!
      if (r.star < 4 && results.length > 1) return showNext();
      streak.classList.add('hidden');
      splash.style.setProperty('--wc', r.star === 5 ? '#ffd45a' : r.star === 4 ? '#c68aff' : '#7ac8ff');
      splash.innerHTML = `${ico(r.icon || 'star', 'lg')}<h3>${r.name}</h3><b style="color:var(--wc);font-size:20px">${'★'.repeat(r.star)}</b><span>${r.kind} ${r.badge ? `· ${r.badge}` : ''}</span><small style="opacity:.65">Nhấp để tiếp tục (${step}/${results.length})</small>`;
      splash.classList.remove('hidden');
      SFX.play(r.star === 5 ? 'wish5' : 'wish4');
      splash.onclick = showNext;
    };
    revealTimer = setTimeout(showNext, 1480);
  }

  function renderBag() {
    const keys = Object.keys(G.bag).filter((k) => G.bag[k] > 0);
    const list = keys.length ? keys.map((k) => { const d = ITEMS[k]; if (!d) return ''; return `<div class="item-card"><b style="color:${d.color}">${d.name} ×${G.bag[k]}</b><div style="font-size:11px;color:#cdd6ec">${d.desc}</div>${d.food ? `<button class="btn-gold" data-eat="${k}">Sử dụng</button>` : ''}</div>`; }).join('') : '<div style="color:#b8c4dc">Chưa có vật phẩm.</div>';
    $panel.innerHTML = `<div class="win">${head('bag', 'Hành Trang & Nấu Ăn')}<div class="tabs"><button class="${bagTab === 'items' ? 'on' : ''}" data-bt="items">Vật phẩm</button><button class="${bagTab === 'cook' ? 'on' : ''}" data-bt="cook">Nấu ăn</button></div>${bagTab === 'items' ? `<div class="item-grid">${list}</div>` : renderCookHtml()}</div>`;
    $panel.querySelectorAll('[data-bt]').forEach((b) => (b.onclick = () => { bagTab = b.dataset.bt; renderBag(); }));
    $panel.querySelectorAll('[data-eat]').forEach((b) => (b.onclick = () => { useFood(b.dataset.eat); renderBag(); }));
    $panel.querySelectorAll('[data-cook]').forEach((b) => (b.onclick = () => { cookItem(b.dataset.cook); renderBag(); }));
  }
  const renderCookHtml = () => `<div class="item-grid">${COOK_RECIPES.map((r) => {
    const ok = Object.entries(r.mats).every(([k, n]) => (G.bag[k] || 0) >= n);
    const mStr = Object.entries(r.mats).map(([k, n]) => `${ITEMS[k].name} ${G.bag[k] || 0}/${n}`).join(' · ');
    return `<div class="item-card"><b style="color:var(--gold2)">${r.name}</b><div style="font-size:11.5px;color:#d6e0f5">${r.desc}</div><div style="font-size:11px;color:${ok ? '#90f7ab' : '#ff9c9c'}">${mStr}</div><button class="btn-gold" data-cook="${r.id}" ${ok ? '' : 'disabled'}>Nấu ngay</button></div>`;
  }).join('')}</div>`;
  function renderCook() { $panel.innerHTML = `<div class="win">${head('cook', 'Nồi Nấu Ăn')}${renderCookHtml()}</div>`; $panel.querySelectorAll('[data-cook]').forEach((b) => (b.onclick = () => { cookItem(b.dataset.cook); renderCook(); })); }

  function renderAbyss() {
    const ab = G.abyss || { bestFloor: 0, stars: {}, endlessBest: 0, claimedStarMilestones: {} };
    const totStars = totalAbyssStars(ab);
    const tabs = `<div class="tabs">
      <button data-abt="floors" class="${abyssTab === 'floors' ? 'on' : ''}">12 Tầng Thâm Cảnh</button>
      <button data-abt="endless" class="${abyssTab === 'endless' ? 'on' : ''}">Tháp Vô Tận (Endless)</button>
      <button data-abt="stars" class="${abyssTab === 'stars' ? 'on' : ''}">Mốc Sao (${totStars}/36★)</button>
    </div>`;
    let body = '';
    if (abyssTab === 'floors') {
      body = `<div class="abyss-grid">${ABYSS_FLOORS.map((f) => {
        const st = ab.stars?.[f.floor] || 0;
        const isBoss = f.floor >= 8;
        const starStr = `${'★'.repeat(st)}${'☆'.repeat(3 - st)}`;
        return `<div class="abyss-card ${isBoss ? 'boss' : ''}">
          <h4><span>Tầng ${f.floor} · ${f.name}</span><span class="abyss-stars">${starStr}</span></h4>
          <div style="font-size:11px;color:#d6def8">${f.subtitle}</div>
          <div style="font-size:10.5px;color:#ffd878">3★: ≤${f.time3}s · HP ×${f.hpMult} · Thưởng đầu: +${f.firstRewards.primo}★${f.firstRewards.artStar ? ' + TDV 5★' : ''}</div>
          <button class="btn-gold" data-abgo="${f.floor}" style="margin-top:4px">${st > 0 ? 'Khiêu chiến lại' : 'Khiêu chiến'}</button>
        </div>`;
      }).join('')}</div>`;
    } else if (abyssTab === 'endless') {
      body = `<div class="char-card" style="border-color:#c48aff;text-align:center;padding:24px">
        <div style="font-family:var(--f-display);font-size:32px;color:#e8c8ff;font-weight:700">∞ THÁP VÔ TẬN</div>
        <p style="font-size:13px;color:#dce6ff;max-width:560px;margin:8px auto 14px">Quái &amp; Song Boss tăng sức mạnh không giới hạn mỗi đợt. Sau mỗi đợt thắng bạn được <b>hồi 35% HP, nhận thưởng leo thang và chọn thêm 1 Phước Lành Roguelite (cộng dồn tối đa 6 thẻ!)</b> để tạo build thần thánh!</p>
        <div style="font-size:15px;color:#ffe066;font-weight:800;margin-bottom:14px">🏆 Kỷ lục cao nhất của bạn: Đợt ${ab.endlessBest || 0}</div>
        <button class="big primary" id="btn-endless-go">Bước vào Tháp Vô Tận</button>
      </div>`;
    } else {
      body = `<div class="item-grid">${ABYSS_STAR_MILESTONES.map((m) => {
        const claimed = !!ab.claimedStarMilestones?.[m.need];
        const ok = totStars >= m.need && !claimed;
        const rw = [];
        if (m.rewards.primo) rw.push(`+${m.rewards.primo}★`);
        if (m.rewards.mora) rw.push(`+${m.rewards.mora} Mora`);
        if (m.rewards.intertwined) rw.push(`+${m.rewards.intertwined} Duyên`);
        if (m.rewards.artStar) rw.push(`TDV ${m.rewards.artStar}★`);
        return `<div class="item-card" style="border-color:${claimed ? '#7ef7cc' : ok ? '#ffe066' : 'rgba(255,255,255,.16)'}">
          <b style="color:${claimed ? '#7ef7cc' : '#ffe066'}">${m.name}</b>
          <div style="font-size:11.5px;color:#dce6ff">Thưởng: ${rw.join(' · ')}</div>
          <button class="btn-gold" data-abclaim="${m.need}" ${ok ? '' : 'disabled'}>${claimed ? 'Đã nhận ✓' : `${totStars}/${m.need}★`}</button>
        </div>`;
      }).join('')}</div>`;
    }
    $panel.innerHTML = `<div class="win">${head('abyss', `La Hoàn Thâm Cảnh · ${totStars}/36★ · Kỷ lục Vô Tận: Đợt ${ab.endlessBest || 0}`)}
      <div class="wish-cur" style="margin-bottom:8px">
        <span><b style="color:#e8c8ff">🌀 Tầng cao nhất:</b> ${ab.bestFloor || 0}/12</span>
        <span><b style="color:#ffe47a">⚔ Lực Chiến:</b> ${G.power?.cp || 480} CP</span>
        <span><b style="color:#7ef7cc">💡 Mẹo:</b> Chọn Phước Lành trước trận · Dùng [X] Kết Liễu &amp; Parry!</span>
      </div>
      ${tabs}${body}</div>`;
    $panel.querySelectorAll('[data-abt]').forEach((b) => (b.onclick = () => { abyssTab = b.dataset.abt; renderAbyss(); }));
    $panel.querySelectorAll('[data-abgo]').forEach((b) => (b.onclick = () => api.startAbyssFloor?.(+b.dataset.abgo)));
    const eg = $('#btn-endless-go'); if (eg) eg.onclick = () => api.startEndlessAbyss?.();
    $panel.querySelectorAll('[data-abclaim]').forEach((b) => (b.onclick = () => { api.claimAbyssStarMilestone?.(+b.dataset.abclaim); renderAbyss(); }));
  }

  function renderQuest() {
    const curAct = G.story?.act || 1;
    const titleStr = G.story?.title || 'Kẻ Ngoại Lai';
    const alignStr = getStoryAlignmentLabel(G.story);
    const doneActs = Math.min(STORY_ACTS.length, curAct - 1);
    const achClaimedCount = Object.keys(G.achievements?.claimed || {}).length;
    const qTabs = `<div class="tabs"><button data-qt="story" class="${questTab === 'story' ? 'on' : ''}">Cốt Truyện &amp; Nhiệm Vụ (${doneActs}/18)</button><button data-qt="ach" class="${questTab === 'ach' ? 'on' : ''}">🏆 Thành Tựu (${achClaimedCount}/${ACHIEVEMENTS.length})</button></div>`;
    if (questTab === 'ach') {
      const achHtml = ACHIEVEMENTS.map((a) => {
        const pr = a.progress(G);
        const claimed = !!G.achievements?.claimed?.[a.id];
        const done = pr.cur >= pr.max;
        const pct = clamp(pr.cur / pr.max, 0, 1) * 100;
        return `<div class="item-card" style="border-color:${claimed ? '#7ef7cc' : done ? '#ffe066' : 'rgba(255,255,255,.16)'}">
          <b style="color:${claimed ? '#7ef7cc' : '#ffe066'}">🏆 ${a.name}</b>
          <div style="font-size:11.5px;color:#dce6ff">${a.desc}</div>
          <div class="ach-bar"><i style="width:${pct}%"></i></div>
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-top:4px;font-size:11px;color:#9cf7ab">
            <span>${pr.cur.toLocaleString('vi-VN')} / ${pr.max.toLocaleString('vi-VN')} · +${a.primo}★${a.title ? ` · Danh hiệu` : ''}</span>
            <button class="btn-gold" style="padding:4px 10px;font-size:11px" data-achclaim="${a.id}" ${(done && !claimed) ? '' : 'disabled'}>${claimed ? 'Đã nhận ✓' : done ? 'Nhận thưởng' : 'Chưa đạt'}</button>
          </div>
        </div>`;
      }).join('');
      $panel.innerHTML = `<div class="win">${head('trophy', `Thành Tựu &amp; Danh Hiệu (${achClaimedCount}/${ACHIEVEMENTS.length}) · ${titleStr}`)}${qTabs}<div class="item-grid">${achHtml}</div></div>`;
      $panel.querySelectorAll('[data-qt]').forEach((b) => (b.onclick = () => { questTab = b.dataset.qt; renderQuest(); }));
      $panel.querySelectorAll('[data-achclaim]').forEach((b) => (b.onclick = () => { api.claimAchievement?.(b.dataset.achclaim); renderQuest(); }));
      return;
    }
    const storyHtml = STORY_SAGAS.map((sg) => {
      const actsHtml = STORY_ACTS.filter((a) => a.saga === sg.id).map((a) => {
        const done = curAct > a.act;
        const active = curAct === a.act;
        const locked = curAct < a.act;
        const stLbl = done ? '✓ Hoàn thành' : active ? '★ Đang diễn ra' : '🔒 Chưa mở';
        const rw = [];
        if (a.rewards.primo) rw.push(`${a.rewards.primo}★`);
        if (a.rewards.mora) rw.push(`${a.rewards.mora} Mora`);
        if (a.rewards.recruitHero) rw.push(`Chiêu mộ ${getHeroDef(a.rewards.recruitHero).name}`);
        if (a.rewards.artReward) rw.push(`TDV ${a.rewards.artReward.star}★`);
        const progStr = active && a.progressText ? `<div style="font-size:11.5px;color:#8cf7e0;margin-top:3px">✦ Tiến độ: ${a.progressText(G, getWorld())}</div>` : '';
        return `<div class="q-card main ${done ? 'done' : ''}" style="${locked ? 'opacity:.42' : ''}">
          <h4><span>${a.chapter}: ${a.title}</span><span style="font-size:12.5px">${stLbl}</span></h4>
          <div style="font-size:12.5px;color:#dce4f5">${locked ? 'Hoàn thành chương trước để mở khóa.' : a.objective}</div>
          ${progStr}
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:6px;flex-wrap:wrap">
            <span style="font-size:11px;color:var(--gold2)">Thưởng: ${rw.join(' · ')}</span>
            ${!locked ? `<button class="btn-gold" style="padding:4px 10px;font-size:11px" data-replay="${a.act}">${done ? 'Xem lại cắt cảnh' : 'Xem lại hội thoại'}</button>` : ''}
          </div>
        </div>`;
      }).join('');
      return `<div class="saga-head" style="--sc:${sg.color};color:${sg.color}">${sg.name}</div>${actsHtml}`;
    }).join('');
    const sideHtml = SIDE_STORIES.map((s) => {
      const done = !!G.story?.sideDone?.[s.id];
      const prg = s.prog ? s.prog(G, getWorld()) : '';
      return `<div class="q-card ${done ? 'done' : ''}"><h4><span>📜 ${s.name}</span><span>${done ? '✓ Hoàn thành' : prg}</span></h4><div style="font-size:12px;color:#dce4f5">${s.desc}</div><div style="font-size:11px;color:#9cf7ab;margin-top:3px">Thưởng: ${s.rewards.primo}★ · ${s.rewards.mora} Mora</div></div>`;
    }).join('');
    const extraHtml = QUESTS.map((q) => { const done = !!G.qDone[q.id]; return `<div class="q-card ${done ? 'done' : ''}"><h4><span>${q.name}</span><span>${done ? '✓ Hoàn thành' : `${questProg(q.id)}/${q.goal}`}</span></h4><div style="font-size:12px;color:#dce4f5">${q.desc}</div><div style="font-size:11px;color:var(--gold2);margin-top:3px">Thưởng: ${q.primo}★ · ${q.mora} Mora · ${q.ar} AR EXP</div></div>`; }).join('');
    $panel.innerHTML = `<div class="win">${head('quest', `Sử Thi Aetheria (${doneActs}/18 Chương) · ${titleStr}`)}${qTabs}
      <div class="wish-cur" style="margin-bottom:10px">
        <span><b style="color:#ffe48c">📖 Tiến độ Chính Tuyến:</b> ${doneActs} / 18 Chương (6 Đại Hồi)</span>
        <span><b style="color:#8cf7e0">⚖ Đạo Lộ:</b> ${alignStr}</span>
        <span><b style="color:#9cf7ab">📜 Truyền Thuyết Phụ:</b> ${Object.keys(G.story?.sideDone || {}).length} / ${SIDE_STORIES.length}</span>
      </div>
      ${storyHtml}
      <div style="font-size:12.5px;color:#9cf7ab;font-weight:700;margin:14px 0 8px">🌿 8 TRUYỀN THUYẾT PHỤ DÀI HƠI</div>
      ${sideHtml}
      <div style="font-size:12.5px;color:#98e8ff;font-weight:700;margin:14px 0 8px">🧭 NHIỆM VỤ KHÁM PHÁ THẾ GIỚI</div>
      ${extraHtml}</div>`;
    $panel.querySelectorAll('[data-qt]').forEach((b) => (b.onclick = () => { questTab = b.dataset.qt; renderQuest(); }));
    $panel.querySelectorAll('[data-replay]').forEach((b) => (b.onclick = () => {
      const a = STORY_ACTS.find((x) => x.act === +b.dataset.replay);
      if (a && api.replayStoryAct) { closePanel(); api.replayStoryAct(a); }
    }));
  }

  /* ----- Thế Giới Riêng & Mời Bạn Bè Co-Op Online (Phím F2) ----- */
  async function renderCoop() {
    const p = CLOUD.profile, mw = CLOUD.myWorld, aw = CLOUD.activeWorld;
    if (!p || !mw) {
      $panel.innerHTML = `<div class="win" style="max-width:520px">${head('team', 'Thế Giới Riêng & Co-Op')}<div>Vui lòng đăng nhập tài khoản để dùng Thế Giới riêng và Co-Op trực tuyến.</div></div>`;
      return;
    }
    const members = api.getCoopMembers ? api.getCoopMembers() : [];
    const shareUrl = `${location.origin}${location.pathname}?join=${mw.invite_code}`;
    const memHtml = members.length
      ? members.map((m) => `<div class="talent-row"><div><b style="color:${m.isHost ? '#ffe27a' : '#7ef7cc'}">${m.name} ${m.isHost ? '(Chủ thế giới)' : ''}</b><div style="font-size:11px;color:#bfd2f0">ID: ${m.gameId || '—'} · AR ${m.ar || 1}</div></div>${(!CLOUD.isGuest && m.userId !== p.user_id) ? `<button class="inv-no" data-kick="${m.userId}">Mời ra</button>` : ''}</div>`).join('')
      : '<div style="font-size:12px;color:#aebcd6">Đang đồng bộ danh sách người chơi…</div>';

    $panel.innerHTML = `<div class="win">${head('team', 'Thế Giới Riêng & Co-Op Trực Tuyến (F2)')}
      <div class="coop-grid">
        <div class="coop-box">
          <b style="color:var(--gold2);font-size:15px">🌍 Thế Giới Riêng Của Bạn</b>
          <div style="font-size:12px;color:#d6e4ff">Chủ nhân: <b>${p.display_name}</b> · ID: <b>${p.game_id}</b> · UID: <b>${p.world_uid}</b></div>
          <div class="coop-code" id="my-inv-code">${mw.invite_code}</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button class="btn-gold" id="cp-code">Sao chép Mã Mời</button>
            <button class="btn-gold" id="cp-link" style="background:linear-gradient(180deg,#8cf7e0,#38b89a);color:#06241c">Sao chép Link Mời Bạn</button>
          </div>
          <div class="opt" style="font-size:12.5px;margin-top:4px">
            <span>Tên thế giới</span>
            <div style="display:flex;gap:6px"><input id="w-name-in" class="coop-in" style="width:170px" value="${mw.world_name.replace(/"/g, '&quot;')}"><button class="btn-gold" id="w-name-save" style="padding:5px 10px">Lưu</button></div>
          </div>
          <div class="opt" style="font-size:12.5px">
            <span>Quyền vào thế giới</span>
            <select id="w-pol" class="opt-sel">
              <option value="open" ${mw.join_policy === 'open' ? 'selected' : ''}>Mở cho bạn bè có Mã Mời</option>
              <option value="invite_only" ${mw.join_policy === 'invite_only' ? 'selected' : ''}>Chỉ người được ta gửi lời mời</option>
              <option value="closed" ${mw.join_policy === 'closed' ? 'selected' : ''}>Đóng cửa (Chơi một mình)</option>
            </select>
          </div>
          <div style="font-size:12.5px;color:#8ef8df;font-weight:700;margin-top:6px">👥 Đang ở trong: ${aw?.world_name || mw.world_name} (${members.length} người)</div>
          <div>${memHtml}</div>
          <div class="opt" style="margin-top:4px;padding:8px 10px;border-radius:10px;background:rgba(180,35,55,.16);border:1px solid rgba(255,95,115,.45);font-size:12px">
            <span>⚔ <b>Chế độ Đấu Trường PvP</b> (Choáng đòn nặng + Đỡ/Parry)</span>
            <button class="btn-gold" id="btn-coop-pvp" style="padding:5px 12px;font-size:11.5px;background:${api.isPvpMode?.() ? 'linear-gradient(180deg,#ff4d6a,#b81834);color:#fff' : ''}" ${CLOUD.isGuest ? 'disabled' : ''}>${api.isPvpMode?.() ? '⚔ PvP: ĐANG BẬT' : '🕊 PvP: Đang tắt'}</button>
          </div>
          ${CLOUD.isGuest ? `<button class="big" id="btn-coop-home" style="background:#ff6b6b;color:#fff;padding:8px 14px;font-size:13px">Về lại Thế Giới Của Tôi</button>` : ''}
        </div>

        <div class="coop-box">
          <b style="color:#8cf7e0;font-size:15px">✉️ Mời Bạn Bè Vào Thế Giới Của Bạn</b>
          <div style="display:flex;gap:6px">
            <input id="inv-search-in" class="coop-in" placeholder="Nhập ID riêng, UID (800...) hoặc Mã mời của bạn bè">
            <button class="btn-gold" id="inv-search-btn" style="white-space:nowrap">Tìm</button>
          </div>
          <div id="inv-search-res" style="font-size:12px;color:#bfd2f0">Nhập ID của bạn bè để gửi lời mời trực tiếp vào máy họ!</div>

          <hr style="border:none;border-top:1px solid rgba(255,255,255,.12);margin:6px 0">
          <b style="color:var(--gold2);font-size:15px">🚪 Tham Gia Thế Giới Bạn Bè</b>
          <div style="display:flex;gap:6px">
            <input id="join-code-in" class="coop-in" placeholder="Nhập Mã Mời (AET-XXXXXX) hoặc UID bạn bè">
            <button class="btn-gold" id="join-code-btn" style="white-space:nowrap">Vào ngay</button>
          </div>
          <div id="join-err" style="font-size:11.5px;color:#ff949c"></div>

          <hr style="border:none;border-top:1px solid rgba(255,255,255,.12);margin:6px 0">
          <b style="color:#ffd878;font-size:14px">📬 Lời Mời Đang Chờ</b>
          <div id="inv-inbox" style="font-size:12px;color:#bfd2f0">Đang kiểm tra lời mời…</div>
        </div>
      </div>
    </div>`;

    $('#cp-code').onclick = () => { navigator.clipboard?.writeText(mw.invite_code).catch(() => {}); toast(`Đã sao chép Mã Mời: <b>${mw.invite_code}</b>`, 'gold'); };
    $('#cp-link').onclick = () => { navigator.clipboard?.writeText(shareUrl).catch(() => {}); toast('Đã sao chép Link mời Co-Op! Gửi cho bạn bè để vào ngay!', 'good'); };
    $('#w-name-save').onclick = async () => {
      try { await api.updateWorldSettings({ worldName: $('#w-name-in').value }); toast('Đã đổi tên Thế Giới riêng!', 'good'); renderCoop(); }
      catch (e) { toast(e.message, 'rare'); }
    };
    $('#w-pol').onchange = async (e) => {
      try { await api.updateWorldSettings({ joinPolicy: e.target.value }); toast('Đã cập nhật quyền vào Thế Giới!', 'good'); }
      catch (err) { toast(err.message, 'rare'); }
    };
    const bpvp = $('#btn-coop-pvp');
    if (bpvp) bpvp.onclick = () => { api.togglePvpMode?.(); renderCoop(); };
    const bh = $('#btn-coop-home');
    if (bh) bh.onclick = async () => { await api.returnHomeWorld(); closePanel(); };
    $panel.querySelectorAll('[data-kick]').forEach((b) => (b.onclick = () => { api.kickCoopGuest(b.dataset.kick); toast('Đã mời khách rời thế giới.', ''); }));

    $('#inv-search-btn').onclick = async () => {
      const box = $('#inv-search-res'); box.textContent = 'Đang tìm…';
      try {
        const list = await api.findPlayer($('#inv-search-in').value);
        if (!list.length) { box.textContent = 'Không tìm thấy người chơi nào khớp ID/UID này.'; return; }
        box.innerHTML = list.map((u) => `<div class="talent-row"><div><b style="color:#fff">${u.display_name}</b> <span style="color:var(--gold2)">(AR ${u.ar})</span><div style="font-size:11px">ID: ${u.game_id} · UID: ${u.world_uid}</div></div><button class="btn-gold" data-sendinv="${u.user_id}" style="padding:4px 10px;font-size:11px">Gửi lời mời</button></div>`).join('');
        box.querySelectorAll('[data-sendinv]').forEach((btn) => (btn.onclick = async () => {
          btn.disabled = true; btn.textContent = 'Đang gửi…';
          try { await api.invitePlayer(btn.dataset.sendinv); btn.textContent = 'Đã mời ✓'; toast('Đã gửi lời mời vào Thế Giới của bạn!', 'gold'); }
          catch (e) { btn.disabled = false; btn.textContent = 'Gửi lời mời'; toast(e.message, 'rare'); }
        }));
      } catch (e) { box.textContent = e.message; }
    };

    $('#join-code-btn').onclick = async () => {
      const errEl = $('#join-err'); errEl.textContent = '';
      try {
        await api.joinFriendWorld($('#join-code-in').value);
        closePanel();
      } catch (e) { errEl.textContent = e.message; }
    };

    // Load pending invites asynchronously
    try {
      const invs = await api.getPendingInvites();
      const ib = $('#inv-inbox');
      if (!ib) return;
      if (!invs.length) ib.textContent = 'Chưa có lời mời nào đang chờ.';
      else {
        ib.innerHTML = invs.map((iv) => `<div class="talent-row"><div><b style="color:#7ef7cc">${iv.host_name}</b> mời bạn!<div style="font-size:11px">Mã: ${iv.invite_code}</div></div><div style="display:flex;gap:5px"><button class="btn-gold" data-acc="${iv.id}:${iv.invite_code}" style="padding:4px 9px;font-size:11px">Vào</button><button class="inv-no" data-dec="${iv.id}" style="padding:4px 9px;font-size:11px">Từ chối</button></div></div>`).join('');
        ib.querySelectorAll('[data-acc]').forEach((b) => (b.onclick = async () => {
          const [id, code] = b.dataset.acc.split(':');
          await api.respondInvite(+id, 'accepted');
          await api.joinFriendWorld(code);
          closePanel();
        }));
        ib.querySelectorAll('[data-dec]').forEach((b) => (b.onclick = async () => {
          await api.respondInvite(+b.dataset.dec, 'declined');
          renderCoop();
        }));
      }
    } catch { /* ignore */ }
  }

  function renderMap() {
    const wld = getWorld();
    const wpHtml = wld.waypoints.map((wp) => `<button class="wp-btn ${wp.unlocked ? 'ok' : ''}" data-tp="${wp.id}" ${wp.unlocked ? '' : 'disabled'}><span>${ico('teleport', 'sm')} ${wp.name}</span><span>${wp.unlocked ? 'Dịch chuyển' : 'Chưa mở'}</span></button>`).join('');
    $panel.innerHTML = `<div class="win">${head('map', 'Bản Đồ Thế Giới Mở & Dịch Chuyển')}<div class="wmap-box"><canvas id="wmap" width="560" height="560"></canvas><div><div style="font-weight:700;color:var(--gold2);margin-bottom:8px">Điểm Dịch Chuyển (${wld.waypoints.filter((w) => w.unlocked).length}/6)</div><div class="wp-list">${wpHtml}</div></div></div></div>`;
    const cv = $('#wmap'), g = cv.getContext('2d'), sz = cv.width;
    g.drawImage(wld.mapCanvas, 0, 0, sz, sz); g.drawImage(wld.mapFog, 0, 0, sz, sz);
    const px = (x) => ((x + WORLD_HALF) / WORLD_SIZE) * sz, pz = (z) => ((z + WORLD_HALF) / WORLD_SIZE) * sz;
    const lbl = (txt, x, z, col) => { g.font = '700 13px "Be Vietnam Pro", sans-serif'; g.textAlign = 'center'; g.strokeStyle = 'rgba(10,16,28,.9)'; g.lineWidth = 4; g.strokeText(txt, px(x), pz(z)); g.fillStyle = col; g.fillText(txt, px(x), pz(z)); };
    lbl('Thảo Nguyên Gió', 0, 62, '#b8f79e'); lbl('Thành Phong Lĩnh', CITY.x, CITY.z - 22, '#fff5d4');
    lbl('Đảo Mộng', ISLE.x, ISLE.z - 14, '#a8ecff'); lbl('Vách Đá Hoàng Kim', CRAG.x, CRAG.z + 8, '#ffd080');
    lbl('Đỉnh Băng Giá', SNOW.x, SNOW.z - 22, '#e2f4ff'); lbl('Vực Hư Không · Boss', VOID.x, VOID.z - 24, '#e0aaff');
    wld.windOrbs.forEach((o) => { if (o.taken) return; g.fillStyle = '#92ffe8'; g.beginPath(); g.arc(px(o.x), pz(o.z), 4, 0, TAU); g.fill(); });
    wld.waypoints.forEach((wp) => { g.fillStyle = wp.unlocked ? '#62f0ff' : '#ff6b6b'; g.strokeStyle = '#111828'; g.lineWidth = 2; g.beginPath(); g.arc(px(wp.x), pz(wp.z), 7.5, 0, TAU); g.fill(); g.stroke(); });
    g.fillStyle = '#fff'; g.beginPath(); g.arc(px(G.p.x), pz(G.p.z), 6, 0, TAU); g.fill();
    $panel.querySelectorAll('[data-tp]').forEach((b) => (b.onclick = () => { teleportTo(b.dataset.tp); closePanel(); }));
    cv.onclick = (ev) => { const r = cv.getBoundingClientRect(); const wx = ((ev.clientX - r.left) / r.width) * WORLD_SIZE - WORLD_HALF, wz = ((ev.clientY - r.top) / r.height) * WORLD_SIZE - WORLD_HALF; const near = wld.waypoints.find((w) => w.unlocked && Math.hypot(w.x - wx, w.z - wz) < 18); if (near) { teleportTo(near.id); closePanel(); } };
  }

  function renderPause() {
    const p = CLOUD.profile;
    const accBox = p ? `<div class="char-card" style="text-align:left;font-size:12px;line-height:1.6;border-color:var(--gold)">
      <b style="color:var(--gold2)">👤 Tài khoản: ${p.display_name}</b> (${p.auth_type === 'gmail' ? 'Gmail' : 'ID riêng'}: <b>${p.game_id}</b>)<br>
      🌍 UID Thế Giới: <b>${p.world_uid}</b> · Mã mời Co-Op: <b style="color:#7ef7cc">${p.invite_code}</b><br>
      🏅 Danh hiệu: <b>${G.story?.title || p.story_title || 'Kẻ Ngoại Lai'}</b> · ☁ Lưu đám mây tự động bật
    </div>` : '';
    $panel.innerHTML = `<div class="win" style="max-width:560px">${head('gear', 'Tài Khoản, Cài Đặt & Thời Gian')}<div class="pmenu">
      ${accBox}
      <button class="big primary" data-close="1">Tiếp tục chơi</button>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
        <button class="big" id="p-save" style="padding:10px 14px;font-size:13px">☁ Lưu Cloud ngay</button>
        <button class="big" id="p-coop" style="padding:10px 14px;font-size:13px;background:#d8fff2">🌍 Thế Giới &amp; Co-Op</button>
      </div>
      <div class="opt"><span>Thời gian trong game</span><select id="p-time" class="opt-sel"><option value="day" ${G.clockMode === 'day' ? 'selected' : ''}>Ban ngày (10:00)</option><option value="sunset" ${G.clockMode === 'sunset' ? 'selected' : ''}>Hoàng hôn (17:30)</option><option value="night" ${G.clockMode === 'night' ? 'selected' : ''}>Đêm đầy sao (22:00)</option><option value="auto" ${G.clockMode === 'auto' ? 'selected' : ''}>Tự động</option></select></div>
      <div class="opt"><span>Chất lượng đồ họa</span><select id="p-q" class="opt-sel"><option value="ultra" ${G.quality === 'ultra' ? 'selected' : ''}>Siêu nét (22k cỏ)</option><option value="high" ${G.quality === 'high' ? 'selected' : ''}>Cao (12k cỏ · Mượt)</option><option value="med" ${G.quality === 'med' ? 'selected' : ''}>Cân bằng (6k cỏ)</option><option value="smooth" ${G.quality === 'smooth' ? 'selected' : ''}>⚡ Siêu Mượt (Auto 60 FPS)</option><option value="low" ${G.quality === 'low' ? 'selected' : ''}>Nhẹ tối đa (Máy yếu)</option></select></div>
      <div class="opt"><span>Độ phân giải động (DRS tự chống tụt FPS)</span><input type="checkbox" id="p-drs" ${G.drs ? 'checked' : ''}></div>
      <div class="opt"><span>Hiệu ứng hậu kỳ Bloom &amp; ánh sáng</span><input type="checkbox" id="p-bloom" ${G.bloomOn ? 'checked' : ''}></div>
      <div class="opt"><span>Tạo hình nhân vật</span><select id="p-avatar" class="opt-sel"><option value="glb" ${(api.getAvatarMode?.() ?? true) ? 'selected' : ''}>Anime 3D VRM (Pixiv)</option><option value="anime" ${!(api.getAvatarMode?.() ?? true) ? 'selected' : ''}>Anime chibi (code thuần)</option></select></div>
      <div class="opt"><span>Nạp model 3D (.vrm / .glb) tùy chọn</span><label class="btn-gold" style="padding:5px 12px;cursor:pointer">Chọn file<input type="file" id="p-glb" accept=".vrm,.glb,.gltf" style="display:none"></label></div>
      <div class="opt"><span>Hiển thị FPS &amp; Draw Calls</span><input type="checkbox" id="p-fps" ${G.showFps ? 'checked' : ''}></div>
      <button class="big" id="p-logout" style="background:rgba(210,56,66,.22);color:#ffccd0;border-color:#ff727c;padding:9px 14px;font-size:13px">Đăng xuất / Đổi tài khoản</button>
      <div class="help">${helpHtml()}</div></div></div>`;
    $('#p-save').onclick = async () => { await saveGame(true); toast('Đã sao lưu toàn bộ tiến trình lên Đám Mây!', 'gold'); };
    $('#p-coop').onclick = () => openPanel('coop');
    $('#p-logout').onclick = () => { closePanel(); api.logout?.(); };
    $('#p-time').onchange = (e) => setClock(e.target.value);
    $('#p-q').onchange = (e) => { G.quality = e.target.value; applyQuality(); saveGame(); };
    $('#p-drs').onchange = (e) => { G.drs = e.target.checked; applyQuality(); };
    $('#p-bloom').onchange = (e) => { G.bloomOn = e.target.checked; applyQuality(); };
    $('#p-avatar').onchange = (e) => { api.setAvatarMode?.(e.target.value === 'glb'); toast(`Đã chuyển sang: ${e.target.value === 'glb' ? 'Anime 3D VRM' : 'Anime chibi'}`, 'good'); };
    $('#p-glb').onchange = (e) => { const f = e.target.files?.[0]; if (f && api.loadCustomGlb) { api.loadCustomGlb(f); toast(`Đang nạp avatar: <b>${f.name}</b>…`, 'gold'); } };
    $('#p-fps').onchange = (e) => { G.showFps = e.target.checked; $('#fps').classList.toggle('hidden', !G.showFps); };
  }
  function renderHelp() { $panel.innerHTML = `<div class="win" style="max-width:640px">${head('quest', 'Hướng Dẫn AETHERIA')}<div class="help">${helpHtml()}</div></div>`; }
  const helpHtml = () => `<kbd>WASD</kbd> di chuyển · <kbd>Di chuột</kbd> xoay góc nhìn · <kbd>Ctrl Trái</kbd> mở/khóa chuột · <kbd>Tab</kbd> khóa mục tiêu · <kbd>G</kbd> <b>Tinh Linh Lyra dẫn đường</b><br><kbd>Chuột Phải</kbd> / <kbd>R</kbd> <b>Block &amp; Parry</b> · <kbd>X</kbd> <b>Kết Liễu Tuyệt Kỹ</b> khi quái Choáng/Đóng Băng · <kbd>1–4</kbd> đầy thanh <b>Xuất Trận Liên Kích</b>!<br><kbd>Z</kbd> <b>Ngự Kiếm Tinh Hà</b> (lướt 34 m/s qua mặt nước!) · <kbd>Y</kbd> <b>Thời Tiết Động</b> · <kbd>H</kbd> <b>La Hoàn 12 Tầng &amp; Tháp Vô Tận</b><br><kbd>E</kbd>/<kbd>Q</kbd>/<kbd>V</kbd> Kỹ năng · <kbd>K</kbd> Lò Rèn · <kbd>T</kbd> Sự Kiện · <kbd>C</kbd> Build · <kbd>J</kbd> Cốt truyện &amp; Thành tựu · <kbd>F2</kbd> Co-Op &amp; PvP · <kbd>F3</kbd> Cầu Nguyện`;

  /* ----- Sân Khấu Cắt Cảnh Cốt Truyện Có Lựa Chọn Phân Nhánh ----- */
  function playStoryScene(chapterLabel, lines, onComplete, onChoice) {
    if (!lines || !lines.length) { onComplete?.(); return; }
    const prevState = G.state;
    G.state = 'dialog';
    if (api.onPausePlay) api.onPausePlay();
    const modal = $('#story-modal');
    const chEl = $('#st-chapter'), spEl = $('#st-speaker'), rlEl = $('#st-role'), txEl = $('#st-text'), chBox = $('#st-choices'), prEl = $('#st-prog'), nxBtn = $('#st-next'), skBtn = $('#st-skip');
    chEl.textContent = chapterLabel;
    modal.classList.remove('hidden');
    let idx = 0;

    const finish = () => {
      modal.classList.add('hidden');
      G.state = prevState === 'title' ? 'play' : 'play';
      if (api.onResumePlay) api.onResumePlay();
      onComplete?.();
    };

    const showLine = () => {
      if (idx >= lines.length) return finish();
      const ln = lines[idx];
      spEl.textContent = ln.speaker;
      spEl.style.color = ln.color || '#f4d99d';
      rlEl.textContent = ln.role || '';
      txEl.textContent = ln.text;
      prEl.textContent = `${idx + 1} / ${lines.length}`;
      chBox.innerHTML = '';
      if (ln.choices && ln.choices.length) {
        nxBtn.classList.add('hidden');
        ln.choices.forEach((c) => {
          const b = el('button', '', `▸ ${c.label}`);
          b.onclick = () => {
            SFX.play('ui');
            onChoice?.(ln.choiceKey, c);
            chBox.innerHTML = '';
            txEl.textContent = c.reply;
            nxBtn.classList.remove('hidden');
          };
          chBox.appendChild(b);
        });
      } else {
        nxBtn.classList.remove('hidden');
      }
    };

    nxBtn.onclick = () => { SFX.play('ui'); idx++; showLine(); };
    skBtn.onclick = () => { SFX.play('ui'); finish(); };
    showLine();
  }

  return { toast, showZone, showReaction, buildPartyBar, updateHUD, dialog, closeDialog, openPanel, closePanel, togglePanel, renderPanel, showWishReveal, playStoryScene, getCurPanel: () => curPanel };
}
