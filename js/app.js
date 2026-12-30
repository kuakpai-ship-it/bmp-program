// ============================================================
// app.js — точка входа основного приложения (app.html)
// Зависит от: firebase-config.js, auth.js, db.js, meetings.js,
//             contacts.js, calendar.js, reminders.js, export.js
// ============================================================

'use strict';

// ─────────────────────────────────────────────
// Глобальное состояние
// ─────────────────────────────────────────────

/** Текущий пользователь Firebase */
window.currentUser = null;

/** Массив всех встреч текущего пользователя */
window.allMeetings = [];

/** Массив контактов текущего пользователя */
window.appContacts = window.appContacts || [];

/** Текущая дата для навигации по календарю */
window.currentCalendarDate = new Date();

/** Текущий вид календаря: 'month' | 'week' | 'day' */
window.currentCalendarView = 'month';

// ─────────────────────────────────────────────
// 1. Проверка авторизации
// ─────────────────────────────────────────────

auth.onAuthStateChanged(function (user) {
  if (!user) {
    window.location.href = 'index.html';
  } else {
    initApp(user);
  }
});

// ─────────────────────────────────────────────
// 2. Инициализация приложения
// ─────────────────────────────────────────────

/**
 * Инициализирует приложение после успешной авторизации.
 * @param {Object} user — Firebase User
 */
async function initApp(user) {
  window.currentUser = user;

  // Показываем email пользователя в header
  const userEmailEl = document.getElementById('userEmail');
  if (userEmailEl) {
    userEmailEl.textContent = user.displayName || user.email || '';
  }

  // Инициализируем модальные окна (вставляем в DOM)
  if (typeof initMeetingModal === 'function') initMeetingModal();
  if (typeof initContactModal  === 'function') initContactModal();

  try {
    // Загружаем встречи
    const meetings = await getMeetings(user.uid);
    window.allMeetings = meetings;

    // Загружаем контакты
    const contacts = await getContacts(user.uid);
    window.appContacts = contacts;

    // Заполняем список участников в форме встречи
    if (typeof loadParticipantsFromContacts === 'function') {
      loadParticipantsFromContacts(contacts);
    }
  } catch (err) {
    console.error('initApp: ошибка загрузки данных', err);
    if (typeof showToast === 'function') {
      showToast('Не удалось загрузить данные. Проверьте соединение.', 'error');
    }
  }

  // Запрашиваем разрешение на уведомления
  if (typeof requestNotificationPermission === 'function') {
    requestNotificationPermission();
  }

  // Планируем напоминания для всех встреч
  if (typeof scheduleAllReminders === 'function') {
    scheduleAllReminders(window.allMeetings);
  }

  // Вешаем обработчики событий
  _bindEventListeners();

  // Показываем дашборд по умолчанию
  showSection('dashboard');
}

// ─────────────────────────────────────────────
// 3. Навигация
// ─────────────────────────────────────────────

/**
 * Показывает нужную секцию, скрывает остальные, обновляет активный пункт меню.
 * @param {'dashboard'|'calendar'|'meetings'|'contacts'|'export'} sectionName
 */
function showSection(sectionName) {
  const sections = ['dashboard', 'calendar', 'meetings', 'contacts', 'export'];

  sections.forEach(function (name) {
    const el = document.getElementById('section-' + name);
    if (el) {
      el.classList.toggle('active', name === sectionName);
    }
  });

  // Обновляем активный пункт меню
  document.querySelectorAll('.nav-item[data-section]').forEach(function (item) {
    item.classList.toggle('active', item.dataset.section === sectionName);
  });

  // Обновляем заголовок страницы
  const titles = {
    dashboard: 'Дашборд',
    calendar: 'Календарь',
    meetings: 'Встречи',
    contacts: 'Контакты',
    export: 'Экспорт'
  };
  const pageTitleEl = document.getElementById('pageTitle');
  if (pageTitleEl) pageTitleEl.textContent = titles[sectionName] || '';

  // На мобильных закрываем sidebar после перехода
  _closeSidebar();

  // Инициализируем содержимое секции
  switch (sectionName) {
    case 'dashboard':
      renderDashboard();
      break;
    case 'meetings':
      renderMeetingsSection();
      break;
    case 'calendar':
      renderCalendarSection();
      break;
    case 'contacts':
      renderContactsSection();
      break;
    case 'export':
      renderExportSection();
      break;
  }
}

window.showSection = showSection;

// ─────────────────────────────────────────────
// 4. Дашборд
// ─────────────────────────────────────────────

/**
 * Рендерит дашборд: встречи на сегодня, на завтра, счётчик за месяц.
 */
function renderDashboard() {
  const today    = new Date();
  const tomorrow = new Date(today);
  tomorrow.setDate(today.getDate() + 1);

  const todayStr    = _toISODateString(today);
  const tomorrowStr = _toISODateString(tomorrow);

  const thisYear  = today.getFullYear();
  const thisMonth = today.getMonth();

  // Начало и конец текущей недели
  const startOfWeek = new Date(today);
  startOfWeek.setDate(today.getDate() - today.getDay() + 1);
  const endOfWeek = new Date(startOfWeek);
  endOfWeek.setDate(startOfWeek.getDate() + 6);
  const startOfWeekStr = _toISODateString(startOfWeek);
  const endOfWeekStr   = _toISODateString(endOfWeek);

  const todayMeetings    = window.allMeetings.filter(function (m) { return m.date === todayStr; });
  const tomorrowMeetings = window.allMeetings.filter(function (m) { return m.date === tomorrowStr; });
  const monthMeetings    = window.allMeetings.filter(function (m) {
    if (!m.date) return false;
    var d = new Date(m.date);
    return d.getFullYear() === thisYear && d.getMonth() === thisMonth;
  });
  const weekMeetings = window.allMeetings.filter(function (m) {
    return m.date >= startOfWeekStr && m.date <= endOfWeekStr;
  });

  // Счётчики
  var todayCountEl = document.getElementById('dashTodayCount');
  if (todayCountEl) todayCountEl.textContent = todayMeetings.length;

  var weekCountEl = document.getElementById('dashWeekCount');
  if (weekCountEl) weekCountEl.textContent = weekMeetings.length;

  var monthCountEl = document.getElementById('dashMonthCount');
  if (monthCountEl) monthCountEl.textContent = monthMeetings.length;

  var contactsCountEl = document.getElementById('dashContactsCount');
  if (contactsCountEl) contactsCountEl.textContent = (window.appContacts || []).length;

  // Встречи на сегодня
  var todayContainer = document.getElementById('dashTodayList');
  if (todayContainer) {
    todayContainer.innerHTML = todayMeetings.length === 0
      ? '<p class="dash-empty">Встреч на сегодня нет.</p>'
      : todayMeetings.map(_meetingDashItem).join('');
  }

  // Встречи на завтра
  var tomorrowContainer = document.getElementById('dashTomorrowList');
  if (tomorrowContainer) {
    tomorrowContainer.innerHTML = tomorrowMeetings.length === 0
      ? '<p class="dash-empty">Встреч на завтра нет.</p>'
      : tomorrowMeetings.map(_meetingDashItem).join('');
  }

  // Вешаем обработчики кликов на карточки дашборда
  var dashSection = document.getElementById('section-dashboard');
  if (dashSection) {
    dashSection.querySelectorAll('.dash-meeting-item[data-id]').forEach(function (item) {
      item.addEventListener('click', function () {
        openMeetingModal(item.dataset.id);
      });
    });
  }
}

/**
 * Возвращает HTML одного элемента встречи для дашборда.
 * @param {Object} meeting
 * @returns {string}
 */
function _meetingDashItem(meeting) {
  var time = meeting.startTime ? ' <span class="dash-time">' + _esc(meeting.startTime) + '</span>' : '';
  var loc  = meeting.location  ? ' <span class="dash-loc">📍 ' + _esc(meeting.location) + '</span>' : '';
  return '<div class="dash-meeting-item" data-id="' + _esc(meeting.id) + '" style="cursor:pointer;">' +
    '<span class="dash-title">' + _esc(meeting.title || '(без названия)') + '</span>' +
    time + loc +
    '</div>';
}

window.renderDashboard = renderDashboard;

// ─────────────────────────────────────────────
// 5. Секция «Встречи»
// ─────────────────────────────────────────────

/**
 * Инициализирует секцию «Встречи»: рендерит список и слушает поиск/фильтры.
 */
function renderMeetingsSection() {
  var container = document.getElementById('meetingsList');
  if (!container) return;

  if (typeof renderMeetingsList === 'function') {
    renderMeetingsList(window.allMeetings, container);
  }

  // Применяем текущее состояние поиска/фильтров (если пользователь уже что-то вводил)
  _applyMeetingsFilter();
}

/**
 * Фильтрует и рендерит список встреч по поисковой строке, статусу и дате.
 */
function _applyMeetingsFilter() {
  var searchEl  = document.getElementById('meetingSearch');
  var statusEl  = document.getElementById('meetingFilterStatus');
  var dateEl    = document.getElementById('meetingFilterDate');

  var query  = searchEl  ? searchEl.value.trim().toLowerCase()  : '';
  var status = statusEl  ? statusEl.value                        : '';
  var date   = dateEl    ? dateEl.value                          : '';

  var filtered = window.allMeetings.filter(function (m) {
    var matchTitle  = !query  || (m.title  || '').toLowerCase().includes(query);
    var matchStatus = !status || m.status === status;
    var matchDate   = !date   || m.date   === date;
    return matchTitle && matchStatus && matchDate;
  });

  var container = document.getElementById('meetingsList');
  if (container && typeof renderMeetingsList === 'function') {
    renderMeetingsList(filtered, container);
  }
}

window.renderMeetingsSection = renderMeetingsSection;

// ─────────────────────────────────────────────
// 6. Секция «Календарь»
// ─────────────────────────────────────────────

/**
 * Рендерит секцию «Календарь» в текущем виде.
 */
function renderCalendarSection() {
  var container = document.getElementById('calendarContainer');
  if (!container) return;

  var view = window.currentCalendarView || 'month';
  var date = window.currentCalendarDate || new Date();

  switch (view) {
    case 'month':
      if (typeof renderMonthView === 'function') {
        renderMonthView(date.getFullYear(), date.getMonth(), window.allMeetings, container);
      }
      break;
    case 'week':
      if (typeof renderWeekView === 'function') {
        renderWeekView(date, window.allMeetings, container);
      }
      break;
    case 'day':
      if (typeof renderDayView === 'function') {
        renderDayView(date, window.allMeetings, container);
      }
      break;
  }
}

/**
 * Переключает вид календаря.
 * @param {'month'|'week'|'day'} view
 * @param {Date} [date] — опциональная дата для перехода
 */
function switchCalendarView(view, date) {
  window.currentCalendarView = view;
  if (date instanceof Date) {
    window.currentCalendarDate = new Date(date);
  }
  renderCalendarSection();
}

window.renderCalendarSection = renderCalendarSection;
window.switchCalendarView    = switchCalendarView;

// ─────────────────────────────────────────────
// 7. Секция «Контакты»
// ─────────────────────────────────────────────

/**
 * Инициализирует секцию «Контакты»: рендерит список.
 */
function renderContactsSection() {
  var container = document.getElementById('contactsList');
  if (!container) return;

  if (typeof renderContactsList === 'function') {
    renderContactsList(window.appContacts, container);
  }
}

window.renderContactsSection = renderContactsSection;

// ─────────────────────────────────────────────
// 8. Секция «Экспорт»
// ─────────────────────────────────────────────

/**
 * Инициализирует секцию «Экспорт».
 */
function renderExportSection() {
  // Секция управляется кнопками в HTML, openExportModal вызывается по клику.
  // Здесь можно добавить дополнительную логику при необходимости.
}

window.renderExportSection = renderExportSection;

// ─────────────────────────────────────────────
// 9. Обновление данных после изменений встреч
// ─────────────────────────────────────────────

/**
 * Вызывается из meetings.js после любого изменения встреч.
 * Обновляет глобальный кэш и перерисовывает активную секцию.
 * @param {Array} meetings
 */
function onMeetingsUpdated(meetings) {
  window.allMeetings = meetings;

  if (typeof scheduleAllReminders === 'function') {
    scheduleAllReminders(meetings);
  }

  // Обновляем список участников актуальными контактами
  if (typeof loadParticipantsFromContacts === 'function') {
    loadParticipantsFromContacts(window.appContacts);
  }

  // Перерисовываем активную секцию
  var activeNav = document.querySelector('.nav-item.active[data-section]');
  if (activeNav) {
    var section = activeNav.dataset.section;
    if (section === 'calendar')  renderCalendarSection();
    if (section === 'dashboard') renderDashboard();
  }

  // Также обновляем список встреч, если секция открыта
  var meetingsSection = document.getElementById('section-meetings');
  if (meetingsSection && meetingsSection.style.display !== 'none') {
    renderMeetingsSection();
  }
}

window.onMeetingsUpdated = onMeetingsUpdated;

// ─────────────────────────────────────────────
// 10. Слушатели событий
// ─────────────────────────────────────────────

/**
 * Навешивает все обработчики событий после загрузки DOM.
 */
function _bindEventListeners() {
  // ---- Кнопка выхода ----
  var logoutBtn = document.getElementById('logoutBtn');
  if (logoutBtn) {
    logoutBtn.addEventListener('click', function () {
      if (typeof logoutUser === 'function') logoutUser();
    });
  }

  // ---- Пункты навигации в sidebar ----
  document.querySelectorAll('.nav-item[data-section]').forEach(function (item) {
    item.addEventListener('click', function (e) {
      e.preventDefault();
      showSection(item.dataset.section);
    });
  });

  // ---- Кнопки создания встречи ----
  document.querySelectorAll('[data-action="create-meeting"]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      if (typeof openMeetingModal === 'function') openMeetingModal(null);
    });
  });

  // ---- Кнопка создания контакта ----
  document.querySelectorAll('[data-action="create-contact"]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      if (typeof openContactModal === 'function') openContactModal();
    });
  });

  // ---- Поиск встреч ----
  var meetingSearch = document.getElementById('meetingSearch');
  if (meetingSearch) {
    meetingSearch.addEventListener('input', _applyMeetingsFilter);
  }

  // ---- Фильтр по статусу ----
  var filterStatus = document.getElementById('meetingFilterStatus');
  if (filterStatus) {
    filterStatus.addEventListener('change', _applyMeetingsFilter);
  }

  // ---- Фильтр по дате ----
  var filterDate = document.getElementById('meetingFilterDate');
  if (filterDate) {
    filterDate.addEventListener('change', _applyMeetingsFilter);
  }

  // ---- Сброс фильтров ----
  var filterReset = document.getElementById('meetingFilterReset');
  if (filterReset) {
    filterReset.addEventListener('click', function () {
      var searchEl  = document.getElementById('meetingSearch');
      var statusEl  = document.getElementById('meetingFilterStatus');
      var dateEl    = document.getElementById('meetingFilterDate');
      if (searchEl) searchEl.value = '';
      if (statusEl) statusEl.value = '';
      if (dateEl)   dateEl.value   = '';
      _applyMeetingsFilter();
    });
  }

  // ---- Поиск контактов ----
  var contactSearch = document.getElementById('contactSearch');
  if (contactSearch) {
    contactSearch.addEventListener('input', function () {
      if (typeof searchContacts === 'function') {
        searchContacts(contactSearch.value);
      }
    });
  }

  // ---- Кнопка экспорта PDF ----
  var exportPdfBtn = document.getElementById('exportPdfBtn');
  if (exportPdfBtn) {
    exportPdfBtn.addEventListener('click', function () {
      if (typeof openExportModal === 'function') openExportModal();
    });
  }

  // ---- Бургер-меню (мобильные) ----
  var burgerBtn = document.getElementById('burgerBtn');
  if (burgerBtn) {
    burgerBtn.addEventListener('click', _toggleSidebar);
  }

  // ---- Оверлей для закрытия sidebar на мобильных ----
  var sidebarOverlay = document.getElementById('sidebarOverlay');
  if (sidebarOverlay) {
    sidebarOverlay.addEventListener('click', _closeSidebar);
  }

  // ---- Кнопки переключения вида в секции календаря (если есть отдельные) ----
  document.querySelectorAll('[data-calendar-view]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      switchCalendarView(btn.dataset.calendarView);
    });
  });
}

// ─────────────────────────────────────────────
// 11. Sidebar / бургер-меню
// ─────────────────────────────────────────────

/**
 * Переключает открытое/закрытое состояние sidebar на мобильных.
 */
function _toggleSidebar() {
  var sidebar = document.getElementById('sidebar');
  var overlay = document.getElementById('sidebarOverlay');
  if (sidebar) sidebar.classList.toggle('open');
  if (overlay) overlay.classList.toggle('visible');
}

/**
 * Закрывает sidebar (используется после перехода или клика по оверлею).
 */
function _closeSidebar() {
  var sidebar = document.getElementById('sidebar');
  var overlay = document.getElementById('sidebarOverlay');
  if (sidebar) sidebar.classList.remove('open');
  if (overlay) overlay.classList.remove('visible');
}

// ─────────────────────────────────────────────
// 12. Утилиты
// ─────────────────────────────────────────────

/**
 * Возвращает дату в формате YYYY-MM-DD.
 * @param {Date} date
 * @returns {string}
 */
function _toISODateString(date) {
  var y = date.getFullYear();
  var m = String(date.getMonth() + 1).padStart(2, '0');
  var d = String(date.getDate()).padStart(2, '0');
  return y + '-' + m + '-' + d;
}

/**
 * Экранирует HTML-специальные символы.
 * @param {string} str
 * @returns {string}
 */
function _esc(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// ─────────────────────────────────────────────
// 13. Экспорт публичных функций через window
// ─────────────────────────────────────────────

window.initApp               = initApp;
window.showSection           = showSection;
window.renderDashboard       = renderDashboard;
window.renderMeetingsSection = renderMeetingsSection;
window.renderCalendarSection = renderCalendarSection;
window.renderContactsSection = renderContactsSection;
window.renderExportSection   = renderExportSection;
window.switchCalendarView    = switchCalendarView;
window.onMeetingsUpdated     = onMeetingsUpdated;
