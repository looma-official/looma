/* ================= components/bubbles.js — Working Blob Audio Player + Clean Stickers + Video ================= */
'use strict';
window.App = window.App || {};
App.components = App.components || {};

App.components.bubbles = (() => {
  const { esc, icon, seeded, fmtDur, fmtSize } = App.utils;

  function dataUrlToBlobUrl(raw) {
    try {
      if (!raw) return '';
      if (raw.startsWith('blob:') || raw.startsWith('http')) return raw;
      const dataUrl = raw.startsWith('data:') ? raw : ('data:audio/webm;base64,' + raw);
      const commaIdx = dataUrl.indexOf(',');
      if (commaIdx === -1) return '';
      const header = dataUrl.slice(0, commaIdx);
      let b64 = dataUrl.slice(commaIdx + 1).replace(/\s/g, '').replace(/-/g, '+').replace(/_/g, '/');
      while (b64.length % 4 !== 0) b64 += '=';
      const mimeMatch = header.match(/:(.*?);/);
      const mime = (mimeMatch && mimeMatch.at(1)) ? mimeMatch.at(1) : 'audio/webm';
      const bin = atob(b64);
      const len = bin.length;
      const bytes = new Uint8Array(len);
      for (let i = 0; i < len; i++) bytes[i] = bin.charCodeAt(i);
      return URL.createObjectURL(new Blob([bytes], { type: mime }));
    } catch (e) {
      return '';
    }
  }

  function waveform(mid, bars) {
    const rnd = seeded(mid || 'x');
    let h = '';
    for (let i = 0; i < (bars || 28); i++)
      h += '<i style="height:' + (5 + Math.round(rnd() * 20)) + 'px"></i>';
    return h;
  }

  function ticksHtml(m) {
    return '<span class="meta">' + esc(m.time) + ' ' +
      '<span class="ticks sent" data-tick>✓</span></span>';
  }
  function metaHtml(m) {
    return '<span class="meta">' + esc(m.time) + '</span>';
  }

  function quoteHtml(q) {
    if (!q || (!q.text && !q.sender)) return '';
    return '<div class="quote" data-q><div class="qsender">' + esc(q.sender) +
      '</div><div class="qtext">' + esc(q.text) + '</div></div>';
  }

  function fwdHtml(m) {
    return m.forwardedFrom
      ? '<div class="fwd">Переслано от ' + esc(m.forwardedFrom) + '</div>' : '';
  }

  function bodyHtml(m) {
    switch (m.kind) {
      case 'image':
        return '<img class="pic" src="' + esc(m.src || m.data) + '" alt="photo" loading="lazy">' +
          (m.text ? '<span class="body">' + esc(m.text) + '</span>' : '');
      case 'video':
        return '<video class="pic" src="' + esc(m.src || m.data) + '" controls playsinline></video>' +
          (m.text ? '<span class="body">' + esc(m.text) + '</span>' : '');
      case 'file':
        return '<a class="file" href="' + esc(m.data || '#') + '" download="' + esc(m.fileName || 'file') + '"><div class="fic">' + icon('file') + '</div>' +
          '<div><div class="fname">' + esc(m.fileName || 'Файл') + '</div>' +
          '<div class="fsize">' + fmtSize(m.fileSize || 0) + '</div></div></a>' +
          (m.text ? '<span class="body">' + esc(m.text) + '</span>' : '');
      case 'voice':
        return '<div class="voice"><button type="button" class="vplay" data-play>' + icon('play', 'sm') +
          '</button><div class="vwave">' + waveform(m.mid) + '</div>' +
          '<span class="vdur">' + fmtDur(m.duration || 0) + '</span></div>';
      case 'sticker': {
        const txt = String(m.text || '👍').trim();
        const isMulti = Array.from(txt).length > 2;
        return '<span class="sticker" style="display:inline-block;max-width:220px;word-break:break-word;line-height:1.15;font-size:' + (isMulti ? '36px' : '54px') + ';">' + esc(txt) + '</span>';
      }
      default:
        return '<span class="body">' + esc(m.text || '') + '</span>';
    }
  }

  function render(chat, m) {
    const d = document.createElement('div');
    const out = m.out || (m.from === (App.me && App.me.username));
    d.className = 'msg ' + (out ? 'out' : 'in') + (m.kind === 'sticker' ? ' stickerbox' : '');
    d.dataset.mid = m.mid || m.id;
    if (m.kind === 'sticker') {
      d.style.maxWidth = '250px';
      d.style.overflow = 'hidden';
    }

    let head = '';
    if (!out && (chat.type === 'group' || chat.type === 'channel') && m.sender)
      head = '<div class="sender" style="color:' + esc(m.color || '#00e5ff') + '">' +
        esc(m.sender) + '</div>';

    d.innerHTML = head + fwdHtml(m) + quoteHtml(m.replyTo) + bodyHtml(m) +
      (out ? ticksHtml(m) : metaHtml(m)) + '<div class="clear"></div>';

    const play = d.querySelector('[data-play]');
    if (play) {
      let audioEl = null;
      play.addEventListener('click', e => {
        e.preventDefault();
        e.stopPropagation();
        if (!m.data) {
          App.utils.toast('Аудиофайл не найден');
          return;
        }
        if (!audioEl) {
          const blobUrl = dataUrlToBlobUrl(m.data);
          if (!blobUrl) {
            App.utils.toast('Не удалось открыть аудио');
            return;
          }
          audioEl = new Audio(blobUrl);
          audioEl.volume = 1.0;
          try {
            const Ctx = window.AudioContext || window.webkitAudioContext;
            if (Ctx) {
              const ctx = new Ctx();
              const src = ctx.createMediaElementSource(audioEl);
              const gain = ctx.createGain();
              gain.gain.value = 3.0;
              src.connect(gain);
              gain.connect(ctx.destination);
            }
          } catch (err) {}
          audioEl.onended = () => {
            play.classList.remove('on');
            play.innerHTML = icon('play', 'sm');
          };
          audioEl.onerror = () => {
            play.classList.remove('on');
            play.innerHTML = icon('play', 'sm');
            App.utils.toast('Ошибка воспроизведения аудио');
          };
        }
        const on = play.classList.toggle('on');
        if (on) {
          play.innerHTML = icon('check', 'sm');
          audioEl.play().catch(() => {
            play.classList.remove('on');
            play.innerHTML = icon('play', 'sm');
          });
        } else {
          play.innerHTML = icon('play', 'sm');
          audioEl.pause();
        }
      });
    }
    return d;
  }

  function animateTicks(bubbleEl) {
    const t = bubbleEl.querySelector('[data-tick]');
    if (!t) return;
    setTimeout(() => { t.textContent = '✓✓'; }, 350);
    setTimeout(() => { t.classList.remove('sent'); t.classList.add('read'); }, 1100);
  }

  return { render, animateTicks };
})();
