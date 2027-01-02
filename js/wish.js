'use strict';
import { HERO_DEFS, WEAPON_POOL } from './data.js';
import { pick } from './core.js';

/* ===== HỆ THỐNG CẦU NGUYỆN CHUẨN GENSHIN IMPACT (Tỷ lệ, Soft/Hard Pity, 50/50, Bảo hiểm, Định Quỹ, Tinh Huy/Tinh Trần & Lịch Sử) ===== */
export const BANNERS = [
  {
    id: 'char1', group: 'char', fate: 'intertwined', name: 'Thủy Triều Vĩnh Hằng',
    sub: 'Sự Kiện Nhân Vật I · UP 5★ Hải Lam (Thủy / Kiếm)',
    color: '#3ec6ff', bg: 'linear-gradient(135deg,#0f355c,#1b6ea8 55%,#5ee2ff)',
    featured5: 'hailam', featured4: ['phongvu', 'thaomien', 'bangdao'],
    soft5: 74, hard5: 90, base5: 0.006, soft4: 9, hard4: 10, base4: 0.051,
  },
  {
    id: 'char2', group: 'char', fate: 'intertwined', name: 'Nham Thạch Uy Nghiêm',
    sub: 'Sự Kiện Nhân Vật II · UP 5★ Nham Quân (Nham / Đại Kiếm)',
    color: '#f5c452', bg: 'linear-gradient(135deg,#473114,#8c5f1f 55%,#f2cb68)',
    featured5: 'nhamquan', featured4: ['phongvu', 'thaomien', 'diemly'],
    soft5: 74, hard5: 90, base5: 0.006, soft4: 9, hard4: 10, base4: 0.051,
  },
  {
    id: 'weapon', group: 'weapon', fate: 'intertwined', name: 'Thân Hình Thần Binh',
    sub: 'Sự Kiện Vũ Khí · UP 5★ Thiên Không Thần Kiếm & Lang Mạt Đại Kiếm',
    color: '#ff9c47', bg: 'linear-gradient(135deg,#381d38,#753624 55%,#ffad52)',
    featured5: ['w_sky_blade', 'w_wolf_grav'],
    featured4: ['w_wind_blade', 'w_flame_clay', 'w_frost_bow', 'w_storm_orb', 'w_dendro_orb'],
    soft5: 63, hard5: 80, base5: 0.007, soft4: 9, hard4: 10, base4: 0.06,
  },
  {
    id: 'standard', group: 'standard', fate: 'acquaint', name: 'Du Hành Thế Gian',
    sub: 'Cầu Nguyện Thường · Nhân vật & Vũ khí 5★ tiêu chuẩn',
    color: '#c4a8ff', bg: 'linear-gradient(135deg,#252242,#483e80 55%,#9f8ef2)',
    featured5: null, featured4: null,
    soft5: 74, hard5: 90, base5: 0.006, soft4: 9, hard4: 10, base4: 0.051,
  },
];

export function defaultWishState() {
  return {
    intertwined: 0,
    acquaint: 0,
    stardust: 0,
    starglitter: 0,
    mailClaimed: true,
    // Chung pity cho 2 banner sự kiện nhân vật (y hệt Genshin!)
    pity: {
      char: { p5: 0, p4: 0, g5: false, g4: false },
      weapon: { p5: 0, p4: 0, g5: false, g4: false, pathTarget: 'w_sky_blade', pathPts: 0 },
      standard: { p5: 0, p4: 0, g5: false, g4: false },
    },
    history: [], // tối đa 200 bản ghi gần nhất
    total: 0,
  };
}

function prob5(b, nextPull) {
  if (nextPull >= b.hard5) return 1.0;
  if (nextPull < b.soft5) return b.base5;
  const step = b.group === 'weapon' ? 0.07 : 0.06;
  return Math.min(1.0, b.base5 + (nextPull - b.soft5 + 1) * step);
}
function prob4(b, nextPull) {
  if (nextPull >= b.hard4) return 1.0;
  if (nextPull < b.soft4) return b.base4;
  return Math.min(1.0, b.base4 + (nextPull - b.soft4 + 1) * 0.51);
}

const mkWp = (wd) => ({ ...wd, uid: `wp_${Date.now().toString(36)}_${Math.floor(Math.random() * 99999)}`, lvl: 1, refine: 1 });

export function grantHero(G, heroId) {
  const def = HERO_DEFS.find((d) => d.id === heroId);
  let hero = G.roster.find((h) => h.id === heroId);
  let isNew = false, glitter = 0, constelUp = false;
  if (!hero) {
    isNew = true;
    const wDef = WEAPON_POOL.find((w) => w.star === 3 && w.type === def.wType);
    const wInst = mkWp(wDef);
    hero = {
      id: def.id, lvl: 1, hp: def.baseHp, maxHp: def.baseHp, atk: def.baseAtk, def: def.baseDef,
      crit: 0.12, energy: def.qCost, eCd: 0, qCd: 0, constel: 0,
      talents: { na: 1, e: 1, q: 1 }, weapon: wInst, arts: {}, loadouts: [null, null, null],
    };
    G.roster.push(hero);
    if (G.party.length < 4) G.party.push(hero);
  } else {
    if (hero.constel < 6) {
      hero.constel++; constelUp = true;
      glitter = def.star === 5 ? 10 : 2;
    } else {
      glitter = def.star === 5 ? 25 : 5;
    }
  }
  G.wish.starglitter += glitter;
  return { star: def.star, name: def.name, icon: def.el, kind: isNew ? 'Nhân vật MỚI' : (constelUp ? `Cung Mệnh C${hero.constel}` : 'Tối đa C6'), badge: isNew ? 'MỚI' : (glitter ? `+${glitter} Tinh Huy` : ''), isHero: true, heroId: def.id, color: def.star === 5 ? '#ffd45a' : '#c68aff' };
}

export function executeWish(G, bannerId, count) {
  const b = BANNERS.find((x) => x.id === bannerId);
  if (!b) return { error: 'Banner không tồn tại' };
  const ws = G.wish, fateKey = b.fate;
  if (ws[fateKey] < count) {
    const need = count - ws[fateKey], pCost = need * 160;
    if (G.primo < pCost) return { error: `Thiếu Nguyên Thạch (cần ${pCost}★ hoặc ${need} Mối Duyên)!` };
    G.primo -= pCost; ws[fateKey] += need;
  }
  ws[fateKey] -= count;
  const st = ws.pity[b.group];
  const results = [];

  for (let i = 0; i < count; i++) {
    st.p5++; st.p4++; ws.total++;
    const p5Val = prob5(b, st.p5), p4Val = prob4(b, st.p4);
    const r = Math.random();
    let star = 3;
    if (r < p5Val) star = 5;
    else if (r < p5Val + p4Val) star = 4;

    let item, pityShown = st.p5;
    if (star === 5) {
      st.p5 = 0;
      if (b.group === 'char') {
        const win50 = st.g5 || Math.random() < 0.5;
        if (win50) {
          st.g5 = false;
          item = grantHero(G, b.featured5);
        } else {
          st.g5 = true;
          const std5 = HERO_DEFS.filter((h) => h.star === 5 && h.id !== b.featured5);
          item = grantHero(G, pick(std5).id);
          item.lost50 = true;
        }
      } else if (b.group === 'weapon') {
        let wpId = null;
        if (st.pathPts >= 1 && st.pathTarget) {
          wpId = st.pathTarget; st.pathPts = 0; st.g5 = false;
        } else if (st.g5 || Math.random() < 0.75) {
          st.g5 = false;
          wpId = pick(b.featured5);
          if (wpId === st.pathTarget) st.pathPts = 0;
          else st.pathPts = Math.min(1, st.pathPts + 1);
        } else {
          st.g5 = true; st.pathPts = Math.min(1, st.pathPts + 1);
          const off = WEAPON_POOL.filter((w) => w.star === 5 && !b.featured5.includes(w.id));
          wpId = pick(off).id;
        }
        const wp = mkWp(WEAPON_POOL.find((w) => w.id === wpId));
        G.weapons.push(wp); ws.starglitter += 10;
        item = { star: 5, name: wp.name, icon: wp.type, kind: 'Vũ khí 5★', badge: wp.id === st.pathTarget ? 'ĐỊNH QUỸ' : '+10 Tinh Huy', wp };
      } else {
        // Standard
        if (Math.random() < 0.5) item = grantHero(G, pick(HERO_DEFS.filter((h) => h.star === 5)).id);
        else {
          const wp = mkWp(pick(WEAPON_POOL.filter((w) => w.star === 5)));
          G.weapons.push(wp); ws.starglitter += 10;
          item = { star: 5, name: wp.name, icon: wp.type, kind: 'Vũ khí 5★', badge: '+10 Tinh Huy', wp };
        }
      }
      // 5★ không reset 4★ pity trong Genshin trừ khi rơi cùng lượt
    } else if (star === 4) {
      st.p4 = 0;
      if (b.group === 'char') {
        const win4 = st.g4 || Math.random() < 0.5;
        if (win4) { st.g4 = false; item = grantHero(G, pick(b.featured4)); }
        else {
          st.g4 = true;
          if (Math.random() < 0.5) item = grantHero(G, pick(HERO_DEFS.filter((h) => h.star === 4 && !b.featured4.includes(h.id))).id);
          else { const wp = mkWp(pick(WEAPON_POOL.filter((w) => w.star === 4))); G.weapons.push(wp); ws.starglitter += 2; item = { star: 4, name: wp.name, icon: wp.type, kind: 'Vũ khí 4★', badge: '+2 Tinh Huy', wp }; }
        }
      } else {
        if (Math.random() < 0.65 || b.group === 'weapon') {
          const pool4 = b.group === 'weapon' ? WEAPON_POOL.filter((w) => w.star === 4 && (st.g4 || b.featured4.includes(w.id))) : WEAPON_POOL.filter((w) => w.star === 4);
          const wp = mkWp(pick(pool4)); G.weapons.push(wp); ws.starglitter += 2;
          item = { star: 4, name: wp.name, icon: wp.type, kind: 'Vũ khí 4★', badge: '+2 Tinh Huy', wp };
          st.g4 = false;
        } else {
          item = grantHero(G, pick(HERO_DEFS.filter((h) => h.star === 4)).id);
        }
      }
    } else {
      const wp = mkWp(pick(WEAPON_POOL.filter((w) => w.star === 3)));
      G.weapons.push(wp); ws.stardust += 15;
      item = { star: 3, name: wp.name, icon: wp.type, kind: 'Vũ khí 3★', badge: '+15 Tinh Trần', wp };
    }

    results.push({ ...item, pityAt: pityShown });
    ws.history.unshift({
      ts: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      banner: b.name, name: item.name, star: item.star, kind: item.kind, pity: star === 5 ? pityShown : st.p5,
    });
  }
  if (ws.history.length > 200) ws.history.length = 200;
  return { results, banner: b };
}
