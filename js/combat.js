'use strict';
import { ELEMENTS } from './data.js';
import { SFX } from './audio.js';

/* ===== 10+ PHẢN ỨNG NGUYÊN TỐ CHUẨN GENSHIN IMPACT =====
 * - Hỏa + Băng   = TAN CHẢY (Melt: Hỏa kích ×2.0, Băng kích ×1.5!)
 * - Hỏa + Thủy   = BỐC HƠI (Vaporize: Thủy kích ×2.0, Hỏa kích ×1.5!)
 * - Hỏa + Lôi    = QUÁ TẢI (Overload: nổ AoE hất văng!)
 * - Băng + Lôi   = SIÊU DẪN (Superconduct: giảm 40% phòng ngự!)
 * - Băng + Thủy  = ĐÓNG BĂNG (Freeze: đóng băng bất động!)
 * - Thủy + Lôi   = ĐIỆN CẢM (Electro-Charged: giật sét lan liên tục!)
 * - Thảo + Thủy  = SUM SUÊ (Bloom: rơi Hạt Thảo tự nổ — gặp Lôi thành Nảy Mầm, gặp Hỏa thành Bung Tỏa!)
 * - Thảo + Hỏa   = THIÊU ĐỐT (Burning: đốt cháy liên tục!)
 * - Gió + (Mọi)  = KHUẾCH TÁN (Swirl: lan truyền nguyên tố AoE!)
 * - Nham + (Mọi) = KẾT TINH (Crystallize: rơi Mảnh Khiên nhặt để bọc khiên!)
 */
export function resolveElementalReaction(target, incomingEl, baseDmg, ctx) {
  if (!incomingEl) return { dmg: baseDmg, reaction: null };
  const prev = target.aura;
  const em = ctx.em || 0;
  const reactBonus = (ctx.reactMult || 1) * (1 + (em / (em + 320)) * 0.85);
  let mult = 1, reaction = null, color = ELEMENTS[incomingEl].color;

  if (prev && prev !== incomingEl) {
    const pair = [prev, incomingEl].sort().join('+');
    if (pair === 'cryo+pyro') {
      mult = (incomingEl === 'pyro' ? 2.0 : 1.5) * reactBonus;
      reaction = `TAN CHẢY ×${mult.toFixed(1)}!`; color = '#ff9852'; target.aura = null;
      ctx.aoeBurst(target.x, target.y + 1.2, target.z, 0xffa85c, 22, 5.2);
    } else if (pair === 'hydro+pyro') {
      mult = (incomingEl === 'hydro' ? 2.0 : 1.5) * reactBonus;
      reaction = `BỐC HƠI ×${mult.toFixed(1)}!`; color = '#ffd86b'; target.aura = null;
      ctx.aoeBurst(target.x, target.y + 1.2, target.z, 0xcceeff, 20, 4.6);
    } else if (pair === 'electro+pyro') {
      mult = 1.25 * reactBonus; reaction = 'QUÁ TẢI!'; color = '#ff6ec7'; target.aura = null;
      ctx.aoeDamage(target.x, target.z, 6.4, baseDmg * 1.0 * reactBonus, null, 12);
      ctx.aoeBurst(target.x, target.y + 1.2, target.z, 0xff66cc, 28, 6.6);
      ctx.shake(0.65);
    } else if (pair === 'cryo+electro') {
      mult = 1.25 * reactBonus; reaction = 'SIÊU DẪN!'; color = '#9be8ff'; target.defShred = 9; target.aura = null;
      ctx.aoeDamage(target.x, target.z, 5.6, baseDmg * 0.65 * reactBonus, null, 5);
      ctx.aoeBurst(target.x, target.y + 1.2, target.z, 0x8be0ff, 22, 5.8);
    } else if (pair === 'cryo+hydro') {
      mult = 1.2 * reactBonus; reaction = 'ĐÓNG BĂNG!'; color = '#a8f0ff'; target.frozen = 3.5; target.aura = null;
      ctx.aoeBurst(target.x, target.y + 1.2, target.z, 0x9cf0ff, 20, 4.0);
    } else if (pair === 'electro+hydro') {
      mult = 1.3 * reactBonus; reaction = 'ĐIỆN CẢM!'; color = '#b894ff'; target.electroCharged = 4.0; target.aura = null;
      ctx.aoeDamage(target.x, target.z, 6.0, baseDmg * 0.55 * reactBonus, 'electro', 3);
      ctx.aoeBurst(target.x, target.y + 1.2, target.z, 0xc48aff, 20, 5.2);
    } else if (pair === 'dendro+hydro') {
      mult = 1.2 * reactBonus; reaction = 'SUM SUÊ!'; color = '#7be856'; target.aura = null;
      ctx.spawnDendroCore(target.x, target.y, target.z, baseDmg * 1.35 * reactBonus);
      ctx.aoeBurst(target.x, target.y + 1.2, target.z, 0x7be856, 18, 4.0);
    } else if (pair === 'dendro+pyro') {
      mult = 1.25 * reactBonus; reaction = 'THIÊU ĐỐT!'; color = '#ff8836'; target.burning = 5.0;
      ctx.aoeBurst(target.x, target.y + 1.2, target.z, 0xff7728, 20, 4.4);
    } else if (prev === 'anemo' || incomingEl === 'anemo') {
      const spread = prev === 'anemo' ? incomingEl : prev;
      if (spread !== 'geo' && spread !== 'dendro') {
        mult = 1.35 * reactBonus; reaction = `KHUẾCH TÁN · ${ELEMENTS[spread].name.toUpperCase()}!`; color = ELEMENTS[spread].color;
        target.aura = null;
        ctx.aoeDamage(target.x, target.z, 7.2, baseDmg * 0.7 * reactBonus, spread, 6);
        ctx.aoeBurst(target.x, target.y + 1.2, target.z, ELEMENTS[spread].hex, 26, 7.2);
      }
    } else if (prev === 'geo' || incomingEl === 'geo') {
      const shEl = prev === 'geo' ? incomingEl : prev;
      if (shEl !== 'anemo' && shEl !== 'dendro') {
        mult = 1.2 * reactBonus; reaction = `KẾT TINH · ${ELEMENTS[shEl].name.toUpperCase()}!`; color = ELEMENTS[shEl].color;
        target.aura = null;
        ctx.spawnShard(target.x, target.y, target.z, shEl);
      }
    }
    if (reaction) SFX.play('react');
  } else {
    target.aura = incomingEl;
    target.auraT = 8.0;
  }

  return { dmg: Math.round(baseDmg * mult), reaction, color };
}
