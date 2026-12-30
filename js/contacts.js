// ============================================================
// CONTACTS — загрузка, рендеринг, поиск, добавление, удаление
// Зависит от: db.js (window.getContacts, window.addContact, window.deleteContact),
//             firebase-config.js (window.currentUser)
// ============================================================

// ─────────────────────────────────────────────
// Внутреннее состояние
// ─────────────────────────────────────────────

/** Кэш всех контактов текущего пользователя. */
window.appContacts = [];

// ─────────────────────────────────────────────
// Вспомогательные утилиты
// ─────────────────────────────────────────────

/**
 * Экранирует HTML-специальные символы.
 * @param {string} str
 * @returns {string}
 */
function _escContactHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Возвращает DOM-элемент или null без исключения.
 * @param {string} id
 * @returns {HTMLElement|null}
 */
function _contactEl(id) {
  return document.getElementById(id);
}

/**
 * Показывает встроенное сообщение об ошибке в форме контактов.
 * @param {string} message
 */
function _showContactFormError(message) {
  const err = _contactEl('contactFormError');
  if (err) {
    err.textContent = message;
    err.style.display = 'block';
  } else {
    alert(message);
  }
}

/** Скрывает сообщение об ошибке в форме контактов. */
function _hideContactFormError() {
  const err = _contactEl('contactFormError');
  if (err) err.style.display = 'none';
}

// ─────────────────────────────────────────────
// Генерация цвета аватара
// ─────────────────────────────────────────────

/**
 * Генерирует детерминированный HSL-цвет для аватара по имени контакта.
 * Одинаковое имя всегда возвращает один и тот же цвет.
 * @param {string} name
 * @returns {string} CSS-цвет, например 'hsl(210, 60%, 50%)'
 */
function getContactColor(name) {
  let hash = 0;
  const str = String(name || '?');
  for (let i = 0; i < str.length; i++) {
    hash = str.charCodeAt(i) + ((hash << 5) - hash);
    hash |= 0; // приводим к 32-битному целому
  }
  const hue = ((hash % 360) + 360) % 360;
  return `hsl(${hue}, 60%, 48%)`;
}

// ─────────────────────────────────────────────
// Загрузка контактов
// ─────────────────────────────────────────────

/**
 * Загружает контакты из Firestore для заданного пользователя,
 * сохраняет в window.appContacts и перерисовывает список.
 * @param {string} userId
 * @returns {Promise<void>}
 */
async function loadContacts(userId) {
  try {
    const contacts = await getContacts(userId);
    window.appContacts = contacts;

    const container = _contactEl('contactsList');
    if (container) renderContactsList(contacts, container);
  } catch (err) {
    console.error('loadContacts error:', err);
  }
}

// ─────────────────────────────────────────────
// Рендеринг
// ─────────────────────────────────────────────

/**
 * Рендерит список контактов в переданный контейнер.
 * Если контейнер не передан, ищет #contactsList в DOM.
 * @param {Array}       contacts  — массив объектов { id, name, email }
 * @param {HTMLElement} [container]
 */
function renderContactsList(contacts, container) {
  const el = container || _contactEl('contactsList');
  if (!el) return;

  el.innerHTML = '';

  if (!contacts || contacts.length === 0) {
    el.innerHTML = '<p class="contacts-empty">Контактов пока нет. Добавьте первый контакт.</p>';
    return;
  }

  contacts.forEach(contact => {
    const item = _createContactItem(contact);
    el.appendChild(item);
  });
}

/**
 * Создаёт DOM-элемент строки контакта.
 * @param {Object} contact — { id, name, email }
 * @returns {HTMLElement}
 */
function _createContactItem(contact) {
  const name    = contact.name  || '?';
  const email   = contact.email || '';
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map(word => word[0].toUpperCase())
    .join('');
  const color = getContactColor(name);

  const item = document.createElement('div');
  item.className = 'contact-item';
  item.dataset.contactId = contact.id;

  item.innerHTML = `
    <div class="contact-avatar" style="background-color:${_escContactHtml(color)};"
         aria-label="${_escContactHtml(name)}">
      ${_escContactHtml(initials)}
    </div>
    <div class="contact-info">
      <div class="contact-name">${_escContactHtml(name)}</div>
      ${email ? `<div class="contact-email">${_escContactHtml(email)}</div>` : ''}
    </div>
    <div class="contact-actions">
      <button class="btn btn-sm btn-danger contact-btn-delete"
              data-id="${_escContactHtml(contact.id)}"
              data-name="${_escContactHtml(name)}"
              aria-label="Удалить контакт ${_escContactHtml(name)}">
        Удалить
      </button>
    </div>
  `;

  item.querySelector('.contact-btn-delete').addEventListener('click', () => {
    deleteContactConfirm(contact.id, name);
  });

  return item;
}

// ─────────────────────────────────────────────
// Модальное окно добавления контакта
// ─────────────────────────────────────────────

/**
 * Показывает форму добавления контакта (имя + email).
 */
function openContactModal() {
  _hideContactFormError();

  const form = _contactEl('contactForm');
  if (form) form.reset();

  const modal = _contactEl('contactModal');
  if (modal) modal.style.display = 'flex';
}

/**
 * Закрывает модальное окно контакта.
 */
function closeContactModal() {
  const modal = _contactEl('contactModal');
  if (modal) modal.style.display = 'none';
  _hideContactFormError();
}

// ─────────────────────────────────────────────
// Сохранение контакта
// ─────────────────────────────────────────────

/**
 * Читает поля формы, валидирует и сохраняет новый контакт.
 * После успешного сохранения перезагружает список.
 * @returns {Promise<void>}
 */
async function saveContact() {
  _hideContactFormError();

  const nameEl  = _contactEl('contactName');
  const emailEl = _contactEl('contactEmail');

  const name  = nameEl  ? nameEl.value.trim()  : '';
  const email = emailEl ? emailEl.value.trim() : '';

  // Валидация
  if (!name) {
    _showContactFormError('Укажите имя контакта.');
    return;
  }
  if (!email) {
    _showContactFormError('Укажите email контакта.');
    return;
  }
  if (!_isValidEmail(email)) {
    _showContactFormError('Введите корректный email адрес.');
    return;
  }

  try {
    const user = window.currentUser;
    if (!user) {
      _showContactFormError('Пользователь не авторизован.');
      return;
    }

    await addContact(user.uid, { name, email });
    closeContactModal();
    await loadContacts(user.uid);
  } catch (err) {
    console.error('saveContact error:', err);
    _showContactFormError('Не удалось сохранить контакт. Попробуйте снова.');
  }
}

/**
 * Проверяет корректность email-адреса.
 * @param {string} email
 * @returns {boolean}
 */
function _isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

// ─────────────────────────────────────────────
// Удаление контакта
// ─────────────────────────────────────────────

/**
 * Запрашивает подтверждение и удаляет контакт.
 * @param {string} contactId
 * @param {string} contactName — имя для отображения в диалоге подтверждения
 * @returns {Promise<void>}
 */
async function deleteContactConfirm(contactId, contactName) {
  if (!confirm(`Удалить контакт «${contactName}»?`)) return;

  try {
    await deleteContact(contactId);

    const user = window.currentUser;
    if (user) await loadContacts(user.uid);
  } catch (err) {
    console.error('deleteContactConfirm error:', err);
    alert('Не удалось удалить контакт. Попробуйте снова.');
  }
}

// ─────────────────────────────────────────────
// Поиск контактов
// ─────────────────────────────────────────────

/**
 * Фильтрует отображаемые контакты по имени или email (без учёта регистра).
 * Работает с кэшем window.appContacts — не делает запросов к Firestore.
 * @param {string} query — строка поиска
 */
function searchContacts(query) {
  const q = String(query || '').trim().toLowerCase();

  const filtered = q.length === 0
    ? window.appContacts
    : window.appContacts.filter(contact => {
        const inName  = String(contact.name  || '').toLowerCase().includes(q);
        const inEmail = String(contact.email || '').toLowerCase().includes(q);
        return inName || inEmail;
      });

  const container = _contactEl('contactsList');
  if (container) renderContactsList(filtered, container);
}

// ─────────────────────────────────────────────
// HTML-шаблон модального окна контакта
// ─────────────────────────────────────────────

/**
 * Возвращает HTML-разметку модального окна добавления контакта.
 * Вызывается один раз при инициализации приложения.
 * @returns {string}
 */
function getContactModalHTML() {
  return `
<div id="contactModal" class="modal-overlay" style="display:none;" role="dialog" aria-modal="true" aria-labelledby="contactModalTitle">
  <div class="modal-window">
    <div class="modal-header">
      <h2 id="contactModalTitle">Новый контакт</h2>
      <button class="modal-close" onclick="closeContactModal()" aria-label="Закрыть">&times;</button>
    </div>
    <div class="modal-body">
      <div id="contactFormError" class="form-error" style="display:none;"></div>
      <form id="contactForm" onsubmit="return false;">

        <div class="form-group">
          <label for="contactName">Имя <span class="required">*</span></label>
          <input type="text" id="contactName" name="name" placeholder="Введите имя" required />
        </div>

        <div class="form-group">
          <label for="contactEmail">Email <span class="required">*</span></label>
          <input type="email" id="contactEmail" name="email" placeholder="example@mail.com" required />
        </div>

      </form>
    </div>
    <div class="modal-footer">
      <button class="btn btn-secondary" onclick="closeContactModal()">Отмена</button>
      <button class="btn btn-primary"   onclick="saveContact()">Добавить</button>
    </div>
  </div>
</div>
  `.trim();
}

// ─────────────────────────────────────────────
// Инициализация модального окна в DOM
// ─────────────────────────────────────────────

/**
 * Вставляет модальное окно контакта в document.body, если его ещё нет.
 */
function initContactModal() {
  if (!document.getElementById('contactModal')) {
    const wrapper = document.createElement('div');
    wrapper.innerHTML = getContactModalHTML();
    document.body.appendChild(wrapper.firstChild);
  }
}

// ─────────────────────────────────────────────
// Экспорт через window
// ─────────────────────────────────────────────
window.loadContacts        = loadContacts;
window.renderContactsList  = renderContactsList;
window.openContactModal    = openContactModal;
window.closeContactModal   = closeContactModal;
window.saveContact         = saveContact;
window.deleteContactConfirm = deleteContactConfirm;
window.searchContacts      = searchContacts;
window.getContactColor     = getContactColor;
window.getContactModalHTML = getContactModalHTML;
window.initContactModal    = initContactModal;
