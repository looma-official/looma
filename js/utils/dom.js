/* ================= utils/dom.js — Direct Self-Contained SVG Icons + Cyrillic Initials ================= */
'use strict';
window.App = window.App || {};
App.utils = App.utils || {};

App.utils.$ = id => document.getElementById(id);
App.utils.$$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

App.utils.esc = s => String(s == null ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');

(() => {
  const S = 'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';
  const F = 'fill="currentColor" stroke="none"';

  const ICONS = {
    menu: '<line x1="3" y1="6" x2="21" y2="6" ' + S + '/><line x1="3" y1="12" x2="21" y2="12" ' + S + '/><line x1="3" y1="18" x2="21" y2="18" ' + S + '/>',
    search: '<circle cx="11" cy="11" r="7" ' + S + '/><line x1="21" y1="21" x2="16.65" y2="16.65" ' + S + '/>',
    back: '<polyline points="15 18 9 12 15 6" ' + S + '/>',
    more: '<circle cx="12" cy="5" r="2" ' + F + '/><circle cx="12" cy="12" r="2" ' + F + '/><circle cx="12" cy="19" r="2" ' + F + '/>',
    attach: '<path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" ' + S + '/>',
    emoji: '<circle cx="12" cy="12" r="10" ' + S + '/><path d="M8 14s1.5 2 4 2 4-2 4-2" ' + S + '/><circle cx="9" cy="9" r="1.2" ' + F + '/><circle cx="15" cy="9" r="1.2" ' + F + '/>',
    mic: '<path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" ' + S + '/><path d="M19 10v2a7 7 0 0 1-14 0v-2" ' + S + '/><line x1="12" y1="19" x2="12" y2="23" ' + S + '/><line x1="8" y1="23" x2="16" y2="23" ' + S + '/>',
    send: '<path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z" ' + F + '/>',
    pin: '<path d="M16 12V4h1V2H7v2h1v8l-2 2v2h5.2v6h1.6v-6H18v-2l-2-2z" ' + F + '/>',
    mute: '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" ' + S + '/><line x1="23" y1="9" x2="17" y2="15" ' + S + '/><line x1="17" y1="9" x2="23" y2="15" ' + S + '/>',
    check: '<polyline points="20 6 9 17 4 12" ' + S + '/>',
    'check-double': '<polyline points="18 6 7 17 2 12" ' + S + '/><polyline points="22 10 13.5 18.5 11 16" ' + S + '/>',
    play: '<polygon points="6 4 20 12 6 20 6 4" ' + F + '/>',
    file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" ' + S + '/><polyline points="14 2 14 8 20 8" ' + S + '/>',
    image: '<rect x="3" y="3" width="18" height="18" rx="2" ' + S + '/><circle cx="8.5" cy="8.5" r="1.5" ' + F + '/><polyline points="21 15 16 10 5 21" ' + S + '/>',
    settings: '<circle cx="12" cy="12" r="3" ' + S + '/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l-.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" ' + S + '/>',
    close: '<line x1="18" y1="6" x2="6" y2="18" ' + S + '/><line x1="6" y1="6" x2="18" y2="18" ' + S + '/>',
    edit: '<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" ' + S + '/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" ' + S + '/>',
    logo: '<path d="M7 4h3.5v13H18v3H7V4z" ' + F + '/>'
  };

  App.utils.icon = (name, cls) => {
    const sz = cls === 'lg' ? 42 : (cls === 'sm' ? 16 : 20);
    const body = ICONS[name] || ICONS.logo;
    return '<svg class="ic' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" width="' + sz + '" height="' + sz + '" style="width:' + sz + 'px;height:' + sz + 'px;flex-shrink:0;display:inline-block;vertical-align:middle;" aria-hidden="true">' + body + '</svg>';
  };
})();

App.utils.el = html => {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
};

App.utils.initials = name => {
  const s = String(name || '').trim();
  if (!s) return 'L';
  if (s === 'Избранное' || s === 'Saved Messages' || s === '★') return '★';
  const parts = s.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return (Array.from(parts.slice(0, 1).join('')).slice(0, 1).join('') +
            Array.from(parts.slice(1, 2).join('')).slice(0, 1).join('')).toUpperCase();
  }
  return Array.from(s).slice(0, 2).join('').toUpperCase();
};

App.utils.avatar = (chat, size) =>
  '<div class="avatar ' + (chat.grad || 'g2') + ' ' + (size || 'a50') + '">' +
  App.utils.initials(chat.name) + '</div>';

App.utils.toast = msg => {
  let t = App.utils.$('toast');
  if (!t) {
    t = document.createElement('div');
    t.id = 'toast';
    document.body.appendChild(t);
  }
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(t._h);
  t._h = setTimeout(() => t.classList.remove('show'), 1800);
};
