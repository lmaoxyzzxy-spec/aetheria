'use strict';
import { STATUE, CITY, ISLE, CRAG, SNOW, VOID } from './world.js';

/* ===== BIÊN NIÊN SỬ SỬ THI AETHERIA: 6 ĐẠI HỒI · 18 CHƯƠNG CHÍNH PHÂN NHÁNH + 8 TRUYỀN THUYẾT PHỤ =====
 * Thiết kế hành trình dài hơi & đa dạng: kết hợp khám phá thế giới mở, chiến đấu, rèn binh khí,
 * chế tạo kỹ năng, xây dựng bộ Thánh Di Vật, chinh phục Sự Kiện Thế Giới & nâng Cấp Thế Giới (WL)!
 */

export const STORY_SAGAS = [
  { id: 1, name: 'ĐẠI HỒI I · THỨC TỈNH TỪ HAI BÀN TAY TRẮNG', color: '#78f5d8', acts: [1, 2, 3] },
  { id: 2, name: 'ĐẠI HỒI II · LÒ RÈN HOÀNG KIM & BÍ KÍP CỔ XƯA', color: '#ffbc6b', acts: [4, 5, 6] },
  { id: 3, name: 'ĐẠI HỒI III · BÃO TUYẾT ĐỈNH BĂNG & ĐỊA MẠCH VỰC SÂU', color: '#82e0ff', acts: [7, 8, 9] },
  { id: 4, name: 'ĐẠI HỒI IV · KHÚC BI TRÁNG CỦA CỔ LONG DVALOS', color: '#c48aff', acts: [10, 11, 12] },
  { id: 5, name: 'ĐẠI HỒI V · BIÊN GIỚI VÔ TẬN & TỨ BỘ TINH TÚ', color: '#ff7898', acts: [13, 14, 15] },
  { id: 6, name: 'ĐẠI HỒI VI · NGAI VÀNG TINH TÚ & ĐẠI KẾT CỤC', color: '#ffe066', acts: [16, 17, 18] },
];

const leyCount = (G) => Object.keys(G.flags || {}).filter((k) => k.startsWith('ley_')).length;
const craftedCount = (G) => G.stats?.craftedCount || 0;
const eventsDone = (G) => G.events?.completed || 0;
const parriesDone = (G) => G.stats?.parries || 0;
const reactionsDone = (G) => G.stats?.reactions || 0;
const maxTalentLv = (G) => Math.max(1, ...(G.roster || []).flatMap((h) => Object.values(h.talents || { na: 1 })));
const maxSkillLv = (G) => Math.max(0, ...Object.values(G.skills?.levels || {}));
const maxArtEnh = (G) => Math.max(0, ...(G.roster || []).flatMap((h) => Object.values(h.arts || {}).map((a) => a?.enh || 0)), ...(G.artBag || []).map((a) => a?.enh || 0));
const hasSet4Any = (G) => (G.roster || []).some((h) => Object.values(h.setCounts || {}).some((c) => c >= 4));
const equippedArtCount = (G) => Math.max(0, ...(G.roster || []).map((h) => Object.keys(h.arts || {}).length));
const hasStar5Weapon = (G) => (G.weapons || []).some((w) => w.star >= 5) || (G.roster || []).some((h) => (h.weapon?.star || 0) >= 5);

export const STORY_ACTS = [
  /* ===================== ĐẠI HỒI I ===================== */
  {
    act: 1, saga: 1,
    chapter: 'HỒI I · CHƯƠNG 1',
    title: 'Kẻ Ngoại Lai Tay Trắng',
    mood: 'day',
    objective: 'Chạy tới Đài Thần Phong phía Bắc và nhấn [F] để đánh thức sức mạnh Gió.',
    progressText: (G) => `Cộng hưởng Đài Thần Phong (${G.flags.statue ? 1 : 0}/1)`,
    target: { x: STATUE.x, z: STATUE.z, label: 'Đài Thần Phong' },
    checkDone: (G) => !!G.flags.statue,
    introLines: [
      { speaker: 'Người Kể Chuyện', role: 'Biên Niên Sử Tinh Tú', color: '#ffe48c', text: 'Bạn tỉnh dậy trên sườn đồi Thảo Nguyên Gió. Không một đồng Mora, không một mảnh vật phẩm — chỉ còn thanh Kiếm Cùn cũ kỹ và ký ức vỡ vụn về người song sinh bị cuốn vào vết nứt tím trên bầu trời.' },
      { speaker: 'Học Giả Aria', role: 'Kỵ Sĩ Thư Viện Phong Lĩnh', color: '#78f5d8', text: 'Khoan đã! Ngươi từ trên vết nứt Hư Không rơi xuống phải không?! Cẩn thận — luồng gió quanh Đài Thần Phong đang gào thét dữ dội, còn bọn Mặt Nạ thì kéo đến ngày càng đông!' },
      {
        speaker: 'Học Giả Aria', role: 'Kỵ Sĩ Thư Viện Phong Lĩnh', color: '#78f5d8',
        text: 'Hành trình phía trước dài đằng đẵng, đi qua sáu vùng đất và hàng trăm thử thách. Ngươi bước vào cơn bão này vì lời thề nào?',
        choiceKey: 'prologue_oath',
        choices: [
          { id: 'seek_twin', path: 'light', label: '“Ta phải tìm lại người thân đã bị vết nứt cuốn đi!” (Đạo Ánh Sáng)', title: 'Kẻ Tìm Kiếm Ánh Sao', reply: 'Ánh mắt ngươi thật kiên định! Đài Thần Phong luôn hồi đáp lời nguyện cầu từ trái tim thuần khiết — hãy tới đó ngay!' },
          { id: 'protect', path: 'freedom', label: '“Nếu bầu trời này sắp sụp đổ, ta sẽ tự tay giữ lấy nó.” (Đạo Tự Do)', title: 'Hộ Vệ Cơn Gió', reply: 'Khí phách tự do đúng chuẩn Phong Lĩnh! Đi theo cột sáng ngọc phía Bắc — cộng hưởng với Đài Thần Phong ngay thôi!' },
          { id: 'mystery', path: 'shadow', label: '“Ta muốn đoạt lấy sức mạnh Hư Không và trừng phạt kẻ đứng sau!” (Đạo Bóng Tối)', title: 'Kẻ Săn Vực Sâu', reply: 'Lời thề đầy gai góc... Cẩn thận đừng để Vực Sâu nuốt chửng lý trí ngươi. Tới Đài Thần Phong trước đã!' },
        ],
      },
    ],
    completeLines: [
      { speaker: 'Cộng Hưởng Thần Phong', role: 'Thức Tỉnh Nguyên Tố', color: '#54e0b8', text: 'Luồng gió ngọc bích bùng nổ từ Đài Thần Phong! Mặt đất rung chuyển — một tiểu đội trinh sát Hư Không bất ngờ phục kích, nhưng ngọn lửa đỏ rực bất chợt lao xuống từ bầu trời!' },
      { speaker: 'Diễm Ly', role: 'Kỵ Sĩ Hỏa Long · 5★', color: '#ff7847', text: 'Ha! Một kẻ tay trắng dám một mình đánh thức Đài Thần Phong sao? Ta là Diễm Ly — thanh trọng kiếm Hỏa này sẽ đồng hành cùng ngươi!' },
      { speaker: 'Diễm Ly', role: 'Kỵ Sĩ Hỏa Long · 5★', color: '#ff7847', text: 'Trước hết hãy qua cầu đá tới Thành Phong Lĩnh (Tây Bắc) mở Điểm Dịch Chuyển và tiêu diệt 4 quái quanh đồng cỏ để rèn tay kiếm!' },
    ],
    rewards: { mora: 650, primo: 160, arXp: 120, items: { sweet_flower: 3, roast_fowl: 1, crystal_ore: 2 }, recruitHero: 'diemly' },
    ambush: { x: STATUE.x + 5, z: STATUE.z + 5, types: ['slime_pyro', 'hilichurl'] },
  },
  {
    act: 2, saga: 1,
    chapter: 'HỒI I · CHƯƠNG 2',
    title: 'Khúc Ca Bị Đánh Cắp Của Phong Lĩnh',
    mood: 'sunset',
    objective: 'Mở Điểm Dịch Chuyển Thành Phong Lĩnh (Tây Bắc) & tiêu diệt 4 quái đầu tiên.',
    progressText: (G, w) => `Thành Phong Lĩnh (${w?.waypoints?.find((x) => x.id === 'wp_city')?.unlocked ? 1 : 0}/1) · Hạ quái (${Math.min(4, G.kills)}/4)`,
    target: { x: CITY.x, z: CITY.z, label: 'Thành Phong Lĩnh' },
    checkDone: (G, w) => !!w?.waypoints?.find((x) => x.id === 'wp_city')?.unlocked && G.kills >= 4,
    introLines: [
      { speaker: 'Diễm Ly', role: 'Kỵ Sĩ Hỏa Long', color: '#ff7847', text: 'Nhìn hoàng hôn trên cối xay gió Thành Phong Lĩnh kìa... Đàn Hạc Gió bị đánh cắp khiến gió trong thành bắt đầu nổi loạn!' },
    ],
    completeLines: [
      { speaker: 'Băng Dao', role: 'Xạ Thủ Tuyết Sơn · 4★', color: '#82e0ff', text: 'Đứng im! Mũi tên băng này vừa bắn gãy mặt nạ tên gián điệp Hư Không trốn sau tháp chuông.' },
      {
        speaker: 'Băng Dao', role: 'Xạ Thủ Tuyết Sơn · 4★', color: '#82e0ff',
        text: 'Tên thủ lĩnh đã chạy về Đảo Mộng giữa Hồ Ánh Sao cùng chiếc rương phong ấn chứa Mảnh Ký Ức đầu tiên. Kế hoạch của ngươi?',
        choiceKey: 'city_tactic',
        choices: [
          { id: 'bold', path: 'freedom', label: '“Tấn công trực diện! Băng + Hỏa kích Tan Chảy quét sạch trại địch!”', title: 'Ngọn Giáo Phá Trận', reply: 'Quyết đoán lắm. Ta sẽ gia nhập đội hình của ngươi ngay bây giờ!' },
          { id: 'stealth', path: 'shadow', label: '“Dùng cung Băng tỉa từ bờ hồ rồi giữ Chuột Phải / R phản đòn Parry!”', title: 'Bóng Ma Bão Tuyết', reply: 'Lạnh lùng và chuẩn xác. Kỹ thuật Đỡ Đòn & Parry của ngươi sẽ rất hữu ích trên Đảo Mộng!' },
        ],
      },
    ],
    rewards: { mora: 950, primo: 200, arXp: 160, items: { mint: 4, mask: 3, crystal_ore: 2 }, recruitHero: 'bangdao' },
  },
  {
    act: 3, saga: 1,
    chapter: 'HỒI I · CHƯƠNG 3',
    title: 'Sự Thật Bị Phong Ấn Ở Đảo Mộng',
    mood: 'day',
    objective: 'Lượn Cánh Gió tới Đảo Mộng (Hồ Ánh Sao), phá phong ấn mở Rương Đảo Mộng & hạ đủ 10 quái.',
    progressText: (G, w) => `Rương Đảo Mộng (${w?.chests?.find((c) => c.campId === 'camp_isle')?.open ? 1 : 0}/1) · Hạ quái (${Math.min(10, G.kills)}/10)`,
    target: { x: ISLE.x, z: ISLE.z, label: 'Đảo Mộng Hồ Ánh Sao' },
    checkDone: (G, w) => !!(w?.chests?.find((c) => c.campId === 'camp_isle')?.open) && G.kills >= 10,
    introLines: [
      { speaker: 'Băng Dao', role: 'Xạ Thủ Tuyết Sơn', color: '#82e0ff', text: 'Từ quảng trường có thể bung Cánh Gió (Space ×2 trên không) lượn thẳng qua Hồ Ánh Sao tới Đảo Mộng!' },
    ],
    completeLines: [
      { speaker: 'Mảnh Ký Ức Hư Không', role: 'Ảo Ảnh Cổ Xưa', color: '#c48aff', text: 'Ánh chớp tím lóe lên! Cổ Long Dvalos từng là Thần Thú bảo vệ bầu trời, nhưng bị Kẻ Dệt Hư Không Malakor đóng ba chiếc đinh nguyền rủa!' },
      { speaker: 'Lôi Vân', role: 'Pháp Sư Tinh Lôi · 4★', color: '#c48aff', text: 'ẦM!! Tia sét tím xé ngang mặt hồ! “Ta là Lôi Vân. Muốn đánh bại đám tinh anh mạnh dần theo Lực Chiến của ngươi, thanh kiếm cùn kia không đủ nữa đâu — hãy mở Lò Rèn [K] và tiến về Vách Đá Hoàng Kim!”' },
    ],
    rewards: { mora: 1400, primo: 280, arXp: 210, items: { crystal_ore: 4, skill_scroll: 1, talent_book: 1 }, recruitHero: 'loivan', weaponId: 'w_wind_blade' },
  },

  /* ===================== ĐẠI HỒI II ===================== */
  {
    act: 4, saga: 2,
    chapter: 'HỒI II · CHƯƠNG 4',
    title: 'Ngọn Lửa Lò Rèn Hoàng Kim',
    mood: 'sunset',
    objective: 'Khám phá Vách Đá Hoàng Kim (Đông Nam) mở Điểm Dịch Chuyển & tự Rèn/Chế Tạo ít nhất 1 món đồ tại Lò Rèn [K].',
    progressText: (G, w) => `Đỉnh Đá Hoàng Kim (${w?.waypoints?.find((x) => x.id === 'wp_crag')?.unlocked ? 1 : 0}/1) · Chế tạo [K] (${Math.min(1, craftedCount(G))}/1)`,
    target: { x: CRAG.x, z: CRAG.z, label: 'Đỉnh Đá Hoàng Kim' },
    checkDone: (G, w) => !!w?.waypoints?.find((x) => x.id === 'wp_crag')?.unlocked && craftedCount(G) >= 1,
    introLines: [
      { speaker: 'Lôi Vân', role: 'Pháp Sư Tinh Lôi', color: '#c48aff', text: 'Thế giới Aetheria có luật cân bằng cổ xưa: Lực Chiến (CP) của ngươi càng cao, quái vật toàn bản đồ sẽ tự động tăng cấp tương xứng! Nhấn [K] để mở Lò Rèn rèn vũ khí và dược phẩm ngay!' },
    ],
    completeLines: [
      { speaker: 'Thợ Rèn Cổ Đại · Varon', role: 'Linh Hồn Đỉnh Hoàng Kim', color: '#f5c452', text: 'Tiếng búa rèn vang vọng núi đá! Ngươi đã đánh thức lò lửa Hoàng Kim. Nhưng chỉ có binh khí thôi chưa đủ — ngươi cần tự chế tạo một Bí Kíp Kỹ Năng riêng cho mình!' },
    ],
    rewards: { mora: 1800, primo: 300, arXp: 250, items: { astral_ore: 2, skill_scroll: 1, enhance_crystal: 3 } },
  },
  {
    act: 5, saga: 2,
    chapter: 'HỒI II · CHƯƠNG 5',
    title: 'Bí Kíp Nguyên Tố Thất Truyền',
    mood: 'day',
    objective: 'Chế tạo ít nhất 1 Kỹ Năng mới (Chủ động [V] hoặc Nội tại) trong Lò Rèn [K] & nâng 1 Thiên Phú (NA/E/Q) lên Cấp 3+.',
    progressText: (G) => `Kỹ năng đã chế tạo (${Math.min(1, (G.skills?.owned?.length || 0))}/1) · Cấp Thiên Phú cao nhất (${Math.min(3, maxTalentLv(G))}/3)`,
    target: { x: CRAG.x, z: CRAG.z, label: 'Mở [K] Chế Kỹ Năng & [C] Nâng Thiên Phú' },
    checkDone: (G) => (G.skills?.owned?.length || 0) >= 1 && maxTalentLv(G) >= 3,
    introLines: [
      { speaker: 'Học Giả Aria', role: 'Kỵ Sĩ Thư Viện', color: '#78f5d8', text: 'Cuộn Bí Kíp Nguyên Tố trong hành trang của ngươi cho phép khắc kỹ năng mới vào phím [V] hoặc 2 ô Nội Tại! Hãy mở [K] -> tab "Chế Tạo Kỹ Năng" và nâng Thiên Phú trong [C]!' },
    ],
    completeLines: [
      { speaker: 'Lôi Vân', role: 'Pháp Sư Tinh Lôi', color: '#c48aff', text: 'Tuyệt vời! Sức mạnh nguyên tố hội tụ quanh người ngươi đã tăng vọt. Giờ là lúc thử lửa trong một Sự Kiện Thế Giới [T] để săn Thánh Di Vật và Xu Sự Kiện!' },
    ],
    rewards: { mora: 2200, primo: 320, arXp: 280, items: { talent_book: 2, enhance_crystal: 4, event_token: 10 }, weaponId: 'w_forge_wind' },
  },
  {
    act: 6, saga: 2,
    chapter: 'HỒI II · CHƯƠNG 6',
    title: 'Lời Thề Dưới Tán Phong Thu',
    mood: 'sunset',
    objective: 'Đạt Hạng Mạo Hiểm AR 5+, Lực Chiến ≥ 900 CP & hoàn thành 1 Sự Kiện Thế Giới [T].',
    progressText: (G) => `AR (${Math.min(5, G.ar)}/5) · Lực Chiến (${Math.min(900, G.power?.cp || 0)}/900) · Sự Kiện [T] (${Math.min(1, eventsDone(G))}/1)`,
    target: { x: CRAG.x - 10, z: CRAG.z - 12, label: 'Mở [T] tham gia Sự Kiện Thế Giới' },
    checkDone: (G) => G.ar >= 5 && (G.power?.cp || 0) >= 900 && eventsDone(G) >= 1,
    introLines: [
      { speaker: 'Diễm Ly', role: 'Kỵ Sĩ Hỏa Long', color: '#ff7847', text: 'Bọn Vực Sâu đang mở Đấu Trường Luyện Ngục và thả mưa Tinh Thạch khắp bản đồ! Bấm phím [T] mở bảng Sự Kiện Thế Giới để càn quét và gom đồ xịn!' },
    ],
    completeLines: [
      {
        speaker: 'Học Giả Aria', role: 'Truyền Âm Tinh Tú', color: '#ffe48c',
        text: 'Tin mật từ Đỉnh Băng Giá: một tòa cổ đài của tộc Tiên Linh Băng vừa bị giáo phái Malakor chiếm giữ. Ngươi muốn tiếp cận thế nào?',
        choiceKey: 'saga2_verdict',
        choices: [
          { id: 'save_all', path: 'light', label: '“Giải cứu các Tiên Linh Băng trước khi truy kích giáo phái!”', title: 'Người Giữ Lửa Phương Bắc', reply: 'Lòng nhân ái sẽ dẫn ánh sáng xuyên qua màn tuyết mù! Tiến lên Đỉnh Băng Giá!' },
          { id: 'hunt_leader', path: 'shadow', label: '“Đánh thẳng vào chỉ huy Vực Sâu để cắt đứt đầu não của chúng!”', title: 'Lưỡi Đao Phá Băng', reply: 'Nhanh gọn và tàn khốc. Mọi Vệ Binh Di Tích trên đỉnh tuyết hãy coi chừng!' },
        ],
      },
    ],
    rewards: { mora: 2600, primo: 400, arXp: 340, items: { abyss_shard: 2, astral_ore: 3, skill_scroll: 1 }, artReward: { star: 4 } },
  },

  /* ===================== ĐẠI HỒI III ===================== */
  {
    act: 7, saga: 3,
    chapter: 'HỒI III · CHƯƠNG 7',
    title: 'Vượt Bão Tuyết Đỉnh Băng Giá',
    mood: 'night',
    objective: 'Chinh phục núi tuyết Đỉnh Băng Giá (phía Bắc) mở Điểm Dịch Chuyển & thu thập 4 Phong Thần Đồng.',
    progressText: (G, w) => `Trại Băng Giá (${w?.waypoints?.find((x) => x.id === 'wp_snow')?.unlocked ? 1 : 0}/1) · Phong Thần Đồng (${Math.min(4, G.orbsTaken)}/4)`,
    target: { x: SNOW.x, z: SNOW.z, label: 'Trại Băng Giá' },
    checkDone: (G, w) => !!w?.waypoints?.find((x) => x.id === 'wp_snow')?.unlocked && G.orbsTaken >= 4,
    introLines: [
      { speaker: 'Băng Dao', role: 'Xạ Thủ Tuyết Sơn', color: '#82e0ff', text: 'Gió tuyết trên đỉnh núi đóng băng cả không khí — dùng Hỏa của Diễm Ly để phá Khiên Băng của Pháp Sư Vực Sâu và thu thập Phong Thần Đồng tăng Thể Lực tối đa!' },
    ],
    completeLines: [
      { speaker: 'Băng Dao', role: 'Xạ Thủ Tuyết Sơn', color: '#82e0ff', text: 'Chúng ta đã chạm đỉnh tuyết! Nhưng nhìn ra ngoài đường chân trời kìa — các Hoa Địa Mạch cổ đại đang rỉ năng lượng Hư Không vào lòng đất!' },
    ],
    rewards: { mora: 3000, primo: 420, arXp: 360, items: { abyss_shard: 2, talent_book: 2, enhance_crystal: 5 }, weaponId: 'w_forge_frost' },
  },
  {
    act: 8, saga: 3,
    chapter: 'HỒI III · CHƯƠNG 8',
    title: 'Thanh Tẩy Địa Mạch Biên Giới',
    mood: 'day',
    objective: 'Ra vùng biên giới vô tận (>150m) thanh tẩy 2 Hoa Địa Mạch & trang bị đủ 4 Thánh Di Vật trên 1 tướng.',
    progressText: (G) => `Hoa Địa Mạch (${Math.min(2, leyCount(G))}/2) · Thánh Di Vật đang mang (${Math.min(4, equippedArtCount(G))}/4)`,
    target: { x: 168, z: 35, label: 'Hoa Địa Mạch Biên Giới (>150m)' },
    checkDone: (G) => leyCount(G) >= 2 && equippedArtCount(G) >= 4,
    introLines: [
      { speaker: 'Lôi Vân', role: 'Pháp Sư Tinh Lôi', color: '#c48aff', text: 'Vượt quá biên giới 150m, thế giới sẽ tự động sinh địa hình vô tận kèm những Hoa Địa Mạch phát sáng vàng/xanh trên bản đồ nhỏ. Đồng thời hãy chế tạo & trang bị đủ 4 Thánh Di Vật để xây dựng lối Build của ngươi!' },
    ],
    completeLines: [
      { speaker: 'Người Kể Chuyện', role: 'Biên Niên Sử Tinh Tú', color: '#ffe48c', text: 'Hai mạch đất cổ đại đã ngừng rỉ khí tím! Bản đồ cổ chỉ thẳng về Đông Bắc: Cổng Vực Hư Không — nơi giam giữ Cổ Long Dvalos đang rung lên từng hồi!' },
    ],
    rewards: { mora: 3500, primo: 480, arXp: 420, items: { astral_ore: 4, abyss_shard: 3, skill_scroll: 1 }, artReward: { star: 5 } },
  },
  {
    act: 9, saga: 3,
    chapter: 'HỒI III · CHƯƠNG 9',
    title: 'Hồi Chuông Trước Vực Hư Không',
    mood: 'void',
    objective: 'Mở Điểm Dịch Chuyển Cổng Vực Hư Không (Đông Bắc), đạt AR 9+ & tiêu diệt tổng cộng 30 quái vật.',
    progressText: (G, w) => `Cổng Vực Hư Không (${w?.waypoints?.find((x) => x.id === 'wp_void')?.unlocked ? 1 : 0}/1) · AR (${Math.min(9, G.ar)}/9) · Quái (${Math.min(30, G.kills)}/30)`,
    target: { x: VOID.x - 10, z: VOID.z + 10, label: 'Cổng Vực Hư Không' },
    checkDone: (G, w) => !!w?.waypoints?.find((x) => x.id === 'wp_void')?.unlocked && G.ar >= 9 && G.kills >= 30,
    introLines: [
      { speaker: 'Học Giả Aria', role: 'Kỵ Sĩ Thư Viện', color: '#78f5d8', text: 'Cảnh báo: khi Cấp Thế Giới của ngươi tăng, Cổ Long Dvalos cũng mạnh hơn gấp nhiều lần! Hãy chuẩn bị Đan Bạo Kích & Dầu Nguyên Tố trong Lò Rèn [K] trước khi bước vào đấu trường!' },
    ],
    completeLines: [
      { speaker: 'Cổ Long Hư Không · Dvalos', role: 'Chúa Tể Bão Tố Bị Nguyền', color: '#d89eff', text: 'GÀOOOOO!! Kẻ phàm trần mang hơi thở của Tinh Tú... Ngươi đã phá vỡ ba tầng phong ấn để đứng trước cổng lãnh địa của ta. Hãy bước vào đi!' },
    ],
    rewards: { mora: 4000, primo: 520, arXp: 460, items: { elixir_crit: 2, oil_elem: 2, tonic_aegis: 2 } },
  },

  /* ===================== ĐẠI HỒI IV ===================== */
  {
    act: 10, saga: 4,
    chapter: 'HỒI IV · CHƯƠNG 10',
    title: 'Khúc Bi Tráng Của Cổ Long Dvalos',
    mood: 'void',
    objective: 'Tiến vào Vực Hư Không (Đông Bắc) và đánh bại Cổ Long Hư Không · Dvalos!',
    progressText: (G) => `Đánh bại Cổ Long Dvalos (${G.flags.bossDead ? 1 : 0}/1)`,
    target: { x: VOID.x, z: VOID.z, label: 'Vực Hư Không · Boss Dvalos' },
    checkDone: (G) => !!G.flags.bossDead,
    introLines: [
      { speaker: 'Diễm Ly', role: 'Kỵ Sĩ Hỏa Long', color: '#ff7847', text: 'Chú ý các vòng đỏ cảnh báo đòn nặng của Dvalos! Giữ Chuột Phải hoặc phím [R] đúng lúc để PHẢN ĐÒN (Parry) làm nó choáng, rồi dồn toàn lực Q + Kỹ năng [V]!' },
    ],
    completeLines: [
      { speaker: 'Cổ Long Dvalos', role: 'Thần Thú Bầu Trời', color: '#9cf8ff', text: 'Khụ... Chiếc đinh nguyền rủa đầu tiên đã vỡ... Nhưng ta chỉ là kẻ gác cổng! Malakor đã dùng bản thể của người song sinh ngươi để mở Cánh Cổng Tinh Tú ở tầng sâu hơn!' },
      {
        speaker: 'Cổ Long Dvalos', role: 'Thần Thú Bầu Trời', color: '#9cf8ff',
        text: 'Ta trao ngươi Lõi Cổ Long đầu tiên. Ngươi sẽ dùng sức mạnh này theo con đường nào?',
        choiceKey: 'dragon_fate',
        choices: [
          { id: 'redeem', path: 'light', label: '“Ta sẽ dùng Lõi Cổ Long để chữa lành bầu trời & cứu người song sinh!”', title: 'Ánh Sáng Cứu Chuộc', reply: 'Linh hồn bầu trời sẽ ban phước cho những đòn đánh của ngươi!' },
          { id: 'vanquish', path: 'shadow', label: '“Ta sẽ rèn Thần Binh Hủy Diệt, nghiền nát cả Malakor lẫn Vực Sâu!”', title: 'Long Đế Phán Quyết', reply: 'Ý chí sắt đá như vậy mới đủ sức chống lại kẻ thao túng tinh tú!' },
        ],
      },
    ],
    rewards: { mora: 5500, primo: 800, arXp: 620, items: { boss_core: 2, abyss_shard: 4, skill_scroll: 2, talent_book: 3 }, artReward: { star: 5 } },
  },
  {
    act: 11, saga: 4,
    chapter: 'HỒI IV · CHƯƠNG 11',
    title: 'Vết Nứt Đằng Sau Bầu Trời',
    mood: 'sunset',
    objective: 'Cường hóa 1 Thánh Di Vật lên +5 trở lên, chế tạo ít nhất 3 món đồ tại Lò Rèn [K] & đạt Cấp Thế Giới WL 2+.',
    progressText: (G) => `Cường hóa TDV (+${Math.min(5, maxArtEnh(G))}/+5) · Chế tạo (${Math.min(3, craftedCount(G))}/3) · Cấp Thế Giới (WL ${Math.min(2, G.power?.wl || 0)}/2)`,
    target: { x: CITY.x, z: CITY.z, label: 'Mở [K] Rèn Đồ & [C] Cường Hóa TDV' },
    checkDone: (G) => maxArtEnh(G) >= 5 && craftedCount(G) >= 3 && (G.power?.wl || 0) >= 2,
    introLines: [
      { speaker: 'Học Giả Aria', role: 'Kỵ Sĩ Thư Viện', color: '#78f5d8', text: 'Bầu trời vừa rạn nứt lần thứ hai — quái vật trên khắp lục địa đang tiến hóa theo Cấp Thế Giới (WL) của ngươi! Hãy cường hóa Thánh Di Vật lên +5 và rèn trang bị mạnh hơn để chạm mốc WL 2!' },
    ],
    completeLines: [
      { speaker: 'Học Giả Aria', role: 'Kỵ Sĩ Thư Viện', color: '#78f5d8', text: 'Lực Chiến của ngươi đã vượt ngưỡng WL 2! Một tín hiệu quen thuộc của người song sinh vừa xuất hiện trong các Sự Kiện Đột Biến ngoài chiến trường!' },
    ],
    rewards: { mora: 5000, primo: 600, arXp: 540, items: { enhance_crystal: 8, astral_ore: 5, talent_book: 3 } },
  },
  {
    act: 12, saga: 4,
    chapter: 'HỒI IV · CHƯƠNG 12',
    title: 'Dấu Vết Người Song Sinh',
    mood: 'night',
    objective: 'Hoàn thành tổng cộng 2 Sự Kiện Thế Giới [T], thực hiện 3 lần Đỡ Hoàn Hảo (Parry) & tiêu diệt 60 quái vật.',
    progressText: (G) => `Sự Kiện [T] (${Math.min(2, eventsDone(G))}/2) · Parry (${Math.min(3, parriesDone(G))}/3) · Quái (${Math.min(60, G.kills)}/60)`,
    target: { x: STATUE.x, z: STATUE.z, label: 'Mở [T] Sự Kiện & luyện Parry [R/RMB]' },
    checkDone: (G) => eventsDone(G) >= 2 && parriesDone(G) >= 3 && G.kills >= 60,
    introLines: [
      { speaker: 'Bóng Hình Người Song Sinh', role: 'Ảo Ảnh Tinh Tú', color: '#ffe48c', text: '“Đừng đuổi theo ta nếu ngươi chưa làm chủ được thanh kiếm và nghệ thuật phản đòn... Hư Không đang dõi theo từng nhịp thở của ngươi.”' },
    ],
    completeLines: [
      { speaker: 'Diễm Ly', role: 'Kỵ Sĩ Hỏa Long', color: '#ff7847', text: 'Khoan đã! Bóng hình đó để lại một mảnh Huy Chương Tứ Bộ Thánh Di Vật — thứ chỉ kích hoạt khi ngươi hoàn thiện đủ 4 món cùng một Lối Build!' },
    ],
    rewards: { mora: 6200, primo: 700, arXp: 620, items: { boss_core: 1, skill_scroll: 2, event_token: 20 }, artReward: { star: 5 } },
  },

  /* ===================== ĐẠI HỒI V ===================== */
  {
    act: 13, saga: 5,
    chapter: 'HỒI V · CHƯƠNG 13',
    title: 'Bản Giao Hưởng Tứ Bộ Thánh Di Vật',
    mood: 'day',
    objective: 'Kích hoạt hiệu ứng Bộ 4 món Thánh Di Vật cho 1 nhân vật (cùng tên bộ!) & nâng 1 Kỹ Năng Chế Tạo lên Cấp 3+.',
    progressText: (G) => `Bộ 4 món TDV (${hasSet4Any(G) ? 1 : 0}/1) · Kỹ năng Chế Tạo (C.${Math.min(3, maxSkillLv(G))}/3)`,
    target: { x: CITY.x, z: CITY.z, label: 'Mở [K] Chế TDV cùng bộ & Nâng Kỹ Năng' },
    checkDone: (G) => hasSet4Any(G) && maxSkillLv(G) >= 3,
    introLines: [
      { speaker: 'Lôi Vân', role: 'Pháp Sư Tinh Lôi', color: '#c48aff', text: 'Vào [K] -> "Chế Tạo Thánh Di Vật", chọn đúng cùng 1 Bộ trong 6 Lối Build (Bạo Kích / Hấp Huyết / Tinh Thông / Thiết Vệ / Nộ Khí / Tốc Chiến) để kích hoạt sức mạnh Tứ Bộ thực thụ!' },
    ],
    completeLines: [
      { speaker: 'Lôi Vân', role: 'Pháp Sư Tinh Lôi', color: '#c48aff', text: 'Cộng hưởng Tứ Bộ đã thức tỉnh! Luồng năng lượng này đủ mạnh để dẫn đường chúng ta đi sâu vào Bốn Đại Lục Ẩn ngoài biên giới vô tận!' },
    ],
    rewards: { mora: 7500, primo: 800, arXp: 700, items: { abyss_shard: 5, astral_ore: 6, enhance_crystal: 10 } },
  },
  {
    act: 14, saga: 5,
    chapter: 'HỒI V · CHƯƠNG 14',
    title: 'Hành Trình Qua Bốn Đại Lục Ẩn',
    mood: 'sunset',
    objective: 'Đi xa vượt mốc 240m ngoài biên giới vô tận, thu thập 8 Phong Thần Đồng & thanh tẩy tổng cộng 4 Hoa Địa Mạch.',
    progressText: (G) => `Đi xa >240m (${G.flags.far240 ? 1 : 0}/1) · Thần Đồng (${Math.min(8, G.orbsTaken)}/8) · Địa Mạch (${Math.min(4, leyCount(G))}/4)`,
    target: { x: 255, z: 45, label: 'Biên Giới Vô Tận (>240m)' },
    checkDone: (G) => !!G.flags.far240 && G.orbsTaken >= 8 && leyCount(G) >= 4,
    introLines: [
      { speaker: 'Học Giả Aria', role: 'Kỵ Sĩ Thư Viện', color: '#78f5d8', text: 'Vượt qua 240m khỏi trung tâm Thảo Nguyên Gió là Rừng Phong Hoàng Hôn, Thung Lũng Anh Đào và Băng Nguyên Viễn Cổ — nơi các Địa Mạch cổ chứa đầy Quặng Tinh Tú!' },
    ],
    completeLines: [
      { speaker: 'Người Kể Chuyện', role: 'Biên Niên Sử Tinh Tú', color: '#ffe48c', text: 'Giữa vùng đất vô tận, bầu trời bỗng tối sầm lại — Chúa Tể Hư Không Đột Biến, cận vệ mạnh nhất của Malakor, đang đổ bộ qua cổng Sự Kiện Thế Giới!' },
    ],
    rewards: { mora: 8500, primo: 900, arXp: 780, items: { boss_core: 2, skill_scroll: 2, talent_book: 4 } },
  },
  {
    act: 15, saga: 5,
    chapter: 'HỒI V · CHƯƠNG 15',
    title: 'Thử Thách Của Chúa Tể Hư Không',
    mood: 'void',
    objective: 'Đạt AR 15+, Lực Chiến ≥ 2.400 CP & đánh bại Boss Đột Biến Thế Giới trong Sự Kiện [T].',
    progressText: (G) => `AR (${Math.min(15, G.ar)}/15) · Lực Chiến (${Math.min(2400, G.power?.cp || 0)}/2400) · Hạ Boss Đột Biến (${G.flags.overlordDead ? 1 : 0}/1)`,
    target: { x: VOID.x, z: VOID.z, label: 'Mở [T] -> Săn Chúa Tể Hư Không Đột Biến' },
    checkDone: (G) => G.ar >= 15 && (G.power?.cp || 0) >= 2400 && !!G.flags.overlordDead,
    introLines: [
      { speaker: 'Chúa Tể Hư Không Đột Biến', role: 'Tổng Chỉ Huy Quân Đoàn Malakor', color: '#ff5268', text: 'Kẻ phàm trần ngông cuồng! Ngươi dám đi tới tận đây sao? Mở cổng Sự Kiện [T] và gọi tên ta nếu ngươi đủ gan đối đầu!' },
    ],
    completeLines: [
      { speaker: 'Chúa Tể Hư Không Đột Biến', role: 'Bại Trận', color: '#ff8a98', text: 'Không thể nào... Đòn phản kích và lối build của ngươi đã vượt xa mọi tính toán của Vực Sâu... Cánh cổng cuối cùng dẫn tới Malakor đang hé mở rồi!' },
    ],
    rewards: { mora: 11000, primo: 1100, arXp: 900, items: { boss_core: 3, abyss_shard: 6, astral_ore: 8, event_token: 35 }, artReward: { star: 5 } },
  },

  /* ===================== ĐẠI HỒI VI ===================== */
  {
    act: 16, saga: 6,
    chapter: 'HỒI VI · CHƯƠNG 16',
    title: 'Rèn Thần Binh Hủy Diệt Hư Không',
    mood: 'sunset',
    objective: 'Sở hữu ít nhất 1 Vũ Khí 5★, nâng 1 Thiên Phú lên Cấp 6+ & hạ tổng cộng 120 quái vật.',
    progressText: (G) => `Vũ khí 5★ (${hasStar5Weapon(G) ? 1 : 0}/1) · Thiên Phú cao nhất (${Math.min(6, maxTalentLv(G))}/6) · Quái (${Math.min(120, G.kills)}/120)`,
    target: { x: CRAG.x, z: CRAG.z, label: 'Mở [K] Rèn Vũ Khí 5★ & [C] Nâng Thiên Phú' },
    checkDone: (G) => hasStar5Weapon(G) && maxTalentLv(G) >= 6 && G.kills >= 120,
    introLines: [
      { speaker: 'Thợ Rèn Cổ Đại · Varon', role: 'Linh Hồn Đỉnh Hoàng Kim', color: '#f5c452', text: 'Chỉ Thần Binh 5★ rèn từ Lõi Cổ Long và Mảnh Vực Sâu mới chém vỡ được kết giới tối thượng của Malakor! Hãy vào [K] rèn Thần Binh và nâng Thiên Phú lên Cấp 6!' },
    ],
    completeLines: [
      { speaker: 'Diễm Ly', role: 'Kỵ Sĩ Hỏa Long', color: '#ff7847', text: 'Thanh Thần Binh 5★ tỏa sáng rực rỡ cả bầu trời! Chỉ còn hai thử thách cuối cùng trước khi chúng ta kết thúc toàn bộ lời nguyền trên Aetheria!' },
    ],
    rewards: { mora: 13000, primo: 1200, arXp: 1050, items: { enhance_crystal: 14, skill_scroll: 3, talent_book: 5 } },
  },
  {
    act: 17, saga: 6,
    chapter: 'HỒI VI · CHƯƠNG 17',
    title: 'Hội Tụ Bảy Nguyên Tố',
    mood: 'day',
    objective: 'Thu thập đủ 12/12 Phong Thần Đồng, đạt AR 20+, hoàn thành 4 Sự Kiện Thế Giới [T] & kích 40 Phản Ứng Nguyên Tố.',
    progressText: (G) => `Thần Đồng (${Math.min(12, G.orbsTaken)}/12) · AR (${Math.min(20, G.ar)}/20) · Sự Kiện (${Math.min(4, eventsDone(G))}/4) · Phản Ứng (${Math.min(40, reactionsDone(G))}/40)`,
    target: { x: STATUE.x, z: STATUE.z, label: 'Thu thập đủ 12 Phong Thần Đồng & hoàn tất 4 Sự Kiện' },
    checkDone: (G) => G.orbsTaken >= 12 && G.ar >= 20 && eventsDone(G) >= 4 && reactionsDone(G) >= 40,
    introLines: [
      { speaker: 'Học Giả Aria', role: 'Kỵ Sĩ Thư Viện', color: '#78f5d8', text: 'Tất cả 12 Phong Thần Đồng trên lục địa là chìa khóa đánh thức Đài Thần Phong toàn phần! Hãy hội tụ bảy nguyên tố và chuẩn bị cho trận chiến cuối cùng!' },
    ],
    completeLines: [
      { speaker: 'Người Kể Chuyện', role: 'Ngai Vàng Tinh Tú', color: '#ffe066', text: 'Mười hai viên Phong Thần Đồng bay lên bầu trời kết thành vầng hào quang vĩnh cửu! Tại Vực Hư Không, Cổ Long Thức Tỉnh mang bóng tối Malakor đã xuất hiện lần cuối cùng!' },
    ],
    rewards: { mora: 16000, primo: 1600, arXp: 1300, items: { boss_core: 3, draught_energy: 3, elixir_crit: 3, oil_elem: 3 } },
  },
  {
    act: 18, saga: 6,
    chapter: 'HỒI VI · ĐẠI KẾT CỤC',
    title: 'Ngai Vàng Tinh Tú · Phán Quyết Cuối Cùng',
    mood: 'void',
    objective: 'Đạt Cấp Thế Giới WL 4+ (Lực Chiến ≥ 3.600 CP), tiến vào Vực Hư Không & hạ gục Cổ Long Dvalos Thức Tỉnh lần cuối (2 lần tổng cộng)!',
    progressText: (G) => `Cấp Thế Giới (WL ${Math.min(4, G.power?.wl || 0)}/4) · Lực Chiến (${Math.min(3600, G.power?.cp || 0)}/3600) · Hạ Cổ Long Dvalos (${Math.min(2, G.stats?.dvalosKills || 0)}/2)`,
    target: { x: VOID.x, z: VOID.z, label: 'Vực Hư Không · Trận Chiến Cuối Cùng' },
    checkDone: (G) => (G.power?.wl || 0) >= 4 && (G.power?.cp || 0) >= 3600 && (G.stats?.dvalosKills || 0) >= 2,
    introLines: [
      { speaker: 'Kẻ Dệt Hư Không · Malakor', role: 'Chúa Tể Vết Nứt Tinh Tú', color: '#e08cff', text: 'Hàng trăm trận chiến, tự tay rèn Thần Binh và tinh luyện Tứ Bộ... Cuối cùng ngươi cũng đứng ngang hàng với Tinh Tú! Hãy cho ta xem kết cục mà ngươi lựa chọn!' },
    ],
    completeLines: [
      {
        speaker: 'Kẻ Dệt Hư Không · Malakor', role: 'Tàn Ảnh Tan Biến', color: '#ffe066',
        text: 'Vết nứt tím trên bầu trời sụp đổ! Người song sinh bước ra từ dòng ánh sao, mỉm cười nhìn ngươi. Ngai Vàng Tinh Tú đang chờ lời tuyên thệ cuối cùng của huyền thoại Aetheria:',
        choiceKey: 'final_destiny',
        choices: [
          { id: 'dawn_king', path: 'light', label: '“Tái sinh bầu trời tự do — mở ra Kỷ Nguyên Bình Minh cho mọi sinh linh!”', title: 'Chí Tôn Bình Minh Tinh Tú', reply: 'Ánh nắng vàng rực lan tỏa khắp 11 vùng đất. Tên ngươi được khắc vĩnh viễn vào bầu trời Aetheria!' },
          { id: 'eternal_wanderer', path: 'freedom', label: '“Trao tự do cho thế giới, còn ta và người song sinh sẽ tiếp tục chu du vô tận!”', title: 'Lữ Khách Vô Cực Huyền Thoại', reply: 'Cơn gió nâng cánh lượn của hai người bay vút qua chân trời vô tận — hành trình không bao giờ dừng lại!' },
          { id: 'abyss_sovereign', path: 'shadow', label: '“Hấp thụ toàn bộ quyền năng Vực Sâu — trở thành Bạo Quân canh giữ ranh giới bóng tối!”', title: 'Đế Vương Hư Không Tối Thượng', reply: 'Bóng tối cúi đầu thần phục trước thanh kiếm của ngươi. Không một thế lực nào dám xâm phạm thế giới của ngươi nữa!' },
        ],
      },
      { speaker: 'Người Kể Chuyện', role: 'Hoàn Thành 6 Đại Hồi · 18 Chương Sử Thi', color: '#ffe48c', text: 'CHÚC MỪNG HUYỀN THOẠI! Bạn đã hoàn thành trọn vẹn 18 Chương Sử Thi Aetheria! Thế giới vô tận, Đấu Trường PvP, Sự Kiện Thế Giới và Cấp Thế Giới tối đa WL 9 vẫn tiếp tục mở rộng cùng sức mạnh của bạn!' },
    ],
    rewards: { mora: 30000, primo: 3200, arXp: 2000, items: { boss_core: 5, skill_scroll: 5, event_token: 60 }, title: 'Chí Tôn Tinh Tú Aetheria' },
  },
];

/* ===== 8 TRUYỀN THUYẾT PHỤ DÀI HƠI ===== */
export const SIDE_STORIES = [
  {
    id: 'side_seelie', name: 'Truyền Thuyết Tiên Linh Cổ',
    desc: 'Dẫn ít nhất 1 Tiên Linh phát sáng về Đài Tiên Linh cổ.',
    prog: (G, w) => `${(w?.seelies || []).filter((s) => s.done).length}/1`,
    checkDone: (G, w) => !!(w?.seelies?.some((s) => s.done)),
    rewards: { mora: 600, primo: 160, arXp: 100, items: { astral_ore: 1 } },
  },
  {
    id: 'side_ley', name: 'Bí Ẩn Hoa Địa Mạch Biên Giới',
    desc: 'Đi ra vùng chunk vô tận (>150m) và thanh tẩy 1 Hoa Địa Mạch.',
    prog: (G) => `${Math.min(1, leyCount(G))}/1`,
    checkDone: (G) => leyCount(G) >= 1,
    rewards: { mora: 1000, primo: 240, arXp: 150, items: { talent_book: 1 } },
  },
  {
    id: 'side_parry', name: 'Kiếm Thánh Phản Đòn',
    desc: 'Thực hiện thành công 5 lần Phản Đòn Hoàn Hảo (Parry bằng Chuột Phải / R).',
    prog: (G) => `${Math.min(5, parriesDone(G))}/5`,
    checkDone: (G) => parriesDone(G) >= 5,
    rewards: { mora: 1800, primo: 320, arXp: 220, items: { skill_scroll: 2 } },
  },
  {
    id: 'side_forge', name: 'Bậc Thầy Lò Rèn Hoàng Kim',
    desc: 'Rèn & Chế tạo tổng cộng 5 món đồ hoặc kỹ năng trong Lò Rèn [K].',
    prog: (G) => `${Math.min(5, craftedCount(G))}/5`,
    checkDone: (G) => craftedCount(G) >= 5,
    rewards: { mora: 2400, primo: 360, arXp: 260, items: { enhance_crystal: 6, astral_ore: 3 } },
  },
  {
    id: 'side_art10', name: 'Kiệt Tác Thánh Di Vật (+10)',
    desc: 'Cường hóa bất kỳ Thánh Di Vật nào đạt cấp +10 trở lên.',
    prog: (G) => `+${Math.min(10, maxArtEnh(G))}/+10`,
    checkDone: (G) => maxArtEnh(G) >= 10,
    rewards: { mora: 3200, primo: 480, arXp: 320, items: { abyss_shard: 4, enhance_crystal: 8 } },
  },
  {
    id: 'side_events', name: 'Chiến Thần Sự Kiện Thế Giới',
    desc: 'Hoàn thành 5 lần Sự Kiện Thế Giới [T] bất kỳ.',
    prog: (G) => `${Math.min(5, eventsDone(G))}/5`,
    checkDone: (G) => eventsDone(G) >= 5,
    rewards: { mora: 4000, primo: 600, arXp: 400, items: { event_token: 30, boss_core: 1 } },
  },
  {
    id: 'side_reactions', name: 'Học Giả Bảy Nguyên Tố',
    desc: 'Kích hoạt thành công 60 Phản Ứng Nguyên Tố trong chiến đấu.',
    prog: (G) => `${Math.min(60, reactionsDone(G))}/60`,
    checkDone: (G) => reactionsDone(G) >= 60,
    rewards: { mora: 2800, primo: 400, arXp: 300, items: { talent_book: 3, oil_elem: 2 } },
  },
  {
    id: 'side_slayer', name: 'Huyền Thoại Diệt Quái (200)',
    desc: 'Tiêu diệt tổng cộng 200 quái vật trên khắp thế giới mở Aetheria.',
    prog: (G) => `${Math.min(200, G.kills || 0)}/200`,
    checkDone: (G) => (G.kills || 0) >= 200,
    rewards: { mora: 6500, primo: 800, arXp: 550, items: { boss_core: 2, skill_scroll: 3 } },
  },
];

export function defaultStoryState(displayName = 'Lữ Khách') {
  return { act: 1, step: 0, choices: {}, path: { light: 0, freedom: 0, shadow: 0 }, seen: [], sideDone: {}, title: 'Kẻ Ngoại Lai', displayName };
}

export function getActiveStoryAct(story) {
  const actNum = story?.act || 1;
  return STORY_ACTS.find((a) => a.act === actNum) || null;
}

export function getStoryAlignmentLabel(story) {
  const p = story?.path || { light: 0, freedom: 0, shadow: 0 };
  if (p.light >= p.freedom && p.light >= p.shadow && p.light > 0) return '☀ Đạo Ánh Sáng';
  if (p.shadow >= p.light && p.shadow >= p.freedom && p.shadow > 0) return '🌑 Đạo Bóng Tối';
  if (p.freedom > 0) return '🌪 Đạo Tự Do';
  return '✦ Chưa định hình';
}
