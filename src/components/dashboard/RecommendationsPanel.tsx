import { useState } from 'react';
import { Sparkles, AlertTriangle, Clock, CheckCircle2 } from 'lucide-react';
import type {
  CostTier,
  RecommendationBundle,
  RecommendationExplanationResponse,
} from '../../types/airwise';
import { CostTierBadge, SeverityBadge } from '../SeverityBadge';

interface RecommendationsPanelProps {
  bundle: RecommendationBundle | null;
  loading: boolean;
  explanation: RecommendationExplanationResponse | null;
  explaining: boolean;
  explainError: string;
  onExplainPlan: () => void;
}

export function RecommendationsPanel({
  bundle,
  loading,
  explanation,
  explaining,
  explainError,
  onExplainPlan,
}: RecommendationsPanelProps) {
  const [costFilter, setCostFilter] = useState<'all' | CostTier>('all');

  if (loading && !bundle) {
    return (
      <div
        className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-600"
        role="status"
      >
        Evaluating live telemetry and building your family daily plan...
      </div>
    );
  }

  if (!bundle) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
        Select a city or refresh telemetry to generate your daily routine plan.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <SeverityBadge severity={bundle.severity} label={bundle.aqiCategory} />
              <span className="text-xs font-medium text-slate-600">
                Confidence:{' '}
                <strong className="capitalize">{bundle.dataValidation.confidence}</strong>
              </span>
            </div>
            <h2 className="text-xl font-bold text-slate-900">{bundle.scenarioTitle}</h2>
            <p className="text-xs text-slate-600">{bundle.decisionBasis}</p>
          </div>

          <button
            type="button"
            onClick={onExplainPlan}
            disabled={explaining}
            aria-busy={explaining}
            className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
          >
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            <span>{explaining ? 'Generating Briefing...' : 'Explain Impact & Plan (AI)'}</span>
          </button>
        </div>

        {bundle.cleanAirWindow && (
          <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-teal-200 bg-teal-50 p-3.5 text-xs text-teal-950">
            <Clock className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" aria-hidden="true" />
            <div>
              <p className="font-semibold">Cleanest 24-Hour Local Window</p>
              <p className="mt-0.5">{bundle.cleanAirWindow.summary}</p>
            </div>
          </div>
        )}

        {bundle.weatherModifiers.length > 0 && (
          <ul className="mt-3 space-y-1 text-xs text-slate-700">
            {bundle.weatherModifiers.map((mod) => (
              <li key={mod} className="flex items-start gap-1.5">
                <CheckCircle2
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-700"
                  aria-hidden="true"
                />
                <span>{mod}</span>
              </li>
            ))}
          </ul>
        )}

        {bundle.dataValidation.warnings.length > 0 && (
          <div
            role="status"
            className="mt-3 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div>{bundle.dataValidation.warnings.join(' · ')}</div>
          </div>
        )}

        {explainError && (
          <p role="alert" className="mt-3 text-xs text-rose-700">
            {explainError}
          </p>
        )}

        {explanation && (
          <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold uppercase tracking-wider text-teal-800">
                Plain-Language Household Briefing
              </p>
              <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 border border-slate-200">
                Source:{' '}
                {explanation.provider === 'gemini'
                  ? `Gemini (${explanation.model})`
                  : explanation.provider}
              </span>
            </div>
            <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-800">
              {explanation.explanation}
            </p>
          </div>
        )}
      </section>

      {!bundle.reliable ? (
        <div
          role="alert"
          className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-950"
        >
          <p className="font-bold">Guidance Paused for Data Integrity</p>
          <p className="mt-1">{bundle.unavailableReason}</p>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-bold text-slate-900">
              Daily Low-Emission Routine &amp; Protection Plan
            </h3>
            <div
              role="group"
              aria-label="Filter recommendations by cost tier"
              className="flex flex-wrap gap-1.5"
            >
              {(
                [
                  ['all', 'All Tiers'],
                  ['free', 'Zero-Cost'],
                  ['low_cost_diy', 'Low-Cost DIY'],
                  ['equipment', 'Equipment'],
                ] as const
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setCostFilter(val)}
                  aria-pressed={costFilter === val}
                  className={`rounded-full border px-3 py-1 text-xs font-semibold ${
                    costFilter === val
                      ? 'border-teal-700 bg-teal-700 text-white'
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {bundle.sections.map((section) => {
            const visibleItems =
              costFilter === 'all'
                ? section.recommendations
                : section.recommendations.filter((r) => r.costTier === costFilter);
            if (visibleItems.length === 0) return null;

            return (
              <section
                key={section.period}
                aria-label={`${section.label} recommendations`}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <h4 className="text-base font-bold text-slate-900">{section.label}</h4>
                  <span className="text-xs font-medium text-slate-600">{section.timeWindow}</span>
                </div>

                <div className="mt-4 space-y-4">
                  {visibleItems.map((rec) => (
                    <article
                      key={rec.id}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h5 className="text-sm font-bold text-slate-900">{rec.title}</h5>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <CostTierBadge tier={rec.costTier} />
                          <span className="rounded-full border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-semibold uppercase text-slate-700">
                            {rec.priority}
                          </span>
                        </div>
                      </div>

                      <p className="mt-2 text-sm leading-relaxed text-slate-900">{rec.action}</p>

                      <dl className="mt-3 grid gap-2 border-t border-slate-200/80 pt-3 text-xs sm:grid-cols-3">
                        <div>
                          <dt className="font-semibold text-slate-700">Why it matters</dt>
                          <dd className="mt-0.5 text-slate-600">{rec.why_it_matters}</dd>
                        </div>
                        <div>
                          <dt className="font-semibold text-slate-700">Direct household impact</dt>
                          <dd className="mt-0.5 text-slate-600">{rec.household_impact}</dd>
                        </div>
                        <div>
                          <dt className="font-semibold text-slate-700">
                            Community &amp; sustainability ({rec.benefit_measurement_type})
                          </dt>
                          <dd className="mt-0.5 text-slate-600">{rec.community_impact}</dd>
                        </div>
                      </dl>
                    </article>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
