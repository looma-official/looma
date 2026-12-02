/* ================= components/bubbles.js — Live Voice Counter + Scrubbing + Photo Frame + Lightbox ================= */
'use strict';
window.App = window.App || {};
App.components = App.components || {};

App.components.bubbles = (() => {
  const { esc, icon, seeded, fmtDur, fmtSize } = App.utils;

  function openLightbox(src) {
    if (!src) return;
    const old = document.getElementById('lmLightbox');
    if (old) old.remove();

    const overlay = document.createElement('div');
    overlay.id = 'lmLightbox';
    overlay.style.cssText = 'position:fixed;inset:0;z-index:999999;background:rgba(8,10,18,0.88);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);display:flex;align-items:center;justify-content:center;padding:20px;box-sizing:border-box;opacity:0;transition:opacity 0.22s ease;';

    const topBar = document.createElement('div');
    topBar.style.cssText = 'position:absolute;top:16px;right:18px;display:flex;align-items:center;gap:10px;z-index:2;';

    const dlBtn = document.createElement('a');
    dlBtn.href = src;
    dlBtn.download = 'looma_' + Date.now() + '.png';
    dlBtn.title = 'Скачать';
    dlBtn.style.cssText = 'height:38px;padding:0 14px;border-radius:19px;background:rgba(255,255,255,0.14);color:#fff;text-decoration:none;font-size:13px;font-weight:600;display:flex;align-items:center;justify-content:center;backdrop-filter:blur(6px);transition:background 0.15s ease;';
    dlBtn.textContent = '⬇ Скачать';
    dlBtn.onmouseenter = () => { dlBtn.style.background = 'rgba(255,255,255,0.24)'; };
    dlBtn.onmouseleave = () => { dlBtn.style.background = 'rgba(255,255,255,0.14)'; };

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.title = 'Закрыть (Esc)';
    closeBtn.style.cssText = 'width:38px;height:38px;border:none;border-radius:50%;background:rgba(255,255,255,0.14);color:#fff;display:flex;align-items:center;justify-content:center;cursor:pointer;transition:background 0.15s ease;';
    closeBtn.innerHTML = icon('close');
    closeBtn.onmouseenter = () => { closeBtn.style.background = 'rgba(239,68,68,0.75)'; };
    closeBtn.onmouseleave = () => { closeBtn.style.background = 'rgba(255,255,255,0.14)'; };

    topBar.append(dlBtn, closeBtn);

    const img = document.createElement('img');
    img.src = src;
    img.style.cssText = 'max-width:94vw;max-height:88vh;border-radius:14px;box-shadow:0 24px 64px rgba(0,0,0,0.75);object-fit:contain;transform:scale(0.94);transition:transform 0.24s cubic-bezier(0.2,0.8,0.2,1);user-select:none;';

    overlay.append(topBar, img);
    document.body.appendChild(overlay);

    requestAnimationFrame(() => {
      overlay.style.opacity = '1';
      img.style.transform = 'scale(1)';
    });

    const close = () => {
      document.removeEventListener('keydown', onKey);
      overlay.style.opacity = '0';
      img.style.transform = 'scale(0.94)';
      setTimeout(() => overlay.remove(), 220);
    };

    const onKey = e => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    closeBtn.onclick = close;
    overlay.onclick = e => { if (e.target === overlay) close(); };
  }

  function buildAudioSrc(raw) {
    if (!raw) return '';
    const s = String(raw).trim();
    if (s.startsWith('blob:') || s.startsWith('http') || s.startsWith('data:')) return s;
    const cleanB64 = s.replace(/\s/g, '');
    if (cleanB64.startsWith('AAAA')) return 'data:audio/mp4;base64,' + cleanB64;
    if (cleanB64.startsWith('T2dn')) return 'data:audio/ogg;base64,' + cleanB64;
    return 'data:audio/webm;base64,' + cleanB64;
  }

  function waveform(mid, bars) {
    const rnd = seeded(mid || 'x');
    let h = '';
    for (let i = 0; i < (bars || 28); i++)
      h += '<i style="height:' + (5 + Math.round(rnd() * 20)) + 'px;opacity:0.42;transition:opacity 0.1s ease, background-color 0.1s ease;"></i>';
    return h;
  }

  function ticksHtml(m, extraCls) {
    return '<span class="meta' + (extraCls ? ' ' + extraCls : '') + '">' + esc(m.time) + ' ' +
      '<span class="ticks sent" data-tick>✓</span></span>';
  }

  function metaHtml(m, extraCls) {
    return '<span class="meta' + (extraCls ? ' ' + extraCls : '') + '">' + esc(m.time) + '</span>';
  }

  function quoteHtml(q) {
    if (!q || (!q.text && !q.sender)) return '';
    const refMid = q.mid ? (' data-ref="' + esc(q.mid) + '"') : '';
    return '<div class="quote" data-q' + refMid + '><div class="qsender">' + esc(q.sender) +
      '</div><div class="qtext">' + esc(q.text) + '</div></div>';
  }

  function fwdHtml(m) {
    return m.forwardedFrom
      ? '<div class="fwd">Переслано от ' + esc(m.forwardedFrom) + '</div>' : '';
  }

  function bodyHtml(m) {
    switch (m.kind) {
      case 'image':
        return '<div class="picwrap" style="display:block;position:relative;overflow:hidden;border-radius:13px;line-height:0;background:rgba(0,0,0,0.2);"><img class="pic" src="' + esc(m.src || m.data) + '" alt="photo" loading="lazy" style="display:block;width:100%;max-width:300px;max-height:340px;object-fit:cover;border-radius:13px;margin:0;cursor:zoom-in;"></div>' +
          (m.text ? '<div class="piccap" style="padding:7px 8px 2px;line-height:1.45;"><span class="body">' + esc(m.text) + '</span></div>' : '');
      case 'video':
        return '<div class="picwrap" style="display:block;position:relative;overflow:hidden;border-radius:13px;line-height:0;background:rgba(0,0,0,0.2);"><video class="pic" src="' + esc(m.src || m.data) + '" controls playsinline style="display:block;width:100%;max-width:300px;max-height:340px;object-fit:cover;border-radius:13px;margin:0;"></video></div>' +
          (m.text ? '<div class="piccap" style="padding:7px 8px 2px;line-height:1.45;"><span class="body">' + esc(m.text) + '</span></div>' : '');
      case 'file':
        return '<a class="file" href="' + esc(m.data || '#') + '" download="' + esc(m.fileName || 'file') + '"><div class="fic">' + icon('file') + '</div>' +
          '<div><div class="fname">' + esc(m.fileName || 'Файл') + '</div>' +
          '<div class="fsize">' + fmtSize(m.fileSize || 0) + '</div></div></a>' +
          (m.text ? '<span class="body">' + esc(m.text) + '</span>' : '');
      case 'voice':
        return '<div class="voice" style="display:flex;align-items:center;gap:10px;min-width:230px;padding:4px 0;">' +
          '<button type="button" class="vplay" data-play style="flex-shrink:0;">' + icon('play', 'sm') + '</button>' +
          '<div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:4px;">' +
            '<div class="vwave" data-wave style="display:flex;align-items:center;gap:2px;height:24px;cursor:pointer;">' + waveform(m.mid) + '</div>' +
            '<div style="display:flex;align-items:center;justify-content:space-between;font-size:11px;opacity:0.85;font-variant-numeric:tabular-nums;">' +
              '<span class="vdur" data-vdur>' + fmtDur(m.duration || 0) + '</span>' +
            '</div>' +
          '</div>' +
        '</div>';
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
    const isSticker = m.kind === 'sticker';
    const isMedia = m.kind === 'image' || m.kind === 'video';
    const hasCaption = !!(m.text && String(m.text).trim());
    const hasHeader = (!out && (chat.type === 'group' || chat.type === 'channel') && m.sender) || !!m.forwardedFrom || !!(m.replyTo && (m.replyTo.text || m.replyTo.sender));

    let cls = 'msg ' + (out ? 'out' : 'in');
    if (isSticker) cls += ' stickerbox';
    if (isMedia) cls += hasCaption ? ' mediacard hascap' : ' mediacard nocap';
    if (isMedia && hasHeader) cls += ' hashead';

    d.className = cls;
    d.dataset.mid = m.mid || m.id;
    d.style.webkitTouchCallout = 'none';

    if (isSticker) {
      d.style.maxWidth = '250px';
      d.style.overflow = 'hidden';
      d.style.background = 'transparent';
    } else if (out) {
      d.style.background = 'var(--accent, #6c5ce7)';
      d.style.color = '#ffffff';
    }

    if (isMedia) {
      d.style.padding = '5px';
      d.style.borderRadius = '18px';
      d.style.overflow = 'hidden';
      d.style.boxSizing = 'border-box';
    }

    let head = '';
    if (!out && (chat.type === 'group' || chat.type === 'channel') && m.sender)
      head = '<div class="sender" style="color:' + esc(m.color || '#00e5ff') + '">' +
        esc(m.sender) + '</div>';

    const topMeta = head + fwdHtml(m) + quoteHtml(m.replyTo);
    const wrappedTop = (isMedia && topMeta) ? ('<div class="mediatop" style="padding:4px 8px 6px;">' + topMeta + '</div>') : topMeta;
    const isOverlayTime = isMedia && !hasCaption;

    d.innerHTML = wrappedTop + bodyHtml(m) +
      (out ? ticksHtml(m, isOverlayTime ? 'picmeta' : '') : metaHtml(m, isOverlayTime ? 'picmeta' : '')) +
      '<div class="clear"></div>';

    if (isOverlayTime) {
      const metaEl = d.querySelector('.meta.picmeta');
      if (metaEl) {
        metaEl.style.cssText = 'position:absolute;right:12px;bottom:12px;margin:0;float:none;line-height:1.2;background:rgba(12,15,26,0.72);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);color:#ffffff;opacity:1;padding:3px 8px;border-radius:11px;border:1px solid rgba(255,255,255,0.18);box-shadow:0 2px 8px rgba(0,0,0,0.32);z-index:2;display:flex;align-items:center;gap:4px;font-size:11px;';
      }
    }
const picEl = d.querySelector('img.pic');
if (picEl) {
picEl.addEventListener('click', e => {
e.stopPropagation();
openLightbox(picEl.src);
});
}
const quoteEl = d.querySelector('[data-q]');
if (quoteEl && quoteEl.dataset.ref) {
quoteEl.addEventListener('click', e => {
e.stopPropagation();
const target = document.querySelector('#msgsInner .msg[data-mid="' + quoteEl.dataset.ref + '"]');
if (target) {
target.scrollIntoView({ behavior: 'smooth', block: 'center' });
target.classList.add('hl');
setTimeout(() => target.classList.remove('hl'), 1400);
}
});
}
const play = d.querySelector('[data-play]');
if (play) {
let audioEl = null;
const durLabel = d.querySelector('[data-vdur]');
const waveBox = d.querySelector('[data-wave]');
const bars = waveBox ? Array.from(waveBox.querySelectorAll('i')) : [];
const fallbackDur = Number(m.duration || 0);
const updateProgress = () => {
if (!audioEl) return;
const realTotal = (isFinite(audioEl.duration) && audioEl.duration > 0) ? audioEl.duration : fallbackDur;
const cur = audioEl.currentTime || 0;
const ratio = realTotal > 0 ? Math.min(1, cur / realTotal) : 0;
const activeCount = Math.round(ratio * bars.length);
bars.forEach((b, idx) => {
b.style.opacity = idx < activeCount ? '1' : '0.42';
});
if (durLabel) {
durLabel.textContent = fmtDur(Math.floor(cur)) + ' / ' + fmtDur(Math.max(1, Math.round(realTotal)));
}
};
const resetProgress = () => {
bars.forEach(b => { b.style.opacity = '0.42'; });
if (durLabel) {
const total = (audioEl && isFinite(audioEl.duration) && audioEl.duration > 0) ? Math.round(audioEl.duration) : fallbackDur;
durLabel.textContent = fmtDur(total);
}
};
const ensureAudio = () => {
if (audioEl) return audioEl;
const srcUrl = buildAudioSrc(m.data);
audioEl = new Audio(srcUrl);
audioEl.preload = 'auto';
audioEl.volume = 1.0;
audioEl.addEventListener('loadedmetadata', () => {
if (durLabel && isFinite(audioEl.duration) && audioEl.duration > 0 && audioEl.paused) {
durLabel.textContent = fmtDur(Math.round(audioEl.duration));
}
});
audioEl.addEventListener('timeupdate', updateProgress);
audioEl.addEventListener('ended', () => {
play.classList.remove('on');
play.innerHTML = icon('play', 'sm');
audioEl.currentTime = 0;
resetProgress();
});
audioEl.addEventListener('error', () => {
play.classList.remove('on');
play.innerHTML = icon('play', 'sm');
App.utils.toast('Ошибка воспроизведения');
});
return audioEl;
};
if (waveBox) {
waveBox.addEventListener('click', e => {
e.stopPropagation();
if (!m.data) return;
const a = ensureAudio();
const rect = waveBox.getBoundingClientRect();
const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
const total = (isFinite(a.duration) && a.duration > 0) ? a.duration : fallbackDur;
if (total > 0) {
a.currentTime = ratio * total;
updateProgress();
}
});
}
play.addEventListener('click', e => {
e.preventDefault();
e.stopPropagation();
if (!m.data) {
App.utils.toast('Аудио ещё загружается, нажмите через секунду');
return;
}
const a = ensureAudio();
const on = play.classList.toggle('on');
if (on) {
play.innerHTML = '';
a.play().catch(() => {
play.classList.remove('on');
play.innerHTML = icon('play', 'sm');
});
} else {
play.innerHTML = icon('play', 'sm');
a.pause();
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
return { render, animateTicks, openLightbox };
})();
