// ============================================================
// FIRESTORE DATABASE OPERATIONS — db.js
// Зависит от: firebase-config.js (глобальные переменные db, firebase)
// ============================================================

// ─────────────────────────────────────────────
// ВСТРЕЧИ (коллекция `meetings`)
// ─────────────────────────────────────────────

/**
 * Возвращает все встречи пользователя, отсортированные по дате.
 * @param {string} userId
 * @returns {Promise<Array>}
 */
async function getMeetings(userId) {
  try {
    const snapshot = await db
      .collection('meetings')
      .where('userId', '==', userId)
      .get();
    const docs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    docs.sort((a, b) => (a.date || '').localeCompare(b.date || ''));
    return docs;
  } catch (err) {
    console.error('getMeetings error:', err);
    throw err;
  }
}

/**
 * Возвращает встречи пользователя в заданном диапазоне дат (ISO-строки).
 * @param {string} userId
 * @param {string} startDate  — ISO, например '2024-01-01'
 * @param {string} endDate    — ISO, например '2024-01-31'
 * @returns {Promise<Array>}
 */
async function getMeetingsByDateRange(userId, startDate, endDate) {
  try {
    const snapshot = await db
      .collection('meetings')
      .where('userId', '==', userId)
      .get();
    const docs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    return docs
      .filter(m => m.date >= startDate && m.date <= endDate)
      .sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  } catch (err) {
    console.error('getMeetingsByDateRange error:', err);
    throw err;
  }
}

/**
 * Добавляет одну встречу.
 * @param {string} userId
 * @param {Object} meetingData
 * @returns {Promise<string>} id нового документа
 */
async function addMeeting(userId, meetingData) {
  try {
    const now = new Date().toISOString();
    const docRef = await db.collection('meetings').add({
      userId,
      title: meetingData.title || '',
      description: meetingData.description || '',
      date: meetingData.date || '',
      startTime: meetingData.startTime || '',
      endTime: meetingData.endTime || '',
      location: meetingData.location || '',
      participants: meetingData.participants || [],
      status: meetingData.status || 'confirmed',
      recurrence: meetingData.recurrence || 'none',
      recurrenceEndDate: meetingData.recurrenceEndDate || '',
      reminder: meetingData.reminder !== undefined ? meetingData.reminder : 15,
      createdAt: now,
      updatedAt: now,
    });
    return docRef.id;
  } catch (err) {
    console.error('addMeeting error:', err);
    throw err;
  }
}

/**
 * Обновляет поля существующей встречи.
 * @param {string} meetingId
 * @param {Object} meetingData — только изменяемые поля
 * @returns {Promise<void>}
 */
async function updateMeeting(meetingId, meetingData) {
  try {
    await db.collection('meetings').doc(meetingId).update({
      ...meetingData,
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    console.error('updateMeeting error:', err);
    throw err;
  }
}

/**
 * Удаляет встречу.
 * @param {string} meetingId
 * @returns {Promise<void>}
 */
async function deleteMeeting(meetingId) {
  try {
    await db.collection('meetings').doc(meetingId).delete();
  } catch (err) {
    console.error('deleteMeeting error:', err);
    throw err;
  }
}

/**
 * Возвращает одну встречу по id.
 * @param {string} meetingId
 * @returns {Promise<Object|null>}
 */
async function getMeetingById(meetingId) {
  try {
    const doc = await db.collection('meetings').doc(meetingId).get();
    if (!doc.exists) return null;
    return { id: doc.id, ...doc.data() };
  } catch (err) {
    console.error('getMeetingById error:', err);
    throw err;
  }
}

/**
 * Создаёт серию повторяющихся встреч до даты окончания.
 * Поддерживаемые значения recurrence: 'daily', 'weekly', 'monthly'.
 * @param {string} userId
 * @param {Object} meetingData — должен содержать date, recurrence, recurrenceEndDate
 * @returns {Promise<string[]>} массив id созданных документов
 */
async function addRecurringMeetings(userId, meetingData) {
  try {
    const { recurrence, recurrenceEndDate } = meetingData;

    if (!recurrence || recurrence === 'none' || !recurrenceEndDate) {
      // Нет повторений — добавляем одну встречу
      const id = await addMeeting(userId, meetingData);
      return [id];
    }

    const ids = [];
    let current = new Date(meetingData.date);
    const endDate = new Date(recurrenceEndDate);

    // Генерируем все вхождения включительно с конечной датой
    while (current <= endDate) {
      const isoDate = current.toISOString().slice(0, 10);
      const id = await addMeeting(userId, { ...meetingData, date: isoDate });
      ids.push(id);

      // Сдвигаем дату
      if (recurrence === 'daily') {
        current.setDate(current.getDate() + 1);
      } else if (recurrence === 'weekly') {
        current.setDate(current.getDate() + 7);
      } else if (recurrence === 'monthly') {
        current.setMonth(current.getMonth() + 1);
      } else {
        break; // неизвестный тип — выходим
      }
    }

    return ids;
  } catch (err) {
    console.error('addRecurringMeetings error:', err);
    throw err;
  }
}

// ─────────────────────────────────────────────
// КОНТАКТЫ (коллекция `contacts`)
// ─────────────────────────────────────────────

/**
 * Возвращает контакты пользователя, отсортированные по имени.
 * @param {string} userId
 * @returns {Promise<Array>}
 */
async function getContacts(userId) {
  try {
    const snapshot = await db
      .collection('contacts')
      .where('userId', '==', userId)
      .get();
    const docs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    docs.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
    return docs;
  } catch (err) {
    console.error('getContacts error:', err);
    throw err;
  }
}

/**
 * Добавляет контакт.
 * @param {string} userId
 * @param {Object} contactData — { name, email }
 * @returns {Promise<string>} id нового документа
 */
async function addContact(userId, contactData) {
  try {
    const docRef = await db.collection('contacts').add({
      userId,
      name: contactData.name || '',
      email: contactData.email || '',
      createdAt: new Date().toISOString(),
    });
    return docRef.id;
  } catch (err) {
    console.error('addContact error:', err);
    throw err;
  }
}

/**
 * Удаляет контакт.
 * @param {string} contactId
 * @returns {Promise<void>}
 */
async function deleteContact(contactId) {
  try {
    await db.collection('contacts').doc(contactId).delete();
  } catch (err) {
    console.error('deleteContact error:', err);
    throw err;
  }
}

// ─────────────────────────────────────────────
// Экспорт через window (браузерный глобальный контекст)
// ─────────────────────────────────────────────
window.getMeetings            = getMeetings;
window.getMeetingsByDateRange = getMeetingsByDateRange;
window.addMeeting             = addMeeting;
window.updateMeeting          = updateMeeting;
window.deleteMeeting          = deleteMeeting;
window.getMeetingById         = getMeetingById;
window.addRecurringMeetings   = addRecurringMeetings;

window.getContacts   = getContacts;
window.addContact    = addContact;
window.deleteContact = deleteContact;
