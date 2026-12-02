/* ================= components/chatlist.js — Reference Empty Search + Clean People Cards ================= */
'use strict';
window.App = window.App || {};
App.components = App.components || {};

App.components.chatlist = (() => {
  const { $, esc, icon, initials } = App.utils;
  let globalUsers = [];
  let globalRooms = [];
  let searchTimer = null;
  let searchBound = false;
  let lastRenderSig = '';

  function isEn() { return localStorage.getItem('looma_lang') === 'en'; }

  function avaHtml(item, cls) {
    if (item.avatar) {
      return '<div class="avatar ' + cls + '" style="flex-shrink:0;background-image:url(' + item.avatar + ');background-size:cover;background-position:center;color:transparent;">' + initials(item.name) + '</div>';
    }
    return '<div class="avatar ' + cls + '" style="flex-shrink:0;background:' + esc(item.color || '#6c47ff') + '">' + initials(item.name) + '</div>';
  }

  function snippetHtml(chat, lm) {
    if (!lm) return '<span class="snippet">' + esc(chat.subtitle || '') + '</span>';
    let s = esc(lm.kind === 'text' ? lm.text : kindLabel(lm));
    if (lm.from === (App.me && App.me.username) && chat.type !== 'channel')
      s = '<span class="ticks">✓✓</span> ' + s;
    if (chat.type === 'group' && lm.from !== (App.me && App.me.username) && lm.sender) {
      const firstWord = String(lm.sender).split(' ').slice(0, 1).join('');
      s = '<b>' + esc(firstWord) + ':</b> ' + s;
    }
    return '<span class="snippet">' + s + '</span>';
  }

  function kindLabel(m) {
    return { image: '📷 Фото', video: '🎬 Видео', file: '📎 ' + (m.fileName || 'Файл'),
      voice: '🎤 Голосовое', sticker: m.text || 'Стикер' }[m.kind] || '';
  }

  function rowHtml(chat) {
    const lm = App.store.lastMessage(chat);
    const active = App.store.state.activeId === chat.id ? ' active' : '';
    const muted = chat.muted ? ' muted' : '';
    const badge = chat.unread ? '<span class="badge">' + chat.unread + '</span>' : '';
    const pin = chat.pinned ? '<span class="muteIcon">' + icon('pin', 'sm') + '</span>' : '';
    return (
      '<div class="chat' + active + muted + '" data-id="' + chat.id + '">' +
        avaHtml(chat, 'a50') +
        '<div class="info"><div class="top">' +
          '<span class="name">' + esc(chat.name) + '</span>' +
          '<span class="time">' + (lm ? esc(lm.time) : '') + '</span>' +
        '</div><div class="bottom">' +
          snippetHtml(chat, lm) +
          '<span class="right">' + pin + badge +
          (chat.muted && !chat.unread ? '<span class="muteIcon">' + icon('mute', 'sm') + '</span>' : '') +
          '</span>' +
        '</div></div>' +
      '</div>'
    );
  }

  function animateRowOut(rowEl, cb) {
    if (!rowEl) { if (cb) cb(); return; }
    const h = rowEl.offsetHeight || 68;
    rowEl.style.height = h + 'px';
    rowEl.style.overflow = 'hidden';
    rowEl.style.transition = 'opacity 0.3s ease, transform 0.32s cubic-bezier(0.2,0.8,0.2,1), height 0.34s ease, margin 0.34s ease, padding 0.34s ease';
    requestAnimationFrame(() => {
      rowEl.style.opacity = '0';
      rowEl.style.transform = 'translateX(-28px) scale(0.95)';
      rowEl.style.height = '0px';
      rowEl.style.marginTop = '0px';
      rowEl.style.marginBottom = '0px';
      rowEl.style.paddingTop = '0px';
      rowEl.style.paddingBottom = '0px';
    });
    setTimeout(() => {
      rowEl.remove();
      lastRenderSig = '';
      if (cb) cb();
    }, 350);
  }

  function rowMenu(e, chat, rowEl) {
    e.preventDefault();
    e.stopPropagation();
    const en = isEn();
    const isSaved = chat.id.startsWith('c_saved_');
    const isGroup = chat.type === 'group' && !isSaved;
    const isChannel = chat.type === 'channel';
    const isDm = chat.type === 'dm';

    const items = [
      { a: 'pin', icon: 'pin', bg: 'rgba(139,92,246,0.18)', color: '#a78bfa', label: chat.pinned ? (en ? 'Unpin' : 'Открепить') : (en ? 'Pin to top' : 'Закрепить') },
      { a: 'mute', icon: 'mute', bg: 'rgba(245,158,11,0.18)', color: '#fbbf24', label: chat.muted ? (en ? 'Unmute' : 'Включить звук') : (en ? 'Mute' : 'Без звука') },
      { a: 'read', icon: 'check-double', bg: 'rgba(16,185,129,0.18)', color: '#34d399', label: en ? 'Mark as read' : 'Прочитано' }
    ];

    if (isDm) {
      items.push({ sep: true });
      items.push({ a: 'del_me', icon: 'close', danger: true, label: en ? 'Delete for me' : 'Удалить чат у себя' });
      items.push({ a: 'del_all', icon: 'close', danger: true, label: en ? 'Delete for both' : 'Удалить чат у обоих' });
    } else if (isGroup) {
      items.push({ sep: true });
      items.push({ a: 'del_group', icon: 'close', danger: true, label: en ? 'Delete group' : 'Удалить группу' });
    } else if (isChannel) {
      items.push({ sep: true });
      items.push({ a: 'del_channel', icon: 'close', danger: true, label: en ? 'Delete channel' : 'Удалить канал' });
    }

    const menu = App.components.chatview.createPopupMenu(items);
    menu.style.left = Math.min(e.clientX, window.innerWidth - 235) + 'px';
    menu.style.top = Math.min(e.clientY, window.innerHeight - 250) + 'px';
    document.body.appendChild(menu);

    menu.addEventListener('click', async ev => {
      ev.stopPropagation();
      const btn = ev.target.closest('[data-a]');
      const a = btn && btn.dataset.a;
      App.components.chatview.closeMenu();
      const done = () => { lastRenderSig = ''; render(App.store.state.filter); };
      if (a === 'pin') App.store.togglePin(chat.id).then(done);
      else if (a === 'mute') App.store.toggleMute(chat.id).then(done);
      else if (a === 'read') App.store.clearUnread(chat.id).then(done);
      else if (a === 'del_me' || a === 'del_all' || a === 'del_group' || a === 'del_channel') {
        const msg = a === 'del_group'
          ? (en ? 'Delete this group?' : 'Удалить эту группу?')
          : (a === 'del_channel'
            ? (en ? 'Delete this channel?' : 'Удалить этот канал?')
            : (a === 'del_all'
              ? (en ? 'Delete chat for both?' : 'Удалить этот чат у обоих?')
              : (en ? 'Delete chat for yourself?' : 'Удалить этот чат у себя?')));
        if (!confirm(msg)) return;
        const scope = a === 'del_me' ? 'me' : 'all';

        if (App.store.state.activeId === chat.id && App.components.settings && App.components.settings.close) {
          App.components.settings.close();
        }
        animateRowOut(rowEl, async () => {
          try {
            if (Array.isArray(App.store.state.chats)) {
              App.store.state.chats = App.store.state.chats.filter(c => c.id !== chat.id);
            }
            done();
            await App.api.deleteChat(chat.id, scope);
            App.utils.toast(a === 'del_group' ? 'Группа удалена' : (a === 'del_channel' ? 'Канал удалён' : 'Чат удалён'));
          } catch (err) {
            App.utils.toast(err.message || 'Ошибка удаления');
          }
        });
      }
    });
  }

  function triggerGlobalSearch(val) {
    clearTimeout(searchTimer);
    const trimmed = String(val || '').trim();
    if (!trimmed) {
      globalUsers = [];
      globalRooms = [];
      return;
    }
    searchTimer = setTimeout(async () => {
      try {
        const res = await App.api.userSearch(trimmed);
        globalUsers = (res && res.users) || [];
        globalRooms = (res && res.rooms) || [];
        lastRenderSig = '';
        render(App.store.state.filter);
      } catch (err) {}
    }, 180);
  }

  function ensureSearchWired() {
    if (searchBound) return;
    const inp = $('search') || $('searchBox') || document.querySelector('#sidebar input');
    if (!inp) return;
    searchBound = true;
    inp.addEventListener('input', e => {
      const val = e.target.value;
      lastRenderSig = '';
      render(val);
      triggerGlobalSearch(val);
    });
  }

  function buildSignature(q, chats) {
    const activeId = App.store.state.activeId || '';
    const tab = App.store.state.tab || 'all';
    const chatPart = chats.map(c => {
      const lm = App.store.lastMessage(c);
      return [c.id, c.name, c.avatar ? 1 : 0, c.pinned ? 1 : 0, c.muted ? 1 : 0, c.unread || 0, lm ? (lm.mid || lm.text) : '', lm ? lm.time : ''].join(':');
    }).join('|');
    const gPart = globalUsers.map(u => u.id).join(',') + ';' + globalRooms.map(r => r.id).join(',');
    return [q, activeId, tab, chatPart, gPart].join('~');
  }

  function render(filter) {
    ensureSearchWired();
    App.store.state.filter = filter == null ? App.store.state.filter : filter;
    const raw = String(App.store.state.filter || '').trim();
    const q = raw.toLowerCase();
    const cleanQ = q.replace(/^@+/, '');
    const en = isEn();
    const list = $('chatlist');
    if (!list) return;

    const allMy = App.store.sortedChats();
    const chats = !q
      ? allMy
      : (q.startsWith('@') && !cleanQ)
        ? []
        : allMy.filter(c =>
            c.name.toLowerCase().includes(cleanQ) ||
            (c.subtitle || '').toLowerCase().includes(cleanQ) ||
            App.store.getMessages(c.id).some(m => (m.text || '').toLowerCase().includes(cleanQ)));

    const sig = buildSignature(q, chats);
    if (sig === lastRenderSig && list.children.length > 0) return;
    lastRenderSig = sig;

    list.innerHTML = '';

    const pinned = chats.filter(c => c.pinned), rest = chats.filter(c => !c.pinned);
    if (pinned.length) {
      list.appendChild(App.utils.el('<div class="pin-sep">' + (en ? 'Pinned' : 'Закреплённые') + '</div>'));
      pinned.forEach(c => list.appendChild(mountRow(c)));
    }
    rest.forEach(c => list.appendChild(mountRow(c)));

    if (q && globalUsers.length) {
      list.appendChild(App.utils.el('<div class="pin-sep">' + (en ? 'People' : 'Найденные люди') + '</div>'));
      globalUsers.forEach(u => {
        const uRow = document.createElement('div');
        uRow.className = 'chat';
uRow.style.cssText = 'display:flex !important;flex-direction:row !important;align-items:center !important;gap:12px !important;padding:10px 12px !important;cursor:pointer;';
uRow.innerHTML =
avaHtml(u, 'a50') +
'' +
'' + esc(u.name) + '' +
'@' + esc(u.username) + '' +
'';
uRow.addEventListener('click', async () => {
try {
const d = await App.api.createChat({ type: 'dm', username: u.username });
const inp = $('search') || $('searchBox') || document.querySelector('#sidebar input');
if (inp) inp.value = '';
globalUsers = [];
globalRooms = [];
lastRenderSig = '';
await App.store.loadChats();
render('');
App.components.chatview.open(d.chat.id);
} catch (err) {
App.utils.toast(err.message);
}
});
list.appendChild(uRow);
});
}
if (q && globalRooms.length) {
list.appendChild(App.utils.el('' + (en ? 'Channels & Groups' : 'Каналы и группы') + ''));
globalRooms.forEach(r => {
const rRow = document.createElement('div');
rRow.className = 'chat';
rRow.style.cssText = 'display:flex !important;flex-direction:row !important;align-items:center !important;gap:12px !important;padding:10px 12px !important;cursor:pointer;';
rRow.innerHTML =
avaHtml(r, 'a50') +
'' +
'' + esc(r.name) + '' +
'' +
(r.type === 'channel' ? (en ? 'Channel • Join' : 'Канал • Подписаться') : (en ? 'Group • Join' : 'Группа • Вступить')) +
'' +
'';
rRow.addEventListener('click', async () => {
try {
const d = await App.api.joinChat(r.id);
const inp = $('search') || $('searchBox') || document.querySelector('#sidebar input');
if (inp) inp.value = '';
globalUsers = [];
globalRooms = [];
lastRenderSig = '';
await App.store.loadChats();
render('');
App.components.chatview.open(d.chat.id);
} catch (err) {
App.utils.toast(err.message);
}
});
list.appendChild(rRow);
});
}
if (!chats.length && (!q || (!globalUsers.length && !globalRooms.length))) {
if (q) {
const box = document.createElement('div');
box.style.cssText = 'display:flex !important;flex-direction:column !important;align-items:center !important;justify-content:center !important;text-align:center !important;padding:52px 24px !important;width:100% !important;box-sizing:border-box !important;';
box.innerHTML =
'' +
'' +
'' +
'' +
(en ? 'Nothing found' : 'Ничего не найдено') +
'' +
'' +
(en ? 'Try changing your query (min 3 letters or 4 digits)' : 'Попробуйте изменить запрос (от 3 букв или 4 цифр)') +
'';
list.appendChild(box);
} else {
const box = document.createElement('div');
box.style.cssText = 'display:flex !important;flex-direction:column !important;align-items:center !important;justify-content:center !important;text-align:center !important;padding:48px 22px !important;gap:10px !important;width:100% !important;box-sizing:border-box !important;';
box.innerHTML =
'' + icon('edit') + '' +
'' + (en ? 'No chats yet' : 'Пока нет чатов') + '' +
'' +
(en ? 'Search people by @username or phone above, or create a group/channel' : 'Найдите друзей по @username или телефону в поиске сверху либо создайте группу или канал') +
'' +
'' +
(en ? '+ Create Group or Channel' : '+ Создать группу или канал') +
'';
list.appendChild(box);
const btn = $('emptyCreateBtn');
if (btn) btn.addEventListener('click', () => App.components.newchat.open());
}
}
}
function mountRow(chat) {
const row = App.utils.el(rowHtml(chat));
row.addEventListener('click', () => App.components.chatview.open(chat.id));
row.addEventListener('contextmenu', e => rowMenu(e, chat, row));
return row;
}
function bindSearch() { ensureSearchWired(); }
return { render, bindSearch };
})();
/* ================= components/chatview.js — Exact Avatar Sync + Multi-Select Forward Modal ================= */
'use strict';
window.App = window.App || {};
App.components = App.components || {};

App.components.chatview = (() => {
  const { $, esc, icon, avatar } = App.utils;
  let searchState = null;
  let pollTimer = null;
  let menuOpenedAt = 0;

  function pane() { return $('chatpane'); }
  function isEn() { return localStorage.getItem('looma_lang') === 'en'; }

  function stopPoll() {
    if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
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
    return en
      ? (monthsEn[d.getMonth()] + ' ' + d.getDate())
      : (d.getDate() + ' ' + monthsRu[d.getMonth()]);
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

      btn.innerHTML =
        '<span style="width:28px;height:28px;border-radius:8px;background:' + badgeBg + ';color:' + badgeColor + ';display:flex;align-items:center;justify-content:center;flex-shrink:0;">' +
          icon(item.icon, 'sm') +
        '</span>' +
        '<span style="flex:1;overflow:hidden;text-overflow:ellipsis;">' + esc(item.label) + '</span>';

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
    if (!row) {
      if (onDone) onDone();
      return;
    }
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
    setTimeout(() => {
      row.remove();
      if (onDone) onDone();
    }, 350);
  }

  function closeChatPaneAnimated() {
    stopPoll();
    App.store.setActive(null);
    const en = isEn();
    const p = pane();
    if (!p) return;
    const finish = () => {
      p.innerHTML =
        '<div id="welcome">' +
          '<div class="ball">' + icon('logo', 'lg') + '</div>' +
          '<p id="welcomeText">' + (en ? 'Select a chat to start messaging in Looma' : 'Выберите чат, чтобы начать общение в Looma') + '</p>' +
        '</div>';
    };
    if (App.animations && App.animations.slideClosePane) {
      App.animations.slideClosePane(finish);
    } else {
      p.classList.remove('open');
      finish();
    }
  }

  function buildHeaderAvaStyle(chat) {
    if (chat.avatar) {
      return 'background-image:url(' + chat.avatar + ') !important;background-size:cover !important;background-position:center !important;color:transparent !important;';
    }
    return 'background:' + esc(chat.color || '#6c47ff') + ' !important;color:#fff !important;';
  }

  function open(id) {
    const chat = App.store.getChat(id);
    if (!chat) return;
    const en = isEn();
    stopPoll();
    App.store.setActive(id);
    if (App.components.infopanel && App.components.infopanel.close) App.components.infopanel.close();
    searchState = null;

    const avaStyle = buildHeaderAvaStyle(chat);

    pane().innerHTML =
      '<div id="cheader">' +
        '<button class="iconbtn" id="mobBackBtn" title="Назад">' + icon('back') + '</button>' +
        '<div class="avatar a44" data-info style="' + avaStyle + '">' + App.utils.initials(chat.name) + '</div>' +
        '<div id="ctitle" data-info><div class="name">' + esc(chat.name) + '</div>' +
        '<div class="status" id="cstatus">' + esc(chat.status || chat.subtitle || '') + '</div></div>' +
        '<button type="button" class="iconbtn" id="hSearch" title="' + (en ? 'Search in chat' : 'Поиск в чате') + '">' + icon('search') + '</button>' +
        '<button type="button" class="iconbtn" id="hMore" title="' + (en ? 'Menu' : 'Меню') + '">' + icon('more') + '</button>' +
      '</div>' +
      '<div id="chatsearch"><input id="csInput" placeholder="' + (en ? 'Search in conversation…' : 'Поиск по сообщениям…') + '">' +
      '<span class="count" id="csCount"></span>' +
      '<button class="iconbtn" id="csClose" title="' + (en ? 'Close' : 'Закрыть') + '">' + icon('close') + '</button></div>' +
      '<div id="messages"><div id="msgsInner"></div></div>' +
      '<div id="replybar"><div style="flex:1;min-width:0">' +
        '<div class="rsender" id="rsSender"></div><div class="rtext" id="rsText"></div></div>' +
        '<button class="iconbtn" id="rsClose" title="' + (en ? 'Cancel reply' : 'Отменить ответ') + '">' + icon('close') + '</button></div>' +
      '<div id="inputbar"></div>';

    pane().classList.remove('closing');
    pane().classList.add('open');

    if ($('mobBackBtn')) {
      $('mobBackBtn').addEventListener('click', () => {
        closeChatPaneAnimated();
        App.components.chatlist.render(App.store.state.filter);
      });
    }

    document.querySelectorAll('[data-info]').forEach(el =>
      el.addEventListener('click', () => {
        if (App.components.infopanel && App.components.infopanel.open) App.components.infopanel.open(chat.id);
      }));
    if ($('hSearch')) $('hSearch').addEventListener('click', toggleSearch);
    if ($('csClose')) $('csClose').addEventListener('click', toggleSearch);
    if ($('csInput')) {
      $('csInput').addEventListener('input', e => runSearch(chat, e.target.value));
      $('csInput').addEventListener('keydown', e => { if (e.key === 'Enter') nextMatch(1); });
    }
    if ($('hMore')) {
      $('hMore').addEventListener('click', e => {
        e.preventDefault();
        e.stopPropagation();
headerMenu(e, chat);
});
}
if ($('rsClose')) $('rsClose').addEventListener('click', () => App.components.inputbar.clearReply());
renderMessages(chat);
App.components.inputbar.mount($('inputbar'), chat);
App.store.clearUnread(chat.id);
chat.unread = 0;
chat.unreadCount = 0;
if (App.markChatReadLocal) App.markChatReadLocal(chat.id);
App.components.chatlist.render(App.store.state.filter);
startPoll(chat);
App.store.loadMessages(chat.id).then(() => {
if (App.store.state.activeId === chat.id) renderMessages(chat);
}).catch(() => {});
}
function startPoll(chat) {
stopPoll();
const tick = async () => {
if (App.store.state.activeId !== chat.id) { stopPoll(); return; }
try {
const freshChat = App.store.getChat(chat.id);
if (freshChat) {
const hAva = document.querySelector('#cheader .avatar');
if (hAva) {
if (freshChat.avatar) {
hAva.style.setProperty('background-image', 'url(' + freshChat.avatar + ')', 'important');
hAva.style.setProperty('background-size', 'cover', 'important');
hAva.style.setProperty('background-position', 'center', 'important');
hAva.style.setProperty('color', 'transparent', 'important');
} else {
hAva.style.removeProperty('background-image');
hAva.style.setProperty('background', freshChat.color || '#6c47ff', 'important');
hAva.style.setProperty('color', '#fff', 'important');
}
}
const hName = document.querySelector('#ctitle .name');
if (hName && hName.textContent !== freshChat.name) hName.textContent = freshChat.name;
chat.status = freshChat.status;
chat.subtitle = freshChat.subtitle;
}
const d = await App.api.messages(chat.id, 0);
const serverMsgs = (d && d.messages) || [];
const inner = $('msgsInner');
if (!inner) return;
const validIds = new Set(serverMsgs.map(m => m.mid || m.id).filter(Boolean));
let changed = false;
inner.querySelectorAll('.msg[data-mid]').forEach(el => {
const domMid = el.dataset.mid;
if (domMid && !domMid.startsWith('temp_') && !validIds.has(domMid)) {
removeBubbleAnimated(el);
const list = App.store.getMessages(chat.id);
const idx = list.findIndex(x => (x.mid || x.id) === domMid);
if (idx >= 0) list.splice(idx, 1);
changed = true;
}
});
App.store.mergeMessages(chat.id, serverMsgs);
for (const m of serverMsgs) {
const mid = m.mid || m.id;
if (mid && !inner.querySelector('.msg[data-mid="' + mid + '"]')) {
appendMessage(chat, m);
changed = true;
}
}
if (changed) {
App.store.clearUnread(chat.id);
chat.unread = 0;
chat.unreadCount = 0;
if (App.markChatReadLocal) App.markChatReadLocal(chat.id);
App.components.chatlist.render(App.store.state.filter);
}
const ty = await App.api.getTyping(chat.id);
renderTyping(chat, (ty && ty.typing) || []);
} catch (e) {}
};
pollTimer = setInterval(tick, 1500);
}
function renderTyping(chat, typing) {
const s = $('cstatus');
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
const btnEl = e.currentTarget || $('hMore');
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
function renderMessages(chat) {
const inner = $('msgsInner');
if (!inner) return;
inner.innerHTML = '';
let lastLabel = '';
for (const m of App.store.getMessages(chat.id)) {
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
const inner = $('msgsInner');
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
try { navigator.clipboard.writeText(m.text); App.utils.toast(en ? 'Copied' : 'Скопировано'); }
catch (err) {}
}
if (a === 'del_me' || a === 'del_all') {
const scope = a === 'del_me' ? 'me' : 'all';
const targetMid = m.mid || m.id;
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
const back = $('modalback');
const en = isEn();
const isLight = document.documentElement.getAttribute('data-theme') === 'light';
const bg = isLight ? '#ffffff' : '#161926';
const fg = isLight ? '#111827' : '#f3f4f6';
const subFg = isLight ? '#6b7280' : '#8e95a5';
const brd = isLight ? 'rgba(0,0,0,0.09)' : 'rgba(255,255,255,0.08)';
const inpBg = isLight ? '#f1f5f9' : '#0f121c';
back.innerHTML = '';
back.style.cssText = 'position:fixed !important;inset:0 !important;z-index:999998 !important;background:rgba(0,0,0,0.65) !important;backdrop-filter:blur(6px) !important;display:flex !important;align-items:center !important;justify-content:center !important;padding:14px !important;box-sizing:border-box !important;';
back.classList.add('open');
const selectedIds = new Set();
let tab = 'all';
let q = '';
const card = document.createElement('div');
card.style.cssText = 'width:100% !important;max-width:390px !important;height:80vh !important;max-height:640px !important;background:' + bg + ' !important;color:' + fg + ' !important;border:1px solid ' + brd + ' !important;border-radius:20px !important;box-shadow:0 24px 60px rgba(0,0,0,0.65) !important;display:flex !important;flex-direction:column !important;overflow:hidden !important;';
const topWrap = document.createElement('div');
topWrap.style.cssText = 'display:flex !important;flex-direction:column !important;gap:10px !important;padding:14px 16px 0 !important;border-bottom:1px solid ' + brd + ' !important;flex-shrink:0 !important;';
const headRow = document.createElement('div');
headRow.style.cssText = 'display:flex !important;flex-direction:row !important;align-items:center !important;justify-content:space-between !important;';
headRow.innerHTML = '' + (en ? 'Forward message' : 'Переслать сообщение') + '';
const closeBtn = document.createElement('button');
closeBtn.type = 'button';
closeBtn.style.cssText = 'width:30px !important;height:30px !important;border:none !important;border-radius:50% !important;background:rgba(128,128,128,0.16) !important;color:inherit !important;display:flex !important;align-items:center !important;justify-content:center !important;cursor:pointer !important;';
closeBtn.innerHTML = icon('close', 'sm');
headRow.appendChild(closeBtn);
const searchBox = document.createElement('div');
searchBox.style.cssText = 'position:relative !important;display:flex !important;align-items:center !important;';
searchBox.innerHTML = '' + icon('search', 'sm') + '';
const sInp = document.createElement('input');
sInp.placeholder = en ? 'Search chat or channel' : 'Найти чат или канал';
sInp.style.cssText = 'width:100% !important;padding:9px 12px 9px 34px !important;border-radius:11px !important;border:1px solid ' + brd + ' !important;background:' + inpBg + ' !important;color:' + fg + ' !important;font-size:13.5px !important;outline:none !important;box-sizing:border-box !important;';
searchBox.appendChild(sInp);
const tabsRow = document.createElement('div');
tabsRow.style.cssText = 'display:flex !important;flex-direction:row !important;gap:18px !important;padding-top:2px !important;';
const mkTab = (id, label) => {
const t = document.createElement('button');
t.type = 'button';
t.textContent = label;
t.style.cssText = 'background:none !important;border:none !important;padding:6px 2px 8px !important;font-size:13.5px !important;font-weight:700 !important;cursor:pointer !important;border-bottom:2.5px solid transparent !important;color:' + subFg + ' !important;';
t.onclick = () => { tab = id; updateTabs(); renderList(); };
return t;
};
const tAll = mkTab('all', en ? 'All' : 'Все');
const tNew = mkTab('new', en ? 'Recent' : 'Новые');
tabsRow.append(tAll, tNew);
const updateTabs = () => {
[tAll, tNew].forEach(b => {
const active = (b === tAll && tab === 'all') || (b === tNew && tab === 'new');
b.style.setProperty('color', active ? 'var(--accent, #8b5cf6)' : subFg, 'important');
b.style.setProperty('border-bottom-color', active ? 'var(--accent, #8b5cf6)' : 'transparent', 'important');
});
};
updateTabs();
topWrap.append(headRow, searchBox, tabsRow);
const list = document.createElement('div');
list.style.cssText = 'flex:1 !important;display:flex !important;flex-direction:column !important;overflow-y:auto !important;padding:6px 8px !important;gap:2px !important;';
const footer = document.createElement('div');
footer.style.cssText = 'display:none !important;padding:10px 14px !important;border-top:1px solid ' + brd + ' !important;background:' + bg + ' !important;flex-shrink:0 !important;';
const sendBtn = document.createElement('button');
sendBtn.type = 'button';
sendBtn.style.cssText = 'width:100% !important;padding:11px !important;border:none !important;border-radius:12px !important;background:var(--accent, #6c5ce7) !important;color:#ffffff !important;font-weight:700 !important;font-size:14px !important;cursor:pointer !important;';
footer.appendChild(sendBtn);
const closeModal = () => {
back.classList.remove('open');
back.style.cssText = '';
back.innerHTML = '';
};
closeBtn.onclick = closeModal;
const updateFooter = () => {
if (selectedIds.size > 0) {
footer.style.setProperty('display', 'block', 'important');
sendBtn.textContent = (en ? 'Forward (' : 'Переслать (') + selectedIds.size + ')';
} else {
footer.style.setProperty('display', 'none', 'important');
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
row.style.cssText = 'display:flex !important;flex-direction:row !important;align-items:center !important;gap:12px !important;padding:8px 10px !important;border-radius:12px !important;cursor:pointer !important;flex-shrink:0 !important;';
const avaStyle = c.avatar
? 'background-image:url(' + c.avatar + ') !important;background-size:cover !important;background-position:center !important;color:transparent !important;'
: 'background:' + esc(c.color || '#6c5ce7') + ' !important;color:#ffffff !important;';
const checkCircle =
'' +
(isSel ? icon('check', 'sm') : '') +
'';
const avaCircle =
'' +
App.utils.initials(c.name) +
'';
const textCol =
'' +
'' + esc(c.name) + '' +
'' + esc(c.subtitle || (en ? 'last seen recently' : 'был(а) недавно')) + '' +
'';
row.innerHTML = checkCircle + avaCircle + textCol;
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
back.appendChild(card);
back.onclick = ev => { if (ev.target === back) closeModal(); };
}
function showTyping(on, realStatus) {
const s = $('cstatus');
if (!s) return;
if (on) { s.textContent = isEn() ? 'typing...' : 'печатает...'; s.classList.add('typing'); }
else { s.textContent = realStatus || ''; s.classList.remove('typing'); }
}
function toggleSearch() {
const bar = $('chatsearch');
if (!bar) return;
bar.classList.toggle('
open');
if (bar.classList.contains('open')) $('csInput').focus();
else { searchState = null; clearHighlights(); }
}
function clearHighlights() {
App.utils.$$('.msg.hl').forEach(x => x.classList.remove('hl'));
const c = $('csCount');
if (c) c.textContent = '';
}
function runSearch(chat, q) {
clearHighlights();
q = q.trim().toLowerCase();
if (!q) { searchState = null; return; }
const matches = [];
App.utils.$$('#msgsInner .msg').forEach(el => {
const m = App.store.findMessage(chat.id, el.dataset.mid);
if (m && (m.text || '').toLowerCase().includes(q)) matches.push(el.dataset.mid);
});
searchState = { matches, idx: -1 };
$('csCount').textContent = matches.length ? '0 / ' + matches.length : (isEn() ? 'no results' : 'нет совпадений');
if (matches.length) nextMatch(1);
}
function nextMatch(dir) {
if (!searchState || !searchState.matches.length) return;
searchState.idx = (searchState.idx + dir + searchState.matches.length) % searchState.matches.length;
App.utils.$$('.msg.hl').forEach(x => x.classList.remove('hl'));
const mid = searchState.matches[searchState.idx];
const el = document.querySelector('#msgsInner .msg[data-mid="' + mid + '"]');
if (el) {
el.classList.add('hl');
el.scrollIntoView({ block: 'center', behavior: 'smooth' });
$('csCount').textContent = (searchState.idx + 1) + ' / ' + searchState.matches.length;
}
}
function scrollBottom() {
const box = $('messages');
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
