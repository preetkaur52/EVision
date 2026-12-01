import { useCallback, useEffect, useState } from "react";
import { Menu } from "lucide-react";
import { api } from "./api";
import { AboutTab } from "./components/AboutTab";
import { DemandPredictionTab } from "./components/DemandPredictionTab";
import { PageErrorBoundary } from "./components/ErrorBoundary";
import { IndiaMapTab } from "./components/IndiaMapTab";
import { LogoMark } from "./components/Logo";
import { OverviewTab } from "./components/OverviewTab";
import { RecommendationsTab } from "./components/RecommendationsTab";
import { type ApiStatus, Sidebar, type ViewId } from "./components/Sidebar";
import { StationAnalysisTab } from "./components/StationAnalysisTab";
import { cx } from "./components/ui";

const VIEW_TITLES: Record<ViewId, string> = {
  overview: "Overview",
  "india-map": "India Charging Map",
  prediction: "Demand Prediction",
  recommendations: "Location Recommendations",
  stations: "Station Analysis",
  about: "About & Methodology",
};

export function App() {
  const [view, setView] = useState<ViewId>("overview");
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [apiStatus, setApiStatus] = useState<ApiStatus>("checking");

  useEffect(() => {
    api
      .getHealth()
      .then(() => setApiStatus("online"))
      .catch(() => setApiStatus("offline"));
  }, []);

  useEffect(() => {
    document.title = `${VIEW_TITLES[view]} · EVision`;
  }, [view]);

  const selectView = useCallback((id: ViewId) => {
    setView(id);
    setMobileOpen(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[1200] focus:rounded-md focus:bg-surface focus:px-3 focus:py-2 focus:text-sm focus:shadow-lift"
      >
        Skip to content
      </a>

      <Sidebar
        active={view}
        onSelect={selectView}
        collapsed={collapsed}
        onToggleCollapsed={() => setCollapsed((c) => !c)}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
        apiStatus={apiStatus}
      />

      <div
        className={cx(
          "transition-[padding] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]",
          collapsed ? "lg:pl-[76px]" : "lg:pl-[272px]"
        )}
      >
        <div className="sticky top-0 z-30 flex items-center gap-3 border-b border-line bg-canvas/90 px-4 py-3 backdrop-blur-md lg:hidden">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="flex h-9 w-9 items-center justify-center rounded-md border border-line bg-surface text-ink-soft"
            aria-label="Open navigation"
          >
            <Menu className="h-4 w-4" />
          </button>
          <LogoMark size={28} />
          <span className="text-base font-semibold tracking-tight">EVision</span>
          <span className="ml-auto truncate text-xs text-ink-muted">{VIEW_TITLES[view]}</span>
        </div>

        <main id="main" className="mx-auto w-full max-w-[1240px] px-5 pb-20 pt-8 sm:px-8 lg:px-12 lg:pt-12">
          {apiStatus === "offline" && (
            <div
              role="status"
              className="mb-8 flex flex-col gap-1 rounded-md border border-peach-deep/25 bg-peach/60 px-4 py-3 text-sm text-ink-soft sm:flex-row sm:items-center sm:gap-3"
            >
              <span className="font-medium text-ink">Preview mode</span>
              <span className="hidden h-3 w-px bg-peach-deep/30 sm:block" aria-hidden="true" />
              <span>
                The EVision API is not reachable, so live results are hidden. Start the FastAPI
                service to load real data.
              </span>
            </div>
          )}

          <div key={view} className="animate-page-in">
            <PageErrorBoundary label={VIEW_TITLES[view]}>
              {view === "overview" && <OverviewTab onNavigate={selectView} />}
              {view === "india-map" && <IndiaMapTab />}
              {view === "prediction" && <DemandPredictionTab />}
              {view === "recommendations" && <RecommendationsTab />}
              {view === "stations" && <StationAnalysisTab />}
              {view === "about" && <AboutTab />}
            </PageErrorBoundary>
          </div>
        </main>
      </div>
    </div>
  );
}

export default App;
