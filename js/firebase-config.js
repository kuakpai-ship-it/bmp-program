// ============================================================
// FIREBASE CONFIGURATION — firebase-config.js
// ============================================================
// КАК ПОЛУЧИТЬ РЕАЛЬНЫЕ КЛЮЧИ FIREBASE:
// 1. Перейдите на https://console.firebase.google.com/
// 2. Создайте новый проект (или откройте существующий)
// 3. Нажмите на иконку </> (Web) для добавления веб-приложения
// 4. Введите название приложения и нажмите «Зарегистрировать приложение»
// 5. Скопируйте объект firebaseConfig из предложенного кода
// 6. Замените placeholder-значения ниже на реальные
//
// ВКЛЮЧЕНИЕ FIRESTORE:
// 1. В консоли Firebase перейдите в Build → Firestore Database
// 2. Нажмите «Create database», выберите режим (начните с test mode)
// 3. Выберите регион и нажмите «Enable»
//
// ВКЛЮЧЕНИЕ AUTHENTICATION:
// 1. В консоли Firebase перейдите в Build → Authentication
// 2. Нажмите «Get started»
// 3. Во вкладке Sign-in method включите «Email/Password»
// ============================================================

const firebaseConfig = {
  apiKey: "AIzaSyAjXZIOhqaRQD0wGBCVoKhC2TvC5Cco8RQ",
  authDomain: "bmp-program.firebaseapp.com",
  projectId: "bmp-program",
  storageBucket: "bmp-program.firebasestorage.app",
  messagingSenderId: "626424057895",
  appId: "1:626424057895:web:ec165f62fb5cd13c57fe02",
  measurementId: "G-RVT6T8JY9N"
};

// Инициализация Firebase
firebase.initializeApp(firebaseConfig);

// Экспорт сервисов для использования в других модулях
const auth = firebase.auth();
const db = firebase.firestore();

// Настройка Firestore: включаем persistence для офлайн-поддержки
db.enablePersistence().catch((err) => {
  if (err.code === 'failed-precondition') {
    console.warn('Firestore persistence недоступна: несколько вкладок открыто одновременно');
  } else if (err.code === 'unimplemented') {
    console.warn('Firestore persistence не поддерживается этим браузером');
  }
});
