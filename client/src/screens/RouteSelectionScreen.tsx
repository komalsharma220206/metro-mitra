import { useState } from 'react';
import { ArrowLeft, ArrowRight, ArrowRightLeft, ChevronDown, ChevronUp, Clock, Layers } from 'lucide-react';
import { LinePill } from '../components/LineBadge';
import { RouteMap } from '../components/RouteMap';
import type { PlannedRoute } from '../types/metro';

interface RouteSelectionScreenProps {
  routes: PlannedRoute[];
  selectedRouteId: string;
  loading: boolean;
  error: string | null;
  onSelectRoute: (route: PlannedRoute) => void;
  onContinue: () => void;
  onBack: () => void;
}

export function RouteSelectionScreen({
  routes,
  selectedRouteId,
  loading,
  error,
  onSelectRoute,
  onContinue,
  onBack,
}: RouteSelectionScreenProps) {
  const [showSequence, setShowSequence] = useState(false);
  const selected = routes.find((r) => r.id === selectedRouteId) ?? routes[0];

  return (
    <div className="space-y-5 px-4 pt-4 pb-10 sm:px-6 md:pt-7">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back"
            className="glass-card rounded-xl p-2.5 text-slate-500 hover:text-blue-400 dark:text-slate-300"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div className="min-w-0">
            <h1 className="truncate text-lg font-bold tracking-tight sm:text-xl">Select Metro Route</h1>
            {selected && (
              <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                {selected.boardingStationName} → {selected.destinationStationName}
              </p>
            )}
          </div>
        </div>

        {!loading && !error && selected && (
          <button
            type="button"
            onClick={onContinue}
            className="hidden items-center gap-2 rounded-2xl bg-gradient-to-r from-blue-600 to-violet-600 px-5 py-2.5 text-xs font-bold text-white shadow-lg shadow-blue-600/25 transition hover:brightness-110 md:inline-flex"
          >
            <span>Configure Reminder</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        )}
      </div>

      {loading && (
        <div className="glass-card rounded-2xl p-6 text-center text-sm text-slate-400">
          Calculating optimal Delhi NCR metro corridors…
        </div>
      )}

      {error && (
        <div className="rounded-2xl border border-rose-500/30 bg-rose-500/15 p-4 text-sm text-rose-300">
          {error}
        </div>
      )}

      {!loading && !error && routes.length > 0 && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
          {/* Left Column: Route Options & Interchange Legs */}
          <div className="space-y-4 lg:col-span-5">
            <div className="space-y-2.5">
              {routes.map((route) => {
                const active = route.id === selected?.id;
                return (
                  <button
                    key={route.id}
                    type="button"
                    onClick={() => onSelectRoute(route)}
                    className={`glass-card w-full rounded-2xl p-4 text-left transition ${
                      active ? 'border-blue-500 ring-2 ring-blue-500/30' : 'hover:border-slate-400/35'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-lg bg-blue-500/15 px-2.5 py-0.5 text-[11px] font-bold text-blue-400">
                        {route.label}
                      </span>
                      <div className="flex items-center gap-3 text-xs font-semibold tabular-nums text-slate-400">
                        <span className="flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5" /> ~{route.totalMinutes} min
                        </span>
                        <span className="flex items-center gap-1">
                          <Layers className="h-3.5 w-3.5" /> {route.totalStops} stops
                        </span>
                      </div>
                    </div>

                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                      {route.linesInvolved.map((line) => (
                        <LinePill key={line.id} line={line} compact />
                      ))}
                      <span className="ml-auto text-xs text-slate-500 dark:text-slate-400">
                        {route.interchangeCount === 0
                          ? 'Direct train'
                          : `${route.interchangeCount} interchange${route.interchangeCount > 1 ? 's' : ''}`}
                      </span>
                    </div>

                    <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
                      Networks: {route.networksInvolved.join(' → ')}
                    </p>
                  </button>
                );
              })}
            </div>

            {selected && (
              <div className="glass-card space-y-3 rounded-2xl p-4">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Journey Breakdown &amp; Interchanges
                </h2>
                {selected.legs.map((leg, i) => (
                  <div key={`${leg.lineId}-${i}`} className="space-y-2">
                    <div className="flex items-start justify-between gap-2 rounded-xl bg-slate-500/5 p-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <LinePill
                            line={{
                              name: leg.lineName,
                              colorHex: leg.lineColorHex,
                              textColorHex: leg.lineTextColorHex,
                            }}
                            compact
                          />
                          <span className="text-xs font-medium text-slate-400">{leg.directionLabel}</span>
                        </div>
                        <p className="mt-1.5 text-sm font-semibold">
                          {leg.fromStationName} → {leg.toStationName}
                        </p>
                      </div>
                      <div className="shrink-0 text-right text-xs tabular-nums text-slate-400">
                        <p className="font-semibold">{leg.stopCount} stops</p>
                        <p>~{leg.estimatedMinutes} min</p>
                      </div>
                    </div>

                    {leg.interchangeAfter && (
                      <div className="flex items-start gap-2 rounded-xl border border-amber-500/25 bg-amber-500/10 p-3 text-xs">
                        <ArrowRightLeft className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                        <div>
                          <p className="font-bold text-amber-300">
                            Change at {leg.interchangeAfter.atStationName} → {leg.interchangeAfter.toLineName} (~
                            {leg.interchangeAfter.walkMinutes} min walk)
                          </p>
                          <p className="mt-0.5 text-slate-600 dark:text-slate-300">
                            {leg.interchangeAfter.instructions}
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Right Column: Interactive Map + Full Station Sequence */}
          {selected && (
            <div className="space-y-4 lg:col-span-7">
              <RouteMap route={selected} />

              <div className="glass-card space-y-3 rounded-2xl p-4">
                <button
                  type="button"
                  onClick={() => setShowSequence((v) => !v)}
                  className="flex w-full items-center justify-between rounded-xl border border-slate-400/15 px-3 py-2 text-xs font-semibold text-slate-400 hover:text-white lg:hidden"
                >
                  <span>Full Station Sequence ({selected.steps.length} stops)</span>
                  {showSequence ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                </button>

                <h3 className="hidden text-xs font-semibold uppercase tracking-wider text-slate-400 lg:block">
                  Full Station Sequence ({selected.steps.length} stops)
                </h3>

                <ol
                  className={`${
                    showSequence ? 'grid' : 'hidden lg:grid'
                  } max-h-72 grid-cols-1 gap-1.5 overflow-y-auto pr-1 text-xs sm:grid-cols-2`}
                >
                  {selected.steps.map((s) => (
                    <li
                      key={`${s.stepIndex}-${s.stationId}`}
                      className="flex items-center justify-between rounded-lg bg-slate-500/5 px-2.5 py-1.5"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: s.lineColorHex }}
                        />
                        <span className="truncate font-medium">{s.stationName}</span>
                      </span>
                      <span className="ml-2 shrink-0 text-[11px] text-slate-400">{s.lineName}</span>
                    </li>
                  ))}
                </ol>
              </div>

              <button
                type="button"
                onClick={onContinue}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-blue-600 to-violet-600 py-4 text-sm font-bold text-white shadow-xl shadow-blue-600/25 transition hover:brightness-110"
              >
                <span>Configure Reminder Mode</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
