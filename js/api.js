/* ================= js/api.js — Exact 400 Diagnostic + Chat Guard + Invite Links ================= */
'use strict';
window.App = window.App || {};

App.api = (() => {
  const PB_URL = 'https://' + '45.15.126.220.sslip.io';
  const COL_URL = PB_URL + '/api/collections/looma_kv/records';
  const KEY = 'tg_token';
  const CHATS_CACHE_KEY = 'looma_chats_cache_v1';
  const MSGS_CACHE_KEY = 'looma_msgs_cache_v1';
  let token = null;
  try { token = localStorage.getItem(KEY); } catch (e) {}

  async function sha256(str) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
    return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
  }

  function genInviteCode() {
    return 'lm_' + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
  }

  const pad = n => String(n).padStart(2, '0');
  const COLORS = ['#6c5ce7', '#5b7cfa', '#3b82f6', '#0ea5e9', '#14b8a6', '#10b981', '#8b5cf6'];
  const getColor = s => COLORS[Math.abs(String(s).split('').reduce((a, c) => a + c.charCodeAt(0), 0)) % COLORS.length];

  function normPhone(p) {
    const digits = String(p || '').split('').filter(ch => ch >= '0' && ch <= '9').join('');
    if (!digits) return '';
    if (digits.length === 10 && digits.startsWith('9')) return '+7' + digits;
    if (digits.length === 11 && digits.startsWith('8')) return '+7' + digits.slice(1);
    return '+' + digits;
  }

  function cleanUsername(u) {
    let s = String(u || '').trim().toLowerCase();
    while (s.startsWith('@')) s = s.slice(1);
    return s;
  }

  function enrichUser(u) {
    if (!u) return u;
    const displayName = u.name || u.fullName || u.username || 'Пользователь';
    const uname = cleanUsername(u.username || 'user');
    return Object.assign({}, u, {
      name: displayName,
      fullName: displayName,
      displayName: displayName,
      username: uname,
      handle: '@' + uname,
      initials: displayName.slice(0, 2).toUpperCase(),
      color: u.color || getColor(uname)
    });
  }

  function normMsg(m, myId, myUsername) {
    if (!m) return m;
    const realTs = m._serverTs || m.serverTs || m.ts;
    if (realTs != null && !m.time) {
      const d = new Date(realTs);
      m.time = pad(d.getHours()) + ':' + pad(d.getMinutes());
    }
    m.mid = m.mid || m.id;
    m.id = m.id || m.mid;
    if (!m.from) {
      m.from = (m.senderId === myId && myUsername) ? myUsername : (m.senderUsername || m.senderId || '');
    }
    m.sender = m.sender || m.senderName || m.from;
    m.out = (m.senderId === myId) || (myUsername && m.from === myUsername);
    if (m.replyTo && !m.replyTo.text && !m.replyTo.sender) m.replyTo = null;
    return m;
  }

  function normChat(c) {
    if (c && c.lastMessage) normMsg(c.lastMessage, token, App.me && App.me.username);
    return c;
  }

  function setToken(t) {
    token = t || null;
    try {
      if (token) localStorage.setItem(KEY, token);
      else {
        localStorage.removeItem(KEY);
        Object.keys(localStorage).forEach(k => {
          if (k.startsWith(CHATS_CACHE_KEY) || k.startsWith(MSGS_CACHE_KEY)) localStorage.removeItem(k);
        });
      }
    } catch (e) {}
  }

  let _cache = null, _cacheTs = 0, _inFlight = null;
  const _chunkCache = {};
  const _memMsgsCache = {};

  function saveMsgsCache(chatId, msgs) {
    if (!chatId || !Array.isArray(msgs)) return;
    _memMsgsCache[chatId] = msgs;
    try {
      const light = msgs.slice(-60).map(m => {
        if (m.data && typeof m.data === 'string' && m.data.length > 20000) {
          return Object.assign({}, m, { data: null });
        }
        return m;
      });
      localStorage.setItem(MSGS_CACHE_KEY + '_' + chatId, JSON.stringify(light));
    } catch (e) {}
  }

  function getCachedMsgs(chatId) {
    if (_memMsgsCache[chatId]) return _memMsgsCache[chatId];
    try {
      const raw = localStorage.getItem(MSGS_CACHE_KEY + '_' + chatId);
      if (raw) {
        const parsed = JSON.parse(raw).map(m => normMsg(m, token, App.me && App.me.username));
        _memMsgsCache[chatId] = parsed;
        return parsed;
      }
    } catch (e) {}
    return [];
  }

  async function hydrateChunksForPrefix(prefix) {
    try {
      const filterStr = encodeURIComponent("(k~'chunk__" + prefix + "')");
      const res = await fetch(COL_URL + '?perPage=500&sort=-created&skipTotal=1&filter=' + filterStr + '&_t=' + Date.now());
      if (!res.ok) return;
      const json = await res.json();
      const rawMap = {};
      (json.items || []).forEach(item => {
        const parts = item.k.split('__');
        const idx = parseInt(parts.slice(-1).join(''), 10);
        const baseKey = parts.slice(1, -1).join('__');
        if (!isNaN(idx)) {
          rawMap[baseKey] = rawMap[baseKey] || [];
          rawMap[baseKey][idx] = item.v || '';
        }
      });
      Object.keys(rawMap).forEach(bk => {
        const joined = rawMap[bk].join('');
        if (joined) _chunkCache[bk] = joined;
      });
    } catch (e) {}
  }

  async function deleteRecordsByFilter(filterExpr) {
    try {
      const filterStr = encodeURIComponent(filterExpr);
      const res = await fetch(COL_URL + '?perPage=500&skipTotal=1&fields=id&filter=' + filterStr + '&_t=' + Date.now());
      if (!res.ok) return;
      const json = await res.json();
      const items = json.items || [];
      for (const item of items) {
        if (item.id) {
          await fetch(COL_URL + '/' + item.id, { method: 'DELETE' }).catch(() => {});
        }
      }
    } catch (e) {}
  }

  async function fetchChatMessagesFast(chatId, myId, myUsername) {
    if (!chatId) return [];
    const filterStr = encodeURIComponent("(k~'msg__" + chatId + "__' && k!~'chunk__')");
    const res = await fetch(COL_URL + '?perPage=120&sort=-created&skipTotal=1&fields=k,v,created&filter=' + filterStr + '&_t=' + Date.now());
    if (!res.ok) return getCachedMsgs(chatId);
    const json = await res.json();
    const items = json.items || [];
    const msgs = [];
    let needChunks = false;

    for (const item of items) {
      if (!item.k || !item.v || !item.v.trim().startsWith('{')) continue;
      try {
        const parsed = JSON.parse(item.v);
        parsed._serverTs = item.created ? Date.parse(item.created) : (parsed.ts || 0);
        if (parsed._chunked && !parsed.deleted) {
          if (_chunkCache[item.k]) {
            parsed.data = _chunkCache[item.k];
            delete parsed._chunked;
          } else {
            needChunks = true;
          }
        }
        msgs.push({ key: item.k, data: parsed });
      } catch (e) {}
    }

    if (needChunks) {
      await hydrateChunksForPrefix('msg__' + chatId + '__');
      for (const entry of msgs) {
        if (entry.data._chunked && _chunkCache[entry.key]) {
          entry.data.data = _chunkCache[entry.key];
          delete entry.data._chunked;
        }
      }
    }

    const result = msgs
      .map(entry => normMsg(entry.data, myId, myUsername))
      .filter(m => !m.deleted && !(m.hiddenFor && m.hiddenFor.includes(myId)))
      .sort((a, b) => (a._serverTs || a.ts || 0) - (b._serverTs || b.ts || 0));

    saveMsgsCache(chatId, result);
    return result;
  }

  async function fetchRecentMessagesSummary(myId, myUsername) {
    try {
      const filterStr = encodeURIComponent("(k~'msg__' && k!~'chunk__')");
      const res = await fetch(COL_URL + '?perPage=60&sort=-created&skipTotal=1&fields=k,v,created&filter=' + filterStr + '&_t=' + Date.now());
      if (!res.ok) return {};
      const json = await res.json();
      const byChat = {};
      for (const item of (json.items || [])) {
        if (!item.k || !item.v || !item.v.trim().startsWith('{')) continue;
        try {
          const parsed = JSON.parse(item.v);
          if (parsed.deleted || (parsed.hiddenFor && parsed.hiddenFor.includes(myId))) continue;
          parsed._serverTs = item.created ? Date.parse(item.created) : (parsed.ts || 0);
          const cid = parsed.chatId || item.k.split('__')[1];
          if (!cid) continue;
          const norm = normMsg(parsed, myId, myUsername);
          byChat[cid] = byChat[cid] || [];
          byChat[cid].push(norm);
        } catch (e) {}
      }
      Object.keys(byChat).forEach(cid => {
        byChat[cid].sort((a, b) => (a._serverTs || a.ts || 0) - (b._serverTs || b.ts || 0));
      });
      return byChat;
    } catch (e) {
      return {};
    }
  }

  async function pullCore(force) {
    if (!force && _cache && Date.now() - _cacheTs < 3500) return _cache;
    if (_inFlight) return _inFlight;
    const run = (async () => {
      try {
        const fBoth = encodeURIComponent("((k~'user__' || k~'chat__') && k!~'chunk__')");
        const res = await fetch(COL_URL + '?perPage=500&sort=-updated&skipTotal=1&fields=id,k,v,created,updated&filter=' + fBoth + '&_t=' + Date.now());
        if (!res.ok) throw new Error('Сервер отвечает кодом: ' + res.status);
        const json = await res.json();
        const rawItems = json.items || [];

        const map = {};
        rawItems.forEach(item => {
          if (!item.k || !item.v || !item.v.trim().startsWith('{')) return;
          try {
            const parsed = JSON.parse(item.v);
            parsed._serverTs = item.updated ? Date.parse(item.updated) : (item.created ? Date.parse(item.created) : (parsed.ts || 0));
            if (parsed && parsed._chunked) {
              if (_chunkCache[item.k]) parsed.avatar = _chunkCache[item.k];
              delete parsed._chunked;
            }
            map[item.k] = { recId: item.id, data: parsed };
          } catch (e) {}
        });

        _cache = map;
        _cacheTs = Date.now();
        return map;
      } finally {
        _inFlight = null;
      }
    })();
    _inFlight = run;
    return run;
  }

  async function saveChunkedField(docKey, copy, fieldName) {
    const fullData = copy[fieldName];
if (!fullData || typeof fullData !== 'string' || fullData.length <= 3200) return;
chunkCache[docKey] = fullData;
const step = 3200;
const total = Math.ceil(fullData.length / step);
for (let i = 0; i < total; i++) {
const partStr = fullData.slice(i * step, (i + 1) * step);
const cRes = await fetch(COL_URL, {
method: 'POST',
headers: { 'Content-Type': 'application/json' },
body: JSON.stringify({ k: 'chunk_' + docKey + '__' + i, v: partStr })
});
if (!cRes.ok) throw new Error('Ошибка загрузки файла: ' + cRes.status);
}
copy[fieldName] = '';
copy._chunked = total;
copy._chunkField = fieldName;
}
async function findRecordIdByKey(docKey) {
try {
const f = encodeURIComponent("(k='" + docKey + "')");
const r = await fetch(COL_URL + '?perPage=1&skipTotal=1&fields=id&filter=' + f + '&_t=' + Date.now());
if (!r.ok) return null;
const j = await r.json();
return (j.items && j.items[0] && j.items[0].id) || null;
} catch (e) {
return null;
}
}
async function putDoc(docKey, obj) {
if (!_cache) _cache = {};
const copy = Object.assign({}, obj);
await saveChunkedField(docKey, copy, 'data');
await saveChunkedField(docKey, copy, 'avatar');
if (copy.lastMsgPreview && typeof copy.lastMsgPreview.text === 'string' && copy.lastMsgPreview.text.length > 180) {
copy.lastMsgPreview = Object.assign({}, copy.lastMsgPreview, {
text: copy.lastMsgPreview.text.slice(0, 180) + '…'
});
}
let jsonStr = JSON.stringify(copy);
if (jsonStr.length > 4600 && copy.replyTo) {
delete copy.replyTo;
jsonStr = JSON.stringify(copy);
}
if (jsonStr.length > 4600 && typeof copy.text === 'string') {
copy.text = copy.text.slice(0, 3600);
jsonStr = JSON.stringify(copy);
}
if (jsonStr.length > 4600 && copy.avatar) {
delete copy.avatar;
jsonStr = JSON.stringify(copy);
}
const payload = JSON.stringify({ k: docKey, v: jsonStr });
let recId = _cache[docKey] && _cache[docKey].recId;
if (!recId && !docKey.startsWith('msg__')) {
recId = await findRecordIdByKey(docKey);
}
if (recId) {
const res = await fetch(COL_URL + '/' + recId, {
method: 'PATCH',
headers: { 'Content-Type': 'application/json' },
body: payload
});
if (res.ok) {
const saved = await res.json();
obj._serverTs = saved.updated ? Date.parse(saved.updated) : Date.now();
_cache[docKey] = { recId: saved.id, data: obj };
return obj;
} else {
const patchErr = await res.text().catch(() => '');
console.error('[Looma PATCH 400]', docKey, 'len=' + jsonStr.length, patchErr);
}
}
const res = await fetch(COL_URL, {
method: 'POST',
headers: { 'Content-Type': 'application/json' },
body: payload
});
if (!res.ok) {
const postErr = await res.text().catch(() => '');
console.error('[Looma POST 400]', docKey, 'k_len=' + docKey.length, 'v_len=' + jsonStr.length, postErr);
const existingId = await findRecordIdByKey(docKey);
if (existingId) {
const patchRes = await fetch(COL_URL + '/' + existingId, {
method: 'PATCH',
headers: { 'Content-Type': 'application/json' },
body: payload
});
if (patchRes.ok) {
const saved = await patchRes.json();
obj._serverTs = saved.updated ? Date.parse(saved.updated) : Date.now();
_cache[docKey] = { recId: saved.id, data: obj };
return obj;
}
}
throw new Error('400 [' + docKey.slice(0, 15) + ' k=' + docKey.length + ' v=' + jsonStr.length + ']: ' + postErr);
}
const saved = await res.json();
obj._serverTs = saved.created ? Date.parse(saved.created) : Date.now();
_cache[docKey] = { recId: saved.id, data: obj };
return obj;
}
async function delDoc(docKey) {
const map = await pullCore(false);
const existing = map[docKey];
if (existing && existing.recId) {
await fetch(COL_URL + '/' + existing.recId, { method: 'DELETE' }).catch(() => {});
delete map[docKey];
}
}
async function getUsers() {
const map = await pullCore(false);
return Object.entries(map).filter(([k]) => k.startsWith('user__')).map(([, v]) => enrichUser(v.data));
}
async function getChats() {
const map = await pullCore(false);
return Object.entries(map).filter(([k]) => k.startsWith('chat__')).map(([, v]) => v.data);
}
function requireMe(users) {
if (!token) {
if (App.auth) App.auth.show('Войдите в аккаунт Looma');
throw new Error('Unauthorized');
}
const me = users.find(u => u.id === token);
if (!me) {
setToken(null);
if (App.auth) App.auth.show('Войдите в аккаунт Looma');
throw new Error('Unauthorized');
}
return enrichUser(me);
}
function formatChatForUser(chat, me, users, msgs) {
const meId = me.id;
const uState = (chat.userState && chat.userState[meId]) || {};
const lastFromMsgs = msgs.length ? msgs[msgs.length - 1] : null;
const prev = chat.lastMsgPreview || null;
let lastMsg = lastFromMsgs || prev || null;
if (lastFromMsgs && prev) {
const t1 = lastFromMsgs._serverTs || lastFromMsgs.ts || 0;
const t2 = prev._serverTs || prev.serverTs || prev.ts || 0;
lastMsg = t1 >= t2 ? lastFromMsgs : prev;
}
if (lastMsg) {
if (!lastMsg._serverTs) lastMsg._serverTs = lastMsg.serverTs || lastMsg.ts || chat._serverTs || 0;
normMsg(lastMsg, meId, me.username);
}
const lastRead = uState.lastRead || 0;
const unreadFromMsgs = msgs.filter(m => m.senderId !== meId && (m._serverTs || m.ts || 0) > lastRead).length;
const unreadFromPrev = (lastMsg && lastMsg.senderId !== meId && (lastMsg._serverTs || lastMsg.serverTs || lastMsg.ts || 0) > lastRead) ? 1 : 0;
const unreadCount = Math.max(unreadFromMsgs, unreadFromPrev);
const isSaved = chat.id.startsWith('c_saved');
let title = isSaved ? 'Избранное' : (chat.name || chat.title || 'Чат');
let initials = isSaved ? '★' : title.slice(0, 2).toUpperCase();
let color = isSaved ? '#3b82f6' : getColor(chat.id);
let avatar = chat.avatar || null;
let online = false;
let subtitle = isSaved
? 'Личные заметки и файлы'
: (chat.type === 'channel'
? ((chat.members || []).length + ' подписч.')
: ((chat.members || []).length + ' участн.'));
if (chat.type === 'dm') {
const otherId = (chat.members || []).find(id => id !== meId) || meId;
const other = users.find(u => u.id === otherId);
if (!other) return null;
title = other.name || other.username;
initials = title.slice(0, 2).toUpperCase();
color = other.color || getColor(other.id);
avatar = other.avatar || null;
online = Date.now() - (other.lastSeen || 0) < 45000;
subtitle = online ? 'в сети' : '@' + other.username;
}
const admins = chat.admins || (chat.ownerId ? [chat.ownerId] : []);
const canPost = chat.type !== 'channel' || chat.ownerId === meId || admins.includes(meId);
return normChat({
id: chat.id,
type: chat.type,
isPrivate: !!chat.isPrivate,
inviteCode: chat.inviteCode || '',
name: title,
title,
bio: chat.bio || '',
avatar,
initials,
color,
online,
subtitle,
status: subtitle,
ownerId: chat.ownerId || '',
admins,
canPost,
pinned: isSaved ? true : !!uState.pinned,
muted: !!uState.muted,
unreadCount,
unread: unreadCount,
lastMessage: lastMsg ? Object.assign({}, lastMsg) : null
});
}
async function req(method, path, body) {
if (method === 'GET' && path.startsWith('/chats/') && path.includes('/messages')) {
const cleanPath = path.split('?').slice(0, 1).join('');
const chatId = cleanPath.split('/').slice(2, 3).join('');
const msgs = await fetchChatMessagesFast(chatId, token, App.me && App.me.username);
return { messages: msgs, now: Date.now() };
}
if (method === 'POST' && path.startsWith('/messages/') && path.endsWith('/delete')) {
const mid = path.split('/').slice(2, 3).join('');
const scope = (body && body.scope) || 'all';
if (!mid || mid.startsWith('temp_')) return { ok: true };
const filterStr = encodeURIComponent("(k~'msg__' && k!~'chunk__' && k~'" + mid + "')");
const res = await fetch(COL_URL + '?perPage=10&sort=-created&skipTotal=1&filter=' + filterStr + '&t=' + Date.now());
if (res.ok) {
const json = await res.json();
const items = json.items || [];
const item = items.find(x => x.k && x.k.startsWith('msg_') && x.v && x.v.trim().startsWith('{'));
if (item && item.v) {
const data = JSON.parse(item.v);
if (scope === 'me') {
data.hiddenFor = Array.from(new Set([...(data.hiddenFor || []), token]));
delete data.data;
delete data._chunked;
} else {
data.deleted = true;
data.text = 'Сообщение удалено';
data.kind = 'text';
delete data.data;
delete data._chunked;
}
await fetch(COL_URL + '/' + item.id, {
method: 'PATCH',
headers: { 'Content-Type': 'application/json' },
body: JSON.stringify({ k: item.k, v: JSON.stringify(data) })
});
}
}
return { ok: true };
}
await pullCore(method !== 'GET');
const users = await getUsers();
if (method === 'POST' && path === '/auth/signup') {
const data = typeof body === 'object' ? body : {};
const name = String(data.name || '').trim();
const username = cleanUsername(data.username);
const rawPhone = String(data.phone || data.contact || '').trim();
const rawEmail = String(data.email || '').trim().toLowerCase();
const password = String(data.password || '').trim();
const avatar = data.avatar || null;
if (!name) throw new Error('Введите ваше имя');
if (!username || username.length < 3) throw new Error('Придумайте @username (от 3 символов)');
if (name.toLowerCase() === username) throw new Error('@username не должен совпадать с именем');
if (!rawPhone && !rawEmail) throw new Error('Укажите телефон и/или почту');
if (!password || password.length < 4) throw new Error('Пароль должен быть от 4 символов');
const email = rawEmail.includes('@') ? rawEmail : (rawPhone.includes('@') ? rawPhone.toLowerCase() : '');
const phone = !rawPhone.includes('@') ? normPhone(rawPhone) : '';
if (phone && phone.length < 10) throw new Error('Введите корректный номер телефона (+7...)');
if (users.some(u => u.username === username)) throw new Error('Этот @username уже занят');
if (email && users.some(u => u.email === email)) throw new Error('Эта почта уже зарегистрирована');
if (phone && users.some(u => u.phone === phone)) throw new Error('Этот номер телефона уже зарегистрирован');
const user = enrichUser({
id: 'u_' + Date.now() + '_' + Math.floor(Math.random() * 999),
username,
name,
email,
phone,
passwordHash: await sha256(password),
bio: '',
avatar,
agreed_to_terms: !!data.agreed_to_terms,
agreed_at: data.agreed_at || new Date().toISOString(),
lastSeen: Date.now()
});
await putDoc('user__' + user.id, user);
setToken(user.id);
const savedChat = {
id: 'c_saved_' + user.id,
type: 'group',
name: 'Избранное',
members: [user.id],
userState: { [user.id]: { pinned: true, muted: false, lastRead: Date.now() } }
};
await putDoc('chat__' + savedChat.id, savedChat);
return { token: user.id, user };
}
if (method === 'POST' && path === '/auth/login') {
const rawLogin = String(body.username || '').trim();
const password = String(body.password || '').trim();
const qLower = cleanUsername(rawLogin);
const qPhone = normPhone(rawLogin);
const passHash = await sha256(password);
const found = users.find(u =>
u.passwordHash === passHash && (
u.username === qLower ||
(u.email && u.email.toLowerCase() === qLower) ||
(u.phone && qPhone && u.phone === qPhone)
)
);
if (!found) throw new Error('Неверный логин (телефон/почта/@username) или пароль');
const user = enrichUser(found);
user.lastSeen = Date.now();
await putDoc('user__' + user.id, user);
setToken(user.id);
const allChats = await getChats();
if (!allChats.some(c => c.id === 'c_saved_' + user.id)) {
const savedChat = {
id: 'c_saved_' + user.id,
type: 'group',
name: 'Избранное',
members: [user.id],
userState: { [user.id]: { pinned: true, muted: false, lastRead: Date.now() } }
};
await putDoc('chat__' + savedChat.id, savedChat);
}
return { token: user.id, user };
}
const me = requireMe(users);
if (Date.now() - (me.lastSeen || 0) > 25000) {
me.lastSeen = Date.now();
putDoc('user__' + me.id, me).catch(() => {});
}
if (method === 'GET' && path === '/me') return { user: me, me };
const allChats = await getChats();
if (method === 'POST' && path === '/me/delete') {
for (const chat of allChats) {
const isMember = Array.isArray(chat.members) && chat.members.includes(me.id);
const isOwner = chat.ownerId === me.id;
if (!isMember && !isOwner && chat.id !== 'c_saved_' + me.id) continue;
if (chat.type === 'dm' || chat.id === 'c_saved_' + me.id || isOwner) {
await delDoc('chat__' + chat.id);
await deleteRecordsByFilter("(k~'msg__" + chat.id + "')");
} else {
chat.members = (chat.members || []).filter(id => id !== me.id);
chat.admins = (chat.admins || []).filter(id => id !== me.id);
if (chat.userState) delete chat.userState[me.id];
await putDoc('chat__' + chat.id, chat);
}
}
await delDoc('user__' + me.id);
await deleteRecordsByFilter("(k~'chunk__user__" + me.id + "')");
setToken(null);
return { ok: true };
}
if (method === 'POST' && path === '/me/update') {
const nextName = body.name ? String(body.name).trim() : me.name;
const cleanU = body.username ? cleanUsername(body.username) : me.username;
if (cleanU.length < 3) throw new Error('@username должен быть от 3 символов');
if (nextName.toLowerCase() === cleanU) throw new Error('@username не должен совпадать с именем');
if (users.some(u => u.id !== me.id && u.username === cleanU)) throw new Error('Этот @username уже занят другим пользователем');
if (body.email !== undefined) {
const nextEmail = String(body.email).trim().toLowerCase();
if (nextEmail && !nextEmail.includes('@')) throw new Error('Введите корректную почту (email)');
if (nextEmail && users.some(u => u.id !== me.id && u.email && u.email.toLowerCase() === nextEmail)) {
throw new Error('Эта почта уже привязана к другому аккаунту');
}
me.email = nextEmail;
}
me.name = nextName;
me.username = cleanU;
if (body.bio !== undefined) me.bio = String(body.bio).trim();
if (body.avatar !== undefined) me.avatar = body.avatar;
const updated = enrichUser(me);
await putDoc('user__' + updated.id, updated);
return { user: updated };
}
if (method === 'GET' && path.startsWith('/users/search')) {
const rawQ = decodeURIComponent(path.split('q=').slice(1).join('q=')).trim();
const qLower = cleanUsername(rawQ);
const qPhone = normPhone(rawQ);
const qDigits = rawQ.split('').filter(ch => ch >= '0' && ch <= '9').join('');
const hasTextQuery = qLower.length >= 3;
const hasPhoneQuery = qDigits.length >= 4;
if (!hasTextQuery && !hasPhoneQuery) {
return { users: [], rooms: [] };
}
const list = users
.filter(u => u.id !== me.id && (
(hasTextQuery && (u.username.includes(qLower) || (u.name || '').toLowerCase().includes(qLower))) ||
(hasPhoneQuery && u.phone && (u.phone === qPhone || u.phone.includes(qDigits)))
))
.map(u => ({
id: u.id,
username: u.username,
name: u.name,
avatar: u.avatar || null,
initials: u.initials,
color: u.color,
online: Date.now() - (u.lastSeen || 0) < 45000
}));
const publicRooms = !hasTextQuery ? [] : allChats
.filter(c => !c.isPrivate && !c.id.startsWith('c_saved_') && (c.type === 'channel' || c.type === 'group') && !(c.members || []).includes(me.id) &&
(c.name || '').toLowerCase().includes(qLower))
.map(c => ({
id: c.id,
type: c.type,
name: c.name,
avatar: c.avatar || null,
initials: (c.name || 'C').slice(0, 2).toUpperCase(),
color: getColor(c.id),
membersCount: (c.members || []).length
}));
return { users: list, rooms: publicRooms };
}
if (method === 'GET' && path === '/chats') {
const myChats = allChats.filter(c => (c.members || []).includes(me.id) && !(c.deletedFor && c.deletedFor.includes(me.id)));
const needsSummary = myChats.some(c => !c.lastMsgPreview && !c.id.startsWith('c_saved_'));
const recentByChat = needsSummary ? await fetchRecentMessagesSummary(me.id, me.username) : {};
const formatted = myChats
.map(c => formatChatForUser(c, me, users, recentByChat[c.id] || getCachedMsgs(c.id)))
.filter(Boolean);
formatted.sort((a, b) => {
if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
const ta = a.lastMessage ? (a.lastMessage._serverTs || a.lastMessage.ts) : 0;
const tb = b.lastMessage ? (b.lastMessage.serverTs || b.lastMessage.ts) : 0;
return tb - ta;
});
try {
localStorage.setItem(CHATS_CACHE_KEY + '' + me.id, JSON.stringify(formatted));
} catch (e) {}
return { chats: formatted };
}
if (method === 'POST' && path === '/chats') {
if (body.type === 'join_invite' && body.code) {
const cleanCode = String(body.code).trim();
const room = allChats.find(c => c.inviteCode === cleanCode && (c.type === 'channel' || c.type === 'group'));
if (!room) throw new Error('Пригласительная ссылка недействительна или устарела');
if (!room.members.includes(me.id)) {
room.members.push(me.id);
await putDoc('chat__' + room.id, room);
}
return { chat: formatChatForUser(room, me, users, []) };
}
if (body.type === 'join' && body.chatId) {
const room = allChats.find(c => c.id === body.chatId);
if (!room) throw new Error('Канал или группа не найдены');
if (room.isPrivate) throw new Error('Это приватное сообщество, вход возможен только по пригласительной ссылке');
if (!room.members.includes(me.id)) {
room.members.push(me.id);
await putDoc('chat__' + room.id, room);
}
return { chat: formatChatForUser(room, me, users, []) };
}
if (body.type === 'dm') {
const target = users.find(u => u.username === cleanUsername(body.username) || u.id === body.userId);
if (!target) throw new Error('Пользователь не найден');
const existing = allChats.find(c => c.type === 'dm' && c.members.includes(me.id) && c.members.includes(target.id));
if (existing) {
existing.deletedFor = (existing.deletedFor || []).filter(id => id !== me.id);
await putDoc('chat__' + existing.id, existing);
return { chat: formatChatForUser(existing, me, users, []) };
}
const dm = {
id: 'c_dm_' + [me.id, target.id].sort().join(''),
type: 'dm',
name: '',
members: [me.id, target.id],
userState: { [me.id]: { lastRead: Date.now() }, [target.id]: { lastRead: 0 } }
};
await putDoc('chat__' + dm.id, dm);
return { chat: formatChatForUser(dm, me, users, []) };
}
if (body.type === 'group' || body.type === 'channel') {
const isChan = body.type === 'channel';
const gName = String(body.name || (isChan ? 'Новый канал' : 'Новая группа')).trim();
const picked = (body.memberUsernames || [])
.map(un => users.find(u => u.username === cleanUsername(un)))
.filter(Boolean)
.map(u => u.id);
const members = Array.from(new Set([me.id, ...picked]));
const grp = {
id: (isChan ? 'c_chn_' : 'c_grp_') + Date.now(),
type: isChan ? 'channel' : 'group',
isPrivate: !!body.isPrivate,
inviteCode: genInviteCode(),
name: gName,
bio: String(body.bio || '').trim(),
avatar: body.avatar || null,
ownerId: me.id,
admins: [me.id],
members,
userState: { [me.id]: { lastRead: Date.now() } }
};
await putDoc('chat__' + grp.id, grp);
return { chat: formatChatForUser(grp, me, users, []) };
}
}
if (path.startsWith('/chats/')) {
const parts = path.split('/');
const chatId = parts.slice(2, 3).join('');
const rest = parts.slice(3).join('/');
const sub = rest ? '/' + rest : '';
const chat = allChats.find(c => c.id === chatId);
if (!chat) throw new Error('Чат не найден');
if (method === 'POST' && sub === '/reset-invite') {
chat.inviteCode = genInviteCode();
await putDoc('chat__' + chatId, chat);
return { inviteCode: chat.inviteCode };
}
if (method === 'POST' && sub === '/delete') {
const scope = (body && body.scope) || 'all';
if (chat.type === 'dm' && scope === 'me') {
chat.deletedFor = Array.from(new Set([...(chat.deletedFor || []), me.id]));
await putDoc('chat__' + chatId, chat);
} else {
await delDoc('chat__' + chatId);
await deleteRecordsByFilter("(k~'msg__" + chatId + "__')");
}
try { localStorage.removeItem(MSGS_CACHE_KEY + '_' + chatId); } catch (e) {}
return { ok: true };
}
if (method === 'POST' && sub === '/update') {
if (body.name !== undefined) chat.name = String(body.name).trim() || chat.name;
if (body.bio !== undefined) chat.bio = String(body.bio).trim();
if (body.avatar !== undefined) chat.avatar = body.avatar;
await putDoc('chat__' + chatId, chat);
return { ok: true };
}
if (method === 'POST' && sub === '/members') {
const target = users.find(u => u.username === cleanUsername(body.username) || u.id === body.userId);
if (!target) throw new Error('Пользователь не найден');
if (!chat.members.includes(target.id)) {
chat.members.push(target.id);
await putDoc('chat__' + chatId, chat);
}
return { ok: true };
}
if (method === 'POST' && sub === '/role') {
const uid = body.userId;
const action = body.action;
chat.admins = chat.admins || [chat.ownerId];
if (action === 'admin' && !chat.admins.includes(uid)) chat.admins.push(uid);
if (action === 'unadmin' && uid !== chat.ownerId) chat.admins = chat.admins.filter(id => id !== uid);
if (action === 'kick' && uid !== chat.ownerId) {
chat.members = chat.members.filter(id => id !== uid);
chat.admins = chat.admins.filter(id => id !== uid);
}
await putDoc('chat__' + chatId, chat);
return { ok: true };
}
if (method === 'POST' && sub === '/messages') {
const admins = chat.admins || (chat.ownerId ? [chat.ownerId] : []);
if (chat.type === 'channel' && chat.ownerId !== me.id && !admins.includes(me.id)) {
throw new Error('Только администраторы могут публиковать посты в канале');
}
const ts = Date.now();
const mid = 'm_' + ts + '_' + Math.floor(Math.random() * 9999);
const safeText = String(body.text || '').slice(0, 4000);
const msg = normMsg({
id: mid,
mid: mid,
chatId,
from: me.username,
sender: chat.type === 'channel' ? chat.name : me.name,
senderId: me.id,
senderUsername: me.username,
senderName: chat.type === 'channel' ? chat.name : me.name,
color: me.color,
out: true,
ts,
kind: body.kind || 'text',
text: safeText,
data: body.data || null,
fileName: body.fileName || null,
fileSize: body.fileSize || null,
duration: body.duration || null,
replyTo: body.replyTo || null,
forwardedFrom: body.forwardedFrom || null,
status: 'read'
}, me.id, me.username);
await putDoc('msg__' + chatId + '_' + mid, msg);
const realStamp = msg.serverTs || ts;
chat.lastMsgPreview = {
id: mid,
mid: mid,
kind: msg.kind,
text: safeText.slice(0, 160),
from: me.username,
senderId: me.id,
sender: msg.sender,
ts: realStamp,
serverTs: realStamp,
time: msg.time
};
await putDoc('chat' + chatId, chat);
const cachedList = getCachedMsgs(chatId);
cachedList.push(msg);
saveMsgsCache(chatId, cachedList);
return { message: msg };
}
if (method === 'POST' && sub === '/read') {
chat.userState = chat.userState || {};
chat.userState[me.id] = Object.assign({}, chat.userState[me.id], { lastRead: Date.now() });
await putDoc('chat__' + chatId, chat);
return { ok: true };
}
if (method === 'POST' && sub === '/typing') {
await putDoc('typing__' + chatId + '__' + me.id, { userId: me.id, name: me.name, ts: Date.now() });
return { ok: true };
}
if (method === 'GET' && sub === '/typing') {
const filterStr = encodeURIComponent("(k~'typing__" + chatId + "__')");
const res = await fetch(COL_URL + '?perPage=20&sort=-updated&skipTotal=1&filter=' + filterStr + '&_t=' + Date.now());
if (!res.ok) return { typing: [] };
const json = await res.json();
const activeTypers = [];
for (const item of (json.items || [])) {
try {
const d = JSON.parse(item.v);
if (d && d.userId !== me.id && Date.now() - (d.ts || 0) < 3500) activeTypers.push({ name: d.name });
} catch (e) {}
}
return { typing: activeTypers };
}
if (method === 'GET' && sub === '/info') {
if (!chat.inviteCode && !chat.id.startsWith('c_saved_') && chat.type !== 'dm') {
chat.inviteCode = genInviteCode();
await putDoc('chat__' + chatId, chat);
}
const admins = chat.admins || (chat.ownerId ? [chat.ownerId] : []);
const members = (chat.members || [])
.map(id => users.find(u => u.id === id))
.filter(Boolean)
.map(u => ({
id: u.id,
name: u.name,
username: u.username,
avatar: u.avatar || null,
initials: u.initials,
color: u.color,
isOwner: u.id === chat.ownerId,
isAdmin: admins.includes(u.id),
online: Date.now() - (u.lastSeen || 0) < 45000
}));
const msgs = await fetchChatMessagesFast(chatId, me.id, me.username);
const media = msgs.filter(m => (m.kind === 'image' || m.kind === 'video') && m.data).map(m => ({ id: m.id, kind: m.kind, data: m.data }));
const files = msgs.filter(m => m.kind === 'file').map(m => ({ id: m.id, fileName: m.fileName, fileSize: m.fileSize }));
return { chat, members, media, files, isAdmin: chat.ownerId === me.id || admins.includes(me.id) };
}
if (method === 'POST' && (sub === '/pin' || sub === '/mute')) {
const field = sub === '/pin' ? 'pinned' : 'muted';
chat.userState = chat.userState || {};
const cur = chat.userState[me.id] || {};
cur[field] = !cur[field];
chat.userState[me.id] = cur;
await putDoc('chat__' + chatId, chat);
return { [field]: cur[field] };
}
}
return {};
}
return {
get token() { return token; },
setToken,
getCachedChats: () => {
try {
if (!token) return [];
const raw = localStorage.getItem(CHATS_CACHE_KEY + '_' + token);
return raw ? JSON.parse(raw).map(normChat) : [];
} catch (e) { return []; }
},
getCachedMessages: (chatId) => getCachedMsgs(chatId),
signup: (payload) => req('POST', '/auth/signup', payload),
login: (username, password) => req('POST', '/auth/login', { username, password }),
me: () => req('GET', '/me'),
deleteAccount: () => req('POST', '/me/delete'),
updateProfile: (patch) => req('POST', '/me/update', patch),
chats: async () => ({ chats: (await req('GET', '/chats')).chats.map(normChat) }),
createChat: async (payload) => ({ chat: normChat((await req('POST', '/chats', payload)).chat) }),
joinChat: async (chatId) => ({ chat: normChat((await req('POST', '/chats', { type: 'join', chatId })).chat) }),
joinByInvite: async (code) => ({ chat: normChat((await req('POST', '/chats', { type: 'join_invite', code })).chat) }),
resetInvite: (chatId) => req('POST', '/chats/' + chatId + '/reset-invite'),
updateChat: (chatId, patch) => req('POST', '/chats/' + chatId + '/update', patch),
deleteChat: (chatId, scope) => req('POST', '/chats/' + chatId + '/delete', { scope }),
addMember: (chatId, username) => req('POST', '/chats/' + chatId + '/members', { username }),
setMemberRole: (chatId, userId, action) => req('POST', '/chats/' + chatId + '/role', { userId, action }),
messages: async (id, after) => {
const d = await req('GET', '/chats/' + id + '/messages' + (after ? '?after=' + after : ''));
const myId = token;
const myUn = App.me && App.me.username;
const list = (d.messages || []).map(m => normMsg(m, myId, myUn));
return { messages: list, now: d.now };
},
send: async (id, msg) => ({ message: normMsg((await req('POST', '/chats/' + id + '/messages', msg)).message, token, App.me && App.me.username) }),
markRead: (id) => req('POST', '/chats/' + id + '/read'),
typing: (id) => req('POST', '/chats/' + id + '/typing'),
getTyping: (id) => req('GET', '/chats/' + id + '/typing'),
deleteMessage: (mid, scope) => req('POST', '/messages/' + mid + '/delete', { scope }),
userSearch: (q) => req('GET', '/users/search?q=' + encodeURIComponent(q)),
chatInfo: (id) => req('GET', '/chats/' + id + '/info'),
pin: (id) => req('POST', '/chats/' + id + '/pin'),
mute: (id) => req('POST', '/chats/' + id + '/mute')
};
})();
