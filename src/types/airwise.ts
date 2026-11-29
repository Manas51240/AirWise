export type AqiScale = 'us_aqi' | 'european_aqi';

export type SeverityLevel = 'good' | 'moderate' | 'poor' | 'severe' | 'unknown';

export type DecisionScenarioId =
  | 'SCENARIO_1_GOOD'
  | 'SCENARIO_2_MODERATE'
  | 'SCENARIO_3_POOR'
  | 'SCENARIO_4_SEVERE'
  | 'UNAVAILABLE';

export type CommuteMethod =
  | 'private_vehicle'
  | 'carpool'
  | 'public_transit'
  | 'cycling'
  | 'walking'
  | 'remote';

export type WorkArrangement = 'on_site' | 'hybrid' | 'remote';

export type IndoorFacility =
  | 'hepa_purifier'
  | 'diy_box_fan'
  | 'kitchen_exhaust'
  | 'ac_recirculation'
  | 'cross_ventilation';

export type OutdoorPreference =
  | 'walking'
  | 'running_exercise'
  | 'school_commute'
  | 'playgrounds_parks';

export type BudgetTier = 'zero_cost_first' | 'low_cost_diy' | 'all_options';

export type HeatingCookingFuel = 'electric_induction' | 'lpg_piped_gas' | 'mixed_solid_fuel';

export type CostTier = 'free' | 'low_cost_diy' | 'equipment';

export type BenefitMeasurementType = 'estimated' | 'directly_measured';

export interface SelectedLocation {
  name: string;
  admin1?: string;
  country: string;
  countryCode: string;
  latitude: number;
  longitude: number;
  timezone: string;
}

export interface AqiReading {
  scale: AqiScale;
  scaleName: string;
  provider: string;
  value: number | null;
  category: string;
  severity: SeverityLevel;
  maxScaleLabel: string;
  isOfficialIndiaCpcb: boolean;
}

export interface PollutantReading {
  value: number | null;
  unit: string;
  label: string;
}

export interface HourlyAirQualityPoint {
  timeIso: string;
  localTimeLabel: string;
  localDateLabel: string;
  usAqi: number | null;
  europeanAqi: number | null;
  pm25: number | null;
  pm10: number | null;
}

export interface AirQualityResponse {
  provider: string;
  providerAdapter: 'open-meteo' | 'cpcb-adapter-ready';
  fetchedAt: string;
  observedAt: string | null;
  timezone: string;
  cached: boolean;
  stale: boolean;
  latitude: number;
  longitude: number;
  usAqi: AqiReading;
  europeanAqi: AqiReading;
  pollutants: {
    pm25: PollutantReading;
    pm10: PollutantReading;
    no2: PollutantReading;
    ozone: PollutantReading;
    co: PollutantReading;
  };
  hourly: HourlyAirQualityPoint[];
  missingFields: string[];
}

export type InversionRisk = 'low' | 'moderate' | 'high' | 'unknown';

export interface WeatherResponse {
  provider: string;
  fetchedAt: string;
  observedAt: string | null;
  timezone: string;
  cached: boolean;
  latitude: number;
  longitude: number;
  temperatureC: number | null;
  relativeHumidityPct: number | null;
  windSpeedKmh: number | null;
  weatherCode: number | null;
  weatherCondition: string;
  inversionRisk: InversionRisk;
}

export interface EnvironmentBundle {
  location: SelectedLocation;
  airQuality: AirQualityResponse | null;
  weather: WeatherResponse | null;
  errors: {
    airQuality?: string;
    weather?: string;
  };
}

export interface UserProfile {
  location: SelectedLocation;
  householdSize: number;
  hasChildren: boolean;
  hasOlderAdults: boolean;
  hasRespiratorySensitivity: boolean;
  budgetPreference: BudgetTier;
  heatingCookingFuel: HeatingCookingFuel;
  commuteMethod: CommuteMethod;
  commuteDistanceKm: number;
  workArrangement: WorkArrangement;
  outdoorPreferences: OutdoorPreference[];
  indoorFacilities: IndoorFacility[];
  preferredAqiScale: AqiScale;
  updatedAt: string;
}

export type DailyPeriod = 'morning' | 'commute' | 'outdoor' | 'indoor' | 'evening';

export interface RecommendationItem {
  id: string;
  title: string;
  priority: 'critical' | 'recommended' | 'optional';
  category: 'exposure' | 'indoor_air' | 'commute' | 'routine' | 'community';
  costTier: CostTier;
  action: string;
  why_it_matters: string;
  household_impact: string;
  community_impact: string;
  measurement_basis: string;
  benefit_measurement_type: BenefitMeasurementType;
}

export interface PeriodRecommendationGroup {
  period: DailyPeriod;
  label: string;
  timeWindow: string;
  recommendations: RecommendationItem[];
}

export interface DataValidationSummary {
  airQualityStatus: 'valid' | 'partial' | 'stale' | 'invalid' | 'unavailable';
  weatherStatus: 'valid' | 'conflicting' | 'invalid' | 'unavailable';
  confidence: 'high' | 'reduced' | 'unavailable';
  warnings: string[];
}

export interface CleanAirWindow {
  localTimeLabel: string;
  pm25: number | null;
  usAqi: number | null;
  europeanAqi: number | null;
  summary: string;
}

export interface RecommendationBundle {
  reliable: boolean;
  unavailableReason?: string;
  scenario: DecisionScenarioId;
  scenarioTitle: string;
  scaleUsed: AqiScale;
  scaleName: string;
  aqiValue: number | null;
  aqiCategory: string;
  severity: SeverityLevel;
  decisionBasis: string;
  generatedAt: string;
  dataValidation: DataValidationSummary;
  weatherModifiers: string[];
  cleanAirWindow: CleanAirWindow | null;
  safetyRulesLocked: string[];
  sections: PeriodRecommendationGroup[];
}

export type CommuteEmissionFactors = Record<Exclude<CommuteMethod, 'remote'>, number>;

export interface CommuteOptionEvaluation {
  method: Exclude<CommuteMethod, 'remote'>;
  label: string;
  emissionFactorGPerKm: number;
  tripDistanceKm: number;
  tripEmissionsKg: number;
  co2AvoidedVsCarKg: number;
  outdoorSuitable: boolean;
  suitabilityNote: string;
  recommended: boolean;
}

export interface CommuteCalculationResponse {
  distanceKm: number;
  roundTrip: boolean;
  effectiveDistanceKm: number;
  baselineCarEmissionsKg: number;
  recommendedMethod: Exclude<CommuteMethod, 'remote'>;
  aqiGuardrailTriggered: boolean;
  aqiGuardrailMessage: string;
  measurementNote: string;
  options: CommuteOptionEvaluation[];
}

export interface CommunityEstimateRequest {
  participatingHouseholds: number;
  avgCommuteDistanceKm: number;
  schoolCarpoolDaysPerWeek: number;
  cleanBurnAvoidedKgPerWeek: number;
  locationName?: string;
  usAqi?: number | null;
}

export interface CommunityEstimateResponse {
  participatingHouseholds: number;
  weeklyCarTripsAvoided: number;
  weeklyVehicleKmAvoided: number;
  weeklyCo2AvoidedKg: number;
  monthlyCo2AvoidedKg: number;
  weeklyLocalTailpipePm25AvoidedG: number;
  weeklyBiomassPm25AvoidedG: number;
  totalEstimatedPm25AvoidedG: number;
  bulletinText: string;
  methodologyNote: string;
}

export interface ImpactRecord {
  id: string;
  dateIso: string;
  actionType: 'commute_shift' | 'indoor_hack' | 'community_action';
  label: string;
  co2AvoidedKg: number;
  distanceKm?: number;
  mode?: Exclude<CommuteMethod, 'remote'>;
  measurementType: BenefitMeasurementType;
}

export interface FilterMaintenanceState {
  hasPurifier: boolean;
  modelLabel: string;
  installedDate: string;
  lifespanDays: number;
  dailyHours: number;
}

export interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface ChatRequest {
  message: string;
  history: ChatTurn[];
  location: SelectedLocation | null;
  profile: UserProfile | null;
  preferredScale: AqiScale;
  airQuality?: AirQualityResponse | null;
  weather?: WeatherResponse | null;
}

export interface ChatResponse {
  reply: string;
  scenario: DecisionScenarioId;
  reliable: boolean;
  model: string;
  provider: 'gemini' | 'deterministic-fallback' | 'deterministic-guard';
  safetyRulesApplied: string[];
}

export interface RecommendationExplanationResponse {
  explanation: string;
  scenario: DecisionScenarioId;
  reliable: boolean;
  model: string;
  provider: 'gemini' | 'deterministic-fallback' | 'deterministic-guard';
}
