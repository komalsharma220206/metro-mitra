import { useMemo, useState } from 'react';
import { ArrowLeft, Search, X } from 'lucide-react';
import { LinePill } from '../components/LineBadge';
import type { NetworkMeta } from '../services/apiClient';
import type { StationSummary } from '../types/metro';

interface StationSearchScreenProps {
  title: string;
  stations: StationSummary[];
  lines: NetworkMeta['lines'];
  onSelect: (station: StationSummary) => void;
  onBack: () => void;
}

export function StationSearchScreen({
  title,
  stations,
  lines,
  onSelect,
  onBack,
}: StationSearchScreenProps) {
  const [query, setQuery] = useState('');
  const [selectedLineId, setSelectedLineId] = useState<string>('all');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return stations.filter((st) => {
      if (selectedLineId !== 'all' && !st.lines.some((l) => l.id === selectedLineId)) {
        return false;
      }
      if (!q) return true;
      const inName = st.name.toLowerCase().includes(q);
      const inAliases = st.aliases.some((a) => a.toLowerCase().includes(q));
      const inCity = st.city.toLowerCase().includes(q);
      return inName || inAliases || inCity;
    });
  }, [stations, query, selectedLineId]);

  return (
    <div className="flex flex-col px-4 pt-4 pb-8 sm:px-6 md:pt-7">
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
          <h1 className="text-lg font-bold tracking-tight sm:text-xl">{title}</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Search {stations.length} Delhi NCR stations or former names (e.g. CP, HUDA, Pitampura)
          </p>
        </div>
      </div>

      {/* Search box */}
      <div className="relative mt-4">
        <Search className="absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          type="text"
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Type station name, landmark, or city…"
          className="glass-card w-full rounded-2xl py-3 pr-10 pl-10 text-sm outline-none focus:border-blue-500"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label="Clear search"
            className="absolute top-1/2 right-3 -translate-y-1/2 text-slate-400 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Line Filter Chips */}
      <div className="mt-3 flex gap-1.5 overflow-x-auto pb-1 md:flex-wrap md:overflow-visible">
        <button
          type="button"
          onClick={() => setSelectedLineId('all')}
          className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold transition ${
            selectedLineId === 'all'
              ? 'bg-blue-600 text-white'
              : 'glass-card text-slate-500 dark:text-slate-300'
          }`}
        >
          All Lines
        </button>
        {lines.map((line) => {
          const active = selectedLineId === line.id;
          return (
            <button
              key={line.id}
              type="button"
              onClick={() => setSelectedLineId(active ? 'all' : line.id)}
              className={`shrink-0 rounded-full border px-3 py-1 text-xs font-semibold transition ${
                active ? 'ring-2 ring-white/50' : 'opacity-80 hover:opacity-100'
              }`}
              style={{
                backgroundColor: active ? line.colorHex : 'transparent',
                color: active ? line.textColorHex : undefined,
                borderColor: line.colorHex,
              }}
            >
              {line.name.replace(' Line', '')}
            </button>
          );
        })}
      </div>

      {/* Responsive Station Grid */}
      <div className="mt-4">
        {filtered.length === 0 ? (
          <div className="glass-card rounded-2xl p-6 text-center text-sm text-slate-400">
            No matching stations found for &ldquo;{query}&rdquo;.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((station) => (
              <button
                key={station.id}
                type="button"
                onClick={() => onSelect(station)}
                className="glass-card flex h-full flex-col justify-between rounded-2xl p-3.5 text-left transition hover:border-blue-500/50"
              >
                <div className="min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-semibold">{station.name}</span>
                    {station.lines.length > 1 && (
                      <span className="shrink-0 rounded-md bg-blue-500/15 px-1.5 py-0.5 text-[10px] font-bold text-blue-400">
                        Interchange
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                    {station.city} • {station.isUnderground ? 'Underground' : 'Elevated'}
                    {station.aliases.length > 0 ? ` • aka ${station.aliases.join(', ')}` : ''}
                  </p>
                </div>
                <div className="mt-2.5 flex flex-wrap gap-1">
                  {station.lines.map((line) => (
                    <LinePill key={line.id} line={line} compact />
                  ))}
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
