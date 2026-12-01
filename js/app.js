/* ================= js/app.js — Built-in Drawer + Crisp Icons + Instant Chat Sync ================= */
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

  let booted = false;
  let globalPoll = null;

  function openBuiltInDrawer() {
    if (App.components.drawer && typeof App.components.drawer.open === 'function') {
      App.components.drawer.open();
      return;
    }
    let back = document.getElementById('lmDrawerBack');
    if (back) back.remove();

    const en = localStorage.getItem('looma_lang') === 'en';
    const me = App.me || {};
    const name = me.name || 'Пользователь';
    const uname = me.username ? ('@' + me.username) : '@user';
    const avaStyle = me.avatar
      ? 'background-image:url(' + me.avatar + ');background-size:cover;background-position:center;color:transparent;'
      : 'background:linear-gradient(135deg,#10b981,#6c5ce7);color:#fff;';

    back = document.createElement('div');
    back.id = 'lmDrawerBack';
    back.style.cssText = 'position:fixed;inset:0;z-index:99990;background:rgba(0,0,0,0.55);backdrop-filter:blur(4px);display:flex;';

    const panel = document.createElement('div');
    panel.style.cssText = 'width:280px;max-width:82vw;height:100%;background:var(--panel,#161926);border-right:1px solid rgba(255,255,255,0.08);padding:22px 16px;box-sizing:border-box;display:flex;flex-direction:column;gap:16px;color:var(--text,#fff);transform:translateX(-100%);transition:transform 0.24s cubic-bezier(0.2,0.8,0.2,1);';

    panel.innerHTML =
      '<div style="display:flex;align-items:center;gap:12px;padding-bottom:14px;border-bottom:1px solid rgba(255,255,255,0.08);">' +
        '<div class="avatar a50" style="width:52px;height:52px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:18px;flex-shrink:0;' + avaStyle + '">' + initials(name) + '</div>' +
        '<div style="min-width:0;flex:1;">' +
          '<div style="font-weight:700;font-size:15.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + name + '</div>' +
          '<div style="font-size:13px;color:var(--accent,#6c5ce7);font-weight:600;">' + uname + '</div>' +
        '</div>' +
      '</div>' +
      '<div style="display:flex;flex-direction:column;gap:6px;">' +
        '<button type="button" id="drNewGrp" style="display:flex;align-items:center;gap:12px;width:100%;padding:11px 12px;border:none;border-radius:11px;background:transparent;color:inherit;font-size:14px;font-weight:600;cursor:pointer;text-align:left;">' +
          icon('edit') + '<span>' + (en ? 'New Group / Channel' : 'Создать группу / канал') + '</span>' +
        '</button>' +
        '<button type="button" id="drSaved" style="display:flex;align-items:center;gap:12px;width:100%;padding:11px 12px;border:none;border-radius:11px;background:transparent;color:inherit;font-size:14px;font-weight:600;cursor:pointer;text-align:left;">' +
          icon('pin') + '<span>' + (en ? 'Saved Messages' : 'Избранное') + '</span>' +
        '</button>' +
        '<button type="button" id="drSettings" style="display:flex;align-items:center;gap:12px;width:100%;padding:11px 12px;border:none;border-radius:11px;background:transparent;color:inherit;font-size:14px;font-weight:600;cursor:pointer;text-align:left;">' +
          icon('settings') + '<span>' + (en ? 'Settings' : 'Настройки') + '</span>' +
        '</button>' +
      '</div>';

    back.appendChild(panel);
    document.body.appendChild(back);
    requestAnimationFrame(() => { panel.style.transform = 'translateX(0)'; });

    const closeDr = () => {
      panel.style.transform = 'translateX(-100%)';
      setTimeout(() => back.remove(), 220);
    };

    back.onclick = e => { if (e.target === back) closeDr(); };
    panel.querySelector('#drNewGrp').onclick = () => { closeDr(); App.components.newchat && App.components.newchat.open(); };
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
      newBtn.onclick = () => App.components.newchat && App.components.newchat.open();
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
    }, 3000);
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
