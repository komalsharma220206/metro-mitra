import { useMemo, useState } from 'react';
import { Compass, Map as MapIcon, Route as RouteIcon } from 'lucide-react';
import type { PlannedRoute } from '../types/metro';

interface RouteMapProps {
  route: PlannedRoute;
  currentStepIndex?: number;
  liveLocation?: {
    latitude: number;
    longitude: number;
    accuracyMeters?: number | null;
    speedKmh?: number | null;
  } | null;
  heightClass?: string;
}

export function RouteMap({
  route,
  currentStepIndex = 0,
  liveLocation = null,
  heightClass = 'h-56 sm:h-72 lg:h-96',
}: RouteMapProps) {
  const [viewMode, setViewMode] = useState<'geo' | 'schematic'>('geo');
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);

  const { geoPoints, livePoint } = useMemo(() => {
    const valid = route.steps.filter((s) => s.latitude != null && s.longitude != null);
    if (valid.length < 2) return { geoPoints: [], livePoint: null };

    let minLat = Infinity;
    let maxLat = -Infinity;
    let minLon = Infinity;
    let maxLon = -Infinity;
    for (const s of valid) {
      minLat = Math.min(minLat, s.latitude!);
      maxLat = Math.max(maxLat, s.latitude!);
      minLon = Math.min(minLon, s.longitude!);
      maxLon = Math.max(maxLon, s.longitude!);
    }

    const latSpan = Math.max(0.015, maxLat - minLat);
    const lonSpan = Math.max(0.015, maxLon - minLon);
    const width = 360;
    const height = 220;
    const pad = 28;

    const project = (lat: number, lon: number) => ({
      x: pad + ((lon - minLon) / lonSpan) * (width - pad * 2),
      y: height - pad - ((lat - minLat) / latSpan) * (height - pad * 2),
    });

    const points = route.steps.map((s) => {
      const lat = s.latitude ?? (minLat + maxLat) / 2;
      const lon = s.longitude ?? (minLon + maxLon) / 2;
      const { x, y } = project(lat, lon);
      return { step: s, x, y };
    });

    let projectedLive: { x: number; y: number } | null = null;
    if (liveLocation) {
      const raw = project(liveLocation.latitude, liveLocation.longitude);
      projectedLive = {
        x: Math.max(12, Math.min(width - 12, raw.x)),
        y: Math.max(12, Math.min(height - 12, raw.y)),
      };
    }

    return { geoPoints: points, livePoint: projectedLive };
  }, [route, liveLocation]);

  const activeStep = selectedIdx != null ? route.steps[selectedIdx] : route.steps[currentStepIndex];

  return (
    <div className="glass-card overflow-hidden rounded-2xl">
      <div className="flex items-center justify-between border-b border-slate-200/10 px-3.5 py-2.5">
        <div className="flex items-center gap-2 text-xs font-medium text-slate-400">
          <Compass className="h-3.5 w-3.5 text-blue-400" />
          <span>Delhi NCR Corridor View</span>
        </div>
        <div className="inline-flex rounded-lg bg-slate-900/10 p-0.5 dark:bg-white/5">
          <button
            type="button"
            onClick={() => setViewMode('geo')}
            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-medium transition ${
              viewMode === 'geo'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            <MapIcon className="h-3 w-3" /> Map
          </button>
          <button
            type="button"
            onClick={() => setViewMode('schematic')}
            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-medium transition ${
              viewMode === 'schematic'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            <RouteIcon className="h-3 w-3" /> Line
          </button>
        </div>
      </div>

      {viewMode === 'geo' ? (
        <div className={`relative w-full bg-slate-950/90 ${heightClass}`}>
          <svg viewBox="0 0 360 220" className="h-full w-full">
            <defs>
              <pattern id="grid" width="24" height="24" patternUnits="userSpaceOnUse">
                <path d="M 24 0 L 0 0 0 24" fill="none" stroke="rgba(148,163,184,0.08)" strokeWidth="0.7" />
              </pattern>
            </defs>
            <rect width="360" height="220" fill="url(#grid)" />

            {/* Route segments colored by line */}
            {geoPoints.slice(0, -1).map((pt, idx) => {
              const next = geoPoints[idx + 1];
              const isIx = next.step.isInterchangeFromPrevious;
              const isPassed = idx < currentStepIndex;
              return (
                <line
                  key={`${pt.step.stepIndex}-${next.step.stepIndex}`}
                  x1={pt.x}
                  y1={pt.y}
                  x2={next.x}
                  y2={next.y}
                  stroke={isIx ? '#E2E8F0' : next.step.lineColorHex}
                  strokeWidth={isIx ? 2.5 : 4.2}
                  strokeDasharray={isIx ? '3 3' : undefined}
                  strokeLinecap="round"
                  opacity={isPassed ? 0.45 : 0.95}
                />
              );
            })}

            {/* Station markers */}
            {geoPoints.map(({ step, x, y }) => {
              const isStart = step.stepIndex === 0;
              const isEnd = step.stepIndex === route.steps.length - 1;
              const isCurrent = step.stepIndex === currentStepIndex;
              const isIx = step.isInterchangeFromPrevious;

              return (
                <g
                  key={step.stepIndex}
                  className="cursor-pointer"
                  onClick={() => setSelectedIdx(step.stepIndex)}
                >
                  {isCurrent && (
                    <circle cx={x} cy={y} r={11} fill="#38BDF8" opacity={0.28}>
                      <animate attributeName="r" values="6;14;6" dur="2s" repeatCount="indefinite" />
                      <animate attributeName="opacity" values="0.5;0.05;0.5" dur="2s" repeatCount="indefinite" />
                    </circle>
                  )}
                  <circle
                    cx={x}
                    cy={y}
                    r={isStart || isEnd || isCurrent ? 5.5 : isIx ? 4.8 : 2.8}
                    fill={
                      isCurrent
                        ? '#38BDF8'
                        : isEnd
                          ? '#A855F7'
                          : isStart
                            ? '#22C55E'
                            : '#0F172A'
                    }
                    stroke={step.lineColorHex}
                    strokeWidth={isStart || isEnd || isCurrent || isIx ? 2.2 : 1.5}
                  />
                </g>
              );
            })}
            {/* Live GPS Passenger Location Pin */}
            {livePoint && (
              <g>
                <circle cx={livePoint.x} cy={livePoint.y} r={14} fill="#10B981" opacity={0.22}>
                  <animate attributeName="r" values="8;18;8" dur="1.8s" repeatCount="indefinite" />
                  <animate attributeName="opacity" values="0.35;0.06;0.35" dur="1.8s" repeatCount="indefinite" />
                </circle>
                <circle
                  cx={livePoint.x}
                  cy={livePoint.y}
                  r={5}
                  fill="#10B981"
                  stroke="#ECFDF5"
                  strokeWidth={2}
                />
              </g>
            )}
          </svg>

          {activeStep && (
            <div className="pointer-events-none absolute inset-x-2.5 bottom-2.5 flex items-center justify-between rounded-xl bg-slate-900/90 px-3 py-2 text-xs text-white backdrop-blur-md">
              <div className="min-w-0">
                <p className="truncate font-semibold">{activeStep.stationName}</p>
                <p className="truncate text-[11px] text-slate-300">
                  {activeStep.lineName} • {activeStep.isUnderground ? 'Underground' : 'Elevated / At-Grade'}
                  {liveLocation
                    ? ` • Live GPS ±${liveLocation.accuracyMeters ?? '?'}m${liveLocation.speedKmh != null ? ` (${liveLocation.speedKmh} km/h)` : ''}`
                    : ''}
                </p>
              </div>
              <span className="ml-2 shrink-0 rounded-md bg-white/10 px-2 py-0.5 text-[11px] tabular-nums">
                Stop {activeStep.stepIndex + 1}/{route.steps.length}
              </span>
            </div>
          )}
        </div>
      ) : (
        <div className="overflow-x-auto px-4 py-5">
          <div className="flex min-w-max items-center gap-1">
            {route.steps.map((step, idx) => {
              const isCurrent = idx === currentStepIndex;
              const isPassed = idx < currentStepIndex;
              const isLast = idx === route.steps.length - 1;
              return (
                <div key={step.stepIndex} className="flex items-center">
                  <button
                    type="button"
                    onClick={() => setSelectedIdx(idx)}
                    className="group flex w-24 flex-col items-center text-center"
                  >
                    <div
                      className={`flex h-6 w-6 items-center justify-center rounded-full border-2 text-[10px] font-bold transition ${
                        isCurrent
                          ? 'scale-115 border-sky-400 bg-sky-500 text-white shadow-md shadow-sky-500/40'
                          : isPassed
                            ? 'border-slate-500 bg-slate-700 text-slate-300'
                            : 'bg-white text-slate-900 dark:bg-slate-900 dark:text-white'
                      }`}
                      style={!isCurrent && !isPassed ? { borderColor: step.lineColorHex } : undefined}
                    >
                      {idx + 1}
                    </div>
                    <span
                      className={`mt-1.5 line-clamp-2 text-[11px] leading-tight ${
                        isCurrent ? 'font-bold text-sky-400' : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {step.stationName}
                    </span>
                  </button>
                  {!isLast && (
                    <div
                      className="h-1 w-6 rounded-full"
                      style={{
                        backgroundColor: route.steps[idx + 1].isInterchangeFromPrevious
                          ? '#94A3B8'
                          : route.steps[idx + 1].lineColorHex,
                        opacity: isPassed ? 0.35 : 0.9,
                      }}
                    />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
