import React, { useEffect, useRef, useState } from "react";
import { CircleMarker, MapContainer, Popup, TileLayer, useMap } from "react-leaflet";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Search, SlidersHorizontal } from "lucide-react";
import { api } from "../api";
import { ANIMATION_MS, CHART, axisProps, formatNumber, tooltipLabelStyle, tooltipStyle } from "../chartTheme";
import type {
  IndiaOperatorStat,
  IndiaOverview,
  IndiaRecommendation,
  IndiaStateStat,
  IndiaStationCompact,
} from "../types";
import { Legend, LivePlaceholder, PageHeader, Panel, ScopeNote, Skeleton, StatStrip, cx, placeholderStats } from "./ui";

const TIER_COLORS: Record<string, string> = {
  "Ultra-Fast (>60 kW)": CHART.peach,
  "Fast DC (22-60 kW)": CHART.forest,
  "Standard AC (<22 kW)": CHART.blue,
  Unspecified: CHART.muted,
};

const REC_COLOR = "#B3473A";

function MapAutoFit({
  selectedState,
  stateStats,
}: {
  selectedState: string;
  stateStats: IndiaStateStat[];
}) {
  const map = useMap();
  useEffect(() => {
    if (selectedState !== "ALL") {
      const st = stateStats.find((s) => s.state === selectedState);
      if (st) {
        map.flyTo([st.centroid_lat, st.centroid_lng], 7, { duration: 0.8 });
        return;
      }
    }
    map.flyTo([22.5, 79.0], 5, { duration: 0.8 });
  }, [selectedState, stateStats, map]);
  return null;
}

function useDebounced<T>(value: T, delay = 300): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return v;
}

export const IndiaMapTab: React.FC = () => {
  const [overview, setOverview] = useState<IndiaOverview | null>(null);
  const [states, setStates] = useState<IndiaStateStat[]>([]);
  const [operators, setOperators] = useState<IndiaOperatorStat[]>([]);
  const [filterOpts, setFilterOpts] = useState<{
    states: string[];
    operators: string[];
    power_tiers: string[];
  }>({ states: [], operators: [], power_tiers: [] });

  const [selectedState, setSelectedState] = useState("ALL");
  const [selectedOp, setSelectedOp] = useState("ALL");
  const [selectedTier, setSelectedTier] = useState("ALL");
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounced(search);
  const [showMoreFilters, setShowMoreFilters] = useState(false);
  const [showRecOverlay, setShowRecOverlay] = useState(false);
  const filtersRef = useRef<HTMLDivElement>(null);

  const [stations, setStations] = useState<IndiaStationCompact[]>([]);
  const [totalMatching, setTotalMatching] = useState(0);
  const [recs, setRecs] = useState<IndiaRecommendation[]>([]);
  const [loadingMap, setLoadingMap] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([api.getIndiaOverview(), api.getIndiaRecommendations("ALL", "ALL")])
      .then(([ov, recRes]) => {
        setOverview(ov.overview);
        setStates(ov.states);
        setOperators(ov.operators);
        setFilterOpts(ov.filters);
        setRecs(recRes.recommendations);
      })
      .catch((err) => setError(err.message));
  }, []);

  useEffect(() => {
    let active = true;
    setLoadingMap(true);
    api
      .getIndiaStations({
        state: selectedState,
        operator: selectedOp,
        power_tier: selectedTier,
        search: debouncedSearch,
        limit: 1800,
      })
      .then((res) => {
        if (!active) return;
        setStations(res.stations);
        setTotalMatching(res.total_matching);
        setLoadingMap(false);
      })
      .catch((err) => {
        if (active) {
          setError(err.message);
          setLoadingMap(false);
        }
      });
    return () => {
      active = false;
    };
  }, [selectedState, selectedOp, selectedTier, debouncedSearch]);

  useEffect(() => {
    if (!showMoreFilters) return;
    const onDown = (e: MouseEvent) => {
      if (filtersRef.current && !filtersRef.current.contains(e.target as Node)) {
        setShowMoreFilters(false);
      }
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setShowMoreFilters(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [showMoreFilters]);

  const activeExtraFilters =
    (selectedOp !== "ALL" ? 1 : 0) + (selectedTier !== "ALL" ? 1 : 0) + (showRecOverlay ? 1 : 0);

  return (
    <div className="space-y-10">
      <PageHeader
        eyebrow="Coverage"
        title="India charging map"
        description="Every public charging station in the Indian station dataset, plotted at its recorded coordinates. Filter by state, operator or charger speed."
      />

      <>
          {overview ? (
            <StatStrip
              items={[
                {
                  label: "Total stations",
                  value: formatNumber(overview.unique_stations),
                  hint: "Unique mapped locations",
                  tone: "powder",
                },
                {
                  label: "States & UTs",
                  value: formatNumber(overview.states_covered),
                  hint: `Across ${formatNumber(overview.cities_covered)} cities and towns`,
                  tone: "lavender",
                },
                {
                  label: "Fast chargers",
                  value: formatNumber(overview.fast_dc_stations),
                  hint: `${overview.fast_dc_share_of_known_pct}% of stations with a power rating`,
                  tone: "sage",
                },
              ]}
            />
          ) : error ? (
            <StatStrip
              items={placeholderStats([
                { label: "Total stations", tone: "powder" },
                { label: "States & UTs", tone: "lavender" },
                { label: "Fast chargers", tone: "sage" },
              ])}
            />
          ) : (
            <Skeleton className="h-[118px] w-full" />
          )}

          <section className="overflow-hidden rounded-lg border border-line bg-surface shadow-soft">
            <div className="flex flex-col gap-3 border-b border-line p-4 md:flex-row md:items-center">
              <div className="flex flex-1 flex-wrap items-center gap-2">
                <label className="sr-only" htmlFor="map-state">
                  State or UT
                </label>
                <select
                  id="map-state"
                  value={selectedState}
                  onChange={(e) => setSelectedState(e.target.value)}
                  className="field min-w-[180px]"
                >
                  <option value="ALL">All states & UTs</option>
                  {filterOpts.states.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>

                <div className="relative min-w-[200px] flex-1 md:max-w-xs">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
                  <label className="sr-only" htmlFor="map-search">
                    Search city or station
                  </label>
                  <input
                    id="map-search"
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search city or station"
                    className="field w-full pl-8"
                  />
                </div>

                <div className="relative" ref={filtersRef}>
                  <button
                    type="button"
                    aria-expanded={showMoreFilters}
                    onClick={() => setShowMoreFilters((v) => !v)}
                    className={cx(
                      "field inline-flex items-center gap-2 font-medium",
                      activeExtraFilters > 0 && "border-forest/40"
                    )}
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5 text-ink-soft" aria-hidden="true" />
                    Filters
                    {activeExtraFilters > 0 && (
                      <span className="rounded bg-forest px-1.5 text-[10px] font-semibold text-canvas">
                        {activeExtraFilters}
                      </span>
                    )}
                  </button>

                  {showMoreFilters && (
                    <div className="absolute left-0 top-11 z-[1000] w-72 space-y-4 rounded-lg border border-line bg-surface p-4 shadow-lift animate-page-in">
                      <div>
                        <label htmlFor="map-op" className="mb-1.5 block text-xs font-medium text-ink-soft">
                          Operator
                        </label>
                        <select id="map-op" value={selectedOp} onChange={(e) => setSelectedOp(e.target.value)} className="field w-full">
                          <option value="ALL">All operators</option>
                          {filterOpts.operators.map((op) => (
                            <option key={op} value={op}>
                              {op}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label htmlFor="map-tier" className="mb-1.5 block text-xs font-medium text-ink-soft">
                          Charger speed
                        </label>
                        <select id="map-tier" value={selectedTier} onChange={(e) => setSelectedTier(e.target.value)} className="field w-full">
                          <option value="ALL">All speeds</option>
                          {filterOpts.power_tiers.map((pt) => (
                            <option key={pt} value={pt}>
                              {pt}
                            </option>
                          ))}
                        </select>
                      </div>
                      <label className="flex cursor-pointer items-center gap-2.5 border-t border-line pt-3 text-sm text-ink-soft">
                        <input
                          type="checkbox"
                          checked={showRecOverlay}
                          onChange={(e) => setShowRecOverlay(e.target.checked)}
                          className="h-4 w-4 accent-[#263C35]"
                        />
                        Show recommended locations
                      </label>
                      {activeExtraFilters > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedOp("ALL");
                            setSelectedTier("ALL");
                            setShowRecOverlay(false);
                          }}
                          className="text-xs font-medium text-forest hover:underline"
                        >
                          Reset filters
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>

              <p className="tabular text-sm text-ink-muted" aria-live="polite">
                {error ? (
                  <span className="inline-flex items-center gap-2">
                    <span className="rounded bg-peach/70 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.12em] text-ink-soft">
                      Preview
                    </span>
                    Station markers unavailable
                  </span>
                ) : loadingMap ? (
                  "Loading stations…"
                ) : (
                  <>
                    Showing <span className="font-semibold text-ink">{formatNumber(stations.length)}</span> of{" "}
                    <span className="font-semibold text-ink">{formatNumber(totalMatching)}</span> stations
                  </>
                )}
              </p>
            </div>

            <div className="relative h-[560px]">
              <MapContainer center={[22.5, 79.0]} zoom={5} scrollWheelZoom={true} style={{ height: "100%", width: "100%" }}>
                <TileLayer
                  attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                  url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
                />
                <MapAutoFit selectedState={selectedState} stateStats={states} />

                {stations.map((st, idx) => (
                  <CircleMarker
                    key={`${st.la}-${st.ln}-${idx}`}
                    center={[st.la, st.ln]}
                    radius={selectedState === "ALL" ? 4 : 5.5}
                    pathOptions={{
                      color: "#ffffff",
                      fillColor: TIER_COLORS[st.pt] ?? CHART.muted,
                      fillOpacity: 0.9,
                      weight: 1,
                    }}
                  >
                    <Popup>
                      <div className="min-w-[210px] font-sans text-xs text-ink">
                        <div className="text-sm font-semibold">{st.n}</div>
                        <div className="text-ink-muted">
                          {st.c ? `${st.c}, ` : ""}
                          {st.s}
                        </div>
                        <dl className="mt-2 grid grid-cols-[auto,1fr] gap-x-3 gap-y-1 border-t border-line pt-2">
                          <dt className="text-ink-muted">Operator</dt>
                          <dd>{st.o}</dd>
                          <dt className="text-ink-muted">Power</dt>
                          <dd>{st.p ? `${st.p} kW` : "Not specified"}</dd>
                          <dt className="text-ink-muted">Connectors</dt>
                          <dd>{st.cn || "Standard"}</dd>
                          <dt className="text-ink-muted">Access</dt>
                          <dd>{st.ac}</dd>
                        </dl>
                      </div>
                    </Popup>
                  </CircleMarker>
                ))}

                {showRecOverlay &&
                  recs
                    .filter((r) => selectedState === "ALL" || r.state === selectedState)
                    .map((r) => (
                      <CircleMarker
                        key={`rec-${r.rank}`}
                        center={[r.lat, r.lng]}
                        radius={8}
                        pathOptions={{ color: "#ffffff", fillColor: REC_COLOR, fillOpacity: 0.9, weight: 2 }}
                      >
                        <Popup>
                          <div className="min-w-[210px] font-sans text-xs text-ink">
                            <div className="text-sm font-semibold">
                              #{r.rank} {r.location_name}, {r.state}
                            </div>
                            <p className="mt-1 text-ink-soft">{r.rationale}</p>
                          </div>
                        </Popup>
                      </CircleMarker>
                    ))}
              </MapContainer>

              <div className="pointer-events-none absolute bottom-6 left-3 z-[500] rounded-md border border-line bg-surface/95 px-3 py-2.5 shadow-soft backdrop-blur">
                <p className="mb-1.5 text-[10px] font-medium uppercase tracking-[0.12em] text-ink-muted">Charger speed</p>
                <ul className="space-y-1 text-xs text-ink-soft">
                  {Object.entries(TIER_COLORS).map(([label, color]) => (
                    <li key={label} className="flex items-center gap-2">
                      <span className="h-2 w-2 rounded-full" style={{ backgroundColor: color }} />
                      {label}
                    </li>
                  ))}
                  {showRecOverlay && (
                    <li className="flex items-center gap-2">
                      <span className="h-2.5 w-2.5 rounded-full ring-2 ring-white" style={{ backgroundColor: REC_COLOR }} />
                      Recommended location
                    </li>
                  )}
                </ul>
              </div>
            </div>
          </section>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <Panel title="Stations by state" description="Top 10 states and UTs by installed stations" actions={<Legend items={[{ label: "Stations", color: CHART.forest }]} />}>
              {!states.length ? (
                error ? <LivePlaceholder className="h-80" title="State station counts" /> : <Skeleton className="h-80 w-full" />
              ) : (
              <div className="h-80">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={states.slice(0, 10)} layout="vertical" margin={{ left: 0, right: 12 }}>
                    <CartesianGrid stroke={CHART.grid} horizontal={false} />
                    <XAxis type="number" {...axisProps} />
                    <YAxis type="category" dataKey="state" {...axisProps} width={130} tick={{ fontSize: 12, fill: "#4A514D" }} />
                    <Tooltip formatter={(v: number) => formatNumber(v)} contentStyle={tooltipStyle} labelStyle={tooltipLabelStyle} cursor={{ fill: "#F4F2EC" }} />
                    <Bar dataKey="station_count" name="Stations" fill={CHART.forest} radius={[0, 3, 3, 0]} barSize={14} animationDuration={ANIMATION_MS} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              )}
            </Panel>

            <Panel title="Leading operators" description="Top 10 charging networks by station count" actions={<Legend items={[{ label: "Stations", color: CHART.blue }]} />}>
              {!operators.length ? (
                error ? <LivePlaceholder className="h-80" title="Operator station counts" /> : <Skeleton className="h-80 w-full" />
              ) : (
              <div className="h-80">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={operators.slice(0, 10)} layout="vertical" margin={{ left: 0, right: 12 }}>
                    <CartesianGrid stroke={CHART.grid} horizontal={false} />
                    <XAxis type="number" {...axisProps} />
                    <YAxis type="category" dataKey="operator" {...axisProps} width={130} tick={{ fontSize: 12, fill: "#4A514D" }} />
                    <Tooltip formatter={(v: number) => formatNumber(v)} contentStyle={tooltipStyle} labelStyle={tooltipLabelStyle} cursor={{ fill: "#F4F2EC" }} />
                    <Bar dataKey="station_count" name="Stations" fill={CHART.blue} radius={[0, 3, 3, 0]} barSize={14} animationDuration={ANIMATION_MS} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              )}
            </Panel>
          </div>

          <ScopeNote>
            This map shows infrastructure coverage only. It is separate from the demand model, which was trained on Beijing charging data.
          </ScopeNote>
      </>
    </div>
  );
};
