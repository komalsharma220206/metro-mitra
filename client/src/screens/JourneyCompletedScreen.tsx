import { CheckCircle2, RotateCcw, TrainFront } from 'lucide-react';
import { LinePill } from '../components/LineBadge';
import type { JourneySession, NotificationHistoryEntry } from '../types/metro';

interface JourneyCompletedScreenProps {
  session: JourneySession;
  notifications: NotificationHistoryEntry[];
  onStartAnother: () => void;
}

export function JourneyCompletedScreen({
  session,
  notifications,
  onStartAnother,
}: JourneyCompletedScreenProps) {
  return (
    <div className="mx-auto flex min-h-[calc(100dvh-5rem)] max-w-2xl flex-col justify-between px-4 py-8 sm:px-6">
      <div className="space-y-6">
        <div className="flex flex-col items-center pt-6 text-center">
          <div className="flex h-20 w-20 items-center justify-center rounded-3xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-xl shadow-emerald-500/25">
            <CheckCircle2 className="h-10 w-10" />
          </div>
          <h1 className="mt-5 text-2xl font-bold tracking-tight">Destination Reached</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Welcome to {session.route.destinationStationName}
          </p>
        </div>

        <div className="glass-card space-y-4 rounded-3xl p-5">
          <div className="flex items-center justify-between border-b border-slate-400/15 pb-3">
            <div>
              <p className="text-xs text-slate-400">Route</p>
              <p className="text-sm font-bold">
                {session.route.boardingStationName} → {session.route.destinationStationName}
              </p>
            </div>
            <TrainFront className="h-5 w-5 text-blue-400" />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {session.route.linesInvolved.map((l) => (
              <LinePill key={l.id} line={l} compact />
            ))}
          </div>

          <div className="grid grid-cols-3 gap-2 text-center text-xs">
            <div className="rounded-2xl bg-slate-500/10 p-3">
              <p className="text-slate-400">Stops</p>
              <p className="mt-1 text-base font-bold tabular-nums">{session.route.totalStops}</p>
            </div>
            <div className="rounded-2xl bg-slate-500/10 p-3">
              <p className="text-slate-400">Mode</p>
              <p className="mt-1 text-base font-bold capitalize">{session.reminderMode}</p>
            </div>
            <div className="rounded-2xl bg-slate-500/10 p-3">
              <p className="text-slate-400">Alerts</p>
              <p className="mt-1 text-base font-bold tabular-nums">{notifications.length}</p>
            </div>
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={onStartAnother}
        className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-blue-600 to-violet-600 py-4 text-sm font-bold text-white shadow-xl shadow-blue-600/25 transition hover:brightness-110"
      >
        <RotateCcw className="h-4 w-4" />
        Start Another Journey
      </button>
    </div>
  );
}
