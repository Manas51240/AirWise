import type { RecommendationBundle, SelectedLocation } from '../../../src/types/airwise.js';

/**
 * Generates an honest, rule-based household briefing when Gemini is unconfigured.
 */
export function buildDeterministicExplanationFallback(
  bundle: RecommendationBundle,
  location: SelectedLocation | null
): string {
  const city = location?.name ?? 'your location';
  const topActions = bundle.sections
    .flatMap((s) => s.recommendations)
    .slice(0, 3)
    .map((r) => `• ${r.title} (${r.costTier.replace(/_/g, ' ')}): ${r.action}`)
    .join('\n');

  const windowNote = bundle.cleanAirWindow
    ? `\nCleanest 24h Local Window: ${bundle.cleanAirWindow.summary}`
    : '';

  return [
    `Deterministic Briefing (Gemini API key not configured — showing verified rule-engine summary for ${city})`,
    `Scenario: ${bundle.scenarioTitle} | ${bundle.scaleName}: ${bundle.aqiValue ?? 'N/A'} (${bundle.aqiCategory}).`,
    `Priority Actions:\n${topActions}${windowNote}`,
    `Impact Note: These steps reduce household particulate inhalation and personal commute emissions (estimated from EPA/WHO and DEFRA models). Consult a clinician for any respiratory symptoms.`,
  ].join('\n\n');
}

/**
 * Generates an intent-matched deterministic chat reply when Gemini is unconfigured.
 */
export function buildDeterministicChatFallback(
  userMessage: string,
  bundle: RecommendationBundle,
  location: SelectedLocation | null
): string {
  if (!bundle.reliable) {
    return `Live guidance is paused: ${
      bundle.unavailableReason ?? 'Environmental telemetry is unavailable or stale.'
    } Please refresh live air-quality telemetry before making outdoor decisions.`;
  }

  const lower = userMessage.toLowerCase();
  const city = location?.name ?? 'your city';

  if (/(window|ventilat|open|air out)/.test(lower) && bundle.cleanAirWindow) {
    return `For ${city} (${bundle.scaleName}: ${bundle.aqiValue ?? 'N/A'}, ${bundle.aqiCategory}), the cleanest forecast window in the next 24 hours is ${bundle.cleanAirWindow.summary}. Keep windows closed during peak haze and air out briefly only during that dip.`;
  }

  if (/(indoor|hepa|box|fan|diy|cook|clean|plant)/.test(lower)) {
    const indoor = bundle.sections.find((s) => s.period === 'indoor')?.recommendations ?? [];
    return `Indoor Air Plan for ${city} (${bundle.aqiCategory}):\n${indoor
      .map((r) => `• ${r.title}: ${r.action}`)
      .join(
        '\n'
      )}\n(Note: Mechanical MERV-13/HEPA filtration works; houseplants do not meaningfully remove PM2.5.)`;
  }

  if (/(commute|walk|cycle|bike|carpool|bus|transit|travel)/.test(lower)) {
    const commute = bundle.sections.find((s) => s.period === 'commute')?.recommendations ?? [];
    return `Commute Guidance for ${city} (${bundle.scaleName}: ${bundle.aqiValue ?? 'N/A'}):\n${commute
      .map((r) => `• ${r.action} (${r.community_impact})`)
      .join('\n')}`;
  }

  return buildDeterministicExplanationFallback(bundle, location);
}
