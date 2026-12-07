import {
  ArrowRight,
  ArrowUpDown,
  Bell,
  Clock,
  Crosshair,
  Moon,
  Navigation,
  Search,
  Settings,
  TrainFront,
  Zap,
} from 'lucide-react';
import { LinePill } from '../components/LineBadge';
import type { JourneySession, ReminderMode, StationSummary } from '../types/metro';

interface HomeScreenProps {
  boardingStation: StationSummary | null;
  destinationStation: StationSummary | null;
  selectedMode: ReminderMode;
  activeSession: JourneySession | null;
  recentJourneys: JourneySession[];
  stationCount: number;
  detectingNearest: boolean;
  onDetectNearest: () => void;
  onSwapStations: () => void;
  onOpenSearch: (target: 'boarding' | 'destination') => void;
  onSelectMode: (mode: ReminderMode) => void;
  onFindRoutes: () => void;
  onReplayJourney: (j: JourneySession) => void;
  onResumeActive: () => void;
  onOpenSettings: () => void;
}

export function HomeScreen({
  boardingStation,
  destinationStation,
  selectedMode,
  activeSession,
  recentJourneys,
  stationCount,
  detectingNearest,
  onDetectNearest,
  onSwapStations,
  onOpenSearch,
  onSelectMode,
  onFindRoutes,
  onReplayJourney,
  onResumeActive,
  onOpenSettings,
}: HomeScreenProps) {
  const canPlan =
    Boolean(boardingStation) &&
    Boolean(destinationStation) &&
    boardingStation?.id !== destinationStation?.id;

  const modes: Array<{ id: ReminderMode; label: string; sub: string; icon: typeof Bell }> = [
    { id: 'normal', label: 'Normal', sub: '1 stop before', icon: Bell },
    { id: 'sleep', label: 'Sleep', sub: '2 stops + alarm', icon: Moon },
    { id: 'hyper', label: 'Hyper', sub: '3 stops early', icon: Zap },
  ];

  return (
    <div className="space-y-5 px-4 pt-4 pb-6 sm:px-6 md:pt-7">
      {/* Mobile-only Header (Desktop/Tablet uses ResponsiveShell navbar) */}
      <header className="flex items-center justify-between md:hidden">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 to-violet-600 text-white shadow-md shadow-blue-600/25">
            <TrainFront className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight">Metro Reminder</h1>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Delhi NCR • DMRC, Aqua &amp; Rapid Metro
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onOpenSettings}
          aria-label="Open Settings"
          className="glass-card rounded-xl p-2.5 text-slate-600 transition hover:text-blue-500 dark:text-slate-300"
        >
          <Settings className="h-5 w-5" />
        </button>
      </header>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start lg:gap-6">
        {/* Left Column: Journey Planner */}
        <section className="glass-card space-y-4 rounded-3xl p-4 shadow-lg sm:p-6 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="text-xs font-semibold uppercase tracking-wider text-blue-400">
                Smart Destination Alert
              </span>
              <h2 className="hidden text-xl font-bold tracking-tight md:block">
                Plan Your Metro Ride
              </h2>
            </div>
            <button
              type="button"
              onClick={onDetectNearest}
              disabled={detectingNearest}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-500/10 px-3 py-1.5 text-xs font-semibold text-blue-400 transition hover:bg-blue-500/20 disabled:opacity-50"
            >
              <Crosshair className="h-3.5 w-3.5" />
              {detectingNearest ? 'Locating…' : 'Nearest Station'}
            </button>
          </div>

          {/* Boarding & Destination selectors */}
          <div className="relative space-y-3">
            <button
              type="button"
              onClick={() => onOpenSearch('boarding')}
              className="flex w-full items-center justify-between rounded-2xl border border-slate-400/15 bg-slate-500/5 px-4 py-3.5 text-left transition hover:border-blue-500/40"
            >
              <div className="min-w-0 flex-1">
                <span className="text-[11px] font-medium uppercase tracking-wider text-emerald-400">
                  Boarding Station
                </span>
                {boardingStation ? (
                  <>
                    <p className="truncate text-sm font-semibold sm:text-base">{boardingStation.name}</p>
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {boardingStation.lines.map((l) => (
                        <LinePill key={l.id} line={l} compact />
                      ))}
                    </div>
                  </>
                ) : (
                  <p className="mt-0.5 text-sm text-slate-400">Select starting metro station…</p>
                )}
              </div>
              <Search className="ml-2 h-4 w-4 shrink-0 text-slate-400" />
            </button>

            <button
              type="button"
              onClick={onSwapStations}
              aria-label="Swap boarding and destination"
              className="absolute top-1/2 right-11 z-10 -translate-y-1/2 rounded-full border border-slate-400/20 bg-white p-2 text-slate-600 shadow-md transition hover:scale-105 hover:text-blue-500 dark:bg-[#171C36] dark:text-slate-300"
            >
              <ArrowUpDown className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={() => onOpenSearch('destination')}
              className="flex w-full items-center justify-between rounded-2xl border border-slate-400/15 bg-slate-500/5 px-4 py-3.5 text-left transition hover:border-violet-500/40"
            >
              <div className="min-w-0 flex-1">
                <span className="text-[11px] font-medium uppercase tracking-wider text-violet-400">
                  Destination Station
                </span>
                {destinationStation ? (
                  <>
                    <p className="truncate text-sm font-semibold sm:text-base">{destinationStation.name}</p>
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {destinationStation.lines.map((l) => (
                        <LinePill key={l.id} line={l} compact />
                      ))}
                    </div>
                  </>
                ) : (
                  <p className="mt-0.5 text-sm text-slate-400">Where are you getting off?</p>
                )}
              </div>
              <Search className="ml-2 h-4 w-4 shrink-0 text-slate-400" />
            </button>
          </div>

          {boardingStation && destinationStation && boardingStation.id === destinationStation.id && (
            <p className="rounded-xl bg-rose-500/15 px-3 py-2 text-xs text-rose-400">
              Boarding and destination stations must be different.
            </p>
          )}

          {/* Quick Reminder Mode selector */}
          <div className="pt-1">
            <p className="mb-2 text-xs font-medium text-slate-400">Quick Reminder Mode</p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {modes.map((m) => {
                const Icon = m.icon;
                const active = selectedMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onSelectMode(m.id)}
                    className={`flex items-center gap-3 rounded-2xl border p-3 text-left transition sm:flex-col sm:items-start sm:gap-1 ${
                      active
                        ? 'border-blue-500 bg-blue-600/15 text-blue-400 shadow-xs'
                        : 'border-slate-400/15 bg-slate-500/5 text-slate-500 hover:border-slate-400/30 dark:text-slate-300'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <div>
                      <span className="block text-xs font-bold sm:mt-1">{m.label}</span>
                      <span className="block text-[11px] opacity-80">{m.sub}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            disabled={!canPlan}
            onClick={onFindRoutes}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-blue-600 to-violet-600 py-3.5 text-sm font-bold text-white shadow-lg shadow-blue-600/25 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <span>View Recommended Routes</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </section>

        {/* Right Column: Active Journey, Recent Journeys & Network Coverage */}
        <div className="space-y-4 lg:col-span-5">
          {activeSession && activeSession.status === 'active' && (
            <button
              type="button"
              onClick={onResumeActive}
              className="flex w-full items-center justify-between rounded-2xl border border-sky-400/40 bg-gradient-to-r from-blue-600/20 to-violet-600/20 p-4 text-left transition hover:brightness-110"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-sky-400">
                  <Navigation className="h-3.5 w-3.5" /> Live Journey Active
                </div>
                <p className="mt-1 truncate text-sm font-semibold">
                  {activeSession.route.boardingStationName} → {activeSession.route.destinationStationName}
                </p>
                <p className="text-xs text-slate-400">
                  Est. near {activeSession.route.steps[activeSession.currentStepIndex]?.stationName}
                </p>
              </div>
              <span className="ml-3 shrink-0 rounded-xl bg-sky-500 px-3 py-1.5 text-xs font-bold text-white">
                Open
              </span>
            </button>
          )}

          {/* Recent Journeys */}
          <section className="glass-card space-y-3 rounded-3xl p-4 sm:p-5">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
                <Clock className="h-3.5 w-3.5" /> Recent Journeys
              </h2>
              <button
                type="button"
                onClick={() => onOpenSearch('destination')}
                className="text-xs font-medium text-blue-400 hover:underline"
              >
                Browse {stationCount} stations
              </button>
            </div>

            {recentJourneys.length === 0 ? (
              <p className="rounded-2xl bg-slate-500/5 p-3.5 text-xs text-slate-500 dark:text-slate-400">
                Your completed and recent Delhi NCR trips will appear here for one-tap restart.
              </p>
            ) : (
              <div className="space-y-2">
                {recentJourneys.slice(0, 5).map((j) => (
                  <button
                    key={j.id}
                    type="button"
                    onClick={() => onReplayJourney(j)}
                    className="flex w-full items-center justify-between rounded-2xl border border-slate-400/10 bg-slate-500/5 p-3 text-left transition hover:border-blue-500/40"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">
                        {j.route.boardingStationName} → {j.route.destinationStationName}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        {j.route.totalStops} stops • {j.reminderMode.toUpperCase()} mode • {j.status}
                      </p>
                    </div>
                    <ArrowRight className="ml-2 h-4 w-4 shrink-0 text-slate-400" />
                  </button>
                ))}
              </div>
            )}
          </section>

          {/* Network Summary Card (especially helpful on tablet/desktop) */}
          <section className="glass-card hidden rounded-3xl p-5 sm:block">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Verified NCR Network Coverage
            </p>
            <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
              <div className="rounded-2xl bg-slate-500/5 p-3">
                <p className="text-lg font-bold text-blue-400 tabular-nums">9</p>
                <p className="text-[11px] text-slate-400">DMRC Lines</p>
              </div>
              <div className="rounded-2xl bg-slate-500/5 p-3">
                <p className="text-lg font-bold text-cyan-400 tabular-nums">21</p>
                <p className="text-[11px] text-slate-400">Aqua Line</p>
              </div>
              <div className="rounded-2xl bg-slate-500/5 p-3">
                <p className="text-lg font-bold text-sky-400 tabular-nums">11</p>
                <p className="text-[11px] text-slate-400">Rapid Metro</p>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
