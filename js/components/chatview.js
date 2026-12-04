/* ================= components/chatview.js — Instant SSE Realtime Delivery + Non-Destructive Message Render ================= */
'use strict';
window.App = window.App || {};
App.components = App.components || {};

(() => {
  const ver = Date.now();
  if (!App.components.calls && !document.getElementById('lmCallsLoader')) {
    const s = document.createElement('script');
    s.id = 'lmCallsLoader';
    s.src = 'js/components/calls.js?v=' + ver;
    document.head.appendChild(s);
  }
  if (!document.getElementById('lmInputbarFresh')) {
    const s2 = document.createElement('script');
    s2.id = 'lmInputbarFresh';
    s2.src = 'js/components/inputbar.js?v=' + ver;
    s2.onload = () => {
      const aid = App.store && App.store.state && App.store.state.activeId;
      const bar = document.getElementById('inputbar');
      if (aid && bar && App.components.inputbar) {
        const ch = App.store.getChat(aid);
        if (ch) App.components.inputbar.mount(bar, ch);
      }
    };
    document.head.appendChild(s2);
  }
})();

App.components.chatview = (() => {
  const { esc, icon } = App.utils;
  let searchState = null;
  let pollTimer = null;
  let sseUnsub = null;
  let menuOpenedAt = 0;

  function byId(id) { return document.getElementById(id); }
  function pane() { return byId('chatpane'); }
  function isEn() { return localStorage.getItem('looma_lang') === 'en'; }

  function stopPoll() {
    if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
    if (typeof sseUnsub === 'function') {
      try { sseUnsub(); } catch (e) {}
      sseUnsub = null;
    }
  }

  function makeSvg(size, children) {
    const ns = 'http://w3.org';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('width', String(size));
    svg.setAttribute('height', String(size));
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    children.forEach(c => {
      const el = document.createElementNS(ns, c.tag);
      Object.keys(c.attrs).forEach(k => el.setAttribute(k, String(c.attrs[k])));
      svg.appendChild(el);
    });
    return svg;
  }

  function formatDateLabel(ts) {
    if (!ts) return '';
    const d = new Date(ts);
    if (isNaN(d.getTime())) return '';
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const msgDay = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const diffDays = Math.round((today - msgDay) / 86400000);
    const en = isEn();
    if (diffDays === 0) return en ? 'Today' : 'Сегодня';
    if (diffDays === 1) return en ? 'Yesterday' : 'Вчера';
    const monthsRu = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
    const monthsEn = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return en ? (monthsEn[d.getMonth()] + ' ' + d.getDate()) : (d.getDate() + ' ' + monthsRu[d.getMonth()]);
  }

  function createPopupMenu(items) {
    closeMenu();
    menuOpenedAt = Date.now();
    const isLight = document.documentElement.getAttribute('data-theme') === 'light';
    const bg = isLight ? 'rgba(255, 255, 255, 0.98)' : 'rgba(22, 25, 38, 0.97)';
    const fg = isLight ? '#111827' : '#f3f4f6';
    const brd = isLight ? 'rgba(0, 0, 0, 0.1)' : 'rgba(255, 255, 255, 0.1)';

    const wrap = document.createElement('div');
    wrap.className = 'lm-popup-menu';
    wrap.style.cssText =
      'position:fixed !important;z-index:999999 !important;min-width:225px !important;max-width:280px !important;' +
      'background:' + bg + ' !important;backdrop-filter:blur(18px) !important;-webkit-backdrop-filter:blur(18px) !important;' +
      'color:' + fg + ' !important;border:1px solid ' + brd + ' !important;border-radius:16px !important;' +
      'padding:6px !important;box-shadow:0 20px 48px rgba(0,0,0,0.55) !important;' +
      'display:flex !important;flex-direction:column !important;gap:2px !important;' +
      'opacity:1 !important;visibility:visible !important;pointer-events:auto !important;box-sizing:border-box !important;';

    items.forEach(item => {
      if (item.sep) {
        const hr = document.createElement('div');
        hr.style.cssText = 'height:1px !important;background:' + brd + ' !important;margin:4px 8px !important;flex-shrink:0 !important;';
        wrap.appendChild(hr);
        return;
      }
      const btn = document.createElement('div');
      btn.setAttribute('role', 'button');
      btn.dataset.a = item.a;
      const isDanger = !!item.danger;
      const badgeBg = isDanger ? 'rgba(239, 68, 68, 0.16)' : (item.bg || 'rgba(124, 77, 255, 0.16)');
      const badgeColor = isDanger ? '#f87171' : (item.color || 'var(--accent, #8b5cf6)');

      btn.style.cssText =
        'display:flex !important;flex-direction:row !important;align-items:center !important;justify-content:flex-start !important;' +
        'gap:11px !important;width:100% !important;padding:7px 10px !important;margin:0 !important;' +
        'border-radius:11px !important;background:transparent !important;color:' + (isDanger ? '#f87171' : fg) + ' !important;' +
        'font-size:13.5px !important;font-weight:600 !important;line-height:1.2 !important;' +
        'white-space:nowrap !important;cursor:pointer !important;box-sizing:border-box !important;user-select:none !important;' +
        'transition:background 0.15s ease !important;';

      const icoBox = document.createElement('div');
      icoBox.style.cssText = 'width:28px;height:28px;border-radius:8px;background:' + badgeBg + ';color:' + badgeColor + ';display:flex;align-items:center;justify-content:center;flex-shrink:0;';
      icoBox.innerHTML = icon(item.icon, 'sm');

      const txtBox = document.createElement('div');
      txtBox.style.cssText = 'flex:1;overflow:hidden;text-overflow:ellipsis;';
      txtBox.textContent = item.label;

      btn.append(icoBox, txtBox);
      btn.onmouseenter = () => { btn.style.background = isDanger ? 'rgba(239,68,68,0.12)' : (isLight ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.07)'); };
      btn.onmouseleave = () => { btn.style.background = 'transparent'; };
      wrap.appendChild(btn);
    });

    return wrap;
  }

  function removeBubbleAnimated(el) {
    if (!el || el.dataset.removing) return;
    el.dataset.removing = '1';
    el.style.transition = 'opacity 0.28s cubic-bezier(0.2,0.8,0.2,1), transform 0.28s cubic-bezier(0.2,0.8,0.2,1), max-height 0.3s ease, margin 0.3s ease, padding 0.3s ease';
    el.style.opacity = '0';
    el.style.transform = 'scale(0.85) translateY(-6px)';
    el.style.maxHeight = '0px';
    el.style.marginTop = '0px';
    el.style.marginBottom = '0px';
    el.style.paddingTop = '0px';
    el.style.paddingBottom = '0px';
    el.style.overflow = 'hidden';
    setTimeout(() => el.remove(), 290);
  }

  function animateRemoveChatRow(chatId, onDone) {
    const row = document.querySelector('#chatlist .chat[data-id="' + chatId + '"], .chat[data-id="' + chatId + '"]');
    if (!row) { if (onDone) onDone(); return; }
    const h = row.offsetHeight || 68;
    row.style.height = h + 'px';
    row.style.overflow = 'hidden';
    row.style.transition = 'opacity 0.32s ease, transform 0.32s cubic-bezier(0.2,0.8,0.2,1), height 0.34s ease, margin 0.34s ease, padding 0.34s ease';
    requestAnimationFrame(() => {
      row.style.opacity = '0';
      row.style.transform = 'translateX(-28px) scale(0.95)';
      row.style.height = '0px';
      row.style.marginTop = '0px';
      row.style.marginBottom = '0px';
      row.style.paddingTop = '0px';
      row.style.paddingBottom = '0px';
    });
    setTimeout(() => { row.remove(); if (onDone) onDone(); }, 350);
  }

  function closeChatPaneAnimated() {
    stopPoll();
    App.store.setActive(null);
    const en = isEn();
    const p = pane();
    if (!p) return;
    const finish = () => {
      p.innerHTML = '';
      const wel = document.createElement('div');
      wel.id = 'welcome';
      const ball = document.createElement('div');
      ball.className = 'ball';
      ball.innerHTML = icon('logo', 'lg');
      const wt = document.createElement('p');
      wt.id = 'welcomeText';
      wt.textContent = en ? 'Select a chat to start messaging in Looma' : 'Выберите чат, чтобы начать общение в Looma';
      wel.append(ball, wt);
      p.appendChild(wel);
    };
    if (App.animations && App.animations.slideClosePane) {
      App.animations.slideClosePane(finish);
    } else {
      p.classList.remove('open');
      finish();
    }
  }

  function applyHeaderAva(el, chat) {
    if (!el) return;
    if (chat.avatar) {
      el.style.setProperty('background-image', 'url(' + chat.avatar + ')', 'important');
      el.style.setProperty('background-size', 'cover', 'important');
      el.style.setProperty('background-position', 'center', 'important');
      el.style.setProperty('color', 'transparent', 'important');
    } else {
      el.style.removeProperty('background-image');
      el.style.setProperty('background', chat.color || '#6c47ff', 'important');
      el.style.setProperty('color', '#fff', 'important');
    }
  }

  /**
   * Apply incoming realtime / polled message list non-destructively to open chat DOM
   */
  function syncIncomingListToDom(chat, incomingList) {
    if (!chat || App.store.state.activeId !== chat.id) return false;
    const inner = byId('msgsInner');
    if (!inner || !Array.isArray(incomingList)) return false;

    const currentStoreList = App.store.getMessages(chat.id);
    const merged = (App.api && App.api.mergeMessages)
      ? App.api.mergeMessages(currentStoreList, incomingList)
      : currentStoreList;

    if (App.store.state && App.store.state.messages) {
      App.store.state.messages[chat.id] = merged;
}
let added = false;
for (const m of merged) {
if (!m) continue;
const mid = m.mid || m.id;
if (!mid) continue;
if (m.deleted === true) {
const delEl = inner.querySelector('.msg[data-mid="' + mid + '"]');
if (delEl) removeBubbleAnimated(delEl);
continue;
}
if (!inner.querySelector('.msg[data-mid="' + mid + '"]')) {
appendMessage(chat, m);
added = true;
}
}
if (added) {
App.store.clearUnread(chat.id);
chat.unread = 0;
chat.unreadCount = 0;
if (App.markChatReadLocal) App.markChatReadLocal(chat.id);
if (App.components.chatlist && App.components.chatlist.render) {
App.components.chatlist.render(App.store.state.filter);
}
}
return added;
}
function bindRealtimeForChat(chat) {
if (typeof sseUnsub === 'function') {
try { sseUnsub(); } catch (e) {}
sseUnsub = null;
}
if (App.api && App.api.connectRealtimeSSE) {
App.api.connectRealtimeSSE();
}
const onRealtimeUpdate = (payload) => {
if (!payload || payload.chatId !== chat.id) return;
if (App.store.state.activeId !== chat.id) return;
const list = Array.isArray(payload.messages)
? payload.messages
: (payload.changedMsg ? [payload.changedMsg] : []);
if (list.length) {
syncIncomingListToDom(chat, list);
}
};
let unsubApi = null;
if (App.api && typeof App.api.subscribeChat === 'function') {
unsubApi = App.api.subscribeChat(onRealtimeUpdate);
}
const onWinEvent = (ev) => {
if (ev && ev.detail) onRealtimeUpdate(ev.detail);
};
window.addEventListener('looma:messages-updated', onWinEvent);
sseUnsub = () => {
if (typeof unsubApi === 'function') unsubApi();
window.removeEventListener('looma:messages-updated', onWinEvent);
};
}
function open(id) {
const chat = App.store.getChat(id);
if (!chat) return;
const en = isEn();
stopPoll();
App.store.setActive(id);
if (App.components.infopanel && App.components.infopanel.close) App.components.infopanel.close();
searchState = null;
const p = pane();
if (!p) return;
p.innerHTML = '';
const header = document.createElement('div');
header.id = 'cheader';
const mobBackBtn = document.createElement('button');
mobBackBtn.type = 'button';
mobBackBtn.className = 'iconbtn';
mobBackBtn.id = 'mobBackBtn';
mobBackBtn.title = 'Назад';
mobBackBtn.innerHTML = icon('back');
const ava = document.createElement('div');
ava.className = 'avatar a44';
ava.setAttribute('data-info', '1');
ava.textContent = App.utils.initials(chat.name);
applyHeaderAva(ava, chat);
const ctitle = document.createElement('div');
ctitle.id = 'ctitle';
ctitle.setAttribute('data-info', '1');
const cname = document.createElement('div');
cname.className = 'name';
cname.textContent = chat.name;
const cstatus = document.createElement('div');
cstatus.className = 'status';
cstatus.id = 'cstatus';
cstatus.textContent = chat.status || chat.subtitle || '';
ctitle.append(cname, cstatus);
header.append(mobBackBtn, ava, ctitle);
if (chat.type === 'dm') {
const hAudioCall = document.createElement('button');
hAudioCall.type = 'button';
hAudioCall.className = 'iconbtn';
hAudioCall.id = 'hAudioCall';
hAudioCall.title = en ? 'Voice call' : 'Аудиозвонок';
hAudioCall.appendChild(makeSvg(20, [
{ tag: 'path', attrs: { d: 'M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z' } }
]));
hAudioCall.addEventListener('click', () => {
if (App.components.calls) App.components.calls.startCall(chat, false);
else App.utils.toast('Модуль звонков загружается…');
});
const hVideoCall = document.createElement('button');
hVideoCall.type = 'button';
hVideoCall.className = 'iconbtn';
hVideoCall.id = 'hVideoCall';
hVideoCall.title = en ? 'Video call' : 'Видеозвонок';
hVideoCall.appendChild(makeSvg(20, [
{ tag: 'polygon', attrs: { points: '23 7 16 12 23 17 23 7' } },
{ tag: 'rect', attrs: { x: 1, y: 5, width: 15, height: 14, rx: 2, ry: 2 } }
]));
hVideoCall.addEventListener('click', () => {
if (App.components.calls) App.components.calls.startCall(chat, true);
else App.utils.toast('Модуль звонков загружается…');
});
header.append(hAudioCall, hVideoCall);
}
const hSearch = document.createElement('button');
hSearch.type = 'button';
hSearch.className = 'iconbtn';
hSearch.id = 'hSearch';
hSearch.title = en ? 'Search in chat' : 'Поиск в чате';
hSearch.innerHTML = icon('search');
const hMore = document.createElement('button');
hMore.type = 'button';
hMore.className = 'iconbtn';
hMore.id = 'hMore';
hMore.title = en ? 'Menu' : 'Меню';
hMore.innerHTML = icon('more');
header.append(hSearch, hMore);
const chatsearch = document.createElement('div');
chatsearch.id = 'chatsearch';
const csInput = document.createElement('input');
csInput.id = 'csInput';
csInput.placeholder = en ? 'Search in conversation…' : 'Поиск по сообщениям…';
const csCount = document.createElement('span');
csCount.className = 'count';
csCount.id = 'csCount';
const csClose = document.createElement('button');
csClose.type = 'button';
csClose.className = 'iconbtn';
csClose.id = 'csClose';
csClose.title = en ? 'Close' : 'Закрыть';
csClose.innerHTML = icon('close');
chatsearch.append(csInput, csCount, csClose);
const messagesBox = document.createElement('div');
messagesBox.id = 'messages';
const msgsInner = document.createElement('div');
msgsInner.id = 'msgsInner';
messagesBox.appendChild(msgsInner);
const replybar = document.createElement('div');
replybar.id = 'replybar';
const rInfo = document.createElement('div');
rInfo.style.cssText = 'flex:1;min-width:0;';
const rsSender = document.createElement('div');
rsSender.className = 'rsender';
rsSender.id = 'rsSender';
const rsText = document.createElement('div');
rsText.className = 'rtext';
rsText.id = 'rsText';
rInfo.append(rsSender, rsText);
const rsClose = document.createElement('button');
rsClose.type = 'button';
rsClose.className = 'iconbtn';
rsClose.id = 'rsClose';
rsClose.title = en ? 'Cancel reply' : 'Отменить ответ';
rsClose.innerHTML = icon('close');
replybar.append(rInfo, rsClose);
const inputbar = document.createElement('div');
inputbar.id = 'inputbar';
p.append(header, chatsearch, messagesBox, replybar, inputbar);
p.classList.remove('closing');
p.classList.add('open');
mobBackBtn.addEventListener('click', () => {
closeChatPaneAnimated();
App.components.chatlist.render(App.store.state.filter);
});
[ava, ctitle].forEach(el => {
el.addEventListener('click', () => {
if (App.components.infopanel && App.components.infopanel.open) App.components.infopanel.open(chat.id);
});
});
hSearch.addEventListener('click', toggleSearch);
csClose.addEventListener('click', toggleSearch);
csInput.addEventListener('input', e => runSearch(chat, e.target.value));
csInput.addEventListener('keydown', e => { if (e.key === 'Enter') nextMatch(1); });
hMore.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); headerMenu(e, chat); });
rsClose.addEventListener('click', () => { if (App.components.inputbar) App.components.inputbar.clearReply(); });
renderMessages(chat);
if (App.components.inputbar && App.components.inputbar.mount) {
App.components.inputbar.mount(inputbar, chat);
}
App.store.clearUnread(chat.id);
chat.unread = 0;
chat.unreadCount = 0;
if (App.markChatReadLocal) App.markChatReadLocal(chat.id);
App.components.chatlist.render(App.store.state.filter);
bindRealtimeForChat(chat);
startPoll(chat);
if (App.api && App.api.fetchChatMessagesFast) {
App.api.fetchChatMessagesFast(chat.id).then(fresh => {
if (App.store.state.activeId === chat.id) {
syncIncomingListToDom(chat, fresh);
}
}).catch(() => {});
}
}
function startPoll(chat) {
if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
let busy = false;
const tick = async () => {
if (App.store.state.activeId !== chat.id) { stopPoll(); return; }
if (busy) return;
busy = true;
try {
const freshChat = App.store.getChat(chat.id);
if (freshChat) {
const hAva = document.querySelector('#cheader .avatar');
applyHeaderAva(hAva, freshChat);
const hName = document.querySelector('#ctitle .name');
if (hName && hName.textContent !== freshChat.name) hName.textContent = freshChat.name;
chat.status = freshChat.status;
chat.subtitle = freshChat.subtitle;
}
const serverMsgs = (App.api && App.api.fetchChatMessagesFast)
? await App.api.fetchChatMessagesFast(chat.id)
: (((await App.api.messages(chat.id, 0)) || {}).messages || []);
syncIncomingListToDom(chat, serverMsgs);
if (App.api && App.api.getTyping) {
const ty = await App.api.getTyping(chat.id);
renderTyping(chat, (ty && ty.typing) || []);
}
} catch (e) {
} finally {
busy = false;
}
};
pollTimer = setInterval(tick, 1500);
}
function renderTyping(chat, typing) {
const s = byId('cstatus');
const en = isEn();
if (!s || App.store.state.activeId !== chat.id) return;
if (typing.length) {
const names = typing.map(t => (t.name || '').split(' ').slice(0, 1).join(''));
s.textContent = en ? (names + ' is typing...') : (names + ' печатает...');
s.classList.add('typing');
} else {
s.textContent = chat.status || chat.subtitle || '';
s.classList.remove('typing');
}
}
function headerMenu(e, chat) {
const en = isEn();
const isSaved = chat.id.startsWith('c_saved_');
const isGroup = chat.type === 'group' && !isSaved;
const isChannel = chat.type === 'channel';
const isDm = chat.type === 'dm';
const items = [
{ a: 'info', icon: 'search', bg: 'rgba(59,130,246,0.18)', color: '#60a5fa', label: en ? 'Info & Members' : (isChannel ? 'Инфо о канале' : (isGroup ? 'Инфо и участники' : 'Профиль и медиа')) },
{ a: 'mute', icon: 'mute', bg: 'rgba(245,158,11,0.18)', color: '#fbbf24', label: chat.muted ? (en ? 'Unmute' : 'Включить звук') : (en ? 'Mute' : 'Без звука') }
];
if (isDm) {
items.push({ sep: true });
items.push({ a: 'del_me', icon: 'close', danger: true, label: en ? 'Delete chat for me' : 'Удалить чат у себя' });
items.push({ a: 'del_all', icon: 'close', danger: true, label: en ? 'Delete chat for both' : 'Удалить чат у обоих' });
} else if (isGroup) {
items.push({ sep: true });
items.push({ a: 'del_group', icon: 'close', danger: true, label: en ? 'Delete group' : 'Удалить группу' });
} else if (isChannel) {
items.push({ sep: true });
items.push({ a: 'del_channel', icon: 'close', danger: true, label: en ? 'Delete channel' : 'Удалить канал' });
}
const menu = createPopupMenu(items);
const btnEl = e.currentTarget || byId('hMore');
const r = btnEl ? btnEl.getBoundingClientRect() : { bottom: 56, right: window.innerWidth - 16 };
menu.style.top = (r.bottom + 8) + 'px';
menu.style.right = Math.max(12, window.innerWidth - r.right) + 'px';
document.body.appendChild(menu);
menu.addEventListener('click', async ev => {
ev.stopPropagation();
const btn = ev.target.closest('[data-a]');
const a = btn && btn.dataset.a;
closeMenu();
if (!a) return;
if (a === 'info') {
if (App.components.infopanel && App.components.infopanel.open) App.components.infopanel.open(chat.id);
}
if (a === 'mute') {
App.store.toggleMute(chat.id).then(() => {
open(chat.id);
App.components.chatlist.render(App.store.state.filter);
});
}
if (a === 'del_me' || a === 'del_all' || a === 'del_group' || a === 'del_channel') {
const confirmText = a === 'del_group'
? (en ? 'Delete this group?' : 'Удалить эту группу?')
: (a === 'del_channel'
? (en ? 'Delete this channel?' : 'Удалить этот канал?')
: (a === 'del_all'
? (en ? 'Delete chat for both?' : 'Удалить переписку у обоих?')
: (en ? 'Delete chat for yourself?' : 'Удалить чат у себя?')));
if (!confirm(confirmText)) return;
const scope = a === 'del_me' ? 'me' : 'all';
closeChatPaneAnimated();
animateRemoveChatRow(chat.id, async () => {
try {
if (App.store && App.store.state && Array.isArray(App.store.state.chats)) {
App.store.state.chats = App.store.state.chats.filter(c => c.id !== chat.id);
}
App.components.chatlist.render(App.store.state.filter);
await App.api.deleteChat(chat.id, scope);
App.utils.toast(a === 'del_group' ? 'Группа удалена' : (a === 'del_channel' ? 'Канал удалён' : 'Чат удалён'));
} catch (err) {
App.utils.toast(err.message || 'Ошибка удаления');
}
});
}
});
}
/**
• Non-destructive render: never wipes out already rendered bubbles unless m.deleted === true
*/
function renderMessages(chat) {
const inner = byId('msgsInner');
if (!inner) return;
const cached = (App.api && App.api.getCachedMessages) ? App.api.getCachedMessages(chat.id) : [];
const storeList = App.store.getMessages(chat.id);
const msgs = (App.api && App.api.mergeMessages)
? App.api.mergeMessages(cached, storeList)
: storeList;
if (App.store.state && App.store.state.messages) {
App.store.state.messages[chat.id] = msgs;
}
// If DOM already has messages for this chat, append missing ones without wiping existing nodes
if (inner.children.length > 0) {
for (const m of msgs) {
if (!m) continue;
const mid = m.mid || m.id;
if (!mid) continue;
if (m.deleted === true) {
const delEl = inner.querySelector('.msg[data-mid="' + mid + '"]');
if (delEl) removeBubbleAnimated(delEl);
continue;
}
if (!inner.querySelector('.msg[data-mid="' + mid + '"]')) {
appendMessage(chat, m);
}
}
return;
}
let lastLabel = '';
for (const m of msgs) {
if (!m || m.deleted === true) continue;
const label = formatDateLabel(m._serverTs || m.ts);
if (label && label !== lastLabel) {
const db = document.createElement('div');
db.className = 'datebubble';
db.textContent = label;
inner.appendChild(db);
lastLabel = label;
}
const b = App.components.bubbles.render(chat, m);
wireBubble(b, chat, m);
inner.appendChild(b);
}
scrollBottom();
}
function appendMessage(chat, m) {
if (!m || m.deleted === true) return;
const inner = byId('msgsInner');
if (!inner || App.store.state.activeId !== chat.id) return;
const mid = m.mid || m.id;
if (mid && inner.querySelector('.msg[data-mid="' + mid + '"]')) return;
const label = formatDateLabel(m._serverTs || m.ts || Date.now());
const existingBubbles = inner.querySelectorAll('.datebubble');
const lastDb = existingBubbles.length ? existingBubbles[existingBubbles.length - 1].textContent : '';
if (label && label !== lastDb) {
const db = document.createElement('div');
db.className = 'datebubble';
db.textContent = label;
inner.appendChild(db);
}
const b = App.components.bubbles.render(chat, m);
wireBubble(b, chat, m);
inner.appendChild(b);
if (App.components.bubbles.animateTicks) App.components.bubbles.animateTicks(b);
scrollBottom();
}
function wireBubble(bubbleEl, chat, m) {
bubbleEl.addEventListener('contextmenu', e => {
e.preventDefault();
e.stopPropagation();
msgMenu(e, chat, m);
});
let touchTimer = null;
bubbleEl.addEventListener('touchstart', e => {
const t = e.touches && e.touches.item(0);
if (!t) return;
touchTimer = setTimeout(() => {
if (navigator.vibrate) navigator.vibrate(25);
msgMenu({ clientX: t.clientX, clientY: t.clientY }, chat, m);
}, 450);
}, { passive: true });
bubbleEl.addEventListener('touchend', () => clearTimeout(touchTimer));
bubbleEl.addEventListener('touchmove', () => clearTimeout(touchTimer));
}
function msgMenu(e, chat, m) {
const en = isEn();
const canCopy = m.kind === 'text' && m.text;
const own = m.from === (App.me && App.me.username) || m.out;
const isChanAdmin = chat.type === 'channel' && chat.canPost;
const canDeleteForAll = own || isChanAdmin;
const items = [
{ a: 'reply', icon: 'back', bg: 'rgba(59,130,246,0.18)', color: '#60a5fa', label: en ? 'Reply' : 'Ответить' },
{ a: 'forward', icon: 'send', bg: 'rgba(139,92,246,0.18)', color: '#a78bfa', label: en ? 'Forward' : 'Переслать' }
];
if (canCopy) {
items.push({ a: 'copy', icon: 'check', bg: 'rgba(16,185,129,0.18)', color: '#34d399', label: en ? 'Copy text' : 'Копировать' });
}
items.push({ sep: true });
items.push({ a: 'del_me', icon: 'close', danger: true, label: en ? 'Delete for me' : 'Удалить у себя' });
if (canDeleteForAll) {
items.push({ a: 'del_all', icon: 'close', danger: true, label: en ? 'Delete for everyone' : 'Удалить у всех' });
}
const menu = createPopupMenu(items);
menu.style.left = Math.min(e.clientX, window.innerWidth - 235) + 'px';
menu.style.top = Math.min(e.clientY, window.innerHeight - 265) + 'px';
document.body.appendChild(menu);
menu.addEventListener('click', async ev => {
ev.stopPropagation();
const btn = ev.target.closest('[data-a]');
closeMenu();
if (!btn) return;
const a = btn.dataset.a;
if (a === 'reply') {
const sender = own ? (en ? 'You' : 'Вы') : (m.sender || chat.name);
App.components.inputbar.setReply({ mid: m.mid || m.id, sender, text: m.text || kindText(m) });
}
if (a === 'forward') openForwardPicker(m);
if (a === 'copy') {
try { navigator.clipboard.writeText(m.text); App.utils.toast(en ? 'Copied' : 'Скопировано'); } catch (err) {}
}
if (a === 'del_me' || a === 'del_all') {
const scope = a === 'del_me' ? 'me' : 'all';
const targetMid = m.mid || m.id;
m.deleted = true;
const bubbleEl = document.querySelector('#msgsInner .msg[data-mid="' + targetMid + '"]');
if (bubbleEl) removeBubbleAnimated(bubbleEl);
try {
const list = App.store.getMessages(chat.id);
const idx = list.findIndex(x => (x.mid || x.id) === targetMid);
if (idx >= 0) list.splice(idx, 1);
App.components.chatlist.render(App.store.state.filter);
await App.api.deleteMessage(targetMid, scope);
} catch (err) {
App.utils.toast(err.message);
}
}
});
}
function kindText(m) {
return { image: '📷 Фото', video: '🎬 Видео', file: '📎 ' + (m.fileName || 'Файл'),
voice: '🎤 Голосовое сообщение', sticker: m.text || 'Стикер' }[m.kind] || '';
}
function openForwardPicker(m) {
const old = document.getElementById('lmForwardOverlay');
if (old) old.remove();
const en = isEn();
const isLight = document.documentElement.getAttribute('data-theme') === 'light';
const bg = isLight ? '#ffffff' : '#161926';
const fg = isLight ? '#111827' : '#f3f4f6';
const subFg = isLight ? '#6b7280' : '#8e95a5';
const brd = isLight ? 'rgba(0,0,0,0.09)' : 'rgba(255,255,255,0.08)';
const inpBg = isLight ? '#f1f5f9' : '#0f121c';
const overlay = document.createElement('div');
overlay.id = 'lmForwardOverlay';
overlay.style.cssText = 'position:fixed;inset:0;z-index:999998;background:rgba(0,0,0,0.65);backdrop-filter:blur(6px);display:flex;align-items:center;justify-content:center;padding:14px;box-sizing:border-box;';
const selectedIds = new Set();
let tab = 'all';
let q = '';
const card = document.createElement('div');
card.style.cssText = 'width:100%;max-width:390px;height:80vh;max-height:640px;background:' + bg + ';color:' + fg + ';border:1px solid ' + brd + ';border-radius:20px;box-shadow:0 24px 60px rgba(0,0,0,0.65);display:flex;flex-direction:column;overflow:hidden;';
const topWrap = document.createElement('div');
topWrap.style.cssText = 'display:flex;flex-direction:column;gap:10px;padding:14px 16px 0;border-bottom:1px solid ' + brd + ';flex-shrink:0;';
const headRow = document.createElement('div');
headRow.style.cssText = 'display:flex;flex-direction:row;align-items:center;justify-content:space-between;font-weight:700;font-size:16px;';
const titleSpan = document.createElement('span');
titleSpan.textContent = en ? 'Forward message' : 'Переслать сообщение';
headRow.appendChild(titleSpan);
const closeBtn = document.createElement('button');
closeBtn.type = 'button';
closeBtn.style.cssText = 'width:30px;height:30px;border:none;border-radius:50%;background:rgba(128,128,128,0.16);color:inherit;display:flex;align-items:center;justify-content:center;cursor:pointer;';
closeBtn.innerHTML = icon('close', 'sm');
headRow.appendChild(closeBtn);
const searchBox = document.createElement('div');
searchBox.style.cssText = 'position:relative;display:flex;align-items:center;width:100%;';
const searchIc = document.createElement('span');
searchIc.style.cssText = 'position:absolute;left:12px;top:50%;transform:translateY(-50%);display:flex;align-items:center;justify-content:center;color:' + subFg + ';pointer-events:none;z-index:2;';
searchIc.innerHTML = icon('search', 'sm');
const sInp = document.createElement('input');
sInp.placeholder = en ? 'Search chat or channel' : 'Найти чат или канал';
sInp.style.cssText = 'width:100%;height:38px;padding:0 12px 0 36px;border-radius:11px;border:1px solid ' + brd + ';background:' + inpBg + ';color:' + fg + ';font-size:13.5px;line-height:38px;font-family:inherit;outline:none;box-sizing:border-box;';
searchBox.append(searchIc, sInp);
const tabsRow = document.createElement('div');
tabsRow.style.cssText = 'display:flex;flex-direction:row;gap:18px;padding-top:2px;';
const mkTab = (id, label) => {
const t = document.createElement('button');
t.type = 'button';
t.textContent = label;
t.style.cssText = 'background:none;border:none;padding:6px 2px 8px;font-size:13.5px;font-weight:700;cursor:pointer;border-bottom:2.5px solid transparent;color:' + subFg + ';';
t.onclick = () => { tab = id; updateTabs(); renderList(); };
return t;
};
const tAll = mkTab('all', en ? 'All' : 'Все');
const tNew = mkTab('new', en ? 'Recent' : 'Новые');
tabsRow.append(tAll, tNew);
const updateTabs = () => {
[tAll, tNew].forEach(b => {
const active = (b === tAll && tab === 'all') || (b === tNew && tab === 'new');
b.style.color = active ? 'var(--accent, #8b5cf6)' : subFg;
b.style.borderBottomColor = active ? 'var(--accent, #8b5cf6)' : 'transparent';
});
};
updateTabs();
topWrap.append(headRow, searchBox, tabsRow);
const list = document.createElement('div');
list.style.cssText = 'flex:1;display:flex;flex-direction:column;overflow-y:auto;padding:6px 8px;gap:2px;';
const footer = document.createElement('div');
footer.style.cssText = 'display:none;padding:10px 14px;border-top:1px solid ' + brd + ';background:' + bg + ';flex-shrink:0;';
const sendBtn = document.createElement('button');
sendBtn.type = 'button';
sendBtn.style.cssText = 'width:100%;padding:11px;border:none;border-radius:12px;background:var(--accent, #6c5ce7);color:#ffffff;font-weight:700;font-size:14px;cursor:pointer;';
footer.appendChild(sendBtn);
const closeModal = () => overlay.remove();
closeBtn.onclick = closeModal;
const updateFooter = () => {
if (selectedIds.size > 0) {
footer.style.display = 'block';
sendBtn.textContent = (en ? 'Forward (' : 'Переслать (') + selectedIds.size + ')';
} else {
footer.style.display = 'none';
}
};
const renderList = () => {
list.innerHTML = '';
let items = App.store.sortedChats();
if (tab === 'new') items = items.slice(0, 5);
if (q) items = items.filter(c => (c.name || '').toLowerCase().includes(q) || (c.subtitle || '').toLowerCase().includes(q));
items.forEach(c => {
const isSel = selectedIds.has(c.id);
const row = document.createElement('div');
row.style.cssText = 'display:flex;flex-direction:row;align-items:center;gap:12px;padding:8px 10px;border-radius:12px;cursor:pointer;flex-shrink:0;';
const chk = document.createElement('div');
chk.style.cssText = 'width:20px;height:20px;min-width:20px;border-radius:50%;border:2px solid ' + (isSel ? 'var(--accent,#8b5cf6)' : 'rgba(142,149,165,0.45)') + ';background:' + (isSel ? 'var(--accent,#8b5cf6)' : 'transparent') + ';display:flex;align-items:center;justify-content:center;color:#fff;flex-shrink:0;box-sizing:border-box;';
if (isSel) chk.innerHTML = icon('check', 'sm');
const ava = document.createElement('div');
ava.style.cssText = 'width:42px;height:42px;min-width:42px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:15px;flex-shrink:0;' +
(c.avatar ? 'background-image:url(' + c.avatar + ');background-size:cover;background-position:center;color:transparent;' : 'background:' + esc(c.color || '#6c5ce7') + ';color:#ffffff;');
ava.textContent = App.utils.initials(c.name);
const col = document.createElement('div');
col.style.cssText = 'flex:1;min-width:0;display:flex;flex-direction:column;justify-content:center;gap:2px;';
const nm = document.createElement('div');
nm.style.cssText = 'display:block;font-weight:600;font-size:14.5px;color:' + fg + ';white-space:nowrap;overflow:hidden;text-overflow:ellipsis;';
nm.textContent = c.name;
const sb = document.createElement('div');
sb.style.cssText = 'display:block;font-size:12px;color:' + subFg + ';white-space:nowrap;overflow:hidden;text-overflow:ellipsis;';
sb.textContent = c.subtitle || (en ? 'last seen recently' : 'был(а) недавно');
col.append(nm, sb);
row.append(chk, ava, col);
row.onmouseenter = () => { row.style.background = isLight ? 'rgba(0,0,0,0.04)' : 'rgba(255,255,255,0.06)'; };
row.onmouseleave = () => { row.style.background = 'transparent'; };
row.onclick = () => {
if (selectedIds.has(c.id)) selectedIds.delete(c.id);
else selectedIds.add(c.id);
updateFooter();
renderList();
};
list.appendChild(row);
});
};
sInp.oninput = e => { q = e.target.value.trim().toLowerCase(); renderList(); };
sendBtn.onclick = async () => {
const targets = Array.from(selectedIds);
closeModal();
for (const cid of targets) {
const to = App.store.getChat(cid);
if (!to) continue;
const payload = {
kind: m.kind, text: m.text || '',
forwardedFrom: (m.from === (App.me && App.me.username)) ? (App.me.name || 'Вы') : (m.sender || 'Пользователь')
};
if (m.data) payload.data = m.data;
if (m.fileName) payload.fileName = m.fileName;
if (m.fileSize != null) payload.fileSize = m.fileSize;
if (m.duration != null) payload.duration = m.duration;
try {
const saved = await App.store.sendMessage(to.id, payload);
if (App.store.state.activeId === to.id) appendMessage(to, saved);
} catch (err) {}
}
App.components.chatlist.render(App.store.state.filter);
App.utils.toast(en ? 'Forwarded' : 'Переслано');
};
renderList();
card.append(topWrap, list, footer);
overlay.appendChild(card);
document.body.appendChild(overlay);
overlay.onclick = ev => { if (ev.target === overlay) closeModal(); };
}
function showTyping(on, realStatus) {
const s = byId('cstatus');
if (!s) return;
if (on) { s.textContent = isEn() ? 'typing...' : 'печатает...'; s.classList.add('typing'); }
else { s.textContent = realStatus || ''; s.classList.remove('typing'); }
}
function toggleSearch() {
const bar = byId('chatsearch');
if (!bar) return;
bar.classList.toggle('open');
if (bar.classList.contains('open')) byId('csInput').focus();
else { searchState = null; clearHighlights(); }
}
function clearHighlights() {
document.querySelectorAll('.msg.hl').forEach(x => x.classList.remove('hl'));
const c = byId('csCount');
if (c) c.textContent = '';
}
function runSearch(chat, q) {
clearHighlights();
q = q.trim().toLowerCase();
if (!q) { searchState = null; return; }
const matches = [];
document.querySelectorAll('#msgsInner .msg').forEach(el => {
const m = App.store.findMessage(chat.id, el.dataset.mid);
if (m && (m.text || '').toLowerCase().includes(q)) matches.push(el.dataset.mid);
});
searchState = { matches, idx: -1 };
byId('csCount').textContent = matches.length ? '0 / ' + matches.length : (isEn() ? 'no results' : 'нет совпадений');
if (matches.length) nextMatch(1);
}
function nextMatch(dir) {
if (!searchState || !searchState.matches.length) return;
searchState.idx = (searchState.idx + dir + searchState.matches.length) % searchState.matches.length;
document.querySelectorAll('.msg.hl').forEach(x => x.classList.remove('hl'));
const mid = searchState.matches[searchState.idx];
const el = document.querySelector('#msgsInner .msg[data-mid="' + mid + '"]');
if (el) {
el.classList.add('hl');
el.scrollIntoView({ block: 'center', behavior: 'smooth' });
byId('csCount').textContent = (searchState.idx + 1) + ' / ' + searchState.matches.length;
}
}
function scrollBottom() {
const box = byId('messages');
if (box) box.scrollTop = box.scrollHeight;
}
function closeMenu() {
document.querySelectorAll('.ctxmenu, .lm-popup-menu').forEach(x => x.remove());
}
document.addEventListener('click', e => {
if (Date.now() - menuOpenedAt < 150) return;
if (!e.target.closest('.ctxmenu') && !e.target.closest('.lm-popup-menu') && !e.target.closest('#hMore')) {
closeMenu();
}
});
return {
open, renderMessages, appendMessage, showTyping,
closeMenu, scrollBottom, toggleSearch, stopPoll, animateRemoveChatRow, createPopupMenu
};
})();
