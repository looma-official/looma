/* ================= js/app.js — Smooth Drawer Animations + Mobile Keyboard Fix + Working NewChat ================= */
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

  /* Подстройка высоты под клавиатуру на телефоне */
  function setupMobileViewport() {
    if (!window.visualViewport) return;
    const syncVp = () => {
      const h = window.visualViewport.height;
      document.documentElement.style.height = h + 'px';
      document.body.style.height = h + 'px';
      const pane = $('chatpane');
      if (pane && window.innerWidth <= 768) {
        pane.style.height = h + 'px';
        pane.style.top = window.visualViewport.offsetTop + 'px';
      }
      const msgs = $('messages');
      if (msgs && document.activeElement && document.activeElement.id === 'msgInput') {
        msgs.scrollTop = msgs.scrollHeight;
      }
    };
    window.visualViewport.addEventListener('resize', syncVp);
    window.visualViewport.addEventListener('scroll', syncVp);
  }
  setupMobileViewport();

  let booted = false;
  let globalPoll = null;

  function triggerNewChatModal() {
    const back = $('modalback');
    if (back) {
      back.style.cssText = '';
    }
    if (App.components.newchat) {
      if (typeof App.components.newchat.open === 'function') App.components.newchat.open();
      else if (typeof App.components.newchat.show === 'function') App.components.newchat.show();
    }
  }

  function openBuiltInDrawer() {
    let back = document.getElementById('lmDrawerBack');
    if (back) back.remove();

    const en = localStorage.getItem('looma_lang') === 'en';
    const isLight = document.documentElement.getAttribute('data-theme') === 'light';
    const bg = isLight ? '#ffffff' : '#161926';
    const fg = isLight ? '#111827' : '#ffffff';
    const me = App.me || {};
    const name = me.name || 'Пользователь';
    const uname = me.username ? ('@' + me.username) : '@user';
    const avaStyle = me.avatar
      ? 'background-image:url(' + me.avatar + ');background-size:cover;background-position:center;color:transparent;'
      : 'background:linear-gradient(135deg,#10b981,#6c5ce7);color:#fff;';

    back = document.createElement('div');
    back.id = 'lmDrawerBack';
    back.style.cssText = 'position:fixed;inset:0;z-index:99990;background:rgba(0,0,0,0);backdrop-filter:blur(0px);display:flex;transition:background 0.28s ease, backdrop-filter 0.28s ease;';

    const panel = document.createElement('div');
    panel.style.cssText = 'width:285px;max-width:82vw;height:100%;background:' + bg + ';border-right:1px solid rgba(128,128,128,0.14);padding:22px 16px;box-sizing:border-box;display:flex;flex-direction:column;gap:16px;color:' + fg + ';transform:translateX(-100%);transition:transform 0.3s cubic-bezier(0.22,1,0.36,1);box-shadow:16px 0 44px rgba(0,0,0,0.45);';

    panel.innerHTML =
      '<div style="display:flex;align-items:center;gap:12px;padding-bottom:14px;border-bottom:1px solid rgba(128,128,128,0.14);">' +
        '<div class="avatar a50" style="width:52px;height:52px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:18px;flex-shrink:0;' + avaStyle + '">' + initials(name) + '</div>' +
        '<div style="min-width:0;flex:1;">' +
          '<div style="font-weight:700;font-size:15.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + name + '</div>' +
          '<div style="font-size:13px;color:var(--accent,#6c5ce7);font-weight:600;">' + uname + '</div>' +
        '</div>' +
      '</div>' +
      '<div style="display:flex;flex-direction:column;gap:6px;">' +
        '<button type="button" id="drNewGrp" class="lm-dr-btn" style="display:flex;align-items:center;gap:12px;width:100%;padding:10px 12px;border:none;border-radius:12px;background:transparent;color:inherit;font-size:14px;font-weight:600;cursor:pointer;text-align:left;opacity:0;transform:translateX(-14px);transition:transform 0.28s cubic-bezier(0.22,1,0.36,1) 0.05s, opacity 0.25s ease 0.05s, background 0.15s ease;">' +
          '<span style="width:32px;height:32px;border-radius:9px;background:rgba(124,77,255,0.18);color:var(--accent,#8b5cf6);display:flex;align-items:center;justify-content:center;flex-shrink:0;">' + icon('edit', 'sm') + '</span>' +
          '<span>' + (en ? 'New Group / Channel' : 'Создать группу / канал') + '</span>' +
        '</button>' +
        '<button type="button" id="drSaved" class="lm-dr-btn" style="display:flex;align-items:center;gap:12px;width:100%;padding:10px 12px;border:none;border-radius:12px;background:transparent;color:inherit;font-size:14px;font-weight:600;cursor:pointer;text-align:left;opacity:0;transform:translateX(-14px);transition:transform 0.28s cubic-bezier(0.22,1,0.36,1) 0.1s, opacity 0.25s ease 0.1s, background 0.15s ease;">' +
          '<span style="width:32px;height:32px;border-radius:9px;background:rgba(59,130,246,0.18);color:#60a5fa;display:flex;align-items:center;justify-content:center;flex-shrink:0;">' + icon('pin', 'sm') + '</span>' +
          '<span>' + (en ? 'Saved Messages' : 'Избранное') + '</span>' +
        '</button>' +
        '<button type="button" id="drSettings" class="lm-dr-btn" style="display:flex;align-items:center;gap:12px;width:100%;padding:10px 12px;border:none;border-radius:12px;background:transparent;color:inherit;font-size:14px;font-weight:600;cursor:pointer;text-align:left;opacity:0;transform:translateX(-14px);transition:transform 0.28s cubic-bezier(0.22,1,0.36,1) 0.15s, opacity 0.25s ease 0.15s, background 0.15s ease;">' +
          '<span style="width:32px;height:32px;border-radius:9px;background:rgba(16,185,129,0.18);color:#34d399;display:flex;align-items:center;justify-content:center;flex-shrink:0;">' + icon('settings', 'sm') + '</span>' +
          '<span>' + (en ? 'Settings' : 'Настройки') + '</span>' +
        '</button>' +
      '</div>';

    back.appendChild(panel);
    document.body.appendChild(back);

    requestAnimationFrame(() => {
      back.style.background = 'rgba(0,0,0,0.55)';
      back.style.backdropFilter = 'blur(5px)';
      panel.style.transform = 'translateX(0)';
      panel.querySelectorAll('.lm-dr-btn').forEach(b => {
        b.style.opacity = '1';
        b.style.transform = 'translateX(0)';
      });
    });

    const closeDr = () => {
      back.style.background = 'rgba(0,0,0,0)';
      back.style.backdropFilter = 'blur(0px)';
      panel.style.transform = 'translateX(-100%)';
      setTimeout(() => back.remove(), 280);
    };

    back.onclick = e => { if (e.target === back) closeDr(); };
    panel.querySelectorAll('.lm-dr-btn').forEach(b => {
      b.onmouseenter = () => { b.style.background = isLight ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.07)'; };
      b.onmouseleave = () => { b.style.background = 'transparent'; };
    });
    panel.querySelector('#drNewGrp').onclick = () => { closeDr(); setTimeout(triggerNewChatModal, 120); };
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
      newBtn.onclick = triggerNewChatModal;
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
