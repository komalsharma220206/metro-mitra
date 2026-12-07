import { useState } from 'react';
import { Bell, Compass, Moon, ShieldAlert, Sparkles, TrainFront, Zap } from 'lucide-react';
import { detectPlatformCapabilities } from '../services/alertEngine';

interface OnboardingScreenProps {
  onComplete: () => void;
}

export function OnboardingScreen({ onComplete }: OnboardingScreenProps) {
  const [notifStatus, setNotifStatus] = useState<string>(
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported',
  );
  const [geoStatus, setGeoStatus] = useState<'idle' | 'granted' | 'denied'>('idle');
  const [motionStatus, setMotionStatus] = useState<'idle' | 'granted' | 'unsupported'>('idle');
  const caps = detectPlatformCapabilities();

  const requestNotifications = async () => {
    if (!('Notification' in window)) {
      setNotifStatus('unsupported');
      return;
    }
    const perm = await Notification.requestPermission();
    setNotifStatus(perm);
  };

  const requestLocation = () => {
    if (!('geolocation' in navigator)) {
      setGeoStatus('denied');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      () => setGeoStatus('granted'),
      () => setGeoStatus('denied'),
      { enableHighAccuracy: true, timeout: 8000 },
    );
  };

  const requestMotion = async () => {
    const devMotion = DeviceMotionEvent as unknown as { requestPermission?: () => Promise<string> };
    if (typeof devMotion?.requestPermission === 'function') {
      const res = await devMotion.requestPermission();
      setMotionStatus(res === 'granted' ? 'granted' : 'unsupported');
    } else if ('DeviceMotionEvent' in window) {
      setMotionStatus('granted');
    } else {
      setMotionStatus('unsupported');
    }
  };

  return (
    <div className="mx-auto flex min-h-dvh max-w-4xl flex-col justify-between px-4 py-8 sm:px-6">
      <div className="space-y-6">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 to-violet-600 text-white shadow-lg">
            <TrainFront className="h-6 w-6" />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-blue-400">Delhi NCR Edition</p>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Never Miss Your Station</h1>
          </div>
        </div>

        <p className="max-w-2xl text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          Built for passengers reading, listening to music, or resting on the Delhi Metro, Noida Aqua
          Line, and Rapid Metro Gurugram. Tracks progress underground without relying solely on GPS.
        </p>

        {/* Three Modes */}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <div className="glass-card flex items-start gap-3 rounded-2xl p-3.5">
            <div className="rounded-xl bg-blue-500/15 p-2 text-blue-400">
              <Bell className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-semibold">Normal Mode — 1 Station Before</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Clean alert one stop ahead so you can wrap up your music or book in time.
              </p>
            </div>
          </div>

          <div className="glass-card flex items-start gap-3 rounded-2xl p-3.5">
            <div className="rounded-xl bg-violet-500/15 p-2 text-violet-400">
              <Moon className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-semibold">Sleep Mode — 2 Stations Before</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Early wake-up chime, strong vibration, and repeating alerts until you acknowledge.
              </p>
            </div>
          </div>

          <div className="glass-card flex items-start gap-3 rounded-2xl p-3.5">
            <div className="rounded-xl bg-sky-500/15 p-2 text-sky-400">
              <Zap className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-semibold">Hyper Mode — 3 Stations Before</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Maximum advance heads-up for luggage, crowded coaches, or multi-line interchanges.
              </p>
            </div>
          </div>
        </div>

        {/* Permissions */}
        <div className="glass-card space-y-3 rounded-2xl p-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Recommended Permissions
          </p>

          <div className="flex items-center justify-between gap-3">
            <div className="text-xs">
              <p className="font-semibold">Notifications</p>
              <p className="text-slate-500 dark:text-slate-400">Status: {notifStatus}</p>
            </div>
            <button
              type="button"
              onClick={requestNotifications}
              className="rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-500"
            >
              {notifStatus === 'granted' ? 'Enabled' : 'Allow'}
            </button>
          </div>

          <div className="flex items-center justify-between gap-3">
            <div className="text-xs">
              <p className="font-semibold">Location (Elevated Stations)</p>
              <p className="text-slate-500 dark:text-slate-400">
                {geoStatus === 'granted' ? 'GPS ready' : 'Used above-ground; sequence fallback underground'}
              </p>
            </div>
            <button
              type="button"
              onClick={requestLocation}
              className="rounded-xl border border-slate-300/20 px-3 py-1.5 text-xs font-semibold hover:bg-white/5"
            >
              <Compass className="mr-1 inline h-3.5 w-3.5" />
              {geoStatus === 'granted' ? 'Granted' : 'Allow'}
            </button>
          </div>

          <div className="flex items-center justify-between gap-3">
            <div className="text-xs">
              <p className="font-semibold">Motion &amp; Gyroscope</p>
              <p className="text-slate-500 dark:text-slate-400">Detects station braking &amp; dwell underground</p>
            </div>
            <button
              type="button"
              onClick={requestMotion}
              className="rounded-xl border border-slate-300/20 px-3 py-1.5 text-xs font-semibold hover:bg-white/5"
            >
              <Sparkles className="mr-1 inline h-3.5 w-3.5" />
              {motionStatus === 'granted' ? 'Ready' : 'Enable'}
            </button>
          </div>
        </div>

        <div className="flex items-start gap-2.5 rounded-2xl border border-amber-500/25 bg-amber-500/10 p-3 text-xs text-amber-200">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
          <p className="leading-relaxed text-slate-700 dark:text-amber-100/90">{caps.honestNotice}</p>
        </div>
      </div>

      <button
        type="button"
        onClick={onComplete}
        className="mt-6 w-full rounded-2xl bg-gradient-to-r from-blue-600 to-violet-600 py-4 text-sm font-bold text-white shadow-xl shadow-blue-600/25 transition hover:brightness-110 active:scale-[0.99]"
      >
        Start Using Metro Reminder
      </button>
    </div>
  );
}
