'use strict';
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.8/+esm';

export const SUPABASE_URL = 'https://nmwjqflchalobuysfewa.supabase.co';
export const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_LnzItV-UVKhAhOOq45OXMg_IvSqy_Fx';
const AUTH_FN_URL = `${SUPABASE_URL}/functions/v1/aetheria-auth`;

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
    storageKey: 'aetheria_sb_session_v1',
  },
  realtime: { params: { eventsPerSecond: 20 } },
});

export const CLOUD = {
  user: null,
  profile: null,
  myWorld: null,
  activeWorld: null, // myWorld when solo/host, or friend's world when guest!
  isGuest: false,
  saveData: null,
  saving: false,
  lastSavedAt: 0,
};

async function callAuthFn(payload) {
  const res = await fetch(AUTH_FN_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: SUPABASE_PUBLISHABLE_KEY,
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({ ok: false, error: 'Phản hồi máy chủ không hợp lệ' }));
  if (!res.ok || !data.ok) throw new Error(data.error || `Lỗi máy chủ (${res.status})`);
  return data;
}

export async function loadMyAccountBundle() {
  const { data: sessData } = await supabase.auth.getSession();
  const user = sessData?.session?.user || null;
  if (!user) {
    CLOUD.user = null; CLOUD.profile = null; CLOUD.myWorld = null; CLOUD.activeWorld = null; CLOUD.saveData = null; CLOUD.isGuest = false;
    return null;
  }
  CLOUD.user = user;
  const [pRes, wRes, sRes] = await Promise.all([
    supabase.from('profiles').select('*').eq('user_id', user.id).maybeSingle(),
    supabase.from('player_worlds').select('*').eq('owner_id', user.id).maybeSingle(),
    supabase.from('player_saves').select('save_data, updated_at').eq('user_id', user.id).maybeSingle(),
  ]);
  if (pRes.error) throw new Error(`Không tải được hồ sơ: ${pRes.error.message}`);
  if (!pRes.data) {
    await supabase.auth.signOut();
    return null;
  }
  CLOUD.profile = pRes.data;
  CLOUD.myWorld = wRes.data || {
    owner_id: user.id,
    world_name: `Thế Giới của ${pRes.data.display_name}`,
    world_seed: 123456,
    join_policy: 'open',
    invite_code: pRes.data.invite_code,
    world_state: {},
  };
  CLOUD.activeWorld = CLOUD.myWorld;
  CLOUD.isGuest = false;
  CLOUD.saveData = sRes.data?.save_data || null;
  return { user: CLOUD.user, profile: CLOUD.profile, world: CLOUD.myWorld, saveData: CLOUD.saveData };
}

export async function registerAccount({ mode, identifier, password, displayName }) {
  const reg = await callAuthFn({ action: 'register', mode, identifier, password, displayName });
  const { error: signErr } = await supabase.auth.signInWithPassword({
    email: reg.loginEmail,
    password,
  });
  if (signErr) throw new Error(`Đăng nhập tự động thất bại: ${signErr.message}`);
  return loadMyAccountBundle();
}

export async function loginAccount({ identifier, password }) {
  const resolved = await callAuthFn({ action: 'resolve', identifier });
  const { error: signErr } = await supabase.auth.signInWithPassword({
    email: resolved.loginEmail,
    password,
  });
  if (signErr) {
    if (/invalid login credentials/i.test(signErr.message || '')) {
      throw new Error('Sai mật khẩu hoặc tài khoản không đúng!');
    }
    throw new Error(signErr.message || 'Đăng nhập thất bại');
  }
  return loadMyAccountBundle();
}

export async function logoutAccount() {
  try { await supabase.auth.signOut(); } catch { /* ignore */ }
  CLOUD.user = null; CLOUD.profile = null; CLOUD.myWorld = null; CLOUD.activeWorld = null; CLOUD.saveData = null; CLOUD.isGuest = false;
}

let saveTimer = null;
let pendingArgs = null;

export function scheduleCloudSave(saveData, worldState, profileMeta, immediate = false) {
  if (!CLOUD.user || !CLOUD.profile) return;
  try { localStorage.setItem(`aetheria_acc_${CLOUD.user.id}`, JSON.stringify(saveData)); } catch { /* ignore */ }
  pendingArgs = { saveData, worldState, profileMeta };
  if (saveTimer) clearTimeout(saveTimer);
  if (immediate) return flushCloudSave();
  saveTimer = setTimeout(() => { flushCloudSave(); }, 1800);
}

export async function flushCloudSave() {
  if (!CLOUD.user || !pendingArgs) return;
  const { saveData, worldState, profileMeta } = pendingArgs;
  pendingArgs = null;
  if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
  CLOUD.saving = true;
  try {
    const ops = [
      supabase.from('player_saves').upsert({
        user_id: CLOUD.user.id,
        save_data: saveData,
        updated_at: new Date().toISOString(),
      }),
    ];
    if (!CLOUD.isGuest && worldState) {
      ops.push(
        supabase.from('player_worlds').update({
          world_state: worldState,
          updated_at: new Date().toISOString(),
        }).eq('owner_id', CLOUD.user.id)
      );
      if (CLOUD.myWorld) CLOUD.myWorld.world_state = worldState;
    }
    if (profileMeta) {
      ops.push(
        supabase.from('profiles').update({
          ar: profileMeta.ar,
          avatar_hero: profileMeta.avatarHero,
          story_title: profileMeta.storyTitle,
        }).eq('user_id', CLOUD.user.id)
      );
      if (CLOUD.profile) {
        CLOUD.profile.ar = profileMeta.ar;
        CLOUD.profile.avatar_hero = profileMeta.avatarHero;
        CLOUD.profile.story_title = profileMeta.storyTitle;
      }
    }
    await Promise.all(ops);
    CLOUD.lastSavedAt = Date.now();
  } catch (err) {
    console.warn('Cloud save warning:', err);
  } finally {
    CLOUD.saving = false;
  }
}

export async function updateMyWorldSettings({ worldName, joinPolicy }) {
  if (!CLOUD.user) throw new Error('Chưa đăng nhập');
  const patch = { updated_at: new Date().toISOString() };
  if (worldName) patch.world_name = worldName.trim().slice(0, 48);
  if (joinPolicy) patch.join_policy = joinPolicy;
  const { data, error } = await supabase
    .from('player_worlds')
    .update(patch)
    .eq('owner_id', CLOUD.user.id)
    .select()
    .single();
  if (error) throw new Error(error.message);
  CLOUD.myWorld = data;
  if (!CLOUD.isGuest) CLOUD.activeWorld = data;
  return data;
}

export async function findPlayerForInvite(query) {
  const q = String(query || '').trim();
  if (!q) throw new Error('Hãy nhập ID game, UID thế giới hoặc Mã mời của bạn bè');
  if (!/^[a-z0-9_-]{3,28}$/i.test(q)) throw new Error('ID/UID chỉ gồm chữ không dấu, số, dấu _ hoặc -');
  const { data, error } = await supabase
    .from('profiles')
    .select('user_id, game_id, display_name, world_uid, invite_code, ar, avatar_hero')
    .or(`game_id.ilike.${q},world_uid.eq.${q},invite_code.ilike.${q}`)
    .limit(5);
  if (error) throw new Error(error.message);
  return (data || []).filter((p) => p.user_id !== CLOUD.user?.id);
}

export async function sendWorldInvite(targetUserId) {
  if (!CLOUD.user || !CLOUD.profile || !CLOUD.myWorld) throw new Error('Chưa đăng nhập');
  const { error } = await supabase.from('world_invites').upsert(
    {
      host_id: CLOUD.user.id,
      guest_id: targetUserId,
      host_name: CLOUD.profile.display_name,
      invite_code: CLOUD.myWorld.invite_code,
      status: 'pending',
      created_at: new Date().toISOString(),
    },
    { onConflict: 'host_id,guest_id' }
  );
  if (error) throw new Error(error.message);
  return true;
}

export async function fetchPendingInvites() {
  if (!CLOUD.user) return [];
  const { data } = await supabase
    .from('world_invites')
    .select('*')
    .eq('guest_id', CLOUD.user.id)
    .eq('status', 'pending')
    .order('created_at', { ascending: false })
    .limit(10);
  return data || [];
}

export async function respondWorldInvite(inviteId, status) {
  const { error } = await supabase.from('world_invites').update({ status }).eq('id', inviteId);
  if (error) throw new Error(error.message);
}

export async function lookupWorldByCodeOrUid(codeOrUid) {
  const raw = String(codeOrUid || '').trim().toUpperCase();
  if (!raw) throw new Error('Vui lòng nhập Mã Mời (ví dụ AET-XXXXXX) hoặc World UID');
  // First try direct invite_code match on player_worlds
  let { data: w } = await supabase
    .from('player_worlds')
    .select('*')
    .ilike('invite_code', raw)
    .maybeSingle();
  if (!w) {
    // Try looking up profile by world_uid or game_id
    if (/^[a-z0-9_-]{3,28}$/i.test(raw)) {
      const { data: prof } = await supabase
        .from('profiles')
        .select('user_id, invite_code')
        .or(`world_uid.eq.${raw},game_id.ilike.${raw}`)
        .maybeSingle();
      if (prof) {
        const res = await supabase.from('player_worlds').select('*').eq('owner_id', prof.user_id).maybeSingle();
        w = res.data;
      }
    }
  }
  if (!w) throw new Error('Không tìm thấy thế giới này (hoặc chủ thế giới đã đóng quyền vào).');
  if (w.join_policy === 'closed' && w.owner_id !== CLOUD.user?.id) {
    throw new Error('Thế giới này đang đóng cửa không nhận khách.');
  }
  const { data: hostProf } = await supabase
    .from('profiles')
    .select('user_id, display_name, game_id, world_uid, ar')
    .eq('user_id', w.owner_id)
    .maybeSingle();
  return { world: w, host: hostProf };
}
