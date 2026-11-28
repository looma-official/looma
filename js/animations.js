/* ================= js/animations.js — Smooth Native Transitions (Desktop + Mobile) ================= */
'use strict';
window.App = window.App || {};

App.animations = (() => {
  function inject() {
    if (document.getElementById('lm-anim-css')) return;
    const st = document.createElement('style');
    st.id = 'lm-anim-css';
    st.textContent = [
      '@keyframes lmFadeSlideUp { from { opacity: 0; transform: translateY(12px) scale(0.985); } to { opacity: 1; transform: translateY(0) scale(1); } }',
      '@keyframes lmFadeSlideRight { from { opacity: 0; transform: translateX(18px); } to { opacity: 1; transform: translateX(0); } }',
      '@keyframes lmMsgIn { from { opacity: 0; transform: translateY(10px) scale(0.96); } to { opacity: 1; transform: translateY(0) scale(1); } }',
      '@keyframes lmMenuIn { from { opacity: 0; transform: scale(0.92) translateY(-6px); } to { opacity: 1; transform: scale(1) translateY(0); } }',
      '@keyframes lmModalIn { from { opacity: 0; transform: scale(0.94) translateY(12px); } to { opacity: 1; transform: scale(1) translateY(0); } }',

      /* Плавный нативный слайд экрана чата и настроек на телефоне */
      '@media (max-width: 768px) {',
      '  #chatpane { display: flex !important; position: fixed !important; inset: 0 !important; z-index: 60 !important; transform: translateX(100%) !important; opacity: 0.96 !important; pointer-events: none !important; transition: transform 0.3s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.25s ease !important; will-change: transform !important; }',
      '  #chatpane.open { transform: translateX(0) !important; opacity: 1 !important; pointer-events: auto !important; }',
      '  #chatpane.closing { transform: translateX(100%) !important; opacity: 0.92 !important; pointer-events: none !important; }',
      '}',

      /* Плавные переходы на компьютере и телефоне при открытии чата, настроек и заглушки */
      '#cheader { animation: lmFadeSlideRight 0.24s cubic-bezier(0.22, 1, 0.36, 1) both; }',
      '#messages { animation: lmFadeSlideUp 0.26s cubic-bezier(0.22, 1, 0.36, 1) both; }',
      '#settingsview { animation: lmFadeSlideRight 0.26s cubic-bezier(0.22, 1, 0.36, 1) both; }',
      '#welcome { animation: lmFadeSlideUp 0.3s cubic-bezier(0.22, 1, 0.36, 1) both; }',

      /* Анимация списка чатов при переключении вкладок */
      '#chatlist .chat { animation: lmFadeSlideUp 0.2s cubic-bezier(0.22, 1, 0.36, 1) both; }',

      /* Анимация пузырей сообщений */
      '#msgsInner .msg { animation: lmMsgIn 0.24s cubic-bezier(0.22, 1, 0.36, 1) both; }',

      /* Контекстные меню, выбор эмодзи и прикрепление файлов */
      '.ctxmenu { transform-origin: top right; animation: lmMenuIn 0.18s cubic-bezier(0.22, 1, 0.36, 1) both; }',
      '#emojipick.open, #attachmenu.open { animation: lmMenuIn 0.2s cubic-bezier(0.22, 1, 0.36, 1) both; }',

      /* Модальные окна и кнопки */
      '#modalback.open > div { animation: lmModalIn 0.24s cubic-bezier(0.22, 1, 0.36, 1) both; }',
      '.iconbtn, .chat, .lm-row, .tg-ip-tile, .ftab { transition: transform 0.16s ease, background-color 0.2s ease, border-color 0.2s ease, color 0.2s ease !important; }',
      '.iconbtn:active, .tg-ip-tile:active, .ftab:active { transform: scale(0.92) !important; }',
      '.chat:active { transform: scale(0.99) !important; }'
    ].join('\n');
    document.head.appendChild(st);
  }

  function slideClosePane(onAfter) {
    const p = document.getElementById('chatpane');
    if (!p) { if (onAfter) onAfter(); return; }
    const isMobile = window.innerWidth <= 768;
    if (!isMobile) {
      p.classList.remove('open');
      if (onAfter) onAfter();
      return;
    }
    p.classList.add('closing');
    p.classList.remove('open');
    setTimeout(() => {
      p.classList.remove('closing');
      if (onAfter) onAfter();
    }, 290);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', inject);
  } else {
    inject();
  }

  return { inject, slideClosePane };
})();
