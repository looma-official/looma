/* ================= components/settings.js — Smooth Slide Back + Mobile Scroll + Email Binding ================= */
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
  const PROFILE_EXT_KEY = 'looma_profile_ext';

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
  function getExt() { try { return JSON.parse(localStorage.getItem(PROFILE_EXT_KEY) || '{}'); } catch (e) { return {}; } }
  function saveExt(patch) { const next = Object.assign(getExt(), patch); try { localStorage.setItem(PROFILE_EXT_KEY, JSON.stringify(next)); } catch (e) {} return next; }

  function applyThemeMode(isDark) {
    document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
    try { localStorage.setItem(THEME_KEY, isDark ? 'dark' : 'light'); } catch (e) {}
  }

  let savedTheme = 'dark';
  try { savedTheme = localStorage.getItem(THEME_KEY) || 'dark'; } catch (e) {}
  applyThemeMode(savedTheme !== 'light');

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
    const ext = getExt();
    const en = getLang() === 'en';
    const isDark = document.documentElement.getAttribute('data-theme') !== 'light';
    const curAcc = localStorage.getItem('looma_accent') || s.accent || '#6c5ce7';
    const p = $('chatpane');
    if (!p) return;
    p.classList.remove('closing');
    p.classList.add('open');
    p.innerHTML = '';

    const realName = (App.me && App.me.name) ? App.me.name : (s.profileName && s.profileName !== 'Looma User' ? s.profileName : 'Пользователь');
    const realUser = (App.me && App.me.username) ? ('@' + App.me.username) : (ext.username || '@user');
    const realEmail = (App.me && App.me.email) ? App.me.email : '';
    const realBio = (App.me && App.me.bio !== undefined) ? App.me.bio : (ext.bio || '');
    const realAva = (App.me && App.me.avatar) ? App.me.avatar : ext.avatar;
