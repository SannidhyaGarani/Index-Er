import { getMessaging, getToken, onMessage, isSupported, Messaging } from 'firebase/messaging';
import { doc, updateDoc, arrayUnion } from 'firebase/firestore';
import { app, db } from './config';

let messagingInstance: Messaging | null = null;

export const initMessagingAndRegisterToken = async (uid: string): Promise<string | null> => {
  if (typeof window === 'undefined' || !('Notification' in window)) return null;
  const supported = await isSupported();
  if (!supported) return null;

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return null;

  let swRegistration: ServiceWorkerRegistration | undefined;
  if ('serviceWorker' in navigator) {
    swRegistration = await navigator.serviceWorker.register('/firebase-messaging-sw.js');
  }

  if (!messagingInstance) {
    messagingInstance = getMessaging(app);
  }

  const vapidKey = import.meta.env.VITE_FIREBASE_VAPID_KEY;
  if (!vapidKey) {
    console.warn('[FCM] VITE_FIREBASE_VAPID_KEY is not set; skipping Web Push token registration.');
    return null;
  }

  const token = await getToken(messagingInstance, {
    vapidKey,
    serviceWorkerRegistration: swRegistration
  });

  if (token && uid) {
    await updateDoc(doc(db, 'users', uid), {
      fcmTokens: arrayUnion(token)
    });
  }

  return token || null;
};

export const subscribeForegroundMessages = async (
  handler: (payload: { title?: string; body?: string; data?: Record<string, string> }) => void
) => {
  const supported = await isSupported();
  if (!supported) return () => {};
  if (!messagingInstance) {
    messagingInstance = getMessaging(app);
  }
  return onMessage(messagingInstance, (payload) => {
    handler({
      title: payload.notification?.title,
      body: payload.notification?.body,
      data: payload.data
    });
  });
};
