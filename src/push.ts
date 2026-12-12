import type { PushSub } from './model';
import { uid } from './model';

// Notifiche push: l'iPhone le riceve solo se l'app è aperta dalla schermata Home.

export const VAPID_PUBLIC = 'BLz-nKRB7gVG_B1NmGpa8yrO52ZsUw0YoeRwtCdGoL4pJ8JqIqVt14h3bbrasWGwSOCsEt25lsgZMbDsQTnLJEY';

export const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
export const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent);
export const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

const toKey = (b64: string) => {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
};

export function deviceName() {
  const ua = navigator.userAgent;
  if (/iphone/i.test(ua)) return 'iPhone';
  if (/ipad/i.test(ua)) return 'iPad';
  if (/mac/i.test(ua)) return 'Mac';
  if (/android/i.test(ua)) return 'Android';
  if (/windows/i.test(ua)) return 'Windows';
  return 'Dispositivo';
}

/** Chiede il permesso e iscrive questo dispositivo. Va chiamata da un tocco. */
export async function subscribePush(): Promise<PushSub> {
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw new Error('permesso');
  const reg = await navigator.serviceWorker.ready;
  const existing = await reg.pushManager.getSubscription();
  const sub = existing || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toKey(VAPID_PUBLIC) });
  const j = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
  return { id: uid(), endpoint: j.endpoint, keys: j.keys, device: deviceName(), at: new Date().toISOString() };
}

export async function currentEndpoint(): Promise<string | null> {
  try { const reg = await navigator.serviceWorker.getRegistration(); const s = await reg?.pushManager.getSubscription(); return s?.endpoint || null; } catch { return null; }
}

export async function unsubscribePush() {
  try { const reg = await navigator.serviceWorker.getRegistration(); const s = await reg?.pushManager.getSubscription(); await s?.unsubscribe(); } catch { /* niente */ }
}

/** Notifica immediata dal telefono stesso (per i budget, mentre usi l'app). */
export async function localNotify(title: string, body: string) {
  try {
    if (!('Notification' in window) || Notification.permission !== 'granted') return false;
    const reg = await navigator.serviceWorker.ready;
    await reg.showNotification(title, { body, icon: 'icon-192.png', tag: title });
    return true;
  } catch { return false; }
}
