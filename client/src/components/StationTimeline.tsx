import { ArrowRightLeft, CheckCircle2, MapPin, Navigation } from 'lucide-react';
import type { PlannedRoute } from '../types/metro';

interface StationTimelineProps {
  route: PlannedRoute;
  currentStepIndex: number;
  lastConfirmedStepIndex: number;
  leadStops: number;
  onConfirmStation?: (stepIndex: number) => void;
}

export function StationTimeline({
  route,
  currentStepIndex,
  lastConfirmedStepIndex,
  leadStops,
  onConfirmStation,
}: StationTimelineProps) {
  const alertTriggerIndex = Math.max(0, route.steps.length - 1 - leadStops);

  return (
    <div className="space-y-0">
      {route.steps.map((step, idx) => {
        const isCurrent = idx === currentStepIndex;
        const isPassed = idx < currentStepIndex;
        const isDestination = idx === route.steps.length - 1;
        const isAlertZone = idx === alertTriggerIndex && !isDestination;
        const isLast = idx === route.steps.length - 1;

        return (
          <div key={`${step.stepIndex}-${step.stationId}-${step.lineId}`} className="relative flex gap-3.5 pb-4">
            {/* Vertical connector */}
            {!isLast && (
              <div
                className="absolute top-6 bottom-0 left-[13px] w-[3px] rounded-full"
                style={{
                  backgroundColor: route.steps[idx + 1].isInterchangeFromPrevious
                    ? '#94A3B8'
                    : route.steps[idx + 1].lineColorHex,
                  opacity: isPassed ? 0.3 : 0.9,
                }}
              />
            )}

            {/* Node dot */}
            <div className="relative z-10 mt-1 flex h-7 w-7 shrink-0 items-center justify-center">
              {isCurrent && (
                <span className="animate-pulse-ring absolute inset-0 rounded-full bg-sky-400/50" />
              )}
              <div
                className={`flex h-6 w-6 items-center justify-center rounded-full border-2 transition ${
                  isCurrent
                    ? 'border-sky-300 bg-sky-500 text-white shadow-md shadow-sky-500/40'
                    : isDestination
                      ? 'border-violet-300 bg-violet-600 text-white'
                      : isPassed
                        ? 'border-slate-500/50 bg-slate-500/20 text-slate-400'
                        : 'bg-white dark:bg-[#0D1123]'
                }`}
                style={
                  !isCurrent && !isDestination && !isPassed
                    ? { borderColor: step.lineColorHex }
                    : undefined
                }
              >
                {isCurrent ? (
                  <Navigation className="h-3 w-3" />
                ) : isDestination ? (
                  <MapPin className="h-3 w-3" />
                ) : isPassed ? (
                  <CheckCircle2 className="h-3 w-3" />
                ) : (
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: step.lineColorHex }}
                  />
                )}
              </div>
            </div>

            {/* Station details */}
            <div
              className={`flex-1 rounded-xl px-3 py-2 transition ${
                isCurrent
                  ? 'border border-sky-500/40 bg-sky-500/10'
                  : isAlertZone
                    ? 'border border-amber-500/30 bg-amber-500/10'
                    : isPassed
                      ? 'opacity-55'
                      : 'hover:bg-slate-900/5 dark:hover:bg-white/5'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-semibold tracking-tight">{step.stationName}</span>
                    {isCurrent && (
                      <span className="rounded-md bg-sky-500 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                        {idx <= lastConfirmedStepIndex ? 'Confirmed' : 'Estimated'}
                      </span>
                    )}
                    {isAlertZone && (
                      <span className="rounded-md bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-amber-400">
                        Alert Stop ({leadStops} before dest)
                      </span>
                    )}
                    {isDestination && (
                      <span className="rounded-md bg-violet-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-violet-400">
                        Destination
                      </span>
                    )}
                  </div>

                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {step.lineName} • {step.isUnderground ? 'Underground' : 'Elevated'} •{' '}
                    <span className="tabular-nums">~{step.minutesFromStart} min</span>
                  </p>

                  {step.isInterchangeFromPrevious && (
                    <div className="mt-2 flex items-start gap-2 rounded-lg border border-blue-500/25 bg-blue-500/10 p-2 text-xs text-blue-300">
                      <ArrowRightLeft className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-400" />
                      <span>{step.interchangeInstructions}</span>
                    </div>
                  )}
                </div>

                {onConfirmStation && idx > currentStepIndex && (
                  <button
                    type="button"
                    onClick={() => onConfirmStation(idx)}
                    className="shrink-0 rounded-lg border border-slate-300/20 px-2.5 py-1 text-[11px] font-medium text-slate-600 transition hover:border-blue-500 hover:text-blue-400 dark:text-slate-300"
                  >
                    I&apos;m here
                  </button>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
