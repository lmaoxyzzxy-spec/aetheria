'use strict';
import { ELEMENTS } from './data.js';
import { SFX } from './audio.js';

/* ===== HỆ THỐNG PHẢN ỨNG NGUYÊN TỐ CHUẨN GENSHIN IMPACT =====
 * - Hỏa + Băng   = TAN CHẢY (Melt, x2.0 sát thương!)
 * - Hỏa + Thủy   = BỐC HƠI (Vaporize, x1.5 sát thương!)
 * - Hỏa + Lôi    = QUÁ TẢI (Overload, nổ AoE đẩy văng!)
 * - Băng + Lôi   = SIÊU DẪN (Superconduct, giảm giáp 40%!)
 * - Băng + Thủy  = ĐÓNG BĂNG (Freeze, hóa băng bất động!)
 * - Gió + (Mọi)  = KHUẾCH TÁN (Swirl, lan truyền nguyên tố AoE!)
 */
export function resolveElementalReaction(target, incomingEl, baseDmg, ctx) {
  if (!incomingEl) return { dmg: baseDmg, reaction: null };
  const prev = target.aura;
  let mult = 1, reaction = null, color = ELEMENTS[incomingEl].color;

  if (prev && prev !== incomingEl) {
    const pair = [prev, incomingEl].sort().join('+');
    if (pair === 'cryo+pyro') {
      mult = 2.0; reaction = 'TAN CHẢY!'; color = '#ff9852'; target.aura = null;
      ctx.aoeBurst(target.x, target.y + 1.2, target.z, 0xffa85c, 22, 5.2);
    } else if (pair === 'hydro+pyro') {
      mult = 1.5; reaction = 'BỐC HƠI!'; color = '#ffd86b'; target.aura = null;
      ctx.aoeBurst(target.x, target.y + 1.2, target.z, 0xcceeff, 18, 4.4);
    } else if (pair === 'electro+pyro') {
      mult = 1.25; reaction = 'QUÁ TẢI!'; color = '#ff6ec7'; target.aura = null;
      ctx.aoeDamage(target.x, target.z, 6.2, baseDmg * 0.95, null, 11);
      ctx.aoeBurst(target.x, target.y + 1.2, target.z, 0xff66cc, 28, 6.4);
      ctx.shake(0.65);
    } else if (pair === 'cryo+electro') {
      mult = 1.25; reaction = 'SIÊU DẪN!'; color = '#9be8ff'; target.defShred = 8; target.aura = null;
      ctx.aoeDamage(target.x, target.z, 5.4, baseDmg * 0.6, null, 5);
      ctx.aoeBurst(target.x, target.y + 1.2, target.z, 0x8be0ff, 22, 5.6);
    } else if (pair === 'cryo+hydro') {
      mult = 1.2; reaction = 'ĐÓNG BĂNG!'; color = '#a8f0ff'; target.frozen = 3.2; target.aura = null;
      ctx.aoeBurst(target.x, target.y + 1.2, target.z, 0x9cf0ff, 20, 4.0);
    } else if (prev === 'anemo' || incomingEl === 'anemo') {
      const spread = prev === 'anemo' ? incomingEl : prev;
      mult = 1.35; reaction = `KHUẾCH TÁN · ${ELEMENTS[spread].name.toUpperCase()}!`; color = ELEMENTS[spread].color;
      target.aura = null;
      ctx.aoeDamage(target.x, target.z, 6.8, baseDmg * 0.65, spread, 6);
      ctx.aoeBurst(target.x, target.y + 1.2, target.z, ELEMENTS[spread].hex, 26, 7.0);
    }
    if (reaction) SFX.play('react');
  } else {
    target.aura = incomingEl;
    target.auraT = 8.0;
  }

  return { dmg: Math.round(baseDmg * mult), reaction, color };
}
