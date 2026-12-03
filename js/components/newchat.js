/* ================= components/newchat.js — Public & Private Group/Channel Creator ================= */
'use strict';
window.App = window.App || {};
App.components = App.components || {};

App.components.newchat = (() => {
  const { $, esc, icon, initials } = App.utils;
  let createType = 'group';
  let isPrivate = false;
  let picked = [];
  let groupAvatar = null;

  function isEn() {
    return localStorage.getItem('looma_lang') === 'en';
  }

  function open() {
    createType = 'group';
    isPrivate = false;
    picked = [];
    groupAvatar = null;
    const en = isEn();
    const back = $('modalback');
    if (!back) return;
    back.classList.add('open');
    back.innerHTML =
      '<div id="newchatmodal">' +
        '<div class="fhead" style="flex-direction:column;align-items:stretch;gap:10px;">' +
          '<div style="display:flex;justify-content:space-between;align-items:center;">' +
            '<span id="ncHeadTitle">' + (en ? 'Create Group or Channel' : 'Создать группу или канал') + '</span>' +
            '<button type="button" class="iconbtn" id="ncCloseBtn" style="width:28px;height:28px;">' + icon('close') + '</button>' +
          '</div>' +
          '<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;background:rgba(0,0,0,0.2);padding:4px;border-radius:12px;">' +
            '<button type="button" class="nc-type-btn" data-t="group" style="padding:8px 6px;border:none;border-radius:9px;font-weight:700;font-size:13px;cursor:pointer;background:var(--accent,#7c4dff);color:#fff;">' + (en ? 'Group' : 'Группа') + '</button>' +
            '<button type="button" class="nc-type-btn" data-t="channel" style="padding:8px 6px;border:none;border-radius:9px;font-weight:700;font-size:13px;cursor:pointer;background:transparent;color:var(--grey);">' + (en ? 'Channel' : 'Канал') + '</button>' +
          '</div>' +
          '<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;background:rgba(0,0,0,0.16);padding:4px;border-radius:12px;">' +
            '<button type="button" class="nc-vis-btn" data-v="public" style="padding:7px 6px;border:none;border-radius:9px;font-weight:700;font-size:12.5px;cursor:pointer;background:var(--accent,#7c4dff);color:#fff;">' + (en ? 'Public' : '🌐 Публичный') + '</button>' +
            '<button type="button" class="nc-vis-btn" data-v="private" style="padding:7px 6px;border:none;border-radius:9px;font-weight:700;font-size:12.5px;cursor:pointer;background:transparent;color:var(--grey);">' + (en ? 'Private (link)' : '🔒 Приватный (по ссылке)') + '</button>' +
          '</div>' +
          '<div id="ncVisHint" style="font-size:11.5px;color:var(--grey);line-height:1.35;padding:0 2px;">' +
            (en ? 'Anyone can find this in search and join.' : 'Виден в общем поиске, любой пользователь может найти и вступить.') +
          '</div>' +
        '</div>' +
        '<div style="display:flex;align-items:center;gap:12px;padding:8px 14px;">' +
          '<div id="ncAvaPick" title="Выбрать аватарку" style="width:52px;height:52px;border-radius:50%;background:linear-gradient(135deg,#6c47ff,#00d2ff);display:flex;align-items:center;justify-content:center;color:#fff;font-weight:800;font-size:20px;cursor:pointer;flex-shrink:0;overflow:hidden;">+</div>' +
          '<input id="ncAvaFile" type="file" accept="image/*" style="display:none">' +
          '<div style="flex:1;display:flex;flex-direction:column;gap:6px;">' +
            '<input id="ncName" placeholder="' + (en ? 'Group name' : 'Название группы') + '" maxlength="60" style="width:100%;box-sizing:border-box;padding:8px 10px;border-radius:10px;border:1px solid var(--border);background:rgba(0,0,0,.15);color:inherit;">' +
            '<input id="ncBio" placeholder="' + (en ? 'Description (optional)' : 'Описание (необязательно)') + '" maxlength="120" style="width:100%;box-sizing:border-box;padding:7px 10px;border-radius:10px;border:1px solid var(--border);background:rgba(0,0,0,.15);color:inherit;font-size:13px;">' +
          '</div>' +
        '</div>' +
        '<div class="ncsearch"><input id="ncSearch" placeholder="' + (en ? 'Add people (optional)…' : 'Добавить участников по @username (необязательно)…') + '" autocomplete="off"></div>' +
        '<div class="flist" id="ncResults"><div class="ncempty">' + (en ? 'You can create it alone and add people later' : 'Можно создать одному, а людей добавить позже') + '</div></div>' +
        '<div class="ncfoot" id="ncFoot">' +
          '<span id="ncCount">' + (en ? '0 selected' : 'Выбрано: 0') + '</span>' +
          '<button type="button" class="authbtn" id="ncCreate">' + (en ? 'Create group' : 'Создать группу') + '</button>' +
        '</div>' +
      '</div>';

    $('ncCloseBtn').addEventListener('click', close);
    $('ncAvaPick').addEventListener('click', () => $('ncAvaFile').click());
    $('ncAvaFile').addEventListener('change', e => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      const r = new FileReader();
      r.onload = () => {
        groupAvatar = r.result;
        $('ncAvaPick').innerHTML = '<img src="' + groupAvatar + '" style="width:100%;height:100%;object-fit:cover;">';
      };
      r.readAsDataURL(f);
    });

    back.querySelectorAll('.nc-type-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        createType = btn.dataset.t;
        back.querySelectorAll('.nc-type-btn').forEach(b => {
          const active = b.dataset.t === createType;
          b.style.background = active ? 'var(--accent,#7c4dff)' : 'transparent';
          b.style.color = active ? '#fff' : 'var(--grey)';
        });
        if (createType === 'channel') {
          $('ncName').placeholder = en ? 'Channel name' : 'Название канала';
          $('ncCreate').textContent = en ? 'Create channel' : 'Создать канал';
        } else {
          $('ncName').placeholder = en ? 'Group name' : 'Название группы';
          $('ncCreate').textContent = en ? 'Create group' : 'Создать группу';
        }
      });
    });

    back.querySelectorAll('.nc-vis-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        isPrivate = btn.dataset.v === 'private';
        back.querySelectorAll('.nc-vis-btn').forEach(b => {
          const active = (b.dataset.v === 'private') === isPrivate;
          b.style.background = active ? 'var(--accent,#7c4dff)' : 'transparent';
          b.style.color = active ? '#fff' : 'var(--grey)';
        });
        const hintEl = $('ncVisHint');
        if (hintEl) {
          hintEl.textContent = isPrivate
            ? (en ? 'Hidden from search. Users can join only via your invite link.' : 'Скрыт из поиска. Вступить можно только по вашей пригласительной ссылке.')
            : (en ? 'Anyone can find this in search and join.' : 'Виден в общем поиске, любой пользователь может найти и вступить.');
        }
      });
    });

    $('ncSearch').addEventListener('input', e => search(e.target.value.trim()));
    $('ncCreate').addEventListener('click', createMulti);
    back.onclick = ev => { if (ev.target === back) close(); };
    setTimeout(() => { if ($('ncName')) $('ncName').focus(); }, 50);
  }

  function close() {
    const back = $('modalback');
    if (back) {
      back.classList.remove('open');
      back.innerHTML = '';
    }
  }

  let searchTimer = null;
  function search(q) {
    clearTimeout(searchTimer);
    if (!q) { renderResults([]); return; }
    searchTimer = setTimeout(async () => {
      try {
        const d = await App.api.userSearch(q);
        renderResults(d.users || []);
      } catch (e) {}
    }, 250);
  }

  function renderResults(users) {
    const list = $('ncResults');
    const en = isEn();
    if (!list) return;
    if (!users.length) {
      list.innerHTML = '<div class="ncempty">' + (en ? 'No users found' : 'Пользователи не найдены') + '</div>';
      return;
    }
    list.innerHTML = '';
    users.forEach(u => {
      const row = App.utils.el(
        '<div class="nrow' + (picked.includes(u.username) ? ' picked' : '') + '" data-u="' + esc(u.username) + '">' +
          '<div class="avatar a44" style="background:' + esc(u.color || '#5682a3') + '">' +
            initials(u.name) + '</div>' +
          '<div class="ninfo"><div class="nname">' + esc(u.name) + '</div>' +
            '<div class="nsub">@' + esc(u.username) + '</div></div>' +
          '<span class="ncheck">' + icon('check', 'sm') + '</span>' +
        '</div>');
      row.addEventListener('click', () => {
        const i = picked.indexOf(u.username);
        if (i >= 0) picked.splice(i, 1); else picked.push(u.username);
        $('ncCount').textContent = en ? (picked.length + ' selected') : ('Выбрано: ' + picked.length);
        renderResults(users);
      });
      list.appendChild(row);
    });
  }

  async function createMulti() {
    const en = isEn();
    const nameEl = $('ncName');
    const bioEl = $('ncBio');
    const createBtn = $('ncCreate');
    const name = nameEl ? nameEl.value.trim() : '';
    const bio = bioEl ? bioEl.value.trim() : '';
    const isChan = createType === 'channel';
    if (!name) {
      App.utils.toast(isChan ? (en ? 'Enter channel name' : 'Введите название канала') : (en ? 'Enter group name' : 'Введите название группы'));
      return;
    }
    if (createBtn) createBtn.disabled = true;
    try {
      const d = await App.api.createChat({
        type: createType,
        isPrivate: isPrivate,
        name: name,
        bio: bio,
        avatar: groupAvatar,
        memberUsernames: picked
      });
      await App.store.loadChats();
      App.components.chatlist.render(App.store.state.filter);
      close();
      if (d && d.chat && d.chat.id) {
        App.components.chatview.open(d.chat.id);
      }
      App.utils.toast(isChan ? (en ? 'Channel created' : 'Канал создан') : (en ? 'Group created' : 'Группа создана'));
} catch (e) {
if (createBtn) createBtn.disabled = false;
App.utils.toast(e.message || 'Ошибка создания');
}
}
return { open, close };
})();
