// ============================================================
// MEETINGS — CRUD, форма, рендеринг карточек
// Зависит от: db.js, export.js (window.exportToICal),
//             firebase-config.js (window.currentUser)
// ============================================================

// ─────────────────────────────────────────────
// Внутреннее состояние
// ─────────────────────────────────────────────

/** id встречи в режиме редактирования; null в режиме создания */
let _editingMeetingId = null;

// ─────────────────────────────────────────────
// Вспомогательные функции
// ─────────────────────────────────────────────

/**
 * Возвращает текущего пользователя из глобального состояния.
 * @returns {Object} firebase User
 */
function _currentUser() {
  if (window.currentUser) return window.currentUser;
  throw new Error('Пользователь не авторизован');
}

/**
 * Возвращает DOM-элемент или бросает ошибку.
 * @param {string} id
 * @returns {HTMLElement}
 */
function _el(id) {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Элемент #${id} не найден`);
  return el;
}

/**
 * Показывает встроенное сообщение об ошибке в форме.
 * @param {string} message
 */
function _showFormError(message) {
  const err = document.getElementById('meetingFormError');
  if (err) {
    err.textContent = message;
    err.style.display = 'block';
  } else {
    alert(message);
  }
}

/** Скрывает сообщение об ошибке в форме. */
function _hideFormError() {
  const err = document.getElementById('meetingFormError');
  if (err) err.style.display = 'none';
}

// ─────────────────────────────────────────────
// Работа с модальным окном
// ─────────────────────────────────────────────

/**
 * Открывает модальное окно создания/редактирования встречи.
 * @param {string|null} meetingId — null для режима создания
 */
async function openMeetingModal(meetingId = null) {
  _editingMeetingId = meetingId;
  _hideFormError();

  // Сбрасываем форму
  const form = document.getElementById('meetingForm');
  if (form) form.reset();

  // Скрываем поле даты окончания повторений по умолчанию
  _toggleRecurrenceEndDate();

  if (meetingId) {
    // Режим редактирования — загружаем данные встречи
    try {
      const meeting = await getMeetingById(meetingId);
      if (meeting) _fillForm(meeting);
    } catch (err) {
      console.error('openMeetingModal: не удалось загрузить встречу', err);
      _showFormError('Не удалось загрузить данные встречи.');
    }
    _el('meetingModalTitle').textContent = 'Редактировать встречу';
  } else {
    _el('meetingModalTitle').textContent = 'Новая встреча';
  }

  _el('meetingModal').style.display = 'flex';
}

/**
 * Закрывает модальное окно встречи.
 */
function closeMeetingModal() {
  _el('meetingModal').style.display = 'none';
  _editingMeetingId = null;
  _hideFormError();
}

/**
 * Заполняет поля формы данными встречи.
 * @param {Object} meeting
 */
function _fillForm(meeting) {
  const fields = [
    'title', 'description', 'date', 'startTime', 'endTime',
    'location', 'status', 'recurrence', 'recurrenceEndDate', 'reminder',
  ];
  fields.forEach(name => {
    const el = document.getElementById('meeting_' + name);
    if (el && meeting[name] !== undefined) el.value = meeting[name];
  });

  // Восстанавливаем выбранных участников (checkbox-список)
  const participantBoxes = document.querySelectorAll('#meetingParticipantsContainer input[type="checkbox"]');
  participantBoxes.forEach(cb => {
    cb.checked = Array.isArray(meeting.participants) && meeting.participants.includes(cb.value);
  });

  _toggleRecurrenceEndDate();
}

/**
 * Показывает/скрывает поле recurrenceEndDate в зависимости от выбранного типа повторения.
 */
function _toggleRecurrenceEndDate() {
  const recurrenceEl = document.getElementById('meeting_recurrence');
  const endDateRow = document.getElementById('recurrenceEndDateRow');
  if (!recurrenceEl || !endDateRow) return;
  endDateRow.style.display = recurrenceEl.value === 'none' ? 'none' : '';
}

// ─────────────────────────────────────────────
// Сохранение встречи
// ─────────────────────────────────────────────

/**
 * Читает данные из формы, валидирует и сохраняет встречу (create/update).
 */
async function saveMeeting() {
  _hideFormError();

  const data = _readFormData();

  // Валидация
  if (!data.title.trim()) {
    _showFormError('Укажите название встречи.');
    return;
  }
  if (!data.date) {
    _showFormError('Укажите дату встречи.');
    return;
  }
  if (data.startTime && data.endTime && data.startTime >= data.endTime) {
    _showFormError('Время начала должно быть меньше времени окончания.');
    return;
  }
  if (data.recurrence !== 'none' && !data.recurrenceEndDate) {
    _showFormError('Укажите дату окончания повторений.');
    return;
  }

  try {
    const user = _currentUser();

    if (_editingMeetingId) {
      // Режим редактирования
      await updateMeeting(_editingMeetingId, data);
    } else {
      // Режим создания
      if (data.recurrence !== 'none') {
        await addRecurringMeetings(user.uid, data);
      } else {
        await addMeeting(user.uid, data);
      }
    }

    closeMeetingModal();
    await _reloadMeetings();
  } catch (err) {
    console.error('saveMeeting error:', err);
    _showFormError('Не удалось сохранить встречу. Попробуйте снова.');
  }
}

/**
 * Читает значения из формы и возвращает объект данных встречи.
 * @returns {Object}
 */
function _readFormData() {
  const get = id => {
    const el = document.getElementById('meeting_' + id);
    return el ? el.value.trim() : '';
  };

  // Участники — собираем отмеченные чекбоксы
  const participantBoxes = document.querySelectorAll('#meetingParticipantsContainer input[type="checkbox"]:checked');
  const participants = Array.from(participantBoxes).map(cb => cb.value);

  const reminderVal = parseInt(document.getElementById('meeting_reminder')?.value || '15', 10);

  return {
    title: get('title'),
    description: get('description'),
    date: get('date'),
    startTime: get('startTime'),
    endTime: get('endTime'),
    location: get('location'),
    participants,
    status: get('status') || 'confirmed',
    recurrence: get('recurrence') || 'none',
    recurrenceEndDate: get('recurrenceEndDate'),
    reminder: isNaN(reminderVal) ? 15 : reminderVal,
  };
}

// ─────────────────────────────────────────────
// Удаление встречи
// ─────────────────────────────────────────────

/**
 * Запрашивает подтверждение и удаляет встречу.
 * @param {string} meetingId
 */
async function deleteMeetingUI(meetingId) {
  if (!confirm('Удалить эту встречу?')) return;
  try {
    await deleteMeeting(meetingId);
    await _reloadMeetings();
  } catch (err) {
    console.error('deleteMeetingUI error:', err);
    alert('Не удалось удалить встречу. Попробуйте снова.');
  }
}

// ─────────────────────────────────────────────
// Перезагрузка и рендеринг
// ─────────────────────────────────────────────

/**
 * Перезагружает список встреч и перерисовывает все виджеты,
 * которые используют встречи (список, календарь и т.д.).
 */
async function _reloadMeetings() {
  try {
    const user = _currentUser();
    const meetings = await getMeetings(user.uid);

    // Список встреч
    const listContainer = document.getElementById('meetingsList');
    if (listContainer) renderMeetingsList(meetings, listContainer);

    // Уведомляем другие модули (например, calendar.js)
    if (typeof window.onMeetingsUpdated === 'function') {
      window.onMeetingsUpdated(meetings);
    }
  } catch (err) {
    console.error('_reloadMeetings error:', err);
  }
}

/**
 * Рендерит список встреч в виде карточек в переданный контейнер.
 * @param {Array}       meetings  — массив объектов встреч
 * @param {HTMLElement} container — DOM-контейнер
 */
function renderMeetingsList(meetings, container) {
  container.innerHTML = '';

  if (!meetings || meetings.length === 0) {
    container.innerHTML = '<p class="meetings-empty">Встреч пока нет.</p>';
    return;
  }

  meetings.forEach(meeting => {
    const card = _createMeetingCard(meeting);
    container.appendChild(card);
  });
}

/**
 * Создаёт DOM-карточку для одной встречи.
 * @param {Object} meeting
 * @returns {HTMLElement}
 */
function _createMeetingCard(meeting) {
  const card = document.createElement('div');
  card.className = 'meeting-card';
  card.dataset.meetingId = meeting.id;

  const statusClass = _statusClass(meeting.status);
  const statusLabel = _statusLabel(meeting.status);

  const participantsHtml = Array.isArray(meeting.participants) && meeting.participants.length
    ? '<ul class="meeting-participants">' +
        meeting.participants.map(p => `<li>${_escHtml(p)}</li>`).join('') +
      '</ul>'
    : '<span class="meeting-no-participants">Участники не указаны</span>';

  const locationHtml = meeting.location
    ? `<div class="meeting-location">${_locationLink(meeting.location)}</div>`
    : '';

  card.innerHTML = `
    <div class="meeting-card__header">
      <span class="meeting-date">${_escHtml(meeting.date)} ${_escHtml(meeting.startTime || '')}${meeting.endTime ? ' – ' + _escHtml(meeting.endTime) : ''}</span>
      <span class="meeting-status badge ${statusClass}">${statusLabel}</span>
    </div>
    <div class="meeting-card__body">
      <h3 class="meeting-title">
        <a href="#" class="meeting-title-link" data-id="${meeting.id}">${_escHtml(meeting.title)}</a>
      </h3>
      ${locationHtml}
      <div class="meeting-participants-label">Участники:</div>
      ${participantsHtml}
    </div>
    <div class="meeting-card__actions">
      <button class="btn btn-sm btn-primary meeting-btn-edit" data-id="${meeting.id}">Редактировать</button>
      <button class="btn btn-sm btn-danger  meeting-btn-delete" data-id="${meeting.id}">Удалить</button>
      <button class="btn btn-sm btn-secondary meeting-btn-ical" data-id="${meeting.id}">Экспорт iCal</button>
    </div>
  `;

  // Клик по названию — открыть редактирование
  card.querySelector('.meeting-title-link').addEventListener('click', e => {
    e.preventDefault();
    openMeetingModal(meeting.id);
  });

  // Кнопка «Редактировать»
  card.querySelector('.meeting-btn-edit').addEventListener('click', () => {
    openMeetingModal(meeting.id);
  });

  // Кнопка «Удалить»
  card.querySelector('.meeting-btn-delete').addEventListener('click', () => {
    deleteMeetingUI(meeting.id);
  });

  // Кнопка «Экспорт iCal»
  card.querySelector('.meeting-btn-ical').addEventListener('click', () => {
    if (typeof window.exportToICal === 'function') {
      window.exportToICal(meeting);
    } else {
      _exportMeetingIcalFallback(meeting);
    }
  });

  return card;
}

// ─────────────────────────────────────────────
// Участники — заполнение из контактов
// ─────────────────────────────────────────────

/**
 * Заполняет список участников в форме из массива контактов.
 * Каждый контакт отображается как checkbox с подписью «Имя <email>».
 * @param {Array} contacts — массив объектов { id, name, email }
 */
function loadParticipantsFromContacts(contacts) {
  const container = document.getElementById('meetingParticipantsContainer');
  if (!container) return;

  container.innerHTML = '';

  if (!contacts || contacts.length === 0) {
    container.innerHTML = '<span class="participants-empty">Нет доступных контактов.</span>';
    return;
  }

  contacts.forEach(contact => {
    const label = document.createElement('label');
    label.className = 'participant-checkbox-label';

    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.name = 'participants';
    cb.value = contact.email;
    cb.id = 'participant_' + contact.id;

    const text = document.createTextNode(
      ` ${contact.name}${contact.email ? ' <' + contact.email + '>' : ''}`
    );

    label.appendChild(cb);
    label.appendChild(text);
    container.appendChild(label);
  });
}

// ─────────────────────────────────────────────
// HTML-шаблон формы встречи (динамическая вставка)
// ─────────────────────────────────────────────

/**
 * Возвращает HTML-разметку модального окна с формой встречи.
 * Вызывается один раз при инициализации приложения; результат
 * вставляется в document.body.
 * @returns {string}
 */
function getMeetingModalHTML() {
  return `
<div id="meetingModal" class="modal-overlay" style="display:none;" role="dialog" aria-modal="true" aria-labelledby="meetingModalTitle">
  <div class="modal-window">
    <div class="modal-header">
      <h2 id="meetingModalTitle">Встреча</h2>
      <button class="modal-close" onclick="closeMeetingModal()" aria-label="Закрыть">&times;</button>
    </div>
    <div class="modal-body">
      <div id="meetingFormError" class="form-error" style="display:none;"></div>
      <form id="meetingForm" onsubmit="return false;">

        <div class="form-group">
          <label for="meeting_title">Название <span class="required">*</span></label>
          <input type="text" id="meeting_title" name="title" placeholder="Название встречи" required />
        </div>

        <div class="form-group">
          <label for="meeting_description">Описание</label>
          <textarea id="meeting_description" name="description" rows="3" placeholder="Описание встречи"></textarea>
        </div>

        <div class="form-group">
          <label for="meeting_date">Дата <span class="required">*</span></label>
          <input type="date" id="meeting_date" name="date" required />
        </div>

        <div class="form-row">
          <div class="form-group">
            <label for="meeting_startTime">Начало</label>
            <input type="time" id="meeting_startTime" name="startTime" />
          </div>
          <div class="form-group">
            <label for="meeting_endTime">Конец</label>
            <input type="time" id="meeting_endTime" name="endTime" />
          </div>
        </div>

        <div class="form-group">
          <label for="meeting_location">Место / ссылка</label>
          <input type="text" id="meeting_location" name="location" placeholder="Адрес или ссылка на конференцию" />
        </div>

        <div class="form-group">
          <label>Участники</label>
          <div id="meetingParticipantsContainer" class="participants-container">
            <span class="participants-empty">Нет доступных контактов.</span>
          </div>
        </div>

        <div class="form-group">
          <label for="meeting_status">Статус</label>
          <select id="meeting_status" name="status">
            <option value="confirmed">Подтверждена</option>
            <option value="tentative">Предварительная</option>
            <option value="cancelled">Отменена</option>
          </select>
        </div>

        <div class="form-group">
          <label for="meeting_recurrence">Повторение</label>
          <select id="meeting_recurrence" name="recurrence" onchange="_toggleRecurrenceEndDate()">
            <option value="none">Не повторять</option>
            <option value="daily">Ежедневно</option>
            <option value="weekly">Еженедельно</option>
            <option value="monthly">Ежемесячно</option>
          </select>
        </div>

        <div class="form-group" id="recurrenceEndDateRow" style="display:none;">
          <label for="meeting_recurrenceEndDate">Дата окончания повторений <span class="required">*</span></label>
          <input type="date" id="meeting_recurrenceEndDate" name="recurrenceEndDate" />
        </div>

        <div class="form-group">
          <label for="meeting_reminder">Напоминание (минут до начала)</label>
          <input type="number" id="meeting_reminder" name="reminder" min="0" value="15" />
        </div>

      </form>
    </div>
    <div class="modal-footer">
      <button class="btn btn-secondary" onclick="closeMeetingModal()">Отмена</button>
      <button class="btn btn-primary"   onclick="saveMeeting()">Сохранить</button>
    </div>
  </div>
</div>
  `.trim();
}

// ─────────────────────────────────────────────
// Инициализация модального окна в DOM
// ─────────────────────────────────────────────

/**
 * Вставляет модальное окно встречи в document.body, если его ещё нет.
 */
function initMeetingModal() {
  if (!document.getElementById('meetingModal')) {
    const wrapper = document.createElement('div');
    wrapper.innerHTML = getMeetingModalHTML();
    document.body.appendChild(wrapper.firstChild);
  }
}

// ─────────────────────────────────────────────
// Вспомогательные утилиты
// ─────────────────────────────────────────────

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

/**
 * Возвращает CSS-класс для бейджа статуса.
 * @param {string} status
 * @returns {string}
 */
function _statusClass(status) {
  const map = { confirmed: 'badge-success', tentative: 'badge-warning', cancelled: 'badge-danger' };
  return map[status] || 'badge-secondary';
}

/**
 * Возвращает читаемую метку статуса.
 * @param {string} status
 * @returns {string}
 */
function _statusLabel(status) {
  const map = { confirmed: 'Подтверждена', tentative: 'Предварительная', cancelled: 'Отменена' };
  return map[status] || status || '—';
}

/**
 * Возвращает HTML-ссылку для поля location:
 * если значение начинается с http/https — делает кликабельную ссылку,
 * иначе — простой текст.
 * @param {string} location
 * @returns {string}
 */
function _locationLink(location) {
  if (/^https?:\/\//i.test(location)) {
    return `<a href="${_escHtml(location)}" target="_blank" rel="noopener noreferrer">${_escHtml(location)}</a>`;
  }
  return _escHtml(location);
}

/**
 * Минимальный iCal-экспорт одной встречи (резервный, если export.js не подключён).
 * @param {Object} meeting
 */
function _exportMeetingIcalFallback(meeting) {
  const pad = n => String(n).padStart(2, '0');
  const toIcalDate = (dateStr, timeStr) => {
    const d = new Date(`${dateStr}T${timeStr || '00:00'}:00`);
    return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T` +
           `${pad(d.getHours())}${pad(d.getMinutes())}00`;
  };

  const dtstart = toIcalDate(meeting.date, meeting.startTime);
  const dtend   = toIcalDate(meeting.date, meeting.endTime || meeting.startTime || '01:00');
  const uid     = meeting.id + '@meetingplanner';

  const ical = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//MeetingPlanner//RU',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTART:${dtstart}`,
    `DTEND:${dtend}`,
    `SUMMARY:${(meeting.title || '').replace(/\n/g, '\\n')}`,
    `DESCRIPTION:${(meeting.description || '').replace(/\n/g, '\\n')}`,
    `LOCATION:${(meeting.location || '').replace(/\n/g, '\\n')}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  const blob = new Blob([ical], { type: 'text/calendar;charset=utf-8' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href     = url;
  a.download = `meeting_${meeting.id}.ics`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ─────────────────────────────────────────────
// Экспорт через window
// ─────────────────────────────────────────────
window.openMeetingModal          = openMeetingModal;
window.closeMeetingModal         = closeMeetingModal;
window.saveMeeting               = saveMeeting;
window.deleteMeetingUI           = deleteMeetingUI;
window.renderMeetingsList        = renderMeetingsList;
window.loadParticipantsFromContacts = loadParticipantsFromContacts;
window.getMeetingModalHTML       = getMeetingModalHTML;
window.initMeetingModal          = initMeetingModal;
window._toggleRecurrenceEndDate  = _toggleRecurrenceEndDate;
