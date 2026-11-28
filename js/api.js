/* ================= js/api.js — Looma Complete Backend (Server Time Sort + Chunked Avatars + TG Search) ================= */
'use strict';
window.App = window.App || {};

App.api = (() => {
  const PB_URL = 'https://' + '45.15.126.220.sslip.io';
  const COL_URL = PB_URL + '/api/collections/looma_kv/records';
  const KEY = 'tg_token';
  let token = null;
  try { token = localStorage.getItem(KEY); } catch (e) {}

  async function sha256(str) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
    return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
  }

  const pad = n => String(n).padStart(2, '0');
  const COLORS = ['#7c4dff', '#00e5ff', '#00e676', '#ff5252', '#ffd740', '#e040fb', '#448aff'];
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
    const realTs = m._serverTs || m.ts;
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
      else localStorage.removeItem(KEY);
    } catch (e) {}
  }

  let _cache = null, _cacheTs = 0, _inFlight = null;
  const _chunkCache = {};

  async function hydrateChunks(keysNeeded) {
    const missing = keysNeeded.filter(k => !_chunkCache[k]);
    if (!missing.length) return;
    try {
      const res = await fetch(COL_URL + "?perPage=500&skipTotal=1&filter=(k~'chunk__')&_t=" + Date.now());
      if (!res.ok) return;
      const json = await res.json();
      const rawMap = {};
      (json.items || []).forEach(item => {
        const parts = item.k.split('__');
        const baseKey = parts.slice(1, -1).join('__');
        const idx = Number(parts.at(-1));
        rawMap[baseKey] = rawMap[baseKey] || [];
        rawMap[baseKey][idx] = item.v || '';
      });
      Object.keys(rawMap).forEach(bk => { _chunkCache[bk] = rawMap[bk].join(''); });
    } catch (e) {}
  }

  async function pullAll(force, withMedia) {
    if (!force && !withMedia && _cache && Date.now() - _cacheTs < 900) return _cache;
    if (_inFlight && !withMedia) return _inFlight;
    const run = (async () => {
      try {
        const res = await fetch(COL_URL + "?perPage=300&sort=-id&skipTotal=1&filter=(k!~'chunk__')&_t=" + Date.now());
        if (!res.ok) throw new Error('Сервер отвечает кодом: ' + res.status);
        const json = await res.json();
        const rawItems = json.items || [];

        const map = {};
        const chunkedKeys = [];
        rawItems.forEach(item => {
          if (!item.k || !item.v) return;
          try {
            const parsed = JSON.parse(item.v);
            // Единое серверное время (Москва) для точного хронологического порядка сообщений у всех
            parsed._serverTs = item.created ? Date.parse(item.created) : (parsed.ts || 0);
            if (parsed && parsed._chunked) {
              chunkedKeys.push(item.k);
              if (_chunkCache[item.k]) {
                if (parsed._chunkField === 'avatar') parsed.avatar = _chunkCache[item.k];
                else parsed.data = _chunkCache[item.k];
                delete parsed._chunked;
              }
            }
            map[item.k] = { recId: item.id, data: parsed };
          } catch (e) {}
        });

        const needKeys = withMedia
          ? chunkedKeys
          : chunkedKeys.filter(k => map[k] && map[k].data && map[k].data._chunkField === 'avatar');

        if (needKeys.length) {
          await hydrateChunks(needKeys);
          needKeys.forEach(k => {
            if (_chunkCache[k] && map[k]) {
              if (map[k].data._chunkField === 'avatar') map[k].data.avatar = _chunkCache[k];
              else map[k].data.data = _chunkCache[k];
              delete map[k].data._chunked;
            }
          });
        }

        _cache = map;
        _cacheTs = Date.now();
        return map;
      } finally {
        _inFlight = null;
      }
    })();
    if (!withMedia) _inFlight = run;
    return run;
  }

  async function saveChunkedField(docKey, copy, fieldName) {
    const fullData = copy[fieldName];
    if (!fullData || typeof fullData !== 'string' || fullData.length <= 4200) return;
    _chunkCache[docKey] = fullData;
    const step = 4200;
    const total = Math.ceil(fullData.length / step);
    for (let i = 0; i < total; i++) {
      const partStr = fullData.slice(i * step, (i + 1) * step);
      const cRes = await fetch(COL_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ k: 'chunk__' + docKey + '__' + i, v: partStr })
      });
      if (!cRes.ok) throw new Error('Ошибка загрузки файла: ' + cRes.status);
    }
    copy[fieldName] = '';
    copy._chunked = total;
    copy._chunkField = fieldName;
  }

  async function putDoc(docKey, obj) {
    if (!_cache) _cache = {};
    const copy = Object.assign({}, obj);

    await saveChunkedField(docKey, copy, 'data');
    await saveChunkedField(docKey, copy, 'avatar');

    const existing = _cache[docKey];
    const payload = JSON.stringify({ k: docKey, v: JSON.stringify(copy) });
    if (existing && existing.recId) {
      const res = await fetch(COL_URL + '/' + existing.recId, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: payload
      });
      if (!res.ok) throw new Error('Ошибка обновления: ' + res.status);
      const saved = await res.json();
      obj._serverTs = saved.created ? Date.parse(saved.created) : Date.now();
      _cache[docKey] = { recId: saved.id, data: obj };
    } else {
      const res = await fetch(COL_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload
      });
      if (!res.ok) throw new Error('Ошибка сохранения: ' + res.status);
      const saved = await res.json();
      obj._serverTs = saved.created ? Date.parse(saved.created) : Date.now();
      _cache[docKey] = { recId: saved.id, data: obj };
    }
    return obj;
  }

  async function delDoc(docKey) {
    const map = await pullAll(false, false);
    const existing = map[docKey];
    if (existing && existing.recId) {
      await fetch(COL_URL + '/' + existing.recId, { method: 'DELETE' }).catch(() => {});
      delete map[docKey];
    }
  }

  async function getUsers() {
    const map = await pullAll(false, false);
    return Object.entries(map).filter(([k]) => k.startsWith('user__')).map(([, v]) => enrichUser(v.data));
  }

  async function getChats() {
    const map = await pullAll(false, false);
    return Object.entries(map).filter(([k]) => k.startsWith('chat__')).map(([, v]) => v.data);
  }

  async function getChatMsgs(chatId, myId, myUsername) {
    const map = await pullAll(false, false);
    return Object.entries(map)
      .filter(([k]) => k.startsWith('msg__' + chatId + '__'))
      .map(([, v]) => normMsg(Object.assign({}, v.data), myId, myUsername))
      .filter(m => !m.deleted && !(m.hiddenFor && m.hiddenFor.includes(myId)))
      .sort((a, b) => (a._serverTs || a.ts || 0) - (b._serverTs || b.ts || 0));
  }

  function requireMe(users) {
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
    const lastMsg = msgs.length ? msgs[msgs.length - 1] : null;
    const lastRead = uState.lastRead || 0;
    const unreadCount = msgs.filter(m => m.senderId !== meId && (m._serverTs || m.ts || 0) > lastRead).length;
    const isSaved = chat.id.startsWith('c_saved_');

    let title = isSaved ? 'Избранное' : (chat.name || chat.title || 'Чат');
    let initials = isSaved ? '★' : title.slice(0, 2).toUpperCase();
    let color = isSaved ? '#448aff' : getColor(chat.id);
    let avatar = chat.avatar || null;
    let online = false;
    let subtitle = isSaved
      ? 'Личные заметки и файлы'
      : (chat.type === 'channel'
        ? ((chat.members || []).length + ' подписч.')
        : ((chat.members || []).length + ' участн.'));

if (chat.type === 'dm') {
const otherId = (chat.members || []).find(id => id !== meId) || meId;
const other = users.find(u => u.id === otherId) || { name: 'Пользователь', username: 'user' };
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
