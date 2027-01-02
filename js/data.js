'use strict';

export const ELEMENTS = {
  anemo: { name: 'Gió', color: '#54e0b8', hex: 0x54e0b8, icon: 'anemo', badge: '🌪️' },
  pyro: { name: 'Hỏa', color: '#ff7847', hex: 0xff7847, icon: 'pyro', badge: '🔥' },
  cryo: { name: 'Băng', color: '#82e0ff', hex: 0x82e0ff, icon: 'cryo', badge: '❄️' },
  electro: { name: 'Lôi', color: '#c48aff', hex: 0xc48aff, icon: 'electro', badge: '⚡' },
  hydro: { name: 'Thủy', color: '#49b3ff', hex: 0x49b3ff, icon: 'hydro', badge: '💧' },
  geo: { name: 'Nham', color: '#f2c45a', hex: 0xf2c45a, icon: 'geo', badge: '🪨' },
  dendro: { name: 'Thảo', color: '#7be856', hex: 0x7be856, icon: 'dendro', badge: '🌿' },
};

/* 6 Phân vùng thế giới mở */
export const ZONES = [
  { id: 0, name: 'Thảo Nguyên Gió', sub: 'Vùng đồng cỏ tràn nắng · Cấp 1–6', music: 'meadow', fogHex: 0xc6e4fa, fogD: 0.0042 },
  { id: 1, name: 'Thành Phong Lĩnh', sub: 'Kinh đô của gió & tự do · An toàn', music: 'city', fogHex: 0xd4eafc, fogD: 0.0036 },
  { id: 2, name: 'Hồ Ánh Sao & Đảo Mộng', sub: 'Mặt nước pha lê lấp lánh · Cấp 4–9', music: 'meadow', fogHex: 0xbde2f7, fogD: 0.004 },
  { id: 3, name: 'Vách Đá Hoàng Kim', sub: 'Rừng phong thu & trụ đá · Cấp 9–14', music: 'crag', fogHex: 0xf4dcbe, fogD: 0.0044 },
  { id: 4, name: 'Đỉnh Băng Giá', sub: 'Núi tuyết vĩnh cửu · Cấp 14–18', music: 'snow', fogHex: 0xdcebf7, fogD: 0.0046 },
  { id: 5, name: 'Vực Hư Không', sub: 'Đấu trường Cổ Long · Cấp 20 Boss', music: 'void', fogHex: 0x49355c, fogD: 0.0054 },
  { id: 6, name: 'Thảo Nguyên Vô Tận', sub: 'Miền đất tự do · Chunk tự động mở rộng', music: 'meadow', fogHex: 0xc2e6fc, fogD: 0.0038 },
  { id: 7, name: 'Rừng Phong Hoàng Hôn', sub: 'Đại ngàn lá vàng · Địa Mạch cổ đại', music: 'crag', fogHex: 0xf4dcbe, fogD: 0.0040 },
  { id: 8, name: 'Thung Lũng Anh Đào', sub: 'Sương hoa anh đào · Rương & Bí cảnh', music: 'city', fogHex: 0xf8e0f0, fogD: 0.0038 },
  { id: 9, name: 'Băng Nguyên Viễn Cổ', sub: 'Rặng tuyết vô cực · Cấp 16–22', music: 'snow', fogHex: 0xd8eaf9, fogD: 0.0044 },
  { id: 10, name: 'Quần Đảo Lam Ngọc', sub: 'Hải trình ngọc bích · Vịnh cát trắng', music: 'meadow', fogHex: 0xbae4fa, fogD: 0.0036 },
];

/* 8 Nhân vật (4 mở sẵn + 4 quay Cầu Nguyện!), đủ 7 nguyên tố Genshin! */
export const HERO_DEFS = [
  {
    id: 'traveler', name: 'Lữ Khách', title: 'Người Du Hành Gió', star: 5, el: 'anemo', wType: 'sword', starter: true,
    baseHp: 1120, baseAtk: 132, baseDef: 72, hair: 0xf4cc64, outfit: 0xeef2f7, accent: 0x35c4a2, cape: 0x2aa88c,
    combo: [1.0, 1.08, 1.32, 1.65], chargedName: 'Liên Trảm Gió', plungeName: 'Phong Giáng',
    eTapName: 'Kiếm Gió', eHoldName: 'Bão Tụ Lực', eCd: 5.0, eHoldCd: 7.5, eParticles: 3,
    eDesc: 'Nhấn: chém bão Gió đẩy lùi. Giữ: tụ lốc xoáy hút quái liên tục rồi phát nổ Khuếch Tán!',
    qName: 'Lốc Xoáy Thiên Không', qCd: 14.0, qCost: 60, qDur: 7.0,
    qDesc: 'Triệu hồi cơn lốc 3D tiến tới trước, HẤP THỤ Hỏa/Băng/Lôi/Thủy để đổi màu & nổ liên hoàn!',
    constels: ['E Giữ hút quái mạnh hơn 35%', 'Nạp năng lượng +16%', 'Cấp Nộ Q +3', 'Giảm 10% ST khi giữ E', 'Cấp Kỹ năng E +3', 'Giảm 20% kháng nguyên tố địch'],
  },
  {
    id: 'diemly', name: 'Diễm Ly', title: 'Kỵ Sĩ Hỏa Long', star: 5, el: 'pyro', wType: 'claymore', starter: true,
    baseHp: 1280, baseAtk: 158, baseDef: 80, hair: 0xcf2f38, outfit: 0x3a2024, accent: 0xff7042, cape: 0xb8242e,
    combo: [1.15, 1.28, 1.65], chargedName: 'Toàn Phong Hỏa', plungeName: 'Hỏa Tinh Giáng',
    eTapName: 'Bạo Hỏa Trảm', eHoldName: 'Lửa Quét Ba Tầng', eCd: 5.5, eHoldCd: 8.5, eParticles: 3,
    eDesc: 'Nhấn: vòng chém Hỏa ngang. Giữ: lao tới tung sóng lửa cực rộng đốt cháy kẻ địch!',
    qName: 'Phượng Hoàng Nộ Hỏa', qCd: 13.0, qCost: 50, qDur: 8.0,
    qDesc: 'Phóng chim lửa càn quét & để lại Vòng Đất Cháy tăng +25% ATK cho cả đội đứng trong vòng!',
    constels: ['+15% ST lên quái HP >50%', '+10% ATK & tốc đánh khi bị trúng đòn', 'Cấp E +3', '+40% ST ở đòn E giữ', 'Cấp Q +3', 'Tất cả đòn thường chuyển thành Hỏa trong 6s sau Q'],
  },
  {
    id: 'bangdao', name: 'Băng Dao', title: 'Xạ Thủ Tuyết Sơn', star: 4, el: 'cryo', wType: 'bow', starter: true,
    baseHp: 980, baseAtk: 146, baseDef: 64, hair: 0x9ed8f5, outfit: 0x263f66, accent: 0x72e2ff, cape: 0x4fa6e0,
    combo: [0.95, 1.05, 1.22, 1.5], chargedName: 'Băng Tiễn Tụ Khí', plungeName: 'Mưa Đá Rơi',
    eTapName: 'Mưa Băng Tiễn', eHoldName: 'Phiến Băng Xuyên Phá', eCd: 6.0, eHoldCd: 8.0, eParticles: 3,
    eDesc: 'Nhấn: bắn chùm 5 tên Băng. Giữ: bắn 7 tên băng xuyên thấu tạo sóng đóng băng!',
    qName: 'Bão Tuyết Vĩnh Hằng', qCd: 14.0, qCost: 60, qDur: 8.0,
    qDesc: 'Triệu hồi Đài Sen Băng xoay 3D rơi tinh thể băng liên tục trong 8s (hỗ trợ ngoài sân)!',
    constels: ['+12% Tỷ lệ bạo kích trên quái bị Băng', 'Tên E xuyên thêm 1 mục tiêu', 'Cấp Q +3', 'Đứng trong bão tuyết +18% ST Băng', 'Cấp E +3', 'Giảm 25% thời gian hồi E'],
  },
  {
    id: 'loivan', name: 'Lôi Vân', title: 'Pháp Sư Tinh Lôi', star: 4, el: 'electro', wType: 'catalyst', starter: true,
    baseHp: 920, baseAtk: 162, baseDef: 60, hair: 0x5c3a8e, outfit: 0x2d1f47, accent: 0xc880ff, cape: 0x6a3cb5,
    combo: [1.0, 1.12, 1.4], chargedName: 'Sấm Giáng Diện Rộng', plungeName: 'Lôi Thần Giáng',
    eTapName: 'Lôi Quang Cầu', eHoldName: 'Liên Hoàn Lôi Xích', eCd: 5.0, eHoldCd: 8.0, eParticles: 3,
    eDesc: 'Nhấn: gọi 3 tia sét. Giữ: phóng dây sét tím nối liền tối đa 6 kẻ địch cùng lúc!',
    qName: 'Thiên Lôi Phán Quyết', qCd: 15.0, qCost: 60, qDur: 9.0,
    qDesc: 'Tạo Vòng Sét Hộ Thể bay theo nhân vật hiện tại — MỖI đòn thường kích thêm tia sét tím!',
    constels: ['+20% ST phản ứng Quá Tải/Điện Cảm', 'Tăng bán kính sét nối E', 'Cấp E +3', 'Hồi 12 Năng lượng sau Q', 'Cấp Q +3', 'Sét Q bỏ qua 25% giáp quái'],
  },
  // --- 4 NHÂN VẬT ĐỘC QUYỀN QUAY CẦU NGUYỆN ---
  {
    id: 'hailam', name: 'Hải Lam', title: 'Kiếm Sĩ Thủy Triều', star: 5, el: 'hydro', wType: 'sword', featured: 'char1',
    baseHp: 1360, baseAtk: 168, baseDef: 82, hair: 0x3b8eea, outfit: 0x1e4c80, accent: 0x45d8ff, cape: 0x1d70b8,
    combo: [1.08, 1.2, 1.42, 1.8], chargedName: 'Sóng Kiếm Song Trảm', plungeName: 'Thủy Long Giáng',
    eTapName: 'Lãng Trảm', eHoldName: 'Màn Mưa Chữa Lành', eCd: 5.5, eHoldCd: 9.0, eParticles: 4,
    eDesc: 'Nhấn: sóng kiếm Thủy x2. Giữ: tạo mưa Thủy quanh thân hồi 20% HP & áp ướt kẻ địch!',
    qName: 'Thủy Long Quyển', qCd: 14.0, qCost: 60, qDur: 9.0,
    qDesc: 'Triệu hồi 4 Thủy Kiếm quay quanh sân, phóng tia nước & hồi máu liên tục khi đổi tướng!',
    constels: ['Tạo thêm 1 Thủy Kiếm khi Q', 'Hồi máu Q +30%', 'Cấp Q +3', '+25% ST Bốc Hơi/Điện Cảm', 'Cấp E +3', 'Thủy Kiếm nổ vòng sóng mỗi 3s'],
  },
  {
    id: 'nhamquan', name: 'Nham Quân', title: 'Đế Quân Nham Thạch', star: 5, el: 'geo', wType: 'claymore', featured: 'char2',
    baseHp: 1580, baseAtk: 164, baseDef: 108, hair: 0x423020, outfit: 0x403324, accent: 0xf5c452, cape: 0x805a22,
    combo: [1.18, 1.32, 1.75], chargedName: 'Toàn Nham Trấn', plungeName: 'Thiên Nham Giáng',
    eTapName: 'Nham Trụ', eHoldName: 'Khiên Ngọc Bảo Hộ', eCd: 4.5, eHoldCd: 10.0, eParticles: 3,
    eDesc: 'Nhấn: dựng Trụ Nham 3D cộng hưởng sóng xung kích. Giữ: bọc Khiên Ngọc hấp thụ 35% HP tối đa!',
    qName: 'Thiên Tinh Rơi', qCd: 12.0, qCost: 40, qDur: 4.5,
    qDesc: 'Thả THIÊN THẠCH KHỔNG LỒ từ bầu trời gây nổ khủng khiếp & hóa đá toàn bộ quái!',
    constels: ['Dựng tối đa 2 Trụ Nham cùng lúc', 'Q tự bọc Khiên Ngọc cho đội', 'Cấp E +3', 'Hóa đá Q kéo dài thêm 2s', 'Cấp Q +3', 'Khiên Ngọc chuyển 25% ST nhận thành hồi HP'],
  },
  {
    id: 'thaomien', name: 'Thảo Miên', title: 'Tri Thức Thảo Mộc', star: 4, el: 'dendro', wType: 'catalyst', featured4: true,
    baseHp: 1020, baseAtk: 150, baseDef: 66, hair: 0x6ce858, outfit: 0xf2f7eb, accent: 0x52c444, cape: 0x3b9648,
    combo: [0.98, 1.1, 1.38], chargedName: 'Đằng Thảo Phá', plungeName: 'Lục Diệp Giáng',
    eTapName: 'Dây Leo Liên Kết', eHoldName: 'Quét Đánh Dấu 360°', eCd: 5.0, eHoldCd: 7.0, eParticles: 3,
    eDesc: 'Gắn ấn Thảo diện rộng để kích Sum Suê (Hạt Thảo nổ!) & Thiêu Đốt cùng Thủy/Hỏa!',
    qName: 'Điện Đường Thảo Nguyên', qCd: 13.5, qCost: 50, qDur: 9.0,
    qDesc: 'Mở Thánh Đường Hoa Sen xanh rực rộng 12m, buff +30% ST phản ứng & liên tục áp Thảo!',
    constels: ['Dây leo gây ST mỗi 2s', 'Thời gian Q +2.5s', 'Cấp E +3', 'Hạt Thảo nổ rộng +30%', 'Cấp Q +3', 'Tăng +20% ATK cho đồng đội trong Q'],
  },
  {
    id: 'phongvu', name: 'Phong Vũ', title: 'Thi Sĩ Cánh Gió', star: 4, el: 'anemo', wType: 'bow', featured4: true,
    baseHp: 960, baseAtk: 148, baseDef: 62, hair: 0x2a6668, outfit: 0x2e8064, accent: 0x7ef7cc, cape: 0x3eb08f,
    combo: [0.95, 1.06, 1.25, 1.52], chargedName: 'Phong Tiễn Xoáy', plungeName: 'Gió Rơi',
    eTapName: 'Khúc Gió Cao', eHoldName: 'Dòng Gió Đẩy Bay', eCd: 5.5, eHoldCd: 9.0, eParticles: 4,
    eDesc: 'Nhấn: bùng gió nâng quái. Giữ: tạo DÒNG GIÓ bay cao ngay dưới chân để bung Cánh Gió!',
    qName: 'Cơn Bão Tinh Tú', qCd: 14.0, qCost: 55, qDur: 7.0,
    qDesc: 'Bắn hố đen gió hút mạnh mọi quái tụ lại giữa tâm bão & Khuếch Tán liên hồi!',
    constels: ['Nhấn E bắn thêm 2 mũi tên gió', 'Giảm 15% kháng Gió', 'Cấp Q +3', 'Nhận +25% ST Gió sau khi nhặt hạt năng lượng', 'Cấp E +3', 'Giảm 20% kháng nguyên tố bị Khuếch Tán'],
  },
];

/* 6 Điểm Dịch Chuyển */
export const WAYPOINTS = [
  { id: 'wp_meadow', name: 'Cổng Thảo Nguyên Gió', x: 0, z: 22, unlocked: true, zone: 0 },
  { id: 'wp_city', name: 'Quảng Trường Phong Lĩnh', x: -58, z: -20, unlocked: false, zone: 1 },
  { id: 'wp_isle', name: 'Đảo Mộng Hồ Ánh Sao', x: 46, z: -26, unlocked: false, zone: 2 },
  { id: 'wp_crag', name: 'Đỉnh Đá Hoàng Kim', x: 84, z: 68, unlocked: false, zone: 3 },
  { id: 'wp_snow', name: 'Trại Băng Giá', x: -24, z: -92, unlocked: false, zone: 4 },
  { id: 'wp_void', name: 'Cổng Vực Hư Không', x: 96, z: -92, unlocked: false, zone: 5 },
];

export const WEAPON_POOL = [
  // 5★ Featured / Standard
  { id: 'w_sky_blade', name: 'Thiên Không Thần Kiếm', type: 'sword', star: 5, atk: 88, crit: 0.18, featured: true, desc: 'Ánh sáng bầu trời, bạo kích & tốc đánh vượt trội.' },
  { id: 'w_hydro_blade', name: 'Hải Long Bích Kiếm', type: 'sword', star: 5, atk: 92, crit: 0.22, desc: 'Lưỡi kiếm nước ngọc lam sắc như pha lê.' },
  { id: 'w_wolf_grav', name: 'Lang Mạt Đại Kiếm', type: 'claymore', star: 5, atk: 98, crit: 0.16, featured: true, desc: 'Uy lực nghiền nát giáp quái.' },
  { id: 'w_geo_clay', name: 'Nham Bích Trọng Kiếm', type: 'claymore', star: 5, atk: 94, crit: 0.2, desc: 'Tăng thêm sức mạnh khi có Khiên.' },
  { id: 'w_amos_bow', name: 'Cung Tinh Hà', type: 'bow', star: 5, atk: 86, crit: 0.2, desc: 'Ánh sao dẫn lối mọi mũi tên.' },
  { id: 'w_atlas_orb', name: 'Thiên Lôi Điển Tịch', type: 'catalyst', star: 5, atk: 90, crit: 0.19, desc: 'Khuếch đại sát thương phản ứng nguyên tố.' },
  // 5★ Rèn Thần Binh (Lò Rèn [K])
  { id: 'w_forge_astral_sword', name: 'Tinh Hà Phá Không Kiếm', type: 'sword', star: 5, atk: 96, crit: 0.22, critDmg: 0.32, desc: 'Thần binh 5★ rèn từ Quặng Tinh Tú & Lõi Cổ Long.' },
  { id: 'w_forge_dragon_clay', name: 'Long Hồn Trấn Thiên Kiếm', type: 'claymore', star: 5, atk: 106, crit: 0.18, lifesteal: 0.04, desc: 'Trọng kiếm rèn từ Lõi Cổ Long, chém nặng hút sinh lực.' },
  { id: 'w_forge_star_bow', name: 'Thiên Cung Diệt Nhật', type: 'bow', star: 5, atk: 94, crit: 0.24, critDmg: 0.28, desc: 'Cung 5★ rèn từ Mảnh Vực Sâu, xuyên thủng mọi giáp.' },
  { id: 'w_forge_abyss_orb', name: 'Hư Không Vĩnh Hằng Điển', type: 'catalyst', star: 5, atk: 95, crit: 0.20, em: 140, desc: 'Pháp khí 5★ khuếch đại cực mạnh phản ứng nguyên tố.' },
  // 4★ Rèn Lò Rèn
  { id: 'w_forge_wind', name: 'Phong Bạo Chiến Kiếm', type: 'sword', star: 4, atk: 54, crit: 0.12, er: 0.22, desc: 'Kiếm rèn 4★ tăng Hiệu Quả Nạp & tốc đánh.' },
  { id: 'w_forge_magma', name: 'Dung Nham Trọng Kiếm', type: 'claymore', star: 4, atk: 60, crit: 0.10, critDmg: 0.20, desc: 'Trọng kiếm rèn 4★ tăng mạnh Sát Thương Bạo.' },
  { id: 'w_forge_frost', name: 'Hàn Tinh Liệp Cung', type: 'bow', star: 4, atk: 55, crit: 0.14, desc: 'Cung rèn 4★ sắc lạnh chuyên bắn bạo kích.' },
  { id: 'w_forge_void', name: 'Tinh Lôi Ma Điển', type: 'catalyst', star: 4, atk: 56, crit: 0.11, em: 95, desc: 'Pháp khí rèn 4★ tăng mạnh Tinh Thông Nguyên Tố.' },
  // 4★
  { id: 'w_wind_blade', name: 'Phong Ngâm Kiếm', type: 'sword', star: 4, atk: 46, crit: 0.09, desc: 'Tăng sát thương Gió & đánh thường.' },
  { id: 'w_flame_clay', name: 'Đại Kiếm Xích Hỏa', type: 'claymore', star: 4, atk: 52, crit: 0.07, desc: 'Nung trong lò đá Hoàng Kim.' },
  { id: 'w_frost_bow', name: 'Cung Tuyết Ngân', type: 'bow', star: 4, atk: 48, crit: 0.11, desc: 'Mũi tên bay xa và sắc bén.' },
  { id: 'w_storm_orb', name: 'Pháp Khí Lôi Ngâm', type: 'catalyst', star: 4, atk: 49, crit: 0.1, desc: 'Tích tụ điện trường cường độ cao.' },
  { id: 'w_dendro_orb', name: 'Lục Thảo Bảo Điển', type: 'catalyst', star: 4, atk: 47, crit: 0.1, desc: 'Tăng sức mạnh phản ứng Thảo.' },
  // 1★ Tân thủ tay trắng
  { id: 'w_dull_1', name: 'Kiếm Cùn Tân Thủ', type: 'sword', star: 1, atk: 12, crit: 0.0, desc: 'Thanh kiếm sắt cũ kỹ duy nhất bên mình lúc khởi hành từ hai bàn tay trắng.' },
  // 3★
  { id: 'w_iron_3', name: 'Kiếm Sắt Chuẩn', type: 'sword', star: 3, atk: 24, crit: 0.02, desc: 'Bền bỉ, đáng tin cậy cho tân thủ.' },
  { id: 'w_cool_3', name: 'Lãnh Nhẫn Kiếm', type: 'sword', star: 3, atk: 26, crit: 0.04, desc: 'Tăng nhẹ ST lên địch Thủy/Băng.' },
  { id: 'w_old_clay_3', name: 'Đại Kiếm Cổ', type: 'claymore', star: 3, atk: 28, crit: 0.02, desc: 'Vũ khí hạng nặng cơ bản.' },
  { id: 'w_blood_3', name: 'Huyết Thiết Đại Kiếm', type: 'claymore', star: 3, atk: 29, crit: 0.04, desc: 'Dành cho chiến binh Hỏa/Lôi.' },
  { id: 'w_hunter_3', name: 'Cung Thợ Săn', type: 'bow', star: 3, atk: 25, crit: 0.03, desc: 'Cung gỗ nhẹ, dễ ngắm.' },
  { id: 'w_raven_3', name: 'Cung Hắc Vũ', type: 'bow', star: 3, atk: 26, crit: 0.05, desc: 'Sắc bén trong màn đêm.' },
  { id: 'w_app_3', name: 'Ngọc Pháp Sư', type: 'catalyst', star: 3, atk: 25, crit: 0.03, desc: 'Ngọc tập sự phát sáng nhẹ.' },
  { id: 'w_thrill_3', name: 'Sách Diệt Long', type: 'catalyst', star: 3, atk: 24, crit: 0.04, desc: 'Bí kíp cổ giúp đổi tướng tăng công.' },
];

/* Cửa hàng Đổi Tinh Huy & Tinh Trần (y hệt Paimon's Bargains!) */
export const SHOP_ITEMS = [
  { id: 's_int_glitter', name: 'Mối Duyên Vương Vấn ×1', cur: 'starglitter', cost: 5, give: { intertwined: 1 }, desc: 'Dùng quay Banner Sự Kiện Nhân Vật / Vũ Khí.' },
  { id: 's_acq_glitter', name: 'Mối Duyên Tương Ngộ ×1', cur: 'starglitter', cost: 5, give: { acquaint: 1 }, desc: 'Dùng quay Banner Thường.' },
  { id: 's_hero_pv', name: 'Phong Vũ (4★ Gió/Cung)', cur: 'starglitter', cost: 34, heroId: 'phongvu', desc: 'Nhận ngay hoặc nâng +1 Cung Mệnh.' },
  { id: 's_hero_tm', name: 'Thảo Miên (4★ Thảo/Pháp Khí)', cur: 'starglitter', cost: 34, heroId: 'thaomien', desc: 'Nhận ngay hoặc nâng +1 Cung Mệnh.' },
  { id: 's_wp_4', name: 'Vũ Khí Hoàng Kim 4★', cur: 'starglitter', cost: 24, wpId: 'w_wind_blade', desc: 'Nhận ngay Phong Ngâm Kiếm (4★).' },
  { id: 's_int_dust', name: 'Mối Duyên Vương Vấn ×1', cur: 'stardust', cost: 75, give: { intertwined: 1 }, desc: 'Đổi từ Tinh Trần rơi khi quay 3★.' },
  { id: 's_acq_dust', name: 'Mối Duyên Tương Ngộ ×1', cur: 'stardust', cost: 75, give: { acquaint: 1 }, desc: 'Đổi từ Tinh Trần rơi khi quay 3★.' },
  { id: 's_mora_dust', name: '10.000 Mora', cur: 'stardust', cost: 20, give: { mora: 10000 }, desc: 'Dùng nâng cấp nhân vật & thiên phú.' },
];

export const ARTIFACT_SLOTS = [
  { id: 'flower', name: 'Hoa Sinh Mệnh', icon: 'flower', stat: 'hp' },
  { id: 'plume', name: 'Lông Vũ', icon: 'feather', stat: 'atk' },
  { id: 'sands', name: 'Đồng Hồ Cát', icon: 'clock', stat: 'er' },
  { id: 'goblet', name: 'Ly Nguyên Tố', icon: 'goblet', stat: 'em' },
  { id: 'crown', name: 'Nón Lý Trí', icon: 'crown', stat: 'crit' },
];
export const ART_SET_DEFS = {
  'Hồi Ức Bạo Kích':   { id: 'crit_memory',  color: '#ff8a65', p2: '+12% Tỷ Lệ Bạo Kích', p4: '+40% Sát Thương Bạo Kích & đòn kết N4 tăng 18% ST' },
  'Huyết Hỏa Hấp Huyết': { id: 'blood_pyro', color: '#ff5268', p2: '+22% Tấn Công (ATK)', p4: 'Hút 6% HP theo sát thương gây ra & đòn nặng thiêu đốt' },
  'Lôi Đình Tinh Thông': { id: 'thunder_em', color: '#c48aff', p2: '+120 Tinh Thông Nguyên Tố (EM)', p4: '+45% ST Phản Ứng Nguyên Tố & giảm 20% hồi chiêu E' },
  'Thiên Nham Thiết Vệ': { id: 'geo_aegis',  color: '#f5c452', p2: '+28% HP & +25% DEF', p4: 'Đỡ Đòn giảm 90% ST & Parry nổ sóng xung kích Nham AoE' },
  'Bóng Hình Phong Thần': { id: 'wind_burst', color: '#54e0b8', p2: '+35% Hiệu Quả Nạp (ER)', p4: '+35% ST Kỹ Năng Nộ Q & dùng Q hoàn lại 25% năng lượng' },
  'Truy Hồn Tốc Chiến': { id: 'phantom_rush', color: '#6ee8ff', p2: '+16% Tốc Chạy & -25% tốn Thể Lực', p4: 'Sau Né Hoàn Hảo hoặc Parry tăng +65% ST trong 5 giây' },
};
export const ART_SETS = Object.keys(ART_SET_DEFS);

export const ITEMS = {
  sweet_flower: { name: 'Hoa Ngọt', color: '#ffd966', desc: 'Dùng để nấu gà nướng & hồi máu.' },
  mint: { name: 'Bạc Hà', color: '#70f2cb', desc: 'Thảo dược thơm mát mọc khắp thảo nguyên.' },
  sunset_fruit: { name: 'Quả Hoàng Hôn', color: '#ff965a', desc: 'Trái ngọt hồi nhẹ sinh lực.' },
  crystal_ore: { name: 'Tinh Thể Quặng', color: '#7cd4ff', desc: 'Nguyên liệu rèn vũ khí & cường hóa.' },
  astral_ore: { name: 'Quặng Tinh Tú', color: '#ffe078', desc: 'Quặng hiếm rơi từ Tinh Anh, Hoa Địa Mạch & Sự Kiện Sao Băng.' },
  abyss_shard: { name: 'Mảnh Vực Sâu', color: '#c48aff', desc: 'Tinh thể năng lượng Hư Không dùng rèn vũ khí 5★ & Thánh Di Vật.' },
  boss_core: { name: 'Lõi Cổ Long', color: '#ff7098', desc: 'Trái tim năng lượng từ Boss Dvalos & Boss Sự Kiện (rèn Thần Binh & Kỹ Năng 5★).' },
  enhance_crystal: { name: 'Tinh Thạch Cường Hóa', color: '#6ee8ff', desc: 'Dùng cường hóa Vũ Khí & Thánh Di Vật (+0 → +20).' },
  talent_book: { name: 'Sách Thiên Phú', color: '#9cf7a4', desc: 'Sách cổ dùng nâng cấp Kỹ Năng NA / E / Q lên Cấp 15.' },
  skill_scroll: { name: 'Bí Kíp Nguyên Tố', color: '#ffd25a', desc: 'Cuộn bí kíp cổ đại dùng Chế Tạo & Nâng Cấp Kỹ Năng Mới [V] và Nội Tại.' },
  event_token: { name: 'Xu Sự Kiện', color: '#ff9c54', desc: 'Tiền thưởng từ Sự Kiện Thế Giới — đổi đồ 5★ tại Cửa Hàng Sự Kiện [T].' },
  mask: { name: 'Mặt Nạ Vỡ', color: '#e6d8bd', desc: 'Chiến lợi phẩm từ Bộ Tộc Mặt Nạ.' },
  slime_cond: { name: 'Tinh Chất Slime', color: '#6ee8b8', desc: 'Dùng nâng cấp nhân vật & luyện đan.' },
  roast_fowl: { name: 'Gà Nướng Hoa Ngọt', color: '#ffbc6b', food: true, heal: 0.45, desc: 'Hồi 45% máu cho nhân vật đang ra sân.' },
  mint_jelly: { name: 'Thạch Bạc Hà Gió', color: '#7cf7d0', food: true, stam: 80, heal: 0.25, desc: 'Hồi 25% máu & 80 thể lực.' },
  sun_juice: { name: 'Trà Hoàng Hôn', color: '#ff8a5e', food: true, atkBuff: 0.28, desc: '+28% Tấn công trong 30 giây.' },
  elixir_crit: { name: 'Đan Bạo Kích Tinh Tú', color: '#ff7092', food: true, critBuff: 60, desc: '+22% Tỷ Lệ Bạo & +35% ST Bạo trong 60 giây!' },
  oil_elem: { name: 'Dầu Nguyên Tố Thuần Khiết', color: '#b488ff', food: true, emBuff: 60, desc: '+35% ST Phản Ứng & +120 Tinh Thông trong 60 giây!' },
  tonic_aegis: { name: 'Đan Dược Kim Cương', color: '#ffd866', food: true, heal: 0.5, shieldPct: 0.42, desc: 'Hồi 50% HP & bọc ngay Khiên 42% HP tối đa!' },
  draught_energy: { name: 'Linh Dịch Nạp Nộ', color: '#72f7ff', food: true, fullEnergy: true, desc: 'Nạp đầy 100% Năng Lượng Nộ Q cho toàn đội ngay lập tức!' },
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
  mitachurl: { name: 'Đao Phủ Mặt Nạ', lvl: 11, hp: 1480, atk: 148, el: null, r: 1.25, ar: 75, mora: 480, drops: ['mask', 'crystal_ore', 'enhance_crystal'], elite: true },
  abyss_mage: { name: 'Pháp Sư Vực Sâu', lvl: 14, hp: 1320, atk: 160, el: 'cryo', r: 0.95, ar: 90, mora: 620, drops: ['crystal_ore', 'abyss_shard', 'talent_book'], ranged: true, shield: 480, shieldEl: 'cryo', elite: true },
  ruin_guard: { name: 'Vệ Binh Di Tích', lvl: 15, hp: 2200, atk: 185, el: null, r: 1.65, ar: 120, mora: 850, drops: ['crystal_ore', 'astral_ore', 'enhance_crystal'], elite: true },
  void_knight: { name: 'Kỵ Sĩ Hư Không', lvl: 18, hp: 2650, atk: 205, el: 'electro', r: 1.35, ar: 145, mora: 1050, drops: ['abyss_shard', 'astral_ore', 'skill_scroll'], elite: true },
  boss: { name: 'Cổ Long Hư Không · Dvalos', lvl: 20, hp: 8800, atk: 240, el: 'electro', r: 3.1, ar: 500, mora: 3500, drops: ['crystal_ore', 'boss_core', 'abyss_shard', 'talent_book'], boss: true },
  event_overlord: { name: 'Chúa Tể Hư Không Đột Biến', lvl: 22, hp: 9600, atk: 255, el: 'pyro', r: 2.8, ar: 560, mora: 4200, drops: ['boss_core', 'abyss_shard', 'astral_ore', 'skill_scroll'], boss: true },
  abyss_sovereign: { name: 'Thần Sứ Vực Sâu · Aetherion', lvl: 25, hp: 11800, atk: 275, el: 'electro', r: 2.5, ar: 680, mora: 5200, drops: ['boss_core', 'abyss_shard', 'astral_ore', 'skill_scroll', 'talent_book'], boss: true, ranged: true },
  training_dummy: { name: 'Mộc Nhân Thử Sát Thương', lvl: 1, hp: 999999, atk: 0, el: null, r: 1.05, ar: 0, mora: 0, drops: [], dummy: true },
};

export const WEATHER_MODES = {
  clear:  { name: 'Nắng Trong',     icon: '☀',  buff: 'Bầu trời quang đãng' },
  rain:   { name: 'Mưa Nguyên Tố',  icon: '🌧', buff: 'Tự gắn ấn Thủy lên quái (dễ Đóng Băng / Bốc Hơi / Điện Cảm!)' },
  storm:  { name: 'Bão Sấm Sét',    icon: '⛈', buff: 'Gắn ấn Thủy + Sét trời giáng ngẫu nhiên · +20% ST Lôi!' },
  meteor: { name: 'Mưa Sao Băng',   icon: '🌠', buff: '+15% Tỷ Lệ Bạo Kích & +30% Hiệu Quả Nạp Nộ!' },
  snow:   { name: 'Bão Tuyết',      icon: '❄',  buff: '+20% ST Băng & làm chậm quái!' },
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
