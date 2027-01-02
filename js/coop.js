'use strict';
import { supabase, CLOUD } from './cloud.js';
import { ELEMENTS } from './data.js';
import { el, lerp, lerpAngle } from './core.js';

/* ===== HỆ THỐNG CO-OP TRỰC TUYẾN THỜI GIAN THỰC (Supabase Realtime Presence + Broadcast + Lời Mời!) ===== */
export function createCoopEngine(hooks) {
  let worldChannel = null;
  let inviteChannel = null;
  let currentCode = null;
  let sendAccum = 0;
  const remotes = new Map(); // userId -> { userId, name, gameId, ar, heroId, x,y,z,yaw, tx,ty,tz,tyaw, moving, sprinting, gliding, atkAnim, qPoseT, blocking, stunned, hp, maxHp, mesh, hpNode, lastSeen }
  const chatLog = [];
  let onlineMembers = [];
  let pvpEnabled = false;
  const pvpKills = new Map();

  function clearRemotes() {
    remotes.forEach((r) => {
      if (r.mesh) hooks.removeRemoteMesh(r.mesh);
      r.hpNode?.remove();
    });
    remotes.clear();
    onlineMembers = [];
  }

  const escHtml = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  function ensureRemote(p) {
    if (!p || !p.userId || p.userId === CLOUD.user?.id) return null;
    let r = remotes.get(p.userId);
    if (!r) {
      const mesh = hooks.createRemoteMesh(p.heroId || 'traveler');
      const hpNode = el(
        'div',
        'w-coop-tag' + (pvpEnabled ? ' pvp' : ''),
        `<div class="wc-row"><span class="wc-ar">AR ${Math.max(1, Number(p.ar) || 1)}</span><b>${escHtml(p.name || 'Bạn bè')}</b><span class="wc-st"></span></div><div class="wc-hp"><i style="width:100%"></i></div>`
      );
      hooks.worldUiRoot().appendChild(hpNode);
      r = {
        userId: p.userId,
        name: p.name || 'Bạn bè',
        gameId: p.gameId || '',
        ar: p.ar || 1,
        heroId: p.heroId || 'traveler',
        x: p.x ?? 0, y: p.y ?? 7, z: p.z ?? 44, yaw: p.yaw ?? Math.PI,
        tx: p.x ?? 0, ty: p.y ?? 7, tz: p.z ?? 44, tyaw: p.yaw ?? Math.PI,
        moving: false, sprinting: false, gliding: false, atkAnim: 0, qPoseT: 0,
        blocking: false, stunned: false, hp: 1000, maxHp: 1000,
        mesh, hpNode, lastSeen: performance.now(),
      };
      if (r.mesh) r.mesh.root.position.set(r.x, r.y, r.z);
      remotes.set(p.userId, r);
    } else if (p.heroId && p.heroId !== r.heroId) {
      if (r.mesh) hooks.removeRemoteMesh(r.mesh);
      r.heroId = p.heroId;
      r.mesh = hooks.createRemoteMesh(r.heroId);
      if (r.mesh) r.mesh.root.position.set(r.x, r.y, r.z);
    }
    if (p.name) r.name = p.name;
    if (p.ar) r.ar = p.ar;
    r.lastSeen = performance.now();
    return r;
  }

  function removeRemoteById(uid) {
    const r = remotes.get(uid);
    if (!r) return;
    if (r.mesh) hooks.removeRemoteMesh(r.mesh);
    r.hpNode?.remove();
    remotes.delete(uid);
  }

  function rebuildPresenceList() {
    if (!worldChannel) { onlineMembers = []; return; }
    const st = worldChannel.presenceState();
    const list = [];
    const seen = new Set();
    Object.values(st).forEach((arr) => {
      arr.forEach((m) => {
        if (!m?.userId || seen.has(m.userId)) return;
        seen.add(m.userId);
        list.push(m);
      });
    });
    onlineMembers = list;
    // Prune departed remotes
    for (const uid of [...remotes.keys()]) {
      if (!seen.has(uid)) removeRemoteById(uid);
    }
    hooks.onMembersChange?.(onlineMembers);
  }

  async function joinChannel(inviteCode, isHost) {
    await leaveChannel();
    if (!CLOUD.user || !CLOUD.profile || !inviteCode) return;
    currentCode = inviteCode;
    const chName = `aetheria-world:${inviteCode.toUpperCase()}`;
    worldChannel = supabase.channel(chName, {
      config: { broadcast: { self: false }, presence: { key: CLOUD.user.id } },
    });

    worldChannel
      .on('presence', { event: 'sync' }, () => rebuildPresenceList())
      .on('presence', { event: 'join' }, ({ newPresences }) => {
        newPresences.forEach((np) => {
          if (np.userId && np.userId !== CLOUD.user?.id) {
            hooks.toast(`<b>${np.name}</b> đã tham gia thế giới!`, 'gold');
          }
        });
        rebuildPresenceList();
      })
      .on('presence', { event: 'leave' }, ({ leftPresences }) => {
        leftPresences.forEach((lp) => {
          if (lp.userId && lp.userId !== CLOUD.user?.id) {
            removeRemoteById(lp.userId);
            hooks.toast(`${lp.name || 'Người chơi'} đã rời thế giới.`, '');
          }
        });
        rebuildPresenceList();
      })
      .on('broadcast', { event: 'pos' }, ({ payload }) => {
        const r = ensureRemote(payload);
        if (!r) return;
        r.tx = payload.x; r.ty = payload.y; r.tz = payload.z; r.tyaw = payload.yaw;
        r.moving = !!payload.moving; r.sprinting = !!payload.sprinting; r.gliding = !!payload.gliding;
        r.atkAnim = payload.atkAnim || 0; r.qPoseT = payload.qPoseT || 0;
        r.blocking = !!payload.blocking; r.stunned = !!payload.stunned;
        if (payload.hp !== undefined) r.hp = payload.hp;
        if (payload.maxHp) r.maxHp = payload.maxHp;
      })
      .on('broadcast', { event: 'pvpMode' }, ({ payload }) => {
        pvpEnabled = !!payload?.enabled;
        remotes.forEach((r) => r.hpNode?.classList.toggle('pvp', pvpEnabled));
        hooks.onPvpModeChange?.(pvpEnabled, payload?.by || '');
      })
      .on('broadcast', { event: 'pvpHit' }, ({ payload }) => {
        if (payload?.targetId === CLOUD.user?.id) hooks.onIncomingPvpHit?.(payload);
      })
      .on('broadcast', { event: 'pvpParried' }, ({ payload }) => {
        if (payload?.targetId === CLOUD.user?.id) hooks.onParriedByRival?.(payload);
      })
      .on('broadcast', { event: 'pvpGuardFx' }, ({ payload }) => {
        if (payload && payload.userId !== CLOUD.user?.id) hooks.onRemoteGuardFx?.(payload);
      })
      .on('broadcast', { event: 'pvpKo' }, ({ payload }) => {
        if (!payload) return;
        if (payload.winnerId) pvpKills.set(payload.winnerId, (pvpKills.get(payload.winnerId) || 0) + 1);
        hooks.onPvpKo?.(payload);
      })
      .on('broadcast', { event: 'skill' }, ({ payload }) => {
        if (!payload || payload.userId === CLOUD.user?.id) return;
        hooks.onRemoteSkill?.(payload);
      })
      .on('broadcast', { event: 'hit' }, ({ payload }) => {
        if (!payload || payload.userId === CLOUD.user?.id) return;
        hooks.onRemoteHit?.(payload);
      })
      .on('broadcast', { event: 'chat' }, ({ payload }) => {
        if (!payload?.text) return;
        chatLog.push(payload);
        if (chatLog.length > 35) chatLog.shift();
        hooks.onChat?.(payload, chatLog);
      })
      .on('broadcast', { event: 'kick' }, ({ payload }) => {
        if (payload?.targetId === CLOUD.user?.id) {
          hooks.onKicked?.();
        }
      });

    await new Promise((resolve) => {
      worldChannel.subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          const st = hooks.getLocalState();
          await worldChannel.track({
            userId: CLOUD.user.id,
            name: CLOUD.profile.display_name,
            gameId: CLOUD.profile.game_id,
            worldUid: CLOUD.profile.world_uid,
            ar: st.ar,
            heroId: st.heroId,
            isHost: !!isHost,
          });
          resolve();
        }
      });
    });
  }

  async function leaveChannel() {
    clearRemotes();
    pvpEnabled = false;
    if (worldChannel) {
      try { await supabase.removeChannel(worldChannel); } catch { /* ignore */ }
      worldChannel = null;
    }
    currentCode = null;
  }

  function startInviteListener(onIncomingInvite) {
    stopInviteListener();
    if (!CLOUD.user) return;
    inviteChannel = supabase
      .channel(`aetheria-invites:${CLOUD.user.id}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'world_invites', filter: `guest_id=eq.${CLOUD.user.id}` },
        (payload) => { if (payload?.new) onIncomingInvite(payload.new); }
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'world_invites', filter: `guest_id=eq.${CLOUD.user.id}` },
        (payload) => { if (payload?.new?.status === 'pending') onIncomingInvite(payload.new); }
      )
      .subscribe();
  }

  function stopInviteListener() {
    if (inviteChannel) {
      try { supabase.removeChannel(inviteChannel); } catch { /* ignore */ }
      inviteChannel = null;
    }
  }

  function broadcastSkill(kind, heroId, x, y, z, yaw, hold = false) {
    if (!worldChannel || !CLOUD.user || remotes.size === 0) return;
    worldChannel.send({ type: 'broadcast', event: 'skill', payload: { userId: CLOUD.user.id, kind, heroId, x, y, z, yaw, hold } });
  }

  function broadcastHit(enemyIdx, dmg, elType) {
    if (!worldChannel || !CLOUD.user || remotes.size === 0) return;
    worldChannel.send({ type: 'broadcast', event: 'hit', payload: { userId: CLOUD.user.id, enemyIdx, dmg, elType } });
  }

  function sendChat(text) {
    const clean = String(text || '').trim().slice(0, 140);
    if (!clean || !worldChannel || !CLOUD.profile) return;
    const msg = { userId: CLOUD.user.id, from: CLOUD.profile.display_name, text: clean, ts: Date.now() };
    chatLog.push(msg);
    if (chatLog.length > 35) chatLog.shift();
    hooks.onChat?.(msg, chatLog);
    worldChannel.send({ type: 'broadcast', event: 'chat', payload: msg });
  }

  function setPvpMode(enabled) {
    pvpEnabled = !!enabled;
    remotes.forEach((r) => r.hpNode?.classList.toggle('pvp', pvpEnabled));
    hooks.onPvpModeChange?.(pvpEnabled, CLOUD.profile?.display_name || '');
    if (worldChannel && CLOUD.profile) {
      worldChannel.send({ type: 'broadcast', event: 'pvpMode', payload: { enabled: pvpEnabled, by: CLOUD.profile.display_name } });
    }
  }
  function sendPvpHit(targetId, dmg, elType, heavy, kb, sx, sz) {
    if (!worldChannel || !CLOUD.user || !pvpEnabled) return;
    worldChannel.send({
      type: 'broadcast',
      event: 'pvpHit',
      payload: { targetId, fromId: CLOUD.user.id, fromName: CLOUD.profile?.display_name || 'Đối thủ', dmg, elType, heavy: !!heavy, kb, sx, sz },
    });
  }
  function sendPvpParried(attackerId, x, y, z) {
    if (!worldChannel || !CLOUD.user) return;
    worldChannel.send({ type: 'broadcast', event: 'pvpParried', payload: { targetId: attackerId, byName: CLOUD.profile?.display_name || 'Đối thủ', x, y, z } });
  }
  function sendPvpGuardFx(kind, x, y, z) {
    if (!worldChannel || !CLOUD.user) return;
    worldChannel.send({ type: 'broadcast', event: 'pvpGuardFx', payload: { userId: CLOUD.user.id, kind, x, y, z } });
  }
  function sendPvpKo(winnerId, winnerName) {
    if (!worldChannel || !CLOUD.user) return;
    if (winnerId) pvpKills.set(winnerId, (pvpKills.get(winnerId) || 0) + 1);
    const payload = { winnerId, winnerName, loserId: CLOUD.user.id, loserName: CLOUD.profile?.display_name || 'Bạn' };
    hooks.onPvpKo?.(payload);
    worldChannel.send({ type: 'broadcast', event: 'pvpKo', payload });
  }

  function kickGuest(targetUserId) {
    if (!worldChannel || CLOUD.isGuest) return;
    worldChannel.send({ type: 'broadcast', event: 'kick', payload: { targetId: targetUserId } });
  }

  function update(dt, t) {
    // 1) Broadcast local player transform at ~12Hz whenever someone else is in the world
    if (worldChannel && CLOUD.user && CLOUD.profile && onlineMembers.length > 1) {
      sendAccum += dt;
      if (sendAccum >= 0.08) {
        sendAccum = 0;
        const st = hooks.getLocalState();
        worldChannel.send({
          type: 'broadcast',
          event: 'pos',
          payload: {
            userId: CLOUD.user.id,
            name: CLOUD.profile.display_name,
            gameId: CLOUD.profile.game_id,
            ar: st.ar,
            heroId: st.heroId,
            x: st.x, y: st.y, z: st.z, yaw: st.yaw,
            moving: st.moving, sprinting: st.sprinting, gliding: st.gliding,
            atkAnim: st.atkAnim, qPoseT: st.qPoseT,
            blocking: st.blocking, stunned: st.stunned, hp: st.hp, maxHp: st.maxHp,
          },
        });
      }
    }
    // 2) Smoothly interpolate and animate all visible remote players
    const k = 1 - Math.exp(-dt * 12);
    remotes.forEach((r) => {
      r.x = lerp(r.x, r.tx, k);
      r.y = lerp(r.y, r.ty, k);
      r.z = lerp(r.z, r.tz, k);
      r.yaw = lerpAngle(r.yaw, r.tyaw, k);
      if (r.mesh) {
        r.mesh.root.position.set(r.x, r.y, r.z);
        r.mesh.root.rotation.y = r.yaw;
        hooks.animateRemoteMesh(r.mesh, t, dt, {
          moving: r.moving, sprinting: r.sprinting, gliding: r.gliding,
          climbing: false, swimming: false, atkAnim: r.atkAnim, atkStyle: 'n1',
          plunging: false, qPoseT: r.qPoseT, eHoldActive: false, spin: 0,
          blocking: r.blocking, stunned: r.stunned,
        });
      }
      if (r.hpNode) {
        const s = hooks.project(r.x, r.y + 2.42, r.z);
        if (!s) r.hpNode.style.display = 'none';
        else {
          r.hpNode.style.display = ''; r.hpNode.style.left = `${s.x}px`; r.hpNode.style.top = `${s.y}px`;
          const bar = r.hpNode.querySelector('.wc-hp i');
          if (bar) bar.style.width = `${Math.max(0, Math.min(1, (r.hp || 0) / (r.maxHp || 1))) * 100}%`;
          const stEl = r.hpNode.querySelector('.wc-st');
          if (stEl) stEl.textContent = r.stunned ? '💫' : r.blocking ? '🛡' : '';
        }
      }
    });
  }

  return {
    joinChannel, leaveChannel, startInviteListener, stopInviteListener,
    broadcastSkill, broadcastHit, sendChat, kickGuest, update,
    setPvpMode, isPvp: () => pvpEnabled, sendPvpHit, sendPvpParried, sendPvpGuardFx, sendPvpKo,
    getRemotes: () => [...remotes.values()],
    getPvpKills: (uid) => pvpKills.get(uid) || 0,
    getMembers: () => onlineMembers,
    getChatLog: () => chatLog,
    getCurrentCode: () => currentCode,
  };
}
