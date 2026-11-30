/* ================= components/chatlist.js — Built-in Global Search + Smart Group/Channel Delete + Smooth Exit ================= */
'use strict';
window.App = window.App || {};
App.components = App.components || {};

App.components.chatlist = (() => {
  const { $, esc, icon, initials } = App.utils;
  let globalUsers = [];
  let globalRooms = [];
  let searchTimer = null;
  let searchBound = false;

  function isEn() { return localStorage.getItem('looma_lang') === 'en'; }

  function avaHtml(item, cls) {
    if (item.avatar) {
      return '<div class="avatar ' + cls + '" style="background-image:url(' + item.avatar + ');background-size:cover;background-position:center;color:transparent;">' + initials(item.name) + '</div>';
    }
    return '<div class="avatar ' + cls + '" style="background:' + esc(item.color || '#6c47ff') + '">' + initials(item.name) + '</div>';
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
      if (cb) cb();
    }, 350);
  }

  function rowMenu(e, chat, rowEl) {
    e.preventDefault();
    e.stopPropagation();
    App.components.chatview.closeMenu();
    const en = isEn();
    const isSaved = chat.id.startsWith('c_saved_');
    const isGroup = chat.type === 'group' && !isSaved;
    const isChannel = chat.type === 'channel';
    const isDm = chat.type === 'dm';

    let delHtml = '';
    if (isDm) {
      delHtml =
        '<hr><button data-a="del_me" class="danger">' + icon('close') + (en ? 'Delete for me' : 'Удалить чат у себя') + '</button>' +
        '<button data-a="del_all" class="danger">' + icon('close') + (en ? 'Delete for both' : 'Удалить чат у обоих') + '</button>';
    } else if (isGroup) {
      delHtml = '<hr><button data-a="del_group" class="danger">' + icon('close') + (en ? 'Delete group' : 'Удалить группу') + '</button>';
    } else if (isChannel) {
      delHtml = '<hr><button data-a="del_channel" class="danger">' + icon('close') + (en ? 'Delete channel' : 'Удалить канал') + '</button>';
    }

    const menu = App.utils.el(
      '<div class="ctxmenu" style="position:fixed;z-index:99999;pointer-events:auto;display:flex;flex-direction:column;">' +
        '<button data-a="pin">' + icon('pin') + (chat.pinned ? (en ? 'Unpin' : 'Открепить') : (en ? 'Pin to top' : 'Закрепить')) + '</button>' +
        '<button data-a="mute">' + icon('mute') + (chat.muted ? (en ? 'Unmute' : 'Включить звук') : (en ? 'Mute' : 'Без звука')) + '</button>' +
        '<button data-a="read">' + icon('check-double') + (en ? 'Mark as read' : 'Прочитано') + '</button>' +
        delHtml +
      '</div>');
    menu.style.left = Math.min(e.clientX, window.innerWidth - 215) + 'px';
    menu.style.top = Math.min(e.clientY, window.innerHeight - 230) + 'px';
    document.body.appendChild(menu);

    menu.addEventListener('click', async ev => {
      ev.stopPropagation();
      const a = ev.target.closest('button') && ev.target.closest('button').dataset.a;
      App.components.chatview.closeMenu();
      const done = () => render(App.store.state.filter);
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
      render(val);
      triggerGlobalSearch(val);
    });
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
    list.innerHTML = '';

    const allMy = App.store.sortedChats();
    const chats = !q
      ? allMy
      : (q.startsWith('@') && !cleanQ)
        ? []
        : allMy.filter(c =>
            c.name.toLowerCase().includes(cleanQ) ||
            (c.subtitle || '').toLowerCase().includes(cleanQ) ||
            App.store.getMessages(c.id).some(m => (m.text || '').toLowerCase().includes(cleanQ)));

    const pinned = chats.filter(c => c.pinned), rest = chats.filter(c => !c.pinned);
    if (pinned.length) {
      list.appendChild(App.utils.el('<div class="pin-sep">' + (en ? 'Pinned' : 'Закреплённые') + '</div>'));
      pinned.forEach(c => list.appendChild(mountRow(c)));
    }
    rest.forEach(c => list.appendChild(mountRow(c)));

    if (q && globalUsers.length) {
      list.appendChild(App.utils.el('<div class="pin-sep">' + (en ? 'People' : 'Найденные люди') + '</div>'));
      globalUsers.forEach(u => {
        const uRow = App.utils.el(
          '<div class="chat">' +
            avaHtml(u, 'a50') +
            '<div class="info"><div class="top"><span class="name">' + esc(u.name) + '</span></div>' +
            '<div class="bottom"><span class="snippet" style="color:var(--accent)">@' + esc(u.username) + '</span></div></div>' +
          '</div>'
        );
        uRow.addEventListener('click', async () => {
          try {
            const d = await App.api.createChat({ type: 'dm', username: u.username });
            const inp = $('search') || $('searchBox') || document.querySelector('#sidebar input');
            if (inp) inp.value = '';
            globalUsers = [];
            globalRooms = [];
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
const rRow = App.utils.el(
'' +
avaHtml(r, 'a50') +
'' + esc(r.name) + '' +
'' +
(r.type === 'channel' ? (en ? 'Channel • Join' : 'Канал • Подписаться') : (en ? 'Group • Join' : 'Группа • Вступить')) +
'' +
''
);
rRow.addEventListener('click', async () => {
try {
const d = await App.api.joinChat(r.id);
const inp = $('search') || $('searchBox') || document.querySelector('#sidebar input');
if (inp) inp.value = '';
globalUsers = [];
globalRooms = [];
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
list.innerHTML =
'' +
'🔍' +
'' + (en ? 'Nothing found' : 'Ничего не найдено') + '' +
'' + (en ? 'Enter at least 3 letters of @username or 4 digits of phone' : 'Введите минимум 3 буквы ника/имени или 4 цифры телефона') + '' +
'';
} else {
list.innerHTML =
'' +
'💬' +
'' + (en ? 'No chats yet' : 'Пока нет чатов') + '' +
'' +
(en ? 'Search people by @username or phone above, or create a group/channel' : 'Найдите друзей по @username или телефону в поиске сверху либо создайте группу или канал') +
'' +
'' +
(en ? '+ Create Group or Channel' : '+ Создать группу или канал') +
'' +
'';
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
