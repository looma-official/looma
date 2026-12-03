/* ================= store.js — central state (Merge-Protected Messages) ================= */
'use strict';
window.App = window.App || {};

App.store = (() => {
  const state = {
    chats: [],
    messages: {},
    activeId: null,
    replyTo: null,
    filter: '',
    settings: {
      profileName: 'Looma User',
      notifications: true,
      sounds: true,
      enterToSend: true,
      accent: '#6c5ce7'
    }
  };

  function saveSettings() {
    try { localStorage.setItem('tgclone-settings', JSON.stringify(state.settings)); } catch (e) {}
  }

  function loadSettings() {
    try {
      const raw = localStorage.getItem('tgclone-settings');
      if (raw) Object.assign(state.settings, JSON.parse(raw));
    } catch (e) {}
  }

  const getChat = id => state.chats.find(c => c.id === id);

  function getMessages(id) {
    if (!state.messages[id] && App.api && App.api.getCachedMessages) {
      const cached = App.api.getCachedMessages(id);
      if (cached && cached.length) state.messages[id] = cached;
    }
    return state.messages[id] || [];
  }

  const findMessage = (chatId, mid) => getMessages(chatId).find(m => m.mid === mid);
  const lastMessage = chat => chat.lastMessage || null;

  function sortedChats() {
    const byRecency = (a, b) =>
      ((b.lastMessage && (b.lastMessage._serverTs || b.lastMessage.ts)) || 0) -
      ((a.lastMessage && (a.lastMessage._serverTs || a.lastMessage.ts)) || 0);
    const pinned = state.chats.filter(c => c.pinned).sort(byRecency);
    const rest = state.chats.filter(c => !c.pinned).sort(byRecency);
    return pinned.concat(rest);
  }

  async function loadChats() {
    const prevMap = {};
    state.chats.forEach(c => { prevMap[c.id] = c; });

    const d = await App.api.chats();
    const fresh = (d && d.chats) || [];

    fresh.forEach(c => {
      const old = prevMap[c.id];
      if (!c.lastMessage && old && old.lastMessage) {
        c.lastMessage = old.lastMessage;
      }
      if (c.lastMessage) {
        const list = getMessages(c.id);
        const lmId = c.lastMessage.mid || c.lastMessage.id;
        if (lmId && !list.some(m => (m.mid || m.id) === lmId)) {
          list.push(c.lastMessage);
          list.sort((a, b) => (a._serverTs || a.ts || 0) - (b._serverTs || b.ts || 0));
          state.messages[c.id] = list;
        }
      }
    });

    state.chats = fresh;
    return state.chats;
  }

  async function loadMessages(chatId) {
    const existing = getMessages(chatId);
    const d = await App.api.messages(chatId, 0);
    const fromServer = (d && d.messages) || [];

    const byId = new Map();
    fromServer.forEach(m => {
      const id = m.mid || m.id;
      if (id) byId.set(id, m);
    });

    /* Сохраняем в памяти свежеотправленные сообщения (< 60 сек), если сервер ещё не успел их вернуть */
    const now = Date.now();
    existing.forEach(m => {
      const id = m.mid || m.id;
      if (!id || byId.has(id)) return;
      const age = now - (m.ts || m._serverTs || 0);
      if (age >= 0 && age < 60000) {
        byId.set(id, m);
      }
    });

    const merged = Array.from(byId.values()).sort((a, b) => (a.ts || a._serverTs || 0) - (b.ts || b._serverTs || 0));
    state.messages[chatId] = merged;

    const c = getChat(chatId);
    if (c && merged.length) {
      c.lastMessage = merged[merged.length - 1];
    }
    return merged;
  }

  function mergeMessages(chatId, msgs) {
    const cache = getMessages(chatId);
    state.messages[chatId] = cache;
    const have = new Set(cache.map(m => m.mid || m.id));
    const fresh = msgs.filter(m => !have.has(m.mid || m.id));
    if (fresh.length) {
      cache.push(...fresh);
      cache.sort((a, b) => (a.ts || a._serverTs || 0) - (b.ts || b._serverTs || 0));
      const c = getChat(chatId);
      if (c) c.lastMessage = cache[cache.length - 1];
    }
    return fresh;
  }

  function touchLastMessage(chatId, m) {
    const chat = getChat(chatId);
    if (chat) {
      chat.lastMessage = {
        mid: m.mid,
        id: m.id || m.mid,
        from: m.from,
        senderId: m.senderId,
        kind: m.kind,
        text: m.text || '',
        sender: m.sender,
        fileName: m.fileName,
        ts: m.ts,
        _serverTs: m._serverTs || m.ts,
        time: m.time
      };
    }
  }

  async function sendMessage(chatId, payload) {
    const d = await App.api.send(chatId, payload);
    const cache = getMessages(chatId);
    state.messages[chatId] = cache;
    if (!cache.some(m => (m.mid || m.id) === (d.message.mid || d.message.id))) {
      cache.push(d.message);
      cache.sort((a, b) => (a.ts || a._serverTs || 0) - (b.ts || b._serverTs || 0));
    }
    touchLastMessage(chatId, d.message);
    return d.message;
  }

  async function deleteMessage(chatId, mid) {
    await App.api.deleteMessage(mid);
    const arr = getMessages(chatId);
    const i = arr.findIndex(m => (m.mid || m.id) === mid);
    if (i >= 0) arr.splice(i, 1);
  }

  function setActive(id) {
    state.activeId = id;
    state.replyTo = null;
  }

  function setReplyTo(q) { state.replyTo = q; }

  async function clearUnread(id) {
    const c = getChat(id);
    if (c) {
      c.unread = 0;
      c.unreadCount = 0;
    }
    try { await App.api.markRead(id); } catch (e) {}
  }

  async function togglePin(id) {
    const c = getChat(id);
    if (!c) return;
    try {
      const d = await App.api.pin(id);
      c.pinned = d.pinned;
    } catch (e) { App.utils.toast(e.message); }
  }

  async function toggleMute(id) {
    const c = getChat(id);
    if (!c) return;
    try {
      const d = await App.api.mute(id);
      c.muted = d.muted;
    } catch (e) { App.utils.toast(e.message); }
  }

  function updateSettings(patch) {
    Object.assign(state.settings, patch);
    saveSettings();
    document.documentElement.style.setProperty('--accent', state.settings.accent);
    document.documentElement.style.setProperty('--accent-dark', state.settings.accent);
  }

  loadSettings();
  document.documentElement.style.setProperty('--accent', state.settings.accent);

  return {
    state, getChat, getMessages, findMessage, lastMessage, sortedChats,
    init: loadChats, refreshChats: loadChats, load: loadChats,
    loadChats, loadMessages, mergeMessages, sendMessage, deleteMessage,
    setActive, clearUnread, togglePin, toggleMute, setReplyTo,
    updateSettings, saveSettings
  };
})();
