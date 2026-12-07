import { BellRing, Check, Volume2, X } from 'lucide-react';
import type { NotificationHistoryEntry, ReminderMode } from '../types/metro';

interface ActiveAlertModalProps {
  notification: NotificationHistoryEntry;
  mode: ReminderMode;
  onAcknowledge: (id: string) => void;
  onDismiss: (id: string) => void;
}

export function ActiveAlertModal({
  notification,
  mode,
  onAcknowledge,
  onDismiss,
}: ActiveAlertModalProps) {
  const isUrgent = mode === 'sleep' || mode === 'hyper' || notification.triggerType === 'destination_arrived';

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/80 p-4 backdrop-blur-md sm:items-center">
      <div
        className={`w-full max-w-md rounded-3xl border p-6 shadow-2xl transition ${
          isUrgent
            ? 'border-violet-400/50 bg-gradient-to-b from-[#1A133B] to-[#0B0E22] text-white'
            : 'border-blue-400/40 bg-[#0E142B] text-white'
        }`}
      >
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div className="relative flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-500 to-violet-600 shadow-lg shadow-violet-500/30">
              <span className="animate-pulse-ring absolute inset-0 rounded-2xl bg-violet-400/40" />
              <BellRing className="h-6 w-6 text-white" />
            </div>
            <div>
              <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-sky-300">
                <Volume2 className="h-3 w-3" /> {mode} Alert
              </span>
              <h2 className="mt-1 text-lg font-bold leading-snug">{notification.title}</h2>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onDismiss(notification.id)}
            aria-label="Dismiss alert"
            className="rounded-xl p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mt-4 rounded-2xl bg-white/5 p-3.5 text-sm leading-relaxed text-slate-200">
          {notification.body}
        </p>

        <div className="mt-5 flex gap-3">
          <button
            type="button"
            onClick={() => onAcknowledge(notification.id)}
            className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-blue-500 to-violet-600 px-4 py-3.5 text-sm font-bold text-white shadow-lg shadow-blue-600/30 transition hover:brightness-110 active:scale-[0.98]"
          >
            <Check className="h-4 w-4" />
            I&apos;m Awake — Acknowledge
          </button>
          <button
            type="button"
            onClick={() => onDismiss(notification.id)}
            className="rounded-2xl border border-white/15 bg-white/5 px-4 py-3.5 text-sm font-medium text-slate-300 transition hover:bg-white/10"
          >
            Dismiss
          </button>
        </div>
      </div>
    </div>
  );
}
