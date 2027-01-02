'use strict';
import { STATUE, CITY, ISLE, CRAG, SNOW, VOID } from './world.js';

/* ===== HỆ THỐNG CỐT TRUYỆN 6 CHƯƠNG KỊCH TÍNH CÓ PHÂN NHÁNH LỰA CHỌN & CẮT CẢNH ("BIÊN NIÊN SỬ AETHERIA") ===== */
export const STORY_ACTS = [
  {
    act: 1,
    chapter: 'CHƯƠNG MỞ ĐẦU · MÀN I',
    title: 'Kẻ Ngoại Lai Tay Trắng',
    mood: 'day',
    objective: 'Chạy tới Đài Thần Phong phía Bắc và nhấn [F] để đánh thức sức mạnh Gió.',
    target: { x: STATUE.x, z: STATUE.z, label: 'Đài Thần Phong' },
    checkDone: (G) => !!G.flags.statue,
    introLines: [
      { speaker: 'Người Kể Chuyện', role: 'Biên Niên Sử Tinh Tú', color: '#ffe48c', text: 'Bạn tỉnh dậy trên sườn đồi Thảo Nguyên Gió. Không một đồng Mora, không một mảnh vật phẩm — chỉ còn thanh Kiếm Cùn cũ kỹ và ký ức vỡ vụn về người song sinh bị cuốn vào vết nứt tím trên bầu trời.' },
      { speaker: 'Học Giả Aria', role: 'Kỵ Sĩ Thư Viện Phong Lĩnh', color: '#78f5d8', text: 'Khoan đã! Ngươi từ trên vết nứt Hư Không rơi xuống phải không?! Cẩn thận — luồng gió quanh Đài Thần Phong đang gào thét dữ dội, còn bọn Mặt Nạ thì kéo đến ngày càng đông!' },
      {
        speaker: 'Học Giả Aria', role: 'Kỵ Sĩ Thư Viện Phong Lĩnh', color: '#78f5d8',
        text: 'Trên người ngươi chẳng có gì ngoài hai bàn tay trắng... Ngươi thực sự muốn bước vào cơn bão này cùng ta chứ?',
        choiceKey: 'prologue_oath',
        choices: [
          { id: 'seek_twin', label: '“Ta phải tìm lại người thân đã bị vết nứt cuốn đi!”', title: 'Kẻ Tìm Kiếm Ánh Sao', reply: 'Ánh mắt ngươi thật kiên định! Đài Thần Phong biết lắng nghe những lời nguyện cầu chân thành — hãy tới đó ngay!' },
          { id: 'protect', label: '“Nếu bầu trời này sắp sụp đổ, ta sẽ cầm kiếm giữ lấy nó.”', title: 'Hộ Vệ Cơn Gió', reply: 'Khí phách không hề tầm thường! Đi theo cột sáng ngọc phía Bắc — cộng hưởng với Đài Thần Phong sẽ đánh thức nguyên tố trong ngươi!' },
          { id: 'mystery', label: '“Vết nứt tím đó là gì? Ai đứng sau mọi chuyện?”', title: 'Người Phá Giải Bí Ẩn', reply: 'Người ta gọi kẻ đó là “Kẻ Dệt Hư Không · Malakor”. Hắn đang giam cầm Cổ Long Dvalos... Hãy tới Đài Thần Phong trước khi quá muộn!' },
        ],
      },
    ],
    completeLines: [
      { speaker: 'Cộng Hưởng Thần Phong', role: 'Thức Tỉnh Nguyên Tố', color: '#54e0b8', text: 'Luồng gió ngọc bích bùng nổ từ Đài Thần Phong! Mặt đất rung chuyển — một tiểu đội trinh sát Hư Không bất ngờ phục kích, nhưng một ngọn lửa đỏ rực bất chợt lao xuống từ bầu trời!' },
      { speaker: 'Diễm Ly', role: 'Kỵ Sĩ Hỏa Long · 5★', color: '#ff7847', text: 'Ha! Một kẻ tay trắng dám một mình đánh thức Đài Thần Phong sao? Thú vị đấy! Ta là Diễm Ly — từ giờ thanh trọng kiếm Hỏa này sẽ yểm trợ sau lưng ngươi!' },
      { speaker: 'Diễm Ly', role: 'Kỵ Sĩ Hỏa Long · 5★', color: '#ff7847', text: 'Nhanh lên! Đàn Hạc Gió ở Thành Phong Lĩnh vừa bị giáo phái Hư Không đánh cắp. Qua cầu đá phía Tây Bắc cùng ta ngay!' },
    ],
    rewards: { mora: 600, primo: 160, arXp: 120, items: { sweet_flower: 3, roast_fowl: 1 }, recruitHero: 'diemly' },
    ambush: { x: STATUE.x + 5, z: STATUE.z + 5, types: ['slime_pyro', 'hilichurl'] },
  },
  {
    act: 2,
    chapter: 'CHƯƠNG II · MÀN II',
    title: 'Khúc Ca Bị Đánh Cắp Của Phong Lĩnh',
    mood: 'sunset',
    objective: 'Băng qua cầu đá tới Thành Phong Lĩnh (Tây Bắc) & kích hoạt Điểm Dịch Chuyển Quảng Trường.',
    target: { x: CITY.x, z: CITY.z, label: 'Thành Phong Lĩnh' },
    checkDone: (G, world) => !!world?.waypoints?.find((w) => w.id === 'wp_city')?.unlocked,
    introLines: [
      { speaker: 'Diễm Ly', role: 'Kỵ Sĩ Hỏa Long', color: '#ff7847', text: 'Nhìn bầu trời hoàng hôn trên cối xay gió kìa... Đàn Hạc Gió là báu vật trấn an Cổ Long Dvalos. Mất nó, cơn cuồng phong sẽ nuốt chửng cả Thành Phong Lĩnh!' },
    ],
    completeLines: [
      { speaker: 'Băng Dao', role: 'Xạ Thủ Tuyết Sơn · 4★', color: '#82e0ff', text: 'Đứng im. Mũi tên băng này không nhắm vào hai người — mà nhắm vào tên gián điệp Hư Không đang trốn sau tháp chuông kia.' },
      {
        speaker: 'Băng Dao', role: 'Xạ Thủ Tuyết Sơn · 4★', color: '#82e0ff',
        text: 'Hắn đã chạy thoát về phía Đảo Mộng giữa Hồ Ánh Sao cùng chiếc rương phong ấn chứa Mảnh Ký Ức Hư Không. Kế hoạch của ngươi là gì?',
        choiceKey: 'city_tactic',
        choices: [
          { id: 'bold', label: '“Tấn công trực diện! Băng và Hỏa sẽ kích Tan Chảy quét sạch chúng!”', title: 'Ngọn Giáo Phá Trận', reply: 'Quyết đoán lắm. Ta thích phong cách đó — ta sẽ gia nhập đội hình của ngươi ngay bây giờ!' },
          { id: 'stealth', label: '“Phục kích bằng cung Băng từ bờ hồ, khóa chặt đường rút lui của chúng.”', title: 'Bóng Ma Bão Tuyết', reply: 'Chính xác và lạnh lùng như băng giá Đỉnh Tuyết. Hợp tác với ngươi chắc chắn sẽ không làm ta thất vọng!' },
        ],
      },
    ],
    rewards: { mora: 1000, primo: 320, arXp: 180, items: { mint: 4, roast_fowl: 2 }, recruitHero: 'bangdao' },
  },
  {
    act: 3,
    chapter: 'CHƯƠNG III · MÀN III',
    title: 'Sự Thật Bị Phong Ấn Ở Đảo Mộng',
    mood: 'day',
    objective: 'Tiến tới Đảo Mộng giữa Hồ Ánh Sao (Đông Bắc), hạ sạch trại quái & mở Rương Phong Ấn.',
    target: { x: ISLE.x, z: ISLE.z, label: 'Đảo Mộng Hồ Ánh Sao' },
    checkDone: (G, world) => {
      const ch = world?.chests?.find((c) => c.campId === 'camp_isle');
      return !!(ch && ch.open);
    },
    introLines: [
      { speaker: 'Băng Dao', role: 'Xạ Thủ Tuyết Sơn', color: '#82e0ff', text: 'Từ quảng trường có thể bung Cánh Gió (nhấn Space ×2 trên không) lượn thẳng qua Hồ Ánh Sao tới Đảo Mộng!' },
    ],
    completeLines: [
      { speaker: 'Mảnh Ký Ức Hư Không', role: 'Ảo Ảnh Cổ Xưa', color: '#c48aff', text: 'Ánh chớp tím lóe lên từ chiếc rương! Một hình ảnh hiện ra: Cổ Long Dvalos từng là Thần Thú bảo vệ bầu trời, nhưng bị Kẻ Dệt Hư Không đóng ba mũi gai nguyền rủa vào lưng!' },
      { speaker: 'Lôi Vân', role: 'Pháp Sư Tinh Lôi · 4★', color: '#c48aff', text: 'ẦM!! Một tia sét xé ngang bầu trời đánh tan làn khói nguyền rủa! “Thú vị thật — cuối cùng cũng có người đủ bản lĩnh chạm tới bí mật của Cổ Long.”' },
      { speaker: 'Lôi Vân', role: 'Pháp Sư Tinh Lôi · 4★', color: '#c48aff', text: 'Ta là Lôi Vân. Muốn giải ấn cho Dvalos, chúng ta phải kích hoạt Điểm Dịch Chuyển ở Vách Đá Hoàng Kim phía Đông Nam để lấy cộng hưởng Nham Thạch!' },
    ],
    rewards: { mora: 1500, primo: 480, arXp: 240, items: { crystal_ore: 3, sun_juice: 2 }, recruitHero: 'loivan', weaponId: 'w_wind_blade' },
  },
  {
    act: 4,
    chapter: 'CHƯƠNG IV · MÀN IV',
    title: 'Lời Thề Dưới Vách Đá Hoàng Kim',
    mood: 'sunset',
    objective: 'Khám phá Vách Đá Hoàng Kim (Đông Nam) & mở khóa Điểm Dịch Chuyển Đỉnh Đá Hoàng Kim.',
    target: { x: CRAG.x, z: CRAG.z, label: 'Đỉnh Đá Hoàng Kim' },
    checkDone: (G, world) => !!world?.waypoints?.find((w) => w.id === 'wp_crag')?.unlocked,
    introLines: [
      { speaker: 'Lôi Vân', role: 'Pháp Sư Tinh Lôi', color: '#c48aff', text: 'Cẩn thận các Vệ Binh Di Tích cổ đại tuần tra giữa rừng phong vàng — hãy tận dụng Né Hoàn Hảo (Shift khi vòng đỏ hiện lên) để phản kích!' },
    ],
    completeLines: [
      { speaker: 'Học Giả Aria', role: 'Truyền Âm Tinh Tú', color: '#ffe48c', text: 'Trụ đá Hoàng Kim đã cộng hưởng! Nhưng ta vừa giải mã xong cổ thư: khi đối mặt Cổ Long Dvalos ở Vực Hư Không, ngươi sẽ phải đưa ra lựa chọn định mệnh...' },
      {
        speaker: 'Diễm Ly', role: 'Kỵ Sĩ Hỏa Long', color: '#ff7847',
        text: 'Dvalos đang đau đớn tột cùng vì lời nguyền, nhưng nó cũng có thể hủy diệt cả vương quốc. Khi thời khắc đến, ngươi sẽ chọn con đường nào?',
        choiceKey: 'dragon_fate',
        choices: [
          { id: 'redeem', label: '“Phá vỡ gai nguyền rủa — cứu chuộc linh hồn Cổ Long!”', title: 'Ánh Sáng Cứu Chuộc', reply: 'Nếu có thể giải thoát nó khỏi bóng tối, bầu trời Aetheria sẽ mãi ghi nhớ tên ngươi!' },
          { id: 'vanquish', label: '“Bất kể quá khứ là ai, kẻ uy hiếp sinh linh đều phải bị trừng phạt!”', title: 'Lưỡi Kiếm Phán Quyết', reply: 'Lạnh lùng và kiên quyết... Dù thế nào, cả đội vẫn sẽ sát cánh cùng ngươi tiến lên Đỉnh Băng Giá!' },
        ],
      },
    ],
    rewards: { mora: 2200, primo: 640, arXp: 300, items: { crystal_ore: 5, mint_jelly: 2 }, weaponId: 'w_flame_clay' },
  },
  {
    act: 5,
    chapter: 'CHƯƠNG V · MÀN V',
    title: 'Bão Tuyết Đỉnh Băng & Ngọn Đuốc Khai Mở',
    mood: 'night',
    objective: 'Chinh phục núi tuyết Đỉnh Băng Giá (phía Bắc) & mở khóa Điểm Dịch Chuyển Trại Băng Giá.',
    target: { x: SNOW.x, z: SNOW.z, label: 'Trại Băng Giá' },
    checkDone: (G, world) => !!world?.waypoints?.find((w) => w.id === 'wp_snow')?.unlocked,
    introLines: [
      { speaker: 'Băng Dao', role: 'Xạ Thủ Tuyết Sơn', color: '#82e0ff', text: 'Gió tuyết trên đỉnh núi lạnh thấu xương — dùng Hỏa của Diễm Ly để phá Khiên Băng của Pháp Sư Vực Sâu cực nhanh!' },
    ],
    completeLines: [
      { speaker: 'Lôi Vân', role: 'Pháp Sư Tinh Lôi', color: '#c48aff', text: 'Phong ấn cuối cùng đã vỡ! Nhìn về phía Đông Bắc kìa — mây tím đang xoáy cuồn cuộn trên Vực Hư Không. Cổ Long Dvalos đang gầm vang gọi tên ngươi!' },
      { speaker: 'Học Giả Aria', role: 'Kỵ Sĩ Thư Viện', color: '#78f5d8', text: 'Hãy nâng cấp nhân vật, rèn vũ khí, nấu thức ăn tăng công — rồi bước vào trận chiến quyết định vận mệnh Aetheria! (Hoặc mời bạn bè vào Thế Giới của ngươi cùng hạ Boss!)' },
    ],
    rewards: { mora: 3000, primo: 800, arXp: 380, items: { roast_fowl: 3, sun_juice: 3 }, weaponId: 'w_frost_bow' },
  },
  {
    act: 6,
    chapter: 'CHƯƠNG VI · ĐẠI KẾT CỤC',
    title: 'Bầu Trời Không Còn Xiềng Xích',
    mood: 'void',
    objective: 'Tiến vào Vực Hư Không (Đông Bắc) và đánh bại Boss Cổ Long Hư Không · Dvalos!',
    target: { x: VOID.x, z: VOID.z, label: 'Vực Hư Không · Boss Dvalos' },
    checkDone: (G) => !!G.flags.bossDead,
    introLines: [
      { speaker: 'Cổ Long Hư Không · Dvalos', role: 'Chúa Tể Bão Tố Bị Nguyền', color: '#d89eff', text: 'GÀOOOOO!! Kẻ phàm trần nhỏ bé... Ngươi dám vác thanh kiếm tự do bước vào lãnh địa của ta sao?! Hãy nếm trải cơn thịnh nộ của bầu trời!' },
    ],
    completeLines: [
      { speaker: 'Người Kể Chuyện', role: 'Bình Minh Aetheria', color: '#ffe48c', text: 'Tiếng gầm xé trời tắt lịm. Những tinh thể tím vỡ tan thành hàng ngàn đốm sao vàng bay lên tầng mây, trả lại bầu trời xanh trong vắt cho toàn bộ lục địa!' },
      { speaker: 'Học Giả Aria', role: 'Kỵ Sĩ Thư Viện Phong Lĩnh', color: '#78f5d8', text: 'Ngươi đã làm được rồi! Từ hai bàn tay trắng không một xu dính túi, ngươi đã trở thành huyền thoại của Aetheria. Nhưng ngoài rìa chân trời vô tận ngoài kia, dấu vết của người song sinh vẫn đang chờ ngươi khám phá...' },
    ],
    rewards: { mora: 5000, primo: 1600, arXp: 600, items: { crystal_ore: 8, roast_fowl: 5 }, title: 'Người Giải Phóng Tinh Tú' },
  },
];

export const SIDE_STORIES = [
  {
    id: 'side_seelie',
    name: 'Truyền Thuyết Tiên Linh Cổ',
    desc: 'Đi theo 1 Tiên Linh phát sáng trên thảo nguyên và đưa nó về Đài Tiên Linh cổ.',
    checkDone: (G, world) => !!(world?.seelies?.some((s) => s.done)),
    rewards: { mora: 400, primo: 120, arXp: 80 },
  },
  {
    id: 'side_ley',
    name: 'Bí Ẩn Hoa Địa Mạch Ngoài Biên Giới',
    desc: 'Đi xa ra vùng chunk vô tận (>150m) và thanh tẩy 1 Hoa Địa Mạch.',
    checkDone: (G) => Object.keys(G.flags || {}).some((k) => k.startsWith('ley_')),
    rewards: { mora: 900, primo: 240, arXp: 150 },
  },
];

export function defaultStoryState(displayName = 'Lữ Khách') {
  return { act: 1, step: 0, choices: {}, seen: [], sideDone: {}, title: 'Kẻ Ngoại Lai', displayName };
}

export function getActiveStoryAct(story) {
  const actNum = story?.act || 1;
  return STORY_ACTS.find((a) => a.act === actNum) || null;
}
