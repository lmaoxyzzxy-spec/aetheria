'use strict';

export const ELEMENTS = {
  anemo: { name: 'Gió', color: '#54e0b8', hex: 0x54e0b8, icon: 'anemo', badge: '🌪️' },
  pyro: { name: 'Hỏa', color: '#ff7847', hex: 0xff7847, icon: 'pyro', badge: '🔥' },
  cryo: { name: 'Băng', color: '#82e0ff', hex: 0x82e0ff, icon: 'cryo', badge: '❄️' },
  electro: { name: 'Lôi', color: '#c48aff', hex: 0xc48aff, icon: 'electro', badge: '⚡' },
  hydro: { name: 'Thủy', color: '#49b3ff', hex: 0x49b3ff, icon: 'hydro', badge: '💧' },
};

/* 6 Phân vùng thế giới mở */
export const ZONES = [
  { id: 0, name: 'Thảo Nguyên Gió', sub: 'Vùng đồng cỏ tràn nắng · Cấp 1–6', music: 'meadow', fogHex: 0xc6e4fa, fogD: 0.0042 },
  { id: 1, name: 'Thành Phong Lĩnh', sub: 'Kinh đô của gió & tự do · An toàn', music: 'city', fogHex: 0xd4eafc, fogD: 0.0036 },
  { id: 2, name: 'Hồ Ánh Sao & Đảo Mộng', sub: 'Mặt nước pha lê lấp lánh · Cấp 4–9', music: 'meadow', fogHex: 0xbde2f7, fogD: 0.004 },
  { id: 3, name: 'Vách Đá Hoàng Kim', sub: 'Rừng phong thu & trụ đá · Cấp 9–14', music: 'crag', fogHex: 0xf4dcbe, fogD: 0.0044 },
  { id: 4, name: 'Đỉnh Băng Giá', sub: 'Núi tuyết vĩnh cửu · Cấp 14–18', music: 'snow', fogHex: 0xdcebf7, fogD: 0.005 },
  { id: 5, name: 'Vực Hư Không', sub: 'Đấu trường Cổ Long · Cấp 20 Boss', music: 'void', fogHex: 0x49355c, fogD: 0.0056 },
];

/* 4 Nhân vật đội hình (chuyển nhanh bằng phím 1 / 2 / 3 / 4) */
export const HERO_DEFS = [
  {
    id: 'traveler', key: '1', name: 'Lữ Khách', title: 'Người Du Hành Gió', el: 'anemo', wType: 'sword',
    baseHp: 1120, baseAtk: 132, baseDef: 72, hair: 0xf3dfad, outfit: 0xeef1f7, accent: 0x48cfa8, cape: 0x35b89a,
    eName: 'Phong Toàn Trảm', eCd: 5.0, eCost: 0, eDesc: 'Tụ gió xoay hút quái quanh thân và chém bùng bão ngọc lục bảo (Áp ấn Gió).',
    qName: 'Lốc Xoáy Thiên Không', qCd: 12.0, qCost: 50, qDesc: 'Triệu hồi cơn lốc khổng lồ cuốn phăng mọi kẻ địch phía trước, khuếch tán nguyên tố!',
  },
  {
    id: 'diemly', key: '2', name: 'Diễm Ly', title: 'Kỵ Sĩ Hỏa Long', el: 'pyro', wType: 'claymore',
    baseHp: 1280, baseAtk: 158, baseDef: 80, hair: 0xcf2f38, outfit: 0x3a2024, accent: 0xff7042, cape: 0xb8242e,
    eName: 'Bạo Hỏa Trảm', eCd: 5.5, eCost: 0, eDesc: 'Giáng đại kiếm lửa xuống mặt đất tạo sóng nổ Hỏa, dễ kích Tan Chảy / Quá Tải.',
    qName: 'Phượng Hoàng Nộ Hỏa', qCd: 13.0, qCost: 60, qDesc: 'Phóng luồng sóng lửa phượng hoàng rực cháy càn quét diện rộng phía trước.',
  },
  {
    id: 'bangdao', key: '3', name: 'Băng Dao', title: 'Xạ Thủ Tuyết Sơn', el: 'cryo', wType: 'bow',
    baseHp: 980, baseAtk: 146, baseDef: 64, hair: 0x9ed8f5, outfit: 0x263f66, accent: 0x72e2ff, cape: 0x4fa6e0,
    eName: 'Mưa Băng Tiễn', eCd: 6.0, eCost: 0, eDesc: 'Bắn chùm 5 mũi tên băng parabol xuyên mục tiêu (Áp ấn Băng).',
    qName: 'Bão Tuyết Vĩnh Hằng', qCd: 13.0, qCost: 55, qDesc: 'Mở đài hoa sen băng khổng lồ đóng băng & gây sát thương Băng liên tục.',
  },
  {
    id: 'loivan', key: '4', name: 'Lôi Vân', title: 'Pháp Sư Tinh Lôi', el: 'electro', wType: 'catalyst',
    baseHp: 920, baseAtk: 162, baseDef: 60, hair: 0x5c3a8e, outfit: 0x2d1f47, accent: 0xc880ff, cape: 0x6a3cb5,
    eName: 'Lôi Quang Cầu', eCd: 5.0, eCost: 0, eDesc: 'Gọi tia sét tím truy kích tối đa 3 quái gần nhất (Áp ấn Lôi).',
    qName: 'Thiên Lôi Phán Quyết', qCd: 14.0, qCost: 60, qDesc: 'Giáng cơn mưa 6 tia thiên lôi nối tiếp nổ diện rộng quanh mục tiêu!',
  },
];

/* 12 Điểm Dịch Chuyển (6 mở sẵn/dễ mở) */
export const WAYPOINTS = [
  { id: 'wp_meadow', name: 'Cổng Thảo Nguyên Gió', x: 0, z: 22, unlocked: true, zone: 0 },
  { id: 'wp_city', name: 'Quảng Trường Phong Lĩnh', x: -58, z: -20, unlocked: false, zone: 1 },
  { id: 'wp_isle', name: 'Đảo Mộng Hồ Ánh Sao', x: 46, z: -26, unlocked: false, zone: 2 },
  { id: 'wp_crag', name: 'Đỉnh Đá Hoàng Kim', x: 84, z: 68, unlocked: false, zone: 3 },
  { id: 'wp_snow', name: 'Trại Băng Giá', x: -24, z: -92, unlocked: false, zone: 4 },
  { id: 'wp_void', name: 'Cổng Vực Hư Không', x: 96, z: -92, unlocked: false, zone: 5 },
];

export const WEAPON_POOL = [
  { id: 'w_wind_blade', name: 'Phong Ngâm Kiếm', type: 'sword', star: 4, atk: 42, crit: 0.08, desc: 'Tăng sát thương Gió & đánh thường.' },
  { id: 'w_sky_blade', name: 'Thiên Không Thần Kiếm', type: 'sword', star: 5, atk: 76, crit: 0.16, desc: 'Ánh sáng bầu trời, bạo kích & tốc đánh vượt trội.' },
  { id: 'w_flame_clay', name: 'Đại Kiếm Xích Hỏa', type: 'claymore', star: 4, atk: 48, crit: 0.06, desc: 'Nung trong lò đá Hoàng Kim.' },
  { id: 'w_wolf_grav', name: 'Lang Mạt Đại Kiếm', type: 'claymore', star: 5, atk: 88, crit: 0.14, desc: 'Uy lực nghiền nát giáp quái.' },
  { id: 'w_frost_bow', name: 'Cung Tuyết Ngân', type: 'bow', star: 4, atk: 44, crit: 0.1, desc: 'Mũi tên bay xa và sắc bén.' },
  { id: 'w_amos_bow', name: 'Cung Tinh Hà', type: 'bow', star: 5, atk: 80, crit: 0.18, desc: 'Ánh sao dẫn lối mọi mũi tên.' },
  { id: 'w_storm_orb', name: 'Pháp Khí Lôi Ngâm', type: 'catalyst', star: 4, atk: 45, crit: 0.09, desc: 'Tích tụ điện trường cường độ cao.' },
  { id: 'w_atlas_orb', name: 'Thiên Lôi Điển Tịch', type: 'catalyst', star: 5, atk: 84, crit: 0.17, desc: 'Khuếch đại sát thương phản ứng nguyên tố.' },
  { id: 'w_iron_3', name: 'Vũ Khí Sắt Chuẩn', type: 'sword', star: 3, atk: 24, crit: 0.02, desc: 'Bền bỉ, đáng tin cậy cho tân thủ.' },
  { id: 'w_old_clay_3', name: 'Đại Kiếm Cổ', type: 'claymore', star: 3, atk: 28, crit: 0.02, desc: 'Vũ khí hạng nặng cơ bản.' },
  { id: 'w_hunter_3', name: 'Cung Thợ Săn', type: 'bow', star: 3, atk: 25, crit: 0.03, desc: 'Cung gỗ nhẹ, dễ ngắm.' },
  { id: 'w_app_3', name: 'Ngọc Pháp Sư', type: 'catalyst', star: 3, atk: 25, crit: 0.03, desc: 'Ngọc tập sự phát sáng nhẹ.' },
];

export const ARTIFACT_SLOTS = [
  { id: 'flower', name: 'Hoa Sinh Mệnh', icon: 'flower', stat: 'hp' },
  { id: 'plume', name: 'Lông Vũ', icon: 'feather', stat: 'atk' },
  { id: 'goblet', name: 'Ly Nguyên Tố', icon: 'goblet', stat: 'em' },
  { id: 'crown', name: 'Nón Lý Trí', icon: 'crown', stat: 'crit' },
];
export const ART_SETS = ['Gió Tự Do', 'Lửa Rực Cháy', 'Băng Vĩnh Cửu', 'Lôi Cổ Đại'];

export const ITEMS = {
  sweet_flower: { name: 'Hoa Ngọt', color: '#ffd966', desc: 'Dùng để nấu gà nướng & hồi máu.' },
  mint: { name: 'Bạc Hà', color: '#70f2cb', desc: 'Thảo dược thơm mát mọc khắp thảo nguyên.' },
  sunset_fruit: { name: 'Quả Hoàng Hôn', color: '#ff965a', desc: 'Trái ngọt hồi nhẹ sinh lực.' },
  crystal_ore: { name: 'Tinh Thể Quặng', color: '#7cd4ff', desc: 'Nguyên liệu cường hóa vũ khí.' },
  mask: { name: 'Mặt Nạ Vỡ', color: '#e6d8bd', desc: 'Chiến lợi phẩm từ Bộ Tộc Mặt Nạ.' },
  slime_cond: { name: 'Tinh Chất Slime', color: '#6ee8b8', desc: 'Dùng nâng cấp nhân vật.' },
  roast_fowl: { name: 'Gà Nướng Hoa Ngọt', color: '#ffbc6b', food: true, heal: 0.45, desc: 'Hồi 45% máu cho cả đội.' },
  mint_jelly: { name: 'Thạch Bạc Hà Gió', color: '#7cf7d0', food: true, stam: 80, heal: 0.25, desc: 'Hồi 25% máu & 80 thể lực.' },
  sun_juice: { name: 'Trà Hoàng Hôn', color: '#ff8a5e', food: true, atkBuff: 0.28, desc: '+28% Tấn công trong 30 giây.' },
};

export const COOK_RECIPES = [
  { id: 'roast_fowl', name: 'Gà Nướng Hoa Ngọt', mats: { sweet_flower: 2 }, desc: 'Hồi 45% HP cho nhân vật đang dùng.' },
  { id: 'mint_jelly', name: 'Thạch Bạc Hà Gió', mats: { mint: 2 }, desc: 'Hồi 25% HP & hồi 80 Thể lực.' },
  { id: 'sun_juice', name: 'Trà Hoàng Hôn', mats: { sunset_fruit: 2, mint: 1 }, desc: '+28% ATK toàn đội trong 30 giây.' },
];

export const ENEMY_DEFS = {
  slime_anemo: { name: 'Slime Gió', lvl: 2, hp: 360, atk: 54, el: 'anemo', r: 0.78, ar: 25, mora: 140, drops: ['slime_cond'] },
  slime_pyro: { name: 'Slime Hỏa', lvl: 4, hp: 460, atk: 68, el: 'pyro', r: 0.8, ar: 30, mora: 160, drops: ['slime_cond'] },
  slime_cryo: { name: 'Slime Băng', lvl: 12, hp: 820, atk: 108, el: 'cryo', r: 0.85, ar: 45, mora: 240, drops: ['slime_cond'] },
  slime_electro: { name: 'Slime Lôi', lvl: 9, hp: 690, atk: 96, el: 'electro', r: 0.82, ar: 38, mora: 210, drops: ['slime_cond'] },
  slime_hydro: { name: 'Slime Thủy', lvl: 6, hp: 560, atk: 76, el: 'hydro', r: 0.82, ar: 32, mora: 180, drops: ['slime_cond'] },
  hilichurl: { name: 'Chiến Binh Mặt Nạ', lvl: 5, hp: 640, atk: 88, el: null, r: 0.82, ar: 40, mora: 220, drops: ['mask'] },
  hili_archer: { name: 'Cung Thủ Mặt Nạ', lvl: 6, hp: 500, atk: 82, el: 'pyro', r: 0.75, ar: 42, mora: 220, drops: ['mask'], ranged: true },
  mitachurl: { name: 'Đao Phủ Mặt Nạ', lvl: 11, hp: 1480, atk: 148, el: null, r: 1.25, ar: 75, mora: 480, drops: ['mask', 'crystal_ore'], elite: true },
  abyss_mage: { name: 'Pháp Sư Vực Sâu', lvl: 14, hp: 1320, atk: 160, el: 'cryo', r: 0.95, ar: 90, mora: 620, drops: ['crystal_ore'], ranged: true, shield: 480, shieldEl: 'cryo', elite: true },
  ruin_guard: { name: 'Vệ Binh Di Tích', lvl: 15, hp: 2200, atk: 185, el: null, r: 1.65, ar: 120, mora: 850, drops: ['crystal_ore'], elite: true },
  boss: { name: 'Cổ Long Hư Không · Dvalos', lvl: 20, hp: 8800, atk: 240, el: 'electro', r: 3.1, ar: 500, mora: 3500, drops: ['crystal_ore'], boss: true },
};

export const QUESTS = [
  { id: 'q_statue', type: 'main', name: 'Thức Tỉnh Thần Tượng Gió', desc: 'Tới Đài Thần Phong giữa Thảo Nguyên Gió và nhấn F để cộng hưởng.', hint: 'Đài Thần phát sáng màu ngọc phía bắc cổng.', goal: 1, primo: 160, mora: 1500, ar: 120 },
  { id: 'q_city', type: 'main', name: 'Hành Trình Tới Phong Lĩnh', desc: 'Băng qua cầu đá phía tây bắc và kích hoạt Điểm Dịch Chuyển Quảng Trường Phong Lĩnh.', hint: 'Thành Phong Lĩnh ở phía Tây Bắc.', goal: 1, primo: 160, mora: 1800, ar: 140 },
  { id: 'q_orbs', type: 'side', name: 'Thu Thập Phong Thần Đồng', desc: 'Lượn Cánh Gió & leo núi thu thập 5 Phong Thần Đồng rải rác quanh thế giới.', hint: 'Nhấn Space×2 giữa không trung để lượn.', goal: 5, primo: 200, mora: 2200, ar: 180 },
  { id: 'q_camps', type: 'side', name: 'Quét Sạch Trại Quái Mặt Nạ', desc: 'Tiêu diệt 8 kẻ địch bất kỳ và mở khóa Rương Báu bị phong ấn.', hint: 'Kết hợp 2 nguyên tố để kích phản ứng!', goal: 8, primo: 160, mora: 2000, ar: 160 },
  { id: 'q_crag', type: 'main', name: 'Lời Hẹn Đá Hoàng Kim', desc: 'Khám phá vùng đất mùa thu Vách Đá Hoàng Kim ở Đông Nam và mở Điểm Dịch Chuyển.', hint: 'Vượt qua vùng thảo nguyên phía Đông Nam.', goal: 1, primo: 160, mora: 2200, ar: 180 },
  { id: 'q_snow', type: 'main', name: 'Bí Ẩn Đỉnh Băng Giá', desc: 'Leo lên vùng núi tuyết phía Bắc và mở Điểm Dịch Chuyển Trại Băng Giá.', hint: 'Nhảy qua dòng gió để tiết kiệm thể lực leo núi.', goal: 1, primo: 180, mora: 2400, ar: 200 },
  { id: 'q_boss', type: 'main', name: 'Khúc Ca Hư Không', desc: 'Tiến vào Vực Hư Không ở Đông Bắc và đánh bại Cổ Long Dvalos.', hint: 'Nhớ nạp đầy HP/Nộ và nấu ăn trước trận Boss!', goal: 1, primo: 640, mora: 6000, ar: 500 },
];
