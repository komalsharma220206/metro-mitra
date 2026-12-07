import { useEffect } from 'react';
import { TrainFront } from 'lucide-react';

interface SplashScreenProps {
  onFinish: () => void;
}

export function SplashScreen({ onFinish }: SplashScreenProps) {
  useEffect(() => {
    const timer = window.setTimeout(onFinish, 1400);
    return () => window.clearTimeout(timer);
  }, [onFinish]);

  return (
    <div
      onClick={onFinish}
      className="flex min-h-dvh cursor-pointer flex-col items-center justify-center bg-[#070914] px-6 text-white"
    >
      <div className="relative flex h-24 w-24 items-center justify-center rounded-3xl bg-gradient-to-br from-blue-600 via-indigo-600 to-violet-600 shadow-2xl shadow-blue-600/35">
        <span className="animate-pulse-ring absolute inset-0 rounded-3xl border border-blue-400/50" />
        <TrainFront className="animate-metro-glide h-12 w-12 text-white" />
      </div>

      <h1 className="mt-7 text-3xl font-bold tracking-tight">Metro Reminder</h1>
      <p className="mt-2 text-center text-sm text-slate-400">
        Delhi NCR Smart Destination &amp; Wake-Up Companion
      </p>

      <div className="mt-8 flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3.5 py-1.5 text-xs text-sky-300">
        <span className="h-2 w-2 rounded-full bg-emerald-400" />
        <span>DMRC • Noida Aqua • Rapid Metro Gurugram</span>
      </div>
    </div>
  );
}
