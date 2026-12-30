// export.js — экспорт iCal и PDF

/**
 * Форматирует дату и время в формат iCal: 20250115T090000
 * @param {string} dateString - дата в формате YYYY-MM-DD
 * @param {string} timeString - время в формате HH:MM
 * @returns {string}
 */
function formatICSDate(dateString, timeString) {
    if (!dateString) return '';
    const datePart = dateString.replace(/-/g, '');
    if (!timeString) return datePart;
    const timePart = timeString.replace(/:/g, '') + '00';
    return datePart + 'T' + timePart;
}

/**
 * Экранирует спецсимволы для iCal (RFC 5545)
 * @param {string} text
 * @returns {string}
 */
function escapeICSText(text) {
    if (!text) return '';
    return String(text)
        .replace(/\\/g, '\\\\')
        .replace(/;/g, '\\;')
        .replace(/,/g, '\\,')
        .replace(/\r\n|\r|\n/g, '\\n');
}

/**
 * Создаёт и скачивает .ics файл для одной встречи по стандарту iCalendar (RFC 5545)
 * @param {Object} meeting - объект встречи
 */
function exportMeetingToICS(meeting) {
    if (!meeting) {
        console.error('exportMeetingToICS: meeting is required');
        return;
    }

    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const dtstamp =
        now.getUTCFullYear() +
        pad(now.getUTCMonth() + 1) +
        pad(now.getUTCDate()) +
        'T' +
        pad(now.getUTCHours()) +
        pad(now.getUTCMinutes()) +
        pad(now.getUTCSeconds()) +
        'Z';

    const uid = (meeting.id || meeting.meetingId || Date.now()) + '@meetingplanner';
    const dtstart = formatICSDate(meeting.date, meeting.startTime);
    const dtend = formatICSDate(meeting.date, meeting.endTime);

    // Строки участников
    const attendeeLines = [];
    if (Array.isArray(meeting.attendees)) {
        meeting.attendees.forEach((attendee) => {
            if (attendee && attendee.email) {
                attendeeLines.push('ATTENDEE:mailto:' + attendee.email);
            } else if (typeof attendee === 'string' && attendee.includes('@')) {
                attendeeLines.push('ATTENDEE:mailto:' + attendee);
            }
        });
    }

    // Статус встречи
    const statusMap = {
        confirmed: 'CONFIRMED',
        tentative: 'TENTATIVE',
        cancelled: 'CANCELLED',
        отменена: 'CANCELLED',
        подтверждена: 'CONFIRMED',
        предварительно: 'TENTATIVE',
    };
    const rawStatus = meeting.status ? String(meeting.status).toLowerCase() : '';
    const icsStatus = statusMap[rawStatus] || 'CONFIRMED';

    const lines = [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//MeetingPlanner//RU',
        'BEGIN:VEVENT',
        'UID:' + uid,
        'DTSTAMP:' + dtstamp,
        'DTSTART:' + dtstart,
        'DTEND:' + dtend,
        'SUMMARY:' + escapeICSText(meeting.title),
        'DESCRIPTION:' + escapeICSText(meeting.description || ''),
        'LOCATION:' + escapeICSText(meeting.location || ''),
        ...attendeeLines,
        'STATUS:' + icsStatus,
        'END:VEVENT',
        'END:VCALENDAR',
    ];

    const icsContent = lines.join('\r\n');
    const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);

    const filename = (meeting.title || 'meeting').replace(/[^a-zA-Zа-яА-Я0-9_\- ]/g, '_') + '.ics';
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}

/**
 * Возвращает читаемую строку статуса на русском
 * @param {string} status
 * @returns {string}
 */
function getStatusLabel(status) {
    const labels = {
        confirmed: 'Подтверждена',
        CONFIRMED: 'Подтверждена',
        tentative: 'Предварительно',
        TENTATIVE: 'Предварительно',
        cancelled: 'Отменена',
        CANCELLED: 'Отменена',
    };
    return labels[status] || status || '—';
}

/**
 * Формирует printable HTML страницу со списком встреч за период
 * и вызывает window.print() / открывает окно печати
 * @param {Array} meetings - массив встреч
 * @param {string} startDate - начало периода YYYY-MM-DD
 * @param {string} endDate - конец периода YYYY-MM-DD
 */
function exportMeetingsToPDF(meetings, startDate, endDate) {
    if (!Array.isArray(meetings)) {
        console.error('exportMeetingsToPDF: meetings must be an array');
        return;
    }

    // Фильтрация по периоду
    const filtered = meetings.filter((m) => {
        if (!m.date) return false;
        if (startDate && m.date < startDate) return false;
        if (endDate && m.date > endDate) return false;
        return true;
    });

    // Сортировка по дате и времени
    filtered.sort((a, b) => {
        const da = (a.date || '') + (a.startTime || '');
        const db = (b.date || '') + (b.startTime || '');
        return da.localeCompare(db);
    });

    const formatDate = (d) => {
        if (!d) return '—';
        const parts = d.split('-');
        if (parts.length === 3) return parts[2] + '.' + parts[1] + '.' + parts[0];
        return d;
    };

    const formatAttendees = (attendees) => {
        if (!Array.isArray(attendees) || attendees.length === 0) return '—';
        return attendees
            .map((a) => {
                if (typeof a === 'string') return a;
                if (a && a.name) return a.name + (a.email ? ' &lt;' + a.email + '&gt;' : '');
                if (a && a.email) return a.email;
                return '';
            })
            .filter(Boolean)
            .join(', ');
    };

    const rows = filtered
        .map(
            (m) => `
        <tr>
            <td>${formatDate(m.date)}</td>
            <td>${m.startTime || '—'}${m.endTime ? ' – ' + m.endTime : ''}</td>
            <td>${m.title || '—'}</td>
            <td>${m.location || '—'}</td>
            <td>${formatAttendees(m.attendees)}</td>
            <td class="status status-${(m.status || '').toLowerCase()}">${getStatusLabel(m.status)}</td>
        </tr>`
        )
        .join('');

    const html = `<!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="UTF-8">
<title>Встречи</title>
<style>
  body { font-family: Arial, sans-serif; font-size: 13px; margin: 20px; color: #222; }
  h1 { font-size: 18px; margin-bottom: 16px; }
  table { width: 100%; border-collapse: collapse; }
  th, td { border: 1px solid #bbb; padding: 6px 10px; text-align: left; vertical-align: top; }
  th { background: #f0f0f0; font-weight: bold; }
  tr:nth-child(even) { background: #fafafa; }
  .status-confirmed { color: #1a7a1a; }
  .status-tentative { color: #b07000; }
  .status-cancelled { color: #c00; text-decoration: line-through; }
  @media print {
    body { margin: 10mm; }
    button { display: none; }
  }
</style>
</head>
<body>
<h1>Встречи с ${formatDate(startDate)} по ${formatDate(endDate)}</h1>
${
    filtered.length === 0
        ? '<p>Встречи за указанный период не найдены.</p>'
        : `<table>
  <thead>
    <tr>
      <th>Дата</th>
      <th>Время</th>
      <th>Название</th>
      <th>Место</th>
      <th>Участники</th>
      <th>Статус</th>
    </tr>
  </thead>
  <tbody>${rows}</tbody>
</table>`
}
<br>
<button onclick="window.print()">Печать / Сохранить PDF</button>
</body>
</html>`;

    const printWindow = window.open('', '_blank');
    if (!printWindow) {
        console.error('exportMeetingsToPDF: не удалось открыть новое окно. Возможно, заблокировано браузером.');
        return;
    }
    printWindow.document.write(html);
    printWindow.document.close();
    printWindow.focus();
    // Небольшая задержка, чтобы стили успели применится перед печатью
    setTimeout(() => {
        printWindow.print();
    }, 500);
}

/**
 * Показывает модальную форму выбора периода для PDF-экспорта
 */
function openExportModal() {
    // Удаляем предыдущий модал, если существует
    const existingModal = document.getElementById('exportModal');
    if (existingModal) existingModal.remove();

    const today = new Date().toISOString().slice(0, 10);

    const modal = document.createElement('div');
    modal.id = 'exportModal';
    modal.style.cssText = [
        'position:fixed',
        'inset:0',
        'background:rgba(0,0,0,0.5)',
        'display:flex',
        'align-items:center',
        'justify-content:center',
        'z-index:10000',
    ].join(';');

    modal.innerHTML = `
        <div style="background:#fff;border-radius:8px;padding:28px 32px;min-width:320px;box-shadow:0 4px 24px rgba(0,0,0,0.18);">
            <h3 style="margin:0 0 20px;font-size:16px;">Экспорт встреч в PDF</h3>
            <div style="margin-bottom:14px;">
                <label style="display:block;margin-bottom:4px;font-size:13px;font-weight:600;">Дата начала</label>
                <input id="exportDateFrom" type="date" value="${today}"
                    style="width:100%;padding:7px 10px;border:1px solid #ccc;border-radius:5px;font-size:14px;box-sizing:border-box;">
            </div>
            <div style="margin-bottom:20px;">
                <label style="display:block;margin-bottom:4px;font-size:13px;font-weight:600;">Дата окончания</label>
                <input id="exportDateTo" type="date" value="${today}"
                    style="width:100%;padding:7px 10px;border:1px solid #ccc;border-radius:5px;font-size:14px;box-sizing:border-box;">
            </div>
            <div style="display:flex;gap:10px;justify-content:flex-end;">
                <button id="exportCancelBtn"
                    style="padding:8px 18px;border:1px solid #ccc;background:#f5f5f5;border-radius:5px;cursor:pointer;font-size:14px;">
                    Отмена
                </button>
                <button id="exportConfirmBtn"
                    style="padding:8px 18px;border:none;background:#2563eb;color:#fff;border-radius:5px;cursor:pointer;font-size:14px;">
                    Экспортировать
                </button>
            </div>
        </div>`;

    document.body.appendChild(modal);

    const closeModal = () => modal.remove();

    document.getElementById('exportCancelBtn').addEventListener('click', closeModal);

    // Закрытие по клику на фон
    modal.addEventListener('click', (e) => {
        if (e.target === modal) closeModal();
    });

    document.getElementById('exportConfirmBtn').addEventListener('click', () => {
        const dateFrom = document.getElementById('exportDateFrom').value;
        const dateTo = document.getElementById('exportDateTo').value;

        if (!dateFrom || !dateTo) {
            alert('Пожалуйста, укажите обе даты.');
            return;
        }
        if (dateFrom > dateTo) {
            alert('Дата начала не может быть позже даты окончания.');
            return;
        }

        // Получаем встречи из глобального состояния приложения
        let meetings = [];
        if (typeof window.appMeetings !== 'undefined') {
            meetings = window.appMeetings;
        } else if (typeof window.meetings !== 'undefined') {
            meetings = window.meetings;
        } else {
            console.warn('openExportModal: глобальный массив встреч не найден (window.appMeetings / window.meetings)');
        }

        closeModal();
        exportMeetingsToPDF(meetings, dateFrom, dateTo);
    });
}

// Экспорт через window
window.formatICSDate = formatICSDate;
window.escapeICSText = escapeICSText;
window.exportMeetingToICS = exportMeetingToICS;
window.exportMeetingsToPDF = exportMeetingsToPDF;
window.openExportModal = openExportModal;
