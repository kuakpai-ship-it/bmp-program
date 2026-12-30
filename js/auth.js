// auth.js — логика авторизации через Firebase Auth

// ============================================================
// СЛУШАТЕЛЬ СОСТОЯНИЯ АВТОРИЗАЦИИ
// ============================================================
// Определяем, на какой странице находимся
const isAppPage   = window.location.pathname.endsWith('app.html');
const isAuthPage  = window.location.pathname.endsWith('index.html') ||
                    window.location.pathname === '/' ||
                    window.location.pathname.endsWith('/');

// Следим за изменением состояния авторизации Firebase
auth.onAuthStateChanged((user) => {
  if (user) {
    // Пользователь вошёл — на странице авторизации он лишний
    if (isAuthPage) {
      window.location.href = 'app.html';
    }
  } else {
    // Пользователь не вошёл — на странице приложения делать нечего
    if (isAppPage) {
      window.location.href = 'index.html';
    }
  }
});

// ============================================================
// ФУНКЦИИ АВТОРИЗАЦИИ
// ============================================================

/**
 * Вход существующего пользователя по email и паролю.
 * @param {string} email
 * @param {string} password
 * @returns {Promise<firebase.auth.UserCredential>}
 */
async function loginUser(email, password) {
  return await auth.signInWithEmailAndPassword(email, password);
}

/**
 * Регистрация нового пользователя по email и паролю.
 * После создания аккаунта сохраняем displayName в профиле,
 * если имя было передано через глобальную переменную pendingDisplayName.
 * @param {string} email
 * @param {string} password
 * @returns {Promise<firebase.auth.UserCredential>}
 */
async function registerUser(email, password) {
  const credential = await auth.createUserWithEmailAndPassword(email, password);

  // Если перед вызовом было задано имя — записываем его в профиль
  if (window._pendingDisplayName) {
    await credential.user.updateProfile({
      displayName: window._pendingDisplayName
    });
    window._pendingDisplayName = null;
  }

  return credential;
}

/**
 * Выход текущего пользователя из системы.
 * Экспортируется в window, чтобы app.js мог вызвать logoutUser().
 * @returns {Promise<void>}
 */
async function logoutUser() {
  await auth.signOut();
  // onAuthStateChanged сам выполнит редирект на index.html
}

// Делаем logoutUser доступной глобально для app.js и кнопок в HTML
window.logoutUser = logoutUser;

// ============================================================
// ОТОБРАЖЕНИЕ ОШИБОК
// ============================================================

/**
 * Показывает сообщение об ошибке в блоке #auth-error.
 * @param {string} message — текст для пользователя
 */
function showAuthError(message) {
  const errorBlock = document.getElementById('auth-error');
  const errorText  = document.getElementById('auth-error-text');

  if (!errorBlock || !errorText) return;

  errorText.textContent = message;
  errorBlock.style.display = 'flex';

  // Автоматически скрываем ошибку через 6 секунд
  clearTimeout(showAuthError._hideTimer);
  showAuthError._hideTimer = setTimeout(() => {
    errorBlock.style.display = 'none';
  }, 6000);
}

/**
 * Скрывает блок ошибки.
 */
function hideAuthError() {
  const errorBlock = document.getElementById('auth-error');
  if (errorBlock) errorBlock.style.display = 'none';
}

// ============================================================
// ПЕРЕВОД КОДОВ ОШИБОК FIREBASE НА РУССКИЙ
// ============================================================

/**
 * Возвращает понятное пользователю сообщение по коду ошибки Firebase.
 * @param {string} errorCode — например 'auth/wrong-password'
 * @returns {string}
 */
function translateFirebaseError(errorCode) {
  const messages = {
    'auth/invalid-email':            'Некорректный адрес электронной почты.',
    'auth/user-disabled':            'Аккаунт заблокирован. Обратитесь в поддержку.',
    'auth/user-not-found':           'Пользователь с таким email не найден.',
    'auth/wrong-password':           'Неверный пароль. Попробуйте ещё раз.',
    'auth/invalid-credential':       'Неверный email или пароль.',
    'auth/email-already-in-use':     'Этот email уже зарегистрирован. Попробуйте войти.',
    'auth/weak-password':            'Пароль слишком простой. Используйте минимум 6 символов.',
    'auth/operation-not-allowed':    'Вход через email/пароль не включён. Обратитесь к администратору.',
    'auth/too-many-requests':        'Слишком много попыток. Подождите несколько минут и попробуйте снова.',
    'auth/network-request-failed':   'Ошибка сети. Проверьте подключение к интернету.',
    'auth/popup-closed-by-user':     'Окно авторизации было закрыто. Попробуйте ещё раз.',
    'auth/requires-recent-login':    'Требуется повторный вход для выполнения этого действия.',
    'auth/account-exists-with-different-credential':
                                     'Аккаунт с этим email уже существует, но использует другой способ входа.',
  };

  return messages[errorCode] || 'Произошла ошибка. Попробуйте ещё раз.';
}

// ============================================================
// УПРАВЛЕНИЕ СОСТОЯНИЕМ КНОПКИ (лоадер)
// ============================================================

/**
 * Включает/выключает индикатор загрузки на кнопке формы.
 * @param {HTMLButtonElement} btn
 * @param {boolean} loading
 */
function setButtonLoading(btn, loading) {
  if (!btn) return;
  const textEl   = btn.querySelector('.btn-text');
  const loaderEl = btn.querySelector('.btn-loader');

  btn.disabled = loading;
  if (textEl)   textEl.style.display   = loading ? 'none'   : '';
  if (loaderEl) loaderEl.style.display = loading ? 'inline' : 'none';
}

// ============================================================
// КОД, РАБОТАЮЩИЙ ТОЛЬКО НА СТРАНИЦЕ АВТОРИЗАЦИИ
// ============================================================

// Всё, что ниже, нужно только на index.html
if (isAuthPage) {

  document.addEventListener('DOMContentLoaded', () => {

    // ---- Переключение вкладок Вход / Регистрация ----

    const tabBtns   = document.querySelectorAll('.tab-btn');
    const authForms = document.querySelectorAll('.auth-form');

    /**
     * Активирует нужную вкладку и скрывает остальные.
     * @param {string} tabName — 'login' или 'register'
     */
    function switchTab(tabName) {
      tabBtns.forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.tab === tabName);
      });
      authForms.forEach((form) => {
        form.classList.toggle('active', form.id === `${tabName}-form`);
      });
      hideAuthError();
    }

    // Клик по кнопкам-вкладкам
    tabBtns.forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    // Ссылки «Нет аккаунта? / Уже есть аккаунт?»
    document.querySelectorAll('[data-switch]').forEach((link) => {
      link.addEventListener('click', (e) => {
        e.preventDefault();
        switchTab(link.dataset.switch);
      });
    });

    // ---- Показ/скрытие пароля ----

    document.querySelectorAll('.toggle-password').forEach((btn) => {
      btn.addEventListener('click', () => {
        const targetId = btn.dataset.target;
        const input    = document.getElementById(targetId);
        if (!input) return;

        const isPassword = input.type === 'password';
        input.type = isPassword ? 'text' : 'password';

        const icon = btn.querySelector('i');
        if (icon) {
          icon.classList.toggle('fa-eye',        !isPassword);
          icon.classList.toggle('fa-eye-slash',   isPassword);
        }
      });
    });

    // ---- Обработчик формы ВХОДА ----

    const loginForm = document.getElementById('login-form');
    if (loginForm) {
      loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        hideAuthError();

        const email    = document.getElementById('login-email').value.trim();
        const password = document.getElementById('login-password').value;
        const loginBtn = document.getElementById('login-btn');

        // Базовая клиентская валидация
        if (!email || !password) {
          showAuthError('Пожалуйста, заполните все поля.');
          return;
        }

        setButtonLoading(loginBtn, true);

        try {
          await loginUser(email, password);
          // onAuthStateChanged выполнит редирект на app.html
        } catch (err) {
          showAuthError(translateFirebaseError(err.code));
          setButtonLoading(loginBtn, false);
        }
      });
    }

    // ---- Обработчик формы РЕГИСТРАЦИИ ----

    const registerForm = document.getElementById('register-form');
    if (registerForm) {
      registerForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        hideAuthError();

        const name     = document.getElementById('register-name').value.trim();
        const email    = document.getElementById('register-email').value.trim();
        const password = document.getElementById('register-password').value;
        const confirm  = document.getElementById('register-confirm').value;
        const regBtn   = document.getElementById('register-btn');

        // Валидация заполненности
        if (!name || !email || !password || !confirm) {
          showAuthError('Пожалуйста, заполните все поля.');
          return;
        }

        // Валидация совпадения паролей
        if (password !== confirm) {
          showAuthError('Пароли не совпадают. Проверьте введённые данные.');
          // Подсвечиваем поле подтверждения
          const confirmInput = document.getElementById('register-confirm');
          if (confirmInput) {
            confirmInput.focus();
            confirmInput.select();
          }
          return;
        }

        // Минимальная длина пароля (дополнительная проверка на клиенте)
        if (password.length < 6) {
          showAuthError('Пароль должен содержать минимум 6 символов.');
          return;
        }

        // Передаём имя registerUser через глобальную переменную
        window._pendingDisplayName = name;

        setButtonLoading(regBtn, true);

        try {
          await registerUser(email, password);
          // onAuthStateChanged выполнит редирект на app.html
        } catch (err) {
          window._pendingDisplayName = null;
          showAuthError(translateFirebaseError(err.code));
          setButtonLoading(regBtn, false);
        }
      });
    }

    // ---- Ссылка «Забыли пароль?» ----

    const forgotLink = document.querySelector('.forgot-link');
    if (forgotLink) {
      forgotLink.addEventListener('click', async (e) => {
        e.preventDefault();

        const emailInput = document.getElementById('login-email');
        const email      = emailInput ? emailInput.value.trim() : '';

        if (!email) {
          showAuthError('Введите email в поле выше, затем нажмите «Забыли пароль?».');
          if (emailInput) emailInput.focus();
          return;
        }

        try {
          await auth.sendPasswordResetEmail(email);
          showAuthError(`Письмо для сброса пароля отправлено на ${email}.`);
          // Меняем стиль блока на информационный
          const errorBlock = document.getElementById('auth-error');
          if (errorBlock) errorBlock.style.borderColor = '#4caf50';
        } catch (err) {
          showAuthError(translateFirebaseError(err.code));
        }
      });
    }

  }); // end DOMContentLoaded
} // end isAuthPage
