/* ================= js/animations.js — Ultra-Smooth Native Transitions & Spring Micro-Interactions ================= */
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
      '@keyframes lmMsgIn { from { opacity: 0; transform: translateY(10px) scale(0.95); } to { opacity: 1; transform: translateY(0) scale(1); } }',
      '@keyframes lmMenuIn { from { opacity: 0; transform: scale(0.9) translateY(-6px); } to { opacity: 1; transform: scale(1) translateY(0); } }',
      '@keyframes lmModalIn { from { opacity: 0; transform: scale(0.93) translateY(14px); } to { opacity: 1; transform: scale(1) translateY(0); } }',
      '@keyframes lmBackdropIn { from { opacity: 0; } to { opacity: 1; } }',
      '@keyframes lmPulseSoft { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.04); } }',

      '@media (max-width: 768px) {',
      '  #chatpane { display: flex !important; position: fixed !important; inset: 0 !important; z-index: 60 !important; transform: translateX(100%) !important; opacity: 0.96 !important; pointer-events: none !important; transition: transform 0.32s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.26s ease !important; will-change: transform !important; }',
      '  #chatpane.open { transform: translateX(0) !important; opacity: 1 !important; pointer-events: auto !important; }',
      '  #chatpane.closing { transform: translateX(100%) !important; opacity: 0.92 !important; pointer-events: none !important; }',
      '}',

      '#cheader { animation: lmFadeSlideRight 0.25s cubic-bezier(0.22, 1, 0.36, 1) both; }',
      '#messages { animation: lmFadeSlideUp 0.26s cubic-bezier(0.22, 1, 0.36, 1) both; }',
      '#settingsview { animation: lmFadeSlideRight 0.28s cubic-bezier(0.22, 1, 0.36, 1) both; }',
      '#welcome { animation: lmFadeSlideUp 0.32s cubic-bezier(0.22, 1, 0.36, 1) both; }',
      '#welcome .ball { animation: lmPulseSoft 3.6s ease-in-out infinite; }',

      /* Плавное появление карточек в настройках */
      '.lm-card { animation: lmFadeSlideUp 0.28s cubic-bezier(0.22, 1, 0.36, 1) backwards; }',
      '.lm-card:nth-child(2) { animation-delay: 0.03s; }',
      '.lm-card:nth-child(3) { animation-delay: 0.06s; }',
      '.lm-card:nth-child(4) { animation-delay: 0.09s; }',
      '.lm-card:nth-child(5) { animation-delay: 0.12s; }',

      /* Плавные сообщения, всплывающие меню и все модальные окна (включая юридические и пересылку) */
      '#msgsInner .msg { animation: lmMsgIn 0.22s cubic-bezier(0.22, 1, 0.36, 1) both; }',
      '.ctxmenu, .lm-popup-menu { transform-origin: top right; animation: lmMenuIn 0.18s cubic-bezier(0.22, 1, 0.36, 1) both; }',
      '#emojipick.open, #attachmenu.open { animation: lmMenuIn 0.2s cubic-bezier(0.22, 1, 0.36, 1) both; }',
      '#modalback.open, #authOverlay, #loomaLegalModal, #lmForwardOverlay { animation: lmBackdropIn 0.2s ease both; }',
      '#modalback.open > div, #authOverlay > div, #loomaLegalModal > div, #lmForwardOverlay > div { animation: lmModalIn 0.26s cubic-bezier(0.22, 1, 0.36, 1) both; }',

      /* Плавное раскрытие поиска и ответа на сообщение */
      '#chatsearch, #replybar { transition: max-height 0.24s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.2s ease, padding 0.24s ease !important; }',

      /* Тактильный пружинный отклик на нажатие кнопок и строк */
      'button, .iconbtn, .chat, .lm-row, .tg-ip-tile, .ftab, .lm-swatch { transition: transform 0.16s cubic-bezier(0.22, 1, 0.36, 1), background-color 0.2s ease, border-color 0.2s ease, color 0.2s ease, opacity 0.2s ease !important; }',
      'button:active:not(:disabled), .iconbtn:active, .tg-ip-tile:active, .ftab:active { transform: scale(0.94) !important; }',
      '.chat:active, .lm-row:active { transform: scale(0.985) !important; }'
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
    }, 300);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', inject);
  } else {
    inject();
  }

  return { inject, slideClosePane };
})();
