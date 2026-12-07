import type { ReactNode } from 'react';
import { Moon, Navigation, Search, Settings, Sun, TrainFront } from 'lucide-react';

interface ResponsiveShellProps {
  children: ReactNode;
  activeTab: 'home' | 'search' | 'live' | 'settings';
  hasActiveJourney: boolean;
  theme: 'dark' | 'light';
  onNavigate: (tab: 'home' | 'search' | 'live' | 'settings') => void;
  onToggleTheme: () => void;
}

export function ResponsiveShell({
  children,
  activeTab,
  hasActiveJourney,
  theme,
  onNavigate,
  onToggleTheme,
}: ResponsiveShellProps) {
  const navItems: Array<{ id: 'home' | 'search' | 'live' | 'settings'; label: string; icon: typeof TrainFront; show: boolean }> = [
    { id: 'home', label: 'Planner', icon: TrainFront, show: true },
    { id: 'search', label: 'Stations', icon: Search, show: true },
    { id: 'live', label: 'Live Trip', icon: Navigation, show: hasActiveJourney },
    { id: 'settings', label: 'Settings', icon: Settings, show: true },
  ];

  return (
    <div className="min-h-dvh pb-20 md:pb-8">
      {/* Desktop & Tablet Top Navigation Bar */}
      <nav className="sticky top-0 z-30 hidden border-b border-slate-400/15 bg-[var(--bg-primary)]/85 backdrop-blur-xl md:block">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-3">
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="flex items-center gap-3 text-left"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-violet-600 text-white shadow-md shadow-blue-600/25">
              <TrainFront className="h-5 w-5" />
            </div>
            <div>
              <span className="text-sm font-bold tracking-tight">Metro Reminder</span>
              <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                Delhi NCR Smart Arrival Companion
              </span>
            </div>
          </button>

          <div className="flex items-center gap-1.5">
            {navItems
              .filter((item) => item.show)
              .map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onNavigate(item.id)}
                    className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                      active
                        ? 'bg-blue-600 text-white shadow-sm'
                        : 'text-slate-600 hover:bg-slate-500/10 dark:text-slate-300'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{item.label}</span>
                  </button>
                );
              })}

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label="Toggle theme"
              className="ml-2 rounded-xl border border-slate-400/20 p-2 text-slate-500 transition hover:text-blue-400 dark:text-slate-300"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </nav>

      {/* Main Content */}
      <div className="mx-auto w-full max-w-6xl">{children}</div>

      {/* Mobile Bottom Tab Bar */}
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-400/15 bg-[var(--bg-elevated)]/92 backdrop-blur-xl md:hidden">
        <div className="mx-auto flex max-w-md items-center justify-around px-2 py-2">
          {navItems
            .filter((item) => item.show)
            .map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  className={`flex flex-col items-center gap-0.5 rounded-xl px-4 py-1.5 text-[11px] font-semibold transition ${
                    active ? 'text-blue-500' : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  <Icon className="h-5 w-5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
        </div>
      </nav>
    </div>
  );
}
