/* ================= components/settings.js — Visible "Edit Profile" Button + Mobile Avatar ================= */
'use strict';
window.App = window.App || {};
App.components = App.components || {};

App.components.settings = (() => {
  const { $, icon, initials } = App.utils;

  const ACCENTS = [
    '#6c5ce7', '#5b7cfa', '#3b82f6', '#0ea5e9',
    '#14b8a6', '#10b981', '#22c55e', '#84cc16',
    '#eab308', '#f59e0b', '#f97316', '#ef4444',
    '#ec4899', '#d946ef', '#8b5cf6', '#64748b'
  ];
  const THEME_KEY = 'looma_theme';
  const LANG_KEY = 'looma_lang';

  function injectStyles() {
    let st = document.getElementById('lm-settings-css');
    if (!st) {
      st = document.createElement('style');
      st.id = 'lm-settings-css';
      document.head.appendChild(st);
    }
    st.textContent = [
      '#settingsview { display: flex !important; flex-direction: column !important; width: 100% !important; height: 100% !important; max-height: 100dvh !important; overflow-y: auto !important; overflow-x: hidden !important; -webkit-overflow-scrolling: touch !important; background: var(--bg, #0f121c) !important; }',
      '[data-theme="light"] #settingsview { background: #f1f5f9 !important; }',
      '#settingsview .shead { position: sticky !important; top: 0 !important; z-index: 15 !important; flex-shrink: 0 !important; background: var(--panel, #161926) !important; }',
      '#settingsview .sbody { display: flex !important; flex-direction: column !important; gap: 14px !important; padding: 16px 14px 80px !important; max-width: 680px !important; margin: 0 auto !important; width: 100% !important; box-sizing: border-box !important; height: auto !important; max-height: none !important; overflow: visible !important; flex-shrink: 0 !important; }',
      '.lm-card { display: flex !important; flex-direction: column !important; background: var(--panel, #161926) !important; border: 1px solid var(--border, rgba(255,255,255,0.08)) !important; border-radius: 16px !important; padding: 4px 14px !important; box-sizing: border-box !important; height: auto !important; max-height: none !important; overflow: visible !important; flex-shrink: 0 !important; }',
      '[data-theme="light"] .lm-card { background: #ffffff !important; border: 1px solid #d1d5db !important; box-shadow: 0 2px 10px rgba(0,0,0,0.04) !important; }',
      '[data-theme="light"] .lm-title { color: #111827 !important; }',
      '[data-theme="light"] .lm-sub { color: #4b5563 !important; }',
      '[data-theme="light"] #settingsview .shead { background: #ffffff !important; color: #111827 !important; }',
      '.lm-card-pad { padding: 14px !important; }',
      '.lm-row { display: flex !important; flex-direction: row !important; align-items: center !important; justify-content: space-between !important; gap: 12px !important; padding: 12px 0 !important; border-top: 1px solid var(--border, rgba(255,255,255,0.07)) !important; height: auto !important; max-height: none !important; flex-shrink: 0 !important; }',
      '[data-theme="light"] .lm-row { border-top-color: #e5e7eb !important; }',
      '.lm-row:first-child { border-top: none !important; }',
      '.lm-left { display: flex !important; flex-direction: row !important; align-items: center !important; gap: 12px !important; flex: 1 !important; min-width: 0 !important; }',
      '.lm-ico { width: 32px !important; height: 32px !important; border-radius: 8px !important; display: flex !important; align-items: center !important; justify-content: center !important; font-size: 16px !important; font-weight: 800 !important; color: #fff !important; flex-shrink: 0 !important; }',
      '.lm-texts { display: flex !important; flex-direction: column !important; gap: 2px !important; min-width: 0 !important; }',
      '.lm-title { font-size: 14.5px !important; font-weight: 600 !important; color: var(--text, #fff) !important; line-height: 1.25 !important; }',
      '.lm-sub { font-size: 12px !important; color: var(--grey, #8e95a5) !important; line-height: 1.3 !important; word-break: break-word !important; }',
      '.lm-sw { width: 48px !important; height: 28px !important; border-radius: 999px !important; border: none !important; position: relative !important; cursor: pointer !important; flex-shrink: 0 !important; padding: 0 !important; transition: background 0.22s ease !important; }',
      '.lm-sw-knob { position: absolute !important; top: 3px !important; left: 3px !important; width: 22px !important; height: 22px !important; border-radius: 50% !important; background: #ffffff !important; box-shadow: 0 2px 6px rgba(0,0,0,0.35) !important; transition: transform 0.22s cubic-bezier(0.2, 0.8, 0.2, 1) !important; display: block !important; }',
      '.lm-sw[data-on="1"] { background: var(--accent, #6c5ce7) !important; }',
      '.lm-sw[data-on="0"] { background: rgba(120, 120, 128, 0.36) !important; }',
      '.lm-sw[data-on="1"] .lm-sw-knob { transform: translateX(20px) !important; }',
      '.lm-sw[data-on="0"] .lm-sw-knob { transform: translateX(0px) !important; }',
      '.lm-swatches { display: grid !important; grid-template-columns: repeat(8, minmax(0, 1fr)) !important; gap: 8px !important; margin-top: 10px !important; width: 100% !important; max-width: 340px !important; height: auto !important; }',
      '.lm-swatch { width: 100% !important; aspect-ratio: 1 / 1 !important; max-width: 32px !important; border-radius: 50% !important; cursor: pointer !important; border: 2px solid transparent !important; box-sizing: border-box !important; transition: transform 0.15s ease !important; }',
      '.lm-swatch.on { border-color: #ffffff !important; transform: scale(1.12) !important; box-shadow: 0 0 0 2px var(--accent, #6c5ce7) !important; }'
    ].join('\n');
  }

  function mk(tag, cls, css) {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (css) el.style.cssText = css;
    return el;
  }

  function getLang() { try { return localStorage.getItem(LANG_KEY) || 'ru'; } catch (e) { return 'ru'; } }
  function setLang(l) { try { localStorage.setItem(LANG_KEY, l); } catch (e) {} if (App.applyLang) App.applyLang(); }

  function applyThemeMode(isDark) {
    document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
    try { localStorage.setItem(THEME_KEY, isDark ? 'dark' : 'light'); } catch (e) {}
  }

  let savedTheme = 'dark';
  try { savedTheme = localStorage.getItem(THEME_KEY) || 'dark'; } catch (e) {}
  applyThemeMode(savedTheme !== 'light');

  function compressAva(file, cb, onErr) {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        const scale = Math.min(1, 90 / Math.max(img.width, img.height));
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.6);
        URL.revokeObjectURL(url);
        cb(dataUrl);
      } catch (e) {
        URL.revokeObjectURL(url);
        if (onErr) onErr();
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      if (onErr) onErr();
    };
    img.src = url;
  }

  let isEditingProfile = false;

  function makeRow(bg, emoji, title, sub, rightEl, titleColor) {
    const row = mk('div', 'lm-row');
    const left = mk('div', 'lm-left');
    const ico = mk('div', 'lm-ico', 'background:' + bg);
    ico.textContent = emoji;
    const texts = mk('div', 'lm-texts');
    const tEl = mk('div', 'lm-title', titleColor ? ('color:' + titleColor + ' !important;') : '');
    tEl.textContent = title;
    const sEl = mk('div', 'lm-sub');
    sEl.textContent = sub;
    texts.append(tEl, sEl);
    left.append(ico, texts);
    row.append(left);
    if (rightEl) row.append(rightEl);
    return row;
  }

  function makeSwitch(key, isOn, onToggle) {
    const btn = mk('button', 'lm-sw');
    btn.type = 'button';
    btn.dataset.on = isOn ? '1' : '0';
    btn.append(mk('span', 'lm-sw-knob'));
    btn.addEventListener('click', () => {
      const next = btn.dataset.on !== '1';
      btn.dataset.on = next ? '1' : '0';
      onToggle(next);
    });
    return btn;
  }

  function open() {
    injectStyles();
    try {
      if (App.store && App.store.setActive) App.store.setActive(null);
      if (App.components.chatview && App.components.chatview.stopPoll) App.components.chatview.stopPoll();
      if (App.components.chatlist && App.components.chatlist.render) App.components.chatlist.render(App.store.state.filter || '');
      if (App.components.infopanel && App.components.infopanel.close) App.components.infopanel.close();
    } catch (e) {}

    const s = (App.store && App.store.state && App.store.state.settings) || {};
    const en = getLang() === 'en';
    const isDark = document.documentElement.getAttribute('data-theme') !== 'light';
    const curAcc = localStorage.getItem('looma_accent') || s.accent || '#6c5ce7';
    const p = $('chatpane');
    if (!p) return;
    p.classList.remove('closing');
    p.classList.add('open');
    p.innerHTML = '';

    const me = App.me || {};
    const realName = me.name || 'Пользователь';
    const realUser = me.username ? ('@' + me.username) : '@user';
    const realEmail = me.email || '';
    const realBio = me.bio || '';
    const realAva = me.avatar || '';
    const realContact = [me.phone, realEmail].filter(Boolean).join(' • ');

    const root = mk('div', 'open');
    root.id = 'settingsview';

    const shead = mk('div', 'shead');
    const backBtn = mk('button', 'iconbtn');
    backBtn.type = 'button';
    backBtn.innerHTML = icon('back');
    backBtn.onclick = () => { isEditingProfile = false; close(); };
    const h2 = mk('h2');
h2.textContent = en ? 'Looma Settings' : 'Настройки Looma';
shead.append(backBtn, h2);
const sbody = mk('div', 'sbody');
const profCard = mk('div', 'lm-card lm-card-pad');
const profTop = mk('div', '', 'display:flex;align-items:center;gap:12px;width:100%;');
const avaWrap = mk('div', '', 'position:relative;width:60px;height:60px;border-radius:50%;flex-shrink:0;overflow:hidden;cursor:pointer;');
const avaBox = mk('div', 'avatar g2 a60', 'width:100%;height:100%;' + (realAva
? 'background-image:url(' + realAva + ');background-size:cover;background-position:center;color:transparent;'
: 'background:linear-gradient(135deg,#10b981,#6c5ce7);color:#fff;'));
avaBox.textContent = initials(realName);
const avaInp = mk('input', '', 'position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer;z-index:3;');
avaInp.type = 'file';
avaInp.accept = 'image/*';
avaInp.onchange = e => {
const f = e.target.files && e.target.files.item(0);
if (!f) return;
App.utils.toast(en ? 'Uploading photo...' : 'Загружаем фото...');
compressAva(f, async url => {
if (App.me) App.me.avatar = url;
try {
if (App.api && App.api.updateProfile) {
const res = await App.api.updateProfile({ avatar: url });
if (res && res.user) App.me = res.user;
}
App.utils.toast(en ? 'Avatar updated' : 'Аватарка Looma обновлена');
} catch (err) {
App.utils.toast(err.message || 'Ошибка загрузки аватарки');
}
open();
}, () => {
App.utils.toast(en ? 'Unsupported image format' : 'Не удалось обработать фото');
});
};
avaWrap.append(avaBox, avaInp);
profTop.append(avaWrap);
if (!isEditingProfile) {
const infoCol = mk('div', '', 'flex:1;min-width:0;display:flex;flex-direction:column;gap:2px;');
const nEl = mk('div', 'lm-title', 'font-size:16px !important;font-weight:700 !important;');
nEl.textContent = realName;
const uEl = mk('div', '', 'font-size:13px;font-weight:600;color:var(--accent,#6c5ce7);');
uEl.textContent = realUser;
infoCol.append(nEl, uEl);
if (realContact) {
const cEl = mk('div', 'lm-sub');
cEl.textContent = realContact;
infoCol.append(cEl);
}
if (realBio) {
const bEl = mk('div', 'lm-sub');
bEl.textContent = realBio;
infoCol.append(bEl);
}
const editBtn = mk('button', '', 'flex-shrink:0;display:inline-flex;align-items:center;gap:6px;padding:8px 13px;border-radius:10px;border:1px solid rgba(255,255,255,0.14);background:rgba(124,77,255,0.18);color:var(--text,#fff);font-size:12.5px;font-weight:700;cursor:pointer;white-space:nowrap;');
editBtn.type = 'button';
editBtn.innerHTML = icon('edit', 'sm') + '' + (en ? 'Edit' : 'Изменить') + '';
editBtn.onclick = () => { isEditingProfile = true; open(); };
profTop.append(infoCol, editBtn);
profCard.append(profTop);
} else {
const edTitle = mk('div', 'lm-texts');
const t1 = mk('div', 'lm-title'); t1.textContent = en ? 'Edit Profile' : 'Редактирование профиля';
const t2 = mk('div', 'lm-sub'); t2.textContent = en ? 'Update name, tag, email or bio' : 'Измените имя, тег, почту или описание';
edTitle.append(t1, t2);
profTop.append(edTitle);
const formBox = mk('div', '', 'display:flex;flex-direction:column;gap:10px;margin-top:12px;');
const inpStyle = 'padding:10px 12px;border-radius:10px;border:1px solid var(--border);background:rgba(128,128,128,0.12);color:inherit;font-size:14px;width:100%;box-sizing:border-box;';
const inName = mk('input', '', inpStyle); inName.value = realName; inName.placeholder = en ? 'Your name' : 'Ваше имя';
const inUser = mk('input', '', inpStyle); inUser.value = realUser; inUser.placeholder = '@username';
const inEmail = mk('input', '', inpStyle); inEmail.type = 'email'; inEmail.value = realEmail; inEmail.placeholder = en ? 'Email' : 'Почта (email)';
const inBio = mk('input', '', inpStyle); inBio.value = realBio; inBio.placeholder = en ? 'Bio' : 'О себе';
const btnRow = mk('div', '', 'display:flex;gap:8px;justify-content:flex-end;margin-top:4px;');
const cancelB = mk('button', '', 'padding:8px 14px;border-radius:10px;border:1px solid var(--border);background:transparent;color:var(--grey);cursor:pointer;font-weight:600;');
cancelB.type = 'button'; cancelB.textContent = en ? 'Cancel' : 'Отмена';
cancelB.onclick = () => { isEditingProfile = false; open(); };
const saveB = mk('button', '', 'padding:8px 16px;border-radius:10px;border:none;background:var(--accent,#6c5ce7);color:#fff;cursor:pointer;font-weight:700;');
saveB.type = 'button'; saveB.textContent = en ? 'Save' : 'Сохранить';
saveB.onclick = async () => {
const name = inName.value.trim() || 'Пользователь';
const rawUser = inUser.value.trim().replace(/^@+/, '');
const email = inEmail.value.trim().toLowerCase();
const bio = inBio.value.trim();
try {
if (App.api && App.api.updateProfile) {
const res = await App.api.updateProfile({ name, username: rawUser, email, bio });
if (res && res.user) App.me = res.user;
}
App.store.updateSettings({ profileName: name });
isEditingProfile = false;
App.utils.toast(en ? 'Profile saved' : 'Профиль Looma сохранён');
open();
} catch (err) {
App.utils.toast(err.message || 'Ошибка сохранения');
}
};
btnRow.append(cancelB, saveB);
formBox.append(inName, inUser, inEmail, inBio, btnRow);
profCard.append(profTop, formBox);
}
const secLbl = mk('div', '', 'font-size:12px;font-weight:700;letter-spacing:0.6px;color:var(--grey);padding:0 6px;text-transform:uppercase;flex-shrink:0;');
secLbl.textContent = en ? 'Preferences' : 'Основные настройки';
const mainCard = mk('div', 'lm-card');
const langBtns = mk('div', '', 'display:flex;gap:6px;flex-shrink:0;');
const ruBtn = mk('button', '', 'padding:6px 11px;border-radius:9px;border:1px solid var(--border);cursor:pointer;font-weight:700;font-size:12px;background:' + (!en ? curAcc : 'transparent') + ';color:' + (!en ? '#fff' : 'var(--text)') + ';');
ruBtn.type = 'button'; ruBtn.textContent = 'Русский';
ruBtn.onclick = () => { setLang('ru'); App.utils.toast('Язык: Русский'); open(); };
const enBtn = mk('button', '', 'padding:6px 11px;border-radius:9px;border:1px solid var(--border);cursor:pointer;font-weight:700;font-size:12px;background:' + (en ? curAcc : 'transparent') + ';color:' + (en ? '#fff' : 'var(--text)') + ';');
enBtn.type = 'button'; enBtn.textContent = 'English';
enBtn.onclick = () => { setLang('en'); App.utils.toast('Language: English'); open(); };
langBtns.append(ruBtn, enBtn);
mainCard.append(
makeRow('#3b82f6', 'Аа', en ? 'Language' : 'Язык интерфейса', en ? 'Choose Looma display language' : 'Выберите язык отображения Looma', langBtns),
makeRow('#5856d6', '🌙', en ? 'Dark theme' : 'Тёмная тема', en ? 'Deep graphite Looma style (off — light)' : 'Глубокий графитовый стиль Looma (выкл. — светлая)',
makeSwitch('darkTheme', isDark, on => {
applyThemeMode(on);
App.utils.toast(on ? (en ? 'Dark theme enabled' : 'Тёмная тема включена') : (en ? 'Light theme enabled' : 'Светлая тема включена'));
})),
makeRow('#ef4444', '🔔', en ? 'Notifications' : 'Уведомления', en ? 'Show unread message counters' : 'Показывать счётчики непрочитанных сообщений',
makeSwitch('notifications', s.notifications !== false, on => App.store.updateSettings({ notifications: on }))),
makeRow('#f59e0b', '🔊', en ? 'Message sounds' : 'Звуки сообщений', en ? 'Play sound on incoming messages' : 'Воспроизводить звук при новых сообщениях',
makeSwitch('sounds', s.sounds !== false, on => App.store.updateSettings({ sounds: on }))),
makeRow('#14b8a6', '⌨️', en ? 'Send with Enter (PC)' : 'Отправка по Enter (для ПК)', en ? 'Enter — send, Shift+Enter — new line' : 'Enter — отправить, Shift+Enter — новая строка',
makeSwitch('enterToSend', s.enterToSend !== false, on => App.store.updateSettings({ enterToSend: on })))
);
const accCard = mk('div', 'lm-card lm-card-pad');
const accT = mk('div', 'lm-title'); accT.textContent = en ? 'Accent color' : 'Цвет акцента';
const accS = mk('div', 'lm-sub'); accS.textContent = en ? 'Applied to buttons, links and messages' : 'Применяется к кнопкам, ссылкам и сообщениям';
const swGrid = mk('div', 'lm-swatches');
ACCENTS.forEach(c => {
const sw = mk('div', 'lm-swatch' + (curAcc === c ? ' on' : ''), 'background:' + c);
sw.onclick = () => {
if (App.applyAccent) App.applyAccent(c);
if (App.store && App.store.updateSettings) App.store.updateSettings({ accent: c });
swGrid.querySelectorAll('.lm-swatch').forEach(x => x.classList.remove('on'));
sw.classList.add('on');
if (!en) ruBtn.style.background = c; else enBtn.style.background = c;
App.utils.toast(en ? 'Accent color updated' : 'Цвет акцента обновлён');
};
swGrid.append(sw);
});
accCard.append(accT, accS, swGrid);
const accActionsCard = mk('div', 'lm-card');
const outArrow = mk('span', '', 'display:flex;color:var(--grey);'); outArrow.innerHTML = icon('back');
const logoutRow = makeRow('#64748b', '🚪', en ? 'Log out' : 'Выйти из аккаунта', en ? 'Sign out and open login screen' : 'Выйти и открыть окно входа / регистрации', outArrow);
logoutRow.style.cursor = 'pointer';
logoutRow.onclick = () => {
try { Object.keys(localStorage).forEach(k => { if (k.startsWith('tg_') || k.startsWith('looma_profile')) localStorage.removeItem(k); }); } catch (e) {}
if (App.api && App.api.setToken) App.api.setToken(null);
location.reload();
};
const delCross = mk('span', '', 'display:flex;color:#ef4444;'); delCross.innerHTML = icon('close');
const delRow = makeRow('#ef4444', '🗑️', en ? 'Delete account' : 'Удалить аккаунт', en ? 'Permanently delete account from server' : 'Навсегда удалить этот аккаунт с сервера', delCross, '#ef4444');
delRow.style.cursor = 'pointer';
delRow.onclick = async () => {
const ok = confirm(en ? 'Delete your account permanently?' : 'Точно удалить этот аккаунт навсегда? Номер, почта и @username снова станут свободны.');
if (!ok) return;
try { if (App.api && App.api.deleteAccount) await App.api.deleteAccount(); } catch (e) {}
try { Object.keys(localStorage).forEach(k => { if (k.startsWith('tg_') || k.startsWith('looma_profile')) localStorage.removeItem(k); }); } catch (e) {}
location.reload();
};
accActionsCard.append(logoutRow, delRow);
sbody.append(profCard, secLbl, mainCard, accCard, accActionsCard);
root.append(shead, sbody);
p.append(root);
}
function close() {
const p = $('chatpane');
if (!p) return;
const finish = () => {
const en = getLang() === 'en';
p.innerHTML = '';
const wel = mk('div', '', 'display:flex;flex-direction:column;align-items:center;justify-content:center;height:100%;width:100%;gap:16px;text-align:center;padding:24px;box-sizing:border-box;');
wel.id = 'welcome';
const ball = mk('div', 'ball', 'width:92px;height:92px;border-radius:50%;background:linear-gradient(135deg,#00e5ff,#6c47ff,#ff4fd8);display:flex;align-items:center;justify-content:center;box-shadow:0 16px 40px rgba(108,71,255,0.35);color:#fff;');
ball.innerHTML = icon('logo', 'lg');
const txt = mk('p', '', 'font-size:15px;font-weight:500;color:var(--grey,#8e95a5);margin:0;');
txt.id = 'welcomeText';
txt.textContent = en ? 'Select a chat to start messaging in Looma' : 'Выберите чат, чтобы начать общение в Looma';
wel.append(ball, txt);
p.append(wel);
};
if (App.animations && App.animations.slideClosePane) {
App.animations.slideClosePane(finish);
} else {
p.classList.remove('open');
finish();
}
}
return { open, close };
})();
