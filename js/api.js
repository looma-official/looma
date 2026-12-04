/**
 * Looma — API & PocketBase Realtime Sync Layer
 * Collection: looma_kv (key-value store on PocketBase)
 */

(function () {
  'use strict';

  const DEFAULT_PB_URL = 'https://sslip.io';
  const COLLECTION = 'looma_kv';
  const STORAGE_KEY_PB_URL = 'looma_pb_url';
  const STORAGE_KEY_CACHE_PREFIX = 'looma_cache_';

  function getBaseUrl() {
    const saved = localStorage.getItem(STORAGE_KEY_PB_URL);
    const raw = (saved || window.LOOMA_PB_URL || DEFAULT_PB_URL).trim();
    return raw.replace(/\/+$/, '');
  }

  function recordsEndpoint() {
    return `${getBaseUrl()}/api/collections/${COLLECTION}/records`;
  }

  function realtimeEndpoint() {
    return `${getBaseUrl()}/api/realtime`;
  }

  // In-memory state & caches
  const memoryCache = new Map();
  const chatListeners = new Set();
  const globalListeners = new Set();

  let activeChatId = null;
  let sseSource = null;
  let sseClientId = null;
  let sseReconnectTimer = null;
  let fallbackPollTimer = null;
  let isFetchingChat = false;

  /**
   * Safe JSON parse helper
   */
  function safeParse(val, fallback = null) {
    if (val === null || val === undefined) return fallback;
    if (typeof val === 'object') return val;
    try {
      return JSON.parse(val);
    } catch (_) {
      return fallback;
    }
  }

  /**
   * Load cached data from localStorage
   */
  function readLocalCache(key, fallback = null) {
    if (memoryCache.has(key)) {
      return memoryCache.get(key);
    }
    try {
      const raw = localStorage.getItem(STORAGE_KEY_CACHE_PREFIX + key);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      memoryCache.set(key, parsed);
      return parsed;
    } catch (_) {
      return fallback;
    }
  }

  /**
   * Persist data to memory and localStorage
   */
  function writeLocalCache(key, value) {
    memoryCache.set(key, value);
    try {
      localStorage.setItem(STORAGE_KEY_CACHE_PREFIX + key, JSON.stringify(value));
    } catch (err) {
      console.warn('[LoomaAPI] LocalStorage quota warning:', err);
    }
  }

  /**
   * Low-level fetch wrapper with timeout
   */
  async function pbFetch(url, options = {}, timeoutMs = 10000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const headers = Object.assign(
        { 'Content-Type': 'application/json' },
        options.headers || {}
      );
      const res = await fetch(url, Object.assign({}, options, {
        headers,
        signal: controller.signal
      }));
      if (!res.ok) {
        const text = await res.text().catch(() => '');
        throw new Error(`HTTP ${res.status}: ${text}`);
      }
      if (res.status === 204) return null;
      return await res.json();
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * Normalize message object structure
   */
  function normalizeMessage(rawMsg, recordMeta = null) {
    if (!rawMsg || typeof rawMsg !== 'object') return null;
    const msg = Object.assign({}, rawMsg);
    if (!msg.id && recordMeta && recordMeta.id) {
      msg.id = recordMeta.id;
    }
    if (!msg.created && recordMeta && recordMeta.created) {
      msg.created = recordMeta.created;
    }
    if (!msg.timestamp) {
      const parsedTime = msg.created ? Date.parse(msg.created) : NaN;
      msg.timestamp = Number.isFinite(parsedTime) ? parsedTime : Date.now();
    }
    if (!msg.id) return null;
    return msg;
  }

  /**
   * Extract timestamp for reliable chronological sorting
   */
  function getMessageTime(msg) {
    if (!msg) return 0;
    if (typeof msg.timestamp === 'number' && Number.isFinite(msg.timestamp)) {
      return msg.timestamp;
    }
    if (msg.created) {
      const t = Date.parse(msg.created);
      if (Number.isFinite(t)) return t;
    }
    if (msg.time && typeof msg.time === 'number') {
      return msg.time;
    }
    return 0;
  }

  /**
   * Non-destructive merge of message arrays.
   * Never drops existing messages unless explicitly marked with deleted === true.
   */
  function mergeMessages(existingList, incomingList) {
    const map = new Map();

    if (Array.isArray(existingList)) {
      for (const item of existingList) {
        const norm = normalizeMessage(item);
        if (norm && norm.deleted !== true) {
          map.set(norm.id, norm);
        }
      }
    }

    if (Array.isArray(incomingList)) {
      for (const item of incomingList) {
        const norm = normalizeMessage(item);
        if (!norm) continue;

        if (norm.deleted === true) {
          map.delete(norm.id);
          continue;
        }

        const prev = map.get(norm.id);
        if (!prev) {
          map.set(norm.id, norm);
        } else {
          // Preserve earlier stable timestamp if incoming lacks one, merge updated fields
          const merged = Object.assign({}, prev, norm);
          if (prev.timestamp && !norm.timestamp) {
            merged.timestamp = prev.timestamp;
          }
          // Avoid overwriting rich media/text with empty fields on partial updates
          if (prev.text && !norm.text && norm.text !== '') {
            merged.text = prev.text;
          }
          map.set(norm.id, merged);
        }
      }
    }

    const result = Array.from(map.values());
    result.sort((a, b) => {
      const diff = getMessageTime(a) - getMessageTime(b);
      if (diff !== 0) return diff;
      return String(a.id).localeCompare(String(b.id));
    });

    return result;
  }

  /**
   * Get single KV record by key
   */
  async function getKV(key, fallback = null) {
    try {
      const filter = encodeURIComponent(`key="${key}"`);
      const url = `${recordsEndpoint()}?filter=${filter}&perPage=1`;
      const data = await pbFetch(url, { method: 'GET' });
      const items = (data && Array.isArray(data.items)) ? data.items : [];
      if (items.length === 0) {
        return readLocalCache(key, fallback);
      }
      const record = items[0];
      const val = safeParse(record.value, record.value);
      writeLocalCache(key, val);
      return val;
    } catch (err) {
      console.warn(`[LoomaAPI] getKV(${key}) fallback to cache:`, err.message);
      return readLocalCache(key, fallback);
    }
  }

  /**
   * Upsert single KV record by key
   */
  async function setKV(key, value) {
    writeLocalCache(key, value);
    const payloadValue = typeof value === 'string' ? value : JSON.stringify(value);

    try {
      const filter = encodeURIComponent(`key="${key}"`);
      const findUrl = `${recordsEndpoint()}?filter=${filter}&perPage=1`;
      const existingData = await pbFetch(findUrl, { method: 'GET' });
      const existing = (existingData && existingData.items && existingData.items[0]) || null;

      if (existing && existing.id) {
        const updateUrl = `${recordsEndpoint()}/${existing.id}`;
        return await pbFetch(updateUrl, {
          method: 'PATCH',
          body: JSON.stringify({
            key,
            value: payloadValue
          })
        });
      } else {
        return await pbFetch(recordsEndpoint(), {
          method: 'POST',
          body: JSON.stringify({
            key,
            value: payloadValue
          })
        });
      }
    } catch (err) {
      console.error(`[LoomaAPI] setKV(${key}) failed:`, err);
      throw err;
    }
  }

  /**
   * Delete KV record by key
   */
  async function deleteKV(key) {
    memoryCache.delete(key);
    try {
      localStorage.removeItem(STORAGE_KEY_CACHE_PREFIX + key);
    } catch (_) {}

    try {
      const filter = encodeURIComponent(`key="${key}"`);
      const findUrl = `${recordsEndpoint()}?filter=${filter}&perPage=10`;
      const existingData = await pbFetch(findUrl, { method: 'GET' });
      const items = (existingData && existingData.items) || [];
      for (const item of items) {
        await pbFetch(`${recordsEndpoint()}/${item.id}`, { method: 'DELETE' });
      }
    } catch (err) {
      console.warn(`[LoomaAPI] deleteKV(${key}) warning:`, err.message);
    }
  }

  /**
   * Fetch all messages for a chat reliably without losing cached history
   */
  async function fetchChatMessagesFast(chatId) {
    if (!chatId) return [];

    const cacheKey = `chat_history_${chatId}`;
    const cachedMessages = readLocalCache(cacheKey, []);
    const prefix = `chat_msg_${chatId}_`;
    const filter = encodeURIComponent(`key ~ "${prefix}"`);

    let items = [];
    try {
      // Primary request: high perPage limit with newest-first sort
      const url = `${recordsEndpoint()}?filter=${filter}&sort=-created&perPage=500`;
      const data = await pbFetch(url, { method: 'GET' }, 12000);
      items = (data && Array.isArray(data.items)) ? data.items : [];

      // Fallback if sort=-created returned empty unexpectedly while cache exists
      if (items.length === 0 && cachedMessages.length > 0) {
        const fallbackUrl = `${recordsEndpoint()}?filter=${filter}&perPage=500`;
        const fallbackData = await pbFetch(fallbackUrl, { method: 'GET' }, 12000);
        items = (fallbackData && Array.isArray(fallbackData.items)) ? fallbackData.items : [];
      }
    } catch (err) {
      console.warn(`[LoomaAPI] fetchChatMessagesFast(${chatId}) network issue, keeping cache:`, err.message);
      return cachedMessages;
    }

    const incoming = [];
    for (const rec of items) {
      const parsed = safeParse(rec.value, null);
      if (parsed && typeof parsed === 'object') {
        const norm = normalizeMessage(parsed, rec);
        if (norm) incoming.push(norm);
      }
    }

    // Also check legacy single-blob message array if present
    if (incoming.length === 0) {
      const legacyBlob = await getKV(`messages_${chatId}`, null);
      if (Array.isArray(legacyBlob)) {
        for (const m of legacyBlob) {
          const norm = normalizeMessage(m);
          if (norm) incoming.push(norm);
        }
      }
    }

    const merged = mergeMessages(cachedMessages, incoming);
writeLocalCache(cacheKey, merged);
return merged;
}
/**
• Save or update a single message in PocketBase and local cache
*/
async function sendChatMessage(chatId, messageObj) {
if (!chatId || !messageObj) return null;
const msg = normalizeMessage(Object.assign({
id: msg_${Date.now()}_${Math.random().toString(36).slice(2, 8)},
chatId,
timestamp: Date.now(),
created: new Date().toISOString()
}, messageObj));
const cacheKey = chat_history_${chatId};
const existing = readLocalCache(cacheKey, []);
const updatedList = mergeMessages(existing, [msg]);
writeLocalCache(cacheKey, updatedList);
notifyChatUpdated(chatId, updatedList, msg);
const recordKey = chat_msg_${chatId}_${msg.id};
await setKV(recordKey, msg);
return msg;
}
/**
• Edit an existing message without removing it
*/
async function updateChatMessage(chatId, messageId, patch) {
if (!chatId || !messageId) return null;
const cacheKey = chat_history_${chatId};
const existing = readLocalCache(cacheKey, []);
const target = existing.find((m) => m.id === messageId) || { id: messageId, chatId };
const updatedMsg = normalizeMessage(Object.assign({}, target, patch, {
edited: true,
updatedAt: Date.now()
}));
const updatedList = mergeMessages(existing, [updatedMsg]);
writeLocalCache(cacheKey, updatedList);
notifyChatUpdated(chatId, updatedList, updatedMsg);
const recordKey = chat_msg_${chatId}_${messageId};
await setKV(recordKey, updatedMsg);
return updatedMsg;
}
/**
• Explicitly mark a message as deleted (the ONLY way a message is removed)
*/
async function deleteChatMessage(chatId, messageId) {
if (!chatId || !messageId) return;
const cacheKey = chat_history_${chatId};
const existing = readLocalCache(cacheKey, []);
const tombStone = {
id: messageId,
chatId,
deleted: true,
deletedAt: Date.now()
};
const updatedList = mergeMessages(existing, [tombStone]);
writeLocalCache(cacheKey, updatedList);
notifyChatUpdated(chatId, updatedList, tombStone);
const recordKey = chat_msg_${chatId}_${messageId};
await setKV(recordKey, tombStone);
}
/**
• Notify UI subscribers when chat messages change
*/
function notifyChatUpdated(chatId, messages, changedMessage = null) {
for (const cb of chatListeners) {
try {
cb({ chatId, messages, changedMessage });
} catch (err) {
console.error('[LoomaAPI] chatListener error:', err);
}
}
try {
window.dispatchEvent(new CustomEvent('looma:messages-updated', {
detail: { chatId, messages, changedMessage }
}));
} catch (_) {}
}
/**
• Handle incoming PocketBase Realtime SSE record event
*/
function handleRealtimeRecordEvent(payload) {
if (!payload || !payload.record) return;
const { action, record } = payload;
for (const cb of globalListeners) {
try {
cb(payload);
} catch (_) {}
}
const key = record.key || '';
if (!key.startsWith('chat_msg_')) return;
// Key format: chat_msg_
const withoutPrefix = key.slice('chat_msg'.length);
const parsedVal = safeParse(record.value, null);
const chatId = (parsedVal && parsedVal.chatId) || withoutPrefix.split('_')[0];
if (!chatId) return;
const cacheKey = chat_history_${chatId};
const existing = readLocalCache(cacheKey, []);
if (action === 'delete') {
// Only remove if server record explicitly had deleted === true or was hard-deleted via deleteKV
const msgId = withoutPrefix.slice(chatId.length + 1);
if (msgId) {
const updatedList = mergeMessages(existing, [{ id: msgId, deleted: true }]);
writeLocalCache(cacheKey, updatedList);
notifyChatUpdated(chatId, updatedList, { id: msgId, deleted: true });
}
return;
}
if (parsedVal && typeof parsedVal === 'object') {
const norm = normalizeMessage(parsedVal, record);
if (!norm) return;
const updatedList = mergeMessages(existing, [norm]);
writeLocalCache(cacheKey, updatedList);
notifyChatUpdated(chatId, updatedList, norm);
}
}
/**
• Register SSE clientId with PocketBase subscriptions API
*/
async function submitSSESubscriptions(clientId) {
if (!clientId) return;
try {
await pbFetch(realtimeEndpoint(), {
method: 'POST',
body: JSON.stringify({
clientId,
subscriptions: [COLLECTION, ${COLLECTION}/*]
})
}, 8000);
} catch (err) {
console.warn('[LoomaAPI] SSE subscription registration failed:', err.message);
}
}
/**
• Establish persistent EventSource connection to PocketBase /api/realtime
*/
function connectRealtimeSSE() {
if (sseSource) {
try {
sseSource.close();
} catch (_) {}
sseSource = null;
}
if (sseReconnectTimer) {
clearTimeout(sseReconnectTimer);
sseReconnectTimer = null;
}
try {
const es = new EventSource(realtimeEndpoint());
sseSource = es;
es.addEventListener('PB_CONNECT', (event) => {
const data = safeParse(event.data, {});
sseClientId = data.clientId || event.lastEventId || null;
if (sseClientId) {
submitSSESubscriptions(sseClientId);
}
});
const onCollectionEvent = (event) => {
const data = safeParse(event.data, null);
if (data) {
handleRealtimeRecordEvent(data);
}
};
es.addEventListener(COLLECTION, onCollectionEvent);
es.addEventListener(${COLLECTION}/*, onCollectionEvent);
es.onmessage = (event) => {
const data = safeParse(event.data, null);
if (data && data.record) {
handleRealtimeRecordEvent(data);
}
};
es.onerror = () => {
if (sseSource) {
try {
sseSource.close();
} catch (_) {}
sseSource = null;
}
sseClientId = null;
if (!sseReconnectTimer) {
sseReconnectTimer = setTimeout(() => {
sseReconnectTimer = null;
connectRealtimeSSE();
}, 3000);
}
};
} catch (err) {
console.warn('[LoomaAPI] EventSource init error:', err.message);
}
}
/**
• Start lightweight safety polling for the currently open chat
*/
function startActiveChatSync(chatId) {
activeChatId = chatId || null;
if (!sseSource) {
connectRealtimeSSE();
}
if (fallbackPollTimer) {
clearInterval(fallbackPollTimer);
fallbackPollTimer = null;
}
if (!activeChatId) return;
fallbackPollTimer = setInterval(async () => {
if (!activeChatId || isFetchingChat) return;
if (document.hidden) return;
isFetchingChat = true;
try {
const targetChatId = activeChatId;
const cacheKey = chat_history_${targetChatId};
const prevList = readLocalCache(cacheKey, []);
const updatedList = await fetchChatMessagesFast(targetChatId);
if (updatedList.length !== prevList.length) {
notifyChatUpdated(targetChatId, updatedList, null);
} else if (updatedList.length > 0 && prevList.length > 0) {
const lastNew = updatedList[updatedList.length - 1];
const lastOld = prevList[prevList.length - 1];
if (lastNew.id !== lastOld.id || lastNew.updatedAt !== lastOld.updatedAt) {
notifyChatUpdated(targetChatId, updatedList, lastNew);
}
}
} catch (_) {
// Silent retry on next tick
} finally {
isFetchingChat = false;
}
}, 2500);
}
function stopActiveChatSync() {
activeChatId = null;
if (fallbackPollTimer) {
clearInterval(fallbackPollTimer);
fallbackPollTimer = null;
}
}
function subscribeChat(callback) {
if (typeof callback === 'function') {
chatListeners.add(callback);
return () => chatListeners.delete(callback);
}
return () => {};
}
function subscribeRealtime(callback) {
if (typeof callback === 'function') {
globalListeners.add(callback);
return () => globalListeners.delete(callback);
}
return () => {};
}
// Auto-start SSE connection when page loads
if (typeof window !== 'undefined') {
connectRealtimeSSE();
document.addEventListener('visibilitychange', () => {
if (!document.hidden) {
if (!sseSource || sseSource.readyState === EventSource.CLOSED) {
connectRealtimeSSE();
}
if (activeChatId) {
fetchChatMessagesFast(activeChatId).then((msgs) => {
notifyChatUpdated(activeChatId, msgs, null);
});
}
}
});
}
// Public API export (compatible with both window.LoomaAPI and window.API)
const LoomaAPI = {
getBaseUrl,
getKV,
setKV,
deleteKV,
mergeMessages,
fetchChatMessagesFast,
sendChatMessage,
updateChatMessage,
deleteChatMessage,
startActiveChatSync,
stopActiveChatSync,
subscribeChat,
subscribeRealtime,
connectRealtimeSSE,
getCachedMessages: (chatId) => readLocalCache(chat_history_${chatId}, [])
};
window.LoomaAPI = LoomaAPI;
window.API = Object.assign(window.API || {}, LoomaAPI);
})();
