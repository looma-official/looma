'use strict';
window.App = window.App || {};

(() => {
  const { $, icon, initials } = App.utils;

  App.applyAccent = function (hex) {
    if (!hex) return;
    document.documentElement.style.setProperty('--accent', hex);
    try { localStorage.setItem('looma_accent', hex); } catch (e) {}
  };

  App.applyLang = function () {
    const en = localStorage.getItem('looma_lang') === 'en';
    const sb = $('search') || $('searchBox') || document.querySelector('#sidebar input');
    if (sb) sb.placeholder = en ? 'Search by @username or phone' : 'Поиск по @username или телефону';
    const wt = $('welcomeText') || document.querySelector('#welcome p');
    if (wt) wt.textContent = en ? 'Select a chat to start messaging in Looma' : 'Выберите чат, чтобы начать общение в Looma';
  };

  try {
    const savedAcc = localStorage.getItem('looma_accent');
    if (savedAcc) App.applyAccent(savedAcc);
  } catch (e) {}

  /* Звук входящих уведомлений (мягкий двухтоновый сигнал Looma) */
  let audioCtx = null;
  function unlockAudio() {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!audioCtx) audioCtx = new AC();
      if (audioCtx.state === 'suspended') audioCtx.resume();
    } catch (e) {}
  }
  document.addEventListener('pointerdown', unlockAudio, { passive: true });
  document.addEventListener('keydown', unlockAudio, { passive: true });

  App.playNotifSound = function () {
    try {
      const st = (App.store && App.store.state && App.store.state.settings) || {};
      if (st.sounds === false) return;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!audioCtx) audioCtx = new AC();
      if (audioCtx.state === 'suspended') audioCtx.resume();

      const now = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(660, now);
      osc.frequency.setValueAtTime(880, now + 0.08);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.16, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + 0.26);
    } catch (e) {}
  };

  /* Учёт прочитанных сообщений по чатам и всплывающее уведомление */
  const READ_MAP_KEY = 'looma_read_map';
  const LAST_MSG_KEY = 'looma_last_msg_map';
  let readMap = {};
  let lastKnownMsgMap = {};
  try { readMap = JSON.parse(localStorage.getItem(READ_MAP_KEY) || '{}') || {}; } catch (e) { readMap = {}; }
  try { lastKnownMsgMap = JSON.parse(localStorage.getItem(LAST_MSG_KEY) || '{}') || {}; } catch (e) { lastKnownMsgMap = {}; }
  const seenMsgIds = new Set();
  let firstSyncDone = false;

  App.markChatReadLocal = function (chatId) {
    if (!chatId) return;
    readMap[chatId] = Date.now();
    try { localStorage.setItem(READ_MAP_KEY, JSON.stringify(readMap)); } catch (e) {}
  };

  function showIncomingBanner(chat, lm) {
    const old = document.getElementById('lmNotifBanner');
    if (old) old.remove();

    const banner = document.createElement('div');
    banner.id = 'lmNotifBanner';
    banner.style.cssText = 'position:fixed;top:14px;right:16px;z-index:999997;max-width:320px;width:calc(100vw - 32px);background:var(--panel,#161926);border:1px solid var(--accent,#6c5ce7);border-radius:16px;padding:10px 14px;box-shadow:0 16px 40px rgba(0,0,0,0.55);display:flex;align-items:center;gap:11px;cursor:pointer;transform:translateY(-20px);opacity:0;transition:transform 0.25s cubic-bezier(0.2,0.8,0.2,1), opacity 0.22s ease;';

    const ava = document.createElement('div');
    ava.style.cssText = 'width:40px;height:40px;border-radius:50%;flex-shrink:0;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:14px;color:#fff;' +
      (chat.avatar ? ('background-image:url(' + chat.avatar + ');background-size:cover;background-position:center;color:transparent;') : ('background:' + (chat.color || '#6c5ce7') + ';'));
    ava.textContent = initials(chat.name || 'L');

    const col = document.createElement('div');
    col.style.cssText = 'flex:1;min-width:0;display:flex;flex-direction:column;gap:2px;';

    const top = document.createElement('div');
    top.style.cssText = 'font-size:13.5px;font-weight:700;color:var(--text,#fff);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;';
    top.textContent = chat.name || 'Новое сообщение';

    const sub = document.createElement('div');
    sub.style.cssText = 'font-size:12.5px;color:var(--grey,#9ca3af);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;';
    const preview = lm.kind === 'text' ? (lm.text || '') : ({ image: '📷 Фото', video: '🎬 Видео', file: '📎 Файл', voice: '🎤 Голосовое', sticker: lm.text || 'Стикер' }[lm.kind] || 'Сообщение');
    sub.textContent = preview;

    col.append(top, sub);
    banner.append(ava, col);
    document.body.appendChild(banner);

    requestAnimationFrame(() => {
      banner.style.transform = 'translateY(0)';
      banner.style.opacity = '1';
    });

    const hide = () => {
      banner.style.transform = 'translateY(-20px)';
      banner.style.opacity = '0';
      setTimeout(() => banner.remove(), 240);
    };

    const t = setTimeout(hide, 3800);
    banner.onclick = () => {
      clearTimeout(t);
      hide();
      if (App.components.chatview) App.components.chatview.open(chat.id);
    };
  }

  /* Подстройка высоты под клавиатуру на телефоне */
  function setupMobileViewport() {
    if (!window.visualViewport) return;
    const syncVp = () => {
      const h = window.visualViewport.height;
      document.documentElement.style.height = h + 'px';
      document.body.style.height = h + 'px';
      const pane = $('chatpane');
      if (pane && window.innerWidth <= 768) {
        pane.style.height = h + 'px';
        pane.style.top = window.visualViewport.offsetTop + 'px';
      }
      const msgs = $('messages');
      if (msgs && document.activeElement && document.activeElement.id === 'msgInput') {
        msgs.scrollTop = msgs.scrollHeight;
      }
    };
    window.visualViewport.addEventListener('resize', syncVp);
    window.visualViewport.addEventListener('scroll', syncVp);
  }
  setupMobileViewport();

  let booted = false;
  let globalPoll = null;

  function triggerNewChatModal() {
    const back = $('modalback');
    if (back) back.style.cssText = '';
    if (App.components.newchat) {
      if (typeof App.components.newchat.open === 'function') App.components.newchat.open();
      else if (typeof App.components.newchat.show === 'function') App.components.newchat.show();
    }
  }

  function openBuiltInDrawer() {
    let back = document.getElementById('lmDrawerBack');
    if (back) back.remove();

    const en = localStorage.getItem('looma_lang') === 'en';
    const isLight = document.documentElement.getAttribute('data-theme') === 'light';
    const bg = isLight ? '#ffffff' : '#161926';
    const fg = isLight ? '#111827' : '#ffffff';
    const me = App.me || {};
    const name = me.name || 'Пользователь';
    const uname = me.username ? ('@' + me.username) : '@user';
    const avaStyle = me.avatar
      ? 'background-image:url(' + me.avatar + ');background-size:cover;background-position:center;color:transparent;'
      : 'background:linear-gradient(135deg,#10b981,#6c5ce7);color:#fff;';

    back = document.createElement('div');
    back.id = 'lmDrawerBack';
    back.style.cssText = 'position:fixed;inset:0;z-index:99990;background:rgba(0,0,0,0);backdrop-filter:blur(0px);display:flex;transition:background 0.28s ease, backdrop-filter 0.28s ease;';

    const panel = document.createElement('div');
    panel.style.cssText = 'width:285px;max-width:82vw;height:100%;background:' + bg + ';border-right:1px solid rgba(128,128,128,0.14);padding:22px 16px;box-sizing:border-box;display:flex;flex-direction:column;gap:16px;color:' + fg + ';transform:translateX(-100%);transition:transform 0.3s cubic-bezier(0.22,1,0.36,1);box-shadow:16px 0 44px rgba(0,0,0,0.45);';

    panel.innerHTML =
      '<div style="display:flex;align-items:center;gap:12px;padding-bottom:14px;border-bottom:1px solid rgba(128,128,128,0.14);">' +
        '<div class="avatar a50" style="width:52px;height:52px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:18px;flex-shrink:0;' + avaStyle + '">' + initials(name) + '</div>' +
        '<div style="min-width:0;flex:1;">' +
          '<div style="font-weight:700;font-size:15.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + name + '</div>' +
          '<div style="font-size:13px;color:var(--accent,#6c5ce7);font-weight:600;">' + uname + '</div>' +
        '</div>' +
      '</div>' +
      '<div style="display:flex;flex-direction:column;gap:6px;">' +
        '<button type="button" id="drNewGrp" class="lm-dr-btn" style="display:flex;align-items:center;gap:12px;width:100%;padding:10px 12px;border:none;border-radius:12px;background:transparent;color:inherit;font-size:14px;font-weight:600;cursor:pointer;text-align:left;opacity:0;transform:translateX(-14px);transition:transform 0.28s cubic-bezier(0.22,1,0.36,1) 0.05s, opacity 0.25s ease 0.05s, background 0.15s ease;">' +
          '<span style="width:32px;height:32px;border-radius:9px;background:rgba(124,77,255,0.18);color:var(--accent,#8b5cf6);display:flex;align-items:center;justify-content:center;flex-shrink:0;">' + icon('edit', 'sm') + '</span>' +
          '<span>' + (en ? 'New Group / Channel' : 'Создать группу / канал') + '</span>' +
        '</button>' +
'' +
'' + icon('pin', 'sm') + '' +
'' + (en ? 'Saved Messages' : 'Избранное') + '' +
'' +
'' +
'' + icon('settings', 'sm') + '' +
'' + (en ? 'Settings' : 'Настройки') + '' +
'' +
'';
back.appendChild(panel);
document.body.appendChild(back);
requestAnimationFrame(() => {
back.style.background = 'rgba(0,0,0,0.55)';
back.style.backdropFilter = 'blur(5px)';
panel.style.transform = 'translateX(0)';
panel.querySelectorAll('.lm-dr-btn').forEach(b => {
b.style.opacity = '1';
b.style.transform = 'translateX(0)';
});
});
const closeDr = () => {
back.style.background = 'rgba(0,0,0,0)';
back.style.backdropFilter = 'blur(0px)';
panel.style.transform = 'translateX(-100%)';
setTimeout(() => back.remove(), 280);
};
back.onclick = e => { if (e.target === back) closeDr(); };
panel.querySelectorAll('.lm-dr-btn').forEach(b => {
b.onmouseenter = () => { b.style.background = isLight ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.07)'; };
b.onmouseleave = () => { b.style.background = 'transparent'; };
});
panel.querySelector('#drNewGrp').onclick = () => { closeDr(); setTimeout(triggerNewChatModal, 120); };
panel.querySelector('#drSaved').onclick = () => {
closeDr();
const savedId = 'c_saved_' + (App.me && App.me.id);
if (App.components.chatview) App.components.chatview.open(savedId);
};
panel.querySelector('#drSettings').onclick = () => { closeDr(); App.components.settings && App.components.settings.open(); };
}
function wireShell() {
const menuBtn = $('menuBtn') || $('bMenu');
if (menuBtn) {
menuBtn.innerHTML = icon('menu');
menuBtn.onclick = openBuiltInDrawer;
}
const newBtn = $('newChatBtn') || $('bNew');
if (newBtn) {
newBtn.innerHTML = icon('edit');
newBtn.onclick = triggerNewChatModal;
}
const sIco = $('sIcon');
if (sIco) sIco.innerHTML = icon('search');
const ball = $('welcome') && $('welcome').querySelector('.ball');
if (ball) ball.innerHTML = icon('logo', 'lg');
const sBox = $('search') || $('searchBox') || document.querySelector('#sidebar input');
if (sBox) {
sBox.oninput = e => App.components.chatlist && App.components.chatlist.render(e.target.value);
}
App.applyLang();
}
async function syncChatsNow() {
if (App.store && typeof App.store.init === 'function') {
await App.store.init();
} else if (App.store && typeof App.store.refreshChats === 'function') {
await App.store.refreshChats();
} else if (App.store && typeof App.store.load === 'function') {
await App.store.load();
} else if (App.api && typeof App.api.chats === 'function') {
const d = await App.api.chats();
if (App.store && App.store.state) App.store.state.chats = (d && d.chats) || [];
}
const myId = App.me && App.me.id;
const myUn = App.me && App.me.username;
const activeId = App.store && App.store.state && App.store.state.activeId;
const chats = (App.store && App.store.state && App.store.state.chats) || [];
const notifOn = !App.store || !App.store.state || !App.store.state.settings || App.store.state.settings.notifications !== false;
let ringChat = null;
let ringMsg = null;
for (const c of chats) {
const lm = c.lastMessage;
if (!lm) continue;
const msgKey = String(lm.mid || lm.id || (c.id + '_' + (lm.ts || lm.serverTs || 0)));
const msgTs = Number(lm._serverTs || lm.serverTs || lm.ts || 0);
const isFromOther = Boolean((lm.senderId && lm.senderId !== myId) || (lm.from && lm.from !== myUn));
if (activeId === c.id) {
c.unread = 0;
c.unreadCount = 0;
App.markChatReadLocal(c.id);
lastKnownMsgMap[c.id] = msgKey;
seenMsgIds.add(msgKey);
continue;
}
if (isFromOther) {
const lastReadLocal = Number(readMap[c.id] || 0);
const prevKnownId = lastKnownMsgMap[c.id] || '';
const isBrandNewMsg = prevKnownId !== msgKey && !seenMsgIds.has(msgKey);
if (isBrandNewMsg || msgTs > lastReadLocal || (c.unread && c.unread > 0)) {
c.unread = notifOn ? Math.max(c.unread || 0, 1) : 0;
c.unreadCount = c.unread;
} else {
c.unread = 0;
c.unreadCount = 0;
}
if (firstSyncDone && isBrandNewMsg && !c.muted && notifOn) {
ringChat = c;
ringMsg = lm;
}
}
lastKnownMsgMap[c.id] = msgKey;
seenMsgIds.add(msgKey);
}
try { localStorage.setItem(LAST_MSG_KEY, JSON.stringify(lastKnownMsgMap)); } catch (e) {}
firstSyncDone = true;
if (ringChat && ringMsg) {
App.playNotifSound();
showIncomingBanner(ringChat, ringMsg);
}
if (App.components.chatlist && App.components.chatlist.render) {
App.components.chatlist.render(App.store && App.store.state && App.store.state.filter);
}
}
async function bootApp() {
if (!booted) {
booted = true;
try { wireShell(); } catch (e) { console.warn('wireShell:', e); }
}
try {
await syncChatsNow();
} catch (e) {
App.utils.toast('Ошибка загрузки чатов: ' + (e.message || ''));
}
if (globalPoll) clearInterval(globalPoll);
globalPoll = setInterval(async () => {
if (!App.api.token) return;
try {
await syncChatsNow();
} catch (e) {}
}, 2200);
}
App.onAuthed = function (user) {
App.me = user;
bootApp();
};
async function start() {
if (!App.api.token) {
if (App.auth) App.auth.show();
return;
}
try {
const res = await App.api.me();
App.me = res.user;
await bootApp();
} catch (e) {
App.api.setToken(null);
if (App.auth) App.auth.show('Войдите в аккаунт Looma');
}
}
start();
})();
