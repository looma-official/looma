/* ================= js/components/auth.js — Dual Alias (App.auth + App.components.auth) + Auto @ & +7 ================= */
'use strict';
window.App = window.App || {};
App.components = App.components || {};

App.auth = App.components.auth = (() => {
  const { $, icon } = App.utils;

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
            '<button id="aSubmit" type="submit" style="margin-top:4px;padding:13px;border-radius:12px;border:none;background:linear-gradient(135deg,#6c5ce7,#3b82f6);color:#fff;font-size:15px;font-weight:700;cursor:pointer;">' + (isReg ? 'Зарегистрироваться' : 'Войти в Looma') + '</button>' +
          '</form>' +
          '<div style="text-align:center;margin-top:14px;">' +
            '<button id="aSwitch" type="button" style="background:none;border:none;color:#60a5fa;font-size:13px;font-weight:600;cursor:pointer;">' + (isReg ? 'Уже есть аккаунт? Войти' : 'Нет аккаунта? Зарегистрироваться') + '</button>' +
          '</div>' +
        '</div>';

      const uInp = $('aUser');
      const pInp = $('aPhone');

      if (uInp) {
        uInp.addEventListener('input', () => {
          let v = uInp.value;
          if (!v) return;
          if (isReg) {
            v = v.replace(/\s+/g, '');
            if (!v.startsWith('@')) uInp.value = '@' + v.replace(/^@+/, '');
          } else {
            const first = v.charAt(0);
            if ((first === '8' || first === '9') && !v.includes('@')) {
              const digits = v.split('').filter(ch => ch >= '0' && ch <= '9').join('');
              if (digits.startsWith('8')) uInp.value = '+7' + digits.slice(1);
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
          if (digits.startsWith('8')) pInp.value = '+7' + digits.slice(1);
          else if (digits.startsWith('7')) pInp.value = '+' + digits;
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
              password: $('aPass').value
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
