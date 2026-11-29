import { Wind, ShieldCheck, Info } from 'lucide-react';
import type { AqiScale } from '../types/airwise';

interface NavbarProps {
  view: 'landing' | 'workspace';
  onNavigate: (view: 'landing' | 'workspace') => void;
  preferredScale: AqiScale;
  onChangeScale: (scale: AqiScale) => void;
  onOpenAbout: () => void;
}

export function Navbar({
  view,
  onNavigate,
  preferredScale,
  onChangeScale,
  onOpenAbout,
}: NavbarProps) {
  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-700 text-white">
            <Wind className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <span className="text-base font-bold tracking-tight text-slate-900">
              AirWise Commons
            </span>
            <p className="text-[11px] text-slate-600">
              Family &amp; Community Winter Smog Defense
            </p>
          </div>
        </div>

        <nav aria-label="Primary navigation" className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('landing')}
            aria-current={view === 'landing' ? 'page' : undefined}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${
              view === 'landing'
                ? 'bg-teal-700 text-white'
                : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            Overview
          </button>
          <button
            type="button"
            onClick={() => onNavigate('workspace')}
            aria-current={view === 'workspace' ? 'page' : undefined}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition ${
              view === 'workspace'
                ? 'bg-teal-700 text-white'
                : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            <span>Action Workspace</span>
          </button>

          <div
            role="group"
            aria-label="Preferred AQI scale"
            className="inline-flex rounded-lg border border-slate-300 bg-slate-50 p-0.5"
          >
            <button
              type="button"
              onClick={() => onChangeScale('us_aqi')}
              aria-pressed={preferredScale === 'us_aqi'}
              className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                preferredScale === 'us_aqi'
                  ? 'bg-white text-teal-900 shadow-xs'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              US EPA
            </button>
            <button
              type="button"
              onClick={() => onChangeScale('european_aqi')}
              aria-pressed={preferredScale === 'european_aqi'}
              className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                preferredScale === 'european_aqi'
                  ? 'bg-white text-teal-900 shadow-xs'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              EU AQI
            </button>
          </div>

          <button
            type="button"
            onClick={onOpenAbout}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            <Info className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Safety &amp; Methods</span>
          </button>
        </nav>
      </div>
    </header>
  );
}
