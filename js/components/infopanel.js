'use strict';
window.App = window.App || {};
App.components = App.components || {};

App.components.infopanel = (() => {
  const { $, esc, icon, initials, fmtSize } = App.utils;
  let isEditing = false;
  let nextAvatar = undefined;

  function isEn() { return localStorage.getItem('looma_lang') === 'en'; }

  function avaHtml(item, cls) {
    if (item && item.avatar) {
      return '<div class="avatar ' + cls + '" style="background-image:url(' + item.avatar + ');background-size:cover;background-position:center;color:transparent;flex-shrink:0;">' + initials(item.name || 'U') + '</div>';
    }
    return '<div class="avatar ' + cls + '" style="background:' + esc((item && item.color) || '#6c47ff') + ';flex-shrink:0;">' + initials((item && item.name) || 'U') + '</div>';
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
    const chat = App.store.getChat(chatId);
    if (!chat) return;
    isEditing = false;
    nextAvatar = undefined;

    const existing = $('infopanel');
    if (existing) existing.remove();

    const en = isEn();
    const isDm = chat.type === 'dm';
    const isChan = chat.type === 'channel';

    const panel = App.utils.el(
      '<aside id="infopanel" style="position:fixed;top:0;right:0;bottom:0;width:360px;max-width:100vw;background:var(--panel,#161926);border-left:1px solid var(--border);z-index:120;display:flex;flex-direction:column;transform:translateX(100%);transition:transform 0.28s cubic-bezier(0.2,0.8,0.2,1);box-shadow:-12px 0 40px rgba(0,0,0,0.45);">' +
        '<div style="display:flex;align-items:center;justify-content:space-between;padding:14px 16px;border-bottom:1px solid var(--border);">' +
          '<div style="display:flex;align-items:center;gap:10px;">' +
            '<button class="iconbtn" id="ipClose">' + icon('close') + '</button>' +
            '<strong style="font-size:16px;">' + (isDm ? (en ? 'User Info' : 'Информация') : (isChan ? (en ? 'Channel Info' : 'О канале') : (en ? 'Group Info' : 'О группе'))) + '</strong>' +
          '</div>' +
          '<div id="ipHeaderActions"></div>' +
        '</div>' +
        '<div id="ipBody" style="flex:1;overflow-y:auto;padding:16px;display:flex;flex-direction:column;gap:14px;">' +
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
    const canManage = !isDm && !chat.id.startsWith('c_saved_') && info.isAdmin;

    if (isDm) {
      const peer = members.find(m => m.id !== (App.me && App.me.id)) || members || { name: chat.name, username: 'user', avatar: chat.avatar };
      headActs.innerHTML = '';
      body.innerHTML =
        '<div style="display:flex;flex-direction:column;align-items:center;text-align:center;padding:10px 0 6px;">' +
          avaHtml(peer, 'a60') +
          '<div style="font-size:19px;font-weight:800;margin-top:10px;color:var(--text);">' + esc(peer.name || chat.name) + '</div>' +
          '<div style="font-size:13px;color:var(--accent,#00e5ff);font-weight:600;margin-top:2px;">@' + esc(peer.username || '') + '</div>' +
          '<div style="font-size:12.5px;color:var(--grey);margin-top:2px;">' + (peer.online ? (en ? 'online' : 'в сети') : (en ? 'last seen recently' : 'был(а) недавно')) + '</div>' +
        '</div>' +
        '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;">' +
          statBox(media.filter(x => x.kind === 'image').length, en ? 'Photos' : 'Фото') +
          statBox(media.filter(x => x.kind === 'video').length, en ? 'Videos' : 'Видео') +
          statBox(files.length, en ? 'Files' : 'Файлы') +
        '</div>' +
        renderMediaAndFiles(media, files, en) +
        '<div style="display:flex;flex-direction:column;gap:8px;margin-top:6px;">' +
          '<button type="button" id="ipMuteBtn" style="padding:11px 14px;border-radius:12px;border:1px solid var(--border);background:rgba(255,255,255,0.03);color:var(--text);font-weight:600;cursor:pointer;text-align:left;">' +
            (chat.muted ? (en ? '🔔 Unmute notifications' : '🔔 Включить уведомления') : (en ? '🔕 Mute notifications' : '🔕 Отключить уведомления')) +
          '</button>' +
          '<button type="button" id="ipDelChatBtn" style="padding:11px 14px;border-radius:12px;border:1px solid rgba(255,69,58,0.3);background:rgba(255,69,58,0.1);color:#ff453a;font-weight:700;cursor:pointer;text-align:left;">' +
            (en ? '🗑️ Delete conversation for both' : '🗑️ Удалить переписку у обоих') +
          '</button>' +
        '</div>';

      $('ipMuteBtn').onclick = async () => {
        await App.store.toggleMute(chat.id);
        App.components.chatlist.render(App.store.state.filter);
        open(chat.id);
      };
      $('ipDelChatBtn').onclick = async () => {
        if (!confirm(en ? 'Delete this chat for both users?' : 'Удалить личную переписку у себя и у собеседника?')) return;
        await App.api.deleteChat(chat.id, 'all');
        await App.store.loadChats();
        App.components.chatlist.render(App.store.state.filter);
        close();
        App.components.settings.close();
      };
      return;
    }

    headActs.innerHTML = canManage
      ? '<button class="iconbtn" id="ipEditToggle" title="' + (en ? 'Edit' : 'Редактировать') + '">' + icon('edit') + '</button>'
      : '';

    const rawChat = info.chat || chat;
    const curAva = nextAvatar !== undefined ? nextAvatar : rawChat.avatar;

    const topBlock = isEditing
      ? '<div style="display:flex;flex-direction:column;gap:10px;background:rgba(255,255,255,0.03);padding:14px;border-radius:16px;border:1px solid var(--border);">' +
          '<div style="display:flex;align-items:center;gap:12px;">' +
            '<div id="ipAvaPick" style="cursor:pointer;">' + avaHtml({ name: rawChat.name, color: chat.color, avatar: curAva }, 'a60') + '</div>' +
            '<input type="file" id="ipAvaFile" accept="image/*" style="display:none">' +
            '<div style="font-size:12.5px;color:var(--grey);">' + (en ? 'Tap avatar to change photo' : 'Нажмите на кружок, чтобы сменить фото') + '</div>' +
          '</div>' +
          '<input id="ipEditName" value="' + esc(rawChat.name || '') + '" placeholder="' + (en ? 'Name' : 'Название') + '" style="padding:10px 12px;border-radius:10px;border:1px solid var(--border);background:rgba(0,0,0,0.2);color:var(--text);">' +
          '<input id="ipEditBio" value="' + esc(rawChat.bio || '') + '" placeholder="' + (en ? 'Description' : 'Описание') + '" style="padding:10px 12px;border-radius:10px;border:1px solid var(--border);background:rgba(0,0,0,0.2);color:var(--text);">' +
          '<div style="display:flex;justify-content:flex-end;gap:8px;">' +
            '<button type="button" id="ipCancelEdit" style="padding:8px 12px;border-radius:10px;border:1px solid var(--border);background:transparent;color:var(--grey);cursor:pointer;">' + (en ? 'Cancel' : 'Отмена') + '</button>' +
            '<button type="button" id="ipSaveEdit" style="padding:8px 16px;border-radius:10px;border:none;background:var(--accent,#7c4dff);color:#fff;font-weight:700;cursor:pointer;">' + (en ? 'Save' : 'Сохранить') + '</button>' +
          '</div>' +
        '</div>'
      : '<div style="display:flex;flex-direction:column;align-items:center;text-align:center;padding:6px 0;">' +
          avaHtml({ name: rawChat.name, color: chat.color, avatar: curAva }, 'a60') +
          '<div style="font-size:19px;font-weight:800;margin-top:10px;color:var(--text);">' + esc(rawChat.name) + '</div>' +
          '<div style="font-size:13px;color:var(--grey);margin-top:2px;">' +
            (isChan ? (members.length + ' подписч.') : (members.length + ' участн.')) +
          '</div>' +
          (rawChat.bio ? '<div style="font-size:13px;color:var(--text);opacity:0.85;margin-top:8px;background:rgba(255,255,255,0.04);padding:8px 12px;border-radius:10px;width:100%;box-sizing:border-box;">' + esc(rawChat.bio) + '</div>' : '') +
        '</div>';

    body.innerHTML =
      topBlock +
      '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;">' +
        statBox(media.filter(x => x.kind === 'image').length, en ? 'Photos' : 'Фото') +
        statBox(media.filter(x => x.kind === 'video').length, en ? 'Videos' : 'Видео') +
        statBox(files.length, en ? 'Files' : 'Файлы') +
      '</div>' +
      renderMediaAndFiles(media, files, en) +
(!chat.id.startsWith('c_saved_')
? '' +
'' +
'' + (isChan ? (en ? 'Subscribers' : 'Подписчики') : (en ? 'Members' : 'Участники')) + ' (' + members.length + ')' +
(canManage ? '+' : '') +
'' +
'' +
'' +
'' +
'' +
'' +
members.map(m =>
'' +
'' +
avaHtml(m, 'a44') +
'' +
'' + esc(m.name) + '' +
'@' + esc(m.username) + '' +
'' +
'' +
(m.isOwner
? '' + (en ? 'Owner' : 'Владелец') + ''
: (m.isAdmin ? '' + (en ? 'Admin' : 'Админ') + '' : '')) +
''
).join('') +
'' +
''
: '') +
(canManage
? '' +
(isChan ? (en ? '🗑️ Delete channel' : '🗑️ Удалить канал') : (en ? '🗑️ Delete group' : '🗑️ Удалить группу')) +
''
: '');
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
if (!q || q.replace(/^@+/, '').length < 2) { resBox.innerHTML = ''; return; }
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
function statBox(count, label) {
return '' +
'' + count + '' +
'' + esc(label) + '' +
'';
}
function renderMediaAndFiles(media, files, en) {
let html = '';
if (media.length) {
html += '' +
media.slice(-9).map(m =>
m.kind === 'image'
? ''
: ''
).join('') +
'';
}
if (files.length) {
html += '' +
files.slice(-5).map(f =>
'' +
'📎' + esc(f.fileName || 'Файл') + '' +
'' + fmtSize(f.fileSize || 0) + '' +
''
).join('') +
'';
}
return html;
}
function close() {
const p = $('infopanel');
if (!p) return;
p.style.transform = 'translateX(100%)';
setTimeout(() => p.remove(), 260);
}
return { open, close };
})();
