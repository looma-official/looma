/* ================= components/inputbar.js — Pure DOM Inputbar + 4000-char Telegram Limit + Lossless Voice ================= */
'use strict';
window.App = window.App || {};
App.components = App.components || {};

App.components.inputbar = (() => {
  const { $, esc, icon } = App.utils;
  const MAX_MSG_LEN = 4000;
  let currentChat = null;
  let recTimer = null, recSecs = 0, recStartAt = 0, mediaRec = null, audioChunks = [];
  let lastTypePing = 0;

  function isEn() { return localStorage.getItem('looma_lang') === 'en'; }

  function setupScrollDownFab() {
    const msgsBox = $('messages');
    const pane = $('chatpane');
    if (!msgsBox || !pane) return;

    const oldFab = document.getElementById('lmScrollDownFab');
    if (oldFab) oldFab.remove();

    const fab = document.createElement('button');
    fab.id = 'lmScrollDownFab';
    fab.type = 'button';
    fab.title = isEn() ? 'Scroll to bottom' : 'В конец чата';
    fab.style.cssText = 'position:absolute;right:18px;bottom:74px;width:40px;height:40px;border-radius:50%;border:1px solid var(--border);background:var(--panel,#161926);color:var(--text,#fff);box-shadow:0 6px 20px rgba(0,0,0,0.38);display:flex;align-items:center;justify-content:center;cursor:pointer;z-index:45;opacity:0;transform:translateY(12px) scale(0.85);pointer-events:none;transition:opacity 0.2s ease, transform 0.22s cubic-bezier(0.2,0.8,0.2,1);';

    const ns = 'http://w3.org';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('width', '20');
    svg.setAttribute('height', '20');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2.4');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    const poly = document.createElementNS(ns, 'polyline');
    poly.setAttribute('points', '6 9 12 15 18 9');
    svg.appendChild(poly);
    fab.appendChild(svg);

    fab.onclick = () => {
      msgsBox.scrollTo({ top: msgsBox.scrollHeight, behavior: 'smooth' });
    };

    pane.appendChild(fab);

    const checkScroll = () => {
      const distFromBottom = msgsBox.scrollHeight - msgsBox.scrollTop - msgsBox.clientHeight;
      const show = distFromBottom > 180;
      fab.style.opacity = show ? '1' : '0';
      fab.style.transform = show ? 'translateY(0) scale(1)' : 'translateY(12px) scale(0.85)';
      fab.style.pointerEvents = show ? 'auto' : 'none';
    };

    msgsBox.addEventListener('scroll', checkScroll, { passive: true });
  }

  function autoResizeInput(el) {
    if (!el) return;
    el.style.height = 'auto';
    const nextH = Math.min(el.scrollHeight, 124);
    el.style.height = Math.max(40, nextH) + 'px';
  }

  function updateCharCounter(len) {
    const counter = $('lmCharCounter');
    if (!counter) return;
    const left = MAX_MSG_LEN - len;
    if (left <= 350) {
      counter.style.display = 'block';
      counter.textContent = String(left);
      counter.style.color = left <= 0 ? '#ef4444' : (left <= 100 ? '#f59e0b' : 'var(--grey, #8e95a5)');
    } else {
      counter.style.display = 'none';
    }
  }

  function mount(container, chat) {
    if (!container) return;
    currentChat = chat;
    const en = isEn();
    setupScrollDownFab();
    container.innerHTML = '';

    if (chat.type === 'channel' && chat.canPost === false) {
      const notice = document.createElement('div');
      notice.style.cssText = 'width:100%;text-align:center;padding:12px;color:var(--grey);font-size:13.5px;font-weight:600;';
      notice.textContent = en ? 'Only channel administrators can post messages' : 'Только администраторы канала могут публиковать посты';
      container.appendChild(notice);
      return;
    }

    container.style.alignItems = 'flex-end';
    container.style.position = 'relative';

    const charCounter = document.createElement('div');
    charCounter.id = 'lmCharCounter';
    charCounter.style.cssText = 'display:none;position:absolute;right:16px;top:-22px;padding:2px 8px;border-radius:10px;background:var(--panel,#161926);border:1px solid var(--border);font-size:11.5px;font-weight:700;pointer-events:none;z-index:20;box-shadow:0 4px 12px rgba(0,0,0,0.3);';

    const bAttach = document.createElement('button');
    bAttach.type = 'button';
    bAttach.className = 'iconbtn';
    bAttach.id = 'bAttach';
    bAttach.title = en ? 'Attach' : 'Прикрепить';
    bAttach.style.marginBottom = '2px';
    bAttach.innerHTML = icon('attach');

    const recorder = document.createElement('div');
    recorder.id = 'recorder';
    recorder.style.cssText = 'flex:1;min-width:0;align-items:center;gap:8px;overflow:hidden;min-height:40px;';

    const rdot = document.createElement('span');
    rdot.className = 'rdot';
    rdot.style.flexShrink = '0';

    const rtime = document.createElement('span');
    rtime.className = 'rtime';
    rtime.style.cssText = 'flex-shrink:0;font-weight:700;';
    rtime.textContent = '0:00';

    const rwaves = document.createElement('div');
    rwaves.className = 'rwaves';
    rwaves.style.cssText = 'flex:1;min-width:40px;overflow:hidden;';
    for (let i = 0; i < 24; i++) {
      const bar = document.createElement('i');
      bar.style.animationDelay = (i * 37 % 500) + 'ms';
      rwaves.appendChild(bar);
    }
    recorder.append(rdot, rtime, rwaves);

    const input = document.createElement('textarea');
    input.id = 'msgInput';
    input.name = 'lm_chat_msg_' + Date.now();
    input.rows = 1;
    input.maxLength = MAX_MSG_LEN;
    input.placeholder = en ? 'Write a message...' : 'Написать сообщение…';
    input.setAttribute('autocomplete', 'one-time-code');
    input.setAttribute('autocorrect', 'on');
    input.setAttribute('autocapitalize', 'sentences');
    input.setAttribute('spellcheck', 'true');
    input.setAttribute('enterkeyhint', 'send');
    input.setAttribute('inputmode', 'text');
    input.setAttribute('data-form-type', 'other');
    input.setAttribute('data-lpignore', 'true');
    input.setAttribute('aria-autocomplete', 'none');
    input.style.cssText = 'flex:1;min-width:0;height:40px;max-height:124px;resize:none;border:1px solid var(--border);background:var(--bg);color:var(--text);border-radius:20px;padding:9px 15px;font-size:16px;line-height:20px;font-family:inherit;outline:none;overflow-y:auto;box-sizing:border-box;transition:border-color 0.18s ease;';

    const bEmoji = document.createElement('button');
    bEmoji.type = 'button';
    bEmoji.className = 'iconbtn';
    bEmoji.id = 'bEmoji';
    bEmoji.title = 'Эмодзи';
    bEmoji.style.marginBottom = '2px';
    bEmoji.innerHTML = icon('emoji');

    const bMic = document.createElement('button');
    bMic.type = 'button';
    bMic.className = 'iconbtn';
    bMic.id = 'bMic';
    bMic.title = en ? 'Voice message' : 'Голосовое сообщение';
    bMic.style.cssText = 'flex-shrink:0;margin-bottom:2px;';
    bMic.innerHTML = icon('mic');

    const sendBtn = document.createElement('button');
    sendBtn.type = 'button';
    sendBtn.className = 'iconbtn';
    sendBtn.id = 'sendBtn';
    sendBtn.title = en ? 'Send' : 'Отправить';
    sendBtn.style.cssText = 'display:none;flex-shrink:0;margin-bottom:2px;background:var(--accent,#6c5ce7);color:#fff;';
    sendBtn.innerHTML = icon('send');

    const emojipick = document.createElement('div');
    emojipick.id = 'emojipick';
    const etabs = document.createElement('div');
    etabs.className = 'etabs';
    const egrid = document.createElement('div');
    egrid.className = 'egrid';
    emojipick.append(etabs, egrid);

    const attachmenu = document.createElement('div');
    attachmenu.id = 'attachmenu';

    const btnPhoto = document.createElement('button');
    btnPhoto.type = 'button';
    btnPhoto.dataset.a = 'photo';
    btnPhoto.innerHTML = icon('image');
    const lblPhoto = document.createElement('span');
    lblPhoto.textContent = en ? 'Photo / Video' : 'Фото или видео';
    btnPhoto.appendChild(lblPhoto);

    const btnFile = document.createElement('button');
    btnFile.type = 'button';
    btnFile.dataset.a = 'file';
    btnFile.innerHTML = icon('file');
    const lblFile = document.createElement('span');
    lblFile.textContent = en ? 'Document' : 'Документ (файл)';
    btnFile.appendChild(lblFile);

    attachmenu.append(btnPhoto, btnFile);

    container.append(charCounter, bAttach, recorder, input, bEmoji, bMic, sendBtn, emojipick, attachmenu);

    buildEmojiPicker();

    input.addEventListener('focus', () => {
      input.style.borderColor = 'var(--accent, #6c5ce7)';
      if (window.innerWidth <= 768) {
        setTimeout(() => {
          container.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
          const msgs = $('messages');
          if (msgs) msgs.scrollTop = msgs.scrollHeight;
        }, 260);
      }
    });
    input.addEventListener('blur', () => {
      input.style.borderColor = 'var(--border)';
    });

    input.addEventListener('keydown', e => {
      const canEnter = App.store.state.settings ? App.store.state.settings.enterToSend !== false : true;
      if (e.key === 'Enter' && !e.shiftKey && canEnter) {
        e.preventDefault();
        sendText();
      }
    });

    input.addEventListener('input', () => {
      if (input.value.length > MAX_MSG_LEN) {
        input.value = input.value.slice(0, MAX_MSG_LEN);
        App.utils.toast(en ? 'Maximum 4000 characters' : 'Максимум 4000 символов');
      }
      updateCharCounter(input.value.length);
      autoResizeInput(input);
      const has = input.value.trim().length > 0;
      sendBtn.style.display = has ? 'flex' : 'none';
      bMic.style.display = has ? 'none' : 'flex';
      const n = Date.now();
      if (n - lastTypePing > 2200 && currentChat) {
        lastTypePing = n;
        App.api.typing(currentChat.id).catch(() => {});
      }
    });

    sendBtn.addEventListener('click', sendText);
    bEmoji.addEventListener('click', e => {
e.stopPropagation();
attachmenu.classList.remove('open');
emojipick.classList.toggle('open');
});
bAttach.addEventListener('click', e => {
e.stopPropagation();
emojipick.classList.remove('open');
attachmenu.classList.toggle('open');
});
document.addEventListener('click', e => {
if (!e.target.closest('#emojipick') && !e.target.closest('#attachmenu')) {
emojipick.classList.remove('open');
attachmenu.classList.remove('open');
}
});
attachmenu.addEventListener('click', e => {
const btn = e.target.closest('button');
const a = btn && btn.dataset.a;
if (a) sendAttachment(a);
attachmenu.classList.remove('open');
});
bMic.addEventListener('click', toggleRecorder);
if (App.store.state.replyTo) showReplyBar(App.store.state.replyTo);
}
function basePayload(kind) {
const r = App.store.state.replyTo;
const p = { kind: kind || 'text', text: '' };
if (r && r.mid) p.replyTo = { mid: r.mid, sender: r.sender, text: r.text };
return p;
}
function sendText() {
const input = $('msgInput');
if (!input) return;
const text = input.value.trim().slice(0, MAX_MSG_LEN);
if (!text || !currentChat) return;
input.value = '';
input.style.height = '40px';
updateCharCounter(0);
if ($('sendBtn')) $('sendBtn').style.display = 'none';
if ($('bMic')) $('bMic').style.display = 'flex';
const p = basePayload('text');
p.text = text;
deliver(p);
}
function sendSticker(emoji) {
if (!currentChat) return;
const p = basePayload('sticker');
p.text = emoji;
if ($('emojipick')) $('emojipick').classList.remove('open');
deliver(p);
}
function openPreviewModal(file, dataUrl) {
const en = isEn();
const back = $('modalback');
back.classList.add('open');
back.innerHTML = '';
const card = document.createElement('div');
card.style.cssText = 'width:92%;max-width:400px;background:var(--panel,#161926);border:1px solid var(--border);border-radius:20px;padding:18px;color:var(--text,#fff);box-shadow:0 20px 50px rgba(0,0,0,.5);';
const head = document.createElement('div');
head.style.cssText = 'display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;';
const title = document.createElement('strong');
title.textContent = en ? 'Send attachment' : 'Предпросмотр отправки';
const pvClose = document.createElement('button');
pvClose.type = 'button';
pvClose.className = 'iconbtn';
pvClose.innerHTML = icon('close');
head.append(title, pvClose);
const isImg = file.type.startsWith('image/');
const isVid = file.type.startsWith('video/');
let previewEl;
if (isImg) {
previewEl = document.createElement('img');
previewEl.src = dataUrl;
previewEl.style.cssText = 'max-width:100%;max-height:240px;border-radius:12px;margin:0 auto 12px;display:block;object-fit:contain;';
} else if (isVid) {
previewEl = document.createElement('video');
previewEl.src = dataUrl;
previewEl.controls = true;
previewEl.style.cssText = 'max-width:100%;max-height:220px;border-radius:12px;margin:0 auto 12px;display:block;';
} else {
previewEl = document.createElement('div');
previewEl.style.cssText = 'padding:18px;background:rgba(128,128,128,.12);border-radius:12px;margin-bottom:12px;text-align:center;font-weight:600;';
previewEl.textContent = '📎 ' + file.name;
}
const cap = document.createElement('input');
cap.id = 'pvCaption';
cap.maxLength = 1000;
cap.setAttribute('autocomplete', 'one-time-code');
cap.placeholder = en ? 'Add a caption…' : 'Добавить подпись…';
cap.style.cssText = 'width:100%;box-sizing:border-box;padding:10px 12px;border-radius:10px;border:1px solid var(--border);background:rgba(0,0,0,.15);color:inherit;margin-bottom:12px;font-size:16px;';
const footer = document.createElement('div');
footer.style.cssText = 'display:flex;justify-content:flex-end;gap:8px;';
const pvCancel = document.createElement('button');
pvCancel.type = 'button';
pvCancel.style.cssText = 'padding:9px 14px;border-radius:10px;border:1px solid var(--border);background:transparent;color:var(--grey);cursor:pointer;';
pvCancel.textContent = en ? 'Cancel' : 'Отмена';
const pvSend = document.createElement('button');
pvSend.type = 'button';
pvSend.style.cssText = 'padding:9px 18px;border-radius:10px;border:none;background:var(--accent,#7c4dff);color:#fff;font-weight:700;cursor:pointer;';
pvSend.textContent = en ? 'Send' : 'Отправить';
footer.append(pvCancel, pvSend);
card.append(head, previewEl, cap, footer);
back.appendChild(card);
const closePv = () => { back.classList.remove('open'); back.innerHTML = ''; };
pvClose.onclick = closePv;
pvCancel.onclick = closePv;
back.onclick = e => { if (e.target === back) closePv(); };
const doSend = () => {
const msgKind = isImg ? 'image' : (isVid ? 'video' : 'file');
const p = basePayload(msgKind);
p.data = dataUrl;
p.text = cap.value.trim().slice(0, 1000);
if (msgKind === 'file') { p.fileName = file.name; p.fileSize = file.size; }
closePv();
deliver(p);
};
pvSend.onclick = doSend;
cap.addEventListener('keydown', e => { if (e.key === 'Enter') doSend(); });
}
function sendAttachment(kind) {
if (!currentChat) return;
const inp = document.createElement('input');
inp.type = 'file';
if (kind === 'photo') inp.accept = 'image/,video/';
inp.onchange = () => {
const f = inp.files && inp.files.item(0);
if (!f) return;
if (f.size > 4500000) {
App.utils.toast(isEn() ? 'File too large (max 4.5MB)' : 'Файл слишком большой (макс. 4.5 МБ)');
return;
}
const rd = new FileReader();
rd.onload = () => openPreviewModal(f, rd.result);
rd.onerror = () => App.utils.toast('Не удалось прочитать файл');
rd.readAsDataURL(f);
};
inp.click();
}
async function deliver(payload) {
const chat = currentChat;
if (!chat) return;
App.store.setReplyTo(null);
hideReplyBar();
const tempMid = 'temp_' + Date.now() + '_' + Math.floor(Math.random() * 999);
const optimistic = Object.assign({}, payload, {
id: tempMid,
mid: tempMid,
from: App.me && App.me.username,
sender: App.me && App.me.name,
out: true,
ts: Date.now(),
time: new Date().toTimeString().slice(0, 5)
});
App.components.chatview.appendMessage(chat, optimistic);
try {
const saved = await App.store.sendMessage(chat.id, payload);
if (saved && saved.mid) {
if (payload.data && !saved.data) saved.data = payload.data;
const alreadyPolled = document.querySelector('#msgsInner .msg[data-mid="' + saved.mid + '"]');
const tempEl = document.querySelector('#msgsInner .msg[data-mid="' + tempMid + '"]');
if (alreadyPolled && tempEl) {
tempEl.remove();
} else if (tempEl) {
tempEl.dataset.mid = saved.mid;
}
optimistic.id = saved.id;
optimistic.mid = saved.mid;
}
App.components.chatlist.render(App.store.state.filter);
} catch (e) {
const tempEl = document.querySelector('#msgsInner .msg[data-mid="' + tempMid + '"]');
if (tempEl) tempEl.remove();
App.utils.toast('Ошибка отправки: ' + (e.message || 'проверьте сеть'));
}
}
function buildEmojiPicker() {
const tabs = document.querySelector('#emojipick .etabs');
const grid = document.querySelector('#emojipick .egrid');
const packs = (App.data && App.data.stickerPacks) || [];
if (!tabs || !grid || !packs.length) return;
packs.forEach((pack, i) => {
const t = document.createElement('button');
t.type = 'button';
t.textContent = (pack.emojis && pack.emojis.at(0)) || '😀';
t.title = pack.name || '';
if (i === 0) t.classList.add('on');
t.addEventListener('click', e => {
e.stopPropagation();
tabs.querySelectorAll('button').forEach(x => x.classList.remove('on'));
t.classList.add('on');
fillGrid(pack);
});
tabs.appendChild(t);
});
fillGrid(packs.at(0));
function fillGrid(pack) {
grid.innerHTML = '';
const list = (pack && pack.emojis) || [];
list.forEach(e => {
const b = document.createElement('button');
b.type = 'button';
b.textContent = e;
b.title = (pack && pack.name) || '';
b.addEventListener('click', ev => {
ev.stopPropagation();
insertAtCursor(e);
});
b.addEventListener('dblclick', ev => {
ev.stopPropagation();
sendSticker(e);
});
grid.appendChild(b);
});
}
}
function insertAtCursor(emoji) {
const input = $('msgInput');
if (!input) return;
if (input.value.length + emoji.length > MAX_MSG_LEN) return;
const s = input.selectionStart || 0, e = input.selectionEnd || 0;
input.value = input.value.slice(0, s) + emoji + input.value.slice(e);
input.focus();
input.selectionStart = input.selectionEnd = s + emoji.length;
input.dispatchEvent(new Event('input'));
}
async function toggleRecorder() {
const rec = $('recorder'), input = $('msgInput'), micBtn = $('bMic');
const isOpening = !rec.classList.contains('open');
if (isOpening) {
try {
const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
audioChunks = [];
const mime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
? 'audio/webm;codecs=opus'
: (MediaRecorder.isTypeSupported('audio/mp4') ? 'audio/mp4' : '');
mediaRec = mime ? new MediaRecorder(stream, { mimeType: mime, audioBitsPerSecond: 48000 }) : new MediaRecorder(stream);
mediaRec.ondataavailable = e => { if (e.data && e.data.size > 0) audioChunks.push(e.data); };
mediaRec.onstop = () => {
stream.getTracks().forEach(t => t.stop());
const blob = new Blob(audioChunks, { type: mediaRec.mimeType || 'audio/webm' });
const exactSecs = Math.max(1, Math.round((Date.now() - recStartAt) / 1000));
if (blob.size > 100 && currentChat) {
const reader = new FileReader();
reader.onload = () => {
const p = basePayload('voice');
p.duration = exactSecs;
p.data = reader.result;
deliver(p);
};
reader.readAsDataURL(blob);
}
};
recStartAt = Date.now();
mediaRec.start(100);
} catch (err) {
App.utils.toast(isEn() ? 'Microphone access denied' : 'Нет доступа к микрофону');
return;
}
rec.classList.add('open');
rec.style.display = 'flex';
input.style.display = 'none';
$('bEmoji').style.display = 'none';
$('bAttach').style.display = 'none';
micBtn.innerHTML = icon('send');
micBtn.style.background = 'var(--accent,#7c4dff)';
micBtn.style.color = '#fff';
micBtn.style.borderRadius = '50%';
recSecs = 0;
rec.querySelector('.rtime').textContent = '0:00';
recTimer = setInterval(() => {
recSecs = Math.floor((Date.now() - recStartAt) / 1000);
const t = rec.querySelector('.rtime');
if (t) t.textContent = App.utils.fmtDur(recSecs);
}, 250);
} else {
rec.classList.remove('open');
rec.style.display = '';
input.style.display = '';
$('bEmoji').style.display = 'flex';
$('bAttach').style.display = 'flex';
micBtn.innerHTML = icon('mic');
micBtn.style.background = '';
micBtn.style.color = '';
clearInterval(recTimer);
if (mediaRec && mediaRec.state !== 'inactive') {
const activeRec = mediaRec;
setTimeout(() => {
try { if (activeRec.state !== 'inactive') activeRec.requestData(); } catch (e) {}
setTimeout(() => {
try { if (activeRec.state !== 'inactive') activeRec.stop(); } catch (e) {}
}, 180);
}, 220);
}
}
}
function setReply(q) {
App.store.setReplyTo(q);
showReplyBar(q);
const input = $('msgInput');
if (input) input.focus();
}
function clearReply() {
App.store.setReplyTo(null);
hideReplyBar();
}
function showReplyBar(q) {
const bar = $('replybar');
if (!bar) return;
$('rsSender').textContent = q.sender;
$('rsText').textContent = q.text;
bar.classList.add('open');
}
function hideReplyBar() {
const bar = $('replybar');
if (bar) bar.classList.remove('open');
}
return { mount, setReply, clearReply };
})();
