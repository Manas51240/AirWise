import { useEffect } from 'react';
import { X } from 'lucide-react';

interface InfoModalProps {
  open: boolean;
  onClose: () => void;
}

export function InfoModal({ open, onClose }: InfoModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="safety-modal-title"
        className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <h2 id="safety-modal-title" className="text-lg font-bold text-slate-900">
            Safety Guardrails, Data Integrity &amp; Methodology
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1 text-slate-600 hover:bg-slate-100"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-4 space-y-4 text-sm leading-relaxed text-slate-700">
          <section>
            <h3 className="font-semibold text-slate-900">1. Deterministic-First Grounding</h3>
            <p>
              All safety thresholds, scenario classifications, and outdoor activity blocks are computed
              deterministically on the server before Gemini AI is ever called. AI explanations cannot
              soften safety rules or invent AQI numbers.
            </p>
          </section>

          <section>
            <h3 className="font-semibold text-slate-900">2. Fail-Closed Data Verification</h3>
            <p>
              AirWise validates observation freshness (&le; 90 minutes), physical bounds, and weather
              consistency. If telemetry is missing, stale, or corrupted, guidance is paused rather than
              guessed.
            </p>
          </section>

          <section>
            <h3 className="font-semibold text-slate-900">3. Non-Medical Disclaimer</h3>
            <p>
              AirWise Commons provides public-health and environmental guidance aligned with WHO/EPA
              thresholds. It does not diagnose medical conditions or replace advice from a clinician.
            </p>
          </section>

          <section>
            <h3 className="font-semibold text-slate-900">4. Honest Impact Accounting</h3>
            <p>
              Commute and community CO₂e / PM2.5 savings are calculated using standard DEFRA, IEA,
              EMEP/EEA, and EPA AP-42 emission factors. They are explicitly labeled as{' '}
              <strong>estimated</strong> personal/community emissions avoided—not directly measured
              changes in city-wide ambient AQI.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
