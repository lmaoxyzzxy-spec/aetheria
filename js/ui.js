'use strict';
import { ELEMENTS, HERO_DEFS, ZONES, ITEMS, COOK_RECIPES, ARTIFACT_SLOTS, QUESTS, WEAPON_POOL } from './data.js';
import { $, el, ico, clamp, TAU } from './core.js';
import { WORLD_SIZE, WORLD_HALF, STATUE, CITY, ISLE, CRAG, SNOW, VOID } from './world.js';
import { SFX } from './audio.js';

export function createUI(api) {
  const { G, getWorld, switchHero, teleportTo, doWish, levelUpHero, equipWeapon, cookItem, useFood, questProg, saveGame, applyQuality, setClock } = api;
  const $panel = $('#panel'), $dlg = $('#dialog');
  let curPanel = null, charTab = 'stats', bagTab = 'items', curCharIdx = 0;

  function toast(html, cls = '') {
    const t = el('div', 'toast ' + cls, html);
    $('#toasts').appendChild(t);
    setTimeout(() => t.remove(), 3800);
  }
  function showZone(zId) {
    const z = ZONES[zId] || ZONES[0];
    $('#zone-chip').textContent = z.name;
    $('#zb-title').textContent = z.name;
    $('#zb-sub').textContent = z.sub;
    const b = $('#zone-banner'); b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
  }
  function showReaction(txt, color) {
    const r = $('#react-banner'); r.textContent = txt; r.style.color = color;
    r.classList.remove('show'); void r.offsetWidth; r.classList.add('show');
  }

  function buildPartyBar() {
    const bar = $('#party-bar'); bar.innerHTML = '';
    G.party.forEach((h, i) => {
      const def = HERO_DEFS[i], eCol = ELEMENTS[def.el].color;
      const slot = el('div', 'p-slot' + (i === G.activeIdx ? ' active' : ''),
        `<div class="p-burst hidden" id="pb-${i}">${ico(def.el, 'sm')}</div>` +
        `<div class="p-info"><span class="p-nm">${def.name}</span><div class="p-hp"><i id="php-${i}"></i></div></div>` +
        `<div class="p-av">${ico(def.el, 'sm')}<span class="p-key" style="position:absolute;bottom:-5px;right:-2px;background:#141a28;padding:0 4px;border-radius:99px;border:1px solid ${eCol}">${def.key}</span></div>`);
      slot.style.setProperty('--ec', eCol);
      slot.onclick = () => { if (G.state === 'play') switchHero(i); };
      bar.appendChild(slot);
    });
  }

  function updateHUD(camYaw) {
    if (!G.party.length) return;
    const ah = G.party[G.activeIdx], def = HERO_DEFS[G.activeIdx], elD = ELEMENTS[def.el];
    $('#ar-val').textContent = G.ar;
    $('#ar-fill').style.width = `${clamp(G.arXp / (180 + G.ar * 60), 0, 1) * 100}%`;
    $('#val-primo').textContent = G.primo;
    $('#val-mora').textContent = G.mora;
    $('#val-orbs').textContent = `${G.orbsTaken}/${getWorld().windOrbs.length}`;
    $('#hero-name').textContent = `Cấp ${ah.lvl} · ${def.name} (${elD.name})`;
    $('#hero-hp').style.width = `${clamp(ah.hp / ah.maxHp, 0, 1) * 100}%`;
    $('#hero-hp-txt').textContent = `${Math.ceil(ah.hp)} / ${Math.ceil(ah.maxHp)}`;

    $('#ico-e').innerHTML = `<use href="#i-${def.el}"/>`;
    $('#ico-q').innerHTML = `<use href="#i-${def.el}"/>`;
    const btnQ = $('#btn-q'); btnQ.style.setProperty('--qcol', elD.color);
    const eCd = Math.max(0, ah.eCd), qCd = Math.max(0, ah.qCd);
    $('#cd-e').style.height = `${clamp(eCd / def.eCd, 0, 1) * 100}%`;
    $('#txt-e').textContent = eCd > 0 ? eCd.toFixed(1) : '';
    const qReady = qCd <= 0 && ah.energy >= def.qCost;
    btnQ.classList.toggle('ready', qReady);
    $('#cd-q').style.height = qReady ? '0%' : `${clamp(1 - ah.energy / def.qCost, 0, 1) * 100}%`;
    $('#txt-q').textContent = qCd > 0 ? qCd.toFixed(1) : '';

    const slots = document.querySelectorAll('.p-slot');
    G.party.forEach((h, i) => {
      const s = slots[i]; if (!s) return;
      s.classList.toggle('active', i === G.activeIdx);
      const hpBar = $(`#php-${i}`); if (hpBar) hpBar.style.width = `${clamp(h.hp / h.maxHp, 0, 1) * 100}%`;
      const b = $(`#pb-${i}`); if (b) b.classList.toggle('hidden', !(h.energy >= HERO_DEFS[i].qCost && h.qCd <= 0 && h.hp > 0));
    });

    // Prompt
    const pr = $('#prompt');
    if (G.state === 'play' && G.interact) { pr.classList.remove('hidden'); $('#prompt-txt').textContent = G.interact.label; }
    else pr.classList.add('hidden');

    // Boss bar
    const bb = $('#bossbar');
    if (G.boss && !G.boss.dead && Math.hypot(G.p.x - G.boss.x, G.p.z - G.boss.z) < 52) {
      bb.classList.remove('hidden');
      $('#boss-hp').style.width = `${clamp(G.boss.hp / G.boss.maxHp, 0, 1) * 100}%`;
      $('#boss-auras').textContent = G.boss.aura ? ELEMENTS[G.boss.aura].badge : '';
      $('#boss-sub').textContent = `Cấp 20 · ${Math.ceil(G.boss.hp)} / ${Math.ceil(G.boss.maxHp)}`;
    } else bb.classList.add('hidden');

    // Active quest tracker
    const q = QUESTS.find((qq) => !G.qDone[qq.id]);
    if (q) {
      const prg = questProg(q.id);
      $('#tracker').innerHTML = `<div class="tq">${q.name}</div><div>${prg}/${q.goal} · ${q.hint}</div>`;
    } else {
      $('#tracker').innerHTML = `<div class="tq ok">Hoàn tất mọi nhiệm vụ chính!</div><div>Khám phá tự do &amp; Cầu Nguyện.</div>`;
    }

    drawMinimap(camYaw);
  }

  function drawMinimap(camYaw) {
    const wld = getWorld(); if (!wld) return;
    const cv = $('#mini'), g = cv.getContext('2d'), w = cv.width, h = cv.height;
    g.clearRect(0, 0, w, h);
    const scale = 1.45;
    const cx = ((G.p.x + WORLD_HALF) / WORLD_SIZE) * wld.mapRes;
    const cz = ((G.p.z + WORLD_HALF) / WORLD_SIZE) * wld.mapRes;
    const view = w / scale;
    g.drawImage(wld.mapCanvas, cx - view / 2, cz - view / 2, view, view, 0, 0, w, h);
    g.drawImage(wld.mapFog, cx - view / 2, cz - view / 2, view, view, 0, 0, w, h);
    const toPx = (wx, wz) => [
      ((wx - G.p.x) / WORLD_SIZE) * wld.mapRes * scale + w / 2,
      ((wz - G.p.z) / WORLD_SIZE) * wld.mapRes * scale + h / 2,
    ];
    // Waypoints
    wld.waypoints.forEach((wp) => {
      const [px, py] = toPx(wp.x, wp.z);
      g.fillStyle = wp.unlocked ? '#62f0ff' : '#ff6b6b';
      g.beginPath(); g.arc(px, py, 4.2, 0, TAU); g.fill();
    });
    // Wind orbs
    wld.windOrbs.forEach((o) => {
      if (o.taken) return;
      const [px, py] = toPx(o.x, o.z);
      if (Math.hypot(px - w / 2, py - h / 2) > w * 0.48) return;
      g.fillStyle = '#92ffe8'; g.beginPath(); g.moveTo(px, py - 4); g.lineTo(px + 3, py); g.lineTo(px, py + 4); g.lineTo(px - 3, py); g.closePath(); g.fill();
    });
    // Statue
    const [sx, sy] = toPx(STATUE.x, STATUE.z);
    g.strokeStyle = '#62ffe0'; g.lineWidth = 2; g.beginPath(); g.arc(sx, sy, 6, 0, TAU); g.stroke();
    // Arrow
    $('#mini-arrow').style.transform = `translate(-50%,-60%) rotate(${-G.p.yaw + Math.PI}rad)`;
    void camYaw;
  }

  function dialog(name, text, choices = []) {
    G.state = 'dialog';
    $('#d-name').textContent = name; $('#d-text').textContent = text;
    const box = $('#d-choices'); box.innerHTML = '';
    choices.forEach((c) => {
      const b = el('button', '', c.label);
      b.onclick = () => { SFX.play('ui'); if (c.fn) c.fn(); else closeDialog(); };
      box.appendChild(b);
    });
    $dlg.classList.remove('hidden');
  }
  function closeDialog() { $dlg.classList.add('hidden'); if (G.state === 'dialog') G.state = 'play'; }

  function openPanel(name) {
    if (G.state === 'dialog') closeDialog();
    curPanel = name; G.state = 'panel'; $panel.classList.remove('hidden'); SFX.play('ui'); renderPanel();
  }
  function closePanel() { curPanel = null; $panel.classList.add('hidden'); if (G.state === 'panel') G.state = 'play'; }
  function togglePanel(name) { if (curPanel === name) closePanel(); else openPanel(name); }
  const head = (icon, title) => `<h2><span style="display:flex;align-items:center;gap:10px">${ico(icon)}${title}</span><button class="close" data-close="1">${ico('close', 'sm')}</button></h2>`;

  function renderPanel() {
    if (curPanel === 'char') renderChar();
    else if (curPanel === 'bag') renderBag();
    else if (curPanel === 'quest') renderQuest();
    else if (curPanel === 'map') renderMap();
    else if (curPanel === 'wish') renderWish();
    else if (curPanel === 'cook') renderCook();
    else if (curPanel === 'pause') renderPause();
    else if (curPanel === 'help') renderHelp();
    const cb = $panel.querySelector('[data-close]'); if (cb) cb.onclick = closePanel;
  }

  function renderChar() {
    const h = G.party[curCharIdx], def = HERO_DEFS[curCharIdx], elD = ELEMENTS[def.el];
    const tabs = HERO_DEFS.map((d, i) => `<button data-hc="${i}" class="${i === curCharIdx ? 'on' : ''}">${ico(d.el, 'sm')}${d.name}</button>`).join('');
    const subTabs = `<div class="tabs"><button data-ct="stats" class="${charTab === 'stats' ? 'on' : ''}">Thuộc tính &amp; Kỹ năng</button><button data-ct="wp" class="${charTab === 'wp' ? 'on' : ''}">Vũ khí</button><button data-ct="art" class="${charTab === 'art' ? 'on' : ''}">Thánh Di Vật</button></div>`;
    let body = '';
    if (charTab === 'stats') {
      const cost = 600 + h.lvl * 220;
      body = `<div class="char-grid">
        <div class="char-card" style="border-color:${elD.color}">
          <div style="font-size:24px;font-family:var(--f-display);color:${elD.color};font-weight:700">${def.name} · Cấp ${h.lvl}</div>
          <div style="font-size:12px;color:#cdd6ec;margin-bottom:10px">${def.title} · Cung Mệnh ${h.constel || 0}</div>
          <div class="stat-row"><span>HP Tối đa</span><b>${Math.ceil(h.maxHp)}</b></div>
          <div class="stat-row"><span>Tấn công (ATK)</span><b>${Math.round(h.atk)}</b></div>
          <div class="stat-row"><span>Phòng ngự</span><b>${Math.round(h.def)}</b></div>
          <div class="stat-row"><span>Tỷ lệ Bạo kích</span><b>${Math.round(h.crit * 100)}%</b></div>
          <div class="stat-row"><span>Vũ khí</span><b>${h.weapon.name} (${h.weapon.star}★)</b></div>
          <div style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap">
            <button class="btn-gold" id="btn-lvlup" ${G.mora < cost || h.lvl >= 60 ? 'disabled' : ''}>Tăng cấp (${cost} Mora)</button>
            <button class="btn-gold" id="btn-setact">Xuất trận</button>
          </div>
        </div>
        <div class="char-card">
          <div style="font-weight:700;color:var(--gold2);margin-bottom:6px">Kỹ Năng Nguyên Tố (E) · ${def.eName}</div>
          <div style="font-size:12.5px;margin-bottom:12px;color:#dde5f5">${def.eDesc} (CD ${def.eCd}s)</div>
          <div style="font-weight:700;color:var(--gold2);margin-bottom:6px">Kỹ Năng Nộ (Q) · ${def.qName}</div>
          <div style="font-size:12.5px;margin-bottom:12px;color:#dde5f5">${def.qDesc} (Năng lượng ${def.qCost}, CD ${def.qCd}s)</div>
          <div style="font-size:12px;color:#98e8ff">Mẹo phản ứng: Kết hợp Hỏa + Băng (Tan Chảy ×2), Hỏa + Lôi (Quá Tải), Gió + Nguyên tố (Khuếch Tán)!</div>
        </div>
      </div>`;
    } else if (charTab === 'wp') {
      const avail = G.weapons.filter((w) => w.type === def.wType);
      body = `<div class="item-grid">${avail.map((w, idx) => `<div class="item-card" style="border-color:${w.star === 5 ? '#ffd45a' : w.star === 4 ? '#c48aff' : '#7a9ec8'}">
        <b style="color:${w.star === 5 ? '#ffd45a' : w.star === 4 ? '#d4a0ff' : '#9cc8ff'}">${w.name} (${w.star}★)</b>
        <div>+${w.atk} ATK · +${Math.round(w.crit * 100)}% Crit</div><div style="color:#bdc7dc;font-size:11px">${w.desc}</div>
        <button class="btn-gold" data-wp="${idx}" ${h.weapon === w ? 'disabled' : ''}>${h.weapon === w ? 'Đang dùng' : 'Trang bị'}</button>
      </div>`).join('')}</div>`;
    } else {
      body = `<div class="art-grid">${ARTIFACT_SLOTS.map((sl) => {
        const a = h.arts[sl.id];
        const rc = a ? (a.star === 5 ? '#ffd45a' : a.star === 4 ? '#c48aff' : '#7cc4ff') : '#5d667e';
        return `<div class="art-box" style="--rc:${rc}">${ico(sl.icon, 'sm')}<b>${a ? a.name : sl.name + ' (Trống)'}</b>${a ? `${a.set} · ${a.star}★<br>+${a.val} ${sl.stat.toUpperCase()}` : 'Mở rương báu để nhặt Thánh Di Vật.'}</div>`;
      }).join('')}</div>`;
    }
    $panel.innerHTML = `<div class="win">${head('hero', 'Nhân Vật & Trang Bị')}<div class="tabs">${tabs}</div>${subTabs}${body}</div>`;
    $panel.querySelectorAll('[data-hc]').forEach((b) => (b.onclick = () => { curCharIdx = +b.dataset.hc; renderChar(); }));
    $panel.querySelectorAll('[data-ct]').forEach((b) => (b.onclick = () => { charTab = b.dataset.ct; renderChar(); }));
    const up = $('#btn-lvlup'); if (up) up.onclick = () => { levelUpHero(curCharIdx); renderChar(); };
    const sa = $('#btn-setact'); if (sa) sa.onclick = () => { switchHero(curCharIdx); closePanel(); };
    $panel.querySelectorAll('[data-wp]').forEach((b) => (b.onclick = () => { const list = G.weapons.filter((w) => w.type === def.wType); equipWeapon(curCharIdx, list[+b.dataset.wp]); renderChar(); }));
  }

  function renderBag() {
    const keys = Object.keys(G.bag).filter((k) => G.bag[k] > 0);
    const list = keys.length ? keys.map((k) => {
      const d = ITEMS[k]; if (!d) return '';
      return `<div class="item-card"><b style="color:${d.color}">${d.name} ×${G.bag[k]}</b><div style="font-size:11px;color:#cdd6ec">${d.desc}</div>${d.food ? `<button class="btn-gold" data-eat="${k}">Sử dụng</button>` : ''}</div>`;
    }).join('') : '<div style="color:#b8c4dc">Chưa có vật phẩm. Hãy thu thập Hoa Ngọt, Quặng và mở rương khắp thế giới!</div>';
    $panel.innerHTML = `<div class="win">${head('bag', 'Hành Trang & Nấu Ăn')}<div class="tabs"><button class="${bagTab === 'items' ? 'on' : ''}" data-bt="items">Vật phẩm &amp; Thức ăn</button><button class="${bagTab === 'cook' ? 'on' : ''}" data-bt="cook">Nấu ăn</button></div>${bagTab === 'items' ? `<div class="item-grid">${list}</div>` : renderCookHtml()}</div>`;
    $panel.querySelectorAll('[data-bt]').forEach((b) => (b.onclick = () => { bagTab = b.dataset.bt; renderBag(); }));
    $panel.querySelectorAll('[data-eat]').forEach((b) => (b.onclick = () => { useFood(b.dataset.eat); renderBag(); }));
    $panel.querySelectorAll('[data-cook]').forEach((b) => (b.onclick = () => { cookItem(b.dataset.cook); renderBag(); }));
  }

  const renderCookHtml = () => `<div class="item-grid">${COOK_RECIPES.map((r) => {
    const ok = Object.entries(r.mats).every(([k, n]) => (G.bag[k] || 0) >= n);
    const mStr = Object.entries(r.mats).map(([k, n]) => `${ITEMS[k].name} ${G.bag[k] || 0}/${n}`).join(' · ');
    return `<div class="item-card"><b style="color:var(--gold2)">${r.name}</b><div style="font-size:11.5px;color:#d6e0f5">${r.desc}</div><div style="font-size:11px;color:${ok ? '#90f7ab' : '#ff9c9c'}">${mStr}</div><button class="btn-gold" data-cook="${r.id}" ${ok ? '' : 'disabled'}>Nấu ngay</button></div>`;
  }).join('')}</div>`;
  function renderCook() {
    $panel.innerHTML = `<div class="win">${head('cook', 'Nồi Nấu Ăn')}${renderCookHtml()}</div>`;
    $panel.querySelectorAll('[data-cook]').forEach((b) => (b.onclick = () => { cookItem(b.dataset.cook); renderCook(); }));
  }

  function renderQuest() {
    $panel.innerHTML = `<div class="win">${head('quest', 'Nhật Ký Nhiệm Vụ')}${QUESTS.map((q) => {
      const done = !!G.qDone[q.id], prg = questProg(q.id);
      return `<div class="q-card ${q.type === 'main' ? 'main' : ''} ${done ? 'done' : ''}"><h4><span>${q.name}</span><span>${done ? '✓ Hoàn thành' : `${prg}/${q.goal}`}</span></h4><div style="font-size:12.5px;color:#dce4f5">${q.desc}</div><div style="font-size:11px;color:var(--gold2);margin-top:4px">Phần thưởng: ${q.primo} Nguyên Thạch · ${q.mora} Mora · ${q.ar} AR EXP</div></div>`;
    }).join('')}</div>`;
  }

  function renderMap() {
    const wld = getWorld();
    const wpHtml = wld.waypoints.map((wp) => `<button class="wp-btn ${wp.unlocked ? 'ok' : ''}" data-tp="${wp.id}" ${wp.unlocked ? '' : 'disabled'}><span>${ico('teleport', 'sm')} ${wp.name}</span><span>${wp.unlocked ? 'Dịch chuyển' : 'Chưa mở'}</span></button>`).join('');
    $panel.innerHTML = `<div class="win">${head('map', 'Bản Đồ Thế Giới Mở & Dịch Chuyển')}<div class="wmap-box">
      <canvas id="wmap" width="560" height="560"></canvas>
      <div><div style="font-weight:700;color:var(--gold2);margin-bottom:8px">Điểm Dịch Chuyển (${wld.waypoints.filter((w) => w.unlocked).length}/6)</div><div class="wp-list">${wpHtml}</div>
      <div style="font-size:11.5px;color:#cbd6ec;margin-top:10px;line-height:1.5">• Chấm <b style="color:#62f0ff">xanh</b>: Điểm dịch chuyển đã mở.<br>• Hình thoi <b style="color:#92ffe8">ngọc</b>: Phong Thần Đồng.<br>• Biểu tượng đỏ: Boss Cổ Long Dvalos.<br>• Bấm vào bản đồ hoặc nút bên phải để bay tới!</div></div>
    </div></div>`;
    const cv = $('#wmap'), g = cv.getContext('2d'), sz = cv.width;
    g.drawImage(wld.mapCanvas, 0, 0, sz, sz); g.drawImage(wld.mapFog, 0, 0, sz, sz);
    const px = (x) => ((x + WORLD_HALF) / WORLD_SIZE) * sz, pz = (z) => ((z + WORLD_HALF) / WORLD_SIZE) * sz;
    const lbl = (txt, x, z, col) => {
      g.font = '700 13px "Be Vietnam Pro", sans-serif'; g.textAlign = 'center';
      g.strokeStyle = 'rgba(10,16,28,.9)'; g.lineWidth = 4; g.strokeText(txt, px(x), pz(z));
      g.fillStyle = col; g.fillText(txt, px(x), pz(z));
    };
    lbl('Thảo Nguyên Gió', 0, 62, '#b8f79e');
    lbl('Thành Phong Lĩnh', CITY.x, CITY.z - 22, '#fff5d4');
    lbl('Đảo Mộng', ISLE.x, ISLE.z - 14, '#a8ecff');
    lbl('Vách Đá Hoàng Kim', CRAG.x, CRAG.z + 8, '#ffd080');
    lbl('Đỉnh Băng Giá', SNOW.x, SNOW.z - 22, '#e2f4ff');
    lbl('Vực Hư Không · Boss', VOID.x, VOID.z - 24, '#e0aaff');
    wld.windOrbs.forEach((o) => { if (o.taken) return; g.fillStyle = '#92ffe8'; g.beginPath(); g.arc(px(o.x), pz(o.z), 4, 0, TAU); g.fill(); });
    wld.waypoints.forEach((wp) => { g.fillStyle = wp.unlocked ? '#62f0ff' : '#ff6b6b'; g.strokeStyle = '#111828'; g.lineWidth = 2; g.beginPath(); g.arc(px(wp.x), pz(wp.z), 7.5, 0, TAU); g.fill(); g.stroke(); });
    g.fillStyle = '#ff4b5c'; g.beginPath(); g.arc(px(VOID.x), pz(VOID.z), 6.5, 0, TAU); g.fill();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(px(G.p.x), pz(G.p.z), 6, 0, TAU); g.fill();

    $panel.querySelectorAll('[data-tp]').forEach((b) => (b.onclick = () => { teleportTo(b.dataset.tp); closePanel(); }));
    cv.onclick = (ev) => {
      const r = cv.getBoundingClientRect();
      const wx = ((ev.clientX - r.left) / r.width) * WORLD_SIZE - WORLD_HALF;
      const wz = ((ev.clientY - r.top) / r.height) * WORLD_SIZE - WORLD_HALF;
      const near = wld.waypoints.find((w) => w.unlocked && Math.hypot(w.x - wx, w.z - wz) < 18);
      if (near) { teleportTo(near.id); closePanel(); }
    };
  }

  function renderWish() {
    $panel.innerHTML = `<div class="win">${head('wish', 'Cầu Nguyện Tinh Tú')}
      <div class="wish-banner">
        <div style="font-size:12px;letter-spacing:.2em;color:#a8ecff;font-weight:700">SỰ KIỆN NHÂN VẬT &amp; VŨ KHÍ 5★ · NGUYÊN THẠCH: ${G.primo}</div>
        <h3>Khúc Ca Gió &amp; Sao</h3>
        <div style="font-size:13px;max-width:560px;color:#e8eefc">Dùng <b>Nguyên Thạch</b> kiếm được từ Rương Báu, Điểm Dịch Chuyển, Phong Thần Đồng &amp; Nhiệm vụ để Cầu Nguyện! Đảm bảo 4★ mỗi 10 lượt, bảo hiểm 5★ tại lượt ${G.pity5}/30!</div>
        <div class="wish-btns">
          <button class="big primary" id="w-x1" ${G.primo < 160 ? 'disabled' : ''}>Cầu Nguyện ×1 (160 ★)</button>
          <button class="big primary" id="w-x10" ${G.primo < 1600 ? 'disabled' : ''}>Cầu Nguyện ×10 (1600 ★)</button>
        </div>
        <div style="font-size:11.5px;color:#b8c7e4">Tổng lượt quay: ${G.totalWishes} · Rơi 5★: Thiên Không Thần Kiếm / Lang Mạt / Cung Tinh Hà / Thiên Lôi Điển Tịch / Cung Mệnh!</div>
      </div></div>`;
    $('#w-x1').onclick = () => { const res = doWish(1); if (res) showWishReveal(res); };
    $('#w-x10').onclick = () => { const res = doWish(10); if (res) showWishReveal(res); };
  }
  function showWishReveal(results) {
    closePanel();
    const maxStar = Math.max(...results.map((r) => r.star));
    const fx = $('#wish-fx'), streak = $('#wish-star-streak'), box = $('#wish-results'), cl = $('#wish-close');
    streak.style.setProperty('--wcol', maxStar === 5 ? '#ffd45a' : maxStar === 4 ? '#c68aff' : '#70c8ff');
    streak.style.animation = 'none'; void streak.offsetWidth; streak.style.animation = 'meteor 1.15s ease-out forwards';
    box.classList.add('hidden'); cl.classList.add('hidden'); fx.classList.remove('hidden');
    SFX.play(maxStar === 5 ? 'wish5' : maxStar === 4 ? 'wish4' : 'wish3');
    setTimeout(() => {
      box.innerHTML = results.map((r, i) => `<div class="w-card" style="--wc:${r.star === 5 ? '#ffd45a' : r.star === 4 ? '#c68aff' : '#7ac8ff'};animation-delay:${i * 0.05}s">${ico(r.icon || 'star', 'lg')}<b>${'★'.repeat(r.star)}</b><span>${r.name}</span><span style="opacity:.75;font-size:10.5px">${r.kind}</span></div>`).join('');
      box.classList.remove('hidden'); cl.classList.remove('hidden');
      cl.onclick = () => { fx.classList.add('hidden'); openPanel('wish'); };
    }, 1180);
  }

  function renderPause() {
    $panel.innerHTML = `<div class="win" style="max-width:560px">${head('gear', 'Cài Đặt & Thời Gian')}<div class="pmenu">
      <button class="big primary" data-close="1">Tiếp tục chơi</button>
      <button class="big" id="p-save">Lưu tiến trình</button>
      <div class="opt"><span>Thời gian trong game</span><select id="p-time" class="opt-sel"><option value="day" ${G.clockMode === 'day' ? 'selected' : ''}>Ban ngày (10:00)</option><option value="sunset" ${G.clockMode === 'sunset' ? 'selected' : ''}>Hoàng hôn vàng (17:30)</option><option value="night" ${G.clockMode === 'night' ? 'selected' : ''}>Đêm đầy sao (22:00)</option><option value="auto" ${G.clockMode === 'auto' ? 'selected' : ''}>Tự động trôi</option></select></div>
      <div class="opt"><span>Chất lượng đồ họa</span><select id="p-q" class="opt-sel"><option value="ultra" ${G.quality === 'ultra' ? 'selected' : ''}>Siêu nét (Shadow 2K + Bloom)</option><option value="high" ${G.quality === 'high' ? 'selected' : ''}>Cao (Shadow + Bloom)</option><option value="med" ${G.quality === 'med' ? 'selected' : ''}>Cân bằng (Mượt hơn)</option><option value="low" ${G.quality === 'low' ? 'selected' : ''}>Nhẹ (Tắt bóng &amp; cỏ)</option></select></div>
      <div class="opt"><span>Hiển thị FPS</span><input type="checkbox" id="p-fps" ${G.showFps ? 'checked' : ''}></div>
      <div class="help">${helpHtml()}</div>
    </div></div>`;
    $('#p-save').onclick = () => { saveGame(); toast('Đã lưu hành trình!', 'good'); };
    $('#p-time').onchange = (e) => setClock(e.target.value);
    $('#p-q').onchange = (e) => { G.quality = e.target.value; applyQuality(); saveGame(); };
    $('#p-fps').onchange = (e) => { G.showFps = e.target.checked; $('#fps').classList.toggle('hidden', !G.showFps); };
  }

  function renderHelp() {
    $panel.innerHTML = `<div class="win" style="max-width:600px">${head('quest', 'Hướng Dẫn AETHERIA')}<div class="help">${helpHtml()}</div>
      <div style="font-size:12px;color:#cdd8f0;margin-top:10px;line-height:1.6">• <b>Chuyển nhân vật:</b> Bấm <kbd>1</kbd>–<kbd>4</kbd> để phối hợp phản ứng nguyên tố (Tan Chảy, Quá Tải, Siêu Dẫn, Bốc Hơi, Đóng Băng, Khuếch Tán).<br>• <b>Cánh Gió &amp; Dòng Gió:</b> Nhấn <kbd>Space</kbd> lần 2 khi đang ở trên không để bay lượn!<br>• <b>Dịch chuyển:</b> Mở <kbd>M</kbd> và bấm vào các Điểm Dịch Chuyển đã kích hoạt.</div></div>`;
  }
  const helpHtml = () => `<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> di chuyển · <kbd>Space</kbd> nhảy / <kbd>Space×2</kbd> bung <b>Cánh Gió</b> · <kbd>Shift</kbd> chạy nhanh / lướt<br><kbd>Chuột trái</kbd> đánh thường · <kbd>Kéo chuột phải</kbd> xoay camera · <kbd>Cuộn</kbd> zoom<br><kbd>1</kbd><kbd>2</kbd><kbd>3</kbd><kbd>4</kbd> đổi nhân vật · <kbd>E</kbd> kỹ năng nguyên tố · <kbd>Q</kbd> <b>Nộ</b> · <kbd>F</kbd> tương tác / nhặt<br><kbd>C</kbd> nhân vật · <kbd>B</kbd> túi đồ/nấu ăn · <kbd>M</kbd> bản đồ dịch chuyển · <kbd>J</kbd> nhiệm vụ · <kbd>F3</kbd> <b>Cầu Nguyện</b>`;

  return { toast, showZone, showReaction, buildPartyBar, updateHUD, dialog, closeDialog, openPanel, closePanel, togglePanel, renderPanel, showWishReveal, getCurPanel: () => curPanel };
}
