import type { ConfidenceLevel, StationLineBadge } from '../types/metro';

export function LinePill({ line, compact = false }: { line: Pick<StationLineBadge, 'name' | 'colorHex' | 'textColorHex'>; compact?: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full font-medium tracking-tight shadow-xs ${
        compact ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs'
      }`}
      style={{ backgroundColor: line.colorHex, color: line.textColorHex }}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current opacity-85" />
      {line.name}
    </span>
  );
}

export function ConfidenceBadge({
  level,
  score,
}: {
  level: ConfidenceLevel;
  score: number;
}) {
  const styles: Record<ConfidenceLevel, { label: string; cls: string }> = {
    high: {
      label: 'High Confidence',
      cls: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
    },
    medium: {
      label: 'Estimated (Medium)',
      cls: 'bg-blue-500/15 text-blue-400 border-blue-500/30',
    },
    low: {
      label: 'Low Confidence',
      cls: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
    },
    uncertain: {
      label: 'Uncertain — Confirm Station',
      cls: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
    },
  };
  const cfg = styles[level];
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${cfg.cls}`}>
      <span className="h-2 w-2 rounded-full bg-current" />
      <span>{cfg.label}</span>
      <span className="tabular-nums opacity-75">({Math.round(score * 100)}%)</span>
    </span>
  );
}
