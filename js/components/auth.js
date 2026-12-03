/* ================= js/components/auth.js — Auto +7 on 7/8/9, Auto @username & 152-FZ Consent ================= */
'use strict';
window.App = window.App || {};
App.components = App.components || {};

App.auth = App.components.auth = (() => {
  const { $, icon } = App.utils;

  function openLegalModal(type) {
    let modal = $('loomaLegalModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'loomaLegalModal';
      modal.style.cssText = 'position:fixed;inset:0;z-index:10000;background:rgba(0,0,0,0.75);display:flex;align-items:center;justify-content:center;padding:16px;';
      document.body.appendChild(modal);
    }

    const isPrivacy = type === 'privacy';
    const title = isPrivacy ? 'Политика конфиденциальности Looma' : 'Пользовательское соглашение Looma';
    const content = isPrivacy
      ? '<p><b>1. Оператор персональных данных:</b> Владелец мессенджера Looma (указать ФИО / ИП и ИНН перед запуском).</p>' +
        '<p><b>2. Собираемые данные:</b> Имя, @username, номер телефона, адрес электронной почты, аватар и технические данные (IP-адрес) исключительно для работы мессенджера.</p>' +
        '<p><b>3. Хранение данных:</b> Персональные данные граждан РФ хранятся на серверах, расположенных на территории Российской Федерации (в соответствии с 152-ФЗ).</p>' +
        '<p><b>4. Удаление данных:</b> Пользователь может в любой момент безвозвратно удалить свой аккаунт и все данные в разделе «Настройки Looma».</p>'
      : '<p><b>1. Общие положения:</b> Регистрируясь в Looma, Пользователь принимает условия настоящего Соглашения.</p>' +
        '<p><b>2. Правила использования:</b> Запрещается рассылка спама, мошенничество, оскорбления и распространение информации, запрещённой законодательством РФ.</p>' +
        '<p><b>3. Модерация:</b> Администрация вправе заблокировать аккаунт нарушителя при поступлении жалоб или выявлении нарушений закона.</p>';

    modal.innerHTML =
      '<div style="width:100%;max-width:460px;max-height:80vh;display:flex;flex-direction:column;background:#1b1f33;border:1px solid rgba(255,255,255,0.12);border-radius:18px;padding:20px;color:#fff;box-shadow:0 20px 50px rgba(0,0,0,0.7);box-sizing:border-box;">' +
        '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;">' +
          '<h3 style="margin:0;font-size:16px;font-weight:700;">' + title + '</h3>' +
          '<button id="closeLegalBtn" type="button" style="background:none;border:none;color:#8e95a5;font-size:20px;cursor:pointer;padding:0 4px;">✕</button>' +
        '</div>' +
        '<div style="overflow-y:auto;font-size:13px;line-height:1.5;color:#cbd5e1;padding-right:4px;">' + content + '</div>' +
        '<button id="okLegalBtn" type="button" style="margin-top:16px;padding:10px;border-radius:10px;border:none;background:#6c5ce7;color:#fff;font-weight:700;cursor:pointer;">Понятно</button>' +
      '</div>';

    modal.style.display = 'flex';
    $('closeLegalBtn').onclick = () => { modal.style.display = 'none'; };
    $('okLegalBtn').onclick = () => { modal.style.display = 'none'; };
  }

  function show(notice) {
    let ov = $('authOverlay');
    if (!ov) {
      ov = document.createElement('div');
      ov.id = 'authOverlay';
      ov.style.cssText = 'position:fixed;inset:0;z-index:9999;background:radial-gradient(circle at 50% 20%,#1b1f38 0%,#0b0d17 100%);display:flex;align-items:center;justify-content:center;padding:16px;overflow-y:auto;';
      document.body.appendChild(ov);
    }
    ov.style.display = 'flex';
    let mode = 'login';

    function render() {
      const isReg = mode === 'signup';
      ov.innerHTML =
        '<div style="width:100%;max-width:390px;background:#151828;border:1px solid rgba(255,255,255,0.09);border-radius:22px;padding:24px 20px;box-shadow:0 24px 60px rgba(0,0,0,0.6);color:#fff;box-sizing:border-box;">' +
          '<div style="display:flex;flex-direction:column;align-items:center;text-align:center;margin-bottom:18px;">' +
            '<div style="width:64px;height:64px;border-radius:50%;background:linear-gradient(135deg,#00e5ff,#6c47ff,#ff4fd8);display:flex;align-items:center;justify-content:center;box-shadow:0 10px 28px rgba(108,71,255,0.4);margin-bottom:12px;">' + icon('logo', 'lg') + '</div>' +
            '<h2 style="margin:0;font-size:22px;font-weight:800;">Looma</h2>' +
            '<p style="margin:4px 0 0;font-size:13px;color:#8e95a5;">' + (isReg ? 'Создание нового аккаунта' : 'Вход в ваш аккаунт') + '</p>' +
          '</div>' +
          (notice ? '<div id="authErr" style="background:rgba(239,68,68,0.16);border:1px solid rgba(239,68,68,0.45);color:#fca5a5;padding:9px 12px;border-radius:11px;font-size:12.5px;margin-bottom:12px;text-align:center;">' + notice + '</div>' : '<div id="authErr" style="display:none;background:rgba(239,68,68,0.16);border:1px solid rgba(239,68,68,0.45);color:#fca5a5;padding:9px 12px;border-radius:11px;font-size:12.5px;margin-bottom:12px;text-align:center;"></div>') +
          '<form id="authForm" style="display:flex;flex-direction:column;gap:10px;">' +
            (isReg ? '<input id="aName" placeholder="Ваше имя (например: Сергей)" autocomplete="name" style="padding:12px 14px;border-radius:12px;border:1px solid rgba(255,255,255,0.1);background:rgba(255,255,255,0.05);color:#fff;font-size:14px;outline:none;">' : '') +
            '<input id="aUser" placeholder="' + (isReg ? '@username (например: @sergey)' : '+7..., @username или почта') + '" autocomplete="username" style="padding:12px 14px;border-radius:12px;border:1px solid rgba(255,255,255,0.1);background:rgba(255,255,255,0.05);color:#fff;font-size:14px;outline:none;">' +
            (isReg ? '<input id="aPhone" type="tel" placeholder="+7 (999) 000-00-00" autocomplete="tel" style="padding:12px 14px;border-radius:12px;border:1px solid rgba(255,255,255,0.1);background:rgba(255,255,255,0.05);color:#fff;font-size:14px;outline:none;">' : '') +
            (isReg ? '<input id="aEmail" type="email" placeholder="Почта (необязательно)" autocomplete="email" style="padding:12px 14px;border-radius:12px;border:1px solid rgba(255,255,255,0.1);background:rgba(255,255,255,0.05);color:#fff;font-size:14px;outline:none;">' : '') +
            '<input id="aPass" type="password" placeholder="Пароль (от 4 символов)" autocomplete="current-password" style="padding:12px 14px;border-radius:12px;border:1px solid rgba(255,255,255,0.1);background:rgba(255,255,255,0.05);color:#fff;font-size:14px;outline:none;">' +
            (isReg
              ? '<label style="display:flex;align-items:flex-start;gap:9px;margin:4px 0;font-size:12px;line-height:1.35;color:#94a3b8;cursor:pointer;text-align:left;">' +
                  '<input id="aAgree" type="checkbox" style="margin-top:2px;width:16px;height:16px;accent-color:#6c5ce7;cursor:pointer;flex-shrink:0;">' +
                  '<span>Я принимаю условия <a href="#" id="linkTerms" style="color:#60a5fa;text-decoration:underline;">Пользовательского соглашения</a> и даю согласие на обработку персональных данных согласно <a href="#" id="linkPrivacy" style="color:#60a5fa;text-decoration:underline;">Политике конфиденциальности</a>.</span>' +
                '</label>'
              : '') +
            '<button id="aSubmit" type="submit" ' + (isReg ? 'disabled ' : '') + 'style="margin-top:4px;padding:13px;border-radius:12px;border:none;background:linear-gradient(135deg,#6c5ce7,#3b82f6);color:#fff;font-size:15px;font-weight:700;cursor:pointer;opacity:' + (isReg ? '0.45' : '1') + ';transition:opacity 0.2s;">' + (isReg ? 'Зарегистрироваться' : 'Войти в Looma') + '</button>' +
          '</form>' +
          '<div style="text-align:center;margin-top:14px;">' +
            '<button id="aSwitch" type="button" style="background:none;border:none;color:#60a5fa;font-size:13px;font-weight:600;cursor:pointer;">' + (isReg ? 'Уже есть аккаунт? Войти' : 'Нет аккаунта? Зарегистрироваться') + '</button>' +
          '</div>' +
        '</div>';

      const uInp = $('aUser');
      const pInp = $('aPhone');
      const agreeInp = $('aAgree');
      const submitBtn = $('aSubmit');

      if (isReg && agreeInp && submitBtn) {
        agreeInp.addEventListener('change', () => {
          submitBtn.disabled = !agreeInp.checked;
          submitBtn.style.opacity = agreeInp.checked ? '1' : '0.45';
          submitBtn.style.cursor = agreeInp.checked ? 'pointer' : 'not-allowed';
        });

        $('linkTerms').onclick = e => { e.preventDefault(); openLegalModal('terms'); };
        $('linkPrivacy').onclick = e => { e.preventDefault(); openLegalModal('privacy'); };
      }

      if (uInp) {
        uInp.addEventListener('input', () => {
          let v = uInp.value;
          if (!v) return;
          if (isReg) {
            v = v.replace(/\s+/g, '');
            if (!v.startsWith('@')) uInp.value = '@' + v.replace(/^@+/, '');
          } else {
            const first = v.charAt(0);
            if ((first === '7' || first === '8' || first === '9') && !v.includes('@')) {
              const digits = v.split('').filter(ch => ch >= '0' && ch <= '9').join('');
              if (digits.startsWith('7') || digits.startsWith('8')) uInp.value = '+7' + digits.slice(1);
              else if (digits.startsWith('9')) uInp.value = '+7' + digits;
            } else if (((first >= 'a' && first <= 'z') || (first >= 'A' && first <= 'Z')) && !v.includes('@')) {
              uInp.value = '@' + v;
            }
          }
        });
      }

      if (pInp) {
        pInp.addEventListener('focus', () => {
          if (!pInp.value) pInp.value = '+7';
        });
        pInp.addEventListener('input', () => {
          let v = pInp.value;
          if (!v) return;
          const digits = v.split('').filter(ch => ch >= '0' && ch <= '9').join('');
          if (digits.startsWith('8') || digits.startsWith('7')) pInp.value = '+7' + digits.slice(1);
          else if (digits.startsWith('9')) pInp.value = '+7' + digits;
        });
      }

$('aSwitch').onclick = () => {
notice = '';
mode = isReg ? 'login' : 'signup';
render();
};
$('authForm').onsubmit = async e => {
e.preventDefault();
if (isReg && agreeInp && !agreeInp.checked) return;
const errBox = $('authErr');
const btn = $('aSubmit');
errBox.style.display = 'none';
btn.disabled = true;
btn.textContent = isReg ? 'Создаём аккаунт…' : 'Входим…';
try {
let res;
if (isReg) {
res = await App.api.signup({
name: $('aName').value,
username: $('aUser').value,
phone: $('aPhone').value,
email: $('aEmail').value,
password: $('aPass').value,
agreed_to_terms: true,
agreed_at: new Date().toISOString()
});
} else {
res = await App.api.login($('aUser').value, $('aPass').value);
}
ov.style.display = 'none';
if (App.onAuthed) App.onAuthed(res.user);
} catch (err) {
errBox.textContent = err.message || 'Ошибка входа';
errBox.style.display = 'block';
btn.disabled = false;
btn.textContent = isReg ? 'Зарегистрироваться' : 'Войти в Looma';
}
};
}
render();
}
return { show };
})();
