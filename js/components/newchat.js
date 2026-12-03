/* ================= components/newchat.js — Public & Private Group/Channel Creator ================= */
'use strict';
window.App = window.App || {};
App.components = App.components || {};
App.components.newchat = (() => {
const { $, esc, icon, initials } = App.utils;
let createType = 'group';
let isPrivateRoom = false;
let picked = [];
let groupAvatar = null;
function isEn() {
return localStorage.getItem('looma_lang') === 'en';
}
function open() {
createType = 'group';
isPrivateRoom = false;
picked = [];
groupAvatar = null;
const en = isEn();
const back = $('modalback');
back.classList.add('open');
back.innerHTML =
'' +
'' +
'' +
'' + (en ? 'Create Group or Channel' : 'Создать группу или канал') + '' +
'' + icon('close') + '' +
'' +
'' +
'' + (en ? 'Group' : 'Группа') + '' +
'' + (en ? 'Channel' : 'Канал') + '' +
'' +
'' +
'' +
'+' +
'' +
'' +
'' +
'' +
'' +
'' +
'' +
'' +
'🌐 ' + (en ? 'Public' : 'Публичный') + '' +
'🔒 ' + (en ? 'Private' : 'Приватный') + '' +
'' +
'' +
(en ? 'Visible in global search for all Looma users' : 'Виден в общем поиске всем пользователям Looma') +
'' +
'' +
'' +
'' + (en ? 'You can create it alone and add people later' : 'Можно создать одному, а людей добавить позже по +') + '' +
'' +
'' + (en ? '0 selected' : 'Выбрано: 0') + '' +
'' + (en ? 'Create group' : 'Создать группу') + '' +
'' +
'';
$('ncCloseBtn').addEventListener('click', close);
$('ncAvaPick').addEventListener('click', () => $('ncAvaFile').click());
$('ncAvaFile').addEventListener('change', e => {
const f = e.target.files && e.target.files[0];
if (!f) return;
const r = new FileReader();
r.onload = () => {
groupAvatar = r.result;
$('ncAvaPick').innerHTML = '';
};
r.readAsDataURL(f);
});
back.querySelectorAll('.nc-type-btn').forEach(btn => {
btn.addEventListener('click', () => {
createType = btn.dataset.t;
back.querySelectorAll('.nc-type-btn').forEach(b => {
const active = b.dataset.t === createType;
b.style.background = active ? 'var(--accent,#7c4dff)' : 'transparent';
b.style.color = active ? '#fff' : 'var(--grey)';
});
if (createType === 'channel') {
$('ncName').placeholder = en ? 'Channel name' : 'Название канала';
$('ncCreate').textContent = en ? 'Create channel' : 'Создать канал';
} else {
$('ncName').placeholder = en ? 'Group name' : 'Название группы';
$('ncCreate').textContent = en ? 'Create group' : 'Создать группу';
}
});
});
back.querySelectorAll('.nc-priv-btn').forEach(btn => {
btn.addEventListener('click', () => {
isPrivateRoom = btn.dataset.p === '1';
back.querySelectorAll('.nc-priv-btn').forEach(b => {
const active = (b.dataset.p === '1') === isPrivateRoom;
b.style.background = active ? 'var(--accent,#7c4dff)' : 'transparent';
b.style.color = active ? '#fff' : 'var(--grey)';
});
$('ncPrivHint').textContent = isPrivateRoom
? (en ? 'Hidden from search. Join only via invite link' : 'Скрыт из поиска. Вход только по пригласительной ссылке')
: (en ? 'Visible in global search for all Looma users' : 'Виден в общем поиске всем пользователям Looma');
});
});
$('ncSearch').addEventListener('input', e => search(e.target.value.trim()));
$('ncCreate').addEventListener('click', createMulti);
back.onclick = ev => { if (ev.target === back) close(); };
setTimeout(() => $('ncName').focus(), 50);
}
function close() {
const back = $('modalback');
if (back) {
back.classList.remove('open');
back.innerHTML = '';
}
}
let searchTimer = null;
function search(q) {
clearTimeout(searchTimer);
if (!q) { renderResults([]); return; }
searchTimer = setTimeout(async () => {
try {
const d = await App.api.userSearch(q);
renderResults(d.users || []);
} catch (e) {}
}, 250);
}
function renderResults(users) {
const list = $('ncResults');
const en = isEn();
if (!list) return;
if (!users.length) {
list.innerHTML = '' + (en ? 'No users found' : 'Пользователи не найдены') + '';
return;
}
list.innerHTML = '';
users.forEach(u => {
const row = App.utils.el(
'' +
'' +
initials(u.name) + '' +
'' + esc(u.name) + '' +
'@' + esc(u.username) + '' +
'' + icon('check', 'sm') + '' +
'');
row.addEventListener('click', () => {
const i = picked.indexOf(u.username);
if (i >= 0) picked.splice(i, 1); else picked.push(u.username);
$('ncCount').textContent = en ? (picked.length + ' selected') : ('Выбрано: ' + picked.length);
renderResults(users);
});
list.appendChild(row);
});
}
