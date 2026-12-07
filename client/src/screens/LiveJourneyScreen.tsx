import { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRightLeft,
  Bell,
  ChevronRight,
  Clock,
  Compass,
  Flag,
  MapPin,
  OctagonX,
  PlusCircle,
  Radio,
  Search,
  Settings,
} from 'lucide-react';
import { ConfidenceBadge, LinePill } from '../components/LineBadge';
import { RouteMap } from '../components/RouteMap';
import { StationTimeline } from '../components/StationTimeline';
import type { LiveSensorTelemetry } from '../services/trackingEngine';
import type {
  CrossedStationEvent,
  JourneySession,
  NotificationHistoryEntry,
  ReminderMode,
  StationSummary,
} from '../types/metro';

interface LiveJourneyScreenProps {
  session: JourneySession;
  notifications: NotificationHistoryEntry[];
  telemetry: LiveSensorTelemetry;
  lastCrossed: CrossedStationEvent | null;
  wakeLockActive: boolean;
  allStations: StationSummary[];
  onAdvanceStation: () => void;
  onConfirmStation: (stepIndex: number) => void;
  onChangeMode: (mode: ReminderMode, customLead?: number) => void;
  onChangeDestination: (stationId: string) => void;
  onStopJourney: (completed?: boolean) => void;
  onOpenSettings: () => void;
}

export function LiveJourneyScreen({
  session,
  notifications,
  telemetry,
  lastCrossed,
  wakeLockActive,
  allStations,
  onAdvanceStation,
  onConfirmStation,
  onChangeMode,
  onChangeDestination,
  onStopJourney,
  onOpenSettings,
}: LiveJourneyScreenProps) {
  const [showModeSheet, setShowModeSheet] = useState(false);
  const [showDestSheet, setShowDestSheet] = useState(false);
  const [destQuery, setDestQuery] = useState('');

  const steps = session.route.steps;
  const currStep = steps[session.currentStepIndex] ?? steps[0];
  const destStep = steps[steps.length - 1];
  const remainingSteps = Math.max(0, steps.length - 1 - session.currentStepIndex);
  const remainingMinutes = Math.max(0, destStep.minutesFromStart - currStep.minutesFromStart);
  const isUncertain =
    session.confidenceLevel === 'low' || session.confidenceLevel === 'uncertain';
  const liveLoc = telemetry.liveCoords ?? session.lastLocation;
  const distToNext = session.lastLocation?.distanceToNextMeters;

  const matchingStations = destQuery.trim()
    ? allStations
        .filter(
          (s) =>
            s.id !== currStep.stationId &&
            (s.name.toLowerCase().includes(destQuery.toLowerCase()) ||
              s.aliases.some((a) => a.toLowerCase().includes(destQuery.toLowerCase()))),
        )
        .slice(0, 12)
    : [];

  return (
    <div className="space-y-4 px-4 pt-4 pb-10 sm:px-6 md:pt-7">
      {/* Top Status Bar */}
      <header className="flex flex-wrap items-center justify-between gap-2">
        <ConfidenceBadge level={session.confidenceLevel} score={session.confidenceScore} />
        <div className="flex items-center gap-2">
          {wakeLockActive && (
            <span className="rounded-full bg-violet-500/15 px-2.5 py-1 text-[11px] font-semibold text-violet-300">
              Screen Awake
            </span>
          )}
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Settings"
            className="glass-card rounded-xl p-2 text-slate-400 hover:text-white md:hidden"
          >
            <Settings className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Live Station Crossed Banner */}
      {lastCrossed && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-400/40 bg-emerald-500/15 px-4 py-3 text-xs">
          <div className="min-w-0">
            <p className="font-bold text-emerald-300">
              Station Crossed: {lastCrossed.stationName}
            </p>
            <p className="mt-0.5 text-slate-300">
              Detected via {lastCrossed.source.replace(/_/g, ' ')}
              {lastCrossed.latitude != null && lastCrossed.longitude != null
                ? ` • ${lastCrossed.latitude.toFixed(4)}, ${lastCrossed.longitude.toFixed(4)}`
                : ''}
            </p>
          </div>
          <span className="shrink-0 rounded-lg bg-emerald-500/25 px-2 py-1 font-semibold tabular-nums text-emerald-200">
            Stop {lastCrossed.stepIndex + 1}/{steps.length}
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
        {/* Left Column: Hero Status, Sensors, Controls */}
        <div className="space-y-4 lg:col-span-5">
          <section className="glass-card relative overflow-hidden rounded-3xl p-5 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <LinePill
                    line={{
                      name: currStep.lineName,
                      colorHex: currStep.lineColorHex,
                      textColorHex: currStep.lineTextColorHex,
                    }}
                    compact
                  />
                  <span className="text-xs font-medium text-slate-400">
                    Towards {currStep.directionTerminus}
                  </span>
                </div>

                <p className="mt-3 text-[11px] font-semibold uppercase tracking-wider text-sky-400">
                  {session.currentStepIndex <= session.lastConfirmedStepIndex
                    ? 'Confirmed Position'
                    : 'Estimated Position (Unconfirmed)'}
                </p>
                <h1 className="mt-0.5 truncate text-2xl font-bold tracking-tight">
                  {currStep.stationName}
                </h1>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  From {session.route.boardingStationName} →{' '}
                  <span className="font-semibold text-slate-300">{destStep.stationName}</span>
                </p>
              </div>

              <div className="shrink-0 rounded-2xl bg-gradient-to-br from-blue-600/20 to-violet-600/20 px-3.5 py-2.5 text-center">
                <p className="text-2xl font-extrabold tabular-nums text-sky-400">{remainingSteps}</p>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Stops Left
                </p>
              </div>
            </div>

            {/* Metrics Row */}
            <div className="mt-4 grid grid-cols-3 gap-2 text-xs">
              <div className="rounded-2xl bg-slate-500/10 p-2.5">
                <p className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-slate-400">
                  <Clock className="h-3 w-3" /> Est. ETA
                </p>
                <p className="mt-1 font-bold tabular-nums">~{remainingMinutes} min</p>
              </div>
              <button
                type="button"
                onClick={() => setShowModeSheet((v) => !v)}
                className="rounded-2xl bg-slate-500/10 p-2.5 text-left transition hover:bg-blue-500/15"
              >
                <p className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-slate-400">
                  <Bell className="h-3 w-3" /> Mode
                </p>
                <p className="mt-1 font-bold capitalize text-blue-400">
                  {session.reminderMode} ({session.leadStops} stop{session.leadStops > 1 ? 's' : ''})
                </p>
              </button>
              <button
                type="button"
                onClick={() => setShowDestSheet((v) => !v)}
                className="rounded-2xl bg-slate-500/10 p-2.5 text-left transition hover:bg-violet-500/15"
              >
                <p className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-slate-400">
                  <MapPin className="h-3 w-3" /> Change
                </p>
                <p className="mt-1 font-bold text-violet-400">Destination</p>
              </button>
            </div>

            {isUncertain && (
              <div className="mt-3 flex items-start gap-2.5 rounded-2xl border border-amber-500/35 bg-amber-500/15 p-3 text-xs text-amber-100">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                <div className="flex-1">
                  <p className="font-bold text-amber-300">Tracking Uncertainty Detected</p>
                  <p className="mt-0.5 text-slate-200/90">
                    GPS/sensors are weak underground. Confirm your current station so alerts fire
                    accurately.
                  </p>
                </div>
              </div>
            )}

            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
              <button
                type="button"
                onClick={onAdvanceStation}
                disabled={remainingSteps === 0}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-3 py-2.5 text-xs font-bold text-white transition hover:bg-blue-500 disabled:opacity-40"
              >
                <PlusCircle className="h-4 w-4" />
                Next Station Reached
              </button>
              <button
                type="button"
                onClick={() => onConfirmStation(session.currentStepIndex)}
                className="rounded-xl border border-slate-400/20 px-3 py-2.5 text-xs font-semibold text-slate-300 hover:border-emerald-500/50 hover:text-emerald-300"
              >
                Confirm Here
              </button>
            </div>
          </section>

          {showModeSheet && (
            <div className="glass-card space-y-2 rounded-2xl p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Switch Reminder Mode
              </p>
              <div className="grid grid-cols-3 gap-2">
                {(['normal', 'sleep', 'hyper'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => {
                      onChangeMode(m);
                      setShowModeSheet(false);
                    }}
                    className={`rounded-xl border py-2 text-xs font-bold capitalize ${
                      session.reminderMode === m
                        ? 'border-blue-500 bg-blue-600/20 text-blue-400'
                        : 'border-slate-400/20 text-slate-300'
                    }`}
                  >
                    {m} ({m === 'normal' ? 1 : m === 'sleep' ? 2 : 3})
                  </button>
                ))}
              </div>
            </div>
          )}

          {showDestSheet && (
            <div className="glass-card space-y-2.5 rounded-2xl p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Update Destination Mid-Journey
              </p>
              <div className="relative">
                <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={destQuery}
                  onChange={(e) => setDestQuery(e.target.value)}
                  placeholder="Search new destination station…"
                  className="w-full rounded-xl border border-slate-400/20 bg-slate-500/10 py-2 pr-3 pl-9 text-xs outline-none focus:border-violet-500"
                />
              </div>
              <div className="max-h-40 space-y-1 overflow-y-auto">
                {matchingStations.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => {
                      onChangeDestination(st.id);
                      setShowDestSheet(false);
                      setDestQuery('');
                    }}
                    className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-xs hover:bg-white/5"
                  >
                    <span className="font-semibold">{st.name}</span>
                    <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Hybrid Sensor Signals */}
          <section className="glass-card rounded-2xl p-4">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
                <Radio className="h-3.5 w-3.5 text-blue-400" /> Hybrid Sensor Signals
              </h2>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                {session.trackingSource.replace(/_/g, ' ')}
              </span>
            </div>

            <div className="mt-3 grid grid-cols-3 gap-2 text-[11px]">
              <div className="rounded-xl bg-slate-500/5 p-2.5">
                <p className="flex items-center gap-1 text-slate-400">
                  <Compass className="h-3 w-3" /> GPS
                </p>
                <p className="mt-1 font-semibold capitalize">
                  {telemetry.gpsStatus.replace(/_/g, ' ')}
                </p>
                {telemetry.lastAccuracyMeters != null && (
                  <p className="text-[10px] text-slate-400">±{telemetry.lastAccuracyMeters}m</p>
                )}
              </div>
              <div className="rounded-xl bg-slate-500/5 p-2.5">
                <p className="flex items-center gap-1 text-slate-400">
                  <Activity className="h-3 w-3" /> Motion
                </p>
                <p className="mt-1 font-semibold capitalize">
                  {telemetry.motionCadence.replace(/_/g, ' ')}
                </p>
              </div>
              <div className="rounded-xl bg-slate-500/5 p-2.5">
                <p className="flex items-center gap-1 text-slate-400">
                  <ArrowRightLeft className="h-3 w-3" /> Gyro Δ
                </p>
                <p className="mt-1 font-semibold tabular-nums">{telemetry.gyroYawDeltaDeg}°</p>
              </div>
            </div>

            {session.observations.length > 0 && (
              <div className="mt-3 border-t border-slate-400/10 pt-2.5 text-[11px] text-slate-400">
                Latest observation:{' '}
                <span className="text-slate-200">
                  {session.observations[session.observations.length - 1].summary}
                </span>
              </div>
            )}
          </section>

          {/* Live GPS Coordinates & Station Crossings Feed */}
          <section className="glass-card space-y-3 rounded-2xl p-4">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-emerald-400">
                <MapPin className="h-3.5 w-3.5" /> Live Location &amp; Crossings
              </h2>
              {distToNext != null && (
                <span className="rounded-lg bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-emerald-300">
                  Next stop: {distToNext >= 1000 ? `${(distToNext / 1000).toFixed(2)} km` : `${distToNext} m`}
                </span>
              )}
            </div>

            {liveLoc ? (
              <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-500/5 p-2.5 text-[11px] tabular-nums">
                <div>
                  <span className="text-slate-400">Coordinates</span>
                  <p className="font-semibold">
                    {liveLoc.latitude.toFixed(5)}, {liveLoc.longitude.toFixed(5)}
                  </p>
                </div>
                <div>
                  <span className="text-slate-400">Speed / Accuracy</span>
                  <p className="font-semibold">
                    {liveLoc.speedKmh != null ? `${liveLoc.speedKmh} km/h` : '—'} • ±
                    {liveLoc.accuracyMeters}m
                  </p>
                </div>
              </div>
            ) : (
              <p className="text-[11px] text-slate-400">
                Waiting for live GPS signal (underground segments use motion cadence &amp; manual
                confirmations).
              </p>
            )}

            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold text-slate-400">
                Crossed Stations ({session.crossedStations?.length ?? 0})
              </p>
              {!session.crossedStations || session.crossedStations.length === 0 ? (
                <p className="text-[11px] text-slate-500">
                  Boarded at {session.route.boardingStationName}. Crossings will log live as you pass
                  each station.
                </p>
              ) : (
                <div className="max-h-36 space-y-1 overflow-y-auto pr-1">
                  {[...session.crossedStations].reverse().map((ev) => (
                    <div
                      key={`${ev.stepIndex}-${ev.stationId}`}
                      className="flex items-center justify-between rounded-lg bg-slate-500/10 px-2.5 py-1.5 text-[11px]"
                    >
                      <div className="min-w-0">
                        <span className="font-semibold text-emerald-300">{ev.stationName}</span>
                        <span className="ml-1.5 text-slate-400">
                          ({ev.source.replace(/_/g, ' ')})
                        </span>
                      </div>
                      <span className="ml-2 shrink-0 tabular-nums text-slate-400">
                        {new Date(ev.crossedAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                          second: '2-digit',
                        })}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>

          {notifications.length > 0 && (
            <section className="glass-card space-y-2 rounded-2xl p-4">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Triggered Alerts ({notifications.length})
              </h2>
              {notifications.map((n) => (
                <div key={n.id} className="rounded-xl bg-slate-500/10 p-2.5 text-xs">
                  <p className="font-bold text-sky-300">{n.title}</p>
                  <p className="mt-0.5 text-slate-400">{n.body}</p>
                </div>
              ))}
            </section>
          )}

          {/* Stop / Complete Actions */}
          <div className="flex flex-col gap-2.5 sm:flex-row">
            <button
              type="button"
              onClick={() => onStopJourney(true)}
              className="flex flex-1 items-center justify-center gap-2 rounded-2xl border border-emerald-500/40 bg-emerald-500/15 py-3.5 text-sm font-bold text-emerald-300 transition hover:bg-emerald-500/25"
            >
              <Flag className="h-4 w-4" />
              Reached Destination
            </button>
            <button
              type="button"
              onClick={() => onStopJourney(false)}
              className="flex flex-1 items-center justify-center gap-2 rounded-2xl border border-rose-500/40 bg-rose-500/15 py-3.5 text-sm font-bold text-rose-300 transition hover:bg-rose-500/25"
            >
              <OctagonX className="h-4 w-4" />
              Stop Journey
            </button>
          </div>
        </div>

        {/* Right Column: Interactive Map + Station Progress Tracker */}
        <div className="space-y-4 lg:col-span-7">
          <RouteMap
            route={session.route}
            currentStepIndex={session.currentStepIndex}
            liveLocation={liveLoc}
          />

          <section className="glass-card rounded-3xl p-4 sm:p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Station Progress Tracker
              </h2>
              <span className="text-[11px] text-slate-400">Tap &ldquo;I&apos;m here&rdquo; to sync</span>
            </div>
            <StationTimeline
              route={session.route}
              currentStepIndex={session.currentStepIndex}
              lastConfirmedStepIndex={session.lastConfirmedStepIndex}
              leadStops={session.leadStops}
              onConfirmStation={onConfirmStation}
            />
          </section>
        </div>
      </div>
    </div>
  );
}
