'use strict';
import { HERO_DEFS, WEAPON_POOL, ARTIFACT_SLOTS, ART_SETS, ART_SET_DEFS } from './data.js';
import { clamp, pick } from './core.js';

/* ===== HỆ THỐNG LỐI BUILD ĐỒ, LỰC CHIẾN (CP), SCALE QUÁI THEO SỨC MẠNH, CRAFT ĐỒ & CRAFT KỸ NĂNG ===== */

export const BUILD_PRESETS = [
  {
    id: 'crit_dps', name: 'Bạo Kích Hủy Diệt (Crit DPS)', set: 'Hồi Ức Bạo Kích', color: '#ff8a65',
    recSkill: 'sk_void_slash', recPassives: ['ps_crit_shock', 'ps_lifesteal'],
    desc: 'Tối đa hóa Tỷ Lệ Bạo & Sát Thương Bạo. Dồn sát thương cực lớn vào đòn kết N4 và Kỹ Năng Chế Tạo.',
  },
  {
    id: 'bruiser_vamp', name: 'Huyết Chiến Hấp Huyết (Bruiser)', set: 'Huyết Hỏa Hấp Huyết', color: '#ff5268',
    recSkill: 'sk_pyro_meteor', recPassives: ['ps_lifesteal', 'ps_aegis_wall'],
    desc: 'ATK cao kết hợp hút máu liên tục trên mỗi đòn đánh — cực bền bỉ khi đánh Boss & Đấu Trường nhiều đợt.',
  },
  {
    id: 'em_master', name: 'Tinh Thông Phản Ứng (EM Reaction)', set: 'Lôi Đình Tinh Thông', color: '#c48aff',
    recSkill: 'sk_electro_cut', recPassives: ['ps_energy_surge', 'ps_crit_shock'],
    desc: 'Cộng dồn Tinh Thông Nguyên Tố (EM) phóng đại Tan Chảy/Bốc Hơi/Quá Tải/Sum Suê & spam chiêu E nhanh.',
  },
  {
    id: 'tank_parry', name: 'Thiết Vệ Phản Đòn (Tank & Parry)', set: 'Thiên Nham Thiết Vệ', color: '#f5c452',
    recSkill: 'sk_geo_aegis', recPassives: ['ps_parry_bolt', 'ps_aegis_wall'],
    desc: 'HP/DEF siêu trâu, Đỡ Đòn giảm 90% sát thương & mỗi cú Perfect Parry nổ sóng Nham + tia sét phản công!',
  },
  {
    id: 'burst_spam', name: 'Nộ Khí Bão Tố (Burst Spam)', set: 'Bóng Hình Phong Thần', color: '#54e0b8',
    recSkill: 'sk_anemo_sing', recPassives: ['ps_energy_surge', 'ps_treasure'],
    desc: 'Nạp Nộ siêu tốc, hoàn lại 25% năng lượng sau mỗi lần dùng Q và tăng +35% sát thương Kỹ Năng Nộ.',
  },
  {
    id: 'speed_assassin', name: 'Truy Hồn Tốc Chiến (PvP Assassin)', set: 'Truy Hồn Tốc Chiến', color: '#6ee8ff',
    recSkill: 'sk_cryo_zero', recPassives: ['ps_parry_bolt', 'ps_crit_shock'],
    desc: 'Tốc chạy nhanh, ít tốn thể lực — Né Hoàn Hảo hoặc Parry bùng nổ +65% sát thương kết liễu trong PvP!',
  },
];

/* ----- 8 KỸ NĂNG CHỦ ĐỘNG CHẾ TẠO (Phím V / nút HUD #btn-v) + 6 KỸ NĂNG NỘI TẠI CHẾ TẠO (2 ô) ----- */
export const CRAFTED_ACTIVE_SKILLS = [
  {
    id: 'sk_pyro_meteor', name: 'Hỏa Ngục Thiên Thạch', el: 'pyro', star: 4, cd: 11, heavy: true,
    baseMult: 3.1, perLv: 0.36, desc: 'Triệu hồi 5 thiên thạch Hỏa giáng xuống thiêu rụi và gây CHOÁNG kẻ địch xung quanh!',
    craftMats: { crystal_ore: 3, slime_cond: 3, skill_scroll: 1 }, mora: 1200,
  },
  {
    id: 'sk_electro_cut', name: 'Lôi Kiếm Phân Thiên', el: 'electro', star: 4, cd: 10, heavy: true,
    baseMult: 3.25, perLv: 0.38, desc: 'Lao chém chớp nhoáng gọi chuỗi sét liên hoàn cắt nát mục tiêu và gây CHOÁNG nặng!',
    craftMats: { crystal_ore: 3, mask: 3, skill_scroll: 1 }, mora: 1200,
  },
  {
    id: 'sk_cryo_zero', name: 'Hàn Băng Tuyệt Vực', el: 'cryo', star: 4, cd: 11, heavy: true,
    baseMult: 2.95, perLv: 0.34, desc: 'Dựng 12 cột tinh thể băng đa diện đóng băng & làm choáng toàn bộ kẻ địch bán kính 9m!',
    craftMats: { crystal_ore: 3, mint: 4, skill_scroll: 1 }, mora: 1200,
  },
  {
    id: 'sk_geo_aegis', name: 'Thánh Khiên Phản Chấn', el: 'geo', star: 4, cd: 12, heavy: true,
    baseMult: 2.6, perLv: 0.30, desc: 'Bọc ngay Khiên Hoàng Kim 45% HP tối đa & dậm vỡ mặt đất gây CHOÁNG diện rộng!',
    craftMats: { crystal_ore: 4, astral_ore: 1, skill_scroll: 1 }, mora: 1400,
  },
  {
    id: 'sk_anemo_sing', name: 'Phong Bạo Thôn Phệ', el: 'anemo', star: 4, cd: 10, heavy: true,
    baseMult: 2.85, perLv: 0.34, desc: 'Tạo tâm bão gió cực mạnh hút toàn bộ quái vào giữa rồi kích nổ cột gió xoáy!',
    craftMats: { crystal_ore: 3, sweet_flower: 4, skill_scroll: 1 }, mora: 1200,
  },
  {
    id: 'sk_hydro_dragon', name: 'Thủy Long Cuồng Nộ', el: 'hydro', star: 4, cd: 12, heavy: false,
    baseMult: 2.75, perLv: 0.32, desc: 'Gọi 6 cột Thủy Long phun trào cực mạnh đồng thời hồi 26% HP cho toàn bộ đội hình!',
    craftMats: { crystal_ore: 3, astral_ore: 1, skill_scroll: 1 }, mora: 1400,
  },
  {
    id: 'sk_dendro_cage', name: 'Đằng Xà Độc Vực', el: 'dendro', star: 4, cd: 10, heavy: true,
    baseMult: 2.8, perLv: 0.33, desc: 'Mọc rừng dây leo sắc nhọn trói địch và sinh ngay 4 Hạt Thảo sẵn sàng nổ phản ứng!',
    craftMats: { sweet_flower: 3, mint: 3, skill_scroll: 1 }, mora: 1200,
  },
  {
    id: 'sk_void_slash', name: 'Tinh Tú Trảm Hư Không', el: 'electro', star: 5, cd: 14, heavy: true,
    baseMult: 4.5, perLv: 0.52, desc: 'Bí kỹ 5★ tối thượng: làm chậm thời gian, tung nhát chém chữ thập cắt không gian gây sát thương & CHOÁNG cực đại!',
    craftMats: { boss_core: 1, abyss_shard: 3, astral_ore: 3, skill_scroll: 2 }, mora: 3800,
  },
];

export const CRAFTED_PASSIVE_SKILLS = [
  {
    id: 'ps_lifesteal', name: 'Huyết Chiến Hấp Huyết', color: '#ff5268', star: 4,
    desc: (lv) => `Hút ${Math.round((4 + (lv - 1) * 0.7) * 10) / 10}% HP trên mọi đòn đánh trúng địch.`,
    craftMats: { slime_cond: 4, mask: 3, skill_scroll: 1 }, mora: 1100,
  },
  {
    id: 'ps_parry_bolt', name: 'Lôi Nhãn Phản Kích', color: '#ffe46b', star: 4,
    desc: (lv) => `Perfect Parry & Né Hoàn Hảo giáng tia sét phản công gây ${160 + (lv - 1) * 28}% ATK & giảm 2s hồi chiêu E.`,
    craftMats: { crystal_ore: 3, astral_ore: 1, skill_scroll: 1 }, mora: 1300,
  },
  {
    id: 'ps_crit_shock', name: 'Bạo Kích Chấn Động', color: '#ff8a65', star: 5,
    desc: (lv) => `+${8 + (lv - 1) * 2}% Tỷ Lệ Bạo & +${18 + (lv - 1) * 4}% ST Bạo; đòn bạo kích tạo sóng chấn động nhỏ!`,
    craftMats: { abyss_shard: 2, astral_ore: 2, skill_scroll: 1 }, mora: 2200,
  },
  {
    id: 'ps_energy_surge', name: 'Nộ Khí Trào Dâng', color: '#54e0b8', star: 4,
    desc: (lv) => `+${25 + (lv - 1) * 5}% Hiệu Quả Nạp Năng Lượng & tự hồi +${(1.2 + (lv - 1) * 0.35).toFixed(1)} NL/giây.`,
    craftMats: { crystal_ore: 3, talent_book: 1, skill_scroll: 1 }, mora: 1300,
  },
  {
    id: 'ps_aegis_wall', name: 'Thiết Bích Bất Hoại', color: '#f5c452', star: 4,
    desc: (lv) => `+${18 + (lv - 1) * 4}% DEF & giảm ${20 + (lv - 1) * 3}% thể lực tiêu hao khi Đỡ Đòn (Block).`,
    craftMats: { crystal_ore: 4, mask: 3, skill_scroll: 1 }, mora: 1200,
  },
  {
    id: 'ps_treasure', name: 'Thợ Săn Kho Báu', color: '#8cf7a4', star: 4,
    desc: (lv) => `+${30 + (lv - 1) * 10}% Mora rơi ra & tăng mạnh tỷ lệ rớt Quặng Tinh Tú / Thánh Di Vật từ quái!`,
    craftMats: { sweet_flower: 4, astral_ore: 1, skill_scroll: 1 }, mora: 1200,
  },
];

/* ----- CÔNG THỨC RÈN VŨ KHÍ (3★ → 5★) ----- */
export const WEAPON_RECIPES = [
  { wpId: 'w_iron_3', mora: 400, mats: { crystal_ore: 2, mask: 2 } },
  { wpId: 'w_old_clay_3', mora: 400, mats: { crystal_ore: 2, slime_cond: 2 } },
  { wpId: 'w_hunter_3', mora: 400, mats: { crystal_ore: 2, sweet_flower: 2 } },
  { wpId: 'w_app_3', mora: 400, mats: { crystal_ore: 2, mint: 2 } },
  { wpId: 'w_forge_wind', mora: 1600, mats: { crystal_ore: 4, astral_ore: 2, mask: 3 } },
  { wpId: 'w_forge_magma', mora: 1600, mats: { crystal_ore: 4, astral_ore: 2, slime_cond: 3 } },
  { wpId: 'w_forge_frost', mora: 1600, mats: { crystal_ore: 4, astral_ore: 2, mint: 3 } },
  { wpId: 'w_forge_void', mora: 1600, mats: { crystal_ore: 4, abyss_shard: 2, astral_ore: 1 } },
  { wpId: 'w_forge_astral_sword', mora: 4800, mats: { boss_core: 2, astral_ore: 5, abyss_shard: 4, crystal_ore: 6 } },
  { wpId: 'w_forge_dragon_clay', mora: 4800, mats: { boss_core: 2, astral_ore: 5, abyss_shard: 4, mask: 6 } },
  { wpId: 'w_forge_star_bow', mora: 4800, mats: { boss_core: 2, astral_ore: 5, abyss_shard: 4, enhance_crystal: 4 } },
  { wpId: 'w_forge_abyss_orb', mora: 4800, mats: { boss_core: 2, astral_ore: 5, abyss_shard: 5, talent_book: 2 } },
];

export const ALCHEMY_RECIPES = [
  { id: 'elixir_crit', mora: 350, mats: { sweet_flower: 2, astral_ore: 1 } },
  { id: 'oil_elem', mora: 350, mats: { slime_cond: 2, crystal_ore: 1 } },
  { id: 'tonic_aegis', mora: 400, mats: { sunset_fruit: 2, crystal_ore: 2 } },
  { id: 'draught_energy', mora: 500, mats: { mint: 2, abyss_shard: 1 } },
];

const SUB_POOL = [
  { stat: 'hp', base: 95 },
  { stat: 'atk', base: 14 },
  { stat: 'def', base: 12 },
  { stat: 'crit', base: 2.6 },
  { stat: 'critDmg', base: 5.5 },
  { stat: 'em', base: 18 },
  { stat: 'er', base: 5.0 },
];

export function rollArtifact(setName, slotId, star = 4) {
  const sl = ARTIFACT_SLOTS.find((s) => s.id === slotId) || ARTIFACT_SLOTS[0];
  const st = ART_SET_DEFS[setName] ? setName : pick(ART_SETS);
  const mainStat = sl.stat;
  const baseMap = { hp: star * 145, atk: star * 20, er: star * 6, em: star * 20, crit: star * 3.2 };
  const val = Math.round((baseMap[mainStat] || star * 18) * 10) / 10;
  const subCount = star >= 5 ? 3 : star >= 4 ? 2 : 1;
  const subs = [];
  const used = new Set([mainStat]);
  for (let i = 0; i < subCount; i++) {
    const avail = SUB_POOL.filter((x) => !used.has(x.stat));
    if (!avail.length) break;
    const sp = pick(avail);
    used.add(sp.stat);
    subs.push({ stat: sp.stat, val: Math.round(sp.base * (0.7 + star * 0.16) * (0.85 + Math.random() * 0.35) * 10) / 10 });
  }
  return {
    uid: `art_${Date.now().toString(36)}_${Math.floor(Math.random() * 9999)}`,
    name: `${st} · ${sl.name}`,
    set: st,
    slot: sl.id,
    star,
    stat: mainStat,
    val,
    subs,
    enh: 0,
  };
}

export function artifactMainVal(a) {
  if (!a) return 0;
  const enh = a.enh || 0;
  return Math.round(a.val * (1 + enh * 0.14) * 10) / 10;
}

export function weaponAtkVal(w) {
  if (!w) return 0;
  const lv = w.lvl || 1, ref = w.refine || 1;
  return Math.round(w.atk * (1 + (lv - 1) * 0.16) * (1 + (ref - 1) * 0.08));
}

export function weaponCritVal(w) {
  if (!w) return 0;
  const lv = w.lvl || 1, ref = w.refine || 1;
  return (w.crit || 0) * (1 + (lv - 1) * 0.05) + (ref - 1) * 0.015;
}

export function getSkillDef(id) {
  return CRAFTED_ACTIVE_SKILLS.find((s) => s.id === id) || null;
}
export function getPassiveDef(id) {
  return CRAFTED_PASSIVE_SKILLS.find((p) => p.id === id) || null;
}

/* ----- CỘNG HƯỞNG NGUYÊN TỐ ĐỘI HÌNH (TEAM ELEMENTAL RESONANCES) ----- */
export function computePartyResonances(G) {
  const party = (G?.party || []).filter(Boolean);
  if (!party.length) return [];
  const counts = {};
  party.forEach((h) => {
    const def = HERO_DEFS.find((d) => d.id === h.id);
    if (def?.el) counts[def.el] = (counts[def.el] || 0) + 1;
  });
  const res = [];
  if ((counts.pyro || 0) >= 2) res.push({ id: 'res_pyro', name: 'Nhiệt Hỏa Cộng Hưởng', color: '#ff7847', desc: '+25% ATK', atkPct: 0.25 });
  if ((counts.hydro || 0) >= 2) res.push({ id: 'res_hydro', name: 'Thủy Lưu Cộng Hưởng', color: '#49b3ff', desc: '+25% HP & +5% Hút máu', hpPct: 0.25, lifesteal: 0.05 });
  if ((counts.anemo || 0) >= 2) res.push({ id: 'res_anemo', name: 'Phong Tốc Cộng Hưởng', color: '#54e0b8', desc: '+15% Tốc chạy & -15% Hồi E', speedMult: 0.15, eCdMult: 0.85 });
  if ((counts.electro || 0) >= 2) res.push({ id: 'res_electro', name: 'Cường Lôi Cộng Hưởng', color: '#c48aff', desc: '+35% Hiệu Quả Nạp Nộ', er: 0.35 });
  if ((counts.cryo || 0) >= 2) res.push({ id: 'res_cryo', name: 'Hàn Băng Cộng Hưởng', color: '#82e0ff', desc: '+15% Tỷ Lệ Bạo Kích', crit: 0.15 });
  if ((counts.geo || 0) >= 2) res.push({ id: 'res_geo', name: 'Kiên Nham Cộng Hưởng', color: '#f2c45a', desc: '+25% DEF & +15% ATK', defPct: 0.25, atkPct: 0.15 });
  if (party.length >= 4 && Object.keys(counts).length >= 4) {
    res.push({ id: 'res_all', name: 'Tứ Hành Hòa Hợp', color: '#ffe48c', desc: '+22% ST Phản Ứng · +15% DEF · +12% ATK', reactMult: 0.22, defPct: 0.15, atkPct: 0.12 });
  }
  return res;
}

/* ----- TÍNH TOÁN CHỈ SỐ HOÀN CHỈNH CỦA NHÂN VẬT (GỒM BUILD BỘ THÁNH DI VẬT + VŨ KHÍ + NỘI TẠI + CỘNG HƯỞNG + THỜI TIẾT + PHƯỚC LÀNH THÂM CẢNH) ----- */
export function computeHeroDerived(h, G) {
  const def = HERO_DEFS.find((d) => d.id === h.id) || HERO_DEFS[0];
  const lvScale = 1 + (h.lvl - 1) * 0.145 + (h.constel || 0) * 0.11;
  let hpFlat = 0, hpPct = 0, atkFlat = 0, atkPct = 0, defFlat = 0, defPct = 0;
  let crit = 0.12, critDmg = 0.65, em = 0, er = 1.0, lifesteal = 0;
  let speedMult = 1.0, stamCostMult = 1.0, blockMitigation = 0.78, eCdMult = 1.0, qDmgMult = 1.0, reactMult = 1.0;

  // Vũ khí
  const wp = h.weapon;
  if (wp) {
    atkFlat += weaponAtkVal(wp);
    crit += weaponCritVal(wp);
    if (wp.critDmg) critDmg += wp.critDmg * (1 + ((wp.refine || 1) - 1) * 0.15);
    if (wp.em) em += wp.em * (1 + ((wp.refine || 1) - 1) * 0.15);
    if (wp.er) er += wp.er * (1 + ((wp.refine || 1) - 1) * 0.15);
    if (wp.lifesteal) lifesteal += wp.lifesteal * (1 + ((wp.refine || 1) - 1) * 0.2);
  }

  // Thánh Di Vật + Bộ 2 / 4 Món
  const setCounts = {};
  Object.values(h.arts || {}).forEach((a) => {
    if (!a) return;
    if (a.set) setCounts[a.set] = (setCounts[a.set] || 0) + 1;
    const applyStat = (st, v) => {
      if (st === 'hp') hpFlat += v;
      else if (st === 'atk') atkFlat += v;
      else if (st === 'def') defFlat += v;
      else if (st === 'crit') crit += v / 100;
      else if (st === 'critDmg') critDmg += v / 100;
      else if (st === 'em') em += v;
      else if (st === 'er') er += v / 100;
    };
    applyStat(a.stat, artifactMainVal(a));
    (a.subs || []).forEach((s) => applyStat(s.stat, s.val));
  });

  const activeSets = [];
  Object.entries(setCounts).forEach(([setName, cnt]) => {
    if (cnt >= 2) activeSets.push({ name: setName, count: cnt >= 4 ? 4 : 2 });
    if (setName === 'Hồi Ức Bạo Kích') {
      if (cnt >= 2) crit += 0.12;
      if (cnt >= 4) critDmg += 0.40;
    } else if (setName === 'Huyết Hỏa Hấp Huyết') {
      if (cnt >= 2) atkPct += 0.22;
      if (cnt >= 4) lifesteal += 0.06;
    } else if (setName === 'Lôi Đình Tinh Thông') {
      if (cnt >= 2) em += 120;
      if (cnt >= 4) { reactMult += 0.45; eCdMult *= 0.80; }
    } else if (setName === 'Thiên Nham Thiết Vệ') {
      if (cnt >= 2) { hpPct += 0.28; defPct += 0.25; }
      if (cnt >= 4) blockMitigation = 0.90;
    } else if (setName === 'Bóng Hình Phong Thần') {
      if (cnt >= 2) er += 0.35;
      if (cnt >= 4) qDmgMult += 0.35;
    } else if (setName === 'Truy Hồn Tốc Chiến') {
      if (cnt >= 2) { speedMult += 0.16; stamCostMult *= 0.75; }
    }
  });

  // Nội tại chế tạo (tối đa 2 ô trên G.skills)
  const eqPass = G?.skills?.passives || [];
  const skLv = G?.skills?.levels || {};
  eqPass.forEach((pid) => {
    const lv = skLv[pid] || 1;
    if (pid === 'ps_lifesteal') lifesteal += (4 + (lv - 1) * 0.7) / 100;
    if (pid === 'ps_crit_shock') { crit += (8 + (lv - 1) * 2) / 100; critDmg += (18 + (lv - 1) * 4) / 100; }
    if (pid === 'ps_energy_surge') er += (25 + (lv - 1) * 5) / 100;
    if (pid === 'ps_aegis_wall') { defPct += (18 + (lv - 1) * 4) / 100; stamCostMult *= clamp(1 - (20 + (lv - 1) * 3) / 100, 0.4, 1); }
  });

  // Cộng Hưởng Nguyên Tố Đội Hình
  const resonances = computePartyResonances(G);
  resonances.forEach((r) => {
    if (r.atkPct) atkPct += r.atkPct;
    if (r.hpPct) hpPct += r.hpPct;
    if (r.defPct) defPct += r.defPct;
    if (r.crit) crit += r.crit;
    if (r.er) er += r.er;
    if (r.lifesteal) lifesteal += r.lifesteal;
    if (r.speedMult) speedMult += r.speedMult;
    if (r.eCdMult) eCdMult *= r.eCdMult;
    if (r.reactMult) reactMult += r.reactMult;
  });

  // Thời tiết động
  if (G?.weather === 'meteor') { crit += 0.15; er += 0.30; }

  // Phước Lành Roguelite trong La Hoàn Thâm Cảnh
  const bless = G?.abyssRun?.blessings || [];
  if (bless.includes('bl_cd_haste')) { eCdMult *= 0.65; speedMult += 0.30; }
  if (bless.includes('bl_react_nova')) { reactMult += 0.85; em += 180; }
  if (bless.includes('bl_blood_fury')) { atkPct += 0.38; lifesteal += 0.12; }
  if (bless.includes('bl_crit_crown')) { crit += 0.24; critDmg += 0.65; }
  if (bless.includes('bl_energy_flood')) { qDmgMult += 0.45; }

  // Dược phẩm Buff đang kích hoạt
  if (G?.critBuffT > 0) { crit += 0.22; critDmg += 0.35; }
  if (G?.emBuffT > 0) { em += 120; reactMult += 0.35; }

  const maxHp = Math.round((def.baseHp * lvScale + hpFlat) * (1 + hpPct));
  const atk = Math.round((def.baseAtk * lvScale + atkFlat) * (1 + atkPct));
  const defVal = Math.round((def.baseDef * lvScale + defFlat) * (1 + defPct));
  crit = clamp(crit, 0.05, 0.99);

  const talSum = ((h.talents?.na || 1) + (h.talents?.e || 1) + (h.talents?.q || 1)) - 3;
  const cp = Math.round(
    maxHp * 0.14 +
    atk * 2.15 +
    defVal * 0.9 +
    crit * 480 +
    critDmg * 260 +
    em * 1.15 +
    (er - 1) * 260 +
    talSum * 42 +
    activeSets.reduce((acc, s) => acc + (s.count >= 4 ? 190 : 80), 0)
  );

  return {
    maxHp, atk, def: defVal, crit, critDmg, em: Math.round(em), er, lifesteal,
    speedMult, stamCostMult, blockMitigation, eCdMult, qDmgMult, reactMult,
    activeSets, setCounts, resonances, cp,
  };
}

/* ----- TÍNH LỰC CHIẾN (CP) & CẤP THẾ GIỚI (WL) CỦA NGƯỜI CHƠI — QUÁI TRONG MAP SCALE TỈ LỆ THUẬN! ----- */
export function calcPlayerPower(G) {
  if (!G?.party?.length) return { cp: 420, wl: 0, scaleLvlAdd: 0, hpMult: 1, atkMult: 1, rewardMult: 1 };
  const cps = G.party.map((h) => h.cp || computeHeroDerived(h, G).cp);
  const maxCp = Math.max(...cps);
  const avgCp = cps.reduce((a, b) => a + b, 0) / cps.length;
  const skBonus = (G.skills?.active ? (G.skills.levels?.[G.skills.active] || 1) * 45 : 0) +
    (G.skills?.passives?.length || 0) * 85;
  const cp = Math.round(maxCp * 0.68 + avgCp * 0.32 + Math.max(0, (G.ar || 1) - 1) * 24 + skBonus);

  // Baseline tân thủ tay trắng (Lữ Khách Lv.1 + Kiếm Cùn): CP ~ 758 => WL 0, scale 1.0x!
  const powerDelta = Math.max(0, cp - 760);
  const wl = clamp(Math.floor(powerDelta / 580), 0, 9);
  // Cấp quái tăng liên tục tỉ lệ thuận với Lực Chiến người chơi!
  const scaleLvlAdd = Math.floor(powerDelta / 120);
  const hpMult = 1 + powerDelta / 620;
  const atkMult = 1 + powerDelta / 920;
  const rewardMult = 1 + powerDelta / 780;
  return { cp, wl, scaleLvlAdd, hpMult, atkMult, rewardMult };
}

export function computeScaledEnemyStats(def, power) {
  const p = power || { scaleLvlAdd: 0, hpMult: 1, atkMult: 1, rewardMult: 1 };
  const lvl = clamp(def.lvl + p.scaleLvlAdd, 1, 120);
  const maxHp = Math.round(def.hp * p.hpMult);
  const atk = Math.round(def.atk * p.atkMult);
  const maxShield = def.shield ? Math.round(def.shield * (1 + (p.hpMult - 1) * 0.65)) : 0;
  const mora = Math.round(def.mora * p.rewardMult);
  const ar = Math.round(def.ar * (1 + (p.rewardMult - 1) * 0.45));
  return { lvl, maxHp, atk, maxShield, mora, ar };
}

export function defaultSkillsState() {
  return { owned: [], levels: {}, active: null, passives: [], activeCd: 0 };
}

export function hasSet4(h, setName) {
  return (h?.setCounts?.[setName] || 0) >= 4;
}

export function getPassiveLevel(G, pid) {
  if (!G?.skills?.passives?.includes(pid)) return 0;
  return G.skills.levels?.[pid] || 1;
}
