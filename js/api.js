/* ================= js/api.js — Full PocketBase looma_kv Backend + SSE Realtime + Non-Destructive Sync ================= */
'use strict';
window.App = window.App || {};

App.api = (() => {
  const DEFAULT_PB_URL = 'https://sslip.io';
  const COLLECTION = 'looma_kv';
  const TOKEN_KEY = 'tg_token';
  const CACHE_PREFIX = 'looma_msg_cache_';
  const DEL_PREFIX = 'looma_msg_del_';

  function getBaseUrl() {
    const saved = localStorage.getItem('looma_pb_url');
    return (saved || window.LOOMA_PB_URL || DEFAULT_PB_URL).trim().replace(/\/+$/, '');
  }

  function colUrl() {
    return `${getBaseUrl()}/api/collections/${COLLECTION}/records`;
  }

  function realtimeUrl() {
    return `${getBaseUrl()}/api/realtime`;
  }

  let token = '';
  try { token = localStorage.getItem(TOKEN_KEY) || ''; } catch (e) {}

  const memoryMsgs = new Map();
  const deletedSet = new Set();
  const chatListeners = new Set();
  const typingMap = new Map();
  let sseSource = null;
  let sseClientId = null;
  let sseReconnectTimer = null;

  function loadDeletedRegistry() {
    try {
      const raw = localStorage.getItem(DEL_PREFIX + 'all');
      if (raw) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr)) arr.forEach(id => deletedSet.add(String(id)));
      }
    } catch (e) {}
  }

  function saveDeletedRegistry() {
    try {
      const arr = Array.from(deletedSet).slice(-1000);
      localStorage.setItem(DEL_PREFIX + 'all', JSON.stringify(arr));
    } catch (e) {}
  }

  loadDeletedRegistry();

  function safeParse(v, fallback = null) {
    if (v === null || v === undefined) return fallback;
    if (typeof v === 'object') return v;
    try { return JSON.parse(v); } catch (e) { return fallback; }
  }

  function getCachedMessages(chatId) {
    if (!chatId) return [];
    if (memoryMsgs.has(chatId)) return memoryMsgs.get(chatId);
    try {
      const raw = localStorage.getItem(CACHE_PREFIX + chatId);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const filtered = parsed.filter(m => m && m.deleted !== true && !deletedSet.has(String(m.mid || m.id)));
        memoryMsgs.set(chatId, filtered);
        return filtered;
      }
    } catch (e) {}
    return [];
  }

  function setCachedMessages(chatId, list) {
    if (!chatId || !Array.isArray(list)) return;
    const clean = list.filter(m => m && m.deleted !== true && !deletedSet.has(String(m.mid || m.id)));
    memoryMsgs.set(chatId, clean);
    try {
      // Keep last 400 messages in localStorage to avoid quota overflow while keeping full list in memory
      const toStore = clean.slice(-400);
      localStorage.setItem(CACHE_PREFIX + chatId, JSON.stringify(toStore));
    } catch (e) {}
  }

  async function req(url, opts = {}, timeoutMs = 10000) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(url, Object.assign({
        headers: { 'Content-Type': 'application/json' },
        signal: ctrl.signal
      }, opts));
      if (!res.ok) {
        const txt = await res.text().catch(() => '');
        throw new Error(`HTTP ${res.status}: ${txt}`);
      }
      if (res.status === 204) return null;
      return await res.json();
    } finally {
      clearTimeout(timer);
    }
  }

  async function kvGetRecord(key) {
    const f = encodeURIComponent(`(k='${key.replace(/'/g, "\\'")}')`);
    const data = await req(`${colUrl()}?perPage=1&skipTotal=1&filter=${f}&_t=${Date.now()}`);
    return (data && data.items && data.items[0]) || null;
  }

  async function kvGet(key, fallback = null) {
    try {
      const rec = await kvGetRecord(key);
      if (!rec || rec.v === undefined || rec.v === null) return fallback;
      return safeParse(rec.v, rec.v);
    } catch (e) {
      return fallback;
    }
  }

  async function kvSet(key, val) {
    const strVal = typeof val === 'string' ? val : JSON.stringify(val);
    const existing = await kvGetRecord(key);
    if (existing && existing.id) {
      return await req(`${colUrl()}/${existing.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ k: key, v: strVal })
      });
    }
    return await req(colUrl(), {
      method: 'POST',
      body: JSON.stringify({ k: key, v: strVal })
    });
  }

  async function kvListByPrefix(prefix, perPage = 500, sort = '-created') {
    const f = encodeURIComponent(`(k~'${prefix.replace(/'/g, "\\'")}')`);
    const sortParam = sort ? `&sort=${encodeURIComponent(sort)}` : '';
    const url = `${colUrl()}?perPage=${perPage}${sortParam}&skipTotal=1&filter=${f}&_t=${Date.now()}`;
    const data = await req(url, {}, 12000);
    return (data && Array.isArray(data.items)) ? data.items : [];
  }

  function normalizeMsg(raw, rec = null) {
    if (!raw || typeof raw !== 'object') return null;
    const m = Object.assign({}, raw);
    const id = String(m.mid || m.id || (rec && rec.id) || '');
    if (!id) return null;
    m.id = id;
    m.mid = id;
    if (!m._serverTs && rec && rec.created) {
      const parsed = Date.parse(rec.created);
      if (Number.isFinite(parsed)) m._serverTs = parsed;
    }
    if (!m.ts) {
      m.ts = m._serverTs || Date.now();
    }
    if (!m.time) {
      const d = new Date(m.ts);
      m.time = isNaN(d.getTime()) ? '' : d.toTimeString().slice(0, 5);
    }
    return m;
  }

  /**
   * Non-destructive merge: never removes existing messages unless m.deleted === true.
   */
  function mergeMessages(existingList, incomingList) {
    const byId = new Map();

    if (Array.isArray(existingList)) {
      for (const item of existingList) {
        const m = normalizeMsg(item);
        if (!m) continue;
        if (m.deleted === true || deletedSet.has(m.mid)) continue;
        byId.set(m.mid, m);
      }
    }

    if (Array.isArray(incomingList)) {
      for (const item of incomingList) {
        const m = normalizeMsg(item);
        if (!m) continue;

        if (m.deleted === true) {
          deletedSet.add(m.mid);
          saveDeletedRegistry();
          byId.delete(m.mid);
          continue;
        }

        if (deletedSet.has(m.mid)) continue;

        const prev = byId.get(m.mid);
        if (!prev) {
          byId.set(m.mid, m);
        } else {
          const merged = Object.assign({}, prev, m);
          if (prev.data && !m.data) merged.data = prev.data;
          if (prev.src && !m.src) merged.src = prev.src;
          if (prev.text && !m.text && m.text !== '') merged.text = prev.text;
          if (prev.ts && !m.ts) merged.ts = prev.ts;
          byId.set(m.mid, merged);
        }
      }
    }

    const out = Array.from(byId.values());
    out.sort((a, b) => {
      const ta = Number(a.ts || a._serverTs || 0);
      const tb = Number(b.ts || b._serverTs || 0);
      if (ta !== tb) return ta - tb;
      return String(a.mid).localeCompare(String(b.mid));
    });
    return out;
  }

  function notifyChatListeners(chatId, messages, changedMsg = null) {
    for (const fn of chatListeners) {
      try { fn({ chatId, messages, changedMsg }); } catch (e) {}
    }
    try {
      window.dispatchEvent(new CustomEvent('looma:messages-updated', {
        detail: { chatId, messages, changedMsg }
      }));
    } catch (e) {}
  }

  function subscribeChat(cb) {
    if (typeof cb !== 'function') return () => {};
    chatListeners.add(cb);
    return () => chatListeners.delete(cb);
  }

  /* ---------- PocketBase SSE Realtime (/api/realtime) ---------- */
  function handleRealtimePayload(payload) {
    if (!payload || !payload.record) return;
    const { action, record } = payload;
    const k = String(record.k || '');

    if (k.startsWith('type__')) {
      const parts = k.split('__');
      const chatId = parts[1];
      const val = safeParse(record.v, null);
      if (chatId && val && val.userId) {
        const list = typingMap.get(chatId) || [];
        const filtered = list.filter(x => x.userId !== val.userId && Date.now() - x.ts < 4500);
        filtered.push(Object.assign({}, val, { ts: Date.now() }));
        typingMap.set(chatId, filtered);
      }
      return;
    }

    if (!k.startsWith('msg__')) return;
    // Key format: msg__<chatId>__<mid>
    const segs = k.split('__');
    const chatId = segs[1];
    const midFromKey = segs.slice(2).join('__');
    if (!chatId) return;

    const existing = getCachedMessages(chatId);

    if (action === 'delete') {
      if (midFromKey) {
        const updated = mergeMessages(existing, [{ mid: midFromKey, deleted: true }]);
        setCachedMessages(chatId, updated);
        if (App.store && App.store.state && App.store.state.messages) {
          App.store.state.messages[chatId] = updated;
        }
        notifyChatListeners(chatId, updated, { mid: midFromKey, deleted: true });
      }
      return;
    }

    const parsed = safeParse(record.v, null);
    if (!parsed || typeof parsed !== 'object') return;
    const norm = normalizeMsg(parsed, record);
    if (!norm) return;

    const updated = mergeMessages(existing, [norm]);
    setCachedMessages(chatId, updated);
    if (App.store && App.store.state && App.store.state.messages) {
      App.store.state.messages[chatId] = updated;
      const chatObj = App.store.getChat ? App.store.getChat(chatId) : null;
      if (chatObj && updated.length) {
        chatObj.lastMessage = updated[updated.length - 1];
      }
    }
    notifyChatListeners(chatId, updated, norm);
  }

  async function registerSSESubscription(clientId) {
    if (!clientId) return;
    try {
      await req(realtimeUrl(), {
        method: 'POST',
        body: JSON.stringify({
          clientId,
          subscriptions: [COLLECTION, `${COLLECTION}/*`]
        })
      }, 8000);
    } catch (e) {}
  }

  function connectRealtimeSSE() {
    if (sseSource) {
      try { sseSource.close(); } catch (e) {}
      sseSource = null;
    }
    if (sseReconnectTimer) {
      clearTimeout(sseReconnectTimer);
sseReconnectTimer = null;
}
try {
const es = new EventSource(realtimeUrl());
sseSource = es;
es.addEventListener('PB_CONNECT', ev => {
const data = safeParse(ev.data, {});
sseClientId = data.clientId || ev.lastEventId || null;
if (sseClientId) registerSSESubscription(sseClientId);
});
const onRec = ev => {
const data = safeParse(ev.data, null);
if (data) handleRealtimePayload(data);
};
es.addEventListener(COLLECTION, onRec);
es.addEventListener(${COLLECTION}/*, onRec);
es.onmessage = ev => {
const data = safeParse(ev.data, null);
if (data && data.record) handleRealtimePayload(data);
};
es.onerror = () => {
if (sseSource) {
try { sseSource.close(); } catch (e) {}
sseSource = null;
}
sseClientId = null;
if (!sseReconnectTimer) {
sseReconnectTimer = setTimeout(() => {
sseReconnectTimer = null;
connectRealtimeSSE();
}, 2500);
}
};
} catch (e) {}
}
if (typeof window !== 'undefined') {
connectRealtimeSSE();
document.addEventListener('visibilitychange', () => {
if (!document.hidden && (!sseSource || sseSource.readyState === EventSource.CLOSED)) {
connectRealtimeSSE();
}
});
}
/* ---------- Auth & Users ---------- */
function setToken(t) {
token = t || '';
try {
if (token) localStorage.setItem(TOKEN_KEY, token);
else localStorage.removeItem(TOKEN_KEY);
} catch (e) {}
}
function cleanUsername(u) {
return String(u || '').trim().replace(/^@+/, '').toLowerCase();
}
function cleanPhone(p) {
const d = String(p || '').replace(/\D/g, '');
if (!d) return '';
if (d.startsWith('8') && d.length === 11) return '+7' + d.slice(1);
if (d.startsWith('7')) return '+' + d;
if (d.startsWith('9') && d.length === 10) return '+7' + d;
return '+' + d;
}
async function signup(payload) {
const name = String(payload.name || '').trim() || 'Пользователь';
const username = cleanUsername(payload.username);
const phone = cleanPhone(payload.phone);
const email = String(payload.email || '').trim().toLowerCase();
const password = String(payload.password || '');
if (!username || username.length < 3) throw new Error('Введите корректный @username (от 3 символов)');
if (password.length < 4) throw new Error('Пароль должен быть не короче 4 символов');
const existingUser = await kvGet(user_by_un__${username}, null);
if (existingUser) throw new Error('Этот @username уже занят');
if (phone) {
const existingPhone = await kvGet(user_by_ph__${phone}, null);
if (existingPhone) throw new Error('Этот номер телефона уже зарегистрирован');
}
const colors = ['#6c5ce7', '#3b82f6', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6'];
const uid = 'u_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
const user = {
id: uid,
name,
username,
phone,
email,
password,
bio: '',
avatar: '',
color: colors[Math.floor(Math.random() * colors.length)],
createdAt: Date.now()
};
await kvSet(user__${uid}, user);
await kvSet(user_by_un__${username}, uid);
if (phone) await kvSet(user_by_ph__${phone}, uid);
if (email) await kvSet(user_by_em__${email}, uid);
// Ensure Saved Messages chat exists
const savedId = c_saved_${uid};
await kvSet(chat__${savedId}, {
id: savedId,
name: 'Избранное',
type: 'saved',
color: '#6c5ce7',
members: [uid],
ownerId: uid,
createdAt: Date.now()
});
await kvSet(uchats__${uid}, [savedId]);
setToken(uid);
const safeUser = Object.assign({}, user);
delete safeUser.password;
return { token: uid, user: safeUser };
}
async function login(loginRaw, passwordRaw) {
const raw = String(loginRaw || '').trim();
const pass = String(passwordRaw || '');
if (!raw || !pass) throw new Error('Введите логин и пароль');
let uid = null;
if (raw.includes('@') && !raw.startsWith('@')) {
uid = await kvGet(user_by_em__${raw.toLowerCase()}, null);
} else if (raw.startsWith('@') || /[a-zA-Z]/.test(raw)) {
uid = await kvGet(user_by_un__${cleanUsername(raw)}, null);
} else {
uid = await kvGet(user_by_ph__${cleanPhone(raw)}, null);
}
if (!uid) throw new Error('Пользователь не найден');
const user = await kvGet(user__${uid}, null);
if (!user || user.password !== pass) throw new Error('Неверный пароль');
setToken(uid);
const safeUser = Object.assign({}, user);
delete safeUser.password;
return { token: uid, user: safeUser };
}
async function me() {
if (!token) throw new Error('Not authenticated');
const user = await kvGet(user__${token}, null);
if (!user) throw new Error('Session expired');
await kvSet(presence__${token}, Date.now()).catch(() => {});
const safeUser = Object.assign({}, user);
delete safeUser.password;
return { user: safeUser };
}
async function updateProfile(patch) {
if (!token) throw new Error('Not authenticated');
const user = await kvGet(user__${token}, null);
if (!user) throw new Error('User not found');
if (patch.username) {
const nextUn = cleanUsername(patch.username);
if (nextUn && nextUn !== user.username) {
const taken = await kvGet(user_by_un__${nextUn}, null);
if (taken && taken !== token) throw new Error('Этот @username уже занят');
await kvSet(user_by_un__${nextUn}, token);
user.username = nextUn;
}
}
if (patch.name !== undefined) user.name = patch.name;
if (patch.email !== undefined) user.email = patch.email;
if (patch.bio !== undefined) user.bio = patch.bio;
if (patch.avatar !== undefined) user.avatar = patch.avatar;
await kvSet(user__${token}, user);
const safeUser = Object.assign({}, user);
delete safeUser.password;
return { user: safeUser };
}
async function deleteAccount() {
if (!token) return;
const user = await kvGet(user__${token}, null);
if (user) {
if (user.username) await kvSet(user_by_un__${user.username}, null).catch(() => {});
if (user.phone) await kvSet(user_by_ph__${user.phone}, null).catch(() => {});
if (user.email) await kvSet(user_by_em__${user.email}, null).catch(() => {});
await kvSet(user__${token}, null).catch(() => {});
}
setToken(null);
}
/* ---------- Search ---------- */
async function userSearch(query) {
const q = String(query || '').trim().toLowerCase().replace(/^@+/, '');
if (!q) return { users: [], rooms: [] };
const [userItems, chatItems] = await Promise.all([
kvListByPrefix('user__u_', 200, '-created').catch(() => []),
kvListByPrefix('chat__c_', 200, '-created').catch(() => [])
]);
const users = [];
for (const rec of userItems) {
const u = safeParse(rec.v, null);
if (!u || !u.id || u.id === token) continue;
const match =
(u.username && u.username.toLowerCase().includes(q)) ||
(u.name && u.name.toLowerCase().includes(q)) ||
(u.phone && u.phone.includes(q));
if (match) {
users.push({
id: u.id,
name: u.name,
username: u.username,
avatar: u.avatar || '',
color: u.color || '#6c5ce7'
});
}
}
const rooms = [];
for (const rec of chatItems) {
const c = safeParse(rec.v, null);
if (!c || !c.id || c.isPrivate) continue;
if (c.type !== 'group' && c.type !== 'channel') continue;
if (c.name && c.name.toLowerCase().includes(q)) {
rooms.push(c);
}
}
return { users, rooms };
}
/* ---------- Chats ---------- */
function dmChatId(uid1, uid2) {
const sorted = [String(uid1), String(uid2)].sort();
return c_dm_${sorted[0]}_${sorted[1]};
}
async function ensureUserChatIndex(uid, chatId) {
const list = await kvGet(uchats__${uid}, []);
const arr = Array.isArray(list) ? list : [];
if (!arr.includes(chatId)) {
arr.push(chatId);
await kvSet(uchats__${uid}, arr);
}
}
async function chats() {
if (!token) return { chats: [] };
const [myChatIds, pinnedIds, mutedIds, hiddenIds] = await Promise.all([
kvGet(uchats__${token}, []),
kvGet(upins__${token}, []),
kvGet(umutes__${token}, []),
kvGet(uhidden__${token}, [])
]);
const idSet = new Set(Array.isArray(myChatIds) ? myChatIds : []);
idSet.add(c_saved_${token});
// Also discover any DM chats containing token
const dmRecs = await kvListByPrefix(chat__c_dm_, 200, '-created').catch(() => []);
for (const rec of dmRecs) {
const c = safeParse(rec.v, null);
if (c && c.id && Array.isArray(c.members) && c.members.includes(token)) {
idSet.add(c.id);
}
}
const hiddenSet = new Set(Array.isArray(hiddenIds) ? hiddenIds : []);
const pinSet = new Set(Array.isArray(pinnedIds) ? pinnedIds : []);
const muteSet = new Set(Array.isArray(mutedIds) ? mutedIds : []);
const result = [];
for (const cid of idSet) {
if (hiddenSet.has(cid)) continue;
const c = await kvGet(chat__${cid}, null);
if (!c) continue;
const enriched = Object.assign({}, c, {
pinned: pinSet.has(cid),
muted: muteSet.has(cid)
});
if (c.type === 'dm' && Array.isArray(c.members)) {
const peerId = c.members.find(id => id && id !== token);
if (peerId) {
enriched.otherId = peerId;
const peer = await kvGet(user__${peerId}, null);
const pres = await kvGet(presence__${peerId}, 0);
const isOnline = typeof pres === 'number' && (Date.now() - pres < 35000);
if (peer) {
enriched.name = peer.name;
enriched.avatar = peer.avatar || '';
enriched.color = peer.color || '#6c5ce7';
enriched.online = isOnline;
enriched.status = isOnline ? 'в сети' : 'был(а) недавно';
enriched.subtitle = '@' + peer.username;
}
}
} else if (c.type === 'saved' || cid.startsWith('c_saved_')) {
enriched.name = 'Избранное';
enriched.type = 'saved';
} else if (c.type === 'channel') {
const admins = Array.isArray(c.admins) ? c.admins : [c.ownerId];
enriched.canPost = admins.includes(token) || c.ownerId === token;
enriched.status = ${(c.members || []).length} подписчиков;
} else if (c.type === 'group') {
enriched.status = ${(c.members || []).length} участников;
}
const cachedMsgs = getCachedMessages(cid);
if (cachedMsgs.length) {
enriched.lastMessage = cachedMsgs[cachedMsgs.length - 1];
} else if (c.lastMessage && !deletedSet.has(String(c.lastMessage.mid || c.lastMessage.id))) {
enriched.lastMessage = c.lastMessage;
}
result.push(enriched);
}
return { chats: result };
}
async function createChat(opts) {
if (!token) throw new Error('Not authenticated');
if (opts.type === 'dm') {
const un = cleanUsername(opts.username);
const peerId = await kvGet(user_by_un__${un}, null);
if (!peerId) throw new Error('Пользователь не найден');
const cid = dmChatId(token, peerId);
let existing = await kvGet(chat__${cid}, null);
if (!existing) {
existing = {
id: cid,
type: 'dm',
members: [token, peerId],
createdAt: Date.now()
};
await kvSet(chat__${cid}, existing);
}
await ensureUserChatIndex(token, cid);
await ensureUserChatIndex(peerId, cid);
// Unhide if previously hidden
const hidden = await kvGet(uhidden__${token}, []);
if (Array.isArray(hidden) && hidden.includes(cid)) {
await kvSet(uhidden__${token}, hidden.filter(x => x !== cid));
}
return { chat: existing };
}
const cid = c_${opts.type === 'channel' ? 'ch' : 'gr'}_${Date.now()}_${Math.random().toString(36).slice(2, 6)};
const memberIds = [token];
if (Array.isArray(opts.memberUsernames)) {
for (const rawUn of opts.memberUsernames) {
const uid = await kvGet(user_by_un__${cleanUsername(rawUn)}, null);
if (uid && !memberIds.includes(uid)) memberIds.push(uid);
}
}
const inviteCode = Math.random().toString(36).slice(2, 10);
const chat = {
id: cid,
type: opts.type || 'group',
isPrivate: !!opts.isPrivate,
name: String(opts.name || 'Новый чат').trim(),
bio: String(opts.bio || '').trim(),
avatar: opts.avatar || '',
color: '#6c5ce7',
ownerId: token,
admins: [token],
members: memberIds,
inviteCode,
createdAt: Date.now()
};
await kvSet(chat__${cid}, chat);
await kvSet(invite__${inviteCode}, cid);
for (const uid of memberIds) {
await ensureUserChatIndex(uid, cid);
}
return { chat };
}
async function updateChat(chatId, patch) {
const c = await kvGet(chat__${chatId}, null);
if (!c) throw new Error('Чат не найден');
if (patch.name !== undefined && patch.name) c.name = patch.name;
if (patch.bio !== undefined) c.bio = patch.bio;
if (patch.avatar !== undefined) c.avatar = patch.avatar;
await kvSet(chat__${chatId}, c);
return { chat: c };
}
async function deleteChat(chatId, scope = 'me') {
if (scope === 'me') {
const hidden = await kvGet(uhidden__${token}, []);
const arr = Array.isArray(hidden) ? hidden : [];
if (!arr.includes(chatId)) arr.push(chatId);
await kvSet(uhidden__${token}, arr);
return;
}
const c = await kvGet(chat__${chatId}, null);
if (c && Array.isArray(c.members)) {
for (const uid of c.members) {
const list = await kvGet(uchats__${uid}, []);
if (Array.isArray(list)) {
await kvSet(uchats__${uid}, list.filter(x => x !== chatId));
}
}
}
await kvSet(chat__${chatId}, null);
}
async function joinChat(chatId) {
const c = await kvGet(chat__${chatId}, null);
if (!c) throw new Error('Чат не найден');
c.members = Array.isArray(c.members) ? c.members : [];
if (!c.members.includes(token)) {
c.members.push(token);
await kvSet(chat__${chatId}, c);
}
await ensureUserChatIndex(token, chatId);
return { chat: c };
}
async function joinByInvite(code) {
const cid = await kvGet(invite__${String(code || '').trim()}, null);
if (!cid) throw new Error('Недействительная пригласительная ссылка');
return await joinChat(cid);
}
async function resetInvite(chatId) {
const c = await kvGet(chat__${chatId}, null);
if (!c) throw new Error('Чат не найден');
if (c.inviteCode) await kvSet(invite__${c.inviteCode}, null).catch(() => {});
const nextCode = Math.random().toString(36).slice(2, 10);
c.inviteCode = nextCode;
await kvSet(chat__${chatId}, c);
await kvSet(invite__${nextCode}, chatId);
return { inviteCode: nextCode };
}
async function addMember(chatId, username) {
const c = await kvGet(chat__${chatId}, null);
if (!c) throw new Error('Чат не найден');
const uid = await kvGet(user_by_un__${cleanUsername(username)}, null);
if (!uid) throw new Error('Пользователь не найден');
c.members = Array.isArray(c.members) ? c.members : [];
if (!c.members.includes(uid)) {
c.members.push(uid);
await kvSet(chat__${chatId}, c);
}
await ensureUserChatIndex(uid, chatId);
}
async function setMemberRole(chatId, userId, action) {
const c = await kvGet(chat__${chatId}, null);
if (!c) throw new Error('Чат не найден');
c.admins = Array.isArray(c.admins) ? c.admins : [c.ownerId];
c.members = Array.isArray(c.members) ? c.members : [];
if (action === 'admin' && !c.admins.includes(userId)) c.admins.push(userId);
if (action === 'unadmin') c.admins = c.admins.filter(x => x !== userId);
if (action === 'kick') {
c.members = c.members.filter(x => x !== userId);
c.admins = c.admins.filter(x => x !== userId);
}
await kvSet(chat__${chatId}, c);
}
async function chatInfo(chatId) {
const c = await kvGet(chat__${chatId}, null) || { id: chatId, members: [] };
const memberIds = Array.isArray(c.members) ? c.members : [];
const admins = Array.isArray(c.admins) ? c.admins : [c.ownerId];
const members = [];
for (const uid of memberIds) {
const u = await kvGet(user__${uid}, null);
if (!u) continue;
const pres = await kvGet(presence__${uid}, 0);
members.push({
id: u.id,
name: u.name,
username: u.username,
avatar: u.avatar || '',
color: u.color || '#6c5ce7',
online: typeof pres === 'number' && (Date.now() - pres < 35000),
isOwner: c.ownerId === u.id,
isAdmin: admins.includes(u.id) || c.ownerId === u.id
});
}
const msgs = getCachedMessages(chatId);
const media = msgs.filter(m => m.kind === 'image' || m.kind === 'video');
const files = msgs.filter(m => m.kind === 'file');
return {
chat: c,
members,
media,
files,
isAdmin: admins.includes(token) || c.ownerId === token
};
}
/* ---------- Messages (Reliable Fetch + Non-Destructive Merge) ---------- */
async function fetchChatMessagesFast(chatId) {
if (!chatId) return [];
const cached = getCachedMessages(chatId);
const prefix = msg__${chatId}__;
let recs = [];
try {
// High limit perPage=500 so recent messages never get cut off
recs = await kvListByPrefix(prefix, 500, '-created');
// Fallback without sort if PocketBase index lags or returns empty despite existing cache
if (recs.length === 0 && cached.length > 0) {
recs = await kvListByPrefix(prefix, 500, '');
}
} catch (e) {
return cached;
}
const incoming = [];
for (const rec of recs) {
if (!rec || !rec.v) continue;
const parsed = safeParse(rec.v, null);
if (!parsed || typeof parsed !== 'object') continue;
const norm = normalizeMsg(parsed, rec);
if (norm) incoming.push(norm);
}
const merged = mergeMessages(cached, incoming);
setCachedMessages(chatId, merged);
return merged;
}
async function messages(chatId) {
const list = await fetchChatMessagesFast(chatId);
return { messages: list };
}
async function send(chatId, payload) {
if (!chatId || !payload) throw new Error('Invalid message payload');
const meUser = (App.me && App.me.id === token) ? App.me : (await kvGet(user__${token}, {}));
const mid = m_${Date.now()}_${Math.random().toString(36).slice(2, 7)};
const now = Date.now();
const msg = normalizeMsg(Object.assign({}, payload, {
id: mid,
mid,
chatId,
senderId: token,
from: meUser.username || 'user',
sender: meUser.name || 'Пользователь',
color: meUser.color || '#6c5ce7',
ts: now,
_serverTs: now,
time: new Date(now).toTimeString().slice(0, 5)
}));
// Update local cache immediately
const existing = getCachedMessages(chatId);
const updated = mergeMessages(existing, [msg]);
setCachedMessages(chatId, updated);
// Save individual record in PocketBase looma_kv
await kvSet(msg__${chatId}__${mid}, msg);
// Update chat lastMessage metadata & ensure recipient sees the chat
const chatDoc = await kvGet(chat__${chatId}, null);
if (chatDoc) {
chatDoc.lastMessage = {
mid: msg.mid,
id: msg.mid,
from: msg.from,
senderId: msg.senderId,
kind: msg.kind,
text: msg.text || '',
sender: msg.sender,
fileName: msg.fileName || '',
ts: msg.ts,
_serverTs: msg._serverTs,
time: msg.time
};
await kvSet(chat__${chatId}, chatDoc).catch(() => {});
if (Array.isArray(chatDoc.members)) {
for (const uid of chatDoc.members) {
if (uid && uid !== token) {
await ensureUserChatIndex(uid, chatId).catch(() => {});
}
}
}
}
notifyChatListeners(chatId, updated, msg);
return { message: msg };
}
async function deleteMessage(mid, scope = 'all') {
if (!mid) return;
const idStr = String(mid);
deletedSet.add(idStr);
saveDeletedRegistry();
// Remove from all cached chats locally
for (const [cid, list] of memoryMsgs.entries()) {
if (list.some(m => (m.mid || m.id) === idStr)) {
const next = list.filter(m => (m.mid || m.id) !== idStr);
setCachedMessages(cid, next);
}
}
if (scope === 'all') {
const recs = await kvListByPrefix(msg__, 50, '-created').catch(() => []);
for (const rec of recs) {
if (rec.k && rec.k.endsWith(__${idStr})) {
const parsed = safeParse(rec.v, {});
await kvSet(rec.k, Object.assign({}, parsed, { mid: idStr, deleted: true, deletedAt: Date.now() })).catch(() => {});
break;
}
}
}
}
async function markRead(chatId) {
if (!token || !chatId) return;
await kvSet(read__${token}__${chatId}, Date.now()).catch(() => {});
}
async function pin(chatId) {
const list = await kvGet(upins__${token}, []);
const arr = Array.isArray(list) ? list : [];
const idx = arr.indexOf(chatId);
let pinned;
if (idx >= 0) { arr.splice(idx, 1); pinned = false; }
else { arr.push(chatId); pinned = true; }
await kvSet(upins__${token}, arr);
return { pinned };
}
async function mute(chatId) {
const list = await kvGet(umutes__${token}, []);
const arr = Array.isArray(list) ? list : [];
const idx = arr.indexOf(chatId);
let muted;
if (idx >= 0) { arr.splice(idx, 1); muted = false; }
else { arr.push(chatId); muted = true; }
await kvSet(umutes__${token}, arr);
return { muted };
}
async function typing(chatId) {
if (!token || !chatId) return;
const name = (App.me && App.me.name) || 'Пользователь';
await kvSet(type__${chatId}__${token}, { userId: token, name, ts: Date.now() }).catch(() => {});
}
async function getTyping(chatId) {
const list = typingMap.get(chatId) || [];
const fresh = list.filter(x => x.userId !== token && Date.now() - x.ts < 4000);
return { typing: fresh };
}
return {
get token() { return token; },
setToken,
signup,
login,
me,
updateProfile,
deleteAccount,
userSearch,
chats,
createChat,
updateChat,
deleteChat,
joinChat,
joinByInvite,
resetInvite,
addMember,
setMemberRole,
chatInfo,
messages,
fetchChatMessagesFast,
mergeMessages,
getCachedMessages,
send,
deleteMessage,
markRead,
pin,
mute,
typing,
getTyping,
subscribeChat,
connectRealtimeSSE
};
})();
