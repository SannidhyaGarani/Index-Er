import {
  doc,
  onSnapshot,
  setDoc,
  serverTimestamp,
  collection,
  query,
  where,
  orderBy,
  limit,
  updateDoc
} from '../firebase/firestore';
import { db } from '../firebase/config';
import { AlertSettingsDoc, NotificationDoc } from '../types/hms';

export const DEFAULT_ALERT_SETTINGS: AlertSettingsDoc = {
  whatsappNumber: '+91 98260 12345',
  groupChat: 'Index-ER-Consultants-Indore',
  events: {
    newPatient: true,
    critical: true,
    deterioration: true,
    discharge: false,
    death: true,
    referral: true,
    mlc: true
  },
  quietHours: {
    enabled: false,
    start: '23:00',
    end: '06:00'
  }
};

export const subscribeAlertSettings = (
  uid: string,
  callback: (settings: AlertSettingsDoc) => void,
  onError?: (err: Error) => void
) => {
  if (!uid) return () => {};
  return onSnapshot(
    doc(db, 'alertSettings', uid),
    (snap) => {
      if (snap.exists()) {
        callback({ ...DEFAULT_ALERT_SETTINGS, ...(snap.data() as Partial<AlertSettingsDoc>) });
      } else {
        callback(DEFAULT_ALERT_SETTINGS);
      }
    },
    (err) => {
      if (onError) onError(err);
    }
  );
};

export const saveAlertSettings = async (uid: string, settings: AlertSettingsDoc) => {
  await setDoc(
    doc(db, 'alertSettings', uid),
    {
      ...settings,
      updatedAt: serverTimestamp()
    },
    { merge: true }
  );
};

export const subscribeUserNotifications = (
  uid: string,
  callback: (notifications: NotificationDoc[]) => void,
  onError?: (err: Error) => void
) => {
  if (!uid) {
    callback([]);
    return () => {};
  }
  const q = query(
    collection(db, 'notifications'),
    where('toUid', '==', uid),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = (
        snap.docs.map((d) => ({
          id: d.id,
          ...d.data()
        })) as NotificationDoc[]
      )
        .sort((a: any, b: any) => {
          const at = a.createdAt?.toMillis ? a.createdAt.toMillis() : 0;
          const bt = b.createdAt?.toMillis ? b.createdAt.toMillis() : 0;
          return bt - at;
        })
        .slice(0, 20);
      callback(list);
    },
    (err) => {
      if (onError) onError(err);
    }
  );
};

export const markNotificationAsRead = async (notificationId: string) => {
  await updateDoc(doc(db, 'notifications', notificationId), { read: true });
};
