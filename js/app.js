/* ================= js/app.js — Looma Core, Global Sync & Loud Notifications ================= */
'use strict';
window.App = window.App || {};

App.applyAccent = function (color) {
  const c = color || localStorage.getItem('looma_accent') || '#7c4dff';
  try { localStorage.setItem('looma_accent', c); } catch (e) {}
  const root = document.documentElement;
  root.style.setProperty('--accent', c);
  root.style.setProperty('--blue', c);
  root.style.setProperty('--primary', c);

  let st = document.getElementById('lm-accent-global');
  if (!st) {
    st = document.createElement('style');
    st.id = 'lm-accent-global';
    document.head.appendChild(st);
  }
  st.textContent = `
    .msg.out, #newChatBtn, .fab, .badge, .authbtn { background: ${c} !important; }
    #ctitle .status, .snippet[style*="var(--accent)"] { color: ${c} !important; }
    .chat:hover, .chat.active, .msg.hl { border-color: ${c} !important; }
  `;
};

App.applyLang = function () {
  const lang = localStorage.getItem('looma_lang') || 'ru';
  const sInput = document.getElementById('search');
  const wText = document.getElementById('welcomeText');
  if (sInput) sInput.placeholder = lang === 'en' ? 'Search' : 'Поиск по @username или телефону';
  if (wText) wText.textContent = lang === 'en'
    ? 'Select a chat to start messaging in Looma'
    : 'Выберите чат, чтобы начать общение в Looma';
};

let _audioCtx = null;
function ensureAudio() {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!_audioCtx) _audioCtx = new Ctx();
  if (_audioCtx.state === 'suspended') _audioCtx.resume().catch(() => {});
  return _audioCtx;
}
['pointerdown', 'touchstart', 'click', 'keydown'].forEach(ev => {
  document.addEventListener(ev, () => ensureAudio(), { passive: true });
});

App.playMsgSound = function (isIncoming) {
  const s = App.store && App.store.state && App.store.state.settings;
  if (s && s.sounds === false) return;
  try {
    const ctx = ensureAudio();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    if (isIncoming) {
      osc.frequency.setValueAtTime(659.25, now);        // E5
      osc.frequency.setValueAtTime(987.77, now + 0.09); // B5
    } else {
      osc.frequency.setValueAtTime(523.25, now);
    }
    gain.gain.setValueAtTime(0.95, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.27);
  } catch (e) {}
};

let _globalPollTimer = null;
let _knownLastMids = {};
let _firstSyncDone = false;

App.startGlobalSync = function () {
  if (_globalPollTimer) clearInterval(_globalPollTimer);
  _globalPollTimer = setInterval(async () => {
    if (!App.api || !App.api.token || !App.me) return;
    try {
      const keepFilter = (App.store && App.store.state && App.store.state.filter) || '';
      await App.store.loadChats();
      const chats = App.store.sortedChats ? App.store.sortedChats() : [];
      let hasNewIncoming = false;

      for (const c of chats) {
        const lm = c.lastMessage;
        if (!lm) continue;
        const mid = lm.mid || lm.id;
        const prevMid = _knownLastMids[c.id];
        if (_firstSyncDone && mid && prevMid !== mid) {
          const isFromOther = !lm.out && lm.senderId !== App.me.id && lm.from !== App.me.username;
          if (isFromOther) hasNewIncoming = true;
        }
        if (mid) _knownLastMids[c.id] = mid;
      }
      _firstSyncDone = true;

      if (hasNewIncoming) App.playMsgSound(true);

      const ae = document.activeElement;
      if ((!ae || ae.id !== 'search') && App.components.chatlist) {
        App.components.chatlist.render(keepFilter);
      }
    } catch (e) {}
  }, 2000);
};

App.init = function () {
  const { $, icon } = App.utils;

  App.applyAccent();
  App.applyLang();

  $('menuBtn').innerHTML = icon('menu');
  $('menuBtn').addEventListener('click', () => App.components.settings.open());

  const ncb = $('newChatBtn');
  if (ncb) {
    ncb.innerHTML = icon('edit');
    ncb.addEventListener('click', () => App.components.newchat.open());
  }

  const sw = document.querySelector('#searchWrap .sic');
  if (sw) sw.innerHTML = icon('search');

  App.components.chatlist.bindSearch();

  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    const menus = document.querySelectorAll('.ctxmenu');
    if (menus.length) { App.components.chatview.closeMenu(); return; }
    const ip = $('infopanel');
    if (ip && ip.classList.contains('open')) { App.components.infopanel.close(); return; }
    const cs = $('chatsearch');
    if (cs && cs.classList.contains('open')) { App.components.chatview.toggleSearch(); return; }
    const mb = $('modalback');
    if (mb && mb.classList.contains('open')) { mb.classList.remove('open'); }
  });

  const ball = document.querySelector('#welcome .ball');
  if (ball) ball.innerHTML = icon('logo', 'lg');

  if (!App.api.token) {
    App.auth.show();
    return;
  }
  App.boot();
};

App.boot = async function () {
  try {
    const res = await App.api.me();
    App.me = res.user || res;
  } catch (e) {
    App.auth.show('Не удалось подключиться к серверу. Войдите снова.');
    return;
  }
  App.auth.hide();

  if (App.me && App.me.name) {
    App.store.state.settings.profileName = App.me.name;
    try {
      const ext = JSON.parse(localStorage.getItem('looma_profile_ext') || '{}');
      ext.username = App.me.username ? '@' + App.me.username : ext.username;
      if (App.me.bio) ext.bio = App.me.bio;
      if (App.me.avatar) ext.avatar = App.me.avatar;
      localStorage.setItem('looma_profile_ext', JSON.stringify(ext));
    } catch (e) {}
  }

  try {
    await App.store.loadChats();
    const chats = App.store.sortedChats ? App.store.sortedChats() : [];
    chats.forEach(c => { if (c.lastMessage) _knownLastMids[c.id] = c.lastMessage.mid || c.lastMessage.id; });
    _firstSyncDone = true;
  } catch (e) {
    App.utils.toast('Ошибка загрузки чатов: ' + e.message);
  }
  App.components.chatlist.render('');
  App.startGlobalSync();
};

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', App.init);
} else {
  App.init();
}
