/* ================= components/inputbar.js — No Google Autofill Popup + Lossless Voice + Auto-Grow Textarea ================= */
'use strict';
window.App = window.App || {};
App.components = App.components || {};

App.components.inputbar = (() => {
  const { $, esc, icon } = App.utils;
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
    fab.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"></polyline></svg>';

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

  function mount(container, chat) {
    if (!container) return;
    currentChat = chat;
    const en = isEn();
    setupScrollDownFab();

    if (chat.type === 'channel' && chat.canPost === false) {
      container.innerHTML = '<div style="width:100%;text-align:center;padding:12px;color:var(--grey);font-size:13.5px;font-weight:600;">' +
        (en ? 'Only channel administrators can post messages' : 'Только администраторы канала могут публиковать посты') + '</div>';
      return;
    }

    container.style.alignItems = 'flex-end';
    const rndFieldName = 'lm_chat_msg_' + Date.now();

    container.innerHTML =
      '<button type="button" class="iconbtn" id="bAttach" title="' + (en ? 'Attach' : 'Прикрепить') + '" style="margin-bottom:2px;">' + icon('attach') + '</button>' +
      '<div id="recorder" style="flex:1;min-width:0;align-items:center;gap:8px;overflow:hidden;min-height:40px;">' +
        '<span class="rdot" style="flex-shrink:0;"></span>' +
        '<span class="rtime" style="flex-shrink:0;font-weight:700;">0:00</span>' +
        '<div class="rwaves" style="flex:1;min-width:40px;overflow:hidden;">' + waves() + '</div>' +
      '</div>' +
      '<textarea id="msgInput" name="' + rndFieldName + '" rows="1" placeholder="' + (en ? 'Write a message...' : 'Написать сообщение…') + '" autocomplete="one-time-code" autocorrect="on" autocapitalize="sentences" spellcheck="true" enterkeyhint="send" inputmode="text" data-form-type="other" data-lpignore="true" data-1p-ignore="true" aria-autocomplete="none" style="flex:1;min-width:0;height:40px;max-height:124px;resize:none;border:1px solid var(--border);background:var(--bg);color:var(--text);border-radius:20px;padding:9px 15px;font-size:16px;line-height:20px;font-family:inherit;outline:none;overflow-y:auto;box-sizing:border-box;transition:border-color 0.18s ease;"></textarea>' +
      '<button type="button" class="iconbtn" id="bEmoji" title="Эмодзи" style="margin-bottom:2px;">' + icon('emoji') + '</button>' +
      '<button type="button" class="iconbtn" id="bMic" title="' + (en ? 'Voice message' : 'Голосовое сообщение') + '" style="flex-shrink:0;margin-bottom:2px;">' + icon('mic') + '</button>' +
      '<button type="button" class="iconbtn" id="sendBtn" title="' + (en ? 'Send' : 'Отправить') + '" style="display:none;flex-shrink:0;margin-bottom:2px;background:var(--accent,#6c5ce7);color:#fff;">' + icon('send') + '</button>' +
      '<div id="emojipick"><div class="etabs"></div><div class="egrid"></div></div>' +
      '<div id="attachmenu">' +
        '<button type="button" data-a="photo">' + icon('image') + (en ? 'Photo / Video' : 'Фото или видео') + '</button>' +
        '<button type="button" data-a="file">' + icon('file') + (en ? 'Document' : 'Документ (файл)') + '</button>' +
      '</div>';

    buildEmojiPicker();
    const input = $('msgInput');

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
      autoResizeInput(input);
      const has = input.value.trim().length > 0;
      $('sendBtn').style.display = has ? 'flex' : 'none';
      $('bMic').style.display = has ? 'none' : 'flex';
      const n = Date.now();
      if (n - lastTypePing > 2200 && currentChat) {
        lastTypePing = n;
        App.api.typing(currentChat.id).catch(() => {});
      }
    });

    $('sendBtn').addEventListener('click', sendText);
    $('bEmoji').addEventListener('click', e => {
      e.stopPropagation();
      $('attachmenu').classList.remove('open');
      $('emojipick').classList.toggle('open');
    });
    $('bAttach').addEventListener('click', e => {
      e.stopPropagation();
      $('emojipick').classList.remove('open');
      $('attachmenu').classList.toggle('open');
    });
    document.addEventListener('click', e => {
      if (!e.target.closest('#emojipick') && !e.target.closest('#attachmenu')) {
        $('emojipick') && $('emojipick').classList.remove('open');
        $('attachmenu') && $('attachmenu').classList.remove('open');
      }
    });
    $('attachmenu').addEventListener('click', e => {
      const a = e.target.closest('button') && e.target.closest('button').dataset.a;
      if (a) sendAttachment(a);
      $('attachmenu').classList.remove('open');
    });
    $('bMic').addEventListener('click', toggleRecorder);
    if (App.store.state.replyTo) showReplyBar(App.store.state.replyTo);
  }

  function waves() {
    let h = '';
    for (let i = 0; i < 24; i++)
      h += '<i style="animation-delay:' + (i * 37 % 500) + 'ms"></i>';
    return h;
  }

  function basePayload(kind) {
    const r = App.store.state.replyTo;
    const p = { kind: kind || 'text', text: '' };
    if (r && r.mid) p.replyTo = { mid: r.mid, sender: r.sender, text: r.text };
    return p;
  }

  function sendText() {
    const input = $('msgInput');
    const text = input.value.trim();
    if (!text || !currentChat) return;
    input.value = '';
    input.style.height = '40px';
    $('sendBtn').style.display = 'none';
    $('bMic').style.display = 'flex';
    const p = basePayload('text');
    p.text = text;
    deliver(p);
  }

  function sendSticker(emoji) {
    if (!currentChat) return;
    const p = basePayload('sticker');
    p.text = emoji;
    $('emojipick').classList.remove('open');
    deliver(p);
  }

  function openPreviewModal(file, dataUrl) {
    const en = isEn();
    const back = $('modalback');
    back.classList.add('open');
    const isImg = file.type.startsWith('image/');
    const isVid = file.type.startsWith('video/');

    const previewHtml = isImg
      ? '<img src="' + dataUrl + '" style="max-width:100%;max-height:240px;border-radius:12px;margin:0 auto 12px;display:block;object-fit:contain;">'
      : isVid
        ? '<video src="' + dataUrl + '" controls style="max-width:100%;max-height:220px;border-radius:12px;margin:0 auto 12px;display:block;"></video>'
        : '<div style="padding:18px;background:rgba(128,128,128,.12);border-radius:12px;margin-bottom:12px;text-align:center;font-weight:600;">📎 ' + esc(file.name) + '</div>';

    back.innerHTML =
      '<div style="width:92%;max-width:400px;background:var(--panel,#161926);border:1px solid var(--border);border-radius:20px;padding:18px;color:var(--text,#fff);box-shadow:0 20px 50px rgba(0,0,0,.5);">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">' +
          '<strong>' + (en ? 'Send attachment' : 'Предпросмотр отправки') + '</strong>' +
          '<button type="button" class="iconbtn" id="pvClose">' + icon('close') + '</button>' +
        '</div>' +
        previewHtml +
        '<input id="pvCaption" autocomplete="one-time-code" placeholder="' + (en ? 'Add a caption…' : 'Добавить подпись…') + '" style="width:100%;box-sizing:border-box;padding:10px 12px;border-radius:10px;border:1px solid var(--border);background:rgba(0,0,0,.15);color:inherit;margin-bottom:12px;font-size:16px;">' +
'' +
'' + (en ? 'Cancel' : 'Отмена') + '' +
'' + (en ? 'Send' : 'Отправить') + '' +
'' +
'';
const closePv = () => { back.classList.remove('open'); back.innerHTML = ''; };
$('pvClose').onclick = closePv;
$('pvCancel').onclick = closePv;
back.onclick = e => { if (e.target === back) closePv(); };
const doSend = () => {
const msgKind = isImg ? 'image' : (isVid ? 'video' : 'file');
const p = basePayload(msgKind);
p.data = dataUrl;
p.text = $('pvCaption').value.trim();
if (msgKind === 'file') { p.fileName = file.name; p.fileSize = file.size; }
closePv();
deliver(p);
};
$('pvSend').onclick = doSend;
$('pvCaption').addEventListener('keydown', e => { if (e.key === 'Enter') doSend(); });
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
