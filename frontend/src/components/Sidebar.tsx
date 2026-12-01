import React from "react";
import {
  BookOpen,
  Building2,
  ChartSpline,
  LayoutGrid,
  Map as MapIcon,
  MapPinPlus,
  PanelLeftClose,
  PanelLeftOpen,
  X,
} from "lucide-react";
import { Wordmark } from "./Logo";
import { cx } from "./ui";

export type ViewId =
  | "overview"
  | "india-map"
  | "prediction"
  | "recommendations"
  | "stations"
  | "about";

type NavItem = { id: ViewId; label: string; icon: React.ComponentType<{ className?: string }> };

export const PRIMARY_NAV: NavItem[] = [
  { id: "overview", label: "Overview", icon: LayoutGrid },
  { id: "india-map", label: "India Charging Map", icon: MapIcon },
  { id: "prediction", label: "Demand Prediction", icon: ChartSpline },
  { id: "recommendations", label: "Location Recommendations", icon: MapPinPlus },
  { id: "stations", label: "Station Analysis", icon: Building2 },
];

export const SECONDARY_NAV: NavItem[] = [
  { id: "about", label: "About & Methodology", icon: BookOpen },
];

export type ApiStatus = "checking" | "online" | "offline";

function NavButton({
  item,
  active,
  collapsed,
  onSelect,
}: {
  item: NavItem;
  active: boolean;
  collapsed: boolean;
  onSelect: (id: ViewId) => void;
}) {
  const Icon = item.icon;
  return (
    <li>
      <button
        type="button"
        onClick={() => onSelect(item.id)}
        aria-current={active ? "page" : undefined}
        title={collapsed ? item.label : undefined}
        className={cx(
          "group relative flex w-full items-center gap-3 rounded-md py-2 text-left text-sm transition-all duration-200",
          collapsed ? "justify-center px-0" : "px-3",
          active
            ? "bg-surface font-medium text-ink shadow-soft ring-1 ring-line"
            : "text-ink-soft hover:bg-[#F1EFEA] hover:text-ink"
        )}
      >
        {active && !collapsed && (
          <span
            className="absolute left-0 top-1/2 h-4 w-[3px] -translate-y-1/2 rounded-r bg-forest"
            aria-hidden="true"
          />
        )}
        <Icon
          className={cx(
            "h-[18px] w-[18px] shrink-0 transition-colors",
            active ? "text-forest" : "text-ink-muted group-hover:text-ink-soft"
          )}
        />
        {!collapsed && <span className="truncate">{item.label}</span>}
        {collapsed && <span className="sr-only">{item.label}</span>}
      </button>
    </li>
  );
}

export function Sidebar({
  active,
  onSelect,
  collapsed,
  onToggleCollapsed,
  mobileOpen,
  onCloseMobile,
  apiStatus,
}: {
  active: ViewId;
  onSelect: (id: ViewId) => void;
  collapsed: boolean;
  onToggleCollapsed: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  apiStatus: ApiStatus;
}) {
  const statusLabel =
    apiStatus === "online"
      ? "Backend connected"
      : apiStatus === "offline"
        ? "Backend unavailable"
        : "Connecting…";

  const content = (isMobile: boolean) => {
    const isCollapsed = collapsed && !isMobile;
    return (
      <div className="flex h-full flex-col">
        <div
          className={cx(
            "flex items-center pb-6 pt-5",
            isCollapsed ? "flex-col gap-4 px-3" : "justify-between px-5"
          )}
        >
          <button
            type="button"
            onClick={() => onSelect("overview")}
            className="rounded-md"
            aria-label="EVision home"
          >
            <Wordmark collapsed={isCollapsed} />
          </button>
          {isMobile ? (
            <button
              type="button"
              onClick={onCloseMobile}
              className="flex h-8 w-8 items-center justify-center rounded-md text-ink-muted hover:bg-[#F1EFEA] hover:text-ink"
              aria-label="Close navigation"
            >
              <X className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onToggleCollapsed}
              className="flex h-8 w-8 items-center justify-center rounded-md text-ink-muted transition-colors hover:bg-[#F1EFEA] hover:text-ink"
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            >
              {collapsed ? (
                <PanelLeftOpen className="h-4 w-4" />
              ) : (
                <PanelLeftClose className="h-4 w-4" />
              )}
            </button>
          )}
        </div>

        <nav aria-label="Main" className={cx("flex-1 overflow-y-auto", isCollapsed ? "px-3" : "px-3")}>
          {!isCollapsed && (
            <p className="mb-2 px-3 text-[11px] font-medium uppercase tracking-[0.14em] text-ink-muted">
              Workspace
            </p>
          )}
          <ul className="flex flex-col gap-0.5">
            {PRIMARY_NAV.map((item) => (
              <NavButton
                key={item.id}
                item={item}
                active={active === item.id}
                collapsed={isCollapsed}
                onSelect={onSelect}
              />
            ))}
          </ul>
        </nav>

        <div className={cx("border-t border-line pb-4 pt-3", isCollapsed ? "px-3" : "px-3")}>
          <ul className="flex flex-col gap-0.5">
            {SECONDARY_NAV.map((item) => (
              <NavButton
                key={item.id}
                item={item}
                active={active === item.id}
                collapsed={isCollapsed}
                onSelect={onSelect}
              />
            ))}
          </ul>
          <div
            className={cx(
              "mt-3 flex items-center gap-2 text-xs text-ink-muted",
              isCollapsed ? "justify-center" : "px-3"
            )}
            role="status"
            title={statusLabel}
          >
            <span className="relative flex h-2 w-2">
              {apiStatus === "online" && (
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-sage-deep opacity-40" />
              )}
              <span
                className={cx(
                  "relative inline-flex h-2 w-2 rounded-full",
                  apiStatus === "online"
                    ? "bg-sage-deep"
                    : apiStatus === "offline"
                      ? "bg-peach-deep"
                      : "bg-ink-muted"
                )}
              />
            </span>
            {isCollapsed ? <span className="sr-only">{statusLabel}</span> : statusLabel}
          </div>
        </div>
      </div>
    );
  };

  return (
    <>
      <aside
        className={cx(
          "fixed inset-y-0 left-0 z-40 hidden border-r border-line bg-[#F6F5F0] transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] lg:block",
          collapsed ? "w-[76px]" : "w-[272px]"
        )}
      >
        {content(false)}
      </aside>

      <div
        className={cx(
          "fixed inset-0 z-[1100] lg:hidden",
          mobileOpen ? "pointer-events-auto" : "pointer-events-none"
        )}
        aria-hidden={!mobileOpen}
      >
        <div
          className={cx(
            "absolute inset-0 bg-ink/20 backdrop-blur-[2px] transition-opacity duration-300",
            mobileOpen ? "opacity-100" : "opacity-0"
          )}
          onClick={onCloseMobile}
        />
        <aside
          className={cx(
            "absolute inset-y-0 left-0 w-[284px] max-w-[85vw] border-r border-line bg-[#F6F5F0] shadow-lift transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]",
            mobileOpen ? "translate-x-0" : "-translate-x-full"
          )}
        >
          {content(true)}
        </aside>
      </div>
    </>
  );
}
