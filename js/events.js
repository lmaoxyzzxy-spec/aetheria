'use strict';

/* ===== HỆ THỐNG SỰ KIỆN THẾ GIỚI KIẾM ĐỒ 3D (Phím T) + MỐC THƯỞNG + CỬA HÀNG SỰ KIỆN ===== */

export const WORLD_EVENTS = [
  {
    id: 'arena_waves',
    name: '⚔ Đấu Trường Luyện Ngục (5 Đợt)',
    badge: 'KIẾM THÁNH DI VẬT 5★ & SÁCH THIÊN PHÚ',
    color: '#ff7052',
    desc: 'Triệu hồi 5 đợt quái leo thang (tự động scale theo Lực Chiến của bạn!) ngay tại vị trí hiện tại. Quét sạch 5 đợt để nhận kho báu cực lớn!',
    rewardsTxt: '+220★ · +3.500 Mora · +25 Xu Sự Kiện · +2 Sách Thiên Phú · +1 Bí Kíp · 1 Thánh Di Vật 5★',
    rewards: { primo: 220, mora: 3500, arXp: 260, items: { event_token: 25, talent_book: 2, skill_scroll: 1, enhance_crystal: 4 }, artStar: 5 },
    waves: [
      ['slime_pyro', 'hilichurl', 'hili_archer'],
      ['hilichurl', 'slime_cryo', 'mitachurl'],
      ['slime_electro', 'abyss_mage', 'hili_archer'],
      ['mitachurl', 'void_knight', 'slime_hydro'],
      ['ruin_guard', 'void_knight', 'abyss_mage'],
    ],
  },
  {
    id: 'world_boss',
    name: '🐉 Săn Chúa Tể Hư Không Đột Biến',
    badge: 'RƠI LÕI CỔ LONG & MẢNH VỰC SÂU',
    color: '#d478ff',
    desc: 'Đánh thức Boss Đột Biến Thế Giới (cấp độ & HP scale trực tiếp theo Lực Chiến của bạn!) ngay gần vị trí đứng. Hạ gục để săn nguyên liệu rèn Thần Binh 5★!',
    rewardsTxt: '+280★ · +4.500 Mora · +35 Xu Sự Kiện · +2 Lõi Cổ Long · +3 Mảnh Vực Sâu · 1 Thánh Di Vật 5★',
    rewards: { primo: 280, mora: 4500, arXp: 340, items: { event_token: 35, boss_core: 2, abyss_shard: 3, astral_ore: 3 }, artStar: 5 },
  },
  {
    id: 'meteor_rush',
    name: '💎 Cơn Mưa Tinh Thạch Thiên Không (60s)',
    badge: 'SĂN QUẶNG TINH TÚ & TINH THẠCH CƯỜNG HÓA',
    color: '#6ee8ff',
    desc: '6 Khối Sao Băng phát sáng rơi xuống xung quanh bạn trong 60 giây! Chạy lại gần nhặt sạch 6 Sao Băng giữa vòng vây quái phục kích!',
    rewardsTxt: '+200★ · +2.600 Mora · +20 Xu Sự Kiện · +6 Quặng Tinh Tú · +5 Tinh Thạch Cường Hóa',
    rewards: { primo: 200, mora: 2600, arXp: 220, items: { event_token: 20, astral_ore: 6, enhance_crystal: 5, crystal_ore: 6 } },
    duration: 60,
    targetCount: 6,
  },
  {
    id: 'parry_trial',
    name: '🛡 Thử Thách Phản Đòn & Choáng (75s)',
    badge: 'KIẾM BÍ KÍP CHẾ KỸ NĂNG & THÁNH DI VẬT 5★',
    color: '#ffe066',
    desc: 'Đối đầu 3 Tinh Anh hung hãn: ghi đủ 4 điểm bằng Đỡ Hoàn Hảo Parry [R/RMB] (+2đ), Né Hoàn Hảo [Shift] (+1đ) hoặc làm Choáng quái (+1đ)!',
    rewardsTxt: '+240★ · +3.000 Mora · +25 Xu Sự Kiện · +2 Bí Kíp Nguyên Tố · 1 Thánh Di Vật 5★',
    rewards: { primo: 240, mora: 3000, arXp: 250, items: { event_token: 25, skill_scroll: 2, talent_book: 2 }, artStar: 5 },
    duration: 75,
    targetScore: 4,
  },
];

export const EVENT_MILESTONES = [
  { id: 'em_1', need: 1, name: 'Khởi Đầu Săn Kho Báu (1 Sự Kiện)', rewards: { primo: 160, mora: 2000, items: { skill_scroll: 1, enhance_crystal: 4 } } },
  { id: 'em_2', need: 2, name: 'Chiến Binh Luyện Ngục (2 Sự Kiện)', rewards: { primo: 240, mora: 3500, items: { astral_ore: 4, talent_book: 2 }, artStar: 5 } },
  { id: 'em_4', need: 4, name: 'Thợ Săn Vực Sâu (4 Sự Kiện)', rewards: { primo: 360, mora: 5000, items: { boss_core: 2, abyss_shard: 4 } } },
  { id: 'em_6', need: 6, name: 'Bậc Thầy Cổ Vật (6 Sự Kiện)', rewards: { primo: 480, mora: 7500, items: { skill_scroll: 3, event_token: 25 }, artStar: 5 } },
  { id: 'em_10', need: 10, name: 'Huyền Thoại Đấu Trường (10 Sự Kiện)', rewards: { primo: 800, mora: 12000, items: { boss_core: 3, enhance_crystal: 15, talent_book: 5 } } },
];

export const EVENT_SHOP = [
  { id: 'es_art5', name: 'Rương Thánh Di Vật 5★ (Ngẫu nhiên Bộ Build)', cost: 28, give: { artStar: 5 }, desc: 'Mở ngay 1 Thánh Di Vật 5★ kèm 3 dòng phụ cực phẩm!' },
  { id: 'es_scroll', name: 'Bí Kíp Nguyên Tố ×2', cost: 18, give: { items: { skill_scroll: 2 } }, desc: 'Dùng chế tạo & nâng cấp Kỹ Năng [V] và Nội Tại.' },
  { id: 'es_boss', name: 'Lõi Cổ Long ×1', cost: 24, give: { items: { boss_core: 1 } }, desc: 'Nguyên liệu cốt lõi để rèn Vũ Khí & Bí Kỹ 5★.' },
  { id: 'es_book', name: 'Sách Thiên Phú ×3', cost: 14, give: { items: { talent_book: 3 } }, desc: 'Dùng nâng Thiên Phú NA / E / Q lên cấp cao.' },
  { id: 'es_astral', name: 'Quặng Tinh Tú ×6', cost: 12, give: { items: { astral_ore: 6 } }, desc: 'Quặng hiếm dùng rèn Vũ Khí 4★ / 5★.' },
  { id: 'es_abyss', name: 'Mảnh Vực Sâu ×5', cost: 14, give: { items: { abyss_shard: 5 } }, desc: 'Dùng chế tạo Thánh Di Vật 5★ và Thần Binh.' },
  { id: 'es_enh', name: 'Tinh Thạch Cường Hóa ×8', cost: 10, give: { items: { enhance_crystal: 8 } }, desc: 'Dùng cường hóa Vũ Khí & Thánh Di Vật (+20).' },
  { id: 'es_fate', name: 'Mối Duyên Vương Vấn ×2', cost: 34, give: { intertwined: 2 }, desc: 'Dùng quay Cầu Nguyện Sự Kiện 5★ [F3]!' },
  { id: 'es_mora', name: '15.000 Mora', cost: 12, give: { mora: 15000 }, desc: 'Bổ sung nhanh Mora nâng cấp nhân vật & rèn đồ.' },
];

export function defaultEventsState() {
  return { completed: 0, claimedMilestones: {}, dailyBonusClaimed: false };
}
