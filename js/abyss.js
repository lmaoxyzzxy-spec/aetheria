'use strict';

/* ===== LA HOÀN THÂM CẢNH (12 TẦNG) · THÁP VÔ TẬN · PHƯỚC LÀNH ROGUELITE · THÀNH TỰU ===== */

export const ABYSS_BLESSINGS = [
  {
    id: 'bl_thunder_crit',
    name: 'Thiên Lôi Bạo Kích',
    icon: 'electro',
    color: '#c48aff',
    tier: 'S',
    desc: 'Mỗi đòn Bạo Kích giáng tia sét 165% ATK lên kẻ địch (hồi 0.8s).',
  },
  {
    id: 'bl_cd_haste',
    name: 'Kiếm Khí Vô Cực',
    icon: 'anemo',
    color: '#54e0b8',
    tier: 'S',
    desc: 'Giảm 35% hồi chiêu E / Q / V & tăng +30% tốc độ di chuyển.',
  },
  {
    id: 'bl_react_nova',
    name: 'Bão Tố Phản Ứng',
    icon: 'dendro',
    color: '#7be856',
    tier: 'S',
    desc: '+85% Sát Thương Phản Ứng Nguyên Tố & +180 Tinh Thông.',
  },
  {
    id: 'bl_blood_fury',
    name: 'Huyết Chiến Cuồng Nộ',
    icon: 'pyro',
    color: '#ff6452',
    tier: 'A',
    desc: '+38% Tấn Công (ATK) & Hút 12% HP theo sát thương gây ra.',
  },
  {
    id: 'bl_parry_god',
    name: 'Kiếm Thánh Phản Đòn',
    icon: 'geo',
    color: '#ffe066',
    tier: 'S',
    desc: 'Parry/Né Hoàn Hảo nổ sóng xung kích 380% ATK, hồi +35% Nộ & kéo dài Counter 6s.',
  },
  {
    id: 'bl_meteor_combo',
    name: 'Mưa Sao Băng Liên Hoàn',
    icon: 'pyro',
    color: '#ff9642',
    tier: 'A',
    desc: 'Mỗi 5 đòn Combo gọi thiên thạch Hỏa 250% ATK giáng vào mục tiêu.',
  },
  {
    id: 'bl_crit_crown',
    name: 'Vương Miện Tinh Tú',
    icon: 'crown',
    color: '#ffd86b',
    tier: 'S',
    desc: '+24% Tỷ Lệ Bạo Kích & +65% Sát Thương Bạo Kích.',
  },
  {
    id: 'bl_aegis_thorns',
    name: 'Kim Cương Bất Hoại',
    icon: 'shield',
    color: '#f5c452',
    tier: 'A',
    desc: 'Bọc Khiên 60% HP đầu mỗi đợt & tăng +45% Sát Thương khi còn Khiên.',
  },
  {
    id: 'bl_finisher_king',
    name: 'Hành Quyết Tối Thượng',
    icon: 'sword',
    color: '#ff5c8a',
    tier: 'S',
    desc: 'Đòn Kết Liễu [X] gây +80% ST, lan AoE 9m & làm mới ngay hồi chiêu E.',
  },
  {
    id: 'bl_energy_flood',
    name: 'Suối Nguồn Tinh Năng',
    icon: 'hydro',
    color: '#49b3ff',
    tier: 'A',
    desc: 'Tự hồi 6 Năng Lượng/giây cho cả đội & +45% Sát Thương Nộ Q.',
  },
  {
    id: 'bl_frost_shatter',
    name: 'Băng Phá Hư Không',
    icon: 'cryo',
    color: '#82e0ff',
    tier: 'A',
    desc: 'Đòn nặng & Phản ứng cộng thêm +55% ST lên mục tiêu đang Choáng hoặc Đóng Băng.',
  },
  {
    id: 'bl_glass_cannon',
    name: 'Tuyệt Đối Cuồng Chiến',
    icon: 'abyss',
    color: '#e078ff',
    tier: 'SS',
    desc: '+65% toàn bộ sát thương gây ra (nhưng nhận thêm +25% ST).',
  },
];

export const ABYSS_FLOORS = [
  {
    floor: 1, name: 'Khởi Nguồn Tinh Vực', subtitle: 'Thử nghiệm nguyên tố · 2 đợt',
    lvlAdd: 0, hpMult: 1.0, atkMult: 0.95, timeLimit: 110, time3: 55, time2: 80,
    waves: [['slime_anemo', 'slime_pyro', 'hilichurl'], ['slime_hydro', 'hilichurl', 'hili_archer']],
    firstRewards: { primo: 120, mora: 1500, items: { enhance_crystal: 3 } },
  },
  {
    floor: 2, name: 'Hành Lang Phong Lôi', subtitle: 'Quái nguyên tố hỗn hợp · 2 đợt',
    lvlAdd: 3, hpMult: 1.25, atkMult: 1.05, timeLimit: 110, time3: 55, time2: 80,
    waves: [['slime_electro', 'slime_hydro', 'hili_archer'], ['slime_cryo', 'hilichurl', 'slime_pyro']],
    firstRewards: { primo: 140, mora: 1800, items: { talent_book: 1, enhance_crystal: 3 } },
  },
  {
    floor: 3, name: 'Cổng Đá Cổ Đại', subtitle: 'Tinh anh đầu tiên · 2 đợt',
    lvlAdd: 6, hpMult: 1.5, atkMult: 1.15, timeLimit: 115, time3: 55, time2: 82,
    waves: [['hilichurl', 'hili_archer', 'mitachurl'], ['slime_cryo', 'slime_electro', 'mitachurl']],
    firstRewards: { primo: 160, mora: 2200, items: { astral_ore: 2, skill_scroll: 1 } },
  },
  {
    floor: 4, name: 'Thư Viện Băng Giá', subtitle: 'Pháp sư & Khiên Băng · 2 đợt',
    lvlAdd: 8, hpMult: 1.8, atkMult: 1.22, timeLimit: 120, time3: 65, time2: 90,
    waves: [['abyss_mage', 'slime_cryo', 'hili_archer'], ['mitachurl', 'abyss_mage', 'slime_hydro']],
    firstRewards: { primo: 180, mora: 2600, items: { abyss_shard: 2, talent_book: 2 } },
  },
  {
    floor: 5, name: 'Lò Rèn Di Tích', subtitle: 'Cơ giới cổ đại · 2 đợt',
    lvlAdd: 12, hpMult: 2.2, atkMult: 1.3, timeLimit: 125, time3: 65, time2: 92,
    waves: [['ruin_guard', 'slime_electro', 'hili_archer'], ['ruin_guard', 'mitachurl', 'abyss_mage']],
    firstRewards: { primo: 200, mora: 3200, items: { astral_ore: 3, enhance_crystal: 5 } },
  },
  {
    floor: 6, name: 'Điện Thờ Hư Không', subtitle: 'Kỵ Sĩ Hư Không xuất trận · 2 đợt',
    lvlAdd: 16, hpMult: 2.6, atkMult: 1.4, timeLimit: 130, time3: 65, time2: 95,
    waves: [['void_knight', 'hili_archer', 'slime_electro'], ['void_knight', 'ruin_guard', 'abyss_mage']],
    firstRewards: { primo: 260, mora: 4000, items: { skill_scroll: 2, abyss_shard: 3 }, artStar: 5 },
  },
  {
    floor: 7, name: 'Vòng Xoáy Luyện Ngục', subtitle: 'Liên hoàn Tinh Anh · 3 đợt',
    lvlAdd: 18, hpMult: 3.0, atkMult: 1.48, timeLimit: 140, time3: 75, time2: 105,
    waves: [['mitachurl', 'slime_pyro', 'abyss_mage'], ['void_knight', 'slime_cryo', 'hili_archer'], ['ruin_guard', 'void_knight']],
    firstRewards: { primo: 240, mora: 4500, items: { talent_book: 2, astral_ore: 4 } },
  },
  {
    floor: 8, name: 'Đấu Trường Chúa Tể', subtitle: 'Mini-Boss Chúa Tể Hư Không · 2 đợt',
    lvlAdd: 23, hpMult: 3.7, atkMult: 1.56, timeLimit: 145, time3: 75, time2: 108,
    waves: [['void_knight', 'abyss_mage', 'mitachurl'], ['event_overlord', 'slime_pyro']],
    firstRewards: { primo: 300, mora: 5500, items: { boss_core: 1, event_token: 20 } },
  },
  {
    floor: 9, name: 'Bão Tố song hành', subtitle: 'Siêu tinh anh & Boss · 2 đợt',
    lvlAdd: 28, hpMult: 4.5, atkMult: 1.65, timeLimit: 150, time3: 75, time2: 112,
    waves: [['ruin_guard', 'void_knight', 'abyss_mage'], ['event_overlord', 'void_knight']],
    firstRewards: { primo: 360, mora: 6500, items: { boss_core: 1, skill_scroll: 2, enhance_crystal: 6 }, artStar: 5 },
  },
  {
    floor: 10, name: 'Thánh Địa Vực Thẳm', subtitle: 'Diện kiến Thần Sứ Vực Sâu · 2 đợt',
    lvlAdd: 32, hpMult: 5.2, atkMult: 1.78, timeLimit: 160, time3: 85, time2: 122,
    waves: [['void_knight', 'void_knight', 'abyss_mage'], ['abyss_sovereign']],
    firstRewards: { primo: 400, mora: 8000, items: { boss_core: 2, abyss_shard: 4, talent_book: 3 } },
  },
  {
    floor: 11, name: 'Vực Sâu Hỗn Mang', subtitle: 'Áp lực tối thượng · 2 đợt',
    lvlAdd: 42, hpMult: 6.8, atkMult: 1.92, timeLimit: 165, time3: 85, time2: 125,
    waves: [['ruin_guard', 'void_knight', 'event_overlord'], ['abyss_sovereign', 'void_knight']],
    firstRewards: { primo: 480, mora: 10000, items: { boss_core: 2, skill_scroll: 3, astral_ore: 5 } },
  },
  {
    floor: 12, name: 'Ngai Vàng Tinh Tú', subtitle: 'SONG BOSS: Thần Sứ Aetherion & Cổ Long Dvalos!',
    lvlAdd: 50, hpMult: 8.2, atkMult: 2.1, timeLimit: 180, time3: 95, time2: 140,
    waves: [['void_knight', 'abyss_mage', 'ruin_guard'], ['abyss_sovereign', 'boss']],
    firstRewards: { primo: 800, mora: 15000, items: { boss_core: 4, abyss_shard: 6, skill_scroll: 4, event_token: 40 }, artStar: 5 },
  },
];

export const ABYSS_STAR_MILESTONES = [
  { need: 6,  name: 'Tân Binh Thâm Cảnh (6★)',     rewards: { primo: 200, mora: 3000, items: { enhance_crystal: 5 } } },
  { need: 12, name: 'Chiến Tướng Tinh Tú (12★)',   rewards: { primo: 320, mora: 5000, items: { talent_book: 3, skill_scroll: 1 }, artStar: 5 } },
  { need: 18, name: 'Kẻ Phá Vực Sâu (18★)',        rewards: { primo: 480, mora: 8000, items: { boss_core: 2, astral_ore: 5 } } },
  { need: 24, name: 'Bá Chủ La Hoàn (24★)',        rewards: { primo: 640, mora: 12000, items: { skill_scroll: 3, event_token: 30 }, artStar: 5 } },
  { need: 30, name: 'Thần Chiến Tinh Hà (30★)',    rewards: { primo: 800, mora: 16000, items: { boss_core: 3, abyss_shard: 6 }, intertwined: 3 } },
  { need: 36, name: 'Vô Thượng Chí Tôn (36★ MAX)', rewards: { primo: 1600, mora: 30000, items: { boss_core: 5, skill_scroll: 5, talent_book: 8 }, intertwined: 5, artStar: 5 } },
];

export function makeEndlessWaveDef(waveNum = 1) {
  const n = Math.max(1, Math.floor(waveNum));
  const hpMult = +(6.5 * Math.pow(1.22, n - 1)).toFixed(2);
  const atkMult = +(1.6 * Math.pow(1.10, n - 1)).toFixed(2);
  const lvlAdd = 20 + n * 6;
  const isBossWave = n % 3 === 0;
  let enemies;
  if (isBossWave) {
    enemies = n % 6 === 0
      ? ['abyss_sovereign', 'boss']
      : [n % 2 === 0 ? 'event_overlord' : 'abyss_sovereign', 'void_knight'];
  } else {
    const pool = ['void_knight', 'ruin_guard', 'abyss_mage', 'mitachurl'];
    const cnt = Math.min(4, 2 + Math.floor(n / 2));
    enemies = Array.from({ length: cnt }, (_, i) => pool[(n + i) % pool.length]);
  }
  return {
    wave: n,
    name: `Tháp Vô Tận · Đợt ${n}${isBossWave ? ' (BOSS)' : ''}`,
    lvlAdd, hpMult, atkMult, timeLimit: isBossWave ? 120 : 85,
    enemies,
    isBossWave,
    rewards: {
      primo: 60 + n * 20 + (isBossWave ? 80 : 0),
      mora: 1200 + n * 550,
      items: {
        event_token: 8 + Math.min(25, n * 2),
        enhance_crystal: isBossWave ? 4 : 2,
        ...(isBossWave ? { boss_core: 1, skill_scroll: 1 } : {}),
      },
      ...(isBossWave ? { artStar: 5 } : {}),
    },
  };
}

export function getBlessingDef(id) {
  return ABYSS_BLESSINGS.find((b) => b.id === id) || null;
}

export function rollBlessingChoices(ownedIds = [], count = 3) {
  const owned = new Set(ownedIds || []);
  const fresh = ABYSS_BLESSINGS.filter((b) => !owned.has(b.id));
  const src = fresh.length >= count ? [...fresh] : [...ABYSS_BLESSINGS];
  const out = [];
  while (out.length < count && src.length) {
    const idx = Math.floor(Math.random() * src.length);
    out.push(src.splice(idx, 1)[0]);
  }
  return out;
}

export function totalAbyssStars(abyss) {
  if (!abyss?.stars) return 0;
  return Object.values(abyss.stars).reduce((a, b) => a + (Number(b) || 0), 0);
}

export function defaultAbyssState() {
  return { bestFloor: 0, stars: {}, endlessBest: 0, claimedStarMilestones: {} };
}

export function defaultAchievementsState() {
  return { claimed: {} };
}

export const ACHIEVEMENTS = [
  {
    id: 'ach_first_blood', name: 'Thợ Săn Khởi Hành', desc: 'Tiêu diệt 10 quái vật trong thế giới mở.',
    primo: 80, mora: 1000,
    progress: (G) => ({ cur: Math.min(10, G.kills || 0), max: 10 }),
  },
  {
    id: 'ach_slayer_100', name: 'Bão Kiếm Diệt Quái', desc: 'Tiêu diệt tổng cộng 100 quái vật.',
    primo: 200, mora: 3500, title: 'Đao Thần Thảo Nguyên',
    progress: (G) => ({ cur: Math.min(100, G.kills || 0), max: 100 }),
  },
  {
    id: 'ach_combo_30', name: 'Liên Kích Vũ Bão', desc: 'Đạt chuỗi Combo 30 đòn liên tiếp (SSS).',
    primo: 120, mora: 2000,
    progress: (G) => ({ cur: Math.min(30, G.stats?.maxCombo || 0), max: 30 }),
  },
  {
    id: 'ach_combo_60', name: 'Vô Ảnh Liên Trảm', desc: 'Đạt chuỗi Combo 60 đòn liên tiếp.',
    primo: 240, mora: 4000, title: 'Bậc Thầy Liên Kích',
    progress: (G) => ({ cur: Math.min(60, G.stats?.maxCombo || 0), max: 60 }),
  },
  {
    id: 'ach_hit_10k', name: 'Đòn Đánh 10.000', desc: 'Gây 1 đòn sát thương đạt ít nhất 10.000.',
    primo: 120, mora: 2000,
    progress: (G) => ({ cur: Math.min(10000, G.stats?.maxHit || 0), max: 10000 }),
  },
  {
    id: 'ach_hit_50k', name: 'Nhất Kích Phá Thiên', desc: 'Gây 1 đòn sát thương đạt ít nhất 50.000.',
    primo: 260, mora: 5000,
    progress: (G) => ({ cur: Math.min(50000, G.stats?.maxHit || 0), max: 50000 }),
  },
  {
    id: 'ach_hit_150k', name: 'Thần Lực Hủy Diệt', desc: 'Gây 1 đòn sát thương đạt ít nhất 150.000.',
    primo: 480, mora: 10000, title: 'Phá Diệt Tinh Hà',
    progress: (G) => ({ cur: Math.min(150000, G.stats?.maxHit || 0), max: 150000 }),
  },
  {
    id: 'ach_parry_10', name: 'Kiếm Ý Phản Đòn', desc: 'Thực hiện thành công 10 lần Parry hoàn hảo.',
    primo: 160, mora: 2800, title: 'Bức Tường Thép',
    progress: (G) => ({ cur: Math.min(10, G.stats?.parries || 0), max: 10 }),
  },
  {
    id: 'ach_finisher_5', name: 'Lưỡi Đao Hành Quyết', desc: 'Tung ra 5 Đòn Kết Liễu Tuyệt Kỹ [X] lên kẻ địch choáng/đóng băng.',
    primo: 160, mora: 2800,
    progress: (G) => ({ cur: Math.min(5, G.stats?.finishers || 0), max: 5 }),
  },
  {
    id: 'ach_react_50', name: 'Đại Sư Nguyên Tố', desc: 'Kích hoạt 50 Phản Ứng Nguyên Tố.',
    primo: 180, mora: 3000,
    progress: (G) => ({ cur: Math.min(50, G.stats?.reactions || 0), max: 50 }),
  },
  {
    id: 'ach_abyss_6', name: 'Chinh Phục Nửa Chặng', desc: 'Vượt qua Tầng 6 La Hoàn Thâm Cảnh [H].',
    primo: 240, mora: 4000,
    progress: (G) => ({ cur: Math.min(6, G.abyss?.bestFloor || 0), max: 6 }),
  },
  {
    id: 'ach_abyss_12', name: 'Vương Giả Thâm Cảnh', desc: 'Vượt qua Tầng 12 Song Boss La Hoàn Thâm Cảnh!',
    primo: 640, mora: 12000, title: 'Chí Tôn Thâm Cảnh',
    progress: (G) => ({ cur: Math.min(12, G.abyss?.bestFloor || 0), max: 12 }),
  },
  {
    id: 'ach_abyss_36', name: 'Hoàn Mỹ 36 Sao', desc: 'Thu thập đủ 36/36 Sao La Hoàn Thâm Cảnh.',
    primo: 800, mora: 16000, title: 'Huyền Thoại 36 Sao',
    progress: (G) => ({ cur: Math.min(36, totalAbyssStars(G.abyss)), max: 36 }),
  },
  {
    id: 'ach_endless_5', name: 'Bất Khuất Vô Tận', desc: 'Chinh phục đến Đợt 5 trong Tháp Vô Tận [H].',
    primo: 320, mora: 6500, title: 'Chiến Thần Vô Tận',
    progress: (G) => ({ cur: Math.min(5, G.abyss?.endlessBest || 0), max: 5 }),
  },
];
