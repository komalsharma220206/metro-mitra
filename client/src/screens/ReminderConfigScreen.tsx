import { ArrowLeft, Bell, Moon, Play, Sliders, Volume2, Zap } from 'lucide-react';
import { playAlertSound, triggerAlertVibration } from '../services/alertEngine';
import type { PlannedRoute, ReminderMode, UserPreferences } from '../types/metro';

interface ReminderConfigScreenProps {
  route: PlannedRoute;
  mode: ReminderMode;
  customLeadStops: number;
  preferences: UserPreferences;
  starting: boolean;
  onSelectMode: (mode: ReminderMode) => void;
  onChangeCustomLeadStops: (stops: number) => void;
  onStartJourney: () => void;
  onBack: () => void;
}

export function ReminderConfigScreen({
  route,
  mode,
  customLeadStops,
  preferences,
  starting,
  onSelectMode,
  onChangeCustomLeadStops,
  onStartJourney,
  onBack,
}: ReminderConfigScreenProps) {
  const effectiveLead =
    mode === 'normal' ? 1 : mode === 'sleep' ? 2 : mode === 'hyper' ? 3 : customLeadStops;
  const triggerStepIdx = Math.max(0, route.steps.length - 1 - effectiveLead);
  const triggerStation = route.steps[triggerStepIdx];

  const cards: Array<{
    id: ReminderMode;
    title: string;
    badge: string;
    desc: string;
    icon: typeof Bell;
  }> = [
    {
      id: 'normal',
      title: 'Normal Mode',
      badge: '1 station before',
      desc: 'Ideal for active commuters reading or listening to music. Alerts right as you pass the preceding stop.',
      icon: Bell,
    },
    {
      id: 'sleep',
      title: 'Sleep Mode',
      badge: '2 stations before',
      desc: 'Designed for resting passengers. Early notification + wake-up sound + strong vibration + repeat until acknowledged.',
      icon: Moon,
    },
    {
      id: 'hyper',
      title: 'Hyper Mode',
      badge: '3 stations before',
      desc: 'Extra preparation window for luggage, crowded coaches, or unfamiliar interchange stations.',
      icon: Zap,
    },
    {
      id: 'custom',
      title: 'Custom Lead Distance',
      badge: `${customLeadStops} stations before`,
      desc: 'Choose an exact reminder distance from 1 to 6 stations ahead of your destination.',
      icon: Sliders,
    },
  ];

  const testAlertFeedback = () => {
    if (preferences.soundEnabled) playAlertSound(preferences.soundTone, mode);
    if (preferences.vibrationEnabled) triggerAlertVibration(mode);
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5 px-4 pt-4 pb-10 sm:px-6 md:pt-7">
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
          <h1 className="text-lg font-bold tracking-tight sm:text-xl">Reminder Configuration</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Destination: {route.destinationStationName} ({route.totalStops} stops)
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {cards.map((c) => {
          const Icon = c.icon;
          const active = mode === c.id;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => onSelectMode(c.id)}
              className={`glass-card flex w-full items-start gap-3.5 rounded-2xl p-4 text-left transition ${
                active ? 'border-blue-500 ring-2 ring-blue-500/30' : 'hover:border-slate-400/30'
              }`}
            >
              <div
                className={`mt-0.5 rounded-xl p-2.5 ${
                  active
                    ? 'bg-gradient-to-br from-blue-600 to-violet-600 text-white'
                    : 'bg-slate-500/10 text-slate-400'
                }`}
              >
                <Icon className="h-5 w-5" />
              </div>
              <div className="flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold">{c.title}</span>
                  <span className="rounded-full bg-blue-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-blue-400">
                    {c.badge}
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  {c.desc}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {mode === 'custom' && (
        <div className="glass-card rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs font-semibold">
            <span>Lead Distance</span>
            <span className="text-blue-400 tabular-nums">{customLeadStops} stations before</span>
          </div>
          <input
            type="range"
            min={1}
            max={6}
            value={customLeadStops}
            onChange={(e) => onChangeCustomLeadStops(Number(e.target.value))}
            className="mt-3 w-full accent-blue-600"
          />
        </div>
      )}

      {/* Preview Trigger Station */}
      <div className="glass-card flex items-center justify-between rounded-2xl p-4">
        <div className="text-xs">
          <p className="font-semibold text-slate-400">Primary Reminder Will Fire Near</p>
          <p className="mt-0.5 text-sm font-bold text-amber-400">
            {triggerStation?.stationName ?? route.boardingStationName}
          </p>
        </div>
        <button
          type="button"
          onClick={testAlertFeedback}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-400/20 px-3 py-2 text-xs font-semibold hover:border-blue-500 hover:text-blue-400"
        >
          <Volume2 className="h-3.5 w-3.5" /> Test Alert
        </button>
      </div>

      <button
        type="button"
        disabled={starting}
        onClick={onStartJourney}
        className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-blue-600 to-violet-600 py-4 text-sm font-bold text-white shadow-xl shadow-blue-600/30 transition hover:brightness-110 disabled:opacity-50"
      >
        <Play className="h-4 w-4 fill-current" />
        <span>{starting ? 'Starting Journey…' : 'Start Live Journey'}</span>
      </button>
    </div>
  );
}
