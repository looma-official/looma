/* ================= js/app.js — Safe Store Loader + Instant Chat List ================= */
'use strict';
window.App = window.App || {};

(() => {
  const { $, icon } = App.utils;

  App.applyAccent = function (hex) {
    if (!hex) return;
    document.documentElement.style.setProperty('--accent', hex);
    try { localStorage.setItem('looma_accent', hex); } catch (e) {}
  };

  App.applyLang = function () {
    const en = localStorage.getItem('looma_lang') === 'en';
    const sb = $('searchBox') || $('searchInput') || document.querySelector('#sidebar input');
    if (sb) sb.placeholder = en ? 'Search by @username or phone' : 'Поиск по @username или телефону';
    const wt = $('welcomeText') || document.querySelector('#welcome p');
    if (wt) wt.textContent = en ? 'Select a chat to start messaging in Looma' : 'Выберите чат, чтобы начать общение в Looma';
    const tabs = { all: en ? 'All' : 'Все', dm: en ? 'Direct' : 'Личные', group: en ? 'Groups' : 'Группы', channel: en ? 'Channels' : 'Каналы' };
    document.querySelectorAll('#ftabs .ftab, .ftab').forEach(b => {
      if (b.dataset && tabs[b.dataset.f]) b.textContent = tabs[b.dataset.f];
    });
  };

  try {
    const savedAcc = localStorage.getItem('looma_accent');
    if (savedAcc) App.applyAccent(savedAcc);
  } catch (e) {}

  let booted = false;
  let globalPoll = null;

  function wireShell() {
    const menuBtn = $('bMenu') || $('menuBtn') || $('drawerBtn') || document.querySelector('#shead .iconbtn, #sidehead .iconbtn, .side-top .iconbtn');
    if (menuBtn) {
      if (!menuBtn.innerHTML.trim()) menuBtn.innerHTML = icon('menu');
      menuBtn.onclick = () => App.components.drawer && App.components.drawer.open();
    }

    const newBtn = $('bNew') || $('newBtn') || $('fabNew') || document.querySelector('#fab, .fab');
    if (newBtn) {
      if (!newBtn.innerHTML.trim()) newBtn.innerHTML = icon('edit');
      newBtn.onclick = () => App.components.newchat && App.components.newchat.open();
    }

    const sIco = $('sIcon') || $('searchIcon');
    if (sIco && !sIco.innerHTML.trim()) sIco.innerHTML = icon('search');

    const ball = $('welcome') && $('welcome').querySelector('.ball');
    if (ball && !ball.innerHTML.trim()) ball.innerHTML = icon('logo', 'lg');

    const sBox = $('searchBox') || $('searchInput') || document.querySelector('#sidebar input');
    if (sBox) {
      sBox.oninput = e => App.components.chatlist && App.components.chatlist.render(e.target.value);
    }

    const ftabs = $('ftabs') || document.querySelector('.ftabs');
    if (ftabs) {
      ftabs.onclick = e => {
        const b = e.target.closest('.ftab');
        if (!b) return;
        ftabs.querySelectorAll('.ftab').forEach(x => x.classList.remove('on'));
        b.classList.add('on');
        App.store.state.tab = b.dataset.f;
        App.components.chatlist.render(App.store.state.filter);
      };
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
