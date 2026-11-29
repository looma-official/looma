/* ================= js/app.js — Anti-Logout Network Retry + Instant Boot ================= */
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
    const sb = $('searchBox');
    if (sb) sb.placeholder = en ? 'Search by @username or phone' : 'Поиск по @username или телефону';
    const wt = $('welcomeText');
    if (wt) wt.textContent = en ? 'Select a chat to start messaging in Looma' : 'Выберите чат, чтобы начать общение в Looma';
    const tabs = { all: en ? 'All' : 'Все', dm: en ? 'Direct' : 'Личные', group: en ? 'Groups' : 'Группы', channel: en ? 'Channels' : 'Каналы' };
    document.querySelectorAll('#ftabs .ftab').forEach(b => {
      if (tabs[b.dataset.f]) b.textContent = tabs[b.dataset.f];
    });
  };

  try {
    const savedAcc = localStorage.getItem('looma_accent');
    if (savedAcc) App.applyAccent(savedAcc);
  } catch (e) {}

  let booted = false;
  let globalPoll = null;

  function wireShell() {
    $('bMenu').innerHTML = icon('menu');
    $('bNew').innerHTML = icon('edit');
    $('sIcon').innerHTML = icon('search');
    const ball = $('welcome') && $('welcome').querySelector('.ball');
    if (ball) ball.innerHTML = icon('logo', 'lg');

    $('bMenu').addEventListener('click', App.components.drawer.open);
    $('bNew').addEventListener('click', App.components.newchat.open);
    $('searchBox').addEventListener('input', e => App.components.chatlist.render(e.target.value));
    $('ftabs').addEventListener('click', e => {
      const b = e.target.closest('.ftab');
      if (!b) return;
      document.querySelectorAll('#ftabs .ftab').forEach(x => x.classList.remove('on'));
      b.classList.add('on');
      App.store.state.tab = b.dataset.f;
      App.components.chatlist.render(App.store.state.filter);
    });
    App.applyLang();
  }

  async function bootApp() {
    if (!booted) {
      booted = true;
      wireShell();
    }
    try {
      await App.store.init();
      App.components.chatlist.render();
    } catch (e) {
      App.utils.toast('Обновляем соединение с сервером…');
    }

    if (globalPoll) clearInterval(globalPoll);
    globalPoll = setInterval(async () => {
      if (!App.api.token) return;
      try {
        await App.store.refreshChats();
        App.components.chatlist.render(App.store.state.filter);
      } catch (e) {}
    }, 3000);
  }

  App.onAuthed = function (user) {
    App.me = user;
    bootApp();
  };

  async function fetchMeWithRetry(retries) {
    for (let i = 0; i <= retries; i++) {
      try {
        return await App.api.me();
      } catch (e) {
        if (e && e.message === 'Unauthorized') throw e;
        if (i < retries) await new Promise(r => setTimeout(r, 900));
        else throw e;
      }
    }
  }

  async function start() {
    if (!App.api.token) {
      App.auth.show();
      return;
    }
    try {
      const res = await fetchMeWithRetry(2);
      App.me = res.user;
      await bootApp();
    } catch (e) {
      if (e && e.message === 'Unauthorized') {
        App.api.setToken(null);
        App.auth.show('Сессия истекла, войдите снова');
      } else {
        App.utils.toast('Слабый интернет — пробуем переподключиться…');
        setTimeout(start, 2500);
      }
    }
  }

  start();
})();
