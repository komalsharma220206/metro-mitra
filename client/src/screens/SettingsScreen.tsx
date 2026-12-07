import { useState } from 'react';
import { ArrowLeft, Bell, Moon, ShieldAlert, Sun, Volume2 } from 'lucide-react';
import { detectPlatformCapabilities, playAlertSound, triggerAlertVibration, urlBase64ToUint8Array } from '../services/alertEngine';
import { apiClient } from '../services/apiClient';
import type { UserPreferences } from '../types/metro';

interface SettingsScreenProps {
  preferences: UserPreferences;
  onUpdate: (patch: Partial<UserPreferences>) => void;
  onBack: () => void;
}

export function SettingsScreen({ preferences, onUpdate, onBack }: SettingsScreenProps) {
  const [pushStatus, setPushStatus] = useState<string>('');
  const caps = detectPlatformCapabilities();

  const enableWebPush = async () => {
    try {
      if (!('Notification' in window) || !('serviceWorker' in navigator)) {
        setPushStatus('Notifications or Service Worker unavailable in this browser.');
        return;
      }
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') {
        setPushStatus('Notification permission denied by browser.');
        return;
      }
      const reg = await navigator.serviceWorker.ready;
      if ('PushManager' in window) {
        const key = await apiClient.getVapidPublicKey();
        const sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(key) as BufferSource,
        });
        await apiClient.registerPushSubscription(sub);
        setPushStatus('Web Push subscribed for background alerts.');
      } else {
        setPushStatus('Browser notifications enabled (PushManager unavailable).');
      }
    } catch (err) {
      setPushStatus((err as Error).message || 'Unable to register Web Push.');
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-4 px-4 pt-4 pb-10 sm:px-6 md:pt-7">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back"
          className="glass-card rounded-xl p-2.5 text-slate-500 hover:text-blue-400 dark:text-slate-300"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div>
          <h1 className="text-lg font-bold tracking-tight sm:text-xl">Settings</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Alerts, sound, vibration, theme &amp; sensor tracking
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="space-y-4">
          {/* Appearance */}
          <section className="glass-card flex items-center justify-between rounded-2xl p-4">
            <div className="flex items-center gap-3">
              {preferences.theme === 'dark' ? (
                <Moon className="h-5 w-5 text-violet-400" />
              ) : (
                <Sun className="h-5 w-5 text-amber-500" />
              )}
              <div>
                <p className="text-sm font-semibold">Theme</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Currently {preferences.theme === 'dark' ? 'Dark Mode' : 'Light Mode'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onUpdate({ theme: preferences.theme === 'dark' ? 'light' : 'dark' })}
              className="rounded-xl bg-blue-600 px-3.5 py-1.5 text-xs font-bold text-white"
            >
              Switch to {preferences.theme === 'dark' ? 'Light' : 'Dark'}
            </button>
          </section>

          {/* Tracking Sensors */}
          <section className="glass-card space-y-3 rounded-2xl p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Hybrid Tracking Preferences
            </p>
            <label className="flex items-center justify-between text-sm">
              <span>Use GPS (Elevated Stations)</span>
              <input
                type="checkbox"
                checked={preferences.gpsEnabled}
                onChange={(e) => onUpdate({ gpsEnabled: e.target.checked })}
                className="h-4 w-4 accent-blue-600"
              />
            </label>
            <label className="flex items-center justify-between text-sm">
              <span>Use Motion &amp; Gyroscope Sensors</span>
              <input
                type="checkbox"
                checked={preferences.motionSensorsEnabled}
                onChange={(e) => onUpdate({ motionSensorsEnabled: e.target.checked })}
                className="h-4 w-4 accent-blue-600"
              />
            </label>
          </section>
        </div>

        {/* Notification & Sound Settings */}
        <section className="glass-card space-y-4 rounded-2xl p-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-semibold">Background Web Push</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Permission: {caps.notificationPermission}
            </p>
          </div>
          <button
            type="button"
            onClick={enableWebPush}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-bold text-white"
          >
            <Bell className="h-3.5 w-3.5" /> Enable Push
          </button>
        </div>
        {pushStatus && <p className="text-xs text-sky-400">{pushStatus}</p>}

        <label className="flex items-center justify-between text-sm">
          <span>Alert Sound</span>
          <input
            type="checkbox"
            checked={preferences.soundEnabled}
            onChange={(e) => onUpdate({ soundEnabled: e.target.checked })}
            className="h-4 w-4 accent-blue-600"
          />
        </label>

        <div className="flex items-center justify-between gap-2 text-sm">
          <span>Sound Tone</span>
          <div className="flex items-center gap-2">
            <select
              value={preferences.soundTone}
              onChange={(e) =>
                onUpdate({ soundTone: e.target.value as UserPreferences['soundTone'] })
              }
              className="rounded-xl border border-slate-400/20 bg-slate-500/10 px-2.5 py-1.5 text-xs"
            >
              <option value="chime">Chime</option>
              <option value="bell">Metro Bell</option>
              <option value="urgent">Urgent Alarm</option>
            </select>
            <button
              type="button"
              onClick={() => {
                playAlertSound(preferences.soundTone, preferences.defaultMode);
                if (preferences.vibrationEnabled) triggerAlertVibration(preferences.defaultMode);
              }}
              className="rounded-xl border border-slate-400/20 p-1.5 hover:border-blue-500"
              title="Preview tone"
            >
              <Volume2 className="h-4 w-4" />
            </button>
          </div>
        </div>

        <label className="flex items-center justify-between text-sm">
          <span>Vibration Alerts</span>
          <input
            type="checkbox"
            checked={preferences.vibrationEnabled}
            onChange={(e) => onUpdate({ vibrationEnabled: e.target.checked })}
            className="h-4 w-4 accent-blue-600"
          />
        </label>

        <label className="flex items-center justify-between text-sm">
          <span>Repeat Until Acknowledged</span>
          <input
            type="checkbox"
            checked={preferences.repeatUnacknowledged}
            onChange={(e) => onUpdate({ repeatUnacknowledged: e.target.checked })}
            className="h-4 w-4 accent-blue-600"
          />
        </label>
        </section>
      </div>

      {/* Platform Reality Disclosure */}
      <section className="flex items-start gap-2.5 rounded-2xl border border-amber-500/25 bg-amber-500/10 p-3.5 text-xs">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
        <div className="space-y-1 text-slate-700 dark:text-amber-100/90">
          <p className="font-semibold">Background Tracking &amp; Browser Limitations</p>
          <p className="leading-relaxed">{caps.honestNotice}</p>
        </div>
      </section>
    </div>
  );
}
