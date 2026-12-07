import type { NotificationHistoryEntry, ReminderMode, UserPreferences } from '../types/metro';

export interface PlatformCapabilities {
  notificationsSupported: boolean;
  notificationPermission: NotificationPermission | 'unsupported';
  serviceWorkerSupported: boolean;
  pushSupported: boolean;
  vibrationSupported: boolean;
  wakeLockSupported: boolean;
  geolocationSupported: boolean;
  motionSupported: boolean;
  isIOS: boolean;
  isStandalonePWA: boolean;
  honestNotice: string;
}

export function detectPlatformCapabilities(): PlatformCapabilities {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const isIOS = /iPad|iPhone|iPod/.test(ua);
  const isStandalonePWA =
    typeof window !== 'undefined' &&
    (window.matchMedia('(display-mode: standalone)').matches ||
      Boolean((navigator as unknown as { standalone?: boolean }).standalone));

  const notificationsSupported = typeof window !== 'undefined' && 'Notification' in window;
  const notificationPermission = notificationsSupported ? Notification.permission : 'unsupported';
  const serviceWorkerSupported = typeof navigator !== 'undefined' && 'serviceWorker' in navigator;
  const pushSupported = typeof window !== 'undefined' && 'PushManager' in window && serviceWorkerSupported;
  const vibrationSupported = typeof navigator !== 'undefined' && 'vibrate' in navigator;
  const wakeLockSupported = typeof navigator !== 'undefined' && 'wakeLock' in navigator;
  const geolocationSupported = typeof navigator !== 'undefined' && 'geolocation' in navigator;
  const motionSupported = typeof window !== 'undefined' && 'DeviceMotionEvent' in window;

  let honestNotice =
    'Web browsers can deliver alerts while open or minimized, and via Web Push when installed. ';
  if (isIOS && !isStandalonePWA) {
    honestNotice =
      'On iOS Safari, background notifications & Web Push require adding Metro Reminder to your Home Screen (Share → Add to Home Screen). Keep the screen dimmed on Sleep Mode if not installed.';
  } else if (isIOS && isStandalonePWA) {
    honestNotice =
      'Running as an iOS Home Screen PWA. Web Push works when permission is granted, but iOS suspends JS timers and motion sensors when locked—keep Screen Wake Lock active while sleeping.';
  } else {
    honestNotice =
      'Android/Desktop browsers support Web Notifications and Wake Lock while active; OS battery savers can throttle background tabs if the device sleeps, so keep Wake Lock enabled for Sleep Mode.';
  }

  return {
    notificationsSupported,
    notificationPermission,
    serviceWorkerSupported,
    pushSupported,
    vibrationSupported,
    wakeLockSupported,
    geolocationSupported,
    motionSupported,
    isIOS,
    isStandalonePWA,
    honestNotice,
  };
}

let audioCtx: AudioContext | null = null;
function getAudioCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) audioCtx = new Ctx();
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => undefined);
  }
  return audioCtx;
}

export function playAlertSound(tone: UserPreferences['soundTone'], mode: ReminderMode): void {
  const ctx = getAudioCtx();
  if (!ctx) return;

  const now = ctx.currentTime;
  const notes =
    tone === 'urgent' || mode === 'sleep'
      ? [659.25, 880, 659.25, 987.77]
      : tone === 'bell'
        ? [587.33, 880, 1174.66]
        : [523.25, 659.25, 783.99];

  notes.forEach((freq, i) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = tone === 'urgent' ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(freq, now + i * 0.16);

    gain.gain.setValueAtTime(0.001, now + i * 0.16);
    gain.gain.exponentialRampToValueAtTime(mode === 'sleep' ? 0.35 : 0.22, now + i * 0.16 + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.16 + 0.35);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + i * 0.16);
    osc.stop(now + i * 0.16 + 0.38);
  });
}

export function triggerAlertVibration(mode: ReminderMode): void {
  if (typeof navigator === 'undefined' || !('vibrate' in navigator)) return;
  if (mode === 'sleep') {
    navigator.vibrate([450, 140, 450, 140, 600, 140, 450]);
  } else if (mode === 'hyper') {
    navigator.vibrate([300, 120, 300, 120, 350]);
  } else {
    navigator.vibrate([220, 100, 220]);
  }
}

export async function showBrowserNotification(entry: NotificationHistoryEntry): Promise<void> {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;

  const options: NotificationOptions & { vibrate?: number[]; renotify?: boolean } = {
    body: entry.body,
    icon: '/icons/metro-icon.svg',
    badge: '/icons/metro-icon.svg',
    tag: `metro-${entry.sessionId}-${entry.triggerType}-${entry.leadStops}`,
    requireInteraction: true,
    renotify: true,
    vibrate: [300, 120, 300, 120, 400],
    data: { notificationId: entry.id, sessionId: entry.sessionId },
  };

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        await reg.showNotification(entry.title, options);
        return;
      }
    }
    new Notification(entry.title, options);
  } catch {
    // Ignore browser notification errors in restricted contexts
  }
}

export function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}
