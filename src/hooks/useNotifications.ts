import { useState, useEffect } from 'react';
import {
  subscribeUserNotifications,
  markNotificationAsRead
} from '../services/alertSettingsService';
import {
  initMessagingAndRegisterToken,
  subscribeForegroundMessages
} from '../firebase/messaging';
import { NotificationDoc } from '../types/hms';

export const useNotifications = (uid?: string | null, onToast?: (msg: string, type?: string, sub?: string) => void) => {
  const [notifications, setNotifications] = useState<NotificationDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [fcmEnabled, setFcmEnabled] = useState(false);

  useEffect(() => {
    if (!uid) {
      setNotifications([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const unsubNotifs = subscribeUserNotifications(
      uid,
      (list) => {
        setNotifications(list);
        setLoading(false);
      },
      () => setLoading(false)
    );

    let unsubFg = () => {};
    subscribeForegroundMessages((payload) => {
      if (onToast && payload.title) {
        onToast(payload.title, 'info', payload.body || undefined);
      }
    }).then((fn) => {
      unsubFg = fn;
    });

    if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
      initMessagingAndRegisterToken(uid)
        .then((tok) => setFcmEnabled(Boolean(tok)))
        .catch(() => {});
    }

    return () => {
      unsubNotifs();
      unsubFg();
    };
  }, [uid]);

  const enablePushNotifications = async () => {
    if (!uid) return null;
    const tok = await initMessagingAndRegisterToken(uid);
    setFcmEnabled(Boolean(tok));
    return tok;
  };

  const markRead = async (id: string) => {
    await markNotificationAsRead(id);
  };

  const unreadCount = notifications.filter((n) => !n.read).length;

  return {
    notifications,
    unreadCount,
    loading,
    fcmEnabled,
    enablePushNotifications,
    markRead
  };
};
