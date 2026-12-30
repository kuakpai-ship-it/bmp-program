// ============================================================
// REMINDERS — напоминания о встречах (браузерные и in-app)
// Зависит от: нет внешних зависимостей
// ============================================================

// ─────────────────────────────────────────────
// Хранилище активных таймеров
// ─────────────────────────────────────────────

/** Словарь { meetingId: timeoutId } для активных напоминаний. */
window.reminderTimers = window.reminderTimers || {};

// ─────────────────────────────────────────────
// Иконка-заглушка (data URI, SVG-календарь 64×64)
// ─────────────────────────────────────────────

const _CALENDAR_ICON = (function () {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">
    <rect width="64" height="64" rx="8" fill="#4f8ef7"/>
    <rect x="10" y="18" width="44" height="38" rx="4" fill="#fff"/>
    <rect x="10" y="18" width="44" height="12" rx="4" fill="#2563eb"/>
    <rect x="22" y="10" width="4" height="14" rx="2" fill="#1e3a8a"/>
    <rect x="38" y="10" width="4" height="14" rx="2" fill="#1e3a8a"/>
    <rect x="17" y="36" width="8" height="6" rx="1" fill="#93c5fd"/>
    <rect x="28" y="36" width="8" height="6" rx="1" fill="#93c5fd"/>
    <rect x="39" y="36" width="8" height="6" rx="1" fill="#93c5fd"/>
    <rect x="17" y="46" width="8" height="6" rx="1" fill="#93c5fd"/>
    <rect x="28" y="46" width="8" height="6" rx="1" fill="#93c5fd"/>
  </svg>`;
  return 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svg)));
}());

// ─────────────────────────────────────────────
// requestNotificationPermission
// ─────────────────────────────────────────────

/**
 * Запрашивает разрешение браузера на показ уведомлений.
 * @returns {Promise<boolean>} true если разрешение выдано
 */
async function requestNotificationPermission() {
  if (!('Notification' in window)) return false;
  if (Notification.permission === 'granted') return true;
  if (Notification.permission === 'denied') return false;

  const result = await Notification.requestPermission();
  return result === 'granted';
}

// ─────────────────────────────────────────────
// scheduleReminder
// ─────────────────────────────────────────────

/**
 * Планирует напоминание для одной встречи.
 * @param {Object} meeting — объект встречи; должен содержать:
 *   id, date (YYYY-MM-DD), startTime (HH:MM), reminder (минуты до начала),
 *   title, location
 */
function scheduleReminder(meeting) {
  if (!meeting || !meeting.id || !meeting.date || !meeting.startTime) return;
  const reminderMinutes = Number(meeting.reminder);
  if (!reminderMinutes || reminderMinutes <= 0) return;

  const meetingDatetime = new Date(`${meeting.date}T${meeting.startTime}:00`);
  if (isNaN(meetingDatetime.getTime())) return;

  const reminderTime = new Date(meetingDatetime.getTime() - reminderMinutes * 60 * 1000);
  const delay = reminderTime.getTime() - Date.now();

  if (delay <= 0) return; // момент уже прошёл

  // Отменяем предыдущий таймер для этой встречи, если был
  cancelReminder(meeting.id);

  window.reminderTimers[meeting.id] = setTimeout(() => {
    delete window.reminderTimers[meeting.id];
    showNotification(meeting);
  }, delay);
}

// ─────────────────────────────────────────────
// cancelReminder
// ─────────────────────────────────────────────

/**
 * Отменяет запланированное напоминание для встречи.
 * @param {string} meetingId
 */
function cancelReminder(meetingId) {
  if (window.reminderTimers[meetingId] !== undefined) {
    clearTimeout(window.reminderTimers[meetingId]);
    delete window.reminderTimers[meetingId];
  }
}

// ─────────────────────────────────────────────
// showNotification
// ─────────────────────────────────────────────

/**
 * Показывает браузерное уведомление о встрече.
 * Если браузерные уведомления недоступны или не разрешены —
 * показывает только in-app toast.
 * @param {Object} meeting
 */
function showNotification(meeting) {
  const title = `Скоро встреча: ${meeting.title || ''}`;
  const body  = `Начало: ${meeting.startTime || '—'}, место: ${meeting.location || 'не указано'}`;

  // Браузерное уведомление
  if ('Notification' in window && Notification.permission === 'granted') {
    try {
      new Notification(title, {
        body,
        icon: _CALENDAR_ICON,
      });
    } catch (err) {
      console.warn('showNotification: не удалось создать Notification', err);
    }
  }

  // In-app toast как fallback / дополнение
  showToast(`${title}. ${body}`, 'info');
}

// ─────────────────────────────────────────────
// scheduleAllReminders
// ─────────────────────────────────────────────

/**
 * Отменяет все активные таймеры и заново планирует напоминания
 * для всех будущих встреч с reminder > 0.
 * @param {Array} meetings — массив объектов встреч
 */
function scheduleAllReminders(meetings) {
  // Отменяем все текущие таймеры
  Object.keys(window.reminderTimers).forEach(id => cancelReminder(id));

  if (!Array.isArray(meetings)) return;

  meetings.forEach(meeting => {
    if (!meeting.reminder || Number(meeting.reminder) <= 0) return;
    scheduleReminder(meeting);
  });
}

// ─────────────────────────────────────────────
// showToast
// ─────────────────────────────────────────────

/**
 * Показывает всплывающее in-app уведомление (toast).
 * @param {string} message — текст уведомления
 * @param {'info'|'success'|'error'|'warning'} [type='info'] — тип
 */
function showToast(message, type = 'info') {
  _ensureToastContainer();

  const toast = document.createElement('div');
  toast.className = `toast toast--${type}`;
  toast.setAttribute('role', 'alert');
  toast.setAttribute('aria-live', 'assertive');

  const icon = _toastIcon(type);
  toast.innerHTML = `
    <span class="toast__icon">${icon}</span>
    <span class="toast__message">${_escHtml(String(message))}</span>
    <button class="toast__close" aria-label="Закрыть">&times;</button>
  `.trim();

  // Кнопка закрытия
  toast.querySelector('.toast__close').addEventListener('click', () => _removeToast(toast));

  const container = document.getElementById('toastContainer');
  container.appendChild(toast);

  // Показываем с анимацией
  requestAnimationFrame(() => {
    requestAnimationFrame(() => toast.classList.add('toast--visible'));
  });

  // Автоматически скрываем через 3 секунды
  const timer = setTimeout(() => _removeToast(toast), 3000);

  // При ручном закрытии очищаем таймер
  toast._autoCloseTimer = timer;
}

// ─────────────────────────────────────────────
// Вспомогательные функции для toast
// ─────────────────────────────────────────────

/**
 * Создаёт контейнер для toast-уведомлений, если его ещё нет.
 */
function _ensureToastContainer() {
  if (document.getElementById('toastContainer')) return;

  const style = document.createElement('style');
  style.textContent = `
    #toastContainer {
      position: fixed;
      bottom: 24px;
      right: 24px;
      z-index: 9999;
      display: flex;
      flex-direction: column;
      gap: 10px;
      pointer-events: none;
    }
    .toast {
      display: flex;
      align-items: flex-start;
      gap: 10px;
      min-width: 260px;
      max-width: 380px;
      padding: 12px 16px;
      border-radius: 8px;
      box-shadow: 0 4px 16px rgba(0,0,0,.18);
      background: #fff;
      color: #1e293b;
      font-size: 14px;
      pointer-events: all;
      opacity: 0;
      transform: translateY(16px);
      transition: opacity .25s ease, transform .25s ease;
    }
    .toast--visible {
      opacity: 1;
      transform: translateY(0);
    }
    .toast--hiding {
      opacity: 0;
      transform: translateY(16px);
    }
    .toast--info    { border-left: 4px solid #3b82f6; }
    .toast--success { border-left: 4px solid #22c55e; }
    .toast--warning { border-left: 4px solid #f59e0b; }
    .toast--error   { border-left: 4px solid #ef4444; }
    .toast__icon { font-size: 18px; flex-shrink: 0; line-height: 1.2; }
    .toast__message { flex: 1; line-height: 1.4; }
    .toast__close {
      background: none;
      border: none;
      cursor: pointer;
      font-size: 18px;
      line-height: 1;
      color: #94a3b8;
      padding: 0;
      flex-shrink: 0;
    }
    .toast__close:hover { color: #64748b; }
  `;
  document.head.appendChild(style);

  const container = document.createElement('div');
  container.id = 'toastContainer';
  container.setAttribute('aria-live', 'polite');
  container.setAttribute('aria-atomic', 'false');
  document.body.appendChild(container);
}

/**
 * Скрывает и удаляет toast из DOM.
 * @param {HTMLElement} toast
 */
function _removeToast(toast) {
  if (!toast || !toast.parentNode) return;
  if (toast._autoCloseTimer) clearTimeout(toast._autoCloseTimer);
  toast.classList.remove('toast--visible');
  toast.classList.add('toast--hiding');
  toast.addEventListener('transitionend', () => {
    if (toast.parentNode) toast.parentNode.removeChild(toast);
  }, { once: true });
}

/**
 * Возвращает символ-иконку для данного типа toast.
 * @param {string} type
 * @returns {string}
 */
function _toastIcon(type) {
  const icons = { info: 'ℹ️', success: '✅', warning: '⚠️', error: '❌' };
  return icons[type] || icons.info;
}

/**
 * Экранирует HTML-специальные символы.
 * @param {string} str
 * @returns {string}
 */
function _escHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// ─────────────────────────────────────────────
// Экспорт через window
// ─────────────────────────────────────────────
window.requestNotificationPermission = requestNotificationPermission;
window.scheduleReminder              = scheduleReminder;
window.cancelReminder                = cancelReminder;
window.showNotification              = showNotification;
window.scheduleAllReminders          = scheduleAllReminders;
window.showToast                     = showToast;
