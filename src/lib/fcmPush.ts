import { Capacitor } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';
import { LocalNotifications } from '@capacitor/local-notifications';
import { isNative } from '../utils/isNative';
import { updateUserSettings } from '../services/dbService';
import { useToastStore } from '../store/useToastStore';

let activeUserId: string | null = null;
let listenersAttached = false;

const SAFE_RELATIVE_URL_REGEX = /^\/[a-zA-Z0-9\-_/?.=&]*$/;

const mapPermission = (state: string): 'granted' | 'denied' | 'default' => {
  if (state === 'granted') return 'granted';
  if (state === 'denied') return 'denied';
  return 'default';
};

const attachPushListeners = () => {
  if (listenersAttached) return;
  listenersAttached = true;

  PushNotifications.addListener('registration', async (token) => {
    if (!activeUserId || !token?.value) return;
    try {
      await updateUserSettings(activeUserId, {
        fcm_token: token.value,
        fcm_platform: Capacitor.getPlatform(),
      });
    } catch (err) {
      console.warn('[FCM] Failed to save token:', err);
    }
  });

  PushNotifications.addListener('registrationError', (err) => {
    console.warn('[FCM] Registration error:', err);
  });

  PushNotifications.addListener('pushNotificationReceived', (notification) => {
    const title = notification.title || 'Vardiyo';
    const body = notification.body || '';
    const text = body ? `${title}: ${body}` : title;
    useToastStore.getState().addToast(text, 'info');
  });

  PushNotifications.addListener('pushNotificationActionPerformed', (action) => {
    const rawUrl = action.notification?.data?.url;
    if (typeof rawUrl === 'string' && SAFE_RELATIVE_URL_REGEX.test(rawUrl)) {
      window.history.pushState({}, '', rawUrl);
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  });
};

export const initNativePushNotifications = async (
  userId: string
): Promise<'granted' | 'denied' | 'default'> => {
  if (!isNative()) return 'default';

  activeUserId = userId;
  attachPushListeners();

  try {
    const perm = await PushNotifications.checkPermissions();
    const mapped = mapPermission(perm.receive);
    if (mapped === 'granted') {
      await PushNotifications.register();
    }
    return mapped;
  } catch (err) {
    console.warn('[FCM] initNativePushNotifications error:', err);
    return 'default';
  }
};

export const requestNativePushPermission = async (
  userId: string
): Promise<'granted' | 'denied' | 'default'> => {
  if (!isNative()) return 'default';

  activeUserId = userId;
  attachPushListeners();

  try {
    await LocalNotifications.requestPermissions().catch(() => null);
    const pushPerm = await PushNotifications.requestPermissions();
    const mapped = mapPermission(pushPerm.receive);
    if (mapped === 'granted') {
      await PushNotifications.register();
    }
    return mapped;
  } catch (err) {
    console.warn('[FCM] requestNativePushPermission error:', err);
    return 'denied';
  }
};
