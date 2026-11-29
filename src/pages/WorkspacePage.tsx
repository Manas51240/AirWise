import { useRef, type KeyboardEvent } from 'react';
import {
  Activity,
  BarChart3,
  Bus,
  CalendarCheck,
  Home,
  MessageSquare,
  UserCog,
  Users,
} from 'lucide-react';
import { GeminiChatPanel } from '../components/chat/GeminiChatPanel';
import { CommunityHubModule } from '../components/dashboard/CommunityHubModule';
import { DashboardOverview } from '../components/dashboard/DashboardOverview';
import { EnvironmentalImpactModule } from '../components/dashboard/EnvironmentalImpactModule';
import { IndoorAirModule } from '../components/dashboard/IndoorAirModule';
import { RecommendationsPanel } from '../components/dashboard/RecommendationsPanel';
import { SustainableCommuteModule } from '../components/dashboard/SustainableCommuteModule';
import { OnboardingProfileForm } from '../components/forms/OnboardingProfileForm';
import type {
  AirQualityResponse,
  AqiScale,
  FilterMaintenanceState,
  ImpactRecord,
  RecommendationBundle,
  RecommendationExplanationResponse,
  SelectedLocation,
  UserProfile,
  WeatherResponse,
} from '../types/airwise';

export type WorkspaceTab =
  | 'overview'
  | 'plan'
  | 'indoor'
  | 'commute'
  | 'community'
  | 'impact'
  | 'assistant'
  | 'profile';

interface WorkspacePageProps {
  activeTab: WorkspaceTab;
  onSelectTab: (tab: WorkspaceTab) => void;
  location: SelectedLocation;
  airQuality: AirQualityResponse | null;
  weather: WeatherResponse | null;
  preferredScale: AqiScale;
  envLoading: boolean;
  envError: string;
  profile: UserProfile | null;
  recommendationBundle: RecommendationBundle | null;
  recLoading: boolean;
  explanation: RecommendationExplanationResponse | null;
  explaining: boolean;
  explainError: string;
  filterState: FilterMaintenanceState;
  impactRecords: ImpactRecord[];
  aiConfigured: boolean;
  onSelectLocation: (loc: SelectedLocation) => void;
  onRefreshEnv: () => void;
  onExplainPlan: () => void;
  onSaveFilterState: (next: FilterMaintenanceState) => void;
  onLogImpact: (rec: ImpactRecord) => void;
  onClearHistory: () => void;
  onSaveProfile: (profile: UserProfile) => void;
}

const TABS: Array<{ id: WorkspaceTab; label: string; icon: typeof Activity }> = [
  { id: 'overview', label: 'Live Air & Forecast', icon: Activity },
  { id: 'plan', label: 'Daily Plan', icon: CalendarCheck },
  { id: 'indoor', label: 'Indoor Hacks', icon: Home },
  { id: 'commute', label: 'Commute', icon: Bus },
  { id: 'community', label: 'Community Hub', icon: Users },
  { id: 'impact', label: 'Impact Log', icon: BarChart3 },
  { id: 'assistant', label: 'AI Assistant', icon: MessageSquare },
  { id: 'profile', label: 'Family Profile', icon: UserCog },
];

export function WorkspacePage(props: WorkspacePageProps) {
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const handleTabKeyDown = (idx: number, e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const delta = e.key === 'ArrowRight' ? 1 : -1;
    const nextIdx = (idx + delta + TABS.length) % TABS.length;
    props.onSelectTab(TABS[nextIdx].id);
    tabRefs.current[nextIdx]?.focus();
  };

  return (
    <div className="space-y-6">
      <h1 className="sr-only">AirWise Commons Action Workspace</h1>
      <div
        role="tablist"
        aria-label="AirWise workspace sections"
        className="flex flex-wrap gap-1.5 rounded-2xl border border-slate-200 bg-white p-2 shadow-xs"
      >
        {TABS.map((tab, idx) => {
          const Icon = tab.icon;
          const selected = props.activeTab === tab.id;
          return (
            <button
              key={tab.id}
              ref={(el) => {
                tabRefs.current[idx] = el;
              }}
              id={`tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls={`panel-${tab.id}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => props.onSelectTab(tab.id)}
              onKeyDown={(e) => handleTabKeyDown(idx, e)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition ${
                selected
                  ? 'bg-teal-700 text-white'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      <div
        id={`panel-${props.activeTab}`}
        role="tabpanel"
        aria-labelledby={`tab-${props.activeTab}`}
      >
        {props.activeTab === 'overview' && (
          <DashboardOverview
            location={props.location}
            airQuality={props.airQuality}
            weather={props.weather}
            preferredScale={props.preferredScale}
            loading={props.envLoading}
            error={props.envError}
            onSelectLocation={props.onSelectLocation}
            onRefresh={props.onRefreshEnv}
          />
        )}

        {props.activeTab === 'plan' && (
          <RecommendationsPanel
            bundle={props.recommendationBundle}
            loading={props.recLoading}
            explanation={props.explanation}
            explaining={props.explaining}
            explainError={props.explainError}
            onExplainPlan={props.onExplainPlan}
          />
        )}

        {props.activeTab === 'indoor' && (
          <IndoorAirModule
            airQuality={props.airQuality}
            profile={props.profile}
            filterState={props.filterState}
            onSaveFilterState={props.onSaveFilterState}
          />
        )}

        {props.activeTab === 'commute' && (
          <SustainableCommuteModule
            airQuality={props.airQuality}
            profile={props.profile}
            onLogImpact={props.onLogImpact}
          />
        )}

        {props.activeTab === 'community' && (
          <CommunityHubModule
            location={props.location}
            airQuality={props.airQuality}
            onLogImpact={props.onLogImpact}
          />
        )}

        {props.activeTab === 'impact' && (
          <EnvironmentalImpactModule
            records={props.impactRecords}
            onLogImpact={props.onLogImpact}
            onClearHistory={props.onClearHistory}
          />
        )}

        {props.activeTab === 'assistant' && (
          <GeminiChatPanel
            location={props.location}
            airQuality={props.airQuality}
            weather={props.weather}
            profile={props.profile}
            preferredScale={props.preferredScale}
            aiConfigured={props.aiConfigured}
          />
        )}

        {props.activeTab === 'profile' && (
          <OnboardingProfileForm
            initialProfile={props.profile}
            activeLocation={props.location}
            preferredScale={props.preferredScale}
            onSaveProfile={props.onSaveProfile}
          />
        )}
      </div>
    </div>
  );
}
