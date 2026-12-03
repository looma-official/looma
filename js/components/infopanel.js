/* ================= components/infopanel.js — Invite Link + Add Members + Smooth Info Drawer ================= */
'use strict';
window.App = window.App || {};
App.components = App.components || {};

App.components.infopanel = (() => {
  const { $, icon, initials, fmtSize, fmtDur } = App.utils;
  let isEditing = false;
  let nextAvatar = undefined;
  let activeTab = 'members';
  let memberFilter = '';

  function isEn() { return localStorage.getItem('looma_lang') === 'en'; }

  function buildInviteUrl(code) {
    const base = window.location.origin && window.location.origin !== 'null'
      ? (window.location.origin + window.location.pathname)
      : 'https://looma.app';
    return base + '?invite=' + encodeURIComponent(code);
  }

  function injectStyles() {
    let st = document.getElementById('tg-ip-styles');
    if (!st) {
      st = document.createElement('style');
      st.id = 'tg-ip-styles';
      document.head.appendChild(st);
    }
    st.textContent = [
      '.tg-ip-drawer { position: fixed !important; top: 0 !important; right: 0 !important; bottom: 0 !important; width: 380px !important; max-width: 100vw !important; background: var(--bg, #0f121c) !important; border-left: 1px solid var(--border, rgba(255,255,255,0.08)) !important; z-index: 99995 !important; display: flex !important; flex-direction: column !important; transform: translateX(100%); transition: transform 0.28s cubic-bezier(0.2,0.8,0.2,1) !important; box-shadow: -12px 0 40px rgba(0,0,0,0.45) !important; }',
      '.tg-ip-drawer.open { transform: translateX(0) !important; }',
      '[data-theme="light"] .tg-ip-drawer { background: #f1f5f9 !important; }',
      '.tg-ip-head { display: flex !important; align-items: center !important; justify-content: space-between !important; padding: 12px 16px !important; background: var(--panel, #161926) !important; border-bottom: 1px solid var(--border, rgba(255,255,255,0.08)) !important; flex-shrink: 0 !important; }',
      '[data-theme="light"] .tg-ip-head { background: #ffffff !important; }',
      '.tg-ip-body { flex: 1 !important; overflow-y: auto !important; padding: 16px !important; display: flex !important; flex-direction: column !important; gap: 12px !important; }',
      '.tg-ip-hero { display: flex !important; flex-direction: column !important; align-items: center !important; text-align: center !important; padding: 8px 0 4px !important; }',
      '.tg-ip-name { font-size: 19px !important; font-weight: 800 !important; color: var(--text, #fff) !important; margin-top: 10px !important; }',
      '.tg-ip-sub { font-size: 13px !important; color: var(--grey, #8e95a5) !important; margin-top: 3px !important; }',
      '.tg-ip-tiles { display: grid !important; grid-template-columns: repeat(3, 1fr) !important; gap: 8px !important; }',
      '.tg-ip-tile { background: var(--panel, #161926) !important; border: 1px solid var(--border, rgba(255,255,255,0.08)) !important; border-radius: 14px !important; padding: 11px 6px !important; display: flex !important; flex-direction: column !important; align-items: center !important; justify-content: center !important; gap: 5px !important; cursor: pointer !important; color: var(--accent, #6c5ce7) !important; }',
      '[data-theme="light"] .tg-ip-tile { background: #ffffff !important; border-color: #e2e8f0 !important; }',
      '.tg-ip-tile span { font-size: 12px !important; font-weight: 600 !important; color: var(--text, #fff) !important; }',
      '[data-theme="light"] .tg-ip-tile span { color: #111827 !important; }',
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
      '.tg-ip-mrow { display: flex !important; align-items: center !important; justify-content: space-between !important; gap: 10px !important; padding: 6px 2px !important; }',
      '.tg-ip-mleft { display: flex !important; align-items: center !important; gap: 10px !important; min-width: 0 !important; flex: 1 !important; }',
      '.tg-ip-mtexts { display: flex !important; flex-direction: column !important; gap: 1px !important; min-width: 0 !important; text-align: left !important; }',
      '.tg-ip-mname { font-size: 14px !important; font-weight: 700 !important; color: var(--text, #fff) !important; white-space: nowrap !important; overflow: hidden !important; text-overflow: ellipsis !important; }',
      '[data-theme="light"] .tg-ip-mname { color: #111827 !important; }',
      '.tg-ip-mrole { font-weight: 500 !important; font-size: 12.5px !important; color: var(--grey, #8e95a5) !important; }',
      '.tg-ip-mstatus { font-size: 12px !important; color: var(--grey, #8e95a5) !important; }',
      '.tg-ip-mstatus.on { color: var(--accent, #6c5ce7) !important; }'
    ].join('\n');
  }

  function mk(tag, cls, css) {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (css) el.style.cssText = css;
    return el;
  }

  function makeAva(item, cls) {
    const d = mk('div', 'avatar ' + cls, 'flex-shrink:0;');
    const name = (item && item.name) || 'U';
    if (item && item.avatar) {
      d.style.backgroundImage = 'url(' + item.avatar + ')';
      d.style.backgroundSize = 'cover';
      d.style.backgroundPosition = 'center';
      d.style.color = 'transparent';
    } else {
      d.style.background = (item && item.color) || '#6c5ce7';
      d.style.color = '#ffffff';
    }
    d.textContent = initials(name);
    return d;
  }

  function makeTile(icoName, label, isDanger, onClick) {
    const btn = mk('button', 'tg-ip-tile' + (isDanger ? ' danger' : ''));
    btn.type = 'button';
    const ic = mk('span');
    ic.innerHTML = icon(icoName);
    const tx = mk('span');
    tx.textContent = label;
    btn.append(ic, tx);
    btn.onclick = onClick;
    return btn;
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
    const targetId = chatId || (App.store && App.store.state && App.store.state.activeId);
    if (!targetId) return;
    const chat = App.store && App.store.getChat ? App.store.getChat(targetId) : null;
    if (!chat) return;

    isEditing = false;
    nextAvatar = undefined;
    memberFilter = '';
    activeTab = (chat.type === 'dm' || chat.id.startsWith('c_saved_')) ? 'media' : 'members';

    const existing = $('lmInfoDrawer');
    if (existing) existing.remove();

    const en = isEn();
    const panel = mk('aside', 'tg-ip-drawer');
    panel.id = 'lmInfoDrawer';

    const head = mk('div', 'tg-ip-head');
    const hLeft = mk('div', '', 'display:flex;align-items:center;gap:10px;');
    const closeBtn = mk('button', 'iconbtn');
    closeBtn.type = 'button';
    closeBtn.innerHTML = icon('close');
    closeBtn.onclick = close;
    const hTitle = mk('strong', '', 'font-size:16px;color:var(--text);');
    hTitle.textContent = en ? 'Info' : 'Инфо';
    hLeft.append(closeBtn, hTitle);

    const headActs = mk('div');
    headActs.id = 'ipHeaderActions';
    head.append(hLeft, headActs);

    const body = mk('div', 'tg-ip-body');
    body.id = 'ipBody';
    const loader = mk('div', '', 'text-align:center;color:var(--grey);padding:30px;');
    loader.textContent = en ? 'Loading…' : 'Загрузка…';
    body.append(loader);

panel.append(head, body);
document.body.appendChild(panel);
void panel.offsetWidth;
panel.classList.add('open');
try {
const info = await App.api.chatInfo(targetId);
renderBody(chat, info || {});
} catch (e) {
renderBody(chat, { chat, members: [], media: [], files: [], isAdmin: false });
}
}
function renderBody(chat, info) {
const body = $('ipBody');
const headActs = $('ipHeaderActions');
if (!body) return;
body.innerHTML = '';
if (headActs) headActs.innerHTML = '';
const en = isEn();
const isDm = chat.type === 'dm';
const isChan = chat.type === 'channel';
const members = Array.isArray(info.members) ? info.members : [];
const media = Array.isArray(info.media) ? info.media : [];
const files = Array.isArray(info.files) ? info.files : [];
const allMsgs = (App.store && App.store.getMessages ? App.store.getMessages(chat.id) : []) || [];
const voices = allMsgs.filter(m => m.kind === 'voice');
const canManage = !isDm && !chat.id.startsWith('c_saved_') && !!info.isAdmin;
if (isDm) {
const myId = App.me && App.me.id;
const peer = members.find(m => m.id !== myId) || members[0] || {
name: chat.name,
username: (chat.subtitle || '').replace(/^@+/, '') || 'user',
avatar: chat.avatar,
color: chat.color,
online: chat.online
};
const hero = mk('div', 'tg-ip-hero');
const nEl = mk('div', 'tg-ip-name');
nEl.textContent = peer.name || chat.name;
const sEl = mk('div', 'tg-ip-sub');
sEl.textContent = peer.online ? (en ? 'online' : 'в сети') : (en ? 'last seen recently' : 'был(а) недавно');
hero.append(makeAva(peer, 'a60'), nEl, sEl);
const tiles = mk('div', 'tg-ip-tiles');
tiles.append(
makeTile('mute', chat.muted ? (en ? 'Unmute' : 'Вкл. звук') : (en ? 'Sound' : 'Звук'), false, async () => {
await App.store.toggleMute(chat.id);
App.components.chatlist.render(App.store.state.filter);
App.utils.toast(chat.muted ? 'Звук включён' : 'Звук выключен');
open(chat.id);
}),
makeTile('search', en ? 'Search' : 'Найти', false, () => {
close();
if (App.components.chatview && App.components.chatview.toggleSearch) {
App.components.chatview.toggleSearch();
}
}),
makeTile('close', en ? 'Delete' : 'Удалить', true, async () => {
if (!confirm(en ? 'Delete this chat for both users?' : 'Удалить личную переписку у себя и у собеседника?')) return;
await App.api.deleteChat(chat.id, 'all');
await App.store.loadChats();
App.components.chatlist.render(App.store.state.filter);
close();
const p = $('chatpane');
if (p) {
p.classList.remove('open');
p.innerHTML = '' + icon('logo', 'lg') + '' + (en ? 'Select a chat to start messaging in Looma' : 'Выберите чат, чтобы начать общение в Looma') + '';
}
})
);
const uCard = mk('div', 'tg-ip-card');
const uRow = mk('div', 'tg-ip-info-row');
const uLeft = mk('div');
const uLbl = mk('div', 'tg-ip-info-lbl');
uLbl.textContent = en ? 'Username' : 'Имя пользователя';
const uVal = mk('div', 'tg-ip-info-val');
uVal.textContent = '@' + (peer.username || 'user');
uLeft.append(uLbl, uVal);
const uCopy = mk('span', '', 'color:var(--grey);font-size:12px;');
uCopy.textContent = en ? 'Copy' : 'Копировать';
uRow.append(uLeft, uCopy);
uRow.onclick = () => {
try {
navigator.clipboard.writeText('@' + peer.username);
App.utils.toast('Скопировано: @' + peer.username);
} catch (e) {}
};
uCard.append(uRow);
const tabsCard = buildMediaTabsCard(chat, info, false, members, media, files, voices, en);
body.append(hero, tiles, uCard, tabsCard);
return;
}
if (canManage && headActs) {
const edBtn = mk('button', 'iconbtn');
edBtn.type = 'button';
edBtn.innerHTML = icon('edit');
edBtn.onclick = () => { isEditing = !isEditing; renderBody(chat, info); };
headActs.append(edBtn);
}
const rawChat = info.chat || chat;
const curAva = nextAvatar !== undefined ? nextAvatar : rawChat.avatar;
const adminsCount = members.filter(m => m.isOwner || m.isAdmin).length;
const onlineCount = members.filter(m => m.online).length;
if (!isEditing) {
const hero = mk('div', 'tg-ip-hero');
const nEl = mk('div', 'tg-ip-name');
nEl.textContent = (rawChat.isPrivate ? '🔒 ' : '') + rawChat.name;
const sEl = mk('div', 'tg-ip-sub');
const typeLabel = rawChat.isPrivate
? (isChan ? (en ? 'Private channel' : 'Приватный канал') : (en ? 'Private group' : 'Приватная группа'))
: (isChan ? (en ? 'Public channel' : 'Публичный канал') : (en ? 'Public group' : 'Публичная группа'));
const cntLabel = isChan ? (members.length + ' подписч.') : (onlineCount + ' из ' + members.length + ' в сети');
sEl.textContent = typeLabel + ' • ' + cntLabel;
hero.append(makeAva({ name: rawChat.name, color: chat.color, avatar: curAva }, 'a60'), nEl, sEl);
body.append(hero);
} else {
const edCard = mk('div', 'tg-ip-card');
const avaRow = mk('div', '', 'display:flex;align-items:center;gap:12px;');
const avaPick = makeAva({ name: rawChat.name, color: chat.color, avatar: curAva }, 'a60');
avaPick.style.cursor = 'pointer';
const avaFile = mk('input', '', 'display:none');
avaFile.type = 'file';
avaFile.accept = 'image/*';
avaPick.onclick = () => avaFile.click();
avaFile.onchange = e => {
const f = e.target.files && e.target.files[0];
if (!f) return;
compressAva(f, url => { nextAvatar = url; renderBody(chat, info); });
};
const hint = mk('div', '', 'font-size:12.5px;color:var(--grey);');
hint.textContent = en ? 'Tap circle to change photo' : 'Нажмите на кружок, чтобы сменить фото';
avaRow.append(avaPick, avaFile, hint);
const inName = mk('input', 'tg-ip-search');
inName.value = rawChat.name || '';
inName.placeholder = en ? 'Name' : 'Название';
const inBio = mk('input', 'tg-ip-search');
inBio.value = rawChat.bio || '';
inBio.placeholder = en ? 'Description' : 'Описание';
/* Переключатель приватности в режиме редактирования */
let editPriv = !!rawChat.isPrivate;
const privToggleRow = mk('div', '', 'display:flex;align-items:center;justify-content:space-between;padding:6px 4px;font-size:13px;');
const privLbl = mk('span', '', 'font-weight:600;color:var(--text);');
privLbl.textContent = en ? 'Private (invite link only)' : 'Приватный (только по ссылке)';
const privChk = mk('input');
privChk.type = 'checkbox';
privChk.checked = editPriv;
privChk.style.cssText = 'width:18px;height:18px;accent-color:var(--accent,#6c5ce7);cursor:pointer;';
privToggleRow.append(privLbl, privChk);
const bRow = mk('div', '', 'display:flex;justify-content:flex-end;gap:8px;');
const cBtn = mk('button', '', 'padding:8px 12px;border-radius:10px;border:1px solid var(--border);background:transparent;color:var(--grey);cursor:pointer;');
cBtn.type = 'button';
cBtn.textContent = en ? 'Cancel' : 'Отмена';
cBtn.onclick = () => { isEditing = false; nextAvatar = undefined; renderBody(chat, info); };
const sBtn = mk('button', '', 'padding:8px 16px;border-radius:10px;border:none;background:var(--accent,#6c5ce7);color:#fff;font-weight:700;cursor:pointer;');
sBtn.type = 'button';
sBtn.textContent = en ? 'Save' : 'Сохранить';
sBtn.onclick = async () => {
const patch = { name: inName.value.trim(), bio: inBio.value.trim(), isPrivate: privChk.checked };
if (nextAvatar !== undefined) patch.avatar = nextAvatar;
await App.api.updateChat(chat.id, patch);
await App.store.loadChats();
App.components.chatlist.render(App.store.state.filter);
App.components.chatview.open(chat.id);
open(chat.id);
App.utils.toast(en ? 'Saved' : 'Сохранено');
};
bRow.append(cBtn, sBtn);
edCard.append(avaRow, inName, inBio, privToggleRow, bRow);
body.append(edCard);
}
const tiles = mk('div', 'tg-ip-tiles');
tiles.append(
makeTile('mute', chat.muted ? (en ? 'Unmute' : 'Вкл. звук') : (en ? 'Sound' : 'Звук'), false, async () => {
await App.store.toggleMute(chat.id);
App.components.chatlist.render(App.store.state.filter);
App.utils.toast(chat.muted ? 'Звук включён' : 'Звук выключен');
open(chat.id);
}),
makeTile('search', en ? 'Search' : 'Найти', false, () => {
close();
if (App.components.chatview && App.components.chatview.toggleSearch) {
App.components.chatview.toggleSearch();
}
})
);
if (canManage) {
tiles.append(makeTile('close', en ? 'Delete' : 'Удалить', true, async () => {
if (!confirm(isChan ? 'Удалить этот канал навсегда?' : 'Удалить эту группу навсегда?')) return;
await App.api.deleteChat(chat.id, 'all');
await App.store.loadChats();
App.components.chatlist.render(App.store.state.filter);
close();
const p = $('chatpane');
if (p) {
p.classList.remove('open');
p.innerHTML = '' + icon('logo', 'lg') + '' + (en ? 'Select a chat to start messaging in Looma' : 'Выберите чат, чтобы начать общение в Looma') + '';
}
}));
} else {
tiles.append(makeTile('more', en ? 'More' : 'Ещё', false, () => {}));
}
body.append(tiles);
/* Карточка Пригласительной (реферальной) ссылки для групп и каналов */
if (!chat.id.startsWith('c_saved_') && rawChat.inviteCode) {
const invCard = mk('div', 'tg-ip-card');
const invTop = mk('div', '', 'display:flex;align-items:center;justify-content:space-between;');
const invLbl = mk('div', 'tg-ip-info-lbl');
invLbl.textContent = rawChat.isPrivate
? (en ? '🔒 Private Invite Link' : '🔒 Приватная пригласительная ссылка')
: (en ? '🔗 Invite Link' : '🔗 Пригласительная ссылка');
invTop.append(invLbl);
const inviteUrl = buildInviteUrl(rawChat.inviteCode);
const urlBox = mk('div', '', 'padding:8px 10px;border-radius:10px;background:rgba(128,128,128,0.09);font-size:12.5px;font-weight:600;color:var(--accent,#6c5ce7);word-break:break-all;user-select:all;cursor:pointer;');
urlBox.textContent = inviteUrl;
urlBox.onclick = () => {
try {
navigator.clipboard.writeText(inviteUrl);
App.utils.toast(en ? 'Invite link copied!' : 'Ссылка-приглашение скопирована!');
} catch (e) {}
};
const invBtns = mk('div', '', 'display:flex;gap:8px;');
const copyBtn = mk('button', '', 'flex:1;padding:8px 10px;border-radius:10px;border:none;background:var(--accent,#6c5ce7);color:#fff;font-size:12.5px;font-weight:700;cursor:pointer;');
copyBtn.type = 'button';
copyBtn.textContent = en ? 'Copy link' : 'Копировать ссылку';
copyBtn.onclick = () => {
try {
navigator.clipboard.writeText(inviteUrl);
App.utils.toast(en ? 'Invite link copied!' : 'Ссылка-приглашение скопирована!');
} catch (e) {}
};
invBtns.append(copyBtn);
if (canManage) {
const resetBtn = mk('button', '', 'padding:8px 10px;border-radius:10px;border:1px solid var(--border,rgba(255,255,255,0.12));background:transparent;color:var(--grey,#8e95a5);font-size:12px;font-weight:600;cursor:pointer;');
resetBtn.type = 'button';
resetBtn.textContent = en ? 'Revoke' : 'Обновить';
resetBtn.title = en ? 'Generate new link and invalidate old one' : 'Создать новую ссылку (старая перестанет работать)';
resetBtn.onclick = async () => {
if (!confirm(en ? 'Revoke current link and generate a new one?' : 'Сбросить текущую ссылку и создать новую? Старая ссылка перестанет работать.')) return;
try {
const r = await App.api.resetInviteLink(chat.id);
if (r && r.inviteCode) {
rawChat.inviteCode = r.inviteCode;
renderBody(chat, info);
App.utils.toast(en ? 'New link generated' : 'Новая ссылка создана');
}
} catch (err) {
App.utils.toast(err.message || 'Ошибка');
}
};
invBtns.append(resetBtn);
}
invCard.append(invTop, urlBox, invBtns);
body.append(invCard);
}
if (rawChat.bio) {
const bioCard = mk('div', 'tg-ip-card');
const bLbl = mk('div', 'tg-ip-info-lbl');
bLbl.textContent = en ? 'Description' : 'Описание';
const bVal = mk('div', '', 'font-size:13.5px;color:var(--text);line-height:1.4;');
bVal.textContent = rawChat.bio;
bioCard.append(bLbl, bVal);
body.append(bioCard);
}
if (!chat.id.startsWith('c_saved_')) {
const admCard = mk('div', 'tg-ip-card', 'padding:11px 14px !important;');
const admRow = mk('div', 'tg-ip-info-row', 'cursor:default;');
const admL = mk('div', '', 'display:flex;align-items:center;gap:10px;');
const admIco = mk('span', '', 'font-size:17px;');
admIco.textContent = '🛡️';
const admTxt = mk('strong', '', 'font-size:14px;color:var(--text);');
admTxt.textContent = en ? 'Administrators' : 'Администраторы';
admL.append(admIco, admTxt);
const admCnt = mk('span', '', 'font-size:13.5px;font-weight:700;color:var(--grey);');
admCnt.textContent = String(adminsCount);
admRow.append(admL, admCnt);
admCard.append(admRow);
body.append(admCard);
}
body.append(buildMediaTabsCard(chat, info, canManage, members, media, files, voices, en));
}
function buildMediaTabsCard(chat, info, canManage, members, media, files, voices, en) {
const isChan = chat.type === 'channel';
const isSaved = chat.id.startsWith('c_saved_');
const card = mk('div', 'tg-ip-card');
const tabsBar = mk('div', 'tg-ip-tabs');
const tabDefs = [];
if (chat.type !== 'dm' && !isSaved) {
tabDefs.push({ id: 'members', label: isChan ? (en ? 'Subscribers' : 'Подписчики') : (en ? 'Members' : 'Участники') });
}
tabDefs.push(
{ id: 'media', label: en ? 'Media' : 'Медиа' },
{ id: 'files', label: en ? 'Files' : 'Файлы' },
{ id: 'voice', label: en ? 'Voice' : 'Голосовые' }
);
tabDefs.forEach(td => {
const b = mk('button', 'tg-ip-tab' + (activeTab === td.id ? ' on' : ''));
b.type = 'button';
b.textContent = td.label;
b.onclick = () => { activeTab = td.id; renderBody(chat, info); };
tabsBar.append(b);
});
card.append(tabsBar);
const content = mk('div', '', 'display:flex;flex-direction:column;gap:8px;');
if (activeTab === 'members' && chat.type !== 'dm' && !isSaved) {
const sInp = mk('input', 'tg-ip-search');
sInp.value = memberFilter;
sInp.placeholder = en ? 'Search' : 'Поиск';
sInp.oninput = e => {
memberFilter = e.target.value.trim().toLowerCase();
renderBody(chat, info);
};
content.append(sInp);
if (canManage) {
const addBtn = mk('button', '', 'display:flex !important;flex-direction:row !important;align-items:center !important;gap:12px !important;width:100% !important;padding:10px 6px !important;border:none !important;border-radius:10px !important;background:transparent !important;color:#7c4dff !important;font-weight:600 !important;font-size:14.5px !important;cursor:pointer !important;text-align:left !important;');
addBtn.type = 'button';
const plusBadge = mk('span', '', 'width:34px;height:34px;border-radius:50%;background:rgba(124,77,255,0.16);color:#7c4dff;display:flex;align-items:center;justify-content:center;font-size:19px;font-weight:700;flex-shrink:0;');
plusBadge.textContent = '+';
const addLabel = mk('span');
addLabel.textContent = isChan ? (en ? 'Add subscribers' : 'Добавить подписчиков') : (en ? 'Add members' : 'Добавить участников');
addBtn.append(plusBadge, addLabel);
const addBox = mk('div', '', 'display:none;flex-direction:column;gap:8px;padding:10px;border-radius:13px;background:rgba(128,128,128,0.06);border:1px solid var(--border,rgba(255,255,255,0.08));');
const addInp = mk('input', 'tg-ip-search');
addInp.placeholder = en ? 'Enter @username or phone…' : 'Введите @username или телефон…';
const addRes = mk('div', '', 'display:flex;flex-direction:column;gap:6px;');
addBox.append(addInp, addRes);
addBtn.onclick = () => {
const show = addBox.style.display === 'none';
addBox.style.display = show ? 'flex' : 'none';
if (show) addInp.focus();
};
let timer = null;
addInp.oninput = e => {
clearTimeout(timer);
const q = e.target.value.trim();
addRes.innerHTML = '';
if (!q || q.replace(/^@+/, '').length < 3) return;
timer = setTimeout(async () => {
const d = await App.api.userSearch(q);
const candidates = (d.users || []).filter(u => !members.some(m => m.id === u.id));
addRes.innerHTML = '';
if (!candidates.length) {
const empty = mk('div', '', 'font-size:12.5px;color:var(--grey);padding:6px;text-align:center;');
empty.textContent = en ? 'No users found' : 'Никого не найдено';
addRes.append(empty);
return;
}
candidates.forEach(u => {
const row = mk('div', 'tg-ip-mrow', 'padding:7px 8px;border-radius:11px;background:rgba(128,128,128,0.07);border:1px solid rgba(255,255,255,0.06);');
const left = mk('div', 'tg-ip-mleft');
const txts = mk('div', 'tg-ip-mtexts');
const nm = mk('div', 'tg-ip-mname');
nm.textContent = u.name;
const un = mk('div', 'tg-ip-mstatus');
un.textContent = '@' + u.username;
txts.append(nm, un);
left.append(makeAva(u, 'a44'), txts);
const plusBtn = mk('button', '', 'padding:7px 13px;border-radius:10px;border:none;background:var(--accent,#6c5ce7);color:#fff;font-weight:700;font-size:12.5px;cursor:pointer;flex-shrink:0;box-shadow:0 4px 12px rgba(108,92,231,0.3);');
plusBtn.type = 'button';
plusBtn.textContent = en ? '+ Add' : '+ Добавить';
plusBtn.onclick = async () => {
await App.api.addMember(chat.id, u.username);
App.utils.toast(en ? 'Member added' : 'Участник добавлен');
open(chat.id);
};
row.append(left, plusBtn);
addRes.append(row);
});
}, 220);
};
content.append(addBtn, addBox);
}
const list = !memberFilter
? members
: members.filter(m => m.name.toLowerCase().includes(memberFilter) || m.username.toLowerCase().includes(memberFilter));
list.forEach(m => {
const row = mk('div', 'tg-ip-mrow');
const left = mk('div', 'tg-ip-mleft');
const txts = mk('div', 'tg-ip-mtexts');
const nm = mk('div', 'tg-ip-mname');
nm.textContent = m.name;
if (m.isOwner || m.isAdmin) {
const role = mk('span', 'tg-ip-mrole');
role.textContent = m.isOwner ? (en ? ' • owner' : ' • владелец') : (en ? ' • admin' : ' • админ');
nm.append(role);
}
const st = mk('div', 'tg-ip-mstatus' + (m.online ? ' on' : ''));
st.textContent = m.online ? (en ? 'online' : 'в сети') : ('@' + m.username);
txts.append(nm, st);
left.append(makeAva(m, 'a44'), txts);
row.append(left);
if (canManage && !m.isOwner) {
row.style.cursor = 'pointer';
row.onclick = async () => {
const choice = prompt(
(en ? 'Manage ' : 'Управление участником ') + m.name + ':\n' +
(m.isAdmin ? '1 — Снять права админа\n' : '1 — Назначить админом\n') +
'2 — Удалить из ' + (isChan ? 'канала' : 'группы')
);
if (choice === '1') {
await App.api.setMemberRole(chat.id, m.id, m.isAdmin ? 'unadmin' : 'admin');
open(chat.id);
} else if (choice === '2') {
await App.api.setMemberRole(chat.id, m.id, 'kick');
open(chat.id);
}
};
}
content.append(row);
});
} else if (activeTab === 'media') {
if (!media.length) {
const em = mk('div', '', 'text-align:center;color:var(--grey);padding:18px 0;font-size:13px;');
em.textContent = en ? 'No media yet' : 'Нет фото и видео';
content.append(em);
} else {
const grid = mk('div', '', 'display:grid;grid-template-columns:repeat(3,1fr);gap:6px;');
media.slice(-12).forEach(m => {
const el = mk(m.kind === 'image' ? 'img' : 'video', '', 'width:100%;aspect-ratio:1;object-fit:cover;border-radius:10px;');
el.src = m.data;
grid.append(el);
});
content.append(grid);
}
} else if (activeTab === 'files') {
if (!files.length) {
const em = mk('div', '', 'text-align:center;color:var(--grey);padding:18px 0;font-size:13px;');
em.textContent = en ? 'No files yet' : 'Нет документов';
content.append(em);
} else {
files.slice(-10).forEach(f => {
const r = mk('div', '', 'display:flex;align-items:center;gap:8px;padding:8px 10px;border-radius:10px;background:rgba(128,128,128,0.08);font-size:13px;');
const fn = mk('span', '', 'flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;');
fn.textContent = '📎 ' + (f.fileName || 'Файл');
const fs = mk('span', '', 'font-size:11.5px;color:var(--grey);');
fs.textContent = fmtSize(f.fileSize || 0);
r.append(fn, fs);
content.append(r);
});
}
} else if (activeTab === 'voice') {
if (!voices.length) {
const em = mk('div', '', 'text-align:center;color:var(--grey);padding:18px 0;font-size:13px;');
em.textContent = en ? 'No voice messages' : 'Нет голосовых сообщений';
content.append(em);
} else {
voices.slice(-10).forEach(v => {
const r = mk('div', '', 'display:flex;align-items:center;justify-content:space-between;padding:8px 10px;border-radius:10px;background:rgba(128,128,128,0.08);font-size:13px;');
const vn = mk('span');
vn.textContent = '🎤 ' + (v.sender || 'Голосовое');
const vd = mk('span', '', 'font-size:12px;color:var(--grey);');
vd.textContent = fmtDur(v.duration || 0);
r.append(vn, vd);
content.append(r);
});
}
}
card.append(content);
return card;
}
function close() {
const p = $('lmInfoDrawer');
if (!p) return;
p.classList.remove('open');
p.style.transform = 'translateX(100%)';
setTimeout(() => p.remove(), 260);
}
document.addEventListener('click', e => {
const infoTarget = e.target.closest('#cheader [data-info], #ctitle, #cheader .avatar');
if (infoTarget && App.store && App.store.state && App.store.state.activeId) {
open(App.store.state.activeId);
}
});
return { open, close };
})();
