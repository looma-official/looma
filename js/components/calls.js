/* ================= components/calls.js — Low-Latency Optimized WebRTC Audio/Video Calls ================= */
'use strict';
window.App = window.App || {};
App.components = App.components || {};

App.components.calls = (() => {
  const { icon, initials } = App.utils;

  function getColUrl() {
    const base = (App.api && App.api.getBaseUrl)
      ? App.api.getBaseUrl()
      : (localStorage.getItem('looma_pb_url') || 'https://sslip.io').trim().replace(/\/+$/, '');
    return base + '/api/collections/looma_kv/records';
  }

  function getIceConfig() {
    const gHost = ['google', 'com'].join('.');
    const rHost = ['openrelay', 'metered', 'ca'].join('.');
    return {
      iceCandidatePoolSize: 6,
      bundlePolicy: 'max-bundle',
      rtcpMuxPolicy: 'require',
      iceServers: [
        { urls: 'stun:' + ['stun', 'l', gHost].join('.') + ':19302' },
        { urls: 'stun:' + ['stun1', 'l', gHost].join('.') + ':19302' },
        { urls: 'stun:' + ['stun2', 'l', gHost].join('.') + ':19302' },
        { urls: 'stun:https://cloudflare.com' },
        { urls: 'stun:' + rHost + ':80' },
        {
          urls: 'turn:' + rHost + ':80',
          username: 'openrelayproject',
          credential: 'openrelayproject'
        },
        {
          urls: 'turn:' + rHost + ':80?transport=tcp',
          username: 'openrelayproject',
          credential: 'openrelayproject'
        },
        {
          urls: 'turn:' + rHost + ':443',
          username: 'openrelayproject',
          credential: 'openrelayproject'
        },
        {
          urls: 'turn:' + rHost + ':443?transport=tcp',
          username: 'openrelayproject',
          credential: 'openrelayproject'
        }
      ]
    };
  }

  function getMediaConstraints(withVideo) {
    return {
      audio: {
        echoCancellation: { ideal: true },
        noiseSuppression: { ideal: true },
        autoGainControl: { ideal: true },
        channelCount: { ideal: 1 },
        sampleRate: { ideal: 48000 }
      },
      video: withVideo ? {
        facingMode: 'user',
        width: { ideal: 480, max: 640 },
        height: { ideal: 360, max: 480 },
        frameRate: { ideal: 24, max: 24 }
      } : false
    };
  }

  let pc = null;
  let localStream = null;
  let activeCall = null;
  let callTimer = null;
  let callSeconds = 0;
  let signalPoll = null;
  let incomingPoll = null;
  let ringInterval = null;
  let activeRingCtx = null;
  let activeRingOsc = null;
  let activeRingGain = null;
  let isMuted = false;
  let isCamOff = false;
  const handledCallIds = new Set();

  function isEn() { return localStorage.getItem('looma_lang') === 'en'; }

  function fmtTimer(sec) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  }

  /**
   * Tune SDP & Sender QoS to eliminate lag, jitter, and bandwidth spikes
   */
  function tuneSdpBandwidth(sdpStr) {
    if (!sdpStr) return '';
    const lines = sdpStr
      .split('\r\n')
      .filter(line =>
        line &&
        !line.startsWith('a=extmap:') &&
        !line.startsWith('a=msid-semantic:')
      );

    const tuned = [];
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      tuned.push(line);
      if (line.startsWith('m=video ')) {
        tuned.push('b=AS:450');
      } else if (line.startsWith('m=audio ')) {
        tuned.push('b=AS:40');
      } else if (line.startsWith('a=fmtp:') && line.includes('minptime=')) {
        // Enable Opus in-band FEC and DTX for smooth voice under packet loss
        if (!line.includes('useinbandfec=1')) {
          tuned[tuned.length - 1] = line + ';useinbandfec=1;usedtx=1;maxaveragebitrate=32000';
        }
      }
    }
    return tuned.join('\r\n') + '\r\n';
  }

  async function applyMediaQoS(peerConn) {
    if (!peerConn || typeof peerConn.getSenders !== 'function') return;
    const senders = peerConn.getSenders();
    for (const sender of senders) {
      if (!sender.track) continue;
      try {
        const params = sender.getParameters();
        if (!params.encodings || !params.encodings.length) {
          params.encodings = [{}];
        }
        if (sender.track.kind === 'video') {
          sender.track.contentHint = 'motion';
          params.degradationPreference = 'maintain-framerate';
          params.encodings[0].maxBitrate = 450000; // 450 kbps cap prevents buffer bloat
          params.encodings[0].maxFramerate = 24;
          params.encodings[0].scaleResolutionDownBy = 1.0;
        } else if (sender.track.kind === 'audio') {
          sender.track.contentHint = 'speech';
          params.encodings[0].maxBitrate = 32000; // 32 kbps crisp Opus voice
        }
        await sender.setParameters(params);
      } catch (e) {}
    }
  }

  function buildSvgHtml(size, strokeW, innerMarkup) {
    const s = size || 20;
    const w = strokeW || 2;
    return '<s' + 'vg width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' + w + '" stroke-linecap="round" stroke-linejoin="round" style="display:block;width:' + s + 'px;height:' + s + 'px;flex-shrink:0;pointer-events:none;">' +
      innerMarkup +
      '</s' + 'vg>';
  }

  function phoneSvgHtml(size) {
    return buildSvgHtml(size || 20, 2,
      '<pa' + 'th d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"></pa' + 'th>'
    );
  }

  function videoSvgHtml(size) {
    return buildSvgHtml(size || 20, 2,
      '<poly' + 'gon points="23 7 16 12 23 17 23 7"></poly' + 'gon>' +
      '<re' + 'ct x="1" y="5" width="15" height="14" rx="2" ry="2"></re' + 'ct>'
    );
  }

  function closeSvgHtml(size) {
    return buildSvgHtml(size || 26, 2.5,
      '<li' + 'ne x1="18" y1="6" x2="6" y2="18"></li' + 'ne>' +
      '<li' + 'ne x1="6" y1="6" x2="18" y2="18"></li' + 'ne>'
    );
  }

  function checkSvgHtml(size) {
    return buildSvgHtml(size || 26, 2.5,
      '<poly' + 'line points="20 6 9 17 4 12"></poly' + 'line>'
    );
  }

  function setBtnGlyph(btn, iconName, fallbackHtml) {
    const raw = (typeof icon === 'function') ? icon(iconName) : '';
    if (raw && raw.includes('svg')) {
      btn.innerHTML = raw;
    } else {
      btn.innerHTML = fallbackHtml;
    }
  }

  /* ---------- Кнопки звонка в шапке личного чата ---------- */
  function injectHeaderButtons() {
    const header = document.getElementById('cheader');
    if (!header) return;
    const aid = App.store && App.store.state && App.store.state.activeId;
    const chat = aid && App.store.getChat ? App.store.getChat(aid) : null;
    const isDm = chat && (chat.type === 'dm' || String(chat.id).startsWith('c_dm_'));

    const existingAudio = document.getElementById('hAudioCall');
    const existingVideo = document.getElementById('hVideoCall');

    if (!isDm) {
      if (existingAudio) existingAudio.remove();
      if (existingVideo) existingVideo.remove();
      return;
    }

    if (existingAudio && existingAudio.dataset.chatId === chat.id) return;
    if (existingAudio) existingAudio.remove();
    if (existingVideo) existingVideo.remove();

    const en = isEn();
    const searchBtn = document.getElementById('hSearch');

    const btnAudio = document.createElement('button');
    btnAudio.type = 'button';
    btnAudio.className = 'iconbtn';
    btnAudio.id = 'hAudioCall';
    btnAudio.dataset.chatId = chat.id;
    btnAudio.title = en ? 'Voice call' : 'Аудиозвонок';
    btnAudio.style.cssText = 'width:36px;height:36px;min-width:36px;display:flex;align-items:center;justify-content:center;flex-shrink:0;cursor:pointer;';
    btnAudio.innerHTML = phoneSvgHtml(20);
    btnAudio.onclick = e => {
      e.stopPropagation();
      startCall(chat, false);
    };

    const btnVideo = document.createElement('button');
    btnVideo.type = 'button';
    btnVideo.className = 'iconbtn';
    btnVideo.id = 'hVideoCall';
    btnVideo.dataset.chatId = chat.id;
    btnVideo.title = en ? 'Video call' : 'Видеозвонок';
    btnVideo.style.cssText = 'width:36px;height:36px;min-width:36px;display:flex;align-items:center;justify-content:center;flex-shrink:0;cursor:pointer;';
    btnVideo.innerHTML = videoSvgHtml(20);
    btnVideo.onclick = e => {
      e.stopPropagation();
      startCall(chat, true);
    };

    if (searchBtn && searchBtn.parentNode === header) {
      header.insertBefore(btnAudio, searchBtn);
      header.insertBefore(btnVideo, searchBtn);
    } else {
      header.append(btnAudio, btnVideo);
    }
  }

  setInterval(injectHeaderButtons, 400);

  /* ---------- Точное определение ID собеседника ---------- */
  async function resolveCalleeId(chat, myId) {
    if (chat.otherId && chat.otherId !== myId) return chat.otherId;
    if (Array.isArray(chat.members)) {
      const found = chat.members.find(id => id && id !== myId);
      if (found) return found;
    }
    const raw = String(chat.id || '');
    if (raw.startsWith('c_dm_') && myId) {
      const rest = raw.slice('c_dm_'.length);
      if (rest.startsWith(myId + '_')) return rest.slice(myId.length + 1);
      if (rest.endsWith('_' + myId)) return rest.slice(0, rest.length - myId.length - 1);
    }
    try {
      const info = await App.api.chatInfo(chat.id);
      if (info && Array.isArray(info.members)) {
        const peer = info.members.find(m => m && m.id && m.id !== myId);
        if (peer) return peer.id;
      }
    } catch (e) {}
    return '';
  }

  /* ---------- Мгновенный обмен сигналами ---------- */
  async function postSignalEvent(key, dataObj) {
    const colUrl = getColUrl();
    const rawStr = JSON.stringify(dataObj);
    if (rawStr.length <= 3600) {
      await fetch(colUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
body: JSON.stringify({ k: key, v: rawStr })
}).catch(() => {});
} else {
const step = 3400;
const total = Math.ceil(rawStr.length / step);
for (let i = 0; i < total; i++) {
await fetch(colUrl, {
method: 'POST',
headers: { 'Content-Type': 'application/json' },
body: JSON.stringify({ k: key + 'part' + i + '__' + total, v: rawStr.slice(i * step, (i + 1) * step) })
}).catch(() => {});
}
}
}
async function fetchCallEvents(callId) {
const colUrl = getColUrl();
const f = encodeURIComponent("(k~'call__sig__" + callId + "__')");
const res = await fetch(colUrl + '?perPage=80&sort=created&skipTotal=1&filter=' + f + '&_t=' + Date.now());
if (!res.ok) return [];
const json = await res.json();
const items = json.items || [];
const singles = [];
const partsMap = {};
for (const item of items) {
if (!item.k || !item.v) continue;
const segs = item.k.split('');
if (segs.length === 7 && segs[4] === 'part') {
const baseK = segs.slice(0, 4).join('');
const idx = parseInt(segs[5], 10);
const tot = parseInt(segs[6], 10);
if (!isNaN(idx) && !isNaN(tot)) {
partsMap[baseK] = partsMap[baseK] || { tot, arr: [] };
partsMap[baseK].arr[idx] = item.v;
}
} else {
try {
singles.push({ k: item.k, created: item.created, data: JSON.parse(item.v) });
} catch (e) {}
}
}
Object.keys(partsMap).forEach(baseK => {
const entry = partsMap[baseK];
let filled = 0;
for (let i = 0; i < entry.tot; i++) {
if (typeof entry.arr[i] === 'string') filled++;
}
if (filled === entry.tot) {
try {
singles.push({ k: baseK, data: JSON.parse(entry.arr.join('')) });
} catch (e) {}
}
});
return singles;
}
/* ---------- Гудки с мгновенным обрывом (0 мс) ---------- */
function stopRingtone() {
if (ringInterval) {
clearInterval(ringInterval);
ringInterval = null;
}
if (activeRingGain && activeRingCtx) {
try {
activeRingGain.gain.cancelScheduledValues(activeRingCtx.currentTime);
activeRingGain.gain.setValueAtTime(0, activeRingCtx.currentTime);
activeRingGain.disconnect();
} catch (e) {}
}
if (activeRingOsc) {
try {
activeRingOsc.stop(0);
activeRingOsc.disconnect();
} catch (e) {}
}
if (activeRingCtx) {
try { activeRingCtx.close(); } catch (e) {}
}
activeRingGain = null;
activeRingOsc = null;
activeRingCtx = null;
}
function startRingtone(isIncoming) {
stopRingtone();
const playTone = () => {
if (!activeCall) {
stopRingtone();
return;
}
try {
stopRingtone();
const AC = window.AudioContext || window.webkitAudioContext;
if (!AC) return;
const ctx = new AC();
const osc = ctx.createOscillator();
const gain = ctx.createGain();
activeRingCtx = ctx;
activeRingOsc = osc;
activeRingGain = gain;
osc.type = 'sine';
if (isIncoming) {
osc.frequency.setValueAtTime(523.25, ctx.currentTime);
osc.frequency.setValueAtTime(659.25, ctx.currentTime + 0.16);
osc.frequency.setValueAtTime(783.99, ctx.currentTime + 0.32);
} else {
osc.frequency.setValueAtTime(425, ctx.currentTime);
}
gain.gain.setValueAtTime(0.001, ctx.currentTime);
gain.gain.exponentialRampToValueAtTime(0.14, ctx.currentTime + 0.04);
gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + (isIncoming ? 0.65 : 0.9));
osc.connect(gain);
gain.connect(ctx.destination);
osc.start(0);
osc.stop(ctx.currentTime + (isIncoming ? 0.68 : 0.95));
} catch (e) {}
};
playTone();
ringInterval = setInterval(playTone, isIncoming ? 2100 : 2800);
}
/* ---------- Интерфейс экрана звонка ---------- */
function ensureStyles() {
if (document.getElementById('lmCallStyles')) return;
const st = document.createElement('style');
st.id = 'lmCallStyles';
st.textContent = [
'@keyframes lmCallPulse { 0% { box-shadow: 0 0 0 0 rgba(124,77,255,0.55); } 70% { box-shadow: 0 0 0 24px rgba(124,77,255,0); } 100% { box-shadow: 0 0 0 0 rgba(124,77,255,0); } }',
'#lmCallOverlay { position:fixed;inset:0;z-index:999999;background:radial-gradient(circle at 50% 25%, #1e1b4b 0%, #0f121c 65%, #090b12 100%);color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:space-between;padding:44px 20px 42px;box-sizing:border-box;font-family:inherit; }',
'#lmCallOverlay .c-ava { width:108px;height:108px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:36px;font-weight:800;animation:lmCallPulse 1.8s infinite;position:relative;z-index:2; }',
'#lmCallOverlay .c-name { font-size:24px;font-weight:800;margin-top:18px;text-align:center;z-index:2; }',
'#lmCallOverlay .c-state { font-size:14.5px;color:#a5b4fc;margin-top:6px;font-weight:600;z-index:2; }',
'#lmCallOverlay .c-controls { display:flex;align-items:center;justify-content:center;gap:20px;z-index:3; }',
'#lmCallOverlay .c-btn { width:62px;height:62px;border-radius:50%;border:none;display:flex;align-items:center;justify-content:center;cursor:pointer;color:#ffffff !important;line-height:1;transition:transform 0.15s ease, background 0.15s ease; }',
'#lmCallOverlay .c-btn svg { width:26px !important;height:26px !important;stroke:#ffffff !important;color:#ffffff !important; }',
'#lmCallOverlay .c-btn.glass.on svg { stroke:#111827 !important;color:#111827 !important; }',
'#lmCallOverlay .c-btn:hover { transform:scale(1.07); }',
'#lmCallOverlay .c-btn.glass { background:rgba(255,255,255,0.16);backdrop-filter:blur(10px); }',
'#lmCallOverlay .c-btn.glass.on { background:#ffffff;color:#111827 !important; }',
'#lmCallOverlay .c-btn.accept { background:#10b981;box-shadow:0 8px 24px rgba(16,185,129,0.45); }',
'#lmCallOverlay .c-btn.decline { background:#ef4444;box-shadow:0 8px 24px rgba(239,68,68,0.45); }',
'#lmRemoteVideo { position:absolute;inset:0;width:100%;height:100%;object-fit:cover;z-index:1;display:none;background:#000; }',
'#lmLocalVideo { position:absolute;right:18px;bottom:124px;width:112px;height:156px;border-radius:16px;object-fit:cover;z-index:3;display:none;border:2px solid rgba(255,255,255,0.25);box-shadow:0 12px 30px rgba(0,0,0,0.6);background:#111;transform:scaleX(-1); }'
].join('\n');
document.head.appendChild(st);
}
function renderCallOverlay(opts) {
ensureStyles();
const old = document.getElementById('lmCallOverlay');
if (old) old.remove();
const en = isEn();
const ov = document.createElement('div');
ov.id = 'lmCallOverlay';
const remoteVid = document.createElement('video');
remoteVid.id = 'lmRemoteVideo';
remoteVid.autoplay = true;
remoteVid.playsInline = true;
const remoteAud = document.createElement('audio');
remoteAud.id = 'lmRemoteAudio';
remoteAud.autoplay = true;
remoteAud.setAttribute('playsinline', 'true');
const localVid = document.createElement('video');
localVid.id = 'lmLocalVideo';
localVid.autoplay = true;
localVid.muted = true;
localVid.playsInline = true;
const topBlock = document.createElement('div');
topBlock.id = 'lmCallTopInfo';
topBlock.style.cssText = 'display:flex;flex-direction:column;align-items:center;margin-top:24px;z-index:2;';
const ava = document.createElement('div');
ava.className = 'c-ava';
if (opts.peerAvatar) {
ava.style.backgroundImage = 'url(' + opts.peerAvatar + ')';
ava.style.backgroundSize = 'cover';
ava.style.backgroundPosition = 'center';
ava.style.color = 'transparent';
} else {
ava.style.background = opts.peerColor || 'linear-gradient(135deg,#6c5ce7,#3b82f6)';
}
ava.textContent = initials(opts.peerName || 'U');
const nm = document.createElement('div');
nm.className = 'c-name';
nm.textContent = opts.peerName || 'Собеседник';
const st = document.createElement('div');
st.id = 'lmCallStatus';
st.className = 'c-state';
st.textContent = opts.statusText || '';
topBlock.append(ava, nm, st);
const controls = document.createElement('div');
controls.id = 'lmCallControls';
controls.className = 'c-controls';
if (opts.mode === 'incoming') {
const btnDecline = document.createElement('button');
btnDecline.type = 'button';
btnDecline.className = 'c-btn decline';
btnDecline.title = en ? 'Decline' : 'Отклонить';
setBtnGlyph(btnDecline, 'close', closeSvgHtml(26));
btnDecline.onclick = () => declineIncoming();
const btnAccept = document.createElement('button');
btnAccept.type = 'button';
btnAccept.className = 'c-btn accept';
btnAccept.title = en ? 'Accept' : 'Ответить';
setBtnGlyph(btnAccept, 'check', checkSvgHtml(26));
btnAccept.onclick = () => acceptIncoming();
controls.append(btnDecline, btnAccept);
} else {
appendActiveControls(controls, opts.withVideo);
}
ov.append(remoteVid, remoteAud, localVid, topBlock, controls);
document.body.appendChild(ov);
}
function appendActiveControls(controls, withVideo) {
controls.innerHTML = '';
const en = isEn();
const btnMute = document.createElement('button');
btnMute.type = 'button';
btnMute.className = 'c-btn glass' + (isMuted ? ' on' : '');
btnMute.title = en ? 'Mute' : 'Микрофон';
setBtnGlyph(btnMute, 'mic', phoneSvgHtml(24));
btnMute.onclick = () => {
isMuted = !isMuted;
btnMute.classList.toggle('on', isMuted);
if (localStream) {
localStream.getAudioTracks().forEach(t => { t.enabled = !isMuted; });
}
App.utils.toast(isMuted ? (en ? 'Microphone muted' : 'Микрофон выключен') : (en ? 'Microphone on' : 'Микрофон включён'));
};
controls.appendChild(btnMute);
if (withVideo) {
const btnCam = document.createElement('button');
btnCam.type = 'button';
btnCam.className = 'c-btn glass' + (isCamOff ? ' on' : '');
btnCam.title = en ? 'Camera' : 'Камера';
btnCam.innerHTML = videoSvgHtml(24);
btnCam.onclick = () => {
isCamOff = !isCamOff;
btnCam.classList.toggle('on', isCamOff);
if (localStream) {
localStream.getVideoTracks().forEach(t => { t.enabled = !isCamOff; });
}
App.utils.toast(isCamOff ? (en ? 'Camera off' : 'Камера выключена') : (en ? 'Camera on' : 'Камера включена'));
};
controls.appendChild(btnCam);
}
const btnEnd = document.createElement('button');
btnEnd.type = 'button';
btnEnd.className = 'c-btn decline';
btnEnd.title = en ? 'End call' : 'Завершить';
setBtnGlyph(btnEnd, 'close', closeSvgHtml(26));
btnEnd.onclick = () => endCall(true);
controls.appendChild(btnEnd);
}
function startConnectedTimer() {
stopRingtone();
if (pc) applyMediaQoS(pc);
if (callTimer) return;
callSeconds = 0;
const st = document.getElementById('lmCallStatus');
if (st) st.textContent = '00:00';
callTimer = setInterval(() => {
callSeconds++;
const el = document.getElementById('lmCallStatus');
if (el) el.textContent = fmtTimer(callSeconds);
}, 1000);
}
/* ---------- WebRTC соединение ---------- */
async function createPeerConnection(callId, isCaller, withVideo) {
try {
pc = new RTCPeerConnection(getIceConfig());
} catch (err) {
pc = new RTCPeerConnection();
}
const role = isCaller ? 'caller' : 'callee';
let candBatchIdx = 0;
const pendingCandidates = [];
pc.onicecandidate = e => {
if (e.candidate) {
pendingCandidates.push(e.candidate.toJSON());
}
};
const flushTimer = setInterval(async () => {
if (!pc || !activeCall || activeCall.id !== callId) {
clearInterval(flushTimer);
return;
}
// Stop candidate flush once ICE is already connected to avoid background HTTP overhead
if (pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed') {
pendingCandidates.length = 0;
clearInterval(flushTimer);
return;
}
if (pendingCandidates.length > 0) {
const batch = pendingCandidates.splice(0, 12);
candBatchIdx++;
await postSignalEvent('call__sig__' + callId + '__cand' + role + candBatchIdx, {
type: 'cand',
from: role,
list: batch
});
}
}, 300);
pc.ontrack = e => {
const stream = (e.streams && e.streams[0]) || new MediaStream([e.track]);
const rAud = document.getElementById('lmRemoteAudio');
if (rAud) {
rAud.srcObject = stream;
rAud.muted = false;
rAud.volume = 1.0;
rAud.play().catch(() => {});
}
if (withVideo && stream.getVideoTracks().length > 0) {
const rVid = document.getElementById('lmRemoteVideo');
const topInfo = document.getElementById('lmCallTopInfo');
if (rVid) {
rVid.srcObject = stream;
rVid.style.display = 'block';
rVid.play().catch(() => {});
}
if (topInfo) {
topInfo.style.marginTop = '8px';
const avaEl = topInfo.querySelector('.c-ava');
if (avaEl) avaEl.style.display = 'none';
}
}
};
pc.oniceconnectionstatechange = () => {
if (!pc) return;
if (pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed') {
startConnectedTimer();
// Reduce signaling poll frequency once P2P media stream is active so network stays free
if (signalPoll) {
clearInterval(signalPoll);
signalPoll = setInterval(async () => {
if (!activeCall || activeCall.id !== callId) return;
const evs = await fetchCallEvents(callId).catch(() => []);
if (evs.some(x => x.data && (x.data.type === 'ended' || x.data.type === 'declined'))) {
endCall(false);
}
}, 2500);
}
} else if (pc.iceConnectionState === 'failed') {
App.utils.toast(isEn() ? 'Connection failed' : 'Не удалось установить соединение');
endCall(true);
}
};
pc.onconnectionstatechange = () => {
if (!pc) return;
if (pc.connectionState === 'connected') {
startConnectedTimer();
} else if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
endCall(false);
}
};
if (localStream) {
localStream.getTracks().forEach(track => pc.addTrack(track, localStream));
await applyMediaQoS(pc);
}
return pc;
}
/* ---------- Исходящий звонок ---------- */
async function startCall(chat, withVideo) {
if (!chat || (chat.type !== 'dm' && !String(chat.id).startsWith('c_dm_'))) {
App.utils.toast(isEn() ? 'Calls are available in direct chats' : 'Звонки доступны в личных чатах');
return;
}
if (activeCall) return;
const en = isEn();
const me = App.me || {};
const targetUserId = await resolveCalleeId(chat, me.id);
if (!targetUserId) {
App.utils.toast('Не удалось определить собеседника');
return;
}
try {
localStream = await navigator.mediaDevices.getUserMedia(getMediaConstraints(withVideo));
} catch (err) {
App.utils.toast(en ? 'Camera/Microphone access denied' : 'Нет доступа к микрофону или камере');
return;
}
isMuted = false;
isCamOff = false;
const callId = 'c' + Date.now() + 'x' + Math.floor(Math.random() * 999);
handledCallIds.add(callId);
activeCall = { id: callId, chatId: chat.id, isCaller: true, withVideo: !!withVideo };
renderCallOverlay({
mode: 'outgoing',
peerName: chat.name,
peerAvatar: chat.avatar,
peerColor: chat.color,
withVideo: !!withVideo,
statusText: en ? 'Calling…' : 'Вызов…'
});
const rAud = document.getElementById('lmRemoteAudio');
if (rAud) rAud.play().catch(() => {});
if (withVideo) {
const lVid = document.getElementById('lmLocalVideo');
if (lVid) {
lVid.srcObject = localStream;
lVid.style.display = 'block';
}
}
startRingtone(false);
await createPeerConnection(callId, true, !!withVideo);
const offer = await pc.createOffer({
offerToReceiveAudio: true,
offerToReceiveVideo: !!withVideo
});
const tunedOfferSdp = tuneSdpBandwidth(offer.sdp);
await pc.setLocalDescription({ type: offer.type, sdp: tunedOfferSdp });
await postSignalEvent('call__sig__' + callId + '__offer', {
type: 'offer',
sdp: { type: offer.type, sdp: tunedOfferSdp }
});
await postSignalEvent('call__ring__' + callId, {
id: callId,
chatId: chat.id,
callerId: me.id,
callerName: me.name || me.username || 'Пользователь',
callerColor: me.color || '#6c5ce7',
calleeId: targetUserId,
withVideo: !!withVideo,
ts: Date.now()
});
let appliedAnswer = false;
const appliedEventKeys = new Set();
const bufferedRemoteCands = [];
signalPoll = setInterval(async () => {
if (!activeCall || activeCall.id !== callId) return;
const events = await fetchCallEvents(callId);
for (const ev of events) {
const d = ev.data;
if (!d) continue;
if (d.type === 'declined' || d.type === 'ended') {
stopRingtone();
App.utils.toast(d.type === 'declined' ? (en ? 'Call declined' : 'Вызов отклонён') : (en ? 'Call ended' : 'Звонок завершён'));
endCall(false);
return;
}
if (d.type === 'answer' && d.sdp && !appliedAnswer && pc) {
appliedAnswer = true;
stopRingtone();
const st = document.getElementById('lmCallStatus');
if (st) st.textContent = en ? 'Connecting…' : 'Соединение…';
await pc.setRemoteDescription(new RTCSessionDescription(d.sdp));
await applyMediaQoS(pc);
while (bufferedRemoteCands.length > 0) {
const c = bufferedRemoteCands.shift();
try { await pc.addIceCandidate(new RTCIceCandidate(c)); } catch (e) {}
}
}
if (d.type === 'cand' && d.from === 'callee' && Array.isArray(d.list) && !appliedEventKeys.has(ev.k)) {
appliedEventKeys.add(ev.k);
for (const cand of d.list) {
if (appliedAnswer && pc) {
try { await pc.addIceCandidate(new RTCIceCandidate(cand)); } catch (e) {}
} else {
bufferedRemoteCands.push(cand);
}
}
}
}
}, 550);
}
/* ---------- Входящий звонок ---------- */
async function acceptIncoming() {
if (!activeCall || !activeCall.incomingDoc) return;
stopRingtone();
const en = isEn();
const d = activeCall.incomingDoc;
const callId = d.id;
const withVideo = !!d.withVideo;
const rAud = document.getElementById('lmRemoteAudio');
if (rAud) rAud.play().catch(() => {});
try {
localStream = await navigator.mediaDevices.getUserMedia(getMediaConstraints(withVideo));
} catch (err) {
App.utils.toast(en ? 'Microphone access denied' : 'Нет доступа к микрофону');
declineIncoming();
return;
}
isMuted = false;
isCamOff = false;
const controls = document.getElementById('lmCallControls');
if (controls) appendActiveControls(controls, withVideo);
const st = document.getElementById('lmCallStatus');
if (st) st.textContent = en ? 'Connecting…' : 'Соединение…';
if (withVideo) {
const lVid = document.getElementById('lmLocalVideo');
if (lVid) {
lVid.srcObject = localStream;
lVid.style.display = 'block';
}
}
await createPeerConnection(callId, false, withVideo);
let appliedOffer = false;
const appliedEventKeys = new Set();
const processEvents = async () => {
const events = await fetchCallEvents(callId);
for (const ev of events) {
const msg = ev.data;
if (!msg) continue;
if (msg.type === 'ended') {
stopRingtone();
App.utils.toast(en ? 'Call ended' : 'Звонок завершён');
endCall(false);
return;
}
if (msg.type === 'offer' && msg.sdp && !appliedOffer && pc) {
appliedOffer = true;
await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
const answer = await pc.createAnswer();
const tunedAnswerSdp = tuneSdpBandwidth(answer.sdp);
await pc.setLocalDescription({ type: answer.type, sdp: tunedAnswerSdp });
await applyMediaQoS(pc);
await postSignalEvent('call__sig__' + callId + '__answer', {
type: 'answer',
sdp: { type: answer.type, sdp: tunedAnswerSdp }
});
}
if (appliedOffer && msg.type === 'cand' && msg.from === 'caller' && Array.isArray(msg.list) && !appliedEventKeys.has(ev.k) && pc) {
appliedEventKeys.add(ev.k);
for (const cand of msg.list) {
try { await pc.addIceCandidate(new RTCIceCandidate(cand)); } catch (e) {}
}
}
}
};
await processEvents();
signalPoll = setInterval(() => {
if (activeCall && activeCall.id === callId) processEvents().catch(() => {});
}, 550);
}
async function declineIncoming() {
stopRingtone();
if (!activeCall) return;
const callId = activeCall.id;
endCall(false);
postSignalEvent('call__sig__' + callId + '__declined', { type: 'declined' }).catch(() => {});
}
async function endCall(notifyRemote) {
stopRingtone();
if (signalPoll) { clearInterval(signalPoll); signalPoll = null; }
if (callTimer) { clearInterval(callTimer); callTimer = null; }
const endingCall = activeCall;
activeCall = null;
const ov = document.getElementById('lmCallOverlay');
if (ov) ov.remove();
if (localStream) {
localStream.getTracks().forEach(t => t.stop());
localStream = null;
}
if (pc) {
try { pc.close(); } catch (e) {}
pc = null;
}
if (notifyRemote && endingCall && endingCall.id) {
postSignalEvent('call__sig__' + endingCall.id + '__ended', { type: 'ended' }).catch(() => {});
}
}
/* ---------- Мгновенное ожидание входящих звонков ---------- */
function startIncomingWatcher() {
if (incomingPoll) return;
incomingPoll = setInterval(async () => {
const myId = (App.me && App.me.id) || (App.api && App.api.token) || '';
if (activeCall || !myId) return;
try {
const colUrl = getColUrl();
const f = encodeURIComponent("(k~'call__ring__')");
const res = await fetch(colUrl + '?perPage=10&sort=-created&skipTotal=1&filter=' + f + '&_t=' + Date.now());
if (!res.ok) return;
const json = await res.json();
for (const item of (json.items || [])) {
if (!item.v) continue;
const d = JSON.parse(item.v);
if (!d || d.calleeId !== myId || handledCallIds.has(d.id)) continue;
const createdStamp = item.created ? Date.parse(item.created) : (d.ts || 0);
const isRecent = (Math.abs(Date.now() - createdStamp) < 45000) || (Math.abs(Date.now() - (d.ts || 0)) < 45000);
if (!isRecent) {
handledCallIds.add(d.id);
continue;
}
const evs = await fetchCallEvents(d.id);
if (evs.some(x => x.data && (x.data.type === 'ended' || x.data.type === 'declined' || x.data.type === 'answer'))) {
handledCallIds.add(d.id);
continue;
}
handledCallIds.add(d.id);
const peerChat = App.store && App.store.getChat ? App.store.getChat(d.chatId) : null;
activeCall = { id: d.id, chatId: d.chatId, isCaller: false, withVideo: !!d.withVideo, incomingDoc: d };
const en = isEn();
renderCallOverlay({
mode: 'incoming',
peerName: (peerChat && peerChat.name) || d.callerName,
peerAvatar: (peerChat && peerChat.avatar) || null,
peerColor: (peerChat && peerChat.color) || d.callerColor,
withVideo: !!d.withVideo,
statusText: d.withVideo
? (en ? 'Incoming video call…' : 'Входящий видеозвонок…')
: (en ? 'Incoming audio call…' : 'Входящий аудиозвонок…')
});
startRingtone(true);
break;
}
} catch (e) {}
}, 750);
}
injectHeaderButtons();
startIncomingWatcher();
return { startCall, endCall };
})();
