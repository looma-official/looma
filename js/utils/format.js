/* ================= utils/format.js — Initials + Saved Star + Voice Waveform Seed ================= */
'use strict';
window.App = window.App || {};
App.utils = App.utils || {};

(() => {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[m]));

  function initials(name) {
    const s = String(name || '').trim();
    if (!s) return 'L';
    if (s === 'Избранное' || s === 'Saved Messages' || s === '★') return '★';
    const parts = s.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      const a = Array.from(parts.slice(0, 1).join('')).slice(0, 1).join('');
      const b = Array.from(parts.slice(1, 2).join('')).slice(0, 1).join('');
      return (a + b).toUpperCase();
    }
    return Array.from(s).slice(0, 2).join('').toUpperCase();
  }

  function fmtSize(b) {
    if (!b) return '0 Б';
    const u = ['Б', 'КБ', 'МБ', 'ГБ'];
    let i = 0;
    while (b >= 1024 && i < u.length - 1) { b /= 1024; i++; }
    return (i ? b.toFixed(1) : b) + ' ' + u[i];
  }

  function fmtDur(s) {
    s = Math.max(0, Math.round(s || 0));
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  }

  function seeded(seed) {
    let h = 2166136261 >>> 0;
    const str = String(seed || 'looma');
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return () => {
      h += 0x6D2B79F5;
      let t = Math.imul(h ^ (h >>> 15), 1 | h);
      t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function avatar(obj, sizeClass) {
    const sz = sizeClass || 'a44';
    const ini = initials(obj && (obj.name || obj.title));
    const col = (obj && obj.color) || '#6c5ce7';
    const style = (obj && obj.avatar)
      ? 'background-image:url(' + obj.avatar + ');background-size:cover;background-position:center;color:transparent;'
      : 'background:' + esc(col) + ';';
    return '<div class="avatar ' + ((obj && obj.grad) || 'g2') + ' ' + sz + '" style="' + style + '">' + esc(ini) + '</div>';
  }

  Object.assign(App.utils, { esc, initials, fmtSize, fmtDur, seeded, avatar });
})();
