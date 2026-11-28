'use strict';
window.App = window.App || {};
App.components = App.components || {};

App.components.infopanel = (() => {
  const { $, esc, icon, initials, fmtSize, fmtDur } = App.utils;
  let isEditing = false;
  let nextAvatar = undefined;
  let activeTab = 'members';
  let memberFilter = '';

  function isEn() { return localStorage.getItem('looma_lang') === 'en'; }

  function injectStyles() {
    let st = document.getElementById('tg-ip-styles');
    if (!st) {
      st = document.createElement('style');
      st.id = 'tg-ip-styles';
      document.head.appendChild(st);
    }
    st.textContent = [
      '.tg-ip-drawer { position: fixed !important; top: 0 !important; right: 0 !important; bottom: 0 !important; width: 380px !important; max-width: 100vw !important; background: var(--bg, #0f121c) !important; border-left: 1px solid var(--border, rgba(255,255,255,0.08)) !important; z-index: 120 !important; display: flex !important; flex-direction: column !important; transform: translateX(100%); transition: transform 0.28s cubic-bezier(0.2,0.8,0.2,1) !important; box-shadow: -12px 0 40px rgba(0,0,0,0.45) !important; }',
      '[data-theme="light"] .tg-ip-drawer { background: #f1f5f9 !important; }',
      '.tg-ip-head { display: flex !important; align-items: center !important; justify-content: space-between !important; padding: 12px 16px !important; background: var(--panel, #161926) !important; border-bottom: 1px solid var(--border, rgba(255,255,255,0.08)) !important; flex-shrink: 0 !important; }',
      '[data-theme="light"] .tg-ip-head { background: #ffffff !important; }',
      '.tg-ip-body { flex: 1 !important; overflow-y: auto !important; padding: 16px !important; display: flex !important; flex-direction: column !important; gap: 12px !important; }',
      '.tg-ip-hero { display: flex !important; flex-direction: column !important; align-items: center !important; text-align: center !important; padding: 8px 0 4px !important; }',
      '.tg-ip-name { font-size: 19px !important; font-weight: 800 !important; color: var(--text, #fff) !important; margin-top: 10px !important; }',
      '.tg-ip-sub { font-size: 13px !important; color: var(--grey, #8e95a5) !important; margin-top: 3px !important; }',
      '.tg-ip-tiles { display: grid !important; grid-template-columns: repeat(3, 1fr) !important; gap: 8px !important; }',
      '.tg-ip-tile { background: var(--panel, #161926) !important; border: 1px solid var(--border, rgba(255,255,255,0.08)) !important; border-radius: 14px !important; padding: 11px 6px !important; display: flex !important; flex-direction: column !important; align-items: center !important; justify-content: center !important; gap: 5px !important; cursor: pointer !important; color: var(--accent, #6c5ce7) !important; transition: transform 0.15s ease, background 0.15s ease !important; }',
      '.tg-ip-tile:hover { transform: translateY(-1px); background: rgba(124,77,255,0.08) !important; }',
      '[data-theme="light"] .tg-ip-tile { background: #ffffff !important; border-color: #e2e8f0 !important; }',
      '.tg-ip-tile span { font-size: 12px !important; font-weight: 600 !important; color: var(--text, #fff) !important; }',
      '.tg-ip-tile.danger { color: #ef4444 !important; }',
      '.tg-ip-tile.danger span { color: #ef4444 !important; }',
      '.tg-ip-card { background: var(--panel, #161926) !important; border: 1px solid var(--border, rgba(255,255,255,0.08)) !important; border-radius: 16px !important; padding: 12px 14px !important; display: flex !important; flex-direction: column !important; gap: 10px !important; }',
      '[data-theme="light"] .tg-ip-card { background: #ffffff !important; border-color: #e2e8f0 !important; }',
      '.tg-ip-info-row { display: flex !important; align-items: center !important; justify-content: space-between !important; gap: 10px !important; cursor: pointer !important; }',
      '.tg-ip-info-lbl { font-size: 12px !important; color: var(--grey, #8e95a5) !important; }',
      '.tg-ip-info-val { font-size: 14px !important; font-weight: 600 !important; color: var(--accent, #6c5ce7) !important; margin-top: 2px !important; }',
      '.tg-ip-tabs { display: flex !important; align-items: center !important; gap: 14px !important; border-bottom: 1px solid var(--border, rgba(255,255,255,0.08)) !important; padding-bottom: 8px !important; overflow-x: auto !important; }',
      '.tg-ip-tab { background: none !important; border: none !important; padding: 4px 2px !important; font-size: 13.5px !important; font-weight: 700 !important; color: var(--grey, #8e95a5) !important; cursor: pointer !important; position: relative !important; white-space: nowrap !important; }',
      '.tg-ip-tab.on { color: var(--accent, #6c5ce7) !important; }',
      '.tg-ip-tab.on::after { content: "" !important; position: absolute !important; left: 0 !important; right: 0 !important; bottom: -9px !important; height: 2.5px !important; border-radius: 2px !important; background: var(--accent, #6c5ce7) !important; }',
      '.tg-ip-search { width: 100% !important; box-sizing: border-box !important; padding: 8px 12px !important; border-radius: 10px !important; border: 1px solid var(--border, rgba(255,255,255,0.08)) !important; background: rgba(128,128,128,0.08) !important; color: var(--text, #fff) !important; font-size: 13.5px !important; outline: none !important; }',
      '.tg-ip-action-link { display: flex !important; align-items: center !important; gap: 10px !important; padding: 6px 2px !important; background: none !important; border: none !important; color: var(--accent, #6c5ce7) !important; font-weight: 700 !important; font-size: 14px !important; cursor: pointer !important; text-align: left !important; }',
      '.tg-ip-mrow { display: flex !important; align-items: center !important; justify-content: space-between !important; gap: 10px !important; padding: 6px 2px !important; }',
      '.tg-ip-mleft { display: flex !important; align-items: center !important; gap: 10px !important; min-width: 0 !important; flex: 1 !important; }',
      '.tg-ip-mtexts { display: flex !important; flex-direction: column !important; gap: 1px !important; min-width: 0 !important; text-align: left !important; }',
      '.tg-ip-mname { font-size: 14px !important; font-weight: 700 !important; color: var(--text, #fff) !important; white-space: nowrap !important; overflow: hidden !important; text-overflow: ellipsis !important; }',
      '.tg-ip-mrole { font-weight: 500 !important; font-size: 12.5px !important; color: var(--grey, #8e95a5) !important; }',
      '.tg-ip-mstatus { font-size: 12px !important; color: var(--grey, #8e95a5) !important; }',
      '.tg-ip-mstatus.on { color: var(--accent, #6c5ce7) !important; }'
    ].join('\n');
  }

  function avaHtml(item, cls) {
    if (item && item.avatar) {
      return '<div class="avatar ' + cls + '" style="background-image:url(' + item.avatar + ');background-size:cover;background-position:center;color:transparent;flex-shrink:0;">' + initials(item.name || 'U') + '</div>';
    }
    return '<div class="avatar ' + cls + '" style="background:' + esc((item && item.color) || '#6c5ce7') + ';flex-shrink:0;">' + initials((item && item.name) || 'U') + '</div>';
  }

  function compressAva(file, cb) {
    const reader = new FileReader();
    reader.onload = e => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const scale = Math.min(1, 140 / Math.max(img.width, img.height));
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        cb(canvas.toDataURL('image/jpeg', 0.7));
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  }

  async function open(chatId) {
    injectStyles();
    const chat = App.store.getChat(chatId);
    if (!chat) return;
    isEditing = false;
    nextAvatar = undefined;
    memberFilter = '';
    activeTab = chat.type === 'dm' ? 'media' : 'members';

    const existing = $('lmInfoDrawer');
    if (existing) existing.remove();

    const en = isEn();
    const panel = App.utils.el(
      '<aside id="lmInfoDrawer" class="tg-ip-drawer">' +
        '<div class="tg-ip-head">' +
          '<div style="display:flex;align-items:center;gap:10px;">' +
            '<button class="iconbtn" id="ipClose">' + icon('close') + '</button>' +
            '<strong style="font-size:16px;color:var(--text);">' + (en ? 'Info' : 'Инфо') + '</strong>' +
          '</div>' +
          '<div id="ipHeaderActions"></div>' +
        '</div>' +
        '<div id="ipBody" class="tg-ip-body">' +
          '<div style="text-align:center;color:var(--grey);padding:30px;">' + (en ? 'Loading…' : 'Загрузка…') + '</div>' +
        '</div>' +
      '</aside>'
    );
    document.body.appendChild(panel);
    requestAnimationFrame(() => { panel.style.transform = 'translateX(0)'; });
    $('ipClose').addEventListener('click', close);

    try {
      const info = await App.api.chatInfo(chatId);
      renderBody(chat, info);
    } catch (e) {
      if ($('ipBody')) $('ipBody').innerHTML = '<div style="text-align:center;color:var(--grey);padding:20px;">Ошибка загрузки</div>';
    }
  }

  function renderBody(chat, info) {
    const body = $('ipBody');
    const headActs = $('ipHeaderActions');
    if (!body) return;
    const en = isEn();
    const isDm = chat.type === 'dm';
    const isChan = chat.type === 'channel';
    const members = info.members || [];
    const media = info.media || [];
    const files = info.files || [];
    const allMsgs = App.store.getMessages(chat.id) || [];
    const voices = allMsgs.filter(m => m.kind === 'voice');
const canManage = !isDm && !chat.id.startsWith('c_saved_') && info.isAdmin;
if (isDm) {
const peer = members.find(m => m.id !== (App.me && App.me.id)) || members || { name: chat.name, username: 'user', avatar: chat.avatar };
headActs.innerHTML = '';
body.innerHTML =
'' +
avaHtml(peer, 'a60') +
'' + esc(peer.name || chat.name) + '' +
'' + (peer.online ? (en ? 'online' : 'в сети') : (en ? 'last seen recently' : 'был(а) недавно')) + '' +
'' +
'' +
'' + icon('mute') + '' + (chat.muted ? (en ? 'Unmute' : 'Вкл. звук') : (en ? 'Sound' : 'Звук')) + '' +
'' + icon('search') + '' + (en ? 'Search' : 'Найти') + '' +
'' + icon('close') + '' + (en ? 'Delete' : 'Удалить') + '' +
'' +
'' +
'' +
'' +
'' + (en ? 'Username' : 'Имя пользователя') + '' +
'@' + esc(peer.username || '') + '' +
'' +
'' + (en ? 'Copy' : 'Копировать') + '' +
'' +
'' +
'' +
'' +
'' + (en ? 'Media' : 'Медиа') + ' (' + media.length + ')' +
'' + (en ? 'Files' : 'Файлы') + ' (' + files.length + ')' +
'' + (en ? 'Voice' : 'Голосовые') + ' (' + voices.length + ')' +
'' +
'' + renderTabContent(activeTab, media, files, voices, en) + '' +
'';
$('ipMuteTile').onclick = async () => {
await App.store.toggleMute(chat.id);
App.components.chatlist.render(App.store.state.filter);
App.utils.toast(chat.muted ? 'Звук выключен' : 'Звук включён');
open(chat.id);
};
$('ipSearchTile').onclick = () => { close(); App.components.chatview.toggleSearch(); };
$('ipDelTile').onclick = async () => {
if (!confirm(en ? 'Delete this chat for both users?' : 'Удалить личную переписку у себя и у собеседника?')) return;
await App.api.deleteChat(chat.id, 'all');
await App.store.loadChats();
App.components.chatlist.render(App.store.state.filter);
close();
App.components.settings.close();
};
$('ipCopyUser').onclick = () => {
try { navigator.clipboard.writeText('@' + peer.username); App.utils.toast('Скопировано: @' + peer.username); } catch (e) {}
};
body.querySelectorAll('.tg-ip-tab').forEach(btn => {
btn.onclick = () => { activeTab = btn.dataset.tab; renderBody(chat, info); };
});
return;
}
headActs.innerHTML = canManage
? '' + icon('edit') + ''
: '';
const rawChat = info.chat || chat;
const curAva = nextAvatar !== undefined ? nextAvatar : rawChat.avatar;
const adminsCount = members.filter(m => m.isOwner || m.isAdmin).length;
const onlineCount = members.filter(m => m.online).length;
const heroHtml = isEditing
? '' +
'' +
'' + avaHtml({ name: rawChat.name, color: chat.color, avatar: curAva }, 'a60') + '' +
'' +
'' + (en ? 'Tap circle to change photo' : 'Нажмите на кружок, чтобы сменить фото') + '' +
'' +
'' +
'' +
'' +
'' + (en ? 'Cancel' : 'Отмена') + '' +
'' + (en ? 'Save' : 'Сохранить') + '' +
'' +
''
: '' +
avaHtml({ name: rawChat.name, color: chat.color, avatar: curAva }, 'a60') +
'' + esc(rawChat.name) + '' +
'' +
(isChan ? (members.length + ' подписч.') : (onlineCount + ' из ' + members.length + ' в сети')) +
'' +
'';
const filteredMembers = !memberFilter
? members
: members.filter(m => m.name.toLowerCase().includes(memberFilter) || m.username.toLowerCase().includes(memberFilter));
const membersTabHtml =
'' +
(canManage
? '' +
'👤+ ' + (isChan ? (en ? 'Add subscribers' : 'Добавить подписчиков') : (en ? 'Add members' : 'Добавить участников')) +
'' +
'' +
'' +
'' +
''
: '') +
'' +
filteredMembers.map(m => {
const roleTag = m.isOwner
? ' • ' + (en ? 'owner' : 'владелец') + ''
: (m.isAdmin ? ' • ' + (en ? 'admin' : 'админ') + '' : '');
return (
'' +
'' +
avaHtml(m, 'a44') +
'' +
'' + esc(m.name) + roleTag + '' +
'' + (m.online ? (en ? 'online' : 'в сети') : '@' + esc(m.username)) + '' +
'' +
'' +
''
);
}).join('') +
'';
body.innerHTML =
heroHtml +
'' +
'' + icon('mute') + '' + (en ? 'Sound' : 'Звук') + '' +
'' + icon('search') + '' + (en ? 'Search' : 'Найти') + '' +
(canManage
? '' + icon('close') + '' + (en ? 'Delete' : 'Удалить') + ''
: '' + icon('more') + '' + (en ? 'More' : 'Ещё') + '') +
'' +
(rawChat.bio
? '' +
'' + (en ? 'Description' : 'Описание') + '' +
'' + esc(rawChat.bio) + '' +
''
: '') +
(!chat.id.startsWith('c_saved_')
? '' +
'' +
'' +
'🛡️' +
'' + (en ? 'Administrators' : 'Администраторы') + '' +
'' +
'' + adminsCount + '' +
'' +
''
: '') +
'' +
'' +
(!chat.id.startsWith('c_saved_')
? '' + (isChan ? (en ? 'Subscribers' : 'Подписчики') : (en ? 'Members' : 'Участники')) + ''
: '') +
'' + (en ? 'Media' : 'Медиа') + '' +
'' + (en ? 'Files' : 'Файлы') + '' +
'' + (en ? 'Voice' : 'Голосовые') + '' +
'' +
'' +
(activeTab === 'members' && !chat.id.startsWith('c_saved_')
? membersTabHtml
: renderTabContent(activeTab, media, files, voices, en)) +
'' +
'';
body.querySelectorAll('.tg-ip-tab').forEach(btn => {
btn.onclick = () => { activeTab = btn.dataset.tab; renderBody(chat, info); };
});
if ($('ipMuteTile')) {
$('ipMuteTile').onclick = async () => {
await App.store.toggleMute(chat.id);
App.components.chatlist.render(App.store.state.filter);
App.utils.toast(chat.muted ? 'Звук выключен' : 'Звук включён');
};
}
if ($('ipSearchTile')) {
$('ipSearchTile').onclick = () => { close(); App.components.chatview.toggleSearch(); };
}
if ($('ipEditToggle')) {
$('ipEditToggle').onclick = () => { isEditing = !isEditing; renderBody(chat, info); };
}
if (isEditing) {
$('ipAvaPick').onclick = () => $('ipAvaFile').click();
$('ipAvaFile').onchange = e => {
const f = e.target.files && e.target.files;
if (!f) return;
compressAva(f, url => { nextAvatar = url; renderBody(chat, info); });
};
$('ipCancelEdit').onclick = () => { isEditing = false; nextAvatar = undefined; renderBody(chat, info); };
$('ipSaveEdit').onclick = async () => {
const patch = { name: $('ipEditName').value.trim(), bio: $('ipEditBio').value.trim() };
if (nextAvatar !== undefined) patch.avatar = nextAvatar;
await App.api.updateChat(chat.id, patch);
await App.store.loadChats();
App.components.chatlist.render(App.store.state.filter);
App.components.chatview.open(chat.id);
open(chat.id);
App.utils.toast(en ? 'Saved' : 'Сохранено');
};
}
if ($('ipMemberSearch')) {
$('ipMemberSearch').addEventListener('input', e => {
memberFilter = e.target.value.trim().toLowerCase();
renderBody(chat, info);
const inp = $('ipMemberSearch');
if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
});
}
if ($('ipToggleAdd')) {
$('ipToggleAdd').onclick = () => {
const box = $('ipAddBox');
const show = box.style.display === 'none';
box.style.display = show ? 'flex' : 'none';
if (show) $('ipAddInput').focus();
};
let t = null;
$('ipAddInput').addEventListener('input', e => {
clearTimeout(t);
const q = e.target.value.trim();
const resBox = $('ipAddResults');
if (!q || q.replace(/^@+/, '').length < 3) { resBox.innerHTML = ''; return; }
t = setTimeout(async () => {
const d = await App.api.userSearch(q);
const candidates = (d.users || []).filter(u => !members.some(m => m.id === u.id));
if (!candidates.length) {
resBox.innerHTML = '' + (en ? 'No users found' : 'Никого не найдено') + '';
return;
}
resBox.innerHTML = candidates.map(u =>
'' +
'' +
avaHtml(u, 'a44') +
'' +
'' + esc(u.name) + '' +
'@' + esc(u.username) + '' +
'' +
'' +
'' +
(en ? '+ Add' : '+ Добавить') +
'' +
''
).join('');
resBox.querySelectorAll('.ip-add-user-btn').forEach(btn => {
btn.onclick = async () => {
await App.api.addMember(chat.id, btn.dataset.un);
App.utils.toast(en ? 'Member added' : 'Участник добавлен');
open(chat.id);
};
});
}, 220);
});
}
if (canManage) {
body.querySelectorAll('.ip-member-row').forEach(row => {
const uid = row.dataset.uid;
const m = members.find(x => x.id === uid);
if (!m || m.isOwner) return;
row.onclick = async () => {
const choice = prompt(
(en ? 'Manage ' : 'Управление участником ') + m.name + ':\n' +
(m.isAdmin ? '1 — Снять права админа\n' : '1 — Назначить админом\n') +
'2 — Удалить из ' + (isChan ? 'канала' : 'группы')
);
if (choice === '1') {
await App.api.setMemberRole(chat.id, uid, m.isAdmin ? 'unadmin' : 'admin');
open(chat.id);
} else if (choice === '2') {
await App.api.setMemberRole(chat.id, uid, 'kick');
open(chat.id);
}
};
});
}
if ($('ipDeleteRoomBtn')) {
$('ipDeleteRoomBtn').onclick = async () => {
if (!confirm(isChan ? 'Удалить этот канал навсегда?' : 'Удалить эту группу навсегда?')) return;
await App.api.deleteChat(chat.id, 'all');
await App.store.loadChats();
App.components.chatlist.render(App.store.state.filter);
close();
App.components.settings.close();
};
}
}
function renderTabContent(tab, media, files, voices, en) {
if (tab === 'media') {
if (!media.length) return '' + (en ? 'No media yet' : 'Нет фото и видео') + '';
return '' +
media.slice(-12).map(m =>
m.kind === 'image'
? ''
: ''
).join('') +
'';
}
if (tab === 'files') {
if (!files.length) return '' + (en ? 'No files yet' : 'Нет документов') + '';
return files.slice(-10).map(f =>
'' +
'📎' + esc(f.fileName || 'Файл') + '' +
'' + fmtSize(f.fileSize || 0) + '' +
''
).join('');
}
if (tab === 'voice') {
if (!voices.length) return '' + (en ? 'No voice messages' : 'Нет голосовых сообщений') + '';
return voices.slice(-10).map(v =>
'' +
'🎤 ' + esc(v.sender || 'Голосовое') + '' +
'' + fmtDur(v.duration || 0) + '' +
''
).join('');
}
return '';
}
function close() {
const p = $('lmInfoDrawer');
if (!p) return;
p.style.transform = 'translateX(100%)';
setTimeout(() => p.remove(), 260);
}
return { open, close };
})();
