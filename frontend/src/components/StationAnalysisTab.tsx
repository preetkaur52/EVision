import React, { useEffect, useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Search } from "lucide-react";
import { api } from "../api";
import {
  ANIMATION_MS,
  CHART,
  axisProps,
  formatCompact,
  formatNumber,
  tooltipLabelStyle,
  tooltipStyle,
} from "../chartTheme";
import type {
  EquipmentItem,
  IndiaOperatorStat,
  PowerTierStat,
  StationSiteType,
  TopStation,
} from "../types";
import {
  DataUnavailable,
  Legend,
  LivePlaceholder,
  PageHeader,
  Panel,
  ScopeNote,
  Segmented,
  Skeleton,
  StatStrip,
  placeholderStats,
} from "./ui";

const EQUIP_COLORS = [CHART.forest, CHART.blue, CHART.muted];

type SortKey = "total_sessions" | "total_elec_kwh" | "kwh_per_kw_capacity";

export const StationAnalysisTab: React.FC = () => {
  const [siteTypes, setSiteTypes] = useState<StationSiteType[]>([]);
  const [powerTiers, setPowerTiers] = useState<PowerTierStat[]>([]);
  const [topStations, setTopStations] = useState<TopStation[]>([]);
  const [equipment, setEquipment] = useState<EquipmentItem[]>([]);
  const [operators, setOperators] = useState<IndiaOperatorStat[]>([]);
  const [search, setSearch] = useState("");
  const [siteFilter, setSiteFilter] = useState("ALL");
  const [sortKey, setSortKey] = useState<SortKey>("total_sessions");
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    api
      .getBeijingStations()
      .then((res) => {
        setSiteTypes(res.site_types);
        setPowerTiers(res.power_tiers);
        setTopStations(res.top_stations);
        setLoaded(true);
      })
      .catch((err) => setError(err.message));
    api
      .getBeijingOverview()
      .then((res) => setEquipment(res.equipment_breakdown))
      .catch(() => undefined);
    api
      .getIndiaOverview()
      .then((res) => setOperators(res.operators))
      .catch(() => undefined);
  }, []);

  const totals = useMemo(() => {
    const stations = siteTypes.reduce((s, t) => s + t.station_count, 0);
    const sessions = siteTypes.reduce((s, t) => s + t.total_sessions, 0);
    const guns = siteTypes.reduce((s, t) => s + t.total_guns, 0);
    const dcGuns = siteTypes.reduce((s, t) => s + t.total_dc_guns, 0);
    return { stations, sessions, guns, dcGuns };
  }, [siteTypes]);

  const filteredTop = useMemo(() => {
    const q = search.trim().toLowerCase();
    return topStations
      .filter((st) => {
        const matchesSite = siteFilter === "ALL" || st.site_type_en === siteFilter;
        const matchesSearch =
          !q || st.station_id.toLowerCase().includes(q) || st.site_type_en.toLowerCase().includes(q);
        return matchesSite && matchesSearch;
      })
      .sort((a, b) => b[sortKey] - a[sortKey]);
  }, [topStations, siteFilter, search, sortKey]);

  return (
    <div className="space-y-10">
      <PageHeader
        eyebrow="Infrastructure"
        title="Station analysis"
        description="How station type, power capacity and charger mix shape usage — plus who operates India's public charging network."
      />

      <>
          <section aria-labelledby="perf-heading" className="space-y-5">
            <div>
              <h2 id="perf-heading" className="font-display text-3xl text-ink">
                Station performance
              </h2>
              <p className="mt-1 text-sm text-ink-muted">Beijing stations · January and July 2025</p>
            </div>

            {loaded ? (
              <StatStrip
                items={[
                  { label: "Stations analysed", value: formatNumber(totals.stations), hint: `${siteTypes.length} location types`, tone: "powder" },
                  { label: "Sessions recorded", value: formatCompact(totals.sessions), hint: "Across all station types", tone: "sage" },
                  { label: "Charging points", value: formatNumber(totals.guns), hint: `${totals.guns ? Math.round((totals.dcGuns / totals.guns) * 100) : 0}% are DC fast`, tone: "butter" },
                  {
                    label: "Avg sessions / station",
                    value: totals.stations ? formatNumber(Math.round(totals.sessions / totals.stations)) : "—",
                    hint: "Over the two months",
                    tone: "lavender",
                  },
                ]}
              />
            ) : error ? (
              <StatStrip
                items={placeholderStats([
                  { label: "Stations analysed", tone: "powder" },
                  { label: "Sessions recorded", tone: "sage" },
                  { label: "Charging points", tone: "butter" },
                  { label: "Avg sessions / station", tone: "lavender" },
                ])}
              />
            ) : (
              <Skeleton className="h-[118px] w-full" />
            )}

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              <Panel title="Usage by location type" description="Total sessions by station site category" actions={<Legend items={[{ label: "Sessions", color: CHART.forest }]} />}>
                {!loaded ? (
                  error ? <LivePlaceholder className="h-72" title="Sessions by location type" /> : <Skeleton className="h-72 w-full" />
                ) : (
                <div className="h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={siteTypes.slice(0, 8)} layout="vertical" margin={{ left: 0, right: 12 }}>
                      <CartesianGrid stroke={CHART.grid} horizontal={false} />
                      <XAxis type="number" {...axisProps} tickFormatter={(v: number) => formatCompact(v)} />
                      <YAxis type="category" dataKey="site_type_en" {...axisProps} width={150} tick={{ fontSize: 12, fill: "#4A514D" }} />
                      <Tooltip formatter={(v: number) => formatNumber(v)} contentStyle={tooltipStyle} labelStyle={tooltipLabelStyle} cursor={{ fill: "#F4F2EC" }} />
                      <Bar dataKey="total_sessions" name="Sessions" fill={CHART.forest} radius={[0, 3, 3, 0]} barSize={14} animationDuration={ANIMATION_MS} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                )}
              </Panel>

              <Panel
                title="Usage by power capacity"
                description="Higher-capacity hubs handle more sessions per station"
                actions={
                  <Legend
                    items={[
                      { label: "Stations", color: CHART.blue },
                      { label: "Avg sessions / station", color: CHART.butter },
                    ]}
                  />
                }
              >
                {!loaded ? (
                  error ? <LivePlaceholder className="h-72" title="Sessions by power capacity" /> : <Skeleton className="h-72 w-full" />
                ) : (
                <div className="h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={powerTiers} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                      <CartesianGrid stroke={CHART.grid} vertical={false} />
                      <XAxis dataKey="power_tier" {...axisProps} />
                      <YAxis {...axisProps} />
                      <Tooltip formatter={(v: number) => formatNumber(v)} contentStyle={tooltipStyle} labelStyle={tooltipLabelStyle} cursor={{ fill: "#F4F2EC" }} />
                      <Bar dataKey="station_count" name="Stations" fill={CHART.blue} radius={[3, 3, 0, 0]} animationDuration={ANIMATION_MS} />
                      <Bar dataKey="avg_sessions_per_station" name="Avg sessions / station" fill={CHART.butter} radius={[3, 3, 0, 0]} animationDuration={ANIMATION_MS} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                )}
              </Panel>
            </div>

            <Panel title="Charger type distribution" description="Share of sessions and average energy by charger type">
              {equipment.length ? (
                <div className="flex flex-col gap-6 md:flex-row md:items-center">
                  <div className="mx-auto h-40 w-40 shrink-0">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={equipment} dataKey="session_count" nameKey="equipment_type" innerRadius={48} outerRadius={72} paddingAngle={1.5} stroke="none" animationDuration={ANIMATION_MS}>
                          {equipment.map((_, i) => (
                            <Cell key={i} fill={EQUIP_COLORS[i % EQUIP_COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip formatter={(v: number) => formatNumber(v)} contentStyle={tooltipStyle} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {equipment.map((eq, i) => (
                      <div key={eq.equipment_type} className="rounded-md border border-line p-4">
                        <p className="flex items-center gap-2 text-sm font-medium text-ink">
                          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: EQUIP_COLORS[i % EQUIP_COLORS.length] }} />
                          {eq.equipment_type}
                        </p>
                        <p className="tabular mt-2 text-2xl font-semibold text-ink">{eq.share_pct}%</p>
                        <p className="tabular mt-0.5 text-xs text-ink-muted">
                          {eq.avg_kwh_per_session} kWh · {eq.avg_duration_min} min avg
                          {eq.avg_power_kw ? ` · ${eq.avg_power_kw} kW` : ""}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              ) : error ? (
                <LivePlaceholder className="h-40" title="Charger type distribution" />
              ) : (
                <Skeleton className="h-40 w-full" />
              )}
            </Panel>

            <section className="overflow-hidden rounded-lg border border-line bg-surface shadow-soft">
              <div className="flex flex-col gap-4 border-b border-line px-6 py-5 lg:flex-row lg:items-center lg:justify-between">
                <div>
                  <h3 className="text-[15px] font-semibold text-ink">Compare busiest stations</h3>
                  <p className="mt-1 text-sm text-ink-muted">Top 50 stations by verified sessions. Utilisation = kWh delivered per kW installed.</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
                    <label htmlFor="st-search" className="sr-only">
                      Search station ID or type
                    </label>
                    <input id="st-search" type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search station or type" className="field w-52 pl-8" />
                  </div>
                  <label htmlFor="st-type" className="sr-only">
                    Filter by location type
                  </label>
                  <select id="st-type" value={siteFilter} onChange={(e) => setSiteFilter(e.target.value)} className="field">
                    <option value="ALL">All location types</option>
                    {Array.from(new Set(topStations.map((s) => s.site_type_en))).map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                  <Segmented
                    size="sm"
                    label="Sort by"
                    value={sortKey}
                    onChange={setSortKey}
                    options={[
                      { value: "total_sessions" as SortKey, label: "Sessions" },
                      { value: "total_elec_kwh" as SortKey, label: "Energy" },
                      { value: "kwh_per_kw_capacity" as SortKey, label: "Utilisation" },
                    ]}
                  />
                </div>
              </div>
              <div className="max-h-[440px] overflow-auto">
                <table className="w-full min-w-[720px] text-left text-sm">
                  <thead className="sticky top-0 z-10 bg-canvas text-xs text-ink-muted">
                    <tr>
                      <th scope="col" className="px-6 py-2.5 font-medium">Station</th>
                      <th scope="col" className="px-4 py-2.5 font-medium">Location type</th>
                      <th scope="col" className="px-4 py-2.5 text-right font-medium">Power</th>
                      <th scope="col" className="px-4 py-2.5 text-right font-medium">DC / AC points</th>
                      <th scope="col" className="px-4 py-2.5 text-right font-medium">Sessions</th>
                      <th scope="col" className="px-4 py-2.5 text-right font-medium">Energy</th>
                      <th scope="col" className="px-6 py-2.5 text-right font-medium">Utilisation</th>
                    </tr>
                  </thead>
                  <tbody className="tabular divide-y divide-line text-ink-soft">
                    {filteredTop.map((st) => (
                      <tr key={st.station_id} className="transition-colors hover:bg-canvas">
                        <td className="px-6 py-3 font-mono text-xs font-medium text-ink">{st.station_id}</td>
                        <td className="px-4 py-3">{st.site_type_en}</td>
                        <td className="px-4 py-3 text-right">{formatNumber(st.station_total_power_kw)} kW</td>
                        <td className="px-4 py-3 text-right">
                          {st.dc_charging_gun_num} / {st.ac_charging_gun_num}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold text-ink">{formatNumber(st.total_sessions)}</td>
                        <td className="px-4 py-3 text-right">{(st.total_elec_kwh / 1000).toFixed(1)} MWh</td>
                        <td className="px-6 py-3 text-right">{st.kwh_per_kw_capacity}</td>
                      </tr>
                    ))}
                    {!filteredTop.length && (
                      <tr>
                        <td colSpan={7} className="px-6 py-10 text-center text-sm text-ink-muted">
                          {error
                            ? "Preview: station rankings appear when the EVision API is running."
                            : !loaded
                              ? "Loading stations…"
                              : "No stations match this filter."}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </section>

          <section aria-labelledby="ops-heading" className="space-y-5">
            <div>
              <h2 id="ops-heading" className="font-display text-3xl text-ink">
                Operator analysis
              </h2>
              <p className="mt-1 text-sm text-ink-muted">India public charging operators · station dataset</p>
            </div>
            {operators.length ? (
              <div className="overflow-hidden rounded-lg border border-line bg-surface shadow-soft">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[680px] text-left text-sm">
                    <thead className="bg-canvas text-xs text-ink-muted">
                      <tr>
                        <th scope="col" className="px-6 py-2.5 font-medium">Operator</th>
                        <th scope="col" className="px-4 py-2.5 text-right font-medium">Stations</th>
                        <th scope="col" className="w-48 px-4 py-2.5 font-medium">Network share</th>
                        <th scope="col" className="px-4 py-2.5 text-right font-medium">States</th>
                        <th scope="col" className="px-4 py-2.5 text-right font-medium">Fast DC</th>
                        <th scope="col" className="px-6 py-2.5 text-right font-medium">Avg power</th>
                      </tr>
                    </thead>
                    <tbody className="tabular divide-y divide-line text-ink-soft">
                      {operators.slice(0, 12).map((op) => (
                        <tr key={op.operator} className="transition-colors hover:bg-canvas">
                          <td className="px-6 py-3 font-medium text-ink">{op.operator}</td>
                          <td className="px-4 py-3 text-right font-semibold text-ink">{formatNumber(op.station_count)}</td>
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2">
                              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-canvas ring-1 ring-line">
                                <div className="h-full rounded-full bg-forest" style={{ width: `${Math.min(100, op.share_pct)}%` }} />
                              </div>
                              <span className="w-12 text-right text-xs">{op.share_pct}%</span>
                            </div>
                          </td>
                          <td className="px-4 py-3 text-right">{op.states_present}</td>
                          <td className="px-4 py-3 text-right">{formatNumber(op.fast_dc_count)}</td>
                          <td className="px-6 py-3 text-right">{op.avg_power_kw !== null ? `${op.avg_power_kw} kW` : "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <DataUnavailable compact title="Operator data unavailable" message="Operator statistics load from the India overview endpoint." />
            )}
            <ScopeNote>
              Station performance uses Beijing data; operator figures describe the Indian network. The two datasets are not combined.
            </ScopeNote>
          </section>
      </>
    </div>
  );
};
