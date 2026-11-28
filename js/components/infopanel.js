/* ================= components/infopanel.js — Bulletproof Styles for DM & Group/Channel Info ================= */
'use strict';
window.App = window.App || {};
App.components = App.components || {};

App.components.infopanel = (() => {
  const { $, esc, icon, initials, fmtSize } = App.utils;
  let isEditing = false;
  let nextAvatar = undefined;

  function isEn() { return localStorage.getItem('looma_lang') === 'en'; }

  function injectStyles() {
    if (document.getElementById('lm-ip-css')) return;
    const st = document.createElement('style');
    st.id = 'lm-ip-css';
    st.textContent = [
      '.lm-ip-drawer { position: fixed !important; top: 0 !important; right: 0 !important; bottom: 0 !important; width: 360px !important; max-width: 100vw !important; background: var(--panel, #161926) !important; border-left: 1px solid var(--border, rgba(255,255,255,0.08)) !important; z-index: 120 !important; display: flex !important; flex-direction: column !important; transform: translateX(100%); transition: transform 0.28s cubic-bezier(0.2,0.8,0.2,1) !important; box-shadow: -12px 0 40px rgba(0,0,0,0.45) !important; }',
      '.lm-ip-head { display: flex !important; align-items: center !important; justify-content: space-between !important; padding: 14px 16px !important; border-bottom: 1px solid var(--border, rgba(255,255,255,0.08)) !important; flex-shrink: 0 !important; }',
      '.lm-ip-body { flex: 1 !important; overflow-y: auto !important; padding: 16px !important; display: flex !important; flex-direction: column !important; gap: 14px !important; }',
      '.lm-ip-hero { display: flex !important; flex-direction: column !important; align-items: center !important; text-align: center !important; gap: 6px !important; padding: 6px 0 !important; }',
      '.lm-ip-hero-name { font-size: 19px !important; font-weight: 800 !important; color: var(--text, #fff) !important; margin-top: 4px !important; }',
      '.lm-ip-hero-sub { font-size: 13px !important; color: var(--grey, #8e95a5) !important; }',
      '.lm-ip-hero-bio { font-size: 13px !important; color: var(--text, #fff) !important; opacity: 0.9 !important; margin-top: 6px !important; background: rgba(255,255,255,0.05) !important; padding: 10px 12px !important; border-radius: 12px !important; width: 100% !important; box-sizing: border-box !important; }',
      '.lm-ip-stats { display: grid !important; grid-template-columns: repeat(3, 1fr) !important; gap: 8px !important; }',
      '.lm-ip-stat { background: rgba(255,255,255,0.04) !important; border: 1px solid var(--border, rgba(255,255,255,0.08)) !important; border-radius: 14px !important; padding: 12px 6px !important; text-align: center !important; display: flex !important; flex-direction: column !important; align-items: center !important; justify-content: center !important; gap: 3px !important; }',
      '.lm-ip-stat b { font-size: 18px !important; font-weight: 800 !important; color: var(--text, #fff) !important; line-height: 1.1 !important; }',
      '.lm-ip-stat span { font-size: 12px !important; color: var(--grey, #8e95a5) !important; }',
      '.lm-ip-sec-head { display: flex !important; align-items: center !important; justify-content: space-between !important; gap: 10px !important; }',
      '.lm-ip-add-btn { width: 32px !important; height: 32px !important; border-radius: 50% !important; border: none !important; background: var(--accent, #7c4dff) !important; color: #fff !important; font-size: 20px !important; font-weight: 700 !important; cursor: pointer !important; display: flex !important; align-items: center !important; justify-content: center !important; flex-shrink: 0 !important; }',
      '.lm-ip-member { display: flex !important; align-items: center !important; justify-content: space-between !important; gap: 10px !important; padding: 10px 12px !important; border-radius: 14px !important; background: rgba(255,255,255,0.04) !important; border: 1px solid var(--border, rgba(255,255,255,0.08)) !important; }',
      '.lm-ip-mleft { display: flex !important; align-items: center !important; gap: 10px !important; min-width: 0 !important; flex: 1 !important; }',
      '.lm-ip-mtexts { display: flex !important; flex-direction: column !important; gap: 2px !important; min-width: 0 !important; text-align: left !important; }',
      '.lm-ip-mname { font-weight: 700 !important; font-size: 14px !important; color: var(--text, #fff) !important; white-space: nowrap !important; overflow: hidden !important; text-overflow: ellipsis !important; }',
      '.lm-ip-muser { font-size: 12px !important; color: var(--grey, #8e95a5) !important; }',
      '.lm-ip-badge { font-size: 11px !important; font-weight: 700 !important; padding: 4px 9px !important; border-radius: 8px !important; flex-shrink: 0 !important; }',
      '.lm-ip-del-btn { width: 100% !important; margin-top: 6px !important; padding: 12px 14px !important; border-radius: 14px !important; border: 1px solid rgba(255,69,58,0.35) !important; background: rgba(255,69,58,0.12) !important; color: #ff453a !important; font-weight: 700 !important; font-size: 14px !important; cursor: pointer !important; text-align: center !important; }',
      '.lm-ip-act-btn { width: 100% !important; padding: 12px 14px !important; border-radius: 14px !important; border: 1px solid var(--border, rgba(255,255,255,0.1)) !important; background: rgba(255,255,255,0.04) !important; color: var(--text, #fff) !important; font-weight: 600 !important; font-size: 14px !important; cursor: pointer !important; text-align: left !important; }'
    ].join('\n');
    document.head.appendChild(st);
  }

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
    injectStyles();
    const chat = App.store.getChat(chatId);
    if (!chat) return;
    isEditing = false;
    nextAvatar = undefined;

    const existing = $('lmInfoDrawer');
    if (existing) existing.remove();

    const en = isEn();
    const isDm = chat.type === 'dm';
    const isChan = chat.type === 'channel';

    const panel = App.utils.el(
      '<aside id="lmInfoDrawer" class="lm-ip-drawer">' +
        '<div class="lm-ip-head">' +
          '<div style="display:flex;align-items:center;gap:10px;">' +
            '<button class="iconbtn" id="ipClose">' + icon('close') + '</button>' +
            '<strong style="font-size:16px;">' + (isDm ? (en ? 'User Info' : 'Информация') : (isChan ? (en ? 'Channel Info' : 'О канале') : (en ? 'Group Info' : 'О группе'))) + '</strong>' +
          '</div>' +
          '<div id="ipHeaderActions"></div>' +
        '</div>' +
        '<div id="ipBody" class="lm-ip-body">' +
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
        '<div class="lm-ip-hero">' +
          avaHtml(peer, 'a60') +
          '<div class="lm-ip-hero-name">' + esc(peer.name || chat.name) + '</div>' +
          '<div style="font-size:13px;color:var(--accent,#00e5ff);font-weight:600;">@' + esc(peer.username || '') + '</div>' +
          '<div class="lm-ip-hero-sub">' + (peer.online ? (en ? 'online' : 'в сети') : (en ? 'last seen recently' : 'был(а) недавно')) + '</div>' +
        '</div>' +
        '<div class="lm-ip-stats">' +
          '<div class="lm-ip-stat"><b>' + media.filter(x => x.kind === 'image').length + '</b><span>' + (en ? 'Photos' : 'Фото') + '</span></div>' +
          '<div class="lm-ip-stat"><b>' + media.filter(x => x.kind === 'video').length + '</b><span>' + (en ? 'Videos' : 'Видео') + '</span></div>' +
          '<div class="lm-ip-stat"><b>' + files.length + '</b><span>' + (en ? 'Files' : 'Файлы') + '</span></div>' +
        '</div>' +
        renderMediaAndFiles(media, files) +
        '<div style="display:flex;flex-direction:column;gap:8px;margin-top:4px;">' +
'' +
(chat.muted ? (en ? '🔔 Unmute notifications' : '🔔 Включить уведомления') : (en ? '🔕 Mute notifications' : '🔕 Отключить уведомления')) +
'' +
'' +
(en ? '🗑️ Delete conversation for both' : '🗑️ Удалить переписку у обоих') +
'' +
'';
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
? '' + icon('edit') + ''
: '';
const rawChat = info.chat || chat;
const curAva = nextAvatar !== undefined ? nextAvatar : rawChat.avatar;
const topBlock = isEditing
? '' +
'' +
'' + avaHtml({ name: rawChat.name, color: chat.color, avatar: curAva }, 'a60') + '' +
'' +
'' + (en ? 'Tap avatar to change photo' : 'Нажмите на кружок, чтобы сменить фото') + '' +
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
'' + (isChan ? (members.length + ' подписч.') : (members.length + ' участн.')) + '' +
(rawChat.bio ? '' + esc(rawChat.bio) + '' : '') +
'';
body.innerHTML =
topBlock +
'' +
'' + media.filter(x => x.kind === 'image').length + '' + (en ? 'Photos' : 'Фото') + '' +
'' + media.filter(x => x.kind === 'video').length + '' + (en ? 'Videos' : 'Видео') + '' +
'' + files.length + '' + (en ? 'Files' : 'Файлы') + '' +
'' +
renderMediaAndFiles(media, files) +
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
function renderMediaAndFiles(media, files) {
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
const p = $('lmInfoDrawer');
if (!p) return;
p.style.transform = 'translateX(100%)';
setTimeout(() => p.remove(), 260);
}
return { open, close };
})();
