/* ============================================================
   calendar.js — Рендер видов календаря (месяц / неделя / день)
   ============================================================ */

'use strict';

/* ── Константы ────────────────────────────────────────────── */
const MONTH_NAMES = [
  'январь', 'февраль', 'март', 'апрель', 'май', 'июнь',
  'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'
];

const MONTH_NAMES_GEN = [
  'января', 'февраля', 'марта', 'апреля', 'мая', 'июня',
  'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'
];

const WEEKDAY_SHORT = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

const STATUS_COLORS = {
  confirmed:   '#42a5f5',
  pending:     '#ffb300',
  cancelled:   '#ef5350',
  rescheduled: '#ab47bc'
};

const STATUS_BG = {
  confirmed:   'rgba(66,165,245,0.15)',
  pending:     'rgba(255,179,0,0.15)',
  cancelled:   'rgba(239,83,80,0.13)',
  rescheduled: 'rgba(171,71,188,0.15)'
};

/* ── Вспомогательные функции ──────────────────────────────── */

/**
 * Форматирует дату как «15 января 2025».
 * @param {Date} date
 * @returns {string}
 */
function formatDate(date) {
  if (!(date instanceof Date) || isNaN(date)) return '';
  return `${date.getDate()} ${MONTH_NAMES_GEN[date.getMonth()]} ${date.getFullYear()}`;
}

/**
 * Форматирует строку времени «09:00» → «09:00».
 * Принимает «09:00», «9:0», «900» и т.п.
 * @param {string} timeString
 * @returns {string}
 */
function formatTime(timeString) {
  if (!timeString) return '';
  const str = String(timeString).trim();
  // Уже в виде HH:MM
  if (/^\d{1,2}:\d{2}$/.test(str)) {
    const [h, m] = str.split(':');
    return `${String(h).padStart(2, '0')}:${m}`;
  }
  // Числовой формат HHMM
  if (/^\d{3,4}$/.test(str)) {
    const padded = str.padStart(4, '0');
    return `${padded.slice(0, 2)}:${padded.slice(2)}`;
  }
  return str;
}

/**
 * Возвращает массив из 7 дат недели (пн–вс), содержащей date.
 * @param {Date} date
 * @returns {Date[]}
 */
function getWeekDays(date) {
  const d = new Date(date);
  // В JS: 0=вс, 1=пн … нужен пн как первый день
  const dow = (d.getDay() + 6) % 7; // 0=пн, 6=вс
  d.setDate(d.getDate() - dow);
  return Array.from({ length: 7 }, (_, i) => {
    const day = new Date(d);
    day.setDate(d.getDate() + i);
    return day;
  });
}

/**
 * Возвращает строку даты в формате «YYYY-MM-DD».
 * @param {Date} date
 * @returns {string}
 */
function toDateString(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Фильтрует встречи по дате.
 * @param {Object[]} meetings  — массив объектов встреч
 * @param {string}   dateString — «YYYY-MM-DD»
 * @returns {Object[]}
 */
function getMeetingsForDate(meetings, dateString) {
  if (!Array.isArray(meetings)) return [];
  return meetings.filter(m => {
    // Поддерживаем поля date, startDate, start
    const d = m.date || m.startDate || (m.start && m.start.substring(0, 10)) || '';
    return d === dateString;
  });
}

/* ── Общий SVG-конструктор для кнопок навигации ───────────── */
function chevronSvg(direction) {
  const path = direction === 'left'
    ? 'M15 18l-6-6 6-6'
    : 'M9 18l6-6-6-6';
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
    stroke-linecap="round" stroke-linejoin="round" width="15" height="15">
    <polyline points="${direction === 'left' ? '15 18 9 12 15 6' : '9 18 15 12 9 6'}"/>
  </svg>`;
}

/** Создаёт кнопку навигации (назад/вперёд). */
function navBtn(direction, onClick) {
  const btn = document.createElement('button');
  btn.className = 'calendar-nav-btn';
  btn.setAttribute('aria-label', direction === 'left' ? 'Назад' : 'Вперёд');
  btn.innerHTML = chevronSvg(direction);
  btn.addEventListener('click', onClick);
  return btn;
}

/* ── Месячный вид ─────────────────────────────────────────── */

/**
 * Рендерит сетку месяца.
 * @param {number}   year
 * @param {number}   month      — 0-based
 * @param {Object[]} meetings
 * @param {HTMLElement} container
 */
function renderMonthView(year, month, meetings, container) {
  container.innerHTML = '';

  /* ── Тулбар ── */
  const toolbar = document.createElement('div');
  toolbar.className = 'calendar-toolbar';

  const navLeft = document.createElement('div');
  navLeft.className = 'calendar-nav';

  let currentYear = year;
  let currentMonth = month;

  const periodLabel = document.createElement('span');
  periodLabel.className = 'calendar-period';

  function updateLabel() {
    const y = currentYear;
    const m = currentMonth;
    const name = MONTH_NAMES[m];
    periodLabel.textContent = `${name.charAt(0).toUpperCase() + name.slice(1)} ${y}`;
  }

  function rerender() {
    renderMonthView(currentYear, currentMonth, meetings, container);
  }

  navLeft.appendChild(navBtn('left', () => {
    currentMonth--;
    if (currentMonth < 0) { currentMonth = 11; currentYear--; }
    rerender();
  }));
  navLeft.appendChild(periodLabel);
  navLeft.appendChild(navBtn('right', () => {
    currentMonth++;
    if (currentMonth > 11) { currentMonth = 0; currentYear++; }
    rerender();
  }));

  updateLabel();

  /* Переключатель видов (если app.js использует window.switchView) */
  const viewSwitcher = document.createElement('div');
  viewSwitcher.className = 'view-switcher';
  ['Месяц', 'Неделя', 'День'].forEach((label, idx) => {
    const vBtn = document.createElement('button');
    vBtn.className = 'view-btn' + (idx === 0 ? ' active' : '');
    vBtn.textContent = label;
    vBtn.addEventListener('click', () => {
      if (typeof window.switchCalendarView === 'function') {
        window.switchCalendarView(['month', 'week', 'day'][idx]);
      }
    });
    viewSwitcher.appendChild(vBtn);
  });

  toolbar.appendChild(navLeft);
  toolbar.appendChild(viewSwitcher);
  container.appendChild(toolbar);

  /* ── Оболочка сетки ── */
  const gridWrap = document.createElement('div');
  gridWrap.className = 'calendar-grid-wrap';

  /* Строка дней недели */
  const weekdaysRow = document.createElement('div');
  weekdaysRow.className = 'calendar-weekdays';
  WEEKDAY_SHORT.forEach(wd => {
    const cell = document.createElement('div');
    cell.className = 'calendar-weekday';
    cell.textContent = wd;
    weekdaysRow.appendChild(cell);
  });
  gridWrap.appendChild(weekdaysRow);

  /* Сетка дней */
  const grid = document.createElement('div');
  grid.className = 'calendar-grid';

  const today = new Date();
  const todayStr = toDateString(today);

  // Первый день месяца (какой день недели)
  const firstDay = new Date(year, month, 1);
  const firstDow = (firstDay.getDay() + 6) % 7; // 0=пн

  // Последний день месяца
  const lastDay = new Date(year, month + 1, 0);
  const totalDays = lastDay.getDate();

  // Всего ячеек = 42 (6 строк × 7)
  const TOTAL_CELLS = 42;

  for (let i = 0; i < TOTAL_CELLS; i++) {
    const dayOffset = i - firstDow; // может быть отрицательным или > totalDays
    const cellDate = new Date(year, month, 1 + dayOffset);
    const isCurrentMonth = cellDate.getMonth() === month && cellDate.getFullYear() === year;
    const dateStr = toDateString(cellDate);
    const dayMeetings = getMeetingsForDate(meetings, dateStr);

    const cell = document.createElement('div');
    cell.className = 'calendar-day';
    if (!isCurrentMonth) cell.classList.add('other-month');
    if (dateStr === todayStr) cell.classList.add('today');
    if (dayMeetings.length > 0) cell.classList.add('has-events');

    // Число дня
    const numEl = document.createElement('div');
    numEl.className = 'day-number';
    numEl.textContent = cellDate.getDate();
    cell.appendChild(numEl);

    // События
    const eventsEl = document.createElement('div');
    eventsEl.className = 'day-events';

    const MAX_CHIPS = 3;
    const visible = dayMeetings.slice(0, MAX_CHIPS);
    const hidden = dayMeetings.length - MAX_CHIPS;

    visible.forEach(meeting => {
      const chip = document.createElement('div');
      chip.className = 'day-event-chip';
      chip.textContent = meeting.title || '(без названия)';

      const color = STATUS_COLORS[meeting.status] || STATUS_COLORS.confirmed;
      const bg    = STATUS_BG[meeting.status]    || STATUS_BG.confirmed;
      chip.style.background = bg;
      chip.style.color = color;
      if (meeting.status === 'cancelled') chip.style.textDecoration = 'line-through';

      chip.addEventListener('click', e => {
        e.stopPropagation();
        if (typeof window.openMeetingModal === 'function') {
          window.openMeetingModal(meeting);
        }
      });

      eventsEl.appendChild(chip);
    });

    if (hidden > 0) {
      const more = document.createElement('div');
      more.className = 'day-more';
      more.textContent = `+${hidden} ещё`;
      more.addEventListener('click', e => {
        e.stopPropagation();
        if (typeof window.switchCalendarView === 'function') {
          window.switchCalendarView('day', cellDate);
        }
      });
      eventsEl.appendChild(more);
    }

    cell.appendChild(eventsEl);

    // Клик по дню — переключить в дневной вид
    cell.addEventListener('click', () => {
      if (typeof window.switchCalendarView === 'function') {
        window.switchCalendarView('day', cellDate);
      }
    });

    grid.appendChild(cell);
  }

  gridWrap.appendChild(grid);
  container.appendChild(gridWrap);
}

/* ── Недельный вид ────────────────────────────────────────── */

/**
 * Рендерит недельный вид.
 * @param {Date}     date       — любой день нужной недели
 * @param {Object[]} meetings
 * @param {HTMLElement} container
 */
function renderWeekView(date, meetings, container) {
  container.innerHTML = '';

  let currentDate = new Date(date);

  function rerender() {
    renderWeekView(currentDate, meetings, container);
  }

  /* ── Тулбар ── */
  const toolbar = document.createElement('div');
  toolbar.className = 'calendar-toolbar';

  const navLeft = document.createElement('div');
  navLeft.className = 'calendar-nav';

  const periodLabel = document.createElement('span');
  periodLabel.className = 'calendar-period';

  function updateLabel() {
    const days = getWeekDays(currentDate);
    const first = days[0];
    const last  = days[6];
    if (first.getMonth() === last.getMonth()) {
      periodLabel.textContent =
        `${first.getDate()}–${last.getDate()} ${MONTH_NAMES_GEN[first.getMonth()]} ${first.getFullYear()}`;
    } else {
      periodLabel.textContent =
        `${first.getDate()} ${MONTH_NAMES_GEN[first.getMonth()]} – ` +
        `${last.getDate()} ${MONTH_NAMES_GEN[last.getMonth()]} ${last.getFullYear()}`;
    }
  }

  navLeft.appendChild(navBtn('left', () => {
    currentDate = new Date(currentDate);
    currentDate.setDate(currentDate.getDate() - 7);
    rerender();
  }));
  navLeft.appendChild(periodLabel);
  navLeft.appendChild(navBtn('right', () => {
    currentDate = new Date(currentDate);
    currentDate.setDate(currentDate.getDate() + 7);
    rerender();
  }));

  updateLabel();

  const viewSwitcher = document.createElement('div');
  viewSwitcher.className = 'view-switcher';
  ['Месяц', 'Неделя', 'День'].forEach((label, idx) => {
    const vBtn = document.createElement('button');
    vBtn.className = 'view-btn' + (idx === 1 ? ' active' : '');
    vBtn.textContent = label;
    vBtn.addEventListener('click', () => {
      if (typeof window.switchCalendarView === 'function') {
        window.switchCalendarView(['month', 'week', 'day'][idx], currentDate);
      }
    });
    viewSwitcher.appendChild(vBtn);
  });

  toolbar.appendChild(navLeft);
  toolbar.appendChild(viewSwitcher);
  container.appendChild(toolbar);

  /* ── Вид недели ── */
  const weekView = document.createElement('div');
  weekView.className = 'week-view';

  const weekDays = getWeekDays(currentDate);
  const today    = new Date();
  const todayStr = toDateString(today);

  // Шапка: пустая ячейка + 7 дней
  const header = document.createElement('div');
  header.className = 'week-header';

  const emptyCorner = document.createElement('div');
  emptyCorner.className = 'week-header-cell';
  header.appendChild(emptyCorner);

  weekDays.forEach(day => {
    const cell = document.createElement('div');
    cell.className = 'week-header-cell';
    if (toDateString(day) === todayStr) cell.classList.add('today');

    const dayNum = document.createElement('div');
    dayNum.className = 'wh-day';
    dayNum.textContent = day.getDate();

    const dayName = document.createElement('div');
    dayName.textContent = WEEKDAY_SHORT[(day.getDay() + 6) % 7];

    cell.appendChild(dayNum);
    cell.appendChild(dayName);
    header.appendChild(cell);
  });

  weekView.appendChild(header);

  // Тело: временная ось + колонки дней
  const body = document.createElement('div');
  body.className = 'week-body';

  // Временная колонка
  const timeCol = document.createElement('div');
  timeCol.className = 'week-time-col';
  for (let h = 0; h < 24; h++) {
    const slot = document.createElement('div');
    slot.className = 'week-time-slot';
    slot.textContent = `${String(h).padStart(2, '0')}:00`;
    timeCol.appendChild(slot);
  }
  body.appendChild(timeCol);

  // Колонки дней
  weekDays.forEach(day => {
    const dateStr   = toDateString(day);
    const dayMeetings = getMeetingsForDate(meetings, dateStr);

    const col = document.createElement('div');
    col.className = 'week-day-col';
    if (dateStr === todayStr) col.classList.add('today');

    // 24 слота по 48px = 1152px высота
    for (let h = 0; h < 24; h++) {
      const slot = document.createElement('div');
      slot.className = 'week-slot';
      col.appendChild(slot);
    }

    // Позиционируем встречи поверх слотов
    dayMeetings.forEach(meeting => {
      const block = _buildTimeBlock(meeting, 48);
      if (block) col.appendChild(block);
    });

    body.appendChild(col);
  });

  weekView.appendChild(body);
  container.appendChild(weekView);
}

/* ── Дневной вид ──────────────────────────────────────────── */

/**
 * Рендерит дневной вид.
 * @param {Date}     date
 * @param {Object[]} meetings
 * @param {HTMLElement} container
 */
function renderDayView(date, meetings, container) {
  container.innerHTML = '';

  let currentDate = new Date(date);

  function rerender() {
    renderDayView(currentDate, meetings, container);
  }

  /* ── Тулбар ── */
  const toolbar = document.createElement('div');
  toolbar.className = 'calendar-toolbar';

  const navLeft = document.createElement('div');
  navLeft.className = 'calendar-nav';

  const periodLabel = document.createElement('span');
  periodLabel.className = 'calendar-period';

  function updateLabel() {
    periodLabel.textContent = formatDate(currentDate);
  }

  navLeft.appendChild(navBtn('left', () => {
    currentDate = new Date(currentDate);
    currentDate.setDate(currentDate.getDate() - 1);
    rerender();
  }));
  navLeft.appendChild(periodLabel);
  navLeft.appendChild(navBtn('right', () => {
    currentDate = new Date(currentDate);
    currentDate.setDate(currentDate.getDate() + 1);
    rerender();
  }));

  updateLabel();

  const viewSwitcher = document.createElement('div');
  viewSwitcher.className = 'view-switcher';
  ['Месяц', 'Неделя', 'День'].forEach((label, idx) => {
    const vBtn = document.createElement('button');
    vBtn.className = 'view-btn' + (idx === 2 ? ' active' : '');
    vBtn.textContent = label;
    vBtn.addEventListener('click', () => {
      if (typeof window.switchCalendarView === 'function') {
        window.switchCalendarView(['month', 'week', 'day'][idx], currentDate);
      }
    });
    viewSwitcher.appendChild(vBtn);
  });

  toolbar.appendChild(navLeft);
  toolbar.appendChild(viewSwitcher);
  container.appendChild(toolbar);

  /* ── Дневной вид ── */
  const dayView = document.createElement('div');
  dayView.className = 'day-view';

  const dayHeader = document.createElement('div');
  dayHeader.className = 'day-view-header';
  dayHeader.textContent = formatDate(currentDate);
  dayView.appendChild(dayHeader);

  // Временная сетка
  const dayBody = document.createElement('div');
  dayBody.style.position = 'relative';
  dayBody.style.overflowY = 'auto';
  dayBody.style.maxHeight = '600px';

  // Контейнер с временной осью
  const timeGrid = document.createElement('div');
  timeGrid.style.display = 'grid';
  timeGrid.style.gridTemplateColumns = '60px 1fr';
  timeGrid.style.minHeight = `${24 * 60}px`; // 1 пиксель = 1 минута

  const timeAxis = document.createElement('div');
  const eventArea = document.createElement('div');
  eventArea.style.position = 'relative';
  eventArea.style.borderLeft = '1px solid var(--border)';

  for (let h = 0; h < 24; h++) {
    // Временная метка
    const label = document.createElement('div');
    label.style.height = '60px';
    label.style.borderBottom = '1px solid var(--border)';
    label.style.display = 'flex';
    label.style.alignItems = 'flex-start';
    label.style.justifyContent = 'flex-end';
    label.style.padding = '2px 8px 0 0';
    label.style.fontSize = '0.7rem';
    label.style.color = 'var(--text-muted)';
    label.textContent = `${String(h).padStart(2, '0')}:00`;
    timeAxis.appendChild(label);

    // Слот в области событий
    const slot = document.createElement('div');
    slot.style.height = '60px';
    slot.style.borderBottom = '1px solid rgba(224,224,224,0.5)';
    slot.style.transition = 'background 0.15s';
    slot.style.cursor = 'pointer';
    slot.addEventListener('mouseenter', () => { slot.style.background = 'rgba(66,165,245,0.07)'; });
    slot.addEventListener('mouseleave', () => { slot.style.background = ''; });
    eventArea.appendChild(slot);
  }

  // Встречи — абсолютно позиционированные блоки (1px = 1 минута)
  const dateStr     = toDateString(currentDate);
  const dayMeetings = getMeetingsForDate(meetings, dateStr);

  dayMeetings.forEach(meeting => {
    const block = _buildTimeBlock(meeting, 1, true);
    if (block) eventArea.appendChild(block);
  });

  timeGrid.appendChild(timeAxis);
  timeGrid.appendChild(eventArea);
  dayBody.appendChild(timeGrid);
  dayView.appendChild(dayBody);
  container.appendChild(dayView);
}

/* ── Внутренний хелпер: блок встречи на временной оси ────── */

/**
 * Строит абсолютно позиционированный блок встречи.
 * @param {Object}  meeting
 * @param {number}  pxPerMinute — пикселей на минуту (48/60 для недели, 1 для дня)
 * @param {boolean} fullWidth
 * @returns {HTMLElement|null}
 */
function _buildTimeBlock(meeting, pxPerMinute, fullWidth) {
  const timeStr = meeting.time || meeting.startTime || (meeting.start && meeting.start.substring(11, 16)) || '';
  if (!timeStr) return null;

  const [hStr, mStr] = formatTime(timeStr).split(':');
  const startMinutes = parseInt(hStr, 10) * 60 + parseInt(mStr, 10);
  if (isNaN(startMinutes)) return null;

  const duration = meeting.duration || 60; // минут
  const top  = startMinutes * pxPerMinute;
  const height = Math.max(duration * pxPerMinute, fullWidth ? 20 : 14);

  const block = document.createElement('div');
  block.style.position = 'absolute';
  block.style.top = `${top}px`;
  block.style.left = '4px';
  block.style.right = '4px';
  block.style.height = `${height}px`;
  block.style.borderRadius = '4px';
  block.style.padding = fullWidth ? '4px 8px' : '2px 4px';
  block.style.overflow = 'hidden';
  block.style.cursor = 'pointer';
  block.style.zIndex = '2';
  block.style.boxSizing = 'border-box';

  const color = STATUS_COLORS[meeting.status] || STATUS_COLORS.confirmed;
  const bg    = STATUS_BG[meeting.status]    || STATUS_BG.confirmed;
  block.style.background = bg;
  block.style.borderLeft = `3px solid ${color}`;

  const title = document.createElement('div');
  title.style.fontSize   = fullWidth ? '0.82rem' : '0.7rem';
  title.style.fontWeight = '600';
  title.style.color      = color;
  title.style.whiteSpace = 'nowrap';
  title.style.overflow   = 'hidden';
  title.style.textOverflow = 'ellipsis';
  title.textContent = meeting.title || '(без названия)';

  block.appendChild(title);

  if (fullWidth && height >= 36) {
    const timeLine = document.createElement('div');
    timeLine.style.fontSize = '0.72rem';
    timeLine.style.color    = 'var(--text-secondary)';
    timeLine.textContent    = formatTime(timeStr);
    block.appendChild(timeLine);
  }

  block.addEventListener('click', e => {
    e.stopPropagation();
    if (typeof window.openMeetingModal === 'function') {
      window.openMeetingModal(meeting);
    }
  });

  return block;
}

/* ── Экспорт через window ─────────────────────────────────── */
window.renderMonthView      = renderMonthView;
window.renderWeekView       = renderWeekView;
window.renderDayView        = renderDayView;
window.formatDate           = formatDate;
window.formatTime           = formatTime;
window.getWeekDays          = getWeekDays;
window.getMeetingsForDate   = getMeetingsForDate;
