/* eslint-disable no-undef */
importScripts('https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging-compat.js');

const firebaseConfig = {
  apiKey: 'AIzaSyAbm8V8f2GLTn1SX0HHym883SnFieODwOg',
  authDomain: 'index-5a2b0.firebaseapp.com',
  projectId: 'index-5a2b0',
  storageBucket: 'index-5a2b0.firebasestorage.app',
  messagingSenderId: '662167080924',
  appId: '1:662167080924:web:e9579054f41bc9389ac919',
  measurementId: 'G-XX67QC4LYE'
};

try {
  firebase.initializeApp(firebaseConfig);
  const messaging = firebase.messaging();

  messaging.onBackgroundMessage((payload) => {
    const title = payload.notification?.title || 'Index ER Clinical Alert';
    const options = {
      body: payload.notification?.body || 'Check patient status immediately.',
      icon: '/hospital-logo.jpg',
      badge: '/hospital-logo.jpg',
      data: payload.data || {}
    };
    self.registration.showNotification(title, options);
  });
} catch (err) {
  console.warn('[FCM SW] Deferred init:', err);
}

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const patientId = event.notification?.data?.patientId;
  const targetUrl = patientId ? `/patients/${patientId}` : '/';

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if ('focus' in client) {
          client.navigate(targetUrl);
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(targetUrl);
      }
    })
  );
});
