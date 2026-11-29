import type {
  BudgetTier,
  CleanAirWindow,
  CostTier,
  DecisionScenarioId,
  PeriodRecommendationGroup,
  RecommendationItem,
  UserProfile,
} from '../../src/types/airwise.js';

export interface BuilderContext {
  scenario: DecisionScenarioId;
  isSevere: boolean;
  isPoor: boolean;
  isElevated: boolean;
  stagnantInversion: boolean;
  sensitiveLabel: string;
  cleanAirWindow: CleanAirWindow | null;
  profile: UserProfile | null;
}

const BUDGET_TIER_RANK: Record<BudgetTier, Record<CostTier, number>> = {
  zero_cost_first: { free: 0, low_cost_diy: 1, equipment: 2 },
  low_cost_diy: { low_cost_diy: 0, free: 1, equipment: 2 },
  all_options: { equipment: 0, low_cost_diy: 1, free: 2 },
};

function orderByBudget(items: RecommendationItem[], budget: BudgetTier): RecommendationItem[] {
  const rank = BUDGET_TIER_RANK[budget];
  return [...items].sort((a, b) => rank[a.costTier] - rank[b.costTier]);
}

function buildMorningRecommendations(ctx: BuilderContext): RecommendationItem[] {
  const hasCrossVent = ctx.profile?.indoorFacilities.includes('cross_ventilation') ?? false;
  const windowHint = ctx.cleanAirWindow
    ? ` Target your brief 15-minute airing around ${ctx.cleanAirWindow.localTimeLabel} when forecast pollution dips.`
    : '';

  return [
    {
      id: 'morning-ventilation-timing',
      title: ctx.isElevated
        ? 'Hold Morning Window Opening Until Midday Dip'
        : 'Morning Cross-Ventilation Check',
      priority: ctx.isElevated ? 'critical' : 'recommended',
      category: 'routine',
      costTier: 'free',
      action: ctx.isElevated
        ? `Keep exterior windows closed during early morning smog peaks.${windowHint}`
        : `Open windows for 20–30 minutes${
            hasCrossVent ? ' using cross-ventilation' : ''
          } before peak traffic builds.`,
      why_it_matters: ctx.stagnantInversion
        ? 'Cool morning air traps overnight traffic and heating particulates in a shallow inversion layer.'
        : 'Diurnal pollution typically spikes during morning rush hour and settles midday.',
      household_impact: ctx.isElevated
        ? `Prevents morning outdoor PM2.5 spikes from entering living spaces used by ${ctx.sensitiveLabel}.`
        : 'Flushes overnight indoor CO2 and stale air with fresh outdoor air.',
      community_impact: 'Encourages synchronized neighborhood clean-air airing windows.',
      measurement_basis: 'EPA/WHO diurnal PM2.5 and thermal inversion guidance',
      benefit_measurement_type: 'estimated',
    },
  ];
}

function buildCommuteRecommendations(ctx: BuilderContext): RecommendationItem[] {
  const isRemote =
    ctx.profile?.workArrangement === 'remote' || ctx.profile?.commuteMethod === 'remote';

  if (isRemote) {
    return [
      {
        id: 'commute-remote-errands',
        title: 'Batch Local Errands into One Midday Trip',
        priority: 'recommended',
        category: 'commute',
        costTier: 'free',
        action: ctx.isElevated
          ? `Stay off peak-traffic roads for local errands; combine grocery or school pickups into one enclosed trip${
              ctx.cleanAirWindow ? ` near ${ctx.cleanAirWindow.localTimeLabel}` : ''
            }.`
          : 'Walk or cycle for short local errands under 4 km and batch vehicle trips to avoid cold-start emissions.',
        why_it_matters:
          'Cold-start vehicle trips emit disproportionately high particulates and NO2 per km.',
        household_impact: `Cuts roadside NO2/PM2.5 exposure for ${ctx.sensitiveLabel}.`,
        community_impact: 'Eliminates redundant neighborhood cold-start vehicle trips.',
        measurement_basis: 'DEFRA/IEA passenger emission factors',
        benefit_measurement_type: 'estimated',
      },
    ];
  }

  if (ctx.isElevated) {
    return [
      {
        id: 'commute-enclosed-low-emission',
        title: 'Switch from Solo Driving or Exposed Walking to Enclosed Transit/Carpool',
        priority: 'critical',
        category: 'commute',
        costTier: 'free',
        action: `Outdoor walking/cycling commutes are unsafe right now. Use enclosed public transit or a neighborhood carpool${
          ctx.profile?.commuteDistanceKm ? ` for your ${ctx.profile.commuteDistanceKm} km trip` : ''
        }, set car vents to recirculate, and wear a well-fitted N95/KF94 mask outdoors.`,
        why_it_matters:
          'Heavy breathing during active outdoor travel multiplies inhaled PM2.5 dose, while solo driving adds local tailpipe smog.',
        household_impact: `Lowers commuter particulate inhalation while keeping ${ctx.sensitiveLabel} protected.`,
        community_impact:
          'Each shared ride or transit trip cuts ~60–76% of per-passenger tailpipe CO2e and local NOx.',
        measurement_basis: 'US EPA AQI >= 101 active-travel guardrail & DEFRA emission factors',
        benefit_measurement_type: 'estimated',
      },
    ];
  }

  return [
    {
      id: 'commute-clean-shift',
      title: 'Prioritize Walking, Cycling, Transit, or Carpool',
      priority: 'recommended',
      category: 'commute',
      costTier: 'free',
      action:
        'Air quality supports active or shared travel today—swap solo car trips for walking, cycling, public transit, or carpooling.',
      why_it_matters:
        'Road transport is a leading urban source of NO2 and fine brake/exhaust particulates.',
      household_impact: 'Saves fuel cost while maintaining healthy daily movement.',
      community_impact:
        'Reduces local street-level congestion and cumulative neighborhood tailpipe emissions.',
      measurement_basis: 'DEFRA/IEA transport emission factors',
      benefit_measurement_type: 'estimated',
    },
  ];
}

function buildOutdoorRecommendations(ctx: BuilderContext): RecommendationItem[] {
  const title = ctx.isSevere
    ? 'Move All Exercise & Play Indoors'
    : ctx.isPoor
      ? `Restrict Strenuous Outdoor Activity for ${ctx.sensitiveLabel}`
      : 'Enjoy Planned Outdoor Activity Safely';

  const action = ctx.isSevere
    ? `Cancel outdoor workouts and park play for ${ctx.sensitiveLabel}. Choose indoor stretching or bodyweight movement and wear a snug N95/KF94 if essential outdoor travel is unavoidable.`
    : ctx.isPoor
      ? `Shorten outdoor time for ${ctx.sensitiveLabel}; move high-intensity exercise indoors and avoid busy arterial roads.`
      : ctx.scenario === 'SCENARIO_2_MODERATE'
        ? `Keep outdoor plans light-to-moderate and monitor ${ctx.sensitiveLabel} for coughing or shortness of breath.`
        : `Outdoor conditions are favorable for ${ctx.sensitiveLabel}—favor parks and side streets away from heavy traffic.`;

  return [
    {
      id: 'outdoor-exposure-plan',
      title,
      priority: ctx.isElevated ? 'critical' : 'recommended',
      category: 'exposure',
      costTier: 'free',
      action,
      why_it_matters:
        'Minute ventilation rises 3–5× during brisk exercise, pulling fine PM2.5 deeper into lung tissue.',
      household_impact: `Directly reduces acute respiratory irritation risk for ${ctx.sensitiveLabel}.`,
      community_impact: 'Helps schools and local clubs schedule safer outdoor hours.',
      measurement_basis: 'WHO/EPA respiratory exertion guidance',
      benefit_measurement_type: 'estimated',
    },
  ];
}

function buildIndoorRecommendations(ctx: BuilderContext): RecommendationItem[] {
  const hasHepa = ctx.profile?.indoorFacilities.includes('hepa_purifier') ?? false;
  const hasDiyBox = ctx.profile?.indoorFacilities.includes('diy_box_fan') ?? false;
  const hasExhaust = ctx.profile?.indoorFacilities.includes('kitchen_exhaust') ?? false;
  const solidFuel = ctx.profile?.heatingCookingFuel === 'mixed_solid_fuel';

  return [
    {
      id: 'indoor-source-control-free',
      title: 'Zero-Cost Indoor Source Control & Wet Cleaning',
      priority: ctx.isElevated ? 'critical' : 'recommended',
      category: 'indoor_air',
      costTier: 'free',
      action: `${
        hasExhaust
          ? 'Run your kitchen exhaust fan while cooking and for 15 minutes afterward.'
          : 'Crack a kitchen window briefly or cover pots while cooking to trap grease aerosols.'
      } Wet-mop floors instead of dry-sweeping, and avoid incense, candles, or indoor smoking.${
        solidFuel
          ? ' Transition away from wood/coal/solid-fuel indoor heating toward cleaner electric or well-vented options wherever possible.'
          : ''
      }`,
      why_it_matters:
        'Cooking fumes, incense, and resuspended floor dust routinely spike indoor PM2.5 above outdoor smog levels.',
      household_impact:
        'Eliminates the largest preventable indoor particulate sources at zero cost.',
      community_impact: 'Reduces residential smoke contribution to neighborhood winter haze.',
      measurement_basis: 'EPA indoor particulate source-control guidance',
      benefit_measurement_type: 'estimated',
    },
    {
      id: 'indoor-diy-corsi-rosenthal',
      title: hasHepa
        ? 'Run True HEPA Filtration on Continuous Medium Fan'
        : hasDiyBox
          ? 'Position Your DIY Box-Fan Filter in the Main Living/Sleeping Room'
          : 'Low-Cost DIY Hack: Build a Corsi-Rosenthal Box-Fan Filter + Seal Drafts',
      priority: ctx.isElevated ? 'critical' : 'optional',
      category: 'indoor_air',
      costTier: hasHepa ? 'equipment' : 'low_cost_diy',
      action: hasHepa
        ? 'Keep your True HEPA (H13) purifier running continuously in occupied bedrooms/living rooms and seal window/door gaps with rolled damp towels during peak haze.'
        : hasDiyBox
          ? 'Run your DIY MERV-13 box-fan filter centrally and seal obvious door/window gaps with weatherstripping or rolled towels during inversion hours.'
          : 'For a fraction of commercial purifier cost, tape MERV-13 furnace filters to a standard 20-inch box fan (Corsi-Rosenthal box) and seal leaky door/window gaps with weatherstripping.',
      why_it_matters:
        'Mechanical MERV-13/HEPA filtration physically captures fine PM2.5 particles (unlike potted houseplants, which do not meaningfully filter particulates).',
      household_impact:
        'Significantly lowers indoor PM2.5 concentration in bedrooms and family spaces.',
      community_impact:
        'Shareable DIY build workshops help entire apartment blocks afford clean indoor air.',
      measurement_basis: 'ASHRAE/EPA mechanical filtration & DIY box-fan efficacy studies',
      benefit_measurement_type: 'estimated',
    },
  ];
}

function buildEveningRecommendations(ctx: BuilderContext): RecommendationItem[] {
  return [
    {
      id: 'evening-community-bulletin',
      title: 'Evening Smog Check & Neighborhood No-Burn Pledge',
      priority: ctx.isElevated ? 'recommended' : 'optional',
      category: 'community',
      costTier: 'free',
      action:
        'Evening cooling increases inversion trapping—avoid burning garden leaves or household trash, prep tomorrow’s transit/carpool plan, and share your neighborhood Clean-Air Bulletin from the Community Hub.',
      why_it_matters:
        'Open biomass burning emits ~8.5 g of PM2.5 per kg burned directly at breathing height during calm winter evenings.',
      household_impact:
        'Keeps overnight bedroom infiltration lower while cooling drops air movement.',
      community_impact:
        'Coordinated no-burn evenings and school carpools measurably reduce neighborhood peak-hour emissions.',
      measurement_basis: 'EPA AP-42 biomass burning & community behavioral guidance',
      benefit_measurement_type: 'estimated',
    },
  ];
}

/**
 * Generates and cost-orders the 5 daily time-window recommendation sections.
 */
export function buildRecommendationSections(
  ctx: BuilderContext,
  budget: BudgetTier
): PeriodRecommendationGroup[] {
  return [
    {
      period: 'morning',
      label: 'Morning',
      timeWindow: '6:00 AM – 10:00 AM',
      recommendations: orderByBudget(buildMorningRecommendations(ctx), budget),
    },
    {
      period: 'commute',
      label: 'Commute & Errands',
      timeWindow: '8:00 AM – 6:00 PM',
      recommendations: orderByBudget(buildCommuteRecommendations(ctx), budget),
    },
    {
      period: 'outdoor',
      label: 'Outdoor & Exercise',
      timeWindow: 'Midday / Cleanest Window',
      recommendations: orderByBudget(buildOutdoorRecommendations(ctx), budget),
    },
    {
      period: 'indoor',
      label: 'Indoor Air Hacks',
      timeWindow: 'All Day (Cost-Tiered)',
      recommendations: orderByBudget(buildIndoorRecommendations(ctx), budget),
    },
    {
      period: 'evening',
      label: 'Evening & Community',
      timeWindow: '6:00 PM – 10:00 PM',
      recommendations: orderByBudget(buildEveningRecommendations(ctx), budget),
    },
  ];
}
