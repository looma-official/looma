/* ================= js/api.js — Full PocketBase looma_kv Backend + SSE Realtime + Non-Destructive Sync ================= */
'use strict';
window.App = window.App || {};

App.api = (function () {
  var DEFAULT_PB_URL = 'https://' + '45.15.126.220.sslip.io';
  var COLLECTION = 'looma_kv';
  var TOKEN_KEY = 'tg_token';
  var CACHE_PREFIX = 'looma_msg_cache_';
  var DEL_PREFIX = 'looma_msg_del_';

  function getBaseUrl() {
    var saved = '';
    try { saved = localStorage.getItem('looma_pb_url') || ''; } catch (e) {}
    return (saved || window.LOOMA_PB_URL || DEFAULT_PB_URL).trim().replace(/\/+$/, '');
  }

  function colUrl() {
    return getBaseUrl() + '/api/collections/' + COLLECTION + '/records';
  }

  function realtimeUrl() {
    return getBaseUrl() + '/api/realtime';
  }

  var token = '';
  try { token = localStorage.getItem(TOKEN_KEY) || ''; } catch (e) {}

  var memoryMsgs = new Map();
  var deletedSet = new Set();
  var chatListeners = new Set();
  var typingMap = new Map();
  var sseSource = null;
  var sseClientId = null;
  var sseReconnectTimer = null;

  function loadDeletedRegistry() {
    try {
      var raw = localStorage.getItem(DEL_PREFIX + 'all');
      if (raw) {
        var arr = JSON.parse(raw);
        if (Array.isArray(arr)) {
          arr.forEach(function (id) { deletedSet.add(String(id)); });
        }
      }
    } catch (e) {}
  }

  function saveDeletedRegistry() {
    try {
      var arr = Array.from(deletedSet).slice(-1000);
      localStorage.setItem(DEL_PREFIX + 'all', JSON.stringify(arr));
    } catch (e) {}
  }

  loadDeletedRegistry();

  function safeParse(v, fallback) {
    if (fallback === undefined) fallback = null;
    if (v === null || v === undefined) return fallback;
    if (typeof v === 'object') return v;
    try { return JSON.parse(v); } catch (e) { return fallback; }
  }

  function getCachedMessages(chatId) {
    if (!chatId) return new Array();
    if (memoryMsgs.has(chatId)) return memoryMsgs.get(chatId);
    try {
      var raw = localStorage.getItem(CACHE_PREFIX + chatId);
      if (!raw) return new Array();
      var parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        var filtered = parsed.filter(function (m) {
          return m && m.deleted !== true && !deletedSet.has(String(m.mid || m.id));
        });
        memoryMsgs.set(chatId, filtered);
        return filtered;
      }
    } catch (e) {}
    return new Array();
  }

  function setCachedMessages(chatId, list) {
    if (!chatId || !Array.isArray(list)) return;
    var clean = list.filter(function (m) {
      return m && m.deleted !== true && !deletedSet.has(String(m.mid || m.id));
    });
    memoryMsgs.set(chatId, clean);
    try {
      var toStore = clean.slice(-400);
      localStorage.setItem(CACHE_PREFIX + chatId, JSON.stringify(toStore));
    } catch (e) {}
  }

  async function req(url, opts, timeoutMs) {
    opts = opts || {};
    timeoutMs = timeoutMs || 10000;
    var ctrl = new AbortController();
    var timer = setTimeout(function () { ctrl.abort(); }, timeoutMs);
    try {
      var res = await fetch(url, Object.assign({
        headers: { 'Content-Type': 'application/json' },
        signal: ctrl.signal
      }, opts));
      if (!res.ok) {
        var txt = await res.text().catch(function () { return ''; });
        throw new Error('HTTP ' + res.status + ': ' + txt);
      }
      if (res.status === 204) return null;
      return await res.json();
    } finally {
      clearTimeout(timer);
    }
  }

  function escapeFilterVal(str) {
    return String(str || '').split("'").join("\\'");
  }

  async function kvGetRecord(key) {
    var f = encodeURIComponent("(k='" + escapeFilterVal(key) + "')");
    var data = await req(colUrl() + '?perPage=1&skipTotal=1&filter=' + f + '&_t=' + Date.now());
    return (data && data.items && data.items.at(0)) || null;
  }

  async function kvGet(key, fallback) {
    if (fallback === undefined) fallback = null;
    try {
      var rec = await kvGetRecord(key);
      if (!rec || rec.v === undefined || rec.v === null) return fallback;
      return safeParse(rec.v, rec.v);
    } catch (e) {
      return fallback;
    }
  }

  async function kvSet(key, val) {
    var strVal = typeof val === 'string' ? val : JSON.stringify(val);
    var existing = await kvGetRecord(key);
    if (existing && existing.id) {
      return await req(colUrl() + '/' + existing.id, {
        method: 'PATCH',
        body: JSON.stringify({ k: key, v: strVal })
      });
    }
    return await req(colUrl(), {
      method: 'POST',
      body: JSON.stringify({ k: key, v: strVal })
    });
  }

  async function kvListByPrefix(prefix, perPage, sort) {
    perPage = perPage || 500;
    var f = encodeURIComponent("(k~'" + escapeFilterVal(prefix) + "')");
    var sortParam = sort ? ('&sort=' + encodeURIComponent(sort)) : '';
    var url = colUrl() + '?perPage=' + perPage + sortParam + '&skipTotal=1&filter=' + f + '&_t=' + Date.now();
    var data = await req(url, {}, 12000);
    return (data && Array.isArray(data.items)) ? data.items : new Array();
  }

  function normalizeMsg(raw, rec) {
    if (!raw || typeof raw !== 'object') return null;
    var m = Object.assign({}, raw);
    var id = String(m.mid || m.id || (rec && rec.id) || '');
    if (!id) return null;
    m.id = id;
    m.mid = id;
    if (!m._serverTs && rec && rec.created) {
      var parsed = Date.parse(rec.created);
      if (Number.isFinite(parsed)) m._serverTs = parsed;
    }
    if (!m.ts) {
      m.ts = m._serverTs || Date.now();
    }
    if (!m.time) {
      var d = new Date(m.ts);
      m.time = isNaN(d.getTime()) ? '' : d.toTimeString().slice(0, 5);
    }
    return m;
  }

  function mergeMessages(existingList, incomingList) {
    var byId = new Map();

    if (Array.isArray(existingList)) {
      for (var i = 0; i < existingList.length; i++) {
        var m1 = normalizeMsg(existingList.at(i), null);
        if (!m1) continue;
        if (m1.deleted === true || deletedSet.has(m1.mid)) continue;
        byId.set(m1.mid, m1);
      }
    }

    if (Array.isArray(incomingList)) {
      for (var j = 0; j < incomingList.length; j++) {
        var m2 = normalizeMsg(incomingList.at(j), null);
        if (!m2) continue;

        if (m2.deleted === true) {
          deletedSet.add(m2.mid);
          saveDeletedRegistry();
          byId.delete(m2.mid);
          continue;
        }

        if (deletedSet.has(m2.mid)) continue;

        var prev = byId.get(m2.mid);
        if (!prev) {
          byId.set(m2.mid, m2);
        } else {
          var merged = Object.assign({}, prev, m2);
          if (prev.data && !m2.data) merged.data = prev.data;
          if (prev.src && !m2.src) merged.src = prev.src;
          if (prev.text && !m2.text && m2.text !== '') merged.text = prev.text;
          if (prev.ts && !m2.ts) merged.ts = prev.ts;
          byId.set(m2.mid, merged);
        }
      }
    }

    var out = Array.from(byId.values());
    out.sort(function (a, b) {
      var ta = Number(a.ts || a._serverTs || 0);
      var tb = Number(b.ts || b._serverTs || 0);
      if (ta !== tb) return ta - tb;
      return String(a.mid).localeCompare(String(b.mid));
    });
    return out;
  }

  function notifyChatListeners(chatId, messages, changedMsg) {
    chatListeners.forEach(function (fn) {
      try { fn({ chatId: chatId, messages: messages, changedMsg: changedMsg || null }); } catch (e) {}
    });
    try {
      window.dispatchEvent(new CustomEvent('looma:messages-updated', {
        detail: { chatId: chatId, messages: messages, changedMsg: changedMsg || null }
      }));
    } catch (e) {}
  }

  function subscribeChat(cb) {
    if (typeof cb !== 'function') return function () {};
    chatListeners.add(cb);
    return function () { chatListeners.delete(cb); };
  }

  /* ---------- PocketBase SSE Realtime (/api/realtime) ---------- */
  function handleRealtimePayload(payload) {
    if (!payload || !payload.record) return;
    var action = payload.action;
    var record = payload.record;
    var k = String(record.k || '');

    if (k.startsWith('type__')) {
      var parts = k.split('__');
      var tChatId = parts.at(1);
      var val = safeParse(record.v, null);
      if (tChatId && val && val.userId) {
        var tList = typingMap.get(tChatId) || new Array();
        var filtered = tList.filter(function (x) {
          return x.userId !== val.userId && (Date.now() - x.ts < 4500);
        });
        filtered.push(Object.assign({}, val, { ts: Date.now() }));
        typingMap.set(tChatId, filtered);
      }
      return;
    }

    if (!k.startsWith('msg__')) return;
    var segs = k.split('__');
    var chatId = segs.at(1);
    var midFromKey = segs.slice(2).join('__');
    if (!chatId) return;

    var existing = getCachedMessages(chatId);

    if (action === 'delete') {
      if (midFromKey) {
        var updatedDel = mergeMessages(existing, [{ mid: midFromKey, deleted: true }]);
        setCachedMessages(chatId, updatedDel);
        if (App.store && App.store.state && App.store.state.messages) {
          App.store.state.messages[chatId] = updatedDel;
        }
        notifyChatListeners(chatId, updatedDel, { mid: midFromKey, deleted: true });
      }
      return;
    }

    var parsed = safeParse(record.v, null);
    if (!parsed || typeof parsed !== 'object') return;
    var norm = normalizeMsg(parsed, record);
    if (!norm) return;

    var updated = mergeMessages(existing, [norm]);
    setCachedMessages(chatId, updated);
    if (App.store && App.store.state && App.store.state.messages) {
      App.store.state.messages[chatId] = updated;
      var chatObj = App.store.getChat ? App.store.getChat(chatId) : null;
      if (chatObj && updated.length) {
        chatObj.lastMessage = updated.at(updated.length - 1);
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
clientId: clientId,
subscriptions: [COLLECTION, COLLECTION + '/*']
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
var es = new EventSource(realtimeUrl());
sseSource = es;
es.addEventListener('PB_CONNECT', function (ev) {
var data = safeParse(ev.data, {});
sseClientId = data.clientId || ev.lastEventId || null;
if (sseClientId) registerSSESubscription(sseClientId);
});
var onRec = function (ev) {
var data = safeParse(ev.data, null);
if (data) handleRealtimePayload(data);
};
es.addEventListener(COLLECTION, onRec);
es.addEventListener(COLLECTION + '/*', onRec);
es.onmessage = function (ev) {
var data = safeParse(ev.data, null);
if (data && data.record) handleRealtimePayload(data);
};
es.onerror = function () {
if (sseSource) {
try { sseSource.close(); } catch (e) {}
sseSource = null;
}
sseClientId = null;
if (!sseReconnectTimer) {
sseReconnectTimer = setTimeout(function () {
sseReconnectTimer = null;
connectRealtimeSSE();
}, 2500);
}
};
} catch (e) {}
}
if (typeof window !== 'undefined') {
connectRealtimeSSE();
document.addEventListener('visibilitychange', function () {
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
var d = String(p || '').replace(/\D/g, '');
if (!d) return '';
if (d.startsWith('8') && d.length === 11) return '+7' + d.slice(1);
if (d.startsWith('7')) return '+' + d;
if (d.startsWith('9') && d.length === 10) return '+7' + d;
return '+' + d;
}
async function signup(payload) {
var name = String(payload.name || '').trim() || 'Пользователь';
var username = cleanUsername(payload.username);
var phone = cleanPhone(payload.phone);
var email = String(payload.email || '').trim().toLowerCase();
var password = String(payload.password || '');
if (!username || username.length < 3) throw new Error('Введите корректный @username (от 3 символов)');
if (password.length < 4) throw new Error('Пароль должен быть не короче 4 символов');
var existingUser = await kvGet('user_by_un__' + username, null);
if (existingUser) throw new Error('Этот @username уже занят');
if (phone) {
var existingPhone = await kvGet('user_by_ph__' + phone, null);
if (existingPhone) throw new Error('Этот номер телефона уже зарегистрирован');
}
var colors = ['#6c5ce7', '#3b82f6', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6'];
var uid = 'u_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
var user = {
id: uid,
name: name,
username: username,
phone: phone,
email: email,
password: password,
bio: '',
avatar: '',
color: colors.at(Math.floor(Math.random() * colors.length)),
createdAt: Date.now()
};
await kvSet('user__' + uid, user);
await kvSet('user_by_un__' + username, uid);
if (phone) await kvSet('user_by_ph__' + phone, uid);
if (email) await kvSet('user_by_em__' + email, uid);
var savedId = 'c_saved_' + uid;
await kvSet('chat__' + savedId, {
id: savedId,
name: 'Избранное',
type: 'saved',
color: '#6c5ce7',
members: [uid],
ownerId: uid,
createdAt: Date.now()
});
await kvSet('uchats__' + uid, [savedId]);
setToken(uid);
var safeUser = Object.assign({}, user);
delete safeUser.password;
return { token: uid, user: safeUser };
}
async function login(loginRaw, passwordRaw) {
var raw = String(loginRaw || '').trim();
var pass = String(passwordRaw || '');
if (!raw || !pass) throw new Error('Введите логин и пароль');
var uid = null;
if (raw.includes('@') && !raw.startsWith('@')) {
uid = await kvGet('user_by_em__' + raw.toLowerCase(), null);
} else if (raw.startsWith('@') || /[a-zA-Z]/.test(raw)) {
uid = await kvGet('user_by_un__' + cleanUsername(raw), null);
} else {
uid = await kvGet('user_by_ph__' + cleanPhone(raw), null);
}
if (!uid) throw new Error('Пользователь не найден');
var user = await kvGet('user__' + uid, null);
if (!user || user.password !== pass) throw new Error('Неверный пароль');
setToken(uid);
var safeUser = Object.assign({}, user);
delete safeUser.password;
return { token: uid, user: safeUser };
}
async function me() {
if (!token) throw new Error('Not authenticated');
var user = await kvGet('user__' + token, null);
if (!user) throw new Error('Session expired');
await kvSet('presence__' + token, Date.now()).catch(function () {});
var safeUser = Object.assign({}, user);
delete safeUser.password;
return { user: safeUser };
}
async function updateProfile(patch) {
if (!token) throw new Error('Not authenticated');
var user = await kvGet('user__' + token, null);
if (!user) throw new Error('User not found');
if (patch.username) {
var nextUn = cleanUsername(patch.username);
if (nextUn && nextUn !== user.username) {
var taken = await kvGet('user_by_un__' + nextUn, null);
if (taken && taken !== token) throw new Error('Этот @username уже занят');
await kvSet('user_by_un__' + nextUn, token);
user.username = nextUn;
}
}
if (patch.name !== undefined) user.name = patch.name;
if (patch.email !== undefined) user.email = patch.email;
if (patch.bio !== undefined) user.bio = patch.bio;
if (patch.avatar !== undefined) user.avatar = patch.avatar;
await kvSet('user__' + token, user);
var safeUser = Object.assign({}, user);
delete safeUser.password;
return { user: safeUser };
}
async function deleteAccount() {
if (!token) return;
var user = await kvGet('user__' + token, null);
if (user) {
if (user.username) await kvSet('user_by_un__' + user.username, null).catch(function () {});
if (user.phone) await kvSet('user_by_ph__' + user.phone, null).catch(function () {});
if (user.email) await kvSet('user_by_em__' + user.email, null).catch(function () {});
await kvSet('user__' + token, null).catch(function () {});
}
setToken(null);
}
/* ---------- Search ---------- */
async function userSearch(query) {
var q = String(query || '').trim().toLowerCase().replace(/^@+/, '');
if (!q) return { users: new Array(), rooms: new Array() };
var results = await Promise.all([
kvListByPrefix('user__u_', 200, '-created').catch(function () { return new Array(); }),
kvListByPrefix('chat__c_', 200, '-created').catch(function () { return new Array(); })
]);
var userItems = results.at(0);
var chatItems = results.at(1);
var users = new Array();
for (var i = 0; i < userItems.length; i++) {
var recU = userItems.at(i);
var u = safeParse(recU.v, null);
if (!u || !u.id || u.id === token) continue;
var match =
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
var rooms = new Array();
for (var j = 0; j < chatItems.length; j++) {
var recC = chatItems.at(j);
var c = safeParse(recC.v, null);
if (!c || !c.id || c.isPrivate) continue;
if (c.type !== 'group' && c.type !== 'channel') continue;
if (c.name && c.name.toLowerCase().includes(q)) {
rooms.push(c);
}
}
return { users: users, rooms: rooms };
}
/* ---------- Chats ---------- */
function dmChatId(uid1, uid2) {
var sorted = [String(uid1), String(uid2)].sort();
return 'c_dm_' + sorted.at(0) + '_' + sorted.at(1);
}
async function ensureUserChatIndex(uid, chatId) {
var list = await kvGet('uchats__' + uid, new Array());
var arr = Array.isArray(list) ? list : new Array();
if (!arr.includes(chatId)) {
arr.push(chatId);
await kvSet('uchats__' + uid, arr);
}
}
async function chats() {
if (!token) return { chats: new Array() };
var meta = await Promise.all([
kvGet('uchats__' + token, new Array()),
kvGet('upins__' + token, new Array()),
kvGet('umutes__' + token, new Array()),
kvGet('uhidden__' + token, new Array())
]);
var myChatIds = meta.at(0);
var pinnedIds = meta.at(1);
var mutedIds = meta.at(2);
var hiddenIds = meta.at(3);
var idSet = new Set(Array.isArray(myChatIds) ? myChatIds : new Array());
idSet.add('c_saved_' + token);
var dmRecs = await kvListByPrefix('chat__c_dm_', 200, '-created').catch(function () { return new Array(); });
for (var i = 0; i < dmRecs.length; i++) {
var rec = dmRecs.at(i);
var cItem = safeParse(rec.v, null);
if (cItem && cItem.id && Array.isArray(cItem.members) && cItem.members.includes(token)) {
idSet.add(cItem.id);
}
}
var hiddenSet = new Set(Array.isArray(hiddenIds) ? hiddenIds : new Array());
var pinSet = new Set(Array.isArray(pinnedIds) ? pinnedIds : new Array());
var muteSet = new Set(Array.isArray(mutedIds) ? mutedIds : new Array());
var result = new Array();
var allCids = Array.from(idSet);
for (var k = 0; k < allCids.length; k++) {
var cid = allCids.at(k);
if (hiddenSet.has(cid)) continue;
var c = await kvGet('chat__' + cid, null);
if (!c) continue;
var enriched = Object.assign({}, c, {
pinned: pinSet.has(cid),
muted: muteSet.has(cid)
});
if (c.type === 'dm' && Array.isArray(c.members)) {
var peerId = c.members.find(function (id) { return id && id !== token; });
if (peerId) {
enriched.otherId = peerId;
var peer = await kvGet('user__' + peerId, null);
var pres = await kvGet('presence__' + peerId, 0);
var isOnline = typeof pres === 'number' && (Date.now() - pres < 35000);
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
var admins = Array.isArray(c.admins) ? c.admins : [c.ownerId];
enriched.canPost = admins.includes(token) || c.ownerId === token;
enriched.status = (c.members || new Array()).length + ' подписчиков';
} else if (c.type === 'group') {
enriched.status = (c.members || new Array()).length + ' участников';
}
var cachedMsgs = getCachedMessages(cid);
if (cachedMsgs.length) {
enriched.lastMessage = cachedMsgs.at(cachedMsgs.length - 1);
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
var un = cleanUsername(opts.username);
var peerId = await kvGet('user_by_un__' + un, null);
if (!peerId) throw new Error('Пользователь не найден');
var cid = dmChatId(token, peerId);
var existing = await kvGet('chat__' + cid, null);
if (!existing) {
existing = {
id: cid,
type: 'dm',
members: [token, peerId],
createdAt: Date.now()
};
await kvSet('chat__' + cid, existing);
}
await ensureUserChatIndex(token, cid);
await ensureUserChatIndex(peerId, cid);
var hidden = await kvGet('uhidden__' + token, new Array());
if (Array.isArray(hidden) && hidden.includes(cid)) {
await kvSet('uhidden__' + token, hidden.filter(function (x) { return x !== cid; }));
}
return { chat: existing };
}
var newCid = 'c_' + (opts.type === 'channel' ? 'ch' : 'gr') + '' + Date.now() + '' + Math.random().toString(36).slice(2, 6);
var memberIds = [token];
if (Array.isArray(opts.memberUsernames)) {
for (var i = 0; i < opts.memberUsernames.length; i++) {
var uid = await kvGet('user_by_un__' + cleanUsername(opts.memberUsernames.at(i)), null);
if (uid && !memberIds.includes(uid)) memberIds.push(uid);
}
}
var inviteCode = Math.random().toString(36).slice(2, 10);
var chat = {
id: newCid,
type: opts.type || 'group',
isPrivate: !!opts.isPrivate,
name: String(opts.name || 'Новый чат').trim(),
bio: String(opts.bio || '').trim(),
avatar: opts.avatar || '',
color: '#6c5ce7',
ownerId: token,
admins: [token],
members: memberIds,
inviteCode: inviteCode,
createdAt: Date.now()
};
await kvSet('chat__' + newCid, chat);
await kvSet('invite__' + inviteCode, newCid);
for (var j = 0; j < memberIds.length; j++) {
await ensureUserChatIndex(memberIds.at(j), newCid);
}
return { chat: chat };
}
async function updateChat(chatId, patch) {
var c = await kvGet('chat__' + chatId, null);
if (!c) throw new Error('Чат не найден');
if (patch.name !== undefined && patch.name) c.name = patch.name;
if (patch.bio !== undefined) c.bio = patch.bio;
if (patch.avatar !== undefined) c.avatar = patch.avatar;
await kvSet('chat__' + chatId, c);
return { chat: c };
}
async function deleteChat(chatId, scope) {
scope = scope || 'me';
if (scope === 'me') {
var hidden = await kvGet('uhidden__' + token, new Array());
var arr = Array.isArray(hidden) ? hidden : new Array();
if (!arr.includes(chatId)) arr.push(chatId);
await kvSet('uhidden__' + token, arr);
return;
}
var c = await kvGet('chat__' + chatId, null);
if (c && Array.isArray(c.members)) {
for (var i = 0; i < c.members.length; i++) {
var uid = c.members.at(i);
var list = await kvGet('uchats__' + uid, new Array());
if (Array.isArray(list)) {
await kvSet('uchats__' + uid, list.filter(function (x) { return x !== chatId; }));
}
}
}
await kvSet('chat__' + chatId, null);
}
async function joinChat(chatId) {
var c = await kvGet('chat__' + chatId, null);
if (!c) throw new Error('Чат не найден');
c.members = Array.isArray(c.members) ? c.members : new Array();
if (!c.members.includes(token)) {
c.members.push(token);
await kvSet('chat__' + chatId, c);
}
await ensureUserChatIndex(token, chatId);
return { chat: c };
}
async function joinByInvite(code) {
var cid = await kvGet('invite__' + String(code || '').trim(), null);
if (!cid) throw new Error('Недействительная пригласительная ссылка');
return await joinChat(cid);
}
async function resetInvite(chatId) {
var c = await kvGet('chat__' + chatId, null);
if (!c) throw new Error('Чат не найден');
if (c.inviteCode) await kvSet('invite__' + c.inviteCode, null).catch(function () {});
var nextCode = Math.random().toString(36).slice(2, 10);
c.inviteCode = nextCode;
await kvSet('chat__' + chatId, c);
await kvSet('invite__' + nextCode, chatId);
return { inviteCode: nextCode };
}
async function addMember(chatId, username) {
var c = await kvGet('chat__' + chatId, null);
if (!c) throw new Error('Чат не найден');
var uid = await kvGet('user_by_un__' + cleanUsername(username), null);
if (!uid) throw new Error('Пользователь не найден');
c.members = Array.isArray(c.members) ? c.members : new Array();
if (!c.members.includes(uid)) {
c.members.push(uid);
await kvSet('chat__' + chatId, c);
}
await ensureUserChatIndex(uid, chatId);
}
async function setMemberRole(chatId, userId, action) {
var c = await kvGet('chat__' + chatId, null);
if (!c) throw new Error('Чат не найден');
c.admins = Array.isArray(c.admins) ? c.admins : [c.ownerId];
c.members = Array.isArray(c.members) ? c.members : new Array();
if (action === 'admin' && !c.admins.includes(userId)) c.admins.push(userId);
if (action === 'unadmin') c.admins = c.admins.filter(function (x) { return x !== userId; });
if (action === 'kick') {
c.members = c.members.filter(function (x) { return x !== userId; });
c.admins = c.admins.filter(function (x) { return x !== userId; });
}
await kvSet('chat__' + chatId, c);
}
async function chatInfo(chatId) {
var c = await kvGet('chat__' + chatId, null) || { id: chatId, members: new Array() };
var memberIds = Array.isArray(c.members) ? c.members : new Array();
var admins = Array.isArray(c.admins) ? c.admins : [c.ownerId];
var members = new Array();
for (var i = 0; i < memberIds.length; i++) {
var uid = memberIds.at(i);
var u = await kvGet('user__' + uid, null);
if (!u) continue;
var pres = await kvGet('presence__' + uid, 0);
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
var msgs = getCachedMessages(chatId);
var media = msgs.filter(function (m) { return m.kind === 'image' || m.kind === 'video'; });
var files = msgs.filter(function (m) { return m.kind === 'file'; });
return {
chat: c,
members: members,
media: media,
files: files,
isAdmin: admins.includes(token) || c.ownerId === token
};
}
/* ---------- Messages (Reliable Fetch + Non-Destructive Merge) ---------- */
async function fetchChatMessagesFast(chatId) {
if (!chatId) return new Array();
var cached = getCachedMessages(chatId);
var prefix = 'msg__' + chatId + '__';
var recs = new Array();
try {
recs = await kvListByPrefix(prefix, 500, '-created');
if (recs.length === 0 && cached.length > 0) {
recs = await kvListByPrefix(prefix, 500, '');
}
} catch (e) {
return cached;
}
var incoming = new Array();
for (var i = 0; i < recs.length; i++) {
var rec = recs.at(i);
if (!rec || !rec.v) continue;
var parsed = safeParse(rec.v, null);
if (!parsed || typeof parsed !== 'object') continue;
var norm = normalizeMsg(parsed, rec);
if (norm) incoming.push(norm);
}
var merged = mergeMessages(cached, incoming);
setCachedMessages(chatId, merged);
return merged;
}
async function messages(chatId) {
var list = await fetchChatMessagesFast(chatId);
return { messages: list };
}
async function send(chatId, payload) {
if (!chatId || !payload) throw new Error('Invalid message payload');
var meUser = (App.me && App.me.id === token) ? App.me : (await kvGet('user__' + token, {}));
var mid = 'm_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
var now = Date.now();
var msg = normalizeMsg(Object.assign({}, payload, {
id: mid,
mid: mid,
chatId: chatId,
senderId: token,
from: meUser.username || 'user',
sender: meUser.name || 'Пользователь',
color: meUser.color || '#6c5ce7',
ts: now,
_serverTs: now,
time: new Date(now).toTimeString().slice(0, 5)
}), null);
var existing = getCachedMessages(chatId);
var updated = mergeMessages(existing, [msg]);
setCachedMessages(chatId, updated);
await kvSet('msg__' + chatId + '__' + mid, msg);
var chatDoc = await kvGet('chat__' + chatId, null);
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
serverTs: msg.serverTs,
time: msg.time
};
await kvSet('chat' + chatId, chatDoc).catch(function () {});
if (Array.isArray(chatDoc.members)) {
for (var i = 0; i < chatDoc.members.length; i++) {
var uid = chatDoc.members.at(i);
if (uid && uid !== token) {
await ensureUserChatIndex(uid, chatId).catch(function () {});
}
}
}
}
notifyChatListeners(chatId, updated, msg);
return { message: msg };
}
async function deleteMessage(mid, scope) {
scope = scope || 'all';
if (!mid) return;
var idStr = String(mid);
deletedSet.add(idStr);
saveDeletedRegistry();
memoryMsgs.forEach(function (list, cid) {
if (list.some(function (m) { return (m.mid || m.id) === idStr; })) {
var next = list.filter(function (m) { return (m.mid || m.id) !== idStr; });
setCachedMessages(cid, next);
}
});
if (scope === 'all') {
var recs = await kvListByPrefix('msg__', 100, '-created').catch(function () { return new Array(); });
for (var i = 0; i < recs.length; i++) {
var rec = recs.at(i);
if (rec.k && rec.k.endsWith('__' + idStr)) {
var parsed = safeParse(rec.v, {});
await kvSet(rec.k, Object.assign({}, parsed, { mid: idStr, deleted: true, deletedAt: Date.now() })).catch(function () {});
break;
}
}
}
}
async function markRead(chatId) {
if (!token || !chatId) return;
await kvSet('read__' + token + '__' + chatId, Date.now()).catch(function () {});
}
async function pin(chatId) {
var list = await kvGet('upins__' + token, new Array());
var arr = Array.isArray(list) ? list : new Array();
var idx = arr.indexOf(chatId);
var pinned;
if (idx >= 0) { arr.splice(idx, 1); pinned = false; }
else { arr.push(chatId); pinned = true; }
await kvSet('upins__' + token, arr);
return { pinned: pinned };
}
async function mute(chatId) {
var list = await kvGet('umutes__' + token, new Array());
var arr = Array.isArray(list) ? list : new Array();
var idx = arr.indexOf(chatId);
var muted;
if (idx >= 0) { arr.splice(idx, 1); muted = false; }
else { arr.push(chatId); muted = true; }
await kvSet('umutes__' + token, arr);
return { muted: muted };
}
async function typing(chatId) {
if (!token || !chatId) return;
var name = (App.me && App.me.name) || 'Пользователь';
await kvSet('type__' + chatId + '__' + token, { userId: token, name: name, ts: Date.now() }).catch(function () {});
}
async function getTyping(chatId) {
var list = typingMap.get(chatId) || new Array();
var fresh = list.filter(function (x) { return x.userId !== token && (Date.now() - x.ts < 4000); });
return { typing: fresh };
}
return {
get token() { return token; },
getBaseUrl: getBaseUrl,
setToken: setToken,
signup: signup,
login: login,
me: me,
updateProfile: updateProfile,
deleteAccount: deleteAccount,
userSearch: userSearch,
chats: chats,
createChat: createChat,
updateChat: updateChat,
deleteChat: deleteChat,
joinChat: joinChat,
joinByInvite: joinByInvite,
resetInvite: resetInvite,
addMember: addMember,
setMemberRole: setMemberRole,
chatInfo: chatInfo,
messages: messages,
fetchChatMessagesFast: fetchChatMessagesFast,
mergeMessages: mergeMessages,
getCachedMessages: getCachedMessages,
send: send,
deleteMessage: deleteMessage,
markRead: markRead,
pin: pin,
mute: mute,
typing: typing,
getTyping: getTyping,
subscribeChat: subscribeChat,
connectRealtimeSSE: connectRealtimeSSE
};
})();
