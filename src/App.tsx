import { lazy, Suspense, useState } from 'react';
import { InfoModal } from './components/InfoModal';
import { Navbar } from './components/Navbar';
import { useAirWiseWorkspace } from './hooks/useAirWiseWorkspace';
import { LandingPage } from './pages/LandingPage';
import type { WorkspaceTab } from './pages/WorkspacePage';

const WorkspacePage = lazy(() =>
  import('./pages/WorkspacePage').then((mod) => ({ default: mod.WorkspacePage }))
);

export function App() {
  const [view, setView] = useState<'landing' | 'workspace'>('landing');
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('overview');
  const [aboutOpen, setAboutOpen] = useState(false);

  const ws = useAirWiseWorkspace(() => setActiveTab('plan'));

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <Navbar
        view={view}
        onNavigate={setView}
        preferredScale={ws.preferredScale}
        onChangeScale={ws.handleChangeScale}
        onOpenAbout={() => setAboutOpen(true)}
      />

      <main id="main-content" className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
        {view === 'landing' ? (
          <LandingPage
            location={ws.location}
            airQuality={ws.airQuality}
            weather={ws.weather}
            preferredScale={ws.preferredScale}
            loading={ws.envLoading}
            error={ws.envError}
            onRefresh={() => void ws.refreshEnvironment(ws.location, true)}
            onEnterWorkspace={(tab) => {
              if (tab) setActiveTab(tab as WorkspaceTab);
              setView('workspace');
            }}
          />
        ) : (
          <Suspense
            fallback={
              <div
                className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-600"
                role="status"
              >
                Loading AirWise Action Workspace...
              </div>
            }
          >
            <WorkspacePage
              activeTab={activeTab}
              onSelectTab={setActiveTab}
              location={ws.location}
              airQuality={ws.airQuality}
              weather={ws.weather}
              preferredScale={ws.preferredScale}
              envLoading={ws.envLoading}
              envError={ws.envError}
              profile={ws.profile}
              recommendationBundle={ws.recommendationBundle}
              recLoading={ws.recLoading}
              explanation={ws.explanation}
              explaining={ws.explaining}
              explainError={ws.explainError}
              filterState={ws.filterState}
              impactRecords={ws.impactRecords}
              aiConfigured={ws.aiConfigured}
              onSelectLocation={ws.handleSelectLocation}
              onRefreshEnv={() => void ws.refreshEnvironment(ws.location, true)}
              onExplainPlan={() => void ws.handleExplainPlan()}
              onSaveFilterState={ws.handleSaveFilterState}
              onLogImpact={ws.handleLogImpact}
              onClearHistory={ws.handleClearHistory}
              onSaveProfile={ws.handleSaveProfile}
            />
          </Suspense>
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white py-4 text-center text-xs text-slate-600">
        <div className="mx-auto max-w-7xl px-4">
          AirWise Commons · Environmental guidance is informational and not a substitute for medical
          advice. Live telemetry via Open-Meteo.
        </div>
      </footer>

      <InfoModal open={aboutOpen} onClose={() => setAboutOpen(false)} />
    </div>
  );
}

export default App;
