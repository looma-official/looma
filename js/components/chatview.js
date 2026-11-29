'use strict';
window.App = window.App || {};
App.components = App.components || {};

App.components.chatview = (() => {
  const { $, esc, icon, avatar } = App.utils;
  let searchState = null;
  let pollTimer = null;

  function pane() { return $('chatpane'); }
  function isEn() { return localStorage.getItem('looma_lang') === 'en'; }

  function stopPoll() {
    if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
  }

  function removeBubbleAnimated(el) {
    if (!el || el.dataset.removing) return;
    el.dataset.removing = '1';
    el.style.transition = 'opacity 0.25s ease, transform 0.25s ease, max-height 0.28s ease, margin 0.28s ease, padding 0.28s ease';
    el.style.opacity = '0';
    el.style.transform = 'scale(0.85) translateY(-6px)';
    el.style.maxHeight = '0px';
    el.style.marginTop = '0px';
    el.style.marginBottom = '0px';
    el.style.paddingTop = '0px';
    el.style.paddingBottom = '0px';
    el.style.overflow = 'hidden';
    setTimeout(() => el.remove(), 270);
  }

  function open(id) {
    const chat = App.store.getChat(id);
    if (!chat) return;
    const en = isEn();
    stopPoll();
    App.store.setActive(id);
    if (App.components.infopanel && App.components.infopanel.close) App.components.infopanel.close();
    searchState = null;

    const avaStyle = chat.avatar
      ? 'background-image:url(' + chat.avatar + ');background-size:cover;background-position:center;color:transparent;'
      : 'background:' + esc(chat.color || '#6c5ce7') + ';';

    pane().innerHTML =
      '<div id="cheader">' +
        '<button class="iconbtn" id="mobBackBtn" title="Назад">' + icon('back') + '</button>' +
        '<div class="avatar ' + (chat.grad || 'g2') + ' a44" data-info style="' + avaStyle + '">' + App.utils.initials(chat.name) + '</div>' +
        '<div id="ctitle" data-info><div class="name">' + esc(chat.name) + '</div>' +
        '<div class="status" id="cstatus">' + esc(chat.status || chat.subtitle || '') + '</div></div>' +
        '<button class="iconbtn" id="hSearch" title="' + (en ? 'Search in chat' : 'Поиск в чате') + '">' + icon('search') + '</button>' +
        '<button class="iconbtn" id="hMore" title="' + (en ? 'Info & Members' : 'Инфо и участники') + '">' + icon('more') + '</button>' +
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
        stopPoll();
        App.store.setActive(null);
        const done = () => App.components.chatlist.render(App.store.state.filter);
        if (App.animations && App.animations.slideClosePane) {
          App.animations.slideClosePane(done);
        } else {
          pane().classList.remove('open');
          done();
        }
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
    if ($('hMore')) $('hMore').addEventListener('click', e => headerMenu(e, chat));
    if ($('rsClose')) $('rsClose').addEventListener('click', () => App.components.inputbar.clearReply());

    renderMessages(chat);
    App.components.inputbar.mount($('inputbar'), chat);
    App.store.clearUnread(chat.id);
    chat.unread = 0;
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
          App.components.chatlist.render(App.store.state.filter);
        }

        const ty = await App.api.getTyping(chat.id);
        renderTyping(chat, (ty && ty.typing) || []);
      } catch (e) {}
    };
    pollTimer = setInterval(tick, 1100);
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
    e.stopPropagation();
    closeMenu();
    const en = isEn();
    const menu = App.utils.el(
      '<div class="ctxmenu">' +
        '<button data-a="info">' + icon('search') + (en ? 'Info & Members' : 'Инфо и участники') + '</button>' +
        '<button data-a="mute">' + icon('mute') + (chat.muted ? (en ? 'Unmute' : 'Включить звук') : (en ? 'Mute' : 'Без звука')) + '</button>' +
      '</div>');
    const r = e.currentTarget.getBoundingClientRect();
    menu.style.top = (r.bottom + 6) + 'px';
    menu.style.right = (window.innerWidth - r.right) + 'px';
    $('overlay').appendChild(menu);
    menu.addEventListener('click', ev => {
      const a = ev.target.closest('button') && ev.target.closest('button').dataset.a;
      closeMenu();
      if (a === 'info') App.components.infopanel.open(chat.id);
      if (a === 'mute') {
        App.store.toggleMute(chat.id).then(() => {
          open(chat.id);
          App.components.chatlist.render(App.store.state.filter);
        });
      }
    });
  }

  function renderMessages(chat) {
    const inner = $('msgsInner');
    const en = isEn();
    if (!inner) return;
    inner.innerHTML = '<div class="datebubble">' + (en ? 'Today' : 'Сегодня') + '</div>';
    for (const m of App.store.getMessages(chat.id)) {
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
    const b = App.components.bubbles.render(chat, m);
    wireBubble(b, chat, m);
    inner.appendChild(b);
    App.components.bubbles.animateTicks(b);
    scrollBottom();
  }

  function wireBubble(bubbleEl, chat, m) {
    bubbleEl.addEventListener('contextmenu', e => {
      e.preventDefault();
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
    closeMenu();
    const en = isEn();
    const canCopy = m.kind === 'text' && m.text;
    const own = m.from === (App.me && App.me.username) || m.out;
    const isChanAdmin = chat.type === 'channel' && chat.canPost;
    const canDeleteForAll = own || isChanAdmin;

    const menu = App.utils.el(
      '<div class="ctxmenu">' +
        '<button data-a="reply">' + icon('back') + (en ? 'Reply' : 'Ответить') + '</button>' +
'' + icon('send') + (en ? 'Forward' : 'Переслать') + '' +
(canCopy ? '' + icon('check') + (en ? 'Copy text' : 'Копировать') + '' : '') +
'' + icon('close') + (en ? 'Delete for me' : 'Удалить у себя') + '' +
(canDeleteForAll ? '' + icon('close') + (en ? 'Delete for everyone' : 'Удалить у всех') + '' : '') +
'');
menu.style.left = Math.min(e.clientX, window.innerWidth - 215) + 'px';
menu.style.top = Math.min(e.clientY, window.innerHeight - 250) + 'px';
$('overlay').appendChild(menu);
menu.addEventListener('click', async ev => {
const btn = ev.target.closest('button');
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
back.classList.add('open');
back.innerHTML =
'' + (en ? 'Forward to…' : 'Переслать…') + '' +
App.store.sortedChats().map(c =>
'' + avatar(c, 'a44') +
'' + esc(c.name) + '').join('') +
'';
back.querySelectorAll('.frow').forEach(row =>
row.addEventListener('click', async () => {
const to = App.store.getChat(row.dataset.id);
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
App.utils.toast((en ? 'Forwarded to ' : 'Переслано в ') + to.name);
if (App.store.state.activeId === to.id) appendMessage(to, saved);
App.components.chatlist.render(App.store.state.filter);
} catch (err) {
App.utils.toast(err.message);
}
back.classList.remove('open');
}));
back.onclick = ev => { if (ev.target === back) back.classList.remove('open'); };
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
bar.classList.toggle('open');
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
App.utils.$$('.ctxmenu').forEach(x => x.remove());
}
document.addEventListener('click', e => {
if (!e.target.closest('.ctxmenu')) closeMenu();
});
return {
open, renderMessages, appendMessage, showTyping,
closeMenu, scrollBottom, toggleSearch, stopPoll
};
})();
